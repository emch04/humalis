import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererOpenApi } from '../src/cibles/serveur/openapi.js';
import { limitesDesRoutes } from '../src/cibles/serveur/bornes.js';
import { camel } from '../src/cibles/web/noms.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { jouer } from './aide-serveur-produit.js';

describe('serveur — adresses exactes (morceau 1)', () => {
  it('compile route avec a l\'adresse et ses morceaux, y compris routes imbriquees sans conflit', () => {
    const source = `serveur "commerce" :
    roles gerant et vendeur
    donnee boutique :
        nom : texte
    donnee commande par boutique :
        total : nombre
    route "boutiques" a l'adresse "/shops" :
        seul gerant peut lire boutique
        seul gerant peut modifier boutique
    route "commandes" a l'adresse "/shops/:boutique/orders" :
        seuls gerant et vendeur peuvent lire commande
        seul gerant peut modifier commande
`;
    const { application, diagnostics } = compiler(source);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const routes = application!.serveurs[0]!.routes;
    expect(routes[0]!.adresse).toBe('boutiques');
    expect(routes[0]!.chemin).toBe('/shops');
    expect(routes[1]!.adresse).toBe('commandes');
    expect(routes[1]!.chemin).toBe('/shops/:boutique/orders');
  });

  it('refuse une adresse mal formee ou un morceau inconnu avec la bonne ligne', () => {
    const sansBarre = `serveur "commerce" :
    donnee produit :
        nom : texte
    route "produits" a l'adresse "v1/produits" :
        tout le monde peut lire produit
`;
    const d1 = compiler(sansBarre).diagnostics.filter((d) => d.gravite === 'erreur');
    expect(d1.length).toBeGreaterThan(0);
    expect(d1[0]!.ligne).toBe(4);

    const paramInconnu = `serveur "commerce" :
    donnee commande par boutique :
        total : nombre
    route "commandes" a l'adresse "/shops/:magasin/orders" :
        connecte peut lire commande
`;
    const d2 = compiler(paramInconnu).diagnostics.filter((d) => d.gravite === 'erreur');
    expect(d2.some((d) => d.ligne === 4 && d.message.includes('magasin'))).toBe(true);

    const paramId = `serveur "commerce" :
    donnee commande :
        total : nombre
    route "commandes" a l'adresse "/shops/:id/orders" :
        connecte peut lire commande
`;
    const d3 = compiler(paramId).diagnostics.filter((d) => d.gravite === 'erreur');
    expect(d3.some((d) => d.ligne === 4 && d.message.includes(':id'))).toBe(true);

    const paramDouble = `serveur "commerce" :
    donnee commande par boutique :
        total : nombre
    route "commandes" a l'adresse "/shops/:boutique/sub/:boutique" :
        connecte peut lire commande
`;
    const d4 = compiler(paramDouble).diagnostics.filter((d) => d.gravite === 'erreur');
    expect(d4.some((d) => d.ligne === 4 && d.message.includes('boutique'))).toBe(true);

    const traversee = `serveur "commerce" :
    donnee produit :
        nom : texte
    route "produits" a l'adresse "/v1/../produits" :
        tout le monde peut lire produit
`;
    const d5 = compiler(traversee).diagnostics.filter((d) => d.gravite === 'erreur');
    expect(d5.some((d) => d.ligne === 4)).toBe(true);
  });

  it('la même route écrite deux fois : un seul message ; deux noms à la même adresse : elles se recouvrent', () => {
    const deux = (premiere: string, seconde: string) => compiler(`serveur "commerce" :
    donnee produit :
        nom : texte
    donnee article :
        titre : texte
    route ${premiere} :
        tout le monde peut lire produit
    route ${seconde} :
        tout le monde peut lire article
`).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => [d.ligne, d.message]);
    expect(deux('"produits"', '"produits"')).toEqual([[8, expect.stringContaining('est déjà déclarée (ligne 6)')]]);
    expect(deux('"produits" a l\'adresse "/v1/p"', '"produits" a l\'adresse "/v1/p"')).toEqual([[8, expect.stringContaining('est déjà déclarée')]]);
    expect(deux('"produits" a l\'adresse "/v1/p"', '"articles" a l\'adresse "/v1/p"')).toEqual([[8, expect.stringContaining('recouvre celle de route "produits"')]]);
    expect(deux('"produits" a l\'adresse "/v1/:nom"', '"articles" a l\'adresse "/v1/a"')).toEqual([[8, expect.stringContaining('recouvre')]]);
    expect(deux('"produits"', '"articles"')).toEqual([]);
  });

  it('refuse deux adresses qui se recouvrent avec la ligne', () => {
    const paramEtFixe = `serveur "commerce" :
    donnee commande par boutique :
        total : nombre
    donnee promo :
        code : texte
    route "commandes" a l'adresse "/shops/:boutique/orders" :
        connecte peut lire commande
    route "promos" a l'adresse "/shops/paris/orders" :
        tout le monde peut lire promo
`;
    const d1 = compiler(paramEtFixe).diagnostics.filter((d) => d.gravite === 'erreur');
    expect(d1.some((d) => d.ligne === 8 && d.message.includes('recouvre'))).toBe(true);

    const deuxParams = `serveur "commerce" :
    donnee commande par boutique :
        total : nombre
    donnee facture par agence :
        montant : nombre
    route "commandes" a l'adresse "/entites/:boutique/docs" :
        connecte peut lire commande
    route "factures" a l'adresse "/entites/:agence/docs" :
        connecte peut lire facture
`;
    const d2 = compiler(deuxParams).diagnostics.filter((d) => d.gravite === 'erreur');
    expect(d2.some((d) => d.ligne === 8 && d.message.includes('recouvre'))).toBe(true);

    const defautEtPersonnalisee = `serveur "commerce" :
    donnee produit :
        nom : texte
    donnee article :
        titre : texte
    route "produits" :
        tout le monde peut lire produit
    route "articles" a l'adresse "/api/produits" :
        tout le monde peut lire article
`;
    const d3 = compiler(defautEtPersonnalisee).diagnostics.filter((d) => d.gravite === 'erreur');
    expect(d3.some((d) => d.ligne === 8)).toBe(true);

    const elementEtFixe = `serveur "commerce" :
    donnee boutique :
        nom : texte
    donnee export :
        nom : texte
    route "boutiques" a l'adresse "/shops" :
        tout le monde peut lire boutique
    route "exports" a l'adresse "/shops/export" :
        tout le monde peut lire export
`;
    const d4 = compiler(elementEtFixe).diagnostics.filter((d) => d.gravite === 'erreur');
    expect(d4.some((d) => d.ligne === 8 && d.message.includes('recouvre'))).toBe(true);
  });

  it('refuse une adresse deja prise par le serveur avec la ligne', () => {
    for (const reservee of ['/auth/users', '/auth', '/health', '/sante', '/openapi.json', '/documentation', '/humalis/test', '/paiements/test', '/ws/chat', '/.well-known/test']) {
      const source = `serveur "commerce" :
    donnee element :
        nom : texte
    route "elements" a l'adresse "${reservee}" :
        tout le monde peut lire element
`;
      const erreurs = compiler(source).diagnostics.filter((d) => d.gravite === 'erreur');
      expect(erreurs.some((d) => d.ligne === 4), `devrait refuser ${reservee}`).toBe(true);
    }
  });

  it('sert la route a l\'adresse exacte et filtre par le morceau :boutique sur le serveur produit', () => {
    const source = `serveur "commerce" :
    roles gerant
    donnee commande par boutique :
        total : nombre
    route "commandes" a l'adresse "/shops/:boutique/orders" :
        seul gerant peut lire commande
        seul gerant peut modifier commande
`;
    const resultat = jouer(
      source,
      'adresses-morceau1',
      () => `
import { creerServeur } from './dist/src/serveur.js';
import { creerStockageMemoire } from './dist/src/humalis/stockage.js';
import { createMemoryUsersStore } from '@astratra/saas-kit';
import { hashPassword } from '@astratra/security';
import { reglagesDeSession } from './dist/src/humalis/sessions.js';

const usersStore = createMemoryUsersStore();
const mdp = await hashPassword('MotDePasse-2026!Long');
await usersStore.create({ email: 'admin@exemple.test', passwordHash: mdp, role: 'admin' });
await usersStore.create({ email: 'gerant-a@exemple.test', passwordHash: mdp, role: 'gerant', boutique: 'shop-a' });
await usersStore.create({ email: 'gerant-b@exemple.test', passwordHash: mdp, role: 'gerant', boutique: 'shop-b' });

const stockages = { commande: creerStockageMemoire() };
const app = creerServeur({
  jwtSecret: 'a'.repeat(48),
  usersStore,
  stockages,
  session: reglagesDeSession(process.env),
});
const srv = app.listen(0);
const base = 'http://127.0.0.1:' + srv.address().port;

async function jeton(email) {
  const r = await fetch(base + '/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: 'MotDePasse-2026!Long' }),
  });
  const j = await r.json();
  return j.data?.token;
}
async function appel(methode, chemin, t, corps) {
  const r = await fetch(base + chemin, {
    method: methode,
    headers: { ...(t ? { authorization: 'Bearer ' + t } : {}), ...(corps ? { 'content-type': 'application/json' } : {}) },
    ...(corps ? { body: JSON.stringify(corps) } : {}),
  });
  const texte = await r.text();
  return { statut: r.status, corps: texte ? JSON.parse(texte) : {} };
}

const tAdmin = await jeton('admin@exemple.test');
const tA = await jeton('gerant-a@exemple.test');
const tB = await jeton('gerant-b@exemple.test');

const creeA = await appel('POST', '/shops/shop-a/orders', tA, { total: 42 });
const creeB = await appel('POST', '/shops/shop-b/orders', tAdmin, { total: 99 });
const forceCorps = await appel('POST', '/shops/shop-b/orders', tAdmin, { total: 50, boutique: 'shop-a' });
const croiseCreate = await appel('POST', '/shops/shop-b/orders', tA, { total: 10 });
const listeA = await appel('GET', '/shops/shop-a/orders', tA);
const croiseListe = await appel('GET', '/shops/shop-b/orders', tA);
const adminListeA = await appel('GET', '/shops/shop-a/orders', tAdmin);
const adminListeB = await appel('GET', '/shops/shop-b/orders', tAdmin);
const adminCroiseUn = await appel('GET', '/shops/shop-a/orders/' + creeB.corps.id, tAdmin);
const ancienne = await appel('GET', '/api/commandes', tAdmin);

srv.close();
console.log(JSON.stringify({ creeA, creeB, forceCorps, croiseCreate, listeA, croiseListe, adminListeA, adminListeB, adminCroiseUn, ancienne }));
`,
      'memoire',
    );

    expect(resultat.creeA!.statut).toBe(201);
    expect(resultat.creeA!.corps.boutique).toBe('shop-a');
    expect(resultat.creeB!.statut).toBe(201);
    expect(resultat.creeB!.corps.boutique).toBe('shop-b');
    expect(resultat.forceCorps!.statut).toBe(400);
    expect(resultat.croiseCreate!.statut).toBe(404);
    expect(resultat.listeA!.statut).toBe(200);
    expect((resultat.listeA!.corps as unknown as { total: number }[]).map((x) => x.total)).toEqual([42]);
    expect(resultat.croiseListe!.statut).toBe(404);
    expect((resultat.adminListeA!.corps as unknown as { total: number }[]).map((x) => x.total)).toEqual([42]);
    expect((resultat.adminListeB!.corps as unknown as { total: number }[]).map((x) => x.total)).toEqual([99]);
    expect(resultat.adminCroiseUn!.statut).toBe(404);
    expect(resultat.ancienne!.statut).toBe(404);
  }, 60_000);
});

