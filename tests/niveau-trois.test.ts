import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { compilerProjet } from '../src/fichiers.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { genererProgramme } from '../src/cibles/programme/projet.js';
import { programme, erreurs } from './analyse/aide.js';

// Le niveau 3 (les types à plusieurs formes, les nombres, les dates, les motifs, les essais de fonctions) et les
// paquets Humalis.

const cli = new URL('../dist/cli.js', import.meta.url).pathname;

/** Le programme produit, lancé pour de vrai. */
function lancer(source: string) {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-niveau-trois-'));
  try {
    writeFileSync(join(dossier, 'programme.mjs'), genererProgramme(r.application!, { nom: 'n3', source: 'n3.humalis' }).get('programme.mjs')!);
    const fini = spawnSync(process.execPath, ['programme.mjs'], { cwd: dossier, encoding: 'utf8' });
    return { code: fini.status, sortie: fini.stdout, erreur: fini.stderr };
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

const FORMES = ['type forme :', '>cercle avec rayon : nombre', '>rectangle avec largeur : nombre et hauteur : nombre', '>point'];

describe('les types à plusieurs formes', () => {
  it('chaque forme a ses champs ; « selon » les traite cas par cas', () => {
    const r = lancer(programme(
      ...FORMES, '',
      'fonction aire avec f (forme) rend nombre :', '>selon f :', '>>cas cercle :', '>>>rendre 3 * f.rayon * f.rayon', '>>cas rectangle :', '>>>rendre f.largeur * f.hauteur', '>>cas point :', '>>>rendre 0', '',
      'programme :', '>pour chaque f dans [cercle avec rayon 2, rectangle avec largeur 3 et hauteur 4, point] :', '>>afficher "{f.forme} {aire(f)}"',
    ));
    expect(r.erreur).toBe('');
    expect(r.sortie).toBe('cercle 12\nrectangle 12\npoint 0\n');
  });

  it('dit la forme oubliée, le champ lu hors de son cas, et le champ manquant', () => {
    const fautes = erreurs(programme(...FORMES, '', 'fonction aire avec f (forme) rend nombre :', '>selon f :', '>>cas cercle :', '>>>rendre f.largeur', '>rendre f.rayon', '', 'programme :', '>afficher aire(rectangle avec largeur 3)'));
    expect(fautes.join('\n')).toContain('« selon » oublie les formes rectangle, point');
    expect(fautes.join('\n')).toContain('« largeur » n\'existe que pour la forme rectangle');
    expect(fautes.join('\n')).toContain('« rayon » n\'existe que pour la forme cercle');
    expect(fautes.join('\n')).toContain('il manque le champ « hauteur » au « rectangle »');
  });

  it('Swift, Kotlin et C# : une valeur porte le nom de sa forme', () => {
    const source = readFileSync(new URL('../exemples/formes-et-bibliotheque.humalis', import.meta.url), 'utf8');
    const application = compiler(source).application!;
    const apple = [...genererProjetApple(application, { nom: 'a', source: 'a.humalis' }).fichiers.values()].join('\n');
    expect(apple).toMatch(/Fiche\d+\(forme: "cercle", rayon: 2\)/);
    expect(apple).toContain('@MainActor func hasardGraineHumalis(');
    const android = [...genererProjetAndroid(application, { nom: 'a', source: 'a.humalis' }).fichiers.values()].join('\n');
    expect(android).toContain('fiche("forme" to "cercle", "rayon" to 2.0)');
    const windows = [...genererProjetWindows(application, { nom: 'a', source: 'a.humalis' }).fichiers.values()].join('\n');
    expect(windows).toContain('V.FicheDe(("forme", "cercle"), ("rayon", 2d))');
  });
});

describe('les nombres, les dates et les motifs', () => {
  it('calcule comme attendu, et dit l’erreur d’une date mal écrite', () => {
    const r = lancer(programme(
      'programme :',
      '>afficher joindre [puissance de 2 par 10, valeur absolue de -4, arrondi inferieur de 3,7, arrondi superieur de 3,2, sinus de (pi / 2), cosinus de 0] avec " "',
      '>afficher joindre [hasard entre 1 et 1000 avec la graine 42, hasard entre 1 et 1000 avec la graine 42, hasard entre -5 et 5 avec la graine -7] avec " "',
      '>calcul d = "2026-07-14"',
      '>afficher "{jour de la semaine de d} {jour du mois de d}/{mois de d}/{annee de d}"',
      '>calcul t = "Commande 12, puis 345"',
      '>si t correspond au motif "[0-9]+" :',
      '>>afficher joindre (trouver le motif "[0-9]+" dans t) avec " et "',
      '>afficher remplacer le motif "([0-9]+)" par "n° $1" dans t',
      '>essayer :',
      '>>afficher annee de "demain"',
      '>si erreur :',
      '>>afficher raison',
    ));
    expect(r.erreur).toBe('');
    // La suite de la graine 42 est la même sur chaque cible (vérifiée aussi avec Swift) : 602, puis 449.
    expect(r.sortie).toBe('1024 4 3 4 1 1\n602 449 -1\nmardi 14/7/2026\n12 et 345\nCommande n° 12, puis n° 345\n« annee de » lit une date (AAAA-MM-JJ) ; demain n\'en est pas une.\n');
  });
});

describe('les essais de fonctions et les paquets', () => {
  it('humalis tester lance les essais de fonctions avec Node, et dit l’échec', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-essais-'));
    try {
      mkdirSync(join(dossier, 'tests'));
      writeFileSync(join(dossier, 'humalis.projet.json'), '{ "principal": "app.humalis" }\n');
      writeFileSync(join(dossier, 'app.humalis'), programme('fonction retirer avec solde (nombre) et montant (nombre) rend nombre :', '>si montant est superieur a solde :', '>>refuser "Solde insuffisant"', '>rendre solde - montant', '', 'page "accueil" :', '>titre "A"'));
      writeFileSync(join(dossier, 'tests', 'calculs.test.humalis'), programme('test "le retrait" :', '>verifier que retirer(50, 20) vaut 30', '>verifier que retirer(10, 30) refuse "Solde insuffisant"', '>verifier que retirer(10, 3) vaut 8'));
      const r = spawnSync(process.execPath, [cli, 'tester'], { cwd: dossier, encoding: 'utf8' });
      expect(r.stdout).toBe('✓ tests/calculs.test.humalis, ligne 2, test « le retrait » : vaut 30\n✓ tests/calculs.test.humalis, ligne 3, test « le retrait » : refuse « Solde insuffisant »\n✗ tests/calculs.test.humalis, ligne 4, test « le retrait » : attendu 8, obtenu 7\n2 réussies, 1 échouée.\n');
      expect(r.status).toBe(1);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 60_000);

  it('un paquet se trouve dans paquets/ puis dans node_modules/, avec ses types et ses fichiers', () => {
    const fichiers: Record<string, string> = {
      'projet.humalis': programme('utiliser paquet "dates-fr"', 'utiliser paquet "outils-fr"', '', 'programme :', '>variable fete = jour_ferie avec nom "Fête nationale" et date "2026-07-14"', '>si est_ferie(fete.date) :', '>>afficher poli(fete.nom)'),
      'paquets/dates-fr/paquet.humalis': programme('paquet "dates-fr" version "1.0.0"', '', 'utiliser fichier "./feries.humalis"', '', 'type jour_ferie :', '>nom : texte', '>date : date', '', 'fonction est_ferie avec jour (texte) rend booleen :', '>rendre jour est dans dates_feriees()'),
      'paquets/dates-fr/feries.humalis': programme('fonction dates_feriees :', '>rendre ["2026-01-01", "2026-07-14"]'),
      'node_modules/outils-fr/paquet.humalis': programme('paquet "outils-fr" version "2.1.0"', '', 'fonction poli avec nom :', '>rendre "Bonjour, {nom}"'),
    };
    const r = compilerProjet('projet.humalis', (chemin) => fichiers[chemin]);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const absent = compilerProjet('projet.humalis', (chemin) => (chemin.startsWith('node_modules') ? undefined : fichiers[chemin]));
    expect(absent.diagnostics.map((d) => d.message).join('\n')).toContain('le paquet « outils-fr » est introuvable (cherché dans paquets/outils-fr/ et node_modules/outils-fr/');
    const autreNom = compilerProjet('projet.humalis', (chemin) => (chemin === 'node_modules/outils-fr/paquet.humalis' ? fichiers[chemin]!.replace('"outils-fr"', '"autre"') : fichiers[chemin]));
    expect(autreNom.diagnostics.map((d) => d.message).join('\n')).toContain('déclare le paquet « autre », pas « outils-fr »');
  });

  it('un projet dans un sous-dossier trouve le paquets/ des dossiers au-dessus ; le plus proche passe en premier', () => {
    const outils = (texte: string) => programme('paquet "outils-fr" version "1.0.0"', '', 'type carnet :', '>nom : texte', '', 'fonction poli avec nom (texte) rend texte :', `>rendre "${texte}, {nom}"`);
    const projet = programme('utiliser paquet "outils-fr"', '', 'programme :', '>variable c = carnet avec nom "Camille"', '>afficher poli(c.nom)');
    const loin: Record<string, string> = { 'apps/caisse/projet.humalis': projet, 'paquets/outils-fr/paquet.humalis': outils('Bonjour') };
    const r = compilerProjet('apps/caisse/projet.humalis', (chemin) => loin[chemin]);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const proche = { ...loin, 'apps/caisse/paquets/outils-fr/paquet.humalis': outils('Salut') };
    const r2 = compilerProjet('apps/caisse/projet.humalis', (chemin) => proche[chemin]);
    expect(r2.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(JSON.stringify(r2.application)).toContain('Salut');
    expect(JSON.stringify(r2.application)).not.toContain('Bonjour');
  });

  it('humalis paquet nouveau crée un paquet dont les essais passent', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-paquet-'));
    try {
      const cree = spawnSync(process.execPath, [cli, 'paquet', 'nouveau', 'mon-paquet'], { cwd: dossier, encoding: 'utf8' });
      expect(cree.status).toBe(0);
      expect(JSON.parse(readFileSync(join(dossier, 'paquets', 'mon-paquet', 'package.json'), 'utf8')).name).toBe('mon-paquet');
      const essais = spawnSync(process.execPath, [cli, 'tester', join('paquets', 'mon-paquet')], { cwd: dossier, encoding: 'utf8' });
      expect(essais.stdout).toBe('✓ paquet.humalis, ligne 9, test « double » : vaut 4\n1 réussie, 0 échouée.\n');
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 60_000);
});
