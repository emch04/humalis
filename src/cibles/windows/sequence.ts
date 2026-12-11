/**
 * Lecteur déterministe de séquences pour Windows / C# (`Humalis/Sequence3D.cs`, Zone 8, U4).
 *
 * Émis uniquement quand l'application emploie au moins une `sequence` : zéro octet changé sinon.
 */
import type { Valeur } from '../../ri/types.js';
import type { CibleRegardRI, SequenceRI } from '../../ri/sequences.js';
import { chaineCs } from './noms.js';

export const SEQUENCE_CS = String.raw`// Produit par Humalis : lecteur déterministe de séquences cinématographiques (Zone 8, U4).
#nullable enable
using System;
using System.Collections.Generic;
using System.Linq;

namespace Humalis;

public sealed record RegardSequenceHumalis(string? CibleNom, Func<double[]> LirePoint);
public sealed record DeplacementObjetSequence(string CibleNom, Func<double[]> De, Func<double[]> Vers, bool Douce);
public sealed record AnimationObjetSequence(string CibleNom, string Nom, double Instant, bool SansBoucle, double Vitesse);

public sealed class MouvementCameraSequence
{
    public string Genre { get; init; } = "";
    public Func<double[]>? De { get; init; }
    public Func<double[]>? Vers { get; init; }
    public Func<List<double[]>>? Points { get; init; }
    public RegardSequenceHumalis? Regardant { get; init; }
    public double Rayon { get; init; }
    public Func<double>? Hauteur { get; init; }
    public Func<double>? A1 { get; init; }
    public Func<double>? A2 { get; init; }
    public bool Douce { get; init; }
}

public sealed class PlanSequenceHumalis
{
    public string Nom { get; init; } = "";
    public double Debut { get; init; }
    public double Fin { get; init; }
    public MouvementCameraSequence? Camera { get; init; }
    public double? FocaleDebut { get; init; }
    public double? FocaleFin { get; init; }
    public double? Ouverture { get; init; }
    public double? HeureDebut { get; init; }
    public double? HeureFin { get; init; }
    public double? ExpositionDebut { get; init; }
    public double? ExpositionFin { get; init; }
    public double? MapDistanceDebut { get; init; }
    public double? MapDistanceFin { get; init; }
    public RegardSequenceHumalis? MapFiche { get; init; }
    public List<DeplacementObjetSequence> Deplacements { get; init; } = new();
    public List<DeplacementObjetSequence> Rotations { get; init; } = new();
    public List<AnimationObjetSequence> Animations { get; init; } = new();
    public double FonduDepuisNoir { get; init; }
    public double FonduVersNoir { get; init; }
}

public sealed record DefinitionSequenceHumalis(string Nom, double Duree, List<PlanSequenceHumalis> Plans);

public sealed class Sequence3dHumalis
{
    public static Sequence3dHumalis? Courant { get; private set; }
    public static void Jouer(string nom) => Courant?.Demarrer(nom);
    public static double FocaleEnChamp(double f) => 2.0 * MathsExactes.ArcTangente(12.0 / Math.Clamp(f, 10.0, 300.0)) * (180.0 / Math.PI);
    public static double[] PointDe(object? v) => Boite3d.De(v) is Boite3d b ? b.C : new double[] { 0, 0, 0 };

    private readonly Dictionary<string, DefinitionSequenceHumalis> parNom;
    private DefinitionSequenceHumalis? active;
    private int pas;
    private bool enCours;
    public double FonduNoir { get; private set; }

    public Sequence3dHumalis(List<DefinitionSequenceHumalis> definitions, bool auto)
    {
        parNom = definitions.ToDictionary(d => d.Nom, d => d);
        if (auto && definitions.Count > 0) { active = definitions[0]; enCours = true; }
        Courant = this;
    }

    public void Demarrer(string nom)
    {
        if (!parNom.TryGetValue(nom, out var s)) return;
        active = s; pas = 0; enCours = true;
    }

    public void Avancer()
    {
        if (active is null || !enCours) return;
        pas++;
        if (pas / 60.0 >= active.Duree) enCours = false;
    }

    private static double Courbe(double u, bool douce)
    {
        var c = Math.Clamp(u, 0.0, 1.0);
        return douce ? c * c * (3.0 - 2.0 * c) : c;
    }

    private static double[] Lerp3(double[] a, double[] b, double k) =>
        new[] { a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k };

    private static double[] Spline(List<double[]> pts, double k)
    {
        var n = pts.Count;
        if (n == 0) return new double[] { 0, 0, 0 };
        if (n == 1) return pts[0];
        var c = Math.Clamp(k, 0.0, 1.0);
        var s = c * (n - 1);
        var i = Math.Min(n - 2, Math.Max(0, (int)Math.Floor(s)));
        var f = s - i; var f2 = f * f; var f3 = f2 * f;
        var p0 = pts[Math.Max(0, i - 1)]; var p1 = pts[i]; var p2 = pts[i + 1]; var p3 = pts[Math.Min(n - 1, i + 2)];
        var r = new double[3];
        for (var j = 0; j < 3; j++)
            r[j] = 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * f + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * f2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * f3);
        return r;
    }

    private static double[] Resoudre(RegardSequenceHumalis r, Dictionary<string, double[]> positions) =>
        r.CibleNom is not null && positions.TryGetValue(r.CibleNom, out var pos) ? pos : r.LirePoint();

    public List<Forme3dJeu> Appliquer(List<Forme3dJeu> liste)
    {
        if (active is null) return liste;
        var tc = Math.Clamp(pas / 60.0, 0.0, active.Duree);
        var positions = new Dictionary<string, double[]>();
        var rotations = new Dictionary<string, double[]>();
        var animations = new Dictionary<string, AnimationObjetSequence>();
        double[]? oeil = null; double[]? cible = null;
        double? focale = null; double? ouverture = null; double? heure = null;
        double? mapDistance = null; double[]? mapPoint = null;
        var fondu = 0.0;

        for (var idx = 0; idx < active.Plans.Count; idx++)
        {
            var p = active.Plans[idx];
            if (tc < p.Debut) break;
            var estDernier = idx == active.Plans.Count - 1;
            var fini = tc >= p.Fin && !estDernier;
            var u = p.Fin > p.Debut ? Math.Clamp((tc - p.Debut) / (p.Fin - p.Debut), 0.0, 1.0) : 1.0;

            foreach (var d in p.Deplacements) positions[d.CibleNom] = Lerp3(d.De(), d.Vers(), Courbe(u, d.Douce));
            foreach (var r in p.Rotations) rotations[r.CibleNom] = Lerp3(r.De(), r.Vers(), Courbe(u, r.Douce));
            foreach (var a in p.Animations) if (tc >= a.Instant) animations[a.CibleNom] = a;

            if (p.FocaleDebut is double fd && p.FocaleFin is double ff) focale = fd + (ff - fd) * u;
            if (p.Ouverture is double ou) ouverture = ou;
            if (p.HeureDebut is double hd && p.HeureFin is double hf) heure = hd + (hf - hd) * u;
            if (p.MapDistanceDebut is double md && p.MapDistanceFin is double mf) { mapDistance = md + (mf - md) * u; mapPoint = null; }
            else if (p.MapFiche is not null) { mapPoint = Resoudre(p.MapFiche, positions); mapDistance = null; }

            if (p.Camera is { } cam)
            {
                var k = Courbe(u, cam.Douce);
                if (cam.Genre == "d" && cam.De is not null && cam.Vers is not null && cam.Regardant is not null)
                {
                    oeil = Lerp3(cam.De(), cam.Vers(), k);
                    cible = Resoudre(cam.Regardant, positions);
                }
                else if (cam.Genre == "ch" && cam.Points is not null && cam.Regardant is not null)
                {
                    oeil = Spline(cam.Points(), k);
                    cible = Resoudre(cam.Regardant, positions);
                }
                else if (cam.Genre == "o" && cam.Regardant is not null && cam.Hauteur is not null && cam.A1 is not null && cam.A2 is not null)
                {
                    var c = Resoudre(cam.Regardant, positions);
                    var rad = (cam.A1() + (cam.A2() - cam.A1()) * k) * Math.PI / 180.0;
                    oeil = new[] { c[0] + MathsExactes.Sinus(rad) * cam.Rayon, c[1] + cam.Hauteur(), c[2] + MathsExactes.Cosinus(rad) * cam.Rayon };
                    cible = c;
                }
            }

            if (!fini)
            {
                var fn = 0.0;
                if (p.FonduDepuisNoir > 0 && tc - p.Debut < p.FonduDepuisNoir) fn = Math.Max(fn, 1.0 - (tc - p.Debut) / p.FonduDepuisNoir);
                if (p.FonduVersNoir > 0 && p.Fin - tc < p.FonduVersNoir) fn = Math.Max(fn, 1.0 - (p.Fin - tc) / p.FonduVersNoir);
                fondu = Math.Clamp(fn, 0.0, 1.0);
                break;
            }
            else
            {
                fondu = p.FonduVersNoir > 0 ? 1.0 : 0.0;
            }
        }
        FonduNoir = fondu;

        var sortie = new List<Forme3dJeu>(liste.Count + 3);
        var aCam = false; var aCiel = false;
        foreach (var f in liste)
        {
            if (f.Genre is "vue" or "suit" && (oeil is not null || focale is not null || ouverture is not null))
            {
                aCam = true;
                sortie.Add(new Forme3dJeu
                {
                    Genre = oeil is not null ? "vue" : f.Genre,
                    X = oeil?[0] ?? f.X, Y = oeil?[1] ?? f.Y, Z = oeil?[2] ?? f.Z,
                    Cx = cible?[0] ?? f.Cx, Cy = cible?[1] ?? f.Cy, Cz = cible?[2] ?? f.Cz,
                    Suivi = f.Suivi, D = f.D, Champ = f.Champ, Focale = focale ?? f.Focale, Ouverture = ouverture ?? f.Ouverture,
                });
                continue;
            }
            if (f.Genre == "ciel" && heure is double hVal)
            {
                aCiel = true;
                sortie.Add(new Forme3dJeu { Genre = "ciel", Heure = hVal, Nuages = f.Nuages, CielImage = f.CielImage });
                continue;
            }
            if (f.Ancre is string an && (positions.ContainsKey(an) || rotations.ContainsKey(an) || animations.ContainsKey(an)))
            {
                positions.TryGetValue(an, out var p);
                rotations.TryGetValue(an, out var r);
                animations.TryGetValue(an, out var a);
                sortie.Add(new Forme3dJeu
                {
                    Genre = f.Genre,
                    X = p?[0] ?? f.X, Y = p?[1] ?? f.Y, Z = p?[2] ?? f.Z,
                    L = f.L, H = f.H, P = f.P, R = f.R, E = f.E,
                    Rx = r?[0] ?? f.Rx, Ry = r?[1] ?? f.Ry, Rz = r?[2] ?? f.Rz,
                    Couleur = f.Couleur, Materiau = f.Materiau, Modele = f.Modele,
                    Animation = a?.Nom ?? f.Animation, SansBoucle = a?.SansBoucle ?? f.SansBoucle, VitesseAnim = a?.Vitesse ?? f.VitesseAnim,
                    Ancre = an,
                });
                continue;
            }
            sortie.Add(f);
        }
        if (!aCam && (oeil is not null || focale is not null || ouverture is not null))
        {
            var o = oeil ?? new double[] { 0, 2, 8 }; var c = cible ?? new double[] { 0, 0, 0 };
            sortie.Add(new Forme3dJeu { Genre = "vue", X = o[0], Y = o[1], Z = o[2], Cx = c[0], Cy = c[1], Cz = c[2], Focale = focale, Ouverture = ouverture });
        }
        if (!aCiel && heure is double h2) sortie.Add(new Forme3dJeu { Genre = "ciel", Heure = h2 });
        if (mapDistance is double md2) sortie.Add(new Forme3dJeu { Genre = "map", D = md2 });
        else if (mapPoint is not null) sortie.Add(new Forme3dJeu { Genre = "map", Suivi = new Dictionary<string, object?> { ["x"] = mapPoint[0], ["y"] = mapPoint[1], ["z"] = mapPoint[2] } });
        return sortie;
    }
}
`;

