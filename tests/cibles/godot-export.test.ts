import { afterAll, describe, it, expect } from 'vitest';
import { spawn, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import { decoderPngRgba } from '../../src/image/png.js';
import { compiler } from '../../src/compilateur.js';
import { genererProjetGodot } from '../../src/cibles/godot/projet.js';
import { nomDeFichierExporte, presetsExport } from '../../src/cibles/godot/exporter.js';
import { playwright } from '../aide-godot-rendu.js';

// La cible Godot, étape G9 : les préréglages d'exportation (bureau, web, Android, iOS), publier.sh et publier.ps1,
// l'import des fichiers du jeu par « humalis compile » quand Godot est là ; puis, pour de vrai, le casse-briques
// exporté pour macOS et pour le web, lancé hors de l'éditeur.
//
// HUMALIS_GODOT : l'exécutable de Godot (l'import automatique). HUMALIS_GODOT_EXPORT=1 : les exportations (il faut
// les modèles d'exportation de Godot ; une grosse charge : jamais en même temps qu'une autre). HUMALIS_GODOT_FENETRE=1
// lance le jeu Mac dans une vraie fenêtre ; HUMALIS_CAPTURES=<dossier> garde ses images ; HUMALIS_PLAYWRIGHT (le
// module) et PLAYWRIGHT_BROWSERS_PATH ouvrent l'export web dans Chromium.

const godot = process.env.HUMALIS_GODOT;
const avecGodot = Boolean(godot && existsSync(godot));
const avecExport = avecGodot && process.env.HUMALIS_GODOT_EXPORT === '1';
const fenetre = process.env.HUMALIS_GODOT_FENETRE === '1';
const dossierCaptures = process.env.HUMALIS_CAPTURES;
const cli = new URL('../../dist/cli.js', import.meta.url).pathname;
const exemples = new URL('../../exemples/jeux/', import.meta.url).pathname;
const bundletool = process.env.HUMALIS_BUNDLETOOL;

/** Un logo d'essai, PNG RGBA de 1024 points écrit à la main : un rond orange sur fond transparent. */
const LOGO = (() => {
  const n = 1024;
  const lignes = Buffer.alloc(n * (1 + n * 4));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (Math.hypot(x + 0.5 - n / 2, y + 0.5 - n / 2) < n * 0.42) lignes.set([244, 132, 36, 255], y * (1 + n * 4) + 1 + x * 4);
  const morceau = (type: string, contenu: Buffer) => {
    const b = Buffer.alloc(12 + contenu.length);
    b.writeUInt32BE(contenu.length, 0);
    b.write(type, 4, 'latin1');
    contenu.copy(b, 8);
    b.writeUInt32BE(crc32(b.subarray(4, 8 + contenu.length)) >>> 0, 8 + contenu.length);
    return b;
  };
  const entete = Buffer.alloc(13);
  entete.writeUInt32BE(n, 0);
  entete.writeUInt32BE(n, 4);
  entete[8] = 8;
  entete[9] = 6;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), morceau('IHDR', entete), morceau('IDAT', deflateSync(lignes)), morceau('IEND', Buffer.alloc(0))]);
})();

function compile(texte: string) {
  const r = compiler(texte);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)).toEqual([]);
  return r.application!;
}

/** Les préréglages lus : nom → { plateforme, chemin, options }. */
function lirePresets(texte: string): Map<string, { plateforme: string; chemin: string; options: Map<string, string> }> {
  const presets = new Map<string, { plateforme: string; chemin: string; options: Map<string, string> }>();
  let section = '';
  const valeurs = new Map<string, Map<string, string>>();
  for (const ligne of texte.split('\n')) {
    if (ligne.startsWith(';') || ligne.trim() === '') continue;
    const s = /^\[(.+)\]$/.exec(ligne);
    if (s) {
      section = s[1]!;
      valeurs.set(section, new Map());
      continue;
    }
    const egal = ligne.indexOf('=');
    valeurs.get(section)!.set(ligne.slice(0, egal), ligne.slice(egal + 1));
  }
  for (const [nom, v] of valeurs) {
    if (!/^preset\.\d+$/.test(nom)) continue;
    presets.set(JSON.parse(v.get('name')!), { plateforme: JSON.parse(v.get('platform')!), chemin: JSON.parse(v.get('export_path')!), options: valeurs.get(`${nom}.options`)! });
  }
  return presets;
}

