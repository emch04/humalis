import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { genererProgramme } from '../src/cibles/programme/projet.js';
import { lecturesPermises, lireLesDonnees } from '../src/cibles/moteur/lecture-construction.js';
import { outilsJvm } from './aide-kotlin-jvm.js';
import { erreurs, programme } from './analyse/aide.js';

/**
 * L'API d'une source garde ses noms de champs : « creeLe », « product_id » ou « URL » se lisent et s'envoient exactement
 * comme ils sont écrits. Ils devenaient « creele », « productId » et « url » : la valeur lue était vide, sans un mot.
 */
const PROGRAMME = programme(
  'source "suivi" :',
  '>adresse "https://api.exemple.org"',
  '>donnee auteur :',
  '>>nomComplet : texte',
  '>>class : texte',
  '>donnee avis :',
  '>>id : texte',
  '>>creeLe : texte',
  '>>product_id : nombre',
  '>>URL : texte',
  '>>simple : texte',
  '>>auteurPrincipal : auteur',
  '>>lesAuteurs : liste de auteur',
  '>route "avis" :',
  '>>lire une liste de avis dans "lesAvis"',
  '>>lire un avis dans "unAvis"',
  '>>creer avis',
  '>>modifier avis',
  '',
  'page "accueil" :',
  '>variable recus = []',
  '>variable client = fiche avec firstName "Awa" et last_name "B" et age 3',
  '>quand la page se charge :',
  '>>envoyer requete vers "avis" de la source "suivi" filtrant par triePar = "creeLe" dans recus',
  '>pour chaque ligne dans recus :',
  '>>texte ligne.creeLe',
  '>>texte "{ligne.product_id}"',
  '>>texte ligne.URL',
  '>>texte ligne.simple',
  '>>texte ligne.auteurPrincipal.nomComplet',
  '>>texte ligne.auteurPrincipal.class',
  '>>pour chaque celui dans ligne.lesAuteurs :',
  '>>>texte celui.nomComplet',
  '>>bouton "Dater"',
  '>>quand l\'utilisateur clique sur "Dater" :',
  '>>>modifier ligne dans "avis" de la source "suivi" avec creeLe = "demain" et product_id = 4',
  '>>>envoyer requete vers "avis" de la source "suivi" avec creeLe = "hier" et auteurPrincipal = ligne.auteurPrincipal et client = client',
);
const application = () => {
  const c = compiler(PROGRAMME);
  expect(c.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return c.application!;
};
const options = { nom: 'Essai', source: 'a.humalis', adresse: 'https://s.exemple.org' };
const fichier = (fichiers: Map<string, unknown>, nom: string) => [...fichiers].find(([c]) => c.endsWith(`/${nom}`))![1] as string;

/** Ce que l'API répond : rien d'autre que ses propres noms, avec un champ que le programme ne déclare pas. */
const AVIS = { id: 'a1', creeLe: '2026-12-17', product_id: 12, URL: 'https://x.org', simple: 's', autreChose: 1, auteurPrincipal: { nomComplet: 'Awa B', class: 'or' }, lesAuteurs: [{ nomComplet: 'Léo', class: 'a' }] };
const interne = (classe: string) => ({ id: 'a1', creele: '2026-12-17', productId: 12, url: 'https://x.org', simple: 's', autreChose: 1, auteurprincipal: { nomcomplet: 'Awa B', [classe]: 'or' }, lesauteurs: [{ nomcomplet: 'Léo', [classe]: 'a' }] });

afterEach(() => { vi.unstubAllGlobals(); });

describe('les noms de champs d’une source, sur le web', () => {
  async function site() {
    const fichiers = genererProjetMoteur(application(), options);
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-noms-web-'));
    writeFileSync(join(dossier, 'serveur.js'), (fichiers.get('src/humalis/serveur.js') as string).replaceAll('import.meta.env', '({})'));
    writeFileSync(join(dossier, 'package.json'), '{ "type": "module" }');
    writeFileSync(join(dossier, 'moteur.js'), 'export const nettoyer = () => {};\nexport const signal = (v) => ({ v });\n');
    writeFileSync(join(dossier, 'outils.js'), 'export const afficherMessage = () => {};\n');
    vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
    vi.stubGlobal('document', { cookie: '' });
    const appels: { url: string; corps: unknown }[] = [];
    let reponse: unknown = { lesAvis: [AVIS], unAvis: AVIS };
    vi.stubGlobal('fetch', async (url: string, o: RequestInit = {}) => {
      appels.push({ url: String(url), corps: o.body === undefined ? undefined : JSON.parse(String(o.body)) });
      return new Response(JSON.stringify(reponse), { status: 200 });
    });
    const { serveur } = (await import(/* @vite-ignore */ pathToFileURL(join(dossier, 'serveur.js')).href)) as { serveur: any };
    const page = [...fichiers].filter(([c]) => c.endsWith('.js') && !c.includes('/humalis/')).map(([, v]) => v).join('\n');
    return { serveur, appels, page, repondre: (r: unknown) => { reponse = r; } };
  }

  it('ce que la page lit porte le nom que la page cherche', async () => {
    const { serveur, page, appels } = await site();
    expect(await serveur.lire('avis', [], { source: 'suivi', dans: 'lesAvis', filtres: { triePar: 'creeLe' } })).toEqual([interne('class_')]);
    expect(await serveur.lireUn('avis', 'a1', null, { source: 'suivi', dans: 'unAvis' })).toEqual(interne('class_'));
    for (const nom of ['.creele', '.productId', '.url', '.auteurprincipal.nomcomplet', '.auteurprincipal.class_']) expect(page).toContain(nom);
    expect(appels[0]!.url).toBe('https://api.exemple.org/avis?triePar=creeLe');
  });

  it('ce que la page envoie repart avec les noms de l’API, même au fond d’une fiche', async () => {
    const { serveur, page, appels } = await site();
    const [ligne] = await serveur.lire('avis', [], { source: 'suivi', dans: 'lesAvis' });
    await serveur.envoyer('avis', { creeLe: 'hier', auteurPrincipal: ligne.auteurprincipal, client: { firstname: 'Awa', lastName: 'B', age: 3 } }, undefined, { source: 'suivi' });
    expect(appels.at(-1)!.corps).toEqual({ creeLe: 'hier', auteurPrincipal: AVIS.auteurPrincipal, client: { firstName: 'Awa', last_name: 'B', age: 3 } });
    expect(page).toMatch(/serveur\.modifier\([^\n]*creeLe['"]?: 'demain'[^\n]*product_id['"]?: 4/);
  });

  it('une réponse hostile ne touche pas aux objets de la page', async () => {
    const { serveur, repondre } = await site();
    repondre(JSON.parse('{ "lesAvis": [{ "creeLe": "x", "creele": "y", "__proto__": { "admin": true }, "constructor": 1 }] }'));
    const [ligne] = await serveur.lire('avis', [], { source: 'suivi', dans: 'lesAvis' });
    expect(ligne.creele).toBe('x');
    expect(ligne.admin).toBeUndefined();
    expect(({} as { admin?: boolean }).admin).toBeUndefined();
  });

  it('la lecture à la construction du site donne les mêmes noms', async () => {
    const libre = compiler(PROGRAMME.replace(' filtrant par triePar = "creeLe"', '')).application!;
    const { lectures, refus } = lecturesPermises(libre, { sources: ['avis'] });
    expect(refus).toEqual([]);
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ lesAvis: [AVIS] })));
    expect([...(await lireLesDonnees(lectures)).donnees.values()]).toEqual([[interne('class_')]]);
  });
});

