/**
 * Les agents côté serveur sur Windows :
 * - `Humalis/Agents.cs` : émis uniquement si une page appelle `parler a agent` (serveur) ;
 * - Flux SSE borné à 250 000 caractères, continuité de conversation liée au compte (`route|agent|compte`) ;
 * - Cartes d'accord WPF en surimpression (`TextBlock.Text`, aucune injection possible, boutons désactivés
 *   pendant l'envoi, décision envoyée uniquement au clic, libellé lisible renvoyé par le serveur) ;
 * - Reprise en flux après Accepter/Refuser, réaffichage au rechargement (`?pour=moi`) ;
 * - Annulation de tous les flux en cours et oubli complet des conversations, rappels et cartes à la
 *   déconnexion ou au changement de compte (course à la déconnexion).
 */
import { chaineCs } from './noms.js';

export function agentsServeurCs(routes: readonly { route: string; agent: string }[]): string {
  const routesCs = routes.length > 0
    ? `new (string route, string agent)[] { ${routes.map((r) => `(${chaineCs(r.route)}, ${chaineCs(r.agent)})`).join(', ')} }`
    : 'Array.Empty<(string route, string agent)>()';

  return `// Produit par Humalis : parler à un agent serveur (« parler a agent ») et ses demandes d'accord.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
#if !HUMALIS_SANS_WPF
using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Media;
#endif

namespace Humalis;

public sealed class AccordAgentHumalis
{
    public string Id { get; }
    /// <summary>Le compte pour qui la demande a été faite : seule cette personne la voit.</summary>
    public string Compte { get; }
    public string Route { get; }
    public string Agent { get; }
    public string Action { get; }
    public string Donnee { get; }
    public string Cible { get; }
    /// <summary>Un champ lisible de la fiche, lu par le serveur avec les droits de la personne ; vide s'il n'y en a pas.</summary>
    public string Libelle { get; }
    public string Parametres { get; }
    public string? RoleRequis { get; }
    public bool EnCours { get; set; }

    public AccordAgentHumalis(string id, string compte, string route, string agent, string action, string donnee, string cible, string libelle, string parametres, string? roleRequis)
    {
        Id = id;
        Compte = compte;
        Route = route;
        Agent = agent;
        Action = action;
        Donnee = donnee;
        Cible = cible;
        Libelle = libelle;
        Parametres = parametres;
        RoleRequis = roleRequis;
    }
}

public static class AccordsAgent
{
    /// <summary>Les routes d'agents que les pages appellent : leurs demandes encore en attente reviennent à l'ouverture.</summary>
    public static readonly (string route, string agent)[] Routes = ${routesCs};
    public static readonly List<AccordAgentHumalis> Liste = new();
    public static readonly Dictionary<string, string> Conversations = new();
    /// <summary>La variable de chaque agent (« dans reponse ») : la conclusion après un accord y arrive aussi.</summary>
    public static readonly Dictionary<string, Action<string>> Rappels = new();
    private static readonly List<CancellationTokenSource> FluxActifs = new();
    private static int epoque;
#if !HUMALIS_SANS_WPF
    private static string? dernierCompte;
    private static StackPanel? zoneCartes;
    private static Effet? suiviCompte;
#endif

    internal static int Epoque => epoque;

    internal static CancellationTokenSource EnregistrerFlux()
    {
        var cts = new CancellationTokenSource();
        lock (FluxActifs) FluxActifs.Add(cts);
        return cts;
    }

    internal static void RetirerFlux(CancellationTokenSource cts)
    {
        lock (FluxActifs) FluxActifs.Remove(cts);
        cts.Dispose();
    }

    private static bool EstCache(int v) =>
        v < 0x20 || v is (>= 0x7F and <= 0x9F) or 0x00AD or 0x034F or 0x061C or 0x115F or 0x1160 or 0x180E or 0x3164 or 0xFEFF or 0xFFA0
            or (>= 0x200B and <= 0x200F) or (>= 0x202A and <= 0x202E) or (>= 0x2060 and <= 0x206F) or (>= 0xFFF9 and <= 0xFFFB) or (>= 0xE0000 and <= 0xE007F);

    /// <summary>
    /// Un texte de la carte d'accord : sans saut de ligne, sans caractère de contrôle, invisible ou qui inverse le sens
    /// d'écriture (un montant ou un nom maquillé). Les deux jointures d'Unicode restent entre deux signes qui s'en servent.
    /// </summary>
    private static string Sain(string texte)
    {
        var signes = texte.EnumerateRunes().ToArray();
        bool Porteur(int i) => i >= 0 && i < signes.Length && signes[i].Value > 0x7F && !EstCache(signes[i].Value) && !Rune.IsWhiteSpace(signes[i]);
        var sortie = new StringBuilder(texte.Length);
        for (var i = 0; i < signes.Length; i++)
        {
            var v = signes[i].Value;
            if (v is 0x09 or 0x0A or 0x0D or 0x2028 or 0x2029) sortie.Append(' ');
            else if (!EstCache(v) || (v is 0x200C or 0x200D && Porteur(i - 1) && Porteur(i + 1))) sortie.Append(signes[i].ToString());
        }
        return sortie.ToString().Trim();
    }

    /// <summary>Un texte ou un nom d'argument : il ne peut ni refermer les guillemets de la carte, ni en ouvrir.</summary>
    private static string SansGuillemets(string texte) => Sain(texte).Replace('«', '‹').Replace('»', '›');

    /// <summary>
    /// Un argument de la carte : un par ligne, et un texte entre guillemets (ceux qu'il contient deviennent ‹ ›). Une valeur
    /// n'imite un argument de plus ni par une virgule, ni par un saut de ligne, ni en refermant ses guillemets.
    /// </summary>
    private static string TexteParametre(object? valeur) => valeur switch
    {
        Fiche or Humalis.Liste => Sain(V.EcrireJson(valeur)),
        string texte => "« " + SansGuillemets(texte) + " »",
        _ => Sain(V.T(valeur)),
    };

    /// <summary>Une demande d'accord lue dans le flux ou dans la liste du serveur.</summary>
    public static AccordAgentHumalis? Lire(object? valeur, string route, string agent, string compte)
    {
        if (valeur is not Fiche champs) return null;
        var id = V.T(V.Champ(champs, "id"));
        if (id.Length == 0) return null;
        var parametres = "";
        if (V.Champ(champs, "parametres") is Fiche p && p.Count > 0)
        {
            parametres = string.Join("\\n", p.Keys.OrderBy(k => k, StringComparer.Ordinal).Select(k => $"{SansGuillemets(k)} : {TexteParametre(p[k])}"));
        }
        var role = Sain(V.T(V.Champ(champs, "roleRequis")));
        var nom = Sain(V.T(V.Champ(champs, "agent")));
        return new AccordAgentHumalis(
            id,
            compte,
            route,
            nom.Length > 0 ? nom : Sain(agent),
            Sain(V.T(V.Champ(champs, "action"))) is { Length: > 0 } act ? act : "action",
            Sain(V.T(V.Champ(champs, "donnee"))),
            Sain(V.T(V.Champ(champs, "cible"))),
            Sain(V.T(V.Champ(champs, "libelle"))),
            parametres,
            role.Length > 0 ? role : null
        );
    }

    public static void Ajouter(AccordAgentHumalis accord)
    {
        var courant = Session.IdCompte ?? "";
        if (accord.Compte != courant) return;
        if (Liste.Any(a => a.Id == accord.Id)) return;
        Liste.Add(accord);
        Redessiner();
    }

    /// <summary>Un autre compte (ou personne) : coupe les flux en cours et oublie conversations, rappels et cartes.</summary>
    public static void GarderSeulement(string compte)
    {
        Interlocked.Increment(ref epoque);
        lock (FluxActifs)
        {
            foreach (var cts in FluxActifs)
            {
                try { cts.Cancel(); } catch (Exception) { }
            }
        }
        var fin = "|" + compte;
        foreach (var k in Conversations.Keys.Where(k => compte.Length == 0 || !k.EndsWith(fin, StringComparison.Ordinal)).ToList())
            Conversations.Remove(k);
        foreach (var k in Rappels.Keys.Where(k => compte.Length == 0 || !k.EndsWith(fin, StringComparison.Ordinal)).ToList())
            Rappels.Remove(k);
        Liste.RemoveAll(a => a.Compte != compte);
        Redessiner();
    }

    /// <summary>La personne connue : les demandes encore en attente de SON compte reviennent (jamais celles d'un autre).</summary>
    public static async Task Relire()
    {
        var compte = Session.IdCompte ?? "";
        if (compte.Length == 0) return;
        foreach (var (route, agent) in Routes)
        {
            var demandes = await AgentsServeur.AccordsEnAttente(route);
            if ((Session.IdCompte ?? "") != compte) return;
            foreach (var valeur in demandes)
            {
                if (valeur is Fiche f && V.T(V.Champ(f, "agent")) == agent && Lire(f, route, agent, compte) is { } accord)
                {
                    Ajouter(accord);
                }
            }
        }
    }

    /// <summary>La décision est faite : la carte s'en va, une fois, et la personne le lit.</summary>
    public static void Decide(AccordAgentHumalis accord, bool approuver)
    {
        if (!Liste.Any(a => a.Id == accord.Id)) return;
        Liste.RemoveAll(a => a.Id == accord.Id);
        Redessiner();
        Messages.Afficher(
            approuver ? $"Accord donné : action « {accord.Action} » effectuée." : $"Action « {accord.Action} » refusée.",
            approuver ? "reussite" : "info"
        );
    }

    public static async Task Trancher(AccordAgentHumalis accord, bool approuver)
    {
        var existant = Liste.FirstOrDefault(a => a.Id == accord.Id);
        if (existant is null || existant.EnCours) return;
        existant.EnCours = true;
        Redessiner();
        try
        {
            var (statut, erreur) = await AgentsServeur.TrancherAccord(accord, approuver ? "approuver" : "refuser", () => Decide(accord, approuver));
            if (statut is >= 200 and < 300)
            {
                Decide(accord, approuver);
                if (erreur is not null) Messages.Afficher(erreur, "erreur");
            }
            else
            {
                Messages.Afficher(erreur ?? "Impossible d'enregistrer votre décision.", "erreur");
                if (statut is 404 or 409 or 410)
                {
                    Liste.RemoveAll(a => a.Id == accord.Id);
                }
                else
                {
                    existant.EnCours = false;
                }
                Redessiner();
            }
        }
        catch (ErreurHumalis e)
        {
            Messages.Afficher(e.Message, "erreur");
            existant.EnCours = false;
            Redessiner();
        }
    }

#if !HUMALIS_SANS_WPF
    /// <summary>Installe la pile des cartes d'accord dans la fenêtre principale et suit les changements de compte.</summary>
    public static void Installer(Window fenetre)
    {
        if (fenetre.Content is Grid grille)
        {
            zoneCartes = new StackPanel
            {
                HorizontalAlignment = HorizontalAlignment.Right,
                VerticalAlignment = VerticalAlignment.Bottom,
                Margin = new Thickness(16, 16, 16, 72),
            };
            grille.Children.Add(zoneCartes);
        }
        suiviCompte?.Dispose();
        suiviCompte = new Effet(() =>
        {
            var compte = Session.IdCompte ?? "";
            if (dernierCompte is not null && compte != dernierCompte)
            {
                GarderSeulement(compte);
            }
            else
            {
                Redessiner();
            }
            var aChange = dernierCompte != compte;
            dernierCompte = compte;
            if (aChange && compte.Length > 0) _ = Relire();
        });
    }

    private static void Redessiner()
    {
        if (zoneCartes is null) return;
        void Peindre()
        {
            if (zoneCartes is null) return;
            zoneCartes.Children.Clear();
            var courant = Session.IdCompte ?? "";
            foreach (var accord in Liste.Where(a => a.Compte == courant))
            {
                var pile = new StackPanel();
                var role = accord.RoleRequis is { Length: > 0 } r ? $" (rôle {r})" : "";
                pile.Children.Add(new TextBlock
                {
                    Text = $"Accord demandé par l’agent « {accord.Agent} »{role}",
                    FontWeight = FontWeights.SemiBold,
                    TextWrapping = TextWrapping.Wrap,
                });
                var cible = accord.Libelle.Length > 0 ? $" « {accord.Libelle} »" : accord.Cible.Length > 0 ? $" ({accord.Cible})" : "";
                var sur = accord.Donnee.Length > 0 ? $" sur {accord.Donnee}" : "";
                pile.Children.Add(new TextBlock
                {
                    Text = $"Action « {accord.Action} »{sur}{cible}",
                    Margin = new Thickness(0, 4, 0, 0),
                    TextWrapping = TextWrapping.Wrap,
                });
                if (accord.Parametres.Length > 0)
                {
                    pile.Children.Add(new TextBlock
                    {
                        Text = accord.Parametres,
                        Opacity = 0.75,
                        FontSize = 12,
                        Margin = new Thickness(0, 4, 0, 0),
                        TextWrapping = TextWrapping.Wrap,
                    });
                }
                var boutons = new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Right, Margin = new Thickness(0, 10, 0, 0) };
                var bRefuser = new Button { Content = "Refuser", Padding = new Thickness(12, 5, 12, 5), IsEnabled = !accord.EnCours };
                var bAccepter = new Button { Content = "Accepter", Padding = new Thickness(12, 5, 12, 5), Margin = new Thickness(8, 0, 0, 0), IsEnabled = !accord.EnCours };
                bAccepter.SetResourceReference(FrameworkElement.StyleProperty, "AccentButtonStyle");
                var cibleAccord = accord;
                bRefuser.Click += (_, _) => _ = Trancher(cibleAccord, false);
                bAccepter.Click += (_, _) => _ = Trancher(cibleAccord, true);
                boutons.Children.Add(bRefuser);
                boutons.Children.Add(bAccepter);
                pile.Children.Add(boutons);
                var carte = new Border
                {
                    Child = pile,
                    Padding = new Thickness(14),
                    Margin = new Thickness(0, 8, 0, 0),
                    CornerRadius = new CornerRadius(10),
                    Background = Apparence.FondFlottant,
                    BorderBrush = Apparence.BordureCarte,
                    BorderThickness = new Thickness(1),
                    MaxWidth = 460,
                };
                AutomationProperties.SetName(carte, $"Accord demandé par l’agent {accord.Agent}");
                AutomationProperties.SetLiveSetting(carte, AutomationLiveSetting.Assertive);
                zoneCartes.Children.Add(carte);
            }
        }
        if (System.Windows.Application.Current?.Dispatcher is { } d && !d.CheckAccess()) d.BeginInvoke(Peindre);
        else Peindre();
    }
#else
    private static void Redessiner() { }
#endif
}

public static class AgentsServeur
{
    private const int LimiteCaracteres = 250_000;
    private static readonly HttpClient http = new(new HttpClientHandler { UseCookies = false, AllowAutoRedirect = false }) { Timeout = TimeSpan.FromSeconds(300) };
    private static string? jetonCsrf;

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

    private static async Task<HttpRequestMessage> Preparer(string chemin, HttpMethod methode, Fiche? envoi, string accept)
    {
        var adresse = Serveur.Base + (chemin.StartsWith('/') ? chemin : "/" + chemin);
        var r = new HttpRequestMessage(methode, adresse);
        r.Headers.TryAddWithoutValidation("Accept", accept);
        r.Headers.TryAddWithoutValidation("x-humalis-mobile", "1");
        if (Session.Jeton is { } jeton)
        {
            r.Headers.TryAddWithoutValidation("Authorization", "Bearer " + jeton);
        }
        else if (methode != HttpMethod.Get)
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
        if (envoi is not null) r.Content = new StringContent(V.EnJson(envoi), Encoding.UTF8, "application/json");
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
            401 => new ErreurHumalis("Connectez-vous pour parler à cet agent.", statut: 401),
            403 => new ErreurHumalis("Vous n'avez pas le droit de parler à cet agent.", statut: 403),
            429 => new ErreurHumalis("Trop de questions pour le moment. Patientez un instant, puis réessayez.", statut: 429),
            _ => new ErreurHumalis(Serveur.PasDeReponse),
        };
    }

    /// <summary>« parler a agent » : flux SSE de l'agent, continuité de conversation et demandes d'accord.</summary>
    public static async Task ParlerOuEchouer(string route, string agent, string message, Action<string> recevoir)
    {
        var compte = Session.IdCompte ?? "";
        var epoqueDebut = AccordsAgent.Epoque;
        var cle = $"{route}|{agent}|{compte}";
        AccordsAgent.Rappels[cle] = recevoir;
        var envoi = V.FicheDe(("message", message));
        if (AccordsAgent.Conversations.TryGetValue(cle, out var conv) && conv.Length > 0) envoi["conversationId"] = conv;

        var cts = AccordsAgent.EnregistrerFlux();
        try
        {
            HttpResponseMessage reponse;
            try
            {
                using var req = await Preparer(route, HttpMethod.Post, envoi, "text/event-stream");
                reponse = await http.SendAsync(req, HttpCompletionOption.ResponseHeadersRead, cts.Token);
                if (reponse.StatusCode == HttpStatusCode.Unauthorized && await Session.JetonNeuf(req.Headers.Authorization?.ToString()) is not null)
                {
                    reponse.Dispose();
                    using var req2 = await Preparer(route, HttpMethod.Post, envoi, "text/event-stream");
                    reponse = await http.SendAsync(req2, HttpCompletionOption.ResponseHeadersRead, cts.Token);
                }
            }
            catch (OperationCanceledException) { return; }
            catch (Exception) { throw new ErreurHumalis("Pas de connexion au serveur. Vérifiez le réseau, puis réessayez.", sansReseau: true); }

            using (reponse)
            {
                RetenirCsrf(reponse);
                var code = (int)reponse.StatusCode;
                if (code < 200 || code >= 300)
                {
                    // Le début du refus suffit pour son message : un corps démesuré n'est pas gardé.
                    var corps = await CorpsBorneHumalis.Lire(reponse, annulation: cts.Token);
                    throw RefusHttp(corps, code);
                }
                if ((Session.IdCompte ?? "") != compte || AccordsAgent.Epoque != epoqueDebut) return;
                recevoir("");
                try
                {
                    _ = await LireFluxAgent(reponse, route, agent, compte, epoqueDebut, recevoir, null, cts.Token);
                }
                catch (OperationCanceledException)
                {
                    // La personne s'est déconnectée ou a changé de compte pendant la réponse : rien n'est écrit ni dit.
                }
            }
        }
        finally
        {
            AccordsAgent.RetirerFlux(cts);
        }
    }

    public static async Task Parler(string route, string agent, string message, Action<string> recevoir)
    {
        try { await ParlerOuEchouer(route, agent, message, recevoir); }
        catch (ErreurHumalis e) { Messages.Afficher(e.Message, "erreur"); }
    }

    private static async Task<string> LireFluxAgent(HttpResponseMessage reponse, string route, string agent, string compte, int epoqueDebut, Action<string>? recevoir, Action? surDecision, CancellationToken annulation)
    {
        var cle = $"{route}|{agent}|{compte}";
        var texte = "";
        var recuFin = false;
        try
        {
            await using var flux = await reponse.Content.ReadAsStreamAsync(annulation);
            // Jamais plus de 8 Mio en mémoire, ni pour une ligne ni pour le flux : une ligne sans fin ne s'attend pas.
            var lignes = new LignesBorneesHumalis(flux);
            while (await lignes.Suivante(annulation) is { } ligne)
            {
                if ((Session.IdCompte ?? "") != compte || AccordsAgent.Epoque != epoqueDebut) throw new OperationCanceledException();
                if (!ligne.StartsWith("data: ", StringComparison.Ordinal)) continue;
                var brut = ligne[6..];
                if (brut == "[DONE]") continue;
                var lue = V.LireJson(brut);
                if (lue is not Fiche champs) continue;
                var erreur = V.T(V.Champ(champs, "erreur"));
                if (erreur.Length > 0) throw new ErreurHumalis(erreur);
                if (V.Champ(champs, "decision") is Fiche) surDecision?.Invoke();
                var conv = V.T(V.Champ(champs, "conversation"));
                if (conv.Length > 0) AccordsAgent.Conversations[cle] = conv;
                if (V.Champ(champs, "accord") is Fiche accordChamps && AccordsAgent.Lire(accordChamps, route, agent, compte) is { } accord)
                {
                    AccordsAgent.Ajouter(accord);
                }
                var morceau = V.T(V.Champ(champs, "t"));
                if (morceau.Length > 0)
                {
                    if (texte.Length + morceau.Length > LimiteCaracteres)
                    {
                        var reste = Math.Max(0, LimiteCaracteres - texte.Length);
                        texte += morceau[..reste];
                        recevoir?.Invoke(texte);
                        throw new ErreurHumalis("La réponse de l'agent était trop longue : elle a été coupée.");
                    }
                    texte += morceau;
                    recevoir?.Invoke(texte);
                }
                if (V.Champ(champs, "fin") is Fiche fin)
                {
                    recuFin = true;
                    var idFin = V.T(V.Champ(fin, "conversation"));
                    if (idFin.Length > 0) AccordsAgent.Conversations[cle] = idFin;
                    if (V.T(V.Champ(fin, "raisonArret")) == "trop-long")
                    {
                        Messages.Afficher("La réponse de l'agent était trop longue : elle a été coupée.", "avertissement");
                    }
                }
            }
            if (lignes.TropLong) throw new ErreurHumalis("La réponse de l'agent était trop longue : elle a été coupée.");
        }
        catch (ErreurHumalis) { throw; }
        catch (OperationCanceledException) { throw; }
        catch (Exception)
        {
            if ((Session.IdCompte ?? "") != compte || AccordsAgent.Epoque != epoqueDebut) throw new OperationCanceledException();
            throw new ErreurHumalis("La connexion avec l'agent a été interrompue.");
        }
        if ((Session.IdCompte ?? "") != compte || AccordsAgent.Epoque != epoqueDebut) throw new OperationCanceledException();
        if (!recuFin) throw new ErreurHumalis("La réponse de l'agent a été interrompue avant la fin.");
        return texte;
    }

    /// <summary>
    /// Envoie la décision de la personne (approuver / refuser) sur POST /api/&lt;route&gt;/accords/:id, en flux :
    /// la décision arrive d'abord (surDecision), puis l'agent conclut dans la même conversation.
    /// </summary>
    public static async Task<(int statut, string? erreur)> TrancherAccord(AccordAgentHumalis accord, string decision, Action surDecision)
    {
        // « .. » ne s'échappe pas : l'adresse remonterait à une autre route.
        if (accord.Id.Length == 0 || accord.Id is "." or ".." || accord.Id.IndexOfAny(new[] { '/', (char)92 }) >= 0) return (400, "Impossible d'enregistrer votre décision.");
        var echappe = Uri.EscapeDataString(accord.Id);
        var chemin = $"{accord.Route.TrimEnd('/')}/accords/{echappe}";
        var envoi = V.FicheDe(("decision", decision));
        var epoqueDebut = AccordsAgent.Epoque;
        var cts = AccordsAgent.EnregistrerFlux();
        try
        {
            HttpResponseMessage reponse;
            try
            {
                using var req = await Preparer(chemin, HttpMethod.Post, envoi, "text/event-stream");
                reponse = await http.SendAsync(req, HttpCompletionOption.ResponseHeadersRead, cts.Token);
                if (reponse.StatusCode == HttpStatusCode.Unauthorized && await Session.JetonNeuf(req.Headers.Authorization?.ToString()) is not null)
                {
                    reponse.Dispose();
                    using var req2 = await Preparer(chemin, HttpMethod.Post, envoi, "text/event-stream");
                    reponse = await http.SendAsync(req2, HttpCompletionOption.ResponseHeadersRead, cts.Token);
                }
            }
            catch (OperationCanceledException) { return (200, null); }
            catch (Exception) { throw new ErreurHumalis(Serveur.PasDeReponse); }

            using (reponse)
            {
                RetenirCsrf(reponse);
                var code = (int)reponse.StatusCode;
                if (code is >= 200 and < 300)
                {
                    var ct = reponse.Content.Headers.ContentType?.MediaType ?? "";
                    if (ct.Contains("text/event-stream", StringComparison.OrdinalIgnoreCase))
                    {
                        var cle = $"{accord.Route}|{accord.Agent}|{accord.Compte}";
                        AccordsAgent.Rappels.TryGetValue(cle, out var rappel);
                        try
                        {
                            var conclusion = await LireFluxAgent(reponse, accord.Route, accord.Agent, accord.Compte, epoqueDebut, rappel, surDecision, cts.Token);
                            surDecision();
                            if (rappel is null && conclusion.Length > 0) Messages.Afficher(conclusion, "info");
                            return (code, null);
                        }
                        catch (OperationCanceledException) { return (code, null); }
                        catch (ErreurHumalis e)
                        {
                            surDecision();
                            return (code, e.Message);
                        }
                    }
                    surDecision();
                    return (code, null);
                }
                var corps = await CorpsBorneHumalis.Lire(reponse, annulation: cts.Token);
                var msg = V.T(V.Champ(V.LireJson(corps), "erreur"));
                var repli = code switch
                {
                    410 => "Cet accord a expiré.",
                    409 => "Cet accord a déjà été traité.",
                    403 => "Vous n'avez pas le droit de décider cet accord.",
                    401 => "Connectez-vous pour décider cet accord.",
                    _ => "Impossible d'enregistrer votre décision.",
                };
                return (code, msg.Length > 0 ? msg : repli);
            }
        }
        finally
        {
            AccordsAgent.RetirerFlux(cts);
        }
    }

    /// <summary>Les demandes d'accord encore en attente que ce compte peut trancher (GET /api/&lt;route&gt;/accords?pour=moi).</summary>
    public static async Task<Liste> AccordsEnAttente(string route)
    {
        try
        {
            var chemin = $"{route.TrimEnd('/')}/accords?pour=moi";
            using var req = await Preparer(chemin, HttpMethod.Get, null, "application/json");
            using var delai = new CancellationTokenSource(TimeSpan.FromSeconds(30));
            using var reponse = await http.SendAsync(req, HttpCompletionOption.ResponseHeadersRead, delai.Token);
            var finale = reponse;
            HttpResponseMessage? seconde = null;
            try
            {
                if (reponse.StatusCode == HttpStatusCode.Unauthorized && await Session.JetonNeuf(req.Headers.Authorization?.ToString()) is not null)
                {
                    using var req2 = await Preparer(chemin, HttpMethod.Get, null, "application/json");
                    finale = seconde = await http.SendAsync(req2, HttpCompletionOption.ResponseHeadersRead, delai.Token);
                }
                if (!finale.IsSuccessStatusCode) return new Liste();
                // Une liste démesurée n'est pas gardée : au plus 50 demandes en attente par personne.
                var corps = await CorpsBorneHumalis.Lire(finale, LignesBorneesHumalis.OctetsMax, delai.Token);
                return V.LireJson(corps) as Liste ?? new Liste();
            }
            finally { seconde?.Dispose(); }
        }
        catch (Exception) { return new Liste(); }
    }
}
`;
}
