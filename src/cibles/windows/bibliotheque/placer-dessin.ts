/**
 * « dessinee pour 1280 par 820 » sur Windows : la mise en page du CSS (flot, flex, grille, placement absolu), au point près.
 * Les mêmes calculs que Dessin.swift (src/cibles/apple/dessin.ts), écrits sans WPF : l'essai les joue sur n'importe quel
 * système et les compare à un navigateur (tests/windows-dessin-placer.test.ts). Les styles viennent de commun/css-exact.ts.
 */
export const placerDessinCs = (passages = false) => String.raw`// Produit par Humalis : la mise en page des pages « dessinee pour », sans rien dessiner.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text.Json;

namespace Humalis;

public readonly record struct TailleDessin(double L, double H);
/// <summary>La place d'un élément. « Libre » : sa hauteur est celle de son contenu ; un pourcentage de ses enfants ne s'y mesure pas.</summary>
public readonly record struct CadreDessin(double X, double Y, double L, double H, bool Libre = false, ColonnesDessin? Colonnes = null);
/// <summary>Les colonnes d'un tableau, communes à toutes ses rangées ; « Ecart » : la place entre deux colonnes, négative si leurs traits se joignent.</summary>
public sealed class ColonnesDessin(double[] largeurs, double ecart) : IEquatable<ColonnesDessin>
{
    public double[] Largeurs => largeurs;
    public double Ecart => ecart;
    public double Total => largeurs.Sum() + Math.Max(0, largeurs.Length - 1) * ecart;
    public bool Equals(ColonnesDessin? autre) => autre is not null && autre.Ecart == ecart && autre.Largeurs.SequenceEqual(largeurs);
    public override bool Equals(object? o) => Equals(o as ColonnesDessin);
    public override int GetHashCode() => largeurs.Aggregate(ecart.GetHashCode(), HashCode.Combine);
}

/// <summary>L'échelle du dessin, et la place visible (« 100vh », « 100vw »).</summary>
public sealed record ContexteDessin(double Z, double VueL, double VueH);

/// <summary>« overflow-wrap » : un mot plus long que sa ligne, coupé en morceaux qui y tiennent ; un signe au moins par morceau.</summary>
public static class MotsDessin
{
    public static IEnumerable<string> Tailler(string mot, double large, Func<string, double> largeur)
    {
        if (largeur(mot) <= large + 0.05) { yield return mot; yield break; }
        var debuts = StringInfo.ParseCombiningCharacters(mot);
        for (var de = 0; de < debuts.Length;)
        {
            string Jusqua(int a) => mot[debuts[de]..(a < debuts.Length ? debuts[a] : mot.Length)];
            var fin = de + 1;
            while (fin < debuts.Length && largeur(Jusqua(fin + 1)) <= large + 0.05) fin++;
            yield return Jusqua(fin);
            de = fin;
        }
    }

    /// <summary>« white-space: pre-wrap » : les espaces et le retrait se gardent ; ceux où la ligne se coupe ne commencent pas la suivante.</summary>
    public static List<string> Gardees(string paragraphe, double large, bool coupe, Func<string, double> largeur)
    {
        var (lignes, ligne, mot) = (new List<string>(), "", false);
        for (var i = 0; i < paragraphe.Length;)
        {
            var debut = i;
            while (i < paragraphe.Length && paragraphe[i] == ' ') i++;
            var espaces = paragraphe[debut..i];
            debut = i;
            while (i < paragraphe.Length && paragraphe[i] != ' ') i++;
            var texte = paragraphe[debut..i];
            if (texte.Length == 0) { ligne += espaces; break; }
            if (!mot || largeur(ligne + espaces + texte) <= large + 0.05) { ligne += espaces + texte; }
            else { lignes.Add(ligne); ligne = texte; }
            mot = true;
            if (!coupe || largeur(ligne) <= large + 0.05) continue;
            var tailles = Tailler(ligne, large, largeur).ToList();
            lignes.AddRange(tailles.SkipLast(1));
            ligne = tailles[^1];
        }
        lignes.Add(ligne);
        return lignes;
    }
}

/// <summary>
/// « letter-spacing » : un texte posé lettre à lettre. Chaque lettre avance de sa largeur, du rapprochement que la police
/// demande avec la suivante, et de l'écart du CSS. La mesure et le dessin partent des mêmes avances : jamais un texte plus large
/// que sa place.
/// </summary>
public static class LettresDessin
{
    /// <summary>
    /// Ce texte peut-il se poser lettre à lettre ? Un accent écrit à part (« e » puis « ́ », comme les noms de fichiers d'un Mac) rejoint
    /// d'abord sa lettre. Null : un accent reste seul, ou l'écriture lie ses lettres ou va de droite à gauche (arabe, hébreu, hindi…) ;
    /// WPF pose alors le texte lui-même.
    /// </summary>
    public static string? Posable(string t)
    {
        if (t.Any(char.IsSurrogate)) return null;
        var uni = t.All(char.IsAscii) ? t : t.Normalize(System.Text.NormalizationForm.FormC);
        return uni.All(Seule) ? uni : null;
        static bool Seule(char c) =>
            c is not ((>= (char)0x0590 and < (char)0x10A0) or (>= (char)0x1700 and < (char)0x1D00) or (>= (char)0xA800 and < (char)0xAC00) or (>= (char)0xFB1D and < (char)0xFF00))
            && char.GetUnicodeCategory(c) is not (System.Globalization.UnicodeCategory.NonSpacingMark or System.Globalization.UnicodeCategory.SpacingCombiningMark or System.Globalization.UnicodeCategory.EnclosingMark or System.Globalization.UnicodeCategory.Format);
    }

    public static double[] Avances(string t, double taille, double ecart, Func<char, double> avance, Func<char, char, double> crenage)
    {
        var a = new double[t.Length];
        for (var i = 0; i < t.Length; i++) a[i] = (avance(t[i]) + (i + 1 < t.Length ? crenage(t[i], t[i + 1]) : 0)) * taille + ecart;
        return a;
    }

    /// <summary>« text-underline-offset », ou la place qu'un navigateur donne au trait : juste sous la ligne de base. En points, sous elle.</summary>
    public static double PlaceDuTrait(double? voulue, double epais) => voulue ?? Math.Max(1, Math.Ceiling(epais / 2));

    /// <summary>Le trait sous un texte s'interrompt autour des jambages (« p », « j ») au lieu de les barrer : ses morceaux, de gauche à droite.</summary>
    public static IEnumerable<(double De, double A)> Morceaux(double debut, double fin, IEnumerable<(double De, double A)> jambages, double marge)
    {
        foreach (var (de, a) in jambages.OrderBy(j => j.De))
        {
            if (de - marge > debut) yield return (debut, Math.Min(fin, de - marge));
            debut = Math.Max(debut, a + marge);
        }
        if (fin > debut) yield return (debut, fin);
    }
}

/// <summary>Une mesure du CSS : des points, un pourcentage, une part de l'écran, ou la plus grande et la plus petite de plusieurs.</summary>
public sealed class MesureDessin
{
    public double P, V, W;
    public double? C;
    public MesureDessin[]? Mx, Mn;

    /// <summary>Null : un pourcentage sans base connue vaut « auto ».</summary>
    public double? En(double? place, ContexteDessin x)
    {
        if (Mx is not null) return Mx.Select(m => m.En(place, x)).Where(v => v is not null).Max();
        if (Mn is not null) return Mn.Select(m => m.En(place, x)).Where(v => v is not null).Min();
        var t = P * x.Z + V * x.VueH / 100 + W * x.VueL / 100;
        if (C is not { } c) return t;
        return place is { } b ? t + b * c / 100 : null;
    }

    public static MesureDessin? Lire(JsonElement? lu)
    {
        if (lu is not { ValueKind: JsonValueKind.Object } j) return null;
        MesureDessin[]? Liste(string nom) => j.TryGetProperty(nom, out var l) ? l.EnumerateArray().Select(e => Lire(e)!).ToArray() : null;
        return new MesureDessin { P = Nombre(j, "p") ?? 0, C = Nombre(j, "c"), V = Nombre(j, "v") ?? 0, W = Nombre(j, "w") ?? 0, Mx = Liste("mx"), Mn = Liste("mn") };
    }

    internal static double? Nombre(JsonElement j, string nom) => j.TryGetProperty(nom, out var v) && v.ValueKind == JsonValueKind.Number ? v.GetDouble() : null;
}

/// <summary>« Af » : « repeat(auto-fill, minmax(af, 1fr)) » ; « Ft » : « auto-fit », sans colonne vide ; « Mi » : le minimum d'un « minmax(mi, …) ».</summary>
public sealed record PisteDessin(MesureDessin? M, double? Fr, double? Af, bool Ft = false, MesureDessin? Mi = null);

/// <summary>Un style d'une page dessinée, tel que le CSS résolu le donne (une écriture courte, en JSON).</summary>
public sealed partial class StyleDessine
{
    // La boîte et sa mise en page.
    public string? D, Jc, Ai, Ji, Ac, As, Js, Ta;
    public bool Ix, Col, Wr, Ab, Re, Fx, Cv, Ins, Dn;
    /// <summary>« overflow » : caché, ou qui défile de haut en bas, ou de gauche à droite.</summary>
    public bool Coupe, Defile, DefileCote;
    public double Gl, Gc;
    /// <summary>Les écarts qui suivent l'écran ou le bloc : entre les rangées, entre les colonnes.</summary>
    public MesureDessin?[]? Gm;
    /// <summary>« row-reverse », « column-reverse » ; « wrap-reverse ».</summary>
    public bool Inverse, LignesInverses;
    /// <summary>L'écart entre les rangées, ou entre les colonnes ; « place » : la taille du contenu, pour un écart en pour cent.</summary>
    public double Ecart(bool rangees, double? place, ContexteDessin x) => Gm?[rangees ? 0 : 1] is { } m ? Math.Max(0, m.En(place, x) ?? 0) : (rangees ? Gl : Gc) * x.Z;
    public PisteDessin[]? Co, Ro, Ra;
    public int? Gcs, Gce, Grs, Gre;
    public int Or;
    public double[]? Pa;
    /// <summary>L'espace intérieur d'un côté qui suit l'écran ou la largeur de la boîte ; null : celui de « Pa ».</summary>
    public MesureDessin?[]? Pm;
    /// <summary>L'espace intérieur des quatre côtés, à l'échelle.</summary>
    public double[] Interieur(double? largeur, ContexteDessin x) => Enumerable.Range(0, 4).Select(i => Pm?[i]?.En(largeur, x) is { } m ? Math.Max(0, m) : (Pa?[i] ?? 0) * x.Z).ToArray();
    /// <summary>Les quatre marges ; null : « auto ».</summary>
    public MesureDessin?[]? Ma;
    /// <summary>« width: max-content » (m) ou « fit-content » (f) : la largeur du contenu ; une place offerte ne l'étire pas.</summary>
    public string? Lk;
    public MesureDessin? La, Ha, Lm, Hm, LM, HM, To, Ri, Bo, Le, Fb, Tx, Ty, Sk;
    public double? Fg, Fs, Rt;
    /// <summary>« display: table » : « border-spacing » (colonnes, rangées), « border-collapse: collapse », « table-layout: fixed » ; une cellule posée en bas.</summary>
    public double[]? Espaces;
    /// <summary>« direction: rtl » : son contenu se range de droite à gauche. « writing-mode: vertical-… » : les lignes de son texte sont debout.</summary>
    public bool DeDroite, Debout;
    /// <summary>« column-count », « column-width » : un contenu en colonnes de journal.</summary>
    public int? NombreDeColonnes;
    /// <summary>« counter-increment » : ce qui se compte avant la liste.</summary>
    public int Compte;
    /// <summary>Le texte d'un ornement (« content: "1. " »).</summary>
    public bool Ecrit;
    public double? LargeurDeColonne;
    /// <summary>À l'impression : 1, une feuille neuve avant lui ; 2, après lui ; 4, il ne se coupe pas.</summary>
    public int Papier;
    public bool Joints, ColonnesFixes, EnBas;
    /// <summary>« anchor-name », puis « position-anchor » : l'élément nommé contre lequel se poser.</summary>
    public string? NomDAncre, Ancre;
    /// <summary>« white-space: nowrap » : la ligne ne se coupe pas.</summary>
    public bool SansRetour;
    /// <summary>« top: anchor(bottom) » : pour chaque bord (haut, droite, bas, gauche), la part de l'élément nommé d'où il se mesure.</summary>
    public double?[]? PartsDAncre;
    /// <summary>« anchor-size(width) » : la mesure (« la », « lm »…) s'ajoute à la largeur « l » ou à la hauteur « h » de l'élément nommé.</summary>
    public Dictionary<string, string>? TaillesDAncre;
    public double? SelonLAncre(string champ, MesureDessin? m, double? place, ContexteDessin x, TailleDessin? contre) =>
        // L'élément nommé n'est pas là : la mesure ne vaut rien, comme dans un navigateur.
        TaillesDAncre is null || !TaillesDAncre.TryGetValue(champ, out var dit) ? m?.En(place, x) : contre is { } c ? (m?.En(place, x) ?? 0) + (dit == "l" ? c.L : c.H) : null;
    /// <summary>L'épaisseur des quatre bords.</summary>
    public double[] BordsEp = new double[4];
    /// <summary>« @keyframes » : les étapes de l'animation de l'élément, si le CSS en donne une.</summary>
    public AnimationDessin? Animation;

    /// <summary>« largeur reglable » : le bord de la boîte se glisse, et son voisin prend la place qui reste.</summary>
    public bool Reglable;
    /// <summary>La largeur que la personne a choisie, en points du dessin ; null : celle du CSS.</summary>
    public double? Reglee;
    public StyleDessine Regler(double? largeur) { var t = Copie(); (t.Reglable, t.Reglee) = (true, largeur); return t; }

    public static readonly StyleDessine Racine = new() { D = "block" };
    /// <summary>Un élément qui prend toute la largeur, et la hauteur de son contenu.</summary>
    public static readonly StyleDessine Ligne = Lire("{\"d\":\"block\",\"la\":{\"c\":100}}");
    /// <summary>Ce qui remplit sa boîte : une icône, une image.</summary>
    public static readonly StyleDessine Plein = Lire("{\"d\":\"block\",\"la\":{\"c\":100},\"ha\":{\"c\":100}}");
    /// <summary>Ce qui ne prend aucune place.</summary>
    public static readonly StyleDessine Absent = new() { D = "none" };

    public StyleDessine Copie() => (StyleDessine)MemberwiseClone();

    public static StyleDessine Lire(string json)
    {
        using var document = JsonDocument.Parse(json);
        return LireElement(document.RootElement);
    }

    internal static StyleDessine LireElement(JsonElement j)
    {
        string? T(string nom) => j.TryGetProperty(nom, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
        bool B(string nom) => j.TryGetProperty(nom, out var v) && v.ValueKind == JsonValueKind.True;
        double? N(string nom) => MesureDessin.Nombre(j, nom);
        int? E(string nom) => N(nom) is { } n ? (int)n : null;
        MesureDessin? M(string nom) => j.TryGetProperty(nom, out var v) ? MesureDessin.Lire(v) : null;
        PisteDessin[]? P(string nom) => j.TryGetProperty(nom, out var l) ? l.EnumerateArray().Select(p => new PisteDessin(p.TryGetProperty("m", out var m) ? MesureDessin.Lire(m) : null, MesureDessin.Nombre(p, "fr"), MesureDessin.Nombre(p, "af"), p.TryGetProperty("ft", out var ft) && ft.ValueKind == JsonValueKind.True, p.TryGetProperty("mi", out var mi) ? MesureDessin.Lire(mi) : null)).ToArray() : null;
        var s = new StyleDessine
        {
            D = T("d"), Jc = T("jc"), Ai = T("ai"), Ji = T("ji"), Ac = T("ac"), As = T("as"), Js = T("js"), Ta = T("ta"),
            Ix = B("ix"), Col = B("col"), Wr = B("wr"), Ab = B("ab"), Re = B("re"), Fx = B("fx"), Cv = B("cv"), Ins = B("ins"), Dn = B("dn"), Coupe = B("oh"), Defile = B("sc"), DefileCote = B("sx"),
            Gl = N("gl") ?? 0, Gc = N("gc") ?? 0, Inverse = B("rv"), LignesInverses = B("wv"),
            Gm = j.TryGetProperty("gm", out var gm) ? gm.EnumerateArray().Select(v => MesureDessin.Lire(v)).ToArray() : null, Co = P("co"), Ro = P("ro"), Ra = P("ra"),
            Gcs = E("gcs"), Gce = E("gce"), Grs = E("grs"), Gre = E("gre"), Or = E("or") ?? 0,
            Pa = j.TryGetProperty("pa", out var pa) ? pa.EnumerateArray().Select(v => v.GetDouble()).ToArray() : null,
            Pm = j.TryGetProperty("pm", out var pm) ? pm.EnumerateArray().Select(v => MesureDessin.Lire(v)).ToArray() : null,
            Ma = j.TryGetProperty("ma", out var ma) ? ma.EnumerateArray().Select(v => MesureDessin.Lire(v)).ToArray() : null,
            Lk = T("lk"), La = M("la"), Ha = M("ha"), Lm = M("lm"), Hm = M("hm"), LM = M("lM"), HM = M("hM"),
            To = M("to"), Ri = M("ri"), Bo = M("bo"), Le = M("le"), Fb = M("fb"), Tx = M("tx"), Ty = M("ty"), Sk = M("sk"),
            Fg = N("fg"), Fs = N("fs"), Rt = N("rt"),
            SansRetour = j.TryGetProperty("nw", out var nw) && nw.ValueKind == JsonValueKind.True, NomDAncre = T("nx"), Ancre = T("xa"),
            PartsDAncre = j.TryGetProperty("xc", out var xc) ? xc.EnumerateArray().Select(v => v.ValueKind == JsonValueKind.Number ? v.GetDouble() : (double?)null).ToArray() : null,
            TaillesDAncre = j.TryGetProperty("xs", out var xs) ? xs.EnumerateObject().ToDictionary(p => p.Name, p => p.Value.GetString()!) : null,
            Ecrit = T("ct") is not null, Compte = E("nu") ?? 0, DeDroite = B("dr"), Debout = E("ev") is not null, NombreDeColonnes = E("cn"), LargeurDeColonne = N("cw"),
            Papier = E("pj") ?? 0, Espaces = j.TryGetProperty("es", out var es) ? es.EnumerateArray().Select(v => v.GetDouble()).ToArray() : null, Joints = B("cl"), ColonnesFixes = B("tf"), EnBas = B("cb"),
            Animation = j.TryGetProperty("ka", out var ka) && ka.ValueKind == JsonValueKind.Object ? AnimationDessin.Lire(ka) : null,
        };
        if (j.TryGetProperty("bd", out var bords))
        {
            var i = 0;
            foreach (var b in bords.EnumerateArray()) s.BordsEp[i++] = b.ValueKind == JsonValueKind.Array ? b[0].GetDouble() : 0;
        }
        s.LireAllure(j);
        return s;
    }

    /// <summary>Les couleurs et les textes, lus par la partie qui dessine.</summary>
    partial void LireAllure(JsonElement j);
}

/// <summary>« animation: arriver .4s ease .5s backwards » : où en est l'élément après ce temps, en secondes.</summary>
public sealed class AnimationDessin
{
    public readonly double Duree, Attente, Fois;
    public readonly double[] Courbe;
    public readonly string Sens, Garde, Cle;
    private readonly (double P, string Json, StyleDessine Style)[] etapes;

    private AnimationDessin(double duree, double attente, double[] courbe, double fois, string sens, string garde, string cle, (double P, string Json, StyleDessine Style)[] etapes)
    {
        (Duree, Attente, Courbe, Fois, Sens, Garde, Cle, this.etapes) = (duree, attente, courbe, fois, sens, garde, cle, etapes);
    }

    public static AnimationDessin? Lire(JsonElement j)
    {
        var duree = MesureDessin.Nombre(j, "d") ?? 0;
        if (duree <= 0 || !j.TryGetProperty("e", out var liste) || liste.ValueKind != JsonValueKind.Array) return null;
        var attente = MesureDessin.Nombre(j, "r") ?? 0;
        var fois = MesureDessin.Nombre(j, "n") ?? 1;
        var sens = j.TryGetProperty("v", out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() ?? "" : "";
        var garde = j.TryGetProperty("f", out var f) && f.ValueKind == JsonValueKind.String ? f.GetString() ?? "" : "";
        var courbe = j.TryGetProperty("c", out var c) && c.ValueKind == JsonValueKind.Array
            ? c.EnumerateArray().Select(x => x.GetDouble()).ToArray()
            : new[] { 0.25, 0.1, 0.25, 1.0 };
        if (courbe.Length < 4) courbe = new[] { 0.25, 0.1, 0.25, 1.0 };
        var etapes = liste.EnumerateArray().Select(e =>
        {
            var p = MesureDessin.Nombre(e, "p") ?? 0;
            var sj = e.GetProperty("s");
            return (p, sj.GetRawText(), StyleDessine.LireElement(sj));
        }).ToArray();
        return etapes.Length == 0 ? null : new AnimationDessin(duree, attente, courbe, fois, sens, garde, j.GetRawText(), etapes);
    }

    public bool Finie(double temps) => Fois > 0 && temps >= Attente + Duree * Fois;

    public double EvaluerCourbe(double x)${passages ? ' => CourbeDe(x, Courbe);\n    internal static double CourbeDe(double x, double[] Courbe)' : ''}
    {
        if (x <= 0) return 0;
        if (x >= 1) return 1;
        double x1 = Courbe[0], y1 = Courbe[1], x2 = Courbe[2], y2 = Courbe[3];
        if (Math.Abs(x1 - y1) < 1e-6 && Math.Abs(x2 - y2) < 1e-6) return x;
        double Bx(double t) => ((1 - 3 * x2 + 3 * x1) * t * t * t) + ((3 * x2 - 6 * x1) * t * t) + (3 * x1 * t);
        double Dx(double t) => (3 * (1 - 3 * x2 + 3 * x1) * t * t) + (2 * (3 * x2 - 6 * x1) * t) + (3 * x1);
        double By(double t) => ((1 - 3 * y2 + 3 * y1) * t * t * t) + ((3 * y2 - 6 * y1) * t * t) + (3 * y1 * t);
        var t0 = x;
        for (var i = 0; i < 6; i++)
        {
            var err = Bx(t0) - x;
            if (Math.Abs(err) < 1e-6) return By(t0);
            var d = Dx(t0);
            if (Math.Abs(d) < 1e-6) break;
            t0 = Math.Clamp(t0 - err / d, 0, 1);
        }
        double bas = 0, haut = 1;
        t0 = x;
        for (var i = 0; i < 12; i++)
        {
            var val = Bx(t0);
            if (Math.Abs(val - x) < 1e-6) break;
            if (val < x) bas = t0; else haut = t0;
            t0 = (bas + haut) / 2;
        }
        return By(t0);
    }

    public StyleDessine A(double temps, StyleDessine repos)
    {
        if (temps < Attente && Garde != "backwards" && Garde != "both") return repos;
        if (Finie(temps) && Garde != "forwards" && Garde != "both") return repos;
        var fait = Math.Max(0.0, (temps - Attente) / Duree);
        if (Fois > 0) fait = Math.Min(fait, Fois);
        var tour = Fois > 0 && fait >= Fois ? (int)Math.Max(0, Math.Ceiling(fait) - 1) : (int)Math.Floor(fait);
        var inverse = (Sens == "reverse" || Sens == "alternate-reverse") != ((Sens == "alternate" || Sens == "alternate-reverse") && tour % 2 == 1);
        var part = fait - tour;
        if (inverse) part = 1.0 - part;
        var k = 0;
        for (var i = 0; i < etapes.Length; i++) if (etapes[i].P <= part) k = i;
        k = Math.Clamp(k, 0, Math.Max(0, etapes.Length - 2));
        var de = etapes[k];
        var vers = etapes[Math.Min(k + 1, etapes.Length - 1)];
        var ici = vers.P > de.P ? Math.Clamp((part - de.P) / (vers.P - de.P), 0.0, 1.0) : 1.0;
        var doux = inverse ? 1.0 - EvaluerCourbe(1.0 - ici) : EvaluerCourbe(ici);
        if (doux <= 1e-5) return de.Style;
        if (doux >= 1.0 - 1e-5) return vers.Style;
        return EntreStyles(de.Json, vers.Json, doux);
    }

    private static readonly Dictionary<string, JsonElement> ValeursRepos = CreerValeursRepos();
    private static Dictionary<string, JsonElement> CreerValeursRepos()
    {
        using var doc = JsonDocument.Parse("{${passages ? String.raw`\"fo\":[{\"c\":[0,0,0,0]}],` : ''}\"op\":1.0,\"ro2\":0.0,\"ec\":[1.0,1.0],\"mt\":[1.0,0.0,0.0,1.0],\"tx\":{\"p\":0.0},\"ty\":{\"p\":0.0},\"pa\":[0.0,0.0,0.0,0.0],\"ar\":[0.0,0.0,0.0,0.0]}");
        return doc.RootElement.EnumerateObject().ToDictionary(p => p.Name, p => p.Value.Clone());
    }

    public static StyleDessine EntreStyles(string deJson, string versJson, double part${passages ? ', Func<string, double>? chemin = null' : ''})
    {
        using var docDe = JsonDocument.Parse(deJson);
        using var docVers = JsonDocument.Parse(versJson);
        var de = docDe.RootElement;
        var vers = docVers.RootElement;
        using var flux = new System.IO.MemoryStream();
        using (var w = new Utf8JsonWriter(flux))
        {
            w.WriteStartObject();
            var cles = new HashSet<string>();
            foreach (var p in vers.EnumerateObject()) cles.Add(p.Name);
            foreach (var p in de.EnumerateObject()) if (ValeursRepos.ContainsKey(p.Name)) cles.Add(p.Name);
            foreach (var cle in cles)
            {
                if (cle == "ka") continue;
                var aExiste = de.TryGetProperty(cle, out var a) || ValeursRepos.TryGetValue(cle, out a);
                var bExiste = vers.TryGetProperty(cle, out var b) || ValeursRepos.TryGetValue(cle, out b);
                if (!bExiste) continue;
                w.WritePropertyName(cle);
                if (!aExiste) b.WriteTo(w);
                else EcrireMilieu(w, a, b, ${passages ? 'chemin?.Invoke(cle) ?? ' : ''}part);
            }
            w.WriteEndObject();
        }
        using var resultat = JsonDocument.Parse(flux.GetBuffer().AsMemory(0, (int)flux.Length));
        return StyleDessine.LireElement(resultat.RootElement);
    }

    private static bool EstLongueur(JsonElement o)
    {
        if (o.ValueKind != JsonValueKind.Object) return false;
        var vide = true;
        foreach (var p in o.EnumerateObject())
        {
            vide = false;
            if ((p.Name != "p" && p.Name != "c" && p.Name != "v" && p.Name != "w") || p.Value.ValueKind != JsonValueKind.Number) return false;
        }
        return !vide;
    }

    private static bool MemesCles(JsonElement a, JsonElement b)
    {
        var ca = new HashSet<string>();
        foreach (var p in a.EnumerateObject()) ca.Add(p.Name);
        var n = 0;
        foreach (var p in b.EnumerateObject()) { if (!ca.Contains(p.Name)) return false; n++; }
        return n == ca.Count;
    }

    private static void EcrireMilieu(Utf8JsonWriter w, JsonElement a, JsonElement b, double part)
    {
        if (a.ValueKind == JsonValueKind.Number && b.ValueKind == JsonValueKind.Number)
        {
            var va = a.GetDouble();
            var vb = b.GetDouble();
            w.WriteNumberValue(va + (vb - va) * part);
            return;
        }
        if (a.ValueKind == JsonValueKind.Array && b.ValueKind == JsonValueKind.Array && a.GetArrayLength() == b.GetArrayLength())
        {
            w.WriteStartArray();
            var ea = a.EnumerateArray();
            var eb = b.EnumerateArray();
            while (ea.MoveNext() && eb.MoveNext()) EcrireMilieu(w, ea.Current, eb.Current, part);
            w.WriteEndArray();
            return;
        }
        if (EstLongueur(a) && EstLongueur(b))
        {
            w.WriteStartObject();
            foreach (var cle in new[] { "p", "c", "v", "w" })
            {
                var ha = a.TryGetProperty(cle, out var va);
                var hb = b.TryGetProperty(cle, out var vb);
                if (!ha && !hb) continue;
                var na = ha ? va.GetDouble() : 0.0;
                var nb = hb ? vb.GetDouble() : 0.0;
                w.WriteNumber(cle, na + (nb - na) * part);
            }
            w.WriteEndObject();
            return;
        }
        if (a.ValueKind == JsonValueKind.Object && b.ValueKind == JsonValueKind.Object && MemesCles(a, b))
        {
            w.WriteStartObject();
            foreach (var p in b.EnumerateObject())
            {
                w.WritePropertyName(p.Name);
                EcrireMilieu(w, a.GetProperty(p.Name), p.Value, part);
            }
            w.WriteEndObject();
            return;
        }
        b.WriteTo(w);
    }
}

