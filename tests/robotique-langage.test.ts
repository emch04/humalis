import { describe, it, expect } from 'vitest';
import { analyser } from '../src/lexer/lexer.js';
import { analyserSyntaxe } from '../src/parser/parser.js';
import { compiler } from '../src/compilateur.js';

// Zone 5, S1 : les blocs « robot "…" : » et « monde "…" : » (phrases du plan, validées le 10 décembre 2026). Unités
// exigées, masse obligatoire (décisions 4 et 5), formes du monde nommables (décision 6).

export const ROBOT_BASE = [
  'robot "base" :',
  '    chassis : boite de 30 par 20 par 8 centimetres, 2 kilogrammes',
  '    roue gauche : cylindre de 3,5 centimetres de rayon et 2 centimetres de large, 60 grammes, a 0, 9, -2 centimetres',
  '    roue droite : cylindre de 3,5 centimetres de rayon et 2 centimetres de large, 60 grammes, a 0, -9, -2 centimetres',
  '    roulette : sphere de 1 centimetre de rayon, 10 grammes, a 12, 0, -4,5 centimetres',
  '    moteur gauche : fait tourner roue gauche, 0,3 newtons metres au plus, commande par moteur_gauche et sens_gauche',
  '    moteur droit : fait tourner roue droite, 0,3 newtons metres au plus, commande par moteur_droit et sens_droit',
  '    codeur gauche : sur roue gauche, 20 fentes par tour, vers codeur_gauche',
  '    codeur droit : sur roue droite, 20 fentes par tour, vers codeur_droit',
  '    laser : sur le chassis a 0, 0, 6 centimetres, 360 rayons, de 0,1 a 8 metres, publie sur "/scan"',
  '    camera : sur le chassis a 14, 0, 4 centimetres, 640 par 480, champ de vision 60 degres, publie sur "/image"',
  '    contact : a l\'avant du chassis, vers pare_chocs',
].join('\n');

export const MONDE_SALLE = [
  'monde "salle" :',
  '    sol de 6 par 6 metres avec frottement 0,9',
  '    cube "mur" a 3, 0, 0,5 de 0,1 par 6 par 1 metres',
  '    cube a 1,5, 1, 0,1 de 0,2 par 0,2 par 0,2 metres avec couleur rouge et masse 0,5',
  '    lumiere du soleil venant de 1, -2, -1',
  '    robot "base" a 0, 0, 0 regardant vers 1, 0, 0',
].join('\n');

const lire = (source: string) => analyserSyntaxe(analyser(source));
const erreur = (source: string) => {
  try { lire(source); } catch (e) { return (e as Error).message; }
  const d = compiler(source).diagnostics.filter((x) => x.gravite === 'erreur');
  return d.map((x) => x.message).join('\n');
};
const proche = (a: number, b: number) => expect(a).toBeCloseTo(b, 9);

