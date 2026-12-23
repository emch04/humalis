/** « @container scroll-state(scrolled: …) » : un élément posé dans l'écran se replie quand la page descend, et revient quand elle remonte. */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { SENS_DU_DEFILEMENT_KT, SENS_DU_DEFILEMENT_SWIFT } from '../src/cibles/commun/sens-du-defilement.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { executerKotlinJvm, outilsJvm } from './aide-kotlin-jvm.js';

/** Un trajet : les hauteurs lues l'une après l'autre, la fin de la page, et le sens attendu après chacune. */
const CAS: [string, number[], number, number[]][] = [
  ['descendre, puis remonter', [0, 20, 60, 200, 195, 190, 100], 1000, [0, 0, 1, 1, 1, 2, 2]],
  ['un tremblement ne change rien', [100, 95, 101, 94, 102], 1000, [1, 1, 1, 1, 1]],
  ['en haut : l’état entier, même après une descente courte', [0, 40, 24], 1000, [0, 1, 2]],
  ['le rebond du haut et celui du bas ne comptent pas', [0, -60, 0, 500, 1000, 1080, 1000], 1000, [0, 0, 0, 1, 1, 1, 1]],
  ['remonter un peu, puis redescendre', [300, 280, 284, 287, 288], 1000, [1, 2, 2, 2, 1]],
  ['une page qui ne défile pas', [0, 30, -30], 0, [0, 0, 0]],
];

