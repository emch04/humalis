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

/// <summary>Un TextBlock par paragraphe ; seuls les blocs qui ont changé sont refaits quand le texte s'allonge.</summary>
public static class TexteMisEnForme
{
    public static FrameworkElement Vue(Func<string> texte, string? id = null)
    {
        var pile = new StackPanel();
        if (id is not null) AutomationProperties.SetAutomationId(pile, id);
        var cles = new List<string>();
        new Effet(() =>
        {
            var blocs = MiseEnForme.Analyser(texte());
            for (var i = 0; i < blocs.Count; i++)
            {
                var cle = Cle(blocs[i]);
                if (i < cles.Count && cles[i] == cle) continue;
                var vue = Bloc(blocs[i]);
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

    private static FrameworkElement Bloc(BlocMisEnForme b)
    {
        switch (b.Genre)
        {
            case "titre":
                var titre = EnLigne(b.Morceaux);
                titre.FontSize = b.Nombre == 1 ? 22 : b.Nombre == 2 ? 18 : 15;
                titre.FontWeight = FontWeights.SemiBold;
                AutomationProperties.SetHeadingLevel(titre, (AutomationHeadingLevel)Math.Min(6, b.Nombre + 2));
                return titre;
            case "point":
                var ligne = new DockPanel();
                var marque = new TextBlock { Text = b.Numerote ? b.Nombre + "." : "•", MinWidth = 16, Margin = new Thickness(0, 0, 6, 0) };
                DockPanel.SetDock(marque, Dock.Left);
                ligne.Children.Add(marque);
                ligne.Children.Add(EnLigne(b.Morceaux));
                return ligne;
            case "code": return UI.Code(b.Code);
            case "tableau": return Tableau(b);
            case "trait": return new Border { Height = 1, Background = Brushes.Gray, Opacity = 0.35 };
            default: return EnLigne(b.Morceaux);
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

    private static TextBlock EnLigne(List<MorceauMisEnForme> morceaux)
    {
        var t = new TextBlock { TextWrapping = TextWrapping.Wrap };
        foreach (var m in morceaux)
        {
            var run = new Run(m.Texte);
            if (m.Gras) run.FontWeight = FontWeights.Bold;
            if (m.Italique) run.FontStyle = FontStyles.Italic;
            if (m.Code) { run.FontFamily = Polices.Code; run.Background = Apparence.FondDiscret; }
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
