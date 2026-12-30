/**
 * Les images WebP sous Windows : le lecteur de Microsoft est une extension du Store, absente de certains Windows (Server, LTSC, images
 * d'entreprise). Le décor d'une application y restait vide.
 */
export const WEBP_CS = String.raw`// Produit par Humalis : la lecture des images WebP, sans dépendre du Windows installé (certains n'ont pas le lecteur de Microsoft).
// Formats VP8 (RFC 6386) et VP8L (RFC 9649), transparence comprise ; d'une image animée, la première. Les tables viennent de libwebp
// (Copyright 2010 Google Inc., licence BSD-3-Clause : LICENCE-LIBWEBP.txt).
using System;
using System.Collections.Generic;
using System.IO;
using System.Net.Http;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Imaging;

namespace Humalis;

/// <summary>Une image WebP lue en octets bleu, vert, rouge, opacité.</summary>
public static class WebpHumalis
{
    /// <summary>Au-delà, une image abîmée ou hostile prendrait toute la mémoire.</summary>
    private const long PixelsMax = 64_000_000;

    public static bool Reconnue(byte[] o) => o.Length > 20 && o[0] == 'R' && o[1] == 'I' && o[2] == 'F' && o[3] == 'F' && o[8] == 'W' && o[9] == 'E' && o[10] == 'B' && o[11] == 'P';

    /// <summary>Lève InvalidOperationException quand l'image ne se lit pas.</summary>
    public static (int Largeur, int Hauteur, byte[] Bgra) Lire(byte[] o)
    {
        if (!Reconnue(o)) throw Illisible();
        try { return LireMorceaux(o, 12, o.Length, 0, 0); }
        catch (Exception e) when (e is IndexOutOfRangeException or ArgumentException or OverflowException) { throw Illisible(); }
    }

    private static InvalidOperationException Illisible() => new("image WebP illisible");
    private static int U24(byte[] o, int i) => o[i] | o[i + 1] << 8 | o[i + 2] << 16;
    private static uint U32(byte[] o, int i) => (uint)(U24(o, i) | o[i + 3] << 24);
    private static void Taille(long l, long h) { if (l <= 0 || h <= 0 || l * h > PixelsMax) throw Illisible(); }

    private static (int, int, byte[]) LireMorceaux(byte[] o, int debut, int fin, int toileL, int toileH)
    {
        int alphaA = -1, alphaN = 0;
        for (var i = debut; i + 8 <= fin;)
        {
            var nom = "" + (char)o[i] + (char)o[i + 1] + (char)o[i + 2] + (char)o[i + 3];
            var n = U32(o, i + 4);
            var a = i + 8;
            if (n > (uint)(fin - a)) n = (uint)(fin - a);
            var t = (int)n;
            switch (nom)
            {
                case "VP8X": toileL = U24(o, a + 4) + 1; toileH = U24(o, a + 7) + 1; Taille(toileL, toileH); break;
                case "ALPH": alphaA = a; alphaN = t; break;
                case "VP8 ":
                {
                    var (l, h, bgra) = new Vp8(o, a, a + t).Lire();
                    if (alphaA >= 0) PoserAlpha(o, alphaA, alphaN, l, h, bgra);
                    return (l, h, bgra);
                }
                case "VP8L":
                {
                    if (o[a] != 0x2f) throw Illisible();
                    var b = new Bits(o, a + 1, a + t);
                    int l = b.Lire(14) + 1, h = b.Lire(14) + 1;
                    var opaque = b.Lire(1) == 0;
                    if (b.Lire(3) != 0) throw Illisible();
                    Taille(l, h);
                    var p = new Vp8l(b).Lire(l, h);
                    var bgra = new byte[l * h * 4];
                    for (int k = 0, d = 0; k < p.Length; k++, d += 4) { var c = p[k]; bgra[d] = (byte)c; bgra[d + 1] = (byte)(c >> 8); bgra[d + 2] = (byte)(c >> 16); bgra[d + 3] = opaque ? (byte)255 : (byte)(c >> 24); }
                    return (l, h, bgra);
                }
                case "ANMF":
                {
                    int x = U24(o, a) * 2, y = U24(o, a + 3) * 2;
                    var (l, h, image) = LireMorceaux(o, a + 16, a + t, 0, 0);
                    if (x == 0 && y == 0 && l == toileL && h == toileH) return (l, h, image);
                    var toile = new byte[toileL * toileH * 4];
                    for (var r = 0; r < h && y + r < toileH; r++) if (x < toileL) Buffer.BlockCopy(image, r * l * 4, toile, ((y + r) * toileL + x) * 4, Math.Min(l, toileL - x) * 4);
                    return (toileL, toileH, toile);
                }
            }
            i = a + t + (t & 1);
        }
        throw Illisible();
    }

    private static void PoserAlpha(byte[] o, int a, int n, int l, int h, byte[] bgra)
    {
        if (n < 1) return;
        var tete = o[a];
        var plan = new byte[l * h];
        if ((tete & 3) == 0) { if (n - 1 < plan.Length) throw Illisible(); Buffer.BlockCopy(o, a + 1, plan, 0, plan.Length); }
        else if ((tete & 3) == 1) { var p = new Vp8l(new Bits(o, a + 1, a + n)).Lire(l, h); for (var i = 0; i < plan.Length; i++) plan[i] = (byte)(p[i] >> 8); }
        else throw Illisible();
        var filtre = tete >> 2 & 3;
        if (filtre != 0)
            for (var y = 0; y < h; y++)
                for (var x = 0; x < l; x++)
                {
                    var i = y * l + x;
                    int gauche = x > 0 ? plan[i - 1] : 0, haut = y > 0 ? plan[i - l] : 0, avant;
                    if (y == 0) avant = gauche;
                    else if (x == 0) avant = haut;
                    else avant = filtre == 1 ? gauche : filtre == 2 ? haut : Math.Clamp(gauche + haut - plan[i - l - 1], 0, 255);
                    plan[i] = (byte)(plan[i] + avant);
                }
        for (var i = 0; i < plan.Length; i++) bgra[i * 4 + 3] = plan[i];
    }

    // ─── VP8 : l'image avec perte ─────────────────────────────────────────────

    /// <summary>Le décodeur arithmétique du format : un bit à la fois, selon sa probabilité.</summary>
    private sealed class Booleens
    {
        private readonly byte[] o; private int i; private readonly int fin; private int valeur, plage = 255, decales;
        public Booleens(byte[] octets, int debut, int fin) { o = octets; i = debut; this.fin = fin; valeur = Suivant() << 8; valeur |= Suivant(); }
        private int Suivant() => i < fin ? o[i++] : 0;
        public int Bit(int proba)
        {
            var part = 1 + ((plage - 1) * proba >> 8);
            int seuil = part << 8, r;
            if (valeur >= seuil) { r = 1; plage -= part; valeur -= seuil; } else { r = 0; plage = part; }
            while (plage < 128) { valeur <<= 1; plage <<= 1; if (++decales == 8) { decales = 0; valeur |= Suivant(); } }
            return r;
        }
        public int Nombre(int bits) { var v = 0; while (bits-- > 0) v = v << 1 | Bit(128); return v; }
        public int Signe(int bits) { var v = Nombre(bits); return Bit(128) == 1 ? -v : v; }
        public int PeutEtre(int bits) => Bit(128) == 1 ? Signe(bits) : 0;
    }

    private sealed class Vp8
    {
        private readonly byte[] o; private readonly int debut, fin;
        private int l, h, ml, mh;
        private byte[] py = null!, pu = null!, pv = null!;
        private int ty, tc;
        private readonly byte[] probas = (byte[])ProbasDepart.Clone();
        private readonly short[] coefs = new short[400];
        private readonly int[] predits = new int[13];

        public Vp8(byte[] octets, int debut, int fin) { o = octets; this.debut = debut; this.fin = fin; }

        public (int, int, byte[]) Lire()
        {
            if (fin - debut < 10) throw Illisible();
            int tete = U24(o, debut), premiere = tete >> 5;
            if ((tete & 1) != 0 || o[debut + 3] != 0x9d || o[debut + 4] != 1 || o[debut + 5] != 0x2a) throw Illisible();
            l = (o[debut + 6] | o[debut + 7] << 8) & 0x3fff; h = (o[debut + 8] | o[debut + 9] << 8) & 0x3fff;
            Taille(l, h);
            ml = l + 15 >> 4; mh = h + 15 >> 4;
            var modes = debut + 10;
            if (premiere > fin - modes) throw Illisible();
            var b = new Booleens(o, modes, modes + premiere);
            b.Nombre(2);
            bool segments = b.Bit(128) == 1, carte = false, absolu = false;
            int[] qs = new int[4], fs = new int[4], ps = { 255, 255, 255 };
            if (segments)
            {
                carte = b.Bit(128) == 1;
                if (b.Bit(128) == 1) { absolu = b.Bit(128) == 1; for (var k = 0; k < 4; k++) qs[k] = b.PeutEtre(7); for (var k = 0; k < 4; k++) fs[k] = b.PeutEtre(6); }
                if (carte) for (var k = 0; k < 3; k++) ps[k] = b.Bit(128) == 1 ? b.Nombre(8) : 255;
            }
            var simple = b.Bit(128) == 1;
            int niveau = b.Nombre(6), nettete = b.Nombre(3);
            int deltaRef = 0, deltaB = 0;
            var deltas = b.Bit(128) == 1;
            if (deltas && b.Bit(128) == 1)
            {
                for (var k = 0; k < 4; k++) if (b.Bit(128) == 1) { var v = b.Signe(6); if (k == 0) deltaRef = v; }
                for (var k = 0; k < 4; k++) if (b.Bit(128) == 1) { var v = b.Signe(6); if (k == 0) deltaB = v; }
            }
            var parts = 1 << b.Nombre(2);
            int q = b.Nombre(7), dyDc = b.PeutEtre(4), dy2Dc = b.PeutEtre(4), dy2Ac = b.PeutEtre(4), duDc = b.PeutEtre(4), duAc = b.PeutEtre(4);
            var quant = new int[4, 6];
            for (var s = 0; s < 4; s++)
            {
                var v = segments ? (absolu ? qs[s] : q + qs[s]) : q;
                int Dc(int d, int max = 127) => PasDc[Math.Clamp(v + d, 0, max)];
                int Ac(int d) => PasAc[Math.Clamp(v + d, 0, 127)];
                quant[s, 0] = Dc(dyDc); quant[s, 1] = Ac(0); quant[s, 2] = Dc(dy2Dc) * 2; quant[s, 3] = Math.Max(8, Ac(dy2Ac) * 155 / 100); quant[s, 4] = Dc(duDc, 117); quant[s, 5] = Ac(duAc);
            }
            b.Bit(128);
            for (var k = 0; k < probas.Length; k++) if (b.Bit(ProbasChangees[k]) == 1) probas[k] = (byte)b.Nombre(8);
            var sautes = b.Bit(128) == 1;
            var probaSaut = sautes ? b.Nombre(8) : 0;

            var tailles = modes + premiere;
            var donnees = tailles + 3 * (parts - 1);
            if (donnees > fin) throw Illisible();
            var flux = new Booleens[parts];
            for (var k = 0; k < parts; k++)
            {
                var n = k < parts - 1 ? Math.Min(U24(o, tailles + 3 * k), fin - donnees) : fin - donnees;
                flux[k] = new Booleens(o, donnees, donnees + n);
                donnees += n;
            }

            // Chaque plan a une ligne de plus au-dessus (127) et une colonne de plus à gauche (129) : les voisins des premiers blocs.
            ty = ml * 16 + 1; tc = ml * 8 + 1;
            py = Plan(ty, mh * 16 + 1); pu = Plan(tc, mh * 8 + 1); pv = Plan(tc, mh * 8 + 1);
            var hautModes = new byte[ml * 4]; var gaucheModes = new byte[4];
            var hautNz = new byte[ml * 9]; var gaucheNz = new byte[9];
            var filtres = new (byte Limite, byte Interieur, byte Seuil, bool Dedans)[ml * mh];
            var sous = new byte[16];
            for (var my = 0; my < mh; my++)
            {
                Array.Clear(gaucheModes); Array.Clear(gaucheNz);
                var r = flux[my & parts - 1];
                for (var mx = 0; mx < ml; mx++)
                {
                    var segment = !carte ? 0 : b.Bit(ps[0]) == 0 ? b.Bit(ps[1]) : 2 + b.Bit(ps[2]);
                    var saute = sautes && b.Bit(probaSaut) == 1;
                    var parBlocs = b.Bit(145) == 0;
                    var modeY = 0;
                    if (!parBlocs)
                    {
                        modeY = b.Bit(156) == 1 ? (b.Bit(128) == 1 ? 1 : 3) : b.Bit(163) == 1 ? 2 : 0;
                        for (var k = 0; k < 4; k++) hautModes[mx * 4 + k] = gaucheModes[k] = (byte)modeY;
                    }
                    else
                        for (var y = 0; y < 4; y++)
                            for (var x = 0; x < 4; x++)
                            {
                                var p = (hautModes[mx * 4 + x] * 10 + gaucheModes[y]) * 9;
                                int n = ArbreModes[b.Bit(ProbasModes[p])];
                                while (n > 0) n = ArbreModes[2 * n + b.Bit(ProbasModes[p + n])];
                                hautModes[mx * 4 + x] = gaucheModes[y] = sous[y * 4 + x] = (byte)-n;
                            }
                    var modeC = b.Bit(142) == 0 ? 0 : b.Bit(114) == 0 ? 2 : b.Bit(183) == 1 ? 1 : 3;

                    var plein = false;
                    Array.Clear(coefs);
                    if (saute)
                    {
                        for (var k = 0; k < 8; k++) hautNz[mx * 9 + k] = gaucheNz[k] = 0;
                        if (!parBlocs) hautNz[mx * 9 + 8] = gaucheNz[8] = 0;
                    }
                    else plein = LireCoefs(r, segment, parBlocs, hautNz, mx * 9, gaucheNz, quant);

                    Predire(mx, my, parBlocs, modeY, modeC, sous);

                    var f = niveau;
                    if (segments) f = absolu ? fs[segment] : f + fs[segment];
                    if (deltas) { f += deltaRef; if (parBlocs) f += deltaB; }
                    f = Math.Clamp(f, 0, 63);
                    if (f > 0 && niveau > 0)
                    {
                        var i = f;
                        if (nettete > 0) { i >>= nettete > 4 ? 2 : 1; if (i > 9 - nettete) i = 9 - nettete; }
                        if (i < 1) i = 1;
                        filtres[my * ml + mx] = ((byte)(2 * f + i), (byte)i, (byte)(f >= 40 ? 2 : f >= 15 ? 1 : 0), parBlocs || plein);
                    }
                }
            }
            Filtrer(filtres, simple);
            return (l, h, Couleurs());
        }

        private static byte[] Plan(int largeur, int hauteur)
        {
            var p = new byte[largeur * hauteur];
            Array.Fill(p, (byte)127, 0, largeur);
            for (var y = 1; y < hauteur; y++) p[y * largeur] = 129;
            return p;
        }

        private bool LireCoefs(Booleens r, int s, bool parBlocs, byte[] haut, int ih, byte[] gauche, int[,] q)
        {
            int genre = 3, premier = 0; var plein = false;
            if (!parBlocs)
            {
                var n = Coefs(r, 1, haut[ih + 8] + gauche[8], q[s, 2], q[s, 3], 0, 384);
                haut[ih + 8] = gauche[8] = (byte)(n > 0 ? 1 : 0);
                if (n > 0) Walsh();
                genre = 0; premier = 1;
            }
            for (var y = 0; y < 4; y++)
                for (var x = 0; x < 4; x++)
                {
                    var i = (y * 4 + x) * 16;
                    var n = Coefs(r, genre, haut[ih + x] + gauche[y], q[s, 0], q[s, 1], premier, i);
                    haut[ih + x] = gauche[y] = (byte)(n > premier ? 1 : 0);
                    plein |= n > premier || coefs[i] != 0;
                }
            for (var c = 0; c < 2; c++)
                for (var y = 0; y < 2; y++)
                    for (var x = 0; x < 2; x++)
                    {
                        int a = ih + 4 + c * 2 + x, g = 4 + c * 2 + y;
                        var n = Coefs(r, 2, haut[a] + gauche[g], q[s, 4], q[s, 5], 0, 256 + (c * 4 + y * 2 + x) * 16);
                        haut[a] = gauche[g] = (byte)(n > 0 ? 1 : 0);
                        plein |= n > 0;
                    }
            return plein;
        }

        /// <summary>Les coefficients d'un bloc ; rend la place du dernier, plus un.</summary>
        private int Coefs(Booleens r, int genre, int contexte, int dc, int ac, int n, int vers)
        {
            var p = Place(genre, n, contexte);
            for (; n < 16; n++)
            {
                if (r.Bit(probas[p]) == 0) return n;
                while (r.Bit(probas[p + 1]) == 0) { if (++n == 16) return 16; p = Place(genre, n, 0); }
                int v, suite;
                if (r.Bit(probas[p + 2]) == 0) { v = 1; suite = 1; }
                else
                {
                    suite = 2;
                    if (r.Bit(probas[p + 3]) == 0) v = r.Bit(probas[p + 4]) == 0 ? 2 : 3 + r.Bit(probas[p + 5]);
                    else if (r.Bit(probas[p + 6]) == 0)
                    {
                        if (r.Bit(probas[p + 7]) == 0) v = 5 + r.Bit(159);
                        else { v = 7 + 2 * r.Bit(165); v += r.Bit(145); }
                    }
                    else
                    {
                        var haut = r.Bit(probas[p + 8]);
                        var k = 2 * haut + r.Bit(probas[p + 9 + haut]);
                        v = 0;
                        foreach (var t in Grands[k]) v += v + r.Bit(t);
                        v += 3 + (8 << k);
                    }
                }
                if (r.Bit(128) == 1) v = -v;
                coefs[vers + Zigzag[n]] = (short)(v * (n > 0 ? ac : dc));
                if (n < 15) p = Place(genre, n + 1, suite);
            }
            return 16;
        }
        private static int Place(int genre, int n, int contexte) => ((genre * 8 + Bandes[n]) * 3 + contexte) * 11;

        private void Walsh()
        {
            Span<int> t = stackalloc int[16];
            for (var i = 0; i < 4; i++)
            {
                int a = coefs[384 + i] + coefs[396 + i], b = coefs[388 + i] + coefs[392 + i], c = coefs[388 + i] - coefs[392 + i], d = coefs[384 + i] - coefs[396 + i];
                t[i] = a + b; t[8 + i] = a - b; t[4 + i] = d + c; t[12 + i] = d - c;
            }
            for (var i = 0; i < 4; i++)
            {
                int dc = t[i * 4] + 3, a = dc + t[i * 4 + 3], b = t[i * 4 + 1] + t[i * 4 + 2], c = t[i * 4 + 1] - t[i * 4 + 2], d = dc - t[i * 4 + 3], v = i * 64;
                coefs[v] = (short)(a + b >> 3); coefs[v + 16] = (short)(d + c >> 3); coefs[v + 32] = (short)(a - b >> 3); coefs[v + 48] = (short)(d - c >> 3);
            }
        }

        private static byte Borne(int v) => (byte)(v < 0 ? 0 : v > 255 ? 255 : v);

        private void Ajouter(byte[] p, int i, int large, int c)
        {
            var vide = true;
            for (var k = 0; k < 16 && vide; k++) vide = coefs[c + k] == 0;
            if (vide) return;
            static int M1(int a) => (a * 20091 >> 16) + a;
            static int M2(int a) => a * 35468 >> 16;
            Span<int> t = stackalloc int[16];
            for (var k = 0; k < 4; k++)
            {
                int a = coefs[c + k] + coefs[c + 8 + k], b = coefs[c + k] - coefs[c + 8 + k], e = M2(coefs[c + 4 + k]) - M1(coefs[c + 12 + k]), d = M1(coefs[c + 4 + k]) + M2(coefs[c + 12 + k]);
                t[k * 4] = a + d; t[k * 4 + 1] = b + e; t[k * 4 + 2] = b - e; t[k * 4 + 3] = a - d;
            }
            for (var y = 0; y < 4; y++, i += large)
            {
                int dc = t[y] + 4, a = dc + t[8 + y], b = dc - t[8 + y], e = M2(t[4 + y]) - M1(t[12 + y]), d = M1(t[4 + y]) + M2(t[12 + y]);
                p[i] = Borne(p[i] + (a + d >> 3)); p[i + 1] = Borne(p[i + 1] + (b + e >> 3)); p[i + 2] = Borne(p[i + 2] + (b - e >> 3)); p[i + 3] = Borne(p[i + 3] + (a - d >> 3));
            }
        }

        private void Predire(int mx, int my, bool parBlocs, int modeY, int modeC, byte[] sous)
        {
            var i = (my * 16 + 1) * ty + mx * 16 + 1;
            if (!parBlocs)
            {
                Carre(py, i, ty, 16, modeY, mx > 0, my > 0);
                for (var k = 0; k < 16; k++) Ajouter(py, i + (k >> 2) * 4 * ty + (k & 3) * 4, ty, k * 16);
            }
            else
            {
                // Les quatre points en haut à droite servent à toute la colonne de droite.
                Span<byte> coin = stackalloc byte[4];
                for (var k = 0; k < 4; k++) coin[k] = my == 0 ? (byte)127 : mx < ml - 1 ? py[i - ty + 16 + k] : py[i - ty + 15];
                for (var k = 0; k < 16; k++)
                {
                    var d = i + (k >> 2) * 4 * ty + (k & 3) * 4;
                    // De bas à gauche jusqu'en haut à droite : gauche 3 à 0, coin, haut 0 à 7.
                    for (var g = 0; g < 4; g++) predits[3 - g] = py[d + g * ty - 1];
                    predits[4] = py[d - ty - 1];
                    for (var g = 0; g < 4; g++) { predits[5 + g] = py[d - ty + g]; predits[9 + g] = (k & 3) == 3 ? coin[g] : py[d - ty + 4 + g]; }
                    Bloc(d, sous[k]);
                    Ajouter(py, d, ty, k * 16);
                }
            }
            var c = (my * 8 + 1) * tc + mx * 8 + 1;
            Carre(pu, c, tc, 8, modeC, mx > 0, my > 0); Carre(pv, c, tc, 8, modeC, mx > 0, my > 0);
            for (var k = 0; k < 4; k++) { var d = c + (k >> 1) * 4 * tc + (k & 1) * 4; Ajouter(pu, d, tc, 256 + k * 16); Ajouter(pv, d, tc, 320 + k * 16); }
        }

        private static void Carre(byte[] p, int i, int large, int n, int mode, bool gauche, bool haut)
        {
            switch (mode)
            {
                case 0:
                {
                    var s = 0;
                    if (haut) for (var k = 0; k < n; k++) s += p[i - large + k];
                    if (gauche) for (var k = 0; k < n; k++) s += p[i + k * large - 1];
                    var v = haut && gauche ? (s + n) / (2 * n) : haut || gauche ? (s + n / 2) / n : 128;
                    for (var y = 0; y < n; y++) Array.Fill(p, (byte)v, i + y * large, n);
                    break;
                }
                case 1:
                    for (var y = 0; y < n; y++) { var d = p[i + y * large - 1] - p[i - large - 1]; for (var x = 0; x < n; x++) p[i + y * large + x] = Borne(p[i - large + x] + d); }
                    break;
                case 2: for (var y = 0; y < n; y++) Buffer.BlockCopy(p, i - large, p, i + y * large, n); break;
                default: for (var y = 0; y < n; y++) Array.Fill(p, p[i + y * large - 1], i + y * large, n); break;
            }
        }

        private void Bloc(int d, int mode)
        {
            var e = predits; var p = py; var t = ty;
            int A2(int a) => e[a] + e[a + 1] + 1 >> 1;
            int A3(int a) => e[a - 1] + 2 * e[a] + e[Math.Min(a + 1, 12)] + 2 >> 2;
            void P(int x, int y, int v) => p[d + y * t + x] = (byte)v;
            switch (mode)
            {
                case 0: { var s = 4; for (var k = 0; k < 4; k++) s += e[k] + e[5 + k]; for (var y = 0; y < 4; y++) for (var x = 0; x < 4; x++) P(x, y, s >> 3); break; }
                case 1: for (var y = 0; y < 4; y++) for (var x = 0; x < 4; x++) P(x, y, Borne(e[5 + x] + e[3 - y] - e[4])); break;
                case 2: for (var x = 0; x < 4; x++) { var v = A3(5 + x); for (var y = 0; y < 4; y++) P(x, y, v); } break;
                case 3: for (var y = 0; y < 4; y++) { var v = y == 3 ? e[1] + 3 * e[0] + 2 >> 2 : A3(3 - y); for (var x = 0; x < 4; x++) P(x, y, v); } break;
                case 4: for (var y = 0; y < 4; y++) for (var x = 0; x < 4; x++) P(x, y, A3(4 - y + x)); break;
                case 5:
                    P(0, 3, A3(2)); P(0, 2, A3(3)); P(1, 3, A3(4)); P(0, 1, A3(4)); P(1, 2, A2(4)); P(0, 0, A2(4)); P(2, 3, A3(5)); P(1, 1, A3(5));
                    P(2, 2, A2(5)); P(1, 0, A2(5)); P(3, 3, A3(6)); P(2, 1, A3(6)); P(3, 2, A2(6)); P(2, 0, A2(6)); P(3, 1, A3(7)); P(3, 0, A2(7));
                    break;
                case 6: for (var y = 0; y < 4; y++) for (var x = 0; x < 4; x++) P(x, y, A3(6 + x + y)); break;
                case 7:
                    P(0, 0, A2(5)); P(0, 1, A3(6)); P(0, 2, A2(6)); P(1, 0, A2(6)); P(1, 1, A3(7)); P(0, 3, A3(7)); P(1, 2, A2(7)); P(2, 0, A2(7));
                    P(1, 3, A3(8)); P(2, 1, A3(8)); P(2, 2, A2(8)); P(3, 0, A2(8)); P(2, 3, A3(9)); P(3, 1, A3(9)); P(3, 2, A3(10)); P(3, 3, A3(11));
                    break;
                case 8:
                    P(0, 3, A2(0)); P(1, 3, A3(1)); P(0, 2, A2(1)); P(2, 3, A2(1)); P(1, 2, A3(2)); P(3, 3, A3(2)); P(2, 2, A2(2)); P(0, 1, A2(2));
                    P(3, 2, A3(3)); P(1, 1, A3(3)); P(2, 1, A2(3)); P(0, 0, A2(3)); P(3, 1, A3(4)); P(1, 0, A3(4)); P(2, 0, A3(5)); P(3, 0, A3(6));
                    break;
                default:
                {
                    int g0 = e[3], g1 = e[2], g2 = e[1], g3 = e[0];
                    P(0, 0, g0 + g1 + 1 >> 1); P(1, 0, g0 + 2 * g1 + g2 + 2 >> 2); var v = g1 + g2 + 1 >> 1; P(2, 0, v); P(0, 1, v); v = g1 + 2 * g2 + g3 + 2 >> 2; P(3, 0, v); P(1, 1, v);
                    v = g2 + g3 + 1 >> 1; P(2, 1, v); P(0, 2, v); v = g2 + 3 * g3 + 2 >> 2; P(3, 1, v); P(1, 2, v);
                    P(2, 2, g3); P(3, 2, g3); P(0, 3, g3); P(1, 3, g3); P(2, 3, g3); P(3, 3, g3);
                    break;
                }
            }
        }

        // Le lissage des bords de blocs, après toute l'image.
        private void Filtrer((byte Limite, byte Interieur, byte Seuil, bool Dedans)[] filtres, bool simple)
        {
            for (var my = 0; my < mh; my++)
                for (var mx = 0; mx < ml; mx++)
                {
                    var f = filtres[my * ml + mx];
                    if (f.Limite == 0) continue;
                    int y = (my * 16 + 1) * ty + mx * 16 + 1, c = (my * 8 + 1) * tc + mx * 8 + 1, bord = 2 * (f.Limite + 4) + 1, dedans = 2 * f.Limite + 1;
                    if (mx > 0) { Bord(py, y, 1, ty, 16, bord, f.Interieur, f.Seuil, simple, true); if (!simple) { Bord(pu, c, 1, tc, 8, bord, f.Interieur, f.Seuil, false, true); Bord(pv, c, 1, tc, 8, bord, f.Interieur, f.Seuil, false, true); } }
                    if (f.Dedans) { for (var k = 4; k < 16; k += 4) Bord(py, y + k, 1, ty, 16, dedans, f.Interieur, f.Seuil, simple, false); if (!simple) { Bord(pu, c + 4, 1, tc, 8, dedans, f.Interieur, f.Seuil, false, false); Bord(pv, c + 4, 1, tc, 8, dedans, f.Interieur, f.Seuil, false, false); } }
                    if (my > 0) { Bord(py, y, ty, 1, 16, bord, f.Interieur, f.Seuil, simple, true); if (!simple) { Bord(pu, c, tc, 1, 8, bord, f.Interieur, f.Seuil, false, true); Bord(pv, c, tc, 1, 8, bord, f.Interieur, f.Seuil, false, true); } }
                    if (f.Dedans) { for (var k = 4; k < 16; k += 4) Bord(py, y + k * ty, ty, 1, 16, dedans, f.Interieur, f.Seuil, simple, false); if (!simple) { Bord(pu, c + 4 * tc, tc, 1, 8, dedans, f.Interieur, f.Seuil, false, false); Bord(pv, c + 4 * tc, tc, 1, 8, dedans, f.Interieur, f.Seuil, false, false); } }
                }
        }

        /// <summary>Un bord : <c>s</c> le traverse, <c>le</c> le suit.</summary>
        private static void Bord(byte[] p, int i, int s, int le, int n, int limite, int interieur, int seuil, bool simple, bool large)
        {
            static int S1(int v) => v < -128 ? -128 : v > 127 ? 127 : v;
            static int S2(int v) => v < -16 ? -16 : v > 15 ? 15 : v;
            for (; n > 0; n--, i += le)
            {
                int p1 = p[i - 2 * s], p0 = p[i - s], q0 = p[i], q1 = p[i + s];
                if (4 * Math.Abs(p0 - q0) + Math.Abs(p1 - q1) > limite) continue;
                var fort = simple;
                if (!simple)
                {
                    int p3 = p[i - 4 * s], p2 = p[i - 3 * s], q2 = p[i + 2 * s], q3 = p[i + 3 * s];
                    if (Math.Abs(p3 - p2) > interieur || Math.Abs(p2 - p1) > interieur || Math.Abs(p1 - p0) > interieur || Math.Abs(q3 - q2) > interieur || Math.Abs(q2 - q1) > interieur || Math.Abs(q1 - q0) > interieur) continue;
                    fort = Math.Abs(p1 - p0) > seuil || Math.Abs(q1 - q0) > seuil;
                }
                if (fort)
                {
                    var a = 3 * (q0 - p0) + S1(p1 - q1);
                    p[i - s] = Borne(p0 + S2(a + 3 >> 3)); p[i] = Borne(q0 - S2(a + 4 >> 3));
                }
                else if (large)
                {
                    int p2 = p[i - 3 * s], q2 = p[i + 2 * s], a = S1(3 * (q0 - p0) + S1(p1 - q1)), a1 = 27 * a + 63 >> 7, a2 = 18 * a + 63 >> 7, a3 = 9 * a + 63 >> 7;
                    p[i - 3 * s] = Borne(p2 + a3); p[i - 2 * s] = Borne(p1 + a2); p[i - s] = Borne(p0 + a1); p[i] = Borne(q0 - a1); p[i + s] = Borne(q1 - a2); p[i + 2 * s] = Borne(q2 - a3);
                }
                else
                {
                    int a = 3 * (q0 - p0), a1 = S2(a + 4 >> 3), a2 = S2(a + 3 >> 3), a3 = a1 + 1 >> 1;
                    p[i - 2 * s] = Borne(p1 + a3); p[i - s] = Borne(p0 + a2); p[i] = Borne(q0 - a1); p[i + s] = Borne(q1 - a3);
                }
            }
        }

        /// <summary>Les trois plans en couleurs ; les teintes, deux fois plus petites, se fondent d'un point à l'autre.</summary>
        private byte[] Couleurs()
        {
            var sortie = new byte[l * h * 4];
            int cl = l + 1 >> 1, ch = h + 1 >> 1;
            void Point(int x, int y, int u, int v)
            {
                static byte C(int a) => (a & ~16383) == 0 ? (byte)(a >> 6) : a < 0 ? (byte)0 : (byte)255;
                int lum = py[(y + 1) * ty + 1 + x] * 19077 >> 8, d = (y * l + x) * 4;
                sortie[d] = C(lum + (u * 33050 >> 8) - 17685); sortie[d + 1] = C(lum - (u * 6419 >> 8) - (v * 13320 >> 8) + 8708); sortie[d + 2] = C(lum + (v * 26149 >> 8) - 14234); sortie[d + 3] = 255;
            }
            for (var y = 0; y < h; y++)
            {
                // La rangée de teintes la plus proche, et sa voisine de l'autre côté.
                int pres = y >> 1, loin = Math.Clamp((y & 1) == 0 ? pres - 1 : pres + 1, 0, ch - 1);
                int a = (pres + 1) * tc + 1, b = (loin + 1) * tc + 1;
                for (var x = 0; x < l; x++)
                {
                    int ici = x >> 1, cote = (x & 1) == 0 ? ici - 1 : ici + 1;
                    if (cote < 0 || cote >= cl) { Point(x, y, 3 * pu[a + ici] + pu[b + ici] + 2 >> 2, 3 * pv[a + ici] + pv[b + ici] + 2 >> 2); continue; }
                    Point(x, y, Fondre(pu, a + ici, a + cote, b + ici, b + cote), Fondre(pv, a + ici, a + cote, b + ici, b + cote));
                }
            }
            return sortie;
        }
        private static int Fondre(byte[] p, int pres, int cote, int dessous, int coin)
        {
            int a = p[pres], b = p[cote], c = p[dessous], d = p[coin];
            return (a + b + c + d + 8 + 2 * (b + c) >> 3) + a >> 1;
        }
    }

    // ─── VP8L : l'image sans perte, et la transparence ────────────────────────

    private sealed class Bits
    {
        private readonly byte[] o; private long i; private readonly long fin;
        public Bits(byte[] octets, int debut, int fin) { o = octets; i = debut * 8L; this.fin = fin * 8L; }
        public int Lire(int n) { var v = 0; for (var k = 0; k < n; k++) v |= Un() << k; return v; }
        public int Un() { if (i >= fin) throw Illisible(); var r = o[(int)(i >> 3)] >> (int)(i & 7) & 1; i++; return r; }
        /// <summary>Les huit bits suivants, sans avancer ; après la fin, des zéros.</summary>
        public int Voir() { var k = (int)(i >> 3); var f = (int)(fin >> 3); return ((k < f ? o[k] : 0) | (k + 1 < f ? o[k + 1] : 0) << 8) >> (int)(i & 7) & 255; }
        public void Avancer(int n) { i += n; if (i > fin) throw Illisible(); }
    }

    /// <summary>Un code de Huffman : les codes courts d'un coup, les longs bit à bit.</summary>
    private sealed class Huffman
    {
        private readonly int[] nombres = new int[16], premiers = new int[16], places = new int[16], symboles;
        private readonly short[] court = new short[256]; private readonly byte[] longueurCourte = new byte[256];
        private readonly int seul = -1;
        public Huffman(byte[] longueurs, int n)
        {
            symboles = new int[n];
            int compte = 0, dernier = 0;
            for (var s = 0; s < n; s++) if (longueurs[s] > 0) { nombres[longueurs[s]]++; compte++; dernier = s; }
            if (compte == 0) { seul = 0; return; }
            if (compte == 1) { seul = dernier; return; }
            int code = 0, place = 0;
            for (var k = 1; k < 16; k++) { code = code + (k > 1 ? nombres[k - 1] : 0) << 1; premiers[k] = code; places[k] = place; place += nombres[k]; if (code + nombres[k] > 1 << k) throw Illisible(); }
            if (premiers[15] + nombres[15] != 1 << 15) throw Illisible();
            var ou = (int[])places.Clone(); var suivant = (int[])premiers.Clone();
            for (var s = 0; s < n; s++)
            {
                int k = longueurs[s]; if (k == 0) continue;
                symboles[ou[k]++] = s;
                var c = suivant[k]++;
                if (k > 8) continue;
                var envers = 0; for (var j = 0; j < k; j++) if ((c >> j & 1) != 0) envers |= 1 << k - 1 - j;
                for (var j = envers; j < 256; j += 1 << k) { court[j] = (short)s; longueurCourte[j] = (byte)k; }
            }
        }
        public int Lire(Bits b)
        {
            if (seul >= 0) return seul;
            var vu = b.Voir(); int k = longueurCourte[vu];
            if (k > 0) { b.Avancer(k); return court[vu]; }
            var code = 0;
            for (k = 1; k < 16; k++) { code = code << 1 | b.Un(); var r = code - premiers[k]; if (r >= 0 && r < nombres[k]) return symboles[places[k] + r]; }
            throw Illisible();
        }
    }

    private sealed class Vp8l
    {
        private readonly Bits b;
        private long pixels;
        public Vp8l(Bits bits) => b = bits;

        public uint[] Lire(int l, int h)
        {
            var suites = new List<(int Genre, int Bits, int Largeur, uint[] Donnees)>(); var vues = 0; var large = l;
            while (b.Lire(1) == 1)
            {
                var genre = b.Lire(2);
                if ((vues & 1 << genre) != 0) throw Illisible();
                vues |= 1 << genre;
                if (genre < 2) { var n = b.Lire(3) + 2; suites.Add((genre, n, large, Image(Blocs(large, n), Blocs(h, n), false))); }
                else if (genre == 2) suites.Add((2, 0, large, Array.Empty<uint>()));
                else
                {
                    var n = b.Lire(8) + 1; var palette = Image(n, 1, false);
                    for (var i = 1; i < n; i++) palette[i] = Somme(palette[i], palette[i - 1]);
                    var serre = n <= 2 ? 3 : n <= 4 ? 2 : n <= 16 ? 1 : 0;
                    suites.Add((3, serre, large, palette)); large = Blocs(large, serre);
                }
            }
            var p = Image(large, h, true);
            for (var k = suites.Count - 1; k >= 0; k--)
            {
                var (genre, n, w, d) = suites[k];
                switch (genre)
                {
                    case 0: Predire(p, w, h, n, d); break;
                    case 1: Croiser(p, w, h, n, d); break;
                    case 2: for (var i = 0; i < p.Length; i++) { var v = p[i] >> 8 & 255; p[i] = p[i] & 0xff00ff00 | (p[i] & 0x00ff00ff) + (v << 16 | v) & 0x00ff00ff; } break;
                    default: p = Colorier(p, w, h, n, d); break;
                }
            }
            return p;
        }

        private static int Blocs(int n, int bits) => n + (1 << bits) - 1 >> bits;
        private static uint Somme(uint a, uint b) => (a & 0xff00ff00) + (b & 0xff00ff00) & 0xff00ff00 | (a & 0x00ff00ff) + (b & 0x00ff00ff) & 0x00ff00ff;

        private uint[] Image(int l, int h, bool principale)
        {
            // Les petites images de réglage s'ajoutent : ensemble, jamais plus que la limite.
            pixels += (long)l * h; if (pixels > 2 * PixelsMax) throw Illisible();
            var cache = 0;
            if (b.Lire(1) == 1) { cache = b.Lire(4); if (cache is < 1 or > 11) throw Illisible(); }
            int groupes = 1, bloc = 0; uint[]? carte = null;
            if (principale && b.Lire(1) == 1)
            {
                bloc = b.Lire(3) + 2; carte = Image(Blocs(l, bloc), Blocs(h, bloc), false);
                for (var i = 0; i < carte.Length; i++) { carte[i] = carte[i] >> 8 & 0xffff; groupes = Math.Max(groupes, (int)carte[i] + 1); }
            }
            var codes = new Huffman[groupes][];
            for (var g = 0; g < groupes; g++) codes[g] = new[] { Code(280 + (cache > 0 ? 1 << cache : 0)), Code(256), Code(256), Code(256), Code(40) };
            var p = new uint[l * h]; var couleurs = cache > 0 ? new uint[1 << cache] : null;
            int largeBloc = Blocs(l, bloc), garde = 0;
            void Garder(int jusque) { if (couleurs is null) return; for (; garde < jusque; garde++) couleurs[(int)(0x1e35a7bdu * p[garde] >> 32 - cache)] = p[garde]; }
            for (var i = 0; i < p.Length;)
            {
                int x = i % l, y = i / l;
                var c = codes[carte is null ? 0 : (int)carte[(y >> bloc) * largeBloc + (x >> bloc)]];
                var s = c[0].Lire(b);
                if (s < 256) { uint r = (uint)c[1].Lire(b), bl = (uint)c[2].Lire(b), a = (uint)c[3].Lire(b); p[i++] = a << 24 | r << 16 | (uint)s << 8 | bl; }
                else if (s < 280)
                {
                    var n = Longueur(s - 256); var d = Longueur(c[4].Lire(b));
                    if (d > 120) d -= 120; else { int v = Voisins[d - 1]; d = Math.Max(1, (v >> 4) * l + 8 - (v & 15)); }
                    if (d > i || n > p.Length - i) throw Illisible();
                    for (; n > 0; n--, i++) p[i] = p[i - d];
                }
                else { Garder(i); p[i++] = couleurs![s - 280]; }
            }
            return p;
        }

        private int Longueur(int s) { if (s < 4) return s + 1; var n = s - 2 >> 1; return (2 + (s & 1) << n) + b.Lire(n) + 1; }

        private Huffman Code(int n)
        {
            var l = new byte[n];
            if (b.Lire(1) == 1)
            {
                var deux = b.Lire(1); var s = b.Lire(b.Lire(1) == 1 ? 8 : 1);
                if (s >= n) throw Illisible();
                l[s] = 1;
                if (deux == 1) { s = b.Lire(8); if (s >= n) throw Illisible(); l[s] = 1; }
                return new Huffman(l, n);
            }
            var ll = new byte[19]; var combien = b.Lire(4) + 4;
            for (var i = 0; i < combien; i++) ll[OrdreLongueurs[i]] = (byte)b.Lire(3);
            var code = new Huffman(ll, 19);
            var reste = n;
            if (b.Lire(1) == 1) { reste = 2 + b.Lire(2 + 2 * b.Lire(3)); if (reste > n) throw Illisible(); }
            byte avant = 8;
            for (var i = 0; i < n && reste-- > 0;)
            {
                var c = code.Lire(b);
                if (c < 16) { l[i++] = (byte)c; if (c != 0) avant = (byte)c; continue; }
                var fois = c == 16 ? 3 + b.Lire(2) : c == 17 ? 3 + b.Lire(3) : 11 + b.Lire(7);
                if (i + fois > n) throw Illisible();
                if (c == 16) Array.Fill(l, avant, i, fois);
                i += fois;
            }
            return new Huffman(l, n);
        }

        private static uint Moyenne(uint a, uint b) => ((a ^ b) & 0xfefefefe) / 2 + (a & b);
        private static void Predire(uint[] p, int l, int h, int bits, uint[] modes)
        {
            var large = Blocs(l, bits);
            for (var y = 0; y < h; y++)
                for (var x = 0; x < l; x++)
                {
                    var i = y * l + x; uint v;
                    if (y == 0) v = x == 0 ? 0xff000000 : p[i - 1];
                    else if (x == 0) v = p[i - l];
                    else
                    {
                        uint g = p[i - 1], t = p[i - l], td = p[i - l + 1], tg = p[i - l - 1];
                        v = (modes[(y >> bits) * large + (x >> bits)] >> 8 & 15) switch
                        {
                            1 => g, 2 => t, 3 => td, 4 => tg, 5 => Moyenne(Moyenne(g, td), t), 6 => Moyenne(g, tg), 7 => Moyenne(g, t), 8 => Moyenne(tg, t), 9 => Moyenne(t, td),
                            10 => Moyenne(Moyenne(g, tg), Moyenne(t, td)), 11 => Choisir(g, t, tg), 12 => Pente(g, t, tg), 13 => DemiPente(Moyenne(g, t), tg), _ => 0xff000000,
                        };
                    }
                    p[i] = Somme(p[i], v);
                }
        }
        private static int O(uint c, int d) => (int)(c >> d & 255);
        private static uint Choisir(uint g, uint t, uint tg)
        {
            var e = 0; for (var d = 0; d < 32; d += 8) e += Math.Abs(O(g, d) - O(tg, d)) - Math.Abs(O(t, d) - O(tg, d));
            return e <= 0 ? t : g;
        }
        private static uint Pente(uint g, uint t, uint tg) { uint r = 0; for (var d = 0; d < 32; d += 8) r |= (uint)Math.Clamp(O(g, d) + O(t, d) - O(tg, d), 0, 255) << d; return r; }
        private static uint DemiPente(uint m, uint tg) { uint r = 0; for (var d = 0; d < 32; d += 8) r |= (uint)Math.Clamp(O(m, d) + (O(m, d) - O(tg, d)) / 2, 0, 255) << d; return r; }

        private static void Croiser(uint[] p, int l, int h, int bits, uint[] reglages)
        {
            var large = Blocs(l, bits);
            static int D(uint m, int d, int c) => (sbyte)(m >> d) * (sbyte)c >> 5;
            for (var y = 0; y < h; y++)
                for (var x = 0; x < l; x++)
                {
                    var i = y * l + x; var c = p[i]; var m = reglages[(y >> bits) * large + (x >> bits)];
                    int v = O(c, 8), r = O(c, 16) + D(m, 0, v) & 255, bl = O(c, 0) + D(m, 8, v) + D(m, 16, r) & 255;
                    p[i] = c & 0xff00ff00 | (uint)r << 16 | (uint)bl;
                }
        }

        private static uint[] Colorier(uint[] p, int l, int h, int serre, uint[] palette)
        {
            var r = new uint[l * h]; int large = Blocs(l, serre), bits = 8 >> serre, masque = (1 << bits) - 1;
            for (var y = 0; y < h; y++)
                for (var x = 0; x < l; x++)
                {
                    var k = O(p[y * large + (x >> serre)], 8) >> (x & (1 << serre) - 1) * bits & masque;
                    r[y * l + x] = k < palette.Length ? palette[k] : 0;
                }
            return r;
        }
    }

    // ─── Les tables du format ─────────────────────────────────────────────────

    private static readonly int[] Bandes = { 0, 1, 2, 3, 6, 4, 5, 6, 6, 6, 6, 6, 6, 6, 6, 7 }, Zigzag = { 0, 1, 4, 8, 5, 2, 3, 6, 9, 12, 13, 10, 7, 11, 14, 15 };
    private static readonly int[][] Grands = { new[] { 173, 148, 140 }, new[] { 176, 155, 140, 135 }, new[] { 180, 157, 141, 134, 130 }, new[] { 254, 254, 243, 230, 196, 177, 153, 140, 133, 130, 129 } };
    private static readonly int[] ArbreModes = { 0, 1, -1, 2, -2, 3, 4, 6, -3, 5, -4, -5, -6, 7, -7, 8, -8, -9 };
    private static readonly int[] OrdreLongueurs = { 17, 18, 0, 1, 2, 3, 4, 5, 16, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15 };
    private static readonly byte[] ProbasDepart = Convert.FromBase64String("gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA/Yj+/+TbgICAgIC9gfL/49X/24CAgGp+4/zW0f//gICAAWL4/+zi//+AgIC1he7+3er/moCAgE6GyvfGtP/bgICAAbn5//P/gICAgIC4lvf/7OCAgICAgE1u2P/s5oCAgICAAWX7//H/gICAgICqi/H87NH//4CAgCV0xPPk////gICAAcz+//X/gICAgIDPoPr/7oCAgICAgGZn5//Tq4CAgICAAZj8//D/gICAgICxh/P/6uGAgICAgFCB0//C4ICAgICAAQH/gICAgICAgID2Af+AgICAgICAgP+AgICAgICAgICAxiPt38G7oqCRmz6DLcbdrLDcnfzdAUQvktCVp92i/9+AAZXx/93g//+AgIC4jer93tz/x4CAgFFjtfKwvvnK//+AAYHo/dbF8sT//4BjedL6ycb/yoCAgBdbo/Kqu/fS//+AAcj2/+r/gICAgIBtsvH/5/X//4CAgCyCyf3NwP//gICAAYTv+9vR/6WAgIBeiOH72r7//4CAgBZkrvW6of/HgICAAbb5/+jrgICAgIB8j/H/4+qAgICAgCNNtfvB0//NgICAAZ33/+zn//+AgIB5jev/4eP//4CAgC1jvPvD2f/ggICAAQH7/9X/gICAgIDLAfj//4CAgICAgIkBsf/g/4CAgICA/Qn4+8/Q/8CAgICvDeDzwbn5xv//gEkRq92hs+yn/+qAAV/3/dS3//+AgIDvWvT609H//4CAgJtNw/i8w///gICAARjv+9rb/82AgIDJM9v/xLqAgICAgEUuvu/J2v/kgICAAb/7//+AgICAgIDfpfn/1f+AgICAgI18+P//gICAgICAARD4//+AgICAgIC+JOb/7P+AgICAgJUB/4CAgICAgICAAeL/gICAgICAgID3wP+AgICAgICAgPCA/4CAgICAgICAAYb8//+AgICAgIDVPvr//4CAgICAgDdd/4CAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAyhjV67q/3KDwr/9+Jrboqbjkrv+7gD0uituXsvCq/9iAAXDm+se/95///4CmbeT809f/roCAgCdNouistPWy//+AATTc9sbH+dz//4B8Sr/zt8H63f//gBhHgtuaqvO2//+AAbbh+dvw/+CAgICVluL82M3/q4CAgBxsqvK3wv7f//+AAVHm/MzL/8CAgIB7ZtH3vMT/6YCAgBRfmfOkrf/LgICAAd74/9jVgICAgICor/b8683//4CAgC901//T1P//gICAAXns/dTW//+AgICNVNX8ycr/24CAgCpQoPCiuf/NgICAAQH/gICAgICAgID0Af+AgICAgICAgO4B/4CAgICAgICA");
    private static readonly byte[] ProbasChangees = Convert.FromBase64String("////////////////////////////////////////////sPb////////////f8fz///////////n9/f////////////T8///////////q/v7///////////3///////////////b+///////////v/f7///////////7//v////////////j+///////////7//7///////////////////////////3+///////////7/v7///////////7//v////////////79//7////////6//7//v////////7/////////////////////////////////////////////////////////2f/////////////h/PH9///+/////+r68fr9//3+//////7////////////f/v7//////////+79/v7///////////j+///////////5/v////////////////////////////3////////////3/v////////////////////////////3+///////////8//////////////////////////////7+///////////9//////////////////////////////79///////////6//////////////7/////////////////////////////////////////////////////////uvv6///////////q+/T+//////////v78/3+//7///////3+///////////s/f7///////////v9/f7+//////////7+///////////+/v7///////////////////////////7////////////+/v////////////7////////////////////////////+////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////+P/////////////6/vz+//////////j++f3///////////39///////////2/f3///////////z++/7+//////////78///////////4/v3///////////3//v7///////////v+///////////1+/7///////////39/v////////////v9///////////8/f7////////////+//////////////z////////////5//7//////////////v/////////////9///////////6///////////////////////////////////////////+////////////////////////////");
    private static readonly byte[] ProbasModes = Convert.FromBase64String("53gwWXNxeJhwmLNAfqp2LkZfr0WPUFVSSJtnODoKq9q9EQ2YchoRoyzDFQqteRhQwxo+LEBVkEcKJqvVkCIaqi43E4igIc5HPxQIcnLQDAniUSgLYLZUHRAkhrdZiWJlaqWUSLtkgp1vIEtQQmanY0o+KOqAKTUJsvGNGghrSisakkmmMRedQSZpoDM0H3OAaE8MG9n/VxEHV0RHLHIzD7oXLykObra3FRHCQi0ZZsW9FxIWWFiTliouLcTNK2G3dVUmI7M9JzXIVxoVK+irOCIzaHJmHV1NJxxVqzqlWmJAIhZ0zhciK6ZJazYgGjMBUSsfRBlqFkCrJOFyIhMVZoS8EEx8PhJOX1U5MjAzwWUjn9dvWS5vPJQfrNvkFRJvcHFNVbP/JnhyKCoBxPXRChltWCsdjKbVJSuaPT8em0MtRAHRZFAIK5oBMxpHjk5OEP+AIsWrKSgFZtO3BAHdMzIRqNHAFxlSih8kqxumJizlQ1c6qVJzGjuzPztatDumXUmaKCgVdI/RIievLw8QtyLfMS23LhEhtwZiDyC3OS4WGIABNhElQSBJcxyAF4DNKAMJczPAEgbfVyUJcztNQBUvaDcs2gk2NYLiQFpGzSgpFxo5NjlwuAUpJqbVHiIahZh0CiCGJxM13RpyIEn/HwlB6gIPAXZJSyAMM8D/oCszWB8jQ2ZVN7pVOBUXbzvNLSXANyZGfElmASJifWIqWGhVda9SX1Q1WYBkcWUtS097LzOAUasBOREFR2Y5NSkxJiENeTlJGgFVKQpDik1uWi9ycxUCCmb/phcGZR0QClWAZcQaORIKZmbVIhQrdRQPJKOARAEaZj1HJSI1H/PARTxHJkl3HN4lRC2AIgEvC/WrPhETRpJVNz5GJSslmmSjVaABPwlciBxAIMlVSw8JCUD/uHcQVgYcBUD/GfgBOAgRhIn/N3SAOg8UUoc5GnkopDIfiZqFGSPaM2csg4N7HwaeVihAh5TgLbeAFhoRg/CaDgHRLRAVW0DeBwHFOBUnmzyKF2bVUwwNNsD/RC8cVRpVVYCAIJKrEgsHP5CrBAT2IxsKkq6rDBqAvlAjY7RQfjYtVX4vV7AzKRQgZUuAi3aSdIBVOCkPsOxVJQk+Rx4Rd3b/ERKKZSY8ijdGKxqOkiQTHqv/YRsUii09PtsBUbxAICkUdZeOFBWjcBMMPcOAMAQY");
    private static readonly byte[] PasDc = Convert.FromBase64String("BAUGBwgJCgoLDA0ODxARERITFBQVFRYWFxcYGRkaGxwdHh8gISIjJCUlJicoKSorLC0uLi8wMTIzNDU2Nzg5Ojs8PT4/QEFCQ0RFRkdISUpLTExNTk9QUVJTVFVWV1hZW11fYGJkZWZoamxucHJ0dnp8foCChIaIioyPkZSXmp0=");
    private static readonly int[] PasAc = { 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 60, 62, 64, 66, 68, 70, 72, 74, 76, 78, 80, 82, 84, 86, 88, 90, 92, 94, 96, 98, 100, 102, 104, 106, 108, 110, 112, 114, 116, 119, 122, 125, 128, 131, 134, 137, 140, 143, 146, 149, 152, 155, 158, 161, 164, 167, 170, 173, 177, 181, 185, 189, 193, 197, 201, 205, 209, 213, 217, 221, 225, 229, 234, 239, 245, 249, 254, 259, 264, 269, 274, 279, 284 };
    private static readonly byte[] Voisins = Convert.FromBase64String("GAcXGSgGJykWGiYqOAU3ORUbNjolK0gER0kUHDU7RkokLFhFSzQ8A1dZEx1WWiMtRExVWzM9aAJnaRIeZmoiLlRcQ01lazI+eAF3eVNdER9kbEJOdnohL3V7MT9jbVJeAHR8QU8QIGJuMHN9UV9Acn5hb1Bxf2Bw");
}

/// <summary>Une image pour l'écran : par Windows, et par Humalis quand Windows ne lit pas le WebP.</summary>
public static class ImagesHumalis
{
    public static BitmapSource Lire(byte[] octets)
    {
        try
        {
            var image = new BitmapImage();
            image.BeginInit();
            image.CacheOption = BitmapCacheOption.OnLoad;
            image.StreamSource = new MemoryStream(octets);
            image.EndInit();
            image.Freeze();
            return image;
        }
        catch (Exception) when (WebpHumalis.Reconnue(octets))
        {
            var (l, h, bgra) = WebpHumalis.Lire(octets);
            var image = BitmapSource.Create(l, h, 96, 96, PixelFormats.Bgra32, null, bgra, l * 4);
            image.Freeze();
            return image;
        }
    }

    /// <summary>Une image rangée dans l'application, ou un fichier de cet ordinateur.</summary>
    public static BitmapSource Ouvrir(Uri adresse)
    {
        try { return new BitmapImage(adresse); }
        catch (Exception)
        {
            using var flux = adresse.IsFile ? File.OpenRead(adresse.LocalPath) : Application.GetResourceStream(adresse)?.Stream ?? throw new FileNotFoundException(adresse.ToString());
            using var octets = new MemoryStream();
            flux.CopyTo(octets);
            return Lire(octets.ToArray());
        }
    }

    /// <summary>Une image d'un serveur : elle s'affiche en arrivant ; illisible par Windows, elle se relit ici.</summary>
    public static void Poser(Image vue, Uri adresse, HttpClient client, Action? manquer = null)
    {
        var image = new BitmapImage(adresse);
        vue.Source = image;
        async void Relire(object? _, ExceptionEventArgs e)
        {
            try
            {
                var octets = await client.GetByteArrayAsync(adresse);
                if (!WebpHumalis.Reconnue(octets)) { Manquer(); return; }
                var lue = await Task.Run(() => Lire(octets));
                // Une autre image a pu prendre sa place entre-temps.
                if (ReferenceEquals(vue.Source, image)) vue.Source = lue;
            }
            catch (Exception) { Manquer(); }
        }
        void Manquer() { if (ReferenceEquals(vue.Source, image)) manquer?.Invoke(); }
        image.DownloadFailed += (_, _) => Manquer();
        image.DecodeFailed += Relire;
    }
}
`;

/** La licence des tables reprises de libwebp, recopiée dans chaque projet produit. */
export const LICENCE_LIBWEBP = "Copyright (c) 2010, Google Inc. All rights reserved.\n\nRedistribution and use in source and binary forms, with or without\nmodification, are permitted provided that the following conditions are\nmet:\n\n  * Redistributions of source code must retain the above copyright\n    notice, this list of conditions and the following disclaimer.\n\n  * Redistributions in binary form must reproduce the above copyright\n    notice, this list of conditions and the following disclaimer in\n    the documentation and/or other materials provided with the\n    distribution.\n\n  * Neither the name of Google nor the names of its contributors may\n    be used to endorse or promote products derived from this software\n    without specific prior written permission.\n\nTHIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS\n\"AS IS\" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT\nLIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR\nA PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT\nHOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL,\nSPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT\nLIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE,\nDATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY\nTHEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT\n(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE\nOF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.\n\n";
