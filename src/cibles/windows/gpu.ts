/**
 * La carte graphique sur Windows (plan 2026-12-01-jeux-et-gpu) : le même calcul que sur la carte, écrit en
 * C# pour le processeur (src/cibles/commun/gpu.ts), en précision simple ; les noyaux Direct3D viendront
 * avec un paquet que le mainteneur doit d'abord accepter.
 */
import { PARTIELLES, noyauProduitMatrices, noyauSomme } from '../commun/gpu.js';

const decaler = (code: string) => code.replace(/\n/g, '\n    ');

export const CARTE_CS = String.raw`// Produit par Humalis : le calcul de « sur la carte graphique », sur le processeur, en précision simple.
using System;
using System.Linq;

namespace Humalis;

public static class CarteGraphiqueHumalis
{
    public static float[] Simple(object? v)
    {
        var l = V.L(v);
        var r = new float[l.Count];
        for (var i = 0; i < l.Count; i++) r[i] = (float)V.N(l[i]);
        return r;
    }

    public static Liste Doubles(float[] f)
    {
        var l = new Liste();
        foreach (var x in f) l.Add((double)x);
        return l;
    }

    ${decaler(noyauSomme('csharp', 'SommeProcesseur').code)}

    ${decaler(noyauProduitMatrices('csharp', 'ProduitProcesseur').code)}

    /// <summary>« somme de l sur la carte graphique » : ${PARTIELLES} sommes partielles, puis leur somme dans l'ordre.</summary>
    public static double Somme(object? v)
    {
        var l = Simple(v);
        var partielles = new float[${PARTIELLES}];
        SommeProcesseur(new float[] { l.Length }, new[] { l, partielles });
        var s = 0f;
        foreach (var x in partielles) s += x;
        return s;
    }

    /// <summary>« m fois n sur la carte graphique ».</summary>
    public static object? Produit(object? m, object? n)
    {
        var a = V.L(m).Select(V.L).ToList();
        var b = V.L(n).Select(V.L).ToList();
        if (a.Count == 0 || a.Any(l => l.Count == 0 || l.Count != a[0].Count) || b.Count == 0 || b.Any(l => l.Count == 0 || l.Count != b[0].Count))
            throw new InvalidOperationException("« m fois n sur la carte graphique » : une matrice est une liste de lignes de nombres, toutes de même longueur.");
        if (a[0].Count != b.Count)
            throw new InvalidOperationException($"« a fois b » : la première matrice a {a[0].Count} colonne{(a[0].Count > 1 ? "s" : "")}, la seconde {b.Count} ligne{(b.Count > 1 ? "s" : "")} ; il en faut autant.");
        int lignes = a.Count, colonnes = b[0].Count;
        var r = new float[lignes * colonnes];
        ProduitProcesseur(new float[] { lignes, colonnes, b.Count }, new[] { Simple(new Liste(a.SelectMany(l => l))), Simple(new Liste(b.SelectMany(l => l))), r });
        var resultat = new Liste();
        for (var l = 0; l < lignes; l++) resultat.Add(Doubles(r.Skip(l * colonnes).Take(colonnes).ToArray()));
        return resultat;
    }

    /// <summary>« transformer l avec f sur la carte graphique ».</summary>
    public static object? Transformer(object? v, Action<float[], float[][]> noyau)
    {
        var e = Simple(v);
        var s = new float[e.Length];
        noyau(new float[] { 1, e.Length, e.Length, s.Length }, new[] { e, s });
        return Doubles(s);
    }
}
`;
