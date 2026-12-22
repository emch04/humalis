import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { SESSION_ACTIVE_JS } from '../src/cibles/commun/session-active-web.js';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { programme } from './analyse/aide.js';

// La session d'une API existante dure tant que la personne agit ; une heure sans rien faire la ramène à la connexion.

const MINUTE = 60_000, HEURE = 60 * MINUTE;
let suivre: (o: Record<string, unknown>) => void;

beforeAll(async () => {
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-session-'));
  writeFileSync(join(dossier, 'package.json'), '{"type":"module"}');
  writeFileSync(join(dossier, 'session-active.js'), SESSION_ACTIVE_JS);
  suivre = (await import(pathToFileURL(join(dossier, 'session-active.js')).href)).suivreLaSession;
});
beforeEach(() => { vi.useFakeTimers({ now: 1_800_000_000_000 }); });
afterEach(() => { vi.useRealTimers(); });

const reponse = (status: number, corps?: unknown) => ({ status, ok: status >= 200 && status < 300, json: async () => corps });
/** Un onglet : ses gestes, et ce que l'API répond. Deux onglets partagent la même garde. */
function onglet(garde: Map<string, string>, api: { repondre?: () => unknown; connecte?: boolean } = {}) {
  const page = new EventTarget(), document = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  const vu = { renouvellements: 0, relectures: 0, finies: 0, connecte: api.connecte ?? true };
  suivre({
    page, document, ouverte: () => vu.connecte,
    garde: { getItem: (c: string) => garde.get(c) ?? null, setItem: (c: string, v: string) => garde.set(c, v), removeItem: (c: string) => garde.delete(c) },
    renouveler: async () => { vu.renouvellements++; return (api.repondre ?? (() => reponse(200, { data: { expiresAt: Date.now() + HEURE } })))(); },
    relire: async () => { vu.relectures++; vu.connecte = false; }, finie: () => { vu.finies++; },
  });
  const agir = async (geste = 'pointerdown') => { page.dispatchEvent(new Event(geste)); await vi.advanceTimersByTimeAsync(0); };
  return { page, document, vu, agir };
}

