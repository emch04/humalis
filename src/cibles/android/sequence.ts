/**
 * Lecteur déterministe de séquences pour Android / Kotlin (`Sequence3D.kt`, Zone 8, U4).
 *
 * Émis uniquement quand l'application emploie au moins une `sequence` : zéro octet changé sinon.
 */
import type { Valeur } from '../../ri/types.js';
import type { CibleRegardRI, SequenceRI } from '../../ri/sequences.js';
import { chaineKotlin } from './noms.js';

export const SEQUENCE_KT = String.raw`// Produit par Humalis : lecteur déterministe de séquences cinématographiques (Zone 8, U4).
package PAQUET

import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min

data class RegardSequenceHumalis(val cibleNom: String?, val lirePoint: () -> DoubleArray)

sealed class MouvementCameraSequence {
    class Deplacement(val de: () -> DoubleArray, val vers: () -> DoubleArray, val regardant: RegardSequenceHumalis, val douce: Boolean) : MouvementCameraSequence()
    class Chemin(val points: () -> List<DoubleArray>, val regardant: RegardSequenceHumalis, val douce: Boolean) : MouvementCameraSequence()
    class Orbite(val autour: RegardSequenceHumalis, val rayon: Double, val hauteur: () -> Double, val a1: () -> Double, val a2: () -> Double, val douce: Boolean) : MouvementCameraSequence()
}

data class DeplacementObjetSequence(val cibleNom: String, val de: () -> DoubleArray, val vers: () -> DoubleArray, val douce: Boolean)
data class AnimationObjetSequence(val cibleNom: String, val nom: String, val instant: Double, val sansBoucle: Boolean, val vitesse: Double)

data class PlanSequenceHumalis(
    val nom: String, val debut: Double, val fin: Double,
    val camera: MouvementCameraSequence? = null,
    val focaleDebut: Double? = null, val focaleFin: Double? = null, val ouverture: Double? = null,
    val heureDebut: Double? = null, val heureFin: Double? = null,
    val expositionDebut: Double? = null, val expositionFin: Double? = null,
    val mapDistanceDebut: Double? = null, val mapDistanceFin: Double? = null, val mapFiche: RegardSequenceHumalis? = null,
    val deplacements: List<DeplacementObjetSequence> = emptyList(),
    val rotations: List<DeplacementObjetSequence> = emptyList(),
    val animations: List<AnimationObjetSequence> = emptyList(),
    val fonduDepuisNoir: Double = 0.0, val fonduVersNoir: Double = 0.0,
)

data class DefinitionSequenceHumalis(val nom: String, val duree: Double, val plans: List<PlanSequenceHumalis>)

class Sequence3dHumalis(definitions: List<DefinitionSequenceHumalis>, auto: Boolean) {
    companion object {
        @Volatile var courant: Sequence3dHumalis? = null
        fun jouer(nom: String) { courant?.demarrer(nom) }
        fun focaleEnChamp(f: Double): Double = 2.0 * arcTangenteExactHumalis(12.0 / max(10.0, min(300.0, f))) * (180.0 / Math.PI)
        fun pointDe(v: Any?): DoubleArray {
            val m = v as? Map<*, *> ?: return doubleArrayOf(0.0, 0.0, 0.0)
            return doubleArrayOf(nombre(m["x"]), nombre(m["y"]), nombre(m["z"]))
        }
    }

    private val parNom = definitions.associateBy { it.nom }
    @Volatile private var active: DefinitionSequenceHumalis? = if (auto) definitions.firstOrNull() else null
    @Volatile private var pas: Int = 0
    @Volatile private var enCours: Boolean = active != null
    @Volatile var fonduNoir: Double = 0.0

    init { courant = this }

    fun demarrer(nom: String) {
        val s = parNom[nom] ?: return
        active = s; pas = 0; enCours = true
    }

    fun avancer() {
        val s = active ?: return
        if (!enCours) return
        pas++
        if (pas / 60.0 >= s.duree) enCours = false
    }

    private fun courbe(u: Double, douce: Boolean): Double {
        val c = max(0.0, min(1.0, u))
        return if (douce) c * c * (3.0 - 2.0 * c) else c
    }

    private fun lerp3(a: DoubleArray, b: DoubleArray, k: Double) =
        doubleArrayOf(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k)

    private fun spline(pts: List<DoubleArray>, k: Double): DoubleArray {
        val n = pts.size
        if (n == 0) return doubleArrayOf(0.0, 0.0, 0.0)
        if (n == 1) return pts[0]
        val c = max(0.0, min(1.0, k))
        val s = c * (n - 1)
        val i = min(n - 2, max(0, floor(s).toInt()))
        val f = s - i; val f2 = f * f; val f3 = f2 * f
        val p0 = pts[max(0, i - 1)]; val p1 = pts[i]; val p2 = pts[i + 1]; val p3 = pts[min(n - 1, i + 2)]
        return DoubleArray(3) { j ->
            0.5 * (2.0 * p1[j] + (-p0[j] + p2[j]) * f + (2.0 * p0[j] - 5.0 * p1[j] + 4.0 * p2[j] - p3[j]) * f2 + (-p0[j] + 3.0 * p1[j] - 3.0 * p2[j] + p3[j]) * f3)
        }
    }

    private fun resoudre(r: RegardSequenceHumalis, positions: Map<String, DoubleArray>): DoubleArray =
        if (r.cibleNom != null && positions.containsKey(r.cibleNom)) positions[r.cibleNom]!! else r.lirePoint()

    fun appliquer(liste: List<Forme3dJeu>): List<Forme3dJeu> {
        val seq = active ?: return liste
        val tc = max(0.0, min(seq.duree, pas / 60.0))
        val positions = HashMap<String, DoubleArray>()
        val rotations = HashMap<String, DoubleArray>()
        val animations = HashMap<String, AnimationObjetSequence>()
        var oeil: DoubleArray? = null
        var cible: DoubleArray? = null
        var focale: Double? = null
        var ouverture: Double? = null
        var heure: Double? = null
        var mapDistance: Double? = null
        var mapPoint: DoubleArray? = null
        var fondu = 0.0

        for ((idx, p) in seq.plans.withIndex()) {
            if (tc < p.debut) break
            val estDernier = idx == seq.plans.size - 1
            val fini = tc >= p.fin && !estDernier
            val u = if (p.fin > p.debut) max(0.0, min(1.0, (tc - p.debut) / (p.fin - p.debut))) else 1.0

            for (d in p.deplacements) positions[d.cibleNom] = lerp3(d.de(), d.vers(), courbe(u, d.douce))
            for (r in p.rotations) rotations[r.cibleNom] = lerp3(r.de(), r.vers(), courbe(u, r.douce))
            for (a in p.animations) if (tc >= a.instant) animations[a.cibleNom] = a

            if (p.focaleDebut != null && p.focaleFin != null) focale = p.focaleDebut + (p.focaleFin - p.focaleDebut) * u
            if (p.ouverture != null) ouverture = p.ouverture
            if (p.heureDebut != null && p.heureFin != null) heure = p.heureDebut + (p.heureFin - p.heureDebut) * u
            if (p.mapDistanceDebut != null && p.mapDistanceFin != null) { mapDistance = p.mapDistanceDebut + (p.mapDistanceFin - p.mapDistanceDebut) * u; mapPoint = null }
            else if (p.mapFiche != null) { mapPoint = resoudre(p.mapFiche, positions); mapDistance = null }

            when (val cam = p.camera) {
                is MouvementCameraSequence.Deplacement -> {
                    oeil = lerp3(cam.de(), cam.vers(), courbe(u, cam.douce))
                    cible = resoudre(cam.regardant, positions)
                }
                is MouvementCameraSequence.Chemin -> {
                    oeil = spline(cam.points(), courbe(u, cam.douce))
                    cible = resoudre(cam.regardant, positions)
                }
                is MouvementCameraSequence.Orbite -> {
                    val c = resoudre(cam.autour, positions)
                    val k = courbe(u, cam.douce)
                    val rad = (cam.a1() + (cam.a2() - cam.a1()) * k) * Math.PI / 180.0
                    oeil = doubleArrayOf(c[0] + sinusExactHumalis(rad) * cam.rayon, c[1] + cam.hauteur(), c[2] + cosinusExactHumalis(rad) * cam.rayon)
                    cible = c
                }
                null -> {}
            }

            if (!fini) {
                var fn = 0.0
                if (p.fonduDepuisNoir > 0.0 && tc - p.debut < p.fonduDepuisNoir) fn = max(fn, 1.0 - (tc - p.debut) / p.fonduDepuisNoir)
                if (p.fonduVersNoir > 0.0 && p.fin - tc < p.fonduVersNoir) fn = max(fn, 1.0 - (p.fin - tc) / p.fonduVersNoir)
                fondu = max(0.0, min(1.0, fn))
                break
            } else {
                fondu = if (p.fonduVersNoir > 0.0) 1.0 else 0.0
            }
        }
        fonduNoir = fondu

        val out = ArrayList<Forme3dJeu>(liste.size + 3)
        var aCam = false
        var aCiel = false
        for (f in liste) {
            if ((f.genre == "vue" || f.genre == "suit") && (oeil != null || focale != null || ouverture != null)) {
                aCam = true
                out.add(f.copy(
                    genre = if (oeil != null) "vue" else f.genre,
                    x = oeil?.get(0) ?: f.x, y = oeil?.get(1) ?: f.y, z = oeil?.get(2) ?: f.z,
                    cx = cible?.get(0) ?: f.cx, cy = cible?.get(1) ?: f.cy, cz = cible?.get(2) ?: f.cz,
                    focale = focale ?: f.focale, ouverture = ouverture ?: f.ouverture,
                ))
                continue
            }
            if (f.genre == "ciel" && heure != null) { aCiel = true; out.add(f.copy(heure = heure)); continue }
            val an = f.ancre
            if (an != null && (positions.containsKey(an) || rotations.containsKey(an) || animations.containsKey(an))) {
                val p = positions[an]; val r = rotations[an]; val a = animations[an]
                out.add(f.copy(
                    x = p?.get(0) ?: f.x, y = p?.get(1) ?: f.y, z = p?.get(2) ?: f.z,
                    rx = r?.get(0) ?: f.rx, ry = r?.get(1) ?: f.ry, rz = r?.get(2) ?: f.rz,
                    animation = a?.nom ?: f.animation, sansBoucle = a?.sansBoucle ?: f.sansBoucle, vitesseAnim = a?.vitesse ?: f.vitesseAnim,
                ))
                continue
            }
            out.add(f)
        }
        if (!aCam && (oeil != null || focale != null || ouverture != null)) {
            val o = oeil ?: doubleArrayOf(0.0, 2.0, 8.0); val c = cible ?: doubleArrayOf(0.0, 0.0, 0.0)
            out.add(Forme3dJeu(genre = "vue", x = o[0], y = o[1], z = o[2], cx = c[0], cy = c[1], cz = c[2], focale = focale, ouverture = ouverture))
        }
        if (!aCiel && heure != null) out.add(Forme3dJeu(genre = "ciel", heure = heure))
        if (mapDistance != null) out.add(Forme3dJeu(genre = "map", d = mapDistance))
        else if (mapPoint != null) out.add(Forme3dJeu(genre = "map", suivi = mapOf("x" to mapPoint[0], "y" to mapPoint[1], "z" to mapPoint[2])))
        return out
    }
}
`;

