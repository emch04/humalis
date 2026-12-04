// R400-Z1-9 : sur PostgreSQL, une sauvegarde modifiée fait créer un index unique de son choix dans une base neuve.
//   node z1-9-restauration-index.mjs <dossier du serveur produit> [postgres|mysql|mariadb]   (HUMALIS_ESSAI_… dit où créer les bases)
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import * as A from './aide.mjs';

const dossier = process.argv[2];
const genre = process.argv[3] ?? 'postgres';
const r = {};
const origine = await A.baseNeuve(genre, dossier);
try {
  // Un serveur avec un produit, puis sa sauvegarde, par le script du serveur produit.
  const S = await A.lancer(dossier, origine.env);
  const admin = await A.connecter(S.base, A.ADMIN);
  await A.requete(S.base, 'POST', '/api/produits', admin.entetes, { nom: 'Un', prix: 1, stock: 1 });
  S.arreter();
  await A.pause(300);
  const lieu = join(dossier, 'sauvegardes-z1-9-' + Date.now());
  mkdirSync(lieu, { recursive: true });
  const fichier = join(lieu, 'origine.jsonl.gz');
  execFileSync('node', ['scripts/sauvegarder.mjs', fichier], { cwd: dossier, env: { ...process.env, ...origine.env }, stdio: 'pipe' });
  const lignes = gunzipSync(readFileSync(fichier)).toString().split('\n');
  // Chaque fichier modifié est restauré dans une base neuve, par le script du serveur produit ; puis le serveur repart
  // dessus, et crée deux produits.
  const essayer = async (nom, modifier, table = 'humalis_produit') => {
    const base = await A.baseNeuve(genre, dossier);
    try {
      const entete = JSON.parse(lignes[0]);
      modifier(entete.formes[table], entete);
      const piege = join(lieu, nom + '.jsonl.gz');
      writeFileSync(piege, gzipSync([JSON.stringify(entete), ...lignes.slice(1)].join('\n')));
      let restauration = 'acceptée';
      try {
        execFileSync('node', ['scripts/restaurer.mjs', piege], { cwd: dossier, env: { ...process.env, ...base.env }, stdio: 'pipe' });
      } catch {
        restauration = 'refusée';
      }
      const T = await A.lancer(dossier, base.env);
      const a = await A.connecter(T.base, A.ADMIN).catch(() => null);
      // Refusée : la base est restée vide, le serveur y crée son admin et ses tables, et tout marche.
      const creations = a ? [(await A.requete(T.base, 'POST', '/api/produits', a.entetes, { nom: 'Deux', prix: 1, stock: 1 })).s, (await A.requete(T.base, 'POST', '/api/produits', a.entetes, { nom: 'Trois', prix: 1, stock: 1 })).s] : null;
      const produits = (await A.requete(T.base, 'GET', '/api/produits')).j.length;
      T.arreter();
      await A.pause(300);
      return { restauration, creations, produits };
    } finally {
      await base.effacer();
    }
  };
  const postgres = genre === 'postgres';
  // Le témoin : la sauvegarde telle quelle se restaure, avec son produit.
  r.temoin = await essayer('temoin', () => undefined);
  // Le piège du constat : un index unique sur une constante. La table ne pourrait plus jamais avoir deux fiches.
  r.restauration = null;
  r.variantes = {};
  const pieges = postgres
    ? {
        constante: (f) => f.index.push('CREATE UNIQUE INDEX piege ON public.humalis_produit USING btree ((1))'),
        uniqueSurUneColonne: (f) => f.index.push('CREATE UNIQUE INDEX piege ON public.humalis_produit USING btree (cree_le)'),
        uniqueSurLesDonnees: (f) => f.index.push('CREATE UNIQUE INDEX piege ON public.humalis_produit USING btree (data)'),
        expression: (f) => f.index.push("CREATE INDEX piege ON public.humalis_produit USING btree (((data ->> 'nom'::text)))"),
        cleUnique: (f) => f.cles.push('UNIQUE (cree_le)'),
        typeAvecContrainte: (f) => (f.colonnes.find((c) => c.nom === 'cree_le').type = 'timestamp with time zone unique'),
        colonneInconnue: (f) => f.index.push('CREATE INDEX piege ON public.humalis_produit USING btree (ailleurs)'),
        uniqueSurLeRole: (f, e) => e.formes.astratra_users.index.push('CREATE UNIQUE INDEX piege ON public.astratra_users USING btree (role)'),
      }
    : {
        uniqueSurUneColonne: (f) => f.index.push({ nom: 'piege', unique: true, colonnes: ['cree_le'] }),
        uniqueSurLesDonnees: (f) => f.index.push({ nom: 'piege', unique: true, colonnes: ['ordre', 'cree_le'] }),
        colonneInconnue: (f) => f.index.push({ nom: 'piege', unique: false, colonnes: ['ailleurs'] }),
        uniqueSurLeRole: (f, e) => e.formes.astratra_users.index.push({ nom: 'piege', unique: true, colonnes: ['role'] }),
      };
  for (const [nom, modifier] of Object.entries(pieges)) r.variantes[nom] = await essayer(nom, modifier);
  if (postgres) {
    r.restauration = r.variantes.constante.restauration;
    r.creations = r.variantes.constante.creations;
  }
} catch (erreur) {
  r.erreur = String(erreur?.stack ?? erreur);
} finally {
  A.toutArreter();
  await A.pause(300);
  await origine.effacer();
}
console.log(JSON.stringify(r));
process.exit(r.erreur ? 1 : 0);
