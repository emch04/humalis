/**
 * La réactivité en C# : une variable Humalis est un Signal ; ce qui la lit (un texte,
 * une condition, une liste) est un Effet, relancé seul quand elle change. Les effets
 * d'une zone redessinée disparaissent avec elle.
 */
export const REACTIF_CS = String.raw`// Produit par Humalis : les variables qui se suivent, et ce qui les lit.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;

namespace Humalis;

/// <summary>Une variable : la lire l'abonne à ce qui la lit ; la changer relance ce qui l'a lue.</summary>
/// <remarks>Dans le débogueur, une variable montre sa valeur (et une liste ses éléments), pas sa mécanique.</remarks>
[DebuggerDisplay("{valeur}", Type = "variable Humalis")]
[DebuggerTypeProxy(typeof(Signal.Vue))]
public sealed class Signal
{
    private object? valeur;
    private readonly HashSet<Effet> abonnes = new();

    /// <summary>Ce que le débogueur déplie : la valeur seule.</summary>
    internal sealed class Vue(Signal signal)
    {
        [DebuggerBrowsable(DebuggerBrowsableState.RootHidden)]
        public object? Valeur => signal.valeur;
    }

    public Signal(object? depart = null) { valeur = depart; }

    /// <summary>Appelé après chaque changement (pour la garder sur l'appareil).</summary>
    public event Action<object?>? Change;

    public object? Lire()
    {
        Effet.Lecteur?.Suivre(this);
        return valeur;
    }

    /// <summary>La valeur, sans s'abonner.</summary>
    public object? Valeur => valeur;

    public void Ecrire(object? nouvelle)
    {
        if (Equals(valeur, nouvelle)) return;
        valeur = nouvelle;
        Change?.Invoke(nouvelle);
        foreach (var e in abonnes.ToArray()) e.Planifier();
    }

    internal void Abonner(Effet e) => abonnes.Add(e);
    internal void Desabonner(Effet e) => abonnes.Remove(e);
}

/// <summary>Ce qui attend quand sa page est couverte par une autre, et reprend quand elle revient devant.</summary>
public interface ISuspendre
{
    void Suspendre();
    void Reprendre();
}

/// <summary>Un dessin qui ne survit pas à son départ de l'écran (une scène) : sa page le refait en revenant.</summary>
public interface IVueARefaire { }

/// <summary>Un calcul qui suit les variables qu'il lit, relancé quand l'une change.</summary>
public sealed class Effet : IDisposable, ISuspendre
{
    // Deux questions à part : à qui appartient ce qui est créé ici, et qui suit ce qui est lu ici.
    [ThreadStatic] private static Effet? courant;
    [ThreadStatic] private static Effet? lecteur;
    internal static Effet? Lecteur => lecteur;

    private readonly Action corps;
    private readonly HashSet<Signal> sources = new();
    private readonly List<IDisposable> enfants = new();
    private readonly int profondeur;
    private bool fini;
    private bool planifie;
    private bool suspendu;
    private bool enRetard;
    private readonly bool racine;

    public Effet(Action corps) : this(corps, false) { }

    private Effet(Action corps, bool racine)
    {
        this.corps = corps;
        this.racine = racine;
        profondeur = courant is null || racine ? 0 : courant.profondeur + 1;
        if (!racine) courant?.enfants.Add(this);
        Executer();
    }

    /// <summary>La vie d'une page : ce qu'elle crée s'arrête avec elle. Elle-même n'appartient à personne, et rien de ce qu'elle lit ne la refait.</summary>
    public static Effet Racine(Action corps) => new(corps, true);

    /// <summary>Ce qui doit s'arrêter quand la zone qui l'a créé est redessinée (une minuterie).</summary>
    public static void Attacher(IDisposable chose) => courant?.enfants.Add(chose);

    /// <summary>Exécute sans rien suivre : ce qui est lu ici n'abonne pas l'effet courant. Ce qui est créé ici lui appartient toujours.</summary>
    public static T SansSuivre<T>(Func<T> lire)
    {
        var avant = lecteur;
        lecteur = null;
        try { return lire(); } finally { lecteur = avant; }
    }

    /// <summary>Exécute une action partie d'une réaction : elle n'abonne pas l'effet courant, et ce qu'elle crée ne lui appartient pas.</summary>
    public static void APart(Action action)
    {
        var (avant, lisait) = (courant, lecteur);
        (courant, lecteur) = (null, null);
        try { action(); } finally { (courant, lecteur) = (avant, lisait); }
    }

    internal void Suivre(Signal s)
    {
        if (!fini && sources.Add(s)) s.Abonner(this);
    }

    private void Executer()
    {
        if (fini) return;
        planifie = false;
        if (suspendu) { enRetard = true; return; }
        Nettoyer();
        var (avant, lisait) = (courant, lecteur);
        (courant, lecteur) = (this, racine ? null : this);
        try { corps(); }
        finally
        {
            (courant, lecteur) = (avant, lisait);
            // Arrêté pendant qu'il s'exécutait (une page qui en ouvre une autre) : ce qu'il a créé depuis s'arrête aussi.
            if (fini) Nettoyer();
        }
    }

    private void Nettoyer()
    {
        foreach (var s in sources) s.Desabonner(this);
        sources.Clear();
        foreach (var e in enfants) e.Dispose();
        enfants.Clear();
    }

    public void Dispose()
    {
        if (fini) return;
        fini = true;
        Nettoyer();
    }

    /// <summary>Lui et tout ce qu'il a créé : les changements sont notés, rien ne repart.</summary>
    public void Suspendre()
    {
        suspendu = true;
        foreach (var e in enfants.ToArray()) (e as ISuspendre)?.Suspendre();
    }

    /// <summary>Ce qui a changé entre-temps repart une fois, quel que soit le nombre de changements.</summary>
    public void Reprendre() => Lot(() =>
    {
        suspendu = false;
        foreach (var e in enfants.ToArray()) (e as ISuspendre)?.Reprendre();
        if (!enRetard) return;
        enRetard = false;
        Planifier();
    });

    // Les changements d'un même geste sont regroupés : chaque effet repart une fois, les parents d'abord.
    private static readonly List<Effet> file = new();
    private static int lot;

    internal void Planifier()
    {
        if (fini || planifie) return;
        if (suspendu) { enRetard = true; return; }
        planifie = true;
        file.Add(this);
        if (lot == 0) Vider();
    }

    /// <summary>Plusieurs changements, un seul nouveau dessin.</summary>
    public static void Lot(Action action)
    {
        lot++;
        try { action(); }
        finally
        {
            lot--;
            if (lot == 0) Vider();
        }
    }

    private static void Vider()
    {
        lot++;
        try
        {
            var tours = 0;
            while (file.Count > 0 && tours++ < 100)
            {
                var tries = file.OrderBy(e => e.profondeur).ToList();
                file.Clear();
                foreach (var e in tries) e.Executer();
            }
        }
        finally { lot--; }
    }
}
`;

