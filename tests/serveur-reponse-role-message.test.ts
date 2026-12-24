import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { jouer } from './aide-serveur-produit.js';

const SOURCE = `serveur "commerce" :
    roles gerant et vendeur dans chaque boutique selon membre
    donnee boutique :
        nom : texte
        cree_le : date au depart maintenant
    donnee membre par boutique :
        compte : texte
        role : texte
    route "boutiques" a l'adresse "/boutiques" :
        connecte peut creer boutique
        ses membres peuvent lire boutique
        seul gerant peut modifier boutique
        repondre dans "boutiques" et "boutique" avec le role et message "Boutique renommée en {nom}." en anglais "Shop renamed to {nom}."
        message a la creation "Boutique {nom} créée." en anglais "Shop {nom} created."
`;

const erreurs = (source: string) =>
  compiler(source)
    .diagnostics.filter((d) => d.gravite === 'erreur')
    .map((d) => ({ message: d.message, ligne: d.ligne }));

describe('réponse avec le rôle et message — compilation', () => {
  it('compile « avec le role », « et message … en anglais … » et « message a la creation … »', () => {
    const { application, diagnostics } = compiler(SOURCE);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const route = application!.serveurs[0]!.routes[0]!;
    expect(route.enveloppe).toEqual({
      liste: 'boutiques',
      fiche: 'boutique',
      avecRole: true,
      message: { fr: 'Boutique renommée en {nom}.', en: 'Shop renamed to {nom}.' },
      messageCreation: { fr: 'Boutique {nom} créée.', en: 'Shop {nom} created.' },
    });
  });

  it('refuse « avec le role » sans roles par groupe, un marqueur inconnu, ou un message sans enveloppe de fiche', () => {
    const sansGroupe = `serveur "s" :\n    donnee produit :\n        nom : texte\n    route "produits" :\n        tout le monde peut lire produit\n        repondre dans "produits" et "produit" avec le role\n`;
    expect(erreurs(sansGroupe).some((e) => e.ligne === 6)).toBe(true);

    const marqueurInconnu = SOURCE.replace('{nom}', '{inconnu}');
    expect(erreurs(marqueurInconnu).some((e) => e.ligne === 13 && e.message.includes('inconnu'))).toBe(true);

    const sansFiche = `serveur "s" :\n    donnee produit :\n        nom : texte\n    route "produits" :\n        tout le monde peut lire produit\n        repondre dans "produits" avec message "Fait."\n`;
    expect(erreurs(sansFiche).some((e) => e.ligne === 6)).toBe(true);
  });
});

