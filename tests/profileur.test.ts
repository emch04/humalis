import { describe, it, expect } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProgramme } from '../src/cibles/programme/projet.js';
import { appliquerLignesHumalis, avecReperes } from '../src/cibles/lignes-humalis.js';
import { lignesDeLaCarte, octets, profilerProgramme, temps } from '../src/outils/profiler.js';
import { programme } from './analyse/aide.js';

// « humalis profiler » : un vrai programme tourne sous le profileur de Node ; le temps, les appels et la mémoire
// reviennent à ses lignes Humalis.

const CALCUL = programme(
  'fonction fibonacci avec n (nombre) rend nombre :',
  '>si n est inferieur a 2 :',
  '>>rendre n',
  '>rendre fibonacci(n - 1) + fibonacci(n - 2)',
  '',
  'fonction somme_carres avec n (nombre) rend nombre :',
  '>variable total = 0',
  '>pour chaque i de 1 a n :',
  '>>changer total par total + i * i',
  '>rendre total',
  '',
  'programme :',
  '>variable mots = []',
  '>pour chaque i de 1 a 200000 :',
  '>>ajouter "mot {i}" a mots',
  '>afficher fibonacci(25)',
  '>afficher somme_carres(2000000)',
  '>afficher nombre de mots',
  '>si nombre de arguments est superieur a 0 :',
  '>>quitter avec le code 3',
);

/** Le programme produit avec sa carte, comme le fait « humalis profiler ». */
function produire(source: string, dossier: string): Map<string, string> {
  writeFileSync(join(dossier, 'calcul.humalis'), source);
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  const produits = avecReperes(() => genererProgramme(r.application!, { nom: 'calcul', source: 'calcul.humalis' }));
  produits.delete('LISEZMOI.md');
  return appliquerLignesHumalis(produits, { fichiers: ['calcul.humalis'], versLesSources: '.', lire: () => source });
}

describe('humalis profiler', () => {
  it('rend le temps, les appels, les passages et la mémoire aux lignes Humalis', async () => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-essai-profil-'));
    try {
      const fichiers = produire(CALCUL, dossier);
      let sortie = '';
      const r = await profilerProgramme(fichiers, [], { nom: 'calcul.humalis', sources: dossier, base: dossier, stdio: 'pipe', sortie: (t) => (sortie += t) });
      expect(sortie).toBe('75025\n2666668666670699500\n200000\n');
      expect(r.code).toBe(0);
      const p = r.profil!;
      // Les appels sont exacts : ils viennent de la couverture de V8, pas des échantillons.
      const fibonacci = p.fonctions.find((f) => f.nom === 'fibonacci')!;
      expect(fibonacci.lieu).toEqual({ fichier: 'calcul.humalis', ligne: 1 });
      expect(fibonacci.appels).toBe(242785);
      expect(p.fonctions.find((f) => f.nom === 'programme')).toMatchObject({ lieu: { ligne: 12 }, appels: 1 });
      expect(p.fonctions.find((f) => f.nom === 'somme_carres')).toMatchObject({ lieu: { ligne: 6 }, appels: 1 });
      // Le programme englobe ses fonctions.
      const tout = p.fonctions.find((f) => f.nom === 'programme')!;
      expect(tout.total).toBeGreaterThanOrEqual(fibonacci.total);
      // Les passages de chaque ligne, exacts eux aussi.
      expect(p.lignes.find((l) => l.lieu.ligne === 9)).toMatchObject({ passages: 2000000, texte: 'changer total par total + i * i' });
      expect(p.lignes.find((l) => l.lieu.ligne === 15)!.passages).toBe(200000);
      // Le texte « mot {i} » : sa mise en forme (un outil du programme produit) revient à la ligne 15.
      expect(p.lignes.find((l) => l.lieu.ligne === 15)!.propre).toBeGreaterThan(0);
      expect(p.memoireMax).toBeGreaterThan(10 * 1024 * 1024);
      expect(r.rapport).toContain('fibonacci (calcul.humalis:1)');
      expect(r.rapport).toContain('242 785 appels');
      expect(r.rapport).toMatch(/calcul\.humalis:15 +[\d,]+ m?s .*200 000 passages +ajouter "mot \{i\}" a mots/);
      expect(r.rapport).toContain('mémoire au plus haut');
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 60000);

  it('garde le code de sortie du programme et ses arguments', async () => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-essai-profil-'));
    try {
      const r = await profilerProgramme(produire(CALCUL, dossier), ['x'], { nom: 'calcul.humalis', sources: dossier, base: dossier, stdio: 'pipe' });
      expect(r.code).toBe(3);
      expect(r.profil!.fonctions.length).toBeGreaterThan(0);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 60000);

  it('relit la carte : chaque ligne produite retrouve sa ligne Humalis', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-essai-profil-'));
    try {
      const fichiers = produire(CALCUL, dossier);
      const code = fichiers.get('programme.mjs')!;
      const lignes = lignesDeLaCarte(JSON.parse(fichiers.get('programme.mjs.map')!), code, dossier, dossier);
      const produites = code.split('\n');
      const ligneDe = (motif: string) => lignes.get(produites.findIndex((l) => l.includes(motif)) + 1);
      expect(ligneDe('function fibonacci(')).toEqual({ fichier: 'calcul.humalis', ligne: 1 });
      expect(ligneDe('total = total + (i * i)')).toEqual({ fichier: 'calcul.humalis', ligne: 9 });
      expect(ligneDe('mots.push(`mot ')).toEqual({ fichier: 'calcul.humalis', ligne: 15 });
      // Les outils du programme produit n'ont pas de ligne Humalis.
      expect(ligneDe('function formaterNombre(')).toBeUndefined();
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });

  it('écrit les durées et les tailles en français', () => {
    expect(temps(0.42)).toBe('0,4 ms');
    expect(temps(12.4)).toBe('12 ms');
    expect(temps(1350)).toBe('1,35 s');
    expect(octets(48.2 * 1024 * 1024)).toBe('48,2 Mo');
    expect(octets(2048)).toBe('2 ko');
  });
});
