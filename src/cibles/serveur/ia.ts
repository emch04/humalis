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
    '# Le format du service : vide ou openai (le format compatible OpenAI), ou gemini (le format de Gemini : l’adresse',
    '# jusqu’à /models, Humalis ajoute /<modèle>:streamGenerateContent).',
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
import { askChatModel, askGeminiModel, createBreakerPool, createProviderRouter, isProviderOutage, type FetchLike, type Provider, type ProviderRouter } from '@astratra/ai';
import { findPersonalData, type PersonalDataType } from '@astratra/ai/guards';
import { createCircuitBreaker } from '@astratra/resilience';

/**
 * Produit par Humalis : une question à l'IA, sa réponse envoyée à la page au fil de l'eau.
 * Chaque IA du serveur (« ia », « ia "rapide" ») a son service, choisi dans le .env, jamais dans le programme ; la
 * question passe par le routeur de @astratra/ai : le service, puis son secours (_2) s'il échoue avant d'avoir écrit un
 * mot ; un service débordé (429) se repose ; un service en panne a son disjoncteur.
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
  return nom.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '');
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

/** Ce que la route retient d'une question en cours : un mot est-il déjà parti vers la page ? */
interface EtatQuestion { ecrit: boolean }
/** Ce qu'un appel à un service relève en passant. */
interface EtatAppel { refus: boolean; tropLent: boolean }

type Demande = (service: ServiceIa, question: string, io: { fetch: FetchLike; signal?: AbortSignal; timeoutMs: number; onText?: (texte: string) => void; jetons: number }) => Promise<{ status: number; text?: string | null }>;

/**
 * Les formats de service que ce serveur sait parler (HUMALIS_IA_FORMAT). Un nouveau format de @astratra/ai se
 * branche ici, sur une seule ligne.
 */
const FORMATS: Record<string, Demande> = {
  // Le format de discussion compatible OpenAI : la température et la longueur restent celles du service, sauf HUMALIS_IA_JETONS.
  // Contournement (le pack impose temperature 0.4 et max_tokens 1200 ; undefined les retire du corps), retiré avec @astratra/ai 2.1.0.
  openai: (service, question, io) => askChatModel(
    { url: /\/chat\/completions$/.test(service.adresse) ? service.adresse : service.adresse + '/chat/completions', key: service.cle, model: service.modele, extra: { temperature: undefined, max_tokens: io.jetons > 0 ? Math.floor(io.jetons) : undefined } },
    { messages: [{ role: 'user', text: question }] },
    { fetch: io.fetch, signal: io.signal, timeoutMs: io.timeoutMs, onText: io.onText },
  ),
  // Le format de Gemini (streamGenerateContent) : l'adresse jusqu'à /models, la clé en x-goog-api-key.
  // Contournement (le pack impose temperature 0.4 et maxOutputTokens 1200 ; extra remplace generationConfig), retiré avec @astratra/ai 2.1.0.
  gemini: (service, question, io) => askGeminiModel(
    service.modele,
    { messages: [{ role: 'user', text: question }] },
    { key: service.cle, endpoint: /\/models$/.test(service.adresse) ? service.adresse : service.adresse + '/models', fetch: io.fetch, signal: io.signal, timeoutMs: io.timeoutMs, onText: io.onText, extra: { generationConfig: io.jetons > 0 ? { maxOutputTokens: Math.floor(io.jetons) } : {} } },
  ),
};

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
    services.push({ ...service, format, jetons });
  }
  return { services };
}

/** Une erreur qui porte son statut HTTP : le routeur met au repos sur un 429, le disjoncteur s'ouvre sur les pannes. */
function erreurDuService(statut: number, raison: string): Error & { statusCode: number } {
  return Object.assign(new Error(raison), { statusCode: statut });
}

/**
 * Le fetch d'un service : sans clé, aucun en-tête d'autorisation ; une réponse attendue au plus DELAI_PREMIERE_REPONSE ;
 * la raison de fin « content_filter » (un refus du service) relevée au passage.
 */
