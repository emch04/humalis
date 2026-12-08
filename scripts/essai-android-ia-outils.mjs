#!/usr/bin/env node
/**
 * Les outils IA (étape IA1) sur Android, sur un émulateur déjà lancé : l'application de
 * scripts/essais-apple/outils-ia.humalis, construite par Gradle, interroge le faux service de
 * scripts/essais-apple/serveur-ia-outils.mjs. « Remplir » range la fiche « comme demande » (« Produit : vélo »,
 * « Quantité : 3 ») ; « Classer » range l'étiquette (« Humeur : mecontent ») ; un texte tapé dans « Question »
 * relit les plus proches (« Article : Retours ») ; le faux service ne répond ainsi que si
 * la page envoie la bonne demande. Une capture de chaque réponse est gardée.
 *
 * Il faut : le SDK Android (ANDROID_HOME), Gradle et un émulateur démarré (un seul à la fois).
 * HUMALIS_ESSAI_ANDROID : le dossier de travail (les captures y sont rangées).
 */
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as attendre } from 'node:timers/promises';

const racine = resolve(import.meta.dirname, '..');
const travail = join(process.env.HUMALIS_ESSAI_ANDROID ?? join(tmpdir(), 'humalis-essai-android'), 'ia-outils');
const sdk = process.env.ANDROID_HOME ?? process.env.ANDROID_SDK_ROOT ?? join(homedir(), 'Library/Android/sdk');
const adb = join(sdk, 'platform-tools/adb');
const PORT = 4983;
const IDENTIFIANT = 'local.humalis.outils_ia';

/** Gradle : celui du PATH, sinon le plus récent du cache de Gradle. */
function gradle() {
  try {
    execFileSync('gradle', ['--version'], { stdio: 'ignore' });
    return 'gradle';
  } catch {
    const dists = join(process.env.GRADLE_USER_HOME ?? join(homedir(), '.gradle'), 'wrapper/dists');
    const trouve = existsSync(dists)
      ? readdirSync(dists)
          .filter((d) => /^gradle-9/.test(d))
          .sort()
          .reverse()
          .flatMap((d) => readdirSync(join(dists, d)).map((h) => join(dists, d, h, d.replace(/-bin$|-all$/, ''), 'bin/gradle')))
          .find(existsSync)
      : undefined;
    if (!trouve) throw new Error('Gradle est introuvable : installez-le, ou ouvrez une fois un projet Android dans Android Studio.');
    return trouve;
  }
}

const sortie = (commande, args, options = {}) => execFileSync(commande, args, { encoding: 'utf8', ...options });
const shell = (...args) => sortie(adb, ['shell', ...args]);

if (!sortie(adb, ['devices']).split('\n').slice(1).some((l) => /\tdevice$/.test(l))) {
  console.error(`Aucun émulateur n'est lancé : démarrez-en un (${join(sdk, 'emulator/emulator')} -avd <nom>), puis relancez l'essai.`);
  process.exit(1);
}

rmSync(travail, { recursive: true, force: true });
mkdirSync(travail, { recursive: true });
const source = join(racine, 'scripts/essais-apple/outils-ia.humalis');
const dossierApp = join(travail, 'android');
execFileSync('npm', ['run', 'build'], { cwd: racine, stdio: 'ignore' });
execFileSync('node', [join(racine, 'dist/cli.js'), 'compile', source, '--cible', 'android', '--sortie', dossierApp, '--serveur', `http://localhost:${PORT}`], { stdio: 'ignore' });
writeFileSync(join(dossierApp, 'local.properties'), `sdk.dir=${sdk}\n`);
console.log('Construction de l\'application avec Gradle…');
execFileSync(gradle(), ['assembleDebug', '--console=plain', '-q'], { cwd: dossierApp, stdio: 'inherit' });

const service = spawn('node', [join(racine, 'scripts/essais-apple/serveur-ia-outils.mjs')], { stdio: 'ignore', env: { ...process.env, PORT: String(PORT) } });

