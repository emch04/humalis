import { describe, it, expect } from 'vitest';
import { analyser } from '../src/lexer/lexer.js';
import { analyserSyntaxe } from '../src/parser/parser.js';
import { compiler } from '../src/compilateur.js';
import { reglesDesExperiences } from '../src/ri/experiences.js';
import { programme, erreurs, avertissements } from './analyse/aide.js';

const syntaxe = (source: string) => analyserSyntaxe(analyser(source));

const CONNEXION = programme(
  'experience "connexion" :',
  '>variante "nuit" pour 50 %',
  '>variante "rouge" pour 50 %',
  '',
  'page "connexion" :',
  '>titre "Connexion"',
  '>selon l\'experience "connexion" :',
  '>>cas "nuit" :',
  '>>>texte "Content de te revoir"',
  '>>cas "rouge" :',
  '>>>texte "Bon retour"',
  '>si l\'experience "connexion" est "nuit" :',
  '>>texte "Bonne soirée"',
  '>bouton "Entrer"',
  '>quand l\'utilisateur clique sur "Entrer" :',
  '>>compter la reussite de l\'experience "connexion"',
);

describe('les phrases des expériences', () => {
  it('lit le bloc, ses variantes et leurs poids', () => {
    const p = syntaxe(CONNEXION);
    expect(p.experiences).toEqual([
      {
        type: 'Experience',
        nom: 'connexion',
        variantes: [
          { nom: 'nuit', poids: 50, ligne: 2 },
          { nom: 'rouge', poids: 50, ligne: 3 },
        ],
        ligne: 1,
      },
    ]);
  });

  it('lit la forme courte « entre … et … » à parts égales', () => {
    const deux = syntaxe('experience "connexion" entre "nuit" et "rouge"\npage "a" :\n    titre "A"');
    expect(deux.experiences?.[0]?.variantes.map((v) => [v.nom, v.poids])).toEqual([['nuit', 50], ['rouge', 50]]);
    const trois = syntaxe('experience "accueil" entre "a", "b" et "c"\npage "a" :\n    titre "A"');
    // 100 ne se divise pas par 3 : le reste va à la première.
    expect(trois.experiences?.[0]?.variantes.map((v) => [v.nom, v.poids])).toEqual([['a', 34], ['b', 33], ['c', 33]]);
  });

  it('lit « gagnante » et « depuis la source »', () => {
    const p = syntaxe(programme(
      'source "centrale" :',
      '>adresse "https://api.exemple.fr"',
      'experience "connexion" depuis la source "centrale" :',
      '>variante "nuit" pour 70 %',
      '>variante "rouge" pour 30 %',
      '>gagnante "nuit"',
      'page "a" :',
      '>titre "A"',
    ));
    expect(p.experiences?.[0]).toMatchObject({ nom: 'connexion', source: { nom: 'centrale', ligne: 3 }, gagnante: { nom: 'nuit', ligne: 6 } });
  });

  it('lit la valeur, la condition et la réussite', () => {
    const { application, diagnostics } = compiler(CONNEXION);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(application!.experiences).toEqual([{ nom: 'connexion', variantes: [{ nom: 'nuit', poids: 50 }, { nom: 'rouge', poids: 50 }], ligne: 1 }]);
    const texte = JSON.stringify(application!.ecrans);
    expect(texte).toContain('{"type":"experience","nom":"connexion"}');
    expect(texte).toContain('"type":"reussiteExperience","nom":"connexion"');
  });

  it('se lit aussi dans une action', () => {
    const source = programme(
      'experience "accueil" entre "a" et "b"',
      'page "accueil" :',
      '>titre "Accueil"',
      '>variable message = ""',
      '>texte message',
      '>bouton "Voir"',
      '>quand l\'utilisateur clique sur "Voir" :',
      '>>selon l\'experience "accueil" :',
      '>>>cas "a" :',
      '>>>>changer message par "A"',
      '>>>cas "b" :',
      '>>>>changer message par "B"',
    );
    expect(erreurs(source)).toEqual([]);
  });

  it('rend les règles au format du pack', () => {
    const { application } = compiler(CONNEXION);
    expect(reglesDesExperiences(application!.experiences ?? [])).toEqual({
      flags: {
        connexion: {
          type: 'string',
          default: 'nuit',
          namespace: 'connexion',
          variants: [
            { name: 'nuit', value: 'nuit', weight: 50 },
            { name: 'rouge', value: 'rouge', weight: 50 },
          ],
        },
      },
    });
  });

  it('une gagnante donne 100 % à sa variante', () => {
    const { application } = compiler(CONNEXION.replace('pour 50 %\n\n', 'pour 50 %\n    gagnante "rouge"\n\n'));
    expect(application!.experiences?.[0]?.gagnante).toBe('rouge');
    expect(reglesDesExperiences(application!.experiences ?? []).flags.connexion.variants.map((v) => v.weight)).toEqual([0, 100]);
  });

  it('« experience » reste un nom ordinaire ailleurs', () => {
    expect(erreurs(programme('page "a" :', '>titre "A"', '>variable experience = 3', '>texte "{experience}"'))).toEqual([]);
  });
});

