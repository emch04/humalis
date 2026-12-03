// Le rendu réaliste, palier R2 : l'image de cinéma (phrases 63 à 66, validées le 2 déc.).
// - 63 : « rendu realiste », une ligne par scène 3d : haute dynamique, rendu filmique (AgX), exposition automatique,
//   halo, ombre de contact, lissage temporel, adaptés à l'appareil (téléphone : effets à demi-résolution ; résolution
//   du rendu qui baisse un peu avant que l'image ne saccade).
// - 64 : « rendu realiste avec exposition 1,2 et halo 0,6 », « … sans halo et sans ombre de contact ».
// - 65 : « mise au point sur voiture avec flou 0,4 », « mise au point a 12 metres ».
// - 66 : « etalonnage "soir-dore.cube" », « etalonnage "soir-dore.cube" a 60 % » (converti en .hlut à la compilation).
// Une scène sans « rendu realiste » garde exactement son rendu et son coût : le code produit ne change pas.
import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { programme } from './analyse/aide.js';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import * as nuanceurs from '../src/cibles/commun/nuanceurs.js';
import * as realiste from '../src/cibles/commun/rendu-realiste.js';
import { REALISTE_JS_SOURCE, realisteJs } from '../src/cibles/commun/rendu-realiste-web.js';
import { MSL_HD, MSL_MATIERE_HD, MSL_REALISTE } from '../src/cibles/apple/rendu-realiste.js';
import { HLSL_HD, HLSL_MATIERE_HD, HLSL_REALISTE, POINTS_ENTREE_HLSL_REALISTE } from '../src/cibles/windows/rendu-realiste.js';
import { MSL, MSL_MATIERE } from '../src/cibles/apple/jeux3d.js';
import { HLSL, HLSL_MATIERE } from '../src/cibles/windows/jeux3d.js';
import { convertirEtalonnage, lireCube, chargerEtalonnages3d } from '../src/ri/etalonnages.js';
import type { FormeRI, SceneRI } from '../src/ri/jeux.js';

type Fichiers = Map<string, string | Uint8Array>;

const scene = (lignes: string[], avant: string[] = []) =>
  programme(
    'page "vallee" :',
    ...avant.map((l) => `>${l}`),
    '>titre "Vallée"',
    '>variable voiture = fiche avec x 0 et y 0 et z 0 et largeur 2 et hauteur 1 et profondeur 4',
    '>scene 3d "vallee" de 960 par 540 avec description "Une vallée au coucher du soleil" :',
    '>>camera a 0, 2, 8 regardant 0, 1, 0',
    '>>lumiere du soleil venant de -0,4, -1, -0,3 avec intensite 3',
    '>>cube a voiture.x, voiture.y, voiture.z de 2 par 1 par 4',
    ...lignes.map((l) => `>>${l}`),
  );

const erreursDe = (src: string) =>
  compiler(src)
    .diagnostics.filter((d) => d.gravite === 'erreur')
    .map((d) => d.message);

