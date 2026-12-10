/**
 * La vision (S7) sur Windows : notre propre enveloppe C (`humalis-vision.h` / `humalis-vision.cpp`,
 * compilée en `humalis-vision.dll` autour d'OpenCV 5.1.0 officiel) appelée par P/Invoke depuis C#
 * (décision § 10 bis #9 : pas OpenCvSharp).
 */
import {
  EMPREINTE_OPENCV_WINDOWS_ARM64,
  EMPREINTE_OPENCV_WINDOWS_X64,
  HUMALIS_VISION_CPP,
  HUMALIS_VISION_H,
  VERSION_OPENCV,
} from '../commun/vision-natif.js';

/** CMakeLists.txt pour construire `humalis-vision.dll` (MSVC / Clang-CL) contre OpenCV 5.1.0 officiel. */
const CMAKE_VISION_WINDOWS = `# Produit par Humalis : enveloppe C humalis-vision.dll autour d'OpenCV ${VERSION_OPENCV} (appelée par P/Invoke depuis C#).
# Empreintes officielles OpenCV ${VERSION_OPENCV} Windows :
#   x64   : ${EMPREINTE_OPENCV_WINDOWS_X64}
#   arm64 : ${EMPREINTE_OPENCV_WINDOWS_ARM64}
cmake_minimum_required(VERSION 3.20)
project(humalis_vision CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

find_package(OpenCV ${VERSION_OPENCV} REQUIRED COMPONENTS core imgproc objdetect imgcodecs)

add_library(humalis-vision SHARED humalis-vision.cpp)
target_compile_definitions(humalis-vision PRIVATE HUMALIS_VISION_EXPORTS)
target_include_directories(humalis-vision PRIVATE \${CMAKE_CURRENT_SOURCE_DIR} \${OpenCV_INCLUDE_DIRS})
target_link_libraries(humalis-vision PRIVATE \${OpenCV_LIBS})
set_target_properties(humalis-vision PROPERTIES PREFIX "")
`;

/** Fichiers natifs C/C++ livrés dans `natif/vision/` du projet Windows. */
export function fichiersVisionWindows(dossier = 'natif/vision'): Map<string, string> {
  return new Map([
    [`${dossier}/CMakeLists.txt`, CMAKE_VISION_WINDOWS],
    [`${dossier}/humalis-vision.h`, HUMALIS_VISION_H],
    [`${dossier}/humalis-vision.cpp`, HUMALIS_VISION_CPP],
  ]);
}

