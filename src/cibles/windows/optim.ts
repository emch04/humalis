/**
 * L'optimisation mathématique (Zone 6, étape O6) sur Windows (C# / WPF / .NET) :
 * - HiGHS 1.16.1 (licence MIT, variante sans HiPO) via notre enveloppe C `humalis-optim.dll` ;
 * - Google OR-Tools 9.15 (licence Apache 2.0) via notre enveloppe C `humalis-ortools.dll` ;
 * - appelés tous deux par P/Invoke depuis `Humalis/Optim.cs` dans `Task.Run(...)` afin de ne
 *   jamais figer le fil interface WPF, sans aucun paquet NuGet tiers (pas de Google.OrTools).
 */
import type { ConditionOptimRI, ContrainteOptimRI, ExprLineaireRI, ValeurAffecterRI, ValeurEmploiDuTempsRI, ValeurFichierModeleRI, ValeurOptimRI, ValeurTourneesRI } from '../../ri/optim.js';
import type { Valeur } from '../../ri/types.js';
import { EMPREINTE_HIGHS, HUMALIS_OPTIM_C, HUMALIS_OPTIM_H, VERSION_HIGHS } from '../commun/optim-natif.js';
import { HUMALIS_ORTOOLS_CLI_CPP, HUMALIS_ORTOOLS_CPP, HUMALIS_ORTOOLS_H, VERSION_ORTOOLS } from '../commun/optim-ortools-natif.js';
import { chaineCs, nomCs } from './noms.js';

function cmakeOptimWindows(avecHighs: boolean, avecOrTools: boolean): string {
  const lignes: string[] = [
    `# Produit par Humalis : enveloppes C natives pour Windows (appelées par P/Invoke depuis Humalis/Optim.cs, zéro NuGet tiers).`,
    `# HiGHS ${VERSION_HIGHS} (MIT, SHA-256 ${EMPREINTE_HIGHS}) ; Google OR-Tools ${VERSION_ORTOOLS} (Apache 2.0).`,
    `cmake_minimum_required(VERSION 3.20)`,
    `project(humalis_optim C CXX)`,
    ``,
    `set(CMAKE_C_STANDARD 11)`,
    `set(CMAKE_CXX_STANDARD 17)`,
    `set(CMAKE_CXX_STANDARD_REQUIRED ON)`,
    ``,
  ];
  if (avecHighs) {
    lignes.push(
      `# ─── humalis-optim.dll (HiGHS ${VERSION_HIGHS}, MIT) ─────────────────────────`,
      `find_package(HIGHS QUIET)`,
      `add_library(humalis-optim SHARED humalis-optim.c)`,
      `target_compile_definitions(humalis-optim PRIVATE HUMALIS_OPTIM_EXPORTS)`,
      `set_target_properties(humalis-optim PROPERTIES PREFIX "")`,
      `if(HIGHS_FOUND)`,
      `  target_link_libraries(humalis-optim PRIVATE highs::highs)`,
      `elseif(DEFINED ENV{HUMALIS_HIGHS_C})`,
      `  target_include_directories(humalis-optim PRIVATE "$ENV{HUMALIS_HIGHS_C}/include/highs")`,
      `  target_link_libraries(humalis-optim PRIVATE "$ENV{HUMALIS_HIGHS_C}/lib/highs.lib")`,
      `else()`,
      `  message(FATAL_ERROR "HiGHS ${VERSION_HIGHS} introuvable : définissez HIGHS_DIR ou HUMALIS_HIGHS_C.")`,
      `endif()`,
      ``,
    );
  }
  if (avecOrTools) {
    lignes.push(
      `# ─── humalis-ortools.dll (Google OR-Tools ${VERSION_ORTOOLS}, Apache 2.0) ───`,
      `find_package(ortools QUIET)`,
      `add_library(humalis-ortools SHARED humalis-ortools.cpp humalis-ortools-json.cpp)`,
      `target_compile_definitions(humalis-ortools PRIVATE HUMALIS_ORTOOLS_EXPORTS HUMALIS_ORTOOLS_SANS_MAIN OR_PROTO_DLL=)`,
      `set_target_properties(humalis-ortools PROPERTIES PREFIX "")`,
      `if(ortools_FOUND)`,
      `  target_link_libraries(humalis-ortools PRIVATE ortools::ortools)`,
      `elseif(DEFINED ENV{HUMALIS_ORTOOLS_C})`,
      `  target_include_directories(humalis-ortools PRIVATE "$ENV{HUMALIS_ORTOOLS_C}/include")`,
      `  target_link_libraries(humalis-ortools PRIVATE "$ENV{HUMALIS_ORTOOLS_C}/lib/ortools.lib")`,
      `else()`,
      `  message(FATAL_ERROR "OR-Tools ${VERSION_ORTOOLS} introuvable : définissez ortools_DIR ou HUMALIS_ORTOOLS_C.")`,
      `endif()`,
      ``,
    );
  }
  return lignes.join('\n');
}

/** Fichiers natifs C/C++ livrés dans `natif/optim/` du projet Windows (zéro dépendance NuGet). */
export function fichiersOptimWindows(
  dossier = 'natif/optim',
  options: { highs: boolean; ortools: boolean } = { highs: true, ortools: true },
): Map<string, string> {
  const fichiers = new Map<string, string>();
  fichiers.set(`${dossier}/CMakeLists.txt`, cmakeOptimWindows(options.highs, options.ortools));
  if (options.highs) {
    fichiers.set(`${dossier}/humalis-optim.h`, HUMALIS_OPTIM_H);
    fichiers.set(`${dossier}/humalis-optim.c`, HUMALIS_OPTIM_C);
  }
  if (options.ortools) {
    fichiers.set(`${dossier}/humalis-ortools.h`, HUMALIS_ORTOOLS_H);
    fichiers.set(`${dossier}/humalis-ortools.cpp`, HUMALIS_ORTOOLS_CPP);
    fichiers.set(`${dossier}/humalis-ortools-json.cpp`, HUMALIS_ORTOOLS_CLI_CPP);
  }
  return fichiers;
}

