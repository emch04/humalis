import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { EXECUTION_GD } from '../src/cibles/godot/execution.js';
import * as R from './aide-precision.js';
import { tablesMaths } from './aide-tables-maths.js';
import { importerProjet } from './aide-godot-jeux.js';

// La cible Godot : les fonctions mathématiques de humalis.gd arrondies exactement (décision du responsable du
// 7 décembre, le choix « B ») — sinus, cosinus, tangente, arc sinus, arc cosinus, arc tangente, atan2, exponentielle,
// logarithme. La vérité des essais est la référence en haute précision (tests/aide-precision.ts : des grands nombres
// de 400 bits), elle-même vérifiée ici contre des valeurs calculées avec mpmath sur 1 000 bits. Les essais qui lancent
// Godot comparent, bit pour bit, les angles délicats, des tirages au hasard, des pires cas publiés par CORE-MATH, et le
// calcul lent seul.

const godot = process.env.HUMALIS_GODOT;
const avecGodot = Boolean(godot && existsSync(godot));

const vue = new DataView(new ArrayBuffer(8));
/** Les 64 bits d'un nombre (mot haut, puis mot bas) ; un NaN s'écrit d'une seule façon. */
const bits = (x: number) => (Number.isNaN(x) ? 'nan' : R.bitsDe(x));
const lit = (h: string) => (vue.setBigUint64(0, BigInt('0x' + h)), vue.getFloat64(0));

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

/** Les angles et les nombres délicats : multiples de 1°, de 90° et de π/2, très grands, très petits, négatifs, bornes. */
function delicats(): number[] {
  const l: number[] = [0, -0, Infinity, -Infinity, NaN, Number.MIN_VALUE, -Number.MIN_VALUE, Number.MAX_VALUE, -Number.MAX_VALUE, 2.2250738585072014e-308, 1, -1, 0.5, -0.5, 2, 1e-300, 1e300, -1e300, 2 ** -27, 2 ** -26, 2 ** -54, -(2 ** -54), 2 ** 20, 2 ** 52, 2 ** 1023, 709.782712893384, -745.1332191019411, 0.9999999999999999, 1.0000000000000002];
  const RAD = Math.PI / 180;
  for (let k = -400; k <= 400; k++) l.push(k * RAD);
  for (let k = -24; k <= 24; k++) l.push((k * 90) * RAD, ((k * 90) * RAD) / 2, (k * Math.PI) / 2, (k * Math.PI) / 4, k * Math.PI);
  for (const p of [1e5, 1e10, 1e15, 1e22, 1e100, 1e308]) l.push(p, -p);
  return l;
}

function corpus(n: number, graine: number): number[] {
  const a = hasard(graine);
  const l = delicats();
  for (let i = 0; i < n; i++) {
    switch (i % 5) {
      case 0: l.push((a() - 0.5) * 720 * (Math.PI / 180)); break;
      case 1: l.push((a() - 0.5) * 40); break;
      case 2: l.push((a() - 0.5) * 2.2); break;
      case 3: l.push((a() - 0.5) * 10 ** (a() * 40 - 20)); break;
      default:
        vue.setUint32(0, (a() * 2 ** 32) >>> 0);
        vue.setUint32(4, (a() * 2 ** 32) >>> 0);
        l.push(vue.getFloat64(0));
    }
  }
  return l;
}