/// <summary>Un enfant d'une boîte, tel que la mise en page le voit. Une mesure absente : l'élément choisit la sienne.</summary>
public interface IElementDessin
{
    /// <summary>Null : un élément qui ne vient pas du CSS ; il se place comme un mot dans une ligne.</summary>
    StyleDessine? Style { get; }
    TailleDessin Mesurer(double? l, double? h);
    /// <summary>La ligne de base de son premier texte, depuis son haut.</summary>
    double LigneDeBase(double? l, double? h);
    /// <summary>La place que son contenu demande au moins : la hauteur qu'il prend dans cette largeur, ou la largeur de son plus long mot.</summary>
    double Minimum(bool hauteur, double? l);
    /// <summary>La largeur de la boîte qui le contient : son espace intérieur en pourcentage s'y mesure.</summary>
    void Contenir(double? largeur);
    /// <summary>Une image : sans largeur choisie, elle garde la sienne au lieu de prendre toute la place.</summary>
    bool Remplace => false;
    /// <summary>Les cellules d'une rangée de tableau.</summary>
    IReadOnlyList<IElementDessin> Cellules => Array.Empty<IElementDessin>();
    /// <summary>Le tableau donne à sa rangée la largeur de ses colonnes.</summary>
    void PoserColonnes(ColonnesDessin? colonnes) { }
}

