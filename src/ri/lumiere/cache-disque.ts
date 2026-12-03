/**
 * Le cache de la lumière indirecte cuite (palier R3), sur le disque : sous HUMALIS_CACHE (sinon le dossier des caches
 * de l'utilisateur), dans « lumiere/ ». Une recompilation sans changement de la scène ne recalcule rien.
 */
import { mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { homedir, platform } from 'node:os';
import { join } from 'node:path';
import type { OptionsLumiere } from './index.js';

function dossierCache(): string {
  if (process.env.HUMALIS_CACHE) return process.env.HUMALIS_CACHE;
  if (platform() === 'darwin') return join(homedir(), 'Library', 'Caches', 'humalis');
  if (platform() === 'win32') return join(process.env.LOCALAPPDATA ?? join(homedir(), 'AppData', 'Local'), 'humalis');
  return join(process.env.XDG_CACHE_HOME ?? join(homedir(), '.cache'), 'humalis');
}

export function cacheLumiere(): NonNullable<OptionsLumiere['cache']> {
  const dossier = join(dossierCache(), 'lumiere');
  return {
    lire(cle) {
      try {
        return new Uint8Array(readFileSync(join(dossier, `${cle}.cuisson`)));
      } catch {
        return undefined;
      }
    },
    ecrire(cle, octets) {
      try {
        mkdirSync(dossier, { recursive: true });
        const provisoire = join(dossier, `${cle}.${process.pid}.provisoire`);
        writeFileSync(provisoire, octets);
        renameSync(provisoire, join(dossier, `${cle}.cuisson`));
      } catch {
        // un cache qu'on ne peut écrire : la cuisson sera refaite la prochaine fois
      }
    },
  };
}
