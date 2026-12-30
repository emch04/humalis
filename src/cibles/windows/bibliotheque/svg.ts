/** Une image écrite dans son adresse (« data:image/png;base64,… ») : sa sorte et ses octets, lus sans WPF. */
export const ADRESSE_DATA_CS = String.raw`// Produit par Humalis : une adresse « data: », lue comme un navigateur la lit.
using System;
using System.IO;
using System.Linq;
using System.Text;

namespace Humalis;

public static class AdresseData
{
    /// <summary>La sorte et les octets d'une adresse « data: », ou null si elle ne se lit pas.</summary>
    public static (string Sorte, byte[] Octets)? Lire(string adresse)
    {
        if (!adresse.StartsWith("data:", StringComparison.OrdinalIgnoreCase)) return null;
        var virgule = adresse.IndexOf(',');
        if (virgule < 0) return null;
        var tete = adresse[5..virgule].Split(';').Select(m => m.Trim().ToLowerInvariant()).ToArray();
        var sorte = tete[0].Length == 0 ? "text/plain" : tete[0];
        var corps = Decoder(adresse.AsSpan(virgule + 1));
        if (tete[^1] != "base64" || tete.Length == 1) return (sorte, corps);
        // Les blancs ne comptent pas, et les « = » de la fin peuvent manquer.
        var texte = new string(Encoding.Latin1.GetString(corps).Where(c => !char.IsWhiteSpace(c)).ToArray()).TrimEnd('=');
        try { return (sorte, Convert.FromBase64String(texte.PadRight((texte.Length + 3) / 4 * 4, '='))); }
        catch (FormatException) { return null; }
    }

    /// <summary>« %20 » devient son octet ; un « % » tout seul reste lui-même.</summary>
    private static byte[] Decoder(ReadOnlySpan<char> texte)
    {
        var sortie = new MemoryStream(texte.Length);
        while (texte.Length > 0)
        {
            var pour = texte.IndexOf('%');
            if (pour != 0)
            {
                var libre = pour < 0 ? texte : texte[..pour];
                sortie.Write(Encoding.UTF8.GetBytes(libre.ToString()));
                texte = texte[libre.Length..];
            }
            else if (texte.Length >= 3 && char.IsAsciiHexDigit(texte[1]) && char.IsAsciiHexDigit(texte[2]))
            {
                sortie.WriteByte(Convert.ToByte(texte.Slice(1, 2).ToString(), 16));
                texte = texte[3..];
            }
            else { sortie.WriteByte((byte)'%'); texte = texte[1..]; }
        }
        return sortie.ToArray();
    }
}
`;

/**
 * Les images SVG en WPF : WPF ne lit pas le SVG, alors ce petit lecteur en fait un dessin
 * vectoriel (chemins, rectangles, cercles, ellipses, lignes, polygones, groupes, couleurs,
 * contours pleins ou en tirets, opacité, découpages, transformations simples). Un dégradé prend la couleur de son premier arrêt.
 */
