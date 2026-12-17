import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { programme } from './analyse/aide.js';

/**
 * À la première visite de « / » sans session, les composants d'une page « reservee a connecte » lisaient le serveur avant
 * de savoir qui est là : des 401, et leurs messages par-dessus la page de connexion.
 */
const SOURCE = programme(
  'serveur "boutique" :', '>donnee avis :', '>>note : nombre', '>route "avis" :', '>>connecte peut lire avis', '',
  'composant "Compteur" :', '>variable lus = []', '>texte "{nombre de lus}"', '>quand la page se charge :', '>>envoyer requete vers "avis" dans lus', '',
  'page "accueil" a l\'adresse "/" reservee a connecte sinon vers "connexion" :', '>titre "Accueil"', '>Compteur', '',
  'page "connexion" :', '>titre "Connexion"',
);
const application = () => {
  const c = compiler(SOURCE);
  expect(c.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return c.application! as never;
};
const options = { nom: 'Essai', source: 'a.humalis', adresse: 'http://localhost' } as never;

/** La navigation produite, sans navigateur : une couche commune et une page, chacune dit quand elle s'ouvre. */
async function ouvrir(reglages: { reservee?: { qui: string; sinon: string } }) {
  const fichiers = genererProjetMoteur(application(), options);
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-navigation-'));
  const ecrire = (nom: string, texte: string) => writeFileSync(join(dossier, nom), texte);
  ecrire('package.json', '{ "type": "module" }');
  ecrire('navigation.js', fichiers.get('src/humalis/navigation.js') as string);
  ecrire('moteur.js', `export const racine = (f) => { f(); return () => globalThis.__suite.push('ferme'); };
export const parcourir = () => [], nettoyer = () => {}, appliquer = () => {}, signal = (v) => ({ v });
export const executer = async (f, v) => f(v);\n`);
  ecrire('outils.js', 'export const minuteriesDeCouche = () => {};\n');
  ecrire('serveur.js', 'export const utilisateur = globalThis.__utilisateur;\nexport const relireSession = () => globalThis.__session;\n');
  const suite: string[] = [];
  const utilisateur = { connecte: false, admin: false, personne: null as null | { role: string } };
  let repondre!: () => void;
  const ecouteurs = new Map<string, (e: unknown) => void>();
  const element = { firstChild: null, removeAttribute: () => suite.push('dévoilée'), setAttribute: () => {} };
  vi.stubGlobal('__suite', suite);
  vi.stubGlobal('__utilisateur', utilisateur);
  vi.stubGlobal('__session', new Promise<void>((r) => { repondre = r; }));
  vi.stubGlobal('location', new URL('http://localhost/'));
  vi.stubGlobal('history', { state: null, replaceState: () => {}, pushState: () => {} });
  vi.stubGlobal('window', {});
  vi.stubGlobal('document', { querySelector: () => element, querySelectorAll: () => [], getElementById: () => null, body: {}, addEventListener: (nom: string, f: (e: unknown) => void) => ecouteurs.set(nom, f) });
  vi.stubGlobal('addEventListener', () => {});
  vi.stubGlobal('MutationObserver', class { observe() {} });
  vi.stubGlobal('fetch', (url: string) => { suite.push(`va vers ${url}`); return new Promise(() => {}); });
  const { enregistrer, naviguer } = (await import(/* @vite-ignore */ pathToFileURL(join(dossier, 'navigation.js')).href)) as { enregistrer: (...a: unknown[]) => void; naviguer: (url: string) => void };
  const couche = (nom: string) => [nom, () => { suite.push(`ouvre ${nom}`); return { auChargement: async () => { suite.push(`lit ${nom}`); } }; }];
  enregistrer('http://localhost/accueil.js', [couche('commun'), couche('page')], reglages);
  return {
    suite, naviguer,
    async session(connecte: boolean) { utilisateur.connecte = connecte; repondre(); await new Promise((r) => setTimeout(r, 5)); },
  };
}
const RESERVEE = { reservee: { qui: 'connecte', sinon: '/connexion' } };

afterEach(() => { vi.unstubAllGlobals(); });

describe('une page réservée attend la session', () => {
  it('sans session : la page ne s’ouvre jamais, elle part vers la connexion', async () => {
    const p = await ouvrir(RESERVEE);
    expect(p.suite).toEqual(['ouvre commun']);
    await p.session(false);
    expect(p.suite).toEqual(['ouvre commun', 'va vers /connexion/']);
  });
  it('avec une session : elle s’ouvre, puis lit', async () => {
    const p = await ouvrir(RESERVEE);
    await p.session(true);
    expect(p.suite).toEqual(['ouvre commun', 'ouvre page', 'dévoilée', 'lit commun', 'lit page']);
  });
  it('une page ouverte à tous n’attend pas pour s’ouvrir', async () => {
    const p = await ouvrir({});
    expect(p.suite).toEqual(['ouvre commun', 'ouvre page']);
    await p.session(false);
    expect(p.suite.slice(2)).toEqual(['dévoilée', 'lit commun', 'lit page']);
  });
  it('la personne est partie ailleurs pendant l’attente : la page réservée ne s’ouvre pas', async () => {
    const p = await ouvrir(RESERVEE);
    p.naviguer('/connexion');
    await p.session(true);
    expect(p.suite).not.toContain('ouvre page');
    expect(p.suite.filter((x) => x.startsWith('va vers'))).toEqual(['va vers /connexion/']);
  });
  it('les applications ne construisent la page qu’après la session', () => {
    const tout = (f: Map<string, unknown>) => [...f.values()].filter((v) => typeof v === 'string').join('\n');
    expect(tout(genererProjetApple(application(), options).fichiers)).toMatch(/if !Session\.commun\.pret \{ ProgressView\(\) \}\s+else if autorise \{ contenu\(\) \}/);
    expect(tout(genererProjetAndroid(application(), options).fichiers)).toMatch(/if \(!Session\.pret\) \{[^}]*\}\s+return\s+\}[\s\S]*?if \(autorise\) contenu\(\)/);
    expect(tout(genererProjetWindows(application(), options).fichiers)).toMatch(/await Session\.Attendre\(\);[\s\S]*?return;[\s\S]*?Montrer\?\.Invoke\(page\);/);
  });
});
