// Le rendu réaliste, palier R3 : la lumière indirecte calculée à la compilation (phrase 67).
// - le sous-ensemble de WGSL des nuanceurs, exécuté en JavaScript (le ciel cuit est celui que dessine la carte) ;
// - l'arbre de boîtes et le lancer de rayons, écrits à la main ;
// - la cuisson des sondes sur des cas dont on connaît la réponse ;
// - le fichier .hlum.
import { describe, it, expect } from 'vitest';
import { nuanceurEnJs } from '../src/cibles/commun/nuanceur-js.js';
import { ATMOSPHERE, ECLAIRAGE } from '../src/cibles/commun/nuanceurs.js';
import { REALISTE } from '../src/cibles/commun/rendu-realiste.js';

type F = (...a: unknown[]) => number & number[];

describe('R3 — 5. Le sous-ensemble de WGSL exécuté en JavaScript', () => {
  const f = nuanceurEnJs<Record<string, F>>(ECLAIRAGE + ATMOSPHERE);

  it('les fonctions de la lumière donnent les valeurs calculées à la main', () => {
    expect(f.ggxHumalis!(1, 0.5)).toBeCloseTo(0.25 / (Math.PI * 0.0625), 6);
    const fini = f.finirHumalis!([1, 1, 1]) as unknown as number[];
    for (const c of fini) expect(c).toBeCloseTo(Math.pow(0.5, 0.4545454), 6);
    expect(f.attenuationHumalis!(10, 10)).toBe(0);
    expect(f.brouillardHumalis!([1, 0, 0], 50, 0, 100, [0, 0, 1])).toEqual([0.5, 0, 0.5]);
  });

  it('le ciel physique : zénith de midi, soleil au zénith, sans nuages (formule refaite à la main)', () => {
    const c = f.cielPhysiqueHumalis!([0, 1, 0], [0, 1, 0], 0) as unknown as number[];
    // hauteur 1 → courbe 0 : zénith pur (jour = 1, soir = 0), plus halo et disque du soleil (cosTheta = 1).
    const jour = 1;
    const soir = Math.max(0, Math.min(1, 1 - Math.abs(1 - 0.04) / 0.26));
    expect(soir).toBe(0);
    const halo = 1 * (0.25 + 0.65 * soir) * 1;
    const disque = 6 * 1;
    const teinte = [1.0, 0.96, 0.88];
    const zenith = [0.11, 0.32, 0.82];
    c.forEach((v, i) => expect(v).toBeCloseTo(zenith[i]! * jour + teinte[i]! * (halo + disque), 5));
  });

  it('les nuages et le « var » réaffecté dans un « if » (resultat = mix(…))', () => {
    const sans = f.cielPhysiqueHumalis!([0.3, 0.8, 0.2], [0.5, 0.5, 0], 0) as unknown as number[];
    const avec = f.cielPhysiqueHumalis!([0.3, 0.8, 0.2], [0.5, 0.5, 0], 1) as unknown as number[];
    expect(avec).not.toEqual(sans);
    for (const v of avec) expect(Number.isFinite(v)).toBe(true);
  });

  it('les fonctions de R2 : composantes, « var » réaffecté, cross', () => {
    const r = nuanceurEnJs<Record<string, F>>(REALISTE);
    expect(r.luminanceHumalis!([1, 1, 1])).toBeCloseTo(1, 6);
    const n = r.normaleProfondeurHumalis!([0, 0, -1], [-1, 0, -1], [1, 0, -1], [0, -1, -1], [0, 1, -1]) as unknown as number[];
    expect(n).toEqual([0, 0, 1]);
  });

  it('boucles, tableaux locaux, composantes affectées, entiers', () => {
    const g = nuanceurEnJs<Record<string, F>>(`
fn sommeHumalis(n: i32) -> f32 {
  var s: f32 = 0.0;
  for (var i: i32 = 0; i < n; i = i + 1) {
    s += f32(i);
  }
  return s;
}
fn pileHumalis() -> i32 {
  var pile: array<i32, 4>;
  var haut: i32 = 0;
  pile[haut] = 7;
  haut += 1;
  pile[haut] = 9;
  var total: i32 = 0;
  loop {
    if (haut < 0) { break; }
    total = total + pile[haut];
    haut -= 1;
  }
  return total + 7 / 2;
}
fn composanteHumalis() -> vec3f {
  var v: vec3f = vec3f(1.0);
  v.y = 5.0;
  v.x += 2.0;
  return v;
}
`);
    expect(g.sommeHumalis!(5)).toBe(10);
    expect(g.pileHumalis!()).toBe(16 + 3);
    expect(g.composanteHumalis!()).toEqual([3, 5, 1]);
  });
});

