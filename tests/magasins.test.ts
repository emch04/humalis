import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { rolldown } from 'rolldown';
import { compiler } from '../src/compilateur.js';
import { encoderPngGris } from '../src/ri/terrain.js';
import { contientIconeWindows, iconeWindows } from '../src/cibles/windows/icone.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { genererProjetDesktop } from '../src/cibles/desktop/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';

const page = 'page "accueil" :\n    titre "Bienvenue"\n';
const base = 'site :\n    nom "Course en vallée"\n';
const versions = '    version "2.3.4"\n    numero 27\n';
const avecLogoWindows = base + versions + '    logo "./logo.png"\n' + page;
const options = { nom: 'course', source: 'course.humalis', adresse: 'https://exemple.invalid' };
const racine = new URL('../', import.meta.url);
const temporaires: string[] = [];
afterEach(() => {
  for (const dossier of temporaires.splice(0)) rmSync(dossier, { recursive: true, force: true });
});

function application(reglages: string) {
  const resultat = compiler(base + reglages + '\n' + page);
  expect(resultat.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return resultat.application!;
}

function fichierSeTerminantPar(fichiers: Map<string, string>, suffixe: string) {
  return [...fichiers].find(([nom]) => nom.endsWith(suffixe))?.[1];
}

let dossierCli: string;
let cli: string;
beforeAll(async () => {
  dossierCli = mkdtempSync(join(tmpdir(), 'cli-magasin-'));
  cli = join(dossierCli, 'cli.mjs');
  const paquet = await rolldown({ input: fileURLToPath(new URL('src/cli.ts', racine)), platform: 'node', external: ['./editeur/serveur.js'] });
  try {
    await paquet.write({ file: cli, format: 'esm', codeSplitting: false });
  } finally {
    await paquet.close();
  }
}, 15_000);
afterAll(() => { if (dossierCli) rmSync(dossierCli, { recursive: true, force: true }); });

function pngRgba(largeur: number, hauteur: number): Buffer {
  const morceau = (type: string, contenu: Buffer) => {
    const bloc = Buffer.alloc(contenu.length + 12);
    bloc.writeUInt32BE(contenu.length);
    bloc.write(type, 4, 'ascii');
    contenu.copy(bloc, 8);
    bloc.writeUInt32BE(crc32(bloc.subarray(4, -4)), bloc.length - 4);
    return bloc;
  };
  const entete = Buffer.alloc(13);
  entete.writeUInt32BE(largeur);
  entete.writeUInt32BE(hauteur, 4);
  entete[8] = 8;
  entete[9] = 6; // RGBA.
  const pixels = Buffer.alloc((1 + 4 * largeur) * hauteur);
  for (let y = 0; y < hauteur; y++) pixels.fill(96, y * (1 + 4 * largeur) + 1, (y + 1) * (1 + 4 * largeur));
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    morceau('IHDR', entete),
    morceau('IDAT', deflateSync(pixels)),
    morceau('IEND', Buffer.alloc(0)),
  ]);
}

interface OptionsEssai {
  taille?: [number, number];
  arguments?: string[];
  fichiers?: Record<string, string>;
}

function verifier(source: string, cible: string, { taille, arguments: options = [], fichiers = {} }: OptionsEssai = {}) {
  const dossier = mkdtempSync(join(tmpdir(), 'essai-magasin-'));
  temporaires.push(dossier);
  writeFileSync(join(dossier, 'course.humalis'), source);
  if (taille) {
    const [largeur, hauteur] = taille;
    writeFileSync(join(dossier, 'logo.png'), pngRgba(largeur, hauteur));
  }
  for (const [nom, contenu] of Object.entries(fichiers)) {
    mkdirSync(join(dossier, nom, '..'), { recursive: true });
    writeFileSync(join(dossier, nom), contenu);
  }
  const avant = readdirSync(dossier, { recursive: true });
  const resultat = spawnSync(process.execPath, [
    cli, 'verifier-magasin', 'course.humalis', '--cible', cible, ...options,
  ], { cwd: dossier, encoding: 'utf8' });
  expect(readdirSync(dossier, { recursive: true })).toEqual(avant);
  return resultat;
}

