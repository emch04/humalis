/**
 * Essais de la Zone 6, étape O4 (`planifier emploi du temps :` et `affecter … a … :`) :
 * - exécute de vrais programmes Humalis en Programme Node et Programme C natif (`-Wall -std=c11`)
 *   et compare à `ortools` et `highspy` (Python) sur :
 *   1. Atelier du plan § 5.3 + Job-shop classique 3 jobs × 3 machines (OR-Tools CP-SAT IntervalVar/NoOverlap)
 *   2. Emploi du temps avec indisponibilités (`indisponible`), `debut au plus tot`, `fin au plus tard` et `minimiser retards`
 *   3. Cycle de précédences refusé dès la compilation (auto-cycle, cycle à 2, cycle à 3, cycle dans `ordres`)
 *   4. Affectation linéaire (`affecter … a … :`) routée vers HiGHS (sans lier OR-Tools), comparée à `highspy`
 *   5. Affectation de gardes avec règles logiques (`si … alors`, `au plus … parmi`) routée vers OR-Tools CP-SAT, comparée à `ortools`
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { utiliseHighs, utiliseOrTools } from '../src/ri/optim.js';
import { genererProgramme } from '../src/cibles/programme/projet.js';
import { genererProgrammeC } from '../src/cibles/c/projet.js';
import { preparerHighsNpm, trouverLibHighsNative } from '../src/cibles/commun/optim-natif.js';
import { preparerEnveloppeOrTools, trouverOrToolsNatif } from '../src/cibles/commun/optim-ortools-natif.js';
import { resoudreAvecHighspy, resoudreAvecOrtoolsPython } from './outils-optim.js';

function executerSurNode(source: string): string | null {
  const res = compiler(source);
  const erreurs = res.diagnostics.filter((d) => d.gravite === 'erreur');
  expect(erreurs, erreurs.map((e) => `L${e.ligne}: ${e.message}`).join('\n')).toEqual([]);

  const aHighs = utiliseHighs(res.application);
  const aOr = utiliseOrTools(res.application);
  if (aOr && !trouverOrToolsNatif()) return null;
  const envOr = aOr ? preparerEnveloppeOrTools() : undefined;

  const dir = mkdtempSync(join(tmpdir(), 'humalis-optim-o4-node-'));
  try {
    const produits = genererProgramme(res.application!, { nom: 'essai', source: 'essai.humalis' });
    for (const [nom, contenu] of produits) writeFileSync(join(dir, nom), contenu);
    if (aHighs) {
      const paquet = preparerHighsNpm({ horsLigne: true });
      mkdirSync(join(dir, 'highs'), { recursive: true });
      writeFileSync(join(dir, 'highs', 'highs.mjs'), readFileSync(paquet.mjs));
      writeFileSync(join(dir, 'highs', 'highs.wasm'), readFileSync(paquet.wasm));
    }
    return execFileSync(process.execPath, [join(dir, 'programme.mjs')], {
      cwd: dir,
      env: { ...process.env, ...(envOr ? { HUMALIS_ORTOOLS_CLI: envOr.binaireCli } : {}) },
      encoding: 'utf8',
      timeout: 30000,
    }).trim();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function executerSurC(source: string): string | null {
  const res = compiler(source);
  const erreurs = res.diagnostics.filter((d) => d.gravite === 'erreur');
  expect(erreurs, erreurs.map((e) => `L${e.ligne}: ${e.message}`).join('\n')).toEqual([]);

  const produits = genererProgrammeC(res.application!, { nom: 'essai', source: 'essai.humalis' });
  const aHighs = produits.has('humalis-optim.c');
  const aOr = produits.has('humalis-ortools.cpp');
  const instHighs = aHighs ? trouverLibHighsNative() : undefined;
  if (aHighs && !instHighs) return null;
  const envOr = aOr && trouverOrToolsNatif() ? preparerEnveloppeOrTools() : undefined;
  if (aOr && !envOr) return null;

  const dir = mkdtempSync(join(tmpdir(), 'humalis-optim-o4-c-'));
  try {
    for (const [nom, contenu] of produits) writeFileSync(join(dir, nom), contenu);
    const bin = join(dir, 'programme');
    const cSources = [...produits.keys()].filter((f) => f.endsWith('.c'));
    const cppLib = process.platform === 'darwin' ? '-lc++' : '-lstdc++';
    const extraFlags: string[] = [];
    if (instHighs) extraFlags.push(`-I${instHighs.dossierInclude}`, instHighs.bibliotheque, cppLib);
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

describe('Zone 6 — O4 : cycles de précédences refusés à la compilation', () => {
  it('refuse auto-cycle, cycle à 2, cycle à 3 et cycle dans ordres', () => {
    const base = `type op :
    nom : texte
    duree : nombre entier

programme :
    variable ops = [op avec nom "A" et duree 10, op avec nom "B" et duree 20, op avec nom "C" et duree 15]
    variable h = planifier emploi du temps :
        taches ops avec duree duree
        horizon 100
`;
    const autoCycle = compiler(base + '        ordre "A" avant "A"\n    afficher h.statut\n');
    expect(autoCycle.diagnostics.some((d) => d.message.includes('cycle de précédences'))).toBe(true);

    const cycle2 = compiler(base + '        ordre "A" avant "B"\n        ordre "B" avant "A"\n    afficher h.statut\n');
    expect(cycle2.diagnostics.some((d) => d.message.includes('cycle de précédences'))).toBe(true);

    const cycle3 = compiler(base + '        ordre "A" avant "B"\n        ordre "B" avant "C"\n        ordre "C" avant "A"\n    afficher h.statut\n');
    expect(cycle3.diagnostics.some((d) => d.message.includes('cycle de précédences'))).toBe(true);

    const cycleListe = compiler(base + '        ordres [["A", "B"], ["B", "C"], ["C", "A"]]\n    afficher h.statut\n');
    expect(cycleListe.diagnostics.some((d) => d.message.includes('cycle de précédences'))).toBe(true);
  });
});

describe('Zone 6 — O4 : planifier emploi du temps (Node, C natif et ortools Python)', { timeout: 30_000 }, () => {
  it('1. Job-shop classique 3 jobs × 3 machines (exemple officiel OR-Tools, makespan = 11)', () => {
    // Job 0: (M0, 3) -> (M1, 2) -> (M2, 2)
    // Job 1: (M0, 2) -> (M2, 1) -> (M1, 4)
    // Job 2: (M1, 4) -> (M2, 3)
    // Makespan optimal bien connu = 11.
    const source = `type operation :
    nom : texte
    duree : nombre entier
    machine : texte

programme :
    variable ops = [operation avec nom "J0_0" et duree 3 et machine "M0", operation avec nom "J0_1" et duree 2 et machine "M1", operation avec nom "J0_2" et duree 2 et machine "M2", operation avec nom "J1_0" et duree 2 et machine "M0", operation avec nom "J1_1" et duree 1 et machine "M2", operation avec nom "J1_2" et duree 4 et machine "M1", operation avec nom "J2_0" et duree 4 et machine "M1", operation avec nom "J2_1" et duree 3 et machine "M2"]
    variable horaire = planifier emploi du temps :
        taches ops avec duree duree et ressource machine
        horizon 30
        ordre "J0_0" avant "J0_1"
        ordre "J0_1" avant "J0_2"
        ordre "J1_0" avant "J1_1"
        ordre "J1_1" avant "J1_2"
        ordre "J2_0" avant "J2_1"
        minimiser duree totale
        en au plus 10 secondes
    afficher en json de horaire
`;
    const ref = resoudreAvecOrtoolsPython({
      genre: 'edt',
      nbTaches: 8,
      horizon: 30,
      nbRessources: 3,
      durees: [3, 2, 2, 2, 1, 4, 4, 3],
      ressources: [0, 1, 2, 0, 2, 1, 1, 2],
      ordres: [
        { avant: 0, apres: 1 }, { avant: 1, apres: 2 },
        { avant: 3, apres: 4 }, { avant: 4, apres: 5 },
        { avant: 6, apres: 7 },
      ],
      indispos: [],
      objectif: 'duree',
      delai: 5,
    });

    const verifier = (sortie: string | null) => {
      if (sortie === null) return;
      const h = JSON.parse(sortie);
      expect(h.statut).toBe('optimal');
      expect(h.dureeTotale).toBe(11);
      expect(h.etapes).toHaveLength(8);
      // Trié par début croissant
      for (let i = 1; i < h.etapes.length; i++) {
        expect(h.etapes[i].debut).toBeGreaterThanOrEqual(h.etapes[i - 1].debut);
      }
      const parNom = new Map<string, { debut: number; fin: number; ressource: string }>();
      for (const e of h.etapes) parNom.set(e.nom, e);
      // Précédences
      expect(parNom.get('J0_0')!.fin).toBeLessThanOrEqual(parNom.get('J0_1')!.debut);
      expect(parNom.get('J0_1')!.fin).toBeLessThanOrEqual(parNom.get('J0_2')!.debut);
      expect(parNom.get('J1_0')!.fin).toBeLessThanOrEqual(parNom.get('J1_1')!.debut);
      expect(parNom.get('J1_1')!.fin).toBeLessThanOrEqual(parNom.get('J1_2')!.debut);
      expect(parNom.get('J2_0')!.fin).toBeLessThanOrEqual(parNom.get('J2_1')!.debut);
      // Non-chevauchement par machine
      for (const m of ['M0', 'M1', 'M2']) {
        const ms = h.etapes.filter((e: { ressource: string }) => e.ressource === m).sort((a: { debut: number }, b: { debut: number }) => a.debut - b.debut);
        for (let i = 1; i < ms.length; i++) {
          expect(ms[i - 1].fin).toBeLessThanOrEqual(ms[i].debut);
        }
      }
    };

    verifier(executerSurNode(source));
    verifier(executerSurC(source));
    if (ref) {
      expect(ref.statut).toBe('optimal');
      expect(ref.duree_totale).toBe(11);
    }
  });

  it('2. Indisponibilité de ressource + debut au plus tot + fin au plus tard + minimiser retards', () => {
    // Deux tâches sur "four" (durées 30 et 25), four indisponible de 20 à 50.
    // T1 (duree 30, debut_tot 0, echeance 60) et T2 (duree 25, debut_tot 0, echeance 80).
    // Aucune tâche ne rentre dans [0, 20], donc T1 commence à 50 -> fin 80 (retard 20), T2 80 -> 105 (retard 25) => total 45,
    // ou T2 50 -> 75 (retard 0), T1 75 -> 105 (retard 45) => total 45 ! Makespan = 105.
    const source = `type fournee :
    nom : texte
    duree : nombre entier
    poste : texte
    tot : nombre entier
    echeance : nombre entier

programme :
    variable ops = [fournee avec nom "Pains" et duree 30 et poste "four" et tot 0 et echeance 60, fournee avec nom "Brioches" et duree 25 et poste "four" et tot 0 et echeance 80]
    variable horaire = planifier emploi du temps :
        taches ops avec duree duree et ressource poste et debut au plus tot tot et fin au plus tard echeance
        horizon 150
        indisponible "four" de 20 a 50
        minimiser retards
        en au plus 5 secondes
    afficher en json de horaire
`;
    const ref = resoudreAvecOrtoolsPython({
      genre: 'edt',
      nbTaches: 2,
      horizon: 150,
      nbRessources: 1,
      durees: [30, 25],
      ressources: [0, 0],
      debutMin: [0, 0],
      finMax: [60, 80],
      ordres: [],
      indispos: [{ ressource: 0, debut: 20, fin: 50 }],
      objectif: 'retards',
      delai: 5,
    });

    const verifier = (sortie: string | null) => {
      if (sortie === null) return;
      const h = JSON.parse(sortie);
      expect(h.statut).toBe('optimal');
      expect(h.dureeTotale).toBe(105);
      for (const e of h.etapes) {
        // Aucun chevauchement avec l'indisponibilité [20, 50]
        expect(e.fin <= 20 || e.debut >= 50).toBe(true);
      }
    };

    verifier(executerSurNode(source));
    verifier(executerSurC(source));
    if (ref) {
      expect(ref.statut).toBe('optimal');
      expect(ref.duree_totale).toBe(105);
    }
  });
});

describe('Zone 6 — O4 : affecter … a … (HiGHS linéaire et OR-Tools CP-SAT logique)', { timeout: 30_000 }, () => {
  it('3. Affectation linéaire (exemple du plan § 5.4) : routée vers HiGHS sans OR-Tools, comparée à highspy', () => {
    const source = `programme :
    variable equipe = ["Awa", "Léo", "Mina"]
    variable creneaux = ["Matin", "Midi", "Soir"]
    variable couts = matrice [[2, 5, 8], [4, 2, 6], [7, 4, 1]]
    variable rep = affecter equipe a creneaux :
        cout couts
        chaque element de equipe recoit exactement 1
        chaque element de creneaux recoit exactement 1
        interdit "Awa" sur "Soir"
        minimiser cout total
        en au plus 5 secondes
    afficher en json de rep
`;
    const comp = compiler(source);
    expect(comp.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(utiliseHighs(comp.application)).toBe(true);
    expect(utiliseOrTools(comp.application)).toBe(false);

    // Optimum : Awa->Matin (2), Léo->Midi (2), Mina->Soir (1) => coût total = 5
    const ref = resoudreAvecHighspy({
      sens: 'minimiser',
      variables: [2, 5, 8, 4, 2, 6, 7, 4, 1].map((c, idx) => ({
        nom: `x${idx}`, basse: 0, haute: idx === 2 ? 0 : 1, cout: c, type: 'booleen' as const,
      })),
      contraintes: [
        ...[0, 1, 2].map((i) => ({ termes: [0, 1, 2].map((j) => ({ indice: i * 3 + j, coeff: 1 })), basse: 1, haute: 1 })),
        ...[0, 1, 2].map((j) => ({ termes: [0, 1, 2].map((i) => ({ indice: i * 3 + j, coeff: 1 })), basse: 1, haute: 1 })),
      ],
    });

    const verifier = (sortie: string | null) => {
      if (sortie === null) return;
      const r = JSON.parse(sortie);
      expect(r.statut).toBe('optimal');
      expect(r.coutTotal).toBe(5);
      expect(r.affectations).toEqual([
        { source: 'Awa', cible: 'Matin', cout: 2 },
        { source: 'Léo', cible: 'Midi', cout: 2 },
        { source: 'Mina', cible: 'Soir', cout: 1 },
      ]);
    };

    verifier(executerSurNode(source));
    verifier(executerSurC(source));
    if (ref) {
      expect(ref.statut).toBe('optimal');
      expect(ref.objectif).toBeCloseTo(5, 6);
    }
  });

  it('4. Affectation de gardes avec règles logiques : routée vers OR-Tools CP-SAT, comparée à ortools Python', () => {
    // 4 soignants, 3 gardes ("Matin", "Soir", "Nuit").
    // Chaque soignant fait entre 1 et 2 gardes ; chaque garde a exactement 2 soignants.
    // Oblige "Awa" sur "Nuit", interdit "Léo" sur "Nuit".
    // Règle logique : si "Awa" sur "Nuit" alors non ("Awa" sur "Matin") ;
    // et au plus 1 parmi ["Mina" sur "Nuit", "Nora" sur "Nuit"].
    const source = `programme :
    variable equipe = ["Awa", "Léo", "Mina", "Nora"]
    variable gardes = ["Matin", "Soir", "Nuit"]
    variable couts = matrice [[1, 3, 2], [2, 1, 9], [4, 2, 1], [3, 5, 2]]
    variable rep = affecter equipe a gardes :
        cout couts
        chaque element de equipe recoit entre 1 et 2
        chaque element de gardes recoit exactement 2
        oblige "Awa" sur "Nuit"
        interdit "Léo" sur "Nuit"
        contrainte si "Awa" sur "Nuit" alors non ("Awa" sur "Matin")
        contrainte au plus 1 parmi ["Mina" sur "Nuit", "Nora" sur "Nuit"]
        minimiser cout total
        en au plus 5 secondes
    afficher en json de rep
`;
    const comp = compiler(source);
    expect(comp.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(utiliseOrTools(comp.application)).toBe(true);
    expect(utiliseHighs(comp.application)).toBe(false);

    const coutsPlats = [1, 3, 2, 2, 1, 9, 4, 2, 1, 3, 5, 2];
    const ref = resoudreAvecOrtoolsPython({
      genre: 'cpsat',
      variables: coutsPlats.map((_, idx) => ({
        basse: idx === 2 ? 1 : 0,
        haute: idx === 5 ? 0 : 1,
        booleen: false,
      })),
      contraintes: [
        ...[0, 1, 2, 3].map((i) => ({ genre: 'lineaire', indices: [0, 1, 2].map((j) => i * 3 + j), coeffs: [1, 1, 1], basse: 1, haute: 2 })),
        ...[0, 1, 2].map((j) => ({ genre: 'lineaire', indices: [0, 1, 2, 3].map((i) => i * 3 + j), coeffs: [1, 1, 1, 1], basse: 2, haute: 2 })),
        { genre: 'implication', condition: { genre: 'varBool', var: 2 }, consequence: { genre: 'non', valeur: { genre: 'varBool', var: 0 } } },
        { genre: 'cardinalite', elements: [{ genre: 'varBool', var: 8 }, { genre: 'varBool', var: 11 }], basse: 0, haute: 1 },
      ],
      objectif: { sens: 'minimiser', indices: coutsPlats.map((_, i) => i), coeffs: coutsPlats, constante: 0, echelle: 1 },
    });

    const verifier = (sortie: string | null) => {
      if (sortie === null) return;
      const r = JSON.parse(sortie);
      expect(r.statut).toBe('optimal');
      // Nuit (2): Awa(2) + Mina(1) = 3 ; Matin (2): Léo(2) + Nora(3) = 5 ; Soir (2): Léo(1) + Mina(2) = 3 => total = 11 !
      expect(r.coutTotal).toBe(11);
      expect(r.affectations).toHaveLength(6);
      const a = (s: string, c: string) => r.affectations.some((x: { source: string; cible: string }) => x.source === s && x.cible === c);
      expect(a('Awa', 'Nuit')).toBe(true);
      expect(a('Awa', 'Matin')).toBe(false);
      expect(a('Léo', 'Nuit')).toBe(false);
      expect((a('Mina', 'Nuit') ? 1 : 0) + (a('Nora', 'Nuit') ? 1 : 0)).toBeLessThanOrEqual(1);
    };

    verifier(executerSurNode(source));
    verifier(executerSurC(source));
    if (ref) {
      expect(ref.statut).toBe('optimal');
      expect(ref.objectif).toBe(11);
    }
  });

  it('5. Exemples documentés exemples/optimisation/tournees.humalis et atelier.humalis : compilent et tournent sur Node et C', () => {
    const racine = process.cwd();
    const srcTournees = readFileSync(join(racine, 'exemples', 'optimisation', 'tournees.humalis'), 'utf-8');
    const srcAtelier = readFileSync(join(racine, 'exemples', 'optimisation', 'atelier.humalis'), 'utf-8');

    const verifierTournees = (sortie: string | null) => {
      if (sortie === null) return;
      expect(sortie).toContain('Distance totale :');
      expect(sortie).toContain('Boulangerie');
      expect(sortie).toContain('Épicerie');
      expect(sortie).toContain('Cantine');
    };
    verifierTournees(executerSurNode(srcTournees));
    verifierTournees(executerSurC(srcTournees));

    const verifierAtelier = (sortie: string | null) => {
      if (sortie === null) return;
      expect(sortie).toContain('Durée totale : 100 min');
      expect(sortie).toContain('Découpe (scie)');
      expect(sortie).toContain('Perçage (perceuse)');
      expect(sortie).toContain('Assemblage (etabli)');
      expect(sortie).toContain('Vernis (etabli)');
    };
    verifierAtelier(executerSurNode(srcAtelier));
    verifierAtelier(executerSurC(srcAtelier));
  });
});
