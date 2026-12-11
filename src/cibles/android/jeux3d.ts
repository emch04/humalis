/**
 * La 3D sur Android (niveau 3 des jeux, plan 2026-12-01-jeux-niveaux-2-3) : `Jeux3D.kt`, le même moteur de rendu que
 * le web (src/cibles/commun/jeux3d-web.ts), sur OpenGL ES 3.0, avec les mêmes programmes GLSL (WebGL 2 et OpenGL
 * ES 3.0 parlent la même langue). La scène vit dans une GLSurfaceView ; ce qu'elle dessine est relu à chaque image
 * sur le fil de l'interface, puis passé au fil du dessin.
 */
import { FLOU_DEFAUT, GLSL_CIEL_PIXELS_HD, GLSL_COPIE_PIXELS_HD, GLSL_PIXELS_HD, GLSL_PIXELS_R1_HD } from '../commun/rendu-realiste.js';
import { UNITES_SONDES, versIndirecte } from '../commun/lumiere-indirecte.js';
import { glslSuitSoleil, glslRayonsSuitSoleil, glslCopieSondes, BUDGET_SUIT, REGLAGES_SUIT, PONCTUELLES_SUIT, GROUPE_SUIT } from '../commun/suit-soleil.js';
import { CASES_EAU, GLSL_EAU_PIXELS, GLSL_EAU_PIXELS_HD, GLSL_EAU_SOMMETS } from '../commun/eau.js';
import { GLSL_RAYONS_PIXELS, glslRayonsComposition } from '../commun/rayons.js';
import { UNITES_LIEUX, versReflets } from '../commun/reflets.js';
import { RUGOSITE_VERNIS, TAILLE_MATIERE_FINE, remplacementsFines } from '../commun/matieres-fines.js';
import { LUMIERES_STUDIO_MAX, remplacementsStudio } from '../commun/lumieres-studio.js';
import { remplacementsVent } from '../commun/vent.js';
import { GLSL_EAU_PIXELS_HD_VENT, GLSL_EAU_PIXELS_VENT, GLSL_EAU_SOMMETS_VENT } from '../commun/eau.js';
import { CASCADES_OMBRES, CIEL, GLSL_CIEL_PIXELS, GLSL_CIEL_SOMMETS, GLSL_COPIE_PIXELS, GLSL_COPIE_SOMMETS, GLSL_OMBRE_PIXELS, GLSL_OMBRE_PIXELS_DECOUPE, GLSL_OMBRE_SOMMETS, GLSL_OMBRE_SOMMETS_DECOUPE, GLSL_OMBRE_SOMMETS_INSTANCES, GLSL_OMBRE_SOMMETS_INSTANCES_DECOUPE, GLSL_OMBRE_SOMMETS_PEAU, GLSL_OMBRE_SOMMETS_PEAU_DECOUPE, GLSL_PIXELS, GLSL_PIXELS_R1, GLSL_SOMMETS, GLSL_SOMMETS_INSTANCES, GLSL_SOMMETS_INSTANCES_R1, GLSL_SOMMETS_PEAU, GLSL_SOMMETS_PEAU_R1, GLSL_SOMMETS_R1, LUMIERES_MAX, OS_MAX, TAILLE_MATIERE, TAILLE_OMBRE } from '../commun/nuanceurs.js';
import { MARGE_LOD, PORTEE_INSTANCES_DEFAUT } from '../commun/instances3d.js';
import { BUDGET_ENVOI_GPU_MS, BUDGET_ENVOI_GPU_OCTETS, MARGE_DECHARGEMENT_ZONE, RAYON_DECOR, SEUIL_TRANCHE_TEXTURE } from '../commun/zones3d.js';

const texteKt = (t: string) => JSON.stringify(t).replace(/\$/g, '${"$"}');
/** Un nombre écrit en Double pour Kotlin : 1 devient 1.0 (Math.pow n'accepte pas d'entier). */
const doubleKt = (v: number) => (Number.isInteger(v) ? `${v}.0` : String(v));
/** Un nombre écrit en Float pour Kotlin : « 0.81f », « 1.0f ». */
const floatKt = (v: number) => `${Number.isInteger(v) ? `${v}.0` : v}f`;
/** Un entier écrit pour Kotlin. */
const entierKt = (v: number) => String(Math.trunc(v));

