/**
 * Essais d'exécution de la Zone 6, étape O1 :
 * compile de vrais programmes Humalis vers Programme Node (`genererProgramme`) et Programme C natif
 * (`genererProgrammeC` + `cc` + `libhighs.a`), les exécute pour de vrai et compare statut, objectif,
 * respect des contraintes et solution au banc de référence Python `highspy` (sauté proprement s'il manque).
 *
 * Scénarios couverts :
 * 1. LP continu
 * 2. MILP (menuiserie chaises/tables)
 * 3. Sac à dos (booléens 1D) + tableau de données Z3 (`lire tableau`)
 * 4. Transport 2D (`choisir flux pour chaque e … et chaque m …` → matrice)
 * 5. Faisabilité sans objectif (`maximiser`/`minimiser` absent)
 * 6. Unités de mesure (kg / g)
 * 7. Modèle impossible (`"impossible"`)
 * 8. Modèle non borné (`"non borne"`)
 * 9. Délai dépassé (`en au plus … secondes`)
 * 10. `resoudre fichier modele` sur `.lp` et `.mps`
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProgramme } from '../src/cibles/programme/projet.js';
import { genererProgrammeC } from '../src/cibles/c/projet.js';
import { preparerHighsNpm, trouverLibHighsNative } from '../src/cibles/commun/optim-natif.js';
import { preparerEnveloppeOrTools, trouverOrToolsNatif } from '../src/cibles/commun/optim-ortools-natif.js';
import { resoudreAvecHighspy, resoudreFichierAvecHighspy } from './outils-optim.js';

function executerSurNode(source: string, fichiersExtra: Record<string, string> = {}): string {
  const res = compiler(source);
  const erreurs = res.diagnostics.filter((d) => d.gravite === 'erreur');
  expect(erreurs, erreurs.map((e) => `L${e.ligne}: ${e.message}`).join('\n')).toEqual([]);

  const dir = mkdtempSync(join(tmpdir(), 'humalis-optim-o1-node-'));
  try {
    const produits = genererProgramme(res.application!, { nom: 'essai', source: 'essai.humalis' });
    for (const [nom, contenu] of produits) writeFileSync(join(dir, nom), contenu);
    for (const [nom, contenu] of Object.entries(fichiersExtra)) {
      const dest = join(dir, nom);
      mkdirSync(join(dest, '..'), { recursive: true });
      writeFileSync(dest, contenu);
    }
    const paquet = preparerHighsNpm({ horsLigne: true });
    mkdirSync(join(dir, 'highs'), { recursive: true });
    writeFileSync(join(dir, 'highs', 'highs.mjs'), readFileSync(paquet.mjs));
    writeFileSync(join(dir, 'highs', 'highs.wasm'), readFileSync(paquet.wasm));
    return execFileSync(process.execPath, [join(dir, 'programme.mjs')], { cwd: dir, encoding: 'utf8', timeout: 30000 }).trim();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function executerSurC(source: string, fichiersExtra: Record<string, string> = {}): string | null {
  const res = compiler(source);
  const erreurs = res.diagnostics.filter((d) => d.gravite === 'erreur');
  expect(erreurs, erreurs.map((e) => `L${e.ligne}: ${e.message}`).join('\n')).toEqual([]);

  const produits = genererProgrammeC(res.application!, { nom: 'essai', source: 'essai.humalis' });
  const aHighs = produits.has('humalis-optim.c');
  const aOrTools = produits.has('humalis-ortools.cpp');
  const inst = aHighs ? trouverLibHighsNative() : undefined;
  if (aHighs && !inst) return null;
  const envOr = aOrTools && trouverOrToolsNatif() ? preparerEnveloppeOrTools() : undefined;
  if (aOrTools && !envOr) return null;

  const dir = mkdtempSync(join(tmpdir(), 'humalis-optim-o1-c-'));
  try {
    for (const [nom, contenu] of produits) writeFileSync(join(dir, nom), contenu);
    for (const [nom, contenu] of Object.entries(fichiersExtra)) {
      const dest = join(dir, nom);
      mkdirSync(join(dest, '..'), { recursive: true });
      writeFileSync(dest, contenu);
    }
    const cppLib = process.platform === 'darwin' ? '-lc++' : '-lstdc++';
    const bin = join(dir, 'programme');
    const cSources = [...produits.keys()].filter((f) => f.endsWith('.c'));
    const extraFlags: string[] = [];
    if (inst) extraFlags.push(`-I${inst.dossierInclude}`, inst.bibliotheque, cppLib);
    if (envOr) extraFlags.push(envOr.objetWrapper, ...envOr.drapeauxLien);
    execFileSync(
      process.env.CC || 'cc',
      [
        '-O2',
        '-std=c11',
        '-ffp-contract=off',
        '-Wall',
        '-pthread',
        `-I${dir}`,
        ...cSources.map((f) => join(dir, f)),
        ...extraFlags,
        '-lm',
        '-lpthread',
        '-o',
        bin,
      ],
      { cwd: dir, stdio: 'pipe' },
    );
    return execFileSync(bin, [], { cwd: dir, encoding: 'utf8', timeout: 30000 }).trim();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe('Zone 6 — O1 : exécution réelle Programme Node et C natif comparée à highspy', { timeout: 30_000 }, () => {
  it('1. LP continu : concorde sur Node, C natif et highspy', () => {
    const source = `programme :
    variable plan = optimiser :
        choisir x (nombre entre 0 et 10)
        choisir y (nombre entre 0 et 10)
        maximiser 3 * x + 4 * y
        contrainte x + 2 * y est inferieur ou egal a 14
        contrainte 3 * x - y est inferieur ou egal a 15
        en au plus 5 secondes
    afficher en json de plan
`;
    const ref = resoudreAvecHighspy({
      sens: 'maximiser',
      variables: [
        { nom: 'x', basse: 0, haute: 10, cout: 3, type: 'continu' },
        { nom: 'y', basse: 0, haute: 10, cout: 4, type: 'continu' },
      ],
      contraintes: [
        { termes: [{ indice: 0, coeff: 1 }, { indice: 1, coeff: 2 }], basse: null, haute: 14 },
        { termes: [{ indice: 0, coeff: 3 }, { indice: 1, coeff: -1 }], basse: null, haute: 15 },
      ],
    });

    const verifier = (sortie: string) => {
      const p = JSON.parse(sortie);
      expect(p.statut).toBe('optimal');
      expect(p.ecart).toBe(0);
      expect(p.duree).toBeGreaterThanOrEqual(0);
      // 3x - y = 15 et x + 2y = 14 => 7x = 44 => x = 44/7, y = 27/7 => obj = (132+108)/7 = 240/7 ≈ 34.285714
      expect(p.objectif).toBeCloseTo(240 / 7, 6);
      expect(p.solution.x).toBeCloseTo(44 / 7, 6);
      expect(p.solution.y).toBeCloseTo(27 / 7, 6);
      if (ref) {
        expect(p.statut).toBe(ref.statut);
        expect(p.objectif).toBeCloseTo(ref.objectif!, 6);
        expect(p.solution.x).toBeCloseTo(ref.valeurs![0]!, 6);
        expect(p.solution.y).toBeCloseTo(ref.valeurs![1]!, 6);
      }
    };

    verifier(executerSurNode(source));
    const sortieC = executerSurC(source);
    if (sortieC !== null) verifier(sortieC);
  });

  it('2. MILP menuiserie (chaises et tables) : concorde sur Node, C natif et highspy', () => {
    const source = `programme :
    variable plan = optimiser :
        choisir chaises (nombre entier entre 0 et 100)
        choisir tables (nombre entier entre 0 et 100)
        maximiser 30 * chaises + 50 * tables
        contrainte chaises + 2 * tables est inferieur ou egal a 120
        contrainte 2 * chaises + tables est inferieur ou egal a 100
        en au plus 5 secondes
    afficher en json de plan
`;
    const ref = resoudreAvecHighspy({
      sens: 'maximiser',
      variables: [
        { nom: 'chaises', basse: 0, haute: 100, cout: 30, type: 'entier' },
        { nom: 'tables', basse: 0, haute: 100, cout: 50, type: 'entier' },
      ],
      contraintes: [
        { termes: [{ indice: 0, coeff: 1 }, { indice: 1, coeff: 2 }], basse: null, haute: 120 },
        { termes: [{ indice: 0, coeff: 2 }, { indice: 1, coeff: 1 }], basse: null, haute: 100 },
      ],
    });

    const verifier = (sortie: string) => {
      const p = JSON.parse(sortie);
      expect(p.statut).toBe('optimal');
      expect(p.objectif).toBeCloseTo(3130, 6);
      expect(p.solution).toEqual({ chaises: 26, tables: 47 });
    };
    verifier(executerSurNode(source));
    const sortieC = executerSurC(source);
    if (sortieC !== null) verifier(sortieC);
    if (ref) {
      expect(ref.statut).toBe('optimal');
      expect(ref.objectif).toBeCloseTo(3130, 6);
      expect(ref.valeurs).toEqual([26, 47]);
    }
  });

  it('3. Sac à dos (booléens 1D sur liste de fiches) : concorde sur Node, C natif et highspy', () => {
    const source = `type objet :
    nom : texte
    poids : nombre
    valeur : nombre

programme :
    variable objets = [objet avec nom "A" et poids 2 et valeur 6, objet avec nom "B" et poids 3 et valeur 8, objet avec nom "C" et poids 4 et valeur 11, objet avec nom "D" et poids 5 et valeur 14]
    variable plan = optimiser :
        choisir pris pour chaque o dans objets (booleen)
        maximiser somme pour chaque o dans objets de o.valeur * (pris de o)
        contrainte somme pour chaque o dans objets de o.poids * (pris de o) est inferieur ou egal a 7
        en au plus 5 secondes
    afficher en json de plan
`;
    const ref = resoudreAvecHighspy({
      sens: 'maximiser',
      variables: [
        { nom: 'p0', basse: 0, haute: 1, cout: 6, type: 'booleen' },
        { nom: 'p1', basse: 0, haute: 1, cout: 8, type: 'booleen' },
        { nom: 'p2', basse: 0, haute: 1, cout: 11, type: 'booleen' },
        { nom: 'p3', basse: 0, haute: 1, cout: 14, type: 'booleen' },
      ],
      contraintes: [
        { termes: [{ indice: 0, coeff: 2 }, { indice: 1, coeff: 3 }, { indice: 2, coeff: 4 }, { indice: 3, coeff: 5 }], basse: null, haute: 7 },
      ],
    });
    // Meilleur choix : A (2, 6) + D (5, 14) = poids 7, valeur 20
    const verifier = (sortie: string) => {
      const p = JSON.parse(sortie);
      expect(p.statut).toBe('optimal');
      expect(p.objectif).toBeCloseTo(20, 6);
      expect(p.solution.pris).toEqual([true, false, false, true]);
    };
    verifier(executerSurNode(source));
    const sortieC = executerSurC(source);
    if (sortieC !== null) verifier(sortieC);
    if (ref) {
      expect(ref.objectif).toBeCloseTo(20, 6);
      expect(ref.valeurs).toEqual([1, 0, 0, 1]);
    }
  });

  it('3 bis. Catalogue en tableau de données Z3 (lire tableau CSV) sur Node', () => {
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
        contrainte somme pour chaque p dans catalogue de p.heures * (quantite de p) est inferieur ou egal a 10
        en au plus 5 secondes
    afficher "{plan.statut}|{plan.objectif}|{element 1 de plan.solution.quantite}|{element 2 de plan.solution.quantite}"
`;
    const csv = 'nom;marge;heures;stock_max\nPain;4;1;6\nBrioche;9;2;4\n';
    // Brioche : 9/2 = 4.5 €/h (4 max -> 8h, 36 €), reste 2h -> 2 pains (8 €) => 44 € !
    expect(executerSurNode(source, { 'catalogue.csv': csv })).toBe('optimal|44|2|4');
  });

  it('4. Transport 2D (flux origines × destinations → matrice) : concorde sur Node, C natif et highspy', () => {
    const source = `type origine :
    nom : texte
    offre : nombre
    couts : liste de nombres

type destination :
    nom : texte
    indice : nombre entier
    demande : nombre

programme :
    variable origines = [origine avec nom "Nord" et offre 20 et couts [2, 5], origine avec nom "Sud" et offre 30 et couts [4, 1]]
    variable destinations = [destination avec nom "Mag1" et indice 1 et demande 25, destination avec nom "Mag2" et indice 2 et demande 25]
    variable plan = optimiser :
        choisir flux pour chaque e dans origines et chaque m dans destinations (nombre au moins 0)
        minimiser somme pour chaque e dans origines de somme pour chaque m dans destinations de (element m.indice de e.couts) * (flux de e, m)
        pour chaque e dans origines :
            contrainte somme pour chaque m dans destinations de (flux de e, m) est inferieur ou egal a e.offre
        pour chaque m dans destinations :
            contrainte somme pour chaque e dans origines de (flux de e, m) est superieur ou egal a m.demande
        en au plus 5 secondes
    afficher "{plan.statut}|{plan.objectif}|{element 1, 1 de plan.solution.flux}|{element 1, 2 de plan.solution.flux}|{element 2, 1 de plan.solution.flux}|{element 2, 2 de plan.solution.flux}"
`;
    // Nord->Mag1 = 20 (cout 40), Sud->Mag1 = 5 (cout 20), Sud->Mag2 = 25 (cout 25) => total = 85
    const ref = resoudreAvecHighspy({
      sens: 'minimiser',
      variables: [
        { nom: 'f00', basse: 0, haute: null, cout: 2, type: 'continu' },
        { nom: 'f01', basse: 0, haute: null, cout: 5, type: 'continu' },
        { nom: 'f10', basse: 0, haute: null, cout: 4, type: 'continu' },
        { nom: 'f11', basse: 0, haute: null, cout: 1, type: 'continu' },
      ],
      contraintes: [
        { termes: [{ indice: 0, coeff: 1 }, { indice: 1, coeff: 1 }], basse: null, haute: 20 },
        { termes: [{ indice: 2, coeff: 1 }, { indice: 3, coeff: 1 }], basse: null, haute: 30 },
        { termes: [{ indice: 0, coeff: 1 }, { indice: 2, coeff: 1 }], basse: 25, haute: null },
        { termes: [{ indice: 1, coeff: 1 }, { indice: 3, coeff: 1 }], basse: 25, haute: null },
      ],
    });
    const attendu = 'optimal|85|20|0|5|25';
    expect(executerSurNode(source)).toBe(attendu);
    const sortieC = executerSurC(source);
    if (sortieC !== null) expect(sortieC).toBe(attendu);
    if (ref) {
      expect(ref.objectif).toBeCloseTo(85, 6);
      expect(ref.valeurs).toEqual([20, 0, 5, 25]);
    }
  });

  it('5. Faisabilité sans objectif : statut optimal et objectif vaut rien', () => {
    const source = `programme :
    variable plan = optimiser :
        choisir x (nombre entier entre 1 et 10)
        choisir y (nombre entier entre 1 et 10)
        contrainte x + y est egal a 7
        contrainte x est superieur ou egal a 4
    variable sans_obj = plan.objectif est egal a rien
    variable somme_ok = plan.solution.x + plan.solution.y
    afficher "{plan.statut}|{sans_obj}|{somme_ok}"
`;
    const attendu = 'optimal|vrai|7';
    expect(executerSurNode(source)).toBe(attendu);
    const sortieC = executerSurC(source);
    if (sortieC !== null) expect(sortieC).toBe(attendu);
  });

  it('6. Unités de mesure (kilogrammes / grammes) : conversions exactes sur Node et C', () => {
    const source = `programme :
    variable plan = optimiser :
        choisir farine (nombre entre 0 kilogrammes et 500 kilogrammes)
        maximiser farine
        contrainte farine est inferieur ou egal a 2500 grammes
    afficher "{plan.statut}|{plan.objectif}|{plan.solution.farine en grammes}"
`;
    const verifier = (sortie: string) => {
      expect(sortie).toMatch(/^optimal\|2,5\s+kg\|2\s*500\s+g$/);
    };
    verifier(executerSurNode(source));
    const sortieC = executerSurC(source);
    if (sortieC !== null) verifier(sortieC);
  });

  it('7. Modèle impossible : statut "impossible" sur Node, C natif et highspy', () => {
    const source = `programme :
    variable plan = optimiser :
        choisir x (nombre entre 0 et 10)
        minimiser x
        contrainte x est superieur ou egal a 20
    variable sans_obj = plan.objectif est egal a rien
    afficher "{plan.statut}|{sans_obj}"
`;
    const ref = resoudreAvecHighspy({
      sens: 'minimiser',
      variables: [{ nom: 'x', basse: 0, haute: 10, cout: 1, type: 'continu' }],
      contraintes: [{ termes: [{ indice: 0, coeff: 1 }], basse: 20, haute: null }],
    });
    expect(executerSurNode(source)).toBe('impossible|vrai');
    const sortieC = executerSurC(source);
    if (sortieC !== null) expect(sortieC).toBe('impossible|vrai');
    if (ref) expect(ref.statut).toBe('impossible');
  });

  it('8. Modèle non borné : statut "non borne" sur Node, C natif et highspy', () => {
    const source = `programme :
    variable plan = optimiser :
        choisir x (nombre au moins 0)
        maximiser x
    variable sans_obj = plan.objectif est egal a rien
    afficher "{plan.statut}|{sans_obj}"
`;
    const ref = resoudreAvecHighspy({
      sens: 'maximiser',
      variables: [{ nom: 'x', basse: 0, haute: null, cout: 1, type: 'continu' }],
      contraintes: [],
    });
    expect(executerSurNode(source)).toBe('non borne|vrai');
    const sortieC = executerSurC(source);
    if (sortieC !== null) expect(sortieC).toBe('non borne|vrai');
    if (ref) expect(ref.statut).toBe('non borne');
  });

  it('9. Délai dépassé : respecte un très court délai sans bloquer (statut "temps depasse" ou "realisable")', () => {
    // Problème combinatoire difficile (affectation / sac à dos symétrique de 220 variables binaires) avec délai minuscule (0,00001 s).
    const source = `programme :
    variable poids = [17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71, 73, 79, 83, 89, 97, 101, 103, 107, 109, 113, 127, 131, 137, 139, 149, 151]
    variable groupes = [1, 2, 3, 4, 5, 6, 7, 8]
    variable plan = optimiser :
        choisir choix pour chaque w dans poids et chaque g dans groupes (booleen)
        maximiser somme pour chaque w dans poids de somme pour chaque g dans groupes de (w * g) * (choix de w, g)
        pour chaque g dans groupes :
            contrainte somme pour chaque w dans poids de w * (choix de w, g) est inferieur ou egal a 211
        pour chaque w dans poids :
            contrainte somme pour chaque g dans groupes de (choix de w, g) est inferieur ou egal a 1
        en au plus 0,00001 secondes
    afficher "{plan.statut}"
`;
    const statutNode = executerSurNode(source);
    expect(['temps depasse', 'realisable']).toContain(statutNode);
    const statutC = executerSurC(source);
    if (statutC !== null) expect(['temps depasse', 'realisable']).toContain(statutC);
  });

  it('10. resoudre fichier modele (.lp et .mps) : concorde sur Node, C natif et highspy', () => {
    const lp = `Maximize
 obj: 30 chaises + 50 tables
Subject To
 c1: chaises + 2 tables <= 120
 c2: 2 chaises + tables <= 100
Bounds
 0 <= chaises <= 100
 0 <= tables <= 100
Generals
 chaises tables
End
`;
    const mps = `NAME          MENUISERIE
OBJSENSE
    MAX
ROWS
 N  OBJ
 L  C1
 L  C2
COLUMNS
    CHAISES   OBJ       30
    CHAISES   C1        1
    CHAISES   C2        2
    TABLES    OBJ       50
    TABLES    C1        2
    TABLES    C2        1
RHS
    RHS1      C1        120
    RHS1      C2        100
BOUNDS
 UI BND1      CHAISES   100
 UI BND1      TABLES    100
ENDATA
`;
    const sourceLp = `programme :
    variable r = resoudre fichier modele "modeles/atelier.lp" en au plus 5 secondes
    afficher en json de r
`;
    const sourceMps = `programme :
    variable r = resoudre fichier modele "modeles/atelier.mps" en au plus 5 secondes
    afficher en json de r
`;
    const verifierLp = (sortie: string) => {
      const r = JSON.parse(sortie);
      expect(r.statut).toBe('optimal');
      expect(r.objectif).toBeCloseTo(3130, 6);
      expect(r.solution.chaises).toBeCloseTo(26, 6);
      expect(r.solution.tables).toBeCloseTo(47, 6);
    };
    const verifierMps = (sortie: string) => {
      const r = JSON.parse(sortie);
      expect(r.statut).toBe('optimal');
      expect(r.objectif).toBeCloseTo(3130, 6);
      expect(r.solution.CHAISES).toBeCloseTo(26, 6);
      expect(r.solution.TABLES).toBeCloseTo(47, 6);
    };
    verifierLp(executerSurNode(sourceLp, { 'modeles/atelier.lp': lp }));
    verifierMps(executerSurNode(sourceMps, { 'modeles/atelier.mps': mps }));

    const cLp = executerSurC(sourceLp, { 'modeles/atelier.lp': lp });
    if (cLp !== null) verifierLp(cLp);
    const cMps = executerSurC(sourceMps, { 'modeles/atelier.mps': mps });
    if (cMps !== null) verifierMps(cMps);

    // Comparaison highspy sur fichier .lp et .mps
    const dirRef = mkdtempSync(join(tmpdir(), 'humalis-optim-o1-ref-'));
    try {
      const fLp = join(dirRef, 'atelier.lp');
      const fMps = join(dirRef, 'atelier.mps');
      writeFileSync(fLp, lp);
      writeFileSync(fMps, mps);
      const refLp = resoudreFichierAvecHighspy(fLp);
      const refMps = resoudreFichierAvecHighspy(fMps);
      if (refLp) {
        expect(refLp.statut).toBe('optimal');
        expect(refLp.objectif).toBeCloseTo(3130, 6);
      }
      if (refMps) {
        expect(refMps.statut).toBe('optimal');
        expect(refMps.objectif).toBeCloseTo(3130, 6);
      }
    } finally {
      rmSync(dirRef, { recursive: true, force: true });
    }
  });

  it('11. Exemple documenté exemples/optimisation/production.humalis : tourne en Node et C natif', () => {
    const source = readFileSync(new URL('../exemples/optimisation/production.humalis', import.meta.url), 'utf8');
    const verifier = (sortie: string) => {
      expect(sortie).toMatch(/Gain maximal : 3\s*130\s*€/);
      expect(sortie).toContain('Chaise : 26');
      expect(sortie).toContain('Table : 47');
    };
    verifier(executerSurNode(source));
    const sortieC = executerSurC(source);
    if (sortieC !== null) verifier(sortieC);
  });
});
