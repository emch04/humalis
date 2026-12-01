export const PERSISTANCE_CS = String.raw`// Produit par Humalis : les parties et les succès locaux.
using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Globalization;
using System.Text;
using System.Text.Json;

namespace Humalis;

public static class PartiesHumalis
{
    static string Dossier => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        Configuration.Identifiant, "sauvegardes");
    static readonly ConcurrentDictionary<string, Fiche> Titres = new(StringComparer.Ordinal);
    static string Cle(string genre, string nom) => genre + "-" + V.Empreinte(nom) + ".json";

    static bool Serialisable(object? valeur) => valeur switch
    {
        string or bool => true,
        double nombre => double.IsFinite(nombre),
        int or long => true,
        Liste liste => liste.All(Serialisable),
        Fiche fiche => fiche.Values.All(Serialisable),
        _ => false,
    };

    static bool VersionValide(object? valeur)
    {
        var nombre = valeur switch { double reel => reel, int entier => entier, long entier => entier, _ => 0d };
        return nombre >= 1 && nombre <= 9_007_199_254_740_991 && Math.Truncate(nombre) == nombre;
    }

    static void Ecrire(string cle, Fiche valeur)
    {
        var temporaire = Path.Combine(Dossier, "." + Guid.NewGuid().ToString("N") + ".tmp");
        try
        {
            Directory.CreateDirectory(Dossier);
            var charge = V.EcrireJson(valeur);
            var donnees = Encoding.UTF8.GetBytes(V.Empreinte(charge) + "\n" + charge);
            using (var flux = new FileStream(temporaire, FileMode.CreateNew, FileAccess.Write, FileShare.None))
            {
                flux.Write(donnees);
                flux.Flush(flushToDisk: true);
            }
            File.Move(temporaire, Path.Combine(Dossier, cle), overwrite: true);
        }
        catch (Exception erreur) when (erreur is IOException or UnauthorizedAccessException)
        {
            throw new InvalidOperationException("Impossible d’écrire dans le stockage local.", erreur);
        }
        finally
        {
            try { File.Delete(temporaire); }
            catch (Exception erreur) when (erreur is IOException or UnauthorizedAccessException) { }
        }
    }

    static Fiche? Lire(string cle, bool obligatoire = false)
    {
        try
        {
            var source = File.ReadAllText(Path.Combine(Dossier, cle), new UTF8Encoding(false, true));
            if (source.Length >= 65 && source[64] == '\n' && V.Empreinte(source[65..]) == source[..64] &&
                V.LireJson(source[65..]) is Fiche fiche && fiche.GetValueOrDefault("nom") is string nom)
            {
                bool valide = cle.StartsWith("partie-", StringComparison.Ordinal)
                    ? cle == Cle("partie", nom) && fiche.GetValueOrDefault("date") is string &&
                      VersionValide(fiche.GetValueOrDefault("version")) && fiche.GetValueOrDefault("etat") is Fiche etat && Serialisable(etat)
                    : cle == Cle("succes", nom) && fiche.GetValueOrDefault("titre") is string && fiche.GetValueOrDefault("description") is string;
                if (valide) return fiche;
            }
        }
        catch (IOException erreur) when (erreur is FileNotFoundException or DirectoryNotFoundException)
        {
            if (obligatoire) throw new InvalidOperationException("La partie est absente.", erreur);
        }
        catch (Exception erreur) when (erreur is IOException or UnauthorizedAccessException or FormatException or DecoderFallbackException) { }
        if (obligatoire) throw new InvalidOperationException("La partie est illisible.");
        return null;
    }

    public static void enregistrerPartie(object? etat, object? nom, object? version)
    {
        if (etat is not Fiche || !Serialisable(etat)) throw new ArgumentException("La partie doit contenir une fiche sérialisable.");
        if (!VersionValide(version)) throw new ArgumentException("La version de la partie doit être un entier positif.");
        var nomme = V.T(nom);
        var date = DateTime.UtcNow.ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", CultureInfo.InvariantCulture);
        Ecrire(Cle("partie", nomme), new Fiche { ["nom"] = nomme, ["date"] = date, ["version"] = version, ["etat"] = etat });
    }

    public static object? lirePartie(object? nom) => Lire(Cle("partie", V.T(nom)), true)!["etat"];
    public static object? versionPartie(object? nom) => Lire(Cle("partie", V.T(nom)), true)!["version"];
    public static bool partieExiste(object? nom) => Lire(Cle("partie", V.T(nom))) != null;

    public static void supprimerPartie(object? nom)
    {
        try { File.Delete(Path.Combine(Dossier, Cle("partie", V.T(nom)))); }
        catch (DirectoryNotFoundException) { }
        catch (Exception erreur) when (erreur is IOException or UnauthorizedAccessException)
        { throw new InvalidOperationException("Impossible de supprimer la partie.", erreur); }
    }

    static Fiche[] Enumerer(string genre)
    {
        try
        {
            return Directory.EnumerateFiles(Dossier, genre + "-*.json")
                .Select(chemin => Lire(Path.GetFileName(chemin)))
                .OfType<Fiche>().OrderBy(fiche => (string)fiche["nom"]!, StringComparer.Ordinal).ToArray();
        }
        catch (Exception erreur) when (erreur is IOException or UnauthorizedAccessException) { return Array.Empty<Fiche>(); }
    }

    public static Liste partiesSauvegardees() => new(Enumerer("partie").Select(fiche =>
        new Fiche { ["nom"] = fiche["nom"], ["date"] = fiche["date"], ["version"] = fiche["version"] }));

    public static void declarerSucces(object? nom, object? titre, object? description)
    {
        Titres[V.T(nom)] = new Fiche { ["nom"] = nom, ["titre"] = titre, ["description"] = description };
    }

    public static void debloquerSucces(object? nom)
    {
        var nomme = V.T(nom);
        if (succesEstDebloque(nomme)) return;
        var fiche = Titres.GetValueOrDefault(nomme) ?? new Fiche { ["nom"] = nomme, ["titre"] = nomme, ["description"] = "" };
        Ecrire(Cle("succes", nomme), fiche);
    }

    public static bool succesEstDebloque(object? nom) => Lire(Cle("succes", V.T(nom))) != null;
    public static Liste succesDebloques() => new(Enumerer("succes").Select(fiche => Titres.GetValueOrDefault((string)fiche["nom"]!) ?? fiche));
}
`;
