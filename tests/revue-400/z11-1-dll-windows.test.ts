/**
 * Revue 4.0.0, zone 11 (cible Windows), piste 1 : l'ordre de recherche des DLL.
 *
 * Une application produite appelle des bibliothèques de Windows (`xinput1_4.dll`, `crypt32.dll`, `webauthn.dll`…)
 * et des bibliothèques à elle (`textures_humalis.dll`, `miniaudio.dll`). Une DLL homonyme posée à côté du .exe (un
 * dossier « Téléchargements »), dans le dossier courant ou dans le PATH ne doit jamais être chargée à leur place.
 *
 * 1. Lecture du code produit : chaque `[DllImport]` d'une DLL de Windows porte
 *    `DefaultDllImportSearchPaths(DllImportSearchPath.System32)`, chaque DLL connue est dans la liste du résolveur,
 *    aucun `NativeLibrary.TryLoad` ne laisse la recherche libre, aucun programme n'est lancé par son seul nom.
 * 2. Exécution, avec .NET sur cette machine (le chargeur de .NET suit le même algorithme sur toutes les plateformes ;
 *    seul l'appel final au système diffère) : un programme autonome contient le `ChargementNatif.cs` EXACT que produit
 *    le compilateur et la déclaration XInput EXACTE de `Jeux.cs`. Une fausse `xinput1_4.dll` posée à côté du programme
 *    écrit un fichier témoin si elle est chargée.
 *    - sans le résolveur (l'attribut seul) : elle est chargée, parce que .NET essaie les dossiers
 *      `NATIVE_DLL_SEARCH_DIRECTORIES` (le dossier du programme en fait partie) AVANT de lire l'attribut ;
 *    - avec le résolveur : seule la bibliothèque du dossier sûr est chargée ; absente de ce dossier, aucune autre.
 *
 * Sous Windows même, l'essai se rejoue avec le programme d'attaque de la séance (LISEZMOI-SEANCE.txt, partie 1).
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compiler } from '../../src/compilateur.js';
import { genererProjetWindows } from '../../src/cibles/windows/projet.js';
import { CHARGEMENT_NATIF_CS, DLL_DE_L_APPLICATION_WINDOWS, DLL_DU_SYSTEME_WINDOWS, SYSTEME32 } from '../../src/cibles/windows/chargement-natif.js';
import { pourLaCible } from '../../src/ri/plateforme.js';
import { clang, dossierConstruction, ecrire, ICI } from './aide-natif.js';

const RACINE = join(ICI, '..', '..');

/** Chaque fichier TypeScript d'une cible qui produit du C# pour Windows. */
function sources(): Array<[string, string]> {
  const liste: Array<[string, string]> = [];
  const parcourir = (dossier: string) => {
    for (const nom of readdirSync(dossier)) {
      const chemin = join(dossier, nom);
      if (statSync(chemin).isDirectory()) parcourir(chemin);
      else if (nom.endsWith('.ts')) liste.push([chemin.slice(RACINE.length + 1), readFileSync(chemin, 'utf8')]);
    }
  };
  parcourir(join(RACINE, 'src', 'cibles', 'windows'));
  liste.push(['src/cibles/desktop/cles.ts', readFileSync(join(RACINE, 'src', 'cibles', 'desktop', 'cles.ts'), 'utf8')]);
  return liste;
}

