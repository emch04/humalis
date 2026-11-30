/**
 * Les tâches et les canaux (niveau 5) en C# : des Task sur le fil de l'interface (le contexte de WPF les y ramène),
 * qui vivent tant que l'application est ouverte. Un canal est un Channel sans limite : « envoyer » ne fait jamais
 * attendre, « recevoir » attend. « arreter t » annule la tâche : elle s'arrête à sa prochaine attente.
 */
export const TACHES_CS = String.raw`// Produit par Humalis : les tâches et les canaux (niveau 5).
using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Channels;
using System.Threading.Tasks;

namespace Humalis;

/// <summary>« arreter t » : levée dans la tâche à sa prochaine attente ; elle finit sans erreur.</summary>
public sealed class ArretTacheHumalis : Exception
{
    public ArretTacheHumalis() : base("tâche arrêtée") { }
}

public sealed class TacheHumalis
{
    public string Nom { get; }
    public int Ligne { get; }
    public bool Arretee { get; set; }
    public bool Attendue { get; set; }
    public Exception? Erreur { get; set; }
    public Task Travail { get; set; } = Task.CompletedTask;
    public CancellationTokenSource Annulation { get; } = new();

    public TacheHumalis(string nom, int ligne)
    {
        Nom = nom;
        Ligne = ligne;
    }

    /// <summary>Une tâche déjà finie : la valeur d'une variable de tâche pas encore lancée.</summary>
    public static TacheHumalis Finie => new("", 0);
}

/// <summary>« variable m = canal » : une file de valeurs.</summary>
public sealed class CanalHumalis
{
    public Channel<object?> File { get; } = Channel.CreateUnbounded<object?>();
    public bool Ferme { get; set; }
}

public static class Taches
{
    /// <summary>Toutes les tâches lancées.</summary>
    public static readonly List<TacheHumalis> Toutes = new();

    /// <summary>Une attente dans une tâche arrêtée l'arrête.</summary>
    public static void VerifierArret(TacheHumalis? tache)
    {
        if (tache is { Arretee: true }) throw new ArretTacheHumalis();
    }

    /// <summary>L'erreur d'une tâche que personne n'attend : écrite dans la sortie de débogage, avec sa ligne Humalis.</summary>
    static void ErreurDeTache(TacheHumalis tache, Exception erreur)
    {
        System.Diagnostics.Debug.WriteLine($"Erreur dans la tâche « {tache.Nom} » (lancée ligne {tache.Ligne}) : {erreur.Message}");
    }

    /// <summary>« lancer tache f(x) dans t avec relance 3 fois » : f travaille à côté ; une erreur la relance, au plus « relances » fois.</summary>
    public static TacheHumalis Lancer(string nom, int ligne, int relances, Func<TacheHumalis, Task> travail)
    {
        var tache = new TacheHumalis(nom, ligne);
        tache.Travail = Executer(tache, relances, travail);
        Toutes.Add(tache);
        return tache;
    }

    static async Task Executer(TacheHumalis tache, int relances, Func<TacheHumalis, Task> travail)
    {
        for (var essai = 0; ; essai++)
        {
            await Task.Yield();
            try
            {
                VerifierArret(tache);
                await travail(tache);
                return;
            }
            catch (ArretTacheHumalis)
            {
                return;
            }
            catch (OperationCanceledException) when (tache.Arretee)
            {
                return;
            }
            catch (Exception e)
            {
                if (tache.Arretee) return;
                if (essai >= relances)
                {
                    tache.Erreur = e;
                    if (!tache.Attendue) ErreurDeTache(tache, e);
                    throw;
                }
            }
        }
    }

    /// <summary>Ce que rend une fonction lancée : attendu si elle attend elle-même.</summary>
    public static async Task Finir(object? rendu)
    {
        if (rendu is Task tache) await tache;
    }

    static TacheHumalis TacheLue(string mot, object? v) =>
        v as TacheHumalis ?? throw new ArgumentException($"« {mot} » attend une tâche (lancer tache compter(10) dans t) ; {V.Extrait(v)} n'en est pas une.");

    static CanalHumalis CanalLu(string mot, object? v) =>
        v as CanalHumalis ?? throw new ArgumentException($"« {mot} » attend un canal (variable m = canal) ; {V.Extrait(v)} n'en est pas un.");

    /// <summary>« attendre t » : la suite attend que la tâche finisse ; son erreur remonte ici (« essayer » la rattrape).</summary>
    public static async Task Attendre(object? v, TacheHumalis? courante)
    {
        var tache = TacheLue("attendre", v);
        tache.Attendue = true;
        VerifierArret(courante);
        await tache.Travail;
        VerifierArret(courante);
    }

    /// <summary>« arreter t » : la tâche s'arrête à sa prochaine attente (une attente de canal ou de durée est interrompue).</summary>
    public static void Arreter(object? v)
    {
        var tache = TacheLue("arreter", v);
        tache.Arretee = true;
        tache.Annulation.Cancel();
    }

    /// <summary>« attendre 2 secondes » dans une tâche : « arreter t » l'interrompt.</summary>
    public static async Task Pause(double millisecondes, TacheHumalis? tache)
    {
        try
        {
            await Task.Delay(TimeSpan.FromMilliseconds(Math.Max(0, millisecondes)), tache?.Annulation.Token ?? CancellationToken.None);
        }
        catch (OperationCanceledException)
        {
        }
        VerifierArret(tache);
    }

    /// <summary>« envoyer v dans m ».</summary>
    public static void Envoyer(object? canal, object? valeur, TacheHumalis? courante)
    {
        var c = CanalLu("envoyer … dans", canal);
        if (c.Ferme) throw new ErreurHumalis("« envoyer … dans » : ce canal est fermé, il ne reçoit plus rien.");
        VerifierArret(courante);
        c.File.Writer.TryWrite(valeur);
    }

    /// <summary>La prochaine valeur ; faux quand le canal est fermé et vide.</summary>
    internal static async Task<(bool Lue, object? Valeur)> Prochaine(CanalHumalis c, TacheHumalis? courante)
    {
        VerifierArret(courante);
        try
        {
            while (await c.File.Reader.WaitToReadAsync(courante?.Annulation.Token ?? CancellationToken.None))
            {
                if (c.File.Reader.TryRead(out var valeur)) return (true, valeur);
            }
        }
        catch (OperationCanceledException) when (courante is { Arretee: true })
        {
            throw new ArretTacheHumalis();
        }
        return (false, null);
    }

    /// <summary>« recevoir v depuis m » : attend une valeur ; une erreur si le canal est fermé et vide.</summary>
    public static async Task<object?> Recevoir(object? canal, TacheHumalis? courante)
    {
        var (lue, valeur) = await Prochaine(CanalLu("recevoir … depuis", canal), courante);
        if (!lue) throw new ErreurHumalis("« recevoir … depuis » : ce canal est fermé et vide, plus rien n'y arrivera.");
        return valeur;
    }

    /// <summary>« fermer m » : plus rien n'y entre ; ceux qui attendent finissent leur « pour chaque ».</summary>
    public static void Fermer(object? canal)
    {
        var c = CanalLu("fermer", canal);
        c.Ferme = true;
        c.File.Writer.TryComplete();
    }
}

/// <summary>« pour chaque v dans m » : chaque valeur, jusqu'à ce que le canal soit fermé et vide (une liste se lit telle quelle).</summary>
public sealed class LectureCanalHumalis
{
    readonly CanalHumalis? canal;
    readonly TacheHumalis? courante;
    readonly List<object?> elements;
    int position;

    public object? Valeur { get; private set; }

    public LectureCanalHumalis(object? source, TacheHumalis? courante)
    {
        canal = source as CanalHumalis;
        this.courante = courante;
        elements = canal is null ? new List<object?>(V.L(source)) : new List<object?>();
    }

    /// <summary>Passe à la valeur suivante ; faux quand il n'y en a plus.</summary>
    public async Task<bool> Suivante()
    {
        if (canal is null)
        {
            if (position >= elements.Count) return false;
            Valeur = elements[position++];
            return true;
        }
        var (lue, valeur) = await Taches.Prochaine(canal, courante);
        Valeur = valeur;
        return lue;
    }
}
`;
