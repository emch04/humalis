import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { programme } from './analyse/aide.js';

/**
 * Défaut 70 : les messages du serveur arrivaient dans la langue de l'appareil (l'iPhone en anglais), pas dans celle de
 * l'application. Chaque requête porte maintenant « Accept-Language » : la langue affichée par l'application ; une source
 * qui écrit elle-même cet en-tête garde le sien.
 */
const SOURCE = ['source "atelier" :', '>adresse "https://api.exemple.org"', '>session astratra', '>donnee probleme :', '>>titre : texte', '>route "problemes" :', '>>lire une liste de probleme', ''];
const PAGE = (avant: string[] = []) => programme(...avant, ...SOURCE, 'page "accueil" :', '>variable problemes = []', '>titre "Problèmes"', '>quand la page se charge :', '>>envoyer requete vers "problemes" de la source "atelier" dans problemes');
const MULTI = ['langues : francais, anglais', ''];
const options = { nom: 'Essai', source: 'a.humalis', adresse: 'https://s.exemple.org' };
const tout = (f: Map<string, unknown>, motif: RegExp) => [...f].filter(([n, c]) => motif.test(n) && typeof c === 'string').map(([, c]) => String(c)).join('\n');
const app = (s: string) => { const r = compiler(s); expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]); return r.application!; };

describe('le web : la langue de la page, exécuté', () => {
  const appels: { url: string; entetes: Headers }[] = [];
  let serveur: { lire: (adresse: string, ancien: unknown, o: Record<string, unknown>) => Promise<unknown> };
  beforeAll(async () => {
    const f = genererProjetMoteur(app(PAGE()), { nom: 'e', adresse: 'http://localhost', source: 'a.humalis' });
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-langue-'));
    writeFileSync(join(dossier, 'package.json'), '{ "type": "module" }');
    const serveurJs = (f.get('src/humalis/serveur.js') as string).replaceAll('import.meta.env', '({})')
      .replace(/^import \{ createSessionClient, SessionExpiredError \} from '@astratra\/client';$/m, 'class SessionExpiredError extends Error {}\nconst createSessionClient = () => ({});');
    for (const [, noms, module] of serveurJs.matchAll(/import \{([^}]*)\} from '\.\/([\w-]+)\.js'/g)) {
      writeFileSync(join(dossier, `${module}.js`), noms!.split(',').map((n) => n.trim().split(' as ')[0]!).filter(Boolean).map((n) => `export const ${n} = ${n === 'signal' ? '(v) => ({ v })' : n === 'creerCompteSecurise' ? '() => ({})' : '(...a) => undefined'};`).join('\n'));
    }
    writeFileSync(join(dossier, 'serveur.js'), serveurJs);
    // Le navigateur est réglé en anglais ; la page, elle, est en français.
    vi.stubGlobal('navigator', { language: 'en-US', languages: ['en-US'] });
    vi.stubGlobal('document', { cookie: '', documentElement: { lang: 'fr' } });
    vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
    vi.stubGlobal('fetch', async (url: string, o: RequestInit) => { appels.push({ url, entetes: new Headers(o.headers) }); return new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } }); });
    serveur = ((await import(/* @vite-ignore */ pathToFileURL(join(dossier, 'serveur.js')).href)) as { serveur: typeof serveur }).serveur;
  });

  it('une lecture d’une source porte « Accept-Language: fr »', async () => {
    await serveur.lire('/problemes', [], { source: 'atelier' });
    expect(appels.at(-1)!.url).toBe('https://api.exemple.org/problemes');
    expect(appels.at(-1)!.entetes.get('Accept-Language')).toBe('fr');
  });

  it('la langue suit la page (une version anglaise du site)', async () => {
    (globalThis.document as { documentElement: { lang: string } }).documentElement.lang = 'en';
    await serveur.lire('/problemes', [], { source: 'atelier' });
    expect(appels.at(-1)!.entetes.get('Accept-Language')).toBe('en');
    (globalThis.document as { documentElement: { lang: string } }).documentElement.lang = 'fr';
  });
});

