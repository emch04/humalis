/** Pages dessinées : « {accent "…"} » et « `code` » gardent le style du CSS dans leur phrase, traduite ou non, sur chaque appareil. */
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { compilerCompose, manqueCompose } from './aide-compose.js';

const SOURCE = `utiliser style "./e.css"

langues :
    francais
    anglais

page "accueil" dessinee pour 900 par 700 :
    titre "Bonjour {accent "à toutes"} les classes" en anglais "Hello to {accent "all"} classes"
    texte "Tape \`humalis essaie\` ici" en anglais "Type \`humalis essaie\` here"
    texte "Sans marque" en anglais "No mark"
`;
const produire = (generer: unknown) => {
  const { application, diagnostics } = compiler(SOURCE);
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return new Map([...(generer as (a: unknown, o: unknown) => { fichiers: Map<string, unknown> })(application, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', '.humalis-accent{color:#b00020;font-weight:800}.humalis-code-ligne{background:#e8f0ff}']]) }).fichiers].map(([c, t]) => [c, String(t)]));
};
const page = (f: Map<string, string>) => [...f].find(([c, t]) => /PageAccueil\.|accueil/i.test(c) && t.includes('Sans marque'))![1];

describe.each([
  ['Apple', genererProjetApple, /TexteMarqueHumalis\(/g],
  ['Android', genererProjetAndroid, /TexteDessine\([^
]*accent = /g],
  ['Windows', genererProjetWindows, /Dessin\.Marque\(/g],
] as const)('%s', (_nom, generer, appels) => {
  it('le mot garde ses signes dans chaque langue, et sa phrase le dessine', () => {
    const p = page(produire(generer));
    const anglais = p.split('\n').find((l) => l.includes('Hello to'))!;
    expect(anglais).toMatch(new RegExp(appels.source));
    expect(anglais).toContain('\uE010all\uE012');
    expect(p).toContain('\uE011humalis essaie\uE012');
    // Une phrase sans mot en valeur garde son chemin.
    expect(p.match(appels)!.length).toBeGreaterThan(1);
    expect(p.split('\n').find((l) => l.includes('Sans marque'))).not.toMatch(/Marque(Humalis)?\(|accent = /);
  });
});
it.skipIf(manqueCompose())('Android : le Kotlin produit se compile', () => { expect(compilerCompose(produire(genererProjetAndroid))).toEqual([]); }, 300_000);
