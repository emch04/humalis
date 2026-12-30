/**
 * Ce qui entoure les pages : la fenêtre, la navigation, le thème, les messages, les
 * minuteries, la mémoire de l'appareil (chiffrée par Windows pour les secrets), le serveur
 * Humalis et la session.
 */
export const SYSTEME_CS = String.raw`// Produit par Humalis : la fenêtre, la navigation, le thème, les messages et la mémoire.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Threading;

namespace Humalis;

/// <summary>Les réglages écrits par le compilateur au démarrage (App.cs).</summary>
public static class Configuration
{
    public static string Nom = "Application";
    public static string Serveur = "http://localhost:3000";
    /// <summary>Une API existante (« session astratra » sur une source) : où elle écrit ses messages d'erreur. Null pour un serveur Humalis.</summary>
    public static string? ErreurDeLApi;
    /// <summary>L'adresse du site en ligne (bloc « site : ») : un lien vers « /images/logo.svg » y mène.</summary>
    public static string AdresseDuSite = "";
    /// <summary>Le dossier des données de l'application, dans %LOCALAPPDATA%.</summary>
    public static string Identifiant = "humalis.application";
    public static string ModeDepart = "automatique";
    public static double LargeurContenu = 960;
    /// <summary>« dessinee pour 1280 par 820 » sur la page de départ : la place de la page dans la fenêtre qui s'ouvre.</summary>
    public static Size TaillePage;
    /// <summary>« couleur fond clair "…" sombre "…" » du thème : le fond de toutes les pages (null : celui de Windows).</summary>
    public static (string clair, string sombre)? FondPage;
    /// <summary>« couleur texte clair "…" sombre "…" » du thème : l'encre de toutes les pages.</summary>
    public static (string clair, string sombre)? EncrePage;
}

/// <summary>Ce que la personne a écrit dans les champs d'une page, le temps de la redessiner : en mémoire seulement.</summary>
public static class SaisiesGardees
{
    /// <summary>Chaque champ par sa sorte, son nom et son rang parmi ceux du même nom (une liste répète les siens).</summary>
    private static IEnumerable<(string Cle, System.Windows.Controls.Control Champ)> Champs()
    {
        if (System.Windows.Application.Current?.MainWindow is not { } fenetre) yield break;
        var rangs = new Dictionary<string, int>();
        var file = new Stack<DependencyObject>(new DependencyObject[] { fenetre });
        while (file.Count > 0)
        {
            var d = file.Pop();
            if (d is System.Windows.Controls.TextBox { IsReadOnly: false } or System.Windows.Controls.PasswordBox or System.Windows.Controls.ComboBox or System.Windows.Controls.CheckBox or System.Windows.Controls.RadioButton or System.Windows.Controls.DatePicker or ChoixHeureHumalis
                && (AutomationProperties.GetAutomationId(d) is { Length: > 0 } dit ? dit : ((FrameworkElement)d).Name) is { Length: > 0 } nom)
            {
                var sorte = $"{d.GetType().Name} {nom}";
                rangs[sorte] = rangs.GetValueOrDefault(sorte) + 1;
                yield return ($"{sorte} {rangs[sorte]}", (System.Windows.Controls.Control)d);
            }
            for (var i = VisualTreeHelper.GetChildrenCount(d) - 1; i >= 0; i--) file.Push(VisualTreeHelper.GetChild(d, i));
        }
    }

    private static object? Lire(System.Windows.Controls.Control c) => c switch
    {
        System.Windows.Controls.TextBox t => t.Text,
        System.Windows.Controls.PasswordBox p => p.Password,
        System.Windows.Controls.ComboBox l => l.SelectedIndex,
        System.Windows.Controls.Primitives.ToggleButton b => b.IsChecked,
        System.Windows.Controls.DatePicker j => j.SelectedDate,
        ChoixHeureHumalis h => h.Valeur,
        _ => null,
    };

    private static Dictionary<string, object?> attendues = new();
    private static DispatcherTimer? attente;

    /// <summary>Ce qui est à l'écran, et ce qui attendait encore son champ.</summary>
    public static Dictionary<string, object?> Relever()
    {
        var tout = new Dictionary<string, object?>(attente is null ? new() : attendues);
        foreach (var (cle, champ) in Champs()) if (!tout.ContainsKey(cle) || champ.IsKeyboardFocusWithin) tout[cle] = Lire(champ);
        return tout;
    }

    public static void Reposer(Dictionary<string, object?> ecrit)
    {
        attente?.Stop();
        attente = null;
        if (ecrit.Count == 0) return;
        attendues = ecrit;
        // Un formulaire n'arrive parfois qu'après la lecture de ses données : on l'attend trois secondes, jamais sur une autre page.
        var (page, tours, vus) = (Routeur.Page, 0, new HashSet<System.Windows.Controls.Control>());
        var minuteur = new DispatcherTimer(DispatcherPriority.Loaded) { Interval = TimeSpan.FromMilliseconds(50) };
        minuteur.Tick += (_, _) =>
        {
            if (Routeur.Page != page || ++tours > 60) { minuteur.Stop(); if (attente == minuteur) attente = null; return; }
            foreach (var (cle, champ) in Champs().ToList())
            {
                if (vus.Contains(champ) || !ecrit.TryGetValue(cle, out var valeur)) continue;
                // Une liste sans ses choix les attend encore.
                if (champ is System.Windows.Controls.ComboBox l && valeur is int rang && rang >= l.Items.Count) continue;
                vus.Add(champ);
                if (champ.IsKeyboardFocusWithin || Equals(valeur, Lire(champ))) continue;
                switch (champ)
                {
                    case System.Windows.Controls.TextBox t: t.Text = valeur as string ?? ""; break;
                    case System.Windows.Controls.PasswordBox p: p.Password = valeur as string ?? ""; break;
                    case System.Windows.Controls.ComboBox liste: liste.SelectedIndex = valeur as int? ?? -1; break;
                    case System.Windows.Controls.Primitives.ToggleButton b: b.IsChecked = valeur as bool?; break;
                    case System.Windows.Controls.DatePicker j: j.SelectedDate = valeur as DateTime?; break;
                    case ChoixHeureHumalis h: h.PoserTexte(valeur as string ?? ""); break;
                }
            }
        };
        attente = minuteur;
        minuteur.Start();
    }
}

/// <summary>Le thème : clair, sombre ou celui de Windows ; le choix de la personne est gardé.</summary>
public static class Apparence
{
    public static readonly Signal Mode = new(Memoire.Lire("humalis:theme") as string ?? Configuration.ModeDepart);
    private static readonly Signal systemeSombre = new(LireSystemeSombre());
    private static bool systemeEcoute;

    private static bool LireSystemeSombre()
    {
        if (SystemParameters.HighContrast)
        {
            var c = SystemColors.WindowColor;
            return 0.2126 * c.R + 0.7152 * c.G + 0.0722 * c.B < 128;
        }
        try
        {
            using var cle = Microsoft.Win32.Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Themes\Personalize");
            return cle?.GetValue("AppsUseLightTheme") is int clair && clair == 0;
        }
        catch (Exception) { return false; }
    }

    private static void EcouterSysteme()
    {
        if (systemeEcoute) return;
        systemeEcoute = true;
        Microsoft.Win32.SystemEvents.UserPreferenceChanged += (_, _) =>
        {
            void Verifier()
            {
                var sombre = LireSystemeSombre();
                if (sombre == V.B(systemeSombre.Valeur)) return;
                systemeSombre.Ecrire(sombre);
                if ((Mode.Valeur as string) is "sombre" or "clair") return;
                var ecrit = SaisiesGardees.Relever();
                Appliquer();
                Routeur.Redessiner(ecrit);
            }
            if (System.Windows.Application.Current?.Dispatcher is { } fil && !fil.CheckAccess()) fil.BeginInvoke(Verifier);
            else Verifier();
        };
    }

    public static bool Sombre
    {
        get
        {
            EcouterSysteme();
            var mode = Mode.Lire() as string;
            if (mode == "sombre") return true;
            if (mode == "clair") return false;
            return V.B(systemeSombre.Lire());
        }
    }

    /// <summary>« theme est automatique » : le thème suit celui de Windows.</summary>
    public static bool Automatique => Mode.Lire() as string is not ("sombre" or "clair");

#pragma warning disable WPF0001
    public static void Appliquer()
    {
        EcouterSysteme();
        if (System.Windows.Application.Current is not { } app) return;
        app.ThemeMode = (Mode.Valeur as string) switch { "sombre" => ThemeMode.Dark, "clair" => ThemeMode.Light, _ => ThemeMode.System };
        if (app.MainWindow is { } fenetre) PeindreFenetre(fenetre);
    }

    /// <summary>Le fond et l'encre du thème (« couleur fond », « couleur texte »), dans le mode actuel ; sans eux, ceux de Windows.</summary>
    public static void PeindreFenetre(Window fenetre)
    {
        if (Configuration.FondPage is { } fond) fenetre.Background = Choisir(fond.clair, fond.sombre);
        if (Configuration.EncrePage is { } encre) fenetre.Foreground = Choisir(encre.clair, encre.sombre);
    }
#pragma warning restore WPF0001

    /// <summary>« changer theme par sombre » ; « bascule » passe de l'un à l'autre.</summary>
    public static void Definir(string mode)
    {
        var ecrit = SaisiesGardees.Relever();
        var nouveau = mode == "bascule" ? (Sombre ? "clair" : "sombre") : mode;
        Mode.Ecrire(nouveau);
        Memoire.Ecrire("humalis:theme", nouveau);
        Appliquer();
        Routeur.Redessiner(ecrit);
    }

    private static readonly Dictionary<string, SolidColorBrush> pinceaux = new();

    public static SolidColorBrush Pinceau(string hexa)
    {
        if (pinceaux.TryGetValue(hexa, out var p)) return p;
        try { p = new SolidColorBrush((Color)ColorConverter.ConvertFromString(hexa)); }
        catch (Exception) { p = new SolidColorBrush(Colors.Transparent); }
        p.Freeze();
        pinceaux[hexa] = p;
        return p;
    }

    /// <summary>« avec degrade bleu-violet-horizontal ».</summary>
    public static Brush Degrade(Brush de, Brush vers, string direction)
    {
        var a = (de as SolidColorBrush)?.Color ?? Colors.Transparent;
        var b = (vers as SolidColorBrush)?.Color ?? Colors.Transparent;
        var fin = direction switch { "horizontal" => new Point(1, 0), "vertical" => new Point(0, 1), _ => new Point(1, 1) };
        return new LinearGradientBrush(a, b, new Point(0, 0), fin);
    }

    /// <summary>Une couleur du thème, dans le mode actuel.</summary>
    public static Brush Choisir(string clair, string sombre) => Pinceau(Sombre ? sombre : clair);

    private static Brush Ressource(string nom, string defaut) => System.Windows.Application.Current?.TryFindResource(nom) as Brush ?? Pinceau(defaut);

    public static Brush Accent => Ressource("AccentFillColorDefaultBrush", "#0067C0");
    public static Brush FondDiscret => Ressource("CardBackgroundFillColorDefaultBrush", Sombre ? "#2B2B2B" : "#F3F3F3");
    public static Brush FondCarte => Ressource("CardBackgroundFillColorDefaultBrush", Sombre ? "#2B2B2B" : "#FFFFFF");
    /// <summary>Ce qui se pose sur la page (carte d'accord, message, fenêtre) : toujours opaque, jamais la page lue au travers.</summary>
    public static Brush FondFlottant => Ressource("SolidBackgroundFillColorQuarternaryBrush", "#00FFFFFF") is SolidColorBrush { Color.A: 255 } b ? b : Pinceau(Sombre ? "#2C2C2C" : "#FFFFFF");
    public static Brush BordureCarte => Ressource("CardStrokeColorDefaultBrush", Sombre ? "#3A3A3A" : "#E5E5E5");
}

/// <summary>Les langues du programme (bloc « langues ») : celle choisie par la personne est gardée.</summary>
public static class Langues
{
    /// <summary>Les langues, la langue de base en premier.</summary>
    public static (string code, string nom)[] Toutes = { ("fr", "Français") };
    public static readonly Signal Code = new();

    /// <summary>Au démarrage : la langue gardée, sinon celle de Windows si le programme l'a, sinon la première.</summary>
    public static void Initialiser()
    {
        var gardee = Memoire.Lire("humalis:langue") as string;
        var connue = gardee is not null && Toutes.Any(l => l.code == gardee);
        suitWindows.Ecrire(!connue);
        Code.Ecrire(connue ? gardee : DeWindows);
    }

    private static readonly Signal suitWindows = new(true);

    /// <summary>La personne n'a pas choisi : la langue suit celle de Windows.</summary>
    public static bool Automatique => suitWindows.Lire() is true;

    private static string DeWindows
    {
        get
        {
            var systeme = System.Globalization.CultureInfo.CurrentUICulture.TwoLetterISOLanguageName;
            return Toutes.Any(l => l.code == systeme) ? systeme : Toutes[0].code;
        }
    }

    public static string Actuelle => Code.Lire() as string ?? Toutes[0].code;

    public static System.Globalization.CultureInfo Culture
    {
        get
        {
            var code = Actuelle;
            var nom = code switch { "fr" => "fr-FR", "en" => "en-GB", "es" => "es-ES", "pt" => "pt-PT", "de" => "de-DE", "it" => "it-IT", "nl" => "nl-NL", "sw" => "sw-KE", "ln" => "fr-CD", _ => code };
            try { return System.Globalization.CultureInfo.GetCultureInfo(nom); }
            catch (System.Globalization.CultureNotFoundException) { return V.Fr; }
        }
    }

    /// <summary>« changer langue par anglais » : toute la page se redessine dans la nouvelle langue.</summary>
    public static void Changer(string code)
    {
        var ecrit = SaisiesGardees.Relever();
        suitWindows.Ecrire(false);
        Code.Ecrire(code);
        Memoire.Ecrire("humalis:langue", code);
        Routeur.Redessiner(ecrit);
    }

    /// <summary>« changer langue par automatique » : le choix gardé s'efface.</summary>
    public static void SuivreAppareil()
    {
        var ecrit = SaisiesGardees.Relever();
        Memoire.Ecrire("humalis:langue", null);
        suitWindows.Ecrire(true);
        Code.Ecrire(DeWindows);
        Routeur.Redessiner(ecrit);
    }

    /// <summary>Le texte dans la langue choisie, sinon dans la langue de base.</summary>
    public static string T(params (string code, string texte)[] versions)
    {
        var code = Actuelle;
        foreach (var (c, t) in versions) if (c == code) return t;
        foreach (var (c, t) in versions) if (c == Toutes[0].code) return t;
        return versions.Length > 0 ? versions[0].texte : "";
    }
}

/// <summary>Les messages qui apparaissent en bas de la fenêtre, et les questions Oui / Non.</summary>
/// <summary>Dans une application aux pages « dessinee pour » : les messages et la question, avec le CSS du projet.</summary>
public static class Dessinees
{
    public static Action<string, string, double, bool, string?, Func<Task>?>? Message;
    public static Func<string, string, string, Task<bool>>? Question;
    public static Func<FrameworkElement>? Couche;
    public static Action? Imprimer;
}

public static class Messages
{
    internal static Panel? Zone;

    /// <summary>Un refus : dans « essayer », il part comme une erreur ; sinon, il est dit. Vrai, pour arrêter la suite sans code inatteignable.</summary>
    public static bool Refuser(string texte, bool dansUnEssai)
    {
        if (dansUnEssai) throw new ErreurHumalis(texte);
        Afficher(texte, "erreur");
        return true;
    }

    /// <summary>Les messages à l'écran, sans bouton : le même, redemandé, ne s'empile pas ; il reste, et son délai repart de zéro.</summary>
    private static readonly Dictionary<(string texte, string genre), DispatcherTimer?> aLEcran = new();
    private static readonly Dictionary<(string texte, string genre), Action> retraits = new();
    internal static void Montre(string texte, string genre, DispatcherTimer? fin, Action retirer) => (aLEcran[(texte, genre)], retraits[(texte, genre)]) = (fin, retirer);
    internal static void Oublie(string texte, string genre) { aLEcran.Remove((texte, genre)); retraits.Remove((texte, genre)); }
    /// <summary>Un message encore à l'écran, et son départ avant l'heure (le serveur répond de nouveau).</summary>
    public static bool EstMontre(string texte, string genre) => aLEcran.ContainsKey((texte, genre));
    public static void Retirer(string texte, string genre) { if (retraits.TryGetValue((texte, genre), out var retirer)) retirer(); }
    private static bool DejaMontre(string texte, string genre, string? libelle)
    {
        if (libelle is not null || !aLEcran.TryGetValue((texte, genre), out var fin)) return false;
        fin?.Stop();
        fin?.Start();
        return true;
    }

    public static void Afficher(string texte, string genre = "info", double millisecondes = 4000, bool persistant = false, string? libelle = null, Func<Task>? action = null)
    {
        if (Zone is null) { MessageBox.Show(texte, Configuration.Nom); return; }
        if (DejaMontre(texte, genre, libelle)) return;
        if (Dessinees.Message is { } dessiner) { dessiner(texte, genre, millisecondes, persistant, libelle, action); return; }
        var couleur = genre switch { "erreur" => "#C42B1C", "reussite" => "#0F7B0F", "avertissement" => "#9D5D00", _ => "#005FB8" };
        var ligne = new DockPanel { LastChildFill = true };
        var fermer = new Button { Content = Icones.Element("fermer", 10), Padding = new Thickness(6), Margin = new Thickness(8, 0, 0, 0), VerticalAlignment = VerticalAlignment.Center };
        AutomationProperties.SetName(fermer, "Fermer");
        DockPanel.SetDock(fermer, Dock.Right);
        ligne.Children.Add(fermer);
        if (libelle is not null && action is not null)
        {
            var bouton = new Button { Content = libelle, Margin = new Thickness(8, 0, 0, 0), VerticalAlignment = VerticalAlignment.Center };
            DockPanel.SetDock(bouton, Dock.Right);
            ligne.Children.Add(bouton);
            bouton.Click += (_, _) => UI.Lancer(action);
        }
        var t = new TextBlock { Text = texte, TextWrapping = TextWrapping.Wrap, VerticalAlignment = VerticalAlignment.Center };
        ligne.Children.Add(t);
        var carte = new Border
        {
            Child = ligne, Padding = new Thickness(12, 8, 8, 8), Margin = new Thickness(0, 8, 0, 0), CornerRadius = new CornerRadius(8),
            Background = Apparence.FondFlottant, BorderBrush = Apparence.Pinceau(couleur), BorderThickness = new Thickness(4, 1, 1, 1), MaxWidth = 420,
        };
        AutomationProperties.SetLiveSetting(carte, genre == "erreur" ? AutomationLiveSetting.Assertive : AutomationLiveSetting.Polite);
        Zone.Children.Add(carte);
        var minuterie = persistant ? null : new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(millisecondes) };
        if (libelle is null) Montre(texte, genre, minuterie, Retirer);
        void Retirer()
        {
            minuterie?.Stop();
            if (libelle is null) Oublie(texte, genre);
            Zone?.Children.Remove(carte);
        }
        fermer.Click += (_, _) => Retirer();
        if (minuterie is null) return;
        minuterie.Tick += (_, _) => Retirer();
        minuterie.Start();
    }

    /// <summary>« confirmer "…" » : une question, deux boutons.</summary>
    public static Task<bool> Confirmer(string question, string oui = "Oui", string non = "Non")
    {
        if (Dessinees.Question is { } poser && FenetrePrincipale.Courante is not null) return poser(question, oui, non);
        var fenetre = new Window
        {
            Title = Configuration.Nom, SizeToContent = SizeToContent.WidthAndHeight, ResizeMode = ResizeMode.NoResize,
            WindowStartupLocation = WindowStartupLocation.CenterOwner, Owner = System.Windows.Application.Current?.MainWindow, ShowInTaskbar = false,
        };
        var pile = new PileHumalis { Ecart = 16, Margin = new Thickness(24), MaxWidth = 420 };
        pile.Children.Add(new TextBlock { Text = question, TextWrapping = TextWrapping.Wrap });
        var boutons = new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Right };
        var bNon = new Button { Content = non, Padding = new Thickness(16, 6, 16, 6), IsCancel = true };
        var bOui = new Button { Content = oui, Padding = new Thickness(16, 6, 16, 6), Margin = new Thickness(8, 0, 0, 0), IsDefault = true };
        bOui.SetResourceReference(FrameworkElement.StyleProperty, "AccentButtonStyle");
        bOui.Click += (_, _) => fenetre.DialogResult = true;
        boutons.Children.Add(bNon);
        boutons.Children.Add(bOui);
        pile.Children.Add(boutons);
        fenetre.Content = pile;
        return Task.FromResult(fenetre.ShowDialog() == true);
    }

    /// <summary>« copier … » : le presse-papiers, puis un message.</summary>
    /// « secret » : ni dans l'historique du presse-papiers, ni dans celui du nuage ; une valeur réservée par le serveur se reconnaît seule.
    public static void Copier(string texte, string? message, bool secret = false)
    {
        try { Poser(texte, secret || ValeursReservees.Contient(texte)); }
        catch (Exception) { Afficher("Le presse-papiers n'est pas disponible.", "erreur"); return; }
        if (message is not null) Afficher(message, "reussite");
    }

    /// <summary>Les trois formats que Windows lit pour laisser une copie hors de son historique et du nuage.</summary>
    internal static void Poser(string texte, bool secret)
    {
        if (!secret) { Clipboard.SetText(texte); return; }
        var copie = new DataObject();
        copie.SetText(texte);
        copie.SetData("ExcludeClipboardContentFromMonitorProcessing", new System.IO.MemoryStream(new byte[4]));
        copie.SetData("CanIncludeInClipboardHistory", new System.IO.MemoryStream(new byte[4]));
        copie.SetData("CanUploadToCloudClipboard", new System.IO.MemoryStream(new byte[4]));
        Clipboard.SetDataObject(copie, true);
    }

    /// <summary>« telecharger … en csv » : la personne choisit où enregistrer le fichier.</summary>
    /// <summary>La fenêtre « Enregistrer sous » de Windows, avec un nom proposé : le chemin choisi, ou null si la personne renonce.</summary>
    public static string? CheminPourEnregistrer(string nom)
    {
        var choix = new Microsoft.Win32.SaveFileDialog { FileName = nom };
        return choix.ShowDialog() == true ? choix.FileName : null;
    }

    public static Task<bool> TelechargerCsv(object? liste, string fichier)
    {
        var choix = new Microsoft.Win32.SaveFileDialog { FileName = fichier, Filter = "Fichier CSV|*.csv" };
        if (choix.ShowDialog() != true) return Task.FromResult(false);
        File.WriteAllText(choix.FileName, V.EnCsv(liste), new UTF8Encoding(true));
        return Task.FromResult(true);
    }
}

/// <summary>« apres 3 secondes : », « toutes les 5 secondes : » ; arrêtées quand la page est quittée.</summary>
public sealed class Minuterie : IDisposable, ISuspendre
{
    private readonly DispatcherTimer minuterie;
    private bool attend;

    private Minuterie(double millisecondes, bool repete, Func<Task> action, Func<bool>? tantQue)
    {
        minuterie = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(Math.Max(1, millisecondes)) };
        minuterie.Tick += (_, _) =>
        {
            if (!repete) minuterie.Stop();
            if (tantQue is not null && !tantQue()) return;
            UI.Lancer(action);
        };
        minuterie.Start();
    }

    /// <summary>Page couverte : elle s'arrête ; devant de nouveau, elle repart pour un délai entier. Celle qui a déjà sonné ne ressonne pas.</summary>
    public void Suspendre()
    {
        attend |= minuterie.IsEnabled;
        minuterie.Stop();
    }

    public void Reprendre()
    {
        if (attend) minuterie.Start();
        attend = false;
    }

    public static Minuterie Apres(double millisecondes, Func<Task> action, Func<bool>? tantQue = null) => new(millisecondes, false, action, tantQue);
    public static Minuterie Toutes(double millisecondes, Func<Task> action, Func<bool>? tantQue = null) => new(millisecondes, true, action, tantQue);

    public void Arreter() => minuterie.Stop();
    public void Dispose() => minuterie.Stop();
}

/// <summary>Les valeurs données à une page (« avec id p.id ») ou lues dans son adresse.</summary>
public sealed class Arguments : Dictionary<string, object?>
{
    public object? Lire(string nom) => TryGetValue(nom, out var v) ? v : null;

    /// <summary>« avec filtre … » : absent de l'adresse, ou vide, il est rien ; un filtre de nombre qui n'en est pas un aussi.</summary>
    public object? Filtre(string nom, bool nombre = false)
    {
        var lu = Lire(nom);
        if (lu is null or "") return null;
        return !nombre ? lu : V.EstNombre(lu) ? V.N(lu) : null;
    }
}

/// <summary>L'état de la requête qui remplit une variable : en chargement, en erreur, introuvable.</summary>
public sealed class EtatRequete
{
    public readonly Signal Statut = new("repos");
    public readonly Signal Message = new("");
    public bool Est(string statut) => (Statut.Lire() as string) == statut;

    private readonly EtatRequete? cible;
    private readonly Func<bool>? garde;
    public EtatRequete() { }
    private EtatRequete(EtatRequete cible, Func<bool> garde) { this.cible = cible; this.garde = garde; }

    /// <summary>Le même état, que seule la dernière demande partie change (« la dernière requête gagne »).</summary>
    public EtatRequete Si(Func<bool> dernier) => new(this, dernier);

    public void Changer(string statut, string message = "")
    {
        if (cible is not null) { if (garde!()) cible.Changer(statut, message); return; }
        Effet.Lot(() =>
        {
            Statut.Ecrire(statut);
            Message.Ecrire(message);
        });
    }
}

/// <summary>Ce qu'une page et un composant ont en commun : l'affichage, le chargement, les minuteries, les fenêtres.</summary>
public abstract class BlocHumalis
{
    public abstract FrameworkElement Construire();
    public virtual Task Charger() => Task.CompletedTask;
    /// <summary>« appuie sur "controle+k" » : vrai si la touche a servi.</summary>
    public virtual bool Touche(string touches) => false;
    /// <summary>« quand l'utilisateur arrive en bas de » : le bas de la page est visible.</summary>
    public virtual Task EnBas() => Task.CompletedTask;

    protected readonly List<IDisposable> aArreter = new();
    private readonly Dictionary<string, Signal> visibilite = new();
    private readonly Dictionary<string, Signal> textes = new();
    private readonly Dictionary<string, EtatRequete> etats = new();
    protected readonly Dictionary<string, Func<Task>> relances = new();

    private bool quittee, couverte, reprend;

    public virtual void Quitter()
    {
        quittee = true;
        foreach (var d in aArreter) d.Dispose();
        aArreter.Clear();
        directs.Clear();
    }

    /// <summary>Couverte par une autre page : son état reste, ses réactions attendent ; le micro et la caméra s'arrêtent.</summary>
    public virtual void Suspendre()
    {
        if (couverte) return;
        couverte = true;
        foreach (var d in aArreter.ToArray())
        {
            if (d is ISuspendre s) s.Suspendre();
            else if (d is not Fermeture) d.Dispose();
        }
    }

    /// <summary>Devant de nouveau : ses réactions reprennent, sans rejouer ce qu'elle a manqué, et ses lectures sont refaites une fois.</summary>
    public virtual void Reprendre()
    {
        if (!couverte) return;
        (couverte, reprend) = (false, true);
        try { Effet.Lot(() => { foreach (var d in aArreter.ToArray()) (d as ISuspendre)?.Reprendre(); }); }
        finally { reprend = false; }
        UI.Lancer(RelireTout);
    }

    private readonly Dictionary<string, Direct> directs = new();

    /// <summary>« … en direct » : une écoute par route, arrêtée quand la page est quittée ; la dernière lecture écrite gagne.</summary>
    protected void EnDirect(string adresse, Func<Task> relire)
    {
        if (directs.TryGetValue(adresse, out var deja))
        {
            deja.Relire = relire;
            return;
        }
        var direct = new Direct(adresse, relire);
        directs[adresse] = direct;
        Arreter(direct);
    }

    /// <summary>Ce qui s'arrête avec la page. Arrivé trop tard (une réponse attendue après son départ), il s'arrête tout de suite, ou attend son retour.</summary>
    protected void Arreter(IDisposable d)
    {
        if (quittee) { d.Dispose(); return; }
        aArreter.Add(d);
        if (couverte) (d as ISuspendre)?.Suspendre();
    }

    protected Signal Visibilite(string id, bool depart = true)
    {
        if (!visibilite.TryGetValue(id, out var s)) visibilite[id] = s = new Signal(depart);
        return s;
    }

    protected bool EstVisible(string id, bool depart = true) => V.B(Visibilite(id, depart).Lire());

    /// <summary>
    /// « quand la fenetre "…" se ferme » : après chaque passage d'ouverte à fermée, quelle qu'en soit la façon (son bouton, la croix,
    /// Échap, « cacher ») ; jamais à l'ouverture. Arrêté avec la page.
    /// </summary>
    protected void SurFermeture(string id, Func<Task> action)
    {
        var ouverte = false;
        Arreter(new Effet(() =>
        {
            var lue = V.B(Visibilite(id, false).Lire());
            if (ouverte && !lue && !reprend) UI.Lancer(action);
            ouverte = lue;
        }));
    }

    /// <summary>« changer texte de "x" par … » : le texte écrit remplace celui de la page.</summary>
    protected string TexteDe(string id, Func<string> original)
    {
        if (!textes.TryGetValue(id, out var s)) textes[id] = s = new Signal();
        return s.Lire() is string t ? t : original();
    }

    protected void ChangerTexte(string id, string texte)
    {
        if (!textes.TryGetValue(id, out var s)) textes[id] = s = new Signal();
        s.Ecrire(texte);
    }

    /// <summary>Ceux des variables partagées (« partage:… ») : un bloc lit l'état de la requête d'un autre, et la relance.</summary>
    private static readonly Dictionary<string, EtatRequete> etatsPartages = new();
    private static readonly Dictionary<string, Func<Task>> relancesPartagees = new();

    protected EtatRequete Etat(string variable)
    {
        var d = variable.StartsWith("partage:") ? etatsPartages : etats;
        if (!d.TryGetValue(variable, out var e)) d[variable] = e = new EtatRequete();
        return e;
    }

    protected Dictionary<string, Func<Task>> Relances(string variable) => variable.StartsWith("partage:") ? relancesPartagees : relances;

    protected Task Recharger(string variable) => Relances(variable).TryGetValue(variable, out var relance) ? relance() : Task.CompletedTask;

    /// <summary>Relit tout ce que la page a lu sur le serveur (au retour d'un paiement), sans rejouer ses autres actions.</summary>
    public virtual Task RelireTout() => Task.WhenAll(relances.Values.Select(relance => relance()));

    private readonly Dictionary<string, (int Jeton, int Fins)> jetons = new();
    /// <summary>Ceux des variables partagées (« partage:… ») : une demande d'une page rend dépassée celle d'une autre.</summary>
    private static readonly Dictionary<string, (int Jeton, int Fins)> jetonsPartages = new();
    private Dictionary<string, (int Jeton, int Fins)> JetonsDe(string variable) => variable.StartsWith("partage:") ? jetonsPartages : jetons;

    /// <summary>Chaque requête reçoit un numéro : une réponse arrivée après une plus récente ne remplace rien.</summary>
    protected int Jeton(string variable)
    {
        var d = JetonsDe(variable);
        d[variable] = (d.GetValueOrDefault(variable).Jeton + 1, Session.Fins);
        return d[variable].Jeton;
    }

    /// <summary>Faux aussi quand la personne qui l'a demandée est partie entre-temps : sa réponse ne s'écrit pas chez une autre.</summary>
    protected bool EstDernier(string variable, int jeton) => JetonsDe(variable).GetValueOrDefault(variable) == (jeton, Session.Fins);

    /// <summary>Une fenêtre (« fenetre "Détails" : ») posée sur la page, ouverte par « montrer ».</summary>
    protected FrameworkElement Fenetre(string id, string titre, Func<UIElement?> corps, bool obligatoire = false, string? description = null)
    {
        var place = new Border { Visibility = Visibility.Collapsed };
        Border? voile = null;
        new Effet(() =>
        {
            var ouverte = EstVisible(id, false);
            if (ouverte && voile is null)
            {
                var carte = new Border
                {
                    Background = Apparence.FondFlottant, CornerRadius = new CornerRadius(8), Padding = new Thickness(24), MaxWidth = 560, MinWidth = 320,
                    HorizontalAlignment = HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Center, BorderBrush = Apparence.BordureCarte, BorderThickness = new Thickness(1),
                };
                var pile = new PileHumalis { Ecart = 16 };
                var entete = new DockPanel();
                if (!obligatoire)
                {
                    var fermer = new Button { Content = Icones.Element("fermer", 12), Padding = new Thickness(8) };
                    AutomationProperties.SetName(fermer, "Fermer");
                    fermer.Click += (_, _) => Visibilite(id, false).Ecrire(false);
                    DockPanel.SetDock(fermer, Dock.Right);
                    entete.Children.Add(fermer);
                }
                entete.Children.Add(new TextBlock { Text = titre, FontSize = 20, FontWeight = FontWeights.SemiBold, VerticalAlignment = VerticalAlignment.Center });
                pile.Children.Add(entete);
                // « avec description "…" » : sous le titre, et lue par le Narrateur avec lui.
                if (description is not null)
                {
                    pile.Children.Add(new TextBlock { Text = description, TextWrapping = TextWrapping.Wrap, Opacity = 0.75 });
                    AutomationProperties.SetHelpText(carte, description);
                }
                pile.Children.Add(Effet.SansSuivre(() => UI.Zone(corps)));
                carte.Child = new ScrollViewer { Content = pile, VerticalScrollBarVisibility = ScrollBarVisibility.Auto, MaxHeight = 640 };
                AutomationProperties.SetName(carte, titre);
                voile = new Border { Background = new SolidColorBrush(Color.FromArgb(0x80, 0, 0, 0)), Child = carte };
                if (!obligatoire) voile.MouseLeftButtonDown += (_, e) => { if (e.OriginalSource == voile) Visibilite(id, false).Ecrire(false); };
                FenetrePrincipale.Courante?.Couche.Children.Add(voile);
            }
            else if (!ouverte && voile is not null)
            {
                FenetrePrincipale.Courante?.Couche.Children.Remove(voile);
                voile = null;
            }
        });
        void Retirer() { if (voile is not null) FenetrePrincipale.Courante?.Couche.Children.Remove(voile); voile = null; }
        Arreter(new FenetrePosee(Retirer, () => Visibilite(id, false).Ecrire(false)));
        return place;
    }

}

/// <summary>Une action faite en quittant (fermer une fenêtre, arrêter un composant).</summary>
public sealed class Fermeture(Action action) : IDisposable
{
    public void Dispose() => action();
}

/// <summary>Une fenêtre posée par-dessus la page : elle s'en va avec elle, et se ferme quand une autre page la couvre.</summary>
public sealed class FenetrePosee(Action retirer, Action fermer) : IDisposable, ISuspendre
{
    public void Dispose() => retirer();
    public void Suspendre() { retirer(); fermer(); }
    public void Reprendre() { }
}

/// <summary>Ce qu'une page montre, gardé tant qu'elle est couverte par une autre.</summary>
public sealed class VueDePage
{
    internal Effet? Vie;
    internal FrameworkElement? Entete, Pied, Contenu;
}

/// <summary>Une page Humalis : ce qu'elle affiche, ce qu'elle fait au chargement, ce qu'elle arrête en partant.</summary>
public abstract class PageHumalis : BlocHumalis
{
    public abstract string Nom { get; }
    public virtual string Titre => Configuration.Nom;
    /// <summary>« connecte », « admin » ou « role:gerant,vendeur » ; null pour une page ouverte à tous.</summary>
    public virtual string? Reservee => null;
    /// <summary>Les paramètres de son adresse : les mêmes, avec d'autres filtres, montrent la même page autrement.</summary>
    public virtual string[] ParametresDAdresse => Array.Empty<string>();
    public virtual string? Sinon => null;
    public virtual bool SansEntete => false;
    public virtual bool SansPied => false;
    /// <summary>« en pleine fenetre » : la page va jusqu'aux bords, sans marge, largeur limitée ni bouton « Revenir ».</summary>
    public virtual bool PleineFenetre => false;
    /// <summary>« dessinee pour 1280 par 820 » : le CSS place tout, dans toute la fenêtre.</summary>
    public virtual bool Dessinee => false;

    /// <summary>« page "profil" dans "espace" » : la page montrée à l'endroit de « sous page ».</summary>
    public virtual PageHumalis? Enfant { get; set; }

    /// <summary>Sa vue, tant qu'elle est gardée, et la place où la personne l'a laissée.</summary>
    public VueDePage? Vue { get; private set; }
    public double Defilement { get; set; }
    internal readonly Dictionary<string, FrameworkElement> Ancres = new();

    /// <summary>Sa vue, construite si elle ne l'est pas : tout ce qu'elle suit, en-tête et pied compris, s'arrête avec elle.</summary>
    public VueDePage Composer(Func<FrameworkElement?>? entete, Func<FrameworkElement?>? pied)
    {
        if (Vue is { } gardee) return gardee;
        var vue = Vue = new VueDePage();
        vue.Vie = Effet.Racine(() =>
        {
            vue.Entete = SansEntete ? null : entete?.Invoke();
            vue.Pied = SansPied ? null : pied?.Invoke();
            vue.Contenu = Construire();
        });
        return vue;
    }

    /// <summary>La vue s'en va, l'état de la page reste : elle se refera en revenant.</summary>
    public void LacherVue()
    {
        Vue?.Vie?.Dispose();
        Vue = null;
        Ancres.Clear();
    }

    /// <summary>Quittée pour de bon.</summary>
    internal void Jeter()
    {
        Quitter();
        LacherVue();
    }

    internal void Couvrir()
    {
        Suspendre();
        Vue?.Vie?.Suspendre();
    }

    internal void Decouvrir()
    {
        Vue?.Vie?.Reprendre();
        Reprendre();
    }

    protected FrameworkElement SousPage() => Enfant?.Construire() ?? new Border();

    /// <summary>Une page dans sa page parente : la parente se dessine, l'enfant à l'endroit de « sous page ».</summary>
    public static PageHumalis Imbriquer(PageHumalis parente, PageHumalis enfant) => new PageImbriquee(parente, enfant);
}

/// <summary>Une page et sa page parente : chargées, arrêtées et réservées ensemble.</summary>
public sealed class PageImbriquee : PageHumalis
{
    private readonly PageHumalis parente;
    private PageHumalis enfant;

    public PageImbriquee(PageHumalis parente, PageHumalis enfant)
    {
        this.parente = parente;
        this.enfant = enfant;
        parente.Enfant = enfant;
    }

    public override PageHumalis? Enfant
    {
        get => enfant.Enfant;
        set => enfant.Enfant = value;
    }

    public override string Nom => enfant.Nom;
    public override string Titre => enfant.Titre;
    public override string? Reservee => enfant.Reservee ?? parente.Reservee;
    public override string[] ParametresDAdresse => enfant.ParametresDAdresse;
    public override string? Sinon => enfant.Reservee is not null ? enfant.Sinon : parente.Sinon;
    public override bool SansEntete => enfant.SansEntete || parente.SansEntete;
    public override bool SansPied => enfant.SansPied || parente.SansPied;
    public override bool PleineFenetre => enfant.PleineFenetre || parente.PleineFenetre;
    public override bool Dessinee => parente.Dessinee;
    public override FrameworkElement Construire() => parente.Construire();

    public override async Task Charger()
    {
        await parente.Charger();
        await enfant.Charger();
    }

    public override bool Touche(string touches) => enfant.Touche(touches) || parente.Touche(touches);

    public override Task RelireTout() => Task.WhenAll(parente.RelireTout(), enfant.RelireTout());

    public override async Task EnBas()
    {
        await enfant.EnBas();
        await parente.EnBas();
    }

    public override void Suspendre()
    {
        enfant.Suspendre();
        parente.Suspendre();
    }

    public override void Reprendre()
    {
        parente.Reprendre();
        enfant.Reprendre();
    }

    public override void Quitter()
    {
        enfant.Quitter();
        parente.Quitter();
    }
}

/// <summary>Un composant écrit en Humalis : il se monte dans la page, et s'arrête avec la partie qui le contient.</summary>
public abstract class ComposantHumalis : BlocHumalis
{
    /// <summary>Dans une page « dessinee pour » : ce qu'il contient, placé par la boîte qui l'appelle.</summary>
    public virtual object?[] Dessiner() => new object?[] { Construire() };

    public FrameworkElement Monter()
    {
        var element = Effet.SansSuivre(Construire);
        Suivre();
        Effet.SansSuivre(() => { UI.Lancer(Charger); return 0; });
        return element;
    }

    /// <summary>Ceux qui sont à l'écran : leurs raccourcis s'entendent avec ceux de la page.</summary>
    internal static readonly List<ComposantHumalis> Montes = new();

    /// <summary>Il s'arrête avec la partie qui le contient.</summary>
    internal void Suivre()
    {
        Montes.Add(this);
        Effet.Attacher(new VieDeComposant(this));
    }

    /// <summary>Sa page couverte, il attend avec elle ; ses raccourcis aussi.</summary>
    private sealed class VieDeComposant(ComposantHumalis c) : IDisposable, ISuspendre
    {
        public void Dispose() { Montes.Remove(c); c.Quitter(); }
        public void Suspendre() { Montes.Remove(c); c.Suspendre(); }
        public void Reprendre() { if (!Montes.Contains(c)) Montes.Add(c); c.Reprendre(); }
    }
}

/// <summary>« quand on arrete d'ecrire dans » : l'action part après un temps sans frappe.</summary>
public sealed class Pause : IDisposable, ISuspendre
{
    private readonly DispatcherTimer minuterie;
    private bool attend;

    public Pause(double millisecondes, Func<Task> action)
    {
        minuterie = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(Math.Max(1, millisecondes)) };
        minuterie.Tick += (_, _) => { minuterie.Stop(); UI.Lancer(action); };
    }

    public void Suspendre()
    {
        attend |= minuterie.IsEnabled;
        minuterie.Stop();
    }

    public void Reprendre()
    {
        if (attend) minuterie.Start();
        attend = false;
    }

    public void Relancer()
    {
        minuterie.Stop();
        minuterie.Start();
    }

    public void Dispose() => minuterie.Stop();
}

/// <summary>La navigation : une page à la fois, avec un historique et le bouton Retour.</summary>
public static class Routeur
{
    public static Func<string, Arguments, PageHumalis?> Fabrique = (_, _) => null;
    public static Func<string, (string nom, Arguments arguments)?> ParAdresse = _ => null;
    public static readonly Signal PeutRevenir = new(false);
    public static PageHumalis? Page { get; private set; }
    public static event Action<PageHumalis>? Montrer;
    /// <summary>Le lien vers la page montrée porte le style de la page ouverte.</summary>
    public static bool EstOuverte(string nom) => Page?.Nom == nom;

    /// <summary>Une page couverte : « revenir » la retrouve telle qu'elle était.</summary>
    private sealed class Etape(string nom, Arguments arguments, PageHumalis? page)
    {
        public string Nom => nom;
        public Arguments Arguments => arguments;
        /// <summary>Rien quand elle est à refaire : trop loin dans l'historique, ou la session a changé.</summary>
        public PageHumalis? Page = page;
    }

    private static readonly List<Etape> historique = new();
    private static (string nom, Arguments arguments)? actuelle;

    /// <summary>Les dernières pages gardent leur vue, prête à revenir ; les autres gardent leur état, et la refont. Une vue pèse lourd en mémoire.</summary>
    private const int VuesGardees = 3, PagesGardees = 30;

    // Les pages d'un compte ne reviennent pas devant une autre personne.
    static Routeur() => Session.SessionFermee += () => { foreach (var e in historique) Jeter(e); };

    private static void Jeter(Etape e)
    {
        e.Page?.Jeter();
        e.Page = null;
    }

    private static void Couvrir(PageHumalis page, (string nom, Arguments arguments) ou)
    {
        page.Couvrir();
        historique.Add(new Etape(ou.nom, ou.arguments, page));
        if (historique.Count > VuesGardees) historique[^(VuesGardees + 1)].Page?.LacherVue();
        if (historique.Count > PagesGardees) Jeter(historique[^(PagesGardees + 1)]);
    }

    /// <summary>
    /// La même page avec un autre filtre (un onglet, un tri) remplace la précédente au lieu de la couvrir : cent changements ne
    /// gardent qu'une page. « Revenir » refait celle du filtre d'avant ; les cinquante derniers sont retenus.
    /// </summary>
    private static bool Remplacer(PageHumalis nouvelle, string nom, Arguments arguments, (string nom, Arguments arguments) ici)
    {
        static string Texte(object? v) => Convert.ToString(v, System.Globalization.CultureInfo.InvariantCulture) ?? "";
        bool Pareil(string cle) => Texte(ici.arguments.Lire(cle)) == Texte(arguments.Lire(cle));
        if (nom != ici.nom || Page is null || !nouvelle.ParametresDAdresse.All(Pareil)) return false;
        Page.Jeter();
        if (ici.arguments.Keys.Union(arguments.Keys).All(Pareil)) return true;
        historique.Add(new Etape(ici.nom, ici.arguments, null));
        var filtres = 0;
        for (var i = historique.Count - 1; i >= 0 && historique[i] is { Page: null } e && e.Nom == nom; i--) if (++filtres > 50) historique.RemoveAt(i);
        return true;
    }

    public static void Aller(string nom, Arguments? arguments = null) => Ouvrir(nom, arguments ?? new Arguments(), garder: true);

    /// <summary>« avec ancre "desserts" » : les endroits de la page où un lien peut mener.</summary>
    private static string? ancreAttendue;

    public static FrameworkElement Ancre(string nom, FrameworkElement element)
    {
        if (Page is not null) Page.Ancres[nom] = element;
        element.Loaded += (_, _) =>
        {
            if (ancreAttendue != nom) return;
            ancreAttendue = null;
            element.BringIntoView();
        };
        return element;
    }

    /// <summary>« lien … vers "carte#desserts" » ou « vers "#desserts" » : la page, puis l'endroit.</summary>
    public static Task VersAncre(string? page, string ancre, Arguments? arguments = null)
    {
        if (page is not null && page != Page?.Nom)
        {
            ancreAttendue = ancre;
            Aller(page, arguments);
        }
        else if (Page is not null && Page.Ancres.TryGetValue(ancre, out var element)) element.BringIntoView();
        return Task.CompletedTask;
    }

    /// <summary>Les onglets de l'application : chacun ouvre sa page en partant de zéro (sans historique).</summary>
    public static void Racine(string nom)
    {
        foreach (var e in historique) Jeter(e);
        historique.Clear();
        actuelle = null;
        Ouvrir(nom, new Arguments());
    }

    /// <summary>La page réservée qu'on voulait ouvrir avant de se connecter.</summary>
    private static (string nom, Arguments arguments)? voulue;

    /// <summary>« continuer vers "accueil" » : la page voulue avant la connexion, sinon celle-ci.</summary>
    public static void Continuer(string nom, Arguments? arguments = null)
    {
        if (voulue is { } page)
        {
            voulue = null;
            Aller(page.nom, page.arguments);
        }
        else Aller(nom, arguments);
    }

    /// <summary>Un lien vers une page : la navigation, comme une action qui attend.</summary>
    public static Task AllerVers(string nom, Arguments? arguments = null)
    {
        Aller(nom, arguments);
        return Task.CompletedTask;
    }

    /// <summary>« lien … vers variable » : une adresse externe s'ouvre dans le navigateur, une adresse du site ouvre sa page.</summary>
    public static Task AllerAdresse(string adresse)
    {
        var propre = adresse.Trim();
        if (propre.Contains(':')) return UI.OuvrirExterne(propre);
        if (ParAdresse(propre) is { } trouvee) Aller(trouvee.nom, trouvee.arguments);
        else Aller(propre.Trim('/'));
        return Task.CompletedTask;
    }

    /// <summary>« revenir » : la page d'avant, ou « sinon » s'il n'y en a pas.</summary>
    public static void Revenir(string? sinon = null)
    {
        if (historique.Count == 0)
        {
            if (sinon is not null) Ouvrir(sinon, new Arguments());
            return;
        }
        var avant = historique[^1];
        historique.RemoveAt(historique.Count - 1);
        if (avant.Page is not { } gardee || (gardee.Reservee is { } qui && !Session.Autorise(qui)))
        {
            Jeter(avant);
            Ouvrir(avant.Nom, avant.Arguments);
            return;
        }
        Page?.Jeter();
        actuelle = (avant.Nom, avant.Arguments);
        PeutRevenir.Ecrire(historique.Count > 0);
        Page = gardee;
        Garder(gardee, avant.Nom, avant.Arguments);
        gardee.Decouvrir();
        Montrer?.Invoke(gardee);
    }

    /// <summary>Redessine la page actuelle (après un changement de thème ou de langue) ; ce qui y était écrit reste.</summary>
    public static void Redessiner(Dictionary<string, object?> ecrit)
    {
        foreach (var e in historique) e.Page?.LacherVue();
        if (Page is null) return;
        Page.LacherVue();
        Montrer?.Invoke(Page);
        SaisiesGardees.Reposer(ecrit);
    }

    /// <summary>Ce qui surveille la session tant qu'une page réservée est montrée.</summary>
    private static Effet? garde;

    /// <summary>La session se ferme, ou le rôle change, sur une page réservée : elle laisse la place à celle de « sinon », et revient après la connexion.</summary>
    private static void Garder(PageHumalis page, string nom, Arguments arguments)
    {
        garde?.Dispose();
        garde = page.Reservee is not { } qui || page.Sinon is not { } sinon || sinon == nom ? null : Effet.Racine(() => new Effet(() =>
        {
            if (!(Session.Pret && !Session.Autorise(qui))) return;
            // Après la suite de l'action en cours : une déconnexion suivie de « aller a "…" » a déjà changé de page.
            Application.Current?.Dispatcher.InvokeAsync(() =>
            {
                if (Page != page || Session.Autorise(qui)) return;
                voulue = (nom, arguments);
                Ouvrir(sinon, new Arguments());
            }, DispatcherPriority.Background);
        }));
    }

    private static async void Ouvrir(string nom, Arguments arguments, bool garder = false)
    {
        var page = Fabrique(nom, arguments);
        if (page is null)
        {
            Messages.Afficher($"La page « {nom} » n'existe pas.", "erreur");
            return;
        }
        if (page.Reservee is { } qui)
        {
            await Session.Attendre();
            if (!Session.Autorise(qui))
            {
                voulue = (nom, arguments);
                if (page.Sinon is { } sinon && sinon != nom) Ouvrir(sinon, new Arguments(), garder);
                return;
            }
        }
        if (garder && Page is not null && actuelle is { } ici) { if (!Remplacer(page, nom, arguments, ici)) Couvrir(Page, ici); }
        else Page?.Jeter();
        actuelle = (nom, arguments);
        PeutRevenir.Ecrire(historique.Count > 0);
        Page = page;
        Garder(page, nom, arguments);
        Montrer?.Invoke(page);
        UI.Lancer(page.Charger);
    }
}

/// <summary>La fenêtre de l'application : l'en-tête, la page, le pied, les fenêtres posées dessus et les messages.</summary>
public sealed class FenetrePrincipale : Window
{
    // ─── Agrandir ou rétrécir (Ctrl + plus, Ctrl + moins, Ctrl + 0, Ctrl et la molette) ───

    /// <summary>Partagée par la fenêtre et ses boîtes de dialogue : la page reçoit moins de place et se montre plus grande, lettres nettes.</summary>
    internal static readonly ScaleTransform Zoom = new(1, 1);
    private static readonly double[] PasDuZoom = { 0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2 };
    private static string FichierZoom => Path.Combine(Memoire.Dossier, "zoom.txt");

    private static void LireLeZoom()
    {
        try
        {
            if (File.Exists(FichierZoom) && double.TryParse(File.ReadAllText(FichierZoom), NumberStyles.Float, CultureInfo.InvariantCulture, out var garde) && PasDuZoom.Contains(garde))
                Zoom.ScaleX = Zoom.ScaleY = garde;
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { }
    }

    /// <summary>1 : un cran de plus ; -1 : un de moins ; 0 : la taille réelle. Le choix reste d'une ouverture à l'autre.</summary>
    internal static void Agrandir(int sens)
    {
        var rang = Array.FindLastIndex(PasDuZoom, p => p <= Zoom.ScaleX + 0.001);
        var neuf = sens == 0 ? 1 : PasDuZoom[Math.Clamp(rang + sens, 0, PasDuZoom.Length - 1)];
        Zoom.ScaleX = Zoom.ScaleY = neuf;
        try { File.WriteAllText(FichierZoom, neuf.ToString(CultureInfo.InvariantCulture)); }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { }
    }

    /// <summary>Vrai si la touche agrandit : « + » avec ou sans Maj, le pavé numérique, et « 0 » sur tous les claviers.</summary>
    private static bool ToucheDuZoom(Key touche)
    {
        if ((Keyboard.Modifiers & ~ModifierKeys.Shift) != ModifierKeys.Control) return false;
        var signe = SignesDe(touche).FirstOrDefault();
        if (touche is Key.Add or Key.OemPlus || signe == "plus") Agrandir(1);
        else if (touche is Key.Subtract or Key.OemMinus || signe == "moins") Agrandir(-1);
        else if (touche is Key.NumPad0 or Key.D0) Agrandir(0);
        // « Ctrl + P » : la page affichée, si elle peut aller sur le papier.
        else if (touche == Key.P && Keyboard.Modifiers == ModifierKeys.Control && Dessinees.Imprimer is { } imprimer) imprimer();
        else return false;
        return true;
    }

    public static FenetrePrincipale? Courante { get; private set; }

    public readonly Grid Couche = new();
    private readonly ContentControl entete = new() { Focusable = false, IsTabStop = false, HorizontalContentAlignment = HorizontalAlignment.Stretch };
    private readonly ContentControl pied = new() { Focusable = false, IsTabStop = false, HorizontalContentAlignment = HorizontalAlignment.Stretch };
    private readonly ContentControl contenu = new() { Focusable = false, IsTabStop = false, HorizontalContentAlignment = HorizontalAlignment.Stretch };
    private readonly ScrollViewer defilement = new() { VerticalScrollBarVisibility = ScrollBarVisibility.Auto, HorizontalScrollBarVisibility = ScrollBarVisibility.Disabled };
    private readonly DockPanel barre = new();
    private readonly Border cadre = new();
    private readonly Signal pleineFenetre = new(false);
    private readonly Func<FrameworkElement?>? construireEntete;
    private readonly Func<FrameworkElement?>? construireP;

    /// <summary>« onglets de l'application : » : titre, page, icône.</summary>
    public static (string titre, string page, string? icone)[] Onglets = Array.Empty<(string, string, string?)>();
    private readonly List<(System.Windows.Controls.Primitives.ToggleButton bouton, string page)> boutonsOnglets = new();

    public FenetrePrincipale(Func<FrameworkElement?>? construireEntete = null, Func<FrameworkElement?>? construirePied = null)
    {
        Courante = this;
        this.construireEntete = construireEntete;
        construireP = construirePied;
        Title = Configuration.Nom;
        Width = 1100;
        Height = 760;
        MinWidth = 360;
        MinHeight = 320;
        WindowStartupLocation = WindowStartupLocation.CenterScreen;

        var racine = new Grid();
        var retour = new Button { Content = Icones.Element("retour", 14), Padding = new Thickness(10, 6, 10, 6), ToolTip = "Revenir (Alt+←)" };
        AutomationProperties.SetName(retour, "Revenir");
        AutomationProperties.SetAutomationId(retour, "humalis_revenir");
        retour.Click += (_, _) => Routeur.Revenir();
        new Effet(() => retour.Visibility = V.B(Routeur.PeutRevenir.Lire()) && !V.B(pleineFenetre.Lire()) ? Visibility.Visible : Visibility.Collapsed);
        DockPanel.SetDock(retour, Dock.Left);
        barre.Children.Add(retour);
        if (Onglets.Length > 0)
        {
            var onglets = new StackPanel { Orientation = Orientation.Horizontal, Margin = new Thickness(8, 0, 0, 0) };
            foreach (var (titre, pageOnglet, icone) in Onglets)
            {
                var contenuBouton = new StackPanel { Orientation = Orientation.Horizontal };
                if (icone is not null) { var g = Icones.Element(icone, 14); g.Margin = new Thickness(0, 0, 6, 0); contenuBouton.Children.Add(g); }
                contenuBouton.Children.Add(new TextBlock { Text = titre });
                var b = new System.Windows.Controls.Primitives.ToggleButton { Content = contenuBouton, Padding = new Thickness(12, 6, 12, 6), Margin = new Thickness(0, 0, 4, 0) };
                AutomationProperties.SetName(b, titre);
                var cible = pageOnglet;
                b.Click += (_, _) => Routeur.Racine(cible);
                boutonsOnglets.Add((b, pageOnglet));
                onglets.Children.Add(b);
            }
            DockPanel.SetDock(onglets, Dock.Left);
            barre.Children.Add(onglets);
        }
        barre.Children.Add(entete);

        var page = new DockPanel();
        DockPanel.SetDock(barre, Dock.Top);
        page.Children.Add(barre);
        DockPanel.SetDock(pied, Dock.Bottom);
        page.Children.Add(pied);
        cadre.Child = contenu;
        Cadrer(false);
        defilement.Content = cadre;
        ZoneDefilanteHumalis.Page = defilement;
        page.Children.Add(defilement);
        racine.Children.Add(page);
        racine.Children.Add(Couche);

        var zoneMessages = new StackPanel { HorizontalAlignment = HorizontalAlignment.Right, VerticalAlignment = VerticalAlignment.Bottom, Margin = new Thickness(16) };
        Messages.Zone = zoneMessages;
        racine.Children.Add(zoneMessages);
        if (Dessinees.Couche is { } couche) racine.Children.Add(couche());
        LireLeZoom();
        racine.LayoutTransform = Zoom;
        PreviewMouseWheel += (_, e) =>
        {
            if (Keyboard.Modifiers != ModifierKeys.Control) return;
            Agrandir(e.Delta > 0 ? 1 : -1);
            e.Handled = true;
        };
        Content = racine;
        if (Configuration.TaillePage is { Width: > 0 } taille)
        {
            // La page a la place demandée, le bord et le titre de la fenêtre en plus ; jamais plus grand que l'écran.
            racine.Width = Math.Min(taille.Width, SystemParameters.WorkArea.Width - 24);
            racine.Height = Math.Min(taille.Height, SystemParameters.WorkArea.Height - 48);
            (Width, Height) = (double.NaN, double.NaN);
            SizeToContent = SizeToContent.WidthAndHeight;
            Loaded += (_, _) =>
            {
                SizeToContent = SizeToContent.Manual;
                (racine.Width, racine.Height) = (double.NaN, double.NaN);
            };
        }

        Loaded += (_, _) => Dispatcher.InvokeAsync(Rentrer, DispatcherPriority.Loaded);
        Routeur.Montrer += Afficher;
        // De retour d'un paiement ouvert dans le navigateur : la page relit ses données (la fiche payée).
        Activated += (_, _) =>
        {
            if (Serveur.RetourDePaiement() && Routeur.Page is { } page) UI.Lancer(page.RelireTout);
        };
        // Le bas de la page devient visible : la page peut charger la suite (« arrive en bas de »).
        var enBas = false;
        defilement.ScrollChanged += (_, _) =>
        {
            if (enBas || Routeur.Page is not { } page || defilement.ScrollableHeight - defilement.VerticalOffset > 200) return;
            enBas = true;
            // Comme un clic : une erreur du programme se dit, elle ne ferme pas l'application.
            UI.Lancer(async () => { try { await page.EnBas(); } finally { enBas = false; } });
        };
        PreviewKeyDown += QuandTouche;
        MouseDown += (_, e) => { if (e.ChangedButton == MouseButton.XButton1) Routeur.Revenir(); };
    }

    /// <summary>Une page ordinaire garde sa marge et sa largeur limitée ; « en pleine fenetre », elle remplit la fenêtre.</summary>
    private void Cadrer(bool pleine)
    {
        pleineFenetre.Ecrire(pleine);
        barre.Margin = pleine ? new Thickness(0) : new Thickness(8, 8, 8, 0);
        cadre.Padding = new Thickness(pleine ? 0 : 24);
        cadre.MaxWidth = pleine ? double.PositiveInfinity : Configuration.LargeurContenu + 48;
        contenu.VerticalContentAlignment = pleine ? VerticalAlignment.Stretch : VerticalAlignment.Top;
        // Une page plus courte que la fenêtre va jusqu'en bas ; plus longue, elle défile.
        if (pleine) cadre.SetBinding(MinHeightProperty, new System.Windows.Data.Binding(nameof(ScrollViewer.ViewportHeight)) { Source = defilement });
        else cadre.ClearValue(MinHeightProperty);
    }

    private PageHumalis? montree;

    /// <summary>Une scène ou un média arrêtés par leur départ de l'écran ne reprennent pas : la page se refait, avec son état.</summary>
    private static bool ARefaire(DependencyObject? d)
    {
        if (d is null) return false;
        if (d is IVueARefaire or MediaElement) return true;
        for (var i = 0; i < VisualTreeHelper.GetChildrenCount(d); i++) if (ARefaire(VisualTreeHelper.GetChild(d, i))) return true;
        return false;
    }

    private void Afficher(PageHumalis page)
    {
        if (montree is { } avant && avant != page)
        {
            avant.Defilement = defilement.VerticalOffset;
            if (ARefaire(avant.Vue?.Contenu)) avant.LacherVue();
        }
        montree = page;
        Title = page.Titre;
        Cadrer(page.PleineFenetre || page.Dessinee);
        // Une page dessinée tient dans la fenêtre : ce sont ses zones qui défilent. « en pleine fenetre », elle défile si elle est plus haute.
        defilement.VerticalScrollBarVisibility = page.Dessinee && !page.PleineFenetre ? ScrollBarVisibility.Disabled : ScrollBarVisibility.Auto;
        foreach (var (bouton, nom) in boutonsOnglets) bouton.IsChecked = nom == page.Nom;
        var vue = page.Composer(construireEntete, construireP);
        entete.Content = vue.Entete;
        pied.Content = vue.Pied;
        contenu.Content = vue.Contenu;
        // La place où la personne l'a laissée ; en haut pour une page neuve.
        if (page.Defilement > 0) UpdateLayout();
        defilement.ScrollToVerticalOffset(page.Defilement);
    }

    /// <summary>La fenêtre revient devant (après une page ouverte dans le navigateur) ; réduite, elle le reste.</summary>
    public void PasserDevant()
    {
        if (IsActive || WindowState == WindowState.Minimized) return;
        // Windows laisse rarement une application passer devant une autre : « au premier plan », un instant, le permet.
        var toujours = Topmost;
        Topmost = true;
        Activate();
        Topmost = toujours;
    }

    /// <summary>À l'ouverture : la fenêtre qui dépasse de la place libre (la barre des tâches la prend) revient en son milieu.</summary>
    private void Rentrer()
    {
        if (WindowState != WindowState.Normal || ActualWidth <= 0) return;
        var place = SystemParameters.WorkArea;
        if (ActualHeight > place.Height) Height = place.Height;
        if (ActualWidth > place.Width) Width = place.Width;
        var (l, h) = (Math.Min(ActualWidth, place.Width), Math.Min(ActualHeight, place.Height));
        if (Left >= place.Left && Top >= place.Top && Left + l <= place.Right && Top + h <= place.Bottom) return;
        Left = place.Left + (place.Width - l) / 2;
        Top = place.Top + (place.Height - h) / 2;
    }

    /// <summary>La page et chacun de ses composants entendent la touche ; vrai si elle a servi.</summary>
    private static bool Entendue(string touches)
    {
        var servie = Routeur.Page!.Touche(touches);
        foreach (var c in ComposantHumalis.Montes.ToArray()) servie |= c.Touche(touches);
        return servie;
    }

    private void QuandTouche(object sender, KeyEventArgs e)
    {
        var touche = e.Key == Key.System ? e.SystemKey : e.Key;
        if (touche == Key.Left && Keyboard.Modifiers == ModifierKeys.Alt) { Routeur.Revenir(); e.Handled = true; return; }
        if (Routeur.Page is null) { e.Handled = ToucheDuZoom(touche); return; }
        var morceaux = new List<string>();
        if (Keyboard.Modifiers.HasFlag(ModifierKeys.Control)) morceaux.Add("controle");
        if (Keyboard.Modifiers.HasFlag(ModifierKeys.Shift)) morceaux.Add("maj");
        if (Keyboard.Modifiers.HasFlag(ModifierKeys.Alt)) morceaux.Add("alt");
        var nom = touche switch
        {
            Key.Enter => "entree", Key.Escape => "echap", Key.Space => "espace", Key.Tab => "tab", Key.Up => "haut", Key.Down => "bas",
            Key.Left => "gauche", Key.Right => "droite", Key.Back => "retour", Key.Delete => "suppr",
            >= Key.A and <= Key.Z => touche.ToString().ToLowerInvariant(),
            >= Key.D0 and <= Key.D9 => ((int)(touche - Key.D0)).ToString(),
            >= Key.NumPad0 and <= Key.NumPad9 => ((int)(touche - Key.NumPad0)).ToString(),
            >= Key.F1 and <= Key.F12 => "f" + ((int)(touche - Key.F1) + 1),
            Key.Home => "debut", Key.End => "fin",
            _ => null,
        };
        // Un signe dépend du clavier : la touche qui l'écrit, avec ou sans Maj.
        foreach (var signe in SignesDe(touche))
        {
            var sansMaj = morceaux.Where(m => m != "maj").Append(signe).ToList();
            if (Entendue(string.Join("+", sansMaj)) || Entendue(string.Join("+", sansMaj.Take(sansMaj.Count - 1).Append("maj").Append(signe)))) { e.Handled = true; return; }
        }
        // Un raccourci écrit par le programme passe d'abord ; sinon, la touche agrandit.
        if (nom is null) { if (ToucheDuZoom(touche)) e.Handled = true; return; }
        morceaux.Add(nom);
        if (Entendue(string.Join("+", morceaux)) || ToucheDuZoom(touche)) e.Handled = true;
    }

    [System.Runtime.InteropServices.DllImport("user32.dll", CharSet = System.Runtime.InteropServices.CharSet.Unicode)]
    private static extern int ToUnicode(uint touche, uint position, byte[] etat, [System.Runtime.InteropServices.Out] char[] ecrit, int taille, uint reglages);

    /// <summary>« / », « ? », « \\ », « plus » ou « moins » : ce que la touche écrit sur ce clavier, sans Ctrl ni Alt.</summary>
    private static IEnumerable<string> SignesDe(Key touche)
    {
        var etat = new byte[256];
        if (Keyboard.Modifiers.HasFlag(ModifierKeys.Shift)) etat[0x10] = 0x80;
        var ecrit = new char[4];
        // 4 : la question ne change pas l'état du clavier (une touche morte en attente le reste).
        var nombre = ToUnicode((uint)KeyInterop.VirtualKeyFromKey(touche), 0, etat, ecrit, ecrit.Length, 4);
        var signe = nombre == 1 ? ecrit[0] switch { '/' => "/", '?' => "?", '+' => "plus", '-' => "moins", '\\' => "\\", _ => null } : null;
        if (signe is not null) yield return signe;
        // « \\ » n'a pas sa touche sur tous les claviers : avec Ctrl ou Alt, celle qui est à sa place compte aussi.
        else if (touche == Key.Oem5 && (Keyboard.Modifiers & (ModifierKeys.Control | ModifierKeys.Alt)) != 0) yield return "\\";
    }
}

/// <summary>Ce qui est gardé sur l'appareil (« avec memorisee ») : un fichier JSON dans %LOCALAPPDATA%.</summary>
public static class Memoire
{
    internal static string Dossier
    {
        get
        {
            var dossier = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), Configuration.Identifiant);
            Directory.CreateDirectory(dossier);
            return dossier;
        }
    }

    private static Fiche? valeurs;
    private static string Fichier => Path.Combine(Dossier, "memoire.json");

    private static Fiche Toutes()
    {
        if (valeurs is not null) return valeurs;
        try { valeurs = File.Exists(Fichier) ? V.LireJson(File.ReadAllText(Fichier)) as Fiche : null; }
        catch (Exception) { valeurs = null; }
        return valeurs ??= new Fiche();
    }

    public static object? Lire(string cle) => Toutes().TryGetValue(cle, out var v) ? v : null;

    public static void Ecrire(string cle, object? valeur)
    {
        Toutes()[cle] = valeur;
        try { Remplacer(Fichier, Encoding.UTF8.GetBytes(V.EnJson(Toutes()))); } catch (Exception) { }
    }

    /// <summary>Écrit à côté, puis remplace d'un coup : coupée en route, l'application retrouve ce qui était là. « sur » attend que le disque ait vraiment écrit.</summary>
    internal static void Remplacer(string chemin, byte[] octets, bool sur = false)
    {
        var neuf = chemin + ".neuf";
        using (var fichier = new FileStream(neuf, FileMode.Create, FileAccess.Write, FileShare.None))
        {
            fichier.Write(octets, 0, octets.Length);
            fichier.Flush(sur);
        }
        File.Move(neuf, chemin, true);
    }

    /// <summary>Une variable gardée : relue au démarrage, écrite à chaque changement. Un secret passe par le coffre.</summary>
    public static Signal Garder(string cle, object? depart, bool secret = false)
    {
        object? lue = secret ? (Coffre.Lire(cle) is { } texte ? V.LireJson(texte) : null) : Lire(cle);
        var signal = new Signal(lue ?? depart);
        signal.Change += v => { if (secret) Coffre.Ecrire(cle, V.EnJson(v)); else Ecrire(cle, v); };
        return signal;
    }
}

/// <summary>Le coffre : chiffré par Windows (DPAPI) pour la personne connectée à la session Windows seulement.</summary>
public static class Coffre
{
    [StructLayout(LayoutKind.Sequential)]
    private struct DonneesBlob
    {
        public int Taille;
        public IntPtr Octets;
    }

    [DllImport("crypt32.dll", SetLastError = true, CharSet = CharSet.Unicode), DefaultDllImportSearchPaths(DllImportSearchPath.System32)]
    private static extern bool CryptProtectData(ref DonneesBlob entree, string? description, IntPtr entropie, IntPtr reserve, IntPtr invite, int options, ref DonneesBlob sortie);

    [DllImport("crypt32.dll", SetLastError = true, CharSet = CharSet.Unicode), DefaultDllImportSearchPaths(DllImportSearchPath.System32)]
    private static extern bool CryptUnprotectData(ref DonneesBlob entree, IntPtr description, IntPtr entropie, IntPtr reserve, IntPtr invite, int options, ref DonneesBlob sortie);

    [DllImport("kernel32.dll"), DefaultDllImportSearchPaths(DllImportSearchPath.System32)]
    private static extern IntPtr LocalFree(IntPtr memoire);

    private const int SansFenetre = 0x1;

    /// <summary>
    /// Chiffre ou déchiffre par DPAPI, portée de la personne connectée (ni CRYPTPROTECT_LOCAL_MACHINE, ni fenêtre).
    /// « entropie » lie le résultat à un contexte : sans les mêmes octets, CryptUnprotectData refuse.
    /// </summary>
    internal static byte[]? Transformer(byte[] donnees, bool chiffrer, byte[]? entropie = null)
    {
        var entree = new DonneesBlob { Taille = donnees.Length, Octets = Marshal.AllocHGlobal(Math.Max(1, donnees.Length)) };
        var sortie = new DonneesBlob();
        var octetsEntropie = IntPtr.Zero;
        var blobEntropie = IntPtr.Zero;
        try
        {
            Marshal.Copy(donnees, 0, entree.Octets, donnees.Length);
            if (entropie is not null)
            {
                octetsEntropie = Marshal.AllocHGlobal(Math.Max(1, entropie.Length));
                Marshal.Copy(entropie, 0, octetsEntropie, entropie.Length);
                blobEntropie = Marshal.AllocHGlobal(Marshal.SizeOf<DonneesBlob>());
                Marshal.StructureToPtr(new DonneesBlob { Taille = entropie.Length, Octets = octetsEntropie }, blobEntropie, false);
            }
            var reussi = chiffrer
                ? CryptProtectData(ref entree, null, blobEntropie, IntPtr.Zero, IntPtr.Zero, SansFenetre, ref sortie)
                : CryptUnprotectData(ref entree, IntPtr.Zero, blobEntropie, IntPtr.Zero, IntPtr.Zero, SansFenetre, ref sortie);
            if (!reussi) return null;
            var resultat = new byte[sortie.Taille];
            Marshal.Copy(sortie.Octets, resultat, 0, sortie.Taille);
            return resultat;
        }
        finally
        {
            Marshal.FreeHGlobal(entree.Octets);
            if (octetsEntropie != IntPtr.Zero) Marshal.FreeHGlobal(octetsEntropie);
            if (blobEntropie != IntPtr.Zero) Marshal.FreeHGlobal(blobEntropie);
            if (sortie.Octets != IntPtr.Zero) LocalFree(sortie.Octets);
        }
    }

    /// <summary>Chaque valeur est liée à l'application et à sa clé : une autre application de la même personne qui
    /// appelle CryptUnprotectData, ou un fichier du coffre recopié sous une autre clé, ne se relit pas.</summary>
    internal static byte[] Entropie(string cle) => Encoding.UTF8.GetBytes("humalis-coffre\n" + Configuration.Identifiant + "\n" + cle);

    private static string Chemin(string cle)
    {
        var dossier = Path.Combine(Memoire.Dossier, "coffre");
        Directory.CreateDirectory(dossier);
        var nom = Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(Encoding.UTF8.GetBytes(cle)));
        return Path.Combine(dossier, nom + ".bin");
    }

    public static string? Lire(string cle)
    {
        try
        {
            var chemin = Chemin(cle);
            if (!File.Exists(chemin)) return null;
            var octets = File.ReadAllBytes(chemin);
            var clair = Transformer(octets, false, Entropie(cle));
            if (clair is null && Transformer(octets, false) is { } ancien)
            {
                // Un coffre écrit avant que chaque valeur soit liée à sa clé : relu une fois, puis réécrit lié.
                clair = ancien;
                if (Transformer(ancien, true, Entropie(cle)) is { } lie) Memoire.Remplacer(chemin, lie, sur: true);
            }
            return clair is null ? null : Encoding.UTF8.GetString(clair);
        }
        catch (Exception) { return null; }
    }

    public static void Ecrire(string cle, string valeur)
    {
        try
        {
            var chiffre = Transformer(Encoding.UTF8.GetBytes(valeur), true, Entropie(cle));
            if (chiffre is not null) Memoire.Remplacer(Chemin(cle), chiffre, sur: true);
        }
        catch (Exception) { }
    }

    public static void Effacer(string cle)
    {
        try { File.Delete(Chemin(cle)); } catch (Exception) { }
    }
}
`;
