import { spawnSync } from 'node:child_process';
import { accessSync, constants, existsSync, globSync, realpathSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, dirname, join, resolve } from 'node:path';

function executable(nom: string): string | undefined {
  const candidats = nom.includes('/') ? [nom] : (process.env.PATH ?? '').split(delimiter).map(d => resolve(d, nom));
  return candidats.find(c => {
    try {
      accessSync(c, constants.X_OK);
      // Un dossier du PATH peut porter le même nom : il est « exécutable » lui aussi, mais ne se lance pas.
      return statSync(c).isFile();
    } catch {
      return false;
    }
  });
}

export function outilsJvm(avecCoroutines = false, avecKotlinc = true) {
  const cache = process.env.GRADLE_USER_HOME ?? join(homedir(), '.gradle');
  const bibliotheques = join(cache, 'caches', 'modules-2', 'files-2.1');
  const recents = (motif: string) => globSync(motif).sort((a, b) => b.localeCompare(a, 'en', { numeric: true }));
  const kotlinc = avecKotlinc ? executable(process.env.HUMALIS_KOTLINC ?? 'kotlinc') : undefined;
  const gradle = executable('gradle');
  const distributions = [
    ...(gradle ? [dirname(dirname(realpathSync(gradle)))] : []),
    ...recents(join(cache, 'wrapper', 'dists', 'gradle-*-bin', '*', 'gradle-*')),
    ...recents(join(cache, 'wrapper', 'dists', 'gradle-*-all', '*', 'gradle-*')),
  ];
  const distribution = distributions.find(d =>
    existsSync(join(d, 'bin', 'gradle')) && globSync(join(d, 'lib', 'kotlin-compiler-embeddable-*.jar')).length > 0);
  const java = (process.env.JAVA_HOME && executable(join(process.env.JAVA_HOME, 'bin', 'java'))) || executable('java');
  const json = process.env.HUMALIS_JSON_JAR ?? recents(join(bibliotheques, 'org.json', 'json', '*', '*', 'json-[0-9]*.jar'))
    .find(j => !j.endsWith('-sources.jar') && !j.endsWith('-javadoc.jar'));
  const coroutines = avecCoroutines ? [
    ...(kotlinc ? [join(dirname(dirname(realpathSync(kotlinc))), 'lib', 'kotlinx-coroutines-core-jvm.jar')] : []),
    ...(distribution ? recents(join(distribution, 'lib', 'kotlinx-coroutines-core-jvm-*.jar')) : []),
    ...recents(join(bibliotheques, 'org.jetbrains.kotlinx', 'kotlinx-coroutines-core-jvm', '*', '*', '*.jar')),
  ].find(j => existsSync(j) && !j.endsWith('-sources.jar') && !j.endsWith('-javadoc.jar')) : undefined;
  if (!kotlinc && !distribution) {
    return { compilateurAbsent: true, raison: 'kotlinc et distribution Gradle avec compilateur Kotlin absents' } as const;
  }
  if (!java) return { raison: 'Java absent' } as const;
  if (!json || !existsSync(json)) return { raison: 'org.json absent du cache Gradle (ou de HUMALIS_JSON_JAR)' } as const;
  if (avecCoroutines && !coroutines) return { raison: 'kotlinx-coroutines-core-jvm absent' } as const;

  const dependances = avecCoroutines && coroutines ? [json, coroutines] : [json];
  if (kotlinc) return { java, commande: kotlinc, options: ['-include-runtime'], dependances } as const;

  // Gradle fournit déjà le compilateur de ses scripts. L’appeler depuis la distribution en cache
  // permet de rester hors ligne, sans résolution de modules, démon ni SDK Android.
  const lib = join(distribution!, 'lib');
  const stdlib = globSync(join(lib, 'kotlin-stdlib-*.jar')).find(j => /kotlin-stdlib-[\d.]+\.jar$/.test(j));
  if (!stdlib) return { raison: 'kotlin-stdlib absent de la distribution Gradle' } as const;
  return {
    java,
    commande: java,
    options: ['-cp', join(lib, '*'), 'org.jetbrains.kotlin.cli.jvm.K2JVMCompiler', '-no-stdlib', '-no-reflect'],
    dependances: [stdlib, ...dependances],
  } as const;
}

export function executerKotlinJvm(
  outils: ReturnType<typeof outilsJvm>, dossier: string, fichiers: string[], classePrincipale: string,
): string {
  if ('raison' in outils) throw new Error(outils.raison);
  const commun = { cwd: dossier, encoding: 'utf8' as const };
  const compilation = spawnSync(outils.commande, [
    ...outils.options, '-cp', outils.dependances.join(delimiter), '-d', 'essai.jar', ...fichiers,
  ], { ...commun, timeout: 180_000 });
  if (compilation.error) throw compilation.error;
  if (compilation.status !== 0) throw new Error(`Compilation Kotlin JVM (${compilation.status ?? compilation.signal}) :\n${compilation.stderr}`);

  const execution = spawnSync(outils.java, [
    '-cp', ['essai.jar', ...outils.dependances].join(delimiter), classePrincipale,
  ], { ...commun, timeout: 30_000 });
  if (execution.error) throw execution.error;
  if (execution.status !== 0) throw new Error(`Exécution Kotlin JVM (${execution.status ?? execution.signal}) :\n${execution.stderr}`);
  return execution.stdout;
}

/** Le compilateur Kotlin de la distribution Gradle, kotlin-stdlib et org.json, pour un essai qui lance « java » lui-même. */
export function kotlinDuCacheGradle(): { compilateur: string; stdlib: string; json: string } | undefined {
  const outils = outilsJvm(false, false);
  if ('raison' in outils) return undefined;
  return { compilateur: outils.options[1]!, stdlib: outils.dependances[0]!, json: outils.dependances[1]! };
}
