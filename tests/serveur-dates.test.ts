import { beforeAll, describe, expect, it, vi } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { decalerDate, joursEntre } from '../src/cibles/format.js';
import { decalerDateHumalis, joursEntreHumalis, ordreHumalis } from '../src/cibles/serveur/valeurs-serveur.js';
import { Machine } from '../src/machine/machine.js';
import { BASES } from './aide-bases.js';
import { jouer, type Reponse } from './aide-serveur-produit.js';

/**
 * Comparer des dates sur le serveur : « si conge.date_fin est inferieur a conge.date_debut », « ou date_debut est
 * superieur a … ». Chaque côté était lu comme un nombre : « 2027-02-05 » n'en est pas un, la comparaison valait toujours
 * faux, et un « refuser » écrit dessous ne refusait jamais rien.
 */
const SOURCE = `serveur "conges" :
    roles employe
    donnee conge :
        nom : texte
        date_debut : date
        date_fin : date
        etat : texte au depart "demande"
        suivants : nombre au depart 0
        gardes : nombre au depart 0
        jours : nombre au depart 0
        retour : date au depart aujourd'hui
        rappel : texte au depart ""
    donnee fete :
        jour : date
    route "fetes" :
        connecte peut lire fete
        connecte peut creer fete
    route "conges" :
        connecte peut lire conge
        connecte peut creer conge
        quand conge est cree :
            si conge.date_fin est inferieur a conge.date_debut :
                refuser "la fin est avant le début"
            pour chaque autre dans conge :
                si autre.id est different de conge.id :
                    si autre.date_debut est inferieur ou egal a conge.date_fin et autre.date_fin est superieur ou egal a conge.date_debut :
                        refuser "ces dates sont déjà prises"
        connecte peut faire "marquer" sur conge :
            calcul fin = conge.date_fin
            calcul suivants = nombre de conge ou date_debut est superieur a fin
            changer conge.suivants par suivants
            pour chaque autre dans conge ou date_fin est inferieur a conge.date_debut :
                changer autre.etat par "avant"
            changer conge.gardes par nombre de (fete dont jour est superieur a conge.date_fin)
        connecte peut faire "compter" sur conge avec delai : nombre :
            changer conge.jours par (jours entre conge.date_debut et conge.date_fin) + 1
            changer conge.retour par conge.date_fin plus 1 jour
            calcul rappel = conge.date_debut moins delai mois
            changer conge.rappel par rappel
            si rappel est superieur a conge.date_debut :
                refuser "le rappel vient après"
            si jours entre aujourd'hui et conge.date_fin est inferieur a 0 :
                refuser "ce congé est passé"
        connecte peut faire "valider" sur conge :
            calcul fin = conge.date_fin
            si fin est inferieur a aujourd'hui :
                refuser "ce congé est passé"
            si conge.date_debut est superieur ou egal a "2090-01-01" :
                refuser "c'est trop loin"
            changer conge.etat par "valide"

page "accueil" :
    titre "Congés"
`;

