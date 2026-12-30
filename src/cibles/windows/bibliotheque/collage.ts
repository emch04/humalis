/**
 * « quand l'utilisateur colle un fichier dans "Message" dans piece : », sous Windows : Ctrl+V, Maj+Inser et « Coller » du
 * clic droit. WPF n'ouvre « Coller » que pour du texte : une image ou un fichier va d'abord à l'événement.
 */
export const COLLAGE_CS = String.raw`// Produit par Humalis : coller une image ou un fichier dans un champ.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Imaging;

namespace Humalis;

public static class CollageHumalis
{
    /// <summary>Le fichier que la personne vient de coller : lu tout de suite par l'événement, avant toute attente.</summary>
    public static Fiche? Fichier { get; private set; }

    static CollageHumalis()
    {
        Session.PersonnePartie += () => Fichier = null;
    }

    private static string? CheminExterneSur(string donne)
    {
        try
        {
            if (!File.Exists(donne)) return null;
            var resolu = Path.GetFullPath(File.ResolveLinkTarget(donne, true)?.FullName ?? donne);
            if (!File.Exists(resolu)) return null;
            var passage = Path.GetFullPath(Path.Combine(Path.GetTempPath(), "humalis-" + Configuration.Identifiant));
            var donneesLocales = Path.GetFullPath(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), Configuration.Identifiant));
            var programme = Path.GetFullPath(AppContext.BaseDirectory);
            foreach (var interdit in new[] { passage, donneesLocales, programme })
            {
                var basePropre = interdit.TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar);
                if (string.Equals(resolu, basePropre, StringComparison.OrdinalIgnoreCase)
                    || resolu.StartsWith(basePropre + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase))
                    return null;
            }
            return resolu;
        }
        catch (Exception) { return null; }
    }

    /// <summary>Ce champ reçoit aussi les images et les fichiers ; un texte se colle comme avant.</summary>
    public static void Suivre(Control champ, Func<Task> faire)
    {
        CommandManager.AddPreviewCanExecuteHandler(champ, (_, e) => { if (e.Command == ApplicationCommands.Paste && Attend()) { e.CanExecute = true; e.Handled = true; } });
        CommandManager.AddPreviewExecutedHandler(champ, (_, e) =>
        {
            if (e.Command != ApplicationCommands.Paste || !Attend()) return;
            e.Handled = true;
            var lus = Lire();
            if (lus.Count == 0) return;
            // Un événement par fichier, l'un après l'autre.
            UI.Lancer(async () => { foreach (var f in lus) { Fichier = f; await faire(); } });
        });
    }

    /// <summary>Un tableur copie son texte et son image : c'est le texte qui se colle.</summary>
    private static bool Attend()
    {
        try { return Clipboard.ContainsFileDropList() || (!Clipboard.ContainsText() && (Clipboard.ContainsData("PNG") || Clipboard.ContainsImage())); }
        // Un autre programme tient le presse-papiers.
        catch (ExternalException) { return false; }
    }

    private static List<Fiche> Lire()
    {
        try
        {
            if (Clipboard.ContainsFileDropList()) return Clipboard.GetFileDropList().Cast<string>().Select(CheminExterneSur).Where(c => c is not null).Select(c => FicheDe(c!)).ToList();
            var dossier = Directory.CreateDirectory(Path.Combine(Path.GetTempPath(), "humalis-" + Configuration.Identifiant, "colle", Guid.NewGuid().ToString("N"))).FullName;
            var chemin = Path.Combine(dossier, "image.png");
            // Le PNG d'origine quand le programme le donne : la transparence reste juste.
            if (Clipboard.GetData("PNG") is Stream png) { using var sortie = File.Create(chemin); png.CopyTo(sortie); }
            else if (Clipboard.GetImage() is { } image)
            {
                // Le format commun de Windows laisse souvent la transparence à zéro : l'image serait invisible.
                var encodeur = new PngBitmapEncoder();
                encodeur.Frames.Add(BitmapFrame.Create(new FormatConvertedBitmap(image, PixelFormats.Bgr32, null, 0)));
                using var sortie = File.Create(chemin);
                encodeur.Save(sortie);
            }
            else return new();
            return new() { FicheDe(chemin) };
        }
        catch (Exception e) when (e is ExternalException or IOException or UnauthorizedAccessException) { Messages.Afficher("Le fichier n'a pas pu être lu.", "erreur"); return new(); }
    }

    private static Fiche FicheDe(string chemin)
    {
        var fiche = Fichiers.FicheDe(chemin, true);
        // Comme sur le site : « image », ou « fichier » pour le reste.
        if (V.T(fiche["type"]) != "image") fiche["type"] = "fichier";
        return fiche;
    }
}
`;
