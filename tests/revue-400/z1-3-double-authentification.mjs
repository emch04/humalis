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
      const confirme = await q('POST', '/auth/double/confirmer', admin.entetes, { code: A.codeTotp(secret) });
      const active = confirme.s;
      const secours = confirme.j.codesSecours ?? [];
      const visiteur = await A.visiteur();
      // Le témoin : avec le bon mot de passe, le serveur demande le code et n'ouvre aucune session.
      const temoin = await q('POST', '/auth/login', visiteur, { email: A.ADMIN, password: A.MOT_DE_PASSE });
      // L'attaque : le même mot de passe, l'adresse dans un tableau. Aucun code n'est donné.
      const attaque = await q('POST', '/auth/login', visiteur, { email: [A.ADMIN], password: A.MOT_DE_PASSE });
      const jeton = attaque.j?.data?.token;
      // Les autres écritures : aucune ne doit ouvrir de session (ni rendre une erreur 500).
      const variantes = {};
      for (const [nom, corps] of Object.entries({
        motDePasseEnTableau: { email: A.ADMIN, password: [A.MOT_DE_PASSE] },
        lesDeuxEnTableau: { email: [A.ADMIN], password: [A.MOT_DE_PASSE] },
        tableauDeTableau: { email: [[A.ADMIN]], password: A.MOT_DE_PASSE },
        deuxAdresses: { email: [A.ADMIN, A.ADMIN], password: A.MOT_DE_PASSE },
        objet: { email: { toString: A.ADMIN }, password: A.MOT_DE_PASSE },
        majuscules: { email: A.ADMIN.toUpperCase(), password: A.MOT_DE_PASSE },
        espaces: { email: ' ' + A.ADMIN + ' ', password: A.MOT_DE_PASSE },
      })) {
        const reponse = await q('POST', '/auth/login', visiteur, corps);
        variantes[nom] = { statut: reponse.s, session: typeof reponse.j?.data?.token === 'string' };
      }
      // Par une autre écriture de la route, et par le corps écrit à la main (une clé donnée deux fois).
      for (const [nom, chemin] of Object.entries({ routeEnMajuscules: '/auth/LOGIN', barreFinale: '/auth/login/' })) {
        const reponse = await q('POST', chemin, visiteur, { email: [A.ADMIN], password: A.MOT_DE_PASSE });
        variantes[nom] = { statut: reponse.s, session: typeof reponse.j?.data?.token === 'string' };
      }
      {
        const reponse = await q('POST', '/auth/login', visiteur, '{"email":"x@essai.test","password":"p","email":["' + A.ADMIN + '"],"password":"' + A.MOT_DE_PASSE + '"}');
        variantes.cleDonneeDeuxFois = { statut: reponse.s, session: typeof reponse.j?.data?.token === 'string' };
      }
      // Ce qui doit toujours marcher : le mot de passe, puis un code de secours, ouvre la session ; un mauvais code, non.
      const etape = (await q('POST', '/auth/login', visiteur, { email: A.ADMIN, password: A.MOT_DE_PASSE })).j?.data?.jeton;
      const mauvaisCode = (await q('POST', '/auth/double/verifier', visiteur, { jeton: etape, code: '000000' })).s;
      const avecCode = await q('POST', '/auth/double/verifier', visiteur, { jeton: etape, code: secours[0] });
      // Un compte sans le code entre toujours avec son seul mot de passe (ici, un mauvais mot de passe est refusé).
      const mauvaisMotDePasse = (await q('POST', '/auth/login', visiteur, { email: A.ADMIN, password: 'Mauvais-Mot-2026!' })).s;
      r.bases[genre] = {
        variantes,
        mauvaisCode,
        mauvaisMotDePasse,
        sessionAvecCode: typeof avecCode.j?.data?.token === 'string',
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
  // Un serveur où personne n'a activé le code : la connexion par mot de passe reste ce qu'elle était.
  {
    const S = await A.lancer(dossier, { ENCRYPTION_KEY: Buffer.alloc(32, 9).toString('base64') });
    const visiteur = await A.visiteur();
    const connexion = await A.requete(S.base, 'POST', '/auth/login', visiteur, { email: A.ADMIN, password: A.MOT_DE_PASSE });
    r.sansCode = { connexion: connexion.s, session: typeof connexion.j?.data?.token === 'string', adresseEnTableau: (await A.requete(S.base, 'POST', '/auth/login', visiteur, { email: [A.ADMIN], password: A.MOT_DE_PASSE })).s };
    S.arreter();
  }
} catch (erreur) {
  r.erreur = String(erreur?.stack ?? erreur);
} finally {
  A.toutArreter();
}
console.log(JSON.stringify(r));
process.exit(r.erreur ? 1 : 0);