describe('les autres cibles', () => {
  it('le site statique', () => {
    const js = tout(genererProjetStatique(app(PAGE()), options as never) as never, /humalis\.js$/);
    expect(js).toContain("if (!entetes.has('Accept-Language')) entetes.set('Accept-Language', document.documentElement.lang || 'fr');");
  });

  it('Apple : la langue de l’application, dans la session et à chaque requête', () => {
    const seule = tout(genererProjetApple(app(PAGE()), options).fichiers, /\.swift$/);
    expect(seule).toContain('static let langueEnvoyee = "fr"');
    expect(seule).toContain('reglages.httpAdditionalHeaders = ["Accept-Language": langue]');
    expect(seule).toContain('if r.value(forHTTPHeaderField: "Accept-Language") == nil { r.setValue(Configuration.langueEnvoyee, forHTTPHeaderField: "Accept-Language") }');
    expect(seule).toContain('r.setValue(Configuration.langueEnvoyee, forHTTPHeaderField: "Accept-Language")');
    const multi = tout(genererProjetApple(app(PAGE(MULTI)), options).fichiers, /\.swift$/);
    expect(multi).toContain('static var langueEnvoyee: String {');
    expect(multi).toContain('let gardee = UserDefaults.standard.string(forKey: "humalis:langue")');
  });

  it.skipIf(spawnSync('swiftc', ['--version']).status !== 0)('Apple : une langue changée dans l’application vaut dès la requête suivante (exécuté)', () => {
    const swift = tout(genererProjetApple(app(PAGE(MULTI)), options).fichiers, /\.swift$/);
    const session = /    private var ouverte: \(langue: String, session: URLSession\)\?\n[\s\S]*?\n    \}\n/.exec(swift)![0];
    const d = mkdtempSync(join(tmpdir(), 'humalis-langue-'));
    try {
      writeFileSync(join(d, 'main.swift'), `import Foundation
@MainActor enum Configuration { static var langueEnvoyee = "fr" }
@MainActor final class Serveur {
    private static let redirections: URLSessionDelegate? = nil
${session}
    var envoyee: String { session.configuration.httpAdditionalHeaders?["Accept-Language"] as? String ?? "" }
    var laMeme: Bool { session === session }
}
@MainActor func jouer() {
    let s = Serveur()
    print(s.envoyee, s.laMeme); Configuration.langueEnvoyee = "en"; print(s.envoyee, s.laMeme); Configuration.langueEnvoyee = "fr"; print(s.envoyee)
}
MainActor.assumeIsolated { jouer() }
`);
      const construit = spawnSync('swiftc', ['-module-cache-path', join(d, 'cache'), 'main.swift', '-o', 'essai'], { cwd: d, encoding: 'utf8' });
      expect(construit.status, construit.stderr).toBe(0);
      expect(spawnSync(join(d, 'essai'), { encoding: 'utf8' }).stdout.trim().split('\n')).toEqual(['fr true', 'en true', 'fr']);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 240_000);

  it('Android : la langue de l’application, sources et session', () => {
    const seule = tout(genererProjetAndroid(app(PAGE()), options as never).fichiers, /\.kt$/);
    expect(seule).toContain('const val LANGUE_ENVOYEE = "fr"');
    expect(seule).toContain('val entetes = linkedMapOf("Accept" to "application/json", "Accept-Language" to Configuration.LANGUE_ENVOYEE)');
    expect(seule).toContain('connexion.setRequestProperty("Accept-Language", Configuration.LANGUE_ENVOYEE)');
    expect(tout(genererProjetAndroid(app(PAGE(MULTI)), options as never).fichiers, /\.kt$/)).toContain('val LANGUE_ENVOYEE: String get() = Langues.code');
  });

  it('Windows : la langue de l’application, sources et session', () => {
    const cs = tout(genererProjetWindows(app(PAGE()), options as never).fichiers, /\.cs$/);
    expect(cs).toContain('if (!r.Headers.Contains("Accept-Language")) r.Headers.TryAddWithoutValidation("Accept-Language", Langues.Actuelle);');
    expect(cs).toContain('r.Headers.TryAddWithoutValidation("Accept-Language", Langues.Actuelle);');
  });
});
