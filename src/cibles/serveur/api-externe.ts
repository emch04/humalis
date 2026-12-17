/** Le serveur produit et la machine exécutent les mêmes fonctions de transport et de lecture JSON. */
type RefuserApi = new (message: string) => Error;
type CleApi = { variable?: string; place?: { genre: 'autorisation' } | { genre: 'entete' | 'parametre'; nom: string }; entetes?: Record<string, string> };
type LireApi = (Refus: RefuserApi, adresse: string, champs?: Record<string, unknown>, environnement?: string, cle?: CleApi) => Promise<unknown>;
type LireChamp = (objet: unknown, champ: string) => unknown;
type LireListe = (Refus: RefuserApi, valeur: unknown) => unknown[];
type NommerApi = (valeur: unknown, noms: [string, string][]) => unknown;

export const lireApiExterne: LireApi = async (Refus, adresse, champs, environnement, cle) => {
  const reglage = environnement === undefined ? adresse : process.env[environnement]?.trim();
  if (!reglage) throw new Refus(`API externe : réglez « ${environnement} » dans l’environnement du serveur.`);
  const url = URL.parse(reglage);
  if (!url || url.username || url.password || (url.protocol !== 'https:' && !(environnement !== undefined && url.protocol === 'http:'))) {
    throw new Refus('API externe : adresse invalide. Indiquez une adresse HTTPS ou réglez une adresse HTTP(S) dans l’environnement.');
  }
  // Une source à jeton secret : la clé est lue dans l'environnement, jamais écrite dans le code.
  const entetes = new Headers({ accept: 'application/json', 'user-agent': 'Humalis', ...(cle?.entetes ?? {}) });
  if (cle?.variable !== undefined) {
    const secret = process.env[cle.variable]?.trim();
    if (!secret) throw new Refus(`API externe : réglez « ${cle.variable} » dans l’environnement du serveur.`);
    if (cle.place?.genre === 'entete') entetes.set(cle.place.nom, secret);
    else if (cle.place?.genre === 'parametre') url.searchParams.set(cle.place.nom, secret);
    else entetes.set('authorization', `Bearer ${secret}`);
  }

  const corps = champs === undefined ? undefined : JSON.stringify(champs);
  if (corps !== undefined) entetes.set('content-type', 'application/json');
  let signal = AbortSignal.timeout(10_000);
  const erreurReseau = () => new Refus(signal.aborted ? 'API externe : délai de 10 secondes dépassé.' : 'API externe : la requête réseau a échoué.');
  let reponse;
  // Une API qui répond « trop de requêtes » (429) : on attend ce qu'elle demande (une minute au plus), une seule fois.
  for (let essai = 0; ; essai++) {
    try {
      reponse = await fetch(url, { method: corps === undefined ? 'GET' : 'POST', headers: entetes, body: corps, redirect: 'manual', signal });
    } catch {
      throw erreurReseau();
    }
    if (reponse.status !== 429 || essai > 0) break;
    void reponse.body?.cancel().catch(() => undefined);
    const demande = Number(reponse.headers.get('retry-after'));
    await new Promise((fin) => setTimeout(fin, Math.min(60, Number.isFinite(demande) && demande > 0 ? demande : 5) * 1000));
    signal = AbortSignal.timeout(10_000);
  }
  if (!reponse.ok) {
    void reponse.body?.cancel().catch(() => undefined);
    throw new Refus(`API externe : statut HTTP ${reponse.status}.`);
  }

  const tailleMax = 5_000_000;
  const tropGrande = () => new Refus('API externe : la réponse dépasse 5 Mo.');
  if (Number(reponse.headers.get('content-length')) > tailleMax) {
    void reponse.body?.cancel().catch(() => undefined);
    throw tropGrande();
  }
  if (!reponse.body) throw new Refus('API externe : JSON invalide (réponse vide).');
  const lecteur = reponse.body.getReader();
  const morceaux = [];
  let taille = 0;
  try {
    for (;;) {
      const morceau = await lecteur.read().catch(() => { throw erreurReseau(); });
      if (morceau.done) break;
      taille += morceau.value.byteLength;
      if (taille > tailleMax) {
        void lecteur.cancel().catch(() => undefined);
        throw tropGrande();
      }
      morceaux.push(morceau.value);
    }
  } finally {
    lecteur.releaseLock();
  }
  try {
    const texte = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(morceaux, taille));
    return JSON.parse(texte);
  } catch {
    throw new Refus('API externe : JSON invalide dans la réponse.');
  }
};

/** Le champ d'un objet reçu ; sur une liste, le champ de chaque élément (« m.staff.edges.node », comme « panier.prix »). */
export const champApiExterne: LireChamp = (objet, champ) =>
  Array.isArray(objet)
    ? objet.map((o) => (o !== null && typeof o === 'object' ? Object.getOwnPropertyDescriptor(o, champ)?.value : undefined))
    : objet !== null && typeof objet === 'object' ? Object.getOwnPropertyDescriptor(objet, champ)?.value : undefined;

/** Les noms d'une API, traduits vers ceux du programme, ou l'inverse à l'envoi : dans les objets et les listes. */
export const nommerApiExterne: NommerApi = (valeur, noms) => {
  if (Array.isArray(valeur)) return valeur.map((v) => nommerApiExterne(v, noms));
  if (valeur === null || typeof valeur !== 'object') return valeur;
  const table = new Map(noms);
  const traduits = new Set(Object.keys(valeur).map((nom) => table.get(nom)));
  return Object.fromEntries(Object.entries(valeur).filter(([nom]) => table.has(nom) || !traduits.has(nom)).map(([nom, v]) => [table.get(nom) ?? nom, nommerApiExterne(v, noms)]));
};

export const listeApiExterne: LireListe = (Refus, valeur) => {
  if (!Array.isArray(valeur)) throw new Refus('« pour chaque » attend une liste.');
  return valeur;
};

/** Les champs « depuis "…" » d'une requête : chaque nom de l'API une fois, dans les deux sens. */
export function nomsDeLaRequete(depuis: [string, string][] | undefined): { recus: [string, string][]; envoyes: [string, string][]; dansLApi: (nom: string) => string } | undefined {
  if (!depuis?.length) return undefined;
  const recus = [...new Map(depuis)];
  return { recus, envoyes: recus.map(([api, page]) => [page, api]), dansLApi: (nom) => recus.find(([, page]) => page === nom)?.[0] ?? nom };
}

/** Ces fonctions autonomes sont émises avec leurs signatures, sans import du compilateur dans le projet produit. */
export function codeApiExterne(): string {
  return `type RefuserApi = new (message: string) => Error;
type CleApi = { variable?: string; place?: { genre: 'autorisation' } | { genre: 'entete' | 'parametre'; nom: string }; entetes?: Record<string, string> };
type LireApi = (Refus: RefuserApi, adresse: string, champs?: Record<string, unknown>, environnement?: string, cle?: CleApi) => Promise<unknown>;
type LireChamp = (objet: unknown, champ: string) => unknown;
type LireListe = (Refus: RefuserApi, valeur: unknown) => unknown[];
type NommerApi = (valeur: unknown, noms: [string, string][]) => unknown;

export const lireApiExterne: LireApi = ${lireApiExterne.toString()};
export const champApiExterne: LireChamp = ${champApiExterne.toString()};
export const listeApiExterne: LireListe = ${listeApiExterne.toString()};
export const nommerApiExterne: NommerApi = ${nommerApiExterne.toString()};
`;
}
