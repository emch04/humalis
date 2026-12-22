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
        Effet.Courant?.Suivre(this);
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

/// <summary>Un calcul qui suit les variables qu'il lit, relancé quand l'une change.</summary>
public sealed class Effet : IDisposable
{
    [ThreadStatic] private static Effet? courant;
    public static Effet? Courant => courant;

    private readonly Action corps;
    private readonly HashSet<Signal> sources = new();
    private readonly List<IDisposable> enfants = new();
    private readonly int profondeur;
    private bool fini;
    private bool planifie;

    public Effet(Action corps)
    {
        this.corps = corps;
        profondeur = courant is null ? 0 : courant.profondeur + 1;
        courant?.enfants.Add(this);
        Executer();
    }

    /// <summary>Ce qui doit s'arrêter quand la zone qui l'a créé est redessinée (une minuterie).</summary>
    public static void Attacher(IDisposable chose) => courant?.enfants.Add(chose);

    /// <summary>Exécute sans rien suivre : ce qui est lu ici n'abonne pas l'effet courant.</summary>
    public static T SansSuivre<T>(Func<T> lire)
    {
        var avant = courant;
        courant = null;
        try { return lire(); } finally { courant = avant; }
    }

    internal void Suivre(Signal s)
    {
        if (!fini && sources.Add(s)) s.Abonner(this);
    }

    private void Executer()
    {
        if (fini) return;
        planifie = false;
        Nettoyer();
        var avant = courant;
        courant = this;
        try { corps(); } finally { courant = avant; }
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

    // Les changements d'un même geste sont regroupés : chaque effet repart une fois, les parents d'abord.
    private static readonly List<Effet> file = new();
    private static int lot;

    internal void Planifier()
    {
        if (fini || planifie) return;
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
/// et quand un événement modifie sa fiche : par son identifiant, sinon par son contenu, sinon par sa place. Un autre texte ou un
/// autre nombre est une autre ligne. Ce que la personne a écrit dans une ligne la suit donc, et une ligne ajoutée part vide.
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
        // Une fiche modifiée sur place. Un autre identifiant, un autre texte ou un autre nombre est une autre ligne.
        if (avant.Count == liste.Count)
            for (var i = 0; i < liste.Count; i++) if (prises[i] is null && libres[i] && liste[i] is Fiche && Identifiant(liste[i]).Length == 0) prises[i] = avant[i].cle;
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
