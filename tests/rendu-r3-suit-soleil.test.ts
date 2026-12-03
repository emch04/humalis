// Le rendu réaliste, palier R3 : « lumiere indirecte qui suit le soleil » (phrase 67, sous-étape R3d).
// - le traducteur écrit les boucles et les tableaux locaux dans les trois langues ;
// - le noyau, écrit une fois, exécuté en JavaScript, retrouve la grille cuite par le processeur ;
// - il est accepté par les compilateurs de chaque langue (glslc pour le GLSL ES 3.10 et le HLSL, Metal sur ce Mac).
import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { traduireNuanceur, ECLAIRAGE, ATMOSPHERE } from '../src/cibles/commun/nuanceurs.js';
import { nuanceurEnJs } from '../src/cibles/commun/nuanceur-js.js';
import { NOYAU_SUIT, SOURCE_SUIT, reglagesSuitSoleil, wgslSuitSoleil, glslSuitSoleil, glslRayonsSuitSoleil, glslCopieSondes, mslSuitSoleil, hlslSuitSoleil, REGLAGES_SUIT, BUDGET_SUIT, tailleEtatSuit } from '../src/cibles/commun/suit-soleil.js';
import { construireArbre } from '../src/ri/lumiere/bvh.js';
import { cuire, type Grille } from '../src/ri/lumiere/cuisson.js';
import { etatCiel } from '../src/ri/lumiere/index.js';

type V = number[];

describe('R3d — 1. Le traducteur : boucles et tableaux locaux', () => {
  const source = 'fn f(n: i32) -> i32 {\n  var pile: array<i32, 32>;\n  pile[0] = n;\n  var s: i32 = 0;\n  loop {\n    if (s > 3) {\n      break;\n    }\n    s += 1;\n  }\n  for (var i: i32 = 0; i < n; i += 1) {\n    s += pile[0];\n  }\n  return s;\n}\n';
  it('GLSL, MSL, HLSL : « int pile[32]; », « while (true) », « for (int i = 0; … ) »', () => {
    for (const langue of ['glsl', 'msl', 'hlsl'] as const) {
      const t = traduireNuanceur(source, langue);
      expect(t).toContain('int pile[32];');
      expect(t).toContain('while (true) {');
      expect(t).toContain('for (int i = 0; i < n; i += 1) {');
      expect(t).not.toMatch(/\bvar\b|\blet\b|\bloop\b|array</);
    }
  });
  it('le même calcul exécuté en JavaScript', () => {
    expect(nuanceurEnJs<{ f: (n: number) => number }>(source).f(3)).toBe(4 + 3 * 3);
  });
});

/** Un petit patio : un sol blanc, un mur rouge, un toit gris au-dessus d'une moitié. */
function patio(): Float32Array {
  const t: number[] = [];
  const quad = (a: V, b: V, c: V, d: V) => t.push(...a, ...b, ...c, ...a, ...c, ...d);
  quad([-4, 0, -4], [-4, 0, 4], [4, 0, 4], [4, 0, -4]); // sol (normale vers le haut)
  quad([-4, 0, -4], [4, 0, -4], [4, 3, -4], [-4, 3, -4]); // mur du fond
  quad([-4, 3, -4], [4, 3, -4], [4, 3, 0], [-4, 3, 0]); // toit sur la moitié du fond
  return new Float32Array(t);
}

