import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';

/**
 * Un bloc porte la marge de son premier enfant. Quand celle-ci change avec la largeur de l'écran, le bloc doit la suivre, même si
 * aucune de ses propres règles ne parle de largeur.
 */
const styles = (css: string) => {
  const { application, diagnostics } = compiler('utiliser style "./e.css"\n\npage "accueil" en pleine fenetre dessinee pour 1280 par 820 :\n    texte "avant"\n    bloc avec style "dehors" :\n        bloc avec style "dedans" :\n            texte "x" avec style "mot"\n');
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  const { fichiers } = genererProjetApple(application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', css]]) } as never);
  const dessin = String(fichiers.get('Essai/Humalis/Dessin.swift')), page = String(fichiers.get('Essai/Pages/PageAccueil.swift'));
  const table = new Map([...dessin.matchAll(/static let (s\d+) = StyleHumalis\.lire\(#"(.*?)"#\)/g)].map((m) => [m[1]!, JSON.parse(m[2]!) as { ma?: { p?: number }[]; fo?: unknown }]));
  // Le bloc du dehors est le seul qui a un fond : ses styles, de l'écran étroit au plus large.
  const variantes = [...page.matchAll(/BoiteHumalis\((?:varianteHumalis\()?((?:StylesDessines\.s\d+(?:, )?)+)\)/g)].map((m) => [...m[1]!.matchAll(/s\d+/g)].map(([s]) => table.get(s)!)).find((l) => l.some((s) => s.fo))!;
  return variantes.map((s) => s.ma?.[0]?.p ?? 0);
};

describe('la marge que porte un bloc suit l’écran', () => {
  it('celle de son enfant change au téléphone', () => {
    expect(new Set(styles('.dehors{background:#eee}.mot{margin:0}.dedans{margin-top:20px}@media(max-width:700px){.dedans{margin-top:60px}}'))).toEqual(new Set([60, 20]));
  });
  it('un petit-enfant aussi, et un enfant caché au téléphone laisse sa place au suivant', () => {
    expect(new Set(styles('.dehors{background:#eee}.mot{margin:10px 0 0}@media(max-width:700px){.mot{margin-top:44px}}'))).toEqual(new Set([44, 10]));
    expect(new Set(styles('.dehors{background:#eee}.mot{margin:10px 0 0}.dedans{margin-top:30px}@media(max-width:700px){.dedans{overflow:hidden;margin-top:5px}}'))).toEqual(new Set([5, 30]));
  });
});
