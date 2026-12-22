/**
 * « dicter dans champ "Message" » sur Windows. Les règles : commun/dictee.ts.
 *
 * - Humalis/Dictee.cs : le texte, les fins (silence, dix minutes), l'état lu par les pages.
 * - Humalis/MoteurDictee.cs : Windows.Media.SpeechRecognition. La dictée libre de Windows passe par le service de Microsoft :
 *   « sinon en ligne » est donc exigé à la compilation, et la personne l'autorise dans les Paramètres (0x80045509 sinon).
 */
import { chaineCs as c } from '../noms.js';
import type { Application } from '../../../ri/types.js';
import { DICTEE_MAX, dictees, MESSAGES_DICTEE as M, SILENCE_DE_DICTEE } from '../../commun/dictee.js';

export function dicteeCs(application: Application): string {
  return String.raw`// Produit par Humalis : le texte dicté, écrit pendant que la personne parle.
using System;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;

namespace Humalis;

/// <summary>Le texte d'une dictée, posé après ce qui est écrit : « texte » est ce qui est entendu de la phrase en cours.</summary>
public sealed class TexteDicteHumalis(Func<string> lire, Action<string> ecrire)
{
    private string texteBase = "";
    private string? dernier;
    private int vus, sautes;

    private static string Joindre(string avant, string suite)
    {
        if (suite.Length == 0) return avant;
        if (avant.Length == 0) return char.ToUpper(suite[0]) + suite[1..];
        return avant + (char.IsWhiteSpace(avant[^1]) || ".,;:!?…)".Contains(suite[0]) ? "" : " ") + suite;
    }

    public void Poser(string texte, bool sure)
    {
        var actuel = lire();
        // La personne a écrit (ou vidé le champ) : ce qui était affiché est à elle, et ces mots ne reviennent pas.
        if (actuel != dernier) { texteBase = actuel; sautes = vus; }
        var entendus = texte.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries);
        var complet = Joindre(texteBase, string.Join(" ", entendus.Skip(sautes)));
        dernier = complet;
        if (complet != actuel) ecrire(complet);
        vus = entendus.Length;
        if (sure) { texteBase = complet; vus = 0; sautes = 0; }
    }
}

/// <summary>Ce qui reconnaît la voix : il rend la phrase en cours, puis la dit sûre. « Finir » attend ses derniers mots et rend le micro.</summary>
public interface IMoteurDicteeHumalis
{
    Task Commencer(Action<string, bool> surTexte, Action<string> surEchec);
    Task Finir();
}

public static class DicteeHumalis
{
    private static readonly TimeSpan Silence = TimeSpan.FromMilliseconds(${SILENCE_DE_DICTEE}), DureeMax = TimeSpan.FromMilliseconds(${DICTEE_MAX});
    public static readonly Signal EnCours = new(false);
    private static readonly Signal possible = new(false);
    private static bool demandee, occupee;
    private static TaskCompletionSource? fin, rendu;

    /// <summary>« si la dictee est possible : » : demandé une fois, à la première lecture.</summary>
    public static Signal Possible()
    {
        if (!demandee)
        {
            demandee = true;
            _ = Demander();
        }
        return possible;
    }
    private static async Task Demander() => possible.Ecrire(await MoteurDicteeHumalis.Disponible(${c(dictees(application)[0]?.langue ?? 'fr')}));

    /// <summary>La page (ou le composant) qui dicte se ferme : l'écoute finit, ce qui est écrit reste.</summary>
    public static readonly IDisposable DeLaPage = new Fermeture();
    private sealed class Fermeture : IDisposable { public void Dispose() => Arreter(); }

    /// <summary>« arreter la dictee » : ce qui est écrit reste.</summary>
    public static void Arreter() => fin?.TrySetResult();

    /// <summary>Avant un enregistrement ou une conversation : la dictée finit, et le micro est rendu.</summary>
    public static Task Finir()
    {
        Arreter();
        return rendu?.Task ?? Task.CompletedTask;
    }

    /// <summary>Écoute jusqu'à « arreter la dictee », la page quittée, 30 secondes de silence ou dix minutes. Vrai si tout s'est bien passé.</summary>
    public static async Task<bool> Dicter(string langue, Func<string> lire, Action<string> ecrire, bool occupe = false)
    {
        try
        {
            await DicterOuEchouer(langue, lire, ecrire, occupe);
            return true;
        }
        catch (ErreurHumalis e)
        {
            Messages.Afficher(e.Message, "erreur");
            return false;
        }
    }

    public static async Task DicterOuEchouer(string langue, Func<string> lire, Action<string> ecrire, bool occupe = false)
    {
        if (occupee) return;
        if (occupe) throw new ErreurHumalis(${c(M.occupe)});
        occupee = true;
        EnCours.Ecrire(true);
        var arret = fin = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var micro = rendu = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        // Windows parle sur ses propres fils : le texte s'écrit sur celui de l'écran.
        var ecran = SynchronizationContext.Current;
        void SurLEcran(Action faire) { if (ecran is null) faire(); else ecran.Post(_ => faire(), null); }
        string? echec = null;
        var texte = new TexteDicteHumalis(lire, ecrire);
        IMoteurDicteeHumalis moteur = new MoteurDicteeHumalis(langue);
        using var silence = new Timer(_ => arret.TrySetResult());
        using var duree = new Timer(_ => arret.TrySetResult());
        try
        {
            var depart = moteur.Commencer(
                (entendu, sure) => SurLEcran(() =>
                {
                    if (!string.IsNullOrWhiteSpace(entendu) && !arret.Task.IsCompleted) silence.Change(Silence, Timeout.InfiniteTimeSpan);
                    texte.Poser(entendu, sure);
                }),
                raison => { echec = raison; arret.TrySetResult(); });
            // La personne peut arrêter pendant que Windows prépare le micro.
            await Task.WhenAny(depart, arret.Task);
            if (depart.IsCompleted) await depart;
            else _ = depart.ContinueWith(t => _ = t.Exception, TaskScheduler.Default);
            silence.Change(Silence, Timeout.InfiniteTimeSpan);
            duree.Change(DureeMax, Timeout.InfiniteTimeSpan);
            await arret.Task;
        }
        finally
        {
            await moteur.Finir();
            // Les derniers mots, posés sur le fil de l'écran, avant la suite.
            if (ecran is not null)
            {
                var poses = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
                ecran.Post(_ => poses.SetResult(), null);
                await poses.Task;
            }
            fin = rendu = null;
            occupee = false;
            EnCours.Ecrire(false);
            micro.SetResult();
        }
        if (echec is not null) throw new ErreurHumalis(echec);
    }
}
`;
}

