/** « mises a jour depuis "https://…" » sur Mac et Windows : la clé, puis ce que porte le projet produit. */
import { spawnSync } from 'node:child_process';
import { createPrivateKey, createPublicKey, sign, verify } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { creerClesApplication, lireClePublique, publiqueDe } from '../src/mises-a-jour/cles.js';
import { programme } from './analyse/aide.js';

const dossier = mkdtempSync(join(tmpdir(), 'humalis-maj-'));
afterAll(() => rmSync(dossier, { recursive: true, force: true }));
const CLE = 'pfIShU4dEXqPd5ObYNfDBiQWcXozk7estwzTnF9BamQ=';
const ADRESSE = 'https://telechargements.exemple.fr/boutique';
const options = { nom: 'Boutique', source: 'boutique.humalis', adresse: 'http://localhost' };
const application = (source: string) => {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return r.application!;
};
const avec = programme(`mises a jour depuis "${ADRESSE}"`, 'page "accueil" :', '>titre "Boutique"');
const sans = programme('page "accueil" :', '>titre "Boutique"');
const fichiers = (generer: typeof genererProjetApple | typeof genererProjetWindows, source: string, cle?: string) => (generer as (a: unknown, o: unknown) => { fichiers: Map<string, string | Buffer> })(application(source), { ...options, ...(cle ? { cleMisesAJour: cle } : {}) }).fichiers;
const lire = (f: Map<string, unknown>, motif: RegExp) => [...f].filter(([n]) => motif.test(n)).map(([, v]) => String(v)).join('\n');
/** Le programme a une ligne de plus : son numéro, écrit dans les commentaires, ne compte pas. */
const sansLigne = (f: Map<string, unknown>) => tout(f).replace(/\(ligne \d+\)|#line \d+|#sourceLocation\([^)]*\)/g, '');
const tout = (f: Map<string, unknown>) => [...f.values()].map(String).join('\n');

describe('la clé des mises à jour', () => {
  it('une paire Ed25519 : la privée signe, la publique vérifie, et la privée n’est lisible que par la personne', () => {
    const { privee, publique, dejaLa } = creerClesApplication(join(dossier, 'cles'));
    expect(dejaLa).toBe(false);
    if (process.platform !== 'win32') expect(statSync(privee).mode & 0o777).toBe(0o600);
    const cle = lireClePublique(readFileSync(publique, 'utf8'))!;
    const graine = Buffer.from(readFileSync(privee, 'utf8').trim(), 'base64');
    const signature = sign(null, Buffer.from('version'), createPrivateKey({ key: Buffer.concat([Buffer.from('302e020100300506032b657004220420', 'hex'), graine]), format: 'der', type: 'pkcs8' }));
    const lue = createPublicKey({ key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), Buffer.from(cle, 'base64')]), format: 'der', type: 'spki' });
    expect(verify(null, Buffer.from('version'), lue, signature)).toBe(true);
    expect(verify(null, Buffer.from('versiom'), lue, signature)).toBe(false);
  });
  it('une clé déjà là n’est jamais remplacée', () => {
    const { privee } = creerClesApplication(join(dossier, 'cles'));
    const avant = readFileSync(privee, 'utf8');
    const encore = creerClesApplication(join(dossier, 'cles'));
    expect(encore.dejaLa).toBe(true);
    expect(readFileSync(privee, 'utf8')).toBe(avant);
    expect(readFileSync(encore.publique, 'utf8').trim()).toBe(publiqueDe(avant));
  });
  it('un texte qui n’est pas une clé est refusé', () => {
    expect(lireClePublique(`${CLE}\n`)).toBe(CLE);
    for (const t of ['', 'abc', CLE.slice(1), `${CLE}${CLE}`, CLE.replace('p', '"'), `${CLE}\n${CLE}`]) expect(lireClePublique(t)).toBeUndefined();
  });
});

