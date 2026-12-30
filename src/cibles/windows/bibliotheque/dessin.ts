/**
 * « dessinee pour 1280 par 820 » sur Windows : les boîtes du CSS, peintes par WPF. La place de chacune vient de
 * placer-dessin.ts, le style de commun/css-exact.ts, comme sur Mac (src/cibles/apple/dessin.ts).
 *
 * Une page dessinée ne passe pas par les éléments ordinaires (UI.Pile, UI.Bouton…) : leur allure est celle de Windows, la
 * sienne est celle du CSS. Les boutons et les saisies restent de vrais contrôles : le clavier et le Narrateur s'en servent.
 */
import type { IconeDessinee } from '../../../icones-svg.js';
import { chaineCs } from '../noms.js';

import { ANNEAU_CS, FOCUS_CS } from './focus.js';
import { HAUTEUR_CS } from './saisie-css.js';
import { RADIOS_CS } from './radios.js';
import { VOILE_CS } from './voile.js';
import { PASSAGE_CS } from './transitions.js';
export const dessinCs = (css?: import('../../commun/css-exact.js').CssExact) => String.raw`// Produit par Humalis : les pages « dessinee pour », peintes par WPF d'après leur CSS.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text.Json;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Automation.Peers;
using System.Windows.Automation.Provider;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Input;
using System.Windows.Media;

namespace Humalis;

// ─── L'allure d'un style ───

public sealed record ImageFondDessin(string N, string? S, MesureDessin? W, MesureDessin? H, MesureDessin X, MesureDessin Y, string? Repete = null);
/// <summary>Un arrêt d'un dégradé : une part de sa longueur, et des pixels.</summary>
public sealed record ArretDessin(Color C, double P, double Q);
/// <summary>La taille et la place d'une couche de dégradé qui ne remplit pas sa boîte.</summary>
public sealed record TuileDessin(MesureDessin? W, MesureDessin? H, MesureDessin X, MesureDessin Y, string? Repete = null)
{
    public Rect Cadre(Rect r, ContexteDessin x)
    {
        double l = Math.Max(0, W?.En(r.Width, x) ?? r.Width), h = Math.Max(0, H?.En(r.Height, x) ?? r.Height);
        return new Rect(r.X + (X.En(r.Width - l, x) ?? 0), r.Y + (Y.En(r.Height - h, x) ?? 0), l, h);
    }
}
/// <summary>Une couche de fond : une couleur, un dégradé (linéaire, radial, conique, répété) ou une image.</summary>
public sealed record FondDessin(Color? C, double Angle, ArretDessin[]? Lineaire, double[]? Radial, ArretDessin[]? ArretsRadial, ImageFondDessin? Image, bool Cercle = false, TuileDessin? Tuile = null, bool Repete = false, double[]? Conique = null, ArretDessin[]? ArretsConique = null);
public sealed record OmbreDessin(double X, double Y, double Flou, double Etendue, Color C, bool Dedans);

public sealed partial class StyleDessine
{
    public FondDessin[] Fonds = Array.Empty<FondDessin>();
    public OmbreDessin[] Ombres = Array.Empty<OmbreDessin>();
    /// <summary>Les rayons des quatre coins, depuis le haut à gauche.</summary>
    public double[] Coins = new double[4];
    public Color[] BordsC = new Color[4];
    public (MesureDessin X, MesureDessin Y)[]? Contour;
    public ImageFondDessin? PlaceIcone;
    public int? Masque, IconeFond, Lignes;
    public double? Opacite, Plan;
    public double Rotation;
    /// <summary>« scale(…) », et son point fixe en pour cent.</summary>
    /// <summary>Matrice : « skew(…) », « matrix(…) », en a, b, c, d.</summary>
    public double[]? Echelle, PointFixe, Matrice;
    public bool Cache, Traverse, DecoupeTexte;
    public string? Ajustement, Trait;
    public Color? Indice, Accent;
    /// <summary>Une partie de graphique : « stroke », « fill », « stroke-width », et « vector-effect: non-scaling-stroke ».</summary>
    public Color? ContourTrait, Remplissage;
    public double? EpaisseurTrait;
    /// <summary>« text-underline-offset », sous la ligne de base.</summary>
    public double? SousLeTexte, TraitEpais;
    /// <summary>Le trait d'un texte que le CSS règle : sa couleur, son genre (« w », « d », « p », « l »).</summary>
    public Color? TraitTeinte;
    public string? TraitGenre;
    public bool TraitRegle => Trait is not null && (TraitTeinte is not null || TraitGenre is not null || TraitEpais is not null);
    /// <summary>« text-indent » ; « text-wrap: balance ».</summary>
    public double Retrait;
    public bool Equilibre;
    public bool TraitFixe;
    /// <summary>La couleur de la valeur d'une barre de progression.</summary>
    public Color? Valeur;
    /// <summary>« mask-image » fait d'un dégradé : il efface ce qui est peint.</summary>
    public FondDessin? Voile;
    /// <summary>« backdrop-filter », « filter » et « mix-blend-mode ».</summary>
    public double? Flou;
    public FiltreDessin[] FiltresArriere = Array.Empty<FiltreDessin>();
    public FiltreDessin[] Filtres = Array.Empty<FiltreDessin>();
    public string? Fusion;
    /// <summary>« appearance: none » d'une liste : le site dessine sa flèche ; « field-sizing: content » : la zone a la hauteur de son texte ; « appearance: auto » (« sys ») : l'interrupteur du système.</summary>
    public bool SansAllure, AuContenu, Systeme, CouleursGardees;
    /// <summary>« scrollbar-width: none » : la zone défile sans montrer sa barre.</summary>
    public bool SansBarre;
    /// <summary>« scrollbar-width: thin » ; « scrollbar-color » : le curseur, puis la piste.</summary>
    public bool BarreFine;
    public Color[]? BarreCouleurs;
    /// <summary>« fixed », sous un voisin au « z-index » plus grand : il reste dans la page.</summary>
    public bool EnPlace;
    /// <summary>« scroll-snap-type » d'une rangée qui défile, et « scroll-snap-align » d'un élément : son début, son milieu ou sa fin.</summary>
    public bool Accroche;
    public string? AccrochePar;
    /// <summary>« anchor-name » ; « position-anchor » d'une fenêtre, et pour chaque bord mesuré sur l'élément nommé, la part de cet élément où il commence.</summary>
    /// <summary>Le texte d'un ornement (« content: "€ " »).</summary>
    public string? Mots, Curseur, Tirets;
    public Brush? PinceauDeSaisie;
    /// <summary>« user-select: text ».</summary>
    public bool Copiable;
    /// <summary>« object-position », de 0 à 1.</summary>
    public (double X, double Y)? Visee;
    // Le texte.
    public double Taille = 16, Graisse = 400, Espacement;
    public double? Interligne, HauteurLigne;
    public string? Famille, Casse;
    /// <summary>Les lignes de la liste ouverte : « option » et « option:checked ».</summary>
    public StyleDessine? ChoixListe, ChoixCoche;
    public Color Encre = Colors.Black;
    public bool UneLigne, Points, Italique, Tabulaire, Gardes;
    /// <summary>Un mot trop long se coupe : « a », n'importe où ; « m », sans changer la plus petite largeur.</summary>
    public string? Coupure;

    private static Color Couleur(JsonElement c) => Color.FromArgb(Octet(c[3]), Octet(c[0]), Octet(c[1]), Octet(c[2]));
    private static byte Octet(JsonElement v) => (byte)Math.Clamp(Math.Round(v.GetDouble() * 255), 0, 255);
    private static ArretDessin[] Arrets(JsonElement l) => l.EnumerateArray().Select(a => new ArretDessin(Couleur(a.GetProperty("c")), a.GetProperty("p").GetDouble(), MesureDessin.Nombre(a, "q") ?? 0)).ToArray();
    private static ImageFondDessin Image(JsonElement i) => new(i.GetProperty("n").GetString() ?? "", i.TryGetProperty("s", out var s) ? s.GetString() : null,
        i.TryGetProperty("w", out var w) ? MesureDessin.Lire(w) : null, i.TryGetProperty("h", out var h) ? MesureDessin.Lire(h) : null, MesureDessin.Lire(i.GetProperty("x"))!, MesureDessin.Lire(i.GetProperty("y"))!, i.TryGetProperty("rp", out var rp) ? rp.GetString() : null);

    private static FondDessin Fond(JsonElement f)
    {
        var l = f.TryGetProperty("l", out var lu) ? lu : (JsonElement?)null;
        var r = f.TryGetProperty("r", out var lr) ? lr : (JsonElement?)null;
        var co = f.TryGetProperty("co", out var lco) ? lco : (JsonElement?)null;
        bool Rep(JsonElement? e) => e is { } v && v.TryGetProperty("rp", out var rp) && rp.ValueKind == JsonValueKind.True;
        return new FondDessin(f.TryGetProperty("c", out var c) ? Couleur(c) : null, l?.GetProperty("a").GetDouble() ?? 0, l is { } a ? Arrets(a.GetProperty("s")) : null,
            r is { } b ? new[] { "x", "y", "rx", "ry", "px", "py" }.Select(k => MesureDessin.Nombre(b, k) ?? 0).ToArray() : null, r is { } d ? Arrets(d.GetProperty("s")) : null, f.TryGetProperty("im", out var im) ? Image(im) : null,
            r is { } e && e.TryGetProperty("ci", out var ci) && ci.ValueKind == JsonValueKind.True,
            f.TryGetProperty("t", out var t) ? new TuileDessin(t.TryGetProperty("w", out var w) ? MesureDessin.Lire(w) : null, t.TryGetProperty("h", out var h) ? MesureDessin.Lire(h) : null, MesureDessin.Lire(t.GetProperty("x"))!, MesureDessin.Lire(t.GetProperty("y"))!, t.TryGetProperty("rp", out var trp) ? trp.GetString() : null) : null,
            Rep(l) || Rep(r),
            co is { } g ? new[] { "a", "x", "y", "px", "py" }.Select(k => MesureDessin.Nombre(g, k) ?? 0).ToArray() : null,
            co is { } kco ? Arrets(kco.GetProperty("s")) : null);
    }

    ${css?.passages.size ? 'internal string? Original;\n    internal Dictionary<string, double[]>? Passages;\n    ' : ''}${css?.contours ? 'internal double[]? Anneau;\n    ' : ''}${css?.ornementsControles ? 'internal StyleDessine[]? OrnementsDuControle;\n    ' : ''}${css?.voiles ? 'internal double FlouVoile;\n    ' : ''}${css?.selection ? 'internal Color? ChoisiFond, ChoisiTexte;\n    ' : ''}${css?.redimensionnable ? 'internal bool Vertical;\n    ' : ''}partial void LireAllure(JsonElement j)
    {
        ${css?.passages.size ? 'Original = j.GetRawText();\n        if (j.TryGetProperty("pas", out var pas)) Passages = pas.EnumerateObject().ToDictionary(x => x.Name, x => x.Value.EnumerateArray().Select(v => v.GetDouble()).ToArray());\n        ' : ''}${css?.contours ? 'if (j.TryGetProperty("anneau", out var anneau)) Anneau = anneau.EnumerateArray().Select(v => v.GetDouble()).ToArray();\n        ' : ''}${css?.ornementsControles ? 'if (j.TryGetProperty("ornementsDuControle", out var ornements)) OrnementsDuControle = ornements.EnumerateArray().Select(LireElement).ToArray();\n        ' : ''}${css?.voiles ? 'FlouVoile = MesureDessin.Nombre(j, "bl") ?? 0;\n        ' : ''}double? N(string nom) => MesureDessin.Nombre(j, nom);
        bool B(string nom) => j.TryGetProperty(nom, out var v) && v.ValueKind == JsonValueKind.True;
        string? T(string nom) => j.TryGetProperty(nom, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
        Color? C(string nom) => j.TryGetProperty(nom, out var v) && v.ValueKind == JsonValueKind.Array ? Couleur(v) : null;
        if (j.TryGetProperty("fo", out var fonds)) Fonds = fonds.EnumerateArray().Select(Fond).ToArray();
        if (j.TryGetProperty("mk", out var mk)) Voile = Fond(mk);
        Flou = N("bl"); Fusion = T("mb");
        if (j.TryGetProperty("bf", out var bf) && bf.ValueKind == JsonValueKind.Array) FiltresArriere = FiltresEtFusionDessin.Lire(bf);
        if (j.TryGetProperty("ft", out var ft) && ft.ValueKind == JsonValueKind.Array) Filtres = FiltresEtFusionDessin.Lire(ft);
        if (j.TryGetProperty("om", out var ombres)) Ombres = ombres.EnumerateArray().Select(o =>
            new OmbreDessin(o.GetProperty("x").GetDouble(), o.GetProperty("y").GetDouble(), o.GetProperty("f").GetDouble(), o.GetProperty("e").GetDouble(), Couleur(o.GetProperty("c")), o.TryGetProperty("i", out var i) && i.ValueKind == JsonValueKind.True)).ToArray();
        if (j.TryGetProperty("ar", out var coins)) Coins = coins.EnumerateArray().Select(v => v.GetDouble()).ToArray();
        if (j.TryGetProperty("bd", out var bords))
        {
            var i = 0;
            foreach (var b in bords.EnumerateArray()) BordsC[i++] = b.ValueKind == JsonValueKind.Array ? Couleur(b[1]) : Colors.Transparent;
        }
        if (j.TryGetProperty("po", out var points)) Contour = points.EnumerateArray().Select(p => (MesureDessin.Lire(p[0])!, MesureDessin.Lire(p[1])!)).ToArray();
        if (j.TryGetProperty("fip", out var fip)) PlaceIcone = Image(fip);
        Masque = (int?)N("ic"); IconeFond = (int?)N("fi"); Lignes = (int?)N("lc");
        Opacite = N("op"); Plan = N("z"); Rotation = N("ro2") ?? 0;
        double[]? Deux(string nom) => j.TryGetProperty(nom, out var l) && l.ValueKind == JsonValueKind.Array ? l.EnumerateArray().Select(v => v.GetDouble()).ToArray() : null;
        BarreFine = B("baf");
        BarreCouleurs = j.TryGetProperty("bac", out var bac) ? bac.EnumerateArray().Select(Couleur).ToArray() : null;
        Echelle = Deux("ec"); PointFixe = Deux("oo"); Matrice = Deux("mt");
        Cache = B("cach"); Traverse = B("pe"); DecoupeTexte = B("bct");
        ${css?.selection ? 'ChoisiFond = C("choisiFond"); ChoisiTexte = C("choisiTexte");\n        ' : ''}${css?.redimensionnable ? 'Vertical = B("vertical");\n        ' : ''}Ajustement = T("of"); Trait = T("td"); Indice = C("ph"); Accent = C("aa"); ContourTrait = C("st"); Remplissage = C("fl"); EpaisseurTrait = N("sw"); SousLeTexte = N("uo"); TraitEpais = N("tde"); TraitTeinte = C("tdc"); TraitGenre = T("tds"); Retrait = N("ti") ?? 0; Equilibre = B("ba"); TraitFixe = B("ve"); Valeur = C("pv"); SansAllure = B("an"); AuContenu = B("au"); Systeme = B("sys"); CouleursGardees = B("fc"); SansBarre = B("sn"); Accroche = B("sp"); EnPlace = B("ep"); AccrochePar = T("sa");
        Taille = N("t") ?? 16; Graisse = N("g") ?? 400; Espacement = N("tr") ?? 0; Interligne = N("li"); HauteurLigne = N("lp");
        Famille = T("f"); Casse = T("cas"); Encre = C("c") ?? Colors.Black;
        Tirets = T("bt"); if (C("cr") is { } curseurDeSaisie) PinceauDeSaisie = Geler(new SolidColorBrush(curseurDeSaisie));
        Curseur = T("cu"); Copiable = B("se");
        if (j.TryGetProperty("oj", out var oj)) Visee = (oj[0].GetDouble(), oj[1].GetDouble());
        if (j.TryGetProperty("choixListe", out var option)) ChoixListe = Lire(option.GetRawText());
        if (j.TryGetProperty("choixCoche", out var coche)) ChoixCoche = Lire(coche.GetRawText());
        Mots = T("ct");
        UneLigne = B("nw"); Points = B("el"); Italique = B("it"); Tabulaire = B("nb"); Gardes = B("eg"); Coupure = T("cm");
    }

    private SolidColorBrush? pinceau;
    /// <summary>La couleur du texte, en pinceau.</summary>
    public SolidColorBrush Pinceau => pinceau ??= Geler(new SolidColorBrush(Encre));
    /// <summary>Le même texte dans une autre couleur (l'indice d'un champ).</summary>
    internal StyleDessine Teinter(Color encre, bool uneLigne)
    {
        var t = Copie();
        (t.Encre, t.pinceau, t.UneLigne) = (encre, null, uneLigne);
        return t;
    }
    internal static SolidColorBrush Geler(SolidColorBrush b) { b.Freeze(); return b; }

    private Typeface? police;
    /// <summary>Le nom d'une police du projet et ce que Windows en connaît ; les autres sont celles du système.</summary>
    public static readonly Dictionary<string, FontFamily> Familles = new();
    private static readonly Dictionary<string, FontFamily> listes = new();
    /// <summary>« font-family » : Windows prend la première police de la liste qu'il a ; celles de l'application par leur fichier.</summary>
    private static FontFamily LireFamille(string liste) => listes.TryGetValue(liste, out var lue) ? lue : listes[liste] = new FontFamily(new Uri("pack://application:,,,/"),
        string.Join(", ", liste.Split(',').Select(n => n.Trim()).Select(n => Familles.TryGetValue(n, out var livree) ? livree.Source : n)));
    public Typeface Police => police ??= new Typeface(
        Famille is { } f ? LireFamille(f) : Polices.Texte ?? new FontFamily("Segoe UI Variable Text, Segoe UI"),
        Italique ? FontStyles.Italic : FontStyles.Normal, FontWeight.FromOpenTypeWeight((int)Math.Clamp(Graisse, 1, 999)), FontStretches.Normal);
}

// ─── Assembler une page ───

/// <summary>Des éléments qui changent ensemble (« si … », « pour chaque … », un composant) ; la boîte qui les contient les place elle-même.</summary>
public sealed class FragmentDessin
{
    public IReadOnlyList<object?> Elements { get; private set; }
    public FragmentDessin(params object?[] elements) => Elements = elements;
    internal event Action? Change;
    internal void Remplacer(IReadOnlyList<object?> elements) { Elements = elements; Change?.Invoke(); }
    /// <summary>La page où il est écrit : ce qu'il construit plus tard s'y rattache aussi.</summary>
    private readonly PageDessinee? page = PageDessinee.EnCours;
    internal T Dans<T>(Func<T> faire)
    {
        var avant = PageDessinee.EnCours;
        PageDessinee.EnCours = page;
        try { return faire(); } finally { PageDessinee.EnCours = avant; }
    }
}

/// <summary>Un élément dont le CSS suit le pointeur ou le focus (« :hover », « :focus »).</summary>
${css?.passages.size ? PASSAGE_CS : ''}public sealed class EtatDessin
{
    private readonly Signal pointeur = new(false), clavier = new(false);
    ${css?.appuis.size ? 'internal readonly Signal pression = new(false);\n    public bool appui => pression.Lire() is true;\n    ' : ''}public bool survol => pointeur.Lire() is true;
    ${css?.focusDistinct ? FOCUS_CS : ''}public bool focus => clavier.Lire() is true;
    internal void Suivre(FrameworkElement e)
    {
        // Une fenêtre fermée sous le pointeur se rouvre sans lui.
        pointeur.Ecrire(false);
        clavier.Ecrire(false);
        e.MouseEnter += (_, _) => pointeur.Ecrire(true);
        e.MouseLeave += (_, _) => pointeur.Ecrire(false);
        e.IsKeyboardFocusWithinChanged += (_, _) => ${css?.focusDistinct ? 'Focus(e);' : 'clavier.Ecrire(e.IsKeyboardFocusWithin);'}
    }
}

/// <summary>Un bloc dont la largeur change ce qu'il contient (« @container ») : celle de son contenu, en pixels du CSS.</summary>
public sealed class LargeurDessin(Func<StyleDessine> style)
{
    private readonly Signal mesuree = new();
    private double L
    {
        get
        {
            var (s, x) = (style(), Dessin.ContexteSuivi);
            var p = s.Interieur(null, x);
            // Avant la première mesure, celle de la page : c'est le plus souvent la bonne réponse.
            return ((mesuree.Lire() is double l ? l : x.VueL) - p[1] - p[3]) / x.Z - s.BordsEp[1] - s.BordsEp[3];
        }
    }
    public bool auPlus(double v) => L <= v + 0.01;
    public bool auMoins(double v) => L >= v - 0.01;
    public bool moinsDe(double v) => !auMoins(v);
    public bool plusDe(double v) => !auPlus(v);
    internal void Suivre(FrameworkElement e) => e.SizeChanged += (_, a) => { if (a.WidthChanged) mesuree.Ecrire(a.NewSize.Width); };
}

/// <summary>Un dessin qui prend la largeur qu'on lui donne, si petite soit-elle (un graphique).</summary>
public interface IDessinEtirable { }

/// <summary>Un contrôle de Windows dont l'intérieur est une boîte du CSS.</summary>
public interface IPorteBoite { BoiteDessinee Boite { get; } }

public static class Dessin
{
    private static readonly DependencyProperty StyleProperty = DependencyProperty.RegisterAttached("StyleDessine", typeof(StyleDessine), typeof(Dessin), new PropertyMetadata(null));
    /// <summary>Ce que la boîte parente doit savoir de cet élément ; null : il se place comme un mot dans une ligne.</summary>
    public static StyleDessine? StyleDe(UIElement e) => (StyleDessine?)e.GetValue(StyleProperty);
    /// <summary>La boîte où l'élément est écrit, même quand il est posé sur la page.</summary>
    internal static readonly DependencyProperty HoteProperty = DependencyProperty.RegisterAttached("HoteDessine", typeof(BoiteDessinee), typeof(Dessin), new PropertyMetadata(null));

    /// <summary>L'échelle du dessin et la place visible, et le numéro de la dernière taille connue.</summary>
    public static ContexteDessin Contexte { get => (ContexteDessin)echelle.Valeur!; internal set => echelle.Ecrire(value); }
    /// <summary>Le même, lu dans une réaction : elle repart quand la fenêtre change de taille (le texte d'un champ, la place d'une fenêtre).</summary>
    public static ContexteDessin ContexteSuivi => (ContexteDessin)echelle.Lire()!;
    private static readonly Signal echelle = new(new ContexteDessin(1, 1280, 820));

    /// <summary>Le facteur d'agrandissement du texte dans les Paramètres d'accessibilité de Windows (« TextScaleFactor » : 100 % = 1).</summary>
    public static double EchelleTexte { get { EcouterEchelleTexte(); return V.N(echelleTexte.Valeur); } }
    public static double EchelleTexteSuivie { get { EcouterEchelleTexte(); return V.N(echelleTexte.Lire()); } }
    private static readonly Signal echelleTexte = new(LireEchelleTexte());
    private static bool echelleTexteEcoutee;

    internal static double LireEchelleTexte()
    {
        try
        {
            using var cle = Microsoft.Win32.Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Accessibility");
            var brut = cle?.GetValue("TextScaleFactor");
            if (brut is int n && n > 0) return Math.Clamp(n / 100.0, 0.5, 3.0);
            if (brut is long l && l > 0) return Math.Clamp(l / 100.0, 0.5, 3.0);
        }
        catch (Exception) { }
        return 1.0;
    }

    private static void EcouterEchelleTexte()
    {
        if (echelleTexteEcoutee) return;
        echelleTexteEcoutee = true;
        // Windows annonce ainsi beaucoup d'autres réglages : la page ne se refait que pour ceux-ci.
        var avant = (LireEchelleTexte(), SystemParameters.HighContrast, SystemParameters.ClientAreaAnimation);
        void ActualiserAccessibilite()
        {
            void Verifier()
            {
                var nouvelle = LireEchelleTexte();
                var ici = (nouvelle, SystemParameters.HighContrast, SystemParameters.ClientAreaAnimation);
                if (ici == avant) return;
                avant = ici;
                if (Math.Abs(nouvelle - V.N(echelleTexte.Valeur)) >= 0.001) echelleTexte.Ecrire(nouvelle);
                if (derniereFenetre.Width > 0 && derniereFenetre.Height > 0) Regler(derniereFenetre);
                PageDessinee.RafraichirTout();
            }
            if (System.Windows.Application.Current?.Dispatcher is { } fil && !fil.CheckAccess()) fil.BeginInvoke(Verifier);
            else Verifier();
        }
        Microsoft.Win32.SystemEvents.UserPreferenceChanged += (_, _) => ActualiserAccessibilite();
        SystemParameters.StaticPropertyChanged += (_, e) =>
        {
            if (e.PropertyName is nameof(SystemParameters.HighContrast) or nameof(SystemParameters.ClientAreaAnimation)) ActualiserAccessibilite();
        };
    }

    // ─── Les variantes : la largeur (« @media »), le mode sombre et l'accessibilité ───

    /// <summary>Le début de chaque plage de largeur ; « sombre » : une règle change en mode sombre.</summary>
    public static double[] Plages = { 0 };
    /// <summary>Le début de chaque plage de hauteur (« max-height »), de la plus haute à la plus basse.</summary>
    public static double[] Hauteurs = { 0 };
    public static bool Sombre, Contraste, CouleursForcees, MouvementReduit;
    private static readonly Signal variante = new(0.0);
    private static Size derniereFenetre;
    /// <summary>« (orientation: portrait) » : une règle change quand la fenêtre est au moins aussi haute que large.</summary>
    public static bool Orientation;
    /// <summary>« @media print » a ses règles ; la page peut aller sur le papier (Ctrl + P).</summary>
    public static bool Impression, Imprimable;
    internal static void Regler(Size fenetre, bool surPapier = false)
    {
        EcouterEchelleTexte();
        derniereFenetre = fenetre;
        var debut = Math.Max(0, Array.FindLastIndex(Plages, d => d <= fenetre.Width));
        var plage = Orientation ? debut * 2 + (fenetre.Height >= fenetre.Width ? 1 : 0) : debut;
        var suite = Sombre ? plage * 2 + (!surPapier && Apparence.Sombre ? 1 : 0) : plage;
        // « (max-height: 500px) » : les mêmes plages, une fois par hauteur, la plus haute d'abord.
        var rang = Math.Max(0, Array.FindIndex(Hauteurs, h => h <= fenetre.Height));
        var nBase = Plages.Length * (Orientation ? 2 : 1) * (Sombre ? 2 : 1);
        var idx = rang * nBase + suite;
        var cap = Hauteurs.Length * nBase;
        var contraste = SystemParameters.HighContrast;
        var mouvementReduit = !SystemParameters.ClientAreaAnimation;
        if (Contraste) { if (contraste) idx += cap; cap *= 2; }
        if (CouleursForcees) { if (contraste) idx += cap; cap *= 2; }
        if (MouvementReduit) { if (mouvementReduit) idx += cap; cap *= 2; }
        // Les règles de « @media print » viennent après toutes celles de l'écran ; le papier ne suit que sa taille.
        if (surPapier && Impression) idx = cap + rang * nBase + suite;
        variante.Ecrire((double)idx);
    }
    /// <summary>La plage de largeur (et le mode) en cours ; la lire fait suivre ses changements.</summary>
    internal static int PlageEnCours() => (int)V.N(variante.Lire());
    public static StyleDessine varianteHumalis(params StyleDessine[] styles) => styles[Math.Min(styles.Length - 1, (int)V.N(variante.Lire()))];
    /// <summary>Un choix nommé dans StylesDessines : à partir de quelle plage de largeur chaque style vaut, en clair puis en sombre.</summary>
    public static StyleDessine choixHumalis(int[] debuts, StyleDessine[] styles, int[]? debutsSombres = null, StyleDessine[]? sombres = null)
    {
        var i = (int)V.N(variante.Lire());
        static StyleDessine A(int[] d, StyleDessine[] s, int plage) => s[Math.Max(0, Array.FindLastIndex(d, n => n <= plage))];
        if (debutsSombres is null || sombres is null) return A(debuts, styles, i);
        return i % 2 == 0 ? A(debuts, styles, i / 2) : A(debutsSombres, sombres, i / 2);
    }
    /// <summary>« content: counter(rang) » : le rang de la ligne, compté depuis ce qui précède la liste.</summary>
    public static StyleDessine numeroHumalis(StyleDessine s, int i, int n)
    {
        if (s.Mots is null) return s;
        var t = s.Copie();
        t.Mots = s.Mots.Replace("\uE000", (s.Compte + i + 1).ToString(CultureInfo.InvariantCulture));
        return t;
    }
    /// <summary>Le même, quand une ligne sur deux a son style : la seule, la première, puis la dernière et les autres, impaires d'abord.</summary>
    public static StyleDessine rangAlterneHumalis(int i, int n, StyleDessine seule, StyleDessine premiere, StyleDessine derniere, StyleDessine milieu, StyleDessine dernierePaire, StyleDessine paire) =>
        i % 2 == 1 ? (i == n - 1 ? dernierePaire : paire) : rangHumalis(i, n, seule, premiere, derniere, milieu);
    /// <summary>Le style d'une ligne de boucle selon sa place : seule, première, dernière, ou entre les deux.</summary>
    public static StyleDessine rangHumalis(int i, int n, StyleDessine seule, StyleDessine premiere, StyleDessine derniere, StyleDessine milieu) =>
        i == 0 ? (i == n - 1 ? seule : premiere) : i == n - 1 ? derniere : milieu;

    // ─── Ce qui change ───

    public static FragmentDessin Si(Func<bool> test, Func<object?[]> alors, Func<object?[]>? sinon = null)
    {
        var f = new FragmentDessin();
        var choix = new Signal();
        new Effet(() => choix.Ecrire(test()));
        new Effet(() => { var oui = V.B(choix.Lire()); f.Remplacer(f.Dans(() => oui ? alors() : sinon?.Invoke() ?? Array.Empty<object?>())); });
        return f;
    }

    /// <summary>« pour chaque … dans … : » : la valeur, son rang, et le nombre de lignes.</summary>
    /// <remarks>« rang », « total » : la ligne dépend de sa place, ou du nombre de lignes. Une ligne inchangée n'est pas refaite.</remarks>
    public static FragmentDessin Pour(Func<object?> liste, Func<object?, int, int, object?[]> ligne, bool rang = true, bool total = true)
    {
        var f = new FragmentDessin();
        var lue = new Calcul(liste);
        var lignes = new LignesTenues<FragmentDessin>(rang, total);
        Effet.Attacher(lignes);
        new Effet(() => f.Remplacer(lignes.Refaire(V.L(lue.Lire()), () => f.Dans(() => new FragmentDessin()), (r, e, i, n) => r.Remplacer(r.Dans(() => ligne(e, i, n))))));
        return f;
    }

    private static FrameworkElement? PremierCadre(IEnumerable<object?> elements)
    {
        foreach (var e in elements)
        {
            if (e is FrameworkElement fe) return fe;
            if (e is FragmentDessin sous && PremierCadre(sous.Elements) is { } dedans) return dedans;
        }
        return null;
    }

    /// <summary>« pour chaque … avec deplacement : » dans une page dessinée : chaque ligne garde son CSS et se déplace à la souris ou au clavier.</summary>
    public static FragmentDessin PourDeplacable(Signal variable, Func<object?> liste, Func<object?, int, int, object?[]> ligne, Func<Task>? surOrdre = null, bool rang = true, bool total = true)
    {
        var f = new FragmentDessin();
        var lue = new Calcul(liste);
        var lignes = new LignesTenues<FragmentDessin>(rang, total);
        var etat = new UI.EtatListeDeplacable(variable, surOrdre);
        Effet.Attacher(lignes);
        new Effet(() =>
        {
            var refaites = lignes.Refaire(V.L(lue.Lire()), () => f.Dans(() => new FragmentDessin()), (r, e, i, n) => r.Remplacer(r.Dans(() => ligne(e, i, n))));
            var cadres = new List<FrameworkElement>(refaites.Count);
            foreach (var r in refaites)
            {
                if (PremierCadre(r.Elements) is not { } cadre) continue;
                if (cadre is BoiteDessinee bd) bd.Touchable = true;
                if (cadre.ReadLocalValue(FrameworkElement.CursorProperty) == DependencyProperty.UnsetValue) cadre.Cursor = Cursors.Hand;
                cadres.Add(cadre);
            }
            f.Remplacer(refaites);
            etat.DefinirCadres(cadres);
        });
        return f;
    }

    /// <summary>Le bloc où un calcul est écrit : le calcul est suivi par ce qui le lit.</summary>
    public static FragmentDessin Zone(Func<object?[]> construire)
    {
        var f = new FragmentDessin();
        new Effet(() => f.Remplacer(f.Dans(construire)));
        return f;
    }

    /// <summary>Un composant écrit en Humalis, dessiné à la place de son appel ; il s'arrête avec ce qui le contient.</summary>
    public static FragmentDessin Composant(Func<ComposantHumalis> creer)
    {
        var f = new FragmentDessin();
        new Effet(() =>
        {
            var (c, elements) = Effet.SansSuivre(() => f.Dans(() => { var c = creer(); return (c, c.Dessiner()); }));
            c.Suivre();
            Effet.SansSuivre(() => { UI.Lancer(c.Charger); return 0; });
            f.Remplacer(elements);
        });
        return f;
    }

    /// <summary>« :hover », « :focus » : l'élément et son contenu suivent son état.</summary>
    public static T AvecEtat<T>(Func<EtatDessin, T> construire${css?.appuis.size ? ', bool appuiCss = false' : ''}${css?.focusDistinct ? ', bool groupe = false' : ''}) where T : FrameworkElement
    {
        var etat = new EtatDessin()${css?.focusDistinct ? ' { Groupe = groupe }' : ''};
        var e = construire(etat);
        etat.Suivre(e);${css?.appuis.size ? '\n        if (appuiCss && e is BoutonDessine bouton) bouton.Appui = etat.pression;' : ''}
        return e;
    }

    /// <summary>« @container » : le bloc se mesure, et ce qu'il contient suit sa largeur.</summary>
    public static T AvecLargeur<T>(Func<StyleDessine> style, Func<LargeurDessin, T> construire) where T : FrameworkElement
    {
        var largeur = new LargeurDessin(style);
        var e = construire(largeur);
        largeur.Suivre(e);
        return e;
    }

    // ─── Les boîtes ───

    /// <summary>« @keyframes » : vrai quand Windows autorise les animations dans les fenêtres.</summary>
    public static bool AnimationsActives => SystemParameters.ClientAreaAnimation;

    internal static Func<StyleDessine> Animer(FrameworkElement element, Func<StyleDessine> source, Func<StyleDessine, StyleDessine>? apres = null)
    {
        ${css?.passages.size ? 'PassageDessin? passage = null;\n        ' : ''}Signal? horloge = null;
        AnimationDessin? active = null;
        string? jouee = null;
        long debut = 0;
        var abonne = false;
        var cycleLie = false;

        void Tick(object? s, EventArgs e)
        {
            if (active is null || horloge is null) { Arreter(); return; }
            var t = (System.Diagnostics.Stopwatch.GetTimestamp() - debut) / (double)System.Diagnostics.Stopwatch.Frequency;
            horloge.Ecrire(t);
            if (active.Finie(t))
            {
                jouee = active.Cle;
                Arreter();
            }
        }

        void Demarrer()
        {
            if (abonne || active is null) return;
            abonne = true;
            CompositionTarget.Rendering += Tick;
        }

        void Arreter()
        {
            if (!abonne) return;
            abonne = false;
            CompositionTarget.Rendering -= Tick;
        }

        void LierCycle()
        {
            if (cycleLie) return;
            cycleLie = true;
            element.Loaded += (_, _) =>
            {
                if (active is not null && (active.Fois <= 0 || jouee != active.Cle) && AnimationsActives)
                {
                    if (debut == 0) debut = System.Diagnostics.Stopwatch.GetTimestamp();
                    Demarrer();
                }
            };
            element.Unloaded += (_, _) => Arreter();
        }

        StyleDessine Appliquer(StyleDessine s) => apres is null ? s : apres(s);

        return () =>
        {
            var cible = source();${css?.passages.size ? '\n            if (cible.Passages != null || passage != null) cible = (passage ??= new PassageDessin(element)).Lire(element, cible);' : ''}
            if (cible.Animation is not { } a)
            {
                active = null;
                Arreter();
                return Appliquer(cible);
            }
            if (!AnimationsActives)
            {
                active = null;
                Arreter();
                return Appliquer(a.Fois > 0 ? a.A(a.Attente + a.Duree * a.Fois + 1.0, cible) : cible);
            }
            if (jouee == a.Cle && a.Fois > 0)
            {
                active = null;
                Arreter();
                return Appliquer(a.A(a.Attente + a.Duree * a.Fois + 1.0, cible));
            }
            if (active?.Cle != a.Cle)
            {
                active = a;
                horloge ??= new Signal(0.0);
                debut = element.IsLoaded ? System.Diagnostics.Stopwatch.GetTimestamp() : 0;
                Effet.SansSuivre(() => { horloge.Ecrire(0.0); return 0; });
                LierCycle();
                if (element.IsLoaded) Demarrer();
            }
            var temps = V.N(horloge!.Lire());
            return Appliquer(a.A(temps, cible));
        };
    }

    /// <summary>Pose un style sur un élément : sa place dans la boîte parente, et ce qui le montre, le cache ou le tourne.</summary>
    public static T Poser<T>(T element, Func<StyleDessine> style) where T : FrameworkElement
    {
        new Effet(() =>
        {
            var s = style();
            var avant = StyleDe(element);
            if (ReferenceEquals(s, avant)) return;
            element.SetValue(StyleProperty, s);
            element.Visibility = s.D == "none" ? Visibility.Collapsed : Visibility.Visible;
            element.Opacity = s.Cache ? 0 : s.Opacite ?? 1;
            element.IsHitTestVisible = !s.Cache && !s.Traverse;
            // Un élément placé (« position: absolute ») passe devant ses voisins, même sans « z-index ».
            var plan = (int)((s.Plan ?? 0) * 2) + (s.Ab || s.Sk is not null ? 1 : 0);
            if (plan != Panel.GetZIndex(element))
            {
                Panel.SetZIndex(element, plan);
                (element.GetValue(HoteProperty) as BoiteDessinee)?.Ordonner();
            }
            if (s.Rotation != 0 || s.Echelle is not null || s.Matrice is not null)
            {
                element.RenderTransformOrigin = s.PointFixe is { } o ? new Point(o[0] / 100, o[1] / 100) : new Point(0.5, 0.5);
                element.RenderTransform = new TransformGroup { Children = { new MatrixTransform(s.Matrice is { } mt ? new Matrix(mt[0], mt[1], mt[2], mt[3], 0, 0) : Matrix.Identity), new ScaleTransform(s.Echelle?[0] ?? 1, s.Echelle?[1] ?? 1), new RotateTransform(s.Rotation) } };
            }
            else element.ClearValue(UIElement.RenderTransformProperty);
            FiltresEtFusionDessin.ReglerEffetMateriel(element, s, ContexteSuivi.Z);
            // « position: fixed » d'un seul côté d'un « @media » : l'élément quitte sa boîte pour la page, ou y revient à sa place.
            if (avant is not null && avant.Fx != s.Fx) (element.GetValue(HoteProperty) as BoiteDessinee)?.Composer();
            BoiteDessinee.Changer(element);
        });
        return element;
    }

    public static BoiteDessinee Boite(Func<StyleDessine> style, params object?[] contenu)
    {
        var b = new BoiteDessinee(style, contenu);
        return Poser(b, b.StyleSuivi);
    }
    internal static BoiteDessinee BoiteAjustee(Func<StyleDessine> style, Func<StyleDessine, StyleDessine> apres, params object?[] contenu)
    {
        var b = new BoiteDessinee(style, contenu, apres: apres);
        return Poser(b, b.StyleSuivi);
    }
    private static readonly StyleDessine bordDroite = StyleDessine.Lire("{\"d\":\"block\",\"ab\":true,\"to\":{\"p\":0},\"bo\":{\"p\":0},\"ri\":{\"p\":0},\"la\":{\"p\":10},\"z\":2}");
    private static readonly StyleDessine bordGauche = StyleDessine.Lire("{\"d\":\"block\",\"ab\":true,\"to\":{\"p\":0},\"bo\":{\"p\":0},\"le\":{\"p\":0},\"la\":{\"p\":10},\"z\":2}");
    private static (double, System.Windows.Media.Brush?, double) TraitDe(StyleDessine s) => (s.Opacite ?? 0, s.Fonds.Length > 0 && s.Fonds[0].C is { } c ? new System.Windows.Media.SolidColorBrush(c) : null, s.La?.En(null, Contexte) ?? 2);
    /// <summary>« largeur reglable dans l » : la boîte à la largeur choisie, et son bord, posé du côté du voisin.</summary>
    public static BoiteDessinee Reglable(Func<StyleDessine> style, Func<object?> lire, Action<double?> ecrire, double? depart, Func<string> nom, string id, Func<Func<StyleDessine>, UIElement, BoiteDessinee> faire, Func<StyleDessine>? trait = null, Func<string>? aide = null)
    {
        var reglage = new ReglageHumalis(lire, ecrire, depart);
        (StyleDessine De, double? Largeur, StyleDessine Regle)? garde = null;
        // Le même style tant que rien ne change : une boîte ne se remesure que pour un autre.
        StyleDessine Regle()
        {
            var (s, l) = (style(), reglage.Largeur);
            if (garde is not { } g || !ReferenceEquals(g.De, s) || g.Largeur != l) garde = g = (s, l, s.Regler(l));
            return g.Regle;
        }
        var bord = Nommer(Poser(new BordReglable(reglage, nom, () => style().Pinceau, trait is null ? null : () => TraitDe(trait()), aide), () => reglage.Cote switch { 1 => bordDroite, -1 => bordGauche, _ => StyleDessine.Absent }), id);
        var boite = faire(Regle, bord);
        boite.Reglage = reglage;
        return boite;
    }
    /// <summary>« ::before », « ::after » : une boîte vide, que le Narrateur ne lit pas.</summary>
    public static BoiteDessinee Ornement(Func<StyleDessine> style)
    {
        var o = Effet.SansSuivre(() => style().Mots) is null ? Boite(style) : Boite(style, Texte(style, () => style().Mots ?? ""));
        o.Loaded += (_, _) => EtendreLeClic(o);
        return o;
    }

    /// <summary>
    /// « .carte button::after { position:absolute; inset:0 } » : rien à voir, mais toute la carte positionnée répond au clic de ce bouton,
    /// pas seulement son mot. Un autre bouton de la carte garde le sien : il a déjà pris l'événement.
    /// </summary>
    private static void EtendreLeClic(BoiteDessinee ornement)
    {
        if (StyleDe(ornement) is not { Ab: true, Fx: false, Traverse: false } s || s.D == "none" || s.Fonds.Length > 0 || s.Ombres.Length > 0 || s.Masque is not null || s.IconeFond is not null || s.BordsEp.Any(b => b > 0)) return;
        BoutonDessine? bouton = null;
        for (var e = VisualTreeHelper.GetParent(ornement); e is not null; e = VisualTreeHelper.GetParent(e))
        {
            if (e is BoutonDessine b) { bouton ??= b; continue; }
            if (e is not BoiteDessinee carte || StyleDe(carte) is not { } c || !(c.Re || c.Ab || c.Fx || c.Sk is not null)) continue;
            if (bouton is null) return;
            void Cliquer(object _, MouseButtonEventArgs clic)
            {
                if (clic.Handled || !bouton.IsEnabled) return;
                clic.Handled = true;
                bouton.RaiseEvent(new RoutedEventArgs(ButtonBase.ClickEvent, bouton));
            }
            void Partir(object _, RoutedEventArgs fin) { carte.MouseLeftButtonUp -= Cliquer; ornement.Unloaded -= Partir; }
            carte.Touchable = true;
            carte.InvalidateVisual();
            carte.Cursor ??= Cursors.Hand;
            carte.MouseLeftButtonUp += Cliquer;
            ornement.Unloaded += Partir;
            return;
        }
    }
    /// <summary>« defilement interne depuis le bas » : la zone s'ouvre sur sa fin et la suit.</summary>
    public static BoiteDessinee Fil(Func<StyleDessine> style, FilHumalis? fil, params object?[] contenu)
    {
        var b = new BoiteDessinee(style, contenu, true, fil);
        return Poser(b, b.StyleSuivi);
    }

    /// <summary>Le menu d'un composant : s'il défile, il garde sa place d'une page à l'autre.</summary>
    public static BoiteDessinee Menu(string cle, Func<StyleDessine> style, params object?[] contenu)
    {
        var b = new BoiteDessinee(style, contenu, menu: cle);
        return Poser(b, b.StyleSuivi);
    }

    public static T Nommer<T>(T element, string id) where T : FrameworkElement { AutomationProperties.SetAutomationId(element, id); return element; }
    public static T Region<T>(T element, string genre) where T : FrameworkElement => UI.MarquerRegion(element, genre);

    // ─── Les éléments ───

    public static TexteDessine Texte(Func<StyleDessine> style, Func<string> texte, string? id = null, int titre = 0)
    {
        var t = new TexteDessine();
        var suivi = Animer(t, style);
        new Effet(() => t.Allure = suivi());
        new Effet(() => t.Texte = texte());
        if (id is not null) AutomationProperties.SetAutomationId(t, id);
        if (titre > 0) AutomationProperties.SetHeadingLevel(t, (AutomationHeadingLevel)Math.Clamp(titre, 1, 9));
        return t;
    }

    /// <summary>« role="alert" » (le refus d'un choix de fichier) : le style CSS du paragraphe, annoncé par le Narrateur.</summary>
    public static BoiteDessinee Alerte(Func<StyleDessine> style, Func<string> texte)
    {
        var b = Boite(style, Texte(style, texte));
        AutomationProperties.SetLiveSetting(b, AutomationLiveSetting.Assertive);
        new Effet(() => AutomationProperties.SetName(b, texte()));
        return b;
    }

    /// <summary>L'icône d'un élément : un dessin du projet, sinon celui de Windows, à la taille et à la couleur de sa boîte.</summary>
    /// <remarks>« avec description » : ce que le Narrateur lit ; sans elle, l'icône est un ornement.</remarks>
    public static BoiteDessinee Icone(Func<StyleDessine> style, Func<string> nom, Func<string>? description = null)
    {
        var glyphe = new IconeTracee();
        new Effet(() => glyphe.Regler(nom(), style().Pinceau));
        var boite = Boite(style, Poser(glyphe, () => StyleDessine.Plein));
        if (description is not null) new Effet(() => { AutomationProperties.SetName(boite, description()); boite.ToolTip = description(); });
        return boite;
    }

    /// <summary>Un bouton ou un lien : un vrai bouton de Windows, dont tout le dessin vient du CSS.</summary>
    public static BoutonDessine Bouton(Func<StyleDessine> style, Func<string> nom, Func<Task>? clic, string? id, object?[] contenu, Func<bool>? desactive = null, bool lien = false, Func<bool>? enfonce = null, string etatEnfonce = "enfoncé", bool principal = false, string? ouvrant = null)
    {
        object?[] dedans = contenu;
        if (enfonce is not null)
        {
            var glissiere = new GlissiereTracee();
            var glissierePosee = Poser(glissiere, () => StyleDessine.Plein);
            var choix = new FragmentDessin();
            new Effet(() =>
            {
                var s = style();
                var oui = enfonce();
                var sombre = Apparence.Sombre;
                if (s.Systeme)
                {
                    glissiere.Regler(s, oui, sombre);
                    choix.Remplacer(new object?[] { glissierePosee });
                }
                else choix.Remplacer(contenu);
            });
            dedans = new object?[] { choix };
        }
        var boite = new BoiteDessinee(style, dedans);
        var b = new BoutonDessine(boite, lien) { IsDefault = false };${css?.contours ? '\n        var anneauSysteme = b.FocusVisualStyle;\n        new Effet(() => b.FocusVisualStyle = style().Anneau == null ? anneauSysteme : null);' : ''}
        if (id is not null) AutomationProperties.SetAutomationId(b, id);
        new Effet(() => { AutomationProperties.SetName(b, nom()); b.ToolTip = nom() is { Length: > 0 } bulle ? bulle : null; });
        // Un bouton qui écrit déjà son nom n'a pas besoin de bulle : elle ne vient que sur une icône seule, bouton bloqué compris.
        ToolTipService.SetShowOnDisabled(b, true);
        b.ToolTipOpening += (_, e) => { if (Ecrit(b)) e.Handled = true; };
        if (desactive is not null) new Effet(() => b.IsEnabled = !desactive());
        // Un onglet et un déroulant ont leur propre état pour le Narrateur ; les autres boutons disent « enfoncé ».
        if (enfonce is not null && ouvrant is not null) { (b.Ouvrant, b.Ouvert) = (ouvrant, enfonce); new Effet(() => b.DireLEtat(enfonce())); }
        else if (enfonce is not null) new Effet(() => AutomationProperties.SetItemStatus(b, enfonce() ? etatEnfonce : ""));
        // Sans action à lui, il laisse passer le clic : le menu posé sur ce bouton l'attend.
        if (clic is not null) b.Click += (_, e) => { e.Handled = true; UI.Lancer(clic); };
        return Poser(b, boite.StyleSuivi);
    }

    private static bool Ecrit(DependencyObject d)
    {
        for (var i = 0; i < VisualTreeHelper.GetChildrenCount(d); i++)
        {
            var e = VisualTreeHelper.GetChild(d, i);
            if (e is TexteDessine { ActualWidth: > 1, Texte.Length: > 0 } || Ecrit(e)) return true;
        }
        return false;
    }

    public static FrameworkElement Image(Func<StyleDessine> style, FrameworkElement image)
    {
        // « avec zoom » : l'image est dans le cadre qui l'agrandit.
        var photo = image as ImageHumalis ?? (image as Border)?.Child as ImageHumalis;
        if (photo is not null) photo.Arrivee += () => BoiteDessinee.Changer(photo);
        if ((photo ?? image as Image) is { } i)
        {
            i.StretchDirection = StretchDirection.Both;
            i.HorizontalAlignment = HorizontalAlignment.Stretch;
            i.VerticalAlignment = VerticalAlignment.Stretch;
            if (photo is not null) new Effet(() => photo.Visee = style().Visee);
            new Effet(() => i.Stretch = style().Ajustement switch { "cover" => Stretch.UniformToFill, "contain" => Stretch.Uniform, _ => style() is { La: not null, Ha: not null } ? Stretch.Fill : Stretch.Uniform });
        }
        var boite = new BoiteDessinee(style, new object?[] { Poser(image, () => StyleDessine.Plein) }) { CoupeSonContenu = true, Photo = photo };
        return Poser(boite, boite.StyleSuivi);
    }

    /// <summary>« avatar "…" avec photo "…" » : la boîte CSS de l'avatar remplie par sa photo, ou ses initiales si la photo est absente.</summary>
    public static FrameworkElement Avatar(Func<StyleDessine> style, Func<StyleDessine> styleTexte, Func<string> nom, Func<string> initiales, Func<string> photo, string id, Func<Task>? clic = null)
    {
        var image = (System.Windows.Controls.Image)UI.Image(photo, "");
        image.Stretch = Stretch.UniformToFill;
        image.StretchDirection = StretchDirection.Both;
        image.HorizontalAlignment = HorizontalAlignment.Stretch;
        image.VerticalAlignment = VerticalAlignment.Stretch;
        var imagePleine = Poser(image, () => StyleDessine.Plein);
        var texte = Texte(styleTexte, initiales);
        var f = new FragmentDessin();
        void Actualiser() => f.Remplacer(image.Source is not null ? new object?[] { imagePleine } : new object?[] { texte });
        void SurChangementSource(object? s, EventArgs e) => Actualiser();
        var d = System.ComponentModel.DependencyPropertyDescriptor.FromProperty(System.Windows.Controls.Image.SourceProperty, typeof(System.Windows.Controls.Image));
        var boite = new BoiteDessinee(style, new object?[] { f }) { CoupeSonContenu = true };
        boite.Loaded += (_, _) => { d.RemoveValueChanged(image, SurChangementSource); d.AddValueChanged(image, SurChangementSource); Actualiser(); };
        boite.Unloaded += (_, _) => d.RemoveValueChanged(image, SurChangementSource);
        Actualiser();
        if (clic is not null)
        {
            var b = new BoutonDessine(boite, false) { IsDefault = false };
            AutomationProperties.SetAutomationId(b, id);
            new Effet(() => AutomationProperties.SetName(b, nom()));
            b.Click += (_, e) => { e.Handled = true; UI.Lancer(clic); };
            return Poser(b, boite.StyleSuivi);
        }
        AutomationProperties.SetAutomationId(boite, id);
        new Effet(() => AutomationProperties.SetName(boite, nom()));
        return Poser(boite, boite.StyleSuivi);
    }

    /// <summary>Un élément qui garde l'allure de Windows (un composant natif, un lecteur), à sa place dans le CSS.</summary>
    ${css?.radios ? RADIOS_CS : ''}public static BoiteDessinee Ordinaire(Func<StyleDessine> style, FrameworkElement element)
    {
        element.HorizontalAlignment = HorizontalAlignment.Stretch;
        SuivreSaTaille(element);
        return Boite(style, Riche(style, element));
    }

    /// <summary>
    /// Un composant natif qui change sa propre taille : WPF n'en dit rien à la boîte quand il dépasse la place donnée. On suit donc
    /// ses mesures, et celles du composant que sa zone contient.
    /// </summary>
    private static void SuivreSaTaille(FrameworkElement element)
    {
        void Changer(object? s, EventArgs e) => BoiteDessinee.Changer(element);
        void Suivre(FrameworkElement e)
        {
            foreach (var p in new[] { FrameworkElement.WidthProperty, FrameworkElement.HeightProperty, FrameworkElement.MinWidthProperty, FrameworkElement.MinHeightProperty, FrameworkElement.MaxWidthProperty, FrameworkElement.MaxHeightProperty, FrameworkElement.MarginProperty })
            {
                var d = System.ComponentModel.DependencyPropertyDescriptor.FromProperty(p, typeof(FrameworkElement));
                // Attaché à l'écran seulement : cet abonnement garderait sinon l'élément en mémoire.
                e.Loaded += (_, _) => { d.RemoveValueChanged(e, Changer); d.AddValueChanged(e, Changer); };
                e.Unloaded += (_, _) => d.RemoveValueChanged(e, Changer);
            }
        }
        if (element is not ContentControl zone) { Suivre(element); return; }
        FrameworkElement? suivi = null;
        zone.LayoutUpdated += (_, _) =>
        {
            if (ReferenceEquals(zone.Content, suivi) || zone.Content is not FrameworkElement dedans) return;
            suivi = dedans;
            Suivre(dedans);
        };
    }

    /// <summary>Un texte mis en forme (gras, listes, tableaux) : la couleur, la police et la taille du CSS.</summary>
    public static FrameworkElement Riche(Func<StyleDessine> style, FrameworkElement element)
    {
        new Effet(() =>
        {
            var s = style();
            System.Windows.Documents.TextElement.SetForeground(element, s.Pinceau);
            System.Windows.Documents.TextElement.SetFontFamily(element, s.Police.FontFamily);
            System.Windows.Documents.TextElement.SetFontSize(element, Math.Max(1, s.Taille * ContexteSuivi.Z * EchelleTexteSuivie));
        });
        return Poser(element, () => StyleDessine.Ligne);
    }

    /// <summary>« accent » et « code » : les mots entourés de leurs signes (U+E010, U+E011, U+E012) prennent le style de leur span ou de leur code.</summary>
    public static FrameworkElement Marque(Func<StyleDessine> style, Func<string> texte, Func<StyleDessine> accent, Func<StyleDessine> code, int titre = 0)
    {
        var vue = new TextBlock { TextWrapping = TextWrapping.Wrap };
        if (titre > 0) AutomationProperties.SetHeadingLevel(vue, (AutomationHeadingLevel)Math.Clamp(titre, 1, 9));
        new Effet(() =>
        {
            var (s, echelle) = (style(), ContexteSuivi.Z * EchelleTexteSuivie);
            vue.TextAlignment = s.Ta switch { "c" => TextAlignment.Center, "e" => TextAlignment.Right, _ => TextAlignment.Left };
            (vue.FontWeight, vue.FontStyle, vue.LineStackingStrategy, vue.LineHeight) = (s.Police.Weight, s.Police.Style, LineStackingStrategy.BlockLineHeight, Math.Max(1, TexteDessine.HauteurDeLigne(s, echelle)));
            vue.Inlines.Clear();
            StyleDessine? sien = null;
            var mot = new System.Text.StringBuilder();
            void Ecrire()
            {
                if (mot.Length == 0) return;
                var morceau = new System.Windows.Documents.Run(mot.ToString());
                if (sien is { } m)
                {
                    (morceau.Foreground, morceau.FontFamily, morceau.FontWeight, morceau.FontStyle, morceau.FontSize) = (m.Pinceau, m.Police.FontFamily, m.Police.Weight, m.Police.Style, Math.Max(1, m.Taille * echelle));
                    if (FondUni(m) is { A: > 0 } fond) morceau.Background = StyleDessine.Geler(new SolidColorBrush(fond));
                }
                vue.Inlines.Add(morceau);
                mot.Clear();
            }
            foreach (var c in texte())
                switch (c)
                {
                    case '\uE010': Ecrire(); sien = accent(); break;
                    case '\uE011': Ecrire(); sien = code(); break;
                    case '\uE012': Ecrire(); sien = null; break;
                    default: mot.Append(c); break;
                }
            Ecrire();
        });
        return Riche(style, vue);
    }

    /// <summary>« quand l'utilisateur clique sur » un texte ou une image : il répond aussi au clavier.</summary>
    public static T AuClic<T>(T element, Func<Task>? action) where T : FrameworkElement
    {
        if (action is null) return element;
        if (element is BoiteDessinee boite) boite.Touchable = true;
        UI.AuClic(element, action);
        return element;
    }

    /// <summary>« avec nom "…" et cliquable » : tout le bloc se clique, sauf ses propres boutons.</summary>
    public static BoiteDessinee Cliquable(BoiteDessinee boite, Func<string> nom, Func<Task>? action, string id)
    {
        AuClic(boite, action);
        AutomationProperties.SetAutomationId(boite, id);
        new Effet(() => AutomationProperties.SetName(boite, nom()));
        return boite;
    }

    // ─── Les champs ───

    /// <summary>Le champ sans son libellé : la saisie de Windows, nue, dans la boîte que le CSS lui donne.</summary>
    public static FrameworkElement Saisie(Func<StyleDessine> style, FrameworkElement champ, string? indice, int lignes = 1, Func<StyleDessine>? oeil = null)
    {
        var saisies = Trouver(champ).ToList();
        var gris = new TexteDessine { IsHitTestVisible = false, Texte = indice ?? "" };
        void Montrer() => gris.Visibility = saisies.All(c => c is TextBox t ? t.Text.Length == 0 : c is PasswordBox { Password.Length: 0 }) ? Visibility.Visible : Visibility.Hidden;
        foreach (var c in saisies)
        {
            c.Template = Nue(c is PasswordBox);
            c.Background = Brushes.Transparent;
            c.BorderThickness = new Thickness(0);
            c.MinHeight = c.MinWidth = 0;
            c.FocusVisualStyle = null;
            // L'œil d'un mot de passe garde sa place à droite.
            c.Padding = new Thickness(0, 0, c.Padding.Right > 20 ? c.Padding.Right : 0, 0);
            c.VerticalContentAlignment = VerticalAlignment.Top;
            if (c is TextBox tb) tb.TextChanged += (_, _) => Montrer();
            if (c is PasswordBox pb) pb.PasswordChanged += (_, _) => Montrer();
        }
        var couche = new Grid();
        couche.Children.Add(gris);
        couche.Children.Add(champ);
        // L'œil d'un mot de passe : la couleur de son CSS, sinon celle du champ ; celle du thème de Windows se perdrait sur le fond.
        var bouton = (champ as Panel)?.Children.OfType<Button>().FirstOrDefault();
        if (bouton is not null)
        {
            bouton.Template = OeilNu;
            bouton.MouseEnter += (_, _) => bouton.Opacity = 1;
            bouton.MouseLeave += (_, _) => bouton.Opacity = Palie();
        }
        double Palie() => Effet.SansSuivre(() => oeil?.Invoke().Opacite ?? 0.7);
        new Effet(() =>
        {
            var s = style();
            var z = ContexteSuivi.Z;
            var zt = z * EchelleTexteSuivie;
            if (bouton is not null)
            {
                bouton.Foreground = (oeil?.Invoke() ?? s).Pinceau;
                bouton.Opacity = Palie();
                (bouton.Width, bouton.Height, bouton.FontSize) = (32 * z, 28 * z, 16 * z);
            }
            var ligne = TexteDessine.HauteurDeLigne(s, zt);
            foreach (var c in saisies)
            {
                (c.Foreground, c.FontFamily, c.FontSize, c.FontWeight) = (s.Pinceau, s.Police.FontFamily, Math.Max(1, s.Taille * zt), s.Police.Weight);
                if (c is TextBox { AcceptsReturn: true }) { TextBlock.SetLineHeight(c, ligne); TextBlock.SetLineStackingStrategy(c, LineStackingStrategy.BlockLineHeight); }
                ${css?.selection ? `if (c is TextBoxBase choix)
                {
                    if (s.ChoisiFond is { } fond) { choix.SelectionBrush = new SolidColorBrush(fond); choix.SelectionOpacity = 1; }
                    if (s.ChoisiTexte is { } texte) choix.SelectionTextBrush = new SolidColorBrush(texte);
                }
                ` : ''}if (c is TextBoxBase t) t.CaretBrush = s.PinceauDeSaisie ?? s.Pinceau;
                if (c is PasswordBox p) p.CaretBrush = s.PinceauDeSaisie ?? s.Pinceau;
            }
            // « field-sizing: content » : la hauteur du texte, jusqu'à la plus grande que le CSS permet ; il défile au-delà.
            if (s.AuContenu && lignes > 1)
            {
                var (dedans, tour) = (s.Interieur(null, ContexteSuivi), (s.BordsEp[0] + s.BordsEp[2]) * z);
                (couche.Height, couche.MinHeight, couche.MaxHeight) = (double.NaN, ligne, s.HM?.En(null, ContexteSuivi) is { } haut ? Math.Max(ligne, haut - dedans[0] - dedans[2] - tour) : double.PositiveInfinity);
            }
            else couche.Height = ligne * lignes;
            gris.Allure = s.Teinter(s.Indice ?? Color.FromRgb(0x75, 0x75, 0x75), lignes == 1);
        });
        Montrer();
        var boite = Boite(style, Poser(couche, () => StyleDessine.Ligne));${css?.redimensionnable ? HAUTEUR_CS : ''}
        // Comme dans un navigateur : cliquer dans la boîte, même hors de la ligne de texte, y met le curseur.
        boite.Touchable = true;
        boite.MouseLeftButtonDown += (_, e) => { if (saisies.FirstOrDefault(c => c.IsVisible) is { IsKeyboardFocusWithin: false } c) { c.Focus(); e.Handled = true; } };
        return boite;
    }

    /// <summary>« champ heure » dans une page dessinée : la saisie « HH:MM », l'horloge et son popup dans la boîte du CSS.</summary>
    public static FrameworkElement Heure(Func<StyleDessine> style, FrameworkElement saisie, string? indice = null)
    {
        var champ = (ChoixHeureHumalis)saisie;
        champ.Saisie.Template = Nue(false);
        champ.Saisie.FocusVisualStyle = null;
        var gris = new TexteDessine { IsHitTestVisible = false, Texte = string.IsNullOrEmpty(indice) ? "HH:MM" : indice };
        void Montrer() => gris.Visibility = champ.Saisie.Text.Length == 0 ? Visibility.Visible : Visibility.Hidden;
        champ.Saisie.TextChanged += (_, _) => Montrer();
        var couche = new Grid();
        couche.Children.Add(gris);
        couche.Children.Add(champ);
        new Effet(() =>
        {
            var s = style();
            var z = ContexteSuivi.Z;
            var zt = z * EchelleTexteSuivie;
            var ligne = TexteDessine.HauteurDeLigne(s, zt);
            (champ.Saisie.Foreground, champ.Saisie.FontFamily, champ.Saisie.FontSize, champ.Saisie.FontWeight) = (s.Pinceau, s.Police.FontFamily, Math.Max(1, s.Taille * zt), s.Police.Weight);
            champ.Saisie.CaretBrush = s.PinceauDeSaisie ?? s.Pinceau;
            champ.BoutonEffacer.Foreground = s.Pinceau;
            champ.BoutonEffacer.FontSize = Math.Max(1, s.Taille * zt);
            if (champ.BoutonHorloge.Content is TextBlock icone)
            {
                icone.Foreground = s.Pinceau;
                icone.FontSize = Math.Max(10, 14 * z);
            }
            couche.Height = ligne;
            gris.Allure = s.Teinter(s.Indice ?? Color.FromRgb(0x75, 0x75, 0x75), true);
        });
        Montrer();
        var boite = Boite(style, Poser(couche, () => StyleDessine.Ligne));
        boite.Touchable = true;
        boite.MouseLeftButtonDown += (_, e) => { if (!champ.Saisie.IsKeyboardFocusWithin) { champ.Saisie.Focus(); e.Handled = true; } };
        champ.Menu.Opened += (_, _) =>
        {
            champ.Menu.PlacementTarget = boite;
            champ.Menu.VerticalOffset = 4;
        };
        boite.SizeChanged += (_, _) =>
        {
            if (!champ.Saisie.IsDescendantOf(boite)) return;
            var p = champ.Saisie.TranslatePoint(default, boite);
            champ.Saisie.FocusVisualStyle = CadreDuClavier(new Thickness(-p.X, -p.Y, p.X + champ.Saisie.ActualWidth - boite.ActualWidth, p.Y + champ.Saisie.ActualHeight - boite.ActualHeight), (style().Coins is { Length: > 0 } coins ? coins[0] : 0) * ContexteSuivi.Z, champ.Saisie.Foreground ?? Brushes.Black);
        };
        return boite;
    }

    /// <summary>Le &lt;label&gt; d'une case : cliquer son texte la coche, comme cliquer la case.</summary>
    public static BoiteDessinee Etiquette(Func<StyleDessine> style, params object?[] contenu)
    {
        var boite = Boite(style, contenu);
        boite.Touchable = true;
        boite.MouseLeftButtonUp += (_, e) =>
        {
            if (e.Handled || Bascule(boite) is not { IsEnabled: true } saisie) return;
            e.Handled = true;
            saisie.Focus();
            saisie.IsChecked = saisie.IsChecked != true;
        };
        return boite;
    }

    private static ToggleButton? Bascule(UIElement e) => e as ToggleButton ?? (e as Panel)?.Children.OfType<UIElement>().Select(Bascule).FirstOrDefault(b => b is not null);

    private static IEnumerable<Control> Trouver(FrameworkElement e) => e switch
    {
        TextBox or PasswordBox => new[] { (Control)e },
        Panel p => p.Children.OfType<FrameworkElement>().SelectMany(Trouver),
        _ => Array.Empty<Control>(),
    };

    private static readonly ControlTemplate OeilNu = (ControlTemplate)System.Windows.Markup.XamlReader.Parse(
        "<ControlTemplate xmlns=\"http://schemas.microsoft.com/winfx/2006/xaml/presentation\" TargetType=\"Button\"><Border Background=\"Transparent\"><ContentPresenter HorizontalAlignment=\"Center\" VerticalAlignment=\"Center\"/></Border></ControlTemplate>");

    private static ControlTemplate Nue(bool secret) => (ControlTemplate)System.Windows.Markup.XamlReader.Parse(
        "<ControlTemplate xmlns=\"http://schemas.microsoft.com/winfx/2006/xaml/presentation\" xmlns:x=\"http://schemas.microsoft.com/winfx/2006/xaml\" TargetType=\"" + (secret ? "PasswordBox" : "TextBoxBase") + "\"><ScrollViewer x:Name=\"PART_ContentHost\" Padding=\"{TemplateBinding Padding}\" VerticalScrollBarVisibility=\"Hidden\" HorizontalScrollBarVisibility=\"Hidden\" Focusable=\"False\"/></ControlTemplate>");

    private static readonly ControlTemplate ModeleCaseNue = (ControlTemplate)System.Windows.Markup.XamlReader.Parse(
        "<ControlTemplate xmlns=\"http://schemas.microsoft.com/winfx/2006/xaml/presentation\" TargetType=\"ToggleButton\"><Border Background=\"Transparent\"><ContentPresenter/></Border></ControlTemplate>");

    /// <summary>Une case dessinée par son CSS : cochée, elle prend la couleur « accent-color ».</summary>
    public static FrameworkElement Case(Func<StyleDessine> style, FrameworkElement saisie)
    {
        var champ = (ToggleButton)saisie;
        var dessin = new CaseTracee();
        champ.Template = ModeleCaseNue;
        champ.Content = dessin;
        champ.HorizontalAlignment = champ.HorizontalContentAlignment = HorizontalAlignment.Stretch;
        champ.VerticalAlignment = champ.VerticalContentAlignment = VerticalAlignment.Stretch;
        champ.Margin = champ.Padding = new Thickness(0);
        champ.MinHeight = champ.MinWidth = 0;
        new Effet(() => dessin.Regler(style(), champ.IsChecked == true, Apparence.Sombre));
        champ.Checked += (_, _) => dessin.Regler(null, true, Apparence.Sombre);
        champ.Unchecked += (_, _) => dessin.Regler(null, false, Apparence.Sombre);
        return Boite(style, Poser(champ, () => StyleDessine.Plein));
    }

    /// <summary>Une liste déroulante, nue dans la boîte que le CSS lui donne : la valeur choisie (ou l'indice), puis la flèche.</summary>
    public static FrameworkElement Liste(Func<StyleDessine> style, FrameworkElement saisie, string? indice = null)
    {
        var champ = (ComboBox)saisie;
        champ.Tag = indice ?? "";
        champ.Template = (ControlTemplate)System.Windows.Markup.XamlReader.Parse(
            "<ControlTemplate xmlns=\"http://schemas.microsoft.com/winfx/2006/xaml/presentation\" xmlns:x=\"http://schemas.microsoft.com/winfx/2006/xaml\" TargetType=\"ComboBox\"><Grid>"
            + "<ToggleButton Focusable=\"False\" ClickMode=\"Press\" HorizontalAlignment=\"Stretch\" VerticalAlignment=\"Stretch\" MinWidth=\"0\" MinHeight=\"0\" IsChecked=\"{Binding IsDropDownOpen, Mode=TwoWay, RelativeSource={RelativeSource TemplatedParent}}\"><ToggleButton.Template><ControlTemplate TargetType=\"ToggleButton\"><Border Background=\"Transparent\"/></ControlTemplate></ToggleButton.Template></ToggleButton>"
            + "<DockPanel IsHitTestVisible=\"False\"><TextBlock x:Name=\"Fleche\" DockPanel.Dock=\"Right\" Text=\"&#xE70D;\" FontFamily=\"Segoe Fluent Icons, Segoe MDL2 Assets\" FontSize=\"10\" Margin=\"8,0,0,0\" VerticalAlignment=\"Center\"/><Grid VerticalAlignment=\"Center\"><TextBlock x:Name=\"Indice\" Text=\"{TemplateBinding Tag}\" TextTrimming=\"CharacterEllipsis\" Visibility=\"Collapsed\"/><ContentPresenter Content=\"{TemplateBinding SelectionBoxItem}\" ContentTemplate=\"{TemplateBinding SelectionBoxItemTemplate}\"/></Grid></DockPanel>"
            + "<Popup x:Name=\"PART_Popup\" AllowsTransparency=\"True\" IsOpen=\"{TemplateBinding IsDropDownOpen}\" Placement=\"Bottom\" Focusable=\"False\"><Border Background=\"{DynamicResource {x:Static SystemColors.WindowBrushKey}}\" BorderBrush=\"{DynamicResource {x:Static SystemColors.ActiveBorderBrushKey}}\" BorderThickness=\"1\" CornerRadius=\"8\" Padding=\"4\" MinWidth=\"{TemplateBinding ActualWidth}\" MaxHeight=\"320\"><ScrollViewer VerticalScrollBarVisibility=\"Auto\"><ItemsPresenter/></ScrollViewer></Border></Popup></Grid><ControlTemplate.Triggers><Trigger Property=\"SelectedItem\" Value=\"{x:Null}\"><Setter TargetName=\"Indice\" Property=\"Visibility\" Value=\"Visible\"/></Trigger></ControlTemplate.Triggers></ControlTemplate>");
        champ.Loaded += (_, _) => { if (style().SansAllure && champ.Template.FindName("Fleche", champ) is UIElement fleche) fleche.Visibility = Visibility.Collapsed; };
        champ.MinWidth = champ.MinHeight = 0;
        champ.Padding = new Thickness(0);
        champ.HorizontalAlignment = HorizontalAlignment.Stretch;
        new Effet(() =>
        {
            var s = style();
            champ.Foreground = s.Pinceau; champ.FontFamily = s.Police.FontFamily; champ.FontSize = Math.Max(1, s.Taille * ContexteSuivi.Z * EchelleTexteSuivie); champ.FontWeight = s.Police.Weight;
        });
        var boite = Boite(style, Poser(champ, () => StyleDessine.Plein));
        // Comme dans un navigateur : toute la boîte ouvre la liste, pas seulement sa ligne de texte.
        boite.Touchable = true;
        boite.MouseLeftButtonDown += (_, e) => { if (!champ.IsEnabled) return; e.Handled = true; champ.Focus(); champ.IsDropDownOpen = true; };
        // Le menu s'ouvre sous la boîte entière, à sa largeur ; le cadre du clavier l'entoure aussi.
        champ.DropDownOpened += (_, _) =>
        {
            if (champ.Template.FindName("PART_Popup", champ) is not Popup menu) return;
            menu.PlacementTarget = boite;
            menu.VerticalOffset = 4;
            if (menu.Child is not Border dedans) return;
            dedans.MinWidth = boite.ActualWidth;
            if (SystemParameters.HighContrast) return;
            var s = Effet.SansSuivre(style);
            dedans.Background = StyleDessine.Geler(new SolidColorBrush(FondDesChoix(s)));
            // Son contour est celui de la liste ; sans bord, un trait discret, tiré de son texte.
            var trait = s.BordsC.FirstOrDefault(c => c.A > 0);
            dedans.BorderBrush = StyleDessine.Geler(new SolidColorBrush(trait.A > 0 ? trait : Color.FromArgb(0x33, s.Encre.R, s.Encre.G, s.Encre.B)));
        };
        // Les lignes du système suivent le thème de l'application : sur un fond contraire, elles prennent l'écriture du CSS, pour rester lisibles.
        new Effet(() => champ.ItemContainerStyle = style() is { } s && ((s.ChoixListe ?? s.ChoixCoche) is not null || EstSombre(FondDesChoix(s)) != Apparence.Sombre) ? StyleDesChoix(s, ContexteSuivi.Z * EchelleTexteSuivie) : null);
        boite.SizeChanged += (_, _) =>
        {
            if (!champ.IsDescendantOf(boite)) return;
            var p = champ.TranslatePoint(default, boite);
            champ.FocusVisualStyle = CadreDuClavier(new Thickness(-p.X, -p.Y, p.X + champ.ActualWidth - boite.ActualWidth, p.Y + champ.ActualHeight - boite.ActualHeight), (style().Coins is { Length: > 0 } coins ? coins[0] : 0) * ContexteSuivi.Z, champ.Foreground);
        };
        return boite;
    }

    /// <summary>
    /// Le fond d'une liste ouverte, comme dans un navigateur : celui de « option », sinon celui de la liste elle-même. Une liste transparente
    /// prend celui des questions, puis celui du thème : jamais le blanc de Windows dans une application sombre.
    /// </summary>
    private static Color FondDesChoix(StyleDessine s)
    {
        if (s.ChoixListe is { } option && FondUni(option) is { A: 255 } dit) return dit;
        if (FondUni(s) is { A: 255 } sien) return sien;
        if (Systeme?.Invoke("question") is { } question && FondUni(question) is { A: 255 } boite) return boite;
        return Apparence.Sombre ? Color.FromRgb(0x2B, 0x2B, 0x2B) : Colors.White;
    }
    private static bool EstSombre(Color c) => (0.299 * c.R + 0.587 * c.G + 0.114 * c.B) < 128;
    private static Color? FondUni(StyleDessine s) { foreach (var f in s.Fonds) if (f.C is { } c) return c; return null; }

    /// <summary>Les lignes d'une liste ouverte : « option », sous la souris la couleur du système, et « option:checked » pour le choix en cours.</summary>
    private static Style StyleDesChoix(StyleDessine liste, double echelle)
    {
        var ligne = new FrameworkElementFactory(typeof(Border));
        ligne.SetValue(Border.BackgroundProperty, new TemplateBindingExtension(Control.BackgroundProperty));
        ligne.SetValue(Border.PaddingProperty, new TemplateBindingExtension(Control.PaddingProperty));
        ligne.AppendChild(new FrameworkElementFactory(typeof(ContentPresenter)));
        var modele = new Style(typeof(ComboBoxItem));
        IEnumerable<Setter> Ecriture(StyleDessine s)
        {
            if (FondUni(s) is { } fond) yield return new Setter(Control.BackgroundProperty, StyleDessine.Geler(new SolidColorBrush(fond)));
            yield return new Setter(Control.ForegroundProperty, s.Pinceau);
            yield return new Setter(Control.FontFamilyProperty, s.Police.FontFamily);
            yield return new Setter(Control.FontWeightProperty, s.Police.Weight);
            yield return new Setter(Control.FontStyleProperty, s.Police.Style);
            yield return new Setter(Control.FontSizeProperty, Math.Max(1, s.Taille * echelle));
        }
        modele.Setters.Add(new Setter(Control.TemplateProperty, new ControlTemplate(typeof(ComboBoxItem)) { VisualTree = ligne }));
        modele.Setters.Add(new Setter(Control.PaddingProperty, new Thickness(8, 6, 8, 6)));
        foreach (var r in Ecriture(liste.ChoixListe ?? liste)) if (liste.ChoixListe is not null || r.Property != Control.BackgroundProperty) modele.Setters.Add(r);
        var survol = new Trigger { Property = ComboBoxItem.IsHighlightedProperty, Value = true };
        survol.Setters.Add(new Setter(Control.BackgroundProperty, SystemColors.HighlightBrush));
        survol.Setters.Add(new Setter(Control.ForegroundProperty, SystemColors.HighlightTextBrush));
        modele.Triggers.Add(survol);
        if (liste.ChoixCoche is { } coche)
        {
            var choisi = new Trigger { Property = Selector.IsSelectedProperty, Value = true };
            foreach (var r in Ecriture(coche)) choisi.Setters.Add(r);
            modele.Triggers.Add(choisi);
        }
        return modele;
    }

    private static Style CadreDuClavier(Thickness autour, double rayon, Brush trait)
    {
        var cadre = new FrameworkElementFactory(typeof(Border));
        cadre.SetValue(FrameworkElement.MarginProperty, autour);
        cadre.SetValue(Border.BorderThicknessProperty, new Thickness(2));
        cadre.SetValue(Border.BorderBrushProperty, trait);
        cadre.SetValue(Border.CornerRadiusProperty, new CornerRadius(rayon));
        cadre.SetValue(UIElement.IsHitTestVisibleProperty, false);
        return new Style { Setters = { new Setter(Control.TemplateProperty, new ControlTemplate { VisualTree = cadre }) } };
    }

    /// <summary>« progress[value="3"] » : le style de cette valeur, sinon celui de la jauge.</summary>
    public static Func<StyleDessine> StyleParValeur(Func<StyleDessine> style, Func<double> valeur, params (double valeur, Func<StyleDessine> style)[] cas) => () =>
    {
        var v = valeur();
        foreach (var c in cas) if (c.valeur == v) return c.style();
        return style();
    };

    /// <summary>Une jauge : la part faite, dans la couleur que le CSS lui donne, sur le fond que le CSS lui donne.</summary>
    public static FrameworkElement Jauge(Func<StyleDessine> style, Func<double> valeur, Func<double> maximum, Func<string> nom)
    {
        var barre = new ProgressBar { MinWidth = 0, MinHeight = 0, BorderThickness = new Thickness(0), Template = jauge };
        new Effet(() => AutomationProperties.SetName(barre, nom()));
        new Effet(() => barre.Foreground = (style().Valeur ?? style().Accent) is { } c ? StyleDessine.Geler(new SolidColorBrush(c)) : Apparence.Accent);
        new Effet(() =>
        {
            var m = maximum();
            (barre.Maximum, barre.Value) = m > 0 && double.IsFinite(m) ? (m, Math.Clamp(valeur(), 0, m)) : (1, 0);
        });
        return Boite(style, Poser(barre, () => StyleDessine.Plein));
    }
    private static readonly ControlTemplate jauge = (ControlTemplate)System.Windows.Markup.XamlReader.Parse(
        "<ControlTemplate xmlns=\"http://schemas.microsoft.com/winfx/2006/xaml/presentation\" xmlns:x=\"http://schemas.microsoft.com/winfx/2006/xaml\" TargetType=\"ProgressBar\"><Grid><Border x:Name=\"PART_Track\"/><Border x:Name=\"PART_Indicator\" HorizontalAlignment=\"Left\" Background=\"{TemplateBinding Foreground}\" CornerRadius=\"3\"/></Grid></ControlTemplate>");

    /// <summary>« compteur places avec minimum 1 et maximum 10 » : moins, la valeur, plus.</summary>
    public static FrameworkElement Compteur(Func<StyleDessine> style, Func<StyleDessine> moins, Func<StyleDessine> nombre, Func<StyleDessine> plus, Signal valeur, double minimum, double maximum, Func<string> nom, string id) => Nommer(Boite(style,
        Bouton(moins, () => "Diminuer : " + nom(), () => UI.Pas(valeur, -1, minimum, maximum), id + "-moins", new object?[] { Texte(moins, () => "−") }, () => V.N(valeur.Lire()) <= minimum),
        Boite(nombre, Texte(nombre, () => V.Nombre(valeur.Lire()), id + "-valeur")),
        Bouton(plus, () => "Augmenter : " + nom(), () => UI.Pas(valeur, 1, minimum, maximum), id + "-plus", new object?[] { Texte(plus, () => "+") }, () => V.N(valeur.Lire()) >= maximum)), id);

    /// <summary>« chargement » : l'anneau du site, un quart coloré qui tourne, puis son texte. Il ne tourne pas si Windows arrête les animations.</summary>
    public static FrameworkElement Chargement(Func<StyleDessine> style, Func<string> nom, bool ecrit)
    {
        var anneau = new AnneauTrace(style);
        var boite = ecrit ? Boite(style, anneau, Texte(style, nom)) : Boite(style, anneau);
        new Effet(() => AutomationProperties.SetName(boite, nom()));
        return boite;
    }

    private static ContextMenu Options((Func<string> texte, Func<Task>? action)[] options)
    {
        var menu = new ContextMenu();
        foreach (var (texte, action) in options)
        {
            var o = new MenuItem();
            new Effet(() => o.Header = texte());
            o.Click += (_, _) => UI.Lancer(action);
            menu.Items.Add(o);
        }
        return menu;
    }
    /// <summary>« menu d'options » après un bouton sans action : le clic l'ouvre, sous le bouton.</summary>
    public static T Menu<T>(T element, params (Func<string>, Func<Task>?)[] options) where T : FrameworkElement
    {
        var menu = Options(options);
        element.ContextMenu = menu;
        if (element is ButtonBase b) b.Click += (_, e) => { e.Handled = true; menu.PlacementTarget = element; menu.Placement = PlacementMode.Bottom; menu.IsOpen = true; };
        return element;
    }
    /// <summary>« menu d'options » après un élément qui agit déjà : au clic droit, ou avec la touche du menu.</summary>
    public static T MenuDroit<T>(T element, params (Func<string>, Func<Task>?)[] options) where T : FrameworkElement { element.ContextMenu = Options(options); return element; }

    // ─── Les messages et la question oui ou non, comme le site les dessine ───

    /// <summary>Le style de chaque partie ; null dans une application sans page dessinée.</summary>
    public static Func<string, StyleDessine>? Systeme;
    private static readonly FragmentDessin messages = new();
    private static readonly List<BoiteDessinee> montres = new();
    private static BoiteDessinee? couche;
    /// <summary>Ce qui se pose par-dessus toutes les pages.</summary>
    internal static FrameworkElement Couche => couche ??= new BoiteDessinee(() => StyleDessine.Racine, new object?[] { Boite(() => Systeme!("messages"), messages) });

    ${css?.voiles ? VOILE_CS : ''}internal static void Message(string texte, string genre, double millisecondes, bool persistant, string? libelle, Func<Task>? action)
    {
        StyleDessine S(string partie) => Systeme!($"message-{genre}{partie}");
        BoiteDessinee? ici = null;
        void Retirer() { if (ici is null || !montres.Remove(ici)) return; if (libelle is null) Messages.Oublie(texte, genre); messages.Remplacer(montres.ToArray()); }
        ici = Boite(() => S(""), Boite(() => S("-avant")), Texte(() => S("-texte"), () => texte),
            libelle is not null && action is not null ? Bouton(() => S("${css?.actionMessage ? '-action' : '-texte'}"), () => libelle, () => { Retirer(); return action(); }, null, new object?[] { Texte(() => S("${css?.actionMessage ? '-action' : '-texte'}"), () => libelle) }) : null,
            Bouton(() => S("-fermer"), () => "Fermer le message", () => { Retirer(); return Task.CompletedTask; }, null, new object?[] { Texte(() => S("-fermer"), () => "×") }));
        AutomationProperties.SetLiveSetting(ici, genre == "erreur" ? AutomationLiveSetting.Assertive : AutomationLiveSetting.Polite);
        AutomationProperties.SetName(ici, texte);
        montres.Add(ici);
        messages.Remplacer(montres.ToArray());
        var minuterie = persistant ? null : new System.Windows.Threading.DispatcherTimer { Interval = TimeSpan.FromMilliseconds(millisecondes) };
        if (libelle is null) Messages.Montre(texte, genre, minuterie, Retirer);
        if (minuterie is null) return;
        minuterie.Tick += (_, _) => { minuterie.Stop(); Retirer(); };
        minuterie.Start();
    }

    internal static Task<bool> Question(string question, string oui, string non)
    {
        var fin = new TaskCompletionSource<bool>();
        var hote = FenetrePrincipale.Courante!.Couche;
        var avant = Keyboard.FocusedElement;
        var voile = new Border { Background = StyleDessine.Geler(new SolidColorBrush(Color.FromArgb(0x73, 0, 0, 0))) };
        void Repondre(bool r) { if (!fin.TrySetResult(r)) return; hote.Children.Remove(voile); avant?.Focus(); }
        BoutonDessine Choix(string partie, string texte, bool r) => Bouton(() => Systeme!(partie), () => texte, () => { Repondre(r); return Task.CompletedTask; }, null, new object?[] { Texte(() => Systeme!(partie), () => texte) });
        // Au milieu de l'écran, à la taille que son CSS lui donne ; « top » et « left » n'y servent pas.
        static StyleDessine Posee(StyleDessine d) { var s = d.Copie(); s.Ab = s.Fx = false; s.To = s.Ri = s.Bo = s.Le = s.Tx = s.Ty = null; s.Ma = null; return s; }
        var refuser = Choix("question-non", non, false);
        var boite = BoiteAjustee(() => Systeme!("question"), Posee, Boite(() => Systeme!("question-texte"), Texte(() => Systeme!("question-texte"), () => question)), Boite(() => Systeme!("question-boutons"), refuser, Choix("question-oui", oui, true)));
        AutomationProperties.SetName(boite, question);
        KeyboardNavigation.SetTabNavigation(boite, KeyboardNavigationMode.Cycle);
        ${css?.voiles ? `voile.Background = Brushes.Transparent;
        var couches = VoileDessine(() => Systeme!("question-voile"));
        couches.Children.Add(new BoiteDessinee(() => milieu, new object?[] { boite }));
        voile.Child = couches;` : 'voile.Child = new BoiteDessinee(() => milieu, new object?[] { boite });'}
        voile.MouseLeftButtonDown += (_, e) => { if (e.OriginalSource == voile) Repondre(false); };
        voile.PreviewKeyDown += (_, e) => { if (e.Key == Key.Escape) { e.Handled = true; Repondre(false); } };
        hote.Children.Add(voile);
        refuser.Loaded += (_, _) => refuser.Focus();
        return fin.Task;
    }
    private static readonly StyleDessine milieu = StyleDessine.Lire("{\"d\":\"flex\",\"ai\":\"c\",\"jc\":\"c\",\"la\":{\"w\":100},\"ha\":{\"v\":100}}");

    /// <summary>
    /// « fenetre "…" : » dans une page dessinée : le &lt;dialog&gt; du site. Sa boîte se pose au milieu, ou contre le bord que son CSS
    /// choisit (« inset: auto auto 82px 14px ») ; derrière elle, le voile (« ::backdrop »). Échap et un clic à côté la ferment.
    /// </summary>
    public static FrameworkElement Fenetre(Signal ouverte, Func<string> titre, Func<string>? description, bool obligatoire, Func<StyleDessine> boite, Func<string, StyleDessine> partie, Func<object?[]> contenu, EtatDessin? etat = null)
    {
        Border? posee = null;
        IInputElement? avant = null;
        void Fermer() => ouverte.Ecrire(false);
        void Retirer()
        {
            if (posee is null) return;
            FenetrePrincipale.Courante?.Couche.Children.Remove(posee);
            posee = null;
            avant?.Focus();
        }
        new Effet(() =>
        {
            var montree = V.B(ouverte.Lire());
            if (montree && posee is null)
            {
                avant = Keyboard.FocusedElement;
                posee = Effet.SansSuivre(Construire);
                FenetrePrincipale.Courante?.Couche.Children.Add(posee);
            }
            else if (!montree) Retirer();
        });
        Effet.Attacher(new FenetrePosee(Retirer, Fermer));
        return Poser(new Border(), () => StyleDessine.Absent);

        Border Construire()
        {
            var dedans = new List<object?> { Boite(() => partie("titre"), Texte(() => partie("titre"), titre, null, 2)) };
            if (description is not null) dedans.Add(Boite(() => partie("description"), Texte(() => partie("description"), description)));
            dedans.AddRange(contenu());
            if (!obligatoire) dedans.Add(Bouton(() => partie("fermer"), () => "Fermer", () => { Fermer(); return Task.CompletedTask; }, null, new object?[] { Texte(() => partie("fermer"), () => "×") }));
            // Ses bords et ses marges la placent dans l'écran (Coin) ; la boîte elle-même garde sa taille et son dessin.
            var nomme = Effet.SansSuivre(() => boite().Ancre);
            var contre = new Signal(nomme is null ? null : AncresDuCss.Cadre(nomme, FenetrePrincipale.Courante?.Couche));
            Rect? Contre() => contre.Lire() as Rect?;
            StyleDessine Seule(StyleDessine d)
            {
                var s = d.Copie();
                s.Ab = s.Fx = false; s.To = s.Ri = s.Bo = s.Le = null; s.Ma = null;
                // « width: anchor-size(width) » : à la largeur du bouton.
                if (d.TaillesDAncre is { } dits)
                {
                    var la = Contre();
                    MesureDessin? Plus(string champ, MesureDessin? m) => !dits.TryGetValue(champ, out var dit) ? m : la is { } c ? new MesureDessin { P = (m?.P ?? 0) + (dit == "l" ? c.Width : c.Height) / ContexteSuivi.Z } : null;
                    (s.La, s.Ha, s.Lm, s.Hm) = (Plus("la", s.La), Plus("ha", s.Ha), Plus("lm", s.Lm), Plus("hm", s.Hm));
                }
                return s;
            }
            var carte = BoiteAjustee(boite, Seule, Boite(() => partie("contenu"), dedans.ToArray()));
            etat?.Suivre(carte);
            new Effet(() => AutomationProperties.SetName(carte, titre()));
            if (description is not null) new Effet(() => AutomationProperties.SetHelpText(carte, description()));
            KeyboardNavigation.SetTabNavigation(carte, KeyboardNavigationMode.Cycle);
            // La taille du menu une fois posé : elle dit s'il tient de ce côté du bouton.
            var pose = new Signal(null);
            if (nomme is not null) carte.SizeChanged += (_, e) => pose.Ecrire(e.NewSize);
            ${css?.voiles ? 'var pile = VoileDessine(() => Couvrir(partie("voile")));' : `var fond = new BoiteDessinee(() => Couvrir(partie("voile")), Array.Empty<object?>()) { IsHitTestVisible = false };
            var pile = new Grid();
            pile.Children.Add(fond);`}
            // Plus haute que l'écran (un petit portable, un grand texte), elle défile, comme sur le site.
            pile.Children.Add(new ZoneDefilanteHumalis(false) { Content = new BoiteDessinee(() => Coin(boite(), Contre(), pose.Lire() as Size?), new object?[] { carte }), Focusable = false });
            var voile = new Border { Background = Brushes.Transparent, Child = pile };
            // « position-anchor » : la fenêtre suit l'élément nommé, qui bouge avec la page ou la taille de la fenêtre.
            if (nomme is not null)
            {
                void Suivre(object? _, EventArgs e) { var la = AncresDuCss.Cadre(nomme, FenetrePrincipale.Courante?.Couche); if (!Equals(la, contre.Valeur)) contre.Ecrire(la); }
                voile.Loaded += (_, _) => voile.LayoutUpdated += Suivre;
                voile.Unloaded += (_, _) => voile.LayoutUpdated -= Suivre;
            }
            if (!obligatoire)
            {
                voile.MouseLeftButtonDown += (_, e) => { if (e.OriginalSource == voile) Fermer(); };
                voile.PreviewKeyDown += (_, e) => { if (e.Key == Key.Escape) { e.Handled = true; Fermer(); } };
            }
            // Le clavier entre dans la fenêtre : son premier champ ou son premier bouton.
            carte.Loaded += (_, _) => carte.MoveFocus(new TraversalRequest(FocusNavigationDirection.First));
            return voile;
        }
        static StyleDessine Couvrir(StyleDessine s)
        {
            var t = s.Copie();
            (t.D, t.La, t.Ha, t.Ma, t.Pa) = ("block", new MesureDessin { W = 100 }, new MesureDessin { V = 100 }, null, null);
            if (t.Fonds.Length == 0) t.Fonds = new[] { new FondDessin(Color.FromArgb(0x73, 0, 0, 0), 0, null, null, null, null) };
            return t;
        }
        // Le début d'un menu long de « taille » dans une place de « toute » points ; sans place de ce côté-ci du bouton, il passe de l'autre, avec le même écart.
        static double DansLEcran(double debut, double taille, double toute, double marge, (double Haut, double Bas)? contre)
        {
            bool Tient(double d) => d >= marge && d + taille <= toute - marge;
            if (Tient(debut)) return debut;
            if (contre is { } b && Tient(b.Haut + b.Bas - debut - taille)) return b.Haut + b.Bas - debut - taille;
            return Math.Max(marge, Math.Min(debut, toute - marge - taille));
        }
        // Une marge « auto » laisse la place libre de son côté ; un bord seul tient la fenêtre contre lui.
        static StyleDessine Coin(StyleDessine s, Rect? contre, Size? pose)
        {
            var x = ContexteSuivi;
            // Où commence un bord mesuré sur l'élément nommé ; rien : il n'est pas à l'écran.
            double? Depart(int i) => s.PartsDAncre?[i] is not { } part ? 0 : contre is not { } c ? null : i switch
            {
                0 => c.Top + part * c.Height, 2 => x.VueH - c.Top - part * c.Height, 1 => x.VueL - c.Left - part * c.Width, _ => c.Left + part * c.Width,
            };
            double? Au(MesureDessin? bord, int i, double taille) => s.Ma is { } m && m[i] is null ? null : Depart(i) is { } d && bord?.En(taille, x) is { } v ? d + v + (s.Ma?[i]?.En(x.VueL, x) ?? 0) : null;
            double? gauche = Au(s.Le, 3, x.VueL), droite = Au(s.Ri, 1, x.VueL), haut = Au(s.To, 0, x.VueH), bas = Au(s.Bo, 2, x.VueH);
            // Contre un bouton, le menu reste dans l'écran : de l'autre côté du bouton s'il n'y tient pas, sinon contre le bord.
            if (s.PartsDAncre is not null && contre is { } bouton && pose is { } p0 && (gauche ?? droite) is not null && (haut ?? bas) is not null)
            {
                var y = DansLEcran(haut ?? x.VueH - bas!.Value - p0.Height, p0.Height, x.VueH, 8 * x.Z, (bouton.Top, bouton.Bottom));
                var c0 = DansLEcran(gauche ?? x.VueL - droite!.Value - p0.Width, p0.Width, x.VueL, 8 * x.Z, null);
                return new StyleDessine { D = "flex", Jc = "s", Ai = "s", La = new MesureDessin { C = 100 }, Hm = new MesureDessin { V = 100 }, Pa = new[] { y / x.Z, 0, 0, c0 / x.Z } };
            }
            string Ou(double? debut, double? fin) => debut is not null && fin is null ? "s" : fin is not null && debut is null ? "e" : "c";
            var (h, v) = (Ou(gauche, droite), Ou(haut, bas));
            return new StyleDessine
            {
                D = "flex", Jc = h, Ai = v, La = new MesureDessin { C = 100 }, Hm = new MesureDessin { V = 100 },
                // Au milieu, une marge : ses bords restent visibles quand elle défile.
                Pa = new[] { v == "s" ? haut!.Value : v == "c" ? 12 * x.Z : 0, h == "e" ? droite!.Value : 0, v == "e" ? bas!.Value : v == "c" ? 12 * x.Z : 0, h == "s" ? gauche!.Value : 0 }.Select(p => p / x.Z).ToArray(),
            };
        }
    }

    /// <summary>« avec interrupteur » : la glissière de Windows, à la place et à la couleur d'accent que le CSS lui donne.</summary>
    public static FrameworkElement Interrupteur(Func<StyleDessine> style, FrameworkElement saisie)
    {
        var champ = (ToggleButton)saisie;
        var dessin = new GlissiereTracee();
        champ.Template = ModeleCaseNue;
        champ.Content = dessin;
        champ.HorizontalAlignment = champ.HorizontalContentAlignment = HorizontalAlignment.Stretch;
        champ.VerticalAlignment = champ.VerticalContentAlignment = VerticalAlignment.Stretch;
        champ.Margin = champ.Padding = new Thickness(0);
        champ.MinHeight = champ.MinWidth = 0;
        new Effet(() =>
        {
            var s = style();
            var sombre = Apparence.Sombre;
            dessin.Visibility = s.SansAllure && !s.Systeme && s.Fonds.Length > 0 ? Visibility.Hidden : Visibility.Visible;
            dessin.Regler(s, champ.IsChecked == true, sombre);
        });
        champ.Checked += (_, _) => dessin.Regler(null, true, Apparence.Sombre);
        champ.Unchecked += (_, _) => dessin.Regler(null, false, Apparence.Sombre);
        return Boite(style, Poser(champ, () => StyleDessine.Plein));
    }

    // ─── Mesurer ───

    internal static TailleDessin Mesurer(UIElement e, double? l, double? h)
    {
        if (e is BoiteDessinee b) return b.MesurerExact(l, h);
        if (e is IPorteBoite { Boite: var dedans }) return dedans.MesurerExact(l, h);
        e.Measure(new Size(Math.Max(0, l ?? double.PositiveInfinity), Math.Max(0, h ?? double.PositiveInfinity)));
        // Un élément à qui le CSS donne une place la prend ; les autres gardent la taille de leur contenu.
        var placee = StyleDe(e) is { Ix: false };
        return new TailleDessin(placee && l is { } a ? a : e.DesiredSize.Width, placee && h is { } c ? c : e.DesiredSize.Height);
    }

    internal static double Minimum(UIElement e, bool hauteur, double? l)
    {
        if (e is BoiteDessinee b) return b.Minimum(hauteur, l);
        if (e is IPorteBoite { Boite: var dedans }) return dedans.Minimum(hauteur, l);
        if (e is TexteDessine t && !hauteur) return t.PlusLongMot;
        return hauteur ? Mesurer(e, l, null).H : e is System.Windows.Controls.Image or System.Windows.Controls.Primitives.TextBoxBase or PasswordBox or Grid or IDessinEtirable ? 0 : Mesurer(e, null, null).L;
    }

    internal static double Base(UIElement e, double? l, double? h) => e switch
    {
        TexteDessine t => t.LigneDeBase,
        BoiteDessinee b => b.LigneDeBase(l, h),
        IPorteBoite { Boite: var dedans } => dedans.LigneDeBase(l, h),
        _ => Mesurer(e, l, h).H,
    };
}

/// <summary>« anchor-name » : les éléments contre lesquels une fenêtre se pose.</summary>
internal static class AncresDuCss
{
    private static readonly Dictionary<string, List<WeakReference<FrameworkElement>>> nommes = new();
    internal static void Nommer(FrameworkElement e, string? nom)
    {
        foreach (var l in nommes.Values) l.RemoveAll(r => !r.TryGetTarget(out var la) || la == e);
        if (nom is not null) { if (!nommes.TryGetValue(nom, out var liste)) nommes[nom] = liste = new(); liste.Add(new(e)); }
    }
    /// <summary>La place, dans l'écran, du dernier élément de ce nom qui se voit ; rien s'il n'y en a pas.</summary>
    internal static Rect? Cadre(string nom, Visual? ecran)
    {
        if (ecran is null || !nommes.TryGetValue(nom, out var liste)) return null;
        for (var i = liste.Count - 1; i >= 0; i--)
            if (liste[i].TryGetTarget(out var e) && e.IsVisible && PresentationSource.FromVisual(e) is { } source && source == PresentationSource.FromVisual(ecran))
                return e.TransformToVisual(ecran).TransformBounds(new Rect(e.RenderSize));
        return null;
    }
}

/// <summary>« scroll-snap-align » : une rangée qui défile s'ouvre sur l'élément accroché, puis suit celui qui le devient ; entre les deux, la personne défile librement.</summary>
public sealed class AccrocheDessin(ScrollViewer zone, BoiteDessinee contenu)
{
    private List<UIElement>? choisis;
    private double posee;

    /// <summary>Où la rangée se met pour montrer l'élément accroché ; de plusieurs, le plus proche de la place actuelle.</summary>
    public static double? PlaceAccrochee(IEnumerable<(double X, double L, string Par)> elements, double vue, double tout, double ici) => elements
        .Select(e => (double?)Math.Clamp(e.Par switch { "c" => e.X + e.L / 2 - vue / 2, "e" => e.X + e.L - vue, _ => e.X }, 0, Math.Max(0, tout - vue))).MinBy(v => Math.Abs(v!.Value - ici));

    internal void Suivre() => zone.LayoutUpdated += (_, _) =>
    {
        if (!zone.IsVisible || zone.ViewportWidth <= 0 || zone.ScrollableWidth <= 0) return;
        var elements = Accroches(contenu).ToList();
        if (elements.Count == 0) return;
        var autre = choisis is null || !choisis.SequenceEqual(elements);
        // Ailleurs que là où elle a été mise : la personne l'a fait défiler.
        if (!autre && Math.Abs(zone.HorizontalOffset - posee) > 2) return;
        var ou = PlaceAccrochee(elements.Select(e => (e.TransformToAncestor(contenu).Transform(default).X, e.RenderSize.Width, Dessin.StyleDe(e)!.AccrochePar!)), zone.ViewportWidth, zone.ExtentWidth, zone.HorizontalOffset);
        if (ou is not { } place || !autre && Math.Abs(place - posee) < 0.5) return;
        (posee, choisis) = (place, elements);
        zone.ScrollToHorizontalOffset(place);
    };

    private static IEnumerable<UIElement> Accroches(DependencyObject d)
    {
        for (var i = 0; i < VisualTreeHelper.GetChildrenCount(d); i++)
        {
            var e = VisualTreeHelper.GetChild(d, i);
            if (e is UIElement { IsVisible: true } u && Dessin.StyleDe(u)?.AccrochePar is not null) yield return u;
            else foreach (var dedans in Accroches(e)) yield return dedans;
        }
    }
}

/// <summary>Une boîte CSS : elle place ses enfants comme un navigateur, et peint son fond, ses bords et ses ombres.</summary>
public sealed class BoiteDessinee : Panel, IElementDessin
{
    private sealed class Enfant(UIElement e) : IElementDessin
    {
        public StyleDessine? Style => Dessin.StyleDe(e);
        public TailleDessin Mesurer(double? l, double? h) => Dessin.Mesurer(e, l, h);
        public double LigneDeBase(double? l, double? h) => Dessin.Base(e, l, h);
        public double Minimum(bool hauteur, double? l) => Dessin.Minimum(e, hauteur, l);
        public void Contenir(double? largeur) => (e as BoiteDessinee ?? (e as IPorteBoite)?.Boite)?.Contenir(largeur);
        public bool Remplace => e is BoiteDessinee { Photo: not null };
        private BoiteDessinee? Rangee => e as BoiteDessinee ?? (e as IPorteBoite)?.Boite;
        public IReadOnlyList<IElementDessin> Cellules => Rangee is { } b ? b.Children.Cast<UIElement>().Select(c => (IElementDessin)new Enfant(c)).ToList() : Array.Empty<IElementDessin>();
        public void PoserColonnes(ColonnesDessin? colonnes) => Rangee?.PoserColonnes(colonnes);
    }

    /// <summary>« cursor » : le curseur de Windows qui lui correspond.</summary>
    private static Cursor CurseurDuCss(string nom) => nom switch
    {
        "pointer" => Cursors.Hand, "text" => Cursors.IBeam, "not-allowed" or "no-drop" => Cursors.No, "grab" or "grabbing" => Cursors.Hand,
        "move" or "all-scroll" => Cursors.SizeAll, "ew-resize" or "col-resize" or "e-resize" or "w-resize" => Cursors.SizeWE,
        "ns-resize" or "row-resize" or "n-resize" or "s-resize" => Cursors.SizeNS, "crosshair" => Cursors.Cross, "help" => Cursors.Help,
        "wait" => Cursors.Wait, "progress" => Cursors.AppStarting, _ => Cursors.Arrow,
    };
    private bool cursee;
    private readonly object?[] contenu;
    private readonly PageDessinee? page = PageDessinee.EnCours;
    private readonly HashSet<FragmentDessin> suivis = new();
    private readonly List<UIElement> fixes = new();
    private readonly bool depuisLeBas;
    private readonly string? menu;
    private readonly FilHumalis? fil;
    private readonly Dictionary<(double?, double?), TailleDessin> memoire = new();
    private StyleDessine style = StyleDessine.Racine;
    private PlacesDessin? places;
    private ZoneDefilanteHumalis? zone;
    private BoiteDessinee? deroule;
    private CadreDessin? impose;

    /// <summary>Le nombre de mesures en cours : ce qu'elles changent ne redemande pas une mise en page.</summary>
    private static int enMesure;

    /// <summary>La boîte reçoit les clics, même là où elle n'a rien de peint.</summary>
    public bool Touchable { get; set; }
    /// <summary>« largeur reglable » : ce que son bord doit savoir de la mise en page.</summary>
    public ReglageHumalis? Reglage { get; set; }
    /// <summary>Son contenu suit ses coins arrondis (une image).</summary>
    public bool CoupeSonContenu { get; init; }
    /// <summary>L'image que la boîte montre : elle lui donne sa taille.</summary>
    public ImageHumalis? Photo { get; init; }
    bool IElementDessin.Remplace => Photo is not null;

    StyleDessine? IElementDessin.Style => style;
    TailleDessin IElementDessin.Mesurer(double? l, double? h) => MesurerExact(l, h);
    internal Func<StyleDessine> StyleSuivi { get; }

    public BoiteDessinee(Func<StyleDessine> style, object?[] contenu, bool depuisLeBas = false, FilHumalis? fil = null, string? menu = null, Func<StyleDessine, StyleDessine>? apres = null)
    {
        ${css?.ornementsControles ? `if (Effet.SansSuivre(() => style().OrnementsDuControle) != null)
        {
            var avant = Dessin.Ornement(() => style().OrnementsDuControle?[0] ?? StyleDessine.Absent);
            var apresControle = Dessin.Ornement(() => style().OrnementsDuControle?[1] ?? StyleDessine.Absent);
            contenu = [avant, .. contenu, apresControle];
        }
        ` : ''}(this.contenu, this.depuisLeBas, this.fil, this.menu) = (contenu, depuisLeBas, fil, menu);
        StyleSuivi = Dessin.Animer(this, style, apres);
        SnapsToDevicePixels = true;
        new Effet(() =>
        {
            var s = StyleSuivi();
            if (ReferenceEquals(s, this.style)) return;
            var defilait = this.style.Defile || this.style.DefileCote;
            this.style = s;
            AncresDuCss.Nommer(this, s.NomDAncre);
            if (s.Curseur is { } curseur) Cursor = CurseurDuCss(curseur); else if (cursee) ClearValue(CursorProperty);
            cursee = s.Curseur is not null;
            if (defilait != (s.Defile || s.DefileCote)) Composer();
            else if (deroule is not null) { deroule.style = Deroule(s); MontrerBarre(); }
            Changer(this);
            InvalidateVisual();
        });
        if (zone is null) Composer();
        // La partie qui l'a écrite est redessinée : ce qu'elle a posé sur la page s'en va avec elle.
        if (page is not null) Effet.Attacher(new Fermeture(() => { foreach (var e in fixes) page.Fixes.Children.Remove(e); fixes.Clear(); }));
    }

    /// <summary>Le contenu d'une zone qui défile : le même style, sans la hauteur (ou la largeur) qui le limite.</summary>
    private static StyleDessine Deroule(StyleDessine s)
    {
        var t = s.Copie();
        if (s.DefileCote) t.La = t.Lm = t.LM = null; else t.Ha = t.Hm = t.HM = null;
        t.Fonds = Array.Empty<FondDessin>(); t.Ombres = Array.Empty<OmbreDessin>(); t.BordsC = new Color[4];
        t.Defile = t.DefileCote = t.Coupe = false; t.Masque = t.IconeFond = null; t.Contour = null;
        t.Flou = null; t.FiltresArriere = Array.Empty<FiltreDessin>(); t.Filtres = Array.Empty<FiltreDessin>(); t.Fusion = null;
        return t;
    }

    /// <summary>« scrollbar-width: none » : la zone défile sans barre, et sans lui laisser de place.</summary>
    private void MontrerBarre()
    {
${css?.barres ? '        if (zone is not null) BarresDuSite.Regler(zone, style);\n' : ''}        if (zone is not null && !style.DefileCote) zone.VerticalScrollBarVisibility = style.SansBarre ? ScrollBarVisibility.Hidden : ScrollBarVisibility.Auto;
    }

    /// <summary>Cette boîte ne sert plus : elle rend son contenu, et n'entend plus ce qui y change.</summary>
    private void Lacher()
    {
        foreach (var f in suivis) f.Change -= Composer;
        suivis.Clear();
        foreach (var e in fixes) page?.Fixes.Children.Remove(e);
        fixes.Clear();
        Children.Clear();
    }

    internal void Composer()
    {
        if (style.Defile || style.DefileCote)
        {
            if (deroule is null)
            {
                Children.Clear();
                deroule = new BoiteDessinee(() => StyleDessine.Racine, contenu) { style = Deroule(style) };
                zone = new ZoneDefilanteHumalis(depuisLeBas, fil, menu) { Content = deroule, Focusable = false };
                MontrerBarre();
                if (style.DefileCote) { zone.HorizontalScrollBarVisibility = ScrollBarVisibility.Hidden; zone.VerticalScrollBarVisibility = ScrollBarVisibility.Disabled; }
                if (style.Accroche) new AccrocheDessin(zone, deroule).Suivre();
            }
            if (Children.Count != 1) { Children.Clear(); Children.Add(zone!); }
            return;
        }
        if (deroule is not null)
        {
            // Une condition a rendu la zone fixe : son contenu revient dans la boîte, et l'ancienne zone ne le suit plus.
            deroule.Lacher();
            Children.Clear();
            (deroule, zone) = (null, null);
        }
        var voulus = new List<UIElement>();
        void Lire(IEnumerable<object?> elements)
        {
            foreach (var e in elements)
            {
                if (e is FragmentDessin f)
                {
                    if (suivis.Add(f)) f.Change += Composer;
                    Lire(f.Elements);
                }
                else if (e is UIElement u) voulus.Add(u);
            }
        }
        Lire(contenu);
        foreach (var e in voulus) e.SetValue(Dessin.HoteProperty, this);
        // « position: fixed » : posé sur la page entière, devant ce qui défile et hors de ce qui coupe.
        var poses = page is null ? new() : voulus.Where(e => Dessin.StyleDe(e) is { Fx: true, EnPlace: false }).ToList();
        foreach (var e in fixes.Except(poses).ToList()) { fixes.Remove(e); page!.Fixes.Children.Remove(e); }
        foreach (var e in poses) if (!fixes.Contains(e)) { fixes.Add(e); Children.Remove(e); page!.Fixes.Children.Add(e); }
        voulus.RemoveAll(poses.Contains);
        foreach (var e in voulus) if (Dessin.StyleDe(e) is { Fx: true, EnPlace: true } && tenus.Add(e)) TenirALEcran((FrameworkElement)e);
        for (var i = Children.Count - 1; i >= 0; i--) if (!voulus.Contains(Children[i])) Children.RemoveAt(i);
        for (var i = 0; i < voulus.Count; i++)
        {
            if (i < Children.Count && ReferenceEquals(Children[i], voulus[i])) continue;
            var ou = Children.IndexOf(voulus[i]);
            if (ou >= 0) Children.RemoveAt(ou);
            Children.Insert(i, voulus[i]);
        }
        Ordonner();
        Changer(this);
    }

    private bool ordonnee;
    /// <summary>La touche Tab suit l'ordre de la page, comme dans un navigateur ; WPF suivrait celui de la peinture (« z-index »).</summary>
    internal void Ordonner()
    {
        if (!ordonnee && !Children.Cast<UIElement>().Any(e => Panel.GetZIndex(e) != 0)) return;
        ordonnee = true;
        static void Grouper(DependencyObject d) { if (KeyboardNavigation.GetTabNavigation(d) == KeyboardNavigationMode.Continue) KeyboardNavigation.SetTabNavigation(d, KeyboardNavigationMode.Local); }
        Grouper(this);
        for (var i = 0; i < Children.Count; i++) { KeyboardNavigation.SetTabIndex(Children[i], i); Grouper(Children[i]); }
    }

    private readonly HashSet<UIElement> tenus = new();
    /// <summary>Un élément fixe resté dans la page : il garde sa place dans l'écran quand sa boîte bouge.</summary>
    private void TenirALEcran(FrameworkElement e) => e.LayoutUpdated += (_, _) =>
    {
        if (page is null || !Children.Contains(e) || !IsDescendantOf(page)) return;
        var ici = TransformToAncestor(page).Transform(default);
        if (e.RenderTransform is TranslateTransform t && Math.Abs(t.X + ici.X) < 0.1 && Math.Abs(t.Y + ici.Y) < 0.1) return;
        e.RenderTransform = new TranslateTransform(-ici.X, -ici.Y);
    };

    private bool colle;
    /// <summary>Les éléments collés (« position: sticky ») suivent la page, puis s'arrêtent à leur distance du haut de la zone qui défile.</summary>
    private void Coller()
    {
        ScrollViewer? cadre = null;
        for (var d = VisualTreeHelper.GetParent(this); d is not null && cadre is null; d = VisualTreeHelper.GetParent(d)) cadre = d as ScrollViewer;
        if (cadre is null || places is null) return;
        var ici = TransformToAncestor(cadre).Transform(default).Y;
        foreach (var (rang, c) in places.Places)
        {
            if (rang >= InternalChildren.Count || InternalChildren[rang] is not { } e || Dessin.StyleDe(e)?.Sk?.En(null, Dessin.Contexte) is not { } haut) continue;
            var y = PlacerDessin.Collage(haut, ici, c.Y, c.H, RenderSize.Height);
            // Le même déplacement est réglé sur place : en poser un autre redemanderait une mise en page à chaque défilement.
            var pose = e.RenderTransform as TranslateTransform ?? (e.RenderTransform as TransformGroup)?.Children.OfType<TranslateTransform>().FirstOrDefault();
            if (pose is null)
            {
                if (y < 0.1) continue;
                pose = new TranslateTransform();
                if (e.RenderTransform is TransformGroup tourne) tourne.Children.Add(pose); else e.RenderTransform = pose;
            }
            if (Math.Abs(pose.Y - y) >= 0.1) pose.Y = y;
        }
    }

    // ─── La mise en page ───

    /// <summary>L'élément a changé : lui, et les boîtes qui le contiennent, se mesurent de nouveau.</summary>
    public static void Changer(UIElement element)
    {
        if (enMesure > 0) return;
        for (DependencyObject? d = element; d is not null; d = VisualTreeHelper.GetParent(d) ?? (d as FrameworkElement)?.Parent)
        {
            // La page aussi : son contenu arrivé après elle la rend plus haute, et elle défile.
            if (d is PageDessinee page) { page.InvalidateMeasure(); return; }
            if (d is BoiteDessinee b) { b.memoire.Clear(); b.minimums.Clear(); b.places = null; }
            (d as UIElement)?.InvalidateMeasure();
        }
    }

    protected override void OnChildDesiredSizeChanged(UIElement child) => Changer(this);

    /// <summary>La taille voulue, sans rien placer : ce que la boîte parente demande avant de choisir.</summary>
    public TailleDessin MesurerExact(double? l, double? h)
    {
        if (memoire.TryGetValue((l, h), out var lue)) return lue;
        enMesure++;
        try { lue = Calculer(l, h, false).Taille; } finally { enMesure--; }
        return memoire[(l, h)] = lue;
    }

    private readonly Dictionary<(bool, double?), double> minimums = new();
    /// <summary>La place que son contenu demande au moins.</summary>
    public double Minimum(bool hauteur, double? l)
    {
        if (deroule is not null) return deroule.Minimum(hauteur, l);
        if (minimums.TryGetValue((hauteur, l), out var lu)) return lu;
        enMesure++;
        try { lu = Placer().Minimum(hauteur, l); } finally { enMesure--; }
        return minimums[(hauteur, l)] = lu;
    }

    private PlacerDessin Placer() => new(style, Dessin.Contexte, Children.Cast<UIElement>().Select(e => new Enfant(e)).ToList()) { Contenant = contenant, Naturelle = Photo?.Naturelle, Colonnes = colonnes };

    private ColonnesDessin? colonnes;
    /// <summary>Une rangée de tableau : ses colonnes viennent du tableau, ses mesures en dépendent.</summary>
    private void PoserColonnes(ColonnesDessin? c)
    {
        if (Equals(colonnes, c)) return;
        colonnes = c;
        memoire.Clear();
    }

    private double? contenant;
    /// <summary>La largeur de la boîte qui la contient : son espace intérieur en pourcentage en dépend, donc ses mesures aussi.</summary>
    public void Contenir(double? largeur)
    {
        if (contenant == largeur) return;
        contenant = largeur;
        memoire.Clear();
        minimums.Clear();
        deroule?.Contenir(largeur);
    }

    private PlacesDessin Calculer(double? l, double? h, bool libre)
    {
        var x = Dessin.Contexte;
        if (deroule is null) return Placer().Calculer(l, h, libre);
        // Une zone qui défile : son contenu a toute la hauteur qu'il veut, elle garde la sienne.
        double? Dans(double? v, MesureDessin? mini, MesureDessin? maxi)
        {
            if (v is { } a && maxi?.En(null, x) is { } haut) v = Math.Min(a, haut);
            if (v is { } b && mini?.En(null, x) is { } bas) v = Math.Max(b, bas);
            return v;
        }
        var w = Dans(l ?? style.La?.En(null, x), style.Lm, style.LM);
        var v = Dans(h ?? style.Ha?.En(null, x), style.Hm, style.HM);
        if (w is null || v is null)
        {
            var dedans = deroule.MesurerExact(style.DefileCote ? null : w, style.DefileCote ? v : null);
            w ??= Dans(dedans.L, style.Lm, style.LM);
            v ??= Dans(dedans.H, style.Hm, style.HM);
        }
        if (style.DefileCote) deroule.AuMoins(w!.Value);
        return new PlacesDessin(new TailleDessin(w!.Value, v!.Value), new() { (0, new CadreDessin(0, 0, w.Value, v.Value)) });
    }

    /// <summary>Dans une zone qui défile de côté : la largeur de la zone, que le contenu remplit au moins, comme en CSS.</summary>
    private double auMoins;
    private void AuMoins(double largeur)
    {
        if (auMoins == largeur) return;
        auMoins = largeur;
        InvalidateMeasure();
    }

    /// <summary>La boîte parente donne la place avant de mesurer : elle vaut mieux que « la place disponible » de WPF.</summary>
    private void Imposer(CadreDessin c)
    {
        if (c.Colonnes is not null) PoserColonnes(c.Colonnes);
        if (impose is { } avant && avant.L == c.L && avant.H == c.H && avant.Libre == c.Libre && Equals(avant.Colonnes, c.Colonnes)) return;
        impose = c;
        InvalidateMeasure();
    }

    protected override Size MeasureOverride(Size dispo)
    {
        static double? Fini(double v) => double.IsInfinity(v) ? null : v;
        // Sans boîte parente qui l'a placée (la racine, une zone qui défile) : la place donnée par WPF.
        var (l, h, libre) = impose is { } c ? (c.L, c.H, c.Libre) : (Fini(dispo.Width), Fini(dispo.Height), false);
        enMesure++;
        try
        {
            places = Calculer(l, h, libre);
            // Dans une zone qui défile de côté, un tableau se resserre jusqu'à ses plus longs mots avant de défiler, comme un texte ordinaire.
            if (l is null && auMoins > 0 && InternalChildren.Cast<UIElement>().Any(e => Dessin.StyleDe(e)?.D == "table")) places = Calculer(Math.Max(auMoins, Minimum(false, null)), h, libre);
            else if (l is null && places.Taille.L < auMoins) places = Calculer(auMoins, h, libre);
            var placees = new HashSet<int>();
            foreach (var (rang, voulu) in places.Places)
            {
                // WPF refuse une taille négative ; un navigateur s'arrête à zéro.
                var cadre = voulu with { L = Math.Max(0, voulu.L), H = Math.Max(0, voulu.H) };
                placees.Add(rang);
                var e = InternalChildren[rang];
                if (e is BoiteDessinee b) b.Imposer(cadre);
                else if (e is IPorteBoite { Boite: var dedans }) dedans.Imposer(cadre);
                e.Measure(new Size(cadre.L, cadre.H));
            }
            for (var i = 0; i < InternalChildren.Count; i++) if (!placees.Contains(i)) InternalChildren[i].Measure(new Size(0, 0));
        }
        finally { enMesure--; }
        return new Size(places.Taille.L, places.Taille.H);
    }

    protected override Size ArrangeOverride(Size taille)
    {
        var placees = new HashSet<int>();
        var ppp = VisualTreeHelper.GetDpi(this).DpiScaleX;
        foreach (var (rang, c) in places?.Places ?? new())
        {
            placees.Add(rang);
            InternalChildren[rang].Arrange(new Rect(c.X, c.Y, Visible(c.L, ppp), Visible(c.H, ppp)));
        }
        for (var i = 0; i < InternalChildren.Count; i++) if (!placees.Contains(i)) InternalChildren[i].Arrange(new Rect(0, 0, 0, 0));
        var z = Dessin.Contexte.Z;
        foreach (var b in places?.Bords ?? new())
            if ((InternalChildren[b.Rang] as BoiteDessinee ?? (InternalChildren[b.Rang] as IPorteBoite)?.Boite)?.Reglage is { } reglage)
                reglage.Placer(b.Cote, b.Min, b.Max, places!.Places.First(p => p.Rang == b.Rang).Cadre.L, z);
        // « overflow: hidden » coupe le contenu, pas l'ombre de la boîte : la boîte parente la peint alors.
        Clip = style.Contour is { } points ? PeintreDessin.Polygone(points, taille, Dessin.Contexte)
            : style.Coupe || style.Defile || style.DefileCote || CoupeSonContenu && style.Coins.Any(r => r > 0) ? PeintreDessin.Forme(new Rect(taille), style.Coins, z) : null;
        if (InternalChildren.Cast<UIElement>().Any(e => PeinteParLeParent(Dessin.StyleDe(e)))) InvalidateVisual();
        if (!colle && InternalChildren.Cast<UIElement>().Any(e => Dessin.StyleDe(e)?.Sk is not null)) { colle = true; LayoutUpdated += (_, _) => Coller(); }
        ActualiserMasquesEnfants(FiltresEtFusionDessin.ABesoinDePostTraitement(style));
        SuivreDefilementPourArriere();
        return taille;
    }

    /// <summary>Comme un navigateur : un trait plus fin qu'un pixel de l'écran en garde un ; arrondi à zéro, il disparaîtrait par endroits.</summary>
    private static double Visible(double cote, double ppp) => cote > 0 && cote * ppp < 1 ? 1 / ppp : Math.Max(0, cote);

    private static bool PeinteParLeParent(StyleDessine? s) => s is { Ombres.Length: > 0 } && (s.Coupe || s.Defile || s.DefileCote || s.Contour is not null);

    public double LigneDeBase(double? l, double? h)
    {
        if (deroule is not null) return deroule.LigneDeBase(l, null);
        var lues = Calculer(l, h, false).Places;
        if (lues.Count == 0) return MesurerExact(l, h).H;
        var (rang, c) = lues[0];
        return c.Y + Dessin.Base(InternalChildren[rang], c.L, c.H);
    }

    private bool enfantsMasques, ecouteDefilement;
    private ScrollChangedEventHandler? gestionnaireDefilement;
    internal void ActualiserMasquesEnfants(bool masquer)
    {
        if (!masquer && !enfantsMasques) return;
        enfantsMasques = masquer;
        foreach (UIElement e in InternalChildren)
        {
            if (masquer) e.OpacityMask = FiltresEtFusionDessin.MasqueTransparent;
            else if (ReferenceEquals(e.OpacityMask, FiltresEtFusionDessin.MasqueTransparent)) e.ClearValue(OpacityMaskProperty);
        }
    }

    private void SuivreDefilementPourArriere()
    {
        var besoin = style.Flou is > 0 || style.FiltresArriere.Length > 0 || style.Fusion is not null;
        if (!besoin || ecouteDefilement) return;
        ecouteDefilement = true;
        gestionnaireDefilement ??= (_, _) => InvalidateVisual();
        Loaded += (_, _) => { if (Window.GetWindow(this) is { } w) w.AddHandler(ScrollViewer.ScrollChangedEvent, gestionnaireDefilement, true); };
        Unloaded += (_, _) => { if (Window.GetWindow(this) is { } w) w.RemoveHandler(ScrollViewer.ScrollChangedEvent, gestionnaireDefilement); };
        if (IsLoaded && Window.GetWindow(this) is { } fen) fen.AddHandler(ScrollViewer.ScrollChangedEvent, gestionnaireDefilement, true);
    }

    protected override void OnRender(DrawingContext dc)
    {
        var z = Dessin.Contexte.Z;
        var ppp = VisualTreeHelper.GetDpi(this).DpiScaleX;
        if (Touchable) dc.DrawRectangle(Brushes.Transparent, null, new Rect(RenderSize));
        if (!FiltresEtFusionDessin.EnRenduBrut && FiltresEtFusionDessin.ABesoinDePostTraitement(style))
        {
            FiltresEtFusionDessin.PeindrePostTraitement(dc, this, style, z, ppp);
            return;
        }
        FiltresEtFusionDessin.PeindreFlouArriere(dc, this, style, new Rect(RenderSize), z, ppp);
        PeintreDessin.Peindre(dc, style, new Rect(RenderSize), ppp, !PeinteParLeParent(style));${css?.contours ? ANNEAU_CS : ''}
        foreach (var (rang, c) in places?.Places ?? new())
            if (rang < InternalChildren.Count && Dessin.StyleDe(InternalChildren[rang]) is { } s && PeinteParLeParent(s)) PeintreDessin.Ombres(dc, s, new Rect(c.X, c.Y, Math.Max(0, c.L), Math.Max(0, c.H)), z);
    }

    protected override AutomationPeer OnCreateAutomationPeer() => new Pair(this);
    /// <summary>Le Narrateur lit le contenu d'une boîte, pas la boîte, sauf si elle porte un nom.</summary>
    private sealed class Pair(BoiteDessinee b) : FrameworkElementAutomationPeer(b)
    {
        protected override AutomationControlType GetAutomationControlTypeCore() => AutomationControlType.Group;
        protected override bool IsControlElementCore() => AutomationProperties.GetName(Owner).Length > 0 || AutomationProperties.GetAutomationId(Owner).Length > 0 || UI.GetGenreRegion(Owner) is not null;
        protected override bool IsContentElementCore() => IsControlElementCore();
        protected override string GetLocalizedControlTypeCore() => UI.GetGenreRegion(Owner) is { } genre ? UI.NomRegion(genre) : base.GetLocalizedControlTypeCore();
        protected override string GetClassNameCore() => UI.GetGenreRegion(Owner) is { } genre ? UI.BaliseRegion(genre) : base.GetClassNameCore();
        /// <summary>« Qu'y a-t-il sous ce point ? » : une boîte que le Narrateur ne lit pas laisse répondre ce qui est derrière elle.</summary>
        protected override AutomationPeer GetPeerFromPointCore(Point point) => base.GetPeerFromPointCore(point) is { } trouve && (trouve != this || IsControlElementCore()) ? trouve : null!;
    }

    internal void ToutChanger()
    {
        memoire.Clear();
        minimums.Clear();
        places = null;
        InvalidateMeasure();
        InvalidateVisual();
    }
}

/// <summary>Un bouton de Windows sans son allure : le CSS de sa boîte dit tout.</summary>
public sealed class BoutonDessine : Button, IPorteBoite
{
    ${css?.appuis.size ? 'internal Signal? Appui;\n    ' : ''}private static readonly ControlTemplate nu = (ControlTemplate)System.Windows.Markup.XamlReader.Parse(
        "<ControlTemplate xmlns=\"http://schemas.microsoft.com/winfx/2006/xaml/presentation\" TargetType=\"Button\"><Border Background=\"Transparent\"><ContentPresenter/></Border></ControlTemplate>");
    private readonly bool lien;
    internal bool EstLien => lien;
    public BoiteDessinee Boite { get; }

    public BoutonDessine(BoiteDessinee boite, bool lien)
    {
        (Boite, this.lien) = (boite, lien);
        Template = nu;
        Content = boite;
        Padding = new Thickness(0);
        MinWidth = MinHeight = 0;
        HorizontalAlignment = HorizontalAlignment.Stretch;
        VerticalAlignment = VerticalAlignment.Stretch;
        Cursor = Cursors.Hand;
    }

    protected override void OnIsPressedChanged(DependencyPropertyChangedEventArgs e)
    {
        base.OnIsPressedChanged(e);
        ${css?.appuis.size ? 'if (Appui != null) { Appui.Ecrire(IsPressed); return; }\n        ' : ''}Boite.Opacity = IsPressed ? 0.75 : 1;
    }

    /// <summary>« onglet » ou « deroulant » : ce que le Narrateur en dit, et son état.</summary>
    internal string? Ouvrant;
    internal Func<bool>? Ouvert;
    internal void DireLEtat(bool oui)
    {
        if (UIElementAutomationPeer.FromElement(this) is not { } pair) return;
        if (Ouvrant == "onglet") pair.RaisePropertyChangedEvent(SelectionItemPatternIdentifiers.IsSelectedProperty, !oui, oui);
        else pair.RaisePropertyChangedEvent(ExpandCollapsePatternIdentifiers.ExpandCollapseStateProperty, oui ? ExpandCollapseState.Collapsed : ExpandCollapseState.Expanded, oui ? ExpandCollapseState.Expanded : ExpandCollapseState.Collapsed);
    }

    protected override AutomationPeer OnCreateAutomationPeer() => new Pair(this, lien);
    private sealed class Pair(BoutonDessine b, bool lien) : ButtonAutomationPeer(b), IExpandCollapseProvider, ISelectionItemProvider
    {
        private bool Oui => b.Ouvert is { } ouvert && Effet.SansSuivre(ouvert);
        private void Toucher() { if (b.IsEnabled) b.RaiseEvent(new RoutedEventArgs(System.Windows.Controls.Primitives.ButtonBase.ClickEvent, b)); }
        public override object? GetPattern(PatternInterface forme) => forme switch
        {
            PatternInterface.ExpandCollapse => b.Ouvrant == "deroulant" ? this : null,
            PatternInterface.SelectionItem => b.Ouvrant == "onglet" ? this : null,
            _ => base.GetPattern(forme),
        };
        public ExpandCollapseState ExpandCollapseState => Oui ? ExpandCollapseState.Expanded : ExpandCollapseState.Collapsed;
        public void Expand() { if (!Oui) Toucher(); }
        public void Collapse() { if (Oui) Toucher(); }
        public bool IsSelected => Oui;
        public IRawElementProviderSimple? SelectionContainer => null;
        public void Select() { if (!Oui) Toucher(); }
        public void AddToSelection() => Select();
        public void RemoveFromSelection() { }
        protected override AutomationControlType GetAutomationControlTypeCore() => lien ? AutomationControlType.Hyperlink : b.Ouvrant == "onglet" ? AutomationControlType.TabItem : AutomationControlType.Button;
        // Son nom dit déjà ce que son contenu écrit.
        protected override List<AutomationPeer>? GetChildrenCore() => null;
    }
}

${css?.barres ? `/// <summary>« scrollbar-color » et « scrollbar-width: thin » : la barre de Windows, peinte aux couleurs du site. Le contraste élevé garde la sienne.</summary>
public static class BarresDuSite
{
    private static readonly Dictionary<string, Style> faites = new();
    public static void Regler(ScrollViewer zone, StyleDessine? s)
    {
        if (s is null || (s.BarreCouleurs is not { Length: 2 } && !s.BarreFine) || SystemParameters.HighContrast) { zone.Resources.Remove(typeof(System.Windows.Controls.Primitives.ScrollBar)); return; }
        var curseur = s.BarreCouleurs?[0] ?? Color.FromArgb(0x99, 0x80, 0x80, 0x80);
        var piste = s.BarreCouleurs?[1] ?? Colors.Transparent;
        var large = s.BarreFine ? 8 : 14;
        var cle = curseur + "|" + piste + "|" + large;
        if (!faites.TryGetValue(cle, out var style)) faites[cle] = style = Faire(curseur, piste, large);
        zone.Resources[typeof(System.Windows.Controls.Primitives.ScrollBar)] = style;
    }

