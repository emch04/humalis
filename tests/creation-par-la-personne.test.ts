import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { Machine } from '../src/machine/machine.js';
import { lireApiExterne } from '../src/cibles/serveur/api-externe.js';
import { BASES } from './aide-bases.js';
import { jouer } from './aide-serveur-produit.js';

/**
 * « quand atelier est cree : » connaît la personne connectée (« utilisateur »), et « refuser 409 "…" » y annule la création avec ce statut :
 * la fiche, les fiches liées et tout ce que le bloc a déjà écrit partent ensemble. L'identité vient de la session, jamais de l'envoi.
 */
const SOURCE = `serveur "ateliers" :
    donnee trace :
        auteur : texte
        quoi : texte
    donnee atelier :
        nom : texte
        auteur : texte
    route "ateliers" :
        connecte peut lire atelier
        connecte peut creer atelier
        quand atelier est cree :
            changer atelier.auteur par utilisateur.id
            creer trace avec auteur = utilisateur.email et quoi = atelier.nom
            calcul combien = nombre de atelier ou auteur est utilisateur.id
            si combien est superieur a 2 :
                refuser 409 "Déjà deux ateliers"
            si atelier.nom est "interdit" :
                refuser "Ce nom est réservé"
    route "traces" :
        connecte peut lire trace

page "accueil" :
    titre "Ateliers"
`;

const SCENARIO = (stockages: string[]) => String.raw`
import { creerServeur } from './dist/src/serveur.js';
import { creerStockageMemoire } from './dist/src/humalis/stockage.js';
import { createMemoryUsersStore } from '@astratra/saas-kit';
import { hashPassword } from '@astratra/security';
const usersStore = createMemoryUsersStore();
const ids = {};
for (const nom of ['awa', 'ben']) ids[nom] = String((await usersStore.create({ email: nom + '@essai.test', role: 'user', passwordHash: await hashPassword('Motdepasse-2026!') })).id);
const stockages = { ${stockages.map((s) => `${s}: creerStockageMemoire()`).join(', ')} };
const app = creerServeur({ jwtSecret: 'a'.repeat(48), usersStore, stockages });
const srv = app.listen(0);
const base = 'http://127.0.0.1:' + srv.address().port;
const q = async (m, chemin, corps, jeton) => {
  const x = await fetch(base + chemin, { method: m, headers: { 'content-type': 'application/json', 'x-humalis-mobile': '1', ...(jeton ? { authorization: 'Bearer ' + jeton } : {}) }, ...(corps === undefined ? {} : { body: JSON.stringify(corps) }) });
  return { statut: x.status, corps: await x.json().catch(() => null) };
};
const entrer = async (nom) => (await q('POST', '/auth/login', { email: nom + '@essai.test', password: 'Motdepasse-2026!' })).corps.data.token;
const awa = await entrer('awa'), ben = await entrer('ben');
const r = { ids };
r.un = await q('POST', '/api/ateliers', { nom: 'Bois', auteur: '' }, awa);
// L'identité envoyée par le client ne compte pas.
r.vole = await q('POST', '/api/ateliers', { nom: 'Fer', auteur: ids.ben }, awa);
r.enPlus = await q('POST', '/api/ateliers', { nom: 'X', auteur: '', utilisateur: { id: ids.ben }, moi: { id: ids.ben } }, awa);
r.trop = await q('POST', '/api/ateliers', { nom: 'Cuir', auteur: ids.ben }, awa);
r.reserve = await q('POST', '/api/ateliers', { nom: 'interdit', auteur: '' }, ben);
r.sansCompte = await q('POST', '/api/ateliers', { nom: 'Cuir', auteur: ids.ben });
r.ateliers = (await stockages.atelier.lister()).map((f) => [f.nom, f.auteur]).sort();
r.traces = (await stockages.trace.lister()).map((f) => [f.auteur, f.quoi]).sort();
srv.close();
console.log(JSON.stringify(r));
`;

/** Une limite par personne, une limite par heure, un essai qui commence à la création et une réservation commune à tous. */
const LIMITES = `serveur "ateliers" :
    donnee essai :
        atelier : texte
        statut : texte
        debut : date
        fin : date
    donnee atelier :
        nom : texte
        auteur : texte
        cree_le : date au depart maintenant
    donnee place :
        numero : nombre
    route "ateliers" :
        connecte peut lire atelier
        connecte peut creer atelier
        quand atelier est cree :
            changer atelier.auteur par utilisateur.id
            calcul total = nombre de atelier ou auteur est utilisateur.id
            calcul recents = nombre de atelier ou auteur est utilisateur.id et cree_le est superieur a maintenant moins 1 heure
            si total est superieur a 5 ou recents est superieur a 3 :
                refuser 429 "Trop d'ateliers créés"
            creer essai avec atelier = atelier.id et statut = "essai" et debut = maintenant et fin = maintenant plus 336 heures
    route "essais" :
        connecte peut lire essai
    route "places" :
        connecte peut lire place
        connecte peut creer place
        quand place est cree :
            calcul prises = nombre de place ou numero est place.numero
            si prises est superieur a 1 :
                refuser 409 "Cette place est prise"

page "accueil" :
    titre "Ateliers"
`;