describe('serveur — enveloppe repondre dans (morceau 2)', () => {
  it('compile repondre dans liste seule et liste + fiche, et refuse les erreurs', () => {
    const source = `serveur "commerce" :
    donnee commande :
        total : nombre
    donnee article :
        nom : texte
    route "commandes" a l'adresse "/v1/orders" :
        tout le monde peut lire commande
        repondre dans "orders"
    route "articles" a l'adresse "/v1/items" :
        tout le monde peut lire article
        repondre dans "items" et "item"
`;
    const { application, diagnostics } = compiler(source);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const routes = application!.serveurs[0]!.routes;
    expect(routes[0]!.enveloppe).toEqual({ liste: 'orders' });
    expect(routes[1]!.enveloppe).toEqual({ liste: 'items', fiche: 'item' });

    const cleVide = `serveur "commerce" :
    donnee commande :
        total : nombre
    route "commandes" :
        tout le monde peut lire commande
        repondre dans ""
`;
    expect(compiler(cleVide).diagnostics.filter((d) => d.gravite === 'erreur').some((d) => d.ligne === 6)).toBe(true);

    const cleProto = `serveur "commerce" :
    donnee commande :
        total : nombre
    route "commandes" :
        tout le monde peut lire commande
        repondre dans "__proto__"
`;
    expect(compiler(cleProto).diagnostics.filter((d) => d.gravite === 'erreur').some((d) => d.ligne === 6)).toBe(true);

    const doublon = `serveur "commerce" :
    donnee commande :
        total : nombre
    route "commandes" :
        tout le monde peut lire commande
        repondre dans "orders"
        repondre dans "commandes"
`;
    expect(compiler(doublon).diagnostics.filter((d) => d.gravite === 'erreur').some((d) => d.ligne === 7)).toBe(true);
  });

  it('enveloppe les listes et les fiches sur le vrai serveur produit', () => {
    const source = `serveur "commerce" :
    donnee commande :
        total : nombre
    donnee article :
        nom : texte
    route "commandes" a l'adresse "/v1/orders" :
        tout le monde peut lire commande
        connecte peut modifier commande
        repondre dans "orders"
    route "articles" a l'adresse "/v1/items" :
        tout le monde peut lire article
        connecte peut modifier article
        repondre dans "items" et "item"
`;
    const resultat = jouer(
      source,
      'adresses-morceau2',
      () => `
import { creerServeur } from './dist/src/serveur.js';
import { creerStockageMemoire } from './dist/src/humalis/stockage.js';
import { createMemoryUsersStore } from '@astratra/saas-kit';
import { hashPassword } from '@astratra/security';
import { reglagesDeSession } from './dist/src/humalis/sessions.js';

const usersStore = createMemoryUsersStore();
const mdp = await hashPassword('MotDePasse-2026!Long');
await usersStore.create({ email: 'alice@exemple.test', passwordHash: mdp, role: 'admin' });

const app = creerServeur({
  jwtSecret: 'a'.repeat(48),
  usersStore,
  stockages: { commande: creerStockageMemoire(), article: creerStockageMemoire() },
  session: reglagesDeSession(process.env),
});
const srv = app.listen(0);
const base = 'http://127.0.0.1:' + srv.address().port;

const rLogin = await fetch(base + '/auth/login', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ email: 'alice@exemple.test', password: 'MotDePasse-2026!Long' }),
});
const jeton = (await rLogin.json()).data.token;

async function appel(methode, chemin, corps) {
  const r = await fetch(base + chemin, {
    method: methode,
    headers: { authorization: 'Bearer ' + jeton, ...(corps ? { 'content-type': 'application/json' } : {}) },
    ...(corps ? { body: JSON.stringify(corps) } : {}),
  });
  const texte = await r.text();
  return { statut: r.status, corps: texte ? JSON.parse(texte) : {} };
}

const creeCommande = await appel('POST', '/v1/orders', { total: 15 });
const listeCommandes = await appel('GET', '/v1/orders');
const uneCommande = await appel('GET', '/v1/orders/' + creeCommande.corps.id);

const creeArticle = await appel('POST', '/v1/items', { nom: 'Stylo' });
const listeArticles = await appel('GET', '/v1/items');
const unArticle = await appel('GET', '/v1/items/' + creeArticle.corps.item.id);
const modifArticle = await appel('PATCH', '/v1/items/' + creeArticle.corps.item.id, { nom: 'Crayon' });

srv.close();
console.log(JSON.stringify({ creeCommande, listeCommandes, uneCommande, creeArticle, listeArticles, unArticle, modifArticle }));
`,
      'memoire',
    );

    // Liste seule : liste enveloppée, fiche nue
    expect(resultat.creeCommande!.statut).toBe(201);
    expect(resultat.creeCommande!.corps.total).toBe(15);
    expect(resultat.listeCommandes!.statut).toBe(200);
    expect(Object.keys(resultat.listeCommandes!.corps)).toEqual(['orders']);
    expect((resultat.listeCommandes!.corps.orders as { total: number }[])[0]!.total).toBe(15);
    expect(resultat.uneCommande!.statut).toBe(200);
    expect(resultat.uneCommande!.corps.total).toBe(15);

    // Liste et fiche : tout enveloppé
    expect(resultat.creeArticle!.statut).toBe(201);
    expect(Object.keys(resultat.creeArticle!.corps)).toEqual(['item']);
    expect((resultat.creeArticle!.corps.item as { nom: string }).nom).toBe('Stylo');
    expect(resultat.listeArticles!.statut).toBe(200);
    expect(Object.keys(resultat.listeArticles!.corps)).toEqual(['items']);
    expect((resultat.listeArticles!.corps.items as { nom: string }[])[0]!.nom).toBe('Stylo');
    expect(resultat.unArticle!.statut).toBe(200);
    expect(Object.keys(resultat.unArticle!.corps)).toEqual(['item']);
    expect((resultat.unArticle!.corps.item as { nom: string }).nom).toBe('Stylo');
    expect(resultat.modifArticle!.statut).toBe(200);
    expect(Object.keys(resultat.modifArticle!.corps)).toEqual(['item']);
    expect((resultat.modifArticle!.corps.item as { nom: string }).nom).toBe('Crayon');
  }, 60_000);
});

