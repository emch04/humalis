import { beforeAll, expect, it } from 'vitest';
import { executer } from './programmes.js';

let sorties: string[][];
beforeAll(() => { sorties = executer('nombres'); }, 60000);

it('conserve les entiers jusqu’à deux puissance 53 et la division entière', () => {
  for (const l of sorties) expect(l.slice(0, 5)).toEqual([
    '9007199254740991', '9007199254740978', '9007199254740992', '26693360', '1',
  ]);
});
it('arrondit les demis des deux signes sans modifier le voisin inférieur', () => {
  for (const l of sorties) {
    expect(l.slice(5, 12)).toEqual(['3', '-3', '1.01', '-1.01', '2.68', '-8', '-7']);
    expect(l.slice(30)).toEqual(['1', '5e-8']);
  }
});
it('arrondit un grand nombre fini sans débordement intermédiaire', () => {
  for (const l of sorties) expect(l[29]).toBe('1.725e+308');
});
it('affiche les mêmes chiffres à l’écran et en JSON', () => {
  const valeurs = ['0', '5e-324', '3.456e-306', '-4.56789e-8', '0.0000023', '98765432101234560000', '3.2e+21', '1.725e+308'];
  for (const l of sorties) {
    expect(l.slice(12, 20)).toEqual(valeurs);
    expect(l[20]).toBe('[' + valeurs.join(',') + ']');
  }
});
it('garde les centimes, le produit, les divisions et les retenues des décimaux', () => {
  for (const l of sorties) expect(l.slice(21, 29)).toEqual([
    '9 007 199 254 740 997,03', '"9007199254740996.95"', '"3.5175"', '"0.71428571428571428571"',
    '"-0.00000000000000000002"', '"123456789012345678901234567.9"', '3,52 €', '"1.07"',
  ]);
});
it('accepte le signe du nombre après « arrondi de »', () => {
  for (const l of executer('signe')) expect(l).toEqual(['-3', '-1.01', '6']);
}, 60000);