describe('la session suit la personne', () => {
  it('un geste la renouvelle, cinq minutes de gestes ne la renouvellent qu’une fois', async () => {
    const o = onglet(new Map());
    await o.agir(); await o.agir('keydown'); await o.agir('wheel');
    expect(o.vu.renouvellements).toBe(1);
    await vi.advanceTimersByTimeAsync(5 * MINUTE + 1); await o.agir('keydown');
    expect(o.vu.renouvellements).toBe(2);
  });
  it('une journée de travail ne déconnecte jamais', async () => {
    const o = onglet(new Map());
    for (let i = 0; i < 16; i++) { await o.agir(); await vi.advanceTimersByTimeAsync(40 * MINUTE); }
    expect(o.vu).toMatchObject({ connecte: true, relectures: 0, finies: 0 });
  });
  it('sans geste, rien n’est demandé, et l’heure passée ramène à la connexion', async () => {
    const o = onglet(new Map());
    await o.agir();
    await vi.advanceTimersByTimeAsync(59 * MINUTE);
    expect(o.vu).toMatchObject({ renouvellements: 1, relectures: 0 });
    await vi.advanceTimersByTimeAsync(2 * MINUTE);
    expect(o.vu).toMatchObject({ renouvellements: 1, relectures: 1, finies: 1 });
  });
  it('un geste dans un autre onglet compte pour tous', async () => {
    const garde = new Map<string, string>(), a = onglet(garde), b = onglet(garde);
    await a.agir(); await b.agir();
    expect(b.vu.renouvellements).toBe(0);
    await vi.advanceTimersByTimeAsync(30 * MINUTE); await b.agir();
    expect(b.vu.renouvellements).toBe(1);
    await vi.advanceTimersByTimeAsync(40 * MINUTE);
    expect(a.vu.relectures).toBe(0);
  });
  it('l’ordinateur s’est endormi : au retour sur la page, la session finie se voit', async () => {
    const garde = new Map<string, string>(), o = onglet(garde);
    await o.agir();
    const depart = Date.now(); vi.clearAllTimers(); vi.setSystemTime(depart + 3 * HEURE);
    o.document.dispatchEvent(new Event('visibilitychange')); await vi.advanceTimersByTimeAsync(0);
    expect(o.vu).toMatchObject({ relectures: 1, finies: 1 });
  });
  it('une page rouverte reprend l’heure gardée', async () => {
    const garde = new Map<string, string>(), avant = onglet(garde);
    await avant.agir(); const depart = Date.now(); vi.clearAllTimers(); vi.setSystemTime(depart + 20 * MINUTE);
    const o = onglet(garde);
    o.page.dispatchEvent(new CustomEvent('humalis:session', { detail: 'alice' }));
    await vi.advanceTimersByTimeAsync(41 * MINUTE);
    expect(o.vu).toMatchObject({ renouvellements: 0, relectures: 1 });
  });
  it('une API sans renouvellement n’est interrogée qu’une fois', async () => {
    const o = onglet(new Map(), { repondre: () => reponse(404) });
    await o.agir(); await vi.advanceTimersByTimeAsync(10 * MINUTE); await o.agir();
    expect(o.vu).toMatchObject({ renouvellements: 1, relectures: 0, connecte: true });
  });
  it('un renouvellement refusé relit la session ; une panne attend le geste suivant', async () => {
    const refusee = onglet(new Map(), { repondre: () => reponse(401) });
    await refusee.agir();
    expect(refusee.vu).toMatchObject({ relectures: 1, finies: 1 });
    let panne = true;
    const o = onglet(new Map(), { repondre: () => { if (panne) throw new TypeError('réseau'); return reponse(200, { data: { expiresAt: Date.now() + HEURE } }); } });
    await o.agir(); await o.agir();
    expect(o.vu).toMatchObject({ renouvellements: 1, relectures: 0 });
    panne = false; await vi.advanceTimersByTimeAsync(31_000); await o.agir();
    expect(o.vu.renouvellements).toBe(2);
  });
  it('personne de connecté : aucun envoi ; la déconnexion efface ce qui était gardé', async () => {
    const garde = new Map<string, string>(), o = onglet(garde);
    await o.agir();
    expect(garde.size).toBe(1);
    o.vu.connecte = false; o.page.dispatchEvent(new CustomEvent('humalis:session', { detail: null }));
    expect(garde.size).toBe(0);
    await o.agir(); await vi.advanceTimersByTimeAsync(2 * HEURE);
    expect(o.vu).toMatchObject({ renouvellements: 1, relectures: 0, finies: 0 });
  });
  it('une réponse sans heure, ou une garde interdite, ne casse rien', async () => {
    const o = onglet(new Map(), { repondre: () => reponse(200, null) });
    await o.agir(); await vi.advanceTimersByTimeAsync(2 * HEURE);
    expect(o.vu.relectures).toBe(0);
    const page = new EventTarget(); let n = 0;
    const interdite = () => { throw new Error('interdit'); };
    suivre({ page, document: new EventTarget(), ouverte: () => true, garde: { getItem: interdite, setItem: interdite, removeItem: interdite }, renouveler: async () => { n++; return reponse(200, { data: { expiresAt: Date.now() + HEURE } }); }, relire: async () => {}, finie: () => {} });
    page.dispatchEvent(new Event('keydown')); await vi.advanceTimersByTimeAsync(0);
    page.dispatchEvent(new Event('keydown')); await vi.advanceTimersByTimeAsync(0);
    expect(n).toBe(1);
  });
});

describe('le site produit', () => {
  const site = (session: string) => {
    const r = compiler(programme('source "s" :', '>adresse "https://api.exemple.org"', ...(session ? [`>${session}`] : []), '>donnee fiche :', '>>nom : texte', '>route "fiches" :', '>>lire une liste de fiche', '',
      'page "accueil" :', '>variable fiches = []', '>titre "T"', '>quand la page se charge :', '>>envoyer requete vers "fiches" de la source "s" dans fiches', ...(session ? ['>si utilisateur est connecte :', '>>texte "a"'] : [])));
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    return genererProjetMoteur(r.application!, { nom: 'essai', adresse: 'http://localhost', source: 'a.humalis' });
  };
  it('suit la session d’une API existante, avec son cookie et son jeton CSRF', () => {
    const f = site('session astratra'), serveur = String(f.get('src/humalis/serveur.js'));
    expect(String(f.get('src/humalis/session-active.js'))).toContain('export function suivreLaSession');
    expect(serveur).toContain("import { suivreLaSession } from './session-active.js';");
    expect(serveur).toMatch(/suivreLaSession\(\{[\s\S]*\/auth\/renew'[\s\S]*envoyerAvecJeton|envoyerAvecJeton\(BASE_AUTH \+ '\/auth\/renew'/);
  });
  it('une source sans session n’en porte rien', () => {
    const f = site('');
    expect(f.has('src/humalis/session-active.js')).toBe(false);
    expect(String(f.get('src/humalis/serveur.js'))).not.toContain('suivreLaSession');
  });
});