describe('serveur — quand on recoit (morceau 3)', () => {
  it('compile quand on recoit avec verbes, droits, parametres, repondre et refuser, et detecte les conflits', () => {
    const source = `serveur "commerce" :
    roles gerant
    donnee trace :
        titre : texte
    route "traces" a l'adresse "/v1/traces" :
        seul gerant peut lire trace
    quand on recoit POST "/v1/envoi" avec titre : texte :
        tout le monde peut l'appeler
        si titre est "doublon" :
            refuser 409 "Deja recu"
        creer trace avec titre = titre
        repondre 202 avec fiche avec recu vrai et titre titre
    quand on recoit GET "/v1/salut/:nom" :
        connecte peut l'appeler
        repondre 200 avec fiche avec bonjour nom
    quand on recoit DELETE "/v1/cache/:cle" :
        seul gerant peut l'appeler
        repondre 204
    quand on recoit PUT "/v1/config" avec mode : texte :
        seul gerant peut l'appeler
        repondre 200 avec fiche avec mode mode
    quand on recoit PATCH "/v1/config" avec mode : texte :
        seul gerant peut l'appeler
        repondre 200 avec fiche avec mode mode
`;
    const { application, diagnostics } = compiler(source);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const libres = application!.serveurs[0]!.requetesLibres!;
    expect(libres).toHaveLength(5);
    expect(libres[0]!.methode).toBe('POST');
    expect(libres[0]!.chemin).toBe('/v1/envoi');
    expect(libres[0]!.qui).toBe('tout_le_monde');
    expect(libres[1]!.methode).toBe('GET');
    expect(libres[1]!.qui).toBe('connecte');
    expect(libres[2]!.methode).toBe('DELETE');
    expect(libres[2]!.qui).toBe('role:gerant');

    // Conflit avec une adresse du serveur
    const reservee = `serveur "commerce" :
    quand on recoit GET "/health" :
        tout le monde peut l'appeler
        repondre 200 avec fiche avec ok vrai
`;
    expect(compiler(reservee).diagnostics.filter((d) => d.gravite === 'erreur').some((d) => d.ligne === 2)).toBe(true);

    // Conflit entre deux quand on recoit meme methode qui se recouvrent
    const conflit = `serveur "commerce" :
    quand on recoit POST "/v1/envoi" :
        tout le monde peut l'appeler
        repondre 200 avec fiche avec ok vrai
    quand on recoit POST "/v1/:action" :
        tout le monde peut l'appeler
        repondre 200 avec fiche avec ok vrai
`;
    expect(compiler(conflit).diagnostics.filter((d) => d.gravite === 'erreur').some((d) => d.ligne === 5 && d.message.includes('recouvre'))).toBe(true);

    // Conflit entre route et quand on recoit
    const conflitRoute = `serveur "commerce" :
    donnee produit :
        nom : texte
    route "produits" a l'adresse "/v1/produits" :
        tout le monde peut lire produit
    quand on recoit GET "/v1/produits" :
        tout le monde peut l'appeler
        repondre 200 avec fiche avec ok vrai
`;
    expect(compiler(conflitRoute).diagnostics.filter((d) => d.gravite === 'erreur').some((d) => d.ligne === 6 && d.message.includes('recouvre'))).toBe(true);

    // Role inconnu
    const roleInconnu = `serveur "commerce" :
    quand on recoit POST "/v1/secret" :
        seul fantome peut l'appeler
        repondre 200 avec fiche avec ok vrai
`;
    expect(compiler(roleInconnu).diagnostics.filter((d) => d.gravite === 'erreur').some((d) => d.message.includes('fantome'))).toBe(true);

    // Statut refuser hors 400..599
    const mauvaisRefus = `serveur "commerce" :
    quand on recoit POST "/v1/test" :
        tout le monde peut l'appeler
        refuser 200 "non"
`;
    expect(compiler(mauvaisRefus).diagnostics.filter((d) => d.gravite === 'erreur').some((d) => d.ligne === 4)).toBe(true);
  });

  it('execute quand on recoit, droits, parametres, repondre 202 et refuser 409 sur le vrai serveur produit', () => {
    const source = `serveur "commerce" :
    roles gerant et vendeur
    donnee trace :
        titre : texte
    route "traces" a l'adresse "/v1/traces" :
        seul gerant peut lire trace
    quand on recoit POST "/v1/envoi" avec titre : texte :
        tout le monde peut l'appeler
        si titre est "doublon" :
            refuser 409 "Deja recu"
        creer trace avec titre = titre
        repondre 202 avec fiche avec recu vrai et titre titre
    quand on recoit GET "/v1/salut/:nom" :
        connecte peut l'appeler
        repondre 200 avec fiche avec bonjour nom
    quand on recoit DELETE "/v1/action" :
        seul gerant peut l'appeler
        repondre 204
    quand on recoit POST "/v1/fermee" :
        repondre 200 avec fiche avec ok vrai
`;
    const resultat = jouer(
      source,
      'adresses-morceau3',
      () => `
import { creerServeur } from './dist/src/serveur.js';
import { creerStockageMemoire } from './dist/src/humalis/stockage.js';
import { createMemoryUsersStore } from '@astratra/saas-kit';
import { hashPassword } from '@astratra/security';
import { reglagesDeSession } from './dist/src/humalis/sessions.js';

const usersStore = createMemoryUsersStore();
const mdp = await hashPassword('MotDePasse-2026!Long');
await usersStore.create({ email: 'gerant@exemple.test', passwordHash: mdp, role: 'gerant' });
await usersStore.create({ email: 'vendeur@exemple.test', passwordHash: mdp, role: 'vendeur' });

const app = creerServeur({
  jwtSecret: 'a'.repeat(48),
  usersStore,
  stockages: { trace: creerStockageMemoire() },
  session: reglagesDeSession(process.env),
});
const srv = app.listen(0);
const base = 'http://127.0.0.1:' + srv.address().port;

async function jeton(email) {
  const r = await fetch(base + '/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: 'MotDePasse-2026!Long' }),
  });
  return (await r.json()).data.token;
}
const amorce = await fetch(base + '/v1/traces');
const setCookie = amorce.headers.getSetCookie ? amorce.headers.getSetCookie() : [amorce.headers.get('set-cookie') ?? ''];
const cookieCsrf = setCookie.find((c) => c.startsWith('astratra_csrf=')) ?? '';
const jetonCsrf = cookieCsrf.split(';')[0].split('=')[1] ?? '';

async function appel(methode, chemin, t, corps, avecCsrf = false) {
  const r = await fetch(base + chemin, {
    method: methode,
    headers: {
      ...(t ? { authorization: 'Bearer ' + t } : {}),
      ...(avecCsrf ? { cookie: 'astratra_csrf=' + jetonCsrf, 'x-csrf-token': jetonCsrf } : {}),
      ...(corps !== undefined ? { 'content-type': 'application/json' } : {}),
    },
    ...(corps !== undefined ? { body: JSON.stringify(corps) } : {}),
  });
  const texte = await r.text();
  return { statut: r.status, corps: texte ? JSON.parse(texte) : {} };
}

const tGerant = await jeton('gerant@exemple.test');
const tVendeur = await jeton('vendeur@exemple.test');

const envoiSansCsrf = await appel('POST', '/v1/envoi', null, { titre: 'SansCsrf' }, false);
const envoiOk = await appel('POST', '/v1/envoi', null, { titre: 'Premier' }, true);
const envoiConflit = await appel('POST', '/v1/envoi', null, { titre: 'doublon' }, true);
const envoiInvalide = await appel('POST', '/v1/envoi', null, {}, true);
const traces = await appel('GET', '/v1/traces', tGerant);
const salutAnonyme = await appel('GET', '/v1/salut/Camille', null);
const salutConnecte = await appel('GET', '/v1/salut/Camille', tVendeur);
const delVendeur = await appel('DELETE', '/v1/action', tVendeur);
const delGerant = await appel('DELETE', '/v1/action', tGerant);
const fermee = await appel('POST', '/v1/fermee', tGerant, {});

srv.close();
console.log(JSON.stringify({ envoiSansCsrf, envoiOk, envoiConflit, envoiInvalide, traces, salutAnonyme, salutConnecte, delVendeur, delGerant, fermee }));
`,
      'memoire',
    );

    expect(resultat.envoiSansCsrf!.statut).toBe(403);
    expect(resultat.envoiOk!.statut).toBe(202);
    expect(resultat.envoiOk!.corps).toEqual({ recu: true, titre: 'Premier' });
    expect(resultat.envoiConflit!.statut).toBe(409);
    expect(resultat.envoiConflit!.corps.erreur).toBe('Deja recu');
    expect(resultat.envoiInvalide!.statut).toBe(400);
    // La transaction de « doublon » a été annulée : seule « Premier » est en base
    expect((resultat.traces!.corps as unknown as { titre: string }[]).map((x) => x.titre)).toEqual(['Premier']);
    expect(resultat.salutAnonyme!.statut).toBe(401);
    expect(resultat.salutConnecte!.statut).toBe(200);
    expect(resultat.salutConnecte!.corps).toEqual({ bonjour: 'Camille' });
    expect(resultat.delVendeur!.statut).toBe(403);
    expect(resultat.delGerant!.statut).toBe(204);
    expect(resultat.fermee!.statut).toBe(403);
  }, 60_000);
});

