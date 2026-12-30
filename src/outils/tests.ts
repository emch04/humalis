import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { analyser } from '../lexer/lexer.js';
import { analyserSyntaxe } from '../parser/parser.js';
import type { CasTest } from '../parser/ast.js';

export type { CasTest } from '../parser/ast.js';

export function decouvrirTests(projet: string): string[] {
  const dossiers = [join(projet, 'tests')];
  const fichiers: string[] = [];
  while (dossiers.length) {
    const dossier = dossiers.pop()!;
    let entrees;
    try { entrees = readdirSync(dossier, { withFileTypes: true }); } catch { continue; }
    for (const entree of entrees) {
      const chemin = join(dossier, entree.name);
      if (entree.isDirectory()) dossiers.push(chemin);
      else if (entree.isFile() && entree.name.endsWith('.test.humalis')) fichiers.push(chemin);
    }
  }
  return fichiers.sort((a, b) => a.localeCompare(b, 'fr'));
}

export function lireCasTests(fichier: string): CasTest[] {
  try { return analyserSyntaxe(analyser(readFileSync(fichier, 'utf8'))).tests; }
  catch (erreur) { throw new Error(`${fichier} : ${(erreur as Error).message}`); }
}

import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, relative, resolve, sep } from 'node:path';
import { executerEssaisDuMonde } from '../robotique/essais.js';
import { compilerProjet, DECALAGE, ligneLocale } from '../fichiers.js';
import { creerLecteurProjet } from '../fichier-au-dessus.js';
import { genererEssais } from '../cibles/programme/projet.js';
import { fileURLToPath } from 'node:url';
import { trouverPrincipal } from './developpement.js';
import { executerDansChromium, type ResultatVerification } from './tests-web.js';
import { ligneVerification, resumeVerifications } from './rapport-tests.js';
import { VERSIONS } from '../cibles/web/projet.js';
import { adresseRouteAgent } from '../analyse/serveur.js';
import type { Application } from '../ri/types.js';

/** Les routes des agents du programme, à l'adresse que la page appelle (« parler a agent ») : l'IA simulée y répond. */
export function routesDesAgents(application: Application): { adresse: string; agent: string }[] {
  return application.serveurs.flatMap((s) => (s.routesAgents ?? []).map((r) => ({ adresse: adresseRouteAgent(r.adresse), agent: r.agent })));
}

/** Le fichier principal d'un projet (humalis.projet.json), ou d'un paquet (paquet.humalis). */
function principalDe(projet: string): string {
  if (!existsSync(join(projet, 'humalis.projet.json')) && existsSync(join(projet, 'paquet.humalis'))) return join(projet, 'paquet.humalis');
  return trouverPrincipal(projet);
}

/**
 * « test "double" : » : les essais de fonctions, compilés avec le projet (le fichier principal et les fichiers
 * d'essais, en mémoire) puis lancés par Node, sans navigateur. Une erreur de compilation est rendue telle quelle.
 */
function executerEssaisDeFonctions(projet: string, principal: string, fichiersEssais: string[]): ResultatVerification[] | string {
  const virtuel = join(projet, '.humalis-essais.humalis');
  const source = [principal, ...fichiersEssais.filter((f) => f !== principal)].map((f) => `utiliser fichier "./${relative(projet, f).split(sep).join('/')}"`).join('\n') + '\n';
  const lecteur = creerLecteurProjet(projet);
  const resultat = compilerProjet(virtuel, (chemin) => (resolve(chemin) === virtuel ? source : lecteur.lire(chemin)), source, { lireMorceau: lecteur.lireMorceau });
  const erreurs = resultat.diagnostics.filter((d) => d.gravite === 'erreur');
  if (erreurs.length > 0 || !resultat.application) return erreurs.map((d) => `${d.fichier ?? relative(projet, principal)}, ligne ${d.ligne} : ${d.message}`).join('\n');
  const dossier = join(projet, '.humalis', 'tests', 'fonctions');
  mkdirSync(dossier, { recursive: true });
  writeFileSync(join(dossier, 'essais.mjs'), genererEssais(resultat.application, { nom: 'essais', source: relative(projet, principal) }));
  const fini = spawnSync(process.execPath, ['essais.mjs'], { cwd: dossier, encoding: 'utf8' });
  if (fini.status !== 0 && !fini.stdout) return fini.stderr || 'Les essais de fonctions ne se sont pas lancés.';
  const fichiers = resultat.fichiers ?? [];
  return fini.stdout.split('\n').filter((l) => l.startsWith('{')).map((l) => {
    const lu = JSON.parse(l) as { essai: string; ligne: number; reussie: boolean; message: string };
    const fichier = join(projet, fichiers[Math.floor(lu.ligne / DECALAGE)] ?? relative(projet, principal));
    return { fichier, test: lu.essai, page: '', ligne: ligneLocale(lu.ligne), succes: lu.reussie, message: lu.message };
  });
}