/** Les mêmes demandes, dans le même ordre, sur les deux serveurs. */
const DEMANDES = `
const r = {};
const creer = async (nom, debut, fin) => { const x = await appel('POST', '/api/conges', { nom, dateDebut: debut, dateFin: fin }); r[nom] = x; return x.corps?.id; };
await creer('alEnvers', '2027-02-05', '2027-02-01');
const ete = await creer('ete', '2027-07-10', '2027-07-20');
await creer('chevauche', '2027-07-20', '2027-07-25');
const unJour = await creer('unJour', '2027-12-24', '2027-12-24');
const mai = await creer('mai', '2027-05-01', '2027-05-09');
const passe = await creer('passe', '2020-01-01', '2020-01-05');
const loin = await creer('loin', '2095-01-01', '2095-01-05');
// Une date écrite autrement, que le serveur accepte aussi : elle ne contourne pas la règle.
await creer('autreEcriture', 'Mar 5, 2027', 'Feb 5, 2027');
for (const jour of ['2027-01-01', '2027-07-20', '2027-11-01']) await appel('POST', '/api/fetes', { jour });
const hiver = await creer('hiver', '2028-01-31', '2028-03-02');
r.compter = await appel('PATCH', '/api/conges/faire/compter/' + hiver, { delai: -1 });
r.compterBien = await appel('PATCH', '/api/conges/faire/compter/' + hiver, { delai: 2 });
r.compterTrop = await appel('PATCH', '/api/conges/faire/compter/' + hiver, { delai: 1e300 });
r.compterPasse = await appel('PATCH', '/api/conges/faire/compter/' + passe, { delai: 1 });
r.lireHiver = await appel('GET', '/api/conges/' + hiver);
r.marquer = await appel('PATCH', '/api/conges/faire/marquer/' + ete, {});
r.liste = await appel('GET', '/api/conges');
r.validerPasse = await appel('PATCH', '/api/conges/faire/valider/' + passe, {});
r.validerLoin = await appel('PATCH', '/api/conges/faire/valider/' + loin, {});
r.validerMai = await appel('PATCH', '/api/conges/faire/valider/' + mai, {});
`;

const verifier = (lire: () => Record<string, Reponse>) => {
  it('« refuser » à la création annule la fiche', () => {
    const r = lire();
    expect(r.alEnvers).toMatchObject({ statut: 400, corps: { erreur: 'la fin est avant le début' } });
    expect(r.chevauche).toMatchObject({ statut: 400, corps: { erreur: 'ces dates sont déjà prises' } });
    expect(r.autreEcriture!.statut).toBe(400);
    for (const nom of ['ete', 'unJour', 'mai', 'passe', 'loin']) expect(r[nom]!.statut, nom).toBe(201);
    expect((r.liste!.corps as unknown as { nom: string }[]).map((c) => c.nom).sort()).toEqual(['ete', 'hiver', 'loin', 'mai', 'passe', 'unJour']);
  });
  it('« ou date … » et « dont date … » choisissent les bonnes fiches', () => {
    const r = lire();
    expect(r.marquer!.statut).toBeLessThan(300);
    const parNom = Object.fromEntries((r.liste!.corps as unknown as { nom: string; etat: string; suivants: number; gardes: number }[]).map((c) => [c.nom, c]));
    expect(Object.fromEntries(Object.values(parNom).map((c) => [c.nom, c.etat]))).toEqual({ ete: 'demande', unJour: 'demande', loin: 'demande', hiver: 'demande', mai: 'avant', passe: 'avant' });
    expect(parNom.ete).toMatchObject({ suivants: 3, gardes: 1 });
  });
  it('le serveur compte les jours et décale une date, comme une page', () => {
    const r = lire();
    expect(r.compter).toMatchObject({ statut: 400, corps: { erreur: 'le rappel vient après' } });
    expect(r.compterBien!.statut).toBeLessThan(300);
    // 2028 est bissextile : du 31 janvier au 2 mars inclus, 32 jours ; deux mois avant le 31 janvier, le 30 novembre.
    expect(r.lireHiver!.corps).toMatchObject({ jours: 32, retour: '2028-03-03', rappel: '2027-11-30' });
    expect(r.compterTrop).toMatchObject({ statut: 400, corps: { erreur: expect.stringContaining('sort du calendrier') } });
    expect(r.compterPasse).toMatchObject({ statut: 400, corps: { erreur: 'ce congé est passé' } });
  });
  it('une date se compare à aujourd’hui, à une date écrite, et passe par un calcul', () => {
    const r = lire();
    expect(r.validerPasse).toMatchObject({ statut: 400, corps: { erreur: 'ce congé est passé' } });
    expect(r.validerLoin).toMatchObject({ statut: 400, corps: { erreur: "c'est trop loin" } });
    expect(r.validerMai!.statut).toBeLessThan(300);
  });
};

