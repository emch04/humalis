import { describe, expect, it } from 'vitest';
import { compiler } from '../../src/compilateur.js';
import { genererProjetServeur } from '../../src/cibles/serveur/projet.js';
import { compilerEtChargerServeur, ecouterLocal, extraireCookies } from './aide-serveur.js';

const PROGRAMME_MULTI_ORG = `serveur "reseau" :
    roles : gerant, vendeur
    ia

    donnee commande par boutique :
        client_nom : texte
        montant : nombre
        statut : texte au depart "ouverte"

    donnee bulletin :
        resume : texte
        detail_confidentiel : texte

    route "commandes" :
        connecte peut lire commande
        connecte peut creer commande
        connecte peut faire "rembourser" sur commande :
            changer commande.statut par "remboursee"

    route "bulletins" :
        connecte peut lire bulletin
        seul admin peut lire bulletin par identifiant

    agent "conseiller" :
        consignes "Tu aides les équipes en boutique."
        peut lire commande
        peut lire bulletin
        peut faire "rembourser" sur commande avec accord de gerant
        au plus 5 etapes

    route "aide" :
        connecte peut parler a agent "conseiller"
`;

const PROGRAMME_PAR_ID_SEUL = `serveur "secrets" :
    ia

    donnee jeton_secret :
        valeur : texte

    route "jetons" :
        connecte peut lire jeton_secret par identifiant

    agent "lecteur" :
        consignes "Tu vérifies un jeton par son identifiant."
        peut lire jeton_secret
        au plus 3 etapes

    route "aide" :
        connecte peut parler a agent "lecteur"

    route "outils" :
        agent externe connecte peut lire jeton_secret
`;

const PROGRAMME_MCP_AUTONOME = `serveur "reseau_mcp" :
    roles : gerant, vendeur

    donnee commande par boutique :
        montant : nombre
        statut : texte au depart "ouverte"

    route "commandes" :
        connecte peut lire commande
        connecte peut creer commande
        connecte peut faire "rembourser" sur commande :
            changer commande.statut par "remboursee"

    route "outils" :
        agent externe connecte peut lire commande
        agent externe connecte peut faire "rembourser" sur commande avec accord de gerant
        agent externe connecte peut faire "annuler" sur commande avec accord
`;

async function ouvrirSession(baseUrl: string, email: string, password: string): Promise<{ cookie: string; csrf: string; jeton: string }> {
  const amorce = await fetch(`${baseUrl}/auth/me`);
  const init = extraireCookies(amorce);
  const res = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      cookie: init.cookie,
      'x-csrf-token': init.csrf,
    },
    body: JSON.stringify({ email, password }),
  });
  expect(res.status).toBe(200);
  const cookies = extraireCookies(res);
  const corps = (await res.json()) as { data?: { accessToken?: string }; accessToken?: string };
  return {
    cookie: cookies.cookie,
    csrf: cookies.csrf,
    jeton: corps.data?.accessToken ?? corps.accessToken ?? '',
  };
}