/// <summary>Le bord d'une boîte « largeur reglable » : à droite (1), à gauche (-1), ou aucun (0) sans voisin à côté d'elle ; et ses limites.</summary>
public sealed record BordDessin(int Rang, int Cote, double Min, double Max);
public sealed record PlacesDessin(TailleDessin Taille, List<(int Rang, CadreDessin Cadre)> Places, List<BordDessin>? Bords = null);

/// <summary>La place de chaque enfant d'une boîte, comme un navigateur la calcule.</summary>
public sealed class PlacerDessin(StyleDessine s, ContexteDessin x, IReadOnlyList<IElementDessin> sub)
{
    /// <summary>La hauteur vient du contenu, ou de « min-height » : elle place les enfants, mais leurs pourcentages ne s'y mesurent pas.</summary>
    private bool hauteurMinimale;
    /// <summary>La largeur de la boîte qui contient celle-ci.</summary>
    public double? Contenant { get; init; }
    /// <summary>Une image : sa taille en pixels, zéro tant qu'elle n'est pas arrivée ; null pour une boîte ordinaire.</summary>
    public (double L, double H)? Naturelle { get; init; }
    /// <summary>Pour une rangée de tableau : les colonnes qu'elle partage avec les autres.</summary>
    public ColonnesDessin? Colonnes { get; init; }
    private double? HauteurDe(StyleDessine? t, double? h) => t?.Ha?.En(hauteurMinimale ? null : h, x);

    private sealed record Disposition(double L, double H, List<(int Rang, CadreDessin Cadre)> Places);

    private double Borner(double v, MesureDessin? mini, MesureDessin? maxi, double? place)
    {
        if (maxi?.En(place, x) is { } haut) v = Math.Min(v, haut);
        if (mini?.En(place, x) is { } bas) v = Math.Max(v, bas);
        return v;
    }

    private static double? Moins(double? v, double n) => v is { } a ? Math.Max(0, a - n) : null;

    /// <summary>
    /// La boîte d'une image : sa taille naturelle, réduite ou agrandie dans ses proportions par les limites du CSS. Une seule dimension
    /// choisie donne l'autre. Sans largeur choisie, elle ne dépasse pas la boîte qui la contient, comme le veut la feuille de base du site.
    /// </summary>
    private PlacesDessin Image(double? l, double? h, (double L, double H) n)
    {
        var pa = s.Interieur(Contenant ?? l, x);
        var bd = s.BordsEp.Select(v => v * x.Z).ToArray();
        double horiz = pa[1] + pa[3] + bd[1] + bd[3], vert = pa[0] + pa[2] + bd[0] + bd[2];
        double maxL = s.LM?.En(Contenant, x) ?? double.PositiveInfinity, maxH = s.HM?.En(null, x) ?? double.PositiveInfinity;
        if (s.La is null && Contenant is { } place) maxL = Math.Min(maxL, Math.Max(0, place - Marges(s, place)[1] - Marges(s, place)[3]));
        double minL = Math.Max(horiz, s.Lm?.En(Contenant, x) ?? 0), minH = Math.Max(vert, s.Hm?.En(null, x) ?? 0);
        double Large(double v) => Math.Max(minL, Math.Min(maxL, v));
        double Haute(double v) => Math.Max(minH, Math.Min(maxH, v));
        var rapport = s.Rt is > 0 and { } choisi ? choisi : n.L > 0 && n.H > 0 ? n.L / n.H : 0;
        double w, t;
        if ((l ?? s.La?.En(Contenant, x)) is { } w0)
        {
            w = Large(w0);
            t = Haute((h ?? s.Ha?.En(null, x)) ?? (rapport > 0 ? Math.Max(0, w - horiz) / rapport + vert : vert));
        }
        else if ((h ?? s.Ha?.En(null, x)) is { } h0)
        {
            t = Haute(h0);
            w = Large(Math.Max(0, t - vert) * rapport + horiz);
        }
        else
        {
            double nl = n.L * x.Z, nh = rapport > 0 ? nl / rapport : 0, k = 1;
            if (nl > 0 && nh > 0)
            {
                k = Math.Min(1, Math.Min(Math.Max(0, maxL - horiz) / nl, Math.Max(0, maxH - vert) / nh));
                if (k == 1) k = Math.Max(1, Math.Max((minL - horiz) / nl, (minH - vert) / nh));
            }
            (w, t) = (Large(nl * k + horiz), Haute(nh * k + vert));
        }
        var places = new List<(int, CadreDessin)>();
        for (var i = 0; i < sub.Count; i++) places.Add((i, new CadreDessin(pa[3] + bd[3], pa[0] + bd[0], Math.Max(0, w - horiz), Math.Max(0, t - vert))));
        return new PlacesDessin(new TailleDessin(w, t), places);
    }

    public PlacesDessin Calculer(double? voulueL, double? voulueH, bool libre = false)
    {
        if (Naturelle is { } naturelle) return Image(voulueL, voulueH, naturelle);
        hauteurMinimale = libre;
        var pa = s.Interieur(Contenant ?? voulueL, x);
        var bd = s.BordsEp.Select(v => v * x.Z).ToArray();
        double horiz = pa[1] + pa[3] + bd[1] + bd[3], vert = pa[0] + pa[2] + bd[0] + bd[2];
        // La boîte parente a déjà résolu largeur et hauteur : une taille proposée est la taille voulue.
        var w = voulueL ?? s.La?.En(null, x);
        var h = voulueH ?? s.Ha?.En(null, x);
        // Une boîte ne descend jamais sous son espace intérieur et ses bords, même dans une place trop petite, ou nulle.
        if (w is { } l0) w = Math.Max(horiz, Borner(l0, s.Lm, s.LM, null));
        // « aspect-ratio » : sans hauteur donnée, elle suit la largeur.
        if (h is null && s.Rt is > 0 and { } r && w is { } l1) h = l1 / r;
        if (h is { } h0) h = Math.Max(vert, Borner(h0, s.Hm, s.HM, null));
        var dedans = Disposer(Moins(w, horiz), Moins(h, vert));
        // Une hauteur minimale compte comme une hauteur : on dispose à nouveau, ses enfants s'en servent.
        if (h is null)
        {
            var voulue = Borner(dedans.H + vert, s.Hm, s.HM, null);
            if (voulue != dedans.H + vert) { h = voulue; hauteurMinimale = true; dedans = Disposer(Moins(w, horiz), Math.Max(0, voulue - vert)); }
        }
        if (w is null)
        {
            var voulue = Borner(dedans.L + horiz, s.Lm, s.LM, null);
            if (voulue != dedans.L + horiz) { w = voulue; dedans = Disposer(Math.Max(0, voulue - horiz), Moins(h, vert)); }
        }
        double tw = w ?? dedans.L + horiz, th = h ?? dedans.H + vert;
        // Un tableau ne descend jamais sous ses colonnes ni sous ses rangées, même dans une place plus petite.
        if (s.D == "table") (tw, th) = (Math.Max(tw, dedans.L + horiz), Math.Max(th, dedans.H + vert));
        // Le contenu d'un bouton : centré en hauteur dans la place libre, comme dans un navigateur.
        var centre = s.Cv ? Math.Max(0, th - vert - dedans.H) / 2 : s.EnBas ? Math.Max(0, th - vert - dedans.H) : 0;
        double ox = pa[3] + bd[3], oy = pa[0] + bd[0];
        var places = dedans.Places.Select(p => (p.Rang, p.Cadre with { X = p.Cadre.X + ox, Y = p.Cadre.Y + oy + centre })).ToList();
        PlacerAbsolus(places, tw, th, bd, new CadreDessin(pa[3] + bd[3], pa[0] + bd[0], Math.Max(0, tw - pa[1] - pa[3] - bd[1] - bd[3]), Math.Max(0, th - pa[0] - pa[2] - bd[0] - bd[2])));
        // « transform: translate(…) » : un pourcentage vise la taille de l'élément lui-même.
        for (var i = 0; i < places.Count; i++)
        {
            var (rang, c) = places[i];
            if (sub[rang].Style is { } t && (t.Tx is not null || t.Ty is not null)) places[i] = (rang, c with { X = c.X + (t.Tx?.En(c.L, x) ?? 0), Y = c.Y + (t.Ty?.En(c.H, x) ?? 0) });
        }
        return new PlacesDessin(new TailleDessin(tw, th), places, Bords(places, Math.Max(0, tw - horiz)));
    }

