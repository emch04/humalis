import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { creerSalons, type ChargeJeton, type ContexteBlocSalon, type CrochetsSalons, type ReglesSalon } from '../src/reseau/salons.js';

// Le noyau des salons (étape 6D) : salons ouverts et privés, limites, entrée et reprise, relais à la cadence,
// événements numérotés, latence, blocs du serveur. Les clients sont imités, l'horloge aussi.

interface FauxClient {
  id: string;
  recus: Record<string, unknown>[];
  ferme?: { code: number; raison: string };
  envoyer(texte: string): void;
  fermer(code?: number, raison?: string): void;
}

let numero = 0;
function fauxClient(): FauxClient {
  const c: FauxClient = {
    id: `c${++numero}`,
    recus: [],
    envoyer(texte) { if (!c.ferme) c.recus.push(JSON.parse(texte)); },
    fermer(code = 1000, raison = '') { c.ferme ??= { code, raison }; },
  };
  return c;
}

const REGLES: ReglesSalon = { nom: 'circuit', max: 3, cadence: 20, evenementsClients: ['coucou', 'etoile'], evenementsServeur: ['etoile'], avecPas: false };

/** Des crochets en mémoire : jetons « signés » par un simple marqueur (le vrai serveur passe par Astratra). */
function crochets(plus: Partial<CrochetsSalons> = {}): CrochetsSalons & { joues: { quand: string; contexte: ContexteBlocSalon }[] } {
  const compteurs = new Map<string, { n: number; fin: number }>();
  const joues: { quand: string; contexte: ContexteBlocSalon }[] = [];
  return {
    joues,
    jouer: async (_salon, quand, contexte) => { joues.push({ quand, contexte }); },
    signer: (charge: ChargeJeton) => `ok.${Buffer.from(JSON.stringify(charge)).toString('base64url')}`,
    verifier: (jeton: string) => (jeton.startsWith('ok.') ? JSON.parse(Buffer.from(jeton.slice(3), 'base64url').toString()) as ChargeJeton : null),
    compter: async (cle: string) => {
      const maintenant = Date.now();
      const c = compteurs.get(cle);
      if (!c || c.fin <= maintenant) { compteurs.set(cle, { n: 1, fin: maintenant + 1000 }); return 1; }
      return ++c.n;
    },
    ...plus,
  };
}

const attendre = async (ms = 0) => { await vi.advanceTimersByTimeAsync(ms); };
const derniers = (c: FauxClient, t: string) => c.recus.filter((m) => m.t === t);
const dernier = (c: FauxClient, t: string) => derniers(c, t).at(-1);

async function entrer(salons: ReturnType<typeof creerSalons>, message: Record<string, unknown>, compte: string | null = null) {
  const client = fauxClient();
  const ecoute = salons.accueillir('circuit', client, compte);
  ecoute.message(JSON.stringify({ t: 'entrer', ...message }));
  await attendre();
  return { client, ecoute, envoyer: async (m: Record<string, unknown> | string) => { ecoute.message(typeof m === 'string' ? m : JSON.stringify(m)); await attendre(); } };
}

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-02T12:00:00Z')); });
afterEach(() => { vi.useRealTimers(); });

