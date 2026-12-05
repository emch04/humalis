// R400-Z9-6 — Défauts du pack @astratra/saas-kit (2.2.0) constatés en session réelle sur « npm start » :
//   1) GET /auth/me (src/modules/auth.js:287), GET /users (src/modules/users.js:68) et GET /settings
//      (src/modules/settings.js:14) n'émettent aucun en-tête « Cache-Control: no-store » : sur Précédent ou
//      cache intermédiaire/navigateur, la réponse d'un utilisateur authentifié reste cacheable (sans Z9-2 côté client).
//   2) POST /auth/login (issueSession, src/modules/auth.js:116) ne fait pas tourner un cookie double-submit
//      « astratra_csrf » posé avant connexion (fixation possible du jeton CSRF sur poste partagé ou même-site).
//
// Conformément aux règles de la revue, ces défauts appartiennent à Astratra et ne sont pas contournés dans Humalis.
// Corrigés dans @astratra/saas-kit 3.0.1 et @astratra/security 1.18.1 (publiés le 5 déc.).
//
// Rejouer :
//   TMPDIR=<tmp> HUMALIS_CACHE=<cache> npx vitest run tests/revue-400/z9-6-astratra-cache-et-csrf.test.ts
import { mkdirSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it, describe } from 'vitest';
import { attendrePret, portsLibres } from '../aide-ports.js';
import { ADMIN, arreterGroupe, connecter, envEmails, fauxSmtp, lancerGroupe, MOT_DE_PASSE, pause, requete, toutArreter } from './aide.mjs';
import { preparerServeur } from './aide-essais.js';
import { programme } from './aide-z7.js';

const PROGRAMME = programme(
  'serveur "coffre" :',
  '>invitations vers "accueil"',
  '>emails',
  '>donnee note par compte :',
  '>>titre : texte',
  '>route "notes" :',
  '>>connecte peut lire note',
  '',
  'page "accueil" :',
  '>titre "Accueil"',
  '>texte "ok"',
);

async function demarrerNpmStart(dossier: string, env: Record<string, string>, port: number) {
  const { NODE_ENV: _omit, ...reste } = process.env;
  mkdirSync(join(dossier, 'donnees'), { recursive: true });
  const enfant = lancerGroupe('npm', ['start'], {
    cwd: dossier,
    env: {
      ...reste,
      NODE_ENV: 'production',
      JWT_SECRET: 'a'.repeat(48),
      HUMALIS_ADMIN_EMAIL: ADMIN,
      HUMALIS_ADMIN_MOT_DE_PASSE: MOT_DE_PASSE,
      HUMALIS_LIMITE_API: '1000000',
      HUMALIS_LIMITE_CONNEXION: '1000000',
      HUMALIS_ADRESSE_SITE: 'https://site.essai.test',
      DATABASE_URL: '',
      HUMALIS_BASE: '',
      ...env,
      PORT: String(port),
    },
  });
  await attendrePret(enfant, 'npm start z9-6');
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 200; i++) {
    if (await fetch(base + '/sante').then((r) => r.ok, () => false)) break;
    await pause(100);
  }
  return { base, enfant };
}

describe('R400-Z9-6 : défauts du pack @astratra/saas-kit (2.2.0)', { timeout: 120_000 }, () => {
  let smtp: Awaited<ReturnType<typeof fauxSmtp>>;
  let enfant: ReturnType<typeof spawn>;
  let base = '';

  beforeAll(async () => {
    const dossier = preparerServeur(PROGRAMME, 'z9-6-astratra');
    smtp = await fauxSmtp();
    const [port] = await portsLibres(1);
    const lance = await demarrerNpmStart(dossier, envEmails(smtp), port!);
    base = lance.base;
    enfant = lance.enfant;
  }, 120_000);

  afterAll(async () => {
    await arreterGroupe(enfant);
    await smtp?.fermer();
    await toutArreter();
  });

  it('GET /auth/me, GET /users et GET /settings posent « Cache-Control: no-store » (@astratra/saas-kit)', async () => {
    const admin = await connecter(base, ADMIN);
    const me = await requete(base, 'GET', '/auth/me', { cookie: admin.cookie });
    const users = await requete(base, 'GET', '/users', { cookie: admin.cookie });
    const settings = await requete(base, 'GET', '/settings', { cookie: admin.cookie });
    expect(me.s).toBe(200);
    expect(users.s).toBe(200);
    expect(settings.s).toBe(200);
    expect(String(me.h.get('cache-control') ?? '')).toContain('no-store');
    expect(String(users.h.get('cache-control') ?? '')).toContain('no-store');
    expect(String(settings.h.get('cache-control') ?? '')).toContain('no-store');
  });

  it('POST /auth/login renouvelle le cookie double-submit astratra_csrf posé avant connexion (@astratra/saas-kit)', async () => {
    const fixe = 'f'.repeat(64);
    const login = await fetch(base + '/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: `astratra_csrf=${fixe}` },
      body: JSON.stringify({ email: ADMIN, password: MOT_DE_PASSE }),
    });
    expect(login.status).toBe(200);
    const setCookies = login.headers.getSetCookie();
    const csrfRotation = setCookies.find((c) => c.startsWith('astratra_csrf='));
    expect(csrfRotation).toBeDefined();
    expect(csrfRotation).not.toContain(fixe);
  });
});
