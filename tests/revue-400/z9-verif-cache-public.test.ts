// Vérification Z9 (piste 7 de Z7 écartée) — Vérifie qu'aucune lecture publique (« tout le monde peut lire »,
// routes pourVisiteur) avec « Cache-Control: public » (ou sans Cache-Control) ne dépend de la personne connectée.
//
// Rejouer :
//   NODE_PATH=<node_modules avec playwright> PLAYWRIGHT_BROWSERS_PATH=<cache playwright> TMPDIR=<tmp> HUMALIS_CACHE=<cache> npx vitest run tests/revue-400/z9-verif-cache-public.test.ts
import { mkdirSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { attendrePret, portsLibres } from '../aide-ports.js';
import { ADMIN, arreterGroupe, connecter, envEmails, fauxSmtp, inviter, lancerGroupe, MOT_DE_PASSE, pause, requete, toutArreter } from './aide.mjs';
import { preparerServeur } from './aide-essais.js';
import { programme } from './aide-z7.js';

const PROGRAMME = programme(
  'serveur "boutiques" :',
  '>roles gerant et client',
  '>invitations vers "accueil"',
  '>emails',
  '>donnee catalogue par boutique :',
  '>>titre : texte',
  '>donnee commande par compte :',
  '>>montant : nombre',
  '>discussion "support" entre client et gerant',
  '>route "catalogue" :',
  '>>tout le monde peut lire catalogue',
  '>>gerant peut modifier catalogue',
  '>route "commandes" :',
  '>>connecte peut lire et creer commande',
  '>>connecte peut modifier commande',
  '',
  'page "accueil" :',
  '>titre "Boutiques"',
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
      JWT_SECRET: 's'.repeat(48),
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
  await attendrePret(enfant, 'npm start z9-verif-cache-public');
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 200; i++) {
    if (await fetch(base + '/sante').then((r) => r.ok, () => false)) break;
    await pause(100);
  }
  return { base, enfant };
}

describe('Z9 — Vérifié sain : pas de Cache-Control: public sur une réponse dépendante de la personne', { timeout: 180_000 }, () => {
  let dossier: string;
  let smtp: Awaited<ReturnType<typeof fauxSmtp>>;
  let serveurBase: string;
  let enfant: ReturnType<typeof spawn>;
  let aliceCookie: string;
  let bobCookie: string;

  beforeAll(async () => {
    dossier = preparerServeur(PROGRAMME, 'z9-verif-cache');
    smtp = await fauxSmtp();
    const [port] = await portsLibres(1);
    const lance = await demarrerNpmStart(dossier, envEmails(smtp), port);
    serveurBase = lance.base;
    enfant = lance.enfant;

    const admin = await connecter(serveurBase, ADMIN);
    const alice = await inviter(serveurBase, smtp, admin.entetes, 'alice@essai.test', 'gerant', { boutique: 'alpha' });
    const bob = await inviter(serveurBase, smtp, admin.entetes, 'bob@essai.test', 'gerant', { boutique: 'beta' });
    const csrfA = /astratra_csrf=([^;]+)/.exec((await requete(serveurBase, 'GET', '/auth/me')).h.get('set-cookie') ?? '')![1];
    aliceCookie = `${alice.cookie}; astratra_csrf=${csrfA}`;
    bobCookie = `${bob.cookie}; astratra_csrf=${csrfA}`;
    await requete(serveurBase, 'POST', '/api/catalogue', { cookie: aliceCookie, 'x-csrf-token': csrfA }, { titre: 'Alpha-1' });
    await requete(serveurBase, 'POST', '/api/catalogue', { cookie: bobCookie, 'x-csrf-token': csrfA }, { titre: 'Beta-1' });
    await requete(serveurBase, 'POST', '/api/commandes', { cookie: aliceCookie, 'x-csrf-token': csrfA }, { montant: 42 });
  }, 180_000);

  afterAll(async () => {
    await arreterGroupe(enfant);
    await smtp?.fermer();
    await toutArreter();
  });

  it('une route « tout le monde peut lire » n’évalue pas la session : sa réponse est identique pour visiteur, Alice et Bob', async () => {
    const visiteur = await requete(serveurBase, 'GET', '/api/catalogue');
    const alice = await requete(serveurBase, 'GET', '/api/catalogue', { cookie: aliceCookie });
    const bob = await requete(serveurBase, 'GET', '/api/catalogue', { cookie: bobCookie });
    expect(visiteur.s).toBe(200);
    expect(visiteur.j).toEqual(alice.j);
    expect(alice.j).toEqual(bob.j);
    // La première réponse pose un cookie CSRF (private), la suivante sans Set-Cookie porte « public ».
    expect(String(visiteur.h.get('cache-control') ?? '')).toContain('private');
    expect(String(alice.h.get('cache-control') ?? '')).toContain('public');
  });

  it('toute route réservée et toute route pourVisiteur renvoie « no-store » (jamais public)', async () => {
    const cmdAlice = await requete(serveurBase, 'GET', '/api/commandes', { cookie: aliceCookie });
    expect(cmdAlice.s).toBe(200);
    expect(String(cmdAlice.h.get('cache-control') ?? '')).toBe('private, no-store');

    const msgsVisiteur = await requete(serveurBase, 'GET', '/api/discussions_support_messages/dernier');
    expect(msgsVisiteur.s).toBe(200);
    expect(String(msgsVisiteur.h.get('cache-control') ?? '')).toBe('no-store');

    const msgsAlice = await requete(serveurBase, 'GET', '/api/discussions_support_messages/dernier', { cookie: aliceCookie });
    expect(msgsAlice.s).toBe(200);
    expect(String(msgsAlice.h.get('cache-control') ?? '')).toBe('no-store');
  });
});
