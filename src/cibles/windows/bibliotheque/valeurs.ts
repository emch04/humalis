/**
 * Les valeurs Humalis en C# : rien (null), un nombre (double), un décimal exact (decimal),
 * des octets (byte[]), un texte, vrai ou faux,
 * une liste et une fiche. Les opérations du langage (additionner, comparer, filtrer,
 * écrire un nombre ou une date à la française) sont des fonctions de la classe V.
 */
import { DUREES_CS } from '../../commun/depuis.js';
import { DATES_CS } from '../../commun/dates.js';
import { DECIMAUX_OCTETS_CS } from './decimaux-octets.js';
import { MATHS_EXACTES_CS } from './maths-exactes.js';
import { ALGEBRE_CS } from './algebre.js';
import { STATISTIQUES_CS } from './statistiques.js';
import { FOURIER_CS } from './fourier.js';
import { EDO_CS } from './edo.js';

export const VALEURS_CS = String.raw`// Produit par Humalis : les valeurs du langage et leurs opérations.
using System;
using System.Collections;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Numerics;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Threading.Tasks;

namespace Humalis;

/// <summary>Une liste Humalis.</summary>
public sealed class Liste : List<object?>
{
    public Liste() { }
    public Liste(IEnumerable<object?> elements) : base(elements) { }
}

/// <summary>Une fiche Humalis : des champs nommés (une donnée du serveur, ou « fiche avec … »).</summary>
public sealed class Fiche : Dictionary<string, object?>
{
    public Fiche() : base(StringComparer.Ordinal) { }
    public Fiche(IDictionary<string, object?> champs) : base(champs, StringComparer.Ordinal) { }
}

/// <summary>Une erreur montrée à la personne (un refus du serveur, une coupure).</summary>
public sealed class ErreurHumalis : Exception
{
    public bool SansReseau { get; }
    /// <summary>Le statut d'une réponse refusée (« erreur.statut » : 401, 429…) ; rien sans réponse.</summary>
    public int? Statut { get; }
    public ErreurHumalis(string message, bool sansReseau = false, int? statut = null) : base(message) { SansReseau = sansReseau; Statut = statut; }
}

/// <summary>Une fonction passée comme valeur (« double », « (n donne n * 2) ») : combien de valeurs elle reçoit, et son calcul.</summary>
public sealed class FonctionHumalis
{
    public int Nombre { get; }
    public Func<object?[], object?> Corps { get; }
    public FonctionHumalis(int nombre, Func<object?[], object?> corps) { Nombre = nombre; Corps = corps; }
    public override string ToString() => "une fonction";
}

public static partial class V
{
    /// <summary>« erreur.statut » : le statut de la réponse refusée ; rien sans réponse, ou pour une autre erreur.</summary>
    public static object? StatutDe(Exception erreur) => erreur is ErreurHumalis { Statut: { } statut } ? (double)statut : null;

    public static readonly CultureInfo Fr = CultureInfo.GetCultureInfo("fr-FR");
    private static readonly Random hasard = new();
${DECIMAUX_OCTETS_CS}

    // ─── Lire une valeur ─────────────────────────────────────────────────

    public static double N(object? v) => v switch
    {
        null => 0,
        double d => d,
        int i => i,
        long l => l,
        bool b => b ? 1 : 0,
        string s => LireNombre(s),
        _ => 0,
    };

    /// <summary>Un nombre écrit à la française (« 4,5 ») ou à l'anglaise ; 0 pour ce qui n'en est pas un.</summary>
    public static double LireNombre(string texte)
    {
        var propre = texte.Trim().Replace(" ", "").Replace(" ", "").Replace(" ", "").Replace(',', '.');
        return double.TryParse(propre, NumberStyles.Float, CultureInfo.InvariantCulture, out var d) ? d : 0;
    }

    public static bool B(object? v) => v switch
    {
        null => false,
        bool b => b,
        double d => d != 0 && !double.IsNaN(d),
        long l => l != 0,
        int i => i != 0,
        string s => s.Length > 0,
        ICollection c => c.Count > 0,
        _ => true,
    };

    private static readonly HashSet<string> refusDits = new();
    /// <summary>Écrit un refus au journal ; l'application y met la ligne Humalis (HumalisLignes.Installer).</summary>
    public static Action<Exception> NoterRefus = e => System.Diagnostics.Trace.WriteLine("Humalis : " + e.Message);

    /// <summary>Une valeur lue pendant l'affichage : une date illisible, une position hors de la liste, un texte qui n'est pas un nombre donnent une valeur vide, et le journal dit pourquoi. Dans une action, la même erreur arrive à « essayer », ou s'affiche.</summary>
    public static object? OuVide(Func<object?> lire) => OuVide<object?>(lire, null);

    public static T OuVide<T>(Func<T> lire, T vide)
    {
        try { return lire(); }
        catch (Exception e) when (e is not OperationCanceledException)
        {
            bool neuf;
            lock (refusDits) neuf = refusDits.Count < 200 && refusDits.Add(e.Message);
            if (neuf) NoterRefus(e);
            return vide;
        }
    }

    public static string T(object? v) => v switch
    {
        null => "",
        string s => s,
        bool b => b ? "vrai" : "faux",
        decimal d => FormaterDecimal(d),
        byte[] o => string.Join(", ", o),
        double d => TexteNombreJs(d),
        int or long => Brut(v),
        Liste l => string.Join(", ", l.Select(T)),
        Fiche f => f.TryGetValue("nom", out var nom) ? T(nom) : "",
        _ => v.ToString() ?? "",
    };

    /// <summary>La liste d'une valeur ; une liste vide pour ce qui n'en est pas une.</summary>
    public static Liste L(object? v) => v as Liste ?? (v is IEnumerable<object?> e && v is not string ? new Liste(e) : new Liste());

    /// Une suite paresseuse (« rend suite de … », « produire n ») : parcourue à la demande sans la matérialiser.
    public static IEnumerable<object?> Suite(object? v) => v as IEnumerable<object?> ?? Array.Empty<object?>();

    // ─── Calculer ────────────────────────────────────────────────────────

    public static object? Plus(object? a, object? b) => a is string || b is string ? T(a) + T(b) : N(a) + N(b);
    public static object? Moins(object? a, object? b) => N(a) - N(b);
    public static object? Fois(object? a, object? b) => N(a) * N(b);
    // Par zéro : l'infini, ou « pas un nombre » pour 0 / 0, comme sur toutes les cibles (jamais 0) ; l'affichage n'écrit rien.
    public static object? Divise(object? a, object? b) => N(a) / N(b);

    /// <summary>« + », « - », « * » entre nombres entiers (long) : exacts, et une erreur qui le dit au-delà du plus grand long.</summary>
    public static long PlusEntier(long a, long b) { try { return checked(a + b); } catch (OverflowException) { throw Depassement("+"); } }
    public static long MoinsEntier(long a, long b) { try { return checked(a - b); } catch (OverflowException) { throw Depassement("-"); } }
    public static long FoisEntier(long a, long b) { try { return checked(a * b); } catch (OverflowException) { throw Depassement("*"); } }
    static OverflowException Depassement(string operation) => new($"« {operation} » : le résultat dépasse le plus grand nombre entier (9 223 372 036 854 775 807).");

    /// <summary>« quotient de a par b » entre nombres entiers : la division entière, arrondie vers zéro, exacte.</summary>
    public static long QuotientEntier(long a, long b)
    {
        if (b == 0) throw new DivideByZeroException($"« quotient de {a} par 0 » : on ne divise pas par zéro.");
        if (a == long.MinValue && b == -1) throw Depassement("quotient");
        return a / b;
    }

    /// <summary>« reste de a par b » entre nombres entiers : le signe suit celui de a.</summary>
    public static long ResteEntier(long a, long b)
    {
        if (b == 0) throw new DivideByZeroException($"« reste de {a} par 0 » : on ne divise pas par zéro.");
        return b == -1 ? 0 : a % b;
    }

    /// <summary>
    /// « arrondi de x a 2 chiffres » : la moitié s'éloigne de zéro, sur le nombre tel qu'il s'écrit (1,005 donne 1,01,
    /// alors que 1,005 × 100 vaut 100,49999999999999 en machine). Loin d'une moitié, la multiplication suffit.
    /// </summary>
    public static double Arrondi(object? v, int chiffres = 0)
    {
        var n = N(v);
        if (!double.IsFinite(n) || n == Math.Truncate(n)) return n;
        double absolu = Math.Abs(n), signe = n < 0 ? -1 : 1;
        if (chiffres <= 22)
        {
            double facteur = Math.Pow(10, chiffres), p = absolu * facteur;
            if (p < 1099511627776.0 && Math.Abs(p - Math.Floor(p) - 0.5) > 1e-3)
            {
                var proche = Math.Floor(p + 0.5) / facteur;
                return proche == 0 ? 0 : signe * proche;
            }
        }
        var ecrit = TexteNombreJs(absolu);
        var exposant = 0;
        var e = ecrit.IndexOf('e');
        if (e >= 0) { exposant = int.Parse(ecrit[(e + 1)..], CultureInfo.InvariantCulture); ecrit = ecrit[..e]; }
        var point = ecrit.IndexOf('.');
        var suite = ecrit.Replace(".", "");
        var garde = (point >= 0 ? point : ecrit.Length) + exposant + chiffres;
        if (garde >= suite.Length) return n;
        if (garde < 0) return 0;
        var entier = (garde == 0 ? 0 : ulong.Parse(suite[..garde], CultureInfo.InvariantCulture)) + (suite[garde] >= '5' ? 1UL : 0UL);
        return entier == 0 ? 0 : signe * double.Parse(entier.ToString(CultureInfo.InvariantCulture) + "e-" + chiffres.ToString(CultureInfo.InvariantCulture), CultureInfo.InvariantCulture);
    }

    /// « de 1 a 3 » : les entiers du début à la fin (rien si la fin est plus petite), 10 000 au plus.
    public static Liste Intervalle(object? debut, object? fin)
    {
        double a = N(debut), b = N(fin);
        if (double.IsNaN(a) || double.IsNaN(b) || double.IsInfinity(a) || double.IsInfinity(b)) return ListeDe();
        var bas = (int)Math.Floor(a);
        var haut = Math.Min((int)Math.Floor(b), bas + 9_999);
        var nombres = new List<object?>();
        for (var n = bas; n <= haut; n++) nombres.Add((double)n);
        return ListeDe(nombres.ToArray());
    }

    public static double Hasard(object? minimum, object? maximum)
    {
        var bas = (int)Math.Ceiling(N(minimum));
        var haut = (int)Math.Floor(N(maximum));
        return haut < bas ? bas : hasard.Next(bas, haut + 1);
    }

    // ─── Comparer ────────────────────────────────────────────────────────

    public static bool Egal(object? a, object? b)
    {
        if (ReferenceEquals(a, b)) return true;
        if (a is null || b is null) return a is not Liste && b is not Liste && a is not Fiche && b is not Fiche && Vide(a) && Vide(b);
        if (a is Liste la && b is Liste lb)
        {
            if (la.Count != lb.Count) return false;
            for (var i = 0; i < la.Count; i++) if (!Egal(la[i], lb[i])) return false;
            return true;
        }
        if (a is Liste || b is Liste) return false;
        if (a is Fiche fa && b is Fiche fb)
        {
            if (fa.Count != fb.Count) return false;
            foreach (var (cle, valeur) in fa)
                if (!fb.TryGetValue(cle, out var autre) || !Egal(valeur, autre)) return false;
            return true;
        }
        if (a is Fiche || b is Fiche) return false;
        if (a is bool || b is bool) return B(a) == B(b);
        // Deux nombres entiers : égaux chiffre à chiffre, même au-delà de 2⁵³.
        if (a is long ea && b is long eb) return ea == eb;
        if (a is double || a is int || a is long || b is double || b is int || b is long) return EstNombre(a) && EstNombre(b) && N(a) == N(b);
        if (a is string || b is string) return T(a) == T(b);
        return Equals(a, b);
    }

    public static bool EstNombre(object? v) => v is double || v is int || v is long || (v is string s && s.Trim().Length > 0 && double.TryParse(s.Trim().Replace(',', '.'), NumberStyles.Float, CultureInfo.InvariantCulture, out _));

    /// <summary>Négatif, zéro ou positif : des nombres comparés comme des nombres, des textes dans l'ordre du français.</summary>
    public static int Comparer(object? a, object? b)
    {
        if (a is long ea && b is long eb) return ea.CompareTo(eb);
        if ((a is double || a is null) && (b is double || b is null)) return N(a).CompareTo(N(b));
        if (EstNombre(a) && EstNombre(b)) return N(a).CompareTo(N(b));
        return string.Compare(T(a), T(b), Fr, CompareOptions.None);
    }

    /// <summary>« Pas un nombre » (0 / 0) n'est ni plus petit ni plus grand que rien, comme sur toutes les cibles ; CompareTo, lui, le range avant tout.</summary>
    private static bool Comparables(object? a, object? b) => a is not double.NaN && b is not double.NaN;
    public static bool PlusPetit(object? a, object? b) => Comparables(a, b) && Comparer(a, b) < 0;
    public static bool PlusGrand(object? a, object? b) => Comparables(a, b) && Comparer(a, b) > 0;
    public static bool AuPlus(object? a, object? b) => Comparables(a, b) && Comparer(a, b) <= 0;
    public static bool AuMoins(object? a, object? b) => Comparables(a, b) && Comparer(a, b) >= 0;

    /// <summary>« est rien » pour une valeur écrite sur place : la question se pose à l'exécution.</summary>
    public static bool Rien(object? v) => v is null;
    public static bool Vide(object? v) => v switch
    {
        null => true,
        string s => s.Trim().Length == 0,
        ICollection c => c.Count == 0,
        _ => false,
    };

    public static bool Contient(object? dans, object? cherche)
    {
        if (dans is Liste l) return l.Any(e => Egal(e, cherche));
        // Une recherche vide trouve tout, comme sur le web ; majuscules et minuscules comptent, comme sur les autres cibles.
        var texte = T(cherche);
        return texte.Length == 0 || T(dans).Contains(texte, StringComparison.Ordinal);
    }

    /// <summary>Vrai si le texte suit le modèle (une expression régulière).</summary>
    public static bool Correspond(object? v, string motif) => System.Text.RegularExpressions.Regex.IsMatch(T(v).Trim(), motif);

    public static bool CommencePar(object? texte, object? debut) => T(texte).StartsWith(T(debut), StringComparison.Ordinal);
    public static bool FinitPar(object? texte, object? fin) => T(texte).EndsWith(T(fin), StringComparison.Ordinal);

    // ─── Fiches ──────────────────────────────────────────────────────────

    /// <summary>Le champ d'une fiche ; « prixAvant » se lit aussi « prix_avant ».</summary>
    public static object? Champ(object? objet, string nom)
    {
        if (objet is not Fiche f) return null;
        if (f.TryGetValue(nom, out var v)) return v;
        var serpent = string.Concat(nom.Select((c, i) => char.IsUpper(c) && i > 0 ? "_" + char.ToLowerInvariant(c) : c.ToString()));
        return f.TryGetValue(serpent, out v) ? v : null;
    }

    public static Fiche FicheDe(params (string nom, object? valeur)[] champs)
    {
        var f = new Fiche();
        foreach (var (nom, valeur) in champs) f[nom] = valeur;
        return f;
    }

    /// <summary>Une copie de la fiche où le champ (et ses sous-champs) change : la variable est ensuite remplacée.</summary>
    public static Fiche AvecChamp(object? objet, string[] chemin, object? valeur)
    {
        var copie = objet is Fiche f ? new Fiche(f) : new Fiche();
        if (chemin.Length == 1) copie[chemin[0]] = valeur;
        else copie[chemin[0]] = AvecChamp(Champ(copie, chemin[0]), chemin[1..], valeur);
        return copie;
    }

    // ─── Listes ──────────────────────────────────────────────────────────

    public static double Compte(object? v) => v switch { ICollection c => c.Count, string s => s.Length, _ => 0 };

    public static Liste ListeDe(params object?[] elements) => new(elements);

    public static Liste Ajouter(object? liste, object? valeur) => new(L(liste)) { valeur };

    /// « ajouter … à l » dans une fonction : sa propre liste grandit sur place.
    /// <summary>« ajouter x a vus » quand vus est un ensemble : x seulement s'il n'y est pas.</summary>
    public static Liste AjouterUnique(object? liste, object? valeur) => Contient(liste, valeur) ? new Liste(L(liste)) : Ajouter(liste, valeur);

    public static Liste AjouterSurPlace(object? liste, object? valeur)
    {
        var modifiable = liste as Liste ?? new Liste(L(liste));
        modifiable.Add(valeur);
        return modifiable;
    }

    /// Une liste recopiée : celle qu'une fonction change sur place n'est vue de personne d'autre.
    public static object? Copie(object? v) => v switch { Liste l => new Liste(l), Fiche f => new Fiche(f), _ => v };

    static bool PositionValide(double position, int taille) =>
        !double.IsNaN(position) && !double.IsInfinity(position) && position == Math.Floor(position) && position >= 1 && position <= taille;

    /// Pourquoi une position ne convient pas à une liste : elle est vide, ou va de 1 à sa taille.
    static string PositionRefusee(double position, int taille)
    {
        if (double.IsNaN(position) || double.IsInfinity(position) || position != Math.Floor(position)) return $"« element {Nombre(position)} de … » : la position est un nombre entier.";
        return taille == 0 ? $"« element {position:0} de … » : la liste est vide." : $"« element {position:0} de … » : la liste a {taille} élément{(taille > 1 ? "s" : "")}, de la position 1 à {taille}.";
    }

    /// « element 3 de nombres » : l'élément à cette position (la première est 1) ; hors de la liste, une erreur qui le dit.
    public static object? Element(object? position, object? liste)
    {
        var elements = L(liste);
        var p = N(position);
        if (!PositionValide(p, elements.Count)) throw new ArgumentOutOfRangeException(null, PositionRefusee(p, elements.Count));
        return elements[(int)p - 1];
    }

    /// « changer element 3 de nombres par v » dans une page : une nouvelle liste, pour que la page voie le changement.
    public static Liste AvecElement(object? liste, object? position, object? valeur)
    {
        var copie = new Liste(L(liste));
        var p = N(position);
        if (!PositionValide(p, copie.Count)) throw new ArgumentOutOfRangeException(null, PositionRefusee(p, copie.Count));
        copie[(int)p - 1] = valeur;
        return copie;
    }

    /// « changer element 3 de nombres par v » dans une fonction : sa propre liste change sur place.
    public static Liste ChangerElementSurPlace(object? liste, object? position, object? valeur)
    {
        var modifiable = liste as Liste ?? new Liste(L(liste));
        var p = N(position);
        if (!PositionValide(p, modifiable.Count)) throw new ArgumentOutOfRangeException(null, PositionRefusee(p, modifiable.Count));
        modifiable[(int)p - 1] = valeur;
        return modifiable;
    }

    /// « liste de 10 fois 0 » : n fois la même valeur.
    public static Liste ListeDeFois(object? nombre, object? valeur)
    {
        var n = N(nombre);
        if (double.IsNaN(n) || double.IsInfinity(n) || n != Math.Floor(n) || n < 0) throw new ArgumentOutOfRangeException(null, $"« liste de {Nombre(n)} fois … » : le nombre d'éléments est un entier, zéro ou plus.");
        var elements = new Liste();
        elements.Capacity = (int)n;
        for (var i = 0; i < (int)n; i++) elements.Add(valeur);
        return elements;
    }

    // ─── Le texte, le JSON et les dictionnaires ──────────────────────────

    // Les puissances de deux normales peuvent avoir des marges d'arrondi inégales.
    // Examiner leurs deux décimaux voisins évite de dépendre de ces marges dans le formateur natif.
    private static string EcritPuissanceDeDeux(double nombre)
    {
        var exposant = Math.ILogB(nombre);
        var echelle = Math.Max(0, -exposant);
        var coefficient = exposant < 0 ? BigInteger.Pow(5, echelle) : BigInteger.One << exposant;
        var culture = CultureInfo.InvariantCulture;
        var chiffres = coefficient.ToString(culture);
        var decalage = chiffres.Length - 1;
        var diviseur = BigInteger.Pow(10, decalage);
        for (var precision = 1; precision <= 17 && decalage >= 0; precision++, decalage--, diviseur /= 10)
        {
            var bas = BigInteger.DivRem(coefficient, diviseur, out var reste);
            var haut = bas + 1;
            var milieu = (reste * 2).CompareTo(diviseur);
            var arrondirEnHaut = milieu > 0 || (milieu == 0 && !bas.IsEven);
            var suffixe = "e" + (decalage - echelle).ToString(culture);
            var proche = (arrondirEnHaut ? haut : bas).ToString(culture) + suffixe;
            if (double.Parse(proche, culture) == nombre) return proche;
            var voisin = (arrondirEnHaut ? bas : haut).ToString(culture) + suffixe;
            if (double.Parse(voisin, culture) == nombre) return voisin;
        }
        return chiffres + "e" + (-echelle).ToString(culture);
    }

    /// <summary>
    /// Un nombre écrit comme JavaScript l'écrit (String(x)) : les chiffres les plus courts qui redonnent le nombre
    /// (format général sans précision de .NET), puis les seuils et l'exposant de JavaScript (1e+21, 1e-7, 0.000001, 100).
    /// </summary>
    public static string TexteNombreJs(double x)
    {
        if (double.IsNaN(x)) return "NaN";
        if (double.IsInfinity(x)) return x < 0 ? "-Infinity" : "Infinity";
        if (x == 0) return "0";
        var absolu = Math.Abs(x);
        var mantisseBinaire = BitConverter.DoubleToInt64Bits(absolu) & 0x000f_ffff_ffff_ffffL;
        var ecrit = mantisseBinaire == 0 && (absolu < 1 || absolu >= 9007199254740992d)
            ? EcritPuissanceDeDeux(absolu)
            : absolu.ToString("g", CultureInfo.InvariantCulture);
        var mantisse = ecrit;
        var exposant = 0;
        var e = ecrit.IndexOf('e');
        if (e >= 0)
        {
            mantisse = ecrit[..e];
            exposant = int.Parse(ecrit[(e + 1)..], CultureInfo.InvariantCulture);
        }
        var point = mantisse.IndexOf('.');
        var entier = point >= 0 ? mantisse[..point] : mantisse;
        var chiffres = entier + (point >= 0 ? mantisse[(point + 1)..] : "");
        var n = entier.Length + exposant;
        while (chiffres.Length > 1 && chiffres[0] == '0') { chiffres = chiffres[1..]; n--; }
        chiffres = chiffres.TrimEnd('0');
        if (chiffres.Length == 0) chiffres = "0";
        var k = chiffres.Length;
        string texte;
        if (k <= n && n <= 21) texte = chiffres + new string('0', n - k);
        else if (0 < n && n <= 21) texte = chiffres[..n] + "." + chiffres[n..];
        else if (-6 < n && n <= 0) texte = "0." + new string('0', -n) + chiffres;
        else
        {
            var exp = n - 1;
            texte = (k == 1 ? chiffres : chiffres[..1] + "." + chiffres[1..]) + "e" + (exp >= 0 ? "+" : "-") + Math.Abs(exp).ToString(CultureInfo.InvariantCulture);
        }
        return x < 0 ? "-" + texte : texte;
    }

    /// Comme JavaScript l'écrit : 3 (pas 3,0), un texte tel quel, une liste ou une fiche en JSON.
    public static string Brut(object? v) => v switch
    {
        null => "",
        decimal d => FormaterDecimal(d),
        double d => TexteNombreJs(d),
        int i => i.ToString(CultureInfo.InvariantCulture),
        long l => l.ToString(CultureInfo.InvariantCulture),
        bool b => b ? "true" : "false",
        string s => s,
        Liste or Fiche or byte[] => EcrireJson(v),
        _ => v.ToString() ?? "",
    };

    internal static string Extrait(object? v)
    {
        var t = Brut(v);
        var lettres = t.EnumerateRunes().ToArray();
        return lettres.Length > 40 ? string.Concat(lettres.Take(39).Select(r => r.ToString())) + "…" : t;
    }

    /// « decouper t par "," » : les morceaux du texte ; par "" : chaque caractère.
    public static Liste Decouper(object? texte, object? separateur)
    {
        var t = Brut(texte);
        var s = Brut(separateur);
        if (s.Length == 0) return new Liste(t.EnumerateRunes().Select(r => (object?)r.ToString()));
        return new Liste(t.Split(s).Select(m => (object?)m));
    }

    /// « joindre l avec ", " » : les éléments, mis bout à bout.
    public static string Joindre(object? liste, object? separateur)
    {
        if (liste is not Liste l) throw new ArgumentException($"« joindre … avec » joint une liste ; {Extrait(liste)} n'en est pas une.");
        return string.Join(Brut(separateur), l.Select(Brut));
    }

    /// « caractere 3 de t », « caracteres 2 a 5 de t » : les positions vont de 1 à la longueur du texte.
    public static string Caracteres(object? texte, object? debut, object? fin = null)
    {
        var lettres = Brut(texte).EnumerateRunes().ToArray();
        double a = N(debut);
        double? b = fin is null ? null : N(fin);
        var mot = b is null ? $"caractere {Brut(a)}" : $"caracteres {Brut(a)} a {Brut(b)}";
        foreach (var p in b is null ? new[] { a } : new[] { a, b.Value })
        {
            if (double.IsNaN(p) || double.IsInfinity(p) || p != Math.Floor(p) || p < 1 || p > lettres.Length)
            {
                var taille = lettres.Length == 0 ? "le texte est vide" : $"le texte a {lettres.Length} caractère{(lettres.Length > 1 ? "s" : "")}, de la position 1 à {lettres.Length}";
                throw new ArgumentOutOfRangeException(null, $"« {mot} de … » : {(p == Math.Floor(p) ? taille : "la position est un nombre entier")}.");
            }
        }
        var de = (int)a - 1;
        var jusqua = b is null ? (int)a : (int)b.Value;
        return jusqua <= de ? "" : string.Concat(lettres.Skip(de).Take(jusqua - de).Select(r => r.ToString()));
    }

    /// « place de "x" dans t » : la position du premier « x », à partir de 1 ; 0 s'il n'y est pas.
    public static double Place(object? cherche, object? texte)
    {
        var t = Brut(texte);
        var ici = t.IndexOf(Brut(cherche), StringComparison.Ordinal);
        return ici < 0 ? 0 : t[..ici].EnumerateRunes().Count() + 1;
    }

    /// « sans espaces de t ».
    public static string SansEspaces(object? texte) => Brut(texte).Trim();

    /// « en nombre de "4,5" » : la virgule ou le point, et les espaces des milliers, sont acceptés.
    public static double EnNombre(object? texte)
    {
        if (texte is double d) return d;
        if (texte is decimal exact) return double.Parse(EcritDecimal(exact), CultureInfo.InvariantCulture);
        var ecrit = string.Concat(Brut(texte).Trim().Where(c => !char.IsWhiteSpace(c)));
        var virgule = ecrit.IndexOf(',');
        if (virgule >= 0) ecrit = ecrit[..virgule] + "." + ecrit[(virgule + 1)..];
        if (ecrit.Length == 0 || !double.TryParse(ecrit, NumberStyles.Float, CultureInfo.InvariantCulture, out var n) || double.IsNaN(n) || double.IsInfinity(n))
            throw new FormatException($"« en nombre de » : « {Extrait(texte)} » n'est pas un nombre.");
        return n;
    }

    static object? ValeurDuJson(JsonElement e) => e.ValueKind switch
    {
        JsonValueKind.Object => FicheDuJson(e, ValeurDuJson),
        JsonValueKind.Array => new Liste(e.EnumerateArray().Select(ValeurDuJson)),
        JsonValueKind.String => e.GetString(),
        JsonValueKind.Number => e.GetDouble(),
        JsonValueKind.True => true,
        JsonValueKind.False => false,
        _ => null,
    };

    /// « lire json t » : la valeur écrite en JSON.
    public static object? LireJson(object? texte)
    {
        try
        {
            using var document = JsonDocument.Parse(Brut(texte));
            return ValeurDuJson(document.RootElement);
        }
        catch (Exception erreur) when (erreur is JsonException or InvalidOperationException)
        {
            throw new FormatException($"« lire json » : ce texte n'est pas du JSON valide ({erreur.Message}).");
        }
    }

    static string TexteJson(string t)
    {
        var b = new StringBuilder("\"");
        foreach (var c in t)
        {
            switch (c)
            {
                case '\u0022': b.Append("\\\""); break;
                case '\\': b.Append("\\\\"); break;
                case '\n': b.Append("\\n"); break;
                case '\r': b.Append("\\r"); break;
                case '\t': b.Append("\\t"); break;
                case '\b': b.Append("\\b"); break;
                case '\f': b.Append("\\f"); break;
                default:
                    if (c < 0x20) b.Append("\\u").Append(((int)c).ToString("x4"));
                    else b.Append(c);
                    break;
            }
        }
        return b.Append('\u0022').ToString();
    }

    /// « en json de v » : la valeur écrite en JSON, comme JavaScript, les clés dans l'ordre alphabétique.
    public static string EcrireJson(object? v) => v switch
    {
        null => "null",
        bool b => b ? "true" : "false",
        decimal d => TexteJson(EcritDecimal(d)),
        byte[] o => JsonOctets(o),
        double d => double.IsNaN(d) || double.IsInfinity(d) ? "null" : Brut(d),
        int or long => Brut(v),
        string s => TexteJson(s),
        Fiche f => "{" + string.Join(",", f.OrderBy(p => p.Key, StringComparer.Ordinal).Select(p => TexteJson(p.Key) + ":" + EcrireJson(p.Value))) + "}",
        Liste l => "[" + string.Join(",", l.Select(EcrireJson)) + "]",
        _ => TexteJson(v.ToString() ?? ""),
    };

    /// « dictionnaire vide ».
    public static Fiche Dictionnaire() => new();

    static Fiche DictionnaireLu(object? d, string mot) =>
        d as Fiche ?? throw new ArgumentException($"« {mot} » lit un dictionnaire ; {Extrait(d)} n'en est pas un (variable compte = dictionnaire vide).");

    /// « valeur de cle dans d » : rien si la clé n'y est pas.
    public static object? ValeurDans(object? cle, object? d) => DictionnaireLu(d, "valeur de … dans").TryGetValue(Brut(cle), out var v) ? v : null;

    /// « cles de d » : dans l'ordre alphabétique (le même sur toutes les cibles).
    public static Liste Cles(object? d) => new(DictionnaireLu(d, "cles de").Keys.OrderBy(k => k, StringComparer.Ordinal).Select(k => (object?)k));

    /// « d a la cle k ».
    public static bool ALaCle(object? cle, object? d) => DictionnaireLu(d, "a la cle").ContainsKey(Brut(cle));

    /// « changer valeur de cle dans d par v » dans une page : un nouveau dictionnaire, pour que la page voie le changement.
    /// <summary>« retirer la cle k de d » : un nouveau dictionnaire, sans cette clé.</summary>
    public static Fiche SansCle(object? d, object? cle)
    {
        var copie = new Fiche(DictionnaireLu(d, "retirer la cle … de"));
        copie.Remove(Brut(cle));
        return copie;
    }

    public static Fiche AvecValeur(object? d, object? cle, object? valeur)
    {
        var copie = new Fiche(DictionnaireLu(d, "changer valeur de … dans"));
        copie[Brut(cle)] = valeur;
        return copie;
    }

    /// « changer valeur de cle dans d par v » dans une fonction : son propre dictionnaire change sur place.
    public static Fiche ChangerValeurSurPlace(object? d, object? cle, object? valeur)
    {
        var modifiable = DictionnaireLu(d, "changer valeur de … dans");
        modifiable[Brut(cle)] = valeur;
        return modifiable;
    }

    /// « pour chaque n de 1 a fin » dans une fonction : tous les entiers du début à la fin, sans plafond.
    public static IEnumerable<object?> TousLesEntiers(object? debut, object? fin)
    {
        double a = N(debut), b = N(fin);
        if (double.IsNaN(a) || double.IsNaN(b) || double.IsInfinity(a) || double.IsInfinity(b)) yield break;
        for (var n = Math.Floor(a); n <= Math.Floor(b); n++) yield return n;
    }

    /// « racine de x » : un nombre négatif n'a pas de racine.
    public static double Racine(object? v)
    {
        var n = N(v);
        if (n < 0) throw new ArgumentOutOfRangeException(null, $"« racine de {Nombre(n)} » : un nombre négatif n'a pas de racine.");
        return Math.Sqrt(n);
    }

    /// « reste de a par b » : le signe suit celui de a.
    public static double Reste(object? a, object? b)
    {
        double x = N(a), y = N(b);
        if (y == 0) throw new DivideByZeroException($"« reste de {Nombre(x)} par 0 » : on ne divise pas par zéro.");
        return x % y;
    }

    /// « quotient de a par b » : la division entière, arrondie vers zéro.
    public static double Quotient(object? a, object? b)
    {
        double x = N(a), y = N(b);
        if (y == 0) throw new DivideByZeroException($"« quotient de {Nombre(x)} par 0 » : on ne divise pas par zéro.");
        return Math.Truncate(x / y);
    }

    public static Liste Retirer(object? liste, object? valeur)
    {
        var copie = new Liste(L(liste));
        var rang = copie.FindIndex(e => Egal(e, valeur));
        if (rang >= 0) copie.RemoveAt(rang);
        return copie;
    }

    public static Liste Filtrer(object? liste, Func<object?, bool> garder) => new(L(liste).Where(garder));

    public static Liste Champs(object? liste, string champ) => new(L(liste).Select(e => Champ(e, champ)));

    public static Liste Trier(object? liste, string? champ, bool decroissant)
    {
        var tries = L(liste).Select((e, rang) => (e, rang)).ToList();
        tries.Sort((x, y) =>
        {
            var c = Comparer(champ is null ? x.e : Champ(x.e, champ), champ is null ? y.e : Champ(y.e, champ));
            if (decroissant) c = -c;
            return c != 0 ? c : x.rang.CompareTo(y.rang);
        });
        return new Liste(tries.Select(t => t.e));
    }

    // ─── Les nombres, les dates et les motifs ───────────────────────────

    public static double Puissance(object? b, object? e) => MathsExactes.Puissance(N(b), N(e));
    public static double ValeurAbsolue(object? n) => Math.Abs(N(n));
    public static double ArrondiInferieur(object? n) => Math.Floor(N(n));
    public static double ArrondiSuperieur(object? n) => Math.Ceiling(N(n));
    public static double Sinus(object? n) => MathsExactes.Sinus(N(n));
    public static double Cosinus(object? n) => MathsExactes.Cosinus(N(n));
    public static double Pi() => Math.PI;

    // ─── Les ensembles, les nombres, les listes, les dates, l'empreinte, base64 et CSV ───

    static Liste CollectionLue(string mot, object? v) => v as Liste ?? (v is IEnumerable<object?> e && v is not string ? new Liste(e) : throw new ArgumentException($"« {mot} » lit une liste ou un ensemble ; {Extrait(v)} n'en est pas un."));

    /// <summary>« (nombre entre -90 et 90) » : vérifié à l'entrée d'une fonction.</summary>
    public static void Bornes(object? v, double min, double max, string ou)
    {
        var n = N(v);
        if (n < min || n > max) throw new ArgumentException($"{ou} un nombre entre {min} et {max} ; {Extrait(v)} n'y est pas.");
    }

    /// <summary>Une valeur passée à un « (nombre entier) » ou rendue par « rend nombre entier » : un long ; une virgule est une erreur qui dit où.</summary>
    public static long Entier(object? v, string ou)
    {
        if (v is long l) return l;
        if (v is int i) return i;
        var n = N(v);
        if (n != Math.Floor(n) || double.IsInfinity(n) || Math.Abs(n) >= 9.2e18) throw new ArgumentException($"{ou} attend un nombre entier ; {Extrait(v)} n'en est pas un.");
        return (long)n;
    }

    /// <summary>« (nombre entier ou rien) » : rien reste rien.</summary>
    public static long? EntierOuRien(object? v, string ou) => v is null ? null : Entier(v, ou);

    /// <summary>« (liste de nombres entiers) » : une liste dont chaque élément est un long.</summary>
    public static Liste ListeEntiers(object? v, string ou) => new(L(v).Select(e => (object?)Entier(e, ou)));

    /// <summary>« ensemble de l » : chaque valeur une fois, dans l'ordre où elle apparaît.</summary>
    public static Liste EnsembleDe(object? l)
    {
        var resultat = new Liste();
        foreach (var v in CollectionLue("ensemble de", l)) if (!Contient(resultat, v)) resultat.Add(v);
        return resultat;
    }
    public static Liste EnsembleVide() => new();
    public static Liste SansDoublons(object? l) => EnsembleDe(CollectionLue("sans doublons de", l));
    public static Liste Union(object? a, object? b) => EnsembleDe(new Liste(CollectionLue("union de", a).Concat(CollectionLue("union de … et", b))));
    public static Liste Intersection(object? a, object? b) { var dans = CollectionLue("intersection de … et", b); return EnsembleDe(new Liste(CollectionLue("intersection de", a).Where(v => Contient(dans, v)))); }
    public static Liste Difference(object? a, object? b) { var hors = CollectionLue("difference de … et", b); return EnsembleDe(new Liste(CollectionLue("difference de", a).Where(v => !Contient(hors, v)))); }


    // Les nombres du matériel : des entiers de 32 bits sans signe.
    static uint MotBinaire(string mot, object? v)
    {
        var n = N(v);
        if (n < 0 || n > 4294967295.0 || n != Math.Floor(n)) throw new ArgumentException($"« {mot} » calcule sur des nombres entiers de 0 à 4294967295 ; {Extrait(v)} n'en est pas un.");
        return (uint)n;
    }
    static int RangBinaire(object? v)
    {
        var n = N(v);
        if (n < 0 || n > 31 || n != Math.Floor(n)) throw new ArgumentException($"un décalage va de 0 à 31 bits ; {Extrait(v)} n'y est pas.");
        return (int)n;
    }
    public static double EtBinaire(object? a, object? b) => MotBinaire("et binaire", a) & MotBinaire("et binaire", b);
    public static double OuBinaire(object? a, object? b) => MotBinaire("ou binaire", a) | MotBinaire("ou binaire", b);
    public static double OuExclusif(object? a, object? b) => MotBinaire("ou exclusif", a) ^ MotBinaire("ou exclusif", b);
    public static double NonBinaire(object? a) => ~MotBinaire("non binaire", a);
    public static double DecalageGauche(object? a, object? n) => MotBinaire("decale de", a) << RangBinaire(n);
    public static double DecalageDroite(object? a, object? n) => MotBinaire("decale de", a) >> RangBinaire(n);
    public static bool Bit(object? a, object? n) => ((MotBinaire("bit … de", a) >> RangBinaire(n)) & 1u) == 1u;
    public static double EntierDeOctets(object? l, object? debut, object? fin, object? fort, object? signe)
    {
        // De vrais octets (byte[]) : seulement les 1 à 6 octets demandés sont lus, sans recopier tout le tableau à chaque
        // appel ; sinon une liste de nombres (une trame d'un bus).
        var brut = l as byte[];
        var liste = brut == null ? l as System.Collections.IList : null;
        if (brut == null && liste == null) throw new ArgumentException($"« entier de » lit une liste d'octets ; {Extrait(l)} n'en est pas une.");
        var taille = brut?.Length ?? liste!.Count;
        var d = N(debut);
        var f = N(fin);
        if (d != Math.Floor(d) || f != Math.Floor(f) || d < 1 || f < d || f > taille || f - d > 5)
            throw new ArgumentException($"« entier de » prend de 1 à 6 octets de la liste (positions 1 à {taille}) ; {Extrait(debut)} a {Extrait(fin)} n'y est pas.");
        var octets = new List<object?>();
        for (var i = (int)d - 1; i < (int)f; i++) octets.Add(brut != null ? (double)brut[i] : liste![i]);
        if (!(fort is true)) octets.Reverse();
        double n = 0;
        foreach (var o in octets)
        {
            var x = N(o);
            if (x < 0 || x > 255 || x != Math.Floor(x)) throw new ArgumentException($"« entier de » assemble des octets (de 0 à 255) ; {Extrait(o)} n'en est pas un.");
            n = n * 256 + x;
        }
        if (signe is true && n >= Math.Pow(2, 8 * octets.Count - 1)) n -= Math.Pow(2, 8 * octets.Count);
        return n;
    }

    public static double Logarithme(object? n)
    {
        var x = N(n);
        if (x <= 0) throw new ArgumentException($"« logarithme de » se calcule sur un nombre plus grand que 0 ; {Extrait(n)} ne l'est pas.");
        return MathsExactes.Logarithme(x);
    }
    public static double Exponentielle(object? n) => MathsExactes.Exponentielle(N(n));
    public static double Tangente(object? n) => MathsExactes.Tangente(N(n));

    static List<double> NombresLus(string mot, object? l)
    {
        var n = CollectionLue(mot, l).Select(N).ToList();
        if (n.Count == 0) throw new ArgumentException($"« {mot} » se calcule sur une liste qui a au moins un nombre ; celle-ci est vide.");
        return n;
    }
    public static double Mediane(object? l)
    {
        var n = NombresLus("mediane de", l).OrderBy(x => x).ToList();
        var milieu = n.Count / 2;
        return n.Count % 2 == 1 ? n[milieu] : (n[milieu - 1] + n[milieu]) / 2;
    }
    /// <summary>L'écart type de toute la population (comme en statistique scolaire).</summary>
    public static double EcartType(object? l)
    {
        var n = NombresLus("ecart type de", l);
        var moyenne = n.Average();
        return Math.Sqrt(n.Sum(x => (x - moyenne) * (x - moyenne)) / n.Count);
    }

    /// <summary>« inverse de l » : la liste à l'envers (ou le texte).</summary>
    public static object? Inverse(object? v) => v is string t ? new string(t.Reverse().ToArray()) : new Liste(CollectionLue("inverse de", v).AsEnumerable().Reverse());

    /// <summary>« elements 2 a 4 de l » : de la position 2 à la 4, comprises.</summary>
    public static Liste Tranche(object? l, object? debut, object? fin)
    {
        var liste = CollectionLue("elements … a … de", l);
        double d = N(debut), f = N(fin);
        var pluriel = liste.Count > 1 ? "s" : "";
        if (d != Math.Floor(d) || f != Math.Floor(f) || d < 1 || f < d - 1 || f > liste.Count)
            throw new ArgumentOutOfRangeException(null, $"« elements {d} a {f} de … » : la liste a {liste.Count} élément{pluriel}, de la position 1 à {liste.Count}.");
        return new Liste(liste.Skip((int)d - 1).Take((int)f - (int)d + 1));
    }

    // ─── Les matrices : une liste de lignes de nombres, toutes de même longueur ───
    static string Pluriel(int n, string mot) => n > 1 ? $"{n} {mot}s" : $"{n} {mot}";
    static string TailleMatrice(double[][] m) => $"{m.Length} × {m[0].Length}";
    static Liste EnMatrice(double[][] m) => new Liste(m.Select(l => (object?)new Liste(l.Select(x => (object?)x))));
    /// <summary>La matrice lue, vérifiée : au moins une ligne, au moins un nombre, des lignes de même longueur.</summary>
    static double[][] MatriceLue(string mot, object? v)
    {
        if (v is string || v is not IEnumerable<object?> lignes) throw new ArgumentException($"« {mot} » lit une matrice : une liste de lignes de nombres (matrice [[1, 2], [3, 4]]) ; {Extrait(v)} n'en est pas une.");
        var m = new List<double[]>();
        foreach (var l in lignes)
        {
            var numero = m.Count + 1;
            if (l is string || l is not IEnumerable<object?> ligne) throw new ArgumentException($"« {mot} » lit une matrice : chaque ligne est une liste d'au moins un nombre ; la ligne {numero} est {Extrait(l)}.");
            var nombres = ligne.Select(N).ToArray();
            if (nombres.Length == 0) throw new ArgumentException($"« {mot} » lit une matrice : chaque ligne est une liste d'au moins un nombre ; la ligne {numero} est vide.");
            m.Add(nombres);
        }
        if (m.Count == 0) throw new ArgumentException($"« {mot} » lit une matrice d'au moins une ligne d'au moins un nombre (matrice [[1, 2], [3, 4]]).");
        if (m.Any(l => l.Length != m[0].Length))
        {
            var longueurs = string.Join(", ", m.Select(l => l.Length));
            throw new ArgumentException($"« {mot} » : chaque ligne d'une matrice a autant de nombres ; ici {longueurs}.");
        }
        return m.ToArray();
    }
    static readonly double[] PuissancesDix = { 1e0, 1e1, 1e2, 1e3, 1e4, 1e5, 1e6, 1e7, 1e8, 1e9, 1e10, 1e11, 1e12, 1e13, 1e14, 1e15, 1e16, 1e17, 1e18, 1e19, 1e20, 1e21, 1e22 };
    /// <summary>Arrondi exact en rationnel binaire à 14 puis 12 chiffres significatifs (moitié en s'éloignant de zéro).</summary>
    static double DouzeChiffresExact(double x)
    {
        if (!double.IsFinite(x) || x == 0) return x == 0 ? 0 : x;
        var ax = Math.Abs(x);
        var bits = BitConverter.DoubleToInt64Bits(ax);
        var expBits = (int)((bits >> 52) & 0x7FFL);
        var mantisse = bits & 0xFFFFFFFFFFFFFL;
        int exp2;
        if (expBits == 0) { exp2 = -1074; }
        else { mantisse |= 1L << 52; exp2 = expBits - 1075; }
        var exp10 = (int)Math.Floor(Math.Log10(ax));
        var k = 13 - exp10;
        BigInteger num = mantisse;
        BigInteger den = BigInteger.One;
        if (exp2 >= 0) num <<= exp2; else den <<= -exp2;
        if (k >= 0) num *= BigInteger.Pow(10, k); else den *= BigInteger.Pow(10, -k);
        var limiteHaut14 = BigInteger.Pow(10, 14);
        var limiteBas14 = BigInteger.Pow(10, 13);
        while (num >= limiteHaut14 * den) { den *= 10; k--; }
        while (num < limiteBas14 * den) { num *= 10; k++; }
        var q14 = BigInteger.DivRem(num, den, out var rem14);
        if (rem14 * 2 >= den) q14 += 1;
        if (q14 >= limiteHaut14) { q14 /= 10; k--; }
        var q12 = BigInteger.DivRem(q14, 100, out var rem12);
        k -= 2;
        if (rem12 >= 50) q12 += 1;
        var limiteHaut12 = BigInteger.Pow(10, 12);
        if (q12 >= limiteHaut12) { q12 /= 10; k--; }
        var s = q12.ToString(CultureInfo.InvariantCulture);
        var e = s.Length - 1 - k;
        var texte = (x < 0 ? "-" : "") + s[0] + (s.Length > 1 ? "." + s[1..] : "") + "e" + e.ToString(CultureInfo.InvariantCulture);
        var r = double.Parse(texte, CultureInfo.InvariantCulture);
        return r == 0 ? 0 : r;
    }
    /// <summary>Un nombre calculé à virgule : 12 chiffres significatifs (moitié en s'éloignant de zéro) ; -0 devient 0.</summary>
    static double DouzeChiffres(double x)
    {
        if (!double.IsFinite(x) || x == 0) return x == 0 ? 0 : x;
        var ax = Math.Abs(x);
        var exp10 = (int)Math.Floor(Math.Log10(ax));
        var k = 11 - exp10;
        if (k < -22 || k > 22) return DouzeChiffresExact(x);
        double r;
        if (k >= 0)
        {
            var p = PuissancesDix[k];
            var y = ax * p;
            if (Math.Abs(y - Math.Floor(y) - 0.5) < 6e-3 || y >= 1e12 - 1.0) return DouzeChiffresExact(x);
            r = Math.Round(y, MidpointRounding.AwayFromZero) / p;
        }
        else
        {
            var p = PuissancesDix[-k];
            var y = ax / p;
            if (Math.Abs(y - Math.Floor(y) - 0.5) < 6e-3 || y >= 1e12 - 1.0) return DouzeChiffresExact(x);
            r = Math.Round(y, MidpointRounding.AwayFromZero) * p;
        }
        return r == 0 ? 0 : (x < 0 ? -r : r);
    }
    static bool MatriceEntiere(double[][] m) => m.All(l => l.All(x => double.IsFinite(x) && x == Math.Truncate(x)));
    static double ArrondiResultatMatrice(double x, bool entiers)
    {
        if (!double.IsFinite(x) || x == 0) return x == 0 ? 0 : x;
        if (entiers && x == Math.Truncate(x) && Math.Abs(x) <= 9007199254740991.0) return x;
        return DouzeChiffres(x);
    }
    /// <summary>Un résultat calculé à virgule : 12 chiffres significatifs, et 0 pour ce qui n'est qu'une erreur d'arrondi (seuil local par ligne et colonne).</summary>
    static double[][] ArrondiMatrice(double[][] m)
    {
        var nbLignes = m.Length;
        var nbColonnes = m[0].Length;
        var maxLigne = new double[nbLignes];
        var maxColonne = new double[nbColonnes];
        for (var i = 0; i < nbLignes; i++)
        {
            for (var j = 0; j < nbColonnes; j++)
            {
                var ax = Math.Abs(m[i][j]);
                if (ax > maxLigne[i]) maxLigne[i] = ax;
                if (ax > maxColonne[j]) maxColonne[j] = ax;
            }
        }
        return m.Select((l, i) => l.Select((x, j) => Math.Abs(x) <= Math.Min(maxLigne[i], maxColonne[j]) * 1e-13 ? 0 : DouzeChiffres(x)).ToArray()).ToArray();
    }
    /// <summary>« matrice [[1, 2], [3, 4]] ».</summary>
    public static Liste Matrice(object? v) => EnMatrice(MatriceLue("matrice", v));
    /// <summary>Passerelle légère vers Math.NET Numerics (licence MIT) si l'assembly est présent.</summary>
    static class MathNetMatrices
    {
        static readonly bool Pret;
        static readonly System.Reflection.MethodInfo? OfRowMajor;
        static readonly System.Reflection.MethodInfo? Mult;
        static readonly System.Reflection.MethodInfo? Det;
        static readonly System.Reflection.MethodInfo? Inv;
        static readonly System.Reflection.MethodInfo? ToRowMajor;

        static MathNetMatrices()
        {
            try
            {
                var dm = Type.GetType("MathNet.Numerics.LinearAlgebra.Double.DenseMatrix, MathNet.Numerics");
                if (dm == null) return;
                OfRowMajor = dm.GetMethod("OfRowMajor", new[] { typeof(int), typeof(int), typeof(IEnumerable<double>) });
                var matBase = dm.BaseType;
                Mult = matBase?.GetMethod("Multiply", new[] { matBase });
                Det = matBase?.GetMethod("Determinant", Type.EmptyTypes);
                Inv = matBase?.GetMethod("Inverse", Type.EmptyTypes);
                ToRowMajor = matBase?.GetMethod("ToRowMajorArray", Type.EmptyTypes);
                Pret = OfRowMajor != null && Mult != null && Det != null && Inv != null && ToRowMajor != null;
            }
            catch { Pret = false; }
        }

        public static double[]? Produit(double[] fa, double[] fb, int m, int k, int p)
        {
            if (!Pret) return null;
            try
            {
                var ma = OfRowMajor!.Invoke(null, new object[] { m, k, fa });
                var mb = OfRowMajor!.Invoke(null, new object[] { k, p, fb });
                var mc = Mult!.Invoke(ma, new[] { mb });
                return (double[]?)ToRowMajor!.Invoke(mc, null);
            }
            catch { return null; }
        }

        public static double? Determinant(double[] fa, int n)
        {
            if (!Pret) return null;
            try
            {
                var ma = OfRowMajor!.Invoke(null, new object[] { n, n, fa });
                return (double)Det!.Invoke(ma, null)!;
            }
            catch { return null; }
        }

        public static double[]? Inverse(double[] fa, int n)
        {
            if (!Pret) return null;
            try
            {
                var ma = OfRowMajor!.Invoke(null, new object[] { n, n, fa });
                var mi = Inv!.Invoke(ma, null);
                var arr = (double[]?)ToRowMajor!.Invoke(mi, null);
                if (arr == null) return null;
                foreach (var v in arr) if (!double.IsFinite(v)) return null;
                return arr;
            }
            catch { return null; }
        }
    }

    /// <summary>« a fois b » : Math.NET Numerics si présent, sinon double[] plat bloqué i-k-j.</summary>
    public static Liste ProduitMatrices(object? a, object? b)
    {
        var x = MatriceLue("fois", a);
        var y = MatriceLue("fois", b);
        int m = x.Length, k = x[0].Length;
        if (k != y.Length)
        {
            var colonnes = Pluriel(k, "colonne");
            var lignes = Pluriel(y.Length, "ligne");
            throw new ArgumentException($"« a fois b » : la première matrice a {colonnes}, la seconde {lignes} ; il en faut autant.");
        }
        var p = y[0].Length;
        var entiers = true;
        var fa = new double[m * k];
        for (var i = 0; i < m; i++)
        {
            var lig = x[i]; var off = i * k;
            for (var t = 0; t < k; t++)
            {
                var v = lig[t];
                if (entiers && (!double.IsFinite(v) || v != Math.Truncate(v))) entiers = false;
                fa[off + t] = v;
            }
        }
        var fb = new double[k * p];
        for (var t = 0; t < k; t++)
        {
            var lig = y[t]; var off = t * p;
            for (var j = 0; j < p; j++)
            {
                var v = lig[j];
                if (entiers && (!double.IsFinite(v) || v != Math.Truncate(v))) entiers = false;
                fb[off + j] = v;
            }
        }
        var fc = MathNetMatrices.Produit(fa, fb, m, k, p);
        if (fc == null)
        {
            fc = new double[m * p];
            if (m >= 64 && k >= 64 && p >= 64)
            {
                const int B = 64;
                for (var ii = 0; ii < m; ii += B)
                {
                    var iMax = Math.Min(ii + B, m);
                    for (var kk = 0; kk < k; kk += B)
                    {
                        var kMax = Math.Min(kk + B, k);
                        for (var jj = 0; jj < p; jj += B)
                        {
                            var jMax = Math.Min(jj + B, p);
                            for (var i = ii; i < iMax; i++)
                            {
                                int offA = i * k, offC = i * p;
                                for (var t = kk; t < kMax; t++)
                                {
                                    var aik = fa[offA + t];
                                    if (aik == 0.0) continue;
                                    var offB = t * p;
                                    for (var j = jj; j < jMax; j++) fc[offC + j] += aik * fb[offB + j];
                                }
                            }
                        }
                    }
                }
            }
            else
            {
                for (var i = 0; i < m; i++)
                {
                    int offA = i * k, offC = i * p;
                    for (var t = 0; t < k; t++)
                    {
                        var aik = fa[offA + t];
                        if (aik == 0.0) continue;
                        var offB = t * p;
                        for (var j = 0; j < p; j++) fc[offC + j] += aik * fb[offB + j];
                    }
                }
            }
        }
        var r = new double[m][];
        for (var i = 0; i < m; i++)
        {
            var lig = new double[p]; var off = i * p;
            for (var j = 0; j < p; j++) lig[j] = ArrondiResultatMatrice(fc[off + j], entiers);
            r[i] = lig;
        }
        return EnMatrice(r);
    }
    static Liste AjoutMatrices(string mot, object? a, object? b, double signe)
    {
        var x = MatriceLue(mot, a);
        var y = MatriceLue(mot, b);
        if (x.Length != y.Length || x[0].Length != y[0].Length)
        {
            var tx = TailleMatrice(x);
            var ty = TailleMatrice(y);
            throw new ArgumentException($"« {mot} » réunit deux matrices de même taille ; ici {tx} et {ty}.");
        }
        return EnMatrice(x.Select((ligne, i) => ligne.Select((v, j) => v + signe * y[i][j]).ToArray()).ToArray());
    }
    /// <summary>« a + b ».</summary>
    public static Liste AdditionMatrices(object? a, object? b) => AjoutMatrices("+", a, b, 1);
    /// <summary>« a - b ».</summary>
    public static Liste SoustractionMatrices(object? a, object? b) => AjoutMatrices("-", a, b, -1);
    /// <summary>« 2 * a ».</summary>
    public static Liste EchelleMatrice(object? k, object? a)
    {
        var n = N(k);
        return EnMatrice(MatriceLue("*", a).Select(l => l.Select(x => n * x).ToArray()).ToArray());
    }
    /// <summary>« transposee de a » : les lignes deviennent les colonnes.</summary>
    public static Liste Transposee(object? a)
    {
        var x = MatriceLue("transposee de", a);
        return EnMatrice(Enumerable.Range(0, x[0].Length).Select(j => x.Select(l => l[j]).ToArray()).ToArray());
    }
    static double[][] MatriceCarree(string mot, object? a)
    {
        var x = MatriceLue(mot, a);
        if (x.Length != x[0].Length)
        {
            var lignes = Pluriel(x.Length, "ligne");
            var colonnes = Pluriel(x[0].Length, "colonne");
            throw new ArgumentException($"« {mot} » se calcule sur une matrice carrée ; celle-ci a {lignes} et {colonnes}.");
        }
        return x;
    }
    /// <summary>a·d − b·c pour des entiers : les restes des deux multiplications sont repris, la différence ne se perd pas.</summary>
    static double MineurEntier(double a, double b, double c, double d)
    {
        var bc = b * c;
        return Math.FusedMultiplyAdd(a, d, -bc) + Math.FusedMultiplyAdd(-b, c, bc);
    }
    /// <summary>Le déterminant : Bareiss sur petits entiers (<= 12), Math.NET ou LU sur double[] plat sinon.</summary>
    static double DeterminantDe(double[][] carree)
    {
        var entiers = MatriceEntiere(carree);
        var n = carree.Length;
        if (entiers && n == 2)
        {
            var d = MineurEntier(carree[0][0], carree[0][1], carree[1][0], carree[1][1]);
            if (double.IsFinite(d)) return ArrondiResultatMatrice(d, true);
        }
        if (entiers && n <= 12)
        {
            var m = carree.Select(l => (double[])l.Clone()).ToArray();
            double signe = 1, precedent = 1;
            for (var k = 0; k < n - 1; k++)
            {
                if (m[k][k] == 0)
                {
                    var r = k + 1;
                    while (r < n && m[r][k] == 0) r++;
                    if (r == n) return 0;
                    (m[k], m[r]) = (m[r], m[k]);
                    signe = -signe;
                }
                for (var i = k + 1; i < n; i++)
                    for (var j = k + 1; j < n; j++) m[i][j] = (m[i][j] * m[k][k] - m[i][k] * m[k][j]) / precedent;
                precedent = m[k][k];
            }
            return ArrondiResultatMatrice(signe * m[n - 1][n - 1], true);
        }
        var lu = new double[n * n];
        for (var i = 0; i < n; i++) { var lig = carree[i]; var off = i * n; for (var j = 0; j < n; j++) lu[off + j] = lig[j]; }
        var detMn = MathNetMatrices.Determinant(lu, n);
        if (detMn.HasValue) return ArrondiResultatMatrice(detMn.Value, entiers);
        var signeLu = 1.0;
        for (var k = 0; k < n; k++)
        {
            var piv = k; var maxV = Math.Abs(lu[k * n + k]);
            for (var i = k + 1; i < n; i++) { var av = Math.Abs(lu[i * n + k]); if (av > maxV) { maxV = av; piv = i; } }
            if (maxV == 0.0) return 0.0;
            if (piv != k)
            {
                int offK = k * n, offP = piv * n;
                for (var j = k; j < n; j++) (lu[offK + j], lu[offP + j]) = (lu[offP + j], lu[offK + j]);
                signeLu = -signeLu;
            }
            int offK2 = k * n; var diag = lu[offK2 + k];
            for (var i = k + 1; i < n; i++)
            {
                var offI = i * n; var fac = lu[offI + k] / diag;
                if (fac == 0.0) continue;
                for (var j = k + 1; j < n; j++) lu[offI + j] -= fac * lu[offK2 + j];
            }
        }
        var det = signeLu;
        for (var i = 0; i < n; i++) det *= lu[i * n + i];
        return ArrondiResultatMatrice(det, entiers);
    }
    /// <summary>« determinant de a ».</summary>
    public static double Determinant(object? a) => DeterminantDe(MatriceCarree("determinant de", a));
    /// <summary>« matrice inverse de a » : Math.NET ou factorisation LU avec pivotage partiel sur double[] plat.</summary>
    public static Liste InverseMatrice(object? a)
    {
        var x = MatriceCarree("matrice inverse de", a);
        var n = x.Length;
        if (n == 2 && MatriceEntiere(x))
        {
            var det = MineurEntier(x[0][0], x[0][1], x[1][0], x[1][1]);
            if (det == 0) throw new ArgumentException("« matrice inverse de » : cette matrice n'a pas d'inverse (son déterminant est 0).");
            if (double.IsFinite(det))
                return EnMatrice(new[]
                {
                    new[] { DouzeChiffres(x[1][1] / det), DouzeChiffres(-x[0][1] / det) },
                    new[] { DouzeChiffres(-x[1][0] / det), DouzeChiffres(x[0][0] / det) },
                });
        }
        var lu = new double[n * n];
        var echelleLigne = new double[n];
        var normeA = 0.0;
        for (var i = 0; i < n; i++)
        {
            var lig = x[i]; var off = i * n; var maxLig = 0.0;
            for (var j = 0; j < n; j++) { var v = lig[j]; lu[off + j] = v; var av = Math.Abs(v); if (av > maxLig) maxLig = av; }
            echelleLigne[i] = maxLig;
            if (maxLig > normeA) normeA = maxLig;
        }
        if (normeA == 0.0) throw new ArgumentException("« matrice inverse de » : cette matrice n'a pas d'inverse (son déterminant est 0).");
        var invMn = MathNetMatrices.Inverse(lu, n);
        if (invMn != null)
        {
            var resMn = new double[n][];
            for (var i = 0; i < n; i++) { var lig = new double[n]; Array.Copy(invMn, i * n, lig, 0, n); resMn[i] = lig; }
            return EnMatrice(ArrondiMatrice(resMn));
        }
        var piv = new int[n];
        for (var i = 0; i < n; i++) piv[i] = i;
        for (var k = 0; k < n; k++)
        {
            var maxR = k; var maxV = Math.Abs(lu[k * n + k]);
            for (var i = k + 1; i < n; i++) { var av = Math.Abs(lu[i * n + k]); if (av > maxV) { maxV = av; maxR = i; } }
            if (maxV == 0.0 || !double.IsFinite(maxV) || maxV <= echelleLigne[maxR] * 1e-15)
                throw new ArgumentException("« matrice inverse de » : cette matrice n'a pas d'inverse (son déterminant est 0).");
            if (maxR != k)
            {
                (piv[k], piv[maxR]) = (piv[maxR], piv[k]);
                (echelleLigne[k], echelleLigne[maxR]) = (echelleLigne[maxR], echelleLigne[k]);
                int offK = k * n, offP = maxR * n;
                for (var j = 0; j < n; j++) (lu[offK + j], lu[offP + j]) = (lu[offP + j], lu[offK + j]);
            }
            int offK2 = k * n; var diag = lu[offK2 + k];
            for (var i = k + 1; i < n; i++)
            {
                var offI = i * n; var fac = lu[offI + k] / diag;
                lu[offI + k] = fac;
                if (fac == 0.0) continue;
                for (var j = k + 1; j < n; j++) lu[offI + j] -= fac * lu[offK2 + j];
            }
        }
        var inv = new double[n * n];
        for (var i = 0; i < n; i++) inv[i * n + piv[i]] = 1.0;
        for (var i = 1; i < n; i++)
        {
            var offI = i * n;
            for (var k = 0; k < i; k++)
            {
                var lik = lu[offI + k];
                if (lik == 0.0) continue;
                var offK = k * n;
                for (var j = 0; j < n; j++) inv[offI + j] -= lik * inv[offK + j];
            }
        }
        for (var i = n - 1; i >= 0; i--)
        {
            var offI = i * n; var diag = lu[offI + i];
            for (var k = i + 1; k < n; k++)
            {
                var uik = lu[offI + k];
                if (uik == 0.0) continue;
                var offK = k * n;
                for (var j = 0; j < n; j++) inv[offI + j] -= uik * inv[offK + j];
            }
            var invDiag = 1.0 / diag;
            for (var j = 0; j < n; j++) inv[offI + j] *= invDiag;
        }
        var r = new double[n][];
        for (var i = 0; i < n; i++) { var lig = new double[n]; Array.Copy(inv, i * n, lig, 0, n); r[i] = lig; }
        return EnMatrice(ArrondiMatrice(r));
    }
    /// <summary>« identite de 3 » : des 1 sur la diagonale, des 0 ailleurs.</summary>
    public static Liste Identite(object? taille)
    {
        var t = N(taille);
        if (t != Math.Floor(t) || t < 1 || double.IsInfinity(t)) throw new ArgumentException($"« identite de » : la taille est un nombre entier, au moins 1 ; {Extrait(taille)} n'en est pas un.");
        var n = (int)t;
        return EnMatrice(Enumerable.Range(0, n).Select(i => Enumerable.Range(0, n).Select(j => i == j ? 1.0 : 0.0).ToArray()).ToArray());
    }
    /// <summary>« produit scalaire de u et v ».</summary>
    public static double ProduitScalaire(object? u, object? v)
    {
        var x = CollectionLue("produit scalaire de", u).Select(N).ToArray();
        var y = CollectionLue("produit scalaire de … et", v).Select(N).ToArray();
        if (x.Length != y.Length) throw new ArgumentException($"« produit scalaire de … et … » : les deux listes ont autant de nombres ; ici {x.Length} et {y.Length}.");
        var entiers = x.All(e => double.IsFinite(e) && e == Math.Truncate(e)) && y.All(e => double.IsFinite(e) && e == Math.Truncate(e));
        return ArrondiResultatMatrice(x.Select((e, i) => e * y[i]).Sum(), entiers);
    }
    /// <summary>« element 1, 2 de a » : la ligne 1, la colonne 2.</summary>
    public static double ElementMatrice(object? a, object? ligne, object? colonne)
    {
        var x = MatriceLue("element … , … de", a);
        double i = N(ligne), j = N(colonne);
        if (i != Math.Floor(i) || j != Math.Floor(j) || i < 1 || j < 1 || i > x.Length || j > x[0].Length)
        {
            var lignes = Pluriel(x.Length, "ligne");
            var colonnes = Pluriel(x[0].Length, "colonne");
            throw new ArgumentOutOfRangeException(null, $"« element {i}, {j} de … » : la matrice a {lignes} et {colonnes}, à partir de 1.");
        }
        return x[(int)i - 1][(int)j - 1];
    }

    /// <summary>« empreinte de t » : SHA-256 du texte (UTF-8), en hexadécimal.</summary>
    public static string Empreinte(object? t) => Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(DonneesOctets(t))).ToLowerInvariant();

    /// <summary>« identifiant unique » : un UUID v4.</summary>
    public static string IdentifiantUnique() => Guid.NewGuid().ToString();

    /// <summary>« en base64 de t », « depuis base64 de t » : le texte en UTF-8.</summary>
    public static string EnBase64(object? t) => Convert.ToBase64String(DonneesOctets(t));
    public static string EnHexadecimal(object? t) => Convert.ToHexString(DonneesOctets(t)).ToLowerInvariant();
    public static string DepuisBase64(object? t)
    {
        try { return Encoding.UTF8.GetString(Convert.FromBase64String(T(t).Trim())); }
        catch (FormatException) { throw new FormatException($"« depuis base64 de » lit un texte en base64 ; {Extrait(t)} n'en est pas un."); }
    }

    /// <summary>« lire csv t » : la première ligne nomme les champs ; chaque ligne suivante est une fiche de textes. « ; » ou « , » se reconnaît.</summary>
    public static Liste LireCsv(object? t)
    {
        var source = T(t).TrimStart('﻿');
        var premiere = source.Split('\n')[0];
        var separateur = premiere.Count(c => c == ';') >= premiere.Count(c => c == ',') ? ';' : ',';
        var lignes = new List<List<string>>();
        var ligne = new List<string>();
        var cellule = new StringBuilder();
        var guillemets = false;
        for (var i = 0; i < source.Length; i++)
        {
            var c = source[i];
            if (guillemets)
            {
                if (c == '\u0022' && i + 1 < source.Length && source[i + 1] == '\u0022') { cellule.Append('\u0022'); i++; }
                else if (c == '\u0022') guillemets = false;
                else cellule.Append(c);
            }
            else if (c == '\u0022') guillemets = true;
            else if (c == separateur) { ligne.Add(cellule.ToString()); cellule.Clear(); }
            else if (c == '\n' || c == '\r')
            {
                if (c == '\r' && i + 1 < source.Length && source[i + 1] == '\n') i++;
                ligne.Add(cellule.ToString()); cellule.Clear();
                if (ligne.Count > 1 || ligne[0] != "") lignes.Add(ligne);
                ligne = new List<string>();
            }
            else cellule.Append(c);
        }
        if (cellule.Length > 0 || ligne.Count > 0) { ligne.Add(cellule.ToString()); lignes.Add(ligne); }
        var resultat = new Liste();
        if (lignes.Count == 0) return resultat;
        var champs = lignes[0].Select(c => c.Trim()).ToList();
        foreach (var l in lignes.Skip(1))
        {
            var fiche = new Fiche();
            for (var rang = 0; rang < champs.Count; rang++) fiche[champs[rang]] = rang < l.Count ? l[rang] : "";
            resultat.Add(fiche);
        }
        return resultat;
    }


    /// L'état de chaque graine : « hasard entre 1 et 6 avec la graine 42 » donne la même suite à chaque lancement.
    static readonly Dictionary<uint, uint> Graines = new();

    /// Le tirage suivant de la graine (mulberry32, le même calcul en 32 bits que sur les autres cibles), bornes comprises.
    public static double HasardGraine(object? minimum, object? maximum, object? graine)
    {
        var bas = Math.Floor(N(minimum) + 0.5);
        var haut = Math.Floor(N(maximum) + 0.5);
        var g = N(graine);
        var cle = double.IsFinite(g) ? unchecked((uint)(long)Math.Truncate(g)) : 0u;
        var etat = Graines.TryGetValue(cle, out var lu) ? lu : cle;
        etat = unchecked(etat + 0x6D2B79F5u);
        Graines[cle] = etat;
        var t = etat;
        unchecked
        {
            t = (t ^ (t >> 15)) * (t | 1u);
            t ^= t + ((t ^ (t >> 7)) * (t | 61u));
        }
        var tirage = (t ^ (t >> 14)) / 4294967296.0;
        return haut < bas ? bas : bas + Math.Floor(tirage * (haut - bas + 1));
    }

    /// L'année, le mois et le jour d'une date (AAAA-MM-JJ, une heure peut suivre).
    static (int, int, int) DateLue(string mot, object? date)
    {
        var m = System.Text.RegularExpressions.Regex.Match(JourLocal(T(date)), "^(\\d{4})-(\\d{2})-(\\d{2})");
        if (!m.Success) throw new ArgumentException($"« {mot} » lit une date (AAAA-MM-JJ) ; {Extrait(date)} n'en est pas une.");
        return (int.Parse(m.Groups[1].Value), int.Parse(m.Groups[2].Value), int.Parse(m.Groups[3].Value));
    }

    public static double AnneeDe(object? date) => DateLue("annee de", date).Item1;
    public static double MoisDe(object? date) => DateLue("mois de", date).Item2;
    public static double JourDuMoisDe(object? date) => DateLue("jour du mois de", date).Item3;

    public static string FuseauHoraire()
    {
        var nom = TimeZoneInfo.Local.Id;
        return TimeZoneInfo.TryConvertWindowsIdToIanaId(nom, out var iana) ? iana : nom;
    }

    private static TimeZoneInfo FuseauLu(object? nom)
    {
        if (nom is string zone && Regex.IsMatch(zone, "^[A-Za-z][A-Za-z0-9_+/-]*\\z"))
        {
            try { return TimeZoneInfo.FindSystemTimeZoneById(zone); }
            catch (TimeZoneNotFoundException) { }
            catch (InvalidTimeZoneException) { }
        }
        throw new ErreurHumalis($"le fuseau « {nom} » est inconnu.");
    }

    private static string HeureLue(object? instant, TimeZoneInfo fuseau)
    {
        if (instant is not string texte || !texte.Contains('T') ||
            !DateTimeOffset.TryParse(texte, CultureInfo.InvariantCulture, DateTimeStyles.None, out var date))
            throw new ErreurHumalis($"« heure de » attend un instant ; « {instant} » n’en est pas un.");
        return TimeZoneInfo.ConvertTime(date, fuseau).ToString("HH:mm", CultureInfo.InvariantCulture);
    }

    public static string HeureLocale(object? instant) => HeureLue(instant, TimeZoneInfo.Local);

    public static string HeureDansFuseau(object? instant, object? nom) => HeureLue(instant, FuseauLu(nom));

    public static string DateEtHeure(object? texte, object? nom)
    {
        var fuseau = FuseauLu(nom);
        const string format = "yyyy-MM-dd HH:mm";
        if (texte is not string ecrit || !DateTime.TryParseExact(ecrit, format, CultureInfo.InvariantCulture, DateTimeStyles.None, out var murale) ||
            murale.ToString(format, CultureInfo.InvariantCulture) != ecrit)
            throw new ErreurHumalis($"« date et heure » attend une date au format AAAA-MM-JJ HH:MM ; « {texte} » n’en est pas une.");
        if (fuseau.IsInvalidTime(murale))
            throw new ErreurHumalis($"la date et heure « {texte} » n’existe pas dans le fuseau « {nom} ».");
        var decalage = fuseau.IsAmbiguousTime(murale) ? fuseau.GetAmbiguousTimeOffsets(murale).Max() : fuseau.GetUtcOffset(murale);
        return new DateTimeOffset(murale, decalage).UtcDateTime.ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", CultureInfo.InvariantCulture);
    }

    /// « jour de la semaine de d » : « lundi »… « dimanche ».
    public static string JourDeLaSemaine(object? date)
    {
        var (a, m, j) = DateLue("jour de la semaine de", date);
        return new[] { "dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi" }[(int)new DateTime(a, m, j).DayOfWeek];
    }

    /// Un motif (expression régulière) ; les motifs de JavaScript courants s'écrivent de la même façon ici.
    static System.Text.RegularExpressions.Regex MotifLu(string mot, object? motif)
    {
        try { return new System.Text.RegularExpressions.Regex(T(motif)); }
        catch (ArgumentException) { throw new ArgumentException($"« {mot} » : le motif « {Extrait(motif)} » n'est pas valide."); }
    }

    public static bool Correspond(object? texte, object? motif) => MotifLu("correspond au motif", motif).IsMatch(T(texte));
    public static Liste TrouverMotif(object? motif, object? texte) => new(MotifLu("trouver le motif", motif).Matches(T(texte)).Select(m => (object?)m.Value).ToList());
    public static string RemplacerMotif(object? motif, object? par, object? texte) => MotifLu("remplacer le motif", motif).Replace(T(texte), T(par));

    /// « f(x) », f étant une valeur reçue : elle doit être une fonction, qui reçoit autant de valeurs qu'on lui en donne.
    public static object? Appeler(string nom, object? f, params object?[] valeurs)
    {
        if (f is not FonctionHumalis fonction) throw new ArgumentException($"« {nom}(…) » : « {nom} » n'est pas une fonction ({Extrait(f)}).");
        if (fonction.Nombre != valeurs.Length) throw new ArgumentException($"« {nom} » reçoit {fonction.Nombre} valeur{(fonction.Nombre > 1 ? "s" : "")}, mais on lui en donne {valeurs.Length}.");
        return fonction.Corps(valeurs);
    }

    /// La liste et la fonction de « transformer », « filtrer », « trier … avec », « cumuler ».
    static (Liste, FonctionHumalis) Parcours(string mot, object? liste, object? f, int nombre)
    {
        if (liste is not Liste l) throw new ArgumentException($"« {mot} … avec » parcourt une liste ; {Extrait(liste)} n'en est pas une.");
        if (f is not FonctionHumalis fonction) throw new ArgumentException($"« {mot} … avec » attend une fonction ; {Extrait(f)} n'en est pas une.");
        if (fonction.Nombre != nombre) throw new ArgumentException($"« {mot} … avec » donne {nombre} valeur{(nombre > 1 ? "s" : "")} à la fonction ; elle en reçoit {fonction.Nombre}.");
        return (l, fonction);
    }

    /// « transformer l avec f » : la valeur que f rend pour chaque élément, dans l'ordre.
    public static Liste Transformer(object? liste, object? f)
    {
        var (l, fonction) = Parcours("transformer", liste, f, 1);
        var resultat = new List<object?>(l.Count);
        foreach (var element in l) resultat.Add(fonction.Corps(new[] { element }));
        return new Liste(resultat);
    }

    /// « transformer l avec f en parallele » : réparti sur les cœurs via Parallel.For, ordre gardé.
    public static Liste TransformerEnParallele(object? liste, object? f)
    {
        var (l, fonction) = Parcours("transformer", liste, f, 1);
        if (l.Count < 64) return Transformer(liste, f);
        var resultat = new object?[l.Count];
        System.Threading.Tasks.Parallel.For(0, l.Count, i =>
        {
            resultat[i] = fonction.Corps(new[] { l[i] });
        });
        return new Liste(resultat);
    }

    /// « filtrer l avec f en parallele » : réparti sur les cœurs via Parallel.For, ordre gardé.
    public static Liste FiltrerEnParallele(object? liste, object? f)
    {
        var (l, fonction) = Parcours("filtrer", liste, f, 1);
        if (l.Count < 64) return Filtrer(liste, f);
        var gardes = new bool[l.Count];
        System.Threading.Tasks.Parallel.For(0, l.Count, i =>
        {
            var garde = fonction.Corps(new[] { l[i] });
            if (garde is not bool b) throw new ArgumentException($"« filtrer … avec » garde les éléments pour lesquels la fonction rend vrai ou faux ; elle a rendu {Extrait(garde)}.");
            gardes[i] = b;
        });
        var resultat = new List<object?>();
        for (var i = 0; i < l.Count; i++) if (gardes[i]) resultat.Add(l[i]);
        return new Liste(resultat);
    }

    /// « filtrer l avec f » : les éléments pour lesquels f rend vrai, dans l'ordre.
    public static Liste Filtrer(object? liste, object? f)
    {
        var (l, fonction) = Parcours("filtrer", liste, f, 1);
        var resultat = new List<object?>();
        foreach (var element in l)
        {
            var garde = fonction.Corps(new[] { element });
            if (garde is not bool b) throw new ArgumentException($"« filtrer … avec » garde les éléments pour lesquels la fonction rend vrai ou faux ; elle a rendu {Extrait(garde)}.");
            if (b) resultat.Add(element);
        }
        return new Liste(resultat);
    }

    /// « trier l avec f » : selon la valeur que f rend (calculée une fois), des nombres ou des textes ; deux éléments égaux gardent leur ordre.
    public static Liste TrierAvec(object? liste, object? f, bool decroissant = false)
    {
        var (l, fonction) = Parcours("trier", liste, f, 1);
        var cles = l.Select(element => fonction.Corps(new[] { element })).ToList();
        var nombres = cles.All(c => c is double);
        if (!nombres && !cles.All(c => c is string))
        {
            var autre = cles.FirstOrDefault(c => c is not double && c is not string);
            throw new ArgumentException($"« trier … avec » trie selon des nombres ou des textes, tous du même genre ; la fonction a rendu {(autre is null && cles.All(c => c is double || c is string) ? "des nombres et des textes mêlés" : Extrait(autre))}.");
        }
        var rangs = Enumerable.Range(0, l.Count).ToList();
        rangs.Sort((a, b) =>
        {
            var c = nombres ? ((double)cles[a]!).CompareTo((double)cles[b]!) : string.Compare((string)cles[a]!, (string)cles[b]!, Fr, CompareOptions.None);
            if (decroissant) c = -c;
            return c != 0 ? c : a.CompareTo(b);
        });
        return new Liste(rangs.Select(i => l[i]).ToList());
    }

    /// « cumuler l avec f depuis v » : f reçoit le cumul et l'élément, et rend le nouveau cumul.
    public static object? Cumuler(object? liste, object? f, object? depart)
    {
        var (l, fonction) = Parcours("cumuler", liste, f, 2);
        var cumul = depart;
        foreach (var element in l) cumul = fonction.Corps(new[] { cumul, element });
        return cumul;
    }

    /// <summary>« grouper produits par categorie » : des fiches { nom, elements }, dans l'ordre d'apparition.</summary>
    public static Liste Grouper(object? liste, string champ)
    {
        var groupes = new Liste();
        var parNom = new Dictionary<string, Liste>();
        foreach (var e in L(liste))
        {
            var nom = T(Champ(e, champ));
            if (!parNom.TryGetValue(nom, out var elements))
            {
                elements = new Liste();
                parNom[nom] = elements;
                groupes.Add(FicheDe(("nom", nom), ("elements", elements)));
            }
            elements.Add(e);
        }
        return groupes;
    }

    public static object? Premier(object? liste) => L(liste).FirstOrDefault();
    public static Liste Premiers(object? nombre, object? liste) => new(L(liste).Take(Math.Max(0, (int)N(nombre))));

    public static double Somme(object? liste) => L(liste).Sum(N);
    public static double Moyenne(object? liste) { var l = L(liste); return l.Count == 0 ? 0 : l.Average(N); }
    public static double Minimum(object? liste) { var l = L(liste); return l.Count == 0 ? 0 : l.Min(N); }
    public static double Maximum(object? liste) { var l = L(liste); return l.Count == 0 ? 0 : l.Max(N); }

    // ─── Textes ──────────────────────────────────────────────────────────

    public static string Majuscules(object? v) => T(v).ToUpper(Fr);
    public static string Minuscules(object? v) => T(v).ToLower(Fr);
    // En caractères Unicode, comme les autres cibles et les limites « texte de … caracteres ».
    public static double Longueur(object? v) => v is Liste l ? l.Count : T(v).EnumerateRunes().Count();
    public static string Initiales(object? v) => string.Concat(T(v).Split(' ', StringSplitOptions.RemoveEmptyEntries).Take(2).Select(m => char.ToUpper(m[0], Fr)));
    public static string Remplacer(object? cherche, object? remplace, object? dans) => T(cherche).Length == 0 ? T(dans) : T(dans).Replace(T(cherche), T(remplace));
    public static string AvecMajuscule(string texte) => texte.Length == 0 ? texte : char.ToUpper(texte[0], Fr) + texte[1..];

    // ─── Écrire à la française ───────────────────────────────────────────

    public static string Nombre(object? v)
    {
        // Pas de nombre (l'objectif d'un modèle impossible) : rien, comme sur les autres cibles, jamais « 0 ».
        if (v is null) return "";
        // Un nombre entier (long) : chaque chiffre exact, même au-delà de 2⁵³ (9 007 199 254 740 993).
        if (v is long l) return l.ToString("#,##0", Langues.Culture);
        var d = N(v);
        return double.IsFinite(d) ? (Math.Abs(d) < 0.0005 ? 0.0 : d).ToString("#,##0.###", Langues.Culture) : "";
    }

    /// <summary>15000, FC → « 15 000 FC » ; 12.5, EUR → « 12,50 € » ; 12.5, USD → « 12,50 $ ».</summary>
    public static string Argent(object? v, string devise)
    {
        var d = N(v);
        if (!double.IsFinite(d)) return "";
        var c = Langues.Culture;
        var francais = Langues.Actuelle == "fr";
        return devise switch
        {
            "EUR" => francais ? d.ToString("#,##0.00", c) + " €" : "€" + d.ToString("#,##0.00", c),
            "USD" => francais ? d.ToString(d == Math.Round(d) ? "#,##0" : "#,##0.00", c) + " $" : "$" + d.ToString("#,##0.00", c),
            _ => Nombre(d) + " FC",
        };
    }

    public static string Taille(object? v, string unite)
    {
        var octets = N(v);
        if (!double.IsFinite(octets)) return "";
        var valeur = unite == "Mo" ? octets / 1_048_576 : octets / 1024;
        var francais = Langues.Actuelle == "fr";
        return valeur.ToString("#,##0.#", Langues.Culture) + " " + (francais ? unite : unite == "Mo" ? "MB" : "KB");
    }

    /// <summary>3, « article » → « 3 articles » ; 1 → « 1 article ».</summary>
    public static string Accorder(object? nombre, string mot)
    {
        var n = N(nombre);
        var ecrit = Nombre(n);
        if (Langues.Actuelle == "en")
        {
            if (n == 1) return ecrit + " " + mot;
            if (mot.EndsWith("s") || mot.EndsWith("x") || mot.EndsWith("z") || mot.EndsWith("ch") || mot.EndsWith("sh")) return ecrit + " " + mot + "es";
            if (mot.Length > 1 && mot.EndsWith("y") && !"aeiou".Contains(mot[^2])) return ecrit + " " + mot[..^1] + "ies";
            return ecrit + " " + mot + "s";
        }
        if (Langues.Actuelle != "fr") return ecrit + " " + mot;
        if (Math.Abs(n) < 2) return ecrit + " " + mot;
        if (mot.EndsWith("s") || mot.EndsWith("x") || mot.EndsWith("z")) return ecrit + " " + mot;
        if (mot.EndsWith("al") && mot != "bal" && mot != "festival" && mot != "carnaval") return ecrit + " " + mot[..^2] + "aux";
        if (mot.EndsWith("eau") || mot.EndsWith("au") || mot.EndsWith("eu")) return ecrit + " " + mot + "x";
        return ecrit + " " + mot + "s";
    }

    private static readonly string[] Mois = { "janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre" };
    private static readonly string[] Jours = { "dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi" };

    private static DateTime? JourDe(string texte)
    {
        if (texte.Length < 10) return null;
        return DateTime.TryParseExact(JourLocal(texte), "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var d) ? d : null;
    }

    public static string Date(object? v)
    {
        var texte = T(v);
        if (texte.Length == 0) return "";
        var d = JourDe(texte);
        if (d is null) return texte;
        return Langues.Actuelle == "fr" ? $"{d.Value.Day} {Mois[d.Value.Month - 1]} {d.Value.Year}" : d.Value.ToString("d MMMM yyyy", Langues.Culture);
    }

    public static string DateLongue(object? v)
    {
        var texte = T(v);
        if (texte.Length == 0) return "";
        var d = JourDe(texte);
        if (d is null) return texte;
        return Langues.Actuelle == "fr" ? $"{Jours[(int)d.Value.DayOfWeek]} {d.Value.Day} {Mois[d.Value.Month - 1]}" : d.Value.ToString(Langues.Actuelle == "en" ? "dddd d MMMM" : "dddd, d MMMM", Langues.Culture);
    }

${DATES_CS.slice(1)}
${DUREES_CS}

    public static string Depuis(object? v)
    {
        var texte = T(v);
        if (texte.Length == 0) return "";
        DateTime lue;
        if (texte.Length == 10 && JourDe(texte) is DateTime jour) lue = jour;
        else if (!DateTime.TryParse(texte, CultureInfo.InvariantCulture, DateTimeStyles.AdjustToUniversal | DateTimeStyles.AssumeUniversal, out lue)) return "";
        else lue = lue.ToLocalTime();
        var minutes = (int)Math.Floor((DateTime.Now - lue).TotalMinutes);
        return DureeEcoulee(minutes, Langues.Actuelle);
    }

    /// <summary>Un nombre entier écrit en lettres, en français (« deux cent quarante »).</summary>
    public static string EnLettres(object? v)
    {
        var d = N(v);
        if (d != Math.Round(d) || Math.Abs(d) >= 1e12 || Langues.Actuelle != "fr") return Nombre(d);
        var n = (long)Math.Abs(d);
        if (n == 0) return "zéro";
        string[] u = { "", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize", "dix-sept", "dix-huit", "dix-neuf" };
        string[] dz = { "", "", "vingt", "trente", "quarante", "cinquante", "soixante", "soixante", "quatre-vingt", "quatre-vingt" };
        string Cent(int x, bool fin)
        {
            var c = x / 100;
            var r = x % 100;
            var mots = new List<string>();
            if (c > 0) mots.Add(c == 1 ? "cent" : u[c] + (r == 0 && fin ? " cents" : " cent"));
            if (r > 0)
            {
                if (r < 20) mots.Add(u[r]);
                else
                {
                    var t = r / 10;
                    var un = r % 10;
                    if (t == 7 || t == 9) mots.Add(dz[t] + (un == 1 && t == 7 ? " et " : "-") + u[10 + un]);
                    else if (un == 0) mots.Add(dz[t] + (t == 8 && fin ? "s" : ""));
                    else mots.Add(dz[t] + (un == 1 && t != 8 ? " et " : "-") + u[un]);
                }
            }
            return string.Join(" ", mots);
        }
        var parties = new List<string>();
        var milliards = (int)(n / 1_000_000_000);
        var millions = (int)(n / 1_000_000 % 1000);
        var milliers = (int)(n / 1000 % 1000);
        var reste = (int)(n % 1000);
        if (milliards > 0) parties.Add(Cent(milliards, true) + (milliards > 1 ? " milliards" : " milliard"));
        if (millions > 0) parties.Add(Cent(millions, true) + (millions > 1 ? " millions" : " million"));
        if (milliers > 0) parties.Add(milliers == 1 ? "mille" : Cent(milliers, false) + " mille");
        if (reste > 0) parties.Add(Cent(reste, true));
        return (d < 0 ? "moins " : "") + string.Join(" ", parties);
    }

    // ─── Dates ───────────────────────────────────────────────────────────

    public static string Aujourdhui() => DateTime.Now.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
    public static string Maintenant() => DateTimeOffset.UtcNow.ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", CultureInfo.InvariantCulture);

    public static string Decaler(object? date, object? nombre, string unite, int signe)
    {
        var jour = JourDe(T(date)) ?? DateTime.Today;
        if (!double.IsFinite(N(nombre))) return "";
        var n = (int)N(nombre) * signe;
        var resultat = unite switch { "semaines" => jour.AddDays(7 * n), "mois" => jour.AddMonths(n), _ => jour.AddDays(n) };
        return resultat.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
    }

    public static double JoursEntre(object? debut, object? fin)
    {
        var a = JourDe(T(debut));
        var b = JourDe(T(fin));
        return a is null || b is null ? 0 : (b.Value - a.Value).TotalDays;
    }

    // ─── JSON ────────────────────────────────────────────────────────────

    /// <summary>Une clé écrite deux fois : la dernière valeur l'emporte, comme en JavaScript (« ToDictionary » lèverait une exception).</summary>
    static Fiche FicheDuJson(JsonElement e, Func<JsonElement, object?> valeur)
    {
        var fiche = new Fiche();
        foreach (var p in e.EnumerateObject()) fiche[p.Name] = valeur(p.Value);
        return fiche;
    }

    public static object? DepuisJson(JsonElement e) => e.ValueKind switch
    {
        JsonValueKind.String => e.GetString(),
        JsonValueKind.Number => e.GetDouble(),
        JsonValueKind.True => true,
        JsonValueKind.False => false,
        JsonValueKind.Array => new Liste(e.EnumerateArray().Select(DepuisJson)),
        JsonValueKind.Object => FicheDuJson(e, DepuisJson),
        _ => null,
    };

    public static object? LireJson(string texte)
    {
        if (string.IsNullOrWhiteSpace(texte)) return null;
        try
        {
            using var document = JsonDocument.Parse(texte);
            return DepuisJson(document.RootElement);
        }
        // Un texte que .NET ne sait pas lire (une demi-paire seule) lève une autre exception qu'un JSON mal formé.
        catch (Exception e) when (e is JsonException or InvalidOperationException)
        {
            return null;
        }
    }

    public static string EnJson(object? v)
    {
        using var flux = new MemoryStream();
        using (var w = new Utf8JsonWriter(flux)) Ecrire(w, v);
        return Encoding.UTF8.GetString(flux.ToArray());
    }

    private static void Ecrire(Utf8JsonWriter w, object? v)
    {
        switch (v)
        {
            case null: w.WriteNullValue(); break;
            case string s: w.WriteStringValue(s); break;
            case bool b: w.WriteBooleanValue(b); break;
            case decimal d: w.WriteStringValue(EcritDecimal(d)); break;
            case byte[] octets:
                w.WriteStartArray();
                foreach (var octet in octets) w.WriteNumberValue(octet);
                w.WriteEndArray();
                break;
            case double d: if (double.IsFinite(d)) w.WriteRawValue(TexteNombreJs(d)); else w.WriteNullValue(); break;
            case int i: w.WriteNumberValue(i); break;
            case long l: w.WriteNumberValue(l); break;
            case Fiche f:
                w.WriteStartObject();
                foreach (var (cle, valeur) in f) { w.WritePropertyName(cle); Ecrire(w, valeur); }
                w.WriteEndObject();
                break;
            case IEnumerable<object?> l:
                w.WriteStartArray();
                foreach (var e in l) Ecrire(w, e);
                w.WriteEndArray();
                break;
            default: w.WriteStringValue(v.ToString()); break;
        }
    }

    /// <summary>
    /// Une liste de fiches en CSV (séparateur « ; », comme l'attend un tableur français), avec les mêmes règles que
    /// le web : un texte qui commence par = + - ou @ reçoit une apostrophe (le tableur ne le lira pas comme une formule).
    /// </summary>
    public static string EnCsv(object? liste)
    {
        var lignes = L(liste).Select(e => e as Fiche ?? new Fiche { ["valeur"] = e }).ToList();
        if (lignes.Count == 0) return "";
        var colonnes = lignes.SelectMany(f => f.Keys).Distinct().ToList();
        string Cellule(object? v)
        {
            var t = T(v);
            if (v is string && t.Length > 0 && "=+-@\t\r".Contains(t[0]) && !System.Text.RegularExpressions.Regex.IsMatch(t, @"^[+-]?[0-9 \t\n\r   ().,-]+$")) t = "'" + t;
            return t.Contains(';') || t.Contains('"') || t.Contains('\n') || t.Contains('\r') ? "\"" + t.Replace("\"", "\"\"") + "\"" : t;
        }
        var sb = new StringBuilder();
        sb.AppendLine(string.Join(";", colonnes.Select(c => Cellule(c))));
        foreach (var f in lignes) sb.AppendLine(string.Join(";", colonnes.Select(c => Cellule(f.GetValueOrDefault(c)))));
        return sb.ToString();
    }
` + ALGEBRE_CS + STATISTIQUES_CS + FOURIER_CS + EDO_CS + String.raw`
}

/// <summary>
/// Les chemins de fichiers que le programme ouvre, avant toute ouverture et tout appel à une bibliothèque C. Une seule règle
/// pour les tableaux, l'optimisation, la vision, les images, les sons et les envois.
/// </summary>
public static class Chemins
{
    private static readonly System.Collections.Concurrent.ConcurrentDictionary<string, byte> choisis = new(StringComparer.OrdinalIgnoreCase);

    /// <summary>
    /// Où l'application note les fichiers choisis, d'un lancement à l'autre : une fiche gardée sur l'appareil rouvre encore
    /// son fichier demain. Seule l'empreinte du chemin y est écrite. Rien (les essais) : la mémoire seulement.
    /// </summary>
    public static string? Registre { get; set; }
    private const int RegistreMax = 4000;
    private static HashSet<string>? anciens;
    private static readonly object verrou = new();

    private static string Empreinte(string complet) =>
        Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(complet.ToUpperInvariant())));

    /// <summary>Les empreintes notées aux lancements d'avant ; un registre démesuré ou illisible ne compte pas.</summary>
    private static HashSet<string> Anciens()
    {
        if (anciens is not null) return anciens;
        anciens = new HashSet<string>(StringComparer.Ordinal);
        try
        {
            if (Registre is { } registre && File.Exists(registre) && new FileInfo(registre).Length <= RegistreMax * 80L)
                foreach (var ligne in File.ReadAllLines(registre)) if (ligne.Length == 64) anciens.Add(ligne);
        }
        catch (Exception) { }
        return anciens;
    }

    /// <summary>Un fichier que la personne a choisi (ou que l'application vient de créer) : il s'ouvre où qu'il soit, sur un partage réseau aussi.</summary>
    public static void Retenir(string chemin)
    {
        var complet = Path.GetFullPath(chemin);
        if (!choisis.TryAdd(complet, 0) || Registre is not { } registre) return;
        lock (verrou)
        {
            if (!Anciens().Add(Empreinte(complet))) return;
            try
            {
                var lignes = File.Exists(registre) && new FileInfo(registre).Length <= RegistreMax * 80L ? File.ReadAllLines(registre).Where(l => l.Length == 64).ToList() : new List<string>();
                lignes.Add(Empreinte(complet));
                File.WriteAllLines(registre, lignes.Skip(Math.Max(0, lignes.Count - RegistreMax)));
            }
            catch (Exception) { }
        }
    }

    private static bool EstChoisi(string chemin)
    {
        try
        {
            if (!Path.IsPathFullyQualified(chemin)) return false;
            var complet = Path.GetFullPath(chemin);
            if (choisis.ContainsKey(complet)) return true;
            lock (verrou) return Anciens().Contains(Empreinte(complet));
        }
        catch (Exception) { return false; }
    }

    private static bool EstAbsolu(string chemin) =>
        chemin[0] is '/' or '\\' || Path.IsPathRooted(chemin) || (chemin.Length >= 2 && char.IsAsciiLetter(chemin[0]) && chemin[1] == ':');

    /// <summary>« CON », « nul.txt », « COM1 » : sous Windows, un appareil et non un fichier, dans n'importe quel dossier.</summary>
    private static bool EstUnAppareil(string segment)
    {
        var point = segment.IndexOf('.');
        var nom = (point >= 0 ? segment[..point] : segment).TrimEnd(' ').ToUpperInvariant();
        return nom is "CON" or "PRN" or "AUX" or "NUL" or "CLOCK$" or "CONIN$" or "CONOUT$"
            || (nom.Length == 4 && (nom.StartsWith("COM", StringComparison.Ordinal) || nom.StartsWith("LPT", StringComparison.Ordinal)) && nom[3] is (>= '1' and <= '9') or '\u00B9' or '\u00B2' or '\u00B3');
    }

    /// <summary>Refuse un chemin réseau, une adresse, un appareil, un flux NTFS (« a.txt:b »), « .. » et un nom que Windows raccourcirait.</summary>
    private static void Verifier(string chemin)
    {
        if (string.IsNullOrEmpty(chemin)) throw new InvalidOperationException("le chemin du fichier est vide.");
        if (chemin.Contains('\0')) throw new InvalidOperationException("le chemin du fichier contient un caractère nul : il est refusé.");
        // Ouvrir « \\serveur\x » envoie l'identifiant Windows de la personne à ce serveur.
        if (chemin.Length >= 2 && chemin[0] is '/' or '\\' && chemin[1] is '/' or '\\') throw new InvalidOperationException($"« {chemin} » : un chemin réseau est refusé, sauf pour un fichier choisi par la personne.");
        if (chemin.Contains("://", StringComparison.Ordinal)) throw new InvalidOperationException($"« {chemin} » est une adresse, pas un fichier : elle est refusée.");
        var debut = chemin.Length >= 3 && char.IsAsciiLetter(chemin[0]) && chemin[1] == ':' && chemin[2] is '/' or '\\' ? 2 : 0;
        foreach (var segment in chemin[debut..].Split('/', '\\'))
        {
            if (segment.Length == 0 || segment == ".") continue;
            if (segment == "..") throw new InvalidOperationException($"« {chemin} » : un chemin avec « .. » est refusé, il sortirait du projet.");
            if (segment.Contains(':')) throw new InvalidOperationException($"« {chemin} » : un nom de fichier avec « : » est refusé (un flux caché de Windows).");
            if (segment[^1] is ' ' or '.') throw new InvalidOperationException($"« {chemin} » : un nom terminé par un point ou une espace est refusé, Windows ouvrirait un autre fichier.");
            if (EstUnAppareil(segment)) throw new InvalidOperationException($"« {segment} » est un nom de périphérique de Windows, pas un fichier : il est refusé.");
        }
    }

    /// <summary>
    /// Le vrai chemin, liens symboliques et jonctions suivis. Un fichier que OneDrive garde en ligne n'est pas un lien, même si
    /// Windows le marque d'un point d'analyse : LinkTarget ne répond que pour les vrais liens.
    /// </summary>
    private static string Reel(string complet)
    {
        var racine = Path.GetPathRoot(complet) ?? "";
        var courant = racine;
        foreach (var segment in complet[racine.Length..].Split(Path.DirectorySeparatorChar, StringSplitOptions.RemoveEmptyEntries))
        {
            courant = Path.Combine(courant, segment);
            FileSystemInfo info = Directory.Exists(courant) ? new DirectoryInfo(courant) : new FileInfo(courant);
            if (info.LinkTarget is null) continue;
            var cible = info.ResolveLinkTarget(returnFinalTarget: true)?.FullName;
            // La cible peut elle-même passer par un lien (macOS : /var) : on la suit aussi.
            if (cible is not null) courant = cible == courant ? cible : Reel(cible);
        }
        return courant;
    }

    /// <summary>Un fichier du projet : un chemin relatif, qui n'en sort pas. Un lien qui reste dans le projet est suivi.</summary>
    public static string DuProjet(string chemin)
    {
        Verifier(chemin);
        if (EstAbsolu(chemin)) throw new InvalidOperationException($"« {chemin} » : indiquez un chemin relatif, dans le projet.");
        var racine = Reel(Path.GetFullPath(Directory.GetCurrentDirectory()));
        string reel;
        try { reel = Reel(Path.GetFullPath(Path.Combine(racine, chemin))); }
        catch (IOException) { throw new InvalidOperationException($"« {chemin} » : ce lien ne mène à aucun fichier."); }
        if (!reel.StartsWith(racine.EndsWith(Path.DirectorySeparatorChar) ? racine : racine + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException($"« {chemin} » est un lien qui sort du projet : il est refusé.");
        return chemin;
    }

    /// <summary>
    /// Le fichier d'une fiche (« photo.chemin ») : choisi par la personne, créé par l'application, ou du projet. Une fiche venue
    /// du serveur peut porter n'importe quel chemin : elle ne fait ni envoyer, ni lire un autre fichier de cette machine.
    /// </summary>
    public static string DUneFiche(string chemin)
    {
        if (!string.IsNullOrEmpty(chemin) && EstChoisi(chemin)) return chemin;
        Verifier(chemin);
        if (EstAbsolu(chemin)) throw new InvalidOperationException($"« {chemin} » : ce fichier n'a pas été choisi dans l'application.");
        return DuProjet(chemin);
    }

    /// <summary>Un chemin écrit dans le programme, ou une image affichée sans quitter cette machine : choisi, de cette machine, ou du projet.</summary>
    public static string DeCetteMachine(string chemin)
    {
        if (!string.IsNullOrEmpty(chemin) && EstChoisi(chemin)) return chemin;
        Verifier(chemin);
        return EstAbsolu(chemin) ? chemin : DuProjet(chemin);
    }

    /// <summary>Le fichier d'une adresse « file: », vérifié ; rien si elle est refusée.</summary>
    public static Uri? DUneAdresse(string adresse)
    {
        if (!Uri.TryCreate(adresse, UriKind.Absolute, out var uri) || !uri.IsFile) return null;
        try { DeCetteMachine(uri.LocalPath); return uri; }
        catch (Exception) { return null; }
    }
}
` + MATHS_EXACTES_CS;