describe('entrer dans un salon', () => {
  it('le salon ouvert se remplit, puis un second s\'ouvre ; noms Joueur 1, 2, 3', async () => {
    const salons = creerSalons([REGLES], crochets());
    const a = await entrer(salons, { mode: 'ouvert' });
    const b = await entrer(salons, { mode: 'ouvert' });
    const c = await entrer(salons, { mode: 'ouvert' });
    const d = await entrer(salons, { mode: 'ouvert' });
    const entres = [a, b, c, d].map((x) => dernier(x.client, 'entre')!);
    expect(entres.map((e) => e.nom)).toEqual(['Joueur 1', 'Joueur 2', 'Joueur 3', 'Joueur 1']);
    expect(new Set(entres.slice(0, 3).map((e) => e.code)).size).toBe(1);
    expect(entres[3]!.code).not.toBe(entres[0]!.code);
    expect(entres[0]!.cadence).toBe(20);
    expect(String(entres[0]!.code)).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);
    salons.fermer();
  });

  it('un salon créé est privé : on n\'y entre que par son code (minuscules acceptées)', async () => {
    const salons = creerSalons([REGLES], crochets());
    const a = await entrer(salons, { mode: 'creer' });
    const code = String(dernier(a.client, 'entre')!.code);
    const ouvert = await entrer(salons, { mode: 'ouvert' });
    expect(dernier(ouvert.client, 'entre')!.code).not.toBe(code);
    const b = await entrer(salons, { mode: 'code', code: code.toLowerCase() });
    expect(dernier(b.client, 'entre')!.code).toBe(code);
    const faux = await entrer(salons, { mode: 'code', code: 'ZZZZZZ' });
    expect(dernier(faux.client, 'refus')).toMatchObject({ code: 'code' });
    expect(faux.client.ferme?.code).toBe(4004);
    salons.fermer();
  });

  it('un salon plein refuse (4001)', async () => {
    const salons = creerSalons([REGLES], crochets());
    const a = await entrer(salons, { mode: 'creer' });
    const code = dernier(a.client, 'entre')!.code;
    await entrer(salons, { mode: 'code', code });
    await entrer(salons, { mode: 'code', code });
    const quatrieme = await entrer(salons, { mode: 'code', code });
    expect(dernier(quatrieme.client, 'refus')).toMatchObject({ code: 'plein', raison: 'le salon est plein' });
    expect(quatrieme.client.ferme?.code).toBe(4001);
    salons.fermer();
  });

  it('le serveur refuse une entrée (« refuser » dans quand un joueur rejoint) : 4003, la place est rendue', async () => {
    let refuser = true;
    const salons = creerSalons([REGLES], crochets({ jouer: async (_s, quand) => { if (quand === 'rejoint' && refuser) throw new Error('le tournoi a commencé'); } }));
    const a = await entrer(salons, { mode: 'ouvert' });
    expect(dernier(a.client, 'refus')).toMatchObject({ code: 'refuse', raison: 'le tournoi a commencé' });
    expect(a.client.ferme?.code).toBe(4003);
    refuser = false;
    const b = await entrer(salons, { mode: 'ouvert' });
    expect(dernier(b.client, 'entre')!.nom).toBe('Joueur 1');
    salons.fermer();
  });

  it('sans message d\'entrée dans les 5 secondes, la connexion est fermée', async () => {
    const salons = creerSalons([REGLES], crochets());
    const client = fauxClient();
    salons.accueillir('circuit', client, null);
    await attendre(5100);
    expect(client.ferme?.code).toBe(1008);
    salons.fermer();
  });

  it('un message avant l\'entrée, un JSON invalide, une sorte inconnue : fermeture 1008', async () => {
    const salons = creerSalons([REGLES], crochets());
    for (const texte of ['{"t":"etat","d":{"x":1}}', 'pas du json', '[1,2]', '{"t":"pirate"}']) {
      const client = fauxClient();
      salons.accueillir('circuit', client, null).message(texte);
      await attendre();
      expect(client.ferme?.code, texte).toBe(1008);
    }
    salons.fermer();
  });

  it('trop de salons ouverts sur ce serveur : 4002', async () => {
    const salons = creerSalons([REGLES], crochets({ salonsMax: 2 }));
    await entrer(salons, { mode: 'creer' });
    await entrer(salons, { mode: 'creer' });
    const troisieme = await entrer(salons, { mode: 'creer' });
    expect(troisieme.client.ferme?.code).toBe(4002);
    salons.fermer();
  });
});