describe('version et numéro de publication', () => {
  it('conserve les deux réglages dans la représentation intermédiaire', () => {
    expect(application(versions).site).toMatchObject({ version: '2.3.4', numero: 27 });
  });
  it.each([
    ['version "2.3"', 'version'],
    ['version "2.3.4-beta"', 'version'],
    ['version 2', 'version'],
    ['numero 0', 'entier positif'],
    ['numero -1', 'entier positif'],
    ['numero 1,5', 'entier positif'],
    ['numero "7"', 'entier positif'],
    ['numero 9007199254740992', 'entier positif'],
    ['version "2.3.4"\n    version "3.0.0"', 'déjà donné'],
    ['numero 1\n    numero 2', 'déjà donné'],
  ])('refuse %s avec la ligne du réglage', (reglage, message) => {
    expect(compiler(base + '    ' + reglage + '\n' + page).diagnostics).toEqual(expect.arrayContaining([
      expect.objectContaining({ gravite: 'erreur', ligne: reglage.includes('\n') ? 4 : 3, message: expect.stringContaining(message) }),
    ]));
  });
  it('produit les réglages Apple dans les configurations du projet', () => {
    const projet = fichierSeTerminantPar(genererProjetApple(application(versions), options).fichiers, '/project.pbxproj');
    expect(projet?.match(/MARKETING_VERSION = 2\.3\.4;/g)).toHaveLength(2);
    expect(projet?.match(/CURRENT_PROJECT_VERSION = 27;/g)).toHaveLength(2);
    expect(fichierSeTerminantPar(genererProjetApple(application(''), options).fichiers, '/project.pbxproj')).toContain('MARKETING_VERSION = 1.0;');
  });
  it('préserve la priorité des propriétés Android', () => {
    const gradle = genererProjetAndroid(application(versions), options).fichiers.get('app/build.gradle.kts');
    expect(gradle).toContain('(project.findProperty("humalis.numero") as String?)?.toInt() ?: 27');
    expect(gradle).toContain('(project.findProperty("humalis.version") as String?) ?: "2.3.4"');
    expect(genererProjetAndroid(application(''), options).fichiers.get('app/build.gradle.kts')).toContain('?: "1.0"');
  });
  it('transmet les réglages aux cibles secondaires Apple et Android', () => {
    const app = application(versions + '\npage "poignet" sur montre :\n    titre "Montre"\n');
    const apple = fichierSeTerminantPar(genererProjetApple(app, options).fichiers, '/project.pbxproj');
    expect(apple?.match(/MARKETING_VERSION = 2\.3\.4;/g)).toHaveLength(4);
    expect(apple?.match(/CURRENT_PROJECT_VERSION = 27;/g)).toHaveLength(4);
    const android = genererProjetAndroid(app, options).fichiers.get('montre/build.gradle.kts');
    expect(android).toContain('?: 27');
    expect(android).toContain('?: "2.3.4"');
  });
  it('produit la version Windows pour le projet, le script et le MSI', () => {
    const { fichiers } = genererProjetWindows(application(versions), options);
    expect(fichierSeTerminantPar(fichiers, '.csproj')).toContain('<Version>2.3.4</Version>');
    expect(fichiers.get('publier.ps1')).toContain("[string]$Version = '2.3.4'");
    expect(fichiers.get('installateur/Application.wxs')).toContain('<?ifndef Version ?>\n    <?define Version = "2.3.4"');
    expect(fichiers.get('LISEZMOI.md')).toContain('Course-2.3.4-x64.msi');
    expect(genererProjetWindows(application(''), options).fichiers.get('publier.ps1')).toContain('[Parameter(Mandatory = $true)][string]$Version');
  });
  it('produit la version web et bureau et conserve les versions par défaut', () => {
    for (const [generer, defaut] of [[genererProjetMoteur, '0.1.0'], [genererProjetDesktop, '1.0.0']] as const) {
      expect(JSON.parse(generer(application(versions), options).get('package.json')!).version).toBe('2.3.4');
      expect(JSON.parse(generer(application(''), options).get('package.json')!).version).toBe(defaut);
    }
    for (const generer of [genererProjetMoteur, genererProjetStatique]) {
      const fichiers = generer(application(versions + '    hors ligne\n'), options);
      expect(JSON.parse(fichierSeTerminantPar(fichiers, 'manifest.webmanifest')!)).toMatchObject({ version: '2.3.4' });
      const sansVersion = generer(application('    hors ligne\n'), options);
      expect(JSON.parse(fichierSeTerminantPar(sansVersion, 'manifest.webmanifest')!)).not.toHaveProperty('version');
    }
  });
});