describe('clients et OpenAPI — suivi de la nouvelle adresse (morceau 4)', () => {
  it('site (moteur et statique), Apple, Android, Windows et OpenAPI suivent a l\'adresse', () => {
    const source = `serveur "commerce" :
    documentation de l'api
    roles gerant
    donnee commande :
        total : nombre
        statut : texte au depart "ouverte"
    donnee colis par boutique :
        poids : nombre
    route "commandes" a l'adresse "/v1/orders" :
        tout le monde peut lire commande
        connecte peut modifier commande
        repondre dans "orders" et "order"
        seul gerant peut faire "valider" sur commande :
            changer commande.statut par "validee"
    route "colis" a l'adresse "/shops/:boutique/parcels" :
        seul gerant peut lire colis
        repondre dans "parcels"
    quand on recoit POST "/v1/envoi" avec titre : texte :
        tout le monde peut l'appeler
        si titre est "non" :
            refuser 409 "Deja la"
        repondre 202 avec fiche avec recu vrai
    quand on recoit GET "/v1/etat/:code" :
        connecte peut l'appeler
        repondre 200 avec fiche avec code code

page "accueil" :
    variable commandes = []
    titre "Commandes"
    quand la page se charge :
        envoyer requete vers "commandes" dans commandes
    bouton "Creer"
    quand l'utilisateur clique sur "Creer" :
        envoyer requete vers "commandes" avec total = 10
    pour chaque c dans commandes :
        texte "{c.total}"
        bouton "Modifier"
        quand l'utilisateur clique sur "Modifier" :
            modifier c dans "commandes" avec total = 20
        bouton "Valider"
        quand l'utilisateur clique sur "Valider" :
            faire "valider" sur c
        bouton "Supprimer"
        quand l'utilisateur clique sur "Supprimer" :
            supprimer c de "commandes"
`;
    const { application, diagnostics } = compiler(source);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const app = application!;
    const options = { nom: 'commerce', source: 'commerce.humalis' };

    const moteur = [...genererProjetMoteur(app, options).values()].join('\n');
    expect(moteur).toContain('/v1/orders');
    expect(moteur).toContain('/v1/orders/faire/valider');
    expect(moteur).not.toContain('/api/commandes');

    const statique = [...genererProjetStatique(app, options).values()].join('\n');
    expect(statique).toContain('/v1/orders');
    expect(statique).toContain('/v1/orders/faire/valider');
    expect(statique).not.toContain('/api/commandes');

    const apple = [...genererProjetApple(app, { ...options, identifiant: 'fr.exemple.commerce' }).fichiers.values()].join('\n');
    expect(apple).toContain('/v1/orders');
    expect(apple).toContain('/v1/orders/faire/valider');
    expect(apple).not.toContain('/api/commandes');

    const android = [...genererProjetAndroid(app, { ...options, identifiant: 'fr.exemple.commerce' }).fichiers.values()].join('\n');
    expect(android).toContain('/v1/orders');
    expect(android).toContain('/v1/orders/faire/valider');
    expect(android).not.toContain('/api/commandes');

    const windows = [...genererProjetWindows(app, { ...options, identifiant: 'fr.exemple.commerce' }).fichiers.values()].join('\n');
    expect(windows).toContain('/v1/orders');
    expect(windows).toContain('/v1/orders/faire/valider');
    expect(windows).not.toContain('/api/commandes');

    const doc = genererOpenApi(app.serveurs[0]!, { nom: 'commerce.humalis', texteSource: source }) as {
      paths: Record<string, Record<string, { parameters?: { name: string; in: string }[]; responses?: Record<string, { content?: { 'application/json'?: { schema?: Record<string, unknown> } } }>; requestBody?: unknown }>>;
    };
    expect(doc.paths['/api/commandes']).toBeUndefined();
    expect(doc.paths['/v1/orders']?.get).toBeDefined();
    expect(doc.paths['/v1/orders']?.post).toBeDefined();
    expect(doc.paths['/v1/orders/{id}']?.get).toBeDefined();
    expect(doc.paths['/v1/orders/{id}']?.patch).toBeDefined();
    expect(doc.paths['/v1/orders/{id}']?.delete).toBeDefined();
    expect(doc.paths['/v1/orders/faire/valider/{id}']?.patch).toBeDefined();

    // Enveloppes dans OpenAPI
    const schemaListe = doc.paths['/v1/orders']!.get!.responses!['200']!.content!['application/json']!.schema!;
    expect(schemaListe.type).toBe('object');
    expect((schemaListe.properties as Record<string, unknown>).orders).toBeDefined();
    const schemaFiche = doc.paths['/v1/orders/{id}']!.get!.responses!['200']!.content!['application/json']!.schema!;
    expect(schemaFiche.type).toBe('object');
    expect((schemaFiche.properties as Record<string, unknown>).order).toBeDefined();

    // Route avec paramètre :boutique converti en {boutique}
    expect(doc.paths['/shops/{boutique}/parcels']?.get).toBeDefined();
    expect(doc.paths['/shops/{boutique}/parcels']!.get!.parameters!.some((p) => p.name === 'boutique' && p.in === 'path')).toBe(true);
    expect(doc.paths['/shops/{boutique}/parcels/{id}']?.get).toBeDefined();

    // Requêtes libres dans OpenAPI
    expect(doc.paths['/v1/envoi']?.post).toBeDefined();
    expect(doc.paths['/v1/envoi']!.post!.requestBody).toBeDefined();
    expect(doc.paths['/v1/envoi']!.post!.responses!['202']).toBeDefined();
    expect(doc.paths['/v1/envoi']!.post!.responses!['409']).toBeDefined();
    expect(doc.paths['/v1/etat/{code}']?.get).toBeDefined();
    expect(doc.paths['/v1/etat/{code}']!.get!.parameters!.some((p) => p.name === 'code' && p.in === 'path')).toBe(true);
  });
});

