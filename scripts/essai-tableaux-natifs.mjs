#!/usr/bin/env node
/**
 * Les tableaux de données dans les pages natives (zone « données et analyse », D10), en vrai : la page d'analyse lit
 * le CSV du jeu de référence, joint à l'application, calcule son bilan hors du fil de l'écran et le montre ; on vérifie
 * le total et le bilan (les mêmes que le programme Node), puis « Voir plus ».
 *
 *   node scripts/essai-tableaux-natifs.mjs [iphone] [mac] [android]
 *
 * iphone, mac : XCUITest (scripts/essais-apple/TableauxPages.swift), par xcodebuild test.
 * android     : l'APK construit par Gradle, installé sur l'émulateur démarré (adb), l'écran lu par uiautomator.
 * HUMALIS_TRAVAIL : le dossier de travail. HUMALIS_SIMULATEUR : le simulateur iPhone (iPhone 17 Pro par défaut).
 * Une charge à la fois : un simulateur, Xcode ou Gradle, jamais ensemble.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as attendre } from 'node:timers/promises';

const racine = resolve(import.meta.dirname, '..');
const travail = resolve(process.env.HUMALIS_TRAVAIL ?? join(tmpdir(), 'humalis-essai-tableaux-natifs'));
const cli = join(racine, 'dist/cli.js');
const demandes = process.argv.slice(2);
const choisies = demandes.length ? demandes : ['iphone', 'mac', 'android'];

const PAGE = `page "analyse" :
    titre "Analyse des ventes"
    calcul ventes = lire tableau "ventes.csv"
    calcul bilan = resume de ventes :
        calcul chiffre = somme de prix
        calcul combien = nombre de ventes
        regroupe par region
    calcul total = somme de ventes.prix
    si bilan est en chargement :
        texte "Calcul en cours…"
    si bilan est en erreur :
        texte erreur de bilan
    texte "Total : {total}"
    tableau bilan par 3
    graphique en barres bilan avec etiquette region et valeur chiffre en euros et description "Le chiffre par région."
`;

mkdirSync(travail, { recursive: true });
const source = join(travail, 'source');
rmSync(source, { recursive: true, force: true });
mkdirSync(source, { recursive: true });
cpSync(join(racine, 'tests/donnees/jeu/ventes.csv'), join(source, 'ventes.csv'));
writeFileSync(join(source, 'analyse.humalis'), PAGE);

const bilan = [];
const dire = (nom, ok, details = '') => {
  bilan.push({ nom, ok });
  console.log(`${ok ? '✓' : '✗'} ${nom}${details ? ` : ${details}` : ''}`);
};

function compiler(cible, sortie, ...options) {
  rmSync(sortie, { recursive: true, force: true });
  execFileSync('node', [cli, 'compile', join(source, 'analyse.humalis'), '--cible', cible, '--sortie', sortie, ...options], { stdio: ['ignore', 'ignore', 'inherit'] });
}

async function apple(nom) {
  const apple = join(travail, 'apple');
  compiler('apple', apple, '--essais-ui', join(racine, 'scripts/essais-apple/TableauxPages.swift'));
  const destination = nom === 'mac' ? 'platform=macOS' : `platform=iOS Simulator,name=${process.env.HUMALIS_SIMULATEUR ?? 'iPhone 17 Pro'}`;
  if (nom !== 'mac') {
    const appareil = destination.split('name=')[1];
    spawnSync('xcrun', ['simctl', 'boot', appareil]);
    execFileSync('xcrun', ['simctl', 'bootstatus', appareil, '-b'], { stdio: 'ignore' });
  }
  const resultat = join(travail, `resultat-${nom}-${Date.now()}`);
  const r = spawnSync('xcodebuild', ['-project', join(apple, 'Analyse.xcodeproj'), '-scheme', 'Analyse', '-destination', destination, '-collect-test-diagnostics', 'never', '-derivedDataPath', join(travail, 'derive'), '-resultBundlePath', resultat, 'test'], { encoding: 'utf8', maxBuffer: 1 << 28 });
  if (nom !== 'mac') spawnSync('xcrun', ['simctl', 'shutdown', destination.split('name=')[1]]);
  const sortie = `${r.stdout}\n${r.stderr}`;
  const ok = r.status === 0 && sortie.includes('** TEST SUCCEEDED **');
  dire(nom, ok, ok ? `${(sortie.match(/ESSAI ✓/g) ?? []).length} vérifications, captures dans ${resultat}` : [...new Set(sortie.split('\n').filter((l) => /error:|XCTAssert|failed -|Testing failed|n'apparaît pas/.test(l)))].slice(0, 8).join('\n'));
}

/** L'écran Android, lu par uiautomator : les textes affichés (espaces insécables lus comme des espaces). */
function ecranAndroid(adb) {
  spawnSync(adb, ['shell', 'uiautomator', 'dump', '/sdcard/ecran.xml'], { encoding: 'utf8' });
  const xml = spawnSync(adb, ['shell', 'cat', '/sdcard/ecran.xml'], { encoding: 'utf8' }).stdout ?? '';
  return { xml, textes: [...xml.matchAll(/text="([^"]*)"/g)].map((m) => m[1].replace(/[  ]/g, ' ').replace(/&amp;/g, '&')) };
}

async function android() {
  const adb = process.env.ADB ?? (process.env.ANDROID_HOME ? join(process.env.ANDROID_HOME, 'platform-tools/adb') : 'adb');
  const appareils = spawnSync(adb, ['devices'], { encoding: 'utf8' }).stdout ?? '';
  if (!/\tdevice\b/.test(appareils)) return dire('android', false, 'aucun émulateur démarré (adb devices)');
  const dossier = join(travail, 'android');
  compiler('android', dossier);
  const gradle = process.env.GRADLE ?? 'gradle';
  const r = spawnSync(gradle, ['assembleDebug', '--console=plain', '-q'], { cwd: dossier, encoding: 'utf8', maxBuffer: 1 << 28 });
  if (r.status !== 0) return dire('android', false, `Gradle : ${(r.stderr || r.stdout).split('\n').filter((l) => /^e: |error|FAILURE/.test(l)).slice(0, 8).join('\n')}`);
  const apk = join(dossier, 'app/build/outputs/apk/debug/app-debug.apk');
  execFileSync(adb, ['install', '-r', apk], { stdio: 'ignore' });
  const paquet = /package="([^"]+)"|applicationId\s*=\s*"([^"]+)"/.exec(readdirSync(join(dossier, 'app')).includes('build.gradle.kts') ? execFileSync('cat', [join(dossier, 'app/build.gradle.kts')], { encoding: 'utf8' }) : '');
  const id = paquet?.[1] ?? paquet?.[2] ?? 'local.humalis.analyse';
  spawnSync(adb, ['shell', 'am', 'force-stop', id]);
  const activite = (spawnSync(adb, ['shell', 'cmd', 'package', 'resolve-activity', '--brief', id], { encoding: 'utf8' }).stdout ?? '').trim().split('\n').pop();
  spawnSync(adb, ['shell', 'am', 'start', '-W', '-n', activite ?? `${id}/.MainActivity`], { stdio: 'ignore' });
  let ecran = { xml: '', textes: [] };
  for (let i = 0; i < 40; i++) {
    await attendre(1000);
    ecran = ecranAndroid(adb);
    if (ecran.textes.some((t) => t.includes('3 lignes sur 8'))) break;
  }
  const tout = ecran.textes.join(' | ');
  const attendus = ['Total : 244 469,37', 'Auvergne-Rhône-Alpes', '36 596,99', '3 lignes sur 8'];
  const manquants = attendus.filter((a) => !tout.includes(a));
  if (manquants.length) return dire('android', false, `absents : ${manquants.join(', ')} ; à l'écran : ${tout.slice(0, 600)}`);
  // « Voir plus » : touché à sa place (les bornes lues dans l'arbre).
  const bouton = /text="Voir plus"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(ecran.xml);
  if (!bouton) return dire('android', false, '« Voir plus » absent');
  spawnSync(adb, ['shell', 'input', 'tap', String((+bouton[1] + +bouton[3]) >> 1), String((+bouton[2] + +bouton[4]) >> 1)]);
  await attendre(1500);
  const apres = ecranAndroid(adb).textes.join(' | ');
  const capture = join(travail, 'android.png');
  writeFileSync(capture, spawnSync(adb, ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 26 }).stdout);
  dire('android', apres.includes('6 lignes sur 8'), apres.includes('6 lignes sur 8') ? `total, bilan, « Voir plus » ; capture : ${capture}` : `après « Voir plus » : ${apres.slice(0, 400)}`);
}

for (const nom of choisies) {
  if (nom === 'android') await android();
  else if (nom === 'iphone' || nom === 'mac') await apple(nom);
  else console.log(`« ${nom} » : iphone, mac ou android.`);
}
if (existsSync(travail) && bilan.some((b) => !b.ok)) process.exitCode = 1;
