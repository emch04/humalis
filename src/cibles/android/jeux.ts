/**
 * Les jeux sur Android (plan 2026-12-01-jeux-et-gpu) : `Jeux.kt` (la scène dans un Canvas Compose, la
 * boucle de 60 pas par seconde sur withFrameNanos, le clavier et les boutons de manette par les
 * événements de touche, les leviers par les événements de mouvement, le doigt, les sons par SoundPool
 * et MediaPlayer). Mêmes règles que le web (src/cibles/commun/jeux-web.ts).
 */
import { EPAISSEUR_LIGNE } from '../../ri/jeux.js';
import { ESPACE_PAR_DESSUS, MARGE_PAR_DESSUS, vueDessusKotlin } from '../commun/vue-dessus.js';
import type { CarteTuilesRI } from '../../ri/tuiles.js';

const texteKotlin = (t: string) => JSON.stringify(t).replace(/\$/g, '\\$');
const nombreKotlin = (n: number) => (Number.isInteger(n) ? `${n}.0` : String(n));

/** `CartesTuiles.kt` : les cartes de Tiled lues à la compilation ; `ressource` rend le nom de l'image recopiée dans assets/. */
export function cartesKotlin(cartes: Record<string, CarteTuilesRI> | undefined, ressource: (chemin: string) => string): string {
  const entrees = Object.entries(cartes ?? {}).map(([fichier, c]) => {
    const couches = c.couches.map((k) => `CoucheTuiles(${texteKotlin(k.nom)}, ${k.visible}, ${nombreKotlin(k.opacite)}, ${texteKotlin(k.donnees)})`);
    const jeux = c.jeux.map((j) => `JeuTuiles(${j.premier}, ${texteKotlin(ressource(j.image))}, ${j.colonnes}, ${nombreKotlin(j.largeurTuile)}, ${nombreKotlin(j.hauteurTuile)}, ${nombreKotlin(j.marge)}, ${nombreKotlin(j.espacement)})`);
    return `        ${texteKotlin(fichier)} to CarteTuiles(${c.colonnes}, ${c.lignes}, ${nombreKotlin(c.largeurTuile)}, ${nombreKotlin(c.hauteurTuile)}, listOf(\n            ${couches.join(',\n            ')}\n        ), listOf(\n            ${jeux.join(',\n            ')}\n        ))`;
  });
  return `// Produit par Humalis : les cartes de Tiled des jeux, lues à la compilation.\npackage PAQUET\n\nobject CartesHumalis {\n    val toutes: Map<String, CarteTuiles> = mapOf(${entrees.length ? `\n${entrees.join(',\n')}\n    ` : ''})\n}\n`;
}