describe('robot "…" :', () => {
  it('lit les pièces, les moteurs, les codeurs et les capteurs, en unités du système international', () => {
    const robot = lire(ROBOT_BASE).robots![0]!;
    expect(robot.nom).toBe('base');
    expect(robot.pieces.map((p) => p.nom)).toEqual(['chassis', 'roue gauche', 'roue droite', 'roulette']);
    const [chassis, roue, , roulette] = robot.pieces;
    expect(chassis!.forme).toEqual({ genre: 'boite', longueur: 0.3, largeur: 0.2, hauteur: 0.08 });
    expect(chassis!.masse).toBe(2);
    expect(roue!.forme.genre).toBe('cylindre');
    proche((roue!.forme as { rayon: number }).rayon, 0.035);
    proche(roue!.masse!, 0.06);
    proche(roue!.place.y, 0.09);
    proche(roue!.place.z, -0.02);
    proche(roulette!.place.z, -0.045);
    expect(robot.moteurs[0]).toMatchObject({ nom: 'moteur gauche', piece: 'roue gauche', coupleMax: 0.3, modulation: 'moteur_gauche', sens: 'sens_gauche' });
    expect(robot.codeurs[1]).toMatchObject({ nom: 'codeur droit', piece: 'roue droite', fentes: 20, entree: 'codeur_droit' });
    const laser = robot.capteurs.find((c) => c.genre === 'laser')!;
    expect(laser).toMatchObject({ piece: 'chassis', rayons: 360, sujet: '/scan' });
    if (laser.genre === 'laser') { proche(laser.minimum, 0.1); proche(laser.maximum, 8); proche(laser.place.z, 0.06); }
    const camera = robot.capteurs.find((c) => c.genre === 'camera')!;
    expect(camera).toMatchObject({ largeur: 640, hauteur: 480, sujet: '/image' });
    if (camera.genre === 'camera') proche(camera.champ, Math.PI / 3);
    expect(robot.capteurs.find((c) => c.genre === 'contact')).toMatchObject({ piece: 'chassis', face: 'avant', entree: 'pare_chocs' });
  });

  it('lit la centrale inertielle, la distance et les articulations', () => {
    const robot = lire(['robot "r" :', '    corps : boite de 10 par 10 par 5 centimetres, 1 kilogramme',
      '    centrale inertielle : sur le corps a 0, 0, 2 centimetres, publie sur "/imu"',
      '    distance : sur le corps a 5, 0, 0 centimetres, de 2 a 200 centimetres, publie sur "/portee"',
      '    articulations : publie sur "/articulations"'].join('\n')).robots![0]!;
    expect(robot.capteurs.map((c) => c.genre)).toEqual(['centrale', 'distance', 'articulations']);
    const d = robot.capteurs[1]!;
    if (d.genre === 'distance') { proche(d.minimum, 0.02); proche(d.maximum, 2); }
  });

  it('lit « robot "bras" depuis "bras.urdf" », avec ou sans lignes en dessous', () => {
    expect(lire('robot "bras" depuis "bras.urdf"').robots![0]).toMatchObject({ nom: 'bras', depuis: 'bras.urdf', pieces: [] });
    const r = lire('robot "bras" depuis "modeles/bras.xml" :\n    moteur epaule : fait tourner epaule, 2 newtons metres au plus\n').robots![0]!;
    expect(r.moteurs[0]).toMatchObject({ piece: 'epaule', coupleMax: 2 });
  });
});

describe('monde "…" :', () => {
  it('lit le sol, les formes nommées ou non, le soleil et le robot posé', () => {
    const monde = lire(MONDE_SALLE).mondes![0]!;
    expect(monde.nom).toBe('salle');
    expect(monde.formes[0]).toMatchObject({ genre: 'sol', taille: { x: 6, y: 6, z: 0 }, frottement: 0.9 });
    expect(monde.formes[1]).toMatchObject({ genre: 'cube', nom: 'mur', place: { x: 3, y: 0, z: 0.5 }, taille: { x: 0.1, y: 6, z: 1 } });
    expect(monde.formes[1]!.masse).toBeUndefined();
    expect(monde.formes[2]).toMatchObject({ genre: 'cube', couleur: '#c62828', masse: 0.5 });
    expect(monde.soleil).toEqual({ x: 1, y: -2, z: -1 });
    expect(monde.robots).toEqual([{ nom: 'base', place: { x: 0, y: 0, z: 0 }, regard: { x: 1, y: 0, z: 0 }, ligne: 6 }]);
  });

  it('lit une sphère, un modèle et « monde … depuis "….sdf" »', () => {
    const monde = lire('monde "m" :\n    sol de 2 par 2 metres\n    sphere "balle" a 1, 0, 0,2 de rayon 0,1 metre avec masse 0,05\n    modele "etagere.obj" a 2, 1, 0 metres\n').mondes![0]!;
    expect(monde.formes[1]).toMatchObject({ genre: 'sphere', nom: 'balle', rayon: 0.1, masse: 0.05, place: { x: 1, y: 0, z: 0.2 } });
    expect(monde.formes[2]).toMatchObject({ genre: 'modele', fichier: 'etagere.obj', place: { x: 2, y: 1, z: 0 } });
    expect(lire('monde "entrepot" depuis "entrepot.sdf"').mondes![0]).toMatchObject({ depuis: 'entrepot.sdf' });
  });
});

