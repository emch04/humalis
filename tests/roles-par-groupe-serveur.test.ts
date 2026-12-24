import { beforeAll, describe, expect, it } from 'vitest';
import { BASES } from './aide-bases.js';
import { jouer, type Reponse } from './aide-serveur-produit.js';

/**
 * « roles gerant et vendeur dans chaque boutique selon membre », sur un vrai serveur produit, en mémoire et sur chaque base donnée
 * par l'environnement. Une même personne est gérante ici et vendeuse là : chaque droit vaut dans sa boutique, et nulle part ailleurs.
 */
const SOURCE = `serveur "commerce" :
    roles gerant et vendeur dans chaque boutique selon membre
    donnee boutique :
        nom : texte
    donnee membre par boutique :
        compte : texte
        role : texte
    donnee commande par boutique :
        total : nombre
        statut : texte au depart "ouverte"
    route "boutiques" :
        connecte peut creer boutique
        ses membres peuvent lire boutique
        seul gerant peut modifier boutique
        seul gerant peut faire "compter" sur boutique :
            calcul combien = nombre de commande
            changer boutique.nom par "{combien}"
    route "membres" :
        ses membres peuvent lire membre
        seul gerant peut modifier membre
    route "commandes" a l'adresse "/shops/:boutique/orders" :
        ses membres peuvent lire commande
        seul gerant peut modifier commande
        seul gerant peut faire "fermer" sur commande :
            changer commande.statut par "fermee"
        seul gerant peut lire "resume" de commande :
            calcul recette = somme de total
        repondre dans "orders" et "order"
    route "toutes" :
        ses membres peuvent lire commande
    quand on recoit POST "/shops/:boutique/ping" :
        seul gerant peut l'appeler
        repondre 202
`;

