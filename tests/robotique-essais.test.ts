import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { analyser } from '../src/lexer/lexer.js';
import { analyserSyntaxe } from '../src/parser/parser.js';
import { jugerEssai, type RapportDuMonde } from '../src/robotique/essais.js';

// Zone 5, S4 : le jugement d'un essai en simulation sur les rapports du monde (écrits à la fin de chaque
// « simuler pendant »), sans MuJoCo.

const rapport = (x: number, autre: Partial<RapportDuMonde> = {}): RapportDuMonde => ({
  temps: 4,
  robots: { base: { x, y: 0.1, z: 0.056, vx: 0.01, vy: 0, vz: 0, cap: 0.05 } },
  formes: { caisse: { x: 2, y: -2, z: 0.1, vx: 0, vy: 0, vz: 0, cap: 0 } },
  contacts: [],
  etats: { base_mobile: 'normal', cerveau: 'normal' },
  programmes: { 'base-mobile': {}, cerveau: {} },
  ...autre,
});

const essais = analyserSyntaxe(analyser(readFileSync(new URL('../exemples/robotique/tests/salle.test.humalis', import.meta.url), 'utf8'))).tests;

describe('le jugement d\'un essai en simulation', () => {
  it('l\'essai de l\'exemple se lit : trois essais dans le monde « salle », avec le cerveau puis le suiveur', () => {
    expect(essais.map((t) => [t.nom, t.monde])).toEqual([
      ['la base roule vers le mur sans le toucher', { nom: 'salle', avec: ['base_mobile', 'cerveau'] }],
      ['la base contourne le mur et atteint la cible', { nom: 'salle', avec: ['base_mobile', 'cerveau'] }],
      ['le suiveur voit la caisse rouge et va jusqu\'à elle sans toucher le mur', { nom: 'salle', avec: ['base_mobile', 'suiveur'] }],
    ]);
  });

  it('chaque étape réussie est écrite comme dans l\'essai', () => {
    const r = jugerEssai('salle.test.humalis', essais[0]!, [rapport(-1)]);
    expect(r.map((x) => [x.ligne, x.succes, x.message])).toEqual([
      [8, true, 'simuler pendant 4 secondes'],
      [9, true, 'verifier que la position de "base" en x est superieur a -2 metres'],
      [10, true, 'verifier que la position de "base" en x est inferieur a -0,1 metres'],
      [11, true, 'verifier qu\'aucun contact n\'a eu lieu entre "base" et "mur"'],
      [12, true, 'verifier que l\'etat de base_mobile est egal a "normal"'],
    ]);
  });

  it('un échec dit la valeur trouvée et la valeur attendue, un contact dit quand il a eu lieu', () => {
    const r = jugerEssai('salle.test.humalis', essais[0]!, [rapport(0.2, { contacts: [['base', 'mur', 3_210_000]], etats: { base_mobile: 'choc' } })]);
    expect(r.filter((x) => !x.succes).map((x) => x.message)).toEqual([
      'la position de « base » en x vaut 0,2 m : elle devrait être inférieure à -0,1 m.',
      '« base » a touché « mur » à 3210 ms.',
      'l\'état de base_mobile est « choc », pas « normal ».',
    ]);
  });

  it('un nom inconnu, ou une simulation arrêtée trop tôt, est un échec clair', () => {
    const [t] = analyserSyntaxe(analyser('test "t" dans le monde "salle" :\n    simuler pendant 1 seconde\n    verifier que la vitesse de "chariot" est inferieure a 1 metre par seconde\n    verifier que l\'etat de pilote est egal a "normal"\n    simuler pendant 1 seconde\n')).tests;
    const r = jugerEssai('t.test.humalis', t!, [rapport(0)]);
    expect(r.map((x) => x.message)).toEqual([
      'simuler pendant 1 seconde',
      '« chariot » n\'est ni un robot ni une forme du monde qui bouge. Connus : base, caisse.',
      '« pilote » n\'est pas un nœud des programmes lancés. Nœuds : base_mobile, cerveau.',
      'la simulation s\'est arrêtée avant la fin de cette étape.',
    ]);
  });
});
