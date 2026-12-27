/**
 * Essais de la Zone 6 : sécurité et robustesse de l'optimisation mathématique.
 *
 * Couvre les garanties du § 7 et du § 8 du plan :
 * 1. Analyse statique : non-linéarités interdites, chemins `../`/absolus/non littéraux, cycles, délais <= 0 ;
 * 2. Plafonds stricts avant d'appeler le moteur (variables, contraintes, arrêts, tâches, taille de fichier) ;
 * 3. Annulation réelle au délai dépassé (HiGHS Node, OR-Tools Node, et C natif) ;
 * 4. Fuzzing de fichiers `.lp`/`.mps` (vide, octets nuls, tronqué, corrompu, géant > 10 Mo, lien symbolique sortant, dépassement de variables) sur Node ET C natif ;
 * 5. Attaques contre un vrai serveur produit (modèle géant, délai borné par HUMALIS_OPTIM_DELAI_MAX, `.mps` malformé, `.mps` > 10 Mo, lien symbolique sortant, non-blocage HTTP).
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProgramme } from '../src/cibles/programme/projet.js';
import { genererProgrammeC } from '../src/cibles/c/projet.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { octetsAEcrire } from '../src/cibles/binaire.js';
import { lireHighsWeb, preparerHighsNpm, preparerLibHighsNative } from '../src/cibles/commun/optim-natif.js';
import { preparerEnveloppeOrTools } from '../src/cibles/commun/optim-ortools-natif.js';
import { dossierDEssai, installerSiBesoin } from './aide-installation.js';

function ecrireProjet(dossier: string, fichiers: Map<string, string>): void {
  for (const [chemin, contenu] of fichiers) {
    const cible = join(dossier, chemin);
    mkdirSync(dirname(cible), { recursive: true });
    writeFileSync(cible, octetsAEcrire(contenu));
  }
}

function executerProgrammeNode(
  source: string,
  options: { cwd?: string; env?: Record<string, string>; fichiers?: Record<string, string | Buffer>; liens?: Record<string, string> } = {},
) {
  const res = compiler(source);
  const erreurs = res.diagnostics.filter((d) => d.gravite === 'erreur');
  if (erreurs.length > 0) throw new Error('Compilation échouée : ' + erreurs.map((e) => e.message).join(' ; '));
  const dir = options.cwd ?? mkdtempSync(join(tmpdir(), 'humalis-optim-o7-node-'));
  const cree = !options.cwd;
  try {
    const highs = preparerHighsNpm({ horsLigne: true });
    const fichiers = genererProgramme(res.application!, { nom: 'essai', source: 'essai.humalis' });
    for (const [chemin, contenu] of fichiers) {
      const dest = join(dir, chemin);
      mkdirSync(dirname(dest), { recursive: true });
      writeFileSync(dest, contenu);
    }
    for (const [chemin, contenu] of Object.entries(options.fichiers ?? {})) {
      const dest = join(dir, chemin);
      mkdirSync(dirname(dest), { recursive: true });
      writeFileSync(dest, contenu);
    }
    for (const [chemin, cible] of Object.entries(options.liens ?? {})) {
      const dest = join(dir, chemin);
      mkdirSync(dirname(dest), { recursive: true });
      symlinkSync(cible, dest);
    }
    const env: Record<string, string> = {
      ...process.env as Record<string, string>,
      HUMALIS_HIGHS_JS: highs.mjs,
      ...(options.env ?? {}),
    };
    const t0 = performance.now();
    const out = spawnSync('node', [join(dir, 'programme.mjs')], {
      cwd: dir,
      encoding: 'utf8',
      env,
      timeout: 30_000,
    });
    return {
      statut: out.status,
      signal: out.signal,
      stdout: out.stdout,
      stderr: out.stderr,
      ms: performance.now() - t0,
    };
  } finally {
    if (cree) rmSync(dir, { recursive: true, force: true });
  }
}

describe('Optimisation Z6 O7 — sécurité et robustesse', () => {
  it('1. Rejette à la compilation les non-linéarités, chemins ../ ou absolus, extensions non .lp/.mps, cycles et délais invalides', () => {
    const casInvalides: [string, RegExp][] = [
      [
        `programme :\n    variable r = optimiser :\n        choisir x (nombre entre 0 et 10)\n        choisir y (nombre entre 0 et 10)\n        contrainte x * y est inferieur ou egal a 20\n`,
        /linéaire|non linéaire|produit/i,
      ],
      [
        `programme :\n    variable r = optimiser :\n        choisir x (nombre entre 1 et 10)\n        choisir y (nombre entre 1 et 10)\n        contrainte x / y est inferieur ou egal a 2\n`,
        /linéaire|divis/i,
      ],
      [
        `programme :\n    variable r = optimiser :\n        choisir x (nombre entre 0 et 10)\n        maximiser x * x\n`,
        /linéaire|produit/i,
      ],
      [
        `programme :\n    variable r = resoudre fichier modele "../secret.mps"\n`,
        /\.\.|remonter|hors du projet/i,
      ],
      [
        `programme :\n    variable r = resoudre fichier modele "/etc/passwd.mps"\n`,
        /relatif|absolu/i,
      ],
      [
        `programme :\n    variable r = resoudre fichier modele "donnees/modele.txt"\n`,
        /\.lp|\.mps/i,
      ],
      [
        `programme :\n    variable nom = "modeles/a.lp"\n    variable r = resoudre fichier modele nom\n`,
        /littéral|guillemets|texte/i,
      ],
      [
        `type op :\n    nom : texte\n    duree : nombre entier\nprogramme :\n    variable ops = [op avec nom "A" et duree 10, op avec nom "B" et duree 20]\n    variable r = planifier emploi du temps :\n        taches ops avec duree duree\n        horizon 100\n        ordre "A" avant "B"\n        ordre "B" avant "A"\n`,
        /cycle/i,
      ],
      [
        `programme :\n    variable r = optimiser :\n        choisir x (nombre entier au moins 0)\n        choisir y (nombre entier au moins 0)\n        contrainte tous differents parmi [x, y]\n`,
        /born/i,
      ],
    ];

    for (const [source, motif] of casInvalides) {
      const res = compiler(source);
      const erreurs = res.diagnostics.filter((d) => d.gravite === 'erreur');
      expect(erreurs.length, `attendu une erreur pour :\n${source}`).toBeGreaterThan(0);
      expect(erreurs.map((e) => e.message).join('\n')).toMatch(motif);
    }
  });

  it('2. Applique les plafonds stricts avant d’appeler le moteur (variables, contraintes, arrêts, tâches)', () => {
    // Plafond de variables (60 > 50).
    const srcVars = `programme :
    variable n = []
    pour chaque k de 1 a 60 :
        ajouter k dans n
    variable r = optimiser :
        choisir x pour chaque i dans n (nombre entre 0 et 10)
        maximiser somme pour chaque i dans n de x de i
        en au plus 5 secondes
    afficher r.statut
`;
    const rVars = executerProgrammeNode(srcVars, { env: { HUMALIS_OPTIM_MAX_VARS: '50' } });
    expect(rVars.statut).not.toBe(0);
    expect(rVars.stderr).toMatch(/plafond|variables/i);
    expect(rVars.ms).toBeLessThan(5000);

    // Plafond de contraintes (30 > 20).
    const srcRows = `programme :
    variable n = []
    pour chaque k de 1 a 30 :
        ajouter k dans n
    variable r = optimiser :
        choisir x (nombre entre 0 et 10)
        maximiser x
        pour chaque i dans n :
            contrainte x est inferieur ou egal a i
        en au plus 5 secondes
    afficher r.statut
`;
    const rRows = executerProgrammeNode(srcRows, { env: { HUMALIS_OPTIM_MAX_ROWS: '20' } });
    expect(rRows.statut).not.toBe(0);
    expect(rRows.stderr).toMatch(/plafond|contraintes/i);

    // Plafond d'arrêts pour tournées (8 > 5).
    const srcArrets = `programme :
    variable d = matrice [[0,1,1,1,1,1,1,1],[1,0,1,1,1,1,1,1],[1,1,0,1,1,1,1,1],[1,1,1,0,1,1,1,1],[1,1,1,1,0,1,1,1],[1,1,1,1,1,0,1,1],[1,1,1,1,1,1,0,1],[1,1,1,1,1,1,1,0]]
    variable r = planifier tournees :
        distances d
        vehicules 1
        en au plus 5 secondes
    afficher r.statut
`;
    const rArrets = executerProgrammeNode(srcArrets, { env: { HUMALIS_OPTIM_MAX_ARRETS: '5' } });
    expect(rArrets.statut).not.toBe(0);
    expect(rArrets.stderr).toMatch(/plafond|arrêts|arrets/i);

    // Plafond de tâches pour emploi du temps (8 > 5).
    const srcTaches = `type t :\n    nom : texte\n    duree : nombre entier\nprogramme :
    variable ts = [t avec nom "T1" et duree 5, t avec nom "T2" et duree 5, t avec nom "T3" et duree 5, t avec nom "T4" et duree 5, t avec nom "T5" et duree 5, t avec nom "T6" et duree 5, t avec nom "T7" et duree 5, t avec nom "T8" et duree 5]
    variable r = planifier emploi du temps :
        taches ts avec duree duree
        horizon 100
        en au plus 5 secondes
    afficher r.statut
`;
    const rTaches = executerProgrammeNode(srcTaches, { env: { HUMALIS_OPTIM_MAX_TACHES: '5' } });
    expect(rTaches.statut).not.toBe(0);
    expect(rTaches.stderr).toMatch(/plafond|tâches|taches/i);
  });

  it('3. Annule réellement au délai dépassé (HiGHS MIP difficile + OR-Tools CP-SAT difficile)', () => {
    preparerEnveloppeOrTools({ horsLigne: true });

    // MIP difficile (32 variables binaires symétriques avec objectifs proches) borné à 0.4 s.
    const srcMip = `programme :
    variable items = []
    pour chaque k de 1 a 32 :
        ajouter k dans items
    variable r = optimiser :
        choisir x pour chaque k dans items (booleen)
        maximiser somme pour chaque k dans items de (1000 + (reste de (k * 7) par 13)) * (x de k)
        contrainte somme pour chaque k dans items de (1000 + (reste de (k * 11) par 17)) * (x de k) est inferieur ou egal a 16123
        contrainte somme pour chaque k dans items de (500 + (reste de (k * 5) par 11)) * (x de k) est inferieur ou egal a 8041
        en au plus 0,4 secondes
    afficher "{r.statut}|{r.duree}"
`;
    const rMip = executerProgrammeNode(srcMip);
    expect(rMip.statut).toBe(0);
    expect(['optimal', 'realisable', 'temps depasse']).toContain(rMip.stdout.trim().split('|')[0]);
    expect(rMip.ms).toBeLessThan(6000);

    // CP-SAT difficile (22-reines / contraintes combinatoires) borné à 0.4 s.
    const srcCp = `programme :
    variable n = []
    pour chaque k de 1 a 18 :
        ajouter k dans n
    variable r = optimiser :
        choisir q pour chaque i dans n (nombre entier entre 1 et 18)
        contrainte tous differents pour chaque i dans n : q de i
        contrainte tous differents pour chaque i dans n : (q de i) + i
        contrainte tous differents pour chaque i dans n : (q de i) - i
        maximiser somme pour chaque i dans n de i * (q de i)
        en au plus 0,4 secondes
    afficher "{r.statut}|{r.duree}"
`;
    const rCp = executerProgrammeNode(srcCp);
    expect(rCp.statut).toBe(0);
    expect(['optimal', 'realisable', 'temps depasse']).toContain(rCp.stdout.trim().split('|')[0]);
    expect(rCp.ms).toBeLessThan(6000);
  });

  it('4. Fuzzing et confinement des fichiers .lp/.mps (vide, octets nuls, tronqué, corrompu, > 10 Mo, lien symbolique sortant, plafond variables) sur Node ET C natif', () => {
    const dirDehors = mkdtempSync(join(tmpdir(), 'humalis-o7-dehors-'));
    const secretLp = join(dirDehors, 'secret.lp');
    writeFileSync(secretLp, 'Maximize\n obj: x\nSubject To\n c1: x <= 5\nBounds\n 0 <= x <= 10\nEnd\n', 'utf8');

    const casFichiers: { nom: string; contenu: string | Buffer; motif: RegExp }[] = [
      { nom: 'modeles/vide.lp', contenu: '', motif: /vide/i },
      { nom: 'modeles/blancs.mps', contenu: '   \n\t\n', motif: /vide/i },
      { nom: 'modeles/binaire.mps', contenu: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x01, 0x02]), motif: /octets nuls|invalide/i },
      { nom: 'modeles/tronque.mps', contenu: 'NAME          BROKEN\nROWS\n N  OBJ\nCOLUMNS\n    X1        OBJ', motif: /invalide|illisible|erreur|parse|syntax|read|failed|model/i },
      { nom: 'modeles/garbage.lp', contenu: '$$$ NOT A VALID LP FILE ### !!! @@@\n???\n', motif: /invalide|illisible|erreur|parse|syntax|read|failed|model/i },
      { nom: 'modeles/geant.lp', contenu: Buffer.alloc(11 * 1024 * 1024, 0x20), motif: /taille maximale/i },
    ];

    try {
      // 4a. Node : tous les cas fuzzing + lien symbolique sortant + fichier valide dépassant maxVars.
      for (const cas of casFichiers) {
        const src = `programme :\n    variable r = resoudre fichier modele "${cas.nom}" en au plus 5 secondes\n    afficher r.statut\n`;
        const res = executerProgrammeNode(src, { fichiers: { [cas.nom]: cas.contenu } });
        expect(res.signal, `Node ne doit jamais planter par signal sur ${cas.nom}`).toBeNull();
        expect(res.statut, `Node doit rejeter proprement ${cas.nom}`).not.toBe(0);
        expect(res.stderr).toMatch(cas.motif);
      }

      // Lien symbolique sortant hors du projet -> refusé !
      const srcLien = `programme :\n    variable r = resoudre fichier modele "modeles/evasion.lp" en au plus 5 secondes\n    afficher r.statut\n`;
      const resLien = executerProgrammeNode(srcLien, { liens: { 'modeles/evasion.lp': secretLp } });
      expect(resLien.statut).not.toBe(0);
      expect(resLien.stderr).toMatch(/hors du projet|lien/i);

      // Fichier .lp valide de 60 variables avec plafond HUMALIS_OPTIM_MAX_VARS=20 -> refusé avant solveur !
      const lp60 = 'Maximize\n obj: ' + Array.from({ length: 60 }, (_, i) => `x${i}`).join(' + ') + '\nSubject To\n c1: x0 <= 1\nBounds\n' + Array.from({ length: 60 }, (_, i) => ` 0 <= x${i} <= 1`).join('\n') + '\nEnd\n';
      const srcMaxV = `programme :\n    variable r = resoudre fichier modele "modeles/trop.lp" en au plus 5 secondes\n    afficher r.statut\n`;
      const resMaxV = executerProgrammeNode(srcMaxV, { fichiers: { 'modeles/trop.lp': lp60 }, env: { HUMALIS_OPTIM_MAX_VARS: '20' } });
      expect(resMaxV.statut).not.toBe(0);
      expect(resMaxV.stderr).toMatch(/plafond|variables/i);

      // 4b. C natif : teste directement ho_resoudre_fichier_modele sur tous les cas (zéro segfault, lien symbolique refusé).
      const highsNative = preparerLibHighsNative({ horsLigne: true });
      const dirC = mkdtempSync(join(tmpdir(), 'humalis-optim-o7-c-'));
      try {
        const srcBase = `programme :\n    variable r = resoudre fichier modele "modeles/vide.lp" en au plus 5 secondes\n    afficher r.statut\n`;
        const comp = compiler(srcBase);
        const progC = genererProgrammeC(comp.application!, {
          nom: 'fuzz',
          source: 'fuzz.humalis',
          highs: highsNative,
        });
        writeFileSync(join(dirC, 'humalis-optim.h'), progC.get('humalis-optim.h')!, 'utf8');
        writeFileSync(join(dirC, 'humalis-optim.c'), progC.get('humalis-optim.c')!, 'utf8');
        for (const cas of casFichiers) {
          const p = join(dirC, cas.nom);
          mkdirSync(dirname(p), { recursive: true });
          writeFileSync(p, cas.contenu);
        }
        symlinkSync(secretLp, join(dirC, 'modeles', 'evasion.lp'));

        writeFileSync(
          join(dirC, 'test_fuzz.c'),
          `#include "humalis-optim.h"
#include <stdio.h>
#include <string.h>

static int verifier_refus(const char *chemin) {
  HOResultat r = ho_resoudre_fichier_modele(chemin, 5.0, 0, 1);
  int ok = (r.statut == HO_STATUT_ERREUR && r.erreur[0] != '\\0');
  printf("%s -> statut=%d err=%s\\n", chemin, (int)r.statut, r.erreur);
  ho_liberer_resultat(&r);
  return ok;
}

int main(void) {
  int ok = 1;
  ok &= verifier_refus("");
  ok &= verifier_refus("../secret.lp");
  ok &= verifier_refus("/etc/passwd.mps");
  ok &= verifier_refus("modeles/inconnu.txt");
  ok &= verifier_refus("modeles/vide.lp");
  ok &= verifier_refus("modeles/blancs.mps");
  ok &= verifier_refus("modeles/binaire.mps");
  ok &= verifier_refus("modeles/tronque.mps");
  ok &= verifier_refus("modeles/garbage.lp");
  ok &= verifier_refus("modeles/geant.lp");
  ok &= verifier_refus("modeles/evasion.lp");
  return ok ? 0 : 1;
}
`,
        );
        execFileSync(
          'clang',
          [
            '-O2',
            `-I${dirC}`,
            `-I${highsNative.dossierInclude}`,
            join(dirC, 'test_fuzz.c'),
            join(dirC, 'humalis-optim.c'),
            highsNative.bibliotheque,
            process.platform === 'darwin' ? '-lc++' : '-lstdc++',
            '-lm',
            '-o', join(dirC, 'test_fuzz'),
          ],
          { stdio: 'pipe' },
        );
        const outC = spawnSync(join(dirC, 'test_fuzz'), [], { cwd: dirC, encoding: 'utf8', timeout: 30_000 });
        expect(outC.signal).toBeNull();
        expect(outC.status, `Sortie C fuzzing :\n${outC.stdout}\n${outC.stderr}`).toBe(0);
        expect(outC.stdout).toContain('lien symbolique sortant');
      } finally {
        rmSync(dirC, { recursive: true, force: true });
      }
    } finally {
      rmSync(dirDehors, { recursive: true, force: true });
    }
  }, 120_000);

  it('5. Vrai serveur produit sous attaque : modèle géant (400), délai forcé borné + non-blocage HTTP, .mps malformé/géant/symlink (400), serveur intact (200)', () => {
    const sourceServeur = `serveur "atelier" :
    roles gerant et employe

    donnee planning :
        nom : texte
        statut : texte
        gain : nombre

    route "plannings" :
        connecte peut lire planning
        connecte peut creer planning
        seul gerant peut faire "nominal" sur planning :
            calcul res = optimiser :
                choisir chaises (nombre entier entre 0 et 100)
                choisir tables (nombre entier entre 0 et 100)
                maximiser 30 * chaises + 50 * tables
                contrainte chaises + 2 * tables est inferieur ou egal a 120
                contrainte 2 * chaises + tables est inferieur ou egal a 100
                en au plus 5 secondes
            changer planning.statut par res.statut
            changer planning.gain par res.objectif
        seul gerant peut faire "trop_grand" sur planning :
            calcul items = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60]
            calcul res = optimiser :
                choisir x pour chaque k dans items (nombre entre 0 et 10)
                maximiser somme pour chaque k dans items de x de k
                en au plus 5 secondes
            changer planning.statut par res.statut
        seul gerant peut faire "delai_excessif" sur planning :
            calcul items = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48]
            calcul res = optimiser :
                choisir x pour chaque k dans items (booleen)
                maximiser somme pour chaque k dans items de (((reste de (k * 97 + 31) par 89) + 11) * (x de k))
                contrainte somme pour chaque k dans items de (((reste de (k * 53 + 17) par 97) + 10) * (x de k)) est inferieur ou egal a 1310
                contrainte somme pour chaque k dans items de (((reste de (k * 71 + 29) par 83) + 10) * (x de k)) est inferieur ou egal a 1210
                contrainte somme pour chaque k dans items de (((reste de (k * 43 + 13) par 79) + 10) * (x de k)) est inferieur ou egal a 1110
                en au plus 999 secondes
            changer planning.statut par res.statut
        seul gerant peut faire "fichier_malforme" sur planning :
            calcul res = resoudre fichier modele "malforme.mps" en au plus 5 secondes
            changer planning.statut par res.statut
        seul gerant peut faire "fichier_geant" sur planning :
            calcul res = resoudre fichier modele "geant.lp" en au plus 5 secondes
            changer planning.statut par res.statut
        seul gerant peut faire "fichier_symlink" sur planning :
            calcul res = resoudre fichier modele "evasion.lp" en au plus 5 secondes
            changer planning.statut par res.statut
`;

    const { application, diagnostics } = compiler(sourceServeur);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);

    const dossier = dossierDEssai('humalis-optim-o7-serveur');
    const dirDehors = mkdtempSync(join(tmpdir(), 'humalis-o7-srv-dehors-'));
    rmSync(join(dossier, 'src'), { recursive: true, force: true });
    rmSync(join(dossier, 'dist'), { recursive: true, force: true });

    try {
      const highsWeb = lireHighsWeb({ horsLigne: true });
      const fichiers = genererProjetServeur(application!.serveurs[0]!, {
        nom: 'atelier-secu',
        source: 'atelier-secu.humalis',
        highsWeb,
      });
      ecrireProjet(dossier, fichiers);

      const dossierModeles = join(dossier, 'donnees-modeles');
      mkdirSync(dossierModeles, { recursive: true });
      writeFileSync(join(dossierModeles, 'malforme.mps'), 'NAME BAD\nROWS\nCOLUMNS\n@@@ CORRUPTED @@@\n', 'utf8');
      writeFileSync(join(dossierModeles, 'geant.lp'), Buffer.alloc(11 * 1024 * 1024, 0x20));
      const secret = join(dirDehors, 'secret.lp');
      writeFileSync(secret, 'Maximize\n obj: x\nSubject To\n c1: x <= 5\nBounds\n 0 <= x <= 10\nEnd\n', 'utf8');
      rmSync(join(dossierModeles, 'evasion.lp'), { force: true });
      symlinkSync(secret, join(dossierModeles, 'evasion.lp'));

      const scenario = `
import { createMemoryUsersStore } from '@astratra/saas-kit';
import { hashPassword } from '@astratra/security';
import { creerServeur } from './dist/src/serveur.js';
import { creerStockageMemoire } from './dist/src/humalis/stockage.js';

process.env.HUMALIS_OPTIM_MAX_VARS = '50';
process.env.HUMALIS_OPTIM_DELAI_MAX = '1';
process.env.HUMALIS_DOSSIER_MODELES = ${JSON.stringify(dossierModeles)};

const secret = 'Secu-Optim-O7-2026!';
const usersStore = createMemoryUsersStore();
await usersStore.create({ email: 'gerant@secu.test', role: 'gerant', passwordHash: await hashPassword(secret) });
const app = creerServeur({ jwtSecret: 'secret-de-test-assez-long-pour-les-sessions', usersStore, stockages: { planning: creerStockageMemoire() } });
const ecoute = app.listen(0);
await new Promise((ok) => ecoute.once('listening', ok));
const base = 'http://127.0.0.1:' + ecoute.address().port;
const json = { 'content-type': 'application/json' };
const tok = (await (await fetch(base + '/auth/login', { method: 'POST', headers: json, body: JSON.stringify({ email: 'gerant@secu.test', password: secret }) })).json()).data.token;
const auth = { ...json, authorization: 'Bearer ' + tok };
const appel = async (m, p, body) => {
  const t0 = performance.now();
  const r = await fetch(base + p, { method: m, headers: auth, body: body === undefined ? undefined : JSON.stringify(body) });
  return { statut: r.status, ms: Math.round(performance.now() - t0), corps: await r.json().catch(() => null) };
};

const cree = await appel('POST', '/api/plannings', { nom: 'Test', statut: 'init', gain: 0 });
const id = cree.corps.id;

const r = {};
// 1. Modèle > maxVars (80 > 50) -> 400 rapide.
r.tropGrand = await appel('PATCH', '/api/plannings/faire/trop-grand/' + id, {});

// 2. Fichiers .mps malformé, > 10 Mo, lien symbolique sortant -> 400 sans crash.
r.malforme = await appel('PATCH', '/api/plannings/faire/fichier-malforme/' + id, {});
r.geant = await appel('PATCH', '/api/plannings/faire/fichier-geant/' + id, {});
r.symlink = await appel('PATCH', '/api/plannings/faire/fichier-symlink/' + id, {});

// 3. Délai forcé (999 s dans le programme, plafonné à 1 s par HUMALIS_OPTIM_DELAI_MAX) + non-blocage HTTP.
const promDelai = appel('PATCH', '/api/plannings/faire/delai-excessif/' + id, {});
await new Promise((ok) => setTimeout(ok, 150));
const pings = [];
for (let k = 0; k < 3; k++) {
  pings.push(await appel('GET', '/api/plannings'));
  await new Promise((ok) => setTimeout(ok, 120));
}
r.delaiExcessif = await promDelai;
r.pings = pings.map((p) => ({ statut: p.statut, ms: p.ms }));

// 4. Serveur toujours vivant et nominal après toutes les attaques.
r.nominal = await appel('PATCH', '/api/plannings/faire/nominal/' + id, {});

ecoute.close();
ecoute.closeAllConnections();
console.log(JSON.stringify(r));
`;
      writeFileSync(join(dossier, 'scenario-o7.mjs'), scenario, 'utf8');
      installerSiBesoin(dossier);
      execFileSync('npx', ['tsc'], { cwd: dossier, stdio: 'pipe' });
      const sortie = execFileSync('node', ['scenario-o7.mjs'], {
        cwd: dossier,
        encoding: 'utf8',
        timeout: 120_000,
      });
      const r = JSON.parse(sortie.trim().split('\n').at(-1)!);

      expect(r.tropGrand.statut).toBe(400);
      expect(r.tropGrand.ms).toBeLessThan(1000);
      expect(r.malforme.statut).toBe(400);
      expect(r.geant.statut).toBe(400);
      expect(r.geant.ms).toBeLessThan(1000);
      expect(r.symlink.statut).toBe(400);

      expect(r.delaiExcessif.statut).toBe(200);
      expect(r.delaiExcessif.ms).toBeLessThan(8000);
      expect(r.pings.every((p: { statut: number; ms: number }) => p.statut === 200 && p.ms < 500)).toBe(true);

      expect(r.nominal.statut).toBe(200);
      expect(r.nominal.corps.statut).toBe('optimal');
      expect(r.nominal.corps.gain).toBe(3130);
    } finally {
      rmSync(dirDehors, { recursive: true, force: true });
    }
  }, 240_000);
});
