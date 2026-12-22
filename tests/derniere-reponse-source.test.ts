import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';

/**
 * Une page déjà vue s'affiche tout de suite avec la dernière réponse de la source, puis la nouvelle la remplace. Avant, chaque
 * retour sur une page repassait par « est en chargement ».
 */
const PROGRAMME = programme(
  'source "catalogue" :', '>adresse "https://api.exemple.org"', '>session astratra', '>enveloppe ""', '',
  'page "articles" :', '>titre "Articles"', '>variable articles = []', '>quand la page se charge :', '>>envoyer requete vers "articles" de la source "catalogue" dans articles',
  '>si articles est en chargement :', '>>texte "Un instant"', '>bouton "Relire"', '>quand l\'utilisateur clique sur "Relire" :', '>>recharger articles',
  '>bouton "Chercher"', '>quand l\'utilisateur clique sur "Chercher" :', '>>envoyer requete vers "articles" de la source "catalogue" dans articles',
);
type Etat = { statut: string };
type Transport = { serveur: Record<'lire' | 'envoyer', (adresse: string, ...reste: unknown[]) => Promise<unknown>> };

afterEach(() => vi.unstubAllGlobals());

async function transport(repondre: (methode: string) => Response | Promise<Response>) {
  const resultat = compiler(PROGRAMME);
  expect(resultat.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  const fichiers = genererProjetMoteur(resultat.application!, { nom: 'e', adresse: 'http://localhost', source: 'a.humalis' });
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-derniere-reponse-'));
  writeFileSync(join(dossier, 'package.json'), '{ "type": "module" }');
  const code = (fichiers.get('src/humalis/serveur.js') as string).replaceAll('import.meta.env', '({})')
    .replace(/^import \{ createSessionClient, SessionExpiredError \} from '@astratra\/client';$/m, 'class SessionExpiredError extends Error {}\nconst createSessionClient = () => ({});');
  for (const [, noms, module] of code.matchAll(/import \{([^}]*)\} from '\.\/([\w-]+)\.js'/g)) {
    writeFileSync(join(dossier, `${module}.js`), noms!.split(',').map((n) => n.trim().split(' as ')[0]!).filter(Boolean).map((n) => `export const ${n} = ${n === 'signal' ? '(v) => ({ v })' : '() => {}'};`).join('\n'));
  }
  writeFileSync(join(dossier, 'serveur.js'), code);
  const ecouteurs = new Map<string, (() => void)[]>(), stockage: string[] = [];
  const memoire = { getItem: () => null, setItem: (_: string, v: string) => stockage.push(v), removeItem: () => {} };
  vi.stubGlobal('sessionStorage', memoire);
  vi.stubGlobal('localStorage', memoire);
  vi.stubGlobal('document', { cookie: 'astratra_csrf=x', addEventListener: () => {} });
  vi.stubGlobal('location', { origin: 'http://localhost' });
  vi.stubGlobal('addEventListener', (nom: string, f: () => void) => ecouteurs.set(nom, [...(ecouteurs.get(nom) ?? []), f]));
  vi.stubGlobal('dispatchEvent', (e: Event) => { for (const f of ecouteurs.get(e.type) ?? []) f(); return true; });
  vi.stubGlobal('fetch', async (_: string, o: RequestInit = {}) => repondre(o.method ?? 'GET'));
  const { serveur } = (await import(/* @vite-ignore */ pathToFileURL(join(dossier, 'serveur.js')).href)) as Transport;
  /** Ouvre la page : tout ce qui s'est affiché, dans l'ordre, et la réponse finale. */
  const ouvrir = async (options: Record<string, unknown> = {}) => {
    const suite: unknown[] = [];
    const finale = await serveur.lire('articles', [], { source: 'catalogue', silencieux: true, suivi: (e: Etat) => suite.push(e.statut), deja: (v: unknown) => suite.push(v), ...options });
    return { suite, finale };
  };
  return { ouvrir, serveur, stockage };
}
const json = (corps: unknown, statut = 200) => new Response(JSON.stringify(corps), { status: statut, headers: { 'Content-Type': 'application/json' } });

