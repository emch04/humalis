import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';

/** Pages dessinées : le carrousel suit son CSS (marges négatives comprises), comme sur le site. */
const SOURCE = [
  'utiliser style "./site.css"',
  '',
  'page "accueil" dessinee pour 1440 par 900 :',
  '    carrousel avec automatique 7 et visibles 1 :',
  '        bloc avec style "affiche" :',
  '            texte "Une"',
  '        bloc avec style "affiche" :',
  '            texte "Deux"',
  '',
].join('\n');
const CSS = '.humalis-carrousel{margin:-24px -16px 0}.affiche{height:300px}';
const { application, diagnostics } = compiler(SOURCE);
const { fichiers } = genererProjetApple(application!, { nom: 'essai', source: 'essai.humalis', fichiersStyle: new Map([['./site.css', CSS]]) });
const page = fichiers.get('Essai/Pages/PageAccueil.swift')!;
const ios = page.split('#else')[1] ?? page;
const dessin = fichiers.get('Essai/Humalis/Dessin.swift')!;
const table = new Map([...dessin.matchAll(/static let (s\d+) = StyleHumalis\.lire\(#"(.*?)"#\)/g)].map((m) => [m[1], JSON.parse(m[2]) as Record<string, unknown>]));

describe('le carrousel dans une page dessinée', () => {
  it('compile', () => {
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  });
  it('est posé dans sa boîte, avec le style de .humalis-carrousel', () => {
    const m = /BoiteHumalis\((?:varianteHumalis\()?StylesDessines\.(s\d+)[^\n]*\{\s*\n\s*CarrouselHumalis \{/.exec(ios);
    expect(m).not.toBeNull();
    expect(table.get(m![1])!.ma).toEqual([{ p: -24 }, { p: -16 }, { p: 0 }, { p: -16 }]);
  });
  it('le moteur garde une marge négative en haut d’un bloc', () => {
    expect(dessin).toContain('let fusion =');
  });
});