describe('le sens du défilement', () => {
  it.skipIf(process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)('Swift', () => {
    const d = mkdtempSync(join(tmpdir(), 'sens-'));
    try {
      writeFileSync(join(d, 'main.swift'), `import Foundation\n${SENS_DU_DEFILEMENT_SWIFT}\n${CAS.map(([, y, fin]) => `do { var s = SensDuDefilementHumalis(); print([${y.join(', ')}].map { (y: CGFloat) -> String in s.lire(y, fin: ${fin}); return "\\(s.sens)" }.joined(separator: " ")) }`).join('\n')}\n`);
      const c = spawnSync('swiftc', ['-Onone', '-module-cache-path', join(d, 'cache'), '-o', join(d, 'essai'), join(d, 'main.swift')], { encoding: 'utf8' });
      expect(c.stderr).toBe('');
      expect(spawnSync(join(d, 'essai'), { encoding: 'utf8' }).stdout.trim().split('\n').map((l, i) => [CAS[i]![0], l])).toEqual(CAS.map(([nom, , , attendu]) => [nom, attendu.join(' ')]));
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 120_000);
  const jvm = outilsJvm();
  it.skipIf('raison' in jvm)('Kotlin', () => {
    const d = mkdtempSync(join(tmpdir(), 'sens-kt-'));
    try {
      writeFileSync(join(d, 'Essai.kt'), `import kotlin.math.max\nimport kotlin.math.min\n${SENS_DU_DEFILEMENT_KT}\nfun main() {\n${CAS.map(([, y, fin]) => `    SensDuDefilement().let { s -> println(listOf(${y.map((v) => v.toFixed(1)).join(', ')}).joinToString(" ") { s.lire(it, ${fin}.0).toString() }) }`).join('\n')}\n}\n`);
      expect(executerKotlinJvm(jvm, d, ['Essai.kt'], 'EssaiKt').trim().split('\n').map((l, i) => [CAS[i]![0], l])).toEqual(CAS.map(([nom, , , attendu]) => [nom, attendu.join(' ')]));
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 180_000);
  it.skipIf('raison' in jvm)('Kotlin : entre deux styles, chaque nombre fait son chemin', () => {
    const d = mkdtempSync(join(tmpdir(), 'entre-kt-'));
    // Une couche de fond s'écrit « c » comme une part : sa couleur reste une couleur, sinon le fond disparaît.
    const fo = [{ c: [0.2, 0.1, 0.1, 1] }];
    const de = { op: 1, la: { p: 140 }, pa: [16, 16, 16, 16], d: 'flex', fo }, vers = { op: 0.5, la: { p: 52 }, ty: { c: 60 }, ec: [0.8, 0.8], pa: [8, 8, 8, 8], d: 'block', fo: [{ c: [0.4, 0.3, 0.1, 1] }] };
    try {
      writeFileSync(join(d, 'Essai.kt'), `import kotlin.math.max\nimport kotlin.math.min\n${SENS_DU_DEFILEMENT_KT}\nfun main() {\n    val de = org.json.JSONObject(${JSON.stringify(JSON.stringify(de))}); val vers = org.json.JSONObject(${JSON.stringify(JSON.stringify(vers))})\n    println(entreStyles(de, vers, 0.5))\n    println(entreStyles(vers, de, 1.0))\n}\n`);
      const [moitie, retour] = executerKotlinJvm(jvm, d, ['Essai.kt'], 'EssaiKt').trim().split('\n').map((l) => JSON.parse(l) as unknown);
      expect(moitie).toEqual({ op: 0.75, la: { p: 96 }, ty: { p: 0, c: 30 }, ec: [0.9, 0.9], pa: [12, 12, 12, 12], d: 'block', fo: [{ c: [expect.closeTo(0.3), expect.closeTo(0.2), 0.1, 1] }] });
      expect(retour).toEqual({ ...de, ty: { p: 0, c: 0 }, ec: [1, 1] });
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 180_000);
});

const SOURCE = `utiliser style "./p.css"

page "accueil" en pleine fenetre dessinee pour 1440 par 900 :
    titre "Bonjour"
    bloc avec style "barre" :
        bouton "Accueil"
`;
const CSS = `html { container-type:scroll-state; }
.barre { position:fixed; left:0; right:0; bottom:0; padding:16px; transform-origin:50% 100%; transition:transform .25s cubic-bezier(.2,0,0,1), opacity .2s; }
@container scroll-state(scrolled: block-end) { .barre { transform:translateY(60%) scale(.8); opacity:.5; padding:8px; } }
.barre { color:#112233; }`;
const produire = (generer: (...a: never[]) => { fichiers: Map<string, unknown> }, css: string) => {
  const { application, diagnostics } = compiler(SOURCE);
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return [...generer(application as never, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./p.css', css]]) } as never).fichiers].map(([c, t]) => [c, String(t)] as const);
};
const tout = (f: (readonly [string, string])[]) => f.map(([, t]) => t).join('\n').replaceAll('\\"', '"');

describe('« @container scroll-state(scrolled: block-end) »', () => {
  it('iPhone et Android : la barre a deux styles, choisis par le sens', () => {
    for (const code of [tout(produire(genererProjetApple as never, CSS)), tout(produire(genererProjetAndroid as never, CSS))]) {
      expect(code).toMatch(/DefilementHumalis\.descend/);
      expect(code).toContain('"ec":[0.8,0.8]');
      expect(code).toContain('"oo":[50,100]');
      expect(code).toContain('"tn":{"d":0.25,"c":[0.2,0,0,1]}');
      expect(code).toContain('"op":0.5');
    }
  });
  it('la règle ne gagne pas en priorité : une règle égale écrite après elle l’emporte', () => {
    const code = tout(produire(genererProjetApple as never, `${CSS}\n.barre { opacity:.9; }`));
    expect(code).not.toContain('"op":0.5');
  });
  it('sans « container-type: scroll-state » sur la page, elle ne vaut jamais, comme dans un navigateur', () => {
    const code = tout(produire(genererProjetApple as never, CSS.replace('html { container-type:scroll-state; }', '')));
    expect(code).not.toMatch(/DefilementHumalis\.descend/);
  });
  it('Windows garde l’état entier', () => expect(tout(produire(genererProjetWindows as never, CSS))).not.toContain('DefilementHumalis.descend'));
});
