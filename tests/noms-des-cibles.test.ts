import { afterAll, beforeAll, describe, it, expect } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { lireLaCible, nomMontre, NOMS_DES_CIBLES, ANCIENS_NOMS } from '../src/outils/cibles.js';

/**
 * Les noms des cibles : onze noms montrés (web, apple, android, windows, linux, serveur, programme, carte, ros2,
 * gazebo, godot), une traduction unique à l'entrée (lireLaCible), et les anciens noms (statique,
 * desktop, c) acceptés pour toujours, sans avertissement : ils produisent exactement le même projet.
 */

const lire = (...arguments_: string[]) => lireLaCible(['essai.humalis', ...arguments_, '--sortie', 'dossier']);

describe('lireLaCible : les nouveaux noms', () => {
  it('« --cible web --statique » donne le site statique', () => {
    expect(lire('--cible', 'web', '--statique')).toEqual({ cible: 'statique' });
  });
  it('« --cible linux » donne Electron (desktop)', () => {
    expect(lire('--cible', 'linux')).toEqual({ cible: 'desktop' });
  });
  it('« --cible programme --natif » donne le programme C', () => {
    expect(lire('--cible', 'programme', '--natif')).toEqual({ cible: 'c' });
    expect(lire('--cible', 'programme', '--natif', '--sans-construire')).toEqual({ cible: 'c' });
  });
  it('« --cible programme --wasm » donne le programme C (--wasm implique le natif), avec ou sans --natif', () => {
    expect(lire('--cible', 'programme', '--wasm')).toEqual({ cible: 'c' });
    expect(lire('--cible', 'programme', '--natif', '--wasm')).toEqual({ cible: 'c' });
    expect(lire('--cible', 'programme', '--wasm', '--sans-construire')).toEqual({ cible: 'c' });
  });
  it('« --cible programme » seul reste le programme Node', () => {
    expect(lire('--cible', 'programme')).toEqual({ cible: 'programme' });
  });
  it('les autres cibles gardent leur nom', () => {
    for (const nom of ['web', 'apple', 'android', 'windows', 'serveur', 'carte', 'ros2', 'godot', 'unreal'] as const) expect(lire('--cible', nom)).toEqual({ cible: nom });
    expect(lire('--cible', 'carte', '--sans-construire')).toEqual({ cible: 'carte' });
    expect(lire('--cible', 'ros2', '--sans-construire')).toEqual({ cible: 'ros2' });
  });
  it('l\'ordre des options ne compte pas', () => {
    expect(lireLaCible(['--statique', 'essai.humalis', '--sortie', 'd', '--cible', 'web'])).toEqual({ cible: 'statique' });
    expect(lireLaCible(['essai.humalis', '--natif', '--sortie', 'd', '--cible', 'programme'])).toEqual({ cible: 'c' });
  });
});

describe('lireLaCible : les anciens noms, acceptés pour toujours', () => {
  it('statique, desktop et c donnent la même cible qu\'avant, sans avertissement', () => {
    expect(lire('--cible', 'statique')).toEqual({ cible: 'statique' });
    expect(lire('--cible', 'desktop')).toEqual({ cible: 'desktop' });
    expect(lire('--cible', 'c')).toEqual({ cible: 'c' });
    expect(lire('--cible', 'c', '--wasm')).toEqual({ cible: 'c' });
    expect(lire('--cible', 'c', '--sans-construire')).toEqual({ cible: 'c' });
  });
  it('une option redondante avec l\'ancien nom est acceptée', () => {
    expect(lire('--cible', 'statique', '--statique')).toEqual({ cible: 'statique' });
    expect(lire('--cible', 'c', '--natif')).toEqual({ cible: 'c' });
    expect(lire('--cible', 'c', '--natif', '--wasm')).toEqual({ cible: 'c' });
  });
  it('chaque ancien nom dit son nouveau nom', () => {
    expect(ANCIENS_NOMS).toEqual({ statique: 'web --statique', desktop: 'linux', c: 'programme --natif' });
  });
});

