/**
 * L'optimisation mathématique (Zone 6, étape O6) sur Windows (C# / WPF / .NET) :
 * - HiGHS 1.16.1 (licence MIT, variante sans HiPO) via notre enveloppe C `humalis-optim.dll` ;
 * - Google OR-Tools 9.15 (licence Apache 2.0) via notre enveloppe C `humalis-ortools.dll` ;
 * - appelés tous deux par P/Invoke depuis `Humalis/Optim.cs` dans `Task.Run(...)` afin de ne
 *   jamais figer le fil interface WPF, sans aucun paquet NuGet tiers (pas de Google.OrTools).
 */
import type { ConditionAffecterRI, ConditionOptimRI, ContrainteOptimRI, ExprLineaireRI, ValeurAffecterRI, ValeurEmploiDuTempsRI, ValeurFichierModeleRI, ValeurOptimRI, ValeurTourneesRI } from '../../ri/optim.js';
import type { Valeur } from '../../ri/types.js';
import { EMPREINTE_HIGHS, HUMALIS_OPTIM_C, HUMALIS_OPTIM_H, VERSION_HIGHS } from '../commun/optim-natif.js';
import { HUMALIS_ORTOOLS_CLI_CPP, HUMALIS_ORTOOLS_CPP, HUMALIS_ORTOOLS_H, VERSION_ORTOOLS } from '../commun/optim-ortools-natif.js';
import { chaineCs, cleJson, nomCs } from './noms.js';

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

/// <summary>Une réponse du moteur, HiGHS ou OR-Tools : le statut, et une valeur par variable quand il y a une solution.</summary>
internal sealed record ReponseOptim(string Statut, double? Objectif, double Ecart, double Duree, double[]? Valeurs, string[]? Noms = null);

/// <summary>Une variable du modèle ; une borne absente est nulle. Sorte : 0 nombre, 1 entier, 2 booléen.</summary>
internal sealed class VariableOptim
{
    internal double? Basse;
    internal double? Haute;
    internal double Cout;
    internal int Sorte;
}

internal sealed record ContrainteOptim(int[] Indices, double[] Valeurs, double? Basse, double? Haute);

/// <summary>Les contrôles et les conversions communs à toutes les opérations d'optimisation, les mêmes que sur le web.</summary>
internal static class OutilsOptim
{
    internal const int MaxVars = 50_000;
    internal const int MaxRows = 100_000;
    internal const int MaxArrets = 500;
    internal const int MaxTaches = 2_000;
    private const double DelaiMax = 300.0;

    internal static InvalidOperationException Refus(string message, int ligne) => new($"{message} (ligne {ligne}).");

    internal static List<object?>? ListeOuRien(object? v)
    {
        if (v is List<object?> l) return l;
        if (v is IEnumerable en && v is not string && v is not IDictionary)
        {
            var res = new Liste();
            foreach (var item in en) res.Add(item);
            return res;
        }
        return null;
    }

    internal static double Delai(double delai, int ligne)
    {
        if (!double.IsFinite(delai) || delai <= 0.0)
            throw Refus("le délai de « en au plus … secondes » doit être strictement supérieur à 0", ligne);
        return Math.Min(delai, DelaiMax);
    }

    /// <summary>L'entier le plus proche, une moitié vers le haut : le même arrondi que sur le web.</summary>
    internal static double Arrondir(double v)
    {
        double bas = Math.Floor(v);
        return v - bas >= 0.5 ? bas + 1.0 : bas;
    }

    /// <summary>Un entier pour OR-Tools ; au-delà de 2⁵³, il ne serait plus exact : il est refusé.</summary>
    internal static long Entier(double v, int ligne)
    {
        double r = Arrondir(v);
        if (!double.IsFinite(r) || Math.Abs(r) > 9007199254740991.0) throw Refus("un nombre est trop grand pour le moteur d'optimisation", ligne);
        return (long)r;
    }

    /// <summary>La puissance de dix qui rend tous ces nombres entiers (un million au plus) : OR-Tools ne calcule qu'en entiers.</summary>
    internal static double Echelle(IEnumerable<double> nombres)
    {
        var finis = nombres.Where(double.IsFinite).ToArray();
        double echelle = 1.0;
        for (int k = 0; k <= 6; k++)
        {
            if (finis.All(v => Math.Abs(v * echelle - Arrondir(v * echelle)) <= 1e-6)) return echelle;
            echelle *= 10.0;
        }
        return 1_000_000.0;
    }

    /// <summary>Le champ d'une fiche, sous son nom de JSON (« prixAvant ») ou sous son nom écrit (« prix_avant »).</summary>
    internal static object? Champ(object? objet, string? cle, string? brut)
    {
        if (objet is not IDictionary<string, object?> f) return null;
        if (cle is not null && f.TryGetValue(cle, out var v)) return v;
        return brut is not null && f.TryGetValue(brut, out v) ? v : null;
    }

    internal static bool Egaux(object? a, object? b)
    {
        if (ReferenceEquals(a, b)) return true;
        if (a is null || b is null) return false;
        if (a is IDictionary<string, object?> fa)
        {
            if (b is not IDictionary<string, object?> fb || fa.Count != fb.Count) return false;
            foreach (var (cle, valeur) in fa) if (!fb.TryGetValue(cle, out var autre) || !Egaux(valeur, autre)) return false;
            return true;
        }
        if (a is List<object?> la)
        {
            if (b is not List<object?> lb || la.Count != lb.Count) return false;
            for (int i = 0; i < la.Count; i++) if (!Egaux(la[i], lb[i])) return false;
            return true;
        }
        if (EstNombre(a) && EstNombre(b)) return OptimContexteHumalis.EnNombre(a) == OptimContexteHumalis.EnNombre(b);
        return a.Equals(b);
    }

    internal static bool EstNombre(object v) => v is double or float or int or long or decimal;

    internal static int Rang(List<object?> liste, object? valeur)
    {
        for (int i = 0; i < liste.Count; i++) if (Egaux(liste[i], valeur)) return i;
        return -1;
    }

    internal static string Libelle(object? v) => v switch
    {
        null => "rien",
        string s => s,
        IDictionary<string, object?> f => Champ(f, "nom", null) as string ?? "fiche",
        IFormattable n => n.ToString(null, CultureInfo.InvariantCulture),
        _ => v.ToString() ?? "",
    };

    /// <summary>Une matrice carrée de nombres positifs, mise à plat.</summary>
    internal static double[] MatriceCarree(object? v, int taille, string nom, string invalide, int ligne)
    {
        var lignes = ListeOuRien(v);
        if (lignes is null || lignes.Count != taille) throw Refus($"la matrice « {nom} » doit avoir la même taille que « distances » ({taille} × {taille})", ligne);
        var plat = new double[taille * taille];
        for (int i = 0; i < taille; i++)
        {
            var l = ListeOuRien(lignes[i]);
            if (l is null || l.Count != taille) throw Refus($"la matrice « {nom} » doit être carrée ({taille} × {taille})", ligne);
            for (int j = 0; j < taille; j++)
            {
                double n = OptimContexteHumalis.EnNombre(l[j]);
                if (!double.IsFinite(n) || n < 0.0) throw Refus($"{invalide} dans « {nom} »", ligne);
                plat[i * taille + j] = n;
            }
        }
        return plat;
    }
}

public sealed class OptimContexteHumalis
{
    internal sealed record DecisionOptim(string Nom, string Champ, int Sorte, List<object?>? Liste1, List<object?>? Liste2, int Debut);

    internal readonly bool EstCpSat;
    internal readonly string Sens;
    internal readonly int Ligne;
    internal readonly List<VariableOptim> Variables = new();
    internal readonly List<ContrainteOptim> Contraintes = new();
    internal readonly List<Dictionary<string, object?>> ContraintesCp = new();
    internal readonly List<DecisionOptim> Decisions = new();
    internal double ConstanteObjectif;
    internal Dictionary<string, object?>? ObjectifCp;
    private readonly Dictionary<string, DecisionOptim> parNom = new();

    public OptimContexteHumalis(string sens, string moteur, int ligne)
    {
        Sens = sens;
        EstCpSat = moteur == "cpsat";
        Ligne = ligne;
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
        string s when double.TryParse(s, NumberStyles.Float, CultureInfo.InvariantCulture, out var d) => d,
        _ => double.NaN,
    };