describe('sur Mac', () => {
  const f = fichiers(genererProjetApple, avec, CLE);
  it('Sparkle est lié au Mac seulement, avec la liste signée et la clé', () => {
    const projet = lire(f, /project\.pbxproj$/);
    expect(projet).toMatch(/platformFilters = \(macos, \); productRef/);
    expect(projet).toContain('https://github.com/sparkle-project/Sparkle');
    const info = lire(f, /^Info\.plist$/);
    expect(info).toContain(`<key>SUFeedURL</key>\n\t<string>${ADRESSE}/mac.xml</string>`);
    expect(info).toContain(`<key>SUPublicEDKey</key>\n\t<string>${CLE}</string>`);
    for (const cle of ['SURequireSignedFeed', 'SUVerifyUpdateBeforeExtraction', 'SUAutomaticallyUpdate', 'SUEnableInstallerLauncherService']) expect(info).toContain(`<key>${cle}</key>\n\t<true/>`);
    expect(lire(f, /App\.swift$/)).toMatch(/init\(\) \{\s+#if os\(macOS\)\s+MisesAJourHumalis\.demarrer\(\)/);
  });
  it('les droits en plus ne sont que dans le fichier du Mac', () => {
    expect(lire(f, /-mac\.entitlements$/)).toContain('$(PRODUCT_BUNDLE_IDENTIFIER)-spki');
    expect(lire(f, /Boutique\.entitlements$/)).not.toContain('mach-lookup');
    expect(lire(f, /project\.pbxproj$/)).toContain('"CODE_SIGN_ENTITLEMENTS[sdk=macosx*]"');
  });
  it('publier.sh est un script valable, et « maj » arrive peu à peu ou en urgence', () => {
    const script = lire(f, /^publier\.sh$/);
    const chemin = join(dossier, 'publier.sh');
    writeFileSync(chemin, script);
    if (process.platform !== 'win32') expect(spawnSync('sh', ['-n', chemin]).status).toBe(0);
    expect(script).toContain('--phased-rollout-interval');
    expect(script).toContain('--critical-update-version ""');
    expect(script).toContain(`--download-url-prefix '${ADRESSE}/'`);
    if (process.platform === 'darwin') {
      const cle = join(dossier, 'cles', 'mises-a-jour.cle');
      expect(spawnSync('sh', [chemin, 'maj'], { env: { PATH: process.env.PATH } }).stderr.toString()).toContain('HUMALIS_CLE_MISES_A_JOUR manque');
      for (const jours of ['0', '61', '7j', '-1', '1; touch x']) expect(spawnSync('sh', [chemin, 'maj'], { env: { PATH: process.env.PATH, HUMALIS_CLE_MISES_A_JOUR: cle, HUMALIS_PROGRESSIF: jours } }).stderr.toString(), jours).toContain('de 1 à 60');
    }
  });
});

describe('sur Windows', () => {
  const f = fichiers(genererProjetWindows, avec, CLE);
  it('NetSparkle vérifie toujours, une liste par processeur, et le serveur ne choisit pas le nom du fichier', () => {
    const code = lire(f, /MisesAJour\.cs$/);
    expect(code).toContain('SecurityMode.Strict');
    expect(code).toContain(`"${ADRESSE}/"`);
    expect(code).toContain('CheckServerFileName = false');
    expect(code).toMatch(/Arm64 \? "arm64" : "x64"/);
    expect(lire(f, /\.csproj$/)).toContain('NetSparkleUpdater.SparkleUpdater');
    expect(lire(f, /^App\.cs$|Programme\.cs$|Application\.cs$/) || tout(f)).toMatch(/MisesAJour\.Demarrer\(\);\s+application\.Run\(\);\s+MisesAJour\.InstallerALaFermeture\(\);/);
  });
  it('la version téléchargée se propose, comme sur Mac ; « Plus tard » l’installe à la fermeture', () => {
    const code = lire(f, /MisesAJour\.cs$/);
    expect(code).toMatch(/DownloadFinished \+= .*InvokeAsync\(Proposer\)/);
    expect(code).toMatch(/Messages\.Confirmer\("Nouvelle version prête :".*version\.Version.*"L'installer maintenant \? .*", "Installer", "Plus tard"\)/);
    // L'application ne se rouvre seule qu'après un oui, et seulement si sa fenêtre s'est vraiment fermée.
    expect(code).toMatch(/RelaunchAfterUpdate = true;[\s\S]*fenetre\.Close\(\);[\s\S]*else if \(!fermee\) _recherche\.RelaunchAfterUpdate = false;/);
    expect(code).toContain('MainWindow is not { IsVisible: true }');
    // Une version plus neuve arrivée pendant la question : jamais deux questions à la fois, et on n'installe que la version nommée.
    expect(code).toMatch(/_enQuestion \|\| [\s\S]*_enQuestion = true;[\s\S]*Confirmer\([\s\S]*if \(_version\?\.Version != version\.Version\) continue;\s+if \(!oui\) return;[\s\S]*finally \{ _enQuestion = false; \}/);
  });
  it('publier.ps1 signe sans montrer la clé dans ses arguments', () => {
    const script = lire(f, /^publier\.ps1$/);
    expect(script).toContain('[switch]$MiseAJour');
    expect(script).toContain('$env:SPARKLE_PRIVATE_KEY');
    expect(script).not.toMatch(/--private-key/);
    expect(JSON.parse(lire(f, /dotnet-tools\.json$/)).tools['netsparkleupdater.tools.appcastgenerator'].version).toBe('2.9.0');
  });
});

describe('« mises a jour par le magasin », sur Android', () => {
  const magasin = programme('mises a jour par le magasin', 'page "accueil" :', '>titre "Boutique"');
  const android = (s: string) => genererProjetAndroid(application(s), options as never).fichiers as Map<string, string>;
  it('Google Play télécharge pendant l’emploi, et n’installe qu’à la fermeture ou à l’ouverture', () => {
    const f = android(magasin);
    expect(lire(f, /app\/build\.gradle\.kts$/)).toContain('com.google.android.play:app-update-ktx:');
    expect(lire(f, /MainActivity\.kt$/)).toMatch(/super\.onCreate\(savedInstanceState\)[\s\S]*MisesAJour\.suivre\(this\)[\s\S]*setContent/);
    const code = lire(f, /MisesAJour\.kt$/);
    expect(code).toContain('if (ouverture) magasin.completeUpdate()');
    expect(code).toContain('activite.isFinishing');
    expect(code).not.toContain('onStop');
  });
  it('sans la phrase, rien n’est ajouté ; et elle ne change aucune autre cible', () => {
    expect(tout(android(sans))).not.toMatch(/app-update|MisesAJour/);
    for (const generer of [genererProjetApple, genererProjetWindows]) expect(sansLigne(fichiers(generer, magasin))).toBe(sansLigne(fichiers(generer, sans)));
  });
  it('les deux phrases vont ensemble : l’adresse pour les ordinateurs, le magasin pour le téléphone', () => {
    const deux = programme('mises a jour par le magasin', `mises a jour depuis "${ADRESSE}"`, 'page "accueil" :', '>titre "Boutique"');
    expect(tout(android(deux))).toContain('MisesAJour.suivre');
    expect(tout(fichiers(genererProjetApple, deux, CLE))).toContain('SUPublicEDKey');
  });
  it.each([
    ['mises a jour par', 'par le magasin'],
    ['mises a jour par le facteur', 'par le magasin'],
    ['mises a jour par le magasin demain', 'seul sur sa ligne'],
    ['mises a jour par le magasin\nmises a jour par le magasin', 'une fois'],
  ])('« %s » est refusé', (ligne, attendu) => {
    const r = compiler(`${ligne}\n\npage "accueil" :\n    titre "Boutique"\n`);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message).join(' ')).toContain(attendu);
  });
});

describe('sans clé ou sans adresse', () => {
  it('rien n’est ajouté : jamais une mise à jour sans signature', () => {
    for (const generer of [genererProjetApple, genererProjetWindows]) for (const [source, cle] of [[avec, undefined], [sans, CLE], [sans, undefined]] as const) {
      const texte = tout(fichiers(generer, source, cle));
      expect(texte).not.toMatch(/Sparkle|MisesAJour/);
    }
  });
  it('l’application Android ne change pas : son magasin la met à jour', () => {
    const android = (s: string) => genererProjetAndroid(application(s), options as never).fichiers;
    expect(tout(android(avec))).toBe(tout(android(sans)));
  });
});
