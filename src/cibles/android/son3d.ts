/**
 * Le son 3d sur Android (niveau 5G des jeux, phrases 51 et 52) : `Son3D.kt` appelle notre couche C sur miniaudio
 * (src/cibles/commun/son-natif.ts) par JNI ; miniaudio et elle sont compilés par CMake avec le NDK, dans la
 * bibliothèque « sonhumalis ». L'auditeur est la caméra ; gain, Doppler et murs viennent des formules communes.
 */
import { FORMULES_SON_KOTLIN } from '../commun/son3d.js';
import { CMAKE_SON_ANDROID, SON_C, SON_H, SON_JNI_C, VERSION_MINIAUDIO } from '../commun/son-natif.js';

/** `Son3D.kt` (le paquet est remplacé par la cible). Avec la physique, les murs coupent le son (rayon de Jolt). */
export function son3dKotlin(physique: boolean): string {
  const occulte = physique ? 'PhysiqueNatif.occlusion(a[0], a[1], a[2], b[0], b[1], b[2])' : 'false';
  return `// Produit par Humalis : le son 3d des scènes (miniaudio ${VERSION_MINIAUDIO}), par JNI.
package PAQUET

import android.app.Activity
import android.app.Application
import android.os.Bundle
import kotlin.math.exp
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sqrt

${FORMULES_SON_KOTLIN}
/** La couche C sur miniaudio (app/src/main/cpp). */
object SonNatif {
    init { System.loadLibrary("sonhumalis") }
    @JvmStatic external fun ouvrir(): Boolean
    @JvmStatic external fun fermer()
    @JvmStatic external fun pause(enPause: Boolean)
    @JvmStatic external fun connu(nom: String): Boolean
    @JvmStatic external fun donnees(nom: String, octets: ByteArray): Boolean
    @JvmStatic external fun ecouteur(x: Double, y: Double, z: Double, ax: Double, ay: Double, az: Double)
    @JvmStatic external fun source(nom: String): Int
    @JvmStatic external fun regler(source: Int, x: Double, y: Double, z: Double, gain: Double, hauteur: Double, coupure: Double)
    @JvmStatic external fun arreter(source: Int, fondu: Double)
    @JvmStatic external fun ponctuel(nom: String, x: Double, y: Double, z: Double, gain: Double, coupure: Double)
    @JvmStatic external fun acoustique(duree: Double, humide: Double)
}

/** Le son des scènes 3d : l'auditeur suit la caméra, chaque « son "…" … en boucle » est une source placée. */
object Son3dHumalis {
    private class Source(val numero: Int, var place: DoubleArray) {
        var vitesse = DoubleArray(3)
        var occlusion = 0.0
        var derriere = 0.0
        var prochainRayon = 0.0
    }
    private var ouvert: Boolean? = null
    private val sources = HashMap<String, Source>()
    private var scene: Any? = null
    private var oeil: DoubleArray? = null
    private var vitesseOeil = DoubleArray(3)
    private var dernier = -1L
    private var murs = false
    private var duree = 0.0
    private var humide = 0.0
    private var humideEnvoye = -1.0

    /** Branché au lancement de l'application. */
    fun installer() {
        Camera3dHumalis.sonPas = { id, liste, o, cible -> pas(id, liste, o, cible) }
        Camera3dHumalis.sonFin = { id -> fin(id) }
        JeuHumalis.sonSpatial = { source, volume, depuis -> ponctuel(source, volume, depuis) }
    }

    private fun ouvrir(): Boolean {
        ouvert?.let { return it }
        val ok = try { SonNatif.ouvrir() } catch (e: Throwable) { false }
        ouvert = ok
        if (!ok) { android.util.Log.w("Humalis", "le son 3d n'a pas pu s'ouvrir ; les sons des scènes 3d restent muets."); return false }
        // L'application passe en arrière-plan : le son s'arrête, et reprend à son retour.
        (Appli.contexte.applicationContext as? Application)?.registerActivityLifecycleCallbacks(object : Application.ActivityLifecycleCallbacks {
            override fun onActivityResumed(a: Activity) = SonNatif.pause(false)
            override fun onActivityPaused(a: Activity) = SonNatif.pause(true)
            override fun onActivityCreated(a: Activity, b: Bundle?) {}
            override fun onActivityStarted(a: Activity) {}
            override fun onActivityStopped(a: Activity) {}
            override fun onActivitySaveInstanceState(a: Activity, b: Bundle) {}
            override fun onActivityDestroyed(a: Activity) {}
        })
        return true
    }

    /** Les octets d'un son de l'application (dans l'APK), donnés une fois à miniaudio. */
    private fun charger(nom: String): Boolean {
        if (SonNatif.connu(nom)) return true
        val octets = try { Appli.contexte.assets.open(nom).use { it.readBytes() } } catch (e: Exception) {
            android.util.Log.w("Humalis", "le son « $nom » est introuvable dans l'application.")
            return false
        }
        return SonNatif.donnees(nom, octets)
    }

    private fun occulte(a: DoubleArray, b: DoubleArray): Boolean = ${occulte}
    private fun distance(a: DoubleArray, b: DoubleArray): Double { val x = a[0] - b[0]; val y = a[1] - b[1]; val z = a[2] - b[2]; return sqrt(x * x + y * y + z * z) }

    /** Chaque image d'une scène 3d (fil du dessin) : la caméra, les sources lues, l'acoustique. */
    @Synchronized fun pas(id: Any, liste: List<Forme3dJeu>, o: DoubleArray, cible: DoubleArray) {
        // Une seule scène 3d s'entend à la fois : la première qui joue, jusqu'à ce qu'elle parte.
        val actuelle = scene
        if (actuelle != null && actuelle !== id) return
        if (actuelle == null && liste.none { it.genre == "son" || it.genre == "acoustique" }) return
        if (!ouvrir()) return
        scene = id
        val maintenant = System.nanoTime()
        val dt = if (dernier < 0) 1.0 / 60 else min(0.25, max(1.0 / 240, (maintenant - dernier) / 1e9))
        dernier = maintenant
        oeil?.let { ancien -> vitesseOeil = DoubleArray(3) { vitesseOeil[it] + ((o[it] - ancien[it]) / dt - vitesseOeil[it]) * FormulesSonHumalis.LISSAGE_VITESSE } }
        oeil = o.copyOf()
        SonNatif.ecouteur(o[0], o[1], o[2], cible[0] - o[0], cible[1] - o[1], cible[2] - o[2])

        // L'acoustique du lieu : la traîne change aussitôt, sa force glisse en une seconde.
        val acoustique = liste.firstOrNull { it.genre == "acoustique" }
        murs = acoustique?.murs ?: false
        val reglages = if (acoustique != null) FormulesSonHumalis.reglagesAcoustique(acoustique.ambiance ?: "exterieur", acoustique.reverberation) else duree to 0.0
        duree = reglages.first
        humide += (reglages.second - humide) * (1 - exp(-dt * 3 / FormulesSonHumalis.TRANSITION_ACOUSTIQUE))
        if (kotlin.math.abs(humide - humideEnvoye) > 0.001) {
            SonNatif.acoustique(duree, humide)
            humideEnvoye = humide
        }

        val vus = HashSet<String>()
        val rangs = HashMap<String, Int>()
        for (f in liste) {
            if (f.genre != "son") continue
            val nom = f.son ?: continue
            val base = "\${f.k}|$nom"
            val rang = rangs[base] ?: 0
            rangs[base] = rang + 1
            val cle = "$base#$rang"
            val p = f.suivi?.let { boite3d(it)?.c } ?: doubleArrayOf(f.x, f.y, f.z)
            val deja = sources[cle]
            val s: Source
            if (deja != null) {
                val avant = deja.place
                val v = deja.vitesse
                deja.vitesse = DoubleArray(3) { v[it] + ((p[it] - avant[it]) / dt - v[it]) * FormulesSonHumalis.LISSAGE_VITESSE }
                deja.place = p
                s = deja
            } else {
                if (!charger(nom)) continue
                val numero = SonNatif.source(nom)
                if (numero < 0) continue
                s = Source(numero, p)
                sources[cle] = s
            }
            vus.add(cle)
            val portee = if (f.portee > 0) f.portee else FormulesSonHumalis.PORTEE_DEFAUT
            val d = distance(p, o)
            // Les murs : un rayon caméra → source dix fois par seconde, et un glissement de 0,15 s.
            if (murs && d < portee) {
                s.prochainRayon -= dt
                if (s.prochainRayon <= 0) { s.prochainRayon = 0.1; s.derriere = if (occulte(o, p)) 1.0 else 0.0 }
            } else s.derriere = 0.0
            s.occlusion += (s.derriere - s.occlusion) * min(1.0, dt / FormulesSonHumalis.LISSAGE_OCCLUSION)
            val gain = FormulesSonHumalis.gainDistance(d, portee) * max(0.0, min(1.0, f.volume)) * (1 - (1 - FormulesSonHumalis.GAIN_OCCLUSION) * s.occlusion)
            val coupure = FormulesSonHumalis.COUPURE_LIBRE * (FormulesSonHumalis.COUPURE_OCCLUSION / FormulesSonHumalis.COUPURE_LIBRE).pow(s.occlusion)
            val hauteur = FormulesSonHumalis.hauteurDoppler(p, s.vitesse, o, vitesseOeil)
            SonNatif.regler(s.numero, p[0], p[1], p[2], gain, hauteur, coupure)
        }
        // Une ligne disparue (un « si ») : un fondu de 50 ms, sans claquement.
        val iterateur = sources.entries.iterator()
        while (iterateur.hasNext()) {
            val (cle, s) = iterateur.next()
            if (cle in vus) continue
            SonNatif.arreter(s.numero, FormulesSonHumalis.FONDU_ARRET)
            iterateur.remove()
        }
    }

    /** La scène part : ses sons s'éteignent en fondu, la réverbération aussi. */
    @Synchronized fun fin(id: Any) {
        if (scene !== id) return
        for (s in sources.values) SonNatif.arreter(s.numero, FormulesSonHumalis.FONDU_ARRET)
        sources.clear()
        scene = null
        oeil = null
        dernier = -1L
        vitesseOeil = DoubleArray(3)
        humide = 0.0
        humideEnvoye = 0.0
        SonNatif.acoustique(duree, 0.0)
    }

    /** « jouer le son "choc.wav" depuis caisse » dans une scène 3d : placé dans l'espace, une fois. */
    @Synchronized fun ponctuel(source: String, volume: Double, depuis: Any): Boolean {
        val o = oeil ?: return false
        if (source.startsWith("https://") || source.startsWith("http://")) return false
        val p = boite3d(depuis)?.c ?: return false
        if (!ouvrir() || !charger(source)) return false
        val derriere = murs && occulte(o, p)
        val gain = FormulesSonHumalis.gainPonctuel(distance(p, o)) * max(0.0, min(1.0, volume)) * (if (derriere) FormulesSonHumalis.GAIN_OCCLUSION else 1.0)
        SonNatif.ponctuel(source, p[0], p[1], p[2], gain, if (derriere) FormulesSonHumalis.COUPURE_OCCLUSION else FormulesSonHumalis.COUPURE_LIBRE)
        return true
    }
}
`;
}

/**
 * Les fichiers C du son : la couche C, son lien JNI, CMake et les sources de miniaudio. Seul, le son est la
 * bibliothèque principale (app/src/main/cpp) ; avec la physique ou les textures, il va dans son propre dossier.
 */
export function fichiersSonAndroid(paquet: string, sources: ReadonlyMap<string, string> | undefined, dossier: string): Map<string, string> {
  const fichiers = new Map<string, string>([
    [`${dossier}/CMakeLists.txt`, CMAKE_SON_ANDROID],
    [`${dossier}/son_humalis.h`, SON_H],
    [`${dossier}/son_humalis.c`, SON_C],
    [`${dossier}/son_jni.c`, SON_JNI_C.replace('CLASSE_SON_HUMALIS', `${paquet.replace(/\./g, '/')}/SonNatif`)],
  ]);
  for (const [chemin, contenu] of sources ?? []) fichiers.set(`${dossier}/${chemin}`, contenu);
  return fichiers;
}