    /// <summary>La liste d'une boucle ; ce qui n'est pas une liste est refusé, jamais lu comme une liste vide.</summary>
    public static List<object?> EnListe(object? v) =>
        OutilsOptim.ListeOuRien(v) ?? throw new InvalidOperationException("l'optimisation attend une liste.");

    public static (int deb, int fin) BornesBoucle(object? debVal, object? finVal, int l)
    {
        double d = Math.Truncate(EnNombre(debVal));
        double f = Math.Truncate(EnNombre(finVal));
        if (double.IsNaN(d) || double.IsNaN(f)) return (1, 0);
        if (!double.IsFinite(d) || !double.IsFinite(f) || d < -10_000_000.0 || f > 10_000_000.0)
            throw OutilsOptim.Refus("les bornes de boucle dans « optimiser : » doivent être finies et raisonnables", l);
        return ((int)d, (int)f);
    }

    private void VerifierPlafond(int enPlus, int l)
    {
        if ((long)Variables.Count + enPlus > OutilsOptim.MaxVars)
            throw OutilsOptim.Refus($"le modèle dépasse le plafond de {OutilsOptim.MaxVars} variables autorisé", l);
    }

    private void AjouterVariable(string nom, int sorte, double? min, double? max, int l)
    {
        VerifierPlafond(1, l);
        double? lb = min, ub = max;
        if (sorte == 2) { lb = 0.0; ub = 1.0; }
        if ((lb is { } b0 && !double.IsFinite(b0)) || (ub is { } h0 && !double.IsFinite(h0)))
            throw OutilsOptim.Refus($"borne invalide pour la décision « {nom} »", l);
        if (EstCpSat)
        {
            if (lb is null || ub is null)
                throw OutilsOptim.Refus($"la décision « {nom} » doit avoir une borne basse et une borne haute pour une résolution combinatoire", l);
            lb = Math.Ceiling(lb.Value - 1e-9);
            ub = Math.Floor(ub.Value + 1e-9);
        }
        if (lb is { } b && ub is { } h && b > h)
            throw OutilsOptim.Refus(string.Create(CultureInfo.InvariantCulture, $"les bornes de la décision « {nom} » sont inversées ({b} > {h})"), l);
        Variables.Add(new VariableOptim { Basse = lb, Haute = ub, Sorte = sorte });
    }

    /// <summary>« choisir … » : une variable, une par élément d'une liste, ou une par paire d'éléments de deux listes.</summary>
    public void Declarer(string nom, string champ, string sorte, int arite, object? liste1, object? liste2, Func<object?, object?, double>? borneMin, Func<object?, object?, double>? borneMax, int l)
    {
        int code = sorte == "booleen" ? 2 : (sorte == "entier" ? 1 : 0);
        List<object?>? l1 = null, l2 = null;
        if (arite >= 1) l1 = OutilsOptim.ListeOuRien(liste1) ?? throw OutilsOptim.Refus($"« choisir {nom} » attend {(arite == 1 ? "une liste" : "deux listes")}", l);
        if (arite == 2) l2 = OutilsOptim.ListeOuRien(liste2) ?? throw OutilsOptim.Refus($"« choisir {nom} » attend deux listes", l);
        if ((long)(l1?.Count ?? 1) * (l2?.Count ?? 1) > OutilsOptim.MaxVars) VerifierPlafond(OutilsOptim.MaxVars + 1, l);
        VerifierPlafond((l1?.Count ?? 1) * (l2?.Count ?? 1), l);
        var d = new DecisionOptim(nom, champ, code, l1, l2, Variables.Count);
        for (int i = 0; i < (l1?.Count ?? 1); i++)
            for (int j = 0; j < (l2?.Count ?? 1); j++)
                AjouterVariable(nom, code, borneMin?.Invoke(l1?[i], l2?[j]), borneMax?.Invoke(l1?[i], l2?[j]), l);
        Decisions.Add(d);
        parNom[nom] = d;
    }

    private static int Indice(List<object?> liste, object? valeur, (List<object?> liste, int rang)? boucle, string nom, int l)
    {
        // Le rang d'une boucle ne vaut que pour la liste qu'elle parcourt, jamais pour une autre.
        if (boucle is { } b && ReferenceEquals(b.liste, liste)) return b.rang;
        int rang = OutilsOptim.Rang(liste, valeur);
        return rang >= 0 ? rang : throw OutilsOptim.Refus($"élément introuvable dans l'index de la décision « {nom} »", l);
    }

    public int Colonne(string nom, object? idx1, (List<object?>, int)? rang1, object? idx2, (List<object?>, int)? rang2, int l)
    {
        if (!parNom.TryGetValue(nom, out var d)) throw OutilsOptim.Refus($"décision inconnue « {nom} »", l);
        if (d.Liste1 is null) return d.Debut;
        int i = Indice(d.Liste1, idx1, rang1, nom, l);
        return d.Liste2 is null ? d.Debut + i : d.Debut + i * d.Liste2.Count + Indice(d.Liste2, idx2, rang2, nom, l);
    }

    public void Terme(Dictionary<int, double> termes, string nom, double coeff, object? idx1, (List<object?>, int)? rang1, object? idx2, (List<object?>, int)? rang2, int l)
    {
        if (coeff == 0.0) return;
        if (!double.IsFinite(coeff)) throw OutilsOptim.Refus("coefficient invalide dans « optimiser : »", l);
        int col = Colonne(nom, idx1, rang1, idx2, rang2, l);
        termes[col] = termes.GetValueOrDefault(col) + coeff;
    }

    private static (int[] indices, double[] valeurs) Trier(Dictionary<int, double> termes)
    {
        var gardes = termes.Where(kv => kv.Value != 0.0).OrderBy(kv => kv.Key).ToArray();
        return (gardes.Select(kv => kv.Key).ToArray(), gardes.Select(kv => kv.Value).ToArray());
    }

    private static long[] Entiers(double[] valeurs, double echelle, int l) => valeurs.Select(v => OutilsOptim.Entier(v * echelle, l)).ToArray();

    public void DefinirObjectif(Dictionary<int, double> termes, double constante)
    {
        if (!double.IsFinite(constante)) throw OutilsOptim.Refus("constante d'objectif invalide dans « optimiser : »", Ligne);
        ConstanteObjectif = constante;
        foreach (var (col, coeff) in termes) Variables[col].Cout = coeff;
        if (!EstCpSat) return;
        var (indices, valeurs) = Trier(termes);
        double ech = OutilsOptim.Echelle(valeurs.Append(constante));
        ObjectifCp = new Dictionary<string, object?>
        {
            ["sens"] = Sens, ["indices"] = indices, ["coeffs"] = Entiers(valeurs, ech, Ligne), ["constante"] = OutilsOptim.Entier(constante * ech, Ligne), ["echelle"] = ech,
        };
    }

    private void VerifierPlafondContraintes(int l)
    {
        if (Contraintes.Count + ContraintesCp.Count >= OutilsOptim.MaxRows)
            throw OutilsOptim.Refus($"le modèle dépasse le plafond de {OutilsOptim.MaxRows} contraintes autorisé", l);
    }

    public void AjouterContrainte(Dictionary<int, double> termes, string operateur, double rhs, int l)
    {
        VerifierPlafondContraintes(l);
        if (!double.IsFinite(rhs)) throw OutilsOptim.Refus("constante invalide dans une contrainte", l);
        var (indices, valeurs) = Trier(termes);
        if (!EstCpSat)
        {
            Contraintes.Add(new ContrainteOptim(indices, valeurs, operateur == "<=" ? null : rhs, operateur == ">=" ? null : rhs));
            return;
        }
        double ech = OutilsOptim.Echelle(valeurs.Append(rhs));
        long r = OutilsOptim.Entier(rhs * ech, l);
        ContraintesCp.Add(new Dictionary<string, object?>
        {
            ["genre"] = "lineaire", ["indices"] = indices, ["coeffs"] = Entiers(valeurs, ech, l), ["basse"] = operateur == "<=" ? null : r, ["haute"] = operateur == ">=" ? null : r,
        });
    }