describe('attaques et protections (morceau 5)', () => {
  it('bloque adresse sans regle, corps trop gros, session sans anti-CSRF, morceau piege et injection d\'entete', () => {
    const source = `serveur "commerce" :
    roles gerant
    donnee commande par boutique :
        total : nombre
    route "commandes" a l'adresse "/shops/:boutique/orders" :
        seul gerant peut lire commande
    quand on recoit POST "/v1/envoi" avec titre : texte :
        tout le monde peut l'appeler
        repondre 202 avec fiche avec recu vrai et titre titre
    quand on recoit GET "/v1/salut/:nom" :
        tout le monde peut l'appeler
        repondre 200 avec fiche avec nom nom
    quand on recoit POST "/v1/prive" avec note : texte :
        connecte peut l'appeler
        repondre 200 avec fiche avec note note
    quand on recoit POST "/v1/sans-regle" :
        repondre 200 avec fiche avec ok vrai
`;
    const resultat = jouer(
      source,
      'adresses-morceau5',
      () => `
import http from 'node:http';
import { creerServeur } from './dist/src/serveur.js';
import { creerStockageMemoire } from './dist/src/humalis/stockage.js';
import { createMemoryUsersStore } from '@astratra/saas-kit';
import { hashPassword } from '@astratra/security';
import { reglagesDeSession } from './dist/src/humalis/sessions.js';

const usersStore = createMemoryUsersStore();
const mdp = await hashPassword('MotDePasse-2026!Long');
await usersStore.create({ email: 'admin@exemple.test', passwordHash: mdp, role: 'admin' });
await usersStore.create({ email: 'gerant@exemple.test', passwordHash: mdp, role: 'gerant', boutique: 'shop-a' });

const app = creerServeur({
  jwtSecret: 'a'.repeat(48),
  usersStore,
  stockages: { commande: creerStockageMemoire() },
  session: reglagesDeSession(process.env),
});
const srv = app.listen(0);
const port = srv.address().port;
const base = 'http://127.0.0.1:' + port;

function brutHttp(methode, cheminBrut, entetes = {}, corps = undefined) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method: methode, path: cheminBrut, headers: entetes }, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => {
        let parsed = {};
        try { parsed = data ? JSON.parse(data) : {}; } catch { parsed = { brut: data }; }
        resolve({ statut: res.statusCode, entetes: res.headers, corps: parsed });
      });
    });
    req.on('error', reject);
    if (corps !== undefined) req.write(corps);
    req.end();
  });
}

// Connexion pour récupérer cookie de session + cookie CSRF + token Bearer
const rLogin = await fetch(base + '/auth/login', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ email: 'admin@exemple.test', password: 'MotDePasse-2026!Long' }),
});
const setCookies = rLogin.headers.getSetCookie ? rLogin.headers.getSetCookie() : [rLogin.headers.get('set-cookie') ?? ''];
const loginJson = await rLogin.json();
const bearer = loginJson.data.token;
const cookiesSession = setCookies.map((c) => c.split(';')[0]).filter(Boolean);
const rAmorce = await fetch(base + '/v1/salut/ok');
const setCookiesAmorce = rAmorce.headers.getSetCookie ? rAmorce.headers.getSetCookie() : [rAmorce.headers.get('set-cookie') ?? ''];
const cookieCsrf = [...setCookies, ...setCookiesAmorce].map((c) => c.split(';')[0]).find((c) => c.startsWith('astratra_csrf=')) ?? '';
const jetonCsrf = cookieCsrf.split('=')[1] ?? '';
const jarSession = [...new Set([...cookiesSession, ...(cookieCsrf ? [cookieCsrf] : [])])].join('; ');

// 1. Adresse sans règle refusée (quand on recoit sans règle + action POST sur route en lecture seule)
const sansRegleLibre = await brutHttp('POST', '/v1/sans-regle', { authorization: 'Bearer ' + bearer, 'content-type': 'application/json' }, '{}');
const sansRegleRoute = await brutHttp('POST', '/shops/shop-a/orders', { authorization: 'Bearer ' + bearer, 'content-type': 'application/json' }, JSON.stringify({ total: 10 }));

// 2. Corps trop gros (2 Mo)
const grosCorps = JSON.stringify({ titre: 'x'.repeat(2_000_000) });
const tropGros = await brutHttp('POST', '/v1/envoi', { cookie: jarSession, 'x-csrf-token': jetonCsrf, 'content-type': 'application/json', 'content-length': String(Buffer.byteLength(grosCorps)) }, grosCorps);

// 3. Demande avec cookie de session SANS preuve anti-CSRF -> 403 ; AVEC preuve -> 200
const sessionSansCsrf = await brutHttp('POST', '/v1/prive', { cookie: jarSession, 'content-type': 'application/json' }, JSON.stringify({ note: 'test' }));
const sessionFauxCsrf = await brutHttp('POST', '/v1/prive', { cookie: jarSession, 'x-csrf-token': 'faux-jeton', 'content-type': 'application/json' }, JSON.stringify({ note: 'test' }));
const sessionAvecCsrf = await brutHttp('POST', '/v1/prive', { cookie: jarSession, 'x-csrf-token': jetonCsrf, 'content-type': 'application/json' }, JSON.stringify({ note: 'test' }));

// 4. Morceaux d'adresse piégés : .., %2e%2e, %2f, %00, %0d%0a
const piegePoints = await brutHttp('GET', '/shops/../orders', { authorization: 'Bearer ' + bearer });
const piegePointsEnc = await brutHttp('GET', '/shops/%2e%2e/orders', { authorization: 'Bearer ' + bearer });
const piegeSlash = await brutHttp('GET', '/shops/shop-a%2fshop-b/orders', { authorization: 'Bearer ' + bearer });
const piegeSlashMaj = await brutHttp('GET', '/v1/salut/a%2Fb');
const piegeNul = await brutHttp('GET', '/v1/salut/alice%00bob');
const piegeCrlf = await brutHttp('GET', '/v1/salut/alice%0d%0aX-Injecte:oui');
const piegeTraverseeSante = await brutHttp('GET', '/shops/a/../../sante');

// 5. Tentative d'injection d'en-tête dans la réponse (CRLF dans une valeur renvoyée)
const corpsCrlf = JSON.stringify({ titre: 'bonjour\\r\\nX-Injecte: pirate\\r\\nSet-Cookie: hack=1' });
const injectionReponse = await brutHttp('POST', '/v1/envoi', { cookie: jarSession, 'x-csrf-token': jetonCsrf, 'content-type': 'application/json' }, corpsCrlf);

srv.close();
console.log(JSON.stringify({
  sansRegleLibre: { statut: sansRegleLibre.statut, corps: sansRegleLibre.corps },
  sansRegleRoute: { statut: sansRegleRoute.statut, corps: sansRegleRoute.corps },
  tropGros: { statut: tropGros.statut, corps: tropGros.corps },
  sessionSansCsrf: { statut: sessionSansCsrf.statut, corps: sessionSansCsrf.corps },
  sessionFauxCsrf: { statut: sessionFauxCsrf.statut, corps: sessionFauxCsrf.corps },
  sessionAvecCsrf: { statut: sessionAvecCsrf.statut, corps: sessionAvecCsrf.corps },
  piegePoints: { statut: piegePoints.statut, corps: piegePoints.corps },
  piegePointsEnc: { statut: piegePointsEnc.statut, corps: piegePointsEnc.corps },
  piegeSlash: { statut: piegeSlash.statut, corps: piegeSlash.corps },
  piegeSlashMaj: { statut: piegeSlashMaj.statut, corps: piegeSlashMaj.corps },
  piegeNul: { statut: piegeNul.statut, corps: piegeNul.corps },
  piegeCrlf: { statut: piegeCrlf.statut, corps: piegeCrlf.corps },
  piegeTraverseeSante: { statut: piegeTraverseeSante.statut, corps: piegeTraverseeSante.corps },
  injectionReponse: {
    statut: injectionReponse.statut,
    corps: {
      aXInjecte: 'x-injecte' in injectionReponse.entetes,
      setCookiePirate: String(injectionReponse.entetes['set-cookie'] ?? '').includes('hack=1'),
      contentType: String(injectionReponse.entetes['content-type'] ?? ''),
      nosniff: injectionReponse.entetes['x-content-type-options'],
      poweredBy: injectionReponse.entetes['x-powered-by'] ?? null,
      titre: injectionReponse.corps.titre,
    },
  },
}));
`,
      'memoire',
    );

    expect(resultat.sansRegleLibre!.statut).toBe(403);
    expect(resultat.sansRegleRoute!.statut).toBe(403);
    expect(resultat.tropGros!.statut).toBe(413);
    expect(resultat.sessionSansCsrf!.statut).toBe(403);
    expect(resultat.sessionFauxCsrf!.statut).toBe(403);
    expect(resultat.sessionAvecCsrf!.statut).toBe(200);
    expect(resultat.piegePoints!.statut).toBe(400);
    expect(resultat.piegePointsEnc!.statut).toBe(400);
    expect(resultat.piegeSlash!.statut).toBe(400);
    expect(resultat.piegeSlashMaj!.statut).toBe(400);
    expect(resultat.piegeNul!.statut).toBe(400);
    expect(resultat.piegeCrlf!.statut).toBe(400);
    expect(resultat.piegeTraverseeSante!.statut).toBe(400);
    expect(resultat.injectionReponse!.statut).toBe(202);
    expect(resultat.injectionReponse!.corps.aXInjecte).toBe(false);
    expect(resultat.injectionReponse!.corps.setCookiePirate).toBe(false);
    expect(resultat.injectionReponse!.corps.contentType).toContain('application/json');
    expect(resultat.injectionReponse!.corps.nosniff).toBe('nosniff');
    expect(resultat.injectionReponse!.corps.poweredBy).toBeNull();
  }, 60_000);
});

