/**
 * Jolt en WebAssembly pour `humalis lancer` : la physique des jeux 3d servie sans Vite. Le compilateur n'en dépend
 * pas : l'archive du paquet npm `jolt-physics` (licence MIT) se télécharge une seule fois, au premier jeu 3d avec
 * physique, dans le cache de Humalis (HUMALIS_CACHE, sinon le dossier des caches de l'utilisateur), comme les sources
 * de Jolt et de Basis Universal. Son empreinte SHA-512 (celle que publie npm) est vérifiée à chaque téléchargement ;
 * seuls le module compatible (WebAssembly embarqué) et la licence sont extraits.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { homedir, platform } from 'node:os';
import { join } from 'node:path';
import { VERSION_JOLT_JS } from '../cibles/commun/physique-web.js';

/** L'empreinte de l'archive npm de chaque version servie (champ « integrity » du registre). */
const EMPREINTES_JOLT_WEB: Record<string, string> = {
  '1.1.2': 'sha512-rkwIYyagu1O7Kl4LbeUcfoYDKAHXcBl6KuJEXjGLcPWTrWO81sCB5IOMnMkiIjpgr+HnVqcAySAKnYlVW5mKXg==',
};

function dossierCache(): string {
  if (process.env.HUMALIS_CACHE) return process.env.HUMALIS_CACHE;
  if (platform() === 'darwin') return join(homedir(), 'Library', 'Caches', 'humalis');
  if (platform() === 'win32') return join(process.env.LOCALAPPDATA ?? join(homedir(), 'AppData', 'Local'), 'humalis');
  return join(process.env.XDG_CACHE_HOME ?? join(homedir(), '.cache'), 'humalis');
}

/** L'empreinte « sha512-… » d'un fichier, au format du registre npm. */
export function empreinteNpm(fichier: string): string {
  return `sha512-${createHash('sha512').update(readFileSync(fichier)).digest('base64')}`;
}

/** Le module compatible de Jolt (WebAssembly embarqué) et sa licence, depuis le cache ; téléchargés la première fois. */
export function joltWebDuCache(dire: (message: string) => void = () => {}, version = VERSION_JOLT_JS): { module: Buffer; licence: string } {
  const empreinte = EMPREINTES_JOLT_WEB[version];
  if (!empreinte) throw new Error(`la version ${version} de jolt-physics n'a pas d'empreinte connue : la physique ne peut pas être servie par humalis lancer.`);
  const parent = join(dossierCache(), 'jolt-physics');
  const dossier = join(parent, `jolt-physics-${version}`);
  const module = join(dossier, 'package', 'dist', 'jolt-physics.wasm-compat.js');
  const licence = join(dossier, 'package', 'LICENSE');
  if (!existsSync(module) || !existsSync(licence)) {
    mkdirSync(dossier, { recursive: true });
    const archive = join(parent, `jolt-physics-${version}.tgz`);
    if (!existsSync(archive) || empreinteNpm(archive) !== empreinte) {
      dire(`Téléchargement de la physique des jeux 3d (jolt-physics ${version}, licence MIT), une seule fois…`);
      const adresse = `https://registry.npmjs.org/jolt-physics/-/jolt-physics-${version}.tgz`;
      try {
        execFileSync('curl', ['-sSfL', '-o', archive, adresse], { stdio: ['ignore', 'ignore', 'pipe'] });
      } catch {
        rmSync(archive, { force: true });
        throw new Error(`la physique des jeux 3d (jolt-physics ${version}) n'a pas pu être téléchargée depuis ${adresse} : vérifiez la connexion, puis relancez « humalis lancer ». Le jeu compilé pour le web (humalis compile --cible web) n'en a pas besoin.`);
      }
      if (empreinteNpm(archive) !== empreinte) {
        rmSync(archive, { force: true });
        throw new Error(`l'archive de jolt-physics ${version} téléchargée n'a pas l'empreinte attendue : elle a été écartée.`);
      }
    }
    execFileSync('tar', ['-xzf', archive, '-C', dossier, 'package/dist/jolt-physics.wasm-compat.js', 'package/LICENSE'], { stdio: 'ignore' });
  }
  return { module: readFileSync(module), licence: readFileSync(licence, 'utf8') };
}