    public Dictionary<string, object?> Comparaison(Dictionary<int, double> termes, string op, double rhs, int l)
    {
        if (!double.IsFinite(rhs)) throw OutilsOptim.Refus("constante invalide dans une condition", l);
        var (indices, valeurs) = Trier(termes);
        double ech = OutilsOptim.Echelle(valeurs.Append(rhs));
        return new Dictionary<string, object?> { ["genre"] = "comparaison", ["indices"] = indices, ["coeffs"] = Entiers(valeurs, ech, l), ["rhs"] = OutilsOptim.Entier(rhs * ech, l), ["op"] = op };
    }

    public Dictionary<string, object?> ExpressionAffine(Dictionary<int, double> termes, double constante, int l)
    {
        if (!double.IsFinite(constante)) throw OutilsOptim.Refus("constante invalide dans « optimiser : »", l);
        var (indices, valeurs) = Trier(termes);
        double ech = OutilsOptim.Echelle(valeurs.Append(constante));
        return new Dictionary<string, object?> { ["indices"] = indices, ["coeffs"] = Entiers(valeurs, ech, l), ["constante"] = OutilsOptim.Entier(constante * ech, l) };
    }

    public void TousDifferents(List<Dictionary<string, object?>> expressions, int l)
    {
        VerifierPlafondContraintes(l);
        ContraintesCp.Add(new Dictionary<string, object?> { ["genre"] = "tousDifferents", ["expressions"] = expressions });
    }

    public void Implication(Dictionary<string, object?> condition, Dictionary<string, object?> consequence, int l)
    {
        VerifierPlafondContraintes(l);
        ContraintesCp.Add(new Dictionary<string, object?> { ["genre"] = "implication", ["condition"] = condition, ["consequence"] = consequence });
    }

    public void Cardinalite(string mode, double seuil, List<Dictionary<string, object?>> elements, int l)
    {
        VerifierPlafondContraintes(l);
        ContraintesCp.Add(OptimHumalis.Cardinalite(mode, seuil, elements, l));
    }
}

/// <summary>Une règle « chaque element de … recoit … » de « affecter … a … : ».</summary>
public sealed record RegleAffecter(object? Liste, string Cote, double? Min, double? Max, int Ligne);

/// <summary>Une condition sur des paires : « paire », « non », « et », « ou ».</summary>
public sealed record ConditionAffecter(string Genre, object? Source, object? Cible, params ConditionAffecter[] Elements);

/// <summary>Une contrainte logique : une implication (condition, conséquence) ou une cardinalité (mode, seuil, éléments).</summary>
public sealed record LogiqueAffecter(string Genre, string Mode, double Seuil, params ConditionAffecter[] Elements);

public static class OptimHumalis
{
    private const ulong TailleMaxFichier = 10UL * 1024UL * 1024UL;

    private static string LireChaineUtf8(IntPtr ptr) => ptr == IntPtr.Zero ? "" : (Marshal.PtrToStringUTF8(ptr) ?? "");

    private static double SansZeroNegatif(double v) => v == 0.0 ? 0.0 : v;

    internal static Dictionary<string, object?> Cardinalite(string mode, double seuil, List<Dictionary<string, object?>> elements, int ligne)
    {
        if (!double.IsFinite(seuil)) throw OutilsOptim.Refus("seuil invalide dans une contrainte de cardinalité", ligne);
        long k = OutilsOptim.Entier(seuil, ligne);
        return new Dictionary<string, object?>
        {
            ["genre"] = "cardinalite", ["elements"] = elements, ["basse"] = mode == "auPlus" ? 0L : k, ["haute"] = mode == "auMoins" ? (long)elements.Count : k,
        };
    }

    // ─── Les deux moteurs ────────────────────────────────────────────────

