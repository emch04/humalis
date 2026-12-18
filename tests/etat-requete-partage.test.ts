import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { programme } from './analyse/aide.js';

/**
 * « si projets est en chargement » était refusé dans un composant quand « envoyer requete … dans projets » était dans un autre,
 * alors que la variable est partagée. L'état d'une variable partagée est partagé aussi : le composant qui lit voit celui de la
 * requête d'un autre, et « recharger projets » la relance d'où qu'il soit.
 */
const SOURCE = programme('variable projets = [] avec partagee', '',
  'source "s" :', '>adresse "https://api.exemple.org"', '>donnee projet :', '>>nom : texte', '>route "projets" :', '>>lire une liste de projet', '',
  'composant "Lecture" :', '>quand la page se charge :', '>>envoyer requete vers "projets" de la source "s" dans projets', '>texte "l"', '',
  'composant "Etat" :', '>si projets est en chargement :', '>>texte "Chargement"', '>si projets est en erreur :', '>>texte erreur de projets', '>bouton "Relire"', '>quand l\'utilisateur clique sur "Relire" :', '>>recharger projets', '',
  'page "accueil" :', '>titre "T"', '>Lecture', '>Etat');
const r = compiler(SOURCE);
const options = { nom: 'Essai', source: 'a.humalis' };
const tout = (fichiers: Map<string, unknown>, motif: RegExp) => [...fichiers].filter(([n]) => motif.test(n)).map(([, c]) => String(c)).join('\n');

describe('l’état de requête d’une variable partagée, lu dans un autre composant', () => {
  it('compile', () => expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]));
  it('toujours refusé pour une variable qu’aucune requête vers une source ne remplit', () => {
    const sans = compiler(programme('variable projets = [] avec partagee', '', 'composant "Etat" :', '>si projets est en chargement :', '>>texte "…"', '', 'page "accueil" :', '>titre "T"', '>Etat'));
    expect(sans.diagnostics.map((d) => d.message)).toContain('« projets » ne reçoit aucune requête vers une source : « est en chargement » n\'a pas de sens. Ajoutez envoyer requete vers "…" de la source "…" dans projets.');
  });
  it('web : un seul état et une seule relecture, dans partages.js', () => {
    const f = genererProjetMoteur(r.application!, { nom: 'essai', adresse: 'http://localhost', source: 'a.humalis' });
    expect(tout(f, /partages\.js$/)).toContain('export const projetsReq = signal(REPOS);');
    const composants = tout(f, /composants\.js$/);
    expect(composants).not.toMatch(/const projetsReq = signal/);
    expect(composants).toMatch(/import \{[^}]*projetsReq[^}]*\} from '\.\/partages\.js'/);
    expect(composants).toContain('relancesPartagees.projets = $charger');
    expect(composants).toContain('await relancesPartagees.projets?.();');
    expect(composants).toMatch(/suivi: \(etat\) => \{ if \(\$derniere\d+\(\)\) projetsReq\.v = etat; \}/);
  });
  it('Apple, Android et Windows', () => {
    const apple = genererProjetApple(r.application as never, options).fichiers;
    expect(tout(apple, /Partage\.swift$/)).toContain('var etatProjets = EtatRequete()');
    const swift = tout(apple, /Composant(Lecture|Etat)\.swift$/);
    expect(swift).not.toContain('@State private var etatProjets');
    expect(swift).toContain('Partage.commun.etatProjets.statut == .chargement');
    expect(swift).toContain('Partage.commun.relances["projets"] = charger');
    expect(swift).toContain('await Partage.commun.relances["projets"]?()');
    const android = genererProjetAndroid(r.application as never, options).fichiers;
    expect(tout(android, /Partage\.kt$/)).toContain('var etatProjets by mutableStateOf(EtatRequete())');
    expect(tout(android, /Composant(Lecture|Etat)\.kt$/)).toContain('Partage.relances["projets"]?.invoke()');
    const cs = tout(genererProjetWindows(r.application as never, options).fichiers, /Composant(Lecture|Etat)\.cs$/);
    expect(cs).toContain('Etat("partage:projets").Est("chargement")');
    expect(cs).toContain('await Recharger("partage:projets");');
  });
});