    // ─── « largeur reglable » ───

    /// <summary>Le côté du voisin et les limites de chaque boîte réglable. Des boîtes empilées n'ont pas de bord.</summary>
    private List<BordDessin>? Bords(List<(int Rang, CadreDessin Cadre)> places, double place)
    {
        List<BordDessin>? bords = null;
        foreach (var (rang, b) in places)
        {
            if (sub[rang].Style is not { Reglable: true } t) continue;
            var voisins = places.Where(p => p.Rang != rang && sub[p.Rang].Style is not { Ab: true } && p.Cadre.L > 0 && p.Cadre.Y < b.Y + b.H - 1 && p.Cadre.Y + p.Cadre.H > b.Y + 1).Select(p => p.Cadre).ToList();
            var cote = b.L <= 0 ? 0 : voisins.Any(v => v.X >= b.X + b.L - 1) ? 1 : voisins.Any(v => v.X + v.L <= b.X + 1) ? -1 : 0;
            var (min, max) = Limites(rang, t, place);
            (bords ??= new()).Add(new BordDessin(rang, cote, min, max));
        }
        return bords;
    }

    /// <summary>De son minimum (120 points sans « min-width ») à son maximum, en laissant à chaque voisin le sien.</summary>
    private (double Min, double Max) Limites(int rang, StyleDessine t, double place)
    {
        double Mini(StyleDessine? e, int? colonne) => Math.Max(e?.Lm?.En(place, x) is > 0 and { } v ? v : 120 * x.Z, colonne is { } c && s.Co is { } co && c < co.Length ? co[c].Mi?.En(place, x) ?? 0 : 0);
        var flot = Flot();
        int? Colonne(int i) => s.D == "grid" && s.Co is { Length: > 0 } co && co[0].Af is null && flot.Count <= co.Length ? flot.IndexOf(i) : null;
        var min = Mini(t, Colonne(rang));
        double marges = Marges(t, place) is var mt ? mt[1] + mt[3] : 0;
        var autres = flot.Where(i => i != rang).Sum(i => { var m = Marges(sub[i].Style, place); return Mini(sub[i].Style, Colonne(i)) + m[1] + m[3]; });
        var libre = place - marges - autres - (flot.Count - 1) * s.Ecart(false, place, x);
        return (min, Math.Max(min, Math.Min(t.LM?.En(place, x) ?? double.PositiveInfinity, libre)));
    }

    private double? LargeurReglee(int rang, StyleDessine? t, double? place)
    {
        // Seule dans sa ligne, elle garde la largeur du CSS.
        if (t is not { Reglable: true, Reglee: { } voulue } || place is not { } l || Flot().Count < 2) return null;
        var (min, max) = Limites(rang, t, l);
        return Math.Clamp(voulue * x.Z, min, max);
    }

    /// <summary>
    /// « position: sticky » : de combien l'élément descend pour rester à « haut » du bord de la zone qui défile. Sa boîte y commence à
    /// « boite » ; il y est à « y », et ne la quitte jamais par le bas.
    /// </summary>
    public static double Collage(double haut, double boite, double y, double h, double hauteurBoite) => Math.Clamp(haut - boite - y, 0, Math.Max(0, hauteurBoite - y - h));

    private List<int> Flot() => Enumerable.Range(0, sub.Count).Where(i => sub[i].Style is not { Ab: true } && sub[i].Style?.D != "none").ToList();

    /// <summary>La place que le contenu demande au moins, espace intérieur et bords compris (« min-width: auto » d'un élément flexible).</summary>
    public double Minimum(bool hauteur, double? l)
    {
        // Une image se réduit en largeur ; sa hauteur est celle qu'elle prend.
        if (Naturelle is { } n) return hauteur ? Image(l, null, n).Taille.H : 0;
        var pa = s.Interieur(Contenant ?? l, x);
        double horiz = pa[1] + pa[3] + (s.BordsEp[1] + s.BordsEp[3]) * x.Z, vert = pa[0] + pa[2] + (s.BordsEp[0] + s.BordsEp[2]) * x.Z;
        if (hauteur) return Disposer(Moins(l, horiz), null).H + vert;
        if (s.D == "table") return horiz + Tableau(null, null, Flot(), true).L;
        double Chacun(int i)
        {
            var t = sub[i].Style;
            var m = Marges(t, null);
            var voulue = t?.La?.En(null, x) ?? (t is { Coupe: true } or { Defile: true } or { DefileCote: true } ? 0 : sub[i].Minimum(false, null));
            return Borner(voulue, t?.Lm, t?.LM, null) + m[1] + m[3];
        }
        var lus = Flot().Select(Chacun).ToList();
        if (lus.Count == 0) return horiz;
        // Une rangée d'un seul tenant : tous côte à côte ; sinon, le plus large.
        return horiz + (s.D == "rangee" ? lus.Sum() : s.D == "flex" && !s.Col && !s.Wr ? lus.Sum() + (lus.Count - 1) * s.Ecart(false, null, x) : lus.Max());
    }

    private Disposition Disposer(double? w, double? h)
    {
        foreach (var e in sub) if (e.Style?.Pm is not null || e.Remplace) e.Contenir(w);
        var flot = Flot();
        // « order » : l'ordre de la rangée ou de la grille ; à égalité, celui de la page.
        if (s.D is "flex" or "grid" && flot.Any(i => (sub[i].Style?.Or ?? 0) != 0)) flot = flot.OrderBy(i => sub[i].Style?.Or ?? 0).ToList();
        if (!s.DeDroite) return Ranger(w, h, flot);
        // De droite à gauche : tout se place comme de gauche à droite, puis se retourne.
        miroir = true;
        Disposition d;
        try { d = Ranger(w, h, flot); } finally { miroir = false; }
        var large = w is null || s.D == "table" ? d.L : w.Value;
        return d with { Places = d.Places.Select(p => (p.Rang, p.Cadre with { X = large - p.Cadre.X - p.Cadre.L })).ToList() };
    }
    private bool miroir;
    /// <summary>L'alignement écrit vaut pour l'écran ; retourné, un texte aligné à gauche se place à la fin.</summary>
    private string? Aligne => !miroir ? s.Ta : s.Ta switch { "e" => "s", "c" => "c", _ => "e" };

    private Disposition Ranger(double? w, double? h, List<int> flot)
    {
        return s.D switch { "flex" => Flex(w, h, flot), "grid" => Grille(w, h, flot), "table" => Tableau(w, h, flot, false), "rangee" => Rangee(h, flot), _ => w is { } place && (s.NombreDeColonnes ?? s.LargeurDeColonne) is not null ? Journal(place, flot) : Bloc(w, h, flot) };
    }

    /// <summary>« column-count: 3 » : le contenu coule d'une colonne à l'autre, toutes à peu près de la même hauteur ; un élément n'est jamais coupé en deux.</summary>
    private Disposition Journal(double w, List<int> flot)
    {
        var ecart = s.Ecart(false, w, x);
        var n = Math.Max(1, Math.Min(s.NombreDeColonnes ?? int.MaxValue, s.LargeurDeColonne is { } l ? Math.Max(1, (int)((w + ecart) / (l * x.Z + ecart))) : int.MaxValue));
        var large = (w - (n - 1) * ecart) / n;
        var d = Bloc(large, null, flot);
        if (n == 1 || d.Places.Count == 0) return d;
        // Ce qui se touche en hauteur (une ligne) reste ensemble.
        var bandes = new List<List<(int Rang, CadreDessin Cadre)>>();
        var bas = double.NegativeInfinity;
        foreach (var p in d.Places.OrderBy(p => p.Cadre.Y))
        {
            if (p.Cadre.Y < bas - 0.01) bandes[^1].Add(p); else bandes.Add(new() { p });
            bas = Math.Max(bas, p.Cadre.Y + p.Cadre.H);
        }
        double Haut(int k) => k == 0 ? 0 : bandes[k].Min(p => p.Cadre.Y);
        double Fin(int k) => bandes[k].Max(p => p.Cadre.Y + p.Cadre.H);
        // Le premier de chaque colonne, si aucune ne dépasse cette hauteur.
        List<int> Remplir(double limite)
        {
            var lus = new List<int> { 0 };
            for (var k = 1; k < bandes.Count; k++) if (Fin(k) - Haut(lus[^1]) > limite + 0.01) lus.Add(k);
            return lus;
        }
        var petite = Enumerable.Range(0, bandes.Count).Max(k => Fin(k) - Haut(k));
        var grande = Math.Max(petite, d.H);
        if (Remplir(petite).Count <= n) grande = petite;
        else for (var i = 0; i < 40; i++) { var m = (petite + grande) / 2; if (Remplir(m).Count > n) petite = m; else grande = m; }
        var debuts = Remplir(grande);
        var places = new List<(int, CadreDessin)>();
        for (var k = 0; k < bandes.Count; k++)
        {
            var colonne = debuts.FindLastIndex(q => q <= k);
            foreach (var (rang, c) in bandes[k]) places.Add((rang, c with { X = c.X + colonne * (large + ecart), Y = c.Y - Haut(debuts[colonne]) }));
        }
        var haute = Enumerable.Range(0, debuts.Count).Max(c => Fin((c + 1 < debuts.Count ? debuts[c + 1] : bandes.Count) - 1) - Haut(debuts[c]));
        return new Disposition(w, Math.Max(haute, d.H - Haut(debuts[^1])), places);
    }

    private double[] Marges(StyleDessine? t, double? place) => t?.Ma is { } m ? Enumerable.Range(0, 4).Select(c => m[Cote(c)]?.En(place, x) ?? 0).ToArray() : new double[4];
    private int Cote(int c) => miroir && c % 2 == 1 ? 4 - c : c;
    private bool Auto(StyleDessine? t, int cote) => t?.Ma is { } m && m[Cote(cote)] is null;

    // ─── Le flot normal ───

