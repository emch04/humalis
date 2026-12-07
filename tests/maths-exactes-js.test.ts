import { describe, it, expect } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProgramme } from '../src/cibles/programme/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { generalisteTs } from '../src/cibles/web/generaliste.js';
import { genererProjetGodot } from '../src/cibles/godot/projet.js';
import { axesVue } from '../src/cibles/godot/jeux3d.js';
import { octetsAEcrire } from '../src/cibles/binaire.js';
import * as M from '../src/cibles/commun/maths-exactes.js';
import { bits, corpus, corpusPuissance, piresCas, type Cas } from './aide-maths-corpus.js';
import { jouerDansGodot, jouerSurLeMoteur, formesAttendues, importerProjet, type Scenario } from './aide-godot-jeux.js';
import { imageAttendue, jouerDansGodot3d, jouerSurLeMoteur3d, relu, type Scenario3d } from './aide-godot-jeux3d.js';
import { programme } from './analyse/aide.js';

// Étape 1 — Fonctions mathématiques arrondies exactement sur les cibles JavaScript :
// Node (--cible programme), Web (--cible web), Statique (--cible web --statique),
// Serveur (--cible serveur), et moteurs des jeux web (2D et 3D) comparés image par image à Godot.

const godotBin = process.env.HUMALIS_GODOT;
const avecGodot = Boolean(godotBin && existsSync(godotBin));

const ecrireMap = (dossier: string, fichiers: Map<string, string | Uint8Array>) => {
  for (const [chemin, contenu] of fichiers) {
    const cible = join(dossier, chemin);
    mkdirSync(dirname(cible), { recursive: true });
    writeFileSync(cible, typeof contenu === 'string' ? contenu : octetsAEcrire(contenu));
  }
};

const HEX_BUF = new ArrayBuffer(8);
const HEX_F64 = new Float64Array(HEX_BUF);
const HEX_U64 = new BigUint64Array(HEX_BUF);
const versDouble = (h: string): number => {
  HEX_U64[0] = BigInt('0x' + h);
  return HEX_F64[0]!;
};

const REF_10: Record<string, (x: number, y: number) => number> = {
  sin: (x) => M.sinus(x),
  cos: (x) => M.cosinus(x),
  tan: (x) => M.tangente(x),
  asin: (x) => M.arcSinus(x),
  acos: (x) => M.arcCosinus(x),
  atan: (x) => M.arcTangente(x),
  atan2: (y, x) => M.arcTangente2(y, x),
  exp: (x) => M.exponentielle(x),
  log: (x) => M.logarithme(x),
  pow: (x, y) => M.puissance(x, y),
};