describe('lireLaCible : les erreurs', () => {
  const erreur = (...arguments_: string[]) => {
    const r = lire(...arguments_);
    expect('erreur' in r).toBe(true);
    return 'erreur' in r ? r.erreur : '';
  };
  it('--sans-construire sans --natif ni --wasm avec un programme', () => {
    expect(erreur('--cible', 'programme', '--sans-construire')).toBe('L\'option --sans-construire ne va qu\'avec un programme natif : ajoutez --natif (--cible programme --natif --sans-construire).');
  });
  it('--statique avec une autre cible que web', () => {
    for (const autre of ['linux', 'apple', 'programme', 'desktop', 'c']) expect(erreur('--cible', autre, '--statique')).toBe('L\'option --statique ne va qu\'avec --cible web.');
  });
  it('--natif avec une autre cible que programme', () => {
    for (const autre of ['web', 'linux', 'carte', 'statique', 'godot']) expect(erreur('--cible', autre, '--natif')).toBe('L\'option --natif ne va qu\'avec --cible programme.');
  });
  it('--wasm avec une autre cible que programme', () => {
    for (const autre of ['web', 'linux', 'carte', 'serveur']) expect(erreur('--cible', autre, '--wasm')).toBe('L\'option --wasm ne va qu\'avec --cible programme.');
  });
  it('une cible absente ou inconnue : le message liste les nouveaux noms, jamais les anciens', () => {
    const absente = erreur();
    const inconnue = erreur('--cible', 'bureau');
    expect(inconnue).toContain('La cible « bureau » n\'existe pas.');
    for (const texte of [absente, inconnue]) {
      for (const nom of NOMS_DES_CIBLES) expect(texte).toContain(nom);
      expect(texte).not.toMatch(/(?<!--)\bstatique\b|\bdesktop\b|--cible c\b|, c,/);
    }
    expect(absente).toContain('Précisez la cible avec --cible');
    expect(absente).toContain('--cible web --statique');
    expect(absente).toContain('--cible programme --natif');
  });
  it('l\'ancienne cible « mobile » (Expo) reste retirée, avec les deux cibles qui la remplacent', () => {
    expect(erreur('--cible', 'mobile')).toBe('La cible « mobile » (Expo) a été retirée : compilez avec --cible apple pour iPhone, iPad et Mac, et --cible android pour Android.');
  });
});

describe('les noms montrés', () => {
  it('la liste des noms : un nom par plateforme, aucun ancien nom', () => {
    expect(NOMS_DES_CIBLES).toEqual(['web', 'apple', 'android', 'windows', 'linux', 'serveur', 'programme', 'carte', 'ros2', 'gazebo', 'godot', 'unreal']);
    for (const ancien of Object.keys(ANCIENS_NOMS)) expect(NOMS_DES_CIBLES).not.toContain(ancien);
  });
  it('nomMontre traduit le nom interne en nom de la commande', () => {
    expect(nomMontre('statique')).toBe('web --statique');
    expect(nomMontre('desktop')).toBe('linux');
    expect(nomMontre('c')).toBe('programme --natif');
    expect(nomMontre('c', { wasm: true })).toBe('programme --wasm');
    expect(nomMontre('apple')).toBe('apple');
    expect(nomMontre('web')).toBe('web');
  });
});