    private static Style Faire(Color curseur, Color piste, int large)
    {
        string Modele(bool debout) =>
            "<ControlTemplate TargetType='ScrollBar'><Border Background='" + piste + "'><Track x:Name='PART_Track' IsDirectionReversed='" + (debout ? "True" : "False") + "'>"
            + "<Track.DecreaseRepeatButton><RepeatButton Command='ScrollBar.Page" + (debout ? "Up" : "Left") + "Command' Opacity='0' Focusable='False'/></Track.DecreaseRepeatButton>"
            + "<Track.IncreaseRepeatButton><RepeatButton Command='ScrollBar.Page" + (debout ? "Down" : "Right") + "Command' Opacity='0' Focusable='False'/></Track.IncreaseRepeatButton>"
            + "<Track.Thumb><Thumb><Thumb.Template><ControlTemplate TargetType='Thumb'><Border Background='" + curseur + "' CornerRadius='" + (large - 4) / 2 + "' Margin='2'/></ControlTemplate></Thumb.Template></Thumb></Track.Thumb>"
            + "</Track></Border></ControlTemplate>";
        return (Style)System.Windows.Markup.XamlReader.Parse(
            "<Style xmlns='http://schemas.microsoft.com/winfx/2006/xaml/presentation' xmlns:x='http://schemas.microsoft.com/winfx/2006/xaml' TargetType='ScrollBar'>"
            + "<Setter Property='Width' Value='" + large + "'/><Setter Property='MinWidth' Value='" + large + "'/><Setter Property='Template'><Setter.Value>" + Modele(true) + "</Setter.Value></Setter>"
            + "<Style.Triggers><Trigger Property='Orientation' Value='Horizontal'><Setter Property='Width' Value='Auto'/><Setter Property='MinWidth' Value='0'/><Setter Property='Height' Value='" + large + "'/><Setter Property='MinHeight' Value='" + large + "'/>"
            + "<Setter Property='Template'><Setter.Value>" + Modele(false) + "</Setter.Value></Setter></Trigger></Style.Triggers></Style>");
    }
}