/** `Humalis/Optim.cs` : P/Invoke C# vers `humalis-optim.dll` (HiGHS) et `humalis-ortools.dll` (OR-Tools), via `Task.Run`. */
export const OPTIM_CS = String.raw`// Produit par Humalis : l'optimisation mathématique sur Windows par P/Invoke vers humalis-optim.dll (HiGHS ${VERSION_HIGHS}) et humalis-ortools.dll (OR-Tools ${VERSION_ORTOOLS}), sans NuGet tiers.
using System;
using System.Collections;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.Json;
using System.Threading.Tasks;

namespace Humalis;

internal static class OptimNatifHighs
{
    private const string DLL = "humalis-optim";

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern IntPtr ho_version_highs();

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern IntPtr ho_creer();

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern void ho_detruire(IntPtr m);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern void ho_objectif(IntPtr m, int sens, double constante);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern int ho_ajouter_variable(IntPtr m, double basse, double haute, double cout, int type);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern int ho_ajouter_contrainte(IntPtr m, int nbTermes, int[] indices, double[] coeffs, double basse, double haute);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern IntPtr ho_resoudre_ptr(IntPtr m, double delai, int deterministe);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern IntPtr ho_resoudre_fichier_modele_ptr([MarshalAs(UnmanagedType.LPUTF8Str)] string chemin, double delai, UIntPtr tailleMax, int deterministe);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern int ho_res_statut(IntPtr res);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern int ho_res_a_solution(IntPtr res);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern int ho_res_a_objectif(IntPtr res);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern double ho_res_objectif(IntPtr res);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern double ho_res_ecart(IntPtr res);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern double ho_res_duree(IntPtr res);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern int ho_res_nb_variables(IntPtr res);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern double ho_res_valeur(IntPtr res, int idx);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern IntPtr ho_res_nom(IntPtr res, int idx);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern IntPtr ho_res_erreur(IntPtr res);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern IntPtr ho_libelle_statut(int statut);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern void ho_res_detruire(IntPtr res);
}

internal static class OptimNatifOrTools
{
    private const string DLL = "humalis-ortools";

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern IntPtr ho_ortools_executer_json([MarshalAs(UnmanagedType.LPUTF8Str)] string requeteJson);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern void ho_ortools_liberer_texte(IntPtr texte);
}

public sealed class OptimContexteHumalis
{
    private const int MaxVars = 50_000;
    private const int MaxRows = 100_000;

    internal sealed record VarDesc(double Basse, double Haute, int Sorte);
    internal sealed record ContrainteLin(int[] Indices, double[] Coeffs, double Basse, double Haute, string Operateur, double Rhs);
    internal sealed record FormeVar(string Nom, int Dim, int Sorte, int Col, List<string>? Cles1, List<string>? Cles2, int[]? Cols1, int[][]? Cols2);

    internal readonly string Moteur;
    internal readonly string SensTexte;
    internal readonly int Sens;
    internal readonly int Ligne;
    internal readonly List<VarDesc> Variables = new();
    internal readonly List<double> Couts = new();
    internal double ConstanteObj;
    internal readonly List<ContrainteLin> Contraintes = new();
    internal readonly List<Dictionary<string, object?>> ContraintesCp = new();
    internal readonly List<FormeVar> Formes = new();
    private readonly Dictionary<string, int> _parNom = new();
    private readonly Dictionary<string, Dictionary<string, int>> _indexCle1 = new();
    private readonly Dictionary<string, Dictionary<string, int>> _indexCle2 = new();

    public OptimContexteHumalis(string sensTexte, string moteur, int ligne)
    {
        SensTexte = sensTexte;
        Moteur = moteur;
        Ligne = ligne;
        Sens = sensTexte == "maximiser" ? -1 : (sensTexte == "minimiser" ? 1 : 0);
    }

    public static double EnNombre(object? v) => v switch
    {
        null => double.NaN,
        double d => d,
        float f => f,
        int i => i,
        long l => l,
        decimal m => (double)m,
        bool b => b ? 1.0 : 0.0,
        string s when double.TryParse(s, NumberStyles.Any, CultureInfo.InvariantCulture, out var d) => d,
        _ => double.NaN,
    };

    public static List<object?> EnListe(object? v)
    {
        if (v is List<object?> l) return l;
        if (v is IEnumerable en && v is not string && v is not IDictionary)
        {
            var res = new List<object?>();
            foreach (var item in en) res.Add(item);
            return res;
        }
        return new List<object?>();
    }

    public static string CleDe(object? item, int rang)
    {
        if (item is string s) return s;
        if (item is double or float or int or long or decimal)
        {
            var d = EnNombre(item);
            return Math.Floor(d) == d ? ((long)d).ToString(CultureInfo.InvariantCulture) : d.ToString(CultureInfo.InvariantCulture);
        }
        if (item is IDictionary dic)
        {
            foreach (var cle in new[] { "nom", "id", "libelle", "titre", "code" })
            {
                if (dic.Contains(cle) && dic[cle] is string str) return str;
            }
        }
        return (rang + 1).ToString(CultureInfo.InvariantCulture);
    }

    private int AjouterColonne(double basse, double haute, int sorte)
    {
        if (Variables.Count >= MaxVars)
            throw new InvalidOperationException($"le modèle dépasse le plafond autorisé de {MaxVars} variables (ligne {Ligne}).");
        if (double.IsNaN(basse) || double.IsNaN(haute) || basse > haute)
            throw new InvalidOperationException($"bornes de variable invalides dans « optimiser : » (ligne {Ligne}).");
        int col = Variables.Count;
        Variables.Add(new VarDesc(basse, haute, sorte));
        Couts.Add(0.0);
        return col;
    }

    public void Declarer(string nom, string sorte, object? liste1 = null, object? liste2 = null, Func<object?, object?, double>? borneMin = null, Func<object?, object?, double>? borneMax = null)
    {
        int codeSorte = sorte == "booleen" ? 2 : (sorte == "entier" ? 1 : 0);
        double defBasse = codeSorte == 2 ? 0.0 : double.NegativeInfinity;
        double defHaute = codeSorte == 2 ? 1.0 : double.PositiveInfinity;

        if (liste1 is null)
        {
            double lb = borneMin?.Invoke(null, null) ?? defBasse;
            double ub = borneMax?.Invoke(null, null) ?? defHaute;
            int col = AjouterColonne(lb, ub, codeSorte);
            _parNom[nom] = Formes.Count;
            Formes.Add(new FormeVar(nom, 0, codeSorte, col, null, null, null, null));
            return;
        }

        var l1 = EnListe(liste1);
        if (liste2 is null)
        {
            var cles = new List<string>(l1.Count);
            var cols = new int[l1.Count];
            var map1 = new Dictionary<string, int>(l1.Count);
            for (int i = 0; i < l1.Count; i++)
            {
                var cle = CleDe(l1[i], i);
                double lb = borneMin?.Invoke(l1[i], null) ?? defBasse;
                double ub = borneMax?.Invoke(l1[i], null) ?? defHaute;
                cles.Add(cle);
                cols[i] = AjouterColonne(lb, ub, codeSorte);
                map1[cle] = i;
            }
            _parNom[nom] = Formes.Count;
            Formes.Add(new FormeVar(nom, 1, codeSorte, -1, cles, null, cols, null));
            _indexCle1[nom] = map1;
            return;
        }

        var l2 = EnListe(liste2);
        var cles1 = new List<string>(l1.Count);
        var cles2 = new List<string>(l2.Count);
        var m1 = new Dictionary<string, int>(l1.Count);
        var m2 = new Dictionary<string, int>(l2.Count);
        for (int i = 0; i < l1.Count; i++) { var c1 = CleDe(l1[i], i); cles1.Add(c1); m1[c1] = i; }
        for (int j = 0; j < l2.Count; j++) { var c2 = CleDe(l2[j], j); cles2.Add(c2); m2[c2] = j; }
        var cols2 = new int[l1.Count][];
        for (int i = 0; i < l1.Count; i++)
        {
            cols2[i] = new int[l2.Count];
            for (int j = 0; j < l2.Count; j++)
            {
                double lb = borneMin?.Invoke(l1[i], l2[j]) ?? defBasse;
                double ub = borneMax?.Invoke(l1[i], l2[j]) ?? defHaute;
                cols2[i][j] = AjouterColonne(lb, ub, codeSorte);
            }
        }
        _parNom[nom] = Formes.Count;
        Formes.Add(new FormeVar(nom, 2, codeSorte, -1, cles1, cles2, null, cols2));
        _indexCle1[nom] = m1;
        _indexCle2[nom] = m2;
    }

    private int ResoudreIndice(string nom, object? valeur, int? rang, Dictionary<string, int>? map, int taille, int l)
    {
        if (rang.HasValue && rang.Value >= 0 && rang.Value < taille) return rang.Value;
        if (map is not null && valeur is not null && map.TryGetValue(CleDe(valeur, 0), out int idx)) return idx;
        double n = EnNombre(valeur);
        if (double.IsFinite(n))
        {
            int k = (int)n - 1;
            if (k >= 0 && k < taille) return k;
        }
        throw new InvalidOperationException($"indice inconnu pour la décision « {nom} » dans « optimiser : » (ligne {l}).");
    }

    public int Colonne(string nom, object? idx1 = null, int? rang1 = null, object? idx2 = null, int? rang2 = null, int l = 0)
    {
        if (!_parNom.TryGetValue(nom, out int pos))
            throw new InvalidOperationException($"décision inconnue « {nom} » dans « optimiser : » (ligne {l}).");
        var f = Formes[pos];
        if (f.Dim == 0) return f.Col;
        if (f.Dim == 1) return f.Cols1![ResoudreIndice(nom, idx1, rang1, _indexCle1[nom], f.Cols1!.Length, l)];
        int i = ResoudreIndice(nom, idx1, rang1, _indexCle1[nom], f.Cols2!.Length, l);
        int j = ResoudreIndice(nom, idx2, rang2, _indexCle2[nom], f.Cols2![i].Length, l);
        return f.Cols2![i][j];
    }

    public void Terme(Dictionary<int, double> termes, string nom, double coeff, object? idx1 = null, int? rang1 = null, object? idx2 = null, int? rang2 = null, int l = 0)
    {
        if (!double.IsFinite(coeff)) throw new InvalidOperationException($"coefficient invalide dans « optimiser : » (ligne {l}).");
        if (coeff == 0.0) return;
        int col = Colonne(nom, idx1, rang1, idx2, rang2, l);
        termes[col] = termes.GetValueOrDefault(col) + coeff;
    }

    public void DefinirObjectif(Dictionary<int, double> termes, double constante)
    {
        if (!double.IsFinite(constante)) throw new InvalidOperationException($"constante d'objectif invalide dans « optimiser : » (ligne {Ligne}).");
        ConstanteObj = constante;
        foreach (var kv in termes) Couts[kv.Key] += kv.Value;
    }

    public void AjouterContrainte(Dictionary<int, double> termes, string operateur, double rhs, int l)
    {
        if (Contraintes.Count + ContraintesCp.Count >= MaxRows)
            throw new InvalidOperationException($"le modèle dépasse le plafond autorisé de {MaxRows} contraintes (ligne {l}).");
        if (!double.IsFinite(rhs)) throw new InvalidOperationException($"borne de contrainte invalide dans « optimiser : » (ligne {l}).");
        double lb = (operateur == ">=" || operateur == "=") ? rhs : double.NegativeInfinity;
        double ub = (operateur == "<=" || operateur == "=") ? rhs : double.PositiveInfinity;
        var tries = termes.Where(kv => kv.Value != 0.0).OrderBy(kv => kv.Key).ToList();
        var indices = tries.Select(kv => kv.Key).ToArray();
        var coeffs = tries.Select(kv => kv.Value).ToArray();
        Contraintes.Add(new ContrainteLin(indices, coeffs, lb, ub, operateur, rhs));
        ContraintesCp.Add(new Dictionary<string, object?>
        {
            ["genre"] = "lineaire",
            ["indices"] = indices,
            ["coeffs"] = coeffs.Select(c => (long)Math.Round(c)).ToArray(),
            ["basse"] = double.IsFinite(lb) ? (object)(long)Math.Round(lb) : null,
            ["haute"] = double.IsFinite(ub) ? (object)(long)Math.Round(ub) : null,
        });
    }

    public Dictionary<string, object?> Comparaison(Dictionary<int, double> termes, string op, double rhs, int l)
    {
        var tries = termes.Where(kv => kv.Value != 0.0).OrderBy(kv => kv.Key).ToList();
        return new Dictionary<string, object?>
        {
            ["genre"] = "comparaison",
            ["indices"] = tries.Select(kv => kv.Key).ToArray(),
            ["coeffs"] = tries.Select(kv => (long)Math.Round(kv.Value)).ToArray(),
            ["op"] = op,
            ["rhs"] = (long)Math.Round(rhs),
        };
    }

    public void TousDifferents(List<Dictionary<string, object?>> expressions, int l)
    {
        ContraintesCp.Add(new Dictionary<string, object?> { ["genre"] = "tousDifferents", ["expressions"] = expressions });
    }

    public void Implication(Dictionary<string, object?> condition, Dictionary<string, object?> consequence, int l)
    {
        ContraintesCp.Add(new Dictionary<string, object?> { ["genre"] = "implication", ["condition"] = condition, ["consequence"] = consequence });
    }

    public void Cardinalite(string mode, double seuil, List<Dictionary<string, object?>> elements, int l)
    {
        long s = (long)Math.Round(seuil);
        object? lb = (mode == "auMoins" || mode == "exactement") ? s : null;
        object? ub = (mode == "auPlus" || mode == "exactement") ? s : null;
        ContraintesCp.Add(new Dictionary<string, object?> { ["genre"] = "cardinalite", ["elements"] = elements, ["basse"] = lb, ["haute"] = ub });
    }
}

public static class OptimHumalis
{
    private const ulong TailleMaxFichier = 10UL * 1024UL * 1024UL;

    private static string LireChaineUtf8(IntPtr ptr) => ptr == IntPtr.Zero ? "" : (Marshal.PtrToStringUTF8(ptr) ?? "");

    private static object NormaliserValeur(double v, int sorte) => sorte switch
    {
        2 => v >= 0.5,
        1 => Math.Round(v),
        _ => v == 0.0 ? 0.0 : v,
    };

    private static Dictionary<string, object?> ReconstruireSolution(OptimContexteHumalis ctx, Func<int, double> lireVal)
    {
        var sol = new Dictionary<string, object?>();
        foreach (var f in ctx.Formes)
        {
            if (f.Dim == 0)
            {
                sol[f.Nom] = NormaliserValeur(lireVal(f.Col), f.Sorte);
            }
            else if (f.Dim == 1)
            {
                var d1 = new Dictionary<string, object?>();
                for (int k = 0; k < f.Cles1!.Count; k++) d1[f.Cles1[k]] = NormaliserValeur(lireVal(f.Cols1![k]), f.Sorte);
                sol[f.Nom] = d1;
            }
            else
            {
                var d1 = new Dictionary<string, object?>();
                for (int i = 0; i < f.Cles1!.Count; i++)
                {
                    var d2 = new Dictionary<string, object?>();
                    for (int j = 0; j < f.Cles2!.Count; j++) d2[f.Cles2[j]] = NormaliserValeur(lireVal(f.Cols2![i][j]), f.Sorte);
                    d1[f.Cles1[i]] = d2;
                }
                sol[f.Nom] = d1;
            }
        }
        return sol;
    }

    private static JsonDocument AppelerOrToolsJson(object requete)
    {
        string json = JsonSerializer.Serialize(requete);
        IntPtr repPtr = OptimNatifOrTools.ho_ortools_executer_json(json);
        if (repPtr == IntPtr.Zero) throw new InvalidOperationException("le moteur OR-Tools n'a renvoyé aucune réponse.");
        try
        {
            string texte = LireChaineUtf8(repPtr);
            var doc = JsonDocument.Parse(texte);
            if (doc.RootElement.TryGetProperty("erreur", out var err))
            {
                string msg = err.GetString() ?? "échec du moteur OR-Tools.";
                doc.Dispose();
                throw new InvalidOperationException(msg);
            }
            return doc;
        }
        finally
        {
            OptimNatifOrTools.ho_ortools_liberer_texte(repPtr);
        }
    }

    private static Dictionary<string, object?> ExecuterHighs(OptimContexteHumalis ctx, double delai)
    {
        IntPtr m = OptimNatifHighs.ho_creer();
        if (m == IntPtr.Zero) throw new InvalidOperationException("impossible d'initialiser HiGHS.");
        try
        {
            OptimNatifHighs.ho_objectif(m, ctx.Sens, ctx.ConstanteObj);
            for (int i = 0; i < ctx.Variables.Count; i++)
            {
                var v = ctx.Variables[i];
                if (OptimNatifHighs.ho_ajouter_variable(m, v.Basse, v.Haute, ctx.Couts[i], v.Sorte) < 0)
                    throw new InvalidOperationException("variable invalide ou plafond dépassé dans HiGHS.");
            }
            foreach (var c in ctx.Contraintes)
            {
                if (OptimNatifHighs.ho_ajouter_contrainte(m, c.Indices.Length, c.Indices, c.Coeffs, c.Basse, c.Haute) != 0)
                    throw new InvalidOperationException("contrainte invalide ou plafond dépassé dans HiGHS.");
            }
            IntPtr res = OptimNatifHighs.ho_resoudre_ptr(m, delai, 1);
            if (res == IntPtr.Zero) throw new InvalidOperationException("échec mémoire lors de la résolution HiGHS.");
            try
            {
                int st = OptimNatifHighs.ho_res_statut(res);
                if (st == 5) throw new InvalidOperationException(LireChaineUtf8(OptimNatifHighs.ho_res_erreur(res)));
                bool aSol = OptimNatifHighs.ho_res_a_solution(res) != 0;
                return new Dictionary<string, object?>
                {
                    ["statut"] = LireChaineUtf8(OptimNatifHighs.ho_libelle_statut(st)),
                    ["objectif"] = OptimNatifHighs.ho_res_a_objectif(res) != 0 ? OptimNatifHighs.ho_res_objectif(res) : null,
                    ["ecart"] = OptimNatifHighs.ho_res_ecart(res),
                    ["duree"] = OptimNatifHighs.ho_res_duree(res),
                    ["solution"] = aSol ? ReconstruireSolution(ctx, idx => OptimNatifHighs.ho_res_valeur(res, idx)) : null,
                };
            }
            finally
            {
                OptimNatifHighs.ho_res_detruire(res);
            }
        }
        finally
        {
            OptimNatifHighs.ho_detruire(m);
        }
    }

    private static Dictionary<string, object?> ExecuterCpSat(OptimContexteHumalis ctx, double delai)
    {
        var req = new Dictionary<string, object?>
        {
            ["genre"] = "cpsat",
            ["delai"] = delai,
            ["deterministe"] = true,
            ["variables"] = ctx.Variables.Select(v => new Dictionary<string, object?>
            {
                ["basse"] = double.IsFinite(v.Basse) ? (long)Math.Round(v.Basse) : -1_000_000_000L,
                ["haute"] = double.IsFinite(v.Haute) ? (long)Math.Round(v.Haute) : 1_000_000_000L,
                ["booleen"] = v.Sorte == 2,
            }).ToList(),
            ["contraintes"] = ctx.ContraintesCp,
        };
        if (ctx.Sens != 0)
        {
            var idx = new List<int>();
            var cfs = new List<long>();
            for (int i = 0; i < ctx.Couts.Count; i++)
            {
                if (ctx.Couts[i] != 0.0) { idx.Add(i); cfs.Add((long)Math.Round(ctx.Couts[i])); }
            }
            req["objectif"] = new Dictionary<string, object?>
            {
                ["sens"] = ctx.SensTexte,
                ["indices"] = idx,
                ["coeffs"] = cfs,
                ["constante"] = (long)Math.Round(ctx.ConstanteObj),
                ["echelle"] = 1.0,
            };
        }
        using var doc = AppelerOrToolsJson(req);
        var root = doc.RootElement;
        object? solution = null;
        if (root.TryGetProperty("valeurs", out var valsEl) && valsEl.ValueKind == JsonValueKind.Array)
        {
            var vals = valsEl.EnumerateArray().Select(e => e.GetDouble()).ToArray();
            solution = ReconstruireSolution(ctx, i => vals[i]);
        }
        return new Dictionary<string, object?>
        {
            ["statut"] = root.GetProperty("statut").GetString() ?? "impossible",
            ["objectif"] = root.TryGetProperty("objectif", out var o) && o.ValueKind == JsonValueKind.Number ? o.GetDouble() : null,
            ["ecart"] = root.TryGetProperty("ecart", out var ec) && ec.ValueKind == JsonValueKind.Number ? ec.GetDouble() : 0.0,
            ["duree"] = root.TryGetProperty("duree", out var du) && du.ValueKind == JsonValueKind.Number ? du.GetDouble() : 0.0,
            ["solution"] = solution,
        };
    }

    public static async Task<object?> OptimiserAsync(string sens, string moteur, double? delai, int ligne, Action<OptimContexteHumalis> construire)
    {
        var ctx = new OptimContexteHumalis(sens, moteur, ligne);
        construire(ctx);
        double d = delai ?? 30.0;
        if (!double.IsFinite(d) || d <= 0.0)
            throw new InvalidOperationException($"le délai d'optimisation doit être un nombre strictement positif (ligne {ligne}).");
        double delaiBorne = Math.Min(d, 300.0);
        return await Task.Run(() => moteur == "cpsat" ? ExecuterCpSat(ctx, delaiBorne) : ExecuterHighs(ctx, delaiBorne));
    }

    public static async Task<object?> ResoudreFichierModeleAsync(string chemin, double? delai, int ligne)
    {
        if (string.IsNullOrEmpty(chemin) || chemin.Contains('\0') || Path.IsPathRooted(chemin) || chemin.Contains("://"))
            throw new InvalidOperationException($"« resoudre fichier modele » n'accepte qu'un chemin relatif au projet (ligne {ligne}).");
        if (chemin.Split('/', '\\').Contains(".."))
            throw new InvalidOperationException($"« resoudre fichier modele » interdit de remonter hors du projet avec « .. » (ligne {ligne}).");
        string min = chemin.ToLowerInvariant();
        if (!min.EndsWith(".lp") && !min.EndsWith(".mps"))
            throw new InvalidOperationException($"« resoudre fichier modele » n'accepte que les fichiers .lp ou .mps (ligne {ligne}).");
        double d = Math.Min(Math.Max(delai ?? 30.0, 0.001), 300.0);
        return await Task.Run<object?>(() =>
        {
            IntPtr res = OptimNatifHighs.ho_resoudre_fichier_modele_ptr(chemin, d, new UIntPtr(TailleMaxFichier), 1);
            if (res == IntPtr.Zero) throw new InvalidOperationException("échec mémoire lors de la lecture du fichier modèle.");
            try
            {
                int st = OptimNatifHighs.ho_res_statut(res);
                if (st == 5) throw new InvalidOperationException(LireChaineUtf8(OptimNatifHighs.ho_res_erreur(res)));
                Dictionary<string, object?>? vars = null;
                if (OptimNatifHighs.ho_res_a_solution(res) != 0)
                {
                    vars = new Dictionary<string, object?>();
                    int n = OptimNatifHighs.ho_res_nb_variables(res);
                    for (int i = 0; i < n; i++)
                    {
                        string nom = LireChaineUtf8(OptimNatifHighs.ho_res_nom(res, i));
                        if (string.IsNullOrEmpty(nom)) nom = $"x{i}";
                        double v = OptimNatifHighs.ho_res_valeur(res, i);
                        vars[nom] = v == 0.0 ? 0.0 : v;
                    }
                }
                return new Dictionary<string, object?>
                {
                    ["statut"] = LireChaineUtf8(OptimNatifHighs.ho_libelle_statut(st)),
                    ["objectif"] = OptimNatifHighs.ho_res_a_objectif(res) != 0 ? OptimNatifHighs.ho_res_objectif(res) : null,
                    ["ecart"] = OptimNatifHighs.ho_res_ecart(res),
                    ["duree"] = OptimNatifHighs.ho_res_duree(res),
                    ["variables"] = vars,
                };
            }
            finally
            {
                OptimNatifHighs.ho_res_detruire(res);
            }
        });
    }

    public static async Task<object?> PlanifierTourneesAsync(Dictionary<string, object?> spec)
    {
        return await Task.Run<object?>(() =>
        {
            var mat = OptimContexteHumalis.EnListe(spec["distances"]).Select(r => OptimContexteHumalis.EnListe(r).Select(OptimContexteHumalis.EnNombre).ToArray()).ToArray();
            int n = mat.Length;
            if (n < 2 || n > 500) throw new InvalidOperationException("le nombre d'arrêts dans « planifier tournees : » doit être compris entre 2 et 500.");
            int depot0 = spec.TryGetValue("depot", out var depObj) && depObj is not null ? Math.Max(0, (int)OptimContexteHumalis.EnNombre(depObj) - 1) : 0;
            int nbVeh = spec.TryGetValue("vehicules", out var vObj) && vObj is not null ? Math.Max(1, (int)OptimContexteHumalis.EnNombre(vObj)) : 1;
            double delai = spec.TryGetValue("delai", out var dlObj) && dlObj is not null ? Math.Min(Math.Max(OptimContexteHumalis.EnNombre(dlObj), 0.001), 300.0) : 30.0;
            var distFlat = new List<long>(n * n);
            for (int i = 0; i < n; i++)
                for (int j = 0; j < n; j++)
                    distFlat.Add((long)Math.Round(mat[i][j] * 1000.0));
            var req = new Dictionary<string, object?>
            {
                ["genre"] = "tournees",
                ["nbNoeuds"] = n,
                ["depot"] = depot0,
                ["nbVehicules"] = nbVeh,
                ["distances"] = distFlat,
                ["echelleDistance"] = 1000.0,
                ["echelleDuree"] = 1000.0,
                ["dureeService"] = spec.TryGetValue("dureeService", out var ds) && ds is not null ? (long)Math.Round(OptimContexteHumalis.EnNombre(ds) * 1000.0) : 0L,
                ["sansRetour"] = spec.TryGetValue("sansRetour", out var sr) && sr is true,
                ["coutFixe"] = spec.TryGetValue("coutFixe", out var cf) && cf is not null ? (long)Math.Round(OptimContexteHumalis.EnNombre(cf) * 1000.0) : 0L,
                ["delai"] = delai,
                ["deterministe"] = true,
            };
            using var doc = AppelerOrToolsJson(req);
            var root = doc.RootElement;
            var tournees = new List<object?>();
            if (root.TryGetProperty("tournees", out var tArr) && tArr.ValueKind == JsonValueKind.Array)
            {
                foreach (var tr in tArr.EnumerateArray())
                {
                    var etapes = tr.GetProperty("indices").EnumerateArray().Select(e => (object?)(e.GetInt32() + 1.0)).ToList();
                    tournees.Add(new Dictionary<string, object?>
                    {
                        ["vehicule"] = (double)tr.GetProperty("vehicule").GetInt32(),
                        ["etapes"] = etapes,
                        ["distance"] = tr.GetProperty("distance").GetDouble(),
                        ["charge"] = (double)tr.GetProperty("charge").GetInt64(),
                    });
                }
            }
            double dt = root.TryGetProperty("distance_totale", out var dtEl) && dtEl.ValueKind == JsonValueKind.Number ? dtEl.GetDouble() : 0.0;
            return new Dictionary<string, object?>
            {
                ["statut"] = root.GetProperty("statut").GetString() ?? "impossible",
                ["distance_totale"] = dt,
                ["distanceTotale"] = dt,
                ["duree"] = root.TryGetProperty("duree", out var du) && du.ValueKind == JsonValueKind.Number ? du.GetDouble() : 0.0,
                ["tournees"] = tournees,
            };
        });
    }

    public static async Task<object?> PlanifierEmploiDuTempsAsync(Dictionary<string, object?> spec)
    {
        return await Task.Run<object?>(() =>
        {
            var taches = OptimContexteHumalis.EnListe(spec["taches"]);
            int n = taches.Count;
            if (n == 0 || n > 2000) throw new InvalidOperationException("le nombre de tâches dans « planifier emploi du temps : » doit être compris entre 1 et 2000.");
            var noms = new List<string>(n);
            var durees = new List<long>(n);
            var ressources = new List<int>(n);
            var resIndex = new Dictionary<string, int>();
            long sommeDurees = 0;
            for (int i = 0; i < n; i++)
            {
                noms.Add(OptimContexteHumalis.CleDe(taches[i], i));
                long d = 1;
                int rIdx = -1;
                if (taches[i] is IDictionary dic)
                {
                    if (dic.Contains("duree")) d = Math.Max(0L, (long)Math.Round(OptimContexteHumalis.EnNombre(dic["duree"])));
                    if (dic.Contains("ressource") && dic["ressource"] is not null)
                    {
                        string rNom = OptimContexteHumalis.CleDe(dic["ressource"], 0);
                        if (!resIndex.TryGetValue(rNom, out rIdx)) { rIdx = resIndex.Count; resIndex[rNom] = rIdx; }
                    }
                }
                durees.Add(d);
                ressources.Add(rIdx);
                sommeDurees += d;
            }
            long horizon = spec.TryGetValue("horizon", out var hObj) && hObj is not null ? (long)Math.Round(OptimContexteHumalis.EnNombre(hObj)) : Math.Max(1L, sommeDurees);
            double delai = spec.TryGetValue("delai", out var dlObj) && dlObj is not null ? Math.Min(Math.Max(OptimContexteHumalis.EnNombre(dlObj), 0.001), 300.0) : 30.0;
            var req = new Dictionary<string, object?>
            {
                ["genre"] = "edt",
                ["nbTaches"] = n,
                ["horizon"] = horizon,
                ["nbRessources"] = resIndex.Count,
                ["durees"] = durees,
                ["ressources"] = ressources,
                ["ordres"] = new List<object?>(),
                ["indispos"] = new List<object?>(),
                ["objectif"] = spec.TryGetValue("objectif", out var oObj) && oObj is string os ? os : "duree",
                ["delai"] = delai,
                ["deterministe"] = true,
            };
            using var doc = AppelerOrToolsJson(req);
            var root = doc.RootElement;
            Dictionary<string, object?>? debuts = null;
            Dictionary<string, object?>? fins = null;
            if (root.TryGetProperty("debuts", out var debEl) && debEl.ValueKind == JsonValueKind.Array &&
                root.TryGetProperty("fins", out var finEl) && finEl.ValueKind == JsonValueKind.Array)
            {
                debuts = new Dictionary<string, object?>();
                fins = new Dictionary<string, object?>();
                var dArr = debEl.EnumerateArray().ToArray();
                var fArr = finEl.EnumerateArray().ToArray();
                for (int i = 0; i < n && i < dArr.Length && i < fArr.Length; i++)
                {
                    debuts[noms[i]] = (double)dArr[i].GetInt64();
                    fins[noms[i]] = (double)fArr[i].GetInt64();
                }
            }
            double dt = root.TryGetProperty("duree_totale", out var dtEl) && dtEl.ValueKind == JsonValueKind.Number ? dtEl.GetDouble() : 0.0;
            return new Dictionary<string, object?>
            {
                ["statut"] = root.GetProperty("statut").GetString() ?? "impossible",
                ["duree_totale"] = dt,
                ["dureeTotale"] = dt,
                ["duree"] = root.TryGetProperty("duree", out var du) && du.ValueKind == JsonValueKind.Number ? du.GetDouble() : 0.0,
                ["debuts"] = debuts,
                ["fins"] = fins,
            };
        });
    }

    public static async Task<object?> AffecterAsync(object? sources, object? cibles, object? couts, object? capacites, object? besoins, bool maximiser, bool estCpSat, double? delai, int ligne)
    {
        var srcs = OptimContexteHumalis.EnListe(sources);
        var cibs = OptimContexteHumalis.EnListe(cibles);
        var mat = OptimContexteHumalis.EnListe(couts).Select(r => OptimContexteHumalis.EnListe(r).Select(OptimContexteHumalis.EnNombre).ToArray()).ToArray();
        var caps = capacites is null ? new List<double>() : OptimContexteHumalis.EnListe(capacites).Select(OptimContexteHumalis.EnNombre).ToList();
        var bes = besoins is null ? new List<double>() : OptimContexteHumalis.EnListe(besoins).Select(OptimContexteHumalis.EnNombre).ToList();

        if (srcs.Count == 0 || cibs.Count == 0)
        {
            return new Dictionary<string, object?>
            {
                ["statut"] = "impossible",
                ["cout_total"] = null,
                ["coutTotal"] = null,
                ["objectif"] = null,
                ["duree"] = 0.0,
                ["affectations"] = new List<object?>(),
            };
        }
        var resObj = await OptimiserAsync(maximiser ? "maximiser" : "minimiser", estCpSat ? "cpsat" : "highs", delai, ligne, ctx =>
        {
            ctx.Declarer("x", "booleen", srcs, cibs);
            var obj = new Dictionary<int, double>();
            for (int i = 0; i < srcs.Count; i++)
                for (int j = 0; j < cibs.Count; j++)
                    ctx.Terme(obj, "x", (i < mat.Length && j < mat[i].Length) ? mat[i][j] : 0.0, rang1: i, rang2: j, l: ligne);
            ctx.DefinirObjectif(obj, 0.0);
            for (int i = 0; i < srcs.Count; i++)
            {
                var lt = new Dictionary<int, double>();
                for (int j = 0; j < cibs.Count; j++) ctx.Terme(lt, "x", 1.0, rang1: i, rang2: j, l: ligne);
                ctx.AjouterContrainte(lt, "<=", (i < caps.Count && double.IsFinite(caps[i])) ? caps[i] : 1.0, ligne);
            }
            for (int j = 0; j < cibs.Count; j++)
            {
                var ct = new Dictionary<int, double>();
                for (int i = 0; i < srcs.Count; i++) ctx.Terme(ct, "x", 1.0, rang1: i, rang2: j, l: ligne);
                ctx.AjouterContrainte(ct, "=", (j < bes.Count && double.IsFinite(bes[j])) ? bes[j] : 1.0, ligne);
            }
        });
        var res = (Dictionary<string, object?>)resObj!;
        var affectations = new List<object?>();
        if (res["solution"] is Dictionary<string, object?> sol && sol.TryGetValue("x", out var xObj) && xObj is Dictionary<string, object?> xMap)
        {
            for (int i = 0; i < srcs.Count; i++)
            {
                string c1 = OptimContexteHumalis.CleDe(srcs[i], i);
                if (!xMap.TryGetValue(c1, out var rowObj) || rowObj is not Dictionary<string, object?> row) continue;
                for (int j = 0; j < cibs.Count; j++)
                {
                    string c2 = OptimContexteHumalis.CleDe(cibs[j], j);
                    if (row.TryGetValue(c2, out var ok) && ok is true)
                    {
                        double c = (i < mat.Length && j < mat[i].Length) ? mat[i][j] : 0.0;
                        affectations.Add(new Dictionary<string, object?> { ["source"] = c1, ["cible"] = c2, ["cout"] = c });
                    }
                }
            }
        }
        return new Dictionary<string, object?>
        {
            ["statut"] = res["statut"],
            ["cout_total"] = res["objectif"],
            ["coutTotal"] = res["objectif"],
            ["objectif"] = res["objectif"],
            ["duree"] = res["duree"],
            ["affectations"] = affectations,
        };
    }
}
`;

