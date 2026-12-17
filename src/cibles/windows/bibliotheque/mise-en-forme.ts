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

    private static string Cle(BlocMisEnForme b) => string.Join("\u0001", new[] { b.Genre, b.Retrait.ToString(), b.Nombre.ToString(), b.Numerote.ToString(), b.Code }.Concat(b.Morceaux.Select(m => $"{m.Gras}{m.Italique}{m.Code}{m.Lien}\u0002{m.Texte}")));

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
            case "trait": return new Border { Height = 1, Background = Brushes.Gray, Opacity = 0.35 };
            default: return EnLigne(b.Morceaux);
        }
    }

    private static TextBlock EnLigne(List<MorceauMisEnForme> morceaux)
    {
        var t = new TextBlock { TextWrapping = TextWrapping.Wrap };
        foreach (var m in morceaux)
        {
            var run = new Run(m.Texte);
            if (m.Gras) run.FontWeight = FontWeights.Bold;
            if (m.Italique) run.FontStyle = FontStyles.Italic;
            if (m.Code) { run.FontFamily = new FontFamily("Cascadia Mono, Consolas"); run.Background = Apparence.FondDiscret; }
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
