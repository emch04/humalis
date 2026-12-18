import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { erreurs, programme } from './analyse/aide.js';

/**
 * Une route qui allume et éteint un seul objet (« creer » tire l'arrêt, « supprimer » le lève), sans lecture et sans champ « id » :
 * « supprimer » la prenait pour une liste parce qu'elle sait « creer », et ajoutait un identifiant à l'adresse (rien ne partait).
 * Elle désigne maintenant l'objet lui-même. Et pour un objet seul, « supprimer » n'envoie rien de l'objet : son type n'est pas exigé.
 */
const SOURCE = (champsArret: string[] = []) => ['source "centrale" :', '>adresse "https://api.exemple.org"', '>session astratra',
  '>donnee arret :', '>>raison : texte', ...champsArret, '>donnee vue :', '>>actif : booleen',
  '>route "organisations/:organisation/arret" :', '>>creer arret', '>>supprimer arret', '>route "organisations/:organisation/vue" :', '>>lire une vue', ''];
const PAGE = (champsArret: string[] = [], objet = 'etat') => programme(...SOURCE(champsArret), 'page "conscience" :', '>variable organisation = "o1"', '>variable etat = rien', '>titre "Conscience"',
  '>quand la page se charge :', '>>envoyer requete vers "organisations/{organisation}/vue" de la source "centrale" dans etat', '>bouton "Lever"', '>quand l\'utilisateur clique sur "Lever" :',
  '>>si etat est different de rien :', `>>>supprimer ${objet} de "organisations/{organisation}/arret" de la source "centrale"`);
const app = (s: string) => compiler(s).application!;
const tout = (f: Map<string, unknown>, motif: RegExp) => [...f].filter(([n]) => motif.test(n)).map(([, c]) => String(c)).join('\n');
const options = { nom: 'Essai', source: 'a.humalis' };

describe('supprimer un objet seul sur une route qui sait aussi creer', () => {
  it('compile, même avec un objet d’un autre type (rien de lui ne part)', () => expect(erreurs(PAGE())).toEqual([]));
  it('le web : le DELETE part sur l’adresse elle-même, sans identifiant', () => {
    const page = genererProjetMoteur(app(PAGE()), { nom: 'e', adresse: 'http://localhost', source: 'a.humalis' }).get('src/couches/conscience.js') as string;
    expect(page).toMatch(/await serveur\.supprimer\(adresseAvec\(\['organisations\/', '\/arret'\], organisation\.v\), null, \{ source: 'centrale', seul: true/);
  });
  it('Apple, Android et Windows : le DELETE sans identifiant non plus', () => {
    const lignes = (f: Map<string, unknown>) => tout(f, /PageConscience\./).split('\n').filter((l) => l.includes('/arret') && l.includes('DELETE'));
    for (const g of [genererProjetApple, genererProjetAndroid, genererProjetWindows]) {
      const lues = lignes((g as (a: never, o: typeof options) => { fichiers: Map<string, unknown> })(app(PAGE()) as never, options).fichiers);
      expect(lues).toHaveLength(1);
      expect(lues[0]).not.toMatch(/\bid[:=]|, id\b/);
    }
  });
  it('avec un champ « id », la route reste une liste : l’identifiant s’ajoute, et le type est exigé', () => {
    expect(erreurs(PAGE(['>>id : texte'])).join('\n')).toContain('« supprimer » attend un « arret » lu sur cette route');
  });
});
