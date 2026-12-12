/**
 * Calcul symbolique exact (Zone 7, étape Y6) sur Windows (C# / WPF / .NET) :
 * - SymEngine 0.15.0 (`boostmp`, zéro LGPL) + notre enveloppe C++ MIT compilés en `humalis-symbolique.dll` ;
 * - appelé par P/Invoke depuis `Humalis/Symbolique.cs` dans `Task.Run(...)` afin de ne jamais figer le fil WPF,
 *   sans aucun paquet NuGet tiers ni code `unsafe`.
 */
import type { NoeudSymboliqueRI, ValeurSymboliqueRI } from '../../ri/symbolique.js';
import type { Valeur } from '../../ri/types.js';
import { EMPREINTE_SYMENGINE, HUMALIS_SYMBOLIQUE_CPP, HUMALIS_SYMBOLIQUE_H, VERSION_BOOST, VERSION_SYMENGINE } from '../commun/symbolique-natif.js';
import { ERREUR_EVALUATION_BRUTE, ERREUR_EVALUATION_REELLE } from '../commun/symbolique-meta.js';
import { chaineCs } from './noms.js';

function cmakeSymboliqueWindows(): string {
  return `# Produit par Humalis : enveloppe C native humalis-symbolique.dll pour Windows (P/Invoke depuis Humalis/Symbolique.cs, zéro NuGet tiers).
# SymEngine ${VERSION_SYMENGINE} (boostmp, MIT, SHA-256 ${EMPREINTE_SYMENGINE}) + Boost.Multiprecision ${VERSION_BOOST} (BSL-1.0, en-têtes seuls).
cmake_minimum_required(VERSION 3.20)
project(humalis_symbolique CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

find_package(SymEngine QUIET)
add_library(humalis-symbolique SHARED humalis-symbolique.cpp)
target_compile_definitions(humalis-symbolique PRIVATE HUMALIS_SYMBOLIQUE_EXPORTS)
set_target_properties(humalis-symbolique PROPERTIES PREFIX "")

if(SymEngine_FOUND)
  target_link_libraries(humalis-symbolique PRIVATE symengine)
elseif(DEFINED ENV{HUMALIS_SYMENGINE_C})
  target_include_directories(humalis-symbolique PRIVATE "$ENV{HUMALIS_SYMENGINE_C}/include")
  if(DEFINED ENV{HUMALIS_BOOST_INCLUDE})
    target_include_directories(humalis-symbolique PRIVATE "$ENV{HUMALIS_BOOST_INCLUDE}")
  endif()
  target_link_libraries(humalis-symbolique PRIVATE "$ENV{HUMALIS_SYMENGINE_C}/lib/symengine.lib")
  if(EXISTS "$ENV{HUMALIS_SYMENGINE_C}/lib/teuchos.lib")
    target_link_libraries(humalis-symbolique PRIVATE "$ENV{HUMALIS_SYMENGINE_C}/lib/teuchos.lib")
  endif()
else()
  message(FATAL_ERROR "SymEngine ${VERSION_SYMENGINE} introuvable : définissez SymEngine_DIR ou HUMALIS_SYMENGINE_C.")
endif()
`;
}

/** Fichiers natifs C++ livrés dans `natif/symbolique/` du projet Windows (zéro dépendance NuGet). */
export function fichiersSymboliqueWindows(dossier = 'natif/symbolique'): Map<string, string> {
  return new Map([
    [`${dossier}/CMakeLists.txt`, cmakeSymboliqueWindows()],
    [`${dossier}/humalis-symbolique.h`, HUMALIS_SYMBOLIQUE_H],
    [`${dossier}/humalis-symbolique.cpp`, HUMALIS_SYMBOLIQUE_CPP],
  ]);
}