/** Les mêmes noms, par le code produit des applications natives. */
const RECU = JSON.stringify([AVIS]);
const ENVOYE = JSON.stringify({ auteurPrincipal: interne('class').auteurprincipal, client: { firstname: 'Awa', lastName: 'B', age: 3 } });
const ENVOYE_ATTENDU = { auteurPrincipal: AVIS.auteurPrincipal, client: { firstName: 'Awa', last_name: 'B', age: 3 } };
const texte = (t: string) => JSON.stringify(t).replace(/\$/g, '\\$');
const verifier = (sortie: string, stderr: string) => {
  const lignes = sortie.trim().split('\n').map((l) => l.trim());
  expect(lignes.length, stderr).toBe(2);
  expect(JSON.parse(lignes[0]!)).toEqual([interne('class')]);
  expect(JSON.parse(lignes[1]!)).toEqual(ENVOYE_ATTENDU);
};

describe('les noms de champs d’une source, dans les applications', () => {
  it('Apple, Android et Windows : la modification et l’envoi gardent les noms écrits', () => {
    const tout = (f: Map<string, unknown>) => [...f.values()].filter((v): v is string => typeof v === 'string').join('\n');
    for (const code of [tout(genererProjetApple(application(), options).fichiers), tout(genererProjetAndroid(application(), options as never).fichiers), tout(genererProjetWindows(application(), options as never).fichiers)]) {
      expect(code).toMatch(/"creeLe"[^\n]{1,40}"demain"[^\n]*"product_id"/);
      expect(code).toMatch(/"creeLe"[^\n]{1,40}"hier"/);
      expect(code).toContain('"lesAvis"');
    }
  });

  const swift = spawnSync('swiftc', ['--version']).status === 0;
  it.skipIf(!swift)('Swift', () => {
    const { fichiers } = genererProjetApple(application(), options);
    const valeurs = fichier(fichiers, 'Valeurs.swift');
    const serveur = fichier(fichiers, 'Serveur.swift');
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-noms-swift-'));
    try {
      const debutDec = valeurs.indexOf('// ─── Décimaux exacts et octets');
      const finDec = valeurs.indexOf('// ───', debutDec + 10);
      const depart = serveur.indexOf('/** Les noms de champs d\'une API');
      writeFileSync(join(dossier, 'main.swift'), `import Foundation
func formaterNombre(_ v: Double) -> String { String(v) }
func formaterNombre(_ v: Int) -> String { String(v) }
enum ErreurHumalis: Error { case refus(String) }
${valeurs.slice(valeurs.indexOf('protocol AffichableHumalis'), valeurs.indexOf('// ─── Listes et nombres'))}
${valeurs.slice(debutDec, finDec === -1 ? undefined : finDec)}
${/func texteNombreJsHumalis[\s\S]*?\n\}\n/.exec(valeurs)![0]}
${serveur.slice(depart, serveur.indexOf('\n}\n', depart) + 3)}
let noms = NomsDeSource([${/noms: NomsDeSource\(\[(.*?)\]\)/.exec(fichier(fichiers, 'Sources.swift'))![1]}])
func lire(_ t: String) -> ValeurHumalis { try! JSONDecoder().decode(ValeurHumalis.self, from: Data(t.utf8)) }
func ecrire(_ v: ValeurHumalis) { print(String(data: try! JSONEncoder().encode(v), encoding: .utf8)!) }
ecrire(noms.recus(lire(${texte(RECU)})))
guard case .fiche(let envoi) = lire(${texte(ENVOYE)}) else { fatalError() }
ecrire(.fiche(noms.envoyes(envoi)))
`);
      const c = spawnSync('swiftc', ['-module-cache-path', join(dossier, 'cache'), 'main.swift', '-o', 'essai'], { cwd: dossier, encoding: 'utf8' });
      expect(c.status, c.stderr).toBe(0);
      const r = spawnSync(join(dossier, 'essai'), { encoding: 'utf8' });
      verifier(r.stdout, r.stderr);
    } finally { rmSync(dossier, { recursive: true, force: true }); }
  }, 240_000);

  const jvm = outilsJvm();
  it.skipIf('raison' in jvm)('Kotlin', () => {
    if ('raison' in jvm) return;
    const { fichiers } = genererProjetAndroid(application(), options as never);
    const valeurs = fichier(fichiers, 'Valeurs.kt');
    const serveur = fichier(fichiers, 'Serveur.kt');
    const paquet = valeurs.match(/^package (.+)$/m)![1]!;
    const depart = serveur.indexOf('/** Les noms de champs d\'une API');
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-noms-kotlin-'));
    try {
      writeFileSync(join(dossier, 'Valeurs.kt'), valeurs);
      writeFileSync(join(dossier, 'Formats.kt'), fichier(fichiers, 'Formats.kt'));
      writeFileSync(join(dossier, 'Essai.kt'), `package ${paquet}
${serveur.slice(depart, serveur.indexOf('\n}\n', depart) + 3)}
@Suppress("UNCHECKED_CAST")
fun main() {
    System.setOut(java.io.PrintStream(System.out, true, "UTF-8"))
    val noms = NomsDeSource(${/noms = NomsDeSource\((listOf\(.*?\))\)[,)]/.exec(fichier(fichiers, 'Sources.kt'))![1]})
    println(versJson(noms.recus(lireJson(${texte(RECU)}))))
    println(versJson(noms.envoyes(lireJson(${texte(ENVOYE)}) as Map<String, Any?>)))
}
`);
      const commun = { cwd: dossier, encoding: 'utf8' as const };
      const c = spawnSync(jvm.commande, [...jvm.options, '-cp', jvm.dependances.join(delimiter), '-d', 'essai.jar', 'Valeurs.kt', 'Formats.kt', 'Essai.kt'], { ...commun, timeout: 180_000 });
      expect(c.status, c.stderr).toBe(0);
      const r = spawnSync(jvm.java, ['-cp', ['essai.jar', ...jvm.dependances].join(delimiter), `${paquet}.EssaiKt`], commun);
      verifier(r.stdout, r.stderr);
    } finally { rmSync(dossier, { recursive: true, force: true }); }
  }, 240_000);

  const DOTNET = process.env.HUMALIS_DOTNET ?? 'dotnet';
  const dotnet = spawnSync(DOTNET, ['--list-sdks'], { encoding: 'utf8' }).stdout?.split('\n').some((l) => /^10\./.test(l)) ?? false;
  it.skipIf(!dotnet)('C#', () => {
    const { fichiers } = genererProjetWindows(application(), options as never);
    const serveur = fichier(fichiers, 'Serveur.cs');
    const depart = serveur.indexOf('/// <summary>Les noms de champs d\'une API');
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-noms-cs-'));
    try {
      writeFileSync(join(dossier, 'Essai.csproj'), '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net10.0</TargetFramework><OutputType>Exe</OutputType><Nullable>enable</Nullable><InvariantGlobalization>true</InvariantGlobalization></PropertyGroup></Project>');
      for (const nom of ['Valeurs.cs', 'Fonctions.cs']) writeFileSync(join(dossier, nom), fichier(fichiers, nom));
      writeFileSync(join(dossier, 'Langues.cs'), 'namespace Humalis;\npublic static class Langues { public static System.Globalization.CultureInfo Culture => V.Fr; public static string Actuelle => "fr"; }\n');
      writeFileSync(join(dossier, 'Noms.cs'), `using System;\nusing System.Collections.Generic;\nusing System.Linq;\nnamespace Humalis;\n${serveur.slice(depart, serveur.indexOf('\n}\n', depart) + 3)}`);
      writeFileSync(join(dossier, 'Program.cs'), `using System;
using Humalis;
Console.OutputEncoding = new System.Text.UTF8Encoding(false);
var noms = ${/Noms: (new NomsDeSource\(\(.*?\)\))/.exec(fichier(fichiers, 'Sources.cs'))![1]};
Console.WriteLine(V.EnJson(noms.Recus(V.LireJson(${JSON.stringify(RECU)}))));
Console.WriteLine(V.EnJson(noms.Envoyes((Fiche)V.LireJson(${JSON.stringify(ENVOYE)})!)));
// Une liste traduite reste une liste : « filtrer … avec » et « contient » la parcourent.
var lues = noms.Recus(V.LireJson("[{\\"creeLe\\":\\"a\\"},{\\"creeLe\\":\\"b\\"}]"));
if (lues is not Liste) throw new Exception("la liste traduite n'est plus une liste : " + lues?.GetType());
if (V.Filtrer(lues, new FonctionHumalis(1, _ => true)) is not Liste { Count: 2 }) throw new Exception("filtrer");
`);
      const r = spawnSync(DOTNET, ['run', '-v', 'q', '-p:UseSharedCompilation=false'], { cwd: dossier, encoding: 'utf8', timeout: 180_000, env: { ...process.env, DOTNET_CLI_TELEMETRY_OPTOUT: '1', DOTNET_NOLOGO: '1' } });
      expect(r.status, r.stdout + r.stderr).toBe(0);
      verifier(r.stdout, r.stderr);
    } finally { rmSync(dossier, { recursive: true, force: true }); }
  }, 240_000);
});