import { construireArbre, rayonCache, rayonExhaustif, rayonProche } from '../src/ri/lumiere/bvh.js';

/** Une suite fixe (aucun hasard) : xorshift32. */
function suite(graine: number) {
  let x = graine >>> 0 || 1;
  return () => {
    x ^= x << 13; x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5; x >>>= 0;
    return x / 4294967296;
  };
}

describe('R3 — 6. L’arbre de boîtes et les rayons', () => {
  const alea = suite(12345);
  const n = 2000;
  const tri = new Float32Array(n * 9);
  for (let t = 0; t < n; t++) {
    const cx = alea() * 40 - 20, cy = alea() * 10, cz = alea() * 40 - 20;
    for (let s = 0; s < 3; s++) {
      tri[t * 9 + s * 3] = cx + alea() * 2 - 1;
      tri[t * 9 + s * 3 + 1] = cy + alea() * 2 - 1;
      tri[t * 9 + s * 3 + 2] = cz + alea() * 2 - 1;
    }
  }
  const arbre = construireArbre(tri);

  it('chaque triangle est rangé une fois', () => {
    expect([...arbre.ordre].sort((a, b) => a - b)).toEqual(Array.from({ length: n }, (_, i) => i));
  });

  it('10 000 rayons : le plus proche et l’ombre sont ceux de la recherche exhaustive', () => {
    const r = suite(777);
    let touches = 0;
    for (let k = 0; k < 10000; k++) {
      const o = [r() * 50 - 25, r() * 14 - 2, r() * 50 - 25];
      let d = [r() * 2 - 1, r() * 2 - 1, r() * 2 - 1];
      const l = Math.hypot(d[0]!, d[1]!, d[2]!);
      d = d.map((x) => x / l);
      const attendu = rayonExhaustif(tri, o[0]!, o[1]!, o[2]!, d[0]!, d[1]!, d[2]!);
      const lu = rayonProche(arbre, o[0]!, o[1]!, o[2]!, d[0]!, d[1]!, d[2]!);
      if (!attendu) {
        expect(lu).toBeUndefined();
        expect(rayonCache(arbre, o[0]!, o[1]!, o[2]!, d[0]!, d[1]!, d[2]!)).toBe(false);
        continue;
      }
      touches++;
      expect(lu).toBeDefined();
      expect(lu!.t).toBeCloseTo(attendu.t, 5);
      expect(arbre.ordre[lu!.triangle]).toBe(attendu.triangle);
      expect(rayonCache(arbre, o[0]!, o[1]!, o[2]!, d[0]!, d[1]!, d[2]!)).toBe(true);
      expect(rayonCache(arbre, o[0]!, o[1]!, o[2]!, d[0]!, d[1]!, d[2]!, 1e-4, attendu.t * 0.999)).toBe(false);
    }
    expect(touches).toBeGreaterThan(1000);
  }, 60000);

  it('cas limites : scène vide, rayon parallèle à un axe, rayon sur une arête', () => {
    const vide = construireArbre(new Float32Array(0));
    expect(rayonProche(vide, 0, 0, 0, 0, 1, 0)).toBeUndefined();
    expect(rayonCache(vide, 0, 0, 0, 0, 1, 0)).toBe(false);
    const sol = construireArbre(new Float32Array([-1, 0, -1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0, 1, -1, 0, 1]));
    expect(rayonProche(sol, 0.2, 5, 0.3, 0, -1, 0)!.t).toBeCloseTo(5, 6);
    // Sur la diagonale commune aux deux triangles : touché une fois, à la bonne distance.
    expect(rayonProche(sol, 0, 2, 0, 0, -1, 0)!.t).toBeCloseTo(2, 6);
    expect(rayonProche(sol, 0, 2, 0, 1, 0, 0)).toBeUndefined();
  });
});

