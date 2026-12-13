// Quatre défauts trouvés en construisant une page d'accueil en 3d : une scène sortie de l'écran continuait de se dessiner ;
// la première ombre d'un feuillage semé se dessinait sans son tampon d'indices (GL_INVALID_OPERATION) ; un modèle nommé
// « etoiles.glb » cassait la construction du site ; « humalis lancer » ne servait pas un ciel panoramique.
import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { preparationJeux3d } from '../src/machine/jeux3d.js';
import { programme } from './analyse/aide.js';

const PAGE_3D = programme('page "a" :', '>variable tour = 0', '>scene 3d "vallee" de 800 par 500 avec description "Une vallée" :', '>>camera a tour, 2, 8 regardant 0, 0, 0', '>>cube a 0, 0, 0 de 1 par 1 par 1', '>a chaque image :', '>>changer tour par tour + 1');
const PAGE_2D = programme('page "a" :', '>variable tour = 0', '>scene "balle" de 800 par 500 avec description "Une balle" :', '>>cercle a tour, 20 de rayon 10', '>a chaque image :', '>>changer tour par tour + 1');

function produire(source: string, medias?: Map<string, { octets: number; genre: string; contenu: string }>): Map<string, string> {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return genererProjetMoteur(r.application!, { nom: 'essai', source: 'essai.humalis', ...(medias ? { medias } : {}) } as Parameters<typeof genererProjetMoteur>[1]) as Map<string, string>;
}