describe('réponse avec le rôle et message — serveur produit', () => {
  it('rend id puis les champs puis le rôle relu, sans message sur la liste, avec message FR/EN sur création et modification, et ignore le rôle envoyé', () => {
    const r = jouer(
      SOURCE,
      'reponse-role-message',
      (stockages) => `
import { createMemoryUsersStore } from '@astratra/saas-kit';
import { hashPassword } from '@astratra/security';
import { creerServeur } from './dist/src/serveur.js';
import { creerStockageMemoire } from './dist/src/humalis/stockage.js';
process.env.HUMALIS_LIMITE_CONNEXION = '1000';
process.env.HUMALIS_LIMITE_API = '100000';
const secret = 'Essai-Solide-2026!';
const usersStore = createMemoryUsersStore();
const passwordHash = await hashPassword(secret);
for (const nom of ['ada', 'bob']) await usersStore.create({ email: nom + '@essai.test', role: 'membre', passwordHash });
const stockages = { ${stockages.map((n) => `${n}: creerStockageMemoire()`).join(', ')} };
const app = creerServeur({ jwtSecret: 'secret-de-test-assez-long-pour-les-sessions', usersStore, stockages });
const ecoute = app.listen(0);
await new Promise((pret) => ecoute.once('listening', pret));
const base = 'http://127.0.0.1:' + ecoute.address().port;
const jeton = async (nom) => (await (await fetch(base + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: nom + '@essai.test', password: secret }) })).json()).data.token;
async function appel(methode, chemin, t, corps, langue = 'fr') {
  const rep = await fetch(base + chemin, {
    method: methode,
    headers: { authorization: 'Bearer ' + t, 'accept-language': langue, ...(corps !== undefined ? { 'content-type': 'application/json' } : {}) },
    ...(corps !== undefined ? { body: JSON.stringify(corps) } : {}),
  });
  const brut = await rep.text();
  return { statut: rep.status, corps: brut ? JSON.parse(brut) : null, brut };
}
const [ada, bob] = [await jeton('ada'), await jeton('bob')];
// Ada crée une boutique en envoyant un faux rôle "vendeur" : ignoré, elle est gerant.
const creeFr = await appel('POST', '/boutiques', ada, { nom: 'Atelier', role: 'vendeur' }, 'fr');
const creeEn = await appel('POST', '/boutiques', bob, { nom: 'Studio' }, 'en');
const A = creeFr.corps.boutique.id;
await stockages.membre.creer({ boutique: A, compte: (await usersStore.findByEmail('bob@essai.test')).id, role: 'vendeur' });

const listeBob = await appel('GET', '/boutiques', bob);
const modifFr = await appel('PATCH', '/boutiques/' + A, ada, { nom: 'Atelier Neuf' }, 'fr');
const modifEn = await appel('PATCH', '/boutiques/' + A, ada, { nom: 'Atelier Deux' }, 'en');
// Bob (vendeur) tente de renommer en envoyant role: 'gerant' -> toujours 403.
const attaqueRole = await appel('PATCH', '/boutiques/' + A, bob, { nom: 'Pirate', role: 'gerant' }, 'fr');

console.log(JSON.stringify({
  creeFr: { statut: creeFr.statut, corps: creeFr.corps, cles: Object.keys(creeFr.corps.boutique), clesRacine: Object.keys(creeFr.corps) },
  creeEn: { statut: creeEn.statut, corps: creeEn.corps },
  listeBob: { statut: listeBob.statut, corps: listeBob.corps, cles: Object.keys(listeBob.corps.boutiques[0]), clesRacine: Object.keys(listeBob.corps) },
  modifFr: { statut: modifFr.statut, corps: modifFr.corps, cles: Object.keys(modifFr.corps.boutique), clesRacine: Object.keys(modifFr.corps) },
  modifEn: { statut: modifEn.statut, corps: modifEn.corps },
  attaqueRole: { statut: attaqueRole.statut, corps: attaqueRole.corps },
}));
ecoute.close();
process.exit(0);
`,
      'memoire',
    );

    expect(r.creeFr!.statut).toBe(201);
    expect((r.creeFr!.corps.boutique as Record<string, unknown>).role).toBe('gerant');
    expect(r.creeFr!.corps.message).toBe('Boutique Atelier créée.');
    expect((r.creeFr as unknown as { cles: string[] }).cles).toEqual(['id', 'nom', 'creeLe', 'role']);
    expect((r.creeFr as unknown as { clesRacine: string[] }).clesRacine).toEqual(['boutique', 'message']);

    expect(r.creeEn!.statut).toBe(201);
    expect(r.creeEn!.corps.message).toBe('Shop Studio created.');

    expect(r.listeBob!.statut).toBe(200);
    expect((r.listeBob as unknown as { clesRacine: string[] }).clesRacine).toEqual(['boutiques']);
    expect((r.listeBob as unknown as { cles: string[] }).cles).toEqual(['id', 'nom', 'creeLe', 'role']);
    const rolesBob = (r.listeBob!.corps.boutiques as Record<string, unknown>[]).map((b) => [b.nom, b.role]);
    expect(rolesBob).toEqual([
      ['Atelier', 'vendeur'],
      ['Studio', 'gerant'],
    ]);

    expect(r.modifFr!.statut).toBe(200);
    expect(r.modifFr!.corps.message).toBe('Boutique renommée en Atelier Neuf.');
    expect((r.modifFr!.corps.boutique as Record<string, unknown>).role).toBe('gerant');
    expect((r.modifFr as unknown as { cles: string[] }).cles).toEqual(['id', 'nom', 'creeLe', 'role']);
    expect((r.modifFr as unknown as { clesRacine: string[] }).clesRacine).toEqual(['boutique', 'message']);

    expect(r.modifEn!.statut).toBe(200);
    expect(r.modifEn!.corps.message).toBe('Shop renamed to Atelier Deux.');

    expect(r.attaqueRole!.statut).toBe(403);
  }, 60_000);
});
