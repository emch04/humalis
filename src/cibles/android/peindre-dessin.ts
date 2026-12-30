/** « dessinee pour » sur Android : les styles, les fonds, les bords, les ombres et les dessins (PeindreDessin.kt), peints par Compose. */
export const PEINDRE_DESSIN_KT = String.raw`// Produit par Humalis : ce que le CSS d'une page « dessinee pour » peint, avec Compose.
package PAQUET

import android.graphics.BlurMaskFilter
import android.os.Build
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.ClipOp
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.LinearGradientShader
import androidx.compose.ui.graphics.Outline
import androidx.compose.ui.graphics.Paint
import androidx.compose.ui.graphics.Path
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.ui.graphics.PathFillType
import androidx.compose.ui.graphics.PathOperation
import androidx.compose.ui.graphics.RadialGradientShader
import androidx.compose.ui.graphics.Shader
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.ShaderBrush
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.asAndroidPath
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.text.PlatformTextStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.LineHeightStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.sp
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt

// ─── L'allure d'un style ───

class ImageFondDessin(val n: String, val s: String?, val w: MesureDessin?, val h: MesureDessin?, val x: MesureDessin, val y: MesureDessin) {
    /** La place d'une image de fond, comme « background-size » et « background-position » la décrivent. */
    fun cadre(image: Size, r: Rect, x: ContexteDessin): Rect {
        if (image.width <= 0 || image.height <= 0) return Rect.Zero
        var l = image.width * x.z
        var ha = image.height * x.z
        val large = w?.en(r.width.toDouble(), x)
        val haute = h?.en(r.height.toDouble(), x)
        if (s == "cover" || s == "contain") {
            val a = r.width / image.width
            val b = r.height / image.height
            val k = (if (s == "cover") max(a, b) else min(a, b)).toDouble()
            l = image.width * k
            ha = image.height * k
        } else if (large != null) { l = large; ha = haute ?: (large * image.height / image.width) } else if (haute != null) { l = haute * image.width / image.height; ha = haute }
        val gauche = r.left + (this.x.en(r.width - l, x) ?: 0.0)
        val haut = r.top + (y.en(r.height - ha, x) ?: 0.0)
        return Rect(gauche.toFloat(), haut.toFloat(), (gauche + l).toFloat(), (haut + ha).toFloat())
    }
}
/** Un arrêt d'un dégradé : une part de sa longueur, et des pixels. */
class ArretDessin(val c: Color, val p: Double, val q: Double)
/** La taille et la place d'une couche de dégradé qui ne remplit pas sa boîte. */
class TuileDessin(val w: MesureDessin?, val h: MesureDessin?, val x: MesureDessin, val y: MesureDessin) {
    fun cadre(r: Rect, c: ContexteDessin): Rect {
        val l = max(0.0, w?.en(r.width.toDouble(), c) ?: r.width.toDouble())
        val ha = max(0.0, h?.en(r.height.toDouble(), c) ?: r.height.toDouble())
        val gauche = r.left + (x.en(r.width - l, c) ?: 0.0)
        val haut = r.top + (y.en(r.height - ha, c) ?: 0.0)
        return Rect(gauche.toFloat(), haut.toFloat(), (gauche + l).toFloat(), (haut + ha).toFloat())
    }
}
/** Une couche de fond : une couleur, un dégradé (linéaire, radial, en cercle) ou une image. */
class FondDessin(val c: Color?, val angle: Double = 0.0, val lineaire: List<ArretDessin>? = null, val radial: DoubleArray? = null, val arretsRadial: List<ArretDessin>? = null, val image: ImageFondDessin? = null, val cercle: Boolean = false, val tuile: TuileDessin? = null)
class OmbreDessin(val x: Double, val y: Double, val flou: Double, val etendue: Double, val c: Color, val dedans: Boolean)

class TrajetDessin(val de: Double, val a: Double, val echelle: DoubleArray?, val opacite: DoubleArray?, val descente: List<MesureDessin>?, val fond: List<Color>?, val la: Double?, val ha: Double?, val ox: Double, val oy: Double) {
    /** Vrai s'il change le dessin de l'élément, sans toucher à sa taille. */
    val peint: Boolean get() = echelle != null || opacite != null || descente != null
    /** La part du chemin faite, de 0 à 1. */
    fun part(defile: Int, z: Double): Double = ((defile / z - de) / (a - de)).coerceIn(0.0, 1.0)
}

/** « animation: arriver .4s ease .5s backwards » : où en est l'élément après ce temps, en secondes. */
class AnimationDessin(j: JSONObject) {
    private val duree = j.optDouble("d")
    private val attente = j.optDouble("r", 0.0)
    private val courbe = (j.optJSONArray("c") ?: JSONArray("[0.25,0.1,0.25,1]")).let { c -> CubicBezierEasing(c.optDouble(0).toFloat(), c.optDouble(1).toFloat(), c.optDouble(2).toFloat(), c.optDouble(3).toFloat()) }
    /** Combien de fois ; 0 : sans fin. */
    val fois = j.optDouble("n", 1.0)
    private val sens = j.optString("v")
    private val garde = j.optString("f")
    private val etapes = j.getJSONArray("e").let { l -> (0 until l.length()).map { l.getJSONObject(it) }.map { it.optDouble("p") to it.getJSONObject("s") } }
    fun finie(temps: Double) = fois > 0 && temps >= attente + duree * fois
    fun a(temps: Double, repos: StyleDessine): StyleDessine {
        if (temps < attente && garde != "backwards" && garde != "both") return repos
        if (finie(temps) && garde != "forwards" && garde != "both") return repos
        val fait = max(0.0, (temps - attente) / duree).let { if (fois > 0) min(it, fois) else it }
        // La fin d'un tour entier appartient à ce tour, pas au suivant.
        val tour = if (fois > 0 && fait >= fois) max(0.0, kotlin.math.ceil(fait) - 1).toInt() else fait.toInt()
        val inverse = (sens == "reverse" || sens == "alternate-reverse") != ((sens == "alternate" || sens == "alternate-reverse") && tour % 2 == 1)
        val part = (fait - tour).let { if (inverse) 1 - it else it }
        val k = etapes.indexOfLast { it.first <= part }.coerceIn(0, max(0, etapes.size - 2))
        val (de, vers) = etapes[k] to etapes[min(k + 1, etapes.size - 1)]
        val ici = if (vers.first > de.first) ((part - de.first) / (vers.first - de.first)).coerceIn(0.0, 1.0) else 1.0
        // La courbe suit le sens du tour : elle part toujours de l'étape que l'on quitte.
        val doux = if (inverse) 1 - courbe.transform((1 - ici).toFloat()) else courbe.transform(ici.toFloat())
        return StyleDessine(entreStyles(de.second, vers.second, doux.toDouble()))
    }
}

class TransitionDessin(val duree: Double, val attente: Double, val courbe: FloatArray)

private fun JSONArray.objets(): List<JSONObject> = (0 until length()).mapNotNull { optJSONObject(it) }
internal fun couleurDessin(lu: Any?): Color? {
    val c = lu as? JSONArray ?: return null
    fun n(i: Int) = c.optDouble(i, if (i == 3) 1.0 else 0.0).toFloat().coerceIn(0f, 1f)
    return Color(n(0), n(1), n(2), n(3))
}
private fun JSONObject.mesure(nom: String): MesureDessin = MesureDessin.lire(opt(nom)) ?: MesureDessin()

/** Un style du CSS : sa place dans la page (BoiteDuStyle) et ce qu'il peint. */
class StyleDessine(val j: JSONObject) : BoiteDuStyle(j) {
    val fonds: List<FondDessin> = j.optJSONArray("fo")?.objets()?.map(::fond) ?: emptyList()
    val ombres: List<OmbreDessin> = j.optJSONArray("om")?.objets()?.map { OmbreDessin(it.optDouble("x"), it.optDouble("y"), it.optDouble("f"), it.optDouble("e"), couleurDessin(it.opt("c")) ?: Color.Transparent, it.vrai("i")) } ?: emptyList()
    /** Les rayons des quatre coins, depuis le haut à gauche. */
    val coins: DoubleArray = j.optJSONArray("ar")?.nombres()?.copyOf(4) ?: DoubleArray(4)
    val bordsC: List<Color> = List(4) { i -> couleurDessin((j.optJSONArray("bd")?.opt(i) as? JSONArray)?.opt(1)) ?: Color.Transparent }
    val contour: List<Pair<MesureDessin, MesureDessin>>? = j.optJSONArray("po")?.let { l -> (0 until l.length()).map { i -> val p = l.optJSONArray(i); (MesureDessin.lire(p?.opt(0)) ?: MesureDessin()) to (MesureDessin.lire(p?.opt(1)) ?: MesureDessin()) } }
    val placeIcone: ImageFondDessin? = j.optJSONObject("fip")?.let(::image)
    /** « mask-image » fait d'un dégradé : il efface ce qui est peint. */
    val voile: FondDessin? = j.optJSONObject("mk")?.let(::fond)
    val masque = j.nombre("ic")?.toInt(); val iconeFond = j.nombre("fi")?.toInt(); val lignes = j.nombre("lc")?.toInt()
    val opacite = j.nombre("op"); val plan = j.nombre("z"); val rotation = j.nombre("ro2") ?: 0.0
    /** « animation » : ses étapes, des styles entiers. */
    val animation: AnimationDessin? by lazy { j.optJSONObject("ka")?.let(::AnimationDessin) }
    /** « backdrop-filter: blur(…) » : le rayon du flou de ce qui est derrière. */
    val flou = j.nombre("bl")
    /** « appearance: auto » : un bouton « enfonce » devient l'interrupteur du système. */
    val systeme = j.vrai("sys")
    /** Le même style quand rien ne peut être flouté : un fond presque opaque garde le texte lisible. */
    val sansFlou: StyleDessine by lazy {
        val f = j.optJSONArray("fo") ?: return@lazy this
        avec("bl" to null, "fo" to JSONArray(f.toString()).also { l -> for (c in l.objets()) c.optJSONArray("c")?.let { k -> if (k.optDouble(3, 1.0) > 0.3) k.put(3, max(0.95, k.optDouble(3, 1.0))) } })
    }
    /** « scale(…) », et son point fixe en pour cent. */
    val echelle: DoubleArray? = j.optJSONArray("ec")?.let { doubleArrayOf(it.optDouble(0, 1.0), it.optDouble(1, 1.0)) }
    val pointFixe: DoubleArray? = j.optJSONArray("oo")?.let { doubleArrayOf(it.optDouble(0, 50.0), it.optDouble(1, 50.0)) }
    /** « transition » : la durée, l'attente et la courbe d'un changement de style. */
    val transition: TransitionDessin? = j.optJSONObject("tn")?.let { t -> TransitionDessin(t.optDouble("d"), t.optDouble("r", 0.0), t.optJSONArray("c")?.let { c -> FloatArray(4) { i -> c.optDouble(i).toFloat() } } ?: floatArrayOf(0.25f, 0.1f, 0.25f, 1f)) }
    val cache = j.vrai("cach"); val traverse = j.vrai("pe")
    /** Il peint quelque chose : un fond, un trait, une ombre, une icône. */
    val seVoit get() = fonds.isNotEmpty() || ombres.isNotEmpty() || masque != null || iconeFond != null || bords.any { it > 0 }
    val ajustement = j.mot("of"); val trait = j.mot("td")
    val indice = couleurDessin(j.opt("ph")); val accent = couleurDessin(j.opt("aa"))
    /** La couleur de la valeur d'une barre de progression. */
    val valeur = couleurDessin(j.opt("pv"))
    /** « appearance: none » d'une liste : le site dessine sa flèche ; « field-sizing: content » : la zone a la hauteur de son texte. */
    val sansAllure = j.vrai("an"); val auContenu = j.vrai("au")
    /** Le trait et le remplissage d'une partie de graphique (« stroke », « stroke-width », « fill »). */
    val contourTrait = couleurDessin(j.opt("st")); val epaisseurTrait = j.nombre("sw"); val traitFixe = j.vrai("ve"); val remplissage = couleurDessin(j.opt("fl"))
    // Le texte.
    val taille = j.nombre("t") ?: 16.0; val graisse = j.nombre("g") ?: 400.0; val espacement = j.nombre("tr") ?: 0.0
    val interligne = j.nombre("li"); val hauteurLigne = j.nombre("lp")
    val famille = j.mot("f"); val casse = j.mot("cas"); val encre = couleurDessin(j.opt("c")) ?: Color.Black
    val uneLigne = j.vrai("nw"); val points = j.vrai("el"); val italique = j.vrai("it"); val tabulaire = j.vrai("nb")

    /** « animation-timeline: scroll() » : ce que l'élément devient pendant que la page défile de « de » à « a » points. */
    val auDefilement: TrajetDessin? = j.optJSONObject("dz")?.let { t ->
        fun deux(nom: String) = t.optJSONArray(nom)?.let { doubleArrayOf(it.optDouble(0), it.optDouble(1)) }
        TrajetDessin(t.optDouble("de"), t.optDouble("a"), deux("sc"), deux("op"), t.optJSONArray("ty")?.let { l -> (0..1).map { MesureDessin.lire(l.opt(it)) ?: MesureDessin() } }, t.optJSONArray("fo")?.let { l -> (0..1).map { couleurDessin(l.opt(it)) ?: Color.Transparent } }, t.nombre("la"), t.nombre("ha"), t.optDouble("ox", 50.0), t.optDouble("oy", 50.0))
    }

    /** L'élément n'est pas dans la page (« display: none »). */
    val absent: Boolean get() = d == "none"

    /** Le même style, sauf ces valeurs ; rien : la valeur s'en va. */
    fun avec(vararg changes: Pair<String, Any?>): StyleDessine = StyleDessine(JSONObject(j.toString()).apply { for ((nom, v) in changes) if (v == null) remove(nom) else put(nom, v) })

    private var ecrite: Pair<Double, TextStyle>? = null
    /** Son texte, en pixels de l'écran ; « e » : ceux d'un point du CSS, à la taille de texte que la personne a choisie. */
    fun ecriture(e: Double): TextStyle {
        ecrite?.let { if (it.first == e) return it.second }
        fun u(v: Double): TextUnit = (v * e).toFloat().sp
        val style = TextStyle(
            color = encre, fontSize = u(max(0.1, taille)), fontWeight = FontWeight(graisse.toInt().coerceIn(1, 1000)), fontStyle = if (italique) FontStyle.Italic else FontStyle.Normal,
            fontFamily = famille?.let { StylesDessines.familles[it] } ?: StylesDessines.familles[""] ?: FontFamily.Default,
            letterSpacing = if (espacement == 0.0) TextUnit.Unspecified else u(espacement),
            lineHeight = hauteurLigne?.let(::u) ?: interligne?.let { u(it * taille) } ?: TextUnit.Unspecified,
            lineHeightStyle = LineHeightStyle(LineHeightStyle.Alignment.Center, LineHeightStyle.Trim.None),
            platformStyle = PlatformTextStyle(includeFontPadding = false),
            textAlign = when (ta) { "c" -> TextAlign.Center; "e" -> TextAlign.End; else -> TextAlign.Start },
            textDecoration = when (trait) { "u" -> TextDecoration.Underline; "b" -> TextDecoration.LineThrough; else -> null },
            fontFeatureSettings = if (tabulaire) "tnum" else null,
        )
        ecrite = e to style
        return style
    }
    fun selonLaCasse(texte: String): String = when (casse) { "u" -> texte.uppercase(); "l" -> texte.lowercase(); "m" -> motsEnCapitale(texte); else -> texte }
    /** « capitalize » : la première lettre de chaque mot, sans toucher aux autres. */
    private fun motsEnCapitale(texte: String): String { var debut = true; return buildString { for (c in texte) { append(if (debut && c.isLetter()) c.uppercase() else c.toString()); debut = c.isWhitespace() || (debut && !c.isLetterOrDigit()) } } }

    companion object {
        fun lire(json: String) = StyleDessine(JSONObject(json))
        val racine = lire("{\"d\":\"block\"}")
        val plein = lire("{\"d\":\"block\",\"la\":{\"c\":100},\"ha\":{\"c\":100}}")
        val ligne = lire("{\"d\":\"block\"}")
        /** Une photo qui remplit sa boîte (celle d'un avatar). */
        val photo = lire("{\"d\":\"block\",\"la\":{\"c\":100},\"ha\":{\"c\":100},\"of\":\"cover\"}")
        val absent = lire("{\"d\":\"none\"}")

        private fun arrets(l: JSONArray?): List<ArretDessin> = l?.objets()?.map { ArretDessin(couleurDessin(it.opt("c")) ?: Color.Transparent, it.nombre("p") ?: 0.0, it.nombre("q") ?: 0.0) } ?: emptyList()
        private fun image(i: JSONObject) = ImageFondDessin(i.mot("n") ?: "", i.mot("s"), MesureDessin.lire(i.opt("w")), MesureDessin.lire(i.opt("h")), i.mesure("x"), i.mesure("y"))
        private fun fond(f: JSONObject): FondDessin {
            val l = f.optJSONObject("l")
            val r = f.optJSONObject("r")
            return FondDessin(
                couleurDessin(f.opt("c")), l?.nombre("a") ?: 0.0, l?.let { arrets(it.optJSONArray("s")) }, r?.let { doubleArrayOf(it.optDouble("x"), it.optDouble("y"), it.optDouble("rx"), it.optDouble("ry"), it.optDouble("px", 0.0), it.optDouble("py", 0.0)) }, r?.let { arrets(it.optJSONArray("s")) },
                f.optJSONObject("im")?.let(::image), r?.vrai("ci") == true, f.optJSONObject("t")?.let { TuileDessin(MesureDessin.lire(it.opt("w")), MesureDessin.lire(it.opt("h")), it.mesure("x"), it.mesure("y")) },
            )
        }
    }
}

// ─── Peindre une boîte ───

object PeintreDessin {
    /** Un rectangle aux coins arrondis, chacun le sien ; des coins trop grands se partagent le côté, comme en CSS. */
    fun forme(r: Rect, coins: DoubleArray, z: Double, ecart: Float = 0f): RoundRect {
        val b = Rect(r.left - ecart, r.top - ecart, max(r.left - ecart, r.right + ecart), max(r.top - ecart, r.bottom + ecart))
        val c = FloatArray(4) { if (coins[it] <= 0) 0f else max(0f, (coins[it] * z).toFloat() + ecart) }
        fun part(a: Float, d: Float, cote: Float) = if (a + d > cote && a + d > 0) cote / (a + d) else 1f
        val k = minOf(part(c[0], c[1], b.width), part(c[3], c[2], b.width), part(c[0], c[3], b.height), part(c[1], c[2], b.height))
        fun coin(i: Int) = CornerRadius(c[i] * k, c[i] * k)
        return RoundRect(b, coin(0), coin(1), coin(2), coin(3))
    }
    private fun chemin(r: RoundRect) = Path().apply { addRoundRect(r) }

    fun polygone(points: List<Pair<MesureDessin, MesureDessin>>, t: Size, x: ContexteDessin): Path = Path().apply {
        points.forEachIndexed { i, (a, b) -> val px = (a.en(t.width.toDouble(), x) ?: 0.0).toFloat(); val py = (b.en(t.height.toDouble(), x) ?: 0.0).toFloat(); if (i == 0) moveTo(px, py) else lineTo(px, py) }
        close()
    }

    /** Une forme pleine et floue. Avant Android 9, le système ne floute pas : des couches de plus en plus serrées suivent la même courbe. */
    private fun DrawScope.flou(couleur: Color, sigma: Double, tracer: (Float) -> Path) {
        if (sigma < 0.25) { drawPath(tracer(0f), couleur); return }
        if (Build.VERSION.SDK_INT >= 28) {
            val p = android.graphics.Paint().apply { isAntiAlias = true; color = couleur.toArgb(); maskFilter = BlurMaskFilter(max(0.1, (sigma - 0.5) / 0.57735).toFloat(), BlurMaskFilter.Blur.NORMAL) }
            drawIntoCanvas { it.nativeCanvas.drawPath(tracer(0f).asAndroidPath(), p) }
            return
        }
        val large = 2 * sigma
        val n = 12
        var avant = 0.0
        for (i in 0..n) {
            val d = large * (1 - 2.0 * i / n)
            val voulue = couleur.alpha / (1 + kotlin.math.exp(3.4 * d / large))
            val part = 1 - (1 - voulue) / (1 - avant)
            avant = min(voulue, 0.999)
            if (part > 0.0015) drawPath(tracer(d.toFloat()), couleur.copy(alpha = part.toFloat()))
        }
    }

    /** Les ombres portées ; rien n'est peint sous la boîte, comme dans un navigateur. */
    private fun DrawScope.ombres(s: StyleDessine, r: Rect, z: Double) {
        for (o in s.ombres.asReversed()) {
            if (o.dedans || o.c.alpha == 0f) continue
            val posee = r.translate((o.x * z).toFloat(), (o.y * z).toFloat())
            clipPath(chemin(forme(r, s.coins, z)), ClipOp.Difference) { flou(o.c, o.flou * z / 2) { d -> chemin(forme(posee, s.coins, z, (o.etendue * z).toFloat() + d)) } }
        }
    }

    private fun DrawScope.ombresDedans(s: StyleDessine, r: Rect, z: Double) {
        for (o in s.ombres.asReversed()) {
            if (!o.dedans || o.c.alpha == 0f) continue
            clipPath(chemin(forme(r, s.coins, z))) {
                val trou = r.translate((o.x * z).toFloat(), (o.y * z).toFloat())
                val marge = (o.flou * z * 2 + abs(o.etendue) * z + 40).toFloat()
                flou(o.c, o.flou * z / 2) { d -> Path().apply { fillType = PathFillType.EvenOdd; addRect(r.inflate(marge)); addRoundRect(forme(trou, s.coins, z, -(o.etendue * z).toFloat() - d)) } }
            }
        }
    }

    fun DrawScope.peindre(s: StyleDessine, r: Rect, x: ContexteDessin, photos: Map<String, android.graphics.Bitmap?>) {
        if (r.width <= 0 || r.height <= 0) return
        ombres(s, r, x.z)
        val forme = chemin(forme(r, s.coins, x.z))
        val masque = s.masque?.let { IconesDessinees.masques.getOrNull(it) }
        if (masque != null) masque.peindre(this, r, s.fonds.firstOrNull { it.c != null }?.c ?: s.encre)
        else {
            val voile = s.voile?.let { degrade(it, r, x.z) }
            if (voile != null) drawIntoCanvas { c ->
                c.saveLayer(r, Paint())
                fonds(s, r, x, forme, photos)
                drawRect(voile, r.topLeft, r.size, blendMode = BlendMode.DstIn)
                c.restore()
            } else fonds(s, r, x, forme, photos)
        }
        // Une image de fond SVG : par-dessus la couleur, sous le contenu, avec ses propres couleurs.
        s.iconeFond?.let { IconesDessinees.masques.getOrNull(it) }?.let { icone ->
            clipPath(forme) { icone.peindre(this, s.placeIcone?.cadre(Size(icone.largeur, icone.hauteur), r, x) ?: r, s.encre) }
        }
        ombresDedans(s, r, x.z)
        bords(s, r, x.z, forme)
    }

    private fun DrawScope.fonds(s: StyleDessine, r: Rect, x: ContexteDessin, forme: Path, photos: Map<String, android.graphics.Bitmap?>) {
        for (f in s.fonds) {
            if (f.c != null) { if (f.c.alpha > 0) drawPath(forme, f.c); continue }
            if (f.lineaire != null || f.radial != null) {
                val place = f.tuile?.cadre(r, x) ?: r
                if (place.width <= 0 || place.height <= 0) continue
                val pinceau = degrade(f, place, x.z) ?: continue
                if (f.tuile == null) drawPath(forme, pinceau) else clipPath(forme) { drawRect(pinceau, place.topLeft, place.size) }
                continue
            }
            val i = f.image ?: continue
            val photo = photos[i.n] ?: continue
            val c = i.cadre(Size(photo.width.toFloat(), photo.height.toFloat()), r, x)
            clipPath(forme) { image(photo, c) }
        }
    }
    fun DrawScope.image(photo: android.graphics.Bitmap, c: Rect) = drawImage(photo.asImageBitmap(), dstOffset = IntOffset(c.left.roundToInt(), c.top.roundToInt()), dstSize = IntSize(c.width.roundToInt().coerceAtLeast(1), c.height.roundToInt().coerceAtLeast(1)))

    /** Un dégradé dans ce rectangle, comme CSS le décrit : son angle, ou son centre et ses rayons. */
    fun degrade(f: FondDessin, r: Rect, z: Double): Brush? {
        if (f.lineaire != null) {
            val a = Math.toRadians(f.angle)
            val longueur = abs(r.width * sin(a)) + abs(r.height * cos(a))
            val (couleurs, places, bout) = arrets(f.lineaire, longueur, z) ?: return null
            val debut = Offset((r.center.x - sin(a) * longueur / 2).toFloat(), (r.center.y + cos(a) * longueur / 2).toFloat())
            val fin = Offset((debut.x + sin(a) * bout).toFloat(), (debut.y - cos(a) * bout).toFloat())
            return pinceau { LinearGradientShader(debut, fin, couleurs, places) }
        }
        if (f.radial != null && f.arretsRadial != null) {
            val cx = r.width * f.radial[0] / 100 + f.radial[4] * z
            val cy = r.height * f.radial[1] / 100 + f.radial[5] * z
            var rx = max(0.1, r.width * f.radial[2] / 100)
            var ry = max(0.1, r.height * f.radial[3] / 100)
            // Un cercle : le même rayon partout, jusqu'au coin le plus éloigné.
            if (f.cercle) { val h = max(cx, r.width - cx); val v = max(cy, r.height - cy); rx = max(0.1, sqrt(h * h + v * v)); ry = rx }
            val (couleurs, places, bout) = arrets(f.arretsRadial, rx, z) ?: return null
            val centre = Offset((r.left + cx).toFloat(), (r.top + cy).toFloat())
            return pinceau { RadialGradientShader(centre, bout.toFloat(), couleurs, places).apply { setLocalMatrix(android.graphics.Matrix().apply { setScale(1f, (ry / rx).toFloat(), centre.x, centre.y) }) } }
        }
        return null
    }
    private fun pinceau(faire: () -> Shader): Brush = object : ShaderBrush() { override fun createShader(size: Size): Shader = faire() }

    /** Les arrêts sur cette longueur : une part, et des pixels. Un arrêt au-delà du bout allonge le dégradé : on le peint jusqu'à lui. */
    private fun arrets(l: List<ArretDessin>, longueur: Double, z: Double): Triple<List<Color>, List<Float>, Double>? {
        if (l.isEmpty()) return null
        var avant = 0.0
        val places = l.map { a -> avant = max(avant, a.p * longueur + a.q * z); avant }
        val bout = max(max(0.1, longueur), places.last())
        val couleurs = l.map { it.c }
        val parts = places.map { (it / bout).toFloat().coerceIn(0f, 1f) }
        return if (l.size == 1) Triple(couleurs + couleurs, listOf(0f, 1f), bout) else Triple(couleurs, parts, bout)
    }

    /** La part d'un côté : du bord de la boîte jusqu'à son milieu, coupée dans chaque coin selon l'épaisseur des deux côtés. */
    private fun partDuCote(i: Int, r: Rect, e: FloatArray): Path {
        val coins = listOf(r.topLeft, r.topRight, r.bottomRight, r.bottomLeft)
        fun dedans(n: Int): Offset {
            val l = if (n == 0 || n == 3) e[3] else -e[1]
            val h = if (n < 2) e[0] else -e[2]
            val k = min(if (l == 0f) Float.MAX_VALUE else r.width / 2 / kotlin.math.abs(l), if (h == 0f) Float.MAX_VALUE else r.height / 2 / kotlin.math.abs(h))
            return if (l == 0f && h == 0f) coins[n] else Offset(coins[n].x + l * k, coins[n].y + h * k)
        }
        val j = (i + 1) % 4
        return Path().apply { listOf(coins[i], coins[j], dedans(j), dedans(i)).forEachIndexed { n, p -> if (n == 0) moveTo(p.x, p.y) else lineTo(p.x, p.y) }; close() }
    }

    private fun DrawScope.bords(s: StyleDessine, r: Rect, z: Double, forme: Path) {
        // Comme un navigateur : une épaisseur tombe sur un pixel entier, jamais à zéro.
        val e = FloatArray(4) { if (s.bords[it] <= 0) 0f else max(1.0, floor(s.bords[it] * z + 0.01)).toFloat() }
        if (e.all { it == 0f }) return
        if (e.all { it == e[0] } && s.bordsC.all { it == s.bordsC[0] }) {
            if (s.bordsC[0].alpha > 0) drawPath(chemin(forme(r, s.coins, z, -e[0] / 2)), s.bordsC[0], style = Stroke(e[0]))
            return
        }
        if (s.coins.any { it > 0 }) {
            // Des côtés différents autour de coins arrondis : l'anneau entre le bord et le contenu, chaque côté jusqu'au milieu de ses coins.
            val dehors = forme(r, s.coins, z)
            val cotes = listOf(3 to 0, 1 to 0, 1 to 2, 3 to 2)
            // Entre deux côtés sans bord, le dehors et le dedans se confondent : un coin droit n'y laisse pas de filet.
            val c = listOf(dehors.topLeftCornerRadius.x, dehors.topRightCornerRadius.x, dehors.bottomRightCornerRadius.x, dehors.bottomLeftCornerRadius.x).mapIndexed { i, v -> if (e[cotes[i].first] > 0 || e[cotes[i].second] > 0) v else 0f }
            fun coin(i: Int) = CornerRadius(max(0f, c[i] - e[cotes[i].first]), max(0f, c[i] - e[cotes[i].second]))
            val dedans = Rect(r.left + e[3], r.top + e[0], max(r.left + e[3], r.right - e[1]), max(r.top + e[0], r.bottom - e[2]))
            val anneau = chemin(RoundRect(r, CornerRadius(c[0]), CornerRadius(c[1]), CornerRadius(c[2]), CornerRadius(c[3]))).apply { fillType = PathFillType.EvenOdd; addRoundRect(RoundRect(dedans, coin(0), coin(1), coin(2), coin(3))) }
            val vus = (0..3).filter { e[it] > 0 }
            if (vus.all { s.bordsC[it] == s.bordsC[vus[0]] }) { if (s.bordsC[vus[0]].alpha > 0) drawPath(anneau, s.bordsC[vus[0]]) }
            else for (i in vus) if (s.bordsC[i].alpha > 0) clipPath(partDuCote(i, r, e)) { drawPath(anneau, s.bordsC[i]) }
            return
        }
        clipPath(forme) {
            fun cote(i: Int, c: Rect) { if (e[i] > 0 && s.bordsC[i].alpha > 0) drawRect(s.bordsC[i], c.topLeft, c.size) }
            cote(0, Rect(r.left, r.top, r.right, r.top + e[0]))
            cote(1, Rect(r.right - e[1], r.top, r.right, r.bottom))
            cote(2, Rect(r.left, r.bottom - e[2], r.right, r.bottom))
            cote(3, Rect(r.left, r.top, r.left + e[3], r.bottom))
        }
    }
}

/** Ce que la boîte coupe : ses coins arrondis, ou son contour (« clip-path »). */
internal class FormeDessin(private val s: StyleDessine, private val x: ContexteDessin) : Shape {
    override fun createOutline(size: Size, layoutDirection: LayoutDirection, density: Density): Outline =
        s.contour?.let { Outline.Generic(PeintreDessin.polygone(it, size, x)) } ?: Outline.Rounded(PeintreDessin.forme(Rect(Offset.Zero, size), s.coins, x.z))
    override fun equals(other: Any?) = other is FormeDessin && other.s === s && other.x == x
    override fun hashCode() = 31 * System.identityHashCode(s) + x.hashCode()
}

/** Un dessin du projet (un SVG lu à la compilation) : ses tracés, dans leurs unités. */
class IconeDessin(json: String) {
    private class Trace(val forme: android.graphics.Path, val plein: JSONObject?, val trait: JSONObject?, val opacite: Double)
    private val j = JSONObject(json)
    val largeur = j.optDouble("largeur", 24.0).toFloat()
    val hauteur = j.optDouble("hauteur", 24.0).toFloat()
    private val cadrage = j.mot("cadrage")
    private val range = j.optJSONArray("alignement")?.nombres() ?: doubleArrayOf(0.5, 0.5)
    private val traces: List<Trace> by lazy {
        (j.optJSONArray("traces") ?: JSONArray()).objets().map { t ->
            val forme = chemin(t.mot("commandes") ?: "", t.optJSONArray("valeurs")?.nombres() ?: DoubleArray(0))
            val echelle = t.optJSONArray("echelle")?.nombres()
            val deplace = t.optJSONArray("translation")?.nombres()
            val tourne = t.nombre("rotation")
            if (echelle != null || deplace != null || tourne != null) forme.transform(android.graphics.Matrix().apply {
                setScale((echelle?.get(0) ?: 1.0).toFloat(), (echelle?.get(1) ?: 1.0).toFloat())
                postRotate((tourne ?: 0.0).toFloat())
                postTranslate((deplace?.get(0) ?: 0.0).toFloat(), (deplace?.get(1) ?: 0.0).toFloat())
            })
            Trace(forme, t.optJSONObject("remplissage"), t.optJSONObject("trait"), t.nombre("op") ?: 1.0)
        }
    }

    private fun chemin(commandes: String, v: DoubleArray): android.graphics.Path {
        var i = 0
        fun n() = v[i++].toFloat()
        return android.graphics.Path().apply { for (c in commandes) when (c) { 'M' -> moveTo(n(), n()); 'L' -> lineTo(n(), n()); 'C' -> cubicTo(n(), n(), n(), n(), n(), n()); else -> close() } }
    }

    /** Peint dans ce cadre, à la couleur du texte là où le SVG dit « currentColor ». */
    fun peindre(d: DrawScope, r: Rect, encre: Color) {
        if (r.width <= 0 || r.height <= 0) return
        val x = r.width / largeur
        val y = r.height / hauteur
        val e = if (cadrage == "couvre") max(x, y) else min(x, y)
        val etire = cadrage == "etire"
        val ex = if (etire) x else e
        val ey = if (etire) y else e
        val dx = if (etire) 0f else ((r.width - largeur * e) * range[0]).toFloat()
        val dy = if (etire) 0f else ((r.height - hauteur * e) * range[1]).toFloat()
        d.drawIntoCanvas { toile ->
            val c = toile.nativeCanvas
            c.save()
            c.clipRect(r.left, r.top, r.right, r.bottom)
            c.translate(r.left + dx, r.top + dy)
            c.scale(ex, ey)
            for (t in traces) {
                if (t.opacite <= 0) continue
                t.plein?.let { c.drawPath(t.forme, pinceau(it, encre, t.opacite)) }
                t.trait?.let { s ->
                    val k = if (s.vrai("fixe")) 1 / max(0.001f, min(ex, ey)) else 1f
                    val p = pinceau(s, encre, t.opacite)
                    p.style = android.graphics.Paint.Style.STROKE
                    p.strokeWidth = (s.optDouble("epaisseur", 1.0) * k).toFloat()
                    p.strokeCap = when (s.mot("bout")) { "butt" -> android.graphics.Paint.Cap.BUTT; "square" -> android.graphics.Paint.Cap.SQUARE; else -> android.graphics.Paint.Cap.ROUND }
                    p.strokeJoin = when (s.mot("jointure")) { "miter" -> android.graphics.Paint.Join.MITER; "bevel" -> android.graphics.Paint.Join.BEVEL; else -> android.graphics.Paint.Join.ROUND }
                    s.optJSONArray("tirets")?.nombres()?.takeIf { it.isNotEmpty() && it.any { n -> n > 0 } }?.let { l ->
                        // Un nombre impair de tirets se répète, comme en SVG.
                        val tirets = if (l.size % 2 == 0) l else l + l
                        p.pathEffect = android.graphics.DashPathEffect(FloatArray(tirets.size) { (tirets[it] * k).toFloat() }, ((s.nombre("decalage") ?: 0.0) * k).toFloat())
                    }
                    if (p.strokeWidth > 0) c.drawPath(t.forme, p)
                }
            }
            c.restore()
        }
    }

    private fun pinceau(j: JSONObject, encre: Color, opacite: Double): android.graphics.Paint {
        val p = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG)
        val part = (opacite * (j.nombre("opacite") ?: 1.0)).coerceIn(0.0, 1.0).toFloat()
        val l = j.optJSONObject("degrade")
        val r = j.optJSONObject("radial")
        val arrets = (l ?: r)?.optJSONArray("arrets")?.objets()?.map { (couleurDessin(it.opt("c")) ?: Color.Transparent) to (it.nombre("p") ?: 0.0).toFloat() }
        if (arrets.isNullOrEmpty()) {
            val c = couleurDessin(j.opt("couleur")) ?: encre
            p.color = c.copy(alpha = c.alpha * part).toArgb()
            return p
        }
        val deux = if (arrets.size == 1) arrets + arrets else arrets
        val couleurs = IntArray(deux.size) { deux[it].first.toArgb() }
        val places = FloatArray(deux.size) { deux[it].second }
        p.shader = if (l != null) {
            val de = l.optJSONArray("de")?.nombres() ?: DoubleArray(2)
            val a = l.optJSONArray("a")?.nombres() ?: DoubleArray(2)
            android.graphics.LinearGradient(de[0].toFloat(), de[1].toFloat(), a[0].toFloat(), a[1].toFloat(), couleurs, places, android.graphics.Shader.TileMode.CLAMP)
        } else android.graphics.RadialGradient(r!!.optDouble("cx").toFloat(), r.optDouble("cy").toFloat(), max(0.01, r.optDouble("r")).toFloat(), couleurs, places, android.graphics.Shader.TileMode.CLAMP)
        p.alpha = (part * 255).roundToInt()
        return p
    }
}
`;