describe('cible Godot (G9) — les préréglages d’exportation et publier.sh', () => {
  const casse = readFileSync(join(exemples, 'casse-briques.humalis'), 'utf8');
  const { fichiers } = genererProjetGodot(compile(casse), { nom: 'casse-briques', source: 'casse-briques.humalis' });

  it('un préréglage par plateforme : macOS, Windows, Linux, web, Android, iOS ; les fichiers que le jeu lit sont inclus', () => {
    const presets = lirePresets(fichiers.get('export_presets.cfg')!);
    expect([...presets].map(([nom, p]) => [nom, p.plateforme, p.chemin])).toEqual([
      ['macOS', 'macOS', 'exports/macos/casse-briques.zip'],
      ['Windows', 'Windows Desktop', 'exports/windows/casse-briques.exe'],
      ['Linux', 'Linux', 'exports/linux/casse-briques.x86_64'],
      ['Web', 'Web', 'exports/web/index.html'],
      ['Android', 'Android', 'exports/android/casse-briques.apk'],
      ['iOS', 'iOS', 'exports/ios/casse-briques.ipa'],
      ['Play Store', 'Android', 'exports/play/casse-briques.aab'],
    ]);
    // L'APK reste l'export Android par défaut, sans Gradle ; l'AAB du Play Store passe par la construction Gradle.
    expect(presets.get('Android')!.options.get('gradle_build/use_gradle_build')).toBe('false');
    expect(presets.get('Android')!.options.get('gradle_build/export_format')).toBeUndefined();
    expect(presets.get('Play Store')!.options.get('gradle_build/use_gradle_build')).toBe('true');
    expect(presets.get('Play Store')!.options.get('gradle_build/export_format')).toBe('1');
    for (const option of ['package/unique_name', 'package/name', 'architectures/arm64-v8a', 'architectures/x86_64', 'package/signed', 'permissions/internet']) {
      expect(presets.get('Play Store')!.options.get(option), option).toBe(presets.get('Android')!.options.get(option));
    }
    // Aucune clé dans le projet : la signature vient de l'environnement, pour l'APK comme pour l'AAB.
    for (const preset of ['Android', 'Play Store']) for (const k of ['keystore/release', 'keystore/release_user', 'keystore/release_password']) expect(presets.get(preset)!.options.get(k)).toBe('""');
    // Le modèle de construction Android (android/build) n'est ni exporté ni suivi par Git.
    expect(fichiers.get('export_presets.cfg')).toContain('exclude_filter="exports/*, android/*, publier.sh, publier.ps1, LISEZMOI.md, ');
    expect(fichiers.get('.gitignore')).toContain('android/');
    // Godot 4.6 pose lui-même l'icône et les informations du .exe (sans rcedit).
    expect(presets.get('Windows')!.options.get('application/modify_resources')).toBe('true');
    expect(presets.get('macOS')!.options.get('binary_format/architecture')).toBe('"universal"');
    expect(presets.get('macOS')!.options.get('application/bundle_identifier')).toBe('"local.humalis.casse-briques"');
    expect(presets.get('Android')!.options.get('package/unique_name')).toBe('"local.humalis.casse_briques"');
    expect(presets.get('Android')!.options.get('package/name')).toBe('"Casse-briques"');
    expect(presets.get('Android')!.options.get('permissions/internet')).toBe('false');
    // Le web sans fils d'exécution : servi par n'importe quel hébergeur.
    expect(presets.get('Web')!.options.get('variant/thread_support')).toBe('false');
    expect(presets.get('Windows')!.options.get('binary_format/embed_pck')).toBe('true');
    // L'équipe Apple manque : le préréglage iOS le dit.
    expect(presets.get('iOS')!.options.get('application/app_store_team_id')).toBe('""');
    expect(fichiers.get('export_presets.cfg')).toContain('recompilez avec --equipe ABCDE12345');
    expect(fichiers.get('export_presets.cfg')).toContain('include_filter="*.hterr, *.hnav, modeles/placements.json"');
    // Les textures des téléphones (ETC2, ASTC), que l'exportation Android et iOS demande.
    expect(fichiers.get('project.godot')).toContain('textures/vram_compression/import_etc2_astc=true');
    expect(fichiers.get('.gitignore')).toContain('exports/');
    // L'icône du jeu, de la couleur du fond de la scène : Godot en tire celles de chaque plateforme.
    expect(fichiers.get('project.godot')).toContain('config/icon="res://icon.svg"');
    expect(fichiers.get('icon.svg')).toContain('fill="#101820"');
  });

  it('--identifiant et --equipe ; le multijoueur demande Internet sur Android', () => {
    const salon = readFileSync(join(exemples, 'salon/salon.humalis'), 'utf8');
    const { fichiers: f } = genererProjetGodot(compile(salon), { nom: 'Salon d’été', source: 'salon.humalis', identifiant: 'org.exemple.salon_ete', equipe: 'ABCDE12345' });
    const presets = lirePresets(f.get('export_presets.cfg')!);
    expect(presets.get('macOS')!.chemin).toBe('exports/macos/salon-d-ete.zip');
    expect(presets.get('macOS')!.options.get('application/bundle_identifier')).toBe('"org.exemple.salon-ete"');
    expect(presets.get('iOS')!.options.get('application/bundle_identifier')).toBe('"org.exemple.salon-ete"');
    expect(presets.get('iOS')!.options.get('application/app_store_team_id')).toBe('"ABCDE12345"');
    expect(presets.get('Android')!.options.get('package/unique_name')).toBe('"org.exemple.salon_ete"');
    expect(presets.get('Android')!.options.get('permissions/internet')).toBe('true');
    expect(f.get('export_presets.cfg')).not.toContain('recompilez avec --equipe');
    expect(nomDeFichierExporte('Été 2026 !')).toBe('ete-2026');
    expect(presetsExport({ nom: '', titre: 'x' })).toContain('exports/linux/jeu.x86_64');
  });

  it('publier.sh est un script valide ; sans plateforme, il dit comment s’en servir', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-godot-publier-'));
    try {
      for (const nom of ['publier.sh', 'export_presets.cfg']) writeFileSync(join(dossier, nom), fichiers.get(nom)!);
      expect(spawnSync('sh', ['-n', join(dossier, 'publier.sh')], { encoding: 'utf8' }).status).toBe(0);
      const sans = spawnSync('sh', [join(dossier, 'publier.sh')], { encoding: 'utf8', env: { ...process.env, GODOT: 'true' } });
      expect(sans.status).toBe(2);
      expect(sans.stderr).toContain('Utilisation : sh publier.sh macos | windows | linux | web | android | play | ios | tout');
      // Sans Godot nulle part, il le dit.
      const introuvable = spawnSync('sh', [join(dossier, 'publier.sh'), 'web'], { encoding: 'utf8', env: { PATH: '/usr/bin:/bin' } });
      if (!existsSync('/Applications/Godot.app/Contents/MacOS/Godot')) {
        expect(introuvable.status).toBe(2);
        expect(introuvable.stderr).toContain('Godot est introuvable');
      }
      // L'iOS sans équipe : refusé avant d'appeler Godot, avec la marche à suivre.
      const ios = spawnSync('sh', [join(dossier, 'publier.sh'), 'ios'], { encoding: 'utf8', env: { ...process.env, GODOT: 'true' } });
      expect(ios.status).toBe(2);
      expect(ios.stderr).toContain('recompilez avec --equipe ABCDE12345');
      // La version et le numéro passent à Godot, puis tout est remis.
      const faux = join(dossier, 'faux-godot.sh');
      writeFileSync(faux, '#!/bin/sh\n[ "$5" = "Android" ] || exit 0\ncat override.cfg > vu-version.txt\ngrep "^version/code=" export_presets.cfg > vu-numero.txt\nmkdir -p "$(dirname "$6")" && touch "$6"\n', { mode: 0o755 });
      const avecVersion = spawnSync('sh', [join(dossier, 'publier.sh'), 'android'], { encoding: 'utf8', env: { ...process.env, GODOT: faux, HUMALIS_VERSION: '1.2.0', HUMALIS_NUMERO: '12' } });
      expect(avecVersion.status, avecVersion.stderr).toBe(0);
      expect(readFileSync(join(dossier, 'vu-version.txt'), 'utf8')).toContain('config/version="1.2.0"');
      // Le numéro passe aux deux préréglages Android : l'APK et l'AAB du Play Store.
      expect(readFileSync(join(dossier, 'vu-numero.txt'), 'utf8')).toBe('version/code=12\nversion/code=12\n');
      expect(existsSync(join(dossier, 'override.cfg'))).toBe(false);
      expect(readFileSync(join(dossier, 'export_presets.cfg'), 'utf8')).toBe(fichiers.get('export_presets.cfg'));
      expect(avecVersion.stderr).toContain('l\'APK de débogage est produit');
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });

  it('publier.sh play : l’AAB du Play Store, seulement quand on le demande ; signé par les clés de l’environnement, sinon refusé', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-godot-play-'));
    try {
      for (const nom of ['publier.sh', 'export_presets.cfg']) writeFileSync(join(dossier, nom), fichiers.get(nom)!);
      // Un faux Godot qui note ses appels ; il « installe » le modèle de construction comme le vrai (android/build).
      const faux = join(dossier, 'faux-godot.sh');
      writeFileSync(faux, '#!/bin/sh\necho "$*" >> appels.txt\nfor a; do dernier="$a"; done\ncase "$*" in *--install-android-build-template*) mkdir -p android/build && touch android/build/build.gradle ;; esac\ncase "$*" in *--export-*) mkdir -p "$(dirname "$dernier")" && touch "$dernier" ;; esac\n', { mode: 0o755 });
      const appels = () => (existsSync(join(dossier, 'appels.txt')) ? readFileSync(join(dossier, 'appels.txt'), 'utf8').trim().split('\n') : []);
      const sansCles = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GODOT_ANDROID_KEYSTORE') && k !== 'HUMALIS_DEBOGAGE'));
      // Sans clé : refusé avant Godot (le Play Store n'accepte qu'un AAB signé), avec la commande qui crée la clé d'envoi.
      const refus = spawnSync('sh', [join(dossier, 'publier.sh'), 'play'], { encoding: 'utf8', env: { ...sansCles, GODOT: faux } });
      expect(refus.status).toBe(2);
      expect(refus.stderr).toContain('Le Play Store n\'accepte qu\'un AAB signé');
      expect(refus.stderr).toContain('keytool -genkeypair');
      expect(appels()).toEqual([]);
      // Avec les clés : le modèle de construction est installé une fois, puis l'AAB est exporté par « Play Store ».
      const cles = { GODOT_ANDROID_KEYSTORE_RELEASE_PATH: join(dossier, 'envoi.keystore'), GODOT_ANDROID_KEYSTORE_RELEASE_USER: 'envoi', GODOT_ANDROID_KEYSTORE_RELEASE_PASSWORD: 'secret' };
      const signe = spawnSync('sh', [join(dossier, 'publier.sh'), 'play'], { encoding: 'utf8', env: { ...sansCles, GODOT: faux, ...cles } });
      expect(signe.status, signe.stderr).toBe(0);
      expect(appels()).toEqual(['--headless --path . --import', '--headless --path . --install-android-build-template --export-release Play Store exports/play/casse-briques.aab']);
      expect(signe.stdout).toContain('Play Store : exports/play/casse-briques.aab');
      // Une seconde fois : le modèle est déjà là.
      rmSync(join(dossier, 'appels.txt'));
      expect(spawnSync('sh', [join(dossier, 'publier.sh'), 'play'], { encoding: 'utf8', env: { ...sansCles, GODOT: faux, ...cles } }).status).toBe(0);
      expect(appels()).toEqual(['--headless --path . --import', '--headless --path . --export-release Play Store exports/play/casse-briques.aab']);
      // HUMALIS_DEBOGAGE=1 sans clé : un AAB de débogage, pour essayer.
      rmSync(join(dossier, 'appels.txt'));
      const debogage = spawnSync('sh', [join(dossier, 'publier.sh'), 'play'], { encoding: 'utf8', env: { ...sansCles, GODOT: faux, HUMALIS_DEBOGAGE: '1' } });
      expect(debogage.status, debogage.stderr).toBe(0);
      expect(appels().at(-1)).toBe('--headless --path . --export-debug Play Store exports/play/casse-briques.aab');
      // « tout » ne fait pas l'AAB : il ne se fait que sur demande.
      rmSync(join(dossier, 'appels.txt'));
      spawnSync('sh', [join(dossier, 'publier.sh'), 'tout'], { encoding: 'utf8', env: { ...sansCles, GODOT: faux, ...cles } });
      expect(appels().some((a) => a.includes('Play Store') || a.includes('install-android-build-template'))).toBe(false);
      // Rien de secret n'est écrit dans le projet.
      expect(readFileSync(join(dossier, 'export_presets.cfg'), 'utf8')).toBe(fichiers.get('export_presets.cfg'));
      expect(readFileSync(join(dossier, 'export_presets.cfg'), 'utf8')).not.toContain('secret');
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });

  it('le LISEZMOI explique l’exportation ; publier.ps1 accompagne publier.sh', () => {
    expect(fichiers.get('LISEZMOI.md')).toContain('## Exporter et publier');
    expect(fichiers.get('LISEZMOI.md')).toContain('sh publier.sh macos     # exports/macos/casse-briques.zip');
    expect(fichiers.get('publier.ps1')).toContain("[ValidateSet('windows', 'linux', 'web', 'android', 'play', 'macos', 'tout')]");
    expect(fichiers.get('publier.ps1')).toContain('--install-android-build-template');
    expect(fichiers.get('publier.ps1')).toContain("'Play Store' 'exports/play/casse-briques.aab'");
    expect(fichiers.get('LISEZMOI.md')).toContain('sh publier.sh play');
  });
});

