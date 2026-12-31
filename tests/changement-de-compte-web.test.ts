/**
 * Une donnée locale par compte, sur le web et le bureau, quand le compte change : les fiches quittent l'écran tout de
 * suite, et rien de ce qui était en route pour un compte n'arrive chez un autre, à l'écran, dans sa base ou au serveur.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DONNEES_LOCALES_JS } from '../src/cibles/commun/donnees-comptes-web.js';

type Fiche = { id?: string; titre: string };
type Reponse = { ok: boolean; statut: number; corps: any };
type Ligne = Record<string, unknown>;

/** Une porte : ce qui passe par elle attend qu'on l'ouvre. */
const porte = () => {
  let ouvrir!: () => void;
  const passee = new Promise<void>((ok) => { ouvrir = ok; });
  return { passee, ouvrir };
};
const tours = async (n = 40) => { for (let i = 0; i < n; i++) await new Promise((ok) => setImmediate(ok)); };

/** Ce qu'une donnée locale emploie d'IndexedDB : des magasins, des requêtes, des transactions ; l'ouverture d'une base peut attendre. */
function fausseIndexedDB() {
  const bases = new Map<string, Record<string, Map<string, unknown>>>();
  const portes = new Map<string, Promise<void>>();
  const demande = (faire: () => unknown, avant: Promise<void> = Promise.resolve()) => {
    const r: any = { result: undefined, error: null };
    void avant.then(() => setImmediate(() => { r.result = faire(); r.onsuccess?.(); }));
    return r;
  };
  const connexion = (magasins: Record<string, Map<string, unknown>>) => {
    let fermee = false;
    return {
      createObjectStore: (nom: string) => { magasins[nom] = new Map(); },
      close: () => { fermee = true; },
      transaction: () => {
        if (fermee) throw new Error('InvalidStateError');
        const t: any = { objectStore: (nom: string) => {
          const m = magasins[nom]!;
          return {
            get: (cle: string) => demande(() => m.get(cle)),
            getAll: () => demande(() => [...m.values()].map((v) => structuredClone(v))),
            put: (v: Ligne, cle?: string) => { m.set(cle ?? String(v.id), structuredClone(v)); },
            delete: (cle: string) => { m.delete(cle); },
          };
        } };
        setImmediate(() => t.oncomplete?.());
        return t;
      },
    };
  };
  return {
    retenir: (nom: string) => { const p = porte(); portes.set(nom, p.passee); return p.ouvrir; },
    contenu: (nom: string) => ({ fiches: [...(bases.get(nom)?.fiches?.values() ?? [])] as { contenu: Fiche }[], file: [...(bases.get(nom)?.file?.values() ?? [])] as Ligne[] }),
    indexedDB: {
      open: (nom: string) => {
        const r = demande(() => {
          const neuve = !bases.has(nom);
          if (neuve) bases.set(nom, {});
          const c = connexion(bases.get(nom)!);
          r.result = c;
          if (neuve) r.onupgradeneeded?.();
          return c;
        }, portes.get(nom));
        return r;
      },
      deleteDatabase: (nom: string) => { bases.delete(nom); },
    },
  };
}

const avant = { indexedDB: (globalThis as any).indexedDB, addEventListener: globalThis.addEventListener };
let db: ReturnType<typeof fausseIndexedDB>;
beforeEach(() => { db = fausseIndexedDB(); });
afterEach(() => { Object.assign(globalThis, avant); });