describe('le relais des états', () => {
  it('chacun reçoit les autres à la cadence, avec id, nom, latence, connecte ; jamais lui-même', async () => {
    const salons = creerSalons([REGLES], crochets());
    const a = await entrer(salons, { mode: 'ouvert' });
    const b = await entrer(salons, { mode: 'ouvert' });
    await a.envoyer({ t: 'etat', d: { x: 10, y: 20, rotation: 90 } });
    await attendre(60);
    const vu = dernier(b.client, 'etats')!;
    expect(vu.j).toEqual([{ id: dernier(a.client, 'entre')!.id, nom: 'Joueur 1', latence: 0, connecte: true, d: { x: 10, y: 20, rotation: 90 } }]);
    expect((dernier(a.client, 'etats')!.j as { id: string }[]).map((j) => j.id)).toEqual([dernier(b.client, 'entre')!.id]);
    expect(typeof vu.h).toBe('number');
    salons.fermer();
  });

  it('un champ id, latence ou connecte venu du client est retiré ; un nom partagé remplace « Joueur N »', async () => {
    const salons = creerSalons([REGLES], crochets());
    const a = await entrer(salons, { mode: 'ouvert' });
    const b = await entrer(salons, { mode: 'ouvert' });
    const idDeB = dernier(b.client, 'entre')!.id;
    await a.envoyer({ t: 'etat', d: { id: idDeB, latence: -5, connecte: false, nom: 'Camille', x: 1 } });
    await attendre(60);
    const j = (dernier(b.client, 'etats')!.j as Record<string, unknown>[])[0]!;
    expect(j).toMatchObject({ id: dernier(a.client, 'entre')!.id, nom: 'Camille', latence: 0, connecte: true, d: { nom: 'Camille', x: 1 } });
    expect(j.d).not.toHaveProperty('id');
    salons.fermer();
  });

  it('rien n\'est renvoyé quand rien ne change, sauf une fois par seconde', async () => {
    const salons = creerSalons([REGLES], crochets());
    await entrer(salons, { mode: 'ouvert' });
    const b = await entrer(salons, { mode: 'ouvert' });
    await attendre(200);
    const avant = derniers(b.client, 'etats').length;
    await attendre(400);
    expect(derniers(b.client, 'etats').length).toBe(avant);
    await attendre(700);
    expect(derniers(b.client, 'etats').length).toBeGreaterThan(avant);
    salons.fermer();
  });

  it('un état qui n\'est pas une fiche, trop profond, ou avec un nombre impossible : fermeture', async () => {
    const salons = creerSalons([REGLES], crochets());
    let profond: Record<string, unknown> = { x: 1 };
    for (let i = 0; i < 10; i++) profond = { p: profond };
    for (const d of [3, [1, 2], profond]) {
      const a = await entrer(salons, { mode: 'ouvert' });
      await a.envoyer({ t: 'etat', d });
      expect(a.client.ferme?.code, JSON.stringify(d)).toBe(1008);
    }
    const a = await entrer(salons, { mode: 'ouvert' });
    await a.envoyer('{"t":"etat","d":{"x":1e999}}');
    expect(a.client.ferme?.code).toBe(1008);
    salons.fermer();
  });

  it('un état trop gros (plus de 4 Kio) : 1009', async () => {
    const salons = creerSalons([REGLES], crochets());
    const a = await entrer(salons, { mode: 'ouvert' });
    await a.envoyer({ t: 'etat', d: { texte: 'x'.repeat(5000) } });
    expect(a.client.ferme?.code).toBe(1009);
    salons.fermer();
  });

  it('trop d\'états par seconde : au-delà de 2 × la cadence écartés, au-delà de 6 × la cadence, fermeture', async () => {
    const salons = creerSalons([REGLES], crochets());
    const a = await entrer(salons, { mode: 'ouvert' });
    const b = await entrer(salons, { mode: 'ouvert' });
    for (let i = 1; i <= 50; i++) a.ecoute.message(JSON.stringify({ t: 'etat', d: { x: i } }));
    await attendre();
    expect(a.client.ferme).toBeUndefined();
    await attendre(60);
    // Les 40 premiers passent (2 × 20), les suivants sont écartés : la dernière position vue est 40.
    expect((dernier(b.client, 'etats')!.j as { d: { x: number } }[])[0]!.d.x).toBe(40);
    for (let i = 51; i <= 130; i++) a.ecoute.message(JSON.stringify({ t: 'etat', d: { x: i } }));
    await attendre();
    expect(a.client.ferme?.code).toBe(1008);
    salons.fermer();
  });
});