/** Chaque `[DllImport(…)]` : le fichier, l'attribut entier et le nom de la bibliothèque (constante `Dll` résolue). */
function importations() {
  const trouvees: Array<{ fichier: string; attribut: string; bibliotheque: string }> = [];
  for (const [fichier, texte] of sources()) {
    if (fichier.endsWith('chargement-natif.ts')) continue;
    for (const m of texte.matchAll(/\[DllImport\(\s*("[^"\n]+"|[A-Za-z_]\w*)[^\]\n]*\]/g)) {
      let nom = m[1]!;
      if (nom.startsWith('"')) nom = nom.slice(1, -1);
      else {
        // Une constante : la dernière déclarée avant l'attribut (deux classes d'un fichier peuvent nommer DLL).
        const avant = texte.slice(0, m.index);
        const declarations = [...avant.matchAll(new RegExp(`const string ${nom} = "([^"]+)"`, 'g'))];
        nom = declarations.at(-1)?.[1] ?? `?${nom}`;
      }
      trouvees.push({ fichier, attribut: m[0], bibliotheque: nom.replace(/\.dll$/i, '').toLowerCase() });
    }
  }
  return trouvees;
}

describe('revue 4.0.0, Z11-1 — les DLL de Windows ne se chargent que depuis System32 (lecture du code produit)', () => {
  const liste = importations();

  it('le code produit appelle bien des DLL : la lecture porte sur quelque chose', () => {
    const noms = new Set(liste.map((i) => i.bibliotheque));
    for (const n of ['user32', 'shell32', 'crypt32', 'kernel32', 'gdi32', 'webauthn', 'xinput1_4', 'textures_humalis']) expect(noms, n).toContain(n);
  });

  it('chaque [DllImport] d\'une DLL de Windows porte DefaultDllImportSearchPaths(System32)', () => {
    const fautives = liste.filter((i) => DLL_DU_SYSTEME_WINDOWS.includes(i.bibliotheque) && !i.attribut.includes(SYSTEME32));
    expect(fautives.map((i) => `${i.fichier} : ${i.attribut}`)).toEqual([]);
  });

  it('chaque DLL appelée par la cible Windows est connue du résolveur (une nouvelle DLL doit y être ajoutée)', () => {
    const connues = [...DLL_DU_SYSTEME_WINDOWS, ...DLL_DE_L_APPLICATION_WINDOWS];
    const inconnues = liste.filter((i) => i.fichier.startsWith('src/cibles/windows/') && !connues.includes(i.bibliotheque));
    expect(inconnues.map((i) => `${i.fichier} : ${i.attribut}`)).toEqual([]);
  });

  it('les DLL livrées avec l\'application ne se cherchent que dans le dossier de l\'assembly', () => {
    const textures = liste.filter((i) => DLL_DE_L_APPLICATION_WINDOWS.includes(i.bibliotheque));
    for (const n of DLL_DE_L_APPLICATION_WINDOWS) expect(textures.map((t) => t.bibliotheque), n).toContain(n);
    expect(textures.length).toBeGreaterThan(0);
    for (const t of textures) expect(t.attribut).toContain('DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)');
  });

  it('aucun NativeLibrary.Load ou TryLoad ne laisse la recherche libre (chemin de recherche null)', () => {
    const libres = sources().flatMap(([fichier, texte]) => [...texte.matchAll(/NativeLibrary\.(?:Try)?Load\(([^;]*)\)/g)].filter((m) => /,\s*null\s*,/.test(m[1]!)).map((m) => `${fichier} : ${m[0]}`));
    expect(libres).toEqual([]);
    const son = sources().find(([f]) => f.endsWith('son3d.ts'))![1];
    expect(son).toContain('NativeLibrary.TryLoad(nom, typeof(Son3dHumalis).Assembly, DllImportSearchPath.AssemblyDirectory, out poignee)');
  });

  it('aucun programme de Windows n\'est lancé par son seul nom (schtasks.exe, powershell.exe…)', () => {
    const parNom = sources().flatMap(([fichier, texte]) => [...texte.matchAll(/(?:new ProcessStartInfo|lancer|spawn|Process\.Start)\(\s*["']([A-Za-z0-9_-]+\.exe)["']/g)].map((m) => `${fichier} : ${m[0]}`));
    expect(parNom).toEqual([]);
  });

  it('le projet produit contient le résolveur, branché avant tout autre code, et le repli de l\'assembly', () => {
    const resultat = compiler('page "accueil" :\n    titre "Bonjour"\n');
    const { fichiers } = genererProjetWindows(pourLaCible(resultat.application!, 'windows'), { nom: 'Essai', source: 'essai.humalis' });
    const code = fichiers.get('Humalis/ChargementNatif.cs');
    // Le texte du générateur, au marquage près que le projet ajoute à chaque classe (DebuggerNonUserCode).
    expect(code?.replace('[System.Diagnostics.DebuggerNonUserCode]\n', '')).toBe(CHARGEMENT_NATIF_CS);
    expect(code).toContain('[ModuleInitializer]');
    expect(code).toContain('NativeLibrary.SetDllImportResolver(assembly');
    expect(code).toContain('[assembly: DefaultDllImportSearchPaths(DllImportSearchPath.SafeDirectories)]');
    expect(code).toContain('var systeme = Environment.SystemDirectory;');
    expect(code).toContain('Installer(typeof(ChargementNatifHumalis).Assembly, systeme, AppContext.BaseDirectory);');
    // Les autres assemblies (WPF, .NET, paquets), chargées avant ou après : un nom de System32 ne vient que de là.
    expect(code).toContain('AppDomain.CurrentDomain.AssemblyLoad += (_, e) => ProtegerAutre(e.LoadedAssembly, systeme);');
    expect(code).toContain('foreach (var a in AppDomain.CurrentDomain.GetAssemblies()) ProtegerAutre(a, systeme);');
    expect(code).toContain('assembly == typeof(object).Assembly');
    // Les dépendances des DLL natives : System32 et les dossiers natifs de .NET seulement, pas le dossier du .exe.
    expect(code).toContain('SetDefaultDllDirectories(ChercherDansSystem32 | ChercherDansDossiersAjoutes);');
    expect(code).toContain('!MemeDossier(dossier, AppContext.BaseDirectory)) AddDllDirectory(');
    expect(code).toContain('private const uint ChercherDansSystem32 = 0x800;');
    expect(code).toContain('private const uint ChercherDansDossiersAjoutes = 0x400;');
    // Introuvable à l'endroit permis : une erreur, jamais un repli sur la recherche par défaut.
    expect(code).toMatch(/if \(NativeLibrary\.TryLoad\(chemin, out var poignee\)\) return poignee;\s*throw new DllNotFoundException/);
  });
});

// ─── L'exécution : un programme .NET autonome et une fausse xinput1_4.dll à côté de lui ───

function trouverDotnet(): string | null {
  for (const d of [process.env.HUMALIS_DOTNET, 'dotnet', join(homedir(), '.dotnet', 'dotnet')]) {
    if (!d) continue;
    try {
      const sdks = execFileSync(d, ['--list-sdks'], { encoding: 'utf8', env: environnement() });
      if (/^10\./m.test(sdks)) return d;
    } catch {
      // suivant
    }
  }
  return null;
}

function environnement(): NodeJS.ProcessEnv {
  const maison = join(dossierConstruction(), 'dotnet-maison');
  return {
    ...process.env,
    DOTNET_CLI_HOME: process.env.DOTNET_CLI_HOME ?? maison,
    NUGET_PACKAGES: process.env.NUGET_PACKAGES ?? join(maison, 'paquets'),
    DOTNET_CLI_TELEMETRY_OPTOUT: '1',
    DOTNET_SKIP_FIRST_TIME_EXPERIENCE: '1',
    DOTNET_NOLOGO: '1',
    MSBUILDDISABLENODEREUSE: '1',
  };
}

const RID = process.platform === 'darwin' ? (process.arch === 'arm64' ? 'osx-arm64' : 'osx-x64') : process.platform === 'linux' ? (process.arch === 'arm64' ? 'linux-arm64' : 'linux-x64') : null;
const dotnet = clang() && RID ? trouverDotnet() : null;

/** La déclaration XInput de Jeux.cs, recopiée telle quelle du code produit (structures et attributs compris). */
function declarationXInput(): string {
  const jeux = readFileSync(join(RACINE, 'src', 'cibles', 'windows', 'jeux.ts'), 'utf8');
  const debut = jeux.indexOf('    [StructLayout(LayoutKind.Sequential)]\n    private struct ManetteXInput');
  const fin = jeux.indexOf('private static extern uint XInputGetState(uint joueur, out EtatXInput etat);');
  if (debut < 0 || fin < 0) throw new Error('déclaration XInput introuvable dans jeux.ts');
  return jeux.slice(debut, fin) + 'private static extern uint XInputGetState(uint joueur, out EtatXInput etat);';
}

const PROGRAMME = (declaration: string) => `using System;
using System.Runtime.InteropServices;
using Humalis;

internal static class Programme
{
${declaration.replace(/private static extern/, 'internal static extern').replace(/private struct EtatXInput/, 'internal struct EtatXInput').replace(/private struct ManetteXInput/, 'internal struct ManetteXInput')}

    private static int Main(string[] args)
    {
        // Comme sous Windows, où Brancher() l'installe avec System32 et le dossier du .exe.
        if (args.Length > 1 && args[0] == "resolveur") ChargementNatifHumalis.Installer(typeof(Programme).Assembly, args[1], AppContext.BaseDirectory);
        // Une autre assembly (comme WPF) qui appelle une DLL de Windows : protégée par ProtegerAutre, ou pas.
        if (args.Length > 0 && args[0].StartsWith("autre"))
        {
            if (args.Length > 1) ChargementNatifHumalis.ProtegerAutre(typeof(Autre).Assembly, args[1]);
            Console.WriteLine("Autre=" + Autre.Appel());
            return 0;
        }
        try { Console.WriteLine("XInputGetState=" + XInputGetState(0, out _)); }
        catch (DllNotFoundException e) { Console.WriteLine("introuvable : " + e.Message.Split('\\n')[0]); }
        return 0;
    }
}
`;

/** Une autre assembly, comme PresentationFramework : elle appelle « uxtheme.dll » sans rien savoir du résolveur. */
const AUTRE_CS = `using System;
using System.Runtime.InteropServices;

public static class Autre
{
    [DllImport("uxtheme.dll", EntryPoint = "XInputGetState")]
    private static extern uint Fonction(uint joueur, IntPtr etat);

    public static uint Appel() => Fonction(0, IntPtr.Zero);
}
`;

/** Une bibliothèque partagée nommée exactement « xinput1_4.dll » (le chargeur ne regarde pas l'extension). */
const C_XINPUT = (valeur: number, temoin: boolean) => `#include <stdio.h>
#include <stdlib.h>
${temoin ? `__attribute__((constructor)) static void temoin(void) {
  const char *chemin = getenv("Z11_TEMOIN");
  if (!chemin) return;
  FILE *f = fopen(chemin, "w");
  if (f) { fputs("fausse xinput1_4.dll chargee\\n", f); fclose(f); }
}` : ''}
unsigned int XInputGetState(unsigned int joueur, void *etat) { (void)joueur; (void)etat; return ${valeur}u; }
`;

describe.skipIf(!dotnet)('revue 4.0.0, Z11-1 — une fausse xinput1_4.dll posée à côté du programme (exécution .NET)', { timeout: 15 * 60_000 }, () => {
  const dossier = join(dossierConstruction(), 'z11-dll');
  const app = join(dossier, 'app');
  const sur = join(dossier, 'systeme-sur');
  const vide = join(dossier, 'systeme-vide');
  const ailleurs = join(dossier, 'ailleurs');
  const temoin = join(dossier, 'temoin.txt');
  let pret = false;

  function preparer() {
    if (pret) return;
    rmSync(dossier, { recursive: true, force: true });
    for (const d of [app, sur, vide, ailleurs, join(dossier, 'natif')]) mkdirSync(d, { recursive: true });
    ecrire(join(dossier, 'src', 'Humalis', 'ChargementNatif.cs'), CHARGEMENT_NATIF_CS);
    ecrire(join(dossier, 'src', 'Programme.cs'), PROGRAMME(declarationXInput()));
    ecrire(join(dossier, 'src', 'Essai.csproj'), `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>net10.0</TargetFramework>
    <Nullable>enable</Nullable>
    <ImplicitUsings>disable</ImplicitUsings>
    <AllowUnsafeBlocks>true</AllowUnsafeBlocks>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
  <ItemGroup>
    <ProjectReference Include="../autre/Autre.csproj" />
  </ItemGroup>
</Project>
`);
    ecrire(join(dossier, 'autre', 'Autre.cs'), AUTRE_CS);
    ecrire(join(dossier, 'autre', 'Autre.csproj'), '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net10.0</TargetFramework><Nullable>enable</Nullable><ImplicitUsings>disable</ImplicitUsings></PropertyGroup></Project>');
    ecrire(join(dossier, 'natif', 'fausse.c'), C_XINPUT(666, true));
    ecrire(join(dossier, 'natif', 'vraie.c'), C_XINPUT(1167, false));
    execFileSync('clang', ['-shared', '-fPIC', '-o', join(dossier, 'natif', 'fausse-xinput1_4.dll'), join(dossier, 'natif', 'fausse.c')]);
    execFileSync('clang', ['-shared', '-fPIC', '-o', join(sur, 'xinput1_4.dll'), join(dossier, 'natif', 'vraie.c')]);
    // Un programme autonome, comme celui que publie la cible Windows (le runtime de .NET à côté de lui).
    const r = spawnSync(dotnet!, ['publish', join(dossier, 'src', 'Essai.csproj'), '-c', 'Release', '-r', RID!, '--self-contained', 'true', '-p:PublishSingleFile=false', '-p:UseSharedCompilation=false', '-o', app, '-nologo', '-v', 'q'], { encoding: 'utf8', env: environnement() });
    if (r.status !== 0) throw new Error(`dotnet publish : ${r.stdout}${r.stderr}`);
    copyFileSync(join(dossier, 'natif', 'fausse-xinput1_4.dll'), join(app, 'xinput1_4.dll'));
    // La même paire pour l'autre assembly, sous le nom d'une DLL que WPF appelle.
    copyFileSync(join(dossier, 'natif', 'fausse-xinput1_4.dll'), join(app, 'uxtheme.dll'));
    copyFileSync(join(sur, 'xinput1_4.dll'), join(sur, 'uxtheme.dll'));
    pret = true;
  }

  function lancer(...args: string[]) {
    rmSync(temoin, { force: true });
    const r = spawnSync(join(app, 'Essai'), args, { encoding: 'utf8', cwd: ailleurs, env: { ...environnement(), Z11_TEMOIN: temoin }, timeout: 60_000 });
    return { sortie: `${r.stdout}${r.stderr}`.trim(), code: r.status, temoin: existsSync(temoin) };
  }

  it('contrôle : sans le résolveur, l\'attribut System32 seul laisse charger la fausse DLL du dossier du programme', () => {
    preparer();
    const r = lancer();
    expect(r.sortie).toContain('XInputGetState=666');
    expect(r.temoin).toBe(true);
  });

  it('avec le résolveur produit : seule la bibliothèque du dossier sûr est chargée, la fausse jamais', () => {
    preparer();
    const r = lancer('resolveur', sur);
    expect(r.sortie).toContain('XInputGetState=1167');
    expect(r.temoin).toBe(false);
  });

  it('absente du dossier sûr : une erreur claire, et toujours pas la fausse (aucun repli)', () => {
    preparer();
    const r = lancer('resolveur', vide);
    expect(r.sortie).toContain('introuvable : La bibliothèque « xinput1_4.dll » ne se charge que depuis');
    expect(r.temoin).toBe(false);
  });

  it('contrôle : une autre assembly (comme WPF) charge la fausse uxtheme.dll du dossier du programme', () => {
    preparer();
    const r = lancer('autre-sans');
    expect(r.sortie).toContain('Autre=666');
    expect(r.temoin).toBe(true);
  });

  it('avec ProtegerAutre : l\'autre assembly ne charge que la DLL du dossier sûr', () => {
    preparer();
    const r = lancer('autre', sur);
    expect(r.sortie).toContain('Autre=1167');
    expect(r.temoin).toBe(false);
  });
});
