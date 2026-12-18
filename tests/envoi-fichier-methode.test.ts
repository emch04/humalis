import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { erreurs, programme } from './analyse/aide.js';

/**
 * « envoyer fichier photo vers "moi/photo" de la source "…" en corps brut » partait toujours en POST, même vers une route qui
 * modifie la photo (PUT ou PATCH côté API). La méthode suit maintenant la route : « creer » envoie en POST, « modifier » en PATCH,
 * « modifier … par remplacement » en PUT. Une route qui dit à la fois « creer » et « modifier » est refusée avec la ligne.
 */
const avec = (regles: string[]) => programme(
  'source "boutique" :', '>adresse "https://api.exemple.org"', '>session astratra', '>donnee photo :', '>>adresse : texte', '>route "moi/photo" :', ...regles.map((r) => `>>${r}`), '',
  'page "profil" :', '>variable choisie = rien', '>variable recu = rien', '>fichier "Photo" dans choisie accepte images', '>bouton "Envoyer"',
  '>quand l\'utilisateur clique sur "Envoyer" :', '>>envoyer fichier choisie vers "moi/photo" de la source "boutique" en corps brut et fichier dans recu');
const CREER = avec(['creer photo']), MODIFIER = avec(['modifier photo']), REMPLACER = avec(['modifier photo par remplacement']);
const options = { nom: 'Essai', source: 'a.humalis' };
const tout = (fichiers: Map<string, unknown>, motif: RegExp) => [...fichiers].filter(([n]) => motif.test(n)).map(([, c]) => String(c)).join('\n');
const app = (source: string) => compiler(source).application!;

afterEach(() => vi.unstubAllGlobals());

describe('l’envoi d’un fichier suit la méthode de sa route', () => {
  it('l’analyse : creer, modifier et remplacer passent ; les deux à la fois, ou aucun, sont refusés avec la ligne', () => {
    expect(erreurs(CREER)).toEqual([]);
    expect(erreurs(MODIFIER)).toEqual([]);
    expect(erreurs(REMPLACER)).toEqual([]);
    expect(erreurs(avec(['creer photo', 'modifier photo']))).toEqual([
      '16 : la route « moi/photo » de la source « boutique » dit à la fois « creer » et « modifier » : l\'envoi du fichier ne sait pas s\'il crée (POST) ou modifie (PATCH). Gardez une seule des deux pour cette route.',
    ]);
    expect(erreurs(avec(['lire photo']))).toEqual(['15 : la route « moi/photo » de la source « boutique » ne dit ni « creer … » ni « modifier … » : l\'envoi d\'un fichier n\'est pas permis.']);
  });

  it('le web : la page passe la méthode, et le transport l’emploie (exécuté)', async () => {
    const web = (source: string) => genererProjetMoteur(app(source), { nom: 'e', adresse: 'http://localhost', source: 'a.humalis' });
    expect(tout(web(CREER), /couches\/profil\.js$/)).not.toContain('methode:');
    expect(tout(web(MODIFIER), /couches\/profil\.js$/)).toContain("methode: 'PATCH'");
    expect(tout(web(REMPLACER), /couches\/profil\.js$/)).toContain("methode: 'PUT'");
    // Le vrai transport (serveur.js), devant un faux XMLHttpRequest qui note la méthode.
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-methode-'));
    writeFileSync(join(dossier, 'package.json'), '{ "type": "module" }');
    const serveurJs = web(MODIFIER).get('src/humalis/serveur.js') as string;
    // Ses autres modules, réduits à des bouchons : seul le transport est joué.
    for (const [, noms, module] of serveurJs.matchAll(/import \{([^}]*)\} from '\.\/([\w-]+)\.js'/g)) {
      writeFileSync(join(dossier, `${module}.js`), noms!.split(',').map((n) => n.trim().split(' as ')[0]!).filter(Boolean).map((n) => `export const ${n} = ${n === 'signal' ? '(v) => ({ v })' : '(...a) => undefined'};`).join('\n'));
    }
    writeFileSync(join(dossier, 'serveur.js'), (web(MODIFIER).get('src/humalis/serveur.js') as string).replaceAll('import.meta.env', '({})').replace(/^import \{ createSessionClient, SessionExpiredError \} from '@astratra\/client';$/m, 'class SessionExpiredError extends Error {}\nconst createSessionClient = () => ({});'));
    const methodes: string[] = [];
    class FauxXhr { status = 200; responseText = '{"adresse":"a.png"}'; upload = {}; withCredentials = false; timeout = 0; onload?: () => void; open(m: string) { methodes.push(m); } setRequestHeader() {} send() { setTimeout(() => this.onload?.(), 0); } }
    vi.stubGlobal('XMLHttpRequest', FauxXhr);
    vi.stubGlobal('document', { cookie: 'astratra_csrf=x' });
    vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
    const serveur = (await import(/* @vite-ignore */ pathToFileURL(join(dossier, 'serveur.js')).href)) as { televerser: (f: unknown, a: string, o: Record<string, unknown>) => Promise<unknown> };
    const fichier = { nom: 'p.png', brut: new Blob(['x'], { type: 'image/png' }) };
    for (const methode of [undefined, 'PATCH', 'PUT']) await serveur.televerser(fichier, 'moi/photo', { source: 'boutique', corpsBrut: true, silencieux: true, ...(methode ? { methode } : {}) });
    expect(methodes).toEqual(['POST', 'PATCH', 'PUT']);
  });

  it('Apple, Android et Windows', () => {
    const swift = (s: string) => tout(genererProjetApple(app(s) as never, options).fichiers, /\.swift$/);
    expect(swift(MODIFIER)).toContain('methode: "PATCH"');
    expect(swift(REMPLACER)).toContain('methode: "PUT"');
    expect(swift(CREER)).toContain('var r = try requete(adresse, methode: methode, id: nil');
    const kt = (s: string) => tout(genererProjetAndroid(app(s) as never, options).fichiers, /\.kt$/);
    expect(kt(MODIFIER)).toContain('methode = "PATCH"');
    expect(kt(CREER)).toContain('connexion.requestMethod = methode');
    const cs = (s: string) => tout(genererProjetWindows(app(s) as never, options).fichiers, /\.cs$/);
    expect(cs(REMPLACER)).toContain('methode: "PUT"');
    expect(cs(CREER)).toContain('new HttpRequestMessage(new HttpMethod(methode)');
  });
});
