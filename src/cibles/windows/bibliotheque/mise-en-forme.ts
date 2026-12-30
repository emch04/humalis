import { MISE_EN_FORME_CS } from '../../commun/mise-en-forme-cs.js';

/** « texte m.contenu avec mise en forme » en WPF (Humalis/MiseEnForme.cs, écrit seulement si une page s'en sert). */
export const MISE_EN_FORME_WPF = String.raw`// Produit par Humalis : un texte venu d'une IA ou d'un serveur, mis en forme.
using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Documents;
using System.Windows.Media;

namespace Humalis;

/// <summary>L'allure du code : celle de Windows, ou celle que le CSS d'une page dessinée donne au bloc (fond, coins, marges, bord), à son texte, aux lignes d'une différence et à un mot ; « Texte » : celle des paragraphes.</summary>
public sealed record AllureDuCode(Brush? Fond, double Rayon, Thickness Marges, FontFamily Police, double? Taille, Brush? Encre, AllureDuCode.Teinte Ajoute, AllureDuCode.Teinte Retire, AllureDuCode.Teinte Mot, bool Defile = false,
    Thickness Bord = default, Brush? CouleurDuBord = null, double? HauteurDeLigne = null, AllureDuTexte? Texte = null)
{
    public sealed record Teinte(Brush? Encre, Brush? Fond);
    private static SolidColorBrush Pinceau(byte a, byte r, byte v, byte b) { var p = new SolidColorBrush(Color.FromArgb(a, r, v, b)); p.Freeze(); return p; }
    private static readonly Teinte vert = new(null, Pinceau(41, 46, 160, 67)), rouge = new(null, Pinceau(41, 218, 54, 51));
    public static AllureDuCode DeWindows => new(Apparence.FondDiscret, 6, new Thickness(12), Polices.Code, null, null, vert, rouge, new(null, null));
    /// <summary>Le gris des traits du site (« rgb(127 127 127) »), qui se voit sur un fond clair comme sur un fond sombre.</summary>
    internal static SolidColorBrush Gris(byte opacite) => Pinceau(opacite, 127, 127, 127);
}

/// <summary>
/// Le texte d'une page dessinée. La police, la taille et la couleur absentes sont celles que la page a déjà posées sur la vue (Dessin.Riche) ;
/// « HauteurDeLigne » : sa ligne, en points (rien : celle de la police) ; « Em » : sa taille, pour les écarts du site ; « Pixel » : un pixel du CSS.
/// </summary>
public sealed record AllureDuTexte(FontFamily? Police, double? Taille, Brush? Encre, FontWeight Graisse, FontStyle Style, double? HauteurDeLigne, double Em, double Pixel);

/// <summary>Une taille de texte multipliée : celle d'un titre, ou de sa ligne, d'après celle du texte qui l'entoure.</summary>
internal sealed class FoisLaTaille(double fois) : System.Windows.Data.IValueConverter
{
    public object? Convert(object? valeur, Type type, object? parametre, System.Globalization.CultureInfo culture) => valeur is double t ? t * fois : DependencyProperty.UnsetValue;
    public object? ConvertBack(object? valeur, Type type, object? parametre, System.Globalization.CultureInfo culture) => throw new NotSupportedException();
}

/// <summary>Un TextBlock par paragraphe ; seuls les blocs qui ont changé sont refaits quand le texte s'allonge.</summary>
public static class TexteMisEnForme
{
    public static FrameworkElement Vue(Func<string> texte, string? id = null, Func<AllureDuCode>? allure = null)
    {
        var pile = new StackPanel();
        if (id is not null) AutomationProperties.SetAutomationId(pile, id);
        var cles = new List<string>();
        AllureDuCode? avant = null;
        new Effet(() =>
        {
            var blocs = MiseEnForme.Analyser(texte());
            var a = allure?.Invoke();
            // Une autre allure (le mode sombre, la taille de la fenêtre) : tout se refait.
            if (!Equals(a, avant)) { pile.Children.Clear(); cles.Clear(); avant = a; }
            for (var i = 0; i < blocs.Count; i++)
            {
                var cle = Cle(blocs[i]);
                if (i < cles.Count && cles[i] == cle) continue;
                var vue = Bloc(blocs[i], a, pile);
                // Dans une page dessinée, les écarts du site : 0,6 em entre deux blocs, 1,5 em de retrait par liste.
                var em = a?.Texte?.Em;
                vue.Margin = new Thickness(blocs[i].Retrait * (em * 1.5 ?? 22), i == 0 ? 0 : em * 0.6 ?? 8, 0, 0);
                if (i < cles.Count) { pile.Children.RemoveAt(i); pile.Children.Insert(i, vue); cles[i] = cle; }
                else { pile.Children.Add(vue); cles.Add(cle); }
            }
            if (cles.Count > blocs.Count)
            {
                pile.Children.RemoveRange(blocs.Count, cles.Count - blocs.Count);
                cles.RemoveRange(blocs.Count, cles.Count - blocs.Count);
            }
        });
        return pile;
    }

    private static string Cle(BlocMisEnForme b) => string.Join("\u0001", new[] { b.Genre, b.Retrait.ToString(), b.Nombre.ToString(), b.Numerote.ToString(), b.Code }.Concat(b.Morceaux.Select(Cle)).Concat(b.Colonnes).Concat(b.Rangees.SelectMany(r => r.Select(c => string.Join("\u0002", c.Select(Cle))).Append("\u0003"))));

    private static string Cle(MorceauMisEnForme m) => $"{m.Gras}{m.Italique}{m.Code}{m.Lien}\u0002{m.Texte}";

    /// <summary>Les lignes d'un bloc de code ; dans une différence (une ligne au moins est ajoutée), « ajoute » et « retire ». La même règle que le site.</summary>
    internal static (string Texte, string Sorte)[] LignesDuCode(string code)
    {
        var lignes = code.Split('\n');
        if (!lignes.Any(l => l.StartsWith('+')) || !lignes.All(l => l.Length == 0 || "+-@ ".Contains(l[0]))) return lignes.Select(l => (l, "")).ToArray();
        return lignes.Select(l => (l, l.StartsWith('+') ? "ajoute" : l.StartsWith('-') ? "retire" : "")).ToArray();
    }
    private static FrameworkElement Code(string code, AllureDuCode a)
    {
        var t = new TextBlock { FontFamily = a.Police, TextWrapping = a.Defile ? TextWrapping.NoWrap : TextWrapping.Wrap };
        if (a.Taille is { } taille) t.FontSize = taille;
        if (a.Encre is { } encre) t.Foreground = encre;
        Ligne(t, a.HauteurDeLigne);
        foreach (var (ligne, sorte) in LignesDuCode(code))
        {
            if (t.Inlines.Count > 0) t.Inlines.Add(new LineBreak());
            var run = new Run(ligne);
            if ((sorte == "ajoute" ? a.Ajoute : sorte == "retire" ? a.Retire : null) is { } teinte) { run.Background = teinte.Fond; if (teinte.Encre is { } sienne) run.Foreground = sienne; }
            t.Inlines.Add(run);
        }
        return new Border
        {
            Padding = a.Marges, CornerRadius = new CornerRadius(a.Rayon), Background = a.Fond, BorderThickness = a.Bord, BorderBrush = a.CouleurDuBord,
            Child = a.Defile ? new ScrollViewer { Content = t, HorizontalScrollBarVisibility = ScrollBarVisibility.Auto, VerticalScrollBarVisibility = ScrollBarVisibility.Disabled, Focusable = false } : t,
        };
    }

    /// <summary>Une ligne de la hauteur voulue par le CSS, exactement ; rien : celle de la police.</summary>
    private static void Ligne(TextBlock t, double? hauteur)
    {
        if (hauteur is not { } h || h <= 0) return;
        t.LineHeight = h;
        t.LineStackingStrategy = LineStackingStrategy.BlockLineHeight;
    }

    /// <summary>Le texte des paragraphes d'une page dessinée ; ce que la page a déjà posé sur la vue (police, taille, couleur) n'est pas répété.</summary>
    private static T Ecrit<T>(T t, AllureDuTexte? e) where T : TextBlock
    {
        if (e is null) return t;
        if (e.Police is { } police) t.FontFamily = police;
        if (e.Taille is { } taille) t.FontSize = taille;
        if (e.Encre is { } encre) t.Foreground = encre;
        t.FontWeight = e.Graisse;
        t.FontStyle = e.Style;
        Ligne(t, e.HauteurDeLigne);
        return t;
    }

    /// <summary>
    /// Les titres du site : 1,35, 1,2 et 1,1 fois la taille du texte qui les entoure, en demi-gras, sur des lignes de 1,3 fois leur taille.
    /// La taille suit celle de la vue (« pile »), que la page peut changer après coup.
    /// </summary>
    private static TextBlock Titre(BlocMisEnForme b, AllureDuCode? a, FrameworkElement pile)
    {
        var titre = Ecrit(EnLigne(b.Morceaux, a), a?.Texte);
        var fois = b.Nombre == 1 ? 1.35 : b.Nombre == 2 ? 1.2 : 1.1;
        titre.FontWeight = FontWeights.SemiBold;
        if (a?.Texte?.Taille is { } taille) { titre.FontSize = taille * fois; titre.LineHeight = taille * fois * 1.3; }
        else
        {
            titre.SetBinding(TextBlock.FontSizeProperty, new System.Windows.Data.Binding { Source = pile, Path = new PropertyPath(TextElement.FontSizeProperty), Converter = new FoisLaTaille(fois) });
            titre.SetBinding(TextBlock.LineHeightProperty, new System.Windows.Data.Binding { Source = pile, Path = new PropertyPath(TextElement.FontSizeProperty), Converter = new FoisLaTaille(fois * 1.3) });
        }
        titre.LineStackingStrategy = LineStackingStrategy.BlockLineHeight;
        AutomationProperties.SetHeadingLevel(titre, (AutomationHeadingLevel)Math.Min(6, b.Nombre + 2));
        return titre;
    }

    private static FrameworkElement Bloc(BlocMisEnForme b, AllureDuCode? a, FrameworkElement pile)
    {
        var e = a?.Texte;
        switch (b.Genre)
        {
            case "titre": return Titre(b, a, pile);
            case "point":
                var ligne = new DockPanel();
                var marque = Ecrit(new TextBlock { Text = b.Numerote ? b.Nombre + "." : "•", MinWidth = 16, Margin = new Thickness(0, 0, 6, 0) }, e);
                DockPanel.SetDock(marque, Dock.Left);
                ligne.Children.Add(marque);
                ligne.Children.Add(Ecrit(EnLigne(b.Morceaux, a), e));
                return ligne;
            case "code": return Code(b.Code, a ?? AllureDuCode.DeWindows);
            case "tableau": return Tableau(b, a);
            case "trait": return e is null ? new Border { Height = 1, Background = Brushes.Gray, Opacity = 0.35 } : new Border { Height = e.Pixel, Background = AllureDuCode.Gris(89) };
            default: return Ecrit(EnLigne(b.Morceaux, a), e);
        }
    }

    /// <summary>
    /// Ses colonnes prennent la largeur de leur contenu, 320 points au plus ; trop large pour la place, il défile de côté. Dans une page
    /// dessinée, la case du site : 0,35 em et 0,75 em autour du texte, un trait gris d'un pixel, un en-tête gris clair.
    /// </summary>
    private static FrameworkElement Tableau(BlocMisEnForme b, AllureDuCode? a)
    {
        var e = a?.Texte;
        var grille = new Grid { HorizontalAlignment = HorizontalAlignment.Left };
        foreach (var _ in b.Colonnes) grille.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });
        for (var y = 0; y < b.Rangees.Count; y++)
        {
            grille.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
            for (var x = 0; x < b.Colonnes.Count; x++)
            {
                var texte = Ecrit(EnLigne(x < b.Rangees[y].Count ? b.Rangees[y][x] : new(), a), e);
                texte.MaxWidth = 320;
                texte.TextAlignment = b.Colonnes[x] switch { "droite" => TextAlignment.Right, "centre" => TextAlignment.Center, _ => TextAlignment.Left };
                texte.HorizontalAlignment = b.Colonnes[x] switch { "droite" => HorizontalAlignment.Right, "centre" => HorizontalAlignment.Center, _ => HorizontalAlignment.Left };
                var trait = e?.Pixel ?? 1;
                var cellule = new Border { Child = texte, Padding = e is null ? new Thickness(10, 6, 10, 6) : new Thickness(e.Em * 0.75, e.Em * 0.35, e.Em * 0.75, e.Em * 0.35), BorderThickness = new Thickness(x == 0 ? trait : 0, y == 0 ? trait : 0, trait, trait) };
                if (e is null) cellule.SetResourceReference(Border.BorderBrushProperty, "ControlStrokeColorDefaultBrush"); else cellule.BorderBrush = AllureDuCode.Gris(89);
                if (y == 0) { texte.FontWeight = FontWeights.SemiBold; cellule.Background = e is null ? Apparence.FondDiscret : AllureDuCode.Gris(26); }
                Grid.SetRow(cellule, y);
                Grid.SetColumn(cellule, x);
                grille.Children.Add(cellule);
            }
        }
        return new ScrollViewer { Content = grille, HorizontalScrollBarVisibility = ScrollBarVisibility.Auto, VerticalScrollBarVisibility = ScrollBarVisibility.Disabled, HorizontalAlignment = HorizontalAlignment.Left };
    }

    private static TextBlock EnLigne(List<MorceauMisEnForme> morceaux, AllureDuCode? a = null)
    {
        var t = new TextBlock { TextWrapping = TextWrapping.Wrap };
        foreach (var m in morceaux)
        {
            var run = new Run(m.Texte);
            if (m.Gras) run.FontWeight = FontWeights.Bold;
            if (m.Italique) run.FontStyle = FontStyles.Italic;
            if (m.Code) { run.FontFamily = a?.Police ?? Polices.Code; run.Background = a is null ? Apparence.FondDiscret : a.Mot.Fond; if (a?.Mot.Encre is { } encre) run.Foreground = encre; }
            if (m.Lien == "") { t.Inlines.Add(run); continue; }
            // L'adresse a été vérifiée (https, mailto, tel) ; elle l'est encore avant de quitter l'application.
            var lien = new Hyperlink(run);
            lien.Click += (_, _) => UI.Lancer(() => UI.OuvrirExterne(m.Lien));
            t.Inlines.Add(lien);
        }
        return t;
    }
}

${MISE_EN_FORME_CS}`;

