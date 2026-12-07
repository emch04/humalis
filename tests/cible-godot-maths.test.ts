import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { EXECUTION_GD } from '../src/cibles/godot/execution.js';
import { CONSTANTES_MATHS_GD, motsGD } from '../src/cibles/godot/maths-exactes.js';
import * as M from '../src/cibles/commun/maths-exactes.js';
import { bits, ecrit, corpus, casDuCorpus, corpusPuissance, piresCas, FONCTIONS, type Cas } from './aide-maths-corpus.js';
import { importerProjet } from './aide-godot-jeux.js';

// La cible Godot : les fonctions mathématiques arrondies exactement (décision du responsable, 6 décembre) dans
// humalis.gd. Godot doit rendre, bit pour bit, la copie TypeScript (src/cibles/commun/maths-exactes.ts), elle-même
// comparée à la référence en entiers BigInt (tests/maths-exactes.test.ts) : sur les nombres délicats, les pires cas
// d'arrondi publiés et de grands tirages ; et son chemin lent seul doit rendre la même chose.

const godot = process.env.HUMALIS_GODOT;
const avecGodot = Boolean(godot && existsSync(godot));

const TS: Record<string, (x: number, y: number) => number> = {
  sin: M.sinus, cos: M.cosinus, tan: M.tangente, asin: M.arcSinus, acos: M.arcCosinus, atan: M.arcTangente, exp: M.exponentielle, log: M.logarithme, atan2: M.arcTangente2, pow: M.puissance,
};
const TOUTES = [...FONCTIONS, 'pow'];

describe('cible Godot — les fonctions arrondies exactement dans humalis.gd', () => {
  it('humalis.gd porte les fonctions, la licence de CORE-MATH, et la logique les emploie', () => {
    for (const f of ['sinus_js', 'cosinus_js', 'tangente_js', 'arc_sinus_js', 'arc_cosinus_js', 'arc_tangente_js', 'arc_tangente2_js', 'exp_js', 'log_js', 'puissance_js', '_me_chemin_lent']) expect(EXECUTION_GD).toContain(`static func ${f}(`);
    expect(EXECUTION_GD).toContain('Copyright (c) 2026 Paul Zimmermann and Alexei Sibidanov');
    expect(EXECUTION_GD).toContain('Permission is hereby granted, free of charge');
    expect(EXECUTION_GD).not.toContain('Sun Microsystems');
    expect(EXECUTION_GD).toMatch(/"sinus":\n\t\t\treturn sinus_js\(x\)/);
    expect(EXECUTION_GD).toContain('return log_js(x)');
    expect(EXECUTION_GD).toContain('return puissance_js(x, y)');
  });

  it('chaque constante est écrite par ses bits, ceux du nombre de la copie TypeScript', () => {
    for (const [nom, v] of CONSTANTES_MATHS_GD) expect(EXECUTION_GD, nom).toContain(`static var ${nom} := ${motsGD(v)}`);
    // Aucun nombre décimal de plus de 12 chiffres dans le code des fonctions (Godot lit mal les longs décimaux).
    const debut = EXECUTION_GD.indexOf('# ─── Les fonctions mathématiques arrondies exactement');
    expect(debut).toBeGreaterThan(0);
    expect(EXECUTION_GD.slice(debut)).not.toMatch(/\d\.\d{12,}|\d{13,}\.\d/);
  });
});

/** Le script qui calcule, dans Godot, chaque ligne de entrees.txt (« f x y [lent] », en bits), et en écrit les bits. */
const CALCUL_GD = String.raw`extends SceneTree
const H = preload("res://humalis.gd")
func _lire(t: String) -> float:
	return H._me_mots(t.substr(0, 8).hex_to_int(), t.substr(8, 8).hex_to_int())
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
		var p: PackedStringArray = (ligne as String).split(" ")
		var f: String = p[0]
		var x := _lire(p[1])
		var y := _lire(p[2])
		var r := 0.0
		if p.size() > 3:
			r = H._me_chemin_lent(f, x, y)
		else:
			match f:
				"sin":
					r = H.sinus_js(x)
				"cos":
					r = H.cosinus_js(x)
				"tan":
					r = H.tangente_js(x)
				"asin":
					r = H.arc_sinus_js(x)
				"acos":
					r = H.arc_cosinus_js(x)
				"atan":
					r = H.arc_tangente_js(x)
				"exp":
					r = H.exp_js(x)
				"log":
					r = H.log_js(x)
				"atan2":
					r = H.arc_tangente2_js(x, y)
				"pow":
					r = H.puissance_js(x, y)
		sortie.store_line(_ecrire(r))
	sortie.close()
	quit(0)
`;