describe('R3d — 2. Le noyau exécuté en JavaScript retrouve la cuisson', () => {
  const tri = patio();
  const arbre = construireArbre(tri);
  const n = arbre.ordre.length;
  const couleurs: V[] = [[0.8, 0.8, 0.8], [0.7, 0.08, 0.06], [0.5, 0.5, 0.5]];
  const albedo = new Float32Array(n * 3);
  const lueur = new Float32Array(n * 3);
  arbre.ordre.forEach((o, i) => albedo.set(couleurs[Math.floor(o / 2)]!, i * 3));
  const grille: Grille = { origine: [-3, 0.75, -3], pas: 1.5, n: [5, 2, 5] };
  const total = 5 * 2 * 5;
  const heure = 9;
  const ciel = etatCiel(heure);
  const echelle = 0.35;
  const nuages = 0.2;
  const cielJs = nuanceurEnJs<{ cielPhysiqueHumalis: (d: V, s: V, n: number) => V }>(ECLAIRAGE + ATMOSPHERE).cielPhysiqueHumalis;
  const couleurSoleil = ciel.couleurSoleil.map((c) => c * ciel.forceSoleil);
  const ponctuelles = [{ x: 0, y: 2, z: 2, portee: 6, couleur: [2, 1.5, 1] }];
  const rayons = 512;

  const cuite = cuire({ arbre, albedo, lueur }, {
    ciel: (dx, dy, dz) => cielJs([dx, dy, dz], ciel.versSoleil, nuages).map((c) => c * echelle),
    soleil: { direction: ciel.dirLumiere, couleur: couleurSoleil },
    ponctuelles,
  }, grille, { rayons, passages: 3 });

  // Le noyau : la grille d'avant est lue, la nouvelle écrite à part (trois passages complets, rien de gardé).
  const noeuds = new DataView(arbre.noeuds.buffer);
  const geometrie = new Float32Array(n * 15 + total);
  geometrie.set(arbre.triangles, 0);
  for (let i = 0; i < n; i++) {
    geometrie.set(albedo.subarray(i * 3, i * 3 + 3), n * 9 + i * 6);
    geometrie.set(lueur.subarray(i * 3, i * 3 + 3), n * 9 + i * 6 + 3);
  }
  for (let s = 0; s < total; s++) geometrie[n * 15 + s] = 1;
  let avant = new Float32Array(total * 12);
  let apres = new Float32Array(total * 12);
  // La zone de travail (la lumière de chaque rayon de la tranche), derrière la grille dans le même tampon.
  let travail = new Float32Array(0);
  let reglages = new Float32Array(0);
  let lecturesArbre = 0;
  type Noyau = {
    rayonSondeHumalis: (rang: number) => number;
    mettreAJourSondeHumalis: (s: number, k: number) => number;
    lumiereRayonHumalis: (p: V, d: V) => V;
    directionSpiraleHumalis: (i: number, n: number) => V;
    rotationSondeHumalis: (s: number, image: number) => V;
    tournerHumalis: (v: V, q: V) => V;
  };
  const noyau = nuanceurEnJs<Noyau>(SOURCE_SUIT, {
    reglageHumalis: (k: number) => Array.from(reglages.subarray(k * 4, k * 4 + 4)),
    noeudBasHumalis: (i: number) => [noeuds.getFloat32(i * 32, true), noeuds.getFloat32(i * 32 + 4, true), noeuds.getFloat32(i * 32 + 8, true)],
    noeudHautHumalis: (i: number) => [noeuds.getFloat32(i * 32 + 16, true), noeuds.getFloat32(i * 32 + 20, true), noeuds.getFloat32(i * 32 + 24, true)],
    noeudEntierHumalis: (i: number, k: number) => { lecturesArbre++; return noeuds.getInt32(i * 32 + (k === 0 ? 12 : 28), true); },
    geometrieHumalis: (k: number) => geometrie[k]!,
    etatHumalis: (k: number) => (k < total * 12 ? avant[k]! : travail[k - total * 12]!),
    ecrireEtatHumalis: (k: number, v: number) => { if (k < total * 12) apres[k] = v; else travail[k - total * 12] = v; },
  });
  const regler = (r: { nombre: number; debut?: number; rayons: number; image: number; garde: number }) => {
    reglages = reglagesSuitSoleil({ origine: grille.origine, pas: grille.pas, taille: grille.n, versSoleil: ciel.versSoleil, nuages, couleurSoleil, echelleCiel: echelle, debut: r.debut ?? 0, nombre: r.nombre, rayons: r.rayons, image: r.image, garde: r.garde, triangles: n, ponctuelles });
    travail = new Float32Array(tailleEtatSuit(total, r.nombre, r.rayons) - total * 12);
  };
  /** Une tranche refaite comme sur la carte : le noyau des rayons (un fil par rayon), puis celui des sondes. */
  const tranche = (debut: number, nombre: number, nr: number) => {
    for (let rang = 0; rang < nombre * nr; rang++) noyau.rayonSondeHumalis(rang);
    for (let k = 0; k < nombre; k++) noyau.mettreAJourSondeHumalis((debut + k) % total, k);
  };
  for (let passage = 0; passage < 3; passage++) {
    regler({ nombre: total, rayons, image: passage, garde: 0 });
    tranche(0, total, rayons);
    avant = apres;
    apres = new Float32Array(total * 12);
  }

  it('la lumière totale est la même à 2 % près, et chaque sonde à 12 % près', () => {
    let somme = 0;
    let sommeCuite = 0;
    let pire = 0;
    for (let s = 0; s < total; s++) {
      for (let c = 0; c < 3; c++) {
        // L'éclairement d'une surface tournée vers le haut, et vers le mur.
        for (const [nx, ny, nz] of [[0, 1, 0], [0, 0, -1]] as const) {
          const e = (sh: Float32Array) => Math.max(0, sh[s * 12 + c * 4]! + sh[s * 12 + c * 4 + 1]! * nx + sh[s * 12 + c * 4 + 2]! * ny + sh[s * 12 + c * 4 + 3]! * nz);
          const g = e(avant);
          const r = e(cuite.sh);
          somme += g;
          sommeCuite += r;
          pire = Math.max(pire, Math.abs(g - r) / Math.max(r, 0.02));
        }
      }
    }
    expect(sommeCuite).toBeGreaterThan(1);
    expect(Math.abs(somme - sommeCuite) / sommeCuite).toBeLessThan(0.02);
    expect(pire).toBeLessThan(0.12);
  });

  it('la part gardée mêle l’ancienne valeur : garde 1 ne change rien', () => {
    const fige = Float32Array.from(avant);
    regler({ nombre: 6, rayons: 8, image: 7, garde: 1 });
    apres = new Float32Array(total * 12);
    tranche(0, 6, 8);
    for (let k = 0; k < 6 * 12; k++) expect(apres[k]).toBeCloseTo(fige[k]!, 5);
  });

  it('une sonde dans un mur prend la moyenne de ses voisines vivantes', () => {
    geometrie[n * 15 + 7] = 0;
    avant = Float32Array.from({ length: total * 12 }, (_, k) => (k % 12) + Math.floor(k / 12));
    apres = new Float32Array(total * 12);
    noyau.mettreAJourSondeHumalis(7, 0);
    // Sonde 7 = (2, 1, 0) dans une grille 5 × 2 × 5 : voisines 8, 6, 2 (y - 1) et 17 (z + 1).
    const voisines = [8, 6, 2, 17];
    for (let q = 0; q < 12; q++) expect(apres[7 * 12 + q]).toBeCloseTo(voisines.reduce((a, v) => a + q + v, 0) / voisines.length, 4);
    geometrie[n * 15 + 7] = 1;
  });

  // L'allègement (décision du responsable) : le noyau d'un seul tenant faisait suivre 64 rayons de suite à chacun de
  // ses 256 fils, et la carte, presque vide, attendait la mémoire à chaque nœud (12 à 15 ms par tranche). Un fil par
  // rayon remplit la carte ; la somme se fait ensuite dans le même ordre : la valeur de chaque sonde ne change pas.
  it('chaque fil du noyau des rayons suit un seul rayon ; le noyau des sondes n’en suit aucun', () => {
    const nr = 16;
    regler({ nombre: total, debut: 0, rayons: nr, image: 3, garde: 0.7 });
    // Le fil « rang » suit le rayon rang % rayons de la sonde rang / rayons (des fils voisins : la même sonde).
    for (const rang of [0, 5, nr * 13 + 7, total * nr - 1]) {
      const s = Math.floor(rang / nr);
      const p = [grille.origine[0]! + (s % 5) * grille.pas, grille.origine[1]! + (Math.floor(s / 5) % 2) * grille.pas, grille.origine[2]! + Math.floor(s / 10) * grille.pas];
      const d = noyau.tournerHumalis(noyau.directionSpiraleHumalis(rang % nr, nr), noyau.rotationSondeHumalis(s, 3));
      lecturesArbre = 0;
      noyau.lumiereRayonHumalis(p, d);
      const unRayon = lecturesArbre;
      lecturesArbre = 0;
      noyau.rayonSondeHumalis(rang);
      expect(unRayon).toBeGreaterThan(0);
      expect(lecturesArbre).toBe(unRayon);
    }
    lecturesArbre = 0;
    for (let k = 0; k < total; k++) noyau.mettreAJourSondeHumalis(k, k);
    expect(lecturesArbre).toBe(0);
  });

  it('une tranche refaite en deux noyaux donne la valeur de l’ancien noyau d’un seul tenant (image stable inchangée)', () => {
    const nr = 64;
    const garde = BUDGET_SUIT.garde;
    const debut = 17;
    const nombre = 24;
    const grilleAvant = Float32Array.from(avant);
    // L'ancien noyau, réécrit ici avec les fonctions du nouveau : tous les rayons d'une sonde dans un seul fil.
    const ancienne = (s: number, image: number): number[] => {
      const p = [grille.origine[0]! + (s % 5) * grille.pas, grille.origine[1]! + (Math.floor(s / 5) % 2) * grille.pas, grille.origine[2]! + Math.floor(s / 10) * grille.pas];
      const q = noyau.rotationSondeHumalis(s, image);
      const a = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
      for (let r = 0; r < nr; r++) {
        const d = noyau.tournerHumalis(noyau.directionSpiraleHumalis(r, nr), q);
        const li = noyau.lumiereRayonHumalis(p, d);
        for (let c = 0; c < 3; c++) [1, d[0]!, d[1]!, d[2]!].forEach((x, w) => { a[c]![w]! += x * li[c]!; });
      }
      return a.flatMap((v, c) => v.map((x, w) => (w === 0 ? x / nr : (2 * x) / nr) * (1 - garde) + grilleAvant[s * 12 + c * 4 + w]! * garde));
    };
    regler({ nombre, debut, rayons: nr, image: 5, garde });
    apres = new Float32Array(total * 12);
    tranche(debut, nombre, nr);
    let pire = 0;
    for (let k = 0; k < nombre; k++) {
      const s = (debut + k) % total;
      ancienne(s, 5).forEach((v, q) => { pire = Math.max(pire, Math.abs(apres[s * 12 + q]! - v) / Math.max(Math.abs(v), 1e-3)); });
    }
    // Seul écart : la lumière de chaque rayon passe par la zone de travail en nombres de 32 bits.
    expect(pire).toBeLessThan(1e-5);
    // Les sondes hors de la tranche ne sont pas touchées.
    expect(Array.from(apres.subarray(0, debut * 12)).every((x) => x === 0)).toBe(true);
  });

  it('la zone de travail : trois nombres par rayon de la tranche, derrière les 12 nombres de chaque sonde', () => {
    expect(tailleEtatSuit(1000, 256, 64)).toBe(1000 * 12 + 256 * 64 * 3);
    expect(tailleEtatSuit(10, 64, 32)).toBe(10 * 12 + 64 * 32 * 3);
  });
});