describe('C24 — Isolation inter-organisations des accords d’agents/MCP et respect de « par identifiant » sur les outils lire', () => {
  it('empêche le gérant d’une boutique B de voir ou d’approuver une demande d’accord de la boutique A, et bloque lire par identifiant non autorisé', async () => {
    const cibleId = { commandeA: '', bulletin1: '', mode: 'rembourser' as 'rembourser' | 'lire_bulletin_id' };
    const iaSimulee = async (requete: { messages: Array<{ role: string }> }) => {
      const dejaOutil = requete.messages.some((m) => m.role === 'tool');
      if (dejaOutil) return { text: 'Terminé.', toolCalls: [] };
      if (cibleId.mode === 'rembourser') {
        return {
          text: null,
          toolCalls: [{ id: 'c1', name: 'faire_rembourser_commande', args: { id: cibleId.commandeA } }],
        };
      }
      return {
        text: null,
        toolCalls: [{ id: 'c2', name: 'lire_bulletin', args: { id: cibleId.bulletin1 } }],
      };
    };

    const construit = await compilerEtChargerServeur('c24-multi-org', PROGRAMME_MULTI_ORG);
    const { creerServeur } = await construit.importer<{ creerServeur: (o: Record<string, unknown>) => unknown }>('src/serveur.js');
    const { creerStockageMemoire } = await construit.importer<{
      creerStockageMemoire: () => { creer: (v: Record<string, unknown>) => Promise<{ id: string }>; trouver: (id: string) => Promise<Record<string, unknown> | null> };
    }>('src/humalis/stockage.js');
    const { createMemoryUsersStore } = await construit.importer<{
      createMemoryUsersStore: () => { create: (u: Record<string, unknown>) => Promise<{ id: string }> };
    }>('../node_modules/@astratra/saas-kit/src/index.js');
    const { hashPassword } = await construit.importer<{ hashPassword: (p: string) => Promise<string> }>(
      '../node_modules/@astratra/security/src/index.js',
    );

    const mdp = 'MotDePasse-2026-Sur!';
    const hache = await hashPassword(mdp);
    const usersStore = createMemoryUsersStore();
    await usersStore.create({ email: 'vendeur-a@exemple.test', role: 'vendeur', boutique: 'boutique-a', passwordHash: hache });
    await usersStore.create({ email: 'gerant-a@exemple.test', role: 'gerant', boutique: 'boutique-a', passwordHash: hache });
    await usersStore.create({ email: 'gerant-b@exemple.test', role: 'gerant', boutique: 'boutique-b', passwordHash: hache });

    await usersStore.create({ email: 'client@exemple.test', role: 'utilisateur', passwordHash: hache });

    const commandes = creerStockageMemoire();
    const bulletins = creerStockageMemoire();
    const cmdA = await commandes.creer({ clientNom: 'Alice Confidentiel A', montant: 950, statut: 'ouverte', boutique: 'boutique-a' });
    const bul1 = await bulletins.creer({ resume: 'Public', detailConfidentiel: 'SALAIRE_SECRET_9999' });
    cibleId.commandeA = cmdA.id;
    cibleId.bulletin1 = bul1.id;

    const app = creerServeur({
      jwtSecret: 'secret-jwt-de-test-tres-long-pour-revue-carbon-2026',
      usersStore,
      stockages: { commande: commandes, bulletin: bulletins },
      iaSimulee,
    });
    const srv = await ecouterLocal(app);
    try {
      const sVendeurA = await ouvrirSession(srv.url, 'vendeur-a@exemple.test', mdp);
      const sGerantA = await ouvrirSession(srv.url, 'gerant-a@exemple.test', mdp);
      const sGerantB = await ouvrirSession(srv.url, 'gerant-b@exemple.test', mdp);

      // 1) vendeurA (boutique A) demande un remboursement soumis à « avec accord de gerant ».
      cibleId.mode = 'rembourser';
      const parler = await fetch(`${srv.url}/api/aide`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: sVendeurA.cookie,
          'x-csrf-token': sVendeurA.csrf,
        },
        body: JSON.stringify({ message: 'Rembourse la commande.' }),
      });
      expect(parler.status).toBe(200);
      const flux = await parler.text();
      const ligneAccord = flux
        .split('\n')
        .filter((l) => l.startsWith('data: '))
        .map((l) => JSON.parse(l.slice(6)) as { accord?: { id: string } })
        .find((x) => x.accord);
      expect(ligneAccord?.accord?.id).toBeTruthy();
      const accordId = ligneAccord!.accord!.id;

      // 2) Le gérant de la boutique B (concurrente) NE DOIT NI VOIR NI POUVOIR APPROUVER l'accord de la boutique A !
      const listeB = await fetch(`${srv.url}/auth/agents/accords`, { headers: { cookie: sGerantB.cookie } });
      expect(listeB.status).toBe(200);
      expect(await listeB.json()).toEqual([]);

      const approuverParB = await fetch(`${srv.url}/auth/agents/accords/${accordId}`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: sGerantB.cookie,
          'x-csrf-token': sGerantB.csrf,
        },
        body: JSON.stringify({ decision: 'approuver' }),
      });
      expect(approuverParB.status).toBe(403);
      expect((await commandes.trouver(cmdA.id))?.statut).toBe('ouverte');

      // 3) Le gérant de la boutique A (même organisation) voit l'accord et peut l'approuver.
      const listeA = await fetch(`${srv.url}/auth/agents/accords`, { headers: { cookie: sGerantA.cookie } });
      expect(listeA.status).toBe(200);
      const accordsA = (await listeA.json()) as Array<{ id: string }>;
      expect(accordsA.map((a) => a.id)).toEqual([accordId]);

      const approuverParA = await fetch(`${srv.url}/auth/agents/accords/${accordId}`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: sGerantA.cookie,
          'x-csrf-token': sGerantA.csrf,
        },
        body: JSON.stringify({ decision: 'approuver' }),
      });
      expect(approuverParA.status).toBe(200);
      expect((await commandes.trouver(cmdA.id))?.statut).toBe('remboursee');

      // 3 bis) Une personne sans boutique (un client, le siège) : sa demande suit la boutique de la fiche visée. Le gérant de cette
      // boutique la voit et la tranche, celui de l'autre non.
      const sClient = await ouvrirSession(srv.url, 'client@exemple.test', mdp);
      const cmdA2 = await commandes.creer({ clientNom: 'Client sans boutique', montant: 10, statut: 'ouverte', boutique: 'boutique-a' });
      cibleId.commandeA = cmdA2.id;
      const demandeClient = await fetch(`${srv.url}/api/aide`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: sClient.cookie, 'x-csrf-token': sClient.csrf },
        body: JSON.stringify({ message: 'Rembourse-moi.' }),
      });
      await demandeClient.text();
      const vus = async (s: { cookie: string }) => ((await (await fetch(`${srv.url}/auth/agents/accords`, { headers: { cookie: s.cookie } })).json()) as unknown[]).length;
      expect(await vus(sGerantB)).toBe(0);
      expect(await vus(sGerantA)).toBe(1);
      cibleId.commandeA = cmdA.id;

      // 4) Outil lire_bulletin({ id: bul1.id }) : la route n'autorise que « seul admin peut lire bulletin par identifiant ».
      cibleId.mode = 'lire_bulletin_id';
      const parlerBulletin = await fetch(`${srv.url}/api/aide`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: sVendeurA.cookie,
          'x-csrf-token': sVendeurA.csrf,
        },
        body: JSON.stringify({ message: 'Lis le bulletin précis.' }),
      });
      const fluxBulletin = await parlerBulletin.text();
      expect(fluxBulletin).not.toContain('SALAIRE_SECRET_9999');
      const etapeLecture = fluxBulletin
        .split('\n')
        .filter((l) => l.startsWith('data: '))
        .map((l) => JSON.parse(l.slice(6)) as { etape?: { statut: string } })
        .find((x) => x.etape)?.etape;
      expect(etapeLecture?.statut).toBe('refus');
    } finally {
      await srv.fermer();
    }
  }, 60_000);

  it('compile sans erreur une route « par identifiant » seule et refuse le listage global sans id dans l’outil lire', async () => {
    // Avant correction, genererProjetServeur levait TypeError: Cannot read properties of undefined (reading 'adresse').
    const { application, diagnostics } = compiler(PROGRAMME_PAR_ID_SEUL);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(() => genererProjetServeur(application!.serveurs[0]!, { nom: 'secrets', source: 'secrets.humalis' })).not.toThrow();

    let appelSansId = true;
    let idConnu = '';
    const iaSimulee = async (requete: { messages: Array<{ role: string }> }) => {
      if (requete.messages.some((m) => m.role === 'tool')) return { text: 'Fait.', toolCalls: [] };
      return {
        text: null,
        toolCalls: [{ id: 'j1', name: 'lire_jeton_secret', args: appelSansId ? {} : { id: idConnu } }],
      };
    };

    const construit = await compilerEtChargerServeur('c24-par-id', PROGRAMME_PAR_ID_SEUL);
    const { creerServeur } = await construit.importer<{ creerServeur: (o: Record<string, unknown>) => unknown }>('src/serveur.js');
    const { creerStockageMemoire } = await construit.importer<{
      creerStockageMemoire: () => { creer: (v: Record<string, unknown>) => Promise<{ id: string }> };
    }>('src/humalis/stockage.js');
    const { createMemoryUsersStore } = await construit.importer<{
      createMemoryUsersStore: () => { create: (u: Record<string, unknown>) => Promise<{ id: string }> };
    }>('../node_modules/@astratra/saas-kit/src/index.js');
    const { hashPassword } = await construit.importer<{ hashPassword: (p: string) => Promise<string> }>(
      '../node_modules/@astratra/security/src/index.js',
    );

    const mdp = 'MotDePasse-2026-Sur!';
    const usersStore = createMemoryUsersStore();
    await usersStore.create({ email: 'alice@exemple.test', role: 'utilisateur', passwordHash: await hashPassword(mdp) });
    const jetons = creerStockageMemoire();
    const cree = await jetons.creer({ valeur: 'JETON_ULTRA_SECRET_777' });
    idConnu = cree.id;

    const app = creerServeur({
      jwtSecret: 'secret-jwt-de-test-tres-long-pour-revue-carbon-2026',
      usersStore,
      stockages: { jetonSecret: jetons },
      iaSimulee,
    });
    const srv = await ecouterLocal(app);
    try {
      const sAlice = await ouvrirSession(srv.url, 'alice@exemple.test', mdp);

      // 1) Listage sans id interdit (droits.lire === null)
      appelSansId = true;
      const rListe = await fetch(`${srv.url}/api/aide`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: sAlice.cookie, 'x-csrf-token': sAlice.csrf },
        body: JSON.stringify({ message: 'Liste tous les jetons.' }),
      });
      const texteListe = await rListe.text();
      expect(texteListe).not.toContain('JETON_ULTRA_SECRET_777');

      // 2) Lecture avec l'id exact autorisée (droits.lireUn === 'connecte')
      appelSansId = false;
      const rUn = await fetch(`${srv.url}/api/aide`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: sAlice.cookie, 'x-csrf-token': sAlice.csrf },
        body: JSON.stringify({ message: 'Vérifie mon jeton.' }),
      });
      const texteUn = await rUn.text();
      expect(texteUn).toContain('JETON_ULTRA_SECRET_777');
    } finally {
      await srv.fermer();
    }
  }, 60_000);

  it('isole aussi par organisation et filtre ?pour=moi / expirations dans la file d’accords MCP autonome', async () => {
    const { application, diagnostics } = compiler(PROGRAMME_MCP_AUTONOME.replace('        agent externe connecte peut faire "annuler" sur commande avec accord\n', ''));
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const construit = await compilerEtChargerServeur(
      'c24-mcp-autonome',
      PROGRAMME_MCP_AUTONOME.replace('        agent externe connecte peut faire "annuler" sur commande avec accord\n', ''),
    );
    const { creerServeurMcp } = await construit.importer<{
      creerServeurMcp: (o: Record<string, unknown>) => {
        routeListerAccords: (req: unknown, res: unknown, next: (e?: unknown) => void) => Promise<void>;
        routeTrancherAccord: (req: unknown, res: unknown, next: (e?: unknown) => void) => Promise<void>;
      };
    }>('src/humalis/mcp.js');
    const { createMemoryApprovalStore } = await construit.importer<{
      createMemoryApprovalStore: () => {
        create: (a: Record<string, unknown>) => Promise<unknown>;
      };
    }>('../node_modules/@astratra/agent/src/index.js');
    const { createMemoryUsersStore } = await construit.importer<{
      createMemoryUsersStore: () => { create: (u: Record<string, unknown>) => Promise<{ id: string }> };
    }>('../node_modules/@astratra/saas-kit/src/index.js');

    const usersStore = createMemoryUsersStore();
    const vendeurA = await usersStore.create({ email: 'va@x.test', role: 'vendeur', boutique: 'boutique-a', passwordHash: 'x' });
    const gerantB = await usersStore.create({ email: 'gb@x.test', role: 'gerant', boutique: 'boutique-b', passwordHash: 'x' });
    const admin = await usersStore.create({ email: 'admin@x.test', role: 'admin', passwordHash: 'x' });
    const magasinAccords = createMemoryApprovalStore();
    let horloge = 1_700_000_000_000;

    let executee = false;
    const mcp = creerServeurMcp({
      nomServeur: 'reseau_mcp',
      champsDeGroupe: ['boutique'],
      routes: {
        outils: {
          adresse: 'outils',
          outils: [
            {
              genre: 'faire',
              action: 'rembourser',
              donnee: 'commande',
              qui: 'connecte',
              quiAction: 'connecte',
              accord: 'gerant',
              executer: async () => {
                executee = true;
                return { ok: true };
              },
            },
          ],
        },
      },
      usersStore,
      revocations: { isRevoked: async () => false, isRevokedForUser: async () => false },
      secretSessions: 'secret-jwt-de-test-tres-long-pour-revue-carbon-2026',
      magasinAccords,
      maintenant: () => horloge,
    });

    // Deux accords en base : un actif pour boutique-a (avec accord de gerant), et un personnel (roleRequis: null) pour vendeurA.
    await magasinAccords.create({
      id: 'acc-org-a',
      type: 'mcp:outils:rembourser:commande',
      status: 'pending',
      input: { id: 'cmd-1', parametres: {} },
      requestedBy: vendeurA.id,
      createdAt: horloge,
      expiresAt: horloge + 60_000,
      meta: {
        agent: 'mcp:outils',
        conversationId: '',
        compteId: vendeurA.id,
        roleRequis: 'gerant',
        donnee: 'commande',
        action: 'rembourser',
        cible: 'cmd-1',
        qui: 'connecte',
        groupes: { boutique: 'boutique-a' },
      },
    });
    await magasinAccords.create({
      id: 'acc-perso-a',
      type: 'mcp:outils:rembourser:commande',
      status: 'pending',
      input: { id: 'cmd-2', parametres: {} },
      requestedBy: vendeurA.id,
      createdAt: horloge,
      expiresAt: horloge + 60_000,
      meta: {
        agent: 'mcp:outils',
        conversationId: '',
        compteId: vendeurA.id,
        roleRequis: null,
        donnee: 'commande',
        action: 'rembourser',
        cible: 'cmd-2',
        qui: 'connecte',
        groupes: { boutique: 'boutique-a' },
      },
    });

    const appelerListe = async (user: Record<string, unknown>, pourMoi = false) => {
      let rendu: unknown;
      await mcp.routeListerAccords(
        { user, query: pourMoi ? { pour: 'moi' } : {} },
        { set: () => undefined, json: (v: unknown) => { rendu = v; } },
        (e) => { if (e) throw e; },
      );
      return rendu as Array<{ id: string }>;
    };
    const appelerDecision = async (id: string, user: Record<string, unknown>) => {
      let code = 200;
      let rendu: unknown;
      const res = {
        status(c: number) { code = c; return res; },
        json(v: unknown) { rendu = v; return res; },
      };
      await mcp.routeTrancherAccord(
        { user, params: { id }, body: { decision: 'approuver' } },
        res,
        (e) => { if (e) throw e; },
      );
      return { code, rendu };
    };

    // 1) Le gérant de boutique-b ne voit rien et est refusé en 403 s'il tente d'approuver acc-org-a.
    expect(await appelerListe({ id: gerantB.id, role: 'gerant', boutique: 'boutique-b' })).toEqual([]);
    const tentativeB = await appelerDecision('acc-org-a', { id: gerantB.id, role: 'gerant', boutique: 'boutique-b' });
    expect(tentativeB.code).toBe(403);
    expect(executee).toBe(false);

    // 2) Sur ?pour=moi, l'admin ne reçoit PAS acc-perso-a (qu'il ne peut pas décider car lié personnellement à vendeurA).
    const listeAdminPourMoi = await appelerListe({ id: admin.id, role: 'admin' }, true);
    expect(listeAdminPourMoi.map((a) => a.id)).toEqual(['acc-org-a']);

    // 2 bis) Une personne sans boutique voit et tranche sa propre demande.
    const client = await usersStore.create({ email: 'c@x.test', role: 'utilisateur', passwordHash: 'x' });
    await magasinAccords.create({
      id: 'acc-client', type: 'mcp:outils:rembourser:commande', status: 'pending', input: { id: 'cmd-3', parametres: {} },
      requestedBy: client.id, createdAt: horloge, expiresAt: horloge + 60_000,
      meta: { agent: 'mcp:outils', conversationId: '', compteId: client.id, roleRequis: null, donnee: 'commande', action: 'rembourser', cible: 'cmd-3', qui: 'connecte', groupes: { boutique: '' } },
    });
    expect((await appelerListe({ id: client.id, role: 'utilisateur' })).map((a) => a.id)).toEqual(['acc-client']);
    expect((await appelerListe({ id: gerantB.id, role: 'gerant', boutique: 'boutique-b' }))).toEqual([]);
    expect((await appelerDecision('acc-client', { id: client.id, role: 'utilisateur' })).code).toBe(200);

    // 3) Une fois expirés, les accords disparaissent de ?pour=moi.
    horloge += 120_000;
    expect(await appelerListe({ id: admin.id, role: 'admin' }, true)).toEqual([]);
  }, 60_000);
});
