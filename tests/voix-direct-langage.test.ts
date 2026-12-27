import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { verifierVoixPourLaCible } from '../src/cibles/voix.js';

// Parler en direct avec une IA, suivre l'appel, arrêter un son, revenir en bas d'un fil :
// ce que le langage lit et ce qu'il refuse, avant toute cible.

const SOURCE_API = [
  'source "api" :',
  '    adresse "https://api.exemple.org"',
  '    session astratra',
  '    donnee message :',
  '        texte : texte',
  '    route "assistant/direct" :',
  '        parler en direct',
  '    route "conversations/:conversation/direct" :',
  '        parler en direct',
  '    route "messages" :',
  '        lire une liste de message',
];

const PAGE = [
  'page "assistant" :',
  '    variable appel = rien',
  '    variable numero = "c1"',
  '    bouton "En direct"',
  '    quand l\'utilisateur clique sur "En direct" :',
  '        parler en direct avec "assistant/direct" de la source "api" dans appel avec conversation = numero',
  '    si appel n\'est pas rien :',
  '        texte appel.etat',
  '        texte "{appel.entendu} {appel.dit} {appel.fin}"',
  '        si appel.duree est superieur a 60 :',
  '            texte "{appel.duree} secondes"',
  '        si appel.niveau est superieur a 0,5 :',
  '            texte "fort"',
  '    si micro est coupe :',
  '        texte "Micro coupé"',
  '    bouton "Raccrocher"',
  '    quand l\'utilisateur clique sur "Raccrocher" :',
  '        raccrocher',
  '    bouton "Couper"',
  '    quand l\'utilisateur clique sur "Couper" :',
  '        couper micro',
  '    bouton "Activer"',
  '    quand l\'utilisateur clique sur "Activer" :',
  '        activer micro',
  '    bouton "Silence"',
  '    quand l\'utilisateur clique sur "Silence" :',
  '        couper la parole',
];

