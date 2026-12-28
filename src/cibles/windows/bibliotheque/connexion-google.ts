import { BALISE_GENERATEUR } from '../../commun/signature.js';

/**
 * « se connecter avec google par "…" de la source "…" » sur Windows : la connexion d'une application installée (RFC 8252).
 * Le navigateur du système s'ouvre sur la page de Google ; Google renvoie un code sur une écoute locale (127.0.0.1, un port
 * libre), avec un défi PKCE et un « state » tiré au hasard, vérifié au retour. Le code part au serveur, qui l'échange et
 * vérifie le jeton ; une API qui donne son propre défi et le secret de son client reçoit le jeton d'identité, qu'elle vérifie
 * elle-même (signature, audience, nonce). Rien n'est journalisé.
 */
export const CONNEXION_GOOGLE_CS = String.raw`#line hidden
// Produit par Humalis : se connecter avec Google depuis Windows, dans le navigateur du système.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;

namespace Humalis;

/// <summary>
/// La connexion Google d'une application installée : le navigateur du système, un retour sur 127.0.0.1, le défi PKCE de
/// l'API et un « state » vérifié. La vérification du jeton reste celle de l'API.
/// </summary>
public static class ConnexionGoogleHumalis
{
    internal static string PageGoogle = "https://accounts.google.com/o/oauth2/v2/auth";
    internal static string JetonsGoogle = "https://oauth2.googleapis.com/token";
    /// <summary>Le navigateur du système (les essais en passent un faux).</summary>
    internal static Action<string> OuvrirNavigateur = adresse => Process.Start(new ProcessStartInfo(adresse) { UseShellExecute = true });
    /// <summary>Au-delà, rien ne part : la personne a fermé la fenêtre, ou ne l'a pas terminée.</summary>
    internal static TimeSpan Delai = TimeSpan.FromMinutes(5);
    private static CancellationTokenSource? enCours;
    private static readonly HttpClient http = new(new HttpClientHandler { AllowAutoRedirect = false }) { Timeout = TimeSpan.FromSeconds(30) };

    private const string NonRegle = "La connexion avec Google n'est pas encore réglée sur le serveur.";
    private const string NonProposee = "La connexion avec Google n'est pas proposée sur Windows par ce serveur.";
    private const string TropDeTentatives = "Trop de tentatives de connexion. Réessayez dans quelques minutes.";

    /// <summary>Les routes de l'API sous ce préfixe : ses identifiants (GET fournisseurs), un nonce et un défi PKCE (POST nonce), Google, puis le jeton avec le code d'une invitation.</summary>
    public static async Task<bool> SeConnecterParAPI(string prefixe, string? code)
    {
        var routes = "/" + prefixe.Trim('/');
        var (statutReglage, reglage) = await Session.Direct(routes + "/fournisseurs", "GET", null);
        if (statutReglage is < 200 or >= 300 || V.Champ(reglage, "disponible") is not true) throw new ErreurHumalis(NonRegle);
        var google = V.Champ(reglage, "google");
        var bureau = V.T(V.Champ(google, "bureau"));
        if (bureau.Length > 0)
        {
            return await ParLeServeur(bureau, routes + "/fournisseurs", routes + "/google/echange", code);
        }
        var identifiant = V.T(V.Champ(google, "windows"));
        var secret = V.T(V.Champ(google, "windowsSecret"));
        if (identifiant.Length == 0 || secret.Length == 0) throw new ErreurHumalis(NonProposee);

        var (statutNonce, emis) = await Session.Direct(routes + "/nonce", "POST", new Fiche());
        if (statutNonce == 429) throw new ErreurHumalis(TropDeTentatives);
        var nonce = V.T(V.Champ(emis, "nonce"));
        var pkce = V.Champ(emis, "pkce");
        var defi = V.T(V.Champ(pkce, "defi"));
        var verificateur = V.T(V.Champ(pkce, "verificateur"));
        if (statutNonce is < 200 or >= 300 || nonce.Length == 0 || defi.Length == 0 || verificateur.Length == 0 || V.T(V.Champ(pkce, "methode")) is not ("S256" or ""))
        {
            var message = V.T(V.Champ(emis, "message"));
            throw new ErreurHumalis(message.Length > 0 ? message : NonRegle);
        }

        var jeton = await JetonGoogle(identifiant, secret, nonce, defi, verificateur);
        var envoi = V.FicheDe(("idToken", jeton), ("nonce", nonce));
        if (!string.IsNullOrEmpty(code)) envoi["code"] = code;
        var (statut, reponse) = await Session.Direct(routes + "/google", "POST", Session.AvecEtape(envoi));
        return await Entrer(statut, reponse);
    }

    /// <summary>« se connecter avec google » avec un serveur Humalis : un compte déjà connu de lui.</summary>
    public static async Task<bool> SeConnecter()
    {
        var (statut, reglage) = await Session.Direct("/auth/google", "GET", null);
        var bureau = V.T(V.Champ(reglage, "clientIdBureau"));
        if (statut is < 200 or >= 300 || bureau.Length == 0) throw new ErreurHumalis(NonProposee);
        return await ParLeServeur(bureau, "/auth/google", "/auth/google/echange", null);
    }

    /// <summary>« demander un accord a google dans accord » : le code, sa preuve et l'adresse de retour, à échanger par le serveur ; null si la personne renonce. L'identifiant de client est public : une API le donne, sinon le serveur Humalis.</summary>
    public static async Task<object?> Accord(bool dansUnEssai, string? identifiant = null)
    {
        try
        {
            var bureau = identifiant ?? V.T(V.Champ((await Session.Direct("/auth/google", "GET", null)).corps, "clientIdBureau"));
            if (bureau.Length == 0) throw new ErreurHumalis(NonProposee);
            var verificateur = Base64Url(RandomNumberGenerator.GetBytes(32));
            var (code, retour) = await CodeGoogle(bureau, null, Base64Url(SHA256.HashData(Encoding.ASCII.GetBytes(verificateur))));
            return V.FicheDe(("code", code), ("preuve", verificateur), ("retour", retour));
        }
        catch (ErreurHumalis e) when (!dansUnEssai)
        {
            Messages.Afficher(e.Message, "erreur");
            return null;
        }
    }

    /// <summary>Le code rendu au navigateur part au serveur, qui l'échange chez Google et vérifie le jeton.</summary>
    private static async Task<bool> ParLeServeur(string identifiant, string amorce, string chemin, string? invitation)
    {
        var verificateur = Base64Url(RandomNumberGenerator.GetBytes(32));
        var nonce = Base64Url(RandomNumberGenerator.GetBytes(32));
        var (rendu, retour) = await CodeGoogle(identifiant, nonce, Base64Url(SHA256.HashData(Encoding.ASCII.GetBytes(verificateur))));
        var envoi = V.FicheDe(("code", rendu), ("codeVerifier", verificateur), ("redirectUri", retour), ("nonce", nonce));
        if (!string.IsNullOrEmpty(invitation)) envoi["invitation"] = invitation;
        var (statut, reponse) = await Session.DirectVisiteur(amorce, chemin, Session.AvecEtape(envoi));
        return await Entrer(statut, reponse);
    }

    private static async Task<bool> Entrer(int statut, object? reponse)
    {
        if (statut == 429) throw new ErreurHumalis(TropDeTentatives);
        if (statut is < 200 or >= 300)
        {
            // Un refus de l'API (« non_invite », « autre_adresse ») est dit tel qu'elle l'écrit.
            var raison = V.T(V.Champ(reponse, "message"));
            if (raison.Length == 0) raison = V.T(V.Champ(reponse, "erreur"));
            if (raison.Length == 0) raison = "la connexion avec Google a été refusée";
            throw new ErreurHumalis(char.ToUpperInvariant(raison[0]) + raison[1..].TrimEnd('.') + ".");
        }
        return await Session.Entrer(V.T(V.Champ(reponse, "token")).Length > 0 ? reponse : V.Champ(reponse, "data"));
    }

    /// <summary>La page de Google dans le navigateur, et le code reçu sur 127.0.0.1 avec l'adresse où il est revenu.</summary>
    internal static async Task<(string code, string retour)> CodeGoogle(string identifiant, string? nonce, string defi)
    {
        // Une seule connexion à la fois : la relancer abandonne la précédente.
        enCours?.Cancel();
        using var abandon = new CancellationTokenSource();
        enCours = abandon;
        var ecoute = new TcpListener(IPAddress.Loopback, 0);
        ecoute.Start();
        try
        {
            var retour = "http://127.0.0.1:" + ((IPEndPoint)ecoute.LocalEndpoint).Port;
            var state = Base64Url(RandomNumberGenerator.GetBytes(32));
            var adresse = PageGoogle + "?" + Formulaire(
                ("client_id", identifiant), ("response_type", "code"), ("scope", "openid email profile"), ("redirect_uri", retour),
                ("code_challenge", defi), ("code_challenge_method", "S256"), ("state", state), ("prompt", "select_account"))
                + (nonce is null ? "" : "&" + Formulaire(("nonce", nonce)));
            try { OuvrirNavigateur(adresse); }
            catch (Exception) { throw new ErreurHumalis("Le navigateur n'a pas pu s'ouvrir pour la connexion avec Google."); }

            Dictionary<string, string> recus;
            using (var fin = CancellationTokenSource.CreateLinkedTokenSource(abandon.Token))
            {
                fin.CancelAfter(Delai);
                try { recus = await AttendreRetour(ecoute, state, fin.Token); }
                catch (OperationCanceledException) when (abandon.IsCancellationRequested) { throw new ErreurHumalis("La connexion avec Google a été annulée."); }
                catch (OperationCanceledException) { throw new ErreurHumalis("La connexion avec Google n'a pas abouti à temps (la fenêtre a peut-être été fermée) : rien n'est parti."); }
            }
            // L'écoute se ferme dès ce retour : un second appel sur ce port ne trouve plus personne.
            ecoute.Stop();
            // La personne est encore dans le navigateur : l'application revient devant.
            UI.PasserDevant();
            if (recus.TryGetValue("error", out var erreur))
                throw new ErreurHumalis(erreur == "access_denied" ? "La connexion avec Google a été annulée." : "Google a refusé la connexion.");
            if (!recus.TryGetValue("code", out var code) || code.Length == 0) throw new ErreurHumalis("Google n'a pas donné de code de connexion : rien n'est parti.");
            return (code, retour);
        }
        finally
        {
            ecoute.Stop();
            if (enCours == abandon) enCours = null;
        }
    }

    /// <summary>Le code échangé contre le jeton d'identité, pour une API qui donne le secret de son client de bureau.</summary>
    internal static async Task<string> JetonGoogle(string identifiant, string secret, string nonce, string defi, string verificateur)
    {
        var (code, retour) = await CodeGoogle(identifiant, nonce, defi);
        using var demande = new HttpRequestMessage(HttpMethod.Post, JetonsGoogle)
        {
            Content = new StringContent(Formulaire(("code", code), ("client_id", identifiant), ("client_secret", secret), ("code_verifier", verificateur), ("redirect_uri", retour), ("grant_type", "authorization_code")), Encoding.ASCII, "application/x-www-form-urlencoded"),
        };
        HttpResponseMessage reponse;
        try { reponse = await http.SendAsync(demande); }
        catch (Exception) { throw new ErreurHumalis("Google n'a pas répondu : rien n'est parti."); }
        using (reponse)
        {
            string? jeton = null;
            try
            {
                using var lus = JsonDocument.Parse(await reponse.Content.ReadAsStringAsync());
                if (lus.RootElement.ValueKind == JsonValueKind.Object && lus.RootElement.TryGetProperty("id_token", out var id) && id.ValueKind == JsonValueKind.String) jeton = id.GetString();
            }
            catch (JsonException) { }
            if (!reponse.IsSuccessStatusCode || string.IsNullOrEmpty(jeton)) throw new ErreurHumalis("Google n'a pas donné de jeton de connexion : rien n'est parti.");
            return jeton;
        }
    }

    /// <summary>Le premier retour qui porte notre « state ». Un autre programme, une page d'avant ou l'icône du site ne changent rien : l'attente continue.</summary>
    private static async Task<Dictionary<string, string>> AttendreRetour(TcpListener ecoute, string state, CancellationToken fin)
    {
        while (true)
        {
            using var client = await ecoute.AcceptTcpClientAsync(fin);
            using var flux = client.GetStream();
            var tampon = new byte[8192];
            var lus = 0;
            using (var lecture = CancellationTokenSource.CreateLinkedTokenSource(fin))
            {
                lecture.CancelAfter(TimeSpan.FromSeconds(10));
                try
                {
                    while (lus < tampon.Length)
                    {
                        var n = await flux.ReadAsync(tampon.AsMemory(lus), lecture.Token);
                        if (n == 0) break;
                        lus += n;
                        if (Encoding.ASCII.GetString(tampon, 0, lus).Contains("\r\n\r\n")) break;
                    }
                }
                catch (OperationCanceledException) when (!fin.IsCancellationRequested) { continue; }
            }
            var premiere = Encoding.ASCII.GetString(tampon, 0, lus).Split("\r\n")[0].Split(' ');
            var cible = premiere.Length >= 2 && premiere[0] == "GET" ? premiere[1] : "";
            var chemin = cible.Split('?')[0];
            if (chemin != "/")
            {
                await Repondre(flux, "404 Not Found", "");
                continue;
            }
            var parametres = new Dictionary<string, string>();
            var requete = cible.Contains('?') ? cible[(cible.IndexOf('?') + 1)..] : "";
            foreach (var paire in requete.Split('&', StringSplitOptions.RemoveEmptyEntries))
            {
                var egal = paire.IndexOf('=');
                var nom = Uri.UnescapeDataString((egal < 0 ? paire : paire[..egal]).Replace('+', ' '));
                var valeur = egal < 0 ? "" : Uri.UnescapeDataString(paire[(egal + 1)..].Replace('+', ' '));
                parametres.TryAdd(nom, valeur);
            }
            if (!parametres.TryGetValue("state", out var lu) || !CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(lu), Encoding.UTF8.GetBytes(state)))
            {
                await Repondre(flux, "400 Bad Request", Page("Cette page ne correspond à aucune connexion en cours. Revenez à l'application, puis recommencez."));
                continue;
            }
            await Repondre(flux, "200 OK", Page("Vous pouvez fermer cet onglet et revenir à l'application."));
            return parametres;
        }
    }

    private static string Page(string message) => "<!doctype html><html lang=\"fr\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width\">${BALISE_GENERATEUR.replaceAll('"', '\\"')}<title>Connexion</title></head><body style=\"font-family:system-ui;margin:3em;color-scheme:light dark\"><p>" + message + "</p></body></html>";

    private static async Task Repondre(NetworkStream flux, string statut, string page)
    {
        var corps = Encoding.UTF8.GetBytes(page);
        var entete = Encoding.ASCII.GetBytes("HTTP/1.1 " + statut + "\r\nContent-Type: text/html; charset=utf-8\r\nCache-Control: no-store\r\nContent-Security-Policy: default-src 'none'; style-src 'unsafe-inline'\r\nReferrer-Policy: no-referrer\r\nConnection: close\r\nContent-Length: " + corps.Length + "\r\n\r\n");
        try
        {
            await flux.WriteAsync(entete);
            await flux.WriteAsync(corps);
        }
        catch (Exception) { /* Le navigateur a pu fermer la connexion : la réponse ne compte plus. */ }
    }

    private static string Formulaire(params (string nom, string valeur)[] paires) =>
        string.Join("&", paires.Select(p => Uri.EscapeDataString(p.nom) + "=" + Uri.EscapeDataString(p.valeur)));

    private static string Base64Url(byte[] octets) => Convert.ToBase64String(octets).TrimEnd('=').Replace('+', '-').Replace('/', '_');
}
`;