import { cuire, grilleAutomatique, lireSonde, type SceneCuisson, type LumieresCuisson } from '../src/ri/lumiere/cuisson.js';

/** Une scène de cuisson faite de quads (4 sommets dans l'ordre), chacun avec sa couleur et sa lueur. */
function sceneDe(quads: { p: number[][]; albedo: number[]; lueur?: number[] }[]): SceneCuisson {
  const tri: number[] = [];
  const alb: number[] = [];
  const lu: number[] = [];
  for (const q of quads) {
    for (const [a, b, c] of [[0, 1, 2], [0, 2, 3]] as const) {
      tri.push(...q.p[a]!, ...q.p[b]!, ...q.p[c]!);
      alb.push(...q.albedo);
      lu.push(...(q.lueur ?? [0, 0, 0]));
    }
  }
  const arbre = construireArbre(new Float32Array(tri));
  const albedo = new Float32Array(arbre.ordre.length * 3);
  const lueur = new Float32Array(arbre.ordre.length * 3);
  arbre.ordre.forEach((o, i) => {
    albedo.set(alb.slice(o * 3, o * 3 + 3), i * 3);
    lueur.set(lu.slice(o * 3, o * 3 + 3), i * 3);
  });
  return { arbre, albedo, lueur };
}

/** Une boîte fermée vue de l'intérieur : six faces tournées vers le centre. */
function boiteInterieure(c: number[], d: number, couleur: (face: string) => number[], lueur: (face: string) => number[] = () => [0, 0, 0]) {
  const [x, y, z] = c as [number, number, number];
  // Les quads sont écrits faces vers l'extérieur ; retournés, ils regardent le centre.
  const f = (face: string, p: number[][]) => ({ p: [...p].reverse(), albedo: couleur(face), lueur: lueur(face) });
  return [
    f('sol', [[x - d, y - d, z - d], [x + d, y - d, z - d], [x + d, y - d, z + d], [x - d, y - d, z + d]]),
    f('plafond', [[x - d, y + d, z - d], [x - d, y + d, z + d], [x + d, y + d, z + d], [x + d, y + d, z - d]]),
    f('gauche', [[x - d, y - d, z - d], [x - d, y - d, z + d], [x - d, y + d, z + d], [x - d, y + d, z - d]]),
    f('droite', [[x + d, y - d, z - d], [x + d, y + d, z - d], [x + d, y + d, z + d], [x + d, y - d, z + d]]),
    f('fond', [[x - d, y - d, z - d], [x - d, y + d, z - d], [x + d, y + d, z - d], [x + d, y - d, z - d]]),
    f('devant', [[x - d, y - d, z + d], [x + d, y - d, z + d], [x + d, y + d, z + d], [x - d, y + d, z + d]]),
  ];
}

const cielUniforme = (l: number): LumieresCuisson => ({ ciel: () => [l, l, l], ponctuelles: [] });
const grilleUne = (x: number, y: number, z: number) => ({ origine: [x, y, z] as [number, number, number], pas: 1, n: [1, 1, 1] as [number, number, number] });

