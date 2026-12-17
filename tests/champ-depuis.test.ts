import { afterEach, describe, expect, it, vi } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { nommerApiExterne } from '../src/cibles/serveur/api-externe.js';
import { lecturesPermises, lireLesDonnees } from '../src/cibles/moteur/lecture-construction.js';
import { Machine } from '../src/machine/machine.js';
import { erreurs, programme } from './analyse/aide.js';
import { apiSimple, avecDotnet, jouerCs, siteSimple } from './api-existante/api-simple.js';

/**
 * « horodatage : texte depuis "le" » : l'API nomme un champ d'un mot que Humalis réserve (« le », « serveur »…). Les pages
 * lisent « horodatage » ; l'API reçoit et envoie « le », même au fond d'une fiche.
 */
const SOURCE = (adresse = 'https://api.exemple.org') => ['source "api" :', `>adresse "${adresse}"`, '>essais 0', '>donnee machine :', '>>nom : texte', '>>vuLe : texte depuis "le"', '>donnee mesure :', '>>id : texte depuis "_id"', '>>vuLe : texte depuis "le"', '>>machine_visee : machine depuis "serveur"', '>>autres : liste de machine depuis "serveurs"', '>>etiquettes : dictionnaire depuis "labels"', '>route "mesures" :', '>>lire une liste de mesure', '>>creer mesure', '>>modifier mesure', '>>supprimer mesure', ''];
const ACTIONS = [
  'envoyer requete vers "mesures" de la source "api" avec vuLe = "demain" et machine_visee = m.machine_visee et copie = m',
  'modifier m dans "mesures" de la source "api" avec vuLe = "hier" et etiquettes = m.etiquettes',
  'supprimer m de "mesures" de la source "api" avec vuLe = m.vuLe',
];
const PAGE = ['page "accueil" :', '>variable mesures_lues = []', '>titre "A"', '>champ "Vu le"', '>quand la page se charge :', '>>envoyer requete vers "mesures" de la source "api" dans mesures_lues', '>pour chaque m dans mesures_lues :', '>>texte m.vuLe', '>>texte m.machine_visee.vuLe', '>>pour chaque autre_machine dans m.autres :', '>>>texte autre_machine.nom', '>>texte valeur de "le" dans m.etiquettes', '>>bouton "Agir"', '>>quand l\'utilisateur clique sur "Agir" :', ...ACTIONS.map((x) => `>>>${x}`)];
const application = (adresse?: string) => {
  const c = compiler(programme(...SOURCE(adresse), ...PAGE));
  expect(c.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return c.application!;
};
const options = { nom: 'Essai', source: 'a.humalis', adresse: 'https://s.exemple.org' };
const fichier = (f: Map<string, unknown>, motif: RegExp) => [...f].filter(([n, v]) => motif.test(n) && typeof v === 'string').map(([, v]) => v).join('\n');
const PAGES = /ccueil\.(js|swift|kt|cs)$/;

/** Ce que l'API répond, avec ses propres noms. */
const MESURE = { _id: 'm1', le: '17 déc.', serveur: { nom: 'Images', le: 'midi' }, serveurs: [{ nom: 'Base', le: 'soir' }], labels: { le: 'nord', serveur: 'x' } };
const LUE = { id: 'm1', vule: '17 déc.', machineVisee: { nom: 'Images', vule: 'midi' }, autres: [{ nom: 'Base', vule: 'soir' }], etiquettes: { le: 'nord', serveur: 'x' } };

afterEach(() => { vi.unstubAllGlobals(); });

describe('« depuis » dans une donnée de source', () => {
  it('la page ne connaît que le nom du programme', () => {
    expect(erreurs(programme(...SOURCE(), ...PAGE))).toEqual([]);
    expect(erreurs(programme(...SOURCE(), ...PAGE.map((l) => l.replace('>>texte m.vuLe', '>>texte m.horodatage')))).join('\n')).toMatch(/« horodatage » n'existe pas dans la donnée « mesure »/);
  });
  const donnees = (...lignes: string[]) => programme('source "s" :', '>adresse "https://api.exemple.org"', ...lignes, '>route "r" :', '>>lire une liste de d', 'page "a" :', '>titre "A"');
  it('deux champs d’une donnée depuis le même nom sont refusés, même si l’un l’écrit sans « depuis »', () => {
    expect(erreurs(donnees('>donnee d :', '>>vu : texte depuis "le"', '>>quand_vu : texte depuis "le"')).join('\n')).toMatch(/« vu » et « quand_vu » viennent tous les deux de « le »/);
    expect(erreurs(donnees('>donnee d :', '>>titre : texte depuis "title"', '>>title : texte')).join('\n')).toMatch(/« titre » et « title » viennent tous les deux de « title »/);
  });
  it('dans une source, un nom de l’API et un nom des pages vont ensemble partout', () => {
    expect(erreurs(donnees('>donnee d :', '>>vu : texte depuis "le"', '>donnee e :', '>>date_vue : texte depuis "le"')).join('\n')).toMatch(/« le ».*« vu ».*« date_vue ».*même nom/);
    expect(erreurs(donnees('>donnee d :', '>>vu : texte depuis "le"', '>donnee e :', '>>vu : texte')).join('\n')).toMatch(/« vu ».*« le ».*« vu »/);
    expect(erreurs(donnees('>donnee d :', '>>vu : texte depuis "le"', '>donnee e :', '>>vu : texte depuis "le"'))).toEqual([]);
  });
  it('un nom vide est refusé ; une donnée du serveur du fichier n’a pas « depuis »', () => {
    expect(() => erreurs(donnees('>donnee d :', '>>vu : texte depuis ""'))).toThrow(/nom du champ dans l'API/);
    expect(() => erreurs(programme('serveur "s" :', '>donnee note :', '>>vu : texte depuis "le"', '>route "notes" :', '>>tout le monde peut lire note', 'page "a" :', '>titre "A"'))).toThrow(/« depuis "…" ».*une donnée d’une source/);
  });
});

describe('la lecture et l’envoi', () => {
  it('le web : lecture, envoi, objets imbriqués, listes et dictionnaires', async () => {
    const { serveur, recus } = await siteSimple(application(), { '/mesures': { corps: JSON.stringify([MESURE]) }, '/mesures/m1': { corps: '{}' } });
    const [lue] = await serveur.lire('mesures', [], { source: 'api' });
    expect(lue).toEqual(LUE);
    await serveur.envoyer('mesures', { copie: lue, liste: [lue.machineVisee] }, undefined, { source: 'api' });
    expect(recus.at(-1)!.corps).toEqual({ copie: MESURE, liste: [MESURE.serveur] });
  });
  it('les champs écrits dans une requête prennent le nom de l’API, sur toutes les cibles', () => {
    const a = () => application() as never;
    for (const [cible, f] of [['web', genererProjetMoteur(a(), options)], ['Apple', genererProjetApple(a(), options).fichiers], ['Android', genererProjetAndroid(a(), options as never).fichiers], ['Windows', genererProjetWindows(a(), options as never).fichiers]] as const) {
      const lignes = fichier(f, PAGES).split('\n').filter((l) => /"demain"|'demain'|"hier"|'hier'|DELETE|supprimer\(/.test(l));
      expect(lignes.length, cible).toBeGreaterThanOrEqual(3);
      for (const l of lignes) expect([/\ble\b['"]?(:| to|,)/.test(l), l.includes('vuLe')], `${cible} : ${l}`).toEqual([true, false]);
      expect(lignes.find((l) => /['"]demain/.test(l)), cible).toMatch(/['"]?serveur['"]?(:| to|,)/);
      expect(lignes.find((l) => /['"]hier/.test(l)), cible).toMatch(/['"]?labels['"]?(:| to|,)/);
    }
  });
  it('« avec champ "Vu le" » aussi : le libellé donne le nom du champ, puis celui de l’API', () => {
    const c = compiler(programme(...SOURCE(), 'page "accueil" :', '>titre "A"', '>champ "Machine visée"', '>bouton "Aller"', '>quand l\'utilisateur clique sur "Aller" :', '>>envoyer requete vers "mesures" de la source "api" avec champ "Machine visée"'));
    expect(fichier(genererProjetMoteur(c.application!, options), PAGES)).toMatch(/serveur\.envoyer\('\/mesures', \{ serveur: /);
  });
  it('lu pendant la construction du site', async () => {
    const { lectures } = lecturesPermises(application(), { sources: ['mesures'] });
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify([MESURE])));
    expect([...(await lireLesDonnees(lectures)).donnees.values()]).toEqual([[LUE]]);
  });
  it.skipIf(!avecDotnet)('C#, par le Serveur.cs produit', async () => {
    const api = await apiSimple({ '/mesures': { corps: JSON.stringify([MESURE]) } });
    try {
      const lignes = jouerCs(application(api.base), `
var lues = (System.Collections.IEnumerable)(await Serveur.Lire("mesures", source: Sources.Api)).valeur!;
foreach (var m in lues) { Console.WriteLine(V.EnJson(m)); await Serveur.Reussi("mesures", envoi: V.FicheDe(("copie", m)), source: Sources.Api); }`);
      expect(JSON.parse(lignes[0]!)).toEqual(LUE);
      expect((await api.recus()).at(-1)!.corps).toEqual({ copie: MESURE });
    } finally { api.enfant.kill(); }
  }, 240_000);
  it('Apple et Android portent la même table de noms', () => {
    const PAIRES = [['_id', 'id'], ['le', 'vule'], ['serveur', 'machineVisee'], ['serveurs', 'autres'], ['labels', 'etiquettes']];
    const apple = fichier(genererProjetApple(application(), options).fichiers, /Sources\.swift$/), android = fichier(genererProjetAndroid(application(), options as never).fichiers, /Sources\.kt$/);
    for (const [api, page] of PAIRES) {
      expect(apple).toContain(`("${api}", "${page}")`);
      expect(android).toContain(`"${api}" to "${page}"`);
    }
    expect(apple).toContain('libres: ["labels"]');
    expect(android).toContain('libres = setOf("labels")');
  });
});

describe('une action du serveur', () => {
  it('lit le nom du programme, envoie celui de l’API', () => {
    const c = compiler(programme('serveur "s" :', '>donnee note :', '>>cle : texte', '>route "notes" :', '>>connecte peut lire note', '>>connecte peut faire "chercher" sur note :', '>>>envoyer requete vers "mesures" de la source "depot" avec vuLe = note.cle dans reponse', '>>>changer note.cle par reponse.vuLe', 'source "depot" :', '>adresse "https://api.exemple.org"', '>jeton secret depuis l\'environnement "CLE"', '>donnee mesure :', '>>vuLe : texte depuis "le"', '>route "mesures" :', '>>connecte peut creer mesure', 'page "a" :', '>titre "A"'));
    expect(c.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    const code = genererProjetServeur(c.application!.serveurs[0]!, { nom: 's', source: 's.humalis' }).get('src/serveur.ts') as string;
    expect(code).toMatch(/nommerApiExterne\(await lireApiExterne\(Refus, [^\n]*\["?'?le'?"?\]: /);
    expect(code).toMatch(/champApiExterne\(json_\d+, "vuLe"\)/);
  });
  it('« humalis lancer » fait pareil, et envoie aussi une requête sans champ', async () => {
    const recus: unknown[] = [];
    const machine = new Machine({ adresse: () => 'http://localhost:5173', journal: () => undefined, lireApiExterne: async (_Refus, adresse, champs) => { recus.push([adresse, champs]); return { le: 'midi' }; } });
    const charge = await machine.charger(programme('serveur "s" :', '>donnee note :', '>>cle : texte', '>route "notes" :', '>>connecte peut lire note', '>>connecte peut creer note', '>>connecte peut faire "chercher" sur note :', '>>>envoyer requete vers "mesures" de la source "depot" avec vuLe = note.cle dans reponse', '>>>envoyer requete vers "mesures" de la source "depot" dans vide_recu', '>>>changer note.cle par reponse.vuLe', 'source "depot" :', '>adresse "https://api.exemple.org"', '>donnee mesure :', '>>vuLe : texte depuis "le"', '>route "mesures" :', '>>creer mesure', 'page "a" :', '>titre "A"'));
    expect(charge.ok, machine.erreurs).toBe(true);
    try {
      let jeton = '';
      const appeler = async (methode: string, chemin: string, corps: unknown) => {
        const r = await machine.traiter({ methode, chemin, requete: new URLSearchParams(), entetes: { ...(jeton ? { authorization: `Bearer ${jeton}` } : {}), cookie: 'astratra_csrf=essai', 'x-csrf-token': 'essai' }, corps } as never);
        return typeof r.corps === 'string' && r.corps ? JSON.parse(r.corps) : r.corps;
      };
      const essai = machine.serveur!.comptesDEssai[0]!;
      jeton = (await appeler('POST', '/auth/login', { email: essai.email, password: essai.motDePasse })).data.token;
      const creee = await appeler('POST', '/api/notes', { cle: 'a' });
      expect((await appeler('PATCH', `/api/notes/faire/chercher/${creee.id}`, {})).cle).toBe('midi');
      expect(recus).toEqual([['https://api.exemple.org/mesures', { le: 'a' }], ['https://api.exemple.org/mesures', {}]]);
    } finally { machine.arreter?.(); }
  });
  it('la traduction suit les objets et les listes, sans toucher au prototype', () => {
    const recue = nommerApiExterne(JSON.parse('{ "le": "a", "x": [{ "le": "b" }], "__proto__": { "admin": true } }'), [['le', 'vuLe']]) as { vuLe: string; x: unknown[]; admin?: boolean };
    expect([recue.vuLe, recue.x, recue.admin, ({} as { admin?: boolean }).admin]).toEqual(['a', [{ vuLe: 'b' }], undefined, undefined]);
    expect(nommerApiExterne('texte', [['le', 'vuLe']])).toBe('texte');
  });
});