/** Calcule les cas dans Godot ; rend, par fonction, les écarts à la copie TypeScript (au plus 8 exemples). */
function calculerDansGodot(cas: Cas[], lent = false): { compte: Record<string, number>; exemples: string[] } {
  const racine = mkdtempSync(join(tmpdir(), 'humalis-godot-maths-'));
  try {
    const dossier = join(racine, 'p');
    const projet = new Map([['project.godot', 'config_version=5\n\n[application]\n\nconfig/name="maths"\n'], ['humalis.gd', EXECUTION_GD]]);
    expect(importerProjet(godot!, projet, dossier)).toBe(0);
    writeFileSync(join(dossier, 'calcul.gd'), CALCUL_GD);
    writeFileSync(join(dossier, 'entrees.txt'), cas.map((c) => `${c.f} ${bits(c.x)} ${bits(c.y)}${lent ? ' lent' : ''}`).join('\n') + '\n');
    const fini = spawnSync(godot!, ['--headless', '--path', dossier, '--quit-after', '10', '-s', 'res://calcul.gd'], { encoding: 'utf8', timeout: 3_000_000 });
    expect(fini.stderr).not.toMatch(/SCRIPT ERROR|ERROR:|WARNING:/);
    expect(fini.status).toBe(0);
    const lignes = readFileSync(join(dossier, 'sorties.txt'), 'utf8').split('\n').filter(Boolean);
    expect(lignes).toHaveLength(cas.length);
    const compte: Record<string, number> = Object.fromEntries(TOUTES.map((f) => [f, 0]));
    const exemples: string[] = [];
    lignes.forEach((r, i) => {
      const c = cas[i]!;
      const attendu = ecrit(lent ? M.cheminLent(c.f, c.x, c.y) : TS[c.f]!(c.x, c.y));
      if (r !== attendu) {
        compte[c.f]!++;
        const deux = c.f === 'atan2' || c.f === 'pow';
        if (exemples.length < 8) exemples.push(`${c.f}(${c.x}${deux ? `, ${c.y}` : ''}) [${bits(c.x)}${deux ? ` ${bits(c.y)}` : ''}] : Godot ${r}, attendu ${attendu}`);
      }
    });
    return { compte, exemples };
  } finally {
    rmSync(racine, { recursive: true, force: true });
  }
}

const zero = () => Object.fromEntries(TOUTES.map((f) => [f, 0]));

describe('cible Godot — humalis.gd rend, bit pour bit, les fonctions arrondies exactement', () => {
  it.skipIf(!avecGodot)('les nombres délicats, les pires cas publiés et 60 000 tirages par fonction ; la puissance', () => {
    const xs = corpus(60_000, 2026);
    const ys = corpus(60_000, 12);
    const { compte, exemples } = calculerDansGodot([...casDuCorpus(xs, ys), ...piresCas(), ...corpusPuissance(30_000, 2026)]);
    expect(exemples).toEqual([]);
    expect(compte).toEqual(zero());
  }, 3_000_000);

  it.skipIf(!avecGodot)('le chemin lent seul : les nombres délicats, des pires cas et des tirages', () => {
    const xs = corpus(1_000, 77).slice(-1_000);
    const ys = corpus(1_000, 78).slice(-1_000);
    const delicats = corpus(0, 5).filter((_, i) => i % 7 === 0);
    const cas = [...casDuCorpus([...xs, ...delicats], [...ys, ...[...delicats].reverse()]), ...piresCas().filter((_, i) => i % 20 === 0), ...corpusPuissance(1_000, 7).filter((_, i) => i % 4 === 0)];
    const { compte, exemples } = calculerDansGodot(cas, true);
    expect(exemples).toEqual([]);
    expect(compte).toEqual(zero());
  }, 3_000_000);

  // Un grand tirage, à la main : HUMALIS_GODOT_MATHS=<nombre de tirages par fonction>.
  it.skipIf(!avecGodot || !process.env.HUMALIS_GODOT_MATHS)('un grand tirage (HUMALIS_GODOT_MATHS)', () => {
    const n = Number(process.env.HUMALIS_GODOT_MATHS);
    const { compte, exemples } = calculerDansGodot(casDuCorpus(corpus(n, 99).slice(-n), corpus(n, 98).slice(-n)));
    expect(exemples).toEqual([]);
    expect(compte).toEqual(zero());
  }, 7_200_000);
});
