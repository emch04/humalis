import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { erreurs, programme } from './analyse/aide.js';
import { pageJouable } from './aide-page-web.js';
import { lancerCs, avecDotnet } from './api-existante/api-simple.js';
import { compiler } from '../src/compilateur.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { siteStatique } from './revue-400/aide-z7.js';

/** « si erreur : » lit « erreur.statut » : 401, 429, 503… ou rien quand il n'y a pas eu de réponse. */
const SOURCE = (adresse = 'http://localhost') => ['source "api" :', `>adresse "${adresse}"`, '>erreur dans "message"', '>essais 0', '>donnee note :', '>>id : texte', '>route "notes" :', '>>creer note'];
const clic = (...corps: string[]) => programme(...SOURCE(), 'page "accueil" :', '>variable vu = ""', '>titre "A"', '>bouton "Go"', '>quand l\'utilisateur clique sur "Go" :', ...corps, '>texte vu');
const ENVOI = '>>>envoyer requete vers "notes" de la source "api" avec id = "x"';

describe('erreur.statut — la phrase', () => {
  it('se lit dans « si erreur », se compare à un nombre et à rien, et s’écrit dans un texte', () => {
    expect(erreurs(clic('>>essayer :', ENVOI, '>>si erreur :', '>>>si erreur.statut est 429 :', '>>>>changer vu par "trop"', '>>>sinon :', '>>>>si erreur.statut est rien :', '>>>>>changer vu par "coupure"', '>>>>sinon :', '>>>>>changer vu par "refus {erreur.statut} : {raison}"'))).toEqual([]);
  });
  it('n’existe pas ailleurs, et un autre champ est refusé', () => {
    expect(erreurs(clic('>>si erreur.statut est 429 :', '>>>changer vu par "x"')).join()).toMatch(/erreur/);
    expect(erreurs(clic('>>essayer :', ENVOI, '>>si erreur :', '>>>changer vu par erreur.code')).join()).toMatch(/erreur/);
  });
  it('une variable du programme qui s’appelle « erreur » garde sa place', () => {
    expect(erreurs(programme(...SOURCE(), 'page "accueil" :', '>variable erreur = fiche avec statut "neuf"', '>titre "A"', '>bouton "Go"', '>quand l\'utilisateur clique sur "Go" :', '>>essayer :', ENVOI, '>>si erreur :', '>>>changer erreur.statut par "vieux"', '>texte erreur.statut'))).toEqual([]);
  });
});

describe('erreur.statut — les noms du programme', () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  const vaut = async (tete: string[], corps: string[]) => {
    const p = await pageJouable(programme(...SOURCE(), 'page "accueil" :', ...tete, '>variable vu = ""', '>titre "A"', '>bouton "Go"', '>quand l\'utilisateur clique sur "Go" :', '>>essayer :', ENVOI, '>>si erreur :', ...corps, '>texte vu'), () => ({ statut: 429, corps: {} }) as never);
    await p.jouer('quandCliqueGo');
    return p.valeur('vu');
  };
  it('une variable « statut_erreur » garde sa valeur', async () => {
    expect(await vaut(['>variable statut_erreur = "la mienne"'], ['>>>changer vu par statut_erreur'])).toBe('la mienne');
    expect(await vaut(['>variable statut_erreur = "la mienne"'], ['>>>si erreur.statut est 429 :', '>>>>changer vu par statut_erreur'])).toBe('la mienne');
  });
  it('une variable « erreur » déclarée dans « si erreur » passe avant', async () => {
    expect(await vaut([], ['>>>variable erreur = fiche avec statut "locale"', '>>>changer vu par erreur.statut'])).toBe('locale');
  });
});

/** Le statut, dit par une comparaison (le dessin des nombres est remplacé dans cet essai). */
const DIRE = ['401', '422', '429', '500'].flatMap((n) => [`>>>si erreur.statut est ${n} :`, `>>>>afficher "refus ${n}"`]).concat('>>>si erreur.statut est rien :', '>>>>afficher "coupure"');
const PAGE = clic('>>essayer :', ENVOI, '>>si erreur :', ...DIRE);