// ─── Génération d'expressions C# pour les opérations d'optimisation ──────

export interface ContexteGenOptimCs {
  expr: (v: Valeur) => string;
  avecLocales: <T>(noms: { nom: string; code: string }[], f: () => T) => T;
}

let compteurCsOptim = 0;
const tmpCs = (p: string) => `_ho_${p}_${++compteurCsOptim}`;

function exprLinCs(
  expr: ExprLineaireRI,
  echelle: string,
  termesVar: string,
  constVar: string,
  rangs: ReadonlyMap<string, string>,
  ctx: ContexteGenOptimCs,
): string {
  switch (expr.genre) {
    case 'constante':
      return `${constVar} += (${echelle}) * OptimContexteHumalis.EnNombre(${ctx.expr(expr.valeur)});`;
    case 'decision': {
      const idx1 = expr.index1 ? ctx.expr(expr.index1) : 'null';
      const idx2 = expr.index2 ? ctx.expr(expr.index2) : 'null';
      const r1 = expr.index1?.type === 'variable' ? (rangs.get(expr.index1.nom) ?? 'null') : 'null';
      const r2 = expr.index2?.type === 'variable' ? (rangs.get(expr.index2.nom) ?? 'null') : 'null';
      return `_ctx.Terme(${termesVar}, ${chaineCs(expr.nom)}, ${echelle}, ${idx1}, ${r1}, ${idx2}, ${r2}, ${expr.ligne});`;
    }
    case 'oppose':
      return exprLinCs(expr.valeur, `-(${echelle})`, termesVar, constVar, rangs, ctx);
    case 'somme': {
      const g = exprLinCs(expr.gauche, echelle, termesVar, constVar, rangs, ctx);
      const d = exprLinCs(expr.droite, expr.operateur === '+' ? echelle : `-(${echelle})`, termesVar, constVar, rangs, ctx);
      return `${g} ${d}`;
    }
    case 'echelle': {
      const f = tmpCs('f');
      const corps = exprLinCs(expr.cible, f, termesVar, constVar, rangs, ctx);
      return `{ double ${f} = (${echelle}) * OptimContexteHumalis.EnNombre(${ctx.expr(expr.facteur)}); if (${f} != 0.0) { ${corps} } }`;
    }
    case 'division': {
      const div = tmpCs('div');
      const f = tmpCs('f');
      const corps = exprLinCs(expr.cible, f, termesVar, constVar, rangs, ctx);
      return `{ double ${div} = OptimContexteHumalis.EnNombre(${ctx.expr(expr.diviseur)}); if (${div} == 0.0) throw new InvalidOperationException("division par zéro dans « optimiser : » (ligne ${expr.ligne})."); double ${f} = (${echelle}) / ${div}; if (${f} != 0.0) { ${corps} } }`;
    }
    case 'sommeBoucle': {
      const vCs = nomCs(expr.variable);
      if (expr.liste) {
        const lVar = tmpCs('l');
        const iVar = tmpCs('i');
        const listeCode = ctx.expr(expr.liste);
        const sousRangs = new Map(rangs);
        sousRangs.set(expr.variable, iVar);
        const corps = ctx.avecLocales([{ nom: expr.variable, code: vCs }], () =>
          exprLinCs(expr.corps, echelle, termesVar, constVar, sousRangs, ctx),
        );
        return `{ var ${lVar} = OptimContexteHumalis.EnListe(${listeCode}); for (int ${iVar} = 0; ${iVar} < ${lVar}.Count; ${iVar}++) { object? ${vCs} = ${lVar}[${iVar}]; ${corps} } }`;
      }
      const deb = tmpCs('deb');
      const fin = tmpCs('fin');
      const debCode = ctx.expr(expr.debut!);
      const finCode = ctx.expr(expr.fin!);
      const sousRangs = new Map(rangs);
      sousRangs.delete(expr.variable);
      const corps = ctx.avecLocales([{ nom: expr.variable, code: `(double)${vCs}` }], () =>
        exprLinCs(expr.corps, echelle, termesVar, constVar, sousRangs, ctx),
      );
      return `{ int ${deb} = (int)OptimContexteHumalis.EnNombre(${debCode}); int ${fin} = (int)OptimContexteHumalis.EnNombre(${finCode}); for (int ${vCs} = ${deb}; ${vCs} <= ${fin}; ${vCs}++) { ${corps} } }`;
    }
  }
}