describe('les refus, en français, avec la ligne', () => {
  it('exige les unités dans un robot et un monde', () => {
    expect(erreur('robot "r" :\n    corps : boite de 30 par 20 par 8, 2 kilogrammes\n')).toMatch(/la taille de la boîte demande son unité \(metres, centimetres ou millimetres\) : dans un robot ou un monde, l'échelle compte/);
    expect(erreur('robot "r" :\n    corps : boite de 3 par 2 par 1 centimetres, 2\n')).toMatch(/la masse demande son unité \(kilogrammes ou grammes\)/);
    expect(erreur('monde "m" :\n    sol de 6 par 6\n')).toMatch(/la taille du sol demande son unité/);
    expect(erreur('monde "m" :\n    sol de 6 par 6 metres\n    cube a 3, 0, 0,5 de 0,1 par 6 par 1\n')).toMatch(/la taille demande son unité/);
    expect(erreur('robot "r" :\n    corps : boite de 3 par 2 par 1 centimetres, 2 kilogrammes\n    moteur m : fait tourner corps, 0,3 au plus\n')).toMatch(/le couple demande son unité \(newtons metres\)/);
  });

  it('refuse une ligne mal écrite en disant comment l\'écrire', () => {
    expect(erreur('robot "r" :\n    corps : boite de 3 par 2 par 1 centimetres, 2 kilogrammes\n    codeur c : sur corps, 20 fentes par tour\n'))
      .toMatch(/le codeur « codeur c » ne dit pas vers quelle entrée il envoie ses impulsions ; la ligne s'écrit : codeur gauche : sur roue gauche, 20 fentes par tour, vers codeur_gauche/);
    expect(erreur('robot "r" :\n    corps : boite de 3 par 2 par 1 centimetres, 2 kilogrammes\n    pince : ouverte\n')).toMatch(/« pince » : une ligne de robot est une pièce/);
    expect(erreur('robot "r" :\n    corps : boite de 3 par 2 par 1 centimetres, 2 kilogrammes\n    laser : sur corps a 0, 0, 6 centimetres, 360 rayons, de 0,1 a 8 metres, publie sur "scan"\n')).toMatch(/« scan » n'est pas un sujet ROS/);
  });

  it('refuse les chemins hors du projet et les formats inconnus', () => {
    expect(erreur('robot "bras" depuis "../bras.urdf"')).toMatch(/doit être un chemin relatif/);
    expect(erreur('robot "bras" depuis "https://exemple.org/bras.urdf"')).toMatch(/doit être un chemin relatif/);
    expect(erreur('robot "bras" depuis "/etc/bras.urdf"')).toMatch(/doit être un chemin relatif/);
    expect(erreur('robot "bras" depuis "bras.dae"')).toMatch(/n'est pas d'un format que la simulation lit ici \(\.urdf, \.xml\)/);
  });

  it('refuse un nom en double, et borne les tailles', () => {
    expect(erreur('monde "m" :\n    sol de 6 par 6 metres\n    cube "mur" a 3, 0, 0,5 de 0,1 par 6 par 1 metres\n    cube "mur" a 3, 1, 0,5 de 0,1 par 6 par 1 metres\n')).toMatch(/« mur » nomme déjà une forme ou un robot du monde \(ligne 3\) : gardez-en un seul/);
    expect(erreur('monde "m" :\n    sol de 6000 par 6 metres\n')).toMatch(/limite de la simulation/);
  });
});

describe('l\'analyse : masses, pièces et liens vers le programme', () => {
  const BRANCHEMENTS = [
    'branchements :',
    '    moteur_gauche sur la broche 4 en modulation a 20 kilohertz, entre 0 et 100 %',
    '    moteur_droit sur la broche 5 en modulation a 20 kilohertz, entre 0 et 100 %',
    '    sens_gauche sur la broche 6 en sortie',
    '    sens_droit sur la broche 7 en sortie',
    '    codeur_gauche sur la broche 15 en entree, tiree vers le haut',
    '    codeur_droit sur la broche 16 en entree, tiree vers le haut',
    '    pare_chocs sur la broche 17 en entree, tiree vers le haut',
    '',
    'noeud "base_mobile" :',
    '    variable ordre (Twist)',
    '    recevoir lecture (Twist) sur "/cmd_vel" :',
    '        changer ordre par lecture',
    '',
    'micrologiciel pour "esp32-s3" :',
    '    afficher "prête"',
    '',
  ].join('\n');
  const diagnostics = (source: string) => compiler(source).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`);

  it('le robot de l\'exemple, avec son micrologiciel, se compile sans erreur', () => {
    expect(diagnostics(`${BRANCHEMENTS}\n${ROBOT_BASE}\n`)).toEqual([]);
    expect(diagnostics(`${MONDE_SALLE}\n`)).toEqual([]);
  });

  it('refuse une pièce sans masse (pas de densité par défaut)', () => {
    expect(diagnostics('robot "r" :\n    corps : boite de 3 par 2 par 1 centimetres, 2 kilogrammes\n    roue : sphere de 1 centimetre de rayon, a 1, 0, 0 centimetres\n'))
      .toEqual(['3 : la pièce « roue » du robot « r » n\'a pas de masse : le simulateur en a besoin pour la faire bouger. Écrivez-la après sa forme (« …, 60 grammes, a 0, 9, -2 centimetres »).']);
  });

  it('refuse une pièce inconnue, un moteur sur le corps, deux moteurs sur une pièce', () => {
    const r = diagnostics(['robot "r" :', '    corps : boite de 3 par 2 par 1 centimetres, 2 kilogrammes', '    roue : sphere de 1 centimetre de rayon, 5 grammes',
      '    moteur w : fait tourner rue, 0,1 newtons metres au plus', '    moteur b : fait tourner corps, 0,1 newtons metres au plus',
      '    moteur c : fait tourner roue, 0,1 newtons metres au plus', '    moteur d : fait tourner roue, 0,1 newtons metres au plus'].join('\n'));
    expect(r[0]).toMatch(/^4 : le moteur « moteur w » nomme « rue », qui n'est pas une pièce du robot « r »\. Pièces : corps, roue\. Peut-être « roue » \?/);
    expect(r[1]).toMatch(/^5 : le moteur « moteur b » fait tourner « corps », le corps du robot/);
    expect(r[2]).toMatch(/^7 : « roue » est déjà tournée par « moteur c » \(ligne 6\) : une pièce, un moteur\./);
  });

  it('vérifie les liens vers les broches : le nom et le mode', () => {
    const faux = ROBOT_BASE.replace('commande par moteur_gauche et sens_gauche', 'commande par sens_gauche et moteur_gauch').replace('vers pare_chocs', 'vers moteur_droit');
    const r = diagnostics(`${BRANCHEMENTS}\n${faux}\n`);
    expect(r).toContainEqual(expect.stringMatching(/« sens_gauche » est en sortie : la force du moteur « moteur gauche » demande une broche en modulation \(moteur_gauche sur la broche 4/));
    expect(r).toContainEqual(expect.stringMatching(/« moteur_gauch » \(le sens du moteur « moteur gauche »\) manque dans les branchements\. Broches : .*Peut-être « moteur_gauche » \?/));
    expect(r).toContainEqual(expect.stringMatching(/« moteur_droit » est en modulation : le contact « contact » demande une broche en entree/));
  });

  it('vérifie le type du message d\'un capteur contre le nœud qui reçoit son sujet', () => {
    const r = diagnostics(`${BRANCHEMENTS}\n${ROBOT_BASE.replace('publie sur "/scan"', 'publie sur "/cmd_vel"')}\n`);
    expect(r).toContainEqual(expect.stringMatching(/le capteur « laser » publie des LaserScan sur « \/cmd_vel », mais le nœud « base_mobile » y reçoit des Twist\./));
  });

  it('refuse un monde sans sol', () => {
    expect(diagnostics('monde "vide" :\n    cube a 1, 0, 0 de 1 par 1 par 1 metres\n')).toEqual(['1 : le monde « vide » n\'a pas de sol : ses robots tomberaient sans fin. Ajoutez en dessous : sol de 6 par 6 metres.']);
  });
});

describe('test "…" dans le monde "…" avec … : (S4)', () => {
  it('lit le monde, les nœuds, simuler pendant, la position, la vitesse, le cap, l\'état et les contacts', () => {
    const [test] = lire([
      'test "la base s\'arrête devant le mur" dans le monde "salle" avec base_mobile et cerveau :',
      '    simuler pendant 10 secondes',
      '    verifier que la position de "base" en x est inferieure a 2,8 metres',
      '    verifier que la vitesse de "base" est inferieure a 5 centimetres par seconde',
      '    verifier que le cap de "base" est superieur a -10 degres',
      '    verifier que l\'etat de base_mobile est egal a "normal"',
      '    verifier qu\'aucun contact n\'a eu lieu entre "base" et le mur',
      '    simuler pendant 500 millisecondes',
      '    verifier qu\'aucun contact n\'a eu lieu entre "base" et "mur"',
    ].join('\n')).tests;
    expect(test!.monde).toEqual({ nom: 'salle', avec: ['base_mobile', 'cerveau'] });
    const e = test!.etapes;
    expect(e[0]).toEqual({ type: 'Simuler', duree: 10_000_000, ligne: 2 });
    expect(e[1]).toEqual({ type: 'VerifierMonde', grandeur: 'position', objet: 'base', axe: 'x', comparaison: 'inferieur', attendu: 2.8, ligne: 3 });
    expect(e[2]).toMatchObject({ grandeur: 'vitesse', comparaison: 'inferieur' });
    proche(e[2]!.type === 'VerifierMonde' ? e[2].attendu as number : 0, 0.05);
    proche(e[3]!.type === 'VerifierMonde' ? e[3].attendu as number : 0, -Math.PI / 18);
    expect(e[4]).toEqual({ type: 'VerifierMonde', grandeur: 'etat', objet: 'base_mobile', comparaison: 'egal', attendu: 'normal', ligne: 6 });
    expect(e[5]).toEqual({ type: 'AucunContact', a: 'base', b: 'mur', ligne: 7 });
    expect(e[6]).toEqual({ type: 'Simuler', duree: 500_000, ligne: 8 });
    // Un essai en simulation n'est pas un essai de fonctions : le compilateur ne l'analyse pas comme tel.
    expect(compiler(`${MONDE_SALLE}\n\ntest "t" dans le monde "salle" :\n    simuler pendant 1 seconde\n`).diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  });

  it('refuse un essai qui ne simule rien, une vérification avant la simulation, une comparaison sans unité', () => {
    expect(erreur('test "t" dans le monde "salle" :\n    verifier que l\'etat de base_mobile est egal a "normal"\n')).toMatch(/rien n'a encore été simulé : écrivez d'abord simuler pendant 10 secondes/);
    expect(erreur('test "t" dans le monde "salle" avec base_mobile :\n')).toMatch(/le test « t » ne simule rien/);
    expect(erreur('test "t" dans le monde "salle" :\n    simuler pendant 1 seconde\n    verifier que la position de "base" en x est inferieure a 2\n')).toMatch(/le nombre attendu demande son unité \(metres, centimetres ou millimetres\)/);
    expect(erreur('test "t" dans le monde "salle" :\n    simuler pendant 1 seconde\n    verifier que la position de "base" en x est egale a 2 metres\n')).toMatch(/une simulation ne tombe jamais pile sur un nombre/);
  });
});
