import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { compilerEtChargerServeur, ecouterLocal } from './aide-serveur.js';

// Un vrai serveur démarre ici : cinq secondes ne suffisent pas toujours sur une machine occupée.
vi.setConfig({ testTimeout: 60_000 });

const PROGRAMME = `serveur "clinique" :
    donnee bulletin :
        resume : texte
        note_privee : texte

    document "releve" de bulletin :
        titre "Relevé"
        texte "Note : {bulletin.note_privee}"

    route "bulletins" :
        connecte peut lire bulletin
        seul admin peut lire bulletin par identifiant
        seul admin peut modifier bulletin

    donnee facture :
        client : texte
        montant : nombre

    document "quittance" de facture :
        titre "Quittance"
        texte "Montant : {facture.montant}"

    route "factures" a l'adresse "/api/clients/:client/factures" :
        connecte peut lire facture
        seul admin peut modifier facture

    donnee dossier par boutique :
        secret : texte

    route "dossiers" a l'adresse "/api/boutiques/:boutique/dossiers" :
        connecte peut lire dossier
        seul admin peut modifier dossier

page "accueil" :
    variable b = []
    variable f = []
    variable d = []
    titre "Accueil"
    pour chaque elem dans b :
        bouton "BonB"
        quand l'utilisateur clique sur "BonB" :
            telecharger bon de bulletin de elem
    pour chaque elem dans f :
        bouton "BonF"
        quand l'utilisateur clique sur "BonF" :
            telecharger bon de facture de elem
    pour chaque elem dans d :
        bouton "BonD"
        quand l'utilisateur clique sur "BonD" :
            telecharger bon de dossier de elem
`;

describe('Droits par fiche et paramètres de chemin sur les bons et documents PDF', () => {
  let url = '';
  let fermer: () => Promise<void> = async () => {};
  let jetonMembre = '';
  let jetonAdmin = '';
  let idBulletin = '';
  let idFactureBob = '';
  let idDossierB = '';

  beforeAll(async () => {
    const construit = await compilerEtChargerServeur('droits-sous-routes', PROGRAMME);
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

    const mdp = 'Essai-Solide-2026!';
    const usersStore = createMemoryUsersStore();
    const hache = await hashPassword(mdp);
    await usersStore.create({ email: 'admin@exemple.test', role: 'admin', passwordHash: hache });
    await usersStore.create({ email: 'membre@exemple.test', role: 'utilisateur', boutique: 'boutique-a', passwordHash: hache });

    const bulletins = creerStockageMemoire();
    const factures = creerStockageMemoire();
    const dossiers = creerStockageMemoire();

    idBulletin = (await bulletins.creer({ resume: 'Public', notePrivee: 'Diagnostic réservé admin' })).id;
    idFactureBob = (await factures.creer({ client: 'bob', montant: 950 })).id;
    idDossierB = (await dossiers.creer({ boutique: 'boutique-b', secret: 'Secret boutique B' })).id;

    const app = creerServeur({
      jwtSecret: 'secret-de-test-tres-long-pour-les-sous-routes-2026',
      usersStore,
      stockages: { bulletin: bulletins, facture: factures, dossier: dossiers },
    });
    const ecoute = await ecouterLocal(app);
    url = ecoute.url;
    fermer = ecoute.fermer;

    const connexion = async (email: string) => {
      const res = await fetch(`${url}/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, password: mdp }),
      });
      expect(res.status).toBe(200);
      return ((await res.json()) as { data: { token: string } }).data.token;
    };
    jetonMembre = await connexion('membre@exemple.test');
    jetonAdmin = await connexion('admin@exemple.test');
  });

  afterAll(async () => {
    await fermer();
  });

  it('applique le droit par identifiant (lireUn) sur /:id/bon et /documents/<nom>/:id/bon', async () => {
    expect((await fetch(`${url}/api/bulletins/${idBulletin}`, { headers: { authorization: `Bearer ${jetonMembre}` } })).status).toBe(403);
    expect((await fetch(`${url}/api/bulletins/${idBulletin}/bon`, { headers: { authorization: `Bearer ${jetonMembre}` } })).status).toBe(403);
    expect((await fetch(`${url}/api/bulletins/documents/releve/${idBulletin}/bon`, { headers: { authorization: `Bearer ${jetonMembre}` } })).status).toBe(403);
    expect((await fetch(`${url}/api/bulletins/${idBulletin}/bon`, { headers: { authorization: `Bearer ${jetonAdmin}` } })).status).toBe(200);
  });

  it('vérifie la cohérence des paramètres de champ (:client) sur /:id/bon et /documents/<nom>/:id/bon', async () => {
    expect((await fetch(`${url}/api/clients/alice/factures/${idFactureBob}`, { headers: { authorization: `Bearer ${jetonMembre}` } })).status).toBe(404);
    expect((await fetch(`${url}/api/clients/alice/factures/${idFactureBob}/bon`, { headers: { authorization: `Bearer ${jetonMembre}` } })).status).toBe(404);
    expect((await fetch(`${url}/api/clients/alice/factures/documents/quittance/${idFactureBob}/bon`, { headers: { authorization: `Bearer ${jetonMembre}` } })).status).toBe(404);
    expect((await fetch(`${url}/api/clients/bob/factures/${idFactureBob}/bon`, { headers: { authorization: `Bearer ${jetonMembre}` } })).status).toBe(200);
  });

  it('vérifie la cohérence du paramètre de groupe (:boutique) sur /:id/bon', async () => {
    expect((await fetch(`${url}/api/boutiques/boutique-a/dossiers/${idDossierB}`, { headers: { authorization: `Bearer ${jetonAdmin}` } })).status).toBe(404);
    expect((await fetch(`${url}/api/boutiques/boutique-a/dossiers/${idDossierB}/bon`, { headers: { authorization: `Bearer ${jetonAdmin}` } })).status).toBe(404);
    expect((await fetch(`${url}/api/boutiques/boutique-b/dossiers/${idDossierB}/bon`, { headers: { authorization: `Bearer ${jetonAdmin}` } })).status).toBe(200);
  });
});
