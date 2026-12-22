import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { verifierPourLeStatique } from '../src/cibles/statique/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { avertissements, erreurs, programme } from './analyse/aide.js';
import { executerKotlinJvm, outilsJvm } from './aide-kotlin-jvm.js';

/**
 * « telecharger "organisations/{organisation}/export" de la source "centrale" dans le fichier "export.json" » : la réponse d'une
 * route, enregistrée telle quelle dans un fichier. Avec la session, et la preuve récente qu'une route sensible demande (403, une
 * reprise). Un refus ou une coupure va à « si erreur » sans laisser de fichier ; le nom proposé est nettoyé ; un gros fichier ne
 * passe ni par le texte ni par la mémoire de la page.
 */
const SOURCE = ['source "centrale" :', '>adresse "https://api.exemple.org"', '>session astratra', '>donnee export :', '>>nom : texte', '>route "organisations/:organisation/export" :', '>>lire un export', '>route "organisations/:organisation/membres" :', '>>creer export', ''];
const PAGE = (corps: string[], avant: string[] = []) => programme(...SOURCE, 'page "reglages" :', '>variable organisation = "o1"', ...avant, '>titre "Réglages"', '>bouton "Exporter"', '>quand l\'utilisateur clique sur "Exporter" :', ...corps.map((l) => `>>${l}`));
const PHRASE = 'telecharger "organisations/{organisation}/export" de la source "centrale" dans le fichier "export {organisation}.json"';
// La page lit la session, comme l'application : la preuve récente n'existe qu'avec elle.
const ESSAI = PAGE(['essayer :', `>${PHRASE}`, '>afficher reussite "Exporté"', 'si erreur :', '>afficher erreur "Raté : {raison}"'], ['>si utilisateur est connecte :', '>>texte "Bienvenue"']);
const app = (source: string) => compiler(source).application!;
const tout = (fichiers: Map<string, unknown>, motif: RegExp) => [...fichiers].filter(([n]) => motif.test(n)).map(([, c]) => String(c)).join('\n');
const options = { nom: 'Essai', source: 'a.humalis' };

describe('telecharger … de la source … dans le fichier … — l’analyse', () => {
  it('le programme passe', () => expect(erreurs(ESSAI)).toEqual([]));
  it('refuse une source inconnue, une route qui ne se lit pas, une route absente et un nom qui n’est pas un texte', () => {
    expect(erreurs(PAGE(['telecharger "x" de la source "autre" dans le fichier "a.json"']))[0]).toMatch(/aucune source « autre »/);
    expect(erreurs(PAGE(['telecharger "organisations/{organisation}/membres" de la source "centrale" dans le fichier "a.json"']))[0]).toContain('ne dit pas « lire … » : elle ne se télécharge pas');
    expect(erreurs(PAGE(['telecharger "inconnue" de la source "centrale" dans le fichier "a.json"']))[0]).toContain('aucune route « inconnue »');
    expect(erreurs(PAGE(['telecharger "organisations/{organisation}/export" de la source "centrale" dans le fichier 3']))[0]).toContain('le nom du fichier est un nombre');
  });
  it('sans « de la source » ou sans « dans le fichier » : une phrase qui dit comment l’écrire', () => {
    const lecture = (ligne: string) => compiler(PAGE([ligne])).diagnostics.map((d) => d.message).join('\n');
    expect(lecture('telecharger "a" dans le fichier "a.json"')).toContain('telecharger "a" de la source "…" dans le fichier "export.json"');
    expect(lecture('telecharger "a" de la source "centrale"')).toContain('telecharger "a" de la source "centrale" dans le fichier "export.json"');
  });
  it('hors d’un événement : refusé', () => {
    expect(erreurs(programme(...SOURCE, 'page "p" :', '>titre "P"', `>${PHRASE.replace('{organisation}', 'o1').replace('{organisation}', 'o1')}`)).join('\n')).toContain('telecharger');
  });
  it('une source qui ne décrit pas ses routes : un avertissement', () => {
    expect(avertissements(programme('source "s" :', '>adresse "https://a.org"', '', 'page "p" :', '>titre "P"', '>bouton "X"', '>quand l\'utilisateur clique sur "X" :', '>>telecharger "e" de la source "s" dans le fichier "e.csv"'))).toContain('8 : la source « s » ne décrit pas ses routes : « e » n\'est pas vérifiée.');
  });
  it('le site statique la refuse, avec la page', () => {
    expect(verifierPourLeStatique(app(ESSAI)).map((d) => d.message)).toContain('la page « reglages » utilise « telecharger … de la source », qui n\'est pas encore produit pour le site statique. Compile-la pour le web.');
  });
});

