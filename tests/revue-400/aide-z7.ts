// Revue 4.0.0, zone 7 : ce que les cibles produisent pour l'utilisateur final. Outils des essais d'attaque.
//
// Un essai compile un programme Humalis, écrit le site produit, le sert comme le ferait un hébergeur (avec ou sans
// le fichier « _headers »), puis l'attaque dans Chromium (Playwright). Sans Playwright, les essais de navigateur
// sont sautés et le disent : NODE_PATH doit mener à un node_modules qui le contient.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { createRequire } from 'node:module';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { compiler } from '../../src/compilateur.js';
import { genererProjetMoteur } from '../../src/cibles/moteur/projet.js';
import { genererProjetStatique } from '../../src/cibles/statique/projet.js';
import { dossierDEssai, installerSiBesoin } from '../aide-installation.js';

export type Fichiers = Map<string, string | Uint8Array>;

/** Compile, sans erreur permise, et rend l'application. */
export function application(source: string) {
  const r = compiler(source);
  const erreurs = r.diagnostics.filter((d) => d.gravite === 'erreur');
  if (erreurs.length || !r.application) throw new Error(`Le programme d'essai ne compile pas :\n${erreurs.map((e) => `ligne ${e.ligne} : ${e.message}`).join('\n')}`);
  return r.application;
}

/** Le site produit pour la cible « statique » (HTML, CSS et JavaScript sans construction). */
export function siteStatique(source: string, options: Record<string, unknown> = {}): Fichiers {
  return genererProjetStatique(application(source), { nom: 'essai', source: 'essai.humalis', ...options } as never);
}

/** Le projet produit pour la cible « web » (le moteur de rendu, à construire avec Vite). */
export function projetWeb(source: string, options: Record<string, unknown> = {}): Fichiers {
  return genererProjetMoteur(application(source), { nom: 'essai', source: 'essai.humalis', ...options } as never);
}

export function ecrire(dossier: string, fichiers: Fichiers): void {
  for (const [chemin, contenu] of fichiers) {
    mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
    writeFileSync(join(dossier, chemin), contenu);
  }
}

/** Écrit un site statique dans un dossier d'essai neuf, et rend ce dossier. */
export function ecrireStatique(nom: string, fichiers: Fichiers): string {
  const dossier = dossierDEssai(`humalis-z7-${nom}`);
  rmSync(dossier, { recursive: true, force: true });
  ecrire(dossier, fichiers);
  return dossier;
}

/** Écrit le projet web, installe ses paquets (gardés d'une fois sur l'autre), lance « vite build » : rend « dist ». */
export function construireWeb(nom: string, fichiers: Fichiers): string {
  const dossier = dossierDEssai(`humalis-z7-${nom}`);
  for (const entree of ['index.html', '404.html', 'src', 'public', 'dist']) rmSync(join(dossier, entree), { recursive: true, force: true });
  ecrire(dossier, fichiers);
  installerSiBesoin(dossier);
  const vite = spawnSync('npx', ['vite', 'build', '--logLevel', 'warn'], { cwd: dossier, encoding: 'utf8' });
  if (vite.status !== 0) throw new Error(`vite build a échoué :\n${vite.stdout}\n${vite.stderr}`);
  return join(dossier, 'dist');
}

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.map': 'application/json',
  '.png': 'image/png',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml',
};

interface Regle { motif: RegExp; retraits: string[]; poses: [string, string][] }

/** Le fichier « _headers », lu comme le lisent les hébergeurs qui le connaissent (« /* », chemin exact, « ! En-Tete »). */
function lireEntetes(texte: string): Regle[] {
  const regles: Regle[] = [];
  for (const ligne of texte.split('\n')) {
    if (ligne.trim() === '' || ligne.trim().startsWith('#')) continue;
    if (!/^\s/.test(ligne)) {
      const motif = new RegExp(`^${ligne.trim().replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`);
      regles.push({ motif, retraits: [], poses: [] });
      continue;
    }
    const regle = regles.at(-1);
    if (!regle) continue;
    const contenu = ligne.trim();
    if (contenu.startsWith('!')) regle.retraits.push(contenu.slice(1).trim().toLowerCase());
    else {
      const deuxPoints = contenu.indexOf(':');
      regle.poses.push([contenu.slice(0, deuxPoints).trim().toLowerCase(), contenu.slice(deuxPoints + 1).trim()]);
    }
  }
  return regles;
}

export interface Reponse { statut: number; entetes: Record<string, string>; corps: Buffer }

/** Ce qu'un hébergeur de fichiers répond à une adresse : « x », « x.html », « x/index.html », puis « 404.html ». */
function repondre(dossier: string, regles: Regle[], adresse: string): Reponse {
  const chemin = decodeURIComponent(new URL(adresse, 'http://x').pathname);
  const propre = normalize(chemin);
  if (propre.split(sep).includes('..')) return { statut: 400, entetes: {}, corps: Buffer.from('') };
  const candidats = [join(dossier, propre), join(dossier, `${propre}.html`), join(dossier, propre, 'index.html')];
  let fichier = candidats.find((c) => existsSync(c) && statSync(c).isFile());
  let statut = 200;
  if (!fichier) { fichier = join(dossier, '404.html'); statut = 404; }
  if (!existsSync(fichier)) return { statut: 404, entetes: {}, corps: Buffer.from('introuvable') };
  const entetes = new Map<string, string>([['content-type', TYPES[extname(fichier)] ?? 'application/octet-stream']]);
  for (const regle of regles) {
    if (!regle.motif.test(chemin)) continue;
    for (const nom of regle.retraits) entetes.delete(nom);
    for (const [nom, valeur] of regle.poses) entetes.set(nom, valeur);
  }
  return { statut, entetes: Object.fromEntries(entetes), corps: readFileSync(fichier) };
}

