/**
 * La 3D sur Android (niveau 3 des jeux, plan 2026-12-01-jeux-niveaux-2-3) : `Jeux3D.kt`, le même moteur de rendu que
 * le web (src/cibles/commun/jeux3d-web.ts), sur OpenGL ES 3.0, avec les mêmes programmes GLSL (WebGL 2 et OpenGL
 * ES 3.0 parlent la même langue). La scène vit dans une GLSurfaceView ; ce qu'elle dessine est relu à chaque image
 * sur le fil de l'interface, puis passé au fil du dessin.
 */
import { CASCADES_OMBRES, CIEL, GLSL_CIEL_PIXELS, GLSL_CIEL_SOMMETS, GLSL_OMBRE_PIXELS, GLSL_OMBRE_SOMMETS, GLSL_PIXELS, GLSL_SOMMETS, LUMIERES_MAX, TAILLE_OMBRE } from '../commun/nuanceurs.js';

const texteKt = (t: string) => JSON.stringify(t).replace(/\$/g, '${"$"}');
/** Un nombre écrit en Double pour Kotlin : 1 devient 1.0 (Math.pow n accepte pas d entier). */
const reelKt = (v: number) => (Number.isInteger(v) ? `${v}.0` : String(v));

export const JEUX3D_KT = String.raw`// Produit par Humalis : la 3d (modèles glTF convertis, formes, lumières, caméra), dessinée avec OpenGL ES 3.0.
package PAQUET

import android.graphics.BitmapFactory
import android.opengl.GLES30
import android.opengl.GLSurfaceView
import android.opengl.GLUtils
import android.view.MotionEvent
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
import javax.microedition.khronos.egl.EGLConfig
import javax.microedition.khronos.opengles.GL10
import kotlin.math.acos
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.math.tan

/** Une forme d'une scène 3d, dans les coordonnées du monde (en mètres ; les angles en degrés). */
data class Forme3dJeu(
    val genre: String,
    val x: Double = 0.0, val y: Double = 0.0, val z: Double = 0.0,
    val l: Double = 1.0, val h: Double = 1.0, val p: Double = 1.0, val r: Double = 1.0, val e: Double = 1.0,
    val rx: Double = 0.0, val ry: Double = 0.0, val rz: Double = 0.0,
    val couleur: String? = null, val materiau: String? = null, val modele: String? = null, val animation: String? = null,
    val suivi: Any? = null, val d: Double = 6.0, val champ: Double = 60.0,
    val cx: Double = 0.0, val cy: Double = 0.0, val cz: Double = 0.0,
    val dx: Double = 1.0, val dy: Double = -1.0, val dz: Double = -0.5,
    val i: Double? = null, val portee: Double = 10.0,
    val natif: String? = null, val reglages: Map<String, Double> = emptyMap(),
    // La physique (niveau 4) : -1 pas solide, 0 immobile, 1 un corps qui bouge ; la ligne qui le reconnaît ; sa matière,
    // ses roues ; et la rotation du corps (pour le dessin), mise par le monde.
    val ph: Int = -1, val k: Int = 0, val masse: Double = 0.0, val rebond: Double = 0.0, val frottement: Double = 0.5,
    val roues: Int = 0, val rayonRoues: Double = 0.35, val st: Boolean = false, val q: FloatArray? = null,
    val ombres: Boolean = false, val porteeOmbres: Double? = null, val sansOmbre: Boolean = false,
    val heure: Double? = null, val nuages: Double = 0.0, val cielImage: String? = null,
    val debut: Double = 0.0, val fin: Double = 0.0,
)

/** La physique d'une scène 3d (niveau 4) : fournie par Physique.kt (Jolt) quand la page en a. */
interface MondePhysique3d {
    /** Les formes de la scène, à cette lecture : chacune retrouve son corps ; rend la liste avec la rotation des corps. */
    fun lire(liste: List<Forme3dJeu>, gravite: Double, modele: (String) -> Modele3dHumalis?): List<Forme3dJeu>
    /** « sans traverser les murs » : l'œil ramené devant le premier mur entre la cible et lui. */
    fun camera(cible: DoubleArray, oeil: DoubleArray): DoubleArray
    fun fermer()
}

/** Un modèle lu dans assets/ (la physique le lit sur le fil de l'interface, le dessin a le sien). */
fun modele3dDepuisAssets(nom: String): Modele3dHumalis? =
    try { Appli.contexte.assets.open(nom).use { Modele3dHumalis(it.readBytes()) } } catch (e: Exception) { null }

/** Un matériau d'une page : couleur, métal, rugosité, image de la couleur (dans assets/). */
data class Materiau3dJeu(val couleur: String? = null, val metal: Double = 0.0, val rugosite: Double = 0.5, val texture: String? = null)

/** Ce que reçoit un dessin écrit à la main, à chaque image, sur le fil du dessin (le contexte OpenGL ES est le sien). */
class Contexte3dHumalis(val vueProjection: FloatArray, val modele: FloatArray, val camera: FloatArray, val temps: Double, val reglages: Map<String, Double>)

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
            val json = org.json.JSONObject(String(octets, 12, len, Charsets.UTF_8))
            val debut = 12 + len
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
            val fArr = json.getJSONArray("fond")
            val rArr = json.getJSONArray("reflets")
            val refNiv = (0 until rArr.length()).map { i -> val e = rArr.getJSONArray(i); e.getInt(0) to e.getInt(1) }
            val fondTex = creerCube(listOf(fArr.getInt(0) to fArr.getInt(1)), json.getInt("tailleFond"))
            val refTex = creerCube(refNiv, json.getInt("tailleReflets"))
            val hArr = json.getJSONArray("horizon"); val aArr = json.getJSONArray("ambiante")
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
    class Primitive(val P: FloatArray, val N: FloatArray, val U: FloatArray, val I: IntArray, val J: FloatArray?, val W: FloatArray?, val materiau: Int)
    class Noeud(val enfants: IntArray, val m: FloatArray?, val t: FloatArray, val r: FloatArray, val s: FloatArray, val maillage: Int?, val peau: Int?)
    class Canal(val noeud: Int, val chemin: String, val T: FloatArray, val V: FloatArray, val marche: Boolean)
    class Piste(val nom: String, val duree: Float, val canaux: List<Canal>)
    class Materiau(val couleur: FloatArray, val metal: Float, val rugosite: Float, val texture: Int?)
    val primitives: List<List<Primitive>>
    val materiaux: List<Materiau>
    val images: List<ByteArray>
    val noeuds: List<Noeud>
    val racines: IntArray
    val peaux: List<Pair<IntArray, FloatArray>>
    val pistes: List<Piste>

    init {
        val b = ByteBuffer.wrap(octets).order(ByteOrder.LITTLE_ENDIAN)
        if (octets.size < 12 || String(octets, 0, 4) != "HMOD") throw IllegalArgumentException("ce n’est pas un modèle converti par Humalis")
        val longueur = b.getInt(8)
        val json = org.json.JSONObject(String(octets, 12, longueur, Charsets.UTF_8))
        val debut = 12 + longueur
        fun f(a: org.json.JSONArray?): FloatArray { if (a == null) return FloatArray(0); val o = debut + a.getInt(0); return FloatArray(a.getInt(1)) { b.getFloat(o + it * 4) } }
        fun e(a: org.json.JSONArray?): IntArray { if (a == null) return IntArray(0); val o = debut + a.getInt(0); return IntArray(a.getInt(1)) { b.getInt(o + it * 4) } }
        fun d(a: org.json.JSONArray?, defaut: FloatArray) = if (a == null) defaut else FloatArray(a.length()) { a.getDouble(it).toFloat() }
        val ms = json.getJSONArray("maillages")
        primitives = (0 until ms.length()).map { i -> val l = ms.getJSONArray(i); (0 until l.length()).map { k -> val p = l.getJSONObject(k)
            Primitive(f(p.optJSONArray("positions")), f(p.optJSONArray("normales")), f(p.optJSONArray("uvs")), e(p.optJSONArray("indices")), p.optJSONArray("articulations")?.let { f(it) }, p.optJSONArray("poids")?.let { f(it) }, p.optInt("materiau", -1)) } }
        val mats = json.getJSONArray("materiaux")
        materiaux = (0 until mats.length()).map { val m = mats.getJSONObject(it); Materiau(d(m.optJSONArray("couleur"), floatArrayOf(1f, 1f, 1f, 1f)), m.optDouble("metal", 1.0).toFloat(), m.optDouble("rugosite", 1.0).toFloat(), if (m.has("texture")) m.getInt("texture") else null) }
        val ims = json.getJSONArray("images")
        images = (0 until ims.length()).map { val im = ims.getJSONObject(it); octets.copyOfRange(debut + im.getInt("debut"), debut + im.getInt("debut") + im.getInt("longueur")) }
        val ns = json.getJSONArray("noeuds")
        noeuds = (0 until ns.length()).map { val n = ns.getJSONObject(it)
            val enf = n.optJSONArray("enfants")
            Noeud(IntArray(enf?.length() ?: 0) { k -> enf!!.getInt(k) }, n.optJSONArray("m")?.let { a -> d(a, IDENTITE) }, d(n.optJSONArray("t"), floatArrayOf(0f, 0f, 0f)), d(n.optJSONArray("r"), floatArrayOf(0f, 0f, 0f, 1f)), d(n.optJSONArray("s"), floatArrayOf(1f, 1f, 1f)), if (n.has("maillage")) n.getInt("maillage") else null, if (n.has("peau")) n.getInt("peau") else null) }
        val rs = json.getJSONArray("racines")
        racines = IntArray(rs.length()) { rs.getInt(it) }
        val ps = json.getJSONArray("peaux")
        peaux = (0 until ps.length()).map { val p = ps.getJSONObject(it); val a = p.getJSONArray("articulations"); IntArray(a.length()) { k -> a.getInt(k) } to f(p.getJSONArray("inverses")) }
        val an = json.getJSONArray("animations")
        pistes = (0 until an.length()).map { val a = an.getJSONObject(it); val cs = a.getJSONArray("canaux")
            Piste(a.getString("nom"), a.optDouble("duree", 0.0).toFloat(), (0 until cs.length()).map { k -> val c = cs.getJSONObject(k)
                Canal(c.getInt("noeud"), c.getString("chemin"), f(c.getJSONArray("temps")), f(c.getJSONArray("valeurs")), c.optBoolean("marche", false)) }) }
    }

    /** Les matrices des nœuds à ce moment de cette animation (en boucle). */
    /** Les sommets et les triangles du modèle au repos, dans son repère (niveau 4 : sa forme solide). */
    fun geometrie(): Pair<FloatArray, IntArray> {
        val mondes = poses(null, 0f)
        val points = ArrayList<Float>()
        val indices = ArrayList<Int>()
        for ((i, noeud) in noeuds.withIndex()) {
            val maillage = noeud.maillage ?: continue
            if (maillage >= primitives.size) continue
            val m = if (noeud.peau != null) IDENTITE else mondes[i]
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

    fun poses(animation: String?, temps: Float): Array<FloatArray> {
        val t0 = noeuds.map { it.t.copyOf() }; val r0 = noeuds.map { it.r.copyOf() }.toMutableList(); val s0 = noeuds.map { it.s.copyOf() }
        val tt = t0.toMutableList(); val ss = s0.toMutableList()
        val piste = pistes.firstOrNull { it.nom == animation }
        if (piste != null && piste.duree > 0) {
            val t = temps % piste.duree
            for (c in piste.canaux) {
                if (c.noeud >= noeuds.size || noeuds[c.noeud].m != null) continue
                val k = if (c.chemin == "r") 4 else 3
                var i = 0
                while (i < c.T.size - 1 && c.T[i + 1] <= t) i++
                val j = min(i + 1, c.T.size - 1)
                val a = if (c.T[j] > c.T[i] && !c.marche) min(1f, max(0f, (t - c.T[i]) / (c.T[j] - c.T[i]))) else 0f
                val A = c.V.copyOfRange(i * k, i * k + k); val B = c.V.copyOfRange(j * k, j * k + k)
                if (k == 4) {
                    var d = (0 until 4).sumOf { (A[it] * B[it]).toDouble() }.toFloat()
                    if (d < 0) { for (n in 0 until 4) B[n] = -B[n]; d = -d }
                    var wa = 1 - a; var wb = a
                    if (d < 0.9995f) { val o = acos(d); val so = sin(o); wa = sin((1 - a) * o) / so; wb = sin(a * o) / so }
                    val q = FloatArray(4) { A[it] * wa + B[it] * wb }
                    val l = sqrt(q.sumOf { (it * it).toDouble() }).toFloat().let { if (it > 0) it else 1f }
                    r0[c.noeud] = FloatArray(4) { q[it] / l }
                } else {
                    val v = FloatArray(3) { A[it] + (B[it] - A[it]) * a }
                    if (c.chemin == "t") tt[c.noeud] = v else ss[c.noeud] = v
                }
            }
        }
        val mondes = Array(noeuds.size) { IDENTITE }
        fun visiter(i: Int, parent: FloatArray) {
            mondes[i] = multiplier(parent, noeuds[i].m ?: depuisTRS(tt[i], r0[i], ss[i]))
            for (e in noeuds[i].enfants) visiter(e, mondes[i])
        }
        for (r in racines) visiter(r, IDENTITE)
        return mondes
    }

    /** Les sommets d'une primitive à peau, placés par les os (sur le processeur). */
    fun peau(p: Primitive, indice: Int, mondes: Array<FloatArray>): Pair<FloatArray, FloatArray> {
        val (articulations, inverses) = peaux[indice]
        val os = articulations.mapIndexed { k, n -> multiplier(mondes[n], inverses.copyOfRange(k * 16, k * 16 + 16)) }
        val J = p.J ?: return p.P to p.N
        val W = p.W ?: return p.P to p.N
        val P = FloatArray(p.P.size); val N = FloatArray(p.N.size)
        for (v in 0 until p.P.size / 3) {
            val m = FloatArray(16)
            for (k in 0 until 4) {
                val w = W[v * 4 + k]
                if (w == 0f) continue
                val o = os.getOrNull(J[v * 4 + k].toInt()) ?: IDENTITE
                for (c in 0 until 16) m[c] += o[c] * w
            }
            val (x, y, z) = Triple(p.P[v * 3], p.P[v * 3 + 1], p.P[v * 3 + 2])
            val (a, b, c) = Triple(p.N[v * 3], p.N[v * 3 + 1], p.N[v * 3 + 2])
            for (l in 0 until 3) {
                P[v * 3 + l] = m[l] * x + m[4 + l] * y + m[8 + l] * z + m[12 + l]
                N[v * 3 + l] = m[l] * a + m[4 + l] * b + m[8 + l] * c
            }
        }
        return P to N
    }
}

// ─── Les géométries : cube, sphère et plan, de taille 1, centrés ───
private class Geometrie(val P: FloatArray, val N: FloatArray, val U: FloatArray, val I: IntArray)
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

/** L'angle horizontal ajouté par « tourner la camera de … », et les moteurs ouverts (pour le toucher d'une fiche). */
object Camera3dHumalis {
    @Volatile var angle = 0.0
    fun tourner(degres: Double) { if (degres.isFinite()) angle += degres }
    val moteurs = java.util.concurrent.CopyOnWriteArraySet<Moteur3dHumalis>()
    /** « si l'utilisateur touche voiture » : un doigt posé sur une scène 3d, dont le rayon rencontre la fiche. */
    fun objetTouche(f: Any?): Boolean { val b = boite3d(f) ?: return false; return moteurs.any { it.touche(b) } }
}

/** Le moteur d'une scène : ses programmes, ses tampons, ses textures, et l'état d'une image à l'autre (fil du dessin). */
class Moteur3dHumalis(val largeur: Double, val hauteur: Double, val ciel: Boolean, val fond: String?) : GLSurfaceView.Renderer {
    @Volatile var liste: List<Forme3dJeu> = emptyList()
    @Volatile var materiaux: Map<String, Materiau3dJeu> = emptyMap()
    val poses = java.util.concurrent.ConcurrentHashMap<Int, Pair<Float, Float>>()
    private var formes = 0
    private var cielProg = 0
    private var ombreProg = 0
    private val lieux = HashMap<String, Int>()
    private val geometries = HashMap<String, IntArray>()
    private val tampons = HashMap<String, IntArray>()
    private val modeles = HashMap<String, Modele3dHumalis?>()
    private val textures = HashMap<String, Int>()
    private val ciels = HashMap<String, Ciel3dHumalis?>()
    private val dessins = HashMap<String, Dessin3dHumalis?>()
    private var blanc = 0
    private var ombreVide = 0
    private var ombreFbo = 0
    private var ombreTex = 0
    private var cubeVide = 0
    private var surfL = 1
    private var surfH = 1
    private var pas = 0
    private var dernier = -1L
    private var reste = 0.0
    private var oeil: DoubleArray? = null
    private var voulu: DoubleArray? = null
    @Volatile var camera: Pair<DoubleArray, DoubleArray>? = null
    /** La physique (niveau 4) : pour la caméra qui ne traverse pas les murs. */
    @Volatile var monde: MondePhysique3d? = null
    @Volatile private var vueProjection = IDENTITE

    private fun programme(sommets: String, pixels: String): Int {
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
        GLES30.glAttachShader(p, etape(GLES30.GL_FRAGMENT_SHADER, pixels))
        GLES30.glLinkProgram(p)
        return p
    }
    private fun lieu(nom: String) = lieux.getOrPut(nom) { GLES30.glGetUniformLocation(formes, nom) }

    /** Un tableau de sommets : [vao, tampon des positions, tampon des normales, nombre d'indices]. */
    private fun tampon(P: FloatArray, N: FloatArray, U: FloatArray, I: IntArray, dynamique: Boolean): IntArray {
        val vao = IntArray(1); GLES30.glGenVertexArrays(1, vao, 0); GLES30.glBindVertexArray(vao[0])
        val b = IntArray(4); GLES30.glGenBuffers(4, b, 0)
        for ((k, donnees) in listOf(P, N, U).withIndex()) {
            GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, b[k])
            GLES30.glBufferData(GLES30.GL_ARRAY_BUFFER, max(4, donnees.size * 4), tamponF(donnees), if (dynamique) GLES30.GL_DYNAMIC_DRAW else GLES30.GL_STATIC_DRAW)
            GLES30.glEnableVertexAttribArray(k)
            GLES30.glVertexAttribPointer(k, if (k == 2) 2 else 3, GLES30.GL_FLOAT, false, 0, 0)
        }
        GLES30.glBindBuffer(GLES30.GL_ELEMENT_ARRAY_BUFFER, b[3])
        GLES30.glBufferData(GLES30.GL_ELEMENT_ARRAY_BUFFER, max(4, I.size * 4), tamponI(I), GLES30.GL_STATIC_DRAW)
        GLES30.glBindVertexArray(0)
        return intArrayOf(vao[0], b[0], b[1], I.size)
    }

    private fun texture(cle: String, donnees: () -> ByteArray?): Int = textures.getOrPut(cle) {
        val octets = try { donnees() } catch (e: Exception) { null }
        val image = octets?.let { BitmapFactory.decodeByteArray(it, 0, it.size) } ?: return@getOrPut blanc
        val t = IntArray(1); GLES30.glGenTextures(1, t, 0); GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, t[0])
        GLUtils.texImage2D(GLES30.GL_TEXTURE_2D, 0, image, 0)
        GLES30.glGenerateMipmap(GLES30.GL_TEXTURE_2D)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_LINEAR_MIPMAP_LINEAR)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_S, GLES30.GL_REPEAT)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_T, GLES30.GL_REPEAT)
        image.recycle()
        t[0]
    }
    private fun modele(nom: String): Modele3dHumalis? {
        if (modeles.containsKey(nom)) return modeles[nom]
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
        formes = programme(${texteKt(GLSL_SOMMETS)}, ${texteKt(GLSL_PIXELS)})
        cielProg = programme(${texteKt(GLSL_CIEL_SOMMETS)}, ${texteKt(GLSL_CIEL_PIXELS)})
        ombreProg = programme(${texteKt(GLSL_OMBRE_SOMMETS)}, ${texteKt(GLSL_OMBRE_PIXELS)})
        lieux.clear(); geometries.clear(); tampons.clear(); textures.clear(); ciels.clear(); dessins.clear()
        ombreFbo = 0; ombreTex = 0
        geometrieCube().let { geometries["cube"] = tampon(it.P, it.N, it.U, it.I, false) }
        geometrieSphere().let { geometries["sphere"] = tampon(it.P, it.N, it.U, it.I, false) }
        geometriePlan().let { geometries["plan"] = tampon(it.P, it.N, it.U, it.I, false) }
        val t = IntArray(3); GLES30.glGenTextures(3, t, 0); blanc = t[0]; ombreVide = t[1]; cubeVide = t[2]
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, blanc)
        GLES30.glTexImage2D(GLES30.GL_TEXTURE_2D, 0, GLES30.GL_RGBA, 1, 1, 0, GLES30.GL_RGBA, GLES30.GL_UNSIGNED_BYTE, ByteBuffer.wrap(byteArrayOf(-1, -1, -1, -1)))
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
        val champ = max(10.0, min(170.0, cam?.champ ?: 60.0))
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
        // L'horloge : 60 pas par seconde (les animations, le lissage de la caméra), 5 au plus par image.
        val maintenant = System.nanoTime()
        if (dernier >= 0) reste += min((maintenant - dernier) / 1_000_000.0, 1000.0 / 60.0 * 5)
        dernier = maintenant
        var n = 0
        while (reste >= 1000.0 / 60.0 - 0.001 && n < 5) {
            reste -= 1000.0 / 60.0; n++; pas++
            val v = voulu; val o = oeil
            if (v != null && o != null) oeil = DoubleArray(3) { o[it] + (v[it] - o[it]) * 0.15 }
        }
        if (n == 5) reste = 0.0
        val liste = this.liste
        val mats = this.materiaux
        val (o, cible, champ) = cameraDe(liste)
        camera = o to cible
        val vp = multiplier(perspective(champ, largeur / hauteur, 0.1, 1000.0), regarder(o, cible))
        vueProjection = vp
        val invVp = inverser(vp).let { d -> FloatArray(16) { d[it].toFloat() } }

        val cielForme = liste.firstOrNull { it.genre == "ciel" }
        val brouillard = liste.firstOrNull { it.genre == "brouillard" }
        val soleil = liste.firstOrNull { it.genre == "soleil" }
        val lumieres = liste.filter { it.genre == "lum" }.take(${LUMIERES_MAX})
        val ambiante = liste.firstOrNull { it.genre == "amb" }

        val cielPhys = cielForme?.heure?.let { etatCielPhysique(it) }
        val pano = cielForme?.cielImage?.let { cielPanoramique(it) }

        val dir = unite(when {
            soleil != null -> doubleArrayOf(soleil.dx, soleil.dy, soleil.dz)
            cielPhys != null -> cielPhys.dirLumiere
            else -> doubleArrayOf(1.0, -1.0, -0.5)
        })
        val force = (when {
            soleil != null -> max(0.0, soleil.i ?: 3.0)
            cielPhys != null -> cielPhys.forceSoleil.toDouble()
            lumieres.isEmpty() -> 3.0
            else -> 0.0
        }).toFloat()
        val cs = if (soleil != null) lineaire(soleil.couleur, floatArrayOf(1f, 1f, 1f)) else (cielPhys?.couleurSoleil ?: floatArrayOf(1f, 1f, 1f))
        val ca = when {
            ambiante != null -> { val fa = max(0.0, min(1.0, ambiante.i ?: 0.2)).toFloat(); val col = lineaire(ambiante.couleur, floatArrayOf(1f, 1f, 1f)); floatArrayOf(col[0] * fa, col[1] * fa, col[2] * fa) }
            cielPhys != null -> cielPhys.ambiante
            pano != null -> pano.ambiante
            else -> floatArrayOf(0.15f, 0.15f, 0.15f)
        }
        val temps = pas / 60f

        // Passe profondeur des ombres (3 cascades) : exécutée uniquement si le soleil demande « ombres ».
        var cascades: Pair<List<FloatArray>, FloatArray>? = null
        if (soleil?.ombres == true) {
            preparerOmbres()
            val calc = matricesCascades(o, cible, champ, largeur / hauteur, dir, soleil.porteeOmbres ?: 60.0)
            cascades = calc
            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, ombreFbo)
            GLES30.glViewport(0, 0, ${TAILLE_OMBRE}, ${TAILLE_OMBRE})
            GLES30.glColorMask(false, false, false, false)
            GLES30.glEnable(GLES30.GL_DEPTH_TEST)
            GLES30.glDisable(GLES30.GL_CULL_FACE)
            GLES30.glEnable(GLES30.GL_POLYGON_OFFSET_FILL)
            GLES30.glPolygonOffset(2.5f, 4.5f)
            GLES30.glUseProgram(ombreProg)
            val uLumVp = GLES30.glGetUniformLocation(ombreProg, "uLumiereVP")
            val uModO = GLES30.glGetUniformLocation(ombreProg, "uModele")
            for (k in 0 until ${CASCADES_OMBRES}) {
                GLES30.glFramebufferTextureLayer(GLES30.GL_FRAMEBUFFER, GLES30.GL_DEPTH_ATTACHMENT, ombreTex, 0, k)
                GLES30.glClear(GLES30.GL_DEPTH_BUFFER_BIT)
                GLES30.glUniformMatrix4fv(uLumVp, 1, false, calc.first[k], 0)
                for (f in liste) {
                    if (f.sansOmbre) continue
                    val position = floatArrayOf(f.x.toFloat(), f.y.toFloat(), f.z.toFloat())
                    val rotation = quaternion(f.rx, f.ry, f.rz)
                    val e = f.e.toFloat()
                    val g = geometries[f.genre]
                    if (g != null) {
                        val taille = if (f.genre == "sphere") floatArrayOf((2 * f.r).toFloat(), (2 * f.r).toFloat(), (2 * f.r).toFloat()) else floatArrayOf(f.l.toFloat(), if (f.genre == "plan") 1f else f.h.toFloat(), f.p.toFloat())
                        GLES30.glUniformMatrix4fv(uModO, 1, false, depuisTRS(position, rotation, FloatArray(3) { taille[it] * e }), 0)
                        GLES30.glBindVertexArray(g[0])
                        GLES30.glDrawElements(GLES30.GL_TRIANGLES, g[3], GLES30.GL_UNSIGNED_INT, 0)
                    } else if (f.genre == "mod" && f.modele != null) {
                        val nom = f.modele
                        val modele = modele(nom) ?: continue
                        val racine = depuisTRS(position, rotation, floatArrayOf(e, e, e))
                        val mondes = modele.poses(f.animation, temps)
                        modele.noeuds.forEachIndexed { i, noeud ->
                            val maillage = noeud.maillage ?: return@forEachIndexed
                            modele.primitives.getOrNull(maillage)?.forEachIndexed { kk, p ->
                                val peau = noeud.peau
                                val cle = "$nom#$maillage#$kk" + (if (peau != null) "#$i" else "")
                                val t = tampons.getOrPut(cle) { tampon(p.P, p.N, p.U, p.I, peau != null) }
                                var place = multiplier(racine, mondes[i])
                                if (peau != null && p.J != null) {
                                    val (P, N) = modele.peau(p, peau, mondes)
                                    GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, t[1]); GLES30.glBufferSubData(GLES30.GL_ARRAY_BUFFER, 0, P.size * 4, tamponF(P))
                                    GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, t[2]); GLES30.glBufferSubData(GLES30.GL_ARRAY_BUFFER, 0, N.size * 4, tamponF(N))
                                    place = racine
                                }
                                GLES30.glUniformMatrix4fv(uModO, 1, false, place, 0)
                                GLES30.glBindVertexArray(t[0])
                                GLES30.glDrawElements(GLES30.GL_TRIANGLES, t[3], GLES30.GL_UNSIGNED_INT, 0)
                            }
                        }
                    }
                }
            }
            GLES30.glBindVertexArray(0)
            GLES30.glDisable(GLES30.GL_POLYGON_OFFSET_FILL)
            GLES30.glColorMask(true, true, true, true)
            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, 0)
            GLES30.glViewport(0, 0, surfL, surfH)
        }

        val fondRVB = fond?.let { JeuHumalis.couleur(it) }
        GLES30.glClearColor(fondRVB?.red ?: 0f, fondRVB?.green ?: 0f, fondRVB?.blue ?: 0f, if (fondRVB != null || ciel || cielForme != null) 1f else 0f)
        GLES30.glClear(GLES30.GL_COLOR_BUFFER_BIT or GLES30.GL_DEPTH_BUFFER_BIT)
        val soleilVers = cielPhys?.versSoleil ?: doubleArrayOf(-dir[0], -dir[1], -dir[2])
        val nuagesVal = max(0.0, min(1.0, cielForme?.nuages ?: 0.0)).toFloat()
        if (pano != null || cielPhys != null || ciel) {
            GLES30.glDisable(GLES30.GL_DEPTH_TEST)
            GLES30.glUseProgram(cielProg)
            GLES30.glUniform1i(GLES30.glGetUniformLocation(cielProg, "uModeCiel"), if (pano != null) 2 else if (cielPhys != null) 1 else 0)
            GLES30.glUniform3f(GLES30.glGetUniformLocation(cielProg, "uHaut"), ${CIEL.haut.map((v) => `${v}f`).join(', ')})
            GLES30.glUniform3f(GLES30.glGetUniformLocation(cielProg, "uBas"), ${CIEL.bas.map((v) => `${v}f`).join(', ')})
            GLES30.glUniformMatrix4fv(GLES30.glGetUniformLocation(cielProg, "uInvVueProj"), 1, false, invVp, 0)
            GLES30.glUniform3f(GLES30.glGetUniformLocation(cielProg, "uCameraCiel"), o[0].toFloat(), o[1].toFloat(), o[2].toFloat())
            GLES30.glUniform3f(GLES30.glGetUniformLocation(cielProg, "uSoleilCiel"), soleilVers[0].toFloat(), soleilVers[1].toFloat(), soleilVers[2].toFloat())
            GLES30.glUniform1f(GLES30.glGetUniformLocation(cielProg, "uNuages"), nuagesVal)
            GLES30.glActiveTexture(GLES30.GL_TEXTURE2)
            GLES30.glBindTexture(GLES30.GL_TEXTURE_CUBE_MAP, pano?.fond ?: cubeVide)
            GLES30.glUniform1i(GLES30.glGetUniformLocation(cielProg, "uCielCube"), 2)
            GLES30.glBindVertexArray(0)
            GLES30.glDrawArrays(GLES30.GL_TRIANGLES, 0, 3)
        }
        GLES30.glEnable(GLES30.GL_DEPTH_TEST)
        GLES30.glDisable(GLES30.GL_CULL_FACE)
        GLES30.glUseProgram(formes)
        GLES30.glUniformMatrix4fv(lieu("uVueProjection"), 1, false, vp, 0)
        GLES30.glUniform3f(lieu("uCamera"), o[0].toFloat(), o[1].toFloat(), o[2].toFloat())
        GLES30.glUniform3f(lieu("uSoleilDirection"), dir[0].toFloat(), dir[1].toFloat(), dir[2].toFloat())
        GLES30.glUniform3f(lieu("uSoleil"), cs[0] * force, cs[1] * force, cs[2] * force)
        GLES30.glUniform3f(lieu("uAmbiante"), ca[0], ca[1], ca[2])
        GLES30.glUniform1i(lieu("uNombreLumieres"), lumieres.size)
        if (lumieres.isNotEmpty()) {
            GLES30.glUniform4fv(lieu("uLumieres"), lumieres.size, lumieres.flatMap { listOf(it.x.toFloat(), it.y.toFloat(), it.z.toFloat(), max(0.01, it.portee).toFloat()) }.toFloatArray(), 0)
            GLES30.glUniform3fv(lieu("uCouleursLumieres"), lumieres.size, lumieres.flatMap { l -> val c = lineaire(l.couleur, floatArrayOf(1f, 1f, 1f)); val k = max(0.0, l.i ?: 10.0).toFloat(); listOf(c[0] * k, c[1] * k, c[2] * k) }.toFloatArray(), 0)
        }
        GLES30.glActiveTexture(GLES30.GL_TEXTURE1)
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D_ARRAY, if (cascades != null) ombreTex else ombreVide)
        GLES30.glUniform1i(lieu("uOmbres"), 1)
        GLES30.glUniform1i(lieu("uOmbresActives"), if (cascades != null) 1 else 0)
        if (cascades != null) {
            val plat = FloatArray(${CASCADES_OMBRES} * 16)
            for (k in 0 until ${CASCADES_OMBRES}) System.arraycopy(cascades.first[k], 0, plat, k * 16, 16)
            GLES30.glUniformMatrix4fv(lieu("uMatricesOmbres"), ${CASCADES_OMBRES}, false, plat, 0)
            GLES30.glUniform4fv(lieu("uCoupesOmbres"), 1, cascades.second, 0)
        } else {
            GLES30.glUniform4f(lieu("uCoupesOmbres"), 0f, 0f, 0f, 0f)
        }
        GLES30.glActiveTexture(GLES30.GL_TEXTURE2)
        GLES30.glBindTexture(GLES30.GL_TEXTURE_CUBE_MAP, pano?.reflets ?: cubeVide)
        GLES30.glUniform1i(lieu("uReflets"), 2)
        GLES30.glUniform1i(lieu("uModeEnv"), if (pano != null) 2 else if (cielPhys != null) 1 else 0)
        GLES30.glUniform3f(lieu("uSoleilCiel"), soleilVers[0].toFloat(), soleilVers[1].toFloat(), soleilVers[2].toFloat())
        GLES30.glUniform1f(lieu("uNuagesCiel"), nuagesVal)
        val horizonDefaut = pano?.horizon ?: cielPhys?.horizon ?: if (ciel) floatArrayOf(Math.pow(${reelKt(CIEL.bas[0])}, 2.2).toFloat(), Math.pow(${reelKt(CIEL.bas[1])}, 2.2).toFloat(), Math.pow(${reelKt(CIEL.bas[2])}, 2.2).toFloat()) else floatArrayOf(0.7f, 0.78f, 0.85f)
        if (brouillard != null) {
            GLES30.glUniform2f(lieu("uBrouillard"), max(0.0, brouillard.debut).toFloat(), max(0.0, brouillard.fin).toFloat())
            val bc = if (brouillard.couleur != null) lineaire(brouillard.couleur, horizonDefaut) else horizonDefaut
            GLES30.glUniform3f(lieu("uBrouillardCouleur"), bc[0], bc[1], bc[2])
        } else {
            GLES30.glUniform2f(lieu("uBrouillard"), 0f, 0f)
            GLES30.glUniform3f(lieu("uBrouillardCouleur"), horizonDefaut[0], horizonDefaut[1], horizonDefaut[2])
        }
        GLES30.glActiveTexture(GLES30.GL_TEXTURE0)
        GLES30.glUniform1i(lieu("uTexture"), 0)
        fun tracer(g: IntArray, modele: FloatArray, couleur: FloatArray, metal: Double, rugosite: Double, tex: Int?, recoitOmbre: Boolean) {
            GLES30.glUniformMatrix4fv(lieu("uModele"), 1, false, modele, 0)
            GLES30.glUniformMatrix3fv(lieu("uNormales"), 1, false, normalesDe(modele), 0)
            GLES30.glUniform4f(lieu("uCouleur"), couleur[0], couleur[1], couleur[2], 1f)
            GLES30.glUniform1f(lieu("uMetal"), max(0.0, min(1.0, metal)).toFloat())
            GLES30.glUniform1f(lieu("uRugosite"), max(0.0, min(1.0, rugosite)).toFloat())
            GLES30.glUniform1f(lieu("uRecoitOmbre"), if (recoitOmbre) 1f else 0f)
            GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, tex ?: blanc)
            GLES30.glBindVertexArray(g[0])
            GLES30.glDrawElements(GLES30.GL_TRIANGLES, g[3], GLES30.GL_UNSIGNED_INT, 0)
        }
        for (f in liste) {
            val position = floatArrayOf(f.x.toFloat(), f.y.toFloat(), f.z.toFloat())
            // Un corps qui bouge (niveau 4) se dessine tourné comme lui.
            val rotation = f.q ?: quaternion(f.rx, f.ry, f.rz)
            val e = f.e.toFloat()
            val g = geometries[f.genre]
            if (g != null) {
                val taille = if (f.genre == "sphere") floatArrayOf((2 * f.r).toFloat(), (2 * f.r).toFloat(), (2 * f.r).toFloat()) else floatArrayOf(f.l.toFloat(), if (f.genre == "plan") 1f else f.h.toFloat(), f.p.toFloat())
                val mat = f.materiau?.let { mats[it] }
                val tex = mat?.texture?.let { nom -> texture(nom) { Appli.contexte.assets.open(nom).use { it.readBytes() } } }
                tracer(g, depuisTRS(position, rotation, FloatArray(3) { taille[it] * e }), lineaire(mat?.couleur ?: f.couleur, floatArrayOf(0.8f, 0.8f, 0.8f)), mat?.metal ?: 0.0, mat?.rugosite ?: 0.5, tex, !f.sansOmbre)
            } else if ((f.genre == "mod" || f.genre == "veh") && f.modele != null) {
                val nom = f.modele
                val modele = modele(nom) ?: continue
                val racine = depuisTRS(position, rotation, floatArrayOf(e, e, e))
                val mondes = modele.poses(f.animation, temps)
                modele.noeuds.forEachIndexed { i, noeud ->
                    val maillage = noeud.maillage ?: return@forEachIndexed
                    modele.primitives.getOrNull(maillage)?.forEachIndexed { k, p ->
                        val peau = noeud.peau
                        val cle = "$nom#$maillage#$k" + (if (peau != null) "#$i" else "")
                        val t = tampons.getOrPut(cle) { tampon(p.P, p.N, p.U, p.I, peau != null) }
                        var place = multiplier(racine, mondes[i])
                        if (peau != null && p.J != null) {
                            // Une peau : les sommets sont recalculés à chaque image ; seule la racine les place.
                            val (P, N) = modele.peau(p, peau, mondes)
                            GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, t[1]); GLES30.glBufferSubData(GLES30.GL_ARRAY_BUFFER, 0, P.size * 4, tamponF(P))
                            GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, t[2]); GLES30.glBufferSubData(GLES30.GL_ARRAY_BUFFER, 0, N.size * 4, tamponF(N))
                            place = racine
                        }
                        val mat = modele.materiaux.getOrNull(p.materiau)
                        val c = mat?.couleur ?: floatArrayOf(0.8f, 0.8f, 0.8f, 1f)
                        val tex = mat?.texture?.let { idx -> texture("$nom#image$idx") { modele.images.getOrNull(idx) } }
                        tracer(t, place, c, (mat?.metal ?: 0f).toDouble(), (mat?.rugosite ?: 0.5f).toDouble(), tex, !f.sansOmbre)
                    }
                }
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
            d.dessiner(Contexte3dHumalis(vp, depuisTRS(floatArrayOf(f.x.toFloat(), f.y.toFloat(), f.z.toFloat()), quaternion(f.rx, f.ry, f.rz), floatArrayOf(e, e, e)), floatArrayOf(o[0].toFloat(), o[1].toFloat(), o[2].toFloat()), temps.toDouble(), f.reglages))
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
    materiaux: () -> Map<String, Materiau3dJeu> = { emptyMap() },
    physique: (() -> MondePhysique3d)? = null,
    gravite: () -> Double = { 9.81 },
    formes: () -> List<Forme3dJeu>,
) {
    val moteur = remember(id) { Moteur3dHumalis(largeur, hauteur, ciel, fond) }
    // La physique (niveau 4) : le monde de la scène, lu sur le fil de l'interface comme la partie.
    val monde = remember(id) { physique?.invoke() }
    DisposableEffect(moteur) {
        Camera3dHumalis.moteurs.add(moteur)
        JeuHumalis.ecouteur = { f -> moteur.ecouter(f) }
        moteur.monde = monde
        onDispose {
            Camera3dHumalis.moteurs.remove(moteur)
            moteur.monde = null
            monde?.fermer()
        }
    }
    // Ce que la scène dessine est relu à chaque image, sur le fil de l'interface, puis passé au fil du dessin.
    LaunchedEffect(moteur) {
        while (true) {
            withFrameNanos { }
            val liste = formes()
            moteur.liste = monde?.lire(liste, gravite()) { nom -> modele3dDepuisAssets(nom) } ?: liste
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
        modifier = Modifier.fillMaxWidth().aspectRatio((largeur / hauteur).toFloat()).semantics { contentDescription = description; testTag = id },
    )
}
`;

/** `DessinsHumalis.kt` : crée chaque dessin 3d écrit à la main par son nom (les classes sont dans les fichiers natifs). */
export function dessins3dKotlin(dessins: { nom: string; android?: string; contenus?: { android?: string } }[] | undefined): string {
  const cas = (dessins ?? []).filter((d) => d.contenus?.android !== undefined).map((d) => `        ${JSON.stringify(d.nom)} -> ${d.nom}()`);
  return `// Produit par Humalis : les dessins 3d écrits à la main pour Android.\npackage PAQUET\n\nobject DessinsHumalis {\n    fun creer(nom: String): Dessin3dHumalis? = when (nom) {\n${cas.join('\n')}${cas.length ? '\n' : ''}        else -> null\n    }\n}\n`;
}
