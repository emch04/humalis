/**
 * Ce qui complète le code à six chiffres et les clés d'accès (securite.ts) :
 *   « double authentification par email et sms » : un code envoyé, valable dix minutes, une seule fois ;
 *   « appareils de confiance pendant 30 jours » : un appareil connu évite la deuxième étape, ou remplace le mot de passe
 *   dans une application ;
 *   « code avant de changer le mot de passe ».
 *
 * Le contrat, en plus de celui de securite.ts :
 *   POST /auth/login → { data: { etape: 'code', jeton, moyens: [{ moyen, indice }], confiance? } }
 *   POST /auth/double/envoyer { jeton, moyen } → 204 ; connecté : { moyen, but: 'reglage' | 'mot-de-passe' }
 *   POST /auth/double/moyen { moyen, numero?, motDePasse? } → { indice } (un code part)
 *   POST /auth/double/moyen/confirmer { moyen, code } → { codesSecours? }
 *   POST /auth/double/moyen/retirer { moyen, code } → 204
 *   POST /auth/appareil/connexion { appareil } → la session (comme /auth/login) et le nouveau secret de l'appareil
 *   GET  /auth/appareils-confiance, DELETE /auth/appareils-confiance/:id
 */
import type { ServeurRI } from '../../ri/types.js';

export const moyensDe = (serveur: ServeurRI): ('application' | 'email' | 'sms')[] => (serveur.doubleAuthentification ? serveur.moyensDouble ?? ['application'] : []);

/** Les réglages du SMS : une adresse qui prend un numéro et un texte, chez le service choisi. Aucun n'est imposé. */
export const ENV_SMS = `# Les codes par SMS : l'adresse du service qui les envoie. Sans elle, le SMS n'est pas proposé.
HUMALIS_SMS_ADRESSE=
# L'en-tête Authorization demandé par ce service, tel quel (« Bearer … » ou « Basic … »).
HUMALIS_SMS_AUTORISATION=
# json (par défaut) ou formulaire, puis le nom des deux champs, et les champs fixes du service (cle=valeur&cle=valeur).
HUMALIS_SMS_FORMAT=json
HUMALIS_SMS_CHAMP_NUMERO=to
HUMALIS_SMS_CHAMP_TEXTE=text
HUMALIS_SMS_CHAMPS=
# Le plafond d'envois par jour, pour que rien ne vide le compte du service.
HUMALIS_SMS_PAR_JOUR=200
`;

