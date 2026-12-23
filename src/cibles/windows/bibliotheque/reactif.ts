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

    /// <summary>L'effet qui la calcule, quand c'est un calcul.</summary>
    internal Effet? CalculePar { get; set; }

    public void Ecrire(object? nouvelle)
    {
        if (Equals(valeur, nouvelle)) return;
        valeur = nouvelle;
        Change?.Invoke(nouvelle);
        // Tous prévenus avant que le premier ne reparte : chacun une fois, avec des valeurs à jour.
        Effet.Lot(() => { foreach (var e in abonnes.ToArray()) e.Planifier(); });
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

    public Effet(Action corps) : this(corps, false, courant is null ? 0 : courant.profondeur + 1) { courant?.enfants.Add(this); }

    private Effet(Action corps, bool racine, int profondeur)
    {
        this.corps = corps;
        this.racine = racine;
        this.profondeur = profondeur;
        Executer();
    }

    /// <summary>La vie d'une page : ce qu'elle crée s'arrête avec elle. Elle-même n'appartient à personne, et rien de ce qu'elle lit ne la refait.</summary>
    public static Effet Racine(Action corps) => new(corps, true, 0);

    /// <summary>Ce qui est créé ici lui appartient ; rien hors d'une réaction.</summary>
    internal static Effet? Proprietaire => courant;

    /// <summary>Un effet que son créateur garde et arrête lui-même (une ligne de liste) ; il passe après « sous », et ce qui y est créé d'abord.</summary>
    internal static Effet Tenu(Action corps, Effet? sous) => new(corps, false, sous is null ? 0 : sous.profondeur + 2);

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
        Jouer();
    }

    /// <summary>Un calcul lu avant son tour : ce dont il dépend, puis lui, se mettent à jour tout de suite.</summary>
    internal void MettreAJour()
    {
        if (fini) return;
        foreach (var s in sources.ToArray()) s.CalculePar?.MettreAJour();
        if (!planifie && !enRetard) return;
        (planifie, enRetard) = (false, false);
        Jouer();
    }

    private void Jouer()
    {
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

    /// <summary>Ce que devient l'erreur d'une réaction relancée : un affichage raté ne coupe pas ce qui l'a changé.</summary>
    public static Action<Exception>? Signaler;

    private static void Vider()
    {
        System.Runtime.ExceptionServices.ExceptionDispatchInfo? echec = null;
        lot++;
        try
        {
            var tours = 0;
            while (file.Count > 0 && tours++ < 100)
            {
                var tries = file.OrderBy(e => e.profondeur).ToList();
                file.Clear();
                foreach (var e in tries)
                {
                    if (!e.planifie) continue;
                    // Une réaction qui échoue n'arrête ni les autres, ni l'action qui a changé la variable (une déconnexion va au bout) : elle est
                    // signalée. Sans personne pour l'entendre, l'erreur est rendue une fois que toutes sont reparties.
                    try { e.Executer(); }
                    catch (Exception erreur)
                    {
                        if (Signaler is { } dire) dire(erreur);
                        else echec ??= System.Runtime.ExceptionServices.ExceptionDispatchInfo.Capture(erreur);
                    }
                }
            }
        }
        finally { lot--; }
        echec?.Throw();
    }
}

/// <summary>« calcul … » écrit dans un bloc : une valeur suivie. Quand elle change, seul ce qui la lit est refait.</summary>
public sealed class Calcul
{
    private readonly Signal valeur = new();
    private readonly Effet effet;

    public Calcul(Func<object?> lire)
    {
        effet = new Effet(() => { var lue = lire(); if (!Pareil(valeur.Valeur, lue)) valeur.Ecrire(lue); });
        valeur.CalculePar = effet;
    }

    public object? Lire()
    {
        effet.MettreAJour();
        return valeur.Lire();
    }

    /// <summary>La même valeur, jusqu'au fond des listes et des fiches. Un texte vide n'est pas rien, « 1 » n'est pas 1.</summary>
    public static bool Pareil(object? a, object? b)
    {
        if (ReferenceEquals(a, b)) return true;
        if (a is null || b is null) return false;
        if (a is IDictionary<string, object?> fa && b is IDictionary<string, object?> fb)
        {
            if (fa.Count != fb.Count) return false;
            foreach (var (cle, v) in fa) if (!fb.TryGetValue(cle, out var autre) || !Pareil(v, autre)) return false;
            return true;
        }
        if (a is IList<object?> la && b is IList<object?> lb)
        {
            if (la.Count != lb.Count) return false;
            for (var i = 0; i < la.Count; i++) if (!Pareil(la[i], lb[i])) return false;
            return true;
        }
        return Equals(a, b);
    }
}

/// <summary>Les lignes d'un « pour chaque » : celle dont la valeur n'a pas changé reste, avec ce qu'elle contient ; les autres sont refaites.</summary>
public sealed class LignesTenues<T>(bool rang, bool total) : IDisposable, ISuspendre where T : class
{
    private sealed record Ligne(object? Valeur, int Rang, int Total, T Rendu, Effet Vie);
    private readonly Effet? sous = Effet.Proprietaire;
    private List<Ligne> lignes = new();

    /// <summary>« rang », « total » : la ligne lit sa place, ou le nombre de lignes ; elle est refaite quand ils changent.</summary>
    public List<T> Refaire(IReadOnlyList<object?> valeurs, Func<T> creer, Action<T, object?, int, int> remplir)
    {
        var (avant, n) = (new List<Ligne?>(lignes), valeurs.Count);
        var gardees = new Ligne?[n];
        bool Convient(Ligne? l, int i) => l is not null && (!rang || l.Rang == i) && (!total || l.Total == n) && Calcul.Pareil(l.Valeur, valeurs[i]);
        // À la même place d'abord, puis ailleurs dans la liste.
        for (var i = 0; i < n && i < avant.Count; i++) if (Convient(avant[i], i)) (gardees[i], avant[i]) = (avant[i], null);
        if (!rang && avant.Count(l => l is not null) * (long)n < 250_000)
            for (var i = 0; i < n; i++)
            {
                if (gardees[i] is not null) continue;
                var j = avant.FindIndex(l => Convient(l, i));
                if (j >= 0) (gardees[i], avant[j]) = (avant[j], null);
            }
        foreach (var l in avant) l?.Vie.Dispose();
        lignes = new List<Ligne>(n);
        for (var k = 0; k < n; k++)
        {
            if (gardees[k] is { } gardee) { lignes.Add(gardee); continue; }
            var (rendu, i) = (creer(), k);
            lignes.Add(new Ligne(valeurs[i], i, n, rendu, Effet.Tenu(() => remplir(rendu, valeurs[i], i, n), sous)));
        }
        return lignes.ConvertAll(l => l.Rendu);
    }

    public void Dispose() { foreach (var l in lignes) l.Vie.Dispose(); lignes.Clear(); }
    public void Suspendre() { foreach (var l in lignes) l.Vie.Suspendre(); }
    public void Reprendre() { foreach (var l in lignes.ToArray()) l.Vie.Reprendre(); }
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
