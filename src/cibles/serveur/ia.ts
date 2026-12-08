/**
 * « ia », « ia "rapide" », « connecte peut demander a ia » : la route produite. Le service de chaque IA se choisit
 * dans le .env, sans rien par défaut ; la question passe par @astratra/ai (routeur des services, secours, repos après
 * un refus, disjoncteur par service, réponse au fil de l'eau) et la réponse par le détecteur de ses garde-fous (@astratra/ai/guards)
 * avant de partir vers la page. La clé reste sur le serveur ; chaque compte a un plafond.
 */
import type { ServeurRI } from '../../ri/types.js';
import { variableIa } from '../../analyse/noms-ia.js';
import { gardeAction } from './separation.js';

export const avecIa = (serveur: ServeurRI) => serveur.droitIa !== undefined;

/** Les IA du serveur : « » pour l'IA sans nom, puis les IA nommées. */
export const iasDuServeur = (serveur: ServeurRI): string[] => serveur.ias ?? [''];

export const routeIa = (serveur: ServeurRI) => `      const routeIa = express.Router();
      routeIa.post('/', ${gardeAction(serveur.droitIa!)}, csrfMiddleware, creerIa(compterIa, process.env, { ias: ${JSON.stringify(iasDuServeur(serveur)).replace(/,/g, ', ')} }));
      app.use('/auth/ia', routeIa);
`;

/** Les lignes du .env.exemple : l'IA sans nom telle qu'avant, puis les réglages de chaque IA nommée. */
export function envIa(serveur: ServeurRI): string {
  const ias = iasDuServeur(serveur);
  const nommees = ias.filter((nom) => nom !== '');
  const lignes = [
    "# L'IA (« ia ») : un service choisi par vous, au format de discussion compatible OpenAI. Rien par défaut :",
    '# sans adresse ni modèle, les questions sont refusées.',
    "# L'adresse du service jusqu'à /v1 (Humalis ajoute /chat/completions), le modèle, et la clé si le service en demande une.",
    'HUMALIS_IA_ADRESSE=',
    'HUMALIS_IA_MODELE=',
    'HUMALIS_IA_CLE=',
    '# Le format du service : vide ou openai (compatible OpenAI, l’adresse jusqu’à /v1) ; responses (Responses et Open',
    '# Responses, l’adresse jusqu’à /v1) ; anthropic (Messages, l’adresse jusqu’à /v1, longueur 1 200 sans HUMALIS_IA_JETONS) ;',
    '# gemini (l’adresse jusqu’à /models, une clé obligatoire).',
    'HUMALIS_IA_FORMAT=',
    "# Un second service, facultatif : il reprend la question si le premier refuse avant d'avoir écrit un mot.",
    'HUMALIS_IA_ADRESSE_2=',
    'HUMALIS_IA_MODELE_2=',
    'HUMALIS_IA_CLE_2=',
    'HUMALIS_IA_FORMAT_2=',
  ];
  for (const nom of nommees) {
    const v = 'HUMALIS_IA_' + variableIa(nom);
    lignes.push(`# L'IA « ${nom} » (« ia "${nom}" ») : les mêmes réglages, à son nom, et son second service facultatif.`);
    for (const suffixe of ['', '_2']) for (const reglage of ['ADRESSE', 'MODELE', 'CLE', 'FORMAT']) lignes.push(`${v}_${reglage}${suffixe}=`);
    lignes.push(`# Sa longueur maximale, et son plafond par compte et par heure, compté à part (vides : les réglages communs).`, `${v}_JETONS=`, `${v}_PAR_HEURE=`);
  }
  lignes.push(
    `# La longueur maximale d'une réponse (celle du service si vide), et le nombre de questions par compte et par heure${nommees.length ? ' (communs aux IA qui n’ont pas les leurs)' : ''}.`,
    'HUMALIS_IA_JETONS=',
    'HUMALIS_IA_PAR_HEURE=',
  );
  return lignes.join('\n') + '\n';
}

