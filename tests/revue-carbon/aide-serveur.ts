import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { compiler } from '../../src/compilateur.js';
import { genererProjetServeur } from '../../src/cibles/serveur/projet.js';

/** Dossier racine temporaire isolé pour les essais de cette revue. */
export function racineEssais(): string {
  const base = tmpdir();
  const racine = base.endsWith('revue-carbon') ? base : join(base, 'revue-carbon');
  mkdirSync(racine, { recursive: true });
  return racine;
}

/** Compile un programme Humalis, installe hors ligne ses paquets (partagés si identiques), compile en JS et importe src/serveur.ts. */
export async function compilerEtChargerServeur(nom: string, source: string): Promise<{
  dossier: string;
  fichiers: Map<string, string>;
  importer: <T = Record<string, unknown>>(relatif: string) => Promise<T>;
}> {
  const { application, diagnostics } = compiler(source);
  const erreurs = diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message);
  if (erreurs.length > 0) throw new Error('Erreurs de compilation Humalis : ' + erreurs.join(' ; '));
  const serveur = application!.serveurs[0]!;
  const fichiers = genererProjetServeur(serveur, { nom, source: nom + '.humalis' });
  const dossier = join(racineEssais(), 'srv-' + nom + '-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7));
  mkdirSync(dossier, { recursive: true });
  for (const [chemin, contenu] of fichiers) {
    const complet = join(dossier, chemin);
    mkdirSync(dirname(complet), { recursive: true });
    writeFileSync(complet, contenu);
  }

  // Réutilise un dossier de dépendances identique s'il existe déjà dans racineEssais.
  const textePkg = fichiers.get('package.json')!;
  const pkgObj = JSON.parse(textePkg) as { dependencies?: unknown; devDependencies?: unknown };
  const cleDeps = createHash('sha256').update(JSON.stringify([pkgObj.dependencies ?? {}, pkgObj.devDependencies ?? {}])).digest('hex').slice(0, 16);
  const cacheDeps = join(racineEssais(), 'deps-' + cleDeps);
  const marque = join(cacheDeps, 'node_modules', '.pret');
  if (!existsSync(marque)) {
    mkdirSync(cacheDeps, { recursive: true });
    writeFileSync(join(cacheDeps, 'package.json'), textePkg);
    execFileSync('npm', ['install', '--prefer-offline', '--no-audit', '--no-fund'], { cwd: cacheDeps, stdio: 'pipe' });
    writeFileSync(marque, 'ok');
  }
  symlinkSync(join(cacheDeps, 'node_modules'), join(dossier, 'node_modules'));
  try {
    execFileSync('npx', ['tsc'], { cwd: dossier, stdio: 'pipe', encoding: 'utf8' });
  } catch (e) {
    const err = e as { stdout?: string; stderr?: string };
    throw new Error('Échec tsc dans le serveur produit :\n' + (err.stdout ?? '') + '\n' + (err.stderr ?? ''));
  }

  return {
    dossier,
    fichiers,
    importer: <T = Record<string, unknown>>(relatif: string) =>
      import(pathToFileURL(join(dossier, 'dist', relatif)).href) as Promise<T>,
  };
}

/** Démarre une application Express sur un port local éphémère (127.0.0.1). */
export async function ecouterLocal(app: unknown): Promise<{ url: string; fermer: () => Promise<void>; serveurHttp: Server }> {
  const serveurHttp = createServer(app as Parameters<typeof createServer>[0]);
  (app as { brancherWebsockets?: (s: Server) => void }).brancherWebsockets?.(serveurHttp);
  await new Promise<void>((ok, err) => {
    serveurHttp.once('error', err);
    serveurHttp.listen(0, '127.0.0.1', () => ok());
  });
  const port = (serveurHttp.address() as { port: number }).port;
  return {
    url: `http://127.0.0.1:${port}`,
    serveurHttp,
    fermer: () =>
      new Promise<void>((ok) => {
        serveurHttp.closeAllConnections?.();
        serveurHttp.close(() => ok());
      }),
  };
}

export function extraireCookies(res: Response): { cookie: string; csrf: string } {
  const bruts = (res.headers.getSetCookie?.() ?? []).map((c) => c.split(';')[0]!);
  const carte = new Map<string, string>();
  for (const paire of bruts) {
    const idx = paire.indexOf('=');
    if (idx > 0) carte.set(paire.slice(0, idx), paire.slice(idx + 1));
  }
  const csrf = carte.get('astratra_csrf') ?? '';
  const cookie = [...carte.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
  return { cookie, csrf };
}

export { readFileSync };
