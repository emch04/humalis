import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CONSTANTES_FDLIBM } from '../src/cibles/godot/fdlibm.js';
import { EXECUTION_GD } from '../src/cibles/godot/execution.js';
import * as F from './aide-fdlibm.js';
import { importerProjet } from './aide-godot-jeux.js';

// La cible Godot, étape G5 (plan 2026-12-06-cibles-moteurs, décision 5 de G4) : les fonctions mathématiques de V8
// (fdlibm) dans humalis.gd, pour que les jeux qui tournent ou oscillent restent identiques au moteur de Humalis.
// Les essais comparent, bit pour bit, ce que rend Godot à la copie stricte de fdlibm exécutée dans Node
// (tests/aide-fdlibm.ts) sur de grands corpus : des tirages au hasard (une graine fixe) et les angles délicats.

const godot = process.env.HUMALIS_GODOT;
const avecGodot = Boolean(godot && existsSync(godot));

const vue = new DataView(new ArrayBuffer(8));
/** Les 64 bits d'un nombre, en hexadécimal (mot haut, puis mot bas). */
const bits = (x: number) => (vue.setFloat64(0, x), vue.getUint32(0).toString(16).padStart(8, '0') + vue.getUint32(4).toString(16).padStart(8, '0'));
/** Un NaN s'écrit d'une seule façon : JavaScript ne distingue pas leurs bits. */
const ecrit = (x: number) => (Number.isNaN(x) ? 'nan' : bits(x));

