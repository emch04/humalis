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

find_package(OpenCV ${VERSION_OPENCV} REQUIRED COMPONENTS core imgproc objdetect imgcodecs calib video dnn)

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
using System.Text.Json;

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
        public double BoiteX;
        public double BoiteY;
        public double BoiteLargeur;
        public double BoiteHauteur;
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
        public double BoiteX;
        public double BoiteY;
        public double BoiteLargeur;
        public double BoiteHauteur;
    }

    [StructLayout(LayoutKind.Sequential)]
    internal struct HumalisPixel
    {
        public int Rouge;
        public int Vert;
        public int Bleu;
    }

    [StructLayout(LayoutKind.Sequential)]
    internal struct HumalisMarqueur
    {
        public int Numero;
        public double Coin0X, Coin1X, Coin2X, Coin3X;
        public double Coin0Y, Coin1Y, Coin2Y, Coin3Y;
        public double CentreX;
        public double CentreY;
        public int APose;
        public double PosX, PosY, PosZ;
        public double OrientX, OrientY, OrientZ;
    }

    [StructLayout(LayoutKind.Sequential)]
    internal struct HumalisEtalonnage
    {
        public int Largeur;
        public int Hauteur;
        public double Fx, Fy, Cx, Cy;
        public double M0, M1, M2, M3, M4, M5, M6, M7, M8;
        public double D0, D1, D2, D3, D4;
        public double Erreur;
    }

    [StructLayout(LayoutKind.Sequential)]
    internal struct HumalisObjet
    {
        public IntPtr Etiquette;
        public double Confiance;
        public double BoiteX;
        public double BoiteY;
        public double BoiteLargeur;
        public double BoiteHauteur;
    }

    [StructLayout(LayoutKind.Sequential)]
    internal struct HumalisMouvement
    {
        public double X;
        public double Y;
        public double Amplitude;
        public double Angle;
    }

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern IntPtr hv_decoder(byte[] octets, nuint taille, byte[] erreur, nuint tailleErreur);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern void hv_liberer_image(IntPtr img);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern int hv_largeur(IntPtr img);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern int hv_hauteur(IntPtr img);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern IntPtr hv_gris(IntPtr img, byte[] erreur, nuint tailleErreur);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern IntPtr hv_redimensionner(IntPtr img, int largeur, int hauteur, byte[] erreur, nuint tailleErreur);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern IntPtr hv_flou(IntPtr img, int rayon, byte[] erreur, nuint tailleErreur);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern IntPtr hv_bords(IntPtr img, byte[] erreur, nuint tailleErreur);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern int hv_taches(IntPtr img, [MarshalAs(UnmanagedType.LPUTF8Str)] string couleur, double tolerance, out IntPtr outTaches, out nuint outNb, byte[] erreur, nuint tailleErreur);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern void hv_liberer_taches(IntPtr taches);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern int hv_lignes(IntPtr img, out IntPtr outLignes, out nuint outNb, byte[] erreur, nuint tailleErreur);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern void hv_liberer_lignes(IntPtr lignes);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern int hv_codes_qr(IntPtr img, out IntPtr outCodes, out nuint outNb, byte[] erreur, nuint tailleErreur);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern void hv_liberer_codes_qr(IntPtr codes, nuint nb);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern int hv_pixel(IntPtr img, int x, int y, out HumalisPixel pixel, byte[] erreur, nuint tailleErreur);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern int hv_encoder(IntPtr img, [MarshalAs(UnmanagedType.LPUTF8Str)] string extension, out IntPtr outOctets, out nuint outTaille, byte[] erreur, nuint tailleErreur);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern void hv_liberer_octets(IntPtr octets);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern int hv_etalonner_camera(IntPtr[] images, nuint nbImages, int colonnes, int lignes, double tailleCaseM, out HumalisEtalonnage sortie, byte[] erreur, nuint tailleErreur);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern int hv_marqueurs(IntPtr img, out IntPtr outMarqueurs, out nuint outNb, byte[] erreur, nuint tailleErreur);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern void hv_liberer_marqueurs(IntPtr marqueurs);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern int hv_objets(IntPtr img, byte[] modeleOctets, nuint modeleTaille, [MarshalAs(UnmanagedType.LPUTF8Str)] string sha256, [MarshalAs(UnmanagedType.LPUTF8Str)] string? etiquettes, out IntPtr outObjets, out nuint outNb, byte[] erreur, nuint tailleErreur);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern void hv_liberer_objets(IntPtr objets, nuint nb);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern int hv_mouvement(IntPtr img1, IntPtr img2, out HumalisMouvement sortie, byte[] erreur, nuint tailleErreur);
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

    private const long TailleMaxImageVision = 128L * 1024 * 1024;
    private const long TailleMaxModeleVision = 512L * 1024 * 1024;

    private static bool EstNomPeripheriqueWindowsVision(string segment)
    {
        var sansEspace = segment.TrimEnd(' ', '.');
        var point = sansEspace.IndexOf('.');
        var baseNom = (point >= 0 ? sansEspace[..point] : sansEspace).ToUpperInvariant();
        return baseNom is "CON" or "PRN" or "AUX" or "NUL" or "CLOCK$"
            || (baseNom.Length == 4 && (baseNom.StartsWith("COM", StringComparison.Ordinal) || baseNom.StartsWith("LPT", StringComparison.Ordinal)) && char.IsAsciiDigit(baseNom[3]) && baseNom[3] != '0');
    }

    private static void VerifierCheminVision(string chemin, bool relatifStrict)
    {
        if (string.IsNullOrEmpty(chemin)) throw new InvalidOperationException("le chemin de vision est vide.");
        if (chemin.Contains('\0')) throw new InvalidOperationException("le chemin de vision contient un caractère interdit.");
        if (chemin.StartsWith("\\\\", StringComparison.Ordinal) || chemin.StartsWith("//", StringComparison.Ordinal))
            throw new InvalidOperationException("chemin UNC ou réseau interdit.");
        if (chemin.Contains("://", StringComparison.Ordinal))
            throw new InvalidOperationException("adresse URL interdite pour un fichier.");
        bool estAbsoluUnix = chemin[0] == '/';
        bool estAbsoluWindows = chemin.Length >= 3 && char.IsAsciiLetter(chemin[0]) && chemin[1] == ':' && chemin[2] is '\\' or '/';
        if (relatifStrict && (estAbsoluUnix || estAbsoluWindows || Path.IsPathRooted(chemin) || chemin[0] is '/' or '\\'))
            throw new InvalidOperationException("chemin absolu interdit : utilisez un chemin relatif dans le projet.");
        var segs = chemin.Split(new[] { '/', '\\' });
        for (int i = 0; i < segs.Length; i++)
        {
            var seg = segs[i];
            if (i == 0 && ((estAbsoluUnix && seg.Length == 0) || (estAbsoluWindows && seg.Length == 2 && seg[1] == ':'))) continue;
            if (seg.Contains(':')) throw new InvalidOperationException("flux NTFS ou deux-points interdit dans le chemin.");
            if (seg == "..") throw new InvalidOperationException("le chemin ne peut pas sortir du projet avec « .. ».");
            if (seg.Length > 0 && seg != "." && (seg[^1] == ' ' || seg[^1] == '.'))
                throw new InvalidOperationException("segment de chemin terminé par un espace ou un point interdit.");
            if (EstNomPeripheriqueWindowsVision(seg))
                throw new InvalidOperationException($"nom de périphérique Windows « {seg} » interdit.");
        }
        if (relatifStrict)
        {
            var racine = Path.GetFullPath(Directory.GetCurrentDirectory());
            var cible = Path.GetFullPath(Path.Combine(racine, chemin));
            var prefixe = racine.EndsWith(Path.DirectorySeparatorChar) ? racine : racine + Path.DirectorySeparatorChar;
            if (!cible.StartsWith(prefixe, StringComparison.OrdinalIgnoreCase))
                throw new InvalidOperationException("le chemin ne peut pas sortir du projet.");
            var courant = racine;
            foreach (var seg in segs)
            {
                if (string.IsNullOrEmpty(seg) || seg == ".") continue;
                courant = Path.Combine(courant, seg);
                if ((File.Exists(courant) || Directory.Exists(courant)) && (File.GetAttributes(courant) & FileAttributes.ReparsePoint) != 0)
                    throw new InvalidOperationException("le chemin traverse un lien symbolique ou une jonction interdite.");
            }
        }
    }

    private static byte[] ExtraireOctetsVision(object? source)
    {
        if (source is ImageVisionHumalis img) return img.Octets;
        if (source is byte[] b) return b;
        if (source is IDictionary<string, object?> dict)
        {
            if (dict.TryGetValue("octets", out var o) && o is byte[] bo) return bo;
            if (dict.TryGetValue("chemin", out var c) && c is string chemin)
            {
                VerifierCheminVision(chemin, relatifStrict: false);
                bool relatif = !chemin.StartsWith('/') && !(chemin.Length >= 3 && char.IsAsciiLetter(chemin[0]) && chemin[1] == ':');
                if (relatif) VerifierCheminVision(chemin, relatifStrict: true);
                if (!File.Exists(chemin)) throw new InvalidOperationException("le fichier image est introuvable.");
                if ((File.GetAttributes(chemin) & FileAttributes.ReparsePoint) != 0)
                    throw new InvalidOperationException("le chemin image pointe sur un lien symbolique interdit.");
                var info = new FileInfo(chemin);
                if (info.Length > TailleMaxImageVision)
                    throw new InvalidOperationException("le fichier image dépasse la taille maximale autorisée.");
                return File.ReadAllBytes(chemin);
            }
        }
        throw new InvalidOperationException("la valeur fournie n'est pas une image (octets PNG, JPEG, WebP ou BMP attendus).");
    }

    private static (string chemin, string ext) VerifierCheminImageVision(string chemin)
    {
        VerifierCheminVision(chemin, relatifStrict: true);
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

    private static string SansNulVision(string texte) =>
        texte.Contains('\0') ? throw new InvalidOperationException("le texte fourni contient un caractère nul (U+0000) interdit.") : texte;

    private static int BornerNombreElementsVision(nuint nb)
    {
        if (nb > 10_000_000UL)
            throw new InvalidOperationException("le résultat natif dépasse le plafond d'éléments autorisé.");
        return checked((int)nb);
    }

    private static byte[] EncoderVision(IntPtr img, string ext)
    {
        var err = new byte[512];
        var rc = VisionNatif.hv_encoder(img, SansNulVision(ext), out var ptr, out var taille, err, (nuint)err.Length);
        if (rc != 0 || ptr == IntPtr.Zero) throw new InvalidOperationException(LireErreurVision(err, "impossible d'encoder l'image."));
        try
        {
            if (taille > 256UL * 1024 * 1024)
                throw new InvalidOperationException("l'image encodée dépasse la taille maximale autorisée.");
            var res = new byte[checked((int)taille)];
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
            var outImg = VisionNatif.hv_redimensionner(img, Convert.ToInt32(N(largeur)), Convert.ToInt32(N(hauteur)), err, (nuint)err.Length);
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
            var outImg = VisionNatif.hv_flou(img, Convert.ToInt32(N(rayon)), err, (nuint)err.Length);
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

    public static Liste VisionTaches(object? source, object? couleur, object? tolerance = null)
    {
        var couleurTexte = SansNulVision(Brut(couleur));
        var img = DecoderVision(source);
        try
        {
            var err = new byte[512];
            var tol = tolerance == null ? -1.0 : N(tolerance);
            var rc = VisionNatif.hv_taches(img, couleurTexte, tol, out var ptr, out var nb, err, (nuint)err.Length);
            if (rc != 0) throw new InvalidOperationException(LireErreurVision(err, "échec de la détection de taches."));
            try
            {
                var n = BornerNombreElementsVision(nb);
                var liste = new Liste();
                var taille = Marshal.SizeOf<VisionNatif.HumalisTache>();
                for (var i = 0; i < n; i++)
                {
                    var t = Marshal.PtrToStructure<VisionNatif.HumalisTache>(IntPtr.Add(ptr, i * taille));
                    liste.Add(new Fiche
                    {
                        ["centre"] = new Fiche { ["x"] = t.CentreX, ["y"] = t.CentreY },
                        ["surface"] = t.Surface,
                        ["boite"] = new Fiche { ["x"] = (double)t.BoiteX, ["y"] = (double)t.BoiteY, ["largeur"] = (double)t.BoiteLargeur, ["hauteur"] = (double)t.BoiteHauteur },
                    });
                }
                return liste;
            }
            finally { VisionNatif.hv_liberer_taches(ptr); }
        }
        finally { VisionNatif.hv_liberer_image(img); }
    }

    public static Liste VisionLignes(object? source)
    {
        var img = DecoderVision(source);
        try
        {
            var err = new byte[512];
            var rc = VisionNatif.hv_lignes(img, out var ptr, out var nb, err, (nuint)err.Length);
            if (rc != 0) throw new InvalidOperationException(LireErreurVision(err, "échec de la détection de lignes."));
            try
            {
                var n = BornerNombreElementsVision(nb);
                var liste = new Liste();
                var taille = Marshal.SizeOf<VisionNatif.HumalisLigne>();
                for (var i = 0; i < n; i++)
                {
                    var l = Marshal.PtrToStructure<VisionNatif.HumalisLigne>(IntPtr.Add(ptr, i * taille));
                    liste.Add(new Fiche
                    {
                        ["debut"] = new Fiche { ["x"] = l.DebutX, ["y"] = l.DebutY },
                        ["fin"] = new Fiche { ["x"] = l.FinX, ["y"] = l.FinY },
                        ["angle"] = l.Angle,
                    });
                }
                return liste;
            }
            finally { VisionNatif.hv_liberer_lignes(ptr); }
        }
        finally { VisionNatif.hv_liberer_image(img); }
    }

    public static Liste VisionCodesQr(object? source)
    {
        var img = DecoderVision(source);
        try
        {
            var err = new byte[512];
            var rc = VisionNatif.hv_codes_qr(img, out var ptr, out var nb, err, (nuint)err.Length);
            if (rc != 0) throw new InvalidOperationException(LireErreurVision(err, "échec de la lecture des codes QR."));
            try
            {
                var n = BornerNombreElementsVision(nb);
                var liste = new Liste();
                var taille = Marshal.SizeOf<VisionNatif.HumalisCodeQr>();
                for (var i = 0; i < n; i++)
                {
                    var c = Marshal.PtrToStructure<VisionNatif.HumalisCodeQr>(IntPtr.Add(ptr, i * taille));
                    var texte = c.Texte == IntPtr.Zero ? "" : (Marshal.PtrToStringUTF8(c.Texte) ?? "");
                    liste.Add(new Fiche
                    {
                        ["texte"] = texte,
                        ["centre"] = new Fiche { ["x"] = c.CentreX, ["y"] = c.CentreY },
                        ["boite"] = new Fiche { ["x"] = (double)c.BoiteX, ["y"] = (double)c.BoiteY, ["largeur"] = (double)c.BoiteLargeur, ["hauteur"] = (double)c.BoiteHauteur },
                    });
                }
                return liste;
            }
            finally { VisionNatif.hv_liberer_codes_qr(ptr, nb); }
        }
        finally { VisionNatif.hv_liberer_image(img); }
    }

    public static Fiche VisionPixel(object? source, object? x, object? y)
    {
        var img = DecoderVision(source);
        try
        {
            var err = new byte[512];
            var rc = VisionNatif.hv_pixel(img, Convert.ToInt32(N(x)), Convert.ToInt32(N(y)), out var p, err, (nuint)err.Length);
            if (rc != 0) throw new InvalidOperationException(LireErreurVision(err, "échec de la lecture du pixel."));
            return new Fiche { ["rouge"] = (double)p.Rouge, ["vert"] = (double)p.Vert, ["bleu"] = (double)p.Bleu };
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

    public static Fiche VisionEtalonner(object? source, object? colonnes, object? lignes, object? tailleCase)
    {
        if (source is not System.Collections.IEnumerable seq)
            throw new InvalidOperationException("« etalonner la camera » attend une liste d'images.");
        var ptrs = new List<IntPtr>();
        try
        {
            foreach (var item in seq) ptrs.Add(DecoderVision(item));
            if (ptrs.Count == 0) throw new InvalidOperationException("« etalonner la camera » attend au moins une image.");
            var err = new byte[512];
            var rc = VisionNatif.hv_etalonner_camera(ptrs.ToArray(), (nuint)ptrs.Count, Convert.ToInt32(N(colonnes)), Convert.ToInt32(N(lignes)), N(tailleCase), out var etal, err, (nuint)err.Length);
            if (rc != 0) throw new InvalidOperationException(LireErreurVision(err, "échec de l'étalonnage de la caméra."));
            return new Fiche
            {
                ["largeur"] = (double)etal.Largeur,
                ["hauteur"] = (double)etal.Hauteur,
                ["fx"] = etal.Fx,
                ["fy"] = etal.Fy,
                ["cx"] = etal.Cx,
                ["cy"] = etal.Cy,
                ["matrice"] = new Liste { etal.M0, etal.M1, etal.M2, etal.M3, etal.M4, etal.M5, etal.M6, etal.M7, etal.M8 },
                ["distorsion"] = new Liste { etal.D0, etal.D1, etal.D2, etal.D3, etal.D4 },
                ["erreur"] = etal.Erreur,
            };
        }
        finally
        {
            foreach (var p in ptrs) VisionNatif.hv_liberer_image(p);
        }
    }

    public static Liste VisionMarqueurs(object? source)
    {
        var img = DecoderVision(source);
        try
        {
            var err = new byte[512];
            var rc = VisionNatif.hv_marqueurs(img, out var ptr, out var nb, err, (nuint)err.Length);
            if (rc != 0) throw new InvalidOperationException(LireErreurVision(err, "échec de la détection de marqueurs."));
            try
            {
                var n = BornerNombreElementsVision(nb);
                var liste = new Liste();
                var taille = Marshal.SizeOf<VisionNatif.HumalisMarqueur>();
                for (var i = 0; i < n; i++)
                {
                    var m = Marshal.PtrToStructure<VisionNatif.HumalisMarqueur>(IntPtr.Add(ptr, i * taille));
                    var coins = new Liste
                    {
                        new Fiche { ["x"] = m.Coin0X, ["y"] = m.Coin0Y },
                        new Fiche { ["x"] = m.Coin1X, ["y"] = m.Coin1Y },
                        new Fiche { ["x"] = m.Coin2X, ["y"] = m.Coin2Y },
                        new Fiche { ["x"] = m.Coin3X, ["y"] = m.Coin3Y },
                    };
                    object? pos = m.APose != 0 ? new Fiche { ["x"] = m.PosX, ["y"] = m.PosY, ["z"] = m.PosZ } : null;
                    object? ori = m.APose != 0 ? new Fiche { ["x"] = m.OrientX, ["y"] = m.OrientY, ["z"] = m.OrientZ } : null;
                    liste.Add(new Fiche
                    {
                        ["numero"] = (double)m.Numero,
                        ["coins"] = coins,
                        ["centre"] = new Fiche { ["x"] = m.CentreX, ["y"] = m.CentreY },
                        ["position"] = pos,
                        ["orientation"] = ori,
                    });
                }
                return liste;
            }
            finally { VisionNatif.hv_liberer_marqueurs(ptr); }
        }
        finally { VisionNatif.hv_liberer_image(img); }
    }

    public static Liste VisionObjets(object? source, object? modeleObj)
    {
        var modele = Brut(modeleObj).Trim();
        VerifierCheminVision(modele, relatifStrict: true);
        if (!modele.EndsWith(".onnx", StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("chemin de modèle ONNX interdit : utilisez un chemin relatif .onnx dans le projet.");
        var racine = Path.GetFullPath(Directory.GetCurrentDirectory());
        var manifesteChemin = Path.Combine(racine, "humalis.modeles.json");
        if (!File.Exists(manifesteChemin))
            throw new InvalidOperationException($"fichier « humalis.modeles.json » introuvable pour vérifier le modèle « {modele} ».");
        if ((File.GetAttributes(manifesteChemin) & FileAttributes.ReparsePoint) != 0)
            throw new InvalidOperationException("le fichier « humalis.modeles.json » ne peut pas être un lien symbolique.");
        using var doc = JsonDocument.Parse(File.ReadAllText(manifesteChemin));
        if (!doc.RootElement.TryGetProperty(modele, out var entree) || !entree.TryGetProperty("sha256", out var shaProp))
            throw new InvalidOperationException($"le modèle « {modele} » n'est pas déclaré avec son empreinte sha256 dans humalis.modeles.json.");
        var sha = (shaProp.GetString() ?? "").Trim().ToLowerInvariant();
        if (sha.Length != 64) throw new InvalidOperationException($"empreinte sha256 invalide pour « {modele} » dans humalis.modeles.json.");
        string? etiq = null;
        if (entree.TryGetProperty("etiquettes", out var etProp) && etProp.ValueKind == JsonValueKind.Array)
        {
            var noms = new List<string>();
            foreach (var el in etProp.EnumerateArray()) noms.Add(el.GetString() ?? "");
            etiq = string.Join("\n", noms);
        }
        var cible = Path.GetFullPath(Path.Combine(racine, modele));
        var prefixe = racine.EndsWith(Path.DirectorySeparatorChar) ? racine : racine + Path.DirectorySeparatorChar;
        if (!cible.StartsWith(prefixe, StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("le chemin du modèle ONNX ne peut pas sortir du projet.");
        var infoMod = new FileInfo(cible);
        if (!infoMod.Exists) throw new InvalidOperationException($"le modèle « {modele} » est introuvable.");
        if (infoMod.Length > TailleMaxModeleVision)
            throw new InvalidOperationException("le modèle ONNX dépasse la taille maximale autorisée.");
        var modOctets = File.ReadAllBytes(cible);
        var img = DecoderVision(source);
        try
        {
            var err = new byte[512];
            var rc = VisionNatif.hv_objets(img, modOctets, (nuint)modOctets.Length, SansNulVision(sha), etiq is null ? null : SansNulVision(etiq), out var ptr, out var nb, err, (nuint)err.Length);
            if (rc != 0) throw new InvalidOperationException(LireErreurVision(err, "échec de la détection d'objets ONNX."));
            try
            {
                var n = BornerNombreElementsVision(nb);
                var liste = new Liste();
                var taille = Marshal.SizeOf<VisionNatif.HumalisObjet>();
                for (var i = 0; i < n; i++)
                {
                    var o = Marshal.PtrToStructure<VisionNatif.HumalisObjet>(IntPtr.Add(ptr, i * taille));
                    var et = o.Etiquette == IntPtr.Zero ? "" : (Marshal.PtrToStringUTF8(o.Etiquette) ?? "");
                    liste.Add(new Fiche
                    {
                        ["etiquette"] = et,
                        ["confiance"] = o.Confiance,
                        ["boite"] = new Fiche { ["x"] = o.BoiteX, ["y"] = o.BoiteY, ["largeur"] = o.BoiteLargeur, ["hauteur"] = o.BoiteHauteur },
                    });
                }
                return liste;
            }
            finally { VisionNatif.hv_liberer_objets(ptr, nb); }
        }
        finally { VisionNatif.hv_liberer_image(img); }
    }

    public static Fiche VisionMouvement(object? source1, object? source2)
    {
        var img1 = DecoderVision(source1);
        try
        {
            var img2 = DecoderVision(source2);
            try
            {
                var err = new byte[512];
                var rc = VisionNatif.hv_mouvement(img1, img2, out var mv, err, (nuint)err.Length);
                if (rc != 0) throw new InvalidOperationException(LireErreurVision(err, "échec du calcul de mouvement."));
                return new Fiche
                {
                    ["x"] = mv.X,
                    ["y"] = mv.Y,
                    ["amplitude"] = mv.Amplitude,
                    ["angle"] = mv.Angle,
                };
            }
            finally { VisionNatif.hv_liberer_image(img2); }
        }
        finally { VisionNatif.hv_liberer_image(img1); }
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
            if (item is IDictionary<string, object?> d && d.TryGetValue("surface", out var s)) score = N(s);
            else if (item is double or int or long or float or decimal) score = N(item);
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