describe('R3 — 7. La cuisson des sondes', () => {
  it('sol infini sous un ciel uniforme : π·L reçu vers le haut (L en lumière/π), ρ·L vers le bas', () => {
    const sol = sceneDe([{ p: [[-1000, 0, -1000], [-1000, 0, 1000], [1000, 0, 1000], [1000, 0, -1000]], albedo: [0.5, 0.5, 0.5] }]);
    const r = cuire(sol, cielUniforme(2), grilleUne(0, 1, 0), { rayons: 256, passages: 2 });
    const haut = lireSonde(r.sh, r.grille, 0, 1, 0, 0, 1, 0);
    const bas = lireSonde(r.sh, r.grille, 0, 1, 0, 0, -1, 0);
    for (const v of haut) expect(v).toBeCloseTo(2, 1);
    for (const v of bas) expect(v).toBeCloseTo(0.5 * 2, 1);
    expect(r.vie[0]).toBe(1);
    expect(r.ciel[0]).toBeCloseTo(1, 2);
  });

  it('« four » : une boîte fermée d’albédo ρ et de lueur E converge vers E/(1−ρ) (conservation de l’énergie)', () => {
    const four = sceneDe(boiteInterieure([0, 0, 0], 3, () => [0.5, 0.5, 0.5], () => [1, 1, 1]));
    const trois = cuire(four, cielUniforme(0), grilleUne(0, 0, 0), { rayons: 128, passages: 3 });
    const douze = cuire(four, cielUniforme(0), grilleUne(0, 0, 0), { rayons: 128, passages: 12 });
    for (const v of lireSonde(trois.sh, trois.grille, 0, 0, 0, 0, 1, 0)) expect(v).toBeCloseTo(1 + 0.5 + 0.25, 2);
    for (const v of lireSonde(douze.sh, douze.grille, 0, 0, 0, 1, 0, 0)) expect(v).toBeCloseTo(2, 2);
    expect(trois.ciel[0]).toBe(0);
  });

  it('boîte de Cornell : près du mur rouge la lumière est plus rouge que verte, et l’inverse', () => {
    const couleur = (face: string) => (face === 'gauche' ? [0.8, 0.1, 0.1] : face === 'droite' ? [0.1, 0.8, 0.1] : [0.8, 0.8, 0.8]);
    const cornell = sceneDe(boiteInterieure([0, 2, 0], 2, couleur, (face) => (face === 'plafond' ? [4, 4, 4] : [0, 0, 0])));
    const grille = { origine: [-1.5, 1, 0] as [number, number, number], pas: 3, n: [2, 1, 1] as [number, number, number] };
    const r = cuire(cornell, cielUniforme(0), grille, { rayons: 256, passages: 3 });
    const pres = (x: number) => lireSonde(r.sh, r.grille, x, 1, 0, 0, 1, 0).map((v, i) => v + lireSonde(r.sh, r.grille, x, 1, 0, x < 0 ? -1 : 1, 0, 0)[i]!);
    const g = pres(-1.5);
    const d = pres(1.5);
    expect(g[0]!).toBeGreaterThan(g[1]! * 1.2);
    expect(d[1]!).toBeGreaterThan(d[0]! * 1.2);
  });

  it('une sonde dans un cube plein est morte et prend la lumière de ses voisines ; sous un toit, peu de ciel', () => {
    // Un cube plein (faces vers l'extérieur) de 2 m centré en 0, 1, 0, et un toit de 6 m à 3 m de haut.
    const cube = boiteInterieure([0, 1, 0], 1, () => [0.6, 0.6, 0.6]).map((q) => ({ ...q, p: [...q.p].reverse() }));
    const toit = { p: [[-3, 3, -3], [3, 3, -3], [3, 3, 3], [-3, 3, 3]], albedo: [0.6, 0.6, 0.6] };
    const scene = sceneDe([...cube, toit, { p: [[-50, 0, -50], [-50, 0, 50], [50, 0, 50], [50, 0, -50]], albedo: [0.5, 0.5, 0.5] }]);
    const grille = { origine: [-2, 1, 0] as [number, number, number], pas: 2, n: [3, 1, 1] as [number, number, number] };
    const r = cuire(scene, { ciel: () => [1, 1, 1], ponctuelles: [], soleil: { direction: [0.3, -1, 0.2], couleur: [3, 3, 3] } }, grille, { rayons: 256, passages: 2 });
    expect([...r.vie]).toEqual([1, 0, 1]);
    const morte = lireSonde(r.sh, r.grille, 0, 1, 0, 0, 1, 0);
    const voisine = lireSonde(r.sh, r.grille, -2, 1, 0, 0, 1, 0);
    expect(morte[0]!).toBeGreaterThan(0);
    expect(morte[0]!).toBeCloseTo((voisine[0]! + lireSonde(r.sh, r.grille, 2, 1, 0, 0, 1, 0)[0]!) / 2, 3);
    expect(r.ciel[0]!).toBeLessThan(0.5);
  });

  it('même entrée, mêmes nombres (aucun hasard)', () => {
    const four = sceneDe(boiteInterieure([0, 0, 0], 3, () => [0.4, 0.5, 0.6], () => [1, 0, 0]));
    const a = cuire(four, cielUniforme(0.3), grilleUne(0.5, 0.2, -0.1), { rayons: 64, passages: 2 });
    const b = cuire(four, cielUniforme(0.3), grilleUne(0.5, 0.2, -0.1), { rayons: 64, passages: 2 });
    expect([...a.sh]).toEqual([...b.sh]);
  });

  it('la grille automatique couvre la boîte, au plus 32 × 16 × 32 sondes, pas d’au moins 0,5 m', () => {
    const petite = grilleAutomatique({ min: [0, 0, 0], max: [4, 3, 4] });
    expect(petite.pas).toBe(0.5);
    const grande = grilleAutomatique({ min: [-60, 0, -60], max: [60, 20, 60] });
    expect(grande.n[0]! * grande.n[1]! * grande.n[2]!).toBeLessThanOrEqual(16384);
    expect(grande.n[0]!).toBeLessThanOrEqual(32);
    expect(grande.n[1]!).toBeLessThanOrEqual(16);
    for (const g of [petite, grande]) for (let k = 0; k < 3; k++) {
      expect(g.origine[k]!).toBeLessThanOrEqual([0, 0, 0][k]! + (g === grande ? -60 * (k !== 1 ? 1 : 0) : 0));
      expect(g.origine[k]! + (g.n[k]! - 1) * g.pas).toBeGreaterThanOrEqual(g === petite ? [4, 3, 4][k]! : [60, 20, 60][k]!);
    }
  });
});

