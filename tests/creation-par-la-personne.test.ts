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

  it('garde le statut entre 400 et 599', () => {
    for (const statut of [200, 302, 600]) expect(erreurs(SOURCE.replace('refuser 409', `refuser ${statut}`)).join('\n')).toContain('entre 400 et 599');
  });
});
