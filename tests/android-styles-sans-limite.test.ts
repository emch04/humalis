import { inflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { octetsAEcrire } from '../src/cibles/binaire.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { compiler } from '../src/compilateur.js';
import { compilerCompose, manqueCompose } from './aide-compose.js';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LECTURE_DES_STYLES_KT, TABLE_DES_STYLES_KT } from '../src/cibles/android/styles-par-numero.js';
import { executerKotlinJvm, outilsJvm } from './aide-kotlin-jvm.js';

// Une classe Java ne dépasse pas 65 535 constantes. Une fonction par style : avec 18 700 styles, une vraie application ne se
// construisait plus (« Class too large: StylesDessines »).

const produire = (n: number) => {
  const css = Array.from({ length: n }, (_, i) => `.c${i}{padding:${i + 1}px;color:#111111}`).join('') + '@media (max-width:700px){.c0{padding:99px}}@media (max-width:1000px){.c2{margin:7px}}@media (prefers-color-scheme:dark){.c1{color:#eeeeee}}';
  const { application } = compiler(`page "accueil" dessinee pour 1280 par 820 :\n${Array.from({ length: n }, (_, i) => `    texte "T${i}" avec style "c${i}"\n`).join('')}`);
  const { fichiers } = genererProjetAndroid({ ...application!, css: [...application!.css, css] }, { nom: 'essai', source: 'a.humalis' } as never);
  return { fichiers, lire: (nom: string) => String([...fichiers].find(([c]) => c.endsWith(`/${nom}`))![1]) };
};

/** Les styles puis les choix, tels que l'application les lira dans son fichier compressé. */
const table = (fichiers: ReadonlyMap<string, unknown>) => {
  const octets = Buffer.from(octetsAEcrire(fichiers.get('app/src/main/resources/humalis/styles-dessines.bin') as never) as Uint8Array);
  const [styles, choix, , , blocs] = [0, 4, 8, 12, 16].map((n) => octets.readUInt32LE(n)) as [number, number, number, number, number];
  const fin = (b: number) => 20 + blocs * 4 + (b < 0 ? 0 : octets.readUInt32LE(20 + b * 4));
  const textes = Array.from({ length: blocs }, (_, b) => inflateRawSync(octets.subarray(fin(b - 1), fin(b))).toString().split('\n')).flat();
  return { styles: textes.slice(0, styles).map((l) => JSON.parse(l) as unknown), choix: textes.slice(styles, styles + choix) };
};

/** Ce que déclare chaque objet du fichier : le compte de ses fonctions et de ses valeurs. */
const declarations = (kt: string) => Math.max(...kt.split(/^(?:private )?object /m).slice(1).map((o) => o.match(/^ {4}(?:private |internal )?(?:const )?(?:val|var|fun) /gm)?.length ?? 0));

