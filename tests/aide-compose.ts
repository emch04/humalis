/**
 * Compile le Kotlin d'une application Android contre les vraies bibliothèques de Compose, prises dans le cache de Gradle : sans
 * Gradle, sans SDK de construction et sans réseau. Il ne manque que les ressources (R), remplacées par des nombres.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, globSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { VERSIONS } from '../src/cibles/android/gradle.js';

const CACHE = join(process.env.GRADLE_USER_HOME ?? join(homedir(), '.gradle'), 'caches', 'modules-2', 'files-2.1');
const nombres = (v: string) => v.split(/[.-]/).map((x) => (/^\d+$/.test(x) ? Number(x) : -1));
const plusRecent = (a: string, b: string) => { const [x, y] = [nombres(a), nombres(b)]; for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (y[i] ?? 0) - (x[i] ?? 0); return 0; };

/** Le fichier le plus récent de chaque bibliothèque des groupes voulus. */
function bibliotheques(groupes: RegExp): string[] {
  const par = new Map<string, { version: string; fichier: string }[]>();
  for (const fichier of globSync(join(CACHE, '*', '*', '*', '*', '*.{aar,jar}'))) {
    const [groupe, nom, version] = fichier.split('/').slice(-5) as [string, string, string];
    if (!groupes.test(groupe) || /-(sources|javadoc)\.jar$/.test(fichier) || /-desktop$|compiler|lint/.test(nom)) continue;
    par.set(`${groupe}:${nom}`, [...(par.get(`${groupe}:${nom}`) ?? []), { version, fichier }]);
  }
  return [...par.values()].map((l) => (l.some((x) => !x.version.includes('alpha')) ? l.filter((x) => !x.version.includes('alpha')) : l).sort((a, b) => plusRecent(a.version, b.version))[0]!.fichier);
}
const kotlin = (nom: string) => globSync(join(CACHE, 'org.jetbrains.kotlin', nom, VERSIONS.kotlin, '*', `${nom}-${VERSIONS.kotlin}.jar`))[0];
const android = () => globSync(join(process.env.ANDROID_HOME ?? '/sans-sdk', 'platforms', 'android-*', 'android.jar')).sort((a, b) => plusRecent(basename(join(a, '..')), basename(join(b, '..'))))[0];

export const manqueCompose = (): string | null =>
  !android() ? 'SDK Android absent (ANDROID_HOME)'
    : !kotlin('kotlin-compiler-embeddable') || !kotlin('kotlin-compose-compiler-plugin-embeddable') ? 'le compilateur de Kotlin et de Compose n’est pas dans le cache de Gradle'
      : globSync(join(CACHE, 'androidx.compose.material3', 'material3-android', '*')).length === 0 ? 'Compose n’est pas dans le cache de Gradle' : null;

/** Les erreurs du compilateur ; une liste vide : l'application se compile. */
export function compilerCompose(fichiers: ReadonlyMap<string, unknown>): string[] {
  const d = mkdtempSync(join(tmpdir(), 'humalis-compose-'));
  try {
    const jars = join(d, 'jars'), sources: string[] = [], ressources = new Map<string, Set<string>>();
    mkdirSync(jars);
    let paquet = '';
    for (const [chemin, contenu] of fichiers) {
      if (!/^app\/src\/main\/java\/.*\.kt$/.test(chemin)) continue;
      const texte = String(contenu), ici = join(d, `${sources.length}-${basename(chemin)}`);
      if (chemin.endsWith('/MainActivity.kt')) paquet = /^package (\S+)/m.exec(texte)![1]!;
      for (const [, genre, nom] of texte.matchAll(/\bR\.(\w+)\.(\w+)/g)) ressources.set(genre!, (ressources.get(genre!) ?? new Set()).add(nom!));
      writeFileSync(ici, texte);
      sources.push(ici);
    }
    writeFileSync(join(d, 'R.kt'), `package ${paquet}\nobject R {\n${[...ressources].map(([g, noms]) => `object ${g} { ${[...noms].map((n) => `const val ${n} = 1`).join('; ')} }`).join('\n')}\n}\nobject BuildConfig { const val VERSION_NAME = "1"; const val VERSION_CODE = 1; const val DEBUG = true }\n`);
    const classes = bibliotheques(/^(androidx\.|com\.google\.android\.|com\.squareup\.|org\.jetbrains\.kotlinx$)/).flatMap((f, i) => {
      if (f.endsWith('.jar')) return [f];
      const jar = join(jars, `${i}.jar`);
      const lu = spawnSync('unzip', ['-p', f, 'classes.jar'], { maxBuffer: 1 << 28 });
      if (lu.status !== 0 || lu.stdout.length === 0) return [];
      writeFileSync(jar, lu.stdout);
      return [jar];
    });
    const stdlib = kotlin('kotlin-stdlib')!;
    const compilateur = [kotlin('kotlin-compiler-embeddable')!, stdlib, ...['kotlin-script-runtime', 'kotlin-daemon-embeddable'].flatMap((n) => kotlin(n) ?? []), ...globSync(join(CACHE, 'org.jetbrains.kotlin', 'kotlin-reflect', '*', '*', 'kotlin-reflect-*[0-9].jar')).slice(-1), ...bibliotheques(/^(org\.jetbrains\.kotlinx|org\.jetbrains|org\.jetbrains\.intellij\.deps)$/).filter((f) => /kotlinx-coroutines-core-jvm|\/annotations|trove4j/.test(f))];
    writeFileSync(join(d, 'args'), ['-no-stdlib', '-no-reflect', '-jvm-target', '17', `-Xplugin=${kotlin('kotlin-compose-compiler-plugin-embeddable')}`, '-cp', `"${[...classes, stdlib, android()].join(':')}"`, '-d', join(d, 'classes'), join(d, 'R.kt'), ...sources].join('\n'));
    try {
      execFileSync('java', ['-Xmx2g', '-Xss32m', '-cp', compilateur.join(':'), 'org.jetbrains.kotlin.cli.jvm.K2JVMCompiler', `@${join(d, 'args')}`], { stdio: 'pipe' });
      return existsSync(join(d, 'classes')) ? [] : ['rien n’est sorti du compilateur'];
    } catch (e) {
      const dit = String((e as { stderr?: Buffer }).stderr ?? e);
      const erreurs = dit.split('\n').filter((l) => / error: |^exception/.test(l)).map((l) => l.replaceAll(d, ''));
      return erreurs.length ? erreurs : [dit.slice(0, 600)];
    }
  } finally { rmSync(d, { recursive: true, force: true }); }
}