    private Disposition Bloc(double? w, double? h, List<int> flot)
    {
        var places = new List<(int, CadreDessin)>();
        double y = 0, largeur = 0, margeBas = 0;
        // Un élément en ligne et ses marges de gauche et de droite (l'icône d'un bouton et son écart).
        var ligne = new List<(int Rang, TailleDessin T, double G, double D)>();
        void ViderLigne()
        {
            if (ligne.Count == 0) return;
            var lignes = new List<List<(int Rang, TailleDessin T, double G, double D)>> { new() };
            double cumul = 0;
            foreach (var it in ligne)
            {
                var large = it.T.L + it.G + it.D;
                if (w is { } place && cumul + large > place + 0.5 && lignes[^1].Count > 0) { lignes.Add(new()); cumul = 0; }
                lignes[^1].Add(it);
                cumul += large;
            }
            foreach (var l in lignes)
            {
                double total = l.Sum(e => e.T.L + e.G + e.D), haut = l.Max(e => e.T.H);
                var cx = w is { } place ? Aligne switch { "c" => (place - total) / 2, "e" => place - total, _ => 0 } : 0;
                // Centrés sur la hauteur de la ligne : l'icône d'un bouton suit son texte, comme sur le site. Le texte d'un ornement (« 1. ») suit la première ligne.
                foreach (var (rang, t, g, d) in l)
                {
                    cx += g;
                    places.Add((rang, new CadreDessin(cx, y + (sub[rang].Style is { Ecrit: true } && haut > t.H * 1.6 ? 0 : (haut - t.H) / 2), t.L, t.H, HauteurDe(sub[rang].Style, h) is null)));
                    cx += t.L + d;
                }
                y += haut;
                largeur = Math.Max(largeur, total);
            }
            ligne.Clear();
            margeBas = 0;
        }
        foreach (var i in flot)
        {
            var t = sub[i].Style;
            var m = Marges(t, w);
            var fh = HauteurDe(t, h);
            if (t is null || t.Ix)
            {
                var voulue = t?.La?.En(w, x);
                var taille = sub[i].Mesurer(voulue, fh);
                if (voulue is null && w is { } place && taille.L > place) taille = sub[i].Mesurer(place, fh);
                ligne.Add((i, taille, m[3], m[1]));
                continue;
            }
            ViderLigne();
            var pris = sub[i].Mesurer(t.La?.En(w, x) ?? (sub[i].Remplace || t.Lk is not null ? null : Moins(w, m[1] + m[3])), fh);
            if (t.Lk == "f" && Moins(w, m[1] + m[3]) is { } offerte && pris.L > offerte) pris = sub[i].Mesurer(offerte, fh);
            var ox = m[3];
            if (w is { } la && Auto(t, 3))
            {
                var reste = la - pris.L - m[1];
                ox = Auto(t, 1) ? reste / 2 : reste;
            }
            // La fusion des marges, comme le CSS : la plus grande de deux positives, la plus négative de deux négatives, sinon
            // leur somme. La marge du bas d'avant est déjà comptée.
            var fusion = margeBas >= 0 && m[0] >= 0 ? Math.Max(margeBas, m[0]) : margeBas < 0 && m[0] < 0 ? Math.Min(margeBas, m[0]) : margeBas + m[0];
            y += fusion - margeBas;
            places.Add((i, new CadreDessin(ox, y, pris.L, pris.H, fh is null)));
            y += pris.H + m[2];
            margeBas = m[2];
            largeur = Math.Max(largeur, pris.L + m[1] + m[3]);
        }
        ViderLigne();
        return new Disposition(largeur, y, places);
    }

    // ─── Flex ───

    private sealed class ItemFlex
    {
        public int Rang;
        public StyleDessine? T;
        public double[] M = new double[4];
        /// <summary>La taille d'où il part (« flex-basis »), et la même dans ses bornes.</summary>
        public double Depart;
        public double Mp, Mc, Base, Taille, Ct;
        public double? FixeC, FixeP, Plancher;
        public bool Etire;
        /// <summary>« flex-grow », « flex-shrink ».</summary>
        public double Fg, Fs = 1;
    }

    private Disposition Flex(double? w, double? h, List<int> flot)
    {
        var colonne = s.Col;
        double? principal = colonne ? h : w, croise = colonne ? w : h;
        double ecartP = s.Ecart(colonne, principal, x), ecartC = s.Ecart(!colonne, croise, x);
        TailleDessin Mesurer(int i, double? p, double? c) => colonne ? sub[i].Mesurer(c, p) : sub[i].Mesurer(p, c);
        double AxeP(TailleDessin t) => colonne ? t.H : t.L;
        double AxeC(TailleDessin t) => colonne ? t.L : t.H;
        var aligne = s.Ai ?? "x";
        var items = flot.Select(i =>
        {
            var t = sub[i].Style;
            var m = Marges(t, w);
            double mp = colonne ? m[0] + m[2] : m[1] + m[3], mc = colonne ? m[1] + m[3] : m[0] + m[2];
            var fixeP = colonne ? HauteurDe(t, h) : t?.La?.En(w, x);
            var fixeC = colonne ? t?.La?.En(w, x) : HauteurDe(t, h);
            if (fixeC is { } donnee) fixeC = Borner(donnee, colonne ? t!.Lm : t!.Hm, colonne ? t.LM : t.HM, croise);
            var etire = (t?.As ?? aligne) == "x" && (colonne ? t?.La : t?.Ha) is null && !(colonne && t?.Lk is not null) && !Auto(t, colonne ? 3 : 0) && !Auto(t, colonne ? 1 : 2);
            // « largeur reglable » : la largeur choisie, qui ne grandit ni ne rétrécit.
            var reglee = colonne ? null : LargeurReglee(i, t, w);
            if (reglee is not null) fixeP = reglee;
            double depart;
            double? plancher = null;
            if (reglee is { } choisie) depart = choisie;
            else if (t?.Fb?.En(principal, x) is { } b && !(t.Fb.C == 0 && principal is null)) depart = b;
            else if (fixeP is { } fp) depart = fp;
            else
            {
                var cx = fixeC ?? (colonne && etire ? Moins(croise, mc) : null);
                var mesure = Mesurer(i, null, cx);
                if (colonne && cx is null && croise is { } large && AxeC(mesure) > large - mc) mesure = Mesurer(i, null, AuContenu(i, t, large - mc));
                depart = AxeP(mesure);
            }
            // Partie de zéro ou d'une taille trop petite, une boîte a toujours son espace intérieur et ses bords.
            depart = Math.Max(depart, Autour(t, colonne, colonne ? croise : principal));
            // « flex: 1 » part de zéro, mais jamais sous ce que son contenu demande.
            if (t?.Fb is not null && principal is not null && reglee is null) plancher = Plancher(i, t, colonne, fixeP, fixeC ?? (sub[i].Remplace && !etire ? null : Moins(croise, mc)));
            var dansSesBornes = Borner(Math.Max(depart, plancher ?? 0), colonne ? t?.Hm : t?.Lm, colonne ? t?.HM : t?.LM, principal);
            return new ItemFlex { Rang = i, T = t, M = m, Mp = mp, Mc = mc, Depart = depart, Base = dansSesBornes, Taille = dansSesBornes, Plancher = plancher, FixeP = fixeP, FixeC = fixeC, Etire = etire, Fg = reglee is null ? t?.Fg ?? 0 : 0, Fs = reglee is null ? t?.Fs ?? 1 : 0 };
        }).ToList();
        // « largeur reglable » : son voisin prend toute la place qui reste, sauf si le CSS a déjà choisi qui s'étire.
        var regle = colonne || principal is null || s.Wr ? -1 : items.FindIndex(k => k.T is { Reglable: true });
        if (regle >= 0 && items.Count > 1 && !items.Where((k, n) => n != regle).Any(k => k.Fg > 0))
        {
            var v = items[regle + 1 < items.Count ? regle + 1 : regle - 1];
            v.Plancher = Plancher(v.Rang, v.T, false, null, v.FixeC ?? Moins(croise, v.Mc));
            (v.Fg, v.Fs, v.Depart) = (1, 1, 0);
            v.Base = v.Taille = Borner(v.Plancher.Value, v.T?.Lm, v.T?.LM, principal);
        }

        // Les lignes : une seule, sauf « flex-wrap: wrap ».
        var lignes = new List<List<ItemFlex>> { new() };
        if (s.Wr && principal is { } limite)
        {
            double cumul = 0;
            foreach (var it in items)
            {
                var t = it.Base + it.Mp;
                if (lignes[^1].Count > 0 && cumul + ecartP + t > limite + 0.5) { lignes.Add(new()); cumul = 0; }
                cumul += (lignes[^1].Count == 0 ? 0 : ecartP) + t;
                lignes[^1].Add(it);
            }
        }
        else lignes[0] = items;

        var places = new List<(int, CadreDessin)>();
        double cy = 0, largeurP = 0;
        var hauteurs = new List<double>();
        for (var nl = 0; nl < lignes.Count; nl++)
        {
            var l = lignes[nl];
            if (l.Count == 0) continue;
            var ecarts = (l.Count - 1) * ecartP;
            if (principal is { } total) Etirer(l, total - ecarts, colonne, principal, croise);
            foreach (var k in l)
            {
                var cx = k.FixeC ?? (colonne && k.Etire ? Moins(croise, k.Mc) : null);
                var mesure = Mesurer(k.Rang, k.Taille, cx);
                if (colonne && cx is null && croise is { } large && AxeC(mesure) > large - k.Mc) mesure = Mesurer(k.Rang, k.Taille, AuContenu(k.Rang, k.T, large - k.Mc));
                k.Ct = k.FixeC ?? AxeC(mesure);
            }
            var hl = l.Max(k => k.Ct + k.Mc);
            if (lignes.Count == 1 && croise is { } entiere) hl = entiere;
            foreach (var k in l) if (k.Etire) k.Ct = Math.Max(Autour(k.T, !colonne, w), Borner(Math.Max(0, hl - k.Mc), colonne ? k.T?.Lm : k.T?.Hm, colonne ? k.T?.LM : k.T?.HM, croise));
            var utilise = ecarts + l.Sum(k => k.Taille + k.Mp);
            var reste = (principal ?? utilise) - utilise;
            // Les marges « auto » prennent la place libre.
            int avantAuto = colonne ? 0 : 3, apresAuto = colonne ? 2 : 1;
            var autos = l.Sum(k => (Auto(k.T, avantAuto) ? 1 : 0) + (Auto(k.T, apresAuto) ? 1 : 0));
            var parAuto = autos == 0 ? 0 : Math.Max(0, reste) / autos;
            if (autos > 0) reste = 0;
            double debut = 0, entre = ecartP, place = Math.Max(0, reste);
            switch (s.Jc)
            {
                case "e": debut = reste; break;
                case "c": debut = reste / 2; break;
                case "b": if (l.Count > 1) entre += place / (l.Count - 1); break;
                case "a": debut = place / l.Count / 2; entre += place / l.Count; break;
                case "v": debut = place / (l.Count + 1); entre += place / (l.Count + 1); break;
            }
            // Les lignes de base, si des éléments s'alignent sur elles.
            var bases = colonne ? new() : l.Where(k => (k.T?.As ?? aligne) == "l").ToDictionary(k => k, k => sub[k.Rang].LigneDeBase(k.Taille, null));
            var baseMax = bases.Count == 0 ? 0 : bases.Max(p => p.Value + p.Key.M[0]);
            var pos = debut;
            foreach (var k in l)
            {
                if (Auto(k.T, s.Inverse ? apresAuto : avantAuto)) pos += parAuto;
                pos += k.M[avantAuto];
                var debutC = colonne ? k.M[3] : k.M[0];
                bool autoAvant = Auto(k.T, colonne ? 3 : 0), autoApres = Auto(k.T, colonne ? 1 : 2);
                var cpos = autoAvant || autoApres ? debutC + (autoAvant ? Math.Max(0, hl - k.Ct - k.Mc) / (autoApres ? 2 : 1) : 0) : (k.T?.As ?? aligne) switch
                {
                    "e" => hl - k.Ct - (colonne ? k.M[1] : k.M[2]),
                    "c" => (hl - k.Ct - k.Mc) / 2 + debutC,
                    "l" => bases.TryGetValue(k, out var b) ? baseMax - b : debutC,
                    _ => debutC,
                };
                places.Add((k.Rang, colonne ? new CadreDessin(cy + cpos, pos, k.Ct, k.Taille, principal is null && HauteurDe(k.T, h) is null) : new CadreDessin(pos, cy + cpos, k.Taille, k.Ct, !k.Etire && k.FixeC is null)));
                pos += k.Taille + k.M[apresAuto] + entre;
                if (Auto(k.T, s.Inverse ? avantAuto : apresAuto)) pos += parAuto;
            }
            largeurP = Math.Max(largeurP, utilise);
            hauteurs.Add(hl);
            cy += hl + (nl < lignes.Count - 1 ? ecartC : 0);
        }
        var croiseTotal = hauteurs.Sum() + Math.Max(0, hauteurs.Count - 1) * ecartC;
        double toute = colonne ? croise ?? croiseTotal : principal ?? largeurP, haute = colonne ? principal ?? largeurP : croise ?? croiseTotal;
        // « row-reverse », « wrap-reverse » : la même rangée, vue dans un miroir ; chaque marge reste de son côté.
        if (s.Inverse || s.LignesInverses)
        {
            bool deCote = colonne ? s.LignesInverses : s.Inverse, deHaut = colonne ? s.Inverse : s.LignesInverses;
            for (var n = 0; n < places.Count; n++)
            {
                var (rang, c) = places[n];
                var m = Marges(sub[rang].Style, w);
                places[n] = (rang, c with { X = deCote ? toute - c.X - c.L + m[3] - m[1] : c.X, Y = deHaut ? haute - c.Y - c.H + m[0] - m[2] : c.Y });
            }
        }
        return new Disposition(toute, haute, places);
    }

