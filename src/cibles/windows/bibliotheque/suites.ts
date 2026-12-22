/** Une réponse reçue peu à peu sur Windows (Humalis/Suites.cs), quand une page s'en sert (règles : commun/suites-recues.ts). */
import { PAS_DU_JSON } from '../../commun/reponses-source.js';
import { SILENCE_DE_SUITE, SUITE_INTERROMPUE, SUITE_TROP_LONGUE } from '../../commun/suites-recues.js';

export const SUITES_CS = String.raw`// Produit par Humalis : les réponses reçues peu à peu.
using System;
using System.Collections.Generic;
using System.Linq;
using System.Net.Http;
using System.Threading;
using System.Threading.Tasks;

namespace Humalis;

/// <summary>Une réponse reçue peu à peu, et de quoi la couper, même avant sa première ligne.</summary>
public sealed class ReponseOuverteHumalis : IDisposable
{
    private readonly CancellationTokenSource annulation = new();
    public bool Arretee { get; private set; }
    public CancellationToken Jeton => annulation.Token;
    public void Arreter()
    {
        if (Arretee) return;
        Arretee = true;
        annulation.Cancel();
    }
    /// <summary>La réponse est finie : son minuteur aussi.</summary>
    public void Dispose() { Arreter(); annulation.Dispose(); }
    /// <summary>Le silence permis avant la ligne suivante ; pendant le bloc de la page, il ne compte pas.</summary>
    public void Veiller(TimeSpan? silence) => annulation.CancelAfter(silence ?? Timeout.InfiniteTimeSpan);
}

/// <summary>Les réponses qu'une page (ou un composant) reçoit encore : elles se ferment avec elle.</summary>
public sealed class ReponsesOuvertesHumalis : IDisposable, ISuspendre
{
    private static readonly List<ReponseOuverteHumalis> toutes = new();
    private static readonly List<ReponseOuverteHumalis> avecSession = new();
    private readonly List<ReponseOuverteHumalis> ouvertes = new();

    /// <summary>« arreter la reponse ».</summary>
    public static void ArreterTout() { foreach (var suite in toutes.ToList()) suite.Arreter(); }
    public void Dispose()
    {
        foreach (var suite in ouvertes.ToList()) suite.Arreter();
        Reprendre();
    }

    /// <summary>Page couverte : ce qui arrive attend son retour, dans l'ordre.</summary>
    private TaskCompletionSource? retour;
    public void Suspendre() => retour ??= new();
    public void Reprendre()
    {
        var attendu = retour;
        retour = null;
        attendu?.TrySetResult();
    }
    internal Task Devant() => retour?.Task ?? Task.CompletedTask;

    internal ReponseOuverteHumalis Ouvrir(bool deLaSession)
    {
        var suite = new ReponseOuverteHumalis();
        ouvertes.Add(suite);
        toutes.Add(suite);
        // La session finie, ou celle d'un autre compte : ces réponses se ferment sans attendre leur prochaine ligne.
        if (deLaSession)
        {
            avecSession.Add(suite);
            Session.FermerLesReponses = () => { foreach (var s in avecSession.ToList()) s.Arreter(); };
        }
        return suite;
    }

    internal void Fermer(ReponseOuverteHumalis suite)
    {
        suite.Dispose();
        ouvertes.Remove(suite);
        toutes.Remove(suite);
        avecSession.Remove(suite);
    }
}

/// <summary>Une ligne reçue, et la fiche qu'elle finit ; une ligne illisible est sautée.</summary>
internal sealed class LecteurDeSuite(bool enEvenements)
{
    private string garde = "";

    private static Fiche? FicheDe(string texte)
    {
        try { using var _ = System.Text.Json.JsonDocument.Parse(texte); }
        catch (System.Text.Json.JsonException) { return null; }
        return V.LireJson(texte) as Fiche;
    }

    public Fiche? Lire(string ligne)
    {
        if (!enEvenements) return FicheDe(ligne);
        if (!ligne.StartsWith("data:", StringComparison.Ordinal))
        {
            garde = "";
            return null;
        }
        var texte = ligne[5..].TrimStart();
        // Une fiche écrite sur plusieurs lignes ; ce qui n'en commence pas une (« ping », « [DONE] ») n'attend pas de suite.
        garde = garde.Length == 0 ? texte : garde + "\n" + texte;
        var lue = FicheDe(garde);
        if (lue is not null || !garde.StartsWith('{')) garde = "";
        return lue;
    }
}

public static partial class Serveur
{
    // Le silence se compte ici, ligne par ligne : la réponse entière peut durer.
    private static readonly HttpClient httpDesSuites = new(new HttpClientHandler { UseCookies = false, AllowAutoRedirect = false }) { Timeout = Timeout.InfiniteTimeSpan };

    /// <summary>
    /// « … et recevoir chaque evenement : » : le bloc se joue à chaque fiche, dans l'ordre. « arreter la reponse », la page
    /// quittée ou un autre compte ferment la connexion sans erreur. Rien n'est jamais renvoyé tout seul.
    /// </summary>
    public static async Task RecevoirOuEchouer(string adresse, Fiche envoi, Source source, ReponsesOuvertesHumalis page, Func<object?, Task> surFiche, IEnumerable<(string, object?)>? filtres = null, Func<bool>? tantQue = null)
    {
        var uri = Adresse(adresse, null, source, filtres);
        var silence = TimeSpan.FromMilliseconds(Math.Max(${SILENCE_DE_SUITE}, source.Delai ?? 0));
        var parti = source.Session ? Session.Jeton : null;
        var suite = page.Ouvrir(deLaSession: parti is not null);
        var compte = source.Session ? Session.IdCompte : null;
        bool Finie() => suite.Arretee || (compte is not null && Session.IdCompte != compte);
        var depuis = PreuveRecente.Combien;
        HttpResponseMessage? reponse = null;
        HttpRequestMessage? envoyee = null;
        async Task Ouvrir()
        {
            reponse?.Dispose();
            reponse = null;
            envoyee?.Dispose();
            var requete = envoyee = Requete(uri, "POST", envoi, source);
            if (!(source.Entetes ?? Array.Empty<(string, string)>()).Any(e => e.Item1.Equals("Accept", StringComparison.OrdinalIgnoreCase)))
            {
                requete.Headers.Remove("Accept");
                requete.Headers.TryAddWithoutValidation("Accept", "application/x-ndjson, text/event-stream, application/json");
            }
            if (parti is { } jeton) requete.Headers.TryAddWithoutValidation("Authorization", "Bearer " + jeton);
            suite.Veiller(silence);
            try { reponse = await httpDesSuites.SendAsync(requete, HttpCompletionOption.ResponseHeadersRead, suite.Jeton); }
            catch (Exception) { throw new ErreurHumalis("Pas de connexion au serveur. Vérifiez le réseau, puis réessayez.", sansReseau: true); }
        }
        try
        {
            try
            {
                await Ouvrir();
                if ((int)reponse!.StatusCode == 401 && source.Session && await JetonNeuf(envoyee!, reponse, source) is { } neuf)
                {
                    parti = neuf;
                    await Ouvrir();
                }
                if (!reponse!.IsSuccessStatusCode)
                {
                    var corps = await CorpsBorneHumalis.Lire(reponse, annulation: suite.Jeton);
                    if (!PreuveRecente.Demandee((int)reponse.StatusCode, corps, source)) throw await RefusDe(corps, (int)reponse.StatusCode, source);
                    suite.Veiller(null);
                    await PreuveRecente.Assurer(depuis);
                    await Ouvrir();
                    if (!reponse!.IsSuccessStatusCode) throw await RefusDe(await CorpsBorneHumalis.Lire(reponse, annulation: suite.Jeton), (int)reponse.StatusCode, source);
                }
            }
            catch (Exception e)
            {
                if (Finie()) return;
                if (e is ErreurHumalis) throw;
                throw new ErreurHumalis(PasDeReponse, sansReseau: true);
            }

            var lecteur = new LecteurDeSuite((reponse.Content.Headers.ContentType?.MediaType ?? "").Equals("text/event-stream", StringComparison.OrdinalIgnoreCase));
            var lues = 0;
            var illisibles = 0;
            var lignes = new LignesBorneesHumalis(await reponse.Content.ReadAsStreamAsync());
            while (true)
            {
                string? ligne;
                suite.Veiller(silence);
                try { ligne = await lignes.Suivante(suite.Jeton); }
                catch (Exception)
                {
                    if (Finie()) return;
                    throw new ErreurHumalis("${SUITE_INTERROMPUE}");
                }
                suite.Veiller(null);
                if (Finie()) return;
                if (ligne is null) break;
                if (lecteur.Lire(ligne) is not { } fiche)
                {
                    if (!string.IsNullOrWhiteSpace(ligne)) illisibles++;
                    continue;
                }
                lues++;
                await page.Devant();
                if (Finie()) return;
                await surFiche(source.Noms is { } noms ? noms.Recus(fiche) : fiche);
                // Un envoi du bloc est refusé : l'événement s'arrête, la réponse aussi.
                if (Finie() || tantQue?.Invoke() == false) return;
            }
            if (lignes.TropLong) throw new ErreurHumalis("${SUITE_TROP_LONGUE}");
            if (lues == 0 && illisibles > 0) throw new ErreurHumalis("${PAS_DU_JSON}");
        }
        finally
        {
            page.Fermer(suite);
            reponse?.Dispose();
            envoyee?.Dispose();
        }
    }

    /// <summary>La même, hors de « essayer » : vrai si la suite de l'événement continue ; sinon un message s'affiche.</summary>
    public static async Task<bool> Recevoir(string adresse, Fiche envoi, Source source, ReponsesOuvertesHumalis page, Func<object?, Task> surFiche, IEnumerable<(string, object?)>? filtres = null, Func<bool>? tantQue = null)
    {
        try
        {
            await RecevoirOuEchouer(adresse, envoi, source, page, surFiche, filtres, tantQue);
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
