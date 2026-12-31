/**
 * Un graphique dans une page « dessinee pour » sur Windows : la géométrie du site (commun/graphique/moteur.ts, calculerGraphique)
 * en C#, comparée au site par un essai, puis chaque forme peinte avec le style que le CSS donne à sa partie
 * (« .courbe .humalis-graphique-courbe { stroke: … } »). Une page ordinaire garde le graphique de graphique.ts.
 */
export const GEOMETRIE_GRAPHIQUE_CS = String.raw`// Produit par Humalis : la géométrie des graphiques, la même que sur le site.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;

namespace Humalis;

/// <summary>Une forme : une ligne (X, Y, X2, Y2), un texte, un rect (X, Y, largeur, hauteur), un cercle (X, Y, rayon) ou un chemin (ses ordres et leurs nombres).</summary>
public sealed record FormeGraphe(string Type, string Role, string Couleur = "", double X = 0, double Y = 0, double X2 = 0, double Y2 = 0, string Texte = "", string Ancre = "start")
{
    public IReadOnlyList<object> D { get; init; } = Array.Empty<object>();
}
public sealed record RepereGraphe(string Nom, string Couleur, string Repere);
public sealed record SerieGraphe(string Nom, double?[] Valeurs, string Couleur = "");
public sealed class Graphe(double largeur, double hauteur)
{
    public double Largeur => largeur;
    public double Hauteur => hauteur;
    public bool Vide;
    public readonly List<FormeGraphe> Formes = new();
    public readonly List<RepereGraphe> Legende = new();
    public string[] Entetes = Array.Empty<string>();
    public string[][] Lignes = Array.Empty<string[]>();
}

public static class GeometrieGraphique
{
    private static readonly string[] palette = { "bleu", "orange", "vert", "violet", "rose", "gris" };
    private static readonly string[] reperes = { "rond", "carre", "triangle", "losange" };
    /// <summary>La taille du texte, et la largeur moyenne d'un signe, en unités du dessin.</summary>
    private const double Taille = 14, Caractere = Taille * 0.62;

    private static double Arrondir(double n) => Math.Floor(n * 100 + 0.5) / 100;
    private static double[] Graduations(double mini, double maxi, bool entiers)
    {
        if (maxi == mini) maxi = mini + 1;
        var brut = (maxi - mini) / 5;
        var puissance = Math.Pow(10, Math.Floor(Math.Log10(brut)));
        var rapport = brut / puissance;
        var pas = (rapport <= 1 ? 1 : rapport <= 2 ? 2 : rapport <= 5 ? 5 : 10) * puissance;
        if (entiers) pas = Math.Max(1, pas);
        var valeurs = new List<double>();
        for (var i = Math.Floor(mini / pas + 1e-9); i <= Math.Ceiling(maxi / pas - 1e-9); i++)
            valeurs.Add(double.Parse((i * pas).ToString("G12", CultureInfo.InvariantCulture), CultureInfo.InvariantCulture));
        return valeurs.ToArray();
    }
    private static string Raccourcir(string t, int maximum) => t.Length > maximum ? t[..(maximum - 1)] + "…" : t;
    private static string Pourcentage(double part) => Math.Floor(part * 100 + 0.5).ToString("0", CultureInfo.InvariantCulture) + "\u00a0%";

    /// <summary>Le repère d'une série, centré en (x, y) : la couleur n'est jamais seule à distinguer les séries.</summary>
    public static FormeGraphe Repere(string forme, double x, double y, string couleur)
    {
        if (forme == "rond") return new("cercle", "repere", couleur, Arrondir(x), Arrondir(y), 4.5);
        if (forme == "carre") return new("rect", "repere", couleur, Arrondir(x - 4), Arrondir(y - 4), 8, 8);
        (double, double)[] coins = forme == "triangle" ? new[] { (0d, -5.5), (5.5, 4.5), (-5.5, 4.5) } : new[] { (0d, -5.5), (5.5, 0d), (0d, 5.5), (-5.5, 0d) };
        var d = new List<object>();
        foreach (var (dx, dy) in coins) d.AddRange(new object[] { d.Count == 0 ? "M" : "L", Arrondir(x + dx), Arrondir(y + dy) });
        d.Add("Z");
        return new("chemin", "repere", couleur) { D = d };
    }

    /// <summary>Les suites de valeurs présentes : une valeur qui manque coupe la courbe.</summary>
    private static List<List<(double X, double Y)>> Suites(double?[] valeurs, Func<int, double> x, Func<double, double> y)
    {
        var lues = new List<List<(double X, double Y)>> { new() };
        for (var i = 0; i < valeurs.Length; i++)
            if (valeurs[i] is { } v) lues[^1].Add((Arrondir(x(i)), Arrondir(y(v)))); else lues.Add(new());
        return lues.Where(l => l.Count > 1).ToList();
    }

    /// <summary>Une courbe arrondie qui passe par chaque point et ne dépasse jamais ses voisins.</summary>
    private static List<object> CourbeDouce(List<(double X, double Y)> p)
    {
        var n = p.Count;
        var pentes = Enumerable.Range(0, n - 1).Select(i => (p[i + 1].Y - p[i].Y) / (p[i + 1].X - p[i].X)).ToArray();
        static double Signe(double v) => v < 0 ? -1 : 1;
        var t = new double[n];
        for (var i = 1; i < n - 1; i++) t[i] = (Signe(pentes[i - 1]) + Signe(pentes[i])) * Math.Min(Math.Min(Math.Abs(pentes[i - 1]), Math.Abs(pentes[i])), Math.Abs(pentes[i - 1] + pentes[i]) / 4);
        if (n == 2) t[0] = t[1] = pentes[0];
        else (t[0], t[n - 1]) = ((3 * pentes[0] - t[1]) / 2, (3 * pentes[n - 2] - t[n - 2]) / 2);
        var d = new List<object> { "M", p[0].X, p[0].Y };
        for (var i = 0; i < n - 1; i++)
        {
            var ((x0, y0), (x1, y1)) = (p[i], p[i + 1]);
            var tiers = (x1 - x0) / 3;
            d.AddRange(new object[] { "C", Arrondir(x0 + tiers), Arrondir(y0 + tiers * t[i]), Arrondir(x1 - tiers), Arrondir(y1 - tiers * t[i + 1]), x1, y1 });
        }
        return d;
    }

    public static Graphe Calculer(string genre, string[] etiquettes, SerieGraphe[] series, (double L, double H)? proportions, bool douce, Func<double, string> formater, double largeur, string nomEtiquettes, string nomPart)
    {
        var (pl, ph) = proportions ?? (largeur >= 640 ? (16d, 9d) : (4d, 3d));
        var g = new Graphe(largeur, Math.Floor(largeur * ph / pl + 0.5));
        var couleurs = series.Select((s, i) => s.Couleur.Length > 0 ? s.Couleur : palette[i % palette.Length]).ToArray();
        var formes = series.Select((_, i) => reperes[i % reperes.Length]).ToArray();
        var valeurs = series.Select(s => etiquettes.Select((_, i) => i < s.Valeurs.Length && s.Valeurs[i] is { } v && double.IsFinite(v) ? v : (double?)null).ToArray()).ToArray();
        var libelles = etiquettes.Select((e, i) => e.Length > 0 ? e : (i + 1).ToString(CultureInfo.InvariantCulture)).ToArray();
        if (genre == "camembert") return Camembert(g, series.FirstOrDefault()?.Nom ?? "", libelles, valeurs.FirstOrDefault() ?? new double?[libelles.Length], formater, nomEtiquettes, nomPart);
        g.Entetes = series.Select(s => s.Nom).Prepend(nomEtiquettes).ToArray();
        g.Lignes = libelles.Select((l, i) => valeurs.Select(v => v[i] is { } lue ? formater(lue) : "—").Prepend(l).ToArray()).ToArray();
        var presentes = valeurs.SelectMany(v => v).OfType<double>().ToArray();
        if (presentes.All(v => v == 0)) { g.Vide = true; return g; }
        if (series.Length > 1) for (var i = 0; i < series.Length; i++) g.Legende.Add(new(series[i].Nom, couleurs[i], formes[i]));
        // L'axe des valeurs commence à zéro, jamais tronqué.
        var echelle = Graduations(Math.Min(0, presentes.Min()), Math.Max(0, presentes.Max()), presentes.All(double.IsInteger));
        var textes = echelle.Select(formater).ToArray();
        double gauche = textes.Max(t => t.Length) * Caractere + 14, droite = largeur - 12, bas = g.Hauteur - Taille - 16;
        double Y(double v) => bas - (v - echelle[0]) / (echelle[^1] - echelle[0]) * (bas - 12);
        for (var i = 0; i < echelle.Length; i++)
        {
            var y = Y(echelle[i]);
            g.Formes.Add(new("ligne", "grille", "", Arrondir(gauche), Arrondir(y), Arrondir(droite), Arrondir(y)));
            g.Formes.Add(new("texte", "graduation", "", Arrondir(gauche - 8), Arrondir(y + Taille * 0.35), Texte: textes[i], Ancre: "end"));
        }
        g.Formes.Add(new("ligne", "axe", "", Arrondir(gauche), Arrondir(Y(0)), Arrondir(droite), Arrondir(Y(0))));
        // Les libellés : on en saute selon la place estimée.
        var bande = (droite - gauche) / etiquettes.Length;
        double X(int i) => gauche + (i + 0.5) * bande;
        var saut = Math.Max(1, (int)Math.Ceiling((Math.Min(14, libelles.Max(l => l.Length)) * Caractere + 10) / bande));
        for (var i = 0; i < libelles.Length; i += saut) g.Formes.Add(new("texte", "etiquette", "", Arrondir(X(i)), g.Hauteur - 8, Texte: Raccourcir(libelles[i], 14), Ancre: "middle"));
        if (genre == "barres")
        {
            var groupe = bande * 0.7;
            var barre = groupe / series.Length;
            var ecart = series.Length > 1 ? Math.Min(2, barre * 0.1) : 0;
            for (var k = 0; k < valeurs.Length; k++)
                for (var i = 0; i < valeurs[k].Length; i++)
                {
                    if (valeurs[k][i] is not { } v) continue;
                    var debut = gauche + i * bande + (bande - groupe) / 2 + k * barre;
                    var dessus = Math.Min(Y(v), Y(0));
                    g.Formes.Add(new("rect", "barre", couleurs[k], Arrondir(debut + ecart / 2), Arrondir(dessus), Arrondir(barre - ecart), Arrondir(Math.Abs(Y(v) - Y(0)))));
                    if (series.Length > 1) g.Formes.Add(Repere(formes[k], debut + barre / 2, dessus - 9, couleurs[k]));
                }
            return g;
        }
        var traces = valeurs.Select(v => Suites(v, X, Y)).ToArray();
        // « courbe douce et remplie » : les fonds d'abord, sous tous les traits, jusqu'à la ligne de zéro.
        if (douce)
            for (var k = 0; k < traces.Length; k++)
                foreach (var p in traces[k])
                {
                    var d = CourbeDouce(p);
                    d.AddRange(new object[] { "L", p[^1].X, Arrondir(Y(0)), "L", p[0].X, Arrondir(Y(0)), "Z" });
                    g.Formes.Add(new("chemin", "aire", couleurs[k]) { D = d });
                }
        for (var k = 0; k < traces.Length; k++)
        {
            foreach (var p in traces[k]) g.Formes.Add(new("chemin", "courbe", couleurs[k]) { D = douce ? CourbeDouce(p) : p.SelectMany((q, i) => new object[] { i == 0 ? "M" : "L", q.X, q.Y }).ToList() });
            for (var i = 0; i < valeurs[k].Length; i++) if (valeurs[k][i] is { } v) g.Formes.Add(Repere(formes[k], X(i), Y(v), couleurs[k]));
        }
        return g;
    }

    /// <summary>Le camembert : une part par valeur positive, depuis le haut, dans le sens des aiguilles d'une montre.</summary>
    private static Graphe Camembert(Graphe g, string nom, string[] libelles, double?[] valeurs, Func<double, string> formater, string nomEtiquettes, string nomPart)
    {
        var total = valeurs.Sum(v => Math.Max(0, v ?? 0));
        string? Part(double? v) => v is > 0 ? Pourcentage(v.Value / total) : null;
        g.Entetes = new[] { nomEtiquettes, nom, nomPart };
        g.Lignes = libelles.Select((l, i) => new[] { l, valeurs[i] is { } v ? formater(v) : "—", Part(valeurs[i]) ?? "—" }).ToArray();
        if (total <= 0) { g.Vide = true; return g; }
        double cx = g.Largeur / 2, cy = g.Hauteur / 2;
        var place = libelles.Select((l, i) => (Raccourcir(l, 12) + " " + Part(valeurs[i])).Length).Max() * Taille * 0.5 + 14;
        var r = Arrondir(Math.Max(30, Math.Min(cy - Taille - 6, cx - place)));
        object[] Point(double a) => new object[] { Arrondir(cx + r * Math.Cos(a)), Arrondir(cy + r * Math.Sin(a)) };
        object[] Arc(double grand, double a) => new object[] { "A", r, r, 0d, grand, 1d }.Concat(Point(a)).ToArray();
        var angle = -Math.PI / 2;
        var rang = 0;
        for (var i = 0; i < valeurs.Length; i++)
        {
            if (valeurs[i] is not > 0) continue;
            var v = valeurs[i]!.Value;
            var couleur = palette[rang++ % palette.Length];
            var fin = angle + v / total * 2 * Math.PI;
            var d = new List<object> { "M" };
            if (v == total) { d.AddRange(Point(-Math.PI / 2)); d.AddRange(Arc(1, Math.PI / 2)); d.AddRange(Arc(1, -Math.PI / 2)); }
            else { d.AddRange(new object[] { Arrondir(cx), Arrondir(cy), "L" }); d.AddRange(Point(angle)); d.AddRange(Arc(fin - angle > Math.PI ? 1 : 0, fin)); }
            d.Add("Z");
            g.Formes.Add(new("chemin", "part", couleur) { D = d });
            var milieu = (angle + fin) / 2;
            g.Formes.Add(new("texte", "part", "", Arrondir(cx + (r + 10) * Math.Cos(milieu)), Arrondir(cy + (r + 10) * Math.Sin(milieu) + Taille * 0.35), Texte: Raccourcir(libelles[i], 12) + " " + Part(v), Ancre: Math.Cos(milieu) >= -1e-9 ? "start" : "end"));
            g.Legende.Add(new(libelles[i], couleur, "carre"));
            angle = fin;
        }
        return g;
    }
}
`;