describe('le web : le vrai transport, exécuté', () => {
  type Appel = { url: string; options: RequestInit };
  let serveur: { telechargerDeLaSource: (adresse: string, nom: unknown, o: Record<string, unknown>) => Promise<boolean>; echecs: () => number; raison: () => string };
  const appels: Appel[] = [], liens: { download: string; href: string }[] = [], blobs = new Map<string, Blob>(), messages: string[] = [];
  let reponses: (() => Response | Promise<Response>)[] = [];
  let assures = 0;
  beforeAll(async () => {
    const f = genererProjetMoteur(app(ESSAI), { nom: 'e', adresse: 'http://localhost', source: 'a.humalis' });
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-telecharger-'));
    writeFileSync(join(dossier, 'package.json'), '{ "type": "module" }');
    const serveurJs = (f.get('src/humalis/serveur.js') as string).replaceAll('import.meta.env', '({})').replace('let preuve = null;', 'let preuve = globalThis.__preuve;')
      .replace(/^import \{ createSessionClient, SessionExpiredError \} from '@astratra\/client';$/m, 'class SessionExpiredError extends Error {}\nconst createSessionClient = () => ({});');
    for (const [, noms, module] of serveurJs.matchAll(/import \{([^}]*)\} from '\.\/([\w-]+)\.js'/g)) {
      writeFileSync(join(dossier, `${module}.js`), noms!.split(',').map((n) => n.trim().split(' as ')[0]!).filter(Boolean).map((n) => `export const ${n} = ${n === 'signal' ? '(v) => ({ v })' : n === 'afficherMessage' ? '(m) => globalThis.__messages.push(m)' : n === 'creerCompteSecurise' ? '() => ({ preuve: globalThis.__preuve })' : '(...a) => undefined'};`).join('\n'));
    }
    writeFileSync(join(dossier, 'serveur.js'), serveurJs);
    vi.stubGlobal('__messages', messages);
    vi.stubGlobal('__preuve', { combien: () => 0, assurer: async () => { assures++; } });
    vi.stubGlobal('document', { cookie: 'astratra_csrf=x', body: { append: () => {} }, createElement: () => { const lien = { download: '', href: '', rel: '', click() { liens.push({ download: lien.download, href: lien.href }); }, remove() {} }; return lien; } });
    vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
    vi.stubGlobal('fetch', async (url: string, o: RequestInit) => { appels.push({ url, options: o }); const r = reponses.shift(); if (!r) throw new TypeError('Failed to fetch'); return r(); });
    let n = 0;
    URL.createObjectURL = (b: Blob) => { const a = `blob:${++n}`; blobs.set(a, b); return a; };
    URL.revokeObjectURL = () => {};
    serveur = ((await import(/* @vite-ignore */ pathToFileURL(join(dossier, 'serveur.js')).href)) as { serveur: typeof serveur }).serveur;
  });
  afterEach(() => { appels.length = 0; liens.length = 0; messages.length = 0; reponses = []; assures = 0; });
  const telecharger = (nom: unknown = 'export.json') => serveur.telechargerDeLaSource('organisations/o1/export', nom, { source: 'centrale' });

  it('la réponse arrive dans un fichier, avec la session', async () => {
    reponses = [() => new Response('{"a":1}', { status: 200 })];
    expect(await telecharger()).toBe(true);
    expect(appels[0]!.url).toBe('https://api.exemple.org/organisations/o1/export');
    expect(appels[0]!.options.method).toBe('GET');
    expect(appels[0]!.options.credentials).toBe('include');
    expect(liens).toEqual([{ download: 'export.json', href: 'blob:1' }]);
    expect(await blobs.get('blob:1')!.text()).toBe('{"a":1}');
  });
  it('une preuve récente demandée (403) : la personne confirme, puis une seule reprise', async () => {
    const preuve = () => new Response('{"code":"preuve_recente_requise"}', { status: 403 });
    reponses = [preuve, () => new Response('ok', { status: 200 })];
    expect(await telecharger()).toBe(true);
    expect([assures, appels.length, liens.length]).toEqual([1, 2, 1]);
    // Encore refusée après la preuve : pas de seconde reprise, et pas de fichier.
    liens.length = 0; appels.length = 0; assures = 0;
    reponses = [preuve, preuve, preuve];
    const avant = serveur.echecs();
    expect(await telecharger()).toBe(false);
    expect([assures, appels.length, liens.length, serveur.echecs() - avant]).toEqual([1, 2, 0, 1]);
  });
  it('un refus ou une coupure : l’erreur est dite, aucun fichier', async () => {
    reponses = [() => new Response('{"message":"Accès refusé"}', { status: 403 })];
    expect(await telecharger()).toBe(false);
    expect(serveur.raison()).toBe('Accès refusé');
    reponses = [() => new Response('panne', { status: 500 })];
    expect(await telecharger()).toBe(false);
    reponses = [];
    expect(await telecharger()).toBe(false);
    expect(liens).toEqual([]);
    expect(messages.length).toBe(3);
  });
  it('le nom est nettoyé : ni dossier, ni caractère interdit, jamais vide', async () => {
    const noms: [unknown, string][] = [['../../etc/passwd', 'etc-passwd'], ['a/b\\c:d*e?f"g<h>i|j.json', 'a-b-c-d-e-f-g-h-i-j.json'], ['  .cache ', 'cache'], ['', 'telechargement'], ['\u0000\u001f', 'telechargement'], ['x'.repeat(300) + '.json', 'x'.repeat(150)]];
    for (const [nom] of noms) reponses.push(() => new Response('a', { status: 200 }));
    for (const [nom] of noms) await telecharger(nom);
    expect(liens.map((l) => l.download)).toEqual(noms.map(([, attendu]) => attendu));
  });
  it('un gros fichier passe en Blob, jamais par le texte de la page', async () => {
    const gros = new Uint8Array(32 * 1024 * 1024).fill(7);
    const reponse = new Response(gros, { status: 200 });
    const lu = vi.spyOn(reponse, 'text');
    reponses = [() => reponse];
    expect(await telecharger('gros.bin')).toBe(true);
    expect(lu).not.toHaveBeenCalled();
    expect(blobs.get(liens[0]!.href)!.size).toBe(gros.length);
  });
  it('la page : dans « essayer », un refus passe à « si erreur »', () => {
    const page = genererProjetMoteur(app(ESSAI), { nom: 'e', adresse: 'http://localhost', source: 'a.humalis' }).get('src/couches/reglages.js') as string;
    expect(page).toMatch(/await serveur\.telechargerDeLaSource\(adresseAvec\(\['organisations\/', '\/export'\], organisation\.v\), `export \$\{[^}]*organisation\.v[^}]*\}\.json`, \{ source: 'centrale' \}\);\n\s+if \(serveur\.echecs\(\) > \$\w+\) return serveur\.raison\(\);/);
  });
});