function conditionCs(cond: ConditionOptimRI, rangs: ReadonlyMap<string, string>, ctx: ContexteGenOptimCs): string {
  switch (cond.genre) {
    case 'ou':
      return `new Dictionary<string, object?> { ["genre"] = "ou", ["elements"] = new object?[] { ${conditionCs(cond.gauche, rangs, ctx)}, ${conditionCs(cond.droite, rangs, ctx)} } }`;
    case 'et':
      return `new Dictionary<string, object?> { ["genre"] = "et", ["elements"] = new object?[] { ${conditionCs(cond.gauche, rangs, ctx)}, ${conditionCs(cond.droite, rangs, ctx)} } }`;
    case 'non':
      return `new Dictionary<string, object?> { ["genre"] = "non", ["valeur"] = ${conditionCs(cond.valeur, rangs, ctx)} }`;
    case 'constanteBool':
      return `new Dictionary<string, object?> { ["genre"] = "constante", ["valeur"] = V.Vrai(${ctx.expr(cond.valeur)}) }`;
    case 'decisionBool': {
      const idx1 = cond.index1 ? ctx.expr(cond.index1) : 'null';
      const idx2 = cond.index2 ? ctx.expr(cond.index2) : 'null';
      const r1 = cond.index1?.type === 'variable' ? (rangs.get(cond.index1.nom) ?? 'null') : 'null';
      const r2 = cond.index2?.type === 'variable' ? (rangs.get(cond.index2.nom) ?? 'null') : 'null';
      return `new Dictionary<string, object?> { ["genre"] = "varBool", ["var"] = _ctx.Colonne(${chaineCs(cond.nom)}, ${idx1}, ${r1}, ${idx2}, ${r2}, ${cond.ligne}) }`;
    }
    case 'comparaison': {
      const tVar = tmpCs('ct');
      const kVar = tmpCs('ck');
      const g = exprLinCs(cond.gauche, '1.0', tVar, kVar, rangs, ctx);
      const d = exprLinCs(cond.droite, '-1.0', tVar, kVar, rangs, ctx);
      return `((Func<Dictionary<string, object?>>)(() => { var ${tVar} = new Dictionary<int, double>(); double ${kVar} = 0.0; ${g} ${d} return _ctx.Comparaison(${tVar}, ${chaineCs(cond.operateur)}, -${kVar}, ${cond.ligne}); }))()`;
    }
  }
}

