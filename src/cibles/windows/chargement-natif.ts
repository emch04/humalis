/**
 * Où une application Windows produite va chercher ses bibliothèques natives.
 *
 * Sans précaution, un `[DllImport("xinput1_4.dll")]` suit l'ordre de recherche par défaut : .NET essaie d'abord les
 * dossiers `NATIVE_DLL_SEARCH_DIRECTORIES` (pour un programme autonome qui n'est pas d'un seul fichier, le dossier
 * du .exe en fait partie), puis le dossier de l'assembly, puis `LoadLibraryExW` sans restriction : dossier du .exe,
 * System32, dossier courant, PATH. Une DLL homonyme posée à côté du programme (un dossier « Téléchargements », par
 * exemple) serait chargée à la place de celle de Windows.
 *
 * L'attribut `[DefaultDllImportSearchPaths(DllImportSearchPath.System32)]` ne règle que la dernière étape : le
 * chargeur de .NET essaie toujours `NATIVE_DLL_SEARCH_DIRECTORIES` avant de le lire. D'où un résolveur
 * (`NativeLibrary.SetDllImportResolver`), appelé avant toute recherche, qui charge chaque bibliothèque connue par son
 * chemin complet : celles de Windows dans System32, celles de l'application dans le dossier du .exe. Introuvable à
 * cet endroit, elle n'est cherchée nulle part ailleurs.
 */

/** Les bibliothèques de Windows qu'appelle le code produit (les `[DllImport]` de la cible). */
export const DLL_DU_SYSTEME_WINDOWS = ['user32', 'shell32', 'crypt32', 'kernel32', 'gdi32', 'webauthn', 'xinput1_4'];

/** Les bibliothèques livrées à côté du .exe. */
export const DLL_DE_L_APPLICATION_WINDOWS = ['textures_humalis', 'humalis-optim', 'humalis-ortools', 'humalis-vision', 'humalis-symbolique', 'llama_humalis', 'onnx_humalis', 'whisper_humalis'];

/** L'attribut qui accompagne chaque `[DllImport]` d'une bibliothèque de Windows. */
export const SYSTEME32 = 'DefaultDllImportSearchPaths(DllImportSearchPath.System32)';

const liste = (noms: string[]) => noms.map((n) => `"${n}"`).join(', ');

