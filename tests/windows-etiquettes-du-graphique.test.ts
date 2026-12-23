import { describe, expect, it } from 'vitest';
import * as graphique from '../src/cibles/windows/bibliotheque/graphique.js';

// Sur Windows, les heures d'un graphique étroit se marchaient dessus : deux étiquettes pouvaient se chevaucher de 8 points.
describe('les étiquettes d’un graphique, sur Windows', () => {
  const code = Object.values(graphique).filter((v): v is string => typeof v === 'string').join('\n');
  // La même formule que dans le code produit : lue dans le C#, puis calculée ici.
  const lue = /PasDesEtiquettes\(double plusLarge, double colonne\) => Math\.Max\(1, \(int\)Math\.Ceiling\(\(plusLarge \+ (\d+)\) \/ colonne\)\)/.exec(code);
  const pas = (large: number, colonne: number): number => Math.max(1, Math.ceil((large + Number(lue![1])) / colonne));
  it('il reste toujours un blanc entre deux étiquettes montrées', () => {
    expect(lue).not.toBeNull();
    for (const large of [6, 12, 28, 60]) for (const colonne of [4, 8.4, 18, 27.9, 28, 35, 90]) expect(pas(large, colonne) * colonne - large).toBeGreaterThanOrEqual(5.99);
    expect(pas(12, 30)).toBe(1);
  });
  it('la plus large décide pour toutes', () => expect(code).toMatch(/PasDesEtiquettes\(etiquettes\.Max\(t => t\.Width\), colonne\)/));
});