const AVANT_PRODUIT = (stockages: string[]) => `
import { createMemoryUsersStore } from '@astratra/saas-kit';
import { hashPassword } from '@astratra/security';
import { creerServeur } from './dist/src/serveur.js';
import { creerStockageMemoire } from './dist/src/humalis/stockage.js';
const secret = 'Essai-Solide-2026!';
const usersStore = createMemoryUsersStore();
await usersStore.create({ email: 'a@essai.test', role: 'employe', passwordHash: await hashPassword(secret) });
const s = () => creerStockageMemoire();
const stockages = { ${stockages.map((n) => `${n}: s()`).join(', ')} };
const app = creerServeur({ jwtSecret: 'secret-de-test-assez-long-pour-les-sessions', usersStore, stockages });
const ecoute = app.listen(0);
await new Promise((pret) => ecoute.once('listening', pret));
const base = 'http://127.0.0.1:' + ecoute.address().port;
const json = { 'content-type': 'application/json' };
const entetes = { ...json, authorization: 'Bearer ' + (await (await fetch(base + '/auth/login', { method: 'POST', headers: json, body: JSON.stringify({ email: 'a@essai.test', password: secret }) })).json()).data.token };
const appel = async (methode, chemin, corps) => {
  const reponse = await fetch(base + chemin, { method: methode, headers: entetes, body: corps === undefined ? undefined : JSON.stringify(corps) });
  return { statut: reponse.status, corps: await reponse.json().catch(() => null) };
};
${DEMANDES}
ecoute.close();
ecoute.closeAllConnections();
console.log(JSON.stringify(r));
`;

describe.each(BASES)('les dates sur un vrai serveur produit, %s', (_nom, base) => {
  let r: Record<string, Reponse>;
  beforeAll(() => {
    r = jouer(SOURCE, 'serveur-dates', AVANT_PRODUIT, base);
  }, 300_000);
  verifier(() => r);
});

describe('les dates sur le serveur de « humalis lancer »', () => {
  let r: Record<string, Reponse>;
  beforeAll(async () => {
    const machine = new Machine({ adresse: () => 'http://localhost:5173', journal: () => undefined });
    await machine.charger(SOURCE);
    expect(machine.erreurs).toBe('');
    const demander = async (methode: string, chemin: string, entetes: Record<string, string>, corps?: unknown) => {
      const x = await machine.traiter({ methode, chemin, requete: new URLSearchParams(), entetes, corps: corps as Record<string, unknown> });
      return { statut: x.statut, corps: JSON.parse(String(x.corps || 'null')), entetes: x.entetes };
    };
    const csrf = ([] as string[]).concat((await demander('GET', '/api/conges', {})).entetes['set-cookie'] ?? []).find((c) => c.startsWith('astratra_csrf='))!.split(';')[0]!.split('=')[1]!;
    const { email, motDePasse } = machine.serveur!.comptesDEssai[0]!;
    const connexion = await demander('POST', '/auth/login', { cookie: `astratra_csrf=${csrf}`, 'x-csrf-token': csrf }, { email, password: motDePasse });
    const entetes = { authorization: `Bearer ${connexion.corps.data.token}`, cookie: `astratra_csrf=${csrf}`, 'x-csrf-token': csrf };
    const appel = (methode: string, chemin: string, corps?: unknown) => demander(methode, chemin, entetes, corps);
    r = await (new Function('appel', `return (async () => { ${DEMANDES} return r; })()`) as (a: unknown) => Promise<Record<string, Reponse>>)(appel);
  }, 60_000);
  verifier(() => r);
});

