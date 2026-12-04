// Scénario R400-Z10-7 : plusieurs exemplaires du serveur qui ne sont pas d'accord sur l'heure (deux fuseaux) : la tâche
// « toutes les heures » tourne-t-elle une fois, ou chacun la reprend-il à l'autre ?
// node z10-7-tache-fuseaux.mjs <dossier du serveur produit> [postgres]
import { createRequire } from 'node:module';
import { ADMIN, baseNeuve, connecter, lancer, pause, requete, toutArreter } from './aide.mjs';

const [dossier, genre = 'sqlite'] = process.argv.slice(2);
const releve = {};
const base = await baseNeuve(genre, dossier);
const env = { ...base.env, ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64') };
/** Combien de fois la tâche du programme (« toutes les heures : creer journal avec nom "tache" ») a tourné. */
const executions = async (serveur) => {
  const admin = (await connecter(serveur.base, ADMIN)).entetes;
  return (await requete(serveur.base, 'GET', '/api/journaux', admin)).j.filter((j) => j.nom === 'tache').length;
};
try {
  if (genre === 'sqlite') {
    // Un fichier SQLite n'a qu'un exemplaire à la fois : quatre démarrages de suite, le fuseau changeant à chaque fois
    // (un hébergeur qui redémarre le serveur sur une autre machine). L'heure en Inde n'est jamais celle de Londres.
    releve.demarrages = [];
    for (const fuseau of ['Asia/Kolkata', 'UTC', 'Asia/Kolkata', 'UTC']) {
      const serveur = await lancer(dossier, { ...env, TZ: fuseau });
      await pause(1200);
      releve.demarrages.push(await executions(serveur));
      serveur.arreter();
      await pause(300);
    }
    // Le témoin : l'heure suivante est bien une nouvelle période (un exemplaire dont l'horloge avance d'une heure).
  } else {
    // PostgreSQL : deux exemplaires en même temps, sur deux fuseaux. Chaque minute, chacun regarde s'il doit lancer la tâche.
    const ici = await lancer(dossier, { ...env, TZ: 'Asia/Kolkata' });
    await pause(1500);
    const ailleurs = await lancer(dossier, { ...env, TZ: 'UTC' });
    await pause(1500);
    releve.apresLesDeuxDemarrages = await executions(ici);
    await pause(65_000);
    releve.uneMinutePlusTard = await executions(ailleurs);
    await pause(60_000);
    releve.deuxMinutesPlusTard = await executions(ici);
    // La période gardée par la base est la plus avancée des deux.
    const pg = createRequire(dossier + '/package.json')('pg');
    const sql = new pg.Client({ connectionString: base.env.DATABASE_URL });
    await sql.connect();
    releve.periodes = (await sql.query('SELECT periode FROM humalis_taches')).rows.length;
    await sql.end();
  }
} finally {
  toutArreter();
  await base.effacer();
}
console.log(JSON.stringify(releve));
process.exit(0);
