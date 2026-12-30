/**
 * Les clés d'accès (« connexion par cle d'acces ») et le code à six chiffres (« double authentification »).
 *
 * Le contrat, le même pour toutes les cibles :
 *   POST /auth/login → si le compte a le code : { data: { etape: 'code', jeton } }, pas de session
 *   POST /auth/google, /auth/apple → la même étape, si l'envoi porte etapeCode: true ; sinon 403 { code: 'code_requis' }
 *   POST /auth/double/verifier { jeton, code } → la session (comme /auth/login)
 *   GET  /auth/double → { actif, codesRestants, motDePasseRequis }
 *   POST /auth/double/activer { motDePasse? } → { secret, uri }
 *   POST /auth/double/confirmer { code } → { codesSecours }
 *   POST /auth/double/codes { code } → { codesSecours }
 *   POST /auth/double/desactiver { code } → 204 (tous les moyens)
 *   POST /auth/cle-acces/inscription/options { motDePasse? } → les options WebAuthn
 *   POST /auth/cle-acces/inscription/verifier { reponse, nom? } → { verifie: true }
 *   POST /auth/cle-acces/connexion/options → { ceremonie, options }
 *   POST /auth/cle-acces/connexion/verifier { ceremonie, reponse } → la session (comme /auth/login)
 *   GET  /auth/cle-acces, DELETE /auth/cle-acces/:id
 *
 * Tout ce qui touche WebAuthn passe par createWebauthnService de @astratra/security.
 */
import type { ServeurRI } from '../../ri/types.js';
import { ENV_SMS, moyensDe } from './protection.js';

export const avecSecurite = (serveur: ServeurRI) => Boolean(serveur.connexionCleAcces || serveur.doubleAuthentification || serveur.codeMotDePasse);

/** Dans creerServeur, une fois usersStore connu. */
export function codeCreationSecurite(serveur: ServeurRI): string {
  return `  const securite = creerSecurite({
    usersStore,
    magasin: magasinSecurite,
    jwtSecret,
    nom: ${JSON.stringify(serveur.nom)},
    verifierMotDePasse: async (compte, motDePasse) => typeof compte.passwordHash === 'string' && verifyPasswordHash(motDePasse, compte.passwordHash),
${serveur.doubleAuthentification ? `    moyens: ${JSON.stringify(moyensDe(serveur))},
    joursConfiance: ${serveur.appareilsConfiance ?? 0},
` : ''}${serveur.emails ? '    emails,\n' : ''}    // Un appareil de confiance copié : tout le compte se ferme, partout.
    fermerLesSessions: async (id) => {
      await ${serveur.routesMcp?.length ? 'revocationsDesSessions' : 'revocations'}.revokeAllForUser?.(id, Date.now());
      await renouvellement.revokeAllForUser(id);
      await ${serveur.routesMcp?.length ? 'revocationsDesSessions' : 'revocations'}.revokeAllForUser?.(id, Date.now());
    },
  });
${serveur.appareilsConfiance ? `  // « Se déconnecter partout » ferme toutes les sessions : un appareil de confiance, volé peut-être, en rouvrirait une. Il s'oublie avec elles.
  const fermerLesRenouvellements = renouvellement.revokeAllForUser.bind(renouvellement);
  renouvellement.revokeAllForUser = async (id: string) => {
    await fermerLesRenouvellements(id);
    await magasinSecurite.protection.retirerAppareil(id);
  };
` : ''}`;
}

/** Les routes, dans extendRoutes. */
export function codeRoutesSecurite(serveur: ServeurRI): string {
  const lignes: string[] = [`
      // Les portes où l'on devine un secret : limitées par adresse, en plus du compteur de chaque compte.
      const limiteSecurite = createLoginLimiter({ max: 30 }) as unknown as RequestHandler;
      const routeSecurite = express.Router();`];
  if (serveur.doubleAuthentification) {
    lignes.push(`      // « double authentification » : le code à six chiffres, après le mot de passe.
      routeSecurite.post('/auth/double/verifier', limiteSecurite, securite.verifierCode(issueSession));
      routeSecurite.get('/auth/double', lecturePrivee, ...acces.connecte, securite.etatDouble);
      routeSecurite.post('/auth/double/activer', limiteSecurite, ...acces.connecte, csrfMiddleware, securite.activerDouble);
      routeSecurite.post('/auth/double/confirmer', limiteSecurite, ...acces.connecte, csrfMiddleware, securite.confirmerDouble);
      routeSecurite.post('/auth/double/codes', limiteSecurite, ...acces.connecte, csrfMiddleware, securite.nouveauxCodes);
      routeSecurite.post('/auth/double/desactiver', limiteSecurite, ...acces.connecte, csrfMiddleware, securite.desactiverDouble);`);
    if (moyensDe(serveur).some((m) => m !== 'application')) {
      lignes.push(`      // « double authentification par email et sms » : le code part à la demande, avant la connexion (avec le jeton de l'étape) ou une fois connecté.
      routeSecurite.post('/auth/double/envoyer', limiteSecurite, securite.envoyerCode(authMiddleware, csrfMiddleware));
      routeSecurite.post('/auth/double/moyen', limiteSecurite, ...acces.connecte, csrfMiddleware, securite.ajouterMoyen);
      routeSecurite.post('/auth/double/moyen/confirmer', limiteSecurite, ...acces.connecte, csrfMiddleware, securite.confirmerMoyen);
      routeSecurite.post('/auth/double/moyen/retirer', limiteSecurite, ...acces.connecte, csrfMiddleware, securite.retirerMoyen);`);
    }
    if (serveur.appareilsConfiance) {
      lignes.push(`      // « appareils de confiance » : une application rend le secret que Face ID ou le code de l'appareil protège.
      routeSecurite.post('/auth/appareil/connexion', limiteSecurite, securite.connexionAppareil(issueSession));
      routeSecurite.get('/auth/appareils-confiance', lecturePrivee, ...acces.connecte, securite.listerAppareils);
      routeSecurite.delete('/auth/appareils-confiance/:id', ...acces.connecte, csrfMiddleware, securite.retirerAppareil);`);
    }
  }
  if (serveur.connexionCleAcces) {
    lignes.push(`      // « connexion par cle d'acces » : Face ID, Touch ID, Windows Hello. Une clé vaut déjà deux facteurs : elle ne demande pas de code.
      routeSecurite.post('/auth/cle-acces/connexion/options', limiteSecurite, securite.optionsConnexionCle);
      routeSecurite.post('/auth/cle-acces/connexion/verifier', limiteSecurite, securite.verifierConnexionCle(issueSession));
      routeSecurite.post('/auth/cle-acces/inscription/options', limiteSecurite, ...acces.connecte, csrfMiddleware, securite.optionsInscriptionCle);
      routeSecurite.post('/auth/cle-acces/inscription/verifier', limiteSecurite, ...acces.connecte, csrfMiddleware, securite.verifierInscriptionCle);
      routeSecurite.get('/auth/cle-acces', lecturePrivee, ...acces.connecte, securite.listerCles);
      routeSecurite.delete('/auth/cle-acces/:id', ...acces.connecte, csrfMiddleware, securite.retirerCle);
      // Ce que l'iPhone et Android lisent pour accepter ce domaine (WEBAUTHN_APPLE_APP, WEBAUTHN_ANDROID_APP).
      routeSecurite.get('/.well-known/apple-app-site-association', securite.associationApple);
      routeSecurite.get('/.well-known/assetlinks.json', securite.liensAndroid);`);
  }
  lignes.push('      app.use(routeSecurite);');
  return lignes.join('\n') + '\n';
}

/** Dans « avant », devant le pack : le mot de passe juste ne suffit plus quand le compte a le code. */
export function codeAvantSecurite(serveur: ServeurRI): string {
  return serveur.doubleAuthentification ? "\n  avant.post('/auth/login', createLoginLimiter({ max: 30 }) as unknown as RequestHandler, express.json({ limit: '16kb' }), renouvellementEnCookie(session.dureeMs, renouvellement), securite.apresMotDePasse);" : '';
}

export function envSecurite(serveur: ServeurRI): string {
  return `${serveur.doubleAuthentification ? `# La double authentification chiffre ses secrets avec ENCRYPTION_KEY (openssl rand -base64 32) : sans elle, elle reste fermée.
` : ''}${moyensDe(serveur).includes('sms') ? ENV_SMS : ''}${serveur.connexionCleAcces ? `# Les clés d'accès : les adresses exactes du site, séparées par des virgules. La première donne le domaine des clés.
WEBAUTHN_ALLOWED_ORIGINS=
# Le nom montré par le système au moment de créer une clé.
WEBAUTHN_RP_NAME=
# Pour l'application iPhone et Mac : équipe et identifiant, par exemple ABCDE12345.dev.exemple.app.
WEBAUTHN_APPLE_APP=
# Pour l'application Android : le nom du paquet, puis les empreintes SHA-256 de sa signature, séparés par des virgules.
WEBAUTHN_ANDROID_APP=
` : ''}`;
}