    /// <summary>L'espace intérieur et les bords d'un élément, en hauteur ou en largeur : sa taille ne descend jamais dessous.</summary>
    private double Autour(StyleDessine? t, bool vertical, double? largeur) => t?.Interieur(largeur, x) is not { } p ? 0 : p[vertical ? 0 : 1] + p[vertical ? 2 : 3] + (t.BordsEp[vertical ? 0 : 1] + t.BordsEp[vertical ? 2 : 3]) * x.Z;

    /// <summary>Un élément à la largeur de son contenu, dans une place trop étroite : toute la place, mais jamais moins que son plus long mot.</summary>
    private double AuContenu(int i, StyleDessine? t, double place) => Math.Max(Math.Max(0, place), t is { Coupe: true } or { Defile: true } or { DefileCote: true } ? 0 : sub[i].Minimum(false, null));

    /// <summary>« min-width: auto », « min-height: auto » : un élément flexible ne rétrécit pas sous son contenu, sauf s'il défile ou se coupe.</summary>
    private double Plancher(int i, StyleDessine? t, bool colonne, double? fixe, double? travers)
    {
        if (t is { Coupe: true } or { Defile: true } or { DefileCote: true } || (colonne ? t?.Hm : t?.Lm) is not null) return 0;
        var contenu = sub[i].Minimum(colonne, colonne ? travers : null);
        return fixe is { } f ? Math.Min(f, contenu) : contenu;
    }

    /// <summary>
    /// Comme en CSS : la place qui reste (ou qui manque) se partage selon flex-grow (ou flex-shrink et la base). Un élément qui
    /// atteint sa largeur maximale ou minimale s'y arrête, et le reste va aux autres. Un bouton ne descend pas sous sa largeur
    /// naturelle (« min-width: auto »).
    /// </summary>
    private void Etirer(List<ItemFlex> l, double place, bool colonne, double? principal, double? croise)
    {
        (double Bas, double Haut) Bornes(ItemFlex k) => (Math.Max(Autour(k.T, colonne, colonne ? croise : principal),
            (colonne ? k.T?.Hm : k.T?.Lm)?.En(principal, x) ?? (!colonne && k.T is { Ins: true } ? k.Base : k.Plancher ??= Plancher(k.Rang, k.T, colonne, k.FixeP, k.FixeC ?? (sub[k.Rang].Remplace && !k.Etire ? null : Moins(croise, k.Mc))))),
            (colonne ? k.T?.HM : k.T?.LM)?.En(principal, x) ?? double.PositiveInfinity);
        var grandit = l.Sum(k => k.Base + k.Mp) < place;
        // Ce qui rétrécit est le contenu : l'espace intérieur et les bords n'y comptent pas.
        double Part(ItemFlex k) => grandit ? k.Fg : k.Fs * Math.Max(0, k.Depart - Autour(k.T, colonne, colonne ? croise : principal));
        var libres = l.Where(k => Part(k) > 0).ToList();
        while (libres.Count > 0)
        {
            var reste = place - l.Sum(k => k.Mp) - l.Sum(k => libres.Contains(k) ? k.Depart : k.Taille);
            var parts = libres.Sum(Part);
            // Des parts dont la somme est sous 1 (« flex-grow: .5 ») ne prennent que cette fraction de la place.
            if (grandit && parts < 1) reste *= parts;
            if (grandit ? reste <= 0 : reste >= 0) { foreach (var k in libres) k.Taille = k.Depart; reste = 0; }
            else foreach (var k in libres) k.Taille = k.Depart + reste * Part(k) / parts;
            double depasse = 0;
            var bornes = libres.ToDictionary(k => k, Bornes);
            foreach (var k in libres)
            {
                var voulue = k.Taille;
                k.Taille = Math.Max(bornes[k].Bas, Math.Min(bornes[k].Haut, Math.Max(0, voulue)));
                depasse += k.Taille - voulue;
            }
            // Trop donné : ceux qui sont à leur minimum s'arrêtent là ; trop peu : ceux qui sont à leur maximum.
            if (Math.Abs(depasse) < 0.001) return;
            libres = libres.Where(k => depasse > 0 ? k.Taille > bornes[k].Bas : k.Taille < bornes[k].Haut).ToList();
        }
    }

    // ─── Tableau ───

    /// <summary>
    /// La largeur des colonnes d'un tableau, comme un navigateur la calcule : une colonne ne descend pas sous son plus long mot, garde la
    /// largeur ou la part donnée à l'une de ses cellules, et la place en plus suit la largeur de son contenu. « place » absente : le contenu.
    /// </summary>
    private double[] LargeursDesColonnes(List<List<IElementDessin>> rangees, double? voulue)
    {
        var n = rangees.Count == 0 ? 0 : rangees.Max(r => r.Count);
        double[] mini = new double[n], maxi = new double[n];
        var fixe = new bool[n];
        var part = new double?[n];
        var figees = s.ColonnesFixes && voulue is not null;
        foreach (var r in figees ? rangees.Take(1) : rangees)
            for (var k = 0; k < r.Count; k++)
            {
                var t = r[k].Style;
                var donnee = t?.La?.En(null, x);
                if (t?.La?.C is { } pc) part[k] = Math.Max(part[k] ?? 0, pc);
                if (figees) { if (donnee is { } d) { fixe[k] = true; maxi[k] = Math.Max(maxi[k], d); } continue; }
                var etroite = Math.Max(t is { Coupe: true } or { Defile: true } or { DefileCote: true } ? 0 : r[k].Minimum(false, null), t?.Lm?.En(null, x) ?? 0);
                mini[k] = Math.Max(mini[k], etroite);
                if (donnee is not null) fixe[k] = true;
                maxi[k] = Math.Max(maxi[k], Math.Max(etroite, donnee ?? r[k].Mesurer(null, null).L));
            }
        if (voulue is not { } place) return maxi;
        var l = (double[])maxi.Clone();
        var reste = place;
        var toutes = Enumerable.Range(0, n).ToList();
        foreach (var k in toutes) if (part[k] is { } p) { l[k] = Math.Max(mini[k], place * p / 100); reste -= l[k]; }
        var libres = toutes.Where(k => part[k] is null).ToList();
        List<int> donnees = libres.Where(k => fixe[k]).ToList(), autos = libres.Where(k => !fixe[k]).ToList();
        // De leur contenu le plus étroit à leur contenu entier, au prorata de ce qui les sépare.
        void Entre(List<int> lesquelles, double dans)
        {
            var ecart = lesquelles.Sum(k => maxi[k] - mini[k]);
            var part0 = ecart > 0 ? Math.Clamp((dans - lesquelles.Sum(k => mini[k])) / ecart, 0, 1) : 0;
            foreach (var k in lesquelles) l[k] = mini[k] + (maxi[k] - mini[k]) * part0;
        }
        void Grandir(List<int> lesquelles, double plus)
        {
            var somme = lesquelles.Sum(k => l[k]);
            foreach (var k in lesquelles) l[k] += somme > 0 ? plus * l[k] / somme : plus / lesquelles.Count;
        }
        if (figees)
        {
            var plus = Math.Max(0, reste - donnees.Sum(k => maxi[k]));
            if (autos.Count > 0) foreach (var k in autos) l[k] = plus / autos.Count;
            else if (libres.Count > 0) Grandir(donnees, plus);
            else if (n > 0) Grandir(toutes, reste);
        }
        else
        {
            var plus = reste - libres.Sum(k => maxi[k]);
            if (plus >= 0) { if (n > 0) Grandir(autos.Count > 0 ? autos : donnees.Count > 0 ? donnees : toutes, plus); }
            else if (reste >= donnees.Sum(k => maxi[k]) + autos.Sum(k => mini[k])) Entre(autos, reste - donnees.Sum(k => maxi[k]));
            else { foreach (var k in autos) l[k] = mini[k]; Entre(donnees, reste - autos.Sum(k => mini[k])); }
        }
        return l;
    }

    /// <summary>« etroit » : la plus petite largeur que le tableau accepte.</summary>
    private Disposition Tableau(double? w, double? h, List<int> flot, bool etroit)
    {
        var rangees = flot.Where(i => sub[i].Style?.D == "rangee").ToDictionary(i => i, i => sub[i].Cellules.Where(e => e.Style is not { D: "none" } and not { Ab: true }).ToList());
        var rangs = flot.Where(rangees.ContainsKey).ToList();
        var listes = rangs.Select(i => rangees[i]).ToList();
        // « border-collapse: collapse » : deux traits voisins n'en font qu'un, et celui du bord se pose sur celui du tableau.
        var une = listes.FirstOrDefault()?.FirstOrDefault()?.Style?.BordsEp ?? new double[4];
        double Rentre(int cote) => s.Joints ? Math.Min(une[cote], s.BordsEp[cote]) * x.Z : 0;
        var ecartC = s.Joints ? -Math.Min(une[1], une[3]) * x.Z : (s.Espaces?[0] ?? 0) * x.Z;
        var ecartL = s.Joints ? -Math.Min(une[0], une[2]) * x.Z : (s.Espaces?[1] ?? 0) * x.Z;
        double bordC = s.Joints ? -Rentre(3) : ecartC, bordL = s.Joints ? -Rentre(0) : ecartL, finL = s.Joints ? -Rentre(2) : ecartL;
        var autour = bordC + (s.Joints ? -Rentre(1) : ecartC);
        var n = listes.Count == 0 ? 0 : listes.Max(l => l.Count);
        var entreElles = Math.Max(0, n - 1) * ecartC;
        if (etroit)
        {
            var seules = flot.Where(i => !rangees.ContainsKey(i)).Select(i => sub[i].Minimum(false, null)).DefaultIfEmpty(0).Max();
            return new Disposition(Math.Max(seules, LargeursDesColonnes(listes, s.ColonnesFixes ? null : 0).Sum() + entreElles + (n > 0 ? autour : 0)), 0, new());
        }
        var colonnes = new ColonnesDessin(LargeursDesColonnes(listes, w is { } place ? Math.Max(0, place - autour - entreElles) : null), ecartC);
        var large = Math.Max(w ?? 0, colonnes.Total + (n > 0 ? autour : 0));
        var hautes = new Dictionary<int, double>();
        foreach (var i in flot)
        {
            var fixe = sub[i].Style?.Ha?.En(null, x);
            if (!rangees.ContainsKey(i)) { hautes[i] = sub[i].Mesurer(large, fixe).H; continue; }
            sub[i].PoserColonnes(colonnes);
            hautes[i] = Math.Max(sub[i].Mesurer(colonnes.Total, null).H, fixe ?? 0);
        }
        // Une hauteur donnée au tableau : ses rangées la partagent au prorata de la leur.
        var ecartsL = rangs.Count == 0 ? 0 : bordL + (rangs.Count - 1) * ecartL + finL;
        var leurs = rangs.Sum(i => hautes[i]);
        if (h is { } haut && haut - hautes.Values.Sum() - ecartsL is > 0 and var plus && leurs > 0) foreach (var i in rangs) hautes[i] *= 1 + plus / leurs;
        var places = new List<(int, CadreDessin)>();
        double y = 0;
        var commence = false;
        foreach (var i in flot)
        {
            if (rangees.ContainsKey(i))
            {
                y += commence ? ecartL : bordL;
                commence = true;
                places.Add((i, new CadreDessin(bordC, y, colonnes.Total, hautes[i], false, colonnes)));
            }
            else places.Add((i, new CadreDessin(0, y, large, hautes[i], true)));
            y += hautes[i];
        }
        if (commence) y += finL;
        return new Disposition(large, Math.Max(h ?? 0, y), places);
    }

