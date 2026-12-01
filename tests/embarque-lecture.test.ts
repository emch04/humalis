import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { programme, erreurs } from './analyse/aide.js';

// Le micrologiciel (niveaux 1 et 4, validés par le responsable le 1er déc. 2026) : la lecture, la RI et les règles vérifiées par
// le compilateur. L'exécution (carte simulée, ESP-IDF) est dans embarque-carte.test.ts.

const BRANCHEMENTS = [
  'branchements :',
  '>led sur la broche 2 en sortie',
  '>bouton sur la broche 0 en entree, tiree vers le haut',
  '>ventilateur sur la broche 5 en modulation a 25 kilohertz, entre 0 et 80 %',
  '>sonde sur la broche 4 en analogique',
  '',
];
const DEMARRAGE = ['micrologiciel pour "esp32-s3" :', '>allumer led'];

const fichier = (...lignes: string[]) => programme(...BRANCHEMENTS, ...lignes, '', ...DEMARRAGE);
/** La première erreur, de lecture ou d'analyse, comme la commande la montre. */
const premiereErreur = (source: string) => compiler(source).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)[0] ?? '';

describe('le micrologiciel : la lecture et la RI', () => {
  it('un micrologiciel complet se lit, s’analyse et donne sa RI', () => {
    const source = fichier(
      'chien de garde 2 secondes',
      '',
      'variable appuis = canal',
      'variable consigne = 24 degres celsius',
      'variable historique = liste de nombres de 60 au plus',
      'variable automatique = vrai',
      '',
      'tache regulation toutes les 10 millisecondes, priorite haute, au plus 2 millisecondes, memoire 16 kilooctets, sur le coeur 1 :',
      '>variable volts = tension de sonde',
      '>si volts est plus grand que 1,5 volts :',
      '>>regler ventilateur a 60 %',
      '>sinon :',
      '>>regler ventilateur a 0 %',
      '>si elle depasse :',
      '>>noter "régulation en retard"',
      '',
      'tache rapport toutes les 1 minute :',
      '>ajouter 3 a historique',
      '>afficher "{nombre de historique} mesures"',
      '',
      'tache boutons :',
      '>pour chaque n dans appuis :',
      '>>changer automatique par non automatique',
      '',
      'quand bouton descend :',
      '>envoyer 1 dans appuis',
      '',
      'toutes les 500 millisecondes :',
      '>basculer led',
      '>si bouton est appuye :',
      '>>eteindre led',
    );
    const r = compiler(source);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)).toEqual([]);
    const m = r.application!.micrologiciel!;
    expect(m.carte).toBe('esp32-s3');
    expect(m.broches.map((b) => [b.nom, b.numero, b.mode])).toEqual([['led', 2, 'sortie'], ['bouton', 0, 'entree'], ['ventilateur', 5, 'modulation'], ['sonde', 4, 'analogique']]);
    expect(m.broches[1]!.tirage).toBe('haut');
    expect(m.broches[2]!.frequence).toBe(25_000);
    expect(m.broches[2]!.bornes).toEqual({ min: 0, max: 80 });
    expect(m.chienDeGarde).toBe(2_000_000);
    expect(m.taches.map((t) => [t.nom, t.periode, t.priorite, t.echeance, t.memoire, t.coeur])).toEqual([
      ['regulation', 10_000, 'haute', 2_000, 16_384, 1],
      ['rapport', 60_000_000, 'normale', undefined, 8_192, undefined],
      ['boutons', undefined, 'normale', undefined, 8_192, undefined],
    ]);
    expect(m.taches[0]!.depasse).toHaveLength(1);
    expect(m.evenements.map((e) => e.genre)).toEqual(['interruption', 'minuterie']);
    expect(m.evenements[1]!.genre === 'minuterie' && m.evenements[1]!.periode).toBe(500_000);
    expect(m.variables.map((v) => [v.nom, v.sorte, v.depart ?? v.borne ?? null])).toEqual([['appuis', 'canal', null], ['consigne', 'nombre', 24], ['historique', 'liste', 60], ['automatique', 'booleen', true]]);
    expect(m.corps).toEqual([expect.objectContaining({ type: 'broche', operation: 'allumer', broche: 'led' })]);
  });

  it('une broche nommée d’un mot du langage (« bouton ») reste une broche', () => {
    expect(erreurs(fichier('quand bouton change :', '>allumer led'))).toEqual([]);
  });
});

