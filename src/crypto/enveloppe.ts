/**
 * L'enveloppe signée, versionnée et agile, côté compilateur (ce que Humalis signe lui-même, et les essais).
 *
 * Le même format que le jumeau du pack de sécurité d'Astratra (`createEnvelope`), et que la signature entre services
 * du code produit (src/humalis/services.ts) :
 *
 *   <en-tête>.<corps>.<signature 1>[.<signature 2>…]      (chaque partie en base64url)
 *
 * - l'en-tête (JSON) : { v: version du format, u: usage, alg: [algorithmes], kid: [identifiant de chaque clé] } ;
 * - le corps : les octets signés ;
 * - une signature par algorithme, dans l'ordre de l'en-tête, chacune sur « astratra-envelope\0<usage>\0<en-tête>.<corps> ».
 *
 * Aucune rétrogradation : ce qu'on accepte (usage, algorithmes, clés, politique) vient seulement des réglages de
 * confiance, jamais de l'en-tête reçu. L'en-tête doit annoncer exactement les algorithmes réglés, dans cet ordre, et
 * chaque signature doit tenir. L'usage fait partie de ce qui est signé : une enveloppe d'un usage (service, jeton,
 * micrologiciel) ne vaut jamais pour un autre. Le registre des algorithmes est fermé.
 *
 * Politiques : `classique` (algorithmes classiques seuls), `transition` (le nouveau format est écrit ; l'ancien format
 * reste lu jusqu'à une date de fin, seulement avec les clés marquées anciennes), `hybride` (un algorithme classique et
 * un post-quantique, tous deux exigés : ES256 et ML-DSA-65).
 *
 * Aucune primitive n'est écrite ici : node:crypto (OpenSSL) signe et vérifie.
 */
import { createHash, createPrivateKey, createPublicKey, sign, verify, type KeyObject } from 'node:crypto';

export const VERSION_ENVELOPPE = 1;
const ETIQUETTE = 'astratra-envelope';
const USAGE = /^[a-z][a-z0-9-]{0,31}$/;
const BASE64URL = /^[A-Za-z0-9_-]+$/;
const ID_DE_CLE = /^[A-Za-z0-9_-]{1,64}$/;
const LONGUEUR_MAX = 1024 * 1024;

export type Politique = 'classique' | 'transition' | 'hybride';
export const POLITIQUES: readonly Politique[] = ['classique', 'transition', 'hybride'];

/**
 * Le registre fermé des algorithmes : tout ce qui n'y est pas est refusé.
 * - ES256 : ECDSA P-256 sur SHA-256, signature r‖s de 64 octets ;
 * - ML-DSA-65 : FIPS 204, niveau 3, signature de 3 309 octets ; ML-DSA pur, contexte vide, comme la RFC 9964 (ML-DSA
 *   dans JOSE et COSE) : la séparation des domaines est déjà dans ce qui est signé (étiquette et usage).
 */
export const ALGORITHMES: Readonly<Record<string, { famille: 'classique' | 'post-quantique'; longueur: number }>> = Object.freeze({
  ES256: Object.freeze({ famille: 'classique' as const, longueur: 64 }),
  'ML-DSA-65': Object.freeze({ famille: 'post-quantique' as const, longueur: 3309 }),
});

const MISES_EN_OEUVRE: Record<string, { controler(cle: KeyObject): void; signer(entree: Buffer, cle: KeyObject): Buffer; verifier(entree: Buffer, cle: KeyObject, signature: Buffer): boolean }> = {
  ES256: {
    controler(cle) {
      if (cle.asymmetricKeyType !== 'ec' || cle.asymmetricKeyDetails?.namedCurve !== 'prime256v1') throw new Error('ES256 demande une clé EC P-256.');
    },
    signer: (entree, cle) => sign('sha256', entree, { key: cle, dsaEncoding: 'ieee-p1363' }),
    verifier: (entree, cle, signature) => signature.length === 64 && verify('sha256', entree, { key: cle, dsaEncoding: 'ieee-p1363' }, signature),
  },
  'ML-DSA-65': {
    controler(cle) {
      if (cle.asymmetricKeyType !== 'ml-dsa-65') throw new Error('ML-DSA-65 demande une clé ML-DSA-65.');
    },
    signer: (entree, cle) => sign(null, entree, cle),
    verifier: (entree, cle, signature) => signature.length === 3309 && verify(null, entree, cle, signature),
  },
};

type Cle = string | Buffer | KeyObject;

const publique = (cle: Cle): KeyObject => (typeof cle === 'object' && 'type' in cle && !Buffer.isBuffer(cle) ? (cle.type === 'public' ? cle : createPublicKey(cle)) : createPublicKey(cle));
const privee = (cle: Cle): KeyObject => (typeof cle === 'object' && 'type' in cle && !Buffer.isBuffer(cle) ? cle : createPrivateKey(cle));

