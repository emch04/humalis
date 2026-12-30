/**
 * « dessinee pour 1440 par 900 » sur Android : la mise en page du CSS (flot, flex, grille, placement absolu), au point près.
 * Les mêmes calculs que Windows (windows/bibliotheque/placer-dessin.ts), sans Compose : l'essai les joue sur la JVM et les compare
 * à un navigateur (tests/android-dessin-placer.test.ts). Les styles viennent de commun/css-exact.ts.
 */
export const PLACER_DESSIN_KT = String.raw`// Produit par Humalis : la mise en page des pages « dessinee pour », sans rien dessiner.
package PAQUET

import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.max
import kotlin.math.min

data class TailleDessin(val l: Double, val h: Double)
/** La place d'un élément. « libre » : sa hauteur est celle de son contenu ; un pourcentage de ses enfants ne s'y mesure pas. */
data class CadreDessin(val x: Double, val y: Double, val l: Double, val h: Double, val libre: Boolean = false, val colonnes: ColonnesDessin? = null)

/** L'échelle du dessin, la place visible (« 100vh », « 100vw »), et ce que le système couvre en haut et en bas (« env(safe-area-inset-top) »). */
data class ContexteDessin(val z: Double, val vueL: Double, val vueH: Double, val surHaut: Double = 0.0, val surBas: Double = 0.0)

/** « overflow-wrap » : un mot plus long que sa ligne, coupé en morceaux qui y tiennent ; un signe au moins par morceau. */
fun taillerMotDessin(mot: String, large: Double, largeur: (String) -> Double): List<String> {
    if (largeur(mot) <= large + 0.05) return listOf(mot)
    val coupe = java.text.BreakIterator.getCharacterInstance().apply { setText(mot) }
    val bornes = generateSequence(coupe.first()) { coupe.next().takeIf { n -> n != java.text.BreakIterator.DONE } }.toList()
    val morceaux = mutableListOf<String>()
    var de = 0
    while (de < bornes.size - 1) {
        var fin = de + 1
        while (fin < bornes.size - 1 && largeur(mot.substring(bornes[de], bornes[fin + 1])) <= large + 0.05) fin++
        morceaux += mot.substring(bornes[de], bornes[fin])
        de = fin
    }
    return morceaux
}

/** Une mesure du CSS : des points, un pourcentage, une part de l'écran, ou la plus grande et la plus petite de plusieurs. */
class MesureDessin(val p: Double = 0.0, val c: Double? = null, val v: Double = 0.0, val w: Double = 0.0, val mx: List<MesureDessin>? = null, val mn: List<MesureDessin>? = null, val zt: Double = 0.0, val zb: Double = 0.0) {
    /** Rien : un pourcentage sans base connue vaut « auto ». */
    fun en(place: Double?, x: ContexteDessin): Double? {
        if (mx != null) return mx.mapNotNull { it.en(place, x) }.maxOrNull()
        if (mn != null) return mn.mapNotNull { it.en(place, x) }.minOrNull()
        val t = p * x.z + v * x.vueH / 100 + w * x.vueL / 100 + zt * x.surHaut + zb * x.surBas
        if (c == null) return t
        return if (place == null) null else t + place * c / 100
    }

    companion object {
        fun lire(lu: Any?): MesureDessin? {
            val j = lu as? JSONObject ?: return null
            fun liste(nom: String) = j.optJSONArray(nom)?.let { l -> (0 until l.length()).mapNotNull { lire(l.opt(it)) } }
            return MesureDessin(j.nombre("p") ?: 0.0, j.nombre("c"), j.nombre("v") ?: 0.0, j.nombre("w") ?: 0.0, liste("mx"), liste("mn"), j.nombre("zt") ?: 0.0, j.nombre("zb") ?: 0.0)
        }
    }
}

internal fun JSONObject.nombre(nom: String): Double? = (opt(nom) as? Number)?.toDouble()
internal fun JSONObject.mot(nom: String): String? = opt(nom) as? String
internal fun JSONObject.vrai(nom: String): Boolean = opt(nom) == true
internal fun JSONArray.nombres(): DoubleArray = DoubleArray(length()) { (opt(it) as? Number)?.toDouble() ?: 0.0 }

/** « af » : « repeat(auto-fill, minmax(af, 1fr)) » ; « ft » : « auto-fit », sans colonne vide ; « mi » : le minimum d'un « minmax(mi, …) ». */
class PisteDessin(val m: MesureDessin? = null, val fr: Double? = null, val af: Double? = null, val ft: Boolean = false, val mi: MesureDessin? = null)

/** La boîte et sa mise en page, telles que le CSS résolu les donne (une écriture courte, en JSON). */
open class BoiteDuStyle(j: JSONObject) {
    val d = j.mot("d"); val jc = j.mot("jc"); val ai = j.mot("ai"); val ji = j.mot("ji"); val ac = j.mot("ac")
    val alignSelf = j.mot("as"); val js = j.mot("js"); val ta = j.mot("ta")
    val ix = j.vrai("ix"); val col = j.vrai("col"); val wr = j.vrai("wr"); val ab = j.vrai("ab"); val fx = j.vrai("fx")
    /** « position » autre que « static » : ce qu'il contient en « absolute » se mesure sur lui. */
    val positionne = ab || fx || j.vrai("re") || j.opt("sk") != null
    /** « fixed », sous un voisin au « z-index » plus grand : il reste dans la page. */
    val enPlace = j.vrai("ep")
    val cv = j.vrai("cv"); val ins = j.vrai("ins"); val dn = j.vrai("dn")
    /** « overflow » : caché, ou qui défile de haut en bas, ou de gauche à droite. */
    val coupe = j.vrai("oh"); val defile = j.vrai("sc"); val defileCote = j.vrai("sx"); val sansRetour = j.vrai("nw"); /** « scrollbar-width: none ». */ val sansBarre = j.vrai("sn")
    /** « scroll-snap-type » d'une rangée qui défile, et « scroll-snap-align » d'un élément : son début, son milieu ou sa fin. */
    /** Le texte d'un ornement (« content: "€ " »). */
    val motsDOrnement = j.mot("ct")
    val visee = j.optJSONArray("oj")?.let { it.getDouble(0).toFloat() to it.getDouble(1).toFloat() }
    val tirets = j.mot("bt")
    /** « direction: rtl » : son contenu se range de droite à gauche. */
    val deDroite = j.vrai("dr")
    /** « writing-mode: vertical-… » : les lignes de son texte sont debout. */
    val debout = j.nombre("ev") != null
    /** « column-count », « column-width » : un contenu en colonnes de journal. */
    val nombreDeColonnes = j.nombre("cn")?.toInt(); val largeurDeColonne = j.nombre("cw")
    /** À l'impression : 1, une feuille neuve avant lui ; 2, après lui ; 4, il ne se coupe pas. */
    val papier = j.nombre("pj")?.toInt() ?: 0
    /** « display: table » : « border-spacing » (colonnes, rangées), « border-collapse: collapse », « table-layout: fixed » ; une cellule posée en bas. */
    val espaces = j.optJSONArray("es")?.nombres(); val joints = j.vrai("cl"); val colonnesFixes = j.vrai("tf"); val enBas = j.vrai("cb")
    val curseur = j.mot("cu"); val copiable = j.vrai("se")
    /** « anchor-name » ; « position-anchor » d'une fenêtre, et pour chaque bord mesuré sur l'élément nommé, la part de cet élément où il commence. */
    val nomDAncre = j.mot("nx"); val ancre = j.mot("xa"); val partsDAncre: List<Double?>? = j.optJSONArray("xc")?.let { l -> List(4) { (l.opt(it) as? Number)?.toDouble() } }
    /** « anchor-size(width) » : la mesure (« la », « lm »…) s'ajoute à la largeur « l » ou à la hauteur « h » de l'élément nommé. */
    private val taillesDAncre = j.optJSONObject("xs")
    /** Les tailles d'une fenêtre qui suivent l'élément nommé, en pixels du CSS. */
    fun tailleesSur(l: Double?, h: Double?): Array<Pair<String, Any?>> = listOf("la" to la, "ha" to ha, "lm" to lm, "hm" to hm).mapNotNull { (champ, m) -> taillesDAncre?.mot(champ)?.let { champ to (if (it == "l") l else h)?.let { v -> JSONObject().put("p", (m?.p ?: 0.0) + v) } } }.toTypedArray()
    fun selonLAncre(champ: String, m: MesureDessin?, base: Double?, x: ContexteDessin, contre: TailleDessin?): Double? {
        val dit = taillesDAncre?.mot(champ)
        // L'élément nommé n'est pas là : la mesure ne vaut rien, comme dans un navigateur.
        return if (dit == null) m?.en(base, x) else if (contre == null) null else (m?.en(base, x) ?: 0.0) + if (dit == "l") contre.l else contre.h
    }
    val accroche = j.vrai("sp"); val accrochePar = j.mot("sa")
    /** « overscroll-behavior: contain » : au bout du défilement, la page derrière ne bouge pas. */
    val retientLeGeste = j.vrai("rd")
    private val gl = j.nombre("gl") ?: 0.0
    private val gc = j.nombre("gc") ?: 0.0
    private val gm = j.optJSONArray("gm")?.let { l -> List(2) { MesureDessin.lire(l.opt(it)) } }
    /** L'écart entre les rangées, ou entre les colonnes ; « base » : la taille du contenu, pour un écart en pour cent. */
    fun ecart(rangees: Boolean, base: Double?, x: ContexteDessin): Double = gm?.get(if (rangees) 0 else 1)?.let { max(0.0, it.en(base, x) ?: 0.0) } ?: ((if (rangees) gl else gc) * x.z)
    /** « row-reverse », « column-reverse » ; « wrap-reverse ». */
    val inverse = j.vrai("rv"); val lignesInverses = j.vrai("wv")
    val co = pistes(j, "co"); val ro = pistes(j, "ro"); val ra = pistes(j, "ra")
    val gcs = j.nombre("gcs")?.toInt(); val gce = j.nombre("gce")?.toInt(); val grs = j.nombre("grs")?.toInt(); val gre = j.nombre("gre")?.toInt()
    val ordre = j.nombre("or")?.toInt() ?: 0
    private val pa = j.optJSONArray("pa")?.nombres()
    /** Le haut du remplissage ajoute autant de fois la zone que le système couvre en haut. */
    private val pz = j.nombre("pz") ?: 0.0
    /** L'espace intérieur d'un côté qui suit l'écran ou la largeur de la boîte ; rien : celui de « pa ». */
    val pm = quatre(j, "pm")
    /** Les quatre marges ; rien : « auto ». */
    val ma = quatre(j, "ma")
    /** « width: max-content » (m) ou « fit-content » (f) : la largeur du contenu ; une place offerte ne l'étire pas. */
    val lk = j.mot("lk")
    val la = MesureDessin.lire(j.opt("la")); val ha = MesureDessin.lire(j.opt("ha"))
    val lm = MesureDessin.lire(j.opt("lm")); val hm = MesureDessin.lire(j.opt("hm"))
    val lM = MesureDessin.lire(j.opt("lM")); val hM = MesureDessin.lire(j.opt("hM"))
    val to = MesureDessin.lire(j.opt("to")); val ri = MesureDessin.lire(j.opt("ri")); val bo = MesureDessin.lire(j.opt("bo")); val le = MesureDessin.lire(j.opt("le"))
    val fb = MesureDessin.lire(j.opt("fb")); val tx = MesureDessin.lire(j.opt("tx")); val ty = MesureDessin.lire(j.opt("ty")); val sk = MesureDessin.lire(j.opt("sk"))
    val fg = j.nombre("fg"); val fs = j.nombre("fs"); val rt = j.nombre("rt")
    /** L'épaisseur des quatre bords. */
    val bords: DoubleArray = j.optJSONArray("bd")?.let { l -> DoubleArray(4) { (l.opt(it) as? JSONArray)?.optDouble(0, 0.0) ?: 0.0 } } ?: DoubleArray(4)

    /** Son contenu ne la pousse pas : il défile, ou il est coupé. */
    val retient: Boolean get() = coupe || defile || defileCote
    /** L'espace intérieur des quatre côtés, à l'échelle. */
    fun interieur(largeur: Double?, x: ContexteDessin): DoubleArray = DoubleArray(4) { pm?.get(it)?.en(largeur, x)?.let { m -> max(0.0, m) } ?: ((pa?.getOrNull(it) ?: 0.0) * x.z + if (it == 0) pz * x.surHaut else 0.0) }

    private companion object {
        fun pistes(j: JSONObject, nom: String): List<PisteDessin>? = j.optJSONArray(nom)?.let { l ->
            (0 until l.length()).map { i -> val p = l.optJSONObject(i) ?: JSONObject(); PisteDessin(MesureDessin.lire(p.opt("m")), p.nombre("fr"), p.nombre("af"), p.vrai("ft"), MesureDessin.lire(p.opt("mi"))) }
        }
        fun quatre(j: JSONObject, nom: String): List<MesureDessin?>? = j.optJSONArray(nom)?.let { l -> List(4) { MesureDessin.lire(l.opt(it)) } }
    }
}

/** Un enfant d'une boîte, tel que la mise en page le voit. Une mesure absente : l'élément choisit la sienne. */
interface ElementDessin {
    /** Rien : un élément qui ne vient pas du CSS ; il se place comme un mot dans une ligne. */
    val style: BoiteDuStyle?
    fun mesurer(l: Double?, h: Double?): TailleDessin
    /** La ligne de base de son premier texte, depuis son haut. */
    fun ligneDeBase(l: Double?, h: Double?): Double
    /** La place que son contenu demande au moins : la hauteur qu'il prend dans cette largeur, ou la largeur de son plus long mot. */
    fun minimum(hauteur: Boolean, l: Double?): Double
    /** La largeur de la boîte qui le contient : son espace intérieur en pourcentage s'y mesure. */
    fun contenir(largeur: Double?)
    /** Une image : sans largeur choisie, elle garde la sienne au lieu de prendre toute la place. */
    val remplace: Boolean get() = false
    /** Les cellules d'une rangée de tableau. */
    fun cellules(): List<ElementDessin> = emptyList()
    /** Le tableau donne à sa rangée la largeur de ses colonnes. */
    fun poserColonnes(c: ColonnesDessin?) {}
}

/** Les colonnes d'un tableau, communes à toutes ses rangées ; « ecart » : la place entre deux colonnes, négative si leurs traits se joignent. */
data class ColonnesDessin(val largeurs: List<Double>, val ecart: Double) {
    val total get() = largeurs.sum() + max(0, largeurs.size - 1) * ecart
}

class PlaceDessin(val rang: Int, val cadre: CadreDessin)
class PlacesDessin(val taille: TailleDessin, val places: List<PlaceDessin>)

/**
 * La place de chaque enfant d'une boîte, comme un navigateur la calcule. « naturelle » : la taille d'une image en pixels, zéro tant
 * qu'elle n'est pas arrivée ; rien pour une boîte ordinaire.
 */
class PlacerDessin(private val s: BoiteDuStyle, private val x: ContexteDessin, private val sub: List<ElementDessin>, private val contenant: Double? = null, private val naturelle: TailleDessin? = null, private val colonnes: ColonnesDessin? = null) {
    /** La hauteur vient du contenu, ou de « min-height » : elle place les enfants, mais leurs pourcentages ne s'y mesurent pas. */
    private var hauteurMinimale = false
    private fun hauteurDe(t: BoiteDuStyle?, h: Double?): Double? = t?.ha?.en(if (hauteurMinimale) null else h, x)

    private class Disposition(val l: Double, val h: Double, val places: List<PlaceDessin>)

    private fun borner(voulue: Double, mini: MesureDessin?, maxi: MesureDessin?, place: Double?): Double {
        var v = voulue
        maxi?.en(place, x)?.let { v = min(v, it) }
        mini?.en(place, x)?.let { v = max(v, it) }
        return v
    }

    private fun moins(v: Double?, n: Double): Double? = v?.let { max(0.0, it - n) }

    /**
     * La boîte d'une image : sa taille naturelle, réduite ou agrandie dans ses proportions par les limites du CSS. Une seule dimension
     * choisie donne l'autre. Sans largeur choisie, elle ne dépasse pas la boîte qui la contient, comme le veut la feuille de base du site.
     */
    private fun image(l: Double?, h: Double?, n: TailleDessin): PlacesDessin {
        val pa = s.interieur(contenant ?: l, x)
        val bd = DoubleArray(4) { s.bords[it] * x.z }
        val horiz = pa[1] + pa[3] + bd[1] + bd[3]
        val vert = pa[0] + pa[2] + bd[0] + bd[2]
        var maxL = s.lM?.en(contenant, x) ?: Double.POSITIVE_INFINITY
        val maxH = s.hM?.en(null, x) ?: Double.POSITIVE_INFINITY
        if (s.la == null && contenant != null) { val m = marges(s, contenant); maxL = min(maxL, max(0.0, contenant - m[1] - m[3])) }
        val minL = max(horiz, s.lm?.en(contenant, x) ?: 0.0)
        val minH = max(vert, s.hm?.en(null, x) ?: 0.0)
        fun large(v: Double) = max(minL, min(maxL, v))
        fun haute(v: Double) = max(minH, min(maxH, v))
        val rapport = s.rt?.takeIf { it > 0 } ?: if (n.l > 0 && n.h > 0) n.l / n.h else 0.0
        val voulueL = l ?: s.la?.en(contenant, x)
        val voulueH = h ?: s.ha?.en(null, x)
        val w: Double
        val t: Double
        if (voulueL != null) {
            w = large(voulueL)
            t = haute(voulueH ?: if (rapport > 0) max(0.0, w - horiz) / rapport + vert else vert)
        } else if (voulueH != null) {
            t = haute(voulueH)
            w = large(max(0.0, t - vert) * rapport + horiz)
        } else {
            val nl = n.l * x.z
            val nh = if (rapport > 0) nl / rapport else 0.0
            var k = 1.0
            if (nl > 0 && nh > 0) {
                k = min(1.0, min(max(0.0, maxL - horiz) / nl, max(0.0, maxH - vert) / nh))
                if (k == 1.0) k = max(1.0, max((minL - horiz) / nl, (minH - vert) / nh))
            }
            w = large(nl * k + horiz)
            t = haute(nh * k + vert)
        }
        val dedans = CadreDessin(pa[3] + bd[3], pa[0] + bd[0], max(0.0, w - horiz), max(0.0, t - vert))
        return PlacesDessin(TailleDessin(w, t), sub.indices.map { PlaceDessin(it, dedans) })
    }

    /** Une zone qui défile de côté : son contenu a la largeur qu'il veut, jamais moins que la zone (une ligne courte la remplit). */
    fun derouler(largeur: Double?, hauteur: Double?): PlacesDessin {
        // Un tableau se resserre jusqu'à ses plus longs mots avant de défiler, comme un texte ordinaire.
        if (largeur != null && flot().any { sub[it].style?.d == "table" }) return calculer(max(largeur, minimum(false, null)), hauteur)
        val seul = calculer(null, hauteur)
        val voulue = max(largeur ?: 0.0, seul.taille.l)
        return if (voulue > 0) calculer(voulue, hauteur) else seul
    }

    fun calculer(voulueL: Double?, voulueH: Double?, libre: Boolean = false): PlacesDessin {
        if (naturelle != null) return image(voulueL, voulueH, naturelle)
        hauteurMinimale = libre
        val pa = s.interieur(contenant ?: voulueL, x)
        val bd = DoubleArray(4) { s.bords[it] * x.z }
        val horiz = pa[1] + pa[3] + bd[1] + bd[3]
        val vert = pa[0] + pa[2] + bd[0] + bd[2]
        // La boîte parente a déjà résolu largeur et hauteur : une taille proposée est la taille voulue.
        var w = voulueL ?: s.la?.en(null, x)
        var h = voulueH ?: s.ha?.en(null, x)
        // Une boîte ne descend jamais sous son espace intérieur et ses bords, même dans une place trop petite, ou nulle.
        w?.let { w = max(horiz, borner(it, s.lm, s.lM, null)) }
        // « aspect-ratio » : sans hauteur donnée, elle suit la largeur.
        if (h == null && s.rt != null && s.rt > 0) w?.let { h = it / s.rt }
        h?.let { h = max(vert, borner(it, s.hm, s.hM, null)) }
        var dedans = disposer(moins(w, horiz), moins(h, vert))
        // Une hauteur minimale compte comme une hauteur : on dispose à nouveau, ses enfants s'en servent.
        if (h == null) {
            val voulue = borner(dedans.h + vert, s.hm, s.hM, null)
            if (voulue != dedans.h + vert) { h = voulue; hauteurMinimale = true; dedans = disposer(moins(w, horiz), max(0.0, voulue - vert)) }
        }
        if (w == null) {
            val voulue = borner(dedans.l + horiz, s.lm, s.lM, null)
            if (voulue != dedans.l + horiz) { w = voulue; dedans = disposer(max(0.0, voulue - horiz), moins(h, vert)) }
        }
        // Un tableau ne descend jamais sous ses colonnes ni sous ses rangées, même dans une place plus petite.
        val tableau = s.d == "table"
        val tw = max(w ?: (dedans.l + horiz), if (tableau) dedans.l + horiz else 0.0)
        val th = max(h ?: (dedans.h + vert), if (tableau) dedans.h + vert else 0.0)
        // Le contenu d'un bouton : centré en hauteur dans la place libre, comme dans un navigateur.
        val centre = if (s.cv) max(0.0, th - vert - dedans.h) / 2 else if (s.enBas) max(0.0, th - vert - dedans.h) else 0.0
        val ox = pa[3] + bd[3]
        val oy = pa[0] + bd[0]
        val places = dedans.places.mapTo(mutableListOf()) { PlaceDessin(it.rang, it.cadre.copy(x = it.cadre.x + ox, y = it.cadre.y + oy + centre)) }
        placerAbsolus(places, tw, th, bd, CadreDessin(pa[3] + bd[3], pa[0] + bd[0], max(0.0, tw - pa[1] - pa[3] - bd[1] - bd[3]), max(0.0, th - pa[0] - pa[2] - bd[0] - bd[2])))
        // « transform: translate(…) » : un pourcentage vise la taille de l'élément lui-même.
        for (i in places.indices) {
            val c = places[i].cadre
            val t = sub[places[i].rang].style ?: continue
            if (t.tx != null || t.ty != null) places[i] = PlaceDessin(places[i].rang, c.copy(x = c.x + (t.tx?.en(c.l, x) ?: 0.0), y = c.y + (t.ty?.en(c.h, x) ?: 0.0)))
        }
        return PlacesDessin(TailleDessin(tw, th), places)
    }

    private fun flot(): List<Int> = sub.indices.filter { sub[it].style?.ab != true && sub[it].style?.d != "none" }

    /** La place que le contenu demande au moins, espace intérieur et bords compris (« min-width: auto » d'un élément flexible). */
    fun minimum(hauteur: Boolean, l: Double?): Double {
        // Une image se réduit en largeur ; sa hauteur est celle qu'elle prend.
        if (naturelle != null) return if (hauteur) image(l, null, naturelle).taille.h else 0.0
        val pa = s.interieur(contenant ?: l, x)
        val horiz = pa[1] + pa[3] + (s.bords[1] + s.bords[3]) * x.z
        val vert = pa[0] + pa[2] + (s.bords[0] + s.bords[2]) * x.z
        if (hauteur) return disposer(moins(l, horiz), null).h + vert
        if (s.d == "table") return horiz + tableau(null, null, flot(), true).l
        val lus = flot().map { i ->
            val t = sub[i].style
            val m = marges(t, null)
            val voulue = t?.la?.en(null, x) ?: if (t?.retient == true) 0.0 else sub[i].minimum(false, null)
            borner(voulue, t?.lm, t?.lM, null) + m[1] + m[3]
        }
        if (lus.isEmpty()) return horiz
        // Une rangée d'un seul tenant : tous côte à côte ; sinon, le plus large.
        return horiz + if (s.d == "rangee") lus.sum() else if (s.d == "flex" && !s.col && !s.wr) lus.sum() + (lus.size - 1) * s.ecart(false, null, x) else lus.max()
    }

    private fun disposer(w: Double?, h: Double?): Disposition {
        for (e in sub) if (e.style?.pm != null || e.remplace) e.contenir(w)
        var flot = flot()
        // « order » : l'ordre de la rangée ou de la grille ; à égalité, celui de la page.
        if ((s.d == "flex" || s.d == "grid") && flot.any { (sub[it].style?.ordre ?: 0) != 0 }) flot = flot.sortedBy { sub[it].style?.ordre ?: 0 }
        if (!s.deDroite) return ranger(w, h, flot)
        // De droite à gauche : tout se place comme de gauche à droite, puis se retourne.
        miroir = true
        val d = try { ranger(w, h, flot) } finally { miroir = false }
        val large = if (w == null || s.d == "table") d.l else w
        return Disposition(d.l, d.h, d.places.map { PlaceDessin(it.rang, it.cadre.copy(x = large - it.cadre.x - it.cadre.l)) })
    }
    private var miroir = false
    /** L'alignement écrit vaut pour l'écran ; retourné, un texte aligné à gauche se place à la fin. */
    private val aligne: String? get() = if (!miroir) s.ta else when (s.ta) { "e" -> "s"; "c" -> "c"; else -> "e" }

    private fun ranger(w: Double?, h: Double?, flot: List<Int>): Disposition {
        return when (s.d) { "flex" -> flex(w, h, flot); "grid" -> grille(w, h, flot); "table" -> tableau(w, h, flot, false); "rangee" -> rangee(h, flot); else -> if (w != null && (s.nombreDeColonnes != null || s.largeurDeColonne != null)) journal(w, flot) else bloc(w, h, flot) }
    }

    /** « column-count: 3 » : le contenu coule d'une colonne à l'autre, toutes à peu près de la même hauteur ; un élément n'est jamais coupé en deux. */
    private fun journal(w: Double, flot: List<Int>): Disposition {
        val ecart = s.ecart(false, w, x)
        val parLargeur = s.largeurDeColonne?.let { max(1, ((w + ecart) / (it * x.z + ecart)).toInt()) }
        val n = max(1, min(s.nombreDeColonnes ?: Int.MAX_VALUE, parLargeur ?: Int.MAX_VALUE))
        val large = (w - (n - 1) * ecart) / n
        val d = bloc(large, null, flot)
        if (n == 1 || d.places.isEmpty()) return d
        // Ce qui se touche en hauteur (une ligne) reste ensemble.
        val bandes = mutableListOf<MutableList<PlaceDessin>>()
        var bas = Double.NEGATIVE_INFINITY
        for (p in d.places.sortedBy { it.cadre.y }) {
            if (p.cadre.y < bas - 0.01) bandes.last() += p else bandes += mutableListOf(p)
            bas = max(bas, p.cadre.y + p.cadre.h)
        }
        fun haut(k: Int) = if (k == 0) 0.0 else bandes[k].minOf { it.cadre.y }
        fun fin(k: Int) = bandes[k].maxOf { it.cadre.y + it.cadre.h }
        /** Le premier de chaque colonne, si aucune ne dépasse cette hauteur. */
        fun remplir(limite: Double): List<Int> { val debuts = mutableListOf(0); for (k in 1 until bandes.size) if (fin(k) - haut(debuts.last()) > limite + 0.01) debuts += k; return debuts }
        var petite = bandes.indices.maxOf { fin(it) - haut(it) }
        var grande = max(petite, d.h)
        if (remplir(petite).size > n) repeat(40) { val m = (petite + grande) / 2; if (remplir(m).size > n) petite = m else grande = m } else grande = petite
        val debuts = remplir(grande)
        val places = bandes.flatMapIndexed { k, b ->
            val colonne = debuts.indexOfLast { it <= k }
            b.map { PlaceDessin(it.rang, it.cadre.copy(x = it.cadre.x + colonne * (large + ecart), y = it.cadre.y - haut(debuts[colonne]))) }
        }
        return Disposition(w, max(debuts.indices.maxOf { c -> fin((debuts.getOrNull(c + 1) ?: bandes.size) - 1) - haut(debuts[c]) }, d.h - haut(debuts.last())), places)
    }

    private fun marges(t: BoiteDuStyle?, place: Double?): DoubleArray = t?.ma?.let { m -> DoubleArray(4) { m[cote(it)]?.en(place, x) ?: 0.0 } } ?: DoubleArray(4)
    private fun cote(c: Int) = if (miroir && c % 2 == 1) 4 - c else c
    private fun auto(t: BoiteDuStyle?, cote: Int): Boolean = t?.ma?.let { it[cote(cote)] == null } ?: false

    // ─── Le flot normal ───

    private class EnLigne(val rang: Int, val t: TailleDessin, val g: Double, val d: Double) { val large get() = t.l + g + d }

    private fun bloc(w: Double?, h: Double?, flot: List<Int>): Disposition {
        val places = mutableListOf<PlaceDessin>()
        var y = 0.0
        var largeur = 0.0
        var margeBas = 0.0
        // Un élément en ligne et ses marges de gauche et de droite (l'icône d'un bouton et son écart).
        val ligne = mutableListOf<EnLigne>()
        fun viderLigne() {
            if (ligne.isEmpty()) return
            val lignes = mutableListOf(mutableListOf<EnLigne>())
            var cumul = 0.0
            for (it in ligne) {
                if (w != null && cumul + it.large > w + 0.5 && lignes.last().isNotEmpty()) { lignes += mutableListOf<EnLigne>(); cumul = 0.0 }
                lignes.last() += it
                cumul += it.large
            }
            for (l in lignes) {
                val total = l.sumOf { it.large }
                val haut = l.maxOf { it.t.h }
                var cx = if (w == null) 0.0 else when (aligne) { "c" -> (w - total) / 2; "e" -> w - total; else -> 0.0 }
                // Centrés sur la hauteur de la ligne : l'icône d'un bouton suit son texte, comme sur le site. Le texte d'un ornement (« 1. ») suit la première ligne.
                for (e in l) {
                    cx += e.g
                    places += PlaceDessin(e.rang, CadreDessin(cx, y + (if (sub[e.rang].style?.motsDOrnement != null && haut > e.t.h * 1.6) 0.0 else (haut - e.t.h) / 2), e.t.l, e.t.h, hauteurDe(sub[e.rang].style, h) == null))
                    cx += e.t.l + e.d
                }
                y += haut
                largeur = max(largeur, total)
            }
            ligne.clear()
            margeBas = 0.0
        }
        for (i in flot) {
            val t = sub[i].style
            val m = marges(t, w)
            val fh = hauteurDe(t, h)
            if (t == null || t.ix) {
                val voulue = t?.la?.en(w, x)
                var taille = sub[i].mesurer(voulue, fh)
                if (voulue == null && w != null && taille.l > w) taille = sub[i].mesurer(w, fh)
                ligne += EnLigne(i, taille, m[3], m[1])
                continue
            }
            viderLigne()
            var pris = sub[i].mesurer(t.la?.en(w, x) ?: if (sub[i].remplace || t.lk != null) null else moins(w, m[1] + m[3]), fh)
            if (t.lk == "f") moins(w, m[1] + m[3])?.let { if (pris.l > it) pris = sub[i].mesurer(it, fh) }
            var ox = m[3]
            if (w != null && auto(t, 3)) {
                val reste = w - pris.l - m[1]
                ox = if (auto(t, 1)) reste / 2 else reste
            }
            // La fusion des marges, comme le CSS : la plus grande de deux positives, la plus négative de deux négatives, sinon
            // leur somme. La marge du bas d'avant est déjà comptée.
            val fusion = if (margeBas >= 0 && m[0] >= 0) max(margeBas, m[0]) else if (margeBas < 0 && m[0] < 0) min(margeBas, m[0]) else margeBas + m[0]
            y += fusion - margeBas
            places += PlaceDessin(i, CadreDessin(ox, y, pris.l, pris.h, fh == null))
            y += pris.h + m[2]
            margeBas = m[2]
            largeur = max(largeur, pris.l + m[1] + m[3])
        }
        viderLigne()
        return Disposition(largeur, y, places)
    }

    // ─── Flex ───

    private class ItemFlex(val rang: Int, val t: BoiteDuStyle?, val m: DoubleArray, val mp: Double, val mc: Double, val depart: Double, val base: Double, var plancher: Double?, val fixeP: Double?, val fixeC: Double?, val etire: Boolean, val fg: Double, val fs: Double) {
        var taille = base
        var ct = 0.0
    }

    private fun flex(w: Double?, h: Double?, flot: List<Int>): Disposition {
        val colonne = s.col
        val principal = if (colonne) h else w
        val croise = if (colonne) w else h
        val ecartP = s.ecart(colonne, principal, x)
        val ecartC = s.ecart(!colonne, croise, x)
        fun mesurer(i: Int, p: Double?, c: Double?) = if (colonne) sub[i].mesurer(c, p) else sub[i].mesurer(p, c)
        fun axeP(t: TailleDessin) = if (colonne) t.h else t.l
        fun axeC(t: TailleDessin) = if (colonne) t.l else t.h
        val aligne = s.ai ?: "x"
        val items = flot.map { i ->
            val t = sub[i].style
            val m = marges(t, w)
            val mp = if (colonne) m[0] + m[2] else m[1] + m[3]
            val mc = if (colonne) m[1] + m[3] else m[0] + m[2]
            val fixeP = if (colonne) hauteurDe(t, h) else t?.la?.en(w, x)
            var fixeC = if (colonne) t?.la?.en(w, x) else hauteurDe(t, h)
            fixeC?.let { fixeC = borner(it, if (colonne) t?.lm else t?.hm, if (colonne) t?.lM else t?.hM, croise) }
            val etire = (t?.alignSelf ?: aligne) == "x" && (if (colonne) t?.la else t?.ha) == null && !(colonne && t?.lk != null) && !auto(t, if (colonne) 3 else 0) && !auto(t, if (colonne) 1 else 2)
            val fb = t?.fb
            val b = fb?.en(principal, x)
            // Partie de zéro ou d'une taille trop petite, une boîte a toujours son espace intérieur et ses bords.
            val depart = max(autour(t, colonne, if (colonne) croise else principal), if (fb != null && b != null && !(fb.c == 0.0 && principal == null)) b else fixeP ?: run {
                val cx = fixeC ?: if (colonne && etire) moins(croise, mc) else null
                var mesure = mesurer(i, null, cx)
                if (colonne && cx == null && croise != null && axeC(mesure) > croise - mc) mesure = mesurer(i, null, auContenu(i, t, croise - mc))
                axeP(mesure)
            })
            // « flex: 1 » part de zéro, mais jamais sous ce que son contenu demande.
            val plancher = if (fb != null && principal != null) plancher(i, t, colonne, fixeP, fixeC ?: if (sub[i].remplace && !etire) null else moins(croise, mc)) else null
            val base = borner(max(depart, plancher ?: 0.0), if (colonne) t?.hm else t?.lm, if (colonne) t?.hM else t?.lM, principal)
            ItemFlex(i, t, m, mp, mc, depart, base, plancher, fixeP, fixeC, etire, t?.fg ?: 0.0, t?.fs ?: 1.0)
        }

        // Les lignes : une seule, sauf « flex-wrap: wrap ».
        val lignes = mutableListOf(mutableListOf<ItemFlex>())
        if (s.wr && principal != null) {
            var cumul = 0.0
            for (it in items) {
                val t = it.base + it.mp
                if (lignes.last().isNotEmpty() && cumul + ecartP + t > principal + 0.5) { lignes += mutableListOf<ItemFlex>(); cumul = 0.0 }
                cumul += (if (lignes.last().isEmpty()) 0.0 else ecartP) + t
                lignes.last() += it
            }
        } else lignes[0] = items.toMutableList()

        val places = mutableListOf<PlaceDessin>()
        var cy = 0.0
        var largeurP = 0.0
        val hauteurs = mutableListOf<Double>()
        for ((nl, l) in lignes.withIndex()) {
            if (l.isEmpty()) continue
            val ecarts = (l.size - 1) * ecartP
            if (principal != null) etirer(l, principal - ecarts, colonne, principal, croise)
            for (k in l) {
                val cx = k.fixeC ?: if (colonne && k.etire) moins(croise, k.mc) else null
                var mesure = mesurer(k.rang, k.taille, cx)
                if (colonne && cx == null && croise != null && axeC(mesure) > croise - k.mc) mesure = mesurer(k.rang, k.taille, auContenu(k.rang, k.t, croise - k.mc))
                k.ct = k.fixeC ?: axeC(mesure)
            }
            var hl = l.maxOf { it.ct + it.mc }
            if (lignes.size == 1 && croise != null) hl = croise
            for (k in l) if (k.etire) k.ct = max(autour(k.t, !colonne, w), borner(max(0.0, hl - k.mc), if (colonne) k.t?.lm else k.t?.hm, if (colonne) k.t?.lM else k.t?.hM, croise))
            val utilise = ecarts + l.sumOf { it.taille + it.mp }
            var reste = (principal ?: utilise) - utilise
            // Les marges « auto » prennent la place libre.
            val avantAuto = if (colonne) 0 else 3
            val apresAuto = if (colonne) 2 else 1
            val autos = l.sumOf { (if (auto(it.t, avantAuto)) 1 else 0) + (if (auto(it.t, apresAuto)) 1 else 0) }
            val parAuto = if (autos == 0) 0.0 else max(0.0, reste) / autos
            if (autos > 0) reste = 0.0
            var debut = 0.0
            var entre = ecartP
            val place = max(0.0, reste)
            when (s.jc) {
                "e" -> debut = reste
                "c" -> debut = reste / 2
                "b" -> if (l.size > 1) entre += place / (l.size - 1)
                "a" -> { debut = place / l.size / 2; entre += place / l.size }
                "v" -> { debut = place / (l.size + 1); entre += place / (l.size + 1) }
            }
            // Les lignes de base, si des éléments s'alignent sur elles.
            val bases = if (colonne) emptyMap() else l.filter { (it.t?.alignSelf ?: aligne) == "l" }.associateWith { sub[it.rang].ligneDeBase(it.taille, null) }
            val baseMax = bases.maxOfOrNull { it.value + it.key.m[0] } ?: 0.0
            var pos = debut
            for (k in l) {
                if (auto(k.t, if (s.inverse) apresAuto else avantAuto)) pos += parAuto
                pos += k.m[avantAuto]
                val debutC = if (colonne) k.m[3] else k.m[0]
                val autoAvant = auto(k.t, if (colonne) 3 else 0)
                val autoApres = auto(k.t, if (colonne) 1 else 2)
                val cpos = if (autoAvant || autoApres) debutC + (if (autoAvant) max(0.0, hl - k.ct - k.mc) / (if (autoApres) 2 else 1) else 0.0)
                else when (k.t?.alignSelf ?: aligne) {
                    "e" -> hl - k.ct - (if (colonne) k.m[1] else k.m[2])
                    "c" -> (hl - k.ct - k.mc) / 2 + debutC
                    "l" -> bases[k]?.let { baseMax - it } ?: debutC
                    else -> debutC
                }
                places += PlaceDessin(k.rang, if (colonne) CadreDessin(cy + cpos, pos, k.ct, k.taille, principal == null && hauteurDe(k.t, h) == null) else CadreDessin(pos, cy + cpos, k.taille, k.ct, !k.etire && k.fixeC == null))
                pos += k.taille + k.m[apresAuto] + entre
                if (auto(k.t, if (s.inverse) avantAuto else apresAuto)) pos += parAuto
            }
            largeurP = max(largeurP, utilise)
            hauteurs += hl
            cy += hl + (if (nl < lignes.size - 1) ecartC else 0.0)
        }
        val croiseTotal = hauteurs.sum() + max(0, hauteurs.size - 1) * ecartC
        val large = if (colonne) croise ?: croiseTotal else principal ?: largeurP
        val haute = if (colonne) principal ?: largeurP else croise ?: croiseTotal
        // « row-reverse », « wrap-reverse » : la même rangée, vue dans un miroir ; chaque marge reste de son côté.
        if (s.inverse || s.lignesInverses) {
            val deCote = if (colonne) s.lignesInverses else s.inverse
            val deHaut = if (colonne) s.inverse else s.lignesInverses
            for (n in places.indices) {
                val (rang, c) = places[n].let { it.rang to it.cadre }
                val m = marges(sub[rang].style, w)
                places[n] = PlaceDessin(rang, c.copy(x = if (deCote) large - c.x - c.l + m[3] - m[1] else c.x, y = if (deHaut) haute - c.y - c.h + m[0] - m[2] else c.y))
            }
        }
        return Disposition(large, haute, places)
    }

    /** L'espace intérieur et les bords d'un élément, en hauteur ou en largeur : sa taille ne descend jamais dessous. */
    private fun autour(t: BoiteDuStyle?, vertical: Boolean, largeur: Double?): Double {
        val p = t?.interieur(largeur, x) ?: return 0.0
        val a = if (vertical) 0 else 1
        val b = if (vertical) 2 else 3
        return p[a] + p[b] + (t.bords[a] + t.bords[b]) * x.z
    }

    /** Un élément à la largeur de son contenu, dans une place trop étroite : toute la place, mais jamais moins que son plus long mot. */
    private fun auContenu(i: Int, t: BoiteDuStyle?, place: Double): Double = max(max(0.0, place), if (t?.retient == true) 0.0 else sub[i].minimum(false, null))

    /** « min-width: auto », « min-height: auto » : un élément flexible ne rétrécit pas sous son contenu, sauf s'il défile ou se coupe. */
    private fun plancher(i: Int, t: BoiteDuStyle?, colonne: Boolean, fixe: Double?, travers: Double?): Double {
        if (t?.retient == true || (if (colonne) t?.hm else t?.lm) != null) return 0.0
        val contenu = sub[i].minimum(colonne, if (colonne) travers else null)
        return if (fixe != null) min(fixe, contenu) else contenu
    }

    /**
     * Comme en CSS : la place qui reste (ou qui manque) se partage selon flex-grow (ou flex-shrink et la base). Un élément qui
     * atteint sa largeur maximale ou minimale s'y arrête, et le reste va aux autres. Un bouton ne descend pas sous sa largeur
     * naturelle (« min-width: auto »).
     */
    private fun etirer(l: List<ItemFlex>, place: Double, colonne: Boolean, principal: Double?, croise: Double?) {
        fun autourDe(k: ItemFlex) = autour(k.t, colonne, if (colonne) croise else principal)
        fun bas(k: ItemFlex): Double = max(autourDe(k), (if (colonne) k.t?.hm else k.t?.lm)?.en(principal, x)
            ?: if (!colonne && k.t?.ins == true) k.base else k.plancher ?: plancher(k.rang, k.t, colonne, k.fixeP, k.fixeC ?: if (sub[k.rang].remplace && !k.etire) null else moins(croise, k.mc)).also { k.plancher = it })
        fun haut(k: ItemFlex): Double = (if (colonne) k.t?.hM else k.t?.lM)?.en(principal, x) ?: Double.POSITIVE_INFINITY
        val grandit = l.sumOf { it.base + it.mp } < place
        // Ce qui rétrécit est le contenu : l'espace intérieur et les bords n'y comptent pas.
        fun part(k: ItemFlex) = if (grandit) k.fg else k.fs * max(0.0, k.depart - autourDe(k))
        var libres = l.filter { part(it) > 0 }
        while (libres.isNotEmpty()) {
            var reste = place - l.sumOf { it.mp } - l.sumOf { if (it in libres) it.depart else it.taille }
            val parts = libres.sumOf { part(it) }
            // Des parts dont la somme est sous 1 (« flex-grow: .5 ») ne prennent que cette fraction de la place.
            if (grandit && parts < 1) reste *= parts
            if (if (grandit) reste <= 0 else reste >= 0) { for (k in libres) k.taille = k.depart } else for (k in libres) k.taille = k.depart + reste * part(k) / parts
            var depasse = 0.0
            val bornes = libres.associateWith { bas(it) to haut(it) }
            for (k in libres) {
                val voulue = k.taille
                val (mini, maxi) = bornes.getValue(k)
                k.taille = max(mini, min(maxi, max(0.0, voulue)))
                depasse += k.taille - voulue
            }
            // Trop donné : ceux qui sont à leur minimum s'arrêtent là ; trop peu : ceux qui sont à leur maximum.
            if (abs(depasse) < 0.001) return
            libres = libres.filter { val (mini, maxi) = bornes.getValue(it); if (depasse > 0) it.taille > mini else it.taille < maxi }
        }
    }

    // ─── Tableau ───

    /**
     * La largeur des colonnes d'un tableau, comme un navigateur la calcule : une colonne ne descend pas sous son plus long mot, garde la
     * largeur ou la part donnée à l'une de ses cellules, et la place en plus suit la largeur de son contenu. « place » absente : le contenu.
     */
    private fun largeursDesColonnes(rangees: List<List<ElementDessin>>, place: Double?): List<Double> {
        val n = rangees.maxOfOrNull { it.size } ?: 0
        val mini = DoubleArray(n)
        val maxi = DoubleArray(n)
        val fixe = BooleanArray(n)
        val part = arrayOfNulls<Double>(n)
        val figees = s.colonnesFixes && place != null
        for (r in if (figees) rangees.take(1) else rangees) r.forEachIndexed { k, e ->
            val t = e.style
            val pc = t?.la?.c
            val donnee = t?.la?.en(null, x)
            if (pc != null) part[k] = max(part[k] ?: 0.0, pc)
            if (figees) { if (donnee != null) { fixe[k] = true; maxi[k] = max(maxi[k], donnee) }; return@forEachIndexed }
            val etroite = max(if (t?.retient == true) 0.0 else e.minimum(false, null), t?.lm?.en(null, x) ?: 0.0)
            mini[k] = max(mini[k], etroite)
            if (donnee != null) fixe[k] = true
            maxi[k] = max(maxi[k], max(etroite, donnee ?: e.mesurer(null, null).l))
        }
        if (place == null) return maxi.toList()
        val l = maxi.copyOf()
        var reste = place
        for (k in 0 until n) part[k]?.let { l[k] = max(mini[k], place * it / 100); reste -= l[k] }
        val libres = (0 until n).filter { part[it] == null }
        val (donnees, autos) = libres.partition { fixe[it] }
        /** De leur contenu le plus étroit à leur contenu entier, au prorata de ce qui les sépare. */
        fun entre(lesquelles: List<Int>, place: Double) {
            val ecart = lesquelles.sumOf { maxi[it] - mini[it] }
            val k0 = if (ecart > 0) ((place - lesquelles.sumOf { mini[it] }) / ecart).coerceIn(0.0, 1.0) else 0.0
            for (k in lesquelles) l[k] = mini[k] + (maxi[k] - mini[k]) * k0
        }
        fun grandir(lesquelles: List<Int>, plus: Double) {
            val somme = lesquelles.sumOf { l[it] }
            for (k in lesquelles) l[k] += if (somme > 0) plus * l[k] / somme else plus / lesquelles.size
        }
        if (figees) {
            val plus = max(0.0, reste - donnees.sumOf { maxi[it] })
            if (autos.isNotEmpty()) for (k in autos) l[k] = plus / autos.size else if (libres.isNotEmpty()) grandir(donnees, plus) else if (n > 0) grandir((0 until n).toList(), reste)
        } else {
            val plus = reste - libres.sumOf { maxi[it] }
            if (plus >= 0) { if (n > 0) grandir(autos.ifEmpty { donnees.ifEmpty { (0 until n).toList() } }, plus) }
            else if (reste >= donnees.sumOf { maxi[it] } + autos.sumOf { mini[it] }) entre(autos, reste - donnees.sumOf { maxi[it] })
            else { for (k in autos) l[k] = mini[k]; entre(donnees, reste - autos.sumOf { mini[it] }) }
        }
        return l.toList()
    }

    /** « etroit » : la plus petite largeur que le tableau accepte. */
    private fun tableau(w: Double?, h: Double?, flot: List<Int>, etroit: Boolean): Disposition {
        val rangs = flot.filter { sub[it].style?.d == "rangee" }
        val rangees = rangs.associateWith { i -> sub[i].cellules().filter { it.style?.d != "none" && it.style?.ab != true } }
        val listes = rangs.map { rangees.getValue(it) }
        // « border-collapse: collapse » : deux traits voisins n'en font qu'un, et celui du bord se pose sur celui du tableau.
        val une = listes.firstOrNull()?.firstOrNull()?.style
        fun joint(a: Int, b: Int) = if (s.joints) min(une?.bords?.get(a) ?: 0.0, une?.bords?.get(b) ?: 0.0) * x.z else 0.0
        fun rentre(cote: Int) = if (s.joints) min(une?.bords?.get(cote) ?: 0.0, s.bords[cote]) * x.z else 0.0
        val ecartC = if (s.joints) -joint(1, 3) else (s.espaces?.get(0) ?: 0.0) * x.z
        val ecartL = if (s.joints) -joint(0, 2) else (s.espaces?.get(1) ?: 0.0) * x.z
        val bordC = if (s.joints) -rentre(3) else ecartC
        val bordL = if (s.joints) -rentre(0) else ecartL
        val autour = bordC + if (s.joints) -rentre(1) else ecartC
        val n = listes.maxOfOrNull { it.size } ?: 0
        val entreElles = max(0, n - 1) * ecartC
        if (etroit) {
            val seules = flot.filter { it !in rangees }.maxOfOrNull { sub[it].minimum(false, null) } ?: 0.0
            val colonnes = largeursDesColonnes(listes, if (s.colonnesFixes) null else 0.0)
            return Disposition(max(seules, colonnes.sum() + entreElles + if (n > 0) autour else 0.0), 0.0, emptyList())
        }
        val colonnes = ColonnesDessin(largeursDesColonnes(listes, w?.let { max(0.0, it - autour - entreElles) }), ecartC)
        val large = max(w ?: 0.0, colonnes.total + if (n > 0) autour else 0.0)
        val hautes = LinkedHashMap<Int, Double>()
        for (i in flot) {
            val t = sub[i].style
            if (i in rangees) {
                sub[i].poserColonnes(colonnes)
                hautes[i] = max(sub[i].mesurer(colonnes.total, null).h, t?.ha?.en(null, x) ?: 0.0)
            } else hautes[i] = sub[i].mesurer(large, t?.ha?.en(null, x)).h
        }
        // Une hauteur donnée au tableau : ses rangées la partagent au prorata de la leur.
        val ecartsL = if (rangs.isEmpty()) 0.0 else bordL + (rangs.size - 1) * ecartL + if (s.joints) -rentre(2) else ecartL
        val leurs = rangs.sumOf { hautes.getValue(it) }
        val plus = if (h != null) h - hautes.values.sum() - ecartsL else 0.0
        if (plus > 0 && leurs > 0) for (i in rangs) hautes[i] = hautes.getValue(i) * (1 + plus / leurs)
        val places = mutableListOf<PlaceDessin>()
        var y = 0.0
        var commence = false
        for (i in flot) {
            val haute = hautes.getValue(i)
            if (i in rangees) {
                y += if (commence) ecartL else bordL
                commence = true
                places += PlaceDessin(i, CadreDessin(bordC, y, colonnes.total, haute, colonnes = colonnes))
            } else places += PlaceDessin(i, CadreDessin(0.0, y, large, haute, true))
            y += haute
        }
        if (commence) y += if (s.joints) -rentre(2) else ecartL
        return Disposition(large, max(h ?: 0.0, y), places)
    }

    /** Une rangée de tableau : ses cellules ont la largeur de leur colonne, et toutes la même hauteur. */
    private fun rangee(h: Double?, flot: List<Int>): Disposition {
        val siennes = colonnes ?: ColonnesDessin(flot.map { sub[it].mesurer(null, null).l }, 0.0)
        val haute = h ?: flot.mapIndexed { k, i -> max(sub[i].mesurer(siennes.largeurs.getOrElse(k) { 0.0 }, null).h, sub[i].style?.ha?.en(null, x) ?: 0.0) }.maxOrNull() ?: 0.0
        var debut = 0.0
        val places = flot.mapIndexed { k, i ->
            val large = siennes.largeurs.getOrElse(k) { 0.0 }
            PlaceDessin(i, CadreDessin(debut, 0.0, large, haute, sub[i].style?.ha == null)).also { debut += large + siennes.ecart }
        }
        return Disposition(siennes.total, haute, places)
    }

    // ─── Grille ───

    /** Le nombre de colonnes qu'un élément demande : « span 2 », « 1 / 3 », ou une. */
    private fun largeDe(t: BoiteDuStyle?): Int = t?.gce?.let { if (it >= 1000) it / 1000 else if (it > 0) max(1, it - (t.gcs ?: (it - 1))) else 1 } ?: 1

    private class Case(val rang: Int, val t: BoiteDuStyle?, val c: Int, val nc: Int, val l: Int, val nl: Int)

    /**
     * Les colonnes « auto » d'une grille trop étroite, comme en CSS : chacune part de son contenu minimal, puis la place restante
     * se partage à parts égales, sans dépasser son contenu écrit sur une seule ligne.
     */
    private fun pistesAuto(minis: List<Double>, maxis: List<Double>, place: Double): List<Double> {
        val tailles = minis.zip(maxis) { a, b -> min(a, b) }.toMutableList()
        var reste = place - tailles.sum()
        var ouvertes = tailles.indices.filter { tailles[it] < max(minis[it], maxis[it]) }
        while (reste > 0.5 && ouvertes.isNotEmpty()) {
            val part = reste / ouvertes.size
            for (k in ouvertes) {
                val ajout = min(part, max(minis[k], maxis[k]) - tailles[k])
                tailles[k] += ajout
                reste -= ajout
            }
            ouvertes = ouvertes.filter { tailles[it] < max(minis[it], maxis[it]) - 0.5 }
        }
        return tailles
    }

    /** Les parts (« fr ») d'une grille. Une part trop petite pour son plancher s'y arrête, et les autres se partagent le reste. */
    private fun partager(tailles: DoubleArray, donnees: List<Int>, fr: (Int) -> Double, planchers: Map<Int, Double>, place: Double) {
        var libre = place
        val parts = donnees.toMutableList()
        while (parts.isNotEmpty()) {
            val unite = max(0.0, libre) / max(1.0, parts.sumOf(fr))
            val arretees = parts.filter { unite * fr(it) < planchers.getValue(it) }
            if (arretees.isEmpty()) { for (k in parts) tailles[k] = unite * fr(k); return }
            for (k in arretees) { tailles[k] = planchers.getValue(k); libre -= planchers.getValue(k); parts.remove(k) }
        }
    }

    private fun grille(w: Double?, h: Double?, flot: List<Int>): Disposition {
        val ecartC = s.ecart(false, w, x)
        val ecartL = s.ecart(true, h, x)
        val rien = PisteDessin()
        var pistes = s.co?.takeIf { it.isNotEmpty() } ?: listOf(rien)
        pistes[0].af?.let { af ->
            val mini = af * x.z
            var n = max(1, (((w ?: mini) + ecartC) / (mini + ecartC)).toInt())
            // « auto-fit » : les colonnes sans élément disparaissent, les autres prennent leur place.
            // « auto-fit » garde les colonnes occupées : toutes, si un élément va jusqu'à la dernière (« 1 / -1 »).
            if (pistes[0].ft && flot.none { (sub[it].style?.gce ?: 0) < 0 }) n = min(n, max(1, max(flot.sumOf { largeDe(sub[it].style) }, flot.maxOfOrNull { i -> sub[i].style?.gcs?.let { it - 1 + largeDe(sub[i].style) } ?: 0 } ?: 0)))
            pistes = List(n) { PisteDessin(fr = 1.0) }
        }
        val nc = pistes.size
        val cases = mutableListOf<Case>()
        val occupe = HashSet<Pair<Int, Int>>()
        var cl = 0
        var cc = 0
        // Comme un navigateur : d'abord les places entières, puis les rangées choisies, puis les autres, dans l'ordre.
        for (i in flot.sortedBy { val t = sub[it].style; if (t?.grs == null) 2 else if (t.gcs == null) 1 else 0 }) {
            val t = sub[i].style
            val debutC = t?.gcs?.minus(1)
            val debutL = t?.grs?.minus(1)
            var nC = 1
            t?.gce?.let { fin -> nC = if (fin >= 1000) fin / 1000 else if (fin == -1) nc - (debutC ?: 0) else if (fin < 0) max(1, nc + fin + 1 - (debutC ?: 0)) else max(1, fin - 1 - (debutC ?: 0)) }
            nC = nC.coerceIn(1, nc)
            val nL = t?.gre?.let { bas -> if (bas >= 1000) bas / 1000 else max(1, bas - 1 - (debutL ?: 0)) } ?: 1
            // « dense » : chaque case cherche la première place libre depuis le début.
            var l = debutL ?: if (s.dn) 0 else cl
            var c = debutC ?: if (s.dn || debutL != null) 0 else cc
            // Une colonne déjà passée : la rangée suivante.
            if (debutL == null && debutC != null && debutC < cc && !s.dn) l++
            if (debutC == null) {
                while (c + nC > nc || (0 until nC).any { (l to c + it) in occupe }) if (c + nC > nc) { c = 0; l++ } else c++
            } else if (debutL == null) while ((l to c) in occupe) l++
            for (a in 0 until nL) for (b in 0 until nC) occupe += (l + a) to (c + b)
            cases += Case(i, t, c, nC, l, nL)
            if (debutL == null) { cl = l; cc = c + nC }
        }
        // Les colonnes.
        val largeurs = DoubleArray(nc)
        var totalFr = 0.0
        for (k in 0 until nc) {
            // « minmax(320px, 600px) » part de son minimum.
            val fixe = pistes[k].m?.en(w, x)
            if (fixe != null) largeurs[k] = max(0.0, if (w == null) fixe else pistes[k].mi?.en(w, x) ?: fixe) else pistes[k].fr?.let { totalFr += it }
        }
        fun seules(k: Int) = cases.filter { it.c == k && it.nc == 1 }
        fun contenu(k: Int, dans: Double?): Double = seules(k).maxOfOrNull { c -> val m = marges(c.t, w); (c.t?.la?.en(null, x) ?: sub[c.rang].mesurer(dans, null).l) + m[1] + m[3] } ?: 0.0
        // Ce que le contenu d'une colonne demande au moins : rien s'il défile ou se coupe, sinon son plus long mot.
        fun contenuMinimal(k: Int): Double = seules(k).maxOfOrNull { c ->
            val m = marges(c.t, w)
            (c.t?.lm?.en(null, x) ?: if (c.t?.retient == true) 0.0 else c.t?.la?.en(null, x) ?: sub[c.rang].minimum(false, null)) + m[1] + m[3]
        } ?: 0.0
        for (k in 0 until nc) if (pistes[k].m == null && pistes[k].fr == null) largeurs[k] = max(contenu(k, null), pistes[k].mi?.en(w, x) ?: 0.0)
        val ecartsC = (nc - 1) * ecartC
        // Un élément sur plusieurs colonnes « auto » leur demande sa largeur, dans la place qui reste : à celles qui n'ont rien à elles, sinon à parts égales.
        for (c in cases.filter { it.nc > 1 }.sortedBy { it.nc }) {
            val siennes = (c.c until c.c + c.nc).toList()
            val autosDici = siennes.filter { pistes[it].m == null }
            if (autosDici.isEmpty() || siennes.any { pistes[it].fr != null }) continue
            val m = marges(c.t, w)
            var voulue = (c.t?.la?.en(null, x) ?: sub[c.rang].mesurer(null, null).l) + m[1] + m[3] - siennes.sumOf { largeurs[it] } - (c.nc - 1) * ecartC
            if (w != null) voulue = min(voulue, w - ecartsC - largeurs.sum())
            val pour = autosDici.filter { seules(it).isEmpty() }.ifEmpty { autosDici }
            if (voulue > 0) for (k in pour) largeurs[k] += voulue / pour.size
        }
        if (w != null) {
            // Une part (« 1fr ») garde la place de son contenu, ou le minimum que « minmax(…) » lui donne.
            val parts = (0 until nc).filter { pistes[it].m == null && pistes[it].fr != null }
            val planchers = parts.associateWith { k -> pistes[k].mi?.let { max(0.0, it.en(w, x) ?: 0.0) } ?: contenuMinimal(k) }
            // Les pistes bornées grandissent d'abord, à parts égales, jusqu'à leur maximum.
            val bornees = (0 until nc).filter { pistes[it].mi != null && pistes[it].m != null }.associateWith { pistes[it].m!!.en(w, x) ?: 0.0 }
            var aPrendre = w - ecartsC - largeurs.sum() - planchers.values.sum()
            var ouvertes = bornees.keys.filter { largeurs[it] < bornees.getValue(it) }
            while (aPrendre > 0.01 && ouvertes.isNotEmpty()) {
                val part = aPrendre / ouvertes.size
                for (k in ouvertes) { val ajout = min(part, bornees.getValue(k) - largeurs[k]); largeurs[k] += ajout; aPrendre -= ajout }
                ouvertes = ouvertes.filter { largeurs[it] < bornees.getValue(it) - 0.001 }
            }
            val libre = w - ecartsC - largeurs.sum()
            val autos = (0 until nc).filter { pistes[it].m == null && pistes[it].fr == null }
            if (totalFr > 0) partager(largeurs, parts, { pistes[it].fr!! }, planchers, libre)
            else if (libre > 0 && (s.jc == null || s.jc == "x")) for (k in autos) largeurs[k] += libre / autos.size
            else if (libre < 0) {
                // Trop large : comme en CSS, une piste « auto » se resserre vers son contenu minimal pour tenir dans la place.
                val reste = max(0.0, w - ecartsC - (0 until nc).filter { pistes[it].m != null }.sumOf { largeurs[it] })
                pistesAuto(autos.map { contenuMinimal(it) }, autos.map { largeurs[it] }, reste).forEachIndexed { i, v -> largeurs[autos[i]] = v }
            }
        } else if (totalFr > 0) for (k in 0 until nc) if (pistes[k].fr != null) largeurs[k] = contenu(k, null)
        // Les rangées.
        val definies = s.ro ?: emptyList()
        val hauteurs = DoubleArray(max(cases.maxOfOrNull { it.l + it.nl } ?: 0, definies.size))
        // Une rangée au-delà de grid-template-rows : grid-auto-rows, en boucle.
        fun piste(k: Int): PisteDessin = definies.getOrNull(k) ?: s.ra?.takeIf { it.isNotEmpty() }?.let { it[(k - definies.size) % it.size] } ?: rien
        fun largeurCase(c: Case) = (c.c until c.c + c.nc).sumOf { largeurs[it] } + (c.nc - 1) * ecartC
        // La largeur bornée compte dans la hauteur : un texte arrêté à la moitié de sa case prend plus de lignes. « case » : ce que visent les pourcentages.
        fun tailleItem(c: Case, lc: Double, case: Double): TailleDessin {
            val fw = c.t?.la?.en(case, x)
            val fh = c.t?.ha?.en(null, x)
            fun large(v: Double) = if (c.t == null) v else borner(v, c.t.lm, c.t.lM, case)
            if (fw != null) return sub[c.rang].mesurer(fw, fh)
            if ((c.t?.js ?: s.ji ?: if (sub[c.rang].remplace) "s" else "x") == "x" && c.t?.lk == null) return sub[c.rang].mesurer(large(max(0.0, lc)), fh)
            val t = sub[c.rang].mesurer(null, fh)
            val voulue = large(min(t.l, lc))
            return if (voulue != t.l) sub[c.rang].mesurer(voulue, fh) else t
        }
        // La hauteur du contenu d'une rangée ; « au moins » : rien pour ce qui défile ou se coupe.
        fun hauteurContenu(k: Int, auMoins: Boolean): Double = cases.filter { it.l == k && it.nl == 1 }.maxOfOrNull { c ->
            val m = marges(c.t, w)
            val mini = if (auMoins) c.t?.hm?.en(null, x) else null
            (mini ?: if (auMoins && c.t?.retient == true) 0.0 else tailleItem(c, max(0.0, largeurCase(c) - m[1] - m[3]), largeurCase(c)).h) + m[0] + m[2]
        } ?: 0.0
        for (k in hauteurs.indices) {
            val p = piste(k)
            val fixe = p.m?.en(h, x)
            if (fixe != null) { hauteurs[k] = fixe; continue }
            if (p.fr != null && h != null) continue
            hauteurs[k] = max(hauteurContenu(k, false), p.mi?.en(h, x) ?: 0.0)
        }
        val ecartsL = max(0, hauteurs.size - 1) * ecartL
        if (h != null) {
            val frs = hauteurs.indices.filter { piste(it).fr != null }
            val libre = h - ecartsL - hauteurs.sum()
            if (frs.isNotEmpty()) partager(hauteurs, frs, { piste(it).fr!! }, frs.associateWith { k -> piste(k).mi?.let { max(0.0, it.en(h, x) ?: 0.0) } ?: hauteurContenu(k, true) }, libre)
            else if (libre > 0 && (s.ac ?: "x") == "x") {
                val autos = hauteurs.indices.filter { piste(it).m == null }
                for (k in autos) hauteurs[k] += libre / autos.size
            }
        }
        // « justify-content », « align-content » : la grille entière dans la place qui reste.
        fun decalage(sens: String?, reste: Double) = when (sens) { "c" -> reste / 2; "e" -> reste; else -> 0.0 }
        val dx = if (w != null) decalage(s.jc, w - ecartsC - largeurs.sum()) else 0.0
        val dy = if (h != null) decalage(s.ac, h - ecartsL - hauteurs.sum()) else 0.0
        val places = mutableListOf<PlaceDessin>()
        for (c in cases) {
            val lc = largeurCase(c)
            val hc = (c.l until c.l + c.nl).sumOf { hauteurs[it] } + (c.nl - 1) * ecartL
            val m = marges(c.t, lc)
            val px = dx + (0 until c.c).sumOf { largeurs[it] } + c.c * ecartC
            val py = dy + (0 until c.l).sumOf { hauteurs[it] } + c.l * ecartL
            // Une image ne s'étire dans sa case que si le CSS le demande.
            val debut = if (sub[c.rang].remplace) "s" else "x"
            val enL = (c.t?.js ?: s.ji ?: debut).let { if (it == "x" && c.t?.lk != null) "s" else it }
            val enH = c.t?.alignSelf ?: s.ai ?: debut
            val dispoL = max(0.0, lc - m[1] - m[3])
            val dispoH = max(0.0, hc - m[0] - m[2])
            val fw = c.t?.la?.en(lc, x)
            val fh = c.t?.ha?.en(hc, x)
            var tw = fw ?: dispoL
            var th = fh ?: dispoH
            val sansStyle = c.t == null
            if ((enL != "x" && fw == null) || sansStyle) {
                var t = sub[c.rang].mesurer(null, fh)
                if (t.l > dispoL) t = sub[c.rang].mesurer(dispoL, fh)
                tw = t.l
                if (sansStyle && enH == "x") th = t.h
            }
            // Une largeur maximale s'applique aussi à un élément étiré : il reste alors au début de sa case.
            if (fw == null && c.t != null) tw = borner(tw, c.t.lm, c.t.lM, lc)
            if (enH != "x" && fh == null) th = sub[c.rang].mesurer(tw, null).h
            val ou = if (sansStyle && enL == "x") aligne else enL
            val ox = if (auto(c.t, 3)) (if (auto(c.t, 1)) (dispoL - tw) / 2 else dispoL - tw) else decalage(ou, dispoL - tw)
            val oy = if (auto(c.t, 0)) (if (auto(c.t, 2)) (dispoH - th) / 2 else dispoH - th) else decalage(enH, dispoH - th)
            places += PlaceDessin(c.rang, CadreDessin(px + m[3] + ox, py + m[0] + oy, tw, th, enH != "x" && fh == null))
        }
        return Disposition(w ?: (largeurs.sum() + ecartsC), h ?: (hauteurs.sum() + ecartsL), places)
    }

    /**
     * Sans « left » ni « right » (ou sans « top » ni « bottom »), un élément absolu garde la place qu'il aurait seul dans sa boîte :
     * alignée par une rangée, une colonne ou une grille ; sous le bloc d'avant dans le flot.
     */
    private fun placeSeule(t: BoiteDuStyle, flot: List<PlaceDessin>, i: Int, r: CadreDessin, m: DoubleArray, w: Double, h: Double, cadre: CadreDessin): Pair<Double, Double> {
        fun poser(mot: String?, debut: Double, place: Double, taille: Double, avant: Double, apres: Double) = when (mot) {
            "e" -> debut + place - taille - apres
            "c", "a", "v" -> debut + avant + (place - taille - avant - apres) / 2
            else -> debut + avant
        }
        val enTravers = t.alignSelf ?: s.ai
        // Dans une grille, sa case est tout le cadre, marges intérieures comprises.
        if (s.d == "grid") return Pair(poser(t.js ?: s.ji, cadre.x, cadre.l, w, m[3], m[1]), poser(enTravers, cadre.y, cadre.h, h, m[0], m[2]))
        if (s.d == "flex") return if (s.col) Pair(poser(enTravers, r.x, r.l, w, m[3], m[1]), poser(s.jc, r.y, r.h, h, m[0], m[2])) else Pair(poser(s.jc, r.x, r.l, w, m[3], m[1]), poser(enTravers, r.y, r.h, h, m[0], m[2]))
        val avant = flot.filter { it.rang < i }.maxByOrNull { it.rang }?.takeIf { sub[it.rang].style?.ix != true && sub[it.rang].style != null }
        val sous = avant?.let { it.cadre.y + it.cadre.h + marges(sub[it.rang].style, r.l)[2] } ?: r.y
        return Pair(r.x + m[3], sous + m[0])
    }

    // ─── Placement absolu : par rapport à la boîte, marges intérieures comprises ───

    private fun placerAbsolus(places: MutableList<PlaceDessin>, l: Double, hauteur: Double, bd: DoubleArray, dedans: CadreDessin) {
        val flot = places.toList()
        for (i in sub.indices) {
            val t = sub[i].style ?: continue
            if (!t.ab || t.d == "none") continue
            // « position: fixed » : mesuré dans l'écran ; la page l'y pose.
            val bw = if (t.fx) x.vueL else l - bd[1] - bd[3]
            val bh = if (t.fx) x.vueH else hauteur - bd[0] - bd[2]
            // « top: anchor(bottom) » : l'élément nommé, déjà placé dans cette boîte ; ses bords se mesurent depuis le même coin que les siens.
            val contre = if (t.fx || t.ancre == null) null else flot.lastOrNull { sub[it.rang].style?.nomDAncre == t.ancre }?.cadre?.let { it.copy(x = it.x - bd[3], y = it.y - bd[0]) }
            fun part(cote: Int) = if (contre == null) null else t.partsDAncre?.get(cote)
            val g = t.le?.en(bw, x).let { v -> part(3)?.let { contre!!.x + it * contre.l + (v ?: 0.0) } ?: v }
            val d = t.ri?.en(bw, x).let { v -> part(1)?.let { bw - contre!!.x - it * contre.l + (v ?: 0.0) } ?: v }
            val haut = t.to?.en(bh, x).let { v -> part(0)?.let { contre!!.y + it * contre.h + (v ?: 0.0) } ?: v }
            val bas = t.bo?.en(bh, x).let { v -> part(2)?.let { bh - contre!!.y - it * contre.h + (v ?: 0.0) } ?: v }
            val m = marges(t, bw)
            val la = contre?.let { TailleDessin(it.l, it.h) }
            val miniL = t.selonLAncre("lm", t.lm, bw, x, la) ?: 0.0
            val miniH = t.selonLAncre("hm", t.hm, bh, x, la) ?: 0.0
            var tw = t.selonLAncre("la", t.la, bw, x, la)
            var th = t.selonLAncre("ha", t.ha, bh, x, la)
            // Les marges « auto » d'un élément tenu des deux côtés se partagent la place : il est centré.
            val centreL = (tw != null || t.lk != null) && g != null && d != null && auto(t, 3) && auto(t, 1)
            val centreH = th != null && haut != null && bas != null && auto(t, 0) && auto(t, 2)
            if (tw == null && t.lk == null && g != null && d != null) tw = max(0.0, bw - g - d - m[1] - m[3])
            if (th == null && haut != null && bas != null) th = max(0.0, bh - haut - bas - m[0] - m[2])
            tw?.let { tw = max(borner(it, null, t.lM, bw), miniL) }
            th?.let { th = max(borner(it, null, t.hM, bh), miniH) }
            var mesure = sub[i].mesurer(tw, th)
            // Rétrécie à son contenu, comme un navigateur, dans la place qui reste ; arrondie au point supérieur, le texte ne se coupe pas.
            if (tw == null) {
                val reste = max(0.0, bw - (g ?: 0.0) - (d ?: 0.0) - m[1] - m[3])
                // Un texte qui ne va pas à la ligne ne descend pas sous sa largeur : il dépasse, il ne se coupe pas.
                if (mesure.l > reste && !t.sansRetour) mesure = sub[i].mesurer(reste, th)
                val bornee = max(borner(mesure.l, null, t.lM, bw), miniL)
                if (bornee != mesure.l) mesure = sub[i].mesurer(bornee, th)
            }
            val w = tw ?: ceil(mesure.l - 0.001)
            val h = th ?: max(mesure.h, miniH)
            val seule = placeSeule(t, flot, i, dedans, m, w, h, CadreDessin(bd[3], bd[0], l - bd[1] - bd[3], hauteur - bd[0] - bd[2]))
            val px = if (centreL) g!! + (bw - g - d!! - w) / 2 + bd[3] else if (g != null) g + m[3] + bd[3] else if (d != null) bw - d - w - m[1] + bd[3] else seule.first
            val py = if (centreH) haut!! + (bh - haut - bas!! - h) / 2 + bd[0] else if (haut != null) haut + m[0] + bd[0] else if (bas != null) bh - bas - h - m[2] + bd[0] else seule.second
            places += PlaceDessin(i, CadreDessin(px, py, w, h, th == null))
        }
    }
}
`;