describe('erreur.statut — sur le web', () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  it('vaut le statut de la réponse, ou rien sans réponse', async () => {
    let r: object = {};
    const p = await pageJouable(PAGE, () => r as never);
    r = { statut: 429, corps: {} };
    expect(await p.jouer('quandCliqueGo')).toEqual(['info refus 429']);
    r = { statut: 401, corps: { message: 'Non' } };
    expect(await p.jouer('quandCliqueGo')).toEqual(['info refus 401']);
    r = { statut: 500, corps: {} };
    expect(await p.jouer('quandCliqueGo')).toEqual(['info refus 500']);
    r = { coupure: true };
    expect(await p.jouer('quandCliqueGo')).toEqual(['info coupure']);
  });
  it('vaut aussi pour le serveur du projet et pour la connexion', async () => {
    const source = programme('serveur "s" :', '>donnee note :', '>>texte_note : texte', '>route "notes" :', '>>tout le monde peut creer note', 'page "accueil" :', '>titre "A"', '>champ email "Email"', '>champ mot de passe "Mdp"', '>bouton "Go"',
      '>quand l\'utilisateur clique sur "Go" :', '>>essayer :', '>>>envoyer requete vers "/api/notes" avec texte_note = "x"', '>>si erreur :', ...DIRE,
      '>bouton "Entrer"', '>quand l\'utilisateur clique sur "Entrer" :', '>>essayer :', '>>>se connecter avec champ "Email" et champ "Mdp"', '>>si erreur :', ...DIRE);
    let statut = 422;
    const p = await pageJouable(source, () => ({ statut, corps: { erreur: 'non' } }));
    expect(await p.jouer('quandCliqueGo')).toEqual(['info refus 422']);
    statut = 429;
    expect(await p.jouer('quandCliqueEntrer')).toEqual(['info refus 429']);
    statut = 401;
    expect(await p.jouer('quandCliqueEntrer')).toEqual(['info refus 401']);
  });
  it('le site statique le donne aussi', () => {
    const page = String(siteStatique(programme('serveur "s" :', '>donnee note :', '>>texte_note : texte', '>route "notes" :', '>>tout le monde peut creer note', 'page "accueil" :', '>titre "A"', '>bouton "Go"', '>quand l\'utilisateur clique sur "Go" :', '>>essayer :', '>>>envoyer requete vers "/api/notes" avec texte_note = "x"', '>>si erreur :', '>>>afficher "{erreur.statut}"')).get('pages/accueil.js'));
    expect(page).toContain('temoinEssai.statut ?? null');
  });
});

describe('erreur.statut — les applications', () => {
  const app = (adresse?: string) => compiler(PAGE.replace('http://localhost', adresse ?? 'http://localhost')).application!;
  const o = { nom: 'Essai', source: 'a.humalis' } as never;
  const tout = (f: Map<string, unknown>, fin: string) => [...f].filter(([n]) => n.endsWith(fin)).map(([, c]) => String(c)).join('\n');
  it('chaque projet lit le statut de l’erreur rattrapée', () => {
    expect(tout(genererProjetApple(app(), o).fichiers, '.swift')).toMatch(/let statutErreur: Double\? = statutDe\(error\)/);
    expect(tout(genererProjetAndroid(app(), o).fichiers, '.kt')).toMatch(/val statutErreur\d+: Any\? = statutDe\(/);
    expect(tout(genererProjetWindows(app(), o).fichiers, '.cs')).toMatch(/object\? statut\w+ = V\.StatutDe\(/);
  });

  let api: Server, base = '';
  beforeAll(async () => {
    api = createServer((req, res) => { req.resume().on('end', () => { const s = Number(req.url!.slice(1)); res.writeHead(s, { 'content-type': 'application/json', connection: 'close' }); res.end('{"message":"Non"}'); }); });
    await new Promise<void>((pret) => api.listen(0, '127.0.0.1', pret));
    base = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;
  });
  afterAll(() => { api.close(); });

  it.skipIf(!avecDotnet)('C#, par le Serveur.cs produit', async () => {
    const lignes = await lancerCs(app(base), `
async System.Threading.Tasks.Task Dire(string a, Source? s) { try { await Serveur.Appel(a, envoi: new Fiche(), source: s); } catch (Exception e) { Console.WriteLine("§" + (V.StatutDe(e) is double n ? V.T(n) : "rien")); } }
Configuration.Serveur = "${base}";
foreach (var a in new[] { "/401", "/429", "/500", "/503" }) await Dire(a, Sources.Api);
foreach (var a in new[] { "/401", "/422", "/500" }) await Dire(a, null);
await Dire("/401", new Source("morte", "http://127.0.0.1:9"));
Console.WriteLine("§" + (V.StatutDe(new InvalidOperationException()) ?? "rien"));`);
    expect(lignes).toEqual(['401', '429', '500', '503', '401', '422', '500', 'rien', 'rien']);
  }, 240_000);
});
