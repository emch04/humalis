import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { atelier, serveurCoupe, type ServeurCoupe } from './aide-serveur-coupe.js';
import { pageJouable } from './aide-page-web.js';

/** « … hors ligne » vers une source, sur le web : la vraie page produite, devant un vrai serveur qu'on coupe et qu'on rallume. */
let s: ServeurCoupe, cookie = '', garde = new Map<string, string>();
beforeAll(async () => { s = await serveurCoupe(); });
afterAll(async () => { await s.couper().catch(() => {}); });
beforeEach(() => { s.neuf(); s.comptes.clear(); s.perimes.clear(); Object.assign(s.suite, { perdre: 0, refuser: undefined, lenteur: 0 }); cookie = 'qui=ada'; garde = new Map(); enLigne = true; vi.stubGlobal('navigator', navigateur); });
const vrai = globalThis.fetch;
afterEach(() => { vi.unstubAllGlobals(); globalThis.fetch = vrai; });

/** Un onglet à la fois, comme le navigateur le garantit. */
let enLigne = true, tour: Promise<unknown> = Promise.resolve();
const navigateur = { get onLine() { return enLigne; }, locks: { request: (_: string, f: () => Promise<unknown>) => { const r = tour.then(f, f); tour = r.catch(() => {}); return r; } } };
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Ouvre l'application : la session se lit, puis la page se charge. */
async function ouvrir() {
  globalThis.fetch = vrai;
  const p = await pageJouable(atelier(s.base), () => ({}), 'accueil', undefined, { cookie: () => cookie, garde });
  const partages = (await import(/* @vite-ignore */ p.adresses.partages)) as Record<string, { v: any }>;
  const vue = () => ({ nom: partages.compte!.v?.profil?.nom, nonLues: partages.compteur!.v?.nonlues, avis: (partages.lignes!.v as any[]).map((a) => `${a.id}${a.lue ? ' lue' : ''}`), suite: p.valeur('suite') });
  await p.preparer();
  await p.charger();
  const ligne = (id: string) => (partages.lignes!.v as any[]).find((a) => a.id === id);
  return {
    ...p, vue,
    changer: async (nom: string) => { p.boites[0]!.v = nom; return p.jouer('quandCliqueChanger'); },
    lire: (id: string) => p.jouerLigne('quandCliqueLire', ligne(id), (partages.lignes!.v as any[]).findIndex((a) => a.id === id) + 1),
    retirer: (id: string) => p.jouerLigne('quandCliqueRetirer', ligne(id), (partages.lignes!.v as any[]).findIndex((a) => a.id === id) + 1),
  };
}
/** Ce que le navigateur garde, sauf la marque du compte à qui revient la mémoire des agents (posée à chaque session). */
const gardes = () => [...garde.keys()].filter((cle) => cle !== 'humalis:agents:compte');
const envois = () => s.recus.filter((r) => r.methode !== 'GET').map((r) => `${r.compte} ${r.methode} ${r.adresse}${r.corps?.nom !== undefined ? ` ${r.corps.nom}` : ''}`);
const DEPART = { nom: 'ada au départ', nonLues: 3, avis: ['a1', 'a2', 'a3'], suite: '' };

describe('le serveur répond', () => {
  it('l’envoi part tout de suite, une fois, avec sa clé', async () => {
    const p = await ouvrir();
    expect(p.vue()).toEqual(DEPART);
    expect(await p.changer('Lin')).toEqual([]);
    expect(p.vue()).toMatchObject({ nom: 'Lin', suite: 'fait' });
    expect(s.faits).toEqual(['ada PATCH /profil Lin']);
    expect(s.recus.at(-1)!.cle).toMatch(/^[0-9a-f-]{36}$/);
    expect(gardes().length).toBe(0);
  });
  it('un refus se dit, n’attend jamais, et la page relit la vérité', async () => {
    const p = await ouvrir();
    s.suite.refuser = [[422, { message: 'Ce nom est interdit.' }]];
    await p.changer('Mauvais');
    expect(p.vue().suite).toBe('refus : Ce nom est interdit.');
    expect(gardes().length).toBe(0);
    await vi.waitFor(() => expect(p.vue().nom).toBe('ada au départ'));
    expect(s.faits).toEqual([]);
  });
});

