/** « dessinee pour » sur Windows : les fonds, les bords, les ombres, les dessins et les textes (Humalis/PeindreDessin.cs). */
import { EFFETS_DESSIN_CS } from './effets-dessin.js';
export const PEINDRE_DESSIN_CS = String.raw`// Produit par Humalis : ce que le CSS d'une page « dessinee pour » peint, avec WPF.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text.Json;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Automation.Peers;
using System.Windows.Media;
using System.Windows.Media.Imaging;

namespace Humalis;

public static class PeintreDessin
{
    /// <summary>Des coins trop grands se réduisent ensemble, comme dans un navigateur.</summary>
    private static double[] Reduits(Rect r, double[] coins, double z, double ecart = 0)
    {
        var c = coins.Select(v => v <= 0 ? 0 : Math.Max(0, v * z + ecart)).ToArray();
        double Part(double a, double b, double cote) => a + b > cote && a + b > 0 ? cote / (a + b) : 1;
        var k = new[] { Part(c[0], c[1], r.Width), Part(c[3], c[2], r.Width), Part(c[0], c[3], r.Height), Part(c[1], c[2], r.Height) }.Min();
        return c.Select(v => v * k).ToArray();
    }

    /// <summary>Un rectangle aux coins arrondis, chacun le sien ; des coins trop grands se partagent le côté, comme en CSS.</summary>
    public static Geometry Forme(Rect r, double[] coins, double z, double ecart = 0)
    {
        r = new Rect(r.X - ecart, r.Y - ecart, Math.Max(0, r.Width + 2 * ecart), Math.Max(0, r.Height + 2 * ecart));
        var c = Reduits(r, coins, z, ecart);
        if (c.All(v => v == 0)) return new RectangleGeometry(r);
        if (c.All(v => v == c[0])) return new RectangleGeometry(r, c[0], c[0]);
        var g = new StreamGeometry();
        using (var t = g.Open())
        {
            void Coin(double rayon, Point p) { if (rayon > 0) t.ArcTo(p, new Size(rayon, rayon), 0, false, SweepDirection.Clockwise, true, false); }
            t.BeginFigure(new Point(r.Left + c[0], r.Top), true, true);
            t.LineTo(new Point(r.Right - c[1], r.Top), true, false); Coin(c[1], new Point(r.Right, r.Top + c[1]));
            t.LineTo(new Point(r.Right, r.Bottom - c[2]), true, false); Coin(c[2], new Point(r.Right - c[2], r.Bottom));
            t.LineTo(new Point(r.Left + c[3], r.Bottom), true, false); Coin(c[3], new Point(r.Left, r.Bottom - c[3]));
            t.LineTo(new Point(r.Left, r.Top + c[0]), true, false); Coin(c[0], new Point(r.Left + c[0], r.Top));
        }
        g.Freeze();
        return g;
    }

    public static Geometry Polygone((MesureDessin X, MesureDessin Y)[] points, Size t, ContexteDessin x)
    {
        var lus = points.Select(p => new Point(p.X.En(t.Width, x) ?? 0, p.Y.En(t.Height, x) ?? 0)).ToList();
        var g = new StreamGeometry();
        using (var c = g.Open()) { c.BeginFigure(lus[0], true, true); c.PolyLineTo(lus.Skip(1).ToList(), true, false); }
        g.Freeze();
        return g;
    }

    private static Brush Pinceau(Color c) => StyleDessine.Geler(new SolidColorBrush(c));
    private static Color Opaque(Color c, double part) => Color.FromArgb((byte)Math.Clamp(Math.Round(255 * part), 0, 255), c.R, c.G, c.B);

    /// <summary>Vrai quand le thème Contraste élevé de Windows remplace les couleurs du CSS par les couleurs système choisies par la personne.</summary>
    internal static bool EnContraste(StyleDessine s) => SystemParameters.HighContrast && !s.CouleursGardees;

    private static bool EstCouleurSelection(Color c) =>
        (c.R == 0x00 && c.G == 0x78 && c.B == 0xD7) || (c.R == 0x1A && c.G == 0xEB && c.B == 0xFF) || (c.R == 0x4C && c.G == 0xC2 && c.B == 0xFF);

    internal static Color FondContraste(Color c) => c.A == 0 ? Colors.Transparent : EstCouleurSelection(c) ? SystemColors.HighlightColor : SystemColors.WindowColor;

    internal static Color BordContraste(Color c, StyleDessine s) =>
        c.A == 0 ? Colors.Transparent : (s.Opacite ?? 1) < 0.55 ? SystemColors.GrayTextColor : EstCouleurSelection(c) ? SystemColors.HighlightColor : SystemColors.WindowTextColor;

    internal static Brush PinceauTexteContraste(StyleDessine s, DependencyObject? hote)
    {
        for (var p = hote; p is not null; p = VisualTreeHelper.GetParent(p))
        {
            if (p is UIElement { IsEnabled: false }) return Pinceau(SystemColors.GrayTextColor);
            if (p is BoutonDessine b) return Pinceau(b.EstLien ? SystemColors.HotTrackColor : SystemColors.ControlTextColor);
        }
        if ((s.Opacite ?? 1) < 0.55) return Pinceau(SystemColors.GrayTextColor);
        if (EstCouleurSelection(s.Encre)) return Pinceau(SystemColors.HighlightColor);
        return Pinceau(SystemColors.WindowTextColor);
    }

    /// <summary>
    /// Les ombres portées. WPF ne sait flouter qu'un élément entier : l'ombre est peinte en couches, de la plus large à la plus
    /// serrée, dont les opacités réunies suivent la courbe du flou d'un navigateur. Rien n'est peint sous la boîte.
    /// </summary>
    public static void Ombres(DrawingContext dc, StyleDessine s, Rect r, double z)
    {
        if (EnContraste(s)) return;
        foreach (var o in s.Ombres.Reverse())
        {
            if (o.Dedans || o.C.A == 0) continue;
            var large = (o.Flou + o.Etendue + Math.Abs(o.X) + Math.Abs(o.Y)) * z + 4;
            var dehors = new CombinedGeometry(GeometryCombineMode.Exclude, new RectangleGeometry(Rect.Inflate(r, large, large)), Forme(r, s.Coins, z));
            dc.PushClip(dehors);
            Couches(dc, o, new Rect(r.X + o.X * z, r.Y + o.Y * z, r.Width, r.Height), s.Coins, z, o.Etendue * z, 1);
            dc.Pop();
        }
    }

    private static void Couches(DrawingContext dc, OmbreDessin o, Rect r, double[] coins, double z, double etendue, int sens)
    {
        var flou = o.Flou * z;
        var force = o.C.A / 255.0;
        if (flou < 0.5) { dc.DrawGeometry(Pinceau(o.C), null, Forme(r, coins, z, etendue)); return; }
        var n = (int)Math.Clamp(Math.Ceiling(flou), 6, 32);
        double avant = 0;
        for (var i = 0; i <= n; i++)
        {
            var d = flou * (1 - 2.0 * i / n);
            // La part de l'ombre à cette distance du bord : une courbe en cloche, d'écart type égal à la moitié du flou.
            var voulue = force / (1 + Math.Exp(3.4 * d / flou));
            var part = avant >= 1 ? 0 : 1 - (1 - voulue) / (1 - avant);
            avant = voulue;
            if (part <= 0.0015) continue;
            if (r.Width + 2 * (etendue + d) <= 0 || r.Height + 2 * (etendue + d) <= 0) break;
            dc.DrawGeometry(Pinceau(Opaque(o.C, part)), null, Forme(r, coins, z, etendue + d * sens));
        }
    }

    private static void OmbresDedans(DrawingContext dc, StyleDessine s, Rect r, double z)
    {
        if (EnContraste(s)) return;
        foreach (var o in s.Ombres.Where(o => o.Dedans && o.C.A > 0).Reverse())
        {
            var forme = Forme(r, s.Coins, z);
            dc.PushClip(forme);
            var trou = new Rect(r.X + o.X * z, r.Y + o.Y * z, r.Width, r.Height);
            var grand = new RectangleGeometry(Rect.Inflate(r, 200, 200));
            var flou = o.Flou * z;
            var n = flou < 0.5 ? 0 : (int)Math.Clamp(Math.Ceiling(flou), 4, 20);
            double avant = 0;
            for (var i = 0; i <= n; i++)
            {
                // De la plus serrée (contre le bord) à la plus large.
                var d = n == 0 ? 0 : flou * (2.0 * i / n - 1);
                var voulue = n == 0 ? o.C.A / 255.0 : o.C.A / 255.0 / (1 + Math.Exp(3.4 * -d / flou));
                var part = 1 - (1 - voulue) / (1 - avant);
                avant = Math.Min(voulue, 0.999);
                dc.DrawGeometry(Pinceau(Opaque(o.C, part)), null, new CombinedGeometry(GeometryCombineMode.Exclude, grand, Forme(trou, s.Coins, z, -o.Etendue * z + d)));
            }
            dc.Pop();
        }
    }

    internal static void PeindreFonds(DrawingContext dc, StyleDessine s, Rect r, ContexteDessin x, Geometry forme)
    {
        var z = x.Z;
        if (s.Masque is { } m && m < IconesDessinees.Masques.Length)
        {
            var teinteMasque = EnContraste(s) ? SystemColors.WindowTextColor : (s.Fonds.FirstOrDefault(f => f.C is not null)?.C ?? s.Encre);
            IconesDessinees.Masques[m].Peindre(dc, s.IconeFond is null && s.PlaceIcone is { } ou ? Cadre(ou, new Size(IconesDessinees.Masques[m].Largeur, IconesDessinees.Masques[m].Hauteur), r, x) : r, Pinceau(teinteMasque));
        }
        else
        {
            if (!EnContraste(s) && s.Voile is { } voile && Degrade(voile, r, z) is { } efface) { dc.PushOpacityMask(efface); Fonds(dc, s, r, x, forme); dc.Pop(); }
            else Fonds(dc, s, r, x, forme);
        }
        // Une image de fond SVG : par-dessus la couleur, sous le contenu, avec ses propres couleurs.
        if (s.IconeFond is { } fi && fi < IconesDessinees.Masques.Length)
        {
            var icone = IconesDessinees.Masques[fi];
            var cadre = s.PlaceIcone is { } place ? Cadre(place, new Size(icone.Largeur, icone.Hauteur), r, x) : r;
            dc.PushClip(forme);
            var trait = EnContraste(s) ? Pinceau(SystemColors.WindowTextColor) : s.Pinceau;
            if (s.PlaceIcone?.Repete is { } rp) DegradesEtendusDessin.PeindreTuiles(dc, r, cadre, rp, tuile => icone.Peindre(dc, tuile, trait));
            else icone.Peindre(dc, cadre, trait);
            dc.Pop();
        }
    }

    public static void Peindre(DrawingContext dc, StyleDessine s, Rect r, double pixels, bool ombres)
    {
        if (r.Width <= 0 || r.Height <= 0) return;
        var x = Dessin.Contexte;
        var z = x.Z;
        if (ombres) Ombres(dc, s, r, z);
        var forme = Forme(r, s.Coins, z);
        if (!s.DecoupeTexte) PeindreFonds(dc, s, r, x, forme);
        OmbresDedans(dc, s, r, z);
        Bords(dc, s, r, z, pixels, forme);
    }

    private static void Fonds(DrawingContext dc, StyleDessine s, Rect r, ContexteDessin x, Geometry forme)
    {
        if (EnContraste(s))
        {
            var couleur = s.Fonds.FirstOrDefault(f => f.C is { A: > 0 })?.C;
            if (couleur is { } cf) dc.DrawGeometry(Pinceau(FondContraste(cf)), null, forme);
            else if (s.Fonds.Any(f => f.Lineaire is not null || f.Radial is not null)) dc.DrawGeometry(Pinceau(SystemColors.WindowColor), null, forme);
            foreach (var f in s.Fonds)
                if (f.Image is { } i && Photo(i.N) is { } photo)
                {
                    dc.PushClip(forme);
                    dc.DrawImage(photo, Cadre(i, new Size(photo.PixelWidth, photo.PixelHeight), r, x));
                    dc.Pop();
                }
            return;
        }
        foreach (var f in s.Fonds)
        {
            if (f.C is { } c) { if (c.A > 0) dc.DrawGeometry(Pinceau(c), null, forme); }
            else if (f.Lineaire is not null || f.Radial is not null || f.Conique is not null)
            {
                var place = f.Tuile?.Cadre(r, x) ?? r;
                if (place.Width <= 0 || place.Height <= 0) continue;
                if (f.Tuile is null) { if (Degrade(f, place, x.Z) is { } pinceau) dc.DrawGeometry(pinceau, null, forme); continue; }
                dc.PushClip(forme);
                DegradesEtendusDessin.PeindreTuiles(dc, r, place, f.Tuile.Repete, c => { if (Degrade(f, c, x.Z) is { } p) dc.DrawRectangle(p, null, c); });
                dc.Pop();
            }
            else if (f.Image is { } i && Photo(i.N) is { } photo)
            {
                var cadreImg = Cadre(i, new Size(photo.PixelWidth, photo.PixelHeight), r, x);
                dc.PushClip(forme);
                if (i.Repete is { } rp) DegradesEtendusDessin.PeindreTuiles(dc, r, cadreImg, rp, tuile => dc.DrawImage(photo, tuile));
                else dc.DrawImage(photo, cadreImg);
                dc.Pop();
            }
        }
    }

    /// <summary>Un dégradé dans ce rectangle, comme CSS le décrit : son angle, ou son centre et ses rayons.</summary>
    internal static Brush? Degrade(FondDessin f, Rect r, double z)
    {
        if (DegradesEtendusDessin.Pinceau(f, r, z) is { } etendu) return etendu;
        if (f.Lineaire is { } l)
        {
            var a = f.Angle * Math.PI / 180;
            var longueur = Math.Abs(r.Width * Math.Sin(a)) + Math.Abs(r.Height * Math.Cos(a));
            var (arrets, bout) = Arrets(l, longueur, z);
            var debut = new Point(r.X + r.Width / 2 - Math.Sin(a) * longueur / 2, r.Y + r.Height / 2 + Math.Cos(a) * longueur / 2);
            return new LinearGradientBrush(arrets, debut, new Point(debut.X + Math.Sin(a) * bout, debut.Y - Math.Cos(a) * bout)) { MappingMode = BrushMappingMode.Absolute };
        }
        if (f.Radial is { } p && f.ArretsRadial is { } rayons)
        {
            double cx = r.Width * p[0] / 100 + p[4] * z, cy = r.Height * p[1] / 100 + p[5] * z, rx = Math.Max(0.1, r.Width * p[2] / 100), ry = Math.Max(0.1, r.Height * p[3] / 100);
            // Un cercle : le même rayon partout, jusqu'au coin le plus éloigné.
            if (f.Cercle) rx = ry = Math.Max(0.1, Math.Sqrt(Math.Pow(Math.Max(cx, r.Width - cx), 2) + Math.Pow(Math.Max(cy, r.Height - cy), 2)));
            var (arrets, bout) = Arrets(rayons, rx, z);
            var centre = new Point(r.X + cx, r.Y + cy);
            return new RadialGradientBrush(arrets) { MappingMode = BrushMappingMode.Absolute, Center = centre, GradientOrigin = centre, RadiusX = bout, RadiusY = bout * ry / rx };
        }
        return null;
    }

    /// <summary>Les arrêts sur cette longueur : une part, et des pixels. Un arrêt au-delà du bout allonge le dégradé : on le peint jusqu'à lui.</summary>
    private static (GradientStopCollection, double) Arrets(ArretDessin[] l, double longueur, double z)
    {
        var places = l.Select(a => Math.Max(0, a.P * longueur + a.Q * z)).ToArray();
        var bout = Math.Max(Math.Max(0.1, longueur), places.DefaultIfEmpty(0).Max());
        return (new GradientStopCollection(l.Zip(places, (a, p) => new GradientStop(a.C, p / bout))), bout);
    }

    /// <summary>Un rectangle aux coins en ellipse, dans le sens des aiguilles d'une montre depuis le coin en haut à gauche.</summary>
    private static Geometry Contour(Rect r, Size a, Size b, Size c, Size d)
    {
        var g = new StreamGeometry();
        using (var t = g.Open())
        {
            t.BeginFigure(new Point(r.Left + a.Width, r.Top), true, true);
            void Vers(double x, double y) => t.LineTo(new Point(x, y), false, false);
            void Coin(double x, double y, Size s) { if (s.Width > 0 && s.Height > 0) t.ArcTo(new Point(x, y), s, 0, false, SweepDirection.Clockwise, false, false); else Vers(x, y); }
            Vers(r.Right - b.Width, r.Top); Coin(r.Right, r.Top + b.Height, b);
            Vers(r.Right, r.Bottom - c.Height); Coin(r.Right - c.Width, r.Bottom, c);
            Vers(r.Left + d.Width, r.Bottom); Coin(r.Left, r.Bottom - d.Height, d);
            Vers(r.Left, r.Top + a.Height); Coin(r.Left + a.Width, r.Top, a);
        }
        g.Freeze();
        return g;
    }

    /// <summary>La part d'un côté : du bord de la boîte jusqu'à son milieu, coupée dans chaque coin selon l'épaisseur des deux côtés.</summary>
    private static Geometry PartDuCote(int i, Rect r, double[] e)
    {
        var coins = new[] { r.TopLeft, r.TopRight, r.BottomRight, r.BottomLeft };
        Point Dedans(int n)
        {
            double l = n is 0 or 3 ? e[3] : -e[1], h = n < 2 ? e[0] : -e[2];
            if (l == 0 && h == 0) return coins[n];
            var k = Math.Min(l == 0 ? double.MaxValue : r.Width / 2 / Math.Abs(l), h == 0 ? double.MaxValue : r.Height / 2 / Math.Abs(h));
            return new Point(coins[n].X + l * k, coins[n].Y + h * k);
        }
        var j = (i + 1) % 4;
        var g = new StreamGeometry();
        using (var t = g.Open()) { t.BeginFigure(coins[i], true, true); t.LineTo(coins[j], false, false); t.LineTo(Dedans(j), false, false); t.LineTo(Dedans(i), false, false); }
        g.Freeze();
        return g;
    }

    private static void Bords(DrawingContext dc, StyleDessine s, Rect r, double z, double pixels, Geometry forme)
    {
        // Comme un navigateur : une épaisseur tombe sur un pixel entier, jamais à zéro.
        double Ep(double v) => v <= 0 ? 0 : Math.Max(1, Math.Floor(v * z * pixels + 0.01)) / pixels;
        var e = s.BordsEp.Select(Ep).ToArray();
        if (e.All(v => v == 0)) return;
        var bordsC = EnContraste(s) ? s.BordsC.Select(c => BordContraste(c, s)).ToArray() : s.BordsC;
        if (e.All(v => v == e[0]) && bordsC.All(c => c == bordsC[0]))
        {
            var pen = new Pen(Pinceau(bordsC[0]), e[0]);
            // Comme un navigateur : deux épaisseurs de trait, une de vide ; des ronds, espacés d'autant.
            if (s.Tirets == "t") { pen.DashStyle = new DashStyle(new double[] { 2, 1 }, 0); pen.DashCap = PenLineCap.Flat; }
            else if (s.Tirets == "p") { pen.DashStyle = new DashStyle(new double[] { 0, 2 }, 0); pen.DashCap = PenLineCap.Round; }
            pen.Freeze();
            dc.DrawGeometry(null, pen, Forme(r, s.Coins, z, -e[0] / 2));
            return;
        }
        if (s.Coins.Any(c => c > 0))
        {
            // Des côtés différents autour de coins arrondis : l'anneau entre le bord et le contenu, chaque côté jusqu'au milieu de ses coins.
            var vus = Enumerable.Range(0, 4).Where(i => e[i] > 0).ToArray();
            var dedans = new Rect(r.X + e[3], r.Y + e[0], Math.Max(0, r.Width - e[1] - e[3]), Math.Max(0, r.Height - e[0] - e[2]));
            var cotes = new[] { (3, 0), (1, 0), (1, 2), (3, 2) };
            // Entre deux côtés sans bord, le dehors et le dedans se confondent : un coin droit n'y laisse pas de filet.
            var c = Reduits(r, s.Coins, z).Select((v, i) => e[cotes[i].Item1] > 0 || e[cotes[i].Item2] > 0 ? v : 0).ToArray();
            Size Dehors(int i) => new(c[i], c[i]);
            Size Coin(int i) => new(Math.Max(0, c[i] - e[cotes[i].Item1]), Math.Max(0, c[i] - e[cotes[i].Item2]));
            var anneau = new CombinedGeometry(GeometryCombineMode.Exclude, Contour(r, Dehors(0), Dehors(1), Dehors(2), Dehors(3)), Contour(dedans, Coin(0), Coin(1), Coin(2), Coin(3)));
            anneau.Freeze();
            if (vus.All(i => bordsC[i] == bordsC[vus[0]])) { if (bordsC[vus[0]].A > 0) dc.DrawGeometry(Pinceau(bordsC[vus[0]]), null, anneau); return; }
            foreach (var i in vus.Where(i => bordsC[i].A > 0)) { dc.PushClip(PartDuCote(i, r, e)); dc.DrawGeometry(Pinceau(bordsC[i]), null, anneau); dc.Pop(); }
            return;
        }
        dc.PushClip(forme);
        void Cote(int i, Rect cote) { if (e[i] > 0 && bordsC[i].A > 0) dc.DrawRectangle(Pinceau(bordsC[i]), null, cote); }
        Cote(0, new Rect(r.X, r.Y, r.Width, e[0]));
        Cote(1, new Rect(r.Right - e[1], r.Y, e[1], r.Height));
        Cote(2, new Rect(r.X, r.Bottom - e[2], r.Width, e[2]));
        Cote(3, new Rect(r.X, r.Y, e[3], r.Height));
        dc.Pop();
    }

    /// <summary>La place d'une image de fond, comme « background-size » et « background-position » la décrivent.</summary>
    private static Rect Cadre(ImageFondDessin i, Size image, Rect r, ContexteDessin x)
    {
        if (image.Width <= 0 || image.Height <= 0) return Rect.Empty;
        var rapport = image.Width / image.Height;
        double l = image.Width * x.Z, h = image.Height * x.Z;
        if (i.S is "cover" or "contain")
        {
            double a = r.Width / image.Width, b = r.Height / image.Height, k = i.S == "cover" ? Math.Max(a, b) : Math.Min(a, b);
            (l, h) = (image.Width * k, image.Height * k);
        }
        else if (i.W?.En(r.Width, x) is { } lw) (l, h) = (lw, i.H?.En(r.Height, x) ?? lw / rapport);
        else if (i.H?.En(r.Height, x) is { } lh) (l, h) = (lh * rapport, lh);
        return new Rect(r.X + (i.X.En(r.Width - l, x) ?? 0), r.Y + (i.Y.En(r.Height - h, x) ?? 0), l, h);
    }

    private static readonly Dictionary<string, BitmapSource?> photos = new();
    private static BitmapSource? Photo(string nom)
    {
        if (photos.TryGetValue(nom, out var lue)) return lue;
        try { lue = ImagesHumalis.Ouvrir(new Uri("pack://application:,,,/Ressources/" + nom)); lue.Freeze(); }
        catch (Exception) { lue = null; }
        return photos[nom] = lue;
    }
}

/// <summary>Un dessin du projet (un SVG lu à la compilation) : ses tracés, dans leurs unités.</summary>
public sealed class IconeDessin
{
    /// <summary>Une image d'une animation, puis une animation CSS : durée et délai en secondes, boucles (0 : sans fin).</summary>
    private sealed record ImageAnimee(double P, double? Decalage, double? Opacite, double[]? Echelle, double Rotation, double[] Translation, double[]? Courbe);
    private sealed record Animation(double Duree, double Delai, double Boucles, string? Sens, double[]? Courbe, double[] Origine, ImageAnimee[] Images);
    private sealed record Trace(Geometry Forme, JsonElement? Remplissage, JsonElement? Trait, double Opacite, double Flou, Geometry[] Coupes, double[]? Echelle, double? Rotation, double[]? Translation, double? Decalage, Animation? Anim);
    public double Largeur { get; private init; }
    public double Hauteur { get; private init; }
    private string? cadrage;
    private double[] range = { 0.5, 0.5 };
    private List<Trace> traces = new();
    /// <summary>Ses tracés quand la personne demande moins d'animations, s'ils changent.</summary>
    private List<Trace>? reduits;
    /// <summary>Vrai si un de ses tracés a des @keyframes.</summary>
    public bool Anime => traces.Any(t => t.Anim is not null);
    /// <summary>Vrai quand toutes ses animations sont finies, à cet instant.</summary>
    public bool Finie(double t) => traces.All(x => x.Anim is not { } a || a.Boucles > 0 && t >= a.Delai + a.Duree * a.Boucles);

    public static IconeDessin Lire(string json)
    {
        var j = JsonDocument.Parse(json).RootElement;
        double[]? Nombres(JsonElement e, string nom) => e.TryGetProperty(nom, out var v) ? v.EnumerateArray().Select(n => n.GetDouble()).ToArray() : null;
        List<Trace> Traces(JsonElement l) => l.EnumerateArray().Select(t => new Trace(
            Chemin(t.GetProperty("commandes").GetString()!, Nombres(t, "valeurs")!), t.TryGetProperty("remplissage", out var r) ? r : null, t.TryGetProperty("trait", out var s) ? s : null,
            MesureDessin.Nombre(t, "op") ?? 1, MesureDessin.Nombre(t, "flou") ?? 0,
            t.TryGetProperty("coupes", out var cs) ? cs.EnumerateArray().Select(c => Chemin(c.GetProperty("commandes").GetString()!, Nombres(c, "valeurs")!)).ToArray() : Array.Empty<Geometry>(),
            Nombres(t, "echelle"), MesureDessin.Nombre(t, "rotation"), Nombres(t, "translation"), t.TryGetProperty("trait", out var st) ? MesureDessin.Nombre(st, "decalage") : null,
            t.TryGetProperty("anim", out var a) ? new Animation(MesureDessin.Nombre(a, "duree") ?? 0, MesureDessin.Nombre(a, "delai") ?? 0, MesureDessin.Nombre(a, "boucles") ?? 1, Mot(a, "sens"), Nombres(a, "courbe"), Nombres(a, "origine") ?? new double[2],
                a.GetProperty("images").EnumerateArray().Select(i => new ImageAnimee(MesureDessin.Nombre(i, "p") ?? 0, MesureDessin.Nombre(i, "decalage"), MesureDessin.Nombre(i, "opacite"), Nombres(i, "echelle"), MesureDessin.Nombre(i, "rotation") ?? 0, Nombres(i, "translation") ?? new double[2], Nombres(i, "courbe"))).ToArray()) : null)).ToList();
        return new IconeDessin
        {
            Largeur = j.GetProperty("largeur").GetDouble(), Hauteur = j.GetProperty("hauteur").GetDouble(),
            cadrage = j.TryGetProperty("cadrage", out var c) ? c.GetString() : null, range = Nombres(j, "alignement") ?? new[] { 0.5, 0.5 },
            traces = Traces(j.GetProperty("traces")), reduits = j.TryGetProperty("reduit", out var re) ? Traces(re) : null,
        };
    }

    private static Matrix Matrice(Trace t, double[] s, double r, double[] d)
    {
        var o = t.Anim?.Origine ?? new double[2];
        var m = new Matrix();
        m.Translate(-o[0], -o[1]); m.Scale(s[0], s[1]); m.Rotate(r); m.Translate(d[0] + o[0], d[1] + o[1]);
        return m;
    }

    /// <summary>Ses valeurs à cet instant (secondes depuis l'apparition), comme un navigateur joue ses @keyframes ; sans instant : au repos.</summary>
    private static (double? Decalage, double Op, Matrix? Forme) Etat(Trace t, double? instant)
    {
        var arret = (S: t.Echelle ?? new[] { 1.0, 1.0 }, R: t.Rotation ?? 0, D: t.Translation ?? new double[2]);
        Matrix? fixe = t.Echelle is not null || t.Rotation is not null || t.Translation is not null ? Matrice(t, arret.S, arret.R, arret.D) : null;
        if (t.Anim is not { Duree: > 0 } a || instant is not { } quand) return (t.Decalage, t.Opacite, fixe);
        var x = (quand - a.Delai) / a.Duree;
        if (x < 0 || a.Boucles > 0 && x >= a.Boucles) return (t.Decalage, t.Opacite, fixe);
        var tour = Math.Floor(x);
        var impair = (long)tour % 2 == 1;
        var p = x - tour;
        if (a.Sens == "reverse" || a.Sens == "alternate" && impair || a.Sens == "alternate-reverse" && !impair) p = 1 - p;
        T Valeur<T>(Func<ImageAnimee, (bool Dit, T V)> lire, T repos, Func<T, T, double, T> melange)
        {
            var images = a.Images.Select(im => (im.P, Lu: lire(im), C: im.Courbe ?? a.Courbe)).Where(i => i.Lu.Dit).Select(i => (i.P, i.Lu.V, i.C)).ToList();
            if (images.Count == 0) return repos;
            if (images[0].P > 0) images.Insert(0, (0, repos, a.Courbe));
            if (images[^1].P < 1) images.Add((1, repos, a.Courbe));
            var i = 0;
            while (i + 2 < images.Count && p >= images[i + 1].P) i++;
            var (p0, v0, c) = images[i];
            var (p1, v1, _) = images[i + 1];
            return melange(v0, v1, Courbe(c, p1 > p0 ? Math.Clamp((p - p0) / (p1 - p0), 0, 1) : 1));
        }
        double Ligne(double de, double vers, double u) => de + (vers - de) * u;
        var tirets = t.Decalage is not null || a.Images.Any(i => i.Decalage is not null) ? Valeur(i => (i.Decalage is not null, i.Decalage ?? 0), t.Decalage ?? 0, Ligne) : (double?)null;
        if (a.Images.Any(i => i.Echelle is not null))
        {
            var f = Valeur(i => (i.Echelle is not null, (S: i.Echelle ?? arret.S, R: i.Rotation, D: i.Translation)), arret,
                (d, v, u) => (new[] { Ligne(d.S[0], v.S[0], u), Ligne(d.S[1], v.S[1], u) }, Ligne(d.R, v.R, u), new[] { Ligne(d.D[0], v.D[0], u), Ligne(d.D[1], v.D[1], u) }));
            fixe = Matrice(t, f.S, f.R, f.D);
        }
        return (tirets, Valeur(i => (i.Opacite is not null, i.Opacite ?? 0), t.Opacite, Ligne), fixe);
    }

    /// <summary>Une courbe de temps CSS (« cubic-bezier ») : la part du chemin parcourue à la part u du temps.</summary>
    private static double Courbe(double[]? c, double u)
    {
        if (c is not { Length: 4 }) return u;
        double B(double t, double x1, double x2) => 3 * (1 - t) * (1 - t) * t * x1 + 3 * (1 - t) * t * t * x2 + t * t * t;
        double de = 0, a = 1, k = u;
        for (var i = 0; i < 24; i++) { k = (de + a) / 2; if (B(k, c[0], c[2]) < u) de = k; else a = k; }
        return B(k, c[1], c[3]);
    }

    private static Geometry Chemin(string commandes, double[] v)
    {
        var i = 0;
        Point P() { i += 2; return new Point(v[i - 2], v[i - 1]); }
        var g = new PathGeometry { FillRule = FillRule.Nonzero };
        PathFigure? f = null;
        foreach (var c in commandes)
            switch (c)
            {
                case 'M': g.Figures.Add(f = new PathFigure { StartPoint = P() }); break;
                case 'L': f!.Segments.Add(new LineSegment(P(), true)); break;
                case 'C': f!.Segments.Add(new BezierSegment(P(), P(), P(), true)); break;
                default:
                    f!.IsClosed = true;
                    var depart = f.StartPoint;
                    g.Figures.Add(f = new PathFigure { StartPoint = depart });
                    break;
            }
        g.Freeze();
        return g;
    }

    /// <summary>Peint dans ce cadre, à la couleur du texte là où le SVG dit « currentColor ».</summary>
    public void Peindre(DrawingContext dc, Rect r, Brush encre, double? instant = null)
    {
        if (r.IsEmpty || r.Width <= 0 || r.Height <= 0) return;
        double x = r.Width / Largeur, y = r.Height / Hauteur, e = cadrage == "couvre" ? Math.Max(x, y) : Math.Min(x, y);
        var etire = cadrage == "etire";
        double ex = etire ? x : e, ey = etire ? y : e, dx = etire ? 0 : (r.Width - Largeur * e) * range[0], dy = etire ? 0 : (r.Height - Hauteur * e) * range[1];
        dc.PushClip(new RectangleGeometry(r));
        dc.PushTransform(new MatrixTransform(ex, 0, 0, ey, r.X + dx, r.Y + dy));
        foreach (var t in !SystemParameters.ClientAreaAnimation && reduits is not null ? reduits : traces)
        {
            var (decalage, op, transforme) = Etat(t, instant);
            if (op <= 0) continue;
            Brush? plein = null;
            Pen? trait = null;
            if (t.Remplissage is { } p) plein = Couleur(p, encre, op);
            if (t.Trait is { } s)
            {
                var k = s.TryGetProperty("fixe", out var fixe) && fixe.ValueKind == JsonValueKind.True ? 1 / Math.Max(0.001, Math.Min(ex, ey)) : 1;
                var epaisseur = s.GetProperty("epaisseur").GetDouble() * k;
                var bout = Mot(s, "bout") switch { "butt" => PenLineCap.Flat, "square" => PenLineCap.Square, _ => PenLineCap.Round };
                trait = new Pen(Couleur(s, encre, op), epaisseur) { StartLineCap = bout, EndLineCap = bout, DashCap = bout, LineJoin = Mot(s, "jointure") switch { "miter" => PenLineJoin.Miter, "bevel" => PenLineJoin.Bevel, _ => PenLineJoin.Round } };
                if (s.TryGetProperty("tirets", out var tirets) && epaisseur > 0) trait.DashStyle = new DashStyle(tirets.EnumerateArray().Select(n => n.GetDouble() * k / epaisseur), (decalage ?? 0) * k / epaisseur);
            }
            var forme = t.Forme;
            if (transforme is { } m) { forme = forme.Clone(); forme.Transform = new MatrixTransform(m); }
            foreach (var coupe in t.Coupes) dc.PushClip(coupe);
            if (t.Flou > 0) Flouter(dc, forme, plein, trait, t.Flou, Math.Min(ex, ey));
            else dc.DrawGeometry(plein, trait, forme);
            foreach (var _ in t.Coupes) dc.Pop();
        }
        dc.Pop();
        dc.Pop();
    }

    /// <summary>« feGaussianBlur » : WPF ne floute qu'un élément entier, la forme passe donc par une image, à la finesse de l'écran.</summary>
    private static void Flouter(DrawingContext dc, Geometry forme, Brush? plein, Pen? trait, double flou, double echelle)
    {
        var place = forme.GetRenderBounds(trait);
        if (place.IsEmpty) return;
        place.Inflate(flou * 3, flou * 3);
        // Deux points par point de l'écran au plus : un très grand dessin garde une image raisonnable.
        var k = Math.Min(echelle * 2, 1600 / Math.Max(1, Math.Max(place.Width, place.Height)));
        var (l, h) = ((int)Math.Ceiling(place.Width * k), (int)Math.Ceiling(place.Height * k));
        if (l <= 0 || h <= 0) return;
        var vue = new DrawingVisual { Effect = new System.Windows.Media.Effects.BlurEffect { Radius = Math.Max(0.1, flou * k * 2.5), KernelType = System.Windows.Media.Effects.KernelType.Gaussian, RenderingBias = System.Windows.Media.Effects.RenderingBias.Quality } };
        using (var toile = vue.RenderOpen())
        {
            toile.PushTransform(new MatrixTransform(k, 0, 0, k, -place.X * k, -place.Y * k));
            toile.DrawGeometry(plein, trait, forme);
            toile.Pop();
        }
        var image = new RenderTargetBitmap(l, h, 96, 96, PixelFormats.Pbgra32);
        image.Render(vue);
        image.Freeze();
        dc.DrawImage(image, place);
    }

    private static string? Mot(JsonElement j, string nom) => j.TryGetProperty(nom, out var v) ? v.GetString() : null;
    private static Color Teinte(JsonElement c) { byte O(int i) => (byte)Math.Clamp(Math.Round(c[i].GetDouble() * 255), 0, 255); return Color.FromArgb(O(3), O(0), O(1), O(2)); }

    private static Brush Couleur(JsonElement j, Brush encre, double opacite)
    {
        Brush b;
        GradientStopCollection Arrets(JsonElement d) => new(d.GetProperty("arrets").EnumerateArray().Select(a => new GradientStop(Teinte(a.GetProperty("c")), a.GetProperty("p").GetDouble())));
        Point P(JsonElement d, string nom) => new(d.GetProperty(nom)[0].GetDouble(), d.GetProperty(nom)[1].GetDouble());
        if (j.TryGetProperty("degrade", out var l)) b = new LinearGradientBrush(Arrets(l), P(l, "de"), P(l, "a"));
        else if (j.TryGetProperty("radial", out var r))
        {
            var centre = new Point(r.GetProperty("cx").GetDouble(), r.GetProperty("cy").GetDouble());
            var rayon = r.GetProperty("r").GetDouble();
            b = new RadialGradientBrush(Arrets(r)) { Center = centre, GradientOrigin = new Point(MesureDessin.Nombre(r, "fx") ?? centre.X, MesureDessin.Nombre(r, "fy") ?? centre.Y), RadiusX = rayon, RadiusY = rayon };
        }
        else b = j.TryGetProperty("couleur", out var c) ? new SolidColorBrush(Teinte(c)) : encre.Clone();
        b.Opacity *= opacite * j.GetProperty("opacite").GetDouble();
        b.Freeze();
        return b;
    }
}

/// <summary>Un dessin du projet, ou l'icône de Windows du même nom, dans toute sa place.</summary>
public sealed class IconeTracee : FrameworkElement
{
    private string nom = "";
    private Brush encre = Brushes.Black;
    public IconeTracee()
    {
        AutomationProperties.SetName(this, "");
        IsHitTestVisible = false;
        Loaded += (_, _) => Jouer();
        Unloaded += (_, _) => { if (image is not null) { CompositionTarget.Rendering -= image; image = null; } };
    }
    public void Regler(string nom, Brush encre)
    {
        var avant = this.nom;
        (this.nom, this.encre) = (nom, encre);
        if (nom != avant) Jouer();
        InvalidateVisual();
    }

    // Un dessin animé se rejoue depuis son apparition, tant qu'il est à l'écran ; « Effets d'animation » coupé dans Windows : il reste au repos.
    private readonly System.Diagnostics.Stopwatch depuis = new();
    private EventHandler? image;
    private void Jouer()
    {
        if (image is not null) { CompositionTarget.Rendering -= image; image = null; }
        depuis.Reset();
        if (!IsLoaded || !SystemParameters.ClientAreaAnimation || !IconesDessinees.Table.TryGetValue(nom, out var dessin) || !dessin.Anime) return;
        depuis.Start();
        image = (_, _) =>
        {
            if (!IsVisible) return;
            InvalidateVisual();
            if (dessin.Finie(depuis.Elapsed.TotalSeconds)) { CompositionTarget.Rendering -= image; image = null; }
        };
        CompositionTarget.Rendering += image;
    }

    protected override void OnRender(DrawingContext dc)
    {
        var place = new Rect(RenderSize);
        var teinte = SystemParameters.HighContrast ? PeintreDessin.PinceauTexteContraste(StyleDessine.Racine, this) : encre;
        if (IconesDessinees.Table.TryGetValue(nom, out var dessin)) { dessin.Peindre(dc, place, teinte, depuis.IsRunning ? depuis.Elapsed.TotalSeconds : null); return; }
        var cote = Math.Min(place.Width, place.Height);
        if (cote <= 0) return;
        if (IconesDessinees.Site.TryGetValue(nom, out var svg))
        {
            dc.PushTransform(new TranslateTransform((place.Width - cote) / 2, (place.Height - cote) / 2));
            Svg.Tracer(dc, svg, teinte, cote);
            dc.Pop();
            return;
        }
        var glyphe = new FormattedText(Icones.Glyphe(nom), CultureInfo.InvariantCulture, FlowDirection.LeftToRight, new Typeface(Icones.Police, FontStyles.Normal, FontWeights.Normal, FontStretches.Normal), cote, teinte, VisualTreeHelper.GetDpi(this).PixelsPerDip);
        dc.DrawText(glyphe, new Point((place.Width - glyphe.Width) / 2, (place.Height - glyphe.Height) / 2));
    }
}

/// <summary>La case d'un « champ … avec case » : un carré, plein et coché dans la couleur « accent-color ».</summary>
public sealed class CaseTracee : FrameworkElement
{
    private static readonly Brush FondDecocheSombre = StyleDessine.Geler(new SolidColorBrush(Color.FromRgb(0x2B, 0x2B, 0x2B)));
    private static readonly Pen BordDecocheClair = GelerPlume(Color.FromRgb(0x76, 0x76, 0x76));
    private static readonly Pen BordDecocheSombre = GelerPlume(Color.FromRgb(0x8E, 0x8E, 0x93));
    private static Pen GelerPlume(Color c) { var p = new Pen(StyleDessine.Geler(new SolidColorBrush(c)), 1); p.Freeze(); return p; }

    private StyleDessine style = StyleDessine.Racine;
    private bool cochee, sombre;
    public void Regler(StyleDessine? s, bool cochee, bool sombre) { style = s ?? style; this.cochee = cochee; this.sombre = sombre; InvalidateVisual(); }

    protected override void OnRender(DrawingContext dc)
    {
        var cote = Math.Min(ActualWidth, ActualHeight);
        if (cote <= 2) return;
        var r = new Rect((ActualWidth - cote) / 2 + 0.5, (ActualHeight - cote) / 2 + 0.5, cote - 1, cote - 1);
        if (PeintreDessin.EnContraste(style))
        {
            if (!cochee)
            {
                dc.DrawRoundedRectangle(StyleDessine.Geler(new SolidColorBrush(SystemColors.WindowColor)), new Pen(StyleDessine.Geler(new SolidColorBrush(SystemColors.ControlTextColor)), 1.5), r, 2, 2);
                return;
            }
            dc.DrawRoundedRectangle(StyleDessine.Geler(new SolidColorBrush(SystemColors.HighlightColor)), new Pen(StyleDessine.Geler(new SolidColorBrush(SystemColors.HighlightColor)), 1), r, 2, 2);
            var penContraste = new Pen(StyleDessine.Geler(new SolidColorBrush(SystemColors.HighlightTextColor)), cote / 7) { StartLineCap = PenLineCap.Round, EndLineCap = PenLineCap.Round };
            Point Pc(double x, double y) => new(r.X + x * r.Width, r.Y + y * r.Height);
            dc.DrawLine(penContraste, Pc(0.22, 0.52), Pc(0.42, 0.72));
            dc.DrawLine(penContraste, Pc(0.42, 0.72), Pc(0.78, 0.30));
            return;
        }
        var accent = StyleDessine.Geler(new SolidColorBrush(style.Accent ?? Color.FromRgb(0x00, 0x75, 0xFF)));
        if (!cochee)
        {
            var fond = style.Fonds.FirstOrDefault()?.C is { A: > 0 } cf ? StyleDessine.Geler(new SolidColorBrush(cf)) : sombre ? FondDecocheSombre : Brushes.White;
            dc.DrawRoundedRectangle(fond, sombre ? BordDecocheSombre : BordDecocheClair, r, 2, 2);
            return;
        }
        dc.DrawRoundedRectangle(accent, null, r, 2, 2);
        var c = accent.Color;
        var clair = (0.2126 * c.R + 0.7152 * c.G + 0.0722 * c.B) / 255 > 0.6;
        var pen = new Pen(clair ? Brushes.Black : Brushes.White, cote / 7) { StartLineCap = PenLineCap.Round, EndLineCap = PenLineCap.Round };
        Point P(double x, double y) => new(r.X + x * r.Width, r.Y + y * r.Height);
        dc.DrawLine(pen, P(0.22, 0.52), P(0.42, 0.72));
        dc.DrawLine(pen, P(0.42, 0.72), P(0.78, 0.30));
    }
}

/// <summary>L'anneau d'un « chargement » : un quart coloré, sur une piste grise.</summary>
public sealed class AnneauTrace : FrameworkElement
{
    private static readonly Brush Piste = StyleDessine.Geler(new SolidColorBrush(Color.FromArgb(89, 138, 138, 143)));
    private readonly RotateTransform tour = new();
    private StyleDessine style = StyleDessine.Racine;

    public AnneauTrace(Func<StyleDessine> style)
    {
        AutomationProperties.SetName(this, "");
        RenderTransformOrigin = new Point(0.5, 0.5);
        RenderTransform = tour;
        new Effet(() => { this.style = style(); InvalidateMeasure(); InvalidateVisual(); });
        Loaded += (_, _) =>
        {
            if (!SystemParameters.ClientAreaAnimation) return;
            tour.BeginAnimation(RotateTransform.AngleProperty, new System.Windows.Media.Animation.DoubleAnimation(0, 360, new Duration(TimeSpan.FromSeconds(0.8))) { RepeatBehavior = System.Windows.Media.Animation.RepeatBehavior.Forever });
        };
        Unloaded += (_, _) => tour.BeginAnimation(RotateTransform.AngleProperty, null);
    }

    private double Cote => 1.25 * style.Taille * Dessin.Contexte.Z * Dessin.EchelleTexte;
    protected override Size MeasureOverride(Size dispo) => new(Cote, Cote);
    protected override void OnRender(DrawingContext dc)
    {
        var epais = Cote * 0.16;
        var r = (Cote - epais) / 2;
        var c = new Point(ActualWidth / 2, ActualHeight / 2);
        var contraste = PeintreDessin.EnContraste(style);
        dc.DrawEllipse(null, new Pen(contraste ? StyleDessine.Geler(new SolidColorBrush(SystemColors.GrayTextColor)) : Piste, epais), c, r, r);
        Point Sur(double degres) => new(c.X + r * Math.Cos(degres * Math.PI / 180), c.Y + r * Math.Sin(degres * Math.PI / 180));
        var quart = new PathGeometry(new[] { new PathFigure(Sur(-135), new PathSegment[] { new ArcSegment(Sur(-45), new Size(r, r), 0, false, SweepDirection.Clockwise, true) }, false) });
        dc.DrawGeometry(null, new Pen(contraste ? StyleDessine.Geler(new SolidColorBrush(SystemColors.HighlightColor)) : style.Pinceau, epais), quart);
    }
}

/// <summary>L'interrupteur du système Windows (« avec interrupteur », ou « appearance: auto » sur un bouton « enfonce »).</summary>
public sealed class GlissiereTracee : FrameworkElement
{
    private static readonly Brush PisteSombre = StyleDessine.Geler(new SolidColorBrush(Color.FromRgb(0x2B, 0x2B, 0x2B)));
    private static readonly Brush PisteClaire = StyleDessine.Geler(new SolidColorBrush(Color.FromRgb(0xF3, 0xF3, 0xF3)));
    private static readonly Brush RondSombre = StyleDessine.Geler(new SolidColorBrush(Color.FromRgb(0xD4, 0xD4, 0xD8)));
    private static readonly Brush RondClair = StyleDessine.Geler(new SolidColorBrush(Color.FromRgb(0x5A, 0x5A, 0x5E)));
    private static readonly Pen BordSombre = GelerPlume(Color.FromRgb(0x9E, 0x9E, 0x9E));
    private static readonly Pen BordClair = GelerPlume(Color.FromRgb(0x76, 0x76, 0x76));
    private static Pen GelerPlume(Color c) { var p = new Pen(StyleDessine.Geler(new SolidColorBrush(c)), 1); p.Freeze(); return p; }

    private StyleDessine style = StyleDessine.Racine;
    private bool allume, sombre;
    public void Regler(StyleDessine? s, bool allume, bool sombre) { style = s ?? style; this.allume = allume; this.sombre = sombre; InvalidateVisual(); }

    protected override Size MeasureOverride(Size dispo)
    {
        var z = Dessin.Contexte.Z;
        return new Size(Math.Min(40 * z, dispo.Width), Math.Min(20 * z, dispo.Height));
    }

    protected override void OnRender(DrawingContext dc)
    {
        var z = Dessin.Contexte.Z;
        var l = ActualWidth > 2 ? ActualWidth : 40 * z;
        var h = ActualHeight > 2 ? ActualHeight : 20 * z;
        if (l <= 4 || h <= 4) return;
        var r = new Rect(0.5, 0.5, l - 1, h - 1);
        var rayon = r.Height / 2;
        if (PeintreDessin.EnContraste(style))
        {
            var d = Math.Max(2, h * 0.6);
            var marge = (h - d) / 2;
            var bord = new Pen(StyleDessine.Geler(new SolidColorBrush(SystemColors.ControlTextColor)), 1.5);
            if (allume)
            {
                dc.DrawRoundedRectangle(StyleDessine.Geler(new SolidColorBrush(SystemColors.HighlightColor)), bord, r, rayon, rayon);
                dc.DrawEllipse(StyleDessine.Geler(new SolidColorBrush(SystemColors.HighlightTextColor)), null, new Point(l - marge - d / 2, h / 2), d / 2, d / 2);
            }
            else
            {
                dc.DrawRoundedRectangle(StyleDessine.Geler(new SolidColorBrush(SystemColors.WindowColor)), bord, r, rayon, rayon);
                dc.DrawEllipse(StyleDessine.Geler(new SolidColorBrush(SystemColors.ControlTextColor)), null, new Point(marge + d / 2, h / 2), d / 2, d / 2);
            }
            return;
        }
        if (allume)
        {
            var accent = style.Accent is { } ac ? StyleDessine.Geler(new SolidColorBrush(ac)) : Apparence.Accent;
            dc.DrawRoundedRectangle(accent, null, r, rayon, rayon);
            var c = (accent as SolidColorBrush)?.Color ?? Color.FromRgb(0x00, 0x67, 0xC0);
            var clair = (0.2126 * c.R + 0.7152 * c.G + 0.0722 * c.B) / 255 > 0.6;
            var d = Math.Max(2, h * 0.6);
            var marge = (h - d) / 2;
            dc.DrawEllipse(clair ? Brushes.Black : Brushes.White, null, new Point(l - marge - d / 2, h / 2), d / 2, d / 2);
        }
        else
        {
            dc.DrawRoundedRectangle(sombre ? PisteSombre : PisteClaire, sombre ? BordSombre : BordClair, r, rayon, rayon);
            var d = Math.Max(2, h * 0.6);
            var marge = (h - d) / 2;
            dc.DrawEllipse(sombre ? RondSombre : RondClair, null, new Point(marge + d / 2, h / 2), d / 2, d / 2);
        }
    }
}

/// <summary>
/// Un texte, posé comme par un navigateur : la hauteur de ligne du CSS, le texte au milieu de sa ligne, l'espacement des lettres
/// (WPF n'en a pas), et « … » quand la place manque.
/// </summary>
public sealed class TexteDessine : FrameworkElement
{
    private StyleDessine allure = StyleDessine.Racine;
    private string texte = "";
    private readonly Dictionary<double, List<string>> coupes = new();
    private readonly Dictionary<string, double> largeurs = new();

    public StyleDessine Allure { get => allure; set { if (ReferenceEquals(allure, value)) return; allure = value; Choisissable(); Relire(); BoiteDessinee.Changer(this); } }
    public string Texte { get => texte; set { if (texte == value) return; texte = value; Relire(); BoiteDessinee.Changer(this); } }

    internal void Relire() { choix = null; coupes.Clear(); largeurs.Clear(); InvalidateMeasure(); InvalidateVisual(); }

    private double Z => Dessin.Contexte.Z * Dessin.EchelleTexte;
    /// <summary>« capitalize » : la première lettre de chaque mot, sans toucher aux autres.</summary>
    private static string EnCapitale(string texte)
    {
        var debut = true;
        return string.Concat(texte.Select(c => { var lu = debut && char.IsLetter(c) ? char.ToUpper(c, CultureInfo.CurrentCulture) : c; debut = char.IsWhiteSpace(c) || (debut && !char.IsLetterOrDigit(c)); return lu; }));
    }
    private string Lu => allure.Casse switch { "u" => texte.ToUpper(CultureInfo.CurrentCulture), "l" => texte.ToLower(CultureInfo.CurrentCulture), "m" => EnCapitale(texte), _ => texte };

    private static double Naturelle(StyleDessine s) => s.Police.FontFamily.LineSpacing;
    /// <summary>La hauteur d'une ligne (« line-height »), ou celle de la police.</summary>
    public static double HauteurDeLigne(StyleDessine s, double z) => s.HauteurLigne is { } p ? p * z : s.Interligne is { } i ? i * s.Taille * z : Naturelle(s) * s.Taille * z;

    private Brush EncreEffective => PeintreDessin.EnContraste(allure) ? PeintreDessin.PinceauTexteContraste(allure, this) : allure.Pinceau;

    private FormattedText Mettre(string t, Brush? pinceau = null)
    {
        // Une phrase écrite de droite à gauche garde ses signes et ses nombres à leur place.
        if (allure.DeDroite) t = '\u202B' + t + '\u202C';
        var f = new FormattedText(t, CultureInfo.CurrentCulture, FlowDirection.LeftToRight, allure.Police, Math.Max(0.1, allure.Taille * Z), pinceau ?? EncreEffective, VisualTreeHelper.GetDpi(this).PixelsPerDip);
        if (allure.TraitRegle) return f;
        if (allure.Trait == "u") f.SetTextDecorations(TextDecorations.Underline);
        else if (allure.Trait == "b") f.SetTextDecorations(TextDecorations.Strikethrough);
        return f;
    }

    private double Largeur(string t)
    {
        if (t.Length == 0) return 0;
        if (largeurs.TryGetValue(t, out var l)) return l;
        return largeurs[t] = LettreALettre(t) is { } lettres ? lettres.Avances.Sum() : Mettre(t).WidthIncludingTrailingWhitespace;
    }

    /// <summary>« letter-spacing » : les avances de chaque lettre, les mêmes pour mesurer et pour dessiner. Null : WPF pose le texte lui-même.</summary>
    private (GlyphTypeface Police, ushort[] Rangs, double[] Avances)? LettreALettre(string t) => LettreALettre(allure, t, allure.Taille * Z, allure.Espacement * Z);
    internal static (GlyphTypeface Police, ushort[] Rangs, double[] Avances)? LettreALettre(StyleDessine allure, string t, double taille, double ecart)
    {
        if ((ecart == 0 && allure.Trait is null) || t.Length == 0 || !allure.Police.TryGetGlyphTypeface(out var police)) return null;
        if (LettresDessin.Posable(t) is not { } pose) return null;
        t = pose;
        var (signes, largeursDeLettre) = (police.CharacterToGlyphMap, police.AdvanceWidths);
        if (!t.All(c => signes.ContainsKey(c))) return null;
        double Seule(char c) => largeursDeLettre[signes[c]];
        return (police, t.Select(c => signes[c]).ToArray(), LettresDessin.Avances(t, taille, ecart, Seule, (a, b) => Crenage(allure, Seule, a, b)));
    }

    private static readonly Dictionary<(Typeface, char, char), double> crenages = new();

    /// <summary>De combien la police rapproche (ou écarte) deux lettres voisines, pour une taille de 1.</summary>
    private static double Crenage(StyleDessine allure, Func<char, double> seule, char a, char b)
    {
        if (crenages.TryGetValue((allure.Police, a, b), out var lu)) return lu;
        var deux = new FormattedText($"{a}{b}", CultureInfo.InvariantCulture, FlowDirection.LeftToRight, allure.Police, 100, Brushes.Black, 1).WidthIncludingTrailingWhitespace / 100;
        return crenages[(allure.Police, a, b)] = deux - seule(a) - seule(b);
    }

    /// <summary>Le texte coupé en lignes de cette largeur, entre les mots ; un mot plus long que la ligne reste entier, sauf si le CSS le coupe (« overflow-wrap »).</summary>
    private List<string> Couper(double large)
    {
        if (coupes.TryGetValue(large, out var lues)) return lues;
        var lignes = new List<string>();
        foreach (var paragraphe in Lu.Replace("\r", "").Split('\n'))
        {
            if (allure.Gardes) { lignes.AddRange(MotsDessin.Gardees(paragraphe, allure.UneLigne ? double.PositiveInfinity : large, allure.Coupure is not null, Largeur)); continue; }
            var mots = paragraphe.Split(' ', StringSplitOptions.RemoveEmptyEntries);
            if (allure.UneLigne || double.IsInfinity(large)) { lignes.Add(string.Join(" ", mots)); continue; }
            var ligne = "";
            // « text-indent » : la première ligne a moins de place.
            double Place() => large - (lignes.Count == 0 ? allure.Retrait * Z : 0);
            foreach (var morceau in mots.SelectMany(Morceaux))
            {
                var suite = ligne.Length == 0 ? morceau.Texte : ligne + (morceau.Colle ? "" : " ") + morceau.Texte;
                if (ligne.Length > 0 && Largeur(suite) > Place() + 0.05) { lignes.Add(ligne); suite = morceau.Texte; }
                if (suite == morceau.Texte)
                {
                    var tailles = (allure.Coupure is null ? new[] { morceau.Texte } : MotsDessin.Tailler(morceau.Texte, large, Largeur)).ToList();
                    lignes.AddRange(tailles.SkipLast(1));
                    suite = tailles[^1];
                }
                ligne = suite;
            }
            lignes.Add(ligne);
        }
        var limite = allure.UneLigne && allure.Points ? 1 : allure.Lignes ?? int.MaxValue;
        if (lignes.Count > limite)
        {
            lignes = lignes.Take(limite).ToList();
            lignes[^1] = Tronquer(lignes[^1] + " …", large, true);
        }
        else if (allure.Points && allure.UneLigne && lignes.Count > 0) lignes[0] = Tronquer(lignes[0], large, false);
        return coupes[large] = lignes;
    }

    /// <summary>Un mot se coupe aussi après un trait d'union, comme dans un navigateur.</summary>
    private static IEnumerable<(string Texte, bool Colle)> Morceaux(string mot)
    {
        var debut = 0;
        for (var i = 1; i < mot.Length - 1; i++)
        {
            if (mot[i] is not ('-' or '–' or '—') || !char.IsLetterOrDigit(mot[i + 1]) || !char.IsLetter(mot[i - 1])) continue;
            yield return (mot[debut..(i + 1)], debut > 0);
            debut = i + 1;
        }
        yield return (mot[debut..], debut > 0);
    }

    private string Tronquer(string t, double large, bool marque)
    {
        if (double.IsInfinity(large) || (!marque && Largeur(t) <= large + 0.5)) return t;
        var reste = t.TrimEnd('…', ' ');
        while (reste.Length > 0 && Largeur(reste + "…") > large) reste = reste[..^1].TrimEnd();
        return reste + "…";
    }

    /// <summary>La largeur sous laquelle un mot serait coupé ; toute la ligne quand elle ne se coupe pas.</summary>
    public double PlusLongMot => allure.Taille <= 0 ? 0 : allure.Debout ? HauteurDeLigne(allure, Z) : allure.UneLigne ? Couper(double.PositiveInfinity).Select(Largeur).DefaultIfEmpty(0).Max()
        : allure.Coupure == "a" ? Lu.Where(c => !char.IsWhiteSpace(c)).Distinct().Select(c => Largeur(c.ToString())).DefaultIfEmpty(0).Max()
        : Lu.Split(new[] { ' ', '\n', '\r' }, StringSplitOptions.RemoveEmptyEntries).SelectMany(Morceaux).Select(m => Largeur(m.Texte)).DefaultIfEmpty(0).Max();

    /// <summary>« text-wrap: balance » : la plus petite largeur qui garde le même nombre de lignes, jusqu'à six comme dans Chrome.</summary>
    private double Equilibrer(double large)
    {
        if (!allure.Equilibre || allure.UneLigne || double.IsInfinity(large)) return large;
        var lignes = Couper(large).Count;
        if (lignes is < 2 or > 6) return large;
        var (bas, haut) = (Math.Max(PlusLongMot, large / 2), large);
        while (haut - bas > 1) { var milieu = (bas + haut) / 2; if (Couper(milieu).Count > lignes) bas = milieu; else haut = milieu; }
        return Math.Ceiling(haut);
    }

    protected override Size MeasureOverride(Size dispo)
    {
        if (allure.Taille <= 0) return new Size(0, 0);
        // Un texte debout (« writing-mode: vertical-rl ») se mesure couché : sa longueur devient sa hauteur.
        if (allure.Debout) dispo = new Size(dispo.Height, dispo.Width);
        var lignes = Couper(Equilibrer(dispo.Width));
        var large = lignes.Count == 0 ? 0 : lignes.Select((l, r) => Largeur(l) + (r == 0 ? allure.Retrait * Z : 0)).Max();
        // « text-align: justify » : ses lignes vont d'un bord à l'autre.
        if (allure.Ta == "j" && lignes.Count > 1 && !double.IsInfinity(dispo.Width)) large = dispo.Width;
        if (allure.Debout) return new Size(lignes.Count * HauteurDeLigne(allure, Z), Math.Min(Math.Ceiling(large * 100) / 100, dispo.Width));
        // Arrondie au centième supérieur : placé dans sa propre largeur, le texte ne se coupe pas une seconde fois.
        return new Size(Math.Min(Math.Ceiling(large * 100) / 100, dispo.Width), lignes.Count * HauteurDeLigne(allure, Z));
    }

    /// <summary>La ligne de base de la première ligne, depuis le haut.</summary>
    public double LigneDeBase
    {
        get
        {
            var t = allure.Taille * Z;
            return (HauteurDeLigne(allure, Z) - Naturelle(allure) * t) / 2 + allure.Police.FontFamily.Baseline * t;
        }
    }

    private BoiteDessinee? suivie;
    /// <summary>Le dégradé d'un texte découpé couvre toute sa boîte, pas ses lettres seules ; il la suit quand elle change de taille.</summary>
    private Rect CadreDuFond()
    {
        if (VisualTreeHelper.GetParent(this) is not BoiteDessinee boite) return new Rect(0, 0, ActualWidth, ActualHeight);
        if (!ReferenceEquals(suivie, boite)) { suivie = boite; boite.SizeChanged += (_, _) => InvalidateVisual(); }
        if (boite.ActualWidth <= 0 || boite.ActualHeight <= 0) return new Rect(0, 0, ActualWidth, ActualHeight);
        var ici = TranslatePoint(new Point(), boite);
        return new Rect(-ici.X, -ici.Y, boite.ActualWidth, boite.ActualHeight);
    }

    protected override void OnRender(DrawingContext dc)
    {
        if (allure.Taille <= 0) return;
        var haut = HauteurDeLigne(allure, Z);
        var large = allure.Debout ? ActualHeight : ActualWidth;
        var lignes = Couper(large);
        double Depart(string ligne, int rang) => allure.Ta switch { "c" => (large - Largeur(ligne)) / 2, "e" => large - Largeur(ligne), _ => rang == 0 ? allure.Retrait * Z : 0 };
        // La première ligne est à droite, et se lit de haut en bas.
        if (allure.Debout) dc.PushTransform(new MatrixTransform(0, 1, -1, 0, ActualWidth, 0));
        if (choix is { } c)
        {
            var ySel = 0.0;
            for (var r = 0; r < lignes.Count; r++, ySel += haut)
            {
                var ligne = lignes[r];
                if (ligne.Length == 0) continue;
                var x = Depart(ligne, r);
                var (de, a) = Portion(c, r, ligne.Length);
                if (a > de) dc.DrawRectangle(SystemColors.HighlightBrush, null, new Rect(x + Largeur(ligne[..de]), ySel, Largeur(ligne[..a]) - Largeur(ligne[..de]), haut));
            }
        }
        void TracerTout(DrawingContext cible, Brush pinceau)
        {
            var y = 0.0;
            for (var r = 0; r < lignes.Count; r++, y += haut)
            {
                var ligne = lignes[r];
                if (ligne.Length == 0) continue;
                var x = Depart(ligne, r);
                var mots = allure.Ta == "j" && r < lignes.Count - 1 ? ligne.Split(' ', StringSplitOptions.RemoveEmptyEntries) : null;
                if (mots is not { Length: > 1 }) { Ecrire(cible, ligne, x, y + LigneDeBase, pinceau); continue; }
                // « justify » : la place qui reste se partage entre les espaces, sauf sur la dernière ligne.
                var ecart = (large - x - mots.Sum(Largeur)) / (mots.Length - 1);
                foreach (var mot in mots) { Ecrire(cible, mot, x, y + LigneDeBase, pinceau); x += Largeur(mot) + ecart; }
            }
        }
        if (allure.DecoupeTexte && !PeintreDessin.EnContraste(allure) && (allure.Fonds.Length > 0 || allure.IconeFond is not null || allure.Masque is not null))
        {
            DegradesEtendusDessin.PeindreTexteDecoupe(dc, allure, CadreDuFond(), mdc => TracerTout(mdc, Brushes.White));
            if (allure.Encre.A > 0) TracerTout(dc, allure.Pinceau);
        }
        else TracerTout(dc, EncreEffective);
        if (allure.Debout) dc.Pop();
    }

    /// <summary>Ce que chaque lettre occupe à la hauteur du trait : la queue d'un « p », le bas d'une virgule.</summary>
    private static IEnumerable<(double De, double A)> Jambages(GlyphTypeface police, ushort[] rangs, double[] avances, double x, double t, double sous, double epais)
    {
        for (var i = 0; i < rangs.Length; x += avances[i++])
        {
            var lettre = police.GetGlyphOutline(rangs[i], t, t);
            var tour = lettre.Bounds;
            if (tour.IsEmpty || tour.Bottom <= sous) continue;
            var dedans = Geometry.Combine(lettre, new RectangleGeometry(new Rect(tour.Left, sous, tour.Width, epais)), GeometryCombineMode.Intersect, null).Bounds;
            if (!dedans.IsEmpty) yield return (x + dedans.Left, x + dedans.Right);
        }
    }

    /// <summary>Le soulignement (ou la barre) que le CSS règle : couleur, genre, épaisseur, distance.</summary>
    private void TracerTrait(DrawingContext dc, double de, double a, double pied, Brush encre)
    {
        var t = allure.Taille * Z;
        var epais = allure.TraitEpais is { } e ? e * Z : Math.Max(1, t / 16);
        var y = allure.Trait == "b" ? pied - t * 0.3 : pied + (allure.SousLeTexte is { } d ? d * Z : t * 0.12) + epais / 2;
        var teinte = allure.TraitTeinte is { } c && !PeintreDessin.EnContraste(allure) ? StyleDessine.Geler(new SolidColorBrush(c)) : encre;
        var pen = new Pen(teinte, epais);
        if (allure.TraitGenre == "d") (pen.DashStyle, pen.DashCap) = (new DashStyle(new double[] { 3, 2 }, 0), PenLineCap.Flat);
        else if (allure.TraitGenre == "p") (pen.DashStyle, pen.DashCap) = (new DashStyle(new double[] { 0, 2 }, 0), PenLineCap.Round);
        if (allure.TraitGenre == "w")
        {
            var (pas, onde) = (epais * 4, new PathFigure { StartPoint = new Point(de, y) });
            var haut = true;
            for (var x = de; x < a; x += pas, haut = !haut) onde.Segments.Add(new QuadraticBezierSegment(new Point(x + pas / 2, y + (haut ? -pas : pas) * 0.75), new Point(x + pas, y), true));
            dc.PushClip(new RectangleGeometry(new Rect(de, y - pas, Math.Max(0, a - de), pas * 2)));
            dc.DrawGeometry(null, pen, new PathGeometry(new[] { onde }));
            dc.Pop();
            return;
        }
        dc.DrawLine(pen, new Point(de, y), new Point(a, y));
        if (allure.TraitGenre == "l") dc.DrawLine(pen, new Point(de, y + epais * 2), new Point(a, y + epais * 2));
    }

    private void Ecrire(DrawingContext dc, string ligne, double x, double pied, Brush? pinceauForce = null)
    {
        var pinceau = pinceauForce ?? EncreEffective;
        if (allure.TraitRegle) TracerTrait(dc, x, x + Largeur(ligne), pied, pinceau);
        if (LettreALettre(ligne) is { } lettres)
        {
            var (police, rangs, avances) = lettres;
            var t = allure.Taille * Z;
            var ppp = VisualTreeHelper.GetDpi(this).PixelsPerDip;

            dc.DrawGlyphRun(pinceau, new GlyphRun(police, 0, false, t, (float)ppp, rangs, new Point(x, pied), avances, null, null, null, null, null, null));
            var fin = x + avances.Sum();
            if (allure.TraitRegle) return;
            if (allure.Trait == "u")
            {
                var epais = Math.Max(Z, t / 10);
                var sous = LettresDessin.PlaceDuTrait(allure.SousLeTexte, epais / Z) * Z;
                foreach (var (de, a) in LettresDessin.Morceaux(x, fin, Jambages(police, rangs, avances, x, t, sous, epais), epais))
                    dc.DrawRectangle(pinceau, null, new Rect(de, pied + sous, a - de, epais));
            }
            else if (allure.Trait == "b") dc.DrawRectangle(pinceau, null, new Rect(x, pied - Math.Abs(police.StrikethroughPosition) * t, Math.Max(0, fin - x), Math.Max(police.StrikethroughThickness * t, 1 / ppp)));
            return;
        }
        var f = Mettre(ligne, pinceau);
        dc.DrawText(f, new Point(x, pied - f.Baseline));
    }

    protected override HitTestResult HitTestCore(PointHitTestParameters p) => new PointHitTestResult(this, p.HitPoint);

    // ─── « user-select: text » : la souris choisit, Ctrl+C ou le menu copie ───
    /// <summary>La sélection : une ligne et une lettre, au départ et à l'arrivée.</summary>
    private ((int Ligne, int Lettre) De, (int Ligne, int Lettre) A)? choix;
    private bool enChoix;

    private static (int De, int A) Portion(((int Ligne, int Lettre) De, (int Ligne, int Lettre) A) c, int ligne, int longueur)
    {
        var (de, a) = c.De.CompareTo(c.A) <= 0 ? (c.De, c.A) : (c.A, c.De);
        if (ligne < de.Ligne || ligne > a.Ligne) return (0, 0);
        return (Math.Min(longueur, ligne == de.Ligne ? de.Lettre : 0), Math.Min(longueur, ligne == a.Ligne ? a.Lettre : longueur));
    }
    private (int Ligne, int Lettre) Sous(Point p)
    {
        var lignes = Couper(ActualWidth);
        if (lignes.Count == 0) return (0, 0);
        var l = Math.Clamp((int)(p.Y / Math.Max(1, HauteurDeLigne(allure, Z))), 0, lignes.Count - 1);
        var ligne = lignes[l];
        var x = p.X - (allure.Ta switch { "c" => (ActualWidth - Largeur(ligne)) / 2, "e" => ActualWidth - Largeur(ligne), _ => 0 });
        var i = 0;
        while (i < ligne.Length && (Largeur(ligne[..i]) + Largeur(ligne[..(i + 1)])) / 2 < x) i++;
        return (l, i);
    }
    private string Choisi => choix is not { } c ? "" : string.Join(texte.Contains('\n') ? "\n" : " ", Couper(ActualWidth).Select((l, i) => (l, p: Portion(c, i, l.Length), i)).Where(t => t.p.A > t.p.De).Select(t => t.l[t.p.De..t.p.A]));
    private void ToutChoisir() { var l = Couper(ActualWidth); if (l.Count > 0) { choix = ((0, 0), (l.Count - 1, l[^1].Length)); InvalidateVisual(); } }
    private void Copier()
    {
        // Un autre programme peut tenir le presse-papiers un instant : la copie est alors laissée, sans arrêter l'application.
        if (Choisi is { Length: > 0 } t) try { Clipboard.SetText(t); } catch (System.Runtime.InteropServices.ExternalException) { }
    }
    private void Choisissable()
    {
        Focusable = allure.Copiable;
        FocusVisualStyle = null;
        System.Windows.Input.KeyboardNavigation.SetIsTabStop(this, false);
        if (allure.Copiable) { Cursor ??= System.Windows.Input.Cursors.IBeam; ContextMenu ??= Menu(); }
        else { choix = null; ContextMenu = null; ClearValue(CursorProperty); }
    }
    private System.Windows.Controls.ContextMenu Menu()
    {
        var copier = new System.Windows.Controls.MenuItem { Header = "Copier", InputGestureText = "Ctrl+C" };
        var tout = new System.Windows.Controls.MenuItem { Header = "Tout sélectionner", InputGestureText = "Ctrl+A" };
        copier.Click += (_, _) => Copier();
        tout.Click += (_, _) => ToutChoisir();
        var m = new System.Windows.Controls.ContextMenu { Items = { copier, tout } };
        m.Opened += (_, _) => { if (Choisi.Length == 0) ToutChoisir(); };
        return m;
    }
    protected override void OnMouseLeftButtonDown(System.Windows.Input.MouseButtonEventArgs e)
    {
        base.OnMouseLeftButtonDown(e);
        if (!allure.Copiable) return;
        Focus();
        if (e.ClickCount > 1) { ToutChoisir(); e.Handled = true; return; }
        var ici = Sous(e.GetPosition(this));
        choix = (ici, ici);
        enChoix = CaptureMouse();
        e.Handled = true;
        InvalidateVisual();
    }
    protected override void OnMouseMove(System.Windows.Input.MouseEventArgs e)
    {
        base.OnMouseMove(e);
        if (!enChoix || choix is not { } c) return;
        choix = (c.De, Sous(e.GetPosition(this)));
        InvalidateVisual();
    }
    protected override void OnMouseLeftButtonUp(System.Windows.Input.MouseButtonEventArgs e) { base.OnMouseLeftButtonUp(e); if (enChoix) ReleaseMouseCapture(); }
    protected override void OnLostMouseCapture(System.Windows.Input.MouseEventArgs e) { base.OnLostMouseCapture(e); enChoix = false; }
    protected override void OnLostKeyboardFocus(System.Windows.Input.KeyboardFocusChangedEventArgs e)
    {
        base.OnLostKeyboardFocus(e);
        if (choix is null || ContextMenu is { IsOpen: true }) return;
        choix = null;
        InvalidateVisual();
    }
    protected override void OnKeyDown(System.Windows.Input.KeyEventArgs e)
    {
        base.OnKeyDown(e);
        if (!allure.Copiable || System.Windows.Input.Keyboard.Modifiers != System.Windows.Input.ModifierKeys.Control) return;
        if (e.Key == System.Windows.Input.Key.C) { Copier(); e.Handled = true; }
        else if (e.Key == System.Windows.Input.Key.A) { ToutChoisir(); e.Handled = true; }
    }

    protected override AutomationPeer OnCreateAutomationPeer() => new Pair(this);
    private sealed class Pair(TexteDessine t) : FrameworkElementAutomationPeer(t)
    {
        protected override AutomationControlType GetAutomationControlTypeCore() => AutomationControlType.Text;
        protected override string GetNameCore() => AutomationProperties.GetName(Owner) is { Length: > 0 } nom ? nom : t.Texte;
        protected override string GetClassNameCore() => "TextBlock";
    }
}
${EFFETS_DESSIN_CS}`;