function contrainteCs(c: ContrainteOptimRI, rangs: ReadonlyMap<string, string>, ctx: ContexteGenOptimCs): string {
  if (c.genre === 'boucle') {
    const vCs = nomCs(c.variable);
    if (c.liste) {
      const lVar = tmpCs('cl');
      const iVar = tmpCs('ci');
      const listeCode = ctx.expr(c.liste);
      const sousRangs = new Map(rangs);
      sousRangs.set(c.variable, iVar);
      const corps = ctx.avecLocales([{ nom: c.variable, code: vCs }], () =>
        c.corps.map((s) => contrainteCs(s, sousRangs, ctx)).join(' '),
      );
      return `{ var ${lVar} = OptimContexteHumalis.EnListe(${listeCode}); for (int ${iVar} = 0; ${iVar} < ${lVar}.Count; ${iVar}++) { object? ${vCs} = ${lVar}[${iVar}]; ${corps} } }`;
    }
    const deb = tmpCs('cdeb');
    const fin = tmpCs('cfin');
    const debCode = ctx.expr(c.debut!);
    const finCode = ctx.expr(c.fin!);
    const sousRangs = new Map(rangs);
    sousRangs.delete(c.variable);
    const corps = ctx.avecLocales([{ nom: c.variable, code: `(double)${vCs}` }], () =>
      c.corps.map((s) => contrainteCs(s, sousRangs, ctx)).join(' '),
    );
    return `{ int ${deb} = (int)OptimContexteHumalis.EnNombre(${debCode}); int ${fin} = (int)OptimContexteHumalis.EnNombre(${finCode}); for (int ${vCs} = ${deb}; ${vCs} <= ${fin}; ${vCs}++) { ${corps} } }`;
  }
  if (c.genre === 'lineaire') {
    const tVar = tmpCs('t');
    const kVar = tmpCs('k');
    const g = exprLinCs(c.gauche, '1.0', tVar, kVar, rangs, ctx);
    const d = exprLinCs(c.droite, '-1.0', tVar, kVar, rangs, ctx);
    return `{ var ${tVar} = new Dictionary<int, double>(); double ${kVar} = 0.0; ${g} ${d} _ctx.AjouterContrainte(${tVar}, ${chaineCs(c.operateur)}, -${kVar}, ${c.ligne}); }`;
  }
  if (c.genre === 'implication') {
    return `_ctx.Implication(${conditionCs(c.condition, rangs, ctx)}, ${conditionCs(c.consequence, rangs, ctx)}, ${c.ligne});`;
  }
  if (c.genre === 'cardinalite') {
    return `_ctx.Cardinalite(${chaineCs(c.mode)}, OptimContexteHumalis.EnNombre(${ctx.expr(c.seuil)}), new List<Dictionary<string, object?>> { ${c.elements.map((e) => conditionCs(e, rangs, ctx)).join(', ')} }, ${c.ligne});`;
  }
  // tousDifferents
  const arrVar = tmpCs('td');
  const emettreExpr = (el: ExprLineaireRI, sousRangs: ReadonlyMap<string, string>) => {
    const tVar = tmpCs('tdt');
    const kVar = tmpCs('tdk');
    const corps = exprLinCs(el, '1.0', tVar, kVar, sousRangs, ctx);
    return `{ var ${tVar} = new Dictionary<int, double>(); double ${kVar} = 0.0; ${corps} ${arrVar}.Add(new Dictionary<string, object?> { ["indices"] = ${tVar}.Keys.ToArray(), ["coeffs"] = ${tVar}.Values.Select(v => (long)Math.Round(v)).ToArray(), ["constante"] = (long)Math.Round(${kVar}) }); }`;
  };
  if (c.elements) {
    return `{ var ${arrVar} = new List<Dictionary<string, object?>>(); ${c.elements.map((e) => emettreExpr(e, rangs)).join(' ')} _ctx.TousDifferents(${arrVar}, ${c.ligne}); }`;
  }
  const vCs = nomCs(c.variable!);
  if (c.liste) {
    const lVar = tmpCs('tdl');
    const iVar = tmpCs('tdi');
    const sousRangs = new Map(rangs);
    sousRangs.set(c.variable!, iVar);
    const corps = ctx.avecLocales([{ nom: c.variable!, code: vCs }], () => emettreExpr(c.corps!, sousRangs));
    return `{ var ${arrVar} = new List<Dictionary<string, object?>>(); var ${lVar} = OptimContexteHumalis.EnListe(${ctx.expr(c.liste)}); for (int ${iVar} = 0; ${iVar} < ${lVar}.Count; ${iVar}++) { object? ${vCs} = ${lVar}[${iVar}]; ${corps} } _ctx.TousDifferents(${arrVar}, ${c.ligne}); }`;
  }
  const deb = tmpCs('tdd');
  const fin = tmpCs('tdf');
  const sousRangs = new Map(rangs);
  sousRangs.delete(c.variable!);
  const corps = ctx.avecLocales([{ nom: c.variable!, code: `(double)${vCs}` }], () => emettreExpr(c.corps!, sousRangs));
  return `{ var ${arrVar} = new List<Dictionary<string, object?>>(); int ${deb} = (int)OptimContexteHumalis.EnNombre(${ctx.expr(c.debut!)}); int ${fin} = (int)OptimContexteHumalis.EnNombre(${ctx.expr(c.fin!)}); for (int ${vCs} = ${deb}; ${vCs} <= ${fin}; ${vCs}++) { ${corps} } _ctx.TousDifferents(${arrVar}, ${c.ligne}); }`;
}