import { ecrireHlum, lireHlum, melangerHeures, HEURES_CUITES } from '../src/ri/lumiere/hlum.js';
import { chargerLumiere3d, nomLumiereScene } from '../src/ri/lumiere/index.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';

describe('R3 — 8. Le fichier .hlum', () => {
  const grille = { origine: [-1, 0, 2] as [number, number, number], pas: 0.75, n: [2, 1, 2] as [number, number, number] };
  const sh = Float32Array.from({ length: 4 * 12 }, (_, i) => (i % 5) * 0.37 - 0.4);
  const ciel = Float32Array.from([0, 0.25, 0.5, 1]);
  const vie = Uint8Array.from([1, 0, 1, 1]);

  it('écrit puis relu : la grille, les sondes à la précision d’un demi-flottant, la part de ciel et la vie', () => {
    const lu = lireHlum(ecrireHlum({ grille, heures: [{ heure: 17.5, sh }], ciel, vie }));
    expect(lu.grille).toEqual(grille);
    expect(lu.heures.map((h) => h.heure)).toEqual([17.5]);
    lu.heures[0]!.sh.forEach((v, i) => expect(v).toBeCloseTo(sh[i]!, 2));
    lu.ciel.forEach((v, i) => expect(v).toBeCloseTo(ciel[i]!, 2));
    expect([...lu.vie]).toEqual([1, 0, 1, 1]);
  });

  it('douze heures cuites (toutes les deux heures), mêlées à l’affichage : la plus proche à l’heure ronde, la moyenne entre deux', () => {
    expect(HEURES_CUITES).toEqual([0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22]);
    const heures = HEURES_CUITES.map((heure) => ({ heure, sh: new Float32Array(48).fill(heure) }));
    const lu = lireHlum(ecrireHlum({ grille, heures, ciel, vie }));
    expect(melangerHeures(lu.heures, 14)[0]).toBe(14);
    expect(melangerHeures(lu.heures, 15)[0]).toBe(15);
    // Après 22 h, vers minuit (le tour du cadran).
    expect(melangerHeures(lu.heures, 23)[0]).toBe(11);
    expect(melangerHeures(lu.heures, 24)[0]).toBe(0);
  });

  it('un fichier qui n’est pas un .hlum est refusé clairement', () => {
    expect(() => lireHlum(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]))).toThrow(/n’est pas une lumière indirecte cuite/);
  });
});

