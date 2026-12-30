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

/// <summary>L'allure du code : celle de Windows, ou celle que le CSS d'une page dessinée donne au bloc, à son texte, aux lignes d'une différence et à un mot.</summary>
public sealed record AllureDuCode(Brush? Fond, double Rayon, Thickness Marges, FontFamily Police, double? Taille, Brush? Encre, AllureDuCode.Teinte Ajoute, AllureDuCode.Teinte Retire, AllureDuCode.Teinte Mot, bool Defile = false)
{
    public sealed record Teinte(Brush? Encre, Brush? Fond);
    private static SolidColorBrush Pinceau(byte a, byte r, byte v, byte b) { var p = new SolidColorBrush(Color.FromArgb(a, r, v, b)); p.Freeze(); return p; }
    private static readonly Teinte vert = new(null, Pinceau(41, 46, 160, 67)), rouge = new(null, Pinceau(41, 218, 54, 51));
    public static AllureDuCode DeWindows => new(Apparence.FondDiscret, 6, new Thickness(12), Polices.Code, null, null, vert, rouge, new(null, null));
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
                var vue = Bloc(blocs[i], a);
                vue.Margin = new Thickness(blocs[i].Retrait * 22, i == 0 ? 0 : 8, 0, 0);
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
        foreach (var (ligne, sorte) in LignesDuCode(code))
        {
            if (t.Inlines.Count > 0) t.Inlines.Add(new LineBreak());
            var run = new Run(ligne);
            if ((sorte == "ajoute" ? a.Ajoute : sorte == "retire" ? a.Retire : null) is { } teinte) { run.Background = teinte.Fond; if (teinte.Encre is { } sienne) run.Foreground = sienne; }
            t.Inlines.Add(run);
        }
        return new Border
        {
            Padding = a.Marges, CornerRadius = new CornerRadius(a.Rayon), Background = a.Fond,
            Child = a.Defile ? new ScrollViewer { Content = t, HorizontalScrollBarVisibility = ScrollBarVisibility.Auto, VerticalScrollBarVisibility = ScrollBarVisibility.Disabled, Focusable = false } : t,
        };
    }

    private static FrameworkElement Bloc(BlocMisEnForme b, AllureDuCode? a)
    {
        switch (b.Genre)
        {
            case "titre":
                var titre = EnLigne(b.Morceaux, a);
                titre.FontSize = b.Nombre == 1 ? 22 : b.Nombre == 2 ? 18 : 15;
                titre.FontWeight = FontWeights.SemiBold;
                AutomationProperties.SetHeadingLevel(titre, (AutomationHeadingLevel)Math.Min(6, b.Nombre + 2));
                return titre;
            case "point":
                var ligne = new DockPanel();
                var marque = new TextBlock { Text = b.Numerote ? b.Nombre + "." : "•", MinWidth = 16, Margin = new Thickness(0, 0, 6, 0) };
                DockPanel.SetDock(marque, Dock.Left);
                ligne.Children.Add(marque);
                ligne.Children.Add(EnLigne(b.Morceaux, a));
                return ligne;
            case "code": return Code(b.Code, a ?? AllureDuCode.DeWindows);
            case "tableau": return Tableau(b);
            case "trait": return new Border { Height = 1, Background = Brushes.Gray, Opacity = 0.35 };
            default: return EnLigne(b.Morceaux, a);
        }
    }

    /// <summary>Ses colonnes prennent la largeur de leur contenu, 320 points au plus ; trop large pour la place, il défile de côté.</summary>
    private static FrameworkElement Tableau(BlocMisEnForme b)
    {
        var grille = new Grid { HorizontalAlignment = HorizontalAlignment.Left };
        foreach (var _ in b.Colonnes) grille.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });
        for (var y = 0; y < b.Rangees.Count; y++)
        {
            grille.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
            for (var x = 0; x < b.Colonnes.Count; x++)
            {
                var texte = EnLigne(x < b.Rangees[y].Count ? b.Rangees[y][x] : new());
                texte.MaxWidth = 320;
                texte.TextAlignment = b.Colonnes[x] switch { "droite" => TextAlignment.Right, "centre" => TextAlignment.Center, _ => TextAlignment.Left };
                texte.HorizontalAlignment = b.Colonnes[x] switch { "droite" => HorizontalAlignment.Right, "centre" => HorizontalAlignment.Center, _ => HorizontalAlignment.Left };
                var cellule = new Border { Child = texte, Padding = new Thickness(10, 6, 10, 6), BorderThickness = new Thickness(x == 0 ? 1 : 0, y == 0 ? 1 : 0, 1, 1) };
                cellule.SetResourceReference(Border.BorderBrushProperty, "ControlStrokeColorDefaultBrush");
                if (y == 0) { texte.FontWeight = FontWeights.SemiBold; cellule.Background = Apparence.FondDiscret; }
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

    private static AllureDuCode Lire(StyleDessine[] l, ContexteDessin x, double et)
    {
        var (pre, code) = (l[0], l[1]);
        static Brush? Fond(StyleDessine s) => s.Fonds.FirstOrDefault()?.C is { } c ? StyleDessine.Geler(new SolidColorBrush(c)) : null;
        AllureDuCode.Teinte Teinte(StyleDessine s) => new(s.Pinceau, Fond(s));
        var p = pre.Interieur(null, x);
        return new AllureDuCode(Fond(pre), pre.Coins[0] * x.Z, new Thickness(p[3], p[0], p[1], p[2]), code.Police.FontFamily, Math.Max(1, code.Taille * x.Z * et), code.Pinceau, Teinte(l[2]), Teinte(l[3]), Teinte(l[4]), pre.DefileCote);
    }
}
`;