describe('un calcul avec une date', () => {
  it('est refusé à la compilation, au lieu de ne rien donner sur le serveur', () => {
    const calcul = (ligne: string) => compiler(SOURCE.replace('            calcul fin = conge.date_fin\n            calcul suivants', `            calcul fin = conge.date_fin\n            ${ligne}\n            calcul suivants`)).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message);
    expect(calcul('calcul jours = conge.date_fin - conge.date_debut').join()).toContain("une date n'en est pas un");
    expect(calcul('calcul jours = fin - 1').join()).toContain("une date n'en est pas un");
    expect(calcul('calcul jours = conge.suivants + 1')).toEqual([]);
  });
});

describe('les jours et les dates décalées du serveur', () => {
  const dates = ['2026-12-14', '2026-01-31', '2028-02-29', '2026-03-29', '2026-10-25', '1999-12-31', '2026-12-14T23:30:00.000Z', '', null, undefined];
  // Le jour d'un instant est celui de l'appareil dans une page, celui du temps universel sur le serveur : les mêmes en UTC.
  it('donnent le même résultat que dans une page, en temps universel', () => {
    vi.stubEnv('TZ', 'UTC');
    for (const a of dates) {
      for (const b of dates) expect(joursEntreHumalis(a, b), `${a} → ${b}`).toBe(joursEntre(a, b));
      for (const unite of ['jours', 'semaines', 'mois'] as const) for (const n of [0, 1, -1, 13, -13, 400]) expect(decalerDateHumalis(a, n, unite), `${a} ${n} ${unite}`).toBe(decalerDate(a, n, unite));
    }
    vi.unstubAllEnvs();
  });
  it('lisent une date écrite autrement, et ne rendent jamais une fausse date', () => {
    expect(joursEntreHumalis('Feb 5, 2027', '2027-02-08')).toBe(3);
    expect(decalerDateHumalis('Feb 5, 2027', 1, 'jours')).toBe('2027-02-06');
    for (const n of [1e300, 4e6, -4e6, NaN]) for (const u of ['jours', 'mois']) expect(() => decalerDateHumalis('2027-02-05', n, u), `${n} ${u}`).toThrow(/sort du calendrier/);
    expect(decalerDateHumalis('bientôt', 1, 'jours')).toBe('');
  });
  it('refusent à la compilation ce qui n’est pas une date, ou pas un nombre', () => {
    const avec = (ligne: string) => compiler(SOURCE.replace('            calcul rappel = conge', `            ${ligne}\n            calcul rappel = conge`)).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message).join();
    expect(avec('calcul ecart = jours entre conge.jours et conge.date_fin')).toContain("une date s'écrit comme");
    expect(avec('calcul lu = conge.nom\n            calcul suite = conge.date_fin plus lu jours')).toContain('attend un nombre');
    expect(avec('calcul lu = conge.jours\n            calcul suite = conge.date_fin plus lu jours')).toBe('');
  });
});

describe('l’ordre de deux valeurs du serveur', () => {
  it('compare des nombres, des dates et des textes ; jamais ce qui ne se compare pas', () => {
    expect(ordreHumalis(2, 10)).toBe(-1);
    expect(ordreHumalis('10', 9)).toBe(1);
    expect(ordreHumalis('10', '9')).toBe(1);
    expect(ordreHumalis('2027-02-05', '2027-02-01')).toBe(1);
    expect(ordreHumalis('2027-02-05', '2027-02-05', true)).toBe(0);
    expect(ordreHumalis('Feb 5, 2027', '2027-03-01', true)).toBe(-1);
    expect(ordreHumalis('2027-02-05', '2027-02-05T08:00:00.000Z', true)).toBe(-1);
    for (const [a, b] of [[undefined, 1], ['abc', 1], [{}, 1]]) expect(ordreHumalis(a, b)).toBeNaN();
    for (const [a, b] of [[undefined, '2027-01-01'], [null, '2027-01-01'], ['', '2027-01-01'], ['bientôt', '2027-01-01']]) expect(ordreHumalis(a, b, true)).toBeNaN();
  });
});
