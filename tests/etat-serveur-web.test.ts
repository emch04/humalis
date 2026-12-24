import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { atelier, serveurCoupe, type ServeurCoupe } from './aide-serveur-coupe.js';
import { pageJouable } from './aide-page-web.js';

/** Le serveur tombe pendant l'usage : la vraie page produite s'en aperçoit seule, devant un vrai serveur qu'on arrête. */
let s: ServeurCoupe, cookie = '', garde = new Map<string, string>(), ecouteurs = new Map<string, (() => void)[]>(), enLigne = true;
const vrai = globalThis.fetch;
// Un serveur par essai : la page de l'essai d'avant pose encore ses questions, mais à un autre.
beforeEach(async () => {
  s = await serveurCoupe();
  cookie = 'qui=ada'; garde = new Map(); ecouteurs = new Map(); enLigne = true;
  vi.stubGlobal('navigator', { get onLine() { return enLigne; } });
  vi.stubGlobal('addEventListener', (nom: string, f: () => void) => void ecouteurs.set(nom, [...(ecouteurs.get(nom) ?? []), f]));
});
afterEach(async () => { vi.unstubAllGlobals(); globalThis.fetch = vrai; await s.couper().catch(() => {}); });
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const dire = (nom: string) => ecouteurs.get(nom)?.forEach((f) => f());

async function ouvrir() {
  globalThis.fetch = vrai;
  const p = await pageJouable(atelier(s.base), () => ({}), 'accueil', undefined, { cookie: () => cookie, garde });
  const partages = (await import(/* @vite-ignore */ p.adresses.partages)) as Record<string, { v: any }>;
  await p.preparer();
  await p.charger();
  const avis = () => p.messages.map(([, t]) => t).filter((t) => t.includes('ne répond pas'));
  return { ...p, avis, nom: () => partages.compte!.v?.profil?.nom, changer: async (nom: string) => { p.boites[0]!.v = nom; return p.jouer('quandCliqueChanger'); } };
}
const lectures = () => s.recus.filter((r) => r.methode === 'GET').length;

describe('le serveur tombe pendant l’usage', () => {
  it('une vraie panne se voit en cinq secondes environ ; la page garde ce qu’elle montrait, et plus rien n’attend', async () => {
    const p = await ouvrir();
    await s.couper();
    const debut = Date.now();
    await p.charger();
    const duree = Date.now() - debut;
    expect(duree).toBeGreaterThan(3500);
    expect(duree).toBeLessThan(6000);
    expect(p.nom()).toBe('ada au départ');
    expect(p.avis()).toHaveLength(1);
    expect(p.avis()[0]).toMatch(/^Le serveur ne répond pas\. Données du .+\.$/);
    expect(p.messages).toHaveLength(1);
    // Une autre page : aucune attente, aucune tentative.
    const encore = Date.now();
    await p.charger();
    expect(Date.now() - encore).toBeLessThan(100);
    expect(p.nom()).toBe('ada au départ');
    expect(p.avis()).toHaveLength(1);
  }, 20_000);
  it('au retour, les envois partent d’abord, puis la page ouverte se relit une seule fois', async () => {
    const p = await ouvrir();
    await s.couper();
    await p.charger();
    await p.changer('Lin');
    expect(p.nom()).toBe('Lin');
    s.neuf();
    await s.rallumer();
    await vi.waitFor(() => expect(lectures()).toBe(3), 8000);
    await pause(400);
    expect(s.recus.map((r) => r.methode)).toEqual(['PATCH', 'GET', 'GET', 'GET']);
    // La question, puis la vérification du compte avant de vider la file.
    expect(s.questions.length).toBe(2);
    expect(p.nom()).toBe('Lin');
  }, 25_000);
  it('un petit trou ne se voit pas : la lecture se refait, sans message', async () => {
    const p = await ouvrir();
    await s.couper();
    s.neuf();
    const relecture = p.charger();
    await pause(1400);
    s.compte('ada').nom = 'Neuve';
    await s.rallumer();
    await relecture;
    expect(p.nom()).toBe('Neuve');
    expect(p.messages).toEqual([]);
  }, 15_000);
  it('il accepte la connexion et ne répond jamais : hors ligne en moins de vingt secondes, au lieu de trente-deux', async () => {
    const p = await ouvrir();
    s.suite.muet = true;
    const debut = Date.now();
    await p.charger();
    expect(Date.now() - debut).toBeLessThan(20_000);
    expect(p.avis()).toHaveLength(1);
    expect(p.nom()).toBe('ada au départ');
    const encore = Date.now();
    await p.charger();
    expect(Date.now() - encore).toBeLessThan(100);
  }, 30_000);
  it('il est lent, mais il est là : la réponse arrive, sans message', async () => {
    const lent = atelier(s.base).replace('delai 2 secondes', 'delai 10 secondes');
    globalThis.fetch = vrai;
    const p = await pageJouable(lent, () => ({}), 'accueil', undefined, { cookie: () => cookie, garde });
    await p.preparer();
    s.suite.lenteur = 3200;
    s.neuf();
    await p.charger();
    expect(p.messages).toEqual([]);
    // Muette depuis 2,5 secondes, chaque lecture a fait poser la question : il a répondu.
    expect(s.questions.length).toBeGreaterThan(0);
    expect(lectures()).toBe(3);
  }, 30_000);
  it.each([[502], [503], [504]])('un relais répond %i à sa place : hors ligne aussi', async (statut) => {
    const p = await ouvrir();
    s.suite.relais = statut;
    await p.charger();
    expect(p.avis()).toHaveLength(1);
  }, 20_000);
  it('un refus du serveur n’est pas une panne', async () => {
    const p = await ouvrir();
    s.perimes.add('ada');
    for (let i = 0; i < 4; i++) { await p.charger(); await pause(850); }
    expect(p.avis()).toEqual([]);
  }, 20_000);
});

