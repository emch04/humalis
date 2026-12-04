/**
 * Le rendu réaliste (palier R2) sur Android : `Realiste.kt`, la chaîne d'image sur OpenGL ES 3.0, écrit seulement quand
 * une scène a « rendu realiste ». Les programmes sont les mêmes qu'en WebGL 2 (GLSL ES 3.00, `commun/rendu-realiste.ts`).
 * La scène en RGBA16F demande `EXT_color_buffer_half_float` (ou `EXT_color_buffer_float`) : sans elle, la scène garde
 * son rendu d'avant et le journal le dit une fois.
 */
import { ATTENTE_REMONTEE_MAX_MS, ATTENTE_REMONTEE_MS, CRANS_RESOLUTION, DECALAGES_LISSAGE, DUREE_BAISSE_MS, FORCE_CONTACT, GLSL_PLEIN_ECRAN, GLSL_REALISTE, HALO_DEFAUT, HALO_PART, MELANGE_LISSAGE, SEUIL_BAISSE_MS, SEUIL_TENUE_MS, TAILLE_LUMINANCE } from '../commun/rendu-realiste.js';
import { filtrerMesures } from '../commun/mesures-scene.js';

const texteKt = (t: string) => JSON.stringify(t).replace(/\$/g, '${"$"}');
const reelKt = (n: number) => (Number.isInteger(n) ? `${n}.0` : String(n));
const floatKt = (n: number) => `${reelKt(n)}f`;

