import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Un dossier d'essai gardé d'une fois sur l'autre (ses paquets restent installés), propre à cette copie du dépôt :
 * deux copies qui lancent leurs essais en même temps (deux sessions, deux dossiers de travail) n'y écrivent pas
 * ensemble, et ne se coupent pas l'herbe sous le pied.
 */
export function dossierDEssai(nom: string): string {
  const copie = createHash('sha256').update(fileURLToPath(new URL('..', import.meta.url))).digest('hex').slice(0, 8);
  return join(tmpdir(), `${nom}-${copie}`);
}

/**
 * Installe les paquets d'un projet produit, et les réinstalle dès que son package.json change : une nouvelle version
 * d'un pack Astratra ou d'Express est alors vraiment essayée, au lieu des paquets d'une installation plus ancienne.
 */
export function installerSiBesoin(dossier: string): void {
  const paquets = readFileSync(join(dossier, 'package.json'), 'utf8');
  const installes = join(dossier, 'node_modules', '.paquets-humalis.json');
  if (existsSync(installes) && readFileSync(installes, 'utf8') === paquets) return;
  execFileSync('npm', ['install', '--no-audit', '--no-fund'], { cwd: dossier, stdio: 'pipe' });
  writeFileSync(installes, paquets);
}
