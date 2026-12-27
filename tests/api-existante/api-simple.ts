import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { vi } from 'vitest';
import type { Application } from '../../src/ri/types.js';
import { genererProjetMoteur } from '../../src/cibles/moteur/projet.js';
import { genererProjetWindows } from '../../src/cibles/windows/projet.js';

export type Reponse = { statut?: number; type?: string; corps: string };
export type Recu = { methode: string; url: string; type: string | null; corps: unknown };

const options = { nom: 'Essai', source: 'a.humalis', adresse: 'https://s.exemple.org' };
const fichier = (fichiers: Map<string, unknown>, nom: string) => [...fichiers].find(([c]) => c.endsWith(`/${nom}`))![1] as string;

/** Le transport du site produit, devant une fausse API : ce que chaque adresse répond, et ce qu'elle a reçu. */
export async function siteSimple(application: Application, reponses: Record<string, Reponse>) {
  const fichiers = genererProjetMoteur(application, options);
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-source-web-'));
  writeFileSync(join(dossier, 'serveur.js'), (fichiers.get('src/humalis/serveur.js') as string).replaceAll('import.meta.env', '({})'));
  writeFileSync(join(dossier, 'package.json'), '{ "type": "module" }');
  writeFileSync(join(dossier, 'moteur.js'), 'export const nettoyer = () => {};\nexport const signal = (v) => ({ v });\n');
  writeFileSync(join(dossier, 'outils.js'), 'export const afficherMessage = (...a) => globalThis.__messages.push(a[0]);\n');
  const messages: string[] = [];
  const recus: Recu[] = [];
  vi.stubGlobal('__messages', messages);
  vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
  vi.stubGlobal('document', { cookie: '' });
  vi.stubGlobal('fetch', async (url: string, o: RequestInit = {}) => {
    const adresse = new URL(url);
    recus.push({ methode: o.method ?? 'GET', url: adresse.pathname + adresse.search, type: new Headers(o.headers).get('content-type'), corps: typeof o.body === 'string' ? JSON.parse(o.body) : undefined });
    const r = reponses[adresse.pathname] ?? { statut: 404, corps: '' };
    return new Response([204, 205].includes(r.statut ?? 200) ? null : r.corps, { status: r.statut ?? 200, headers: { 'content-type': r.type ?? 'application/json' } });
  });
  const modules = (await import(/* @vite-ignore */ pathToFileURL(join(dossier, 'serveur.js')).href)) as Record<string, any>;
  return { serveur: modules.serveur, modules, messages, recus, page: [...fichiers].filter(([c]) => c.endsWith('.js') && !c.includes('/humalis/')).map(([, v]) => v).join('\n') };
}

/** La même fausse API, dans un autre processus : un programme C# peut l'appeler pendant que l'essai l'attend. */
export async function apiSimple(reponses: Record<string, Reponse>): Promise<{ base: string; enfant: ChildProcess; recus: () => Promise<Recu[]> }> {
  const enfant = spawn(process.execPath, ['-e', `
    const reponses = ${JSON.stringify(reponses)}, recus = [];
    require('node:http').createServer((req, res) => {
      let corps = ''; req.on('data', (d) => corps += d).on('end', () => {
        res.setHeader('connection', 'close');
        if (req.url === '/__recus') return res.end(JSON.stringify(recus));
        recus.push({ methode: req.method, url: req.url, type: req.headers['content-type'] ?? null, corps: corps === '' ? undefined : JSON.parse(corps) });
        const r = reponses[req.url.split('?')[0]] ?? { statut: 404, corps: '' };
        res.writeHead(r.statut ?? 200, { 'content-type': r.type ?? 'application/json' }); res.end(r.corps);
      });
    }).listen(0, '127.0.0.1', function () { console.log('port ' + this.address().port); });`], { stdio: ['ignore', 'pipe', 'inherit'] });
  const port = await new Promise<string>((pret) => enfant.stdout!.on('data', (d) => { const m = /port (\d+)/.exec(String(d)); if (m) pret(m[1]!); }));
  const base = `http://127.0.0.1:${port}`;
  return { base, enfant, recus: () => fetch(`${base}/__recus`, { headers: { connection: 'close' } }).then((r) => r.json()) as Promise<Recu[]> };
}

export const DOTNET = process.env.HUMALIS_DOTNET ?? 'dotnet';
export const avecDotnet = spawnSync(DOTNET, ['--list-sdks'], { encoding: 'utf8' }).stdout?.split('\n').some((l) => /^10\./.test(l)) ?? false;

/** Le Serveur.cs produit, sans WPF : `programme` est le corps de Program.cs. Rend ses lignes écrites. */
export function jouerCs(application: Application, programme: string): string[] {
  const dossier = preparerCs(application, programme);
  try {
    const r = spawnSync(DOTNET, ARGUMENTS_CS, { cwd: dossier, encoding: 'utf8', timeout: 180_000, env: ENV_CS });
    if (r.status !== 0) throw new Error(r.stdout + r.stderr);
    return r.stdout.trimEnd().split('\n').map((l) => l.trimEnd());
  } finally { rmSync(dossier, { recursive: true, force: true }); }
}

