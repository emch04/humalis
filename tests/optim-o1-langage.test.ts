/**
 * Essais de la Zone 6, étape O1 (langage, analyse, linéarité, unités, RI et refus de cibles) :
 * - parsing et analyse de `optimiser :` (scalaire, 1D, 2D, tableau Z3, sans objectif, délai) ;
 * - vérification des unités de mesure (homogénéité, conversions, propagation vers plan.objectif et plan.solution) ;
 * - refus clairs de la non-linéarité (produit, division, racine) et des contraintes strictes (codes HUM-40xx) ;
 * - parsing et analyse de `resoudre fichier modele` (chemins relatifs .lp/.mps uniquement, codes HUM-40xx) ;
 * - refus propres sur les cibles non supportées (`statique`, `carte`, `godot`, `web`).
 */
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { codeDuMessage } from '../src/analyse/codes.js';
import { verifierOptimPourLaCible } from '../src/cibles/optim-refus.js';

const erreurs = (source: string) => {
  const r = compiler(source);
  return r.diagnostics.filter((d) => d.gravite === 'erreur');
};

describe('Zone 6 — O1 : langage, analyse, linéarité, unités et codes HUM-4000+', () => {
  it('compile le bloc optimiser : scalaire (menuiserie MILP)', () => {
    const source = `programme :
    variable plan = optimiser :
        choisir chaises (nombre entier entre 0 et 100)
        choisir tables (nombre entier entre 0 et 100)
        maximiser 30 * chaises + 50 * tables
        contrainte chaises + 2 * tables est inferieur ou egal a 120
        contrainte 2 * chaises + tables est inferieur ou egal a 100
        en au plus 5 secondes
    si plan.statut est egal a "optimal" :
        afficher "Gain : {plan.objectif} ({plan.solution.chaises}, {plan.solution.tables}) en {plan.duree} s (ecart {plan.ecart})"
`;
    const r = compiler(source);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(r.application).toBeDefined();
  });

  it('compile optimiser : sur un tableau de données Z3 (variables indexées 1D)', () => {
    const source = `type produit :
    nom : texte
    marge : nombre
    heures : nombre
    stock_max : nombre entier

programme :
    variable catalogue (tableau de produit) = lire tableau "catalogue.csv"
    variable plan = optimiser :
        choisir quantite pour chaque p dans catalogue (nombre entier entre 0 et p.stock_max)
        maximiser somme pour chaque p dans catalogue de p.marge * (quantite de p)
        contrainte somme pour chaque p dans catalogue de p.heures * (quantite de p) est inferieur ou egal a 160
        en au plus 10 secondes
    si plan.statut est egal a "optimal" :
        afficher "Marge : {plan.objectif}"
        pour chaque i de 1 a nombre de catalogue :
            afficher "{element i de plan.solution.quantite}"
`;
    expect(erreurs(source)).toEqual([]);
  });

  it('compile optimiser : à deux entrées (transport → matrice dans plan.solution)', () => {
    const source = `type origine :
    nom : texte
    offre : nombre

type destination :
    nom : texte
    demande : nombre

programme :
    variable origines = [origine avec nom "A" et offre 20, origine avec nom "B" et offre 30]
    variable destinations = [destination avec nom "X" et demande 25, destination avec nom "Y" et demande 25]
    variable plan = optimiser :
        choisir flux pour chaque e dans origines et chaque m dans destinations (nombre au moins 0)
        minimiser somme pour chaque e dans origines de somme pour chaque m dans destinations de 2 * (flux de e, m)
        pour chaque e dans origines :
            contrainte somme pour chaque m dans destinations de (flux de e, m) est inferieur ou egal a e.offre
        pour chaque m dans destinations :
            contrainte somme pour chaque e dans origines de (flux de e, m) est superieur ou egal a m.demande
        en au plus 5 secondes
    afficher element 1, 2 de plan.solution.flux
`;
    expect(erreurs(source)).toEqual([]);
  });

  it('compile optimiser : sans objectif (problème de faisabilité) et avec booléens', () => {
    const source = `programme :
    variable plan = optimiser :
        choisir choix_1 (booleen)
        choisir choix_2 (booleen)
        contrainte choix_1 + choix_2 est egal a 1
    afficher "{plan.statut} : {plan.solution.choix_1}, {plan.solution.choix_2}"
`;
    expect(erreurs(source)).toEqual([]);
  });

  it('vérifie et propage les unités de mesure (kg + g ok, kg + h refusé avec HUM-4027)', () => {
    const valide = `programme :
    variable plan = optimiser :
        choisir farine (nombre entre 0 kilogrammes et 500 kilogrammes)
        maximiser farine
        contrainte farine est inferieur ou egal a 250000 grammes
    afficher "{plan.objectif} ({plan.solution.farine en grammes})"
`;
    expect(erreurs(valide)).toEqual([]);

    const invalide = `programme :
    variable plan = optimiser :
        choisir farine (nombre entre 0 kilogrammes et 10 kilogrammes)
        choisir duree_four (nombre entre 0 heures et 5 heures)
        contrainte farine + duree_four est inferieur ou egal a 10 kilogrammes
    afficher plan.statut
`;
    const errs = erreurs(invalide);
    expect(errs).toHaveLength(1);
    expect(codeDuMessage(errs[0]!.message)).toBe('HUM-4027');
  });

  it('refuse clairement les expressions non linéaires (HUM-4033, HUM-4034, HUM-4036) et les comparaisons strictes (HUM-4038)', () => {
    const produit = erreurs(`programme :
    variable p = optimiser :
        choisir x (nombre entre 0 et 10)
        choisir y (nombre entre 0 et 10)
        contrainte x * y est inferieur ou egal a 20
    afficher p.statut
`);
    expect(produit).toHaveLength(1);
    expect(codeDuMessage(produit[0]!.message)).toBe('HUM-4033');

    const division = erreurs(`programme :
    variable p = optimiser :
        choisir x (nombre entre 1 et 10)
        contrainte 10 / x est inferieur ou egal a 5
    afficher p.statut
`);
    expect(division).toHaveLength(1);
    expect(codeDuMessage(division[0]!.message)).toBe('HUM-4034');

    const racine = erreurs(`programme :
    variable p = optimiser :
        choisir x (nombre entre 0 et 10)
        maximiser racine de x
    afficher p.statut
`);
    expect(racine).toHaveLength(1);
    expect(codeDuMessage(racine[0]!.message)).toBe('HUM-4036');

    const stricte = erreurs(`programme :
    variable p = optimiser :
        choisir x (nombre entre 0 et 10)
        contrainte x est inferieur a 5
    afficher p.statut
`);
    expect(stricte).toHaveLength(1);
    expect(codeDuMessage(stricte[0]!.message)).toBe('HUM-4038');
  });

  it('valide resoudre fichier modele (.lp, .mps) et refuse variable / .. / absolu / mauvaise extension', () => {
    expect(erreurs(`programme :\n    variable r = resoudre fichier modele "modeles/production.mps" en au plus 15 secondes\n    afficher r.statut\n`)).toEqual([]);
    expect(erreurs(`programme :\n    variable r = resoudre fichier modele "atelier.lp"\n    afficher r.objectif\n`)).toEqual([]);

    const dyn = erreurs(`programme :\n    variable f = "a.lp"\n    variable r = resoudre fichier modele f\n    afficher r.statut\n`);
    expect(dyn).toHaveLength(1);
    expect(codeDuMessage(dyn[0]!.message)).toBe('HUM-4015');

    const remonte = erreurs(`programme :\n    variable r = resoudre fichier modele "../secret.lp"\n    afficher r.statut\n`);
    expect(remonte).toHaveLength(1);
    expect(codeDuMessage(remonte[0]!.message)).toBe('HUM-4016');

    const absolu = erreurs(`programme :\n    variable r = resoudre fichier modele "/etc/modele.lp"\n    afficher r.statut\n`);
    expect(absolu).toHaveLength(1);
    expect(codeDuMessage(absolu[0]!.message)).toBe('HUM-4016');

    const ext = erreurs(`programme :\n    variable r = resoudre fichier modele "modele.txt"\n    afficher r.statut\n`);
    expect(ext).toHaveLength(1);
    expect(codeDuMessage(ext[0]!.message)).toBe('HUM-4017');
  });

  it('refuse proprement sur les cibles non supportées (statique, carte, godot, ros2) et accepte programme, c, web, desktop et serveur', () => {
    const r = compiler(`programme :
    variable p = optimiser :
        choisir x (nombre entre 0 et 10)
        maximiser x
    afficher p.statut
`);
    expect(r.application).toBeDefined();
    expect(verifierOptimPourLaCible(r.application!, 'programme')).toEqual([]);
    expect(verifierOptimPourLaCible(r.application!, 'c')).toEqual([]);
    expect(verifierOptimPourLaCible(r.application!, 'web')).toEqual([]);
    expect(verifierOptimPourLaCible(r.application!, 'desktop')).toEqual([]);
    expect(verifierOptimPourLaCible(r.application!, 'serveur')).toEqual([]);
    expect(verifierOptimPourLaCible(r.application!, 'statique')).toHaveLength(1);
    expect(verifierOptimPourLaCible(r.application!, 'carte')).toHaveLength(1);
    expect(verifierOptimPourLaCible(r.application!, 'godot')).toHaveLength(1);
    expect(verifierOptimPourLaCible(r.application!, 'ros2')).toHaveLength(1);
  });
});