/** Les exemples Humalis d'un chapitre du guide (du titre donné au chapitre suivant). */
function exemplesDuChapitre(guide: string, titre: string): string[] {
  const texte = readFileSync(new URL(`../../${guide}`, import.meta.url), 'utf8');
  const debut = texte.indexOf(titre);
  const fin = texte.indexOf('\n## ', debut + titre.length);
  return [...texte.slice(debut, fin === -1 ? undefined : fin).matchAll(/```humalis\n([\s\S]*?)```/g)].map((m) => m[1]!);
}

/** Les fichiers montrés dans un chapitre (un bloc de code suivi de son nom : ```gdscript ocean.gd), par leur nom. */
function fichiersDuChapitre(guide: string, titre: string): Map<string, string> {
  const texte = readFileSync(new URL(`../../${guide}`, import.meta.url), 'utf8');
  const debut = texte.indexOf(titre);
  const fin = texte.indexOf('\n## ', debut + titre.length);
  return new Map([...texte.slice(debut, fin === -1 ? undefined : fin).matchAll(/```(?!humalis)\S+ (\S+)\n([\s\S]*?)```/g)].map((m) => [m[1]!, m[2]!] as const));
}

describe('cible Godot (G9) — les exemples du chapitre « Les jeux dans Godot » du guide', () => {
  const chapitres: [string, string][] = [['docs/guide.md', '## 42. Les jeux dans Godot'], ['docs/guide.en.md', '## 42. Games in Godot']];
  for (const [guide, titre] of chapitres) {
    const exemples = exemplesDuChapitre(guide, titre);
    const montres = fichiersDuChapitre(guide, titre);
    it(`${guide} : le chapitre a ses exemples`, () => expect(exemples.length).toBeGreaterThanOrEqual(3));
    exemples.forEach((exemple, i) => {
      it(`${guide}, exemple ${i + 1} : produit pour Godot sans aucun avertissement${avecGodot ? ', et tourne dans Godot' : ''}`, () => {
        // Un composant écrit à la main pour Godot : son fichier est celui que le chapitre montre.
        const application = compile(exemple);
        for (const d of application.dessins3d ?? []) {
          const montre = d.godot === undefined ? undefined : montres.get(d.godot.split('/').pop()!);
          if (montre !== undefined) d.contenus = { godot: montre };
        }
        const { fichiers, diagnostics } = genererProjetGodot(application, { nom: 'exemple', source: 'exemple.humalis' });
        expect(diagnostics).toEqual([]);
        if (!avecGodot) return;
        const dossier = mkdtempSync(join(tmpdir(), 'humalis-godot-guide-'));
        try {
          for (const [chemin, contenu] of fichiers) {
            mkdirSync(join(dossier, chemin, '..'), { recursive: true });
            writeFileSync(join(dossier, chemin), contenu);
          }
          expect(spawnSync(godot!, ['--headless', '--path', dossier, '--import'], { encoding: 'utf8', timeout: 120_000 }).status).toBe(0);
          const joue = spawnSync(godot!, ['--headless', '--path', dossier, '--quit-after', '60'], { encoding: 'utf8', timeout: 120_000 });
          expect(joue.status).toBe(0);
          expect(`${joue.stdout}${joue.stderr}`).not.toMatch(/ERROR|WARNING/);
        } finally {
          rmSync(dossier, { recursive: true, force: true });
        }
      }, 300_000);
    });
  }
});

