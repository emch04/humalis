// L'attaque EPUB (index d'un livre reçu, corrigé le 3 déc. : retour en arrière des expressions régulières), rejouée
// contre un serveur produit lancé comme en production :
//   node serveur-epub-production.mjs <dossier du serveur produit> <dossier des livres piégés> [port]
// Sans port, le système en choisit un libre (tests/aide-ports.ts).
// Le serveur est lancé par « npm start » avec NODE_ENV=production. Pendant chaque envoi, une sonde demande /sante
// toutes les 20 ms : si l'index retient la boucle du serveur, elle attend. La dernière ligne écrite est un relevé JSON.
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { attendrePret, portLibre } from './aide-ports.ts';

const [racine, livres] = process.argv.slice(2);
const port = process.argv[4] ? Number(process.argv[4]) : await portLibre();
const stockage = mkdtempSync(join(tmpdir(), 'humalis-epub-'));
const MOT_DE_PASSE = 'Essai-Solide-2026!';
const { NODE_ENV: _sansNodeEnv, ...environnement } = process.env;
const serveur = spawn('npm', ['start', '--silent'], {
  cwd: racine,
  detached: true,
  env: { ...environnement, NODE_ENV: 'production', PORT: String(port), HUMALIS_ECOUTE: '127.0.0.1', JWT_SECRET: 'j'.repeat(40), HUMALIS_ADMIN_EMAIL: 'admin@essai.test', HUMALIS_ADMIN_MOT_DE_PASSE: MOT_DE_PASSE, HUMALIS_STOCKAGE: stockage, HUMALIS_LIMITE_API: '100000' },
});
let journal = '';
serveur.stdout.on('data', (d) => (journal += d));
serveur.stderr.on('data', (d) => (journal += d));
const base = 'http://127.0.0.1:' + port;
const pause = (ms) => new Promise((p) => setTimeout(p, ms));
const r = {};

/** Une sonde : /sante toutes les 20 ms ; rend la plus longue attente vue. */
function sonder() {
  let encore = true;
  let pire = 0;
  const tourner = (async () => {
    while (encore) {
      const debut = performance.now();
      await fetch(base + '/sante').catch(() => undefined);
      pire = Math.max(pire, performance.now() - debut);
      await pause(20);
    }
  })();
  return async () => {
    encore = false;
    await tourner;
    return Math.round(pire);
  };
}

try {
  // Ce serveur-ci est à l'écoute (un port déjà pris l'arrête : l'essai échoue au lieu de parler à un autre serveur).
  await attendrePret(serveur, 'le serveur', 60_000);
  let pret = false;
  for (let i = 0; i < 300 && !pret; i++) {
    pret = await fetch(base + '/sante').then((x) => x.ok, () => false);
    if (!pret) await pause(200);
  }
  if (!pret) throw new Error('le serveur ne démarre pas');
  const jeton = (await (await fetch(base + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'admin@essai.test', password: MOT_DE_PASSE }) })).json()).data.token;
  const auth = { authorization: 'Bearer ' + jeton };
  const envoyer = async (nom) => {
    const f = new FormData();
    f.append('titre', nom);
    f.append('fichier', new Blob([readFileSync(join(livres, nom))]), nom);
    const debut = performance.now();
    const reponse = await fetch(base + '/api/tomes', { method: 'POST', headers: auth, body: f });
    const corps = await reponse.json().catch(() => null);
    return { statut: reponse.status, ms: Math.round(performance.now() - debut), pages: corps?.fichier?.pages ?? null, adresse: corps?.fichier?.adresse ?? null, ...(reponse.status === 201 ? {} : { erreur: corps?.erreur ?? null }) };
  };

  // Le témoin : un vrai livre, indexé et servi page par page.
  const temoin = await envoyer('temoin.epub');
  const premiere = await fetch(base + temoin.adresse + '/pages/1', { headers: auth });
  r.temoin = { statut: temoin.statut, pages: temoin.pages, premiere: premiere.status, type: premiere.headers.get('content-type') };

  // Chaque livre piégé, seul : sa durée, ses pages, et la plus longue attente de la sonde pendant l'envoi.
  r.pieges = {};
  for (const nom of readdirSync(livres).filter((n) => n.startsWith('piege-')).sort()) {
    const fin = sonder();
    const envoi = await envoyer(nom);
    r.pieges[nom] = { statut: envoi.statut, ms: envoi.ms, pages: envoi.pages, sante: await fin(), ...(envoi.erreur === undefined ? {} : { erreur: envoi.erreur }) };
  }

  // Dix livres au plafond (4 Mo de balises jamais fermées par texte), envoyés en même temps.
  {
    const fin = sonder();
    const debut = performance.now();
    const envois = await Promise.all(Array.from({ length: 10 }, () => envoyer('plafond.epub')));
    r.dixEnMemeTemps = { statuts: [...new Set(envois.map((e) => e.statut))], ms: Math.round(performance.now() - debut), pire: Math.max(...envois.map((e) => e.ms)), sante: await fin(), erreurs: envois.filter((e) => e.statut !== 201).map((e) => e.statut + ' ' + e.erreur) };
  }
  console.log(JSON.stringify(r));
} catch (erreur) {
  r.erreur = String(erreur?.stack ?? erreur) + '\n' + journal.slice(-3000);
  console.log(JSON.stringify(r));
  process.exitCode = 1;
} finally {
  // Un arrêt propre attend la fin des requêtes en cours : un serveur retenu par un index ne s'arrêterait jamais.
  for (const signal of ['SIGTERM', 'SIGKILL']) {
    try {
      process.kill(-serveur.pid, signal);
    } catch {
      // Déjà arrêté.
    }
    await pause(500);
  }
  rmSync(stockage, { recursive: true, force: true });
  process.exit();
}