describe('les erreurs des expériences', () => {
  it('des poids qui ne font pas 100 %', () => {
    expect(erreurs(programme('experience "connexion" :', '>variante "nuit" pour 50 %', '>variante "rouge" pour 40 %', 'page "a" :', '>titre "A"'))).toEqual([
      '1 : les variantes de l\'expérience « connexion » font 90 % en tout ; il faut 100 %.',
    ]);
  });

  it('une seule variante, une variante en double, un poids hors de 0 à 100', () => {
    expect(erreurs(programme('experience "connexion" :', '>variante "nuit" pour 100 %', 'page "a" :', '>titre "A"'))).toEqual([
      '1 : l\'expérience « connexion » a une seule variante ; il en faut au moins deux.',
    ]);
    expect(erreurs(programme('experience "connexion" :', '>variante "nuit" pour 50 %', '>variante "nuit" pour 50 %', 'page "a" :', '>titre "A"'))).toEqual([
      '3 : la variante « nuit » est déjà dans l\'expérience « connexion ».',
    ]);
    expect(erreurs(programme('experience "connexion" :', '>variante "nuit" pour 150 %', '>variante "rouge" pour -50 %', 'page "a" :', '>titre "A"'))).toContain(
      '2 : le poids de la variante « nuit » va de 0 à 100 % : 150 % ne se peut pas.',
    );
  });

  it('un poids sans « % »', () => {
    expect(() => syntaxe(programme('experience "connexion" :', '>variante "nuit" pour 50', '>variante "rouge" pour 50 %'))).toThrow(
      'le poids de la variante « nuit » s\'écrit en pourcentage : variante "nuit" pour 50 %',
    );
  });

  it('une expérience inconnue, avec la plus proche', () => {
    expect(erreurs(programme('experience "connexion" entre "nuit" et "rouge"', 'page "a" :', '>titre "A"', '>si l\'experience "conexion" est "nuit" :', '>>texte "x"'))).toEqual([
      '4 : il n\'y a pas d\'expérience « conexion ». Voulais-tu dire « connexion » ?',
    ]);
    expect(erreurs(programme('page "a" :', '>titre "A"', '>bouton "B"', '>quand l\'utilisateur clique sur "B" :', '>>compter la reussite de l\'experience "accueil"'))).toEqual([
      '5 : il n\'y a pas d\'expérience « accueil ». Déclare-la en haut du fichier : experience "accueil" entre "a" et "b".',
    ]);
  });

  it('une variante inconnue dans un cas, une condition ou la gagnante', () => {
    const base = ['experience "connexion" entre "nuit" et "rouge"', 'page "a" :', '>titre "A"'];
    expect(erreurs(programme(...base, '>selon l\'experience "connexion" :', '>>cas "nuit" :', '>>>texte "n"', '>>cas "bleu" :', '>>>texte "b"'))).toEqual([
      '7 : « bleu » n\'est pas une variante de l\'expérience « connexion » (nuit, rouge).',
    ]);
    expect(erreurs(programme(...base, '>si l\'experience "connexion" est "Nuit" :', '>>texte "n"'))).toEqual([
      '4 : « Nuit » n\'est pas une variante de l\'expérience « connexion » (nuit, rouge).',
    ]);
    expect(erreurs(programme('experience "connexion" :', '>variante "nuit" pour 50 %', '>variante "rouge" pour 50 %', '>gagnante "bleu"', 'page "a" :', '>titre "A"'))).toEqual([
      '4 : « bleu » n\'est pas une variante de l\'expérience « connexion » (nuit, rouge).',
    ]);
  });

  it('une variante inconnue dans un « selon » d\'action', () => {
    expect(erreurs(programme(
      'experience "accueil" entre "a" et "b"',
      'page "accueil" :',
      '>titre "Accueil"',
      '>bouton "Voir"',
      '>quand l\'utilisateur clique sur "Voir" :',
      '>>selon l\'experience "accueil" :',
      '>>>cas "c" :',
      '>>>>afficher "C"',
    ))).toEqual(['7 : « c » n\'est pas une variante de l\'expérience « accueil » (a, b).']);
  });

  it('une expérience en double, une source inconnue, un nom illisible', () => {
    expect(erreurs(programme('experience "connexion" entre "nuit" et "rouge"', 'experience "connexion" entre "a" et "b"', 'page "a" :', '>titre "A"'))).toEqual([
      '2 : l\'expérience « connexion » est déjà déclarée ligne 1.',
    ]);
    expect(erreurs(programme('experience "connexion" depuis la source "centrale" :', '>variante "nuit" pour 50 %', '>variante "rouge" pour 50 %', 'page "a" :', '>titre "A"'))).toEqual([
      '1 : il n\'y a pas de source « centrale ». Déclare-la avec un bloc source "centrale" : et son adresse.',
    ]);
    expect(erreurs(programme('experience "page de connexion" entre "a" et "b"', 'page "a" :', '>titre "A"'))).toEqual([
      '1 : le nom d\'une expérience ne prend que des lettres sans accent, des chiffres et des tirets : « page de connexion » ne convient pas (par exemple « page-de-connexion »).',
    ]);
  });

  it('une route « experiences » du serveur, une source à jeton secret', () => {
    expect(erreurs(programme(
      'experience "connexion" entre "nuit" et "rouge"',
      'serveur "app" :',
      '>donnee note :',
      '>>texte : texte',
      '>route "experiences" :',
      '>>tout le monde peut lire note',
      'page "a" :',
      '>titre "A"',
    ))).toContain('5 : la route « experiences » est prise par les expériences du programme (/api/experiences/mesures et /api/experiences/resultats) : choisis un autre nom.');
    expect(erreurs(programme(
      'serveur "app" :',
      '>donnee note :',
      '>>texte : texte',
      '>route "notes" :',
      '>>tout le monde peut lire note',
      'source "meteo" :',
      '>adresse "https://api.meteo.example"',
      '>jeton secret depuis l\'environnement "METEO_CLE"',
      'experience "connexion" depuis la source "meteo" :',
      '>variante "nuit" pour 50 %',
      '>variante "rouge" pour 50 %',
      'page "a" :',
      '>titre "A"',
    ))).toContain('9 : l\'expérience « connexion » parle directement à la source « meteo », dont la clé est secrète : les pages ne peuvent pas y aller sans passer par le serveur. Garde la source sans jeton secret pour ses routes experiences/regles et experiences/mesures.');
  });

  it('une variante jamais tirée est signalée', () => {
    expect(avertissements(programme('experience "connexion" :', '>variante "nuit" pour 100 %', '>variante "rouge" pour 0 %', 'page "a" :', '>titre "A"'))).toEqual([
      '3 : la variante « rouge » a 0 % : personne ne la voit (pour finir le test, écris plutôt « gagnante "nuit" »).',
    ]);
  });
});
