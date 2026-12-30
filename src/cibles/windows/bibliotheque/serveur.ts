import { ADRESSES_AVEC_VALEURS_CS } from '../../commun/adresses.js';
import { NOMS_DE_CHAMPS_CS } from '../../commun/noms-de-champs.js';
import { REPONSES_CS } from '../../commun/reponses-source.js';
import { BINAIRE_SANS_REND_DEBUT, BINAIRE_SANS_REND_FIN, PAS_UNE_IMAGE, emploieRendSource } from '../../commun/medias-sources.js';
import type { Application } from '../../../ri/types.js';
import { messageCs } from '../noms.js';

/**
 * Le serveur Humalis et les API existantes, en C# : les mêmes règles que la cible Apple.
 * La session voyage par un jeton (gardé dans le coffre de Windows), renouvelé sur un refus 401 ;
 * un visiteur renvoie le jeton CSRF posé par le serveur avec ses envois.
 */
export const SERVEUR_CS = String.raw`// Produit par Humalis : les requêtes vers le serveur et les API, et la session.
using System;
using System.Collections.Generic;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Text;
using System.Threading.Tasks;

namespace Humalis;

/// <summary>Une API existante (« source "…" : »). Un jeton secret n'est jamais dans l'application.</summary>
public sealed record Source(string Nom, string Adresse, bool Session = false, string? Enveloppe = null, string? ErreurDans = null, (string nom, string valeur)[]? Entetes = null, string? Jeton = null, string? PlaceJeton = null, int Essais = 0, double? Delai = null, NomsDeSource? Noms = null);

${NOMS_DE_CHAMPS_CS}

${REPONSES_CS}

${ADRESSES_AVEC_VALEURS_CS.trim()}

/// <summary>
/// La preuve récente : avant une action sensible, une API existante répond 403 { code: "preuve_recente_requise" }. La
/// personne confirme avec sa clé d'accès, une seule fois pour toutes les requêtes refusées ensemble, puis chacune repart
/// une fois. Le serveur reste seul juge de la durée : rien n'est gardé ici.
/// </summary>
public static class PreuveRecente
{
    /// <summary>La fenêtre de la clé d'accès (CompteSecurise.cs), branchée au lancement ; elle lève la raison d'un refus. Sans elle, le refus de l'API s'affiche tel quel.</summary>
    public static Func<Task>? Demander;

    /// <summary>Le nombre de preuves déjà données : une requête le note avant de partir.</summary>
    public static int Combien => System.Threading.Volatile.Read(ref combien);

    private static int combien;
    private static Task? enCours;
    private static readonly object verrou = new();

    public static bool Demandee(int code, string corps, Source? source) =>
        Demander is not null && source is { Session: true } && code == 403 && V.Champ(V.LireJson(corps), "code") is "preuve_recente_requise";

    /// <summary>Attend une preuve donnée après « depuis » ; lève la raison si la personne renonce.</summary>
    public static Task Assurer(int depuis)
    {
        // Des requêtes lancées ensemble peuvent revenir sur plusieurs fils : une seule ouvre la fenêtre. La demande en cours
        // se regarde d'abord : finie, elle a déjà augmenté le compte.
        lock (verrou)
        {
            if (enCours is { IsCompleted: false }) return enCours;
            if (Combien > depuis) return Task.CompletedTask;
            return enCours = Faire();
        }

        static async Task Faire()
        {
            await Demander!();
            System.Threading.Interlocked.Increment(ref combien);
        }
    }
}

public static partial class Serveur
{
    public const string PasDeReponse = "Le serveur n'a pas répondu. Réessayez dans un instant.";

    private static readonly HttpClient http = new(new HttpClientHandler { UseCookies = false, AllowAutoRedirect = false }) { Timeout = TimeSpan.FromSeconds(30) };

    /// <summary>La plus grande réponse gardée en mémoire : 128 Mio.</summary>
    private const long ReponseMaximale = 128L * 1024 * 1024;

    /// <summary>
    /// L'adresse du serveur : celle de la compilation. HUMALIS_SERVEUR la remplace seulement dans une construction de
    /// mise au point (Debug) : une application publiée n'envoie jamais ses jetons à une autre adresse.
    /// </summary>
#if DEBUG
    public static string Base => (Environment.GetEnvironmentVariable("HUMALIS_SERVEUR") ?? Configuration.Serveur).TrimEnd('/');
#else
    public static string Base => Configuration.Serveur.TrimEnd('/');
#endif

    private static string? jetonCsrf;

    /// <summary>Le jeton CSRF qu'une réponse pose, s'il y en a un.</summary>
    internal static string? LireCsrf(HttpResponseMessage reponse)
    {
        if (!reponse.Headers.TryGetValues("Set-Cookie", out var cookies)) return null;
        foreach (var cookie in cookies)
        {
            var debut = cookie.IndexOf("astratra_csrf=", StringComparison.Ordinal);
            if (debut < 0) continue;
            var valeur = new string(cookie[(debut + 14)..].TakeWhile(c => c != ';' && c != ',').ToArray());
            if (valeur.Length > 0) return valeur;
        }
        return null;
    }

    private static void RetenirCsrf(HttpResponseMessage reponse)
    {
        if (LireCsrf(reponse) is { } valeur) jetonCsrf = valeur;
    }

    private static Uri Adresse(string adresse, string? id, Source? source, IEnumerable<(string cle, object? valeur)>? filtres)
    {
        var sure = AdresseHumalis.Sure(adresse, id);
        var chemin = sure.StartsWith('/') ? sure : "/" + sure;
        var parametres = new List<string>();
        // Une valeur absente n'est pas envoyée : un filtre vide ne fait pas « ?categorie= ».
        foreach (var (cle, valeur) in filtres ?? Enumerable.Empty<(string, object?)>())
        {
            // Un nombre s'écrit pour une machine, sans espace ni virgule : 1000 et 3.5, jamais « 1 000 » ni « 3,5 ».
            var texte = valeur is double or float or int or long or decimal
                ? Convert.ToDouble(valeur, System.Globalization.CultureInfo.InvariantCulture) is var nombre && double.IsFinite(nombre) ? V.TexteNombreJs(nombre) : ""
                : V.T(valeur);
            if (texte.Length > 0) parametres.Add(Uri.EscapeDataString(cle) + "=" + Uri.EscapeDataString(texte));
        }
        if (source?.PlaceJeton is { } place && place.StartsWith("parametre:") && source.Jeton is { } jeton) parametres.Add(Uri.EscapeDataString(place[10..]) + "=" + Uri.EscapeDataString(jeton));
        var texteAdresse = (source?.Adresse ?? Base).TrimEnd('/') + chemin;
        if (parametres.Count > 0) texteAdresse += (texteAdresse.Contains('?') ? "&" : "?") + string.Join("&", parametres);
        return Uri.TryCreate(texteAdresse, UriKind.Absolute, out var uri) ? uri : throw new ErreurHumalis(PasDeReponse);
    }

    private static HttpRequestMessage Requete(Uri uri, string methode, Fiche? envoi, Source? source)
    {
        var r = new HttpRequestMessage(new HttpMethod(methode), uri);
        r.Headers.TryAddWithoutValidation("Accept", "application/json");
        if (source is null || source.Session) r.Headers.TryAddWithoutValidation("x-humalis-mobile", "1");
        foreach (var (nom, valeur) in source?.Entetes ?? Array.Empty<(string, string)>()) r.Headers.TryAddWithoutValidation(nom, valeur);
        // Les messages du serveur dans la langue de l'application, pas dans celle de Windows (sauf en-tête écrit par la source).
        if (!r.Headers.Contains("Accept-Language")) r.Headers.TryAddWithoutValidation("Accept-Language", Langues.Actuelle);
        if (source?.Jeton is { } jeton)
        {
            if (source.PlaceJeton == "autorisation") r.Headers.TryAddWithoutValidation("Authorization", "Bearer " + jeton);
            else if (source.PlaceJeton is { } place && place.StartsWith("entete:")) r.Headers.TryAddWithoutValidation(place[7..], jeton);
        }
        if (envoi is not null) r.Content = new StringContent(V.EnJson(source?.Noms?.Envoyes(envoi) ?? envoi), Encoding.UTF8, "application/json");
        return r;
    }

    /// <summary>Un appel brut, avec le jeton de session ; sur un 401, la session se renouvelle et l'appel repart une fois.</summary>
    private static async Task<(HttpResponseMessage reponse, string corps)> Lancer(Func<HttpRequestMessage> fabriquer, Source? source)
    {
        var avecSession = source is null || source.Session;
        // La requête garde le compte qui l'a envoyée, même quand elle repart après une coupure.
        var parti = avecSession ? Session.Jeton : null;
        async Task<HttpRequestMessage> Preparer()
        {
            var r = fabriquer();
            if (parti is { } jeton) r.Headers.TryAddWithoutValidation("Authorization", "Bearer " + jeton);
            else if (avecSession && r.Method != HttpMethod.Get)
            {
                // Un visiteur : le serveur demande le jeton CSRF qu'il a posé à la première lecture.
                if (jetonCsrf is null)
                {
                    try
                    {
                        using var amorce = new HttpRequestMessage(HttpMethod.Get, r.RequestUri);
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
            return r;
        }

        var essais = 0;
        while (true)
        {
            try
            {
                using var requete = await Preparer();
                var delai = source?.Delai is { } ms ? TimeSpan.FromMilliseconds(ms) : TimeSpan.FromSeconds(30);
                using var annulation = new System.Threading.CancellationTokenSource(delai);
                var reponse = await http.SendAsync(requete, HttpCompletionOption.ResponseHeadersRead, annulation.Token);
                // Seules les lectures sont rejouées : un envoi rejoué pourrait commander deux fois.
                if (requete.Method == HttpMethod.Get && essais < (source?.Essais ?? 0) && (int)reponse.StatusCode is 429 or 502 or 503 or 504)
                {
                    reponse.Dispose();
                    await Task.Delay(essais == 0 ? 500 : 1500);
                    essais++;
                    continue;
                }
                if (reponse.StatusCode == HttpStatusCode.Unauthorized && avecSession && await JetonNeuf(requete, reponse, source) is { } neuf)
                {
                    parti = neuf;
                    reponse.Dispose();
                    using var deuxieme = await Preparer();
                    annulation.CancelAfter(delai);
                    reponse = await http.SendAsync(deuxieme, HttpCompletionOption.ResponseHeadersRead, annulation.Token);
                }
                RetenirCsrf(reponse);
                // Le texte se lit comme avant (jeu de caractères annoncé, marque d'ordre), mais jamais plus que ce plafond en mémoire.
                try { await reponse.Content.LoadIntoBufferAsync(ReponseMaximale, annulation.Token); }
                catch (HttpRequestException e) when (e.HttpRequestError == HttpRequestError.ConfigurationLimitExceeded) { throw new ErreurHumalis("La réponse du serveur est trop volumineuse."); }
                return (reponse, await reponse.Content.ReadAsStringAsync(annulation.Token));
            }
            catch (ErreurHumalis) { throw; }
            catch (Exception)
            {
                if (essais < (source?.Essais ?? 0))
                {
                    await Task.Delay(essais == 0 ? 500 : 1500);
                    essais++;
                    continue;
                }
                throw new ErreurHumalis("Pas de connexion au serveur. Vérifiez le réseau, puis réessayez.", sansReseau: true);
            }
        }
    }

    /// <summary>Un appel brut, avec le même renouvellement de session que le reste : le statut et le corps lu.</summary>
    public static async Task<(int statut, object? corps)> Brut(string chemin, string methode = "GET", Fiche? envoi = null)
    {
        var uri = Adresse(chemin, null, null, null);
        var (reponse, corps) = await Lancer(() => Requete(uri, methode, envoi, null), null);
        return ((int)reponse.StatusCode, V.LireJson(corps));
    }

    private static object? Suivre(object? depart, string? chemin)
    {
        if (string.IsNullOrEmpty(chemin)) return depart;
        return chemin.Split('.').Aggregate(depart, (v, cle) => V.Champ(v, cle));
    }

    /// <summary>Un nom de fichier sûr : ni dossier, ni caractère qu'un système refuse, ni nom vide (comme sur le web).</summary>
    public static string NomDeFichierSur(string nom)
    {
        var propre = new string(nom.Normalize(System.Text.NormalizationForm.FormC).Where(c => c >= 0x20 && c != 0x7f).ToArray());
        propre = System.Text.RegularExpressions.Regex.Replace(propre, "[\\/:*?\"<>|]+", "-");
        propre = System.Text.RegularExpressions.Regex.Replace(propre, "-{2,}", "-");
        propre = System.Text.RegularExpressions.Regex.Replace(propre, "^[\\s.-]+|[\\s.-]+$", "");
        if (propre.Length > 150) propre = propre[..150];
        return propre.Length == 0 ? "telechargement" : propre;
    }

    /// <summary>
    /// « telecharger "…" de la source "…" dans le fichier "…" » : la réponse est lue en flux vers le fichier que la personne
    /// choisit, jamais en mémoire. Une preuve récente demandée fait confirmer la personne, puis repartir une seule fois ; un refus
    /// n'ouvre pas de fenêtre, et une coupure en route efface le fichier commencé.
    /// </summary>
    /// <summary>Faux si la personne renonce à enregistrer : la suite de l'événement ne s'exécute pas.</summary>
    public static async Task<bool> TelechargerDeLaSource(string adresse, Source source, string nom, Func<string, string?> choisirChemin)
    {
        var uri = Adresse(adresse, null, source, null);
        var session = Session.Fins;
        var depuis = PreuveRecente.Combien;
        var reponse = await EnFlux(uri, source);
        if (session != Session.Fins) { reponse.Dispose(); Session.VerifierEncoreLa(session); }
        if (!reponse.IsSuccessStatusCode)
        {
            var corps = await reponse.Content.ReadAsStringAsync();
            var code = (int)reponse.StatusCode;
            reponse.Dispose();
            if (!PreuveRecente.Demandee(code, corps, source)) throw await RefusDe(corps, code, source);
            await PreuveRecente.Assurer(depuis);
            reponse = await EnFlux(uri, source);
            if (!reponse.IsSuccessStatusCode)
            {
                corps = await reponse.Content.ReadAsStringAsync();
                code = (int)reponse.StatusCode;
                reponse.Dispose();
                throw await RefusDe(corps, code, source);
            }
        }
        using (reponse)
        {
            // La personne choisit où l'enregistrer ; si elle renonce, rien n'est écrit.
            if (choisirChemin(NomDeFichierSur(nom)) is not { } chemin) return false;
            try
            {
                await using var entree = await reponse.Content.ReadAsStreamAsync();
                await using var sortie = System.IO.File.Create(chemin);
                await entree.CopyToAsync(sortie);
                Session.VerifierEncoreLa(session);
                return true;
            }
            catch (Exception e)
            {
                try { System.IO.File.Delete(chemin); } catch (Exception) { }
                if (e is OperationCanceledException && session != Session.Fins) throw;
                throw new ErreurHumalis(PasDeReponse, sansReseau: true);
            }
        }
    }

    /// <summary>La réponse dès ses en-têtes : le corps reste à lire, par morceaux.</summary>
    private static async Task<HttpResponseMessage> EnFlux(Uri uri, Source source)
    {
        var requete = Requete(uri, "GET", null, source);
        if (source.Session && Session.Jeton is { } jeton) requete.Headers.TryAddWithoutValidation("Authorization", "Bearer " + jeton);
        try { return await http.SendAsync(requete, HttpCompletionOption.ResponseHeadersRead); }
        catch (Exception) { throw new ErreurHumalis(PasDeReponse, sansReseau: true); }
    }

    private static ErreurHumalis Refus(string corps, int code, Source? source) => new(RaisonDuRefus(corps, code, source), statut: code);

    private static string RaisonDuRefus(string corps, int code, Source? source)
    {
        if (source is not null && code == 429) return "Trop de demandes en peu de temps. Patientez un moment, puis réessayez.";
        if (source is not null && code == 401) return "Connectez-vous pour continuer.";
        var texte = V.T(Suivre(V.LireJson(corps), source?.ErreurDans ?? "erreur"));
        if (source is not null && code == 404 && texte.Length == 0) return "Ce que vous cherchez n'existe pas.";
        // Un 503 porte une phrase écrite pour la personne (une pause, un plafond) ; le texte des autres 5xx est un détail interne.
        if (texte.Length == 0 || (source is not null && code >= 500 && code != 503)) return PasDeReponse;
        texte = V.AvecMajuscule(texte);
        return texte.EndsWith('.') ? texte : texte + ".";
    }

    /// <summary>
    /// Le refus d'une source. Un 401 ne dit pas toujours que la session est finie : elle se relit une fois, et si elle est
    /// toujours ouverte, l'API refuse autre chose (un mot de passe actuel faux) et sa phrase le dit.
    /// </summary>
    internal static async Task<ErreurHumalis> RefusDe(string corps, int code, Source? source)
    {
        if (code == 401 && source is { Session: true })
        {
            if (RefusSessionOuverte(corps, source) is { } erreur && await SessionOuverte(source)) return erreur;
        }
        return Refus(corps, code, source);
    }

    /// <summary>Ce que l'API dit d'un 401 quand la session est ouverte ; rien sans phrase d'elle.</summary>
    private static ErreurHumalis? RefusSessionOuverte(string corps, Source source)
    {
        var texte = source.ErreurDans is { } chemin ? V.T(Suivre(V.LireJson(corps), chemin)) : "";
        return texte.Length == 0 ? null : new ErreurHumalis(V.AvecMajuscule(texte) + (texte.EndsWith('.') ? "" : "."), statut: 401);
    }

    /// <summary>
    /// Après un 401 : le jeton neuf avec lequel la requête peut repartir. Quand la session de l'API est toujours ouverte, le 401
    /// est sa réponse (un mot de passe actuel faux) : elle est levée tout de suite, et un envoi ne part jamais deux fois.
    /// Une requête garde le compte qui l'a envoyée : sans jeton au départ, ou quand le compte a changé, elle ne repart pas.
    /// </summary>
    private static async Task<string?> JetonNeuf(HttpRequestMessage envoyee, HttpResponseMessage reponse, Source? source)
    {
        var parti = envoyee.Headers.Authorization?.ToString();
        if (source is { Session: true } && parti is not null && parti == "Bearer " + Session.Jeton && await SessionOuverte(source))
        {
            var corps = await CorpsDuRefus(reponse);
            throw RefusSessionOuverte(corps, source) ?? Refus(corps, 401, source);
        }
        return await Session.JetonNeuf(parti);
    }

    /// <summary>Le corps d'un refus ; rien s'il n'arrive pas ou s'il est démesuré.</summary>
    private static async Task<string> CorpsDuRefus(HttpResponseMessage reponse)
    {
        try
        {
            await reponse.Content.LoadIntoBufferAsync(1_048_576);
            return await reponse.Content.ReadAsStringAsync();
        }
        catch (Exception) { return ""; }
    }

    private static readonly Dictionary<string, Task<bool>> relectures = new();

    /// <summary>La session de cette API est-elle toujours ouverte ? Des refus arrivés ensemble partagent une seule relecture.</summary>
    private static async Task<bool> SessionOuverte(Source source)
    {
        Task<bool>? relecture;
        lock (relectures)
        {
            if (!relectures.TryGetValue(source.Adresse, out relecture) || relecture.IsCompleted) relectures[source.Adresse] = relecture = RelireLaSession(source);
        }
        return await relecture;
    }

    /// <summary>Une coupure ne prouve pas que la session est ouverte.</summary>
    private static async Task<bool> RelireLaSession(Source source)
    {
        if (Session.Jeton is not { } jeton) return false;
        try
        {
            using var requete = Requete(Adresse("/auth/me", null, source, null), "GET", null, source);
            requete.Headers.TryAddWithoutValidation("Authorization", "Bearer " + jeton);
            using var reponse = await http.SendAsync(requete);
            return reponse.IsSuccessStatusCode && V.T(V.Champ(V.Champ(V.LireJson(await reponse.Content.ReadAsStringAsync()), "data"), "id")).Length > 0;
        }
        catch (Exception) { return false; }
    }

    /// <summary>Un appel qui lève son erreur ; null pour une réponse vide ou un élément qui n'existe plus.</summary>
    public static async Task<object?> Appel(string adresse, string? methode = null, Fiche? envoi = null, string? id = null, Source? source = null, IEnumerable<(string, object?)>? filtres = null, string? dans = null, EtatRequete? suivi = null, bool sansReponse = false)
    {
        suivi?.Changer("chargement");
        try
        {
            var verbe = methode ?? (envoi is not null ? "POST" : "GET");
            // Sans identifiant (une page pas encore remplie), il n'y a rien à lire : la valeur actuelle reste.
            if (source is null && verbe == "GET" && id is "")
            {
                suivi?.Changer("introuvable");
                return null;
            }
            // Une valeur hors de ses limites n'est pas envoyée : la raison s'affiche comme un refus du serveur.
            if (source is null && envoi is not null && Limites.Faute(adresse, verbe, id, envoi) is string faute) throw new ErreurHumalis(faute);
            var uri = Adresse(adresse, id, source, filtres);
            var depuis = PreuveRecente.Combien;
            var (reponse, corps) = await Lancer(() => Requete(uri, verbe, envoi, source), source);
            if (PreuveRecente.Demandee((int)reponse.StatusCode, corps, source))
            {
                await PreuveRecente.Assurer(depuis);
                (reponse, corps) = await Lancer(() => Requete(uri, verbe, envoi, source), source);
            }
            var code = (int)reponse.StatusCode;
            if (code == 404 && verbe == "GET" && source is null)
            {
                suivi?.Changer("introuvable");
                return null;
            }
            if (code == 401 && source is null) throw new ErreurHumalis("Connectez-vous pour continuer.", statut: 401);
            if (code < 200 || code >= 300)
            {
                var erreur = await RefusDe(corps, code, source);
                if (code == 404 && suivi is not null)
                {
                    suivi.Changer("introuvable", erreur.Message);
                    return null;
                }
                throw erreur;
            }
            // Une réponse qu'aucune variable n'attend n'est pas lue ; celle d'une API qui ne se lit pas est une erreur.
            var vide = string.IsNullOrWhiteSpace(corps) || sansReponse;
            var lue = vide ? null : source is null ? V.LireJson(corps) : ReponseHumalis.Lire(corps, source.Enveloppe);
            if (lue is not null && reponse.Headers.CacheControl?.NoStore == true) ValeursReservees.Noter(lue);
            suivi?.Changer("repos");
            if (vide) return null;
            var recue = Suivre(lue, dans);
            return source?.Noms is { } noms ? noms.Recus(recue) : recue;
        }
        catch (ErreurHumalis e)
        {
            suivi?.Changer("erreur", e.Message);
            throw;
        }
    }

    /// <summary>Une lecture : refusée, le message s'affiche (sauf si la page montre elle-même l'erreur) ; « ok » dit si la valeur est arrivée.</summary>
    public static async Task<(bool ok, object? valeur)> Lire(string adresse, Fiche? envoi = null, string? id = null, Source? source = null, IEnumerable<(string, object?)>? filtres = null, string? dans = null, EtatRequete? suivi = null, bool horsLigne = false)
    {
        try
        {
            var valeur = await Appel(adresse, null, envoi, id, source, filtres, dans, suivi);
            return (true, valeur);
        }
        catch (ErreurHumalis e)
        {
            if (suivi is null && !(horsLigne && e.SansReseau)) Messages.Afficher(e.Message, "erreur");
            return (false, null);
        }
    }

    /// <summary>Un envoi : refusé, le message s'affiche ; vrai s'il a réussi.</summary>
    public static async Task<bool> Reussi(string adresse, string? methode = null, Fiche? envoi = null, string? id = null, Source? source = null, IEnumerable<(string, object?)>? filtres = null, string? dans = null)
    {
        try
        {
            await Appel(adresse, methode, envoi, id, source, filtres, dans, sansReponse: true);
            return true;
        }
        catch (ErreurHumalis e)
        {
            Messages.Afficher(e.Message, "erreur");
            return false;
        }
    }

    /// <summary>L'identifiant d'une donnée, pour la modifier ou la supprimer.</summary>
    public static string Identifiant(object? objet) => V.T(V.Champ(objet, "id"));

    private static bool paiementOuvert;

    /// <summary>
    /// « payer total pour r » : le serveur prépare le paiement (le montant est relu chez lui), la page
    /// du service de paiement s'ouvre dans le navigateur. Au retour dans l'application, la page relit ses
    /// données (voir RetourDePaiement) : la fiche payée apparaît quand le webhook signé l'a confirmée.
    /// </summary>
    public static async Task PayerOuEchouer(string adresse, string id)
    {
        var reponse = await Appel(adresse, "POST", V.FicheDe(("retour", "/")), id);
        var url = V.T(V.Champ(reponse, "url"));
        // Seulement une page de paiement en https (ou un serveur de cette machine pendant le développement).
        if (!Uri.TryCreate(url, UriKind.Absolute, out var uri) || (uri.Scheme != "https" && !(uri.Scheme == "http" && uri.Host is "localhost" or "127.0.0.1")))
            throw new ErreurHumalis("Le paiement n'a pas pu s'ouvrir.");
        paiementOuvert = true;
        await UI.OuvrirExterne(url);
    }

    public static async Task<bool> Payer(string adresse, string id)
    {
        try
        {
            await PayerOuEchouer(adresse, id);
            return true;
        }
        catch (ErreurHumalis e)
        {
            Messages.Afficher(e.Message, "erreur");
            return false;
        }
    }

    /// <summary>Vrai une fois, au premier retour dans l'application après l'ouverture d'un paiement.</summary>
    public static bool RetourDePaiement()
    {
        if (!paiementOuvert) return false;
        paiementOuvert = false;
        return true;
    }
}

/// <summary>Les textes venus d'une réponse que le serveur réserve (« Cache-Control: no-store ») : une clé, un code. En mémoire seulement, et pour cette session.</summary>
public static class ValeursReservees
{
    private static readonly List<string> textes = new();
    public static void Noter(object? v)
    {
        if (v is string t) { if (t.Length >= 8 && !textes.Contains(t)) { textes.Add(t); if (textes.Count > 300) textes.RemoveAt(0); } }
        else if (v is Fiche f) foreach (var x in f.Values) Noter(x);
        else if (v is System.Collections.IEnumerable l) foreach (var x in l) Noter(x);
    }
    public static bool Contient(string texte) => textes.Exists(texte.Contains);
    public static void Oublier() => textes.Clear();
}

/// <summary>Qui est connecté : toujours lu sur /auth/me du serveur, jamais deviné par l'application.</summary>
public static class Session
{
    private const string CleJeton = "humalis.jeton";
    private const string CleRenouvellement = "humalis.renouvellement";
    private const string ClePersonne = "humalis.personne";
    // « appareils de confiance » : le secret de cet appareil, et le compte à qui il sert. Il reste après une déconnexion.
    private const string CleAppareil = "humalis.appareil";
    private const string CleCompteAppareil = "humalis.appareil.compte";

    private static readonly Signal personne = new();
    private static readonly Signal recue = new(false);
    private static Task? demande;
    private static Task<bool>? renouvellement;
    /// <summary>Vrai tant que le serveur n'a pas pu dire si la session est toujours ouverte.</summary>
    private static bool coupee;
    private static Task? reessai;
    /// <summary>Change à chaque session ouverte ou fermée : une réponse demandée avant ne parle plus de celle-ci.</summary>
    private static int ouverture;
    private static readonly HttpClient http = new(new HttpClientHandler { UseCookies = false, AllowAutoRedirect = false }) { Timeout = TimeSpan.FromSeconds(30), MaxResponseContentBufferSize = 8_388_608 };

    public static string? Jeton => Coffre.Lire(CleJeton);

    private static void Demander() => demande ??= Premiere();

    private static async Task Premiere()
    {
        if (Coffre.Lire(CleAdieux) is not null) _ = FinirLesAdieux(tout: true);
        var lecture = Relire();
        // Quelqu'un est connu : un serveur muet ne retient pas la page plus de trois secondes. Sa réponse compte dès qu'elle arrive.
        if (PersonneConnue() is not null)
        {
            await Task.WhenAny(lecture, Task.Delay(TimeSpan.FromSeconds(3)));
            if (!V.B(recue.Valeur) && PersonneConnue() is { } gardee)
            {
                personne.Ecrire(gardee);
                recue.Ecrire(true);
            }
        }
        if (!V.B(recue.Valeur)) await lecture;
    }

    public static async Task Attendre()
    {
        Demander();
        if (demande is not null) await demande;
    }

    public static bool Pret { get { Demander(); return V.B(recue.Lire()); } }
    public static bool Connecte { get { Demander(); return personne.Lire() is Fiche; } }
    /// <summary>L'identifiant du compte connecté ; null s'il n'y a personne.</summary>
    public static string? IdCompte { get { Demander(); return personne.Lire() is Fiche f ? V.T(V.Champ(f, "id")) : null; } }
    public static bool Admin { get { Demander(); return V.T(V.Champ(personne.Lire(), "role")) == "admin"; } }

    /// <summary>« si utilisateur est gerant » : un admin passe toujours.</summary>
    public static bool ARole(params string[] roles)
    {
        Demander();
        var role = V.T(V.Champ(personne.Lire(), "role"));
        return role.Length > 0 && (role == "admin" || roles.Contains(role));
    }

    /// <summary>« connecte », « admin » ou « role:a,b ».</summary>
    public static bool Autorise(string qui) => qui switch
    {
        "connecte" => Connecte,
        "admin" => Admin,
        _ when qui.StartsWith("role:") => ARole(qui[5..].Split(',')),
        _ => true,
    };

    private static HttpRequestMessage Requete(string chemin, HttpMethod methode, Fiche? corps = null)
    {
        var r = new HttpRequestMessage(methode, Serveur.Base + chemin);
        r.Headers.TryAddWithoutValidation("x-humalis-mobile", "1");
        r.Headers.TryAddWithoutValidation("Accept", "application/json");
        r.Headers.TryAddWithoutValidation("Accept-Language", Langues.Actuelle);
        if (Jeton is { } jeton) r.Headers.TryAddWithoutValidation("Authorization", "Bearer " + jeton);
        if (corps is not null) r.Content = new StringContent(V.EnJson(corps), Encoding.UTF8, "application/json");
        return r;
    }

    /// <summary>Les jetons courts que cette session a eus avant le sien : une requête partie avec l'un d'eux lui appartient encore.</summary>
    private static string[] anciensJetons = Array.Empty<string>();

    /// <summary>Vrai si cette session (et pas celle d'un autre compte, ouverte depuis) a envoyé la requête.</summary>
    internal static bool AEnvoye(string? autorisation) =>
        autorisation is not null && Jeton is { } jeton && (autorisation == "Bearer " + jeton || anciensJetons.Any(j => autorisation == "Bearer " + j));

    /// <summary>Après un 401 : le jeton avec lequel la requête partie avec « autorisation » peut repartir, renouvelé s'il le faut ; rien si le compte a changé.</summary>
    internal static async Task<string?> JetonNeuf(string? autorisation)
    {
        if (!AEnvoye(autorisation)) return null;
        // Une autre requête vient de renouveler la session.
        if (autorisation != "Bearer " + Jeton) return Jeton;
        return await Renouveler() && AEnvoye(autorisation) ? Jeton : null;
    }

    /// <summary>Les réponses reçues peu à peu avec cette session : elles se ferment avec elle.</summary>
    internal static Action? FermerLesReponses { get; set; }

    private static void Garder(object? corps)
    {
        if (V.Champ(corps, "token") is string jeton)
        {
            if (Jeton is { } avant && avant != jeton) anciensJetons = anciensJetons.TakeLast(19).Append(avant).ToArray();
            Coffre.Ecrire(CleJeton, jeton);
        }
        if (V.Champ(corps, "refreshToken") is string suite) Coffre.Ecrire(CleRenouvellement, suite);
        // Le secret change à chaque usage : l'ancien ne vaut plus rien.
        if (V.Champ(corps, "appareil") is string appareil) Coffre.Ecrire(CleAppareil, appareil);
    }

    /// <summary>Windows Hello ou le code de l'appareil, avant de rouvrir une session expirée ; vrai si c'est bien la personne.</summary>
    public static Func<Task<bool>>? ConfirmerLaPersonne;

    /// <summary>La session a expiré, mais cet appareil est de confiance pour ce même compte : la personne se confirme, et elle continue.</summary>
    private static async Task<bool> ReprendreParAppareil()
    {
        if (ConfirmerLaPersonne is null || Coffre.Lire(CleAppareil) is not { } appareil || Coffre.Lire(ClePersonne) is not { } connue) return false;
        if (Coffre.Lire(CleCompteAppareil) is not { } compte || compte != V.T(V.Champ(V.LireJson(connue), "id"))) return false;
        var numero = ouverture;
        if (!await ConfirmerLaPersonne() || numero != ouverture) return false;
        var (reponse, corps) = await Envoyer("/auth/appareil/connexion", V.FicheDe(("appareil", appareil)));
        if (numero != ouverture) return false;
        if (!reponse.IsSuccessStatusCode)
        {
            // Retiré, trop ancien ou copié : le garder ne servirait plus.
            if (reponse.StatusCode == HttpStatusCode.Unauthorized) Coffre.Effacer(CleAppareil);
            return false;
        }
        Garder(V.Champ(corps, "data"));
        return true;
    }

    /// <summary>La session est finie (déconnexion, expiration) : les variables partagées lues sur le serveur s'effacent.</summary>
    public static event Action? SessionFermee;

    /// <summary>Combien de fois quelqu'un est parti d'ici : une réponse demandée avant ne s'écrit plus après.</summary>
    public static int Fins { get; private set; }
    /// <summary>Quelqu'un était là et n'y est plus (une sortie, une session finie, un autre compte) ; jamais pour un visiteur qui se connecte.</summary>
    public static event Action? PersonnePartie;
    private static void SignalerDepart()
    {
        Fins++;
        ValeursReservees.Oublier();
        // Ses photos, ses enregistrements et ses médias de passage ; un fichier encore lu par Windows part à la prochaine sortie.
        var passage = System.IO.Path.Combine(System.IO.Path.GetTempPath(), "humalis-" + Configuration.Identifiant);
        try { if (System.IO.Directory.Exists(passage)) foreach (var f in System.IO.Directory.GetFiles(passage, "*", System.IO.SearchOption.AllDirectories)) try { System.IO.File.Delete(f); } catch (Exception) { } }
        catch (Exception) { }
        PersonnePartie?.Invoke();
    }
    /// <summary>Un fichier reçu ou envoyé pour une session finie entre-temps : le geste s'arrête, sans rien montrer.</summary>
    internal static void VerifierEncoreLa(int depart) { if (depart != Fins) throw new OperationCanceledException("La session est finie."); }

    private static void Oublier()
    {
        var quelquUn = personne.Valeur is Fiche || Coffre.Lire(ClePersonne) is not null;
        ouverture++;
        coupee = false;
        FermerLesReponses?.Invoke();
        anciensJetons = Array.Empty<string>();
        Coffre.Effacer(CleJeton);
        Coffre.Effacer(CleRenouvellement);
        Coffre.Effacer(ClePersonne);
        personne.Ecrire(null);
        SessionFermee?.Invoke();
        if (quelquUn) SignalerDepart();
    }

    private static bool SessionGardee => Coffre.Lire(CleJeton) is not null || Coffre.Lire(CleRenouvellement) is not null;

    /// <summary>Sans réseau, la session n'est pas finie : on reste le compte qu'on était, et ses données restent là.</summary>
    private static object? PersonneConnue() => SessionGardee && Coffre.Lire(ClePersonne) is { } texte ? V.LireJson(texte) : null;

    /// <summary>Coupure : pas de réseau, un serveur en panne, la page d'accueil d'un wifi ; rien n'est dit de la session.</summary>
    private enum Lecture { Connue, Visiteur, Refus, Coupure }

    private static async Task<(Lecture, object?)> LireSession(bool renouvelee = false)
    {
        var numero = ouverture;
        try
        {
            using var r = Requete("/auth/me", HttpMethod.Get);
            using var reponse = await http.SendAsync(r);
            // Un autre compte s'est ouvert pendant la lecture : cette réponse ne renouvelle pas sa session.
            if (numero != ouverture) return (Lecture.Coupure, null);
            if (reponse.StatusCode == HttpStatusCode.Unauthorized)
            {
                if (renouvelee) return (Lecture.Refus, null);
                if (await Renouveler()) return await LireSession(true);
                // Un renouvellement refusé efface son jeton ; s'il est encore là, c'est le réseau qui a manqué.
                return (Coffre.Lire(CleRenouvellement) is null ? Lecture.Refus : Lecture.Coupure, null);
            }
            if (V.LireJson(await reponse.Content.ReadAsStringAsync()) is not Fiche corps) return (Lecture.Coupure, null);
            if (reponse.StatusCode == HttpStatusCode.Forbidden) return (Lecture.Refus, null);
            if (!reponse.IsSuccessStatusCode) return (Lecture.Coupure, null);
            var lue = V.Champ(corps, "data");
            return V.Champ(lue, "id") is not null ? (Lecture.Connue, lue) : (Lecture.Visiteur, null);
        }
        catch (Exception) { return (Lecture.Coupure, null); }
    }

    /// <param name="voulue">La personne vient de se déconnecter elle-même : le refus attendu du serveur ne se dit pas.</param>
    private static async Task Relire(bool voulue = false)
    {
        try
        {
            var numero = ouverture;
            var (lecture, lue) = await LireSession();
            // Une session s'est ouverte ou fermée pendant la demande : cette réponse est celle d'avant.
            if (numero != ouverture) return;
            coupee = false;
            switch (lecture)
            {
                case Lecture.Connue:
                    Coffre.Ecrire(ClePersonne, V.EnJson(lue));
                    personne.Ecrire(lue);
                    break;
                case Lecture.Visiteur:
                    var etaitLa = personne.Valeur is Fiche || Coffre.Lire(ClePersonne) is not null;
                    Coffre.Effacer(ClePersonne);
                    personne.Ecrire(null);
                    // Quelqu'un était connu, le serveur dit qu'il n'y a plus personne : ce qui était à lui s'en va. Seul un refus efface le jeton.
                    if (etaitLa) { SessionFermee?.Invoke(); SignalerDepart(); }
                    break;
                case Lecture.Refus:
                    var etaitConnecte = personne.Valeur is Fiche;
                    if (SessionGardee) Oublier();
                    personne.Ecrire(null);
                    if (etaitConnecte && !voulue) Messages.Afficher("Votre session a expiré. Connectez-vous de nouveau.", "avertissement");
                    break;
                default:
                    coupee = true;
                    var gardee = PersonneConnue();
                    if (V.T(V.Champ(personne.Valeur, "id")) != V.T(V.Champ(gardee, "id"))) personne.Ecrire(gardee);
                    if (SessionGardee) reessai ??= Reessayer();
                    break;
            }
        }
        finally { recue.Ecrire(true); }
    }

    /// <summary>Le serveur est redemandé, de moins en moins souvent, tant qu'il n'a pas dit si la session est toujours ouverte.</summary>
    private static async Task Reessayer()
    {
        for (var delai = 3; ; delai = Math.Min(delai * 2, 30))
        {
            await Task.Delay(TimeSpan.FromSeconds(delai));
            if (!coupee) break;
            await Relire();
        }
        reessai = null;
    }

    /// <summary>Le jeton d'accès dure 15 minutes ; le jeton de renouvellement en donne un autre. Plusieurs refus, un seul renouvellement.</summary>
    public static Task<bool> Renouveler()
    {
        // Sans jeton de renouvellement, il n'y a rien à demander : cette réponse immédiate ne se garde pas pour la session d'après.
        return Coffre.Lire(CleRenouvellement) is null ? Task.FromResult(false) : renouvellement ??= Faire();

        static async Task<bool> Faire()
        {
            await Task.Yield();
            try
            {
                if (Coffre.Lire(CleRenouvellement) is not { } suite) return false;
                using var r = Requete("/auth/refresh", HttpMethod.Post, V.FicheDe(("refreshToken", suite)));
                using var reponse = await http.SendAsync(r);
                // Une autre session s'est ouverte pendant la demande : cette réponse est celle du compte d'avant.
                if (Coffre.Lire(CleRenouvellement) != suite) return false;
                if (!reponse.IsSuccessStatusCode)
                {
                    // Une coupure ou une limite ne ferme pas la session ; un refus, si.
                    if ((int)reponse.StatusCode is 400 or 401 or 403)
                    {
                        if (await ReprendreParAppareil()) return true;
                        var etaitConnecte = personne.Valeur is Fiche;
                        Oublier();
                        personne.Ecrire(null);
                        if (etaitConnecte) Messages.Afficher("Votre session a expiré. Connectez-vous de nouveau.", "avertissement");
                    }
                    return false;
                }
                Garder(V.Champ(V.LireJson(await reponse.Content.ReadAsStringAsync()), "data"));
                return true;
            }
            catch (Exception) { return false; }
            finally { renouvellement = null; }
        }
    }

    private static async Task<(HttpResponseMessage reponse, object? corps)> Envoyer(string chemin, Fiche corps)
    {
        try
        {
            using var r = Requete(chemin, HttpMethod.Post, corps);
            var reponse = await http.SendAsync(r);
            return (reponse, V.LireJson(await reponse.Content.ReadAsStringAsync()));
        }
        catch (Exception) { throw new ErreurHumalis(Serveur.PasDeReponse); }
    }

    /// <summary>Le compte a le code : l'écran qui le demande (branché seulement si le serveur a la double authentification).</summary>
    public static Func<object?, Task<bool>>? DemanderCode;

    /// <summary>L'écran du code envoyé avant de changer le mot de passe ; null si la personne renonce.</summary>
    public static Func<string, Func<string, Task<(int statut, object? corps)>>, Task<object?>>? DemanderCodeMotDePasse;

    /// <summary>Un appel du compte sans rejeu : un code faux répond 401, et ne doit compter qu'une fois.</summary>
    public static async Task<(int statut, object? corps)> Direct(string chemin, string methode, Fiche? corps, bool renouveler = false)
    {
        try
        {
            var verbe = new HttpMethod(methode);
            using var r = Requete(chemin, verbe, methode == "GET" ? null : corps ?? new Fiche());
            var reponse = await http.SendAsync(r);
            if (reponse.StatusCode == HttpStatusCode.Unauthorized && renouveler && await JetonNeuf(r.Headers.Authorization?.ToString()) is not null)
            {
                using var deuxieme = Requete(chemin, verbe, methode == "GET" ? null : corps ?? new Fiche());
                reponse = await http.SendAsync(deuxieme);
            }
            return ((int)reponse.StatusCode, V.LireJson(await reponse.Content.ReadAsStringAsync()));
        }
        catch (Exception e) when (e is not ErreurHumalis) { throw new ErreurHumalis(Serveur.PasDeReponse, sansReseau: true); }
    }

    /// <summary>Un envoi d'un visiteur : le serveur demande le jeton CSRF qu'il pose à la première lecture (« amorce »).</summary>
    public static async Task<(int statut, object? corps)> DirectVisiteur(string amorce, string chemin, Fiche corps)
    {
        try
        {
            string? jeton = null;
            using (var lecture = Requete(amorce, HttpMethod.Get))
            using (var premiere = await http.SendAsync(lecture)) jeton = Serveur.LireCsrf(premiere);
            using var r = Requete(chemin, HttpMethod.Post, corps);
            if (jeton is not null)
            {
                r.Headers.TryAddWithoutValidation("Cookie", "astratra_csrf=" + jeton);
                r.Headers.TryAddWithoutValidation("x-csrf-token", jeton);
            }
            using var reponse = await http.SendAsync(r);
            return ((int)reponse.StatusCode, V.LireJson(await reponse.Content.ReadAsStringAsync()));
        }
        catch (Exception e) when (e is not ErreurHumalis) { throw new ErreurHumalis(Serveur.PasDeReponse, sansReseau: true); }
    }

    /// <summary>Une session vient d'être donnée : on oublie d'abord le compte d'avant, pour que ses données ne partent pas avec ce jeton.</summary>
    public static async Task Ouvrir(object? donnees)
    {
        ouverture++;
        var avant = Coffre.Lire(ClePersonne) is { } connue ? V.T(V.Champ(V.LireJson(connue), "id")) : "";
        FermerLesReponses?.Invoke();
        personne.Ecrire(null);
        anciensJetons = Array.Empty<string>();
        // Ses jetons aussi : une session sans renouvellement garderait le sien, et il reviendrait.
        Coffre.Effacer(CleJeton);
        Coffre.Effacer(CleRenouvellement);
        Coffre.Effacer(ClePersonne);
        Garder(donnees);
        demande = Relire();
        await demande;
        if (V.Champ(donnees, "appareil") is string && personne.Valeur is Fiche lui) Coffre.Ecrire(CleCompteAppareil, V.T(V.Champ(lui, "id")));
        // Un autre compte que celui d'avant : ce qui était lu pour lui s'efface.
        if (avant.Length > 0 && (personne.Valeur is Fiche f ? V.T(V.Champ(f, "id")) : "") != avant) { SessionFermee?.Invoke(); SignalerDepart(); }
    }

    /// <summary>Une réponse de forme inconnue, sans les jetons de la session.</summary>
    public static object? SansJetons(object? reponse)
    {
        if (reponse is not Fiche fiche) return reponse;
        var reste = new Fiche();
        foreach (var (cle, valeur) in fiche) if (cle.ToLowerInvariant() is not ("token" or "refreshtoken")) reste[cle] = valeur;
        return reste;
    }

    /// <summary>« ouvrir la session avec reponse » : la session qu'une API rend dans une réponse ordinaire. Sans jeton, rien ne change.</summary>
    public static async Task OuvrirAvecReponse(object? reponse)
    {
        if (V.T(V.Champ(reponse, "token")).Length == 0) throw new ErreurHumalis("La session n'a pas pu s'ouvrir.");
        // Un champ d'une source se lit en minuscules dans l'application : « refreshToken » y est « refreshtoken ».
        var suite = V.T(V.Champ(reponse, "refreshToken"));
        if (suite.Length == 0) suite = V.T(V.Champ(reponse, "refreshtoken"));
        await Ouvrir(suite.Length == 0 ? V.FicheDe(("token", V.T(V.Champ(reponse, "token")))) : V.FicheDe(("token", V.T(V.Champ(reponse, "token"))), ("refreshToken", suite)));
        if (personne.Valeur is not Fiche)
        {
            // Une session que l'API n'a pas reconnue ne reste pas dans le coffre.
            if (AEnvoye("Bearer " + V.T(V.Champ(reponse, "token")))) Oublier();
            throw new ErreurHumalis("La session n'a pas pu s'ouvrir.");
        }
    }

    /// <summary>Vrai si la session est ouverte ; faux si la personne a fermé l'écran du code.</summary>
    public static async Task<bool> SeConnecter(string email, string motDePasse)
    {
        var envoi = V.FicheDe(("email", email), ("password", motDePasse));
        AvecAppareil(envoi);
        var (reponse, corps) = await Envoyer("/auth/login", envoi);
        if ((int)reponse.StatusCode == 429) throw new ErreurHumalis("Trop de tentatives de connexion. Réessayez dans quelques minutes.", statut: 429);
        // Jamais lequel des deux est faux : on ne dit pas si un compte existe.
        if (!reponse.IsSuccessStatusCode) throw new ErreurHumalis("Email ou mot de passe incorrect.", statut: (int)reponse.StatusCode);
        return await Entrer(V.Champ(corps, "data"));
    }

    private static void AvecAppareil(Fiche envoi) { if (Coffre.Lire(CleAppareil) is { } appareil) envoi["appareil"] = appareil; }

    /// <summary>Un envoi de Google : l'application y dit qu'elle sait montrer l'étape du code, et donne l'appareil de confiance qui la remplace.</summary>
    internal static Fiche AvecEtape(Fiche envoi)
    {
        if (DemanderCode is null) return envoi;
        envoi["etapeCode"] = true;
        AvecAppareil(envoi);
        return envoi;
    }

    /// <summary>La première preuve est faite (mot de passe, Google) : la session, ou l'étape du code d'abord. Faux si la personne a fermé l'écran du code.</summary>
    internal static async Task<bool> Entrer(object? donnees)
    {
        if (V.T(V.Champ(donnees, "etape")) == "code")
        {
            if (DemanderCode is null) throw new ErreurHumalis(Serveur.PasDeReponse);
            return await DemanderCode(donnees);
        }
        await Ouvrir(donnees);
        return true;
    }

    public static async Task ChangerMotDePasse(string actuel, string nouveau)
    {
        var (reponse, corps) = await Envoyer("/auth/mot-de-passe", V.FicheDe(("actuel", actuel), ("nouveau", nouveau)));
        if ((int)reponse.StatusCode == 429) throw new ErreurHumalis("Trop de tentatives. Réessayez dans quelques minutes.", statut: 429);
        if ((int)reponse.StatusCode == 403 && V.B(V.Champ(corps, "codeRequis")) && DemanderCodeMotDePasse is not null)
        {
            var change = await DemanderCodeMotDePasse(V.T(V.Champ(corps, "indice")), code => Direct("/auth/mot-de-passe", "POST", V.FicheDe(("actuel", actuel), ("nouveau", nouveau), ("code", code))));
            if (change is null) throw new ErreurHumalis("Le mot de passe n'a pas été changé.");
            Garder(change);
            return;
        }
        if (!reponse.IsSuccessStatusCode)
        {
            var raison = V.T(V.Champ(corps, "erreur"));
            throw new ErreurHumalis(V.AvecMajuscule(raison.Length > 0 ? raison : "le mot de passe n'a pas été changé") + ".");
        }
        Garder(corps);
    }

    /// <summary>« creer mon compte » : un lien de confirmation part par e-mail ; la réponse est la même que l'adresse ait un compte ou non.</summary>
    public static async Task CreerMonCompte(string email, string motDePasse, Fiche? champs = null)
    {
        var envoi = V.FicheDe(("email", email), ("motDePasse", motDePasse));
        if (champs is { Count: > 0 }) envoi["champs"] = champs;
        var (reponse, corps) = await Envoyer("/auth/inscription", envoi);
        if ((int)reponse.StatusCode == 429) throw new ErreurHumalis("Trop de tentatives. Réessayez dans quelques minutes.", statut: 429);
        if (!reponse.IsSuccessStatusCode)
        {
            var raison = V.T(V.Champ(corps, "erreur"));
            throw new ErreurHumalis(V.AvecMajuscule(raison.Length > 0 ? raison : "le compte n'a pas été créé") + ".");
        }
    }

    /// <summary>« confirmer mon adresse » : le lien reçu par e-mail s'ouvre dans le navigateur, sur le site, jamais dans l'application.</summary>
    public static Task ConfirmerMonAdresse() =>
        Task.FromException(new ErreurHumalis("Ouvrez le lien reçu par e-mail dans votre navigateur pour confirmer votre adresse."));

    /// <summary>« supprimer mon compte » : le mot de passe s'il y en a un ; réussie, la session se ferme comme avec « se deconnecter ».</summary>
    public static async Task SupprimerMonCompte(string? motDePasse)
    {
        var compte = personne.Lire() is Fiche f ? V.T(V.Champ(f, "id")) : null;
        var (reponse, corps) = await Envoyer("/auth/suppression-compte", motDePasse is null ? new Fiche() : V.FicheDe(("motDePasse", motDePasse)));
        if ((int)reponse.StatusCode == 429) throw new ErreurHumalis("Trop de tentatives. Réessayez dans quelques minutes.", statut: 429);
        if (!reponse.IsSuccessStatusCode)
        {
            var raison = V.T(V.Champ(corps, "erreur"));
            throw new ErreurHumalis(V.AvecMajuscule(raison.Length > 0 ? raison : "le compte n'a pas été supprimé") + ".");
        }
        Oublier();
        // Ce que l'appareil gardait pour ce compte (ses données locales) s'en va aussi.
        if (!string.IsNullOrEmpty(compte)) foreach (var oublierAussi in QuandCompteSupprime) await oublierAussi(compte);
        demande = Relire(voulue: true);
        await demande;
    }

    /// <summary>Ce que « supprimer mon compte » efface en plus sur l'appareil : les données locales de ce compte.</summary>
    public static readonly List<Func<string, Task>> QuandCompteSupprime = new();

    // ─── Une sortie que le serveur n'a pas entendue ───

    /// <summary>Ferme cette session sur le serveur. Rien : c'est fait, ou elle n'existe plus ; sinon, les jetons avec lesquels réessayer.</summary>
    private static async Task<string[]?> DireAdieu(string[] jetons)
    {
        async Task<(int code, object? corps)?> Partir(string chemin, Fiche corps, string avec)
        {
            try
            {
                using var r = Requete(chemin, HttpMethod.Post, corps);
                r.Headers.Remove("Authorization");
                if (avec.Length > 0) r.Headers.TryAddWithoutValidation("Authorization", "Bearer " + avec);
                using var reponse = await http.SendAsync(r);
                var code = (int)reponse.StatusCode;
                return code >= 500 || code is 408 or 429 ? null : (code, V.LireJson(await reponse.Content.ReadAsStringAsync()));
            }
            catch (Exception) { return null; }
        }
        if (await Partir("/auth/logout", new Fiche(), jetons[0]) is not { } sortie) return jetons;
        if (sortie.code != 401 || jetons[1].Length == 0) return null;
        // Le jeton court avait expiré : un dernier renouvellement, jamais donné à l'application, pour fermer aussi la session du serveur.
        if (await Partir("/auth/refresh", V.FicheDe(("refreshToken", jetons[1])), "") is not { } neufs) return jetons;
        var donnees = V.Champ(neufs.corps, "data");
        if (neufs.code is < 200 or >= 300 || V.Champ(donnees, "token") is not string { Length: > 0 } dernier) return null;
        return await Partir("/auth/logout", new Fiche(), dernier) is null ? new[] { dernier, V.Champ(donnees, "refreshToken") as string ?? jetons[1] } : null;
    }

    /// <summary>Au coffre, seulement de quoi finir cette sortie : jamais relu pour ouvrir une session.</summary>
    private const string CleAdieux = "humalis.adieux";
    private static List<string[]> Adieux() => Coffre.Lire(CleAdieux) is { Length: > 0 } t ? t.Split('\n').Select(l => l.Split(' ')).Where(l => l.Length == 2).ToList() : new();
    private static void EcrireAdieux(IEnumerable<string[]> l) { var t = string.Join("\n", l.Select(a => string.Join(" ", a))); if (t.Length == 0) Coffre.Effacer(CleAdieux); else Coffre.Ecrire(CleAdieux, t); }
    private static void GarderAdieu(string[] jetons) { EcrireAdieux(Adieux().Append(jetons).TakeLast(5)); _ = FinirLesAdieux(); }

    private static bool adieuxEnCours;
    /// <summary>Le serveur est redemandé, de moins en moins souvent, et au prochain lancement.</summary>
    private static async Task FinirLesAdieux(bool tout = false)
    {
        if (adieuxEnCours) return;
        adieuxEnCours = true;
        try
        {
            for (var delai = tout ? 0.0 : 3.0; Adieux().Count > 0; delai = Math.Min(Math.Max(delai, 1.5) * 2, 60))
            {
                await Task.Delay(TimeSpan.FromSeconds(delai));
                foreach (var a in Adieux())
                {
                    var reste = await DireAdieu(a);
                    EcrireAdieux(Adieux().Select(x => x.SequenceEqual(a) ? reste : x).OfType<string[]>());
                }
            }
        }
        finally { adieuxEnCours = false; }
    }

    public static async Task SeDeconnecter()
    {
        // L'appareil d'abord : sans réseau, ou coupée en route, rien de ce compte ne s'y lit plus.
        var fini = new[] { Coffre.Lire(CleJeton) ?? "", Coffre.Lire(CleRenouvellement) ?? "" };
        Oublier();
        if (fini.Any(j => j.Length > 0) && await DireAdieu(fini) is { } reste) GarderAdieu(reste);
        demande = Relire(voulue: true);
        await demande;
    }

    /// <summary>Une connexion : refusée, le message s'affiche ; faux aussi si la personne l'a abandonnée.</summary>
    public static async Task<bool> AfficherSiRefus(Func<Task<bool>> action)
    {
        try { return await action(); }
        catch (ErreurHumalis e)
        {
            Messages.Afficher(e.Message, "erreur");
            return false;
        }
    }

    /// <summary>Une action sur le compte : refusée, le message s'affiche ; vrai si elle a réussi.</summary>
    public static async Task<bool> AfficherSiRefus(Func<Task> action)
    {
        try
        {
            await action();
            return true;
        }
        catch (ErreurHumalis e)
        {
            Messages.Afficher(e.Message, "erreur");
            return false;
        }
    }
}
`;

