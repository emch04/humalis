import { describe, expect, it } from 'vitest';
import { DESSIN_CS } from '../src/cibles/windows/bibliotheque/dessin.js';
import { INTERFACE_CS } from '../src/cibles/windows/bibliotheque/interface.js';

// Sur Windows, un élément « position: fixed » au téléphone et dans sa boîte à l'ordinateur : l'application s'ouvre un instant sans connaître sa
// largeur, et le pose sur la page ; dès que la largeur est connue, il doit revenir à sa place (un menu prenait toute la fenêtre).
describe('un élément fixe d’un seul côté d’un « @media », sur Windows', () => {
  it('sa boîte se recompose quand il devient fixe, ou cesse de l’être', () => {
    expect(DESSIN_CS).toMatch(/var avant = StyleDe\(element\);\s+if \(ReferenceEquals\(s, avant\)\) return;/);
    expect(DESSIN_CS).toMatch(/if \(avant is not null && avant\.Fx != s\.Fx\) \(element\.GetValue\(HoteProperty\) as BoiteDessinee\)\?\.Composer\(\);/);
  });
  it('chaque élément connaît la boîte où il est écrit, même posé sur la page', () => {
    const composer = DESSIN_CS.slice(DESSIN_CS.indexOf('internal void Composer()'));
    expect(composer.indexOf('SetValue(Dessin.HoteProperty, this)')).toBeGreaterThan(0);
    expect(composer.indexOf('SetValue(Dessin.HoteProperty, this)')).toBeLessThan(composer.indexOf('page!.Fixes.Children.Add(e)'));
  });
  it('une zone qui ne défile plus rend son contenu et ne le suit plus : sinon, deux boîtes se le disputent', () => {
    expect(DESSIN_CS).toMatch(/deroule\.Lacher\(\);\s+Children\.Clear\(\);\s+\(deroule, zone\) = \(null, null\);/);
    expect(DESSIN_CS).toMatch(/private void Lacher\(\)\s+\{\s+foreach \(var f in suivis\) f\.Change -= Composer;/);
  });
});

// Après un zoom, la page se mesurait avec la hauteur visible d'avant : le menu, haut comme la fenêtre, restait coupé jusqu'au redimensionnement.
describe('la hauteur visible, sur Windows', () => {
  it('la page dessinée et les zones se mesurent de nouveau quand elle change, et ne la suivent plus une fois parties', () => {
    expect(DESSIN_CS).toContain('ZoneDefilanteHumalis.SuivreLaHauteur(this);');
    expect(INTERFACE_CS).toMatch(/a\.OriginalSource == suivie && a\.ViewportHeightChange != 0\) e\.InvalidateMeasure\(\)/);
    expect(INTERFACE_CS).toMatch(/e\.Unloaded \+= \(_, _\) => \{ if \(suivie is not null\) suivie\.ScrollChanged -= Changee; suivie = null; \}/);
  });
});