/** `Humalis/Symbolique.cs` : P/Invoke C# vers `humalis-symbolique.dll` via `Task.Run`, zéro NuGet tiers. */
export const SYMBOLIQUE_CS = String.raw`// Produit par Humalis : calcul symbolique exact sur Windows par P/Invoke vers humalis-symbolique.dll (SymEngine ${VERSION_SYMENGINE} boostmp, MIT).
using System;
using System.Collections;
using System.Collections.Generic;
using System.Globalization;
using System.Runtime.InteropServices;
using System.Threading.Tasks;

namespace Humalis;

public sealed class FormuleHumalis
{
    public string Texte { get; }
    public bool EstSymbole { get; }

    public FormuleHumalis(string texte, bool estSymbole = false)
    {
        Texte = texte;
        EstSymbole = estSymbole;
    }

    public override string ToString() => Texte;
}

internal static class SymboliqueNatif
{
    private const string DLL = "humalis-symbolique";

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern IntPtr hs_version_symengine();

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern IntPtr hs_derniere_erreur();

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern void hs_fixer_delai_ms(int delaiMs);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern void hs_liberer(IntPtr f);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern void hs_liberer_texte(IntPtr s);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern void hs_liberer_liste(IntPtr liste, int nb);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern IntPtr hs_liste_element(IntPtr liste, int idx);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern IntPtr hs_symbole([MarshalAs(UnmanagedType.LPUTF8Str)] string nom);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern IntPtr hs_constante(int genre);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern IntPtr hs_decimal_texte([MarshalAs(UnmanagedType.LPUTF8Str)] string ecriture);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern IntPtr hs_nombre_double(double v);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern IntPtr hs_oppose(IntPtr a);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern IntPtr hs_ajouter(IntPtr a, IntPtr b);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern IntPtr hs_soustraire(IntPtr a, IntPtr b);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern IntPtr hs_multiplier(IntPtr a, IntPtr b);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern IntPtr hs_diviser(IntPtr a, IntPtr b);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern IntPtr hs_puissance(IntPtr a, IntPtr b);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern IntPtr hs_fonction_unaire(int fn, IntPtr a);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern IntPtr hs_lire_formule([MarshalAs(UnmanagedType.LPUTF8Str)] string texte);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern IntPtr hs_en_texte(IntPtr f);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern IntPtr hs_en_latex(IntPtr f);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern int hs_verifier_parametres(IntPtr f, int nb, IntPtr[] vars);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern IntPtr hs_derivee(IntPtr f, IntPtr variable, int ordre);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern IntPtr hs_developper(IntPtr f);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern IntPtr hs_simplifier(IntPtr f);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern IntPtr hs_factoriser(IntPtr f);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern IntPtr hs_substituer(IntPtr f, int nb, IntPtr[] anciens, IntPtr[] nouveaux);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern int hs_evaluer(IntPtr f, int nb, IntPtr[] vars, IntPtr[] vals, out double sortie);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern int hs_valeur_numerique(IntPtr f, out double sortie);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern int hs_est_equivalente(IntPtr a, IntPtr b);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern int hs_resoudre_equation(IntPtr gauche, IntPtr droite, IntPtr variable, int complexes, out IntPtr racines, out int nb);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern int hs_resoudre_systeme(int nbEq, IntPtr[] gauches, IntPtr[] droites, int nbVars, IntPtr[] vars, out IntPtr vals, out int statut);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern IntPtr hs_primitive(IntPtr f, IntPtr variable);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern IntPtr hs_integrale(IntPtr f, IntPtr variable, IntPtr debut, IntPtr fin);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern IntPtr hs_serie(IntPtr f, IntPtr variable, IntPtr centre, int ordre);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern IntPtr hs_limite(IntPtr f, IntPtr variable, IntPtr cible, int cote);
}

public static class SymboliqueHumalis
{
    private const int DelaiDefautMs = 5000;

    private static string LireUtf8(IntPtr ptr) => ptr == IntPtr.Zero ? "" : (Marshal.PtrToStringUTF8(ptr) ?? "");

    private static InvalidOperationException DerniereErreur(int ligne)
    {
        string msg = LireUtf8(SymboliqueNatif.hs_derniere_erreur());
        if (msg == ${JSON.stringify(ERREUR_EVALUATION_BRUTE)}) msg = ${JSON.stringify(ERREUR_EVALUATION_REELLE)};
        return new InvalidOperationException((string.IsNullOrEmpty(msg) ? "erreur de calcul symbolique." : msg) + $" (ligne {ligne})");
    }

    private static string EnTexte(IntPtr ptr, int ligne)
    {
        IntPtr p = SymboliqueNatif.hs_en_texte(ptr);
        if (p == IntPtr.Zero) throw DerniereErreur(ligne);
        try { return LireUtf8(p); }
        finally { SymboliqueNatif.hs_liberer_texte(p); }
    }

    /// <summary>L'interface de SymEngine est en C : un texte s'y arrête au premier caractère nul. Il est refusé avant.</summary>
    private static string SansNul(string texte, int ligne) =>
        texte.Contains('\0') ? throw new InvalidOperationException($"la formule contient un caractère nul (U+0000) : elle est refusée, seul son début serait lu (ligne {ligne}).") : texte;

    private static int LireOrdreEntier(object? valeur, int min, int max, string libelle, int ligne)
    {
        double d = valeur switch
        {
            double x => x,
            float x => x,
            int x => x,
            long x => x,
            decimal x => (double)x,
            string s when double.TryParse(s, NumberStyles.Float, CultureInfo.InvariantCulture, out var parsed) => parsed,
            _ => double.NaN,
        };
        if (!double.IsFinite(d) || Math.Truncate(d) != d || d < min || d > max)
            throw new InvalidOperationException($"l’ordre {libelle} doit être un entier entre {min} et {max} (ligne {ligne}).");
        return (int)d;
    }

    private static IntPtr Reconstruire(object? v, List<IntPtr> alloues, int ligne)
    {
        IntPtr p;
        if (v is FormuleHumalis fh)
            p = fh.EstSymbole ? SymboliqueNatif.hs_symbole(SansNul(fh.Texte, ligne)) : SymboliqueNatif.hs_lire_formule(SansNul(fh.Texte, ligne));
        else if (v is string s)
            p = SymboliqueNatif.hs_lire_formule(SansNul(s, ligne));
        else if (v is double or float or int or long or decimal)
            p = SymboliqueNatif.hs_nombre_double(Convert.ToDouble(v, CultureInfo.InvariantCulture));
        else
            throw new InvalidOperationException($"une formule attend un symbole, une formule ou un nombre (ligne {ligne}).");
        if (p == IntPtr.Zero) throw DerniereErreur(ligne);
        alloues.Add(p);
        return p;
    }

    private static void LibererTous(List<IntPtr> alloues)
    {
        for (int i = alloues.Count - 1; i >= 0; i--)
            if (alloues[i] != IntPtr.Zero) SymboliqueNatif.hs_liberer(alloues[i]);
    }

    private static List<object?> EnListe(object? v)
    {
        if (v is List<object?> l) return l;
        if (v is IEnumerable en && v is not string && v is not IDictionary)
        {
            var res = new List<object?>();
            foreach (var it in en) res.Add(it);
            return res;
        }
        return new List<object?>();
    }

    public static Task<object?> SymboleAsync(string nom, int ligne) => Task.Run<object?>(() =>
    {
        SymboliqueNatif.hs_fixer_delai_ms(DelaiDefautMs);
        IntPtr p = SymboliqueNatif.hs_symbole(SansNul(nom, ligne));
        if (p == IntPtr.Zero) throw DerniereErreur(ligne);
        try { return new FormuleHumalis(EnTexte(p, ligne), true); }
        finally { SymboliqueNatif.hs_liberer(p); }
    });

    public static Task<object?> ConstanteAsync(string genre, int ligne) => Task.Run<object?>(() =>
    {
        SymboliqueNatif.hs_fixer_delai_ms(DelaiDefautMs);
        int code = genre switch { "pi" => 1, "e" => 2, "infini" => 3, _ => 4 };
        IntPtr p = SymboliqueNatif.hs_constante(code);
        if (p == IntPtr.Zero) throw DerniereErreur(ligne);
        try { return new FormuleHumalis(EnTexte(p, ligne)); }
        finally { SymboliqueNatif.hs_liberer(p); }
    });

    public static Task<object?> DecimalAsync(string ecriture, int ligne) => Task.Run<object?>(() =>
    {
        SymboliqueNatif.hs_fixer_delai_ms(DelaiDefautMs);
        IntPtr p = SymboliqueNatif.hs_decimal_texte(SansNul(ecriture, ligne));
        if (p == IntPtr.Zero) throw DerniereErreur(ligne);
        try { return new FormuleHumalis(EnTexte(p, ligne)); }
        finally { SymboliqueNatif.hs_liberer(p); }
    });

    public static Task<object?> DepuisValeurAsync(object? v, int ligne) => Task.Run<object?>(() =>
    {
        if (v is FormuleHumalis) return v;
        SymboliqueNatif.hs_fixer_delai_ms(DelaiDefautMs);
        var alloues = new List<IntPtr>();
        try { return new FormuleHumalis(EnTexte(Reconstruire(v, alloues, ligne), ligne)); }
        finally { LibererTous(alloues); }
    });

    public static Task<object?> OpposeAsync(object? v, int ligne) => Task.Run<object?>(() =>
    {
        SymboliqueNatif.hs_fixer_delai_ms(DelaiDefautMs);
        var alloues = new List<IntPtr>();
        try
        {
            IntPtr a = Reconstruire(v, alloues, ligne);
            IntPtr r = SymboliqueNatif.hs_oppose(a);
            if (r == IntPtr.Zero) throw DerniereErreur(ligne);
            alloues.Add(r);
            return new FormuleHumalis(EnTexte(r, ligne));
        }
        finally { LibererTous(alloues); }
    });

    public static Task<object?> BinaireAsync(string op, object? g, object? d, int ligne) => Task.Run<object?>(() =>
    {
        SymboliqueNatif.hs_fixer_delai_ms(DelaiDefautMs);
        var alloues = new List<IntPtr>();
        try
        {
            IntPtr pg = Reconstruire(g, alloues, ligne);
            IntPtr pd = Reconstruire(d, alloues, ligne);
            IntPtr r = op switch
            {
                "+" => SymboliqueNatif.hs_ajouter(pg, pd),
                "-" => SymboliqueNatif.hs_soustraire(pg, pd),
                "*" => SymboliqueNatif.hs_multiplier(pg, pd),
                "/" => SymboliqueNatif.hs_diviser(pg, pd),
                "^" => SymboliqueNatif.hs_puissance(pg, pd),
                _ => IntPtr.Zero,
            };
            if (r == IntPtr.Zero) throw DerniereErreur(ligne);
            alloues.Add(r);
            return new FormuleHumalis(EnTexte(r, ligne));
        }
        finally { LibererTous(alloues); }
    });

    public static Task<object?> UnaireAsync(string fn, object? v, int ligne) => Task.Run<object?>(() =>
    {
        SymboliqueNatif.hs_fixer_delai_ms(DelaiDefautMs);
        int code = fn switch { "sin" => 1, "cos" => 2, "tan" => 3, "exp" => 4, "ln" => 5, "sqrt" => 6, "abs" => 7, _ => 0 };
        var alloues = new List<IntPtr>();
        try
        {
            IntPtr a = Reconstruire(v, alloues, ligne);
            IntPtr r = SymboliqueNatif.hs_fonction_unaire(code, a);
            if (r == IntPtr.Zero) throw DerniereErreur(ligne);
            alloues.Add(r);
            return new FormuleHumalis(EnTexte(r, ligne));
        }
        finally { LibererTous(alloues); }
    });

    public static Task<object?> LireFormuleAsync(object? texte, int ligne) => Task.Run<object?>(() =>
    {
        SymboliqueNatif.hs_fixer_delai_ms(DelaiDefautMs);
        IntPtr p = SymboliqueNatif.hs_lire_formule(SansNul(texte?.ToString() ?? "", ligne));
        if (p == IntPtr.Zero) throw DerniereErreur(ligne);
        try { return new FormuleHumalis(EnTexte(p, ligne)); }
        finally { SymboliqueNatif.hs_liberer(p); }
    });

    public static Task<object?> EnLatexAsync(object? f, int ligne) => Task.Run<object?>(() =>
    {
        SymboliqueNatif.hs_fixer_delai_ms(DelaiDefautMs);
        var alloues = new List<IntPtr>();
        try
        {
            IntPtr pf = Reconstruire(f, alloues, ligne);
            IntPtr p = SymboliqueNatif.hs_en_latex(pf);
            if (p == IntPtr.Zero) throw DerniereErreur(ligne);
            try { return LireUtf8(p); }
            finally { SymboliqueNatif.hs_liberer_texte(p); }
        }
        finally { LibererTous(alloues); }
    });

    public static Task<object?> DeriveeAsync(object? f, object? variable, object? ordre, int ligne) => Task.Run<object?>(() =>
    {
        SymboliqueNatif.hs_fixer_delai_ms(DelaiDefautMs);
        int n = LireOrdreEntier(ordre, 1, 20, "d’une dérivée", ligne);
        var alloues = new List<IntPtr>();
        try
        {
            IntPtr pf = Reconstruire(f, alloues, ligne);
            IntPtr pv = Reconstruire(variable, alloues, ligne);
            IntPtr r = SymboliqueNatif.hs_derivee(pf, pv, n);
            if (r == IntPtr.Zero) throw DerniereErreur(ligne);
            alloues.Add(r);
            return new FormuleHumalis(EnTexte(r, ligne));
        }
        finally { LibererTous(alloues); }
    });

    public static Task<object?> GradientAsync(object? f, object? variables, int ligne) => Task.Run<object?>(() =>
    {
        SymboliqueNatif.hs_fixer_delai_ms(DelaiDefautMs);
        var vars = EnListe(variables);
        var alloues = new List<IntPtr>();
        try
        {
            IntPtr pf = Reconstruire(f, alloues, ligne);
            var outList = new Liste();
            foreach (var v in vars)
            {
                IntPtr pv = Reconstruire(v, alloues, ligne);
                IntPtr r = SymboliqueNatif.hs_derivee(pf, pv, 1);
                if (r == IntPtr.Zero) throw DerniereErreur(ligne);
                alloues.Add(r);
                outList.Add(new FormuleHumalis(EnTexte(r, ligne)));
            }
            return outList;
        }
        finally { LibererTous(alloues); }
    });

    public static Task<object?> DevelopperAsync(object? f, int ligne) => TransformerAsync(1, f, ligne);
    public static Task<object?> SimplifierAsync(object? f, int ligne) => TransformerAsync(2, f, ligne);
    public static Task<object?> FactoriserAsync(object? f, int ligne) => TransformerAsync(3, f, ligne);

    private static Task<object?> TransformerAsync(int kind, object? f, int ligne) => Task.Run<object?>(() =>
    {
        SymboliqueNatif.hs_fixer_delai_ms(DelaiDefautMs);
        var alloues = new List<IntPtr>();
        try
        {
            IntPtr pf = Reconstruire(f, alloues, ligne);
            IntPtr r = kind switch
            {
                1 => SymboliqueNatif.hs_developper(pf),
                2 => SymboliqueNatif.hs_simplifier(pf),
                _ => SymboliqueNatif.hs_factoriser(pf),
            };
            if (r == IntPtr.Zero) throw DerniereErreur(ligne);
            alloues.Add(r);
            return new FormuleHumalis(EnTexte(r, ligne));
        }
        finally { LibererTous(alloues); }
    });

    public static Task<object?> SubstituerAsync(object? f, (object?, object?)[] paires, int ligne) => Task.Run<object?>(() =>
    {
        SymboliqueNatif.hs_fixer_delai_ms(DelaiDefautMs);
        var alloues = new List<IntPtr>();
        try
        {
            IntPtr pf = Reconstruire(f, alloues, ligne);
            var anc = new IntPtr[paires.Length];
            var nouv = new IntPtr[paires.Length];
            for (int i = 0; i < paires.Length; i++)
            {
                anc[i] = Reconstruire(paires[i].Item1, alloues, ligne);
                nouv[i] = Reconstruire(paires[i].Item2, alloues, ligne);
            }
            IntPtr r = SymboliqueNatif.hs_substituer(pf, paires.Length, anc, nouv);
            if (r == IntPtr.Zero) throw DerniereErreur(ligne);
            alloues.Add(r);
            return new FormuleHumalis(EnTexte(r, ligne));
        }
        finally { LibererTous(alloues); }
    });

    private static double EvaluerSync(object? f, (object?, object?)[] paires, int ligne)
    {
        SymboliqueNatif.hs_fixer_delai_ms(DelaiDefautMs);
        var alloues = new List<IntPtr>();
        try
        {
            IntPtr pf = Reconstruire(f, alloues, ligne);
            var vars = new IntPtr[paires.Length];
            var vals = new IntPtr[paires.Length];
            for (int i = 0; i < paires.Length; i++)
            {
                vars[i] = Reconstruire(paires[i].Item1, alloues, ligne);
                vals[i] = Reconstruire(paires[i].Item2, alloues, ligne);
            }
            if (SymboliqueNatif.hs_evaluer(pf, paires.Length, vars, vals, out double res) == 0)
                throw DerniereErreur(ligne);
            return res == 0.0 ? 0.0 : res;
        }
        finally { LibererTous(alloues); }
    }

    public static Task<object?> EvaluerAsync(object? f, (object?, object?)[] paires, int ligne) =>
        Task.Run<object?>(() => EvaluerSync(f, paires, ligne));

    public static Task<object?> ValeurNumeriqueAsync(object? f, int ligne) => Task.Run<object?>(() =>
    {
        SymboliqueNatif.hs_fixer_delai_ms(DelaiDefautMs);
        var alloues = new List<IntPtr>();
        try
        {
            IntPtr pf = Reconstruire(f, alloues, ligne);
            if (SymboliqueNatif.hs_valeur_numerique(pf, out double res) == 0)
                throw DerniereErreur(ligne);
            return res == 0.0 ? 0.0 : res;
        }
        finally { LibererTous(alloues); }
    });

    public static Task<object?> EquivalenteAsync(object? g, object? d, int ligne) => Task.Run<object?>(() =>
    {
        SymboliqueNatif.hs_fixer_delai_ms(DelaiDefautMs);
        var alloues = new List<IntPtr>();
        try
        {
            IntPtr pg = Reconstruire(g, alloues, ligne);
            IntPtr pd = Reconstruire(d, alloues, ligne);
            int r = SymboliqueNatif.hs_est_equivalente(pg, pd);
            if (r < 0) throw DerniereErreur(ligne);
            return r == 1;
        }
        finally { LibererTous(alloues); }
    });

    public static Task<object?> EnFonctionAsync(object?[] variables, object? f, int ligne) => Task.Run<object?>(() =>
    {
        SymboliqueNatif.hs_fixer_delai_ms(DelaiDefautMs);
        var alloues = new List<IntPtr>();
        string texte;
        var noms = new FormuleHumalis[variables.Length];
        try
        {
            IntPtr pf = Reconstruire(f, alloues, ligne);
            var ptrs = new IntPtr[variables.Length];
            for (int i = 0; i < variables.Length; i++)
            {
                ptrs[i] = Reconstruire(variables[i], alloues, ligne);
                noms[i] = new FormuleHumalis(EnTexte(ptrs[i], ligne), true);
            }
            if (SymboliqueNatif.hs_verifier_parametres(pf, ptrs.Length, ptrs) == 0)
                throw DerniereErreur(ligne);
            texte = EnTexte(pf, ligne);
        }
        finally { LibererTous(alloues); }
        var form = new FormuleHumalis(texte);
        return new FonctionHumalis(noms.Length, recues =>
        {
            var ps = new (object?, object?)[noms.Length];
            for (int i = 0; i < noms.Length; i++)
                ps[i] = (noms[i], Convert.ToDouble(recues[i], CultureInfo.InvariantCulture));
            return EvaluerSync(form, ps, ligne);
        });
    });

    public static Task<object?> ResoudreEquationAsync(object? g, object? d, object? variable, bool complexes, int ligne) => Task.Run<object?>(() =>
    {
        SymboliqueNatif.hs_fixer_delai_ms(DelaiDefautMs);
        var alloues = new List<IntPtr>();
        try
        {
            IntPtr pg = Reconstruire(g, alloues, ligne);
            IntPtr pd = Reconstruire(d, alloues, ligne);
            IntPtr pv = Reconstruire(variable, alloues, ligne);
            if (SymboliqueNatif.hs_resoudre_equation(pg, pd, pv, complexes ? 1 : 0, out IntPtr racines, out int nb) == 0)
                throw DerniereErreur(ligne);
            try
            {
                var outList = new Liste();
                for (int i = 0; i < nb; i++)
                {
                    IntPtr el = SymboliqueNatif.hs_liste_element(racines, i);
                    if (el != IntPtr.Zero) outList.Add(new FormuleHumalis(EnTexte(el, ligne)));
                }
                return outList;
            }
            finally { SymboliqueNatif.hs_liberer_liste(racines, nb); }
        }
        finally { LibererTous(alloues); }
    });

    public static Task<object?> ResoudreEquationsAsync((object?, object?)[] equations, object? variables, int ligne) => Task.Run<object?>(() =>
    {
        SymboliqueNatif.hs_fixer_delai_ms(DelaiDefautMs);
        var varsListe = EnListe(variables);
        var alloues = new List<IntPtr>();
        try
        {
            var gs = new IntPtr[equations.Length];
            var ds = new IntPtr[equations.Length];
            for (int i = 0; i < equations.Length; i++)
            {
                gs[i] = Reconstruire(equations[i].Item1, alloues, ligne);
                ds[i] = Reconstruire(equations[i].Item2, alloues, ligne);
            }
            var vs = new IntPtr[varsListe.Count];
            var noms = new string[varsListe.Count];
            for (int i = 0; i < varsListe.Count; i++)
            {
                vs[i] = Reconstruire(varsListe[i], alloues, ligne);
                noms[i] = EnTexte(vs[i], ligne);
            }
            if (SymboliqueNatif.hs_resoudre_systeme(gs.Length, gs, ds, vs.Length, vs, out IntPtr vals, out int statut) == 0)
                throw DerniereErreur(ligne);
            try
            {
                if (statut == 0) return null;
                var dico = new Fiche();
                for (int i = 0; i < noms.Length; i++)
                {
                    IntPtr el = SymboliqueNatif.hs_liste_element(vals, i);
                    if (el != IntPtr.Zero) dico[noms[i]] = new FormuleHumalis(EnTexte(el, ligne));
                }
                return dico;
            }
            finally { SymboliqueNatif.hs_liberer_liste(vals, vs.Length); }
        }
        finally { LibererTous(alloues); }
    });

    public static Task<object?> PrimitiveAsync(object? f, object? variable, int ligne) => Task.Run<object?>(() =>
    {
        SymboliqueNatif.hs_fixer_delai_ms(DelaiDefautMs);
        var alloues = new List<IntPtr>();
        try
        {
            IntPtr pf = Reconstruire(f, alloues, ligne);
            IntPtr pv = Reconstruire(variable, alloues, ligne);
            IntPtr r = SymboliqueNatif.hs_primitive(pf, pv);
            if (r == IntPtr.Zero) throw DerniereErreur(ligne);
            alloues.Add(r);
            return new FormuleHumalis(EnTexte(r, ligne));
        }
        finally { LibererTous(alloues); }
    });

    public static Task<object?> IntegraleAsync(object? f, object? variable, object? debut, object? fin, int ligne) => Task.Run<object?>(() =>
    {
        SymboliqueNatif.hs_fixer_delai_ms(DelaiDefautMs);
        var alloues = new List<IntPtr>();
        try
        {
            IntPtr pf = Reconstruire(f, alloues, ligne);
            IntPtr pv = Reconstruire(variable, alloues, ligne);
            IntPtr pd = Reconstruire(debut, alloues, ligne);
            IntPtr pfi = Reconstruire(fin, alloues, ligne);
            IntPtr r = SymboliqueNatif.hs_integrale(pf, pv, pd, pfi);
            if (r == IntPtr.Zero) throw DerniereErreur(ligne);
            alloues.Add(r);
            return new FormuleHumalis(EnTexte(r, ligne));
        }
        finally { LibererTous(alloues); }
    });

    public static Task<object?> SerieAsync(object? f, object? variable, object? centre, object? ordre, int ligne) => Task.Run<object?>(() =>
    {
        SymboliqueNatif.hs_fixer_delai_ms(DelaiDefautMs);
        int n = LireOrdreEntier(ordre, 0, 30, "d’une série de Taylor", ligne);
        var alloues = new List<IntPtr>();
        try
        {
            IntPtr pf = Reconstruire(f, alloues, ligne);
            IntPtr pv = Reconstruire(variable, alloues, ligne);
            IntPtr pc = Reconstruire(centre, alloues, ligne);
            IntPtr r = SymboliqueNatif.hs_serie(pf, pv, pc, n);
            if (r == IntPtr.Zero) throw DerniereErreur(ligne);
            alloues.Add(r);
            return new FormuleHumalis(EnTexte(r, ligne));
        }
        finally { LibererTous(alloues); }
    });

    public static Task<object?> LimiteAsync(object? f, object? variable, object? cible, int cote, int ligne) => Task.Run<object?>(() =>
    {
        SymboliqueNatif.hs_fixer_delai_ms(DelaiDefautMs);
        var alloues = new List<IntPtr>();
        try
        {
            IntPtr pf = Reconstruire(f, alloues, ligne);
            IntPtr pv = Reconstruire(variable, alloues, ligne);
            IntPtr pc = Reconstruire(cible, alloues, ligne);
            IntPtr r = SymboliqueNatif.hs_limite(pf, pv, pc, cote);
            if (r == IntPtr.Zero) throw DerniereErreur(ligne);
            alloues.Add(r);
            return new FormuleHumalis(EnTexte(r, ligne));
        }
        finally { LibererTous(alloues); }
    });
}
`;

