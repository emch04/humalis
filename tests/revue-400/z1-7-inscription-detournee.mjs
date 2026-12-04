// R400-Z1-7 : une adresse inscrite par deux personnes, avec deux mots de passe, avant d'être confirmée. Le lien de
// confirmation prouve la boîte aux lettres : il ne doit jamais ouvrir le compte avec le mot de passe d'un autre.
//   node z1-7-inscription-detournee.mjs <serveur avec « mot de passe oublie »> <serveur sans>
import * as A from './aide.mjs';

const [dossier, dossierSansOubli] = process.argv.slice(2);
const r = {};
const ATTAQUANT = 'Attaquant-2026!';
const PERSONNE = 'Personne-Vraie-2026!';
try {
  const smtp = await A.fauxSmtp();
  const visiteur = await A.visiteur();
  const fichier = 'donnees/z1-7-' + Date.now() + '.sqlite';
  let S = await A.lancer(dossier, { ...A.envEmails(smtp), HUMALIS_BASE: fichier });
  const q = (m, c, b) => A.requete(S.base, m, c, visiteur, b);
  const inscrire = (email, motDePasse) => q('POST', '/auth/inscription', { email, motDePasse });
  const entre = async (email, password) => (await q('POST', '/auth/login', { email, password })).s;
  const liens = (email) => smtp.messages.filter((m) => m.a.includes(email)).map((m) => A.jetonDuLien(m));
  const attendre = async (email, nombre) => {
    for (let i = 0; i < 60 && liens(email).length < nombre; i++) await A.pause(50);
    return liens(email);
  };
  /** Après une confirmation disputée : qui entre, puis la personne choisit son mot de passe par le lien reçu. */
  const suite = async (email, confirmation) => {
    const bilan = { confirmation: confirmation.s, aChoisir: confirmation.j?.motDePasseAChoisir === true, attaquantEntre: await entre(email, ATTAQUANT), personneEntre: await entre(email, PERSONNE) };
    const recus = await attendre(email, liens(email).length + (bilan.aChoisir ? 0 : 0));
    await A.pause(300);
    const dernier = liens(email).at(-1);
    bilan.choix = (await q('POST', '/auth/reset-password', { token: dernier, password: 'Choisi-Par-Elle-2026!' })).s;
    await A.pause(1100);
    bilan.personneEntreEnsuite = await entre(email, 'Choisi-Par-Elle-2026!');
    bilan.attaquantEntreEnsuite = await entre(email, ATTAQUANT);
    void recus;
    return bilan;
  };

  // A. L'attaquant d'abord, la personne dans les dix minutes (sa demande ne fait partir aucun e-mail).
  {
    const email = 'a@essai.test';
    r.inscriptionDeLAttaquant = (await inscrire(email, ATTAQUANT)).s;
    const [lien] = await attendre(email, 1);
    r.inscriptionDeLaPersonne = (await inscrire(email, PERSONNE)).j;
    await A.pause(300);
    r.liensRecus = liens(email).length;
    r.attaquantDAbord = await suite(email, await q('POST', '/auth/confirmation', { jeton: lien }));
    r.connexionDeLAttaquant = r.attaquantDAbord.attaquantEntre;
    const moi = r.connexionDeLAttaquant === 200 ? await q('POST', '/auth/login', { email, password: ATTAQUANT }) : null;
    r.compteLuParLAttaquant = moi ? (await A.requete(S.base, 'GET', '/api/moi', { authorization: 'Bearer ' + moi.j.data.token })).j?.[0]?.email ?? null : null;
  }
  // B. La personne d'abord, l'attaquant dans les dix minutes.
  {
    const email = 'b@essai.test';
    await inscrire(email, PERSONNE);
    const [lien] = await attendre(email, 1);
    await inscrire(email, ATTAQUANT);
    r.personneDAbord = await suite(email, await q('POST', '/auth/confirmation', { jeton: lien }));
  }
  // C. La même personne, deux fois, le même mot de passe : rien n'est disputé, son mot de passe est gardé.
  {
    const email = 'c@essai.test';
    await inscrire(email, PERSONNE);
    const [lien] = await attendre(email, 1);
    await inscrire(email, PERSONNE);
    const confirmation = await q('POST', '/auth/confirmation', { jeton: lien });
    r.memePersonne = { confirmation: confirmation.s, aChoisir: confirmation.j?.motDePasseAChoisir === true, entre: await entre(email, PERSONNE) };
  }
  // Les cas A, B et C sur chaque vraie base de l'environnement : la marque « disputée » passe par le magasin des comptes.
  r.bases = {};
  for (const [genre] of A.BASES_REELLES) {
    const base = await A.baseNeuve(genre, dossier);
    const B = await A.lancer(dossier, { ...A.envEmails(smtp), ...base.env });
    try {
      const b = (m, c, corps) => A.requete(B.base, m, c, visiteur, corps);
      const cas = async (email, premier, second) => {
        await b('POST', '/auth/inscription', { email, motDePasse: premier });
        const [lien] = await attendre(email, 1);
        await b('POST', '/auth/inscription', { email, motDePasse: second });
        const confirmation = await b('POST', '/auth/confirmation', { jeton: lien });
        return { confirmation: confirmation.s, aChoisir: confirmation.j?.motDePasseAChoisir === true, attaquantEntre: (await b('POST', '/auth/login', { email, password: ATTAQUANT })).s, personneEntre: (await b('POST', '/auth/login', { email, password: PERSONNE })).s };
      };
      r.bases[genre] = { attaquantDAbord: await cas(genre + '-a@essai.test', ATTAQUANT, PERSONNE), personneDAbord: await cas(genre + '-b@essai.test', PERSONNE, ATTAQUANT), memePersonne: await cas(genre + '-c@essai.test', PERSONNE, PERSONNE) };
    } finally {
      B.arreter();
      await A.pause(300);
      await base.effacer();
    }
  }
  // D. Plus de dix minutes entre les deux demandes (ici : le serveur redémarre, sa mémoire des dix minutes repart de
  //    zéro) : la seconde demande fait partir un nouveau lien, le dernier reçu. Dans les deux ordres.
  for (const [nom, premier, second] of [['attaquantPuisPersonneApresDixMinutes', ATTAQUANT, PERSONNE], ['personnePuisAttaquantApresDixMinutes', PERSONNE, ATTAQUANT]]) {
    const email = nom.slice(0, 9).toLowerCase() + '@essai.test';
    await inscrire(email, premier);
    await attendre(email, 1);
    S.arreter();
    await A.pause(300);
    S = await A.lancer(dossier, { ...A.envEmails(smtp), HUMALIS_BASE: fichier });
    await inscrire(email, second);
    const recus = await attendre(email, 2);
    r[nom] = { liens: recus.length, ...(await suite(email, await q('POST', '/auth/confirmation', { jeton: recus.at(-1) }))) };
  }
  S.arreter();

  // E. Un serveur sans « mot de passe oublie » : la confirmation disputée est refusée, et l'inscription repart de zéro.
  {
    const T = await A.lancer(dossierSansOubli, { ...A.envEmails(smtp), HUMALIS_BASE: 'donnees/z1-7-' + Date.now() + '.sqlite' });
    const t = (m, c, b) => A.requete(T.base, m, c, visiteur, b);
    const email = 'e@essai.test';
    await t('POST', '/auth/inscription', { email, motDePasse: ATTAQUANT });
    const [lien] = await attendre(email, 1);
    await t('POST', '/auth/inscription', { email, motDePasse: PERSONNE });
    const confirmation = (await t('POST', '/auth/confirmation', { jeton: lien })).s;
    const apres = [(await t('POST', '/auth/login', { email, password: ATTAQUANT })).s, (await t('POST', '/auth/login', { email, password: PERSONNE })).s];
    // Elle s'inscrit de nouveau, tout de suite : cette fois un lien part, et c'est son mot de passe.
    await t('POST', '/auth/inscription', { email, motDePasse: PERSONNE });
    const recus = await attendre(email, 2);
    const seconde = recus.length === 2 ? (await t('POST', '/auth/confirmation', { jeton: recus.at(-1) })).s : null;
    r.sansMotDePasseOublie = { confirmation, apres, liens: recus.length, seconde, personneEntre: (await t('POST', '/auth/login', { email, password: PERSONNE })).s, attaquantEntre: (await t('POST', '/auth/login', { email, password: ATTAQUANT })).s };
  }
} catch (erreur) {
  r.erreur = String(erreur?.stack ?? erreur);
} finally {
  A.toutArreter();
}
console.log(JSON.stringify(r));
process.exit(r.erreur ? 1 : 0);