export const SVG_CS = String.raw`// Produit par Humalis : les images SVG, dessinées par WPF.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
using System.Windows;
using System.Windows.Media;
using System.Xml.Linq;

namespace Humalis;

public static class Svg
{
    private static readonly CultureInfo Inv = CultureInfo.InvariantCulture;

    /// <summary>Le dessin d'un fichier SVG, ou null s'il ne se lit pas.</summary>
    public static DrawingImage? Lire(Stream flux)
    {
        try
        {
            if (flux.CanSeek && flux.Length > 10_000_000) return null;
            var document = XDocument.Load(flux);
            var racine = document.Root;
            if (racine is null || Demesure(racine)) return null;
            var groupe = new DrawingGroup();
            Dessiner(racine, groupe, new Contexte(Brushes.Black, null, 1, 1, 1, DegradesDe(racine), Brushes.Black));
            // La boîte de dessin (viewBox) fixe la taille et l'origine.
            var boite = ((string?)racine.Attribute("viewBox"))?.Split(new[] { ' ', ',' }, StringSplitOptions.RemoveEmptyEntries).Select(Nombre).ToArray();
            if (boite is { Length: 4 })
            {
                var cadre = new DrawingGroup { ClipGeometry = new RectangleGeometry(new Rect(boite[0], boite[1], boite[2], boite[3])) };
                cadre.Children.Add(new GeometryDrawing(Brushes.Transparent, null, new RectangleGeometry(new Rect(boite[0], boite[1], boite[2], boite[3]))));
                cadre.Children.Add(groupe);
                groupe = cadre;
            }
            groupe.Freeze();
            var image = new DrawingImage(groupe);
            image.Freeze();
            return image;
        }
        catch (Exception) { return null; }
    }

    /// <summary>
    /// Plus de deux cents groupes l'un dans l'autre, ou cinquante mille éléments : ce n'est plus une image. Windows ne rattrape pas une pile
    /// épuisée, l'application se fermerait ; le compte se fait donc sans s'appeler soi-même.
    /// </summary>
    private static bool Demesure(XElement racine)
    {
        var reste = new Stack<(XElement Element, int Profondeur)>();
        reste.Push((racine, 0));
        for (var n = 0; reste.Count > 0; n++)
        {
            var (e, p) = reste.Pop();
            if (n > 50_000 || p > 200) return true;
            foreach (var enfant in e.Elements()) reste.Push((enfant, p + 1));
        }
        return false;
    }

    /// <summary>Trace l'intérieur d'une icône (un carré de 24, au trait de 2 comme sur le site) dans un carré de ce côté.</summary>
    public static void Tracer(DrawingContext dc, string interieur, Brush courante, double cote)
    {
        if (!lus.TryGetValue(interieur, out var racine))
        {
            try { racine = XDocument.Parse("<svg xmlns=\"http://www.w3.org/2000/svg\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\">" + interieur + "</svg>").Root; }
            catch (Exception) { racine = null; }
            lus[interieur] = racine;
        }
        if (racine is null) return;
        var groupe = new DrawingGroup();
        Dessiner(racine, groupe, new Contexte(null, courante, 2, 1, 1, DegradesDe(racine), courante));
        dc.PushTransform(new ScaleTransform(cote / 24, cote / 24));
        dc.DrawDrawing(groupe);
        dc.Pop();
    }

    private static readonly Dictionary<string, XElement?> lus = new();

    private static Dictionary<string, Color> DegradesDe(XElement racine)
    {
        var degrades = new Dictionary<string, Color>();
        foreach (var d in racine.Descendants().Where(e => e.Name.LocalName is "linearGradient" or "radialGradient"))
        {
            var arret = d.Elements().FirstOrDefault(e => e.Name.LocalName == "stop");
            var id = (string?)d.Attribute("id");
            if (id is not null && arret is not null && Couleur(Style(arret, "stop-color") ?? "#000") is Color c) degrades[id] = c;
        }
        return degrades;
    }

    /// <summary>Un « svg » dans un autre : sa boîte de dessin entre dans sa place, entière et centrée.</summary>
    private static Transform? Emboite(XElement e)
    {
        var boite = ((string?)e.Attribute("viewBox"))?.Split(new[] { ' ', ',' }, StringSplitOptions.RemoveEmptyEntries).Select(Nombre).ToArray();
        double l = Nombre((string?)e.Attribute("width")), h = Nombre((string?)e.Attribute("height"));
        if (e.Parent is null || boite is not { Length: 4 } || boite[2] <= 0 || boite[3] <= 0 || l <= 0 || h <= 0) return null;
        var k = Math.Min(l / boite[2], h / boite[3]);
        return new MatrixTransform(k, 0, 0, k, (l - boite[2] * k) / 2 - boite[0] * k, (h - boite[3] * k) / 2 - boite[1] * k);
    }

    private sealed record Contexte(Brush? Remplissage, Brush? Trait, double Epaisseur, double OpaciteFond, double OpaciteTrait, Dictionary<string, Color> Degrades, Brush Courante);

    private static string? Style(XElement e, string nom)
    {
        var style = (string?)e.Attribute("style");
        if (style is not null)
        {
            foreach (var morceau in style.Split(';'))
            {
                var deux = morceau.Split(':', 2);
                if (deux.Length == 2 && deux[0].Trim() == nom) return deux[1].Trim();
            }
        }
        return (string?)e.Attribute(nom);
    }

    private static double Nombre(string? texte) => double.TryParse(Regex.Replace(texte ?? "0", "[a-z%]+$", ""), NumberStyles.Float, Inv, out var n) ? n : 0;

    private static Color? Couleur(string texte)
    {
        var t = texte.Trim();
        if (t == "none" || t == "transparent") return null;
        var rgb = Regex.Match(t, @"^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+))?\s*\)$");
        if (rgb.Success)
        {
            byte O(string s) => (byte)Math.Clamp(Math.Round(double.Parse(s, Inv)), 0, 255);
            var a = rgb.Groups[4].Success ? (byte)Math.Round(Math.Clamp(double.Parse(rgb.Groups[4].Value, Inv), 0, 1) * 255) : (byte)255;
            return Color.FromArgb(a, O(rgb.Groups[1].Value), O(rgb.Groups[2].Value), O(rgb.Groups[3].Value));
        }
        if (Regex.IsMatch(t, "^#[0-9a-fA-F]{3}$")) t = "#" + string.Concat(t[1..].Select(c => $"{c}{c}"));
        try { return (Color)ColorConverter.ConvertFromString(t); } catch (Exception) { return null; }
    }

    private static Brush? Pinceau(string? valeur, Brush? herite, Contexte c)
    {
        if (valeur is null || valeur == "inherit") return herite;
        if (valeur == "currentColor") return c.Courante;
        var url = Regex.Match(valeur, @"url\(#([^)]+)\)");
        if (url.Success) return c.Degrades.TryGetValue(url.Groups[1].Value, out var d) ? new SolidColorBrush(d) : herite;
        return Couleur(valeur) is Color couleur ? new SolidColorBrush(couleur) : null;
    }

    private static Transform? Transformation(string? texte)
    {
        if (string.IsNullOrWhiteSpace(texte)) return null;
        var groupe = new TransformGroup();
        foreach (Match m in Regex.Matches(texte, @"(\w+)\s*\(([^)]*)\)"))
        {
            var v = m.Groups[2].Value.Split(new[] { ' ', ',' }, StringSplitOptions.RemoveEmptyEntries).Select(Nombre).ToArray();
            Transform? t = m.Groups[1].Value switch
            {
                "translate" when v.Length >= 1 => new TranslateTransform(v[0], v.Length > 1 ? v[1] : 0),
                "scale" when v.Length >= 1 => new ScaleTransform(v[0], v.Length > 1 ? v[1] : v[0]),
                "rotate" when v.Length >= 1 => new RotateTransform(v[0], v.Length > 2 ? v[1] : 0, v.Length > 2 ? v[2] : 0),
                "matrix" when v.Length == 6 => new MatrixTransform(v[0], v[1], v[2], v[3], v[4], v[5]),
                _ => null,
            };
            if (t is not null) groupe.Children.Insert(0, t);
        }
        return groupe.Children.Count == 0 ? null : groupe;
    }

    private static void Dessiner(XElement e, DrawingGroup parent, Contexte herite)
    {
        var remplissage = Pinceau(Style(e, "fill"), herite.Remplissage, herite);
        var trait = Pinceau(Style(e, "stroke"), herite.Trait, herite);
        double opaciteFond = Style(e, "fill-opacity") is { } of ? Part(of) : herite.OpaciteFond, opaciteTrait = Style(e, "stroke-opacity") is { } ot ? Part(ot) : herite.OpaciteTrait;
        var epaisseur = Style(e, "stroke-width") is { } w ? Nombre(w) : herite.Epaisseur;
        var opacite = (Style(e, "opacity") is { } o ? Part(o) : 1);
        var c = new Contexte(remplissage, trait, epaisseur, opaciteFond, opaciteTrait, herite.Degrades, herite.Courante);
        var forme = Forme(e);
        var transformation = Transformation((string?)e.Attribute("transform")) ?? (e.Name.LocalName == "svg" ? Emboite(e) : null);
        var decoupe = Decoupe(e);
        if (forme is not null)
        {
            var tirets = Tirets(Style(e, "stroke-dasharray"), epaisseur);
            var bout = Style(e, "stroke-linecap") switch { "butt" => PenLineCap.Flat, "square" => PenLineCap.Square, "round" => PenLineCap.Round, _ => tirets is null ? PenLineCap.Round : PenLineCap.Flat };
            var crayon = trait is null ? null : new Pen(Voiler(trait, opaciteTrait), epaisseur) { StartLineCap = bout, EndLineCap = bout, DashCap = bout, LineJoin = PenLineJoin.Round };
            // WPF compte les tirets en épaisseurs de trait, le SVG en points.
            if (crayon is not null && tirets is not null) crayon.DashStyle = new DashStyle(tirets, epaisseur > 0 ? Nombre(Style(e, "stroke-dashoffset")) / epaisseur : 0);
            var g = new DrawingGroup { Opacity = opacite, Transform = transformation, ClipGeometry = decoupe };
            g.Children.Add(new GeometryDrawing(e.Name.LocalName == "line" ? null : Voiler(remplissage, opaciteFond), crayon, forme));
            parent.Children.Add(g);
            return;
        }
        if (e.Name.LocalName is "defs" or "title" or "desc" or "style" or "linearGradient" or "radialGradient" or "clipPath" or "mask") return;
        var groupe = new DrawingGroup { Opacity = opacite, Transform = transformation, ClipGeometry = decoupe };
        foreach (var enfant in e.Elements()) Dessiner(enfant, groupe, c);
        parent.Children.Add(groupe);
    }

    /// <summary>Une opacité : « .4 » ou « 40% ».</summary>
    private static double Part(string texte) => Math.Clamp(texte.Trim().EndsWith('%') ? Nombre(texte) / 100 : Nombre(texte), 0, 1);

    private static Brush? Voiler(Brush? b, double opacite)
    {
        if (b is null || opacite >= 1) return b;
        var voile = b.Clone();
        voile.Opacity *= opacite;
        return voile;
    }

    /// <summary>« stroke-dasharray » : null pour un trait plein. Un nombre impair de valeurs se répète, comme en SVG.</summary>
    private static double[]? Tirets(string? texte, double epaisseur)
    {
        if (string.IsNullOrWhiteSpace(texte) || texte.Trim() == "none" || epaisseur <= 0) return null;
        var v = texte.Split(new[] { ' ', ',' }, StringSplitOptions.RemoveEmptyEntries).Select(t => Nombre(t) / epaisseur).ToArray();
        if (v.Any(n => n < 0) || v.Sum() <= 0) return null;
        return v.Length % 2 == 0 ? v : v.Concat(v).ToArray();
    }

    /// <summary>« clip-path: url(#…) » : les formes de ce découpage, ensemble.</summary>
    private static Geometry? Decoupe(XElement e)
    {
        var url = Regex.Match(Style(e, "clip-path") ?? "", @"url\(\s*['""]?#([^'"")]+)['""]?\s*\)");
        if (!url.Success) return null;
        var decoupe = e.Document?.Descendants().FirstOrDefault(d => d.Name.LocalName == "clipPath" && (string?)d.Attribute("id") == url.Groups[1].Value);
        if (decoupe is null) return null;
        var ensemble = new GeometryGroup { FillRule = FillRule.Nonzero };
        foreach (var d in decoupe.Elements())
        {
            if (Forme(d) is not { } f) continue;
            if (Transformation((string?)d.Attribute("transform")) is { } t) { f = f.Clone(); f.Transform = t; }
            ensemble.Children.Add(f);
        }
        return ensemble;
    }

    private static Geometry? Forme(XElement e)
    {
        return e.Name.LocalName switch
        {
            "path" => Chemin((string?)e.Attribute("d"), Style(e, "fill-rule")),
            "rect" => new RectangleGeometry(new Rect(Nombre((string?)e.Attribute("x")), Nombre((string?)e.Attribute("y")), Nombre((string?)e.Attribute("width")), Nombre((string?)e.Attribute("height"))), Nombre((string?)e.Attribute("rx")), Nombre((string?)(e.Attribute("ry") ?? e.Attribute("rx")))),
            "circle" => new EllipseGeometry(new Point(Nombre((string?)e.Attribute("cx")), Nombre((string?)e.Attribute("cy"))), Nombre((string?)e.Attribute("r")), Nombre((string?)e.Attribute("r"))),
            "ellipse" => new EllipseGeometry(new Point(Nombre((string?)e.Attribute("cx")), Nombre((string?)e.Attribute("cy"))), Nombre((string?)e.Attribute("rx")), Nombre((string?)e.Attribute("ry"))),
            "line" => new LineGeometry(new Point(Nombre((string?)e.Attribute("x1")), Nombre((string?)e.Attribute("y1"))), new Point(Nombre((string?)e.Attribute("x2")), Nombre((string?)e.Attribute("y2")))),
            "polyline" or "polygon" => Chemin("M" + ((string?)e.Attribute("points") ?? "") + (e.Name.LocalName == "polygon" ? "Z" : ""), Style(e, "fill-rule")),
            _ => null,
        };
    }

    private static Geometry? Chemin(string? d, string? regle)
    {
        if (string.IsNullOrWhiteSpace(d)) return null;
        try
        {
            // Le langage des chemins de WPF est celui du SVG ; « F1 » demande la règle « nonzero ».
            var g = Geometry.Parse((regle == "evenodd" ? "" : "F1 ") + d.Replace(",", " "));
            return g;
        }
        catch (Exception) { return null; }
    }
}
`;
