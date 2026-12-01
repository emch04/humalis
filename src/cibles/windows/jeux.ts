/**
 * Les jeux sur Windows (plan 2026-12-01-jeux-et-gpu) : `Humalis/Jeux.cs` (la scène dessinée par WPF dans
 * OnRender, la boucle de 60 pas par seconde sur CompositionTarget.Rendering, le clavier par
 * Keyboard.IsKeyDown, les manettes par XInput, la souris et le doigt, les sons par MediaPlayer).
 * Mêmes règles que le web (src/cibles/commun/jeux-web.ts).
 */
import { EPAISSEUR_LIGNE } from '../../ri/jeux.js';

export const JEUX_CS = String.raw`// Produit par Humalis : les scènes, « a chaque image », le clavier, les manettes, la souris et les sons.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Imaging;

namespace Humalis;

/// <summary>Une forme d'une scène, dans les coordonnées de la scène (« r » rectangle, « c » cercle, « l » ligne, « t » texte, « i » image).</summary>
public sealed class FormeJeu
{
    public char Genre { get; init; }
    public double X { get; init; }
    public double Y { get; init; }
    public double L { get; init; }
    public double H { get; init; }
    public double R { get; init; }
    public double X2 { get; init; }
    public double Y2 { get; init; }
    public string Texte { get; init; } = "";
    public double Taille { get; init; } = 20;
    public string? Source { get; init; }
    public string? Couleur { get; init; }
    public double Angle { get; init; }
    public double Opacite { get; init; } = 1;
    public double Case { get; init; } = 1;
    public int Total { get; init; }
}

public static class JeuHumalis
{
    // ─── Le clavier ───
    private static readonly Dictionary<string, Key[]> Nommees = new()
    {
        ["gauche"] = new[] { Key.Left }, ["droite"] = new[] { Key.Right }, ["haut"] = new[] { Key.Up }, ["bas"] = new[] { Key.Down },
        ["espace"] = new[] { Key.Space }, ["entree"] = new[] { Key.Enter }, ["echap"] = new[] { Key.Escape }, ["tab"] = new[] { Key.Tab },
        ["suppr"] = new[] { Key.Delete }, ["retour"] = new[] { Key.Back }, ["debut"] = new[] { Key.Home }, ["fin"] = new[] { Key.End },
        ["plus"] = new[] { Key.OemPlus, Key.Add }, ["moins"] = new[] { Key.OemMinus, Key.Subtract },
        ["maj"] = new[] { Key.LeftShift, Key.RightShift }, ["controle"] = new[] { Key.LeftCtrl, Key.RightCtrl }, ["alt"] = new[] { Key.LeftAlt, Key.RightAlt },
    };

    public static bool Touche(string nom)
    {
        if (Nommees.TryGetValue(nom, out var touches)) return Array.Exists(touches, Keyboard.IsKeyDown);
        if (nom.Length == 1 && nom[0] >= 'a' && nom[0] <= 'z') return Keyboard.IsKeyDown(Key.A + (nom[0] - 'a'));
        if (nom.Length == 1 && nom[0] >= '0' && nom[0] <= '9') return Keyboard.IsKeyDown(Key.D0 + (nom[0] - '0')) || Keyboard.IsKeyDown(Key.NumPad0 + (nom[0] - '0'));
        return false;
    }

    // ─── Les manettes (XInput, sans paquet) ───
    [StructLayout(LayoutKind.Sequential)]
    private struct ManetteXInput { public ushort Boutons; public byte GachetteGauche; public byte GachetteDroite; public short LX; public short LY; public short RX; public short RY; }
    [StructLayout(LayoutKind.Sequential)]
    private struct EtatXInput { public uint Paquet; public ManetteXInput Manette; }
    [DllImport("xinput1_4.dll", EntryPoint = "XInputGetState")]
    private static extern uint XInputGetState(uint joueur, out EtatXInput etat);

    private static readonly EtatXInput?[] manettes = new EtatXInput?[4];

    internal static void LireManettes()
    {
        for (uint i = 0; i < 4; i++)
        {
            try { manettes[i] = XInputGetState(i, out var etat) == 0 ? etat : null; }
            catch (DllNotFoundException) { manettes[i] = null; }
            catch (EntryPointNotFoundException) { manettes[i] = null; }
        }
    }

    private static readonly Dictionary<string, ushort> Masques = new()
    {
        ["haut"] = 0x0001, ["bas"] = 0x0002, ["gauche"] = 0x0004, ["droite"] = 0x0008, ["menu"] = 0x0010,
        ["epaule gauche"] = 0x0100, ["epaule droite"] = 0x0200, ["a"] = 0x1000, ["b"] = 0x2000, ["x"] = 0x4000, ["y"] = 0x8000,
    };

    public static bool Bouton(string nom, int numero = 1)
    {
        if (numero < 1 || numero > 4 || manettes[numero - 1] is not EtatXInput etat) return false;
        if (nom == "gachette gauche") return etat.Manette.GachetteGauche > 30;
        if (nom == "gachette droite") return etat.Manette.GachetteDroite > 30;
        return Masques.TryGetValue(nom, out var masque) && (etat.Manette.Boutons & masque) != 0;
    }

    public static double Axe(string axe, int numero = 1)
    {
        double brut = 0;
        if (numero >= 1 && numero <= 4 && manettes[numero - 1] is EtatXInput etat)
            brut = axe == "horizontal" ? etat.Manette.LX / 32767.0 : -etat.Manette.LY / 32767.0; // l'axe vertical de XInput monte : il est retourné, comme y
        var v = Math.Abs(brut) < 0.15 ? 0 : Math.Max(-1, Math.Min(1, brut));
        if (v != 0) return v;
        var (moins, plus) = axe == "horizontal" ? ("gauche", "droite") : ("haut", "bas");
        return (Bouton(plus, numero) ? 1 : 0) - (Bouton(moins, numero) ? 1 : 0);
    }

    // ─── La souris et le doigt ───
    internal sealed class Doigt { public bool Pose; public double X; public double Y; }
    internal static readonly Dictionary<string, Doigt> Doigts = new();
    internal static Doigt DoigtDe(string id) => Doigts.TryGetValue(id, out var d) ? d : Doigts[id] = new Doigt();
    public static bool SceneTouchee(string id) => DoigtDe(id).Pose;
    public static object? Point(string id) { var d = DoigtDe(id); return V.FicheDe(("x", d.X), ("y", d.Y)); }

    // ─── Les collisions ───
    public static bool Collision(object? a, object? b)
    {
        if (a is null || b is null) return false;
        double N(object? f, string c) => V.N(V.Champ(f, c));
        bool Cercle(object? f) => V.Champ(f, "rayon") is double or int or long or float;
        if (Cercle(a) && Cercle(b))
        {
            double dx = N(a, "x") - N(b, "x"), dy = N(a, "y") - N(b, "y"), r = N(a, "rayon") + N(b, "rayon");
            return dx * dx + dy * dy <= r * r;
        }
        if (Cercle(a) || Cercle(b))
        {
            var (c, r) = Cercle(a) ? (a, b) : (b, a);
            var px = Math.Max(N(r, "x"), Math.Min(N(c, "x"), N(r, "x") + N(r, "largeur")));
            var py = Math.Max(N(r, "y"), Math.Min(N(c, "y"), N(r, "y") + N(r, "hauteur")));
            double dx = N(c, "x") - px, dy = N(c, "y") - py;
            return dx * dx + dy * dy <= N(c, "rayon") * N(c, "rayon");
        }
        return N(a, "x") <= N(b, "x") + N(b, "largeur") && N(b, "x") <= N(a, "x") + N(a, "largeur") && N(a, "y") <= N(b, "y") + N(b, "hauteur") && N(b, "y") <= N(a, "y") + N(a, "hauteur");
    }

    public static object? Collisions(object? liste, object? autre, bool contraire)
    {
        var garde = new Liste();
        foreach (var f in V.L(liste)) if (Collision(f, autre) != contraire) garde.Add(f);
        return garde;
    }

    // ─── Les sons ───
    private static readonly List<MediaPlayer> joueurs = new();
    private static MediaPlayer? musique;
    private static string? sourceMusique;

    /// <summary>Un son court : plusieurs se superposent.</summary>
    public static void JouerSon(string source, double volume = 1)
    {
        var adresse = Medias.Adresse(source);
        if (adresse is null) { Debug.WriteLine($"Humalis : le son « {source} » est introuvable."); return; }
        joueurs.RemoveAll(j => j.Position >= (j.NaturalDuration.HasTimeSpan ? j.NaturalDuration.TimeSpan : TimeSpan.MaxValue));
        var joueur = new MediaPlayer { Volume = Math.Max(0, Math.Min(1, volume)) };
        joueur.MediaEnded += (_, _) => { joueur.Close(); joueurs.Remove(joueur); };
        joueur.Open(adresse);
        joueur.Play();
        joueurs.Add(joueur);
    }

    public static void JouerMusique(string source, bool boucle, double volume = 1)
    {
        var adresse = Medias.Adresse(source);
        if (adresse is null) { Debug.WriteLine($"Humalis : la musique « {source} » est introuvable."); return; }
        if (musique is null || sourceMusique != source)
        {
            musique?.Close();
            musique = new MediaPlayer();
            musique.MediaEnded += (_, _) => { if (musique is not null && (bool)(musique.GetValue(BoucleProperty) ?? false)) { musique.Position = TimeSpan.Zero; musique.Play(); } };
            musique.Open(adresse);
            sourceMusique = source;
        }
        musique.SetValue(BoucleProperty, boucle);
        musique.Volume = Math.Max(0, Math.Min(1, volume));
        musique.Play();
    }

    private static readonly DependencyProperty BoucleProperty = DependencyProperty.RegisterAttached("BoucleHumalis", typeof(bool), typeof(JeuHumalis), new PropertyMetadata(false));

    public static void ArreterMusique()
    {
        musique?.Stop();
        musique?.Close();
        musique = null;
        sourceMusique = null;
    }

    // ─── Les couleurs ───
    private static readonly HashSet<string> couleursSignalees = new();
    internal static Brush? Pinceau(string? texte)
    {
        if (texte is null) return new SolidColorBrush(Color.FromRgb(0x1d, 0x1d, 0x1f));
        var h = texte.Trim();
        if (h.StartsWith('#')) h = h[1..]; else h = "?";
        if (h.Length == 3) h = string.Concat(h[0], h[0], h[1], h[1], h[2], h[2]);
        if (h.Length != 6 || !uint.TryParse(h, NumberStyles.HexNumber, CultureInfo.InvariantCulture, out var n))
        {
            if (couleursSignalees.Add(texte)) Debug.WriteLine($"Humalis : « {texte} » n’est pas une couleur : écrivez \"#e63946\" (ou \"#e34\").");
            return null;
        }
        var pinceau = new SolidColorBrush(Color.FromRgb((byte)(n >> 16), (byte)(n >> 8), (byte)n));
        pinceau.Freeze();
        return pinceau;
    }

    // ─── Les images ───
    private static readonly Dictionary<string, BitmapSource?> images = new();
    internal static BitmapSource? Image(string source)
    {
        if (images.TryGetValue(source, out var i)) return i;
        try
        {
            var adresse = Medias.Adresse(source);
            if (adresse is null) return images[source] = null;
            var image = new BitmapImage();
            image.BeginInit();
            image.UriSource = adresse;
            image.CacheOption = BitmapCacheOption.OnLoad;
            image.EndInit();
            if (image.CanFreeze && !image.IsDownloading) image.Freeze();
            return images[source] = image;
        }
        catch (Exception) { return images[source] = null; }
    }

    /// <summary>Une scène : le composant WPF qui dessine les formes.</summary>
    public static FrameworkElement Scene(string id, double largeur, double hauteur, Func<string> description, Func<string>? fond, bool boucle, Func<Task>? touche, Func<List<FormeJeu>> formes)
        => new SceneHumalis(id, largeur, hauteur, description, fond, boucle, touche, formes);

    /// <summary>« a chaque image » : 60 pas par seconde tant que la page est ouverte.</summary>
    public static IDisposable Boucle(Func<Task> pas, Func<bool>? actif = null) => new BoucleDeJeu(pas, actif);

    internal static event Action? Image60;
    internal static void Avancer() => Image60?.Invoke();
}

/// <summary>60 pas par seconde, quel que soit l'écran ; rattrape 5 pas au plus par image, puis ralentit.</summary>
public sealed class BoucleDeJeu : IDisposable
{
    private const double Duree = 1000.0 / 60.0;
    private readonly Func<Task> pas;
    private readonly Func<bool>? actif;
    private readonly Stopwatch horloge = Stopwatch.StartNew();
    private double dernier = -1;
    private double reste;
    private bool fini;

    public BoucleDeJeu(Func<Task> pas, Func<bool>? actif)
    {
        this.pas = pas;
        this.actif = actif;
        CompositionTarget.Rendering += Tour;
    }

    private void Tour(object? expediteur, EventArgs e)
    {
        if (fini) return;
        var t = horloge.Elapsed.TotalMilliseconds;
        // La fenêtre cachée ou réduite : la partie attend.
        if (Application.Current?.MainWindow is { IsActive: false, WindowState: WindowState.Minimized } || (actif is not null && !Effet.SansSuivre(actif)))
        {
            dernier = -1;
            return;
        }
        if (dernier < 0) { dernier = t; return; }
        reste += Math.Min(t - dernier, Duree * 5);
        dernier = t;
        JeuHumalis.LireManettes();
        var n = 0;
        while (reste >= Duree - 0.001 && n < 5)
        {
            reste -= Duree;
            n++;
            if (actif is not null && !Effet.SansSuivre(actif)) break;
            var tache = pas();
            if (tache.IsFaulted)
            {
                // Une erreur à chaque image en ferait 60 par seconde : la partie s'arrête, l'erreur est dite une fois.
                Dispose();
                UI.Lancer(() => tache);
                return;
            }
        }
        if (n == 5) reste = 0;
        JeuHumalis.Avancer();
    }

    public void Dispose()
    {
        fini = true;
        CompositionTarget.Rendering -= Tour;
    }
}

/// <summary>Une scène : garde les proportions écrites et suit la largeur de la page.</summary>
public sealed class SceneHumalis : FrameworkElement
{
    private readonly string id;
    private readonly double largeur, hauteur;
    private readonly Func<string>? fond;
    private readonly Func<List<FormeJeu>> formes;
    private readonly Func<Task>? touche;
    private List<FormeJeu> dernieres = new();
    private string? fondLu;

    public SceneHumalis(string id, double largeur, double hauteur, Func<string> description, Func<string>? fond, bool boucle, Func<Task>? touche, Func<List<FormeJeu>> formes)
    {
        this.id = id;
        this.largeur = largeur;
        this.hauteur = hauteur;
        this.fond = fond;
        this.formes = formes;
        this.touche = touche;
        AutomationProperties.SetAutomationId(this, id);
        ClipToBounds = true;
        Focusable = true;
        // Les formes sont relues quand ce qu'elles lisent change ; pendant une partie, à chaque image.
        _ = new Effet(() => { Relire(); AutomationProperties.SetName(this, description()); });
        if (boucle)
        {
            Action image = () => { Effet.SansSuivre(() => { Relire(); return 0; }); };
            JeuHumalis.Image60 += image;
            Unloaded += (_, _) => JeuHumalis.Image60 -= image;
        }
        MouseLeftButtonDown += (_, e) =>
        {
            CaptureMouse();
            Placer(e.GetPosition(this));
            JeuHumalis.DoigtDe(id).Pose = true;
            if (this.touche is not null) UI.Lancer(this.touche);
        };
        MouseMove += (_, e) => Placer(e.GetPosition(this));
        MouseLeftButtonUp += (_, _) => { JeuHumalis.DoigtDe(id).Pose = false; ReleaseMouseCapture(); };
        LostMouseCapture += (_, _) => JeuHumalis.DoigtDe(id).Pose = false;
    }

    private void Relire()
    {
        dernieres = formes();
        fondLu = fond?.Invoke();
        InvalidateVisual();
    }

    private void Placer(Point p)
    {
        var d = JeuHumalis.DoigtDe(id);
        d.X = p.X * largeur / Math.Max(1, ActualWidth);
        d.Y = p.Y * hauteur / Math.Max(1, ActualHeight);
    }

    protected override Size MeasureOverride(Size disponible)
    {
        var l = double.IsInfinity(disponible.Width) ? largeur : disponible.Width;
        return new Size(l, l * hauteur / largeur);
    }

    protected override Size ArrangeOverride(Size finale) => new(finale.Width, finale.Width * hauteur / largeur);

    protected override void OnRender(DrawingContext dc)
    {
        var echelle = ActualWidth / largeur;
        dc.PushTransform(new ScaleTransform(echelle, echelle));
        if (fondLu is not null && JeuHumalis.Pinceau(fondLu) is Brush f) dc.DrawRectangle(f, null, new Rect(0, 0, largeur, hauteur));
        else dc.DrawRectangle(Brushes.Transparent, null, new Rect(0, 0, largeur, hauteur));
        var ppp = VisualTreeHelper.GetDpi(this).PixelsPerDip;
        foreach (var forme in dernieres)
        {
            dc.PushOpacity(Math.Max(0, Math.Min(1, forme.Opacite)));
            var centre = forme.Genre is 'r' or 'i' ? new Point(forme.X + forme.L / 2, forme.Y + forme.H / 2) : forme.Genre == 'l' ? new Point((forme.X + forme.X2) / 2, (forme.Y + forme.Y2) / 2) : new Point(forme.X, forme.Y);
            dc.PushTransform(new RotateTransform(forme.Angle * 180 / Math.PI, centre.X, centre.Y));
            Dessiner(dc, forme, ppp);
            dc.Pop();
            dc.Pop();
        }
        dc.Pop();
    }

    private static void Dessiner(DrawingContext dc, FormeJeu f, double ppp)
    {
        switch (f.Genre)
        {
            case 'r':
                if (JeuHumalis.Pinceau(f.Couleur) is Brush r) dc.DrawRectangle(r, null, new Rect(f.X, f.Y, Math.Max(0, f.L), Math.Max(0, f.H)));
                break;
            case 'c':
                if (JeuHumalis.Pinceau(f.Couleur) is Brush c) dc.DrawEllipse(c, null, new Point(f.X, f.Y), Math.Max(0, f.R), Math.Max(0, f.R));
                break;
            case 'l':
                if (JeuHumalis.Pinceau(f.Couleur) is Brush l) dc.DrawLine(new Pen(l, ${EPAISSEUR_LIGNE}) { StartLineCap = PenLineCap.Round, EndLineCap = PenLineCap.Round }, new Point(f.X, f.Y), new Point(f.X2, f.Y2));
                break;
            case 't':
                if (JeuHumalis.Pinceau(f.Couleur) is Brush t)
                    dc.DrawText(new FormattedText(f.Texte, CultureInfo.CurrentUICulture, FlowDirection.LeftToRight, new Typeface("Segoe UI"), Math.Max(1, f.Taille), t, ppp), new Point(f.X, f.Y));
                break;
            case 'i':
                if (f.Source is null || JeuHumalis.Image(f.Source) is not BitmapSource image || image.PixelWidth == 0) break;
                if (f.Total > 0)
                {
                    // La planche : des cases côte à côte ; après la dernière, on reprend au début.
                    var cote = image.PixelWidth / f.Total;
                    var k = (((int)Math.Floor(f.Case) - 1) % f.Total + f.Total) % f.Total;
                    if (cote > 0) dc.DrawImage(new CroppedBitmap(image, new Int32Rect(k * cote, 0, cote, image.PixelHeight)), new Rect(f.X, f.Y, f.L, f.H));
                }
                else dc.DrawImage(image, new Rect(f.X, f.Y, f.L, f.H));
                break;
        }
    }
}
`;