export function sequencesCs(sequences: SequenceRI[], n: (v: Valeur) => string, expr: (v: Valeur) => string, auto: boolean): string {
  const vec3 = (t: [Valeur, Valeur, Valeur]) => `() => new double[] { ${n(t[0])}, ${n(t[1])}, ${n(t[2])} }`;
  const reg = (r: CibleRegardRI) =>
    r.genre === 'point'
      ? `new RegardSequenceHumalis(null, ${vec3(r.point)})`
      : `new RegardSequenceHumalis(${r.cibleNom !== undefined ? chaineCs(r.cibleNom) : 'null'}, () => Sequence3dHumalis.PointDe(${expr(r.fiche)}))`;

  const defs = sequences.map((s) => {
    const plans = s.plans.map((p) => {
      let cam = 'null';
      if (p.camera) {
        if (p.camera.genre === 'deplacement') {
          cam = `new MouvementCameraSequence { Genre = "d", De = ${vec3(p.camera.de)}, Vers = ${vec3(p.camera.vers)}, Regardant = ${reg(p.camera.regardant)}, Douce = ${p.camera.courbe === 'douce'} }`;
        } else if (p.camera.genre === 'chemin') {
          cam = `new MouvementCameraSequence { Genre = "ch", Points = () => ((${expr(p.camera.chemin)}) as System.Collections.IEnumerable)?.Cast<object?>().Select(Sequence3dHumalis.PointDe).ToList() ?? new List<double[]>(), Regardant = ${reg(p.camera.regardant)}, Douce = ${p.camera.courbe === 'douce'} }`;
        } else {
          cam = `new MouvementCameraSequence { Genre = "o", Regardant = ${reg(p.camera.autour)}, Rayon = ${p.camera.rayon}, Hauteur = () => ${n(p.camera.hauteur)}, A1 = () => ${n(p.camera.angleDebut)}, A2 = () => ${n(p.camera.angleFin)}, Douce = ${p.camera.courbe === 'douce'} }`;
        }
      }
      const fd = p.focale ? (p.focale.mode === 'fixe' ? `${p.focale.valeur}` : `${p.focale.debut}`) : 'null';
      const ff = p.focale ? (p.focale.mode === 'fixe' ? `${p.focale.valeur}` : `${p.focale.fin}`) : 'null';
      const depls = p.deplacements.map((d) => `new DeplacementObjetSequence(${chaineCs(d.cibleNom)}, ${vec3(d.de)}, ${vec3(d.vers)}, ${d.courbe === 'douce'})`).join(', ');
      const rots = p.rotations.map((r) => `new DeplacementObjetSequence(${chaineCs(r.cibleNom)}, ${vec3(r.de)}, ${vec3(r.vers)}, ${r.courbe === 'douce'})`).join(', ');
      const anims = p.animations.map((a) => `new AnimationObjetSequence(${chaineCs(a.cibleNom)}, ${chaineCs(a.nom)}, ${a.instant}, ${a.sansBoucle}, ${a.vitesse})`).join(', ');
      return `new PlanSequenceHumalis { Nom = ${chaineCs(p.nom)}, Debut = ${p.debut}, Fin = ${p.fin}, Camera = ${cam}, FocaleDebut = ${fd}, FocaleFin = ${ff}, Ouverture = ${p.ouverture ?? 'null'}, HeureDebut = ${p.heure?.debut ?? 'null'}, HeureFin = ${p.heure?.fin ?? 'null'}, ExpositionDebut = ${p.exposition?.debut ?? 'null'}, ExpositionFin = ${p.exposition?.fin ?? 'null'}, MapDistanceDebut = ${p.miseAuPoint?.mode === 'distance' ? p.miseAuPoint.debut : 'null'}, MapDistanceFin = ${p.miseAuPoint?.mode === 'distance' ? p.miseAuPoint.fin : 'null'}, MapFiche = ${p.miseAuPoint?.mode === 'fiche' ? reg({ genre: 'fiche', fiche: p.miseAuPoint.cible, cibleNom: p.miseAuPoint.cibleNom }) : 'null'}, Deplacements = new() { ${depls} }, Rotations = new() { ${rots} }, Animations = new() { ${anims} }, FonduDepuisNoir = ${p.fonduDepuisNoir ?? 0}, FonduVersNoir = ${p.fonduVersNoir ?? 0} }`;
    });
    return `new DefinitionSequenceHumalis(${chaineCs(s.nom)}, ${s.duree}, new() { ${plans.join(', ')} })`;
  });
  return `new Sequence3dHumalis(new() { ${defs.join(', ')} }, ${auto})`;
}
