/**
 * Rendu WPF (Windows) des dégradés coniques, des dégradés répétés (linéaires et radiaux), de la répétition des tuiles,
 * du découpage sur le texte, des filtres (« filter », « backdrop-filter ») et des modes de fusion (« mix-blend-mode »)
 * pour les pages dessinées.
 */
export const EFFETS_DESSIN_CS = String.raw`
public sealed record OmbreFiltreDessin(double X, double Y, double F, Color C);
public sealed record FiltreDessin(
    double? Flou = null, double? Lumiere = null, double? Contraste = null,
    double? Gris = null, double? Saturation = null, double? Sepia = null,
    double? Teinte = null, double? Inverse = null, double? Opacite = null,
    OmbreFiltreDessin? Ombre = null);

internal static class FiltresEtFusionDessin
{
    internal static readonly Brush MasqueTransparent = StyleDessine.Geler(new SolidColorBrush(Colors.Transparent));
    [ThreadStatic] internal static bool EnCaptureArriere;
    [ThreadStatic] internal static bool EnRenduBrut;

    private static Color LireCouleur(JsonElement c)
    {
        static byte Octet(JsonElement v) => (byte)Math.Clamp(Math.Round(v.GetDouble() * 255), 0, 255);
        return Color.FromArgb(Octet(c[3]), Octet(c[0]), Octet(c[1]), Octet(c[2]));
    }

    public static FiltreDessin[] Lire(JsonElement liste) => liste.EnumerateArray().Select(o =>
    {
        double? N(string cle) => MesureDessin.Nombre(o, cle);
        OmbreFiltreDessin? ds = null;
        if (o.TryGetProperty("ds", out var d) && d.ValueKind == JsonValueKind.Object)
        {
            var col = d.TryGetProperty("c", out var cj) && cj.ValueKind == JsonValueKind.Array ? LireCouleur(cj) : Colors.Black;
            ds = new OmbreFiltreDessin(MesureDessin.Nombre(d, "x") ?? 0, MesureDessin.Nombre(d, "y") ?? 0, MesureDessin.Nombre(d, "f") ?? 0, col);
        }
        return new FiltreDessin(N("b"), N("br"), N("ct"), N("gs"), N("sa"), N("sp"), N("hr"), N("iv"), N("op"), ds);
    }).ToArray();

    private static bool EstFlouSeul(FiltreDessin f) =>
        f.Flou is > 0 && f.Lumiere is null && f.Contraste is null && f.Gris is null && f.Saturation is null &&
        f.Sepia is null && f.Teinte is null && f.Inverse is null && f.Opacite is null && f.Ombre is null;

    private static bool EstOmbreSeule(FiltreDessin f) =>
        f.Ombre is not null && f.Flou is null && f.Lumiere is null && f.Contraste is null && f.Gris is null &&
        f.Saturation is null && f.Sepia is null && f.Teinte is null && f.Inverse is null && f.Opacite is null;

    public static bool ABesoinDePostTraitement(StyleDessine s)
    {
        if (s.Fusion is not null) return true;
        if (s.Filtres.Length == 0) return false;
        if (s.Filtres.Length == 1 && (EstFlouSeul(s.Filtres[0]) || EstOmbreSeule(s.Filtres[0]))) return false;
        return true;
    }

    public static void ReglerEffetMateriel(UIElement element, StyleDessine s, double z)
    {
        if (s.Fusion is null && s.Filtres.Length == 1)
        {
            var f = s.Filtres[0];
            if (EstFlouSeul(f))
            {
                element.Effect = new System.Windows.Media.Effects.BlurEffect
                {
                    Radius = f.Flou!.Value * z * 2.0,
                    KernelType = System.Windows.Media.Effects.KernelType.Gaussian,
                };
                return;
            }
            if (EstOmbreSeule(f) && f.Ombre is { } ds)
            {
                var prof = Math.Sqrt(ds.X * ds.X + ds.Y * ds.Y) * z;
                var dir = prof < 0.001 ? 0 : Math.Atan2(-ds.Y, ds.X) * 180.0 / Math.PI;
                if (dir < 0) dir += 360;
                element.Effect = new System.Windows.Media.Effects.DropShadowEffect
                {
                    BlurRadius = ds.F * z,
                    ShadowDepth = prof,
                    Direction = dir,
                    Color = Color.FromRgb(ds.C.R, ds.C.G, ds.C.B),
                    Opacity = ds.C.A / 255.0,
                };
                return;
            }
        }
        if (element.ReadLocalValue(UIElement.EffectProperty) != DependencyProperty.UnsetValue)
            element.ClearValue(UIElement.EffectProperty);
    }

    private static double[]? MatriceCouleur(IReadOnlyList<FiltreDessin> etapes)
    {
        var touche = false;
        double[] m =
        {
            1, 0, 0, 0, 0,
            0, 1, 0, 0, 0,
            0, 0, 1, 0, 0,
            0, 0, 0, 1, 0,
        };
        void Empiler(double[] n)
        {
            touche = true;
            var r = new double[20];
            for (var i = 0; i < 4; i++)
            {
                for (var j = 0; j < 4; j++)
                {
                    double s = 0;
                    for (var k = 0; k < 4; k++) s += n[i * 5 + k] * m[k * 5 + j];
                    r[i * 5 + j] = s;
                }
                var b = n[i * 5 + 4];
                for (var k = 0; k < 4; k++) b += n[i * 5 + k] * m[k * 5 + 4];
                r[i * 5 + 4] = b;
            }
            m = r;
        }
        void Saturer(double s) => Empiler(new[]
        {
            0.2126 + 0.7874 * s, 0.7152 - 0.7152 * s, 0.0722 - 0.0722 * s, 0, 0,
            0.2126 - 0.2126 * s, 0.7152 + 0.2848 * s, 0.0722 - 0.0722 * s, 0, 0,
            0.2126 - 0.2126 * s, 0.7152 - 0.7152 * s, 0.0722 + 0.9278 * s, 0, 0,
            0, 0, 0, 1, 0,
        });
        foreach (var f in etapes)
        {
            if (f.Lumiere is { } br) Empiler(new[] { br, 0, 0, 0, 0, 0, br, 0, 0, 0, 0, 0, br, 0, 0, 0, 0, 0, 1, 0 });
            if (f.Contraste is { } ct) { var d = 0.5 * (1 - ct); Empiler(new[] { ct, 0, 0, 0, d, 0, ct, 0, 0, d, 0, 0, ct, 0, d, 0, 0, 0, 1, 0 }); }
            if (f.Gris is { } gs) Saturer(1 - gs);
            if (f.Saturation is { } sa) Saturer(sa);
            if (f.Sepia is { } sp)
            {
                var q = 1 - sp;
                Empiler(new[]
                {
                    0.393 + 0.607 * q, 0.769 - 0.769 * q, 0.189 - 0.189 * q, 0, 0,
                    0.349 - 0.349 * q, 0.686 + 0.314 * q, 0.168 - 0.168 * q, 0, 0,
                    0.272 - 0.272 * q, 0.534 - 0.534 * q, 0.131 + 0.869 * q, 0, 0,
                    0, 0, 0, 1, 0,
                });
            }
            if (f.Teinte is { } hr)
            {
                double a = hr * Math.PI / 180, c = Math.Cos(a), s = Math.Sin(a);
                Empiler(new[]
                {
                    0.213 + 0.787 * c - 0.213 * s, 0.715 - 0.715 * c - 0.715 * s, 0.072 - 0.072 * c + 0.928 * s, 0, 0,
                    0.213 - 0.213 * c + 0.143 * s, 0.715 + 0.285 * c + 0.140 * s, 0.072 - 0.072 * c - 0.283 * s, 0, 0,
                    0.213 - 0.213 * c - 0.787 * s, 0.715 - 0.715 * c + 0.715 * s, 0.072 + 0.928 * c + 0.072 * s, 0, 0,
                    0, 0, 0, 1, 0,
                });
            }
            if (f.Inverse is { } iv) { var k = 1 - 2 * iv; Empiler(new[] { k, 0, 0, 0, iv, 0, k, 0, 0, iv, 0, 0, k, 0, iv, 0, 0, 0, 1, 0 }); }
            if (f.Opacite is { } op) Empiler(new[] { 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, op, 0 });
        }
        return touche ? m : null;
    }

    private static void AppliquerMatrice(byte[] px, double[] m)
    {
        for (var i = 0; i < px.Length; i += 4)
        {
            byte pb = px[i], pg = px[i + 1], pr = px[i + 2], pa = px[i + 3];
            if (pa == 0 && m[19] <= 0) continue;
            double af = pa / 255.0;
            double rf = pa > 0 ? pr / (double)pa : 0;
            double gf = pa > 0 ? pg / (double)pa : 0;
            double bf = pa > 0 ? pb / (double)pa : 0;
            var nr = Math.Clamp(m[0] * rf + m[1] * gf + m[2] * bf + m[3] * af + m[4], 0, 1);
            var ng = Math.Clamp(m[5] * rf + m[6] * gf + m[7] * bf + m[8] * af + m[9], 0, 1);
            var nb = Math.Clamp(m[10] * rf + m[11] * gf + m[12] * bf + m[13] * af + m[14], 0, 1);
            var na = Math.Clamp(m[15] * rf + m[16] * gf + m[17] * bf + m[18] * af + m[19], 0, 1);
            px[i] = (byte)Math.Round(nb * na * 255);
            px[i + 1] = (byte)Math.Round(ng * na * 255);
            px[i + 2] = (byte)Math.Round(nr * na * 255);
            px[i + 3] = (byte)Math.Round(na * 255);
        }
    }

    /// <summary>Flou gaussien séparable en trois passes boîte O(1) par pixel, sur tampon Pbgra32.</summary>
    private static void FlouGaussien(byte[] px, int w, int h, double sigma, bool clampBords)
    {
        var r = Math.Max(1, (int)Math.Round(sigma * 1.08));
        if (w <= 1 || h <= 1 || r <= 0) return;
        var tmp = new byte[px.Length];
        var div = 2 * r + 1;
        for (var passe = 0; passe < 3; passe++)
        {
            // Passe horizontale : px -> tmp
            for (var y = 0; y < h; y++)
            {
                var ligne = y * w * 4;
                int sb = 0, sg = 0, sr = 0, sa = 0;
                for (var k = -r; k <= r; k++)
                {
                    if (k < 0 || k >= w)
                    {
                        if (!clampBords) continue;
                        var ck = Math.Clamp(k, 0, w - 1) * 4 + ligne;
                        sb += px[ck]; sg += px[ck + 1]; sr += px[ck + 2]; sa += px[ck + 3];
                    }
                    else
                    {
                        var ok = ligne + k * 4;
                        sb += px[ok]; sg += px[ok + 1]; sr += px[ok + 2]; sa += px[ok + 3];
                    }
                }
                for (var x = 0; x < w; x++)
                {
                    var dst = ligne + x * 4;
                    tmp[dst] = (byte)((sb + div / 2) / div);
                    tmp[dst + 1] = (byte)((sg + div / 2) / div);
                    tmp[dst + 2] = (byte)((sr + div / 2) / div);
                    tmp[dst + 3] = (byte)((sa + div / 2) / div);
                    int xRetire = x - r, xAjoute = x + r + 1;
                    if (xRetire >= 0 && xRetire < w) { var o = ligne + xRetire * 4; sb -= px[o]; sg -= px[o + 1]; sr -= px[o + 2]; sa -= px[o + 3]; }
                    else if (clampBords) { var o = ligne + Math.Clamp(xRetire, 0, w - 1) * 4; sb -= px[o]; sg -= px[o + 1]; sr -= px[o + 2]; sa -= px[o + 3]; }
                    if (xAjoute >= 0 && xAjoute < w) { var o = ligne + xAjoute * 4; sb += px[o]; sg += px[o + 1]; sr += px[o + 2]; sa += px[o + 3]; }
                    else if (clampBords) { var o = ligne + Math.Clamp(xAjoute, 0, w - 1) * 4; sb += px[o]; sg += px[o + 1]; sr += px[o + 2]; sa += px[o + 3]; }
                }
            }
            // Passe verticale : tmp -> px
            var pasLigne = w * 4;
            for (var x = 0; x < w; x++)
            {
                var col = x * 4;
                int sb = 0, sg = 0, sr = 0, sa = 0;
                for (var k = -r; k <= r; k++)
                {
                    if (k < 0 || k >= h)
                    {
                        if (!clampBords) continue;
                        var ck = Math.Clamp(k, 0, h - 1) * pasLigne + col;
                        sb += tmp[ck]; sg += tmp[ck + 1]; sr += tmp[ck + 2]; sa += tmp[ck + 3];
                    }
                    else
                    {
                        var ok = k * pasLigne + col;
                        sb += tmp[ok]; sg += tmp[ok + 1]; sr += tmp[ok + 2]; sa += tmp[ok + 3];
                    }
                }
                for (var y = 0; y < h; y++)
                {
                    var dst = y * pasLigne + col;
                    px[dst] = (byte)((sb + div / 2) / div);
                    px[dst + 1] = (byte)((sg + div / 2) / div);
                    px[dst + 2] = (byte)((sr + div / 2) / div);
                    px[dst + 3] = (byte)((sa + div / 2) / div);
                    int yRetire = y - r, yAjoute = y + r + 1;
                    if (yRetire >= 0 && yRetire < h) { var o = yRetire * pasLigne + col; sb -= tmp[o]; sg -= tmp[o + 1]; sr -= tmp[o + 2]; sa -= tmp[o + 3]; }
                    else if (clampBords) { var o = Math.Clamp(yRetire, 0, h - 1) * pasLigne + col; sb -= tmp[o]; sg -= tmp[o + 1]; sr -= tmp[o + 2]; sa -= tmp[o + 3]; }
                    if (yAjoute >= 0 && yAjoute < h) { var o = yAjoute * pasLigne + col; sb += tmp[o]; sg += tmp[o + 1]; sr += tmp[o + 2]; sa += tmp[o + 3]; }
                    else if (clampBords) { var o = Math.Clamp(yAjoute, 0, h - 1) * pasLigne + col; sb += tmp[o]; sg += tmp[o + 1]; sr += tmp[o + 2]; sa += tmp[o + 3]; }
                }
            }
        }
    }

    private static FrameworkElement? TrouverRacine(DependencyObject cible)
    {
        FrameworkElement? racine = null;
        for (var p = VisualTreeHelper.GetParent(cible); p is not null; p = VisualTreeHelper.GetParent(p))
        {
            if (p is PageDessinee page) return page;
            if (p is FrameworkElement fe) racine = fe;
        }
        return racine;
    }

    /// <summary>Capture les pixels peints derrière « cible » dans « zoneLocale » (coordonnées locales de « cible »).</summary>
    private static (byte[] Pixels, int W, int H)? CapturerArriere(FrameworkElement cible, Rect zoneLocale, double echelle)
    {
        if (EnCaptureArriere || zoneLocale.Width <= 0.5 || zoneLocale.Height <= 0.5) return null;
        var racine = TrouverRacine(cible);
        if (racine is null || !cible.IsDescendantOf(racine)) return null;
        Rect zoneRacine;
        try { zoneRacine = cible.TransformToVisual(racine).TransformBounds(zoneLocale); }
        catch (Exception) { return null; }
        int pw = Math.Max(1, (int)Math.Ceiling(zoneLocale.Width * echelle));
        int ph = Math.Max(1, (int)Math.Ceiling(zoneLocale.Height * echelle));

        var ancetres = new HashSet<DependencyObject>();
        for (DependencyObject? p = VisualTreeHelper.GetParent(cible); p is not null; p = VisualTreeHelper.GetParent(p))
        {
            ancetres.Add(p);
            if (ReferenceEquals(p, racine)) break;
        }
        var sauves = new List<(UIElement E, object Avant)>();
        var vu = false;
        void Masquer(DependencyObject noeud)
        {
            if (ReferenceEquals(noeud, cible))
            {
                vu = true;
                sauves.Add((cible, cible.ReadLocalValue(UIElement.OpacityMaskProperty)));
                cible.OpacityMask = MasqueTransparent;
                return;
            }
            if (vu)
            {
                if (noeud is UIElement u)
                {
                    sauves.Add((u, u.ReadLocalValue(UIElement.OpacityMaskProperty)));
                    u.OpacityMask = MasqueTransparent;
                }
                return;
            }
            if (!ancetres.Contains(noeud)) return;
            var nb = VisualTreeHelper.GetChildrenCount(noeud);
            var enfants = new List<(int Ordre, int Z, DependencyObject E)>(nb);
            for (var i = 0; i < nb; i++)
            {
                var enf = VisualTreeHelper.GetChild(noeud, i);
                enfants.Add((i, enf is UIElement ue ? System.Windows.Controls.Panel.GetZIndex(ue) : 0, enf));
            }
            foreach (var (_, _, enf) in enfants.OrderBy(x => x.Z).ThenBy(x => x.Ordre)) Masquer(enf);
        }

        EnCaptureArriere = true;
        try
        {
            Masquer(racine);
            var dv = new DrawingVisual();
            using (var ctx = dv.RenderOpen())
            {
                var brosse = new VisualBrush(racine)
                {
                    Stretch = Stretch.Fill,
                    Viewbox = zoneRacine,
                    ViewboxUnits = BrushMappingMode.Absolute,
                };
                ctx.DrawRectangle(brosse, null, new Rect(0, 0, pw, ph));
            }
            var rtb = new RenderTargetBitmap(pw, ph, 96, 96, PixelFormats.Pbgra32);
            rtb.Render(dv);
            var px = new byte[pw * ph * 4];
            rtb.CopyPixels(px, pw * 4, 0);
            return (px, pw, ph);
        }
        finally
        {
            foreach (var (e, avant) in sauves)
            {
                if (avant == DependencyProperty.UnsetValue) e.ClearValue(UIElement.OpacityMaskProperty);
                else e.SetValue(UIElement.OpacityMaskProperty, avant);
            }
            EnCaptureArriere = false;
        }
    }

    public static void PeindreFlouArriere(DrawingContext dc, FrameworkElement boite, StyleDessine s, Rect r, double z, double ppp)
    {
        if (EnCaptureArriere || r.Width <= 0.5 || r.Height <= 0.5) return;
        double rayon = (s.Flou ?? 0) * z;
        if (rayon <= 0.05 && s.FiltresArriere.Length == 0) return;
        var marge = Math.Min(160, Math.Ceiling(rayon * 2.5));
        var zone = Rect.Inflate(r, marge, marge);
        var pas = rayon * ppp > 10 ? Math.Min(4.0, rayon * ppp / 6.0) : 1.0;
        var ech = Math.Max(0.25, ppp / pas);
        if (CapturerArriere(boite, zone, ech) is not { } cap) return;
        if (rayon > 0.05) FlouGaussien(cap.Pixels, cap.W, cap.H, rayon * ech, clampBords: true);
        if (s.FiltresArriere.Length > 0 && MatriceCouleur(s.FiltresArriere) is { } mat) AppliquerMatrice(cap.Pixels, mat);

        var bmp = BitmapSource.Create(cap.W, cap.H, 96, 96, PixelFormats.Pbgra32, null, cap.Pixels, cap.W * 4);
        bmp.Freeze();
        var forme = PeintreDessin.Forme(r, s.Coins, z);
        dc.PushClip(forme);
        var efface = s.Voile is { } voile ? PeintreDessin.Degrade(voile, r, z) : null;
        if (efface is not null) dc.PushOpacityMask(efface);
        dc.DrawImage(bmp, zone);
        if (efface is not null) dc.Pop();
        dc.Pop();
    }

    // ─── Modes de fusion W3C (séparables et HSL) ───

    private static double CanalFusion(string mode, double cb, double cs) => mode switch
    {
        "multiply" => cb * cs,
        "screen" => cb + cs - cb * cs,
        "overlay" => cb <= 0.5 ? 2 * cb * cs : 1 - 2 * (1 - cb) * (1 - cs),
        "darken" or "plus-darker" => Math.Min(cb, cs),
        "lighten" => Math.Max(cb, cs),
        "color-dodge" => cb == 0 ? 0 : cs >= 1 ? 1 : Math.Min(1, cb / (1 - cs)),
        "color-burn" => cb >= 1 ? 1 : cs == 0 ? 0 : 1 - Math.Min(1, (1 - cb) / cs),
        "hard-light" => cs <= 0.5 ? 2 * cb * cs : 1 - 2 * (1 - cb) * (1 - cs),
        "soft-light" => cs <= 0.5
            ? cb - (1 - 2 * cs) * cb * (1 - cb)
            : cb + (2 * cs - 1) * ((cb <= 0.25 ? ((16 * cb - 12) * cb + 4) * cb : Math.Sqrt(cb)) - cb),
        "difference" => Math.Abs(cb - cs),
        "exclusion" => cb + cs - 2 * cb * cs,
        "plus-lighter" => Math.Min(1, cb + cs),
        _ => cs,
    };

    private static double Lum((double R, double G, double B) c) => 0.3 * c.R + 0.59 * c.G + 0.11 * c.B;
    private static double Sat((double R, double G, double B) c) => Math.Max(c.R, Math.Max(c.G, c.B)) - Math.Min(c.R, Math.Min(c.G, c.B));

    private static (double R, double G, double B) ClipColor((double R, double G, double B) c)
    {
        var l = Lum(c);
        var n = Math.Min(c.R, Math.Min(c.G, c.B));
        var x = Math.Max(c.R, Math.Max(c.G, c.B));
        if (n < 0 && l - n > 1e-9) c = (l + (c.R - l) * l / (l - n), l + (c.G - l) * l / (l - n), l + (c.B - l) * l / (l - n));
        if (x > 1 && x - l > 1e-9) c = (l + (c.R - l) * (1 - l) / (x - l), l + (c.G - l) * (1 - l) / (x - l), l + (c.B - l) * (1 - l) / (x - l));
        return (Math.Clamp(c.R, 0, 1), Math.Clamp(c.G, 0, 1), Math.Clamp(c.B, 0, 1));
    }

    private static (double R, double G, double B) SetLum((double R, double G, double B) c, double l)
    {
        var d = l - Lum(c);
        return ClipColor((c.R + d, c.G + d, c.B + d));
    }

    private static (double R, double G, double B) SetSat((double R, double G, double B) c, double s)
    {
        var arr = new[] { (V: c.R, I: 0), (V: c.G, I: 1), (V: c.B, I: 2) }.OrderBy(x => x.V).ToArray();
        var res = new double[3];
        if (arr[2].V > arr[0].V + 1e-9)
        {
            res[arr[1].I] = (arr[1].V - arr[0].V) * s / (arr[2].V - arr[0].V);
            res[arr[2].I] = s;
        }
        return (res[0], res[1], res[2]);
    }

    private static void AppliquerFusion(byte[] src, byte[] fond, string mode)
    {
        var nonSep = mode is "hue" or "saturation" or "color" or "luminosity";
        var n = Math.Min(src.Length, fond.Length);
        for (var i = 0; i < n; i += 4)
        {
            byte saB = src[i + 3];
            if (saB == 0) continue;
            byte baB = fond[i + 3];
            double as_ = saB / 255.0, ab = baB / 255.0;
            double sr = src[i + 2] / (double)saB, sg = src[i + 1] / (double)saB, sb = src[i] / (double)saB;
            double br = baB > 0 ? fond[i + 2] / (double)baB : 0;
            double bg = baB > 0 ? fond[i + 1] / (double)baB : 0;
            double bb = baB > 0 ? fond[i] / (double)baB : 0;
            (double R, double G, double B) mel;
            if (nonSep)
            {
                var cb = (br, bg, bb); var cs = (sr, sg, sb);
                mel = mode switch
                {
                    "hue" => SetLum(SetSat(cs, Sat(cb)), Lum(cb)),
                    "saturation" => SetLum(SetSat(cb, Sat(cs)), Lum(cb)),
                    "color" => SetLum(cs, Lum(cb)),
                    _ => SetLum(cb, Lum(cs)),
                };
            }
            else mel = (CanalFusion(mode, br, sr), CanalFusion(mode, bg, sg), CanalFusion(mode, bb, sb));

            double cr = as_ * ((1 - ab) * sr + ab * mel.R);
            double cg = as_ * ((1 - ab) * sg + ab * mel.G);
            double cbOut = as_ * ((1 - ab) * sb + ab * mel.B);
            src[i] = (byte)Math.Clamp(Math.Round(cbOut * 255), 0, 255);
            src[i + 1] = (byte)Math.Clamp(Math.Round(cg * 255), 0, 255);
            src[i + 2] = (byte)Math.Clamp(Math.Round(cr * 255), 0, 255);
        }
    }

    private static void AppliquerOmbreFiltre(byte[] px, int w, int h, OmbreFiltreDessin ds, double ech)
    {
        if (ds.C.A == 0) return;
        var ombre = new byte[px.Length];
        double ca = ds.C.A / 255.0;
        for (var i = 0; i < px.Length; i += 4)
        {
            var a = px[i + 3];
            if (a == 0) continue;
            var oa = a * ca;
            ombre[i] = (byte)Math.Round(ds.C.B * oa / 255.0);
            ombre[i + 1] = (byte)Math.Round(ds.C.G * oa / 255.0);
            ombre[i + 2] = (byte)Math.Round(ds.C.R * oa / 255.0);
            ombre[i + 3] = (byte)Math.Round(oa);
        }
        if (ds.F * ech > 0.25) FlouGaussien(ombre, w, h, ds.F * ech * 0.5, clampBords: false);
        int dx = (int)Math.Round(ds.X * ech), dy = (int)Math.Round(ds.Y * ech);
        var resultat = new byte[px.Length];
        for (var y = 0; y < h; y++)
        {
            var sy = y - dy;
            if (sy < 0 || sy >= h) continue;
            for (var x = 0; x < w; x++)
            {
                var sx = x - dx;
                if (sx < 0 || sx >= w) continue;
                int srcIdx = (sy * w + sx) * 4, dstIdx = (y * w + x) * 4;
                resultat[dstIdx] = ombre[srcIdx];
                resultat[dstIdx + 1] = ombre[srcIdx + 1];
                resultat[dstIdx + 2] = ombre[srcIdx + 2];
                resultat[dstIdx + 3] = ombre[srcIdx + 3];
            }
        }
        // Source-Over : px par-dessus resultat
        for (var i = 0; i < px.Length; i += 4)
        {
            byte sa = px[i + 3];
            if (sa == 255) continue;
            if (sa == 0)
            {
                px[i] = resultat[i]; px[i + 1] = resultat[i + 1]; px[i + 2] = resultat[i + 2]; px[i + 3] = resultat[i + 3];
                continue;
            }
            var inv = 255 - sa;
            px[i] = (byte)Math.Min(255, px[i] + (resultat[i] * inv + 127) / 255);
            px[i + 1] = (byte)Math.Min(255, px[i + 1] + (resultat[i + 1] * inv + 127) / 255);
            px[i + 2] = (byte)Math.Min(255, px[i + 2] + (resultat[i + 2] * inv + 127) / 255);
            px[i + 3] = (byte)Math.Min(255, sa + (resultat[i + 3] * inv + 127) / 255);
        }
    }

    public static void PeindrePostTraitement(DrawingContext dc, BoiteDessinee boite, StyleDessine s, double z, double ppp)
    {
        if (EnCaptureArriere || boite.RenderSize.Width <= 0.5 || boite.RenderSize.Height <= 0.5) return;
        double marge = 0;
        foreach (var f in s.Filtres)
        {
            if (f.Flou is { } b) marge += b * z * 2.5;
            if (f.Ombre is { } o) marge += (Math.Max(Math.Abs(o.X), Math.Abs(o.Y)) + o.F * 2) * z + 4;
        }
        marge = Math.Min(160, Math.Ceiling(marge));
        var zone = Rect.Inflate(new Rect(boite.RenderSize), marge, marge);
        int pw = Math.Max(1, (int)Math.Ceiling(zone.Width * ppp));
        int ph = Math.Max(1, (int)Math.Ceiling(zone.Height * ppp));

        byte[] px;
        EnRenduBrut = true;
        boite.ActualiserMasquesEnfants(false);
        try
        {
            boite.InvalidateVisual();
            var dv = new DrawingVisual();
            using (var ctx = dv.RenderOpen())
            {
                var vb = new VisualBrush(boite)
                {
                    Stretch = Stretch.Fill,
                    Viewbox = zone,
                    ViewboxUnits = BrushMappingMode.Absolute,
                };
                ctx.DrawRectangle(vb, null, new Rect(0, 0, pw, ph));
            }
            var rtb = new RenderTargetBitmap(pw, ph, 96, 96, PixelFormats.Pbgra32);
            rtb.Render(dv);
            px = new byte[pw * ph * 4];
            rtb.CopyPixels(px, pw * 4, 0);
        }
        finally
        {
            boite.ActualiserMasquesEnfants(true);
            EnRenduBrut = false;
        }

        // Application séquentielle de toutes les étapes de « filter »
        var lotCouleurs = new List<FiltreDessin>();
        void ViderCouleurs()
        {
            if (lotCouleurs.Count == 0) return;
            if (MatriceCouleur(lotCouleurs) is { } mat) AppliquerMatrice(px, mat);
            lotCouleurs.Clear();
        }
        foreach (var f in s.Filtres)
        {
            if (f.Flou is { } b && b > 0) { ViderCouleurs(); FlouGaussien(px, pw, ph, b * z * ppp, clampBords: false); }
            else if (f.Ombre is { } ds) { ViderCouleurs(); AppliquerOmbreFiltre(px, pw, ph, ds, z * ppp); }
            else lotCouleurs.Add(f);
        }
        ViderCouleurs();

        if (s.Fusion is { } mode && CapturerArriere(boite, zone, ppp) is { } fond)
            AppliquerFusion(px, fond.Pixels, mode);

        var bmp = BitmapSource.Create(pw, ph, 96, 96, PixelFormats.Pbgra32, null, px, pw * 4);
        bmp.Freeze();
        dc.DrawImage(bmp, zone);
    }
}

internal static class DegradesEtendusDessin
{
    private static readonly Dictionary<string, BitmapSource> cacheConiques = new();

    private static Color Melanger(Color a, Color b, double t)
    {
        var k = Math.Clamp(t, 0, 1);
        return Color.FromArgb(
            (byte)Math.Clamp(Math.Round(a.A + (b.A - a.A) * k), 0, 255),
            (byte)Math.Clamp(Math.Round(a.R + (b.R - a.R) * k), 0, 255),
            (byte)Math.Clamp(Math.Round(a.G + (b.G - a.G) * k), 0, 255),
            (byte)Math.Clamp(Math.Round(a.B + (b.B - a.B) * k), 0, 255));
    }

    private static GradientStopCollection StopsMonotones(IReadOnlyList<(Color C, double P)> paires)
    {
        if (paires.Count == 0) return new GradientStopCollection();
        if (paires.Count == 1) return new GradientStopCollection { new GradientStop(paires[0].C, 0), new GradientStop(paires[0].C, 1) };
        var locs = paires.Select(p => Math.Clamp(p.P, 0, 1)).ToArray();
        const double eps = 0.00002;
        for (var i = 1; i < locs.Length; i++) if (locs[i] <= locs[i - 1]) locs[i] = Math.Min(1, locs[i - 1] + eps);
        for (var i = locs.Length - 2; i >= 0; i--) if (locs[i] >= locs[i + 1]) locs[i] = Math.Max(0, locs[i + 1] - eps);
        return new GradientStopCollection(paires.Zip(locs, (p, l) => new GradientStop(p.C, l)));
    }

    private static GradientStopCollection StopsPeriodiques(ArretDessin[] arrets, double longueur, double limite, double z)
    {
        if (arrets.Length == 0 || limite <= 0.1) return new GradientStopCollection();
        var avant = double.NegativeInfinity;
        var places = arrets.Select(a => avant = Math.Max(avant, a.P * longueur + a.Q * z)).ToArray();
        double debut = places[0], fin = places[^1], periode = fin - debut;
        if (periode <= 0.1)
        {
            var c = arrets[^1].C;
            return new GradientStopCollection { new GradientStop(c, 0), new GradientStop(c, 1) };
        }
        var kMin = (int)Math.Floor(-fin / periode) - 1;
        var kMax = Math.Min(kMin + 256, (int)Math.Ceiling((limite - debut) / periode) + 1);
        var bruts = new List<(Color C, double P)>((kMax - kMin + 1) * places.Length);
        for (var k = kMin; k <= kMax; k++)
        {
            var dec = k * periode;
            for (var i = 0; i < places.Length; i++) bruts.Add((arrets[i].C, places[i] + dec));
        }
        var coupe = new List<(Color C, double P)>();
        for (var i = 0; i < bruts.Count; i++)
        {
            var cur = bruts[i];
            if (i > 0 && bruts[i - 1].P < 0 && cur.P >= 0)
            {
                var d = cur.P - bruts[i - 1].P;
                coupe.Add((Melanger(bruts[i - 1].C, cur.C, d > 0 ? -bruts[i - 1].P / d : 1), 0));
            }
            if (cur.P >= 0 && cur.P <= limite) coupe.Add((cur.C, cur.P / limite));
            else if (i > 0 && bruts[i - 1].P <= limite && cur.P > limite)
            {
                if (bruts[i - 1].P < limite)
                {
                    var d = cur.P - bruts[i - 1].P;
                    coupe.Add((Melanger(bruts[i - 1].C, cur.C, (limite - bruts[i - 1].P) / d), 1));
                }
                break;
            }
        }
        return StopsMonotones(coupe);
    }

    public static Brush? Pinceau(FondDessin f, Rect r, double z)
    {
        if (f.Conique is { } co && f.ArretsConique is { } arretsCo && arretsCo.Length > 0)
            return PinceauConique(co, arretsCo, r, z);
        if (f.Lineaire is { } lin && f.Repete)
        {
            var a = f.Angle * Math.PI / 180;
            var longueur = Math.Max(0.1, Math.Abs(r.Width * Math.Sin(a)) + Math.Abs(r.Height * Math.Cos(a)));
            var stops = StopsPeriodiques(lin, longueur, longueur, z);
            var debut = new Point(r.X + r.Width / 2 - Math.Sin(a) * longueur / 2, r.Y + r.Height / 2 + Math.Cos(a) * longueur / 2);
            var b = new LinearGradientBrush(stops, debut, new Point(debut.X + Math.Sin(a) * longueur, debut.Y - Math.Cos(a) * longueur)) { MappingMode = BrushMappingMode.Absolute };
            b.Freeze();
            return b;
        }
        if (f.Radial is { } rad && f.ArretsRadial is { } arretsRad && f.Repete)
        {
            double cx = r.Width * rad[0] / 100 + rad[4] * z, cy = r.Height * rad[1] / 100 + rad[5] * z;
            double rx = Math.Max(0.1, r.Width * rad[2] / 100), ry = Math.Max(0.1, r.Height * rad[3] / 100);
            if (f.Cercle) rx = ry = Math.Max(0.1, Math.Sqrt(Math.Pow(Math.Max(cx, r.Width - cx), 2) + Math.Pow(Math.Max(cy, r.Height - cy), 2)));
            var echelleY = Math.Max(0.01, ry / rx);
            var dxMax = Math.Max(cx, r.Width - cx);
            var dyMax = Math.Max(cy, r.Height - cy) / echelleY;
            var rMax = Math.Max(0.1, Math.Sqrt(dxMax * dxMax + dyMax * dyMax));
            var stops = StopsPeriodiques(arretsRad, rx, rMax, z);
            var centre = new Point(r.X + cx, r.Y + cy);
            var b = new RadialGradientBrush(stops) { MappingMode = BrushMappingMode.Absolute, Center = centre, GradientOrigin = centre, RadiusX = rMax, RadiusY = rMax * echelleY };
            b.Freeze();
            return b;
        }
        return null;
    }

    private static Brush PinceauConique(double[] co, ArretDessin[] arrets, Rect r, double z)
    {
        int w = (int)Math.Clamp(Math.Round(r.Width * 1.5), 16, 384), h = (int)Math.Clamp(Math.Round(r.Height * 1.5), 16, 384);
        double cx = w * (co[1] / 100.0 + (r.Width > 0 ? co[3] * z / r.Width : 0));
        double cy = h * (co[2] / 100.0 + (r.Height > 0 ? co[4] * z / r.Height : 0));
        var cle = string.Create(CultureInfo.InvariantCulture, $"{w}x{h}:{cx:F1},{cy:F1}:{co[0]:F2}:")
            + string.Join(";", arrets.Select(a => string.Create(CultureInfo.InvariantCulture, $"{a.C.A:X2}{a.C.R:X2}{a.C.G:X2}{a.C.B:X2}@{a.P:F3}")));
        if (!cacheConiques.TryGetValue(cle, out var bmp))
        {
            const int N = 2048;
            var lut = new uint[N];
            var idx = 0;
            for (var k = 0; k < N; k++)
            {
                var pos = k / (double)(N - 1);
                while (idx + 1 < arrets.Length - 1 && arrets[idx + 1].P < pos) idx++;
                Color c;
                if (arrets.Length == 1 || pos <= arrets[0].P) c = arrets[0].C;
                else if (pos >= arrets[^1].P) c = arrets[^1].C;
                else
                {
                    var a0 = arrets[idx]; var a1 = arrets[Math.Min(idx + 1, arrets.Length - 1)];
                    var d = a1.P - a0.P;
                    c = d <= 1e-6 ? a1.C : Melanger(a0.C, a1.C, (pos - a0.P) / d);
                }
                // Format Pbgra32 prémultiplié attendu par WPF.
                uint alpha = c.A, pr = (uint)(c.R * alpha + 127) / 255, pg = (uint)(c.G * alpha + 127) / 255, pb = (uint)(c.B * alpha + 127) / 255;
                lut[k] = (alpha << 24) | (pr << 16) | (pg << 8) | pb;
            }
            var pixels = new uint[w * h];
            var decalageTour = co[0] / 360.0;
            const double deuxPi = 2 * Math.PI;
            for (var py = 0; py < h; py++)
            {
                var dy = py + 0.5 - cy;
                var ligne = py * w;
                for (var px = 0; px < w; px++)
                {
                    var dx = px + 0.5 - cx;
                    // En CSS, 0° pointe vers le haut (0, -1) et tourne dans le sens horaire.
                    var tour = Math.Atan2(dx, -dy) / deuxPi - decalageTour;
                    tour -= Math.Floor(tour);
                    pixels[ligne + px] = lut[Math.Clamp((int)Math.Round(tour * (N - 1)), 0, N - 1)];
                }
            }
            bmp = BitmapSource.Create(w, h, 96, 96, PixelFormats.Pbgra32, null, pixels, w * 4);
            bmp.Freeze();
            if (cacheConiques.Count > 64) cacheConiques.Clear();
            cacheConiques[cle] = bmp;
        }
        var pinceau = new ImageBrush(bmp) { Viewport = r, ViewportUnits = BrushMappingMode.Absolute, Stretch = Stretch.Fill };
        pinceau.Freeze();
        return pinceau;
    }

    public static void PeindreTuiles(DrawingContext dc, Rect boite, Rect cadre, string? rp, Action<Rect> peindreUn)
    {
        if (cadre.Width <= 0.5 || cadre.Height <= 0.5) return;
        bool repX = rp is "r" or "x", repY = rp is "r" or "y";
        var x0 = cadre.X;
        if (repX) { x0 = boite.X + ((x0 - boite.X) % cadre.Width); if (x0 > boite.X) x0 -= cadre.Width; }
        var y0 = cadre.Y;
        if (repY) { y0 = boite.Y + ((y0 - boite.Y) % cadre.Height); if (y0 > boite.Y) y0 -= cadre.Height; }
        double xFin = repX ? boite.Right : x0 + cadre.Width, yFin = repY ? boite.Bottom : y0 + cadre.Height;
        int ny = 0;
        for (var py = y0; py < yFin && ny < 256; py += cadre.Height, ny++)
        {
            int nx = 0;
            for (var px = x0; px < xFin && nx < 256; px += cadre.Width, nx++)
            {
                var c = new Rect(px, py, cadre.Width, cadre.Height);
                if (c.IntersectsWith(boite)) peindreUn(c);
                if (!repX) break;
            }
            if (!repY) break;
        }
    }

    public static void PeindreTexteDecoupe(DrawingContext dc, StyleDessine s, Rect cadre, Action<DrawingContext> peindreMasqueBlanc)
    {
        if (cadre.Width <= 0 || cadre.Height <= 0) return;
        var masque = new DrawingGroup();
        using (var mdc = masque.Open())
        {
            mdc.DrawRectangle(Brushes.Transparent, null, cadre);
            peindreMasqueBlanc(mdc);
        }
        var pinceau = new DrawingBrush(masque) { Viewport = cadre, ViewportUnits = BrushMappingMode.Absolute, Stretch = Stretch.None };
        pinceau.Freeze();
        dc.PushOpacityMask(pinceau);
        PeintreDessin.PeindreFonds(dc, s, cadre, Dessin.Contexte, new RectangleGeometry(cadre));
        dc.Pop();
    }
}
`;