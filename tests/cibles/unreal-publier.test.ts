import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import { compiler } from '../../src/compilateur.js';
import { genererProjetUnreal } from '../../src/cibles/unreal/projet.js';
import { ARENE_3D } from '../aide-unreal.js';
import { BINAIRE } from '../../src/cibles/binaire.js';
import { decoderPngRgba } from '../../src/image/png.js';

// Zone 8, étape U8 : l'empaquetage. Chaque projet Unreal reçoit publier.sh et publier.ps1 (RunUAT BuildCookRun pour
// macOS, Windows, Linux, iOS et Android), qui refusent clairement une plateforme qu'on ne peut pas empaqueter ici ; les
// icônes viennent du logo du bloc « site » ; l'application Mac est signée par HUMALIS_SIGNATURE. Les scripts sont joués
// ici contre un faux Unreal (un RunUAT qui relève ses arguments) et un faux codesign : l'empaquetage réel dans Unreal 5.9
// est dans tests/cibles/unreal-physique.test.ts (HUMALIS_UNREAL_JEUX=1).

const EXEMPLES = new URL('../../exemples/jeux/', import.meta.url).pathname;
const lire = (chemin: string) => readFileSync(join(EXEMPLES, chemin), 'utf8');

/** Un PNG RGBA 8 bits, écrit ici à la main (sans le code essayé). */
function png(largeur: number, hauteur: number, couleur: (x: number, y: number) => [number, number, number, number]): Buffer {
  const lignes = Buffer.alloc(hauteur * (1 + largeur * 4));
  for (let y = 0; y < hauteur; y++) for (let x = 0; x < largeur; x++) lignes.set(couleur(x, y), y * (1 + largeur * 4) + 1 + x * 4);
  const morceau = (type: string, contenu: Buffer) => {
    const b = Buffer.alloc(12 + contenu.length);
    b.writeUInt32BE(contenu.length, 0);
    b.write(type, 4, 'latin1');
    contenu.copy(b, 8);
    b.writeUInt32BE(crc32(b.subarray(4, 8 + contenu.length)) >>> 0, 8 + contenu.length);
    return b;
  };
  const entete = Buffer.alloc(13);
  entete.writeUInt32BE(largeur, 0);
  entete.writeUInt32BE(hauteur, 4);
  entete[8] = 8;
  entete[9] = 6;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), morceau('IHDR', entete), morceau('IDAT', deflateSync(lignes)), morceau('IEND', Buffer.alloc(0))]);
}
const ROND = (n = 512) => png(n, n, (x, y) => (Math.hypot(x + 0.5 - n / 2, y + 0.5 - n / 2) < n * 0.4 ? [230, 30, 40, 255] : [0, 0, 0, 0]));

const SITE = (logo: string) => `site :\n    nom "L'escalier"\n    logo "${logo}"\n\n`;

function projet(source: string, nom: string, images?: Map<string, Buffer>) {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return genererProjetUnreal(r.application!, { nom, source: `${nom}.humalis`, ...(images ? { images: new Map([...images].map(([c, o]) => [c, o.toString('base64')])) } : {}) });
}

const octets = (fichiers: Map<string, string>, chemin: string): Buffer => {
  const c = fichiers.get(chemin);
  expect(c, chemin).toBeDefined();
  expect(c!.startsWith(BINAIRE), chemin).toBe(true);
  return Buffer.from(c!.slice(BINAIRE.length), 'base64');
};