    /// <summary>Une rangée de tableau : ses cellules ont la largeur de leur colonne, et toutes la même hauteur.</summary>
    private Disposition Rangee(double? h, List<int> flot)
    {
        var siennes = Colonnes ?? new ColonnesDessin(flot.Select(i => sub[i].Mesurer(null, null).L).ToArray(), 0);
        double Large(int k) => k < siennes.Largeurs.Length ? siennes.Largeurs[k] : 0;
        var haute = h ?? flot.Select((i, k) => Math.Max(sub[i].Mesurer(Large(k), null).H, sub[i].Style?.Ha?.En(null, x) ?? 0)).DefaultIfEmpty(0).Max();
        var places = new List<(int, CadreDessin)>();
        double debut = 0;
        for (var k = 0; k < flot.Count; k++)
        {
            places.Add((flot[k], new CadreDessin(debut, 0, Large(k), haute, sub[flot[k]].Style?.Ha is null)));
            debut += Large(k) + siennes.Ecart;
        }
        return new Disposition(siennes.Total, haute, places);
    }

    // ─── Grille ───

    private sealed record CaseGrille(int Rang, StyleDessine? T, int C, int Nc, int L, int Nl);

    /// <summary>
    /// Les colonnes « auto » d'une grille trop étroite, comme en CSS : chacune part de son contenu minimal, puis la place restante
    /// se partage à parts égales, sans dépasser son contenu écrit sur une seule ligne.
    /// </summary>
    private static double[] PistesAuto(double[] minis, double[] maxis, double place)
    {
        var tailles = minis.Zip(maxis, Math.Min).ToArray();
        var reste = place - tailles.Sum();
        var ouvertes = Enumerable.Range(0, tailles.Length).Where(k => tailles[k] < Math.Max(minis[k], maxis[k])).ToList();
        while (reste > 0.5 && ouvertes.Count > 0)
        {
            var part = reste / ouvertes.Count;
            foreach (var k in ouvertes)
            {
                var ajout = Math.Min(part, Math.Max(minis[k], maxis[k]) - tailles[k]);
                tailles[k] += ajout;
                reste -= ajout;
            }
            ouvertes = ouvertes.Where(k => tailles[k] < Math.Max(minis[k], maxis[k]) - 0.5).ToList();
        }
        return tailles;
    }

    /// <summary>Les parts (« fr ») d'une grille. Une part trop petite pour son plancher s'y arrête, et les autres se partagent le reste.</summary>
    private static void Partager(double[] tailles, List<int> parts, Func<int, double> fr, Dictionary<int, double> planchers, double libre)
    {
        while (parts.Count > 0)
        {
            var unite = Math.Max(0, libre) / Math.Max(1, parts.Sum(fr));
            var arretees = parts.Where(k => unite * fr(k) < planchers[k]).ToList();
            if (arretees.Count == 0) { foreach (var k in parts) tailles[k] = unite * fr(k); return; }
            foreach (var k in arretees) { tailles[k] = planchers[k]; libre -= planchers[k]; parts.Remove(k); }
        }
    }

    private Disposition Grille(double? w, double? h, List<int> flot)
    {
        double ecartC = s.Ecart(false, w, x), ecartL = s.Ecart(true, h, x);
        var rien = new PisteDessin(null, null, null);
        var pistes = s.Co is { Length: > 0 } co ? co : new[] { rien };
        if (pistes[0].Af is { } af)
        {
            var mini = af * x.Z;
            var n = Math.Max(1, (int)(((w ?? mini) + ecartC) / (mini + ecartC)));
            // « auto-fit » : les colonnes sans élément disparaissent, les autres prennent leur place.
            // « auto-fit » garde les colonnes occupées : toutes, si un élément va jusqu'à la dernière (« 1 / -1 »).
            static int Large(StyleDessine? t) => t?.Gce is not { } e ? 1 : e >= 1000 ? e / 1000 : e > 0 ? Math.Max(1, e - (t.Gcs ?? e - 1)) : 1;
            if (pistes[0].Ft && !flot.Any(i => sub[i].Style?.Gce < 0)) n = Math.Min(n, Math.Max(1, Math.Max(flot.Sum(i => Large(sub[i].Style)), flot.Select(i => sub[i].Style?.Gcs is { } c ? c - 1 + Large(sub[i].Style) : 0).DefaultIfEmpty(0).Max())));
            pistes = Enumerable.Repeat(new PisteDessin(null, 1, null), n).ToArray();
        }
        var nc = pistes.Length;
        if (nc > 1) pistes = pistes.ToArray();
        var cases = new List<CaseGrille>();
        var occupe = new HashSet<(int, int)>();
        int cl = 0, cc = 0;
        // Comme un navigateur : d'abord les places entières, puis les rangées choisies, puis les autres, dans l'ordre.
        foreach (var i in flot.OrderBy(i => sub[i].Style is { Grs: not null } fixee ? fixee.Gcs is not null ? 0 : 1 : 2).ToList())
        {
            var t = sub[i].Style;
            int? debutC = t?.Gcs - 1, debutL = t?.Grs - 1;
            var nC = 1;
            if (t?.Gce is { } fin) nC = fin >= 1000 ? fin / 1000 : fin == -1 ? nc - (debutC ?? 0) : fin < 0 ? Math.Max(1, nc + fin + 1 - (debutC ?? 0)) : Math.Max(1, fin - 1 - (debutC ?? 0));
            nC = Math.Clamp(nC, 1, nc);
            var nL = t?.Gre is { } bas ? (bas >= 1000 ? bas / 1000 : Math.Max(1, bas - 1 - (debutL ?? 0))) : 1;
            // « dense » : chaque case cherche la première place libre depuis le début.
            int l = debutL ?? (s.Dn ? 0 : cl), c = debutC ?? (s.Dn || debutL is not null ? 0 : cc);
            // Une colonne déjà passée : la rangée suivante.
            if (debutL is null && debutC < cc && !s.Dn) l++;
            if (debutC is null)
            {
                while (c + nC > nc || Enumerable.Range(0, nC).Any(k => occupe.Contains((l, c + k)))) if (c + nC > nc) { c = 0; l++; } else c++;
            }
            else if (debutL is null) while (occupe.Contains((l, c))) l++;
            for (var a = 0; a < nL; a++) for (var b = 0; b < nC; b++) occupe.Add((l + a, c + b));
            cases.Add(new CaseGrille(i, t, c, nC, l, nL));
            if (debutL is null) { cl = l; cc = c + nC; }
        }
        // « largeur reglable » : sa colonne suit la largeur choisie.
        foreach (var c in cases) if (nc > 1 && c.Nc == 1 && LargeurReglee(c.Rang, c.T, w) is { } reglee) { var m = Marges(c.T, w); pistes[c.C] = new PisteDessin(new MesureDessin { P = (reglee + m[1] + m[3]) / x.Z }, null, null); }
        // Les colonnes.
        var largeurs = new double[nc];
        double totalFr = 0;
        for (var k = 0; k < nc; k++)
        {
            // « minmax(320px, 600px) » part de son minimum.
            if (pistes[k].M?.En(w, x) is { } fixe) largeurs[k] = Math.Max(0, w is null ? fixe : pistes[k].Mi?.En(w, x) ?? fixe);
            else if (pistes[k].Fr is { } fr) totalFr += fr;
        }
        double Contenu(int k, double? dans) => cases.Where(c => c.C == k && c.Nc == 1).Select(c => { var m = Marges(c.T, w); return (c.T?.La?.En(null, x) ?? sub[c.Rang].Mesurer(dans, null).L) + m[1] + m[3]; }).DefaultIfEmpty(0).Max();
        // Ce que le contenu d'une colonne demande au moins : rien s'il défile ou se coupe, sinon son plus long mot.
        double ContenuMinimal(int k) => cases.Where(c => c.C == k && c.Nc == 1).Select(c =>
        {
            var m = Marges(c.T, w);
            var mini = c.T?.Lm?.En(null, x) ?? (c.T is { Coupe: true } or { Defile: true } or { DefileCote: true } ? 0 : c.T?.La?.En(null, x) ?? sub[c.Rang].Minimum(false, null));
            return mini + m[1] + m[3];
        }).DefaultIfEmpty(0).Max();
        for (var k = 0; k < nc; k++) if (pistes[k].M is null && pistes[k].Fr is null) largeurs[k] = Math.Max(Contenu(k, null), pistes[k].Mi?.En(w, x) ?? 0);
        var ecartsC = (nc - 1) * ecartC;
        // Un élément sur plusieurs colonnes « auto » leur demande sa largeur, dans la place qui reste : à celles qui n'ont rien à elles, sinon à parts égales.
        foreach (var c in cases.Where(c => c.Nc > 1).OrderBy(c => c.Nc))
        {
            var siennes = Enumerable.Range(c.C, c.Nc).ToList();
            var autosDici = siennes.Where(k => pistes[k].M is null).ToList();
            if (autosDici.Count == 0 || siennes.Any(k => pistes[k].Fr is not null)) continue;
            var m = Marges(c.T, w);
            var voulue = (c.T?.La?.En(null, x) ?? sub[c.Rang].Mesurer(null, null).L) + m[1] + m[3] - siennes.Sum(k => largeurs[k]) - (c.Nc - 1) * ecartC;
            if (w is { } large) voulue = Math.Min(voulue, large - ecartsC - largeurs.Sum());
            var pour = autosDici.Where(k => !cases.Any(d => d.C == k && d.Nc == 1)).ToList();
            if (pour.Count == 0) pour = autosDici;
            if (voulue > 0) foreach (var k in pour) largeurs[k] += voulue / pour.Count;
        }
        if (w is { } place)
        {
            // Une part (« 1fr ») garde la place de son contenu, ou le minimum que « minmax(…) » lui donne.
            var parts = Enumerable.Range(0, nc).Where(k => pistes[k].M is null && pistes[k].Fr is not null).ToList();
            var planchers = parts.ToDictionary(k => k, k => pistes[k].Mi is { } mi ? Math.Max(0, mi.En(w, x) ?? 0) : ContenuMinimal(k));
            // Les pistes bornées grandissent d'abord, à parts égales, jusqu'à leur maximum.
            var bornees = Enumerable.Range(0, nc).Where(k => pistes[k].Mi is not null && pistes[k].M is not null).ToDictionary(k => k, k => pistes[k].M!.En(w, x) ?? 0);
            var aPrendre = place - ecartsC - largeurs.Sum() - planchers.Values.Sum();
            for (var ouvertes = bornees.Keys.Where(k => largeurs[k] < bornees[k]).ToList(); aPrendre > 0.01 && ouvertes.Count > 0; ouvertes = ouvertes.Where(k => largeurs[k] < bornees[k] - 0.001).ToList())
            {
                var part = aPrendre / ouvertes.Count;
                foreach (var k in ouvertes) { var ajout = Math.Min(part, bornees[k] - largeurs[k]); largeurs[k] += ajout; aPrendre -= ajout; }
            }
            var libre = place - ecartsC - largeurs.Sum();
            var autos = Enumerable.Range(0, nc).Where(k => pistes[k].M is null && pistes[k].Fr is null).ToList();
            if (totalFr > 0)
            {
                Partager(largeurs, parts, k => pistes[k].Fr!.Value, planchers, libre);
            }
            else if (libre > 0 && s.Jc is null or "x")
            {
                foreach (var k in autos) largeurs[k] += libre / autos.Count;
            }
            else if (libre < 0)
            {
                // Trop large : comme en CSS, une piste « auto » se resserre vers son contenu minimal pour tenir dans la place.
                var reste = Math.Max(0, place - ecartsC - Enumerable.Range(0, nc).Where(k => pistes[k].M is not null).Sum(k => largeurs[k]));
                var resserrees = PistesAuto(autos.Select(ContenuMinimal).ToArray(), autos.Select(k => largeurs[k]).ToArray(), reste);
                for (var k = 0; k < autos.Count; k++) largeurs[autos[k]] = resserrees[k];
            }
        }
        else if (totalFr > 0) for (var k = 0; k < nc; k++) if (pistes[k].Fr is not null) largeurs[k] = Contenu(k, null);
        // Les rangées.
        var definies = s.Ro ?? Array.Empty<PisteDessin>();
        var hauteurs = new double[Math.Max(cases.Count == 0 ? 0 : cases.Max(c => c.L + c.Nl), definies.Length)];
        // Une rangée au-delà de grid-template-rows : grid-auto-rows, en boucle.
        PisteDessin Piste(int k) => k < definies.Length ? definies[k] : s.Ra is { Length: > 0 } ra ? ra[(k - definies.Length) % ra.Length] : rien;
        double LargeurCase(CaseGrille c) => largeurs.Skip(c.C).Take(c.Nc).Sum() + (c.Nc - 1) * ecartC;
        // La largeur bornée compte dans la hauteur : un texte arrêté à la moitié de sa case prend plus de lignes. « place » : ce que visent les pourcentages.
        TailleDessin TailleItem(CaseGrille c, double lc, double place)
        {
            var fw = LargeurReglee(c.Rang, c.T, w) is not null && nc > 1 ? Math.Max(0, lc) : c.T?.La?.En(place, x);
            var fh = c.T?.Ha?.En(null, x);
            double Large(double v) => c.T is null ? v : Borner(v, c.T.Lm, c.T.LM, place);
            if (fw is not null) return sub[c.Rang].Mesurer(fw, fh);
            if ((c.T?.Js ?? s.Ji ?? (sub[c.Rang].Remplace ? "s" : "x")) == "x" && c.T?.Lk is null) return sub[c.Rang].Mesurer(Large(Math.Max(0, lc)), fh);
            var t = sub[c.Rang].Mesurer(null, fh);
            var voulue = Large(Math.Min(t.L, lc));
            return voulue != t.L ? sub[c.Rang].Mesurer(voulue, fh) : t;
        }
        // La hauteur du contenu d'une rangée ; « au moins » : rien pour ce qui défile ou se coupe.
        double HauteurContenu(int k, bool auMoins) => cases.Where(c => c.L == k && c.Nl == 1).Select(c =>
        {
            var m = Marges(c.T, w);
            if (auMoins && c.T?.Hm?.En(null, x) is { } mini) return mini + m[0] + m[2];
            if (auMoins && c.T is ({ Coupe: true } or { Defile: true } or { DefileCote: true })) return m[0] + m[2];
            return TailleItem(c, Math.Max(0, LargeurCase(c) - m[1] - m[3]), LargeurCase(c)).H + m[0] + m[2];
        }).DefaultIfEmpty(0).Max();
        for (var k = 0; k < hauteurs.Length; k++)
        {
            var p = Piste(k);
            if (p.M?.En(h, x) is { } fixe) { hauteurs[k] = fixe; continue; }
            if (p.Fr is not null && h is not null) continue;
            hauteurs[k] = Math.Max(HauteurContenu(k, false), p.Mi?.En(h, x) ?? 0);
        }
        var ecartsL = Math.Max(0, hauteurs.Length - 1) * ecartL;
        if (h is { } haute)
        {
            var frs = Enumerable.Range(0, hauteurs.Length).Where(k => Piste(k).Fr is not null).ToList();
            var libre = haute - ecartsL - hauteurs.Sum();
            if (frs.Count > 0) Partager(hauteurs, frs, k => Piste(k).Fr!.Value, frs.ToDictionary(k => k, k => Piste(k).Mi is { } mi ? Math.Max(0, mi.En(h, x) ?? 0) : HauteurContenu(k, true)), libre);
            else if (libre > 0 && (s.Ac ?? "x") == "x")
            {
                var autos = Enumerable.Range(0, hauteurs.Length).Where(k => Piste(k).M is null).ToList();
                foreach (var k in autos) hauteurs[k] += libre / autos.Count;
            }
        }
        // « justify-content », « align-content » : la grille entière dans la place qui reste.
        double Decalage(string? sens, double reste) => sens switch { "c" => reste / 2, "e" => reste, _ => 0 };
        var dx = w is { } l2 ? Decalage(s.Jc, l2 - ecartsC - largeurs.Sum()) : 0;
        var dy = h is { } h2 ? Decalage(s.Ac, h2 - ecartsL - hauteurs.Sum()) : 0;
        var places = new List<(int, CadreDessin)>();
        foreach (var c in cases)
        {
            var lc = LargeurCase(c);
            var hc = hauteurs.Skip(c.L).Take(c.Nl).Sum() + (c.Nl - 1) * ecartL;
            var m = Marges(c.T, lc);
            double px = dx + largeurs.Take(c.C).Sum() + c.C * ecartC, py = dy + hauteurs.Take(c.L).Sum() + c.L * ecartL;
            // Une image ne s'étire dans sa case que si le CSS le demande.
            var debut = sub[c.Rang].Remplace ? "s" : "x";
            string enL = c.T?.Js ?? s.Ji ?? debut, enH = c.T?.As ?? s.Ai ?? debut;
            if (enL == "x" && c.T?.Lk is not null) enL = "s";
            double dispoL = Math.Max(0, lc - m[1] - m[3]), dispoH = Math.Max(0, hc - m[0] - m[2]);
            double? fw = LargeurReglee(c.Rang, c.T, w) is not null && nc > 1 ? dispoL : c.T?.La?.En(lc, x), fh = c.T?.Ha?.En(hc, x);
            double tw = fw ?? dispoL, th = fh ?? dispoH;
            var sansStyle = c.T is null;
            if ((enL != "x" && fw is null) || sansStyle)
            {
                var t = sub[c.Rang].Mesurer(null, fh);
                if (t.L > dispoL) t = sub[c.Rang].Mesurer(dispoL, fh);
                tw = t.L;
                if (sansStyle && enH == "x") th = t.H;
            }
            // Une largeur maximale s'applique aussi à un élément étiré : il reste alors au début de sa case.
            if (fw is null && c.T is not null) tw = Borner(tw, c.T.Lm, c.T.LM, lc);
            if (enH != "x" && fh is null) th = sub[c.Rang].Mesurer(tw, null).H;
            var ou = sansStyle && enL == "x" ? Aligne : enL;
            var ox = Auto(c.T, 3) ? (Auto(c.T, 1) ? (dispoL - tw) / 2 : dispoL - tw) : Decalage(ou, dispoL - tw);
            var oy = Auto(c.T, 0) ? (Auto(c.T, 2) ? (dispoH - th) / 2 : dispoH - th) : Decalage(enH, dispoH - th);
            places.Add((c.Rang, new CadreDessin(px + m[3] + ox, py + m[0] + oy, tw, th, enH != "x" && fh is null)));
        }
        return new Disposition(w ?? largeurs.Sum() + ecartsC, h ?? hauteurs.Sum() + ecartsL, places);
    }

