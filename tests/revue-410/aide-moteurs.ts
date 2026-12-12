/**
 * Revue 4.1.0 : compiler les enveloppes C et C++ produites par Humalis autour des moteurs libres HORS de
 * l'application, avec clang, AddressSanitizer et UndefinedBehaviorSanitizer, contre les moteurs du cache de Humalis
 * (HUMALIS_CACHE), puis les appeler par un petit banc comme le fait l'application.
 *
 * Ces essais se jouent sur un Mac ; ceux de llama.cpp et de whisper.cpp demandent aussi de vrais modèles
 * (HUMALIS_MODELES). Sans cela, ils sont comptés « sautés » et la raison est écrite. Sur un Mac prêt, rien n'est sauté en
 * silence : un moteur absent du cache fait échouer l'essai avec la raison.
 */
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

export const SANITISEURS = ['-fsanitize=address,undefined', '-fno-sanitize-recover=undefined', '-fno-omit-frame-pointer', '-g'];

/** Vrai quand la machine ne peut pas jouer ces essais ; la raison est écrite une fois par fichier. */
export function injouable(avecModeles = false): boolean {
  const raison = process.platform !== 'darwin' ? 'ces essais se jouent sur un Mac' : avecModeles && !process.env.HUMALIS_MODELES ? "HUMALIS_MODELES n'est pas réglé (le dossier des modèles)" : '';
  if (raison) console.warn(`Essais des moteurs sautés : ${raison}.`);
  return raison !== '';
}

/** Le cache des moteurs, comme pour un vrai projet produit. */
export function cacheMoteurs(): string {
  return process.env.HUMALIS_CACHE ?? join(homedir(), '.cache', 'humalis');
}

/** Un chemin du cache qui doit exister ; sinon l'essai échoue avec la raison (jamais de saut). */
export function exiger(chemin: string): string {
  if (!existsSync(chemin)) throw new Error(`moteur absent du cache de Humalis : ${chemin} (préparer le cache avant l'essai)`);
  return chemin;
}

/** Le dossier de travail de la revue, dans le dossier temporaire. */
export function dossierRevue(nom: string): string {
  const d = join(tmpdir(), 'humalis-revue-410', nom);
  mkdirSync(d, { recursive: true });
  return d;
}

/** Écrit un fichier seulement s'il change. */
export function ecrire(chemin: string, contenu: string | Buffer): void {
  if (existsSync(chemin) && readFileSync(chemin).equals(Buffer.from(contenu))) return;
  mkdirSync(dirname(chemin), { recursive: true });
  writeFileSync(chemin, contenu);
}

/**
 * Compile et lie un banc (sources C ou C++ déjà écrites) sous les sanitiseurs. Le binaire est gardé sous l'empreinte
 * de ses sources et de ses drapeaux. Rend son chemin ; lève l'erreur de compilation sinon.
 */
export function construireBanc(dossier: string, nom: string, sources: string[], drapeaux: string[], liens: string[], cxx = false, sanitiseurs = true): string {
  const h = createHash('sha256').update(drapeaux.join(' ')).update(liens.join(' ')).update(String(cxx)).update(String(sanitiseurs));
  for (const s of sources) if (existsSync(s)) h.update(readFileSync(s));
  const sortie = join(dossier, `${nom}-${h.digest('hex').slice(0, 16)}`);
  if (existsSync(sortie)) return sortie;
  const compilateur = cxx ? '/usr/bin/clang++' : '/usr/bin/clang';
  const r = spawnSync(compilateur, [...(sanitiseurs ? SANITISEURS : []), ...drapeaux, ...sources, ...liens, '-o', sortie], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`compilation du banc ${nom} impossible :\n${r.stdout}${r.stderr}`);
  return sortie;
}

export interface Resultat {
  code: number | null;
  signal: NodeJS.Signals | null;
  sortie: string;
  erreurs: string;
}

/** Lance un banc avec un délai ; ASan s'arrête à la première faute. */
export function lancer(banc: string, args: string[], options: { cwd?: string; delaiMs?: number; env?: NodeJS.ProcessEnv } = {}): Resultat {
  const r = spawnSync(banc, args, {
    cwd: options.cwd,
    encoding: 'utf8',
    timeout: options.delaiMs ?? 30_000,
    maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, ASAN_OPTIONS: 'detect_leaks=0:abort_on_error=0:halt_on_error=1', UBSAN_OPTIONS: 'print_stacktrace=1:halt_on_error=1', ...options.env },
  });
  return { code: r.status, signal: r.signal, sortie: r.stdout ?? '', erreurs: r.stderr ?? '' };
}

/** La faute rapportée par un sanitiseur, ou chaîne vide. */
export function faute(r: Resultat): string {
  const m = /(ERROR: AddressSanitizer[^\n]*|runtime error:[^\n]*|ERROR: LeakSanitizer[^\n]*)/.exec(r.erreurs);
  return m ? m[1]! : '';
}

export { tmpdir };

/**
 * Un framework macOS du cache, recopié avec des liens relatifs (Versions/Current, Headers, binaire) : le cache peut
 * garder des liens absolus vers un dossier d'extraction effacé (voir le compte rendu de la revue). Rend le dossier
 * parent, à passer à -F et à -rpath.
 */
export function frameworkMac(xcframework: string, nom: string, dossier: string): string {
  const source = exiger(join(xcframework, 'macos-arm64_x86_64', `${nom}.framework`, 'Versions', 'A', nom));
  const parent = join(dossier, 'frameworks');
  const fw = join(parent, `${nom}.framework`);
  if (existsSync(join(fw, nom)) && readFileSync(join(fw, nom)).equals(readFileSync(source))) return parent;
  rmSync(fw, { recursive: true, force: true });
  mkdirSync(join(fw, 'Versions'), { recursive: true });
  cpSync(dirname(source), join(fw, 'Versions', 'A'), { recursive: true });
  symlinkSync('A', join(fw, 'Versions', 'Current'));
  for (const x of ['Headers', 'Modules', 'Resources', nom]) {
    if (existsSync(join(fw, 'Versions', 'A', x))) symlinkSync(join('Versions', 'Current', x), join(fw, x));
  }
  return parent;
}

/** Un vrai modèle, rangé sous HUMALIS_MODELES (le dossier des modèles) ; absent : l'essai échoue avec la raison. */
export function modele(relatif: string): string {
  const dossier = process.env.HUMALIS_MODELES;
  if (!dossier) throw new Error(`HUMALIS_MODELES n'est pas réglé : il faut le dossier des modèles (${relatif})`);
  return exiger(join(dossier, relatif));
}

/** Le JDK (pour jni.h seulement) : JAVA_HOME, sinon celui que désigne macOS ; absent : l'essai échoue avec la raison. */
export function jdk(): string {
  if (process.env.JAVA_HOME) return process.env.JAVA_HOME;
  const r = spawnSync('/usr/libexec/java_home', [], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error('aucun JDK trouvé (JAVA_HOME ou /usr/libexec/java_home) : il faut jni.h');
  return r.stdout.trim();
}