/** Le même texte dans une page dessinée : le CSS donne l'allure du code (Humalis/CodeDessine.cs). */
export const CODE_DESSINE_CS = String.raw`// Produit par Humalis : le code d'un texte mis en forme, dans une page dessinée.
using System;
using System.Linq;
using System.Windows;
using System.Windows.Media;

namespace Humalis;

public static class TexteMisEnFormeDessine
{
    public static FrameworkElement Vue(Func<string> texte, string? id, Func<StyleDessine[]> parties)
    {
        // La même allure tant que rien ne change : le texte qui s'allonge ne refait que ses derniers blocs.
        (StyleDessine[] De, ContexteDessin X, double Et, AllureDuCode Allure)? garde = null;
        return TexteMisEnForme.Vue(texte, id, () =>
        {
            var (l, x, et) = (parties(), Dessin.ContexteSuivi, Dessin.EchelleTexteSuivie);
            if (garde is not { } g || !g.De.SequenceEqual(l) || g.X != x || g.Et != et) garde = g = (l, x, et, Lire(l, x, et));
            return g.Allure;
        });
    }

    /// <summary>
    /// « parties » : le bloc de code, son texte, une ligne ajoutée, une ligne retirée, un mot ; puis, quand la page le donne, un paragraphe
    /// (« mef-p »). Sans lui, le texte garde la police, la taille et la couleur que la page a posées (Dessin.Riche), et prend du bloc de code,
    /// qui en hérite, sa graisse et sa hauteur de ligne.
    /// </summary>
    private static AllureDuCode Lire(StyleDessine[] l, ContexteDessin x, double et)
    {
        var (pre, code) = (l[0], l[1]);
        var p = l.Length > 5 ? l[5] : null;
        var s = p ?? pre;
        static Brush? Fond(StyleDessine s) => s.Fonds.FirstOrDefault()?.C is { } c ? StyleDessine.Geler(new SolidColorBrush(c)) : null;
        AllureDuCode.Teinte Teinte(StyleDessine s) => new(s.Pinceau, Fond(s));
        double? Ligne(StyleDessine s) => s.HauteurLigne is { } px ? px * x.Z * et : s.Interligne is { } fois ? fois * s.Taille * x.Z * et : null;
        var pa = pre.Interieur(null, x);
        var e = pre.BordsEp;
        // WPF ne donne qu'une couleur au bord : celle du premier côté tracé.
        var bord = Enumerable.Range(0, 4).Where(i => e[i] > 0 && pre.BordsC[i].A > 0).Select(i => (Color?)pre.BordsC[i]).FirstOrDefault();
        var texte = new AllureDuTexte(p?.Police.FontFamily, p is null ? null : Math.Max(1, p.Taille * x.Z * et), p?.Pinceau,
            FontWeight.FromOpenTypeWeight((int)Math.Clamp(s.Graisse, 1, 999)), s.Italique ? FontStyles.Italic : FontStyles.Normal, Ligne(s), Math.Max(1, s.Taille * x.Z * et), x.Z);
        return new AllureDuCode(Fond(pre), pre.Coins[0] * x.Z, new Thickness(pa[3], pa[0], pa[1], pa[2]), code.Police.FontFamily, Math.Max(1, code.Taille * x.Z * et), code.Pinceau, Teinte(l[2]), Teinte(l[3]), Teinte(l[4]), pre.DefileCote,
            bord is { } c ? new Thickness(e[3] * x.Z, e[0] * x.Z, e[1] * x.Z, e[2] * x.Z) : default, bord is { } couleur ? StyleDessine.Geler(new SolidColorBrush(couleur)) : null, Ligne(code), texte);
    }
}
`;