export function symboliqueCs(valeur: ValeurSymboliqueRI, expr: (v: Valeur) => string): string {
  const n: NoeudSymboliqueRI = valeur.noeud;
  switch (n.genre) {
    case 'symbole':
      return `(await SymboliqueHumalis.SymboleAsync(${chaineCs(n.nom)}, ${n.ligne}))`;
    case 'constante':
      return `(await SymboliqueHumalis.ConstanteAsync(${chaineCs(n.constante)}, ${n.ligne}))`;
    case 'decimalExact':
      return `(await SymboliqueHumalis.DecimalAsync(${chaineCs(n.ecriture)}, ${n.ligne}))`;
    case 'depuisNombre':
      return `(await SymboliqueHumalis.DepuisValeurAsync(${expr(n.valeur)}, ${n.ligne}))`;
    case 'oppose':
      return `(await SymboliqueHumalis.OpposeAsync(${expr(n.valeur)}, ${n.ligne}))`;
    case 'binaire':
      return `(await SymboliqueHumalis.BinaireAsync(${chaineCs(n.operateur)}, ${expr(n.gauche)}, ${expr(n.droite)}, ${n.ligne}))`;
    case 'unaire':
      return `(await SymboliqueHumalis.UnaireAsync(${chaineCs(n.fonction)}, ${expr(n.valeur)}, ${n.ligne}))`;
    case 'lireFormule':
      return `(await SymboliqueHumalis.LireFormuleAsync(${expr(n.texte)}, ${n.ligne}))`;
    case 'enLatex':
      return `(await SymboliqueHumalis.EnLatexAsync(${expr(n.formule)}, ${n.ligne}))`;
    case 'enFonction': {
      const vars = n.variables.map((v) => expr(v)).join(', ');
      return `(await SymboliqueHumalis.EnFonctionAsync(new object?[] { ${vars} }, ${expr(n.formule)}, ${n.ligne}))`;
    }
    case 'derivee':
      return `(await SymboliqueHumalis.DeriveeAsync(${expr(n.formule)}, ${expr(n.variable)}, ${n.ordre ? expr(n.ordre) : '1'}, ${n.ligne}))`;
    case 'gradient':
      return `(await SymboliqueHumalis.GradientAsync(${expr(n.formule)}, ${expr(n.variables)}, ${n.ligne}))`;
    case 'developper':
      return `(await SymboliqueHumalis.DevelopperAsync(${expr(n.formule)}, ${n.ligne}))`;
    case 'simplifier':
      return `(await SymboliqueHumalis.SimplifierAsync(${expr(n.formule)}, ${n.ligne}))`;
    case 'factoriser':
      return `(await SymboliqueHumalis.FactoriserAsync(${expr(n.formule)}, ${n.ligne}))`;
    case 'substituer': {
      const paires = n.paires.map((p) => `((object?)${expr(p.cible)}, (object?)${expr(p.valeur)})`).join(', ');
      return `(await SymboliqueHumalis.SubstituerAsync(${expr(n.formule)}, new (object?, object?)[] { ${paires} }, ${n.ligne}))`;
    }
    case 'evaluer': {
      const paires = n.paires.map((p) => `((object?)${expr(p.cible)}, (object?)${expr(p.valeur)})`).join(', ');
      return `(await SymboliqueHumalis.EvaluerAsync(${expr(n.formule)}, new (object?, object?)[] { ${paires} }, ${n.ligne}))`;
    }
    case 'valeurNumerique':
      return `(await SymboliqueHumalis.ValeurNumeriqueAsync(${expr(n.formule)}, ${n.ligne}))`;
    case 'equivalente':
      return `(await SymboliqueHumalis.EquivalenteAsync(${expr(n.gauche)}, ${expr(n.droite)}, ${n.ligne}))`;
    case 'resoudreEquation':
      return `(await SymboliqueHumalis.ResoudreEquationAsync(${expr(n.gauche)}, ${expr(n.droite)}, ${expr(n.variable)}, ${n.complexes ? 'true' : 'false'}, ${n.ligne}))`;
    case 'resoudreEquations': {
      const eqs = n.equations.map((eq) => `((object?)${expr(eq.gauche)}, (object?)${expr(eq.droite)})`).join(', ');
      return `(await SymboliqueHumalis.ResoudreEquationsAsync(new (object?, object?)[] { ${eqs} }, ${expr(n.variables)}, ${n.ligne}))`;
    }
    case 'primitive':
      return `(await SymboliqueHumalis.PrimitiveAsync(${expr(n.formule)}, ${expr(n.variable)}, ${n.ligne}))`;
    case 'integrale':
      return `(await SymboliqueHumalis.IntegraleAsync(${expr(n.formule)}, ${expr(n.variable)}, ${expr(n.debut)}, ${expr(n.fin)}, ${n.ligne}))`;
    case 'serie':
      return `(await SymboliqueHumalis.SerieAsync(${expr(n.formule)}, ${expr(n.variable)}, ${n.centre ? expr(n.centre) : '0.0'}, ${expr(n.ordre)}, ${n.ligne}))`;
    case 'limite': {
      const code = n.cote === 'droite' ? 1 : n.cote === 'gauche' ? -1 : 0;
      return `(await SymboliqueHumalis.LimiteAsync(${expr(n.formule)}, ${expr(n.variable)}, ${expr(n.cible)}, ${code}, ${n.ligne}))`;
    }
  }
}
