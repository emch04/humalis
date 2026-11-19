/** Le serveur produit et la machine exécutent les mêmes fonctions de transport et de lecture JSON. */
type RefuserApi = new (message: string) => Error;
type LireApi = (Refus: RefuserApi, adresse: string, champs?: Record<string, unknown>, environnement?: string) => Promise<unknown>;
type LireChamp = (objet: unknown, champ: string) => unknown;
type LireListe = (Refus: RefuserApi, valeur: unknown) => unknown[];

export const lireApiExterne: LireApi = async (Refus, adresse, champs, environnement) => {
  const reglage = environnement === undefined ? adresse : process.env[environnement]?.trim();
  if (!reglage) throw new Refus(`API externe : réglez « ${environnement} » dans l’environnement du serveur.`);
  const url = URL.parse(reglage);
  if (!url || url.username || url.password || (url.protocol !== 'https:' && !(environnement !== undefined && url.protocol === 'http:'))) {
    throw new Refus('API externe : adresse invalide. Indiquez une adresse HTTPS ou réglez une adresse HTTP(S) dans l’environnement.');
  }

  const signal = AbortSignal.timeout(10_000);
  const erreurReseau = () => new Refus(signal.aborted ? 'API externe : délai de 10 secondes dépassé.' : 'API externe : la requête réseau a échoué.');
  const corps = champs === undefined ? undefined : JSON.stringify(champs);
  let reponse;
  try {
    reponse = await fetch(url, {
      method: corps === undefined ? 'GET' : 'POST',
      headers: corps === undefined ? undefined : { 'content-type': 'application/json' },
      body: corps,
      redirect: 'manual',
      signal,
    });
  } catch {
    throw erreurReseau();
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

export const champApiExterne: LireChamp = (objet, champ) =>
  objet !== null && typeof objet === 'object' ? Object.getOwnPropertyDescriptor(objet, champ)?.value : undefined;

export const listeApiExterne: LireListe = (Refus, valeur) => {
  if (!Array.isArray(valeur)) throw new Refus('« pour chaque » attend une liste.');
  return valeur;
};

/** Ces fonctions autonomes sont émises avec leurs signatures, sans import du compilateur dans le projet produit. */
export function codeApiExterne(): string {
  return `type RefuserApi = new (message: string) => Error;
type LireApi = (Refus: RefuserApi, adresse: string, champs?: Record<string, unknown>, environnement?: string) => Promise<unknown>;
type LireChamp = (objet: unknown, champ: string) => unknown;
type LireListe = (Refus: RefuserApi, valeur: unknown) => unknown[];

export const lireApiExterne: LireApi = ${lireApiExterne.toString()};
export const champApiExterne: LireChamp = ${champApiExterne.toString()};
export const listeApiExterne: LireListe = ${listeApiExterne.toString()};
`;
}
