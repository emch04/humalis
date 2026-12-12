/**
 * Le téléchargement borné des modèles sur Windows (`Humalis/TelechargementBorne.cs`), partagé par les modèles d'IA
 * de l'appareil (IA5, `IaAppareil.cs`) et le modèle de transcription (IA7, `Parole.cs`).
 *
 * Parade des défauts IA9 D5 et D7 :
 * - `HttpCompletionOption.ResponseHeadersRead` + `AllowAutoRedirect = false` : chaque redirection (5 au plus) est
 *   vérifiée par `estSure` avant d'être suivie ;
 * - taille maximale vérifiée sur `Content-Length` avant toute écriture, puis sur chaque bloc de 64 Ko reçu ;
 * - empreinte SHA-256 calculée à la volée (`IncrementalHash`), transfert tronqué refusé ;
 * - tout fichier `.part` est effacé en cas de refus ou d'échec, et renommé sans copie (`File.Move`) une fois vérifié.
 */

export const NOM_TELECHARGEMENT_CS = 'Humalis/TelechargementBorne.cs';

export const TELECHARGEMENT_BORNE_CS = String.raw`// Produit par Humalis : le téléchargement borné des modèles (IA5, IA7, parades D5 et D7).
using System;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Security.Cryptography;
using System.Threading;
using System.Threading.Tasks;

namespace Humalis;

public enum CodeRefusTelechargement
{
    TropGrand,
    Interrompu,
    Redirection,
    Statut,
    Reseau,
}

public sealed class RefusTelechargementHumalis : Exception
{
    public CodeRefusTelechargement Code { get; }
    public int StatutHttp { get; }

    public RefusTelechargementHumalis(CodeRefusTelechargement code, int statutHttp = 0)
        : base(code.ToString())
    {
        Code = code;
        StatutHttp = statutHttp;
    }
}

public static class TelechargementBorneHumalis
{
    private const int MaxRedirections = 5;
    private static readonly System.Collections.Concurrent.ConcurrentDictionary<string, SemaphoreSlim> Verrous = new(StringComparer.Ordinal);

    /// <summary>
    /// Un seul téléchargement à la fois par modèle : sans cela, une seconde demande se dispute le fichier partiel de la
    /// première, échoue, puis efface le modèle qu'elle venait de vérifier. Elle attend, et trouve le modèle rangé.
    /// </summary>
    public static async Task<T> UnParCle<T>(string cle, Func<Task<T>> action)
    {
        var verrou = Verrous.GetOrAdd(cle, _ => new SemaphoreSlim(1, 1));
        await verrou.WaitAsync();
        try { return await action(); }
        finally { verrou.Release(); }
    }
    private static readonly HttpClient Http = new(new HttpClientHandler { UseCookies = false, AllowAutoRedirect = false })
    {
        Timeout = TimeSpan.FromMinutes(30),
    };

    /// <summary>
    /// Télécharge en flux vers « destination » : chaque morceau de 64 Ko est écrit et haché à son arrivée ; au-delà de
    /// « tailleMax » (annoncée ou reçue), le transfert est coupé et le fichier effacé. Une redirection vers une adresse
    /// qui n'est pas sûre est refusée. Rend l'empreinte SHA-256 (hexadécimal minuscule) et le nombre d'octets reçus.
    /// </summary>
    public static async Task<(string empreinte, long octets)> Telecharger(
        Uri url,
        string destination,
        long tailleMax,
        Func<Uri, bool> estSure,
        CancellationToken annulation = default)
    {
        try { if (File.Exists(destination)) File.Delete(destination); } catch (Exception) { }
        var parent = Path.GetDirectoryName(destination);
        if (!string.IsNullOrEmpty(parent)) Directory.CreateDirectory(parent);

        try
        {
            var courante = url;
            HttpResponseMessage? reponse = null;
            for (var saut = 0; saut <= MaxRedirections; saut++)
            {
                if (!estSure(courante)) throw new RefusTelechargementHumalis(CodeRefusTelechargement.Redirection);
                HttpResponseMessage r;
                try
                {
                    using var req = new HttpRequestMessage(HttpMethod.Get, courante);
                    r = await Http.SendAsync(req, HttpCompletionOption.ResponseHeadersRead, annulation);
                }
                catch (OperationCanceledException) { throw new RefusTelechargementHumalis(CodeRefusTelechargement.Interrompu); }
                catch (Exception) { throw new RefusTelechargementHumalis(CodeRefusTelechargement.Reseau); }

                var code = (int)r.StatusCode;
                if (code is >= 300 and < 400)
                {
                    var cible = r.Headers.Location;
                    r.Dispose();
                    if (cible is null || saut == MaxRedirections) throw new RefusTelechargementHumalis(CodeRefusTelechargement.Redirection);
                    var suivante = cible.IsAbsoluteUri ? cible : new Uri(courante, cible);
                    if (!estSure(suivante)) throw new RefusTelechargementHumalis(CodeRefusTelechargement.Redirection);
                    courante = suivante;
                    continue;
                }
                reponse = r;
                break;
            }

            if (reponse is null) throw new RefusTelechargementHumalis(CodeRefusTelechargement.Redirection);
            using (reponse)
            {
                var code = (int)reponse.StatusCode;
                if (code is < 200 or >= 300) throw new RefusTelechargementHumalis(CodeRefusTelechargement.Statut, code);
                var attendus = reponse.Content.Headers.ContentLength ?? -1L;
                if (attendus > tailleMax) throw new RefusTelechargementHumalis(CodeRefusTelechargement.TropGrand);

                using var hachage = IncrementalHash.CreateHash(HashAlgorithmName.SHA256);
                long recus = 0;
                var tampon = new byte[64 * 1024];

                try
                {
                    await using var flux = await reponse.Content.ReadAsStreamAsync(annulation);
                    await using var sortie = new FileStream(destination, FileMode.Create, FileAccess.Write, FileShare.None, 64 * 1024, useAsync: true);
                    while (true)
                    {
                        var lu = await flux.ReadAsync(tampon, 0, tampon.Length, annulation);
                        if (lu == 0) break;
                        recus += lu;
                        if (recus > tailleMax) throw new RefusTelechargementHumalis(CodeRefusTelechargement.TropGrand);
                        hachage.AppendData(tampon, 0, lu);
                        await sortie.WriteAsync(tampon, 0, lu, annulation);
                    }
                    await sortie.FlushAsync(annulation);
                }
                catch (RefusTelechargementHumalis) { throw; }
                catch (OperationCanceledException) { throw new RefusTelechargementHumalis(CodeRefusTelechargement.Interrompu); }
                catch (Exception) { throw new RefusTelechargementHumalis(CodeRefusTelechargement.Reseau); }

                if (attendus > 0 && recus != attendus) throw new RefusTelechargementHumalis(CodeRefusTelechargement.Interrompu);
                var empreinte = Convert.ToHexString(hachage.GetHashAndReset()).ToLowerInvariant();
                return (empreinte, recus);
            }
        }
        catch
        {
            try { if (File.Exists(destination)) File.Delete(destination); } catch (Exception) { }
            throw;
        }
    }
}
`;