const ATTAQUE = (stockages: string[]) => SCENARIO(stockages).replace(/r\.un = [\s\S]*?srv\.close\(\);/, () => String.raw`
const nombre = async (f = () => true) => (await stockages.atelier.lister()).filter(f).length;
const statuts = (l) => l.map((x) => x.statut).sort().join(',');
// Douze créations de la même personne en même temps, et une d'une autre : la limite tient, l'autre personne passe.
const [ensemble, autre] = await Promise.all([Promise.all(Array.from({ length: 12 }, (_, i) => q('POST', '/api/ateliers', { nom: 'A' + i, auteur: ids.ben }, awa))), q('POST', '/api/ateliers', { nom: 'B', auteur: '' }, ben)]);
r.ensemble = statuts(ensemble); r.autre = autre.statut;
r.refus = ensemble.find((x) => x.statut !== 201).corps;
r.apresLaCourse = [await nombre((f) => f.auteur === ids.awa), await nombre((f) => f.auteur === ids.ben), (await stockages.essai.lister()).length];
// Une heure plus tard : les anciennes ne comptent plus dans l'heure, le total si.
for (const f of await stockages.atelier.lister()) await stockages.atelier.modifier(f.id, { creeLe: new Date(Date.now() - 3601000).toISOString() });
r.plusTard = statuts(await Promise.all(Array.from({ length: 6 }, (_, i) => q('POST', '/api/ateliers', { nom: 'C' + i, auteur: '' }, awa))));
r.total = await nombre((f) => f.auteur === ids.awa);
r.essai = (await stockages.essai.lister()).map((e) => [e.statut, Date.parse(e.fin) - Date.parse(e.debut), Math.abs(Date.now() - Date.parse(e.debut)) < 60000]);
// La même place, demandée par deux personnes en même temps.
r.place = statuts(await Promise.all(Array.from({ length: 8 }, (_, i) => q('POST', '/api/places', { numero: 7 }, i % 2 ? awa : ben))));
r.places = (await stockages.place.lister()).length;
srv.close();`);

/** « quand … est modifiee » : la même garde sur une modification, avec une trace et un nom qui reste unique. */
const MODIFICATION = `serveur "ateliers" :
    donnee trace :
        auteur : texte
        quoi : texte
    donnee atelier :
        nom : texte
        auteur : texte
    route "ateliers" :
        connecte peut lire atelier
        connecte peut creer atelier
        connecte peut modifier atelier
        quand atelier est modifie :
            creer trace avec auteur = utilisateur.email et quoi = atelier.nom
            changer atelier.auteur par utilisateur.id
            calcul pareils = nombre de atelier ou nom est atelier.nom
            si pareils est superieur a 1 :
                refuser 409 "Un atelier porte déjà ce nom"
    route "traces" :
        connecte peut lire trace

page "accueil" :
    titre "Ateliers"
`;

const RENOMMER = (stockages: string[]) => SCENARIO(stockages).replace(/r\.un = [\s\S]*?srv\.close\(\);/, () => String.raw`
const un = (await q('POST', '/api/ateliers', { nom: 'Bois', auteur: '' }, awa)).corps, deux = (await q('POST', '/api/ateliers', { nom: 'Fer', auteur: '' }, awa)).corps, trois = (await q('POST', '/api/ateliers', { nom: 'Cuir', auteur: '' }, awa)).corps;
r.bon = await q('PATCH', '/api/ateliers/' + un.id, { nom: 'Chêne', auteur: ids.ben }, awa);
r.pris = await q('PATCH', '/api/ateliers/' + deux.id, { nom: 'Chêne' }, ben);
r.enPlus = (await q('PATCH', '/api/ateliers/' + deux.id, { nom: 'X', utilisateur: { id: ids.ben } }, awa)).statut;
r.inconnu = (await q('PATCH', '/api/ateliers/nulle-part', { nom: 'X' }, awa)).statut;
r.sans = (await q('PATCH', '/api/ateliers/' + deux.id, { nom: 'X' })).statut;
// Deux ateliers renommés du même nom, en même temps : un seul l'obtient.
r.ensemble = (await Promise.all([deux, trois, deux, trois].map((a) => q('PATCH', '/api/ateliers/' + a.id, { nom: 'Lin' }, ben)))).map((x) => x.statut).sort();
r.noms = (await stockages.atelier.lister()).map((f) => f.nom).sort();
r.traces = (await stockages.trace.lister()).map((f) => f.auteur + ' ' + f.quoi).sort();
srv.close();`);

