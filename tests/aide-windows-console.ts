/**
 * Exécuter sur cette machine, par .NET et sans WPF, le C# que Humalis produit pour Windows : les évènements d'une page,
 * `Valeurs.cs`, `Optim.cs` et `Symbolique.cs` tels quels, avec les vraies enveloppes C et les vrais moteurs du cache.
 * Le même programme, joué par la cible « programme » (Node), donne le texte attendu.
 *
 * Seuls la fenêtre et les signaux de WPF sont remplacés : `lignes` reçoit ce que `afficher` écrirait.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProgramme } from '../src/cibles/programme/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { HUMALIS_OPTIM_C, HUMALIS_OPTIM_H, preparerHighsNpm, trouverLibHighsNative } from '../src/cibles/commun/optim-natif.js';
import { HUMALIS_ORTOOLS_CLI_CPP, HUMALIS_ORTOOLS_H, preparerEnveloppeOrTools, trouverOrToolsNatif } from '../src/cibles/commun/optim-ortools-natif.js';
import { preparerEnveloppeSymEngine, trouverLibSymEngineNative, trouverSymboliqueWasm } from '../src/cibles/commun/symbolique-natif.js';

/** Un programme Humalis : ce qui précède `programme :` (types, fonctions), et son corps. */
export interface Cas {
  nom: string;
  source: string;
}

/** Ce qui manque pour jouer ces essais ici, ou `null`. */
export function manqueWindowsConsole(): string | null {
  if (!process.env.HUMALIS_DOTNET) return "HUMALIS_DOTNET n'est pas réglé";
  if (process.platform !== 'darwin') return 'les moteurs du cache sont ceux du Mac';
  if (!trouverLibHighsNative()) return 'HiGHS natif absent du cache';
  if (!trouverOrToolsNatif()) return 'OR-Tools natif absent du cache';
  if (!trouverLibSymEngineNative()) return 'SymEngine natif absent du cache';
  return null;
}

const application = (source: string) => {
  const r = compiler(source);
  const erreurs = r.diagnostics.filter((d) => d.gravite === 'erreur');
  if (erreurs.length > 0) throw new Error(`${erreurs.map((e) => `L${e.ligne} : ${e.message}`).join('\n')}`);
  return r.application!;
};

const ecrire = (dossier: string, fichiers: Iterable<[string, string | Buffer]>) => {
  for (const [chemin, contenu] of fichiers) {
    mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
    writeFileSync(join(dossier, chemin), contenu);
  }
};