describe.skipIf(!avecGodot || !existsSync(cli))('cible Godot (G9) — humalis compile importe les fichiers du jeu quand Godot est là', () => {
  it('le casse-briques : son son est importé, le jeu se lance sans l’éditeur', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-godot-import-'));
    try {
      copyFileSync(join(exemples, 'casse-briques.humalis'), join(dossier, 'casse-briques.humalis'));
      copyFileSync(join(exemples, 'rebond.wav'), join(dossier, 'rebond.wav'));
      const fini = spawnSync(process.execPath, [cli, 'compile', 'casse-briques.humalis', '--cible', 'godot', '--sortie', 'sortie'], { cwd: dossier, encoding: 'utf8', env: { ...process.env, HUMALIS_GODOT: godot }, timeout: 300_000 });
      expect(fini.status, fini.stderr).toBe(0);
      expect(fini.stderr).toMatch(/Import des fichiers du jeu par Godot 4\.\d+/);
      expect(fini.stderr).toContain('Fichiers du jeu importés.');
      expect(existsSync(join(dossier, 'sortie/sons/rebond.wav.import'))).toBe(true);
      expect(readdirSync(join(dossier, 'sortie/.godot/imported')).some((f) => f.startsWith('rebond.wav-'))).toBe(true);
      // Le jeu tourne tout de suite, sans « fichier non importé ».
      const joue = spawnSync(godot!, ['--headless', '--path', join(dossier, 'sortie'), '--quit-after', '30'], { encoding: 'utf8', timeout: 120_000 });
      expect(joue.status).toBe(0);
      expect(`${joue.stdout}${joue.stderr}`).not.toMatch(/ERROR|importé|imported/i);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 300_000);
});

/** Un petit serveur de fichiers, pour l'export web (les types que le navigateur demande pour le .wasm). */
function servir(dossier: string): Promise<{ serveur: Server; port: number }> {
  const types: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.wasm': 'application/wasm', '.pck': 'application/octet-stream', '.png': 'image/png', '.svg': 'image/svg+xml' };
  const serveur = createServer((req, res) => {
    const chemin = join(dossier, decodeURIComponent((req.url ?? '/').split('?')[0]!).replace(/^\/$/, '/index.html'));
    if (!chemin.startsWith(dossier) || !existsSync(chemin) || statSync(chemin).isDirectory()) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { 'Content-Type': types[extname(chemin)] ?? 'application/octet-stream' });
    res.end(readFileSync(chemin));
  });
  return new Promise((ok) => serveur.listen(0, '127.0.0.1', () => ok({ serveur, port: (serveur.address() as { port: number }).port })));
}