const erreurs = (source: string) => compiler(source).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message);

describe('à la création, la personne connectée et le refus avec statut', () => {
  it.each(BASES)('tout ou rien, identité de la session, statut du refus : %s', (_, base) => {
    const r = jouer(SOURCE, `creation-personne-${base}`, SCENARIO, base) as Record<string, any>;
    expect([r.un.statut, r.un.corps.auteur]).toEqual([201, r.ids.awa]);
    expect([r.vole.statut, r.vole.corps.auteur]).toEqual([201, r.ids.awa]);
    expect(r.enPlus.statut).toBeGreaterThanOrEqual(400);
    expect(r.trop).toEqual({ statut: 409, corps: { erreur: 'Déjà deux ateliers' } });
    expect(r.reserve).toEqual({ statut: 400, corps: { erreur: 'Ce nom est réservé' } });
    expect([401, 403]).toContain(r.sansCompte.statut);
    // Le refus vient après « changer » et « creer trace » : rien n'en reste.
    expect(r.ateliers).toEqual([['Bois', r.ids.awa], ['Fer', r.ids.awa]]);
    expect(r.traces).toEqual([['awa@essai.test', 'Bois'], ['awa@essai.test', 'Fer']]);
  }, 240_000);

  it.each(BASES)('une limite tient quand les créations arrivent ensemble, et rien ne reste d’un refus : %s', (_, base) => {
    const r = jouer(LIMITES, `creation-limite-${base}`, ATTAQUE, base) as Record<string, any>;
    expect(r.ensemble).toBe([201, 201, 201, ...Array(9).fill(429)].join(','));
    expect(r.autre).toBe(201);
    expect(r.refus).toEqual({ erreur: "Trop d'ateliers créés" });
    expect(r.apresLaCourse).toEqual([3, 1, 4]);
    expect(r.plusTard).toBe('201,201,429,429,429,429');
    expect(r.total).toBe(5);
    expect(r.essai).toEqual(Array(6).fill(['essai', 14 * 86_400_000, true]).map((e) => [e[0], expect.closeTo(e[1], -2), true]));
    expect(r.place).toBe([201, ...Array(7).fill(409)].join(','));
    expect(r.places).toBe(1);
  }, 240_000);

  it.each(BASES)('une modification a la même garde : %s', (_, base) => {
    const r = jouer(MODIFICATION, `modification-personne-${base}`, RENOMMER, base) as Record<string, any>;
    expect([r.bon.statut, r.bon.corps.nom, r.bon.corps.auteur]).toEqual([200, 'Chêne', r.ids.awa]);
    expect(r.pris).toEqual({ statut: 409, corps: { erreur: 'Un atelier porte déjà ce nom' } });
    expect(r.enPlus).toBe(400);
    expect(r.inconnu).toBe(404);
    expect([401, 403]).toContain(r.sans);
    // Deux demandes sur le même atelier : renommer une seconde fois du même nom est permis ; sur l'autre, refusé.
    expect(r.ensemble).toEqual([200, 200, 409, 409]);
    expect(r.noms.filter((n: string) => n === 'Lin')).toHaveLength(1);
    expect(r.traces).toEqual(['awa@essai.test Chêne', 'ben@essai.test Lin', 'ben@essai.test Lin']);
  }, 240_000);

  it('« humalis lancer » garde aussi les modifications', async () => {
    const machine = new Machine({ adresse: () => 'http://localhost:5173', lireApiExterne, journal: () => undefined });
    await machine.charger(MODIFICATION);
    const essai = machine.serveur!.comptesDEssai[0]!;
    const appeler = async (methode: string, chemin: string, corps?: unknown, jeton?: string) => {
      const x = await machine.traiter({ methode, chemin, requete: new URLSearchParams(), entetes: { ...(jeton ? { authorization: `Bearer ${jeton}` } : {}), cookie: 'astratra_csrf=essai', 'x-csrf-token': 'essai' }, ...(corps ? { corps } : {}) } as never);
      return { statut: x.statut, corps: typeof x.corps === 'string' && x.corps ? JSON.parse(x.corps) : x.corps } as { statut: number; corps: any };
    };
    try {
      const jeton = (await appeler('POST', '/auth/login', { email: essai.email, password: essai.motDePasse })).corps.data.token;
      const [a, b] = [(await appeler('POST', '/api/ateliers', { nom: 'Bois', auteur: '' }, jeton)).corps, (await appeler('POST', '/api/ateliers', { nom: 'Fer', auteur: '' }, jeton)).corps];
      const traces = async () => (await appeler('GET', '/api/traces', undefined, jeton)).corps.length;
      const avant = await traces();
      expect((await appeler('PATCH', `/api/ateliers/${a.id}`, { nom: 'Chêne' }, jeton)).statut).toBe(200);
      expect(await appeler('PATCH', `/api/ateliers/${b.id}`, { nom: 'Chêne' }, jeton)).toEqual({ statut: 409, corps: { erreur: 'Un atelier porte déjà ce nom' } });
      expect((await appeler('GET', `/api/ateliers/${b.id}`, undefined, jeton)).corps.nom).toBe('Fer');
      expect(await traces()).toBe(avant + 1);
      expect((await appeler('PATCH', '/api/ateliers/nulle-part', { nom: 'X' }, jeton)).statut).toBe(404);
    } finally {
      await machine.arreter?.();
    }
  });

  it('« humalis lancer » répond pareil', async () => {
    const machine = new Machine({ adresse: () => 'http://localhost:5173', lireApiExterne, journal: () => undefined });
    const charge = await machine.charger(SOURCE);
    expect(machine.serveur, JSON.stringify(charge)).toBeDefined();
    const essai = machine.serveur!.comptesDEssai[0]!;
    const appeler = async (methode: string, chemin: string, corps?: unknown, jeton?: string) => {
      const x = await machine.traiter({ methode, chemin, requete: new URLSearchParams(), entetes: { ...(jeton ? { authorization: `Bearer ${jeton}` } : {}), cookie: 'astratra_csrf=essai', 'x-csrf-token': 'essai' }, ...(corps ? { corps } : {}) } as never);
      return { statut: x.statut, corps: typeof x.corps === 'string' && x.corps ? JSON.parse(x.corps) : x.corps } as { statut: number; corps: any };
    };
    try {
      const jeton = (await appeler('POST', '/auth/login', { email: essai.email, password: essai.motDePasse })).corps.data.token;
      const avant = (await appeler('GET', '/api/ateliers', undefined, jeton)).corps.length;
      const un = await appeler('POST', '/api/ateliers', { nom: 'Bois', auteur: 'autre' }, jeton);
      expect([un.statut, un.corps.auteur]).toEqual([201, String(un.corps.auteur)]);
      expect(un.corps.auteur).not.toBe('autre');
      await appeler('POST', '/api/ateliers', { nom: 'Fer', auteur: '' }, jeton);
      expect(await appeler('POST', '/api/ateliers', { nom: 'Cuir', auteur: '' }, jeton)).toEqual({ statut: 409, corps: { erreur: 'Déjà deux ateliers' } });
      expect((await appeler('GET', '/api/ateliers', undefined, jeton)).corps.length).toBe(avant + 2);
    } finally {
      await machine.arreter?.();
    }
  });

  it('dit pourquoi « utilisateur » manque quand personne n’est connecté', () => {
    expect(erreurs(SOURCE.replace('connecte peut creer atelier', 'tout le monde peut creer atelier')).join('\n')).toContain('tout le monde peut créer « atelier » sur cette route');
    expect(erreurs(SOURCE.replace('connecte peut creer atelier', 'tout le monde peut modifier atelier')).join('\n')).toContain('même sans se connecter');
    const enFile = SOURCE.replace(/ {12}changer atelier\.auteur[\s\S]*?réservé"\n/, `            en file d'attente avec 2 essais :\n                creer trace avec auteur = utilisateur.email et quoi = "x"\n`);
    expect(erreurs(enFile).join('\n')).toContain('se fait plus tard, sans personne connectée');
    expect(erreurs(enFile.replace('            en file', '            calcul qui = utilisateur.email\n            en file').replace('auteur = utilisateur.email', 'auteur = qui'))).toEqual([]);
    expect(erreurs(enFile.replace(/creer trace .*/, 'refuser 409 "Non"')).join('\n')).toContain('ne s\'écrit que dans');
  });

  it('des heures et des minutes donnent un moment précis, sur le serveur seulement', () => {
    expect(erreurs(LIMITES)).toEqual([]);
    expect(erreurs(LIMITES.replace('moins 1 heure', 'moins 90 minutes'))).toEqual([]);
    expect(erreurs(LIMITES.replace('            calcul recents', '            calcul delai = 2\n            calcul recents').replace('moins 1 heure', 'moins delai heures'))).toEqual([]);
    expect(erreurs('page "a" :\n    texte "{maintenant plus 2 heures}"').join('\n')).toContain('se calcule sur le serveur');
  });

  it('garde le statut entre 400 et 599', () => {
    for (const statut of [200, 302, 600]) expect(erreurs(SOURCE.replace('refuser 409', `refuser ${statut}`)).join('\n')).toContain('entre 400 et 599');
  });
});
