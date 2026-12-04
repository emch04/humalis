// R400-Z1-3 : la double authentification est sautée quand l'adresse e-mail arrive dans un tableau JSON.
//   node z1-3-double-authentification.mjs <dossier du serveur produit>
// Rejoué en mémoire, sur SQLite, et sur chaque vraie base de l'environnement (HUMALIS_ESSAI_POSTGRES, _MYSQL, _MARIADB, _DOCUMENTS).
import * as A from './aide.mjs';

const dossier = process.argv[2];
const r = { bases: {} };
try {
  for (const genre of ['memoire', 'sqlite', ...A.BASES_REELLES.map(([g]) => g)]) {
    const base = await A.baseNeuve(genre, dossier);
    const S = await A.lancer(dossier, { ...base.env, ENCRYPTION_KEY: Buffer.alloc(32, 9).toString('base64') });
    try {
      const q = (m, c, h, b) => A.requete(S.base, m, c, h, b);
      // L'admin active le code à six chiffres sur son compte.
      const admin = await A.connecter(S.base, A.ADMIN);
      const secret = (await q('POST', '/auth/double/activer', admin.entetes, { motDePasse: A.MOT_DE_PASSE })).j.secret;
      const active = (await q('POST', '/auth/double/confirmer', admin.entetes, { code: A.codeTotp(secret) })).s;
      const visiteur = await A.visiteur();
      // Le témoin : avec le bon mot de passe, le serveur demande le code et n'ouvre aucune session.
      const temoin = await q('POST', '/auth/login', visiteur, { email: A.ADMIN, password: A.MOT_DE_PASSE });
      // L'attaque : le même mot de passe, l'adresse dans un tableau. Aucun code n'est donné.
      const attaque = await q('POST', '/auth/login', visiteur, { email: [A.ADMIN], password: A.MOT_DE_PASSE });
      const jeton = attaque.j?.data?.token;
      r.bases[genre] = {
        active,
        temoin: temoin.j?.data?.etape ?? null,
        temoinSession: typeof temoin.j?.data?.token === 'string',
        sessionSansCode: typeof jeton === 'string',
        // Ce que la session obtenue permet : lire la liste des comptes, réservée à l'admin.
        comptesLus: typeof jeton === 'string' ? (await q('GET', '/users', { authorization: 'Bearer ' + jeton })).s : null,
      };
    } finally {
      S.arreter();
      await A.pause(300);
      await base.effacer();
    }
  }
} catch (erreur) {
  r.erreur = String(erreur?.stack ?? erreur);
} finally {
  A.toutArreter();
}
console.log(JSON.stringify(r));
process.exit(r.erreur ? 1 : 0);