/** src/humalis/ia.ts */
export const IA = String.raw`import type { RequestHandler } from 'express';
import type pg from 'pg';
import { createAnthropicProvider, createBreakerPool, createGeminiProvider, createOpenAICompatibleProvider, createProviderRouter, createResponsesProvider, isProviderOutage, type Provider, type ProviderRouter } from '@astratra/ai';
import { createStreamingLeakFilter, findPersonalData, type PersonalDataType } from '@astratra/ai/guards';
import { createCircuitBreaker } from '@astratra/resilience';

/**
 * Produit par Humalis : une question à l'IA, sa réponse envoyée à la page au fil de l'eau.
 * Chaque IA du serveur (« ia », « ia "rapide" ») a son service, choisi dans le .env, jamais dans le programme ; la
 * question passe par le routeur de @astratra/ai : le service, puis son secours (_2) s'il échoue avant d'avoir écrit un
 * mot (jamais après) ; un service débordé (429) se repose ; un service en panne a son disjoncteur ; la réponse passe le
 * filtre des secrets des garde-fous (@astratra/ai/guards) pendant qu'elle s'écrit.
 */
const LONGUEUR_MAX = 20000;
// Le service doit commencer à répondre dans ce délai ; ensuite, la réponse prend le temps qu'il faut, jusqu'au plafond.
const DELAI_PREMIERE_REPONSE = 60_000;
const DELAI_TOTAL = 10 * 60_000;
// Une réponse plus longue est coupée : un service détraqué n'écrit pas sans fin vers la page.
const REPONSE_MAX = 200_000;
// Les secrets qu'une réponse ne porte jamais, sauf si la personne les a écrits dans sa question.
const SECRETS: PersonalDataType[] = ['apiKey', 'jwt', 'privateKey'];

/** Un service du .env ; « jetons » : la longueur maximale d'une réponse de cette IA (0 : celle du service). */
export interface ServiceIa { adresse: string; modele: string; cle: string; format: string; jetons: number }

/** Le nom d'une IA dans ses réglages : « Vision 2 » se règle par HUMALIS_IA_VISION_2_…. */
export function variableIa(nom: string): string {
  return nom.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}

/** L'adresse désigne cette machine : localhost (et ses sous-noms), 127.x.x.x ou ::1. */
export function surLaMachine(adresse: string): boolean {
  let hote: string;
  try {
    hote = new URL(adresse).hostname.toLowerCase();
  } catch {
    return false;
  }
  return hote === 'localhost' || hote.endsWith('.localhost') || /^127(\.\d{1,3}){3}$/.test(hote) || hote === '[::1]';
}

interface Delais { premiereReponseMs: number; totalMs: number }

/** Ce que chaque fournisseur du pack reçoit, quel que soit le format. */
function communs(id: string, service: ServiceIa, delais: Delais) {
  return {
    id,
    models: [{ id: service.modele }],
    fetch: globalThis.fetch as never,
    timeoutMs: delais.totalMs,
    firstByteTimeoutMs: delais.premiereReponseMs,
    // La température reste celle du service ; la longueur aussi, sauf HUMALIS_IA_JETONS.
    temperature: null,
    maxTokens: service.jetons > 0 ? Math.floor(service.jetons) : null,
    // Sans clé (un modèle local) : aucun en-tête de clé.
    ...(service.cle ? { getKey: () => service.cle } : {}),
    // Un modèle sur cette machine : rien ne sort.
    ...(surLaMachine(service.adresse) ? { external: false } : {}),
  };
}

/** L'adresse, complétée par le chemin du format quand elle s'arrête avant (…/v1 → …/v1/chat/completions). */
const avecChemin = (adresse: string, chemin: string) => (adresse.endsWith(chemin) ? adresse : adresse + chemin);

/**
 * Les formats de service que ce serveur sait parler (HUMALIS_IA_FORMAT) : chacun est un fournisseur de @astratra/ai.
 * Un nouveau format du pack se branche ici, sur une ligne.
 */
const FORMATS: Record<string, (id: string, service: ServiceIa, delais: Delais) => Provider> = {
  // Le format de discussion compatible OpenAI : l'adresse jusqu'à /v1.
  openai: (id, service, delais) => createOpenAICompatibleProvider({ ...communs(id, service, delais), url: avecChemin(service.adresse, '/chat/completions') }),
  // Le format de Gemini : l'adresse jusqu'à /models, la clé en x-goog-api-key (obligatoire pour ce format).
  gemini: (id, service, delais) => createGeminiProvider({ ...communs(id, service, delais), getKey: () => service.cle, endpoint: avecChemin(service.adresse, '/models') }),
  // Le format Messages d'Anthropic : l'adresse jusqu'à /v1 ; la longueur y est obligatoire (1 200 sans HUMALIS_IA_JETONS).
  anthropic: (id, service, delais) => {
    const { maxTokens, ...reste } = communs(id, service, delais);
    return createAnthropicProvider({ ...reste, ...(maxTokens ? { maxTokens } : {}), url: avecChemin(service.adresse, '/messages') });
  },
  // Le format Responses (OpenAI, Open Responses : Ollama, LM Studio, vLLM), sans état : l'adresse jusqu'à /v1.
  responses: (id, service, delais) => createResponsesProvider({ ...communs(id, service, delais), url: avecChemin(service.adresse, '/responses') }),
};
// Les formats qui ne marchent pas sans clé.
const AVEC_CLE = new Set(['gemini']);

/** Les services d'une IA (« » : l'IA sans nom), puis son secours facultatif (_2). Sinon, ce qui manque, dit exactement. */
export function servicesIa(env: Record<string, string | undefined> = process.env, nom = ''): { services: ServiceIa[] } | { manque: string } {
  const racine = 'HUMALIS_IA' + (nom ? '_' + variableIa(nom) : '');
  const refus = (nom ? "l'IA « " + nom + ' »' : "l'IA") + " n'est pas réglée sur ce serveur : ";
  const lire = (reglage: string, suffixe: string) => (env[racine + '_' + reglage + suffixe] ?? '').trim();
  // La longueur de cette IA (HUMALIS_IA_RAPIDE_JETONS) ; sans elle, la longueur commune (HUMALIS_IA_JETONS).
  const jetons = Number(lire('JETONS', '') || (env.HUMALIS_IA_JETONS ?? '').trim()) || 0;
  const services: ServiceIa[] = [];
  for (const suffixe of ['', '_2']) {
    const service = { adresse: lire('ADRESSE', suffixe).replace(/\/+$/, ''), modele: lire('MODELE', suffixe), cle: lire('CLE', suffixe), format: lire('FORMAT', suffixe) };
    if (suffixe === '_2' && !service.adresse && !service.modele && !service.cle) break;
    const manque = [!service.adresse && racine + '_ADRESSE' + suffixe, !service.modele && racine + '_MODELE' + suffixe].filter(Boolean);
    if (manque.length) return { manque: refus + 'renseignez ' + manque.join(' et ') + ' dans le .env' };
    if (!/^https?:\/\/[^/\s]+/.test(service.adresse)) return { manque: refus + racine + '_ADRESSE' + suffixe + ' doit commencer par https:// ou http://' };
    // La clé ne part jamais en clair hors de la machine : http:// avec une clé, seulement vers un modèle local.
    if (service.cle && /^http:/i.test(service.adresse) && !surLaMachine(service.adresse)) return { manque: refus + racine + '_ADRESSE' + suffixe + ' doit commencer par https:// pour recevoir la clé (http:// seulement vers cette machine : localhost, 127.0.0.1)' };
    const format = service.format.toLowerCase() || 'openai';
    if (!Object.prototype.hasOwnProperty.call(FORMATS, format)) return { manque: refus + racine + '_FORMAT' + suffixe + ' vaut « ' + service.format + " », qui n'est pas un format connu (formats : " + Object.keys(FORMATS).join(', ') + ')' };
    if (AVEC_CLE.has(format) && !service.cle) return { manque: refus + 'le format ' + format + ' demande une clé, renseignez ' + racine + '_CLE' + suffixe + ' dans le .env' };
    services.push({ ...service, format, jetons });
  }
  return { services };
}

/** Le routeur d'une IA : ses services dans l'ordre, un disjoncteur chacun, jamais de secours après le premier mot. */
function routeurDe(services: ServiceIa[], delais: Delais): ProviderRouter {
  const disjoncteurs = createBreakerPool({
    create: (id) => createCircuitBreaker({ name: id, isFailure: (erreur) => !(erreur as { abandon?: boolean } | null)?.abandon && isProviderOutage(erreur) }),
  });
  const fournisseurs = services.map((service, i): Provider => {
    const fournisseur = FORMATS[service.format]!('service-' + (i + 1), service, delais);
    return {
      ...fournisseur,
      // La page partie, ou la réponse coupée par la route : ce n'est pas une panne du service, le disjoncteur l'ignore.
      async call(question, ctx, modele) {
        try {
          return await fournisseur.call(question, ctx, modele);
        } catch (erreur) {
          if ((ctx.signal as AbortSignal | undefined)?.aborted) throw Object.assign(erreur instanceof Error ? erreur : new Error(String(erreur)), { abandon: true });
          throw erreur;
        }
      },
    };
  });
  return createProviderRouter({
    providers: fournisseurs,
    breakers: disjoncteurs,
    // Tous au repos : on essaie quand même, plutôt que de refuser sans avoir rien demandé.
    whenAllCooling: 'try',
    // Des mots sont déjà partis : le secours ne reprend pas, jamais deux réponses mêlées.
    fallbackAfterText: false,
  });
}

export type Compter = (cle: string) => Promise<number>;

export function compterMemoire(): Compter {
  const comptes = new Map<string, number>();
  return async (cle) => {
    const heure = cle.slice(cle.lastIndexOf('|'));
    for (const ancienne of comptes.keys()) if (!ancienne.endsWith(heure)) comptes.delete(ancienne);
    const n = (comptes.get(cle) ?? 0) + 1;
    comptes.set(cle, n);
    return n;
  };
}

/** Plusieurs serveurs : la base compte pour tous. */
export function compterPostgres(pool: pg.Pool): Compter {
  let prete: Promise<unknown> | undefined;
  return async (cle) => {
    await (prete ??= pool.query('CREATE TABLE IF NOT EXISTS humalis_ia_usage (cle TEXT PRIMARY KEY, n INTEGER NOT NULL, cree_le TIMESTAMPTZ NOT NULL DEFAULT now())'));
    await pool.query("DELETE FROM humalis_ia_usage WHERE cree_le < now() - interval '2 hours'");
    const { rows } = await pool.query('INSERT INTO humalis_ia_usage (cle, n) VALUES ($1, 1) ON CONFLICT (cle) DO UPDATE SET n = humalis_ia_usage.n + 1 RETURNING n', [cle]);
    return Number(rows[0].n);
  };
}

export interface OptionsIa {
  /** Les IA du serveur : « » pour l'IA sans nom. */
  ias?: string[];
  premiereReponseMs?: number;
  reponseMax?: number;
}

/** Ce qu'il faut dire à la page d'un échec : un refus, un service débordé, ou une panne. */
function issueDe(erreur: unknown): 'refus' | 'occupe' | 'panne' {
  const toutes = [erreur, ...(((erreur as { errors?: unknown[] } | null)?.errors) ?? [])].filter((e) => (e as { code?: string } | null)?.code !== 'CIRCUIT_OPEN');
  const derniere = toutes.at(-1) as { statusCode?: number; code?: string; refused?: boolean } | undefined;
  if (derniere?.refused || derniere?.code === 'AI_REFUSED') return 'refus';
  return derniere?.statusCode === 429 ? 'occupe' : 'panne';
}

export function creerIa(compter: Compter, env: Record<string, string | undefined> = process.env, options: OptionsIa = {}): RequestHandler {
  const ias = new Set(options.ias ?? ['']);
  const delais: Delais = { premiereReponseMs: options.premiereReponseMs ?? DELAI_PREMIERE_REPONSE, totalMs: DELAI_TOTAL };
  const reponseMax = options.reponseMax ?? REPONSE_MAX;
  // Un routeur par IA, gardé tant que ses réglages ne changent pas (le coffre des clés peut changer une clé en marche).
  const routeurs = new Map<string, { reglages: string; routeur: ProviderRouter }>();
  return async (req, res, next) => {
    try {
      const corps = req.body as { question?: unknown; ia?: unknown } | undefined;
      const question = corps?.question;
      if (typeof question !== 'string' || question.trim() === '' || question.length > LONGUEUR_MAX) {
        res.status(400).json({ erreur: 'cette question est vide ou trop longue' });
        return;
      }
      const nom = corps?.ia === undefined ? '' : corps.ia;
      if (typeof nom !== 'string' || !ias.has(nom)) {
        res.status(400).json({ erreur: "cette IA n'existe pas sur ce serveur" });
        return;
      }
      const reglage = servicesIa(env, nom);
      if ('manque' in reglage) {
        res.status(503).json({ erreur: reglage.manque });
        return;
      }
      const compte = String((req as unknown as { user: { id: unknown } }).user.id);
      // Le plafond de cette IA (HUMALIS_IA_RAPIDE_PAR_HEURE) se compte à part ; sans lui, le plafond commun.
      const propre = nom ? Number((env['HUMALIS_IA_' + variableIa(nom) + '_PAR_HEURE'] ?? '').trim()) : 0;
      const plafond = propre > 0 ? propre : Number(env.HUMALIS_IA_PAR_HEURE) || 30;
      const compteur = compte + '|' + (propre > 0 ? 'ia:' + variableIa(nom) + '|' : '') + new Date().toISOString().slice(0, 13);
      if ((await compter(compteur)) > plafond) {
        res.status(429).json({ erreur: "vous avez posé beaucoup de questions : réessayez dans l'heure" });
        return;
      }
      const reglages = JSON.stringify(reglage.services);
      let entree = routeurs.get(nom);
      if (!entree || entree.reglages !== reglages) {
        entree?.routeur.stop();
        entree = { reglages, routeur: routeurDe(reglage.services, delais) };
        routeurs.set(nom, entree);
      }

      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
      const envoyer = (message: object) => res.write('data: ' + JSON.stringify(message) + '\n\n');
      const arret = new AbortController();
      res.on('close', () => arret.abort());
      // Coupée par la route elle-même : une réponse trop longue.
      const coupure = new AbortController();
      const signal = AbortSignal.any([arret.signal, coupure.signal]);
      // Les secrets que la personne a donnés dans sa question peuvent revenir dans la réponse ; les autres, jamais.
      const permis = new Set(findPersonalData(question, SECRETS).map((s) => s.key));
      let ecrit = false;
      // Le filtre des garde-fous : le texte part mot par mot, un secret est retenu jusqu'à être lu en entier, puis retiré.
      const filtre = createStreamingLeakFilter({
        types: SECRETS,
        allowed: (secret) => permis.has(secret.key),
        replacement: '[secret retiré]',
        onText: (morceau) => {
          if (!morceau || arret.signal.aborted) return;
          ecrit = true;
          envoyer({ t: morceau });
        },
      });
      let tropLong = false;
      const recevoir = (montre: string) => {
        if (montre.length > reponseMax) {
          tropLong = true;
          coupure.abort();
          montre = montre.slice(0, reponseMax);
        }
        filtre.push(montre);
      };
      let issue: 'ok' | 'trop-long' | 'refus' | 'occupe' | 'panne' = 'ok';
      let raison = '';
      try {
        // keepTrailingSpace : les blancs de fin restent dans le texte montré, le filtre sait quand un mot est fini.
        const reponse = await entree.routeur.ask(question, {}, { signal, onText: recevoir, keepTrailingSpace: true });
        // La réponse entière complète ce qui est parti (un service sans flux, un texte qui commence par du JSON).
        const entiere = typeof reponse === 'string' ? reponse : undefined;
        if (entiere !== undefined && entiere.length > reponseMax) tropLong = true;
        filtre.end(entiere?.slice(0, reponseMax));
        if (tropLong) issue = 'trop-long';
        else if (!ecrit) { issue = 'panne'; raison = 'réponse vide'; }
      } catch (erreur) {
        if (tropLong) {
          filtre.end();
          issue = 'trop-long';
        } else {
          issue = issueDe(erreur);
          raison = erreur instanceof Error ? erreur.message : String(erreur);
        }
      }
      if (!arret.signal.aborted) {
        if (issue === 'trop-long') envoyer({ erreur: "La réponse de l'IA était trop longue : elle a été coupée." });
        else if (issue === 'refus') envoyer({ erreur: "L'IA a refusé de répondre à cette demande." });
        else if (issue === 'occupe') envoyer({ erreur: "L'IA est très demandée : réessayez dans un instant." });
        else if (issue === 'panne') {
          // Jamais la clé ni la question dans le journal : seulement ce qui s'est passé.
          console.error("L'IA n'a pas répondu :", raison);
          envoyer({ erreur: "L'IA n'a pas répondu : réessayez dans un instant." });
        }
      }
      res.end();
    } catch (erreur) {
      next(erreur);
    }
  };
}
`;
