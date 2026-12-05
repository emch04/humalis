// Les imports d'une page produite : les noms du moteur que le code emploie se trouvent en une seule lecture du code,
// avec exactement la même règle qu'avant (une expression par nom, qui coûtait une centaine de millisecondes).
import { expect, it } from 'vitest';
import { nomsEmployes } from '../src/cibles/moteur/page.js';

/** L'ancienne règle, nom par nom : la référence. */
const ancienne = (nom: string, code: string) =>
  new RegExp(`(?<![.\\p{L}\\p{N}_$])${nom}(?![\\p{L}\\p{N}_$])(?=\\s*[(.{},\\)\\];]|$)`, 'mu').test(code);

const NOMS = ['signal', 'effet', 'texte', 't', 'naviguer', 'icone', 'creer', 'serveur', 'REPOS', 'si', 'chaque', 'valeur', 'zone', 'filtre', 'fenetre', 'adresseDe'];

const CODES = [
  'const a = signal(0);\neffet(() => texte(a));',
  'objet.signal(1); x.effet;', // après un point : propriété, pas le nom du moteur
  'const signalement = 1; mon_signal(2); $signal(3); signal2(4);', // dans un autre nom
  'écrit « Prêt. » puis t(1)', // « Prêt. » n'appelle pas « t »
  'si\n  (condition) ; chaque', // espaces et fin de ligne
  'appliquer(naviguer, adresseDe)', // passé comme valeur
  'const o = { icone, creer };', // dans un objet
  'liste[serveur]; REPOS', // entre crochets, fin du code
  'valeur = 3; zone + 1; filtre - 2', // suivi d'un opérateur : pas employé
  'fenetre\t;\nnaviguer\r\n(1)',
  'éléphant(1); ésignal(2); 9signal(3)',
];

it('nomsEmployes donne, pour chaque nom, la même réponse que l’ancienne règle', () => {
  for (const code of CODES) {
    const trouves = nomsEmployes(code);
    for (const nom of NOMS) expect([code, nom, trouves.has(nom)]).toEqual([code, nom, ancienne(nom, code)]);
  }
});

it('nomsEmployes lit un gros code en une seule fois', () => {
  const code = 'const a = signal(0);\n'.repeat(20_000) + 'naviguer(1);';
  const debut = performance.now();
  const trouves = nomsEmployes(code);
  expect(trouves.has('signal')).toBe(true);
  expect(trouves.has('naviguer')).toBe(true);
  expect(trouves.has('effet')).toBe(false);
  expect(performance.now() - debut).toBeLessThan(2_000);
});