const scenario = (stockages: string[]) => `
import { createMemoryUsersStore } from '@astratra/saas-kit';
import { hashPassword } from '@astratra/security';
import { creerServeur } from './dist/src/serveur.js';
import { creerStockageMemoire } from './dist/src/humalis/stockage.js';
process.env.HUMALIS_LIMITE_CONNEXION = '1000';
process.env.HUMALIS_LIMITE_API = '100000';
const secret = 'Essai-Solide-2026!';
const usersStore = createMemoryUsersStore();
const passwordHash = await hashPassword(secret);
for (const [nom, role] of [['ada', 'user'], ['bob', 'user'], ['eve', 'user'], ['admin', 'admin']]) await usersStore.create({ email: nom + '@essai.test', role, passwordHash });
const s = () => creerStockageMemoire();
const stockages = { ${stockages.map((n) => `${n}: s()`).join(', ')} };
const app = creerServeur({ jwtSecret: 'secret-de-test-assez-long-pour-les-sessions', usersStore, stockages });
const ecoute = app.listen(0);
await new Promise((pret) => ecoute.once('listening', pret));
const base = 'http://127.0.0.1:' + ecoute.address().port;
const json = { 'content-type': 'application/json' };
const jeton = async (nom) => ({ ...json, authorization: 'Bearer ' + (await (await fetch(base + '/auth/login', { method: 'POST', headers: json, body: JSON.stringify({ email: nom + '@essai.test', password: secret }) })).json()).data.token });
const appel = async (qui, methode, chemin, corps) => {
  const reponse = await fetch(base + chemin, { method: methode, headers: qui, body: corps === undefined ? undefined : JSON.stringify(corps) });
  return { statut: reponse.status, corps: await reponse.json().catch(() => null) };
};
const [ada, bob, eve, admin] = [await jeton('ada'), await jeton('bob'), await jeton('eve'), await jeton('admin')];
const idDe = async (nom) => (await usersStore.findByEmail(nom + '@essai.test')).id;
const r = {};
// Ada ouvre deux boutiques, Bob une. Ada invite Bob comme vendeur dans la première.
const A1 = (await appel(ada, 'POST', '/api/boutiques', { nom: 'A1' })).corps.id, A2 = (await appel(ada, 'POST', '/api/boutiques', { nom: 'A2' })).corps.id;
const B1 = (await appel(bob, 'POST', '/api/boutiques', { nom: 'B1' })).corps.id;
r.invitation = await appel(ada, 'POST', '/api/membres', { boutique: A1, compte: await idDe('bob'), role: 'vendeur' });
r.commandeA1 = await appel(ada, 'POST', '/shops/' + A1 + '/orders', { total: 10 });
r.commandeA2 = await appel(ada, 'POST', '/shops/' + A2 + '/orders', { total: 20 });
r.commandeB1 = await appel(bob, 'POST', '/shops/' + B1 + '/orders', { total: 40 });
const [cA1, cA2, cB1] = [r.commandeA1, r.commandeA2, r.commandeB1].map((c) => c.corps.order.id);

// Lire : ses boutiques seulement ; un admin du serveur n'y entre pas plus qu'un inconnu.
for (const [nom, qui] of Object.entries({ ada, bob, eve, admin })) {
  r['boutiques-' + nom] = await appel(qui, 'GET', '/api/boutiques');
  r['toutes-' + nom] = await appel(qui, 'GET', '/api/toutes');
  r['dans-A1-' + nom] = await appel(qui, 'GET', '/shops/' + A1 + '/orders');
}
r.sansCompte = await appel(json, 'GET', '/api/boutiques');

// Le rôle de Bob vaut dans B1, pas dans A1 ; Eve n'existe pour personne.
r.bobModifieA1 = await appel(bob, 'PATCH', '/shops/' + A1 + '/orders/' + cA1, { total: 1 });
r.bobParB1 = await appel(bob, 'PATCH', '/shops/' + B1 + '/orders/' + cA1, { total: 1 });
r.bobModifieB1 = await appel(bob, 'PATCH', '/shops/' + B1 + '/orders/' + cB1, { total: 41 });
r.eveModifieA1 = await appel(eve, 'PATCH', '/shops/' + A1 + '/orders/' + cA1, { total: 1 });
r.inconnue = await appel(eve, 'PATCH', '/shops/nulle-part/orders/' + cA1, { total: 1 });
r.bobRenommeA1 = await appel(bob, 'PATCH', '/api/boutiques/' + A1, { nom: 'pris' });
r.eveRenommeA1 = await appel(eve, 'PATCH', '/api/boutiques/' + A1, { nom: 'pris' });
r.eveRenommeRien = await appel(eve, 'PATCH', '/api/boutiques/nulle-part', { nom: 'pris' });
r.adminRenommeA1 = await appel(admin, 'PATCH', '/api/boutiques/' + A1, { nom: 'pris' });
r.bobFermeA1 = await appel(bob, 'PATCH', '/shops/' + A1 + '/orders/faire/fermer/' + cA1, {});
r.eveFermeA1 = await appel(eve, 'PATCH', '/shops/' + A1 + '/orders/faire/fermer/' + cA1, {});
r.adaFermeA1 = await appel(ada, 'PATCH', '/shops/' + A1 + '/orders/faire/fermer/' + cA1, {});
r.adaFermeA2ParA1 = await appel(ada, 'PATCH', '/shops/' + A1 + '/orders/faire/fermer/' + cA2, {});
r.bobResumeA1 = await appel(bob, 'GET', '/shops/' + A1 + '/orders/resume');
r.adaResumeA2 = await appel(ada, 'GET', '/shops/' + A2 + '/orders/resume');
r.bobPingA1 = await appel(bob, 'POST', '/shops/' + A1 + '/ping', {});
r.adaPingA1 = await appel(ada, 'POST', '/shops/' + A1 + '/ping', {});
r.evePingA1 = await appel(eve, 'POST', '/shops/' + A1 + '/ping', {});
r.compter = await appel(ada, 'PATCH', '/api/boutiques/faire/compter/' + A2, {});

// Se donner un rôle, dans le corps ou en écrivant la donnée des membres.
r.bobSePromeut = await appel(bob, 'PATCH', '/api/membres/' + r.invitation.corps.id, { role: 'gerant' });
r.bobSInvite = await appel(bob, 'POST', '/api/membres', { boutique: A2, compte: await idDe('bob'), role: 'gerant' });
r.eveSInvite = await appel(eve, 'POST', '/api/membres', { boutique: A1, compte: await idDe('eve'), role: 'gerant' });
r.roleEnvoye = await appel(eve, 'POST', '/shops/' + A1 + '/orders', { total: 1, role: 'gerant', boutique: A1 });
r.sansDireOu = await appel(ada, 'POST', '/api/membres', { compte: await idDe('eve'), role: 'vendeur' });
r.roleInvente = await appel(ada, 'POST', '/api/membres', { boutique: A1, compte: await idDe('eve'), role: 'pirate' });
r.deuxFois = await appel(ada, 'POST', '/api/membres', { boutique: A1, compte: await idDe('bob'), role: 'gerant' });

// Jamais une boutique sans gérant, même quand deux personnes partent en même temps ; un retrait compte tout de suite.
const membresA1 = (await appel(ada, 'GET', '/api/membres')).corps.filter((m) => m.boutique === A1);
const placeAda = membresA1.find((m) => m.role === 'gerant').id;
r.adaPart = await appel(ada, 'DELETE', '/api/membres/' + placeAda);
r.adaSeRetrograde = await appel(ada, 'PATCH', '/api/membres/' + placeAda, { role: 'vendeur' });
r.promotion = await appel(ada, 'PATCH', '/api/membres/' + r.invitation.corps.id, { role: 'gerant' });
r.bobGerant = await appel(bob, 'PATCH', '/shops/' + A1 + '/orders/' + cA1, { total: 11 });
const departs = await Promise.all([appel(ada, 'DELETE', '/api/membres/' + placeAda), appel(bob, 'DELETE', '/api/membres/' + r.invitation.corps.id)]);
r.departs = { statut: 0, corps: { statuts: departs.map((d) => d.statut).sort(), restants: (await stockages.membre.lister({ egal: { boutique: A1, role: 'gerant' } })).length } };
const parti = departs[0].statut < 300 ? ada : bob;
r.apresDepart = await appel(parti, 'GET', '/shops/' + A1 + '/orders');
console.log(JSON.stringify(r));
ecoute.close();
process.exit(0);
`;

