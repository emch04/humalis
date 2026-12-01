/**
 * Le journal par niveau (groupe B, B1) : « journal "…" avec a et b », « journal avertissement|erreur|detail "…" »,
 * écrit aussi en production, sur chaque cible ; « journal a partir de … » et « journal en json » règlent le seuil
 * et le format. Différent de « noter », qui se tait en production.
 */
import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProgramme } from '../src/cibles/programme/projet.js';
import { genererProgrammeC, bibliothequesC } from '../src/cibles/c/projet.js';
import { genererMicrologiciel, verifierPourCarte } from '../src/cibles/carte/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { programme } from './analyse/aide.js';

/** Les erreurs de la compilation complète (« Ligne 2 : … » compris). */
const erreurs = (source: string) =>
  compiler(source).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`);

const application = (source: string) => {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return r.application!;
};

function lancer(source: string, env: Record<string, string> = {}) {
  const app = application(source);
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-journal-'));
  try {
    writeFileSync(join(dossier, 'programme.mjs'), genererProgramme(app, { nom: 'essai', source: 'essai.humalis' }).get('programme.mjs')!);
    const env2: NodeJS.ProcessEnv = { ...process.env, ...env };
    if (!('NODE_ENV' in env)) delete env2.NODE_ENV;
    if (!('HUMALIS_JOURNAL' in env)) delete env2.HUMALIS_JOURNAL;
    const fini = spawnSync(process.execPath, ['programme.mjs'], { cwd: dossier, encoding: 'utf8', env: env2 });
    return { code: fini.status, sortie: fini.stdout, erreur: fini.stderr };
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

const QUATRE = programme(
  'programme :',
  '>variable stock = 3',
  '>journal detail "Panier recalculé" avec stock',
  '>journal "Commande validée" avec stock',
  '>journal avertissement "Stock bas" avec stock',
  '>journal erreur "Paiement refusé"',
);

const HEURE = String.raw`\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z`;

describe('« journal » : la lecture et les refus', () => {
  it('lit les quatre niveaux, avec ou sans valeurs', () => {
    expect(erreurs(QUATRE)).toEqual([]);
    expect(erreurs(programme('programme :', '>variable quantite = 1', '>variable ville = "Lyon"', '>journal "Deux" avec quantite et ville'))).toEqual([]);
  });

  it('refuse un niveau inconnu, en citant les niveaux', () => {
    const e = erreurs(programme('programme :', '>journal grave "Panne"'));
    expect(e.join('\n')).toMatch(/2 : .*« grave ».*avertissement.*erreur.*detail/);
  });

  it('refuse un journal sans message', () => {
    expect(erreurs(programme('programme :', '>journal avertissement')).join('\n')).toMatch(/2 : .*message/);
  });

  it('refuse un message qui n’est pas un texte', () => {
    expect(erreurs(programme('programme :', '>journal 42')).join('\n')).toMatch(/2 : .*texte/);
  });

  it('refuse « journal » directement dans la page, comme « noter »', () => {
    const r = compiler('page "a" :\n    titre "A"\n    journal "Ouverte"');
    expect(r.diagnostics.map((d) => d.message).join('\n')).toContain('« journal » s’écrit dans un événement');
  });

  it('refuse un réglage de seuil inconnu', () => {
    expect(erreurs(programme('programme :', '>journal a partir de grave')).join('\n')).toMatch(/2 : .*« grave »/);
  });
});

describe('« journal » dans un programme lancé', () => {
  it('écrit information et détail sur la sortie standard, avertissement et erreur sur la sortie d’erreur', () => {
    const r = lancer(QUATRE);
    expect(r.code).toBe(0);
    const sortie = r.sortie.trim().split('\n');
    const erreur = r.erreur.trim().split('\n');
    expect(sortie).toHaveLength(2);
    expect(sortie[0]).toMatch(new RegExp(`^${HEURE} DETAIL Panier recalculé ; stock = 3 \\[[^\\]]+:3\\]$`));
    expect(sortie[1]).toMatch(new RegExp(`^${HEURE} INFORMATION Commande validée ; stock = 3 \\[[^\\]]+:4\\]$`));
    expect(erreur).toHaveLength(2);
    expect(erreur[0]).toMatch(new RegExp(`^${HEURE} AVERTISSEMENT Stock bas ; stock = 3 \\[[^\\]]+:5\\]$`));
    expect(erreur[1]).toMatch(new RegExp(`^${HEURE} ERREUR Paiement refusé \\[[^\\]]+:6\\]$`));
  });

  it('écrit en production (contrairement à « noter »), sans le détail', () => {
    const r = lancer(QUATRE, { NODE_ENV: 'production' });
    expect(r.sortie).not.toContain('DETAIL');
    expect(r.sortie).toContain('INFORMATION Commande validée');
    expect(r.erreur).toContain('AVERTISSEMENT Stock bas');
    expect(r.erreur).toContain('ERREUR Paiement refusé');
  });

  it('HUMALIS_JOURNAL règle le seuil, et l’emporte sur la production', () => {
    const haut = lancer(QUATRE, { HUMALIS_JOURNAL: 'erreur' });
    expect(haut.sortie).toBe('');
    expect(haut.erreur.trim().split('\n')).toHaveLength(1);
    const bas = lancer(QUATRE, { NODE_ENV: 'production', HUMALIS_JOURNAL: 'detail' });
    expect(bas.sortie).toContain('DETAIL Panier recalculé');
  });

  it('« journal a partir de avertissement » cache information et détail ; HUMALIS_JOURNAL l’emporte', () => {
    const source = QUATRE.replace('programme :\n', 'programme :\n    journal a partir de avertissement\n');
    const r = lancer(source);
    expect(r.sortie).toBe('');
    expect(r.erreur).toContain('AVERTISSEMENT Stock bas');
    expect(lancer(source, { HUMALIS_JOURNAL: 'information' }).sortie).toContain('INFORMATION Commande validée');
  });

  it('« journal en json » : une ligne JSON par événement', () => {
    const r = lancer(QUATRE.replace('programme :\n', 'programme :\n    journal en json\n'));
    const lignes = [...r.sortie.trim().split('\n'), ...r.erreur.trim().split('\n')].map((l) => JSON.parse(l));
    expect(lignes.map((l) => l.niveau)).toEqual(['detail', 'information', 'avertissement', 'erreur']);
    expect(lignes[2]).toMatchObject({ niveau: 'avertissement', message: 'Stock bas', stock: 3 });
    expect(lignes[2].moment).toMatch(new RegExp(`^${HEURE}$`));
    expect(lignes[2].ligne).toMatch(/:6$/);
  });

  it('masque les secrets : mot de passe, jeton, clé, secret, même dans une fiche', () => {
    const source = programme(
      'type compte :',
      '>nom : texte',
      '>jeton : texte',
      '',
      'programme :',
      '>variable mot_de_passe = "abc123"',
      '>variable c = compte avec nom "Lina" et jeton "xyz789"',
      '>journal "Connexion" avec mot_de_passe et c',
    );
    const r = lancer(source);
    expect(r.sortie).not.toContain('abc123');
    expect(r.sortie).not.toContain('xyz789');
    expect(r.sortie).toContain('mot_de_passe = «masqué»');
    expect(r.sortie).toContain('"Lina"');
    const json = lancer(source.replace('programme :\n', 'programme :\n    journal en json\n'));
    expect(json.sortie).not.toContain('abc123');
    expect(JSON.parse(json.sortie.trim()).mot_de_passe).toBe('«masqué»');
  });
});

const SERVEUR = [
  'serveur "api" :',
  '    journal a partir de avertissement',
  '    journal en json',
  '    donnee commande :',
  '        total : nombre',
  '    route "commandes" :',
  '        seul admin peut lire commande',
  '        seul admin peut faire "valider" sur commande :',
  '            journal "Commande validée" avec commande.total',
  '            journal avertissement "Gros total" avec commande.total',
  '',
  'page "a" :',
  '    titre "A"',
].join('\n');

describe('« journal » sur le serveur', () => {
  it('passe par journalHumalis, avec son niveau et son lieu', () => {
    const app = application(SERVEUR);
    const fichiers = genererProjetServeur(app.serveurs[0]!, { nom: 'api', source: 'api.humalis' });
    const serveur = fichiers.get('src/serveur.ts')!;
    expect(serveur).toContain(`journalHumalis("information", "@humalis-lieu:9", [["\\"Commande validée\\"", "Commande validée", true], ["commande.total", `);
    expect(serveur).toContain(`journalHumalis("avertissement", "@humalis-lieu:10", `);
  });

  it('le texte lisible passe par createLogger de @astratra/core ; le seuil et le JSON viennent du bloc', () => {
    const app = application(SERVEUR);
    const fichiers = genererProjetServeur(app.serveurs[0]!, { nom: 'api', source: 'api.humalis' });
    const lignes = fichiers.get('src/humalis/journal.ts')!;
    expect(lignes).toContain("import { createLogger } from '@astratra/core';");
    expect(lignes).toContain('process.env.HUMALIS_JOURNAL');
    expect(fichiers.get('src/serveur.ts')).toContain('reglerJournalHumalis({ seuil: "avertissement", json: true });');
    expect(JSON.parse(fichiers.get('package.json')!).dependencies['@astratra/core']).toMatch(/^\^?\d+\.\d+\.\d+$/);
  });

  it('un serveur sans journal ne dépend pas de @astratra/core', () => {
    const app = application(SERVEUR.replace(/ {4}journal.*\n/g, '').replace(/ {12}journal.*\n/g, ''));
    const fichiers = genererProjetServeur(app.serveurs[0]!, { nom: 'api', source: 'api.humalis' });
    expect(JSON.parse(fichiers.get('package.json')!).dependencies['@astratra/core']).toBeUndefined();
    expect(fichiers.has('src/humalis/journal.ts')).toBe(false);
  });
});

const PAGE = [
  'page "accueil" :',
  '    titre "Panier"',
  '    variable total = 12',
  '    bouton "Payer"',
  '    quand l\'utilisateur clique sur "Payer" :',
  '        journal "Paiement demandé" avec total',
  '        journal erreur "Paiement refusé"',
].join('\n');

describe('« journal » dans les applications', () => {
  it('web (moteur) : écrit aussi dans le site construit (pas de garde import.meta.env.DEV)', () => {
    const fichiers = genererProjetMoteur(application(PAGE), { nom: 'essai', source: 'essai.humalis' });
    const couche = fichiers.get('src/couches/accueil.js')!;
    expect(couche).toContain(`journalHumalis('information', '@humalis-lieu:6', [['"Paiement demandé"', 'Paiement demandé', true], ['total', total.v]]);`);
    expect(couche).not.toMatch(/import\.meta\.env\.DEV\) journalHumalis/);
    const outils = fichiers.get('src/humalis/outils.js')!;
    expect(outils).toContain('console.error');
    expect(outils).toContain('«masqué»');
  });

  it('Apple : Logger d’os, visible même en Release', () => {
    const { fichiers } = genererProjetApple(application(PAGE), { nom: 'Essai', source: 'essai.humalis' });
    const tout = [...fichiers.values()].join('\n');
    expect(tout).toContain('HumalisJournal.ecrire(.information, "@humalis-lieu:6", [(');
    expect(tout).toContain('HumalisJournal.ecrire(.erreur, "@humalis-lieu:7", [(');
    expect(tout).toContain('import os');
    expect(tout).toMatch(/Logger\(subsystem: Bundle\.main\.bundleIdentifier \?\? "humalis", category: "journal"\)/);
    expect(tout).toContain('privacy: .public');
  });

  it('Android : Log.i, Log.e, étiquette Humalis', () => {
    const { fichiers } = genererProjetAndroid(application(PAGE), { nom: 'Essai', source: 'essai.humalis' });
    const tout = [...fichiers.values()].join('\n');
    expect(tout).toContain('HumalisJournal.ecrire("information", "@humalis-lieu:6", listOf(Triple(');
    expect(tout).toMatch(/"erreur" -> Log\.e\("Humalis", texte\)/);
  });

  it('Windows : Trace et un fichier par jour dans LOCALAPPDATA', () => {
    const { fichiers } = genererProjetWindows(application(PAGE), { nom: 'Essai', source: 'essai.humalis' });
    const tout = [...fichiers.values()].join('\n');
    expect(tout).toContain('HumalisJournal.Ecrire("information", "@humalis-lieu:6", (');
    const journal = fichiers.get('Humalis/HumalisJournal.cs')!;
    expect(journal).toContain('Environment.SpecialFolder.LocalApplicationData');
    expect(journal).toContain('Trace.WriteLine');
    expect(journal).not.toContain('[Conditional("DEBUG")]');
  });
});

const compilateurC = process.env.CC || 'cc';
const ccPresent = spawnSync(compilateurC, ['--version'], { encoding: 'utf8' }).status === 0;

/** Le même programme par Node et par la cible C : mêmes lignes, l'heure mise à part. */
function lancerLesDeux(source: string, env: Record<string, string> = {}) {
  const app = application(source);
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-journal-c-'));
  try {
    for (const [chemin, contenu] of genererProgrammeC(app, { nom: 'essai', source: 'essai.humalis' })) writeFileSync(join(dossier, chemin), contenu);
    const cc = spawnSync(compilateurC, ['-O1', '-std=c11', '-pthread', '-Wall', '-Wextra', '-DH_COMPTER', '-o', 'programme', 'programme.c', 'humalis.c', ...bibliothequesC(app).map((b) => `-l${b}`)], { cwd: dossier, encoding: 'utf8' });
    expect(cc.stderr).not.toMatch(/warning|error/);
    expect(cc.status).toBe(0);
    const env2: NodeJS.ProcessEnv = { ...process.env, ...env };
    if (!('NODE_ENV' in env)) delete env2.NODE_ENV;
    if (!('HUMALIS_JOURNAL' in env)) delete env2.HUMALIS_JOURNAL;
    const c = spawnSync(join(dossier, 'programme'), [], { cwd: dossier, encoding: 'utf8', env: env2 });
    const js = lancer(source, env);
    const sansHeure = (t: string) => t.replace(new RegExp(HEURE, 'g'), 'HEURE');
    return { c: { code: c.status, sortie: sansHeure(c.stdout), erreur: sansHeure(c.stderr) }, js: { code: js.code, sortie: sansHeure(js.sortie), erreur: sansHeure(js.erreur) } };
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

describe.skipIf(!ccPresent)('« journal » dans la cible C', { timeout: 60_000 }, () => {
  it('écrit les mêmes lignes que le programme Node, aux mêmes sorties', () => {
    const r = lancerLesDeux(QUATRE);
    expect(r.c).toEqual(r.js);
    expect(r.c.erreur).toContain('HEURE AVERTISSEMENT Stock bas ; stock = 3 [');
  });

  it('suit le seuil (production, HUMALIS_JOURNAL, « journal a partir de … »)', () => {
    expect(lancerLesDeux(QUATRE, { NODE_ENV: 'production' }).c.sortie).not.toContain('DETAIL');
    const haut = lancerLesDeux(QUATRE, { HUMALIS_JOURNAL: 'erreur' });
    expect(haut.c).toEqual(haut.js);
    const regle = lancerLesDeux(QUATRE.replace('programme :\n', 'programme :\n    journal a partir de avertissement\n'));
    expect(regle.c).toEqual(regle.js);
    expect(regle.c.sortie).toBe('');
  });

  it('« journal en json » et un secret masqué : le même JSON que Node', () => {
    const source = programme('programme :', '>journal en json', '>variable stock = 3', '>variable mot_de_passe = "abc123"', '>journal avertissement "Stock bas" avec stock et mot_de_passe');
    const r = lancerLesDeux(source);
    expect(r.c.erreur).not.toContain('abc123');
    expect(JSON.parse(r.c.erreur.trim())).toEqual(JSON.parse(r.js.erreur.trim()));
  });
});

describe.skipIf(!ccPresent)('« journal » sur une carte simulée', { timeout: 60_000 }, () => {
  it('écrit au niveau voulu, information par défaut, avertissement sur la sortie d’erreur', () => {
    const source = programme(
      'branchements :',
      '>led sur la broche 2 en sortie',
      '',
      'micrologiciel pour "esp32-s3" :',
      '>variable essais = 2',
      '>journal detail "Réglages lus"',
      '>journal "Démarrage" avec essais',
      '>journal avertissement "Capteur absent"',
    );
    const r = compiler(source);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)).toEqual([]);
    expect(verifierPourCarte(r.application!, 'm.humalis')).toEqual([]);
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-journal-carte-'));
    try {
      for (const [chemin, contenu] of genererMicrologiciel(r.application!, { nom: 'm', source: 'm.humalis', simulee: true })) writeFileSync(join(dossier, chemin), contenu);
      const cc = spawnSync(compilateurC, ['-O1', '-std=c11', '-pthread', '-Wall', '-Wextra', '-DH_CARTE', '-DH_CARTE_SIMULEE', '-o', 'micrologiciel', 'programme.c', 'humalis.c', 'carte-simulee.c', '-lm'], { cwd: dossier, encoding: 'utf8' });
      expect(cc.stderr).not.toMatch(/warning|error/);
      expect(cc.status).toBe(0);
      writeFileSync(join(dossier, 'scenario.txt'), 'fin a 100 ms');
      const fini = spawnSync(join(dossier, 'micrologiciel'), ['scenario.txt'], { cwd: dossier, encoding: 'utf8', timeout: 30_000 });
      expect(fini.stdout).not.toContain('Réglages lus');
      expect(fini.stdout).toMatch(/\] INFORMATION Démarrage ; essais = 2 \[[^\]]*\]/);
      expect(fini.stderr).toMatch(/\] AVERTISSEMENT Capteur absent/);
      // Sur l'ESP32 : le journal d'ESP-IDF, étiquette Humalis.
      const esp = [...genererMicrologiciel(r.application!, { nom: 'm', source: 'm.humalis', simulee: false }).values()].join('\n');
      expect(esp).toContain('ESP_LOGW("Humalis", "%.*s", (int)octets, texte);');
      expect(esp).toContain('#include "esp_log.h"');
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });
});