describe('le système et la personne', () => {
  it('aucune interface réseau : hors ligne tout de suite ; le réseau revient : la question part aussitôt', async () => {
    const p = await ouvrir();
    await s.couper();
    enLigne = false;
    dire('offline');
    const debut = Date.now();
    await p.charger();
    expect(Date.now() - debut).toBeLessThan(100);
    expect(p.avis()).toHaveLength(1);
    await s.rallumer();
    s.neuf();
    enLigne = true;
    dire('online');
    await vi.waitFor(() => expect(lectures()).toBe(3), 1500);
  }, 15_000);
  it('il va et vient : un seul message, et les données reviennent à chaque fois', async () => {
    const p = await ouvrir();
    for (let i = 0; i < 3; i++) {
      await s.couper();
      dire('offline');
      await p.charger();
      s.compte('ada').nom = `Tour ${i}`;
      await s.rallumer();
      dire('online');
      await vi.waitFor(() => expect(p.nom()).toBe(`Tour ${i}`), 1500);
    }
    expect(p.avis()).toHaveLength(1);
  }, 20_000);
  it('derrière un autre onglet, aucune question ; de retour, elle part aussitôt', async () => {
    const p = await ouvrir();
    await s.couper();
    await p.charger();
    const page = document as unknown as { hidden: boolean };
    page.hidden = true;
    await pause(300);
    await s.rallumer();
    s.neuf();
    await pause(6500);
    expect(s.questions.length).toBe(0);
    page.hidden = false;
    dire('visibilitychange');
    await vi.waitFor(() => expect(lectures()).toBe(3), 1500);
  }, 25_000);
  it('une page réservée ouverte sans le serveur l’attend : la personne n’est pas renvoyée à la connexion', async () => {
    const source = atelier(s.base);
    globalThis.fetch = vrai;
    await s.couper();
    const p = await pageJouable(source, () => ({}), 'accueil', undefined, { cookie: () => cookie, garde });
    let prete = false;
    const attente = p.preparer({ attendre: true }).then(() => { prete = true; });
    await vi.waitFor(() => expect(p.messages.map(([, t]) => t)).toEqual(['Le serveur ne répond pas.']), 8000);
    expect(prete).toBe(false);
    await s.rallumer();
    await attente;
    await p.charger();
    const partages = (await import(/* @vite-ignore */ p.adresses.partages)) as Record<string, { v: any }>;
    expect(partages.compte!.v.profil.nom).toBe('ada au départ');
  }, 25_000);
  it('le compte change hors ligne : l’autre ne voit rien de ce qui était gardé', async () => {
    const p = await ouvrir();
    await s.couper();
    await p.charger();
    await p.changer('Lin');
    cookie = 'qui=lou';
    dire('humalis:deconnexion');
    s.neuf();
    await s.rallumer();
    await vi.waitFor(() => expect(s.questions.length).toBeGreaterThan(0), 8000);
    await pause(300);
    expect(s.recus.filter((r) => r.methode !== 'GET')).toEqual([]);
    expect(p.nom()).not.toBe('Lin');
  }, 25_000);
});