export const JEUX_KT = String.raw`// Produit par Humalis : les scènes, « a chaque image », le clavier, les manettes, le doigt et les sons.
package PAQUET

import android.graphics.BitmapFactory
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.media.SoundPool
import android.view.InputDevice
import android.view.KeyEvent
import android.view.MotionEvent
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.focusable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.rotateRad
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.wrapContentHeight
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.layout.boundsInWindow
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.isTraversalGroup
import androidx.compose.ui.semantics.traversalIndex
import androidx.compose.ui.semantics.role
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.graphics.FilterQuality
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.nativeKeyCode
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.testTag
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.sp
import java.net.URL
import kotlin.concurrent.thread
import kotlin.math.max
import kotlin.math.min

/**
 * Une forme d'une scène, dans les coordonnées du monde (« r » rectangle, « c » cercle, « l » ligne, « t » texte,
 * « i » image ; niveau 2 : « k » caméra, « u » tuiles, « a » animation, « p » particules).
 */
data class FormeJeu(
    val genre: Char,
    val x: Double = 0.0,
    val y: Double = 0.0,
    val l: Double = 0.0,
    val h: Double = 0.0,
    val r: Double = 0.0,
    val x2: Double = 0.0,
    val y2: Double = 0.0,
    val texte: String = "",
    val taille: Double = 20.0,
    val source: String? = null,
    val couleur: String? = null,
    val angle: Double = 0.0,
    val opacite: Double = 1.0,
    val kase: Double = 1.0,
    val total: Int = 0,
    val suivi: Any? = null,
    val z: Double = 1.0,
    val carte: String = "",
    val ka: Double = 1.0,
    val kb: Double = 1.0,
    val vitesse: Double = 0.0,
    val nombre: Double = 20.0,
    val duree: Double = 0.5,
    val q: Int = 0,
)

/** Une particule : sa place, sa vitesse, son âge et sa durée de vie, en secondes. */
class ParticuleJeu(var x: Double, var y: Double, val vx: Double, val vy: Double, val duree: Double, val couleur: Color, var age: Double = 0.0)

/** Une source de particules : le pas de sa dernière gerbe, et ses particules en vie. */
class SourceJeu(var derniere: Int = Int.MIN_VALUE / 2, val particules: MutableList<ParticuleJeu> = mutableListOf())

/** L'état d'une scène d'une image à l'autre : la caméra, son horloge (animations, particules) et ses doigts posés. */
class EtatScene {
    var camX = 0.0
    var camY = 0.0
    var camZ = 1.0
    var pas = 0
    var dernier = -1L
    var reste = 0.0
    var graine = 1
    val sources = linkedMapOf<String, SourceJeu>()
    val orphelines = mutableListOf<ParticuleJeu>()
    val poses = linkedMapOf<Long, Pair<Double, Double>>()

    /** Le hasard des particules : le même sur chaque appareil (mulberry32), à part de celui du jeu. */
    fun hasard(): Double {
        graine += 0x6D2B79F5
        var t = graine
        t = (t xor (t ushr 15)) * (t or 1)
        t = t xor (t + ((t xor (t ushr 7)) * (t or 61)))
        return ((t xor (t ushr 14)).toLong() and 0xFFFFFFFFL).toDouble() / 4294967296.0
    }
}

/** Une carte de Tiled lue à la compilation (CartesTuiles.kt). */
data class CarteTuiles(val colonnes: Int, val lignes: Int, val largeurTuile: Double, val hauteurTuile: Double, val couches: List<CoucheTuiles>, val jeux: List<JeuTuiles>)
data class CoucheTuiles(val nom: String, val visible: Boolean, val opacite: Double, val donnees: String)
data class JeuTuiles(val premier: Int, val image: String, val colonnes: Int, val largeurTuile: Double, val hauteurTuile: Double, val marge: Double, val espacement: Double)

/** Le coin et la taille d'une boîte : un rectangle, ou le carré autour d'un cercle (x, y au centre). */
class CoinJeu(var x: Double, var y: Double, val l: Double, val h: Double, val rayon: Double?)

object JeuHumalis {
    // ─── Le clavier et les boutons de manette (des événements de touche) ───
    val tenues = mutableSetOf<String>()
    private val manettesVues = mutableListOf<Int>()
    private val boutons = mutableMapOf<Int, MutableSet<String>>()
    private val leviers = mutableMapOf<Int, FloatArray>()

    fun touche(nom: String): Boolean = nom in tenues

    private fun estManette(source: Int) = (source and InputDevice.SOURCE_GAMEPAD) == InputDevice.SOURCE_GAMEPAD || (source and InputDevice.SOURCE_JOYSTICK) == InputDevice.SOURCE_JOYSTICK

    private fun numeroDe(appareil: Int): Int {
        if (appareil !in manettesVues) manettesVues.add(appareil)
        return manettesVues.indexOf(appareil) + 1
    }

    private fun boutonDe(code: Int): String? = when (code) {
        KeyEvent.KEYCODE_BUTTON_A -> "a"
        KeyEvent.KEYCODE_BUTTON_B -> "b"
        KeyEvent.KEYCODE_BUTTON_X -> "x"
        KeyEvent.KEYCODE_BUTTON_Y -> "y"
        KeyEvent.KEYCODE_BUTTON_L1 -> "epaule gauche"
        KeyEvent.KEYCODE_BUTTON_R1 -> "epaule droite"
        KeyEvent.KEYCODE_BUTTON_L2 -> "gachette gauche"
        KeyEvent.KEYCODE_BUTTON_R2 -> "gachette droite"
        KeyEvent.KEYCODE_BUTTON_START -> "menu"
        KeyEvent.KEYCODE_DPAD_UP -> "haut"
        KeyEvent.KEYCODE_DPAD_DOWN -> "bas"
        KeyEvent.KEYCODE_DPAD_LEFT -> "gauche"
        KeyEvent.KEYCODE_DPAD_RIGHT -> "droite"
        else -> null
    }

    private fun toucheDe(e: KeyEvent): String? = when (e.keyCode) {
        KeyEvent.KEYCODE_DPAD_LEFT -> "gauche"
        KeyEvent.KEYCODE_DPAD_RIGHT -> "droite"
        KeyEvent.KEYCODE_DPAD_UP -> "haut"
        KeyEvent.KEYCODE_DPAD_DOWN -> "bas"
        KeyEvent.KEYCODE_SPACE -> "espace"
        KeyEvent.KEYCODE_ENTER, KeyEvent.KEYCODE_NUMPAD_ENTER -> "entree"
        KeyEvent.KEYCODE_ESCAPE -> "echap"
        KeyEvent.KEYCODE_TAB -> "tab"
        KeyEvent.KEYCODE_FORWARD_DEL -> "suppr"
        KeyEvent.KEYCODE_DEL -> "retour"
        KeyEvent.KEYCODE_MOVE_HOME -> "debut"
        KeyEvent.KEYCODE_MOVE_END -> "fin"
        KeyEvent.KEYCODE_SHIFT_LEFT, KeyEvent.KEYCODE_SHIFT_RIGHT -> "maj"
        KeyEvent.KEYCODE_CTRL_LEFT, KeyEvent.KEYCODE_CTRL_RIGHT, KeyEvent.KEYCODE_META_LEFT, KeyEvent.KEYCODE_META_RIGHT -> "controle"
        KeyEvent.KEYCODE_ALT_LEFT, KeyEvent.KEYCODE_ALT_RIGHT -> "alt"
        else -> {
            val c = e.getUnicodeChar(0)
            val texte = if (c > 0) java.text.Normalizer.normalize(c.toChar().toString(), java.text.Normalizer.Form.NFD).replace(Regex("\\p{M}"), "").lowercase() else ""
            when {
                texte == "+" -> "plus"
                texte == "-" -> "moins"
                texte.length == 1 && texte[0] in 'a'..'z' || texte.length == 1 && texte[0] in '0'..'9' -> texte
                else -> null
            }
        }
    }

    /** Un événement de touche : une manette (bouton) ou un clavier (touche). Vrai s'il a servi. */
    fun clavier(e: KeyEvent): Boolean {
        val enfoncee = e.action == KeyEvent.ACTION_DOWN
        if (estManette(e.source)) {
            val nom = boutonDe(e.keyCode) ?: return false
            val ensemble = boutons.getOrPut(numeroDe(e.deviceId)) { mutableSetOf() }
            if (enfoncee) ensemble.add(nom) else ensemble.remove(nom)
            return true
        }
        val nom = toucheDe(e) ?: return false
        if (enfoncee) tenues.add(nom) else tenues.remove(nom)
        return true
    }

    /** Les leviers et la croix d'une manette (des événements de mouvement). */
    fun mouvement(e: MotionEvent): Boolean {
        if (!estManette(e.source) || e.action != MotionEvent.ACTION_MOVE) return false
        val n = numeroDe(e.deviceId)
        leviers[n] = floatArrayOf(e.getAxisValue(MotionEvent.AXIS_X), e.getAxisValue(MotionEvent.AXIS_Y), e.getAxisValue(MotionEvent.AXIS_HAT_X), e.getAxisValue(MotionEvent.AXIS_HAT_Y))
        return true
    }

    fun bouton(nom: String, numero: Int = 1): Boolean {
        if (nom in boutons[numero].orEmpty()) return true
        val l = leviers[numero] ?: return false
        return when (nom) {
            "gauche" -> l[2] < -0.5f
            "droite" -> l[2] > 0.5f
            "haut" -> l[3] < -0.5f
            "bas" -> l[3] > 0.5f
            else -> false
        }
    }

    fun axe(axe: String, numero: Int = 1): Double {
        val l = leviers[numero]
        val brut = if (l == null) 0.0 else (if (axe == "horizontal") l[0] else l[1]).toDouble()
        val v = if (kotlin.math.abs(brut) < 0.15) 0.0 else max(-1.0, min(1.0, brut))
        if (v != 0.0) return v
        val (moins, plus) = if (axe == "horizontal") "gauche" to "droite" else "haut" to "bas"
        return (if (bouton(plus, numero)) 1.0 else 0.0) - (if (bouton(moins, numero)) 1.0 else 0.0)
    }

    // ─── Le doigt ───
    // Les places sont gardées dans les coordonnées de la scène à l'écran ; la caméra les rend dans celles du monde.
    class Doigt(var pose: Boolean = false, var x: Double = 0.0, var y: Double = 0.0)
    val doigts = mutableMapOf<String, Doigt>()
    val etats = mutableMapOf<String, EtatScene>()
    fun etat(id: String): EtatScene = etats.getOrPut(id) { EtatScene() }
    private fun dansLeMonde(id: String, x: Double, y: Double): Map<String, Any?> {
        val e = etat(id)
        return fiche("x" to e.camX + x / e.camZ, "y" to e.camY + y / e.camZ)
    }
    fun sceneTouchee(id: String): Boolean = doigts[id]?.pose ?: false
    fun point(id: String): Map<String, Any?> = doigts[id].let { dansLeMonde(id, it?.x ?: 0.0, it?.y ?: 0.0) }
    /** « pour chaque doigt sur "niveau" » : les doigts posés (la souris enfoncée compte pour un), dans l'ordre de la pose. */
    fun doigtsPoses(id: String): List<Any?> = etat(id).poses.values.map { dansLeMonde(id, it.first, it.second) }
    fun poser(id: String, numero: Long, x: Double, y: Double) {
        etat(id).poses[numero] = x to y
        val d = doigts.getOrPut(id) { Doigt() }
        d.pose = true
        d.x = x
        d.y = y
    }
    fun lever(id: String, numero: Long) {
        val e = etat(id)
        e.poses.remove(numero)
        doigts[id]?.pose = e.poses.isNotEmpty()
    }

    // ─── Déplacer, rebondir (niveau 2) ───
    val cartes: Map<String, CarteTuiles> get() = CartesHumalis.toutes
    private val grilles = mutableMapOf<String, IntArray>()
    val placesDesCartes = mutableMapOf<String, Pair<Double, Double>>()
    fun cases(fichier: String, i: Int, couche: CoucheTuiles): IntArray =
        grilles.getOrPut("$fichier\u0000$i") { couche.donnees.split(',').map { it.toIntOrNull() ?: 0 }.toIntArray() }
    fun coin(f: Any?, phrase: String): CoinJeu {
        if (f !is Map<*, *>) throw ErreurHumalis("« $phrase » attend une fiche avec x et y, et largeur et hauteur ou rayon.")
        val r = f["rayon"]
        return if (r is Number) CoinJeu(nombre(f["x"]) - r.toDouble(), nombre(f["y"]) - r.toDouble(), 2 * r.toDouble(), 2 * r.toDouble(), r.toDouble())
        else CoinJeu(nombre(f["x"]), nombre(f["y"]), nombre(f["largeur"]), nombre(f["hauteur"]), null)
    }
    private fun resultat(b: CoinJeu, vx: Double, vy: Double): Map<String, Any?> =
        fiche("x" to (if (b.rayon != null) b.x + b.rayon else b.x), "y" to (if (b.rayon != null) b.y + b.rayon else b.y), "vx" to vx, "vy" to vy)
    /** « deplacer heros sans traverser la couche "murs" de "niveau1.tmj" » : avance en x, puis en y, sans entrer dans une case pleine. */
    fun deplacer(f: Any?, fichier: String, nomCouche: String): Map<String, Any?> {
        val b = coin(f, "deplacer")
        val m = f as Map<*, *>
        var vx = nombre(m["vx"])
        var vy = nombre(m["vy"])
        val carte = cartes[fichier]
        val i = carte?.couches?.indexOfFirst { it.nom == nomCouche } ?: -1
        if (carte == null || i < 0) throw ErreurHumalis("la carte « $fichier » n’a pas de couche « $nomCouche ».")
        val grille = cases(fichier, i, carte.couches[i])
        val (px, py) = placesDesCartes[fichier] ?: (0.0 to 0.0)
        val tl = carte.largeurTuile
        val th = carte.hauteurTuile
        fun pleine(c: Int, r: Int) = c >= 0 && r >= 0 && c < carte.colonnes && r < carte.lignes && grille[r * carte.colonnes + c] != 0
        fun colonne(x: Double) = kotlin.math.floor((x - px) / tl).toInt()
        fun rangee(y: Double) = kotlin.math.floor((y - py) / th).toInt()
        fun derniereColonne(x: Double) = kotlin.math.ceil((x - px) / tl).toInt() - 1
        fun derniereRangee(y: Double) = kotlin.math.ceil((y - py) / th).toInt() - 1
        val ecart = 1.0 / 60.0
        if (vx != 0.0) {
            val nx = b.x + vx * ecart
            val r0 = rangee(b.y)
            val r1 = derniereRangee(b.y + b.h)
            fun pleineDans(c: Int) = (r0..r1).any { pleine(c, it) }
            var arret: Double? = null
            if (vx > 0) {
                for (c in derniereColonne(b.x + b.l) + 1..derniereColonne(nx + b.l)) if (pleineDans(c)) { arret = c * tl + px - b.l; break }
            } else {
                for (c in colonne(b.x) - 1 downTo colonne(nx)) if (pleineDans(c)) { arret = (c + 1) * tl + px; break }
            }
            if (arret == null) b.x = nx else { b.x = arret; vx = 0.0 }
        }
        var sol = false
        if (vy != 0.0) {
            val ny = b.y + vy * ecart
            val c0 = colonne(b.x)
            val c1 = derniereColonne(b.x + b.l)
            fun pleineDans(r: Int) = (c0..c1).any { pleine(it, r) }
            var arret: Double? = null
            if (vy > 0) {
                for (r in derniereRangee(b.y + b.h) + 1..derniereRangee(ny + b.h)) if (pleineDans(r)) { arret = r * th + py - b.h; break }
            } else {
                for (r in rangee(b.y) - 1 downTo rangee(ny)) if (pleineDans(r)) { arret = (r + 1) * th + py; break }
            }
            if (arret == null) b.y = ny else { b.y = arret; sol = vy > 0; vy = 0.0 }
        }
        // « au_sol » s'écrit « auSol » dans une fiche, comme tout champ du programme.
        return resultat(b, vx, vy) + ("auSol" to sol)
    }
    /** « rebondir balle sur raquette » : sortie par le côté le moins enfoncé, la vitesse change de signe sur cet axe. */
    fun rebondir(f: Any?, obstacle: Any?): Map<String, Any?> {
        val a = coin(f, "rebondir")
        val o = coin(obstacle, "rebondir")
        val m = f as Map<*, *>
        var vx = nombre(m["vx"])
        var vy = nombre(m["vy"])
        val ex = min(a.x + a.l - o.x, o.x + o.l - a.x)
        val ey = min(a.y + a.h - o.y, o.y + o.h - a.y)
        if (ex >= 0 && ey >= 0) {
            if (ex < ey) {
                if (a.x + a.l / 2 < o.x + o.l / 2) { a.x = o.x - a.l; vx = -kotlin.math.abs(vx) } else { a.x = o.x + o.l; vx = kotlin.math.abs(vx) }
            } else if (a.y + a.h / 2 < o.y + o.h / 2) { a.y = o.y - a.h; vy = -kotlin.math.abs(vy) } else { a.y = o.y + o.h; vy = kotlin.math.abs(vy) }
        }
        return resultat(a, vx, vy)
    }

    // ─── La vibration (niveau 2) ───
    fun vibrer(duree: Double, numero: Int = 1) {
        val appareil = manettesVues.getOrNull(numero - 1)?.let { InputDevice.getDevice(it) } ?: return
        val ms = (max(0.0, min(5.0, duree)) * 1000).toLong()
        if (ms <= 0) return
        try {
            val effet = VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE)
            if (Build.VERSION.SDK_INT >= 31) {
                val gestionnaire: VibratorManager = appareil.vibratorManager
                for (id in gestionnaire.vibratorIds) gestionnaire.getVibrator(id).vibrate(effet)
            } else {
                @Suppress("DEPRECATION")
                val vibreur: Vibrator = appareil.vibrator
                if (vibreur.hasVibrator()) vibreur.vibrate(effet)
            }
        } catch (e: Exception) { }
    }

    // ─── Les collisions ───
    /** La physique (niveau 4, Physique.kt) : « touche » devient un vrai contact quand les deux fiches sont des corps. */
    @Volatile var contacts: ((Any?, Any?) -> Boolean?)? = null

    fun collision(a: Any?, b: Any?): Boolean {
        if (a !is Map<*, *> || b !is Map<*, *>) return false
        if (a["z"] is Number && b["z"] is Number) {
            contacts?.invoke(a, b)?.let { return it }
            // En 3d : des boîtes centrées (largeur, hauteur, profondeur) ou des sphères (rayon).
            val pa = doubleArrayOf(nombre(a["x"]), nombre(a["y"]), nombre(a["z"]))
            val pb = doubleArrayOf(nombre(b["x"]), nombre(b["y"]), nombre(b["z"]))
            val ea = doubleArrayOf(nombre(a["largeur"]) / 2, nombre(a["hauteur"]) / 2, nombre(a["profondeur"]) / 2)
            val eb = doubleArrayOf(nombre(b["largeur"]) / 2, nombre(b["hauteur"]) / 2, nombre(b["profondeur"]) / 2)
            val ra = a["rayon"] as? Number
            val rb = b["rayon"] as? Number
            if (ra != null && rb != null) return (0..2).sumOf { (pa[it] - pb[it]) * (pa[it] - pb[it]) } <= (ra.toDouble() + rb.toDouble()) * (ra.toDouble() + rb.toDouble())
            if (ra != null || rb != null) {
                val (ps, pk, ek, r) = if (ra != null) listOf(pa, pb, eb, doubleArrayOf(ra.toDouble())) else listOf(pb, pa, ea, doubleArrayOf(rb!!.toDouble()))
                return (0..2).sumOf { val c = max(pk[it] - ek[it], min(ps[it], pk[it] + ek[it])); (ps[it] - c) * (ps[it] - c) } <= r[0] * r[0]
            }
            return (0..2).all { kotlin.math.abs(pa[it] - pb[it]) <= ea[it] + eb[it] }
        }
        val n = { f: Map<*, *>, c: String -> nombre(f[c]) }
        val cercleA = a["rayon"] is Number
        val cercleB = b["rayon"] is Number
        if (cercleA && cercleB) {
            val dx = n(a, "x") - n(b, "x")
            val dy = n(a, "y") - n(b, "y")
            val r = n(a, "rayon") + n(b, "rayon")
            return dx * dx + dy * dy <= r * r
        }
        if (cercleA || cercleB) {
            val c = if (cercleA) a else b
            val r = if (cercleA) b else a
            val px = max(n(r, "x"), min(n(c, "x"), n(r, "x") + n(r, "largeur")))
            val py = max(n(r, "y"), min(n(c, "y"), n(r, "y") + n(r, "hauteur")))
            val dx = n(c, "x") - px
            val dy = n(c, "y") - py
            return dx * dx + dy * dy <= n(c, "rayon") * n(c, "rayon")
        }
        return n(a, "x") <= n(b, "x") + n(b, "largeur") && n(b, "x") <= n(a, "x") + n(a, "largeur") && n(a, "y") <= n(b, "y") + n(b, "hauteur") && n(b, "y") <= n(a, "y") + n(a, "hauteur")
    }

    fun collisions(elements: Any?, autre: Any?, contraire: Boolean): List<Any?> = liste(elements).filter { collision(it, autre) != contraire }

    // ─── Les sons ───
    private var poule: SoundPool? = null
    private val charges = mutableMapOf<String, Int>()
    private val prets = mutableSetOf<Int>()
    private val enAttente = mutableMapOf<Int, Float>()
    private var musique: MediaPlayer? = null
    private var sourceMusique: String? = null

    private fun pouleDeSons(): SoundPool = poule ?: SoundPool.Builder().setMaxStreams(8)
        .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
        .build().also { p ->
            poule = p
            p.setOnLoadCompleteListener { _, id, etat ->
                if (etat == 0) {
                    prets.add(id)
                    enAttente.remove(id)?.let { v -> p.play(id, v, v, 1, 0, 1f) }
                }
            }
        }

    private fun estAdresse(source: String) = source.startsWith("https://") || source.startsWith("http://")

    /** Un son court : plusieurs se superposent. Un fichier de l'application, ou une adresse téléchargée une fois. */
    // ─── La souris (niveau 3) : le doigt qui glisse sur une scène 3d ; le premier pas d'une image le prend ───
    var sourisCumul = doubleArrayOf(0.0, 0.0)
    private var sourisPas = doubleArrayOf(0.0, 0.0)
    fun prendreLaSouris(premier: Boolean) {
        sourisPas = if (premier) sourisCumul else doubleArrayOf(0.0, 0.0)
        if (premier) sourisCumul = doubleArrayOf(0.0, 0.0)
    }
    fun souris(axe: String): Double = (if (axe == "horizontal") sourisPas[0] else sourisPas[1]) * 0.2

    /** L'écouteur d'une scène 3d : la balance et le volume d'un son venu d'une fiche (niveau 3). */
    var ecouteur: ((Any?) -> Pair<Double, Double>)? = null

    /** Le son 3d (niveau 5G) : un son « depuis » une fiche, placé dans l'espace ; faux s'il n'a pas pu l'être. */
    @Volatile var sonSpatial: ((String, Double, Any) -> Boolean)? = null

    fun jouerSon(source: String, volume: Double = 1.0, depuis: Any? = null) {
        if (depuis != null && sonSpatial?.invoke(source, volume, depuis) == true) return
        // « depuis voiture » : la balance et la baisse avec la distance, calculées par Humalis (les mêmes partout).
        val (balance, force) = if (depuis != null) ecouteur?.invoke(depuis) ?: (0.0 to 1.0) else (0.0 to 1.0)
        val v = (max(0.0, min(1.0, volume)) * force).toFloat()
        val gauche = v * (1 - max(0.0, balance)).toFloat()
        val droite = v * (1 + min(0.0, balance)).toFloat()
        val p = pouleDeSons()
        val id = charges[source]
        if (id != null) {
            if (id in prets) p.play(id, gauche, droite, 1, 0, 1f) else enAttente[id] = v
            return
        }
        if (estAdresse(source)) {
            thread {
                try {
                    val fichier = java.io.File.createTempFile("son", ".audio", Appli.contexte.cacheDir)
                    URL(source).openStream().use { entree -> fichier.outputStream().use { entree.copyTo(it) } }
                    val nouveau = p.load(fichier.absolutePath, 1)
                    charges[source] = nouveau
                    enAttente[nouveau] = v
                } catch (e: Exception) {
                    android.util.Log.w("Humalis", "le son « $source » ne se télécharge pas : ${'$'}{e.message}")
                }
            }
            return
        }
        try {
            val nouveau = Appli.contexte.assets.openFd(source).use { p.load(it, 1) }
            charges[source] = nouveau
            enAttente[nouveau] = v
        } catch (e: Exception) {
            android.util.Log.w("Humalis", "le son « $source » est introuvable dans l'application.")
        }
    }

    fun jouerMusique(source: String, boucle: Boolean, volume: Double = 1.0) {
        val v = max(0.0, min(1.0, volume)).toFloat()
        if (sourceMusique != source || musique == null) {
            musique?.release()
            musique = MediaPlayer().apply {
                try {
                    if (estAdresse(source)) setDataSource(source) else Appli.contexte.assets.openFd(source).use { setDataSource(it.fileDescriptor, it.startOffset, it.length) }
                    setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
                    setOnPreparedListener { it.start() }
                    prepareAsync()
                } catch (e: Exception) {
                    android.util.Log.w("Humalis", "la musique « $source » est introuvable.")
                }
            }
            sourceMusique = source
        } else if (musique?.isPlaying == false) musique?.start()
        musique?.isLooping = boucle
        musique?.setVolume(v, v)
    }

    fun arreterMusique() {
        musique?.release()
        musique = null
        sourceMusique = null
    }

    // ─── Les couleurs et les images ───
    private val couleursSignalees = mutableSetOf<String>()
    fun couleur(texte: String?): Color? {
        if (texte == null) return Color(0xFF1D1D1F)
        val m = Regex("^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$").find(texte.trim())
        if (m == null) {
            if (couleursSignalees.add(texte)) android.util.Log.w("Humalis", "« $texte » n’est pas une couleur : écrivez \"#e63946\" (ou \"#e34\").")
            return null
        }
        val h = m.groupValues[1].let { if (it.length == 3) it.map { c -> "$c$c" }.joinToString("") else it }
        return Color(0xFF000000 or h.toLong(16))
    }

    private val images = mutableMapOf<String, ImageBitmap?>()
    fun image(source: String, redessiner: () -> Unit): ImageBitmap? {
        if (images.containsKey(source)) return images[source]
        images[source] = null
        thread {
            val octets = try {
                if (estAdresse(source)) URL(source).openStream().use { octetsBornes(it) } else Appli.contexte.assets.open(source).use { it.readBytes() }
            } catch (e: Exception) { null }
            images[source] = octets?.let { BitmapFactory.decodeByteArray(it, 0, it.size)?.asImageBitmap() }
            redessiner()
        }
        return null
    }

    /** Un morceau d'une image (une tuile, une case d'une bande), découpé une fois : rien ne déborde de la case voisine. */
    private val morceaux = mutableMapOf<String, ImageBitmap>()
    fun morceau(source: String, x: Int, y: Int, l: Int, h: Int, redessiner: () -> Unit): ImageBitmap? {
        val cle = "$source#$x,$y,$l,$h"
        morceaux[cle]?.let { return it }
        val image = image(source, redessiner) ?: return null
        if (x < 0 || y < 0 || l <= 0 || h <= 0 || x + l > image.width || y + h > image.height) return null
        val m = android.graphics.Bitmap.createBitmap(image.asAndroidBitmap(), x, y, l, h).asImageBitmap()
        morceaux[cle] = m
        return m
    }

    // ─── La boucle ───
    /** Augmente à chaque image d'une partie : la scène se redessine. */
    val tic = mutableLongStateOf(0L)
}

/** « a chaque image » : 60 pas par seconde sur l'horloge de l'écran ; rattrape 5 pas au plus, puis ralentit. */
suspend fun boucleDeJeu(actif: () -> Boolean, pas: suspend () -> Unit) {
    var dernier = -1L
    var reste = 0.0
    val duree = 1000.0 / 60.0
    while (true) {
        val t = withFrameNanos { it }
        if (dernier < 0) {
            dernier = t
            continue
        }
        reste += min((t - dernier) / 1_000_000.0, duree * 5)
        dernier = t
        var n = 0
        while (reste >= duree - 0.001 && n < 5) {
            reste -= duree
            n++
            if (!actif()) break
            JeuHumalis.prendreLaSouris(n == 1)
            val tPas = System.nanoTime() // @mesures
            pas()
            MesuresHumalis.noterLogique((System.nanoTime() - tPas) / 1_000_000.0) // @mesures
        }
        if (n == 5) reste = 0.0
        JeuHumalis.tic.longValue++
    }
}

/** Une scène : garde les proportions écrites et suit la largeur de la page ; redessinée quand ce qu'elle lit change,
 * à chaque image d'une partie, et 60 fois par seconde si elle a des animations ou des particules. */
@Composable
fun SceneHumalis(
    id: String,
    largeur: Double,
    hauteur: Double,
    description: String,
    fond: String? = null,
    boucle: Boolean = false,
    anime: Boolean = false,
    mesurer: Boolean = false, // @mesures
    touche: (() -> Unit)? = null,
    formes: () -> List<FormeJeu>,
) {
    val mesure = rememberTextMeasurer()
    val focus = remember { FocusRequester() }
    val vue = LocalView.current
    val images = remember { mutableLongStateOf(0L) }
    val horloge = remember { mutableLongStateOf(0L) }
    val etat = JeuHumalis.etat(id)
    DisposableEffect(vue) {
        vue.setOnGenericMotionListener { _, e -> JeuHumalis.mouvement(e) }
        onDispose {
            vue.setOnGenericMotionListener(null)
            JeuHumalis.doigts[id]?.pose = false
            etat.poses.clear()
            JeuHumalis.tenues.clear()
        }
    }
    LaunchedEffect(Unit) { try { focus.requestFocus() } catch (e: IllegalStateException) { } }
    // L'horloge de la scène : 60 pas par seconde, 5 au plus par image affichée.
    if (anime) LaunchedEffect(id) {
        val duree = 1000.0 / 60.0
        while (true) {
            val t = withFrameNanos { it }
            if (etat.dernier >= 0) {
                etat.reste += min((t - etat.dernier) / 1_000_000.0, duree * 5)
                var n = 0
                while (etat.reste >= duree - 0.001 && n < 5) {
                    etat.reste -= duree
                    n++
                    avancerScene(etat, formes())
                }
                if (n == 5) etat.reste = 0.0
            }
            etat.dernier = t
            horloge.longValue++
        }
    }
    Canvas(
        Modifier.fillMaxWidth().aspectRatio((largeur / hauteur).toFloat()).clipToBounds()
            .semantics { contentDescription = description; testTag = id }
            .focusRequester(focus).focusable()
            .onPreviewKeyEvent { JeuHumalis.clavier(it.nativeKeyEvent) }
            .pointerInput(id) {
                awaitPointerEventScope {
                    while (true) {
                        val evenement = awaitPointerEvent()
                        for (c in evenement.changes) {
                            if (c.pressed) {
                                val etait = JeuHumalis.doigts[id]?.pose ?: false
                                JeuHumalis.poser(id, c.id.value, c.position.x * largeur / max(1, size.width), c.position.y * hauteur / max(1, size.height))
                                if (!etait) touche?.invoke()
                            } else JeuHumalis.lever(id, c.id.value)
                        }
                    }
                }
            },
    ) {
        if (boucle) JeuHumalis.tic.longValue
        if (anime) horloge.longValue
        images.longValue
        val tDessin = if (mesurer) System.nanoTime() else 0L // @mesures
        val liste = formes()
        cameraDe(etat, liste, largeur, hauteur)
        for (f in liste) if (f.genre == 'u') JeuHumalis.placesDesCartes[f.carte] = f.x to f.y
        val echelle = (size.width / largeur).toFloat()
        scale(echelle, echelle, pivot = Offset.Zero) {
            fond?.let { JeuHumalis.couleur(it) }?.let { drawRect(it, Offset.Zero, Size(largeur.toFloat(), hauteur.toFloat())) }
            scale(etat.camZ.toFloat(), etat.camZ.toFloat(), pivot = Offset.Zero) {
                translate(-etat.camX.toFloat(), -etat.camY.toFloat()) {
                    dessinerFormesScene(liste, etat, mesure, doubleArrayOf(etat.camX, etat.camY, largeur / etat.camZ, hauteur / etat.camZ), 1.0 / max(0.01, echelle * etat.camZ)) { images.longValue++ }
                }
            }
        }
        // Les vues de dessus (I3) : toute la scène (ou le monde de la caméra) réduite dans sa case, et un cadre blanc
        // autour de ce que voit la caméra. La case est posée par « par-dessus la scene » (CaseVueDessusHumalis).
        val monde = liste.lastOrNull { it.genre == 'k' }
        val ml = max(1.0, monde?.l ?: largeur)
        val mh = max(1.0, monde?.h ?: hauteur)
        for (f in liste) {
            if (f.genre != 'd') continue
            val n = CasesVueDessusHumalis.cadre(id, f.q) ?: continue
            val rx = n[0] * size.width; val ry = n[1] * size.height; val rl = n[2] * size.width; val rh = n[3] * size.height
            if (rl <= 0f || rh <= 0f) continue
            clipRect(rx, ry, rx + rl, ry + rh) {
                drawRect(fond?.let { JeuHumalis.couleur(it) } ?: Color(0xB810141A), Offset(rx, ry), Size(rl, rh))
                val s = min(rl / ml.toFloat(), rh / mh.toFloat())
                translate(rx + (rl - ml.toFloat() * s) / 2, ry + (rh - mh.toFloat() * s) / 2) {
                    scale(s, s, pivot = Offset.Zero) {
                        dessinerFormesScene(liste, etat, mesure, doubleArrayOf(0.0, 0.0, ml, mh), 1.0 / max(0.01, s.toDouble())) { images.longValue++ }
                        drawRect(Color.White, Offset(etat.camX.toFloat(), etat.camY.toFloat()), Size((largeur / etat.camZ).toFloat(), (hauteur / etat.camZ).toFloat()), style = Stroke(width = 2f / s))
                    }
                }
            }
        }
        // @mesures:debut
        if (mesurer) {
            val appels = liste.count { it.genre != 'k' && it.genre != 'd' }
            MesuresHumalis.enregistrerImage(id, (System.nanoTime() - tDessin) / 1_000_000.0, appels, 0, 0L)
        }
        // @mesures:fin
    }
}

/** Les formes d'une scène dans le repère déjà posé, dans l'ordre du dessin ; « vue » : ce qui est visible (x, y, l, h). */
private fun DrawScope.dessinerFormesScene(liste: List<FormeJeu>, etat: EtatScene, mesure: androidx.compose.ui.text.TextMeasurer, vue: DoubleArray, pixel: Double, redessiner: () -> Unit) {
    val rangs = mutableMapOf<Int, Int>()
    for (f in liste) {
        when (f.genre) {
            'k', 'd' -> {}
            'u' -> dessinerTuiles(f, vue, pixel, redessiner)
            'p' -> {
                val rang = rangs[f.q] ?: 0
                rangs[f.q] = rang + 1
                etat.sources["${'$'}{f.q}:$rang"]?.let { dessinerParticules(it.particules) }
            }
            else -> dessinerForme(f, mesure, etat, redessiner)
        }
    }
    if (etat.orphelines.isNotEmpty()) dessinerParticules(etat.orphelines)
}

/** La caméra : le coin du monde montré en haut à gauche, et le zoom. Sans caméra, le monde est la scène. */
private fun cameraDe(etat: EtatScene, liste: List<FormeJeu>, largeur: Double, hauteur: Double) {
    val cam = liste.lastOrNull { it.genre == 'k' }
    if (cam == null) {
        etat.camX = 0.0; etat.camY = 0.0; etat.camZ = 1.0
        return
    }
    val z = max(0.01, cam.z)
    val vl = largeur / z
    val vh = hauteur / z
    val b = JeuHumalis.coin(cam.suivi, "camera qui suit")
    fun borne(centre: Double, vue: Double, monde: Double) = if (monde <= vue) (monde - vue) / 2 else max(0.0, min(monde - vue, centre - vue / 2))
    etat.camX = borne(b.x + b.l / 2, vl, cam.l)
    etat.camY = borne(b.y + b.h / 2, vh, cam.h)
    etat.camZ = z
}

/** Un pas de la scène (60 par seconde) : les sources lancent leurs gerbes, les particules vivent. */
private fun avancerScene(etat: EtatScene, liste: List<FormeJeu>) {
    etat.pas++
    val vues = mutableSetOf<String>()
    val compte = mutableMapOf<Int, Int>()
    for (f in liste) {
        if (f.genre != 'p') continue
        val rang = compte[f.q] ?: 0
        compte[f.q] = rang + 1
        val cle = "${'$'}{f.q}:$rang"
        vues.add(cle)
        val source = etat.sources.getOrPut(cle) { SourceJeu() }
        val duree = max(1.0 / 60.0, f.duree)
        if (etat.pas - source.derniere < duree * 60) continue
        val couleur = JeuHumalis.couleur(f.couleur ?: "#ffffff") ?: continue
        source.derniere = etat.pas
        val n = max(0, min(1000, f.nombre.toInt()))
        repeat(n) {
            val angle = etat.hasard() * Math.PI * 2
            val vitesse = 60 + etat.hasard() * 120
            source.particules.add(ParticuleJeu(f.x, f.y, cosinusExactHumalis(angle) * vitesse, sinusExactHumalis(angle) * vitesse, duree, couleur))
        }
    }
    val parties = etat.sources.keys.filter { it !in vues }
    for (cle in parties) etat.orphelines.addAll(etat.sources.remove(cle)!!.particules)
    fun vivre(l: MutableList<ParticuleJeu>) {
        for (p in l) {
            p.x += p.vx / 60
            p.y += p.vy / 60
            p.age += 1.0 / 60.0
        }
        l.removeAll { it.age >= it.duree }
    }
    for (source in etat.sources.values) vivre(source.particules)
    vivre(etat.orphelines)
}

private fun DrawScope.dessinerParticules(liste: List<ParticuleJeu>) {
    for (p in liste) drawRect(p.couleur, Offset((p.x - 2).toFloat(), (p.y - 2).toFloat()), Size(4f, 4f), alpha = max(0.0, 1 - p.age / p.duree).toFloat())
}

/** Les tuiles visibles d'une carte de Tiled, couche après couche. */
private fun DrawScope.dessinerTuiles(f: FormeJeu, vue: DoubleArray, pixel: Double, redessiner: () -> Unit) {
    val carte = JeuHumalis.cartes[f.carte] ?: return
    val tl = carte.largeurTuile
    val th = carte.hauteurTuile
    val vl = vue[2]
    val vh = vue[3]
    val plusHaute = carte.jeux.maxOfOrNull { kotlin.math.ceil(it.hauteurTuile / th).toInt() - 1 } ?: 0
    val c0 = max(0, kotlin.math.floor((vue[0] - f.x) / tl).toInt())
    val c1 = min(carte.colonnes - 1, kotlin.math.floor((vue[0] + vl - f.x) / tl).toInt())
    val r0 = max(0, kotlin.math.floor((vue[1] - f.y) / th).toInt())
    val r1 = min(carte.lignes - 1, kotlin.math.floor((vue[1] + vh - f.y) / th).toInt() + max(0, plusHaute))
    if (c0 > c1 || r0 > r1) return
    carte.couches.forEachIndexed { i, couche ->
        if (!couche.visible || couche.opacite <= 0) return@forEachIndexed
        val cases = JeuHumalis.cases(f.carte, i, couche)
        for (r in r0..r1) {
            for (c in c0..c1) {
                val n = cases[r * carte.colonnes + c]
                if (n == 0) continue
                val jeu = carte.jeux.lastOrNull { it.premier <= n } ?: continue
                val k = n - jeu.premier
                val sx = jeu.marge + (k % jeu.colonnes) * (jeu.largeurTuile + jeu.espacement)
                val sy = jeu.marge + (k / jeu.colonnes) * (jeu.hauteurTuile + jeu.espacement)
                val tuile = JeuHumalis.morceau(jeu.image, sx.toInt(), sy.toInt(), jeu.largeurTuile.toInt(), jeu.hauteurTuile.toInt(), redessiner) ?: continue
                // Les places en virgule : la tuile est déplacée, puis dessinée à sa taille ; un pixel d'écran de plus évite les fines lignes.
                translate((f.x + c * tl).toFloat(), (f.y + (r + 1) * th - jeu.hauteurTuile).toFloat()) {
                    scale(((jeu.largeurTuile + pixel) / jeu.largeurTuile).toFloat(), ((jeu.hauteurTuile + pixel) / jeu.hauteurTuile).toFloat(), pivot = Offset.Zero) {
                        drawImage(tuile, IntOffset.Zero, IntSize(tuile.width, tuile.height), IntOffset.Zero, IntSize(tuile.width, tuile.height), alpha = couche.opacite.toFloat(), filterQuality = FilterQuality.None)
                    }
                }
            }
        }
    }
}

private fun DrawScope.dessinerForme(f: FormeJeu, mesure: androidx.compose.ui.text.TextMeasurer, etat: EtatScene, redessiner: () -> Unit) {
    val alpha = max(0.0, min(1.0, f.opacite)).toFloat()
    val centre = when (f.genre) {
        'r', 'i', 'a' -> Offset((f.x + f.l / 2).toFloat(), (f.y + f.h / 2).toFloat())
        'l' -> Offset(((f.x + f.x2) / 2).toFloat(), ((f.y + f.y2) / 2).toFloat())
        else -> Offset(f.x.toFloat(), f.y.toFloat())
    }
    withTransform({ if (f.angle != 0.0) rotateRad(f.angle.toFloat(), centre) }) {
        when (f.genre) {
            'r' -> JeuHumalis.couleur(f.couleur)?.let { drawRect(it, Offset(f.x.toFloat(), f.y.toFloat()), Size(max(0.0, f.l).toFloat(), max(0.0, f.h).toFloat()), alpha = alpha) }
            'c' -> JeuHumalis.couleur(f.couleur)?.let { drawCircle(it, max(0.0, f.r).toFloat(), Offset(f.x.toFloat(), f.y.toFloat()), alpha = alpha) }
            'l' -> JeuHumalis.couleur(f.couleur)?.let { drawLine(it, Offset(f.x.toFloat(), f.y.toFloat()), Offset(f.x2.toFloat(), f.y2.toFloat()), strokeWidth = ${EPAISSEUR_LIGNE}f, cap = StrokeCap.Round, alpha = alpha) }
            't' -> JeuHumalis.couleur(f.couleur)?.let { drawText(mesure, f.texte, Offset(f.x.toFloat(), f.y.toFloat()), TextStyle(color = it.copy(alpha = alpha), fontSize = (f.taille / density / fontScale).sp)) }
            'i' -> {
                val source = f.source ?: return@withTransform
                val image = JeuHumalis.image(source, redessiner) ?: return@withTransform
                if (f.total > 0) {
                    // La planche : des cases côte à côte ; après la dernière, on reprend au début.
                    val cote = image.width / f.total
                    val k = ((f.kase.toInt() - 1) % f.total + f.total) % f.total
                    drawImage(image, IntOffset(k * cote, 0), IntSize(cote, image.height), IntOffset(f.x.toInt(), f.y.toInt()), IntSize(f.l.toInt(), f.h.toInt()), alpha = alpha)
                } else {
                    drawImage(image, IntOffset.Zero, IntSize(image.width, image.height), IntOffset(f.x.toInt(), f.y.toInt()), IntSize(f.l.toInt(), f.h.toInt()), alpha = alpha)
                }
            }
            'a' -> {
                // Une bande d'images : chaque case a les proportions de la taille écrite.
                val source = f.source ?: return@withTransform
                val image = JeuHumalis.image(source, redessiner) ?: return@withTransform
                if (f.l <= 0 || f.h <= 0) return@withTransform
                val cote = image.height * f.l / f.h
                val total = max(1, (image.width / cote + 1e-6).toInt())
                val a = max(1, f.ka.toInt())
                val b = max(a, f.kb.toInt())
                val k = min(total, a + (etat.pas * max(0.0, f.vitesse) / 60).toInt() % (b - a + 1))
                val case = JeuHumalis.morceau(source, ((k - 1) * cote).toInt(), 0, cote.toInt(), image.height, redessiner) ?: return@withTransform
                drawImage(case, IntOffset.Zero, IntSize(case.width, case.height), IntOffset(f.x.toInt(), f.y.toInt()), IntSize(f.l.toInt(), f.h.toInt()), alpha = alpha, filterQuality = FilterQuality.None)
            }
        }
    }
}

// ─── L'interface par-dessus une scène (I1 à I3) ───

${vueDessusKotlin()}
/**
 * Les cadres posés à l'écran, dans la fenêtre : chaque scène qui a « par-dessus la scene », et chaque case de vue de
 * dessus (« <id de la scène>#<rang> »). Lus par Compose (la 2d se redessine quand ils bougent) et, en parts de la
 * scène, par le fil du dessin OpenGL.
 */
object CasesVueDessusHumalis {
    val scenes = mutableStateMapOf<String, Rect>()
    val cases = mutableStateMapOf<String, Rect>()
    private val pourGl = java.util.concurrent.ConcurrentHashMap<String, FloatArray>()
    /** Le cadre d'une case en parts de la scène (x, y, largeur, hauteur), ou null tant qu'elle n'est pas posée. */
    fun cadre(scene: String, rang: Int): FloatArray? {
        val s = scenes[scene] ?: return null
        val c = cases["$scene#$rang"] ?: return null
        if (s.width <= 0f || s.height <= 0f) return null
        return floatArrayOf((c.left - s.left) / s.width, (c.top - s.top) / s.height, c.width / s.width, c.height / s.height)
    }
    /** La même chose, lue sur le fil du dessin. */
    fun cadreGl(scene: String, rang: Int): FloatArray? = pourGl["$scene#$rang"]
    private fun recalculer(scene: String) {
        for (cle in cases.keys.filter { it.startsWith("$scene#") }) {
            val rang = cle.substringAfterLast('#').toIntOrNull() ?: continue
            val n = cadre(scene, rang)
            if (n != null) pourGl[cle] = n else pourGl.remove(cle)
        }
    }
    fun publierScene(scene: String, cadre: Rect) {
        if (scenes[scene] != cadre) { scenes[scene] = cadre; recalculer(scene) }
    }
    fun publierCase(scene: String, rang: Int, cadre: Rect) {
        if (cases["$scene#$rang"] != cadre) { cases["$scene#$rang"] = cadre; recalculer(scene) }
    }
    fun retirerCase(scene: String, rang: Int) {
        cases.remove("$scene#$rang")
        pourGl.remove("$scene#$rang")
    }
}

/**
 * « par-dessus la scene » : posé au-dessus de la scène (dans la même Box, matchParentSize). Une marge de
 * ${MARGE_PAR_DESSUS} dp, et au moins la part de la zone sûre (encoche, barres du système) qui recouvre la scène.
 */
@Composable
fun ParDessusHumalis(scene: String, modifier: Modifier = Modifier, contenu: @Composable ColumnScope.() -> Unit) {
    val densite = LocalDensity.current
    val vue = LocalView.current
    val zone = WindowInsets.safeDrawing
    var cadre by remember { mutableStateOf(Rect.Zero) }
    val marge = with(densite) { ${MARGE_PAR_DESSUS}.dp.toPx() }
    val haut = max(marge, zone.getTop(densite) - cadre.top)
    val bas = max(marge, cadre.bottom - (vue.rootView.height - zone.getBottom(densite)))
    val gauche = max(marge, zone.getLeft(densite, LayoutDirection.Ltr) - cadre.left)
    val droite = max(marge, cadre.right - (vue.rootView.width - zone.getRight(densite, LayoutDirection.Ltr)))
    Column(
        modifier
            .onGloballyPositioned { c -> cadre = c.boundsInWindow(); CasesVueDessusHumalis.publierScene(scene, cadre) }
            .semantics { isTraversalGroup = true }
            .padding(with(densite) { PaddingValues(gauche.toDp(), haut.toDp(), droite.toDp(), bas.toDp()) }),
        verticalArrangement = Arrangement.spacedBy(${ESPACE_PAR_DESSUS}.dp),
        content = contenu,
    )
}

/**
 * Une rangée de places : celles du haut et du bas à la hauteur de leur contenu, celle du milieu prend le reste. Chaque
 * rangée est un groupe de lecture : TalkBack lit le haut, puis le milieu, puis le bas (\`rang\` 0, 1, 2).
 */
@Composable
fun ColumnScope.RangeeHumalis(milieu: Boolean = false, rang: Int, contenu: @Composable BoxScope.() -> Unit) {
    Box(
        (if (milieu) Modifier.fillMaxWidth().weight(1f) else Modifier.fillMaxWidth())
            .semantics { isTraversalGroup = true; traversalIndex = rang.toFloat() },
        content = contenu,
    )
}

/**
 * Une des neuf places : ses éléments empilés du bord vers le centre ; TalkBack les lit dans l'ordre écrit, et les places
 * d'une rangée de gauche à droite (\`rang\` 0, 1, 2) quelle que soit leur taille.
 */
@Composable
fun BoxScope.PlaceHumalis(alignement: Alignment, horizontal: Alignment.Horizontal, rang: Int, contenu: @Composable ColumnScope.() -> Unit) {
    // Les places des côtés tiennent dans le tiers de la largeur (une barre de progression n'y prend pas toute la rangée) ;
    // celles du centre, dans toute la largeur, comme la colonne du centre du web.
    Column(
        Modifier.align(alignement).fillMaxWidth(if (horizontal == Alignment.CenterHorizontally) 1f else 1f / 3f)
            // Au milieu, le contenu plus haut que la place qui reste déborde (centré) au lieu d'être coupé.
            .then(if (alignement == Alignment.Center || alignement == Alignment.CenterStart || alignement == Alignment.CenterEnd) Modifier.wrapContentHeight(unbounded = true) else Modifier)
            .semantics { isTraversalGroup = true; traversalIndex = rang.toFloat() },
        verticalArrangement = Arrangement.spacedBy(${ESPACE_PAR_DESSUS}.dp),
        horizontalAlignment = horizontal,
        content = contenu,
    )
}

/**
 * La case d'une vue de dessus (« vue de dessus de 160 par 160 en bas a gauche ») : une part de la scène ; la scène y
 * dessine sa seconde passe. Son cadre est publié tant qu'elle est à l'écran.
 */
@Composable
fun CaseVueDessusHumalis(scene: String, rang: Int, largeur: Double, hauteur: Double, largeurScene: Double) {
    val densite = LocalDensity.current
    val l = with(densite) { ((CasesVueDessusHumalis.scenes[scene]?.width ?: 0f) * (largeur / largeurScene).toFloat()).toDp() }
    DisposableEffect(scene, rang) { onDispose { CasesVueDessusHumalis.retirerCase(scene, rang) } }
    Box(
        Modifier.size(l, l * (hauteur / largeur).toFloat())
            .border(2.dp, Color.White.copy(alpha = 0.85f), RoundedCornerShape(4.dp))
            .onGloballyPositioned { c -> CasesVueDessusHumalis.publierCase(scene, rang, c.boundsInWindow()) }
            .semantics { contentDescription = "Vue de dessus"; role = Role.Image },
    )
}
`;
