import { describe, expect, it } from 'vitest';
import { compilerProjet } from '../src/fichiers.js';
import { compiler } from '../src/compilateur.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { programme } from './analyse/aide.js';

/**
 * Une fonction d'actions écrite dans un autre fichier se recopie dans l'événement qui l'appelle : sa « variable depart » était
 * refusée (« existe déjà ») quand cet événement, ou le composant, avait aussi un « depart » ou un « calcul demande ». Chaque
 * recopie a ses propres noms, comme ses valeurs reçues.
 */
const AUTRE = programme('fonction relancer avec question (texte) :', '>variable depart = 1', '>variable demande = [1]', '>ajouter 2 à demande', '>pour chaque x dans demande :', '>>changer depart par depart + x', '>afficher "{question} {depart}"');
const PRINCIPAL = programme('utiliser fichier "./autre.humalis"', '', 'composant "A" :', '>calcul demande = 3', '>bouton "Go"', '>quand l\'utilisateur clique sur "Go" :', '>>variable depart = 2', '>>variable x = 5', '>>relancer("x")', '>>relancer("y")', '>>afficher "{depart} {demande} {x}"', '', 'page "accueil" :', '>titre "T"', '>A');
const fichiers: Record<string, string> = { '/projet/autre.humalis': AUTRE };
const r = compilerProjet('/projet/principal.humalis', (f) => fichiers[f.startsWith('/') ? f : `/projet/${f.replace(/^\.\//, '')}`], PRINCIPAL);

describe('une fonction d’actions d’un autre fichier a ses propres noms', () => {
  it('compile : ni la variable de l’événement, ni le calcul du composant, ni la variable de boucle ne la gênent', () => {
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  });
  it('chaque recopie a ses variables, et ce que l’événement a déclaré reste le sien', () => {
    const web = String(genererProjetMoteur(r.application!, { nom: 'essai', adresse: 'http://localhost', source: 'a.humalis' }).get('src/humalis/composants.js'));
    const evenement = /function quandCliqueGo\(\) \{[\s\S]*?\n  \}/.exec(web)![0];
    expect(evenement).toContain('const depart = 2;');
    expect(evenement).toContain('let departRelancer = 1;');
    expect(evenement).toContain('let departRelancer2 = 1;');
    expect(evenement).toContain('demandeRelancer = [...demandeRelancer, 2];');
    expect(evenement).toContain('for (const xRelancer of demandeRelancer)');
    expect(evenement).toMatch(/afficherMessage\(`\$\{formaterNombre\(depart\)\} \$\{formaterNombre\(demande\(\)\)\} \$\{formaterNombre\(x\)\}`/);
    expect(String([...genererProjetApple(r.application as never, { nom: 'Essai', source: 'a.humalis' }).fichiers].find(([n]) => n.endsWith('ComposantA.swift'))![1])).toContain('departRelancer2');
  });
});

/**
 * « envoyer requete … avec decisions », dans une fonction : la donnée partait sous le nom de la recopie (« decisions_noter »),
 * et l'API la refusait. Le fichier d'une liste (« telecharger notes en csv ») prenait ce nom aussi.
 */
describe('le nom écrit part au serveur, pas celui de la recopie', () => {
  const app = compiler(programme('source "s" :', '>adresse "https://s.exemple.org"', '>donnee decision :', '>>cle : texte', '>route "decisions" :', '>>creer decision', '',
    'fonction noter avec cle (texte) :', '>variable decisions = dictionnaire vide', '>variable notes = [1]', '>envoyer requete vers "decisions" de la source "s" avec decisions et cle et autre = cle', '>telecharger notes en csv', '',
    'page "accueil" :', '>titre "A"', '>bouton "B"', '>quand l\'utilisateur clique sur "B" :', '>>noter("x")', '>>noter("y")')).application!;
  const options = { nom: 'Essai', source: 'a.humalis', adresse: 'http://localhost' } as never;
  const page = (fichiers: Map<string, unknown>, motif: RegExp) => [...fichiers].filter(([n]) => motif.test(n)).map(([, v]) => String(v)).join('\n');
  const produits: [string, string, RegExp][] = [
    ['web', page(genererProjetMoteur(app, options), /couches\/accueil\.js$/), /\{ decisions: decisionsNoter2?, cle: cleNoter2?, autre: cleNoter2? \}/g],
    ['statique', page(genererProjetStatique(app, options), /accueil\.js$/), /\{ decisions: decisionsNoter2?, cle: cleNoter2?, autre: cleNoter2? \}/g],
    ['Apple', page(genererProjetApple(app as never, options).fichiers, /PageAccueil\.swift$/), /"decisions": ValeurHumalis\(decisionsNoter2?\), "cle": ValeurHumalis\(cleNoter2?\), "autre"/g],
    ['Android', page(genererProjetAndroid(app as never, options).fichiers, /PageAccueil\.kt$/), /"decisions" to decisionsNoter2?, "cle" to cleNoter2?, "autre"/g],
    ['Windows', page(genererProjetWindows(app as never, options).fichiers, /PageAccueil\.cs$/), /\("decisions", decisionsNoter2?\), \("cle", cleNoter2?\), \("autre"/g],
  ];
  for (const [cible, code, attendu] of produits) it(cible, () => {
    expect(code.match(attendu) ?? [], code).toHaveLength(2);
    expect(code.match(/notes\.csv/g)).toHaveLength(2);
  });
});