describe('le micrologiciel : les règles vérifiées par le compilateur', () => {
  it('la carte et ses broches', () => {
    expect(premiereErreur(programme('micrologiciel pour "carte-inconnue" :', '>attendre 1 seconde'))).toContain('la carte « carte-inconnue » n\'est pas encore connue ; cartes connues : "esp32-s3", "esp32"');
    expect(premiereErreur(programme('branchements :', '>led sur la broche 2 en sortie', '>voyant sur la broche 2 en sortie', '', ...DEMARRAGE))).toContain('la broche 2 est déjà prise par « led » (ligne 2)');
    expect(premiereErreur(programme('branchements :', '>led sur la broche 28 en sortie', '', ...DEMARRAGE))).toContain('la broche 28 de l\'ESP32-S3 ne se branche pas : elle sert à la mémoire flash');
    expect(premiereErreur(programme('branchements :', '>led sur la broche 60 en sortie', '', ...DEMARRAGE))).toContain('la broche 60 n\'existe pas sur l\'ESP32-S3');
    expect(premiereErreur(programme('branchements :', '>led sur la broche 2 en sortie', '>sonde sur la broche 15 en analogique', '', ...DEMARRAGE))).toContain('la broche 15 de l\'ESP32-S3 n\'est pas analogique ; broches analogiques (ADC1, le Wi-Fi garde l\'ADC2) : 1, 2, 3');
    expect(premiereErreur(programme('branchements :', '>led sur la broche 35 en sortie', '', 'micrologiciel pour "esp32" :', '>allumer led'))).toContain('la broche 35 de l\'ESP32 est en entrée seulement');
    expect(premiereErreur(programme('branchements :', '>v sur la broche 5 en modulation a 25 metres', '', 'micrologiciel pour "esp32-s3" :', '>attendre 1 seconde'))).toContain('la fréquence d\'une modulation s\'écrit en hertz');
  });

  it('chaque broche s’emploie selon son mode', () => {
    expect(premiereErreur(fichier('tache t :', '>allumer bouton'))).toContain('« allumer bouton » : « bouton » est une entrée ; on lit son état : bouton est appuye');
    expect(premiereErreur(fichier('tache t :', '>regler led a 50 %'))).toContain('« regler led a … % » est pour une broche en modulation ; « led » est une sortie : allumer, eteindre ou basculer');
    expect(premiereErreur(fichier('tache t :', '>allumer ventilateur'))).toContain('on la règle : regler ventilateur a 60 %');
    expect(premiereErreur(fichier('tache t :', '>regler ventilateur a 90 %'))).toContain('« ventilateur » se règle entre 0 et 80 % (ligne 4) ; 90 % n\'y est pas');
    expect(premiereErreur(fichier('tache t :', '>regler ventilateur a 2 volts'))).toContain('« regler ventilateur » attend un rapport en pourcents (regler ventilateur a 60 %) ; la valeur est une tension (V)');
    expect(premiereErreur(fichier('tache t :', '>variable v = tension de led'))).toContain('« tension de led » lit une broche en analogique ; « led » est une sortie');
    expect(premiereErreur(fichier('tache t :', '>si sonde est haut :', '>>allumer led'))).toContain('lisez « tension de sonde »');
    expect(premiereErreur(fichier('tache t :', '>allumer lampe'))).toContain('« lampe » n\'est pas une broche nommée dans « branchements : »');
    expect(premiereErreur(fichier('quand led monte :', '>eteindre led'))).toContain('« quand led monte » attend une entrée ; « led » est une sortie');
  });

  it('une interruption et une minuterie ne font que ce qui est court et sûr', () => {
    const court = 'seulement ce qui est court et sûr';
    expect(premiereErreur(fichier('quand bouton descend :', '>afficher "appui"'))).toContain(court);
    expect(premiereErreur(fichier('quand bouton descend :', '>attendre 1 seconde'))).toContain('« attendre » réserve de la mémoire ou attend');
    expect(premiereErreur(fichier('quand bouton descend :', '>variable l = [1, 2]'))).toContain('une liste réserve de la mémoire ou attend');
    expect(premiereErreur(fichier('variable historique = liste de nombres de 10 au plus', 'toutes les 1 seconde :', '>ajouter 1 a historique'))).toContain('« ajouter » ou « retirer »');
    expect(premiereErreur(programme('fonction etiquette avec n :', '>rendre "n° {n}"', '', ...BRANCHEMENTS, 'variable compte = 0', 'quand bouton descend :', '>changer compte par etiquette(compte)', '', ...DEMARRAGE))).toContain('(dans la fonction « etiquette », ligne 1)');
    // Ce qui est permis : des nombres, des booléens, les broches, un canal de la carte, une fonction de calcul.
    expect(erreurs(programme('fonction double avec n :', '>rendre n * 2', '', ...BRANCHEMENTS, 'variable compte = 0', 'variable appuis = canal', 'quand bouton descend :', '>changer compte par double(compte) + 1', '>si compte est plus grand que 10 :', '>>changer compte par 0', '>envoyer compte dans appuis', '>basculer led', '', ...DEMARRAGE))).toEqual([]);
  });

  it('les tâches : période, échéance, cœur, mémoire, listes bornées', () => {
    expect(premiereErreur(fichier('tache t toutes les 10 metres :', '>basculer led'))).toContain('la période d\'une tâche est une durée écrite avec son unité');
    expect(premiereErreur(fichier('tache t toutes les 500 microsecondes :', '>basculer led'))).toContain('une tâche se réveille au plus souvent toutes les 1 milliseconde');
    expect(premiereErreur(fichier('tache t toutes les 10 millisecondes, au plus 20 millisecondes :', '>basculer led'))).toContain('l\'échéance de « t » (20 ms) dépasse sa période (10 ms)');
    expect(premiereErreur(fichier('tache t toutes les 10 millisecondes :', '>basculer led', '>si elle depasse :', '>>eteindre led'))).toContain('« si elle depasse » va avec une échéance');
    expect(premiereErreur(fichier('tache t, sur le coeur 2 :', '>basculer led'))).toContain('l\'ESP32-S3 a 2 cœurs : 0 et 1');
    expect(premiereErreur(fichier('tache t, memoire 1 kilooctet :', '>basculer led'))).toContain('la mémoire d\'une tâche va de 2 ko à 256 ko');
    expect(premiereErreur(fichier('tache t :', '>variable l = []', '>ajouter 1 a l'))).toContain('dans la tâche « t », « ajouter » va à une liste bornée');
    expect(erreurs(fichier('tache t :', '>variable l = liste de nombres de 5 au plus', '>ajouter 1 a l'))).toEqual([]);
    expect(premiereErreur(fichier('chien de garde 50 millisecondes'))).toContain('le chien de garde attend au moins 100 millisecondes');
    expect(premiereErreur(fichier('tache t :', '>lancer tache f(1) dans x'))).toContain('« lancer tache » n\'y est pas permis');
    const lourd = Array.from({ length: 12 }, (_, i) => [`tache t${i}, memoire 32 kilooctets :`, '>basculer led']).flat();
    expect(premiereErreur(fichier(...lourd))).toContain('dépasse ce que l\'ESP32-S3 offre aux tâches (320 ko)');
  });

  it('les variables de la carte et le fichier lui-même', () => {
    expect(premiereErreur(fichier('variable nom = "station"'))).toContain('une variable de la carte est un nombre, un booléen, un canal ou une liste bornée');
    expect(premiereErreur(fichier('variable appuis = canal', 'tache t :', '>envoyer "x" dans appuis'))).toContain('le canal de la carte « appuis » passe d\'une tâche à l\'autre des nombres ou des booléens');
    expect(premiereErreur(programme(...BRANCHEMENTS, 'tache t :', '>basculer led'))).toContain('vont avec un bloc « micrologiciel pour "esp32-s3" : »');
    expect(premiereErreur(programme(...BRANCHEMENTS, ...DEMARRAGE, '', 'programme :', '>afficher 1'))).toContain('un fichier est un programme ou un micrologiciel, pas les deux');
  });
});

describe('défaut trouvé en écrivant le régulateur de serre (1er déc. 2026)', () => {
  it('une constante n’est pas recopiée dans un bloc qui ne la nomme que dans un texte entre guillemets', () => {
    const lit = (source: string) => compiler(source).application!.programme!.corps.some((a) => a.type === 'locale' && a.nom === 'surchauffe');
    expect(lit(programme('constante surchauffe = 35', '', 'programme :', '>afficher "Alerte : surchauffe"'))).toBe(false);
    // Lue dans des accolades ou dans un calcul, elle l'est.
    expect(lit(programme('constante surchauffe = 35', '', 'programme :', '>afficher "Seuil : {surchauffe}"'))).toBe(true);
    expect(lit(programme('constante surchauffe = 35', '', 'programme :', '>afficher surchauffe + 1'))).toBe(true);
  });
});
