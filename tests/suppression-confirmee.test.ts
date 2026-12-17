import { afterEach, describe, expect, it, vi } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { erreurs, programme } from './analyse/aide.js';
import { apiSimple, avecDotnet, jouerCs, siteSimple } from './api-existante/api-simple.js';

/**
 * « supprimer projet de "projets" de la source "api" avec confirmation = nom_tape » : une API demande parfois une
 * confirmation dans le corps d'une suppression (le nom tapé, un mot de passe). Mêmes champs, mêmes noms que « modifier ».
 */
const SOURCE = (adresse = 'https://api.exemple.org') => ['source "api" :', `>adresse "${adresse}"`, '>essais 0', '>donnee auteur :', '>>nomComplet : texte', '>donnee projet :', '>>id : texte', '>>nom : texte', '>>creePar : auteur', '>route "projets" :', '>>lire une liste de projet', '>>supprimer projet', ''];
const page = (action: string, source = SOURCE()) => programme(...source, 'page "accueil" :', '>variable projets_lus = []', '>variable nom_tape = "Atelier"', '>titre "A"', '>champ "Motif choisi"', '>quand la page se charge :', '>>envoyer requete vers "projets" de la source "api" dans projets_lus', '>pour chaque projet dans projets_lus :', '>>bouton "Supprimer"', '>>quand l\'utilisateur clique sur "Supprimer" :', `>>>${action}`);
const PHRASE = 'supprimer projet de "projets" de la source "api" avec confirmation = nom_tape';
const RICHE = `${PHRASE} et champ "Motif choisi" et creePar = projet.creePar et product_id = 3`;
const application = (action = RICHE, adresse?: string) => {
  const c = compiler(page(action, SOURCE(adresse)));
  expect(c.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return c.application!;
};
const options = { nom: 'Essai', source: 'a.humalis', adresse: 'https://s.exemple.org' };
const code = (f: Map<string, unknown>) => [...f].filter(([n, v]) => /ccueil\.(js|swift|kt|cs)$/.test(n) && typeof v === 'string').map(([, v]) => v).join('\n');

afterEach(() => { vi.unstubAllGlobals(); });

describe('la phrase', () => {
  it('accepte un ou plusieurs champs, et reste facultative', () => {
    for (const action of [PHRASE, RICHE, 'supprimer projet de "projets" de la source "api"', 'supprimer projet de "projets" de la source "api" avec champ "Motif choisi"']) expect(erreurs(page(action)), action).toEqual([]);
  });
  it('refuse une valeur inconnue, un nom sans valeur, et une route du serveur du fichier', () => {
    expect(erreurs(page(`${PHRASE}e`)).join('\n')).toMatch(/nom_tapee/);
    expect(() => erreurs(page('supprimer projet de "projets" de la source "api" avec confirmation'))).toThrow(/« = » suivi de la valeur de « confirmation »/);
    const serveur = programme('serveur "s" :', '>donnee note :', '>>titre : texte', '>route "notes" :', '>>tout le monde peut lire note', '>>tout le monde peut supprimer note', 'page "a" :', '>variable notes_lues = []', '>titre "A"', '>quand la page se charge :', '>>envoyer requete vers "notes" dans notes_lues', '>pour chaque n dans notes_lues :', '>>bouton "X"', '>>quand l\'utilisateur clique sur "X" :', '>>>supprimer n de "notes" avec confirmation = "x"');
    expect(erreurs(serveur).join('\n')).toMatch(/« supprimer … avec … » envoie ses champs à une API existante/);
  });
  it('la même protection de l’adresse : l’identifiant écrit deux fois, une valeur qui n’est pas un texte', () => {
    expect(erreurs(page('supprimer projet de "projets/{projet.id}" de la source "api" avec confirmation = nom_tape')).join('\n')).toMatch(/ajouté tout seul/);
    expect(erreurs(page('supprimer projet de "projets/{projets_lus}" de la source "api" avec confirmation = nom_tape')).join('\n')).toMatch(/adresse/);
  });
});

describe('ce qui part', () => {
  it('chaque cible envoie DELETE avec les noms écrits', () => {
    const a = () => application() as never;
    expect(code(genererProjetMoteur(a(), options))).toMatch(/serveur\.supprimer\('projets', projet[^\n]*\.id, \{ source: 'api' \}, \{ 'confirmation': nomTape\.v, 'motifChoisi': [^\n]*, 'creePar': [^\n]*, 'product_id': 3 \}\)/);
    expect(code(genererProjetApple(a(), options).fichiers)).toMatch(/appelReussi\("projets", methode: "DELETE", envoi: \["confirmation": [^\n]*"motifChoisi"[^\n]*"creePar"[^\n]*"product_id"[^\n]*\], id: /);
    expect(code(genererProjetAndroid(a(), options as never).fichiers)).toMatch(/appelReussi\("projets", methode = "DELETE", envoi = fiche\("confirmation" to [^\n]*"motifChoisi"[^\n]*"creePar"[^\n]*"product_id"/);
    expect(code(genererProjetWindows(a(), options as never).fichiers)).toMatch(/Reussi\("projets", "DELETE", envoi: V\.FicheDe\(\("confirmation", [^\n]*"motifChoisi"[^\n]*"creePar"[^\n]*"product_id"/);
  });
  it('sans « avec », rien ne change : aucun corps', () => {
    const a = () => application('supprimer projet de "projets" de la source "api"') as never;
    expect(code(genererProjetMoteur(a(), options))).toMatch(/serveur\.supprimer\('projets', [^\n]*\.id, \{ source: 'api' \}\)/);
    for (const f of [genererProjetApple(a(), options).fichiers, genererProjetAndroid(a(), options as never).fichiers, genererProjetWindows(a(), options as never).fichiers]) expect(code(f).split('\n').filter((l) => l.includes('DELETE')).join()).not.toMatch(/envoi/);
  });

  const REPONSES = { '/projets/7': { corps: '{}' }, '/projets': { corps: '[]' } };
  it('le web : le corps, ses noms exacts au fond d’une fiche, et un identifiant hostile refusé', async () => {
    const { serveur, recus, messages } = await siteSimple(application(), REPONSES);
    await serveur.supprimer('projets', '7', { source: 'api' }, { confirmation: 'Atelier', creePar: { nomcomplet: 'Awa' } });
    await serveur.supprimer('projets', '7', { source: 'api' });
    expect(recus).toEqual([
      { methode: 'DELETE', url: '/projets/7', type: 'application/json', corps: { confirmation: 'Atelier', creePar: { nomComplet: 'Awa' } } },
      { methode: 'DELETE', url: '/projets/7', type: null, corps: undefined },
    ]);
    for (const id of ['..', '', null, '../7']) await serveur.supprimer('projets', id, { source: 'api' }, { confirmation: 'Atelier' });
    expect(recus).toHaveLength(2);
    expect(messages).toHaveLength(4);
  });
  it.skipIf(!avecDotnet)('C#, par le Serveur.cs produit', async () => {
    const api = await apiSimple(REPONSES);
    try {
      jouerCs(application(RICHE, api.base), `
await Serveur.Reussi("projets", "DELETE", envoi: V.FicheDe(("confirmation", "Atelier"), ("creePar", V.FicheDe(("nomcomplet", "Awa")))), id: "7", source: Sources.Api);
await Serveur.Reussi("projets", "DELETE", id: "7", source: Sources.Api);`);
      expect((await api.recus()).map((r) => [r.methode, r.url, r.corps])).toEqual([['DELETE', '/projets/7', { confirmation: 'Atelier', creePar: { nomComplet: 'Awa' } }], ['DELETE', '/projets/7', undefined]]);
    } finally { api.enfant.kill(); }
  }, 240_000);
});
