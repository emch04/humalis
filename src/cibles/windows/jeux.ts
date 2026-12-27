/**
 * Les jeux sur Windows : `Humalis/Jeux.cs` (la scène dessinée par WPF dans
 * OnRender, la boucle de 60 pas par seconde sur CompositionTarget.Rendering, le clavier par
 * Keyboard.IsKeyDown, les manettes par XInput, la souris et le doigt, les sons par MediaPlayer).
 * Mêmes règles que le web (src/cibles/commun/jeux-web.ts).
 */
import { EPAISSEUR_LIGNE } from '../../ri/jeux.js';
import type { CarteTuilesRI } from '../../ri/tuiles.js';
import { nomDeLaCopie } from '../../ri/medias.js';
import { ESPACE_PAR_DESSUS, MARGE_PAR_DESSUS, vueDessusCs } from '../commun/vue-dessus.js';

const texteCs = (t: string) => JSON.stringify(t);
const nombreCs = (n: number) => String(n);

/** `Humalis/CartesTuiles.cs` : les cartes de Tiled lues à la compilation, avec le nom de la copie des images de tuiles. */
export function cartesCs(cartes: Record<string, CarteTuilesRI> | undefined): string {
  const entrees = Object.entries(cartes ?? {}).map(([fichier, c]) => {
    const couches = c.couches.map((k) => `new CoucheTuiles(${texteCs(k.nom)}, ${k.visible}, ${nombreCs(k.opacite)}, ${texteCs(k.donnees)})`);
    const jeux = c.jeux.map((j) => `new JeuTuiles(${j.premier}, ${texteCs(nomDeLaCopie(j.image))}, ${j.colonnes}, ${nombreCs(j.largeurTuile)}, ${nombreCs(j.hauteurTuile)}, ${nombreCs(j.marge)}, ${nombreCs(j.espacement)})`);
    return `        [${texteCs(fichier)}] = new CarteTuiles(${c.colonnes}, ${c.lignes}, ${nombreCs(c.largeurTuile)}, ${nombreCs(c.hauteurTuile)}, new[]\n        {\n            ${couches.join(',\n            ')}\n        }, new[]\n        {\n            ${jeux.join(',\n            ')}\n        })`;
  });
  return `// Produit par Humalis : les cartes de Tiled des jeux, lues à la compilation.\nusing System.Collections.Generic;\n\nnamespace Humalis;\n\npublic static class CartesHumalis\n{\n    public static readonly Dictionary<string, CarteTuiles> Toutes = new()\n    {\n${entrees.map((e) => `${e},`).join('\n')}\n    };\n}\n`;
}