describe('« avec champ "Prénom usuel" », sans nom écrit', () => {
  it('la modification envoie le même nom que l’envoi, sur toutes les cibles', () => {
    const c = compiler(programme('source "api" :', '>adresse "https://api.exemple.org"', '>donnee note :', '>>id : texte', '>route "notes" :', '>>lire une liste de note', '>>creer note', '>>modifier note', 'page "accueil" :', '>variable recues = []', '>titre "A"', '>champ "Prénom usuel"', '>pour chaque n dans recues :', '>>bouton "Changer"', '>>quand l\'utilisateur clique sur "Changer" :', '>>>modifier n dans "notes" de la source "api" avec champ "Prénom usuel" et creeLe = "x"', '>>>envoyer requete vers "notes" de la source "api" avec champ "Prénom usuel" et creeLe = "x"'));
    const lignes = (f: Map<string, unknown>) => [...f].filter(([n, v]) => /ccueil\.(js|swift|kt|cs)$/.test(n) && typeof v === 'string').flatMap(([, v]) => (v as string).split('\n')).filter((l) => l.includes('creeLe'));
    const a = () => c.application! as never;
    for (const [cible, f] of [['web', genererProjetMoteur(a(), options)], ['Apple', genererProjetApple(a(), options).fichiers], ['Android', genererProjetAndroid(a(), options as never).fichiers], ['Windows', genererProjetWindows(a(), options as never).fichiers]] as const) {
      const trouvees = lignes(f);
      expect(trouvees, cible).toHaveLength(2);
      for (const l of trouvees) expect([l.includes('prenomUsuel'), l.includes('Prénom usuel')], `${cible} : ${l}`).toEqual([true, false]);
    }
  });
});