describe.skipIf(!avecExport || !existsSync(cli))('cible Godot (G9) — le casse-briques exporté, lancé hors de l’éditeur', () => {
  const racine = mkdtempSync(join(tmpdir(), 'humalis-godot-export-'));
  const projet = join(racine, 'sortie');
  const preparer = () => {
    if (existsSync(join(projet, 'project.godot'))) return;
    // Le casse-briques avec un bloc « site » et son logo : l'icône de chaque export en est tirée.
    writeFileSync(join(racine, 'casse-briques.humalis'), `site :\n    nom "Casse-briques"\n    logo "./logo.png"\n\n${readFileSync(join(exemples, 'casse-briques.humalis'), 'utf8')}`);
    writeFileSync(join(racine, 'logo.png'), LOGO);
    copyFileSync(join(exemples, 'rebond.wav'), join(racine, 'rebond.wav'));
    const fini = spawnSync(process.execPath, [cli, 'compile', 'casse-briques.humalis', '--cible', 'godot', '--sortie', 'sortie'], { cwd: racine, encoding: 'utf8', env: { ...process.env, HUMALIS_GODOT: godot }, timeout: 300_000 });
    expect(fini.status, fini.stderr).toBe(0);
  };
  const publier = (plateforme: string, env: Record<string, string> = {}) => {
    const fini = spawnSync('sh', [join(projet, 'publier.sh'), plateforme], { encoding: 'utf8', env: { ...process.env, GODOT: godot, ...env }, timeout: 1_200_000, maxBuffer: 64 * 1024 * 1024 });
    expect(fini.status, `${fini.stdout}\n${fini.stderr}`).toBe(0);
    return fini;
  };
  /** Les icônes d'un APK ou d'un AAB (Godot 4.6 les range en WebP) : celles tirées du logo, premier plan orange au milieu. */
  const iconesAndroid = (archive: string, prefixe: string) => {
    const liste = spawnSync('unzip', ['-Z1', archive], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).stdout.split('\n');
    for (const nom of ['icon_foreground', 'icon_background', 'icon_monochrome', 'icon']) expect(liste.some((f) => f.startsWith(`${prefixe}res/mipmap`) && /\.(webp|png)$/.test(f) && f.split('/').pop()!.replace(/\.(webp|png)$/, '') === nom), nom).toBe(true);
    const chemin = liste.find((f) => f.startsWith(`${prefixe}res/mipmap-xxxhdpi`) && /\/icon_foreground\.(webp|png)$/.test(f))!;
    const extrait = join(racine, `devant-${prefixe ? 'aab' : 'apk'}${extname(chemin)}`);
    writeFileSync(extrait, spawnSync('unzip', ['-p', archive, chemin], { maxBuffer: 64 * 1024 * 1024 }).stdout as unknown as Buffer);
    // sips (macOS) lit le WebP et le réécrit en PNG ; ailleurs, la présence des icônes suffit.
    const png = join(racine, `devant-${prefixe ? 'aab' : 'apk'}.png`);
    if (extname(chemin) === '.png') copyFileSync(extrait, png);
    else if (spawnSync('sips', ['-s', 'format', 'png', extrait, '--out', png], { encoding: 'utf8' }).status !== 0) return;
    const devant = decoderPngRgba(readFileSync(png))!;
    const milieu = ((devant.hauteur >> 1) * devant.largeur + (devant.largeur >> 1)) * 4;
    // Le WebP peut être compressé avec pertes : quelques unités d'écart au plus.
    [244, 132, 36].forEach((c, k) => expect(Math.abs(devant.rgba[milieu + k]! - c)).toBeLessThanOrEqual(8));
    expect(devant.rgba[milieu + 3]).toBe(255);
    expect(devant.rgba[3]).toBe(0);
    garder(png, `export-android-icone-${prefixe ? 'aab' : 'apk'}.png`);
  };
  const garder = (fichier: string, nom: string) => {
    if (!dossierCaptures) return;
    mkdirSync(dossierCaptures, { recursive: true });
    copyFileSync(fichier, join(dossierCaptures, nom));
  };

  it('macOS : l’application universelle s’exporte, se lance seule et joue (sans écran, puis dans une vraie fenêtre)', () => {
    preparer();
    publier('macos');
    const zip = join(projet, 'exports/macos/casse-briques.zip');
    expect(existsSync(zip)).toBe(true);
    const deplie = join(racine, 'mac');
    expect(spawnSync('ditto', ['-x', '-k', zip, deplie]).status).toBe(0);
    const application = join(deplie, 'Casse-briques.app');
    const executable = join(application, 'Contents/MacOS', readdirSync(join(application, 'Contents/MacOS'))[0]!);
    // Universelle : les deux processeurs des Mac.
    expect(spawnSync('lipo', ['-archs', executable], { encoding: 'utf8' }).stdout.trim().split(' ').sort()).toEqual(['arm64', 'x86_64']);
    expect(spawnSync('codesign', ['--verify', '--deep', application]).status).toBe(0);
    // L'icône tirée du logo : le .icns du projet, tel quel dans l'application.
    const plist = readFileSync(join(application, 'Contents/Info.plist'), 'utf8');
    const nomIcone = /<key>CFBundleIconFile<\/key>\s*<string>([^<]+)<\/string>/.exec(plist)![1]!;
    expect(readFileSync(join(application, 'Contents/Resources', nomIcone.endsWith('.icns') ? nomIcone : `${nomIcone}.icns`))).toEqual(readFileSync(join(projet, 'icones/macos.icns')));
    // Le jeu exporté, sans écran : 120 images, aucune erreur (les données sont dans l'application, pas de projet autour).
    const seul = spawnSync(executable, ['--headless', '--quit-after', '120'], { cwd: racine, encoding: 'utf8', timeout: 120_000 });
    expect(seul.status, seul.stderr).toBe(0);
    expect(`${seul.stdout}${seul.stderr}`).not.toMatch(/ERROR|SCRIPT ERROR/);
    if (fenetre) {
      // Dans une vraie fenêtre (Metal) : Godot écrit les images de la fenêtre (--write-movie), 90 images à 60 par seconde.
      const images = join(racine, 'images-mac');
      mkdirSync(images);
      const film = spawnSync(executable, ['--write-movie', join(images, 'mac.png'), '--fixed-fps', '60', '--quit-after', '90'], { cwd: racine, encoding: 'utf8', timeout: 120_000 });
      expect(film.status, film.stderr).toBe(0);
      const ecrites = readdirSync(images).filter((f) => f.endsWith('.png')).sort();
      expect(ecrites.length).toBeGreaterThanOrEqual(89);
      garder(join(images, ecrites.at(-1)!), 'export-mac-fenetre.png');
    }
  }, 900_000);

  it('le web : exporté sans fils, servi en local, il joue dans Chromium ; la raquette suit le clavier', async () => {
    preparer();
    publier('web');
    const web = join(projet, 'exports/web');
    for (const f of ['index.html', 'index.js', 'index.wasm', 'index.pck']) expect(existsSync(join(web, f)), f).toBe(true);
    const pw = playwright();
    if (!pw) return;
    const { serveur, port } = await servir(web);
    const navigateur = await pw.chromium.launch({ headless: !fenetre, channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
    try {
      const page = await navigateur.newPage({ viewport: { width: 640, height: 480 } });
      const messages: string[] = [];
      page.on('console', (m: { type(): string; text(): string }) => messages.push(`${m.type()} ${m.text()}`));
      page.on('pageerror', (e: Error) => messages.push(`pageerror ${e.message}`));
      await page.goto(`http://127.0.0.1:${port}/index.html`);
      await page.waitForFunction(() => {
        const c = document.querySelector('canvas');
        return c !== null && c.width > 0 && !document.querySelector('#status')?.checkVisibility?.();
      }, undefined, { timeout: 120_000 });
      // Le jeu tourne : des images passent (requestAnimationFrame, dans le Chromium complet).
      await page.waitForTimeout(1500);
      const avant = await page.screenshot();
      writeFileSync(join(racine, 'web-avant.png'), avant);
      garder(join(racine, 'web-avant.png'), 'export-web-chromium.png');
      await page.keyboard.down('ArrowRight');
      await page.waitForTimeout(700);
      await page.keyboard.up('ArrowRight');
      const apres = await page.screenshot();
      writeFileSync(join(racine, 'web-apres.png'), apres);
      garder(join(racine, 'web-apres.png'), 'export-web-chromium-droite.png');
      // La raquette (le rectangle blanc du bas) : le milieu de ses points blancs, lu dans chaque capture.
      const outil = await navigateur.newPage();
      const milieuDeLaRaquette = (png: Buffer) => outil.evaluate(async (url: string) => {
        const image = new Image();
        image.src = url;
        await image.decode();
        const toile = document.createElement('canvas');
        toile.width = image.width;
        toile.height = image.height;
        const c = toile.getContext('2d')!;
        c.drawImage(image, 0, 0);
        const blancs: number[] = [];
        for (let y = Math.floor(image.height * 0.85); y < image.height; y++) {
          const ligne = c.getImageData(0, y, image.width, 1).data;
          for (let x = 0; x < image.width; x++) if (ligne[x * 4]! > 240 && ligne[x * 4 + 1]! > 240 && ligne[x * 4 + 2]! > 240) blancs.push(x);
        }
        return blancs.length ? (Math.min(...blancs) + Math.max(...blancs)) / 2 : -1;
      }, `data:image/png;base64,${png.toString('base64')}`);
      const xAvant = await milieuDeLaRaquette(avant);
      const xApres = await milieuDeLaRaquette(apres);
      expect(xAvant).toBeGreaterThan(0);
      // 0,7 s vers la droite : la raquette a avancé d'au moins 100 points.
      expect(xApres - xAvant).toBeGreaterThan(100);
      expect(messages.filter((m) => /^(error|pageerror)/.test(m) || /SCRIPT ERROR|ERROR:/.test(m))).toEqual([]);
      expect(messages.join('\n')).toMatch(/Godot Engine v4\.\d/);
    } finally {
      await navigateur.close();
      serveur.close();
    }
  }, 900_000);

  it('Windows et Linux : les exécutables sont produits (ils ne sont pas lancés ici)', () => {
    preparer();
    publier('windows');
    publier('linux');
    const exe = readFileSync(join(projet, 'exports/windows/casse-briques.exe'));
    expect(exe.subarray(0, 2).toString('latin1')).toBe('MZ');
    // Godot a posé l'icône du .ico dans le .exe lui-même (sans rcedit) : l'image de 256 points y est, octet pour octet.
    const ico = readFileSync(join(projet, 'icones/windows.ico'));
    const derniere = 6 + 6 * 16;
    const png256 = ico.subarray(ico.readUInt32LE(derniere + 12), ico.readUInt32LE(derniere + 12) + ico.readUInt32LE(derniere + 8));
    expect(exe.indexOf(png256)).toBeGreaterThan(0);
    const elf = readFileSync(join(projet, 'exports/linux/casse-briques.x86_64'));
    expect([...elf.subarray(0, 4)]).toEqual([0x7f, 0x45, 0x4c, 0x46]);
  }, 900_000);

  it.skipIf(!process.env.ANDROID_HOME)('Android : l’APK de débogage est produit et signé quand le SDK est là (il n’est pas lancé ici)', () => {
    preparer();
    const fini = publier('android');
    expect(fini.stderr).toContain('l\'APK de débogage est produit');
    const apk = join(projet, 'exports/android/casse-briques.apk');
    expect(readFileSync(apk).subarray(0, 2).toString('latin1')).toBe('PK');
    const outils = join(process.env.ANDROID_HOME!, 'build-tools');
    const apksigner = existsSync(outils) ? readdirSync(outils).sort().map((v) => join(outils, v, 'apksigner')).filter((f) => existsSync(f)).at(-1) : undefined;
    if (apksigner) expect(spawnSync(apksigner, ['verify', apk], { encoding: 'utf8' }).status).toBe(0);
    iconesAndroid(apk, '');
  }, 900_000);

  it.skipIf(!process.env.ANDROID_HOME)('Play Store : l’AAB construit par Gradle, signé par la clé d’envoi (de l’environnement), contrôlé par bundletool', () => {
    preparer();
    // Une clé d'envoi d'essai, hors du projet ; elle ne passe que par l'environnement.
    const cle = join(racine, 'envoi-essai.keystore');
    const keytool = spawnSync('keytool', ['-genkeypair', '-keystore', cle, '-alias', 'envoi', '-keyalg', 'RSA', '-keysize', '2048', '-validity', '10000', '-storepass', 'essai-envoi', '-keypass', 'essai-envoi', '-dname', 'CN=Essai Humalis'], { encoding: 'utf8' });
    expect(keytool.status, keytool.stderr).toBe(0);
    const fini = publier('play', { GODOT_ANDROID_KEYSTORE_RELEASE_PATH: cle, GODOT_ANDROID_KEYSTORE_RELEASE_USER: 'envoi', GODOT_ANDROID_KEYSTORE_RELEASE_PASSWORD: 'essai-envoi' });
    expect(fini.stdout).toContain('Play Store : exports/play/casse-briques.aab');
    const aab = join(projet, 'exports/play/casse-briques.aab');
    expect(readFileSync(aab).subarray(0, 2).toString('latin1')).toBe('PK');
    expect(existsSync(join(projet, 'android/build/build.gradle'))).toBe(true);
    // Rien de secret dans le projet produit.
    for (const f of ['export_presets.cfg', 'project.godot']) expect(readFileSync(join(projet, f), 'utf8')).not.toContain('essai-envoi');
    // Signé par la clé d'envoi (jarsigner, la signature d'un AAB).
    const verifie = spawnSync('jarsigner', ['-verify', '-verbose', '-certs', aab], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    expect(verifie.stdout).toContain('jar verified');
    expect(verifie.stdout).toContain('CN=Essai Humalis');
    iconesAndroid(aab, 'base/');
    if (!bundletool) return;
    // bundletool : l'AAB est valide, son manifeste porte l'identifiant du jeu, et il donne des APK installables.
    const valide = spawnSync(bundletool, ['validate', `--bundle=${aab}`], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    expect(valide.status, valide.stderr).toBe(0);
    const manifeste = spawnSync(bundletool, ['dump', 'manifest', `--bundle=${aab}`], { encoding: 'utf8' });
    expect(manifeste.status, manifeste.stderr).toBe(0);
    expect(manifeste.stdout).toContain('package="local.humalis.casse_briques"');
    expect(manifeste.stdout).toContain('android:icon="@mipmap/icon"');
    const apks = join(racine, 'casse-briques.apks');
    const outils = join(process.env.ANDROID_HOME!, 'build-tools');
    const aapt2 = readdirSync(outils).sort().map((v) => join(outils, v, 'aapt2')).filter((f) => existsSync(f)).at(-1)!;
    const construit = spawnSync(bundletool, ['build-apks', `--bundle=${aab}`, `--output=${apks}`, '--mode=universal', `--aapt2=${aapt2}`, `--ks=${cle}`, '--ks-key-alias=envoi', '--ks-pass=pass:essai-envoi'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    expect(construit.status, construit.stderr).toBe(0);
    expect(spawnSync('unzip', ['-l', apks], { encoding: 'utf8' }).stdout).toContain('universal.apk');
  }, 1_800_000);

  afterAll(() => rmSync(racine, { recursive: true, force: true }));
});
