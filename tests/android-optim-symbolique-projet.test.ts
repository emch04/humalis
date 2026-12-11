import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { VALEURS_KT } from '../src/cibles/android/bibliotheque.js';

/**
 * Finitions du 11 déc. : les exemples des zones 6 et 7 lancés pour de vrai sur l'émulateur Android. Aucun des deux ne se
 * construisait : Optim.kt et Symbolique.kt n'avaient pas de ligne « package » (les noms JNI de leurs bibliothèques et les
 * types de l'application, comme FonctionHumalis, supposent le paquet de l'application), et Optim.kt exposait des types
 * privés au fichier par des propriétés « internal » (refusé par Kotlin 2.5). Puis une formule écrite dans un texte
 * (« Dérivée : {df} ») s'affichait vide : texte() ne connaissait pas les formules.
 */
const projet = (source: string) => {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return genererProjetAndroid(r.application!, { nom: 'essai', source: 'essai.humalis' }).fichiers;
};
const fichier = (fichiers: Map<string, string>, nom: string) => [...fichiers.entries()].find(([k]) => k.endsWith(`/${nom}`))![1];

describe('Android : optimisation et calcul symbolique dans le paquet de l’application', () => {
  it('Optim.kt est dans le paquet, et ses types internes ne sont plus privés au fichier', () => {
    const f = projet(`page "plan" :
    titre "Plan"
    variable marge = 0
    bouton "Calculer"
    texte "Marge : {marge}"
    quand l'utilisateur clique sur "Calculer" :
        variable plan = optimiser :
            choisir pains (nombre entier entre 0 et 10)
            maximiser 2 * pains
            contrainte pains est inferieur ou egal a 4
        changer marge par plan.objectif
`);
    const optim = fichier(f, 'Optim.kt');
    expect(optim).toMatch(/^\/\/ Produit par Humalis[^\n]*\npackage local\.humalis\.essai\n/);
    expect(optim).not.toMatch(/private (data |sealed )?class Optim/);
    expect(optim).toContain('internal data class OptimVarDesc');
  });

  it('Symbolique.kt est dans le paquet, et une formule s’écrit dans un texte', () => {
    const f = projet(`page "etude" :
    titre "Étude"
    variable derivee = ""
    bouton "Dériver"
    texte "Dérivée : {derivee}"
    quand l'utilisateur clique sur "Dériver" :
        symbole x
        variable df = derivee de puissance de x par 3 par rapport a x
        changer derivee par "{df}"
`);
    const sym = fichier(f, 'Symbolique.kt');
    expect(sym).toMatch(/^\/\/ Produit par Humalis[^\n]*\npackage local\.humalis\.essai\n/);
    expect(sym).toContain('data class FormuleHumalis(val texte: String, val estSymbole: Boolean = false) : EcritureHumalis');
    expect(VALEURS_KT).toContain('is EcritureHumalis -> v.enTexte()');
  });
});
