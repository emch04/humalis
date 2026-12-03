/**
 * La carte graphique sur Android (plan 2026-12-01-jeux-et-gpu) : `CarteGraphique.kt` lance les noyaux
 * GLSL ES 3.1 (écrits par src/cibles/commun/gpu.ts) sur un contexte EGL à part, dans son propre fil ; un
 * appareil sans OpenGL ES 3.1 (ou qui refuse un noyau) fait le même calcul sur le processeur, en Kotlin,
 * en précision simple.
 */
import { GROUPE, PARTIELLES, RANGEE, noyauProduitMatrices, noyauSomme } from '../commun/gpu.js';

const somme = noyauSomme('kotlin', 'sommeProcesseur');
const produit = noyauProduitMatrices('kotlin', 'produitProcesseur');

export const CARTE_KT = String.raw`// Produit par Humalis : le calcul sur la carte graphique (OpenGL ES 3.1), sinon sur le processeur, en précision simple.
package PAQUET

import android.opengl.EGL14
import android.opengl.EGLConfig
import android.opengl.EGLContext
import android.opengl.EGLDisplay
import android.opengl.EGLExt
import android.opengl.EGLSurface
import android.opengl.GLES20
import android.opengl.GLES30
import android.opengl.GLES31
import android.util.Log
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.Executors
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.asCoroutineDispatcher
import kotlinx.coroutines.withContext

object CarteGraphiqueHumalis {
    /** Un seul fil pour la carte : un contexte EGL ne quitte pas son fil. */
    private val fil = Executors.newSingleThreadExecutor().asCoroutineDispatcher()
    private var pret: Boolean? = null
    private var affichage: EGLDisplay? = null
    private var contexte: EGLContext? = null
    private var surface: EGLSurface? = null
    private val programmes = mutableMapOf<String, Int>()
    private var refus = false

    fun simple(v: Any?): FloatArray = liste(v).map { nombre(it).toFloat() }.toFloatArray()
    fun doubles(f: FloatArray): List<Any?> = f.map { it.toDouble() }

    private fun preparer(): Boolean {
        pret?.let { return it }
        pret = false
        val d = EGL14.eglGetDisplay(EGL14.EGL_DEFAULT_DISPLAY)
        val version = IntArray(2)
        if (d == EGL14.EGL_NO_DISPLAY || !EGL14.eglInitialize(d, version, 0, version, 1)) return false
        val configs = arrayOfNulls<EGLConfig>(1)
        val trouvees = IntArray(1)
        val attributs = intArrayOf(EGL14.EGL_RENDERABLE_TYPE, EGLExt.EGL_OPENGL_ES3_BIT_KHR, EGL14.EGL_SURFACE_TYPE, EGL14.EGL_PBUFFER_BIT, EGL14.EGL_NONE)
        if (!EGL14.eglChooseConfig(d, attributs, 0, configs, 0, 1, trouvees, 0) || trouvees[0] == 0) return false
        val c = EGL14.eglCreateContext(d, configs[0], EGL14.EGL_NO_CONTEXT, intArrayOf(EGL14.EGL_CONTEXT_CLIENT_VERSION, 3, EGL14.EGL_NONE), 0)
        if (c == EGL14.EGL_NO_CONTEXT) return false
        val s = EGL14.eglCreatePbufferSurface(d, configs[0], intArrayOf(EGL14.EGL_WIDTH, 1, EGL14.EGL_HEIGHT, 1, EGL14.EGL_NONE), 0)
        if (!EGL14.eglMakeCurrent(d, s, s, c)) return false
        // Les noyaux de calcul arrivent avec OpenGL ES 3.1.
        val texte = GLES20.glGetString(GLES20.GL_VERSION) ?: ""
        val m = Regex("OpenGL ES (\\d+)\\.(\\d+)").find(texte) ?: return false
        val (majeure, mineure) = m.destructured
        if (majeure.toInt() < 3 || (majeure.toInt() == 3 && mineure.toInt() < 1)) return false
        affichage = d
        contexte = c
        surface = s
        pret = true
        return true
    }

    private fun programme(source: String): Int {
        programmes[source]?.let { return it }
        val shader = GLES31.glCreateShader(GLES31.GL_COMPUTE_SHADER)
        GLES20.glShaderSource(shader, source)
        GLES20.glCompileShader(shader)
        val etat = IntArray(1)
        GLES20.glGetShaderiv(shader, GLES20.GL_COMPILE_STATUS, etat, 0)
        if (etat[0] == 0) throw IllegalStateException("noyau refusé : " + GLES20.glGetShaderInfoLog(shader))
        val prog = GLES20.glCreateProgram()
        GLES20.glAttachShader(prog, shader)
        GLES20.glLinkProgram(prog)
        GLES20.glGetProgramiv(prog, GLES20.GL_LINK_STATUS, etat, 0)
        if (etat[0] == 0) throw IllegalStateException("noyau refusé : " + GLES20.glGetProgramInfoLog(prog))
        programmes[source] = prog
        return prog
    }

    private fun tampon(f: FloatArray): ByteBuffer {
        val b = ByteBuffer.allocateDirect(maxOf(16, f.size * 4)).order(ByteOrder.nativeOrder())
        b.asFloatBuffer().put(f)
        return b
    }

    /** Le noyau sur la carte ; faux si la carte manque ou refuse (le processeur fait alors le calcul). */
    private fun surCarte(source: String, p: FloatArray, listes: Array<FloatArray>, tours: Int): Boolean {
        if (tours <= 0 || !preparer()) return false
        val prog = programme(source)
        GLES20.glUseProgram(prog)
        val ids = IntArray(listes.size + 1)
        GLES20.glGenBuffers(ids.size, ids, 0)
        val toutes = arrayOf(p, *listes)
        toutes.forEachIndexed { k, f ->
            GLES20.glBindBuffer(GLES31.GL_SHADER_STORAGE_BUFFER, ids[k])
            GLES20.glBufferData(GLES31.GL_SHADER_STORAGE_BUFFER, maxOf(16, f.size * 4), tampon(f), GLES30.GL_DYNAMIC_COPY)
            GLES30.glBindBufferBase(GLES31.GL_SHADER_STORAGE_BUFFER, k, ids[k])
        }
        val groupes = (tours + ${GROUPE} - 1) / ${GROUPE}
        GLES31.glDispatchCompute(minOf(groupes, ${RANGEE}), (groupes + ${RANGEE} - 1) / ${RANGEE}, 1)
        GLES31.glMemoryBarrier(GLES31.GL_BUFFER_UPDATE_BARRIER_BIT or GLES31.GL_SHADER_STORAGE_BARRIER_BIT)
        listes.forEachIndexed { k, f ->
            if (f.isEmpty()) return@forEachIndexed
            GLES20.glBindBuffer(GLES31.GL_SHADER_STORAGE_BUFFER, ids[k + 1])
            val lu = GLES30.glMapBufferRange(GLES31.GL_SHADER_STORAGE_BUFFER, 0, f.size * 4, GLES30.GL_MAP_READ_BIT) as ByteBuffer
            lu.order(ByteOrder.nativeOrder()).asFloatBuffer().get(f)
            GLES30.glUnmapBuffer(GLES31.GL_SHADER_STORAGE_BUFFER)
        }
        GLES20.glDeleteBuffers(ids.size, ids, 0)
        val erreur = GLES20.glGetError()
        if (erreur != GLES20.GL_NO_ERROR) throw IllegalStateException("erreur OpenGL $erreur")
        return true
    }

    /** Lance le code sur la carte et indique si le corps Humalis doit prendre le relais. */
    suspend fun essayerNoyau(source: String, p: FloatArray, listes: Array<FloatArray>, tours: Int): Boolean {
        return withContext(fil) {
            try {
                surCarte(source, p, listes, tours)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                if (!refus) Log.w("Humalis", "la carte graphique a refusé le calcul ; il se fait sur le processeur.", e)
                refus = true
                false
            }
        }
    }

    /** Le noyau, sinon le calcul produit en Kotlin. */
    suspend fun noyau(source: String, cpu: (FloatArray, Array<FloatArray>) -> Unit, p: FloatArray, listes: Array<FloatArray>, tours: Int) {
        if (!essayerNoyau(source, p, listes, tours)) withContext(Dispatchers.Default) { cpu(p, listes) }
    }

    private const val SOURCE_SOMME = ${JSON.stringify(noyauSomme('glsl').code)}
    private const val SOURCE_PRODUIT = ${JSON.stringify(noyauProduitMatrices('glsl').code)}

    ${somme.code.replace(/\n/g, '\n    ')}

    ${produit.code.replace(/\n/g, '\n    ')}

    /** « somme de l sur la carte graphique » : ${PARTIELLES} sommes partielles, puis leur somme dans l'ordre. */
    suspend fun somme(v: Any?): Double {
        val l = simple(v)
        val partielles = FloatArray(${PARTIELLES})
        noyau(SOURCE_SOMME, ::sommeProcesseur, floatArrayOf(l.size.toFloat()), arrayOf(l, partielles), ${PARTIELLES})
        var s = 0f
        for (x in partielles) s += x
        return s.toDouble()
    }

    /** « m fois n sur la carte graphique ». */
    suspend fun produit(m: Any?, n: Any?): List<Any?> {
        val a = liste(m).map { liste(it) }
        val b = liste(n).map { liste(it) }
        if (a.isEmpty() || a.any { it.isEmpty() || it.size != a[0].size } || b.isEmpty() || b.any { it.isEmpty() || it.size != b[0].size }) {
            throw IllegalArgumentException("« m fois n sur la carte graphique » : une matrice est une liste de lignes de nombres, toutes de même longueur.")
        }
        if (a[0].size != b.size) throw IllegalArgumentException("« a fois b » : la première matrice a ${'$'}{a[0].size} colonne${'$'}{if (a[0].size > 1) "s" else ""}, la seconde ${'$'}{b.size} ligne${'$'}{if (b.size > 1) "s" else ""} ; il en faut autant.")
        val lignes = a.size
        val colonnes = b[0].size
        val r = FloatArray(lignes * colonnes)
        noyau(SOURCE_PRODUIT, ::produitProcesseur, floatArrayOf(lignes.toFloat(), colonnes.toFloat(), b.size.toFloat()), arrayOf(simple(a.flatten()), simple(b.flatten()), r), lignes * colonnes)
        return (0 until lignes).map { l -> (0 until colonnes).map { c -> r[l * colonnes + c].toDouble() } }
    }

    /** « transformer l avec f sur la carte graphique ». */
    suspend fun transformer(v: Any?, source: String, cpu: (FloatArray, Array<FloatArray>) -> Unit): List<Any?> {
        val e = simple(v)
        val s = FloatArray(e.size)
        noyau(source, cpu, floatArrayOf(1f, e.size.toFloat(), e.size.toFloat(), s.size.toFloat()), arrayOf(e, s), e.size)
        return doubles(s)
    }
}
`;