/** L'identifiant d'une clé : l'empreinte SHA-256 de sa clé publique (SPKI, DER), en base64url, tronquée à 96 bits. */
export const idDeCle = (cle: Cle): string => createHash('sha256').update(publique(cle).export({ type: 'spki', format: 'der' })).digest('base64url').slice(0, 16);

/** Ce que chaque signature couvre : l'étiquette, l'usage (séparation des domaines), l'en-tête et le corps encodés. */
export const entreeSignee = (usage: string, entete: string, corps: string): Buffer => Buffer.from(`${ETIQUETTE}\0${usage}\0${entete}.${corps}`, 'utf8');

/** Un morceau base64url canonique, ou null : aucun autre texte ne décode vers les mêmes octets. */
const decoder = (morceau: string): Buffer | null => {
  if (!BASE64URL.test(morceau)) return null;
  const octets = Buffer.from(morceau, 'base64url');
  return octets.toString('base64url') === morceau ? octets : null;
};

const memeListe = (a: unknown, b: readonly string[]): boolean => Array.isArray(a) && a.length === b.length && a.every((x, i) => x === b[i]);

export interface CleDeVerification {
  alg: string;
  cle: Cle;
  id?: string;
  /** Marquée ancienne : l'ancien format peut encore être vérifié avec elle, en transition et avant la date de fin. */
  ancienne?: boolean;
}

export interface ReglagesEnveloppe {
  usage: string;
  politique: Politique;
  algorithmes: string[];
  clesDeSignature?: Record<string, Cle>;
  clesDeVerification?: CleDeVerification[];
  clesRevoquees?: string[];
  /** Obligatoire en transition : après elle, l'ancien format est refusé. */
  transitionJusqua?: Date | number | string;
  longueurMax?: number;
  maintenant?: () => number;
}

export type RaisonDuRefus = 'mal-formee' | 'trop-longue' | 'version' | 'usage' | 'algorithme' | 'cle-inconnue' | 'cle-revoquee' | 'signature';
export type Verdict = { valide: true; corps: Buffer; cles: string[]; algorithmes: string[] } | { valide: false; raison: RaisonDuRefus };

export interface Enveloppe {
  sceller(corps: string | Buffer): string;
  ouvrir(enveloppe: unknown): Verdict;
  /** Les clés avec lesquelles l'ancien format peut encore être vérifié maintenant (transition seulement). */
  clesAnciennes(): { alg: string; id: string; cle: KeyObject }[];
  readonly politique: Politique;
  readonly usage: string;
}