/** Écrit les scripts du projet et un faux Unreal : RunUAT relève ses arguments, et fabrique l'application Mac. */
function fauxUnreal(fichiers: Map<string, string>, modules: string[]) {
  const racine = mkdtempSync(join(tmpdir(), 'humalis-unreal-publier-'));
  const projetDossier = join(racine, 'Projet');
  mkdirSync(projetDossier, { recursive: true });
  for (const f of ['publier.sh', 'publier.ps1', 'Escalier.uproject', 'Vitrine.uproject']) if (fichiers.has(f)) writeFileSync(join(projetDossier, f), fichiers.get(f)!);
  const ue = join(racine, 'UE');
  mkdirSync(join(ue, 'Engine/Build/BatchFiles'), { recursive: true });
  for (const m of modules) mkdirSync(join(ue, 'Engine/Binaries', m), { recursive: true });
  const releve = join(racine, 'runuat.txt');
  writeFileSync(join(ue, 'Engine/Build/BatchFiles/RunUAT.sh'), `#!/bin/sh\nprintf '%s\\n' "$@" > "${releve}"\nfor a in "$@"; do case "$a" in -archivedirectory=*) d="\${a#-archivedirectory=}"; mkdir -p "$d/Escalier-Mac-Shipping.app/Contents/MacOS" "$d/Escalier-Mac-Shipping.app/Contents/UE/lib"; touch "$d/Escalier-Mac-Shipping.app/Contents/UE/lib/libessai.dylib";; esac; done\n`);
  chmodSync(join(ue, 'Engine/Build/BatchFiles/RunUAT.sh'), 0o755);
  // Un faux codesign : il relève chaque appel.
  const outils = join(racine, 'outils');
  mkdirSync(outils);
  const signatures = join(racine, 'codesign.txt');
  writeFileSync(join(outils, 'codesign'), `#!/bin/sh\nprintf '%s\\n' "$*" >> "${signatures}"\n`);
  chmodSync(join(outils, 'codesign'), 0o755);
  const jouer = (args: string[], env: Record<string, string> = {}) => {
    const r = spawnSync('sh', [join(projetDossier, 'publier.sh'), ...args], { encoding: 'utf8', env: { PATH: `${outils}:/usr/bin:/bin`, HOME: racine, HUMALIS_UNREAL: ue, ...env } });
    return { code: r.status, sortie: r.stdout, erreur: r.stderr, args: existsSync(releve) ? readFileSync(releve, 'utf8').trim().split('\n') : [], signatures: existsSync(signatures) ? readFileSync(signatures, 'utf8').trim().split('\n') : [] };
  };
  return { jouer, projetDossier };
}