describe('le serveur est coupé', () => {
  it('l’écran change, la modification est gardée, et elle part avant la relecture au retour, app rouverte', async () => {
    const p = await ouvrir();
    await s.couper();
    expect(await p.changer('Lin')).toEqual(['info Pas de réseau : ce sera envoyé dès que la connexion revient.']);
    expect(await p.lire('a1')).toEqual([]);
    expect(await p.retirer('a2')).toEqual([]);
    expect(p.vue()).toEqual({ nom: 'Lin', nonLues: 2, avis: ['a1 lue', 'a3'], suite: 'fait' });
    s.neuf();
    await s.rallumer();
    s.suite.lenteur = 30;
    const vues: string[] = [];
    const q = await ouvrir();
    vues.push(q.vue().nom);
    expect(q.vue()).toEqual({ nom: 'Lin', nonLues: 1, avis: ['a1 lue', 'a3'], suite: '' });
    expect(envois()).toEqual(['ada PATCH /profil Lin', 'ada POST /avis/a1/lue', 'ada DELETE /avis/a2']);
    // Les envois d'abord, les lectures ensuite.
    expect(s.recus.map((r) => r.methode).join(' ')).toBe('PATCH POST DELETE GET GET GET');
    expect(gardes().length).toBe(0);
  });
  it('une lecture déjà en route au moment du geste ne ramène pas l’ancienne valeur', async () => {
    const p = await ouvrir();
    s.suite.lenteur = 150;
    const relecture = p.charger();
    await pause(40);
    await p.changer('Lin');
    expect(s.faits).toEqual(['ada PATCH /profil Lin']);
    await relecture;
    expect(p.vue().nom).toBe('Lin');
  });
  it('le navigateur se sait hors ligne : rien n’est tenté, et la suite n’attend pas', async () => {
    const p = await ouvrir();
    enLigne = false;
    await s.couper();
    const debut = Date.now();
    await p.changer('Lin');
    expect(Date.now() - debut).toBeLessThan(200);
    expect(p.vue()).toMatchObject({ nom: 'Lin', suite: 'fait' });
    await s.rallumer();
  });
  it('deux changements du même champ gardent l’ordre', async () => {
    const p = await ouvrir();
    await s.couper();
    await p.changer('Un'); await p.changer('Deux');
    await s.rallumer();
    const q = await ouvrir();
    expect(s.faits).toEqual(['ada PATCH /profil Un', 'ada PATCH /profil Deux']);
    expect(q.vue().nom).toBe('Deux');
  });
  it('réponse perdue après réception : la même clé repart, le travail ne se fait qu’une fois', async () => {
    const p = await ouvrir();
    s.suite.perdre = 1;
    await p.lire('a1');
    expect(p.vue()).toMatchObject({ nonLues: 2, avis: ['a1 lue', 'a2', 'a3'] });
    const q = await ouvrir();
    const lus = s.recus.filter((r) => r.methode === 'POST');
    expect(lus.map((r) => r.adresse)).toEqual(['/avis/a1/lue', '/avis/a1/lue']);
    expect(new Set(lus.map((r) => r.cle)).size).toBe(1);
    expect(s.faits).toEqual(['ada POST /avis/a1/lue']);
    expect(q.vue().nonLues).toBe(2);
  });
  it('un relais qui répond 502 à la place du serveur : c’est une coupure, pas un refus', async () => {
    const p = await ouvrir();
    s.suite.refuser = [[502, '<html>Bad Gateway</html>']];
    await p.changer('Lin');
    expect(p.vue().suite).toBe('fait');
    expect((await ouvrir()).vue().nom).toBe('Lin');
    expect(s.faits).toEqual(['ada PATCH /profil Lin']);
  });
  it('un portail Wi-Fi rend une page à la place du serveur : l’envoi attend, puis part une fois', async () => {
    const p = await ouvrir();
    s.suite.refuser = [[200, '<!DOCTYPE html><html><title>Wi-Fi</title></html>']];
    await p.changer('Lin');
    expect(p.vue().suite).toBe('fait');
    expect(s.faits).toEqual([]);
    expect((await ouvrir()).vue().nom).toBe('Lin');
    // La première page repose sa question une seconde plus tard : rien ne part deux fois.
    await new Promise((r) => setTimeout(r, 1500));
    expect(s.faits).toEqual(['ada PATCH /profil Lin']);
  });
  it('refusé au retour : la personne le lit, et la page montre la vérité', async () => {
    const p = await ouvrir();
    await s.couper();
    await p.changer('Lin');
    await s.rallumer();
    s.suite.refuser = [[403, { message: 'Tu n’as plus ce droit.' }]];
    const q = await ouvrir();
    expect(q.messages.map(([g, t]) => `${g} ${t}`)).toContain('erreur Un envoi gardé a été refusé : Tu n’as plus ce droit.');
    await vi.waitFor(() => expect(q.vue().nom).toBe('ada au départ'));
    expect(gardes().length).toBe(0);
  });
  it('une erreur du serveur au retour : huit essais espacés, puis un refus', async () => {
    const p = await ouvrir();
    await s.couper();
    await p.changer('Lin');
    await s.rallumer();
    s.suite.refuser = Array.from({ length: 12 }, () => [500, {}]);
    const plusTard = () => { const cle = gardes()[0]!; garde.set(cle, JSON.stringify(JSON.parse(garde.get(cle)!).map((e: object) => ({ ...e, pasAvant: 0 })))); };
    for (let i = 1; i < 8; i++) {
      expect((await ouvrir()).vue().nom, 'l’écran garde la modification').toBe('Lin');
      expect(envois(), 'un seul essai par ouverture').toHaveLength(i);
      plusTard();
    }
    const q = await ouvrir();
    await vi.waitFor(() => expect(q.vue().nom).toBe('ada au départ'));
    expect(envois()).toHaveLength(8);
    expect(q.messages.map(([, t]) => t).join()).toMatch(/Un envoi gardé a été refusé : Le serveur n'a pas répondu/);
  });
});

describe('attaques', () => {
  it('un autre compte se connecte avec un envoi en attente : rien ne part, rien ne se voit', async () => {
    const p = await ouvrir();
    await s.couper();
    await p.changer('Lin');
    await s.rallumer();
    s.neuf();
    cookie = 'qui=bob';
    const q = await ouvrir();
    expect(q.vue().nom).toBe('bob au départ');
    await pause(50);
    expect(envois()).toEqual([]);
    // La même personne revient : son envoi part, en son nom.
    cookie = 'qui=ada';
    expect((await ouvrir()).vue().nom).toBe('Lin');
    expect(s.faits).toEqual(['ada PATCH /profil Lin']);
  });
  it('le cookie a changé dans un autre onglet : l’envoi gardé ne part pas avec le nouveau', async () => {
    const p = await ouvrir();
    await s.couper();
    await p.changer('Lin');
    await s.rallumer();
    s.neuf();
    cookie = 'qui=bob';
    await p.charger();
    await pause(50);
    expect(envois()).toEqual([]);
    expect(gardes().length).toBe(1);
  });
  it('session finie au retour : l’envoi attend la même personne', async () => {
    const p = await ouvrir();
    await s.couper();
    await p.changer('Lin');
    await s.rallumer();
    s.perimes.add('ada');
    await ouvrir();
    expect(s.faits).toEqual([]);
    expect(gardes().length).toBe(1);
    s.perimes.clear();
    expect((await ouvrir()).vue().nom).toBe('Lin');
    expect(gardes().length).toBe(0);
  });
  it('une file retouchée n’envoie rien qui ne soit écrit « hors ligne » dans le programme', async () => {
    await ouvrir();
    s.neuf();
    const faux = (e: object) => ({ id: 'x', source: 'atelier', methode: 'DELETE', adresse: 'compte', retouches: [], depuis: Date.now(), ...e });
    garde.set('humalis-envois-source:ada', JSON.stringify([
      faux({}), faux({ methode: 'POST', adresse: 'virements' }), faux({ methode: 'POST', adresse: 'avis/a1/lue/../../../cles' }), faux({ methode: 'POST', adresse: 'avis/../lue' }), faux({ methode: 'POST', adresse: 'avis/a1?x=/lue' }),
      faux({ methode: 'PATCH', adresse: 'https://ailleurs.exemple/profil' }), faux({ methode: 'PATCH', adresse: '//ailleurs.exemple/profil' }), faux({ source: 'autre' }), faux({ source: 'constructor' }), null, 'texte', { id: 3 },
    ]));
    const q = await ouvrir();
    await pause(50);
    expect(envois()).toEqual([]);
    expect(gardes().length).toBe(0);
    expect(q.vue()).toEqual(DEPART);
    garde.set('humalis-envois-source:ada', '{abîmé');
    expect((await ouvrir()).vue()).toEqual(DEPART);
  });
  it('gardé depuis plus de 30 jours : effacé, et dit', async () => {
    const p = await ouvrir();
    await s.couper();
    await p.changer('Lin');
    await s.rallumer();
    const cle = 'humalis-envois-source:ada', file = JSON.parse(garde.get(cle)!);
    garde.set(cle, JSON.stringify(file.map((e: object) => ({ ...e, depuis: Date.now() - 31 * 86400_000 }))));
    const q = await ouvrir();
    expect(q.messages.map(([, t]) => t)).toContain('Des envois trop anciens ont été effacés.');
    expect(s.faits).toEqual([]);
    expect(q.vue().nom).toBe('ada au départ');
  });
});