/** Joue la page sur Node, la carte graphique remplacée par un compteur : le nombre de dessins de chaque étape. */
function jouer(source: string, module: string, remplacements: [string, string][], avecObservateur = true): Record<string, number> {
  const dossier = mkdtempSync(join(tmpdir(), 'hors-ecran-'));
  try {
    for (const [chemin, contenu] of produire(source)) {
      if (!chemin.startsWith('src/')) continue;
      let texte = String(contenu);
      if (chemin === module) for (const [avant, apres] of remplacements) { expect(texte).toContain(avant); texte = texte.replace(avant, apres); }
      mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
      writeFileSync(join(dossier, chemin), texte);
    }
    writeFileSync(join(dossier, 'package.json'), '{ "type": "module" }');
    writeFileSync(join(dossier, 'jouer.mjs'), `
globalThis.__dessins = 0; let file = [], numero = 0, voir, ferme = 0;
globalThis.requestAnimationFrame = (f) => { file.push({ id: ++numero, f }); return numero; };
globalThis.cancelAnimationFrame = (id) => { file = file.filter((x) => x.id !== id); };
${avecObservateur ? 'globalThis.IntersectionObserver = class { constructor(f) { voir = (v) => f([{ isIntersecting: v }]); } observe() {} disconnect() { ferme++; } };' : ''}
globalThis.window = Object.assign(globalThis, { addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), devicePixelRatio: 1, location: { pathname: '/', search: '', hash: '', href: 'http://x/' }, history: { replaceState() {} } });
const element = () => ({ nodeType: 1, style: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, dataset: {}, content: { firstChild: null }, clientWidth: 800, setAttribute() {}, getAttribute: () => null, addEventListener() {}, removeEventListener() {}, append() {}, insertBefore: (n) => n, removeChild() {}, querySelectorAll: () => [], querySelector: () => null, getContext: () => null, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 500 }) });
globalThis.document = { hidden: false, readyState: 'complete', documentElement: element(), body: element(), head: element(), addEventListener() {}, removeEventListener() {}, createElement: element, createTextNode: element, createComment: element, createDocumentFragment: element, querySelectorAll: () => [], querySelector: () => null, getElementById: () => null };
globalThis.Image = class { addEventListener() {} }; globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const r = new Proxy([], { get: (c, k) => (typeof k === 'string' && /^\\d+$/.test(k) ? (c[k] ??= element()) : c[k]) });
const { default: couche } = await import('./src/couches/a.js'); couche(r, '/');
let t = 1000; const pause = () => new Promise((f) => setImmediate(f));
const images = async (n) => { const avant = __dessins; for (let i = 0; i < n; i++) { t += 1000 / 60; const l = file; file = []; for (const x of l) x.f(t); await pause(); } return __dessins - avant; };
const sortie = { vue: await images(30) }; voir?.(false); sortie.cachee = await images(30); sortie.boucleVivante = file.length; voir?.(true); sortie.revenue = await images(30);
console.log(JSON.stringify(sortie)); process.exit(0);
`);
    const fini = spawnSync(process.execPath, [join(dossier, 'jouer.mjs')], { encoding: 'utf8', timeout: 60_000 });
    if (fini.status !== 0) throw new Error(fini.stderr);
    return JSON.parse(fini.stdout) as Record<string, number>;
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

const SANS_CARTE_3D: [string, string][] = [['m ??= moteur3d(toile, redessiner);', 'm ??= { detruireTout() {} };'], ['dessiner(m, etat, options, liste, toile);', 'globalThis.__dessins++;']];
const SANS_TOILE_2D: [string, string][] = [['peindre(toile, options, formes, fond, etat);', 'globalThis.__dessins++;']];

describe('une scène sortie de l’écran ne se dessine plus', () => {
  it.each([['3d', PAGE_3D, 'src/humalis/jeux3d.js', SANS_CARTE_3D], ['2d', PAGE_2D, 'src/humalis/jeux.js', SANS_TOILE_2D]] as const)('scène %s : rien hors de l’écran, la partie continue, le dessin reprend au retour', (_n, source, module, sans) => {
    const r = jouer(source, module, [...sans]);
    expect(r.vue).toBeGreaterThan(25);
    expect(r.cachee).toBe(0);
    expect(r.boucleVivante).toBeGreaterThan(0);
    expect(r.revenue).toBeGreaterThan(25);
  });

  it('sans IntersectionObserver (un vieux navigateur), la scène est toujours dessinée', () => {
    const r = jouer(PAGE_3D, 'src/humalis/jeux3d.js', SANS_CARTE_3D, false);
    expect(r.cachee).toBeGreaterThan(25);
  });
});

describe('les trois autres défauts de l’accueil en 3d', () => {
  const foret = (nom: string) => programme('page "a" :', '>variable bois = [fiche avec x 0 et y 0 et z 0]', '>scene 3d "foret" de 800 par 500 avec description "Une forêt" :', `>>modeles "${nom}" selon bois avec feuillage`, '>>vent venant de 1, 0, 0 avec force 0,5', '>>lumiere du soleil venant de 0, 1, 0 avec ombres');

  it('le tampon des instances est lié juste avant chaque dessin, après la peinture du feuillage', () => {
    const js = String(produire(foret('sapin.glb')).get('src/humalis/jeux3d.js'));
    expect(js).toContain('lierPlie(gl, t, p)');
    const dessins = [...js.matchAll(/([^\n]+)\n\s*gl\.drawElementsInstanced\(gl\.TRIANGLES, t\.n, gl\.UNSIGNED_INT, 0, gpu\.nb\);/g)].map((m) => m[1]!.trim());
    expect(dessins.length).toBeGreaterThanOrEqual(2);
    for (const avant of dessins) expect(avant).toBe('lierVboInstances(gl, t, gpu.vbo);');
  });

  it.each(['etoiles', 'icone', 'avatar'])('un modèle « %s.glb » ne fait pas importer l’outil du même nom', (nom) => {
    const fichiers = produire(foret(`${nom}.glb`));
    const importes = /import \{([^}]*)\} from '[^']*outils\.js'/.exec(String(fichiers.get('src/couches/a.js')))?.[1]?.split(',').map((n) => n.trim()) ?? [];
    expect(importes).not.toContain(nom);
  });

  it('une vraie note en étoiles importe toujours son outil', () => {
    const fichiers = produire(programme('page "a" :', '>variable note = 3', '>etoiles note avec modifiable'));
    expect(String(fichiers.get('src/couches/a.js'))).toMatch(/import \{[^}]*\betoiles\b[^}]*\} from '[^']*outils\.js'/);
    expect(String(fichiers.get('src/humalis/outils.js'))).toMatch(/export \{[^}]*\betoiles\b/);
  });

  it('« humalis lancer » convertit un ciel panoramique, comme la compilation', () => {
    const entete = Buffer.from('#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y 4 +X 8\n');
    const hdr = new Uint8Array(Buffer.concat([entete, Buffer.alloc(8 * 4 * 4, Buffer.from([100, 160, 230, 129]))]));
    const r = compiler(programme('page "a" :', '>scene 3d "ciel" de 800 par 500 avec description "Un ciel" :', '>>ciel avec image "aube.hdr"', '>>cube a 0, 0, 0 de 1 par 1 par 1'));
    const lu = preparationJeux3d(() => {}).charger(r.application!, (c) => (c === 'aube.hdr' ? hdr : undefined));
    expect(lu.erreurs).toEqual([]);
    expect(lu.medias.get('aube.hdr')?.genre).toBe('ciel');
    const manque = preparationJeux3d(() => {}).charger(r.application!, () => undefined);
    expect(manque.erreurs).toHaveLength(1);
  });
});