let echecs = 0;
const verifier = (ok, phrase) => {
  console.log(`${ok ? '✓' : '✗'} ${phrase}`);
  if (!ok) echecs++;
};

/**
 * Les textes à l'écran et leur centre. Les espaces insécables de la typographie française (« IA : … » s'affiche avec
 * une espace insécable devant « : ») sont lues comme des espaces ordinaires.
 */
function ecran() {
  shell('uiautomator', 'dump', '/sdcard/humalis-ecran.xml');
  const xml = shell('cat', '/sdcard/humalis-ecran.xml');
  return [...xml.matchAll(/<node [^>]*>/g)].flatMap(([n]) => {
    const texte = /\btext="([^"]*)"/.exec(n)?.[1];
    const b = /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(n);
    if (!texte || !b) return [];
    const [x1, y1, x2, y2] = b.slice(1).map(Number);
    return [{ texte: texte.replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/[  ]/g, ' '), x: (x1 + x2) >> 1, y: (y1 + y2) >> 1 }];
  });
}
const textes = () => ecran().map((e) => e.texte);

/** Attend qu'un texte apparaisse, 20 secondes au plus (le faux service écrit un morceau toutes les 1,5 s). */
async function attendreTexte(texte) {
  for (let i = 0; i < 40; i++) {
    if (textes().includes(texte)) return true;
    await attendre(500);
  }
  return false;
}

async function toucher(texte) {
  const trouve = ecran().find((e) => e.texte === texte);
  if (!trouve) throw new Error(`« ${texte} » n'est pas à l'écran (${textes().join(' | ')})`);
  shell('input', 'tap', String(trouve.x), String(trouve.y));
  await attendre(400);
}

const capture = (nom) => {
  const chemin = join(travail, nom);
  writeFileSync(chemin, execFileSync(adb, ['exec-out', 'screencap', '-p']));
  return chemin;
};

for (let i = 0; i < 40; i++) {
  if (await fetch(`http://localhost:${PORT}/auth/me`).then((r) => r.ok, () => false)) break;
  await attendre(250);
}
try {
  execFileSync(adb, ['uninstall', IDENTIFIANT], { stdio: 'ignore' });
} catch {
  // Rien à désinstaller.
}

try {
  sortie(adb, ['install', '-r', join(dossierApp, 'app/build/outputs/apk/debug/app-debug.apk')]);
  shell('am', 'start', '-n', `${IDENTIFIANT}/.MainActivity`);
  verifier(await attendreTexte('Atelier'), 'l\'application s\'ouvre sur sa page');

  await toucher('Remplir');
  verifier(await attendreTexte('Produit : vélo') && textes().includes('Quantité : 3'), '« comme demande » : la page envoie la forme et le message à part ; la fiche vérifiée s\'affiche');
  console.log(`  capture : ${capture('ia-comme-demande.png')}`);

  await toucher('Classer');
  verifier(await attendreTexte('Humeur : mecontent'), '« classer » : la page envoie le numéro de la liste ; l\'étiquette s\'affiche');
  console.log(`  capture : ${capture('ia-classer.png')}`);

  // « les 2 plus proches de champ "Question" parmi article » : la recherche se relit quand le texte change.
  const champ = ecran().find((e) => e.texte === 'Question' && e.y > 0);
  if (!champ) throw new Error('le champ « Question » n\'est pas à l\'écran');
  shell('input', 'tap', String(champ.x), String(champ.y + 80));
  await attendre(500);
  shell('input', 'text', 'colis%sabime');
  verifier(await attendreTexte('Article : Retours'), '« les 2 plus proches » : la page envoie le texte tapé et le nombre ; la fiche trouvée s\'affiche');
  console.log(`  capture : ${capture('ia-proches.png')}`);
} catch (erreur) {
  verifier(false, erreur.message);
} finally {
  service.kill();
}

console.log(echecs ? `${echecs} échec(s).` : 'Tout est vérifié.');
process.exitCode = echecs ? 1 : 0;
