import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { erreurs, programme } from './analyse/aide.js';

/**
 * Ce qu'un composant reçoit garde son type : une liste garde ses champs (« points dont memoire … » disait que « memoire »
 * n'est pas déclarée), un nombre sa mise en forme (« 57.9 % » au lieu de « 57,9 % », 1440 sans espace).
 */
const SOURCE = [
  'source "suivi" :', '>adresse "https://api.exemple.org"', '>donnee point :', '>>memoire : nombre', '>>vu_le : date', '>donnee machine :', '>>nom : texte', '>>evolution : nombre', '>>points : liste de point',
  '>route "machines" :', '>>lire une liste de machine', '',
];
const PAGE = (...usages: string[]) => ['page "accueil" :', '>variable machines = []', '>titre "Essai"', '>quand la page se charge :', '>>envoyer requete vers "machines" de la source "suivi" dans machines', ...usages];
const options = { nom: 'Essai', source: 'a.humalis', adresse: 'https://s.exemple.org' } as never;
const tout = (f: Map<string, unknown>, motif = /./) => [...f].filter(([n, v]) => typeof v === 'string' && motif.test(n)).map(([, v]) => v).join('\n');
const application = (...lignes: string[]) => {
  const c = compiler(programme(...lignes));
  expect(c.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return c.application! as never;
};

describe('le type de ce qu’un composant reçoit', () => {
  const COURBE = ['composant "Courbe" :', '>parametre points', '>parametre evolution', '>calcul connus = points dont memoire n\'est pas rien', '>texte "{nombre de connus} points, {evolution} %"', '>pour chaque p dans points :', '>>texte "{p.memoire} {p.vu_le}"', ''];
  const USAGE = ['>pour chaque m dans machines :', '>>Courbe avec points m.points et evolution m.evolution'];

  it('une liste d’une source garde ses champs, un nombre sa mise en forme, une date aussi', () => {
    const a = application(...SOURCE, ...COURBE, ...PAGE(...USAGE));
    const web = tout(genererProjetMoteur(a, options) as never, /humalis\/composants\.js$/);
    expect(web).toMatch(/formaterNombre\(evolution(\.v|\(\))?\)/);
    expect(web).toMatch(/formaterNombre\(p\.v\.memoire\)/);
    expect(web).toMatch(/formaterDate\(p\.v\.vuLe\)/);
    expect(tout(genererProjetApple(a, options).fichiers, /Composant/)).toMatch(/formaterNombre\(evolution\)/);
    expect(tout(genererProjetAndroid(a, options).fichiers, /Composant/)).toMatch(/formaterNombre\(evolution\)/);
    expect(tout(genererProjetWindows(a, options).fichiers, /Composant/)).toMatch(/V\.Nombre\(/);
  });
  it('un champ qui n’existe pas est dit, avec les vrais', () => {
    expect(erreurs(programme(...SOURCE, ...COURBE.map((l) => l.replace('dont memoire', 'dont memoir')), ...PAGE(...USAGE)))[0]).toMatch(/« memoir » n'est pas un champ.*memoire/);
  });
  it('un composant placé dans un autre reçoit le type passé de proche en proche, quel que soit leur ordre', () => {
    const ligne = ['composant "Etiquette" :', '>parametre total', '>texte "{total} €"', ''], bloc = ['composant "Panneau" :', '>parametre montant', '>Etiquette avec total montant', ''];
    for (const ordre of [[...ligne, ...bloc], [...bloc, ...ligne]]) {
      const a = application(...ordre, 'page "accueil" :', '>titre "Essai"', '>Panneau avec montant 1440');
      expect(tout(genererProjetMoteur(a, options) as never, /humalis\/composants\.js$/)).toMatch(/formaterNombre\(total/);
      expect(tout(genererProjetStatique(a, options) as never, /index\.html$/)).toMatch(/1\s440/);
    }
  });
  it('un composant modifie ou supprime la fiche reçue, même quand l’API nomme sa règle d’après sa réponse', () => {
    const source = SOURCE.flatMap((l) => (l === '>>lire une liste de machine' ? [l, '>>supprimer reponse', '>>modifier reponse'] : l === '>donnee machine :' ? ['>donnee reponse :', '>>ok : booleen', l] : [l]));
    const actions = (nom: string) => ['>>bouton "Retirer"', '>>quand l\'utilisateur clique sur "Retirer" :', `>>>supprimer ${nom} de "machines" de la source "suivi"`, `>>>modifier ${nom} dans "machines" de la source "suivi" avec ok = vrai`];
    application(...source, 'composant "Fiche" :', '>parametre recues', '>parametre recue', ...actions('recue').map((l) => l.slice(1)), '>pour chaque m dans recues dont nom n\'est pas rien :', ...actions('m').map((l) => l.replace('Retirer', 'Oter').replace('Retirer', 'Oter')), '', ...PAGE('>pour chaque m dans machines :', '>>Fiche avec recues machines et recue m'));
    // Dans une page, la fiche vient d'être lue : la règle se vérifie.
    expect(erreurs(programme(...source, ...PAGE('>pour chaque m dans machines :', ...actions('m'))))[0]).toContain('attend un « reponse »');
  });
  it('il ne refuse rien de plus : un composant qui se compilait se compile toujours', () => {
    // « nombre de » compte aussi les lettres d'un texte sur le web ; une comparaison entre sortes différentes est fausse, sans plus.
    application('composant "Nom" :', '>parametre nom_recu', '>parametre total', '>calcul longueur = nombre de nom_recu', '>texte "{nom_recu} {longueur}"', '>si total est superieur a nom_recu :', '>>texte "Plus"', '>si total est vide :', '>>texte "Vide"', '', 'page "accueil" :', '>titre "Essai"', '>Nom avec nom_recu "Ada" et total 3');
  });
  it('des types différents d’un emploi à l’autre : la valeur s’écrit telle quelle, comme avant', () => {
    const a = application('composant "Case" :', '>parametre valeur_lue', '>texte "{valeur_lue}"', '', 'page "accueil" :', '>titre "Essai"', '>Case avec valeur_lue 1440', '>Case avec valeur_lue "douze"');
    expect(tout(genererProjetMoteur(a, options) as never, /humalis\/composants\.js$/)).not.toMatch(/formaterNombre\(valeurLue/);
  });
  it('un composant jamais placé, ou qui se place lui-même, se compile', () => {
    application('composant "Seul" :', '>parametre valeur_lue', '>texte "{valeur_lue}"', '', 'page "accueil" :', '>titre "Essai"');
    expect(() => compiler(programme('composant "Arbre" :', '>parametre enfants_lus', '>pour chaque e dans enfants_lus :', '>>Arbre avec enfants_lus e.enfants_lus', '', 'page "accueil" :', '>titre "Essai"', '>variable racine_lue = []', '>Arbre avec enfants_lus racine_lue'))).not.toThrow();
  });
});