` : ''}/// <summary>La page entière : sa boîte, à l'échelle de la fenêtre, et ce qui est posé dessus (« position: fixed »).</summary>
public sealed class PageDessinee : Grid
{
    /// <summary>La page en train d'être construite.</summary>
    internal static PageDessinee? EnCours;
    internal readonly BoiteDessinee Fixes;
    private readonly BoiteDessinee racine;
    private readonly double largeur, hauteur;
    private readonly bool pleine;
    private Size vue;

    public PageDessinee(double largeur, double hauteur, bool pleine, Func<StyleDessine> fond, Func<StyleDessine> page, Func<object?[]> contenu)
    {
        (this.largeur, this.hauteur, this.pleine) = (largeur, hauteur, pleine);
        ClipToBounds = true;
        var avant = EnCours;
        EnCours = this;
        try
        {
            Fixes = new BoiteDessinee(() => StyleDessine.Racine, Array.Empty<object?>());
            racine = new BoiteDessinee(() => StyleDessine.Racine, new object?[] { Dessin.Boite(page, contenu()) });
            Children.Add(new BoiteDessinee(fond, Array.Empty<object?>()));
            Children.Add(racine);
            Children.Add(Fixes);
        }
        finally { EnCours = avant; }
        // Revenue devant après une autre page : l'échelle est celle de l'autre, la sienne se recalcule.
        var ouverte = false;
        Loaded += (_, _) => { if (ouverte) { vue = default; InvalidateMeasure(); } ouverte = true; };
${css?.barres ? `        Effet? barre = null;
        Loaded += (_, _) => { if (ZoneDefilanteHumalis.Page is { } deLaPage) { barre?.Dispose(); barre = new Effet(() => BarresDuSite.Regler(deLaPage, fond())); } };
        Unloaded += (_, _) => { barre?.Dispose(); barre = null; if (ZoneDefilanteHumalis.Page is { } deLaPage) BarresDuSite.Regler(deLaPage, null); };