export function optimiserCs(v: ValeurOptimRI, ctx: ContexteGenOptimCs): string {
  const lignes: string[] = [];
  for (const d of v.decisions) {
    const l1 = d.index1 ? ctx.expr(d.index1.liste) : 'null';
    const l2 = d.index2 ? ctx.expr(d.index2.liste) : 'null';
    const locales: { nom: string; code: string }[] = [];
    if (d.index1) locales.push({ nom: d.index1.variable, code: '_i1' });
    if (d.index2) locales.push({ nom: d.index2.variable, code: '_i2' });
    const minFn = d.min ? `(_i1, _i2) => OptimContexteHumalis.EnNombre(${ctx.avecLocales(locales, () => ctx.expr(d.min!))})` : 'null';
    const maxFn = d.max ? `(_i1, _i2) => OptimContexteHumalis.EnNombre(${ctx.avecLocales(locales, () => ctx.expr(d.max!))})` : 'null';
    lignes.push(`_ctx.Declarer(${chaineCs(d.nom)}, ${chaineCs(d.sorte)}, ${l1}, ${l2}, ${minFn}, ${maxFn});`);
  }
  if (v.objectif) {
    const tVar = tmpCs('ot');
    const kVar = tmpCs('ok');
    const corps = exprLinCs(v.objectif.expression, '1.0', tVar, kVar, new Map(), ctx);
    lignes.push(`{ var ${tVar} = new Dictionary<int, double>(); double ${kVar} = 0.0; ${corps} _ctx.DefinirObjectif(${tVar}, ${kVar}); }`);
  }
  for (const c of v.contraintes) {
    lignes.push(contrainteCs(c, new Map(), ctx));
  }
  const sens = v.objectif ? v.objectif.sens : 'aucun';
  const delai = v.delai ? `OptimContexteHumalis.EnNombre(${ctx.expr(v.delai)})` : 'null';
  return `(await OptimHumalis.OptimiserAsync(${chaineCs(sens)}, ${chaineCs(v.moteur)}, ${delai}, ${v.ligne}, _ctx => { ${lignes.join(' ')} }))`;
}