/** Le même programme, lancé sans retenir l'essai : une API de l'essai lui-même peut lui répondre. Rend les lignes qui commencent par « § ». */
/** « commandes » : une ligne « §§couper » fait l'action de ce nom, puis rend la main au programme (une ligne sur son entrée). */
export async function lancerCs(application: Application, programme: string, ajouts: Record<string, string> = {}, commandes: Record<string, () => unknown> = {}): Promise<string[]> {
  // Un seul fil, comme celui de l'écran dans l'application : deux réponses n'y écrivent jamais dans la même liste en même temps.
  const dossier = preparerCs(application, `await new FilUnique();\n${programme}`, ajouts);
  try {
    return await new Promise((ok, rate) => {
      const p = spawn(DOTNET, ARGUMENTS_CS, { cwd: dossier, env: ENV_CS });
      let sortie = '', lues = 0;
      for (const flux of [p.stdout, p.stderr]) flux.on('data', (d) => {
        sortie += d;
        const lignes = sortie.split('\n');
        for (; lues < lignes.length - 1; lues++) {
          const nom = /^§§(\w+)/.exec(lignes[lues]!)?.[1];
          if (nom) void Promise.resolve().then(() => commandes[nom]!()).then(() => p.stdin.write('\n'), (e) => { p.kill(); rate(e as Error); });
        }
      });
      p.on('error', rate);
      p.on('close', (statut) => (statut === 0 ? ok(sortie.split('\n').filter((l) => l.startsWith('§') && !l.startsWith('§§')).map((l) => l.slice(1).trimEnd())) : rate(new Error(sortie))));
    });
  } finally { rmSync(dossier, { recursive: true, force: true }); }
}

const ARGUMENTS_CS = ['run', '-v', 'q', '-p:UseSharedCompilation=false'];
const ENV_CS = { ...process.env, DOTNET_CLI_TELEMETRY_OPTOUT: '1', DOTNET_NOLOGO: '1' };

function preparerCs(application: Application, programme: string, ajouts: Record<string, string> = {}): string {
  const { fichiers } = genererProjetWindows(application, options as never);
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-source-cs-'));
  for (const [nom, texte] of Object.entries(ajouts)) writeFileSync(join(dossier, nom), texte);
  writeFileSync(join(dossier, 'Essai.csproj'), '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net10.0</TargetFramework><OutputType>Exe</OutputType><Nullable>enable</Nullable><InvariantGlobalization>false</InvariantGlobalization></PropertyGroup></Project>');
  for (const nom of ['Valeurs.cs', 'Fonctions.cs', 'Serveur.cs', 'Sources.cs']) writeFileSync(join(dossier, nom), fichier(fichiers, nom));
  writeFileSync(join(dossier, 'Bouchons.cs'), `using System;
using System.Collections.Generic;
using System.Threading.Tasks;
namespace Humalis;
public static class Langues { public static System.Globalization.CultureInfo Culture => V.Fr; public static string Actuelle => "fr"; }
public static class Configuration { public static string Serveur = "http://127.0.0.1:9"; public static string? ErreurDeLApi; public static string Identifiant = "essai-" + Environment.ProcessId; }
public static class Coffre { static readonly Dictionary<string, string> d = new(); public static string? Lire(string c) => d.GetValueOrDefault(c); public static void Ecrire(string c, string v) => d[c] = v; public static void Effacer(string c) => d.Remove(c); }
public static class Messages { public static readonly List<string> Dits = new(); static readonly HashSet<string> restent = new(); public static bool EstMontre(string t, string g) => restent.Contains(t); public static void Retirer(string t, string g) => restent.Remove(t); public static void Afficher(string t, string g = "info", bool persistant = false) { Dits.Add(t); if (persistant) restent.Add(t); Console.WriteLine("message : " + t); } }
public static class UI { public static void PasserDevant() { } public static Task OuvrirExterne(string u) => Task.CompletedTask; public static void Lancer(Func<Task> f) => _ = f(); }
/// <summary>« await new FilUnique() » : la suite du programme, et tout ce qu'elle attend, revient toujours sur ce fil.</summary>
public sealed class FilUnique : System.Threading.SynchronizationContext, System.Runtime.CompilerServices.INotifyCompletion
{
    readonly System.Collections.Concurrent.BlockingCollection<(System.Threading.SendOrPostCallback fait, object? etat)> file = new();
    public FilUnique() => new System.Threading.Thread(() => { SetSynchronizationContext(this); foreach (var (fait, etat) in file.GetConsumingEnumerable()) fait(etat); }) { IsBackground = true }.Start();
    public override void Post(System.Threading.SendOrPostCallback fait, object? etat) => file.Add((fait, etat));
    public FilUnique GetAwaiter() => this;
    public bool IsCompleted => false;
    public void OnCompleted(Action suite) => Post(_ => suite(), null);
    public void GetResult() { }
}
public static class Routeur { public static object? Page = "accueil"; }
public static class Memoire { static readonly Dictionary<string, object?> v = new(); public static object? Lire(string c) => v.GetValueOrDefault(c); public static void Ecrire(string c, object? x) => v[c] = x; public static string Dossier = System.IO.Path.Combine(Environment.CurrentDirectory, "donnees"); }
public interface ISuspendre { void Suspendre(); void Reprendre(); }
public static class Limites { public static string? Faute(string a, string v, string? i, Fiche e) => null; }
public sealed class Signal { public object? Valeur; public Signal(object? v = null) { Valeur = v; } public object? Lire() => Valeur; public void Ecrire(object? v) { Valeur = v; } }
public sealed class EtatRequete { public string Statut = "", Message = ""; public void Changer(string s, string m = "") { Statut = s; Message = m; } }
`);
  writeFileSync(join(dossier, 'Program.cs'), `using System;\nusing Humalis;\nConsole.OutputEncoding = new System.Text.UTF8Encoding(false);\n${programme}\n`);
  return dossier;
}