function fetchDuService(service: ServiceIa, etat: EtatAppel, premiereReponseMs: number): FetchLike {
  return async (url, init) => {
    const entetes: Record<string, string> = { ...init.headers, accept: 'text/event-stream' };
    // Contournement (le pack envoie toujours la clé, même vide : « Bearer », x-goog-api-key), retiré avec @astratra/ai 2.1.0.
    if (!service.cle) {
      delete entetes.authorization;
      delete entetes['x-goog-api-key'];
    }
    // Contournement (le délai du pack couvre toute la réponse, pas la première), retiré avec @astratra/ai 2.1.0.
    const premiere = new AbortController();
    const minuterie = setTimeout(() => { etat.tropLent = true; premiere.abort(); }, premiereReponseMs);
    let reponse: Response;
    try {
      reponse = await fetch(url, { ...init, headers: entetes, signal: init.signal ? AbortSignal.any([init.signal, premiere.signal]) : premiere.signal });
    } finally {
      clearTimeout(minuterie);
    }
    if (!reponse.ok || !reponse.body) return reponse;
    // Contournement (le pack ne rend pas la raison de fin « content_filter »), retiré avec @astratra/ai 2.1.0.
    const decodeur = new TextDecoder();
    let fin = '';
    const relever = new TransformStream<Uint8Array, Uint8Array>({
      transform(morceau, suite) {
        fin = (fin + decodeur.decode(morceau, { stream: true })).slice(-400);
        if (/"finish_reason"\s*:\s*"content_filter"|"finishReason"\s*:\s*"(SAFETY|PROHIBITED_CONTENT|BLOCKLIST|SPII|RECITATION|IMAGE_SAFETY)"|"blockReason"/.test(fin)) etat.refus = true;
        suite.enqueue(morceau);
      },
    });
    return new Response(reponse.body.pipeThrough(relever), { status: reponse.status, statusText: reponse.statusText, headers: reponse.headers });
  };
}

interface Delais { premiereReponseMs: number; totalMs: number }

/**
 * Un fournisseur du routeur pour un service du .env. Contournement (createOpenAICompatibleProvider saute un service
 * sans clé : un modèle local sans clé ne serait pas pris), retiré avec @astratra/ai 2.1.0.
 */
function fournisseur(id: string, service: ServiceIa, delais: Delais): Provider {
  return {
    id,
    models: [{ id: service.modele }],
    // Un modèle sur cette machine : rien ne sort.
    ...(surLaMachine(service.adresse) ? { external: false } : {}),
    async call(question, ctx) {
      const enCours = ctx.etat as EtatQuestion;
      const signal = ctx.signal as AbortSignal | undefined;
      const appel: EtatAppel = { refus: false, tropLent: false };
      try {
        const reponse = await FORMATS[service.format]!(service, String(question), {
          fetch: fetchDuService(service, appel, delais.premiereReponseMs),
          signal,
          timeoutMs: delais.totalMs,
          onText: ctx.onText as ((texte: string) => void) | undefined,
          jetons: service.jetons,
        });
        if (reponse.status < 200 || reponse.status >= 300) throw erreurDuService(reponse.status, 'le service a répondu ' + reponse.status);
        if (!reponse.text) throw appel.refus ? erreurDuService(451, 'refus') : erreurDuService(502, 'réponse vide');
        return reponse.text;
      } catch (erreur) {
        // La page partie, ou la réponse coupée par la route : ce n'est pas une panne du service.
        if (signal?.aborted) throw Object.assign(erreur instanceof Error ? erreur : new Error(String(erreur)), { abandon: true });
        const panne = appel.tropLent ? erreurDuService(504, 'aucune réponse en ' + delais.premiereReponseMs / 1000 + ' s') : erreur;
        // Des mots sont déjà partis : le secours ne reprend pas, jamais deux réponses mêlées. Contournement (le routeur
        // passerait au secours après le premier mot), retiré avec @astratra/ai 2.1.0.
        if (enCours.ecrit) (ctx.couper as (raison: unknown) => void)(panne);
        throw panne;
      }
    },
  };
}

