/**
 * Revue 4.1.0 — banc commun des essais de l'IA et des agents sous Windows : le vrai C# produit (sans WPF, comme
 * `tests/z4-windows.test.ts`) se compile avec .NET 10 et se lance sur cette machine, contre un faux serveur local.
 */
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

export const DOTNET = process.env.HUMALIS_DOTNET ?? 'dotnet';
export const DOTNET_PRET = (spawnSync(DOTNET, ['--list-sdks'], { encoding: 'utf8' }).stdout ?? '').split('\n').some((l) => /^10\./.test(l));

export function dossierEssai(nom: string): string {
  return mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), `humalis-r410-${nom}-`));
}

/** Ce que l'application fournit autour de l'IA (réglages, session, messages), réduit à ce que ces fichiers appellent. */
export function bouchonsCs(base: string, donnees: string): string {
  return `using System;
using System.Collections.Generic;
using System.Threading.Tasks;

namespace Humalis;

public static class Configuration
{
    public static string Nom = "Essai";
    public static string Serveur = ${JSON.stringify(base)};
    public static string Identifiant = "essai.r410";
}

public static class Langues
{
    public static string Actuelle => "fr";
    public static System.Globalization.CultureInfo Culture => V.Fr;
}

public static class Memoire
{
    public static string Dossier = ${JSON.stringify(donnees)};
}

public static class Messages
{
    public static readonly List<(string texte, string genre)> Recus = new();
    public static void Afficher(string texte, string genre = "info") => Recus.Add((texte, genre));
}

public static class Session
{
    public static string? Jeton = "jeton-test";
    public static string? IdCompte = "compte-alice";
    public static Task<bool> Renouveler() => Task.FromResult(false);
    public static Task<string?> JetonNeuf(string? parti) => Task.FromResult<string?>(null);
}

public static class Serveur
{
    public const string PasDeReponse = "Le serveur n'a pas répondu. Réessayez dans un instant.";
    public static string Base => Configuration.Serveur.TrimEnd('/');
    public static Task<(bool ok, object? valeur)> Lire(string adresse, Fiche? envoi = null, string? id = null, object? source = null, IEnumerable<(string, object?)>? filtres = null, string? dans = null, object? suivi = null, bool horsLigne = false)
        => Task.FromResult<(bool, object?)>((true, new Liste()));
}

public sealed class Effet : IDisposable
{
    public Effet(Action action) { action(); }
    public void Dispose() { }
}
`;
}

/** Écrit les sources, construit le projet (sans WPF) et rend le chemin de la DLL. */
export function construireCs(dossier: string, sources: Record<string, string>): string {
  mkdirSync(dossier, { recursive: true });
  for (const [nom, texte] of Object.entries(sources)) {
    mkdirSync(dirname(join(dossier, nom)), { recursive: true });
    writeFileSync(join(dossier, nom), texte);
  }
  writeFileSync(join(dossier, 'Essai.csproj'), `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>net10.0</TargetFramework>
    <Nullable>enable</Nullable>
    <ImplicitUsings>disable</ImplicitUsings>
    <LangVersion>latest</LangVersion>
    <UseAppHost>false</UseAppHost>
    <EnableDefaultCompileItems>false</EnableDefaultCompileItems>
    <DefineConstants>$(DefineConstants);HUMALIS_SANS_WPF</DefineConstants>
  </PropertyGroup>
  <ItemGroup>${Object.keys(sources).filter((s) => s.endsWith('.cs')).map((s) => `<Compile Include="${s}" />`).join('')}</ItemGroup>
</Project>
`);
  const sortie = join(dossier, 'sortie');
  const build = spawnSync(DOTNET, ['build', join(dossier, 'Essai.csproj'), '-c', 'Release', '-o', sortie, '-p:UseSharedCompilation=false', '-nologo', '-v', 'q'], {
    encoding: 'utf8',
    timeout: 240_000,
    env: { ...process.env, DOTNET_NOLOGO: '1', DOTNET_CLI_TELEMETRY_OPTOUT: '1' },
  });
  if (build.status !== 0) throw new Error(`dotnet build a échoué :\n${build.stdout}\n${build.stderr}`);
  return join(sortie, 'Essai.dll');
}

/** Lance le programme d'essai ; il écrit « cle=valeur » par ligne. Le faux serveur tourne dans ce processus : rien ne bloque. */
export function lancerCs(dll: string, args: string[], cwd: string, delaiMs = 120_000): Promise<Record<string, string>> {
  return new Promise((ok, ko) => {
    const env: NodeJS.ProcessEnv = { ...process.env, DOTNET_NOLOGO: '1', DOTNET_CLI_TELEMETRY_OPTOUT: '1', NO_PROXY: '127.0.0.1,localhost' };
    for (const nom of ['HTTP_PROXY', 'HTTPS_PROXY', 'http_proxy', 'https_proxy', 'ALL_PROXY', 'all_proxy']) delete env[nom];
    const p = spawn(DOTNET, [dll, ...args], { cwd, env });
    let out = '';
    let err = '';
    const minuteur = setTimeout(() => { p.kill('SIGKILL'); }, delaiMs);
    p.stdout.on('data', (d) => { out += d; });
    p.stderr.on('data', (d) => { err += d; });
    p.on('error', (e) => { clearTimeout(minuteur); ko(e); });
    p.on('close', (code) => {
      clearTimeout(minuteur);
      if (code !== 0) return ko(new Error(`code=${code}\nout=${out}\nerr=${err}`));
      ok(Object.fromEntries(out.trim().split('\n').map((l) => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1)]; })));
    });
  });
}