describe('les événements', () => {
  it('relayés aux autres dans l\'ordre, numérotés par le salon, avec l\'expéditeur ; jamais à l\'expéditeur', async () => {
    const salons = creerSalons([REGLES], crochets());
    const a = await entrer(salons, { mode: 'ouvert' });
    const b = await entrer(salons, { mode: 'ouvert' });
    const c = await entrer(salons, { mode: 'ouvert' });
    await a.envoyer({ t: 'ev', n: 'coucou', d: { n: 1 }, s: 1 });
    await a.envoyer({ t: 'ev', n: 'coucou', s: 2 });
    for (const x of [b, c]) expect(derniers(x.client, 'ev').map((e) => [e.n, e.d, e.de])).toEqual([['coucou', { n: 1 }, dernier(a.client, 'entre')!.id], ['coucou', {}, dernier(a.client, 'entre')!.id]]);
    const numeros = derniers(b.client, 'ev').map((e) => Number(e.s));
    expect(numeros[1]).toBe(numeros[0]! + 1);
    expect(derniers(a.client, 'ev')).toEqual([]);
    salons.fermer();
  });

  it('l\'accusé de réception : « a » dans les états ; un numéro déjà reçu n\'est pas relayé deux fois', async () => {
    const salons = creerSalons([REGLES], crochets());
    const a = await entrer(salons, { mode: 'ouvert' });
    const b = await entrer(salons, { mode: 'ouvert' });
    await a.envoyer({ t: 'ev', n: 'coucou', s: 1 });
    await a.envoyer({ t: 'ev', n: 'coucou', s: 1 });
    await attendre(1100);
    expect(dernier(a.client, 'etats')!.a).toBe(1);
    expect(derniers(b.client, 'ev').length).toBe(1);
    salons.fermer();
  });

  it('un événement que le fichier n\'envoie jamais est refusé (1008), un événement trop gros (16 Kio) aussi (1009)', async () => {
    const salons = creerSalons([REGLES], crochets());
    const a = await entrer(salons, { mode: 'ouvert' });
    await a.envoyer({ t: 'ev', n: 'triche', s: 1 });
    expect(a.client.ferme?.code).toBe(1008);
    const b = await entrer(salons, { mode: 'ouvert' });
    await b.envoyer({ t: 'ev', n: 'coucou', s: 1, d: { texte: 'x'.repeat(17000) } });
    expect(b.client.ferme?.code).toBe(1009);
    salons.fermer();
  });

  it('plus de 30 événements par seconde : fermeture 1008', async () => {
    const salons = creerSalons([REGLES], crochets());
    const a = await entrer(salons, { mode: 'ouvert' });
    for (let i = 1; i <= 31; i++) a.ecoute.message(JSON.stringify({ t: 'ev', n: 'coucou', s: i }));
    await attendre();
    expect(a.client.ferme?.code).toBe(1008);
    salons.fermer();
  });

  it('un événement validé par le serveur ne va qu\'au serveur ; ce que le bloc envoie part à tous, expéditeur compris', async () => {
    const ok = crochets({
      jouer: async (_s, quand, contexte) => {
        if (quand !== 'evenement') return;
        if ((contexte.evenement as { rang: number }).rang > 3) throw new Error('rang impossible');
        contexte.envoyer('etoile-prise', { nom: contexte.joueur!.nom, rang: (contexte.evenement as { rang: number }).rang });
      },
    });
    const salons = creerSalons([REGLES], ok);
    const a = await entrer(salons, { mode: 'ouvert' });
    const b = await entrer(salons, { mode: 'ouvert' });
    await a.envoyer({ t: 'ev', n: 'etoile', d: { rang: 1 }, s: 1 });
    await a.envoyer({ t: 'ev', n: 'etoile', d: { rang: 9 }, s: 2 });
    for (const x of [a, b]) expect(derniers(x.client, 'ev').map((e) => [e.n, e.d, e.de])).toEqual([['etoile-prise', { nom: 'Joueur 1', rang: 1 }, 'serveur']]);
    expect(a.client.ferme).toBeUndefined();
    salons.fermer();
  });

  it('quand un joueur rejoint : le nouveau reçoit son entrée avant ce que le bloc envoie', async () => {
    const salons = creerSalons([REGLES], crochets({ jouer: async (_s, quand, contexte) => { if (quand === 'rejoint') contexte.envoyer('bienvenue', { nom: contexte.joueur!.nom }); } }));
    const a = await entrer(salons, { mode: 'ouvert' });
    expect(a.client.recus.map((m) => m.t).slice(0, 2)).toEqual(['entre', 'ev']);
    expect(dernier(a.client, 'ev')).toMatchObject({ n: 'bienvenue', d: { nom: 'Joueur 1' }, de: 'serveur' });
    salons.fermer();
  });
});

