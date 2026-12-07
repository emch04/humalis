import { describe, it, expect } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compiler } from '../src/compilateur.js';
import { genererProgramme } from '../src/cibles/programme/projet.js';
import { genererProgrammeC } from '../src/cibles/c/projet.js';

// Zone 2 (Z2.8) — Exemples du calcul scientifique, documentation et guides.
// Chaque exemple dans exemples/calcul/ compile sans erreur, s'exécute en Node et en C natif,
// et produit exactement la même sortie.

const racine = fileURLToPath(new URL('..', import.meta.url));
const compilateurC = process.env.CC || 'cc';
const ccPresent = spawnSync(compilateurC, ['--version'], { encoding: 'utf8' }).status === 0;
const surMac = process.platform === 'darwin';

interface SpecExemple {
  fichier: string;
  attendus: RegExp[];
}

const EXEMPLES_CALCUL: SpecExemple[] = [
  {
    fichier: 'exemples/calcul/algebre-lineaire.humalis',
    attendus: [
      /Solution du système :/,
      /Valeurs propres/,
      /Cholesky/,
      /Valeurs singulières/,
    ],
  },
  {
    fichier: 'exemples/calcul/analyse-spectrale.humalis',
    attendus: [
      /Spectre/,
      /Fréquence dominante/,
      /Reconstruction/,
    ],
  },
  {
    fichier: 'exemples/calcul/simulation-ressort.humalis',
    attendus: [
      /Ressort amorti/,
      /Robertson/,
    ],
  },
  {
    fichier: 'exemples/calcul/analyse-statistique.humalis',
    attendus: [
      /Variance/,
      /Corrélation/,
      /Régression linéaire/,
      /Test de Student/,
    ],
  },
];

function executerNode(source: string, nom: string): string {
  const { application, diagnostics } = compiler(source);
  const erreurs = diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `ligne ${d.ligne} : ${d.message}`);
  expect(erreurs, nom).toEqual([]);
  const fichiers = genererProgramme(application!, { nom, source: `${nom}.humalis` });
  const dossier = mkdtempSync(join(tmpdir(), `humalis-z28-node-${nom}-`));
  try {
    for (const [chemin, contenu] of fichiers) {
      const complet = join(dossier, chemin);
      mkdirSync(dirname(complet), { recursive: true });
      writeFileSync(complet, contenu);
    }
    return execFileSync('node', [join(dossier, 'programme.mjs')], { encoding: 'utf8', timeout: 30_000 }).trim();
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

function executerC(source: string, nom: string): string {
  const { application, diagnostics } = compiler(source);
  const erreurs = diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `ligne ${d.ligne} : ${d.message}`);
  expect(erreurs, nom).toEqual([]);
  const fichiers = genererProgrammeC(application!, { nom, source: `${nom}.humalis` });
  const dossier = mkdtempSync(join(tmpdir(), `humalis-z28-c-${nom}-`));
  try {
    for (const [chemin, contenu] of fichiers) {
      const complet = join(dossier, chemin);
      mkdirSync(dirname(complet), { recursive: true });
      writeFileSync(complet, contenu);
    }
    const sourcesC = [...fichiers.keys()].filter((k) => k.endsWith('.c')).map((k) => join(dossier, k));
    const binaire = join(dossier, nom);
    const drapeaux = ['-std=c11', '-O2', '-I', dossier, ...sourcesC, '-o', binaire, '-lm', '-lpthread'];
    if (surMac) drapeaux.push('-DH_BLAS_ACCELERATE', '-DACCELERATE_NEW_LAPACK', '-framework', 'Accelerate');
    execFileSync(compilateurC, drapeaux, { encoding: 'utf8', timeout: 60_000 });
    return execFileSync(binaire, [], { encoding: 'utf8', timeout: 30_000 }).trim();
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

describe('Z2.8 — Exemples du calcul scientifique', () => {
  for (const spec of EXEMPLES_CALCUL) {
    const chemin = join(racine, spec.fichier);
    const nom = spec.fichier.split('/').pop()!.replace('.humalis', '');

    it(`${spec.fichier} existe, compile et tourne sur Node et en C avec la même sortie`, () => {
      expect(existsSync(chemin), `${spec.fichier} manquant`).toBe(true);
      const source = readFileSync(chemin, 'utf8');
      const sortieNode = executerNode(source, nom);
      for (const motif of spec.attendus) {
        expect(sortieNode, `${spec.fichier} (${motif})`).toMatch(motif);
      }
      if (ccPresent) {
        const sortieC = executerC(source, nom);
        expect(sortieC, `${spec.fichier} parité C vs Node`).toBe(sortieNode);
      }
    }, 60_000);
  }
});

describe('Z2.8 — Documentation du calcul scientifique', () => {
  const phrases = [
    'resoudre systeme',
    'valeurs propres de',
    'vecteurs propres de',
    'decomposition lu de',
    'decomposition qr de',
    'decomposition cholesky de',
    'decomposition svd de',
    'transformee de fourier de',
    'spectre de',
    'transformee inverse de fourier de',
    'resoudre equation differentielle',
    'methode raide',
    'variance de',
    'ecart type echantillon de',
    'quantile',
    'covariance de',
    'correlation de',
    'regression lineaire de',
    'test de student de',
  ];

  it.each(['docs/guide.md', 'docs/guide.en.md', 'docs/antiseche.md', 'docs/exemples.md', 'llms.txt'])(
    '%s documente toutes les phrases du calcul scientifique',
    (fichier) => {
      const contenu = readFileSync(join(racine, fichier), 'utf8');
      for (const phrase of phrases) {
        expect(contenu, `${fichier} doit mentionner « ${phrase} »`).toContain(phrase);
      }
    },
  );
});
