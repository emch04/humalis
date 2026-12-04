/**
 * Revue 4.0.0 : compiler les couches natives produites par Humalis (physique sur Jolt, son sur miniaudio, textures
 * sur Basis Universal) HORS des applications, avec clang, AddressSanitizer et UndefinedBehaviorSanitizer, et les
 * appeler par un petit banc comme le fait l'application (Swift directement, Kotlin par JNI).
 *
 * Les objets compilés sont gardés d'un passage à l'autre dans le dossier temporaire (TMPDIR), sous une empreinte de
 * leur source et de leurs drapeaux : seul le premier passage compile Jolt (quelques minutes). Les sources de Jolt,
 * miniaudio et Basis Universal viennent du cache de Humalis (HUMALIS_CACHE), comme pour un vrai projet produit.
 */
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ICI = dirname(fileURLToPath(import.meta.url));
export const BANCS = join(ICI, 'bancs');

/** Les sanitiseurs : toute faute mémoire ou tout comportement indéfini arrête le banc avec son rapport. */
export const SANITISEURS = ['-fsanitize=address,undefined', '-fno-sanitize-recover=undefined', '-fno-omit-frame-pointer', '-g'];

/** Le dossier de construction, dans le dossier temporaire. */
export function dossierConstruction(): string {
  const d = join(tmpdir(), 'humalis-revue-400');
  mkdirSync(d, { recursive: true });
  return d;
}

let versionClang: string | null | undefined;
/** La version de clang, ou null s'il manque (l'essai est alors sauté, raison écrite). */
export function clang(): string | null {
  if (versionClang !== undefined) return versionClang;
  try {
    versionClang = execFileSync('clang', ['--version'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split('\n')[0]!;
  } catch {
    versionClang = null;
  }
  return versionClang;
}

/**
 * Le jni.h d'Android (NDK) ou, à défaut, celui du JDK, copié SEUL dans un dossier d'inclusion du banc (le reste du
 * NDK masquerait les en-têtes du système). Rend ce dossier, ou null.
 */
export function inclureJni(): string | null {
  const dossier = join(dossierConstruction(), 'jni');
  mkdirSync(dossier, { recursive: true });
  const ndk: string[] = [];
  for (const v of ['ANDROID_NDK_HOME', 'ANDROID_NDK_ROOT']) if (process.env[v]) ndk.push(process.env[v]!);
  for (const sdk of [process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT, join(homedir(), 'Library', 'Android', 'sdk'), join(homedir(), 'Android', 'Sdk')]) {
    if (!sdk || !existsSync(join(sdk, 'ndk'))) continue;
    for (const version of readdirSync(join(sdk, 'ndk')).sort().reverse()) ndk.push(join(sdk, 'ndk', version));
  }
  for (const racine of ndk) {
    const prebuilt = join(racine, 'toolchains', 'llvm', 'prebuilt');
    if (!existsSync(prebuilt)) continue;
    for (const hote of readdirSync(prebuilt)) {
      const h = join(prebuilt, hote, 'sysroot', 'usr', 'include', 'jni.h');
      if (existsSync(h)) {
        copyFileSync(h, join(dossier, 'jni.h'));
        return dossier;
      }
    }
  }
  const jdk = process.env.JAVA_HOME ?? '/opt/homebrew/opt/openjdk/libexec/openjdk.jdk/Contents/Home';
  for (const systeme of ['darwin', 'linux']) {
    if (existsSync(join(jdk, 'include', 'jni.h')) && existsSync(join(jdk, 'include', systeme, 'jni_md.h'))) {
      copyFileSync(join(jdk, 'include', 'jni.h'), join(dossier, 'jni.h'));
      copyFileSync(join(jdk, 'include', systeme, 'jni_md.h'), join(dossier, 'jni_md.h'));
      return dossier;
    }
  }
  return null;
}

/** Écrit un fichier seulement s'il change (les objets gardés restent valables). */
export function ecrire(chemin: string, contenu: string | Buffer): void {
  if (existsSync(chemin) && readFileSync(chemin).equals(Buffer.from(contenu))) return;
  mkdirSync(dirname(chemin), { recursive: true });
  writeFileSync(chemin, contenu);
}

/** Écrit une carte de sources (chemin relatif → contenu) dans un dossier. */
export function ecrireSources(dossier: string, sources: ReadonlyMap<string, string | Buffer>): void {
  for (const [chemin, contenu] of sources) ecrire(join(dossier, chemin), contenu);
}

export interface Unite {
  source: string;
  langue: 'c' | 'c++';
  drapeaux: string[];
  /** Les fichiers dont dépend l'objet en plus de sa source (en-têtes qui changent). */
  dependances?: string[];
}

/** Compile des unités en objets (gardés sous leur empreinte), au plus `paralleles` à la fois. Rend les objets. */
export async function compiler(unites: Unite[], paralleles = 4): Promise<string[]> {
  const objets = join(dossierConstruction(), 'objets');
  mkdirSync(objets, { recursive: true });
  const travaux = unites.map((u) => {
    const h = createHash('sha256').update(clang() ?? '').update(u.langue).update(u.drapeaux.join(' ')).update(readFileSync(u.source));
    for (const d of u.dependances ?? []) h.update(readFileSync(d));
    return { u, objet: join(objets, `${h.digest('hex').slice(0, 32)}.o`) };
  });
  const aFaire = travaux.filter((t) => !existsSync(t.objet));
  let suivant = 0;
  const erreurs: string[] = [];
  const ouvrier = async () => {
    while (suivant < aFaire.length) {
      const { u, objet } = aFaire[suivant++]!;
      const provisoire = `${objet}.${process.pid}.tmp`;
      const args = ['-x', u.langue, ...(u.langue === 'c++' ? ['-std=c++17'] : ['-std=c11']), ...u.drapeaux, '-c', u.source, '-o', provisoire];
      const r = await new Promise<{ code: number | null; sortie: string }>((fin) => {
        const p = spawn('clang', args, { stdio: ['ignore', 'pipe', 'pipe'] });
        let sortie = '';
        p.stdout.on('data', (d) => (sortie += d));
        p.stderr.on('data', (d) => (sortie += d));
        p.on('close', (code) => fin({ code, sortie }));
      });
      if (r.code !== 0) erreurs.push(`${u.source}\n${r.sortie.slice(0, 4000)}`);
      else renameSync(provisoire, objet);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, paralleles) }, ouvrier));
  if (erreurs.length) throw new Error(`compilation native en échec :\n${erreurs.join('\n')}`);
  return travaux.map((t) => t.objet);
}