/** Les champs écrits dans un « pour chaque » : une valeur par ligne, et l'identité de chaque ligne. */
export const CHAMPS_DE_LIGNES_CS = String.raw`// Produit par Humalis : les champs écrits dans une liste, une valeur par ligne.
using System;
using System.Collections.Generic;
using System.Linq;

namespace Humalis;

/// <summary>Les valeurs d'un champ écrit dans un « pour chaque » : un signal par ligne, à la valeur de départ.</summary>
public sealed class ChampsDeLignes
{
    private readonly object? depart;
    private readonly Dictionary<string, Signal> signaux = new();

    public ChampsDeLignes(object? depart) { this.depart = depart; }

    public Signal this[object? ligne]
    {
        get
        {
            var cle = ligne as string ?? "";
            if (!signaux.TryGetValue(cle, out var signal)) signaux[cle] = signal = new Signal(depart);
            return signal;
        }
    }
}

/// <summary>
/// L'identité des lignes d'une boucle qui contient des champs. Une ligne garde la sienne quand la liste change autour d'elle,
/// et quand un événement change son contenu : par son identifiant, sinon par son contenu, sinon par sa place. Ce que la
/// personne a écrit dans une ligne la suit donc, et une ligne ajoutée part vide.
/// </summary>
public sealed class LignesHumalis
{
    private readonly Dictionary<string, List<(object? contenu, string cle)>> gardees = new();
    private int dernier;

    /// <summary>La liste telle quelle ; l'identité de chacune de ses lignes est retenue pour « Ligne ».</summary>
    public Liste Suivre(object? valeur, object? dans)
    {
        var liste = V.L(valeur);
        var place = dans as string ?? "";
        var avant = gardees.TryGetValue(place, out var lignes) ? lignes : new();
        var prises = new string?[liste.Count];
        var libres = Enumerable.Repeat(true, avant.Count).ToArray();
        for (var i = 0; i < liste.Count && i < avant.Count; i++)
        {
            if (!Memes(liste[i], avant[i].contenu)) continue;
            prises[i] = avant[i].cle;
            libres[i] = false;
        }
        for (var i = 0; i < liste.Count; i++)
        {
            if (prises[i] is not null) continue;
            var j = avant.FindIndex(a => Memes(liste[i], a.contenu));
            while (j >= 0 && !libres[j]) j = avant.FindIndex(j + 1, a => Memes(liste[i], a.contenu));
            if (j < 0) continue;
            prises[i] = avant[j].cle;
            libres[j] = false;
        }
        // Le contenu d'une ligne a changé sur place. Avec un identifiant, une autre valeur est une autre ligne.
        if (avant.Count == liste.Count)
            for (var i = 0; i < liste.Count; i++) if (prises[i] is null && libres[i] && Identifiant(liste[i]).Length == 0) prises[i] = avant[i].cle;
        gardees[place] = liste.Select((v, i) => (v, prises[i] ?? $"{place}{++dernier}/")).ToList();
        return liste;
    }

    /// <summary>Une ligne de la vue, avec son identité.</summary>
    public T Ligne<T>(object? dans, int rang, Func<string, T> ligne) => ligne(gardees[dans as string ?? ""][rang].cle);

    private static bool Memes(object? a, object? b)
    {
        var id = Identifiant(a);
        return id.Length > 0 ? id == Identifiant(b) : Identifiant(b).Length == 0 && V.Egal(a, b);
    }

    private static string Identifiant(object? v) => v is Fiche f && f.TryGetValue("id", out var id) ? V.T(id) : "";
}
`;
