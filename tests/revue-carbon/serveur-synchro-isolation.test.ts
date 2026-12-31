import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { compilerEtChargerServeur, ecouterLocal } from './aide-serveur.js';

// Un vrai serveur démarre ici : cinq secondes ne suffisent pas toujours sur une machine occupée.
vi.setConfig({ testTimeout: 60_000 });

const PROGRAMME = `serveur "commerce" :
    roles gerant et vendeur dans chaque boutique selon membre
    donnee boutique :
        nom : texte
    donnee membre par boutique :
        compte : texte
        role : texte
    donnee note par boutique :
        texte : texte
    route "boutiques" :
        connecte peut creer boutique
        ses membres peuvent lire boutique
        seul gerant peut modifier boutique
    route "membres" :
        ses membres peuvent lire membre
        seul gerant peut modifier membre
    route "notes" :
        ses membres peuvent lire note
        seul gerant peut modifier note

donnee locale notes :
    texte : texte
    synchronisee avec "notes"

page "accueil" :
    titre "Accueil"
`;

describe('Isolation multi-organisations et rejeu de lot dans la synchronisation', () => {
  let url = '';
  let fermer: () => Promise<void> = async () => {};
  let jetonAlice = '';
  let jetonBob = '';
  let jetonCharlie = '';
  let boutiqueA1 = '';
  let noteA1 = '';
  let noteB1 = '';
  let noteB2 = '';

  beforeAll(async () => {
    const construit = await compilerEtChargerServeur('synchro-isolation', PROGRAMME);
    const { creerServeur } = await construit.importer<{ creerServeur: (o: Record<string, unknown>) => unknown }>('src/serveur.js');
    const { creerStockageMemoire } = await construit.importer<{ creerStockageMemoire: () => unknown }>('src/humalis/stockage.js');
    const { createMemoryUsersStore } = await construit.importer<{
      createMemoryUsersStore: () => { create: (u: Record<string, unknown>) => Promise<{ id: string }> };
    }>('../node_modules/@astratra/saas-kit/src/index.js');
    const { hashPassword } = await construit.importer<{ hashPassword: (p: string) => Promise<string> }>(
      '../node_modules/@astratra/security/src/index.js',
    );

    const mdp = 'Essai-Solide-2026!';
    const hache = await hashPassword(mdp);
    const usersStore = createMemoryUsersStore();
    await usersStore.create({ email: 'alice@exemple.test', role: 'utilisateur', passwordHash: hache });
    await usersStore.create({ email: 'bob@exemple.test', role: 'utilisateur', passwordHash: hache });
    await usersStore.create({ email: 'charlie@exemple.test', role: 'utilisateur', passwordHash: hache });

    const app = creerServeur({
      jwtSecret: 'secret-de-test-tres-long-pour-la-synchro-2026',
      usersStore,
      stockages: {
        boutique: creerStockageMemoire(),
        membre: creerStockageMemoire(),
        note: creerStockageMemoire(),
      },
    });
    const ecoute = await ecouterLocal(app);
    url = ecoute.url;
    fermer = ecoute.fermer;

    const connecter = async (email: string) => {
      const res = await fetch(`${url}/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, password: mdp }),
      });
      expect(res.status).toBe(200);
      return ((await res.json()) as { data: { token: string } }).data.token;
    };
    jetonAlice = await connecter('alice@exemple.test');
    jetonBob = await connecter('bob@exemple.test');
    jetonCharlie = await connecter('charlie@exemple.test');

    const poster = async (jeton: string, chemin: string, corps: unknown) => {
      const res = await fetch(`${url}${chemin}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${jeton}` },
        body: JSON.stringify(corps),
      });
      expect(res.status).toBe(201);
      return (await res.json()) as { id: string };
    };

    // Alice appartient à 2 boutiques (A1 et A2).
    boutiqueA1 = (await poster(jetonAlice, '/api/boutiques', { nom: 'A1' })).id;
    await poster(jetonAlice, '/api/boutiques', { nom: 'A2' });
    noteA1 = (await poster(jetonAlice, '/api/notes', { boutique: boutiqueA1, texte: 'Note A1' })).id;

    // Bob a sa propre boutique privée B, crée deux notes et en supprime une.
    const boutiqueB = (await poster(jetonBob, '/api/boutiques', { nom: 'B' })).id;
    noteB1 = (await poster(jetonBob, '/api/notes', { boutique: boutiqueB, texte: 'Privée B1' })).id;
    noteB2 = (await poster(jetonBob, '/api/notes', { boutique: boutiqueB, texte: 'Privée B2' })).id;
    const suppr = await fetch(`${url}/api/notes/${noteB2}`, {
      method: 'DELETE',
      headers: { authorization: `Bearer ${jetonBob}` },
    });
    expect(suppr.status).toBe(204);
  });

  afterAll(async () => {
    await fermer();
  });

  it('ne divulgue aucun identifiant ni pierre tombale d’une autre boutique à un compte sans boutique ou multi-boutiques', async () => {
    // Charlie (0 boutique) ne doit recevoir aucune fiche ni pierre tombale de A ou B.
    const resCharlie = await fetch(`${url}/api/notes/synchro?depuis=0`, {
      headers: { authorization: `Bearer ${jetonCharlie}` },
    });
    expect(resCharlie.status).toBe(200);
    const corpsCharlie = (await resCharlie.json()) as { changements: { id: string }[] };
    expect(corpsCharlie.changements).toEqual([]);

    // Alice (2 boutiques A1 et A2) ne doit voir que noteA1, jamais noteB1 ni noteB2.
    const resAlice = await fetch(`${url}/api/notes/synchro?depuis=0`, {
      headers: { authorization: `Bearer ${jetonAlice}` },
    });
    expect(resAlice.status).toBe(200);
    const corpsAlice = (await resAlice.json()) as { changements: { id: string }[] };
    const idsAlice = corpsAlice.changements.map((c) => c.id);
    expect(idsAlice).toContain(noteA1);
    expect(idsAlice).not.toContain(noteB1);
    expect(idsAlice).not.toContain(noteB2);
  });

  it('accepte un lot de plusieurs créations dans POST /synchro même lorsque le client joint Idempotency-Key', async () => {
    const op = () => randomUUID().replaceAll('-', '');
    const res = await fetch(`${url}/api/notes/synchro`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${jetonAlice}`,
        'idempotency-key': 'lot-synchro-' + op(),
      },
      body: JSON.stringify({
        heure: Date.now(),
        envois: [
          { operation: op(), id: randomUUID(), modifieLe: Date.now(), valeurs: { boutique: boutiqueA1, texte: 'Lot 1' } },
          { operation: op(), id: randomUUID(), modifieLe: Date.now(), valeurs: { boutique: boutiqueA1, texte: 'Lot 2' } },
        ],
      }),
    });
    expect(res.status).toBe(200);
    const corps = (await res.json()) as { resultats: { etat: string }[] };
    expect(corps.resultats.map((r) => r.etat)).toEqual(['applique', 'applique']);
  });
});