export function sequencesKotlin(sequences: SequenceRI[], expr: (v: Valeur) => string, auto: boolean): string {
  const n = (v: Valeur) => `nombre(${expr(v)})`;
  const vec3 = (t: [Valeur, Valeur, Valeur]) => `{ doubleArrayOf(${n(t[0])}, ${n(t[1])}, ${n(t[2])}) }`;
  const reg = (r: CibleRegardRI) =>
    r.genre === 'point'
      ? `RegardSequenceHumalis(null, ${vec3(r.point)})`
      : `RegardSequenceHumalis(${r.cibleNom !== undefined ? chaineKotlin(r.cibleNom) : 'null'}, { Sequence3dHumalis.pointDe(${expr(r.fiche)}) })`;

  const defs = sequences.map((s) => {
    const plans = s.plans.map((p) => {
      let cam = 'null';
      if (p.camera) {
        if (p.camera.genre === 'deplacement') {
          cam = `MouvementCameraSequence.Deplacement(${vec3(p.camera.de)}, ${vec3(p.camera.vers)}, ${reg(p.camera.regardant)}, ${p.camera.courbe === 'douce'})`;
        } else if (p.camera.genre === 'chemin') {
          cam = `MouvementCameraSequence.Chemin({ ((${expr(p.camera.chemin)}) as? List<*> ?: emptyList<Any?>()).map { Sequence3dHumalis.pointDe(it) } }, ${reg(p.camera.regardant)}, ${p.camera.courbe === 'douce'})`;
        } else {
          cam = `MouvementCameraSequence.Orbite(${reg(p.camera.autour)}, ${p.camera.rayon.toFixed(6)}, { ${n(p.camera.hauteur)} }, { ${n(p.camera.angleDebut)} }, { ${n(p.camera.angleFin)} }, ${p.camera.courbe === 'douce'})`;
        }
      }
      const fd = p.focale ? (p.focale.mode === 'fixe' ? `${p.focale.valeur.toFixed(6)}` : `${p.focale.debut.toFixed(6)}`) : 'null';
      const ff = p.focale ? (p.focale.mode === 'fixe' ? `${p.focale.valeur.toFixed(6)}` : `${p.focale.fin.toFixed(6)}`) : 'null';
      const depls = p.deplacements.map((d) => `DeplacementObjetSequence(${chaineKotlin(d.cibleNom)}, ${vec3(d.de)}, ${vec3(d.vers)}, ${d.courbe === 'douce'})`).join(', ');
      const rots = p.rotations.map((r) => `DeplacementObjetSequence(${chaineKotlin(r.cibleNom)}, ${vec3(r.de)}, ${vec3(r.vers)}, ${r.courbe === 'douce'})`).join(', ');
      const anims = p.animations.map((a) => `AnimationObjetSequence(${chaineKotlin(a.cibleNom)}, ${chaineKotlin(a.nom)}, ${a.instant.toFixed(6)}, ${a.sansBoucle}, ${a.vitesse.toFixed(6)})`).join(', ');
      return `PlanSequenceHumalis(nom = ${chaineKotlin(p.nom)}, debut = ${p.debut.toFixed(6)}, fin = ${p.fin.toFixed(6)}, camera = ${cam}, focaleDebut = ${fd}, focaleFin = ${ff}, ouverture = ${p.ouverture !== undefined ? p.ouverture.toFixed(6) : 'null'}, heureDebut = ${p.heure ? p.heure.debut.toFixed(6) : 'null'}, heureFin = ${p.heure ? p.heure.fin.toFixed(6) : 'null'}, expositionDebut = ${p.exposition ? p.exposition.debut.toFixed(6) : 'null'}, expositionFin = ${p.exposition ? p.exposition.fin.toFixed(6) : 'null'}, mapDistanceDebut = ${p.miseAuPoint?.mode === 'distance' ? p.miseAuPoint.debut.toFixed(6) : 'null'}, mapDistanceFin = ${p.miseAuPoint?.mode === 'distance' ? p.miseAuPoint.fin.toFixed(6) : 'null'}, mapFiche = ${p.miseAuPoint?.mode === 'fiche' ? reg({ genre: 'fiche', fiche: p.miseAuPoint.cible, cibleNom: p.miseAuPoint.cibleNom }) : 'null'}, deplacements = listOf(${depls}), rotations = listOf(${rots}), animations = listOf(${anims}), fonduDepuisNoir = ${(p.fonduDepuisNoir ?? 0).toFixed(6)}, fonduVersNoir = ${(p.fonduVersNoir ?? 0).toFixed(6)})`;
    });
    return `DefinitionSequenceHumalis(${chaineKotlin(s.nom)}, ${s.duree.toFixed(6)}, listOf(${plans.join(', ')}))`;
  });
  return `Sequence3dHumalis(listOf(${defs.join(', ')}), ${auto})`;
}