/** Le routeur d'une IA : ses services dans l'ordre, un disjoncteur chacun. */
function routeurDe(services: ServiceIa[], delais: Delais): ProviderRouter {
  const disjoncteurs = createBreakerPool({
    create: (id) => createCircuitBreaker({ name: id, isFailure: (erreur) => !(erreur as { abandon?: boolean } | null)?.abandon && isProviderOutage(erreur) }),
  });
  return createProviderRouter({
    providers: services.map((service, i) => fournisseur('service-' + (i + 1), service, delais)),
    breakers: disjoncteurs,
    // Tous au repos : on essaie quand même, plutôt que de refuser sans avoir rien demandé.
    whenAllCooling: 'try',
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

/*
 * La vérification des secrets en flux, mot par mot : contournement (les garde-fous n'ont pas de vérification en flux,
 * et le texte montré par le pack perd ses blancs de fin), retiré avec @astratra/ai 2.1.0.
 */

/** Où finit le dernier mot entier ; un bloc de clé privée ne compte qu'entier, de -----BEGIN à -----END. */
function finDesMotsEntiers(texte: string): number {
  let bout = 0;
  for (const m of texte.matchAll(/\s+/g)) bout = (m.index ?? 0) + m[0].length;
  const bloc = texte.lastIndexOf('-----BEGIN');
  if (bloc >= 0 && texte.indexOf('-----END', bloc) < 0) bout = Math.min(bout, bloc);
  return bout;
}

// Des suites possibles d'un mot pas encore fini : si l'une en fait un secret, le mot attend d'être fini pour partir.
const SUITES = ['A'.repeat(64), '-' + 'A'.repeat(64), '_' + 'A'.repeat(64), 'A'.repeat(64) + '.' + 'A'.repeat(64), 'A'.repeat(64) + '.eyJ' + 'A'.repeat(64) + '.' + 'A'.repeat(64)];

/** Ce début de mot peut-il devenir un secret (une clé, un jeton) ? Seul son préfixe public (« sk- ») part alors. */
function peutDevenirUnSecret(mot: string): boolean {
  if (!mot) return false;
  if (mot.startsWith('-')) return true;
  return SUITES.some((suite) => findPersonalData(mot + suite, SECRETS).some((secret) => secret.start < mot.length));
}

/** Le début du mot où tombe cette position. */
function debutDuMot(texte: string, position: number): number {
  let debut = position;
  while (debut > 0 && !/\s/.test(texte[debut - 1]!)) debut--;
  return debut;
}

/** La raison d'un échec, pour la page : un refus, un service débordé, ou une panne. */
function raisonDe(erreur: unknown): number | undefined {
  const toutes = [erreur, ...(((erreur as { errors?: unknown[] } | null)?.errors) ?? [])].filter((e) => (e as { code?: string } | null)?.code !== 'CIRCUIT_OPEN');
  const derniere = toutes.at(-1) as { statusCode?: number } | undefined;
  return derniere?.statusCode;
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
      // Coupée par la route elle-même : une réponse trop longue, ou une panne après les premiers mots.
      const coupure = new AbortController();
      const signal = AbortSignal.any([arret.signal, coupure.signal]);
      // Les secrets que la personne a donnés dans sa question peuvent revenir dans la réponse ; les autres, jamais.
      const permis = new Set(findPersonalData(question, SECRETS).map((s) => s.key));
      const etat: EtatQuestion = { ecrit: false };
      let recu = '';
      let verifie = 0;
      let tropLong = false;
      // Ce qui est fini et pas encore parti passe le détecteur des garde-fous (un secret est retiré), puis part vers la
      // page, aussitôt : la vérification se fait mot par mot, pendant que la réponse s'écrit.
      const avancer = (jusquAuBout: boolean) => {
        let bout = jusquAuBout ? recu.length : finDesMotsEntiers(recu);
        // Le mot en cours part tout de suite, sauf s'il peut encore devenir un secret.
        if (!jusquAuBout && !peutDevenirUnSecret(recu.slice(bout))) bout = recu.length;
        if (bout <= verifie || arret.signal.aborted) return;
        // Vérifié depuis le début du mot en cours : un secret n'est jamais lu à moitié.
        const debut = debutDuMot(recu, verifie);
        const fuites = findPersonalData(recu.slice(debut, bout), SECRETS).filter((secret) => !permis.has(secret.key));
        let sur = '';
        let curseur = verifie;
        for (const fuite of fuites.sort((x, y) => x.start - y.start)) {
          const de = Math.max(debut + fuite.start, curseur);
          const a = Math.min(debut + fuite.end, bout);
          if (a <= curseur) continue;
          sur += recu.slice(curseur, de) + '[secret retiré]';
          curseur = a;
        }
        sur += recu.slice(curseur, bout);
        verifie = bout;
        etat.ecrit = true;
        envoyer({ t: sur });
      };
      const recevoir = (montre: string) => {
        // Le texte montrable entier jusqu'ici ; au secours, il repart de zéro (seulement si rien n'est parti).
        if (montre.length > reponseMax) {
          tropLong = true;
          coupure.abort();
          montre = montre.slice(0, reponseMax);
        }
        if (verifie > 0 && !montre.startsWith(recu.slice(0, verifie))) return;
        recu = montre;
        avancer(false);
      };
      let issue: 'ok' | 'trop-long' | 'refus' | 'occupe' | 'panne' = 'ok';
      let raison = '';
      try {
        const reponse = await entree.routeur.ask(question, {}, { signal, onText: recevoir, etat, couper: (r: unknown) => coupure.abort(r) });
        // La réponse entière : celle qu'on n'a pas pu montrer en cours de route (un service sans flux, un texte qui
        // commence par du JSON) part aussi, d'un coup.
        if (typeof reponse === 'string' && reponse.startsWith(recu.slice(0, verifie))) {
          if (reponse.length > reponseMax) tropLong = true;
          recu = reponse.slice(0, reponseMax);
        }
        avancer(true);
        if (tropLong) issue = 'trop-long';
        else if (!etat.ecrit) { issue = 'panne'; raison = 'réponse vide'; }
      } catch (erreur) {
        if (tropLong) {
          avancer(true);
          issue = 'trop-long';
        } else {
          const statut = raisonDe(erreur);
          issue = statut === 451 ? 'refus' : statut === 429 ? 'occupe' : 'panne';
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