/** src/humalis/protection.ts */
export const PROTECTION = String.raw`import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { createSmsSender } from '@astratra/notify';
import type { PoolPostgres } from './stockage.js';

/**
 * Produit par Humalis : les codes envoyés (e-mail, SMS) et les appareils de confiance.
 * Un code n'est gardé qu'en empreinte, sert une fois et vit dix minutes ; trois envois et cinq erreurs par quart d'heure.
 * Un appareil porte un secret changé à chaque usage : un ancien secret qui revient ferme l'appareil.
 */
export type MoyenEnvoye = 'email' | 'sms';
export type But = 'connexion' | 'activation' | 'reglage' | 'mot-de-passe';
export interface MoyenDuCompte { moyen: MoyenEnvoye; cible: string; actif: boolean }
export interface AppareilConnu {
  id: string;
  compte: string;
  empreinte: string;
  /** Le secret d'avant : s'il revient, l'appareil a été copié. */
  avant: string;
  tourneLe: number;
  nom: string;
  /** Liée au mot de passe : elle ne vaut plus rien quand il change. */
  marque: string;
  fin: number;
  creeLe: number;
}
export interface MagasinProtection {
  moyens(compte: string): Promise<MoyenDuCompte[]>;
  garderMoyen(compte: string, moyen: MoyenEnvoye, cible: string, actif: boolean): Promise<void>;
  retirerMoyen(compte: string, moyen: MoyenEnvoye): Promise<void>;
  /** Un envoi de plus ; faux quand le quart d'heure est épuisé. */
  ouvrirCode(compte: string, but: string, empreinte: string, maintenant: number): Promise<boolean>;
  /** Le bon code ne passe qu'une fois ; « ferme » : trop d'erreurs dans ce quart d'heure. */
  essayerCode(compte: string, but: string, empreinte: string, maintenant: number): Promise<'bon' | 'faux' | 'ferme' | 'absent'>;
  garderAppareil(appareil: AppareilConnu): Promise<void>;
  appareil(id: string): Promise<AppareilConnu | null>;
  /** Vrai pour un seul des deux usages simultanés du même secret. */
  tournerAppareil(id: string, ancienne: string, nouvelle: string, maintenant: number, fin: number): Promise<boolean>;
  appareils(compte: string): Promise<AppareilConnu[]>;
  retirerAppareil(compte: string, id?: string): Promise<number>;
  oublier(compte: string): Promise<void>;
}

export const DUREE_CODE = 10 * 60 * 1000;
export const FENETRE = 15 * 60 * 1000;
const ENVOIS = 3;
const ERREURS = 5;
const APPAREILS_MAX = 20;

export function creerMagasinProtectionMemoire(): MagasinProtection {
  const moyens = new Map<string, MoyenDuCompte & { compte: string }>();
  const codes = new Map<string, { empreinte: string; fin: number; envois: number; erreurs: number; debut: number }>();
  const appareils = new Map<string, AppareilConnu>();
  const cle = (...parties: string[]) => JSON.stringify(parties);
  return {
    async moyens(compte) {
      return [...moyens.values()].filter((m) => m.compte === compte).map(({ moyen, cible, actif }) => ({ moyen, cible, actif }));
    },
    async garderMoyen(compte, moyen, cible, actif) {
      moyens.set(cle(compte, moyen), { compte, moyen, cible, actif });
    },
    async retirerMoyen(compte, moyen) {
      moyens.delete(cle(compte, moyen));
    },
    async ouvrirCode(compte, but, empreinte, maintenant) {
      const l = codes.get(cle(compte, but));
      if (!l || l.debut <= maintenant - FENETRE) {
        codes.set(cle(compte, but), { empreinte, fin: maintenant + DUREE_CODE, envois: 1, erreurs: 0, debut: maintenant });
        return true;
      }
      if (l.envois >= ENVOIS || l.erreurs >= ERREURS) return false;
      Object.assign(l, { empreinte, fin: maintenant + DUREE_CODE, envois: l.envois + 1 });
      return true;
    },
    async essayerCode(compte, but, empreinte, maintenant) {
      const l = codes.get(cle(compte, but));
      if (!l) return 'absent';
      if (l.erreurs >= ERREURS) return l.debut > maintenant - FENETRE ? 'ferme' : 'absent';
      if (l.empreinte === '' || l.fin <= maintenant) return 'absent';
      if (l.empreinte === empreinte) {
        l.empreinte = '';
        return 'bon';
      }
      l.erreurs += 1;
      return 'faux';
    },
    async garderAppareil(appareil) {
      appareils.set(appareil.id, { ...appareil });
    },
    async appareil(id) {
      const a = appareils.get(id);
      return a ? { ...a } : null;
    },
    async tournerAppareil(id, ancienne, nouvelle, maintenant, fin) {
      const a = appareils.get(id);
      if (!a || a.empreinte !== ancienne) return false;
      Object.assign(a, { empreinte: nouvelle, avant: ancienne, tourneLe: maintenant, fin });
      return true;
    },
    async appareils(compte) {
      return [...appareils.values()].filter((a) => a.compte === compte).map((a) => ({ ...a })).sort((a, b) => b.tourneLe - a.tourneLe);
    },
    async retirerAppareil(compte, id) {
      let n = 0;
      for (const a of [...appareils.values()]) if (a.compte === compte && (id === undefined || a.id === id)) n += Number(appareils.delete(a.id));
      return n;
    },
    async oublier(compte) {
      for (const [k, m] of moyens) if (m.compte === compte) moyens.delete(k);
      for (const k of codes.keys()) if ((JSON.parse(k) as string[])[0] === compte) codes.delete(k);
      for (const a of [...appareils.values()]) if (a.compte === compte) appareils.delete(a.id);
    },
  };
}

export function creerMagasinProtectionPostgres(pool: PoolPostgres): MagasinProtection {
  let prete: Promise<unknown> | undefined;
  const q = async (texte: string, valeurs?: unknown[]) => {
    await (prete ??= pool
      .query(
        'CREATE TABLE IF NOT EXISTS humalis_double_moyens (compte TEXT NOT NULL, moyen TEXT NOT NULL, cible TEXT NOT NULL, actif BOOLEAN NOT NULL DEFAULT false, PRIMARY KEY (compte, moyen));' +
          'CREATE TABLE IF NOT EXISTS humalis_codes_envoyes (compte TEXT NOT NULL, but TEXT NOT NULL, empreinte TEXT NOT NULL, fin BIGINT NOT NULL, envois INTEGER NOT NULL, erreurs INTEGER NOT NULL DEFAULT 0, debut BIGINT NOT NULL, PRIMARY KEY (compte, but));' +
          'CREATE TABLE IF NOT EXISTS humalis_appareils_confiance (id TEXT PRIMARY KEY, compte TEXT NOT NULL, empreinte TEXT NOT NULL, avant TEXT NOT NULL, tourne_le BIGINT NOT NULL, nom TEXT NOT NULL, marque TEXT NOT NULL, fin BIGINT NOT NULL, cree_le BIGINT NOT NULL);' +
          'CREATE INDEX IF NOT EXISTS humalis_appareils_confiance_compte ON humalis_appareils_confiance (compte);',
      )
      .catch((erreur: unknown) => {
        prete = undefined;
        throw erreur;
      }));
    return pool.query(texte, valeurs);
  };
  const lireAppareil = (l: Record<string, unknown>): AppareilConnu => ({
    id: String(l.id), compte: String(l.compte), empreinte: String(l.empreinte), avant: String(l.avant), tourneLe: Number(l.tourne_le),
    nom: String(l.nom), marque: String(l.marque), fin: Number(l.fin), creeLe: Number(l.cree_le),
  });
  return {
    async moyens(compte) {
      return (await q('SELECT moyen, cible, actif FROM humalis_double_moyens WHERE compte = $1 ORDER BY moyen', [compte])).rows.map((l) => ({ moyen: String(l.moyen) as MoyenEnvoye, cible: String(l.cible), actif: l.actif === true }));
    },
    async garderMoyen(compte, moyen, cible, actif) {
      await q('INSERT INTO humalis_double_moyens (compte, moyen, cible, actif) VALUES ($1, $2, $3, $4) ON CONFLICT (compte, moyen) DO UPDATE SET cible = EXCLUDED.cible, actif = EXCLUDED.actif', [compte, moyen, cible, actif]);
    },
    async retirerMoyen(compte, moyen) {
      await q('DELETE FROM humalis_double_moyens WHERE compte = $1 AND moyen = $2', [compte, moyen]);
    },
    async ouvrirCode(compte, but, empreinte, maintenant) {
      // Un quart d'heure passé : tout repart. Sinon la ligne ne change que s'il reste un envoi ; deux demandes à la fois se suivent.
      await q('DELETE FROM humalis_codes_envoyes WHERE debut <= $1', [maintenant - FENETRE]);
      const neuve = await q('INSERT INTO humalis_codes_envoyes (compte, but, empreinte, fin, envois, erreurs, debut) VALUES ($1, $2, $3, $4, 1, 0, $5) ON CONFLICT (compte, but) DO NOTHING RETURNING compte', [compte, but, empreinte, maintenant + DUREE_CODE, maintenant]);
      if (neuve.rows.length === 1) return true;
      return (await q('UPDATE humalis_codes_envoyes SET empreinte = $3, fin = $4, envois = envois + 1 WHERE compte = $1 AND but = $2 AND envois < ' + ENVOIS + ' AND erreurs < ' + ERREURS + ' RETURNING compte', [compte, but, empreinte, maintenant + DUREE_CODE])).rows.length === 1;
    },
    async essayerCode(compte, but, empreinte, maintenant) {
      const ouvert = ' WHERE compte = $1 AND but = $2 AND empreinte <> $3 AND fin > $4 AND erreurs < ' + ERREURS;
      if ((await q("UPDATE humalis_codes_envoyes SET empreinte = '' WHERE compte = $1 AND but = $2 AND empreinte = $3 AND fin > $4 AND erreurs < " + ERREURS + ' RETURNING compte', [compte, but, empreinte, maintenant])).rows.length === 1) return 'bon';
      if ((await q('UPDATE humalis_codes_envoyes SET erreurs = erreurs + 1' + ouvert + " AND empreinte <> '' RETURNING compte", [compte, but, empreinte, maintenant])).rows.length === 1) return 'faux';
      const l = (await q('SELECT erreurs, debut FROM humalis_codes_envoyes WHERE compte = $1 AND but = $2', [compte, but])).rows[0];
      return l && Number(l.erreurs) >= ERREURS && Number(l.debut) > maintenant - FENETRE ? 'ferme' : 'absent';
    },
    async garderAppareil(a) {
      await q('INSERT INTO humalis_appareils_confiance (id, compte, empreinte, avant, tourne_le, nom, marque, fin, cree_le) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)', [a.id, a.compte, a.empreinte, a.avant, a.tourneLe, a.nom, a.marque, a.fin, a.creeLe]);
    },
    async appareil(id) {
      const l = (await q('SELECT * FROM humalis_appareils_confiance WHERE id = $1', [id])).rows[0];
      return l ? lireAppareil(l) : null;
    },
    async tournerAppareil(id, ancienne, nouvelle, maintenant, fin) {
      return (await q('UPDATE humalis_appareils_confiance SET empreinte = $3, avant = $2, tourne_le = $4, fin = $5 WHERE id = $1 AND empreinte = $2 RETURNING id', [id, ancienne, nouvelle, maintenant, fin])).rows.length === 1;
    },
    async appareils(compte) {
      return (await q('SELECT * FROM humalis_appareils_confiance WHERE compte = $1 ORDER BY tourne_le DESC', [compte])).rows.map(lireAppareil);
    },
    async retirerAppareil(compte, id) {
      return (id === undefined
        ? await q('DELETE FROM humalis_appareils_confiance WHERE compte = $1 RETURNING id', [compte])
        : await q('DELETE FROM humalis_appareils_confiance WHERE compte = $1 AND id = $2 RETURNING id', [compte, id])).rows.length;
    },
    async oublier(compte) {
      for (const table of ['humalis_double_moyens', 'humalis_codes_envoyes', 'humalis_appareils_confiance']) await q('DELETE FROM ' + table + ' WHERE compte = $1', [compte]);
    },
  };
}

const TELEPHONE = /^\+[1-9]\d{7,14}$/;
/** Un numéro international (« +33 6 12 34 56 78 ») ; null s'il manque le pays. */
export function numeroInternational(texte: unknown): string | null {
  if (typeof texte !== 'string' || texte.length > 40) return null;
  const numero = texte.trim().replace(/^00/, '+').replace(/[\s().-]/g, '');
  return TELEPHONE.test(numero) ? numero : null;
}
/** Ce qu'on montre d'une adresse ou d'un numéro avant la connexion : de quoi la reconnaître, jamais la donner. */
export function masquer(moyen: MoyenEnvoye, cible: string): string {
  if (moyen === 'sms') return '•• •• ' + cible.slice(-2);
  const [nom = '', domaine = ''] = cible.split('@');
  return nom.slice(0, 1) + '•••@' + domaine.slice(0, 1) + '•••' + (domaine.includes('.') ? domaine.slice(domaine.lastIndexOf('.')) : '');
}

export interface Sms { pret(): boolean; envoyer(numero: string, texte: string): Promise<boolean> }
/** Le SMS part vers le service choisi dans le .env : en JSON ou en formulaire, avec les noms de champs qu'il attend. */
export function creerSms({ env = process.env, envoi = fetch, horloge = Date.now }: { env?: Record<string, string | undefined>; envoi?: typeof fetch; horloge?: () => number } = {}): Sms {
  const partis: number[] = [];
  const pret = () => /^https:\/\//.test(env.HUMALIS_SMS_ADRESSE ?? '') || (env.NODE_ENV !== 'production' && /^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(env.HUMALIS_SMS_ADRESSE ?? ''));
  const service = createSmsSender({
    maxLength: 160,
    logger: { info() {}, warn() {}, error() {} },
    transport: async ({ to, text }: { to: string; text: string }) => {
      const champs: Record<string, string> = { ...Object.fromEntries(new URLSearchParams(env.HUMALIS_SMS_CHAMPS ?? '')), [env.HUMALIS_SMS_CHAMP_NUMERO || 'to']: to, [env.HUMALIS_SMS_CHAMP_TEXTE || 'text']: text };
      const formulaire = env.HUMALIS_SMS_FORMAT === 'formulaire';
      const reponse = await envoi(env.HUMALIS_SMS_ADRESSE!, {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(15_000),
        headers: { 'content-type': formulaire ? 'application/x-www-form-urlencoded' : 'application/json', ...(env.HUMALIS_SMS_AUTORISATION ? { authorization: env.HUMALIS_SMS_AUTORISATION } : {}) },
        body: formulaire ? new URLSearchParams(champs).toString() : JSON.stringify(champs),
      });
      if (!reponse.ok) throw new Error('le service de SMS a répondu ' + reponse.status);
      return true;
    },
  });
  return {
    pret,
    async envoyer(numero, texte) {
      if (!pret()) return false;
      while (partis.length > 0 && partis[0]! <= horloge() - 24 * 60 * 60 * 1000) partis.shift();
      if (partis.length >= (Number(env.HUMALIS_SMS_PAR_JOUR) || 200)) {
        console.warn('SMS non envoyé : le plafond du jour est atteint (HUMALIS_SMS_PAR_JOUR).');
        return false;
      }
      partis.push(horloge());
      const { sent, simulated } = await service.send(numero, texte);
      if (!sent) console.warn('SMS non envoyé : le service choisi a refusé.');
      return sent && simulated !== true;
    },
  };
}

export class RefusProtection extends Error {
  constructor(readonly statut: number, message: string, readonly plus: Record<string, unknown> = {}) {
    super(message);
  }
}
type CompteProtege = { id?: unknown; email?: unknown; passwordHash?: unknown };

export function creerProtection({ magasin, cle, nom, permis, jours, emails, sms, chiffrer, dechiffrer, horloge = Date.now }: {
  magasin: MagasinProtection;
  /** Une clé dérivée du secret du serveur : les empreintes ne se calculent pas sans elle. */
  cle: Buffer;
  nom: string;
  permis: readonly string[];
  jours: number;
  emails?: { pret(): boolean; envoyer(message: { a: string; sujet: string; texte: string }): Promise<boolean> };
  sms?: Sms;
  chiffrer: (texte: string) => string;
  dechiffrer: (texte: string) => string;
  horloge?: () => number;
}) {
  const empreinte = (...parties: string[]) => createHmac('sha256', cle).update(JSON.stringify(parties)).digest('hex');
  const egales = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
  /** Ce qui lie un appareil au mot de passe du moment. */
  const marqueDe = (compte: CompteProtege) => empreinte('marque', String(compte.id), typeof compte.passwordHash === 'string' ? compte.passwordHash : '');
  const possible = (moyen: MoyenEnvoye) => permis.includes(moyen) && (moyen === 'email' ? emails?.pret() === true : sms?.pret() === true);
  /** L'e-mail est toujours celui du compte : le changer change aussi où part le code. */
  const cibleDe = (compte: CompteProtege, ligne: MoyenDuCompte | undefined, moyen: MoyenEnvoye): string | null => {
    if (moyen === 'email') return typeof compte.email === 'string' && compte.email.includes('@') ? compte.email : null;
    return ligne ? dechiffrer(ligne.cible) : null;
  };
  const DUREE = jours * 24 * 60 * 60 * 1000;

  const protection = {
    possible,
    async actifs(compte: CompteProtege): Promise<{ moyen: MoyenEnvoye; indice: string }[]> {
      const sortie: { moyen: MoyenEnvoye; indice: string }[] = [];
      for (const l of await magasin.moyens(String(compte.id))) {
        const cible = l.actif ? cibleDe(compte, l, l.moyen) : null;
        if (cible) sortie.push({ moyen: l.moyen, indice: masquer(l.moyen, cible) });
      }
      return sortie;
    },
    async estActif(id: string): Promise<boolean> {
      return (await magasin.moyens(id)).some((l) => l.actif);
    },
    /** Envoie un code ; rend ce qu'on peut montrer de la destination. */
    async envoyer(compte: CompteProtege, but: But, moyen: unknown): Promise<string> {
      if ((moyen !== 'email' && moyen !== 'sms') || !permis.includes(moyen) && !(moyen === 'email' && but === 'mot-de-passe')) throw new RefusProtection(400, "ce moyen n'existe pas ici");
      if (moyen === 'email' ? !emails?.pret() : !sms?.pret()) throw new RefusProtection(503, "ce serveur ne peut pas envoyer ce code pour l'instant");
      const id = String(compte.id);
      const ligne = (await magasin.moyens(id)).find((l) => l.moyen === moyen);
      if (but !== 'activation' && but !== 'mot-de-passe' && !ligne?.actif) throw new RefusProtection(400, "ce moyen n'est pas actif sur ce compte");
      const cible = cibleDe(compte, ligne, moyen);
      if (!cible) throw new RefusProtection(400, moyen === 'sms' ? 'ajoutez d\'abord votre numéro' : "ce compte n'a pas d'adresse e-mail");
      const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
      if (!(await magasin.ouvrirCode(id, but, empreinte('code', id, but, code), horloge()))) throw new RefusProtection(429, 'trois codes sont déjà partis : attendez un quart d\'heure, ou prenez un autre moyen');
      const pourquoi = but === 'mot-de-passe' ? 'changer votre mot de passe' : but === 'connexion' ? 'vous connecter' : 'confirmer ce réglage';
      const parti = moyen === 'sms'
        ? await sms!.envoyer(cible, code + ' est votre code ' + nom.slice(0, 40) + '. Ne le donnez à personne.')
        : await emails!.envoyer({ a: cible, sujet: 'Votre code ' + nom + ' : ' + code, texte: 'Bonjour,\n\n' + 'Votre code pour ' + pourquoi + ' : ' + code + '\n\nIl est valable dix minutes et ne sert qu\'une fois. Ne le donnez à personne.\n' + 'Si vous n\'avez rien demandé, changez votre mot de passe.\n' });
      if (!parti) throw new RefusProtection(502, "le code n'a pas pu partir : réessayez, ou prenez un autre moyen");
      return masquer(moyen, cible);
    },
    async verifier(id: string, but: But, code: unknown): Promise<void> {
      const texte = typeof code === 'string' ? code.replace(/\s/g, '') : '';
      if (!/^\d{6}$/.test(texte)) throw new RefusProtection(401, 'ce code est incorrect');
      const resultat = await magasin.essayerCode(id, but, empreinte('code', id, but, texte), horloge());
      if (resultat === 'bon') return;
      if (resultat === 'ferme') throw new RefusProtection(429, 'trop de codes incorrects : réessayez dans quelques minutes');
      throw new RefusProtection(401, resultat === 'absent' ? 'ce code n\'est plus valable : demandez-en un autre' : 'ce code est incorrect');
    },
    /** Garde un numéro en attente de son code ; l'adresse e-mail est celle du compte. */
    async preparer(compte: CompteProtege, moyen: MoyenEnvoye, numero: unknown): Promise<void> {
      const id = String(compte.id);
      if ((await magasin.moyens(id)).some((l) => l.moyen === moyen && l.actif)) throw new RefusProtection(409, 'ce moyen est déjà actif sur ce compte');
      let cible = '';
      if (moyen === 'sms') {
        const lu = numeroInternational(numero);
        if (!lu) throw new RefusProtection(400, 'écrivez le numéro avec son pays, par exemple +33 6 12 34 56 78');
        cible = chiffrer(lu);
      }
      await magasin.garderMoyen(id, moyen, cible, false);
    },
    async activer(id: string, moyen: MoyenEnvoye): Promise<void> {
      const ligne = (await magasin.moyens(id)).find((l) => l.moyen === moyen);
      if (!ligne) throw new RefusProtection(400, 'commencez par demander un code');
      await magasin.garderMoyen(id, moyen, ligne.cible, true);
    },
    retirer: (id: string, moyen: MoyenEnvoye) => magasin.retirerMoyen(id, moyen),

    // ─── Les appareils de confiance ───

    /** Un appareil de plus, après une deuxième étape réussie : son secret ne se lit qu'ici, une fois. */
    async nouvelAppareil(compte: CompteProtege, nomAppareil: unknown): Promise<string | null> {
      if (jours <= 0) return null;
      const id = randomBytes(16).toString('base64url');
      const secret = randomBytes(32).toString('base64url');
      const anciens = (await magasin.appareils(String(compte.id))).slice(APPAREILS_MAX - 1);
      for (const a of anciens) await magasin.retirerAppareil(String(compte.id), a.id);
      await magasin.garderAppareil({ id, compte: String(compte.id), empreinte: empreinte('appareil', id, secret), avant: '', tourneLe: horloge(), nom: typeof nomAppareil === 'string' && nomAppareil.trim() ? nomAppareil.trim().slice(0, 80) : 'Appareil', marque: marqueDe(compte), fin: horloge() + DUREE, creeLe: horloge() });
      return id + '.' + secret;
    },
    /** De qui est cet appareil ; null s'il n'est plus connu. Rien ne change encore. */
    async reconnaitre(valeur: unknown): Promise<{ id: string; compte: string; copie: boolean } | null> {
      if (jours <= 0 || typeof valeur !== 'string' || valeur.length > 200) return null;
      const [id, secret] = valeur.split('.');
      if (!id || !secret) return null;
      const a = await magasin.appareil(id);
      if (!a || a.fin <= horloge()) return null;
      const recue = empreinte('appareil', id, secret);
      if (egales(recue, a.empreinte)) return { id, compte: a.compte, copie: false };
      return a.avant !== '' && egales(recue, a.avant) ? { id, compte: a.compte, copie: true } : null;
    },
    /**
     * L'appareil sert : son secret change. Rend le nouveau, ou null si l'appareil ne vaut plus rien pour ce compte.
     * Un ancien secret juste remplacé (deux onglets à la fois) est refusé sans rien fermer pendant trente secondes ; ensuite,
     * c'est une copie : l'appareil est retiré, et l'appelant ferme les sessions du compte.
     */
    async employer(valeur: unknown, compte: CompteProtege): Promise<{ valeur: string } | { copie: true } | null> {
      const lu = await protection.reconnaitre(valeur);
      if (!lu || lu.compte !== String(compte.id)) return null;
      const a = await magasin.appareil(lu.id);
      if (!a) return null;
      if (lu.copie) {
        if (horloge() - a.tourneLe <= 30_000) return null;
        await magasin.retirerAppareil(a.compte, a.id);
        return { copie: true };
      }
      if (!egales(a.marque, marqueDe(compte))) {
        await magasin.retirerAppareil(a.compte, a.id);
        return null;
      }
      const secret = randomBytes(32).toString('base64url');
      return (await magasin.tournerAppareil(a.id, a.empreinte, empreinte('appareil', a.id, secret), horloge(), horloge() + DUREE)) ? { valeur: a.id + '.' + secret } : null;
    },
    async appareils(id: string): Promise<{ id: string; nom: string; creeLe: number; serviLe: number; fin: number }[]> {
      return (await magasin.appareils(id)).filter((a) => a.fin > horloge()).map((a) => ({ id: a.id, nom: a.nom, creeLe: a.creeLe, serviLe: a.tourneLe, fin: a.fin }));
    },
    retirerAppareil: (compte: string, id?: string) => magasin.retirerAppareil(compte, id),
  };
  return protection;
}
export type Protection = ReturnType<typeof creerProtection>;
`;
