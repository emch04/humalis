/**
 * Les éléments Humalis en WPF : titres, textes, boutons, liens, images, champs, blocs,
 * conditions et listes. Chaque fonction rend un élément déjà relié à ses variables :
 * le code d'une page n'a qu'à les assembler.
 */
export const INTERFACE_CS = String.raw`// Produit par Humalis : les éléments d'une page, en WPF.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.Linq;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Documents;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Effects;
using System.Windows.Media.Imaging;

namespace Humalis;

/// <summary>Le style d'un élément : ses options (« avec fond primaire ») et ses styles nommés, réunis.</summary>
public sealed class StyleHumalis
{
    public Brush? Fond { get; init; }
    public Brush? Couleur { get; init; }
    public double? Taille { get; init; }
    public FontWeight? Graisse { get; init; }
    public FontStyle? Italique { get; init; }
    public FontFamily? Police { get; init; }
    public Thickness? Remplissage { get; init; }
    public Thickness? Marge { get; init; }
    public double? Arrondi { get; init; }
    public Thickness? Bordure { get; init; }
    public Brush? CouleurBordure { get; init; }
    public double? Largeur { get; init; }
    public double? LargeurMax { get; init; }
    public double? LargeurMin { get; init; }
    public double? Hauteur { get; init; }
    public double? HauteurMin { get; init; }
    public double? HauteurMax { get; init; }
    public TextAlignment? Alignement { get; init; }
    public HorizontalAlignment? Position { get; init; }
    public double? Ecart { get; init; }
    public double? Opacite { get; init; }
    public double? Interligne { get; init; }
    public bool? Majuscules { get; init; }
    /// <summary>« text-decoration » : souligné, ou rien (un lien).</summary>
    public bool? Souligne { get; init; }
    /// <summary>« accent-color » : la part remplie d'une progression, la coche d'une case.</summary>
    public Brush? Accent { get; init; }
    public DropShadowEffect? Ombre { get; init; }
    public bool Pleine { get; init; }

    /// <summary>Les styles dans l'ordre : le dernier écrit l'emporte, propriété par propriété.</summary>
    public static StyleHumalis? Fondre(IEnumerable<StyleHumalis?> styles)
    {
        StyleHumalis? r = null;
        foreach (var s in styles)
        {
            if (s is null) continue;
            if (r is null) { r = s; continue; }
            r = new StyleHumalis
            {
                Fond = s.Fond ?? r.Fond, Couleur = s.Couleur ?? r.Couleur, Taille = s.Taille ?? r.Taille, Graisse = s.Graisse ?? r.Graisse,
                Italique = s.Italique ?? r.Italique, Police = s.Police ?? r.Police, Remplissage = s.Remplissage ?? r.Remplissage, Marge = s.Marge ?? r.Marge,
                Arrondi = s.Arrondi ?? r.Arrondi, Bordure = s.Bordure ?? r.Bordure, CouleurBordure = s.CouleurBordure ?? r.CouleurBordure,
                Largeur = s.Largeur ?? r.Largeur, LargeurMax = s.LargeurMax ?? r.LargeurMax, LargeurMin = s.LargeurMin ?? r.LargeurMin,
                Hauteur = s.Hauteur ?? r.Hauteur, HauteurMin = s.HauteurMin ?? r.HauteurMin, HauteurMax = s.HauteurMax ?? r.HauteurMax,
                Alignement = s.Alignement ?? r.Alignement, Position = s.Position ?? r.Position, Ecart = s.Ecart ?? r.Ecart, Opacite = s.Opacite ?? r.Opacite,
                Interligne = s.Interligne ?? r.Interligne, Majuscules = s.Majuscules ?? r.Majuscules, Souligne = s.Souligne ?? r.Souligne, Accent = s.Accent ?? r.Accent, Ombre = s.Ombre ?? r.Ombre, Pleine = s.Pleine || r.Pleine,
            };
        }
        return r;
    }
}

/// <summary>Les lignes d'une boucle posée dans une liste à puces.</summary>
public sealed record Lignes(Func<object?> Liste, Func<object?, int, UIElement?> Ligne);

/// <summary>Un fil nommé : la personne est-elle remontée (« "fil" est remonte ») ; « aller en bas de "fil" » l'y ramène.</summary>
public sealed class FilHumalis
{
    public readonly Signal Remonte = new(false);
    public ZoneDefilanteHumalis? Zone { get; set; }
    public void AllerEnBas() => Zone?.AllerEnBas();
}

public static class FilsHumalis
{
    private static readonly Dictionary<string, FilHumalis> fils = new();
    public static FilHumalis Fil(string nom) => fils.TryGetValue(nom, out var f) ? f : fils[nom] = new FilHumalis();
}

/// <summary>
/// « defilement interne » : le bloc défile seul. « depuis le bas » : il s'ouvre sur sa fin et suit ce qui s'ajoute, un dernier
/// message qui grandit compris, tant que la personne n'est pas remontée.
/// </summary>
public sealed class ZoneDefilanteHumalis : ScrollViewer
{
    /// <summary>Le défilement de la page : sa hauteur visible borne les zones et les blocs « hauteur ecran ».</summary>
    public static ScrollViewer? Page { get; set; }

    private static readonly DependencyProperty BorneeProperty = DependencyProperty.RegisterAttached("Bornee", typeof(bool), typeof(ZoneDefilanteHumalis), new PropertyMetadata(false));
    public static void Borner(UIElement e) => e.SetValue(BorneeProperty, true);
    public static bool EstBornee(UIElement e) => (bool)e.GetValue(BorneeProperty);

    private bool enBas;

    /// <summary>« aller en bas de "fil" » : le fil suit sa fin de nouveau.</summary>
    public void AllerEnBas()
    {
        enBas = true;
        ScrollToEnd();
    }

    /// <summary>Où en est chaque menu qui défile : le même composant, sur une autre page, s'ouvre à cette place.</summary>
    private static readonly Dictionary<string, double> places = new();

    public ZoneDefilanteHumalis(bool depuisLeBas, FilHumalis? fil = null, string? menu = null)
    {
        if (menu is not null)
        {
            Loaded += (_, _) => { if (places.TryGetValue(menu, out var place)) ScrollToVerticalOffset(place); };
            // Seul un déplacement voulu compte : un menu encore vide, plus court que sa place, ne l'efface pas.
            ScrollChanged += (_, e) => { if (e.OriginalSource == this && e.VerticalChange != 0 && e.ExtentHeightChange == 0 && e.ViewportHeightChange == 0) places[menu] = VerticalOffset; };
        }
        if (fil is not null)
        {
            Loaded += (_, _) => fil.Zone = this;
            Unloaded += (_, _) => { if (fil.Zone == this) { fil.Zone = null; fil.Remonte.Ecrire(false); } };
        }
        enBas = depuisLeBas;
        SuivreLaHauteur(this);
        VerticalScrollBarVisibility = ScrollBarVisibility.Auto;
        HorizontalScrollBarVisibility = ScrollBarVisibility.Disabled;
        ScrollChanged += (_, e) =>
        {
            // L'événement remonte : la page ne doit pas le prendre pour le sien (« arrive en bas de »).
            e.Handled = true;
            if (!depuisLeBas || e.OriginalSource != this) return;
            var reste = ScrollableHeight - VerticalOffset;
            // Vers le haut : la personne relit. Vers le bas, jusqu'à la fin : elle revient, et le fil repart.
            if (e.ExtentHeightChange == 0 && e.ViewportHeightChange == 0)
            {
                if (e.VerticalChange < 0) enBas = reste <= 1;
                else if (reste <= 24) enBas = true;
            }
            if (enBas && reste > 0) ScrollToEnd();
            fil?.Remonte.Ecrire(!enBas);
        };
    }

    /// <summary>Un élément qui se mesure sur la hauteur visible de la page se mesure de nouveau quand elle change.</summary>
    public static void SuivreLaHauteur(FrameworkElement e)
    {
        ScrollViewer? suivie = null;
        void Changee(object s, ScrollChangedEventArgs a) { if (a.OriginalSource == suivie && a.ViewportHeightChange != 0) e.InvalidateMeasure(); }
        e.Loaded += (_, _) => { if (suivie is not null) suivie.ScrollChanged -= Changee; suivie = Page; if (suivie is not null) suivie.ScrollChanged += Changee;
            // La hauteur visible a pu changer entre la première mesure et ici, sans que personne n'écoute encore.
            e.InvalidateMeasure(); };
        e.Unloaded += (_, _) => { if (suivie is not null) suivie.ScrollChanged -= Changee; suivie = null; };
    }

    /// <summary>Un contenu qui tient en entier laisse la molette à la page.</summary>
    protected override void OnMouseWheel(System.Windows.Input.MouseWheelEventArgs e)
    {
        if (ScrollableHeight > 0) base.OnMouseWheel(e);
    }

    protected override Size MeasureOverride(Size disponible)
    {
        // Dans une page qui défile, la place en hauteur est sans fin : la zone s'arrête à la hauteur visible.
        var visible = Page is { ViewportHeight: > 0 } page ? page.ViewportHeight : SystemParameters.WorkArea.Height;
        return base.MeasureOverride(double.IsInfinity(disponible.Height) ? new Size(disponible.Width, visible) : disponible);
    }
}

/// <summary>Une pile d'éléments, verticale (un bloc) ou horizontale qui passe à la ligne (une ligne), avec un écart.</summary>
public sealed class PileHumalis : Panel
{
    public bool Horizontale { get; set; }
    public double Ecart { get; set; } = 12;

    protected override Size MeasureOverride(Size disponible)
    {
        if (!Horizontale)
        {
            double hauteur = 0, largeur = 0;
            var visibles = 0;
            // Une zone « defilement interne » dans une hauteur limitée : mesurée après les autres, elle prend ce qui reste.
            var zones = new List<UIElement>();
            foreach (UIElement e in InternalChildren)
            {
                if (e.Visibility != Visibility.Collapsed && !double.IsInfinity(disponible.Height) && ZoneDefilanteHumalis.EstBornee(e)) { zones.Add(e); if (visibles++ > 0) hauteur += Ecart; continue; }
                e.Measure(new Size(disponible.Width, double.PositiveInfinity));
                if (e.Visibility == Visibility.Collapsed) continue;
                if (visibles++ > 0) hauteur += Ecart;
                hauteur += e.DesiredSize.Height;
                largeur = Math.Max(largeur, e.DesiredSize.Width);
            }
            for (var i = 0; i < zones.Count; i++)
            {
                zones[i].Measure(new Size(disponible.Width, Math.Max(0, disponible.Height - hauteur) / (zones.Count - i)));
                hauteur += zones[i].DesiredSize.Height;
                largeur = Math.Max(largeur, zones[i].DesiredSize.Width);
            }
            return new Size(double.IsInfinity(disponible.Width) ? largeur : Math.Min(largeur, disponible.Width), hauteur);
        }
        reglee = Regler(disponible);
        if (reglee is { } r) return new Size(disponible.Width, r.Max(p => p.E.DesiredSize.Height));
        double x = 0, y = 0, ligne = 0, plusLarge = 0;
        foreach (UIElement e in InternalChildren)
        {
            e.Measure(new Size(disponible.Width, ZoneDefilanteHumalis.EstBornee(e) ? disponible.Height : double.PositiveInfinity));
            if (e.Visibility == Visibility.Collapsed) continue;
            var l = e.DesiredSize.Width;
            if (x > 0 && x + l > disponible.Width) { y += ligne + Ecart; x = 0; ligne = 0; }
            x += l + Ecart;
            ligne = Math.Max(ligne, e.DesiredSize.Height);
            plusLarge = Math.Max(plusLarge, x - Ecart);
        }
        return new Size(Math.Min(plusLarge, double.IsInfinity(disponible.Width) ? plusLarge : disponible.Width), y + ligne);
    }

    private List<(UIElement E, double L)>? reglee;

    /// <summary>
    /// « largeur reglable » dans une ligne : le bloc à la largeur choisie, son voisin sur toute la place qui reste. null : pas de tel
    /// bloc, ou pas la place pour le minimum de chacun ; la ligne se place alors comme d'habitude, et le bord disparaît.
    /// </summary>
    private List<(UIElement E, double L)>? Regler(Size disponible)
    {
        var visibles = InternalChildren.Cast<UIElement>().Where(e => e.Visibility != Visibility.Collapsed).ToList();
        var blocs = visibles.OfType<BlocReglable>().ToList();
        if (blocs.Count == 0) return null;
        var place = disponible.Width - (visibles.Count - 1) * Ecart;
        if (visibles.Count < 2 || double.IsInfinity(place) || visibles.Sum(BlocReglable.Minimum) > place)
        {
            foreach (var b in blocs) { b.Regler(null); b.Reglage.Placer(0, 0, 0, 0, 1); }
            return null;
        }
        double Haut(UIElement e) => ZoneDefilanteHumalis.EstBornee(e) ? disponible.Height : double.PositiveInfinity;
        // Le voisin qui s'étire : après le premier bloc réglable, ou avant lui.
        var rang = visibles.IndexOf(blocs[0]);
        var voisin = visibles.Skip(rang + 1).Concat(visibles.Take(rang).Reverse()).FirstOrDefault(e => e is not BlocReglable) ?? visibles[rang + 1 < visibles.Count ? rang + 1 : rang - 1];
        var largeurs = visibles.ToDictionary(e => e, BlocReglable.Minimum);
        foreach (var e in visibles) if (e is not BlocReglable && e != voisin) { e.Measure(new Size(place, Haut(e))); largeurs[e] = e.DesiredSize.Width; }
        foreach (var b in blocs)
        {
            var (min, plus) = b.Limites;
            // Ce que les autres prennent, ou leur minimum : le bord s'arrête là.
            var max = Math.Max(min, Math.Min(plus, place - largeurs.Where(p => p.Key != b).Sum(p => p.Value)));
            b.Regler(null);
            b.InvalidateMeasure();
            b.Measure(new Size(place, Haut(b)));
            var l = Math.Clamp(b.Reglage.Largeur ?? b.DesiredSize.Width, min, max);
            if (b != voisin) { b.Regler(l); largeurs[b] = l; b.InvalidateMeasure(); b.Measure(new Size(l, Haut(b))); }
            b.Reglage.Placer(visibles[^1] == b ? -1 : 1, min, max, l, 1);
        }
        largeurs[voisin] = Math.Max(largeurs[voisin], place - largeurs.Where(p => p.Key != voisin).Sum(p => p.Value));
        if (voisin is BlocReglable dernier) dernier.Regler(largeurs[voisin]);
        voisin.Measure(new Size(largeurs[voisin], Haut(voisin)));
        return visibles.Select(e => (e, largeurs[e])).ToList();
    }

    protected override Size ArrangeOverride(Size taille)
    {
        if (Horizontale && reglee is { } rangee)
        {
            double gauche = 0, haute = rangee.Max(p => p.E.DesiredSize.Height);
            foreach (var (e, l) in rangee)
            {
                e.Arrange(new Rect(gauche, ZoneDefilanteHumalis.EstBornee(e) ? 0 : (haute - e.DesiredSize.Height) / 2, l, e.DesiredSize.Height));
                gauche += l + Ecart;
            }
            return taille;
        }
        if (!Horizontale)
        {
            double y = 0;
            var visibles = 0;
            foreach (UIElement e in InternalChildren)
            {
                if (e.Visibility == Visibility.Collapsed) continue;
                if (visibles++ > 0) y += Ecart;
                e.Arrange(new Rect(0, y, taille.Width, e.DesiredSize.Height));
                y += e.DesiredSize.Height;
            }
            return taille;
        }
        // Une ligne : les éléments passent à la ligne, chaque ligne centrée verticalement.
        var lignes = new List<List<UIElement>>();
        var courante = new List<UIElement>();
        double xx = 0;
        foreach (UIElement e in InternalChildren)
        {
            if (e.Visibility == Visibility.Collapsed) continue;
            if (courante.Count > 0 && xx + e.DesiredSize.Width > taille.Width) { lignes.Add(courante); courante = new(); xx = 0; }
            courante.Add(e);
            xx += e.DesiredSize.Width + Ecart;
        }
        if (courante.Count > 0) lignes.Add(courante);
        double yy = 0;
        foreach (var l in lignes)
        {
            var haut = l.Max(e => e.DesiredSize.Height);
            double x = 0;
            foreach (var e in l)
            {
                e.Arrange(new Rect(x, yy + (ZoneDefilanteHumalis.EstBornee(e) ? 0 : (haut - e.DesiredSize.Height) / 2), e.DesiredSize.Width, e.DesiredSize.Height));
                x += e.DesiredSize.Width + Ecart;
            }
            yy += haut + Ecart;
        }
        return taille;
    }
}

/// <summary>Une grille : autant de colonnes que la largeur en permet, chacune d'au moins Minimum.</summary>
public sealed class GrilleHumalis : Panel
{
    public double Minimum { get; set; } = 240;
    public double Ecart { get; set; } = 16;
    public int? Colonnes { get; set; }

    private int Nombre(double largeur) => Colonnes ?? Math.Max(1, (int)((largeur + Ecart) / (Minimum + Ecart)));

    protected override Size MeasureOverride(Size disponible)
    {
        var largeur = double.IsInfinity(disponible.Width) ? Minimum * 3 : disponible.Width;
        var n = Nombre(largeur);
        var colonne = (largeur - Ecart * (n - 1)) / n;
        var enfants = InternalChildren.Cast<UIElement>().Where(e => e.Visibility != Visibility.Collapsed).ToList();
        double hauteur = 0;
        for (var i = 0; i < enfants.Count; i += n)
        {
            double ligne = 0;
            foreach (var e in enfants.Skip(i).Take(n)) { e.Measure(new Size(colonne, double.PositiveInfinity)); ligne = Math.Max(ligne, e.DesiredSize.Height); }
            hauteur += ligne + (i > 0 ? Ecart : 0);
        }
        return new Size(largeur, hauteur);
    }

    protected override Size ArrangeOverride(Size taille)
    {
        var n = Nombre(taille.Width);
        var colonne = (taille.Width - Ecart * (n - 1)) / n;
        var enfants = InternalChildren.Cast<UIElement>().Where(e => e.Visibility != Visibility.Collapsed).ToList();
        double y = 0;
        for (var i = 0; i < enfants.Count; i += n)
        {
            var rang = enfants.Skip(i).Take(n).ToList();
            var ligne = rang.Max(e => e.DesiredSize.Height);
            for (var j = 0; j < rang.Count; j++) rang[j].Arrange(new Rect(j * (colonne + Ecart), y, colonne, ligne));
            y += ligne + Ecart;
        }
        return taille;
    }
}

/// <summary>Les icônes du système (Segoe Fluent Icons sur Windows 11, Segoe MDL2 Assets sur Windows 10).</summary>
public static class Icones
{
    public static readonly FontFamily Police = new("Segoe Fluent Icons, Segoe MDL2 Assets");

    private static readonly Dictionary<string, string> glyphes = new()
    {
        ["accueil"] = "", ["maison"] = "", ["panier"] = "", ["recherche"] = "", ["chercher"] = "",
        ["utilisateur"] = "", ["personne"] = "", ["compte"] = "", ["reglages"] = "", ["parametres"] = "",
        ["ajouter"] = "", ["plus"] = "", ["supprimer"] = "", ["poubelle"] = "", ["modifier"] = "", ["crayon"] = "",
        ["fermer"] = "", ["croix"] = "", ["valider"] = "", ["coche"] = "", ["retour"] = "", ["fleche-gauche"] = "",
        ["fleche-droite"] = "", ["suivant"] = "", ["menu"] = "", ["email"] = "", ["message"] = "", ["telephone"] = "",
        ["calendrier"] = "", ["date"] = "", ["horloge"] = "", ["etoile"] = "", ["coeur"] = "", ["partager"] = "",
        ["telecharger"] = "", ["envoyer"] = "", ["info"] = "", ["attention"] = "", ["erreur"] = "", ["cadenas"] = "",
        ["deconnexion"] = "", ["connexion"] = "", ["image"] = "", ["fichier"] = "", ["dossier"] = "", ["carte"] = "",
        ["lieu"] = "", ["argent"] = "", ["camion"] = "", ["livraison"] = "", ["lien"] = "", ["copier"] = "",
        ["actualiser"] = "", ["filtre"] = "", ["graphique"] = "", ["notification"] = "", ["cloche"] = "", ["oeil"] = "", ["lecture"] = "", ["pause"] = "",
        // Le lecteur vidéo (Segoe Fluent Icons : Play, Pause, Rewind, FastForward, CC, FullScreen, Bookmarks).
        ["lecture_media"] = "\uE768", ["reculer"] = "\uEB9E", ["avancer"] = "\uEB9D", ["sous_titres"] = "\uE7F0", ["plein_ecran"] = "\uE740", ["signet"] = "\uE8A4",
        // Les réunions et les appels (Segoe Fluent Icons : Microphone, MicOff, Video, Project, NUIFPPressHand, Phone, HangUp).
        ["micro"] = "\uE720", ["micro_coupe"] = "\uEC54", ["video"] = "\uE714", ["video_coupee"] = "\uE714", ["camera"] = "\uE722",
        ["partage_ecran"] = "\uEBC6", ["partage_ecran_arrete"] = "\uEBC6", ["main"] = "\uEB8A", ["main_levee"] = "\uEB8A", ["decrocher"] = "\uE717", ["raccrocher"] = "\uE778",
        // Le thème (Segoe Fluent Icons : Brightness, QuietHours).
        ["soleil"] = "\uE706", ["lune"] = "\uE708",
    };

    public static string Glyphe(string nom) => glyphes.TryGetValue(nom, out var g) ? g : "";

    /// <summary>Le dessin SVG des icônes du projet (« utiliser icones »), et de celles que la police de Windows n'a pas. Remplie au démarrage.</summary>
    public static readonly Dictionary<string, string> Dessins = new();

    public static IconeHumalis Element(string nom, double taille = 16) => new(nom, taille) { VerticalAlignment = VerticalAlignment.Center };
}

/// <summary>Une icône : le glyphe de Windows, ou son dessin. Elle prend la couleur du texte qui l'entoure.</summary>
public sealed class IconeHumalis : Border
{
    private string nom;
    private double taille;

    public IconeHumalis(string nom, double taille) { this.nom = nom; this.taille = taille; Montrer(); }

    /// <summary>« icone ("soleil" si theme est sombre sinon "lune") » : la même place, un autre dessin.</summary>
    public string Nom { get => nom; set { if (nom == value) return; nom = value; Montrer(); } }

    public double Taille { get => taille; set { if (taille == value) return; taille = value; Montrer(); } }

    private void Montrer() => Child = Icones.Dessins.TryGetValue(nom, out var svg)
        ? new DessinSvg(svg) { Width = taille, Height = taille }
        : new TextBlock { Text = Icones.Glyphe(nom), FontFamily = Icones.Police, FontSize = taille, VerticalAlignment = VerticalAlignment.Center, HorizontalAlignment = HorizontalAlignment.Center };
}

/// <summary>Un dessin SVG de 24 sur 24, à la taille de sa place ; « currentColor » est la couleur du texte autour.</summary>
public sealed class DessinSvg : FrameworkElement
{
    public static readonly DependencyProperty CouleurProperty = TextElement.ForegroundProperty.AddOwner(typeof(DessinSvg),
        new FrameworkPropertyMetadata(Brushes.Black, FrameworkPropertyMetadataOptions.Inherits | FrameworkPropertyMetadataOptions.AffectsRender));

    private readonly string interieur;
    public DessinSvg(string interieur) { this.interieur = interieur; }

    protected override void OnRender(DrawingContext dc)
    {
        var cote = Math.Min(ActualWidth, ActualHeight);
        if (cote <= 0) return;
        dc.PushTransform(new TranslateTransform((ActualWidth - cote) / 2, (ActualHeight - cote) / 2));
        Svg.Tracer(dc, interieur, (Brush)GetValue(CouleurProperty) ?? Brushes.Black, cote);
        dc.Pop();
    }
}

/// <summary>Une valeur possible d'un choix, et ce que la personne lit.</summary>
public sealed record ChoixPossible(string Valeur, string Texte)
{
    public override string ToString() => Texte;
}

/// <summary>Les polices du thème (« police texte … »). Sans elles : celles de Windows.</summary>
public static class Polices
{
    public static FontFamily? Titres;
    /// <summary>« police titres "…" graisse 500 » : la graisse des titres. Sans elle : celle de leur style.</summary>
    public static FontWeight? GraisseTitres;
    public static FontFamily? Texte;
    public static FontFamily Code = new("Cascadia Mono, Consolas, Courier New");
}

/// <summary>Une image, qui donne sa taille à la boîte d'une page dessinée, et la prévient quand elle arrive après la mise en page.</summary>
public sealed class ImageHumalis : System.Windows.Controls.Image
{
    private string? manque;
    /// <summary>L'image n'a pas pu s'ouvrir : sa description, montrée à sa place comme dans un navigateur ; null, rien ne manque.</summary>
    public string? Manque { get => manque; set { if (manque == value) return; manque = value; InvalidateMeasure(); InvalidateVisual(); Arrivee?.Invoke(); } }
    private Brush Encre => (Brush)GetValue(TextElement.ForegroundProperty);
    private FormattedText MotDuManque(double largeur) => new(manque!, System.Globalization.CultureInfo.CurrentCulture, FlowDirection, new Typeface(TextElement.GetFontFamily(this), TextElement.GetFontStyle(this), TextElement.GetFontWeight(this), FontStretches.Normal), 13, Encre, VisualTreeHelper.GetDpi(this).PixelsPerDip) { MaxTextWidth = Math.Max(1, largeur), MaxLineCount = 2, Trimming = TextTrimming.CharacterEllipsis };
    private (double, double) TailleDuManque() { var mot = MotDuManque(320); return (Math.Ceiling(mot.Width) + 40, Math.Max(32, Math.Ceiling(mot.Height) + 12)); }
    protected override Size MeasureOverride(Size place) => Manque is null || Source is not null ? base.MeasureOverride(place) : new Size(Math.Min(place.Width, Naturelle.L), Math.Min(place.Height, Naturelle.H));
    protected override Size ArrangeOverride(Size place) => Manque is null || Source is not null ? base.ArrangeOverride(place) : place;
    private void DessinerLeManque(DrawingContext dc)
    {
        var (l, h) = (ActualWidth, ActualHeight);
        if (l < 20 || h < 16) return;
        var trait = new Pen(Encre, 1.5) { LineJoin = PenLineJoin.Round };
        var (x, y) = (6.0, h / 2 - 8);
        dc.PushOpacity(0.65);
        dc.DrawRoundedRectangle(null, trait, new Rect(x, y, 20, 16), 2, 2);
        dc.DrawEllipse(Encre, null, new Point(x + 14, y + 5), 1.6, 1.6);
        dc.DrawGeometry(null, trait, new PathGeometry(new[] { new PathFigure(new Point(x + 2, y + 13), new PathSegment[] { new LineSegment(new Point(x + 8, y + 7), true), new LineSegment(new Point(x + 12, y + 11), true), new LineSegment(new Point(x + 15, y + 9), true), new LineSegment(new Point(x + 18, y + 13), true) }, false) }));
        if (l > 48) { var mot = MotDuManque(l - 40); if (mot.Height <= h) dc.DrawText(mot, new Point(34, (h - mot.Height) / 2)); }
        dc.Pop();
    }

    /// <summary>En pixels, comme dans un navigateur ; zéro tant qu'elle n'est pas là.</summary>
    public (double L, double H) Naturelle => Manque is not null && Source is null ? TailleDuManque() : Source switch
    {
        BitmapSource { IsDownloading: true } or null => (0, 0),
        BitmapSource b => (b.PixelWidth, b.PixelHeight),
        var dessin => (dessin.Width, dessin.Height),
    };
    /// <summary>WPF la mesure dans la place déjà donnée, nulle si elle n'était pas là : ses boîtes doivent la demander de nouveau.</summary>
    public event Action? Arrivee;

    private (double X, double Y)? visee;
    /// <summary>« object-position » : la part de l'image gardée en vue quand elle dépasse son cadre, de 0 à 1 ; null, le milieu.</summary>
    public (double X, double Y)? Visee { get => visee; set { visee = value; InvalidateVisual(); } }
    protected override void OnRender(DrawingContext dc)
    {
        if (Manque is not null && Source is null) { DessinerLeManque(dc); return; }
        if (visee is not { } v || Source is null || Stretch is not (Stretch.UniformToFill or Stretch.Uniform) || Naturelle is not { L: > 0, H: > 0 } n) { base.OnRender(dc); return; }
        var (l, h) = VisualTreeHelper.GetParent(this) is FrameworkElement p ? (Math.Min(p.ActualWidth, ActualWidth), Math.Min(p.ActualHeight, ActualHeight)) : (ActualWidth, ActualHeight);
        var k = Stretch == Stretch.UniformToFill ? Math.Max(l / n.L, h / n.H) : Math.Min(l / n.L, h / n.H);
        dc.DrawImage(Source, new Rect((l - n.L * k) * v.X, (h - n.H * k) * v.Y, n.L * k, n.H * k));
    }

    protected override void OnPropertyChanged(DependencyPropertyChangedEventArgs e)
    {
        base.OnPropertyChanged(e);
        if (e.Property != SourceProperty) return;
        if (Source is BitmapSource { IsDownloading: true } lue) lue.DownloadCompleted += (_, _) => Arrivee?.Invoke();
        Arrivee?.Invoke();
    }
}

/// <summary>Une région de navigation (<c>&lt;nav&gt;</c>, <c>&lt;header&gt;</c>, <c>&lt;footer&gt;</c>, <c>&lt;section&gt;</c>) exposée comme repère distinct à UIAutomation et au Narrateur.</summary>
public sealed class RegionHumalis : Decorator
{
    public RegionHumalis(UIElement enfant) { Child = enfant; }
    protected override System.Windows.Automation.Peers.AutomationPeer OnCreateAutomationPeer() => new Pair(this);
    private sealed class Pair(RegionHumalis r) : System.Windows.Automation.Peers.FrameworkElementAutomationPeer(r)
    {
        protected override System.Windows.Automation.Peers.AutomationControlType GetAutomationControlTypeCore() => System.Windows.Automation.Peers.AutomationControlType.Group;
        protected override bool IsControlElementCore() => true;
        protected override bool IsContentElementCore() => true;
        protected override string GetLocalizedControlTypeCore() => UI.GetGenreRegion(Owner) is { } genre ? UI.NomRegion(genre) : base.GetLocalizedControlTypeCore();
        protected override string GetClassNameCore() => UI.GetGenreRegion(Owner) is { } genre ? UI.BaliseRegion(genre) : base.GetClassNameCore();
    }
}

public static class UI
{
    // ─── Assembler ───────────────────────────────────────────────────────

    public static readonly DependencyProperty GenreRegionProperty = DependencyProperty.RegisterAttached("GenreRegion", typeof(string), typeof(UI), new PropertyMetadata(null));
    public static string? GetGenreRegion(DependencyObject element) => (string?)element.GetValue(GenreRegionProperty);
    public static string NomRegion(string genre) => genre switch { "menu" => "Navigation", "entete" => "En-tête", "pied" => "Pied de page", _ => "Section" };
    public static string BaliseRegion(string genre) => genre switch { "menu" => "nav", "entete" => "header", "pied" => "footer", _ => "section" };

    /// <summary>Pose un repère de navigation distinct (<c>menu</c>, <c>entete</c>, <c>pied</c>, <c>section</c>) sur un élément déjà doté d'un pair UIAutomation.</summary>
    public static T MarquerRegion<T>(T element, string genre) where T : FrameworkElement
    {
        element.SetValue(GenreRegionProperty, genre);
        new Effet(() => AutomationProperties.SetItemType(element, NomRegion(genre)));
        return element;
    }

    /// <summary>Enveloppe un bloc ordinaire dans un repère de navigation pour UIAutomation et le Narrateur.</summary>
    public static FrameworkElement Region(FrameworkElement element, string genre) => MarquerRegion(new RegionHumalis(element), genre);

    public static FrameworkElement Pile(params UIElement?[] enfants) => Remplir(new PileHumalis(), enfants);
    public static FrameworkElement Ligne(params UIElement?[] enfants) => Remplir(new PileHumalis { Horizontale = true }, enfants);
    /// <summary>« bloc avec largeur reglable dans l », dans une ligne : la personne glisse son bord, et la variable garde la largeur.</summary>
    public static FrameworkElement Reglable(FrameworkElement bloc, Func<object?> lire, Action<double?> ecrire, double? depart, Func<string> nom, string id, double repos = 0, Func<string>? aide = null)
    {
        var reglage = new ReglageHumalis(lire, ecrire, depart);
        var bord = new BordReglable(reglage, nom, () => TextElement.GetForeground(bloc), repos > 0 ? () => (repos, null, 2) : null, aide);
        AutomationProperties.SetAutomationId(bord, id);
        return new BlocReglable(bloc, reglage, bord);
    }
    public static FrameworkElement Grille(params UIElement?[] enfants) => Remplir(new GrilleHumalis(), enfants);
    /// <summary>« grille avec colonnes 3 ».</summary>
    public static FrameworkElement GrilleDe(int colonnes, params UIElement?[] enfants) => Remplir(new GrilleHumalis { Colonnes = colonnes }, enfants);

    /// <summary>« defilement interne » : le contenu défile seul ; « depuis le bas », il suit sa fin.</summary>
    public static FrameworkElement ZoneDefilante(bool depuisLeBas, UIElement contenu, FilHumalis? fil = null) => new ZoneDefilanteHumalis(depuisLeBas, fil) { Content = contenu };
    /// <summary>L'élément tient une zone qui défile : il prend la place qui reste au lieu de s'étaler.</summary>
    public static FrameworkElement Bornee(FrameworkElement element) { ZoneDefilanteHumalis.Borner(element); return element; }
    /// <summary>« hauteur ecran » : au moins la hauteur visible de la page ; exactement, autour d'une zone qui défile.</summary>
    public static FrameworkElement HauteurEcran(FrameworkElement element, bool exacte = false)
    {
        if (ZoneDefilanteHumalis.Page is { } page)
            element.SetBinding(exacte ? FrameworkElement.HeightProperty : FrameworkElement.MinHeightProperty, new System.Windows.Data.Binding(nameof(ScrollViewer.ViewportHeight)) { Source = page, Mode = System.Windows.Data.BindingMode.OneWay });
        return element;
    }

    private static FrameworkElement Remplir(Panel panneau, IEnumerable<UIElement?> enfants)
    {
        foreach (var e in enfants) if (e is not null) panneau.Children.Add(e);
        return panneau;
    }

    /// <summary>Une liste à puces ou numérotée : une entrée par élément écrit, et une par ligne d'une boucle.</summary>
    public static FrameworkElement Puces(bool numerotee, params object?[] enfants)
    {
        var pile = new PileHumalis { Ecart = 6 };
        var entrees = new List<List<TextBlock>>();
        void Numeroter()
        {
            if (!numerotee) return;
            var rang = 0;
            foreach (var puce in entrees.SelectMany(e => e)) puce.Text = ++rang + ".";
        }
        foreach (var enfant in enfants)
        {
            if (enfant is null) continue;
            var puces = new List<TextBlock>();
            entrees.Add(puces);
            UIElement Entree(UIElement contenu)
            {
                var ligne = new DockPanel();
                var puce = new TextBlock { Text = "•", Width = 24, VerticalAlignment = VerticalAlignment.Top };
                puces.Add(puce);
                DockPanel.SetDock(puce, Dock.Left);
                ligne.Children.Add(puce);
                ligne.Children.Add(contenu);
                return ligne;
            }
            if (enfant is Lignes lignes)
            {
                pile.Children.Add(Pour(lignes.Liste, (element, rang) => lignes.Ligne(element, rang) is { } contenu ? Entree(contenu) : null,
                    new PileHumalis { Ecart = 6 }, () => puces.Clear(), Numeroter));
            }
            else if (enfant is UIElement seul) pile.Children.Add(Entree(seul));
        }
        Numeroter();
        return pile;
    }

    /// <summary>Une partie redessinée seule quand ce qu'elle lit change (une variable locale, un composant).</summary>
    public static FrameworkElement Zone(Func<UIElement?> construire)
    {
        var zone = new ContentControl { Focusable = false, IsTabStop = false, HorizontalContentAlignment = HorizontalAlignment.Stretch };
        new Effet(() => zone.Content = construire());
        return zone;
    }

    /// <summary>« si … : » dans la page : seule la branche choisie est construite, et reconstruite quand le choix change.</summary>
    public static FrameworkElement Si(Func<bool> test, Func<UIElement?> alors, Func<UIElement?>? sinon = null)
    {
        var zone = new ContentControl { Focusable = false, IsTabStop = false, HorizontalContentAlignment = HorizontalAlignment.Stretch };
        var choix = new Signal();
        new Effet(() => choix.Ecrire(test()));
        new Effet(() => zone.Content = V.B(choix.Lire()) ? alors() : sinon?.Invoke());
        return zone;
    }

    /// <summary>« pour chaque … dans … : » : une ligne par élément, reconstruites quand la liste change.</summary>
    public static FrameworkElement Pour(Func<object?> liste, Func<object?, int, UIElement?> ligne, Panel? panneau = null, Action? avant = null, Action? apres = null)
    {
        var pile = panneau ?? new PileHumalis();
        // Refaite avec les mêmes valeurs, la liste ne remonte pas ses lignes.
        var lue = new Calcul(liste);
        new Effet(() =>
        {
            var elements = V.L(lue.Lire());
            pile.Children.Clear();
            avant?.Invoke();
            for (var i = 0; i < elements.Count; i++)
            {
                var e = ligne(elements[i], i);
                if (e is not null) pile.Children.Add(e);
            }
            apres?.Invoke();
        });
        return pile;
    }

    private static readonly DependencyProperty LieAuDeplacementProperty = DependencyProperty.RegisterAttached("LieAuDeplacement", typeof(bool), typeof(UI), new PropertyMetadata(false));

    /// <summary>Rend une nouvelle Liste où l'élément « de » est déplacé à la place « vers », sans modifier l'ancienne.</summary>
    internal static Liste DeplacerDans(IReadOnlyList<object?> actuelle, int de, int vers)
    {
        var copie = new Liste(actuelle);
        if (de < 0 || de >= copie.Count || vers < 0 || vers >= copie.Count || de == vers) return copie;
        var element = copie[de];
        copie.RemoveAt(de);
        copie.Insert(vers, element);
        return copie;
    }

    internal static bool ViseUnControleInteractif(DependencyObject? source, DependencyObject racine)
    {
        for (var d = source; d is not null && !ReferenceEquals(d, racine);)
        {
            if (d is ButtonBase or TextBoxBase or PasswordBox or Selector or Slider or DatePicker or Hyperlink) return true;
            d = d is ContentElement ce ? ContentOperations.GetParent(ce) ?? (ce as FrameworkContentElement)?.Parent : VisualTreeHelper.GetParent(d);
        }
        return false;
    }

    /// <summary>« pour chaque … avec deplacement » : glisser-déposer à la souris et au clavier (Espace, flèches, Échap).</summary>
    internal sealed class EtatListeDeplacable
    {
        private readonly Signal variable;
        private readonly Func<Task>? surOrdre;
        private readonly List<FrameworkElement> cadres = new();
        private int? prisClavier;
        private Liste? departClavier;
        private bool bougeClavier;

        public EtatListeDeplacable(Signal variable, Func<Task>? surOrdre)
        {
            this.variable = variable;
            this.surOrdre = surOrdre;
        }

        public void DefinirCadres(IReadOnlyList<FrameworkElement> nouveaux)
        {
            cadres.Clear();
            for (var i = 0; i < nouveaux.Count; i++)
            {
                var c = nouveaux[i];
                cadres.Add(c);
                Lier(c);
                AutomationProperties.SetItemStatus(c, prisClavier == i ? "pris" : "");
            }
            if (prisClavier is { } cible && cible >= 0 && cible < cadres.Count)
            {
                var el = cadres[cible];
                el.Dispatcher.BeginInvoke(new Action(() => el.Focus()), System.Windows.Threading.DispatcherPriority.Input);
            }
        }

        public void DeplacerEtNotifier(int de, int vers)
        {
            var actuelle = V.L(variable.Valeur);
            if (de < 0 || de >= actuelle.Count || vers < 0 || vers >= actuelle.Count || de == vers) return;
            variable.Ecrire(DeplacerDans(actuelle, de, vers));
            if (surOrdre is not null) Lancer(surOrdre);
        }

        private int IndexSous(Point pos)
        {
            var meilleur = -1;
            var meilleureDist = double.PositiveInfinity;
            for (var k = 0; k < cadres.Count; k++)
            {
                var c = cadres[k];
                var o = VisualTreeHelper.GetOffset(c);
                var s = c.RenderSize;
                var dx = Math.Max(0, Math.Max(o.X - pos.X, pos.X - (o.X + s.Width)));
                var dy = Math.Max(0, Math.Max(o.Y - pos.Y, pos.Y - (o.Y + s.Height)));
                var d2 = dx * dx + dy * dy;
                if (d2 < meilleureDist)
                {
                    meilleureDist = d2;
                    meilleur = k;
                }
            }
            return meilleur;
        }

        private void Lier(FrameworkElement cadre)
        {
            if ((bool)cadre.GetValue(LieAuDeplacementProperty)) return;
            cadre.SetValue(LieAuDeplacementProperty, true);
            cadre.Focusable = true;
            var enAppui = false;
            var glisse = false;
            var departPoint = new Point();
            object opaciteAvant = DependencyProperty.UnsetValue;
            object transfoAvant = DependencyProperty.UnsetValue;
            var planAvant = 0;
            TranslateTransform? decalage = null;

            void RestaurerVisuel()
            {
                if (!glisse) return;
                glisse = false;
                if (cadre.IsMouseCaptured) cadre.ReleaseMouseCapture();
                if (opaciteAvant == DependencyProperty.UnsetValue) cadre.ClearValue(UIElement.OpacityProperty);
                else cadre.SetValue(UIElement.OpacityProperty, opaciteAvant);
                if (transfoAvant == DependencyProperty.UnsetValue) cadre.ClearValue(UIElement.RenderTransformProperty);
                else cadre.SetValue(UIElement.RenderTransformProperty, transfoAvant);
                Panel.SetZIndex(cadre, planAvant);
                decalage = null;
            }

            cadre.MouseLeftButtonDown += (_, e) =>
            {
                if (ViseUnControleInteractif(e.OriginalSource as DependencyObject, cadre)) return;
                if (VisualTreeHelper.GetParent(cadre) is not UIElement parent) return;
                departPoint = e.GetPosition(parent);
                enAppui = true;
                glisse = false;
                cadre.Focus();
            };

            cadre.MouseMove += (_, e) =>
            {
                if (!enAppui) return;
                if (e.LeftButton != MouseButtonState.Pressed) { RestaurerVisuel(); enAppui = false; return; }
                if (VisualTreeHelper.GetParent(cadre) is not UIElement parent) return;
                var pos = e.GetPosition(parent);
                var dx = pos.X - departPoint.X;
                var dy = pos.Y - departPoint.Y;
                if (!glisse)
                {
                    if (Math.Abs(dx) < SystemParameters.MinimumHorizontalDragDistance && Math.Abs(dy) < SystemParameters.MinimumVerticalDragDistance) return;
                    glisse = true;
                    opaciteAvant = cadre.ReadLocalValue(UIElement.OpacityProperty);
                    transfoAvant = cadre.ReadLocalValue(UIElement.RenderTransformProperty);
                    planAvant = Panel.GetZIndex(cadre);
                    decalage = new TranslateTransform();
                    cadre.RenderTransform = cadre.RenderTransform is { } existante && existante != Transform.Identity
                        ? new TransformGroup { Children = { existante, decalage } }
                        : decalage;
                    cadre.Opacity = 0.8;
                    Panel.SetZIndex(cadre, 1000);
                    cadre.CaptureMouse();
                }
                if (decalage is not null)
                {
                    decalage.X = dx;
                    decalage.Y = dy;
                }
            };

            cadre.MouseLeftButtonUp += (_, e) =>
            {
                if (!enAppui) return;
                enAppui = false;
                if (!glisse) return;
                var parent = VisualTreeHelper.GetParent(cadre) as UIElement;
                var pos = parent is not null ? e.GetPosition(parent) : departPoint;
                RestaurerVisuel();
                var de = cadres.IndexOf(cadre);
                var vers = IndexSous(pos);
                if (de >= 0 && vers >= 0 && de != vers) DeplacerEtNotifier(de, vers);
            };

            cadre.LostMouseCapture += (_, _) =>
            {
                if (!glisse) return;
                enAppui = false;
                RestaurerVisuel();
            };

            cadre.KeyDown += (_, e) =>
            {
                if (ViseUnControleInteractif(e.OriginalSource as DependencyObject, cadre)) return;
                var index = cadres.IndexOf(cadre);
                if (index < 0) return;
                var actuelle = V.L(variable.Valeur);
                if (e.Key == Key.Space)
                {
                    e.Handled = true;
                    if (prisClavier is null)
                    {
                        prisClavier = index;
                        departClavier = new Liste(actuelle);
                        bougeClavier = false;
                        AutomationProperties.SetItemStatus(cadre, "pris");
                    }
                    else
                    {
                        var avaitBouge = bougeClavier;
                        prisClavier = null;
                        departClavier = null;
                        bougeClavier = false;
                        AutomationProperties.SetItemStatus(cadre, "");
                        if (avaitBouge && surOrdre is not null) Lancer(surOrdre);
                    }
                }
                else if (prisClavier is not null && e.Key is Key.Up or Key.Left or Key.Down or Key.Right)
                {
                    e.Handled = true;
                    var vers = index + (e.Key is Key.Up or Key.Left ? -1 : 1);
                    if (vers < 0 || vers >= actuelle.Count) return;
                    prisClavier = vers;
                    bougeClavier = true;
                    variable.Ecrire(DeplacerDans(actuelle, index, vers));
                }
                else if (prisClavier is not null && e.Key == Key.Escape)
                {
                    e.Handled = true;
                    var sauvegarde = departClavier;
                    prisClavier = null;
                    departClavier = null;
                    bougeClavier = false;
                    AutomationProperties.SetItemStatus(cadre, "");
                    if (sauvegarde is not null) variable.Ecrire(sauvegarde);
                }
            };
        }
    }

    /// <summary>« pour chaque … dans … avec deplacement : » : glisser-déposer à la souris, clavier (Espace, flèches, Échap) et boutons Monter / Descendre.</summary>
    public static FrameworkElement PourDeplacable(Signal variable, Func<object?> liste, Func<object?, int, UIElement?> ligne, Func<Task>? surOrdre = null, Panel? panneau = null)
    {
        var pile = panneau ?? new PileHumalis();
        var lue = new Calcul(liste);
        var etat = new EtatListeDeplacable(variable, surOrdre);
        new Effet(() =>
        {
            var elements = V.L(lue.Lire());
            pile.Children.Clear();
            var cadres = new List<FrameworkElement>(elements.Count);
            for (var i = 0; i < elements.Count; i++)
            {
                var contenu = ligne(elements[i], i);
                if (contenu is null) continue;
                var rang = i;
                var entree = new DockPanel { Background = Brushes.Transparent, Cursor = Cursors.Hand };
                var commandes = new StackPanel { Orientation = Orientation.Horizontal, VerticalAlignment = VerticalAlignment.Center, Margin = new Thickness(8, 0, 0, 0) };
                var monter = new Button { Content = "↑", Padding = new Thickness(6, 2, 6, 2), Margin = new Thickness(0, 0, 4, 0), IsEnabled = i > 0 };
                AutomationProperties.SetName(monter, "Monter");
                monter.Click += (_, _) => etat.DeplacerEtNotifier(rang, rang - 1);
                var descendre = new Button { Content = "↓", Padding = new Thickness(6, 2, 6, 2), IsEnabled = i < elements.Count - 1 };
                AutomationProperties.SetName(descendre, "Descendre");
                descendre.Click += (_, _) => etat.DeplacerEtNotifier(rang, rang + 1);
                commandes.Children.Add(monter);
                commandes.Children.Add(descendre);
                DockPanel.SetDock(commandes, Dock.Right);
                entree.Children.Add(commandes);
                entree.Children.Add(contenu);
                pile.Children.Add(entree);
                cadres.Add(entree);
            }
            etat.DefinirCadres(cadres);
        });
        return pile;
    }

    /// <summary>Un composant écrit en Humalis, monté une fois : ses valeurs suivent celles de la page.</summary>
    /// <summary>
    /// Les styles d'un dictionnaire XAML (« utiliser style "windows.xaml" sur windows »), par leur clé.
    /// Un style qui vise le type de l'élément s'y pose ; un style qui vise Border entoure l'élément d'un cadre.
    /// </summary>
    public static FrameworkElement StyleNatif(FrameworkElement element, params string[] cles)
    {
        var resultat = element;
        foreach (var cle in cles)
        {
            if (System.Windows.Application.Current?.TryFindResource(cle) is not Style style)
            {
                System.Diagnostics.Debug.WriteLine($"Humalis : le style « {cle} » est introuvable dans les dictionnaires XAML.");
                continue;
            }
            var cible = style.TargetType ?? typeof(FrameworkElement);
            FrameworkElement? habille = null;
            if (cible.IsInstanceOfType(resultat)) habille = resultat;
            else if (typeof(Border).IsAssignableFrom(cible)) resultat = habille = new Border { Child = resultat };
            else if (resultat is Decorator { Child: FrameworkElement enfant } && cible.IsInstanceOfType(enfant)) habille = enfant;
            if (habille is null)
            {
                System.Diagnostics.Debug.WriteLine($"Humalis : le style « {cle} » vise {cible.Name}, pas {resultat.GetType().Name}.");
                continue;
            }
            habille.Style = style;
            Completer(habille, style);
        }
        return resultat;
    }

    /// <summary>La valeur qu'un style (ou celui dont il part, BasedOn) donne à une propriété, par son nom.</summary>
    private static object? ValeurDuStyle(Style? style, string propriete)
    {
        for (var s = style; s is not null; s = s.BasedOn)
            foreach (var b in s.Setters)
                if (b is Setter setter && setter.Property.Name == propriete) return setter.Value;
        return null;
    }

    private static bool RessourceDuStyle(Style? style, string cle)
    {
        for (var s = style; s is not null; s = s.BasedOn) if (s.Resources.Contains(cle)) return true;
        return false;
    }

    private static Color Nuance(Color c, double t)
    {
        byte vers(byte v) => (byte)Math.Clamp(Math.Round(t >= 0 ? v + (255 - v) * t : v * (1 + t)), 0, 255);
        return Color.FromArgb(c.A, vers(c.R), vers(c.G), vers(c.B));
    }

    /// <summary>
    /// Ce qu'un style XAML oublie souvent, complété sans rien remplacer : un texte lisible sur le fond qu'il pose
    /// (en thème clair comme en sombre), et, pour un bouton, des couleurs de survol et d'appui tirées de son fond
    /// (le thème Fluent poserait les siennes, et le bouton disparaîtrait sous la souris).
    /// </summary>
    private static void Completer(FrameworkElement element, Style style)
    {
        if (ValeurDuStyle(style, "Background") is not SolidColorBrush fond) return;
        var clair = (0.2126 * fond.Color.R + 0.7152 * fond.Color.G + 0.0722 * fond.Color.B) / 255 > 0.55;
        var premierPlan = ValeurDuStyle(style, "Foreground") as Brush;
        if (premierPlan is null)
        {
            premierPlan = new SolidColorBrush(clair ? Color.FromRgb(0x1B, 0x1B, 0x1B) : Colors.White);
            if (element is Control c) c.Foreground = premierPlan;
            else if (element is TextBlock t) t.Foreground = premierPlan;
            else TextElement.SetForeground(element, premierPlan);
        }
        if (element is not System.Windows.Controls.Primitives.ButtonBase) return;
        void poser(string cle, object valeur) { if (!RessourceDuStyle(style, cle) && !element.Resources.Contains(cle)) element.Resources[cle] = valeur; }
        poser("ButtonBackgroundPointerOver", new SolidColorBrush(Nuance(fond.Color, clair ? -0.06 : 0.10)));
        poser("ButtonBackgroundPressed", new SolidColorBrush(Nuance(fond.Color, clair ? -0.12 : -0.10)));
        poser("ButtonForegroundPointerOver", premierPlan);
        poser("ButtonForegroundPressed", premierPlan);
    }

    /// <summary>Une vue C# écrite à la main : recréée quand une valeur qu'elle reçoit change.</summary>
    public static FrameworkElement Natif(Func<FrameworkElement> creer)
    {
        var zone = new ContentControl { Focusable = false, IsTabStop = false, HorizontalContentAlignment = HorizontalAlignment.Stretch };
        new Effet(() => zone.Content = creer());
        return zone;
    }

    public static FrameworkElement Composant(Func<ComposantHumalis> creer)
    {
        var zone = new ContentControl { Focusable = false, IsTabStop = false, HorizontalContentAlignment = HorizontalAlignment.Stretch };
        new Effet(() => zone.Content = Effet.SansSuivre(creer).Monter());
        return zone;
    }

    /// <summary>« ligne avec nom "…" et cliquable : » : tout le bloc se clique. Derrière lui, un vrai bouton pour le clavier et le Narrateur ;
    /// un bouton, un lien ou un champ du bloc garde son propre clic.</summary>
    public static FrameworkElement Cliquable(FrameworkElement contenu, Func<string> nom, Func<Task>? action, string id)
    {
        var bouton = new Button
        {
            HorizontalAlignment = HorizontalAlignment.Stretch, VerticalAlignment = VerticalAlignment.Stretch,
            Template = (ControlTemplate)System.Windows.Markup.XamlReader.Parse("<ControlTemplate xmlns=\"http://schemas.microsoft.com/winfx/2006/xaml/presentation\" TargetType=\"Button\"><Border Background=\"Transparent\"/></ControlTemplate>"),
        };
        AutomationProperties.SetAutomationId(bouton, id);
        new Effet(() => AutomationProperties.SetName(bouton, nom()));
        var grille = new Grid { Cursor = Cursors.Hand, Background = Brushes.Transparent, HorizontalAlignment = contenu.HorizontalAlignment, VerticalAlignment = contenu.VerticalAlignment, Margin = contenu.Margin };
        contenu.Margin = new Thickness(0);
        grille.Children.Add(bouton);
        grille.Children.Add(contenu);
        if (action is null) return grille;
        bouton.Click += (_, e) => { e.Handled = true; Lancer(action); };
        // Un texte ou une image du bloc est devant le bouton : son clic remonte jusqu'ici. Celui d'un bouton ou d'un champ est déjà pris.
        contenu.MouseLeftButtonUp += (_, e) => { if (e.Handled) return; e.Handled = true; Lancer(action); };
        return grille;
    }

    /// <summary>« quand l'utilisateur clique sur » une image ou un texte : il devient un bouton pour le clavier aussi.</summary>
    public static FrameworkElement AuClic(FrameworkElement element, Func<Task> action)
    {
        element.Cursor = Cursors.Hand;
        element.Focusable = true;
        element.MouseLeftButtonUp += (_, e) => { e.Handled = true; Lancer(action); };
        element.KeyDown += (_, e) => { if (e.Key is Key.Enter or Key.Space) { e.Handled = true; Lancer(action); } };
        return element;
    }

    public static FrameworkElement AuSurvol(FrameworkElement element, Func<Task> action)
    {
        element.MouseEnter += (_, _) => Lancer(action);
        return element;
    }

    /// <summary>Un tableau : une ligne d'en-têtes, puis une ligne par rangée.</summary>
    public static FrameworkElement Tableau(Func<string>[] colonnes, Func<string>[][] rangees)
    {
        var grille = new Grid();
        for (var i = 0; i < colonnes.Length; i++) grille.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
        for (var r = 0; r <= rangees.Length; r++) grille.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
        void Cellule(Func<string> texte, int ligne, int colonne, bool entete)
        {
            var t = Texte(texte);
            t.Margin = new Thickness(0, 4, 12, 4);
            if (entete) t.FontWeight = FontWeights.SemiBold;
            Grid.SetRow(t, ligne);
            Grid.SetColumn(t, colonne);
            grille.Children.Add(t);
        }
        for (var c = 0; c < colonnes.Length; c++) Cellule(colonnes[c], 0, c, true);
        for (var r = 0; r < rangees.Length; r++)
            for (var c = 0; c < Math.Min(colonnes.Length, rangees[r].Length); c++) Cellule(rangees[r][c], r + 1, c, false);
        return grille;
    }

    /// <summary>« montrer » et « cacher » : l'élément reste à sa place, visible ou non.</summary>
    public static FrameworkElement Visible(Func<bool> visible, FrameworkElement element)
    {
        new Effet(() => element.Visibility = visible() ? Visibility.Visible : Visibility.Collapsed);
        return element;
    }

    // ─── Textes ──────────────────────────────────────────────────────────

    private static readonly double[] taillesTitres = { 32, 26, 21, 18, 16, 14 };

    public static TextBlock Titre(int niveau, Func<string> texte, string? id = null)
    {
        var t = Texte(texte, id);
        t.FontSize = taillesTitres[Math.Clamp(niveau, 1, 6) - 1];
        t.FontWeight = niveau <= 2 ? FontWeights.Bold : FontWeights.SemiBold;
        if (Polices.Titres is { } police) t.FontFamily = police;
        if (Polices.GraisseTitres is { } graisse) t.FontWeight = graisse;
        AutomationProperties.SetHeadingLevel(t, (AutomationHeadingLevel)Math.Clamp(niveau, 1, 9));
        return t;
    }

    public static TextBlock Texte(Func<string> texte, string? id = null)
    {
        var t = new TextBlock { TextWrapping = TextWrapping.Wrap };
        if (id is not null) AutomationProperties.SetAutomationId(t, id);
        new Effet(() => t.Text = texte());
        return t;
    }

    /// <summary>Un bloc de code : police à chasse fixe, sur un fond.</summary>
    public static FrameworkElement Code(string code) => new Border
    {
        Padding = new Thickness(12), CornerRadius = new CornerRadius(6), Background = Apparence.FondDiscret,
        Child = new TextBlock { Text = code, FontFamily = Polices.Code, TextWrapping = TextWrapping.Wrap },
    };

    // ─── Agir ────────────────────────────────────────────────────────────

    /// <summary>L'application revient devant : la suite ne se passe plus dans le navigateur.</summary>
    public static void PasserDevant() => FenetrePrincipale.Courante?.PasserDevant();

    /// <summary>Lance une action : les changements du début sont regroupés, une erreur devient un message.</summary>
    public static async void Lancer(Func<Task>? action)
    {
        if (action is null) return;
        try
        {
            Task? tache = null;
            Effet.APart(() => Effet.Lot(() => tache = action()));
            if (tache is not null) await tache;
        }
        catch (ErreurHumalis e) { Messages.Afficher(e.Message, "erreur"); }
        // Le geste d'une session finie pendant sa demande : il s'arrête là, il n'y a rien à dire.
        catch (OperationCanceledException) { }
        catch (Exception e)
        {
            // Rattrapée pour ne pas fermer l'application, mais signalée : journal avec la ligne Humalis, et « quand une erreur arrive ».
            HumalisLignes.Rattrapee(e);
            Messages.Afficher("Une erreur est survenue : " + e.Message, "erreur");
        }
    }

    /// <summary>Un élément qui se clique (un avatar visé par son nom) : un vrai bouton, sans cadre, lu sous ce nom.</summary>
    public static Button BoutonAutour(FrameworkElement contenu, Func<Task>? clic, Func<string> nom, string? id = null)
    {
        var b = new Button { Content = contenu, HorizontalAlignment = HorizontalAlignment.Left, Padding = new Thickness(0), BorderThickness = new Thickness(0), Background = Brushes.Transparent, Cursor = Cursors.Hand };
        if (id is not null) AutomationProperties.SetAutomationId(b, id);
        new Effet(() => AutomationProperties.SetName(b, nom()));
        b.Click += (_, _) => Lancer(clic);
        return b;
    }

    /// <summary>Un bouton ; « nom » (« avec description "…" ») est lu par le Narrateur à la place du texte.</summary>
    public static Button Bouton(Func<string> texte, Func<Task>? clic, string? id = null, Func<bool>? desactive = null, string? icone = null, bool principal = false, Func<string>? nom = null, Func<bool>? enfonce = null, string etatEnfonce = "enfoncé", Func<string>? iconeChoisie = null, bool iconeSeule = false)
    {
        var libelle = new TextBlock { TextWrapping = TextWrapping.Wrap };
        new Effet(() => libelle.Text = texte());
        object contenu = libelle;
        if (icone is not null || iconeChoisie is not null)
        {
            var glyphe = Icones.Element(icone ?? "", iconeSeule ? 16 : 14);
            // « icone ("soleil" si theme est sombre sinon "lune") » : le même glyphe, redessiné quand le choix change.
            if (iconeChoisie is not null) new Effet(() => glyphe.Nom = iconeChoisie());
            if (iconeSeule)
            {
                // « bouton icone "…" avec nom "…" » : seule l'icône se voit ; le nom (ou la description) est lu par le Narrateur.
                contenu = glyphe;
            }
            else
            {
                var avecIcone = new StackPanel { Orientation = Orientation.Horizontal };
                glyphe.Margin = new Thickness(0, 0, 8, 0);
                avecIcone.Children.Add(glyphe);
                avecIcone.Children.Add(libelle);
                contenu = avecIcone;
            }
        }
        var b = new Button { Content = contenu, HorizontalAlignment = HorizontalAlignment.Left, Padding = iconeSeule ? new Thickness(8, 6, 8, 6) : new Thickness(16, 6, 16, 6) };
        if (principal) b.SetResourceReference(FrameworkElement.StyleProperty, "AccentButtonStyle");
        if (id is not null) AutomationProperties.SetAutomationId(b, id);
        new Effet(() => AutomationProperties.SetName(b, (nom ?? texte)()));
        if (desactive is not null) new Effet(() => b.IsEnabled = !desactive());
        if (enfonce is not null)
        {
            // « avec enfonce si … » : l'état est lu par le Narrateur, et le bouton prend le style d'accent.
            new Effet(() =>
            {
                var oui = enfonce();
                AutomationProperties.SetItemStatus(b, oui ? etatEnfonce : "");
                if (oui) b.SetResourceReference(FrameworkElement.StyleProperty, "AccentButtonStyle");
                else if (!principal) b.ClearValue(FrameworkElement.StyleProperty);
            });
        }
        b.Click += (_, _) => Lancer(clic);
        return b;
    }

    /// <summary>Un lien : vers une page de l'application, ou une adresse externe ouverte par le navigateur.</summary>
    public static FrameworkElement Lien(Func<string> texte, Func<Task>? aller, string? id = null)
    {
        var run = new Run();
        new Effet(() => run.Text = texte());
        var lien = new Hyperlink(run);
        lien.Click += (_, _) => Lancer(aller);
        var t = new TextBlock(lien) { TextWrapping = TextWrapping.Wrap };
        if (id is not null) AutomationProperties.SetAutomationId(t, id);
        return t;
    }

    /// <summary>Ouvre une adresse externe : https, http, mailto et tel seulement.</summary>
    public static Task OuvrirExterne(string adresse)
    {
        // « /images/logo.svg » : un fichier du site, qui n'est pas dans l'application ; il s'ouvre sur le site en
        // ligne (bloc « site : », ligne « adresse »), sinon sur le serveur.
        var lue = adresse.Trim();
        var site = Configuration.AdresseDuSite.Length > 0 ? Configuration.AdresseDuSite : Configuration.Serveur.TrimEnd('/');
        var propre = lue.StartsWith("/") && !lue.StartsWith("//") ? site + lue : lue;
        // Une adresse venue d'une donnée : vérifiée et normalisée avant de quitter l'application (AdresseExterne.cs).
        if (AdresseExterneHumalis.Verifier(propre, out var raison) is not { } sure)
        {
            Messages.Afficher(raison, "erreur");
            return Task.CompletedTask;
        }
        try { Process.Start(new ProcessStartInfo(sure) { UseShellExecute = true }); }
        catch (Exception) { Messages.Afficher("Ce lien n'a pas pu s'ouvrir.", "erreur"); }
        return Task.CompletedTask;
    }

    // ─── Images ──────────────────────────────────────────────────────────

    /// <summary>Une image du projet (copiée dans l'application) ou d'une adresse https.</summary>
    /// <summary>Les images agrandies en ce moment : tant qu'il y en a une, glisser la déplace au lieu de tourner la page.</summary>
    private static int imagesAgrandies;

    /// <summary>« glisse vers la gauche sur "x" » : un geste d'au moins 50 points, plus long dans son sens que dans l'autre (doigt ou souris).</summary>
    public static FrameworkElement Glisser(FrameworkElement element, Func<Task>? gauche, Func<Task>? droite, Func<Task>? haut, Func<Task>? bas)
    {
        Point? depart = null;
        void Fin(Point arrivee)
        {
            if (depart is not Point d) return;
            depart = null;
            if (imagesAgrandies > 0) return;
            var dx = arrivee.X - d.X;
            var dy = arrivee.Y - d.Y;
            if (Math.Max(Math.Abs(dx), Math.Abs(dy)) < 50) return;
            if (Math.Abs(dx) > Math.Abs(dy)) Lancer(dx < 0 ? gauche : droite);
            else Lancer(dy < 0 ? haut : bas);
        }
        element.PreviewMouseLeftButtonDown += (_, e) => depart = e.GetPosition(element);
        element.PreviewMouseLeftButtonUp += (_, e) => Fin(e.GetPosition(element));
        element.PreviewTouchDown += (_, e) => depart = e.GetTouchPoint(element).Position;
        element.PreviewTouchUp += (_, e) => Fin(e.GetTouchPoint(element).Position);
        return element;
    }

    /// <summary>« zoom » : Ctrl + molette, double clic ou pincer ; de 1 à 4 fois. Agrandie, l'image se déplace ; elle revient quand sa source change.</summary>
    public static FrameworkElement Zoom(FrameworkElement image)
    {
        var echelle = new ScaleTransform(1, 1);
        var decalage = new TranslateTransform();
        var transformations = new TransformGroup();
        transformations.Children.Add(echelle);
        transformations.Children.Add(decalage);
        image.RenderTransform = transformations;
        image.RenderTransformOrigin = new Point(0.5, 0.5);
        var cadre = new Border { ClipToBounds = true, Child = image, IsManipulationEnabled = true, Background = Brushes.Transparent };
        var agrandie = false;
        void Regler(double niveau)
        {
            niveau = Math.Clamp(niveau, 1, 4);
            echelle.ScaleX = echelle.ScaleY = niveau;
            if (niveau == 1) decalage.X = decalage.Y = 0;
            var avant = agrandie;
            agrandie = niveau > 1;
            if (avant != agrandie) imagesAgrandies += agrandie ? 1 : -1;
        }
        cadre.PreviewMouseWheel += (_, e) =>
        {
            if ((Keyboard.Modifiers & ModifierKeys.Control) == 0) return;
            Regler(echelle.ScaleX * (e.Delta > 0 ? 1.2 : 1 / 1.2));
            e.Handled = true;
        };
        Point? prise = null;
        cadre.PreviewMouseLeftButtonDown += (_, e) =>
        {
            if (e.ClickCount == 2) { Regler(agrandie ? 1 : 2); e.Handled = true; return; }
            prise = e.GetPosition(cadre);
        };
        cadre.MouseMove += (_, e) =>
        {
            if (!agrandie || e.LeftButton != MouseButtonState.Pressed || prise is not Point p) return;
            var q = e.GetPosition(cadre);
            decalage.X += q.X - p.X;
            decalage.Y += q.Y - p.Y;
            prise = q;
        };
        cadre.MouseLeftButtonUp += (_, _) => prise = null;
        cadre.ManipulationStarting += (_, e) => e.ManipulationContainer = cadre;
        cadre.ManipulationDelta += (_, e) =>
        {
            Regler(echelle.ScaleX * e.DeltaManipulation.Scale.X);
            if (agrandie) { decalage.X += e.DeltaManipulation.Translation.X; decalage.Y += e.DeltaManipulation.Translation.Y; }
            e.Handled = true;
        };
        if (image is System.Windows.Controls.Image dessin)
            System.ComponentModel.DependencyPropertyDescriptor.FromProperty(System.Windows.Controls.Image.SourceProperty, typeof(System.Windows.Controls.Image)).AddValueChanged(dessin, (_, _) => Regler(1));
        return cadre;
    }

    public static FrameworkElement Image(Func<string> source, string description, string? id = null)
    {
        var image = new ImageHumalis { Stretch = Stretch.Uniform, StretchDirection = StretchDirection.DownOnly, HorizontalAlignment = HorizontalAlignment.Left };
        AutomationProperties.SetName(image, description);
        if (id is not null) AutomationProperties.SetAutomationId(image, id);
        new Effet(() =>
        {
            var chemin = source();
            // Une image de décor, sans description, ne laisse rien.
            void Manquer() { image.Source = null; if (description.Length > 0) image.Manque = description; }
            image.Manque = null;
            try
            {
                // L'image est écrite dans son adresse : une photo gardée avec les données, un dessin fait par le programme.
                if (chemin.StartsWith("data:", StringComparison.OrdinalIgnoreCase))
                {
                    if (AdresseData.Lire(chemin) is not { } lue) { Manquer(); return; }
                    image.Source = lue.Sorte == "image/svg+xml" ? Svg.Lire(new System.IO.MemoryStream(lue.Octets)) : ImagesHumalis.Lire(lue.Octets);
                    return;
                }
                var distante = chemin.StartsWith("https://", StringComparison.Ordinal) || chemin.StartsWith("http://", StringComparison.Ordinal);
                var locale = chemin.StartsWith("file:", StringComparison.Ordinal);
                var uri = distante || locale ? new Uri(chemin) : new Uri("pack://application:,,,/Ressources/" + chemin.TrimStart('.', '/').Replace('\\', '/'));
                if (locale) Chemins.DeCetteMachine(uri.LocalPath);
                if (chemin.Length == 0) image.Source = null;
                else if (chemin.Split('?')[0].EndsWith(".svg", StringComparison.OrdinalIgnoreCase))
                {
                    // Un SVG : WPF ne le lit pas, la bibliothèque en fait un dessin vectoriel.
                    if (distante) _ = ChargerSvg(image, uri, Manquer);
                    else if (locale) { using var flux = System.IO.File.OpenRead(uri.LocalPath); image.Source = Svg.Lire(flux); }
                    else image.Source = System.Windows.Application.GetResourceStream(uri) is { } ressource ? Svg.Lire(ressource.Stream) : null;
                }
                else if (distante) ImagesHumalis.Poser(image, uri, telechargeur, Manquer);
                else image.Source = ImagesHumalis.Ouvrir(uri);
                if (chemin.Length > 0 && !distante && image.Source is null) Manquer();
            }
            catch (Exception) { Manquer(); }
        });
        return image;
    }

    private static readonly System.Net.Http.HttpClient telechargeur = new() { Timeout = TimeSpan.FromSeconds(20) };

    private static async Task ChargerSvg(System.Windows.Controls.Image image, Uri uri, Action manquer)
    {
        try
        {
            const int MaxSvgOctets = 16 * 1024 * 1024;
            using var reponse = await telechargeur.GetAsync(uri, System.Net.Http.HttpCompletionOption.ResponseHeadersRead);
            reponse.EnsureSuccessStatusCode();
            if (reponse.Content.Headers.ContentLength is long cl && cl > MaxSvgOctets) { manquer(); return; }
            using var flux = await reponse.Content.ReadAsStreamAsync();
            var copie = new System.IO.MemoryStream();
            var tampon = new byte[64 * 1024];
            while (true)
            {
                int n = await flux.ReadAsync(tampon, 0, tampon.Length);
                if (n == 0) break;
                if (copie.Length + n > MaxSvgOctets) { manquer(); return; }
                copie.Write(tampon, 0, n);
            }
            copie.Position = 0;
            image.Source = Svg.Lire(copie);
        }
        catch (Exception) { manquer(); }
    }

    // ─── Champs ──────────────────────────────────────────────────────────

    private static TextBlock Libelle(string texte) => new() { Text = texte, Margin = new Thickness(0, 0, 0, 4), TextWrapping = TextWrapping.Wrap };

    /// <summary>Un texte gris tant que le champ est vide.</summary>
    private static FrameworkElement AvecIndice(Control champ, Func<bool> vide, string? indice)
    {
        if (string.IsNullOrEmpty(indice)) return champ;
        var grille = new Grid();
        grille.Children.Add(champ);
        var gris = new TextBlock { Text = indice, IsHitTestVisible = false, Opacity = 0.55, Margin = new Thickness(12, 0, 12, 0), VerticalAlignment = champ is TextBox { AcceptsReturn: true } ? VerticalAlignment.Top : VerticalAlignment.Center };
        if (champ is TextBox { AcceptsReturn: true }) gris.Margin = new Thickness(12, 8, 12, 0);
        grille.Children.Add(gris);
        void MettreAJour() => gris.Visibility = vide() ? Visibility.Visible : Visibility.Collapsed;
        champ.GotFocus += (_, _) => MettreAJour();
        if (champ is TextBox tb) tb.TextChanged += (_, _) => MettreAJour();
        if (champ is PasswordBox pb) pb.PasswordChanged += (_, _) => MettreAJour();
        MettreAJour();
        return grille;
    }

    /// <summary>« avec valeur … » : ce que le champ contient au départ, selon sa sorte.</summary>
    public static object? Depart(object? v, string sorte) => sorte == "case" ? V.B(v) : sorte == "nombre" ? (v is null ? null : V.N(v)) : V.T(v);

    /// <summary>
    /// Un champ : son libellé au-dessus, et la saisie qui convient à sa sorte. La valeur vit dans un Signal :
    /// la page la lit, « vider champ » ou « avec valeur » l'écrivent.
    /// </summary>
    /// « champ code » : chasse fixe, sans vérification d'orthographe ; Tab écrit quatre espaces, Maj+Tab en retire
    /// jusqu'à quatre au début de la ligne, Échap puis Tab laisse Tab passer au contrôle suivant.
    static void ZoneDeCode(TextBox t)
    {
        t.AcceptsReturn = true;
        t.TextWrapping = TextWrapping.NoWrap;
        t.MinHeight = 240;
        t.VerticalContentAlignment = VerticalAlignment.Top;
        t.HorizontalScrollBarVisibility = ScrollBarVisibility.Auto;
        t.VerticalScrollBarVisibility = ScrollBarVisibility.Auto;
        t.FontFamily = Polices.Code;
        SpellCheck.SetIsEnabled(t, false);
        var sortie = false;
        t.PreviewKeyDown += (_, e) =>
        {
            if (e.Key == Key.Escape) { sortie = true; return; }
            if (e.Key != Key.Tab || (Keyboard.Modifiers & (ModifierKeys.Control | ModifierKeys.Alt)) != 0)
            {
                if (e.Key != Key.LeftShift && e.Key != Key.RightShift) sortie = false;
                return;
            }
            if (sortie) { sortie = false; return; }
            e.Handled = true;
            if ((Keyboard.Modifiers & ModifierKeys.Shift) != 0)
            {
                var curseur = t.CaretIndex;
                var debutLigne = curseur == 0 ? 0 : t.Text.LastIndexOf('\n', curseur - 1) + 1;
                var retire = 0;
                while (retire < 4 && debutLigne + retire < t.Text.Length && t.Text[debutLigne + retire] == ' ') retire++;
                if (retire == 0) return;
                t.Text = t.Text.Remove(debutLigne, retire);
                t.CaretIndex = Math.Max(debutLigne, curseur - retire);
            }
            else
            {
                var debut = t.SelectionStart;
                t.SelectedText = "    ";
                t.CaretIndex = debut + 4;
            }
        };
        t.LostKeyboardFocus += (_, _) => sortie = false;
    }

    /// <summary>« avec interrupteur » : une glissière et son texte ; le Narrateur dit son nom et son état.</summary>
    private static ToggleButton Interrupteur(string libelle)
    {
        var rond = new System.Windows.Shapes.Ellipse { Width = 12, Height = 12, Margin = new Thickness(3, 0, 3, 0), VerticalAlignment = VerticalAlignment.Center };
        var piste = new Border { Width = 40, Height = 20, CornerRadius = new CornerRadius(10), BorderThickness = new Thickness(1), Child = rond, Margin = new Thickness(0, 0, 8, 0), VerticalAlignment = VerticalAlignment.Center };
        var contenu = new StackPanel { Orientation = Orientation.Horizontal };
        contenu.Children.Add(piste);
        contenu.Children.Add(new TextBlock { Text = libelle, VerticalAlignment = VerticalAlignment.Center });
        var t = new ToggleButton
        {
            Content = contenu, HorizontalAlignment = HorizontalAlignment.Left, Padding = new Thickness(2),
            Template = (ControlTemplate)System.Windows.Markup.XamlReader.Parse("<ControlTemplate xmlns=\"http://schemas.microsoft.com/winfx/2006/xaml/presentation\" TargetType=\"ToggleButton\"><Border Background=\"Transparent\" Padding=\"{TemplateBinding Padding}\"><ContentPresenter/></Border></ControlTemplate>"),
        };
        AutomationProperties.SetName(t, libelle);
        void Dessiner()
        {
            var allume = t.IsChecked == true;
            var sombre = Apparence.Sombre;
            rond.HorizontalAlignment = allume ? HorizontalAlignment.Right : HorizontalAlignment.Left;
            piste.Background = allume ? Apparence.Accent : Apparence.Pinceau(sombre ? "#2B2B2B" : "#F3F3F3");
            // Hors service, tout pâlit ; sinon le rond et le bord gardent un contraste franc avec la page.
            piste.BorderBrush = allume ? Apparence.Accent : Apparence.Pinceau(sombre ? "#9E9E9E" : "#767676");
            rond.Fill = allume ? Brushes.White : Apparence.Pinceau(sombre ? "#D4D4D8" : "#5A5A5E");
            contenu.Opacity = t.IsEnabled ? 1 : 0.5;
        }
        t.Checked += (_, _) => Dessiner();
        t.Unchecked += (_, _) => Dessiner();
        t.IsEnabledChanged += (_, _) => Dessiner();
        new Effet(Dessiner);
        return t;
    }

    public static FrameworkElement Champ(string id, string libelle, Signal valeur, string sorte = "texte", string? indice = null, Func<object?>? parmi = null, Func<object?>? etiquettes = null, Func<bool>? desactive = null, Action? entree = null, Func<object?>? depart = null, Action? change = null, bool interrupteur = false, bool sansLibelle = false, bool nu = false, Action<Control>? colle = null)
    {
        // « quand l'utilisateur change … » : ce que la personne choisit, jamais ce que la page pose dans le champ.
        var posee = false;
        void Poser(Action poser) { var avant = posee; posee = true; try { poser(); } finally { posee = avant; } }
        void Choisir(object? choisie)
        {
            if (posee) return;
            var nouvelle = V.T(valeur.Valeur) != V.T(choisie);
            valeur.Ecrire(choisie);
            if (nouvelle) change?.Invoke();
        }
        // « "Haute" valeur "haute" » : chaque valeur, et ce que la personne lit (la valeur elle-même sans texte à part).
        List<ChoixPossible> Choix()
        {
            var valeurs = V.L(parmi?.Invoke()).Select(V.T).ToList();
            var textes = etiquettes is null ? valeurs : V.L(etiquettes()).Select(V.T).ToList();
            return valeurs.Select((v, i) => new ChoixPossible(v, i < textes.Count ? textes[i] : v)).ToList();
        }
        if (depart is not null)
        {
            // « avec valeur … » : le champ suit cette valeur tant qu'il lui est égal, comme sur le site. Ce que la personne tape
            // n'est pas repris ; si l'événement range la saisie dans la même variable, le champ la suit encore (un message envoyé le vide).
            var suivie = Depart(null, sorte);
            new Effet(() =>
            {
                var avant = suivie;
                suivie = Depart(depart(), sorte);
                if (V.Egal(valeur.Valeur, avant)) valeur.Ecrire(suivie);
            });
        }
        Control saisie;
        switch (sorte)
        {
            case "case":
            {
                ToggleButton c = interrupteur ? Interrupteur(nu ? "" : libelle) : new CheckBox { Content = libelle };
                c.Checked += (_, _) => Choisir(true);
                c.Unchecked += (_, _) => Choisir(false);
                new Effet(() => { var v = V.B(valeur.Lire()); Poser(() => c.IsChecked = v); });
                saisie = c;
                break;
            }
            case "liste":
            {
                var c = new ComboBox { MinWidth = 200, HorizontalAlignment = HorizontalAlignment.Left };
                // La liste refaite (une autre langue) perd un instant son choix : la valeur gardée le redonne.
                new Effet(() =>
                {
                    var actuel = V.T(valeur.Lire());
                    var choix = Choix();
                    Poser(() =>
                    {
                        if (c.ItemsSource is not List<ChoixPossible> avant || !avant.SequenceEqual(choix)) c.ItemsSource = choix;
                        c.SelectedItem = choix.FirstOrDefault(x => x.Valeur == actuel);
                    });
                });
                c.SelectionChanged += (_, _) => { if (c.SelectedItem is ChoixPossible s) Choisir(s.Valeur); };
                saisie = c;
                break;
            }
            case "choix":
            {
                var groupe = new PileHumalis { Ecart = 4 };
                new Effet(() =>
                {
                    groupe.Children.Clear();
                    var actuel = V.T(valeur.Lire());
                    foreach (var (option, texte) in Choix())
                    {
                        var r = new RadioButton { Content = texte, GroupName = id, IsChecked = option == actuel };
                        r.Checked += (_, _) => Choisir(option);
                        groupe.Children.Add(r);
                    }
                });
                var bloc = new PileHumalis { Ecart = 0 };
                bloc.Children.Add(Libelle(libelle));
                bloc.Children.Add(groupe);
                AutomationProperties.SetAutomationId(bloc, id);
                if (desactive is not null) new Effet(() => groupe.IsEnabled = !desactive());
                return bloc;
            }
            case "date":
            {
                var d = new DatePicker { HorizontalAlignment = HorizontalAlignment.Left, MinWidth = 200 };
                d.SelectedDateChanged += (_, _) => Choisir(d.SelectedDate?.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture) ?? "");
                new Effet(() =>
                {
                    var texte = V.T(valeur.Lire());
                    DateTime? choisie = DateTime.TryParseExact(texte, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var jour) ? jour : null;
                    Poser(() => d.SelectedDate = choisie);
                });
                saisie = d;
                break;
            }
            case "heure":
            {
                var h = new ChoixHeureHumalis(valeur, t => Choisir(t), indice, nu);
                AutomationProperties.SetName(h.Saisie, libelle);
                saisie = h;
                break;
            }
            case "motDePasse":
            {
                var p = new PasswordBox();
                p.PasswordChanged += (_, _) => valeur.Ecrire(p.Password);
                new Effet(() => { var v = V.T(valeur.Lire()); if (p.Password != v) p.Password = v; });
                saisie = p;
                break;
            }
            default:
            {
                var t = new TextBox();
                if (sorte == "texteLong") { t.AcceptsReturn = true; t.TextWrapping = TextWrapping.Wrap; t.MinHeight = 96; t.VerticalContentAlignment = VerticalAlignment.Top; }
                if (sorte == "code") ZoneDeCode(t);
                if (sorte == "nombre")
                {
                    t.TextChanged += (_, _) => valeur.Ecrire(V.EstNombre(t.Text) ? V.LireNombre(t.Text) : t.Text.Trim().Length == 0 ? null : valeur.Valeur);
                    new Effet(() => { var v = valeur.Lire(); if (V.LireNombre(t.Text) != V.N(v) || (v is null && t.Text.Length > 0)) t.Text = v is null ? "" : V.T(v); });
                }
                else
                {
                    t.TextChanged += (_, _) => valeur.Ecrire(t.Text);
                    new Effet(() => { var v = V.T(valeur.Lire()); if (t.Text != v) Poser(() => t.Text = v); });
                }
                saisie = t;
                break;
            }
        }
        AutomationProperties.SetAutomationId(saisie, id);
        AutomationProperties.SetName(saisie, libelle);
        if (desactive is not null) new Effet(() => saisie.IsEnabled = !desactive());
        colle?.Invoke(saisie);
        if (entree is not null && sorte != "texteLong" && sorte != "code")
            saisie.KeyDown += (_, e) => { if (e.Key == Key.Enter) { e.Handled = true; entree(); } };
        if (sorte == "case") return saisie;
        // Dans une page dessinée, le libellé et l'indice viennent du CSS.
        if (nu) return saisie is PasswordBox seul ? AvecOeil(seul, seul, valeur, libelle, desactive, entree) : saisie;
        var pile = new PileHumalis { Ecart = 0 };
        // Un libellé que le style cache : le Narrateur le lit toujours (son nom est sur la saisie).
        if (!sansLibelle) pile.Children.Add(Libelle(libelle));
        var lue = AvecIndice(saisie, () => saisie switch { TextBox t => t.Text.Length == 0, PasswordBox p => p.Password.Length == 0, _ => false }, indice);
        pile.Children.Add(saisie is PasswordBox secret ? AvecOeil(secret, lue, valeur, libelle, desactive, entree) : lue);
        return pile;
    }

    private static readonly Signal tourSecrets = new(0.0);
    /// <summary>Un mot de passe montré se cache de nouveau dès qu'un événement le lit (l'envoi du formulaire, la connexion).</summary>
    public static void CacherSecrets() => tourSecrets.Ecrire(V.N(tourSecrets.Valeur) + 1);

    /// <summary>L'œil d'un mot de passe : montrer ce qu'on a tapé, puis le cacher.</summary>
    private static FrameworkElement AvecOeil(PasswordBox cache, FrameworkElement lue, Signal valeur, string libelle, Func<bool>? desactive, Action? entree)
    {
        var grille = new Grid();
        cache.Padding = new Thickness(cache.Padding.Left, cache.Padding.Top, 40, cache.Padding.Bottom);
        var clair = new TextBox { Visibility = Visibility.Collapsed, Padding = cache.Padding };
        AutomationProperties.SetName(clair, libelle);
        clair.TextChanged += (_, _) => { if (clair.Visibility == Visibility.Visible) valeur.Ecrire(clair.Text); };
        new Effet(() => { var v = V.T(valeur.Lire()); if (clair.Visibility == Visibility.Visible && clair.Text != v) clair.Text = v; });
        if (entree is not null) clair.KeyDown += (_, e) => { if (e.Key == Key.Enter) { e.Handled = true; entree(); } };
        var dessin = new TextBlock { FontFamily = Icones.Police, FontSize = 14, VerticalAlignment = VerticalAlignment.Center };
        var oeil = new Button { Content = dessin, Width = 32, Height = 28, Padding = new Thickness(0), Margin = new Thickness(0, 0, 4, 0), Background = Brushes.Transparent, BorderThickness = new Thickness(0), HorizontalAlignment = HorizontalAlignment.Right, VerticalAlignment = VerticalAlignment.Center };
        void Montrer(bool visible)
        {
            var avaitLeFocus = cache.IsKeyboardFocusWithin || clair.IsKeyboardFocusWithin;
            // Caché, le texte en clair ne reste nulle part dans la fenêtre.
            clair.Visibility = visible ? Visibility.Visible : Visibility.Collapsed;
            clair.Text = visible ? V.T(valeur.Valeur) : "";
            lue.Visibility = visible ? Visibility.Hidden : Visibility.Visible;
            dessin.Text = visible ? "\uED1A" : "\uE890";
            var nom = visible ? "Masquer le mot de passe" : "Afficher le mot de passe";
            oeil.ToolTip = nom;
            AutomationProperties.SetName(oeil, nom);
            if (!avaitLeFocus) return;
            if (visible) { clair.Focus(); clair.CaretIndex = clair.Text.Length; } else cache.Focus();
        }
        oeil.Click += (_, _) => Montrer(clair.Visibility != Visibility.Visible);
        new Effet(() => { tourSecrets.Lire(); Montrer(false); });
        if (desactive is not null) new Effet(() => { clair.IsEnabled = !desactive(); oeil.IsEnabled = !desactive(); });
        grille.Children.Add(lue);
        grille.Children.Add(clair);
        grille.Children.Add(oeil);
        return grille;
    }

    // ─── Éléments d'une ligne ────────────────────────────────────────────

    public static FrameworkElement IconeAuChoix(Func<string> nom)
    {
        var icone = Icones.Element("", 20);
        new Effet(() => icone.Nom = nom());
        return icone;
    }

    public static FrameworkElement Badge(Func<string> texte) => new Border
    {
        Background = Apparence.Accent, CornerRadius = new CornerRadius(999), Padding = new Thickness(8, 2, 8, 2), HorizontalAlignment = HorizontalAlignment.Left,
        Child = WithForeground(Texte(texte), Brushes.White),
    };

    /// <summary>« avatar "…" » : un médaillon rond avec la photo si elle est chargée, sinon les initiales.</summary>
    public static FrameworkElement Avatar(Func<string> nom, Func<string> initiales, Func<string>? photo = null, string? id = null)
    {
        var texte = new TextBlock { Foreground = Brushes.White, FontWeight = FontWeights.SemiBold, FontSize = 15, HorizontalAlignment = HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Center };
        new Effet(() => texte.Text = initiales());
        var grille = new Grid();
        grille.Children.Add(texte);
        if (photo is not null)
        {
            var image = (System.Windows.Controls.Image)Image(photo, "");
            image.Stretch = Stretch.UniformToFill;
            image.StretchDirection = StretchDirection.Both;
            image.HorizontalAlignment = HorizontalAlignment.Stretch;
            image.VerticalAlignment = VerticalAlignment.Stretch;
            void Basculer(object? s, EventArgs e) => texte.Visibility = image.Source is null ? Visibility.Visible : Visibility.Collapsed;
            var d = System.ComponentModel.DependencyPropertyDescriptor.FromProperty(System.Windows.Controls.Image.SourceProperty, typeof(System.Windows.Controls.Image));
            image.Loaded += (_, _) => { d.RemoveValueChanged(image, Basculer); d.AddValueChanged(image, Basculer); Basculer(null, EventArgs.Empty); };
            image.Unloaded += (_, _) => d.RemoveValueChanged(image, Basculer);
            Basculer(null, EventArgs.Empty);
            grille.Children.Add(image);
        }
        var cadre = new Border { Width = 48, Height = 48, CornerRadius = new CornerRadius(999), Background = Apparence.Accent, HorizontalAlignment = HorizontalAlignment.Left, Child = grille };
        cadre.SizeChanged += (_, _) => cadre.Clip = new EllipseGeometry(new Point(cadre.ActualWidth / 2, cadre.ActualHeight / 2), cadre.ActualWidth / 2, cadre.ActualHeight / 2);
        if (id is not null) AutomationProperties.SetAutomationId(cadre, id);
        new Effet(() => AutomationProperties.SetName(cadre, nom()));
        return cadre;
    }

    private static TextBlock WithForeground(TextBlock t, Brush b) { t.Foreground = b; return t; }

    /// <summary>Une barre de WPF refuse l'infini et « pas un nombre » (une division par zéro) : elle reste vide.</summary>
    private static double Fini(double v) => double.IsFinite(v) ? v : 0;

    /// <summary>« avec description "Redémarrer {nom}" » : le nom que le Narrateur lit suit ses valeurs.</summary>
    public static FrameworkElement Nommer(FrameworkElement element, Func<string> nom)
    {
        new Effet(() => AutomationProperties.SetName(element, nom()));
        return element;
    }

    /// <summary>« compteur places avec minimum 1 et maximum 10 » : moins, la valeur, plus.</summary>
    public static FrameworkElement Compteur(Signal valeur, double minimum, double maximum, Func<string> nom, string id)
    {
        var ligne = new StackPanel { Orientation = Orientation.Horizontal };
        AutomationProperties.SetAutomationId(ligne, id);
        var nombre = Texte(() => V.Nombre(valeur.Lire()), id + "-valeur");
        (nombre.MinWidth, nombre.TextAlignment, nombre.VerticalAlignment) = (36, TextAlignment.Center, VerticalAlignment.Center);
        ligne.Children.Add(Bouton(() => "−", () => Pas(valeur, -1, minimum, maximum), id + "-moins", () => V.N(valeur.Lire()) <= minimum, nom: () => "Diminuer : " + nom()));
        ligne.Children.Add(nombre);
        ligne.Children.Add(Bouton(() => "+", () => Pas(valeur, 1, minimum, maximum), id + "-plus", () => V.N(valeur.Lire()) >= maximum, nom: () => "Augmenter : " + nom()));
        return ligne;
    }
    internal static Task Pas(Signal valeur, double pas, double minimum, double maximum)
    {
        valeur.Ecrire(Math.Clamp(V.N(valeur.Valeur) + pas, minimum, Math.Max(minimum, maximum)));
        return Task.CompletedTask;
    }

    public static FrameworkElement Progression(Func<double> valeur, double maximum = 100, string? nom = null)
    {
        var p = new ProgressBar { Maximum = maximum, Height = 6, MinWidth = 160 };
        // « avec description "Vie" » : le nom que le Narrateur lit avec la valeur.
        if (nom is not null) AutomationProperties.SetName(p, nom);
        new Effet(() => p.Value = Fini(valeur()));
        return p;
    }

    /// <summary>« progression lus avec maximum serie.tomes » : le maximum suit la valeur ; 0 laisse la barre vide.</summary>
    public static FrameworkElement Progression(Func<double> valeur, Func<double> maximum, string? nom = null)
    {
        var p = new ProgressBar { Height = 6, MinWidth = 160 };
        if (nom is not null) AutomationProperties.SetName(p, nom);
        new Effet(() =>
        {
            var m = maximum();
            p.Maximum = m > 0 && double.IsFinite(m) ? m : 1;
            p.Value = m > 0 ? Fini(valeur()) : 0;
        });
        return p;
    }

    public static FrameworkElement Chargement() => new ProgressBar { IsIndeterminate = true, Height = 6, MinWidth = 160, HorizontalAlignment = HorizontalAlignment.Left };

    public static FrameworkElement Etoiles(Func<double> note, int maximum = 5)
    {
        var t = new TextBlock { Foreground = Brushes.Goldenrod, FontSize = 16 };
        new Effet(() =>
        {
            var n = (int)Math.Round(Math.Clamp(note(), 0, maximum));
            t.Text = new string('★', n) + new string('☆', maximum - n);
            AutomationProperties.SetName(t, $"{n} sur {maximum}");
        });
        return t;
    }

    private static readonly ControlTemplate boutonEtoile = CreerModeleBoutonEtoile();
    private static ControlTemplate CreerModeleBoutonEtoile()
    {
        var t = new ControlTemplate(typeof(Button));
        var cadre = new FrameworkElementFactory(typeof(Border));
        cadre.SetValue(Border.BackgroundProperty, Brushes.Transparent);
        cadre.SetValue(Border.PaddingProperty, new TemplateBindingExtension(Control.PaddingProperty));
        cadre.AppendChild(new FrameworkElementFactory(typeof(ContentPresenter)));
        t.VisualTree = cadre;
        t.Seal();
        return t;
    }

    /// <summary>« etoiles note avec modifiable » : chaque étoile est un bouton qui écrit la note choisie, au clic comme au clavier.</summary>
    public static FrameworkElement Etoiles(Signal note, int maximum = 5, string? id = null)
    {
        maximum = Math.Max(1, maximum);
        var ligne = new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Left };
        TextElement.SetForeground(ligne, Brushes.Goldenrod);
        TextElement.SetFontSize(ligne, 16);
        if (id is not null) AutomationProperties.SetAutomationId(ligne, id);
        var textes = new TextBlock[maximum];
        var boutons = new Button[maximum];
        for (var i = 0; i < maximum; i++)
        {
            var choix = (double)(i + 1);
            var etoile = new TextBlock();
            var b = new Button { Content = etoile, Template = boutonEtoile, Padding = new Thickness(2, 0, 2, 0), Cursor = Cursors.Hand };
            if (id is not null) AutomationProperties.SetAutomationId(b, $"{id}-{i + 1}");
            AutomationProperties.SetName(b, $"{i + 1} sur {maximum}");
            b.Click += (_, _) => note.Ecrire(choix);
            textes[i] = etoile;
            boutons[i] = b;
            ligne.Children.Add(b);
        }
        ligne.PreviewKeyDown += (_, e) =>
        {
            var actuel = (int)Math.Round(Math.Clamp(Fini(V.N(note.Valeur)), 0, maximum));
            var suivant = e.Key switch
            {
                Key.Left or Key.Down => Math.Max(1, actuel - 1),
                Key.Right or Key.Up => Math.Min(maximum, actuel + 1),
                Key.Home => 1,
                Key.End => maximum,
                _ => -1,
            };
            if (suivant < 1) return;
            e.Handled = true;
            note.Ecrire((double)suivant);
            boutons[suivant - 1].Focus();
        };
        new Effet(() =>
        {
            var v = Math.Clamp(Fini(V.N(note.Lire())), 0, maximum);
            var n = (int)Math.Round(v);
            for (var i = 0; i < maximum; i++)
            {
                textes[i].Text = i < n ? "★" : "☆";
                AutomationProperties.SetItemStatus(boutons[i], n == i + 1 ? "choisi" : "");
            }
            AutomationProperties.SetName(ligne, $"{n} sur {maximum}");
        });
        return ligne;
    }

    public static FrameworkElement Separateur() => new Separator();

    /// <summary>« selecteur de langue » : la liste des langues du programme.</summary>
    public static FrameworkElement SelecteurLangue()
    {
        var c = new ComboBox { HorizontalAlignment = HorizontalAlignment.Left, MinWidth = 140 };
        AutomationProperties.SetName(c, "Langue");
        AutomationProperties.SetAutomationId(c, "humalis_langue");
        foreach (var (code, nom) in Langues.Toutes) c.Items.Add(new ComboBoxItem { Content = nom, Tag = code });
        c.SelectedItem = c.Items.Cast<ComboBoxItem>().FirstOrDefault(i => (string)i.Tag == Langues.Actuelle);
        c.SelectionChanged += (_, _) => { if (c.SelectedItem is ComboBoxItem { Tag: string code } && code != Langues.Actuelle) Langues.Changer(code); };
        return c;
    }

    // ─── Blocs qui s'ouvrent ─────────────────────────────────────────────

    /// <summary>
    /// « menu : … deroulant "Ressources" : » : un bouton à flèche qui ouvre un menu, une entrée par lien. La page montrée
    /// est cochée ; le clavier est celui de WPF (flèches, Entrée, Échap) ; le focus revient au bouton à la fermeture.
    /// </summary>
    public static FrameworkElement SousMenu(Func<string> titre, string? id, params (Func<string> texte, Func<Task>? aller, string? page)[] entrees)
    {
        var libelle = new TextBlock { VerticalAlignment = VerticalAlignment.Center };
        new Effet(() => libelle.Text = titre());
        var fleche = new TextBlock { Text = "\uE70D", FontFamily = Icones.Police, FontSize = 10, Margin = new Thickness(6, 0, 0, 0), VerticalAlignment = VerticalAlignment.Center };
        var contenu = new StackPanel { Orientation = Orientation.Horizontal };
        contenu.Children.Add(libelle);
        contenu.Children.Add(fleche);
        var b = new Button { Content = contenu, HorizontalAlignment = HorizontalAlignment.Left, Padding = new Thickness(10, 4, 10, 4) };
        if (id is not null) AutomationProperties.SetAutomationId(b, id);
        new Effet(() => AutomationProperties.SetName(b, titre()));
        AutomationProperties.SetItemStatus(b, "replié");
        var menu = new ContextMenu { PlacementTarget = b, Placement = PlacementMode.Bottom };
        foreach (var (texte, aller, page) in entrees)
        {
            var item = new MenuItem();
            new Effet(() => item.Header = texte());
            item.Click += (_, _) => Lancer(aller);
            if (page is not null) menu.Opened += (_, _) => item.IsChecked = Routeur.Page?.Nom == page;
            menu.Items.Add(item);
        }
        menu.Opened += (_, _) => AutomationProperties.SetItemStatus(b, "déplié");
        menu.Closed += (_, _) => { AutomationProperties.SetItemStatus(b, "replié"); b.Focus(); };
        b.Click += (_, _) => menu.IsOpen = true;
        return b;
    }

    /// <summary>« menu d'options : » : un petit bouton « … » (ou celui écrit juste au-dessus, s'il n'a pas d'action à lui) qui ouvre ses options.</summary>
    public static FrameworkElement MenuOptions(FrameworkElement? porteur, string id, params (Func<string> texte, Func<Task>? aller)[] entrees)
    {
        var b = porteur as Button ?? (porteur as Decorator)?.Child as Button;
        if (b is null)
        {
            b = new Button { Content = new TextBlock { Text = "\uE712", FontFamily = Icones.Police, FontSize = 14 }, Padding = new Thickness(6), HorizontalAlignment = HorizontalAlignment.Left, VerticalAlignment = VerticalAlignment.Center };
            AutomationProperties.SetName(b, "Options");
            AutomationProperties.SetAutomationId(b, id);
        }
        var menu = new ContextMenu { PlacementTarget = b, Placement = PlacementMode.Bottom };
        foreach (var (texte, aller) in entrees)
        {
            var item = new MenuItem();
            new Effet(() => item.Header = texte());
            item.Click += (_, _) => Lancer(aller);
            menu.Items.Add(item);
        }
        menu.Closed += (_, _) => b.Focus();
        b.ContextMenu = menu;
        b.Click += (_, _) => menu.IsOpen = true;
        if (porteur is null || ReferenceEquals(porteur, b) || ReferenceEquals((porteur as Decorator)?.Child, b)) return porteur ?? b;
        // Un bouton que rien ne permet d'atteindre (il suit une condition) garde sa place, les options à côté.
        var ligne = new StackPanel { Orientation = Orientation.Horizontal };
        ligne.Children.Add(porteur);
        ligne.Children.Add(b);
        return ligne;
    }

    public static FrameworkElement Deroulant(Func<string> titre, UIElement corps)
    {
        var e = new Expander { Content = corps, HorizontalAlignment = HorizontalAlignment.Stretch };
        new Effet(() => e.Header = titre());
        return e;
    }

    public static FrameworkElement Onglets(params (Func<string> titre, Func<UIElement?> corps)[] onglets)
    {
        var t = new TabControl();
        foreach (var (titre, corps) in onglets)
        {
            var item = new TabItem();
            new Effet(() => item.Header = titre());
            item.Content = corps();
            t.Items.Add(item);
        }
        return t;
    }

    // ─── Styles ──────────────────────────────────────────────────────────

    /// <summary>
    /// « avec style "choisi" si … » : le style suit ses conditions sans refaire l'élément (un champ garde ce qu'on y écrit).
    /// Une propriété qu'aucun style ne donne plus retrouve la valeur qu'elle avait.
    /// </summary>
    public static FrameworkElement StylerSelon(FrameworkElement element, Func<StyleHumalis?[]> styles)
    {
        var cadre = element is Control ? null : new Border { Child = element };
        FrameworkElement resultat = cadre ?? element;
        var departs = new Dictionary<DependencyProperty, (DependencyObject Objet, object Valeur)>();
        void Poser(DependencyObject o, DependencyProperty p, object? valeur)
        {
            if (valeur is not null)
            {
                if (!departs.ContainsKey(p)) departs[p] = (o, o.ReadLocalValue(p));
                o.SetValue(p, valeur);
            }
            else if (departs.Remove(p, out var depart))
            {
                if (depart.Valeur == DependencyProperty.UnsetValue) o.ClearValue(p);
                else if (depart.Valeur is System.Windows.Data.BindingExpressionBase liaison) System.Windows.Data.BindingOperations.SetBinding(o, p, liaison.ParentBindingBase);
                else o.SetValue(p, depart.Valeur);
            }
        }
        var ecart = element is PileHumalis p0 ? p0.Ecart : element is GrilleHumalis g0 ? g0.Ecart : 0;
        new Effet(() =>
        {
            var s = StyleHumalis.Fondre(styles()) ?? new StyleHumalis();
            // TextElement : un texte, un champ ou tout ce qu'un bloc contient lisent la même propriété.
            Poser(element, TextElement.ForegroundProperty, element is ProgressBar ? s.Accent ?? s.Couleur : s.Couleur);
            Poser(element, TextElement.FontSizeProperty, s.Taille);
            Poser(element, TextElement.FontWeightProperty, s.Graisse);
            Poser(element, TextElement.FontStyleProperty, s.Italique);
            Poser(element, TextElement.FontFamilyProperty, s.Police);
            if (element is IconeHumalis icone && (s.Largeur ?? s.Taille) is { } cote) icone.Taille = cote;
            if (element is TextBlock)
            {
                Poser(element, TextBlock.TextAlignmentProperty, s.Alignement);
                Poser(element, TextBlock.LineHeightProperty, s.Interligne);
                StylerLien((TextBlock)element, s);
            }
            Poser(resultat, cadre is null ? Control.BackgroundProperty : Border.BackgroundProperty, s.Fond);
            Poser(resultat, cadre is null ? Control.PaddingProperty : Border.PaddingProperty, s.Remplissage);
            Poser(resultat, cadre is null ? Control.BorderThicknessProperty : Border.BorderThicknessProperty, s.Bordure);
            Poser(resultat, cadre is null ? Control.BorderBrushProperty : Border.BorderBrushProperty, s.CouleurBordure);
            if (cadre is not null) Poser(cadre, Border.CornerRadiusProperty, s.Arrondi is { } arrondi ? new CornerRadius(arrondi) : null);
            Poser(resultat, UIElement.EffectProperty, s.Ombre);
            Poser(resultat, FrameworkElement.MarginProperty, s.Marge);
            Poser(resultat, FrameworkElement.WidthProperty, s.Largeur);
            Poser(resultat, FrameworkElement.MaxWidthProperty, s.LargeurMax);
            Poser(resultat, FrameworkElement.MinWidthProperty, s.LargeurMin);
            Poser(resultat, FrameworkElement.HeightProperty, s.Hauteur);
            Poser(resultat, FrameworkElement.MinHeightProperty, s.HauteurMin);
            Poser(resultat, FrameworkElement.MaxHeightProperty, s.HauteurMax);
            Poser(resultat, UIElement.OpacityProperty, s.Opacite);
            Poser(resultat, FrameworkElement.HorizontalAlignmentProperty, s.Position ?? (s.Pleine ? HorizontalAlignment.Stretch : s.LargeurMax is not null ? HorizontalAlignment.Left : (HorizontalAlignment?)null));
            if (element is PileHumalis pile) { pile.Ecart = s.Ecart ?? ecart; pile.InvalidateMeasure(); }
            else if (element is GrilleHumalis grille) { grille.Ecart = s.Ecart ?? ecart; grille.InvalidateMeasure(); }
        });
        return resultat;
    }

    /// <summary>Applique les styles à un élément ; un fond, une bordure ou un remplissage l'entourent d'un cadre.</summary>
    /// <summary>Un lien de WPF a son bleu et son trait à lui : ceux de son style les remplacent, « text-decoration: none » compris.</summary>
    private static void StylerLien(TextBlock t, StyleHumalis s)
    {
        if (t.Inlines.FirstInline is Hyperlink lien)
        {
            if (s.Couleur is not null) lien.Foreground = s.Couleur; else lien.ClearValue(TextElement.ForegroundProperty);
            if (s.Souligne is not null) lien.TextDecorations = s.Souligne.Value ? TextDecorations.Underline : null; else lien.ClearValue(Inline.TextDecorationsProperty);
        }
        else if (s.Souligne is not null) t.TextDecorations = s.Souligne.Value ? TextDecorations.Underline : null;
    }

    public static FrameworkElement Styler(FrameworkElement element, params StyleHumalis?[] styles)
    {
        var s = StyleHumalis.Fondre(styles);
        if (s is null) return element;

        if (element is TextBlock t)
        {
            if (s.Couleur is not null) t.Foreground = s.Couleur;
            if (s.Taille is not null) t.FontSize = s.Taille.Value;
            if (s.Graisse is not null) t.FontWeight = s.Graisse.Value;
            if (s.Italique is not null) t.FontStyle = s.Italique.Value;
            if (s.Police is not null) t.FontFamily = s.Police;
            if (s.Alignement is not null) t.TextAlignment = s.Alignement.Value;
            if (s.Interligne is not null) t.LineHeight = s.Interligne.Value;
            StylerLien(t, s);
        }
        else if (element is Control c)
        {
            if (s.Couleur is not null) c.Foreground = s.Couleur;
            if (c is ProgressBar && s.Accent is not null) c.Foreground = s.Accent;
            if (s.Fond is not null) c.Background = s.Fond;
            if (s.Taille is not null) c.FontSize = s.Taille.Value;
            if (s.Graisse is not null) c.FontWeight = s.Graisse.Value;
            if (s.Police is not null) c.FontFamily = s.Police;
            if (s.Remplissage is not null) c.Padding = s.Remplissage.Value;
            if (s.Bordure is not null) c.BorderThickness = s.Bordure.Value;
            if (s.CouleurBordure is not null) c.BorderBrush = s.CouleurBordure;
        }
        else
        {
            if (s.Couleur is not null) TextElement.SetForeground(element, s.Couleur);
            if (s.Taille is not null) TextElement.SetFontSize(element, s.Taille.Value);
            if (s.Graisse is not null) TextElement.SetFontWeight(element, s.Graisse.Value);
            if (s.Police is not null) TextElement.SetFontFamily(element, s.Police);
            if (element is IconeHumalis icone && (s.Largeur ?? s.Taille) is { } cote) icone.Taille = cote;
        }
        if (s.Ecart is not null && element is PileHumalis p) p.Ecart = s.Ecart.Value;
        if (s.Ecart is not null && element is GrilleHumalis g) g.Ecart = s.Ecart.Value;

        var cadre = element is not Control && (s.Fond is not null || s.Bordure is not null || s.Arrondi is not null || s.Remplissage is not null || s.Ombre is not null);
        FrameworkElement resultat = element;
        if (cadre)
        {
            var b = new Border { Child = element, Background = s.Fond, Padding = s.Remplissage ?? new Thickness(0), BorderThickness = s.Bordure ?? new Thickness(0), BorderBrush = s.CouleurBordure };
            if (s.Arrondi is not null) b.CornerRadius = new CornerRadius(s.Arrondi.Value);
            if (s.Ombre is not null) b.Effect = s.Ombre;
            if (s.Couleur is not null) TextElement.SetForeground(b, s.Couleur);
            resultat = b;
        }
        if (s.Marge is not null) resultat.Margin = s.Marge.Value;
        if (s.Largeur is not null) resultat.Width = s.Largeur.Value;
        if (s.LargeurMax is not null) resultat.MaxWidth = s.LargeurMax.Value;
        if (s.LargeurMin is not null) resultat.MinWidth = s.LargeurMin.Value;
        if (s.Hauteur is not null) resultat.Height = s.Hauteur.Value;
        if (s.HauteurMin is not null) resultat.MinHeight = s.HauteurMin.Value;
        if (s.HauteurMax is not null) resultat.MaxHeight = s.HauteurMax.Value;
        if (s.Opacite is not null) resultat.Opacity = s.Opacite.Value;
        if (s.Position is not null) resultat.HorizontalAlignment = s.Position.Value;
        else if (s.LargeurMax is not null || s.Pleine) resultat.HorizontalAlignment = s.Pleine ? HorizontalAlignment.Stretch : HorizontalAlignment.Left;
        return resultat;
    }
}

/// <summary>« champ heure » : saisie directe « HH:MM » (flèches Haut/Bas sur l'heure ou les minutes), bouton d'effacement et popup à deux colonnes 00..23 : 00..59.</summary>
public sealed class ChoixHeureHumalis : ContentControl
{
    private static readonly ControlTemplate ModeleCadre = CreerModeleCadre();
    private static readonly ControlTemplate ModeleBouton = CreerModeleBouton();
    private static ControlTemplate CreerModeleCadre()
    {
        var t = new ControlTemplate(typeof(ChoixHeureHumalis));
        var cadre = new FrameworkElementFactory(typeof(Border));
        cadre.SetValue(Border.BackgroundProperty, new TemplateBindingExtension(Control.BackgroundProperty));
        cadre.SetValue(Border.BorderBrushProperty, new TemplateBindingExtension(Control.BorderBrushProperty));
        cadre.SetValue(Border.BorderThicknessProperty, new TemplateBindingExtension(Control.BorderThicknessProperty));
        cadre.SetValue(Border.PaddingProperty, new TemplateBindingExtension(Control.PaddingProperty));
        cadre.SetValue(Border.CornerRadiusProperty, new CornerRadius(4));
        cadre.AppendChild(new FrameworkElementFactory(typeof(ContentPresenter)));
        t.VisualTree = cadre;
        t.Seal();
        return t;
    }
    private static ControlTemplate CreerModeleBouton()
    {
        var t = new ControlTemplate(typeof(Button));
        var cadre = new FrameworkElementFactory(typeof(Border));
        cadre.SetValue(Border.BackgroundProperty, Brushes.Transparent);
        cadre.SetValue(Border.PaddingProperty, new TemplateBindingExtension(Control.PaddingProperty));
        var contenu = new FrameworkElementFactory(typeof(ContentPresenter));
        contenu.SetValue(FrameworkElement.HorizontalAlignmentProperty, HorizontalAlignment.Center);
        contenu.SetValue(FrameworkElement.VerticalAlignmentProperty, VerticalAlignment.Center);
        cadre.AppendChild(contenu);
        t.VisualTree = cadre;
        t.Seal();
        return t;
    }

    public readonly TextBox Saisie;
    public readonly TextBlock IndiceOrdinaire;
    public readonly Button BoutonEffacer;
    public readonly Button BoutonHorloge;
    public readonly Popup Menu;
    private readonly ListBox listeHeures, listeMinutes;
    private bool interne;

    public string Valeur => Saisie.Text;

    public ChoixHeureHumalis(Signal valeur, Action<string> choisir, string? indice, bool nu)
    {
        Template = ModeleCadre;
        Focusable = false;
        IsTabStop = false;
        if (nu)
        {
            Background = Brushes.Transparent;
            BorderThickness = new Thickness(0);
            Padding = new Thickness(0);
            MinWidth = MinHeight = 0;
            HorizontalAlignment = HorizontalAlignment.Stretch;
        }
        else
        {
            MinWidth = 200;
            HorizontalAlignment = HorizontalAlignment.Left;
            Padding = new Thickness(8, 4, 4, 4);
            BorderThickness = new Thickness(1);
            BorderBrush = SystemColors.ActiveBorderBrush;
            Background = SystemColors.WindowBrush;
        }

        Saisie = new TextBox
        {
            Background = Brushes.Transparent,
            BorderThickness = new Thickness(0),
            Padding = new Thickness(0),
            VerticalAlignment = VerticalAlignment.Center,
            VerticalContentAlignment = VerticalAlignment.Center,
        };
        IndiceOrdinaire = new TextBlock
        {
            Text = string.IsNullOrEmpty(indice) ? "HH:MM" : indice,
            IsHitTestVisible = false,
            Opacity = 0.55,
            VerticalAlignment = VerticalAlignment.Center,
            Visibility = nu ? Visibility.Collapsed : Visibility.Visible,
        };
        BoutonEffacer = new Button
        {
            Content = "×",
            Template = ModeleBouton,
            Padding = new Thickness(4, 0, 4, 0),
            Cursor = Cursors.Hand,
            Focusable = false,
            Visibility = Visibility.Collapsed,
            VerticalAlignment = VerticalAlignment.Center,
        };
        AutomationProperties.SetName(BoutonEffacer, "Effacer");

        BoutonHorloge = new Button
        {
            Content = new TextBlock { Text = "\uE823", FontFamily = Icones.Police, VerticalAlignment = VerticalAlignment.Center },
            Template = ModeleBouton,
            Padding = new Thickness(6, 2, 6, 2),
            Cursor = Cursors.Hand,
            VerticalAlignment = VerticalAlignment.Center,
        };
        AutomationProperties.SetName(BoutonHorloge, "Choisir une heure");

        listeHeures = new ListBox { Width = 60, Height = 200, BorderThickness = new Thickness(0), Background = Brushes.Transparent };
        AutomationProperties.SetName(listeHeures, "Heures");
        foreach (var h in Enumerable.Range(0, 24)) listeHeures.Items.Add(h.ToString("D2", CultureInfo.InvariantCulture));

        listeMinutes = new ListBox { Width = 60, Height = 200, BorderThickness = new Thickness(0), Background = Brushes.Transparent };
        AutomationProperties.SetName(listeMinutes, "Minutes");
        foreach (var m in Enumerable.Range(0, 60)) listeMinutes.Items.Add(m.ToString("D2", CultureInfo.InvariantCulture));

        var deuxPoints = new TextBlock { Text = ":", FontWeight = FontWeights.SemiBold, VerticalAlignment = VerticalAlignment.Center, Margin = new Thickness(4, 0, 4, 0) };
        var colonnes = new StackPanel { Orientation = Orientation.Horizontal };
        colonnes.Children.Add(listeHeures);
        colonnes.Children.Add(deuxPoints);
        colonnes.Children.Add(listeMinutes);

        var panneauMenu = new Border
        {
            CornerRadius = new CornerRadius(8),
            BorderThickness = new Thickness(1),
            Padding = new Thickness(6),
            Child = colonnes,
        };
        new Effet(() =>
        {
            var sombre = Apparence.Sombre;
            panneauMenu.Background = Apparence.Pinceau(sombre ? "#202020" : "#FFFFFF");
            panneauMenu.BorderBrush = Apparence.Pinceau(sombre ? "#454545" : "#D1D1D6");
            TextElement.SetForeground(panneauMenu, Apparence.Pinceau(sombre ? "#F3F3F3" : "#111111"));
        });

        Menu = new Popup
        {
            AllowsTransparency = true,
            StaysOpen = false,
            Placement = PlacementMode.Bottom,
            PlacementTarget = this,
            VerticalOffset = 4,
            Child = panneauMenu,
        };

        void ActualiserOrnements()
        {
            var vide = Saisie.Text.Length == 0;
            if (!nu) IndiceOrdinaire.Visibility = vide ? Visibility.Visible : Visibility.Collapsed;
            BoutonEffacer.Visibility = vide ? Visibility.Collapsed : Visibility.Visible;
        }

        static (int H, int M)? LireHeure(string t)
        {
            var s = t.Trim();
            var parts = s.Split(':');
            if (parts.Length == 2 && int.TryParse(parts[0], NumberStyles.None, CultureInfo.InvariantCulture, out var h) && int.TryParse(parts[1], NumberStyles.None, CultureInfo.InvariantCulture, out var m) && h is >= 0 and < 24 && m is >= 0 and < 60)
                return (h, m);
            return null;
        }

        void AppliquerChoixUtilisateur(string texte)
        {
            interne = true;
            try { Saisie.Text = texte; Saisie.CaretIndex = texte.Length; }
            finally { interne = false; }
            ActualiserOrnements();
            choisir(texte);
        }

        void OuvrirMenu()
        {
            if (!IsEnabled) return;
            interne = true;
            try
            {
                if (LireHeure(Saisie.Text) is { } hm)
                {
                    listeHeures.SelectedIndex = hm.H;
                    listeMinutes.SelectedIndex = hm.M;
                    listeHeures.ScrollIntoView(listeHeures.SelectedItem);
                    listeMinutes.ScrollIntoView(listeMinutes.SelectedItem);
                }
                else
                {
                    listeHeures.SelectedIndex = -1;
                    listeMinutes.SelectedIndex = -1;
                }
            }
            finally { interne = false; }
            Menu.IsOpen = true;
        }

        BoutonHorloge.Click += (_, _) => { if (Menu.IsOpen) Menu.IsOpen = false; else OuvrirMenu(); };
        BoutonEffacer.Click += (_, _) => { AppliquerChoixUtilisateur(""); Saisie.Focus(); };

        listeHeures.SelectionChanged += (_, _) =>
        {
            if (interne || listeHeures.SelectedIndex < 0) return;
            var h = listeHeures.SelectedIndex;
            var m = listeMinutes.SelectedIndex >= 0 ? listeMinutes.SelectedIndex : (LireHeure(Saisie.Text)?.M ?? 0);
            interne = true;
            try { if (listeMinutes.SelectedIndex < 0) listeMinutes.SelectedIndex = m; }
            finally { interne = false; }
            AppliquerChoixUtilisateur($"{h:D2}:{m:D2}");
        };

        listeMinutes.SelectionChanged += (_, _) =>
        {
            if (interne || listeMinutes.SelectedIndex < 0) return;
            var m = listeMinutes.SelectedIndex;
            var h = listeHeures.SelectedIndex >= 0 ? listeHeures.SelectedIndex : (LireHeure(Saisie.Text)?.H ?? DateTime.Now.Hour);
            interne = true;
            try { if (listeHeures.SelectedIndex < 0) listeHeures.SelectedIndex = h; }
            finally { interne = false; }
            AppliquerChoixUtilisateur($"{h:D2}:{m:D2}");
            Menu.IsOpen = false;
            Saisie.Focus();
        };

        panneauMenu.PreviewKeyDown += (_, e) =>
        {
            if (e.Key is Key.Escape or Key.Enter)
            {
                e.Handled = true;
                Menu.IsOpen = false;
                Saisie.Focus();
            }
        };

        Saisie.TextChanged += (_, _) =>
        {
            ActualiserOrnements();
            if (interne) return;
            if (Saisie.Text.Length == 0 || LireHeure(Saisie.Text) is not null) choisir(Saisie.Text.Trim());
            else valeur.Ecrire(Saisie.Text);
        };

        Saisie.PreviewKeyDown += (_, e) =>
        {
            if (e.Key == Key.F4 || (e.Key == Key.Down && (Keyboard.Modifiers & ModifierKeys.Alt) != 0))
            {
                e.Handled = true;
                OuvrirMenu();
                return;
            }
            if (e.Key is not (Key.Up or Key.Down)) return;
            e.Handled = true;
            var delta = e.Key == Key.Up ? 1 : -1;
            var (h, m) = LireHeure(Saisie.Text) ?? (DateTime.Now.Hour, 0);
            var deuxPts = Saisie.Text.IndexOf(':');
            var surMinutes = deuxPts >= 0 && Saisie.CaretIndex > deuxPts;
            if (surMinutes) m = (m + delta + 60) % 60;
            else h = (h + delta + 24) % 24;
            var nouveau = $"{h:D2}:{m:D2}";
            interne = true;
            try
            {
                Saisie.Text = nouveau;
                Saisie.Select(surMinutes ? 3 : 0, 2);
            }
            finally { interne = false; }
            ActualiserOrnements();
            choisir(nouveau);
        };

        new Effet(() =>
        {
            var v = V.T(valeur.Lire());
            if (Saisie.Text == v) { ActualiserOrnements(); return; }
            interne = true;
            try { Saisie.Text = v; }
            finally { interne = false; }
            ActualiserOrnements();
        });

        var zoneTexte = new Grid();
        zoneTexte.Children.Add(IndiceOrdinaire);
        zoneTexte.Children.Add(Saisie);

        var grille = new DockPanel();
        DockPanel.SetDock(BoutonHorloge, Dock.Right);
        DockPanel.SetDock(BoutonEffacer, Dock.Right);
        grille.Children.Add(BoutonHorloge);
        grille.Children.Add(BoutonEffacer);
        grille.Children.Add(zoneTexte);
        grille.Children.Add(Menu);
        Content = grille;
    }

    public void PoserTexte(string v)
    {
        interne = true;
        try { Saisie.Text = v; }
        finally { interne = false; }
    }
}
`;