const sceneRI = (src: string): SceneRI => {
  const res = compiler(src);
  expect(res.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return res.application!.ecrans[0]!.vue.find((n): n is SceneRI => n.type === 'scene')!;
};

const formes = (s: SceneRI, genre: string) => s.corps.filter((n): n is FormeRI => n.type === 'forme' && n.genre === genre);

const texte = (f: Fichiers) => [...f.entries()].filter((e): e is [string, string] => typeof e[1] === 'string').map(([c, t]) => `// ${c}\n${t}`).join('\n');

const projets = (src: string, medias = new Map()) => {
  const app = compiler(src).application!;
  const o = { nom: 'vallee', source: 'vallee.humalis', medias };
  return {
    web: genererProjetMoteur(app, o),
    apple: genererProjetApple(app, o).fichiers,
    android: genererProjetAndroid(app, o).fichiers,
    windows: genererProjetWindows(app, o).fichiers,
  };
};

describe('R2 — 1. Les phrases 63 à 66', () => {
  it('63 : « rendu realiste » seul allume tout, sans réglage', () => {
    const s = sceneRI(scene(['rendu realiste']));
    expect(s.realiste).toEqual({});
  });

  it('64 : l’exposition fixe et la force du halo', () => {
    expect(sceneRI(scene(['rendu realiste avec exposition 1,2 et halo 0,6'])).realiste).toEqual({ exposition: 1.2, halo: 0.6 });
  });

  it('64 : « sans halo » et « sans ombre de contact »', () => {
    expect(sceneRI(scene(['rendu realiste sans halo et sans ombre de contact'])).realiste).toEqual({ sansHalo: true, sansContact: true });
    expect(sceneRI(scene(['rendu realiste avec exposition 1,2 et sans halo'])).realiste).toEqual({ exposition: 1.2, sansHalo: true });
    expect(sceneRI(scene(['rendu realiste sans ombre de contact'])).realiste).toEqual({ sansContact: true });
  });

  it('les accents sont acceptés (« réaliste », « étalonnage », « à 12 mètres »)', () => {
    const s = sceneRI(scene(['rendu réaliste', 'mise au point à 12 mètres', 'étalonnage "soir-dore.cube" à 60 %']));
    expect(s.realiste).toEqual({ etalonnage: { fichier: 'soir-dore.cube', force: 0.6 } });
    expect(formes(s, 'miseAuPoint')).toHaveLength(1);
  });

  it('65 : la mise au point suit une fiche (réévaluée à chaque image), avec son flou', () => {
    const s = sceneRI(scene(['rendu realiste', 'mise au point sur voiture avec flou 0,4']));
    const [m] = formes(s, 'miseAuPoint');
    expect(m).toBeDefined();
    expect(m!.suivi).toBeDefined();
    expect(m!.flou).toEqual({ type: 'nombre', valeur: 0.4 });
    expect(m!.distance).toBeUndefined();
  });

  it('65 : la mise au point à une distance fixe (flou 0,5 par défaut, « avec flou » permis aussi)', () => {
    const [m] = formes(sceneRI(scene(['rendu realiste', 'mise au point a 12 metres'])), 'miseAuPoint');
    expect(m!.distance).toEqual({ type: 'nombre', valeur: 12 });
    expect(m!.suivi).toBeUndefined();
    expect(m!.flou).toBeUndefined();
    const [m2] = formes(sceneRI(scene(['rendu realiste', 'mise au point a 12 metres avec flou 0,8'])), 'miseAuPoint');
    expect(m2!.flou).toEqual({ type: 'nombre', valeur: 0.8 });
  });

  it('66 : l’étalonnage et sa force (100 % sans « a N % »)', () => {
    expect(sceneRI(scene(['rendu realiste', 'etalonnage "soir-dore.cube"'])).realiste).toEqual({ etalonnage: { fichier: 'soir-dore.cube', force: 1 } });
    expect(sceneRI(scene(['rendu realiste avec halo 0,3', 'etalonnage "soir-dore.cube" a 60 %'])).realiste).toEqual({ halo: 0.3, etalonnage: { fichier: 'soir-dore.cube', force: 0.6 } });
  });

  it('la ligne « rendu realiste » n’est pas une forme : elle ne reste pas dans le corps de la scène', () => {
    const s = sceneRI(scene(['rendu realiste', 'etalonnage "soir-dore.cube"']));
    expect(JSON.stringify(s.corps)).not.toMatch(/RenduRealiste|Etalonnage/);
  });

  it('une scène sans la ligne n’a pas de réglage réaliste', () => {
    expect(sceneRI(scene([])).realiste).toBeUndefined();
  });

  const refus: [string, string[], RegExp][] = [
    ['deux lignes « rendu realiste »', ['rendu realiste', 'rendu realiste sans halo'], /une seule ligne « rendu realiste »/],
    ['un réglage inconnu', ['rendu realiste avec contraste 2'], /« contraste » ne se règle pas sur le rendu réaliste/],
    ['une exposition nulle', ['rendu realiste avec exposition 0'], /l’exposition est plus grande que 0/],
    ['un halo plus grand que 1', ['rendu realiste avec halo 1,5'], /le halo va de 0 à 1/],
    ['un halo réglé et retiré', ['rendu realiste avec halo 0,5 et sans halo'], /halo est à la fois réglé et retiré/],
    ['un « sans » inconnu', ['rendu realiste sans lissage'], /on retire « halo » ou « ombre de contact »/],
    ['une mise au point sans rendu réaliste', ['mise au point a 12 metres'], /« mise au point » demande « rendu realiste »/],
    ['un étalonnage sans rendu réaliste', ['etalonnage "soir-dore.cube"'], /« etalonnage » demande « rendu realiste »/],
    ['deux mises au point', ['rendu realiste', 'mise au point a 12 metres', 'mise au point a 3 metres'], /une seule « mise au point »/],
    ['deux étalonnages', ['rendu realiste', 'etalonnage "a.cube"', 'etalonnage "b.cube"'], /un seul « etalonnage »/],
    ['un flou plus grand que 1', ['rendu realiste', 'mise au point a 12 metres avec flou 2'], /le flou va de 0 à 1/],
    ['une distance nulle', ['rendu realiste', 'mise au point a 0 metres'], /la distance de la mise au point est plus grande que 0/],
    ['une fiche sans place', ['rendu realiste', 'mise au point sur "loin"'], /suit une fiche 3d, qui a x, y et z/],
    ['un étalonnage qui n’est pas un .cube', ['rendu realiste', 'etalonnage "soir.png"'], /« soir\.png » n’est pas une table d’étalonnage \.cube/],
    ['une force plus grande que 100 %', ['rendu realiste', 'etalonnage "soir-dore.cube" a 150 %'], /la force de l’étalonnage va de 0 à 100 %/],
  ];
  it.each(refus)('refuse %s', (_, lignes, attendu) => {
    expect(erreursDe(scene(lignes)).join('\n')).toMatch(attendu);
  });

  it('refuse « rendu realiste » dans une scène 2d, et les réglages mal écrits avec un exemple', () => {
    const deuxD = programme('page "p" :', '>scene "jeu" de 400 par 300 avec description "Un jeu" :', '>>rendu realiste', '>>rectangle a 0, 0 de 10 par 10');
    expect(erreursDe(deuxD).join('\n')).toMatch(/« rendu realiste » ne va que dans une scène 3d/);
    expect(erreursDe(scene(['rendu realiste avec exposition'])).join('\n')).toMatch(/rendu realiste avec exposition 1,2 et halo 0,6/);
    expect(erreursDe(scene(['rendu realiste', 'mise au point'])).join('\n')).toMatch(/mise au point sur voiture avec flou 0,4/);
    expect(erreursDe(scene(['rendu realiste', 'etalonnage soir'])).join('\n')).toMatch(/etalonnage "soir-dore\.cube" a 60 %/);
  });
});

/** Une table .cube écrite ici : la fonction donne la couleur de sortie pour chaque entrée (r, g, b de 0 à 1). */
function cube(n: number, f: (r: number, g: number, b: number) => [number, number, number], entete = ''): string {
  const lignes = [`TITLE "essai"`, `# une table d'essai`, `LUT_3D_SIZE ${n}`, entete];
  for (let b = 0; b < n; b++) for (let g = 0; g < n; g++) for (let r = 0; r < n; r++) lignes.push(f(r / (n - 1), g / (n - 1), b / (n - 1)).map((v) => v.toFixed(6)).join(' '));
  return lignes.join('\n') + '\n';
}

describe('R2 — 2. Les tables .cube converties en .hlut', () => {
  it('lit la taille, le domaine et les valeurs (rouge le plus rapide)', () => {
    const t = lireCube(cube(3, (r, g, b) => [r, g * 0.5, 1 - b]));
    expect(t.taille).toBe(3);
    expect(t.valeurs.length).toBe(27 * 3);
    // Le texel (r = 1, g = 0, b = 0) est le deuxième de la table (index 2 : r va le plus vite).
    expect(Array.from(t.valeurs.subarray(2 * 3, 2 * 3 + 3))).toEqual([1, 0, 1]);
  });

  it('DOMAIN_MIN et DOMAIN_MAX décrivent les couleurs d’entrée : un domaine autre que 0..1 est refusé, jamais appliqué aux sorties', () => {
    // Relecture du 3 déc. : le domaine était appliqué aux couleurs de sortie de la table (contraire à la norme .cube), ce
    // qui faussait une table Log ou HDR. L'étalonnage s'applique après le rendu filmique, sur des couleurs de 0 à 1.
    expect(() => lireCube(cube(2, (r, g, b) => [r, g, b], 'DOMAIN_MIN 0 0 0\nDOMAIN_MAX 2 2 2'))).toThrow(/couleurs d’entrée entre 0 et 2.*affichage/s);
    expect(() => lireCube(cube(2, (r, g, b) => [r, g, b], 'LUT_3D_INPUT_RANGE -0.1 1.5'))).toThrow(/couleurs d’entrée/);
    // Un domaine écrit 0..1 est accepté, et les sorties sont gardées telles quelles.
    const t = lireCube(cube(2, (r, g, b) => [r * 0.5, g * 0.5, b * 0.5], 'DOMAIN_MIN 0 0 0\nDOMAIN_MAX 1 1 1'));
    expect(Math.max(...t.valeurs)).toBeCloseTo(0.5, 6);
  });

  it('le .hlut : « HLUT », version 1, la taille, puis N³ texels RGBA8', () => {
    const octets = convertirEtalonnage(cube(2, (r, g, b) => [r, g, b]), 'neutre.cube');
    expect(String.fromCharCode(...octets.subarray(0, 4))).toBe('HLUT');
    const vue = new DataView(octets.buffer, octets.byteOffset, octets.byteLength);
    expect(vue.getUint32(4, true)).toBe(1);
    expect(vue.getUint32(8, true)).toBe(2);
    expect(octets.byteLength).toBe(12 + 8 * 4);
    // Table neutre : chaque texel rend sa propre place.
    expect(Array.from(octets.subarray(12, 12 + 8))).toEqual([0, 0, 0, 255, 255, 0, 0, 255]);
    expect(Array.from(octets.subarray(12 + 7 * 4, 12 + 8 * 4))).toEqual([255, 255, 255, 255]);
  });

  it('refuse une table 1D, une taille hors de 2 à 65, des lignes manquantes ou illisibles', () => {
    expect(() => lireCube('LUT_1D_SIZE 16\n0 0 0\n')).toThrow(/table 1D/);
    expect(() => lireCube('LUT_3D_SIZE 1\n0 0 0\n')).toThrow(/de 2 à 65/);
    expect(() => lireCube('LUT_3D_SIZE 2\n0 0 0\n1 1 1\n')).toThrow(/8 lignes de couleur.*2/);
    expect(() => lireCube('LUT_3D_SIZE 2\n' + '0 0 x\n'.repeat(8))).toThrow(/ne se lit pas/);
    expect(() => lireCube('0 0 0\n')).toThrow(/LUT_3D_SIZE/);
  });

  it('les étalonnages du programme sont lus et convertis, introuvable refusé clairement', () => {
    const src = scene(['rendu realiste', 'etalonnage "soir-dore.cube" a 60 %']);
    const app = compiler(src).application!;
    const ok = chargerEtalonnages3d(app, (c) => (c === 'soir-dore.cube' ? new TextEncoder().encode(cube(2, (r, g, b) => [r, g, b])) : undefined));
    expect(ok.erreurs).toEqual([]);
    expect(ok.medias.get('soir-dore.cube')?.genre).toBe('etalonnage');
    const absent = chargerEtalonnages3d(app, () => undefined);
    expect(absent.erreurs[0]?.message).toMatch(/« soir-dore\.cube » est introuvable/);
  });
});

describe('R2 — 3. Les nuanceurs en haute dynamique', () => {
  it('les variantes GLSL ne compressent plus la lumière : le brouillard reste, sans finirAtmosphereHumalis ni gamma', () => {
    for (const [nom, s] of Object.entries({ GLSL_PIXELS_HD: realiste.GLSL_PIXELS_HD, GLSL_PIXELS_R1_HD: realiste.GLSL_PIXELS_R1_HD })) {
      expect(s, nom).not.toMatch(/finirAtmosphereHumalis\(c,/);
      expect(s, nom).toMatch(/brouillardHumalis\(c, distCam/);
    }
    expect(realiste.GLSL_CIEL_PIXELS_HD).not.toMatch(/\(finirHumalis\(/);
    expect(realiste.GLSL_CIEL_PIXELS_HD).toMatch(/lineaireHumalis\(/);
    // La recopie des vues de dessus finit l'image comme avant (Reinhard puis gamma).
    expect(realiste.GLSL_COPIE_PIXELS_HD).toMatch(/finirHumalis\(texture\(uImage, vUv\)\.rgb\)/);
  });

  it('les variantes Metal et HLSL de même (programmes d’avant et « matière »)', () => {
    for (const [nom, s] of Object.entries({ MSL_HD, MSL_MATIERE_HD, HLSL_HD, HLSL_MATIERE_HD })) {
      expect(s, nom).not.toMatch(/finirAtmosphereHumalis\(c,/);
      expect(s, nom).toMatch(/brouillardHumalis\(c, distCam/);
    }
    expect(MSL_HD).toMatch(/lineaireHumalis\(/);
    expect(HLSL_HD).toMatch(/lineaireHumalis\(/);
  });

  it('les programmes d’avant ne changent pas d’un caractère', () => {
    expect(nuanceurs.GLSL_PIXELS).toMatch(/finirAtmosphereHumalis\(c, distCam/);
    expect(nuanceurs.GLSL_CIEL_PIXELS).toMatch(/\(finirHumalis\(/);
    expect(MSL).toMatch(/finirAtmosphereHumalis\(c, distCam/);
    expect(MSL_MATIERE).toMatch(/finirAtmosphereHumalis\(c, distCam/);
    expect(HLSL).toMatch(/finirAtmosphereHumalis\(c, distCam/);
    expect(HLSL_MATIERE).toMatch(/finirAtmosphereHumalis\(c, distCam/);
    for (const s of [nuanceurs.GLSL_PIXELS, MSL, HLSL]) expect(s).not.toMatch(/lineaireHumalis|agxHumalis/);
  });

  it('la reprojection du lissage rejette un point qui était derrière la caméra (w ≤ 0) au lieu de le replier dans l’écran', () => {
    // Relecture du 3 déc. : avant.xy / |w| × signe(w) renvoyait, pour w < 0, un point miroir parfois dans l'écran, et le
    // centre pour w = 0. Un point hors écran est rejeté par la passe (mélange = 1).
    const f = realiste.REALISTE.slice(realiste.REALISTE.indexOf('fn reprojeterHumalis'));
    const corps = f.slice(0, f.indexOf('\n}\n') + 3);
    expect(corps).toMatch(/if \(avant\.w <= 0\.0001\) \{\s*return vec2f\(2\.0, 2\.0\);\s*\}/);
    expect(corps).toMatch(/return avant\.xy \/ avant\.w;/);
  });

  it('une variante haute dynamique d’un programme sans passage à remplacer lève une erreur tout de suite', () => {
    expect(() => realiste.versHauteDynamique('void main() {}', 'pixels')).toThrow(/passage introuvable/);
  });

  it('les passes d’image ont chacune leur programme dans les trois langues, avec les fonctions écrites une fois', () => {
    const passes = ['contact', 'lissage', 'luminance', 'reduction', 'exposition', 'miseAuPoint', 'haloDescente', 'haloRemontee', 'finition'] as const;
    for (const p of passes) {
      expect(realiste.GLSL_REALISTE[p], `GLSL ${p}`).toMatch(/^#version 300 es/);
      expect(MSL_REALISTE, `MSL ${p}`).toMatch(new RegExp(`fragment float4 ${p}Realiste\\(`));
      expect(POINTS_ENTREE_HLSL_REALISTE, `HLSL ${p}`).toContain(`${p}Realiste`);
      expect(HLSL_REALISTE, `HLSL ${p}`).toMatch(new RegExp(`float4 ${p}Realiste\\(`));
    }
    for (const f of ['agxHumalis', 'expositionCibleHumalis', 'contactHumalis', 'cercleConfusionHumalis', 'bornerHistoriqueHumalis']) {
      expect(realiste.GLSL_REALISTE.finition + realiste.GLSL_REALISTE.lissage + realiste.GLSL_REALISTE.contact + realiste.GLSL_REALISTE.exposition + realiste.GLSL_REALISTE.miseAuPoint, f).toContain(f);
      expect(MSL_REALISTE, f).toContain(f);
      expect(HLSL_REALISTE, f).toContain(f);
    }
  });

  // Les programmes compilés hors des cibles, quand glslc est là (GLSL ES 3.00, et HLSL par son frontal).
  const glslc = ['/opt/homebrew/bin/glslc', '/usr/local/bin/glslc'].find((c) => existsSync(c));
  it.skipIf(!glslc)('glslc accepte chaque programme GLSL et chaque point d’entrée HLSL', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-r2-'));
    try {
      const glsl: [string, string, string][] = [
        ...Object.entries(realiste.GLSL_REALISTE).map(([n, s]): [string, string, string] => [n, s, 'frag']),
        ['pleinEcran', realiste.GLSL_PLEIN_ECRAN, 'vert'],
        ['pixelsHd', realiste.GLSL_PIXELS_HD, 'frag'],
        ['pixelsR1Hd', realiste.GLSL_PIXELS_R1_HD, 'frag'],
        ['cielHd', realiste.GLSL_CIEL_PIXELS_HD, 'frag'],
        ['copieHd', realiste.GLSL_COPIE_PIXELS_HD, 'frag'],
      ];
      for (const [nom, source, etape] of glsl) {
        const f = join(dossier, `${nom}.${etape}`);
        // glslc ne connaît pas « #version 300 es » : la même source en 310 es (les mêmes règles pour ces programmes).
        writeFileSync(f, source.replace('#version 300 es', '#version 310 es'));
        execFileSync(glslc!, ['--target-env=opengl', '-fauto-map-locations', '-fauto-bind-uniforms', '-c', f, '-o', join(dossier, `${nom}.spv`)], { stdio: 'pipe' });
      }
      const h = join(dossier, 'realiste.hlsl');
      writeFileSync(h, HLSL_REALISTE);
      for (const point of [...POINTS_ENTREE_HLSL_REALISTE, 'pleinEcranRealiste']) {
        execFileSync(glslc!, ['-x', 'hlsl', `-fshader-stage=${point === 'pleinEcranRealiste' ? 'vert' : 'frag'}`, `-fentry-point=${point}`, '-c', h, '-o', join(dossier, `${point}.spv`)], { stdio: 'pipe' });
      }
      for (const [nom, source] of [['hd', HLSL_HD], ['matiereHd', HLSL_MATIERE_HD]] as const) {
        const f = join(dossier, `${nom}.hlsl`);
        writeFileSync(f, source);
        for (const point of nom === 'hd' ? ['pixelsHumalis', 'cielPixels', 'copiePixels'] : ['pixelsHumalis']) {
          execFileSync(glslc!, ['-x', 'hlsl', '-fshader-stage=frag', `-fentry-point=${point}`, '-c', f, '-o', join(dossier, `${nom}-${point}.spv`)], { stdio: 'pipe' });
        }
      }
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });
});

describe('R2 — 4. Sans « rendu realiste », le code produit ne change pas', () => {
  it('filtrerRealiste retire les points d’accroche, ou ne retire que les marques', () => {
    const source = ['a', '// @realiste:debut', 'b', '// @realiste:fin', 'c // @realiste', 'd'].join('\n');
    expect(realiste.filtrerRealiste(source, false)).toBe('a\nd');
    expect(realiste.filtrerRealiste(source, true)).toBe('a\nb\nc\nd');
  });

  it('aucune trace du rendu réaliste dans les projets d’une scène 3d sans la ligne (quatre cibles)', () => {
    const p = projets(scene([]));
    for (const [cible, f] of Object.entries(p)) {
      const code = texte(f as Fichiers);
      expect(code, cible).not.toMatch(/@realiste|[Rr]ealiste|hauteDynamique|HauteDynamique/);
      expect([...(f as Fichiers).keys()].some((c) => /realiste/i.test(c)), cible).toBe(false);
    }
  });

  it('emploieLeRenduRealiste ne voit que les scènes qui ont la ligne', () => {
    expect(realiste.emploieLeRenduRealiste(compiler(scene([])).application!)).toBe(false);
    expect(realiste.emploieLeRenduRealiste(compiler(scene(['rendu realiste'])).application!)).toBe(true);
  });
});

describe('R2 — 5. Les quatre cibles reçoivent la chaîne d’image', () => {
  let memo: ReturnType<typeof projets> | undefined;
  const p = () => (memo ??= projets(scene(['rendu realiste avec halo 0,6', 'mise au point sur voiture avec flou 0,4', 'etalonnage "soir-dore.cube" a 60 %', 'montrer les mesures de la scene'])));

  it('web : humalis/realiste.js, et la scène reçoit ses réglages', () => {
    const web = p().web;
    expect(web.get('src/humalis/realiste.js')).toBe(realisteJs(true));
    const page = texte(web);
    expect(page).toMatch(/realiste: \{[^}]*halo: 0\.6/);
    expect(page).toMatch(/etalonnage: ["']\/etalonnages\/soir-dore\.cube\.hlut["'], force: 0\.6/);
    expect(page).toMatch(/g: ["']map["']/);
    const js3d = web.get('src/humalis/jeux3d.js') as string;
    expect(js3d).toMatch(/import \{ chaineRealiste, hauteDynamiquePossible \} from '\.\/realiste\.js';/);
    expect(js3d).toContain(realiste.GLSL_PIXELS_HD.slice(0, 40).replace(/\n/g, '\\n'));
  });

  it('web : l’ordre des passes est celui du plan (scène, contact, lissage, exposition, mise au point, halo, finition)', () => {
    const ordre = ['passeContact', 'passeLissage', 'passeExposition', 'passeMiseAuPoint', 'passeHalo', 'passeFinition'];
    const debut = REALISTE_JS_SOURCE.indexOf('terminer(');
    const positions = ordre.map((n) => REALISTE_JS_SOURCE.indexOf(`${n}(`, debut));
    expect(positions.every((x) => x > 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
  });

  it('Apple : Realiste.swift avec la bibliothèque Metal des passes, et la scène reçoit ses réglages', () => {
    const f = p().apple;
    const swift = [...f.entries()].find(([c]) => c.endsWith('Realiste.swift'))?.[1] as string;
    expect(swift).toBeDefined();
    expect(swift).toMatch(/final class ChaineRealisteHumalis/);
    expect(swift).toMatch(/rgba16Float/);
    const tout = texte(f);
    expect(tout).toMatch(/realiste: ReglagesRealisteHumalis\(/);
    expect(tout).toMatch(/etalonnage: "soir-dore\.cube\.hlut"|etalonnage: [^,]*soir-dore\.cube\.hlut/);
  });

  it('Android : Realiste.kt (OpenGL ES 3.0, les mêmes programmes GLSL), et la scène reçoit ses réglages', () => {
    const f = p().android;
    const kt = [...f.entries()].find(([c]) => c.endsWith('Realiste.kt'))?.[1] as string;
    expect(kt).toBeDefined();
    expect(kt).toMatch(/class ChaineRealisteHumalis/);
    expect(kt).toMatch(/GL_RGBA16F/);
    expect(kt).toMatch(/EXT_color_buffer_half_float|EXT_color_buffer_float/);
    expect(texte(f)).toMatch(/realiste = ReglagesRealisteHumalis\(/);
  });

  it('Windows : Realiste.cs (Direct3D 11, HLSL 4_0), et la scène reçoit ses réglages', () => {
    const f = p().windows;
    const cs = [...f.entries()].find(([c]) => c.endsWith('Realiste.cs'))?.[1] as string;
    expect(cs).toBeDefined();
    expect(cs).toMatch(/sealed class ChaineRealisteHumalis/);
    expect(cs).toMatch(/R16G16B16A16_Float/);
    expect(texte(f)).toMatch(/realiste: new ReglagesRealisteHumalis\(/);
  });

  it('les fonctions des passes sont appelées avec le bon nombre d’arguments dans chaque langue', () => {
    const verifier = (code: string) => {
      const defs = new Map<string, number>();
      for (const m of code.matchAll(/\b(?:float[234]?|vec[234]|half[234]?|void|bool|int)\s+(\w+Humalis)\s*\(([^)]*)\)\s*\{/g)) defs.set(m[1]!, m[2]!.trim() === '' ? 0 : m[2]!.split(',').length);
      const fautes: string[] = [];
      for (const m of code.matchAll(/(?<![\w.])(\w+Humalis)\s*\(/g)) {
        const attendu = defs.get(m[1]!);
        if (attendu === undefined) continue;
        if (/(?:float[234]?|vec[234]|half[234]?|void|bool|int)\s+$/.test(code.slice(Math.max(0, m.index! - 10), m.index!))) continue;
        let profondeur = 0;
        let n = 1;
        let i = m.index! + m[0].length;
        let vide = true;
        for (; i < code.length; i++) {
          const c = code[i]!;
          if (c === '(') profondeur++;
          else if (c === ')') { if (profondeur === 0) break; profondeur--; }
          else if (c === ',' && profondeur === 0) n++;
          else if (!/\s/.test(c)) vide = false;
        }
        if ((vide ? 0 : n) !== attendu) fautes.push(`${m[1]} : ${vide ? 0 : n} au lieu de ${attendu}`);
      }
      return fautes;
    };
    expect(verifier(Object.values(realiste.GLSL_REALISTE).join('\n'))).toEqual([]);
    expect(verifier(MSL_REALISTE)).toEqual([]);
    expect(verifier(HLSL_REALISTE)).toEqual([]);
  });
});

describe('R2 — 6. La résolution du rendu, adaptée à l’appareil', () => {
  /** La fonction du web, exécutée telle qu'elle est écrite dans realiste.js. */
  const fabrique = () => {
    const corps = /class ResolutionAdaptative \{[\s\S]*?\n\}/.exec(REALISTE_JS_SOURCE);
    expect(corps).not.toBeNull();
    return new Function(`${corps![0]}; return ResolutionAdaptative;`)() as new () => { echelle: number; noter(dureeMs: number, maintenantMs: number): boolean };
  };

  it('à 60 images par seconde, la résolution reste pleine', () => {
    const R = fabrique();
    const r = new R();
    for (let i = 0; i < 600; i++) r.noter(16.7, i * 16.7);
    expect(r.echelle).toBe(1);
  });

  it('une image trop longue pendant une demi-seconde fait baisser d’un cran, jusqu’à 70 % au plus bas', () => {
    const R = fabrique();
    const r = new R();
    let t = 0;
    let changements = 0;
    for (let i = 0; i < 2000; i++) { t += 25; if (r.noter(25, t)) changements++; }
    expect(r.echelle).toBeCloseTo(0.7, 6);
    expect(changements).toBe(3);
  });

  it('la remontée attend 3 s à 60 images par seconde, puis deux fois plus après chaque échec', () => {
    const R = fabrique();
    const r = new R();
    let t = 0;
    for (let i = 0; i < 40; i++) { t += 25; r.noter(25, t); }
    expect(r.echelle).toBeLessThan(1);
    // La première remontée arrive après 3 s de tenue.
    let premiere = -1;
    let finLente = -1;
    for (let i = 0; i < 4000 && r.echelle < 1; i++) {
      t += 16.7;
      const avant = r.echelle;
      r.noter(16.7, t);
      if (r.echelle < avant) finLente = t;
      if (r.echelle > avant && premiere < 0) premiere = t;
    }
    expect(r.echelle).toBe(1);
    expect(premiere - Math.max(1000, finLente)).toBeGreaterThan(2900);
    // Un échec (l'image ralentit de nouveau moins de 5 s après) : la remontée suivante attend deux fois plus.
    for (let i = 0; i < 40; i++) { t += 25; r.noter(25, t); }
    expect(r.echelle).toBeLessThan(1);
    const debut = t;
    let suivante = -1;
    for (let i = 0; i < 4000 && suivante < 0; i++) {
      t += 16.7;
      const avant = r.echelle;
      r.noter(16.7, t);
      if (r.echelle > avant) suivante = t;
    }
    expect(suivante - debut).toBeGreaterThan(5500);
  });

  it('le décalage du lissage suit la suite de Halton (2, 3), centrée, 8 positions', () => {
    expect(realiste.DECALAGES_LISSAGE).toHaveLength(8);
    expect(realiste.DECALAGES_LISSAGE[0]![0]).toBe(0);
    expect(realiste.DECALAGES_LISSAGE[0]![1]).toBeCloseTo(-1 / 6, 12);
    for (const [x, y] of realiste.DECALAGES_LISSAGE) {
      expect(Math.abs(x)).toBeLessThan(0.5);
      expect(Math.abs(y)).toBeLessThan(0.5);
    }
  });

  it('chaque cible native décline la même règle (crans, seuils, attente qui double)', () => {
    const f = projets(scene(['rendu realiste']));
    const swift = texte(f.apple);
    const kt = texte(f.android);
    const cs = texte(f.windows);
    for (const [cible, code] of [['apple', swift], ['android', kt], ['windows', cs]] as const) {
      expect(code, cible).toMatch(/ResolutionAdaptative/);
      expect(code, cible).toMatch(/18\.4/);
      expect(code, cible).toMatch(/0\.7/);
      expect(code, cible).toMatch(/30000/);
    }
  });
});

describe('R2 — 7. Le coût de chaque effet dans les mesures', () => {
  it('la ligne du bandeau nomme chaque effet et la résolution', () => {
    expect(realiste.texteEffets({ echelle: 0.9, sceneMs: 4.12, contactMs: 0.6, lissageMs: 0.4, expositionMs: 0.08, haloMs: 0.7, miseAuPointMs: 0.5, finitionMs: 0.3 })).toBe(
      'Réaliste 90 % · scène 4,1 · contact 0,6 · lissage 0,4 · exposition 0,1 · halo 0,7 · mise au point 0,5 · finition 0,3 ms',
    );
    expect(realiste.texteEffets({ echelle: 1, sceneMs: 2, lissageMs: 0.4, finitionMs: 0.3 })).toBe('Réaliste 100 % · scène 2,0 · lissage 0,4 · finition 0,3 ms');
  });

  it('les mesures des effets n’existent qu’avec les mesures (points d’accroche // @mesures)', () => {
    expect(REALISTE_JS_SOURCE).toMatch(/\/\/ @mesures/);
    const sans = projets(scene(['rendu realiste']));
    expect(sans.web.get('src/humalis/realiste.js') as string).not.toMatch(/gl\.finish\(\)/);
    const avec = projets(scene(['rendu realiste', 'montrer les mesures de la scene']));
    expect(avec.web.get('src/humalis/realiste.js') as string).toMatch(/gl\.finish\(\)/);
    expect(texte(avec.apple)).toMatch(/gpuEndTime - [a-z]+\.gpuStartTime/);
    expect(texte(avec.android)).toMatch(/glFinish\(\)/);
    expect(texte(avec.windows)).toMatch(/Query\.Event|QueryType\.Event/);
    expect(texte(sans.apple)).not.toMatch(/gpuEndTime/);
  });
});