describe('un programme en ligne de commande', () => {
  it('lit les champs d’une API avec leurs majuscules', async () => {
    const { createServer } = await import('node:http');
    const { spawn } = await import('node:child_process');
    const api = createServer((_, r) => r.end(JSON.stringify(AVIS)));
    await new Promise<void>((pret) => api.listen(0, '127.0.0.1', pret));
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-noms-programme-'));
    try {
      const { port } = api.address() as { port: number };
      const c = compiler(programme('programme :', '>variable recu = rien', `>envoyer requete vers "http://127.0.0.1:${port}/avis" dans recu`, '>afficher recu.creeLe', '>afficher recu.auteurPrincipal.nomComplet'));
      expect(c.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
      writeFileSync(join(dossier, 'programme.mjs'), genererProgramme(c.application!, { nom: 'p', source: 'p.humalis' }).get('programme.mjs')!);
      const sortie = await new Promise<string>((fini) => { let t = ''; const p = spawn(process.execPath, [join(dossier, 'programme.mjs')]); p.stdout.on('data', (d) => { t += d; }); p.stderr.on('data', (d) => { t += d; }); p.on('close', () => fini(t)); });
      expect(sortie.trim().split('\n')).toEqual(['2026-12-17', 'Awa B']);
    } finally { api.close(); rmSync(dossier, { recursive: true, force: true }); }
  }, 30_000);
});

describe('deux noms que les majuscules seules distinguent', () => {
  const source = (...champs: string[]) => programme('source "s" :', '>adresse "https://api.exemple.org"', '>donnee d :', ...champs.map((c) => `>>${c} : texte`), '>route "d" :', '>>lire une liste de d', 'page "a" :', '>titre "A"');
  it('sont refusés dans la même donnée : l’un cacherait l’autre', () => {
    expect(erreurs(source('creeLe', 'creele')).join('\n')).toMatch(/« creeLe » et « creele ».*même nom/);
    expect(erreurs(source('creeLe', 'cree_le'))).toEqual([]);
  });
});