describe('le compilateur et la documentation ne conseillent que les nouveaux noms', () => {
  const ancienConseil = /--cible (c|desktop|statique)\b/;
  const fichiers = (dossier: string, extension: RegExp): string[] =>
    readdirSync(dossier, { withFileTypes: true }).flatMap((e) => {
      const chemin = join(dossier, e.name);
      if (e.isDirectory()) return e.name.startsWith('.') || e.name === 'node_modules' ? [] : fichiers(chemin, extension);
      return extension.test(e.name) ? [chemin] : [];
    });

  it('aucun message ni commentaire du compilateur ne conseille un ancien nom (hors de la table des anciens noms)', () => {
    const fautifs = fichiers('src', /\.ts$/).filter((f) => f !== join('src', 'outils', 'cibles.ts')).flatMap((f) =>
      readFileSync(f, 'utf8').split('\n').map((ligne, i) => [f, i + 1, ligne] as const).filter(([, , ligne]) => ancienConseil.test(ligne) || /web ou le desktop/.test(ligne)),
    );
    expect(fautifs.map(([f, n, l]) => `${f}:${n} ${l.trim().slice(0, 120)}`)).toEqual([]);
  });

  it('l\'aide montre les nouveaux noms et plus les anciens', () => {
    const cli = readFileSync('src/cli.ts', 'utf8');
    const aide = cli.slice(cli.indexOf('const AIDE = `'), cli.indexOf('`;', cli.indexOf('const AIDE = `')));
    expect(aide).toContain('--cible web --statique --sortie <dossier>');
    expect(aide).toContain('--cible linux --sortie <dossier>');
    expect(aide).toContain('--cible programme --natif --sortie <dossier> [--sans-construire]');
    expect(aide).toContain('--cible programme --wasm --sortie <dossier>');
    expect(aide).not.toMatch(ancienConseil);
    expect(aide).not.toMatch(/\bstatique \(HTML|desktop \(Electron/);
  });

  it('guides, antisèche, exemples, README, extension, pages du site et bancs ne montrent que les nouveaux noms', () => {
    const documents = [
      'README.md', 'README.en.md', 'CONTRIBUER.md', 'llms.txt',
      'docs/guide.md', 'docs/guide.en.md', 'docs/exemples.md', 'docs/antiseche.md',
      'editeur/vscode/README.md', 'bancs/RAPPORT.md', 'bancs/humalis/LISEZMOI.md', 'bancs/outils/mesurer.py',
      'catalogue/erreurs-commande.ts', 'scripts/verifier-natifs.mjs', 'scripts/essai-desktop.mjs',
      ...fichiers('site-public/pages', /\.humalis$/), ...fichiers('bancs/humalis', /\.humalis$/),
    ];
    const fautifs = documents.flatMap((f) =>
      readFileSync(f, 'utf8').split('\n').map((ligne, i) => [f, i + 1, ligne] as const).filter(([, , ligne]) => ancienConseil.test(ligne)),
    );
    expect(fautifs.map(([f, n, l]) => `${f}:${n} ${l.trim().slice(0, 120)}`)).toEqual([]);
  });
});

// De bout en bout : la commande construite dans un dossier à elle (un autre essai reconstruit « dist » pendant la suite).
const construction = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'humalis-noms-cibles-'));
const COMMANDE = join(construction, 'cli.js');

function lancer(dossier: string, ...arguments_: string[]): { code: number; texte: string } {
  const r = spawnSync('node', [COMMANDE, ...arguments_], { cwd: dossier, encoding: 'utf8' });
  return { code: r.status ?? -1, texte: `${r.stderr}${r.stdout}` };
}

/** Le contenu d'un dossier : chaque fichier, par son chemin relatif, octet pour octet. */
function contenu(dossier: string): Map<string, Buffer> {
  const resultat = new Map<string, Buffer>();
  const parcourir = (d: string) => {
    for (const nom of readdirSync(d).sort()) {
      const chemin = join(d, nom);
      if (statSync(chemin).isDirectory()) parcourir(chemin);
      else resultat.set(relative(dossier, chemin), readFileSync(chemin));
    }
  };
  parcourir(dossier);
  return resultat;
}

/** L'ancien nom, puis le nouveau, dans le même dossier de sortie : les deux projets sont identiques, octet pour octet. */
function memesProjets(dossier: string, ancien: string[], nouveau: string[]): number {
  const sortie = join(dossier, 'sortie');
  const premier = lancer(dossier, 'compile', 'essai.humalis', ...ancien, '--sortie', 'sortie');
  expect(premier.texte).not.toMatch(/Avertissement|ancien nom|remplac/i);
  expect(premier.code).toBe(0);
  const gardee = join(dossier, `ancien-${ancien.join('')}`);
  renameSync(sortie, gardee);
  const second = lancer(dossier, 'compile', 'essai.humalis', ...nouveau, '--sortie', 'sortie');
  expect(second.code).toBe(0);
  expect(second.texte).toBe(premier.texte);
  const a = contenu(gardee);
  const b = contenu(sortie);
  expect([...b.keys()]).toEqual([...a.keys()]);
  for (const [chemin, octets] of a) expect(b.get(chemin)!.equals(octets), chemin).toBe(true);
  rmSync(sortie, { recursive: true, force: true });
  rmSync(gardee, { recursive: true, force: true });
  return a.size;
}