` : ''}        // La hauteur visible n'est connue qu'après la mise en page (un zoom, une barre qui paraît) : la page se mesure de nouveau avec elle.
        ZoneDefilanteHumalis.SuivreLaHauteur(this);
    }

    private Size? papier;
    /// <summary>La page à la largeur du papier, le temps de « faire » ; elle revient à l'écran avant l'image suivante.</summary>
    internal void SurPapier(Size place, Action<FrameworkElement> faire)
    {
        papier = place;
        try { vue = default; InvalidateMeasure(); UpdateLayout(); faire(racine); }
        finally { papier = null; vue = default; InvalidateMeasure(); UpdateLayout(); }
    }

    /// <summary>Une page à l'échelle s'y tient aussi sur le papier : son dessin entier dans la largeur de la feuille.</summary>
    private Size MesurerSurPapier(Size place)
    {
        if (place != vue)
        {
            vue = place;
            Dessin.Contexte = new ContexteDessin(pleine ? 1 : place.Width / largeur, place.Width, place.Height);
            Dessin.Regler(place, true);
            Rafraichir(this);
        }
        var toute = new Size(place.Width, racine.MesurerExact(place.Width, null).H);
        foreach (UIElement e in InternalChildren) e.Measure(e == Fixes ? place : toute);
        return toute;
    }

    protected override Size MeasureOverride(Size dispo)
    {
        if (papier is { } feuille) return MesurerSurPapier(feuille);
        var haute = double.IsInfinity(dispo.Height) ? ZoneDefilanteHumalis.Page?.ViewportHeight ?? hauteur : dispo.Height;
        var ici = new Size(double.IsInfinity(dispo.Width) ? largeur : dispo.Width, haute);
        if (ici != vue)
        {
            vue = ici;
            // « en pleine fenetre » : un pixel du CSS vaut un point. Sinon, le dessin suit la taille de la fenêtre.
            Dessin.Contexte = new ContexteDessin(pleine ? 1 : Math.Max(0.5, Math.Min(ici.Width / largeur, ici.Height / hauteur)), ici.Width, ici.Height);
            Dessin.Regler(ici);
            Rafraichir(this);
            // Les fenêtres et les messages sont posés par-dessus la page, pas dedans.
            if (Window.GetWindow(this)?.Content is DependencyObject tout) Rafraichir(tout, this);
        }
        var voulue = racine.MesurerExact(ici.Width, null).H;
        var place = new Size(ici.Width, pleine ? Math.Max(voulue, ici.Height) : ici.Height);
        foreach (UIElement e in InternalChildren) e.Measure(e == Fixes ? ici : place);
        return place;
    }

    protected override Size ArrangeOverride(Size taille)
    {
        if (papier is not null) { foreach (UIElement e in InternalChildren) e.Arrange(e == Fixes ? new Rect(vue) : new Rect(e.DesiredSize)); return taille; }
        foreach (UIElement e in InternalChildren) e.Arrange(e == Fixes ? new Rect(vue) : new Rect(taille));
        return taille;
    }

    /// <summary>La fenêtre ou l'échelle de texte d'accessibilité a changé : tout se mesure et se peint de nouveau.</summary>
    internal static void RafraichirTout()
    {
        if (System.Windows.Application.Current?.MainWindow?.Content is DependencyObject tout) Rafraichir(tout);
    }

    private static void Rafraichir(DependencyObject d, DependencyObject? sauf = null)
    {
        for (var i = 0; i < VisualTreeHelper.GetChildrenCount(d); i++)
        {
            var e = VisualTreeHelper.GetChild(d, i);
            if (e == sauf) continue;
            if (e is BoiteDessinee b) b.ToutChanger();
            else if (e is TexteDessine t) t.Relire();
            Rafraichir(e, sauf);
        }
    }
}
`;
export const DESSIN_CS = dessinCs();