const separer = (source: string): [string, string] => {
  const [avant, apres] = source.split(/^programme :\n/m) as [string, string];
  return [avant.replace(/^#.*\n/gm, '').trim(), apres.trimEnd()];
};

/** Les programmes réunis en une page : un bouton par programme. */
function page(cas: Cas[]): string {
  const avant = [...new Set(cas.map((c) => separer(c.source)[0]).filter(Boolean))];
  const evenements = cas.map((c, i) => `    bouton "Cas ${i}"\n    quand l'utilisateur clique sur "Cas ${i}" :\n${
    separer(c.source)[1].split('\n').map((l) => `    ${l.replace(/^(\s*)afficher (?!")(.*)$/, '$1ajouter "{$2}" a lignes').replace(/^(\s*)afficher (.*)$/, '$1ajouter $2 a lignes')}`).join('\n')}`);
  return `${avant.join('\n\n')}\n\npage "essai" :\n    variable lignes = []\n${evenements.join('\n')}\n`;
}

/** Les trois enveloppes compilées pour cette machine, sous le nom que cherche le `[DllImport]` du C#. */
function bibliotheques(dossier: string): void {
  const highs = trouverLibHighsNative()!;
  const ortools = preparerEnveloppeOrTools();
  const symbolique = preparerEnveloppeSymEngine({ horsLigne: true });
  ecrire(dossier, [['c/humalis-optim.h', HUMALIS_OPTIM_H], ['c/humalis-optim.c', HUMALIS_OPTIM_C], ['c/humalis-ortools.h', HUMALIS_ORTOOLS_H], ['c/humalis-ortools-json.cpp', HUMALIS_ORTOOLS_CLI_CPP]]);
  const objet = join(dossier, 'c/humalis-optim.o');
  execFileSync('cc', ['-O2', '-std=c11', `-I${join(dossier, 'c')}`, `-I${highs.dossierInclude}`, '-c', join(dossier, 'c/humalis-optim.c'), '-o', objet]);
  const passerelle = join(dossier, 'c/humalis-ortools-json.o');
  execFileSync('c++', ['-O2', '-std=c++17', '-DHUMALIS_ORTOOLS_SANS_MAIN', `-I${join(dossier, 'c')}`, '-c', join(dossier, 'c/humalis-ortools-json.cpp'), '-o', passerelle]);
  const lier = (nom: string, ...liens: string[]) => execFileSync('c++', ['-dynamiclib', '-o', join(dossier, `${nom}.dylib`), ...liens], { stdio: 'pipe' });
  lier('humalis-optim', objet, highs.bibliotheque);
  lier('humalis-ortools', ortools.objetWrapper, passerelle, ...ortools.drapeauxLien);
  lier('humalis-symbolique', symbolique.objetWrapper, ...symbolique.drapeauxLien);
}

/** La sortie de chaque programme sur Windows (le C# produit) : ses lignes, ou « ERREUR : … ». `fichiers` : posés dans le dossier courant. */
export function executerWindows(cas: Cas[], fichiers: [string, string][] = []): string[] {
  const projet = genererProjetWindows(application(page(cas)), { nom: 'essai', source: 'essai.humalis' }).fichiers;
  const code = projet.get('Pages/PageEssai.cs') as string;
  const methodes = [...code.matchAll(/^    private async Task (QuandClique\w+)\(\)\n    \{\n[\s\S]*?\n    \}\n/gm)];
  if (methodes.length !== cas.length) throw new Error(`${methodes.length} évènements produits pour ${cas.length} programmes`);
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-windows-console-'));
  try {
    bibliotheques(dossier);
    for (const nom of ['Valeurs', 'Optim', 'Symbolique']) {
      const cs = projet.get(`Humalis/${nom}.cs`);
      if (cs) writeFileSync(join(dossier, `${nom}.cs`), cs as string);
    }
    ecrire(dossier, [...fichiers, ['Essai.csproj', `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net10.0</TargetFramework><Nullable>enable</Nullable><AllowUnsafeBlocks>true</AllowUnsafeBlocks><EnableDefaultCompileItems>false</EnableDefaultCompileItems></PropertyGroup>
  <ItemGroup><Compile Include="*.cs" /><None Include="*.dylib" CopyToOutputDirectory="PreserveNewest" /></ItemGroup>
</Project>`], ['Langues.cs', 'namespace Humalis;\npublic static class Langues { public static System.Globalization.CultureInfo Culture => V.Fr; public static string Actuelle => "fr"; }\n'], ['Essai.cs', `using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Humalis;

public sealed class Signal { public object? Valeur = new Liste(); public void Ecrire(object? v) => Valeur = v; }
public sealed class Essai
{
    private readonly Signal lignes = new();
${methodes.map((m) => m[0].replace(/^#line.*\n/gm, '')).join('\n')}
    public static async Task Main()
    {
        Console.OutputEncoding = new System.Text.UTF8Encoding(false);
        foreach (var jouer in new Func<Essai, Task>[] { ${methodes.map((m) => `e => e.${m[1]}()`).join(', ')} })
        {
            var e = new Essai();
            try { await jouer(e); } catch (Exception x) { e.lignes.Ecrire(V.Ajouter(e.lignes.Valeur, "ERREUR : " + x.Message)); }
            Console.Write(string.Join("\\n", V.L(e.lignes.Valeur).Select(V.T)) + "\\u0001");
        }
    }
}
`]]);
    const r = spawnSync(process.env.HUMALIS_DOTNET!, ['run', '--project', dossier], { cwd: dossier, encoding: 'utf8', timeout: 240_000, env: { ...process.env, DOTNET_NOLOGO: '1', DOTNET_CLI_TELEMETRY_OPTOUT: '1' } });
    if (r.status !== 0) throw new Error((r.stdout + r.stderr).slice(0, 4000));
    return r.stdout.split('\u0001').slice(0, -1).map((s) => s.trimEnd());
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

/** La sortie du même programme sur la cible de référence : Node. */
export function executerReference(cas: Cas, fichiers: [string, string][] = []): string {
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-reference-'));
  try {
    ecrire(dossier, genererProgramme(application(cas.source), { nom: 'essai', source: 'essai.humalis' }) as Map<string, string>);
    ecrire(dossier, fichiers);
    const highs = preparerHighsNpm({ horsLigne: true });
    const symbolique = trouverSymboliqueWasm();
    ecrire(dossier, [['highs/highs.mjs', readFileSync(highs.mjs)], ['highs/highs.wasm', readFileSync(highs.wasm)]]);
    if (symbolique) ecrire(dossier, [['symbolique/humalis-symbolique.mjs', readFileSync(symbolique.mjs)], ['symbolique/humalis-symbolique.wasm', readFileSync(symbolique.wasm)]]);
    const r = spawnSync(process.execPath, [join(dossier, 'programme.mjs')], { cwd: dossier, encoding: 'utf8', timeout: 60_000, env: { ...process.env, HUMALIS_ORTOOLS_CLI: preparerEnveloppeOrTools().binaireCli } });
    if (r.status !== 0) throw new Error(r.stdout + r.stderr);
    return r.stdout.trimEnd();
  } finally {
    if (existsSync(dossier)) rmSync(dossier, { recursive: true, force: true });
  }
}