export function fichierModeleCs(v: ValeurFichierModeleRI, ctx: ContexteGenOptimCs): string {
  const delai = v.delai ? `OptimContexteHumalis.EnNombre(${ctx.expr(v.delai)})` : 'null';
  return `(await OptimHumalis.ResoudreFichierModeleAsync(${chaineCs(v.chemin)}, ${delai}, ${v.ligne}))`;
}

export function tourneesCs(v: ValeurTourneesRI, ctx: ContexteGenOptimCs): string {
  const entrees: string[] = [
    `["distances"] = ${ctx.expr(v.distances)}`,
    ...(v.depot ? [`["depot"] = ${ctx.expr(v.depot)}`] : []),
    ...(v.nbVehicules ? [`["vehicules"] = ${ctx.expr(v.nbVehicules)}`] : []),
    ...(v.dureeService ? [`["dureeService"] = ${ctx.expr(v.dureeService)}`] : []),
    ...(v.coutFixeVehicule ? [`["coutFixe"] = ${ctx.expr(v.coutFixeVehicule)}`] : []),
    ...(v.delai ? [`["delai"] = ${ctx.expr(v.delai)}`] : []),
    `["sansRetour"] = ${v.sansRetourAuDepot ? 'true' : 'false'}`,
  ];
  return `(await OptimHumalis.PlanifierTourneesAsync(new Dictionary<string, object?> { ${entrees.join(', ')} }))`;
}