/** Un tirage au hasard reproductible (mulberry32). */
function hasard(graine: number): () => number {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Les angles et les nombres délicats : multiples de 90° et de π/2, très grands, très petits, négatifs, bornes. */
function delicats(): number[] {
  const l: number[] = [0, -0, Infinity, -Infinity, NaN, Number.MIN_VALUE, -Number.MIN_VALUE, Number.MAX_VALUE, -Number.MAX_VALUE, 2.2250738585072014e-308, 1, -1, 0.5, -0.5, 2, 1e-300, 1e300, -1e300, 2 ** -27, 2 ** -28, 2 ** -54, 2 ** 52, 2 ** 53, 2 ** 1023];
  const RAD = Math.PI / 180;
  for (let k = -1440; k <= 1440; k++) {
    l.push(k * RAD, (k * 90) * RAD, ((k * 90) * RAD) / 2, (k * 90 * RAD) * 0.5, (k * Math.PI) / 2, (k * Math.PI) / 4, k * Math.PI, k);
  }
  for (const p of [1e5, 1e8, 1e10, 1e15, 1e20, 1e22, 1e50, 1e100, 1e200, 1e308]) for (const s of [1, -1]) l.push(s * p, s * p * Math.PI);
  // Autour des bornes des réductions (π/4, 3π/4, 2^19·π/2, 2^20·π/2) et de exp (709,78…, -745,13…).
  for (const b of [Math.PI / 4, (3 * Math.PI) / 4, 2 ** 19 * (Math.PI / 2), 2 ** 20 * (Math.PI / 2), 709.782712893384, -745.1332191019411, 0.5 * Math.LN2, 1.5 * Math.LN2]) {
    let x = b;
    for (let i = 0; i < 20; i++) { l.push(x, -x); x = nextUp(x); }
  }
  return l;
}

function nextUp(x: number): number {
  vue.setFloat64(0, x);
  const b = vue.getBigUint64(0) + 1n;
  vue.setBigUint64(0, b);
  return vue.getFloat64(0);
}

/** Le corpus : des angles de jeu (degrés convertis, petits et grands), des nombres de tous ordres, des bits au hasard. */
function corpus(n: number, graine: number): number[] {
  const a = hasard(graine);
  const l = delicats();
  for (let i = 0; i < n; i++) {
    switch (i % 5) {
      case 0: l.push((a() - 0.5) * 720 * (Math.PI / 180)); break;
      case 1: l.push((a() - 0.5) * 40); break;
      case 2: l.push((a() - 0.5) * 2.2); break;
      case 3: l.push((a() - 0.5) * 10 ** (a() * 40 - 20)); break;
      default: {
        vue.setUint32(0, (a() * 2 ** 32) >>> 0);
        vue.setUint32(4, (a() * 2 ** 32) >>> 0);
        l.push(vue.getFloat64(0));
      }
    }
  }
  return l;
}

type Fonction = 'sinus' | 'cosinus' | 'tangente' | 'arc_sinus' | 'arc_cosinus' | 'arc_tangente' | 'exp' | 'log' | 'arc_tangente2';
const REFERENCES: Record<Fonction, (x: number, y: number) => number> = {
  sinus: (x) => F.sin(x), cosinus: (x) => F.cos(x), tangente: (x) => F.tan(x), arc_sinus: (x) => F.asin(x), arc_cosinus: (x) => F.acos(x),
  arc_tangente: (x) => F.atan(x), exp: (x) => F.exp(x), log: (x) => F.log(x), arc_tangente2: (x, y) => F.atan2(y, x),
};
const NODE: Record<Fonction, (x: number, y: number) => number> = {
  sinus: Math.sin, cosinus: Math.cos, tangente: Math.tan, arc_sinus: Math.asin, arc_cosinus: Math.acos, arc_tangente: Math.atan, exp: Math.exp, log: Math.log, arc_tangente2: (x, y) => Math.atan2(y, x),
};

describe('cible Godot — les fonctions mathématiques de V8 (fdlibm) : les constantes', () => {
  it('chaque constante, écrite par ses bits, vaut l’écriture décimale que donne fdlibm', () => {
    for (const [nom, haut, bas, decimale] of CONSTANTES_FDLIBM) expect(F.mots(haut, bas), nom).toBe(Number(decimale));
  });

  it('humalis.gd porte les fonctions, la licence de fdlibm, et la logique les emploie', () => {
    for (const f of ['sinus_js', 'cosinus_js', 'tangente_js', 'arc_sinus_js', 'arc_cosinus_js', 'arc_tangente_js', 'arc_tangente2_js', 'exp_js', 'log_js', 'puissance_js']) expect(EXECUTION_GD).toContain(`static func ${f}(`);
    expect(EXECUTION_GD).toContain('Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.');
    expect(EXECUTION_GD).toContain('is preserved.');
    expect(EXECUTION_GD).toMatch(/"sinus":\n\t\t\treturn sinus_js\(x\)/);
    expect(EXECUTION_GD).toContain('return log_js(x)');
    expect(EXECUTION_GD).toContain('return puissance_js(x, y)');
  });
});

describe('cible Godot — la copie stricte de fdlibm, et Math de Node', () => {
  // Node compile fdlibm avec ses options ; sur un processeur qui fusionne multiplications et additions (FMA), son
  // résultat peut différer d'un bit de la copie stricte. Jamais de plus d'un bit, et rarement.
  it('la copie stricte s’écarte de Math de Node d’au plus un bit, sur moins de 2 % des tirages', () => {
    const xs = corpus(50_000, 7);
    const ys = corpus(50_000, 11);
    for (const nom of Object.keys(REFERENCES) as Fonction[]) {
      let ecarts = 0;
      for (let i = 0; i < xs.length; i++) {
        const a = REFERENCES[nom](xs[i]!, ys[i]!);
        const b = NODE[nom](xs[i]!, ys[i]!);
        if (Object.is(a, b) || (Number.isNaN(a) && Number.isNaN(b))) continue;
        ecarts++;
        vue.setFloat64(0, a);
        const ua = vue.getBigInt64(0);
        vue.setFloat64(0, b);
        expect(Number(ua - vue.getBigInt64(0)) ** 2, `${nom}(${xs[i]}) : ${a} et ${b}`).toBe(1);
      }
      expect(ecarts / xs.length, nom).toBeLessThan(0.02);
    }
  });
});

/** Le script qui calcule chaque fonction de humalis.gd sur les nombres de entrees.txt (leurs bits), et écrit les bits rendus. */
const CALCUL_GD = String.raw`extends SceneTree
const H = preload("res://humalis.gd")
func _lire(t: String) -> float:
	return H._fd_mots(t.substr(0, 8).hex_to_int(), t.substr(8, 8).hex_to_int())
func _ecrire(x: float) -> String:
	if is_nan(x):
		return "nan"
	var o := PackedByteArray([0, 0, 0, 0, 0, 0, 0, 0])
	o.encode_double(0, x)
	return "%08x%08x" % [o.decode_u32(4), o.decode_u32(0)]
func _initialize() -> void:
	var lignes := FileAccess.get_file_as_string("res://entrees.txt").split("\n", false)
	var sortie := FileAccess.open("res://sorties.txt", FileAccess.WRITE)
	for ligne in lignes:
		var p := ligne.split(" ")
		var x := _lire(p[0])
		var y := _lire(p[1])
		sortie.store_line(" ".join([_ecrire(H.sinus_js(x)), _ecrire(H.cosinus_js(x)), _ecrire(H.tangente_js(x)), _ecrire(H.arc_sinus_js(x)), _ecrire(H.arc_cosinus_js(x)), _ecrire(H.arc_tangente_js(x)), _ecrire(H.exp_js(x)), _ecrire(H.log_js(x)), _ecrire(H.arc_tangente2_js(y, x))]))
	sortie.close()
	quit(0)
`;
const ORDRE: Fonction[] = ['sinus', 'cosinus', 'tangente', 'arc_sinus', 'arc_cosinus', 'arc_tangente', 'exp', 'log', 'arc_tangente2'];

/** Calcule le corpus dans Godot ; rend, par fonction, les écarts à la copie stricte (au plus 5 exemples). */
function calculerDansGodot(xs: number[], ys: number[]): { compte: Record<string, number>; exemples: string[] } {
  const racine = mkdtempSync(join(tmpdir(), 'humalis-godot-maths-'));
  try {
    const dossier = join(racine, 'p');
    const projet = new Map([['project.godot', 'config_version=5\n\n[application]\n\nconfig/name="maths"\n'], ['humalis.gd', EXECUTION_GD]]);
    expect(importerProjet(godot!, projet, dossier)).toBe(0);
    writeFileSync(join(dossier, 'calcul.gd'), CALCUL_GD);
    writeFileSync(join(dossier, 'entrees.txt'), xs.map((x, i) => `${bits(x)} ${bits(ys[i]!)}`).join('\n') + '\n');
    const fini = spawnSync(godot!, ['--headless', '--path', dossier, '--quit-after', '10', '-s', 'res://calcul.gd'], { encoding: 'utf8', timeout: 1_200_000 });
    expect(fini.stderr).not.toMatch(/SCRIPT ERROR|ERROR:|WARNING:/);
    expect(fini.status).toBe(0);
    const lignes = readFileSync(join(dossier, 'sorties.txt'), 'utf8').split('\n').filter(Boolean);
    expect(lignes).toHaveLength(xs.length);
    const compte: Record<string, number> = Object.fromEntries(ORDRE.map((f) => [f, 0]));
    const exemples: string[] = [];
    lignes.forEach((l, i) => {
      l.split(' ').forEach((r, k) => {
        const f = ORDRE[k]!;
        const attendu = ecrit(REFERENCES[f](xs[i]!, ys[i]!));
        if (r !== attendu) {
          compte[f]!++;
          if (exemples.length < 5) exemples.push(`${f}(${xs[i]}${f === 'arc_tangente2' ? `, ${ys[i]}` : ''}) : Godot ${r}, attendu ${attendu}`);
        }
      });
    });
    return { compte, exemples };
  } finally {
    rmSync(racine, { recursive: true, force: true });
  }
}

describe('cible Godot — humalis.gd rend, bit pour bit, la copie stricte de fdlibm', () => {
  it.skipIf(!avecGodot)('sinus, cosinus, tangente, leurs inverses, exponentielle, logarithme : les angles délicats et 60 000 tirages', () => {
    const xs = corpus(60_000, 2026);
    const ys = corpus(60_000, 12);
    const { compte, exemples } = calculerDansGodot(xs, ys);
    expect(exemples).toEqual([]);
    expect(Object.values(compte).every((n) => n === 0)).toBe(true);
  }, 1_200_000);

  // Un grand tirage, à la main : HUMALIS_GODOT_MATHS=<nombre de tirages>.
  it.skipIf(!avecGodot || !process.env.HUMALIS_GODOT_MATHS)('un grand tirage (HUMALIS_GODOT_MATHS)', () => {
    const n = Number(process.env.HUMALIS_GODOT_MATHS);
    const { compte, exemples } = calculerDansGodot(corpus(n, 99), corpus(n, 98));
    expect(exemples).toEqual([]);
    expect(compte).toEqual(Object.fromEntries(ORDRE.map((f) => [f, 0])));
  }, 3_600_000);
});
