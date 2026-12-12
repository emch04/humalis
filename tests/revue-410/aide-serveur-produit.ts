import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { dirname, join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { compiler } from '../../src/compilateur.js';
import { genererProjetServeur } from '../../src/cibles/serveur/projet.js';
import { dossierDEssai, installerSiBesoin } from '../aide-installation.js';

/**
 * Revue 4.1.0 : un VRAI serveur produit, construit (npm install, tsc) puis lancé par « npm start », comme en
 * production. Les réglages passent par l'environnement du processus ; les données restent en mémoire sauf réglage.
 */
export function construireServeur(nom: string, source: string): string {
  const { application, diagnostics } = compiler(source);
  const erreurs = diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message);
  if (erreurs.length) throw new Error('le programme ne compile pas : ' + erreurs.join(' ; '));
  const dossier = dossierDEssai('humalis-revue-410-' + nom);
  for (const d of ['src', 'dist']) rmSync(join(dossier, d), { recursive: true, force: true });
  for (const [chemin, contenu] of genererProjetServeur(application!.serveurs[0]!, { nom, source: nom + '.humalis' })) {
    const complet = join(dossier, chemin);
    mkdirSync(dirname(complet), { recursive: true });
    writeFileSync(complet, contenu);
  }
  installerSiBesoin(dossier);
  execFileSync('npx', ['tsc'], { cwd: dossier, stdio: 'pipe' });
  return dossier;
}

const portLibre = (): Promise<number> => new Promise((resolve, reject) => {
  const s = createServer();
  s.once('error', reject);
  s.listen(0, '127.0.0.1', () => {
    const port = (s.address() as { port: number }).port;
    s.close(() => resolve(port));
  });
});

export interface ServeurLance {
  port: number;
  url: string;
  admin: { email: string; motDePasse: string };
  journal: () => string;
  arreter: () => Promise<void>;
}

/** Lance « npm start » dans le dossier du serveur produit et attend qu'il réponde. */
export async function lancerServeur(dossier: string, env: Record<string, string> = {}): Promise<ServeurLance> {
  const port = await portLibre();
  const admin = { email: 'admin@exemple.test', motDePasse: randomBytes(12).toString('base64url') + 'aA1!' };
  let sortie = '';
  const processus: ChildProcess = spawn('npm', ['start'], {
    cwd: dossier,
    env: {
      ...process.env,
      JWT_SECRET: randomBytes(48).toString('base64url'),
      ENCRYPTION_KEY: randomBytes(32).toString('base64'),
      HUMALIS_ADMIN_EMAIL: admin.email,
      HUMALIS_ADMIN_MOT_DE_PASSE: admin.motDePasse,
      HUMALIS_ECOUTE: '127.0.0.1',
      PORT: String(port),
      ...env,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: true,
  });
  processus.stdout?.on('data', (d) => { sortie += String(d); });
  processus.stderr?.on('data', (d) => { sortie += String(d); });
  const url = 'http://127.0.0.1:' + port;
  const debut = Date.now();
  for (;;) {
    if (processus.exitCode !== null) throw new Error('le serveur produit s’est arrêté au démarrage :\n' + sortie);
    try {
      const r = await fetch(url + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
      if (r.status < 500) break;
    } catch { /* pas encore à l'écoute */ }
    if (Date.now() - debut > 60_000) throw new Error('le serveur produit ne répond pas :\n' + sortie);
    await new Promise((ok) => setTimeout(ok, 200));
  }
  return {
    port, url, admin,
    journal: () => sortie,
    arreter: async () => {
      // npm lance node : on arrête tout le groupe de processus créé pour cet essai.
      try { process.kill(-processus.pid!, 'SIGTERM'); } catch { /* déjà arrêté */ }
      await new Promise((ok) => setTimeout(ok, 300));
    },
  };
}

/** Ouvre une session (cookies de session et jeton CSRF) pour un compte du serveur produit. */
export async function connecter(url: string, email: string, motDePasse: string): Promise<{ cookie: string; csrf: string; jeton: string }> {
  const res = await fetch(url + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: motDePasse }) });
  if (res.status !== 200) throw new Error('connexion refusée : ' + res.status);
  const corps = (await res.json()) as { data: { token: string } };
  const cookies = (res.headers.getSetCookie?.() ?? []).map((c) => c.split(';')[0]!);
  const csrf = cookies.find((c) => c.startsWith('astratra_csrf='))?.split('=')[1] ?? 'csrf-essai';
  return { jeton: corps.data.token, csrf, cookie: [...cookies.filter((c) => !c.startsWith('astratra_csrf=')), 'astratra_csrf=' + csrf].join('; ') };
}