/** src/humalis/securite.ts */
export const SECURITE = String.raw`import { createHash, createHmac, hkdfSync, randomBytes, timingSafeEqual } from 'node:crypto';
import { createFieldCipher, createWebauthnService, fieldKeyIdOf, hashRecoveryCode, type WebauthnStore } from '@astratra/security';
import type { SaasUser, UsersStore } from '@astratra/saas-kit';
import type { Request, RequestHandler, Response } from 'express';
import { creerMagasinProtectionMemoire, creerMagasinProtectionPostgres, creerProtection, creerSms, masquer, RefusProtection, type But, type MagasinProtection, type MoyenEnvoye, type Sms } from './protection.js';
import type { PoolPostgres } from './stockage.js';

/**
 * Produit par Humalis : les clés d'accès et le code à six chiffres (RFC 6238, SHA-1, 30 secondes).
 * Le secret est chiffré en base ; un même code ne sert qu'une fois ; cinq erreurs ferment le compte
 * un quart d'heure, et les codes de secours ne sont gardés qu'en empreinte.
 */
const PAS = 30;
const CHIFFRES = 6;
const ESSAIS = 5;
const BLOCAGE = 15 * 60 * 1000;
const DUREE_ETAPE = 5 * 60 * 1000;
const NOMBRE_CODES = 10;
const CODE_TOTP = /^\d{6}$/;
const CODE_SECOURS = /^[0-9a-f]{4}-[0-9a-f]{4}$/i;

type Compte = SaasUser & { passwordHash?: unknown };

export interface LigneDouble {
  secret: string;
  actif: boolean;
  dernierPas: number;
  echecs: number;
  bloqueJusqua: number;
}
export interface MagasinDouble {
  lire(compte: string): Promise<LigneDouble | null>;
  /** Un secret en attente de confirmation ; un secret déjà actif n'est jamais remplacé. */
  preparer(compte: string, secret: string): Promise<boolean>;
  activer(compte: string, pas: number, empreintes: string[]): Promise<void>;
  retirer(compte: string): Promise<void>;
  /** L'application de codes s'arrête, les codes de secours restent : un autre moyen protège encore le compte. */
  suspendre(compte: string, secret: string): Promise<void>;
  /** Vrai si ce pas n'a jamais servi : deux envois du même code, un seul passe. */
  consommerPas(compte: string, pas: number): Promise<boolean>;
  echec(compte: string, bloqueJusqua: number): Promise<void>;
  remettre(compte: string): Promise<void>;
  enregistrerCodes(compte: string, empreintes: string[]): Promise<void>;
  consommerCode(compte: string, empreinte: string): Promise<boolean>;
  compterCodes(compte: string): Promise<number>;
  /** Tous les secrets chiffrés, pour les réécrire après un changement d'ENCRYPTION_KEY. */
  secrets(): Promise<{ compte: string; secret: string }[]>;
  /** Remplace le secret seulement s'il est encore celui qu'on a lu : un secret changé entre-temps n'est pas écrasé. */
  remplacerSecret(compte: string, ancien: string, nouveau: string): Promise<boolean>;
}
export type MagasinCles = WebauthnStore & {
  retirer(compte: string, id: string): Promise<boolean>;
};
export interface MagasinSecurite {
  double: MagasinDouble;
  cles: MagasinCles;
  protection: MagasinProtection;
}

export function creerMagasinSecuriteMemoire(): MagasinSecurite {
  const lignes = new Map<string, LigneDouble>();
  const codes = new Map<string, Set<string>>();
  const cles = new Map<string, Record<string, unknown> & { credentialID: string; userId: string }>();
  const defis = new Map<string, Record<string, unknown> & { challenge: string }>();
  return {
    protection: creerMagasinProtectionMemoire(),
    double: {
      async lire(compte) {
        const l = lignes.get(compte);
        return l ? { ...l } : null;
      },
      async preparer(compte, secret) {
        if (lignes.get(compte)?.actif) return false;
        lignes.set(compte, { secret, actif: false, dernierPas: -1, echecs: 0, bloqueJusqua: 0 });
        return true;
      },
      async activer(compte, pas, empreintes) {
        const l = lignes.get(compte);
        if (l) Object.assign(l, { actif: true, dernierPas: pas, echecs: 0, bloqueJusqua: 0 });
        codes.set(compte, new Set(empreintes));
      },
      async retirer(compte) {
        lignes.delete(compte);
        codes.delete(compte);
      },
      async suspendre(compte, secret) {
        const l = lignes.get(compte);
        if (l) Object.assign(l, { secret, actif: false, dernierPas: -1 });
      },
      async consommerPas(compte, pas) {
        const l = lignes.get(compte);
        if (!l || l.dernierPas >= pas) return false;
        Object.assign(l, { dernierPas: pas, echecs: 0, bloqueJusqua: 0 });
        return true;
      },
      async echec(compte, bloqueJusqua) {
        const l = lignes.get(compte);
        if (!l) return;
        l.echecs += 1;
        if (l.echecs >= ESSAIS) Object.assign(l, { echecs: 0, bloqueJusqua });
      },
      async remettre(compte) {
        const l = lignes.get(compte);
        if (l) Object.assign(l, { echecs: 0, bloqueJusqua: 0 });
      },
      async enregistrerCodes(compte, empreintes) {
        codes.set(compte, new Set(empreintes));
      },
      async consommerCode(compte, empreinte) {
        return codes.get(compte)?.delete(empreinte) ?? false;
      },
      async compterCodes(compte) {
        return codes.get(compte)?.size ?? 0;
      },
      async secrets() {
        return [...lignes].map(([compte, l]) => ({ compte, secret: l.secret }));
      },
      async remplacerSecret(compte, ancien, nouveau) {
        const l = lignes.get(compte);
        if (!l || l.secret !== ancien) return false;
        l.secret = nouveau;
        return true;
      },
    },
    cles: {
      async getCredentialsForUser(compte) {
        if (compte.startsWith('ceremonie:')) return [{ id: 'AA', credentialID: 'AA', userId: compte, publicKey: '', counter: 0 }];
        return [...cles.values()].filter((c) => c.userId === compte) as never;
      },
      async saveCredential(compte, cle) {
        cles.set(cle.credentialID, { ...cle, id: cle.credentialID, userId: compte, creeLe: Date.now() });
      },
      async getCredentialById(id) {
        return (cles.get(id) ?? null) as never;
      },
      async updateCredentialCounter(id, compteur) {
        const cle = cles.get(id);
        if (cle) Object.assign(cle, { counter: compteur, utiliseeLe: Date.now() });
      },
      async saveChallenge(compte, defi, type, metadata) {
        defis.set(compte + ' ' + type, { challenge: defi, ...metadata });
      },
      async consumeChallenge(compte, type) {
        const defi = defis.get(compte + ' ' + type) ?? null;
        defis.delete(compte + ' ' + type);
        return defi as never;
      },
      async retirer(compte, id) {
        if (cles.get(id)?.userId !== compte) return false;
        return cles.delete(id);
      },
    },
  };
}

export function creerMagasinSecuritePostgres(pool: PoolPostgres): MagasinSecurite {
  let prete: Promise<unknown> | undefined;
  const preparerTables = () =>
    (prete ??= pool
      .query(
        'CREATE TABLE IF NOT EXISTS humalis_double_auth (compte TEXT PRIMARY KEY, secret TEXT NOT NULL, actif BOOLEAN NOT NULL DEFAULT false, dernier_pas BIGINT NOT NULL DEFAULT -1, echecs INTEGER NOT NULL DEFAULT 0, bloque_jusqua BIGINT NOT NULL DEFAULT 0);' +
          'CREATE TABLE IF NOT EXISTS humalis_double_auth_codes (compte TEXT NOT NULL, empreinte TEXT NOT NULL, PRIMARY KEY (compte, empreinte));' +
          'CREATE TABLE IF NOT EXISTS humalis_cles_acces (id TEXT PRIMARY KEY, compte TEXT NOT NULL, donnees JSONB NOT NULL, cree_le TIMESTAMPTZ NOT NULL DEFAULT now());' +
          'CREATE INDEX IF NOT EXISTS humalis_cles_acces_compte ON humalis_cles_acces (compte);' +
          'CREATE TABLE IF NOT EXISTS humalis_cles_defis (compte TEXT NOT NULL, type TEXT NOT NULL, donnees JSONB NOT NULL, cree_le TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY (compte, type));',
      )
      .catch((erreur: unknown) => {
        prete = undefined;
        throw erreur;
      }));
  const q = async (texte: string, valeurs?: unknown[]) => {
    await preparerTables();
    return pool.query(texte, valeurs);
  };
  // SQLite et MySQL n'ont ni « unnest » ni suppression dans un « WITH » : les mêmes gestes, dans une transaction de la base.
  const sqlite = 'transaction' in pool ? (pool as unknown as { transaction<T>(faire: () => Promise<T>): Promise<T> }) : null;
  const remplacerCodes = async (compte: string, empreintes: string[]) => {
    if (sqlite) {
      await preparerTables();
      return sqlite.transaction(async () => {
        await q('DELETE FROM humalis_double_auth_codes WHERE compte = $1', [compte]);
        for (const empreinte of new Set(empreintes)) await q('INSERT INTO humalis_double_auth_codes (compte, empreinte) VALUES ($1, $2)', [compte, empreinte]);
      });
    }
    // Une seule requête : tout ou rien, sans transaction à porter.
    await q('WITH retires AS (DELETE FROM humalis_double_auth_codes WHERE compte = $1) INSERT INTO humalis_double_auth_codes (compte, empreinte) SELECT $1, unnest($2::text[])', [compte, empreintes]);
  };
  return {
    protection: creerMagasinProtectionPostgres(pool),
    double: {
      async suspendre(compte, secret) {
        await q('UPDATE humalis_double_auth SET actif = false, secret = $2, dernier_pas = -1 WHERE compte = $1', [compte, secret]);
      },
      async lire(compte) {
        const l = (await q('SELECT * FROM humalis_double_auth WHERE compte = $1', [compte])).rows[0];
        return l ? { secret: String(l.secret), actif: l.actif === true, dernierPas: Number(l.dernier_pas), echecs: Number(l.echecs), bloqueJusqua: Number(l.bloque_jusqua) } : null;
      },
      async preparer(compte, secret) {
        const { rows } = await q('INSERT INTO humalis_double_auth (compte, secret) VALUES ($1, $2) ON CONFLICT (compte) DO UPDATE SET secret = EXCLUDED.secret, dernier_pas = -1, echecs = 0, bloque_jusqua = 0 WHERE NOT humalis_double_auth.actif RETURNING compte', [compte, secret]);
        return rows.length === 1;
      },
      async activer(compte, pas, empreintes) {
        await q('UPDATE humalis_double_auth SET actif = true, dernier_pas = $2, echecs = 0, bloque_jusqua = 0 WHERE compte = $1', [compte, pas]);
        await remplacerCodes(compte, empreintes);
      },
      async retirer(compte) {
        if (sqlite) {
          await preparerTables();
          return sqlite.transaction(async () => {
            await q('DELETE FROM humalis_double_auth_codes WHERE compte = $1', [compte]);
            await q('DELETE FROM humalis_double_auth WHERE compte = $1', [compte]);
          });
        }
        await q('WITH codes AS (DELETE FROM humalis_double_auth_codes WHERE compte = $1) DELETE FROM humalis_double_auth WHERE compte = $1', [compte]);
      },
      async consommerPas(compte, pas) {
        return (await q('UPDATE humalis_double_auth SET dernier_pas = $2, echecs = 0, bloque_jusqua = 0 WHERE compte = $1 AND dernier_pas < $2 RETURNING compte', [compte, pas])).rows.length === 1;
      },
      async echec(compte, bloqueJusqua) {
        await q('UPDATE humalis_double_auth SET bloque_jusqua = CASE WHEN echecs + 1 >= $3 THEN $2 ELSE bloque_jusqua END, echecs = CASE WHEN echecs + 1 >= $3 THEN 0 ELSE echecs + 1 END WHERE compte = $1', [compte, bloqueJusqua, ESSAIS]);
      },
      async remettre(compte) {
        await q('UPDATE humalis_double_auth SET echecs = 0, bloque_jusqua = 0 WHERE compte = $1', [compte]);
      },
      enregistrerCodes: remplacerCodes,
      async consommerCode(compte, empreinte) {
        return (await q('DELETE FROM humalis_double_auth_codes WHERE compte = $1 AND empreinte = $2 RETURNING compte', [compte, empreinte])).rows.length === 1;
      },
      async compterCodes(compte) {
        return Number((await q('SELECT count(*)::int AS n FROM humalis_double_auth_codes WHERE compte = $1', [compte])).rows[0]!.n);
      },
      async secrets() {
        return (await q('SELECT compte, secret FROM humalis_double_auth')).rows.map((l) => ({ compte: String(l.compte), secret: String(l.secret) }));
      },
      async remplacerSecret(compte, ancien, nouveau) {
        return (await q('UPDATE humalis_double_auth SET secret = $3 WHERE compte = $1 AND secret = $2 RETURNING compte', [compte, ancien, nouveau])).rows.length === 1;
      },
    },
    cles: {
      async getCredentialsForUser(compte) {
        if (compte.startsWith('ceremonie:')) return [{ id: 'AA', credentialID: 'AA', userId: compte, publicKey: '', counter: 0 }];
        return (await q('SELECT donnees FROM humalis_cles_acces WHERE compte = $1 ORDER BY cree_le', [compte])).rows.map((l) => l.donnees) as never;
      },
      async saveCredential(compte, cle) {
        const donnees = { ...cle, id: cle.credentialID, userId: compte, creeLe: Date.now() };
        await q('INSERT INTO humalis_cles_acces (id, compte, donnees) VALUES ($1, $2, $3)', [cle.credentialID, compte, JSON.stringify(donnees)]);
      },
      async getCredentialById(id) {
        return ((await q('SELECT donnees FROM humalis_cles_acces WHERE id = $1', [id])).rows[0]?.donnees ?? null) as never;
      },
      async updateCredentialCounter(id, compteur) {
        if (sqlite) await q("UPDATE humalis_cles_acces SET donnees = json_set(donnees, '$.counter', $2, '$.utiliseeLe', $3) WHERE id = $1", [id, compteur, Date.now()]);
        else await q("UPDATE humalis_cles_acces SET donnees = donnees || jsonb_build_object('counter', $2::bigint, 'utiliseeLe', $3::bigint) WHERE id = $1", [id, compteur, Date.now()]);
      },
      async saveChallenge(compte, defi, type, metadata) {
        // Le ménage des défis abandonnés, à chaque nouveau défi.
        await q("DELETE FROM humalis_cles_defis WHERE cree_le < now() - interval '1 hour'");
        await q('INSERT INTO humalis_cles_defis (compte, type, donnees) VALUES ($1, $2, $3) ON CONFLICT (compte, type) DO UPDATE SET donnees = EXCLUDED.donnees, cree_le = now()', [compte, type, JSON.stringify({ challenge: defi, ...metadata })]);
      },
      async consumeChallenge(compte, type) {
        return ((await q('DELETE FROM humalis_cles_defis WHERE compte = $1 AND type = $2 RETURNING donnees', [compte, type])).rows[0]?.donnees ?? null) as never;
      },
      async retirer(compte, id) {
        return (await q('DELETE FROM humalis_cles_acces WHERE compte = $1 AND id = $2 RETURNING id', [compte, id])).rows.length === 1;
      },
    },
  };
}

/** Un compte retiré : s'il est invité de nouveau, il repart sans ses anciennes clés ni son ancien secret. */
export async function oublierCompte(magasin: MagasinSecurite, compte: string): Promise<void> {
  await magasin.double.retirer(compte);
  await magasin.protection.oublier(compte);
  for (const cle of await magasin.cles.getCredentialsForUser(compte)) await magasin.cles.retirer(compte, String(cle.credentialID ?? cle.id));
}

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function enBase32(octets: Buffer): string {
  let bits = 0, valeur = 0, texte = '';
  for (const octet of octets) {
    valeur = (valeur << 8) | octet;
    bits += 8;
    while (bits >= 5) {
      texte += ALPHABET[(valeur >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) texte += ALPHABET[(valeur << (5 - bits)) & 31];
  return texte;
}

/** Le code d'un pas de temps (RFC 4226, tronqué à six chiffres). */
export function codeDuPas(secret: Buffer, pas: number): string {
  const compteur = Buffer.alloc(8);
  compteur.writeBigUInt64BE(BigInt(pas));
  const empreinte = createHmac('sha1', secret).update(compteur).digest();
  const debut = empreinte[empreinte.length - 1]! & 0x0f;
  return String(empreinte.readUInt32BE(debut) & 0x7fffffff).slice(-CHIFFRES).padStart(CHIFFRES, '0');
}

/** Le pas auquel ce code correspond, à trente secondes près ; null s'il ne correspond à aucun. */
export function pasDuCode(secret: Buffer, code: string, maintenant: number): number | null {
  const courant = Math.floor(maintenant / 1000 / PAS);
  const attendu = Buffer.from(code);
  let trouve: number | null = null;
  // Toujours les trois comparaisons : la durée ne dit rien du pas qui a correspondu.
  for (const pas of [courant - 1, courant, courant + 1]) {
    if (pas >= 0 && timingSafeEqual(Buffer.from(codeDuPas(secret, pas)), attendu)) trouve = pas;
  }
  return trouve;
}

const codeDeSecours = () => {
  const brut = randomBytes(4).toString('hex');
  return brut.slice(0, 4) + '-' + brut.slice(4);
};

const deriverCle = (info: string, source: Buffer) => Buffer.from(hkdfSync('sha256', source, 'humalis', info, 32));
const listeEnv = (texte: string | undefined) => (texte ?? '').split(',').map((v) => v.trim()).filter(Boolean);

/** Une clé de 32 octets, en base64 ou en hexadécimal ; null sinon. */
function octetsDeCle(texte: string): Buffer | null {
  const base64 = Buffer.from(texte, 'base64');
  if (base64.length === 32) return base64;
  const hex = Buffer.from(texte, 'hex');
  return hex.length === 32 ? hex : null;
}

/**
 * Les clés de la double authentification, dérivées d'ENCRYPTION_KEY, et pendant un changement de clé des anciennes
 * (HUMALIS_COFFRE_ANCIENNES_CLES) ; null si ENCRYPTION_KEY manque ou est révoquée : tout reste fermé. La première
 * chiffre, toutes relisent (createFieldCipher du pack). Une clé révoquée (HUMALIS_COFFRE_CLES_REVOQUEES, l'identifiant
 * que le journal du coffre donne) n'entre pas : ce qu'elle a chiffré n'est plus lu.
 */
export function coffreDouble(env: Record<string, string | undefined> = process.env) {
  const courante = octetsDeCle((env.ENCRYPTION_KEY ?? '').trim());
  if (!courante) return null;
  const revoquees = new Set(listeEnv(env.HUMALIS_COFFRE_CLES_REVOQUEES));
  if (revoquees.has(fieldKeyIdOf(courante))) return null;
  const vues = new Set<string>();
  const cles = [courante, ...listeEnv(env.HUMALIS_COFFRE_ANCIENNES_CLES).map(octetsDeCle)].filter((octets): octets is Buffer => {
    if (!octets) return false;
    const id = fieldKeyIdOf(octets);
    if (revoquees.has(id) || vues.has(id)) return false;
    vues.add(id);
    return true;
  });
  return {
    chiffre: createFieldCipher({ keys: cles.map((octets) => ({ key: deriverCle('double-authentification', octets) })) }),
    /** Les clés des empreintes des codes de secours, la courante d'abord : un code donné avant le changement passe encore. */
    secours: cles.map((octets) => deriverCle('codes-de-secours', octets).toString('hex')),
    anciennes: cles.length > 1,
  };
}

const pluriel = (n: number, un: string, plusieurs: string) => n + ' ' + (n > 1 ? plusieurs : un);

/**
 * Au démarrage : réécrit avec la clé courante chaque secret qu'une ancienne clé a chiffré. Un secret qu'aucune clé ne
 * lit (clé retirée trop tôt, ou révoquée) reste tel quel et se compte ; un secret changé entre-temps n'est pas écrasé.
 */
export async function reecrireSecretsDouble(magasin: MagasinSecurite, env: Record<string, string | undefined> = process.env): Promise<{ reecrits: number; illisibles: number }> {
  const bilan = { reecrits: 0, illisibles: 0 };
  const ouvert = coffreDouble(env);
  if (!ouvert) return bilan;
  if (listeEnv(env.HUMALIS_COFFRE_ANCIENNES_CLES).some((cle) => !octetsDeCle(cle))) console.warn('La double authentification : une clé de HUMALIS_COFFRE_ANCIENNES_CLES ne fait pas 32 octets (base64 ou hexadécimal) ; elle est ignorée.');
  for (const { compte, secret } of await magasin.double.secrets()) {
    let nouveau: string;
    try {
      if (!ouvert.chiffre.needsReencrypt(secret)) continue;
      nouveau = ouvert.chiffre.reencrypt(secret);
    } catch {
      bilan.illisibles += 1;
      continue;
    }
    if (await magasin.double.remplacerSecret(compte, secret, nouveau)) bilan.reecrits += 1;
  }
  if (bilan.reecrits > 0) console.log('La double authentification : ' + pluriel(bilan.reecrits, 'secret réécrit', 'secrets réécrits') + ' avec la clé courante.');
  if (bilan.illisibles > 0) console.warn('La double authentification : ' + pluriel(bilan.illisibles, 'secret illisible', 'secrets illisibles') + " : ni ENCRYPTION_KEY ni HUMALIS_COFFRE_ANCIENNES_CLES ne les lisent (clé retirée ou révoquée). Ces comptes ne peuvent plus donner leur code : remets l'ancienne clé dans HUMALIS_COFFRE_ANCIENNES_CLES si elle n'a pas fui.");
  if (ouvert.anciennes) console.log("La double authentification : les codes de secours donnés avant le changement de clé restent valables tant que HUMALIS_COFFRE_ANCIENNES_CLES est là ; ensuite, chacun en refait depuis son compte (son code à six chiffres suffit).");
  return bilan;
}

class Refus extends Error {
  constructor(readonly statut: number, message: string, readonly plus: Record<string, unknown> = {}) {
    super(message);
  }
}

/** Le compte Google ou Apple à lier : le champ du compte, et l'identifiant du fournisseur. */
type Lien = ['googleSubject' | 'appleSubject', string];
/** Ce que porte le jeton signé d'une étape. */
type Etape = { compte: string; e: string; lien?: Lien };

type IssueSession = (res: unknown, compte: unknown) => Promise<object>;

export function creerSecurite({
  usersStore,
  magasin,
  jwtSecret,
  nom,
  verifierMotDePasse,
  moyens = ['application'],
  joursConfiance = 0,
  emails,
  sms,
  fermerLesSessions,
  env = process.env,
  horloge = Date.now,
}: {
  usersStore: UsersStore;
  magasin: MagasinSecurite;
  jwtSecret: string;
  nom: string;
  verifierMotDePasse: (compte: Compte, motDePasse: string) => Promise<boolean>;
  /** Ce que la personne peut choisir : « double authentification par application et email et sms ». */
  moyens?: readonly ('application' | 'email' | 'sms')[];
  /** « appareils de confiance pendant 30 jours » ; 0 : aucun. */
  joursConfiance?: number;
  emails?: { pret(): boolean; envoyer(message: { a: string; sujet: string; texte: string }): Promise<boolean> };
  sms?: Sms;
  fermerLesSessions?: (compte: string) => Promise<void>;
  env?: Record<string, string | undefined>;
  horloge?: () => number;
}) {
  const protection = creerProtection({
    magasin: magasin.protection,
    cle: deriverCle('codes-envoyes-et-appareils', Buffer.from(jwtSecret)),
    nom,
    permis: moyens,
    jours: joursConfiance,
    ...(emails ? { emails } : {}),
    ...(moyens.includes('sms') ? { sms: sms ?? creerSms({ env, horloge }) } : {}),
    chiffrer: (texte) => coffreOuvert().chiffre.encrypt(texte),
    dechiffrer: (texte) => coffreOuvert().chiffre.decrypt(texte),
    horloge,
  });
  const cleEtape = deriverCle('etape-double-authentification', Buffer.from(jwtSecret));

  /** Les clés, relues à chaque fois (un changement du .env sert au redémarrage) ; fermé sans ENCRYPTION_KEY. */
  const coffreOuvert = () => {
    const ouvert = coffreDouble(env);
    if (!ouvert) throw new Refus(503, "la double authentification n'est pas réglée sur ce serveur (ENCRYPTION_KEY)");
    return ouvert;
  };
  /** Le secret en clair ; un secret dont la clé a été retirée ou révoquée n'est pas lu, et ce n'est pas une erreur de la personne. */
  const lireSecret = (ouvert: NonNullable<ReturnType<typeof coffreDouble>>, secret: string) => {
    try {
      return Buffer.from(ouvert.chiffre.decrypt(secret), 'hex');
    } catch {
      throw new Refus(503, "le secret de ce compte n'est plus lisible sur ce serveur : la clé qui l'a chiffré a été retirée ou révoquée (HUMALIS_COFFRE_ANCIENNES_CLES)");
    }
  };

  const signer = (texte: string) => createHmac('sha256', cleEtape).update(texte).digest('base64url');
  /** Le mot de passe du moment, en empreinte : changé pendant l'étape, celle-ci ne finit plus. */
  const epoque = (compte: Compte) => signer('epoque:' + String(compte.id) + ':' + String(compte.passwordHash ?? '')).slice(0, 16);
  const creerJeton = (compte: Compte, lien?: Lien) => {
    const corps = Buffer.from(JSON.stringify({ compte: String(compte.id), fin: horloge() + DUREE_ETAPE, n: randomBytes(8).toString('hex'), e: epoque(compte), ...(lien ? { lien } : {}) })).toString('base64url');
    return corps + '.' + signer(corps);
  };
  const lireJeton = (jeton: unknown): Etape | null => {
    if (typeof jeton !== 'string') return null;
    const [corps, signature] = jeton.split('.');
    if (!corps || !signature) return null;
    const attendue = Buffer.from(signer(corps));
    const recue = Buffer.from(signature);
    if (attendue.length !== recue.length || !timingSafeEqual(attendue, recue)) return null;
    const lu = JSON.parse(Buffer.from(corps, 'base64url').toString()) as Etape & { fin: number };
    return lu.fin > horloge() ? lu : null;
  };
  /** Le compte dont l'étape est ouverte, s'il n'a pas changé depuis. */
  const compteDeLEtape = async (jeton: unknown): Promise<{ compte: Compte; lien?: Lien }> => {
    const lu = lireJeton(jeton);
    const compte = lu ? ((await usersStore.findById(lu.compte)) as Compte | null) : null;
    if (!lu || !compte || epoque(compte) !== lu.e) throw new Refus(401, 'cette connexion a expiré : recommencez');
    return { compte, ...(lu.lien ? { lien: lu.lien } : {}) };
  };
  /** La première connexion par Google ou Apple lie le compte, une fois la deuxième étape passée ; un autre lien ne remplace jamais le premier. */
  const lier = async (compte: Compte, lien?: Lien): Promise<Compte> => {
    const [champ, sujet] = lien ?? [];
    if (!champ || !sujet) return compte;
    const deja = (compte as Record<string, unknown>)[champ];
    if (typeof deja === 'string') {
      if (deja !== sujet) throw new Refus(403, 'cette adresse est déjà liée à un autre compte');
      return compte;
    }
    return ((await usersStore.update(String(compte.id), { [champ]: sujet } as never)) as Compte | null) ?? compte;
  };

  const moiDe = (req: Request) => String((req as unknown as { user?: { id?: unknown } }).user?.id ?? '');
  const compteDe = async (id: string) => {
    const compte = (await usersStore.findById(id)) as Compte | null;
    if (!compte) throw new Refus(401, 'connectez-vous pour continuer');
    return compte;
  };

  /** Les actions qui protègent le compte redemandent le mot de passe : une session volée ne les fait pas. */
  async function preuveDuMotDePasse(req: Request) {
    const compte = await compteDe(moiDe(req));
    if (typeof compte.passwordHash !== 'string') return compte;
    const motDePasse = (req.body as { motDePasse?: unknown } | undefined)?.motDePasse;
    if (typeof motDePasse !== 'string' || !(await verifierMotDePasse(compte, motDePasse))) throw new Refus(403, 'ce mot de passe est incorrect', { motDePasseRequis: true });
    return compte;
  }

  /** Vérifie un code d'un compte actif, avec la limite des essais. */
  async function verifierPourCompte(id: string, code: unknown): Promise<void> {
    const ouvert = coffreOuvert();
    const ligne = await magasin.double.lire(id);
    if (!ligne?.actif) throw new Refus(400, "la double authentification n'est pas active sur ce compte");
    if (ligne.bloqueJusqua > horloge()) throw new Refus(429, 'trop de codes incorrects : réessayez dans quelques minutes');
    const texte = typeof code === 'string' ? code.replace(/\s/g, '') : '';
    if (CODE_SECOURS.test(texte)) {
      // Un code donné avant un changement de clé : son empreinte vient d'une ancienne clé, encore listée.
      for (const secours of ouvert.secours) {
        if (await magasin.double.consommerCode(id, hashRecoveryCode(texte, secours))) {
          await magasin.double.remettre(id);
          return;
        }
      }
    } else if (CODE_TOTP.test(texte)) {
      const pas = pasDuCode(lireSecret(ouvert, ligne.secret), texte, horloge());
      if (pas !== null && (await magasin.double.consommerPas(id, pas))) {
        // Le secret d'une ancienne clé est réécrit avec la courante.
        if (ouvert.chiffre.needsReencrypt(ligne.secret)) await magasin.double.remplacerSecret(id, ligne.secret, ouvert.chiffre.reencrypt(ligne.secret));
        return;
      }
    }
    await magasin.double.echec(id, horloge() + BLOCAGE);
    throw new Refus(401, 'ce code est incorrect');
  }

  /** La deuxième étape, par le moyen choisi : un code de secours, l'application, ou un code envoyé pour ce but. */
  async function verifierDeuxieme(id: string, but: But, { code, moyen }: { code?: unknown; moyen?: unknown }): Promise<void> {
    const ligne = await magasin.double.lire(id);
    const texte = typeof code === 'string' ? code.replace(/\s/g, '') : '';
    if (CODE_SECOURS.test(texte)) {
      if (!ligne) throw new Refus(401, 'ce code est incorrect');
      if (ligne.bloqueJusqua > horloge()) throw new Refus(429, 'trop de codes incorrects : réessayez dans quelques minutes');
      for (const secours of coffreOuvert().secours) {
        if (await magasin.double.consommerCode(id, hashRecoveryCode(texte, secours))) return void (await magasin.double.remettre(id));
      }
      await magasin.double.echec(id, horloge() + BLOCAGE);
      throw new Refus(401, 'ce code est incorrect');
    }
    if (moyen === 'email' || moyen === 'sms' || (moyen !== 'application' && !ligne?.actif)) return protection.verifier(id, but, code);
    return verifierPourCompte(id, code);
  }
  /** Ce que la personne peut choisir à la connexion, dans l'ordre du serveur. */
  const choixDe = async (compte: Compte, application: boolean) => {
    const envoyes = await protection.actifs(compte);
    return moyens.flatMap((m): { moyen: string; indice?: string }[] => (m === 'application' ? (application ? [{ moyen: m }] : []) : envoyes.filter((e) => e.moyen === m && protection.possible(m))));
  };
  /** Donnée au montage des routes : elle ouvre la même session que /auth/login. */
  let ouvrirLaSession: IssueSession | undefined;
  const COOKIE_APPAREIL = 'humalis_appareil';
  const estUneApplication = (req: Request) => req.headers['x-humalis-mobile'] !== undefined;
  const appareilRecu = (req: Request): unknown => {
    if (estUneApplication(req)) return (req.body as { appareil?: unknown } | undefined)?.appareil;
    const trouve = /(?:^|;\s*)humalis_appareil=([^;]+)/.exec(req.headers.cookie ?? '');
    if (!trouve) return undefined;
    try {
      return decodeURIComponent(trouve[1]!);
    } catch {
      return undefined;
    }
  };
  /** Le navigateur garde l'appareil dans un cookie que la page ne lit pas ; une application le reçoit pour son trousseau. */
  const rendreAppareil = (req: Request, res: Response, valeur: string | null): { appareil?: string } => {
    if (valeur !== null && estUneApplication(req)) return { appareil: valeur };
    if (!estUneApplication(req)) res.append('Set-Cookie', COOKIE_APPAREIL + '=' + encodeURIComponent(valeur ?? '') + '; Path=/auth; HttpOnly; SameSite=Strict; Max-Age=' + (valeur === null ? 0 : joursConfiance * 86400) + (env.NODE_ENV === 'production' ? '; Secure' : ''));
    return {};
  };
  /** Vrai si l'appareil de confiance vaut la deuxième étape ; une copie ferme tout le compte. */
  const appareilVaut = async (req: Request, res: Response, compte: Compte): Promise<{ appareil?: string } | null> => {
    const recu = joursConfiance > 0 ? appareilRecu(req) : undefined;
    if (recu === undefined) return null;
    const lu = await protection.employer(recu, compte);
    if (lu && 'valeur' in lu) return rendreAppareil(req, res, lu.valeur);
    if (lu) {
      await protection.retirerAppareil(String(compte.id));
      await fermerLesSessions?.(String(compte.id));
      console.warn("Un appareil de confiance copié a servi : l'appareil et les sessions de ce compte sont fermés.");
    }
    rendreAppareil(req, res, null);
    return null;
  };

  /** Vrai si ce compte a activé le code : ni son mot de passe, ni Google, ni Apple ne suffisent à l'ouvrir. */
  const aLeCode = async (id: string): Promise<boolean> => (await magasin.double.lire(id))?.actif === true || (await protection.estActif(id));

  /** La première preuve est faite (mot de passe, Google, Apple) : l'étape suivante, sans session, ou la session si l'appareil est de confiance. */
  const repondreLEtape = async (req: Request, res: Response, compte: Compte, lien?: Lien): Promise<void> => {
    // Un appareil de confiance vaut la deuxième étape : la session s'ouvre ici, car le pack refuse le mot de passe seul d'un compte protégé.
    const connu = ouvrirLaSession ? await appareilVaut(req, res, compte) : null;
    if (connu) {
      res.json({ message: 'Login successful', data: { ...(await ouvrirLaSession!(res, await lier(compte, lien))), ...connu } });
      return;
    }
    const choix = await choixDe(compte, (await magasin.double.lire(String(compte.id)))?.actif === true);
    // Sans application de codes, le premier code part tout seul ; s'il en reste un en route, il suffit.
    const premier = choix[0]?.moyen;
    if (premier === 'email' || premier === 'sms') await protection.envoyer(compte, 'connexion', premier).catch((erreur: unknown) => { if (!(erreur instanceof RefusProtection)) throw erreur; });
    res.json({ message: 'Second factor required', data: { etape: 'code', jeton: creerJeton(compte, lien), moyens: choix, ...(joursConfiance > 0 ? { confiance: joursConfiance } : {}) } });
  };

  const genererCodes = (secours: string) => {
    const codes = Array.from({ length: NOMBRE_CODES }, codeDeSecours);
    return { codes, empreintes: codes.map((c) => hashRecoveryCode(c, secours)) };
  };

  /** Un gestionnaire : un refus devient sa réponse, le reste part à la gestion des erreurs. */
  const route = (corps: (req: Request, res: Response) => Promise<void>): RequestHandler => (req, res, next) => {
    corps(req, res).catch((erreur: unknown) => {
      if (erreur instanceof Refus || erreur instanceof RefusProtection) res.status(erreur.statut).json({ erreur: erreur.message, ...erreur.plus });
      else if (typeof (erreur as { statusCode?: unknown }).statusCode === 'number' && (erreur as { statusCode: number }).statusCode < 500) res.status((erreur as { statusCode: number }).statusCode).json({ erreur: "cette clé d'accès n'a pas pu être vérifiée" });
      else next(erreur);
    });
  };

  // Android signe avec l'empreinte de l'application : son origine n'est pas une adresse web.
  const origineAndroid = (req: Request): string | undefined => {
    const demandee = req.headers['x-humalis-origine'];
    if (typeof demandee !== 'string' || !demandee.startsWith('android:apk-key-hash:')) return undefined;
    const [, ...empreintes] = (env.WEBAUTHN_ANDROID_APP ?? '').split(',').map((v) => v.trim()).filter(Boolean);
    const permises = empreintes.map((e) => 'android:apk-key-hash:' + Buffer.from(e.replace(/:/g, ''), 'hex').toString('base64url'));
    if (!permises.includes(demandee)) throw new Refus(403, "cette application n'est pas autorisée sur ce serveur");
    return demandee;
  };
  const reglagesCles = () => {
    const origines = (env.WEBAUTHN_ALLOWED_ORIGINS ?? '').split(',').map((v) => v.trim()).filter(Boolean);
    return { allowedOrigins: origines, ...(env.HUMALIS_ADRESSE_SITE ? { clientUrl: env.HUMALIS_ADRESSE_SITE } : {}), rpName: env.WEBAUTHN_RP_NAME || nom, recoveryCodeSecret: createHash('sha256').update(jwtSecret + ':cles').digest('hex') };
  };
  /** Le service du pack, pour cette requête : le défi d'une application Android porte son origine à elle. */
  const serviceCles = (origine: string | undefined) => {
    const store: WebauthnStore = {
      ...magasin.cles,
      saveChallenge: (compte, defi, type, metadata) => magasin.cles.saveChallenge(compte, defi, type, origine ? { ...metadata, origin: origine } : metadata),
      // Les codes de secours sont ceux de la double authentification : une clé n'en crée pas d'autres.
      saveRecoveryCodes: async () => undefined,
      consumeRecoveryCode: async () => false,
    };
    return createWebauthnService(store, reglagesCles());
  };
  // Une application native n'envoie pas d'Origin : le domaine des clés est la première adresse réglée.
  const requeteCles = (req: Request) => (req.headers.origin ? req : ({ headers: {} } as Request));

  return {
    /** Vrai si ce compte a activé le code à six chiffres : la connexion par le seul mot de passe lui est fermée. */
    aLeCode,

    /** Devant /auth/login : le mot de passe est juste et le compte a le code → l'étape suivante, pas de session. */
    apresMotDePasse: ((req, res, next) => {
      void (async () => {
        const { email, password } = (req.body ?? {}) as { email?: unknown; password?: unknown };
        // Ni l'adresse ni le mot de passe ne se lisent autrement que comme un texte : un tableau (« "email": ["…"] »)
        // passait ici sans être regardé, et la route de connexion du pack ouvrait la session sans le code.
        if (typeof email !== 'string' || typeof password !== 'string') {
          res.status(400).json({ success: false, message: 'Validation failed', erreur: "l'adresse e-mail et le mot de passe s'envoient comme des textes" });
          return;
        }
        const compte = (await usersStore.findByEmail(email)) as Compte | null;
        if (!compte) return next();
        if (!(await aLeCode(String(compte.id)))) return next();
        // Un mot de passe faux continue vers le pack, qui répond et compte l'essai.
        if (!(await verifierMotDePasse(compte, password))) return next();
        await repondreLEtape(req, res, compte);
      })().catch(next);
    }) as RequestHandler,

    /**
     * Google ou Apple a reconnu ce compte : s'il a le code, la même étape qu'après son mot de passe, et vrai (la réponse est partie).
     * L'application dit qu'elle sait la montrer (« etapeCode ») ; une autre apprend par où passer, et n'ouvre rien.
     */
    apresFournisseur: async (req: Request, res: Response, compte: Compte, lien: Lien): Promise<boolean> => {
      if (!(await aLeCode(String(compte.id)))) return false;
      if ((req.body as { etapeCode?: unknown } | undefined)?.etapeCode !== true) {
        res.status(403).json({ code: 'code_requis', erreur: 'ce compte demande un code : connectez-vous avec votre mot de passe, ou mettez l\'application à jour' });
        return true;
      }
      await repondreLEtape(req, res, compte, lien);
      return true;
    },

    verifierCode: (issueSession: IssueSession) => {
      ouvrirLaSession = issueSession;
      return route(async (req, res) => {
        const { jeton, code, moyen, confiance, nomAppareil } = (req.body ?? {}) as { jeton?: unknown; code?: unknown; moyen?: unknown; confiance?: unknown; nomAppareil?: unknown };
        const { compte: ouvert, lien } = await compteDeLEtape(jeton);
        await verifierDeuxieme(String(ouvert.id), 'connexion', { code, moyen });
        const compte = await lier(ouvert, lien);
        const appareil = confiance === true && joursConfiance > 0 ? rendreAppareil(req, res, await protection.nouvelAppareil(compte, nomAppareil)) : {};
        res.json({ message: 'Login successful', data: { ...(await issueSession(res, compte)), ...appareil } });
      });
    },

    /** Avant la connexion, avec le jeton de l'étape ; ou connecté, pour confirmer un réglage. */
    envoyerCode: (authentifier: RequestHandler, csrf: RequestHandler): RequestHandler[] => {
      const enEtape = (req: Request) => typeof (req.body as { jeton?: unknown } | undefined)?.jeton === 'string';
      return [
        (req, res, next) => (enEtape(req) ? next() : authentifier(req, res, next)),
        (req, res, next) => (enEtape(req) ? next() : csrf(req, res, next)),
        route(async (req, res) => {
          const { jeton, moyen } = req.body as { jeton?: unknown; moyen?: unknown };
          const etape = enEtape(req);
          const compte = etape ? (await compteDeLEtape(jeton)).compte : await compteDe(moiDe(req));
          res.json({ indice: await protection.envoyer(compte, etape ? 'connexion' : 'reglage', moyen) });
        }),
      ];
    },

    /** Un moyen de plus : le mot de passe d'abord, puis un code envoyé à l'adresse ou au numéro. */
    ajouterMoyen: route(async (req, res) => {
      coffreOuvert();
      const { moyen, numero } = (req.body ?? {}) as { moyen?: unknown; numero?: unknown };
      if ((moyen !== 'email' && moyen !== 'sms') || !moyens.includes(moyen)) throw new Refus(400, "ce moyen n'existe pas ici");
      if (!protection.possible(moyen)) throw new Refus(503, "ce serveur ne peut pas envoyer ce code pour l'instant");
      const compte = await preuveDuMotDePasse(req);
      await protection.preparer(compte, moyen, numero);
      res.json({ indice: await protection.envoyer(compte, 'activation', moyen) });
    }),

    confirmerMoyen: route(async (req, res) => {
      const ouvert = coffreOuvert();
      const { moyen, code } = (req.body ?? {}) as { moyen?: unknown; code?: unknown };
      if (moyen !== 'email' && moyen !== 'sms') throw new Refus(400, "ce moyen n'existe pas ici");
      const id = moiDe(req);
      const dejaProtege = (await magasin.double.lire(id))?.actif === true || (await protection.estActif(id));
      await protection.verifier(id, 'activation', code);
      await protection.activer(id, moyen as MoyenEnvoye);
      if (dejaProtege) return void res.json({ actif: true });
      // La première protection donne les codes de secours ; leur compteur d'erreurs vit avec la ligne du compte.
      if (!(await magasin.double.lire(id))) await magasin.double.preparer(id, ouvert.chiffre.encrypt('00'));
      const { codes, empreintes } = genererCodes(ouvert.secours[0]!);
      await magasin.double.enregistrerCodes(id, empreintes);
      res.json({ actif: true, codesSecours: codes });
    }),

    /** Un moyen s'arrête : une deuxième étape le confirme. Le dernier emporte les codes de secours et les appareils. */
    retirerMoyen: route(async (req, res) => {
      const { moyen, code, par } = (req.body ?? {}) as { moyen?: unknown; code?: unknown; par?: unknown };
      const id = moiDe(req);
      if (moyen !== 'application' && moyen !== 'email' && moyen !== 'sms') throw new Refus(400, "ce moyen n'existe pas ici");
      await verifierDeuxieme(id, 'reglage', { code, moyen: par });
      const application = (await magasin.double.lire(id))?.actif === true;
      const restants = (await magasin.protection.moyens(id)).filter((m) => m.actif && m.moyen !== moyen).length + Number(application && moyen !== 'application');
      if (moyen !== 'application') await protection.retirer(id, moyen);
      else if (restants > 0) await magasin.double.suspendre(id, coffreOuvert().chiffre.encrypt('00'));
      if (restants === 0) {
        await magasin.double.retirer(id);
        await protection.retirerAppareil(id);
      }
      res.status(204).end();
    }),

    // ─── Les appareils de confiance ───

    connexionAppareil: (issueSession: IssueSession) =>
      route(async (req, res) => {
        const recu = (req.body as { appareil?: unknown } | undefined)?.appareil;
        const lu = await protection.reconnaitre(recu);
        const compte = lu ? ((await usersStore.findById(lu.compte)) as Compte | null) : null;
        const rendu = compte && estUneApplication(req) ? await appareilVaut(req, res, compte) : null;
        // La même réponse pour un appareil inconnu, trop ancien, copié ou retiré.
        if (!compte || !rendu) throw new Refus(401, 'cet appareil n\'est plus reconnu : connectez-vous avec votre mot de passe');
        res.json({ message: 'Login successful', data: { ...(await issueSession(res, compte)), ...rendu } });
      }),
    listerAppareils: route(async (req, res) => void res.json(await protection.appareils(moiDe(req)))),
    retirerAppareil: route(async (req, res) => {
      if ((await protection.retirerAppareil(moiDe(req), String(req.params.id))) > 0) res.status(204).end();
      else res.status(404).json({ erreur: "cet appareil n'existe pas" });
    }),

    // ─── Avant de changer le mot de passe ───

    /** Sans code : il part, et la réponse dit où. Avec : il est vérifié. L'adresse du compte sert toujours. */
    avantMotDePasse: async (compte: Compte, code: unknown): Promise<void> => {
      if (code === undefined || code === '') {
        const indice = await protection.envoyer(compte, 'mot-de-passe', 'email');
        throw new RefusProtection(403, 'un code vient de partir à ' + indice + ' : saisissez-le pour changer le mot de passe', { codeRequis: true, indice });
      }
      await protection.verifier(String(compte.id), 'mot-de-passe', code);
    },
    /** Le mot de passe a changé : les appareils de confiance s'oublient, et la personne est prévenue. Un envoi manqué ne change rien. */
    apresChangementMotDePasse: async (compte: Compte, prevenir: boolean): Promise<void> => {
      await protection.retirerAppareil(String(compte.id));
      if (prevenir && typeof compte.email === 'string') void emails?.envoyer({ a: compte.email, sujet: 'Votre mot de passe ' + nom + ' a changé', texte: 'Bonjour,\n\n' + 'Votre mot de passe vient de changer. Si c\'est vous, il n\'y a rien à faire.\n' + 'Sinon, demandez tout de suite un nouveau mot de passe depuis la page de connexion.\n' }).catch(() => false);
    },

    etatDouble: route(async (req, res) => {
      const id = moiDe(req);
      const ligne = await magasin.double.lire(id);
      const compte = await compteDe(id);
      const envoyes = await protection.actifs(compte);
      const application = ligne?.actif === true;
      const actif = application || envoyes.length > 0;
      res.json({
        actif,
        application,
        codesRestants: actif ? await magasin.double.compterCodes(id) : 0,
        motDePasseRequis: typeof compte.passwordHash === 'string',
        // Chaque moyen que ce serveur sait servir, avec ce qui est déjà actif sur ce compte.
        moyens: moyens.filter((m) => m === 'application' || protection.possible(m)).map((m) => {
          const envoye = envoyes.find((e) => e.moyen === m);
          return { moyen: m, actif: m === 'application' ? application : envoye !== undefined, indice: envoye?.indice ?? (m === 'email' && typeof compte.email === 'string' ? masquer('email', compte.email) : '') };
        }),
      });
    }),

    activerDouble: route(async (req, res) => {
      const ouvert = coffreOuvert();
      const compte = await preuveDuMotDePasse(req);
      const id = String(compte.id);
      const secret = randomBytes(20);
      if (!(await magasin.double.preparer(id, ouvert.chiffre.encrypt(secret.toString('hex'))))) throw new Refus(409, 'la double authentification est déjà active sur ce compte');
      const base32 = enBase32(secret);
      const libelle = encodeURIComponent(nom) + ':' + encodeURIComponent(String(compte.email ?? id));
      res.json({ secret: base32, uri: 'otpauth://totp/' + libelle + '?secret=' + base32 + '&issuer=' + encodeURIComponent(nom) + '&algorithm=SHA1&digits=' + CHIFFRES + '&period=' + PAS });
    }),

    confirmerDouble: route(async (req, res) => {
      const ouvert = coffreOuvert();
      const id = moiDe(req);
      const ligne = await magasin.double.lire(id);
      // La ligne d'un compte protégé par e-mail ou SMS n'a pas encore de vrai secret : personne ne peut la confirmer.
      if (!ligne || (!ligne.actif && lireSecret(ouvert, ligne.secret).length < 20)) throw new Refus(400, "commencez par demander le code QR");
      if (ligne.actif) throw new Refus(409, 'la double authentification est déjà active sur ce compte');
      if (ligne.bloqueJusqua > horloge()) throw new Refus(429, 'trop de codes incorrects : réessayez dans quelques minutes');
      const code = (req.body as { code?: unknown } | undefined)?.code;
      const pas = typeof code === 'string' && CODE_TOTP.test(code.trim()) ? pasDuCode(lireSecret(ouvert, ligne.secret), code.trim(), horloge()) : null;
      if (pas === null) {
        await magasin.double.echec(id, horloge() + BLOCAGE);
        throw new Refus(401, 'ce code est incorrect');
      }
      const { codes, empreintes } = genererCodes(ouvert.secours[0]!);
      await magasin.double.activer(id, pas, empreintes);
      res.json({ codesSecours: codes });
    }),

    nouveauxCodes: route(async (req, res) => {
      const ouvert = coffreOuvert();
      const id = moiDe(req);
      await verifierDeuxieme(id, 'reglage', (req.body ?? {}) as { code?: unknown; moyen?: unknown });
      const { codes, empreintes } = genererCodes(ouvert.secours[0]!);
      await magasin.double.enregistrerCodes(id, empreintes);
      res.json({ codesSecours: codes });
    }),

    desactiverDouble: route(async (req, res) => {
      const id = moiDe(req);
      await verifierDeuxieme(id, 'reglage', (req.body ?? {}) as { code?: unknown; moyen?: unknown });
      await magasin.double.retirer(id);
      await magasin.protection.oublier(id);
      res.status(204).end();
    }),

    optionsInscriptionCle: route(async (req, res) => {
      const compte = await preuveDuMotDePasse(req);
      res.json(await serviceCles(origineAndroid(req)).getRegistrationOptions(requeteCles(req) as never, String(compte.id), String(compte.email ?? compte.id)));
    }),

    verifierInscriptionCle: route(async (req, res) => {
      const { reponse, nom: appareil } = (req.body ?? {}) as { reponse?: unknown; nom?: unknown };
      if (typeof reponse !== 'object' || reponse === null) throw new Refus(400, 'réponse manquante');
      await serviceCles(undefined).verifyRegistration(moiDe(req), reponse as never, typeof appareil === 'string' ? appareil.slice(0, 80) : 'Appareil');
      res.json({ verifie: true });
    }),

    /** Sans adresse : c'est l'appareil qui propose ses clés (clé découvrable). */
    optionsConnexionCle: route(async (req, res) => {
      const ceremonie = 'ceremonie:' + randomBytes(24).toString('hex');
      const options = await serviceCles(origineAndroid(req)).getAuthenticationOptions(requeteCles(req) as never, ceremonie);
      res.json({ ceremonie, options: { ...(options as object), allowCredentials: [] } });
    }),

    verifierConnexionCle: (issueSession: IssueSession) =>
      route(async (req, res) => {
        const { ceremonie, reponse } = (req.body ?? {}) as { ceremonie?: unknown; reponse?: { id?: unknown; response?: { userHandle?: unknown } } };
        if (typeof ceremonie !== 'string' || !ceremonie.startsWith('ceremonie:') || typeof reponse?.id !== 'string') throw new Refus(400, 'réponse manquante');
        const defi = await magasin.cles.consumeChallenge(ceremonie, 'authentication');
        const cle = await magasin.cles.getCredentialById(reponse.id);
        if (!defi || !cle) throw new Refus(401, "cette clé d'accès n'est pas reconnue");
        const proprietaire = String(cle.userId);
        // L'identifiant porté par la clé, quand l'appareil le donne, doit être celui de son propriétaire.
        if (typeof reponse.response?.userHandle === 'string' && reponse.response.userHandle !== '' && Buffer.from(reponse.response.userHandle, 'base64url').toString() !== proprietaire) throw new Refus(401, "cette clé d'accès n'est pas reconnue");
        const { challenge, ...metadata } = defi as { challenge: string } & Record<string, unknown>;
        await magasin.cles.saveChallenge(proprietaire, challenge, 'authentication', metadata as never);
        await serviceCles(undefined).verifyAuthentication(proprietaire, reponse as never);
        const compte = await compteDe(proprietaire);
        res.json({ message: 'Login successful', data: await issueSession(res, compte) });
      }),

    listerCles: route(async (req, res) => {
      const cles = await magasin.cles.getCredentialsForUser(moiDe(req));
      res.json(cles.map((c) => ({ id: c.credentialID ?? c.id, nom: (c as { deviceName?: unknown }).deviceName ?? 'Appareil', creeLe: (c as { creeLe?: unknown }).creeLe ?? null })));
    }),

    retirerCle: route(async (req, res) => {
      if (await magasin.cles.retirer(moiDe(req), String(req.params.id))) res.status(204).end();
      else res.status(404).json({ erreur: "cette clé d'accès n'existe pas" });
    }),

    associationApple: ((_req, res) => {
      const app = (env.WEBAUTHN_APPLE_APP ?? '').trim();
      if (!app) return void res.status(404).end();
      res.type('application/json').send(JSON.stringify({ webcredentials: { apps: [app] } }));
    }) as RequestHandler,

    liensAndroid: ((_req, res) => {
      const [paquet, ...empreintes] = (env.WEBAUTHN_ANDROID_APP ?? '').split(',').map((v) => v.trim()).filter(Boolean);
      if (!paquet || empreintes.length === 0) return void res.status(404).end();
      res.json([{ relation: ['delegate_permission/common.get_login_creds', 'delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: paquet, sha256_cert_fingerprints: empreintes } }]);
    }) as RequestHandler,
  };
}
`;