    private static JsonDocument AppelerOrTools(Dictionary<string, object?> requete)
    {
        IntPtr repPtr = OptimNatifOrTools.ho_ortools_executer_json(JsonSerializer.Serialize(requete));
        if (repPtr == IntPtr.Zero) throw new InvalidOperationException("le moteur OR-Tools n'a renvoyé aucune réponse.");
        try
        {
            var doc = JsonDocument.Parse(LireChaineUtf8(repPtr));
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

    private static double? Nombre(JsonElement objet, string nom) =>
        objet.TryGetProperty(nom, out var e) && e.ValueKind == JsonValueKind.Number ? SansZeroNegatif(e.GetDouble()) : null;

    private static string Statut(JsonElement racine) => racine.GetProperty("statut").GetString() ?? "impossible";

    private static Liste Nombres(JsonElement objet, string nom) =>
        objet.TryGetProperty(nom, out var e) && e.ValueKind == JsonValueKind.Array ? new Liste(e.EnumerateArray().Select(x => (object?)x.GetDouble())) : new Liste();

    private static ReponseOptim ExecuterCpSat(List<VariableOptim> variables, List<Dictionary<string, object?>> contraintes, Dictionary<string, object?>? objectif, double delai, int ligne)
    {
        using var doc = AppelerOrTools(new Dictionary<string, object?>
        {
            ["genre"] = "cpsat",
            ["variables"] = variables.Select(v => new Dictionary<string, object?>
            {
                ["basse"] = OutilsOptim.Entier(v.Basse!.Value, ligne), ["haute"] = OutilsOptim.Entier(v.Haute!.Value, ligne), ["booleen"] = v.Sorte == 2,
            }).ToArray(),
            ["contraintes"] = contraintes,
            ["objectif"] = objectif,
            ["delai"] = delai,
            ["deterministe"] = true,
        });
        var r = doc.RootElement;
        double[]? valeurs = r.TryGetProperty("valeurs", out var v) && v.ValueKind == JsonValueKind.Array ? v.EnumerateArray().Select(e => e.GetDouble()).ToArray() : null;
        return new ReponseOptim(Statut(r), Nombre(r, "objectif"), Nombre(r, "ecart") ?? 0.0, Nombre(r, "duree") ?? 0.0, valeurs);
    }

    private static ReponseOptim LireResultatHighs(IntPtr res, bool aObjectif, List<VariableOptim>? variables)
    {
        int st = OptimNatifHighs.ho_res_statut(res);
        if (st == 5) throw new InvalidOperationException(LireChaineUtf8(OptimNatifHighs.ho_res_erreur(res)));
        double[]? valeurs = null;
        string[]? noms = null;
        if (OptimNatifHighs.ho_res_a_solution(res) != 0)
        {
            valeurs = new double[OptimNatifHighs.ho_res_nb_variables(res)];
            if (variables is null) noms = new string[valeurs.Length];
            for (int i = 0; i < valeurs.Length; i++)
            {
                double v = OptimNatifHighs.ho_res_valeur(res, i);
                valeurs[i] = SansZeroNegatif(variables is not null && variables[i].Sorte != 0 ? OutilsOptim.Arrondir(v) : v);
                if (noms is null) continue;
                string nom = LireChaineUtf8(OptimNatifHighs.ho_res_nom(res, i));
                noms[i] = nom.Length > 0 ? nom : $"x{i + 1}";
            }
        }
        double? objectif = aObjectif && OptimNatifHighs.ho_res_a_objectif(res) != 0 ? SansZeroNegatif(OptimNatifHighs.ho_res_objectif(res)) : null;
        return new ReponseOptim(LireChaineUtf8(OptimNatifHighs.ho_libelle_statut(st)), objectif, OptimNatifHighs.ho_res_ecart(res), OptimNatifHighs.ho_res_duree(res), valeurs, noms);
    }

    private static ReponseOptim ExecuterHighs(string sens, double constante, List<VariableOptim> variables, List<ContrainteOptim> contraintes, double delai)
    {
        IntPtr m = OptimNatifHighs.ho_creer();
        if (m == IntPtr.Zero) throw new InvalidOperationException("impossible d'initialiser HiGHS.");
        try
        {
            OptimNatifHighs.ho_objectif(m, sens == "maximiser" ? -1 : (sens == "minimiser" ? 1 : 0), constante);
            foreach (var v in variables)
                if (OptimNatifHighs.ho_ajouter_variable(m, v.Basse ?? double.NegativeInfinity, v.Haute ?? double.PositiveInfinity, v.Cout, v.Sorte) < 0)
                    throw new InvalidOperationException("variable invalide ou plafond dépassé dans HiGHS.");
            foreach (var c in contraintes)
                if (OptimNatifHighs.ho_ajouter_contrainte(m, c.Indices.Length, c.Indices, c.Valeurs, c.Basse ?? double.NegativeInfinity, c.Haute ?? double.PositiveInfinity) != 0)
                    throw new InvalidOperationException("contrainte invalide ou plafond dépassé dans HiGHS.");
            IntPtr res = OptimNatifHighs.ho_resoudre_ptr(m, delai, 1);
            if (res == IntPtr.Zero) throw new InvalidOperationException("échec mémoire lors de la résolution HiGHS.");
            try { return LireResultatHighs(res, sens != "aucun", variables); }
            finally { OptimNatifHighs.ho_res_detruire(res); }
        }
        finally
        {
            OptimNatifHighs.ho_detruire(m);
        }
    }

    private static Fiche EnFiche(ReponseOptim rep, Fiche solution) => new()
    {
        ["statut"] = rep.Statut, ["objectif"] = rep.Objectif, ["ecart"] = rep.Ecart, ["duree"] = rep.Duree, ["solution"] = solution,
    };

    // ─── optimiser : ─────────────────────────────────────────────────────

    public static async Task<object?> OptimiserAsync(string sens, string moteur, double delai, int ligne, Action<OptimContexteHumalis> construire)
    {
        double d = OutilsOptim.Delai(delai, ligne);
        var ctx = new OptimContexteHumalis(sens, moteur, ligne);
        construire(ctx);
        var rep = await Task.Run(() => ctx.EstCpSat
            ? ExecuterCpSat(ctx.Variables, ctx.ContraintesCp, ctx.ObjectifCp, d, ligne)
            : ExecuterHighs(sens, ctx.ConstanteObjectif, ctx.Variables, ctx.Contraintes, d));
        var solution = new Fiche();
        foreach (var dec in ctx.Decisions)
        {
            object? Lire(int k) => dec.Sorte == 2 ? rep.Valeurs![dec.Debut + k] >= 0.5 : rep.Valeurs![dec.Debut + k];
            object? valeur;
            if (rep.Valeurs is null) valeur = dec.Liste1 is null ? null : new Liste();
            else if (dec.Liste1 is null) valeur = Lire(0);
            else if (dec.Liste2 is null) valeur = new Liste(Enumerable.Range(0, dec.Liste1.Count).Select(Lire));
            else valeur = new Liste(Enumerable.Range(0, dec.Liste1.Count).Select(i => (object?)new Liste(Enumerable.Range(0, dec.Liste2.Count).Select(j => Lire(i * dec.Liste2.Count + j)))));
            solution[dec.Champ] = valeur;
            solution[dec.Nom] = valeur;
        }
        return EnFiche(rep, solution);
    }

    private static bool EstNomPeripheriqueWindows(string segment)
    {
        var sansEspace = segment.TrimEnd(' ', '.');
        var point = sansEspace.IndexOf('.');
        var baseNom = (point >= 0 ? sansEspace[..point] : sansEspace).ToUpperInvariant();
        return baseNom is "CON" or "PRN" or "AUX" or "NUL" or "CLOCK$"
            || (baseNom.Length == 4 && (baseNom.StartsWith("COM", StringComparison.Ordinal) || baseNom.StartsWith("LPT", StringComparison.Ordinal)) && char.IsAsciiDigit(baseNom[3]) && baseNom[3] != '0');
    }

    private static void VerifierCheminModele(string chemin, int ligne)
    {
        if (string.IsNullOrEmpty(chemin) || chemin.Contains('\0') || chemin.Contains(':') || chemin[0] is '/' or '\\')
            throw OutilsOptim.Refus("« resoudre fichier modele » n'accepte qu'un chemin relatif au projet sans « .. »", ligne);
        if (chemin.Contains("://", StringComparison.Ordinal))
            throw OutilsOptim.Refus("« resoudre fichier modele » n'accepte pas d'adresse URL", ligne);
        foreach (var seg in chemin.Split('/', '\\'))
        {
            if (seg == "..")
                throw OutilsOptim.Refus("« resoudre fichier modele » n'accepte qu'un chemin relatif au projet sans « .. »", ligne);
            if (seg.Length > 0 && seg != "." && (seg[^1] == ' ' || seg[^1] == '.'))
                throw OutilsOptim.Refus("« resoudre fichier modele » refuse un segment terminé par un espace ou un point", ligne);
            if (EstNomPeripheriqueWindows(seg))
                throw OutilsOptim.Refus($"« resoudre fichier modele » refuse le nom de périphérique Windows « {seg} »", ligne);
        }
        if (!chemin.EndsWith(".lp", StringComparison.OrdinalIgnoreCase) && !chemin.EndsWith(".mps", StringComparison.OrdinalIgnoreCase))
            throw OutilsOptim.Refus("« resoudre fichier modele » n'accepte que les fichiers .lp ou .mps", ligne);
        var racine = Path.GetFullPath(Directory.GetCurrentDirectory());
        var cible = Path.GetFullPath(Path.Combine(racine, chemin));
        var prefixe = racine.EndsWith(Path.DirectorySeparatorChar) ? racine : racine + Path.DirectorySeparatorChar;
        if (!cible.StartsWith(prefixe, StringComparison.OrdinalIgnoreCase))
            throw OutilsOptim.Refus("« resoudre fichier modele » ne peut pas sortir du projet", ligne);
        var courant = racine;
        foreach (var seg in chemin.Split('/', '\\'))
        {
            if (string.IsNullOrEmpty(seg) || seg == ".") continue;
            courant = Path.Combine(courant, seg);
            if ((File.Exists(courant) || Directory.Exists(courant)) && (File.GetAttributes(courant) & FileAttributes.ReparsePoint) != 0)
                throw OutilsOptim.Refus("« resoudre fichier modele » refuse les liens symboliques", ligne);
        }
        if (File.Exists(cible) && (ulong)new FileInfo(cible).Length > TailleMaxFichier)
            throw OutilsOptim.Refus($"« resoudre fichier modele » : fichier trop volumineux (> {TailleMaxFichier / (1024 * 1024)} Mo)", ligne);
    }

    public static async Task<object?> ResoudreFichierModeleAsync(string chemin, double delai, int ligne)
    {
        VerifierCheminModele(chemin, ligne);
        double d = OutilsOptim.Delai(delai, ligne);
        var rep = await Task.Run(() =>
        {
            IntPtr res = OptimNatifHighs.ho_resoudre_fichier_modele_ptr(chemin, d, new UIntPtr(TailleMaxFichier), 1);
            if (res == IntPtr.Zero) throw new InvalidOperationException("échec mémoire lors de la lecture du fichier modèle.");
            try { return LireResultatHighs(res, true, null); }
            finally { OptimNatifHighs.ho_res_detruire(res); }
        });
        var solution = new Fiche();
        if (rep.Valeurs is not null) for (int i = 0; i < rep.Valeurs.Length; i++) solution[rep.Noms![i]] = rep.Valeurs[i];
        return EnFiche(rep, solution);
    }

    // ─── planifier tournees : ────────────────────────────────────────────

    public static async Task<object?> PlanifierTourneesAsync(
        double depot, object? arrets, double nbVehicules, double? capaciteUniforme, object? capacitesListe, object? distances, object? durees,
        (string cle, string brut)? demande, (string cle, string brut)? fenetreDebut, (string cle, string brut)? fenetreFin,
        double dureeService, bool sansRetour, double coutFixe, double delai, int ligne)
    {
        double limite = OutilsOptim.Delai(delai, ligne);
        var lignes = OutilsOptim.ListeOuRien(distances);
        if (lignes is null || lignes.Count == 0) throw OutilsOptim.Refus("« distances » doit être une matrice carrée non vide", ligne);
        int n = lignes.Count;
        if (n > OutilsOptim.MaxArrets) throw OutilsOptim.Refus($"la tournée dépasse le plafond de {OutilsOptim.MaxArrets} arrêts autorisé", ligne);
        var dist = OutilsOptim.MatriceCarree(distances, n, "distances", "distance invalide", ligne);
        var dur = durees is null ? null : OutilsOptim.MatriceCarree(durees, n, "durees", "durée invalide", ligne);

        double depotLu = Math.Truncate(depot) - 1.0;
        if (!double.IsFinite(depotLu) || depotLu < 0.0 || depotLu >= n) throw OutilsOptim.Refus($"l'indice de « depot » doit être compris entre 1 et {n}", ligne);
        int depot0 = (int)depotLu;

        int vehicules;
        long[]? capacites = null;
        if (capacitesListe is not null)
        {
            var caps = OutilsOptim.ListeOuRien(capacitesListe);
            if (caps is null || caps.Count == 0) throw OutilsOptim.Refus("« vehicules avec capacites » attend une liste non vide de capacités", ligne);
            if (caps.Count > OutilsOptim.MaxArrets) throw OutilsOptim.Refus("le nombre de véhicules dépasse le plafond autorisé", ligne);
            vehicules = caps.Count;
            capacites = caps.Select(c => OptimContexteHumalis.EnNombre(c) is var v && double.IsFinite(v) && v >= 0.0
                ? OutilsOptim.Entier(v, ligne) : throw OutilsOptim.Refus("capacité invalide dans « vehicules avec capacites »", ligne)).ToArray();
        }
        else
        {
            double nb = Math.Truncate(nbVehicules);
            if (!double.IsFinite(nb) || nb < 1.0) throw OutilsOptim.Refus("le nombre de véhicules doit être au moins 1", ligne);
            if (nb > OutilsOptim.MaxArrets) throw OutilsOptim.Refus("le nombre de véhicules dépasse le plafond autorisé", ligne);
            vehicules = (int)nb;
            if (capaciteUniforme is { } cap)
            {
                if (!double.IsFinite(cap) || cap < 0.0) throw OutilsOptim.Refus("capacité de véhicule invalide", ligne);
                capacites = Enumerable.Repeat(OutilsOptim.Entier(cap, ligne), vehicules).ToArray();
            }
        }

        // La liste « arrets » décrit tous les points, ou tous sauf le dépôt.
        var fiches = new object?[n];
        if (arrets is not null)
        {
            var lus = OutilsOptim.ListeOuRien(arrets) ?? throw OutilsOptim.Refus("« arrets » attend une liste", ligne);
            if (lus.Count != n && lus.Count != n - 1)
                throw OutilsOptim.Refus($"le nombre d'arrêts ({lus.Count}) ne correspond pas à la matrice « distances » ({n} × {n})", ligne);
            for (int i = 0, k = 0; i < n; i++) if (lus.Count == n || i != depot0) fiches[i] = lus[k++];
        }
        string Libelle(int i) =>
            OutilsOptim.Champ(fiches[i], "nom", null) is string { Length: > 0 } nom ? nom
            : fiches[i] is string { Length: > 0 } s ? s
            : i == depot0 ? "Dépôt" : $"Arrêt {i + 1}";

        double Lu(int i, (string cle, string brut) champ, string invalide, bool positif)
        {
            double v = OptimContexteHumalis.EnNombre(OutilsOptim.Champ(fiches[i], champ.cle, champ.brut));
            return double.IsFinite(v) && (!positif || v >= 0.0) ? v : throw OutilsOptim.Refus($"{invalide} sur l'arrêt {i + 1}", ligne);
        }
        long[]? demandes = null;
        if (demande is { } dem)
        {
            demandes = new long[n];
            for (int i = 0; i < n; i++) if (i != depot0) demandes[i] = OutilsOptim.Entier(Lu(i, dem, "demande invalide", true), ligne);
        }
        double[]? debuts = null, fins = null;
        if (fenetreDebut is { } fd && fenetreFin is { } ff)
        {
            debuts = new double[n];
            fins = new double[n];
            for (int i = 0; i < n; i++)
            {
                if (fiches[i] is null && i == depot0) continue;
                debuts[i] = Lu(i, fd, "fenêtre horaire invalide", false);
                fins[i] = Lu(i, ff, "fenêtre horaire invalide", false);
            }
        }

        double echDist = OutilsOptim.Echelle(dist.Append(coutFixe));
        double echDur = OutilsOptim.Echelle((dur ?? dist).Append(dureeService).Concat(debuts ?? Array.Empty<double>()).Concat(fins ?? Array.Empty<double>()));
        long[] EnEntiers(double[] v, double echelle) => v.Select(x => OutilsOptim.Entier(x * echelle, ligne)).ToArray();
        var req = new Dictionary<string, object?>
        {
            ["genre"] = "tournees",
            ["nbNoeuds"] = n,
            ["depot"] = depot0,
            ["nbVehicules"] = vehicules,
            ["distances"] = EnEntiers(dist, echDist),
            ["echelleDistance"] = echDist,
            ["echelleDuree"] = echDur,
            ["dureeService"] = OutilsOptim.Entier(dureeService * echDur, ligne),
            ["sansRetour"] = sansRetour,
            ["coutFixe"] = OutilsOptim.Entier(coutFixe * echDist, ligne),
            ["delai"] = limite,
            ["deterministe"] = true,
        };
        if (dur is not null || echDur != echDist) req["durees"] = EnEntiers(dur ?? dist, echDur);
        if (demandes is not null && capacites is not null) { req["demandes"] = demandes; req["capacites"] = capacites; }
        if (debuts is not null && fins is not null) { req["fenetresDebut"] = EnEntiers(debuts, echDur); req["fenetresFin"] = EnEntiers(fins, echDur); }

        return await Task.Run<object?>(() =>
        {
            using var doc = AppelerOrTools(req);
            var r = doc.RootElement;
            var tournees = new Liste();
            if (r.TryGetProperty("tournees", out var lues) && lues.ValueKind == JsonValueKind.Array)
            {
                foreach (var t in lues.EnumerateArray())
                {
                    var indices = t.GetProperty("indices").EnumerateArray().Select(e => e.GetInt32()).ToArray();
                    if (indices.All(i => i == depot0)) continue;
                    tournees.Add(new Fiche
                    {
                        ["vehicule"] = Nombre(t, "vehicule"),
                        ["etapes"] = new Liste(indices.Select(i => (object?)Libelle(i))),
                        ["indices"] = new Liste(indices.Select(i => (object?)(i + 1.0))),
                        ["distance"] = Nombre(t, "distance"),
                        ["charge"] = Nombre(t, "charge"),
                        ["horaires"] = Nombres(t, "horaires"),
                    });
                }
            }
            double total = Nombre(r, "distance_totale") ?? 0.0;
            return new Fiche { ["statut"] = Statut(r), ["distanceTotale"] = total, ["distance_totale"] = total, ["duree"] = Nombre(r, "duree") ?? 0.0, ["tournees"] = tournees };
        });
    }

    // ─── planifier emploi du temps : ─────────────────────────────────────

    public static async Task<object?> PlanifierEmploiDuTempsAsync(
        object? taches, (string cle, string brut) champDuree, (string cle, string brut)? champRessource, (string cle, string brut)? champDebutTot, (string cle, string brut)? champFinTard,
        double horizonLu, (object? avant, object? apres)[] ordres, object?[] ordresListes, (object? ressource, double debut, double fin)[] indispos, string objectif, double delai, int ligne)
    {
        double limite = OutilsOptim.Delai(delai, ligne);
        var lues = OutilsOptim.ListeOuRien(taches) ?? throw OutilsOptim.Refus("« taches » attend une liste", ligne);
        double h = OutilsOptim.Arrondir(horizonLu);
        if (!double.IsFinite(h) || h <= 0.0) throw OutilsOptim.Refus("l'horizon de « planifier emploi du temps : » doit être strictement positif", ligne);
        long horizon = OutilsOptim.Entier(h, ligne);
        int n = lues.Count;
        if (n > OutilsOptim.MaxTaches) throw OutilsOptim.Refus($"l'emploi du temps dépasse le plafond de {OutilsOptim.MaxTaches} tâches autorisé", ligne);

        var noms = new string[n];
        var parNom = new Dictionary<string, int>(StringComparer.Ordinal);
        var durees = new long[n];
        var rangRessource = new Dictionary<string, int>(StringComparer.Ordinal);
        var nomsRessources = new string[n];
        var ressources = new int[n];
        var debutMin = champDebutTot is null ? null : new long[n];
        var finMax = champFinTard is null ? null : new long[n];
        for (int i = 0; i < n; i++)
        {
            var t = lues[i];
            string nom = OutilsOptim.Champ(t, "nom", null) is string { Length: > 0 } s ? s : $"Tâche {i + 1}";
            noms[i] = nom;
            parNom.TryAdd(nom, i);
            double d = OutilsOptim.Arrondir(OptimContexteHumalis.EnNombre(OutilsOptim.Champ(t, champDuree.cle, champDuree.brut)));
            if (!double.IsFinite(d) || d < 0.0) throw OutilsOptim.Refus($"durée invalide pour la tâche « {nom} »", ligne);
            durees[i] = OutilsOptim.Entier(d, ligne);
            nomsRessources[i] = "";
            ressources[i] = -1;
            if (champRessource is { } cr && OutilsOptim.Champ(t, cr.cle, cr.brut) is { } res && OutilsOptim.Libelle(res) is { Length: > 0 } rNom)
            {
                nomsRessources[i] = rNom;
                if (!rangRessource.TryGetValue(rNom, out int rang)) rangRessource[rNom] = rang = rangRessource.Count;
                ressources[i] = rang;
            }
            long Borne((string cle, string brut) champ, long defaut, string quoi)
            {
                if (OutilsOptim.Champ(t, champ.cle, champ.brut) is not { } lu) return defaut;
                double v = OptimContexteHumalis.EnNombre(lu);
                return double.IsFinite(v) ? OutilsOptim.Entier(v, ligne) : throw OutilsOptim.Refus($"{quoi} invalide pour « {nom} »", ligne);
            }
            if (debutMin is not null) debutMin[i] = Borne(champDebutTot!.Value, 0L, "début au plus tôt");
            if (finMax is not null) finMax[i] = Borne(champFinTard!.Value, horizon, "fin au plus tard");
        }

        int Trouver(object? reference)
        {
            if (reference is string s && parNom.TryGetValue(s, out int i)) return i;
            if (reference is not null && OutilsOptim.EstNombre(reference) && OptimContexteHumalis.EnNombre(reference) is var k && Math.Floor(k) == k && k >= 1.0 && k <= n) return (int)k - 1;
            int rang = OutilsOptim.Rang(lues, reference);
            return rang >= 0 ? rang : throw OutilsOptim.Refus($"tâche inconnue « {OutilsOptim.Libelle(reference)} » dans « ordre … avant … »", ligne);
        }
        var paires = ordres.Select(o => (avant: Trouver(o.avant), apres: Trouver(o.apres))).ToList();
        foreach (var l in ordresListes)
        {
            foreach (var paire in OutilsOptim.ListeOuRien(l) ?? throw OutilsOptim.Refus("« ordres » attend une liste de paires", ligne))
            {
                if (OutilsOptim.ListeOuRien(paire) is { Count: 2 } deux) paires.Add((Trouver(deux[0]), Trouver(deux[1])));
                else if (paire is IDictionary<string, object?> f && f.ContainsKey("avant") && f.ContainsKey("apres")) paires.Add((Trouver(f["avant"]), Trouver(f["apres"])));
                else throw OutilsOptim.Refus("chaque élément de « ordres » doit être une paire [avant, apres]", ligne);
            }
        }

        // Un cycle (« a avant b », « b avant a ») n'a pas de solution : on retire tour à tour les tâches sans précédent.
        var precedents = new int[n];
        var suivants = new List<int>[n];
        for (int i = 0; i < n; i++) suivants[i] = new List<int>();
        foreach (var (avant, apres) in paires) { precedents[apres]++; suivants[avant].Add(apres); }
        var libres = new Queue<int>(Enumerable.Range(0, n).Where(i => precedents[i] == 0));
        int retirees = 0;
        for (; libres.Count > 0; retirees++)
            foreach (int s in suivants[libres.Dequeue()]) if (--precedents[s] == 0) libres.Enqueue(s);
        if (retirees < n) throw OutilsOptim.Refus("cycle de précédences détecté dans « planifier emploi du temps : »", ligne);

        var plages = new List<object?>();
        foreach (var (ressource, debut, fin) in indispos)
        {
            string rNom = ressource is null ? "" : OutilsOptim.Libelle(ressource);
            if (!rangRessource.TryGetValue(rNom, out int rang)) continue;
            double deb = OutilsOptim.Arrondir(debut), f = OutilsOptim.Arrondir(fin);
            if (!double.IsFinite(deb) || !double.IsFinite(f) || deb > f) throw OutilsOptim.Refus($"plage d'indisponibilité invalide pour « {rNom} »", ligne);
            plages.Add(new Dictionary<string, object?> { ["ressource"] = rang, ["debut"] = OutilsOptim.Entier(deb, ligne), ["fin"] = OutilsOptim.Entier(f, ligne) });
        }

        var req = new Dictionary<string, object?>
        {
            ["genre"] = "edt",
            ["nbTaches"] = n,
            ["horizon"] = horizon,
            ["nbRessources"] = rangRessource.Count,
            ["durees"] = durees,
            ["ressources"] = ressources,
            ["ordres"] = paires.Select(p => new Dictionary<string, object?> { ["avant"] = p.avant, ["apres"] = p.apres }).ToArray(),
            ["indispos"] = plages,
            ["objectif"] = objectif,
            ["delai"] = limite,
            ["deterministe"] = true,
        };
        if (debutMin is not null) req["debutMin"] = debutMin;
        if (finMax is not null) req["finMax"] = finMax;

        return await Task.Run<object?>(() =>
        {
            using var doc = AppelerOrTools(req);
            var r = doc.RootElement;
            var debuts = Nombres(r, "debuts");
            var fins = Nombres(r, "fins");
            var etapes = new Liste();
            if (debuts.Count == n && fins.Count == n)
                foreach (int i in Enumerable.Range(0, n).OrderBy(i => (double)debuts[i]!).ThenBy(i => (double)fins[i]!))
                    etapes.Add(new Fiche { ["nom"] = noms[i], ["ressource"] = nomsRessources[i], ["debut"] = debuts[i], ["fin"] = fins[i] });
            double total = Nombre(r, "duree_totale") ?? 0.0;
            return new Fiche { ["statut"] = Statut(r), ["dureeTotale"] = total, ["duree_totale"] = total, ["duree"] = Nombre(r, "duree") ?? 0.0, ["etapes"] = etapes };
        });
    }

    // ─── affecter … a … : ────────────────────────────────────────────────

    public static async Task<object?> AffecterAsync(
        string moteur, object? sources, object? cibles, object? cout, RegleAffecter[] regles, (object? source, object? cible)[] interdits, (object? source, object? cible)[] obliges,
        LogiqueAffecter[] logiques, string? objectif, double delai, int ligne)
    {
        double limite = OutilsOptim.Delai(delai, ligne);
        var srcs = OutilsOptim.ListeOuRien(sources);
        var cibs = OutilsOptim.ListeOuRien(cibles);
        if (srcs is null || cibs is null) throw OutilsOptim.Refus("« affecter … a … : » attend deux listes", ligne);
        int ns = srcs.Count, nc = cibs.Count;
        if ((long)ns * nc > OutilsOptim.MaxVars) throw OutilsOptim.Refus($"l'affectation dépasse le plafond de {OutilsOptim.MaxVars} variables autorisé", ligne);

        var couts = new double[ns * nc];
        if (cout is not null)
        {
            var refus = OutilsOptim.Refus($"la matrice « cout » doit avoir {ns} lignes et {nc} colonnes", ligne);
            var lignes = OutilsOptim.ListeOuRien(cout);
            if (lignes is null || lignes.Count != ns) throw refus;
            for (int i = 0; i < ns; i++)
            {
                var l = OutilsOptim.ListeOuRien(lignes[i]);
                if (l is null || l.Count != nc) throw refus;
                for (int j = 0; j < nc; j++)
                {
                    double v = OptimContexteHumalis.EnNombre(l[j]);
                    if (!double.IsFinite(v)) throw OutilsOptim.Refus("coût invalide dans la matrice « cout »", ligne);
                    couts[i * nc + j] = v;
                }
            }
        }

        int Case(object? source, object? cible)
        {
            int i = OutilsOptim.Rang(srcs, source), j = OutilsOptim.Rang(cibs, cible);
            if (i < 0) throw OutilsOptim.Refus($"élément « {OutilsOptim.Libelle(source)} » introuvable dans la liste des sources", ligne);
            if (j < 0) throw OutilsOptim.Refus($"élément « {OutilsOptim.Libelle(cible)} » introuvable dans la liste des cibles", ligne);
            return i * nc + j;
        }
        // Bornées à 0 ou 1 une par une : une paire interdite reste à 0, une paire obligée à 1.
        var variables = couts.Select(c => new VariableOptim { Basse = 0.0, Haute = 1.0, Cout = c, Sorte = 2 }).ToList();
        foreach (var (s, c) in interdits) variables[Case(s, c)].Haute = 0.0;
        foreach (var (s, c) in obliges) variables[Case(s, c)].Basse = 1.0;
        Fiche Resultat(string statut, double? total, double duree, Liste affectations) => new()
        {
            ["statut"] = statut, ["coutTotal"] = total, ["cout_total"] = total, ["objectif"] = total, ["duree"] = duree, ["affectations"] = affectations,
        };
        if (variables.Any(v => v.Basse > v.Haute)) return Resultat("impossible", null, 0.0, new Liste());

        var contraintes = new List<ContrainteOptim>();
        foreach (var regle in regles)
        {
            bool parSource = regle.Cote switch
            {
                "sources" => true,
                "cibles" => false,
                _ when ReferenceEquals(regle.Liste, sources) => true,
                _ when ReferenceEquals(regle.Liste, cibles) => false,
                _ when OutilsOptim.Egaux(regle.Liste, srcs) => true,
                _ when OutilsOptim.Egaux(regle.Liste, cibs) => false,
                _ => throw OutilsOptim.Refus("la liste de « chaque element de … recoit » doit être l'une des deux listes de « affecter … a … : »", regle.Ligne),
            };
            double? Entiere(double? v) => v is { } x ? OutilsOptim.Entier(x, regle.Ligne) : null;
            double? min = Entiere(regle.Min), max = Entiere(regle.Max);
            for (int a = 0; a < (parSource ? ns : nc); a++)
            {
                if (contraintes.Count >= OutilsOptim.MaxRows) throw OutilsOptim.Refus($"l'affectation dépasse le plafond de {OutilsOptim.MaxRows} contraintes autorisé", regle.Ligne);
                var indices = parSource ? Enumerable.Range(0, nc).Select(j => a * nc + j).ToArray() : Enumerable.Range(0, ns).Select(i => i * nc + a).ToArray();
                contraintes.Add(new ContrainteOptim(indices, Enumerable.Repeat(1.0, indices.Length).ToArray(), min, max));
            }
        }

        Func<ReponseOptim> resoudre;
        if (moteur == "cpsat")
        {
            Dictionary<string, object?> Traduire(ConditionAffecter c) => c.Genre switch
            {
                "paire" => new() { ["genre"] = "varBool", ["var"] = Case(c.Source, c.Cible) },
                "non" => new() { ["genre"] = "non", ["valeur"] = Traduire(c.Elements[0]) },
                _ => new() { ["genre"] = c.Genre, ["elements"] = c.Elements.Select(Traduire).ToArray() },
            };
            var cp = contraintes.Select(c => new Dictionary<string, object?>
            {
                ["genre"] = "lineaire", ["indices"] = c.Indices, ["coeffs"] = c.Valeurs.Select(v => (long)v).ToArray(), ["basse"] = (long?)c.Basse, ["haute"] = (long?)c.Haute,
            }).ToList();
            foreach (var l in logiques)
            {
                if (cp.Count >= OutilsOptim.MaxRows) throw OutilsOptim.Refus($"l'affectation dépasse le plafond de {OutilsOptim.MaxRows} contraintes autorisé", ligne);
                cp.Add(l.Genre == "implication"
                    ? new Dictionary<string, object?> { ["genre"] = "implication", ["condition"] = Traduire(l.Elements[0]), ["consequence"] = Traduire(l.Elements[1]) }
                    : Cardinalite(l.Mode, l.Seuil, l.Elements.Select(Traduire).ToList(), ligne));
            }
            Dictionary<string, object?>? obj = null;
            if (objectif is not null)
            {
                double ech = OutilsOptim.Echelle(couts);
                var utiles = Enumerable.Range(0, couts.Length).Where(k => couts[k] != 0.0).ToArray();
                obj = new Dictionary<string, object?>
                {
                    ["sens"] = objectif, ["indices"] = utiles, ["coeffs"] = utiles.Select(k => OutilsOptim.Entier(couts[k] * ech, ligne)).ToArray(), ["constante"] = 0L, ["echelle"] = ech,
                };
            }
            foreach (var v in variables) v.Sorte = 1;
            resoudre = () => ExecuterCpSat(variables, cp, obj, limite, ligne);
        }
        else
        {
            resoudre = () => ExecuterHighs(objectif ?? "aucun", 0.0, variables, contraintes, limite);
        }

        var rep = await Task.Run(resoudre);
        if (rep.Valeurs is null) return Resultat(rep.Statut, null, rep.Duree, new Liste());
        var affectations = new Liste();
        double somme = 0.0;
        for (int i = 0; i < ns; i++)
            for (int j = 0; j < nc; j++)
                if (rep.Valeurs[i * nc + j] >= 0.5)
                {
                    somme += couts[i * nc + j];
                    affectations.Add(new Fiche { ["source"] = srcs[i], ["cible"] = cibs[j], ["cout"] = couts[i * nc + j] });
                }
        return Resultat(rep.Statut, SansZeroNegatif(somme), rep.Duree, affectations);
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
        sousRangs.set(expr.variable, `(${lVar}, ${iVar})`);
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
      return `{ var (${deb}, ${fin}) = OptimContexteHumalis.BornesBoucle(${debCode}, ${finCode}, ${expr.ligne}); for (int ${vCs} = ${deb}; ${vCs} <= ${fin}; ${vCs}++) { ${corps} } }`;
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
      return `new Dictionary<string, object?> { ["genre"] = "constante", ["valeur"] = V.B(${ctx.expr(cond.valeur)}) }`;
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
      sousRangs.set(c.variable, `(${lVar}, ${iVar})`);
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
    return `{ var (${deb}, ${fin}) = OptimContexteHumalis.BornesBoucle(${debCode}, ${finCode}, ${c.ligne}); for (int ${vCs} = ${deb}; ${vCs} <= ${fin}; ${vCs}++) { ${corps} } }`;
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
    return `{ var ${tVar} = new Dictionary<int, double>(); double ${kVar} = 0.0; ${corps} ${arrVar}.Add(_ctx.ExpressionAffine(${tVar}, ${kVar}, ${c.ligne})); }`;
  };
  if (c.elements) {
    return `{ var ${arrVar} = new List<Dictionary<string, object?>>(); ${c.elements.map((e) => emettreExpr(e, rangs)).join(' ')} _ctx.TousDifferents(${arrVar}, ${c.ligne}); }`;
  }
  const vCs = nomCs(c.variable!);
  if (c.liste) {
    const lVar = tmpCs('tdl');
    const iVar = tmpCs('tdi');
    const sousRangs = new Map(rangs);
    sousRangs.set(c.variable!, `(${lVar}, ${iVar})`);
    const corps = ctx.avecLocales([{ nom: c.variable!, code: vCs }], () => emettreExpr(c.corps!, sousRangs));
    return `{ var ${arrVar} = new List<Dictionary<string, object?>>(); var ${lVar} = OptimContexteHumalis.EnListe(${ctx.expr(c.liste)}); for (int ${iVar} = 0; ${iVar} < ${lVar}.Count; ${iVar}++) { object? ${vCs} = ${lVar}[${iVar}]; ${corps} } _ctx.TousDifferents(${arrVar}, ${c.ligne}); }`;
  }
  const deb = tmpCs('tdd');
  const fin = tmpCs('tdf');
  const sousRangs = new Map(rangs);
  sousRangs.delete(c.variable!);
  const corps = ctx.avecLocales([{ nom: c.variable!, code: `(double)${vCs}` }], () => emettreExpr(c.corps!, sousRangs));
  return `{ var ${arrVar} = new List<Dictionary<string, object?>>(); var (${deb}, ${fin}) = OptimContexteHumalis.BornesBoucle(${ctx.expr(c.debut!)}, ${ctx.expr(c.fin!)}, ${c.ligne}); for (int ${vCs} = ${deb}; ${vCs} <= ${fin}; ${vCs}++) { ${corps} } _ctx.TousDifferents(${arrVar}, ${c.ligne}); }`;
}

/** Un nombre, ou `null` quand l'option n'est pas écrite. */
const nombreCs = (v: Valeur | undefined, ctx: ContexteGenOptimCs, defaut = 'null') => (v ? `OptimContexteHumalis.EnNombre(${ctx.expr(v)})` : defaut);
/** Le champ d'une fiche : sa clé de JSON et son nom écrit, ou `null`. */
const champCs = (nom: string | undefined) => (nom ? `(${chaineCs(cleJson(nom))}, ${chaineCs(nom)})` : 'null');
/** Un tableau C# typé, même vide. */
const tableauCs = (type: string, elements: string[]) => `new ${type}[] { ${elements.join(', ')} }`;

export function optimiserCs(v: ValeurOptimRI, ctx: ContexteGenOptimCs): string {
  const lignes: string[] = [];
  for (const d of v.decisions) {
    const l1 = d.index1 ? ctx.expr(d.index1.liste) : 'null';
    const l2 = d.index2 ? ctx.expr(d.index2.liste) : 'null';
    const locales: { nom: string; code: string }[] = [];
    if (d.index1) locales.push({ nom: d.index1.variable, code: '_i1' });
    if (d.index2) locales.push({ nom: d.index2.variable, code: '_i2' });
    const borne = (b: Valeur | undefined) => (b ? `(_i1, _i2) => ${ctx.avecLocales(locales, () => nombreCs(b, ctx))}` : 'null');
    lignes.push(`_ctx.Declarer(${chaineCs(d.nom)}, ${chaineCs(cleJson(d.nom))}, ${chaineCs(d.sorte)}, ${d.index2 ? 2 : d.index1 ? 1 : 0}, ${l1}, ${l2}, ${borne(d.min)}, ${borne(d.max)}, ${d.ligne});`);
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
  return `(await OptimHumalis.OptimiserAsync(${chaineCs(sens)}, ${chaineCs(v.moteur)}, ${nombreCs(v.delai, ctx, '30.0')}, ${v.ligne}, _ctx => { ${lignes.join(' ')} }))`;
}

export function fichierModeleCs(v: ValeurFichierModeleRI, ctx: ContexteGenOptimCs): string {
  return `(await OptimHumalis.ResoudreFichierModeleAsync(${chaineCs(v.chemin)}, ${nombreCs(v.delai, ctx, '30.0')}, ${v.ligne}))`;
}

export function tourneesCs(v: ValeurTourneesRI, ctx: ContexteGenOptimCs): string {
  const x = (w: Valeur | undefined) => (w ? ctx.expr(w) : 'null');
  return `(await OptimHumalis.PlanifierTourneesAsync(${[
    `depot: ${nombreCs(v.depot, ctx, '1.0')}`,
    `arrets: ${x(v.arrets)}`,
    `nbVehicules: ${nombreCs(v.nbVehicules, ctx, 'double.NaN')}`,
    `capaciteUniforme: ${nombreCs(v.capaciteUniforme, ctx)}`,
    `capacitesListe: ${x(v.capacitesListe)}`,
    `distances: ${ctx.expr(v.distances)}`,
    `durees: ${x(v.durees)}`,
    `demande: ${champCs(v.champDemande)}`,
    `fenetreDebut: ${champCs(v.champFenetreDebut)}`,
    `fenetreFin: ${champCs(v.champFenetreFin)}`,
    `dureeService: ${nombreCs(v.dureeService, ctx, '0.0')}`,
    `sansRetour: ${v.sansRetourAuDepot ? 'true' : 'false'}`,
    `coutFixe: ${nombreCs(v.coutFixeVehicule, ctx, '0.0')}`,
    `delai: ${nombreCs(v.delai, ctx, '30.0')}`,
    `ligne: ${v.ligne}`,
  ].join(', ')}))`;
}

export function emploiDuTempsCs(v: ValeurEmploiDuTempsRI, ctx: ContexteGenOptimCs): string {
  return `(await OptimHumalis.PlanifierEmploiDuTempsAsync(${[
    `taches: ${ctx.expr(v.taches)}`,
    `champDuree: ${champCs(v.champDuree)}`,
    `champRessource: ${champCs(v.champRessource)}`,
    `champDebutTot: ${champCs(v.champDebutTot)}`,
    `champFinTard: ${champCs(v.champFinTard)}`,
    `horizonLu: ${nombreCs(v.horizon, ctx)}`,
    `ordres: ${tableauCs('(object?, object?)', v.ordres.map((o) => `(${ctx.expr(o.avant)}, ${ctx.expr(o.apres)})`))}`,
    `ordresListes: ${tableauCs('object?', v.ordresListes.map((l) => ctx.expr(l)))}`,
    `indispos: ${tableauCs('(object?, double, double)', v.indispos.map((i) => `(${ctx.expr(i.ressource)}, ${nombreCs(i.debut, ctx)}, ${nombreCs(i.fin, ctx)})`))}`,
    `objectif: ${chaineCs(v.objectif)}`,
    `delai: ${nombreCs(v.delai, ctx, '30.0')}`,
    `ligne: ${v.ligne}`,
  ].join(', ')}))`;
}

function condAffecterCs(c: ConditionAffecterRI, ctx: ContexteGenOptimCs): string {
  switch (c.genre) {
    case 'ou':
    case 'et':
      return `new ConditionAffecter(${chaineCs(c.genre)}, null, null, ${condAffecterCs(c.gauche, ctx)}, ${condAffecterCs(c.droite, ctx)})`;
    case 'non':
      return `new ConditionAffecter("non", null, null, ${condAffecterCs(c.valeur, ctx)})`;
    case 'paire':
      return `new ConditionAffecter("paire", ${ctx.expr(c.source)}, ${ctx.expr(c.cible)})`;
  }
}

export function affecterCs(v: ValeurAffecterRI, ctx: ContexteGenOptimCs): string {
  const paires = (ps: { source: Valeur; cible: Valeur }[]) => tableauCs('(object?, object?)', ps.map((p) => `(${ctx.expr(p.source)}, ${ctx.expr(p.cible)})`));
  return `(await OptimHumalis.AffecterAsync(${[
    `moteur: ${chaineCs(v.moteur)}`,
    `sources: ${ctx.expr(v.sources)}`,
    `cibles: ${ctx.expr(v.cibles)}`,
    `cout: ${v.cout ? ctx.expr(v.cout) : 'null'}`,
    `regles: ${tableauCs('RegleAffecter', v.regles.map((r) => `new RegleAffecter(${ctx.expr(r.liste)}, ${chaineCs(r.cote)}, ${nombreCs(r.min, ctx)}, ${nombreCs(r.max, ctx)}, ${r.ligne})`))}`,
    `interdits: ${paires(v.interdits)}`,
    `obliges: ${paires(v.obliges)}`,
    `logiques: ${tableauCs('LogiqueAffecter', v.contraintesLogiques.map((l) => (l.genre === 'implication'
      ? `new LogiqueAffecter("implication", "", 0.0, ${condAffecterCs(l.condition, ctx)}, ${condAffecterCs(l.consequence, ctx)})`
      : `new LogiqueAffecter("cardinalite", ${chaineCs(l.mode)}, ${nombreCs(l.seuil, ctx)}${l.elements.map((e) => `, ${condAffecterCs(e, ctx)}`).join('')})`)))}`,
    `objectif: ${v.objectif ? chaineCs(v.objectif) : 'null'}`,
    `delai: ${nombreCs(v.delai, ctx, '30.0')}`,
    `ligne: ${v.ligne}`,
  ].join(', ')}))`;
}