describe('la latence, les départs et la reprise', () => {
  it('la latence est mesurée par le serveur (ping, pong) ; un pong inventé ne compte pas', async () => {
    const salons = creerSalons([REGLES], crochets());
    const a = await entrer(salons, { mode: 'ouvert' });
    const b = await entrer(salons, { mode: 'ouvert' });
    await attendre(2000);
    const ping = dernier(a.client, 'ping')!;
    await attendre(80);
    await a.envoyer({ t: 'pong', h: ping.h });
    await a.envoyer({ t: 'pong', h: 0 });
    await attendre(1100);
    const vu = (dernier(b.client, 'etats')!.j as { latence: number }[])[0]!;
    expect(vu.latence).toBeGreaterThanOrEqual(80);
    expect(vu.latence).toBeLessThan(200);
    salons.fermer();
  });

  it('quitter : les autres ne le voient plus, et « quand un joueur quitte » se joue', async () => {
    const c = crochets();
    const salons = creerSalons([REGLES], c);
    const a = await entrer(salons, { mode: 'ouvert' });
    const b = await entrer(salons, { mode: 'ouvert' });
    await a.envoyer({ t: 'quitter' });
    await attendre(1100);
    expect(dernier(b.client, 'etats')!.j).toEqual([]);
    expect(c.joues.filter((j) => j.quand === 'quitte').map((j) => j.contexte.joueur!.nom)).toEqual(['Joueur 1']);
    salons.fermer();
  });

  it('« quitter » suivi aussitôt de la fermeture : le départ compte tout de suite (pas de grâce)', async () => {
    const c = crochets();
    const salons = creerSalons([REGLES], c);
    const a = await entrer(salons, { mode: 'ouvert' });
    const b = await entrer(salons, { mode: 'ouvert' });
    a.ecoute.message(JSON.stringify({ t: 'quitter' }));
    a.ecoute.fin();
    await attendre(1100);
    expect(dernier(b.client, 'etats')!.j).toEqual([]);
    expect(c.joues.filter((j) => j.quand === 'quitte').length).toBe(1);
    salons.fermer();
  });

  it('une coupure : le joueur reste (connecte faux) 15 secondes, puis part', async () => {
    const c = crochets();
    const salons = creerSalons([REGLES], c);
    const a = await entrer(salons, { mode: 'ouvert' });
    const b = await entrer(salons, { mode: 'ouvert' });
    a.ecoute.fin();
    await attendre(1100);
    expect((dernier(b.client, 'etats')!.j as { connecte: boolean }[])[0]!.connecte).toBe(false);
    expect(c.joues.some((j) => j.quand === 'quitte')).toBe(false);
    await attendre(15000);
    expect(dernier(b.client, 'etats')!.j).toEqual([]);
    expect(c.joues.some((j) => j.quand === 'quitte')).toBe(true);
    salons.fermer();
  });

  it('la reprise dans la grâce : même id, événements manqués renvoyés, les siens non doublés', async () => {
    const salons = creerSalons([REGLES], crochets());
    const a = await entrer(salons, { mode: 'ouvert' });
    const b = await entrer(salons, { mode: 'ouvert' });
    const entree = dernier(a.client, 'entre')!;
    await a.envoyer({ t: 'ev', n: 'coucou', s: 1 });
    const recu = Number(dernier(a.client, 'entre')!.s);
    a.ecoute.fin();
    await b.envoyer({ t: 'ev', n: 'coucou', d: { manque: 1 }, s: 1 });
    await b.envoyer({ t: 'ev', n: 'coucou', d: { manque: 2 }, s: 2 });
    const reprise = await entrer(salons, { mode: 'ouvert', reprise: { jeton: entree.jeton, recu } });
    const nouvelle = dernier(reprise.client, 'entre')!;
    expect(nouvelle.id).toBe(entree.id);
    expect(nouvelle.nom).toBe('Joueur 1');
    expect(derniers(reprise.client, 'ev').map((e) => e.d)).toEqual([{ manque: 1 }, { manque: 2 }]);
    // Le client renvoie son événement 1 (non accusé) : déjà reçu, il n'est pas relayé une seconde fois.
    await reprise.envoyer({ t: 'ev', n: 'coucou', s: 1 });
    expect(derniers(b.client, 'ev').length).toBe(1);
    await attendre(1100);
    expect((dernier(b.client, 'etats')!.j as { connecte: boolean }[])[0]!.connecte).toBe(true);
    salons.fermer();
  });

  it('une reprise remplace une connexion encore ouverte (l\'ancienne est fermée)', async () => {
    const salons = creerSalons([REGLES], crochets());
    const a = await entrer(salons, { mode: 'ouvert' });
    const entree = dernier(a.client, 'entre')!;
    const reprise = await entrer(salons, { mode: 'ouvert', reprise: { jeton: entree.jeton, recu: 0 } });
    expect(dernier(reprise.client, 'entre')!.id).toBe(entree.id);
    expect(a.client.ferme?.code).toBe(4000);
    salons.fermer();
  });

  it('faux joueur : un jeton forgé, d\'un autre salon ou d\'un autre compte est refusé (4005)', async () => {
    const c = crochets();
    const salons = creerSalons([REGLES, { ...REGLES, nom: 'autre' }], c);
    const a = await entrer(salons, { mode: 'ouvert' }, 'compte-1');
    const entree = dernier(a.client, 'entre')!;
    const forge = await entrer(salons, { mode: 'ouvert', reprise: { jeton: 'faux.jeton', recu: 0 } });
    expect(forge.client.ferme?.code).toBe(4005);
    const autreCompte = await entrer(salons, { mode: 'ouvert', reprise: { jeton: entree.jeton, recu: 0 } }, 'compte-2');
    expect(autreCompte.client.ferme?.code).toBe(4005);
    const client = fauxClient();
    salons.accueillir('autre', client, 'compte-1').message(JSON.stringify({ t: 'entrer', mode: 'ouvert', reprise: { jeton: entree.jeton, recu: 0 } }));
    await attendre();
    expect(client.ferme?.code).toBe(4005);
    const inventee = c.signer({ s: 'circuit', i: 'salon-inexistant', j: String(entree.id), c: 'compte-1' });
    const perdu = await entrer(salons, { mode: 'ouvert', reprise: { jeton: inventee, recu: 0 } }, 'compte-1');
    expect(perdu.client.ferme?.code).toBe(4005);
    expect(a.client.ferme).toBeUndefined();
    salons.fermer();
  });

  it('le salon vide disparaît ; son horloge s\'arrête', async () => {
    const salons = creerSalons([REGLES], crochets());
    const a = await entrer(salons, { mode: 'creer' });
    const code = dernier(a.client, 'entre')!.code;
    await a.envoyer({ t: 'quitter' });
    const b = await entrer(salons, { mode: 'code', code });
    expect(b.client.ferme?.code).toBe(4004);
    expect(salons.nombreDeSalons()).toBe(0);
    salons.fermer();
  });
});

