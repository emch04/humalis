/**
 * Les jeux sur Android (plan 2026-12-01-jeux-et-gpu) : `Jeux.kt` (la scène dans un Canvas Compose, la
 * boucle de 60 pas par seconde sur withFrameNanos, le clavier et les boutons de manette par les
 * événements de touche, les leviers par les événements de mouvement, le doigt, les sons par SoundPool
 * et MediaPlayer). Mêmes règles que le web (src/cibles/commun/jeux-web.ts).
 */
import { EPAISSEUR_LIGNE } from '../../ri/jeux.js';

export const JEUX_KT = String.raw`// Produit par Humalis : les scènes, « a chaque image », le clavier, les manettes, le doigt et les sons.
package PAQUET

import android.graphics.BitmapFactory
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
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.rotateRad
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.drawscope.withTransform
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

/** Une forme d'une scène, dans les coordonnées de la scène (« r » rectangle, « c » cercle, « l » ligne, « t » texte, « i » image). */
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
)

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
    class Doigt(var pose: Boolean = false, var x: Double = 0.0, var y: Double = 0.0)
    val doigts = mutableMapOf<String, Doigt>()
    fun sceneTouchee(id: String): Boolean = doigts[id]?.pose ?: false
    fun point(id: String): Map<String, Any?> = doigts[id].let { fiche("x" to (it?.x ?: 0.0), "y" to (it?.y ?: 0.0)) }

    // ─── Les collisions ───
    fun collision(a: Any?, b: Any?): Boolean {
        if (a !is Map<*, *> || b !is Map<*, *>) return false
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
    fun jouerSon(source: String, volume: Double = 1.0) {
        val v = max(0.0, min(1.0, volume)).toFloat()
        val p = pouleDeSons()
        val id = charges[source]
        if (id != null) {
            if (id in prets) p.play(id, v, v, 1, 0, 1f) else enAttente[id] = v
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
                if (estAdresse(source)) URL(source).openStream().use { it.readBytes() } else Appli.contexte.assets.open(source).use { it.readBytes() }
            } catch (e: Exception) { null }
            images[source] = octets?.let { BitmapFactory.decodeByteArray(it, 0, it.size)?.asImageBitmap() }
            redessiner()
        }
        return null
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
            pas()
        }
        if (n == 5) reste = 0.0
        JeuHumalis.tic.longValue++
    }
}

/** Une scène : garde les proportions écrites et suit la largeur de la page ; redessinée quand ce qu'elle lit change. */
@Composable
fun SceneHumalis(
    id: String,
    largeur: Double,
    hauteur: Double,
    description: String,
    fond: String? = null,
    boucle: Boolean = false,
    touche: (() -> Unit)? = null,
    formes: () -> List<FormeJeu>,
) {
    val mesure = rememberTextMeasurer()
    val focus = remember { FocusRequester() }
    val vue = LocalView.current
    val images = remember { mutableLongStateOf(0L) }
    DisposableEffect(vue) {
        vue.setOnGenericMotionListener { _, e -> JeuHumalis.mouvement(e) }
        onDispose {
            vue.setOnGenericMotionListener(null)
            JeuHumalis.doigts[id]?.pose = false
            JeuHumalis.tenues.clear()
        }
    }
    LaunchedEffect(Unit) { try { focus.requestFocus() } catch (e: IllegalStateException) { } }
    Canvas(
        Modifier.fillMaxWidth().aspectRatio((largeur / hauteur).toFloat()).clipToBounds()
            .semantics { contentDescription = description; testTag = id }
            .focusRequester(focus).focusable()
            .onPreviewKeyEvent { JeuHumalis.clavier(it.nativeKeyEvent) }
            .pointerInput(id) {
                awaitEachGesture {
                    val premier = awaitFirstDown()
                    val doigt = JeuHumalis.doigts.getOrPut(id) { JeuHumalis.Doigt() }
                    fun placer(p: Offset) {
                        doigt.x = p.x * largeur / max(1, size.width)
                        doigt.y = p.y * hauteur / max(1, size.height)
                    }
                    placer(premier.position)
                    doigt.pose = true
                    touche?.invoke()
                    while (true) {
                        val evenement = awaitPointerEvent()
                        val change = evenement.changes.firstOrNull { it.id == premier.id } ?: break
                        if (!change.pressed) break
                        placer(change.position)
                    }
                    doigt.pose = false
                }
            },
    ) {
        if (boucle) JeuHumalis.tic.longValue
        images.longValue
        val echelle = (size.width / largeur).toFloat()
        scale(echelle, echelle, pivot = Offset.Zero) {
            fond?.let { JeuHumalis.couleur(it) }?.let { drawRect(it, Offset.Zero, Size(largeur.toFloat(), hauteur.toFloat())) }
            for (f in formes()) dessinerForme(f, mesure) { images.longValue++ }
        }
    }
}

private fun DrawScope.dessinerForme(f: FormeJeu, mesure: androidx.compose.ui.text.TextMeasurer, redessiner: () -> Unit) {
    val alpha = max(0.0, min(1.0, f.opacite)).toFloat()
    val centre = when (f.genre) {
        'r', 'i' -> Offset((f.x + f.l / 2).toFloat(), (f.y + f.h / 2).toFloat())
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
        }
    }
}
`;