const reglesDe = (dossier: string, entetes: boolean): Regle[] => (entetes && existsSync(join(dossier, '_headers')) ? lireEntetes(readFileSync(join(dossier, '_headers'), 'utf8')) : []);

export interface Site { url: string; port: number; fermer: () => Promise<void>; demandes: string[] }

/**
 * Sert un dossier sur cette machine (http://localhost). « entetes » : true, l'hébergeur lit « _headers » ; false, il ne
 * le lit pas (nginx, Apache ou un autre hébergeur de fichiers, sans les lignes recopiées à la main).
 */
export function servir(dossier: string, options: { entetes: boolean; hote?: string } = { entetes: true }): Promise<Site> {
  const regles = reglesDe(dossier, options.entetes);
  const demandes: string[] = [];
  const serveur: Server = createServer((requete: IncomingMessage, reponse: ServerResponse) => {
    demandes.push(requete.url ?? '/');
    const r = repondre(dossier, regles, requete.url ?? '/');
    reponse.writeHead(r.statut, r.entetes);
    reponse.end(r.corps);
  });
  const hote = options.hote ?? 'localhost';
  return new Promise((ok) => serveur.listen(0, '127.0.0.1', () => {
    const port = (serveur.address() as { port: number }).port;
    ok({ url: `http://${hote}:${port}`, port, demandes, fermer: () => new Promise((fini) => { serveur.closeAllConnections(); serveur.close(() => fini()); }) });
  }));
}

/**
 * Sert un dossier à une origine https:// dans le navigateur de l'essai (les requêtes sont interceptées, rien ne sort
 * de la machine) : le site est alors en https, comme en production, et sa politique « https: » vaut pour lui-même.
 * Rend la liste des adresses demandées.
 */
export async function servirEnHttps(contexte: any, origine: string, dossier: string, options: { entetes: boolean }): Promise<string[]> {
  const regles = reglesDe(dossier, options.entetes);
  const demandes: string[] = [];
  await contexte.route(`${origine}/**`, (route: any) => {
    const url: string = route.request().url();
    demandes.push(url);
    const r = repondre(dossier, regles, url);
    return route.fulfill({ status: r.statut, headers: r.entetes, body: r.corps });
  });
  return demandes;
}

/**
 * Le site d'un attaquant, à son origine https:// : chaque requête qui lui arrive est notée (rien ne sort de la machine).
 * « pages » donne le HTML de quelques adresses ; les autres reçoivent une page vide.
 */
export async function siteAttaquant(contexte: any, origine: string, pages: Record<string, string> = {}): Promise<string[]> {
  const recues: string[] = [];
  await contexte.route(`${origine}/**`, (route: any) => {
    const url: string = route.request().url();
    recues.push(url);
    const chemin = new URL(url).pathname;
    return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: pages[chemin] ?? '<!doctype html><title>attaquant</title><p>attaquant</p>' });
  });
  return recues;
}

type Playwright = { chromium: { launch: (o?: unknown) => Promise<any> } };

/**
 * « chromium.launch » lance le Chromium complet sans fenêtre (channel « chromium »), pas l'ancien headless shell que
 * Playwright prend par défaut : sur un Mac dont la session est verrouillée, ce dernier ne produit plus d'images
 * (requestAnimationFrame ne se déclenche plus) et chaque clic attend en vain que l'élément soit stable. Un essai qui
 * choisit lui-même son canal le garde ; repli sur le shell quand il est seul installé (comme src/outils/tests-web.ts).
 */
function avecChromiumComplet(module: Playwright): Playwright {
  const lancer = module.chromium.launch.bind(module.chromium);
  const chromium = new Proxy(module.chromium, {
    get: (cible, nom) => {
      if (nom === 'launch') {
        return (options?: { channel?: string }) => (options?.channel !== undefined ? lancer(options) : lancer({ ...options, channel: 'chromium' }).catch(() => lancer(options)));
      }
      const valeur = Reflect.get(cible, nom, cible);
      return typeof valeur === 'function' ? valeur.bind(cible) : valeur;
    },
  });
  return new Proxy(module, { get: (cible, nom) => (nom === 'chromium' ? chromium : Reflect.get(cible, nom, cible)) });
}

let playwrightTrouve: Playwright | null | undefined;

/** Playwright, cherché dans NODE_PATH puis dans le dossier personnel (comme scripts/outils-essai.mjs) ; undefined s'il manque. */
export function playwright(): Playwright | undefined {
  if (playwrightTrouve !== undefined) return playwrightTrouve ?? undefined;
  const dossiers = [...(process.env.NODE_PATH ?? '').split(':').filter(Boolean), join(process.env.HOME ?? '', 'astratra/node_modules')];
  for (const dossier of dossiers) {
    if (existsSync(join(dossier, 'playwright'))) return (playwrightTrouve = avecChromiumComplet(createRequire(join(dossier, 'x.js'))('playwright')));
  }
  playwrightTrouve = null;
  return undefined;
}

export const SANS_NAVIGATEUR = playwright() === undefined;
export const RAISON_SANS_NAVIGATEUR = 'Playwright est introuvable (NODE_PATH doit mener à un node_modules qui le contient) : essai de navigateur sauté.';

/** Un Chromium sans fenêtre. */
export async function chromium(): Promise<any> {
  const p = playwright();
  if (!p) throw new Error(RAISON_SANS_NAVIGATEUR);
  return p.chromium.launch();
}

/** Les lignes d'un programme : « > » en tête vaut quatre espaces. */
export const programme = (...lignes: string[]): string => lignes.map((l) => l.replace(/^>+/, (m) => '    '.repeat(m.length))).join('\n') + '\n';
