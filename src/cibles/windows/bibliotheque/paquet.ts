/** L'application installée depuis le Microsoft Store (paquet MSIX) : ce qui change pour elle, et rien sans paquet. */
export const PAQUET_CS = String.raw`// Produit par Humalis : l'application installée depuis le Microsoft Store (un paquet MSIX).
using System;
using System.IO;
using System.Runtime.InteropServices;

namespace Humalis;

/// <summary>Empaquetée, l'application est décrite à Windows par le manifeste de son paquet, et le magasin la met à jour.</summary>
public static class Paquet
{
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode), DefaultDllImportSearchPaths(DllImportSearchPath.System32)]
    private static extern int GetCurrentPackageFamilyName(ref uint longueur, char[]? nom);

    /// <summary>Vrai seulement pour l'application installée par son paquet.</summary>
    public static bool Present => ChargementNatifHumalis.Empaquetee;

    private static string Local => Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);

    /// <summary>Le programme par son alias : son vrai dossier est fermé aux autres programmes, et change à chaque version.</summary>
    public static string Alias(string nom) => Path.Combine(Local, "Microsoft", "WindowsApps", nom);

    /// <summary>Windows range à part ce qu'une application empaquetée écrit dans AppData : le chemin que voit la barre des tâches.</summary>
    public static string CheminReel(string chemin)
    {
        if (!Present) return chemin;
        uint longueur = 0;
        GetCurrentPackageFamilyName(ref longueur, null);
        var famille = new char[longueur];
        if (longueur < 2 || GetCurrentPackageFamilyName(ref longueur, famille) != 0) return chemin;
        var reel = Path.Combine(Local, "Packages", new string(famille, 0, (int)longueur - 1), "LocalCache", "Local", Path.GetRelativePath(Local, chemin));
        return File.Exists(reel) ? reel : chemin;
    }
}
`;
