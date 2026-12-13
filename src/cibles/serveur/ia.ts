/**
 * « ia », « ia "rapide" », « connecte peut demander a ia » : la route produite. Le service de chaque IA se choisit
 * dans le .env, sans rien par défaut ; la question passe par @astratra/ai (routeur des services, secours, repos après
 * un refus, disjoncteur par service, réponse au fil de l'eau) et la réponse par le détecteur de ses garde-fous (@astratra/ai/guards)
 * avant de partir vers la page. La clé reste sur le serveur ; chaque compte a un plafond.
 */
import type { ServeurRI } from '../../ri/types.js';
import { variableIa } from '../../analyse/noms-ia.js';
import { gardeAction } from './separation.js';

/** Le module IA est écrit si une page peut interroger l'IA, si le serveur s'en sert lui-même, ou s'il a des agents. */
export const avecIa = (serveur: ServeurRI) => serveur.droitIa !== undefined || Boolean(serveur.iaServeur) || Boolean(serveur.agents?.length);
/** La route /auth/ia des pages : seulement avec « … peut demander a ia ». */
export const avecRouteIa = (serveur: ServeurRI) => serveur.droitIa !== undefined;

/** Les formes (« comme demande ») et les listes d'étiquettes du serveur, écrites dans les options du module. */
function outilsEcrits(serveur: ServeurRI): string {
  const schemas = serveur.iaSchemas?.length ? `, schemas: ${JSON.stringify(Object.fromEntries(serveur.iaSchemas.map((s) => [s.nom, s.schema])))}` : '';
  const etiquettes = serveur.iaEtiquettes?.length ? `, etiquettes: ${JSON.stringify(serveur.iaEtiquettes)}` : '';
  return schemas + etiquettes;
}

/** Les outils IA du serveur lui-même (actions, tâches) : un échec devient un refus, l'action est annulée. */
export const outilsIaServeur = (serveur: ServeurRI) => serveur.iaServeur ? `  // Les outils IA du serveur lui-même (actions, tâches) : la même porte que la route, la réponse vérifiée.
  const { demanderIaHumalis, classerIaHumalis } = creerOutilsIa(compterIa, process.env, { ias: ${JSON.stringify(iasDuServeur(serveur)).replace(/,/g, ', ')}${outilsEcrits(serveur)}, refus: (message, statut) => new Refus(message, statut) });
  void demanderIaHumalis;
  void classerIaHumalis;
` : '';

/** Une page envoie une image (« avec l'image photo ») : la route /auth/ia lit un corps jusqu'à 8 Mo. */
export const imagesIa = (serveur: ServeurRI) => Boolean(serveur.iaImages);

/** Les IA du serveur : « » pour l'IA sans nom, puis les IA nommées. */
export const iasDuServeur = (serveur: ServeurRI): string[] => serveur.ias ?? [''];

export const routeIa = (serveur: ServeurRI) => `      const routeIa = express.Router();
      routeIa.post('/', ${gardeAction(serveur.droitIa!)}, csrfMiddleware, creerIa(compterIa, process.env, { ias: ${JSON.stringify(iasDuServeur(serveur)).replace(/,/g, ', ')}${outilsEcrits(serveur)} }));
      app.use('/auth/ia', routeIa);
`;