export function creerEnveloppe(reglages: ReglagesEnveloppe): Enveloppe {
  const { usage, politique, algorithmes } = reglages;
  if (typeof usage !== 'string' || !USAGE.test(usage)) throw new Error("l'usage d'une enveloppe s'écrit en minuscules, chiffres et « - » (par exemple « service »).");
  if (!POLITIQUES.includes(politique)) throw new Error('la politique est « classique », « transition » ou « hybride ».');
  if (!Array.isArray(algorithmes) || algorithmes.length === 0) throw new Error('une enveloppe demande au moins un algorithme.');
  for (const alg of algorithmes) {
    if (!Object.prototype.hasOwnProperty.call(ALGORITHMES, alg)) throw new Error(`l'algorithme « ${alg} » n'est pas dans le registre (${Object.keys(ALGORITHMES).join(', ')}).`);
  }
  if (new Set(algorithmes).size !== algorithmes.length) throw new Error('un algorithme est donné deux fois.');
  const familles = algorithmes.map((alg) => ALGORITHMES[alg]!.famille);
  if (politique === 'hybride' && !(familles.includes('classique') && familles.includes('post-quantique'))) {
    throw new Error('la politique « hybride » demande un algorithme classique (ES256) et un algorithme post-quantique (ML-DSA-65).');
  }
  if (politique !== 'hybride' && familles.includes('post-quantique')) throw new Error(`la politique « ${politique} » ne prend que des algorithmes classiques.`);
  let fin = Number.NaN;
  if (politique === 'transition') {
    const t = reglages.transitionJusqua;
    fin = t instanceof Date ? t.getTime() : typeof t === 'number' ? t : typeof t === 'string' ? Date.parse(t) : Number.NaN;
    if (!Number.isFinite(fin)) throw new Error("la politique « transition » demande une date de fin (après elle, l'ancien format est refusé).");
  }
  const revoquees = new Set(reglages.clesRevoquees ?? []);
  const maintenant = reglages.maintenant ?? Date.now;
  const longueurMax = reglages.longueurMax ?? LONGUEUR_MAX;

  const cles = new Map<string, Map<string, { cle: KeyObject; ancienne: boolean }>>(algorithmes.map((alg) => [alg, new Map()]));
  for (const donnee of reglages.clesDeVerification ?? []) {
    const parAlg = cles.get(donnee.alg);
    if (!parAlg) throw new Error(`une clé de vérification nomme un algorithme qui n'est pas réglé (${donnee.alg}).`);
    const cle = publique(donnee.cle);
    MISES_EN_OEUVRE[donnee.alg]!.controler(cle);
    const id = donnee.id ?? idDeCle(cle);
    if (!ID_DE_CLE.test(id)) throw new Error("l'identifiant d'une clé s'écrit en lettres, chiffres, « - » ou « _ » (1 à 64).");
    parAlg.set(id, { cle, ancienne: donnee.ancienne === true });
  }

  const signataires = reglages.clesDeSignature
    ? algorithmes.map((alg) => {
        const donnee = reglages.clesDeSignature![alg];
        if (!donnee) throw new Error(`aucune clé de signature pour ${alg}.`);
        const cle = privee(donnee);
        MISES_EN_OEUVRE[alg]!.controler(cle);
        const id = idDeCle(cle);
        if (revoquees.has(id)) throw new Error(`la clé de signature « ${id} » est révoquée.`);
        return { alg, id, cle };
      })
    : null;

  const refus = (raison: RaisonDuRefus): Verdict => ({ valide: false, raison });

  return {
    politique,
    usage,
    sceller(corps) {
      if (!signataires) throw new Error('il faut une clé de signature pour sceller.');
      const octets = Buffer.isBuffer(corps) ? corps : Buffer.from(String(corps), 'utf8');
      const entete = Buffer.from(JSON.stringify({ v: VERSION_ENVELOPPE, u: usage, alg: algorithmes, kid: signataires.map((s) => s.id) }), 'utf8').toString('base64url');
      const encode = octets.toString('base64url');
      const entree = entreeSignee(usage, entete, encode);
      return [entete, encode, ...signataires.map((s) => MISES_EN_OEUVRE[s.alg]!.signer(entree, s.cle).toString('base64url'))].join('.');
    },
    ouvrir(enveloppe) {
      if (typeof enveloppe !== 'string' || enveloppe.length === 0) return refus('mal-formee');
      if (enveloppe.length > longueurMax) return refus('trop-longue');
      const parties = enveloppe.split('.');
      if (parties.length !== 2 + algorithmes.length) return refus('mal-formee');
      const [enteteEncode, corpsEncode, ...signatures] = parties as [string, string, ...string[]];
      const octetsEntete = decoder(enteteEncode);
      const corps = corpsEncode === '' ? Buffer.alloc(0) : decoder(corpsEncode);
      if (!octetsEntete || !corps) return refus('mal-formee');
      let entete: Record<string, unknown>;
      try {
        entete = JSON.parse(octetsEntete.toString('utf8')) as Record<string, unknown>;
      } catch {
        return refus('mal-formee');
      }
      if (!entete || typeof entete !== 'object' || Array.isArray(entete)) return refus('mal-formee');
      if (!memeListe(Object.keys(entete).sort(), ['alg', 'kid', 'u', 'v'])) return refus('mal-formee');
      if (entete.v !== VERSION_ENVELOPPE) return refus('version');
      if (entete.u !== usage) return refus('usage');
      if (!memeListe(entete.alg, algorithmes)) return refus('algorithme');
      const kid = entete.kid;
      if (!Array.isArray(kid) || kid.length !== algorithmes.length || !kid.every((k) => typeof k === 'string' && ID_DE_CLE.test(k))) return refus('mal-formee');
      const choisies: KeyObject[] = [];
      for (let i = 0; i < algorithmes.length; i++) {
        if (revoquees.has(kid[i] as string)) return refus('cle-revoquee');
        const connue = cles.get(algorithmes[i]!)!.get(kid[i] as string);
        if (!connue) return refus('cle-inconnue');
        choisies.push(connue.cle);
      }
      const entree = entreeSignee(usage, enteteEncode, corpsEncode);
      for (let i = 0; i < algorithmes.length; i++) {
        const signature = decoder(signatures[i]!);
        if (!signature) return refus('mal-formee');
        let bonne = false;
        try {
          bonne = MISES_EN_OEUVRE[algorithmes[i]!]!.verifier(entree, choisies[i]!, signature);
        } catch {
          bonne = false;
        }
        if (!bonne) return refus('signature');
      }
      return { valide: true, corps, cles: (kid as string[]).slice(), algorithmes: algorithmes.slice() };
    },
    clesAnciennes() {
      if (politique !== 'transition' || maintenant() > fin) return [];
      const trouvees: { alg: string; id: string; cle: KeyObject }[] = [];
      for (const [alg, parId] of cles) for (const [id, donnee] of parId) if (donnee.ancienne && !revoquees.has(id)) trouvees.push({ alg, id, cle: donnee.cle });
      return trouvees;
    },
  };
}