/** Un dossier de projet (humalis.projet.json) ou de paquet (paquet.humalis). */
const estUnProjet = (dossier: string) => existsSync(join(dossier, 'humalis.projet.json')) || existsSync(join(dossier, 'paquet.humalis'));

export async function testerProjet(cible: string, detail = false): Promise<number> {
  const fichierUnique = cible.endsWith('.test.humalis');
  // Un fichier d'essais seul : son projet est le dossier au-dessus de tests/, ou son propre dossier ; sans projet,
  // le fichier se suffit (ses fonctions et leurs essais).
  const projet = fichierUnique ? [dirname(dirname(resolve(cible))), dirname(resolve(cible))].find(estUnProjet) ?? dirname(resolve(cible)) : resolve(cible);
  if (!fichierUnique && !estUnProjet(projet)) {
    console.error(`« ${cible} » n'est pas un projet Humalis : il n'a ni humalis.projet.json ni paquet.humalis. Pour un fichier d'essais seul, écrivez son nom : humalis tester calculs.test.humalis`);
    return 1;
  }
  const fichiers = fichierUnique ? [resolve(cible)] : decouvrirTests(projet);
  const principal = estUnProjet(projet) ? principalDe(projet) : resolve(cible);
  // Les essais de fonctions écrits dans le fichier principal lui-même (un paquet, par exemple) comptent aussi.
  const tousLesCas = [...fichiers, ...(fichierUnique ? [] : [principal])].flatMap((fichier) => lireCasTests(fichier).map((test) => ({ fichier, test })));
  if (tousLesCas.length === 0) { console.error(fichiers.length === 0 ? `Aucun fichier *.test.humalis trouvé dans « ${cible} ».` : 'Aucun bloc test trouvé.'); return 1; }
  const resultatsFonctions: ResultatVerification[] = [];
  // « test "…" dans le monde "…" » : joués par MuJoCo, sans navigateur ; le monde et les nœuds sont cherchés
  // dans le projet (ou, pour un fichier d'essais seul rangé dans tests/, dans le dossier au-dessus).
  const casMonde = tousLesCas.filter((c) => c.test.monde);
  if (casMonde.length > 0) {
    const racine = estUnProjet(projet) ? projet : basename(dirname(resolve(cible))) === 'tests' ? dirname(dirname(resolve(cible))) : dirname(resolve(cible));
    const lus = await executerEssaisDuMonde(racine, casMonde, (chemin) => {
      const lecteur = creerLecteurProjet(dirname(resolve(chemin)));
      const r = compilerProjet(chemin, lecteur.lire, undefined, { lireMorceau: lecteur.lireMorceau });
      const erreurs = r.diagnostics.filter((d) => d.gravite === 'erreur');
      if (erreurs.length || !r.application) return erreurs.map((d) => `${relative(racine, d.fichier ? join(dirname(chemin), d.fichier) : chemin)}, ligne ${d.ligne} : ${d.message}`).join('\n');
      return { chemin, application: r.application };
    });
    if (typeof lus === 'string') { console.error(lus); return 1; }
    resultatsFonctions.push(...lus);
  }
  const avecFonctions = [...new Set(tousLesCas.filter((c) => c.test.page === undefined && !c.test.monde).map((c) => c.fichier))];
  if (avecFonctions.length > 0) {
    const lus = executerEssaisDeFonctions(projet, principal, avecFonctions);
    if (typeof lus === 'string') { console.error(lus); return 1; }
    resultatsFonctions.push(...lus);
  }
  const cas = tousLesCas.filter((c): c is { fichier: string; test: CasTest & { page: string } } => c.test.page !== undefined);
  if (cas.length > 0 && !estUnProjet(projet)) {
    console.error(`les essais de pages (« test … sur la page … ») ont besoin d'un projet : « ${relative(process.cwd(), cible)} » n'est pas dans un dossier avec humalis.projet.json.`);
    return 1;
  }
  if (cas.length === 0) {
    for (const resultat of resultatsFonctions) console.log(ligneVerification(projet, resultat));
    const echecs = resultatsFonctions.filter((r) => !r.succes).length;
    console.log(resumeVerifications(resultatsFonctions.length - echecs, echecs));
    return echecs ? 1 : 0;
  }
  const sortie = join(projet, '.humalis', 'tests', 'web');
  mkdirSync(dirname(sortie), { recursive: true });
  const cli = fileURLToPath(new URL('../cli.js', import.meta.url));
  const compilation = spawnSync(process.execPath, [cli, 'compile', principal, '--cible', 'web', '--sortie', sortie], { encoding: 'utf8' });
  if (compilation.status !== 0) { console.error(compilation.stderr || compilation.error?.message || 'Compilation impossible.'); return 1; }
  if (!existsSync(join(sortie, 'node_modules', 'vite'))) {
    const installation = spawnSync('npm', ['install', '--no-audit', '--no-fund'], { cwd: sortie, encoding: 'utf8' });
    if (installation.status !== 0) { console.error(`Installation impossible dans « ${sortie} » : ${installation.stderr || installation.error?.message}`); return 1; }
  }
  // Un projet du moteur n'a pas besoin de Playwright pour se construire : seulement pour ces tests.
  if (!existsSync(join(sortie, 'node_modules', 'playwright'))) {
    const installation = spawnSync('npm', ['install', '--no-save', '--no-audit', '--no-fund', `playwright@${VERSIONS.playwright}`], { cwd: sortie, encoding: 'utf8' });
    if (installation.status !== 0) { console.error(`Installation de Playwright impossible : ${installation.stderr || installation.error?.message}`); return 1; }
  }
  const construction = spawnSync('npm', ['run', 'build'], { cwd: sortie, encoding: 'utf8' });
  if (construction.status !== 0) { console.error(`Construction impossible : ${construction.stderr || construction.error?.message}`); return 1; }
  const serveur = spawn(join(sortie, 'node_modules', '.bin', 'vite'), ['preview', '--host', '127.0.0.1', '--port', '0'], { cwd: sortie });
  try {
    const adresse = await new Promise<string>((ok, echec) => {
      const minuteur = setTimeout(() => echec(new Error('Délai de lancement de Vite dépassé.')), 10000);
      serveur.stdout?.on('data', (donnees) => { const valeur = String(donnees).match(/http:\/\/(?:localhost|127\.0\.0\.1):\d+/u); if (valeur) { clearTimeout(minuteur); ok(valeur[0]); } });
      serveur.once('error', (erreur) => { clearTimeout(minuteur); echec(erreur); });
      serveur.once('exit', () => { clearTimeout(minuteur); echec(new Error('Vite s’est arrêté avant les tests.')); });
    });
    // « parler a agent » : l'IA simulée répond aussi sur les routes des agents du serveur.
    const lecteurPrincipal = creerLecteurProjet(dirname(resolve(principal)));
    const lu = compilerProjet(principal, lecteurPrincipal.lire, undefined, { lireMorceau: lecteurPrincipal.lireMorceau });
    const routesAgents = lu.application ? routesDesAgents(lu.application) : [];
    const resultats = [...resultatsFonctions, ...(await executerDansChromium(sortie, adresse, cas, detail, routesAgents))];
    for (const resultat of resultats) console.log(ligneVerification(projet, resultat));
    const echecs = resultats.filter((r) => !r.succes).length;
    console.log(resumeVerifications(resultats.length - echecs, echecs));
    return echecs ? 1 : 0;
  } finally { serveur.kill(); }
}