describe('R3 — 9. La lumière indirecte d’un programme', () => {
  const src = (lignes: string[], avant: string[] = []) =>
    programme(
      'page "patio" :',
      ...avant.map((l) => `>${l}`),
      '>titre "Patio"',
      '>variable caisse = fiche avec x 0 et y 0 et z 0',
      '>scene 3d "patio" de 960 par 540 avec description "Un patio" :',
      '>>camera a 0, 2, 8 regardant 0, 1, 0',
      '>>lumiere du soleil venant de -0,4, -1, -0,3 avec intensite 3 et ombres',
      '>>plan a 0, 0, 0 de 12 par 12',
      '>>cube a -3, 1, 0 de 1 par 2 par 6 avec couleur "#c0392b"',
      '>>cube a caisse.x, 0,5, caisse.z de 1 par 1 par 1',
      ...lignes.map((l) => `>>${l}`),
    );
  const app = (s: string) => {
    const r = compiler(s);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    return r.application!;
  };

  it('une scène sans « lumiere indirecte » n’a rien à cuire', () => {
    expect(chargerLumiere3d(app(src([])), new Map(), { rayons: 16, passages: 1 }).medias.size).toBe(0);
  });

  it('« lumiere indirecte » : un .hlum pour la scène, une heure, la grille couvre les formes immobiles', () => {
    const r = chargerLumiere3d(app(src(['lumiere indirecte', 'ciel avec heure 17,5'])), new Map(), { rayons: 16, passages: 1 });
    expect([...r.medias.keys()]).toEqual([nomLumiereScene('scene-patio')]);
    const info = r.medias.get(nomLumiereScene('scene-patio'))!;
    expect(info.genre).toBe('lumiere');
    const lu = lireHlum(Uint8Array.from(atob(info.contenu!), (c) => c.charCodeAt(0)));
    expect(lu.heures.map((h) => h.heure)).toEqual([17.5]);
    expect(lu.grille.origine[0]).toBeLessThanOrEqual(-6);
    expect(lu.grille.origine[0] + (lu.grille.n[0] - 1) * lu.grille.pas).toBeGreaterThanOrEqual(6);
    // La caisse bouge (sa place est une fiche jamais changée… mais changée ici) : avertissement seulement si elle change.
    expect(r.erreurs).toEqual([]);
  });

  it('une heure qui change : douze heures cuites (choix C1) ; une forme qui bouge est dite dans un avertissement', () => {
    const s = src(['lumiere indirecte', 'ciel avec heure moment'], ['variable moment = 17']);
    const avecChangement = s.replace('>titre "Patio"', '>titre "Patio"').replace(/\n$/, '') + '\n    a chaque image :\n        changer moment par moment + ecart\n        changer caisse.x par caisse.x + ecart\n';
    const r = chargerLumiere3d(app(avecChangement), new Map(), { rayons: 16, passages: 1 });
    const lu = lireHlum(Uint8Array.from(atob(r.medias.get(nomLumiereScene('scene-patio'))!.contenu!), (c) => c.charCodeAt(0)));
    expect(lu.heures.map((h) => h.heure)).toEqual(HEURES_CUITES);
    expect(r.avertissements.map((a) => a.message)).toEqual([expect.stringContaining('change pendant la partie : la lumière indirecte')]);
  });

  it('le mur rouge teinte la lumière près de lui (comparé au même mur en gris)', () => {
    const rapport = (s: string) => {
      const r = chargerLumiere3d(app(s), new Map(), { rayons: 64, passages: 2 });
      const lu = lireHlum(Uint8Array.from(atob(r.medias.get(nomLumiereScene('scene-patio'))!.contenu!), (c) => c.charCodeAt(0)));
      const pres = lireSonde(lu.heures[0]!.sh, lu.grille, -2.2, 0.6, 0, -1, 0, 0);
      return pres[0]! / pres[2]!;
    };
    const rouge = rapport(src(['lumiere indirecte', 'ciel avec heure 13']));
    const gris = rapport(src(['lumiere indirecte', 'ciel avec heure 13']).replace('"#c0392b"', '"#cccccc"'));
    expect(rouge).toBeGreaterThan(gris * 1.1);
  });
});