/** Les lignes du .env.exemple : l'IA sans nom telle qu'avant, puis les réglages de chaque IA nommée. */
export function envIa(serveur: ServeurRI): string {
  const ias = iasDuServeur(serveur);
  const nommees = ias.filter((nom) => nom !== '');
  const iasAvecPrix = new Set((serveur.agents ?? []).filter((a) => a.maxEuros !== undefined).map((a) => a.ia));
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
  if (iasAvecPrix.has('')) {
    lignes.push(
      '# Le prix des jetons de cette IA, en euros par million de jetons (0 pour un modèle local) : exigé par « au plus … euros par conversation ».',
      'HUMALIS_IA_PRIX_ENTREE=',
      'HUMALIS_IA_PRIX_SORTIE=',
    );
  }
  for (const nom of nommees) {
    const v = 'HUMALIS_IA_' + variableIa(nom);
    lignes.push(`# L'IA « ${nom} » (« ia "${nom}" ») : les mêmes réglages, à son nom, et son second service facultatif.`);
    for (const suffixe of ['', '_2']) for (const reglage of ['ADRESSE', 'MODELE', 'CLE', 'FORMAT']) lignes.push(`${v}_${reglage}${suffixe}=`);
    lignes.push(`# Sa longueur maximale, et son plafond par compte et par heure, compté à part (vides : les réglages communs).`, `${v}_JETONS=`, `${v}_PAR_HEURE=`);
    if (iasAvecPrix.has(nom)) {
      lignes.push(
        `# Le prix des jetons de l'IA « ${nom} », en euros par million de jetons (0 pour un modèle local) : exigé par « au plus … euros par conversation ».`,
        `${v}_PRIX_ENTREE=`,
        `${v}_PRIX_SORTIE=`,
      );
    }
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
import { createAnthropicProvider, createBreakerPool, createGeminiProvider, createOpenAICompatibleProvider, createProviderRouter, createResponsesProvider, isProviderOutage, type ChatRequest, type Provider, type ProviderRouter } from '@astratra/ai';
import { createStreamingLeakFilter, findPersonalData, frameUntrusted, type PersonalDataType } from '@astratra/ai/guards';
import { createCircuitBreaker } from '@astratra/resilience';

/**
 * Produit par Humalis : une question à l'IA, sa réponse envoyée à la page au fil de l'eau.
 * Chaque IA du serveur (« ia », « ia "rapide" ») a son service, choisi dans le .env, jamais dans le programme ; la
 * question passe par le routeur de @astratra/ai : le service, puis son secours (_2) s'il échoue avant d'avoir écrit un
 * mot (jamais après) ; un service débordé (429) se repose ; un service en panne a son disjoncteur ; la réponse passe le
 * filtre des secrets des garde-fous (@astratra/ai/guards) pendant qu'elle s'écrit.
 *
 * Les outils IA (« comme demande », « avec l'image photo », « classer … parmi […] ») passent par la même porte, depuis
 * une page (la route /auth/ia) ou depuis le serveur lui-même (actions, tâches) : la réponse d'une fiche est demandée par
 * le schéma de sa forme, puis vérifiée ici contre lui (le pack ne valide pas) ; une réponse à côté est refusée, jamais
 * rangée à moitié. Les valeurs insérées dans une question ({message}) partent encadrées comme des données : une
 * consigne cachée dans une fiche lue ne devient pas une consigne.
 */
const LONGUEUR_MAX = 20000;
// Le service doit commencer à répondre dans ce délai ; ensuite, la réponse prend le temps qu'il faut, jusqu'au plafond.
const DELAI_PREMIERE_REPONSE = 60_000;
const DELAI_TOTAL = 10 * 60_000;
// Une réponse plus longue est coupée : un service détraqué n'écrit pas sans fin vers la page.
const REPONSE_MAX = 200_000;
// Les secrets qu'une réponse ne porte jamais, sauf si la personne les a écrits dans sa question.
const SECRETS: PersonalDataType[] = ['apiKey', 'jwt', 'privateKey'];
// Une image jointe : 5 Mo au plus, et seulement ces types, reconnus à leurs premiers octets.
export const IMAGE_MAX = 5 * 1024 * 1024;
const TYPES_IMAGE = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
// Une question en morceaux : au plus 200 morceaux.
const MORCEAUX_MAX = 200;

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

/** Le sous-ensemble de JSON Schema qu'écrit Humalis (src/analyse/ia-outils.ts), et que ce module vérifie. */
export type SchemaIa =
  | { type: 'string'; minLength?: number; maxLength?: number; format?: 'date' | 'email' | 'uri'; enum?: string[] }
  | { type: 'number' | 'integer'; minimum?: number; maximum?: number }
  | { type: 'boolean' }
  | { type: 'null' }
  | { type: 'array'; items: SchemaIa; minItems?: number; maxItems?: number }
  | { type: 'object'; properties: Record<string, SchemaIa>; required: string[]; additionalProperties: false }
  | { anyOf: SchemaIa[] };

/** Un morceau d'une question : « t », le texte écrit dans le programme ; « d », une valeur insérée, lue comme une donnée. */
export type MorceauQuestion = { t: string } | { d: string };

/** Une image jointe : son type annoncé et ses octets en base64 (ou une adresse data:image/…;base64,…). */
export interface ImageIa { type: string; donnees: string }

/** Ce qu'on demande à l'IA. « comme » : la réponse est une fiche de cette forme ; « etiquettes » : l'une d'elles. */
export interface DemandeIa {
  ia?: string;
  question: string | MorceauQuestion[];
  comme?: string;
  image?: ImageIa | string;
  etiquettes?: string[];
}

/** Un refus dit à la personne : son statut HTTP et son message. */
export class ErreurIa extends Error {
  constructor(message: string, readonly statut: number) {
    super(message);
    this.name = 'ErreurIa';
  }
}

interface Delais { premiereReponseMs: number; totalMs: number }

/** Ce qui part au service : le texte de la question, une image, et la forme de la réponse. */
interface Invite { texte: string; images?: { mimeType: string; data: string }[]; sortie?: { nom: string; schema: SchemaIa } }

/** La requête du pack, quel que soit le format : la sortie structurée part par « responseFormat » (Messages, Responses). */
function versRequete(invite: unknown): ChatRequest {
  if (typeof invite === 'string') return { messages: [{ role: 'user', text: invite }] };
  const i = invite as Invite;
  return {
    messages: [{ role: 'user', text: i.texte, ...(i.images?.length ? { images: i.images } : {}) }],
    ...(i.sortie ? { responseFormat: { schema: i.sortie.schema as Record<string, unknown>, name: i.sortie.nom } } : {}),
  } as ChatRequest;
}

/** La requête d'un tour d'agent : consigne système, transcription (avec appels/résultats d'outils) et outils natifs. */
function versRequeteAgent(tour: unknown): ChatRequest {
  const t = tour as { system?: string; messages?: unknown[]; tools?: unknown[] };
  return {
    ...(t.system ? { system: t.system } : {}),
    messages: (t.messages ?? []) as ChatRequest['messages'],
    ...(t.tools?.length ? { tools: t.tools as ChatRequest['tools'] } : {}),
  };
}

/** Ce que chaque fournisseur du pack reçoit, quel que soit le format. */
function communs(id: string, service: ServiceIa, delais: Delais, detaille = false) {
  return {
    id,
    models: [{ id: service.modele }],
    fetch: globalThis.fetch as never,
    timeoutMs: delais.totalMs,
    firstByteTimeoutMs: delais.premiereReponseMs,
    // La température reste celle du service ; la longueur aussi, sauf HUMALIS_IA_JETONS.
    temperature: null,
    maxTokens: service.jetons > 0 ? Math.floor(service.jetons) : null,
    toRequest: detaille ? versRequeteAgent : versRequete,
    ...(detaille ? { detailed: true } : {}),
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
const FORMATS: Record<string, (id: string, service: ServiceIa, delais: Delais, detaille?: boolean) => Provider> = {
  // Le format de discussion compatible OpenAI : l'adresse jusqu'à /v1 (streamUsage en mode détaillé pour le compte exact des jetons).
  openai: (id, service, delais, detaille) => createOpenAICompatibleProvider({ ...communs(id, service, delais, detaille), ...(detaille ? { streamUsage: true } : {}), url: avecChemin(service.adresse, '/chat/completions') }),
  // Le format de Gemini : l'adresse jusqu'à /models, la clé en x-goog-api-key (obligatoire pour ce format).
  gemini: (id, service, delais, detaille) => createGeminiProvider({ ...communs(id, service, delais, detaille), getKey: () => service.cle, endpoint: avecChemin(service.adresse, '/models') }),
  // Le format Messages d'Anthropic : l'adresse jusqu'à /v1 ; la longueur y est obligatoire (1 200 sans HUMALIS_IA_JETONS).
  anthropic: (id, service, delais, detaille) => {
    const { maxTokens, ...reste } = communs(id, service, delais, detaille);
    return createAnthropicProvider({ ...reste, ...(maxTokens ? { maxTokens } : {}), url: avecChemin(service.adresse, '/messages') });
  },
  // Le format Responses (OpenAI, Open Responses : Ollama, LM Studio, vLLM), sans état : l'adresse jusqu'à /v1.
  responses: (id, service, delais, detaille) => createResponsesProvider({ ...communs(id, service, delais, detaille), url: avecChemin(service.adresse, '/responses') }),
};
// Les formats qui ne marchent pas sans clé.
const AVEC_CLE = new Set(['gemini']);

/**
 * La sortie structurée des formats qui la prennent dans le corps du modèle (« extra ») et non dans la requête :
 * compatible OpenAI (response_format) et Gemini (generationConfig). Messages et Responses la lisent dans « responseFormat ».
 */
function extraDeSortie(format: string, sortie: NonNullable<Invite['sortie']>, service: ServiceIa): Record<string, unknown> | undefined {
  if (format === 'openai') return { response_format: { type: 'json_schema', json_schema: { name: sortie.nom, strict: true, schema: sortie.schema } } };
  if (format === 'gemini') return { generationConfig: { responseMimeType: 'application/json', responseJsonSchema: sortie.schema, ...(service.jetons > 0 ? { maxOutputTokens: Math.floor(service.jetons) } : {}) } };
  return undefined;
}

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
function routeurDe(services: ServiceIa[], delais: Delais, detaille = false): ProviderRouter {
  const disjoncteurs = createBreakerPool({
    create: (id) => createCircuitBreaker({ name: id, isFailure: (erreur) => !(erreur as { abandon?: boolean } | null)?.abandon && isProviderOutage(erreur) }),
  });
  const fournisseurs = services.map((service, i): Provider => {
    const fournisseur = FORMATS[service.format]!('service-' + (i + 1), service, delais, detaille);
    return {
      ...fournisseur,
      // La page partie, ou la réponse coupée par la route : ce n'est pas une panne du service, le disjoncteur l'ignore.
      async call(question, ctx, modele) {
        // Une réponse en fiche : le schéma part par le corps du modèle pour les formats qui l'y attendent.
        const sortie = typeof question === 'object' && question ? (question as Invite).sortie : undefined;
        const extra = sortie ? extraDeSortie(service.format, sortie, service) : undefined;
        const choisi = extra ? { ...modele, extra: { ...((modele as { extra?: Record<string, unknown> }).extra ?? {}), ...extra } } : modele;
        try {
          return await fournisseur.call(question, ctx, choisi);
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
  /** Les formes que l'IA peut remplir (« comme demande ») : leur schéma, tiré des champs par Humalis. */
  schemas?: Record<string, SchemaIa>;
  /** Les listes d'étiquettes des « classer … parmi […] » ; une page envoie le numéro de la sienne. */
  etiquettes?: string[][];
  premiereReponseMs?: number;
  reponseMax?: number;
}

/** Ce qu'il faut dire à la page d'un échec : un refus, un service débordé, ou une panne. */
export function issueDe(erreur: unknown): 'refus' | 'occupe' | 'panne' {
  const toutes = [erreur, ...(((erreur as { errors?: unknown[] } | null)?.errors) ?? [])].filter((e) => (e as { code?: string } | null)?.code !== 'CIRCUIT_OPEN');
  const derniere = toutes.at(-1) as { statusCode?: number; code?: string; refused?: boolean } | undefined;
  if (derniere?.refused || derniere?.code === 'AI_REFUSED') return 'refus';
  return derniere?.statusCode === 429 ? 'occupe' : 'panne';
}

export const MESSAGES_ISSUES = {
  refus: "L'IA a refusé de répondre à cette demande.",
  occupe: "L'IA est très demandée : réessayez dans un instant.",
  panne: "L'IA n'a pas répondu : réessayez dans un instant.",
};
export const STATUTS_ISSUES = { refus: 451, occupe: 429, panne: 503 };

const aLui = (objet: object, cle: string) => Object.prototype.hasOwnProperty.call(objet, cle);

/** Une question en morceaux, lue de façon sûre ; undefined si elle ne convient pas. */
function morceauxDe(valeur: unknown): MorceauQuestion[] | undefined {
  if (!Array.isArray(valeur) || valeur.length === 0 || valeur.length > MORCEAUX_MAX) return undefined;
  const morceaux: MorceauQuestion[] = [];
  for (const m of valeur) {
    if (!m || typeof m !== 'object' || Array.isArray(m)) return undefined;
    const cles = Object.keys(m);
    if (cles.length !== 1) return undefined;
    const t = (m as { t?: unknown }).t;
    const d = (m as { d?: unknown }).d;
    if (cles[0] === 't' && typeof t === 'string') morceaux.push({ t });
    else if (cles[0] === 'd' && typeof d === 'string') morceaux.push({ d });
    else return undefined;
  }
  return morceaux;
}

/** La longueur d'une question, avant l'encadrement des valeurs insérées. */
const longueurDe = (question: string | MorceauQuestion[]) => (typeof question === 'string' ? question.length : question.reduce((n, m) => n + ('t' in m ? m.t.length : m.d.length), 0));

/** Le texte de la question : le texte du programme tel quel, chaque valeur insérée encadrée comme une donnée. */
export function texteDeQuestion(question: string | MorceauQuestion[]): string {
  if (typeof question === 'string') return question;
  return question.map((m) => ('t' in m ? m.t : '\n' + frameUntrusted(m.d, { source: 'valeur' }) + '\n')).join('');
}

/** Le texte qui ressort des secrets que la personne n'a pas écrits elle-même. */
export function sansSecrets(texte: string, question = ''): string {
  const permis = new Set(findPersonalData(question, SECRETS).map((s) => s.key));
  let sortie = '';
  const filtre = createStreamingLeakFilter({ types: SECRETS, allowed: (secret) => permis.has(secret.key), replacement: '[secret retiré]', onText: (m) => { sortie += m; } });
  filtre.push(texte);
  filtre.end();
  return sortie;
}

/** Les premiers octets de chaque type d'image accepté. */
function typeReconnu(octets: Uint8Array): string | undefined {
  const debut = (...attendus: number[]) => attendus.every((o, i) => octets[i] === o);
  if (debut(0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (debut(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png';
  if (debut(0x47, 0x49, 0x46, 0x38) && (octets[4] === 0x37 || octets[4] === 0x39) && octets[5] === 0x61) return 'image/gif';
  if (debut(0x52, 0x49, 0x46, 0x46) && octets[8] === 0x57 && octets[9] === 0x45 && octets[10] === 0x42 && octets[11] === 0x50) return 'image/webp';
  return undefined;
}

/**
 * Une image jointe, vérifiée : du base64 propre, 5 Mo au plus, un type accepté reconnu à ses premiers octets, et le
 * même que celui annoncé. Un faux type (un fichier quelconque renommé, un SVG, un HTML) est refusé.
 */
export function lireImage(image: unknown): { mimeType: string; data: string } | { refus: string } {
  let annonce: unknown;
  let donnees: unknown;
  if (typeof image === 'string') {
    const m = /^data:([a-z0-9.+/-]+);base64,(.*)$/is.exec(image);
    if (!m) return { refus: "l'image doit être une image en base64 (data:image/…;base64,…)" };
    annonce = m[1]!.toLowerCase();
    donnees = m[2];
  } else if (image && typeof image === 'object' && !Array.isArray(image)) {
    annonce = (image as { type?: unknown }).type;
    donnees = (image as { donnees?: unknown }).donnees;
  }
  if (typeof annonce !== 'string' || typeof donnees !== 'string') return { refus: "l'image doit porter son type et ses octets en base64" };
  if (!TYPES_IMAGE.includes(annonce.toLowerCase())) return { refus: "l'image doit être une image JPEG, PNG, WebP ou GIF (ici : « " + annonce.slice(0, 40) + ' »)' };
  if (donnees.length > Math.ceil(IMAGE_MAX / 3) * 4 + 4) return { refus: "l'image dépasse 5 Mo" };
  const propre = donnees.replace(/\s+/g, '');
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(propre) || propre.length % 4 !== 0) return { refus: "l'image n'est pas du base64 valide" };
  const octets = Buffer.from(propre, 'base64');
  if (octets.length === 0) return { refus: "l'image est vide" };
  if (octets.length > IMAGE_MAX) return { refus: "l'image dépasse 5 Mo" };
  const reconnu = typeReconnu(octets);
  if (!reconnu) return { refus: "le fichier joint n'est pas une image JPEG, PNG, WebP ou GIF" };
  if (reconnu !== annonce.toLowerCase()) return { refus: "le type annoncé de l'image (" + annonce + ") ne correspond pas à son contenu (" + reconnu + ')' };
  return { mimeType: reconnu, data: propre };
}

const lisible = (chemin: string) => (chemin ? '« ' + chemin + ' »' : 'la réponse');

/** Une date AAAA-MM-JJ qui existe. */
function dateValide(texte: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texte);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3]);
}

/** La première raison pour laquelle une valeur ne suit pas le schéma ; undefined si elle le suit en entier. */
export function ecartAuSchema(valeur: unknown, schema: SchemaIa, chemin = ''): string | undefined {
  if ('anyOf' in schema) {
    const ecarts = schema.anyOf.map((s) => ecartAuSchema(valeur, s, chemin));
    return ecarts.some((e) => e === undefined) ? undefined : ecarts[0];
  }
  switch (schema.type) {
    case 'null':
      return valeur === null ? undefined : lisible(chemin) + ' doit être vide (null)';
    case 'boolean':
      return typeof valeur === 'boolean' ? undefined : lisible(chemin) + ' doit être vrai ou faux';
    case 'number':
    case 'integer': {
      if (typeof valeur !== 'number' || !Number.isFinite(valeur)) return lisible(chemin) + ' doit être un nombre';
      if (schema.type === 'integer' && !Number.isInteger(valeur)) return lisible(chemin) + ' doit être un nombre entier';
      if (schema.minimum !== undefined && valeur < schema.minimum) return lisible(chemin) + ' doit valoir au moins ' + schema.minimum;
      if (schema.maximum !== undefined && valeur > schema.maximum) return lisible(chemin) + ' doit valoir au plus ' + schema.maximum;
      return undefined;
    }
    case 'string': {
      if (typeof valeur !== 'string') return lisible(chemin) + ' doit être un texte';
      if (schema.enum && !schema.enum.includes(valeur)) return lisible(chemin) + ' doit être l’une de ces valeurs : ' + schema.enum.join(', ');
      if (schema.minLength !== undefined && valeur.length < schema.minLength) return lisible(chemin) + ' doit avoir au moins ' + schema.minLength + ' caractère(s)';
      if (schema.maxLength !== undefined && valeur.length > schema.maxLength) return lisible(chemin) + ' doit avoir au plus ' + schema.maxLength + ' caractères';
      if (schema.format === 'date' && !dateValide(valeur)) return lisible(chemin) + ' doit être une date (AAAA-MM-JJ)';
      if (schema.format === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valeur)) return lisible(chemin) + ' doit être une adresse e-mail';
      if (schema.format === 'uri' && !/^https?:\/\/\S+$/i.test(valeur)) return lisible(chemin) + ' doit être une adresse web';
      return undefined;
    }
    case 'array': {
      if (!Array.isArray(valeur)) return lisible(chemin) + ' doit être une liste';
      if (schema.minItems !== undefined && valeur.length < schema.minItems) return lisible(chemin) + ' doit avoir au moins ' + schema.minItems + ' élément(s)';
      if (schema.maxItems !== undefined && valeur.length > schema.maxItems) return lisible(chemin) + ' doit avoir au plus ' + schema.maxItems + ' éléments';
      for (let i = 0; i < valeur.length; i++) {
        const ecart = ecartAuSchema(valeur[i], schema.items, (chemin || 'liste') + '[' + (i + 1) + ']');
        if (ecart) return ecart;
      }
      return undefined;
    }
    case 'object': {
      if (!valeur || typeof valeur !== 'object' || Array.isArray(valeur)) return lisible(chemin) + ' doit être une fiche (un objet JSON)';
      for (const cle of Object.keys(valeur)) {
        if (!aLui(schema.properties, cle)) return 'le champ « ' + (chemin ? chemin + '.' : '') + cle.slice(0, 60) + ' » est en trop';
      }
      for (const cle of schema.required) {
        if (!aLui(valeur, cle)) return 'le champ « ' + (chemin ? chemin + '.' : '') + cle + ' » manque';
      }
      for (const [cle, sous] of Object.entries(schema.properties)) {
        const ecart = ecartAuSchema((valeur as Record<string, unknown>)[cle], sous, chemin ? chemin + '.' + cle : cle);
        if (ecart) return ecart;
      }
      return undefined;
    }
  }
}

/** La réponse lue comme un seul objet JSON : seule, ou seule dans un bloc de code « json » ; jamais un texte autour. */
export function jsonDeLaReponse(texte: string): { valeur: unknown } | undefined {
  let t = texte.trim();
  const bloc = /^\x60{3}(?:json)?\s*([\s\S]*?)\s*\x60{3}$/i.exec(t);
  if (bloc) t = bloc[1]!.trim();
  if (!t.startsWith('{') || !t.endsWith('}')) return undefined;
  try {
    return { valeur: JSON.parse(t) };
  } catch {
    return undefined;
  }
}

/** Un nom de schéma accepté par tous les formats : a-z, A-Z, 0-9, _ et -, 64 caractères au plus. */
const nomDeSchema = (nom: string) => (nom.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9_-]+/g, '_').slice(0, 64) || 'reponse');

/** La consigne d'un « classer » : écrite par Humalis ; le texte à classer part encadré comme une donnée. */
function consigneDeClassement(texte: string, etiquettes: string[]): MorceauQuestion[] {
  return [
    { t: 'Classe le texte ci-dessous dans exactement une de ces étiquettes : ' + etiquettes.map((e) => JSON.stringify(e)).join(', ') + '. Réponds par un objet JSON {"etiquette": "…"}, avec une de ces étiquettes, sans rien d\'autre.' },
    { d: texte },
  ];
}

/** L'étiquette lue dans la réponse : l'objet {"etiquette": "…"} demandé, ou l'étiquette seule ; sinon undefined. */
function etiquetteDe(texte: string, etiquettes: string[]): string | undefined {
  const json = jsonDeLaReponse(texte);
  if (json) {
    const v = json.valeur as Record<string, unknown>;
    return Object.keys(v).length === 1 && typeof v.etiquette === 'string' && etiquettes.includes(v.etiquette) ? v.etiquette : undefined;
  }
  const seule = texte.trim().replace(/^"(.*)"$/s, '$1');
  return etiquettes.includes(seule) ? seule : undefined;
}

/** Le compte qui pose la question : la personne connectée, sinon son adresse ; une tâche compte pour le serveur. */
function compteDe(req: unknown): string {
  if (!req) return 'serveur';
  const r = req as { user?: { id?: unknown }; ip?: unknown };
  if (r.user?.id !== undefined && r.user.id !== null) return String(r.user.id);
  return 'adresse:' + String(r.ip ?? 'inconnue');
}

/** Les routeurs des IA, partagés par la route et par le serveur, gardés tant que leurs réglages ne changent pas. */
const routeurs = new Map<string, { reglages: string; routeur: ProviderRouter }>();

function routeurPour(nom: string, services: ServiceIa[], delais: Delais, detaille = false): ProviderRouter {
  const cle = (detaille ? 'agent:' : '') + nom;
  const reglages = JSON.stringify([services, delais, detaille]);
  let entree = routeurs.get(cle);
  if (!entree || entree.reglages !== reglages) {
    entree?.routeur.stop();
    entree = { reglages, routeur: routeurDe(services, delais, detaille) };
    routeurs.set(cle, entree);
  }
  return entree.routeur;
}

/** Routeur détaillé (avec appels d'outils natifs) pour un agent, soumis au même plafond horaire par compte que les autres demandes. */
export async function preparerRouteurAgent(
  compter: Compter,
  env: Record<string, string | undefined>,
  ias: Set<string>,
  nom: string,
  compte: string,
  premiereReponseMs = DELAI_PREMIERE_REPONSE,
): Promise<ProviderRouter> {
  if (!ias.has(nom)) throw new ErreurIa("cette IA n'existe pas sur ce serveur", 400);
  const reglage = servicesIa(env, nom);
  if ('manque' in reglage) throw new ErreurIa(reglage.manque, 503);
  const propre = nom ? Number((env['HUMALIS_IA_' + variableIa(nom) + '_PAR_HEURE'] ?? '').trim()) : 0;
  const plafond = propre > 0 ? propre : Number(env.HUMALIS_IA_PAR_HEURE) || 30;
  const compteur = compte + '|' + (propre > 0 ? 'ia:' + variableIa(nom) + '|' : '') + new Date().toISOString().slice(0, 13);
  if ((await compter(compteur)) > plafond) throw new ErreurIa("vous avez posé beaucoup de questions : réessayez dans l'heure", 429);
  return routeurPour(nom, reglage.services, { premiereReponseMs, totalMs: DELAI_TOTAL }, true);
}

interface Contexte {
  compter: Compter;
  env: Record<string, string | undefined>;
  ias: Set<string>;
  schemas: Record<string, SchemaIa>;
  delais: Delais;
  reponseMax: number;
}

/** Avant d'interroger le service : l'IA existe, elle est réglée, le compte n'a pas passé son plafond. */
async function preparer(c: Contexte, nom: string, compte: string): Promise<ProviderRouter> {
  if (!c.ias.has(nom)) throw new ErreurIa("cette IA n'existe pas sur ce serveur", 400);
  const reglage = servicesIa(c.env, nom);
  if ('manque' in reglage) throw new ErreurIa(reglage.manque, 503);
  // Le plafond de cette IA (HUMALIS_IA_RAPIDE_PAR_HEURE) se compte à part ; sans lui, le plafond commun.
  const propre = nom ? Number((c.env['HUMALIS_IA_' + variableIa(nom) + '_PAR_HEURE'] ?? '').trim()) : 0;
  const plafond = propre > 0 ? propre : Number(c.env.HUMALIS_IA_PAR_HEURE) || 30;
  const compteur = compte + '|' + (propre > 0 ? 'ia:' + variableIa(nom) + '|' : '') + new Date().toISOString().slice(0, 13);
  if ((await c.compter(compteur)) > plafond) throw new ErreurIa("vous avez posé beaucoup de questions : réessayez dans l'heure", 429);
  return routeurPour(nom, reglage.services, c.delais);
}

/** L'invite d'une demande, vérifiée : la question, l'image et la forme de la réponse. */
function inviteDe(c: Contexte, demande: DemandeIa): Invite {
  const question = demande.etiquettes ? consigneDeClassement(typeof demande.question === 'string' ? demande.question : texteDeQuestion(demande.question), demande.etiquettes) : demande.question;
  const texte = texteDeQuestion(question);
  const invite: Invite = { texte };
  if (demande.image !== undefined) {
    const image = lireImage(demande.image);
    if ('refus' in image) throw new ErreurIa(image.refus, 400);
    invite.images = [image];
  }
  if (demande.comme !== undefined) {
    if (!aLui(c.schemas, demande.comme)) throw new ErreurIa("cette forme de réponse n'existe pas sur ce serveur", 400);
    invite.sortie = { nom: nomDeSchema(demande.comme), schema: c.schemas[demande.comme]! };
  } else if (demande.etiquettes) {
    invite.sortie = { nom: 'etiquette', schema: { type: 'object', properties: { etiquette: { type: 'string', enum: demande.etiquettes } }, required: ['etiquette'], additionalProperties: false } };
  }
  return invite;
}

/** Une réponse entière (une fiche, une étiquette, ou un texte sans flux), vérifiée avant d'être rendue. */
async function reponseEntiere(c: Contexte, demande: DemandeIa, compte: string, signal?: AbortSignal, pret?: ProviderRouter): Promise<unknown> {
  const nom = demande.ia ?? '';
  const invite = inviteDe(c, demande);
  const routeur = pret ?? (await preparer(c, nom, compte));
  let texte: string;
  try {
    // Demandée en flux, lue en silence : un modèle qui réfléchit longtemps envoie ses premiers octets tôt, et le délai de
    // première réponse garde son sens (sans flux, rien n'arrive avant la fin).
    const reponse = await routeur.ask(invite, {}, { ...(signal ? { signal } : {}), onText: () => undefined });
    texte = typeof reponse === 'string' ? reponse : '';
  } catch (erreur) {
    const issue = issueDe(erreur);
    // Jamais la clé ni la question dans le journal : seulement ce qui s'est passé.
    if (issue === 'panne') console.error("L'IA n'a pas répondu :", erreur instanceof Error ? erreur.message : String(erreur));
    throw new ErreurIa(MESSAGES_ISSUES[issue], STATUTS_ISSUES[issue]);
  }
  if (texte.length > c.reponseMax) throw new ErreurIa("La réponse de l'IA était trop longue : elle a été refusée.", 502);
  if (demande.etiquettes) {
    const etiquette = etiquetteDe(texte, demande.etiquettes);
    if (etiquette === undefined) throw new ErreurIa("La réponse de l'IA n'est pas une des étiquettes demandées (" + demande.etiquettes.join(', ') + "). Rien n'a été rangé.", 422);
    return etiquette;
  }
  if (demande.comme !== undefined) {
    const json = jsonDeLaReponse(texte);
    if (!json) throw new ErreurIa("La réponse de l'IA n'est pas une fiche « " + demande.comme + " » (un objet JSON seul). Rien n'a été rangé.", 422);
    const ecart = ecartAuSchema(json.valeur, c.schemas[demande.comme]!);
    if (ecart) throw new ErreurIa("La réponse de l'IA ne correspond pas à « " + demande.comme + ' » : ' + ecart + ". Rien n'a été rangé.", 422);
    return json.valeur;
  }
  return sansSecrets(texte, invite.texte);
}

/** Les réglages communs de la route et des outils du serveur. */
function contexteDe(compter: Compter, env: Record<string, string | undefined>, options: OptionsIa): Contexte {
  return {
    compter,
    env,
    ias: new Set(options.ias ?? ['']),
    schemas: options.schemas ?? {},
    delais: { premiereReponseMs: options.premiereReponseMs ?? DELAI_PREMIERE_REPONSE, totalMs: DELAI_TOTAL },
    reponseMax: options.reponseMax ?? REPONSE_MAX,
  };
}

/**
 * Les outils IA pour le serveur lui-même (actions, tâches, « quand … est cree ») : la réponse entière, vérifiée. Un
 * échec devient le refus du serveur (« refus ») : l'action est annulée, rien n'est rangé.
 */
export function creerOutilsIa(compter: Compter, env: Record<string, string | undefined> = process.env, options: OptionsIa & { refus?: (message: string, statut: number) => Error } = {}) {
  const c = contexteDe(compter, env, options);
  const refus = options.refus ?? ((message: string, statut: number) => new ErreurIa(message, statut));
  const enRefus = async <T>(faire: () => Promise<T>): Promise<T> => {
    try {
      return await faire();
    } catch (erreur) {
      if (erreur instanceof ErreurIa) throw refus(erreur.message, erreur.statut);
      throw erreur;
    }
  };
  return {
    /** « demander a ia "…" dans reponse », « … comme demande dans d » : la réponse (texte ou fiche vérifiée). */
    demanderIaHumalis: (demande: DemandeIa, req?: unknown) => enRefus(async () => {
      if (longueurDe(demande.question) === 0 || longueurDe(demande.question) > LONGUEUR_MAX) throw new ErreurIa('cette question est vide ou trop longue', 400);
      return reponseEntiere(c, demande, compteDe(req));
    }),
    /** « classer avis.texte parmi […] dans humeur » : toujours l'une des étiquettes. */
    classerIaHumalis: (texte: string, etiquettes: string[], req?: unknown) => enRefus(async () => {
      if (texte.length > LONGUEUR_MAX) throw new ErreurIa('ce texte est trop long pour être classé', 400);
      return reponseEntiere(c, { question: texte, etiquettes }, compteDe(req)) as Promise<string>;
    }),
  };
}

export function creerIa(compter: Compter, env: Record<string, string | undefined> = process.env, options: OptionsIa = {}): RequestHandler {
  const c = contexteDe(compter, env, options);
  const etiquettes = options.etiquettes ?? [];
  const reponseMax = c.reponseMax;
  return async (req, res, next) => {
    try {
      const corps = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      // « classer … parmi […] » : le texte à classer et le numéro d'une liste du serveur, jamais les étiquettes.
      const classement = aLui(corps, 'parmi');
      const parmi = corps.parmi;
      if (classement && (typeof parmi !== 'number' || !Number.isInteger(parmi) || parmi < 0 || parmi >= etiquettes.length)) {
        res.status(400).json({ erreur: "ces étiquettes n'existent pas sur ce serveur" });
        return;
      }
      const brute = classement ? corps.classer : corps.question;
      const question = typeof brute === 'string' ? brute : classement ? undefined : morceauxDe(brute);
      if (question === undefined || longueurDe(question) === 0 || (typeof question === 'string' && question.trim() === '') || longueurDe(question) > LONGUEUR_MAX) {
        res.status(400).json({ erreur: classement ? 'ce texte est vide ou trop long' : 'cette question est vide ou trop longue' });
        return;
      }
      const nom = corps.ia === undefined || classement ? '' : corps.ia;
      if (typeof nom !== 'string' || !c.ias.has(nom)) {
        res.status(400).json({ erreur: "cette IA n'existe pas sur ce serveur" });
        return;
      }
      const comme = corps.comme;
      if (comme !== undefined && (typeof comme !== 'string' || !aLui(c.schemas, comme))) {
        res.status(400).json({ erreur: "cette forme de réponse n'existe pas sur ce serveur" });
        return;
      }
      const demande: DemandeIa = { ia: nom, question, ...(comme !== undefined ? { comme } : {}), ...(aLui(corps, 'image') ? { image: corps.image as ImageIa } : {}), ...(classement ? { etiquettes: etiquettes[parmi as number]! } : {}) };
      // L'image, la forme et le plafond se vérifient avant d'ouvrir la réponse : un refus garde son statut.
      let invite: Invite;
      let routeur: ProviderRouter;
      try {
        invite = inviteDe(c, demande);
        routeur = await preparer(c, nom, compteDe(req));
      } catch (erreur) {
        if (erreur instanceof ErreurIa) {
          res.status(erreur.statut).json({ erreur: erreur.message });
          return;
        }
        throw erreur;
      }

      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
      const envoyer = (message: object) => res.write('data: ' + JSON.stringify(message) + '\n\n');
      const arret = new AbortController();
      res.on('close', () => arret.abort());

      // Une fiche ou une étiquette : la réponse entière, vérifiée, part d'un coup ({ v }).
      if (comme !== undefined || classement) {
        try {
          const valeur = await reponseEntiere(c, demande, compteDe(req), arret.signal, routeur);
          if (!arret.signal.aborted) envoyer({ v: valeur });
        } catch (erreur) {
          if (!(erreur instanceof ErreurIa)) throw erreur;
          if (!arret.signal.aborted) envoyer({ erreur: erreur.message });
        }
        res.end();
        return;
      }

      // Coupée par la route elle-même : une réponse trop longue.
      const coupure = new AbortController();
      const signal = AbortSignal.any([arret.signal, coupure.signal]);
      // Les secrets que la personne a donnés dans sa question peuvent revenir dans la réponse ; les autres, jamais.
      const permis = new Set(findPersonalData(invite.texte, SECRETS).map((s) => s.key));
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
        // Une question sans image ni morceau part telle quelle, comme avant ; sinon l'invite (image, valeurs encadrées).
        const envoi = typeof question === 'string' && !invite.images ? question : invite;
        // keepTrailingSpace : les blancs de fin restent dans le texte montré, le filtre sait quand un mot est fini.
        const reponse = await routeur.ask(envoi, {}, { signal, onText: recevoir, keepTrailingSpace: true });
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
        else if (issue === 'refus' || issue === 'occupe') envoyer({ erreur: MESSAGES_ISSUES[issue] });
        else if (issue === 'panne') {
          // Jamais la clé ni la question dans le journal : seulement ce qui s'est passé.
          console.error("L'IA n'a pas répondu :", raison);
          envoyer({ erreur: MESSAGES_ISSUES.panne });
        }
      }
      res.end();
    } catch (erreur) {
      next(erreur);
    }
  };
}
`;