describe('Android : autant de styles que l’application en veut', () => {
  it('aucune classe ne grandit avec le nombre de styles, même au-delà de la limite de Java', () => {
    const petit = produire(3).lire('StylesDessines.kt'), grand = produire(1500).lire('StylesDessines.kt');
    expect(declarations(grand)).toBeLessThan(40);
    expect(declarations(petit)).toBeLessThan(40);
    // Une grande application n'écrit plus aucun style dans son programme : le même code, quel que soit leur nombre.
    expect(grand).not.toMatch(/^ +"\{/m);
    expect(grand.length).toBe(produire(2500).lire('StylesDessines.kt').length);
    expect(petit).toMatch(/^ +"\{/m);
    expect([...produire(3).fichiers.keys()].some((c) => c.endsWith('.bin'))).toBe(false);
  });

  it('chaque élément garde son style, et ce style son écriture ; la largeur et le mode sombre choisissent encore', () => {
    const { fichiers, lire } = produire(900);
    const { styles: textes, choix } = table(fichiers);
    const page = lire('PageAccueil.kt');
    for (const i of [3, 399, 400, 401, 899]) {
      const [, sorte, n] = new RegExp(`StylesDessines\\.([sv])\\((\\d+)\\)[^\\n]*"T${i}"`).exec(page)!;
      expect(sorte).toBe('s');
      expect(JSON.stringify(textes[Number(n)]), `T${i}`).toContain(String(i + 1));
    }
    // T0 change avec la largeur, T1 avec le mode sombre : un choix nommé, écrit en numéros de styles.
    expect(page).toMatch(/StylesDessines\.v\(\d+\)[^\n]*"T0"/);
    expect(page).toMatch(/StylesDessines\.v\(\d+\)[^\n]*"T1"/);
    const lus = (t: string) => choix[Number(new RegExp(`StylesDessines\\.v\\((\\d+)\\)[^\\n]*"${t}"`).exec(page)![1])]!.split('|').map((x) => x.split(':').map((y) => y.split(',')));
    // De 0 à 700, de 700 à 1000, au-delà : T0 n'a que deux styles, les mêmes en clair et en sombre.
    const [clair, sombre] = lus('T0');
    expect(clair).toEqual(sombre);
    expect(clair![0]).toEqual(['0', '1']);
    expect(clair![1]!.map((n) => JSON.stringify(textes[Number(n)]).includes('99'))).toEqual([true, false]);
    expect(lus('T1').map(([, styles]) => styles!.length)).toEqual([1, 1]);
    expect(lus('T1')[0]).not.toEqual(lus('T1')[1]);
    // Aucun ancien nom ne reste.
    for (const [c, t] of fichiers) if (c.endsWith('.kt')) expect(String(t), c).not.toMatch(/StylesDessines\.[sv]\d/);
  });

  it('le processus de Gradle a la même pile que le démon de Kotlin : sa seconde tentative ne déborde pas', () => {
    const reglages = String([...produire(1).fichiers].find(([c]) => c === 'gradle.properties')![1]);
    const pile = (cle: string) => new RegExp(`^${cle}=.*(-Xss\\d+m)`, 'm').exec(reglages)?.[1];
    expect(pile('org\\.gradle\\.jvmargs')).toBe(pile('kotlin\\.daemon\\.jvmargs'));
    expect(pile('kotlin\\.daemon\\.jvmargs')).toBe('-Xss32m');
  });

  it.skipIf(manqueCompose() !== null)('le Kotlin produit se compile', () => {
    const r = compilerCompose(produire(850).fichiers as never);
    expect(r).toEqual([]);
  }, 600_000);

  const jvm = outilsJvm();
  it.skipIf('raison' in jvm)('un fichier de styles absent, coupé ou abîmé laisse les pages s’ouvrir, sans leurs styles', () => {
    if ('raison' in jvm) return;
    const bon = Buffer.from(octetsAEcrire(produire(900).fichiers.get('app/src/main/resources/humalis/styles-dessines.bin') as never) as Uint8Array);
    const abime = Buffer.from(bon); abime.fill(0xff, abime.length - 2000);
    const cas = { bon, absent: undefined, vide: Buffer.alloc(0), coupe: bon.subarray(0, bon.length - 3000), abime } as const;
    const d = mkdtempSync(join(tmpdir(), 'humalis-styles-abimes-'));
    try {
      writeFileSync(join(d, 'Log.kt'), 'package android.util\nobject Log { fun e(a: String, b: String, c: Throwable? = null): Int { println("journal"); return 0 } }\n');
      const corps = (nom: string) => `object Dessin${nom} { fun choixHumalis(c: ChoixDessin): StyleDessine = StyleDessine.lire(c.texte) }
${TABLE_DES_STYLES_KT.replaceAll('TableDesStyles', `Table${nom}`).replace('"/humalis/styles-dessines.bin"', `"/${nom}.bin"`)}
object Styles${nom} {
${LECTURE_DES_STYLES_KT.join('\n').replaceAll('TableDesStyles', `Table${nom}`).replaceAll('Dessin.choixHumalis', `Dessin${nom}.choixHumalis`)}
}`;
      writeFileSync(join(d, 'Essai.kt'), `class StyleDessine(val texte: String) { companion object { fun lire(t: String): StyleDessine { require(t.isNotEmpty()); return StyleDessine(t) } } }
class ChoixDessin(val texte: String) { companion object { fun lire(t: String): ChoixDessin { require(t.isNotEmpty()); return ChoixDessin(t) } } }
${Object.keys(cas).map(corps).join('\n')}
fun main() {
${Object.keys(cas).map((n) => `    println("${n} " + listOf(Styles${n}.s(0), Styles${n}.s(850), Styles${n}.v(0), Styles${n}.j(0, 0)).joinToString(" ") { if (it.texte == "{\\"d\\":\\"block\\"}") "sans" else "dessine" })`).join('\n')}
}
`);
      mkdirSync(join(d, 'fichiers'));
      for (const [n, o] of Object.entries(cas)) if (o) writeFileSync(join(d, 'fichiers', `${n}.bin`), o);
      const lignes = executerKotlinJvm({ ...jvm, dependances: [...jvm.dependances, join(d, 'fichiers')] } as never, d, ['Log.kt', 'Essai.kt'], 'EssaiKt').trim().split('\n').filter((l) => l !== 'journal');
      expect(lignes[0]).toMatch(/^bon dessine dessine dessine sans$/);
      expect(lignes.slice(1, 3)).toEqual(['absent sans sans sans sans', 'vide sans sans sans sans']);
      expect(lignes[3]).toMatch(/^coupe dessine .*sans/);
      expect(lignes[4]).toMatch(/^abime dessine .*sans/);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 200_000);
});
