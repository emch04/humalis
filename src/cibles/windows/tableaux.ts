/**
 * Les tableaux de données en C# (Windows) : l'exécuteur de repli, en mémoire. Il interprète le plan d'un tableau
 * (src/cibles/commun/tableaux-plan.ts) et rend exactement ce que rend l'exécuteur de repli JavaScript
 * (src/cibles/commun/tableaux-js.ts), comme ses jumeaux Swift et Kotlin.
 *
 * Les valeurs : null, bool, double (les nombres, entiers compris), string (les textes et les dates), decimal (les
 * décimaux), Liste, Fiche. Écrit avec String.raw : le C# s'écrit tel quel.
 */

export const TABLEAUX_CS = String.raw`// Produit par Humalis : les tableaux de données, calculés en mémoire.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Numerics;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Humalis;

// ─── Le plan, lu une fois ────────────────────────────────────────────────

/// <summary>Une expression lue sur chaque ligne (src/ri/tableaux.ts).</summary>
public abstract record ExpressionTableau
{
    public sealed record Colonne(string Nom) : ExpressionTableau;
    public sealed record Parametre(int Rang) : ExpressionTableau;
    public sealed record Calcul(string Operateur, ExpressionTableau Gauche, ExpressionTableau Droite) : ExpressionTableau;
    public sealed record Fonction(string Nom, List<ExpressionTableau> Arguments, int Chiffres) : ExpressionTableau;
    public sealed record Test(TestTableau Condition) : ExpressionTableau;
    public sealed record Decalage(ExpressionTableau Date, ExpressionTableau Nombre, string Unite, int Signe) : ExpressionTableau;
    public sealed record Agregat(string Operation, ExpressionTableau? Valeur, bool Lignes, bool Decimal) : ExpressionTableau;
    /// <summary>La k-ième fenêtre de la colonne calculée, calculée avant sur tout le tableau.</summary>
    public sealed record Fenetre(int Rang) : ExpressionTableau;
}

public abstract record TestTableau
{
    public sealed record Et(TestTableau Gauche, TestTableau Droite) : TestTableau;
    public sealed record Ou(TestTableau Gauche, TestTableau Droite) : TestTableau;
    public sealed record Comparaison(string Operateur, ExpressionTableau Gauche, ExpressionTableau? Droite, bool Negation) : TestTableau;
}

/// <summary>« cumul de », « rang par »… : sa valeur pour chaque ligne vient de tout le tableau.</summary>
public sealed record FenetreTableau(string Operation, ExpressionTableau Valeur, string Type, List<ExpressionTableau> Partition, bool Decroissant, int Lignes);

/// <summary>Une colonne calculée, une clé, un calcul de résumé : son nom, son expression et ses fenêtres.</summary>
public sealed record CalculTableau(string Nom, ExpressionTableau Valeur, List<FenetreTableau> Fenetres);

/// <summary>Une colonne : son nom, son type, son nom dans une fiche, son nom dans le fichier.</summary>
public sealed record ColonneTableau(string Nom, string Type, string Fiche, string? Source);

internal static class PlanTableau
{
    public static string Texte(JsonElement d, string cle, string defaut = "") =>
        d.ValueKind == JsonValueKind.Object && d.TryGetProperty(cle, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString()! : defaut;
    public static int Entier(JsonElement d, string cle, int defaut = 0) =>
        d.ValueKind == JsonValueKind.Object && d.TryGetProperty(cle, out var v) && v.ValueKind == JsonValueKind.Number ? v.GetInt32() : defaut;
    public static bool Vrai(JsonElement d, string cle) =>
        d.ValueKind == JsonValueKind.Object && d.TryGetProperty(cle, out var v) && v.ValueKind == JsonValueKind.True;
    public static bool A(JsonElement d, string cle) => d.ValueKind == JsonValueKind.Object && d.TryGetProperty(cle, out _);
    public static JsonElement Lire(JsonElement d, string cle) => d.ValueKind == JsonValueKind.Object && d.TryGetProperty(cle, out var v) ? v : default;
    public static IEnumerable<JsonElement> Tableau(JsonElement d) => d.ValueKind == JsonValueKind.Array ? d.EnumerateArray() : Enumerable.Empty<JsonElement>();

    /// <summary>Le type d'une expression de ligne, quand il se déduit de ses colonnes (comme typeLigne en TypeScript).</summary>
    public static string? TypeLigne(JsonElement d)
    {
        switch (Texte(d, "genre"))
        {
            case "colonne": case "valeur": return A(d, "type") ? Texte(d, "type") : null;
            case "calcul":
                var a = TypeLigne(Lire(d, "gauche"));
                var b = TypeLigne(Lire(d, "droite"));
                if (a == "decimal" || b == "decimal") return "decimal";
                return Texte(d, "operateur") != "/" && a == "entier" && b == "entier" ? "entier" : "nombre";
            case "fonction": return Texte(d, "nom") switch { "enDecimal" => "decimal", "enNombre" => "nombre", _ => null };
            case "agregat": return Texte(d, "operation") == "nombre" ? "entier" : TypeLigne(Lire(d, "valeur")) == "decimal" ? "decimal" : null;
            case "fenetre": return Texte(d, "operation") == "rang" ? "entier" : Texte(d, "type");
            default: return null;
        }
    }

    public static List<CalculTableau> Calculs(IEnumerable<JsonElement> liste) => liste.Select(d =>
    {
        var lecteur = new LecteurPlan();
        var valeur = lecteur.Expression(Lire(d, "valeur"));
        return new CalculTableau(Texte(d, "nom"), valeur, lecteur.Fenetres);
    }).ToList();
}

/// <summary>Lit les expressions d'un plan ; « Fenetres » reçoit les fenêtres dans l'ordre où le calcul les nomme.</summary>
internal sealed class LecteurPlan
{
    public List<FenetreTableau> Fenetres { get; } = new();

    public ExpressionTableau Expression(JsonElement d)
    {
        switch (PlanTableau.Texte(d, "genre"))
        {
            case "colonne": return new ExpressionTableau.Colonne(PlanTableau.Texte(d, "nom"));
            case "valeur": return new ExpressionTableau.Parametre(PlanTableau.Entier(d, "rang"));
            case "calcul": return new ExpressionTableau.Calcul(PlanTableau.Texte(d, "operateur", "+"), Expression(PlanTableau.Lire(d, "gauche")), Expression(PlanTableau.Lire(d, "droite")));
            case "fonction": return new ExpressionTableau.Fonction(PlanTableau.Texte(d, "nom"), PlanTableau.Tableau(PlanTableau.Lire(d, "arguments")).Select(Expression).ToList(), PlanTableau.Entier(d, "chiffres"));
            case "test": return new ExpressionTableau.Test(Test(PlanTableau.Lire(d, "test")));
            case "decalage": return new ExpressionTableau.Decalage(Expression(PlanTableau.Lire(d, "date")), Expression(PlanTableau.Lire(d, "nombre")), PlanTableau.Texte(d, "unite", "jours"), PlanTableau.Entier(d, "signe"));
            case "agregat":
                var aValeur = PlanTableau.A(d, "valeur");
                return new ExpressionTableau.Agregat(PlanTableau.Texte(d, "operation"), aValeur ? Expression(PlanTableau.Lire(d, "valeur")) : null, PlanTableau.Vrai(d, "lignes"),
                    aValeur && PlanTableau.TypeLigne(PlanTableau.Lire(d, "valeur")) == "decimal");
            case "fenetre":
                // Les expressions d'une fenêtre ne lisent pas d'autre fenêtre : un lecteur à part.
                var interne = new LecteurPlan();
                Fenetres.Add(new FenetreTableau(PlanTableau.Texte(d, "operation"), interne.Expression(PlanTableau.Lire(d, "valeur")), PlanTableau.Texte(d, "type", "nombre"),
                    PlanTableau.Tableau(PlanTableau.Lire(d, "partition")).Select(interne.Expression).ToList(), PlanTableau.Vrai(d, "decroissant"), PlanTableau.Entier(d, "lignes", 1)));
                return new ExpressionTableau.Fenetre(Fenetres.Count - 1);
            default: return new ExpressionTableau.Parametre(-1);
        }
    }

    public TestTableau Test(JsonElement d)
    {
        var operateur = PlanTableau.Texte(d, "operateur");
        if (operateur == "et") return new TestTableau.Et(Test(PlanTableau.Lire(d, "gauche")), Test(PlanTableau.Lire(d, "droite")));
        if (operateur == "ou") return new TestTableau.Ou(Test(PlanTableau.Lire(d, "gauche")), Test(PlanTableau.Lire(d, "droite")));
        return new TestTableau.Comparaison(operateur, Expression(PlanTableau.Lire(d, "gauche")), PlanTableau.A(d, "droite") ? Expression(PlanTableau.Lire(d, "droite")) : null, PlanTableau.Vrai(d, "negation"));
    }
}

// ─── Le tableau ──────────────────────────────────────────────────────────

/// <summary>
/// Un tableau de données : son plan (un nœud), ses valeurs et ses entrées. Le calcul se fait à la première lecture,
/// puis reste en mémoire.
/// </summary>
public sealed class TableauHumalis
{
    public JsonElement Plan { get; }
    public string Op { get; }
    public int Ligne { get; }
    public List<object?> Valeurs { get; }
    public TableauHumalis? Source { get; }
    public TableauHumalis? Autre { get; }
    public List<ColonneTableau> Colonnes { get; private set; }
    private List<Dictionary<string, object?>>? calculees;

    public TableauHumalis(JsonElement plan, IEnumerable<object?> valeurs, TableauHumalis? source = null, TableauHumalis? autre = null)
    {
        Plan = plan;
        Op = PlanTableau.Texte(plan, "op");
        Ligne = PlanTableau.Entier(plan, "ligne");
        Valeurs = valeurs.Select(ValeursTableau.Normaliser).ToList();
        Source = source;
        Autre = autre;
        Colonnes = PlanTableau.Tableau(PlanTableau.Lire(plan, "colonnes")).Select(c =>
        {
            var a = c.EnumerateArray().ToList();
            var nom = a[0].GetString()!;
            return new ColonneTableau(nom, a.Count > 1 ? a[1].GetString()! : "texte", a.Count > 2 && a[2].ValueKind == JsonValueKind.String ? a[2].GetString()! : nom,
                a.Count > 3 && a[3].ValueKind == JsonValueKind.String ? a[3].GetString() : null);
        }).ToList();
    }

    /// <summary>Le plan écrit en JSON par le compilateur.</summary>
    public TableauHumalis(string json, IEnumerable<object?> valeurs, TableauHumalis? source = null, TableauHumalis? autre = null)
        : this(JsonDocument.Parse(json).RootElement.Clone(), valeurs, source, autre) { }

    private static ErreurHumalis Erreur(string message) => new(message);

    /// <summary>Les lignes, dans leur ordre.</summary>
    public List<Dictionary<string, object?>> Lignes() => calculees ??= Calculer();

    /// <summary>Une ligne en fiche : ses cases par nom de champ.</summary>
    public Fiche EnFiche(Dictionary<string, object?> l)
    {
        var champs = new Dictionary<string, object?>();
        foreach (var c in Colonnes) champs[c.Fiche] = l.GetValueOrDefault(c.Nom);
        return new Fiche(champs);
    }

    // ─── Les lectures ────────────────────────────────────────────────────

    public Liste EnListe() => new(Lignes().Select(l => (object?)EnFiche(l)));
    public int Nombre() => Lignes().Count;
    public Liste Colonne(string nom) => new(Lignes().Select(l => l.GetValueOrDefault(nom)));
    public int Manquants(string nom) => Lignes().Count(l => l.GetValueOrDefault(nom) is null);
    /// <summary>La seule ligne d'un résumé sans « regroupe par ».</summary>
    public Fiche? PremiereFiche() => Lignes().Count > 0 ? EnFiche(Lignes()[0]) : null;

    /// <summary>« somme de t.prix »… : comme sur une liste, une colonne sans valeur donne 0 (sauf médiane et écart type).</summary>
    public object? Agregat(string operation, string nom)
    {
        var dec = Colonnes.FirstOrDefault(c => c.Nom == nom)?.Type == "decimal";
        var g = Lignes();
        if (!g.Any(l => l.GetValueOrDefault(nom) is not null))
        {
            if (operation is "mediane" or "ecartType")
                throw Erreur($"« {(operation == "mediane" ? "mediane de" : "ecart type de")} » se calcule sur une colonne qui a au moins un nombre ; « {nom} » n’en a pas.");
            return dec ? 0m : 0.0;
        }
        return CalculsTableau.Agreger(operation, g.Select(l => l.GetValueOrDefault(nom)).ToList(), dec);
    }

    // ─── Le calcul ───────────────────────────────────────────────────────

    private object? Entree(int i) => i < Valeurs.Count ? Valeurs[i] : null;

    private Dictionary<string, object?> Projeter(Dictionary<string, object?> l) => Colonnes.ToDictionary(c => c.Nom, c => l.GetValueOrDefault(c.Nom));

    private List<Dictionary<string, object?>> Calculer()
    {
        var v = Valeurs.Skip(PlanTableau.Entier(Plan, "entrees")).ToList();
        List<Dictionary<string, object?>> S() => Source!.Lignes();
        switch (Op)
        {
            case "lire":
            {
                if (Entree(0) is not string chemin) throw Erreur($"« lire tableau » attend le chemin du fichier (ligne {Ligne}).");
                var cible = FichiersTableau.VerifierCheminLecture(chemin);
                var format = PlanTableau.A(Plan, "format") ? PlanTableau.Texte(Plan, "format") : FichiersTableau.FormatDuChemin(cible);
                if (format == "parquet") throw Erreur($"lire un fichier Parquet demande DuckDB (ligne {Ligne}).");
                if (!File.Exists(cible)) throw Erreur($"le fichier « {chemin} » n’existe pas (ligne {Ligne}).");
                return format == "json" ? LireJson(cible) : LireCsv(cible);
            }
            case "liste":
            {
                if (Entree(0) is not List<object?> fiches) throw Erreur($"« en tableau de » attend une liste de fiches (ligne {Ligne}).");
                return fiches.Select(f => Colonnes.ToDictionary(c => c.Nom, c => f is IDictionary<string, object?> d && d.TryGetValue(c.Fiche, out var x) ? x : null)).ToList();
            }
            case "filtre":
            {
                var test = new LecteurPlan().Test(PlanTableau.Lire(Plan, "test"));
                return S().Where(l => EvaluerTest(test, l, v, new(), 0, null)).ToList();
            }
            case "tri":
            {
                var cles = PlanTableau.Tableau(PlanTableau.Lire(Plan, "cles")).Select(c => (PlanTableau.Texte(c, "colonne"), PlanTableau.Texte(c, "type"), PlanTableau.Vrai(c, "decroissant"))).ToList();
                var rangees = S().Select((l, i) => (l, i)).ToList();
                rangees.Sort((a, b) =>
                {
                    foreach (var (colonne, type, decroissant) in cles)
                    {
                        var x = a.l.GetValueOrDefault(colonne);
                        var y = b.l.GetValueOrDefault(colonne);
                        var c = CalculsTableau.Comparer(x, y, type);
                        if (decroissant && x is not null && y is not null) c = -c;
                        if (c != 0) return c;
                    }
                    return a.i.CompareTo(b.i);
                });
                return rangees.Select(r => r.l).ToList();
            }
            case "premiers":
                return S().Take(Math.Max(0, (int)CalculsTableau.EntierLoinDeZero(CalculsTableau.Nombre(Entree(0))))).ToList();
            case "colonnes":
                return S().Select(Projeter).ToList();
            case "renommer":
            {
                var ancien = PlanTableau.Texte(Plan, "ancien");
                var nouveau = PlanTableau.Texte(Plan, "nouveau");
                return S().Select(l => Colonnes.ToDictionary(c => c.Nom, c => l.GetValueOrDefault(c.Nom == nouveau ? ancien : c.Nom))).ToList();
            }
            case "calculs":
            {
                // Une colonne après l'autre : la suivante lit la précédente, et les fenêtres voient tout le tableau.
                var courantes = S();
                foreach (var calcul in PlanTableau.Calculs(PlanTableau.Tableau(PlanTableau.Lire(Plan, "calculs"))))
                {
                    var fenetres = calcul.Fenetres.Select(w => Fenetre(w, courantes, v)).ToList();
                    courantes = courantes.Select((l, i) => new Dictionary<string, object?>(l) { [calcul.Nom] = Evaluer(calcul.Valeur, l, v, new(), i, fenetres) }).ToList();
                }
                return courantes.Select(Projeter).ToList();
            }
            case "resume": return Resume(S(), v);
            case "joindre": return Jointure(S(), Autre!.Lignes());
            case "sansManquants":
            {
                var noms = PlanTableau.Tableau(PlanTableau.Lire(Plan, "noms")).Select(n => n.GetString()!).ToList();
                return S().Where(l => noms.All(n => l.GetValueOrDefault(n) is not null)).ToList();
            }
            case "remplir":
            {
                var nom = PlanTableau.Texte(Plan, "colonne");
                return S().Select(l => l.GetValueOrDefault(nom) is null ? new Dictionary<string, object?>(l) { [nom] = v.FirstOrDefault() } : l).ToList();
            }
            case "statistiques": return Statistiques(S());
            case "croise": return Croise(S(), v);
            case "sql": throw Erreur($"« requete sql » demande DuckDB (ligne {Ligne}).");
            default: throw Erreur($"opération de tableau inconnue : {Op}");
        }
    }

    // ─── Les fichiers ────────────────────────────────────────────────────

    private List<Dictionary<string, object?>> LireCsv(string chemin)
    {
        FichiersTableau.VerifierTailleFichier(chemin);
        var texte = File.ReadAllText(chemin, new UTF8Encoding(false));
        var premiere = texte.StartsWith('﻿') ? texte[1..] : texte;
        var fin = premiere.IndexOfAny(new[] { '\n', '\r' });
        if (fin >= 0) premiere = premiere[..fin];
        var separateurEcrit = PlanTableau.Texte(Plan, "separateur");
        var separateur = separateurEcrit.Length > 0 ? separateurEcrit[0] : FichiersTableau.DevinerSeparateur(premiere);
        var virgule = PlanTableau.Vrai(Plan, "virguleDecimale") || separateur == ';';
        var sansEntete = PlanTableau.Vrai(Plan, "sansEntete");
        List<(string Brut, string Nom)> fichier;
        if (sansEntete)
        {
            var n = FichiersTableau.DecouperCsv(premiere, separateur, 1).FirstOrDefault()?.Count ?? 0;
            fichier = Enumerable.Range(1, n).Select(i => ($"colonne_{i}", $"colonne_{i}")).ToList();
        }
        else
        {
            var pris = new HashSet<string>();
            fichier = (FichiersTableau.DecouperCsv(premiere, separateur, 1).FirstOrDefault() ?? new List<string>()).Select((brut, i) => (brut, FichiersTableau.NomDeColonne(brut, i + 1, pris))).ToList();
        }
        var rangs = Colonnes.Select(c =>
        {
            var i = fichier.FindIndex(f => c.Source is not null ? f.Brut == c.Source : f.Nom == c.Nom);
            if (i < 0) throw Erreur($"le fichier « {chemin} » n’a pas de colonne « {c.Source ?? c.Nom} » (ligne {Ligne}).");
            return i;
        }).ToList();
        var toutes = FichiersTableau.DecouperCsv(texte, separateur, int.MaxValue);
        var donnees = sansEntete ? toutes : toutes.Skip(1).ToList();
        return donnees.Select((cases, n) => Colonnes.Select((c, i) => (c, i)).ToDictionary(x => x.c.Nom, x =>
            FichiersTableau.ValeurDeCase(rangs[x.i] < cases.Count ? cases[rangs[x.i]] : "", x.c.Type, virgule,
                $"le fichier « {chemin} », à sa ligne {n + (sansEntete ? 1 : 2)}, colonne « {x.c.Nom} »", Ligne))).ToList();
    }

    private List<Dictionary<string, object?>> LireJson(string chemin)
    {
        FichiersTableau.VerifierTailleFichier(chemin);
        var texte = File.ReadAllText(chemin, new UTF8Encoding(false));
        if (texte.StartsWith('﻿')) texte = texte[1..];
        var bas = chemin.ToLowerInvariant();
        List<JsonElement> objets;
        if (bas.EndsWith(".jsonl") || bas.EndsWith(".ndjson"))
            objets = Regex.Split(texte, "\r?\n").Where(l => l.Trim().Length > 0).Select(l => JsonDocument.Parse(l).RootElement.Clone()).ToList();
        else
        {
            var racine = JsonDocument.Parse(texte).RootElement;
            if (racine.ValueKind != JsonValueKind.Array) throw Erreur($"le fichier « {chemin} » n’est pas une liste d’objets JSON (ligne {Ligne}).");
            objets = racine.EnumerateArray().Select(e => e.Clone()).ToList();
        }
        return objets.Select((objet, n) => Colonnes.ToDictionary(c => c.Nom, c =>
        {
            var ou = $"le fichier « {chemin} », à son objet {n + 1}, colonne « {c.Nom} »";
            if (objet.ValueKind != JsonValueKind.Object || !objet.TryGetProperty(c.Source ?? c.Nom, out var x) || x.ValueKind == JsonValueKind.Null) return (object?)null;
            switch (c.Type)
            {
                case "texte":
                    return x.ValueKind switch
                    {
                        JsonValueKind.String => x.GetString(),
                        JsonValueKind.Number => CalculsTableau.TexteNombreJs(x.GetDouble()),
                        JsonValueKind.True => "true",
                        JsonValueKind.False => "false",
                        _ => x.GetRawText(),
                    };
                case "entier": case "nombre":
                    if (x.ValueKind != JsonValueKind.Number || (c.Type == "entier" && Math.Round(x.GetDouble()) != x.GetDouble()))
                        throw Erreur($"{ou} : {FichiersTableau.JsonDe(x)} n’est pas {(c.Type == "entier" ? "un nombre entier" : "un nombre")}.");
                    return x.GetDouble();
                case "booleen":
                    if (x.ValueKind != JsonValueKind.True && x.ValueKind != JsonValueKind.False) throw Erreur($"{ou} : {FichiersTableau.JsonDe(x)} n’est pas un booléen.");
                    return x.GetBoolean();
                case "decimal":
                    var ecrit = x.ValueKind switch
                    {
                        JsonValueKind.String => x.GetString()!,
                        JsonValueKind.Number => CalculsTableau.TexteNombreJs(x.GetDouble()),
                        _ => throw Erreur($"{ou} : {FichiersTableau.JsonDe(x)} n’est pas un nombre décimal."),
                    };
                    return FichiersTableau.ValeurDeCase(ecrit, "decimal", false, ou, Ligne);
                default:
                    return FichiersTableau.ValeurDeCase(x.ValueKind == JsonValueKind.String ? x.GetString()! : x.GetRawText(), "date", false, ou, Ligne);
            }
        })).ToList();
    }

    // ─── Résumé, jointure, statistiques, tableau croisé ──────────────────

    private List<(List<object?> Valeurs, List<Dictionary<string, object?>> Lignes)> Groupes(List<Dictionary<string, object?>> lignes, List<CalculTableau> cles, List<object?> v)
    {
        if (cles.Count == 0) return new() { (new List<object?>(), lignes) };
        var ordre = new List<string>();
        var parCle = new Dictionary<string, (List<object?> Valeurs, List<Dictionary<string, object?>> Lignes)>();
        foreach (var l in lignes)
        {
            var valeurs = cles.Select(c => Evaluer(c.Valeur, l, v, new(), 0, new())).ToList();
            var cle = string.Join("\u001F", valeurs.Select(CalculsTableau.CleDeValeur));
            if (!parCle.ContainsKey(cle)) { ordre.Add(cle); parCle[cle] = (valeurs, new()); }
            parCle[cle].Lignes.Add(l);
        }
        return ordre.Select(k => parCle[k]).ToList();
    }

    private List<Dictionary<string, object?>> Resume(List<Dictionary<string, object?>> lignes, List<object?> v)
    {
        var cles = PlanTableau.Calculs(PlanTableau.Tableau(PlanTableau.Lire(Plan, "cles")));
        var calculs = PlanTableau.Calculs(PlanTableau.Tableau(PlanTableau.Lire(Plan, "calculs")));
        var sortie = Groupes(lignes, cles, v).Select(groupe =>
        {
            var l = new Dictionary<string, object?>();
            for (var i = 0; i < cles.Count; i++) l[cles[i].Nom] = groupe.Valeurs[i];
            foreach (var c in calculs) l[c.Nom] = Evaluer(c.Valeur, new(), v, groupe.Lignes, 0, new());
            return l;
        }).ToList();
        if (PlanTableau.Vrai(Plan, "parFrequence") && calculs.Count > 0)
        {
            // Du plus fréquent au moins fréquent, à égalité dans l'ordre d'apparition.
            var nom = calculs[0].Nom;
            var rangees = sortie.Select((l, i) => (l, i)).ToList();
            rangees.Sort((a, b) =>
            {
                var x = CalculsTableau.Nombre(a.l.GetValueOrDefault(nom));
                var y = CalculsTableau.Nombre(b.l.GetValueOrDefault(nom));
                return x != y ? y.CompareTo(x) : a.i.CompareTo(b.i);
            });
            return rangees.Select(r => r.l).ToList();
        }
        return sortie;
    }

    private List<Dictionary<string, object?>> Jointure(List<Dictionary<string, object?>> gauche, List<Dictionary<string, object?>> droite)
    {
        var paires = PlanTableau.Tableau(PlanTableau.Lire(Plan, "paires")).Select(p => { var a = p.EnumerateArray().ToList(); return (a[0].GetString()!, a[1].GetString()!); }).ToList();
        var reliant = PlanTableau.Vrai(Plan, "reliant");
        var sorte = PlanTableau.Texte(Plan, "jointure", "interne");
        string? Cle(Dictionary<string, object?> l, bool aGauche)
        {
            var valeurs = paires.Select(p => l.GetValueOrDefault(aGauche ? p.Item1 : p.Item2)).ToList();
            return valeurs.Any(x => x is null) ? null : string.Join("\u001F", valeurs.Select(CalculsTableau.CleDeValeur));
        }
        var index = new Dictionary<string, List<int>>();
        for (var i = 0; i < droite.Count; i++)
        {
            var k = Cle(droite[i], false);
            if (k is null) continue;
            if (!index.TryGetValue(k, out var liste)) index[k] = liste = new();
            liste.Add(i);
        }
        var partagees = reliant ? new HashSet<string>() : paires.Select(p => p.Item1).ToHashSet();
        var nomsGauche = Source!.Colonnes.Select(c => c.Nom).ToHashSet();
        Dictionary<string, object?> Assembler(Dictionary<string, object?>? a, Dictionary<string, object?>? b) => Colonnes.ToDictionary(c => c.Nom, c =>
        {
            var nom = c.Nom;
            if (partagees.Contains(nom)) return a?.GetValueOrDefault(nom) ?? b?.GetValueOrDefault(nom);
            var deGauche = a is not null ? a.ContainsKey(nom) : nomsGauche.Contains(nom) || !(b is not null && b.ContainsKey(nom));
            return deGauche ? a?.GetValueOrDefault(nom) : b?.GetValueOrDefault(nom);
        });
        var sortie = new List<Dictionary<string, object?>>();
        var vues = new HashSet<int>();
        foreach (var a in gauche)
        {
            var k = Cle(a, true);
            if (k is not null && index.TryGetValue(k, out var trouvees)) foreach (var i in trouvees) { vues.Add(i); sortie.Add(Assembler(a, droite[i])); }
            else if (sorte != "interne") sortie.Add(Assembler(a, null));
        }
        if (sorte == "complete") for (var i = 0; i < droite.Count; i++) if (!vues.Contains(i)) sortie.Add(Assembler(null, droite[i]));
        return sortie;
    }

    private List<Dictionary<string, object?>> Statistiques(List<Dictionary<string, object?>> lignes) =>
        PlanTableau.Tableau(PlanTableau.Lire(Plan, "mesurees")).Select(m =>
        {
            var nom = m.GetString()!;
            var valeurs = lignes.Select(l => l.GetValueOrDefault(nom)).Where(x => x is not null).Select(x => x is decimal d ? (object?)CalculsTableau.Nombre(d) : x).ToList();
            var nombres = valeurs.Select(CalculsTableau.Nombre).ToList();
            return new Dictionary<string, object?>
            {
                ["colonne"] = nom, ["nombre"] = (double)valeurs.Count, ["manquants"] = (double)(lignes.Count - valeurs.Count),
                ["minimum"] = CalculsTableau.Agreger("minimum", valeurs, false), ["maximum"] = CalculsTableau.Agreger("maximum", valeurs, false),
                ["moyenne"] = CalculsTableau.Agreger("moyenne", valeurs, false), ["ecart_type"] = CalculsTableau.Agreger("ecartType", valeurs, false),
                ["premier_quartile"] = nombres.Count == 0 ? null : CalculsTableau.Quantile(nombres, 0.25), ["mediane"] = CalculsTableau.Agreger("mediane", valeurs, false),
                ["troisieme_quartile"] = nombres.Count == 0 ? null : CalculsTableau.Quantile(nombres, 0.75),
            };
        }).ToList();

    /// <summary>Un tableau croisé : une colonne par valeur de la seconde clé (triées, l'ordre français pour des textes).</summary>
    private List<Dictionary<string, object?>> Croise(List<Dictionary<string, object?>> lignes, List<object?> v)
    {
        var lignesCle = PlanTableau.Calculs(new[] { PlanTableau.Lire(Plan, "lignes") })[0];
        var entetesCle = PlanTableau.Calculs(new[] { PlanTableau.Lire(Plan, "entetes") })[0];
        var calcul = PlanTableau.Calculs(new[] { PlanTableau.Lire(Plan, "calcul") })[0];
        var typeEntetes = PlanTableau.Texte(PlanTableau.Lire(Plan, "entetes"), "type", "texte");
        var typeCalcul = PlanTableau.Texte(PlanTableau.Lire(Plan, "calcul"), "type", "nombre");
        var vus = new HashSet<string>();
        var distinctes = new List<object?>();
        foreach (var l in lignes)
        {
            var x = Evaluer(entetesCle.Valeur, l, v, new(), 0, new());
            if (x is not null && vus.Add(CalculsTableau.CleDeValeur(x))) distinctes.Add(x);
        }
        var triees = distinctes.Select((x, i) => (x, i)).ToList();
        triees.Sort((a, b) => { var c = CalculsTableau.Comparer(a.x, b.x, typeEntetes); return c != 0 ? c : a.i.CompareTo(b.i); });
        var entetes = triees.Select(t => t.x).ToList();
        Colonnes = new List<ColonneTableau> { Colonnes[0] }.Concat(entetes.Select(x => { var nom = CalculsTableau.NomDEnTete(x); return new ColonneTableau(nom, typeCalcul, nom, null); })).ToList();
        return Groupes(lignes, new() { lignesCle }, v).Select(groupe =>
        {
            var l = new Dictionary<string, object?> { [lignesCle.Nom] = groupe.Valeurs[0] };
            foreach (var x in entetes)
            {
                var dedans = groupe.Lignes.Where(ligne => CalculsTableau.Egales(Evaluer(entetesCle.Valeur, ligne, v, new(), 0, new()), x)).ToList();
                l[CalculsTableau.NomDEnTete(x)] = dedans.Count == 0 ? null : Evaluer(calcul.Valeur, new(), v, dedans, 0, new());
            }
            return l;
        }).ToList();
    }

    /// <summary>Les colonnes d'un tableau croisé viennent des données : son calcul les donne.</summary>
    public List<ColonneTableau> ColonnesFinales()
    {
        if (Op == "croise") Lignes();
        return Colonnes;
    }

    // ─── Les expressions ─────────────────────────────────────────────────

    /// <summary>Une expression sur la ligne « l » (ou le groupe « g » d'un résumé) ; « f[k][i] » : la k-ième fenêtre de la ligne i.</summary>
    private object? Evaluer(ExpressionTableau e, Dictionary<string, object?> l, List<object?> v, List<Dictionary<string, object?>> g, int i, List<List<object?>>? f) => e switch
    {
        ExpressionTableau.Colonne c => l.GetValueOrDefault(c.Nom),
        ExpressionTableau.Parametre x => x.Rang >= 0 && x.Rang < v.Count ? v[x.Rang] : null,
        ExpressionTableau.Calcul c => CalculsTableau.Calcul(c.Operateur, Evaluer(c.Gauche, l, v, g, i, f), Evaluer(c.Droite, l, v, g, i, f), Ligne),
        ExpressionTableau.Fonction fn => CalculsTableau.Fonction(fn.Nom, fn.Arguments.Select(a => Evaluer(a, l, v, g, i, f)).ToList(), fn.Chiffres, Ligne),
        ExpressionTableau.Test t => EvaluerTest(t.Condition, l, v, g, i, f),
        ExpressionTableau.Decalage d => CalculsTableau.Decaler(Evaluer(d.Date, l, v, g, i, f), Evaluer(d.Nombre, l, v, g, i, f), d.Unite, d.Signe),
        ExpressionTableau.Agregat a => a.Lignes ? (double)g.Count : CalculsTableau.Agreger(a.Operation, g.Select(x => Evaluer(a.Valeur!, x, v, new(), 0, null)).ToList(), a.Decimal),
        ExpressionTableau.Fenetre w => f?[w.Rang][i],
        _ => null,
    };

    private bool EvaluerTest(TestTableau t, Dictionary<string, object?> l, List<object?> v, List<Dictionary<string, object?>> g, int i, List<List<object?>>? f) => t switch
    {
        TestTableau.Et et => EvaluerTest(et.Gauche, l, v, g, i, f) && EvaluerTest(et.Droite, l, v, g, i, f),
        TestTableau.Ou ou => EvaluerTest(ou.Gauche, l, v, g, i, f) || EvaluerTest(ou.Droite, l, v, g, i, f),
        TestTableau.Comparaison c => CalculsTableau.Compare(c.Operateur, Evaluer(c.Gauche, l, v, g, i, f), c.Droite is null ? null : Evaluer(c.Droite, l, v, g, i, f)) != c.Negation,
        _ => false,
    };

    /// <summary>Une fenêtre : sa valeur pour chaque ligne, dans l'ordre du tableau, groupe par groupe.</summary>
    private List<object?> Fenetre(FenetreTableau w, List<Dictionary<string, object?>> lignes, List<object?> v)
    {
        var sortie = Enumerable.Repeat<object?>(null, lignes.Count).ToList();
        var ordre = new List<string>();
        var groupes = new Dictionary<string, List<int>>();
        for (var i = 0; i < lignes.Count; i++)
        {
            var cle = string.Join("\u001F", w.Partition.Select(p => CalculsTableau.CleDeValeur(Evaluer(p, lignes[i], v, new(), 0, null))));
            if (!groupes.TryGetValue(cle, out var liste)) { groupes[cle] = liste = new(); ordre.Add(cle); }
            liste.Add(i);
        }
        foreach (var cle in ordre)
        {
            var indices = groupes[cle];
            var valeurs = indices.Select(k => Evaluer(w.Valeur, lignes[k], v, new(), 0, null)).ToList();
            var n = valeurs.Count;
            switch (w.Operation)
            {
                case "cumul":
                {
                    object? somme = w.Type == "decimal" ? 0m : 0.0;
                    var vu = false;
                    for (var k = 0; k < n; k++)
                    {
                        if (valeurs[k] is not null) { somme = CalculsTableau.Calcul("+", somme, valeurs[k], Ligne); vu = true; }
                        sortie[indices[k]] = vu ? somme : null;
                    }
                    break;
                }
                case "precedent": for (var k = 0; k < n; k++) sortie[indices[k]] = k > 0 ? valeurs[k - 1] : null; break;
                case "suivant": for (var k = 0; k < n; k++) sortie[indices[k]] = k < n - 1 ? valeurs[k + 1] : null; break;
                case "moyenneGlissante":
                    for (var k = 0; k < n; k++)
                    {
                        var debut = Math.Max(0, k - w.Lignes + 1);
                        sortie[indices[k]] = CalculsTableau.Agreger("moyenne", valeurs.GetRange(debut, k - debut + 1), w.Type == "decimal");
                    }
                    break;
                case "rang":
                {
                    // Le rang de compétition (1, 1, 3…) : les égaux ont le même, les manques viennent à la fin.
                    var ordreRang = Enumerable.Range(0, n).ToList();
                    ordreRang.Sort((a, b) =>
                    {
                        var c = CalculsTableau.Comparer(valeurs[a], valeurs[b], w.Type);
                        if (w.Decroissant && valeurs[a] is not null && valeurs[b] is not null) c = -c;
                        return c != 0 ? c : a.CompareTo(b);
                    });
                    var rang = 0;
                    for (var position = 0; position < n; position++)
                    {
                        var k = ordreRang[position];
                        if (position == 0 || CalculsTableau.Comparer(valeurs[ordreRang[position - 1]], valeurs[k], w.Type) != 0) rang = position + 1;
                        sortie[indices[k]] = (double)rang;
                    }
                    break;
                }
            }
        }
        return sortie;
    }

    // ─── Afficher et écrire ──────────────────────────────────────────────

    /// <summary>« afficher t » : les 20 premières lignes en colonnes, et le nombre de lignes (comme le programme Node).</summary>
    public string EnTexte()
    {
        var toutes = Lignes();
        var cols = ColonnesFinales();
        var lignes = toutes.Take(20).ToList();
        var noms = cols.Select(c => c.Nom).ToList();
        static string Ecrire(object? x) => x switch
        {
            null => "",
            bool b => b ? "vrai" : "faux",
            double d => CalculsTableau.TexteNombreJs(d),
            decimal m => V.FormaterDecimal(m),
            _ => x.ToString() ?? "",
        };
        static int Points(string s) => s.EnumerateRunes().Count();
        var cases = new List<List<string>> { noms }.Concat(lignes.Select(l => noms.Select(n => Ecrire(l.GetValueOrDefault(n))).ToList())).ToList();
        var largeurs = noms.Select((_, i) => cases.Max(r => Points(r[i]))).ToList();
        var nombres = cols.Select(c => c.Type is "nombre" or "entier" or "decimal").ToList();
        string Rangee(List<string> r) => string.Join("  ", r.Select((x, i) => nombres[i] ? new string(' ', largeurs[i] - Points(x)) + x : x + new string(' ', largeurs[i] - Points(x)))).TrimEnd(' ');
        var sortie = new List<string> { Rangee(cases[0]), string.Join("  ", largeurs.Select(l => string.Concat(Enumerable.Repeat("─", l)))) };
        sortie.AddRange(cases.Skip(1).Select(Rangee));
        var total = toutes.Count;
        sortie.Add(total > lignes.Count ? $"… {total} lignes en tout" : $"{total}" + (total > 1 ? " lignes" : " ligne"));
        return string.Join("\n", sortie);
    }

    /// <summary>« ecrire t dans le fichier "x.csv" » : CSV (« ; » et virgule décimale), JSON (une ligne par objet), JSON par lignes.</summary>
    public void Ecrire(string chemin)
    {
        var cible = FichiersTableau.VerifierCheminRelatif(chemin);
        var bas = cible.ToLowerInvariant();
        var format = bas.EndsWith(".parquet") ? "parquet" : bas.EndsWith(".jsonl") || bas.EndsWith(".ndjson") ? "jsonl" : bas.EndsWith(".json") ? "json"
            : bas.EndsWith(".csv") || bas.EndsWith(".txt") ? "csv" : throw Erreur($"« ecrire … dans le fichier » : un tableau s’écrit dans un fichier .csv, .json, .jsonl ou .parquet (« {chemin} »).");
        if (format == "parquet") throw Erreur("« ecrire … dans le fichier » : écrire un fichier Parquet demande DuckDB.");
        var toutes = Lignes();
        var noms = ColonnesFinales().Select(c => c.Nom).ToList();
        var texte = new StringBuilder();
        if (format == "csv")
        {
            texte.Append(string.Join(";", noms.Select(n => FichiersTableau.CaseCsv(n)))).Append('\n');
            foreach (var l in toutes) texte.Append(string.Join(";", noms.Select(n => FichiersTableau.CaseCsv(l.GetValueOrDefault(n))))).Append('\n');
        }
        else
        {
            for (var i = 0; i < toutes.Count; i++)
            {
                var objet = "{" + string.Join(",", noms.Select(n => FichiersTableau.JsonTexte(n) + ":" + FichiersTableau.JsonValeur(toutes[i].GetValueOrDefault(n)))) + "}";
                if (format == "jsonl") texte.Append(objet).Append('\n');
                else texte.Append(i == 0 ? "[\n " : ",\n ").Append(objet);
            }
            if (format == "json") texte.Append(toutes.Count == 0 ? "[]\n" : "\n]\n");
        }
        try { File.WriteAllText(cible, texte.ToString(), new UTF8Encoding(false)); }
        catch (Exception) { throw Erreur($"« ecrire … dans le fichier » : impossible d'écrire « {chemin} »."); }
    }
}

// ─── Les calculs sur une ligne (les mêmes règles que le programme Node) ──

public static class ValeursTableau
{
    /// <summary>Une valeur du programme dans un tableau : un nombre devient un double (les entiers aussi), comme en JavaScript.</summary>
    public static object? Normaliser(object? v) => v switch
    {
        null => null,
        decimal d => d,
        int n => (double)n,
        long n => (double)n,
        float n => (double)n,
        Liste l => new Liste(l.Select(Normaliser)),
        IDictionary<string, object?> f => new Fiche(f.ToDictionary(p => p.Key, p => Normaliser(p.Value))),
        _ => v,
    };
}

public static class CalculsTableau
{
    private static readonly string[] Jours = { "dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi" };
    private static readonly CultureInfo Francais = CultureInfo.GetCultureInfo("fr-FR");

    private static DateOnly Date(string d)
    {
        var p = d.Split('-').Select(x => int.TryParse(x, out var n) ? n : 0).ToList();
        return new DateOnly(p.Count > 0 ? p[0] : 1, p.Count > 1 ? p[1] : 1, p.Count > 2 ? p[2] : 1);
    }

    private static string Iso(DateOnly d) => d.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);

    /// <summary>Un nombre d'une valeur : un double, un décimal par son texte.</summary>
    public static double Nombre(object? x) => x switch
    {
        decimal d => double.Parse(Canonique(d), CultureInfo.InvariantCulture),
        double d => d,
        int n => n,
        long n => n,
        bool b => b ? 1 : 0,
        string s => double.TryParse(s, NumberStyles.Float, CultureInfo.InvariantCulture, out var n) ? n : double.NaN,
        _ => 0,
    };

    /// <summary>Le texte canonique d'un décimal (« 12.5 », celui du JSON).</summary>
    public static string Canonique(decimal d)
    {
        var t = d.ToString("0.############################", CultureInfo.InvariantCulture);
        return t == "-0" ? "0" : t;
    }

    /// <summary>Un demi s'éloigne de zéro, comme Math.round de JavaScript sur une valeur positive.</summary>
    private static double ArrondiPositif(double y)
    {
        var bas = Math.Floor(y);
        return y - bas >= 0.5 ? bas + 1 : bas;
    }

    /// <summary>L'arrondi d'un nombre en entier, un demi loin de zéro.</summary>
    public static double EntierLoinDeZero(double x) => Math.Sign(x) * ArrondiPositif(Math.Abs(x));

    public static object? Calcul(string operateur, object? a, object? b, int ligne)
    {
        if (a is null || b is null) return null;
        if (a is decimal || b is decimal)
        {
            var x = V.EnDecimal(a);
            var y = V.EnDecimal(b);
            switch (operateur)
            {
                case "+": return V.AdditionDecimale(x, y);
                case "-": return V.SoustractionDecimale(x, y);
                case "*": return V.ProduitDecimal(x, y);
                default:
                    if (y == 0m) throw new ErreurHumalis($"division par zéro (ligne {ligne}).");
                    return V.DivisionDecimale(x, y);
            }
        }
        var p = Nombre(a);
        var q = Nombre(b);
        switch (operateur)
        {
            case "+": return p + q;
            case "-": return p - q;
            case "*": return p * q;
            default:
                if (q == 0) throw new ErreurHumalis($"division par zéro (ligne {ligne}).");
                return p / q;
        }
    }

    public static object? Fonction(string nom, List<object?> a, int chiffres, int ligne)
    {
        if (a.Any(x => x is null)) return null;
        var x = a[0];
        var texte = x as string ?? TexteJs(x);
        switch (nom)
        {
            case "annee": return double.Parse(texte[..4], CultureInfo.InvariantCulture);
            case "mois": return double.Parse(texte.Substring(5, 2), CultureInfo.InvariantCulture);
            case "jourDuMois": return double.Parse(texte.Substring(8, 2), CultureInfo.InvariantCulture);
            case "jourDeLaSemaine": return Jours[(int)Date(texte).DayOfWeek];
            case "debutSemaine": { var d = Date(texte); return Iso(d.AddDays(-(((int)d.DayOfWeek + 6) % 7))); }
            case "debutMois": return texte[..8] + "01";
            case "debutAnnee": return texte[..5] + "01-01";
            case "arrondi": return V.Arrondi(Nombre(x), chiffres);
            case "majuscules": return texte.ToUpper(Francais);
            case "minuscules": return texte.ToLower(Francais);
            case "longueur": return (double)texte.EnumerateRunes().Count();
            case "valeurAbsolue": return Math.Abs(Nombre(x));
            case "arrondiInferieur": return Math.Floor(Nombre(x));
            case "arrondiSuperieur": return Math.Ceiling(Nombre(x));
            case "puissance": return MathsExactes.Puissance(Nombre(x), Nombre(a[1]));
            case "racine":
                if (Nombre(x) < 0) throw new ErreurHumalis($"la racine d'un nombre négatif n'existe pas (ligne {ligne}).");
                return Math.Sqrt(Nombre(x));
            case "reste":
                if (Nombre(a[1]) == 0) throw new ErreurHumalis($"division par zéro (ligne {ligne}).");
                return Nombre(x) % Nombre(a[1]);
            case "quotient":
                if (Nombre(a[1]) == 0) throw new ErreurHumalis($"division par zéro (ligne {ligne}).");
                return Math.Truncate(Nombre(x) / Nombre(a[1]));
            case "enDecimal": return V.EnDecimal(x);
            case "enNombre": return x is decimal m ? Nombre(m) : x;
            default: throw new ErreurHumalis($"fonction de ligne inconnue : {nom}");
        }
    }

    public static object? Decaler(object? d, object? n, string unite, int signe)
    {
        if (d is not string texte || n is null) return null;
        var pas = (int)EntierLoinDeZero(Nombre(n)) * signe;
        var date = Date(texte);
        // Le jour reste le même, ramené au dernier jour du mois s'il n'existe pas (31 janvier + 1 mois → 28 février).
        return Iso(unite == "mois" ? date.AddMonths(pas) : date.AddDays(pas * (unite == "semaines" ? 7 : 1)));
    }

    /// <summary>Deux valeurs égales au sens d'une ligne : la valeur exacte pour deux décimaux.</summary>
    public static bool Egales(object? a, object? b) => a is decimal x && b is decimal y ? x == y : Equals(a, b);

    /// <summary>« est » et « est different de » comparent aussi les manques ; une autre comparaison avec un manque est fausse.</summary>
    public static bool Compare(string operateur, object? a, object? b)
    {
        switch (operateur)
        {
            case "egal": return Egales(a, b);
            case "different": return !Egales(a, b);
            case "rien": return a is null;
            case "vide": return a is "";
            case "vrai": return a is true;
            case "faux": return a is false;
        }
        if (a is null || b is null) return false;
        if (operateur is "contient" or "commencePar" or "finitPar")
        {
            var x = TexteJs(a);
            var y = TexteJs(b);
            return operateur == "contient" ? x.Contains(y, StringComparison.Ordinal) : operateur == "commencePar" ? x.StartsWith(y, StringComparison.Ordinal) : x.EndsWith(y, StringComparison.Ordinal);
        }
        var c = Comparer(a, b, "");
        return operateur switch
        {
            "inferieur" => c < 0,
            "superieur" => c > 0,
            "inferieurOuEgal" => c <= 0,
            "superieurOuEgal" => c >= 0,
            _ => false,
        };
    }

    /// <summary>
    /// Un calcul sur un groupe : les manques sont ignorés ; une somme sans valeur vaut 0, les autres calculs rien.
    /// « dec » : des décimaux, calculés exactement (la somme d'abord, puis la règle de Humalis).
    /// </summary>
    public static object? Agreger(string operation, List<object?> valeurs, bool dec)
    {
        var presentes = valeurs.Where(x => x is not null).ToList();
        if (operation == "nombre") return (double)presentes.Count;
        if (dec)
        {
            var d = new Liste(presentes.Select(x => (object?)V.EnDecimal(x)));
            if (operation == "somme") return V.AgregatDecimal(d, "somme");
            return d.Count == 0 ? null : V.AgregatDecimal(d, operation);
        }
        if (operation == "somme")
        {
            var s = 0.0;
            foreach (var x in presentes) s += Nombre(x);
            return s;
        }
        if (presentes.Count == 0) return null;
        switch (operation)
        {
            case "moyenne":
            {
                var s = 0.0;
                foreach (var x in presentes) s += Nombre(x);
                return s / presentes.Count;
            }
            case "minimum": case "maximum":
            {
                var extreme = presentes[0];
                foreach (var x in presentes.Skip(1))
                {
                    var c = Comparer(x, extreme, "");
                    if (operation == "minimum" ? c < 0 : c > 0) extreme = x;
                }
                return extreme;
            }
            case "mediane": return Quantile(presentes.Select(Nombre).ToList(), 0.5);
            case "ecartType":
            {
                // L'algorithme de Welford, comme stddev_pop de DuckDB et le programme Node.
                double n = 0, moyenne = 0, m2 = 0;
                foreach (var x in presentes.Select(Nombre))
                {
                    n += 1;
                    var ecart = x - moyenne;
                    moyenne += ecart / n;
                    m2 += ecart * (x - moyenne);
                }
                return Math.Sqrt(m2 / n);
            }
            default: throw new ErreurHumalis($"calcul inconnu : {operation}");
        }
    }

    /// <summary>Le quantile continu (interpolation linéaire), lo × (1 - d) + hi × d, comme quantile_cont et le programme Node.</summary>
    public static double Quantile(List<double> valeurs, double q)
    {
        var tries = valeurs.OrderBy(x => x).ToList();
        var position = (tries.Count - 1) * q;
        var bas = (int)Math.Floor(position);
        var haut = (int)Math.Ceiling(position);
        var d = position - bas;
        return bas == haut ? tries[bas] : tries[bas] * (1 - d) + tries[haut] * d;
    }

    /// <summary>Un texte comme JavaScript l'écrit (String(x)) : un nombre par ses chiffres, un décimal comme il s'affiche.</summary>
    public static string TexteJs(object? x) => x switch
    {
        null => "",
        double d => TexteNombreJs(d),
        decimal m => V.FormaterDecimal(m),
        bool b => b ? "true" : "false",
        _ => x.ToString() ?? "",
    };

    /// <summary>
    /// L'ordre d'un tri : les textes d'une colonne de textes dans l'ordre français ; les autres textes (des dates) dans
    /// l'ordre de leurs unités UTF-16, comme « &lt; » en JavaScript ; les manques à la fin dans les deux sens.
    /// </summary>
    public static int Comparer(object? a, object? b, string type)
    {
        if (a is null || b is null) return a is null && b is null ? 0 : a is null ? 1 : -1;
        if (a is string x && b is string y) return Math.Sign(type == "texte" ? Francais.CompareInfo.Compare(x, y, CompareOptions.None) : string.CompareOrdinal(x, y));
        if (a is decimal m && b is decimal n) return m.CompareTo(n);
        if (a is bool p && b is bool q) return p.CompareTo(q);
        var u = Nombre(a);
        var w = Nombre(b);
        return u < w ? -1 : u > w ? 1 : 0;
    }

    /// <summary>La clé d'une valeur dans un groupe ou une jointure : un décimal par sa valeur (0,10 = 0,1).</summary>
    public static string CleDeValeur(object? x) => x switch
    {
        null => "r",
        bool b => b ? "v" : "f",
        double d => "n" + TexteNombreJs(d),
        decimal m => "d" + Canonique(m),
        string s => "t" + s,
        _ => "x" + x,
    };

    /// <summary>Le nom d'une colonne d'un tableau croisé, tiré d'une valeur.</summary>
    public static string NomDEnTete(object? x) => x is bool b ? (b ? "vrai" : "faux") : TexteJs(x);

    /// <summary>Un nombre écrit comme JavaScript l'écrit (délégué à V.TexteNombreJs).</summary>
    public static string TexteNombreJs(double x) => V.TexteNombreJs(x);
}

// ─── Les fichiers : noms, séparateur, cases, écriture ────────────────────

public static class FichiersTableau
{
    public const long TailleMaxFichier = 256L * 1024 * 1024;

    private static bool EstNomPeripheriqueWindows(string segment)
    {
        var sansEspace = segment.TrimEnd(' ', '.');
        var point = sansEspace.IndexOf('.');
        var baseNom = (point >= 0 ? sansEspace[..point] : sansEspace).ToUpperInvariant();
        return baseNom is "CON" or "PRN" or "AUX" or "NUL" or "CLOCK$"
            || (baseNom.Length == 4 && (baseNom.StartsWith("COM", StringComparison.Ordinal) || baseNom.StartsWith("LPT", StringComparison.Ordinal)) && char.IsAsciiDigit(baseNom[3]) && baseNom[3] != '0');
    }

    private static void VerifierSegments(string chemin, bool relatifStrict)
    {
        if (string.IsNullOrEmpty(chemin)) throw new InvalidOperationException("chemin de fichier vide interdit.");
        if (chemin.Contains('\0')) throw new InvalidOperationException("caractère nul interdit dans le chemin.");
        if (chemin.StartsWith("\\\\", StringComparison.Ordinal) || chemin.StartsWith("//", StringComparison.Ordinal))
            throw new InvalidOperationException("chemin UNC ou réseau interdit.");
        if (chemin.Contains("://", StringComparison.Ordinal))
            throw new InvalidOperationException("adresse URL interdite pour un fichier.");

        bool estAbsoluUnix = chemin[0] == '/';
        bool estAbsoluWindows = chemin.Length >= 3 && char.IsAsciiLetter(chemin[0]) && chemin[1] == ':' && chemin[2] is '\\' or '/';
        if (relatifStrict && (estAbsoluUnix || estAbsoluWindows || Path.IsPathRooted(chemin) || chemin[0] is '/' or '\\'))
            throw new InvalidOperationException("chemin absolu interdit : indiquez un chemin relatif dans le projet.");

        var segs = chemin.Split(new[] { '/', '\\' });
        for (int i = 0; i < segs.Length; i++)
        {
            var seg = segs[i];
            if (i == 0 && ((estAbsoluUnix && seg.Length == 0) || (estAbsoluWindows && seg.Length == 2 && seg[1] == ':'))) continue;
            if (seg.Contains(':'))
                throw new InvalidOperationException("flux NTFS ou deux-points interdit dans le chemin.");
            if (seg == "..")
                throw new InvalidOperationException("le chemin ne peut pas sortir du projet avec « .. ».");
            if (seg.Length > 0 && seg != "." && (seg[^1] == ' ' || seg[^1] == '.'))
                throw new InvalidOperationException("segment de chemin terminé par un espace ou un point interdit.");
            if (EstNomPeripheriqueWindows(seg))
                throw new InvalidOperationException($"nom de périphérique Windows « {seg} » interdit.");
        }
    }

    private static void VerifierSansLienRelatif(string cheminRelatif)
    {
        var racine = Path.GetFullPath(Directory.GetCurrentDirectory());
        var cible = Path.GetFullPath(Path.Combine(racine, cheminRelatif));
        var prefixe = racine.EndsWith(Path.DirectorySeparatorChar) ? racine : racine + Path.DirectorySeparatorChar;
        if (!string.Equals(cible, racine, StringComparison.OrdinalIgnoreCase) && !cible.StartsWith(prefixe, StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("le chemin ne peut pas sortir du projet.");
        var courant = racine;
        foreach (var seg in cheminRelatif.Split(new[] { '/', '\\' }))
        {
            if (string.IsNullOrEmpty(seg) || seg == ".") continue;
            courant = Path.Combine(courant, seg);
            if ((File.Exists(courant) || Directory.Exists(courant)) && (File.GetAttributes(courant) & FileAttributes.ReparsePoint) != 0)
                throw new InvalidOperationException("le chemin traverse un lien symbolique ou une jonction interdite.");
        }
    }

    public static string VerifierCheminRelatif(string chemin)
    {
        VerifierSegments(chemin, relatifStrict: true);
        VerifierSansLienRelatif(chemin);
        return chemin;
    }

    public static string VerifierCheminLecture(string chemin)
    {
        VerifierSegments(chemin, relatifStrict: false);
        bool relatif = !chemin.StartsWith('/') && !(chemin.Length >= 3 && char.IsAsciiLetter(chemin[0]) && chemin[1] == ':');
        if (relatif) VerifierSansLienRelatif(chemin);
        else if (File.Exists(chemin) && (File.GetAttributes(chemin) & FileAttributes.ReparsePoint) != 0)
            throw new InvalidOperationException("le chemin pointe sur un lien symbolique interdit.");
        return chemin;
    }

    public static void VerifierTailleFichier(string chemin)
    {
        var info = new FileInfo(chemin);
        if (info.Length > TailleMaxFichier)
            throw new InvalidOperationException($"le fichier est trop volumineux ({info.Length / (1024 * 1024)} Mo > {TailleMaxFichier / (1024 * 1024)} Mo).");
    }

    public static string FormatDuChemin(string chemin)
    {
        var bas = chemin.ToLowerInvariant();
        if (bas.EndsWith(".csv") || bas.EndsWith(".tsv") || bas.EndsWith(".txt")) return "csv";
        if (bas.EndsWith(".parquet")) return "parquet";
        if (bas.EndsWith(".json") || bas.EndsWith(".jsonl") || bas.EndsWith(".ndjson")) return "json";
        return "";
    }

    /// <summary>Un nom de colonne en nom Humalis, comme le compilateur (« Prix TTC (€) » → prix_ttc).</summary>
    public static string NomDeColonne(string brut, int rang, HashSet<string> pris)
    {
        var sansAccent = new string(brut.Normalize(NormalizationForm.FormD).Where(c => c < '̀' || c > 'ͯ').ToArray());
        var nom = Regex.Replace(Regex.Replace(sansAccent.ToLowerInvariant().Replace("œ", "oe").Replace("æ", "ae"), "[^a-z0-9_]+", "_"), "_+", "_").Trim('_');
        if (nom.Length == 0) nom = $"colonne_{rang}";
        if (char.IsAsciiDigit(nom[0])) nom = "c_" + nom;
        var unique = nom;
        for (var n = 2; pris.Contains(unique); n++) unique = $"{nom}_{n}";
        pris.Add(unique);
        return unique;
    }

    /// <summary>Le séparateur d'un CSV : le plus fréquent de la première ligne, hors guillemets (« ; » d'abord à égalité).</summary>
    public static char DevinerSeparateur(string premiere)
    {
        var candidats = new[] { ';', ',', '\t', '|' };
        var comptes = candidats.ToDictionary(c => c, _ => 0);
        var dansGuillemets = false;
        foreach (var c in premiere)
        {
            if (c == '"') dansGuillemets = !dansGuillemets;
            else if (!dansGuillemets && comptes.ContainsKey(c)) comptes[c]++;
        }
        var meilleur = ';';
        foreach (var c in candidats) if (comptes[c] > comptes[meilleur]) meilleur = c;
        return comptes[meilleur] > 0 ? meilleur : ',';
    }

    /// <summary>Les cases d'un CSV, ligne par ligne (guillemets doublés, retours à la ligne dans les guillemets).</summary>
    public static List<List<string>> DecouperCsv(string texte, char separateur, int maximum)
    {
        var lignes = new List<List<string>>();
        var ligne = new List<string>();
        var caseLue = new StringBuilder();
        var dansGuillemets = false;
        var i = texte.Length > 0 && texte[0] == '﻿' ? 1 : 0;
        for (; i < texte.Length && lignes.Count < maximum; i++)
        {
            var c = texte[i];
            if (dansGuillemets)
            {
                if (c == '"' && i + 1 < texte.Length && texte[i + 1] == '"') { caseLue.Append('"'); i++; }
                else if (c == '"') dansGuillemets = false;
                else caseLue.Append(c);
            }
            else if (c == '"' && caseLue.Length == 0) dansGuillemets = true;
            else if (c == separateur) { ligne.Add(caseLue.ToString()); caseLue.Clear(); }
            else if (c == '\n' || c == '\r')
            {
                if (c == '\r' && i + 1 < texte.Length && texte[i + 1] == '\n') i++;
                ligne.Add(caseLue.ToString());
                caseLue.Clear();
                if (!(ligne.Count == 1 && ligne[0].Length == 0)) lignes.Add(ligne);
                ligne = new List<string>();
            }
            else caseLue.Append(c);
        }
        if (lignes.Count < maximum && (caseLue.Length > 0 || ligne.Count > 0))
        {
            ligne.Add(caseLue.ToString());
            lignes.Add(ligne);
        }
        return lignes;
    }

    /// <summary>Une case lue dans un fichier, dans le type de sa colonne ; une case vide est un manque (un texte vide pour un texte).</summary>
    public static object? ValeurDeCase(string brute, string type, bool virgule, string ou, int ligne)
    {
        if (type == "texte") return brute;
        var c = brute.Trim();
        if (c.Length == 0) return null;
        ErreurHumalis Refus(string quoi) => new($"{ou} : « {brute} » n’est pas {quoi} (ligne {ligne}).");
        switch (type)
        {
            case "entier":
                if (!Regex.IsMatch(c, @"\A[+-]?[0-9]+\z") || !double.TryParse(c, NumberStyles.Float, CultureInfo.InvariantCulture, out var e) || Math.Abs(e) > 9007199254740991) throw Refus("un nombre entier");
                return e;
            case "nombre":
            {
                var texte = virgule ? c.Replace(',', '.') : c;
                if (!Regex.IsMatch(texte, @"\A[+-]?([0-9]+(\.[0-9]*)?|\.[0-9]+)([eE][+-]?[0-9]+)?\z") || (virgule && c.Contains('.'))) throw Refus("un nombre");
                return double.Parse(texte, NumberStyles.Float, CultureInfo.InvariantCulture);
            }
            case "decimal":
            {
                if (!Regex.IsMatch(c, virgule ? @"\A[+-]?([0-9]+(,[0-9]*)?|,[0-9]+)\z" : @"\A[+-]?([0-9]+(\.[0-9]*)?|\.[0-9]+)\z")) throw Refus("un nombre décimal");
                var texte = c.Replace(',', '.');
                if (texte.EndsWith('.')) texte = texte[..^1];
                if (texte.StartsWith('.') || texte.StartsWith("-.") || texte.StartsWith("+.")) { var p = texte.IndexOf('.'); texte = texte[..p] + "0" + texte[p..]; }
                return V.EnDecimal(texte);
            }
            case "date":
                if (!Regex.IsMatch(c, @"\A[0-9]{4}-[0-9]{2}-[0-9]{2}\z") || !DateOnly.TryParseExact(c, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out _)) throw Refus("une date (AAAA-MM-JJ)");
                return c;
            case "booleen":
                return c.ToLowerInvariant() switch { "true" => true, "false" => false, _ => throw Refus("un booléen (true ou false)") };
            default: return brute;
        }
    }

    /// <summary>Un texte en JSON, échappé comme JSON.stringify.</summary>
    public static string JsonTexte(string t)
    {
        var sortie = new StringBuilder("\"");
        foreach (var c in t)
        {
            switch (c)
            {
                case '"': sortie.Append("\\\""); break;
                case '\\': sortie.Append("\\\\"); break;
                case '\n': sortie.Append("\\n"); break;
                case '\r': sortie.Append("\\r"); break;
                case '\t': sortie.Append("\\t"); break;
                case '\b': sortie.Append("\\b"); break;
                case '\f': sortie.Append("\\f"); break;
                default:
                    if (c < 0x20) sortie.Append("\\u").Append(((int)c).ToString("x4", CultureInfo.InvariantCulture)); else sortie.Append(c);
                    break;
            }
        }
        return sortie.Append('"').ToString();
    }

    /// <summary>Une case d'un JSON écrit : un décimal en texte canonique (« "12.5" »), comme partout dans Humalis.</summary>
    public static string JsonValeur(object? x) => x switch
    {
        null => "null",
        bool b => b ? "true" : "false",
        double d => double.IsFinite(d) ? CalculsTableau.TexteNombreJs(d) : "null",
        decimal m => JsonTexte(CalculsTableau.Canonique(m)),
        string s => JsonTexte(s),
        _ => JsonTexte(x.ToString() ?? ""),
    };

    /// <summary>Une valeur JSON lue (un message d'erreur la montre telle quelle).</summary>
    public static string JsonDe(JsonElement x) => x.ValueKind switch
    {
        JsonValueKind.String => JsonTexte(x.GetString()!),
        JsonValueKind.Number => CalculsTableau.TexteNombreJs(x.GetDouble()),
        _ => x.GetRawText(),
    };

    /// <summary>Une case d'un CSV écrit : « ; » entre les cases, virgule décimale, guillemets si besoin.</summary>
    public static string CaseCsv(object? x)
    {
        static string PremierPoint(string t) { var p = t.IndexOf('.'); return p < 0 ? t : t[..p] + "," + t[(p + 1)..]; }
        switch (x)
        {
            case null: return "";
            case double d: return PremierPoint(CalculsTableau.TexteNombreJs(d));
            case decimal m: return PremierPoint(CalculsTableau.Canonique(m));
            case bool b: return b ? "true" : "false";
            default:
                var texte = x.ToString() ?? "";
                // Un texte lu par un tableur comme une formule reçoit une apostrophe ; un nombre ou un téléphone reste tel quel.
                if (texte.Length > 0 && "=+-@\t\r".Contains(texte[0]) && !System.Text.RegularExpressions.Regex.IsMatch(texte, @"^[+-]?[0-9 \t\n\r   ().,-]+$")) texte = "'" + texte;
                return texte.IndexOfAny(new[] { ';', '"', '\r', '\n' }) >= 0 ? "\"" + texte.Replace("\"", "\"\"") + "\"" : texte;
        }
    }
}
`;

