/**
 * Les fichiers en WPF : « fichier "Choisir" dans photo accepte images avec maximum 5 Mo »
 * ouvre la fenêtre « Ouvrir » de Windows, vérifie le type et la taille (pour aider la
 * personne : le serveur revérifie), et met dans la variable une fiche { nom, taille, type,
 * mime, apercu }. « envoyer fichier … » l'envoie, en corps brut ou en formulaire, avec sa
 * progression de 0 à 100.
 */
export const FICHIERS_CS = String.raw`// Produit par Humalis : choisir un fichier et l'envoyer.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Threading;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;

namespace Humalis;

public static class Fichiers
{
    private static readonly Dictionary<string, string> types = new(StringComparer.OrdinalIgnoreCase)
    {
        [".png"] = "image/png", [".jpg"] = "image/jpeg", [".jpeg"] = "image/jpeg", [".gif"] = "image/gif", [".webp"] = "image/webp", [".bmp"] = "image/bmp",
        [".svg"] = "image/svg+xml", [".heic"] = "image/heic", [".pdf"] = "application/pdf", [".mp3"] = "audio/mpeg", [".wav"] = "audio/wav", [".m4a"] = "audio/mp4",
        [".ogg"] = "audio/ogg", [".mp4"] = "video/mp4", [".mov"] = "video/quicktime", [".webm"] = "video/webm", [".txt"] = "text/plain", [".csv"] = "text/csv",
        [".doc"] = "application/msword", [".docx"] = "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        [".xls"] = "application/vnd.ms-excel", [".xlsx"] = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", [".odt"] = "application/vnd.oasis.opendocument.text",
    };

    private static readonly Dictionary<string, string> refus = new() { ["images"] = "une image", ["audio"] = "un son", ["videos"] = "une vidéo", ["pdf"] = "un PDF", ["documents"] = "un document" };

    public static string MimeDe(string chemin) => types.TryGetValue(Path.GetExtension(chemin), out var m) ? m : "application/octet-stream";

    private static bool Accepte(string mime, string[] familles) => familles.Any(f => f.EndsWith("/*") ? mime.StartsWith(f[..^1], StringComparison.OrdinalIgnoreCase) : string.Equals(f, mime, StringComparison.OrdinalIgnoreCase));

    /// <summary>La fiche d'un fichier choisi : ce que la page peut lire (photo.nom, photo.apercu…).</summary>
    public static Fiche FicheDe(string chemin, bool apercu)
    {
        var info = new FileInfo(chemin);
        var mime = MimeDe(chemin);
        Chemins.Retenir(info.FullName);
        var fiche = V.FicheDe(("nom", info.Name), ("taille", (double)info.Length), ("type", mime.Split('/')[0]), ("mime", mime), ("chemin", info.FullName));
        if (apercu && mime.StartsWith("image/")) fiche["apercu"] = new Uri(info.FullName).AbsoluteUri;
        return fiche;
    }

    /// <summary>Crée un signal local pour recevoir le message de refus d'un choix de fichier dessiné.</summary>
    public static T AvecErreur<T>(Func<Signal, T> construire) => construire(new Signal(""));

    /// <summary>Le bouton qui ouvre la fenêtre « Ouvrir », et le nom du fichier choisi à côté.</summary>
    /// <remarks>« extensions » : « accepte ".cbz", ".cbr" », reconnues au nom du fichier.</remarks>
    public static FrameworkElement Choix(Func<string> libelle, Signal cible, (string nom, string[] mime)[] familles, double? octets = null, bool plusieurs = false, bool apercu = true, string? id = null, string[]? extensions = null, string? icone = null, Signal? erreur = null, Func<Func<Task>, FrameworkElement>? dessine = null)
    {
        var autres = extensions ?? Array.Empty<string>();
        void Recevoir(IReadOnlyList<string> chemins)
        {
            var retenus = new Liste();
            var rejets = new List<string>();
            foreach (var donne in chemins)
            {
                if (!File.Exists(donne)) continue;
                // Un lien se suit d'abord : c'est le vrai fichier que l'on contrôle, son nom et son poids.
                var chemin = File.ResolveLinkTarget(donne, true)?.FullName ?? donne;
                if (!File.Exists(chemin)) continue;
                var mime = MimeDe(chemin);
                var extension = Path.GetExtension(chemin).ToLowerInvariant();
                var parExtension = extension.Length > 0 && autres.Contains(extension);
                if ((familles.Length > 0 || autres.Length > 0) && !familles.Any(f => Accepte(mime, f.mime)) && !parExtension)
                {
                    var raisons = familles.Select(f => refus.GetValueOrDefault(f.nom, f.nom)).ToList();
                    if (autres.Length > 0) raisons.Add("un fichier " + (autres.Length == 1 ? autres[0] : string.Join(", ", autres[..^1]) + " ou " + autres[^1]));
                    var msg = $"« {Path.GetFileName(chemin)} » n'est pas {string.Join(" ni ", raisons)}.";
                    if (erreur is not null) rejets.Add(msg); else Messages.Afficher(msg, "erreur");
                    continue;
                }
                if (octets is double max && new FileInfo(chemin).Length > max)
                {
                    var msg = $"« {Path.GetFileName(chemin)} » est trop lourd : {V.Taille(max, max >= 1_048_576 ? "Mo" : "Ko")} au plus.";
                    if (erreur is not null) rejets.Add(msg); else Messages.Afficher(msg, "erreur");
                    continue;
                }
                var fiche = FicheDe(chemin, apercu);
                // Une famille d'extensions donne l'extension pour type (« cbz »).
                if (parExtension && !familles.Any(f => Accepte(mime, f.mime))) fiche["type"] = extension[1..];
                retenus.Add(fiche);
            }
            erreur?.Ecrire(string.Join(" ", rejets));
            if (retenus.Count == 0) return;
            cible.Ecrire(plusieurs ? new Liste(V.L(cible.Valeur).Concat(retenus)) : retenus[0]);
        }

        Func<Task> ouvrir = () =>
        {
            var filtres = familles.Length == 0 && autres.Length == 0 ? new[] { "*.*" } : types.Where(t => Accepte(t.Value, familles.SelectMany(f => f.mime).ToArray())).Select(t => "*" + t.Key).Concat(autres.Select(e => "*" + e)).Distinct().ToArray();
            var choix = new Microsoft.Win32.OpenFileDialog { Multiselect = plusieurs, Filter = $"{libelle()}|{string.Join(";", filtres)}|Tous les fichiers|*.*" };
            if (choix.ShowDialog() == true) Recevoir(choix.FileNames);
            return Task.CompletedTask;
        };
        // Un fichier déposé sur le bouton depuis l'Explorateur : les mêmes contrôles de type et de poids qu'un fichier choisi. Un dossier est ignoré.
        T Deposable<T>(T element) where T : FrameworkElement
        {
            element.AllowDrop = true;
            void Montrer(object _, DragEventArgs e) { e.Effects = element.IsEnabled && e.Data.GetDataPresent(DataFormats.FileDrop) ? DragDropEffects.Copy : DragDropEffects.None; e.Handled = true; }
            element.DragEnter += Montrer;
            element.DragOver += Montrer;
            element.Drop += (_, e) =>
            {
                e.Handled = true;
                if (element.IsEnabled && e.Data.GetData(DataFormats.FileDrop) is string[] chemins) Recevoir(plusieurs ? chemins : chemins.Where(File.Exists).Take(1).ToArray());
            };
            return element;
        }
        // Page dessinée : le bouton du CSS, dans la boîte qui le contient.
        if (dessine is not null) return Deposable(dessine(ouvrir));
        if (icone is not null) return Deposable(UI.Bouton(libelle, ouvrir, id, icone: icone, iconeSeule: true));
        var bouton = Deposable(UI.Bouton(libelle, ouvrir, id));
        var ligne = new StackPanel { Orientation = Orientation.Horizontal };
        ligne.Children.Add(bouton);
        var nom = Nom(cible);
        nom.Margin = new Thickness(12, 0, 0, 0);
        ligne.Children.Add(nom);
        return ligne;
    }

    /// <summary>Le texte décrivant le ou les fichiers choisis (vide sans fichier).</summary>
    public static string TexteChoisi(Signal cible)
    {
        var v = cible.Lire();
        return v is Liste l ? (l.Count == 0 ? "" : l.Count == 1 ? V.T(V.Champ(l[0], "nom")) : string.Join(", ", l.Select(x => V.T(V.Champ(x, "nom"))))) : V.T(V.Champ(v, "nom"));
    }

    /// <summary>Le nom du fichier choisi, ou leur nombre ; sans fichier, il ne prend aucune place.</summary>
    public static TextBlock Nom(Signal cible)
    {
        var nom = new TextBlock { VerticalAlignment = VerticalAlignment.Center, Opacity = 0.75 };
        new Effet(() =>
        {
            var v = cible.Lire();
            nom.Text = v is Liste l ? (l.Count == 0 ? "" : l.Count == 1 ? V.T(V.Champ(l[0], "nom")) : $"{l.Count} fichiers") : V.T(V.Champ(v, "nom"));
            nom.Visibility = nom.Text.Length == 0 ? Visibility.Collapsed : Visibility.Visible;
        });
        return nom;
    }

    /// <summary>« en base64 de piece », « octets de piece » : le contenu d'un fichier choisi, 25 Mo au plus.</summary>
    public static async Task<byte[]> Octets(object? fichier)
    {
        if (V.Champ(fichier, "chemin") is not string chemin) throw new ErreurHumalis("Choisissez d'abord un fichier.");
        try
        {
            chemin = Chemins.DUneFiche(chemin);
            if (new FileInfo(chemin).Length <= 25L * 1024 * 1024) return await File.ReadAllBytesAsync(chemin);
        }
        catch (Exception) { throw new ErreurHumalis("Le fichier n'a pas pu être lu."); }
        throw new ErreurHumalis("Ce fichier est trop gros : 25 Mo au plus.");
    }

    /// <summary>Le même, hors d'un « essayer » : la raison s'affiche, et l'événement s'arrête.</summary>
    public static async Task<byte[]?> OctetsOuDire(object? fichier)
    {
        try { return await Octets(fichier); }
        catch (ErreurHumalis e) { Messages.Afficher(e.Message, "erreur"); return null; }
    }

    /// <summary>Un contenu qui dit combien il a déjà envoyé.</summary>
    private sealed class ContenuSuivi(byte[] octets, Action<double>? progression) : HttpContent
    {
        protected override async Task SerializeToStreamAsync(Stream flux, TransportContext? contexte)
        {
            const int morceau = 64 * 1024;
            for (var envoye = 0; envoye < octets.Length; envoye += morceau)
            {
                var n = Math.Min(morceau, octets.Length - envoye);
                await flux.WriteAsync(octets.AsMemory(envoye, n));
                var p = Math.Round((envoye + n) * 100.0 / Math.Max(1, octets.Length));
                if (progression is not null) System.Windows.Application.Current?.Dispatcher.BeginInvoke(() => progression(p));
            }
        }

        protected override bool TryComputeLength(out long longueur)
        {
            longueur = octets.Length;
            return true;
        }
    }

    private static readonly HttpClient http = new() { Timeout = TimeSpan.FromMinutes(10) };

    /// <summary>« envoyer fichier … » : lève son erreur ; la réponse du serveur, ou null.</summary>
    public static async Task<object?> Envoyer(object? fichier, string adresse, Source? source = null, bool corpsBrut = false, string champ = "fichier", Signal? suivi = null, EtatRequete? etat = null, bool attendue = false, string methode = "POST")
    {
        if (V.Champ(fichier, "chemin") is not string chemin) throw new ErreurHumalis("Choisissez d'abord un fichier.");
        byte[] octets;
        try
        {
            octets = await File.ReadAllBytesAsync(Chemins.DUneFiche(chemin));
        }
        catch (Exception) { throw new ErreurHumalis("Le fichier n'a pas pu être lu."); }
        etat?.Changer("chargement");
        suivi?.Ecrire(0d);
        try
        {
            var depuis = PreuveRecente.Combien;
            var (reponse, texte) = await Partir(octets, fichier, adresse, source, corpsBrut, champ, suivi, methode);
            // Une action sensible : la personne confirme avec sa clé d'accès, puis le fichier repart une seule fois.
            if (PreuveRecente.Demandee((int)reponse.StatusCode, texte, source))
            {
                await PreuveRecente.Assurer(depuis);
                suivi?.Ecrire(0d);
                (reponse, texte) = await Partir(octets, fichier, adresse, source, corpsBrut, champ, suivi, methode);
            }
            if (!reponse.IsSuccessStatusCode)
            {
                throw await Serveur.RefusDe(texte, (int)reponse.StatusCode, source);
            }
            suivi?.Ecrire(100d);
            var recue = source is null ? V.LireJson(texte) : !attendue || string.IsNullOrWhiteSpace(texte) ? null : ReponseHumalis.Lire(texte, source.Enveloppe);
            etat?.Changer("repos");
            return source?.Noms is { } noms ? noms.Recus(recue) : recue;
        }
        catch (ErreurHumalis e)
        {
            etat?.Changer("erreur", e.Message);
            throw;
        }
    }

    /// <summary>L'envoi lui-même : le fichier seul, ou un formulaire ; sa progression s'écrit au fil de l'envoi.</summary>
    private static async Task<(HttpResponseMessage reponse, string texte)> Partir(byte[] octets, object? fichier, string adresse, Source? source, bool corpsBrut, string champ, Signal? suivi, string methode)
    {
        var mime = V.T(V.Champ(fichier, "mime"));
        HttpContent corps;
        var suiviContenu = new ContenuSuivi(octets, p => suivi?.Ecrire(p));
        suiviContenu.Headers.ContentType = new MediaTypeHeaderValue(mime.Length > 0 ? mime : "application/octet-stream");
        if (corpsBrut) corps = suiviContenu;
        else
        {
            var formulaire = new MultipartFormDataContent();
            formulaire.Add(suiviContenu, champ, V.T(V.Champ(fichier, "nom")));
            corps = formulaire;
        }
        adresse = AdresseHumalis.Sure(adresse);
        var base_ = (source?.Adresse ?? Serveur.Base).TrimEnd('/');
        using var requete = new HttpRequestMessage(new HttpMethod(methode), base_ + (adresse.StartsWith('/') ? adresse : "/" + adresse)) { Content = corps };
        requete.Headers.TryAddWithoutValidation("Accept", "application/json");
        if (source is null || source.Session)
        {
            requete.Headers.TryAddWithoutValidation("x-humalis-mobile", "1");
            if (Session.Jeton is { } jeton) requete.Headers.TryAddWithoutValidation("Authorization", "Bearer " + jeton);
        }
        foreach (var (nom, valeur) in source?.Entetes ?? Array.Empty<(string, string)>()) requete.Headers.TryAddWithoutValidation(nom, valeur);
        if (source?.Jeton is { } cle && source.PlaceJeton == "autorisation") requete.Headers.TryAddWithoutValidation("Authorization", "Bearer " + cle);
        HttpResponseMessage reponse;
        try { reponse = await http.SendAsync(requete); }
        catch (Exception) { throw new ErreurHumalis(Serveur.PasDeReponse, sansReseau: true); }
        return (reponse, await reponse.Content.ReadAsStringAsync());
    }
}
`;
