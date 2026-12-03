/**
 * La physique sur Android (niveau 4 des jeux, plan 2026-12-01-jeux-niveaux-2-3) : `Physique.kt` appelle notre couche C
 * sur Jolt (src/cibles/commun/physique-natif.ts) par JNI ; Jolt et elle sont compilés par CMake avec le NDK, dans
 * la bibliothèque « physiquehumalis » (app/src/main/cpp).
 */
import { CMAKE_ANDROID, PHYSIQUE_CPP, PHYSIQUE_H, PHYSIQUE_JNI_CPP } from '../commun/physique-natif.js';

export const PHYSIQUE_KT = String.raw`// Produit par Humalis : la physique des scènes 3d (Jolt), par JNI.
package PAQUET

/** La couche C sur Jolt (app/src/main/cpp). */
object PhysiqueNatif {
    init { System.loadLibrary("physiquehumalis") }
    @JvmStatic external fun mondeCreer(): Long
    @JvmStatic external fun mondeFermer(monde: Long)
    @JvmStatic external fun modele(cle: String, points: FloatArray, indices: IntArray)
    @JvmStatic external fun terrain(cle: String, hauteurs: FloatArray, colonnes: Int, lignes: Int)
    @JvmStatic external fun lectureDebut(monde: Long, gravite: Double)
    @JvmStatic external fun lectureForme(monde: Long, cle: Int, genre: Int, role: Int, nombres: DoubleArray, roues: Int, modele: String): Int
    @JvmStatic external fun lectureFin(monde: Long)
    @JvmStatic external fun orientation(monde: Long, forme: Int, q: DoubleArray): Boolean
    @JvmStatic external fun camera(monde: Long, entree: DoubleArray, sortie: DoubleArray)
    @JvmStatic external fun avancer()
    @JvmStatic external fun corps(x: Double, y: Double, z: Double, etat: DoubleArray): Boolean
    @JvmStatic external fun pousser(x: Double, y: Double, z: Double, a: Double, b: Double, c: Double)
    @JvmStatic external fun force(x: Double, y: Double, z: Double, a: Double, b: Double, c: Double)
    @JvmStatic external fun conduire(x: Double, y: Double, z: Double, a: Double, b: Double, c: Double)
    @JvmStatic external fun deplacer(x: Double, y: Double, z: Double, a: Double, b: Double, c: Double)
    @JvmStatic external fun vitesse(x: Double, y: Double, z: Double): Double
    @JvmStatic external fun rayon(x: Double, y: Double, z: Double, dx: Double, dy: Double, dz: Double, longueur: Double, sortie: DoubleArray)
    @JvmStatic external fun contact(ax: Double, ay: Double, az: Double, bx: Double, by: Double, bz: Double): Int
    @JvmStatic external fun occlusion(ax: Double, ay: Double, az: Double, bx: Double, by: Double, bz: Double): Boolean
    @JvmStatic external fun zonesNonChargees(monde: Long, spheres: DoubleArray)
}

/** Le monde d'une scène 3d qui a de la physique : lu sur le fil de l'interface, comme la partie. */
class MondePhysiqueHumalis : MondePhysique3d {
    private var monde = PhysiqueNatif.mondeCreer()
    companion object {
        private val modeles = HashSet<String>()
        private val terrains = HashSet<String>()
        private val genres = mapOf("cube" to 0, "sphere" to 1, "plan" to 2, "mod" to 3, "veh" to 4, "perso" to 5, "terrain" to 6)
    }

    init {
        JeuHumalis.contacts = { a, b ->
            val pa = place(a)
            val pb = place(b)
            if (pa == null || pb == null) null
            else PhysiqueNatif.contact(pa[0], pa[1], pa[2], pb[0], pb[1], pb[2]).let { if (it < 0) null else it == 1 }
        }
    }

    override fun fermer() {
        if (monde != 0L) PhysiqueNatif.mondeFermer(monde)
        monde = 0L
    }

    /** Les formes de la scène : chacune retrouve son corps ; celles qui bougent reçoivent sa rotation pour le dessin. */
    override fun lire(liste: List<Forme3dJeu>, gravite: Double, modele: (String) -> Modele3dHumalis?, terrain: (String) -> Terrain3dHumalis?): List<Forme3dJeu> {
        if (monde == 0L) return liste
        PhysiqueNatif.lectureDebut(monde, gravite)
        val numeros = HashMap<Int, Int>()
        for ((i, f) in liste.withIndex()) {
            if (f.ph < 0) continue
            val genre = genres[f.genre] ?: continue
            var cle = ""
            if (genre == 3 && f.modele != null) {
                if (f.modele !in modeles) {
                    val m = modele(f.modele) ?: continue
                    val (points, indices) = m.geometrie()
                    PhysiqueNatif.modele(f.modele, points, indices)
                    modeles.add(f.modele)
                }
                cle = f.modele
            } else if (genre == 6 && f.terrain != null) {
                if (f.terrain !in terrains) {
                    val t = terrain(f.terrain) ?: continue
                    PhysiqueNatif.terrain(f.terrain, t.hauteurs, t.colonnes, t.lignes)
                    terrains.add(f.terrain)
                }
                cle = f.terrain
            }
            val nombres = doubleArrayOf(f.x, f.y, f.z, f.rx, f.ry, f.rz, f.l, f.h, f.p, f.r, f.e, f.masse, f.rebond, f.frottement, f.rayonRoues)
            numeros[i] = PhysiqueNatif.lectureForme(monde, f.k, genre, f.ph, nombres, f.roues, cle)
        }
        PhysiqueNatif.lectureFin(monde)
        val q = DoubleArray(4)
        return liste.mapIndexed { i, f ->
            val n = numeros[i]
            if (f.ph == 1 && n != null && PhysiqueNatif.orientation(monde, n, q)) f.copy(q = FloatArray(4) { q[it].toFloat() }) else f
        }
    }

    override fun camera(cible: DoubleArray, oeil: DoubleArray): DoubleArray {
        if (monde == 0L) return oeil
        val s = DoubleArray(3)
        PhysiqueNatif.camera(monde, doubleArrayOf(cible[0], cible[1], cible[2], oeil[0], oeil[1], oeil[2]), s)
        return s
    }

    override fun zonesNonChargees(spheres: DoubleArray) {
        if (monde == 0L) return
        PhysiqueNatif.zonesNonChargees(monde, spheres)
    }
}

private fun place(f: Any?): DoubleArray? {
    val m = f as? Map<*, *> ?: return null
    if (m["x"] !is Number || m["y"] !is Number || m["z"] !is Number) return null
    return doubleArrayOf(nombre(m["x"]), nombre(m["y"]), nombre(m["z"]))
}

/** Ce que les pages appellent : le pas, la relecture d'un corps, pousser, conduire, la vitesse, un rayon. */
object PhysiqueHumalis {
    private val rangs = mapOf("x" to 0, "y" to 1, "z" to 2, "vitesse_x" to 3, "vitesse_y" to 4, "vitesse_z" to 5, "rotation" to 6, "au_sol" to 7)

    /** Un pas de 1/60 s de chaque monde, en tête de « a chaque image ». */
    fun avancer() {
        val tPhysique = System.nanoTime() // @mesures
        PhysiqueNatif.avancer()
        MesuresHumalis.noterPhysique((System.nanoTime() - tPhysique) / 1_000_000.0) // @mesures
    }

    /** La fiche, relue dans son corps : seuls les champs donnés changent. */
    fun relire(f: Any?, champs: List<String>): Any? {
        val p = place(f) ?: return f
        val e = DoubleArray(8)
        if (!PhysiqueNatif.corps(p[0], p[1], p[2], e)) return f
        val r = LinkedHashMap<String, Any?>()
        for ((k, v) in f as Map<*, *>) r[k.toString()] = v
        for (c in champs) { val i = rangs[c] ?: continue; r[c] = if (c == "au_sol") e[i] != 0.0 else e[i] }
        return r
    }
    fun relireListe(l: Any?, champs: List<String>): Any? = (l as? List<*>)?.map { relire(it, champs) } ?: l

    private fun avec(f: Any?, faire: (Double, Double, Double) -> Unit) { place(f)?.let { faire(it[0], it[1], it[2]) } }
    fun pousser(f: Any?, a: Double, b: Double, c: Double) = avec(f) { x, y, z -> PhysiqueNatif.pousser(x, y, z, a, b, c) }
    fun force(f: Any?, a: Double, b: Double, c: Double) = avec(f) { x, y, z -> PhysiqueNatif.force(x, y, z, a, b, c) }
    fun conduire(f: Any?, a: Double, b: Double, c: Double) = avec(f) { x, y, z -> PhysiqueNatif.conduire(x, y, z, a, b, c) }
    fun deplacer(f: Any?, a: Double, b: Double, c: Double) = avec(f) { x, y, z -> PhysiqueNatif.deplacer(x, y, z, a, b, c) }
    fun vitesse(f: Any?): Double = place(f)?.let { PhysiqueNatif.vitesse(it[0], it[1], it[2]) } ?: 0.0

    /** « ce que touche le rayon … » : une fiche { touche, distance, x, y, z }. */
    fun rayon(f: Any?, dx: Double, dy: Double, dz: Double, longueur: Double): Map<String, Any?> {
        val p = place(f) ?: doubleArrayOf(0.0, 0.0, 0.0)
        val s = DoubleArray(5)
        PhysiqueNatif.rayon(p[0], p[1], p[2], dx, dy, dz, longueur, s)
        return fiche("touche" to (s[0] == 1.0), "distance" to s[1], "x" to s[2], "y" to s[3], "z" to s[4])
    }
}
`;

/** Les fichiers C++ du projet Android : la couche C, son lien JNI, CMake, et les sources de Jolt. */
export function fichiersCppAndroid(paquet: string, sources: ReadonlyMap<string, string> | undefined): Map<string, string> {
  const dossier = 'app/src/main/cpp';
  const fichiers = new Map<string, string>([
    [`${dossier}/CMakeLists.txt`, CMAKE_ANDROID],
    [`${dossier}/physique_humalis.h`, PHYSIQUE_H],
    [`${dossier}/physique_humalis.cpp`, PHYSIQUE_CPP],
    [`${dossier}/physique_jni.cpp`, PHYSIQUE_JNI_CPP.replace('CLASSE_HUMALIS', `${paquet.replace(/\./g, '/')}/PhysiqueNatif`)],
  ]);
  for (const [chemin, contenu] of sources ?? []) fichiers.set(`${dossier}/${chemin}`, contenu);
  return fichiers;
}