const lignes = (...l: string[]) => l.join('\n');
const programme = (...page: string[]) => lignes(...SOURCE_API, '', ...page);
const erreurs = (source: string) => compiler(source).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne}: ${d.message}`);
const clic = (...actions: string[]) => ['    bouton "Aller"', '    quand l\'utilisateur clique sur "Aller" :', ...actions.map((a) => `        ${a}`)];
const ecran = (source: string) => {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return JSON.stringify(application!.ecrans);
};

describe('parler en direct : ce que le langage lit', () => {
  it('ouvre la conversation, avec ses valeurs et sa variable', () => {
    const texte = ecran(programme(...PAGE));
    expect(texte).toContain('"type":"voix","operation":"parler","source":"api","adresse":"assistant/direct"');
    expect(texte).toContain('"parametres":[{"cle":"conversation","valeur":{"type":"variable","nom":"numero"}}],"variable":"appel"');
  });

  it('accepte « avec … » avant « dans », et une valeur au milieu de l\'adresse', () => {
    const texte = ecran(programme('page "a" :', '    variable appel = rien', '    variable c = "1"', ...clic('parler en direct avec "conversations/{c}/direct" de la source "api" avec langue = "fr" dans appel')));
    expect(texte).toContain('"morceaux":[{"texte":"conversations/"},{"valeur":{"type":"variable","nom":"c"}},{"texte":"/direct"}]');
    expect(texte).toContain('"cle":"langue"');
  });

  it('les gestes d\'une page qui parle en direct visent la conversation, sans bloc serveur', () => {
    const texte = ecran(programme(...PAGE));
    for (const operation of ['raccrocher', 'couperMicro', 'activerMicro', 'couperParole']) expect(texte).toContain(`"type":"voix","operation":"${operation}"`);
    expect(texte).toContain('"type":"voix","etat":"microCoupe"');
    expect(texte).not.toContain('gesteReunion');
  });

  it('dans une page sans « parler en direct », les gestes restent ceux des appels entre personnes', () => {
    const serveur = ['serveur "s" :', '    roles client', '    salle "conseil" pour client'];
    const texte = compiler(lignes(...serveur, '', ...SOURCE_API.map((l) => l.replace('    session astratra', '    cache 1 minute')), '', 'page "reunion" :', '    reunion "conseil"', ...clic('couper micro'), '', 'page "assistant" :', '    variable appel = rien', '    bouton "Parler"', '    quand l\'utilisateur clique sur "Parler" :', '        parler en direct avec "assistant/direct" de la source "api" dans appel', ...clic('couper micro')));
    expect(texte.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const [reunion, assistant] = texte.application!.ecrans;
    expect(JSON.stringify(reunion)).toContain('"type":"gesteReunion","geste":"couperMicro"');
    expect(JSON.stringify(reunion)).not.toContain('"type":"voix"');
    expect(JSON.stringify(assistant)).toContain('"type":"voix","operation":"couperMicro"');
    expect(JSON.stringify(assistant)).not.toContain('gesteReunion');
  });
});

describe('parler en direct : ce que le langage refuse', () => {
  const parler = (phrase: string, ...variables: string[]) => erreurs(programme('page "a" :', ...(variables.length ? variables : ['    variable appel = rien']), ...clic(phrase)));

  it('une route qui ne dit pas « parler en direct »', () => {
    expect(parler('parler en direct avec "messages" de la source "api" dans appel').join()).toContain('n\'ouvre pas de conversation');
  });
  it('une route inconnue, une source inconnue', () => {
    expect(parler('parler en direct avec "rien/du/tout" de la source "api" dans appel').join()).toContain('aucune route « rien/du/tout »');
    expect(parler('parler en direct avec "assistant/direct" de la source "autre" dans appel').join()).toContain('aucune source « autre »');
  });
  it('sans source, ou sans variable', () => {
    expect(parler('parler en direct avec "assistant/direct" dans appel').join()).toContain('de la source');
    expect(parler('parler en direct avec "assistant/direct" de la source "api"').join()).toContain('dans');
  });
  it('une variable qui n\'est pas à rien', () => {
    expect(parler('parler en direct avec "assistant/direct" de la source "api" dans appel', '    variable appel = 3').join()).toContain('Déclarez variable appel = rien');
  });
  it('un champ inconnu de l\'appel', () => {
    expect(erreurs(programme(...PAGE, '    si appel n\'est pas rien :', '        texte appel.vitesse')).join()).toContain('vitesse');
  });
  it('hors d\'un événement : le micro ne s\'ouvre jamais seul', () => {
    expect(erreurs(programme('page "a" :', '    variable appel = rien', '    parler en direct avec "assistant/direct" de la source "api" dans appel')).join()).toContain('parler en direct');
    expect(erreurs(programme('page "a" :', '    variable appel = rien', '    quand la page se charge :', '        parler en direct avec "assistant/direct" de la source "api" dans appel')).join()).toContain('geste');
  });
  it('une requête ordinaire vers la route d\'une conversation', () => {
    expect(parler('envoyer requete vers "assistant/direct" de la source "api" dans appel').join()).toContain('parler en direct');
  });
  it('un jeton qui partirait dans l\'adresse, un jeton secret', () => {
    const avecJeton = (jeton: string) => erreurs(programme('page "a" :', '    variable appel = rien', ...clic('parler en direct avec "assistant/direct" de la source "api" dans appel')).replace('    session astratra', `    ${jeton}`));
    expect(avecJeton('jeton public "abc" dans le parametre "cle"').join()).toContain('jamais dans l\'adresse');
    expect(avecJeton('jeton secret depuis l\'environnement "CLE"').join()).toContain('jeton secret');
  });
  it('un nom de valeur qui sert au jeton', () => {
    expect(parler('parler en direct avec "assistant/direct" de la source "api" dans appel avec token = "x"').join()).toContain('jamais dans l\'adresse');
  });
  it('un geste de conversation alors qu\'aucune page ne parle en direct', () => {
    expect(erreurs(programme('page "a" :', ...clic('couper la parole'))).join()).toContain('parler en direct avec');
  });
  it('les cibles sans micro disent la phrase et la ligne', () => {
    const { application } = compiler(programme(...PAGE));
    for (const cible of ['web', 'desktop', 'apple', 'android', 'windows']) expect(verifierVoixPourLaCible(application!, cible)).toEqual([]);
    for (const cible of ['statique', 'godot', 'c', 'unreal']) {
      const [refus] = verifierVoixPourLaCible(application!, cible);
      expect(refus).toMatchObject({ gravite: 'erreur', ligne: 18 });
      expect(refus!.message).toContain('parler en direct');
    }
  });
});

describe('parler en direct partout, écrire pendant l\'appel', () => {
  const PARTOUT = 'parler en direct partout avec "assistant/direct" de la source "api" dans appel';
  const partagee = (...page: string[]) => lignes(...SOURCE_API, '', 'variable appel = rien avec partagee', '', ...page);

  it('« partout » se lit, et l\'appel sans ce mot ne change pas', () => {
    const texte = ecran(partagee('page "a" :', ...clic(PARTOUT + ' avec langue = "fr"')));
    expect(texte).toContain('"operation":"parler","source":"api"');
    expect(texte).toContain('"partout":true');
    expect(ecran(programme(...PAGE))).not.toContain('partout');
  });
  it('demande une variable partagée : une page fermée ne suivrait plus l\'appel', () => {
    expect(erreurs(programme('page "a" :', '    variable appel = rien', ...clic(PARTOUT))).join()).toContain('variable appel = rien avec partagee');
  });
  it('les gestes d\'une autre page visent l\'appel, même dans une application avec un serveur', () => {
    const source = lignes('serveur "s" :', '    roles client', '', ...SOURCE_API.map((l) => l.replace('    session astratra', '    cache 1 minute')), '', 'variable appel = rien avec partagee', '',
      'page "a" :', ...clic(PARTOUT), '', 'page "b" :', '    si appel n\'est pas rien :', '        texte appel.etat', ...clic('raccrocher'));
    const { application, diagnostics } = compiler(source);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(JSON.stringify(application!.ecrans[1])).toContain('"type":"voix","operation":"raccrocher"');
  });
  it('« ecrire … pendant l\'appel » : un champ, un texte, une variable', () => {
    const texte = ecran(partagee('page "a" :', '    champ "Message"', ...clic(PARTOUT, 'ecrire champ "Message" pendant l\'appel', 'ecrire "Bonjour {1 + 1}" pendant l\'appel')));
    expect(texte.match(/"type":"voix","operation":"ecrire","texte":/g)).toHaveLength(2);
  });
  it('n\'est pas prise pour l\'écriture d\'un fichier, et l\'inverse', () => {
    expect(ecran(partagee('page "a" :', '    champ "Message"', ...clic(PARTOUT, 'ecrire champ "Message" pendant l\'appel')))).not.toContain('Fichier');
    expect(erreurs(partagee('page "a" :', ...clic('ecrire "x" pendant'))).length).toBeGreaterThan(0);
  });
  it('refuse d\'écrire sans conversation dans le programme, une liste, hors d\'un événement', () => {
    expect(erreurs(lignes('page "a" :', ...clic('ecrire "x" pendant l\'appel'))).join()).toContain('parler en direct avec');
    expect(erreurs(partagee('page "a" :', '    variable l = ["a"]', ...clic(PARTOUT, 'ecrire l pendant l\'appel'))).join()).toContain('un texte');
    expect(erreurs(partagee('page "a" :', ...clic(PARTOUT), '    ecrire "x" pendant l\'appel')).join()).toContain('ecrire … pendant');
  });
});

describe('arreter le son, revenir en bas d\'un fil', () => {
  it('« si un son joue », « si aucun son … » par la négation, « arreter le son »', () => {
    const texte = ecran(lignes('page "a" :', '    si un son joue :', '        texte "Lecture"', '    si non un son joue :', '        texte "Silence"', ...clic('arreter le son')));
    expect(texte).toContain('"type":"voix","etat":"sonJoue"');
    expect(texte).toContain('"operateur":"faux"');
    expect(texte).toContain('"type":"voix","operation":"arreterSons"');
  });

  const FIL = ['page "a" :', '    variable messages = ["a", "b"]', '    colonne "fil" avec defilement interne depuis le bas :', '        pour chaque m dans messages :', '            texte m'];
  it('nomme le fil, dit s\'il est remonté et y revient', () => {
    const texte = ecran(lignes(...FIL, '    si "fil" est remonte :', '        texte "Plus bas"', ...clic('aller en bas de "fil"')));
    expect(texte).toContain('"type":"voix","etat":"filRemonte","fil":"bloc_fil"');
    expect(texte).toContain('"type":"voix","operation":"basDuFil","fil":"bloc_fil"');
    expect(texte).toContain('"id":"bloc_fil"');
    expect(ecran(lignes(...FIL, '    si "fil" n\'est pas remonte :', '        texte "En bas"'))).toContain('"operateur":"faux"');
  });
  it('refuse un fil inconnu, ou qui ne part pas du bas', () => {
    expect(erreurs(lignes(...FIL, ...clic('aller en bas de "autre"'))).join()).toContain('« autre »');
    expect(erreurs(lignes(...FIL.map((l) => l.replace(' depuis le bas', '')), '    si "fil" est remonte :', '        texte "x"')).join()).toContain('depuis le bas');
  });
});