const PAGE = 'page "accueil" :\n    titre "Bonjour"\n    texte "Une page pour essayer les noms des cibles."\n';
const PROGRAMME = 'programme :\n    variable total = 0\n    pour chaque n dans [1, 2, 3, 4] :\n        changer total par total + n * n\n    afficher "Somme des carrés : {total}"\n';

describe('de bout en bout : les anciens noms donnent exactement le même projet', () => {
  beforeAll(() => {
    execFileSync('npx', ['tsc', '--outDir', construction], { stdio: 'pipe' });
    writeFileSync(join(construction, 'package.json'), '{"type":"module"}');
  }, 180_000);
  afterAll(() => rmSync(construction, { recursive: true, force: true }));

  const dossierAvec = (source: string) => {
    const dossier = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'humalis-noms-'));
    writeFileSync(join(dossier, 'essai.humalis'), source);
    return dossier;
  };

  it('--cible statique et --cible web --statique', () => {
    const dossier = dossierAvec(PAGE);
    try {
      expect(memesProjets(dossier, ['--cible', 'statique'], ['--cible', 'web', '--statique'])).toBeGreaterThan(2);
    } finally { rmSync(dossier, { recursive: true, force: true }); }
  }, 60_000);

  it('--cible desktop et --cible linux', () => {
    const dossier = dossierAvec(PAGE);
    try {
      expect(memesProjets(dossier, ['--cible', 'desktop'], ['--cible', 'linux'])).toBeGreaterThan(2);
    } finally { rmSync(dossier, { recursive: true, force: true }); }
  }, 60_000);

  it('--cible c et --cible programme --natif (sans construire)', () => {
    const dossier = dossierAvec(PROGRAMME);
    try {
      expect(memesProjets(dossier, ['--cible', 'c', '--sans-construire'], ['--cible', 'programme', '--natif', '--sans-construire'])).toBeGreaterThan(2);
    } finally { rmSync(dossier, { recursive: true, force: true }); }
  }, 60_000);

  it('--cible c --wasm et --cible programme --wasm (sans construire)', () => {
    const dossier = dossierAvec(PROGRAMME);
    try {
      expect(memesProjets(dossier, ['--cible', 'c', '--wasm', '--sans-construire'], ['--cible', 'programme', '--wasm', '--sans-construire'])).toBeGreaterThan(2);
      expect(memesProjets(dossier, ['--cible', 'c', '--wasm', '--sans-construire'], ['--cible', 'programme', '--natif', '--wasm', '--sans-construire'])).toBeGreaterThan(2);
    } finally { rmSync(dossier, { recursive: true, force: true }); }
  }, 60_000);

  it('--cible godot : un des onze noms, le projet Godot est écrit', () => {
    const dossier = dossierAvec('page "jeu" :\n    titre "Le plateau"\n    scene "plateau" de 640 par 360 avec description "Un rectangle" :\n        rectangle a 0, 0 de 10 par 10 avec couleur "#000000"\n');
    try {
      const r = lancer(dossier, 'compile', 'essai.humalis', '--cible', 'godot', '--sortie', 'sortie', '--sans-importer');
      expect(r.code, r.texte).toBe(0);
      expect(r.texte).toContain('Projet Godot écrit dans « sortie »');
      for (const fichier of ['project.godot', 'principale.tscn', 'jeu.gd']) expect(existsSync(join(dossier, 'sortie', fichier)), fichier).toBe(true);
      // Une option d'une autre cible est refusée, et une cible inconnue cite godot parmi les noms.
      expect(lancer(dossier, 'compile', 'essai.humalis', '--cible', 'godot', '--statique', '--sortie', 'autre').code).toBe(2);
      expect(lancer(dossier, 'compile', 'essai.humalis', '--cible', 'jeu', '--sortie', 'autre').texte).toContain('ros2, gazebo, godot, unreal');
    } finally { rmSync(dossier, { recursive: true, force: true }); }
  }, 60_000);

  it('les erreurs d\'options : code 2, rien n\'est écrit', () => {
    const dossier = dossierAvec(PROGRAMME);
    try {
      const sansNatif = lancer(dossier, 'compile', 'essai.humalis', '--cible', 'programme', '--sans-construire', '--sortie', 'sortie');
      expect(sansNatif.code).toBe(2);
      expect(sansNatif.texte).toContain('L\'option --sans-construire ne va qu\'avec un programme natif : ajoutez --natif');
      const statiqueAilleurs = lancer(dossier, 'compile', 'essai.humalis', '--cible', 'linux', '--statique', '--sortie', 'sortie');
      expect(statiqueAilleurs.code).toBe(2);
      expect(statiqueAilleurs.texte).toContain('L\'option --statique ne va qu\'avec --cible web.');
      const inconnue = lancer(dossier, 'compile', 'essai.humalis', '--cible', 'bureau', '--sortie', 'sortie');
      expect(inconnue.code).toBe(2);
      expect(inconnue.texte).toContain('linux');
      expect(inconnue.texte).not.toContain('desktop');
      expect(existsSync(join(dossier, 'sortie'))).toBe(false);
    } finally { rmSync(dossier, { recursive: true, force: true }); }
  }, 60_000);

  it('verifier --cible linux et --cible web --statique : le nom montré est le nouveau', () => {
    const dossier = dossierAvec('page "a" :\n    titre "A"\n    bouton "Retour"\n    quand l\'utilisateur clique sur "Retour" :\n        revenir\n');
    try {
      expect(lancer(dossier, 'verifier', 'essai.humalis', '--cible', 'linux').code).toBe(0);
      const nouveau = lancer(dossier, 'verifier', 'essai.humalis', '--cible', 'web', '--statique');
      const ancien = lancer(dossier, 'verifier', 'essai.humalis', '--cible', 'statique');
      expect(nouveau.code).toBe(1);
      expect(nouveau.texte).toBe(ancien.texte);
      expect(nouveau.texte).toContain('Le programme ne peut pas être produit pour la cible web --statique.');
      expect(nouveau.texte).not.toMatch(/cible statique\b/);
    } finally { rmSync(dossier, { recursive: true, force: true }); }
  }, 60_000);

  it('un fichier qui appelle du C : le conseil donne --cible programme --natif', () => {
    const dossier = dossierAvec('utiliser bibliotheque "m" :\n    fonction racine_cubique avec x (nombre) rend nombre depuis "cbrt"\n\nprogramme :\n    afficher racine_cubique(27)\n');
    try {
      const r = lancer(dossier, 'compile', 'essai.humalis', '--cible', 'programme', '--sortie', 'sortie');
      expect(r.code).toBe(1);
      expect(r.texte).toContain('--cible programme --natif');
      expect(r.texte).not.toMatch(/--cible c\b/);
    } finally { rmSync(dossier, { recursive: true, force: true }); }
  }, 60_000);

  const ccPresent = spawnSync(process.env.CC || 'cc', ['--version']).status === 0;
  it.skipIf(!ccPresent)('un vrai programme produit par --cible programme --natif tourne', () => {
    const dossier = dossierAvec(PROGRAMME);
    try {
      const r = lancer(dossier, 'compile', 'essai.humalis', '--cible', 'programme', '--natif', '--sortie', 'sortie');
      expect(r.code, r.texte).toBe(0);
      const executable = join(dossier, 'sortie', process.platform === 'win32' ? 'programme.exe' : 'programme');
      expect(existsSync(executable)).toBe(true);
      expect(execFileSync(executable, { encoding: 'utf8' })).toBe('Somme des carrés : 30\n');
    } finally { rmSync(dossier, { recursive: true, force: true }); }
  }, 120_000);

  const wasiSdk = existsSync(join(process.env.WASI_SDK_PATH || '/opt/wasi-sdk', 'bin', 'clang'));
  it.skipIf(!wasiSdk)('un programme produit par --cible programme --wasm tourne sous Node (wasi-sdk présent)', () => {
    const dossier = dossierAvec(PROGRAMME);
    try {
      const r = lancer(dossier, 'compile', 'essai.humalis', '--cible', 'programme', '--wasm', '--sortie', 'sortie');
      expect(r.code, r.texte).toBe(0);
      expect(execFileSync('node', [join(dossier, 'sortie', 'lancer.mjs')], { encoding: 'utf8' })).toBe('Somme des carrés : 30\n');
    } finally { rmSync(dossier, { recursive: true, force: true }); }
  }, 120_000);
});
