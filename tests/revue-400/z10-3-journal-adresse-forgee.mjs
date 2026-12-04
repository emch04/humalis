// Scénario R400-Z10-3 : quelle adresse le journal de sécurité écrit-il pour un refus, quand la requête apporte son
// propre X-Forwarded-For ? node z10-3-journal-adresse-forgee.mjs <dossier du serveur produit>
import { ADMIN, baseNeuve, lancer, pause, requete, toutArreter } from './aide.mjs';

const [dossier] = process.argv.slice(2);
const releve = {};
const adressesDuJournal = (serveur) => [...new Set(serveur.journal.texte.split('\n').map((ligne) => /"ip":"([^"]+)"/.exec(ligne)?.[1]).filter(Boolean))];
try {
  // 1. Le serveur seul, sans relais : rien de ce que la requête écrit ne dit d'où elle vient.
  {
    const serveur = await lancer(dossier, { ...(await baseNeuve('sqlite', dossier)).env, ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'), HUMALIS_LIMITE_CONNEXION: '' });
    const statuts = [];
    for (let i = 0; i < 12; i++) statuts.push((await requete(serveur.base, 'POST', '/auth/login', { 'x-forwarded-for': '203.0.113.7' }, { email: ADMIN, password: 'faux' + i })).s);
    await pause(300);
    releve.sansRelais = { limite: statuts.filter((s) => s === 429).length, journal: adressesDuJournal(serveur) };
    serveur.arreter();
  }
  // 2. Derrière un relais qui ajoute à la suite (nginx) : la dernière adresse est celle du visiteur, la première vient de lui.
  {
    const serveur = await lancer(dossier, { ...(await baseNeuve('sqlite', dossier)).env, ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'), HUMALIS_LIMITE_CONNEXION: '', HUMALIS_RELAIS: '1' });
    const statuts = [];
    for (let i = 0; i < 12; i++) statuts.push((await requete(serveur.base, 'POST', '/auth/login', { 'x-forwarded-for': '203.0.113.' + i + ', 198.51.100.9' }, { email: ADMIN, password: 'faux' + i })).s);
    await pause(300);
    releve.derriereUnRelais = { limite: statuts.filter((s) => s === 429).length, journal: adressesDuJournal(serveur) };
  }
} finally {
  toutArreter();
}
console.log(JSON.stringify(releve));
process.exit(0);