describe('R3d — 3. Les réglages', () => {
  it('24 vec4 : grille, soleil, tranche, part gardée, lumières', () => {
    const r = reglagesSuitSoleil({ origine: [1, 2, 3], pas: 0.5, taille: [4, 3, 2], versSoleil: [0, 1, 0], nuages: 0.3, couleurSoleil: [2, 2, 1], echelleCiel: 0.4, debut: 16, nombre: 8, rayons: 64, image: 4097, garde: 0.7, triangles: 12, ponctuelles: [{ x: 5, y: 6, z: 7, portee: 9, couleur: [1, 0.5, 0.25] }] });
    expect(r.length).toBe(REGLAGES_SUIT * 4);
    expect(Array.from(r.subarray(0, 8))).toEqual([1, 2, 3, 0.5, 4, 3, 2, 24]);
    expect(Array.from(r.subarray(16, 24))).toEqual([16, 8, 64, 1, Math.fround(0.7), 1, 12, 0]);
    expect(Array.from(r.subarray(24, 32))).toEqual([5, 6, 7, 9, 1, 0.5, 0.25, 0]);
  });
});

describe('R3d — 4. Les noyaux dans chaque langue', () => {
  it('chaque langue porte ses portes, son point d’entrée et le noyau commun', () => {
    expect(wgslSuitSoleil()).toMatch(/@compute @workgroup_size\(64\)\s*\nfn principal/);
    expect(wgslSuitSoleil()).toMatch(/@compute @workgroup_size\(64\)\s*\nfn rayons/);
    expect(glslRayonsSuitSoleil()).toMatch(/float fait = rayonSondeHumalis\(rang\);/);
    expect(wgslSuitSoleil()).toMatch(/var pile: array<i32, 32>;/);
    expect(glslSuitSoleil()).toMatch(/^#version 310 es/);
    expect(glslSuitSoleil()).toMatch(/int pile\[32\];/);
    expect(glslCopieSondes()).toMatch(/layout\(rgba16f, binding = 0\) writeonly uniform highp image3D sondes0;/);
    expect(mslSuitSoleil()).toMatch(/kernel void suitSoleilHumalis\(/);
    expect(mslSuitSoleil()).toMatch(/float mettreAJourSondeHumalis\(thread const RessourcesHumalis& R, int s, int k\)/);
    expect(mslSuitSoleil()).toMatch(/kernel void rayonsSuitSoleilHumalis\(/);
    expect(mslSuitSoleil()).toMatch(/geometrieHumalis\(R, /);
    expect(hlslSuitSoleil()).toMatch(/\[numthreads\(64, 1, 1\)\]\s*\nvoid suitSoleil\(/);
    expect(hlslSuitSoleil()).toMatch(/\[numthreads\(64, 1, 1\)\]\s*\nvoid rayonsSuit\(/);
    expect(NOYAU_SUIT).not.toMatch(/Humalis\(\)/);
  });

  const glslc = ['/opt/homebrew/bin/glslc', '/usr/local/bin/glslc'].find((c) => existsSync(c));
  it.skipIf(!glslc)('glslc accepte les deux noyaux et la recopie en GLSL ES 3.10, et les trois points d’entrée HLSL cs_5_0', () => {
    const dossier = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'suit-soleil-'));
    for (const [nom, source] of [['noyau', glslSuitSoleil()], ['rayons', glslRayonsSuitSoleil()], ['copie', glslCopieSondes()]] as const) {
      const f = join(dossier, `${nom}.comp`);
      writeFileSync(f, source);
      execFileSync(glslc!, ['--target-env=opengl', '-c', f, '-o', join(dossier, `${nom}.spv`)], { stdio: 'pipe' });
    }
    const h = join(dossier, 'suit.hlsl');
    writeFileSync(h, hlslSuitSoleil());
    for (const point of ['rayonsSuit', 'suitSoleil', 'copieSondes']) {
      execFileSync(glslc!, ['-x', 'hlsl', '-fshader-stage=comp', `-fentry-point=${point}`, '-c', h, '-o', join(dossier, `${point}.spv`)], { stdio: 'pipe' });
    }
  });

  // La chaîne « metal » en ligne de commande n'est pas toujours installée : la carte de ce Mac compile la source.
  const swift = process.platform === 'darwin' && (() => { try { execFileSync('xcrun', ['--find', 'swift'], { stdio: 'pipe' }); return true; } catch { return false; } })();
  it.skipIf(!swift)('Metal compile les deux noyaux et la recopie (makeLibrary sur ce Mac)', () => {
    const dossier = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'suit-soleil-msl-'));
    const f = join(dossier, 'suit.metal');
    writeFileSync(f, mslSuitSoleil());
    const script = join(dossier, 'compiler.swift');
    writeFileSync(script, [
      'import Metal',
      'import Foundation',
      'let source = try! String(contentsOfFile: CommandLine.arguments[1], encoding: .utf8)',
      'let appareil = MTLCreateSystemDefaultDevice()!',
      'do {',
      '  let bib = try appareil.makeLibrary(source: source, options: nil)',
      '  for nom in ["rayonsSuitSoleilHumalis", "suitSoleilHumalis", "copieSondesHumalis"] { _ = try appareil.makeComputePipelineState(function: bib.makeFunction(name: nom)!) }',
      '  print("ok")',
      '} catch { print("\\(error)"); exit(1) }',
    ].join('\n'));
    expect(execFileSync('xcrun', ['swift', script, f], { stdio: 'pipe', timeout: 120000 }).toString()).toMatch(/ok/);
  }, 130000);
});

import { chargerLumiere3d, nomLumiereScene } from '../src/ri/lumiere/index.js';
import { lireHlum, ecrireHlum, TRIANGLES_SUIT_MAX } from '../src/ri/lumiere/hlum.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';

describe('R3d — 5. Le .hlum de « qui suit le soleil » porte la géométrie', () => {
  const src = (ligne: string) =>
    programme(
      'page "patio" :',
      '>variable moment = 17',
      '>titre "Patio"',
      '>scene 3d "patio" de 960 par 540 avec description "Un patio" :',
      '>>camera a 0, 2, 8 regardant 0, 1, 0',
      '>>ciel avec heure moment et nuages 0,2',
      `>>${ligne}`,
      '>>plan a 0, 0, 0 de 12 par 12',
      '>>cube a -3, 1, 0 de 1 par 2 par 6 avec couleur "#c0392b"',
      '>>lumiere a 0, 2, 0 avec couleur "#ffcc88" et intensite 5 et portee 6',
    );
  const lire = (ligne: string) => {
    const r = compiler(src(ligne));
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const c = chargerLumiere3d(r.application!, new Map(), { rayons: 8, passages: 1 });
    expect(c.erreurs).toEqual([]);
    return lireHlum(Uint8Array.from(atob(c.medias.get(nomLumiereScene('scene-patio'))!.contenu!), (x) => x.charCodeAt(0)));
  };

  it('sans « qui suit le soleil » : aucune géométrie (le fichier d’avant)', () => {
    expect(lire('lumiere indirecte').suit).toBeUndefined();
  }, 60000);

  it('avec : l’arbre, les triangles et leur matière, l’échelle du ciel de chaque heure, les lumières fixes', () => {
    const lu = lire('lumiere indirecte qui suit le soleil');
    const s = lu.suit!;
    expect(s).toBeDefined();
    const nt = s.triangles.length / 9;
    expect(nt).toBeGreaterThanOrEqual(14); // le plan (une dalle mince, comme pour la carte navigable) et le cube (12)
    expect(s.matieres.length).toBe(nt * 6);
    expect(s.noeuds.byteLength % 32).toBe(0);
    expect(s.echelles).toHaveLength(24);
    expect(s.echelles.every((e) => e >= 0 && Number.isFinite(e))).toBe(true);
    // Le mur rouge : couleur linéaire rouge sur ses triangles.
    const rouges = Array.from({ length: nt }, (_, t) => s.matieres[t * 6]! > 0.4 && s.matieres[t * 6 + 2]! < 0.1).filter(Boolean).length;
    expect(rouges).toBe(12);
    expect(s.ponctuelles).toEqual([{ x: 0, y: 2, z: 0, portee: 6, couleur: [expect.closeTo(5, 4), expect.closeTo(5 * Math.pow(0.8, 2.2), 3), expect.closeTo(5 * Math.pow(136 / 255, 2.2), 3)] }]);
  }, 60000);

  it('écrire puis relire rend les mêmes octets', () => {
    const lu = lire('lumiere indirecte qui suit le soleil');
    const deux = lireHlum(ecrireHlum(lu));
    expect(Array.from(deux.suit!.triangles)).toEqual(Array.from(lu.suit!.triangles));
    expect(new Uint8Array(deux.suit!.noeuds)).toEqual(new Uint8Array(lu.suit!.noeuds));
    expect(TRIANGLES_SUIT_MAX).toBe(65536);
  }, 60000);
});

import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';

describe('R3d — 6. Le web : le noyau sur un appareil WebGPU à part', () => {
  const web = (ligne: string) => genererProjetMoteur(compiler(src6(ligne)).application!, { nom: 'patio', source: 'patio.humalis' }).get('src/humalis/jeux3d.js') as string;
  const src6 = (ligne: string) => programme('page "patio" :', '>variable moment = 17', '>titre "Patio"', '>scene 3d "patio" de 960 par 540 avec description "Un patio" :', '>>camera a 0, 2, 8 regardant 0, 1, 0', '>>ciel avec heure moment', `>>${ligne}`, '>>plan a 0, 0, 0 de 12 par 12');

  it('« lumiere indirecte » seule : rien de WebGPU', () => {
    const js = web('lumiere indirecte');
    expect(js).toMatch(/function sondesIndirectes/);
    expect(js).not.toMatch(/requestAdapter|NOYAU_SUIT|@suitsoleil/);
  });

  it('« qui suit le soleil » : le noyau WGSL, la relecture de la tranche, l’envoi dans les textures 3D', () => {
    const js = web('lumiere indirecte qui suit le soleil');
    expect(js).toContain(JSON.stringify(wgslSuitSoleil()));
    expect(js).toMatch(/requestAdapter\(/);
    expect(js).toMatch(/mapAsync\(/);
    expect(js).toMatch(/texSubImage3D\(/);
    expect(js).toMatch(/m\.sondes\.suivre\(/);
    expect(js).not.toMatch(/@suitsoleil|@indirecte/);
  });

  it('allégé : un fil par rayon (point d’entrée « rayons »), puis un fil par sonde, et la zone de travail au bout de la grille', () => {
    const js = web('lumiere indirecte qui suit le soleil');
    expect(js).toMatch(/entryPoint: 'rayons'/);
    expect(js).toMatch(/passe\.setPipeline\(pipelineRayons\);\s*passe\.dispatchWorkgroups\(Math\.ceil\(\(nombre \* budget\.rayons\) \/ 64\)\);\s*passe\.setPipeline\(pipeline\);/);
    expect(js).toContain('size: (total * 12 + budget.sondes * budget.rayons * 3) * 4');
    expect(js).toContain(JSON.stringify(BUDGET_SUIT));
  });
});

describe('R3 — défauts vus dans le navigateur (WebGL), corrigés', () => {
  const src7 = (lignes: string[]) => programme('page "patio" :', '>titre "Patio"', '>scene 3d "patio" de 960 par 540 avec description "Un patio" :', '>>camera a 0, 2, 8 regardant 0, 1, 0', '>>plan a 0, 0, 0 de 12 par 12', ...lignes.map((l) => `>>${l}`));
  const web = (lignes: string[]) => genererProjetMoteur(compiler(src7(lignes)).application!, { nom: 'patio', source: 'patio.humalis' }).get('src/humalis/jeux3d.js') as string;

  it('avant l’arrivée du .hlum, les échantillonneurs 3D ont déjà leurs unités et des textures vides (sinon : deux types sur l’unité 0)', () => {
    const js = web(['lumiere indirecte']);
    const lier = js.slice(js.indexOf('s.lier = (u, ambiante) => {'), js.indexOf('s.lier = (u, ambiante) => {') + 1200);
    expect(lier.indexOf('gl.uniform1i(u.uSondesCiel')).toBeLessThan(lier.indexOf('if (!s.pret)'));
    expect(js).toMatch(/gl\.texImage3D\(gl\.TEXTURE_3D, 0, gl\.RGBA16F, 1, 1, 1, 0/);
  });

  it('pendant la capture d’un lieu de reflets, sa carte n’est pas lue (sinon : boucle entre la cible et la texture)', () => {
    const js = web(['reflets a 0, 2, 0 dans 4 par 4 par 4 metres']);
    expect(js).toMatch(/s\.enCapture = true;[\s\S]*gl\.bindTexture\(gl\.TEXTURE_CUBE_MAP, m\.cubeVide\)/);
    expect(js).toMatch(/const proches = s\.enCapture \? \[\] :/);
  });

  it('une texture de profondeur garde ses bords « CLAMP_TO_EDGE » (NEAREST n’y est pas permis)', () => {
    const js = web(['eau a 0, 0,1, 0 de 4 par 4']);
    expect(js).toContain('interne === gl.DEPTH_COMPONENT24 && v === gl.LINEAR ? gl.NEAREST : v');
  });
});

import { genererProjetApple } from '../src/cibles/apple/projet.js';

describe('R3d — 7. Apple : le noyau Metal dans le tampon de commandes de l’image', () => {
  const src8 = (ligne: string) => programme('page "patio" :', '>variable moment = 17', '>titre "Patio"', '>scene 3d "patio" de 960 par 540 avec description "Un patio" :', '>>camera a 0, 2, 8 regardant 0, 1, 0', '>>ciel avec heure moment', `>>${ligne}`, '>>plan a 0, 0, 0 de 12 par 12');
  const apple = (ligne: string) => genererProjetApple(compiler(src8(ligne)).application!, { nom: 'patio', source: 'patio.humalis' }).fichiers;
  const swift = (f: Map<string, string | Uint8Array>) => [...f.entries()].find(([c]) => c.endsWith('Jeux3D.swift'))![1] as string;
  const texte = (f: Map<string, string | Uint8Array>) => [...f.values()].filter((v): v is string => typeof v === 'string').join('\n');

  it('« lumiere indirecte » seule : ni noyau ni suivi', () => {
    const f = apple('lumiere indirecte');
    expect(swift(f)).toMatch(/final class SondesHumalis/);
    expect(swift(f)).not.toMatch(/SuiviSoleilHumalis|suitSoleilHumalis|@suitsoleil/);
    expect(texte(f)).not.toMatch(/suitSoleil: true/);
  });

  it('« qui suit le soleil » : la page le dit, le moteur porte le noyau MSL et le lance avant le dessin', () => {
    const f = apple('lumiere indirecte qui suit le soleil');
    expect(texte(f)).toMatch(/suitSoleil: true/);
    const s = swift(f);
    expect(s).toMatch(/final class SuiviSoleilHumalis/);
    expect(s).toContain(JSON.stringify(mslSuitSoleil()).slice(0, 120));
    expect(s).toMatch(/sondes\?\.suivre\(commandes, heure: h/);
    expect(s).toMatch(/\[\.shaderRead, \.shaderWrite\]/);
    expect(s).toMatch(/lancer\(enc, rayons, nombre \* Self\.budget\.rayons\)\s*lancer\(enc, calcul, nombre\)/);
    expect(s).toContain(`makeBuffer(length: SuiviSoleilHumalis.nombres(total) * 4)`);
    expect(s).toContain(`private static let budget = (sondes: ${BUDGET_SUIT.ordinateur.sondes}, rayons: ${BUDGET_SUIT.ordinateur.rayons})`);
    expect(s).not.toMatch(/@suitsoleil|@!suitsoleil/);
  });
});

import { genererProjetAndroid } from '../src/cibles/android/projet.js';

describe('R3d — 8. Android : le noyau GLSL ES 3.10 dans le contexte de dessin', () => {
  const src9 = (ligne: string) => programme('page "patio" :', '>variable moment = 17', '>titre "Patio"', '>scene 3d "patio" de 960 par 540 avec description "Un patio" :', '>>camera a 0, 2, 8 regardant 0, 1, 0', '>>ciel avec heure moment', `>>${ligne}`, '>>plan a 0, 0, 0 de 12 par 12');
  const android = (ligne: string) => genererProjetAndroid(compiler(src9(ligne)).application!, { nom: 'patio', source: 'patio.humalis' }).fichiers;
  const kt = (f: Map<string, string | Uint8Array>) => [...f.entries()].find(([c]) => c.endsWith('Jeux3D.kt'))![1] as string;
  const texte = (f: Map<string, string | Uint8Array>) => [...f.values()].filter((v): v is string => typeof v === 'string').join('\n');

  it('« lumiere indirecte » seule : ni noyau ni suivi', () => {
    const f = android('lumiere indirecte');
    expect(kt(f)).toMatch(/class SondesHumalis/);
    expect(kt(f)).not.toMatch(/SuiviSoleilHumalis|GLES31|@suitsoleil/);
    expect(texte(f)).not.toMatch(/suitSoleil = true/);
  });

  it('« qui suit le soleil » : OpenGL ES 3.1 demandé, le noyau lancé avant le dessin, repli sinon', () => {
    const f = android('lumiere indirecte qui suit le soleil');
    expect(texte(f)).toMatch(/suitSoleil = true/);
    const s = kt(f);
    expect(s).toMatch(/class SuiviSoleilHumalis/);
    expect(s).toMatch(/android\.opengl\.GLES31\.glDispatchCompute\(/);
    expect(s).toMatch(/glBindBufferBase\(GLES30\.GL_UNIFORM_BUFFER, 2, /);
    expect(s).toMatch(/GLES30\.glTexStorage3D\(GLES30\.GL_TEXTURE_3D, 1, GLES30\.GL_RGBA16F/);
    expect(s).toMatch(/val es31 = /);
    expect(s).toMatch(/lancer\(rayons, nombre \* budgetRayons\)\s*android\.opengl\.GLES31\.glMemoryBarrier\(android\.opengl\.GLES31\.GL_SHADER_STORAGE_BARRIER_BIT\)\s*lancer\(calcul, nombre\)/);
    expect(s).toContain(`(total * 12 + ${BUDGET_SUIT.telephone.sondes} * ${BUDGET_SUIT.telephone.rayons} * 3) * 4`);
    expect(s).not.toMatch(/@suitsoleil|@!suitsoleil/);
  });
});

import { genererProjetWindows } from '../src/cibles/windows/projet.js';

describe('R3d — 9. Windows : le noyau cs_5_0 au niveau 11_0', () => {
  const src10 = (ligne: string) => programme('page "patio" :', '>variable moment = 17', '>titre "Patio"', '>scene 3d "patio" de 960 par 540 avec description "Un patio" :', '>>camera a 0, 2, 8 regardant 0, 1, 0', '>>ciel avec heure moment', `>>${ligne}`, '>>plan a 0, 0, 0 de 12 par 12');
  const windows = (ligne: string) => genererProjetWindows(compiler(src10(ligne)).application!, { nom: 'patio', source: 'patio.humalis' }).fichiers;
  const cs = (f: Map<string, string | Uint8Array>) => f.get('Humalis/Jeux3D.cs') as string;
  const texte = (f: Map<string, string | Uint8Array>) => [...f.values()].filter((v): v is string => typeof v === 'string').join('\n');

  it('« lumiere indirecte » seule : ni noyau ni suivi', () => {
    const f = windows('lumiere indirecte');
    expect(cs(f)).toMatch(/class SondesHumalis/);
    expect(cs(f)).not.toMatch(/SuiviSoleilHumalis|cs_5_0|@suitsoleil/);
    expect(texte(f)).not.toMatch(/SuitSoleil = true/);
  });

  it('« qui suit le soleil » : la page le dit, le moteur compile le noyau et le lance avant le dessin', () => {
    const f = windows('lumiere indirecte qui suit le soleil');
    expect(texte(f)).toMatch(/SuitSoleil = true/);
    const s = cs(f);
    expect(s).toMatch(/public sealed class SuiviSoleilHumalis/);
    expect(s).toMatch(/Compiler\.Compile\(source, "suitSoleil", "suit-soleil", "cs_5_0"\)/);
    expect(s).toMatch(/BindFlags\.ShaderResource \| BindFlags\.UnorderedAccess/);
    expect(s).toMatch(/sondes\?\.Suivre\(ctx!, hSuivi/);
    expect(s).toMatch(/Compiler\.Compile\(source, "rayonsSuit", "suit-soleil", "cs_5_0"\)/);
    expect(s).toContain(`Lancer(ctx, rayons, nombre * ${BUDGET_SUIT.ordinateur.rayons});`);
    expect(s).toContain(`total * 12 + ${BUDGET_SUIT.ordinateur.sondes} * ${BUDGET_SUIT.ordinateur.rayons} * 3`);
    expect(s).not.toMatch(/@suitsoleil|@!suitsoleil/);
  });
});
