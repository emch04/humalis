import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { erreurs, programme } from './analyse/aide.js';

/**
 * Une API décrite comme elle est : la liste sous « serveurs », un élément sous « serveurs/:id ». « supprimer s de
 * "serveurs" » tombait sur la route de la liste, qui ne dit pas « supprimer », et aucune autre écriture ne passait.
 */
const API = (liste: string[], element: string[], action: string) => programme(
  'source "suivi" :', '>adresse "https://api.exemple.org"', '>donnee machine :', '>>id : texte', '>>nom : texte', '>donnee autre :', '>>nom : texte',
  '>route "machines" :', ...liste.map((l) => `>>${l}`), ...(element.length ? ['>route "machines/:id" :', ...element.map((l) => `>>${l}`)] : []), '',
  'page "accueil" :', '>variable machines = []', '>variable une_machine = rien', '>titre "Essai"', '>quand la page se charge :', '>>envoyer requete vers "machines" de la source "suivi" dans machines',
  '>pour chaque m dans machines :', '>>bouton "Agir"', '>>quand l\'utilisateur clique sur "Agir" :', `>>>${action}`,
);
const LISTE = ['lire une liste de machine'];
const SUPPRIMER = 'supprimer m de "machines" de la source "suivi"';

describe('la règle de « …/:id » quand la route de la liste existe aussi', () => {
  const ACCEPTES: [string, string[], string[], string][] = [
    ['supprimer', LISTE, ['supprimer machine'], SUPPRIMER],
    ['modifier', LISTE, ['modifier machine'], 'modifier m dans "machines" de la source "suivi" avec nom = "x"'],
    ['modifier par remplacement', LISTE, ['modifier machine par remplacement'], 'modifier m dans "machines" de la source "suivi" avec nom = "x"'],
    ['lire un élément', LISTE, ['lire une machine'], 'envoyer requete vers "machines" de la source "suivi" avec id m.id dans une_machine'],
    ['la règle sous la liste, comme avant', [...LISTE, 'supprimer machine'], [], SUPPRIMER],
    ['les deux routes disent « supprimer »', [...LISTE, 'supprimer machine'], ['supprimer machine'], SUPPRIMER],
  ];
  for (const [nom, liste, element, action] of ACCEPTES) it(`${nom} : accepté`, () => expect(erreurs(API(liste, element, action))).toEqual([]));

  it('aucune des deux ne le dit : refusé, et le message nomme les deux routes', () => {
    expect(erreurs(API(LISTE, ['modifier machine'], SUPPRIMER))[0]).toMatch(/machines ».*« machines\/:id ».*supprimer/);
    expect(erreurs(API(LISTE, [], SUPPRIMER))[0]).toContain('ne dit pas « supprimer … »');
  });
  it('une machine lue ailleurs reste refusée : la règle ne vaut que pour sa donnée', () => {
    expect(erreurs(API(LISTE, ['supprimer autre'], SUPPRIMER))[0]).toContain('attend un « autre »');
  });

  it('l’appel part vers l’élément, une seule fois son identifiant, sur toutes les cibles', () => {
    const a = compiler(API(LISTE, ['supprimer machine', 'modifier machine par remplacement'], SUPPRIMER)).application! as never;
    const options = { nom: 'Essai', source: 'a.humalis', adresse: 'https://s.exemple.org' } as never;
    const page = (f: Map<string, unknown>, motif: RegExp) => [...f].find(([n]) => motif.test(n))![1] as string;
    expect(page(genererProjetMoteur(a, options) as never, /couches\/accueil\.js$/)).toMatch(/serveur\.supprimer\('machines', m(\.v)?\.id, \{ source: 'suivi' \}\)/);
    expect(page(genererProjetApple(a, options).fichiers, /PageAccueil\.swift$/)).toMatch(/appelReussi\("machines", methode: "DELETE", id: m\.id/);
    expect(page(genererProjetAndroid(a, options).fichiers, /PageAccueil\.kt$/)).toMatch(/appelReussi\("machines", methode = "DELETE", id = identifiant\(m\)/);
    expect(page(genererProjetWindows(a, options).fichiers, /PageAccueil\.cs$/)).toMatch(/Reussi\("machines", "DELETE", id: Serveur\.Identifiant\(m\)/);
  });
});
