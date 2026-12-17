import { afterEach, describe, expect, it, vi } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { lecturesPermises, lireLesDonnees } from '../src/cibles/moteur/lecture-construction.js';
import { erreurs, programme } from './analyse/aide.js';
import { apiSimple, avecDotnet, jouerCs, siteSimple } from './api-existante/api-simple.js';

/** Une donnée d'une source est un type de fonction, et un champ peut être un dictionnaire (des clés choisies par l'API). */
const SOURCE = (adresse = 'https://api.exemple.org') => ['source "api" :', `>adresse "${adresse}"`, '>donnee mission :', '>>id : texte', '>>etatCourant : texte', '>>contexte : dictionnaire', '>>traces : liste de dictionnaires', '>route "missions" :', '>>lire une liste de mission', '>>creer mission', ''];
const FONCTIONS = [
  'fonction resume avec travail (mission) rend texte :', '>rendre travail.etatCourant', '',
  'fonction premiere avec travaux (liste de missions) rend mission ou rien :', '>si nombre de travaux est 0 :', '>>rendre rien', '>rendre element 1 de travaux', '',
];
const PAGE = ['page "accueil" :', '>variable missions_lues = []', '>titre "A"', '>quand la page se charge :', '>>envoyer requete vers "missions" de la source "api" dans missions_lues', '>pour chaque m dans missions_lues :', '>>texte resume(m)', '>>texte valeur de "creeLe" dans m.contexte', '>>pour chaque cle_lue dans cles de m.contexte :', '>>>texte cle_lue', '>>bouton "Renvoyer"', '>>quand l\'utilisateur clique sur "Renvoyer" :', '>>>envoyer requete vers "missions" de la source "api" avec etatCourant = "x" et contexte = m.contexte et copie = m'];
const COMPLET = (adresse?: string) => programme(...SOURCE(adresse), ...FONCTIONS, ...PAGE);
const application = (adresse?: string) => {
  const c = compiler(COMPLET(adresse));
  expect(c.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return c.application!;
};
const MISSION = { id: '1', etatCourant: 'ouverte', contexte: { creeLe: 'hier', etatCourant: { 'Clé libre': 1 }, product_id: 2 }, traces: [{ creeLe: 'a' }] };

afterEach(() => { vi.unstubAllGlobals(); });

describe('une donnée d’une source comme type de fonction', () => {
  it('se lit champ par champ, en liste, et avec « ou rien »', () => {
    expect(erreurs(COMPLET())).toEqual([]);
  });
  it('un champ qui n’existe pas, ou une autre sorte de valeur, est refusé', () => {
    expect(erreurs(programme(...SOURCE(), 'fonction f avec travail (mission) rend texte :', '>rendre travail.etatt', '', 'page "a" :', '>titre "A"')).join('\n')).toMatch(/« etatt » n'existe pas dans la donnée « mission »/);
    expect(erreurs(programme(...SOURCE(), ...FONCTIONS, 'page "a" :', '>titre "A"', '>texte resume("x")')).join('\n')).toMatch(/resume/);
  });
  it('un nom que personne ne déclare reste refusé, et la liste des types montre les données', () => {
    expect(erreurs(programme(...SOURCE(), 'fonction f avec travail (misson) rend texte :', '>rendre "x"', '', 'page "a" :', '>titre "A"')).join('\n')).toMatch(/« misson » n'existe pas.*mission/);
  });
  it('un type déclaré garde son nom, même si une source a une donnée pareille', () => {
    expect(erreurs(programme(...SOURCE(), 'type mission :', '>lieu : texte', '', 'fonction f avec travail (mission) rend texte :', '>rendre travail.lieu', '', 'page "a" :', '>titre "A"'))).toEqual([]);
  });
});

describe('un champ « dictionnaire » d’une source', () => {
  it('le web garde ses clés telles quelles, à l’aller et au retour', async () => {
    const { serveur, recus } = await siteSimple(application(), { '/missions': { corps: JSON.stringify([MISSION]) } });
    const [lue] = await serveur.lire('missions', [], { source: 'api' });
    expect(lue).toEqual({ id: '1', etatcourant: 'ouverte', contexte: MISSION.contexte, traces: MISSION.traces });
    await serveur.envoyer('missions', { contexte: lue.contexte, copie: lue }, undefined, { source: 'api' });
    expect(recus.at(-1)!.corps).toEqual({ contexte: MISSION.contexte, copie: MISSION });
  });

  it('lu pendant la construction du site, il garde aussi ses clés', async () => {
    const { lectures } = lecturesPermises(application(), { sources: ['missions'] });
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify([MISSION])));
    const [[lue]] = [...(await lireLesDonnees(lectures)).donnees.values()] as [Record<string, unknown>[]];
    expect(lue).toEqual({ id: '1', etatcourant: 'ouverte', contexte: MISSION.contexte, traces: MISSION.traces });
  });

  it.skipIf(!avecDotnet)('C# aussi, par le code produit', async () => {
    const api = await apiSimple({ '/missions': { corps: JSON.stringify([MISSION]) } });
    try {
      const lignes = jouerCs(application(api.base), `
var lues = (System.Collections.IEnumerable)(await Serveur.Lire("missions", source: Sources.Api)).valeur!;
foreach (var m in lues)
{
    Console.WriteLine(Fonctions.Resume(m));
    Console.WriteLine(V.EnJson(V.Champ(m, "contexte")));
    await Serveur.Reussi("missions", envoi: V.FicheDe(("contexte", V.Champ(m, "contexte")), ("copie", m)), source: Sources.Api);
}`);
      expect(lignes[0]).toBe('ouverte');
      expect(JSON.parse(lignes[1]!)).toEqual(MISSION.contexte);
      expect((await api.recus()).at(-1)!.corps).toEqual({ contexte: MISSION.contexte, copie: MISSION });
    } finally { api.enfant.kill(); }
  }, 240_000);

  it('chaque cible a son type, et sait quels champs ne pas traduire', () => {
    const options = { nom: 'Essai', source: 'a.humalis', adresse: 'https://s.exemple.org' };
    const tout = (f: Map<string, unknown>) => [...f.values()].filter((v): v is string => typeof v === 'string').join('\n');
    const apple = tout(genererProjetApple(application(), options).fichiers);
    expect(apple).toMatch(/var contexte: ValeurHumalis/);
    expect(apple).toMatch(/var traces: \[ValeurHumalis\]/);
    expect(apple).toContain('libres: ["contexte", "traces"]');
    expect(tout(genererProjetAndroid(application(), options as never).fichiers)).toContain('libres = setOf("contexte", "traces")');
    expect(tout(genererProjetWindows(application(), options as never).fichiers)).toContain('"contexte", "traces"');
    expect(tout(genererProjetMoteur(application(), options))).toContain('["contexte","traces"]');
  });

  it('une donnée d’un serveur Humalis n’a pas ce type', () => {
    expect(() => erreurs(programme('serveur "s" :', '>donnee note :', '>>libre : dictionnaire', '>route "notes" :', '>>tout le monde peut lire note', 'page "a" :', '>titre "A"'))).toThrow(/n'est pas un type de champ/);
  });
});