describe('la dernière réponse d’une source, à l’ouverture d’une page', () => {
  it('la première fois, elle attend ; ensuite, elle montre la réponse connue sans repasser par le chargement', async () => {
    let n = 0;
    const { ouvrir, stockage } = await transport(() => json([{ titre: `v${++n}` }]));
    const premiere = await ouvrir();
    expect(premiere.suite.filter((x) => typeof x !== 'string')).toEqual([]);
    expect(premiere.suite[0]).toBe('chargement');
    const seconde = await ouvrir();
    expect(seconde.suite[0]).toEqual([{ titre: 'v1' }]);
    expect(seconde.suite).not.toContain('chargement');
    expect(seconde.finale).toEqual([{ titre: 'v2' }]);
    expect(stockage.join('')).not.toContain('v1');
  });
  it('« recharger » ne remet jamais une ancienne réponse, mais la suivante s’en souvient', async () => {
    let n = 0;
    const { ouvrir } = await transport(() => json([++n]));
    await ouvrir();
    expect((await ouvrir({ contourner: true })).suite[0]).toBe('chargement');
    expect((await ouvrir()).suite[0]).toEqual([2]);
  });
  it('un envoi, puis la fin de la session, effacent ce qui était retenu', async () => {
    const { ouvrir, serveur } = await transport((m) => json(m === 'GET' ? [1] : {}));
    await ouvrir();
    await serveur.envoyer('articles', { titre: 'x' }, undefined, { source: 'catalogue' });
    expect((await ouvrir()).suite[0]).toBe('chargement');
    globalThis.dispatchEvent(new Event('humalis:deconnexion'));
    expect((await ouvrir()).suite[0]).toBe('chargement');
  });
  it('une lecture partie avant un envoi, ou avant la déconnexion, n’est pas retenue', async () => {
    for (const evenement of ['envoi', 'deconnexion']) {
      const lentes: ((r: Response) => void)[] = [];
      const { ouvrir, serveur } = await transport((m) => (m === 'GET' ? new Promise<Response>((r) => lentes.push(r)) : json({})));
      const enRoute = ouvrir();
      await vi.waitFor(() => expect(lentes).toHaveLength(1));
      if (evenement === 'envoi') await serveur.envoyer('articles', {}, undefined, { source: 'catalogue' });
      else globalThis.dispatchEvent(new Event('humalis:deconnexion'));
      lentes[0]!(json(['ancienne']));
      await enRoute;
      const suivante = ouvrir();
      await vi.waitFor(() => expect(lentes).toHaveLength(2));
      lentes[1]!(json(['nouvelle']));
      expect((await suivante).suite, evenement).not.toContainEqual(['ancienne']);
      vi.unstubAllGlobals();
    }
  });
  it('un refus retire la réponse montrée ; elle ne revient plus', async () => {
    let refuse = false;
    const { ouvrir } = await transport(() => (refuse ? json({ message: 'non' }, 403) : json([1])));
    await ouvrir();
    refuse = true;
    expect((await ouvrir()).finale).toEqual([]);
    refuse = false;
    expect((await ouvrir()).suite[0]).toBe('chargement');
  });
  it('une coupure garde la réponse à l’écran, et dit l’erreur', async () => {
    let coupe = false;
    const { ouvrir } = await transport(() => (coupe ? json({}, 500) : json([1])));
    await ouvrir();
    coupe = true;
    const { suite, finale } = await ouvrir();
    expect(finale).toEqual([1]);
    expect(suite.at(-1)).toBe('erreur');
  });
  it('le code produit ne le demande que dans « quand la page se charge »', () => {
    const fichiers = genererProjetMoteur(compiler(PROGRAMME).application!, { nom: 'e', adresse: 'http://localhost', source: 'a.humalis' });
    const couche = [...fichiers].filter(([nom]) => nom.startsWith('src/couches/')).map(([, c]) => String(c)).join('\n');
    expect(couche.match(/deja: \(connue\)/g)).toHaveLength(1);
    expect(couche.match(/serveur\.lire\('\/articles'/g)!.length).toBeGreaterThan(1);
  });
});