export function serveurCs(application: Application): string {
  if (!emploieRendSource(application)) return SERVEUR_CS;
  const pasUneImage = messageCs(PAS_UNE_IMAGE, application);
  const binaireDebut = messageCs(BINAIRE_SANS_REND_DEBUT, application);
  const binaireFin = messageCs(BINAIRE_SANS_REND_FIN, application);
  const blocMedias = `/// <summary>Les réponses binaires d'une source (« et rend un son / une image / un fichier ») : vérifiées et gardées avec leur type, sans dépendre de WPF.</summary>
public static partial class MediasSources
{
    private static readonly System.Collections.Concurrent.ConcurrentDictionary<string, (byte[] octets, string type)> donneesParAdresse = new();
    private static readonly System.Collections.Concurrent.ConcurrentQueue<string> ordre = new();
    private const int Limite = 32;

    static MediasSources()
    {
        Session.PersonnePartie += ToutLiberer;
    }

    public static void ToutLiberer()
    {
        var toutes = new System.Collections.Generic.HashSet<string>(donneesParAdresse.Keys);
        while (ordre.TryDequeue(out var a)) toutes.Add(a);
        donneesParAdresse.Clear();
        foreach (var a in toutes) Liberer(a);
    }

    public static bool EstBinaire(string type) =>
        type.StartsWith("audio/", StringComparison.Ordinal)
        || type.StartsWith("image/", StringComparison.Ordinal)
        || type.StartsWith("video/", StringComparison.Ordinal)
        || type is "application/octet-stream" or "application/pdf";

    public static string? TypeImage(byte[] o)
    {
        if (o.Length < 12) return null;
        if (o[0] == 0x89 && o[1] == 0x50 && o[2] == 0x4E && o[3] == 0x47) return "image/png";
        if (o[0] == 0xFF && o[1] == 0xD8 && o[2] == 0xFF) return "image/jpeg";
        if (o[0] == 0x47 && o[1] == 0x49 && o[2] == 0x46) return "image/gif";
        if (o[0] == 0x52 && o[1] == 0x49 && o[2] == 0x46 && o[3] == 0x46
            && o[8] == 0x57 && o[9] == 0x45 && o[10] == 0x42 && o[11] == 0x50) return "image/webp";
        return null;
    }

    private static string ExtensionPour(string type, string rend) => type switch
    {
        "image/png" => "png",
        "image/jpeg" => "jpg",
        "image/gif" => "gif",
        "image/webp" => "webp",
        "audio/wav" or "audio/x-wav" or "audio/wave" => "wav",
        "audio/mpeg" or "audio/mp3" => "mp3",
        "audio/mp4" or "audio/m4a" or "audio/aac" => "m4a",
        "audio/ogg" => "ogg",
        "application/pdf" => "pdf",
        _ => rend == "son" ? "wav" : "bin",
    };

    public static void Liberer(string adresse)
    {
        donneesParAdresse.TryRemove(adresse, out _);
        if (Uri.TryCreate(adresse, UriKind.Absolute, out var uri) && uri.IsFile)
        {
            try { System.IO.File.Delete(uri.LocalPath); } catch (Exception) { }
        }
    }

    public static string Enregistrer(byte[] octets, string typeContenu, string rend)
    {
        var image = TypeImage(octets);
        if (rend == "image" && image is null)
            throw new ErreurHumalis(${pasUneImage});
        var type = image ?? (string.IsNullOrWhiteSpace(typeContenu) ? (rend == "son" ? "audio/wav" : "application/octet-stream") : typeContenu);
        var ext = ExtensionPour(type, rend);
        var passage = System.IO.Path.Combine(System.IO.Path.GetTempPath(), "humalis-" + Configuration.Identifiant);
        System.IO.Directory.CreateDirectory(passage);
        var chemin = System.IO.Path.Combine(passage, $"humalis-media-{Guid.NewGuid():N}.{ext}");
        System.IO.File.WriteAllBytes(chemin, octets);
        var uri = new Uri(chemin).AbsoluteUri;
        donneesParAdresse[uri] = (octets, type);
        ordre.Enqueue(uri);
        while (ordre.Count > Limite && ordre.TryDequeue(out var ancienne)) Liberer(ancienne);
        return uri;
    }
}

public static partial class Serveur`;

  return SERVEUR_CS
    .replace('public static partial class Serveur', () => blocMedias)
    .replace(
      'public static async Task<object?> Appel(string adresse, string? methode = null, Fiche? envoi = null, string? id = null, Source? source = null, IEnumerable<(string, object?)>? filtres = null, string? dans = null, EtatRequete? suivi = null, bool sansReponse = false)',
      'public static async Task<object?> Appel(string adresse, string? methode = null, Fiche? envoi = null, string? id = null, Source? source = null, IEnumerable<(string, object?)>? filtres = null, string? dans = null, string? rend = null, EtatRequete? suivi = null, bool sansReponse = false)',
    )
    .replace(
      '            // Une réponse qu\'aucune variable n\'attend n\'est pas lue ; celle d\'une API qui ne se lit pas est une erreur.\n            var vide = string.IsNullOrWhiteSpace(corps) || sansReponse;',
      () => `            // Une réponse qu'aucune variable n'attend n'est pas lue ; celle d'une API qui ne se lit pas est une erreur.
            var typeContenu = reponse.Content.Headers.ContentType?.MediaType?.ToLowerInvariant() ?? "";
            if (rend is not null && !sansReponse)
            {
                var octets = await reponse.Content.ReadAsByteArrayAsync();
                var urlMedia = MediasSources.Enregistrer(octets, typeContenu, rend);
                suivi?.Changer("repos");
                return urlMedia;
            }
            if (source is not null && !sansReponse && dans is null && MediasSources.EstBinaire(typeContenu))
            {
                throw new ErreurHumalis(${binaireDebut} + typeContenu + ${binaireFin});
            }
            var vide = string.IsNullOrWhiteSpace(corps) || sansReponse;`,
    )
    .replace(
      '    public static async Task<(bool ok, object? valeur)> Lire(string adresse, Fiche? envoi = null, string? id = null, Source? source = null, IEnumerable<(string, object?)>? filtres = null, string? dans = null, EtatRequete? suivi = null, bool horsLigne = false)\n    {\n        try\n        {\n            var valeur = await Appel(adresse, null, envoi, id, source, filtres, dans, suivi);',
      '    public static async Task<(bool ok, object? valeur)> Lire(string adresse, Fiche? envoi = null, string? id = null, Source? source = null, IEnumerable<(string, object?)>? filtres = null, string? dans = null, string? rend = null, EtatRequete? suivi = null, bool horsLigne = false)\n    {\n        try\n        {\n            var valeur = await Appel(adresse, null, envoi, id, source, filtres, dans, rend, suivi);',
    )
    .replace(
      '    public static async Task<bool> Reussi(string adresse, string? methode = null, Fiche? envoi = null, string? id = null, Source? source = null, IEnumerable<(string, object?)>? filtres = null, string? dans = null)\n    {\n        try\n        {\n            await Appel(adresse, methode, envoi, id, source, filtres, dans, sansReponse: true);',
      '    public static async Task<bool> Reussi(string adresse, string? methode = null, Fiche? envoi = null, string? id = null, Source? source = null, IEnumerable<(string, object?)>? filtres = null, string? dans = null, string? rend = null)\n    {\n        try\n        {\n            await Appel(adresse, methode, envoi, id, source, filtres, dans, rend, sansReponse: true);',
    );
}
