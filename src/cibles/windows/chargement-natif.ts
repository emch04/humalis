/**
 * Où une application Windows produite va chercher ses bibliothèques natives (revue de sécurité 4.0.0, zone 11).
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
export const DLL_DE_L_APPLICATION_WINDOWS = ['textures_humalis', 'humalis-optim', 'humalis-ortools', 'humalis-vision', 'humalis-symbolique'];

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
        if (OperatingSystem.IsWindows())
            Installer(typeof(ChargementNatifHumalis).Assembly, Environment.SystemDirectory, AppContext.BaseDirectory);
    }

    /// <summary>Le résolveur de l'assembly : appelé par .NET avant toute recherche, pour chaque [DllImport].</summary>
    internal static void Installer(Assembly assembly, string dossierSysteme, string dossierApplication) =>
        NativeLibrary.SetDllImportResolver(assembly, (nom, _, _) =>
        {
            var chemin = CheminSur(nom, dossierSysteme, dossierApplication);
            if (chemin is null) return IntPtr.Zero;
            if (NativeLibrary.TryLoad(chemin, out var poignee)) return poignee;
            throw new DllNotFoundException($"La bibliothèque « {nom} » ne se charge que depuis {chemin} : elle y est introuvable ou illisible.");
        });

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
