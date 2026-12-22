/**
 * L'IA côté serveur sur Windows :
 * - « demander a ia "…" dans reponse » (simple, nommée, valeurs interpolées `{ d }`, `comme <donnee>`, `avec l'image …`) ;
 * - « classer … parmi […] dans … » ;
 * - « les N plus proches de … parmi <donnee> ».
 *
 * Aucun service n'est imposé : tout passe par `/auth/ia` et `/api/<route>/proches` du serveur Humalis,
 * avec la session Bearer (renouvelée sur 401) ou le jeton CSRF pour un visiteur, les droits, les plafonds
 * et les budgets du serveur.
 */
export const IA_SERVEUR_CS = String.raw`// Produit par Humalis : l'IA côté serveur (/auth/ia et /proches).
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Text;
using System.Threading;
using System.Threading.Tasks;

namespace Humalis;

public static class IaServeur
{
    private static readonly HttpClient http = new(new HttpClientHandler { UseCookies = false, AllowAutoRedirect = false }) { Timeout = TimeSpan.FromSeconds(300) };
    private static string? jetonCsrf;
    private static readonly HashSet<string> TypesImage = new(StringComparer.OrdinalIgnoreCase) { "image/jpeg", "image/png", "image/webp", "image/gif" };

    private static void RetenirCsrf(HttpResponseMessage reponse)
    {
        if (!reponse.Headers.TryGetValues("Set-Cookie", out var cookies)) return;
        foreach (var cookie in cookies)
        {
            var debut = cookie.IndexOf("astratra_csrf=", StringComparison.Ordinal);
            if (debut < 0) continue;
            var valeur = new string(cookie[(debut + 14)..].TakeWhile(c => c != ';' && c != ',').ToArray());
            if (valeur.Length > 0) jetonCsrf = valeur;
        }
    }

    private static async Task<HttpRequestMessage> PreparerPostSse(string chemin, Fiche envoi)
    {
        var adresse = Serveur.Base + (chemin.StartsWith('/') ? chemin : "/" + chemin);
        var r = new HttpRequestMessage(HttpMethod.Post, adresse);
        r.Headers.TryAddWithoutValidation("Accept", "text/event-stream");
        r.Headers.TryAddWithoutValidation("x-humalis-mobile", "1");
        if (Session.Jeton is { } jeton)
        {
            r.Headers.TryAddWithoutValidation("Authorization", "Bearer " + jeton);
        }
        else
        {
            if (jetonCsrf is null)
            {
                try
                {
                    using var amorce = new HttpRequestMessage(HttpMethod.Get, Serveur.Base + "/auth/me");
                    amorce.Headers.TryAddWithoutValidation("x-humalis-mobile", "1");
                    using var premiere = await http.SendAsync(amorce);
                    RetenirCsrf(premiere);
                }
                catch (Exception) { }
            }
            if (jetonCsrf is not null)
            {
                r.Headers.TryAddWithoutValidation("Cookie", "astratra_csrf=" + jetonCsrf);
                r.Headers.TryAddWithoutValidation("x-csrf-token", jetonCsrf);
            }
        }
        r.Content = new StringContent(V.EnJson(envoi), Encoding.UTF8, "application/json");
        return r;
    }

    private static ErreurHumalis RefusHttp(string corps, int code)
    {
        var texte = V.T(V.Champ(V.LireJson(corps), "erreur"));
        if (texte.Length > 0)
        {
            texte = V.AvecMajuscule(texte);
            return new ErreurHumalis(texte.EndsWith('.') ? texte : texte + ".");
        }
        return code switch
        {
            401 => new ErreurHumalis("Connectez-vous pour continuer.", statut: 401),
            403 => new ErreurHumalis("Vous n'avez pas le droit d'utiliser cette IA.", statut: 403),
            429 => new ErreurHumalis("Trop de questions pour le moment. Patientez un instant, puis réessayez.", statut: 429),
            _ => new ErreurHumalis(Serveur.PasDeReponse),
        };
    }

    /// <summary>« demander a ia » : la réponse arrive au fil de l'eau ; « ia », une IA nommée du serveur.</summary>
    public static async Task DemanderOuEchouer(string question, string? ia, Action<string> recevoir, CancellationToken annulation = default)
    {
        var envoi = V.FicheDe(("question", question));
        if (ia is not null) envoi["ia"] = ia;
        await FluxIa(envoi, lue =>
        {
            var morceau = V.T(V.Champ(lue, "t"));
            if (morceau.Length > 0) recevoir(morceau);
        }, annulation);
    }

    public static async Task Demander(string question, string? ia, Action<string> recevoir)
    {
        try { await DemanderOuEchouer(question, ia, recevoir); }
        catch (ErreurHumalis e) { Messages.Afficher(e.Message, "erreur"); }
    }

    /// <summary>
    /// Les outils IA (« comme demande », « avec l'image photo », « classer … parmi […] », valeurs interpolées) :
    /// une fiche ou étiquette vérifiée par le serveur arrive d'un coup ({ v }) ; un texte arrive au fil de l'eau, rassemblé.
    /// </summary>
    public static async Task DemanderAvecOuEchouer(Fiche envoi, Action<object?> recevoir, CancellationToken annulation = default)
    {
        var texte = "";
        await FluxIa(envoi, lue =>
        {
            if (lue is Fiche f && f.TryGetValue("v", out var v))
            {
                recevoir(v);
                return;
            }
            var morceau = V.T(V.Champ(lue, "t"));
            if (morceau.Length > 0)
            {
                texte += morceau;
                recevoir(texte);
            }
        }, annulation);
    }

    public static async Task DemanderAvec(Fiche envoi, Action<object?> recevoir)
    {
        try { await DemanderAvecOuEchouer(envoi, recevoir); }
        catch (ErreurHumalis e) { Messages.Afficher(e.Message, "erreur"); }
    }

    private static async Task FluxIa(Fiche envoi, Action<object?> surMessage, CancellationToken annulation)
    {
        HttpResponseMessage reponse;
        try
        {
            using var req = await PreparerPostSse("/auth/ia", envoi);
            reponse = await http.SendAsync(req, HttpCompletionOption.ResponseHeadersRead, annulation);
            if (reponse.StatusCode == HttpStatusCode.Unauthorized && await Session.JetonNeuf(req.Headers.Authorization?.ToString()) is not null)
            {
                reponse.Dispose();
                using var req2 = await PreparerPostSse("/auth/ia", envoi);
                reponse = await http.SendAsync(req2, HttpCompletionOption.ResponseHeadersRead, annulation);
            }
        }
        catch (OperationCanceledException) { throw; }
        catch (Exception) { throw new ErreurHumalis("Pas de connexion au serveur. Vérifiez le réseau, puis réessayez.", sansReseau: true); }

        using (reponse)
        {
            RetenirCsrf(reponse);
            var code = (int)reponse.StatusCode;
            if (code < 200 || code >= 300)
            {
                // Le début du refus suffit pour son message : un corps démesuré n'est pas gardé.
                var corps = await CorpsBorneHumalis.Lire(reponse, annulation: annulation);
                throw RefusHttp(corps, code);
            }
            try
            {
                await using var flux = await reponse.Content.ReadAsStreamAsync(annulation);
                // Jamais plus de 8 Mio en mémoire, ni pour une ligne ni pour le flux : une ligne sans fin ne s'attend pas.
                var lignes = new LignesBorneesHumalis(flux);
                while (await lignes.Suivante(annulation) is { } ligne)
                {
                    if (!ligne.StartsWith("data: ", StringComparison.Ordinal)) continue;
                    var brut = ligne[6..];
                    if (brut == "[DONE]") continue;
                    var lue = V.LireJson(brut);
                    var erreur = V.T(V.Champ(lue, "erreur"));
                    if (erreur.Length > 0) throw new ErreurHumalis(erreur);
                    surMessage(lue);
                }
                if (lignes.TropLong) throw new ErreurHumalis("La réponse était trop longue : elle a été coupée.");
            }
            catch (ErreurHumalis) { throw; }
            catch (OperationCanceledException) { throw; }
            catch (Exception) { throw new ErreurHumalis(Serveur.PasDeReponse); }
        }
    }

    /// <summary>
    /// Une image jointe (« avec l'image photo ») : fichier choisi, adresse data:;base64, ou chemin local ;
    /// 5 Mo au plus, JPEG, PNG, WebP ou GIF. Le serveur revérifie ses octets.
    /// </summary>
    private const long TailleMaxImage = 5 * 1024 * 1024;

    /// <summary>
    /// Les octets d'une image désignée par un chemin, par la règle commune des chemins : un fichier choisi par la personne
    /// s'ouvre où qu'il soit ; un chemin venu d'ailleurs (une fiche du serveur, un texte) ne mène ni à un partage réseau, ni à
    /// un périphérique, ni hors du projet. Trop grosse, elle est refusée sans être lue.
    /// </summary>
    private static byte[]? OctetsDuFichier(string chemin)
    {
        try
        {
            var sur = Chemins.DUneFiche(chemin);
            if (!File.Exists(sur)) return null;
            if (new FileInfo(sur).Length > TailleMaxImage) throw new ErreurHumalis("L'image dépasse 5 Mo.");
            return File.ReadAllBytes(sur);
        }
        catch (ErreurHumalis) { throw; }
        catch (Exception) { return null; }
    }

    public static Fiche ImageIa(object? valeur)
    {
        byte[]? octets = null;
        var type = "";
        if (valeur is Fiche fiche && V.Champ(fiche, "chemin") is string chemin)
        {
            octets = OctetsDuFichier(chemin);
            type = V.T(V.Champ(fiche, "mime"));
        }
        else if (V.T(valeur) is { Length: > 0 } texte)
        {
            if (texte.StartsWith("data:", StringComparison.OrdinalIgnoreCase))
            {
                var virgule = texte.IndexOf(',');
                if (virgule > 5)
                {
                    var entete = texte[5..virgule];
                    if (entete.EndsWith(";base64", StringComparison.OrdinalIgnoreCase))
                    {
                        type = entete[..^7].Trim();
                        try { octets = Convert.FromBase64String(texte[(virgule + 1)..]); } catch (Exception) { octets = null; }
                    }
                }
            }
            else if (OctetsDuFichier(texte) is { } lus)
            {
                octets = lus;
                var ext = Path.GetExtension(texte).ToLowerInvariant();
                type = ext switch { ".png" => "image/png", ".webp" => "image/webp", ".gif" => "image/gif", ".jpg" or ".jpeg" => "image/jpeg", _ => "" };
            }
        }
        if (octets is null || octets.Length == 0) throw new ErreurHumalis("Aucune image à joindre.");
        if (!TypesImage.Contains(type)) throw new ErreurHumalis("L'image doit être une image JPEG, PNG, WebP ou GIF.");
        if (octets.Length > TailleMaxImage) throw new ErreurHumalis("L'image dépasse 5 Mo.");
        return V.FicheDe(("type", type), ("donnees", Convert.ToBase64String(octets)));
    }

    /// <summary>« calcul proches = les 5 plus proches de … parmi article » : les fiches les plus proches, lues sur le serveur.</summary>
    public static async Task<object?> Proches(string adresse, string texte, int nombre)
    {
        var cherche = (texte ?? "").Trim();
        if (cherche.Length == 0) return new Liste();
        var (ok, valeur) = await Serveur.Lire(adresse + "/proches", filtres: new (string, object?)[] { ("texte", cherche), ("nombre", (double)nombre) });
        return ok && valeur is not null ? valeur : new Liste();
    }
}
`;
