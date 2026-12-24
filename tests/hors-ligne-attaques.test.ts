import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { APPAREIL_JS } from '../src/cibles/commun/appareil-web.js';
import { pageJouable } from './aide-page-web.js';
import { atelier, serveurCoupe, type ServeurCoupe } from './aide-serveur-coupe.js';

/** Attaques de la file « hors ligne », sur le web : la vraie page produite et le vrai module, devant un vrai serveur. */
let s: ServeurCoupe, cookie = '', garde = new Map<string, string>();
const vrai = globalThis.fetch, CLE = 'humalis-envois-source:ada';
/** Un onglet à la fois, comme le navigateur le garantit. */
let tour: Promise<unknown> = Promise.resolve();
const navigateur = { onLine: true, locks: { request: (_: string, f: () => Promise<unknown>) => { const r = tour.then(f, f); tour = r.catch(() => {}); return r; } } };
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
beforeAll(async () => { s = await serveurCoupe(); });
afterAll(async () => { await s.couper().catch(() => {}); });
beforeEach(() => {
  s.neuf(); s.comptes.clear(); s.perimes.clear(); cookie = 'qui=ada'; garde = new Map();
  Object.assign(s.suite, { perdre: 0, refuser: undefined, lenteur: 0 });
  const annonces = new EventTarget();
  vi.stubGlobal('navigator', navigateur);
  vi.stubGlobal('addEventListener', annonces.addEventListener.bind(annonces));
  vi.stubGlobal('dispatchEvent', annonces.dispatchEvent.bind(annonces));
});
afterEach(() => { vi.unstubAllGlobals(); globalThis.fetch = vrai; vi.useRealTimers(); });

async function ouvrir() {
  globalThis.fetch = vrai;
  const p = await pageJouable(atelier(s.base), () => ({}), 'accueil', undefined, { cookie: () => cookie, garde });
  const partages = (await import(/* @vite-ignore */ p.adresses.partages)) as Record<string, { v: any }>;
  const { utilisateur } = (await import(/* @vite-ignore */ p.adresses.partages.replace('partages.js', 'serveur.js'))) as { utilisateur: Record<string, (...a: unknown[]) => Promise<unknown>> };
  await p.preparer();
  await p.charger();
  return { ...p, utilisateur, nom: () => partages.compte!.v?.profil?.nom, changer: async (nom: string) => { p.boites[0]!.v = nom; return p.jouer('quandCliqueChanger'); } };
}
const envois = () => s.recus.filter((r) => r.methode !== 'GET').map((r) => `${r.compte} ${r.methode} ${r.adresse}`);

describe('la file d’une API existante', () => {
  it('une adresse qui remonte d’un dossier sous un autre costume ne part jamais', async () => {
    await ouvrir();
    s.neuf();
    const faux = (methode: string, adresse: string) => ({ id: 'x', source: 'atelier', methode, adresse, retouches: [], depuis: Date.now() });
    garde.set(CLE, JSON.stringify([
      faux('DELETE', 'avis/%2e%2e'), faux('DELETE', 'avis/%2E.'), faux('DELETE', 'avis/.%2e'), faux('DELETE', 'avis/.\t.'), faux('DELETE', 'avis/.\n.'), faux('POST', 'avis/%2e%2e/lue'),
      faux('DELETE', 'avis/a1%2f..%2f..%2fcompte'), faux('DELETE', 'avis/a%'), faux('DELETE', 'avis/%00'), faux('DELETE', 'avis/ '),
    ]));
    await ouvrir();
    await pause(50);
    expect(envois()).toEqual([]);
    expect(garde.has(CLE)).toBe(false);
  });
  it('un identifiant avec des lettres rares part toujours', async () => {
    await ouvrir();
    s.neuf();
    garde.set(CLE, JSON.stringify([{ id: 'x', source: 'atelier', methode: 'DELETE', adresse: `avis/${encodeURIComponent("é'(1) a/b?c#d..e~!*")}`, retouches: [], depuis: Date.now() }]));
    await ouvrir();
    expect(envois()).toEqual([`ada DELETE /avis/${encodeURIComponent("é'(1) a/b?c#d..e~!*")}`]);
  });
  it('le compte est supprimé : ce qui attendait en son nom quitte le navigateur', async () => {
    const p = await ouvrir();
    garde.set(CLE, JSON.stringify([{ id: 'x', source: 'atelier', methode: 'PATCH', adresse: 'profil', corps: { nom: 'Secret' }, retouches: [], depuis: Date.now(), pasAvant: Date.now() + 60_000 }]));
    garde.set('humalis-envois-source:bob', '[{"id":"y"}]');
    await p.utilisateur.supprimerMonCompte!(undefined);
    expect([...garde.keys()].filter((c) => c.startsWith('humalis-envois'))).toEqual(['humalis-envois-source:bob']);
  });
  it('l’heure de l’appareil avait un an d’avance : l’envoi part quand même, une fois l’heure juste', async () => {
    const an = 365 * 86400_000;
    await ouvrir();
    s.neuf();
    garde.set(CLE, JSON.stringify([{ id: 'x', source: 'atelier', methode: 'PATCH', adresse: 'profil', corps: { nom: 'Lin' }, retouches: [], depuis: Date.now() + an, pasAvant: Date.now() + an, essais: 1 }]));
    await ouvrir();
    expect(envois()).toEqual(['ada PATCH /profil']);
  });
});