describe('Étape 1 — fonctions mathématiques exactes sur Node, Web, Statique et Serveur', () => {
  it('cible programme (Node) : les 6 phrases du langage rendent les mêmes bits et le même texte que la référence (dont 205^7, 3^34 et les pires cas)', () => {
    // Cas où V8/libm système diverge de l'arrondi exact : 205^7, 3^34, 5^23, puissances rationnelles, grands angles.
    const source = programme(
      'programme :',
      '>afficher "P1={puissance de 205 par 7}"',
      '>afficher "P2={puissance de 3 par 34}"',
      '>afficher "P3={puissance de 5 par 23}"',
      '>afficher "P4={en json de (puissance de 205 par 7)}"',
      '>afficher "P5={en json de (puissance de 3 par 34)}"',
      '>afficher "S1={en json de (sinus de 100000000000000000000)}"',
      '>afficher "C1={en json de (cosinus de 100000000000000000000)}"',
      '>afficher "T1={en json de (tangente de 1,5707963267948966)}"',
      '>afficher "E1={en json de (exponentielle de 0,7)}"',
      '>afficher "L1={en json de (logarithme de 3)}"',
    );
    const res = compiler(source);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProgramme(res.application!, { nom: 'maths', source: 'maths.humalis' });
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-maths-node-'));
    try {
      ecrireMap(dossier, fichiers);
      const sortie = execFileSync(process.execPath, [join(dossier, 'programme.mjs')], { encoding: 'utf8', timeout: 30_000 }).trim();
      const map = Object.fromEntries(sortie.split('\n').map((l) => {
        const i = l.indexOf('=');
        return [l.slice(0, i), l.slice(i + 1)];
      }));
      expect(map.P4).toBe(String(M.puissance(205, 7)));
      expect(map.P5).toBe(String(M.puissance(3, 34)));
      expect(map.S1).toBe(String(M.sinus(1e20)));
      expect(map.C1).toBe(String(M.cosinus(1e20)));
      expect(map.T1).toBe(String(M.tangente(1.5707963267948966)));
      expect(map.E1).toBe(String(M.exponentielle(0.7)));
      expect(map.L1).toBe(String(M.logarithme(3)));
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });

  it('cible web (humalis/outils.js) : les 10 fonctions exactes rendent bit pour bit la référence sur les pires cas CORE-MATH et les tirages', () => {
    const res = compiler(programme(
      'page "accueil" :',
      '>titre "Maths"',
      '>calcul s = sinus de 1',
      '>texte "{s}"',
    ));
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProjetMoteur(res.application!, { nom: 'maths-web', source: 'maths.humalis' });
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-maths-web-'));
    try {
      ecrireMap(dossier, fichiers);
      // Prépare les cas : tous les pires cas CORE-MATH (15 000) + corpus délicat + corpus puissance + 2 000 tirages par fonction.
      const pc = piresCas();
      const xs = corpus(2_000, 2026);
      const ys = corpus(2_000, 12);
      const cas: [string, string, string][] = [];
      for (const c of pc) cas.push([c.f, bits(c.x), bits(c.y)]);
      for (const f of ['sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'exp', 'log'] as const) {
        for (const x of xs) cas.push([f, bits(x), '0000000000000000']);
      }
      for (let i = 0; i < xs.length; i++) cas.push(['atan2', bits(xs[i]!), bits(ys[i]!)]);
      for (const c of corpusPuissance(2_000, 99)) cas.push(['pow', bits(c.x), bits(c.y)]);

      writeFileSync(join(dossier, 'cas.json'), JSON.stringify(cas));
      writeFileSync(join(dossier, 'verif.mjs'), `
import { readFileSync } from 'node:fs';
import {
  sinusExactHumalis, cosinusExactHumalis, tangenteExactHumalis,
  arcSinusExactHumalis, arcCosinusExactHumalis, arcTangenteExactHumalis, atan2ExactHumalis,
  exponentielleExacteHumalis, logarithmeExactHumalis, puissanceExacteHumalis,
} from './src/humalis/outils.js';
const F = {
  sin: sinusExactHumalis, cos: cosinusExactHumalis, tan: tangenteExactHumalis,
  asin: arcSinusExactHumalis, acos: arcCosinusExactHumalis, atan: arcTangenteExactHumalis, atan2: atan2ExactHumalis,
  exp: exponentielleExacteHumalis, log: logarithmeExactHumalis, pow: puissanceExacteHumalis,
};
const buf = new ArrayBuffer(8);
const f64 = new Float64Array(buf);
const u64 = new BigUint64Array(buf);
const lire = (h) => { u64[0] = BigInt('0x' + h); return f64[0]; };
const ecrire = (v) => { f64[0] = v; return u64[0].toString(16).padStart(16, '0'); };
const cas = JSON.parse(readFileSync('./cas.json', 'utf8'));
const sorties = new Array(cas.length);
for (let i = 0; i < cas.length; i++) {
  const [f, hx, hy] = cas[i];
  const r = f === 'atan2' || f === 'pow' ? F[f](lire(hx), lire(hy)) : F[f](lire(hx));
  sorties[i] = Number.isNaN(r) ? 'NaN' : ecrire(r);
}
process.stdout.write(JSON.stringify(sorties));
`);
      const brut = execFileSync(process.execPath, [join(dossier, 'verif.mjs')], { cwd: dossier, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 120_000 });
      const obtenus = JSON.parse(brut) as string[];
      expect(obtenus.length).toBe(cas.length);
      const ecarts: string[] = [];
      for (let i = 0; i < cas.length; i++) {
        const [f, hx, hy] = cas[i]!;
        const ref = REF_10[f]!(versDouble(hx), versDouble(hy));
        const attendu = Number.isNaN(ref) ? 'NaN' : bits(ref);
        if (obtenus[i] !== attendu && ecarts.length < 10) {
          ecarts.push(`${f}(${hx}, ${hy}) : obtenu ${obtenus[i]}, attendu ${attendu}`);
        }
      }
      expect(ecarts).toEqual([]);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 180_000);

  it('cible statique : le script produit emploie les fonctions mathématiques exactes', () => {
    const res = compiler(programme(
      'page "accueil" :',
      '>titre "Maths"',
      '>calcul p = puissance de 3 par 34',
      '>texte "{en json de p}"',
    ));
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProjetStatique(res.application!, { nom: 'maths-stat', source: 'maths.humalis' });
    const html = fichiers.get('index.html')!;
    expect(html).toContain(String(M.puissance(3, 34)));
  });

  it('cible serveur (TypeScript strict) : src/humalis/logique.ts compile en TS strict et calcule exactement 205^7 et 3^34', () => {
    const res = compiler(programme(
      'serveur "calc" :',
      '>donnee mesure :',
      '>>valeur : nombre',
      '>route "mesures" :',
      '>>tout le monde peut lire mesure',
      '>>tout le monde peut creer mesure',
      '>toutes les heures :',
      '>>calcul p = sans espaces de " a "',
      '>>noter p',
    ));
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProjetServeur(res.application!.serveurs[0]!, { nom: 'calc', source: 'calc.humalis' });
    const cleValeurs = [...fichiers.keys()].find((k) => fichiers.get(k)!.includes('puissanceExacteHumalis'))!;
    expect(cleValeurs, `clés: ${[...fichiers.keys()].join(', ')}`).toBeTruthy();
    const valeursTs = fichiers.get(cleValeurs)!;
    expect(valeursTs).toContain('puissanceExacteHumalis');
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-maths-srv-'));
    try {
      writeFileSync(join(dossier, 'logique.ts'), generalisteTs());
      writeFileSync(join(dossier, 'package.json'), '{"type":"module"}');
      writeFileSync(join(dossier, 'essai.ts'), `import { puissanceHumalis, sinusHumalis, cosinusHumalis, tangenteHumalis, exponentielleHumalis, logarithmeHumalis } from './logique.js';
console.log(JSON.stringify([
  puissanceHumalis(205, 7),
  puissanceHumalis(3, 34),
  sinusHumalis(1e20),
  cosinusHumalis(1e20),
  tangenteHumalis(1.5707963267948966),
  exponentielleHumalis(0.7),
  logarithmeHumalis(3),
]));
`);
      writeFileSync(join(dossier, 'tsconfig.json'), JSON.stringify({
        compilerOptions: { target: 'ES2022', module: 'NodeNext', moduleResolution: 'NodeNext', strict: true, outDir: 'dist', skipLibCheck: true },
        include: ['logique.ts', 'essai.ts'],
      }));
      const tscBin = join(process.cwd(), 'node_modules', '.bin', 'tsc');
      const comp = spawnSync(tscBin, ['-p', 'tsconfig.json'], { cwd: dossier, encoding: 'utf8', timeout: 60_000 });
      expect(comp.status, comp.stdout + comp.stderr).toBe(0);
      const out = execFileSync(process.execPath, [join(dossier, 'dist', 'essai.js')], { encoding: 'utf8', timeout: 30_000 }).trim();
      expect(JSON.parse(out)).toEqual([
        M.puissance(205, 7),
        M.puissance(3, 34),
        M.sinus(1e20),
        M.cosinus(1e20),
        M.tangente(1.5707963267948966),
        M.exponentielle(0.7),
        M.logarithme(3),
      ]);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 120_000);
});

describe('Étape 1 — parité image par image entre le moteur web et Godot (2D et 3D)', () => {
  it.skipIf(!avecGodot)('jeu 2D (balle qui oscille avec sinus, cosinus, tangente et puissance) : mêmes positions bit pour bit sur le web et dans Godot', () => {
    const source = `page "oscillation" :
    variable t = 0
    variable x = 320
    variable y = 180
    variable r = 12
    titre "Oscillation"
    scene "plateau" de 640 par 360 avec description "Balle oscillante" :
        cercle a x, y de rayon r avec couleur "#e63946"
        rectangle a 320 + 80 * (cosinus de (t * 2,3)), 180 + 60 * (sinus de (t * 1,7)) de 20 par 20 avec couleur "#2a9d8f" et rotation t * 37 degres
    a chaque image :
        changer t par t + 0,13
        changer x par 320 + 120 * (sinus de (t * 1,37)) + 10 * (cosinus de (t * 5,1))
        changer y par 180 + 90 * (cosinus de (t * 0,91)) + 3 * (tangente de (0,3 * (sinus de t)))
        changer r par 10 + (puissance de (1 + 0,2 * (sinus de t)) par 3,7)
`;
    const res = compiler(source);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const app = res.application!;
    const web = genererProjetMoteur(app, { nom: 'osc', source: 'osc.humalis' });
    const gd = genererProjetGodot(app, { nom: 'osc', source: 'osc.humalis' });
    expect(gd.diagnostics).toEqual([]);
    const scenario: Scenario & { largeur: number; hauteur: number } = { images: 45, entrees: [], largeur: 640, hauteur: 360 };
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-parite-2d-'));
    try {
      const sortieWeb = jouerSurLeMoteur(web, join(dossier, 'web'), 'src/couches/oscillation.js', scenario);
      expect(importerProjet(godotBin!, gd.fichiers, join(dossier, 'godot'))).toBe(0);
      const sortieGodot = jouerDansGodot(godotBin!, join(dossier, 'godot'), scenario);
      expect(sortieGodot.length).toBe(sortieWeb.length);
      for (let i = 0; i < sortieWeb.length; i++) {
        // Comparaison exacte en nombres 64 bits (chaque coordonnée et rayon de chaque forme dessinée).
        expect(sortieGodot[i]!.formes, `image ${i}`).toEqual(formesAttendues(sortieWeb[i]!));
      }
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 120_000);

  it.skipIf(!avecGodot)('jeu 3D (caméra qui tourne et cube oscillant) : mêmes matrices caméra et formes image par image sur le web et dans Godot', () => {
    const source = `page "orbite3d" :
    variable t = 0
    variable angle = 0
    titre "Orbite 3D"
    scene 3d "orbite" de 640 par 360 avec description "Caméra tournante et cube oscillant" et fond "#101820" :
        camera a 6 * (cosinus de t), 2,5 + 0,5 * (sinus de (t * 2)), 6 * (sinus de t) regardant 0, 0,5, 0 avec champ de vision 50 degres
        cube a (sinus de (t * 1,7)), 0,5 + 0,3 * (cosinus de (t * 2,3)), (cosinus de (t * 1,1)) de 1 par 1 par 1 avec couleur "#e63946" et rotation angle, angle * 1,5, angle * 0,7 degres
        lumiere du soleil venant de -1, -2, -0,5 avec intensite 2 et ombres sur 20 metres
        lumiere ambiante 0,3
    a chaque image :
        changer t par t + 0,11
        changer angle par angle + 7,3
        tourner la camera de axe horizontal de la souris
`;
    const res = compiler(source);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const app = res.application!;
    const web = genererProjetMoteur(app, { nom: 'orbite3d', source: 'orbite3d.humalis' });
    const gd = genererProjetGodot(app, { nom: 'orbite3d', source: 'orbite3d.humalis' });
    expect(gd.diagnostics).toEqual([]);
    const scenario: Scenario3d & { largeur: number; hauteur: number } = {
      images: 30,
      largeur: 640,
      hauteur: 360,
      entrees: [
        { image: 5, genre: 'souris', dx: 40, dy: 0 },
        { image: 12, genre: 'souris', dx: -25, dy: 10 },
        { image: 20, genre: 'souris', dx: 60, dy: -15 },
      ],
    };
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-parite-3d-'));
    try {
      const sortieWeb = jouerSurLeMoteur3d(web, join(dossier, 'web'), 'src/couches/orbite3d.js', scenario);
      expect(importerProjet(godotBin!, gd.fichiers, join(dossier, 'godot'))).toBe(0);
      const sortieGodot = jouerDansGodot3d(godotBin!, join(dossier, 'godot'), scenario);
      expect(sortieGodot.length).toBe(sortieWeb.length);
      for (let i = 0; i < sortieWeb.length; i++) {
        expect(relu(sortieGodot[i]), `image ${i}`).toEqual(relu(imageAttendue(sortieWeb[i], axesVue)));
      }
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 120_000);
});
