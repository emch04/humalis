/**
 * Essais de la Zone 6, étape O3 (`planifier tournees :`, OR-Tools Routing) :
 * - exécute de vrais programmes Humalis en Programme Node et Programme C natif (`-Wall -std=c11`)
 *   et compare à `ortools` (Python) sur :
 *   1. VRP à capacités homogènes et hétérogènes (`vehicules avec capacites [...]`)
 *   2. VRPTW complet (fenêtres horaires, durée de service, respect strict de chaque fenêtre)
 *   3. Matrice `durees` distincte de `distances`, `sans retour au depot` et `cout fixe … par vehicule`
 *   4. Cas impossible (capacité insuffisante et fenêtre horaire impossible)
 *   5. Refus propres sur les cibles non supportées (`statique`, `carte`, `godot`, `web`).
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { verifierOptimPourLaCible } from '../src/cibles/optim-refus.js';
import { utiliseHighs, utiliseOrTools } from '../src/ri/optim.js';
import { genererProgramme } from '../src/cibles/programme/projet.js';
import { genererProgrammeC } from '../src/cibles/c/projet.js';
import { preparerEnveloppeOrTools, trouverOrToolsNatif } from '../src/cibles/commun/optim-ortools-natif.js';
import { resoudreAvecOrtoolsPython } from './outils-optim.js';

function executerSurNode(source: string): string | null {
  if (!trouverOrToolsNatif()) return null;
  const envOr = preparerEnveloppeOrTools();
  const res = compiler(source);
  const erreurs = res.diagnostics.filter((d) => d.gravite === 'erreur');
  expect(erreurs, erreurs.map((e) => `L${e.ligne}: ${e.message}`).join('\n')).toEqual([]);
  expect(utiliseOrTools(res.application)).toBe(true);
  expect(utiliseHighs(res.application)).toBe(false);

  const dir = mkdtempSync(join(tmpdir(), 'humalis-optim-o3-node-'));
  try {
    const produits = genererProgramme(res.application!, { nom: 'essai', source: 'essai.humalis' });
    for (const [nom, contenu] of produits) writeFileSync(join(dir, nom), contenu);
    return execFileSync(process.execPath, [join(dir, 'programme.mjs')], {
      cwd: dir,
      env: { ...process.env, HUMALIS_ORTOOLS_CLI: envOr.binaireCli },
      encoding: 'utf8',
      timeout: 30000,
    }).trim();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function executerSurC(source: string): string | null {
  if (!trouverOrToolsNatif()) return null;
  const envOr = preparerEnveloppeOrTools();
  const res = compiler(source);
  const erreurs = res.diagnostics.filter((d) => d.gravite === 'erreur');
  expect(erreurs, erreurs.map((e) => `L${e.ligne}: ${e.message}`).join('\n')).toEqual([]);

  const dir = mkdtempSync(join(tmpdir(), 'humalis-optim-o3-c-'));
  try {
    const produits = genererProgrammeC(res.application!, { nom: 'essai', source: 'essai.humalis' });
    expect(produits.has('humalis-ortools.cpp')).toBe(true);
    expect(produits.has('humalis-optim.c')).toBe(false);
    for (const [nom, contenu] of produits) writeFileSync(join(dir, nom), contenu);
    const bin = join(dir, 'programme');
    const cSources = [...produits.keys()].filter((f) => f.endsWith('.c'));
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
        envOr.objetWrapper,
        ...envOr.drapeauxLien,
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

describe('Zone 6 — O3 : planifier tournees (Node, C natif et référence ortools Python)', { timeout: 30_000 }, () => {
  it('1. VRP à capacités homogènes et hétérogènes : concorde avec ortools Python', () => {
    const source = `type client :
    nom : texte
    colis : nombre entier

programme :
    variable clients = [client avec nom "Boulangerie" et colis 12, client avec nom "Épicerie" et colis 8, client avec nom "Cantine" et colis 15]
    variable trajets = matrice [[0, 5, 8, 6], [5, 0, 4, 7], [8, 4, 0, 3], [6, 7, 3, 0]]
    variable plan = planifier tournees :
        depot 1
        arrets clients
        vehicules avec capacites [15, 25]
        distances trajets
        demande colis
        en au plus 5 secondes
    afficher en json de plan
`;
    const ref = resoudreAvecOrtoolsPython({
      genre: 'tournees',
      nbNoeuds: 4,
      depot: 0,
      nbVehicules: 2,
      distances: [0, 5, 8, 6, 5, 0, 4, 7, 8, 4, 0, 3, 6, 7, 3, 0],
      demandes: [0, 12, 8, 15],
      capacites: [15, 25],
      delai: 5,
    });

    const verifier = (sortie: string | null) => {
      if (sortie === null) return;
      const p = JSON.parse(sortie);
      expect(p.statut).toBe('trouve');
      expect(p.distanceTotale).toBe(27);
      expect(p.tournees.length).toBe(2);
      const visites = new Set<number>();
      for (const t of p.tournees) {
        const cap = t.vehicule === 1 ? 15 : 25;
        expect(t.charge).toBeLessThanOrEqual(cap);
        expect(t.indices[0]).toBe(1);
        expect(t.indices[t.indices.length - 1]).toBe(1);
        for (const idx of t.indices) if (idx !== 1) visites.add(idx);
      }
      expect([...visites].sort()).toEqual([2, 3, 4]);
    };

    verifier(executerSurNode(source));
    verifier(executerSurC(source));
    if (ref) {
      expect(ref.statut).toBe('trouve');
      expect(ref.distance_totale).toBe(27);
    }
  });

  it('2. VRPTW complet (exemple du plan § 5.2) : respect strict des fenêtres horaires et de la durée de service', () => {
    const source = `type client :
    nom : texte
    colis : nombre entier
    ouverture : nombre entier
    fermeture : nombre entier

programme :
    variable clients = [client avec nom "Boulangerie" et colis 12 et ouverture 0 et fermeture 120, client avec nom "Épicerie" et colis 8 et ouverture 60 et fermeture 240, client avec nom "Cantine" et colis 15 et ouverture 30 et fermeture 180]
    variable trajets = matrice [[0, 5, 8, 6], [5, 0, 4, 7], [8, 4, 0, 3], [6, 7, 3, 0]]
    variable plan = planifier tournees :
        depot 1
        arrets clients
        vehicules 2 avec capacite 25
        distances trajets
        demande colis
        fenetres de ouverture a fermeture
        duree de service 10
        en au plus 10 secondes
    afficher en json de plan
`;
    const ref = resoudreAvecOrtoolsPython({
      genre: 'tournees',
      nbNoeuds: 4,
      depot: 0,
      nbVehicules: 2,
      distances: [0, 5, 8, 6, 5, 0, 4, 7, 8, 4, 0, 3, 6, 7, 3, 0],
      demandes: [0, 12, 8, 15],
      capacites: [25, 25],
      fenetresDebut: [0, 0, 60, 30],
      fenetresFin: [0, 120, 240, 180],
      dureeService: 10,
      delai: 5,
    });

    const fenetres: Record<number, [number, number]> = {
      2: [0, 120],
      3: [60, 240],
      4: [30, 180],
    };

    const verifier = (sortie: string | null) => {
      if (sortie === null) return;
      const p = JSON.parse(sortie);
      expect(p.statut).toBe('trouve');
      expect(p.distanceTotale).toBe(27);
      const visites = new Set<number>();
      for (const t of p.tournees) {
        expect(t.charge).toBeLessThanOrEqual(25);
        expect(t.etapes[0]).toBe('Dépôt');
        expect(t.etapes[t.etapes.length - 1]).toBe('Dépôt');
        expect(t.horaires.length).toBe(t.indices.length);
        for (let k = 0; k < t.indices.length; k++) {
          const idx: number = t.indices[k];
          if (idx !== 1) {
            visites.add(idx);
            const [deb, fin] = fenetres[idx]!;
            expect(t.horaires[k]).toBeGreaterThanOrEqual(deb);
            expect(t.horaires[k]).toBeLessThanOrEqual(fin);
          }
          if (k > 0) {
            expect(t.horaires[k]).toBeGreaterThanOrEqual(t.horaires[k - 1]);
          }
        }
      }
      expect([...visites].sort()).toEqual([2, 3, 4]);
    };

    verifier(executerSurNode(source));
    verifier(executerSurC(source));
    if (ref) {
      expect(ref.statut).toBe('trouve');
      expect(ref.distance_totale).toBe(27);
    }
  });

  it('3. Matrice durees séparée, sans retour au depot et cout fixe par vehicule', () => {
    // 2 clients : distances dépôt->1 = 10, 1->2 = 5, 2->dépôt = 100 (coûteux si retour, 0 sans retour !).
    // Durées distinctes : dépôt->1 = 20, 1->2 = 15. Fenêtres : client 1 [15, 30], client 2 [35, 60].
    // Avec cout fixe 50 par vehicule et 2 véhicules disponibles : 1 seul véhicule est utilisé !
    const source = `type client :
    nom : texte
    ouverture : nombre entier
    fermeture : nombre entier

programme :
    variable clients = [client avec nom "Nord" et ouverture 15 et fermeture 30, client avec nom "Sud" et ouverture 35 et fermeture 60]
    variable dist = matrice [[0, 10, 40], [100, 0, 5], [100, 5, 0]]
    variable temps = matrice [[0, 20, 50], [20, 0, 15], [50, 15, 0]]
    variable plan = planifier tournees :
        depot 1
        arrets clients
        vehicules 2
        distances dist
        durees temps
        fenetres de ouverture a fermeture
        duree de service 5
        sans retour au depot
        cout fixe 50 par vehicule
        en au plus 5 secondes
    afficher en json de plan
`;
    const ref = resoudreAvecOrtoolsPython({
      genre: 'tournees',
      nbNoeuds: 3,
      depot: 0,
      nbVehicules: 2,
      distances: [0, 10, 40, 100, 0, 5, 100, 5, 0],
      durees: [0, 20, 50, 20, 0, 15, 50, 15, 0],
      fenetresDebut: [0, 15, 35],
      fenetresFin: [0, 30, 60],
      dureeService: 5,
      sansRetour: true,
      coutFixe: 50,
      delai: 5,
    });

    const verifier = (sortie: string | null) => {
      if (sortie === null) return;
      const p = JSON.parse(sortie);
      expect(p.statut).toBe('trouve');
      // Sans retour : 10 + 5 = 15, avec 1 seul véhicule (grâce au coût fixe 50)
      expect(p.distanceTotale).toBe(15);
      expect(p.tournees).toHaveLength(1);
      expect(p.tournees[0].etapes).toEqual(['Dépôt', 'Nord', 'Sud']);
      expect(p.tournees[0].indices).toEqual([1, 2, 3]);
      // Horaires : départ 0, arrivée Nord 20 (service 5 -> 25), trajet 15 -> arrivée Sud 40 ∈ [35, 60]
      expect(p.tournees[0].horaires[1]).toBeGreaterThanOrEqual(15);
      expect(p.tournees[0].horaires[1]).toBeLessThanOrEqual(30);
      expect(p.tournees[0].horaires[2]).toBeGreaterThanOrEqual(35);
      expect(p.tournees[0].horaires[2]).toBeLessThanOrEqual(60);
    };

    verifier(executerSurNode(source));
    verifier(executerSurC(source));
    if (ref) {
      expect(ref.statut).toBe('trouve');
      expect(ref.distance_totale).toBe(15);
    }
  });

  it('4. Cas impossibles (capacité insuffisante et fenêtre horaire inatteignable)', () => {
    const capImpossible = `type client :
    nom : texte
    colis : nombre entier

programme :
    variable clients = [client avec nom "A" et colis 30, client avec nom "B" et colis 25]
    variable trajets = matrice [[0, 5, 6], [5, 0, 4], [6, 4, 0]]
    variable plan = planifier tournees :
        depot 1
        arrets clients
        vehicules 2 avec capacite 20
        distances trajets
        demande colis
        en au plus 5 secondes
    afficher "{plan.statut}|{nombre de plan.tournees}"
`;
    const n1 = executerSurNode(capImpossible);
    if (n1 !== null) expect(n1).toBe('impossible|0');
    const c1 = executerSurC(capImpossible);
    if (c1 !== null) expect(c1).toBe('impossible|0');

    const fenImpossible = `type client :
    nom : texte
    ouverture : nombre entier
    fermeture : nombre entier

programme :
    variable clients = [client avec nom "Loin" et ouverture 0 et fermeture 10]
    variable trajets = matrice [[0, 50], [50, 0]]
    variable plan = planifier tournees :
        depot 1
        arrets clients
        vehicules 1
        distances trajets
        fenetres de ouverture a fermeture
        en au plus 5 secondes
    afficher "{plan.statut}|{nombre de plan.tournees}"
`;
    const refFen = resoudreAvecOrtoolsPython({
      genre: 'tournees',
      nbNoeuds: 2,
      depot: 0,
      nbVehicules: 1,
      distances: [0, 50, 50, 0],
      fenetresDebut: [0, 0],
      fenetresFin: [0, 10],
      delai: 5,
    });
    const n2 = executerSurNode(fenImpossible);
    if (n2 !== null) expect(n2).toBe('impossible|0');
    const c2 = executerSurC(fenImpossible);
    if (c2 !== null) expect(c2).toBe('impossible|0');
    if (refFen) expect(refFen.statut).toBe('impossible');
  });

  it('5. Refus propres sur les cibles non supportées (statique, carte, godot, web)', () => {
    const res = compiler(`programme :
    variable d = matrice [[0, 5], [5, 0]]
    variable p = planifier tournees :
        distances d
        vehicules 1
    afficher p.statut
`);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    for (const cible of ['statique', 'carte', 'godot', 'web']) {
      expect(verifierOptimPourLaCible(res.application!, cible).length).toBeGreaterThan(0);
    }
    expect(verifierOptimPourLaCible(res.application!, 'programme')).toEqual([]);
    expect(verifierOptimPourLaCible(res.application!, 'c')).toEqual([]);
  });
});