/** `Humalis/Vision.cs` : P/Invoke C# vers `humalis-vision.dll` + méthodes `V.Vision*` et `V.PlusGrandeDe`. */
export const VISION_CS = String.raw`// Produit par Humalis : la vision (S7) sur Windows par P/Invoke vers humalis-vision.dll (OpenCV ${VERSION_OPENCV}).
using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;

namespace Humalis;

public sealed record ImageVisionHumalis(byte[] Octets, int Largeur, int Hauteur)
{
    public override string ToString() => $"image({Largeur}x{Hauteur})";
}

internal static class VisionNatif
{
    private const string DLL = "humalis-vision";

    [StructLayout(LayoutKind.Sequential)]
    internal struct HumalisTache
    {
        public double CentreX;
        public double CentreY;
        public double Surface;
        public int BoiteX;
        public int BoiteY;
        public int BoiteLargeur;
        public int BoiteHauteur;
    }

    [StructLayout(LayoutKind.Sequential)]
    internal struct HumalisLigne
    {
        public double DebutX;
        public double DebutY;
        public double FinX;
        public double FinY;
        public double Angle;
    }

    [StructLayout(LayoutKind.Sequential)]
    internal struct HumalisCodeQr
    {
        public IntPtr Texte;
        public double CentreX;
        public double CentreY;
        public int BoiteX;
        public int BoiteY;
        public int BoiteLargeur;
        public int BoiteHauteur;
    }

    [StructLayout(LayoutKind.Sequential)]
    internal struct HumalisPixel
    {
        public int Rouge;
        public int Vert;
        public int Bleu;
    }

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)]
    internal static extern IntPtr hv_decoder(byte[] octets, nuint taille, byte[] erreur, nuint tailleErreur);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)]
    internal static extern void hv_liberer_image(IntPtr img);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)]
    internal static extern int hv_largeur(IntPtr img);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)]
    internal static extern int hv_hauteur(IntPtr img);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)]
    internal static extern IntPtr hv_gris(IntPtr img, byte[] erreur, nuint tailleErreur);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)]
    internal static extern IntPtr hv_redimensionner(IntPtr img, int largeur, int hauteur, byte[] erreur, nuint tailleErreur);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)]
    internal static extern IntPtr hv_flou(IntPtr img, int rayon, byte[] erreur, nuint tailleErreur);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)]
    internal static extern IntPtr hv_bords(IntPtr img, byte[] erreur, nuint tailleErreur);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl, CharSet = CharSet.Ansi)]
    internal static extern int hv_taches(IntPtr img, string couleur, double tolerance, out IntPtr outTaches, out nuint outNb, byte[] erreur, nuint tailleErreur);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)]
    internal static extern void hv_liberer_taches(IntPtr taches);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)]
    internal static extern int hv_lignes(IntPtr img, out IntPtr outLignes, out nuint outNb, byte[] erreur, nuint tailleErreur);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)]
    internal static extern void hv_liberer_lignes(IntPtr lignes);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)]
    internal static extern int hv_codes_qr(IntPtr img, out IntPtr outCodes, out nuint outNb, byte[] erreur, nuint tailleErreur);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)]
    internal static extern void hv_liberer_codes_qr(IntPtr codes, nuint nb);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)]
    internal static extern int hv_pixel(IntPtr img, int x, int y, out HumalisPixel pixel, byte[] erreur, nuint tailleErreur);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl, CharSet = CharSet.Ansi)]
    internal static extern int hv_encoder(IntPtr img, string extension, out IntPtr outOctets, out nuint outTaille, byte[] erreur, nuint tailleErreur);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)]
    internal static extern void hv_liberer_octets(IntPtr octets);
}

public static partial class V
{
    private static readonly HashSet<string> ExtensionsVisionPermises = new(StringComparer.OrdinalIgnoreCase)
    {
        ".png", ".jpg", ".jpeg", ".webp", ".bmp"
    };

    private static string LireErreurVision(byte[] tampon, string defaut)
    {
        var n = Array.IndexOf(tampon, (byte)0);
        var texte = Encoding.UTF8.GetString(tampon, 0, n >= 0 ? n : tampon.Length);
        return string.IsNullOrEmpty(texte) ? defaut : texte;
    }

    private static byte[] ExtraireOctetsVision(object? source)
    {
        if (source is ImageVisionHumalis img) return img.Octets;
        if (source is byte[] b) return b;
        if (source is IDictionary<string, object?> dict)
        {
            if (dict.TryGetValue("octets", out var o) && o is byte[] bo) return bo;
            if (dict.TryGetValue("chemin", out var c) && c is string chemin && File.Exists(chemin)) return File.ReadAllBytes(chemin);
        }
        throw new InvalidOperationException("la valeur fournie n'est pas une image (octets PNG, JPEG, WebP ou BMP attendus).");
    }

    private static (string chemin, string ext) VerifierCheminImageVision(string chemin)
    {
        if (string.IsNullOrEmpty(chemin)) throw new InvalidOperationException("le chemin d'enregistrement d'image est vide.");
        if (chemin.Contains('\0')) throw new InvalidOperationException("le chemin d'image contient un caractère interdit.");
        if (Path.IsPathRooted(chemin) || chemin.StartsWith("/") || chemin.StartsWith("\\") || chemin.Contains("://"))
            throw new InvalidOperationException("chemin d'image absolu ou adresse interdits : utilisez un chemin relatif dans le projet.");
        foreach (var seg in chemin.Split('/', '\\'))
            if (seg == "..") throw new InvalidOperationException("le chemin d'image ne peut pas sortir du projet avec « .. ».");
        var ext = Path.GetExtension(chemin).ToLowerInvariant();
        if (string.IsNullOrEmpty(ext)) throw new InvalidOperationException("extension d'image manquante : utilisez .png, .jpg, .jpeg, .webp ou .bmp.");
        if (!ExtensionsVisionPermises.Contains(ext))
            throw new InvalidOperationException("format d'image non autorisé : utilisez .png, .jpg, .jpeg, .webp ou .bmp.");
        return (chemin, ext);
    }

    private static IntPtr DecoderVision(object? source)
    {
        var octets = ExtraireOctetsVision(source);
        var err = new byte[512];
        var img = VisionNatif.hv_decoder(octets, (nuint)octets.Length, err, (nuint)err.Length);
        if (img == IntPtr.Zero) throw new InvalidOperationException(LireErreurVision(err, "impossible de décoder l'image."));
        return img;
    }

    private static byte[] EncoderVision(IntPtr img, string ext)
    {
        var err = new byte[512];
        var rc = VisionNatif.hv_encoder(img, ext, out var ptr, out var taille, err, (nuint)err.Length);
        if (rc != 0 || ptr == IntPtr.Zero) throw new InvalidOperationException(LireErreurVision(err, "impossible d'encoder l'image."));
        try
        {
            var res = new byte[(int)taille];
            Marshal.Copy(ptr, res, 0, res.Length);
            return res;
        }
        finally
        {
            VisionNatif.hv_liberer_octets(ptr);
        }
    }

    private static ImageVisionHumalis EmballerVision(IntPtr img)
    {
        var l = VisionNatif.hv_largeur(img);
        var h = VisionNatif.hv_hauteur(img);
        var octets = EncoderVision(img, ".png");
        return new ImageVisionHumalis(octets, l, h);
    }

    public static ImageVisionHumalis VisionGris(object? source)
    {
        var img = DecoderVision(source);
        try
        {
            var err = new byte[512];
            var outImg = VisionNatif.hv_gris(img, err, (nuint)err.Length);
            if (outImg == IntPtr.Zero) throw new InvalidOperationException(LireErreurVision(err, "échec de niveaux de gris."));
            try { return EmballerVision(outImg); } finally { VisionNatif.hv_liberer_image(outImg); }
        }
        finally { VisionNatif.hv_liberer_image(img); }
    }

    public static ImageVisionHumalis VisionRedimensionner(object? source, object? largeur, object? hauteur)
    {
        var img = DecoderVision(source);
        try
        {
            var err = new byte[512];
            var outImg = VisionNatif.hv_redimensionner(img, Convert.ToInt32(Nombre(largeur)), Convert.ToInt32(Nombre(hauteur)), err, (nuint)err.Length);
            if (outImg == IntPtr.Zero) throw new InvalidOperationException(LireErreurVision(err, "échec du redimensionnement."));
            try { return EmballerVision(outImg); } finally { VisionNatif.hv_liberer_image(outImg); }
        }
        finally { VisionNatif.hv_liberer_image(img); }
    }

    public static ImageVisionHumalis VisionFlou(object? source, object? rayon)
    {
        var img = DecoderVision(source);
        try
        {
            var err = new byte[512];
            var outImg = VisionNatif.hv_flou(img, Convert.ToInt32(Nombre(rayon)), err, (nuint)err.Length);
            if (outImg == IntPtr.Zero) throw new InvalidOperationException(LireErreurVision(err, "échec du flou."));
            try { return EmballerVision(outImg); } finally { VisionNatif.hv_liberer_image(outImg); }
        }
        finally { VisionNatif.hv_liberer_image(img); }
    }

    public static ImageVisionHumalis VisionBords(object? source)
    {
        var img = DecoderVision(source);
        try
        {
            var err = new byte[512];
            var outImg = VisionNatif.hv_bords(img, err, (nuint)err.Length);
            if (outImg == IntPtr.Zero) throw new InvalidOperationException(LireErreurVision(err, "échec de la détection de bords."));
            try { return EmballerVision(outImg); } finally { VisionNatif.hv_liberer_image(outImg); }
        }
        finally { VisionNatif.hv_liberer_image(img); }
    }

    public static List<object?> VisionTaches(object? source, object? couleur, object? tolerance = null)
    {
        var img = DecoderVision(source);
        try
        {
            var err = new byte[512];
            var tol = tolerance == null ? -1.0 : Nombre(tolerance);
            var rc = VisionNatif.hv_taches(img, Texte(couleur), tol, out var ptr, out var nb, err, (nuint)err.Length);
            if (rc != 0) throw new InvalidOperationException(LireErreurVision(err, "échec de la détection de taches."));
            try
            {
                var liste = new List<object?>((int)nb);
                var taille = Marshal.SizeOf<VisionNatif.HumalisTache>();
                for (var i = 0; i < (int)nb; i++)
                {
                    var t = Marshal.PtrToStructure<VisionNatif.HumalisTache>(IntPtr.Add(ptr, i * taille));
                    liste.Add(new Dictionary<string, object?>
                    {
                        ["centre"] = new Dictionary<string, object?> { ["x"] = t.CentreX, ["y"] = t.CentreY },
                        ["surface"] = t.Surface,
                        ["boite"] = new Dictionary<string, object?> { ["x"] = (double)t.BoiteX, ["y"] = (double)t.BoiteY, ["largeur"] = (double)t.BoiteLargeur, ["hauteur"] = (double)t.BoiteHauteur },
                    });
                }
                return liste;
            }
            finally { VisionNatif.hv_liberer_taches(ptr); }
        }
        finally { VisionNatif.hv_liberer_image(img); }
    }

    public static List<object?> VisionLignes(object? source)
    {
        var img = DecoderVision(source);
        try
        {
            var err = new byte[512];
            var rc = VisionNatif.hv_lignes(img, out var ptr, out var nb, err, (nuint)err.Length);
            if (rc != 0) throw new InvalidOperationException(LireErreurVision(err, "échec de la détection de lignes."));
            try
            {
                var liste = new List<object?>((int)nb);
                var taille = Marshal.SizeOf<VisionNatif.HumalisLigne>();
                for (var i = 0; i < (int)nb; i++)
                {
                    var l = Marshal.PtrToStructure<VisionNatif.HumalisLigne>(IntPtr.Add(ptr, i * taille));
                    liste.Add(new Dictionary<string, object?>
                    {
                        ["debut"] = new Dictionary<string, object?> { ["x"] = l.DebutX, ["y"] = l.DebutY },
                        ["fin"] = new Dictionary<string, object?> { ["x"] = l.FinX, ["y"] = l.FinY },
                        ["angle"] = l.Angle,
                    });
                }
                return liste;
            }
            finally { VisionNatif.hv_liberer_lignes(ptr); }
        }
        finally { VisionNatif.hv_liberer_image(img); }
    }

    public static List<object?> VisionCodesQr(object? source)
    {
        var img = DecoderVision(source);
        try
        {
            var err = new byte[512];
            var rc = VisionNatif.hv_codes_qr(img, out var ptr, out var nb, err, (nuint)err.Length);
            if (rc != 0) throw new InvalidOperationException(LireErreurVision(err, "échec de la lecture des codes QR."));
            try
            {
                var liste = new List<object?>((int)nb);
                var taille = Marshal.SizeOf<VisionNatif.HumalisCodeQr>();
                for (var i = 0; i < (int)nb; i++)
                {
                    var c = Marshal.PtrToStructure<VisionNatif.HumalisCodeQr>(IntPtr.Add(ptr, i * taille));
                    var texte = c.Texte == IntPtr.Zero ? "" : (Marshal.PtrToStringUTF8(c.Texte) ?? "");
                    liste.Add(new Dictionary<string, object?>
                    {
                        ["texte"] = texte,
                        ["centre"] = new Dictionary<string, object?> { ["x"] = c.CentreX, ["y"] = c.CentreY },
                        ["boite"] = new Dictionary<string, object?> { ["x"] = (double)c.BoiteX, ["y"] = (double)c.BoiteY, ["largeur"] = (double)c.BoiteLargeur, ["hauteur"] = (double)c.BoiteHauteur },
                    });
                }
                return liste;
            }
            finally { VisionNatif.hv_liberer_codes_qr(ptr, nb); }
        }
        finally { VisionNatif.hv_liberer_image(img); }
    }

    public static Dictionary<string, object?> VisionPixel(object? source, object? x, object? y)
    {
        var img = DecoderVision(source);
        try
        {
            var err = new byte[512];
            var rc = VisionNatif.hv_pixel(img, Convert.ToInt32(Nombre(x)), Convert.ToInt32(Nombre(y)), out var p, err, (nuint)err.Length);
            if (rc != 0) throw new InvalidOperationException(LireErreurVision(err, "échec de la lecture du pixel."));
            return new Dictionary<string, object?> { ["rouge"] = (double)p.Rouge, ["vert"] = (double)p.Vert, ["bleu"] = (double)p.Bleu };
        }
        finally { VisionNatif.hv_liberer_image(img); }
    }

    public static double VisionLargeur(object? source)
    {
        if (source is ImageVisionHumalis img && img.Largeur > 0) return img.Largeur;
        var p = DecoderVision(source);
        try { return VisionNatif.hv_largeur(p); } finally { VisionNatif.hv_liberer_image(p); }
    }

    public static double VisionHauteur(object? source)
    {
        if (source is ImageVisionHumalis img && img.Hauteur > 0) return img.Hauteur;
        var p = DecoderVision(source);
        try { return VisionNatif.hv_hauteur(p); } finally { VisionNatif.hv_liberer_image(p); }
    }

    public static void VisionEnregistrer(object? source, string chemin)
    {
        var (relatif, ext) = VerifierCheminImageVision(chemin);
        var racine = Path.GetFullPath(Directory.GetCurrentDirectory());
        var cible = Path.GetFullPath(Path.Combine(racine, relatif));
        var prefixe = racine.EndsWith(Path.DirectorySeparatorChar) ? racine : racine + Path.DirectorySeparatorChar;
        if (!cible.StartsWith(prefixe, StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("le chemin d'image ne peut pas sortir du projet.");
        var img = DecoderVision(source);
        try
        {
            var octets = EncoderVision(img, ext);
            var dossier = Path.GetDirectoryName(cible);
            if (!string.IsNullOrEmpty(dossier)) Directory.CreateDirectory(dossier);
            File.WriteAllBytes(cible, octets);
        }
        finally { VisionNatif.hv_liberer_image(img); }
    }

    public static object? PlusGrandeDe(object? source)
    {
        if (source is not System.Collections.IEnumerable seq)
            throw new InvalidOperationException("« la plus grande de » attend une liste non vide.");
        object? meilleur = null;
        var maxScore = double.NegativeInfinity;
        var trouve = false;
        foreach (var item in seq)
        {
            double score = double.NegativeInfinity;
            if (item is IDictionary<string, object?> d && d.TryGetValue("surface", out var s)) score = Nombre(s);
            else if (item is double or int or long or float or decimal) score = Nombre(item);
            if (!trouve || score > maxScore)
            {
                trouve = true;
                maxScore = score;
                meilleur = item;
            }
        }
        if (!trouve) throw new InvalidOperationException("« la plus grande de » : la liste est vide.");
        return meilleur;
    }
}
`;
