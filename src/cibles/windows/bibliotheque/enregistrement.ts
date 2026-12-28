/**
 * « enregistrer audio dans note sans fenetre » sur Windows (Humalis/EnregistrementSansFenetre.cs) : Windows.Media.Capture,
 * en AAC (.m4a), sans fenêtre. Les règles du web : un seul à la fois, dix minutes au plus, quitter la page jette tout.
 */
export const ENREGISTREMENT_SANS_FENETRE_CS = String.raw`// Produit par Humalis : la voix enregistrée sans fenêtre, avec Windows.Media.Capture.
using System;
using System.IO;
using System.Threading.Tasks;
using global::Windows.Devices.Enumeration;
using global::Windows.Media.Capture;
using global::Windows.Media.MediaProperties;
using global::Windows.Storage;

namespace Humalis;

public static class EnregistrementSansFenetre
{
    /// <summary>Un enregistrement oublié s'arrête seul, et son fichier est rendu.</summary>
    private static readonly TimeSpan DureeMax = TimeSpan.FromMinutes(10);
    public static readonly Signal EnCours = new(false);
    private static bool occupe;
    private static Action<bool>? finir;

    /// <summary>La page (ou le composant) qui enregistre se ferme : rien n'est gardé, le micro s'éteint.</summary>
    public static readonly IDisposable DeLaPage = new Fermeture();
    private sealed class Fermeture : IDisposable { public void Dispose() => finir?.Invoke(false); }

    /// <summary>« arreter l'enregistrement » : le fichier est rendu à la phrase qui l'a commencé.</summary>
    public static void Arreter() => finir?.Invoke(true);
    /// <summary>« annuler l'enregistrement » : rien n'est gardé.</summary>
    public static void Annuler() => finir?.Invoke(false);

    public static async Task<Fiche?> Commencer()
    {
        if (occupe) return null;
        occupe = true;
        EnCours.Ecrire(true);
        // « Arrêter » peut arriver pendant que la personne répond à la demande de Windows.
        var voulu = true;
        finir = _ => voulu = false;
        string? chemin = null;
        var garder = false;
        try
        {
            using var capture = new MediaCapture();
            try
            {
                if ((await DeviceInformation.FindAllAsync(DeviceClass.AudioCapture)).Count == 0) return Renoncer("Cet appareil n'a pas de micro.", voulu);
                await capture.InitializeAsync(new MediaCaptureInitializationSettings { StreamingCaptureMode = StreamingCaptureMode.Audio });
            }
            catch (UnauthorizedAccessException) { return Renoncer("L'accès au micro est refusé sur cet appareil.", voulu); }
            catch (Exception) { return Renoncer("Le micro n'a pas pu être ouvert.", voulu); }
            if (!voulu) return null;

            var fin = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
            try
            {
                var dossier = Path.Combine(Path.GetTempPath(), "humalis-" + Configuration.Identifiant, "captures");
                Directory.CreateDirectory(dossier);
                var fichier = await (await StorageFolder.GetFolderFromPathAsync(dossier)).CreateFileAsync("audio-" + Guid.NewGuid() + ".m4a", CreationCollisionOption.ReplaceExisting);
                chemin = fichier.Path;
                await capture.StartRecordToStorageFileAsync(MediaEncodingProfile.CreateM4a(AudioEncodingQuality.Low), fichier);
            }
            catch (Exception) { return Renoncer("Le micro n'a pas pu être ouvert.", voulu); }
            // Un micro retiré : ce qui a été dit est gardé.
            capture.Failed += (_, _) => fin.TrySetResult(true);
            finir = g => fin.TrySetResult(g);
            if (!voulu) fin.TrySetResult(false);
            // Arrêté avant dix minutes, le minuteur s'arrête aussi.
            using var delai = new System.Threading.CancellationTokenSource();
            var voulue = await Task.WhenAny(fin.Task, Task.Delay(DureeMax, delai.Token)) != fin.Task || await fin.Task;
            delai.Cancel();
            finir = null;
            try { await capture.StopRecordAsync(); }
            catch (Exception)
            {
                if (voulue) Messages.Afficher("L'enregistrement a échoué.", "erreur");
                return null;
            }
            if (!voulue || new FileInfo(chemin).Length == 0) return null;
            var fiche = Fichiers.FicheDe(chemin, false);
            fiche["apercu"] = new Uri(chemin).AbsoluteUri;
            garder = true;
            return fiche;
        }
        finally
        {
            finir = null;
            occupe = false;
            EnCours.Ecrire(false);
            if (!garder && chemin is not null)
            {
                try { File.Delete(chemin); } catch (Exception) { /* Le fichier est encore ouvert : le dossier temporaire sera vidé par Windows. */ }
            }
        }
    }

    /// <summary>Rien n'a commencé : la personne lit pourquoi, sauf si elle a arrêté elle-même.</summary>
    private static Fiche? Renoncer(string message, bool voulu)
    {
        if (voulu) Messages.Afficher(message, "erreur");
        return null;
    }
}
`;