const KOTLIN_SOURCE = String.raw`// Produit par Humalis : le rendu réaliste sur OpenGL ES 3.0 (haute dynamique, ombre de contact, lissage, exposition, mise au point, halo, AgX, étalonnage).
package PAQUET

import android.opengl.GLES30
import android.util.Log
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/** Les réglages d'une scène réaliste (« rendu realiste avec exposition 1,2 et halo 0,6 », « etalonnage "…" a 60 % »). */
data class ReglagesRealisteHumalis(
    val exposition: Double? = null,
    val halo: Double? = null,
    val sansHalo: Boolean = false,
    val sansContact: Boolean = false,
    val etalonnage: String? = null,
    val force: Double = 1.0,
)

/**
 * La résolution du rendu, adaptée à l'appareil (la même règle que le web) : un cran de moins au-dessus de ${SEUIL_BAISSE_MS} ms
 * pendant ${DUREE_BAISSE_MS} ms, un cran de plus après ${ATTENTE_REMONTEE_MS} ms à 60 images par seconde (attente doublée à chaque échec, ${ATTENTE_REMONTEE_MAX_MS} ms au plus).
 */
class ResolutionAdaptativeHumalis {
    private val crans = doubleArrayOf(${CRANS_RESOLUTION.map(reelKt).join(', ')})
    private var cran = 0
    var echelle = 1.0
        private set
    private var moyenne = 16.7
    private var lentDepuis = -1.0
    private var tenuDepuis = -1.0
    private var attente = ${ATTENTE_REMONTEE_MS}.0
    private var derniereRemontee = Double.NEGATIVE_INFINITY

    fun noter(dureeMs: Double, maintenantMs: Double): Boolean {
        moyenne = moyenne * 0.9 + min(dureeMs, 100.0) * 0.1
        if (moyenne > ${SEUIL_BAISSE_MS}) {
            tenuDepuis = -1.0
            if (lentDepuis < 0) lentDepuis = maintenantMs
            if (maintenantMs - lentDepuis >= ${DUREE_BAISSE_MS} && cran < crans.size - 1) {
                cran++
                echelle = crans[cran]
                lentDepuis = maintenantMs
                if (maintenantMs - derniereRemontee < 5000) attente = min(attente * 2, ${ATTENTE_REMONTEE_MAX_MS}.0)
                return true
            }
            return false
        }
        lentDepuis = -1.0
        if (moyenne < ${SEUIL_TENUE_MS}) {
            if (tenuDepuis < 0) tenuDepuis = maintenantMs
            if (maintenantMs - tenuDepuis >= attente && cran > 0) {
                cran--
                echelle = crans[cran]
                tenuDepuis = maintenantMs
                derniereRemontee = maintenantMs
                return true
            }
        } else {
            tenuDepuis = -1.0
        }
        return false
    }
}

/** La chaîne d'image d'une scène réaliste (fil du dessin) : la scène en RGBA16F, puis les passes jusqu'à l'écran. */
class ChaineRealisteHumalis(private val reglages: ReglagesRealisteHumalis, private val lire: (String) -> ByteArray?) {
    private class Cible(val tex: Int, val fbo: Int, val l: Int, val h: Int, var profondeur: Int = 0)

    companion object {
        private var averti = false
        /** Vrai si la carte sait dessiner en RGBA16F ; sinon la scène garde son rendu d'avant (dit une fois). */
        fun possible(): Boolean {
            val exts = GLES30.glGetString(GLES30.GL_EXTENSIONS) ?: ""
            if (exts.contains("GL_EXT_color_buffer_half_float") || exts.contains("GL_EXT_color_buffer_float")) return true
            if (!averti) {
                averti = true
                Log.w("Humalis", "cette carte graphique ne sait pas dessiner en haute dynamique (EXT_color_buffer_half_float) : la scène garde son rendu sans « rendu realiste ».")
            }
            return false
        }
        private val PLEIN_ECRAN = ${texteKt(GLSL_PLEIN_ECRAN)}
        private val PROGRAMMES = mapOf(
${Object.entries(GLSL_REALISTE).map(([nom, src]) => `            "${nom}" to ${texteKt(src)},`).join('\n')}
        )
        private val DECALAGES = arrayOf(${DECALAGES_LISSAGE.map(([x, y]) => `floatArrayOf(${floatKt(x)}, ${floatKt(y)})`).join(', ')})
    }

    // L'ombre de contact et le halo à demi-résolution : Android est un téléphone (ou une tablette).
    private val niveauxHalo = 4
    private val premierHalo = 2
    private val forceHalo = if (reglages.sansHalo) 0f else (reglages.halo ?: ${HALO_DEFAUT}).toFloat() * ${floatKt(HALO_PART)}
    private val resolution = ResolutionAdaptativeHumalis()
    private val programmes = HashMap<String, Int>()
    private val lieux = HashMap<String, Int>()
    private var rl = 0
    private var rh = 0
    private var scene: Cible? = null
    private var contact: Cible? = null
    private var historique: List<Cible> = emptyList()
    private var flou: Cible? = null
    private var halo: List<Cible> = emptyList()
    private var luminance: List<Cible> = emptyList()
    private var expo: List<Cible> = emptyList()
    private var blanc = 0
    private var etalonnage = 0
    private var tailleEtalonnage = 2f
    private var etalonnageLu = false
    private var courant = 0
    private var expoCourante = 0
    private var image = 0
    private var reinit = true
    private var dernier = -1L
    private var dernierTerminer = -1L
    private var vpPrecedente: FloatArray? = null
    // @mesures:debut
    private val durees = HashMap<String, Double>()
    private var mesurerCetteImage = false
    private var debutScene = 0L
    private fun attendre(): Long { GLES30.glFinish(); return System.nanoTime() }
    private fun noter(cle: String, debut: Long): Long {
        val ms = (attendre() - debut) / 1_000_000.0
        durees[cle] = durees[cle]?.let { it * 0.7 + ms * 0.3 } ?: ms
        return System.nanoTime()
    }
    private fun texteEffets(): String {
        fun d1(v: Double) = String.format(java.util.Locale.FRANCE, "%.1f", v)
        val morceaux = mutableListOf("Réaliste ${'$'}{(resolution.echelle * 100).roundToInt()} %", "scène ${'$'}{d1(durees["scene"] ?: 0.0)}")
        for ((nom, cle) in listOf("contact" to "contact", "lissage" to "lissage", "exposition" to "exposition", "halo" to "halo", "mise au point" to "miseAuPoint", "finition" to "finition")) {
            durees[cle]?.let { morceaux.add("${'$'}nom ${'$'}{d1(it)}") }
        }
        return morceaux.joinToString(" · ") + " ms"
    }
    // @mesures:fin

    init {
        val t = IntArray(2)
        GLES30.glGenTextures(2, t, 0)
        blanc = t[0]
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, blanc)
        GLES30.glTexImage2D(GLES30.GL_TEXTURE_2D, 0, GLES30.GL_RGBA8, 1, 1, 0, GLES30.GL_RGBA, GLES30.GL_UNSIGNED_BYTE, ByteBuffer.wrap(byteArrayOf(-1, -1, -1, -1)))
        etalonnage = t[1]
        val neutre = ByteArray(32)
        for (i in 0 until 8) { neutre[i * 4] = if (i and 1 != 0) -1 else 0; neutre[i * 4 + 1] = if (i and 2 != 0) -1 else 0; neutre[i * 4 + 2] = if (i and 4 != 0) -1 else 0; neutre[i * 4 + 3] = -1 }
        table(2, neutre, 0)
        reglages.etalonnage?.let { nom ->
            val o = lire(nom)
            if (o != null && o.size >= 12 && o[0] == 0x48.toByte() && o[1] == 0x4C.toByte() && o[2] == 0x55.toByte() && o[3] == 0x54.toByte()) {
                val taille = ByteBuffer.wrap(o, 8, 4).order(ByteOrder.LITTLE_ENDIAN).int
                if (taille in 2..256 && o.size - 12 >= taille * taille * taille * 4) {
                    table(taille, o, 12)
                    tailleEtalonnage = taille.toFloat()
                    etalonnageLu = true
                }
            } else {
                Log.w("Humalis", "la table d’étalonnage « ${'$'}nom » ne se lit pas.")
            }
        }
    }

    private fun table(taille: Int, octets: ByteArray, debut: Int) {
        GLES30.glBindTexture(GLES30.GL_TEXTURE_3D, etalonnage)
        val buf = ByteBuffer.allocateDirect(taille * taille * taille * 4).order(ByteOrder.nativeOrder())
        buf.put(octets, debut, taille * taille * taille * 4).position(0)
        GLES30.glTexImage3D(GLES30.GL_TEXTURE_3D, 0, GLES30.GL_RGBA8, taille, taille, taille, 0, GLES30.GL_RGBA, GLES30.GL_UNSIGNED_BYTE, buf)
        for (p in intArrayOf(GLES30.GL_TEXTURE_WRAP_S, GLES30.GL_TEXTURE_WRAP_T, GLES30.GL_TEXTURE_WRAP_R)) GLES30.glTexParameteri(GLES30.GL_TEXTURE_3D, p, GLES30.GL_CLAMP_TO_EDGE)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_3D, GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_LINEAR)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_3D, GLES30.GL_TEXTURE_MAG_FILTER, GLES30.GL_LINEAR)
    }

    private fun programme(nom: String): Int = programmes.getOrPut(nom) {
        fun etape(genre: Int, source: String): Int {
            val s = GLES30.glCreateShader(genre)
            GLES30.glShaderSource(s, source)
            GLES30.glCompileShader(s)
            val ok = IntArray(1)
            GLES30.glGetShaderiv(s, GLES30.GL_COMPILE_STATUS, ok, 0)
            if (ok[0] == 0) Log.e("Humalis", "la passe « ${'$'}nom » du rendu réaliste ne se compile pas : " + GLES30.glGetShaderInfoLog(s))
            return s
        }
        val p = GLES30.glCreateProgram()
        GLES30.glAttachShader(p, etape(GLES30.GL_VERTEX_SHADER, PLEIN_ECRAN))
        GLES30.glAttachShader(p, etape(GLES30.GL_FRAGMENT_SHADER, PROGRAMMES.getValue(nom)))
        GLES30.glLinkProgram(p)
        p
    }
    private fun u(p: Int, nom: String): Int = lieux.getOrPut("${'$'}p/${'$'}nom") { GLES30.glGetUniformLocation(p, nom) }

    private fun cible(l: Int, h: Int, interne: Int = GLES30.GL_RGBA16F, type: Int = GLES30.GL_HALF_FLOAT): Cible {
        val ids = IntArray(1)
        GLES30.glGenTextures(1, ids, 0)
        val tex = ids[0]
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, tex)
        GLES30.glTexImage2D(GLES30.GL_TEXTURE_2D, 0, interne, max(1, l), max(1, h), 0, GLES30.GL_RGBA, type, null)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_LINEAR)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MAG_FILTER, GLES30.GL_LINEAR)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_S, GLES30.GL_CLAMP_TO_EDGE)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_T, GLES30.GL_CLAMP_TO_EDGE)
        GLES30.glGenFramebuffers(1, ids, 0)
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, ids[0])
        GLES30.glFramebufferTexture2D(GLES30.GL_FRAMEBUFFER, GLES30.GL_COLOR_ATTACHMENT0, GLES30.GL_TEXTURE_2D, tex, 0)
        return Cible(tex, ids[0], max(1, l), max(1, h))
    }
    private fun liberer(c: Cible?) {
        if (c == null) return
        GLES30.glDeleteFramebuffers(1, intArrayOf(c.fbo), 0)
        GLES30.glDeleteTextures(1, intArrayOf(c.tex), 0)
        if (c.profondeur != 0) GLES30.glDeleteTextures(1, intArrayOf(c.profondeur), 0)
    }

    private fun allouer() {
        for (c in listOfNotNull(scene, contact, flou) + historique + halo + luminance + expo) liberer(c)
        val s = cible(rl, rh)
        val ids = IntArray(1)
        GLES30.glGenTextures(1, ids, 0)
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, ids[0])
        GLES30.glTexImage2D(GLES30.GL_TEXTURE_2D, 0, GLES30.GL_DEPTH_COMPONENT24, rl, rh, 0, GLES30.GL_DEPTH_COMPONENT, GLES30.GL_UNSIGNED_INT, null)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_NEAREST)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MAG_FILTER, GLES30.GL_NEAREST)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_S, GLES30.GL_CLAMP_TO_EDGE)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_T, GLES30.GL_CLAMP_TO_EDGE)
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, s.fbo)
        GLES30.glFramebufferTexture2D(GLES30.GL_FRAMEBUFFER, GLES30.GL_DEPTH_ATTACHMENT, GLES30.GL_TEXTURE_2D, ids[0], 0)
        s.profondeur = ids[0]
        scene = s
        contact = if (reglages.sansContact) null else cible(rl / 2, rh / 2, GLES30.GL_RGBA8, GLES30.GL_UNSIGNED_BYTE)
        historique = listOf(cible(rl, rh), cible(rl, rh))
        flou = cible(rl / 2, rh / 2)
        halo = if (forceHalo > 0f) (0 until niveauxHalo).map { i -> cible(rl shr (premierHalo + i), rh shr (premierHalo + i)) } else emptyList()
        luminance = intArrayOf(${TAILLE_LUMINANCE}, 16, 4, 1).map { cible(it, it) }
        expo = listOf(cible(1, 1), cible(1, 1))
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, 0)
        reinit = true
    }

    /** La résolution du rendu, de 0,7 à 1. */
    val echelle: Double get() = resolution.echelle

    /** Avant la scène : la taille du rendu (adaptée à l'appareil), et la cible de la scène, liée. */
    fun commencer(largeurEcran: Int, hauteurEcran: Int, mesurer: Boolean) {
        val maintenant = System.nanoTime()
        val duree = if (dernier < 0) 16.7 else (maintenant - dernier) / 1_000_000.0
        dernier = maintenant
        val change = resolution.noter(duree, maintenant / 1_000_000.0)
        val l = max(1, (largeurEcran * resolution.echelle).roundToInt())
        val h = max(1, (hauteurEcran * resolution.echelle).roundToInt())
        if (change || l != rl || h != rh || scene == null) {
            rl = l; rh = h
            allouer()
        }
        // @mesures:debut
        mesurerCetteImage = mesurer && image % 30 == 0
        if (mesurerCetteImage) debutScene = attendre()
        // @mesures:fin
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, scene!!.fbo)
        GLES30.glViewport(0, 0, rl, rh)
    }

    /** La vue-projection décalée d'une fraction de pixel (suite de Halton) : le lissage voit chaque bord sous 8 angles. */
    fun decaler(vp: FloatArray): FloatArray {
        val j = DECALAGES[image % DECALAGES.size]
        val ox = 2f * j[0] / max(1, rl)
        val oy = 2f * j[1] / max(1, rh)
        val r = vp.copyOf()
        for (c in 0 until 4) {
            r[c * 4] = vp[c * 4] + ox * vp[c * 4 + 3]
            r[c * 4 + 1] = vp[c * 4 + 1] + oy * vp[c * 4 + 3]
        }
        return r
    }

    private fun lier(unite: Int, tex: Int, troisD: Boolean = false) {
        GLES30.glActiveTexture(GLES30.GL_TEXTURE0 + unite)
        GLES30.glBindTexture(if (troisD) GLES30.GL_TEXTURE_3D else GLES30.GL_TEXTURE_2D, tex)
    }
    private inline fun dessinerDans(c: Cible?, nom: String, regler: (Int) -> Unit) {
        val p = programme(nom)
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, c?.fbo ?: 0)
        if (c != null) GLES30.glViewport(0, 0, c.l, c.h)
        GLES30.glUseProgram(p)
        regler(p)
        GLES30.glDrawArrays(GLES30.GL_TRIANGLES, 0, 3)
    }

    /** Après la scène : les passes, jusqu'à l'écran. miseAuPoint : [distance nette, flou], ou null. */
    fun terminer(vp: FloatArray, invVp: FloatArray, proj: FloatArray, invProj: FloatArray, miseAuPoint: DoubleArray?, largeurEcran: Int, hauteurEcran: Int, id: String) {
        val s = scene ?: return
        val maintenant = System.nanoTime()
        val dt = if (dernierTerminer < 0) 1f / 60f else min(0.25f, (maintenant - dernierTerminer) / 1e9f)
        dernierTerminer = maintenant
        GLES30.glDisable(GLES30.GL_DEPTH_TEST)
        GLES30.glDisable(GLES30.GL_CULL_FACE)
        GLES30.glDisable(GLES30.GL_BLEND)
        GLES30.glDepthMask(true)
        GLES30.glBindVertexArray(0)
        var t = 0L // @mesures
        if (mesurerCetteImage) t = noter("scene", debutScene) // @mesures
        val h = historique[courant]
        val avant = historique[1 - courant]
        contact?.let { c ->
            dessinerDans(c, "contact") { p ->
                lier(0, s.profondeur)
                GLES30.glUniform1i(u(p, "uProfondeur"), 0)
                GLES30.glUniformMatrix4fv(u(p, "uInvProj"), 1, false, invProj, 0)
                GLES30.glUniform2f(u(p, "uTexelProf"), 1f / rl, 1f / rh)
                GLES30.glUniform1f(u(p, "uEchelleRayon"), proj[5] * rh * 0.5f)
                GLES30.glUniform1f(u(p, "uImage"), (image % 64).toFloat())
            }
            if (mesurerCetteImage) t = noter("contact", t) // @mesures
        }
        dessinerDans(h, "lissage") { p ->
            lier(0, s.tex); lier(1, contact?.tex ?: blanc); lier(2, s.profondeur); lier(3, avant.tex)
            GLES30.glUniform1i(u(p, "uCouleur"), 0)
            GLES30.glUniform1i(u(p, "uContact"), 1)
            GLES30.glUniform1i(u(p, "uProfondeur"), 2)
            GLES30.glUniform1i(u(p, "uHistorique"), 3)
            GLES30.glUniformMatrix4fv(u(p, "uInvVueProj"), 1, false, invVp, 0)
            GLES30.glUniformMatrix4fv(u(p, "uVueProjPrec"), 1, false, vpPrecedente ?: vp, 0)
            GLES30.glUniform2f(u(p, "uTexel"), 1f / rl, 1f / rh)
            GLES30.glUniform1f(u(p, "uMelange"), if (reinit) 1f else ${floatKt(MELANGE_LISSAGE)})
            GLES30.glUniform1f(u(p, "uForceContact"), if (contact != null) ${floatKt(FORCE_CONTACT)} else 0f)
        }
        if (mesurerCetteImage) t = noter("lissage", t) // @mesures
        if (reglages.exposition == null) {
            dessinerDans(luminance[0], "luminance") { p -> lier(0, h.tex); GLES30.glUniform1i(u(p, "uSource"), 0) }
            for (k in 1 until 4) {
                val de = luminance[k - 1]
                dessinerDans(luminance[k], "reduction") { p -> lier(0, de.tex); GLES30.glUniform1i(u(p, "uSource"), 0); GLES30.glUniform2f(u(p, "uTexelSource"), 1f / de.l, 1f / de.h) }
            }
            expoCourante = 1 - expoCourante
            val precedente = expo[1 - expoCourante]
            dessinerDans(expo[expoCourante], "exposition") { p ->
                lier(0, luminance[3].tex); lier(1, precedente.tex)
                GLES30.glUniform1i(u(p, "uLuminance"), 0)
                GLES30.glUniform1i(u(p, "uPrecedente"), 1)
                GLES30.glUniform1f(u(p, "uDt"), dt)
                GLES30.glUniform1f(u(p, "uReinit"), if (reinit) 1f else 0f)
            }
            if (mesurerCetteImage) t = noter("exposition", t) // @mesures
        }
        if (miseAuPoint != null) {
            dessinerDans(flou, "miseAuPoint") { p ->
                lier(0, h.tex); lier(1, s.profondeur)
                GLES30.glUniform1i(u(p, "uHistorique"), 0)
                GLES30.glUniform1i(u(p, "uProfondeur"), 1)
                GLES30.glUniformMatrix4fv(u(p, "uInvProj"), 1, false, invProj, 0)
                GLES30.glUniform2f(u(p, "uTexel"), 1f / rl, 1f / rh)
                GLES30.glUniform1f(u(p, "uNette"), max(0.05, miseAuPoint[0]).toFloat())
                GLES30.glUniform1f(u(p, "uFlou"), miseAuPoint[1].toFloat())
                GLES30.glUniform1f(u(p, "uRayonMax"), ((2 + 12 * miseAuPoint[1]) * rh / 1080.0).toFloat())
            }
            if (mesurerCetteImage) t = noter("miseAuPoint", t) // @mesures
        }
        if (halo.isNotEmpty()) {
            halo.forEachIndexed { i, n ->
                val source = if (i == 0) h else halo[i - 1]
                dessinerDans(n, "haloDescente") { p ->
                    lier(0, source.tex)
                    GLES30.glUniform1i(u(p, "uSource"), 0)
                    GLES30.glUniform2f(u(p, "uTexelSource"), 1f / source.l, 1f / source.h)
                    GLES30.glUniform1f(u(p, "uPremier"), if (i == 0) 1f else 0f)
                }
            }
            GLES30.glEnable(GLES30.GL_BLEND)
            GLES30.glBlendFunc(GLES30.GL_ONE, GLES30.GL_ONE)
            for (i in halo.size - 2 downTo 0) {
                val source = halo[i + 1]
                dessinerDans(halo[i], "haloRemontee") { p ->
                    lier(0, source.tex)
                    GLES30.glUniform1i(u(p, "uSource"), 0)
                    GLES30.glUniform2f(u(p, "uTexelSource"), 1f / source.l, 1f / source.h)
                }
            }
            GLES30.glDisable(GLES30.GL_BLEND)
            if (mesurerCetteImage) t = noter("halo", t) // @mesures
        }
        dessinerDans(null, "finition") { p ->
            GLES30.glViewport(0, 0, largeurEcran, hauteurEcran)
            lier(0, h.tex); lier(1, flou?.tex ?: blanc); lier(2, halo.firstOrNull()?.tex ?: blanc); lier(3, expo[expoCourante].tex); lier(4, etalonnage, true)
            GLES30.glUniform1i(u(p, "uHistorique"), 0)
            GLES30.glUniform1i(u(p, "uFlou"), 1)
            GLES30.glUniform1i(u(p, "uHalo"), 2)
            GLES30.glUniform1i(u(p, "uExposition"), 3)
            GLES30.glUniform1i(u(p, "uEtalonnage"), 4)
            GLES30.glUniform1f(u(p, "uMiseAuPoint"), if (miseAuPoint != null) 1f else 0f)
            GLES30.glUniform1f(u(p, "uForceHalo"), if (halo.isEmpty()) 0f else forceHalo)
            GLES30.glUniform1f(u(p, "uNormeHalo"), if (halo.isEmpty()) 0f else 1f / halo.size)
            GLES30.glUniform1f(u(p, "uExpositionFixe"), (reglages.exposition ?: 0.0).toFloat())
            GLES30.glUniform1f(u(p, "uForceEtalonnage"), if (etalonnageLu) reglages.force.toFloat() else 0f)
            GLES30.glUniform1f(u(p, "uTailleEtalonnage"), tailleEtalonnage)
            GLES30.glUniform1f(u(p, "uImage"), (image % 64).toFloat())
        }
        // @mesures:debut
        if (mesurerCetteImage) {
            noter("finition", t)
            MesuresHumalis.noterEffets(id, texteEffets())
        }
        // @mesures:fin
        for (k in 0 until 5) { GLES30.glActiveTexture(GLES30.GL_TEXTURE0 + k); GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, 0); GLES30.glBindTexture(GLES30.GL_TEXTURE_3D, 0) }
        GLES30.glActiveTexture(GLES30.GL_TEXTURE0)
        GLES30.glEnable(GLES30.GL_DEPTH_TEST)
        vpPrecedente = vp
        courant = 1 - courant
        reinit = false
        image++
    }
}
`;

/** `Realiste.kt`, avec ou sans les mesures des effets. */
export const realisteKotlin = (avecMesures = false): string => filtrerMesures(KOTLIN_SOURCE, avecMesures);