describe('cas limites releves par tsc (bornes, boucle OpenAPI, fin de fichier, recherche par le sens)', () => {
  it('couvre bornes sur a l\'adresse, repondre/refuser dans pour chaque pour OpenAPI, fin de fichier sans saut de ligne et plus proches', () => {
    // 1. Fin de fichier sans saut de ligne après « quand on recoit » (FIN_FICHIER)
    const sansSaut = `serveur "s" :\n    quand on recoit GET "/v1/ping" :\n        tout le monde peut l'appeler\n        repondre 200 avec fiche avec ok vrai`;
    expect(compiler(sansSaut).diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);

    // 2. Bornes + pour chaque (OpenAPI) + plus proches (recherchesSens) sur une route avec a l'adresse
    const source = `serveur "commerce" :
    donnee article :
        nom : texte de 2 a 80 caracteres
        contenu : texte cherchable par le sens
    route "articles" a l'adresse "/v1/articles" :
        tout le monde peut lire article
        connecte peut modifier article
    quand on recoit POST "/v1/lot" :
        connecte peut l'appeler
        pour chaque art dans article :
            si art.nom est "interdit" :
                refuser 409 "Article interdit"
        repondre 202 avec fiche avec ok vrai

page "recherche" :
    calcul proches = les 5 plus proches de champ "Chercher" parmi article
    titre "Recherche"
    champ "Chercher"
    pour chaque p dans proches :
        texte p.nom
`;
    const { application, diagnostics } = compiler(source);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const app = application!;

    // Bornes indexées par la nouvelle adresse
    const limites = limitesDesRoutes(app.serveurs, camel);
    expect(limites['/v1/articles']).toBeDefined();
    expect(limites['/api/articles']).toBeUndefined();

    // OpenAPI détecte le 409 à l'intérieur d'un « pour chaque »
    const doc = genererOpenApi(app.serveurs[0]!, { nom: 'commerce.humalis' }) as {
      paths: Record<string, Record<string, { responses?: Record<string, unknown> }>>;
    };
    expect(doc.paths['/v1/lot']?.post?.responses?.['409']).toBeDefined();
    expect(doc.paths['/v1/lot']?.post?.responses?.['202']).toBeDefined();

    // « les 5 plus proches » suit « /v1/articles » dans les cibles
    const moteur = [...genererProjetMoteur(app, { nom: 'commerce', source: 'commerce.humalis' }).values()].join('\n');
    expect(moteur).toContain('/v1/articles');
    expect(moteur).not.toContain('/api/articles');
  });
});