describe('la file du serveur de ce fichier', () => {
  /** Le vrai module, dans une page de l'essai ; « repondre » choisit quand et quoi. */
  async function appareil(repondre: (methode: string, adresse: string) => Promise<number>) {
    const annonces = new EventTarget(), recus: string[] = [];
    const page = { addEventListener: annonces.addEventListener.bind(annonces), dispatchEvent: annonces.dispatchEvent.bind(annonces) };
    const memoire = { getItem: (c: string) => garde.get(c) ?? null, setItem: (c: string, v: string) => void garde.set(c, v), removeItem: (c: string) => void garde.delete(c) };
    const fetchFaux = async (adresse: string, o: RequestInit) => { recus.push(`${cookie} ${o.method} ${adresse} ${o.body}`); return new Response('{}', { status: await repondre(o.method!, adresse) }); };
    const code = APPAREIL_JS.replaceAll('import.meta.env', '({})').replace(/^import [^\n]*$/gm, '').replace(/^export const appareil = /m, 'return ').replace(/^export /gm, '');
    const module = new Function('window', 'localStorage', 'document', 'navigator', 'fetch', 'nombreSurIcone', code)(page, memoire, { cookie: 'astratra_csrf=x' }, { onLine: true }, fetchFaux, () => {}) as { envoyerHorsLigne: (...a: unknown[]) => Promise<boolean> };
    const session = (compte: string | null) => { cookie = compte ?? ''; page.dispatchEvent(new CustomEvent('humalis:session', { detail: compte })); };
    return { ...module, session, recus, page };
  }
  const deux = () => garde.set('humalis-envois:ada', JSON.stringify(['un', 'deux'].map((t) => ({ id: `cle-${t}-0123456789`, methode: 'POST', adresse: '/api/notes', corps: { texte: `${t} d’Ada` }, depuis: Date.now() }))));

  it('Ada sort et Bob entre pendant que la file d’Ada part : rien d’elle ne part au nom de Bob, ni ne se range chez lui', async () => {
    deux();
    garde.set('humalis-envois:bob', JSON.stringify([{ id: 'cle-bob-0123456789', methode: 'POST', adresse: '/api/notes', corps: { texte: 'de Bob' }, depuis: Date.now() }]));
    let finir = (_: number): void => {};
    const a = await appareil((_, __) => (cookie === 'ada' ? new Promise((oui) => { finir = oui; }) : Promise.resolve(201)));
    a.session('ada');
    await pause(10);
    a.session(null);
    a.session('bob');
    finir(201);
    await pause(30);
    expect(a.recus.filter((r) => r.startsWith('bob')).join()).not.toMatch(/Ada/);
    expect(a.recus.filter((r) => r.startsWith('bob'))).toHaveLength(1);
    // Le second envoi d'Ada l'attend toujours, sous son nom à elle.
    expect(JSON.parse(garde.get('humalis-envois:ada') ?? '[]').map((e: any) => e.corps.texte)).toEqual(['deux d’Ada']);
    expect(garde.get('humalis-envois:bob') ?? '[]').toBe('[]');
  });
  it('le compte est supprimé : ses envois quittent le navigateur', async () => {
    deux();
    const a = await appareil(async () => 503);
    a.session('ada');
    await pause(10);
    a.page.dispatchEvent(new CustomEvent('humalis:compte-supprime', { detail: 'ada' }));
    expect(garde.has('humalis-envois:ada')).toBe(false);
  });
});
