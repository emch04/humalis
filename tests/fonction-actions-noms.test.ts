import { describe, expect, it } from 'vitest';
import { compilerProjet } from '../src/fichiers.js';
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