describe('verifier-magasin', () => {
  const avecLogo = base + versions + '    logo "./logo.png"\n' + page;

  const localisation = `    variable lieu = rien
    bouton "Situer"
    quand l'utilisateur clique sur "Situer" :
        position dans lieu
`;

  it('valide une icône Apple carrée et ne produit aucun fichier', () => {
    const resultat = verifier(avecLogo, 'apple', { taille: [1024, 1024] });
    expect(resultat.status, resultat.stderr + resultat.stdout).toBe(0);
    expect(resultat.stdout).toContain('1024×1024');
    expect(resultat.stdout).toContain('2.3.4');
    expect(resultat.stdout).toContain('27');
  });
  it('indique comment ajouter une icône et les métadonnées manquantes', () => {
    const resultat = verifier(page, 'apple');
    expect(resultat.status).toBe(1);
    expect(resultat.stdout).toContain('logo "./logo.png"');
    expect(resultat.stdout).toContain('version "1.0.0"');
    expect(resultat.stdout).toContain('numero 1');
    expect(resultat.stdout).toContain('nom "');
  });
  it('refuse une icône Android non carrée', () => {
    const resultat = verifier(avecLogo, 'android', { taille: [512, 511] });
    expect(resultat.status).toBe(1);
    expect(resultat.stdout).toContain('512×511');
    expect(resultat.stdout).toContain('512×512');
  });
  it('repère la mesure ou le débogage demandé sur la ligne de commande', () => {
    const resultat = verifier(avecLogo, 'web', { taille: [512, 512], arguments: ['--diagnostics-port', '7890'] });
    expect(resultat.status).toBe(1);
    expect(resultat.stdout).toContain('--diagnostics-port');
  });
  it('montre le poids du plus gros média web sans bloquer la publication', () => {
    const resultat = verifier(avecLogo + '    image "./aventure.svg" avec description "Le sentier"\n', 'web', {
      taille: [512, 512],
      fichiers: { 'aventure.svg': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path d="M0 64L64 0" stroke="black"/>' + ' '.repeat(11 * 1024 * 1024) + '</svg>' },
    });
    expect(resultat.status, resultat.stderr + resultat.stdout).toBe(0);
    expect(resultat.stdout).toContain('aventure.svg (11 Mio)');
    expect(resultat.stdout).toContain('Avertissement — Médias embarqués');
    expect(resultat.stdout.indexOf('aventure.svg')).toBeLessThan(resultat.stdout.indexOf('public/logo.png'));
    expect(resultat.stdout).toContain('(2 fichiers, seuil indicatif : 10 Mio)');
  });
  it('décrit la raison de la position déclarée par la cible Apple', () => {
    const resultat = verifier(avecLogo + localisation, 'apple', { taille: [1024, 1024] });
    expect(resultat.status, resultat.stderr + resultat.stdout).toBe(0);
    expect(resultat.stdout).toContain('L\'application utilise votre position quand vous le demandez.');
  });

  it('liste les deux permissions de position déclarées sur Android', () => {
    const resultat = verifier(avecLogo + localisation, 'android', { taille: [512, 512] });
    expect(resultat.status, resultat.stderr + resultat.stdout).toBe(0);
    expect(resultat.stdout).toContain('Position approximative (android.permission.ACCESS_COARSE_LOCATION)');
    expect(resultat.stdout).toContain('Position précise (android.permission.ACCESS_FINE_LOCATION)');
    expect(resultat.stdout).not.toContain('android.permission.CAMERA');
  });
  it('repère la position demandée par une page web', () => {
    const resultat = verifier(avecLogo + localisation, 'web', { taille: [512, 512] });
    expect(resultat.status, resultat.stderr + resultat.stdout).toBe(0);
    expect(resultat.stdout).toContain('Permissions repérées dans les fichiers produits :\n    Position');
    expect(resultat.stdout).not.toContain('    Caméra');
  });
  it('accepte un SVG web carré et vérifie aussi le format réel du fichier', () => {
    const source = avecLogo.replace('logo.png', 'logo.svg');
    const fichiers = { 'logo.svg': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64"/></svg>' };
    expect(verifier(source, 'web', { fichiers }).status).toBe(0);
    expect(verifier(source, 'apple', { fichiers }).status).toBe(1);
    expect(verifier(avecLogo, 'apple', { fichiers: { 'logo.png': fichiers['logo.svg'] } }).status).toBe(1);
  });
  it('embarque le logo dans le projet Windows et mesure son ICO', () => {
    const resultat = verifier(avecLogo, 'windows', { taille: [256, 256] });
    expect(resultat.status, resultat.stderr + resultat.stdout).toBe(0);
    expect(resultat.stdout).toContain('256×256');
    expect(resultat.stdout).toContain('icone.ico (');
    expect(verifier(avecLogo, 'windows', { taille: [128, 128] }).status).toBe(1);
  });
  it('pose l’icône Windows même sans version ni numéro, et dit quand le logo ne convient pas', () => {
    const compiler = (taille: [number, number]) => {
      const dossier = mkdtempSync(join(tmpdir(), 'essai-icone-'));
      temporaires.push(dossier);
      writeFileSync(join(dossier, 'course.humalis'), 'site :\n    nom "Course"\n    logo "./logo.png"\n\npage "accueil" :\n    titre "Course"\n');
      writeFileSync(join(dossier, 'logo.png'), pngRgba(...taille));
      const r = spawnSync(process.execPath, [cli, 'compile', 'course.humalis', '--cible', 'windows', '--sortie', 'sortie'], { cwd: dossier, encoding: 'utf8' });
      return { r, fichiers: readdirSync(join(dossier, 'sortie')) };
    };
    const bon = compiler([256, 256]);
    expect(bon.r.status, bon.r.stderr).toBe(0);
    expect(bon.fichiers).toContain('icone.ico');
    const petit = compiler([128, 128]);
    expect(petit.r.status, petit.r.stderr).toBe(0);
    expect(petit.fichiers).not.toContain('icone.ico');
    expect(petit.r.stderr + petit.r.stdout).toContain('ne peut pas devenir l\'icône Windows');
  });
  it('contrôle le numéro Android et la version de l’installateur Windows', () => {
    const android = verifier(avecLogo.replace('numero 27', 'numero 2100000001'), 'android', { taille: [512, 512] });
    expect(android.status).toBe(1);
    expect(android.stdout).toContain('inférieur ou égal à 2100000000');
    const windows = verifier(avecLogo.replace('2.3.4', '256.0.0'), 'windows', { taille: [256, 256] });
    expect(windows.status).toBe(1);
    expect(windows.stdout).toContain('Version trop grande');
  });
  it('lit un paquet local sans écrire le verrou', () => {
    const resultat = verifier('utiliser paquet "reglages"\n' + avecLogo, 'web', {
      taille: [512, 512],
      fichiers: { 'paquets/reglages/paquet.humalis': 'paquet "reglages" version "1.0.0"\n\nfonction vitesse :\n    rendre 7\n' },
    });
    expect(resultat.status, resultat.stderr + resultat.stdout).toBe(0);
  });
  it('met les erreurs de compilation et leur ligne sur la sortie standard', () => {
    const resultat = verifier(avecLogo.replace('2.3.4', '2.3'), 'apple', { taille: [1024, 1024] });
    expect(resultat.status).toBe(1);
    expect(resultat.stderr).toBe('');
    expect(resultat.stdout).toContain('Erreur, ligne 3 :');
    expect(resultat.stdout).toContain('Non vérifié — Médias et permissions');
  });
  it('annonce la commande dans l’aide et refuse une cible inconnue', () => {
    const aide = spawnSync(process.execPath, [cli, '--aide'], { encoding: 'utf8' });
    expect(aide.status).toBe(0);
    expect(aide.stdout).toContain('humalis verifier-magasin <fichier.humalis> --cible apple|android|windows|web');
    const resultat = verifier(avecLogo, 'bureau');
    expect(resultat.status).toBe(1);
    expect(resultat.stdout).toContain('Utilisation');
  });
});

describe('icône Windows', () => {
  /** Largeur, hauteur et type de couleur du PNG rangé dans un ICO d'une seule image. */
  const pngDeLIco = (ico: Buffer) => {
    const png = ico.subarray(ico.readUInt32LE(18));
    return { largeur: png.readUInt32BE(16), hauteur: png.readUInt32BE(20), couleur: png[25] };
  };

  it('convertit un PNG en niveaux de gris de 256×256 en RGBA', () => {
    const png = Buffer.from(encoderPngGris(256, 256, new Uint8Array(256 * 256).fill(200), 8));
    const ico = iconeWindows('logo.png', png)!;
    expect(ico).toBeDefined();
    expect(pngDeLIco(ico)).toEqual({ largeur: 256, hauteur: 256, couleur: 6 });
  });

  it('réduit un logo PNG carré plus grand (le 1024×1024 d’Apple) à 256×256', () => {
    const ico = iconeWindows('logo.png', pngRgba(1024, 1024))!;
    expect(ico).toBeDefined();
    expect(pngDeLIco(ico)).toEqual({ largeur: 256, hauteur: 256, couleur: 6 });
    expect(contientIconeWindows(ico)).toBe(true);
  });

  it('refuse un logo PNG qui n’est pas carré ou plus petit que 256', () => {
    expect(iconeWindows('logo.png', pngRgba(1024, 512))).toBeUndefined();
    expect(iconeWindows('logo.png', pngRgba(128, 128))).toBeUndefined();
  });

  it('verifier-magasin accepte pour Windows le même logo 1024×1024 qu’Apple', () => {
    const resultat = verifier(avecLogoWindows, 'windows', { taille: [1024, 1024] });
    expect(resultat.status).toBe(0);
    expect(resultat.stdout).toContain('réduite à 256×256');
  });

  it('conserve le PNG dans le conteneur ICO et refuse un répertoire tronqué', () => {
    const png = pngRgba(256, 256);
    const ico = iconeWindows('logo.png', png)!;
    expect(ico.subarray(22).equals(png)).toBe(true);
    expect(iconeWindows('logo.ico', ico)).toBe(ico);
    expect(contientIconeWindows(ico.subarray(0, -1))).toBe(false);
  });
});