export const GRAPHIQUE_DESSINE_CS = String.raw`// Produit par Humalis : les graphiques des pages dessinées, avec la géométrie du site et le style de chaque partie.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Automation.Peers;
using System.Windows.Input;
using System.Windows.Media;

namespace Humalis;

/// <summary>Une série : son nom, le champ lu sur chaque ligne (null : la ligne est le nombre), et le nom de sa couleur.</summary>
public sealed record SerieLue(string Nom, string? Champ, string Couleur = "");
/// <summary>Les mots de Humalis autour d'un graphique, dans la langue choisie.</summary>
public sealed record MotsDuGraphique(string Etiquettes, string Part, string Voir, string Aucune);

/// <summary>Un point qu'on lit : sa ligne, sa place dans le dessin, son étiquette et ses valeurs déjà écrites, comme dans la bulle du site.</summary>
public sealed record PointLu(int Index, double X, double Y, string Libelle, string[] Lignes)
{
    /// <summary>Ce que dit un point, à voix haute : « 12 oct., Commandes : 4 », comme sur le site.</summary>
    public string Phrase => string.Join(", ", Lignes.Prepend(Libelle));
}

/// <summary>
/// Le graphique prêt à lire, comme lireGraphique sur le site : les points qu'on peut toucher, survoler ou parcourir au clavier (l'étiquette
/// et les valeurs de la table de données), la ligne de chaque forme, et s'il défile.
/// </summary>
public sealed class LectureGraphe(Graphe graphe, bool defilant)
{
    public Graphe Graphe => graphe;
    public bool Defilant => defilant;
    public readonly List<PointLu> Points = new();
    public int[] LignesDesFormes = Array.Empty<int>();
    public double Gauche, Haut, Bas;
    /// <summary>La taille du texte du dessin, en unités : celle de la géométrie.</summary>
    private const double Taille = 14;

    private static FormeGraphe? Axe(Graphe g) => g.Formes.FirstOrDefault(f => f.Type == "ligne" && f.Role == "axe");
    /// <summary>Le sommet d'une forme qui montre une valeur (barre ou repère) : son milieu horizontal et son haut.</summary>
    private static (double X, double Y) Sommet(FormeGraphe f) => f.Type switch
    {
        "rect" => (f.X + f.X2 / 2, f.Y),
        "cercle" => (f.X, f.Y - f.X2),
        // « M x y L … » : le premier point d'un triangle ou d'un losange est son sommet.
        _ => ((double)f.D[1], (double)f.D[2]),
    };

    /// <summary>
    /// Le graphique d'un dessin de « largeur » unités (640, ou 400 pour les écrans étroits). Trop de valeurs pour la largeur : le dessin est
    /// recalculé plus long, à la même hauteur, et défile. « proportions » : celles du dessin demandé, sinon celles du graphique.
    /// </summary>
    public static LectureGraphe Lire(string genre, double largeur, (double, double)? proportions, (double, double)? duGraphique, Func<double, (double, double)?, Graphe> calculer)
    {
        var etroit = largeur < 640;
        var g = calculer(largeur, proportions);
        var n = g.Lignes.Length;
        var axe = Axe(g);
        var defilant = false;
        if (!g.Vide && genre != "camembert" && axe is not null && n > 0)
        {
            // La largeur minimale d'une valeur, en unités : en dessous, le dessin s'allonge au lieu de serrer ses barres et ses étiquettes.
            var minimum = genre == "barres" ? (etroit ? 26 : 16) : (etroit ? 20 : 12);
            if ((axe.X2 - axe.X) / n < minimum)
            {
                var (pl, ph) = proportions ?? duGraphique ?? (etroit ? (4d, 3d) : (16d, 9d));
                var hauteur = Math.Floor(largeur * ph / pl + 0.5);
                var total = Math.Ceiling(axe.X + n * minimum + 12);
                var allonge = calculer(total, (total, hauteur));
                axe = Axe(allonge);
                // Une copie : le dessin gardé ne change pas quand ses étiquettes se déplacent.
                g = new Graphe(allonge.Largeur, allonge.Hauteur) { Vide = allonge.Vide, Entetes = allonge.Entetes, Lignes = allonge.Lignes };
                g.Formes.AddRange(allonge.Formes);
                g.Legende.AddRange(allonge.Legende);
                defilant = true;
            }
        }
        var l = new LectureGraphe(g, defilant) { LignesDesFormes = Enumerable.Repeat(-1, g.Formes.Count).ToArray(), Bas = g.Hauteur };
        if (g.Vide) return l;
        var (table, entetes) = (g.Lignes, g.Entetes);
        if (genre == "camembert")
        {
            // Une part par valeur positive, dans l'ordre : la k-ième part est la k-ième ligne qui a une part.
            var avecPart = Enumerable.Range(0, table.Length).Where(i => table[i][2] != "—").ToList();
            double cx = g.Largeur / 2, cy = g.Hauteur / 2;
            var rang = 0;
            for (var j = 0; j < g.Formes.Count; j++)
            {
                if (g.Formes[j] is not { Type: "chemin", Role: "part" }) continue;
                if (rang >= avecPart.Count) break;
                var index = avecPart[rang++];
                l.LignesDesFormes[j] = index;
                // Le libellé de la part suit la part : la bulle se pose entre le centre et lui.
                var (lx, ly) = j + 1 < g.Formes.Count && g.Formes[j + 1].Type == "texte" ? (g.Formes[j + 1].X, g.Formes[j + 1].Y - Taille * 0.35) : (cx, cy);
                l.Points.Add(new(index, cx + (lx - cx) * 0.6, cy + (ly - cy) * 0.6, table[index][0], new[] { entetes[1] + " : " + table[index][1] + " (" + table[index][2] + ")" }));
            }
            return l;
        }
        if (axe is null) return l;
        l.Gauche = axe.X;
        var bande = (axe.X2 - axe.X) / n;
        var grilles = g.Formes.Where(f => f.Type == "ligne" && f.Role == "grille").Select(f => f.Y).ToList();
        (l.Haut, l.Bas) = grilles.Count > 0 ? (grilles.Min(), grilles.Max()) : (0, g.Hauteur);
        // Chaque barre ou repère appartient à la bande où tombe son milieu.
        var sommets = Enumerable.Repeat(double.PositiveInfinity, n).ToArray();
        for (var j = 0; j < g.Formes.Count; j++)
        {
            if (g.Formes[j].Role is not ("barre" or "repere")) continue;
            var (sx, sy) = Sommet(g.Formes[j]);
            var index = Math.Min(n - 1, Math.Max(0, (int)Math.Floor((sx - axe.X) / bande)));
            l.LignesDesFormes[j] = index;
            sommets[index] = Math.Min(sommets[index], sy);
        }
        for (var i = 0; i < n; i++)
            if (!double.IsPositiveInfinity(sommets[i])) l.Points.Add(new(i, axe.X + (i + 0.5) * bande, sommets[i], table[i][0], entetes.Skip(1).Select((e, k) => e + " : " + table[i][k + 1]).ToArray()));
        if (defilant)
            // Un dessin qui défile coupe ce qui dépasse : la première et la dernière étiquette restent dedans.
            for (var j = 0; j < g.Formes.Count; j++)
            {
                var f = g.Formes[j];
                if (f.Type != "texte" || f.Role != "etiquette") continue;
                var demi = f.Texte.Length * Taille * 0.62 / 2;
                if (f.X - demi < axe.X) g.Formes[j] = f with { X = axe.X + 2, Ancre = "start" };
                else if (f.X + demi > g.Largeur - 2) g.Formes[j] = f with { X = g.Largeur - 2, Ancre = "end" };
            }
        return l;
    }
}

public static class GraphiquesDessines
{
    public static BoiteDessinee Creer(Func<StyleDessine> boite, string genre, Func<object?> liste, string? etiquette, Func<object?>? etiquettes, Func<SerieLue[]> series, Func<Dictionary<string, StyleDessine>> parties,
        string? devise, Func<string> titre, Func<string> description, Func<MotsDuGraphique> mots, (double, double)? proportions = null, bool adoucie = false)
    {
        var lues = new Calcul(() => parties());
        StyleDessine S(string cle) => ((Dictionary<string, StyleDessine>)lues.Lire()!).GetValueOrDefault(cle) ?? StyleDessine.Racine;
        // Le dessin d'une largeur, gardé tant que les données ne changent pas.
        var donnees = new Calcul(() =>
        {
            var lignes = V.L(liste());
            var noms = etiquettes is null ? null : V.L(etiquettes());
            var libelles = lignes.Select((ligne, i) => V.T(noms is not null ? (i < noms.Count ? noms[i] : null) : etiquette is not null ? V.Champ(ligne, etiquette) : null)).ToArray();
            var lus = series().Select(s => new SerieGraphe(s.Nom, lignes.Select(l => { var v = s.Champ is null ? l : V.Champ(l, s.Champ); return V.EstNombre(v) ? (double?)V.N(v) : null; }).ToArray(), s.Couleur)).ToArray();
            var m = mots();
            return new DessinsGardes((unites, p) => GeometrieGraphique.Calculer(genre, libelles, lus, p ?? proportions, adoucie, v => devise is null ? V.Nombre(v) : V.Argent(v, devise), unites, m.Etiquettes, m.Part), genre, proportions);
        });
        DessinsGardes Gardes() => (DessinsGardes)donnees.Lire()!;
        // Il se lit au pointeur, au doigt et au clavier : il prend le focus.
        var dessin = Dessin.Poser(new DessinDuGraphique { Genre = genre, Focusable = true }, () => StyleDessine.Ligne);
        new Effet(() => dessin.Regler(Gardes(), (Dictionary<string, StyleDessine>)lues.Lire()!));
        new Effet(() => { var d = description(); dessin.Nom = d.Length > 0 ? titre() + ". " + d : titre(); });
        var ouvert = new Signal(false);
        return Dessin.Boite(boite, Dessin.Zone(() =>
        {
            var g = Gardes().Pour(640, null);
            // Le message a son propre cadre, comme sur le site (« .humalis-graphique-vide »).
            if (g.Vide) return new object?[] { Dessin.Boite(() => S("vide"), Dessin.Texte(() => S("vide"), () => mots().Aucune)) };
            var elements = new List<object?> { dessin };
            // Un dessin qui défile, à sa largeur : ses boutons Début et Fin, dessous.
            // « .humalis-graphique-navigation { display: none } » : ni boutons, ni place.
            if (V.B(dessin.Defilant.Lire()) && S("navigation").D != "none") elements.Add(Dessin.Ordinaire(() => StyleDessine.Ligne, dessin.Navigation()));
            if (g.Legende.Count > 1 && ((Dictionary<string, StyleDessine>)lues.Lire()!).ContainsKey("legende"))
                elements.Add(Dessin.Boite(() => S("legende-boite"), Dessin.Boite(() => S("legende-liste"), g.Legende.Select(object? (l) => Dessin.Boite(() => S("legende"), Dessin.Boite(() => pastille, Reperer(l, S)), Dessin.Texte(() => S("legende"), () => l.Nom))).ToArray())));
            if (S("donnees").D != "none")
                elements.Add(Dessin.Boite(() => S("donnees"),
                    Dessin.Bouton(() => S("resume"), () => mots().Voir, () => { ouvert.Ecrire(!V.B(ouvert.Valeur)); return Task.CompletedTask; }, null, new object?[] { Dessin.Texte(() => S("resume"), () => mots().Voir) }, enfonce: () => V.B(ouvert.Lire())),
                    Dessin.Si(() => V.B(ouvert.Lire()), () => new object?[] { Dessin.Ordinaire(() => S("table"), UI.Tableau(g.Entetes.Select(Mot).ToArray(), g.Lignes.Select(l => l.Select(Mot).ToArray()).ToArray())) })));
            return elements.ToArray();
        }));
    }
    private static Func<string> Mot(string t) => () => t;
    private static readonly StyleDessine pastille = StyleDessine.Lire("{\"d\":\"block\",\"ix\":true,\"la\":{\"p\":13.6},\"ha\":{\"p\":13.6},\"fs\":0}");
    /// <summary>Le repère d'une série dans la légende : sa forme et sa couleur, comme sur la courbe.</summary>
    private static DessinDuGraphique Reperer(RepereGraphe l, Func<string, StyleDessine> style)
    {
        var g = new Graphe(12, 12);
        g.Formes.Add(GeometrieGraphique.Repere(l.Repere, 6, 6, l.Couleur));
        var d = new DessinDuGraphique { IsHitTestVisible = false };
        // Dans la légende, le repère se voit même quand le CSS le cache sur la courbe.
        new Effet(() => { var s = style("l:repere:" + l.Couleur).Copie(); (s.D, s.Opacite, s.Cache) = ("block", null, false); d.Regler(new DessinsGardes((_, _) => g), new() { ["l:repere:" + l.Couleur] = s }); });
        return Dessin.Poser(d, () => StyleDessine.Plein);
    }
}

/// <summary>Les dessins déjà calculés pour ces données, par largeur et par proportions, et leurs lectures.</summary>
public sealed class DessinsGardes(Func<double, (double, double)?, Graphe> calculer, string genre = "", (double, double)? proportions = null)
{
    private readonly Dictionary<(double, (double, double)?), Graphe> gardes = new();
    private readonly Dictionary<(double, (double, double)?), LectureGraphe> lues = new();
    public Graphe Pour(double unites, (double, double)? p) => gardes.TryGetValue((unites, p), out var lu) ? lu : gardes[(unites, p)] = calculer(unites, p);
    /// <summary>Le dessin prêt à lire ; trop de valeurs pour sa largeur, il s'allonge et défile.</summary>
    public LectureGraphe Lire(double unites, (double, double)? p) => lues.TryGetValue((unites, p), out var lue) ? lue : lues[(unites, p)] = LectureGraphe.Lire(genre, unites, p, proportions, Pour);
}

/// <summary>
/// Le dessin lui-même : à la largeur de sa place, sa hauteur suit ses proportions. Il se lit comme sur le site : survoler, cliquer ou
/// toucher un point, une barre ou une part ouvre une bulle avec son étiquette et sa valeur ; les flèches passent d'une valeur à l'autre,
/// Début et Fin vont à la première et à la dernière, Échap ferme la bulle. Trop de valeurs pour sa largeur, il défile (graduations fixes
/// à gauche) et s'ouvre sur les dernières.
/// </summary>
public sealed class DessinDuGraphique : FrameworkElement, IDessinEtirable
{
    private DessinsGardes? gardes;
    private Dictionary<string, StyleDessine> styles = new();
    /// <summary>Le genre du graphique : un camembert se lit part par part.</summary>
    public string Genre { get; init; } = "";
    /// <summary>La ligne lue : sa bulle est ouverte.</summary>
    private int? lu;
    /// <summary>Un dessin qui défile : de combien de pixels ; au départ, jusqu'au bout, pour montrer d'abord les dernières valeurs.</summary>
    private double defile = double.PositiveInfinity;
    /// <summary>Vrai quand le dessin, à sa largeur, défile : la page montre alors ses boutons Début et Fin.</summary>
    public readonly Signal Defilant = new(false);
    private string nom = "";
    private System.Windows.Controls.Button? debut, fin;
    /// <summary>Un doigt posé sur un dessin qui défile : où et quand il s'est posé, où il est, et s'il fait défiler ou suivre la bulle.</summary>
    private readonly record struct Appui(Point Depart, Point Dernier, int Temps, bool Decide, bool Suit);
    private Appui? appui;

    public DessinDuGraphique()
    {
        SnapsToDevicePixels = false;
        // Comme la région « aria-live » du site : le Narrateur dit la valeur lue.
        AutomationProperties.SetLiveSetting(this, AutomationLiveSetting.Polite);
    }

    /// <summary>Le nom du graphique pour le Narrateur (son titre et sa description), quand aucune valeur n'est lue.</summary>
    public string Nom { get => nom; set { nom = value; Dire(); } }

    internal void Regler(DessinsGardes d, Dictionary<string, StyleDessine> s)
    {
        (gardes, styles) = (d, s);
        InvalidateMeasure();
        InvalidateVisual();
        BoiteDessinee.Changer(this);
        Suivre();
    }

    private static double Z => Dessin.Contexte.Z;
    /// <summary>Sous 34rem, le site prend le dessin étroit, si le CSS le laisse voir.</summary>
    private bool Etroit(double large)
    {
        var petit = large / Z <= 544;
        bool Montre(string cle) => styles.GetValueOrDefault(petit ? cle + "@etroit" : cle)?.D != "none";
        return !Montre("large") && Montre("etroit");
    }
    private LectureGraphe? Lu(double large)
    {
        if (gardes is null) return null;
        if (!Etroit(large)) return gardes.Lire(640, null);
        var lue = gardes.Lire(400, null);
        var place = Math.Floor(large / Z);
        // Plus de place élargit le dessin étroit : son texte et sa hauteur ne changent pas. Un dessin qui défile garde sa longueur.
        return place > 400 && !lue.Defilant ? gardes.Lire(place, (place, lue.Graphe.Hauteur)) : lue;
    }

    protected override Size MeasureOverride(Size dispo)
    {
        // Sans largeur donnée, comme un <svg> du navigateur : 300 pixels. Un dessin qui défile a la hauteur de ses unités.
        var large = double.IsInfinity(dispo.Width) ? 300 * Z : dispo.Width;
        return new Size(large, Lu(large) is { } l ? (l.Defilant ? l.Graphe.Hauteur * Z : large * l.Graphe.Hauteur / l.Graphe.Largeur) : 0);
    }

    /// <summary>Le dessin à sa largeur : son échelle, la place de ses graduations fixes, la largeur de ce qui défile et jusqu'où il défile.</summary>
    private readonly record struct Vue(LectureGraphe L, string Cle, double K, double Decalage, double Visible, double Max);
    private Vue? Mesure()
    {
        if (ActualWidth <= 0 || Lu(ActualWidth) is not { Graphe.Vide: false } l) return null;
        var cle = Etroit(ActualWidth) ? "e" : "l";
        if (!l.Defilant) return new Vue(l, cle, ActualWidth / l.Graphe.Largeur, 0, ActualWidth, 0);
        var decalage = l.Gauche * Z;
        var visible = Math.Max(1, ActualWidth - decalage);
        return new Vue(l, cle, Z, decalage, visible, Math.Max(0, l.Graphe.Largeur * Z - decalage - visible));
    }
    private double Defile(Vue v) => Math.Clamp(defile, 0, v.Max);

    /// <summary>L'encre du graphique (celle de ses textes, « currentColor » sur le site), et la couleur qui se lit dessus, pour la bulle.</summary>
    private (Color Encre, Color Dessus) Encres(string cle)
    {
        var s = styles.GetValueOrDefault(cle + ":etiquette") ?? styles.GetValueOrDefault(cle + ":graduation");
        var c = s?.Remplissage ?? s?.Encre ?? Colors.Black;
        return (c, (0.2126 * c.R + 0.7152 * c.G + 0.0722 * c.B) / 255 > 0.5 ? Colors.Black : Colors.White);
    }

    /// <summary>Le fond et le texte de la bulle : ceux de « .humalis-graphique-bulle », l'encre et le fond de la page sans autre règle.</summary>
    private (Color Fond, Color Texte) CouleursDeLaBulle(string cle)
    {
        var b = styles.GetValueOrDefault("bulle");
        return b?.Fonds.FirstOrDefault(f => f.C is not null)?.C is { } fond ? (fond, b.Encre) : Encres(cle);
    }

    protected override void OnRender(DrawingContext dc)
    {
        if (Mesure() is not { } v) return;
        var (l, k, d) = (v.L, v.K, Defile(v));
        // Toute sa place répond à la souris et au Narrateur.
        dc.DrawRectangle(Brushes.Transparent, null, new Rect(RenderSize));
        var (encre, dessus) = Encres(v.Cle);
        var point = l.Points.FirstOrDefault(p => p.Index == lu);
        if (l.Defilant)
        {
            // Les graduations restent à gauche ; le reste défile à côté, coupé à sa place.
            foreach (var f in l.Graphe.Formes.Where(f => f.Role == "graduation")) Forme(dc, f, v.Cle, k, null, dessus);
            dc.PushClip(new RectangleGeometry(new Rect(v.Decalage, 0, v.Visible, RenderSize.Height)));
        }
        dc.PushTransform(new TranslateTransform(-d, 0));
        // Le trait vertical sous la valeur lue, derrière les formes.
        if (point is not null && Genre != "camembert")
            dc.DrawLine(new Pen(Pinceau(Color.FromArgb((byte)(encre.A * 0.4), encre.R, encre.G, encre.B)), k) { DashStyle = new DashStyle(new[] { 3d, 3d }, 0) }, new Point(point.X * k, l.Haut * k), new Point(point.X * k, l.Bas * k));
        for (var j = 0; j < l.Graphe.Formes.Count; j++)
        {
            var f = l.Graphe.Formes[j];
            if (l.Defilant && f.Role == "graduation") continue;
            var rang = j < l.LignesDesFormes.Length ? l.LignesDesFormes[j] : -1;
            Forme(dc, f, v.Cle, k, lu is null || rang < 0 ? null : rang == lu, dessus);
        }
        dc.Pop();
        if (point is not null) { var (fond, texte) = CouleursDeLaBulle(v.Cle); Bulle(dc, point, v, d, fond, texte); }
        if (l.Defilant)
        {
            // Une fine barre dit ce qui se voit du dessin, comme celle d'une zone qui défile.
            var total = v.Visible + v.Max;
            dc.DrawRectangle(Pinceau(Color.FromArgb(77, encre.R, encre.G, encre.B)), null, new Rect(v.Decalage + d / total * v.Visible, RenderSize.Height - 3 * Z, v.Visible * v.Visible / total, 3 * Z));
            dc.Pop();
        }
    }

    /// <summary>
    /// La place de la bulle : à côté du point lu, du côté où il reste de la place dans ce qui se voit (de « debut » à « fin »), jamais dehors.
    /// En haut pour une courbe ou des barres ; à la hauteur de la part pour un camembert. Comme le site.
    /// </summary>
    public static Point PlaceDeLaBulle(double x, double y, Size bulle, double hauteur, double debut, double fin, bool camembert, double z)
    {
        var aDroite = x - debut < (fin - debut) / 2;
        var gauche = aDroite ? x + 12 * z : x - 12 * z - bulle.Width;
        var haut = camembert ? Math.Min(0.85, Math.Max(0.15, y / Math.Max(1, hauteur))) * hauteur - bulle.Height / 2 : 4 * z;
        return new Point(Math.Min(Math.Max(debut, gauche), Math.Max(debut, fin - bulle.Width)), Math.Min(Math.Max(0, haut), Math.Max(0, hauteur - bulle.Height)));
    }

    /// <summary>La bulle du site (« .humalis-graphique-bulle ») : l'étiquette en demi-gras, puis chaque valeur, sur l'encre du graphique ; 14 rem au plus.</summary>
    private void Bulle(DrawingContext dc, PointLu p, Vue v, double d, Color encre, Color dessus)
    {
        var z = Z;
        var police = new Typeface(Polices.Texte ?? new FontFamily("Segoe UI Variable Text, Segoe UI"), FontStyles.Normal, FontWeights.Normal, FontStretches.Normal);
        var pixels = VisualTreeHelper.GetDpi(this).PixelsPerDip;
        var t = new FormattedText(string.Join("\n", p.Lignes.Prepend(p.Libelle)), CultureInfo.CurrentCulture, FlowDirection.LeftToRight, police, 14 * z, Pinceau(dessus), pixels)
        {
            MaxTextWidth = 224 * z, LineHeight = 14 * 1.35 * z,
        };
        t.SetFontWeight(FontWeights.SemiBold, 0, p.Libelle.Length);
        // « width: max-content; max-width: 14rem » : la ligne la plus longue, sans dépasser 14 rem.
        double Large(string ligne, FontWeight graisse) => new FormattedText(ligne, CultureInfo.CurrentCulture, FlowDirection.LeftToRight, new Typeface(police.FontFamily, FontStyles.Normal, graisse, FontStretches.Normal), 14 * z, Brushes.Black, pixels).WidthIncludingTrailingWhitespace;
        var large = Math.Min(224 * z, p.Lignes.Select(l => Large(l, FontWeights.Normal)).Append(Large(p.Libelle, FontWeights.SemiBold)).Max());
        var taille = new Size(large + 19.2 * z, t.Height + 12.8 * z);
        var (debut, fin) = v.L.Defilant ? (v.Decalage, v.Decalage + v.Visible) : (0d, ActualWidth);
        var cadre = new Rect(PlaceDeLaBulle(p.X * v.K - d, p.Y * v.K, taille, RenderSize.Height, debut, fin, Genre == "camembert", z), taille);
        dc.DrawRoundedRectangle(Pinceau(Color.FromArgb(51, 0, 0, 0)), null, new Rect(cadre.X, cadre.Y + 4 * z, cadre.Width, cadre.Height), 8 * z, 8 * z);
        dc.DrawRoundedRectangle(Pinceau(encre), null, cadre, 8 * z, 8 * z);
        dc.DrawText(t, new Point(cadre.X + 9.6 * z, cadre.Y + 6.4 * z));
    }

    /// <summary>La ligne sous le pointeur ou le doigt : la part touchée, sinon le point le plus proche en largeur ; rien sur les graduations fixes.</summary>
    private int? LigneSous(Point ecran)
    {
        if (Mesure() is not { } v || (v.L.Defilant && ecran.X < v.Decalage)) return null;
        var (x, y) = ((ecran.X + Defile(v)) / v.K, ecran.Y / v.K);
        if (Genre != "camembert") return v.L.Points.Count == 0 ? null : v.L.Points.MinBy(p => Math.Abs(p.X - x))!.Index;
        for (var j = 0; j < v.L.Graphe.Formes.Count; j++)
            if (v.L.Graphe.Formes[j] is { Type: "chemin", Role: "part" } f && v.L.LignesDesFormes[j] >= 0 && Chemin(f.D, 1).FillContains(new Point(x, y))) return v.L.LignesDesFormes[j];
        return null;
    }

    private void Choisir(int? ligne)
    {
        if (ligne == lu) return;
        lu = ligne;
        InvalidateVisual();
        Dire();
        if (UIElementAutomationPeer.FromElement(this) is { } pair) pair.RaiseAutomationEvent(AutomationEvents.LiveRegionChanged);
    }

    /// <summary>Ce que le Narrateur dit : la valeur lue, « 12 oct., Commandes : 4 », sinon le titre et la description.</summary>
    private void Dire() => AutomationProperties.SetName(this, Mesure()?.L.Points.FirstOrDefault(p => p.Index == lu)?.Phrase ?? nom);

    /// <summary>Un dessin qui défile : jusqu'où, sans sortir de ses bords.</summary>
    private void Defiler(double vers, Vue v)
    {
        defile = Math.Clamp(vers, 0, v.Max);
        InvalidateVisual();
        Bords();
    }

    /// <summary>Amène le point dans ce qui se voit, s'il est caché ou presque ; sinon le dessin ne bouge pas.</summary>
    private void Amener(Vue v, PointLu p)
    {
        if (!v.L.Defilant) return;
        var x = p.X * v.K - v.Decalage;
        if (x - Defile(v) < 24 * Z || x - Defile(v) > v.Visible - 24 * Z) Defiler(x - v.Visible / 2, v);
    }

    protected override void OnKeyDown(KeyEventArgs e)
    {
        base.OnKeyDown(e);
        if (Mesure() is not { } v || v.L.Points.Count == 0) return;
        if (e.Key == Key.Escape && lu is not null) { Choisir(null); e.Handled = true; return; }
        var points = v.L.Points;
        var rang = points.FindIndex(p => p.Index == lu);
        int? suivante = e.Key switch
        {
            Key.Right => rang < 0 ? 0 : Math.Min(points.Count - 1, rang + 1),
            Key.Left => rang < 0 ? points.Count - 1 : Math.Max(0, rang - 1),
            Key.Home => 0,
            Key.End => points.Count - 1,
            _ => null,
        };
        if (suivante is not { } i) return;
        e.Handled = true;
        Amener(v, points[i]);
        Choisir(points[i].Index);
    }

    protected override void OnMouseMove(MouseEventArgs e)
    {
        base.OnMouseMove(e);
        var i = LigneSous(e.GetPosition(this));
        if (i is not null || Genre == "camembert") Choisir(i);
    }
    protected override void OnMouseLeave(MouseEventArgs e)
    {
        base.OnMouseLeave(e);
        if (!IsKeyboardFocused) Choisir(null);
    }
    protected override void OnMouseLeftButtonDown(MouseButtonEventArgs e)
    {
        base.OnMouseLeftButtonDown(e);
        if (Focusable) Focus();
        Choisir(LigneSous(e.GetPosition(this)));
    }
    protected override void OnMouseWheel(MouseWheelEventArgs e)
    {
        base.OnMouseWheel(e);
        // Maj et la molette font défiler un long graphique ; la molette seule reste à la page.
        if (Mesure() is { L.Defilant: true } v && Keyboard.Modifiers.HasFlag(ModifierKeys.Shift)) { Defiler(Defile(v) - e.Delta, v); e.Handled = true; }
    }

    // Au doigt, sur un dessin qui défile : toucher choisit une valeur, glisser tout de suite fait défiler, un appui long puis glisser fait
    // suivre la bulle. Ailleurs, le doigt passe par la souris de Windows.
    protected override void OnTouchDown(TouchEventArgs e)
    {
        if (Mesure() is not { L.Defilant: true }) { base.OnTouchDown(e); return; }
        var p = e.GetTouchPoint(this).Position;
        appui = new Appui(p, p, e.Timestamp, false, false);
        CaptureTouch(e.TouchDevice);
        Choisir(LigneSous(p));
        e.Handled = true;
    }
    protected override void OnTouchMove(TouchEventArgs e)
    {
        if (appui is not { } a || Mesure() is not { } v) { base.OnTouchMove(e); return; }
        var p = e.GetTouchPoint(this).Position;
        if (!a.Decide && (p - a.Depart).Length > 10) a = a with { Decide = true, Suit = e.Timestamp - a.Temps >= 300 };
        if (a.Suit) { if (LigneSous(p) is { } i) Choisir(i); }
        else if (a.Decide) Defiler(Defile(v) + a.Dernier.X - p.X, v);
        appui = a with { Dernier = p };
        e.Handled = true;
    }
    protected override void OnTouchUp(TouchEventArgs e)
    {
        if (appui is null) { base.OnTouchUp(e); return; }
        appui = null;
        ReleaseTouchCapture(e.TouchDevice);
        e.Handled = true;
    }

    protected override void OnRenderSizeChanged(SizeChangedInfo info)
    {
        base.OnRenderSizeChanged(info);
        Suivre();
    }

    /// <summary>Après la mise en page : dit si le dessin défile à sa largeur (la page montre ou cache Début et Fin), et la consigne du clavier.</summary>
    private void Suivre() => Dispatcher.InvokeAsync(() =>
    {
        var v = Mesure();
        Defilant.Ecrire(v?.L.Defilant == true);
        AutomationProperties.SetHelpText(this, "Flèches gauche et droite : lire les valeurs une à une." + (v?.L.Defilant == true ? " Le graphique défile ; il montre d’abord les dernières valeurs." : ""));
        Bords();
        Dire();
    });

    /// <summary>Les boutons Début et Fin d'un dessin qui défile, comme sur le site ; refaits chaque fois que la page les montre.</summary>
    public FrameworkElement Navigation()
    {
        System.Windows.Controls.Button Bouton(string mot, string nom, bool versLaFin)
        {
            var b = new System.Windows.Controls.Button { Content = mot, MinWidth = 44 * Z, MinHeight = 44 * Z, Padding = new Thickness(12 * Z, 0, 12 * Z, 0) };
            AutomationProperties.SetName(b, nom);
            b.Click += (_, _) => { if (Mesure() is { } v) Defiler(versLaFin ? v.Max : 0, v); };
            return b;
        }
        var (avant, apres) = (Bouton("« Début", "Revenir aux premières valeurs", false), Bouton("Fin »", "Aller aux dernières valeurs", true));
        System.Windows.Controls.DockPanel.SetDock(avant, System.Windows.Controls.Dock.Left);
        System.Windows.Controls.DockPanel.SetDock(apres, System.Windows.Controls.Dock.Right);
        (debut, fin) = (avant, apres);
        Bords();
        return new System.Windows.Controls.DockPanel { LastChildFill = false, Margin = new Thickness(0, 4 * Z, 0, 0), Children = { avant, apres } };
    }

    /// <summary>Début ne sert plus au début, Fin à la fin.</summary>
    private void Bords()
    {
        if (debut is null || fin is null || Mesure() is not { } v) return;
        var d = Defile(v);
        debut.IsEnabled = d > 1;
        fin.IsEnabled = d < v.Max - 1;
    }

    private static SolidColorBrush Pinceau(Color c) => StyleDessine.Geler(new SolidColorBrush(c));

    /// <summary>« lu » : vrai pour la forme de la valeur lue, faux pour les autres valeurs, rien sans valeur lue ou pour une forme sans valeur.</summary>
    private void Forme(DrawingContext dc, FormeGraphe f, string cle, double k, bool? lu, Color dessus)
    {
        var s = styles.GetValueOrDefault($"{cle}:{f.Role}:{f.Couleur}") ?? styles.GetValueOrDefault($"{cle}:{f.Role}");
        if (s is { D: "none" } or { Cache: true } or { Opacite: <= 0 }) return;
        var encre = s?.Encre ?? Colors.Black;
        var trait = s?.ContourTrait ?? encre;
        var plein = s?.Remplissage;
        var stylo = new Pen(Pinceau(trait), (s?.EpaisseurTrait ?? 1) * (s?.TraitFixe == true ? Z : k));
        Point P(double x, double y) => new(x * k, y * k);
        // Une valeur lue : les autres barres et parts pâlissent (« .humalis-graphique-lu »).
        dc.PushOpacity((s?.Opacite ?? 1) * (lu == false && f.Role is "barre" or "part" ? 0.45 : 1));
        if (lu == true && f.Role == "repere")
        {
            // Le repère de la valeur lue grandit, cerné de la couleur de la page (« .humalis-graphique-actif »).
            var forme = f.Type switch
            {
                "rect" => new RectangleGeometry(new Rect(P(f.X, f.Y), new Size(f.X2 * k, f.Y2 * k))),
                "cercle" => new EllipseGeometry(P(f.X, f.Y), f.X2 * k, f.X2 * k),
                _ => (Geometry)Chemin(f.D, k),
            };
            var m = forme.Bounds;
            dc.PushTransform(new ScaleTransform(1.7, 1.7, m.X + m.Width / 2, m.Y + m.Height / 2));
            dc.DrawGeometry(Pinceau(plein ?? trait), new Pen(Pinceau(dessus), 1.5 * k), forme);
            dc.Pop();
            dc.Pop();
            return;
        }
        switch (f.Type)
        {
            case "ligne": dc.DrawLine(stylo, P(f.X, f.Y), P(f.X2, f.Y2)); break;
            case "texte":
                var a = s ?? StyleDessine.Racine;
                var t = new FormattedText(f.Texte, CultureInfo.CurrentCulture, FlowDirection.LeftToRight, a.Police, Math.Max(0.1, a.Taille * k), Pinceau(plein ?? encre), VisualTreeHelper.GetDpi(this).PixelsPerDip);
                // « letter-spacing » : les mêmes avances pour mesurer et pour dessiner.
                var lettres = TexteDessine.LettreALettre(a, f.Texte, Math.Max(0.1, a.Taille * k), a.Espacement * k);
                var large = lettres?.Avances.Sum() ?? t.WidthIncludingTrailingWhitespace;
                var decale = f.Ancre switch { "end" => large, "middle" => large / 2, _ => 0 };
                var pied = P(f.X, f.Y) - new Vector(decale, 0);
                if (lettres is { } l) dc.DrawGlyphRun(Pinceau(plein ?? encre), new GlyphRun(l.Police, 0, false, Math.Max(0.1, a.Taille * k), (float)VisualTreeHelper.GetDpi(this).PixelsPerDip, l.Rangs, pied, l.Avances, null, null, null, null, null, null));
                else dc.DrawText(t, pied - new Vector(0, t.Baseline));
                break;
            case "rect": dc.DrawRectangle(Pinceau(plein ?? trait), null, new Rect(P(f.X, f.Y), new Size(f.X2 * k, f.Y2 * k))); break;
            case "cercle": dc.DrawEllipse(Pinceau(plein ?? trait), null, P(f.X, f.Y), f.X2 * k, f.X2 * k); break;
            default:
                var c = Chemin(f.D, k);
                if (f.Role == "aire")
                {
                    // Le fond d'une courbe remplie : sa couleur, qui s'efface jusqu'à zéro ; un « fill » écrit dans le CSS passe avant.
                    var teinte = styles.GetValueOrDefault($"{cle}:fondu:{f.Couleur}")?.Remplissage ?? styles.GetValueOrDefault($"{cle}:courbe:{f.Couleur}")?.ContourTrait ?? encre;
                    dc.DrawGeometry(plein is { } p ? Pinceau(p) : new LinearGradientBrush(Color.FromArgb((byte)Math.Round(teinte.A * 0.28), teinte.R, teinte.G, teinte.B), Color.FromArgb(0, teinte.R, teinte.G, teinte.B), 90), null, c);
                }
                else if (f.Role == "courbe")
                {
                    (stylo.StartLineCap, stylo.EndLineCap, stylo.LineJoin) = (PenLineCap.Round, PenLineCap.Round, PenLineJoin.Round);
                    dc.DrawGeometry(plein is { } p ? Pinceau(p) : null, stylo, c);
                }
                else dc.DrawGeometry(Pinceau(plein ?? trait), s?.ContourTrait is null ? null : stylo, c);
                break;
        }
        dc.Pop();
    }

    /// <summary>Un chemin de la géométrie : M, L, C (courbe), A (arc de cercle) et Z, à l'échelle k.</summary>
    private static StreamGeometry Chemin(IReadOnlyList<object> d, double k)
    {
        var geometrie = new StreamGeometry();
        using (var c = geometrie.Open())
        {
            var i = 0;
            double N() => (double)d[i++];
            Point P() { var x = N() * k; return new Point(x, N() * k); }
            var ferme = d.Count > 0 && d[^1] is "Z";
            while (i < d.Count)
                switch ((string)d[i++])
                {
                    case "M": c.BeginFigure(P(), true, ferme); break;
                    case "L": c.LineTo(P(), true, true); break;
                    case "C": { var a = P(); var b = P(); c.BezierTo(a, b, P(), true, true); break; }
                    case "A":
                    {
                        double rx = N() * k, ry = N() * k, tourne = N();
                        bool grand = N() != 0, sens = N() != 0;
                        c.ArcTo(P(), new Size(rx, ry), tourne, grand, sens ? SweepDirection.Clockwise : SweepDirection.Counterclockwise, true, true);
                        break;
                    }
                }
        }
        geometrie.Freeze();
        return geometrie;
    }

    protected override AutomationPeer OnCreateAutomationPeer() => new Pair(this);
    /// <summary>Le Narrateur lit une image : le genre du graphique et sa description.</summary>
    private sealed class Pair(DessinDuGraphique d) : FrameworkElementAutomationPeer(d)
    {
        protected override AutomationControlType GetAutomationControlTypeCore() => AutomationControlType.Image;
        protected override bool IsControlElementCore() => AutomationProperties.GetName(Owner).Length > 0;
        protected override bool IsContentElementCore() => IsControlElementCore();
    }
}
`;