/** tests/securite.test.ts */
export function testsSecurite(serveur: ServeurRI, stockages: string): string {
  const blocs: string[] = [];
  if (serveur.doubleAuthentification) {
    blocs.push(`  it('les vecteurs de la RFC 6238 (huit chiffres ramenés à six)', () => {
    const secret = Buffer.from('12345678901234567890');
    expect(codeDuPas(secret, 1)).toBe('287082');
    expect(codeDuPas(secret, 37037036)).toBe('081804');
    expect(codeDuPas(secret, 37037037)).toBe('050471');
    expect(enBase32(secret)).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
  });

  it('activer, puis se connecter en deux étapes ; un code ne sert qu\\'une fois', async () => {
    const { app, entree, maintenant } = await preparer();
    await request(app).post('/auth/double/activer').set(entree).send({ motDePasse: 'mauvais' }).expect(403);
    const activation = await request(app).post('/auth/double/activer').set(entree).send({ motDePasse: MOT_DE_PASSE }).expect(200);
    expect(activation.body.uri).toContain('otpauth://totp/');
    const secret = decoder(activation.body.secret);
    const pas = Math.floor(maintenant.v / 30000);
    await request(app).post('/auth/double/confirmer').set(entree).send({ code: '000000' }).expect(401);
    const confirme = await request(app).post('/auth/double/confirmer').set(entree).send({ code: codeDuPas(secret, pas) }).expect(200);
    expect(confirme.body.codesSecours).toHaveLength(10);

    const etape = await request(app).post('/auth/login').send({ email: 'awa@exemple.cd', password: MOT_DE_PASSE }).expect(200);
    expect(etape.body.data).toMatchObject({ etape: 'code' });
    expect(etape.body.data.token).toBeUndefined();
    await request(app).post('/auth/login').send({ email: 'awa@exemple.cd', password: 'Mauvais-2026!' }).expect(401);
    // Le code qui a servi à confirmer ne rouvre rien.
    await request(app).post('/auth/double/verifier').send({ jeton: etape.body.data.jeton, code: codeDuPas(secret, pas) }).expect(401);
    maintenant.v += 30000;
    const fini = await request(app).post('/auth/double/verifier').send({ jeton: etape.body.data.jeton, code: codeDuPas(secret, pas + 1) }).expect(200);
    expect(fini.body.data.token).toBeTruthy();
    await request(app).post('/auth/double/verifier').send({ jeton: etape.body.data.jeton, code: codeDuPas(secret, pas + 1) }).expect(401);
    // Un code de secours : une seule fois.
    const secours = confirme.body.codesSecours[0];
    await request(app).post('/auth/double/verifier').send({ jeton: etape.body.data.jeton, code: secours }).expect(200);
    await request(app).post('/auth/double/verifier').send({ jeton: etape.body.data.jeton, code: secours }).expect(401);
  });

  it('cinq codes faux ferment le compte un quart d\\'heure ; un jeton trafiqué ne passe pas', async () => {
    const { app, entree, maintenant } = await preparer();
    const activation = await request(app).post('/auth/double/activer').set(entree).send({ motDePasse: MOT_DE_PASSE }).expect(200);
    const secret = decoder(activation.body.secret);
    await request(app).post('/auth/double/confirmer').set(entree).send({ code: codeDuPas(secret, Math.floor(maintenant.v / 30000)) }).expect(200);
    const { jeton } = (await request(app).post('/auth/login').send({ email: 'awa@exemple.cd', password: MOT_DE_PASSE }).expect(200)).body.data;
    await request(app).post('/auth/double/verifier').send({ jeton: jeton + 'x', code: '123456' }).expect(401);
    for (let i = 0; i < 5; i++) await request(app).post('/auth/double/verifier').send({ jeton, code: '12345' + (i % 10) }).expect(401);
    maintenant.v += 60000;
    await request(app).post('/auth/double/verifier').send({ jeton, code: codeDuPas(secret, Math.floor(maintenant.v / 30000)) }).expect(429);
  });

  it('le secret est chiffré en base', async () => {
    const { app, entree, magasin } = await preparer();
    const activation = await request(app).post('/auth/double/activer').set(entree).send({ motDePasse: MOT_DE_PASSE }).expect(200);
    const ligne = await magasin.double.lire(String(entree.id));
    expect(JSON.stringify(ligne)).not.toContain(activation.body.secret);
    expect(JSON.stringify(ligne)).not.toContain(decoder(activation.body.secret).toString('hex'));
  });

  it('ENCRYPTION_KEY change sans coupure : le secret se réécrit au premier code, les codes de secours d\\'avant passent tant que l\\'ancienne clé est listée, une clé révoquée est refusée', async () => {
    const ancienne = process.env.ENCRYPTION_KEY!;
    const { app, entree, maintenant, magasin, entrer, codeIci, codesSecours } = await activer();
    const avant = (await magasin.double.lire(String(entree.id)))!.secret;
    try {
      process.env.ENCRYPTION_KEY = Buffer.alloc(32, 10).toString('base64');
      process.env.HUMALIS_COFFRE_ANCIENNES_CLES = ancienne;
      maintenant.v += 30000;
      expect((await entrer(codeIci())).status).toBe(200);
      const apres = (await magasin.double.lire(String(entree.id)))!.secret;
      expect(apres.split('.')[1]).not.toBe(avant.split('.')[1]);
      expect((await entrer(codesSecours[0])).status).toBe(200);
      // Révoquée : ce qu'elle a fait n'est plus accepté, même encore listée.
      process.env.HUMALIS_COFFRE_CLES_REVOQUEES = fieldKeyIdOf(ancienne);
      expect((await entrer(codesSecours[1])).status).toBe(401);
      // Retirée : le secret, déjà réécrit, reste lu.
      delete process.env.HUMALIS_COFFRE_ANCIENNES_CLES;
      delete process.env.HUMALIS_COFFRE_CLES_REVOQUEES;
      maintenant.v += 30000;
      expect((await entrer(codeIci())).status).toBe(200);
      void app;
    } finally {
      process.env.ENCRYPTION_KEY = ancienne;
      delete process.env.HUMALIS_COFFRE_ANCIENNES_CLES;
      delete process.env.HUMALIS_COFFRE_CLES_REVOQUEES;
    }
  });

  it('un secret dont la clé a été retirée n\\'est pas lu : 503, sans compter d\\'erreur contre la personne', async () => {
    const ancienne = process.env.ENCRYPTION_KEY!;
    const { maintenant, entrer, codeIci } = await activer();
    try {
      process.env.ENCRYPTION_KEY = Buffer.alloc(32, 11).toString('base64');
      maintenant.v += 30000;
      for (let i = 0; i < 6; i++) {
        const refus = await entrer(codeIci());
        expect(refus.status).toBe(503);
        expect(refus.body.erreur).toContain('HUMALIS_COFFRE_ANCIENNES_CLES');
      }
      process.env.ENCRYPTION_KEY = ancienne;
      expect((await entrer(codeIci())).status).toBe(200);
    } finally {
      process.env.ENCRYPTION_KEY = ancienne;
    }
  });`);
  }
  if (serveur.connexionCleAcces) {
    blocs.push(`  it('une clé d\\'accès : le défi est demandé sans adresse, l\\'ajout exige le mot de passe', async () => {
    const { app, entree } = await preparer();
    const debut = await request(app).post('/auth/cle-acces/connexion/options').set('origin', 'http://localhost:5173').send({}).expect(200);
    expect(debut.body.ceremonie).toMatch(/^ceremonie:/);
    expect(debut.body.options.challenge).toBeTruthy();
    expect(debut.body.options.allowCredentials).toEqual([]);
    await request(app).post('/auth/cle-acces/connexion/verifier').send({ ceremonie: debut.body.ceremonie, reponse: { id: 'inconnue', response: {} } }).expect(401);
    await request(app).post('/auth/cle-acces/inscription/options').set('origin', 'http://localhost:5173').send({}).expect(401);
    await request(app).post('/auth/cle-acces/inscription/options').set('origin', 'http://localhost:5173').set(entree).send({ motDePasse: 'mauvais' }).expect(403);
    const options = await request(app).post('/auth/cle-acces/inscription/options').set('origin', 'http://localhost:5173').set(entree).send({ motDePasse: MOT_DE_PASSE }).expect(200);
    expect(options.body.rp.id).toBe('localhost');
    expect(options.body.authenticatorSelection.userVerification).toBe('required');
  });`);
  }
  return `// Produit par Humalis : les clés d'accès et le code à six chiffres, sur le vrai serveur.
import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createMemoryUsersStore, type UsersStore } from '@astratra/saas-kit';
import { fieldKeyIdOf, hashPassword } from '@astratra/security';
import { creerServeur } from '../src/serveur.js';
import { creerMagasinSecuriteMemoire, codeDuPas, enBase32 } from '../src/humalis/securite.js';
import { creerStockageMemoire } from '../src/humalis/stockage.js';

void codeDuPas; void enBase32; void fieldKeyIdOf;
const MOT_DE_PASSE = 'Essai-Solide-2026!';
process.env.ENCRYPTION_KEY = Buffer.alloc(32, 9).toString('base64');

function decoder(base32: string): Buffer {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const c of base32) bits += alphabet.indexOf(c).toString(2).padStart(5, '0');
  return Buffer.from((bits.match(/.{8}/g) ?? []).map((o) => parseInt(o, 2)));
}
void decoder;

async function preparer() {
  const usersStore = createMemoryUsersStore() as UsersStore;
  const passwordHash = await hashPassword(MOT_DE_PASSE);
  const compte = await usersStore.create({ email: 'awa@exemple.cd', role: 'user', passwordHash });
  const stockages = {
${stockages}
  };
  const magasin = creerMagasinSecuriteMemoire();
  const maintenant = { v: Date.now() };
  const app = creerServeur({ jwtSecret: 'secret-de-test-assez-long-pour-les-sessions', usersStore, stockages, magasinSecurite: magasin, horlogeSecurite: () => maintenant.v }) as never;
  const connexion = await request(app).post('/auth/login').send({ email: 'awa@exemple.cd', password: MOT_DE_PASSE }).expect(200);
  return { app, magasin, maintenant, entree: { Authorization: \`Bearer \${connexion.body.data.token}\`, id: String(compte?.id) } as Record<string, string> };
}

/** Un compte dont la double authentification est active ; entrer(code) se connecte en deux étapes. */
async function activer() {
  const prepare = await preparer();
  const { app, entree, maintenant } = prepare;
  const activation = await request(app).post('/auth/double/activer').set(entree).send({ motDePasse: MOT_DE_PASSE }).expect(200);
  const secret = decoder(activation.body.secret);
  const codeIci = () => codeDuPas(secret, Math.floor(maintenant.v / 30000));
  const confirme = await request(app).post('/auth/double/confirmer').set(entree).send({ code: codeIci() }).expect(200);
  const entrer = async (code: string) => {
    const { jeton } = (await request(app).post('/auth/login').send({ email: 'awa@exemple.cd', password: MOT_DE_PASSE }).expect(200)).body.data;
    return request(app).post('/auth/double/verifier').send({ jeton, code });
  };
  return { ...prepare, codeIci, entrer, codesSecours: confirme.body.codesSecours as string[] };
}
void activer;

describe('la sécurité des comptes', () => {
${blocs.join('\n\n')}
});
`;
}
