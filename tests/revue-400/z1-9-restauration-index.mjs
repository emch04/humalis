// R400-Z1-9 : sur PostgreSQL, une sauvegarde modifiée fait créer un index unique de son choix dans une base neuve.
//   node z1-9-restauration-index.mjs <dossier du serveur produit>     (HUMALIS_ESSAI_POSTGRES dit où créer les bases)
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import * as A from './aide.mjs';

const dossier = process.argv[2];
const r = {};
const origine = await A.baseNeuve('postgres', dossier);
const neuve = await A.baseNeuve('postgres', dossier);
try {
  // Un serveur avec un produit, puis sa sauvegarde, par le script du serveur produit.
  let S = await A.lancer(dossier, origine.env);
  let admin = await A.connecter(S.base, A.ADMIN);
  await A.requete(S.base, 'POST', '/api/produits', admin.entetes, { nom: 'Un', prix: 1, stock: 1 });
  S.arreter();
  await A.pause(300);
  const lieu = join(dossier, 'sauvegardes-z1-9-' + Date.now());
  mkdirSync(lieu, { recursive: true });
  const fichier = join(lieu, 'origine.jsonl.gz');
  execFileSync('node', ['scripts/sauvegarder.mjs', fichier], { cwd: dossier, env: { ...process.env, ...origine.env }, stdio: 'pipe' });
  const lignes = gunzipSync(readFileSync(fichier)).toString().split('\n');
  // Le fichier modifié : un index unique sur une constante. La table ne pourra plus jamais avoir deux fiches.
  const entete = JSON.parse(lignes[0]);
  entete.formes.humalis_produit.index.push('CREATE UNIQUE INDEX piege ON public.humalis_produit USING btree ((1))');
  const piege = join(lieu, 'piege.jsonl.gz');
  writeFileSync(piege, gzipSync([JSON.stringify(entete), ...lignes.slice(1)].join('\n')));
  // Restauré dans une base neuve, par le script du serveur produit.
  try {
    execFileSync('node', ['scripts/restaurer.mjs', piege], { cwd: dossier, env: { ...process.env, ...neuve.env }, stdio: 'pipe' });
    r.restauration = 'acceptée';
  } catch {
    r.restauration = 'refusée';
  }
  // Le serveur repart sur la base restaurée : deux créations.
  S = await A.lancer(dossier, neuve.env);
  admin = await A.connecter(S.base, A.ADMIN).catch(() => null);
  r.creations = admin ? [(await A.requete(S.base, 'POST', '/api/produits', admin.entetes, { nom: 'Deux', prix: 1, stock: 1 })).s, (await A.requete(S.base, 'POST', '/api/produits', admin.entetes, { nom: 'Trois', prix: 1, stock: 1 })).s] : null;
} catch (erreur) {
  r.erreur = String(erreur?.stack ?? erreur);
} finally {
  A.toutArreter();
  await A.pause(300);
  await origine.effacer();
  await neuve.effacer();
}
console.log(JSON.stringify(r));
process.exit(r.erreur ? 1 : 0);