export const JEUX3D_KT = String.raw`// Produit par Humalis : la 3d (modèles glTF convertis, formes, lumières, caméra), dessinée avec OpenGL ES 3.0.
package PAQUET

import android.graphics.BitmapFactory
import android.opengl.GLES30
import android.opengl.GLSurfaceView
import android.opengl.GLUtils
import android.view.MotionEvent
import android.view.View
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.testTag
import androidx.compose.ui.viewinterop.AndroidView
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.FloatBuffer
import java.nio.IntBuffer
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.ConcurrentLinkedQueue
import java.util.concurrent.Executors
import javax.microedition.khronos.egl.EGLConfig
import javax.microedition.khronos.opengles.GL10
import kotlin.math.acos
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.math.tan

// @indirecte:debut
/** Un demi-flottant en nombre, et l'inverse (la lumière indirecte se range en demi-flottants). */
private fun depuisDemi(h: Int): Float {
    val s = if ((h and 0x8000) != 0) -1f else 1f
    val e = (h shr 10) and 0x1f
    val f = (h and 0x3ff).toFloat()
    if (e == 0) return s * f * 5.960464477539063e-8f
    if (e == 0x1f) return s * Float.POSITIVE_INFINITY
    return s * (1 + f / 1024f) * Math.pow(2.0, (e - 15).toDouble()).toFloat()
}
private fun versDemi(v: Float): Int {
    val x = java.lang.Float.floatToRawIntBits(v)
    val signe = (x ushr 16) and 0x8000
    val e = ((x ushr 23) and 0xff) - 112
    val m = x and 0x7fffff
    if (e >= 0x1f) return signe or 0x7c00
    if (e <= 0) return if (e < -10) signe else signe or ((((m or 0x800000) shr (1 - e)) + 0x1000) shr 13)
    val d = signe or (e shl 10) or (m shr 13)
    return if ((m and 0x1000) != 0) d + 1 else d
}

/**
 * La lumière indirecte cuite (.hlum, palier R3) : la grille de sondes dans quatre textures 3D (rouge, vert, bleu en
 * demi-flottants, puis part de ciel et vie), et les heures cuites mêlées quand l'heure du ciel change.
 */
class SondesHumalis private constructor(private val origine: FloatArray, private val pas: Float, private val taille: IntArray, private val heures: List<ShortArray>, private val textures: IntArray) {
    private var heureChargee = Double.NaN
    private var suivi: SuiviSoleilHumalis? = null // @suitsoleil
    val suitLeSoleil: Boolean get() = suivi != null // @r3mesures // @suitsoleil

    companion object {
        /** Les sondes d'une ressource .hlum, sur le fil du contexte OpenGL ; null si le fichier manque ou est illisible. */
        fun charger(nom: String): SondesHumalis? { // @!suitsoleil
        fun charger(nom: String, suit: Boolean): SondesHumalis? { // @suitsoleil
            val o = try { Appli.contexte.assets.open(nom).use { it.readBytes() } } catch (e: Exception) { null } ?: return null
            val b = ByteBuffer.wrap(o).order(ByteOrder.LITTLE_ENDIAN)
            if (o.size < 12 || o[0] != 0x48.toByte() || o[1] != 0x4C.toByte() || o[2] != 0x55.toByte() || o[3] != 0x4D.toByte()) return null
            val longueur = b.getInt(8)
            val json = try { org.json.JSONObject(String(o, 12, longueur, Charsets.UTF_8)) } catch (e: Exception) { return null }
            val org = json.getJSONArray("origine")
            val n = json.getJSONArray("n")
            val taille = intArrayOf(n.getInt(0), n.getInt(1), n.getInt(2))
            val sondes = json.getInt("sondes")
            val lues = json.getJSONArray("heures").length()
            var p = 12 + longueur
            if (o.size < p + lues * sondes * 24 + sondes * 4) return null
            val heures = ArrayList<ShortArray>()
            for (h in 0 until lues) {
                val d = ShortArray(sondes * 12)
                for (k in 0 until sondes * 12) d[k] = b.getShort(p + 2 * k)
                p += sondes * 24
                heures.add(d)
            }
            val ids = IntArray(4)
            GLES30.glGenTextures(4, ids, 0)
            for (k in 0 until 4) {
                GLES30.glBindTexture(GLES30.GL_TEXTURE_3D, ids[k])
                GLES30.glTexParameteri(GLES30.GL_TEXTURE_3D, GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_LINEAR)
                GLES30.glTexParameteri(GLES30.GL_TEXTURE_3D, GLES30.GL_TEXTURE_MAG_FILTER, GLES30.GL_LINEAR)
                for (axe in intArrayOf(GLES30.GL_TEXTURE_WRAP_S, GLES30.GL_TEXTURE_WRAP_T, GLES30.GL_TEXTURE_WRAP_R)) GLES30.glTexParameteri(GLES30.GL_TEXTURE_3D, axe, GLES30.GL_CLAMP_TO_EDGE)
                // Une place fixe (seule forme qu'un noyau de calcul peut écrire comme image) ; remplie plus bas.
                if (k < 3) GLES30.glTexStorage3D(GLES30.GL_TEXTURE_3D, 1, GLES30.GL_RGBA16F, taille[0], taille[1], taille[2])
            }
            val cielVie = ByteBuffer.allocateDirect(sondes * 4).order(ByteOrder.nativeOrder())
            cielVie.put(o, p, sondes * 4).position(0)
            GLES30.glBindTexture(GLES30.GL_TEXTURE_3D, ids[3])
            GLES30.glPixelStorei(GLES30.GL_UNPACK_ALIGNMENT, 1)
            GLES30.glTexImage3D(GLES30.GL_TEXTURE_3D, 0, GLES30.GL_RGBA8, taille[0], taille[1], taille[2], 0, GLES30.GL_RGBA, GLES30.GL_UNSIGNED_BYTE, cielVie)
            val s = SondesHumalis(floatArrayOf(org.getDouble(0).toFloat(), org.getDouble(1).toFloat(), org.getDouble(2).toFloat()), json.getDouble("pas").toFloat(), taille, heures, ids)
            s.chargerCouleurs(heures[0])
            GLES30.glBindTexture(GLES30.GL_TEXTURE_3D, 0)
            // @suitsoleil:debut
            // « qui suit le soleil » (R3d) : avec OpenGL ES 3.1, la carte refait la grille ; sinon, les heures cuites.
            val lu = json.optJSONObject("suit")
            val version = Regex("OpenGL ES (\\d+)\\.(\\d+)").find(GLES30.glGetString(GLES30.GL_VERSION) ?: "")?.destructured
            val es31 = version != null && (version.component1().toInt() > 3 || (version.component1().toInt() == 3 && version.component2().toInt() >= 1))
            if (suit && lu != null && es31) {
                val nn = lu.getInt("noeuds")
                val nt = lu.getInt("triangles")
                var q = p + sondes * 4
                val echelles = lu.getJSONArray("echelles")
                if (o.size >= q + nn * 32 + nt * 60 && echelles.length() == 24) {
                    val noeuds = ByteBuffer.allocateDirect(maxOf(32, nn * 32)).order(ByteOrder.nativeOrder())
                    noeuds.put(o, q, nn * 32).position(0)
                    q += nn * 32
                    val geometrie = FloatArray(nt * 15 + sondes)
                    for (k in 0 until nt * 15) geometrie[k] = b.getFloat(q + 4 * k)
                    for (k in 0 until sondes) geometrie[nt * 15 + k] = if ((o[p + k * 4 + 1].toInt() and 0xff) > 127) 1f else 0f
                    val pl = lu.optJSONArray("ponctuelles")
                    val ponctuelles = FloatArray(minOf(${PONCTUELLES_SUIT}, pl?.length() ?: 0) * 8)
                    for (i in 0 until ponctuelles.size / 8) {
                        val l = pl!!.getJSONObject(i)
                        val c = l.getJSONArray("couleur")
                        floatArrayOf(l.getDouble("x").toFloat(), l.getDouble("y").toFloat(), l.getDouble("z").toFloat(), l.getDouble("portee").toFloat(), c.getDouble(0).toFloat(), c.getDouble(1).toFloat(), c.getDouble(2).toFloat(), 0f).copyInto(ponctuelles, i * 8)
                    }
                    s.suivi = SuiviSoleilHumalis.creer(noeuds, geometrie, nt, FloatArray(24) { echelles.getDouble(it).toFloat() }, ponctuelles, ids.copyOf(3), s.origine, s.pas, taille)
                }
            }
            // @suitsoleil:fin
            return s
        }
    }

    /** Les trois textures de couleur depuis 12 demi-flottants par sonde (a, bx, by, bz en rouge, vert, bleu). */
    private fun chargerCouleurs(d: ShortArray) {
        val nb = taille[0] * taille[1] * taille[2]
        for (c in 0 until 3) {
            val canal = ByteBuffer.allocateDirect(nb * 8).order(ByteOrder.nativeOrder()).asShortBuffer()
            for (k in 0 until nb) for (q in 0 until 4) canal.put(d[k * 12 + c * 4 + q])
            canal.position(0)
            GLES30.glBindTexture(GLES30.GL_TEXTURE_3D, textures[c])
            GLES30.glTexSubImage3D(GLES30.GL_TEXTURE_3D, 0, 0, 0, 0, taille[0], taille[1], taille[2], GLES30.GL_RGBA, GLES30.GL_HALF_FLOAT, canal)
        }
        GLES30.glBindTexture(GLES30.GL_TEXTURE_3D, 0)
    }

    /** Les sondes d'une heure : la plus proche des heures cuites, ou le mélange des deux qui l'encadrent. */
    fun melange(h: Double): ShortArray {
        if (heures.size < 2) return heures[0]
        val x = ((h % 24) + 24) % 24
        val pas = 24.0 / heures.size
        val i = (x / pas).toInt() % heures.size
        val t = ((x - i * pas) / pas).toFloat()
        val a = heures[i]
        val b = heures[(i + 1) % heures.size]
        if (t == 0f) return a
        return ShortArray(a.size) { k -> val va = depuisDemi(a[k].toInt() and 0xffff); versDemi(va + (depuisDemi(b[k].toInt() and 0xffff) - va) * t).toShort() }
    }

    fun heure(h: Double) {
        if (heures.size < 2) return
        if (suivi != null) return // @suitsoleil
        if (!heureChargee.isNaN() && Math.abs(heureChargee - h) < 1.0 / 60.0) return
        heureChargee = h
        chargerCouleurs(melange(h))
    }
    // @suitsoleil:debut

    /** Chaque image, avant le dessin : la carte refait une tranche de sondes. */
    fun suivre(h: Double, dirSoleil: DoubleArray, couleurSoleil: FloatArray, nuages: Float) {
        suivi?.pas(h, dirSoleil, couleurSoleil, nuages) { x -> melange(x) }
    }
    // @suitsoleil:fin

    /** Les textures et la place de la grille, pour le programme actif ; rend Unit (l'ambiance est alors celle écrite). */
    fun lier(lieu: (String) -> Int): Unit {
        for (k in 0 until 4) {
            GLES30.glActiveTexture(GLES30.GL_TEXTURE0 + ${UNITES_SONDES[0]} + k)
            GLES30.glBindTexture(GLES30.GL_TEXTURE_3D, textures[k])
        }
        GLES30.glActiveTexture(GLES30.GL_TEXTURE0)
        GLES30.glUniform1i(lieu("uSondes0"), ${UNITES_SONDES[0]})
        GLES30.glUniform1i(lieu("uSondes1"), ${UNITES_SONDES[1]})
        GLES30.glUniform1i(lieu("uSondes2"), ${UNITES_SONDES[2]})
        GLES30.glUniform1i(lieu("uSondesCiel"), ${UNITES_SONDES[3]})
        GLES30.glUniform3f(lieu("uSondesOrigine"), origine[0], origine[1], origine[2])
        GLES30.glUniform1f(lieu("uSondesPas"), pas)
        GLES30.glUniform3f(lieu("uSondesTaille"), taille[0].toFloat(), taille[1].toFloat(), taille[2].toFloat())
    }
}
// @suitsoleil:debut
/**
 * « lumiere indirecte qui suit le soleil » (palier R3, R3d) : avec OpenGL ES 3.1, les noyaux de calcul (écrits une
 * fois, traduits en GLSL ES 3.10) tournent dans le contexte de dessin et refont une tranche de sondes par image (un fil
 * par rayon, puis un fil par sonde qui en fait la somme), puis la recopient dans les textures 3D (images rgba16f). Le départ, et chaque saut de plus d'une heure, reprennent les heures cuites
 * (choix C2) ; quand l'heure ne change plus et que la grille a fait ses tours, le noyau se tait.
 */
class SuiviSoleilHumalis private constructor(private val rayons: Int, private val calcul: Int, private val copie: Int, private val tampons: IntArray, private val textures: IntArray, private val triangles: Int, private val echelles: FloatArray, private val ponctuelles: FloatArray, private val origine: FloatArray, private val pasGrille: Float, private val taille: IntArray) {
    private val total = taille[0] * taille[1] * taille[2]
    private var heure = Double.NaN
    private var debut = 0
    private var restant = 0
    private var image = 0
    private val reglages = ByteBuffer.allocateDirect(${REGLAGES_SUIT} * 16).order(ByteOrder.nativeOrder()).asFloatBuffer()
    private val budgetSondes = ${BUDGET_SUIT.telephone.sondes}
    private val budgetRayons = ${BUDGET_SUIT.telephone.rayons}

    companion object {
        private fun programme(source: String): Int {
                val n = android.opengl.GLES31.glCreateShader(android.opengl.GLES31.GL_COMPUTE_SHADER)
            android.opengl.GLES31.glShaderSource(n, source)
            android.opengl.GLES31.glCompileShader(n)
            val ok = IntArray(1)
            android.opengl.GLES31.glGetShaderiv(n, android.opengl.GLES31.GL_COMPILE_STATUS, ok, 0)
            if (ok[0] == 0) { android.util.Log.w("Humalis", "Le noyau de la lumière qui suit le soleil ne se compile pas : " + android.opengl.GLES31.glGetShaderInfoLog(n)); android.opengl.GLES31.glDeleteShader(n); return 0 }
            val p = android.opengl.GLES31.glCreateProgram()
            android.opengl.GLES31.glAttachShader(p, n)
            android.opengl.GLES31.glLinkProgram(p)
            android.opengl.GLES31.glDeleteShader(n)
            android.opengl.GLES31.glGetProgramiv(p, android.opengl.GLES31.GL_LINK_STATUS, ok, 0)
            if (ok[0] == 0) { android.util.Log.w("Humalis", "Le noyau de la lumière qui suit le soleil ne se lie pas : " + android.opengl.GLES31.glGetProgramInfoLog(p)); android.opengl.GLES31.glDeleteProgram(p); return 0 }
            return p
        }

        /** Le suivi, ou null si le noyau ne se compile pas (la lumière suit alors les heures cuites). */
        fun creer(noeuds: ByteBuffer, geometrie: FloatArray, triangles: Int, echelles: FloatArray, ponctuelles: FloatArray, textures: IntArray, origine: FloatArray, pas: Float, taille: IntArray): SuiviSoleilHumalis? {
            val rayons = programme(${texteKt(glslRayonsSuitSoleil())})
            val calcul = programme(${texteKt(glslSuitSoleil())})
            val copie = programme(${texteKt(glslCopieSondes())})
            if (rayons == 0 || calcul == 0 || copie == 0) return null
            val total = taille[0] * taille[1] * taille[2]
            val tampons = IntArray(4)
            GLES30.glGenBuffers(4, tampons, 0)
            android.opengl.GLES31.glBindBuffer(android.opengl.GLES31.GL_SHADER_STORAGE_BUFFER, tampons[1])
            android.opengl.GLES31.glBufferData(android.opengl.GLES31.GL_SHADER_STORAGE_BUFFER, noeuds.capacity(), noeuds, GLES30.GL_STATIC_DRAW)
            val geo = ByteBuffer.allocateDirect(maxOf(16, geometrie.size * 4)).order(ByteOrder.nativeOrder())
            geo.asFloatBuffer().put(geometrie)
            android.opengl.GLES31.glBindBuffer(android.opengl.GLES31.GL_SHADER_STORAGE_BUFFER, tampons[2])
            android.opengl.GLES31.glBufferData(android.opengl.GLES31.GL_SHADER_STORAGE_BUFFER, geo.capacity(), geo, GLES30.GL_STATIC_DRAW)
            android.opengl.GLES31.glBindBuffer(android.opengl.GLES31.GL_SHADER_STORAGE_BUFFER, tampons[3])
            // La grille (12 nombres par sonde), puis la zone de travail du noyau des rayons (3 par rayon de la tranche).
            android.opengl.GLES31.glBufferData(android.opengl.GLES31.GL_SHADER_STORAGE_BUFFER, (total * 12 + ${BUDGET_SUIT.telephone.sondes} * ${BUDGET_SUIT.telephone.rayons} * 3) * 4, null, GLES30.GL_DYNAMIC_COPY)
            android.opengl.GLES31.glBindBuffer(android.opengl.GLES31.GL_SHADER_STORAGE_BUFFER, 0)
            GLES30.glBindBuffer(GLES30.GL_UNIFORM_BUFFER, tampons[0])
            GLES30.glBufferData(GLES30.GL_UNIFORM_BUFFER, ${REGLAGES_SUIT} * 16, null, GLES30.GL_DYNAMIC_DRAW)
            GLES30.glBindBuffer(GLES30.GL_UNIFORM_BUFFER, 0)
            return SuiviSoleilHumalis(rayons, calcul, copie, tampons, textures, triangles, echelles, ponctuelles, origine, pas, taille)
        }
    }

    private fun ecrireReglages(debutTranche: Int, nombre: Int, h: Double, dirSoleil: DoubleArray, couleurSoleil: FloatArray, nuages: Float) {
        // Le même rangement que reglagesSuitSoleil (src/cibles/commun/suit-soleil.ts).
        val x = ((h % 24) + 24) % 24
        val i = x.toInt() % 24
        val t = (x - x.toInt()).toFloat()
        val echelle = echelles[i] + (echelles[(i + 1) % 24] - echelles[i]) * t
        val v = FloatArray(${REGLAGES_SUIT} * 4)
        floatArrayOf(origine[0], origine[1], origine[2], pasGrille, taille[0].toFloat(), taille[1].toFloat(), taille[2].toFloat(), total.toFloat()).copyInto(v, 0)
        floatArrayOf(-dirSoleil[0].toFloat(), -dirSoleil[1].toFloat(), -dirSoleil[2].toFloat(), nuages, couleurSoleil[0], couleurSoleil[1], couleurSoleil[2], echelle).copyInto(v, 8)
        floatArrayOf(debutTranche.toFloat(), nombre.toFloat(), budgetRayons.toFloat(), (image % 4096).toFloat(), ${BUDGET_SUIT.garde}f, (ponctuelles.size / 8).toFloat(), triangles.toFloat(), 0f).copyInto(v, 16)
        ponctuelles.copyInto(v, 24)
        reglages.position(0)
        reglages.put(v).position(0)
        GLES30.glBindBuffer(GLES30.GL_UNIFORM_BUFFER, tampons[0])
        GLES30.glBufferSubData(GLES30.GL_UNIFORM_BUFFER, 0, ${REGLAGES_SUIT} * 16, reglages)
        GLES30.glBindBuffer(GLES30.GL_UNIFORM_BUFFER, 0)
    }

    private fun lancer(p: Int, nombre: Int) {
        GLES30.glUseProgram(p)
        android.opengl.GLES31.glDispatchCompute((nombre + ${GROUPE_SUIT - 1}) / ${GROUPE_SUIT}, 1, 1)
    }

    fun pas(h: Double, dirSoleil: DoubleArray, couleurSoleil: FloatArray, nuages: Float, melange: (Double) -> ShortArray) {
        var recopier = false
        if (heure.isNaN() || Math.abs(h - heure) > 1) {
            // Les heures cuites dans la grille de la carte, puis recopiées dans les textures.
            val d = melange(h)
            val f = ByteBuffer.allocateDirect(total * 48).order(ByteOrder.nativeOrder())
            val fb = f.asFloatBuffer()
            for (k in 0 until total * 12) fb.put(depuisDemi(d[k].toInt() and 0xffff))
            android.opengl.GLES31.glBindBuffer(android.opengl.GLES31.GL_SHADER_STORAGE_BUFFER, tampons[3])
            android.opengl.GLES31.glBufferSubData(android.opengl.GLES31.GL_SHADER_STORAGE_BUFFER, 0, total * 48, f)
            android.opengl.GLES31.glBindBuffer(android.opengl.GLES31.GL_SHADER_STORAGE_BUFFER, 0)
            recopier = true
        }
        if (heure.isNaN() || Math.abs(h - heure) >= 1.0 / 60.0) {
            heure = h
            restant = ${BUDGET_SUIT.tours} * total
        }
        if (restant <= 0 && !recopier) return
        GLES30.glBindBufferBase(GLES30.GL_UNIFORM_BUFFER, 2, tampons[0])
        for (k in 1..3) GLES30.glBindBufferBase(android.opengl.GLES31.GL_SHADER_STORAGE_BUFFER, k, tampons[k])
        for (k in 0 until 3) android.opengl.GLES31.glBindImageTexture(k, textures[k], 0, true, 0, android.opengl.GLES31.GL_WRITE_ONLY, GLES30.GL_RGBA16F)
        if (recopier) {
            ecrireReglages(0, total, h, dirSoleil, couleurSoleil, nuages)
            lancer(copie, total)
            android.opengl.GLES31.glMemoryBarrier(android.opengl.GLES31.GL_SHADER_IMAGE_ACCESS_BARRIER_BIT or android.opengl.GLES31.GL_TEXTURE_FETCH_BARRIER_BIT)
        }
        if (restant > 0) {
            val nombre = minOf(budgetSondes, total - debut)
            ecrireReglages(debut, nombre, h, dirSoleil, couleurSoleil, nuages)
            // Un fil par rayon, puis un fil par sonde qui en fait la somme.
            lancer(rayons, nombre * budgetRayons)
            android.opengl.GLES31.glMemoryBarrier(android.opengl.GLES31.GL_SHADER_STORAGE_BARRIER_BIT)
            lancer(calcul, nombre)
            android.opengl.GLES31.glMemoryBarrier(android.opengl.GLES31.GL_SHADER_STORAGE_BARRIER_BIT)
            lancer(copie, nombre)
            android.opengl.GLES31.glMemoryBarrier(android.opengl.GLES31.GL_SHADER_IMAGE_ACCESS_BARRIER_BIT or android.opengl.GLES31.GL_TEXTURE_FETCH_BARRIER_BIT or android.opengl.GLES31.GL_SHADER_STORAGE_BARRIER_BIT)
            debut = (debut + nombre) % total
            restant -= nombre
            image++
        }
        for (k in 0 until 3) android.opengl.GLES31.glBindImageTexture(k, 0, 0, true, 0, android.opengl.GLES31.GL_WRITE_ONLY, GLES30.GL_RGBA16F)
        GLES30.glUseProgram(0)
    }
}
// @suitsoleil:fin
// @indirecte:fin
/** Une forme d'une scène 3d, dans les coordonnées du monde (en mètres ; les angles en degrés). */
data class Forme3dJeu(
    val genre: String,
    val x: Double = 0.0, val y: Double = 0.0, val z: Double = 0.0,
    val l: Double = 1.0, val h: Double = 1.0, val p: Double = 1.0, val r: Double = 1.0, val e: Double = 1.0,
    val rx: Double = 0.0, val ry: Double = 0.0, val rz: Double = 0.0,
    val couleur: String? = null, val materiau: String? = null, val modele: String? = null, val animation: String? = null,
    val suivi: Any? = null, val d: Double = 6.0, val champ: Double = 60.0,
    val focale: Double? = null, val ouverture: Double? = null, // @cinema
    val cx: Double = 0.0, val cy: Double = 0.0, val cz: Double = 0.0,
    val dx: Double = 1.0, val dy: Double = -1.0, val dz: Double = -0.5,
    val i: Double? = null, val portee: Double = 10.0,
    val natif: String? = null, val reglages: Map<String, Double> = emptyMap(),
    // La physique (niveau 4) : -1 pas solide, 0 immobile, 1 un corps qui bouge ; la ligne qui le reconnaît ; sa matière,
    // ses roues ; et la rotation du corps (pour le dessin), mise par le monde.
    val ph: Int = -1, val k: Int = 0, val masse: Double = 0.0, val rebond: Double = 0.0, val frottement: Double = 0.5,
    val roues: Int = 0, val rayonRoues: Double = 0.35, val st: Boolean = false, val q: FloatArray? = null,
    val ombres: Boolean = false, val porteeOmbres: Double? = null, val sansOmbre: Boolean = false,
    val feuillage: Boolean = false, // @vent
    val heure: Double? = null, val nuages: Double = 0.0, val cielImage: String? = null,
    val debut: Double = 0.0, val fin: Double = 0.0,
    val fondu: Double? = null, val melange1: String? = null, val melange2: String? = null,
    val melangeFacteur: Double = 0.0, val sansBoucle: Boolean = false, val vitesseAnim: Double? = null,
    val terrain: String? = null, val terrainFichier: String? = null, val materiauPente: String? = null,
    val modeleLointain: String? = null, val distanceLointain: Double = 0.0,
    val porteeInstances: Double = ${doubleKt(PORTEE_INSTANCES_DEFAUT)}, val sourceInstances: Any? = null,
    // Niveau 5G : le son 3d (une source en boucle, l'acoustique de la scène), joué par Son3D.kt.
    val son: String? = null, val volume: Double = 1.0, val ambiance: String? = null, val reverberation: Double? = null, val murs: Boolean = false,
    // Niveau 5E : monde par morceaux (zone et morceau .hscene, phrase 48).
    val nomZone: String? = null, val morceau: String? = null,
    // Niveau 6C : un décor (« decor "village.hscene" ») est un morceau toujours chargé.
    val toujours: Boolean = false,
    val corpsZone: (() -> List<Forme3dJeu>)? = null,
    val proprietaireZone: String = "__global__",
    // L'interface par-dessus une scène (I3) : la vue de dessus (genre « dessus », son rang dans k) et sa hauteur.
    val hauteurVue: Double? = null,
    // Niveau 5F : la carte navigable (.hnav) de la scène, sur sa ligne « navigation », ou d'un morceau.
    val navigation: String? = null,
    // Palier R2 : le flou de la mise au point (genre « map » ; la fiche nette dans suivi, la distance dans d). // @realiste
    val flou: Double? = null, // @realiste
    /** Palier R3 : la force des vagues de l'eau (genre « eau »), de 0 à 1. */ // @eau
    val vagues: Double? = null, // @eau
    /** Palier R3 : les rayons du soleil dans le brouillard (genre « brouillard »). */ // @eau
    val rayons: Boolean = false, // @eau
    /** Zone 8 (U4) : nom de la fiche qui ancre cette forme pour une séquence. */ // @sequence
    val ancre: String? = null, // @sequence
)

/** La physique d'une scène 3d (niveau 4) : fournie par Physique.kt (Jolt) quand la page en a. */
interface MondePhysique3d {
    /** Les formes de la scène, à cette lecture : chacune retrouve son corps ; rend la liste avec la rotation des corps. */
    fun lire(liste: List<Forme3dJeu>, gravite: Double, modele: (String) -> Modele3dHumalis?, terrain: (String) -> Terrain3dHumalis? = { null }): List<Forme3dJeu>
    /** « sans traverser les murs » : l'œil ramené devant le premier mur entre la cible et lui. */
    fun camera(cible: DoubleArray, oeil: DoubleArray): DoubleArray
    /** Sphères (x, y, z, rayon) des zones non encore chargées (niveau 5E) : suspend les corps mobiles qui y entrent. */
    fun zonesNonChargees(spheres: DoubleArray)
    fun fermer()
}

/** Un morceau de scène converti à la compilation (.hscene, HSCN v1, src/ri/hscene.ts). */
class Hscene3dHumalis(val formes: List<Forme3dJeu>) {
    companion object {
        private fun nomRessourcePlat(copie: String): String =
            copie.replace(Regex("[^A-Za-z0-9._-]"), "_")

        fun lire(octets: ByteArray): Hscene3dHumalis? {
            if (octets.size < 12 || String(octets, 0, 4) != "HSCN") return null
            val b = ByteBuffer.wrap(octets).order(ByteOrder.LITTLE_ENDIAN)
            val longueur = b.getInt(8)
            if (longueur <= 0 || longueur > octets.size - 12) return null
            val root = try { org.json.JSONObject(String(octets, 12, longueur, Charsets.UTF_8)) } catch (_: Exception) { return null }
            val tab = root.optJSONArray("formes") ?: return null
            val out = ArrayList<Forme3dJeu>(tab.length())
            for (idx in 0 until tab.length()) {
                val o = tab.optJSONObject(idx) ?: continue
                val g = o.optString("g", "")
                if (g.isEmpty()) continue
                val srcArr = o.optJSONArray("src")
                val instances: List<Map<String, Double>>? = if (g == "mods" && srcArr != null) {
                    (0 until srcArr.length()).mapNotNull { j ->
                        val t = srcArr.optJSONArray(j) ?: return@mapNotNull null
                        if (t.length() < 7) return@mapNotNull null
                        mapOf(
                            "x" to t.optDouble(0, 0.0), "y" to t.optDouble(1, 0.0), "z" to t.optDouble(2, 0.0),
                            "rx" to t.optDouble(3, 0.0), "ry" to t.optDouble(4, 0.0), "rz" to t.optDouble(5, 0.0),
                            "echelle" to t.optDouble(6, 1.0),
                        )
                    }
                } else null
                out.add(Forme3dJeu(
                    genre = g,
                    x = o.optDouble("x", 0.0), y = o.optDouble("y", 0.0), z = o.optDouble("z", 0.0),
                    l = o.optDouble("l", 1.0), h = o.optDouble("h", 1.0), p = if (g == "lum") 1.0 else o.optDouble("p", 1.0),
                    r = o.optDouble("r", 1.0), e = o.optDouble("e", 1.0),
                    rx = o.optDouble("rx", 0.0), ry = o.optDouble("ry", 0.0), rz = o.optDouble("rz", 0.0),
                    couleur = if (o.has("c")) o.optString("c") else null,
                    materiau = if (o.has("mat")) o.optString("mat") else null,
                    materiauPente = if (o.has("mp")) o.optString("mp") else null,
                    modele = if (o.has("m")) nomRessourcePlat(o.optString("m")) else null,
                    modeleLointain = if (o.has("ml")) nomRessourcePlat(o.optString("ml")) else null,
                    distanceLointain = o.optDouble("dl", 0.0),
                    porteeInstances = o.optDouble("pt", ${doubleKt(PORTEE_INSTANCES_DEFAUT)}),
                    sourceInstances = instances,
                    animation = if (o.has("a")) o.optString("a") else null,
                    fondu = if (o.has("fd")) o.optDouble("fd") else null,
                    melange1 = if (o.has("m1")) o.optString("m1") else null,
                    melange2 = if (o.has("m2")) o.optString("m2") else null,
                    melangeFacteur = o.optDouble("mf", 0.0),
                    sansBoucle = o.optBoolean("sb", false),
                    vitesseAnim = if (o.has("va")) o.optDouble("va") else null,
                    terrain = if (o.has("ht")) nomRessourcePlat(o.optString("ht")) else null,
                    terrainFichier = if (o.has("hf")) o.optString("hf") else null,
                    i = if (o.has("i")) o.optDouble("i") else null,
                    portee = if (g == "lum") o.optDouble("p", 10.0) else 10.0,
                    sansOmbre = o.optBoolean("so", false),
                    ph = if (o.optString("ph", "") == "fixe") 0 else -1,
                    k = o.optInt("k", 0),
                    rebond = o.optDouble("rb", 0.0),
                    frottement = o.optDouble("fr", 0.5),
                    natif = if (o.has("n")) o.optString("n") else null,
                ))
            }
            return Hscene3dHumalis(out)
        }
    }
}

/** Un modèle lu dans assets/ (la physique le lit sur le fil de l'interface, le dessin a le sien). */
fun modele3dDepuisAssets(nom: String): Modele3dHumalis? =
    try { Appli.contexte.assets.open(nom).use { Modele3dHumalis(it.readBytes()) } } catch (e: Exception) { null }

/** Un terrain (.hterr) : grille de hauteurs normalisées et normales précalculées, lu dans assets/. */
class Terrain3dHumalis(
    val colonnes: Int,
    val lignes: Int,
    val hauteurs: FloatArray,
    val normales: FloatArray,
    val largeurDefaut: Double = 100.0,
    val profondeurDefaut: Double = 100.0,
    val hauteurDefaut: Double = 20.0,
    val tailleTuile: Int = 16,
) {
    class MaillageTuile(val P: FloatArray, val N: FloatArray, val U: FloatArray, val I: IntArray, val nbIndicesSurface: Int)
    class Tuile(val cx: Double, val cy: Double, val cz: Double, val rayon: Double, val niveaux: List<MaillageTuile>)

    fun hauteurLocale(u: Double, v: Double): Double {
        val uc = max(0.0, min(1.0, u))
        val vc = max(0.0, min(1.0, v))
        val fx = uc * (colonnes - 1)
        val fz = vc * (lignes - 1)
        val x0 = min(colonnes - 1, fx.toInt())
        val z0 = min(lignes - 1, fz.toInt())
        val x1 = min(colonnes - 1, x0 + 1)
        val z1 = min(lignes - 1, z0 + 1)
        val tx = fx - x0
        val tz = fz - z0
        val h00 = hauteurs[z0 * colonnes + x0].toDouble()
        val h10 = hauteurs[z0 * colonnes + x1].toDouble()
        val h01 = hauteurs[z1 * colonnes + x0].toDouble()
        val h11 = hauteurs[z1 * colonnes + x1].toDouble()
        val a = h00 + (h10 - h00) * tx
        val b = h01 + (h11 - h01) * tx
        return a + (b - a) * tz
    }

    fun hauteurMonde(x: Double, z: Double, ox: Double, oy: Double, oz: Double, largeur: Double, profondeur: Double, hauteur: Double): Double? {
        if (largeur <= 0.0 || profondeur <= 0.0) return null
        val u = (x - (ox - largeur * 0.5)) / largeur
        val v = (z - (oz - profondeur * 0.5)) / profondeur
        if (u < 0.0 || u > 1.0 || v < 0.0 || v > 1.0) return null
        return oy + hauteurLocale(u, v) * hauteur
    }

    fun construireTuiles(largeur: Float, profondeur: Float, hauteur: Float): List<Tuile> {
        val taille = max(4, tailleTuile)
        val sx = (largeurDefaut / max(1e-6, largeur.toDouble())).toFloat()
        val sy = (hauteur.toDouble() / max(1e-6, hauteurDefaut)).toFloat()
        val sz = (profondeurDefaut / max(1e-6, profondeur.toDouble())).toFloat()
        val tuiles = ArrayList<Tuile>()
        var z0 = 0
        while (z0 < lignes - 1) {
            val z1 = min(lignes - 1, z0 + taille)
            var x0 = 0
            while (x0 < colonnes - 1) {
                val x1 = min(colonnes - 1, x0 + taille)
                var hMin = Float.POSITIVE_INFINITY
                var hMax = Float.NEGATIVE_INFINITY
                for (z in z0..z1) for (x in x0..x1) {
                    val y = hauteurs[z * colonnes + x] * hauteur
                    if (y < hMin) hMin = y
                    if (y > hMax) hMax = y
                }
                val profJupe = max(1.0f, max(hauteur * 0.05f, (hMax - hMin) * 0.5f))
                val pasListe = ArrayList<Int>(3)
                pasListe.add(1)
                if (x1 - x0 >= 2 && z1 - z0 >= 2) pasListe.add(2)
                if (x1 - x0 >= 4 && z1 - z0 >= 4) pasListe.add(4)
                val niveaux = pasListe.map { pas ->
                    val xs = ArrayList<Int>(); var xx = x0; while (xx < x1) { xs.add(xx); xx += pas }; xs.add(x1)
                    val zs = ArrayList<Int>(); var zz = z0; while (zz < z1) { zs.add(zz); zz += pas }; zs.add(z1)
                    val nx = xs.size; val nz = zs.size
                    val P = ArrayList<Float>(nx * nz * 3)
                    val N = ArrayList<Float>(nx * nz * 3)
                    val U = ArrayList<Float>(nx * nz * 2)
                    val I = ArrayList<Int>((nx - 1) * (nz - 1) * 6)
                    for (j in 0 until nz) {
                        val gz = zs[j]
                        val v = gz.toFloat() / (lignes - 1)
                        val pz = (v - 0.5f) * profondeur
                        for (i in 0 until nx) {
                            val gx = xs[i]
                            val u = gx.toFloat() / (colonnes - 1)
                            val px = (u - 0.5f) * largeur
                            val idx = gz * colonnes + gx
                            P.add(px); P.add(hauteurs[idx] * hauteur); P.add(pz)
                            val nnx = normales[idx * 3] * sx * sy
                            val nny = normales[idx * 3 + 1]
                            val nnz = normales[idx * 3 + 2] * sz * sy
                            val nLen = max(1e-6f, sqrt((nnx * nnx + nny * nny + nnz * nnz).toDouble()).toFloat())
                            N.add(nnx / nLen); N.add(nny / nLen); N.add(nnz / nLen)
                            U.add(u); U.add(v)
                        }
                    }
                    for (j in 0 until nz - 1) for (i in 0 until nx - 1) {
                        val a = j * nx + i; val b = a + 1; val c = a + nx; val d = c + 1
                        I.add(a); I.add(c); I.add(b); I.add(b); I.add(c); I.add(d)
                    }
                    val nbSurface = I.size
                    // Jupes descendantes sur les 4 bords de la tuile (enroulement CCW vers l'extérieur).
                    fun jupe(bord: IntArray) {
                        val base = P.size / 3
                        for (k in bord.indices) {
                            val s = bord[k]
                            P.add(P[s * 3]); P.add(P[s * 3 + 1] - profJupe); P.add(P[s * 3 + 2])
                            N.add(N[s * 3]); N.add(N[s * 3 + 1]); N.add(N[s * 3 + 2])
                            U.add(U[s * 2]); U.add(U[s * 2 + 1])
                        }
                        for (k in 0 until bord.size - 1) {
                            val t0 = bord[k]; val t1 = bord[k + 1]
                            val b0 = base + k; val b1 = base + k + 1
                            I.add(t0); I.add(t1); I.add(b0); I.add(t1); I.add(b1); I.add(b0)
                        }
                    }
                    jupe(IntArray(nx) { it })
                    jupe(IntArray(nx) { (nz - 1) * nx + (nx - 1 - it) })
                    jupe(IntArray(nz) { (nz - 1 - it) * nx })
                    jupe(IntArray(nz) { it * nx + (nx - 1) })
                    MaillageTuile(P.toFloatArray(), N.toFloatArray(), U.toFloatArray(), I.toIntArray(), nbSurface)
                }
                val u0 = x0.toDouble() / (colonnes - 1); val u1 = x1.toDouble() / (colonnes - 1)
                val v0 = z0.toDouble() / (lignes - 1); val v1 = z1.toDouble() / (lignes - 1)
                val cx = ((u0 + u1) * 0.5 - 0.5) * largeur
                val cz = ((v0 + v1) * 0.5 - 0.5) * profondeur
                val cy = (hMin + hMax) * 0.5
                val dx = (u1 - u0) * largeur * 0.5
                val dz = (v1 - v0) * profondeur * 0.5
                val dy = (hMax - hMin) * 0.5
                tuiles.add(Tuile(cx, cy, cz, sqrt(dx * dx + dy * dy + dz * dz), niveaux))
                x0 = x1
            }
            z0 = z1
        }
        return tuiles
    }

    companion object {
        fun lire(octets: ByteArray): Terrain3dHumalis? {
            if (octets.size < 12 || String(octets, 0, 4) != "HTER") return null
            val b = ByteBuffer.wrap(octets).order(ByteOrder.LITTLE_ENDIAN)
            val longueur = b.getInt(8)
            if (longueur <= 0 || longueur > octets.size - 12) return null
            val json = try { org.json.JSONObject(String(octets, 12, longueur, Charsets.UTF_8)) } catch (_: Exception) { return null }
            val debut = 12 + longueur
            var invalide = false
            fun f32(a: org.json.JSONArray?): FloatArray {
                if (a == null || a.length() < 2) { invalide = true; return FloatArray(0) }
                val rel = a.getInt(0)
                val cnt = a.getInt(1)
                if (rel < 0 || cnt < 0 || rel > octets.size - debut || cnt.toLong() * 4L > (octets.size - debut - rel).toLong()) {
                    invalide = true
                    return FloatArray(0)
                }
                val off = debut + rel
                return FloatArray(cnt) { b.getFloat(off + it * 4) }
            }
            val cols = json.optInt("colonnes", 0)
            val ligs = json.optInt("lignes", 0)
            val h = f32(json.optJSONArray("hauteurs"))
            val norm = f32(json.optJSONArray("normales"))
            if (invalide || cols < 2 || cols > 8192 || ligs < 2 || ligs > 8192 || h.size < cols * ligs || norm.size < cols * ligs * 3) return null
            return Terrain3dHumalis(
                cols,
                ligs,
                h,
                norm,
                json.optDouble("largeurDefaut", 100.0),
                json.optDouble("profondeurDefaut", 100.0),
                json.optDouble("hauteurDefaut", 20.0),
                min(512, max(4, json.optInt("tailleTuile", 16))),
            )
        }
    }
}

private val cacheTerrainsAssets = java.util.concurrent.ConcurrentHashMap<String, Terrain3dHumalis>()
fun terrain3dDepuisAssets(nom: String): Terrain3dHumalis? {
    cacheTerrainsAssets[nom]?.let { return it }
    val t = try { Appli.contexte.assets.open(nom).use { Terrain3dHumalis.lire(it.readBytes()) } } catch (e: Exception) { null }
    if (t != null) cacheTerrainsAssets[nom] = t
    return t
}

/** Pont optionnel vers Basis Universal (renseigné par TexturesKtx2.kt quand la scène utilise .ktx2). */
class TextureTranscodeeHumalis(val donnees: ByteArray, val largeur: Int, val hauteur: Int, val format: Int, val niveaux: List<IntArray> = emptyList())
object TranscodeurKtx2Humalis {
    @Volatile var transcoder: ((ByteArray, Int) -> TextureTranscodeeHumalis?)? = null
}

/** Un matériau d'une page : couleur, métal, rugosité, texture, relief, carte de rugosité, répétition ; lueur (et sa couleur), transparence et découpe (palier R1, phrases 61 et 62). */
data class Materiau3dJeu(
    val couleur: String? = null,
    val metal: Double = 0.0,
    val rugosite: Double? = null,
    val texture: String? = null,
    val relief: String? = null,
    val carteRugosite: String? = null,
    val repetition: Double = 1.0,
    val lueur: Double? = null,
    val couleurLueur: String? = null,
    val transparence: Double? = null,
    val decoupe: Boolean = false,
    val vernis: Double? = null, // @fines
    val velours: Double? = null, // @fines
    val translucidite: Double? = null, // @fines
    val refraction: Double? = null, // @fines
)

/** Ce que reçoit un dessin écrit à la main, à chaque image, sur le fil du dessin (le contexte OpenGL ES est le sien). */
class Contexte3dHumalis(val vueProjection: FloatArray, val modele: FloatArray, val camera: FloatArray, val temps: Double, val reglages: Map<String, Double>) // @!realiste
class Contexte3dHumalis(val vueProjection: FloatArray, val modele: FloatArray, val camera: FloatArray, val temps: Double, val reglages: Map<String, Double>, val lineaire: Boolean = false) // @realiste

/** Un dessin 3d écrit à la main : une classe du nom du dessin, créée une fois par place dans la scène. */
interface Dessin3dHumalis {
    fun dessiner(contexte: Contexte3dHumalis)
}

// ─── Les matrices (par colonnes) ───
private fun multiplier(a: FloatArray, b: FloatArray): FloatArray {
    val r = FloatArray(16)
    for (c in 0 until 4) for (l in 0 until 4) { var s = 0f; for (k in 0 until 4) s += a[k * 4 + l] * b[c * 4 + k]; r[c * 4 + l] = s }
    return r
}
private val IDENTITE = floatArrayOf(1f, 0f, 0f, 0f, 0f, 1f, 0f, 0f, 0f, 0f, 1f, 0f, 0f, 0f, 0f, 1f)
private fun depuisTRS(t: FloatArray, q: FloatArray, s: FloatArray): FloatArray {
    val (x, y, z, w) = q
    return floatArrayOf(
        (1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0f,
        2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0f,
        2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0f,
        t[0], t[1], t[2], 1f,
    )
}
private fun quaternion(rx: Double, ry: Double, rz: Double): FloatArray {
    fun q(a: DoubleArray, d: Double): DoubleArray { val s = sin(d * Math.PI / 360); return doubleArrayOf(a[0] * s, a[1] * s, a[2] * s, cos(d * Math.PI / 360)) }
    fun m(a: DoubleArray, b: DoubleArray) = doubleArrayOf(
        a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
        a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2])
    return m(m(q(doubleArrayOf(0.0, 1.0, 0.0), ry), q(doubleArrayOf(1.0, 0.0, 0.0), rx)), q(doubleArrayOf(0.0, 0.0, 1.0), rz)).map { it.toFloat() }.toFloatArray()
}
private fun unite(v: DoubleArray): DoubleArray { val l = sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]); return if (l > 1e-12) doubleArrayOf(v[0] / l, v[1] / l, v[2] / l) else doubleArrayOf(0.0, 0.0, 0.0) }
private fun croix(a: DoubleArray, b: DoubleArray) = doubleArrayOf(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])
private fun point(a: DoubleArray, b: DoubleArray) = a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
private fun regarder(oeil: DoubleArray, cible: DoubleArray): FloatArray {
    val z = unite(doubleArrayOf(oeil[0] - cible[0], oeil[1] - cible[1], oeil[2] - cible[2]))
    var x = croix(doubleArrayOf(0.0, 1.0, 0.0), z)
    if (sqrt(point(x, x)) < 1e-6) x = doubleArrayOf(1.0, 0.0, 0.0)
    x = unite(x)
    val y = croix(z, x)
    return floatArrayOf(x[0].toFloat(), y[0].toFloat(), z[0].toFloat(), 0f, x[1].toFloat(), y[1].toFloat(), z[1].toFloat(), 0f, x[2].toFloat(), y[2].toFloat(), z[2].toFloat(), 0f,
        (-point(x, oeil)).toFloat(), (-point(y, oeil)).toFloat(), (-point(z, oeil)).toFloat(), 1f)
}
private fun perspective(champ: Double, rapport: Double, pres: Double, loin: Double): FloatArray {
    val f = 1 / tan(champ * Math.PI / 360)
    return floatArrayOf((f / rapport).toFloat(), 0f, 0f, 0f, 0f, f.toFloat(), 0f, 0f, 0f, 0f, ((loin + pres) / (pres - loin)).toFloat(), -1f, 0f, 0f, (2 * loin * pres / (pres - loin)).toFloat(), 0f)
}
private fun ortho(g: Double, d: Double, b: Double, h: Double, pres: Double, loin: Double): FloatArray = floatArrayOf(
    (2 / (d - g)).toFloat(), 0f, 0f, 0f,
    0f, (2 / (h - b)).toFloat(), 0f, 0f,
    0f, 0f, (-2 / (loin - pres)).toFloat(), 0f,
    (-(d + g) / (d - g)).toFloat(), (-(h + b) / (h - b)).toFloat(), (-(loin + pres) / (loin - pres)).toFloat(), 1f,
)
private fun mix3(u: FloatArray, v: FloatArray, t: Float) = floatArrayOf(u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t, u[2] + (v[2] - u[2]) * t)
private class EtatCiel(val versSoleil: DoubleArray, val dirLumiere: DoubleArray, val couleurSoleil: FloatArray, val forceSoleil: Float, val ambiante: FloatArray, val horizon: FloatArray)
private fun etatCielPhysique(heure: Double): EtatCiel {
    val h = ((heure % 24.0) + 24.0) % 24.0
    val angle = ((h - 6.0) / 12.0) * Math.PI
    val versSoleil = unite(doubleArrayOf(cos(angle), sin(angle), -0.35))
    val dirLumiere = doubleArrayOf(-versSoleil[0], -versSoleil[1], -versSoleil[2])
    val sh = versSoleil[1].toFloat()
    val jour = max(0f, min(1f, (sh + 0.05f) / 0.35f))
    val soir = max(0f, min(1f, 1f - kotlin.math.abs(sh - 0.04f) / 0.26f))
    val couleurSoleil = mix3(floatArrayOf(1f, 0.48f, 0.16f), floatArrayOf(1f, 0.96f, 0.88f), jour)
    val forceSoleil = 3.2f * max(0f, min(1f, (sh + 0.03f) / 0.25f))
    val ambiante = mix3(mix3(floatArrayOf(0.04f, 0.06f, 0.12f), floatArrayOf(0.22f, 0.28f, 0.38f), jour), floatArrayOf(0.28f, 0.18f, 0.18f), soir * 0.65f)
    val horBrut = mix3(mix3(floatArrayOf(0.02f, 0.035f, 0.075f), floatArrayOf(0.76f, 0.92f, 1.12f), jour), floatArrayOf(1.45f, 0.58f, 0.22f), soir * 0.78f)
    val horizon = floatArrayOf(horBrut[0] / (horBrut[0] + 1f), horBrut[1] / (horBrut[1] + 1f), horBrut[2] / (horBrut[2] + 1f))
    return EtatCiel(versSoleil, dirLumiere, couleurSoleil, forceSoleil, ambiante, horizon)
}
private fun matricesCascades(oeil: DoubleArray, cible: DoubleArray, champ: Double, rapport: Double, dirSoleil: DoubleArray, portee: Double): Pair<List<FloatArray>, FloatArray> {
    val p = max(5.0, portee)
    val coupes = doubleArrayOf(0.1, p * 0.15, p * 0.45, p)
    val avant = unite(doubleArrayOf(cible[0] - oeil[0], cible[1] - oeil[1], cible[2] - oeil[2]))
    var droite = croix(avant, doubleArrayOf(0.0, 1.0, 0.0))
    if (sqrt(point(droite, droite)) < 1e-6) droite = doubleArrayOf(1.0, 0.0, 0.0)
    droite = unite(droite)
    val haut = croix(droite, avant)
    val tanDemie = tan(champ * Math.PI / 360)
    val mats = ArrayList<FloatArray>(${CASCADES_OMBRES})
    for (k in 0 until ${CASCADES_OMBRES}) {
        val near = coupes[k]; val far = coupes[k + 1]
        val hn = near * tanDemie; val wn = hn * rapport
        val hf = far * tanDemie; val wf = hf * rapport
        val cn = doubleArrayOf(oeil[0] + avant[0] * near, oeil[1] + avant[1] * near, oeil[2] + avant[2] * near)
        val cf = doubleArrayOf(oeil[0] + avant[0] * far, oeil[1] + avant[1] * far, oeil[2] + avant[2] * far)
        val coins = ArrayList<DoubleArray>(8)
        for ((c, hh, ww) in listOf(Triple(cn, hn, wn), Triple(cf, hf, wf))) {
            for (sx in doubleArrayOf(-1.0, 1.0)) for (sy in doubleArrayOf(-1.0, 1.0)) {
                coins.add(doubleArrayOf(c[0] + droite[0] * sx * ww + haut[0] * sy * hh, c[1] + droite[1] * sx * ww + haut[1] * sy * hh, c[2] + droite[2] * sx * ww + haut[2] * sy * hh))
            }
        }
        val centre = DoubleArray(3) { j -> coins.sumOf { it[j] } / 8.0 }
        var rayon = 0.0
        for (q in coins) rayon = max(rayon, sqrt((q[0] - centre[0]) * (q[0] - centre[0]) + (q[1] - centre[1]) * (q[1] - centre[1]) + (q[2] - centre[2]) * (q[2] - centre[2])))
        rayon = kotlin.math.ceil(rayon * 16.0) / 16.0
        val dist = rayon * 2.5 + 40.0
        val vueLum = regarder(doubleArrayOf(centre[0] - dirSoleil[0] * dist, centre[1] - dirSoleil[1] * dist, centre[2] - dirSoleil[2] * dist), centre)
        val proj = ortho(-rayon, rayon, -rayon, rayon, 0.5, dist + rayon * 2.0 + 40.0)
        val mat = multiplier(proj, vueLum)
        val pas = (2.0 * rayon) / ${TAILLE_OMBRE}
        val ox = (mat[12] * rayon) / pas; val oy = (mat[13] * rayon) / pas
        mat[12] += (((kotlin.math.round(ox) - ox) * pas) / rayon).toFloat()
        mat[13] += (((kotlin.math.round(oy) - oy) * pas) / rayon).toFloat()
        mats.add(mat)
    }
    return mats to floatArrayOf(coupes[1].toFloat(), coupes[2].toFloat(), coupes[3].toFloat(), 0f)
}

/** Un ciel panoramique converti (.hciel) : carte cube de fond + carte cube de reflets préfiltrée. */
class Ciel3dHumalis(val fond: Int, val reflets: Int, val horizon: FloatArray, val ambiante: FloatArray) {
    companion object {
        fun charger(octets: ByteArray): Ciel3dHumalis? {
            if (octets.size < 12 || String(octets, 0, 4) != "HCIE") return null
            val b = ByteBuffer.wrap(octets).order(ByteOrder.LITTLE_ENDIAN)
            val len = b.getInt(8)
            if (len <= 0 || len > octets.size - 12) return null
            val json = try { org.json.JSONObject(String(octets, 12, len, Charsets.UTF_8)) } catch (_: Exception) { return null }
            val debut = 12 + len
            val fArr = json.optJSONArray("fond") ?: return null
            val rArr = json.optJSONArray("reflets") ?: return null
            val tailleFond = json.optInt("tailleFond", 0)
            val tailleReflets = json.optInt("tailleReflets", 0)
            val hArr = json.optJSONArray("horizon") ?: return null
            val aArr = json.optJSONArray("ambiante") ?: return null
            if (tailleFond < 1 || tailleFond > 4096 || tailleReflets < 1 || tailleReflets > 4096 ||
                fArr.length() < 2 || rArr.length() < 1 || rArr.length() > 16 ||
                hArr.length() < 3 || aArr.length() < 3) return null
            val fondNiv = listOf(fArr.getInt(0) to fArr.getInt(1))
            val refNiv = (0 until rArr.length()).map { i ->
                val e = rArr.optJSONArray(i) ?: return null
                if (e.length() < 2) return null
                e.getInt(0) to e.getInt(1)
            }
            fun verifierNiveaux(niveaux: List<Pair<Int, Int>>, tailleBase: Int): Boolean {
                niveaux.forEachIndexed { mip, (off, nOct) ->
                    val sz = max(1, tailleBase shr mip)
                    val pas = sz.toLong() * sz.toLong() * 4L
                    if (off < 0 || nOct < 0 || off > octets.size - debut ||
                        6L * pas > (octets.size - debut - off).toLong() ||
                        nOct > octets.size - debut - off) return false
                }
                return true
            }
            if (!verifierNiveaux(fondNiv, tailleFond) || !verifierNiveaux(refNiv, tailleReflets)) return null
            fun creerCube(niveaux: List<Pair<Int, Int>>, tailleBase: Int): Int {
                val t = IntArray(1); GLES30.glGenTextures(1, t, 0)
                GLES30.glBindTexture(GLES30.GL_TEXTURE_CUBE_MAP, t[0])
                niveaux.forEachIndexed { mip, (off, _) ->
                    val sz = max(1, tailleBase shr mip)
                    val pas = sz * sz * 4
                    for (face in 0 until 6) {
                        val buf = ByteBuffer.allocateDirect(pas).apply { put(octets, debut + off + face * pas, pas); position(0) }
                        GLES30.glTexImage2D(GLES30.GL_TEXTURE_CUBE_MAP_POSITIVE_X + face, mip, GLES30.GL_RGBA, sz, sz, 0, GLES30.GL_RGBA, GLES30.GL_UNSIGNED_BYTE, buf)
                    }
                }
                GLES30.glTexParameteri(GLES30.GL_TEXTURE_CUBE_MAP, GLES30.GL_TEXTURE_BASE_LEVEL, 0)
                GLES30.glTexParameteri(GLES30.GL_TEXTURE_CUBE_MAP, GLES30.GL_TEXTURE_MAX_LEVEL, niveaux.size - 1)
                GLES30.glTexParameteri(GLES30.GL_TEXTURE_CUBE_MAP, GLES30.GL_TEXTURE_MIN_FILTER, if (niveaux.size > 1) GLES30.GL_LINEAR_MIPMAP_LINEAR else GLES30.GL_LINEAR)
                GLES30.glTexParameteri(GLES30.GL_TEXTURE_CUBE_MAP, GLES30.GL_TEXTURE_MAG_FILTER, GLES30.GL_LINEAR)
                GLES30.glTexParameteri(GLES30.GL_TEXTURE_CUBE_MAP, GLES30.GL_TEXTURE_WRAP_S, GLES30.GL_CLAMP_TO_EDGE)
                GLES30.glTexParameteri(GLES30.GL_TEXTURE_CUBE_MAP, GLES30.GL_TEXTURE_WRAP_T, GLES30.GL_CLAMP_TO_EDGE)
                return t[0]
            }
            val fondTex = creerCube(fondNiv, tailleFond)
            val refTex = creerCube(refNiv, tailleReflets)
            return Ciel3dHumalis(
                fondTex, refTex,
                floatArrayOf(hArr.getDouble(0).toFloat(), hArr.getDouble(1).toFloat(), hArr.getDouble(2).toFloat()),
                floatArrayOf(aArr.getDouble(0).toFloat(), aArr.getDouble(1).toFloat(), aArr.getDouble(2).toFloat()),
            )
        }
    }
}
private fun normalesDe(m: FloatArray): FloatArray {
    val (a, b, c) = Triple(m[0], m[1], m[2]); val (d, e, f) = Triple(m[4], m[5], m[6]); val (g, h, i) = Triple(m[8], m[9], m[10])
    val A = e * i - f * h; val B = -(d * i - f * g); val C = d * h - e * g
    val det = (a * A + b * B + c * C).let { if (it == 0f) 1f else it }
    return floatArrayOf(A / det, B / det, C / det, -(b * i - c * h) / det, (a * i - c * g) / det, -(a * h - b * g) / det, (b * f - c * e) / det, -(a * f - c * d) / det, (a * e - b * d) / det)
}
/** L'inverse en double précision : le rayon du doigt va du plan proche (0,1 m) au plan lointain (1 000 m), trop loin pour la simple précision. */
private fun inverser(f: FloatArray): DoubleArray {
    val m = DoubleArray(16) { f[it].toDouble() }
    val b00 = m[0] * m[5] - m[1] * m[4]; val b01 = m[0] * m[6] - m[2] * m[4]; val b02 = m[0] * m[7] - m[3] * m[4]; val b03 = m[1] * m[6] - m[2] * m[5]
    val b04 = m[1] * m[7] - m[3] * m[5]; val b05 = m[2] * m[7] - m[3] * m[6]; val b06 = m[8] * m[13] - m[9] * m[12]; val b07 = m[8] * m[14] - m[10] * m[12]
    val b08 = m[8] * m[15] - m[11] * m[12]; val b09 = m[9] * m[14] - m[10] * m[13]; val b10 = m[9] * m[15] - m[11] * m[13]; val b11 = m[10] * m[15] - m[11] * m[14]
    var det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06
    if (det == 0.0) det = 1.0
    return doubleArrayOf(
        (m[5] * b11 - m[6] * b10 + m[7] * b09) / det, (m[2] * b10 - m[1] * b11 - m[3] * b09) / det, (m[13] * b05 - m[14] * b04 + m[15] * b03) / det, (m[10] * b04 - m[9] * b05 - m[11] * b03) / det,
        (m[6] * b08 - m[4] * b11 - m[7] * b07) / det, (m[0] * b11 - m[2] * b08 + m[3] * b07) / det, (m[14] * b02 - m[12] * b05 - m[15] * b01) / det, (m[8] * b05 - m[10] * b02 + m[11] * b01) / det,
        (m[4] * b10 - m[5] * b08 + m[7] * b06) / det, (m[1] * b08 - m[0] * b10 - m[3] * b06) / det, (m[12] * b04 - m[13] * b02 + m[15] * b00) / det, (m[9] * b02 - m[8] * b04 - m[11] * b00) / det,
        (m[5] * b07 - m[4] * b09 - m[6] * b06) / det, (m[0] * b09 - m[1] * b07 + m[2] * b06) / det, (m[13] * b01 - m[12] * b03 - m[14] * b00) / det, (m[8] * b03 - m[9] * b01 + m[10] * b00) / det,
    )
}

/** "#rrggbb" en couleur linéaire. */
private fun lineaire(c: String?, defaut: FloatArray): FloatArray {
    val couleur = JeuHumalis.couleur(c ?: return defaut) ?: return defaut
    return floatArrayOf(Math.pow(couleur.red.toDouble(), 2.2).toFloat(), Math.pow(couleur.green.toDouble(), 2.2).toFloat(), Math.pow(couleur.blue.toDouble(), 2.2).toFloat())
}

/** La boîte d'une fiche 3d : son centre, ses demi-tailles (ou son rayon) et sa rotation. */
class Boite3d(val c: DoubleArray, val e: DoubleArray, val rayon: Double?, val rotation: Double)
fun boite3d(f: Any?): Boite3d? {
    if (f !is Map<*, *>) return null
    val c = doubleArrayOf(nombre(f["x"]), nombre(f["y"]), nombre(f["z"]))
    val r = f["rayon"] as? Number
    return Boite3d(c, doubleArrayOf(nombre(f["largeur"]) / 2, nombre(f["hauteur"]) / 2, nombre(f["profondeur"]) / 2), r?.toDouble(), (f["rotation"] as? Number)?.toDouble() ?: 0.0)
}

// ─── Les modèles (.hmod) ───
class Modele3dHumalis(octets: ByteArray) {
    class Primitive(val P: FloatArray, val N: FloatArray, val U: FloatArray, val I: IntArray, val J: FloatArray?, val W: FloatArray?, val materiau: Int, val U2: FloatArray? = null) // @!vent
    class Primitive(val P: FloatArray, val N: FloatArray, val U: FloatArray, val I: IntArray, val J: FloatArray?, val W: FloatArray?, val materiau: Int, val U2: FloatArray? = null, val PL: FloatArray? = null) // @vent
    /** Ce que le palier R1 lit en plus dans un matériau (.hmod version 2) ; null pour un matériau qui n'en a aucun. */
    class MatiereModele(val lueur: FloatArray?, val forceLueur: Float, val textureLueur: Int?, val occlusion: Int?, val forceOcclusion: Float, val alpha: String?, val seuil: Float, val doubleFace: Boolean, val transformations: Map<String, FloatArray>, val uv2: List<String>)
    class Noeud(val enfants: IntArray, val m: FloatArray?, val t: FloatArray, val r: FloatArray, val s: FloatArray, val maillage: Int?, val peau: Int?)
    class Canal(val noeud: Int, val chemin: String, val T: FloatArray, val V: FloatArray, val marche: Boolean)
    class Piste(val nom: String, val duree: Float, val canaux: List<Canal>)
    class Materiau(val couleur: FloatArray, val metal: Float, val rugosite: Float, val texture: Int?, val relief: Int? = null, val carteRugosite: Int? = null)
    val primitives: List<List<Primitive>>
    val materiaux: List<Materiau>
    val matieres: List<MatiereModele?>
    val fines: List<FloatArray?> // @fines
    val images: List<ByteArray>
    val noeuds: List<Noeud>
    val racines: IntArray
    val peaux: List<Pair<IntArray, FloatArray>>
    val pistes: List<Piste>
    val centreBoite: FloatArray
    val rayonBoite: Float
    val boiteY: FloatArray // @vent

    init {
        val b = ByteBuffer.wrap(octets).order(ByteOrder.LITTLE_ENDIAN)
        if (octets.size < 12 || String(octets, 0, 4) != "HMOD") throw IllegalArgumentException("ce n’est pas un modèle converti par Humalis")
        val longueur = b.getInt(8)
        if (longueur <= 0 || longueur > octets.size - 12) throw IllegalArgumentException("en-tête de modèle HMOD tronqué")
        val json = try { org.json.JSONObject(String(octets, 12, longueur, Charsets.UTF_8)) } catch (_: Exception) { throw IllegalArgumentException("métadonnées de modèle HMOD invalides") }
        val debut = 12 + longueur
        fun verifierBornes(o: Int, cnt: Int, tailleElt: Long): Int {
            if (o < 0 || cnt < 0 || o > octets.size - debut || cnt.toLong() * tailleElt > (octets.size - debut - o).toLong()) {
                throw IllegalArgumentException("tranche binaire HMOD hors limites")
            }
            return debut + o
        }
        fun f(a: org.json.JSONArray?): FloatArray { if (a == null) return FloatArray(0); if (a.length() < 2) throw IllegalArgumentException("tranche flottante HMOD invalide"); val off = verifierBornes(a.getInt(0), a.getInt(1), 4L); return FloatArray(a.getInt(1)) { b.getFloat(off + it * 4) } }
        fun e(a: org.json.JSONArray?): IntArray { if (a == null) return IntArray(0); if (a.length() < 2) throw IllegalArgumentException("tranche entière HMOD invalide"); val off = verifierBornes(a.getInt(0), a.getInt(1), 4L); return IntArray(a.getInt(1)) { b.getInt(off + it * 4) } }
        fun d(a: org.json.JSONArray?, defaut: FloatArray) = if (a == null) defaut else FloatArray(a.length()) { a.getDouble(it).toFloat() }
        val ms = json.getJSONArray("maillages")
        primitives = (0 until ms.length()).map { i -> val l = ms.getJSONArray(i); (0 until l.length()).map { k -> val p = l.getJSONObject(k)
            Primitive(f(p.optJSONArray("positions")), f(p.optJSONArray("normales")), f(p.optJSONArray("uvs")), e(p.optJSONArray("indices")), p.optJSONArray("articulations")?.let { f(it) }, p.optJSONArray("poids")?.let { f(it) }, p.optInt("materiau", -1), p.optJSONArray("uvs2")?.let { f(it) }) } } // @!vent
            Primitive(f(p.optJSONArray("positions")), f(p.optJSONArray("normales")), f(p.optJSONArray("uvs")), e(p.optJSONArray("indices")), p.optJSONArray("articulations")?.let { f(it) }, p.optJSONArray("poids")?.let { f(it) }, p.optInt("materiau", -1), p.optJSONArray("uvs2")?.let { f(it) }, p.optJSONArray("plie")?.let { f(it) }) } } // @vent
        val mats = json.getJSONArray("materiaux")
        materiaux = (0 until mats.length()).map { val m = mats.getJSONObject(it); val coul = d(m.optJSONArray("couleur"), floatArrayOf(1f, 1f, 1f, 1f)); if (coul.size < 4) throw IllegalArgumentException("couleur HMOD invalide"); Materiau(coul, m.optDouble("metal", 1.0).toFloat(), m.optDouble("rugosite", 1.0).toFloat(), if (m.has("texture")) m.getInt("texture") else null, if (m.has("relief")) m.getInt("relief") else null, if (m.has("carteRugosite")) m.getInt("carteRugosite") else null) }
        val champsMatiere = listOf("lueur", "textureLueur", "occlusion", "alpha", "doubleFace", "transformations", "uv2")
        matieres = (0 until mats.length()).map { val m = mats.getJSONObject(it)
            if (champsMatiere.none { c -> m.has(c) }) null else {
                val tr = m.optJSONObject("transformations")
                val transformations = HashMap<String, FloatArray>()
                tr?.keys()?.forEach { nomT -> transformations[nomT] = d(tr.optJSONArray(nomT), floatArrayOf(1f, 0f, 0f, 0f, 1f, 0f)) }
                val u2 = m.optJSONArray("uv2")
                MatiereModele(m.optJSONArray("lueur")?.let { a -> d(a, floatArrayOf(0f, 0f, 0f)) }, m.optDouble("forceLueur", 1.0).toFloat(), if (m.has("textureLueur")) m.getInt("textureLueur") else null, if (m.has("occlusion")) m.getInt("occlusion") else null, m.optDouble("forceOcclusion", 1.0).toFloat(), if (m.has("alpha")) m.getString("alpha") else null, m.optDouble("seuil", 0.5).toFloat(), m.optBoolean("doubleFace", false), transformations, (0 until (u2?.length() ?: 0)).map { k -> u2!!.getString(k) })
            }
        }
        // @fines:debut
        fines = (0 until mats.length()).map { val m = mats.getJSONObject(it)
            if (!m.has("vernis") && !m.has("velours") && !m.has("translucidite") && !m.has("refraction")) null else {
                val teinte = d(m.optJSONArray("couleurVelours"), floatArrayOf(0f, 0f, 0f))
                if (teinte.size < 3) throw IllegalArgumentException("couleurVelours HMOD invalide")
                // f2.z : la transmission du modèle (palier R4c), que le moteur lit pour en faire un transparent.
                finesDe(m.optDouble("vernis", 0.0).toFloat(), m.optDouble("rugositeVernis", ${RUGOSITE_VERNIS}).toFloat(), teinte, m.optDouble("rugositeVelours", m.optDouble("rugosite", 0.5)).toFloat(), m.optDouble("translucidite", 0.0).toFloat(), m.optDouble("epaisseur", 0.1).toFloat(), m.optDouble("refraction", 1.5).toFloat()).also { it[10] = m.optDouble("transparence", 0.0).toFloat() }
            }
        }
        // @fines:fin
        val ims = json.getJSONArray("images")
        images = (0 until ims.length()).map { val im = ims.getJSONObject(it); val o = im.getInt("debut"); val l = im.getInt("longueur"); val absO = verifierBornes(o, l, 1L); octets.copyOfRange(absO, absO + l) }
        val ns = json.getJSONArray("noeuds")
        noeuds = (0 until ns.length()).map { val n = ns.getJSONObject(it)
            val enf = n.optJSONArray("enfants")
            val mat = n.optJSONArray("m")?.let { a -> d(a, IDENTITE) }
            val tr = d(n.optJSONArray("t"), floatArrayOf(0f, 0f, 0f))
            val rt = d(n.optJSONArray("r"), floatArrayOf(0f, 0f, 0f, 1f))
            val sc = d(n.optJSONArray("s"), floatArrayOf(1f, 1f, 1f))
            if ((mat != null && mat.size < 16) || tr.size < 3 || rt.size < 4 || sc.size < 3) throw IllegalArgumentException("nœud HMOD invalide")
            Noeud(IntArray(enf?.length() ?: 0) { k -> enf!!.getInt(k) }, mat, tr, rt, sc, if (n.has("maillage")) n.getInt("maillage") else null, if (n.has("peau")) n.getInt("peau") else null) }
        val rs = json.getJSONArray("racines")
        racines = IntArray(rs.length()) { rs.getInt(it) }
        val etatNoeud = ByteArray(noeuds.size)
        val pile = ArrayList<Pair<Int, Boolean>>()
        for (r in racines) {
            if (r < 0 || r >= noeuds.size) throw IllegalArgumentException("racine de nœud HMOD invalide")
            if (etatNoeud[r].toInt() == 0) pile.add(r to false)
            while (pile.isNotEmpty()) {
                val (idx, sortie) = pile.removeAt(pile.size - 1)
                if (sortie) { etatNoeud[idx] = 2; continue }
                if (etatNoeud[idx].toInt() == 1) throw IllegalArgumentException("hiérarchie de nœuds HMOD cyclique")
                if (etatNoeud[idx].toInt() != 0) continue
                etatNoeud[idx] = 1
                pile.add(idx to true)
                for (enf in noeuds[idx].enfants) {
                    if (enf < 0 || enf >= noeuds.size || etatNoeud[enf].toInt() == 1) throw IllegalArgumentException("lien de nœud HMOD invalide")
                    if (etatNoeud[enf].toInt() == 0) pile.add(enf to false)
                }
            }
        }
        val ps = json.getJSONArray("peaux")
        peaux = (0 until ps.length()).map { val p = ps.getJSONObject(it); val a = p.getJSONArray("articulations"); IntArray(a.length()) { k -> a.getInt(k) } to f(p.getJSONArray("inverses")) }
        val an = json.getJSONArray("animations")
        pistes = (0 until an.length()).map { val a = an.getJSONObject(it); val cs = a.getJSONArray("canaux")
            Piste(a.getString("nom"), a.optDouble("duree", 0.0).toFloat(), (0 until cs.length()).map { k -> val c = cs.getJSONObject(k)
                Canal(c.getInt("noeud"), c.getString("chemin"), f(c.getJSONArray("temps")), f(c.getJSONArray("valeurs")), c.optBoolean("marche", false)) }) }
        val bJson = json.optJSONObject("boite")
        val bMin = bJson?.optJSONArray("min")
        val bMax = bJson?.optJSONArray("max")
        if (bMin != null && bMax != null && bMin.length() >= 3 && bMax.length() >= 3) {
            val mn0 = bMin.optDouble(0, 0.0); val mn1 = bMin.optDouble(1, 0.0); val mn2 = bMin.optDouble(2, 0.0)
            val mx0 = bMax.optDouble(0, 0.0); val mx1 = bMax.optDouble(1, 0.0); val mx2 = bMax.optDouble(2, 0.0)
            centreBoite = floatArrayOf(((mn0 + mx0) * 0.5).toFloat(), ((mn1 + mx1) * 0.5).toFloat(), ((mn2 + mx2) * 0.5).toFloat())
            val dx = mx0 - mn0; val dy = mx1 - mn1; val dz = mx2 - mn2
            rayonBoite = max(0.25, sqrt(dx * dx + dy * dy + dz * dz) * 0.5).toFloat()
            boiteY = floatArrayOf(mn1.toFloat(), mx1.toFloat()) // @vent
        } else {
            centreBoite = floatArrayOf(0f, 0f, 0f)
            rayonBoite = 1f
            boiteY = floatArrayOf(0f, 1f) // @vent
        }
    }

    /** Les matrices des nœuds à ce moment de cette animation (en boucle). */
    /** Les sommets et les triangles du modèle au repos, dans son repère (niveau 4 : sa forme solide). */
    fun geometrie(): Pair<FloatArray, IntArray> {
        val mondes = poses(null, 0f)
        val points = ArrayList<Float>()
        val indices = ArrayList<Int>()
        for ((i, noeud) in noeuds.withIndex()) {
            val maillage = noeud.maillage ?: continue
            if (maillage < 0 || maillage >= primitives.size) continue
            val m = if (noeud.peau != null) IDENTITE else mondes[i]
            if (m.size < 16) continue
            for (p in primitives[maillage]) {
                val base = points.size / 3
                var v = 0
                while (v + 2 < p.P.size) {
                    val x = p.P[v]; val y = p.P[v + 1]; val z = p.P[v + 2]
                    for (l in 0 until 3) points.add(m[l] * x + m[4 + l] * y + m[8 + l] * z + m[12 + l])
                    v += 3
                }
                for (k in p.I) indices.add(k + base)
            }
        }
        return points.toFloatArray() to indices.toIntArray()
    }

    class PoseLocale(val m: FloatArray?, var t: FloatArray, var r: FloatArray, var s: FloatArray)
    class EtatAnimModele {
        var cle: String? = null
        var temps: Float = 0f
        var fonduPose: List<PoseLocale>? = null
        var fonduDuree: Float = 0f
        var fonduEcoule: Float = 0f
        var dernierePose: List<PoseLocale>? = null
    }

    private fun slerpQuat(q1: FloatArray, q2: FloatArray, frac: Float): FloatArray {
        var d = q1[0] * q2[0] + q1[1] * q2[1] + q1[2] * q2[2] + q1[3] * q2[3]
        var b0 = q2[0]; var b1 = q2[1]; var b2 = q2[2]; var b3 = q2[3]
        if (d < 0f) { b0 = -b0; b1 = -b1; b2 = -b2; b3 = -b3; d = -d }
        d = min(1f, d)
        var w1 = 1f - frac; var w2 = frac
        if (d < 0.9995f) {
            val o = acos(d); val so = sin(o)
            w1 = sin((1f - frac) * o) / so
            w2 = sin(frac * o) / so
        }
        val qx = q1[0] * w1 + b0 * w2; val qy = q1[1] * w1 + b1 * w2; val qz = q1[2] * w1 + b2 * w2; val qw = q1[3] * w1 + b3 * w2
        val len = sqrt((qx * qx + qy * qy + qz * qz + qw * qw).toDouble()).toFloat()
        val inv = if (len > 0f) 1f / len else 1f
        return floatArrayOf(qx * inv, qy * inv, qz * inv, qw * inv)
    }

    fun echantillonnerPose(animation: String?, tempsLocal: Float, boucle: Boolean): List<PoseLocale> {
        val locaux = noeuds.map { PoseLocale(it.m, it.t.copyOf(), it.r.copyOf(), it.s.copyOf()) }
        val piste = pistes.firstOrNull { it.nom == animation }
        if (piste != null && piste.duree > 0f) {
            val t = if (boucle) {
                val rem = tempsLocal % piste.duree
                if (rem < 0f) rem + piste.duree else rem
            } else {
                min(piste.duree, max(0f, tempsLocal))
            }
            for (c in piste.canaux) {
                if (c.noeud < 0 || c.noeud >= locaux.size || locaux[c.noeud].m != null || c.T.isEmpty()) continue
                val k = if (c.chemin == "r") 4 else 3
                var i = 0; var j = 0; var frac = 0f
                if (t <= c.T[0]) {
                    i = 0; j = 0; frac = 0f
                } else if (t >= c.T[c.T.size - 1]) {
                    i = c.T.size - 1; j = i; frac = 0f
                } else {
                    while (i < c.T.size - 1 && c.T[i + 1] <= t) i++
                    j = min(i + 1, c.T.size - 1)
                    frac = if (c.T[j] > c.T[i] && !c.marche) min(1f, max(0f, (t - c.T[i]) / (c.T[j] - c.T[i]))) else 0f
                }
                if (j * k + k > c.V.size || i * k + k > c.V.size) continue
                val vA = c.V.copyOfRange(i * k, i * k + k)
                val vB = c.V.copyOfRange(j * k, j * k + k)
                if (k == 4) {
                    locaux[c.noeud].r = slerpQuat(vA, vB, frac)
                } else {
                    val v = floatArrayOf(vA[0] + (vB[0] - vA[0]) * frac, vA[1] + (vB[1] - vA[1]) * frac, vA[2] + (vB[2] - vA[2]) * frac)
                    if (c.chemin == "t") locaux[c.noeud].t = v else locaux[c.noeud].s = v
                }
            }
        }
        return locaux
    }

    fun melangerPoses(p1: List<PoseLocale>, p2: List<PoseLocale>, facteur: Float): List<PoseLocale> {
        val f = min(1f, max(0f, facteur))
        return p1.mapIndexed { idx, l1 ->
            val l2 = p2.getOrNull(idx)
            if (l2 == null || l1.m != null || l2.m != null) l1
            else PoseLocale(
                null,
                floatArrayOf(l1.t[0] + (l2.t[0] - l1.t[0]) * f, l1.t[1] + (l2.t[1] - l1.t[1]) * f, l1.t[2] + (l2.t[2] - l1.t[2]) * f),
                slerpQuat(l1.r, l2.r, f),
                floatArrayOf(l1.s[0] + (l2.s[0] - l1.s[0]) * f, l1.s[1] + (l2.s[1] - l1.s[1]) * f, l1.s[2] + (l2.s[2] - l1.s[2]) * f),
            )
        }
    }

    fun matricesMondes(locaux: List<PoseLocale>): Array<FloatArray> {
        val mondes = Array(noeuds.size) { IDENTITE }
        val visites = BooleanArray(noeuds.size)
        val pile = ArrayList<Pair<Int, FloatArray>>()
        for (r in racines) if (r >= 0 && r < noeuds.size) pile.add(r to IDENTITE)
        while (pile.isNotEmpty()) {
            val (i, parent) = pile.removeAt(pile.size - 1)
            if (visites[i]) continue
            visites[i] = true
            val l = locaux[i]
            val m = multiplier(parent, l.m ?: depuisTRS(l.t, l.r, l.s))
            mondes[i] = m
            for (e in noeuds[i].enfants) {
                if (e >= 0 && e < noeuds.size && !visites[e]) pile.add(e to m)
            }
        }
        return mondes
    }

    fun poses(animation: String?, temps: Float): Array<FloatArray> =
        matricesMondes(echantillonnerPose(animation, temps, true))

    fun evaluer(f: Forme3dJeu, dt: Float, etat: EtatAnimModele): Array<FloatArray> {
        val boucle = !f.sansBoucle
        val vit = (f.vitesseAnim ?: 1.0).let { if (it > 0.0) it.toFloat() else 1f }
        val dureeFondu = max(0.0, f.fondu ?: 0.0).toFloat()
        val estMelange = f.melange1 != null && f.melange2 != null
        val cleCible = if (estMelange) "mel:${"$"}{f.melange1}\u0000${"$"}{f.melange2}" else "anim:${"$"}{f.animation ?: ""}"
        val pasSec = max(0f, dt)
        if (etat.cle == null) {
            etat.cle = cleCible
            etat.temps = 0f
            etat.fonduPose = null
            etat.fonduDuree = 0f
            etat.fonduEcoule = 0f
        } else if (cleCible != etat.cle) {
            val derniere = etat.dernierePose
            if (dureeFondu > 0f && derniere != null) {
                etat.fonduPose = derniere
                etat.fonduDuree = dureeFondu
                etat.fonduEcoule = 0f
            } else {
                etat.fonduPose = null
                etat.fonduDuree = 0f
                etat.fonduEcoule = 0f
            }
            etat.cle = cleCible
            etat.temps = 0f
        } else {
            etat.temps += pasSec * vit
            if (etat.fonduPose != null) {
                etat.fonduEcoule += pasSec
                if (etat.fonduEcoule >= etat.fonduDuree) etat.fonduPose = null
            }
        }
        var pose = if (estMelange) {
            val p1 = echantillonnerPose(f.melange1, etat.temps, boucle)
            val p2 = echantillonnerPose(f.melange2, etat.temps, boucle)
            melangerPoses(p1, p2, min(1.0, max(0.0, f.melangeFacteur)).toFloat())
        } else {
            echantillonnerPose(f.animation, etat.temps, boucle)
        }
        val fp = etat.fonduPose
        if (fp != null) {
            val alpha = if (etat.fonduDuree > 0f) min(1f, max(0f, etat.fonduEcoule / etat.fonduDuree)) else 1f
            pose = melangerPoses(fp, pose, alpha)
        }
        etat.dernierePose = pose
        return matricesMondes(pose)
    }

    /** Matrices d'os à plat (${entierKt(OS_MAX)} × 16 flottants = 8 Ko en std140) pour l'UBO OpenGL ES 3.0. */
    fun matricesOs(indice: Int, mondes: Array<FloatArray>, sortie: FloatArray) {
        val (articulations, inverses) = peaux[indice]
        val compte = min(${entierKt(OS_MAX)}, articulations.size)
        for (k in 0 until compte) {
            val n = articulations[k]
            val os = multiplier(mondes[n], inverses.copyOfRange(k * 16, k * 16 + 16))
            System.arraycopy(os, 0, sortie, k * 16, 16)
        }
        for (k in compte until ${entierKt(OS_MAX)}) {
            val base = k * 16
            java.util.Arrays.fill(sortie, base, base + 16, 0f)
            sortie[base] = 1f; sortie[base + 5] = 1f; sortie[base + 10] = 1f; sortie[base + 15] = 1f
        }
    }
}

// ─── Les géométries : cube, sphère et plan, de taille 1, centrés ───
private class Geometrie(val P: FloatArray, val N: FloatArray, val U: FloatArray, val I: IntArray)
// ─── La matière (palier R1 du rendu réaliste) : lueur, occlusion cuite, découpe, mélange, UV déplacées ───
/** La matière d'un dessin : les ${TAILLE_MATIERE} vec4 du programme « matière » (même ordre que nuanceurs.ts), son mode d'alpha (0 opaque, 1 découpe, 2 mélange), ses faces et ses images. */
class Matiere3dHumalis(val valeurs: FloatArray, val mode: Int, val doubleFace: Boolean, val texture: Int?, val lueur: Int?, val occlusion: Int?) {
    val decoupe: Boolean get() = valeurs[46] > 0f
    val fine: Boolean get() = valeurs.size > ${TAILLE_MATIERE * 4} // @fines
    val refringent: Boolean get() = mode == 2 && valeurs.size > ${TAILLE_MATIERE * 4} && valeurs[60] > 1f // @fines
}
private val TEXTURES_MATIERE = listOf("texture", "relief", "carteRugosite", "textureLueur", "occlusion")
private fun remplirMatiere(rep: Float, transformations: Map<String, FloatArray>, uv2: List<String>, lueur: FloatArray, aTexLueur: Boolean, forceOcclusion: Float, mode: Int, seuil: Float, alpha: Float): FloatArray { // @!fines
private fun remplirMatiere(rep: Float, transformations: Map<String, FloatArray>, uv2: List<String>, lueur: FloatArray, aTexLueur: Boolean, forceOcclusion: Float, mode: Int, seuil: Float, alpha: Float, fines: FloatArray? = null): FloatArray { // @fines
    val v = FloatArray(${TAILLE_MATIERE * 4}) // @!fines
    val v = FloatArray(if (fines != null) ${TAILLE_MATIERE_FINE * 4} else ${TAILLE_MATIERE * 4}) // @fines
    TEXTURES_MATIERE.forEachIndexed { k, nom ->
        val t = transformations[nom]?.takeIf { it.size == 6 } ?: floatArrayOf(rep, 0f, 0f, 0f, rep, 0f)
        floatArrayOf(t[0], t[1], t[2], if (uv2.contains(nom)) 1f else 0f, t[3], t[4], t[5], 0f).copyInto(v, k * 8)
    }
    floatArrayOf(lueur[0], lueur[1], lueur[2], if (aTexLueur) 1f else 0f, forceOcclusion, mode.toFloat(), seuil, alpha).copyInto(v, 40)
    fines?.copyInto(v, ${TAILLE_MATIERE * 4}) // @fines
    return v
}
// @fines:debut
/** Les matières fines (palier R4) : les quatre vec4 de plus (12 à 15) — vernis (force, rugosité), velours (teinte, rugosité), translucidité (force, épaisseur), réfraction (indice, épaisseur). */
private fun finesDe(vernis: Float, rugositeVernis: Float, teinte: FloatArray, rugositeVelours: Float, translucidite: Float, epaisseur: Float, refraction: Float): FloatArray =
    floatArrayOf(vernis, rugositeVernis, 0f, 0f, teinte[0], teinte[1], teinte[2], rugositeVelours, translucidite, epaisseur, 0f, 0f, refraction, epaisseur, 0f, 0f)
/** Les remplacements de la variante « fines » (les mêmes que ceux vérifiés à la compilation de Humalis). */
private val FINES_GLSL: Array<Pair<String, String>> = arrayOf(${remplacementsFines('glsl').map((r) => `${texteKt(r.avant)} to ${texteKt(r.apres)}`).join(', ')})
private fun finesGlsl(source: String): String = FINES_GLSL.fold(source) { s, (avant, apres) -> s.replace(avant, apres) }
// @fines:fin
/** Les remplacements de la variante « vent » des programmes de sommets (les mêmes que ceux vérifiés à la compilation de Humalis). */ // @vent
private val VENT_GLSL: Array<Pair<String, String>> = arrayOf(${remplacementsVent('glsl').map((r) => `${texteKt(r.avant)} to ${texteKt(r.apres)}`).join(', ')}) // @vent
// @studio:debut
private val STUDIO_GLSL: Array<Pair<String, String>> = arrayOf(${remplacementsStudio('glsl').map((r) => `${texteKt(r.avant)} to ${texteKt(r.apres)}`).join(', ')})
private fun studioGlsl(source: String): String =
    if (source.contains("eclairementStudioHumalis")) source else STUDIO_GLSL.fold(source) { s, (avant, apres) -> s.replace(avant, apres) }
private class LumieresStudioGl(val n: Int, val pos: FloatArray, val dir: FloatArray, val col: FloatArray, val axeU: FloatArray, val axeV: FloatArray)
private fun preparerStudioGl(liste: List<Forme3dJeu>): LumieresStudioGl? {
    val studio = liste.filter { it.genre == "projecteur" || it.genre == "panneau" }.take(${LUMIERES_STUDIO_MAX})
    if (studio.isEmpty()) return null
    val pos = FloatArray(studio.size * 4)
    val dir = FloatArray(studio.size * 4)
    val col = FloatArray(studio.size * 4)
    val axeU = FloatArray(studio.size * 4)
    val axeV = FloatArray(studio.size * 4)
    for ((i, s) in studio.withIndex()) {
        val d = unite(doubleArrayOf(s.cx - s.x, s.cy - s.y, s.cz - s.z))
        val portee = max(0.01, s.portee).toFloat()
        val estPanneau = s.genre == "panneau"
        val intensite = max(0.0, s.i ?: if (estPanneau) 8.0 else 10.0).toFloat()
        val c = lineaire(s.couleur, floatArrayOf(1f, 1f, 1f))
        val o = i * 4
        pos[o] = s.x.toFloat(); pos[o + 1] = s.y.toFloat(); pos[o + 2] = s.z.toFloat(); pos[o + 3] = portee
        if (estPanneau) {
            val ref = if (kotlin.math.abs(d[1]) > 0.99) doubleArrayOf(0.0, 0.0, 1.0) else doubleArrayOf(0.0, 1.0, 0.0)
            val u = unite(croix(ref, d))
            val v = unite(croix(d, u))
            dir[o] = d[0].toFloat(); dir[o + 1] = d[1].toFloat(); dir[o + 2] = d[2].toFloat(); dir[o + 3] = -2f
            col[o] = c[0] * intensite; col[o + 1] = c[1] * intensite; col[o + 2] = c[2] * intensite; col[o + 3] = 0f
            axeU[o] = u[0].toFloat(); axeU[o + 1] = u[1].toFloat(); axeU[o + 2] = u[2].toFloat(); axeU[o + 3] = (max(0.01, s.l) * 0.5).toFloat()
            axeV[o] = v[0].toFloat(); axeV[o + 1] = v[1].toFloat(); axeV[o + 2] = v[2].toFloat(); axeV[o + 3] = (max(0.01, s.h) * 0.5).toFloat()
        } else {
            val demi = max(5.0, min(170.0, s.champ)) * 0.5 * Math.PI / 180.0
            dir[o] = d[0].toFloat(); dir[o + 1] = d[1].toFloat(); dir[o + 2] = d[2].toFloat(); dir[o + 3] = cos(demi).toFloat()
            col[o] = c[0] * intensite; col[o + 1] = c[1] * intensite; col[o + 2] = c[2] * intensite; col[o + 3] = cos(demi * 0.8).toFloat()
        }
    }
    return LumieresStudioGl(studio.size, pos, dir, col, axeU, axeV)
}
// @studio:fin
/** Les UV des programmes « matière » : les deux jeux à la suite (u, v, u2, v2) ; le second reprend le premier s'il manque. */
private fun uv4De(U: FloatArray, U2: FloatArray?): FloatArray {
    val n = U.size / 2
    val second = if (U2 != null && U2.size == U.size) U2 else U
    val r = FloatArray(n * 4)
    for (i in 0 until n) { r[i * 4] = U[i * 2]; r[i * 4 + 1] = U[i * 2 + 1]; r[i * 4 + 2] = second[i * 2]; r[i * 4 + 3] = second[i * 2 + 1] }
    return r
}
/** Le centre d'une primitive placée par une matrice (pour trier les transparents). */
private fun centrePlace(m: FloatArray, P: FloatArray): DoubleArray {
    if (P.size < 3) return doubleArrayOf(m[12].toDouble(), m[13].toDouble(), m[14].toDouble())
    val mn = floatArrayOf(P[0], P[1], P[2]); val mx = floatArrayOf(P[0], P[1], P[2])
    var i = 0
    while (i + 2 < P.size) { for (k in 0 until 3) { mn[k] = min(mn[k], P[i + k]); mx[k] = max(mx[k], P[i + k]) }; i += 3 }
    val c = FloatArray(3) { (mn[it] + mx[it]) / 2 }
    return DoubleArray(3) { l -> (m[l] * c[0] + m[4 + l] * c[1] + m[8 + l] * c[2] + m[12 + l]).toDouble() }
}

private fun geometrieCube(): Geometrie {
    val faces = listOf(
        listOf(floatArrayOf(1f, 0f, 0f), floatArrayOf(0f, 0f, -1f), floatArrayOf(0f, 1f, 0f)), listOf(floatArrayOf(-1f, 0f, 0f), floatArrayOf(0f, 0f, 1f), floatArrayOf(0f, 1f, 0f)),
        listOf(floatArrayOf(0f, 1f, 0f), floatArrayOf(1f, 0f, 0f), floatArrayOf(0f, 0f, -1f)), listOf(floatArrayOf(0f, -1f, 0f), floatArrayOf(1f, 0f, 0f), floatArrayOf(0f, 0f, 1f)),
        listOf(floatArrayOf(0f, 0f, 1f), floatArrayOf(1f, 0f, 0f), floatArrayOf(0f, 1f, 0f)), listOf(floatArrayOf(0f, 0f, -1f), floatArrayOf(-1f, 0f, 0f), floatArrayOf(0f, 1f, 0f)))
    val P = ArrayList<Float>(); val N = ArrayList<Float>(); val U = ArrayList<Float>(); val I = ArrayList<Int>()
    faces.forEachIndexed { f, (n, x, y) ->
        for ((a, b) in listOf(-1f to -1f, 1f to -1f, 1f to 1f, -1f to 1f)) {
            for (k in 0 until 3) P.add((n[k] + a * x[k] + b * y[k]) / 2)
            for (k in 0 until 3) N.add(n[k])
            U.add((a + 1) / 2); U.add((1 - b) / 2)
        }
        val o = f * 4
        I.addAll(listOf(o, o + 1, o + 2, o, o + 2, o + 3))
    }
    return Geometrie(P.toFloatArray(), N.toFloatArray(), U.toFloatArray(), I.toIntArray())
}
private fun geometrieSphere(): Geometrie {
    val P = ArrayList<Float>(); val U = ArrayList<Float>(); val I = ArrayList<Int>()
    val L = 32; val H = 16
    for (y in 0..H) for (x in 0..L) {
        val t = y.toDouble() / H * Math.PI; val f = x.toDouble() / L * Math.PI * 2
        P.add((sin(t) * cos(f)).toFloat()); P.add(cos(t).toFloat()); P.add((-sin(t) * sin(f)).toFloat())
        U.add(x.toFloat() / L); U.add(y.toFloat() / H)
    }
    for (y in 0 until H) for (x in 0 until L) { val a = y * (L + 1) + x; val b = a + L + 1; I.addAll(listOf(a, b, a + 1, a + 1, b, b + 1)) }
    return Geometrie(P.toFloatArray(), P.toFloatArray(), U.toFloatArray(), I.toIntArray())
}
private fun geometriePlan() = Geometrie(floatArrayOf(-0.5f, 0f, 0.5f, 0.5f, 0f, 0.5f, 0.5f, 0f, -0.5f, -0.5f, 0f, -0.5f), floatArrayOf(0f, 1f, 0f, 0f, 1f, 0f, 0f, 1f, 0f, 0f, 1f, 0f), floatArrayOf(0f, 1f, 1f, 1f, 1f, 0f, 0f, 0f), intArrayOf(0, 1, 2, 0, 2, 3))

private fun tamponF(a: FloatArray): FloatBuffer = ByteBuffer.allocateDirect(max(4, a.size * 4)).order(ByteOrder.nativeOrder()).asFloatBuffer().apply { put(a); position(0) }
private fun tamponI(a: IntArray): IntBuffer = ByteBuffer.allocateDirect(max(4, a.size * 4)).order(ByteOrder.nativeOrder()).asIntBuffer().apply { put(a); position(0) }

/** L'angle horizontal ajouté par « tourner la camera de … », et les moteurs ouverts (pour le toucher d'une fiche et les terrains). */
object Camera3dHumalis {
    @Volatile var angle = 0.0
    fun tourner(degres: Double) { if (degres.isFinite()) angle += degres }
    val moteurs = java.util.concurrent.CopyOnWriteArraySet<Moteur3dHumalis>()
    /** Le son 3d (niveau 5G, Son3D.kt) : chaque image, les formes et la caméra (fil du dessin) ; à la fin, la scène qui part. */
    @Volatile var sonPas: ((Any, List<Forme3dJeu>, DoubleArray, DoubleArray) -> Unit)? = null
    @Volatile var sonFin: ((Any) -> Unit)? = null
    /** « si la zone "village" est chargee : » (niveau 5E, phrase 48). */
    val zonesChargees = ConcurrentHashMap<String, Boolean>()
    fun zoneChargee(nom: String): Boolean = zonesChargees[nom] == true
    /** « si l'utilisateur touche voiture » : un doigt posé sur une scène 3d, dont le rayon rencontre la fiche. */
    fun objetTouche(f: Any?): Boolean { val b = boite3d(f) ?: return false; return moteurs.any { it.touche(b) } }
    /** « hauteur du terrain "…" a x, z » : altitude bilinéaire exacte, 0.0 hors du terrain. */
    fun hauteurTerrain(fichier: String, ressource: String, x: Double, z: Double): Double {
        if (!x.isFinite() || !z.isFinite()) return 0.0
        for (m in moteurs) {
            val f = m.liste.firstOrNull { it.genre == "terrain" && (it.terrainFichier == fichier || it.terrain == ressource) } ?: continue
            val t = terrain3dDepuisAssets(f.terrain ?: ressource) ?: continue
            return t.hauteurMonde(x, z, f.x, f.y, f.z, f.l, f.p, f.h) ?: 0.0
        }
        return 0.0
    }
}

/** Le moteur d'une scène : ses programmes, ses tampons, ses textures, et l'état d'une image à l'autre (fil du dessin). */
class Moteur3dHumalis(val largeur: Double, val hauteur: Double, val ciel: Boolean, val fond: String?) : GLSurfaceView.Renderer {
    /** L'identifiant de la scène : il retrouve les cases de ses vues de dessus (CasesVueDessusHumalis). */
    var idScene = ""
    @Volatile var liste: List<Forme3dJeu> = emptyList()
    @Volatile var materiaux: Map<String, Materiau3dJeu> = emptyMap()
    val poses = java.util.concurrent.ConcurrentHashMap<Int, Pair<Float, Float>>()
    private var formes = 0
    private var formesPeau = 0
    private var formesInst = 0
    private var cielProg = 0
    /** Les vues de dessus : leur programme de recopie, leurs textures par rang, leur rythme. */
    private var copieProg = 0
    private val vuesDessusGl = HashMap<Int, IntArray>()
    private val rythmeDessus = RythmeVueDessusHumalis()
    private var derniereImageDessus = -1L
    private var ombreProg = 0
    private var ombrePeauProg = 0
    private var ombreInstProg = 0
    private var uboOs = 0
    private val tamponOs = FloatArray(${entierKt(OS_MAX)} * 16)
    private val tamponOsBuf: FloatBuffer = ByteBuffer.allocateDirect(${entierKt(OS_MAX)} * 64).order(ByteOrder.nativeOrder()).asFloatBuffer()
    private val lieux = HashMap<String, Int>()
    private val lieuxPeau = HashMap<String, Int>()
    private val lieuxInst = HashMap<String, Int>()
    // La matière (palier R1) : ses programmes ne sont compilés qu'au premier matériau qui en a besoin.
    private var formesR1 = 0
    private var formesPeauR1 = 0
    private var formesInstR1 = 0
    private var ombreDecoupe = 0
    private var ombrePeauDecoupe = 0
    private var ombreInstDecoupe = 0
    private val lieuxR1 = HashMap<String, Int>()
    private val sourcesProgrammes = HashMap<Int, Pair<String, String>>() // @sources
    // @vent:debut
    // Le vent (palier R4d, phrase 72) : la scène en a (direction x, z, force) ; les modèles « avec feuillage » plient,
    // leurs ombres aussi (C18). Les programmes « vent » sont tirés des programmes choisis pour la scène, au premier besoin.
    var vent: FloatArray? = null
    private var tempsVent = 0f
    private val progVent = HashMap<Int, Int>()
    private val programmesVent = HashSet<Int>()
    private val lieuxVent = HashMap<Int, HashMap<String, Int>>()
    private val plieLies = HashSet<Int>()
    private fun programmeVent(prog: Int): Int = progVent.getOrPut(prog) {
        val (sommets, pixels) = sourcesProgrammes.getValue(prog)
        programme(VENT_GLSL.fold(sommets) { t, (avant, apres) -> t.replace(avant, apres) }, pixels).also { programmesVent.add(it) }
    }
    /** Le programme d'un dessin (genre 1 : formes ou instances ; 0 : peau, qui ne plie pas) : sa variante « vent » si la forme a du feuillage. */
    private fun ventSi(f: Forme3dJeu, genre: Int, prog: Int): Int = if (genre != 0 && f.feuillage && vent != null) programmeVent(prog) else prog
    private fun lieuxSelon(prog: Int, cache: HashMap<String, Int>): HashMap<String, Int> = if (prog in programmesVent) lieuxVent.getOrPut(prog) { HashMap() } else cache
    /** Les réglages du vent d'un modèle : direction et force ; temps, boîte et peinture ; place et échelle (une instance prend les siennes). */
    private fun poserVent(lieuDe: (String) -> Int, modele: Modele3dHumalis, p: Modele3dHumalis.Primitive, place: FloatArray?, echelle: Float) {
        val v = vent ?: return
        GLES30.glUniform4f(lieuDe("uVent"), v[0], v[1], v[2], 0f)
        GLES30.glUniform4f(lieuDe("uVent2"), tempsVent, modele.boiteY[0], modele.boiteY[1], if (p.PL != null) 1f else 0f)
        GLES30.glUniform4f(lieuDe("uVent3"), place?.get(0) ?: 0f, place?.get(1) ?: 0f, place?.get(2) ?: 0f, echelle)
    }
    /** La peinture de ce qui plie (le rouge des sommets, peint dans Blender), attachée au tampon au premier besoin (attribut 9). */
    private fun lierPlie(t: IntArray, p: Modele3dHumalis.Primitive) {
        val pl = p.PL ?: return
        if (!plieLies.add(t[0])) return
        GLES30.glBindVertexArray(t[0])
        val b = IntArray(1); GLES30.glGenBuffers(1, b, 0)
        GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, b[0])
        GLES30.glBufferData(GLES30.GL_ARRAY_BUFFER, max(4, pl.size * 4), tamponF(pl), GLES30.GL_STATIC_DRAW)
        GLES30.glEnableVertexAttribArray(9)
        GLES30.glVertexAttribPointer(9, 1, GLES30.GL_FLOAT, false, 0, 0)
        GLES30.glBindVertexArray(0)
    }
    // @vent:fin
    // @fines:debut
    // Les matières fines (palier R4) : les programmes « matière » choisis pour la scène, dans leur variante « fines ».
    private var formesR1Fin = 0
    private var formesPeauR1Fin = 0
    private var formesInstR1Fin = 0
    private var finesSource: Pair<String, String>? = null
    private val lieuxR1Fin = HashMap<String, Int>()
    private val lieuxPeauR1Fin = HashMap<String, Int>()
    private val lieuxInstR1Fin = HashMap<String, Int>()
    // @fines:fin
    private val lieuxPeauR1 = HashMap<String, Int>()
    private val lieuxInstR1 = HashMap<String, Int>()
    private val lieuxOmbreR1 = HashMap<String, Int>()
    private val geometriesR1 = HashMap<String, IntArray>()
    private val geometries = HashMap<String, IntArray>()
    private val tampons = HashMap<String, IntArray>()
    private val vboParVao = HashMap<Int, Int>()
    private val modeles = HashMap<String, Modele3dHumalis?>()
    private val anims = HashMap<String, Modele3dHumalis.EtatAnimModele>()
    private val lods = HashMap<String, Boolean>()
    // Niveau 5E : chargement hors fil UI et GL (ExecutorService) et envois mis en file sur le fil GLSurfaceView.
    private val chargeurFond = Executors.newFixedThreadPool(2)
    private val morceauxPrets = ConcurrentHashMap<String, Hscene3dHumalis>()
    private val modelesPrets = ConcurrentHashMap<String, Modele3dHumalis>()
    private val chargementsEnCours = ConcurrentHashMap.newKeySet<String>()
    private val zonesEtat = ConcurrentHashMap<String, Int>()
    private class TacheEnvoiGl(val zone: String, val octets: Int, val executer: () -> Unit)
    private val fileEnvoisGl = ConcurrentLinkedQueue<TacheEnvoiGl>()
    private val ressourcesParZone = HashMap<String, HashSet<String>>()
    private val refsTampons = HashMap<String, Int>()
    private val refsTextures = HashMap<String, Int>()
    private val refsLots = HashMap<String, Int>()
    private val refsTuiles = HashMap<String, Int>()
    private val refsModeles = HashMap<String, Int>()
    private val refsTerrains = HashMap<String, Int>()
    private val refsMorceaux = HashMap<String, Int>()
    private val zonesALibererGl = ConcurrentLinkedQueue<String>()
    private class TamponGpuInstancesGl {
        var vbo = 0
        var cap = 0
        var nb = 0
        var usage = 0
        var copie = FloatArray(0)
        var direct: FloatBuffer = ByteBuffer.allocateDirect(64).order(ByteOrder.nativeOrder()).asFloatBuffer()
    }
    private class LotInstancesGl {
        var cap = 0
        var nbSource = 0
        var initFait = false
        var statique = true
        var champs = FloatArray(0)
        var matrices = FloatArray(0)
        var etatLod = ByteArray(0)
        var bufP = FloatArray(0)
        var bufL = FloatArray(0)
        var bufOP = FloatArray(0)
        var bufOL = FloatArray(0)
        val oeil = DoubleArray(3)
        val vp = FloatArray(16)
        var portee = -1.0
        var seuil = -1.0
        var pOmb = -1.0
        val gpuP = TamponGpuInstancesGl()
        val gpuL = TamponGpuInstancesGl()
        val gpuOP = TamponGpuInstancesGl()
        val gpuOL = TamponGpuInstancesGl()
    }
    private val lotsInstances = HashMap<String, LotInstancesGl>()
    private var dernierPasAnim = -1
    private val textures = HashMap<String, Int>()
    private val taillesTextures = HashMap<String, Long>() // @mesures
    private var texturesOctets = 0L // @mesures
    var mesurer = false // @mesures
    var sequence: Sequence3dHumalis? = null // @sequence
    // @realiste:debut
    /** Le rendu réaliste (palier R2) : ses réglages, posés avant le premier dessin ; la chaîne, faite avec le contexte. */
    var realiste: ReglagesRealisteHumalis? = null
    private var chaine: ChaineRealisteHumalis? = null
    private var hd = false
    // @realiste:fin
    /** La lumière indirecte (palier R3) : la ressource .hlum, posée avant le premier dessin ; les sondes, faites avec le contexte. */ // @indirecte
    var indirecte: String? = null // @indirecte
    var suitSoleil = false // @suitsoleil
    // @eau:debut
    private class CibleEau(val fbo: Int, val couleur: Int, val profondeur: Int, val l: Int, val h: Int, val hd: Boolean)
    private var cibleEau: CibleEau? = null
    private var copieEau: CibleEau? = null
    private var eauProg = 0
    private var eauProgHd = 0
    private var eauProgVent = 0 // @vent
    private var eauProgHdVent = 0 // @vent
    private var grilleEau = 0
    private var grilleEauN = 0
    private var copieEcranEau = 0
    // @fines:debut
    // La réfraction (palier R4c, choix C12) : la scène opaque, déjà dessinée hors écran (ou dans la chaîne du rendu
    // réaliste), recopiée pour les verres. Au premier tour, la scène est encore à l'écran : les verres gardent le mélange.
    private var refractionVue = false
    private var copieRefraction: CibleEau? = null
    private fun copierFondRefraction(): CibleEau? {
        val source = IntArray(1); GLES30.glGetIntegerv(GLES30.GL_FRAMEBUFFER_BINDING, source, 0)
        if (source[0] == 0) return null
        val vue = IntArray(4); GLES30.glGetIntegerv(GLES30.GL_VIEWPORT, vue, 0)
        val l = vue[2]; val h = vue[3]
        val copie = cibleEauDe(copieRefraction, l, h, chaine != null).also { copieRefraction = it } // @realiste
        val copie = cibleEauDe(copieRefraction, l, h, false).also { copieRefraction = it } // @!realiste
        GLES30.glBindFramebuffer(GLES30.GL_READ_FRAMEBUFFER, source[0])
        GLES30.glBindFramebuffer(GLES30.GL_DRAW_FRAMEBUFFER, copie.fbo)
        GLES30.glBlitFramebuffer(vue[0], vue[1], vue[0] + l, vue[1] + h, 0, 0, l, h, GLES30.GL_COLOR_BUFFER_BIT, GLES30.GL_NEAREST)
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, source[0])
        GLES30.glViewport(vue[0], vue[1], l, h)
        return copie
    }
    // @fines:fin
    // @eau:fin
    // @rayons:debut
    private var rayonsFbo = 0
    private var rayonsTex = 0
    private var rayonsL = 0
    private var rayonsH = 0
    private var rayonsProg = 0
    private var rayonsCompo = 0
    private var rayonsCompoHd = 0
    // @rayons:fin
    // @reflets:debut
    /** Les lieux de reflets (palier R3) : la scène en a ; leurs cartes cube, capturées depuis leur centre. */
    var lieuxReflets = false
    private class CarteLieu(val tex: Int, var pas: Int, var heure: Double)
    private val cartesLieux = HashMap<String, CarteLieu>()
    private var fboLieux = 0
    private var profondeurLieux = 0
    private class LieuActif(val c: DoubleArray, val d: DoubleArray, val carte: CarteLieu?)
    private var lieuxActifs = listOf<LieuActif>()
    // @reflets:fin
    private var sondes: SondesHumalis? = null // @indirecte
    private val ciels = HashMap<String, Ciel3dHumalis?>()
    private val dessins = HashMap<String, Dessin3dHumalis?>()
    private class TuileGpu(val cx: Double, val cy: Double, val cz: Double, val rayon: Double, val niveaux: List<IntArray>)
    private val tuilesTerrains = HashMap<String, List<TuileGpu>>()
    private var blanc = 0
    private var normaleNeutre = 0
    private var supportAstc = false
    private var supportAnisotropie = false
    private var maxAnisotropie = 1.0f
    private var ombreVide = 0
    private var ombreFbo = 0
    private var ombreTex = 0
    private var cubeVide = 0
    private var surfL = 1
    private var surfH = 1
    private var pas = 0
    // @r3mesures:debut
    /** Palier R3 : le coût de l'eau, des rayons, de la lumière qui suit le soleil et de la capture d'un lieu de reflets. */
    private val dureesR3 = HashMap<String, Double>()
    private var imagesR3 = 0
    private var debutCaptureR3 = 0L
    private fun attendreR3(): Long { GLES30.glFinish(); return System.nanoTime() }
    private fun noterR3(cle: String, debut: Long, lisser: Boolean = true) {
        val ms = (attendreR3() - debut) / 1_000_000.0
        dureesR3[cle] = if (lisser) dureesR3[cle]?.let { it * 0.7 + ms * 0.3 } ?: ms else ms
    }
    /** « R3 · eau 0,6 · rayons 0,8 · indirecte 0,4 ms · capture 3,2 ms » (dessinés pendant la scène, d'où leur ligne). */
    private fun texteR3(): String {
        fun d1(v: Double) = String.format(java.util.Locale.FRANCE, "%.1f", v)
        val morceaux = listOf("eau", "rayons", "indirecte").mapNotNull { cle -> dureesR3[cle]?.let { "${'$'}cle ${'$'}{d1(it)}" } }
        val capture = dureesR3["capture"]?.let { "capture ${'$'}{d1(it)} ms" }
        if (morceaux.isEmpty() && capture == null) return ""
        return (listOf("R3") + (if (morceaux.isEmpty()) emptyList() else listOf(morceaux.joinToString(" · ") + " ms")) + listOfNotNull(capture)).joinToString(" · ")
    }
    // @r3mesures:fin
    private var dernier = -1L
    private var reste = 0.0
    private var oeil: DoubleArray? = null
    private var voulu: DoubleArray? = null
    @Volatile var camera: Pair<DoubleArray, DoubleArray>? = null
    /** La physique (niveau 4) : pour la caméra qui ne traverse pas les murs. */
    @Volatile var monde: MondePhysique3d? = null
    @Volatile private var vueProjection = IDENTITE

    // @reflets:debut
    /** Une vue vers une face d'une carte cube (le haut de chaque face, comme OpenGL l'attend). */
    private fun regarderFace(oeil: DoubleArray, face: Int): FloatArray {
        val d = arrayOf(doubleArrayOf(1.0, 0.0, 0.0, 0.0, -1.0, 0.0), doubleArrayOf(-1.0, 0.0, 0.0, 0.0, -1.0, 0.0), doubleArrayOf(0.0, 1.0, 0.0, 0.0, 0.0, 1.0), doubleArrayOf(0.0, -1.0, 0.0, 0.0, 0.0, -1.0), doubleArrayOf(0.0, 0.0, 1.0, 0.0, -1.0, 0.0), doubleArrayOf(0.0, 0.0, -1.0, 0.0, -1.0, 0.0))[face]
        val z = doubleArrayOf(-d[0], -d[1], -d[2])
        val x = unite(croix(doubleArrayOf(d[3], d[4], d[5]), z))
        val y = croix(z, x)
        return floatArrayOf(x[0].toFloat(), y[0].toFloat(), z[0].toFloat(), 0f, x[1].toFloat(), y[1].toFloat(), z[1].toFloat(), 0f, x[2].toFloat(), y[2].toFloat(), z[2].toFloat(), 0f,
            (-point(x, oeil)).toFloat(), (-point(y, oeil)).toFloat(), (-point(z, oeil)).toFloat(), 1f)
    }

    /** Les lieux de reflets (palier R3, phrase 68) : capture ceux qui le demandent ; vrai si une carte a été refaite. */
    private var enCaptureLieux = false
    private fun capturerLieux(lieuxScene: List<Forme3dJeu>, heure: Double, hd: Boolean, ciel: (FloatArray, DoubleArray) -> Unit, passe: (FloatArray, DoubleArray) -> Unit): Boolean {
        val taille = 128
        val niveaux = 7
        val avant = IntArray(1); GLES30.glGetIntegerv(GLES30.GL_FRAMEBUFFER_BINDING, avant, 0)
        val vueAvant = IntArray(4); GLES30.glGetIntegerv(GLES30.GL_VIEWPORT, vueAvant, 0)
        var refait = false
        val actifs = ArrayList<LieuActif>()
        for (f in lieuxScene) {
            val c = doubleArrayOf(f.x, f.y, f.z)
            val d = doubleArrayOf(max(0.05, f.l / 2), max(0.05, f.h / 2), max(0.05, f.p / 2))
            val cle = c.joinToString(",") + "|" + d.joinToString(",")
            var carte = cartesLieux[cle]
            if (carte == null) {
                val t = IntArray(1); GLES30.glGenTextures(1, t, 0)
                GLES30.glBindTexture(GLES30.GL_TEXTURE_CUBE_MAP, t[0])
                for (k in 0 until 6) {
                    if (hd) GLES30.glTexImage2D(GLES30.GL_TEXTURE_CUBE_MAP_POSITIVE_X + k, 0, GLES30.GL_RGBA16F, taille, taille, 0, GLES30.GL_RGBA, GLES30.GL_HALF_FLOAT, null)
                    else GLES30.glTexImage2D(GLES30.GL_TEXTURE_CUBE_MAP_POSITIVE_X + k, 0, GLES30.GL_RGBA8, taille, taille, 0, GLES30.GL_RGBA, GLES30.GL_UNSIGNED_BYTE, null)
                }
                GLES30.glTexParameteri(GLES30.GL_TEXTURE_CUBE_MAP, GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_LINEAR_MIPMAP_LINEAR)
                GLES30.glTexParameteri(GLES30.GL_TEXTURE_CUBE_MAP, GLES30.GL_TEXTURE_MAG_FILTER, GLES30.GL_LINEAR)
                GLES30.glTexParameteri(GLES30.GL_TEXTURE_CUBE_MAP, GLES30.GL_TEXTURE_WRAP_S, GLES30.GL_CLAMP_TO_EDGE)
                GLES30.glTexParameteri(GLES30.GL_TEXTURE_CUBE_MAP, GLES30.GL_TEXTURE_WRAP_T, GLES30.GL_CLAMP_TO_EDGE)
                GLES30.glTexParameteri(GLES30.GL_TEXTURE_CUBE_MAP, GLES30.GL_TEXTURE_WRAP_R, GLES30.GL_CLAMP_TO_EDGE)
                carte = CarteLieu(t[0], -1, Double.NaN)
                cartesLieux[cle] = carte
            }
            actifs.add(LieuActif(c, d, carte))
            val doit = carte.pas < 0 || (carte.pas < 30 && pas >= 30) || (carte.pas < 120 && pas >= 120) || (!carte.heure.isNaN() && Math.abs(carte.heure - heure) > 0.25)
            if (!doit || refait) continue
            if (mesurer) debutCaptureR3 = attendreR3() // @r3mesures
            if (fboLieux == 0) {
                val f2 = IntArray(1); GLES30.glGenFramebuffers(1, f2, 0); fboLieux = f2[0]
                val r = IntArray(1); GLES30.glGenRenderbuffers(1, r, 0); profondeurLieux = r[0]
                GLES30.glBindRenderbuffer(GLES30.GL_RENDERBUFFER, profondeurLieux)
                GLES30.glRenderbufferStorage(GLES30.GL_RENDERBUFFER, GLES30.GL_DEPTH_COMPONENT24, taille, taille)
            }
            val proj = perspective(90.0, 1.0, 0.1, 1000.0)
            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fboLieux)
            GLES30.glFramebufferRenderbuffer(GLES30.GL_FRAMEBUFFER, GLES30.GL_DEPTH_ATTACHMENT, GLES30.GL_RENDERBUFFER, profondeurLieux)
            GLES30.glViewport(0, 0, taille, taille)
            for (k in 0 until 6) {
                GLES30.glFramebufferTexture2D(GLES30.GL_FRAMEBUFFER, GLES30.GL_COLOR_ATTACHMENT0, GLES30.GL_TEXTURE_CUBE_MAP_POSITIVE_X + k, carte.tex, 0)
                GLES30.glClearColor(0f, 0f, 0f, 1f)
                GLES30.glClear(GLES30.GL_COLOR_BUFFER_BIT or GLES30.GL_DEPTH_BUFFER_BIT)
                val vpFace = multiplier(proj, regarderFace(c, k))
                ciel(inverser(vpFace).let { m -> FloatArray(16) { m[it].toFloat() } }, c)
                // La carte qu'on dessine ne doit pas être lue en même temps : pendant la capture, les lieux ne reflètent rien.
                enCaptureLieux = true
                passe(vpFace, c)
                enCaptureLieux = false
            }
            GLES30.glBindTexture(GLES30.GL_TEXTURE_CUBE_MAP, carte.tex)
            GLES30.glGenerateMipmap(GLES30.GL_TEXTURE_CUBE_MAP)
            carte.pas = pas
            carte.heure = heure
            refait = true
        }
        lieuxActifs = actifs
        if (refait) {
            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, avant[0])
            GLES30.glViewport(vueAvant[0], vueAvant[1], vueAvant[2], vueAvant[3])
        }
        return refait
    }

    /** Les deux lieux les plus proches de la caméra, le plus petit d'abord, pour le programme actif. */
    private fun lierLieux(oeil: DoubleArray, lieu: (String) -> Int) {
        val proches = lieuxActifs.filter { !enCaptureLieux && it.carte != null && it.carte.pas >= 0 }
            .sortedBy { Math.hypot(Math.hypot(it.c[0] - oeil[0], it.c[1] - oeil[1]), it.c[2] - oeil[2]) }.take(2)
            .sortedBy { it.d[0] * it.d[1] * it.d[2] }
        val centres = FloatArray(8); val demis = FloatArray(8)
        proches.forEachIndexed { k, a ->
            centres[k * 4] = a.c[0].toFloat(); centres[k * 4 + 1] = a.c[1].toFloat(); centres[k * 4 + 2] = a.c[2].toFloat(); centres[k * 4 + 3] = 7f
            demis[k * 4] = a.d[0].toFloat(); demis[k * 4 + 1] = a.d[1].toFloat(); demis[k * 4 + 2] = a.d[2].toFloat()
            demis[k * 4 + 3] = if (hdLieux()) 0f else 1f
            GLES30.glActiveTexture(GLES30.GL_TEXTURE0 + if (k == 0) ${UNITES_LIEUX[0]} else ${UNITES_LIEUX[1]})
            GLES30.glBindTexture(GLES30.GL_TEXTURE_CUBE_MAP, a.carte!!.tex)
        }
        for (k in proches.size until 2) {
            GLES30.glActiveTexture(GLES30.GL_TEXTURE0 + if (k == 0) ${UNITES_LIEUX[0]} else ${UNITES_LIEUX[1]})
            GLES30.glBindTexture(GLES30.GL_TEXTURE_CUBE_MAP, cubeVide)
        }
        GLES30.glActiveTexture(GLES30.GL_TEXTURE0)
        GLES30.glUniform1i(lieu("uLieu0"), ${UNITES_LIEUX[0]})
        GLES30.glUniform1i(lieu("uLieu1"), ${UNITES_LIEUX[1]})
        GLES30.glUniform4fv(lieu("uLieuCentre"), 2, centres, 0)
        GLES30.glUniform4fv(lieu("uLieuDemi"), 2, demis, 0)
    }
    private fun hdLieux(): Boolean = hd // @realiste
    private fun hdLieux(): Boolean = false // @!realiste

    // @reflets:fin
    // @rayons:debut
    /** Les rayons du soleil dans le brouillard (palier R3, phrase 70) : une marche au quart de la résolution, puis un ajout à la scène. */
    private fun dessinerRayons(invVp: FloatArray, o: DoubleArray, dir: DoubleArray, soleil: FloatArray, debut: Double, fin: Double, matrices: FloatArray, coupes: FloatArray, hd: Boolean) {
        val scene = IntArray(1); GLES30.glGetIntegerv(GLES30.GL_FRAMEBUFFER_BINDING, scene, 0)
        val prof = IntArray(1); GLES30.glGetFramebufferAttachmentParameteriv(GLES30.GL_FRAMEBUFFER, GLES30.GL_DEPTH_ATTACHMENT, GLES30.GL_FRAMEBUFFER_ATTACHMENT_OBJECT_NAME, prof, 0)
        if (prof[0] == 0) return
        val vue = IntArray(4); GLES30.glGetIntegerv(GLES30.GL_VIEWPORT, vue, 0)
        val ql = max(1, (vue[2] + 3) / 4); val qh = max(1, (vue[3] + 3) / 4)
        if (rayonsFbo == 0 || rayonsL != ql || rayonsH != qh) {
            if (rayonsFbo != 0) { GLES30.glDeleteFramebuffers(1, intArrayOf(rayonsFbo), 0); GLES30.glDeleteTextures(1, intArrayOf(rayonsTex), 0) }
            val t = IntArray(1); GLES30.glGenTextures(1, t, 0)
            GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, t[0])
            GLES30.glTexImage2D(GLES30.GL_TEXTURE_2D, 0, GLES30.GL_RGBA8, ql, qh, 0, GLES30.GL_RGBA, GLES30.GL_UNSIGNED_BYTE, null)
            GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_LINEAR)
            GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MAG_FILTER, GLES30.GL_LINEAR)
            GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_S, GLES30.GL_CLAMP_TO_EDGE)
            GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_T, GLES30.GL_CLAMP_TO_EDGE)
            val f = IntArray(1); GLES30.glGenFramebuffers(1, f, 0)
            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, f[0])
            GLES30.glFramebufferTexture2D(GLES30.GL_FRAMEBUFFER, GLES30.GL_COLOR_ATTACHMENT0, GLES30.GL_TEXTURE_2D, t[0], 0)
            rayonsFbo = f[0]; rayonsTex = t[0]; rayonsL = ql; rayonsH = qh
        }
        if (rayonsProg == 0) rayonsProg = programme(${texteKt(GLSL_COPIE_SOMMETS)}, ${texteKt(GLSL_RAYONS_PIXELS)})
        if (hd && rayonsCompoHd == 0) rayonsCompoHd = programme(${texteKt(GLSL_COPIE_SOMMETS)}, ${texteKt(glslRayonsComposition(true))})
        if (!hd && rayonsCompo == 0) rayonsCompo = programme(${texteKt(GLSL_COPIE_SOMMETS)}, ${texteKt(glslRayonsComposition(false))})
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, rayonsFbo)
        GLES30.glViewport(0, 0, ql, qh)
        GLES30.glDisable(GLES30.GL_DEPTH_TEST)
        GLES30.glDisable(GLES30.GL_BLEND)
        val cache = HashMap<String, Int>()
        fun u(nom: String) = lieu(rayonsProg, cache, nom)
        GLES30.glUseProgram(rayonsProg)
        GLES30.glActiveTexture(GLES30.GL_TEXTURE9); GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, prof[0])
        GLES30.glUniform1i(u("uProfondeur"), 9)
        GLES30.glActiveTexture(GLES30.GL_TEXTURE1); GLES30.glBindTexture(GLES30.GL_TEXTURE_2D_ARRAY, ombreTex)
        GLES30.glUniform1i(u("uOmbres"), 1)
        GLES30.glActiveTexture(GLES30.GL_TEXTURE0)
        GLES30.glUniformMatrix4fv(u("uMatricesOmbres"), ${CASCADES_OMBRES}, false, matrices, 0)
        GLES30.glUniform4fv(u("uCoupesOmbres"), 1, coupes, 0)
        GLES30.glUniformMatrix4fv(u("uInvVueProj"), 1, false, invVp, 0)
        GLES30.glUniform3f(u("uCamera"), o[0].toFloat(), o[1].toFloat(), o[2].toFloat())
        GLES30.glUniform3f(u("uSoleilDirection"), dir[0].toFloat(), dir[1].toFloat(), dir[2].toFloat())
        GLES30.glUniform3f(u("uSoleil"), soleil[0], soleil[1], soleil[2])
        GLES30.glUniform2f(u("uBrouillard"), max(0.0, debut).toFloat(), max(0.0, fin).toFloat())
        GLES30.glUniform1f(u("uImage"), (pas % 64).toFloat())
        GLES30.glBindVertexArray(0)
        GLES30.glDrawArrays(GLES30.GL_TRIANGLES, 0, 3)
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, scene[0])
        GLES30.glViewport(vue[0], vue[1], vue[2], vue[3])
        val compo = if (hd) rayonsCompoHd else rayonsCompo
        GLES30.glUseProgram(compo)
        GLES30.glActiveTexture(GLES30.GL_TEXTURE9); GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, rayonsTex)
        GLES30.glUniform1i(GLES30.glGetUniformLocation(compo, "uRayons"), 9)
        GLES30.glActiveTexture(GLES30.GL_TEXTURE0)
        GLES30.glEnable(GLES30.GL_BLEND)
        GLES30.glBlendFunc(GLES30.GL_ONE, GLES30.GL_ONE)
        GLES30.glDrawArrays(GLES30.GL_TRIANGLES, 0, 3)
        GLES30.glDisable(GLES30.GL_BLEND)
        GLES30.glEnable(GLES30.GL_DEPTH_TEST)
    }

    // @rayons:fin
    // @eau:debut
    /** Une cible couleur et profondeur (la scène hors écran, ou la copie que l'eau lit). */
    private fun cibleEauDe(ancienne: CibleEau?, l: Int, h: Int, hd: Boolean): CibleEau {
        if (ancienne != null && ancienne.l == l && ancienne.h == h && ancienne.hd == hd) return ancienne
        if (ancienne != null) { GLES30.glDeleteFramebuffers(1, intArrayOf(ancienne.fbo), 0); GLES30.glDeleteTextures(2, intArrayOf(ancienne.couleur, ancienne.profondeur), 0) }
        val t = IntArray(2); GLES30.glGenTextures(2, t, 0)
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, t[0])
        if (hd) GLES30.glTexImage2D(GLES30.GL_TEXTURE_2D, 0, GLES30.GL_RGBA16F, l, h, 0, GLES30.GL_RGBA, GLES30.GL_HALF_FLOAT, null)
        else GLES30.glTexImage2D(GLES30.GL_TEXTURE_2D, 0, GLES30.GL_RGBA8, l, h, 0, GLES30.GL_RGBA, GLES30.GL_UNSIGNED_BYTE, null)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_LINEAR)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MAG_FILTER, GLES30.GL_LINEAR)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_S, GLES30.GL_CLAMP_TO_EDGE)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_T, GLES30.GL_CLAMP_TO_EDGE)
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, t[1])
        GLES30.glTexImage2D(GLES30.GL_TEXTURE_2D, 0, GLES30.GL_DEPTH_COMPONENT24, l, h, 0, GLES30.GL_DEPTH_COMPONENT, GLES30.GL_UNSIGNED_INT, null)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_NEAREST)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MAG_FILTER, GLES30.GL_NEAREST)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_S, GLES30.GL_CLAMP_TO_EDGE)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_T, GLES30.GL_CLAMP_TO_EDGE)
        val f = IntArray(1); GLES30.glGenFramebuffers(1, f, 0)
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, f[0])
        GLES30.glFramebufferTexture2D(GLES30.GL_FRAMEBUFFER, GLES30.GL_COLOR_ATTACHMENT0, GLES30.GL_TEXTURE_2D, t[0], 0)
        GLES30.glFramebufferTexture2D(GLES30.GL_FRAMEBUFFER, GLES30.GL_DEPTH_ATTACHMENT, GLES30.GL_TEXTURE_2D, t[1], 0)
        return CibleEau(f[0], t[0], t[1], l, h, hd)
    }

    /** Les eaux (palier R3, phrase 69), après les opaques : la scène est recopiée, puis chaque eau la lit (fond, épaisseur). */
    private fun dessinerEaux(eaux: List<Forme3dJeu>, vp: FloatArray, o: DoubleArray, temps: Float, hd: Boolean, dir: DoubleArray, soleil: FloatArray, ambiante: FloatArray, modeEnv: Int, soleilCiel: DoubleArray, nuages: Float, bDeb: Float, bFin: Float, brouillardCol: FloatArray) {
        val source = IntArray(1); GLES30.glGetIntegerv(GLES30.GL_FRAMEBUFFER_BINDING, source, 0)
        val vue = IntArray(4); GLES30.glGetIntegerv(GLES30.GL_VIEWPORT, vue, 0)
        val l = vue[2]; val h = vue[3]
        val copie = cibleEauDe(copieEau, l, h, hd).also { copieEau = it }
        GLES30.glBindFramebuffer(GLES30.GL_READ_FRAMEBUFFER, source[0])
        GLES30.glBindFramebuffer(GLES30.GL_DRAW_FRAMEBUFFER, copie.fbo)
        GLES30.glBlitFramebuffer(vue[0], vue[1], vue[0] + l, vue[1] + h, 0, 0, l, h, GLES30.GL_COLOR_BUFFER_BIT or GLES30.GL_DEPTH_BUFFER_BIT, GLES30.GL_NEAREST)
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, source[0])
        GLES30.glViewport(vue[0], vue[1], l, h)
        if (hd && eauProgHd == 0) eauProgHd = programme(${texteKt(GLSL_EAU_SOMMETS)}, ${texteKt(GLSL_EAU_PIXELS_HD)})
        if (!hd && eauProg == 0) eauProg = programme(${texteKt(GLSL_EAU_SOMMETS)}, ${texteKt(GLSL_EAU_PIXELS)})
        val prog = if (hd) eauProgHd else eauProg // @!vent
        // Le vent (palier R4d, choix C16) : les vagues suivent sa direction, leur hauteur × (0,5 + force). // @vent
        if (vent != null && hd && eauProgHdVent == 0) eauProgHdVent = programme(${texteKt(GLSL_EAU_SOMMETS_VENT)}, ${texteKt(GLSL_EAU_PIXELS_HD_VENT)}) // @vent
        if (vent != null && !hd && eauProgVent == 0) eauProgVent = programme(${texteKt(GLSL_EAU_SOMMETS_VENT)}, ${texteKt(GLSL_EAU_PIXELS_VENT)}) // @vent
        val prog = if (vent != null) (if (hd) eauProgHdVent else eauProgVent) else (if (hd) eauProgHd else eauProg) // @vent
        if (grilleEau == 0) {
            val n = ${CASES_EAU}
            val sommets = FloatArray((n + 1) * (n + 1) * 2)
            for (j in 0..n) for (i in 0..n) { sommets[(j * (n + 1) + i) * 2] = i.toFloat() / n; sommets[(j * (n + 1) + i) * 2 + 1] = j.toFloat() / n }
            val indices = IntArray(n * n * 6)
            var k = 0
            for (j in 0 until n) for (i in 0 until n) {
                val a = j * (n + 1) + i; val b = a + 1; val c = a + n + 1; val d = c + 1
                indices[k++] = a; indices[k++] = c; indices[k++] = b; indices[k++] = b; indices[k++] = c; indices[k++] = d
            }
            val vao = IntArray(1); GLES30.glGenVertexArrays(1, vao, 0); GLES30.glBindVertexArray(vao[0])
            val tampons = IntArray(2); GLES30.glGenBuffers(2, tampons, 0)
            GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, tampons[0])
            val fb = ByteBuffer.allocateDirect(sommets.size * 4).order(ByteOrder.nativeOrder()).asFloatBuffer().put(sommets); fb.position(0)
            GLES30.glBufferData(GLES30.GL_ARRAY_BUFFER, sommets.size * 4, fb, GLES30.GL_STATIC_DRAW)
            GLES30.glEnableVertexAttribArray(0)
            GLES30.glVertexAttribPointer(0, 2, GLES30.GL_FLOAT, false, 0, 0)
            GLES30.glBindBuffer(GLES30.GL_ELEMENT_ARRAY_BUFFER, tampons[1])
            val ib = ByteBuffer.allocateDirect(indices.size * 4).order(ByteOrder.nativeOrder()).asIntBuffer().put(indices); ib.position(0)
            GLES30.glBufferData(GLES30.GL_ELEMENT_ARRAY_BUFFER, indices.size * 4, ib, GLES30.GL_STATIC_DRAW)
            GLES30.glBindVertexArray(0)
            grilleEau = vao[0]
            grilleEauN = indices.size
        }
        val cache = HashMap<String, Int>()
        fun u(nom: String) = lieu(prog, cache, nom)
        GLES30.glUseProgram(prog)
        GLES30.glUniformMatrix4fv(u("uVueProjection"), 1, false, vp, 0)
        GLES30.glUniform3f(u("uCamera"), o[0].toFloat(), o[1].toFloat(), o[2].toFloat())
        GLES30.glUniform3f(u("uSoleilDirection"), dir[0].toFloat(), dir[1].toFloat(), dir[2].toFloat())
        GLES30.glUniform3f(u("uSoleil"), soleil[0], soleil[1], soleil[2])
        GLES30.glUniform3f(u("uAmbiante"), ambiante[0], ambiante[1], ambiante[2])
        GLES30.glUniform1i(u("uModeEnv"), modeEnv)
        GLES30.glUniform1i(u("uReflets"), 2)
        GLES30.glUniform3f(u("uSoleilCiel"), soleilCiel[0].toFloat(), soleilCiel[1].toFloat(), soleilCiel[2].toFloat())
        GLES30.glUniform1f(u("uNuagesCiel"), nuages)
        GLES30.glUniform2f(u("uBrouillard"), bDeb, bFin)
        GLES30.glUniform3f(u("uBrouillardCouleur"), brouillardCol[0], brouillardCol[1], brouillardCol[2])
        GLES30.glUniform2f(u("uTailleEcran"), l.toFloat(), h.toFloat())
        GLES30.glUniform1f(u("uTemps"), temps)
        GLES30.glActiveTexture(GLES30.GL_TEXTURE9); GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, copie.couleur)
        GLES30.glUniform1i(u("uCouleurScene"), 9)
        GLES30.glActiveTexture(GLES30.GL_TEXTURE10); GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, copie.profondeur)
        GLES30.glUniform1i(u("uProfondeurScene"), 10)
        GLES30.glActiveTexture(GLES30.GL_TEXTURE0)
        GLES30.glEnable(GLES30.GL_DEPTH_TEST)
        GLES30.glDepthMask(true)
        GLES30.glDisable(GLES30.GL_BLEND)
        GLES30.glDisable(GLES30.GL_CULL_FACE)
        GLES30.glBindVertexArray(grilleEau)
        for (e in eaux) {
            GLES30.glUniform3f(u("uPlace"), e.x.toFloat(), e.y.toFloat(), e.z.toFloat())
            GLES30.glUniform2f(u("uTaille"), max(0.01, e.l).toFloat(), max(0.01, e.p).toFloat())
            GLES30.glUniform1f(u("uForce"), max(0.0, min(1.0, e.vagues ?: 0.2)).toFloat()) // @!vent
            val vv = vent // @vent
            GLES30.glUniform1f(u("uForce"), max(0.0, min(1.0, e.vagues ?: 0.2)).toFloat() * (if (vv != null) 0.5f + vv[2] else 1f)) // @vent
            if (vv != null) { val a = kotlin.math.atan2(vv[1].toDouble(), vv[0].toDouble()) - kotlin.math.atan2(0.6, 0.8); GLES30.glUniform2f(u("uVentEau"), cos(a).toFloat(), sin(a).toFloat()) } // @vent
            val c = lineaire(e.couleur, floatArrayOf(0.03f, 0.16f, 0.17f))
            GLES30.glUniform3f(u("uCouleurEau"), c[0], c[1], c[2])
            GLES30.glDrawElements(GLES30.GL_TRIANGLES, grilleEauN, GLES30.GL_UNSIGNED_INT, 0)
        }
        GLES30.glBindVertexArray(0)
    }

    /** La scène hors écran (avec de l'eau, sans rendu réaliste), recopiée à l'écran. */
    private fun presenterCibleEau(cible: CibleEau) {
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, 0)
        GLES30.glViewport(0, 0, surfL, surfH)
        if (copieEcranEau == 0) copieEcranEau = programme(${texteKt(GLSL_COPIE_SOMMETS)}, ${texteKt(GLSL_COPIE_PIXELS)})
        GLES30.glUseProgram(copieEcranEau)
        GLES30.glDisable(GLES30.GL_DEPTH_TEST)
        GLES30.glDisable(GLES30.GL_BLEND)
        GLES30.glActiveTexture(GLES30.GL_TEXTURE0)
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, cible.couleur)
        GLES30.glUniform1i(GLES30.glGetUniformLocation(copieEcranEau, "uImage"), 0)
        GLES30.glBindVertexArray(0)
        GLES30.glDrawArrays(GLES30.GL_TRIANGLES, 0, 3)
        GLES30.glEnable(GLES30.GL_DEPTH_TEST)
    }

    // @eau:fin
    /** Les programmes « matière » (palier R1), compilés une fois, au premier matériau qui en a besoin. */
    private fun preparerMatiere() {
        if (formesR1 != 0) return
        formesR1 = programme(${texteKt(GLSL_SOMMETS_R1)}, ${texteKt(GLSL_PIXELS_R1)}) // @!realiste
        formesPeauR1 = programme(${texteKt(GLSL_SOMMETS_PEAU_R1)}, ${texteKt(GLSL_PIXELS_R1)}) // @!realiste
        formesInstR1 = programme(${texteKt(GLSL_SOMMETS_INSTANCES_R1)}, ${texteKt(GLSL_PIXELS_R1)}) // @!realiste
        val pixelsR1 = if (hd) ${texteKt(GLSL_PIXELS_R1_HD)} else ${texteKt(GLSL_PIXELS_R1)} // @realiste
        formesR1 = programme(${texteKt(GLSL_SOMMETS_R1)}, pixelsR1) // @realiste
        formesPeauR1 = programme(${texteKt(GLSL_SOMMETS_PEAU_R1)}, pixelsR1) // @realiste
        formesInstR1 = programme(${texteKt(GLSL_SOMMETS_INSTANCES_R1)}, pixelsR1) // @realiste
        // @indirecte:debut
        if (sondes != null) {
            val pixelsR1Ind = ${texteKt(versIndirecte(GLSL_PIXELS_R1, 'glsl'))} // @!realiste
            val pixelsR1Ind = if (hd) ${texteKt(versIndirecte(GLSL_PIXELS_R1_HD, 'glsl'))} else ${texteKt(versIndirecte(GLSL_PIXELS_R1, 'glsl'))} // @realiste
            formesR1 = programme(${texteKt(GLSL_SOMMETS_R1)}, pixelsR1Ind)
            formesPeauR1 = programme(${texteKt(GLSL_SOMMETS_PEAU_R1)}, pixelsR1Ind)
            formesInstR1 = programme(${texteKt(GLSL_SOMMETS_INSTANCES_R1)}, pixelsR1Ind)
        }
        // @indirecte:fin
        // @reflets:debut
        if (lieuxReflets) {
            val ind = false // @!indirecte
            val ind = sondes != null // @indirecte
            val pixelsR1Refl = if (ind) ${texteKt(versReflets(versIndirecte(GLSL_PIXELS_R1, 'glsl'), 'glsl'))} else ${texteKt(versReflets(GLSL_PIXELS_R1, 'glsl'))} // @!realiste
            val pixelsR1Refl = if (ind) (if (hd) ${texteKt(versReflets(versIndirecte(GLSL_PIXELS_R1_HD, 'glsl'), 'glsl'))} else ${texteKt(versReflets(versIndirecte(GLSL_PIXELS_R1, 'glsl'), 'glsl'))}) else (if (hd) ${texteKt(versReflets(GLSL_PIXELS_R1_HD, 'glsl'))} else ${texteKt(versReflets(GLSL_PIXELS_R1, 'glsl'))}) // @realiste
            formesR1 = programme(${texteKt(GLSL_SOMMETS_R1)}, pixelsR1Refl)
            formesPeauR1 = programme(${texteKt(GLSL_SOMMETS_PEAU_R1)}, pixelsR1Refl)
            formesInstR1 = programme(${texteKt(GLSL_SOMMETS_INSTANCES_R1)}, pixelsR1Refl)
        }
        // @reflets:fin
        ombreDecoupe = programme(${texteKt(GLSL_OMBRE_SOMMETS_DECOUPE)}, ${texteKt(GLSL_OMBRE_PIXELS_DECOUPE)})
        ombrePeauDecoupe = programme(${texteKt(GLSL_OMBRE_SOMMETS_PEAU_DECOUPE)}, ${texteKt(GLSL_OMBRE_PIXELS_DECOUPE)})
        ombreInstDecoupe = programme(${texteKt(GLSL_OMBRE_SOMMETS_INSTANCES_DECOUPE)}, ${texteKt(GLSL_OMBRE_PIXELS_DECOUPE)})
        for (progPeau in intArrayOf(formesPeauR1, ombrePeauDecoupe)) {
            val idxBloc = GLES30.glGetUniformBlockIndex(progPeau, "OsHumalis")
            if (idxBloc != GLES30.GL_INVALID_INDEX) GLES30.glUniformBlockBinding(progPeau, idxBloc, 0)
        }
    }
    private fun lieuOmbre(prog: Int, nom: String) = lieuxOmbreR1.getOrPut("$prog/$nom") { GLES30.glGetUniformLocation(prog, nom) }
    // @fines:debut
    /** Les programmes « fins », refaits si la scène a changé ceux de la matière (lieux de reflets, sondes, nouveau contexte). */
    private fun preparerFines() {
        preparerMatiere()
        val src = sourcesProgrammes[formesR1]
        if (formesR1Fin != 0 && src === finesSource) return
        fun fin(p: Int): Int { val (sommets, pixels) = sourcesProgrammes.getValue(p); return programme(sommets, finesGlsl(pixels)) }
        formesR1Fin = fin(formesR1); formesPeauR1Fin = fin(formesPeauR1); formesInstR1Fin = fin(formesInstR1)
        finesSource = src
        lieuxR1Fin.clear(); lieuxPeauR1Fin.clear(); lieuxInstR1Fin.clear()
        val idxBloc = GLES30.glGetUniformBlockIndex(formesPeauR1Fin, "OsHumalis")
        if (idxBloc != GLES30.GL_INVALID_INDEX) GLES30.glUniformBlockBinding(formesPeauR1Fin, idxBloc, 0)
    }
    // @fines:fin

    /** Un cube, une sphère ou un plan avec les deux jeux d'UV (programmes « matière »). */
    private fun geometrieR1(genre: String): IntArray? = geometriesR1[genre] ?: run {
        val g = when (genre) { "cube" -> geometrieCube(); "sphere" -> geometrieSphere(); "plan" -> geometriePlan(); else -> return null }
        tampon(g.P, g.N, uv4De(g.U, null), g.I).also { geometriesR1[genre] = it }
    }

    /** La matière d'un matériau écrit à la main (lueur, transparence, découpe) ; null s'il n'en a aucune. */
    private fun matiereMain(mat: Materiau3dJeu?, couleur: FloatArray, zone: String): Matiere3dHumalis? {
        if (mat == null || (mat.lueur == null && mat.transparence == null && !mat.decoupe)) return null // @!fines
        val fine = mat != null && (mat.vernis != null || mat.velours != null || mat.translucidite != null || mat.refraction != null) // @fines
        if (mat == null || (mat.lueur == null && mat.transparence == null && !mat.decoupe && !fine)) return null // @fines
        preparerMatiere() // @!fines
        if (fine) preparerFines() else preparerMatiere() // @fines
        val force = max(0.0, mat.lueur ?: 0.0).toFloat()
        val lumiere = if (mat.couleurLueur != null) lineaire(mat.couleurLueur, couleur) else couleur
        val transparence = max(0.0, min(1.0, mat.transparence ?: 0.0)).toFloat()
        val mode = if (mat.transparence != null) 2 else if (mat.decoupe) 1 else 0
        val tex = mat.texture?.let { nom -> texture(nom, { Appli.contexte.assets.open(nom).use { s -> s.readBytes() } }, blanc, zone) }
        return Matiere3dHumalis(remplirMatiere(max(0.0001, mat.repetition).toFloat(), emptyMap(), emptyList(), floatArrayOf(lumiere[0] * force, lumiere[1] * force, lumiere[2] * force), false, 0f, mode, if (mat.decoupe) 0.5f else 0f, 1f - transparence), mode, true, tex, null, null) // @!fines
        val fines = if (fine) finesDe(min(1.0, max(0.0, mat.vernis ?: 0.0)).toFloat(), ${RUGOSITE_VERNIS}f, FloatArray(3) { couleur[it] * min(1.0, max(0.0, mat.velours ?: 0.0)).toFloat() }, (mat.rugosite ?: 0.5).toFloat(), min(1.0, max(0.0, mat.translucidite ?: 0.0)).toFloat(), 0.1f, (mat.refraction ?: 1.5).toFloat()) else null // @fines
        return Matiere3dHumalis(remplirMatiere(max(0.0001, mat.repetition).toFloat(), emptyMap(), emptyList(), floatArrayOf(lumiere[0] * force, lumiere[1] * force, lumiere[2] * force), false, 0f, mode, if (mat.decoupe) 0.5f else 0f, 1f - transparence, fines), mode, true, tex, null, null) // @fines
    }

    /** La matière d'un matériau de modèle (.hmod version 2) ; null s'il n'en a aucune. */
    private fun matiereModele(modele: Modele3dHumalis, nom: String, indice: Int, zone: String): Matiere3dHumalis? {
        val mm = modele.matieres.getOrNull(indice) ?: return null // @!fines
        val fines = modele.fines.getOrNull(indice) // @fines
        val mm = modele.matieres.getOrNull(indice) ?: (if (fines != null) Modele3dHumalis.MatiereModele(null, 1f, null, null, 1f, null, 0.5f, false, emptyMap(), emptyList()) else return null) // @fines
        val base = modele.materiaux.getOrNull(indice) ?: return null
        preparerMatiere() // @!fines
        if (fines != null) preparerFines() else preparerMatiere() // @fines
        fun image(cle: String, idx: Int?): Int? = idx?.let { i -> texture("$nom#$cle$i", { modele.images.getOrNull(i) }, blanc, zone) }
        val mode = if (mm.alpha == "melange") 2 else if (mm.alpha == "decoupe") 1 else 0 // @!fines
        val mode = if (mm.alpha == "melange" || (fines != null && fines[10] > 0f)) 2 else if (mm.alpha == "decoupe") 1 else 0 // @fines
        val l = mm.lueur ?: floatArrayOf(0f, 0f, 0f)
        val aTexLueur = mm.lueur != null && mm.textureLueur != null
        val valeurs = remplirMatiere(1f, mm.transformations, mm.uv2, floatArrayOf(l[0] * mm.forceLueur, l[1] * mm.forceLueur, l[2] * mm.forceLueur), aTexLueur, if (mm.occlusion != null) mm.forceOcclusion else 0f, mode, if (mode == 1) mm.seuil else 0f, if (base.couleur.size > 3) base.couleur[3] else 1f) // @!fines
        val valeurs = remplirMatiere(1f, mm.transformations, mm.uv2, floatArrayOf(l[0] * mm.forceLueur, l[1] * mm.forceLueur, l[2] * mm.forceLueur), aTexLueur, if (mm.occlusion != null) mm.forceOcclusion else 0f, mode, if (mode == 1) mm.seuil else 0f, (if (base.couleur.size > 3) base.couleur[3] else 1f) * (1f - (fines?.get(10) ?: 0f)), fines) // @fines
        return Matiere3dHumalis(valeurs, mode, mm.doubleFace, image("image", base.texture), if (aTexLueur) image("lueur", mm.textureLueur) else null, image("occlusion", mm.occlusion))
    }

    private fun programme(sommets: String, pixels: String): Int {
        val pixelsFin = if (pixels.contains("uCouleursLumieres")) studioGlsl(pixels) else pixels // @studio
        fun etape(genre: Int, source: String): Int {
            val s = GLES30.glCreateShader(genre)
            GLES30.glShaderSource(s, source)
            GLES30.glCompileShader(s)
            val ok = IntArray(1)
            GLES30.glGetShaderiv(s, GLES30.GL_COMPILE_STATUS, ok, 0)
            if (ok[0] == 0) android.util.Log.e("Humalis", "le programme de dessin 3d ne se compile pas : " + GLES30.glGetShaderInfoLog(s))
            return s
        }
        val p = GLES30.glCreateProgram()
        GLES30.glAttachShader(p, etape(GLES30.GL_VERTEX_SHADER, sommets))
        GLES30.glAttachShader(p, etape(GLES30.GL_FRAGMENT_SHADER, pixels)) // @!studio
        GLES30.glAttachShader(p, etape(GLES30.GL_FRAGMENT_SHADER, pixelsFin)) // @studio
        GLES30.glLinkProgram(p)
        sourcesProgrammes[p] = sommets to pixels // @!studio // @sources
        sourcesProgrammes[p] = sommets to pixelsFin // @studio // @sources
        return p
    }
    private fun lieu(prog: Int, cache: HashMap<String, Int>, nom: String) = cache.getOrPut(nom) { GLES30.glGetUniformLocation(prog, nom) }

    /** Un tableau de sommets statique : [vao, nombre d'indices]. Ajoute articulations (3) et poids (4) pour les peaux GPU. */
    private fun tampon(P: FloatArray, N: FloatArray, U: FloatArray, I: IntArray, J: FloatArray? = null, W: FloatArray? = null): IntArray {
        val vao = IntArray(1); GLES30.glGenVertexArrays(1, vao, 0); GLES30.glBindVertexArray(vao[0])
        val nb = if (J != null && W != null) 6 else 4
        val b = IntArray(nb); GLES30.glGenBuffers(nb, b, 0)
        // Les programmes « matière » (R1) lisent les deux jeux d'UV dans la même attache : un vec4.
        val tailleUv = if (P.size >= 3 && U.size == P.size / 3 * 4) 4 else 2
        val listes = if (J != null && W != null) listOf(P to 3, N to 3, U to tailleUv, J to 4, W to 4) else listOf(P to 3, N to 3, U to tailleUv)
        listes.forEachIndexed { k, (donnees, taille) ->
            GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, b[k])
            GLES30.glBufferData(GLES30.GL_ARRAY_BUFFER, max(4, donnees.size * 4), tamponF(donnees), GLES30.GL_STATIC_DRAW)
            GLES30.glEnableVertexAttribArray(k)
            GLES30.glVertexAttribPointer(k, taille, GLES30.GL_FLOAT, false, 0, 0)
        }
        GLES30.glBindBuffer(GLES30.GL_ELEMENT_ARRAY_BUFFER, b[nb - 1])
        GLES30.glBufferData(GLES30.GL_ELEMENT_ARRAY_BUFFER, max(4, I.size * 4), tamponI(I), GLES30.GL_STATIC_DRAW)
        GLES30.glBindVertexArray(0)
        return IntArray(2 + nb) { idx -> if (idx == 0) vao[0] else if (idx == 1) I.size else b[idx - 2] }
    }

    private fun detruireTampon(t: IntArray?) {
        if (t == null || t.size < 2) return
        if (t.size > 2) {
            val bufs = IntArray(t.size - 2) { t[it + 2] }
            GLES30.glDeleteBuffers(bufs.size, bufs, 0)
        }
        val vaos = intArrayOf(t[0])
        GLES30.glDeleteVertexArrays(1, vaos, 0)
        vboParVao.remove(t[0])
    }

    private fun acquerirRessourceGl(zone: String, genre: String, cle: String) {
        val id = "$genre::$cle"
        val ens = ressourcesParZone.getOrPut(zone) { HashSet() }
        if (!ens.add(id)) return
        val carte = when (genre) {
            "tampon" -> refsTampons
            "texture" -> refsTextures
            "lot" -> refsLots
            "tuile" -> refsTuiles
            "modele" -> refsModeles
            "terrain" -> refsTerrains
            else -> refsMorceaux
        }
        carte[cle] = (carte[cle] ?: 0) + 1
    }

    private fun libererZoneGl(nomZone: String) {
        val itFile = fileEnvoisGl.iterator()
        while (itFile.hasNext()) {
            if (itFile.next().zone == nomZone) itFile.remove()
        }
        val ens = ressourcesParZone.remove(nomZone) ?: return
        for (id in ens) {
            val sep = id.indexOf("::")
            if (sep <= 0) continue
            val genre = id.substring(0, sep)
            val cle = id.substring(sep + 2)
            val carte = when (genre) {
                "tampon" -> refsTampons
                "texture" -> refsTextures
                "lot" -> refsLots
                "tuile" -> refsTuiles
                "modele" -> refsModeles
                "terrain" -> refsTerrains
                else -> refsMorceaux
            }
            val reste = (carte[cle] ?: 1) - 1
            if (reste <= 0) {
                carte.remove(cle)
                when (genre) {
                    "tampon" -> detruireTampon(tampons.remove(cle))
                    "texture" -> {
                        val tid = textures.remove(cle)
                        if (tid != null && tid != 0 && tid != blanc && tid != normaleNeutre) {
                            GLES30.glDeleteTextures(1, intArrayOf(tid), 0)
                        }
                        taillesTextures.remove(cle)?.let { texturesOctets = max(0L, texturesOctets - it) } // @mesures
                    }
                    "lot" -> {
                        val lot = lotsInstances.remove(cle)
                        if (lot != null) {
                            for (gpu in arrayOf(lot.gpuP, lot.gpuL, lot.gpuOP, lot.gpuOL)) {
                                if (gpu.vbo != 0) {
                                    GLES30.glDeleteBuffers(1, intArrayOf(gpu.vbo), 0)
                                    gpu.vbo = 0; gpu.cap = 0; gpu.nb = 0
                                }
                            }
                        }
                    }
                    "tuile" -> {
                        val tuiles = tuilesTerrains.remove(cle)
                        if (tuiles != null) {
                            for (tuile in tuiles) for (nv in tuile.niveaux) {
                                if (nv.size > 3) {
                                    val bufs = IntArray(nv.size - 3) { nv[it + 3] }
                                    GLES30.glDeleteBuffers(bufs.size, bufs, 0)
                                }
                                if (nv.isNotEmpty()) GLES30.glDeleteVertexArrays(1, intArrayOf(nv[0]), 0)
                            }
                        }
                    }
                    "modele" -> { modeles.remove(cle); modelesPrets.remove(cle) }
                    "terrain" -> { cacheTerrainsAssets.remove(cle) }
                    "morceau" -> { morceauxPrets.remove(cle) }
                }
            } else {
                carte[cle] = reste
            }
        }
    }

    private fun drainerFileGl() {
        while (true) {
            val z = zonesALibererGl.poll() ?: break
            libererZoneGl(z)
        }
        val debut = System.nanoTime()
        var traites = 0
        var octets = 0
        while (true) {
            val tache = fileEnvoisGl.peek() ?: break
            if (traites > 0) {
                if (octets + tache.octets > ${entierKt(BUDGET_ENVOI_GPU_OCTETS)}) break
                if ((System.nanoTime() - debut) / 1_000_000.0 >= ${doubleKt(BUDGET_ENVOI_GPU_MS)}) break
            }
            fileEnvoisGl.poll()
            tache.executer()
            traites++
            octets += tache.octets
        }
    }

    /** Évalue les zones autour de l'ancre (fil UI), lance les chargements sur chargeurFond et met les libérations en file GL. */
    fun evaluerZones(listeBrute: List<Forme3dJeu>): List<Forme3dJeu> {
        // La carte navigable de la scène (niveau 5F) : chargée une fois (Navigation3D.kt).
        for (f in listeBrute) if (f.genre == "nav" && f.navigation != null) NavigationHumalis.charger("", f.navigation)
        val aZones = listeBrute.any { it.genre == "zone" || it.genre == "morceau" }
        if (!aZones) {
            monde?.zonesNonChargees(DoubleArray(0))
            return listeBrute
        }
        val cam = listeBrute.lastOrNull { it.genre == "vue" || it.genre == "suit" }
        val ancre = when {
            cam != null && cam.genre == "suit" -> boite3d(cam.suivi)?.c ?: doubleArrayOf(0.0, 0.0, 0.0)
            camera != null -> camera!!.first
            cam != null && cam.genre == "vue" -> doubleArrayOf(cam.x, cam.y, cam.z)
            else -> doubleArrayOf(0.0, 2.0, 8.0)
        }
        val actives = ArrayList<Forme3dJeu>(listeBrute.size)
        val spheresAttente = ArrayList<Double>()
        for (f in listeBrute) {
            if (f.genre != "zone" && f.genre != "morceau") {
                actives.add(f.copy(proprietaireZone = "__global__"))
                continue
            }
            val nom = f.nomZone ?: ""
            // Un décor (6C) : toujours chargé, quelle que soit la distance ; tant qu'il se charge, il retient toute la scène.
            val rayon = if (f.toujours) ${doubleKt(RAYON_DECOR)} else max(0.001, f.r)
            val dist = if (f.toujours) 0.0 else sqrt((ancre[0] - f.x) * (ancre[0] - f.x) + (ancre[1] - f.y) * (ancre[1] - f.y) + (ancre[2] - f.z) * (ancre[2] - f.z))
            val seuilDech = rayon + rayon * ${doubleKt(MARGE_DECHARGEMENT_ZONE)}
            var etat = zonesEtat[nom] ?: 0
            if (etat == 0) {
                if (dist <= rayon) etat = 1
            } else if (dist > seuilDech) {
                etat = 0
                Camera3dHumalis.zonesChargees[nom] = false
                zonesALibererGl.add(nom)
                if (f.navigation != null) NavigationHumalis.retirer(nom)
            }
            zonesEtat[nom] = etat
            if (etat == 0) {
                spheresAttente.add(f.x); spheresAttente.add(f.y); spheresAttente.add(f.z); spheresAttente.add(rayon)
                continue
            }
            val sousFormes: List<Forme3dJeu> = if (f.genre == "morceau" && f.morceau != null) {
                val res = f.morceau
                val pret = morceauxPrets[res]
                if (pret != null) {
                    pret.formes
                } else {
                    if (chargementsEnCours.add("morceau:$res")) {
                        chargeurFond.execute {
                            val lu = try { Appli.contexte.assets.open(res).use { Hscene3dHumalis.lire(it.readBytes()) } } catch (e: Exception) { null }
                            if (lu != null) morceauxPrets[res] = lu
                            chargementsEnCours.remove("morceau:$res")
                        }
                    }
                    spheresAttente.add(f.x); spheresAttente.add(f.y); spheresAttente.add(f.z); spheresAttente.add(rayon)
                    continue
                }
            } else {
                f.corpsZone?.invoke() ?: emptyList()
            }
            var toutPret = true
            for (sub in sousFormes) {
                if ((sub.genre == "mod" || sub.genre == "veh" || sub.genre == "mods") && sub.modele != null) {
                    val mNom = sub.modele
                    if (!modelesPrets.containsKey(mNom)) {
                        toutPret = false
                        if (chargementsEnCours.add("modele:$mNom")) {
                            chargeurFond.execute {
                                val lu = modele3dDepuisAssets(mNom)
                                if (lu != null) modelesPrets[mNom] = lu
                                chargementsEnCours.remove("modele:$mNom")
                            }
                        }
                    }
                    if (sub.modeleLointain != null && !modelesPrets.containsKey(sub.modeleLointain)) {
                        val ml = sub.modeleLointain
                        toutPret = false
                        if (chargementsEnCours.add("modele:$ml")) {
                            chargeurFond.execute {
                                val lu = modele3dDepuisAssets(ml)
                                if (lu != null) modelesPrets[ml] = lu
                                chargementsEnCours.remove("modele:$ml")
                            }
                        }
                    }
                } else if (sub.genre == "terrain" && sub.terrain != null) {
                    val tNom = sub.terrain
                    if (!cacheTerrainsAssets.containsKey(tNom)) {
                        toutPret = false
                        if (chargementsEnCours.add("terrain:$tNom")) {
                            chargeurFond.execute {
                                terrain3dDepuisAssets(tNom)
                                chargementsEnCours.remove("terrain:$tNom")
                            }
                        }
                    }
                }
            }
            if (!toutPret) {
                zonesEtat[nom] = 1
                Camera3dHumalis.zonesChargees[nom] = false
                spheresAttente.add(f.x); spheresAttente.add(f.y); spheresAttente.add(f.z); spheresAttente.add(rayon)
                continue
            }
            // Les tuiles de la carte navigable du morceau remplacent celles de la scène (niveau 5F).
            if (zonesEtat[nom] != 2 && f.navigation != null) NavigationHumalis.charger(nom, f.navigation)
            zonesEtat[nom] = 2
            Camera3dHumalis.zonesChargees[nom] = true
            for (sub in sousFormes) actives.add(sub.copy(proprietaireZone = nom))
        }
        monde?.zonesNonChargees(spheresAttente.toDoubleArray())
        return actives
    }

    fun fermerChargeur() { chargeurFond.shutdownNow() }

    private fun envoyerOs(modele: Modele3dHumalis, indicePeau: Int, mondes: Array<FloatArray>) {
        modele.matricesOs(indicePeau, mondes, tamponOs)
        tamponOsBuf.clear()
        tamponOsBuf.put(tamponOs)
        tamponOsBuf.position(0)
        GLES30.glBindBuffer(GLES30.GL_UNIFORM_BUFFER, uboOs)
        GLES30.glBufferSubData(GLES30.GL_UNIFORM_BUFFER, 0, ${entierKt(OS_MAX)} * 64, tamponOsBuf)
    }

    private fun choisirLodKt(dist: Double, seuil: Double, etaitLointain: Boolean?): Boolean {
        if (!(seuil > 0.0)) return false
        if (etaitLointain == null) return dist > seuil
        val marge = seuil * ${doubleKt(MARGE_LOD)}
        return if (etaitLointain) dist >= seuil - marge else dist > seuil + marge
    }

    private fun plansFrustumGl(m: FloatArray): Array<FloatArray> {
        val r0 = floatArrayOf(m[0], m[4], m[8], m[12])
        val r1 = floatArrayOf(m[1], m[5], m[9], m[13])
        val r2 = floatArrayOf(m[2], m[6], m[10], m[14])
        val r3 = floatArrayOf(m[3], m[7], m[11], m[15])
        fun norm(a: Float, b: Float, c: Float, d: Float): FloatArray {
            val l = sqrt((a * a + b * b + c * c).toDouble()).toFloat()
            return if (l > 0f) floatArrayOf(a / l, b / l, c / l, d / l) else floatArrayOf(a, b, c, d)
        }
        return arrayOf(
            norm(r3[0] + r0[0], r3[1] + r0[1], r3[2] + r0[2], r3[3] + r0[3]),
            norm(r3[0] - r0[0], r3[1] - r0[1], r3[2] - r0[2], r3[3] - r0[3]),
            norm(r3[0] + r1[0], r3[1] + r1[1], r3[2] + r1[2], r3[3] + r1[3]),
            norm(r3[0] - r1[0], r3[1] - r1[1], r3[2] - r1[2], r3[3] - r1[3]),
            norm(r3[0] + r2[0], r3[1] + r2[1], r3[2] + r2[2], r3[3] + r2[3]),
            norm(r3[0] - r2[0], r3[1] - r2[1], r3[2] - r2[2], r3[3] - r2[3]),
        )
    }

    private fun ecrireMatriceInstanceKt(cible: FloatArray, off: Int, x: Float, y: Float, z: Float, rx: Float, ry: Float, rz: Float, e: Float) {
        val rad = Math.PI / 180.0
        val sx = sin(rx * rad * 0.5).toFloat(); val cx = cos(rx * rad * 0.5).toFloat()
        val sy = sin(ry * rad * 0.5).toFloat(); val cy = cos(ry * rad * 0.5).toFloat()
        val sz = sin(rz * rad * 0.5).toFloat(); val cz = cos(rz * rad * 0.5).toFloat()
        val yx = cy * sx; val yy = sy * cx; val yz = -sy * sx; val yw = cy * cx
        val qx = yx * cz + yy * sz; val qy = -yx * sz + yy * cz; val qz = yw * sz + yz * cz; val qw = yw * cz - yz * sz
        cible[off] = (1f - 2f * (qy * qy + qz * qz)) * e
        cible[off + 1] = 2f * (qx * qy + qz * qw) * e
        cible[off + 2] = 2f * (qx * qz - qy * qw) * e
        cible[off + 3] = 0f
        cible[off + 4] = 2f * (qx * qy - qz * qw) * e
        cible[off + 5] = (1f - 2f * (qx * qx + qz * qz)) * e
        cible[off + 6] = 2f * (qy * qz + qx * qw) * e
        cible[off + 7] = 0f
        cible[off + 8] = 2f * (qx * qz + qy * qw) * e
        cible[off + 9] = 2f * (qy * qz - qx * qw) * e
        cible[off + 10] = (1f - 2f * (qx * qx + qy * qy)) * e
        cible[off + 11] = 0f
        cible[off + 12] = x; cible[off + 13] = y; cible[off + 14] = z; cible[off + 15] = 1f
    }

    private fun lierVboInstances(vao: Int, vbo: Int) {
        GLES30.glBindVertexArray(vao)
        if (vboParVao[vao] == vbo) return
        vboParVao[vao] = vbo
        GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, vbo)
        for (c in 0 until 4) {
            val loc = 5 + c
            GLES30.glEnableVertexAttribArray(loc)
            GLES30.glVertexAttribPointer(loc, 4, GLES30.GL_FLOAT, false, 64, c * 16)
            GLES30.glVertexAttribDivisor(loc, 1)
        }
    }

    private fun majGpuInstances(gpu: TamponGpuInstancesGl, nouveau: FloatArray, nbNouveau: Int, estStatique: Boolean) {
        if (nbNouveau <= 0) { gpu.nb = 0; return }
        val usage = if (estStatique) GLES30.GL_STATIC_DRAW else GLES30.GL_DYNAMIC_DRAW
        val aRedim = gpu.vbo == 0 || nbNouveau > gpu.cap || (!estStatique && gpu.usage == GLES30.GL_STATIC_DRAW)
        if (aRedim) {
            var nCap = max(16, gpu.cap)
            while (nCap < nbNouveau) nCap *= 2
            if (gpu.vbo == 0) { val b = IntArray(1); GLES30.glGenBuffers(1, b, 0); gpu.vbo = b[0] }
            gpu.cap = nCap; gpu.usage = usage
            gpu.copie = FloatArray(nCap * 16)
            gpu.direct = ByteBuffer.allocateDirect(nCap * 64).order(ByteOrder.nativeOrder()).asFloatBuffer()
            gpu.direct.clear(); gpu.direct.put(nouveau, 0, nbNouveau * 16); gpu.direct.position(0)
            GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, gpu.vbo)
            GLES30.glBufferData(GLES30.GL_ARRAY_BUFFER, nCap * 64, null, usage)
            GLES30.glBufferSubData(GLES30.GL_ARRAY_BUFFER, 0, nbNouveau * 64, gpu.direct)
            System.arraycopy(nouveau, 0, gpu.copie, 0, nbNouveau * 16)
            gpu.nb = nbNouveau
            return
        }
        if (nbNouveau != gpu.nb) {
            gpu.direct.clear(); gpu.direct.put(nouveau, 0, nbNouveau * 16); gpu.direct.position(0)
            GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, gpu.vbo)
            GLES30.glBufferSubData(GLES30.GL_ARRAY_BUFFER, 0, nbNouveau * 64, gpu.direct)
            System.arraycopy(nouveau, 0, gpu.copie, 0, nbNouveau * 16)
            gpu.nb = nbNouveau
            return
        }
        var debut = -1; var fin = -1
        for (i in 0 until nbNouveau) {
            val base = i * 16
            var diff = false
            for (k in 0 until 16) { if (nouveau[base + k] != gpu.copie[base + k]) { diff = true; break } }
            if (diff) { if (debut == -1) debut = i; fin = i }
        }
        if (debut == -1) return
        val compte = fin - debut + 1
        gpu.direct.clear(); gpu.direct.put(nouveau, debut * 16, compte * 16); gpu.direct.position(0)
        GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, gpu.vbo)
        GLES30.glBufferSubData(GLES30.GL_ARRAY_BUFFER, debut * 64, compte * 64, gpu.direct)
        System.arraycopy(nouveau, debut * 16, gpu.copie, debut * 16, compte * 16)
    }

    private fun preparerLotInstances(lot: LotInstancesGl, source: Any?, modP: Modele3dHumalis, modL: Modele3dHumalis?, f: Forme3dJeu, o: DoubleArray, vp: FloatArray, porteeOmbres: Double) {
        val fiches = source as? List<*>
        val n = fiches?.size ?: 0
        if (n > lot.cap) {
            var nCap = max(16, lot.cap)
            while (nCap < n) nCap *= 2
            val nc = FloatArray(nCap * 7); val nm = FloatArray(nCap * 16); val nl = ByteArray(nCap)
            System.arraycopy(lot.champs, 0, nc, 0, lot.nbSource * 7)
            System.arraycopy(lot.matrices, 0, nm, 0, lot.nbSource * 16)
            System.arraycopy(lot.etatLod, 0, nl, 0, lot.nbSource)
            lot.champs = nc; lot.matrices = nm; lot.etatLod = nl
            lot.bufP = FloatArray(nCap * 16); lot.bufL = FloatArray(nCap * 16)
            lot.bufOP = FloatArray(nCap * 16); lot.bufOL = FloatArray(nCap * 16)
            lot.cap = nCap
        }
        var recalc = 0
        val tailleChangee = n != lot.nbSource
        for (i in 0 until n) {
            val it = fiches?.get(i) as? Map<*, *>
            val x = if (it != null) nombre(it["x"]).toFloat() else 0f
            val y = if (it != null) nombre(it["y"]).toFloat() else 0f
            val z = if (it != null) nombre(it["z"]).toFloat() else 0f
            val rx = if (it != null) nombre(it["rx"]).toFloat() else 0f
            val ry = if (it != null) (if (it.containsKey("ry")) nombre(it["ry"]).toFloat() else nombre(it["rotation"]).toFloat()) else 0f
            val rz = if (it != null) nombre(it["rz"]).toFloat() else 0f
            val e = if (it != null && it.containsKey("echelle")) nombre(it["echelle"]).toFloat() else 1f
            val b = i * 7
            if (i >= lot.nbSource || lot.champs[b] != x || lot.champs[b + 1] != y || lot.champs[b + 2] != z || lot.champs[b + 3] != rx || lot.champs[b + 4] != ry || lot.champs[b + 5] != rz || lot.champs[b + 6] != e) {
                lot.champs[b] = x; lot.champs[b + 1] = y; lot.champs[b + 2] = z
                lot.champs[b + 3] = rx; lot.champs[b + 4] = ry; lot.champs[b + 5] = rz; lot.champs[b + 6] = e
                ecrireMatriceInstanceKt(lot.matrices, i * 16, x, y, z, rx, ry, rz, e)
                if (i >= lot.nbSource) lot.etatLod[i] = 0
                recalc++
            }
        }
        lot.nbSource = n
        if (lot.initFait && (tailleChangee || recalc > 0)) lot.statique = false
        val portee = max(0.1, f.porteeInstances)
        val seuil = if (modL != null && f.distanceLointain > 0.0) f.distanceLointain else 0.0
        val pOmb = if (f.sansOmbre) 0.0 else min(portee, porteeOmbres)
        var camChangee = !lot.initFait || portee != lot.portee || seuil != lot.seuil || pOmb != lot.pOmb
        if (!camChangee) {
            for (k in 0 until 3) if (kotlin.math.abs(lot.oeil[k] - o[k]) > 0.000001) { camChangee = true; break }
        }
        if (!camChangee) {
            for (k in 0 until 16) if (kotlin.math.abs(lot.vp[k] - vp[k]) > 0.000001f) { camChangee = true; break }
        }
        if (lot.initFait && !tailleChangee && recalc == 0 && !camChangee) return
        if (lot.initFait && camChangee) lot.statique = false
        lot.initFait = true
        System.arraycopy(o, 0, lot.oeil, 0, 3)
        System.arraycopy(vp, 0, lot.vp, 0, 16)
        lot.portee = portee; lot.seuil = seuil; lot.pOmb = pOmb
        val plans = plansFrustumGl(vp)
        val cb = modP.centreBoite; val rb = modP.rayonBoite
        var nbP = 0; var nbL = 0; var nbOP = 0; var nbOL = 0
        for (i in 0 until n) {
            val base = i * 16
            val eVal = kotlin.math.abs(lot.champs[i * 7 + 6])
            val cx = lot.matrices[base] * cb[0] + lot.matrices[base + 4] * cb[1] + lot.matrices[base + 8] * cb[2] + lot.matrices[base + 12]
            val cy = lot.matrices[base + 1] * cb[0] + lot.matrices[base + 5] * cb[1] + lot.matrices[base + 9] * cb[2] + lot.matrices[base + 13]
            val cz = lot.matrices[base + 2] * cb[0] + lot.matrices[base + 6] * cb[1] + lot.matrices[base + 10] * cb[2] + lot.matrices[base + 14]
            val rMonde = (rb * eVal).toDouble()
            val dx = cx - o[0]; val dy = cy - o[1]; val dz = cz - o[2]
            val dist = sqrt(dx * dx + dy * dy + dz * dz)
            if (dist - rMonde > portee) continue
            var loin = false
            if (seuil > 0.0) {
                val prev: Boolean? = if (lot.etatLod[i].toInt() == 0) null else (lot.etatLod[i].toInt() == 2)
                loin = choisirLodKt(dist, seuil, prev)
                lot.etatLod[i] = if (loin) 2 else 1
            }
            if (pOmb > 0.0 && dist - rMonde <= pOmb) {
                if (loin) { System.arraycopy(lot.matrices, base, lot.bufOL, nbOL * 16, 16); nbOL++ }
                else { System.arraycopy(lot.matrices, base, lot.bufOP, nbOP * 16, 16); nbOP++ }
            }
            var dedans = true
            val rF = rMonde.toFloat()
            for (pl in plans) {
                if (pl[0] * cx + pl[1] * cy + pl[2] * cz + pl[3] < -rF) { dedans = false; break }
            }
            if (!dedans) continue
            if (loin) { System.arraycopy(lot.matrices, base, lot.bufL, nbL * 16, 16); nbL++ }
            else { System.arraycopy(lot.matrices, base, lot.bufP, nbP * 16, 16); nbP++ }
        }
        majGpuInstances(lot.gpuP, lot.bufP, nbP, lot.statique)
        majGpuInstances(lot.gpuL, lot.bufL, nbL, lot.statique)
        majGpuInstances(lot.gpuOP, lot.bufOP, nbOP, lot.statique)
        majGpuInstances(lot.gpuOL, lot.bufOL, nbOL, lot.statique)
    }

    private fun estKtx2(octets: ByteArray): Boolean {
        if (octets.size < 80) return false
        val sig = byteArrayOf(0xAB.toByte(), 0x4B, 0x54, 0x58, 0x20, 0x32, 0x30, 0xBB.toByte(), 0x0D, 0x0A, 0x1A, 0x0A)
        for (i in sig.indices) if (octets[i] != sig[i]) return false
        return true
    }

    private fun appliquerAnisotropie() {
        if (supportAnisotropie && maxAnisotropie > 1.0f) {
            GLES30.glTexParameterf(GLES30.GL_TEXTURE_2D, 0x84FE, maxAnisotropie)
        }
    }

    private fun chargerKtx2(octets: ByteArray): Int? {
        val b = ByteBuffer.wrap(octets).order(ByteOrder.LITTLE_ENDIAN)
        val vkFormat = b.getInt(12)
        val l = b.getInt(20)
        val h = b.getInt(24)
        val supercomp = b.getInt(44)
        val nivOff = b.getLong(80).toInt()
        val nivLen = b.getLong(88).toInt()
        if (l <= 0 || h <= 0) return null
        val t = IntArray(1); GLES30.glGenTextures(1, t, 0); GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, t[0])
        if ((vkFormat == 37 || vkFormat == 43) && nivOff >= 0 && nivOff + nivLen <= octets.size) {
            val bruts = if (supercomp == 3) {
                val inf = java.util.zip.Inflater()
                inf.setInput(octets, nivOff, nivLen)
                val out = ByteArray(l * h * 4)
                val lu = inf.inflate(out)
                inf.end()
                if (lu == out.size) out else null
            } else {
                octets.copyOfRange(nivOff, nivOff + nivLen)
            }
            if (bruts != null && bruts.size >= l * h * 4) {
                val buf = ByteBuffer.allocateDirect(l * h * 4).apply { put(bruts, 0, l * h * 4); position(0) }
                GLES30.glTexImage2D(GLES30.GL_TEXTURE_2D, 0, GLES30.GL_RGBA, l, h, 0, GLES30.GL_RGBA, GLES30.GL_UNSIGNED_BYTE, buf)
                GLES30.glGenerateMipmap(GLES30.GL_TEXTURE_2D)
                GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_LINEAR_MIPMAP_LINEAR)
                GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MAG_FILTER, GLES30.GL_LINEAR)
                GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_S, GLES30.GL_REPEAT)
                GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_T, GLES30.GL_REPEAT)
                appliquerAnisotropie()
                return t[0]
            }
        }
        val trans = TranscodeurKtx2Humalis.transcoder
        if (trans != null) {
            // 1 = ASTC 4x4 (0x93B0), 3 = ETC2 RGBA8, 0 = RGBA8 repli.
            val cible = if (supportAstc) 1 else 3
            val res = trans(octets, cible)
            if (res != null) {
                val niveaux = if (res.niveaux.isNotEmpty()) res.niveaux else listOf(intArrayOf(res.largeur, res.hauteur, 0, res.donnees.size))
                if (res.format == 1 || res.format == 3) {
                    val glFmt = if (res.format == 1) 0x93B0 else GLES30.GL_COMPRESSED_RGBA8_ETC2_EAC
                    niveaux.forEachIndexed { mip, niv ->
                        val lw = max(1, niv[0]); val lh = max(1, niv[1]); val off = niv[2]; val len = niv[3]
                        if (off >= 0 && len > 0 && off + len <= res.donnees.size) {
                            val buf = ByteBuffer.allocateDirect(len).apply { put(res.donnees, off, len); position(0) }
                            GLES30.glCompressedTexImage2D(GLES30.GL_TEXTURE_2D, mip, glFmt, lw, lh, 0, len, buf)
                        }
                    }
                    GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_BASE_LEVEL, 0)
                    GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MAX_LEVEL, niveaux.size - 1)
                    GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MIN_FILTER, if (niveaux.size > 1) GLES30.GL_LINEAR_MIPMAP_LINEAR else GLES30.GL_LINEAR)
                } else {
                    if (niveaux.size > 1) {
                        niveaux.forEachIndexed { mip, niv ->
                            val lw = max(1, niv[0]); val lh = max(1, niv[1]); val off = niv[2]; val len = niv[3]
                            if (off >= 0 && len > 0 && off + len <= res.donnees.size) {
                                val buf = ByteBuffer.allocateDirect(len).apply { put(res.donnees, off, len); position(0) }
                                GLES30.glTexImage2D(GLES30.GL_TEXTURE_2D, mip, GLES30.GL_RGBA, lw, lh, 0, GLES30.GL_RGBA, GLES30.GL_UNSIGNED_BYTE, buf)
                            }
                        }
                        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_BASE_LEVEL, 0)
                        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MAX_LEVEL, niveaux.size - 1)
                    } else {
                        val buf = ByteBuffer.allocateDirect(res.donnees.size).apply { put(res.donnees); position(0) }
                        GLES30.glTexImage2D(GLES30.GL_TEXTURE_2D, 0, GLES30.GL_RGBA, res.largeur, res.hauteur, 0, GLES30.GL_RGBA, GLES30.GL_UNSIGNED_BYTE, buf)
                        GLES30.glGenerateMipmap(GLES30.GL_TEXTURE_2D)
                    }
                    GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_LINEAR_MIPMAP_LINEAR)
                }
                GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MAG_FILTER, GLES30.GL_LINEAR)
                GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_S, GLES30.GL_REPEAT)
                GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_T, GLES30.GL_REPEAT)
                appliquerAnisotropie()
                return t[0]
            }
        }
        GLES30.glDeleteTextures(1, t, 0)
        return null
    }

    private fun texture(cle: String, donnees: () -> ByteArray?, defaut: Int = blanc, zone: String = "__global__"): Int {
        acquerirRessourceGl(zone, "texture", cle)
        textures[cle]?.let { return it }
        val octets = try { donnees() } catch (e: Exception) { null } ?: return defaut
        if (estKtx2(octets)) {
            val k = chargerKtx2(octets) ?: defaut
            textures[cle] = k
            if (k != defaut) { taillesTextures[cle] = octets.size.toLong(); texturesOctets += octets.size.toLong() } // @mesures
            return k
        }
        val image = BitmapFactory.decodeByteArray(octets, 0, octets.size) ?: return defaut
        val w = image.width; val h = image.height
        val t = IntArray(1); GLES30.glGenTextures(1, t, 0); GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, t[0])
        if (w * h * 4 > ${entierKt(SEUIL_TRANCHE_TEXTURE)}) {
            // Grosse texture (> 256 Ko) : alloue une fois puis envoie par tranches horizontales glTexSubImage2D sur la file GL.
            GLES30.glTexImage2D(GLES30.GL_TEXTURE_2D, 0, GLES30.GL_RGBA, w, h, 0, GLES30.GL_RGBA, GLES30.GL_UNSIGNED_BYTE, null)
            val rgba = ByteBuffer.allocateDirect(w * h * 4)
            image.copyPixelsToBuffer(rgba)
            image.recycle()
            val lignesParTranche = max(1, ${entierKt(SEUIL_TRANCHE_TEXTURE)} / (w * 4))
            textures[cle] = defaut
            var y = 0
            while (y < h) {
                val yDeb = y
                val ht = min(lignesParTranche, h - y)
                val octetsTranche = ht * w * 4
                val estDerniere = yDeb + ht >= h
                val trancheBuf = ByteBuffer.allocateDirect(octetsTranche)
                rgba.position(yDeb * w * 4)
                val copie = ByteArray(octetsTranche)
                rgba.get(copie)
                trancheBuf.put(copie); trancheBuf.position(0)
                fileEnvoisGl.add(TacheEnvoiGl(zone, octetsTranche) {
                    GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, t[0])
                    GLES30.glTexSubImage2D(GLES30.GL_TEXTURE_2D, 0, 0, yDeb, w, ht, GLES30.GL_RGBA, GLES30.GL_UNSIGNED_BYTE, trancheBuf)
                    if (estDerniere) {
                        GLES30.glGenerateMipmap(GLES30.GL_TEXTURE_2D)
                        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_LINEAR_MIPMAP_LINEAR)
                        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MAG_FILTER, GLES30.GL_LINEAR)
                        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_S, GLES30.GL_REPEAT)
                        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_T, GLES30.GL_REPEAT)
                        appliquerAnisotropie()
                        textures[cle] = t[0]
                        val oTex = (w.toLong() * h.toLong() * 4L * 4L) / 3L; taillesTextures[cle] = oTex; texturesOctets += oTex // @mesures
                    }
                })
                y += lignesParTranche
            }
            return defaut
        }
        GLUtils.texImage2D(GLES30.GL_TEXTURE_2D, 0, image, 0)
        GLES30.glGenerateMipmap(GLES30.GL_TEXTURE_2D)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_LINEAR_MIPMAP_LINEAR)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MAG_FILTER, GLES30.GL_LINEAR)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_S, GLES30.GL_REPEAT)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_T, GLES30.GL_REPEAT)
        appliquerAnisotropie()
        image.recycle()
        textures[cle] = t[0]
        val oTex = (w.toLong() * h.toLong() * 4L * 4L) / 3L; taillesTextures[cle] = oTex; texturesOctets += oTex // @mesures
        return t[0]
    }

    private fun tuilesTerrain(nom: String, largeur: Double, profondeur: Double, hauteur: Double, zone: String = "__global__"): List<TuileGpu>? {
        val cle = "$nom#$largeur#$profondeur#$hauteur"
        acquerirRessourceGl(zone, "tuile", cle)
        acquerirRessourceGl(zone, "terrain", nom)
        tuilesTerrains[cle]?.let { return it }
        val t = terrain3dDepuisAssets(nom) ?: return null
        val construites = t.construireTuiles(largeur.toFloat(), profondeur.toFloat(), hauteur.toFloat()).map { tuile ->
            TuileGpu(tuile.cx, tuile.cy, tuile.cz, tuile.rayon, tuile.niveaux.map { m ->
                val g = tampon(m.P, m.N, m.U, m.I)
                IntArray(3 + max(0, g.size - 2)) { idx ->
                    when (idx) {
                        0 -> g[0]
                        1 -> g[1]
                        2 -> m.nbIndicesSurface
                        else -> g[idx - 1]
                    }
                }
            })
        }
        tuilesTerrains[cle] = construites
        return construites
    }
    private fun modele(nom: String): Modele3dHumalis? {
        if (modeles.containsKey(nom)) return modeles[nom]
        modelesPrets[nom]?.let { modeles[nom] = it; return it }
        val m = try { Appli.contexte.assets.open(nom).use { Modele3dHumalis(it.readBytes()) } } catch (e: Exception) { android.util.Log.w("Humalis", "le modèle « $nom » ne se lit pas : ${"$"}{e.message}"); null }
        modeles[nom] = m
        return m
    }

    private fun cielPanoramique(nom: String): Ciel3dHumalis? {
        if (ciels.containsKey(nom)) return ciels[nom]
        val c = try { Appli.contexte.assets.open(nom).use { Ciel3dHumalis.charger(it.readBytes()) } } catch (e: Exception) { null }
        ciels[nom] = c
        return c
    }

    private fun preparerOmbres() {
        if (ombreFbo != 0) return
        val fb = IntArray(1); GLES30.glGenFramebuffers(1, fb, 0); ombreFbo = fb[0]
        val tx = IntArray(1); GLES30.glGenTextures(1, tx, 0); ombreTex = tx[0]
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D_ARRAY, ombreTex)
        GLES30.glTexStorage3D(GLES30.GL_TEXTURE_2D_ARRAY, 1, GLES30.GL_DEPTH_COMPONENT24, ${TAILLE_OMBRE}, ${TAILLE_OMBRE}, ${CASCADES_OMBRES})
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D_ARRAY, GLES30.GL_TEXTURE_COMPARE_MODE, GLES30.GL_COMPARE_REF_TO_TEXTURE)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D_ARRAY, GLES30.GL_TEXTURE_COMPARE_FUNC, GLES30.GL_LEQUAL)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D_ARRAY, GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_LINEAR)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D_ARRAY, GLES30.GL_TEXTURE_MAG_FILTER, GLES30.GL_LINEAR)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D_ARRAY, GLES30.GL_TEXTURE_WRAP_S, GLES30.GL_CLAMP_TO_EDGE)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D_ARRAY, GLES30.GL_TEXTURE_WRAP_T, GLES30.GL_CLAMP_TO_EDGE)
    }

    override fun onSurfaceCreated(gl: GL10?, config: EGLConfig?) {
        sourcesProgrammes.clear() // @sources
        formes = programme(${texteKt(GLSL_SOMMETS)}, ${texteKt(GLSL_PIXELS)}) // @!realiste
        formesPeau = programme(${texteKt(GLSL_SOMMETS_PEAU)}, ${texteKt(GLSL_PIXELS)}) // @!realiste
        formesInst = programme(${texteKt(GLSL_SOMMETS_INSTANCES)}, ${texteKt(GLSL_PIXELS)}) // @!realiste
        cielProg = programme(${texteKt(GLSL_CIEL_SOMMETS)}, ${texteKt(GLSL_CIEL_PIXELS)}) // @!realiste
        // @realiste:debut
        // Le rendu réaliste (palier R2) : la scène en haute dynamique, si la carte sait dessiner en RGBA16F.
        hd = realiste != null && ChaineRealisteHumalis.possible()
        chaine = if (hd) ChaineRealisteHumalis(realiste!!) { nom -> try { Appli.contexte.assets.open(nom).use { it.readBytes() } } catch (e: Exception) { null } } else null
        val pixels = if (hd) ${texteKt(GLSL_PIXELS_HD)} else ${texteKt(GLSL_PIXELS)}
        formes = programme(${texteKt(GLSL_SOMMETS)}, pixels)
        formesPeau = programme(${texteKt(GLSL_SOMMETS_PEAU)}, pixels)
        formesInst = programme(${texteKt(GLSL_SOMMETS_INSTANCES)}, pixels)
        cielProg = programme(${texteKt(GLSL_CIEL_SOMMETS)}, if (hd) ${texteKt(GLSL_CIEL_PIXELS_HD)} else ${texteKt(GLSL_CIEL_PIXELS)})
        // @realiste:fin
        // @indirecte:debut
        // La lumière indirecte (palier R3) : les sondes dans quatre textures 3D, et les programmes qui les lisent.
        sondes = indirecte?.let { SondesHumalis.charger(it) } // @!suitsoleil
        sondes = indirecte?.let { SondesHumalis.charger(it, suitSoleil) } // @suitsoleil
        if (sondes != null) {
            val pixelsInd = ${texteKt(versIndirecte(GLSL_PIXELS, 'glsl'))} // @!realiste
            val pixelsInd = if (hd) ${texteKt(versIndirecte(GLSL_PIXELS_HD, 'glsl'))} else ${texteKt(versIndirecte(GLSL_PIXELS, 'glsl'))} // @realiste
            formes = programme(${texteKt(GLSL_SOMMETS)}, pixelsInd)
            formesPeau = programme(${texteKt(GLSL_SOMMETS_PEAU)}, pixelsInd)
            formesInst = programme(${texteKt(GLSL_SOMMETS_INSTANCES)}, pixelsInd)
        }
        formesR1 = 0
        // @indirecte:fin
        // @reflets:debut
        if (lieuxReflets) {
            val ind = false // @!indirecte
            val ind = sondes != null // @indirecte
            val pixelsRefl = if (ind) ${texteKt(versReflets(versIndirecte(GLSL_PIXELS, 'glsl'), 'glsl'))} else ${texteKt(versReflets(GLSL_PIXELS, 'glsl'))} // @!realiste
            val pixelsRefl = if (ind) (if (hd) ${texteKt(versReflets(versIndirecte(GLSL_PIXELS_HD, 'glsl'), 'glsl'))} else ${texteKt(versReflets(versIndirecte(GLSL_PIXELS, 'glsl'), 'glsl'))}) else (if (hd) ${texteKt(versReflets(GLSL_PIXELS_HD, 'glsl'))} else ${texteKt(versReflets(GLSL_PIXELS, 'glsl'))}) // @realiste
            formes = programme(${texteKt(GLSL_SOMMETS)}, pixelsRefl)
            formesPeau = programme(${texteKt(GLSL_SOMMETS_PEAU)}, pixelsRefl)
            formesInst = programme(${texteKt(GLSL_SOMMETS_INSTANCES)}, pixelsRefl)
            formesR1 = 0
        }
        // @reflets:fin
        // Un nouveau contexte : les textures des vues de dessus sont à refaire.
        copieProg = programme(${texteKt(GLSL_COPIE_SOMMETS)}, ${texteKt(GLSL_COPIE_PIXELS)}) // @!realiste
        copieProg = programme(${texteKt(GLSL_COPIE_SOMMETS)}, if (hd) ${texteKt(GLSL_COPIE_PIXELS_HD)} else ${texteKt(GLSL_COPIE_PIXELS)}) // @realiste
        vuesDessusGl.clear()
        cibleEau = null; copieEau = null; eauProg = 0; eauProgHd = 0; grilleEau = 0; copieEcranEau = 0 // @eau
        eauProgVent = 0; eauProgHdVent = 0 // @vent // @eau
        copieRefraction = null // @fines // @eau
        rayonsFbo = 0; rayonsTex = 0; rayonsL = 0; rayonsH = 0; rayonsProg = 0; rayonsCompo = 0; rayonsCompoHd = 0 // @rayons
        cartesLieux.clear(); fboLieux = 0; profondeurLieux = 0 // @reflets
        ombreProg = programme(${texteKt(GLSL_OMBRE_SOMMETS)}, ${texteKt(GLSL_OMBRE_PIXELS)})
        ombrePeauProg = programme(${texteKt(GLSL_OMBRE_SOMMETS_PEAU)}, ${texteKt(GLSL_OMBRE_PIXELS)})
        ombreInstProg = programme(${texteKt(GLSL_OMBRE_SOMMETS_INSTANCES)}, ${texteKt(GLSL_OMBRE_PIXELS)})
        // UBO d'os : 128 × mat4 = 8 192 octets (8 Ko ≤ 16 Ko garantis par OpenGL ES 3.0).
        val ub = IntArray(1); GLES30.glGenBuffers(1, ub, 0); uboOs = ub[0]
        GLES30.glBindBuffer(GLES30.GL_UNIFORM_BUFFER, uboOs)
        GLES30.glBufferData(GLES30.GL_UNIFORM_BUFFER, ${entierKt(OS_MAX)} * 64, null, GLES30.GL_DYNAMIC_DRAW)
        GLES30.glBindBufferBase(GLES30.GL_UNIFORM_BUFFER, 0, uboOs)
        for (progPeau in intArrayOf(formesPeau, ombrePeauProg)) {
            val idxBloc = GLES30.glGetUniformBlockIndex(progPeau, "OsHumalis")
            if (idxBloc != GLES30.GL_INVALID_INDEX) GLES30.glUniformBlockBinding(progPeau, idxBloc, 0)
        }
        formesR1 = 0; formesPeauR1 = 0; formesInstR1 = 0; ombreDecoupe = 0; ombrePeauDecoupe = 0; ombreInstDecoupe = 0
        lieuxR1.clear(); lieuxPeauR1.clear(); lieuxInstR1.clear(); lieuxOmbreR1.clear(); geometriesR1.clear()
        formesR1Fin = 0; formesPeauR1Fin = 0; formesInstR1Fin = 0; finesSource = null // @fines
        progVent.clear(); programmesVent.clear(); lieuxVent.clear(); plieLies.clear() // @vent
        lieux.clear(); lieuxPeau.clear(); lieuxInst.clear(); geometries.clear(); tampons.clear(); vboParVao.clear(); lotsInstances.clear(); textures.clear(); ciels.clear(); dessins.clear(); tuilesTerrains.clear()
        ombreFbo = 0; ombreTex = 0
        val exts = GLES30.glGetString(GLES30.GL_EXTENSIONS) ?: ""
        supportAstc = exts.contains("GL_KHR_texture_compression_astc_ldr")
        supportAnisotropie = exts.contains("GL_EXT_texture_filter_anisotropic")
        if (supportAnisotropie) {
            val vAniso = FloatArray(1)
            GLES30.glGetFloatv(0x84FF, vAniso, 0)
            maxAnisotropie = min(8.0f, max(1.0f, vAniso[0]))
        }
        geometrieCube().let { geometries["cube"] = tampon(it.P, it.N, it.U, it.I) }
        geometrieSphere().let { geometries["sphere"] = tampon(it.P, it.N, it.U, it.I) }
        geometriePlan().let { geometries["plan"] = tampon(it.P, it.N, it.U, it.I) }
        val t = IntArray(4); GLES30.glGenTextures(4, t, 0); blanc = t[0]; ombreVide = t[1]; cubeVide = t[2]; normaleNeutre = t[3]
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, blanc)
        GLES30.glTexImage2D(GLES30.GL_TEXTURE_2D, 0, GLES30.GL_RGBA, 1, 1, 0, GLES30.GL_RGBA, GLES30.GL_UNSIGNED_BYTE, ByteBuffer.wrap(byteArrayOf(-1, -1, -1, -1)))
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, normaleNeutre)
        GLES30.glTexImage2D(GLES30.GL_TEXTURE_2D, 0, GLES30.GL_RGBA, 1, 1, 0, GLES30.GL_RGBA, GLES30.GL_UNSIGNED_BYTE, ByteBuffer.wrap(byteArrayOf(-128, -128, -1, -1)))
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_LINEAR)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MAG_FILTER, GLES30.GL_LINEAR)
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D_ARRAY, ombreVide)
        GLES30.glTexStorage3D(GLES30.GL_TEXTURE_2D_ARRAY, 1, GLES30.GL_DEPTH_COMPONENT24, 1, 1, ${CASCADES_OMBRES})
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D_ARRAY, GLES30.GL_TEXTURE_COMPARE_MODE, GLES30.GL_COMPARE_REF_TO_TEXTURE)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D_ARRAY, GLES30.GL_TEXTURE_COMPARE_FUNC, GLES30.GL_LEQUAL)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D_ARRAY, GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_LINEAR)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D_ARRAY, GLES30.GL_TEXTURE_MAG_FILTER, GLES30.GL_LINEAR)
        GLES30.glBindTexture(GLES30.GL_TEXTURE_CUBE_MAP, cubeVide)
        for (face in 0 until 6) GLES30.glTexImage2D(GLES30.GL_TEXTURE_CUBE_MAP_POSITIVE_X + face, 0, GLES30.GL_RGBA, 1, 1, 0, GLES30.GL_RGBA, GLES30.GL_UNSIGNED_BYTE, ByteBuffer.wrap(byteArrayOf(0, 0, 0, 0)))
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_CUBE_MAP, GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_LINEAR)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_CUBE_MAP, GLES30.GL_TEXTURE_MAG_FILTER, GLES30.GL_LINEAR)
    }

    override fun onSurfaceChanged(gl: GL10?, l: Int, h: Int) { surfL = max(1, l); surfH = max(1, h); GLES30.glViewport(0, 0, surfL, surfH) }

    /** La caméra à ce pas : l'œil, ce qu'il regarde, le champ de vision. */
    private fun cameraDe(liste: List<Forme3dJeu>): Triple<DoubleArray, DoubleArray, Double> {
        val cam = liste.lastOrNull { it.genre == "vue" || it.genre == "suit" }
        val champ = max(10.0, min(170.0, cam?.champ ?: 60.0)) // @!cinema
        val champ = if (cam?.focale != null) 2.0 * arcTangenteExactHumalis(12.0 / max(10.0, min(300.0, cam.focale))) * (180.0 / Math.PI) else max(10.0, min(170.0, cam?.champ ?: 60.0)) // @cinema
        if (cam != null && cam.genre == "suit") {
            val b = boite3d(cam.suivi)
            val cible = b?.c ?: doubleArrayOf(0.0, 0.0, 0.0)
            val d = max(0.1, cam.d)
            val a = ((b?.rotation ?: 0.0) + Camera3dHumalis.angle) * Math.PI / 180
            var v = doubleArrayOf(cible[0] - sin(a) * d, cible[1] + d / 3, cible[2] - cos(a) * d)
            // « sans traverser les murs » (niveau 4) : l'œil s'arrête devant le premier mur entre la cible et lui.
            val vise = doubleArrayOf(cible[0], cible[1] + 1, cible[2])
            val m = monde
            if (cam.st && m != null) v = m.camera(vise, v)
            voulu = v
            if (oeil == null) oeil = v
            return Triple(if (cam.st && m != null) m.camera(vise, oeil!!) else oeil!!, cible, champ)
        }
        voulu = null
        val o = if (cam != null) doubleArrayOf(cam.x, cam.y, cam.z) else doubleArrayOf(0.0, 2.0, 8.0)
        var cible = if (cam != null) doubleArrayOf(cam.cx, cam.cy, cam.cz) else doubleArrayOf(0.0, 0.0, 0.0)
        if (Camera3dHumalis.angle != 0.0) {
            val v = doubleArrayOf(cible[0] - o[0], cible[1] - o[1], cible[2] - o[2]); val a = -Camera3dHumalis.angle * Math.PI / 180
            cible = doubleArrayOf(o[0] + v[0] * cos(a) - v[2] * sin(a), cible[1], o[2] + v[0] * sin(a) + v[2] * cos(a))
        }
        return Triple(o, cible, champ)
    }

    override fun onDrawFrame(gl: GL10?) {
        // @mesures:debut
        val tDessin = if (mesurer) System.nanoTime() else 0L
        var appelsMesures = 0
        var trianglesMesures = 0
        // @mesures:fin
        val mesurerR3 = mesurer && imagesR3++ % 30 == 29 // @r3mesures
        // L'horloge : 60 pas par seconde (les animations, le lissage de la caméra), 5 au plus par image.
        val maintenant = System.nanoTime()
        if (dernier >= 0) reste += min((maintenant - dernier) / 1_000_000.0, 1000.0 / 60.0 * 5)
        dernier = maintenant
        var n = 0
        while (reste >= 1000.0 / 60.0 - 0.001 && n < 5) {
            reste -= 1000.0 / 60.0; n++; pas++
            sequence?.avancer() // @sequence
            val v = voulu; val o = oeil
            if (v != null && o != null) oeil = DoubleArray(3) { o[it] + (v[it] - o[it]) * 0.15 }
        }
        if (n == 5) reste = 0.0
        drainerFileGl()
        val liste = this.liste
        val mats = this.materiaux
        val (o, cible, champ) = cameraDe(liste)
        camera = o to cible
        Camera3dHumalis.sonPas?.invoke(this, liste, o, cible)
        val vp = multiplier(perspective(champ, largeur / hauteur, 0.1, 1000.0), regarder(o, cible))
        vueProjection = vp
        val invVp = inverser(vp).let { d -> FloatArray(16) { d[it].toFloat() } }

        val cielForme = liste.firstOrNull { it.genre == "ciel" }
        val brouillard = liste.firstOrNull { it.genre == "brouillard" }
        val soleil = liste.firstOrNull { it.genre == "soleil" }
        val lumieres = liste.filter { it.genre == "lum" }.take(${LUMIERES_MAX})
        val studioGl = preparerStudioGl(liste) // @studio
        val ambiante = liste.firstOrNull { it.genre == "amb" }

        val cielPhys = cielForme?.heure?.let { etatCielPhysique(it) }
        sondes?.heure(cielForme?.heure ?: 12.0) // @indirecte
        val eaux = liste.filter { it.genre == "eau" } // @eau
        val pano = cielForme?.cielImage?.let { cielPanoramique(it) }

        val dir = unite(when {
            soleil != null -> doubleArrayOf(soleil.dx, soleil.dy, soleil.dz)
            cielPhys != null -> cielPhys.dirLumiere
            else -> doubleArrayOf(1.0, -1.0, -0.5)
        })
        val force = (when {
            soleil != null -> max(0.0, soleil.i ?: 3.0)
            cielPhys != null -> cielPhys.forceSoleil.toDouble()
            lumieres.isEmpty() -> 3.0 // @!studio
            lumieres.isEmpty() && studioGl == null -> 3.0 // @studio
            else -> 0.0
        }).toFloat()
        val cs = if (soleil != null) lineaire(soleil.couleur, floatArrayOf(1f, 1f, 1f)) else (cielPhys?.couleurSoleil ?: floatArrayOf(1f, 1f, 1f))
        val ca = when {
            ambiante != null -> { val fa = max(0.0, min(1.0, ambiante.i ?: 0.2)).toFloat(); val col = lineaire(ambiante.couleur, floatArrayOf(1f, 1f, 1f)); floatArrayOf(col[0] * fa, col[1] * fa, col[2] * fa) }
            cielPhys != null -> cielPhys.ambiante
            pano != null -> pano.ambiante
            else -> floatArrayOf(0.15f, 0.15f, 0.15f)
        }
        val tNoyau = if (mesurerR3 && cielForme?.heure != null && sondes?.suitLeSoleil == true) attendreR3() else 0L // @r3mesures // @suitsoleil
        cielForme?.heure?.let { h -> sondes?.suivre(h, dir, floatArrayOf(cs[0] * force, cs[1] * force, cs[2] * force), max(0.0, min(1.0, cielForme.nuages)).toFloat()) } // @suitsoleil
        if (tNoyau != 0L) noterR3("indirecte", tNoyau) // @r3mesures // @suitsoleil
        val temps = pas / 60f
        tempsVent = temps // @vent
        // Évaluation des poses d'animation une seule fois par image (partagée entre ombres et couleur).
        val dtAnim = if (dernierPasAnim < 0) 0f else max(0f, (pas - dernierPasAnim) / 60f)
        dernierPasAnim = pas
        val posesParForme = HashMap<Int, Triple<String, Modele3dHumalis, Array<FloatArray>>>()
        class InfoLot(val lot: LotInstancesGl, val modP: Modele3dHumalis, val nomP: String, val mondesP: Array<FloatArray>, val modL: Modele3dHumalis?, val nomL: String?, val mondesL: Array<FloatArray>?)
        val lotsParForme = HashMap<Int, InfoLot>()
        val rangsModeles = HashMap<String, Int>()
        val rangsLots = HashMap<String, Int>()
        val porteeOmbres = if (soleil?.ombres == true) max(5.0, soleil.porteeOmbres ?: 60.0) else 0.0
        liste.forEachIndexed { idx, f ->
            if ((f.genre == "mod" || f.genre == "veh") && f.modele != null) {
                val rang = rangsModeles[f.modele] ?: 0
                rangsModeles[f.modele] = rang + 1
                var nomChoisi = f.modele
                if (f.genre == "mod" && f.modeleLointain != null && f.distanceLointain > 0.0) {
                    val cleLod = "${"$"}{f.modele}|${"$"}{f.modeleLointain}#$rang"
                    val dx = f.x - o[0]; val dy = f.y - o[1]; val dz = f.z - o[2]
                    val dist = sqrt(dx * dx + dy * dy + dz * dz)
                    val loin = choisirLodKt(dist, f.distanceLointain, lods[cleLod])
                    lods[cleLod] = loin
                    if (loin && modele(f.modeleLointain) != null) nomChoisi = f.modeleLointain
                }
                val modele = modele(nomChoisi) ?: return@forEachIndexed
                val cleAnim = "$nomChoisi#$rang"
                val etatAnim = anims.getOrPut(cleAnim) { Modele3dHumalis.EtatAnimModele() }
                posesParForme[idx] = Triple(nomChoisi, modele, modele.evaluer(f, dtAnim, etatAnim))
            } else if (f.genre == "mods" && f.modele != null) {
                val modP = modele(f.modele) ?: return@forEachIndexed
                val modL = f.modeleLointain?.let { modele(it) }
                val rang = rangsLots[f.modele] ?: 0
                rangsLots[f.modele] = rang + 1
                val cleLot = "${"$"}{f.proprietaireZone}|${"$"}{f.modele}|${"$"}{f.modeleLointain ?: ""}#$rang"
                val lot = lotsInstances.getOrPut(cleLot) { LotInstancesGl() }
                acquerirRessourceGl(f.proprietaireZone, "lot", cleLot)
                preparerLotInstances(lot, f.sourceInstances, modP, modL, f, o, vp, porteeOmbres)
                lotsParForme[idx] = InfoLot(lot, modP, f.modele, modP.poses(null, 0f), modL, f.modeleLointain, modL?.poses(null, 0f))
            }
        }

        // Passe profondeur des ombres (3 cascades) : exécutée uniquement si le soleil demande « ombres ».
        var cascades: Pair<List<FloatArray>, FloatArray>? = null
        if (soleil?.ombres == true) {
            preparerOmbres()
            val calc = matricesCascades(o, cible, champ, largeur / hauteur, dir, soleil.porteeOmbres ?: 60.0)
            cascades = calc
            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, ombreFbo)
            GLES30.glViewport(0, 0, ${entierKt(TAILLE_OMBRE)}, ${entierKt(TAILLE_OMBRE)})
            GLES30.glColorMask(false, false, false, false)
            GLES30.glEnable(GLES30.GL_DEPTH_TEST)
            GLES30.glDisable(GLES30.GL_CULL_FACE)
            GLES30.glEnable(GLES30.GL_POLYGON_OFFSET_FILL)
            GLES30.glPolygonOffset(2.5f, 4.5f)
            val uLumVp = GLES30.glGetUniformLocation(ombreProg, "uLumiereVP")
            val uModO = GLES30.glGetUniformLocation(ombreProg, "uModele")
            val uLumVpP = GLES30.glGetUniformLocation(ombrePeauProg, "uLumiereVP")
            val uModOP = GLES30.glGetUniformLocation(ombrePeauProg, "uModele")
            val uLumVpI = GLES30.glGetUniformLocation(ombreInstProg, "uLumiereVP")
            val uModOI = GLES30.glGetUniformLocation(ombreInstProg, "uModele")
            for (k in 0 until ${entierKt(CASCADES_OMBRES)}) {
                GLES30.glFramebufferTextureLayer(GLES30.GL_FRAMEBUFFER, GLES30.GL_DEPTH_ATTACHMENT, ombreTex, 0, k)
                GLES30.glClear(GLES30.GL_DEPTH_BUFFER_BIT)
                var progOmbre = 0
                fun activerOmbre(prog: Int) {
                    if (progOmbre == prog) return
                    progOmbre = prog
                    GLES30.glUseProgram(prog)
                    val uVp = when (prog) { ombrePeauProg -> uLumVpP; ombreInstProg -> uLumVpI; ombreProg -> uLumVp; else -> lieuOmbre(prog, "uLumiereVP") }
                    GLES30.glUniformMatrix4fv(uVp, 1, false, calc.first[k], 0)
                }
                /** Le programme d'ombre d'un dessin (genre 0 formes, 1 peau, 2 instances) : découpé, il lit l'alpha de son image. Rend le lieu de uModele. */
                fun activerOmbreMatiere(mt: Matiere3dHumalis?, genre: Int): Int {
                    if (mt == null || !mt.decoupe) {
                        val prog = when (genre) { 1 -> ombrePeauProg; 2 -> ombreInstProg; else -> ombreProg }
                        activerOmbre(prog)
                        return when (genre) { 1 -> uModOP; 2 -> uModOI; else -> uModO }
                    }
                    val prog = when (genre) { 1 -> ombrePeauDecoupe; 2 -> ombreInstDecoupe; else -> ombreDecoupe }
                    activerOmbre(prog)
                    GLES30.glUniform4fv(lieuOmbre(prog, "uMatiere"), ${TAILLE_MATIERE}, mt.valeurs, 0) // @!fines
                    GLES30.glUniform4fv(lieuOmbre(prog, "uMatiere"), mt.valeurs.size / 4, mt.valeurs, 0) // @fines
                    GLES30.glActiveTexture(GLES30.GL_TEXTURE0)
                    GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, mt.texture ?: blanc)
                    GLES30.glUniform1i(lieuOmbre(prog, "uTexture"), 0)
                    return lieuOmbre(prog, "uModele")
                }
                // @vent:debut
                /** Le programme d'ombre « vent » d'un modèle avec feuillage (choix C18 : les ombres plient aussi). Rend le lieu de uModele. */
                fun activerOmbreVent(mt: Matiere3dHumalis?, genre: Int, modele: Modele3dHumalis, p: Modele3dHumalis.Primitive, place: FloatArray?, echelle: Float): Int {
                    val decoupe = mt != null && mt.decoupe
                    val prog = programmeVent(if (decoupe) (if (genre == 2) ombreInstDecoupe else ombreDecoupe) else (if (genre == 2) ombreInstProg else ombreProg))
                    activerOmbre(prog)
                    if (decoupe) {
                        GLES30.glUniform4fv(lieuOmbre(prog, "uMatiere"), mt!!.valeurs.size / 4, mt.valeurs, 0)
                        GLES30.glActiveTexture(GLES30.GL_TEXTURE0)
                        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, mt.texture ?: blanc)
                        GLES30.glUniform1i(lieuOmbre(prog, "uTexture"), 0)
                    }
                    poserVent({ lieuOmbre(prog, it) }, modele, p, place, echelle)
                    return lieuOmbre(prog, "uModele")
                }
                // @vent:fin
                liste.forEachIndexed { idx, f ->
                    if (f.sansOmbre) return@forEachIndexed
                    val position = floatArrayOf(f.x.toFloat(), f.y.toFloat(), f.z.toFloat())
                    val rotation = f.q ?: quaternion(f.rx, f.ry, f.rz)
                    val e = f.e.toFloat()
                    val g0 = geometries[f.genre]
                    if (g0 != null) {
                        // Un transparent ne projette pas d'ombre ; un matériau découpé la découpe comme son image.
                        val mt = matiereMain(f.materiau?.let { mats[it] }, floatArrayOf(1f, 1f, 1f), f.proprietaireZone)
                        if (mt?.mode == 2) return@forEachIndexed
                        val g = if (mt != null) geometrieR1(f.genre) ?: g0 else g0
                        val uMod = activerOmbreMatiere(mt, 0)
                        val taille = if (f.genre == "sphere") floatArrayOf(f.r.toFloat(), f.r.toFloat(), f.r.toFloat()) else floatArrayOf(f.l.toFloat(), if (f.genre == "plan") 1f else f.h.toFloat(), f.p.toFloat())
                        GLES30.glUniformMatrix4fv(uMod, 1, false, depuisTRS(position, rotation, FloatArray(3) { taille[it] * e }), 0)
                        GLES30.glBindVertexArray(g[0])
                        GLES30.glDrawElements(GLES30.GL_TRIANGLES, g[1], GLES30.GL_UNSIGNED_INT, 0)
                appelsMesures++; trianglesMesures += g[1] / 3 // @mesures
                    } else if ((f.genre == "mod" || f.genre == "veh") && f.modele != null) {
                        val info = posesParForme[idx] ?: return@forEachIndexed
                        val (nom, modele, mondes) = info
                        val racine = depuisTRS(position, rotation, floatArrayOf(e, e, e))
                        modele.noeuds.forEachIndexed { i, noeud ->
                            val maillage = noeud.maillage ?: return@forEachIndexed
                            modele.primitives.getOrNull(maillage)?.forEachIndexed { kk, p ->
                                val peau = noeud.peau
                                val estPeau = peau != null && p.J != null && p.W != null
                                val mt = matiereModele(modele, nom, p.materiau, f.proprietaireZone)
                                if (mt?.mode == 2) return@forEachIndexed
                                val uv = if (mt != null) uv4De(p.U, p.U2) else p.U
                                val cle = "$nom#$maillage#$kk" + (if (estPeau) "#peau" else "") + (if (mt != null) "#r1" else "")
                                val t = tampons.getOrPut(cle) { if (estPeau) tampon(p.P, p.N, uv, p.I, p.J, p.W) else tampon(p.P, p.N, uv, p.I) }
                                if (estPeau) {
                                    val uMod = activerOmbreMatiere(mt, 1)
                                    envoyerOs(modele, peau!!, mondes)
                                    GLES30.glUniformMatrix4fv(uMod, 1, false, racine, 0)
                                } else {
                                    val uMod = activerOmbreMatiere(mt, 0) // @!vent
                                    val uMod = if (f.feuillage && vent != null) activerOmbreVent(mt, 0, modele, p, position, e).also { lierPlie(t, p) } else activerOmbreMatiere(mt, 0) // @vent
                                    GLES30.glUniformMatrix4fv(uMod, 1, false, multiplier(racine, mondes[i]), 0)
                                }
                                GLES30.glBindVertexArray(t[0])
                                GLES30.glDrawElements(GLES30.GL_TRIANGLES, t[1], GLES30.GL_UNSIGNED_INT, 0)
                                appelsMesures++; trianglesMesures += t[1] / 3 // @mesures
                            }
                        }
                    } else if (f.genre == "mods") {
                        val info = lotsParForme[idx] ?: return@forEachIndexed
                        fun tracerOmbreLot(mod: Modele3dHumalis?, nomMod: String?, mondes: Array<FloatArray>?, gpu: TamponGpuInstancesGl) {
                            if (mod == null || nomMod == null || mondes == null || gpu.vbo == 0 || gpu.nb <= 0) return
                            mod.noeuds.forEachIndexed { i, noeud ->
                                val maillage = noeud.maillage ?: return@forEachIndexed
                                mod.primitives.getOrNull(maillage)?.forEachIndexed { kk, p ->
                                    val mt = matiereModele(mod, nomMod, p.materiau, f.proprietaireZone)
                                    if (mt?.mode == 2) return@forEachIndexed
                                    val uMod = activerOmbreMatiere(mt, 2) // @!vent
                                    val uMod = if (f.feuillage && vent != null) activerOmbreVent(mt, 2, mod, p, null, 1f) else activerOmbreMatiere(mt, 2) // @vent
                                    GLES30.glUniformMatrix4fv(uMod, 1, false, mondes[i], 0)
                                    val cle = "$nomMod#$maillage#$kk#inst" + (if (mt != null) "#r1" else "")
                                    val t = tampons.getOrPut(cle) { tampon(p.P, p.N, if (mt != null) uv4De(p.U, p.U2) else p.U, p.I) }
                                    if (f.feuillage && vent != null) lierPlie(t, p) // @vent
                                    lierVboInstances(t[0], gpu.vbo)
                                    GLES30.glDrawElementsInstanced(GLES30.GL_TRIANGLES, t[1], GLES30.GL_UNSIGNED_INT, 0, gpu.nb)
                                    appelsMesures++; trianglesMesures += (t[1] / 3) * gpu.nb // @mesures
                                }
                            }
                        }
                        tracerOmbreLot(info.modP, info.nomP, info.mondesP, info.lot.gpuOP)
                        tracerOmbreLot(info.modL, info.nomL, info.mondesL, info.lot.gpuOL)
                    } else if (f.genre == "terrain" && f.terrain != null) {
                        val tuiles = tuilesTerrain(f.terrain, f.l, f.p, f.h) ?: return@forEachIndexed
                        activerOmbre(ombreProg)
                        val matT = depuisTRS(position, floatArrayOf(0f, 0f, 0f, 1f), floatArrayOf(1f, 1f, 1f))
                        GLES30.glUniformMatrix4fv(uModO, 1, false, matT, 0)
                        val distMax = max(f.l, f.p)
                        GLES30.glEnable(GLES30.GL_CULL_FACE)
                        GLES30.glCullFace(GLES30.GL_BACK)
                        for (tuile in tuiles) {
                            val d = sqrt((f.x + tuile.cx - o[0]) * (f.x + tuile.cx - o[0]) + (f.y + tuile.cy - o[1]) * (f.y + tuile.cy - o[1]) + (f.z + tuile.cz - o[2]) * (f.z + tuile.cz - o[2]))
                            val lod = if (d > distMax * 0.7) tuile.niveaux.size - 1 else if (d > distMax * 0.35) min(1, tuile.niveaux.size - 1) else 0
                            val nv = tuile.niveaux[lod]
                            GLES30.glBindVertexArray(nv[0])
                            GLES30.glDrawElements(GLES30.GL_TRIANGLES, nv[2], GLES30.GL_UNSIGNED_INT, 0)
                            appelsMesures++; trianglesMesures += nv[2] / 3 // @mesures
                        }
                        GLES30.glDisable(GLES30.GL_CULL_FACE)
                    }
                }
            }
            GLES30.glBindVertexArray(0)
            GLES30.glDisable(GLES30.GL_POLYGON_OFFSET_FILL)
            GLES30.glColorMask(true, true, true, true)
            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, 0)
            GLES30.glViewport(0, 0, surfL, surfH)
        }

        val rayonsBrouillard = brouillard?.rayons == true && cascades != null // @eau
        val cibleScene = if ((eaux.isNotEmpty() || rayonsBrouillard) && chaine == null) cibleEauDe(cibleEau, surfL, surfH, false).also { cibleEau = it } else null // @!fines // @eau // @realiste
        val cibleScene = if (eaux.isNotEmpty() || rayonsBrouillard) cibleEauDe(cibleEau, surfL, surfH, false).also { cibleEau = it } else null // @!fines // @eau // @!realiste
        val cibleScene = if ((eaux.isNotEmpty() || rayonsBrouillard || refractionVue) && chaine == null) cibleEauDe(cibleEau, surfL, surfH, false).also { cibleEau = it } else null // @fines // @eau // @realiste
        val cibleScene = if (eaux.isNotEmpty() || rayonsBrouillard || refractionVue) cibleEauDe(cibleEau, surfL, surfH, false).also { cibleEau = it } else null // @fines // @eau // @!realiste
        if (cibleScene != null) { GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, cibleScene.fbo); GLES30.glViewport(0, 0, surfL, surfH) } // @eau
        val fondRVB = fond?.let { JeuHumalis.couleur(it) }
        GLES30.glClearColor(fondRVB?.red ?: 0f, fondRVB?.green ?: 0f, fondRVB?.blue ?: 0f, if (fondRVB != null || ciel || cielForme != null) 1f else 0f)
        // @realiste:debut
        // Le rendu réaliste : la scène est dessinée dans sa texture en haute dynamique (le fond en lumière linéaire).
        val chaineImage = chaine
        if (chaineImage != null) {
            val mesurerChaine = mesurer // @mesures
            val mesurerChaine = false // @!mesures
            chaineImage.commencer(surfL, surfH, mesurerChaine)
            fun lin(c: Float) = Math.pow(c.toDouble(), 2.2).toFloat()
            GLES30.glClearColor(lin(fondRVB?.red ?: 0f), lin(fondRVB?.green ?: 0f), lin(fondRVB?.blue ?: 0f), if (fondRVB != null || ciel || cielForme != null) 1f else 0f)
        }
        // @realiste:fin
        GLES30.glClear(GLES30.GL_COLOR_BUFFER_BIT or GLES30.GL_DEPTH_BUFFER_BIT)
        val soleilVers = cielPhys?.versSoleil ?: doubleArrayOf(-dir[0], -dir[1], -dir[2])
        val nuagesVal = max(0.0, min(1.0, cielForme?.nuages ?: 0.0)).toFloat()
        if (pano != null || cielPhys != null || ciel) {
            GLES30.glDisable(GLES30.GL_DEPTH_TEST)
            GLES30.glUseProgram(cielProg)
            GLES30.glUniform1i(GLES30.glGetUniformLocation(cielProg, "uModeCiel"), if (pano != null) 2 else if (cielPhys != null) 1 else 0)
            GLES30.glUniform3f(GLES30.glGetUniformLocation(cielProg, "uHaut"), ${CIEL.haut.map(floatKt).join(', ')})
            GLES30.glUniform3f(GLES30.glGetUniformLocation(cielProg, "uBas"), ${CIEL.bas.map(floatKt).join(', ')})
            GLES30.glUniformMatrix4fv(GLES30.glGetUniformLocation(cielProg, "uInvVueProj"), 1, false, invVp, 0)
            GLES30.glUniform3f(GLES30.glGetUniformLocation(cielProg, "uCameraCiel"), o[0].toFloat(), o[1].toFloat(), o[2].toFloat())
            GLES30.glUniform3f(GLES30.glGetUniformLocation(cielProg, "uSoleilCiel"), soleilVers[0].toFloat(), soleilVers[1].toFloat(), soleilVers[2].toFloat())
            GLES30.glUniform1f(GLES30.glGetUniformLocation(cielProg, "uNuages"), nuagesVal)
            GLES30.glActiveTexture(GLES30.GL_TEXTURE2)
            GLES30.glBindTexture(GLES30.GL_TEXTURE_CUBE_MAP, pano?.fond ?: cubeVide)
            GLES30.glUniform1i(GLES30.glGetUniformLocation(cielProg, "uCielCube"), 2)
            GLES30.glBindVertexArray(0)
            GLES30.glDrawArrays(GLES30.GL_TRIANGLES, 0, 3)
            appelsMesures++; trianglesMesures += 1 // @mesures
        }
        GLES30.glEnable(GLES30.GL_DEPTH_TEST)
        GLES30.glDisable(GLES30.GL_CULL_FACE)
        GLES30.glActiveTexture(GLES30.GL_TEXTURE1)
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D_ARRAY, if (cascades != null) ombreTex else ombreVide)
        GLES30.glActiveTexture(GLES30.GL_TEXTURE2)
        GLES30.glBindTexture(GLES30.GL_TEXTURE_CUBE_MAP, pano?.reflets ?: cubeVide)
        GLES30.glActiveTexture(GLES30.GL_TEXTURE0)
        val horizonDefaut = pano?.horizon ?: cielPhys?.horizon ?: if (ciel) floatArrayOf(Math.pow(${doubleKt(CIEL.bas[0])}, 2.2).toFloat(), Math.pow(${doubleKt(CIEL.bas[1])}, 2.2).toFloat(), Math.pow(${doubleKt(CIEL.bas[2])}, 2.2).toFloat()) else floatArrayOf(0.7f, 0.78f, 0.85f)
        val lumPos = if (lumieres.isNotEmpty()) lumieres.flatMap { listOf(it.x.toFloat(), it.y.toFloat(), it.z.toFloat(), max(0.01, it.portee).toFloat()) }.toFloatArray() else null
        val lumCol = if (lumieres.isNotEmpty()) lumieres.flatMap { l -> val c = lineaire(l.couleur, floatArrayOf(1f, 1f, 1f)); val k = max(0.0, l.i ?: 10.0).toFloat(); listOf(c[0] * k, c[1] * k, c[2] * k) }.toFloatArray() else null
        val matOmbresPlat = if (cascades != null) FloatArray(${entierKt(CASCADES_OMBRES)} * 16).apply { for (k in 0 until ${entierKt(CASCADES_OMBRES)}) System.arraycopy(cascades.first[k], 0, this, k * 16, 16) } else null
        val brouillardCol = if (brouillard != null && brouillard.couleur != null) lineaire(brouillard.couleur, horizonDefaut) else horizonDefaut
        val bDeb = if (brouillard != null) max(0.0, brouillard.debut).toFloat() else 0f
        val bFin = if (brouillard != null) max(0.0, brouillard.fin).toFloat() else 0f
        // La passe de couleur : la vue principale (avec ombres et brouillard), puis chaque vue de dessus dans sa case (I3).
        fun passeCouleur(vp: FloatArray, o: DoubleArray, principale: Boolean) {
            val prets = HashSet<Int>()
            var progActif = 0
            fun activerFormes(prog: Int, cache: HashMap<String, Int>) {
                if (progActif == prog) return
                progActif = prog
                GLES30.glUseProgram(prog)
                if (prets.add(prog)) {
                    GLES30.glUniformMatrix4fv(lieu(prog, cache, "uVueProjection"), 1, false, vp, 0)
                    GLES30.glUniform3f(lieu(prog, cache, "uCamera"), o[0].toFloat(), o[1].toFloat(), o[2].toFloat())
                    GLES30.glUniform3f(lieu(prog, cache, "uSoleilDirection"), dir[0].toFloat(), dir[1].toFloat(), dir[2].toFloat())
                    GLES30.glUniform3f(lieu(prog, cache, "uSoleil"), cs[0] * force, cs[1] * force, cs[2] * force)
                    GLES30.glUniform3f(lieu(prog, cache, "uAmbiante"), ca[0], ca[1], ca[2])
                    sondes?.lier { nom -> lieu(prog, cache, nom) }?.let { if (ambiante == null) GLES30.glUniform3f(lieu(prog, cache, "uAmbiante"), 0f, 0f, 0f) } // @indirecte
                    if (lieuxReflets) lierLieux(o) { nom -> lieu(prog, cache, nom) } // @reflets
                    GLES30.glUniform1i(lieu(prog, cache, "uNombreLumieres"), lumieres.size)
                    if (lumPos != null && lumCol != null) {
                        GLES30.glUniform4fv(lieu(prog, cache, "uLumieres"), lumieres.size, lumPos, 0)
                        GLES30.glUniform3fv(lieu(prog, cache, "uCouleursLumieres"), lumieres.size, lumCol, 0)
                    }
                    // @studio:debut
                    val locStudio = lieu(prog, cache, "uNombreStudio")
                    if (locStudio >= 0) {
                        GLES30.glUniform1i(locStudio, studioGl?.n ?: 0)
                        if (studioGl != null) {
                            GLES30.glUniform4fv(lieu(prog, cache, "uStudioPos"), studioGl.n, studioGl.pos, 0)
                            GLES30.glUniform4fv(lieu(prog, cache, "uStudioDir"), studioGl.n, studioGl.dir, 0)
                            GLES30.glUniform4fv(lieu(prog, cache, "uStudioCol"), studioGl.n, studioGl.col, 0)
                            GLES30.glUniform4fv(lieu(prog, cache, "uStudioU"), studioGl.n, studioGl.axeU, 0)
                            GLES30.glUniform4fv(lieu(prog, cache, "uStudioV"), studioGl.n, studioGl.axeV, 0)
                        }
                    }
                    // @studio:fin
                    GLES30.glUniform1i(lieu(prog, cache, "uOmbres"), 1)
                    GLES30.glUniform1i(lieu(prog, cache, "uOmbresActives"), if (cascades != null && principale) 1 else 0)
                    if (matOmbresPlat != null && cascades != null) {
                        GLES30.glUniformMatrix4fv(lieu(prog, cache, "uMatricesOmbres"), ${entierKt(CASCADES_OMBRES)}, false, matOmbresPlat, 0)
                        GLES30.glUniform4fv(lieu(prog, cache, "uCoupesOmbres"), 1, cascades.second, 0)
                    } else {
                        GLES30.glUniform4f(lieu(prog, cache, "uCoupesOmbres"), 0f, 0f, 0f, 0f)
                    }
                    GLES30.glUniform1i(lieu(prog, cache, "uReflets"), 2)
                    GLES30.glUniform1i(lieu(prog, cache, "uModeEnv"), if (pano != null) 2 else if (cielPhys != null) 1 else 0)
                    GLES30.glUniform3f(lieu(prog, cache, "uSoleilCiel"), soleilVers[0].toFloat(), soleilVers[1].toFloat(), soleilVers[2].toFloat())
                    GLES30.glUniform1f(lieu(prog, cache, "uNuagesCiel"), nuagesVal)
                    GLES30.glUniform2f(lieu(prog, cache, "uBrouillard"), if (principale) bDeb else 0f, if (principale) bFin else 0f)
                    GLES30.glUniform3f(lieu(prog, cache, "uBrouillardCouleur"), brouillardCol[0], brouillardCol[1], brouillardCol[2])
                    GLES30.glUniform1i(lieu(prog, cache, "uTexture"), 0)
                    GLES30.glUniform1i(lieu(prog, cache, "uRelief"), 3)
                    GLES30.glUniform1i(lieu(prog, cache, "uCarteRugosite"), 4)
                    GLES30.glUniform1i(lieu(prog, cache, "uTexturePente"), 5)
                    GLES30.glUniform1i(lieu(prog, cache, "uReliefPente"), 6)
                    GLES30.glUniform1i(lieu(prog, cache, "uCarteRugositePente"), 7)
                    // Les programmes « matière » (R1) : l'image de la lueur (unité 8) et l'occlusion cuite (unité 9).
                    if (cache === lieuxR1 || cache === lieuxPeauR1 || cache === lieuxInstR1) { // @!fines
                    if (cache === lieuxR1 || cache === lieuxPeauR1 || cache === lieuxInstR1 || cache === lieuxR1Fin || cache === lieuxPeauR1Fin || cache === lieuxInstR1Fin) { // @fines
                        GLES30.glUniform1i(lieu(prog, cache, "uTextureLueur"), 8)
                        GLES30.glUniform1i(lieu(prog, cache, "uOcclusion"), 9)
                    }
                }
            }
            var fondRefraction: CibleEau? = null // @fines // @eau
            fun lierMatiere(prog: Int, cache: HashMap<String, Int>, mt: Matiere3dHumalis) {
                // La réfraction (palier R4c) : la taille de la copie de la scène, son espace, et les axes de la caméra (tirés de la vue-projection). // @fines // @eau
                val fond = fondRefraction // @fines // @eau
                if (fond != null && mt.refringent) { val dx = sqrt(vp[0] * vp[0] + vp[4] * vp[4] + vp[8] * vp[8]); val hy = sqrt(vp[1] * vp[1] + vp[5] * vp[5] + vp[9] * vp[9]); floatArrayOf(fond.l.toFloat(), fond.h.toFloat(), if (fond.hd) 1f else 0f, 1f, vp[0] / dx, vp[4] / dx, vp[8] / dx, 0f, vp[1] / hy, vp[5] / hy, vp[9] / hy, 0f).copyInto(mt.valeurs, ${TAILLE_MATIERE * 4 + 16}); GLES30.glActiveTexture(GLES30.GL_TEXTURE7); GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, fond.couleur); GLES30.glUniform1i(lieu(prog, cache, "uFondRefraction"), 7); GLES30.glActiveTexture(GLES30.GL_TEXTURE0) } // @fines // @eau
                GLES30.glUniform4fv(lieu(prog, cache, "uMatiere"), ${TAILLE_MATIERE}, mt.valeurs, 0) // @!fines
                GLES30.glUniform4fv(lieu(prog, cache, "uMatiere"), mt.valeurs.size / 4, mt.valeurs, 0) // @fines
                GLES30.glActiveTexture(GLES30.GL_TEXTURE8)
                GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, mt.lueur ?: blanc)
                GLES30.glActiveTexture(GLES30.GL_TEXTURE9)
                GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, mt.occlusion ?: blanc)
                GLES30.glActiveTexture(GLES30.GL_TEXTURE0)
            }
            // Les transparents de cette passe (palier R1) : dessinés après les opaques, triés ; vide sans transparence.
            class Transparent(val distance: Double, val doubleFace: Boolean, val dessiner: () -> Unit) // @!fines
            class Transparent(val distance: Double, val doubleFace: Boolean, val dessiner: () -> Unit, val rf: Boolean = false) // @fines
            val transparents = ArrayList<Transparent>()
            fun distanceA(p: DoubleArray) = sqrt((p[0] - o[0]) * (p[0] - o[0]) + (p[1] - o[1]) * (p[1] - o[1]) + (p[2] - o[2]) * (p[2] - o[2]))
            class PenteReglage(val couleur: FloatArray, val metal: Double, val rugosite: Double, val tex: Int?, val relief: Int?, val carteRug: Int?, val repetition: Double)
            fun tracer(
                prog: Int, cache: HashMap<String, Int>, g: IntArray, modele: FloatArray,
                couleur: FloatArray, metal: Double, rugosite: Double, tex: Int?, recoitOmbre: Boolean,
                relief: Int? = null, carteRug: Int? = null, repetition: Double = 1.0, pente: PenteReglage? = null, mt: Matiere3dHumalis? = null,
            ) {
                activerFormes(prog, cache)
                if (mt != null) lierMatiere(prog, cache, mt)
                GLES30.glUniformMatrix4fv(lieu(prog, cache, "uModele"), 1, false, modele, 0)
                GLES30.glUniformMatrix3fv(lieu(prog, cache, "uNormales"), 1, false, normalesDe(modele), 0)
                GLES30.glUniform4f(lieu(prog, cache, "uCouleur"), couleur[0], couleur[1], couleur[2], 1f)
                GLES30.glUniform1f(lieu(prog, cache, "uMetal"), max(0.0, min(1.0, metal)).toFloat())
                GLES30.glUniform1f(lieu(prog, cache, "uRugosite"), max(0.0, min(1.0, rugosite)).toFloat())
                GLES30.glUniform1f(lieu(prog, cache, "uRecoitOmbre"), if (recoitOmbre) 1f else 0f)
                GLES30.glUniform1f(lieu(prog, cache, "uRepetition"), max(0.0001, repetition).toFloat())
                GLES30.glUniform1f(lieu(prog, cache, "uReliefActif"), if (relief != null) 1f else 0f)
                GLES30.glUniform1i(lieu(prog, cache, "uPenteActive"), if (pente != null) 1 else 0)
                if (pente != null) {
                    GLES30.glUniform4f(lieu(prog, cache, "uCouleurPente"), pente.couleur[0], pente.couleur[1], pente.couleur[2], 1f)
                    GLES30.glUniform1f(lieu(prog, cache, "uMetalPente"), max(0.0, min(1.0, pente.metal)).toFloat())
                    GLES30.glUniform1f(lieu(prog, cache, "uRugositePente"), max(0.0, min(1.0, pente.rugosite)).toFloat())
                    GLES30.glUniform1f(lieu(prog, cache, "uRepetitionPente"), max(0.0001, pente.repetition).toFloat())
                    GLES30.glUniform1f(lieu(prog, cache, "uReliefPenteActif"), if (pente.relief != null) 1f else 0f)
                } else {
                    GLES30.glUniform4f(lieu(prog, cache, "uCouleurPente"), 1f, 1f, 1f, 1f)
                    GLES30.glUniform1f(lieu(prog, cache, "uMetalPente"), 0f)
                    GLES30.glUniform1f(lieu(prog, cache, "uRugositePente"), 0.5f)
                    GLES30.glUniform1f(lieu(prog, cache, "uRepetitionPente"), 1f)
                    GLES30.glUniform1f(lieu(prog, cache, "uReliefPenteActif"), 0f)
                }
                GLES30.glActiveTexture(GLES30.GL_TEXTURE0)
                GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, tex ?: blanc)
                GLES30.glActiveTexture(GLES30.GL_TEXTURE3)
                GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, relief ?: normaleNeutre)
                GLES30.glActiveTexture(GLES30.GL_TEXTURE4)
                GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, carteRug ?: blanc)
                GLES30.glActiveTexture(GLES30.GL_TEXTURE5)
                GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, pente?.tex ?: blanc)
                GLES30.glActiveTexture(GLES30.GL_TEXTURE6)
                GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, pente?.relief ?: normaleNeutre)
                GLES30.glActiveTexture(GLES30.GL_TEXTURE7)
                GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, pente?.carteRug ?: blanc)
                val fondT = fondRefraction; if (fondT != null && mt != null && mt.refringent) GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, fondT.couleur) // @fines // @eau
                GLES30.glActiveTexture(GLES30.GL_TEXTURE0)
                GLES30.glBindVertexArray(g[0])
                GLES30.glDrawElements(GLES30.GL_TRIANGLES, g[1], GLES30.GL_UNSIGNED_INT, 0)
                appelsMesures++; trianglesMesures += g[1] / 3 // @mesures
            }
            fun texAsset(nom: String?, defaut: Int = blanc, zone: String = "__global__"): Int? = nom?.let { texture(it, { Appli.contexte.assets.open(it).use { s -> s.readBytes() } }, defaut, zone) }
            liste.forEachIndexed { idx, f ->
                val zProp = f.proprietaireZone
                val position = floatArrayOf(f.x.toFloat(), f.y.toFloat(), f.z.toFloat())
                // Un corps qui bouge (niveau 4) se dessine tourné comme lui.
                val rotation = f.q ?: quaternion(f.rx, f.ry, f.rz)
                val e = f.e.toFloat()
                val g = geometries[f.genre]
                if (g != null) {
                    val taille = if (f.genre == "sphere") floatArrayOf(f.r.toFloat(), f.r.toFloat(), f.r.toFloat()) else floatArrayOf(f.l.toFloat(), if (f.genre == "plan") 1f else f.h.toFloat(), f.p.toFloat())
                    val mat = f.materiau?.let { mats[it] }
                    val tex = texAsset(mat?.texture, blanc, zProp)
                    val relief = texAsset(mat?.relief, normaleNeutre, zProp)
                    val carteRug = texAsset(mat?.carteRugosite, blanc, zProp)
                    val rugVal = mat?.rugosite ?: if (mat?.carteRugosite != null) 1.0 else 0.5
                    val couleur = lineaire(mat?.couleur ?: f.couleur, floatArrayOf(0.8f, 0.8f, 0.8f))
                    val mt = matiereMain(mat, couleur, zProp)
                    val placement = depuisTRS(position, rotation, FloatArray(3) { taille[it] * e })
                    val gm = if (mt != null) geometrieR1(f.genre) ?: g else g
                    val dessiner = { if (mt != null) tracer(formesR1, lieuxR1, gm, placement, couleur, mat?.metal ?: 0.0, rugVal, tex, !f.sansOmbre, relief, carteRug, mat?.repetition ?: 1.0, null, mt) else tracer(formes, lieux, gm, placement, couleur, mat?.metal ?: 0.0, rugVal, tex, !f.sansOmbre, relief, carteRug, mat?.repetition ?: 1.0) } // @!fines
                    val dessiner = { if (mt != null) tracer(if (mt.fine) formesR1Fin else formesR1, if (mt.fine) lieuxR1Fin else lieuxR1, gm, placement, couleur, mat?.metal ?: 0.0, rugVal, tex, !f.sansOmbre, relief, carteRug, mat?.repetition ?: 1.0, null, mt) else tracer(formes, lieux, gm, placement, couleur, mat?.metal ?: 0.0, rugVal, tex, !f.sansOmbre, relief, carteRug, mat?.repetition ?: 1.0) } // @fines
                    if (mt?.mode == 2) transparents.add(Transparent(distanceA(doubleArrayOf(f.x, f.y, f.z)), true, dessiner)) else dessiner() // @!fines
                    if (mt?.mode == 2) transparents.add(Transparent(distanceA(doubleArrayOf(f.x, f.y, f.z)), true, dessiner, mt.refringent)) else dessiner() // @fines
                } else if ((f.genre == "mod" || f.genre == "veh") && f.modele != null) {
                    val info = posesParForme[idx] ?: return@forEachIndexed
                    val (nom, modele, mondes) = info
                    acquerirRessourceGl(zProp, "modele", nom)
                    val racine = depuisTRS(position, rotation, floatArrayOf(e, e, e))
                    modele.noeuds.forEachIndexed { i, noeud ->
                        val maillage = noeud.maillage ?: return@forEachIndexed
                        modele.primitives.getOrNull(maillage)?.forEachIndexed { k, p ->
                            val peau = noeud.peau
                            val estPeau = peau != null && p.J != null && p.W != null
                            val mt = matiereModele(modele, nom, p.materiau, zProp)
                            val uv = if (mt != null) uv4De(p.U, p.U2) else p.U
                            val cle = "$nom#$maillage#$k" + (if (estPeau) "#peau" else "") + (if (mt != null) "#r1" else "")
                            val t = tampons.getOrPut(cle) { if (estPeau) tampon(p.P, p.N, uv, p.I, p.J, p.W) else tampon(p.P, p.N, uv, p.I) }
                            acquerirRessourceGl(zProp, "tampon", cle)
                            val mat = modele.materiaux.getOrNull(p.materiau)
                            val c = mat?.couleur ?: floatArrayOf(0.8f, 0.8f, 0.8f, 1f)
                            val tex = mat?.texture?.let { idxIm -> texture("$nom#image$idxIm", { modele.images.getOrNull(idxIm) }, blanc, zProp) }
                            val relief = mat?.relief?.let { idxIm -> texture("$nom#relief$idxIm", { modele.images.getOrNull(idxIm) }, normaleNeutre, zProp) }
                            val carteRug = mat?.carteRugosite?.let { idxIm -> texture("$nom#rug$idxIm", { modele.images.getOrNull(idxIm) }, blanc, zProp) }
                            val placement = if (estPeau) racine else multiplier(racine, mondes[i])
                            val osPose = if (estPeau) mondes else null
                            val dessiner = {
                                if (osPose != null) envoyerOs(modele, peau!!, osPose)
                                val prog = if (estPeau) (if (mt != null) formesPeauR1 else formesPeau) else (if (mt != null) formesR1 else formes) // @!vent // @!fines
                                val prog = if (estPeau) (if (mt != null) (if (mt.fine) formesPeauR1Fin else formesPeauR1) else formesPeau) else (if (mt != null) (if (mt.fine) formesR1Fin else formesR1) else formes) // @!vent // @fines
                                val prog = ventSi(f, if (estPeau) 0 else 1, if (estPeau) (if (mt != null) formesPeauR1 else formesPeau) else (if (mt != null) formesR1 else formes)) // @vent // @!fines
                                val prog = ventSi(f, if (estPeau) 0 else 1, if (estPeau) (if (mt != null) (if (mt.fine) formesPeauR1Fin else formesPeauR1) else formesPeau) else (if (mt != null) (if (mt.fine) formesR1Fin else formesR1) else formes)) // @vent // @fines
                                val cache = if (estPeau) (if (mt != null) lieuxPeauR1 else lieuxPeau) else (if (mt != null) lieuxR1 else lieux) // @!vent // @!fines
                                val cache = if (estPeau) (if (mt != null) (if (mt.fine) lieuxPeauR1Fin else lieuxPeauR1) else lieuxPeau) else (if (mt != null) (if (mt.fine) lieuxR1Fin else lieuxR1) else lieux) // @!vent // @fines
                                val cache = lieuxSelon(prog, if (estPeau) (if (mt != null) lieuxPeauR1 else lieuxPeau) else (if (mt != null) lieuxR1 else lieux)) // @vent // @!fines
                                val cache = lieuxSelon(prog, if (estPeau) (if (mt != null) (if (mt.fine) lieuxPeauR1Fin else lieuxPeauR1) else lieuxPeau) else (if (mt != null) (if (mt.fine) lieuxR1Fin else lieuxR1) else lieux)) // @vent // @fines
                                if (prog in programmesVent) { GLES30.glUseProgram(prog); poserVent({ lieu(prog, cache, it) }, modele, p, position, e); lierPlie(t, p) } // @vent
                                tracer(prog, cache, t, placement, c, (mat?.metal ?: 0f).toDouble(), (mat?.rugosite ?: 0.5f).toDouble(), tex, !f.sansOmbre, relief, carteRug, 1.0, null, mt)
                            }
                            if (mt?.mode == 2) transparents.add(Transparent(distanceA(centrePlace(placement, p.P)), mt!!.doubleFace, dessiner)) else dessiner() // @!fines
                            if (mt?.mode == 2) transparents.add(Transparent(distanceA(centrePlace(placement, p.P)), mt!!.doubleFace, dessiner, mt.refringent)) else dessiner() // @fines
                        }
                    }
                } else if (f.genre == "mods") {
                    val info = lotsParForme[idx] ?: return@forEachIndexed
                    fun tracerLot(mod: Modele3dHumalis?, nomMod: String?, mondes: Array<FloatArray>?, gpu: TamponGpuInstancesGl) {
                        if (mod == null || nomMod == null || mondes == null || gpu.vbo == 0 || gpu.nb <= 0) return
                        mod.noeuds.forEachIndexed { i, noeud ->
                            val maillage = noeud.maillage ?: return@forEachIndexed
                            mod.primitives.getOrNull(maillage)?.forEachIndexed { k, p ->
                                val mt = matiereModele(mod, nomMod, p.materiau, zProp)
                                val progI = if (mt != null) formesInstR1 else formesInst // @!vent // @!fines
                                val progI = if (mt != null) (if (mt.fine) formesInstR1Fin else formesInstR1) else formesInst // @!vent // @fines
                                val progI = ventSi(f, 1, if (mt != null) formesInstR1 else formesInst) // @vent // @!fines
                                val progI = ventSi(f, 1, if (mt != null) (if (mt.fine) formesInstR1Fin else formesInstR1) else formesInst) // @vent // @fines
                                val cacheI = if (mt != null) lieuxInstR1 else lieuxInst // @!vent // @!fines
                                val cacheI = if (mt != null) (if (mt.fine) lieuxInstR1Fin else lieuxInstR1) else lieuxInst // @!vent // @fines
                                val cacheI = lieuxSelon(progI, if (mt != null) lieuxInstR1 else lieuxInst) // @vent // @!fines
                                val cacheI = lieuxSelon(progI, if (mt != null) (if (mt.fine) lieuxInstR1Fin else lieuxInstR1) else lieuxInst) // @vent // @fines
                                val cle = "$nomMod#$maillage#$k#inst" + (if (mt != null) "#r1" else "")
                                val t = tampons.getOrPut(cle) { tampon(p.P, p.N, if (mt != null) uv4De(p.U, p.U2) else p.U, p.I) }
                                acquerirRessourceGl(zProp, "tampon", cle)
                                acquerirRessourceGl(zProp, "modele", nomMod)
                                val mat = mod.materiaux.getOrNull(p.materiau)
                                val c = mat?.couleur ?: floatArrayOf(0.8f, 0.8f, 0.8f, 1f)
                                val tex = mat?.texture?.let { idxIm -> texture("$nomMod#image$idxIm", { mod.images.getOrNull(idxIm) }, blanc, zProp) }
                                val relief = mat?.relief?.let { idxIm -> texture("$nomMod#relief$idxIm", { mod.images.getOrNull(idxIm) }, normaleNeutre, zProp) }
                                val carteRug = mat?.carteRugosite?.let { idxIm -> texture("$nomMod#rug$idxIm", { mod.images.getOrNull(idxIm) }, blanc, zProp) }
                                val monde = mondes[i]
                                val nb = gpu.nb
                                val vbo = gpu.vbo
                                val dessiner = {
                                    activerFormes(progI, cacheI)
                                    if (progI in programmesVent) { poserVent({ lieu(progI, cacheI, it) }, mod, p, null, 1f); lierPlie(t, p) } // @vent
                                    GLES30.glUniformMatrix4fv(lieu(progI, cacheI, "uModele"), 1, false, monde, 0)
                                    GLES30.glUniformMatrix3fv(lieu(progI, cacheI, "uNormales"), 1, false, normalesDe(monde), 0)
                                    GLES30.glUniform4f(lieu(progI, cacheI, "uCouleur"), c[0], c[1], c[2], 1f)
                                    GLES30.glUniform1f(lieu(progI, cacheI, "uMetal"), max(0.0, min(1.0, (mat?.metal ?: 0f).toDouble())).toFloat())
                                    GLES30.glUniform1f(lieu(progI, cacheI, "uRugosite"), max(0.0, min(1.0, (mat?.rugosite ?: 0.5f).toDouble())).toFloat())
                                    GLES30.glUniform1f(lieu(progI, cacheI, "uRecoitOmbre"), if (!f.sansOmbre) 1f else 0f)
                                    GLES30.glUniform1f(lieu(progI, cacheI, "uRepetition"), 1f)
                                    GLES30.glUniform1f(lieu(progI, cacheI, "uReliefActif"), if (relief != null) 1f else 0f)
                                    GLES30.glUniform1i(lieu(progI, cacheI, "uPenteActive"), 0)
                                    GLES30.glActiveTexture(GLES30.GL_TEXTURE0); GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, tex ?: blanc)
                                    GLES30.glActiveTexture(GLES30.GL_TEXTURE3); GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, relief ?: normaleNeutre)
                                    GLES30.glActiveTexture(GLES30.GL_TEXTURE4); GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, carteRug ?: blanc)
                                    GLES30.glActiveTexture(GLES30.GL_TEXTURE0)
                                    if (mt != null) lierMatiere(progI, cacheI, mt)
                                    lierVboInstances(t[0], vbo)
                                    GLES30.glDrawElementsInstanced(GLES30.GL_TRIANGLES, t[1], GLES30.GL_UNSIGNED_INT, 0, nb)
                                    appelsMesures++; trianglesMesures += (t[1] / 3) * nb // @mesures
                                }
                                // Un lot transparent est trié d'un bloc, à la place de sa forme.
                                if (mt?.mode == 2) transparents.add(Transparent(distanceA(doubleArrayOf(f.x, f.y, f.z)), mt!!.doubleFace, dessiner)) else dessiner() // @!fines
                                if (mt?.mode == 2) transparents.add(Transparent(distanceA(doubleArrayOf(f.x, f.y, f.z)), mt!!.doubleFace, dessiner, mt.refringent)) else dessiner() // @fines
                            }
                        }
                    }
                    tracerLot(info.modP, info.nomP, info.mondesP, info.lot.gpuP)
                    tracerLot(info.modL, info.nomL, info.mondesL, info.lot.gpuL)
                } else if (f.genre == "terrain" && f.terrain != null) {
                    val tuiles = tuilesTerrain(f.terrain, f.l, f.p, f.h, zProp) ?: return@forEachIndexed
                    val mat = f.materiau?.let { mats[it] }
                    val tex = texAsset(mat?.texture)
                    val relief = texAsset(mat?.relief, normaleNeutre)
                    val carteRug = texAsset(mat?.carteRugosite)
                    val rugVal = mat?.rugosite ?: if (mat?.carteRugosite != null) 1.0 else 0.5
                    val matP = f.materiauPente?.let { mats[it] }
                    val pente = if (matP != null) {
                        val rugP = matP.rugosite ?: if (matP.carteRugosite != null) 1.0 else 0.5
                        PenteReglage(lineaire(matP.couleur, floatArrayOf(0.8f, 0.8f, 0.8f)), matP.metal, rugP, texAsset(matP.texture), texAsset(matP.relief, normaleNeutre), texAsset(matP.carteRugosite), matP.repetition)
                    } else null
                    val matT = depuisTRS(position, floatArrayOf(0f, 0f, 0f, 1f), floatArrayOf(1f, 1f, 1f))
                    val colBase = lineaire(mat?.couleur ?: f.couleur, floatArrayOf(0.8f, 0.8f, 0.8f))
                    val distMax = max(f.l, f.p)
                    GLES30.glEnable(GLES30.GL_CULL_FACE)
                    GLES30.glCullFace(GLES30.GL_BACK)
                    for (tuile in tuiles) {
                        val d = sqrt((f.x + tuile.cx - o[0]) * (f.x + tuile.cx - o[0]) + (f.y + tuile.cy - o[1]) * (f.y + tuile.cy - o[1]) + (f.z + tuile.cz - o[2]) * (f.z + tuile.cz - o[2]))
                        // La vue de dessus prend le niveau de détail le plus grossier.
                        val lod = if (!principale || d > distMax * 0.7) tuile.niveaux.size - 1 else if (d > distMax * 0.35) min(1, tuile.niveaux.size - 1) else 0
                        val nv = tuile.niveaux[lod]
                        tracer(formes, lieux, nv, matT, colBase, mat?.metal ?: 0.0, rugVal, tex, !f.sansOmbre, relief, carteRug, mat?.repetition ?: 1.0, pente)
                    }
                    GLES30.glDisable(GLES30.GL_CULL_FACE)
                }
            }
            GLES30.glBindVertexArray(0)
            // Les dessins écrits à la main : après les formes, dans la même passe.
            val rangs = HashMap<String, Int>()
            for (f in liste) {
                if (f.genre != "natif" || f.natif == null) continue
                val rang = rangs[f.natif] ?: 0
                rangs[f.natif] = rang + 1
                val cle = "${"$"}{f.natif}#$rang"
                if (!dessins.containsKey(cle)) dessins[cle] = DessinsHumalis.creer(f.natif)
                val d = dessins[cle] ?: continue
                val e = f.e.toFloat()
                d.dessiner(Contexte3dHumalis(vp, depuisTRS(floatArrayOf(f.x.toFloat(), f.y.toFloat(), f.z.toFloat()), quaternion(f.rx, f.ry, f.rz), floatArrayOf(e, e, e)), floatArrayOf(o[0].toFloat(), o[1].toFloat(), o[2].toFloat()), temps.toDouble(), f.reglages)) // @!realiste
                d.dessiner(Contexte3dHumalis(vp, depuisTRS(floatArrayOf(f.x.toFloat(), f.y.toFloat(), f.z.toFloat()), quaternion(f.rx, f.ry, f.rz), floatArrayOf(e, e, e)), floatArrayOf(o[0].toFloat(), o[1].toFloat(), o[2].toFloat()), temps.toDouble(), f.reglages, hd)) // @realiste
            }
            val tEau = if (mesurerR3 && principale && eaux.isNotEmpty()) attendreR3() else 0L // @r3mesures // @eau
            if (principale && eaux.isNotEmpty()) { dessinerEaux(eaux, vp, o, temps, hd, dir, floatArrayOf(cs[0] * force, cs[1] * force, cs[2] * force), ca, if (pano != null) 2 else if (cielPhys != null) 1 else 0, soleilVers, nuagesVal, bDeb, bFin, brouillardCol); progActif = 0 } // @eau // @realiste
            if (principale && eaux.isNotEmpty()) { dessinerEaux(eaux, vp, o, temps, false, dir, floatArrayOf(cs[0] * force, cs[1] * force, cs[2] * force), ca, if (pano != null) 2 else if (cielPhys != null) 1 else 0, soleilVers, nuagesVal, bDeb, bFin, brouillardCol); progActif = 0 } // @eau // @!realiste
            if (tEau != 0L) noterR3("eau", tEau) // @r3mesures // @eau
            // Les transparents (palier R1) : après les opaques et les dessins écrits à la main, du plus loin au plus
            // proche, mélangés, sans écrire la profondeur ; une face double dessine son dos avant sa face.
            if (transparents.isNotEmpty()) {
                transparents.sortByDescending { it.distance }
                // La réfraction (palier R4c) : la scène opaque est recopiée une fois, avant les verres qui la lisent. // @fines // @eau
                if (transparents.any { it.rf }) refractionVue = true // @fines // @eau
                if (principale && transparents.any { it.rf }) fondRefraction = copierFondRefraction() // @fines // @eau
                progActif = 0
                GLES30.glEnable(GLES30.GL_DEPTH_TEST)
                GLES30.glEnable(GLES30.GL_BLEND)
                GLES30.glBlendFuncSeparate(GLES30.GL_SRC_ALPHA, GLES30.GL_ONE_MINUS_SRC_ALPHA, GLES30.GL_ONE, GLES30.GL_ONE_MINUS_SRC_ALPHA)
                GLES30.glDepthMask(false)
                GLES30.glEnable(GLES30.GL_CULL_FACE)
                for (t in transparents) {
                    if (t.doubleFace) {
                        GLES30.glCullFace(GLES30.GL_FRONT)
                        t.dessiner()
                    }
                    GLES30.glCullFace(GLES30.GL_BACK)
                    t.dessiner()
                }
                GLES30.glDisable(GLES30.GL_CULL_FACE)
                GLES30.glDepthMask(true)
                GLES30.glDisable(GLES30.GL_BLEND)
                GLES30.glBindVertexArray(0)
            }
        }
        // @reflets:debut
        // Les lieux de reflets (palier R3) : capturés au début, après l'arrivée des modèles, et quand l'heure change.
        if (lieuxReflets) {
            val heureCiel = cielForme?.heure ?: 12.0
            fun cielLieu(invVpFace: FloatArray, oeilFace: DoubleArray) {
                if (pano == null && cielPhys == null && !ciel) return
                GLES30.glDisable(GLES30.GL_DEPTH_TEST)
                GLES30.glUseProgram(cielProg)
                GLES30.glUniform1i(GLES30.glGetUniformLocation(cielProg, "uModeCiel"), if (pano != null) 2 else if (cielPhys != null) 1 else 0)
                GLES30.glUniform3f(GLES30.glGetUniformLocation(cielProg, "uHaut"), ${CIEL.haut.map(floatKt).join(', ')})
                GLES30.glUniform3f(GLES30.glGetUniformLocation(cielProg, "uBas"), ${CIEL.bas.map(floatKt).join(', ')})
                GLES30.glUniformMatrix4fv(GLES30.glGetUniformLocation(cielProg, "uInvVueProj"), 1, false, invVpFace, 0)
                GLES30.glUniform3f(GLES30.glGetUniformLocation(cielProg, "uCameraCiel"), oeilFace[0].toFloat(), oeilFace[1].toFloat(), oeilFace[2].toFloat())
                GLES30.glUniform3f(GLES30.glGetUniformLocation(cielProg, "uSoleilCiel"), soleilVers[0].toFloat(), soleilVers[1].toFloat(), soleilVers[2].toFloat())
                GLES30.glUniform1f(GLES30.glGetUniformLocation(cielProg, "uNuages"), nuagesVal)
                GLES30.glActiveTexture(GLES30.GL_TEXTURE2)
                GLES30.glBindTexture(GLES30.GL_TEXTURE_CUBE_MAP, pano?.fond ?: cubeVide)
                GLES30.glUniform1i(GLES30.glGetUniformLocation(cielProg, "uCielCube"), 2)
                GLES30.glBindVertexArray(0)
                GLES30.glDrawArrays(GLES30.GL_TRIANGLES, 0, 3)
                GLES30.glEnable(GLES30.GL_DEPTH_TEST)
            }
            if (capturerLieux(liste.filter { it.genre == "reflets" }, heureCiel, hd, ::cielLieu) { vpFace, oeilFace -> passeCouleur(vpFace, oeilFace, false) }) { // @realiste
            if (capturerLieux(liste.filter { it.genre == "reflets" }, heureCiel, false, ::cielLieu) { vpFace, oeilFace -> passeCouleur(vpFace, oeilFace, false) }) { // @!realiste
                if (mesurer) noterR3("capture", debutCaptureR3, false) // @r3mesures
                GLES30.glActiveTexture(GLES30.GL_TEXTURE2)
                GLES30.glBindTexture(GLES30.GL_TEXTURE_CUBE_MAP, pano?.reflets ?: cubeVide)
                GLES30.glActiveTexture(GLES30.GL_TEXTURE0)
            }
        }
        // @reflets:fin
        passeCouleur(vp, o, true) // @!realiste
        passeCouleur(chaineImage?.decaler(vp) ?: vp, o, true) // @realiste
        val tRayons = if (mesurerR3 && rayonsBrouillard) attendreR3() else 0L // @r3mesures // @rayons
        if (rayonsBrouillard) dessinerRayons(invVp, o, dir, floatArrayOf(cs[0] * force, cs[1] * force, cs[2] * force), brouillard?.debut ?: 0.0, brouillard?.fin ?: 0.0, matOmbresPlat!!, cascades!!.second, hd) // @rayons // @realiste
        if (rayonsBrouillard) dessinerRayons(invVp, o, dir, floatArrayOf(cs[0] * force, cs[1] * force, cs[2] * force), brouillard?.debut ?: 0.0, brouillard?.fin ?: 0.0, matOmbresPlat!!, cascades!!.second, false) // @rayons // @!realiste
        if (tRayons != 0L) noterR3("rayons", tRayons) // @r3mesures // @rayons
        if (cibleScene != null) presenterCibleEau(cibleScene) // @eau
        // @realiste:debut
        // Les passes d'image, jusqu'à l'écran : la mise au point suit sa fiche (ou sa distance) à chaque image.
        if (chaineImage != null) {
            val map = liste.firstOrNull { it.genre == "map" }
            val miseAuPoint = map?.let { m ->
                val b = boite3d(m.suivi)
                val nette = if (b != null) sqrt((b.c[0] - o[0]) * (b.c[0] - o[0]) + (b.c[1] - o[1]) * (b.c[1] - o[1]) + (b.c[2] - o[2]) * (b.c[2] - o[2])) else max(0.05, m.d)
                doubleArrayOf(nette, max(0.0, min(1.0, m.flou ?: ${FLOU_DEFAUT}))) // @!cinema
                val ouvCam = liste.lastOrNull { it.genre == "vue" || it.genre == "suit" }?.ouverture // @cinema
                doubleArrayOf(nette, max(0.0, min(1.0, m.flou ?: (if (ouvCam != null) 1.4 / max(1.0, min(22.0, ouvCam)) else ${FLOU_DEFAUT})))) // @cinema
            }
            val proj = perspective(champ, largeur / hauteur, 0.1, 1000.0)
            val invProj = inverser(proj).let { d -> FloatArray(16) { d[it].toFloat() } }
            chaineImage.terminer(vp, invVp, proj, invProj, miseAuPoint, surfL, surfH, idScene)
        }
        // @realiste:fin
        // Les vues de dessus (« par-dessus la scene », I3) : chacune dans sa texture basse résolution, redessinée à chaque
        // image, ou une image sur deux si la scène est lourde (RythmeVueDessusHumalis), puis recopiée dans sa case
        // (glViewport, glScissor), sans ombres ni ciel ni brouillard.
        val instant = System.nanoTime()
        val redessiner = rythmeDessus.avancer(if (derniereImageDessus < 0) 1000.0 / 60.0 else (instant - derniereImageDessus) / 1_000_000.0)
        derniereImageDessus = instant
        val vuesListe = liste.filter { it.genre == "dessus" }
        if (vuesListe.isNotEmpty()) {
            var etendue: DoubleArray? = null
            for (f in vuesListe) {
                val n = CasesVueDessusHumalis.cadreGl(idScene, f.k) ?: continue
                val x = (n[0] * surfL).roundToInt().coerceIn(0, surfL - 1)
                val haut = (n[1] * surfH).roundToInt().coerceIn(0, surfH - 1)
                val l = (n[2] * surfL).roundToInt().coerceIn(1, surfL - x)
                val h = (n[3] * surfH).roundToInt().coerceIn(1, surfH - haut)
                val y = surfH - haut - h
                val (tl, th) = tailleTextureVueDessus(l.toDouble(), h.toDouble()).let { it[0] to it[1] }
                var v = vuesDessusGl[f.k]
                if (v == null || v[3] != tl || v[4] != th) {
                    if (v != null) libererVueDessus(v)
                    v = creerVueDessus(tl, th)
                    vuesDessusGl[f.k] = v
                    if (hd) { GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, v[1]); GLES30.glTexImage2D(GLES30.GL_TEXTURE_2D, 0, GLES30.GL_RGBA16F, tl, th, 0, GLES30.GL_RGBA, GLES30.GL_HALF_FLOAT, null) } // @realiste
                }
                if (redessiner || v[5] == 0) {
                    val suivie = boite3d(f.suivi)
                    val hauteurEcrite = f.hauteurVue?.let { max(0.5, it) }
                    if (suivie == null || hauteurEcrite == null) etendue = etendue ?: VueDessusHumalis.etendue(boitesEtendue(liste))
                    val centre = suivie?.c ?: doubleArrayOf(etendue!![0], 0.0, etendue[1])
                    val hv = hauteurEcrite ?: VueDessusHumalis.hauteur(etendue!![2])
                    val oeil = doubleArrayOf(centre[0], centre[1] + hv, centre[2])
                    val vp2 = multiplier(perspective(VueDessusHumalis.CHAMP.toDouble(), tl.toDouble() / th, VueDessusHumalis.PROCHE.toDouble(), hv + VueDessusHumalis.LOIN), VueDessusHumalis.vue(oeil[0].toFloat(), oeil[1].toFloat(), oeil[2].toFloat()))
                    GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, v[0])
                    GLES30.glViewport(0, 0, tl, th)
                    val fondCase = fondRVB?.let { floatArrayOf(it.red, it.green, it.blue) } ?: VueDessusHumalis.FOND // @!realiste
                    val fondEcrit = fondRVB?.let { floatArrayOf(it.red, it.green, it.blue) } ?: VueDessusHumalis.FOND // @realiste
                    // Une vue de dessus en haute dynamique : le fond que Reinhard puis le gamma ramènent à la couleur écrite. // @realiste
                    val fondCase = if (!hd) fondEcrit else FloatArray(3) { k -> val lin = min(0.95, Math.pow(fondEcrit[k].toDouble(), 2.2)); (lin / (1 - lin)).toFloat() } // @realiste
                    GLES30.glClearColor(fondCase[0], fondCase[1], fondCase[2], 1f)
                    GLES30.glClear(GLES30.GL_COLOR_BUFFER_BIT or GLES30.GL_DEPTH_BUFFER_BIT)
                    GLES30.glEnable(GLES30.GL_DEPTH_TEST)
                    GLES30.glDisable(GLES30.GL_CULL_FACE)
                    passeCouleur(vp2, oeil, false)
                    GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, 0)
                    v[5] = 1
                }
                // La recopie, à chaque image : la texture étirée dans la case.
                GLES30.glViewport(x, y, l, h)
                GLES30.glEnable(GLES30.GL_SCISSOR_TEST)
                GLES30.glScissor(x, y, l, h)
                GLES30.glDisable(GLES30.GL_DEPTH_TEST)
                GLES30.glUseProgram(copieProg)
                GLES30.glActiveTexture(GLES30.GL_TEXTURE0)
                GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, v[1])
                GLES30.glUniform1i(GLES30.glGetUniformLocation(copieProg, "uImage"), 0)
                GLES30.glBindVertexArray(0)
                GLES30.glDrawArrays(GLES30.GL_TRIANGLES, 0, 3)
            appelsMesures++; trianglesMesures += 1 // @mesures
                GLES30.glEnable(GLES30.GL_DEPTH_TEST)
                GLES30.glDisable(GLES30.GL_SCISSOR_TEST)
            }
            GLES30.glViewport(0, 0, surfL, surfH)
        }
        // @mesures:debut
        if (mesurer) {
            if (monde != null) MesuresHumalis.definirCorpsActifs(liste.count { it.ph == 1 })
            MesuresHumalis.enregistrerImage(idScene, (System.nanoTime() - tDessin) / 1_000_000.0, appelsMesures, trianglesMesures, texturesOctets)
        }
        // @mesures:fin
        if (mesurerR3 && dureesR3.isNotEmpty()) MesuresHumalis.noterR3(idScene, texteR3()) // @r3mesures
    }

    /** La texture d'une vue de dessus et son framebuffer : [fbo, texture, profondeur, largeur, hauteur, prête]. */
    private fun creerVueDessus(tl: Int, th: Int): IntArray {
        val ids = IntArray(1)
        GLES30.glGenTextures(1, ids, 0)
        val tex = ids[0]
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, tex)
        GLES30.glTexImage2D(GLES30.GL_TEXTURE_2D, 0, GLES30.GL_RGBA8, tl, th, 0, GLES30.GL_RGBA, GLES30.GL_UNSIGNED_BYTE, null)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_LINEAR)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MAG_FILTER, GLES30.GL_LINEAR)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_S, GLES30.GL_CLAMP_TO_EDGE)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_T, GLES30.GL_CLAMP_TO_EDGE)
        GLES30.glGenRenderbuffers(1, ids, 0)
        val prof = ids[0]
        GLES30.glBindRenderbuffer(GLES30.GL_RENDERBUFFER, prof)
        GLES30.glRenderbufferStorage(GLES30.GL_RENDERBUFFER, GLES30.GL_DEPTH_COMPONENT24, tl, th)
        GLES30.glGenFramebuffers(1, ids, 0)
        val fbo = ids[0]
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fbo)
        GLES30.glFramebufferTexture2D(GLES30.GL_FRAMEBUFFER, GLES30.GL_COLOR_ATTACHMENT0, GLES30.GL_TEXTURE_2D, tex, 0)
        GLES30.glFramebufferRenderbuffer(GLES30.GL_FRAMEBUFFER, GLES30.GL_DEPTH_ATTACHMENT, GLES30.GL_RENDERBUFFER, prof)
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, 0)
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, 0)
        return intArrayOf(fbo, tex, prof, tl, th, 0)
    }

    private fun libererVueDessus(v: IntArray) {
        GLES30.glDeleteFramebuffers(1, intArrayOf(v[0]), 0)
        GLES30.glDeleteTextures(1, intArrayOf(v[1]), 0)
        GLES30.glDeleteRenderbuffers(1, intArrayOf(v[2]), 0)
    }

    /** Les boîtes posées qui font l'étendue de la scène (la vue de dessus sans « qui suit » ni hauteur) : x, z et demi-tailles. */
    private fun boitesEtendue(liste: List<Forme3dJeu>): List<DoubleArray> = liste.mapNotNull { f ->
        when (f.genre) {
            "cube", "plan" -> doubleArrayOf(f.x, f.z, f.l * f.e / 2, f.p * f.e / 2)
            "sphere" -> doubleArrayOf(f.x, f.z, f.r * f.e, f.r * f.e)
            "mod", "veh", "perso" -> doubleArrayOf(f.x, f.z, f.e, f.e)
            "terrain" -> doubleArrayOf(f.x, f.z, f.l / 2, f.p / 2)
            "zone", "morceau" -> if (f.toujours) null else doubleArrayOf(f.x, f.z, f.r, f.r)
            else -> null
        }
    }

    /** Le toucher d'une fiche : le rayon de l'œil vers chaque doigt posé (coordonnées de la scène à l'écran). */
    fun touche(b: Boite3d): Boolean {
        val inv = inverser(vueProjection)
        return poses.values.any { (x, y) ->
            val ndc = doubleArrayOf(x / largeur * 2 - 1, 1 - y / hauteur * 2)
            fun ouvrir(z: Double): DoubleArray { val v = DoubleArray(4) { l -> inv[l] * ndc[0] + inv[4 + l] * ndc[1] + inv[8 + l] * z + inv[12 + l] }; return doubleArrayOf(v[0] / v[3], v[1] / v[3], v[2] / v[3]) }
            val a = ouvrir(-1.0); val c = ouvrir(1.0)
            val d = unite(doubleArrayOf(c[0] - a[0], c[1] - a[1], c[2] - a[2]))
            if (b.rayon != null) {
                val oc = doubleArrayOf(a[0] - b.c[0], a[1] - b.c[1], a[2] - b.c[2]); val q = point(oc, d); val k = point(oc, oc) - b.rayon * b.rayon
                q * q - k >= 0 && -q + sqrt(max(0.0, q * q - k)) >= 0
            } else {
                var tmin = Double.NEGATIVE_INFINITY; var tmax = Double.POSITIVE_INFINITY; var dedans = true
                for (k in 0 until 3) {
                    if (kotlin.math.abs(d[k]) < 1e-9) { if (a[k] < b.c[k] - b.e[k] || a[k] > b.c[k] + b.e[k]) dedans = false; continue }
                    var t1 = (b.c[k] - b.e[k] - a[k]) / d[k]; var t2 = (b.c[k] + b.e[k] - a[k]) / d[k]
                    if (t1 > t2) { val s = t1; t1 = t2; t2 = s }
                    tmin = max(tmin, t1); tmax = min(tmax, t2)
                }
                dedans && tmax >= max(tmin, 0.0)
            }
        }
    }

    /** La balance et le volume d'un son venu de cette fiche, entendu depuis la caméra. */
    fun ecouter(f: Any?): Pair<Double, Double> {
        val (o, cible) = camera ?: return 0.0 to 1.0
        val b = boite3d(f) ?: return 0.0 to 1.0
        val avant = unite(doubleArrayOf(cible[0] - o[0], cible[1] - o[1], cible[2] - o[2])); val droite = unite(croix(avant, doubleArrayOf(0.0, 1.0, 0.0)))
        val v = doubleArrayOf(b.c[0] - o[0], b.c[1] - o[1], b.c[2] - o[2]); val distance = sqrt(point(v, v))
        return (if (distance > 1e-6) point(unite(v), droite) else 0.0) to 1 / max(1.0, distance / 2)
    }
}

/** Une scène 3d : garde les proportions écrites et suit la largeur de la page ; dessinée par OpenGL ES 3.0. */
@Composable
fun Scene3dHumalis(
    id: String,
    largeur: Double,
    hauteur: Double,
    description: String,
    fond: String? = null,
    ciel: Boolean = false,
    mesurer: Boolean = false, // @mesures
    realiste: ReglagesRealisteHumalis? = null, // @realiste
    indirecte: String? = null, // @indirecte
    suitSoleil: Boolean = false, // @suitsoleil
    lieux: Boolean = false, // @reflets
    vent: FloatArray? = null, // @vent
    materiaux: () -> Map<String, Materiau3dJeu> = { emptyMap() },
    physique: (() -> MondePhysique3d)? = null,
    gravite: () -> Double = { 9.81 },
    sequence: (() -> Sequence3dHumalis)? = null, // @sequence
    formes: () -> List<Forme3dJeu>,
) {
    val moteur = remember(id) { Moteur3dHumalis(largeur, hauteur, ciel, fond).also { it.idScene = id } } // @!realiste
    val moteur = remember(id) { Moteur3dHumalis(largeur, hauteur, ciel, fond).also { it.idScene = id; it.realiste = realiste } } // @realiste
    val seq = remember(id) { sequence?.invoke() } // @sequence
    moteur.sequence = seq // @sequence
    moteur.mesurer = mesurer // @mesures
    moteur.indirecte = indirecte // @indirecte
    moteur.suitSoleil = suitSoleil // @suitsoleil
    moteur.lieuxReflets = lieux // @reflets
    moteur.vent = vent // @vent
    // La physique (niveau 4) : le monde de la scène, lu sur le fil de l'interface comme la partie.
    val monde = remember(id) { physique?.invoke() }
    DisposableEffect(moteur) {
        Camera3dHumalis.moteurs.add(moteur)
        JeuHumalis.ecouteur = { f -> moteur.ecouter(f) }
        moteur.monde = monde
        onDispose {
            Camera3dHumalis.sonFin?.invoke(moteur)
            Camera3dHumalis.moteurs.remove(moteur)
            moteur.fermerChargeur()
            moteur.monde = null
            monde?.fermer()
        }
    }
    // Ce que la scène dessine est relu à chaque image, sur le fil de l'interface, puis passé au fil du dessin.
    LaunchedEffect(moteur) {
        while (true) {
            withFrameNanos { }
            val liste = moteur.evaluerZones(formes()) // @!sequence
            val liste = seq?.appliquer(moteur.evaluerZones(formes())) ?: moteur.evaluerZones(formes()) // @sequence
            moteur.liste = monde?.lire(liste, gravite(), { nom -> modele3dDepuisAssets(nom) }, { nom -> terrain3dDepuisAssets(nom) }) ?: liste
            moteur.materiaux = materiaux()
        }
    }
    AndroidView(
        factory = { contexte ->
            GLSurfaceView(contexte).apply {
                setEGLContextClientVersion(3)
                setEGLConfigChooser(8, 8, 8, 8, 24, 0)
                setRenderer(moteur)
                renderMode = GLSurfaceView.RENDERMODE_CONTINUOUSLY
                // La description de la scène, sur la vue elle-même : celle du modificateur n'arrive pas à TalkBack.
                this.contentDescription = description
                importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_YES
                // Les doigts : le toucher d'une fiche, et le doigt qui glisse joue la souris.
                var avant = HashMap<Int, Pair<Float, Float>>()
                setOnTouchListener { v, e ->
                    val maintenant = HashMap<Int, Pair<Float, Float>>()
                    for (k in 0 until e.pointerCount) maintenant[e.getPointerId(k)] = e.getX(k) to e.getY(k)
                    when (e.actionMasked) {
                        MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> { moteur.poses.clear(); maintenant.clear() }
                        MotionEvent.ACTION_POINTER_UP -> maintenant.remove(e.getPointerId(e.actionIndex))
                    }
                    moteur.poses.clear()
                    for ((n, p) in maintenant) moteur.poses[n] = (p.first * largeur.toFloat() / max(1, v.width)) to (p.second * hauteur.toFloat() / max(1, v.height))
                    if (e.actionMasked == MotionEvent.ACTION_MOVE) {
                        val d = resources.displayMetrics.density
                        for ((n, p) in maintenant) avant[n]?.let { q -> JeuHumalis.sourisCumul[0] += ((p.first - q.first) / d).toDouble(); JeuHumalis.sourisCumul[1] += ((p.second - q.second) / d).toDouble() }
                    }
                    avant = maintenant
                    true
                }
            }
        },
        update = { vue -> vue.contentDescription = description },
        modifier = Modifier.fillMaxWidth().aspectRatio((largeur / hauteur).toFloat()).semantics { testTag = id },
    )
}
`;

/** `DessinsHumalis.kt` : crée chaque dessin 3d écrit à la main par son nom (les classes sont dans les fichiers natifs). */
export function dessins3dKotlin(dessins: { nom: string; android?: string; contenus?: { android?: string } }[] | undefined): string {
  const cas = (dessins ?? []).filter((d) => d.contenus?.android !== undefined).map((d) => `        ${JSON.stringify(d.nom)} -> ${d.nom}()`);
  return `// Produit par Humalis : les dessins 3d écrits à la main pour Android.\npackage PAQUET\n\nobject DessinsHumalis {\n    fun creer(nom: String): Dessin3dHumalis? = when (nom) {\n${cas.join('\n')}${cas.length ? '\n' : ''}        else -> null\n    }\n}\n`;
}