/** Lie les objets en un banc exécutable (avec les sanitiseurs). */
export function lier(objets: string[], sortie: string, cxx = true): void {
  execFileSync(cxx ? 'clang++' : 'clang', [...SANITISEURS, ...objets, '-o', sortie], { stdio: ['ignore', 'pipe', 'pipe'] });
}

export interface Resultat {
  code: number | null;
  signal: string | null;
  sortie: string;
  ms: number;
}

/**
 * Lance un banc. AddressSanitizer : une faute arrête tout, une allocation de plus de `allocationMaxMo` Mo est une
 * faute (« allocation-size-too-big ») : c'est la mesure d'une allocation démesurée.
 */
export function lancer(banc: string, args: string[], options: { allocationMaxMo?: number; delaiMs?: number; env?: Record<string, string> } = {}): Resultat {
  const debut = Date.now();
  const r = spawnSync(banc, args, {
    encoding: 'utf8',
    timeout: options.delaiMs ?? 60_000,
    maxBuffer: 64 * 1024 * 1024,
    env: {
      ...process.env,
      ASAN_OPTIONS: `detect_leaks=0:halt_on_error=1:abort_on_error=0:allocator_may_return_null=0:max_allocation_size_mb=${options.allocationMaxMo ?? 1024}:detect_stack_use_after_return=0`,
      UBSAN_OPTIONS: 'print_stacktrace=1:halt_on_error=1',
      ...options.env,
    },
  });
  const sortie = `${r.stdout ?? ''}${r.stderr ?? ''}`.split('\n').filter((l) => !/malloc: nano zone abandoned|xcrun_db/.test(l)).join('\n');
  return { code: r.status, signal: r.signal, sortie: r.error ? `${sortie}\n(${String(r.error)})` : sortie, ms: Date.now() - debut };
}

/** La faute rapportée par un sanitiseur ou la machine Java factice (null si aucune). */
export function faute(sortie: string): string | null {
  const l = sortie.split('\n').find((x) => /ERROR: AddressSanitizer|runtime error:|JNI factice :|SUMMARY: (Address|UndefinedBehavior)Sanitizer/.test(x));
  return l?.trim() ?? null;
}

/** Le rapport, raccourci pour un message d'essai lisible (les 40 premières lignes utiles). */
export function rapport(r: Resultat): string {
  return `code ${r.code}${r.signal ? `, signal ${r.signal}` : ''}, ${r.ms} ms\n${r.sortie.split('\n').filter((l) => l.trim()).slice(0, 40).join('\n')}`;
}