/** Les mêmes noms que le web, nettoyés de la même façon sur chaque appareil. */
const NOMS: [string, string][] = [['../../etc/passwd', 'etc-passwd'], ['a/b\\c:d*e?f"g<h>i|j.json', 'a-b-c-d-e-f-g-h-i-j.json'], ['  .cache ', 'cache'], ['', 'telechargement'], ['\u0000\u001f', 'telechargement'], ['x'.repeat(300) + '.json', 'x'.repeat(150)], ['Été 2026.csv', 'Été 2026.csv']];
const echappe = (t: string) => JSON.stringify(t).replace(/\\u0000/g, '\\u{0000}').replace(/\\u001f/g, '\\u{001f}');

describe('Apple, Android et Windows', () => {
  it.skipIf(process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)('Apple : le nom nettoyé comme sur le web (exécuté)', () => {
    const swift = tout(genererProjetApple(app(ESSAI) as never, options).fichiers, /\.swift$/);
    const corps = /static func nomDeFichierSur\(_ nom: String\) -> String \{[\s\S]*?\n {4}\}\n/.exec(swift)![0].replace('static func', 'func');
    const d = mkdtempSync(join(tmpdir(), 'humalis-nom-'));
    writeFileSync(join(d, 'main.swift'), `import Foundation\n${corps}\n${NOMS.map(([n]) => `print(nomDeFichierSur(${echappe(n)}))`).join('\n')}\n`);
    const r = spawnSync('swiftc', ['-module-cache-path', join(d, 'cache'), join(d, 'main.swift'), '-o', join(d, 'programme')], { encoding: 'utf8', timeout: 300_000 });
    expect(r.status, r.stderr).toBe(0);
    expect(spawnSync(join(d, 'programme'), { encoding: 'utf8' }).stdout.split('\n').slice(0, NOMS.length)).toEqual(NOMS.map(([, a]) => a));
  }, 400_000);
  const jvm = outilsJvm();
  it.skipIf('raison' in jvm)('Android : le nom nettoyé comme sur le web (exécuté)', () => {
    const kt = tout(genererProjetAndroid(app(ESSAI) as never, options).fichiers, /Serveur\.kt$/);
    const corps = /fun nomDeFichierSur\(nom: String\): String \{[\s\S]*?\n {4}\}\n/.exec(kt)![0];
    const d = mkdtempSync(join(tmpdir(), 'humalis-nom-kt-'));
    writeFileSync(join(d, 'Nom.kt'), `${corps}\nfun main() {\n${NOMS.map(([n]) => `    println(nomDeFichierSur(${JSON.stringify(n).replace(/\$/g, '\\$')}))`).join('\n')}\n}\n`);
    expect(executerKotlinJvm(jvm, d, ['Nom.kt'], 'NomKt').split('\n').slice(0, NOMS.length)).toEqual(NOMS.map(([, a]) => a));
  }, 400_000);

  it('Apple : en flux vers un fichier, la preuve récente, puis l’enregistrement', () => {
    const f = genererProjetApple(app(ESSAI) as never, options).fichiers;
    const swift = tout(f, /\.swift$/);
    expect(swift).toContain('try await Serveur.commun.telechargerDeLaSourceOuEchouer(');
    expect(swift).toContain('func telechargerDeLaSourceOuEchouer(_ adresse: String, source: SourceHumalis, fichier nom: String) async throws -> Bool {');
    expect(swift).toMatch(/session\.download\(for: r\)/);
    expect(swift).toContain('PreuveRecenteHumalis.commun.demandee(');
    expect(swift).toContain('static func nomDeFichierSur(_ nom: String) -> String {');
  });
  it('Apple : « Enregistrer sous » sur Mac, avec le droit d’écrire ; si la personne renonce, la suite ne s’exécute pas', () => {
    const { fichiers } = genererProjetApple(app(ESSAI) as never, options);
    const swift = tout(fichiers, /\.swift$/);
    expect(swift).toMatch(/guard try await Serveur\.commun\.telechargerDeLaSourceOuEchouer\(.*\) else \{ return \}\s+(#sourceLocation.*\s+)?Messages\.commun\.afficher\("Exporté"/);
    expect(swift).toContain('NSSavePanel()');
    expect(swift).not.toContain('activateFileViewerSelecting');
    const droits = tout(fichiers, /\.entitlements$/);
    expect(droits).toContain('com.apple.security.files.user-selected.read-write');
    // Une application qui n'enregistre rien ne demande pas ce droit.
    expect(tout(genererProjetApple(app(PAGE(['afficher "x"'])) as never, options).fichiers, /\.entitlements$/)).not.toContain('user-selected');
  });
  it('Apple : une liste en CSV et un bon passent par le même « Enregistrer sous »', () => {
    const swift = tout(genererProjetApple(app(programme('page "p" :', '>titre "P"', '>variable notes = [1, 2]', '>bouton "X"', '>quand l\'utilisateur clique sur "X" :', '>>telecharger notes en csv', '>>afficher "Fait"')) as never, options).fichiers, /\.swift$/);
    expect(swift).toMatch(/guard await telechargerCsv\(notes, fichier: "notes\.csv"\) else \{ return \}/);
  });
  it.skipIf(process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)('Apple : le fichier choisi reçoit tout le contenu, même plus court que l’ancien (exécuté)', () => {
    const swift = tout(genererProjetApple(app(ESSAI) as never, options).fichiers, /\.swift$/);
    const corps = /func copierFichierSur\([\s\S]*?\n\}\n/.exec(swift)![0];
    const d = mkdtempSync(join(tmpdir(), 'humalis-copie-'));
    writeFileSync(join(d, 'main.swift'), `import Foundation\n${corps}
let d = URL(fileURLWithPath: CommandLine.arguments[1]), a = d.appendingPathComponent("a"), b = d.appendingPathComponent("b")
try Data(repeating: 7, count: 3_000_000).write(to: a)
try copierFichierSur(a, vers: b)
print(try Data(contentsOf: b) == Data(contentsOf: a))
try Data("court".utf8).write(to: a)
try copierFichierSur(a, vers: b)
print(String(decoding: try Data(contentsOf: b), as: UTF8.self))
`);
    const r = spawnSync('swiftc', ['-module-cache-path', join(d, 'cache'), join(d, 'main.swift'), '-o', join(d, 'programme')], { encoding: 'utf8', timeout: 300_000 });
    expect(r.status, r.stderr).toBe(0);
    expect(spawnSync(join(d, 'programme'), [d], { encoding: 'utf8' }).stdout.trim().split('\n')).toEqual(['true', 'court']);
  }, 400_000);
  it('Windows : si la personne renonce, la suite ne s’exécute pas', () => {
    const cs = tout(genererProjetWindows(app(ESSAI) as never, options).fichiers, /\.cs$/);
    expect(cs).toMatch(/if \(!await Serveur\.TelechargerDeLaSource\(.*Messages\.CheminPourEnregistrer\)\) return;/);
    expect(cs).toContain('is not { } chemin) return false;');
  });
  it('Android : recopié par morceaux, la preuve récente, puis le partage', () => {
    const kt = tout(genererProjetAndroid(app(ESSAI) as never, options).fichiers, /\.kt$/);
    expect(kt).toContain('Serveur.telechargerDeLaSourceOuEchouer(');
    expect(kt).toContain('suspend fun telechargerDeLaSourceOuEchouer(adresse: String, source: SourceHumalis, nom: String) {');
    expect(kt).toContain('entree.copyTo(it)');
    expect(kt).toContain('fun nomDeFichierSur(nom: String): String');
  });
  it('Windows : la réponse lue en flux vers le fichier choisi, effacé si la coupure arrive en route', () => {
    const cs = tout(genererProjetWindows(app(ESSAI) as never, options).fichiers, /\.cs$/);
    expect(cs).toContain('await Serveur.TelechargerDeLaSource(');
    expect(cs).toContain('HttpCompletionOption.ResponseHeadersRead');
    expect(cs).toContain('CopyToAsync');
    expect(cs).toContain('System.IO.File.Delete(');
    expect(cs).toContain('public static string NomDeFichierSur(string nom)');
  });
});