export const MOTEUR_DICTEE_CS = String.raw`// Produit par Humalis : la dictée de Windows (Windows.Media.SpeechRecognition).
using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using global::Windows.Devices.Enumeration;
using global::Windows.Globalization;
using global::Windows.Media.SpeechRecognition;

namespace Humalis;

public sealed class MoteurDicteeHumalis(string langue) : IMoteurDicteeHumalis
{
    private static readonly Dictionary<string, string> Regions = new() { ["fr"] = "fr-FR", ["en"] = "en-US", ["es"] = "es-ES", ["pt"] = "pt-PT", ["sw"] = "sw-KE", ["ln"] = "ln-CD" };
    private readonly object verrou = new();
    private SpeechRecognizer? reconnaisseur;
    private Action<string, bool> surTexte = (_, _) => { };
    private Action<string> surEchec = _ => { };
    private string entendu = "";
    private volatile bool finie;
    private bool ecoute;
    private int breves;
    private DateTime debut;

    /// <summary>La langue telle que Windows la nomme : celle de sa région habituelle, sinon une autre région.</summary>
    private static Language? LangueDe(string langue)
    {
        var liste = SpeechRecognizer.SupportedTopicLanguages;
        var voulue = Regions.TryGetValue(langue.Length > 2 ? langue[..2] : langue, out var region) ? region : langue;
        return liste.FirstOrDefault(l => l.LanguageTag.Equals(voulue, StringComparison.OrdinalIgnoreCase))
            ?? liste.FirstOrDefault(l => l.LanguageTag.StartsWith(langue + "-", StringComparison.OrdinalIgnoreCase));
    }

    /// <summary>« si la dictee est possible : » : un micro, et une langue que Windows sait dicter.</summary>
    public static async Task<bool> Disponible(string langue)
    {
        try { return LangueDe(langue) is not null && (await DeviceInformation.FindAllAsync(DeviceClass.AudioCapture)).Count > 0; }
        catch (Exception) { return false; }
    }

    private static string RaisonDe(Exception e) => e.HResult switch
    {
        // La personne n'a pas accepté la reconnaissance vocale en ligne dans les Paramètres.
        unchecked((int)0x80045509) => ${c(M.windows)},
        // La langue n'est pas installée dans Windows.
        unchecked((int)0x800455BC) => ${c(M.langue)},
        unchecked((int)0x80070005) => ${c(M.micro)},
        _ => ${c(M.echec)},
    };

    private static string? RaisonDe(SpeechRecognitionResultStatus etat) => etat switch
    {
        SpeechRecognitionResultStatus.Success or SpeechRecognitionResultStatus.TimeoutExceeded or SpeechRecognitionResultStatus.PauseLimitExceeded or SpeechRecognitionResultStatus.UserCanceled => null,
        SpeechRecognitionResultStatus.TopicLanguageNotSupported or SpeechRecognitionResultStatus.GrammarLanguageMismatch => ${c(M.langue)},
        SpeechRecognitionResultStatus.NetworkFailure => ${c(M.reseau)},
        SpeechRecognitionResultStatus.MicrophoneUnavailable => ${c(M.sansMicro)},
        _ => ${c(M.echec)},
    };

    public async Task Commencer(Action<string, bool> surTexte, Action<string> surEchec)
    {
        this.surTexte = surTexte;
        this.surEchec = surEchec;
        try
        {
            if ((await DeviceInformation.FindAllAsync(DeviceClass.AudioCapture)).Count == 0) throw new ErreurHumalis(${c(M.sansMicro)});
            var trouvee = LangueDe(langue) ?? throw new ErreurHumalis(${c(M.langue)});
            var r = new SpeechRecognizer(trouvee);
            lock (verrou) reconnaisseur = r;
            r.Constraints.Add(new SpeechRecognitionTopicConstraint(SpeechRecognitionScenario.Dictation, "dictee"));
            if (RaisonDe((await r.CompileConstraintsAsync()).Status) is { } refus) throw new ErreurHumalis(refus);
            r.HypothesisGenerated += (_, a) => { entendu = a.Hypothesis.Text; if (entendu.Length > 0) this.surTexte(entendu, false); };
            r.ContinuousRecognitionSession.ResultGenerated += (_, a) =>
            {
                var sur = a.Result.Text;
                entendu = "";
                if (sur.Length > 0) this.surTexte(sur, true);
            };
            r.ContinuousRecognitionSession.Completed += async (_, a) => await Reprendre(a.Status);
            // Le silence est compté par Dictee.cs : Windows ne coupe pas avant.
            r.ContinuousRecognitionSession.AutoStopSilenceTimeout = TimeSpan.FromMinutes(5);
            if (!finie) await Ecouter(r);
            if (finie) await Rendre();
        }
        catch (ErreurHumalis) { throw; }
        catch (Exception e) when (!finie) { throw new ErreurHumalis(RaisonDe(e)); }
        catch (Exception) { /* Arrêté pendant la préparation : la personne ne dicte plus. */ }
    }

    private async Task Ecouter(SpeechRecognizer r)
    {
        debut = DateTime.UtcNow;
        ecoute = true;
        await r.ContinuousRecognitionSession.StartAsync();
    }

    /// <summary>Windows a fini d'écouter de lui-même : les mots affichés restent, et l'écoute reprend.</summary>
    private async Task Reprendre(SpeechRecognitionResultStatus etat)
    {
        ecoute = false;
        if (entendu.Length > 0) surTexte(entendu, true);
        entendu = "";
        if (finie) return;
        breves = DateTime.UtcNow - debut < TimeSpan.FromMilliseconds(500) ? breves + 1 : 0;
        var raison = RaisonDe(etat) ?? (breves > 4 ? ${c(M.echec)} : null);
        if (raison is null && reconnaisseur is { } r)
        {
            try { await Ecouter(r); return; }
            catch (Exception e) { raison = RaisonDe(e); }
        }
        if (!finie && raison is not null) surEchec(raison);
    }

    public Task Finir()
    {
        finie = true;
        return Rendre();
    }

    private async Task Rendre()
    {
        SpeechRecognizer? r;
        lock (verrou) { r = reconnaisseur; reconnaisseur = null; }
        if (r is null) return;
        try
        {
            // « StopAsync » rend les derniers mots. Il ne répond pas toujours : trois secondes au plus.
            if (ecoute) await Task.WhenAny(r.ContinuousRecognitionSession.StopAsync().AsTask(), Task.Delay(3000));
        }
        catch (Exception) { /* Déjà arrêté. */ }
        if (entendu.Length > 0) surTexte(entendu, true);
        entendu = "";
        try { r.Dispose(); } catch (Exception) { /* Windows prépare encore : il le rendra lui-même. */ }
    }
}
`;
