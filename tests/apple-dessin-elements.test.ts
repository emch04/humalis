import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';

/**
 * Une page dessinée part de la même feuille que le site, y compris la base des éléments d'écran :
 * l'icône d'un bouton garde son écart avec le texte (« button .humalis-icone { margin-right: 0.4em } »).
 */
const SOURCE = ['page "accueil" dessinee pour 1440 par 900 :', '    bouton "Suivre" avec icone "plus"', ''].join('\n');
const { application, diagnostics } = compiler(SOURCE);
const { fichiers } = genererProjetApple(application!, { nom: 'essai', source: 'essai.humalis' });
const page = fichiers.get('Essai/Pages/PageAccueil.swift')!;
const ios = page.split('#else')[1] ?? page;
const dessin = fichiers.get('Essai/Humalis/Dessin.swift')!;
const table = new Map([...dessin.matchAll(/static let (s\d+) = StyleHumalis\.lire\(#"(.*?)"#\)/g)].map((m) => [m[1], JSON.parse(m[2]) as { ma?: { p?: number }[] }]));

describe('la base des éléments d’écran dans une page dessinée', () => {
  it('compile', () => {
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  });
  it('l’icône d’un bouton garde son écart avec le texte', () => {
    const ref = /BoiteHumalis\((?:varianteHumalis\()?StylesDessines\.(s\d+)[^\n]*Image\(systemName: "plus"\)/.exec(ios)![1]!;
    expect(table.get(ref)!.ma?.[1]?.p).toBeGreaterThan(5);
  });
});