    /// <summary>
    /// Sans « left » ni « right » (ou sans « top » ni « bottom »), un élément absolu garde la place qu'il aurait seul dans sa boîte :
    /// alignée par une rangée, une colonne ou une grille ; sous le bloc d'avant dans le flot.
    /// </summary>
    private (double X, double Y) PlaceSeule(StyleDessine t, List<(int, CadreDessin)> flot, int i, CadreDessin r, double[] m, double w, double h, CadreDessin cadre)
    {
        static double Poser(string? mot, double debut, double place, double taille, double avant, double apres) => mot switch
        {
            "e" => debut + place - taille - apres,
            "c" or "a" or "v" => debut + avant + (place - taille - avant - apres) / 2,
            _ => debut + avant,
        };
        var enTravers = t.As ?? s.Ai;
        // Dans une grille, sa case est tout le cadre, marges intérieures comprises.
        if (s.D == "grid") return (Poser(t.Js ?? s.Ji, cadre.X, cadre.L, w, m[3], m[1]), Poser(enTravers, cadre.Y, cadre.H, h, m[0], m[2]));
        if (s.D == "flex") return s.Col ? (Poser(enTravers, r.X, r.L, w, m[3], m[1]), Poser(s.Jc, r.Y, r.H, h, m[0], m[2])) : (Poser(s.Jc, r.X, r.L, w, m[3], m[1]), Poser(enTravers, r.Y, r.H, h, m[0], m[2]));
        var avant = flot.Where(p => p.Item1 < i).OrderBy(p => p.Item1).Select(p => ((int, CadreDessin)?)p).LastOrDefault();
        var sous = avant is { } p1 && sub[p1.Item1].Style is { Ix: not true } b ? p1.Item2.Y + p1.Item2.H + Marges(b, r.L)[2] : r.Y;
        return (r.X + m[3], sous + m[0]);
    }

    // ─── Placement absolu : par rapport à la boîte, marges intérieures comprises ───

    private void PlacerAbsolus(List<(int, CadreDessin)> places, double l, double hauteur, double[] bd, CadreDessin dedans)
    {
        var flot = places.ToList();
        for (var i = 0; i < sub.Count; i++)
        {
            if (sub[i].Style is not { Ab: true } t || t.D == "none") continue;
            // « position: fixed » : mesuré dans l'écran ; la page l'y pose.
            double bw = t.Fx ? x.VueL : l - bd[1] - bd[3], bh = t.Fx ? x.VueH : hauteur - bd[0] - bd[2];
            double? g = t.Le?.En(bw, x), d = t.Ri?.En(bw, x), haut = t.To?.En(bh, x), bas = t.Bo?.En(bh, x);
            // « top: anchor(bottom) » : l'élément nommé, déjà placé dans cette boîte ; ses bords se mesurent depuis le même coin que les siens.
            CadreDessin? contre = null;
            if (!t.Fx && t.Ancre is { } nomme) foreach (var (rang, c0) in flot) if (sub[rang].Style?.NomDAncre == nomme) contre = c0 with { X = c0.X - bd[3], Y = c0.Y - bd[0] };
            if (contre is { } k && t.PartsDAncre is { } parts)
            {
                if (parts[0] is { } p0) haut = k.Y + p0 * k.H + (haut ?? 0);
                if (parts[1] is { } p1) d = bw - k.X - p1 * k.L + (d ?? 0);
                if (parts[2] is { } p2) bas = bh - k.Y - p2 * k.H + (bas ?? 0);
                if (parts[3] is { } p3) g = k.X + p3 * k.L + (g ?? 0);
            }
            TailleDessin? la = contre is { } k2 ? new TailleDessin(k2.L, k2.H) : null;
            double miniL = t.SelonLAncre("lm", t.Lm, bw, x, la) ?? 0, miniH = t.SelonLAncre("hm", t.Hm, bh, x, la) ?? 0;
            var m = Marges(t, bw);
            double? tw = t.SelonLAncre("la", t.La, bw, x, la), th = t.SelonLAncre("ha", t.Ha, bh, x, la);
            // Les marges « auto » d'un élément tenu des deux côtés se partagent la place : il est centré.
            var centreL = (tw is not null || t.Lk is not null) && g is not null && d is not null && Auto(t, 3) && Auto(t, 1);
            var centreH = th is not null && haut is not null && bas is not null && Auto(t, 0) && Auto(t, 2);
            if (tw is null && t.Lk is null && g is { } g1 && d is { } d1) tw = Math.Max(0, bw - g1 - d1 - m[1] - m[3]);
            if (th is null && haut is { } h1 && bas is { } b1) th = Math.Max(0, bh - h1 - b1 - m[0] - m[2]);
            if (tw is { } large) tw = Math.Max(Borner(large, null, t.LM, bw), miniL);
            if (th is { } haute) th = Math.Max(Borner(haute, null, t.HM, bh), miniH);
            var mesure = sub[i].Mesurer(tw, th);
            // Rétrécie à son contenu, comme un navigateur, dans la place qui reste ; arrondie au point supérieur, le texte ne se coupe pas.
            if (tw is null)
            {
                var reste = Math.Max(0, bw - (g ?? 0) - (d ?? 0) - m[1] - m[3]);
                // Un texte qui ne va pas à la ligne ne descend pas sous sa largeur : il dépasse, il ne se coupe pas.
                if (mesure.L > reste && !t.SansRetour) mesure = sub[i].Mesurer(reste, th);
                var bornee = Math.Max(Borner(mesure.L, null, t.LM, bw), miniL);
                if (bornee != mesure.L) mesure = sub[i].Mesurer(bornee, th);
            }
            double w = tw ?? Math.Ceiling(mesure.L - 0.001), h = th ?? Math.Max(mesure.H, miniH);
            var seule = PlaceSeule(t, flot, i, dedans, m, w, h, new CadreDessin(bd[3], bd[0], l - bd[1] - bd[3], hauteur - bd[0] - bd[2]));
            var px = centreL ? g!.Value + (bw - g.Value - d!.Value - w) / 2 + bd[3] : g is { } a ? a + m[3] + bd[3] : d is { } b ? bw - b - w - m[1] + bd[3] : seule.X;
            var py = centreH ? haut!.Value + (bh - haut.Value - bas!.Value - h) / 2 + bd[0] : haut is { } c ? c + m[0] + bd[0] : bas is { } e ? bh - e - h - m[2] + bd[0] : seule.Y;
            places.Add((i, new CadreDessin(px, py, w, h, th is null)));
        }
    }
}
`;
export const PLACER_DESSIN_CS = placerDessinCs();