describe('le pas du salon', () => {
  it('se joue à la cadence avec ecart et la liste des joueurs (états bruts)', async () => {
    const c = crochets();
    const salons = creerSalons([{ ...REGLES, avecPas: true }], c);
    const a = await entrer(salons, { mode: 'ouvert' });
    await a.envoyer({ t: 'etat', d: { x: 5 } });
    await attendre(200);
    const pas = c.joues.filter((j) => j.quand === 'pas');
    expect(pas.length).toBeGreaterThanOrEqual(3);
    expect(pas.at(-1)!.contexte.ecart).toBeCloseTo(0.05);
    expect(pas.at(-1)!.contexte.joueurs).toEqual([{ id: dernier(a.client, 'entre')!.id, nom: 'Joueur 1', compte: null, latence: 0, connecte: true, x: 5 }]);
    salons.fermer();
  });
});

describe('multi-exemplaires avec relais (Redis)', () => {
  it('deux joueurs connectés à deux exemplaires différents d’un même salon se voient et échangent leurs événements', async () => {
    const abonnes: Array<(m: string) => void> = [];
    const codes = new Map<string, { id: string; nom: string; prive: boolean }>();
    const relais = {
      publier: (m: string) => { for (const f of abonnes) f(m); },
      abonner: (f: (m: string) => void) => { abonnes.push(f); },
      garderCode: (c: string, info: { id: string; nom: string; prive: boolean }) => { codes.set(c, info); },
      lireCode: (c: string) => codes.get(c) ?? null,
    };
    const s1 = creerSalons([REGLES], { ...crochets(), relais } as any);
    const s2 = creerSalons([REGLES], { ...crochets(), relais } as any);

    const a = await entrer(s1, { mode: 'ouvert' });
    const b = await entrer(s2, { mode: 'ouvert' });
    await a.envoyer({ t: 'etat', d: { x: 10, nom: 'Alice' } });
    await b.envoyer({ t: 'etat', d: { x: 20, nom: 'Bob' } });
    await a.envoyer({ t: 'ev', s: 1, n: 'coucou', d: { force: 3 } });
    await attendre(120);

    const etatsPourB = dernier(b.client, 'etats');
    expect(etatsPourB?.j.some((j: any) => j.nom === 'Alice' && j.d.x === 10)).toBe(true);
    const etatsPourA = dernier(a.client, 'etats');
    expect(etatsPourA?.j.some((j: any) => j.nom === 'Bob' && j.d.x === 20)).toBe(true);
    expect(dernier(b.client, 'ev')?.n).toBe('coucou');

    // Salon privé par code entre deux exemplaires
    const c1 = await entrer(s1, { mode: 'creer' });
    const codePrive = dernier(c1.client, 'entre')!.code;
    const c2 = await entrer(s2, { mode: 'code', code: codePrive });
    expect(c2.client.ferme).toBeUndefined();
    expect(dernier(c2.client, 'entre')?.code).toBe(codePrive);

    s1.fermer();
    s2.fermer();
  });
});