type Fonction = 'sin' | 'cos' | 'tan' | 'asin' | 'acos' | 'atan' | 'exp' | 'log' | 'atan2';
const ORDRE: Fonction[] = ['sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'exp', 'log', 'atan2'];
const reference = (f: Fonction, x: number, y: number) => (f === 'atan2' ? R.atan2(y, x) : R[f](x));

/** Des valeurs calculées avec mpmath sur 1 000 bits (des sous-normaux comptés en unités de 2^-1074). */
const MPMATH: Record<Fonction, string[][]> = {"sin": [["3ff0000000000000", "3feaed548f090cee"], ["4480f0cf064dd592", "bfeb453ab76bf397"], ["400921fb54442d18", "3ca1a62633145c07"], ["3ff921fb54442d18", "3ff0000000000000"]], "cos": [["3ff0000000000000", "3fe14a280fb5068c"], ["4480f0cf064dd592", "3fe0be2cef01c8f4"], ["3ff921fb54442d18", "3c91a62633145c07"], ["4059000000000000", "3feb981dbf665fdf"]], "tan": [["3ff0000000000000", "3ff8eb245cbee3a6"], ["3ff921fb54442d18", "434d02967c31cdb5"], ["4202a05f20000000", "bfe1de000f443f50"], ["bfe0000000000000", "bfe17b4f5bf3474a"]], "asin": [["3fe0000000000000", "3fe0c152382d7366"], ["bfefff2e48e8a71e", "bff8e80e1a01556a"], ["3ee4f8b588e368f1", "3ee4f8b588e4e940"], ["3fe6a09e667f3bcd", "3fe921fb54442d19"]], "acos": [["3fe0000000000000", "3ff0c152382d7366"], ["bfefff2e48e8a71e", "40090504b722c141"], ["3feffffffaa19c47", "3f228950343cef55"], ["3ddb7cdfd9d7bdbb", "3ff921fb543d4de0"]], "atan": [["3ff0000000000000", "3fe921fb54442d18"], ["bff1891c5999999a", "bfea98d487273587"], ["4202a05f20000000", "3ff921fb543d4de0"], ["3fb999999999999a", "3fb983e282e2cc4d"]], "exp": [["3ff0000000000000", "4005bf0a8b145769"], ["bff0000000000000", "3fd78b56362cef38"], ["4086280000000000", "7fdd422d2be5dc9b"], ["c086a450e9b6618f", "000000001a2e517d"]], "log": [["4000000000000000", "3fe62e42fefa39ef"], ["3fe0000000000000", "bfe62e42fefa39ef"], ["01a56e1fc2f8f359", "c085963447f87fb5"], ["0000000000000001", "c0874385446d71c3"]], "atan2": [["3ff0000000000000", "bff0000000000000", "4002d97c7f3321d2"], ["c004000000000000", "3fd3333333333333", "bff738cd060d0db1"], ["01a56e1fc2f8f359", "7e37e43c8800759c", "0000000000000000"], ["4008000000000000", "4010000000000000", "3fe4978fa3269ee1"]]};

/** Des pires cas pour l'arrondi, publiés par CORE-MATH (Inria, licence MIT ; src/binary64/<fonction>/<fonction>.wc) : la
 * valeur exacte y frôle un milieu entre deux nombres de 64 bits. Douze par fonction (atan2 : y puis x), en bits. */
const PIRES_CAS: Record<Fonction, (string | string[])[]> = {"exp": ["40862e42fefa39ef", "c086d96e1e45df32", "bf3721825874b49e", "bf31fc50695dc13e", "bf31fbdbe3c6ce3d", "bf36fdf8e52fedeb", "bf3841abaa991291", "bf36f5fc1682354a", "be87296728077396", "3d5b77fffffffa1a", "3ef9bc47f3d72c14", "bd0e600000000044"], "log": ["3ffa6ae5142326b5", "29c6c34e1edb44be", "1ebbbc21ec28fc00", "139ca63ce3f29f08", "0875fa896da6c59c", "42badeb8144000bc", "4e03d9a5528ebc4d", "5912a921553b51b2", "6426614882cd904c", "6f023cf5466f0de4", "7a0093cfd2523a60", "3a104449bdcf059e"], "sin": ["400005023d32fee5", "5c7b77d8821e9226", "524075a4c30b18a3", "4833787cbb9965c8", "658dbe47aad28c4e", "6f93cbe111237c30", "799cda75d21d60b7", "3f7c5cd967707deb", "41941b06f8796de0", "3ef969a166748b79", "3fc621394bffce7b", "41aadf8016638a02"], "cos": ["3f30009effd4beda", "7cd915704dd7175b", "77372aa37852cae4", "71a8e36d644e1304", "6c13e45c1fe918d3", "667677893d672d8c", "60e5cd144ad39a09", "5b211631b3238f96", "54fde3bec9ad67c7", "4f56d2df3df91172", "49c3cf83f81fd6b5", "4414a63505697fae"], "tan": ["3f40004b89dcb553", "7c93107582b581d5", "7811177f03ea30f7", "7134e73f300b9c25", "6ba41f580d2250b2", "65fcb3412a3342e5", "606c35cf65ab90a1", "5b01f89826188018", "5553435bedc4c121", "4fd550bd0a68b25f", "4a59807f3c76dd75", "444865d0b3db46a0"], "atan": ["3f5000321dec01a8", "3fa2d6b3d4ca482c", "3e861246d6ad9b0e", "3f292a69b2dfb76c", "3f7c59fd90b1cdf7", "401f42de4ae38b49", "42167cdf6a686c19", "414603abfaa1fd99", "3f77e5270227fc8b", "411c78de793ae8eb", "41e1c7f4db8cf339", "42b8203da0413bbc"], "asin": ["3f8fffffffffffff", "3e99c1d1c006a75f", "3fb1c5329a450031", "3fb1cb60801d6fbf", "3fb1cf285f7f367d", "3fb1d2ee424b0fc6", "3fb1d6ee379e328f", "3fb1d856344e3b23", "3fb1dc1a37785999", "3fb1e12843897dcc", "3fb1e6265bb2b66c", "3fb1e91694448e81"], "acos": ["3feffffffffffdc0", "3f7d16a1bafd71e3", "3ec4dbd4e435b399", "3d3b0b9676733ae8", "3c8cb3b399d74fe4", "3cfc469898cc5159", "3e692c3d478d312f", "3f1b29f0b8aa6863", "3fd70012c036e0c1", "bd021cb3b399d73a", "be9ee1dbd68e58a7", "bf326ed27e1aa724"], "atan2": [["7ff8000000000000", "7ff8000000000000"], ["432e95bd40454be0", "4329dfc0c056c872"], ["43109c51030e1214", "4317246daec02898"], ["434f07f1d9c19daf", "4343ef5b77f094dc"], ["43386a9aee68f597", "4345d2c2957d1750"], ["4326ec0099a00cba", "4330329650f40f2c"], ["433a1bcebdd73706", "433a3c729b523a5f"], ["43330422a6fb772a", "433f2fb569198b0b"], ["43360ba42ca85211", "433eb42798afb3a6"], ["4321940348a566a6", "4328955c7a662bf2"], ["433c0c0276793f39", "433d4bf4e1043d4e"], ["1b80000000000001", "5cc0000000000000"]]};

describe('cible Godot — les fonctions mathématiques arrondies exactement : la référence et les tables', () => {
  it('la référence en haute précision rend les valeurs de mpmath (1 000 bits)', () => {
    for (const f of ORDRE) {
      for (const v of MPMATH[f]) {
        const attendu = v.at(-1)!;
        const obtenu = f === 'atan2' ? R.atan2(lit(v[0]!), lit(v[1]!)) : R[f](lit(v[0]!));
        expect(bits(obtenu), `${f}(${v.slice(0, -1).map(lit).join(', ')})`).toBe(attendu);
      }
    }
  }, 120_000);

  it('les tables de humalis.gd sont celles que la référence calcule', () => {
    expect(readFileSync(new URL('../src/cibles/godot/maths-tables.ts', import.meta.url), 'utf8')).toBe(tablesMaths());
  }, 120_000);

  it('humalis.gd porte les fonctions, cite CORE-MATH et sa licence, et la logique les emploie', () => {
    for (const f of ['sinus_js', 'cosinus_js', 'tangente_js', 'arc_sinus_js', 'arc_cosinus_js', 'arc_tangente_js', 'arc_tangente2_js', 'exp_js', 'log_js', 'puissance_js']) expect(EXECUTION_GD).toContain(`static func ${f}(`);
    expect(EXECUTION_GD).toContain('CORE-MATH (Inria, licence MIT)');
    expect(EXECUTION_GD).toMatch(/"sinus":\n\t\t\treturn sinus_js\(x\)/);
    expect(EXECUTION_GD).toContain('return log_js(x)');
    expect(EXECUTION_GD).toContain('return puissance_js(x, y)');
  });
});

/** Le script qui calcule les neuf fonctions de humalis.gd sur les nombres de entrees.txt (leurs bits). */
const CALCUL_GD = String.raw`extends SceneTree
const H = preload("res://humalis.gd")
func _lire(t: String) -> float:
	return H._mx_mots(t.substr(0, 8).hex_to_int(), t.substr(8, 8).hex_to_int())
func _ecrire(x: float) -> String:
	if is_nan(x):
		return "nan"
	var o := PackedByteArray([0, 0, 0, 0, 0, 0, 0, 0])
	o.encode_double(0, x)
	return "%08x%08x" % [o.decode_u32(4), o.decode_u32(0)]
func _initialize() -> void:
	H.toujours_lent = FileAccess.file_exists("res://lent")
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

/** Calcule les neuf fonctions dans Godot ; rend les écarts à la référence (au plus 5 exemples). */
function calculerDansGodot(xs: number[], ys: number[], lent = false, seules?: Fonction[]): { compte: Record<string, number>; exemples: string[] } {
  const racine = mkdtempSync(join(tmpdir(), 'humalis-godot-maths-'));
  try {
    const dossier = join(racine, 'p');
    const projet = new Map([['project.godot', 'config_version=5\n\n[application]\n\nconfig/name="maths"\n'], ['humalis.gd', EXECUTION_GD]]);
    expect(importerProjet(godot!, projet, dossier)).toBe(0);
    writeFileSync(join(dossier, 'calcul.gd'), CALCUL_GD);
    if (lent) writeFileSync(join(dossier, 'lent'), '');
    writeFileSync(join(dossier, 'entrees.txt'), xs.map((x, i) => `${R.bitsDe(x)} ${R.bitsDe(ys[i]!)}`).join('\n') + '\n');
    const fini = spawnSync(godot!, ['--headless', '--path', dossier, '--quit-after', '10', '-s', 'res://calcul.gd'], { encoding: 'utf8', timeout: 3_000_000 });
    expect(fini.stderr).not.toMatch(/SCRIPT ERROR|ERROR:|WARNING:/);
    expect(fini.status).toBe(0);
    const lignes = readFileSync(join(dossier, 'sorties.txt'), 'utf8').split('\n').filter(Boolean);
    expect(lignes).toHaveLength(xs.length);
    const compte: Record<string, number> = Object.fromEntries(ORDRE.map((f) => [f, 0]));
    const exemples: string[] = [];
    lignes.forEach((l, i) => {
      l.split(' ').forEach((r, k) => {
        const f = ORDRE[k]!;
        if (seules && !seules.includes(f)) return;
        const attendu = bits(reference(f, xs[i]!, ys[i]!));
        if (r !== attendu) {
          compte[f]!++;
          if (exemples.length < 5) exemples.push(`${f}(${xs[i]}${f === 'atan2' ? `, y = ${ys[i]}` : ''}) : Godot ${r}, attendu ${attendu}`);
        }
      });
    });
    return { compte, exemples };
  } finally {
    rmSync(racine, { recursive: true, force: true });
  }
}

describe('cible Godot — humalis.gd rend, bit pour bit, la valeur exacte arrondie', () => {
  it.skipIf(!avecGodot)('les neuf fonctions : les angles délicats et 1 500 tirages', () => {
    const xs = corpus(1500, 2026);
    const ys = corpus(1500, 12);
    const { compte, exemples } = calculerDansGodot(xs, ys);
    expect(exemples).toEqual([]);
    expect(Object.values(compte).every((n) => n === 0)).toBe(true);
  }, 3_000_000);

  it.skipIf(!avecGodot)('des pires cas publiés par CORE-MATH : le test d’arrondi les envoie au calcul lent, qui tranche', () => {
    for (const f of ORDRE) {
      const cas = PIRES_CAS[f];
      const xs = cas.map((c) => (f === 'atan2' ? lit((c as string[])[1]!) : lit(c as string)));
      const ys = cas.map((c) => (f === 'atan2' ? lit((c as string[])[0]!) : 1));
      const { exemples } = calculerDansGodot(xs, ys, false, [f]);
      expect(exemples, f).toEqual([]);
    }
  }, 3_000_000);

  it.skipIf(!avecGodot)('le calcul lent seul (forcé) : 120 entrées, les neuf fonctions', () => {
    const xs = corpus(120, 7).filter((_, i) => i % 7 === 0).slice(0, 120);
    const ys = corpus(120, 8).filter((_, i) => i % 7 === 0).slice(0, 120);
    const { exemples } = calculerDansGodot(xs, ys, true);
    expect(exemples).toEqual([]);
  }, 3_000_000);

  // Un grand tirage, à la main : HUMALIS_GODOT_MATHS=<nombre de tirages>.
  it.skipIf(!avecGodot || !process.env.HUMALIS_GODOT_MATHS)('un grand tirage (HUMALIS_GODOT_MATHS)', () => {
    const n = Number(process.env.HUMALIS_GODOT_MATHS);
    const { compte, exemples } = calculerDansGodot(corpus(n, 99), corpus(n, 98));
    expect(exemples).toEqual([]);
    expect(compte).toEqual(Object.fromEntries(ORDRE.map((f) => [f, 0])));
  }, 3_600_000);
});
