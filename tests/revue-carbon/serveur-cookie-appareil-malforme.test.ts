import { describe, expect, it, vi } from 'vitest';
import { compiler } from '../../src/compilateur.js';
import { ServeurMemoire } from '../../src/machine/serveur/serveur.js';
import { compilerEtChargerServeur, ecouterLocal, extraireCookies } from './aide-serveur.js';

// Un vrai serveur démarre ici : cinq secondes ne suffisent pas toujours sur une machine occupée.
vi.setConfig({ testTimeout: 60_000 });

const SOURCE = `serveur "coffre" :
    double authentification par application
    appareils de confiance pendant 30 jours

    donnee secret :
        texte : texte

    route "secrets" :
        connecte peut lire secret

page "accueil" :
    titre "Accueil"
`;

function decoderBase32(base32: string): Buffer {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const c of base32) bits += alphabet.indexOf(c).toString(2).padStart(5, '0');
  return Buffer.from((bits.match(/.{8}/g) ?? []).map((o) => parseInt(o, 2)));
}

describe('C8 — un cookie humalis_appareil ou un en-tête Cookie mal encodé ne casse pas la connexion 2FA en HTTP 500', () => {
  it('ignore un cookie humalis_appareil malformé (%) et renvoie proprement la deuxième étape (200)', async () => {
    const construit = await compilerEtChargerServeur('cookie-appareil', SOURCE);
    const modServeur = await construit.importer<{ creerServeur: (o?: Record<string, unknown>) => unknown }>('src/serveur.js');
    const modSecurite = await construit.importer<{
      creerMagasinSecuriteMemoire: () => unknown;
      codeDuPas: (s: Buffer, pas: number) => string;
    }>('src/humalis/securite.js');
    const { createMemoryUsersStore } = await construit.importer<{
      createMemoryUsersStore: () => { create: (u: Record<string, unknown>) => Promise<{ id: string }> };
    }>('../node_modules/@astratra/saas-kit/src/index.js');
    const { hashPassword } = await construit.importer<{ hashPassword: (p: string) => Promise<string> }>(
      '../node_modules/@astratra/security/src/index.js',
    );

    const motDePasse = 'Solide-MotDePasse-2026!';
    const usersStore = createMemoryUsersStore();
    await usersStore.create({
      email: 'alice@exemple.test',
      role: 'user',
      passwordHash: await hashPassword(motDePasse),
    });

    const ancienneCle = process.env.ENCRYPTION_KEY;
    process.env.ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64');
    const maintenant = { v: Date.now() };
    const app = modServeur.creerServeur({
      jwtSecret: 'secret-jwt-de-test-tres-long-pour-cookie-appareil-2026',
      usersStore,
      magasinSecurite: modSecurite.creerMagasinSecuriteMemoire(),
      horlogeSecurite: () => maintenant.v,
    });
    const { url, fermer } = await ecouterLocal(app);
    try {
      const connexion = await fetch(url + '/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'alice@exemple.test', password: motDePasse }),
      });
      expect(connexion.status).toBe(200);
      const { cookie, csrf } = extraireCookies(connexion);

      const act = await fetch(url + '/auth/double/activer', {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie, 'x-csrf-token': csrf },
        body: JSON.stringify({ motDePasse }),
      });
      expect(act.status).toBe(200);
      const corpsAct = (await act.json()) as { secret: string };
      const secret = decoderBase32(corpsAct.secret);
      const code = modSecurite.codeDuPas(secret, Math.floor(maintenant.v / 30000));

      const conf = await fetch(url + '/auth/double/confirmer', {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie, 'x-csrf-token': csrf },
        body: JSON.stringify({ code }),
      });
      expect(conf.status).toBe(200);

      // Un sous-domaine voisin ou un client envoie un cookie humalis_appareil mal encodé ('%E0%A4%A').
      const login = await fetch(url + '/auth/login', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: 'humalis_appareil=%E0%A4%A; autre=%',
        },
        body: JSON.stringify({ email: 'alice@exemple.test', password: motDePasse }),
      });
      expect(login.status).toBe(200);
      const corpsLogin = (await login.json()) as { data?: { etape?: string; jeton?: string } };
      expect(corpsLogin.data?.etape).toBe('code');
      expect(typeof corpsLogin.data?.jeton).toBe('string');
    } finally {
      if (ancienneCle === undefined) delete process.env.ENCRYPTION_KEY;
      else process.env.ENCRYPTION_KEY = ancienneCle;
      await fermer();
    }
  });

  it('ServeurMemoire ignore aussi un cookie mal encodé sans lever URIError', async () => {
    const { application } = compiler(SOURCE);
    const machine = new ServeurMemoire(application!.serveurs[0]!, { adresse: 'http://127.0.0.1:0' });
    const rep = await machine.traiter({
      methode: 'GET',
      chemin: '/api/secrets',
      requete: new URLSearchParams(),
      entetes: { cookie: 'humalis_appareil=%; astratra_token=%E0%A4%A' },
    });
    expect(rep.statut).toBe(401);
  });
});
