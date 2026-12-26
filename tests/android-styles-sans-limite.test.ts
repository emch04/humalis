import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { compiler } from '../src/compilateur.js';
import { compilerCompose, manqueCompose } from './aide-compose.js';

// Une classe Java ne dépasse pas 65 535 constantes. Une fonction par style : avec 18 700 styles, une vraie application ne se
// construisait plus (« Class too large: StylesDessines »).

const produire = (n: number) => {
  const css = Array.from({ length: n }, (_, i) => `.c${i}{padding:${i + 1}px;color:#111111}`).join('') + '@media (max-width:700px){.c0{padding:99px}}@media (max-width:1000px){.c2{margin:7px}}@media (prefers-color-scheme:dark){.c1{color:#eeeeee}}';
  const { application } = compiler(`page "accueil" dessinee pour 1280 par 820 :\n${Array.from({ length: n }, (_, i) => `    texte "T${i}" avec style "c${i}"\n`).join('')}`);
  const { fichiers } = genererProjetAndroid({ ...application!, css: [...application!.css, css] }, { nom: 'essai', source: 'a.humalis' } as never);
  return { fichiers, lire: (nom: string) => String([...fichiers].find(([c]) => c.endsWith(`/${nom}`))![1]) };
};

/** Ce que déclare chaque objet du fichier : le compte de ses fonctions et de ses valeurs. */
const declarations = (kt: string) => Math.max(...kt.split(/^(?:private )?object /m).slice(1).map((o) => o.match(/^ {4}(?:private |internal )?(?:const )?(?:val|var|fun) /gm)?.length ?? 0));

describe('Android : autant de styles que l’application en veut', () => {
  it('aucune classe ne grandit avec le nombre de styles, même au-delà de la limite de Java', () => {
    const petit = produire(3).lire('StylesDessines.kt'), grand = produire(1500).lire('StylesDessines.kt');
    expect(declarations(grand)).toBe(declarations(petit));
    // Les textes vont par paquets : pas de liste sans fin non plus.
    for (const paquet of grand.split(/^private object /m).slice(1)) expect(paquet.match(/^ +"/gm)?.length ?? 0).toBeLessThanOrEqual(400);
  });

  it('chaque élément garde son style, et ce style son écriture ; la largeur et le mode sombre choisissent encore', () => {
    const { fichiers, lire } = produire(900);
    const textes = lire('StylesDessines.kt').split('\n').filter((l) => /^ +"\{/.test(l)).map((l) => JSON.parse(JSON.parse(l.trim().replace(/,$/, '').replaceAll('\\$', '$')) as string) as { pa?: unknown });
    const page = lire('PageAccueil.kt');
    for (const i of [3, 399, 400, 401, 899]) {
      const [, sorte, n] = new RegExp(`StylesDessines\\.([sv])\\((\\d+)\\)[^\\n]*"T${i}"`).exec(page)!;
      expect(sorte).toBe('s');
      expect(JSON.stringify(textes[Number(n)]), `T${i}`).toContain(String(i + 1));
    }
    // T0 change avec la largeur, T1 avec le mode sombre : un choix nommé, écrit en numéros de styles.
    expect(page).toMatch(/StylesDessines\.v\(\d+\)[^\n]*"T0"/);
    expect(page).toMatch(/StylesDessines\.v\(\d+\)[^\n]*"T1"/);
    const choix = lire('StylesDessines.kt').split('\n').filter((l) => /^ +"\d[\d,]*:/.test(l)).map((l) => JSON.parse(l.trim().replace(/,$/, '')) as string);
    const lus = (t: string) => choix[Number(new RegExp(`StylesDessines\\.v\\((\\d+)\\)[^\\n]*"${t}"`).exec(page)![1])]!.split('|').map((x) => x.split(':').map((y) => y.split(',')));
    // De 0 à 700, de 700 à 1000, au-delà : T0 n'a que deux styles, les mêmes en clair et en sombre.
    const [clair, sombre] = lus('T0');
    expect(clair).toEqual(sombre);
    expect(clair![0]).toEqual(['0', '1']);
    expect(clair![1]!.map((n) => JSON.stringify(textes[Number(n.slice(1))]).includes('99'))).toEqual([true, false]);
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
});