describe.each(BASES)('un rôle dans chaque boutique, %s', (_nom, base) => {
  let r: Record<string, Reponse>;
  const statut = (nom: string) => [nom, r[nom]!.statut];
  const liste = (nom: string) => r[nom]!.corps as unknown as Record<string, unknown>[];
  beforeAll(() => { r = jouer(SOURCE, 'roles-par-groupe', scenario, base); }, 240_000);

  it('qui ouvre une boutique en est le gérant, et y invite', () => {
    for (const nom of ['invitation', 'commandeA1', 'commandeA2', 'commandeB1']) expect(statut(nom)).toEqual([nom, 201]);
  });

  it('chacun lit ses boutiques, toutes ensemble ou une par une ; un inconnu et un admin du serveur ne voient rien', () => {
    expect(liste('boutiques-ada').map((b) => b.nom).sort()).toEqual(['A1', 'A2']);
    expect(liste('boutiques-bob').map((b) => b.nom).sort()).toEqual(['A1', 'B1']);
    expect(liste('boutiques-eve')).toEqual([]);
    expect(liste('boutiques-admin')).toEqual([]);
    expect(liste('toutes-ada').map((c) => c.total)).toEqual([10, 20]);
    expect(liste('toutes-bob').map((c) => c.total)).toEqual([10, 40]);
    expect(liste('toutes-eve')).toEqual([]);
    expect((r['dans-A1-bob']!.corps.orders as unknown[]).length).toBe(1);
    for (const nom of ['dans-A1-eve', 'dans-A1-admin']) expect(statut(nom)).toEqual([nom, 404]);
    expect(statut('sansCompte')).toEqual(['sansCompte', 401]);
  });

  it('le rôle vaut dans sa boutique : 403 chez soi sans le bon rôle, 404 ailleurs, le même que pour une boutique qui n’existe pas', () => {
    for (const nom of ['bobModifieA1', 'bobRenommeA1', 'bobFermeA1', 'bobResumeA1', 'bobPingA1']) expect(statut(nom)).toEqual([nom, 403]);
    for (const nom of ['bobParB1', 'eveModifieA1', 'inconnue', 'eveRenommeA1', 'eveRenommeRien', 'adminRenommeA1', 'eveFermeA1', 'adaFermeA2ParA1', 'evePingA1']) expect(statut(nom)).toEqual([nom, 404]);
    expect(r.eveModifieA1!.corps).toEqual(r.inconnue!.corps);
    expect(r.eveRenommeA1!.corps).toEqual(r.eveRenommeRien!.corps);
    for (const nom of ['bobModifieB1', 'adaFermeA1', 'adaResumeA2', 'compter']) expect(statut(nom)).toEqual([nom, 200]);
    expect(statut('adaPingA1')).toEqual(['adaPingA1', 202]);
    expect(r.adaResumeA2!.corps).toEqual({ recette: 20 });
    // Une action sur la boutique ne compte que ses commandes.
    expect(r.compter!.corps.nom).toBe('1');
  });

  it('personne ne se donne un rôle', () => {
    for (const nom of ['bobSePromeut', 'bobSInvite', 'eveSInvite', 'roleEnvoye', 'sansDireOu', 'roleInvente', 'deuxFois']) expect([nom, r[nom]!.statut >= 400 && r[nom]!.statut < 500]).toEqual([nom, true]);
    expect(statut('bobSePromeut')).toEqual(['bobSePromeut', 403]);
    expect(statut('deuxFois')).toEqual(['deuxFois', 409]);
  });

  it('une boutique garde toujours un gérant, même quand deux partent ensemble ; un rôle retiré ne sert plus', () => {
    expect(statut('adaPart')).toEqual(['adaPart', 409]);
    expect(statut('adaSeRetrograde')).toEqual(['adaSeRetrograde', 409]);
    expect(statut('promotion')).toEqual(['promotion', 200]);
    expect(statut('bobGerant')).toEqual(['bobGerant', 200]);
    expect(r.departs!.corps.restants).toBe(1);
    expect((r.departs!.corps.statuts as number[]).filter((s) => s < 300)).toHaveLength(1);
    expect(statut('apresDepart')).toEqual(['apresDepart', 404]);
  });
});
