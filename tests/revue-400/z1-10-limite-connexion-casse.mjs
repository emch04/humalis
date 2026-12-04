// R400-Z1-10 : la limite des essais de connexion ne compte pas « /auth/LOGIN » ni « /auth/login/ ».
//   node z1-10-limite-connexion-casse.mjs <dossier du serveur produit>
import * as A from './aide.mjs';

const dossier = process.argv[2];
const r = {};
try {
  // Trois essais de connexion par adresse et par quart d'heure.
  const S = await A.lancer(dossier, { HUMALIS_LIMITE_CONNEXION: '3', HUMALIS_BASE: 'donnees/z1-10-' + Date.now() + '.sqlite' });
  const visiteur = await A.visiteur();
  const faux = { email: A.ADMIN, password: 'Faux-Mot-De-Passe-1!' };
  const serie = async (chemin, corps = faux, nombre = 8) => {
    const statuts = [];
    for (let i = 0; i < nombre; i++) statuts.push((await A.requete(S.base, 'POST', chemin, visiteur, corps)).s);
    return statuts;
  };
  // Le témoin : le quatrième essai est refusé sans que le mot de passe soit regardé.
  r.temoin = await serie('/auth/login', faux, 6);
  // L'attaque : la même route, écrite autrement. Express la reconnaît ; le limiteur, non.
  r.majuscules = await serie('/auth/LOGIN');
  r.barreFinale = await serie('/auth/login/');
  r.quaranteEssais = (await serie('/AUTH/Login/', faux, 40)).filter((s) => s === 401).length;
  // Et le bon mot de passe entre par là, la limite pourtant atteinte.
  r.bonMotDePasse = (await A.requete(S.base, 'POST', '/auth/Login/', visiteur, { email: A.ADMIN, password: A.MOT_DE_PASSE })).s;
  // Les deux autres portes du même limiteur.
  r.oubliTemoin = await serie('/auth/forgot-password', { email: 'personne@essai.test' }, 3);
  r.oubli = await serie('/auth/Forgot-Password', { email: 'personne@essai.test' });
  r.lien = await serie('/auth/Reset-Password', { token: 'a'.repeat(64), password: A.MOT_DE_PASSE });
} catch (erreur) {
  r.erreur = String(erreur?.stack ?? erreur);
} finally {
  A.toutArreter();
}
console.log(JSON.stringify(r));
process.exit(r.erreur ? 1 : 0);