export const JEUX_CS = String.raw`// Produit par Humalis : les scènes, « a chaque image », le clavier, les manettes, la souris et les sons.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.Linq;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Automation.Peers;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Imaging;

namespace Humalis;

/// <summary>Une forme d'une scène, dans les coordonnées du monde (« r » rectangle, « c » cercle, « l » ligne, « t » texte,
/// « i » image ; « k » caméra, « u » tuiles, « a » animation, « p » particules).</summary>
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
    public object? Suivi { get; init; }
    public double Z { get; init; } = 1;
    public string Carte { get; init; } = "";
    public double Ka { get; init; } = 1;
    public double Kb { get; init; } = 1;
    public double Vitesse { get; init; }
    public double Nombre { get; init; } = 20;
    public double Duree { get; init; } = 0.5;
    public int Q { get; init; }
}

/// <summary>Une particule : sa place, sa vitesse, son âge et sa durée de vie, en secondes.</summary>
public sealed class ParticuleJeu
{
    public double X, Y, Vx, Vy, Age, Duree;
    public Brush Couleur = Brushes.White;
}

/// <summary>Une source de particules : le pas de sa dernière gerbe, et ses particules en vie.</summary>
public sealed class SourceJeu
{
    public int Derniere = int.MinValue / 2;
    public readonly List<ParticuleJeu> Particules = new();
}

/// <summary>L'état d'une scène d'une image à l'autre : la caméra, son horloge (animations, particules) et ses doigts posés.</summary>
public sealed class EtatScene
{
    public double CamX, CamY, CamZ = 1;
    public int Pas;
    public double Dernier = -1, Reste;
    public int Graine = 1;
    public readonly Dictionary<string, SourceJeu> Sources = new();
    public readonly List<string> OrdreSources = new();
    public readonly List<ParticuleJeu> Orphelines = new();
    public readonly List<(int Id, double X, double Y)> Poses = new();

    /// <summary>Le hasard des particules : le même sur chaque appareil (mulberry32), à part de celui du jeu.</summary>
    public double Hasard()
    {
        unchecked
        {
            Graine += 0x6D2B79F5;
            var t = (uint)Graine;
            t = (t ^ (t >> 15)) * (t | 1);
            t ^= t + ((t ^ (t >> 7)) * (t | 61));
            return (t ^ (t >> 14)) / 4294967296.0;
        }
    }
}

/// <summary>Une carte de Tiled lue à la compilation (Humalis/CartesTuiles.cs).</summary>
public sealed record CarteTuiles(int Colonnes, int Lignes, double LargeurTuile, double HauteurTuile, CoucheTuiles[] Couches, JeuTuiles[] Jeux);
public sealed record CoucheTuiles(string Nom, bool Visible, double Opacite, string Donnees);
public sealed record JeuTuiles(int Premier, string Image, int Colonnes, double LargeurTuile, double HauteurTuile, double Marge, double Espacement);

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
    [DllImport("xinput1_4.dll", EntryPoint = "XInputGetState"), DefaultDllImportSearchPaths(DllImportSearchPath.System32)]
    private static extern uint XInputGetState(uint joueur, out EtatXInput etat);
    [StructLayout(LayoutKind.Sequential)]
    private struct VibrationXInput { public ushort Gauche; public ushort Droite; }
    [DllImport("xinput1_4.dll", EntryPoint = "XInputSetState"), DefaultDllImportSearchPaths(DllImportSearchPath.System32)]
    private static extern uint XInputSetState(uint joueur, ref VibrationXInput vibration);

    // ─── La vibration ───
    private static readonly int[] finsDeVibration = new int[4];
    public static void Vibrer(double duree, int numero = 1)
    {
        if (numero < 1 || numero > 4 || manettes[numero - 1] is null) return;
        var ms = (int)(Math.Max(0, Math.Min(5, duree)) * 1000);
        if (ms <= 0) return;
        var joueur = (uint)(numero - 1);
        var marque = ++finsDeVibration[numero - 1];
        try
        {
            var v = new VibrationXInput { Gauche = 52000, Droite = 39000 };
            XInputSetState(joueur, ref v);
            _ = Task.Delay(ms).ContinueWith(_ =>
            {
                if (finsDeVibration[numero - 1] != marque) return;
                var arret = new VibrationXInput();
                try { XInputSetState(joueur, ref arret); } catch (Exception) { }
            });
        }
        catch (DllNotFoundException) { }
        catch (EntryPointNotFoundException) { }
    }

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
    // Les places sont gardées dans les coordonnées de la scène à l'écran ; la caméra les rend dans celles du monde.
    internal sealed class Doigt { public bool Pose; public double X; public double Y; }
    internal static readonly Dictionary<string, Doigt> Doigts = new();
    internal static readonly Dictionary<string, EtatScene> Etats = new();
    internal static Doigt DoigtDe(string id) => Doigts.TryGetValue(id, out var d) ? d : Doigts[id] = new Doigt();
    internal static EtatScene EtatDe(string id) => Etats.TryGetValue(id, out var e) ? e : Etats[id] = new EtatScene();
    private static object? DansLeMonde(string id, double x, double y) { var e = EtatDe(id); return V.FicheDe(("x", e.CamX + x / e.CamZ), ("y", e.CamY + y / e.CamZ)); }
    public static bool SceneTouchee(string id) => DoigtDe(id).Pose;
    public static object? Point(string id) { var d = DoigtDe(id); return DansLeMonde(id, d.X, d.Y); }
    /// <summary>« pour chaque doigt sur "niveau" » : les doigts posés (la souris enfoncée compte pour un), dans l'ordre de la pose.</summary>
    public static object? DoigtsPoses(string id)
    {
        var liste = new Liste();
        foreach (var p in EtatDe(id).Poses) liste.Add(DansLeMonde(id, p.X, p.Y));
        return liste;
    }
    internal static void Poser(string id, int numero, double x, double y)
    {
        var e = EtatDe(id);
        var i = e.Poses.FindIndex(p => p.Id == numero);
        if (i >= 0) e.Poses[i] = (numero, x, y); else e.Poses.Add((numero, x, y));
        var d = DoigtDe(id);
        d.Pose = true;
        d.X = x;
        d.Y = y;
    }
    internal static void Lever(string id, int numero)
    {
        var e = EtatDe(id);
        e.Poses.RemoveAll(p => p.Id == numero);
        DoigtDe(id).Pose = e.Poses.Count > 0;
    }

    // ─── Déplacer, rebondir ───
    private static readonly Dictionary<string, int[]> grilles = new();
    internal static readonly Dictionary<string, (double X, double Y)> PlacesDesCartes = new();
    internal static int[] Cases(string fichier, int i, CoucheTuiles couche)
    {
        var cle = fichier + "\u0000" + i;
        if (grilles.TryGetValue(cle, out var g)) return g;
        return grilles[cle] = Array.ConvertAll(couche.Donnees.Split(','), t => int.TryParse(t, NumberStyles.Integer, CultureInfo.InvariantCulture, out var n) ? n : 0);
    }
    /// <summary>Le coin et la taille d'une boîte : un rectangle, ou le carré autour d'un cercle (x, y au centre).</summary>
    internal static (double X, double Y, double L, double H, double? Rayon) Coin(object? f, string phrase)
    {
        if (f is null) throw new ErreurHumalis($"« {phrase} » attend une fiche avec x et y, et largeur et hauteur ou rayon.");
        if (V.Champ(f, "rayon") is double or int or long or float)
        {
            var r = V.N(V.Champ(f, "rayon"));
            return (V.N(V.Champ(f, "x")) - r, V.N(V.Champ(f, "y")) - r, 2 * r, 2 * r, r);
        }
        return (V.N(V.Champ(f, "x")), V.N(V.Champ(f, "y")), V.N(V.Champ(f, "largeur")), V.N(V.Champ(f, "hauteur")), null);
    }
    private static (double X, double Y) Place((double X, double Y, double L, double H, double? Rayon) b) => b.Rayon is double r ? (b.X + r, b.Y + r) : (b.X, b.Y);

    /// <summary>« deplacer heros sans traverser la couche "murs" de "niveau1.tmj" » : avance en x, puis en y, sans entrer dans une case pleine.</summary>
    public static object? Deplacer(object? f, string fichier, string nomCouche)
    {
        var b = Coin(f, "deplacer");
        double vx = V.N(V.Champ(f, "vx")), vy = V.N(V.Champ(f, "vy"));
        var i = CartesHumalis.Toutes.TryGetValue(fichier, out var carte) ? Array.FindIndex(carte.Couches, c => c.Nom == nomCouche) : -1;
        if (carte is null || i < 0) throw new ErreurHumalis($"la carte « {fichier} » n’a pas de couche « {nomCouche} ».");
        var grille = Cases(fichier, i, carte.Couches[i]);
        var (px, py) = PlacesDesCartes.TryGetValue(fichier, out var p) ? p : (0, 0);
        double tl = carte.LargeurTuile, th = carte.HauteurTuile;
        bool Pleine(int c, int r) => c >= 0 && r >= 0 && c < carte.Colonnes && r < carte.Lignes && grille[r * carte.Colonnes + c] != 0;
        int Colonne(double x) => (int)Math.Floor((x - px) / tl);
        int Rangee(double y) => (int)Math.Floor((y - py) / th);
        int DerniereColonne(double x) => (int)Math.Ceiling((x - px) / tl) - 1;
        int DerniereRangee(double y) => (int)Math.Ceiling((y - py) / th) - 1;
        const double ecart = 1.0 / 60.0;
        if (vx != 0)
        {
            var nx = b.X + vx * ecart;
            int r0 = Rangee(b.Y), r1 = DerniereRangee(b.Y + b.H);
            bool PleineDans(int c) { for (var r = r0; r <= r1; r++) if (Pleine(c, r)) return true; return false; }
            double? arret = null;
            if (vx > 0) { for (var c = DerniereColonne(b.X + b.L) + 1; c <= DerniereColonne(nx + b.L); c++) if (PleineDans(c)) { arret = c * tl + px - b.L; break; } }
            else { for (var c = Colonne(b.X) - 1; c >= Colonne(nx); c--) if (PleineDans(c)) { arret = (c + 1) * tl + px; break; } }
            if (arret is double a) { b.X = a; vx = 0; } else b.X = nx;
        }
        var sol = false;
        if (vy != 0)
        {
            var ny = b.Y + vy * ecart;
            int c0 = Colonne(b.X), c1 = DerniereColonne(b.X + b.L);
            bool PleineDans(int r) { for (var c = c0; c <= c1; c++) if (Pleine(c, r)) return true; return false; }
            double? arret = null;
            if (vy > 0) { for (var r = DerniereRangee(b.Y + b.H) + 1; r <= DerniereRangee(ny + b.H); r++) if (PleineDans(r)) { arret = r * th + py - b.H; break; } }
            else { for (var r = Rangee(b.Y) - 1; r >= Rangee(ny); r--) if (PleineDans(r)) { arret = (r + 1) * th + py; break; } }
            if (arret is double a) { b.Y = a; sol = vy > 0; vy = 0; } else b.Y = ny;
        }
        var (x, y) = Place(b);
        // « au_sol » s'écrit « auSol » dans une fiche, comme tout champ du programme.
        return V.FicheDe(("x", x), ("y", y), ("vx", vx), ("vy", vy), ("auSol", sol));
    }

    /// <summary>« rebondir balle sur raquette » : sortie par le côté le moins enfoncé, la vitesse change de signe sur cet axe.</summary>
    public static object? Rebondir(object? f, object? obstacle)
    {
        var a = Coin(f, "rebondir");
        var o = Coin(obstacle, "rebondir");
        double vx = V.N(V.Champ(f, "vx")), vy = V.N(V.Champ(f, "vy"));
        var ex = Math.Min(a.X + a.L - o.X, o.X + o.L - a.X);
        var ey = Math.Min(a.Y + a.H - o.Y, o.Y + o.H - a.Y);
        if (ex >= 0 && ey >= 0)
        {
            if (ex < ey)
            {
                if (a.X + a.L / 2 < o.X + o.L / 2) { a.X = o.X - a.L; vx = -Math.Abs(vx); } else { a.X = o.X + o.L; vx = Math.Abs(vx); }
            }
            else if (a.Y + a.H / 2 < o.Y + o.H / 2) { a.Y = o.Y - a.H; vy = -Math.Abs(vy); }
            else { a.Y = o.Y + o.H; vy = Math.Abs(vy); }
        }
        var (x, y) = Place(a);
        return V.FicheDe(("x", x), ("y", y), ("vx", vx), ("vy", vy));
    }

    // ─── Les collisions ───
    // ─── La souris : le mouvement s'accumule entre deux pas ; le premier pas d'une image le prend ───
    public static (double X, double Y) SourisCumul;
    private static (double X, double Y) sourisPas;
    internal static void PrendreLaSouris(bool premier)
    {
        sourisPas = premier ? SourisCumul : (0, 0);
        if (premier) SourisCumul = (0, 0);
    }
    public static double Souris(string axe) => (axe == "horizontal" ? sourisPas.X : sourisPas.Y) * 0.2;

    /// <summary>L'écouteur d'une scène 3d : la balance et le volume d'un son venu d'une fiche.</summary>
    public static Func<object?, (double Balance, double Volume)>? Ecouteur;

    /// <summary>La physique (Humalis/Physique.cs) : « touche » devient un vrai contact quand les deux fiches sont des corps.</summary>
    public static Func<object?, object?, bool?>? Contacts;

    public static bool Collision(object? a, object? b)
    {
        if (a is null || b is null) return false;
        if (V.Champ(a, "z") is double or int or long or float && V.Champ(b, "z") is double or int or long or float)
        {
            if (Contacts?.Invoke(a, b) is bool contact) return contact;
            // En 3d : des boîtes centrées (largeur, hauteur, profondeur) ou des sphères (rayon).
            double[] Centre(object f) => new[] { V.N(V.Champ(f, "x")), V.N(V.Champ(f, "y")), V.N(V.Champ(f, "z")) };
            double[] Demi(object f) => new[] { V.N(V.Champ(f, "largeur")) / 2, V.N(V.Champ(f, "hauteur")) / 2, V.N(V.Champ(f, "profondeur")) / 2 };
            bool Sphere(object f) => V.Champ(f, "rayon") is double or int or long or float;
            var (pa, pb) = (Centre(a), Centre(b));
            if (Sphere(a) && Sphere(b)) { var r = V.N(V.Champ(a, "rayon")) + V.N(V.Champ(b, "rayon")); return Enumerable.Range(0, 3).Sum(i => (pa[i] - pb[i]) * (pa[i] - pb[i])) <= r * r; }
            if (Sphere(a) || Sphere(b))
            {
                var (s, k) = Sphere(a) ? (a, b) : (b, a);
                var (ps, pk, ek) = (Centre(s), Centre(k), Demi(k));
                var rs = V.N(V.Champ(s, "rayon"));
                return Enumerable.Range(0, 3).Sum(i => { var c = Math.Max(pk[i] - ek[i], Math.Min(ps[i], pk[i] + ek[i])); return (ps[i] - c) * (ps[i] - c); }) <= rs * rs;
            }
            var (ea, eb) = (Demi(a), Demi(b));
            return Enumerable.Range(0, 3).All(i => Math.Abs(pa[i] - pb[i]) <= ea[i] + eb[i]);
        }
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
    /// <summary>Le son 3d : un son « depuis » une fiche, placé dans l'espace ; faux s'il n'a pas pu l'être.</summary>
    public static Func<string, double, object, bool>? SonSpatial;

    public static void JouerSon(string source, double volume = 1, object? depuis = null)
    {
        if (depuis is not null && SonSpatial?.Invoke(source, volume, depuis) == true) return;
        var adresse = Medias.Adresse(source);
        if (adresse is null) { Debug.WriteLine($"Humalis : le son « {source} » est introuvable."); return; }
        joueurs.RemoveAll(j => j.Position >= (j.NaturalDuration.HasTimeSpan ? j.NaturalDuration.TimeSpan : TimeSpan.MaxValue));
        // « depuis voiture » : la balance et la baisse avec la distance, calculées par Humalis (les mêmes partout).
        var place = depuis is not null && Ecouteur is not null ? Ecouteur(depuis) : (Balance: 0.0, Volume: 1.0);
        var joueur = new MediaPlayer { Volume = Math.Max(0, Math.Min(1, volume)) * place.Volume, Balance = Math.Max(-1, Math.Min(1, place.Balance)) };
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
        catch (Exception)
        {
            try { return images[source] = Medias.Adresse(source) is { } ici && (ici.IsFile || ici.Scheme == "pack") ? ImagesHumalis.Ouvrir(ici) : null; }
            catch (Exception) { return images[source] = null; }
        }
    }

    /// <summary>Un morceau d'une image (une tuile, une case d'une bande), découpé une fois.</summary>
    private static readonly Dictionary<string, BitmapSource?> morceaux = new();
    internal static BitmapSource? Morceau(string source, int x, int y, int l, int h)
    {
        var cle = $"{source}#{x},{y},{l},{h}";
        if (morceaux.TryGetValue(cle, out var m)) return m;
        if (Image(source) is not BitmapSource image || image.PixelWidth == 0 || l <= 0 || h <= 0 || x < 0 || y < 0 || x + l > image.PixelWidth || y + h > image.PixelHeight) return null;
        var coupe = new CroppedBitmap(image, new Int32Rect(x, y, l, h));
        coupe.Freeze();
        return morceaux[cle] = coupe;
    }

    /// <summary>Une scène : le composant WPF qui dessine les formes.</summary>
    public static FrameworkElement Scene(string id, double largeur, double hauteur, Func<string> description, Func<string>? fond, bool boucle, Func<Task>? touche, Func<List<FormeJeu>> formes, bool anime = false, bool mesurer = false)
        => new SceneHumalis(id, largeur, hauteur, description, fond, boucle, touche, formes, anime, mesurer);

    /// <summary>
    /// « par-dessus la scene » : la scène et, au-dessus, une grille aux neuf places, à ${MARGE_PAR_DESSUS} points du
    /// bord. En haut et au milieu, les éléments s'empilent de haut en bas ; en bas, le premier écrit est au bord. Le fond de
    /// la grille est vide : le doigt et la souris passent à la scène, sauf sur les éléments.
    /// </summary>
    public static FrameworkElement ParDessus(FrameworkElement scene, params (string Place, UIElement?[] Elements)[] places)
    {
        var cadre = new CadreSceneHumalis(scene);
        // Les rangées du haut et du bas à la hauteur de leur contenu, celle du milieu prend le reste.
        var dessus = new Grid { Margin = new Thickness(${MARGE_PAR_DESSUS}) };
        dessus.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
        dessus.RowDefinitions.Add(new RowDefinition { Height = new GridLength(1, GridUnitType.Star) });
        dessus.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
        foreach (var (place, elements) in places)
        {
            var horizontal = place.EndsWith("gauche") ? HorizontalAlignment.Left : place.EndsWith("droite") ? HorizontalAlignment.Right : HorizontalAlignment.Center;
            var vertical = place.StartsWith("haut") ? VerticalAlignment.Top : place.StartsWith("bas") ? VerticalAlignment.Bottom : VerticalAlignment.Center;
            Panel pile = vertical == VerticalAlignment.Bottom ? new DockPanel { LastChildFill = false } : new StackPanel();
            pile.HorizontalAlignment = horizontal;
            pile.VerticalAlignment = vertical;
            var premier = true;
            foreach (var e in elements)
            {
                if (e is null) continue;
                if (e is FrameworkElement fe)
                {
                    fe.HorizontalAlignment = horizontal;
                    if (!premier) fe.Margin = vertical == VerticalAlignment.Bottom ? new Thickness(fe.Margin.Left, fe.Margin.Top, fe.Margin.Right, fe.Margin.Bottom + ${ESPACE_PAR_DESSUS}) : new Thickness(fe.Margin.Left, fe.Margin.Top + ${ESPACE_PAR_DESSUS}, fe.Margin.Right, fe.Margin.Bottom);
                }
                if (pile is DockPanel) DockPanel.SetDock(e, Dock.Bottom);
                pile.Children.Add(e);
                premier = false;
            }
            Grid.SetRow(pile, vertical == VerticalAlignment.Top ? 0 : vertical == VerticalAlignment.Bottom ? 2 : 1);
            dessus.Children.Add(pile);
        }
        cadre.Children.Add(dessus);
        return cadre;
    }

    /// <summary>La case d'une vue de dessus (« vue de dessus de 160 par 160 en bas a gauche »).</summary>
    public static FrameworkElement CaseVueDessus(string scene, int rang, double largeur, double hauteur, double largeurScene)
        => new CaseVueDessusHumalis(scene, rang, largeur, hauteur, largeurScene);

    /// <summary>« a chaque image » : 60 pas par seconde tant que la page est ouverte.</summary>
    public static IDisposable Boucle(Func<Task> pas, Func<bool>? actif = null) => new BoucleDeJeu(pas, actif);

    internal static event Action? Image60;
    internal static void Avancer() => Image60?.Invoke();
}

/// <summary>60 pas par seconde, quel que soit l'écran ; rattrape 5 pas au plus par image, puis ralentit.</summary>
public sealed class BoucleDeJeu : IDisposable, ISuspendre
{
    private const double Duree = 1000.0 / 60.0;
    private readonly Func<Task> pas;
    private readonly Func<bool>? actif;
    private readonly Stopwatch horloge = Stopwatch.StartNew();
    private double dernier = -1;
    private double reste;
    private bool fini;
    private bool suspendue;

    /// <summary>Page couverte : la partie attend.</summary>
    public void Suspendre() => suspendue = true;
    public void Reprendre() => suspendue = false;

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
        if (suspendue || Application.Current?.MainWindow is { IsActive: false, WindowState: WindowState.Minimized } || (actif is not null && !Effet.SansSuivre(actif)))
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
            JeuHumalis.PrendreLaSouris(n == 1);
            var tPas = MesuresHumalis.MaintenantMs(); // @mesures
            var tache = pas();
            MesuresHumalis.NoterLogique(MesuresHumalis.MaintenantMs() - tPas); // @mesures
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

/// <summary>Une scène : garde les proportions écrites et suit la largeur de la page ; 60 pas par seconde si elle a des
/// animations ou des particules.</summary>
public sealed class SceneHumalis : FrameworkElement, IVueARefaire
{
    private const double Duree = 1000.0 / 60.0;

    /// <summary>Pour le Narrateur : la scène est une image, nommée par sa description ; son image intérieure reste cachée.</summary>
    protected override AutomationPeer OnCreateAutomationPeer() => new PairScene(this);
    private sealed class PairScene : FrameworkElementAutomationPeer
    {
        public PairScene(FrameworkElement scene) : base(scene) { }
        protected override AutomationControlType GetAutomationControlTypeCore() => AutomationControlType.Image;
        protected override string GetClassNameCore() => "SceneHumalis";
        protected override bool IsControlElementCore() => true;
        protected override List<AutomationPeer>? GetChildrenCore() => null;
    }
    private readonly string id;
    private readonly double largeur, hauteur;
    private readonly Func<string>? fond;
    private readonly Func<List<FormeJeu>> formes;
    private readonly Func<Task>? touche;
    private readonly EtatScene etat;
    private readonly Stopwatch horloge = Stopwatch.StartNew();
    private List<FormeJeu> dernieres = new();
    private string? fondLu;
    private readonly bool mesurer; // @mesures

    public SceneHumalis(string id, double largeur, double hauteur, Func<string> description, Func<string>? fond, bool boucle, Func<Task>? touche, Func<List<FormeJeu>> formes, bool anime = false, bool mesurer = false)
    {
        this.id = id;
        this.mesurer = mesurer; // @mesures
        this.largeur = largeur;
        this.hauteur = hauteur;
        this.fond = fond;
        this.formes = formes;
        this.touche = touche;
        etat = JeuHumalis.EtatDe(id);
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
        if (anime)
        {
            EventHandler tour = (_, _) => Avancer();
            CompositionTarget.Rendering += tour;
            Unloaded += (_, _) => CompositionTarget.Rendering -= tour;
        }
        // La souris compte pour un doigt ; un doigt sur l'écran tactile arrive par les événements « Touch ».
        MouseLeftButtonDown += (_, e) =>
        {
            if (e.StylusDevice is not null) return;
            CaptureMouse();
            Poser(-1, e.GetPosition(this));
        };
        MouseMove += (_, e) => { if (e.StylusDevice is null && JeuHumalis.DoigtDe(id).Pose) Placer(-1, e.GetPosition(this)); else if (e.StylusDevice is null) Suivre(e.GetPosition(this)); };
        MouseLeftButtonUp += (_, e) => { if (e.StylusDevice is not null) return; JeuHumalis.Lever(id, -1); ReleaseMouseCapture(); };
        LostMouseCapture += (_, _) => JeuHumalis.Lever(id, -1);
        TouchDown += (_, e) => { CaptureTouch(e.TouchDevice); Poser(e.TouchDevice.Id, e.GetTouchPoint(this).Position); e.Handled = true; };
        TouchMove += (_, e) => { Placer(e.TouchDevice.Id, e.GetTouchPoint(this).Position); e.Handled = true; };
        TouchUp += (_, e) => { JeuHumalis.Lever(id, e.TouchDevice.Id); ReleaseTouchCapture(e.TouchDevice); e.Handled = true; };
        LostTouchCapture += (_, e) => JeuHumalis.Lever(id, e.TouchDevice.Id);
        Unloaded += (_, _) => { etat.Poses.Clear(); JeuHumalis.DoigtDe(id).Pose = false; };
        // Les cases des vues de dessus (« par-dessus la scene ») : la scène se redessine quand elles bougent.
        Action casesChangees = () => Dispatcher.BeginInvoke(new Action(InvalidateVisual));
        Loaded += (_, _) => CasesVueDessusHumalis.Change += casesChangees;
        Unloaded += (_, _) => CasesVueDessusHumalis.Change -= casesChangees;
    }

    private (double X, double Y) Ecran(Point p) => (p.X * largeur / Math.Max(1, ActualWidth), p.Y * hauteur / Math.Max(1, ActualHeight));

    private void Poser(int numero, Point p)
    {
        var etait = JeuHumalis.DoigtDe(id).Pose;
        var (x, y) = Ecran(p);
        JeuHumalis.Poser(id, numero, x, y);
        if (!etait && touche is not null) UI.Lancer(touche);
    }

    private void Placer(int numero, Point p)
    {
        var (x, y) = Ecran(p);
        JeuHumalis.Poser(id, numero, x, y);
    }

    /// <summary>La souris qui passe, sans bouton : « point » la suit, sans poser de doigt.</summary>
    private void Suivre(Point p)
    {
        var (x, y) = Ecran(p);
        var d = JeuHumalis.DoigtDe(id);
        d.X = x;
        d.Y = y;
    }

    private void Relire()
    {
        dernieres = formes();
        fondLu = fond?.Invoke();
        Camera();
        foreach (var f in dernieres) if (f.Genre == 'u') JeuHumalis.PlacesDesCartes[f.Carte] = (f.X, f.Y);
        InvalidateVisual();
    }

    /// <summary>La caméra : le coin du monde montré en haut à gauche, et le zoom. Sans caméra, le monde est la scène.</summary>
    private void Camera()
    {
        var cam = dernieres.FindLast(f => f.Genre == 'k');
        if (cam is null) { etat.CamX = 0; etat.CamY = 0; etat.CamZ = 1; return; }
        var z = Math.Max(0.01, cam.Z);
        double vl = largeur / z, vh = hauteur / z;
        var b = JeuHumalis.Coin(cam.Suivi, "camera qui suit");
        static double Borne(double centre, double vue, double monde) => monde <= vue ? (monde - vue) / 2 : Math.Max(0, Math.Min(monde - vue, centre - vue / 2));
        etat.CamX = Borne(b.X + b.L / 2, vl, cam.L);
        etat.CamY = Borne(b.Y + b.H / 2, vh, cam.H);
        etat.CamZ = z;
    }

    /// <summary>L'horloge de la scène : 60 pas par seconde, 5 au plus par image affichée.</summary>
    private void Avancer()
    {
        var t = horloge.Elapsed.TotalMilliseconds;
        if (etat.Dernier < 0) { etat.Dernier = t; return; }
        etat.Reste += Math.Min(t - etat.Dernier, Duree * 5);
        etat.Dernier = t;
        var n = 0;
        while (etat.Reste >= Duree - 0.001 && n < 5)
        {
            etat.Reste -= Duree;
            n++;
            Pas();
        }
        if (n == 5) etat.Reste = 0;
        if (n > 0) InvalidateVisual();
    }

    /// <summary>Un pas : les sources lancent leurs gerbes, les particules vivent.</summary>
    private void Pas()
    {
        etat.Pas++;
        var vues = new HashSet<string>();
        var compte = new Dictionary<int, int>();
        foreach (var f in dernieres)
        {
            if (f.Genre != 'p') continue;
            var rang = compte.TryGetValue(f.Q, out var k) ? k : 0;
            compte[f.Q] = rang + 1;
            var cle = $"{f.Q}:{rang}";
            vues.Add(cle);
            if (!etat.Sources.TryGetValue(cle, out var source)) { etat.Sources[cle] = source = new SourceJeu(); etat.OrdreSources.Add(cle); }
            var duree = Math.Max(1.0 / 60.0, f.Duree);
            if (etat.Pas - source.Derniere < duree * 60 || JeuHumalis.Pinceau(f.Couleur ?? "#ffffff") is not Brush couleur) continue;
            source.Derniere = etat.Pas;
            var n = Math.Max(0, Math.Min(1000, (int)Math.Floor(f.Nombre)));
            for (var i = 0; i < n; i++)
            {
                var angle = etat.Hasard() * Math.PI * 2;
                var vitesse = 60 + etat.Hasard() * 120;
                source.Particules.Add(new ParticuleJeu { X = f.X, Y = f.Y, Vx = MathsExactes.Cosinus(angle) * vitesse, Vy = MathsExactes.Sinus(angle) * vitesse, Duree = duree, Couleur = couleur });
            }
        }
        foreach (var cle in etat.OrdreSources.ToArray())
        {
            if (vues.Contains(cle)) continue;
            etat.Orphelines.AddRange(etat.Sources[cle].Particules);
            etat.Sources.Remove(cle);
            etat.OrdreSources.Remove(cle);
        }
        static void Vivre(List<ParticuleJeu> liste)
        {
            foreach (var p in liste) { p.X += p.Vx / 60; p.Y += p.Vy / 60; p.Age += 1.0 / 60.0; }
            liste.RemoveAll(p => p.Age >= p.Duree);
        }
        foreach (var source in etat.Sources.Values) Vivre(source.Particules);
        Vivre(etat.Orphelines);
    }

    protected override Size MeasureOverride(Size disponible)
    {
        var l = double.IsInfinity(disponible.Width) ? largeur : disponible.Width;
        return new Size(l, l * hauteur / largeur);
    }

    protected override Size ArrangeOverride(Size finale) => new(finale.Width, finale.Width * hauteur / largeur);

    protected override void OnRender(DrawingContext dc)
    {
        var tDessin = mesurer ? MesuresHumalis.MaintenantMs() : 0; // @mesures
        var echelle = ActualWidth / largeur;
        dc.PushTransform(new ScaleTransform(echelle, echelle));
        if (fondLu is not null && JeuHumalis.Pinceau(fondLu) is Brush f) dc.DrawRectangle(f, null, new Rect(0, 0, largeur, hauteur));
        else dc.DrawRectangle(Brushes.Transparent, null, new Rect(0, 0, largeur, hauteur));
        var ppp = VisualTreeHelper.GetDpi(this).PixelsPerDip;
        var camera = new TransformGroup();
        camera.Children.Add(new TranslateTransform(-etat.CamX, -etat.CamY));
        camera.Children.Add(new ScaleTransform(etat.CamZ, etat.CamZ));
        dc.PushTransform(camera);
        PeindreFormes(dc, (etat.CamX, etat.CamY, largeur / etat.CamZ, hauteur / etat.CamZ), 1 / Math.Max(0.01, echelle * etat.CamZ), ppp);
        dc.Pop();
        dc.Pop();
        VuesDessus(dc, ppp);
        // @mesures:debut
        if (mesurer)
        {
            var appels = dernieres.Count(f => f.Genre != 'k' && f.Genre != 'd');
            MesuresHumalis.EnregistrerImage(id, MesuresHumalis.MaintenantMs() - tDessin, appels, 0, 0);
        }
        // @mesures:fin
    }

    /// <summary>
    /// Les vues de dessus : toute la scène (ou le monde de la caméra) réduite dans sa case, et un cadre blanc autour de
    /// ce que voit la caméra. La case est posée par « par-dessus la scene » (CaseVueDessusHumalis).
    /// </summary>
    private void VuesDessus(DrawingContext dc, double ppp)
    {
        var monde = dernieres.FindLast(f => f.Genre == 'k');
        double ml = Math.Max(1, monde?.L ?? largeur), mh = Math.Max(1, monde?.H ?? hauteur);
        foreach (var f in dernieres)
        {
            if (f.Genre != 'd' || !CasesVueDessusHumalis.Cadre(id, f.Q, out var n)) continue;
            var r = new Rect(n.X * ActualWidth, n.Y * ActualHeight, n.L * ActualWidth, n.H * ActualHeight);
            if (r.Width <= 0 || r.Height <= 0) continue;
            dc.PushClip(new RectangleGeometry(r));
            dc.DrawRectangle(fondLu is not null && JeuHumalis.Pinceau(fondLu) is Brush fondCase ? fondCase : new SolidColorBrush(Color.FromArgb(184, 16, 20, 26)), null, r);
            var s = Math.Min(r.Width / ml, r.Height / mh);
            var transformation = new TransformGroup();
            transformation.Children.Add(new ScaleTransform(s, s));
            transformation.Children.Add(new TranslateTransform(r.X + (r.Width - ml * s) / 2, r.Y + (r.Height - mh * s) / 2));
            dc.PushTransform(transformation);
            PeindreFormes(dc, (0, 0, ml, mh), 1 / Math.Max(0.01, s), ppp);
            dc.DrawRectangle(null, new Pen(Brushes.White, 2 / s), new Rect(etat.CamX, etat.CamY, largeur / etat.CamZ, hauteur / etat.CamZ));
            dc.Pop();
            dc.Pop();
        }
    }

    /// <summary>Les formes, dans l'ordre du dessin, dans le repère déjà posé ; « vue » : ce qui est visible (les tuiles).</summary>
    private void PeindreFormes(DrawingContext dc, (double X, double Y, double L, double H) vue, double pixel, double ppp)
    {
        var rangs = new Dictionary<int, int>();
        foreach (var forme in dernieres)
        {
            if (forme.Genre is 'k' or 'd') continue;
            if (forme.Genre == 'u') { Tuiles(dc, forme, vue, pixel); continue; }
            if (forme.Genre == 'p')
            {
                var rang = rangs.TryGetValue(forme.Q, out var k) ? k : 0;
                rangs[forme.Q] = rang + 1;
                if (etat.Sources.TryGetValue($"{forme.Q}:{rang}", out var source)) Particules(dc, source.Particules);
                continue;
            }
            dc.PushOpacity(Math.Max(0, Math.Min(1, forme.Opacite)));
            var centre = forme.Genre is 'r' or 'i' or 'a' ? new Point(forme.X + forme.L / 2, forme.Y + forme.H / 2) : forme.Genre == 'l' ? new Point((forme.X + forme.X2) / 2, (forme.Y + forme.Y2) / 2) : new Point(forme.X, forme.Y);
            dc.PushTransform(new RotateTransform(forme.Angle * 180 / Math.PI, centre.X, centre.Y));
            Dessiner(dc, forme, ppp, etat);
            dc.Pop();
            dc.Pop();
        }
        if (etat.Orphelines.Count > 0) Particules(dc, etat.Orphelines);
    }

    private static void Particules(DrawingContext dc, List<ParticuleJeu> liste)
    {
        foreach (var p in liste)
        {
            dc.PushOpacity(Math.Max(0, 1 - p.Age / p.Duree));
            dc.DrawRectangle(p.Couleur, null, new Rect(p.X - 2, p.Y - 2, 4, 4));
            dc.Pop();
        }
    }

    /// <summary>Les tuiles visibles d'une carte de Tiled, couche après couche.</summary>
    private void Tuiles(DrawingContext dc, FormeJeu f, (double X, double Y, double L, double H) vue, double pixel)
    {
        if (!CartesHumalis.Toutes.TryGetValue(f.Carte, out var carte)) return;
        double tl = carte.LargeurTuile, th = carte.HauteurTuile;
        double vl = vue.L, vh = vue.H;
        var plusHaute = 0;
        foreach (var j in carte.Jeux) plusHaute = Math.Max(plusHaute, (int)Math.Ceiling(j.HauteurTuile / th) - 1);
        int c0 = Math.Max(0, (int)Math.Floor((vue.X - f.X) / tl)), c1 = Math.Min(carte.Colonnes - 1, (int)Math.Floor((vue.X + vl - f.X) / tl));
        int r0 = Math.Max(0, (int)Math.Floor((vue.Y - f.Y) / th)), r1 = Math.Min(carte.Lignes - 1, (int)Math.Floor((vue.Y + vh - f.Y) / th) + plusHaute);
        for (var i = 0; i < carte.Couches.Length; i++)
        {
            var couche = carte.Couches[i];
            if (!couche.Visible || couche.Opacite <= 0) continue;
            var cases = JeuHumalis.Cases(f.Carte, i, couche);
            dc.PushOpacity(couche.Opacite);
            for (var r = r0; r <= r1; r++)
            {
                for (var c = c0; c <= c1; c++)
                {
                    var n = cases[r * carte.Colonnes + c];
                    if (n == 0) continue;
                    JeuTuiles? jeu = null;
                    foreach (var j in carte.Jeux) if (j.Premier <= n) jeu = j;
                    if (jeu is null) continue;
                    var k = n - jeu.Premier;
                    var sx = jeu.Marge + (k % jeu.Colonnes) * (jeu.LargeurTuile + jeu.Espacement);
                    var sy = jeu.Marge + (k / jeu.Colonnes) * (jeu.HauteurTuile + jeu.Espacement);
                    if (JeuHumalis.Morceau(jeu.Image, (int)sx, (int)sy, (int)jeu.LargeurTuile, (int)jeu.HauteurTuile) is not BitmapSource tuile) continue;
                    // Un pixel d'écran de plus : pas de fine ligne entre deux tuiles voisines.
                    dc.DrawImage(tuile, new Rect(f.X + c * tl, f.Y + (r + 1) * th - jeu.HauteurTuile, jeu.LargeurTuile + pixel, jeu.HauteurTuile + pixel));
                }
            }
            dc.Pop();
        }
    }

    private static void Dessiner(DrawingContext dc, FormeJeu f, double ppp, EtatScene etat)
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
            case 'a':
            {
                // Une bande d'images : chaque case a les proportions de la taille écrite.
                if (f.Source is null || JeuHumalis.Image(f.Source) is not BitmapSource bande || bande.PixelWidth == 0 || f.L <= 0 || f.H <= 0) break;
                var cote = bande.PixelHeight * f.L / f.H;
                var total = Math.Max(1, (int)(bande.PixelWidth / cote + 1e-6));
                var a = Math.Max(1, (int)Math.Floor(f.Ka));
                var b = Math.Max(a, (int)Math.Floor(f.Kb));
                var kk = Math.Min(total, a + (int)Math.Floor(etat.Pas * Math.Max(0, f.Vitesse) / 60) % (b - a + 1));
                if (JeuHumalis.Morceau(f.Source, (int)((kk - 1) * cote), 0, (int)cote, bande.PixelHeight) is BitmapSource morceau) dc.DrawImage(morceau, new Rect(f.X, f.Y, f.L, f.H));
                break;
            }
        }
    }
}

// ─── L'interface par-dessus une scène ───

${vueDessusCs()}
/// <summary>
/// Les cases des vues de dessus posées à l'écran : « <id de la scène>#<rang> » → leur cadre en parts de la scène (x, y,
/// largeur, hauteur). Lues par la scène 2d (qui se redessine) et par le rendu Direct3D.
/// </summary>
public static class CasesVueDessusHumalis
{
    private static readonly System.Collections.Concurrent.ConcurrentDictionary<string, (double X, double Y, double L, double H)> cadres = new();
    public static event Action? Change;
    public static bool Cadre(string scene, int rang, out (double X, double Y, double L, double H) cadre) => cadres.TryGetValue($"{scene}#{rang}", out cadre);
    public static void Publier(string scene, int rang, (double X, double Y, double L, double H) cadre)
    {
        var cle = $"{scene}#{rang}";
        if (cadres.TryGetValue(cle, out var avant) && avant == cadre) return;
        cadres[cle] = cadre;
        Change?.Invoke();
    }
    public static void Retirer(string scene, int rang)
    {
        if (cadres.TryRemove($"{scene}#{rang}", out _)) Change?.Invoke();
    }
}

/// <summary>La scène et son interface, l'une sur l'autre : la scène donne la taille.</summary>
public sealed class CadreSceneHumalis : Grid
{
    public FrameworkElement Scene { get; }
    public CadreSceneHumalis(FrameworkElement scene)
    {
        Scene = scene;
        Children.Add(scene);
    }
}

/// <summary>
/// La case d'une vue de dessus : une part de la largeur de la scène, bordée de blanc ; la scène y dessine sa seconde passe.
/// Son cadre est publié tant qu'elle est à l'écran ; le Narrateur la lit comme une image.
/// </summary>
public sealed class CaseVueDessusHumalis : Border
{
    private readonly string scene;
    private readonly int rang;
    private readonly double largeur, hauteur, largeurScene;
    private CadreSceneHumalis? cadre;
    public CaseVueDessusHumalis(string scene, int rang, double largeur, double hauteur, double largeurScene)
    {
        this.scene = scene;
        this.rang = rang;
        this.largeur = largeur;
        this.hauteur = hauteur;
        this.largeurScene = largeurScene;
        BorderBrush = new SolidColorBrush(Color.FromArgb(217, 255, 255, 255));
        BorderThickness = new Thickness(2);
        CornerRadius = new CornerRadius(4);
        AutomationProperties.SetName(this, "Vue de dessus");
        Loaded += (_, _) =>
        {
            DependencyObject? d = this;
            while (d is not null && d is not CadreSceneHumalis) d = VisualTreeHelper.GetParent(d);
            cadre = d as CadreSceneHumalis;
            if (cadre is not null) cadre.Scene.SizeChanged += TailleChangee;
            InvalidateMeasure();
        };
        Unloaded += (_, _) =>
        {
            if (cadre is not null) cadre.Scene.SizeChanged -= TailleChangee;
            CasesVueDessusHumalis.Retirer(scene, rang);
        };
        LayoutUpdated += (_, _) => Publier();
    }
    private void TailleChangee(object? expediteur, SizeChangedEventArgs e) => InvalidateMeasure();
    protected override Size MeasureOverride(Size contrainte)
    {
        var l = (cadre?.Scene.ActualWidth ?? 0) * largeur / Math.Max(1, largeurScene);
        base.MeasureOverride(new Size(l, l * hauteur / Math.Max(1, largeur)));
        return new Size(l, l * hauteur / Math.Max(1, largeur));
    }
    private void Publier()
    {
        if (cadre is null || !IsLoaded || cadre.Scene.ActualWidth <= 0 || cadre.Scene.ActualHeight <= 0 || ActualWidth <= 0) return;
        var r = TransformToVisual(cadre.Scene).TransformBounds(new Rect(0, 0, ActualWidth, ActualHeight));
        CasesVueDessusHumalis.Publier(scene, rang, (r.X / cadre.Scene.ActualWidth, r.Y / cadre.Scene.ActualHeight, r.Width / cadre.Scene.ActualWidth, r.Height / cadre.Scene.ActualHeight));
    }
    protected override AutomationPeer OnCreateAutomationPeer() => new PairCase(this);
    private sealed class PairCase : FrameworkElementAutomationPeer
    {
        public PairCase(CaseVueDessusHumalis c) : base(c) { }
        protected override AutomationControlType GetAutomationControlTypeCore() => AutomationControlType.Image;
        protected override string GetClassNameCore() => "VueDessusHumalis";
        protected override bool IsControlElementCore() => true;
    }
}
`;
