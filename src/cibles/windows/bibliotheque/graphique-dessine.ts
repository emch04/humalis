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
using System.Windows.Media;

namespace Humalis;

/// <summary>Une série : son nom, le champ lu sur chaque ligne (null : la ligne est le nombre), et le nom de sa couleur.</summary>
public sealed record SerieLue(string Nom, string? Champ, string Couleur = "");
/// <summary>Les mots de Humalis autour d'un graphique, dans la langue choisie.</summary>
public sealed record MotsDuGraphique(string Etiquettes, string Part, string Voir, string Aucune);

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
            return new DessinsGardes((unites, p) => GeometrieGraphique.Calculer(genre, libelles, lus, p ?? proportions, adoucie, v => devise is null ? V.Nombre(v) : V.Argent(v, devise), unites, m.Etiquettes, m.Part));
        });
        DessinsGardes Gardes() => (DessinsGardes)donnees.Lire()!;
        var dessin = Dessin.Poser(new DessinDuGraphique(), () => StyleDessine.Ligne);
        new Effet(() => dessin.Regler(Gardes(), (Dictionary<string, StyleDessine>)lues.Lire()!));
        new Effet(() => { var d = description(); AutomationProperties.SetName(dessin, d.Length > 0 ? titre() + ". " + d : titre()); });
        var ouvert = new Signal(false);
        return Dessin.Boite(boite, Dessin.Zone(() =>
        {
            var g = Gardes().Pour(640, null);
            // Le message a son propre cadre, comme sur le site (« .humalis-graphique-vide »).
            if (g.Vide) return new object?[] { Dessin.Boite(() => S("vide"), Dessin.Texte(() => S("vide"), () => mots().Aucune)) };
            var elements = new List<object?> { dessin };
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

/// <summary>Les dessins déjà calculés pour ces données, par largeur et par proportions.</summary>
public sealed class DessinsGardes(Func<double, (double, double)?, Graphe> calculer)
{
    private readonly Dictionary<(double, (double, double)?), Graphe> gardes = new();
    public Graphe Pour(double unites, (double, double)? p) => gardes.TryGetValue((unites, p), out var lu) ? lu : gardes[(unites, p)] = calculer(unites, p);
}

/// <summary>Le dessin lui-même : à la largeur de sa place, sa hauteur suit ses proportions.</summary>
public sealed class DessinDuGraphique : FrameworkElement, IDessinEtirable
{
    private DessinsGardes? gardes;
    private Dictionary<string, StyleDessine> styles = new();
    public DessinDuGraphique() => SnapsToDevicePixels = false;

    internal void Regler(DessinsGardes d, Dictionary<string, StyleDessine> s)
    {
        (gardes, styles) = (d, s);
        InvalidateMeasure();
        InvalidateVisual();
        BoiteDessinee.Changer(this);
    }

    private static double Z => Dessin.Contexte.Z;
    /// <summary>Sous 34rem, le site prend le dessin étroit, si le CSS le laisse voir.</summary>
    private bool Etroit(double large)
    {
        var petit = large / Z <= 544;
        bool Montre(string cle) => styles.GetValueOrDefault(petit ? cle + "@etroit" : cle)?.D != "none";
        return !Montre("large") && Montre("etroit");
    }
    private Graphe? Lu(double large)
    {
        if (gardes is null) return null;
        if (!Etroit(large)) return gardes.Pour(640, null);
        var graphe = gardes.Pour(400, null);
        var place = Math.Floor(large / Z);
        // Plus de place élargit le dessin étroit : son texte et sa hauteur ne changent pas.
        return place > 400 ? gardes.Pour(place, (place, graphe.Hauteur)) : graphe;
    }

    protected override Size MeasureOverride(Size dispo)
    {
        // Sans largeur donnée, comme un <svg> du navigateur : 300 pixels.
        var large = double.IsInfinity(dispo.Width) ? 300 * Z : dispo.Width;
        return new Size(large, Lu(large) is { } g ? large * g.Hauteur / g.Largeur : 0);
    }

    protected override void OnRender(DrawingContext dc)
    {
        if (ActualWidth <= 0 || Lu(ActualWidth) is not { Vide: false } g) return;
        // Toute sa place répond à la souris et au Narrateur.
        dc.DrawRectangle(Brushes.Transparent, null, new Rect(RenderSize));
        var cle = Etroit(ActualWidth) ? "e" : "l";
        foreach (var f in g.Formes) Forme(dc, f, cle, ActualWidth / g.Largeur);
    }

    private static SolidColorBrush Pinceau(Color c) => StyleDessine.Geler(new SolidColorBrush(c));

    private void Forme(DrawingContext dc, FormeGraphe f, string cle, double k)
    {
        var s = styles.GetValueOrDefault($"{cle}:{f.Role}:{f.Couleur}") ?? styles.GetValueOrDefault($"{cle}:{f.Role}");
        if (s is { D: "none" } or { Cache: true } or { Opacite: <= 0 }) return;
        var encre = s?.Encre ?? Colors.Black;
        var trait = s?.ContourTrait ?? encre;
        var plein = s?.Remplissage;
        var stylo = new Pen(Pinceau(trait), (s?.EpaisseurTrait ?? 1) * (s?.TraitFixe == true ? Z : k));
        Point P(double x, double y) => new(x * k, y * k);
        dc.PushOpacity(s?.Opacite ?? 1);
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