/**
 * Les tableaux de données dans une page Windows (D9) : le calcul hors du fil de l'écran, les fichiers lus (copiés à
 * côté de l'application, dans Donnees\, ou le fichier choisi), les lectures sûres de la page, et l'élément « tableau t
 * par 50 ». L'état d'un calcul est l'EtatRequete de la page (« bilan est en chargement », « erreur de bilan »).
 */
export const TABLEAUX_PAGE_CS = String.raw`// Produit par Humalis : les tableaux de données dans les pages.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Runtime.CompilerServices;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;

namespace Humalis;

/// <summary>Rien à montrer encore : un tableau d'entrée pas encore calculé, ou « lire tableau choisi » sans fichier.</summary>
public sealed class RienAMontrerHumalis : Exception
{
    public RienAMontrerHumalis() : base("Rien à montrer.") { }
}

public static class TableauxPage
{
    /// <summary>Le tableau d'un calcul de la page, s'il est calculé.</summary>
    public static TableauHumalis Present(object? t) => t as TableauHumalis ?? throw new RienAMontrerHumalis();

    /// <summary>
    /// Le fichier que lit « lire tableau » dans une page : un fichier copié à côté de l'application (Donnees\, sous le
    /// même nom, les caractères autres que lettres, chiffres, « . », « _ » et « - » remplacés par « _ »), ou le fichier
    /// choisi.
    /// </summary>
    public static object? Chemin(object? v)
    {
        switch (v)
        {
            case null:
                throw new RienAMontrerHumalis();
            case string chemin:
                FichiersTableau.VerifierCheminRelatif(chemin);
                var nom = new string((chemin.StartsWith("./") ? chemin[2..] : chemin).Select(c => char.IsAsciiLetterOrDigit(c) || c is '.' or '_' or '-' ? c : '_').ToArray());
                var copie = Path.Combine(AppContext.BaseDirectory, "Donnees", nom);
                return File.Exists(copie) ? copie : chemin;
            default:
                var ficheChemin = V.Champ(v, "chemin") as string ?? throw new RienAMontrerHumalis();
                return FichiersTableau.VerifierCheminLecture(ficheChemin);
        }
    }

    /// <summary>Une lecture : « nombre de t », « t.prix », « somme de t.prix », les manquants, la fiche, la liste.</summary>
    public static object? Lu(this TableauHumalis t, string genre, string colonne = "", string operation = "") => genre switch
    {
        "nombre" => (double)t.Nombre(),
        "colonne" => t.Colonne(colonne),
        "agregat" => t.Agregat(operation, colonne),
        "manquants" => (double)t.Manquants(colonne),
        "fiche" => t.PremiereFiche(),
        _ => t.EnListe(),
    };

    /// <summary>Une lecture dans la page : rien tant que le tableau se calcule (son erreur se lit par « erreur de »).</summary>
    public static object? Lecture(Func<object?> lire)
    {
        try { return lire(); } catch (Exception) { return null; }
    }

    /// <summary>Un tableau écrit dans la page (« tableau trier t par prix par 50 ») : null tant qu'il n'est pas prêt.</summary>
    public static TableauHumalis? Sur(Func<TableauHumalis> construire)
    {
        try { return construire(); } catch (Exception) { return null; }
    }

    /// <summary>L'état de ce qui dépend de plusieurs calculs : une erreur d'abord, puis un chargement.</summary>
    private static (string statut, string message) Reunir(EtatRequete[] etats)
    {
        var erreur = etats.FirstOrDefault(e => e.Est("erreur"));
        if (erreur is not null) return ("erreur", V.T(erreur.Message.Lire()));
        return etats.Any(e => e.Est("chargement")) ? ("chargement", "") : ("repos", "");
    }

    private static readonly ConditionalWeakTable<Signal, StrongBox<int>> versions = new();

    /// <summary>
    /// Un calcul de la page qui rend un tableau, dans un effet : construit ici (ce qu'il lit est suivi), calculé hors du
    /// fil de l'écran, posé dans son signal ; une réponse dépassée par une plus récente ne remplace rien.
    /// </summary>
    public static void Calculer(Func<TableauHumalis> construire, Signal cible, EtatRequete etat, Func<EtatRequete[]> attente)
    {
        var version = versions.GetOrCreateValue(cible);
        var moi = ++version.Value;
        TableauHumalis construit;
        try
        {
            construit = construire();
        }
        catch (RienAMontrerHumalis)
        {
            var (statut, message) = Reunir(attente());
            Effet.SansSuivre(() => { cible.Ecrire(null); etat.Changer(statut, message); return 0; });
            return;
        }
        catch (Exception e)
        {
            Effet.SansSuivre(() => { cible.Ecrire(null); etat.Changer("erreur", e.Message); return 0; });
            return;
        }
        Effet.SansSuivre(() => { etat.Changer("chargement"); return 0; });
        _ = CalculerAPart(construit, cible, etat, version, moi);
    }

    private static async Task CalculerAPart(TableauHumalis construit, Signal cible, EtatRequete etat, StrongBox<int> version, int moi)
    {
        try
        {
            await Task.Run(() => construit.Lignes());
            if (version.Value != moi) return;
            Effet.Lot(() => { cible.Ecrire(construit); etat.Changer("repos"); });
        }
        catch (Exception e)
        {
            if (version.Value != moi) return;
            Effet.Lot(() => { cible.Ecrire(null); etat.Changer("erreur", e.Message); });
        }
    }

    private static bool EstNombre(ColonneTableau c) => c.Type is "nombre" or "entier" or "decimal";

    /// <summary>
    /// « tableau t par 50 » : une grille, une ligne d'en-têtes nommés par les colonnes, les nombres à droite, parPage
    /// lignes puis « Voir plus » ; « Chargement… » le temps du calcul, et son erreur s'il en a une.
    /// </summary>
    public static FrameworkElement Element(Func<TableauHumalis?> tableau, EtatRequete? etat, int parPage)
    {
        var pile = new StackPanel { Margin = new Thickness(0, 4, 0, 4) };
        var pages = new Signal(1.0);
        TableauHumalis? precedent = null;
        new Effet(() =>
        {
            var t = tableau();
            if (!ReferenceEquals(t, precedent))
            {
                precedent = t;
                Effet.SansSuivre(() => { pages.Ecrire(1.0); return 0; });
            }
            var montrer = Math.Max(1, (int)V.N(pages.Lire())) * parPage;
            pile.Children.Clear();
            if (etat is not null && etat.Est("erreur"))
            {
                pile.Children.Add(new TextBlock { Text = V.T(etat.Message.Lire()), Foreground = Couleurs.Rouge, TextWrapping = TextWrapping.Wrap });
                return;
            }
            List<Dictionary<string, object?>>? lignes = null;
            try { lignes = t?.Lignes(); } catch (Exception) { }
            if (t is null || lignes is null)
            {
                if (etat is not null && etat.Est("chargement")) pile.Children.Add(new TextBlock { Text = "Chargement…", Opacity = 0.75 });
                return;
            }
            var montrees = lignes.Take(montrer).ToList();
            var grille = new Grid();
            foreach (var _ in t.Colonnes) grille.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });
            for (var r = 0; r <= montrees.Count; r++) grille.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
            for (var c = 0; c < t.Colonnes.Count; c++)
            {
                var colonne = t.Colonnes[c];
                var tete = new TextBlock { Text = colonne.Nom, FontWeight = FontWeights.SemiBold, Margin = new Thickness(0, 0, 16, 6), TextAlignment = EstNombre(colonne) ? TextAlignment.Right : TextAlignment.Left };
                Grid.SetColumn(tete, c);
                grille.Children.Add(tete);
                for (var r = 0; r < montrees.Count; r++)
                {
                    var cellule = new TextBlock { Text = V.T(montrees[r].GetValueOrDefault(colonne.Nom)), Margin = new Thickness(0, 2, 16, 2), TextAlignment = EstNombre(colonne) ? TextAlignment.Right : TextAlignment.Left };
                    Grid.SetColumn(cellule, c);
                    Grid.SetRow(cellule, r + 1);
                    grille.Children.Add(cellule);
                }
            }
            AutomationProperties.SetName(grille, string.Join(", ", t.Colonnes.Select(c => c.Nom)));
            pile.Children.Add(new ScrollViewer { HorizontalScrollBarVisibility = ScrollBarVisibility.Auto, VerticalScrollBarVisibility = ScrollBarVisibility.Disabled, Content = grille, Opacity = etat is not null && etat.Est("chargement") ? 0.5 : 1 });
            if (lignes.Count > montrees.Count)
            {
                pile.Children.Add(new TextBlock { Text = V.T((double)montrees.Count) + " lignes sur " + V.T((double)lignes.Count), Opacity = 0.75, Margin = new Thickness(0, 6, 0, 0) });
                var plus = new Button { Content = "Voir plus", HorizontalAlignment = HorizontalAlignment.Left, Margin = new Thickness(0, 6, 0, 0) };
                plus.Click += (_, _) => pages.Ecrire(V.N(pages.Lire()) + 1);
                pile.Children.Add(plus);
            }
        });
        return pile;
    }
}
`;
