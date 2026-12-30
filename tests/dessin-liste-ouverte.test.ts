/** Pages dessinées : la liste ouverte suit le CSS de « option » et de « option:checked » sur Android et Windows ; Mac et iPhone gardent le menu du système, comme leurs navigateurs. */
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { compilerCompose, manqueCompose } from './aide-compose.js';

const SOURCE = `utiliser style "./e.css"

page "accueil" dessinee pour 900 par 700 :
    titre "Accueil"
    liste deroulante "Pays" parmi ["France", "Belgique"]
`;
const CSS = '.humalis-champ select{color:#111;font-size:15px}.humalis-champ option{color:#003366;background:#ffffee;font-size:18px}.humalis-champ option:checked{background:#003366;color:#fff}';
const produire = (generer: unknown, feuille = CSS) => {
  const { application, diagnostics } = compiler(SOURCE);
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return new Map([...(generer as (a: unknown, o: unknown) => { fichiers: Map<string, unknown> })(application, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', feuille]]) }).fichiers].map(([c, t]) => [c, String(t)]));
};
const tout = (f: Map<string, string>) => [...f].filter(([c]) => /Styles|Pages/.test(c)).map(([, t]) => t.replaceAll('\\"', '"').replaceAll('""', '"')).join('\n');

describe.each([['Android', genererProjetAndroid], ['Windows', genererProjetWindows]] as const)('%s', (_nom, generer) => {
  it('le choix et le choix coché ont leur couleur, leur fond et leur taille', () => {
    const t = tout(produire(generer));
    const option = /"choixListe":(\{.*?\})(?=,"choixCoche")/.exec(t)?.[1], coche = /"choixCoche":\{[^\n]*/.exec(t)?.[0];
    expect(option).toBeDefined();
    expect(JSON.parse(option!)).toMatchObject({ t: 18, fo: [{ c: [1, 1, expect.closeTo(0.933, 2), 1] }] });
    expect(coche).toContain('"c":[1,1,1,1]');
  });
  it('sans règle pour « option », rien ne change', () => {
    expect(tout(produire(generer, '.humalis-champ select{color:#111}'))).not.toContain('choixListe');
  });
});
// Une application sombre sous un Windows clair : la liste s'ouvrait en blanc, avec un texte blanc.
it('Windows : sans règle pour « option », la liste ouverte prend le fond de la liste, jamais le blanc du système', () => {
  const code = produire(genererProjetWindows, '.humalis-champ select{color:#eee;background:#232323}').get('Humalis/Dessin.cs')!;
  const fond = /private static Color FondDesChoix\(StyleDessine s\)\s*\{([\s\S]*?)\n    \}/.exec(code)![1]!;
  expect([...fond.matchAll(/return (dit|sien|boite|Apparence)/g)].map((m) => m[1])).toEqual(['dit', 'sien', 'boite', 'Apparence']);
  expect(code).toMatch(/DropDownOpened \+= [\s\S]*?dedans\.Background = StyleDessine\.Geler\(new SolidColorBrush\(FondDesChoix\(/);
  expect(code).toContain('dedans.BorderBrush = StyleDessine.Geler(new SolidColorBrush(trait.A > 0 ? trait');
  expect(code).toContain('EstSombre(FondDesChoix(s)) != Apparence.Sombre');
});
it('Apple : le menu du système', () => { expect(tout(produire(genererProjetApple))).not.toContain('choixListe'); });
it.skipIf(manqueCompose())('Android : le Kotlin produit se compile', () => { expect(compilerCompose(produire(genererProjetAndroid))).toEqual([]); }, 300_000);