export const CHARGEMENT_NATIF_CS = `// Produit par Humalis : où l'application va chercher ses bibliothèques natives.
// Une DLL posée à côté du programme, dans le dossier courant ou dans le PATH ne remplace jamais celle de Windows :
// chaque bibliothèque connue est chargée par son chemin complet, dans System32 ou dans le dossier de l'application.
using System;
using System.IO;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;

// Les autres appels natifs de l'application : jamais le dossier courant ni le PATH.
[assembly: DefaultDllImportSearchPaths(DllImportSearchPath.SafeDirectories)]

namespace Humalis;

internal static class ChargementNatifHumalis
{
    /// <summary>Les bibliothèques de Windows : chargées depuis System32 seulement.</summary>
    internal static readonly string[] DuSysteme = { ${liste(DLL_DU_SYSTEME_WINDOWS)} };

    /// <summary>Les bibliothèques livrées avec l'application : chargées depuis le dossier du .exe seulement.</summary>
    internal static readonly string[] DeLApplication = { ${liste(DLL_DE_L_APPLICATION_WINDOWS)} };

    /// <summary>Branché avant tout autre code de l'application, donc avant le premier appel natif.</summary>
#pragma warning disable CA2255
    [ModuleInitializer]
#pragma warning restore CA2255
    internal static void Brancher()
    {
        if (!OperatingSystem.IsWindows()) return;
        var systeme = Environment.SystemDirectory;
        Installer(typeof(ChargementNatifHumalis).Assembly, systeme, AppContext.BaseDirectory);
        // WPF, les bibliothèques de .NET et les paquets appellent aussi des DLL de Windows ; dans un .exe d'un seul
        // fichier, leur « dossier de l'assembly » est celui du programme (une fausse uxtheme.dll posée là y était
        // chargée par WPF : essai de la séance Windows).
        AppDomain.CurrentDomain.AssemblyLoad += (_, e) => ProtegerAutre(e.LoadedAssembly, systeme);
        foreach (var a in AppDomain.CurrentDomain.GetAssemblies()) ProtegerAutre(a, systeme);
        // Les dépendances des DLL natives (d3d9.dll de WPF prenait la dwmapi.dll posée à côté du .exe : essai de la
        // séance Windows) : Windows ne cherche plus que dans System32 et dans les dossiers natifs de .NET (là où un
        // .exe d'un seul fichier extrait les siennes), jamais dans le dossier du programme ni le dossier courant.
        try
        {
            uint longueur = 0;
            Empaquetee = GetCurrentPackageFullName(ref longueur, null) == MemoireTropPetite;
            // Dans un paquet du Microsoft Store, le dossier du programme est fermé en écriture et contrôlé par Windows :
            // les bibliothèques de .NET et de WPF y sont, à côté du .exe, au lieu d'être extraites ailleurs.
            if (Empaquetee) AddDllDirectory(AppContext.BaseDirectory);
            if (AppContext.GetData("NATIVE_DLL_SEARCH_DIRECTORIES") is string natifs)
                foreach (var dossier in natifs.Split(';', StringSplitOptions.RemoveEmptyEntries))
                    if (Directory.Exists(dossier) && !MemeDossier(dossier, AppContext.BaseDirectory)) AddDllDirectory(Path.GetFullPath(dossier));
            SetDefaultDllDirectories(ChercherDansSystem32 | ChercherDansDossiersAjoutes);
        }
        catch (Exception) { }
    }

    /// <summary>Vrai quand Windows a installé l'application par un paquet (MSIX) : la longueur du nom de ce paquet n'est pas nulle.</summary>
    internal static bool Empaquetee { get; private set; }

    private const int MemoireTropPetite = 122;

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode), DefaultDllImportSearchPaths(DllImportSearchPath.System32)]
    private static extern int GetCurrentPackageFullName(ref uint longueur, char[]? nom);

    private const uint ChercherDansDossiersAjoutes = 0x400;
    private const uint ChercherDansSystem32 = 0x800;

    [DllImport("kernel32.dll", SetLastError = true), DefaultDllImportSearchPaths(DllImportSearchPath.System32)]
    private static extern bool SetDefaultDllDirectories(uint drapeaux);

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true), DefaultDllImportSearchPaths(DllImportSearchPath.System32)]
    private static extern IntPtr AddDllDirectory(string dossier);

    private static bool MemeDossier(string a, string b) =>
        string.Equals(Path.GetFullPath(a).TrimEnd('\\\\', '/'), Path.GetFullPath(b).TrimEnd('\\\\', '/'), StringComparison.OrdinalIgnoreCase);

    /// <summary>Le résolveur de l'assembly : appelé par .NET avant toute recherche, pour chaque [DllImport].</summary>
    internal static void Installer(Assembly assembly, string dossierSysteme, string dossierApplication) =>
        NativeLibrary.SetDllImportResolver(assembly, (nom, _, _) =>
        {
            var chemin = CheminSur(nom, dossierSysteme, dossierApplication);
            if (chemin is null) return DuSystemeSeulement(nom, dossierSysteme);
            if (NativeLibrary.TryLoad(chemin, out var poignee)) return poignee;
            throw new DllNotFoundException($"La bibliothèque « {nom} » ne se charge que depuis {chemin} : elle y est introuvable ou illisible.");
        });

    /// <summary>
    /// Une autre assembly : un nom de DLL présent dans System32 ne se charge que de là ; tout autre nom suit la
    /// recherche habituelle (les bibliothèques des paquets, extraites par .NET). Une assembly qui a déjà son
    /// propre résolveur le garde. System.Private.CoreLib n'en reçoit pas (ses appels servent au résolveur lui-même).
    /// </summary>
    internal static void ProtegerAutre(Assembly assembly, string dossierSysteme)
    {
        if (assembly == typeof(ChargementNatifHumalis).Assembly || assembly == typeof(object).Assembly || assembly.IsDynamic) return;
        try { NativeLibrary.SetDllImportResolver(assembly, (nom, _, _) => DuSystemeSeulement(nom, dossierSysteme)); }
        catch (InvalidOperationException) { }
        catch (ArgumentException) { }
    }

    /// <summary>La DLL de ce nom dans System32 si elle y est, sinon rien (la recherche habituelle continue).</summary>
    internal static IntPtr DuSystemeSeulement(string nom, string dossierSysteme)
    {
        var chemin = CheminSysteme(nom, dossierSysteme);
        return chemin is not null && NativeLibrary.TryLoad(chemin, out var poignee) ? poignee : IntPtr.Zero;
    }

    /// <summary>Le chemin dans System32 d'un nom sans dossier, s'il y existe.</summary>
    internal static string? CheminSysteme(string nom, string dossierSysteme)
    {
        if (nom.Length == 0 || nom.IndexOfAny(new[] { '/', '\\\\', ':' }) >= 0) return null;
        var fichier = nom.EndsWith(".dll", StringComparison.OrdinalIgnoreCase) ? nom : nom + ".dll";
        var chemin = Path.Combine(dossierSysteme, fichier);
        return File.Exists(chemin) ? chemin : null;
    }

    /// <summary>Le seul chemin permis pour une bibliothèque connue, ou rien pour une autre.</summary>
    internal static string? CheminSur(string nom, string dossierSysteme, string dossierApplication)
    {
        if (nom.IndexOfAny(new[] { '/', '\\\\', ':' }) >= 0) return null;
        var court = nom.EndsWith(".dll", StringComparison.OrdinalIgnoreCase) ? nom[..^4] : nom;
        foreach (var n in DuSysteme)
            if (string.Equals(n, court, StringComparison.OrdinalIgnoreCase)) return Path.Combine(dossierSysteme, n + ".dll");
        foreach (var n in DeLApplication)
            if (string.Equals(n, court, StringComparison.OrdinalIgnoreCase)) return Path.Combine(dossierApplication, n + ".dll");
        return null;
    }
}
`;