describe('cible Unreal (U8) : publier.sh et publier.ps1', () => {
  it('chaque projet a ses scripts d\'empaquetage ; un jeu (C++) se construit, une scène seule non ; les cartes sont cuites', () => {
    const jeu = projet(lire('escalier/escalier.humalis'), 'escalier').fichiers;
    const scene = projet(lire('vitrine/vitrine.humalis'), 'vitrine').fichiers;
    for (const f of [jeu, scene]) {
      expect(f.has('publier.sh')).toBe(true);
      expect(f.has('publier.ps1')).toBe(true);
      expect(f.get('Config/DefaultGame.ini')!).toContain('+DirectoriesToAlwaysCook=(Path="/Game/Cartes")');
      for (const [chemin, contenu] of f) if (/publier|\.ini$|LISEZMOI/.test(chemin)) expect(contenu, chemin).not.toMatch(/\/Volumes\/|\/Users\/|\b(?!ABCDE12345)(?=[A-Z0-9]*[0-9])[A-Z0-9]{10}\b/);
      expect(f.get('LISEZMOI.md')!).toContain('## Empaqueter et publier');
    }
    // Une seule section d'empaquetage dans DefaultGame.ini, avec ce que le jeu charge par son nom.
    expect(jeu.get('Config/DefaultGame.ini')!.match(/\[\/Script\/UnrealEd\.ProjectPackagingSettings\]/g)).toHaveLength(1);
    expect(jeu.get('Config/DefaultGame.ini')!).toContain('+DirectoriesToAlwaysCook=(Path="/Game/Modeles")');
    expect(jeu.get('publier.sh')!).toContain('-build -cook -stage -pak -package -archive');
    expect(scene.get('publier.sh')!).not.toContain('-build ');
    expect(jeu.get('publier.ps1')!).toContain("'-build', '-cook'");
    expect(scene.get('publier.ps1')!).not.toContain("'-build'");
    // Le shell lit le script sans erreur.
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-unreal-publier-sh-'));
    writeFileSync(join(dossier, 'publier.sh'), jeu.get('publier.sh')!);
    expect(spawnSync('sh', ['-n', join(dossier, 'publier.sh')], { encoding: 'utf8' }).status).toBe(0);
  });

  it('macOS : RunUAT BuildCookRun avec la plateforme Mac, Shipping par défaut, la version et le dossier d\'empaquetage', () => {
    const { jouer, projetDossier } = fauxUnreal(projet(lire('escalier/escalier.humalis'), 'escalier').fichiers, ['Mac']);
    const r = jouer(['macos'], { HUMALIS_VERSION: '1.2.0' });
    expect(r.erreur).toContain('Signature ad hoc (HUMALIS_SIGNATURE manque)');
    expect(r.code).toBe(0);
    expect(r.args).toEqual(expect.arrayContaining(['BuildCookRun', `-project=${projetDossier}/Escalier.uproject`, '-platform=Mac', '-clientconfig=Shipping', '-build', '-cook', '-stage', '-pak', '-package', '-archive', `-archivedirectory=${projetDossier}/Empaquetage`, '-unattended', '-ini:Game:[/Script/EngineSettings.GeneralProjectSettings]:ProjectVersion=1.2.0']));
    expect(r.sortie).toContain(`macOS : ${projetDossier}/Empaquetage/Mac/Escalier.app`);
    expect(r.signatures).toEqual([]);
    expect(jouer(['macos'], { HUMALIS_CONFIGURATION: 'Development' }).args).toContain('-clientconfig=Development');
  });

  it('l\'identifiant du jeu (--identifiant, local.humalis.<nom> sans lui) va dans DefaultEngine.ini pour macOS, iOS et Android', () => {
    const parDefaut = projet(lire('escalier/escalier.humalis'), 'escalier').fichiers.get('Config/DefaultEngine.ini')!;
    expect(parDefaut).toContain('[/Script/MacTargetPlatform.XcodeProjectSettings]\nCodeSigningPrefix=local.humalis\nBundleIdentifier=local.humalis.escalier');
    expect(parDefaut).toContain('[/Script/IOSRuntimeSettings.IOSRuntimeSettings]\nBundleIdentifier=local.humalis.escalier');
    expect(parDefaut).toContain('[/Script/AndroidRuntimeSettings.AndroidRuntimeSettings]\nPackageName=local.humalis.escalier');
    const r = compiler(lire('escalier/escalier.humalis'));
    const choisi = genererProjetUnreal(r.application!, { nom: 'escalier', source: 'escalier.humalis', identifiant: 'org.exemple.escalier' }).fichiers.get('Config/DefaultEngine.ini')!;
    expect(choisi).toContain('CodeSigningPrefix=org.exemple\nBundleIdentifier=org.exemple.escalier');
    expect(choisi).toContain('PackageName=org.exemple.escalier');
  });

  it('macOS signé par HUMALIS_SIGNATURE : le code imbriqué d\'abord, puis l\'application, avec le moteur durci', () => {
    const { jouer, projetDossier } = fauxUnreal(projet(lire('escalier/escalier.humalis'), 'escalier').fichiers, ['Mac']);
    const r = jouer(['macos'], { HUMALIS_SIGNATURE: 'Developer ID Application: Exemple' });
    expect(r.code).toBe(0);
    expect(r.signatures[0]).toBe(`--force --options runtime --timestamp --sign Developer ID Application: Exemple ${projetDossier}/Empaquetage/Mac/Escalier.app/Contents/UE/lib/libessai.dylib`);
    expect(r.signatures).toContain(`--force --options runtime --timestamp --sign Developer ID Application: Exemple ${projetDossier}/Empaquetage/Mac/Escalier.app`);
    expect(r.signatures.at(-1)).toBe(`--verify --deep --strict ${projetDossier}/Empaquetage/Mac/Escalier.app`);
    expect(r.erreur).toContain('pas notarisé (HUMALIS_ASC_CLE manque)');
  });

  it('les refus clairs : un module de plateforme absent, une plateforme que l\'hôte ne fait pas, des réglages mal formés', () => {
    const fichiers = projet(lire('escalier/escalier.humalis'), 'escalier').fichiers;
    const { jouer } = fauxUnreal(fichiers, ['Mac']);
    const refus = (args: string[], motif: string, env: Record<string, string> = {}) => {
      const r = jouer(args, env);
      expect(r.code, args.join(' ')).toBe(2);
      expect(r.erreur).toContain(motif);
      expect(r.args).toEqual([]);
    };
    refus(['ios'], "Unreal Engine n'a pas le module iOS installé");
    refus(['android'], "Unreal Engine n'a pas le module Android installé");
    refus(['windows'], "Le jeu Windows s'empaquette sur Windows");
    if (process.platform === 'darwin') refus(['linux'], "Le jeu Linux s'empaquette sur Linux");
    refus(['macos'], 'HUMALIS_CONFIGURATION vaut Shipping, Development ou DebugGame', { HUMALIS_CONFIGURATION: 'Release' });
    refus([], 'Utilisation : sh publier.sh macos | ios | android | linux | tout');
    refus(['macos'], 'Unreal Engine 5.9 introuvable', { HUMALIS_UNREAL: '/nulle/part' });
    // Avec les modules : iOS demande l'équipe (jamais écrite dans le projet), Android son SDK et son NDK.
    const avec = fauxUnreal(fichiers, ['Mac', 'IOS', 'Android']).jouer;
    const sansEquipe = avec(['ios']);
    expect(sansEquipe.code).toBe(2);
    expect(sansEquipe.erreur).toContain('HUMALIS_EQUIPE=ABCDE12345');
    expect(avec(['ios'], { HUMALIS_EQUIPE: 'abc' }).code).toBe(2);
    const ios = avec(['ios'], { HUMALIS_EQUIPE: 'ABCDE12345' });
    expect(ios.code).toBe(0);
    expect(ios.args).toEqual(expect.arrayContaining(['-platform=IOS', '-ini:Engine:[/Script/IOSRuntimeSettings.IOSRuntimeSettings]:IOSTeamID=ABCDE12345']));
    expect(avec(['android']).erreur).toContain('ANDROID_HOME');
    expect(avec(['android'], { ANDROID_HOME: '/sdk' }).erreur).toContain('NDKROOT');
    const android = avec(['android'], { ANDROID_HOME: '/sdk', NDKROOT: '/ndk' });
    expect(android.code).toBe(0);
    expect(android.args).toEqual(expect.arrayContaining(['-platform=Android', '-cookflavor=ASTC']));
  });

  it('U9, attaque : une version ou une équipe piégée n\'ajoute aucun argument à RunUAT (refus avant tout lancement)', () => {
    const fichiers = projet(lire('escalier/escalier.humalis'), 'escalier').fichiers;
    const { jouer } = fauxUnreal(fichiers, ['Mac', 'IOS']);
    for (const version of ['1.0 -ScriptDir=/tmp/piege', '1.0\n-ScriptDir=/tmp', '1.2.3.4.5', '1.0;id', '1.2.0]:x', '$(id)', 'v1']) {
      const r = jouer(['macos'], { HUMALIS_VERSION: version });
      expect(r.code, version).toBe(2);
      expect(r.erreur).toContain('HUMALIS_VERSION');
      expect(r.args).toEqual([]);
    }
    for (const equipe of ['ABCDE1234', 'ABCDE123456', 'ABCDE12345 -x']) {
      const r = jouer(['ios'], { HUMALIS_EQUIPE: equipe });
      expect(r.code, equipe).toBe(2);
      expect(r.args).toEqual([]);
    }
    expect(jouer(['macos'], { HUMALIS_VERSION: '2.10.3' }).code).toBe(0);
    const ps1 = fichiers.get('publier.ps1')!;
    expect(ps1).toContain("$env:HUMALIS_VERSION -notmatch '^[0-9]+(\\.[0-9]+){0,3}\\z'");
  });

  it('revue 4.1.0 : un jeu à plusieurs dont le serveur est en http:// (localhost compris) est refusé en Shipping, accepté en Development', () => {
    const { fichiers } = projet(ARENE_3D, 'escalier');
    const chemin = [...fichiers.keys()].find((f) => f.endsWith('/HumalisReglages.h'))!;
    expect(fichiers.get(chemin)).toMatch(/^#define HUMALIS_SALONS 1$/m);
    const { jouer, projetDossier } = fauxUnreal(fichiers, ['Mac']);
    const poser = (adresse: string, salons = 1) => {
      mkdirSync(join(projetDossier, chemin, '..'), { recursive: true });
      writeFileSync(join(projetDossier, chemin), fichiers.get(chemin)!.replace(/^#define HUMALIS_SALONS 1$/m, `#define HUMALIS_SALONS ${salons}`).replace(/^#define HUMALIS_SERVEUR ".*"$/m, `#define HUMALIS_SERVEUR "${adresse}"`));
    };
    for (const adresse of ['http://localhost:3000', 'http://jeux.exemple.org', 'HTTP://jeux.exemple.org']) {
      poser(adresse);
      const refus = jouer(['macos']);
      expect(refus.code, adresse).toBe(2);
      expect(refus.erreur).toContain("Le jeu n'est pas empaqueté");
      expect(refus.args, 'RunUAT n\'est pas lancé').toEqual([]);
    }
    const pwsh = process.env.HUMALIS_PWSH;
    if (pwsh) {
      // PowerShell hors de Windows : le .bat n'y est qu'un fichier présent ; seul le refus, avant RunUAT, est essayé.
      const ue = join(projetDossier, '../UE');
      writeFileSync(join(ue, 'Engine/Build/BatchFiles/RunUAT.bat'), '');
      const ps = (configuration: string) => spawnSync(pwsh, ['-NoProfile', '-File', join(projetDossier, 'publier.ps1'), 'macos'], { encoding: 'utf8', env: { ...process.env, HUMALIS_UNREAL: ue, HUMALIS_CONFIGURATION: configuration } });
      const refus = ps('Shipping');
      expect(refus.status, refus.stderr).toBe(2);
      expect(refus.stderr).toContain("Le jeu n'est pas empaqueté");
      expect(ps('Development').stderr).not.toContain("Le jeu n'est pas empaqueté");
    }
    expect(jouer(['macos'], { HUMALIS_CONFIGURATION: 'Development' }).code).toBe(0);
    poser('https://jeux.exemple.org');
    expect(jouer(['macos']).code).toBe(0);
    poser('http://localhost:3000', 0);
    expect(jouer(['macos']).code, 'un jeu sans salon n\'emploie pas cette adresse').toBe(0);
  });

  it('publier.ps1 : Windows, Linux par la chaîne croisée, Android ; macOS et iOS renvoyés vers un Mac', () => {
    const ps1 = projet(lire('escalier/escalier.humalis'), 'escalier').fichiers.get('publier.ps1')!;
    expect(ps1).toContain("[ValidateSet('windows', 'linux', 'android', 'macos', 'ios', 'tout')]");
    expect(ps1).toContain("Empaqueter 'Win64' @()");
    expect(ps1).toContain('LINUX_MULTIARCH_ROOT');
    expect(ps1).toContain("Refuser \"L'application Mac s'empaquette sur un Mac : sh publier.sh macos.\"");
    expect(ps1).toContain('Engine\\Build\\BatchFiles\\RunUAT.bat');
    const pwsh = spawnSync('pwsh', ['-NoProfile', '-Command', `$null = [System.Management.Automation.Language.Parser]::ParseInput([IO.File]::ReadAllText('${(() => { const d = mkdtempSync(join(tmpdir(), 'humalis-ps1-')); writeFileSync(join(d, 'publier.ps1'), ps1); return join(d, 'publier.ps1'); })()}'), [ref]$null, [ref]$e); if ($e.Count) { $e | % { $_.Message }; exit 1 }`], { encoding: 'utf8' });
    if (pwsh.error === undefined) expect(pwsh.stdout + pwsh.stderr).toBe('');
  });
});

describe('cible Unreal (U8) : les icônes tirées du logo du bloc « site »', () => {
  it('un PNG carré : macOS (catalogue d\'icônes, 16 à 1024), Windows (.ico), iOS (1024 sans transparence), Android, Linux', () => {
    const { fichiers, diagnostics } = projet(SITE('logo.png') + lire('escalier/escalier.humalis'), 'escalier', new Map([['logo.png', ROND()]]));
    expect(diagnostics.filter((d) => /logo/.test(d.message))).toEqual([]);
    const mac = JSON.parse(fichiers.get('Build/Mac/Resources/Assets.xcassets/AppIcon.appiconset/Contents.json')!);
    expect(mac.images).toHaveLength(10);
    for (const im of mac.images as { filename: string; size: string; scale: string }[]) {
      const cote = Number(im.size.split('x')[0]) * Number(im.scale[0]);
      const i = decoderPngRgba(octets(fichiers, `Build/Mac/Resources/Assets.xcassets/AppIcon.appiconset/${im.filename}`))!;
      expect([i.largeur, i.hauteur]).toEqual([cote, cote]);
    }
    expect(fichiers.has('Build/Mac/Resources/Assets.xcassets/Contents.json')).toBe(true);
    const ico = octets(fichiers, 'Build/Windows/Application.ico');
    expect([ico.readUInt16LE(0), ico.readUInt16LE(2), ico.readUInt16LE(4)]).toEqual([0, 1, 7]);
    const ios = decoderPngRgba(octets(fichiers, 'Build/IOS/Resources/Assets.xcassets/AppIcon.appiconset/icone-1024.png'))!;
    expect(ios.largeur).toBe(1024);
    for (let k = 3; k < ios.rgba.length; k += 4) if (ios.rgba[k] !== 255) throw new Error('l’icône iOS a de la transparence');
    for (const [d, c] of [['mdpi', 48], ['xxxhdpi', 192]] as const) expect(decoderPngRgba(octets(fichiers, `Build/Android/res/drawable-${d}/icon.png`))!.largeur).toBe(c);
    expect(decoderPngRgba(octets(fichiers, 'Build/Linux/Application.png'))!.largeur).toBe(256);
  });

  it('un logo en ligne ou qui n\'est pas un PNG carré : un avertissement avec la ligne du bloc, l\'icône d\'Unreal gardée', () => {
    const enLigne = projet(SITE('https://exemple.fr/logo.png') + lire('escalier/escalier.humalis'), 'escalier');
    expect(enLigne.diagnostics.filter((d) => /logo/.test(d.message)).map((d) => `${d.gravite} ${d.ligne}`)).toEqual(['avertissement 1']);
    expect(enLigne.fichiers.has('Build/Windows/Application.ico')).toBe(false);
    const large = projet(SITE('logo.png') + lire('escalier/escalier.humalis'), 'escalier', new Map([['logo.png', png(64, 32, () => [0, 0, 0, 255])]]));
    expect(large.diagnostics.find((d) => /logo/.test(d.message))!.message).toContain('demande un PNG carré');
    expect(large.fichiers.has('Build/Windows/Application.ico')).toBe(false);
  });
});