async function appareil() {
  const ecouteurs = new Map<string, (e: { detail: unknown }) => void>();
  Object.assign(globalThis, { indexedDB: db.indexedDB, addEventListener: (nom: string, f: never) => ecouteurs.set(nom, f) });
  const { creerDonneeLocale } = await import(`data:text/javascript;base64,${Buffer.from(DONNEES_LOCALES_JS + `\n// ${Math.random()}`).toString('base64')}`);
  const envoyes: Fiche[] = [];
  const e = {
    liste: [] as Fiche[],
    vues: [] as string[],
    envoyes,
    lire: async (): Promise<Reponse> => ({ ok: true, statut: 200, corps: { changements: [], curseur: 1, encore: false } }),
    envoyer: async (corps: any): Promise<Reponse> => ({ ok: true, statut: 200, corps: { resultats: corps.envois.map((x: Ligne) => ({ id: x.id, operation: x.operation, etat: 'applique' })) } }),
  };
  const locale = creerDonneeLocale({ cle: 'carnet', nom: 'notes', chiffree: false, champs: ['titre'], route: '/api/notes', public: false }, {
    lire: () => e.liste,
    ecrire: (l: Fiche[]) => { e.liste = l; e.vues.push(l.map((f) => f.titre).join(',')); locale.observer(l); },
    dire: () => {},
    transport: {
      lire: () => e.lire(),
      envoyer: (_c: string, corps: any) => { envoyes.push(...corps.envois.map((x: Ligne) => x.valeurs as Fiche)); return e.envoyer(corps); },
    },
  });
  return Object.assign(e, {
    locale,
    supprimer: (compte: string) => ecouteurs.get('humalis:compte-supprime')!({ detail: compte }),
    titres: () => e.liste.map((f) => f.titre),
    ajouter: (titre: string) => { e.liste = [...e.liste, { titre }]; locale.observer(e.liste); },
  });
}
const base = (compte: string) => `humalis:carnet:locale:notes:${compte}`;
const pause = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

describe('le compte change, sur le web et le bureau', () => {
  it('les fiches quittent l’écran tout de suite, sans attendre la base suivante, et restent dans la base du compte', async () => {
    const a = await appareil();
    a.locale.changerCompte('alice');
    await tours();
    a.ajouter('secret d’Alice');
    await tours();
    expect(a.titres()).toEqual(['secret d’Alice']);

    const ouvrir = db.retenir(base('visiteur'));
    a.locale.changerCompte(null);
    expect(a.titres()).toEqual([]);
    await tours();
    expect(a.titres()).toEqual([]);
    ouvrir();
    await tours();
    expect(a.titres()).toEqual([]);
    // L'écran vidé n'est pas une suppression : la fiche d'Alice, et son envoi en attente, l'attendent.
    expect(db.contenu(base('alice')).fiches.map((f) => f.contenu.titre)).toEqual(['secret d’Alice']);
    expect(db.contenu(base('alice')).file.map((l) => l.supprime ?? false)).toEqual([false]);

    a.locale.changerCompte('alice');
    await tours();
    expect(a.titres()).toEqual(['secret d’Alice']);
  });

  it('une réponse demandée pour Alice n’arrive ni à l’écran de Bob, ni dans sa base', async () => {
    const a = await appareil();
    const reseau = porte();
    a.lire = async () => { await reseau.passee; return { ok: true, statut: 200, corps: { changements: [{ id: 'a1', valeurs: { titre: 'secret d’Alice' } }], curseur: 7, encore: false } }; };
    a.locale.changerCompte('alice');
    await pause(30);
    a.lire = async () => ({ ok: true, statut: 200, corps: { changements: [{ id: 'b1', valeurs: { titre: 'note de Bob' } }], curseur: 1, encore: false } });
    a.locale.changerCompte('bob');
    await pause(30);
    reseau.ouvrir();
    await pause(600);
    expect(a.vues.filter((v) => v.includes('Alice'))).toEqual([]);
    expect(db.contenu(base('bob')).fiches.map((f) => f.contenu.titre)).toEqual(['note de Bob']);
    // La synchronisation de Bob n'est pas perdue avec celle d'Alice.
    expect(a.titres()).toEqual(['note de Bob']);
  });

  it('ce qu’Alice n’a pas encore envoyé ne part pas avec la session de Bob, même si sa base tarde à s’ouvrir', async () => {
    const a = await appareil();
    a.envoyer = async () => { throw new TypeError('hors ligne'); };
    a.locale.changerCompte('alice');
    await tours();
    a.ajouter('secret d’Alice');
    const ouvrir = db.retenir(base('bob'));
    a.locale.changerCompte('bob');
    await pause(700);
    expect(a.envoyes).toEqual([]);
    ouvrir();
    await pause(100);
    expect(a.envoyes).toEqual([]);
    expect(db.contenu(base('alice')).file).toHaveLength(1);
    expect(db.contenu(base('bob'))).toEqual({ fiches: [], file: [] });
  });

  it('deux changements d’affilée : la base arrivée en retard ne prend pas la place du dernier compte', async () => {
    const a = await appareil();
    a.locale.changerCompte('alice');
    await tours();
    a.ajouter('secret d’Alice');
    await tours();
    a.locale.changerCompte(null);
    await tours();
    const ouvrir = db.retenir(base('alice'));
    a.locale.changerCompte('alice');
    a.locale.changerCompte('bob');
    await tours();
    ouvrir();
    await tours();
    expect(a.titres()).toEqual([]);
    a.ajouter('note de Bob');
    await tours();
    expect(db.contenu(base('bob')).fiches.map((f) => f.contenu.titre)).toEqual(['note de Bob']);
    expect(db.contenu(base('alice')).fiches.map((f) => f.contenu.titre)).toEqual(['secret d’Alice']);
  });

  it('« supprimer mon compte » vide aussi l’écran tout de suite', async () => {
    const a = await appareil();
    a.locale.changerCompte('alice');
    await tours();
    a.ajouter('secret d’Alice');
    await tours();
    a.supprimer('alice');
    expect(a.titres()).toEqual([]);
    a.locale.changerCompte(null);
    await tours();
    expect(a.titres()).toEqual([]);
  });

  it('à la toute première ouverture, ce que la page a déjà ajouté n’est pas perdu', async () => {
    const a = await appareil();
    a.liste = [{ titre: 'ajoutée avant la base' }];
    a.locale.changerCompte('alice');
    await tours();
    expect(a.titres()).toEqual(['ajoutée avant la base']);
    expect(db.contenu(base('alice')).fiches).toHaveLength(1);
  });
});