/** La table des dessins du projet : les icônes nommées, puis celles que le CSS donne en fond ou en masque. */
export function tableDesIconesCs(icones: IconeDessinee[], masques: IconeDessinee[], site: [string, string][] = []): string {
  const json = (i: IconeDessinee) => chaineCs(JSON.stringify({ largeur: i.largeur, hauteur: i.hauteur, traces: i.traces, ...(i.reduit ? { reduit: i.reduit } : {}), ...(i.cadrage ? { cadrage: i.cadrage } : {}), ...(i.alignement ? { alignement: i.alignement } : {}) }));
  return `
/// <summary>Les dessins du projet : « utiliser icones », et ceux que nomme le CSS.</summary>
public static class IconesDessinees
{
    public static readonly Dictionary<string, IconeDessin> Table = new()
    {
${icones.map((i) => `        [${chaineCs(i.nom)}] = IconeDessin.Lire(${json(i)}),`).join('\n')}
    };
    /// <summary>Les icônes du catalogue, telles que le site les trace.</summary>
    public static readonly Dictionary<string, string> Site = new()
    {
${site.map(([nom, svg]) => `        [${chaineCs(nom)}] = ${chaineCs(svg)},`).join('\n')}
    };
    public static readonly IconeDessin[] Masques =
    {
${masques.map((i) => `        IconeDessin.Lire(${json(i)}),`).join('\n')}
    };
}
`;
}