export function emploiDuTempsCs(v: ValeurEmploiDuTempsRI, ctx: ContexteGenOptimCs): string {
  const obj = v.objectif === 'retards' ? 'retards' : v.objectif === 'duree' ? 'duree' : 'aucun';
  const entrees: string[] = [
    `["taches"] = ${ctx.expr(v.taches)}`,
    ...(v.horizon ? [`["horizon"] = ${ctx.expr(v.horizon)}`] : []),
    `["objectif"] = ${chaineCs(obj)}`,
    ...(v.delai ? [`["delai"] = ${ctx.expr(v.delai)}`] : []),
  ];
  return `(await OptimHumalis.PlanifierEmploiDuTempsAsync(new Dictionary<string, object?> { ${entrees.join(', ')} }))`;
}

export function affecterCs(v: ValeurAffecterRI, ctx: ContexteGenOptimCs): string {
  const cout = v.cout ? ctx.expr(v.cout) : 'null';
  const delai = v.delai ? `OptimContexteHumalis.EnNombre(${ctx.expr(v.delai)})` : 'null';
  const estCpSat = v.moteur === 'cpsat' ? 'true' : 'false';
  return `(await OptimHumalis.AffecterAsync(${ctx.expr(v.sources)}, ${ctx.expr(v.cibles)}, ${cout}, null, null, ${v.objectif === 'maximiser' ? 'true' : 'false'}, ${estCpSat}, ${delai}, ${v.ligne}))`;
}
