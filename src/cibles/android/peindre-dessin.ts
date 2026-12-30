/** « dessinee pour » sur Android : les styles, les fonds, les bords, les ombres et les dessins (PeindreDessin.kt), peints par Compose. */
import { SvgIllisible } from '../../svg-lecture.js';
import { lireIconesSvg, type IconeDessinee } from '../../icones-svg.js';
import { chaineKotlin } from './noms.js';
import { EFFETS_DESSIN_KT } from './effets-dessin.js';

/** Lit un fichier SVG complet en un dessin vectoriel du projet grâce au lecteur commun (src/icones-svg.ts). */
export function lireSvgComplet(nom: string, svg: string): IconeDessinee | undefined {
  const entete = /<svg\b([^>]*)>/i.exec(svg);
  if (!entete) return undefined;
  let attrs = entete[1] ?? '';
  let interieur = svg.slice(entete.index + entete[0].length).replace(/<\/svg>\s*$/i, '');
  const vb = /\bviewBox\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(attrs);
  const boite = (vb?.[1] ?? vb?.[2])?.trim().split(/[\s,]+/).map(Number);
  if (boite && boite.length === 4 && boite.every((v) => Number.isFinite(v)) && boite[2]! > 0 && boite[3]! > 0) {
    if (boite[0] !== 0 || boite[1] !== 0) {
      interieur = `<g transform="translate(${-boite[0]!} ${-boite[1]!})">${interieur}</g>`;
      attrs = attrs.replace(/\bviewBox\s*=\s*(?:"[^"]*"|'[^']*')/i, `viewBox="0 0 ${boite[2]} ${boite[3]}"`);
    }
  } else {
    const dim = (cle: string) => {
      const m = new RegExp(`\\b${cle}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(attrs);
      const brut = (m?.[1] ?? m?.[2] ?? '').trim();
      if (!brut || brut.endsWith('%')) return undefined;
      const n = parseFloat(brut);
      return Number.isFinite(n) && n > 0 ? n : undefined;
    };
    const l = dim('width'), h = dim('height');
    const w = l ?? h ?? 24, he = h ?? l ?? 24;
    attrs += ` viewBox="0 0 ${w} ${he}"`;
  }
  let lu: IconeDessinee | undefined;
  // Un dessin démesuré n'est pas préparé ici ; l'application montrera sa description.
  try { lu = lireIconesSvg(`<svg><symbol id="svg" ${attrs}>${interieur}</symbol></svg>`)[0]; } catch (e) { if (!(e instanceof SvgIllisible)) throw e; }
  return lu ? { ...lu, nom } : undefined;
}

/** La table des images SVG locales précompilées par src/icones-svg.ts, disponible dans toutes les pages Android. */
export function dessinsSvgProjetKt(dessins: IconeDessinee[]): string {
  const json = (i: IconeDessinee) =>
    chaineKotlin(
      JSON.stringify({
        largeur: i.largeur,
        hauteur: i.hauteur,
        traces: i.traces,
        ...(i.reduit ? { reduit: i.reduit } : {}),
        ...(i.cadrage ? { cadrage: i.cadrage } : {}),
        ...(i.alignement ? { alignement: i.alignement } : {}),
      }),
    );
  return `
/** Les images SVG locales du projet, lues à la compilation. */
object DessinsSvgProjet {
${dessins.map((i, n) => `    private fun svg${n}() = IconeDessin(${json(i)})`).join('\n')}
    val table: Map<String, IconeDessin> by lazy { mapOf(${dessins.map((i, n) => `${chaineKotlin(i.nom)} to svg${n}()`).join(', ')}) }
}
`;
}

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
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.ColorMatrix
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
import androidx.compose.ui.text.drawText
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

class ImageFondDessin(val n: String, val s: String?, val w: MesureDessin?, val h: MesureDessin?, val x: MesureDessin, val y: MesureDessin, val repete: String? = null) {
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
class TuileDessin(val w: MesureDessin?, val h: MesureDessin?, val x: MesureDessin, val y: MesureDessin, val repete: String? = null) {
    fun cadre(r: Rect, c: ContexteDessin): Rect {
        val l = max(0.0, w?.en(r.width.toDouble(), c) ?: r.width.toDouble())
        val ha = max(0.0, h?.en(r.height.toDouble(), c) ?: r.height.toDouble())
        val gauche = r.left + (x.en(r.width - l, c) ?: 0.0)
        val haut = r.top + (y.en(r.height - ha, c) ?: 0.0)
        return Rect(gauche.toFloat(), haut.toFloat(), (gauche + l).toFloat(), (haut + ha).toFloat())
    }
}
/** Une couche de fond : une couleur, un dégradé (linéaire, radial, conique, répété) ou une image. */
class FondDessin(val c: Color?, val angle: Double = 0.0, val lineaire: List<ArretDessin>? = null, val radial: DoubleArray? = null, val arretsRadial: List<ArretDessin>? = null, val image: ImageFondDessin? = null, val cercle: Boolean = false, val tuile: TuileDessin? = null, val repete: Boolean = false, val conique: DoubleArray? = null, val arretsConique: List<ArretDessin>? = null)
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
    /** « backdrop-filter: blur(…) » : le rayon du flou de ce qui est derrière, et ses filtres de couleur. */
    val flou = j.nombre("bl")
    internal val filtresArriere: List<FiltreDessin>? = j.optJSONArray("bf")?.let(FiltresEtFusionDessin::lire)
    internal val filtres: List<FiltreDessin>? = j.optJSONArray("ft")?.let(FiltresEtFusionDessin::lire)
    val fusion = j.mot("mb")
    /** « appearance: auto » : un bouton « enfonce » devient l'interrupteur du système. */
    val systeme = j.vrai("sys")
    /** Le même style quand rien ne peut être flouté : un fond presque opaque garde le texte lisible. */
    val sansFlou: StyleDessine by lazy {
        val f = j.optJSONArray("fo") ?: return@lazy avec("bl" to null)
        avec("bl" to null, "fo" to JSONArray(f.toString()).also { l -> for (c in l.objets()) c.optJSONArray("c")?.let { k -> if (k.optDouble(3, 1.0) > 0.3) k.put(3, max(0.95, k.optDouble(3, 1.0))) } })
    }
    /** « scale(…) », et son point fixe en pour cent. */
    val echelle: DoubleArray? = j.optJSONArray("ec")?.let { doubleArrayOf(it.optDouble(0, 1.0), it.optDouble(1, 1.0)) }
    /** « scrollbar-width: thin » ; « scrollbar-color » : le curseur, puis la piste. */
    val barreFine = j.vrai("baf"); val barreCouleurs: List<Color>? = j.optJSONArray("bac")?.let { l -> List(l.length()) { couleurDessin(l.opt(it)) ?: Color.Transparent } }?.takeIf { it.size == 2 }
    /** « skew(…) », « matrix(…) » : a, b, c, d. */
    val matrice: DoubleArray? = j.optJSONArray("mt")?.let { m -> DoubleArray(4) { m.optDouble(it, if (it % 3 == 0) 1.0 else 0.0) } }
    val pointFixe: DoubleArray? = j.optJSONArray("oo")?.let { doubleArrayOf(it.optDouble(0, 50.0), it.optDouble(1, 50.0)) }
    /** « transition » : la durée, l'attente et la courbe d'un changement de style. */
    val transition: TransitionDessin? = j.optJSONObject("tn")?.let { t -> TransitionDessin(t.optDouble("d"), t.optDouble("r", 0.0), t.optJSONArray("c")?.let { c -> FloatArray(4) { i -> c.optDouble(i).toFloat() } } ?: floatArrayOf(0.25f, 0.1f, 0.25f, 1f)) }
    val cache = j.vrai("cach"); val traverse = j.vrai("pe"); val decoupeTexte = j.vrai("bct")
    /** Il peint quelque chose : un fond, un trait, une ombre, une icône. */
    val seVoit get() = (!decoupeTexte && (fonds.isNotEmpty() || masque != null || iconeFond != null)) || ombres.isNotEmpty() || bords.any { it > 0 }
    val ajustement = j.mot("of"); val trait = j.mot("td")
    /** Le trait que le CSS règle : sa couleur, son genre (« wavy »…), son épaisseur et sa distance ; Android ne sait pas les poser lui-même. */
    val traitTeinte = couleurDessin(j.opt("tdc")); val traitGenre = j.mot("tds"); val traitEpais = j.nombre("tde"); val traitDessous = j.nombre("uo")
    val traitRegle get() = trait != null && (traitTeinte != null || traitGenre != null || traitEpais != null || traitDessous != null)
    /** « text-wrap: balance », « text-indent ». */
    val equilibre = j.vrai("ba"); val retrait = j.nombre("ti") ?: 0.0
    val curseurDeSaisie = couleurDessin(j.opt("cr"))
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
            textAlign = when (ta) { "c" -> TextAlign.Center; "e" -> TextAlign.End; "j" -> TextAlign.Justify; else -> TextAlign.Start },
            textIndent = if (retrait != 0.0) androidx.compose.ui.text.style.TextIndent(firstLine = u(retrait)) else null,
            hyphens = if (j.vrai("hy")) androidx.compose.ui.text.style.Hyphens.Auto else androidx.compose.ui.text.style.Hyphens.Unspecified,
            lineBreak = if (j.vrai("hy")) androidx.compose.ui.text.style.LineBreak.Paragraph else androidx.compose.ui.text.style.LineBreak.Unspecified,
            textDecoration = if (traitRegle) null else when (trait) { "u" -> TextDecoration.Underline; "b" -> TextDecoration.LineThrough; else -> null },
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
        private fun image(i: JSONObject) = ImageFondDessin(i.mot("n") ?: "", i.mot("s"), MesureDessin.lire(i.opt("w")), MesureDessin.lire(i.opt("h")), i.mesure("x"), i.mesure("y"), i.mot("rp"))
        private fun fond(f: JSONObject): FondDessin {
            val l = f.optJSONObject("l")
            val r = f.optJSONObject("r")
            val co = f.optJSONObject("co")
            return FondDessin(
                couleurDessin(f.opt("c")), l?.nombre("a") ?: 0.0, l?.let { arrets(it.optJSONArray("s")) }, r?.let { doubleArrayOf(it.optDouble("x"), it.optDouble("y"), it.optDouble("rx"), it.optDouble("ry"), it.optDouble("px", 0.0), it.optDouble("py", 0.0)) }, r?.let { arrets(it.optJSONArray("s")) },
                f.optJSONObject("im")?.let(::image), r?.vrai("ci") == true, f.optJSONObject("t")?.let { TuileDessin(MesureDessin.lire(it.opt("w")), MesureDessin.lire(it.opt("h")), it.mesure("x"), it.mesure("y"), it.mot("rp")) },
                l?.vrai("rp") == true || r?.vrai("rp") == true,
                co?.let { doubleArrayOf(it.optDouble("a"), it.optDouble("x"), it.optDouble("y"), it.optDouble("px", 0.0), it.optDouble("py", 0.0)) },
                co?.let { arrets(it.optJSONArray("s")) },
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

    fun DrawScope.peindreFonds(s: StyleDessine, r: Rect, x: ContexteDessin, forme: Path, photos: Map<String, android.graphics.Bitmap?>) {
        val masque = s.masque?.let { IconesDessinees.masques.getOrNull(it) }
        if (masque != null) masque.peindre(this, s.placeIcone?.takeIf { s.iconeFond == null }?.cadre(Size(masque.largeur, masque.hauteur), r, x) ?: r, s.fonds.firstOrNull { it.c != null }?.c ?: s.encre)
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
            val cadre = s.placeIcone?.cadre(Size(icone.largeur, icone.hauteur), r, x) ?: r
            clipPath(forme) {
                val rp = s.placeIcone?.repete
                if (rp == null) icone.peindre(this, cadre, s.encre)
                else with(DegradesEtendusDessin) { peindreTuiles(r, cadre, rp) { tuile -> icone.peindre(this, tuile, s.encre) } }
            }
        }
    }

    fun DrawScope.peindre(s: StyleDessine, r: Rect, x: ContexteDessin, photos: Map<String, android.graphics.Bitmap?>) {
        if (r.width <= 0 || r.height <= 0) return
        ombres(s, r, x.z)
        val forme = chemin(forme(r, s.coins, x.z))
        if (!s.decoupeTexte) peindreFonds(s, r, x, forme, photos)
        ombresDedans(s, r, x.z)
        bords(s, r, x.z, forme)
    }

    private fun DrawScope.fonds(s: StyleDessine, r: Rect, x: ContexteDessin, forme: Path, photos: Map<String, android.graphics.Bitmap?>) {
        for (f in s.fonds) {
            if (f.c != null) { if (f.c.alpha > 0) drawPath(forme, f.c); continue }
            if (f.lineaire != null || f.radial != null || f.conique != null) {
                val place = f.tuile?.cadre(r, x) ?: r
                if (place.width <= 0 || place.height <= 0) continue
                if (f.tuile == null) { degrade(f, place, x.z)?.let { drawPath(forme, it) }; continue }
                clipPath(forme) {
                    with(DegradesEtendusDessin) {
                        peindreTuiles(r, place, f.tuile.repete) { c -> degrade(f, c, x.z)?.let { drawRect(it, c.topLeft, c.size) } }
                    }
                }
                continue
            }
            val i = f.image ?: continue
            val photo = photos[i.n] ?: continue
            val c = i.cadre(Size(photo.width.toFloat(), photo.height.toFloat()), r, x)
            clipPath(forme) {
                if (i.repete == null) image(photo, c)
                else with(DegradesEtendusDessin) { peindreTuiles(r, c, i.repete) { tuile -> image(photo, tuile) } }
            }
        }
    }
    fun DrawScope.image(photo: android.graphics.Bitmap, c: Rect) = drawImage(photo.asImageBitmap(), dstOffset = IntOffset(c.left.roundToInt(), c.top.roundToInt()), dstSize = IntSize(c.width.roundToInt().coerceAtLeast(1), c.height.roundToInt().coerceAtLeast(1)))

    /** Un dégradé dans ce rectangle, comme CSS le décrit : son angle, ou son centre et ses rayons. */
    fun degrade(f: FondDessin, r: Rect, z: Double): Brush? {
        DegradesEtendusDessin.pinceau(f, r, z)?.let { return it }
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
            if (s.bordsC[0].alpha > 0) drawPath(chemin(forme(r, s.coins, z, -e[0] / 2)), s.bordsC[0], style = when (s.tirets) {
                // Comme un navigateur : deux épaisseurs de trait, une de vide ; des ronds, espacés d'autant.
                "t" -> Stroke(e[0], pathEffect = androidx.compose.ui.graphics.PathEffect.dashPathEffect(floatArrayOf(2 * e[0], e[0])))
                "p" -> Stroke(e[0], cap = androidx.compose.ui.graphics.StrokeCap.Round, pathEffect = androidx.compose.ui.graphics.PathEffect.dashPathEffect(floatArrayOf(0.01f, 2 * e[0])))
                else -> Stroke(e[0])
            })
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
${EFFETS_DESSIN_KT}`;

export const ICONE_DESSIN_KT = String.raw`
/** Un dessin vectoriel SVG (lu à la compilation ou à l'exécution) : ses tracés, dans leurs unités. */
class IconeDessin(json: String) {
    private val j = org.json.JSONObject(json)
    val largeur = j.optDouble("largeur", 24.0).toFloat()
    val hauteur = j.optDouble("hauteur", 24.0).toFloat()
    private val cadrage = jMot(j, "cadrage")
    private val range = j.optJSONArray("alignement")?.let(::jNombres) ?: doubleArrayOf(0.5, 0.5)
    private val traces: List<Trace> by lazy { jObjets(j.optJSONArray("traces")).map(::Trace) }
    /** Ses tracés quand la personne demande moins d'animations, s'ils changent. */
    private val reduits: List<Trace>? by lazy { j.optJSONArray("reduit")?.let { jObjets(it).map(::Trace) } }
    /** Vrai si un de ses tracés a des @keyframes. */
    val anime: Boolean get() = traces.any { it.anim != null }
    /** Vrai quand toutes ses animations sont finies, à cet instant. */
    fun finie(t: Double): Boolean = traces.all { val a = it.anim; a == null || a.boucles > 0 && t >= a.delai + a.duree * a.boucles }

    /** Une image d'une animation, et une animation CSS : durée et délai en secondes, boucles (0 : sans fin). */
    private class ImageAnimee(val p: Double, val decalage: Double?, val opacite: Double?, val echelle: DoubleArray?, val rotation: Double, val translation: DoubleArray, val courbe: DoubleArray?)
    private class Animation(j: org.json.JSONObject) {
        val duree = jNombre(j, "duree") ?: 0.0; val delai = jNombre(j, "delai") ?: 0.0; val boucles = jNombre(j, "boucles") ?: 1.0; val sens = jMot(j, "sens")
        val courbe = j.optJSONArray("courbe")?.let(::jNombres); val origine = j.optJSONArray("origine")?.let(::jNombres) ?: DoubleArray(2)
        val images = jObjets(j.optJSONArray("images")).map { ImageAnimee(jNombre(it, "p") ?: 0.0, jNombre(it, "decalage"), jNombre(it, "opacite"), it.optJSONArray("echelle")?.let(::jNombres), jNombre(it, "rotation") ?: 0.0, it.optJSONArray("translation")?.let(::jNombres) ?: DoubleArray(2), it.optJSONArray("courbe")?.let(::jNombres)) }
    }
    private class Etat(val decalage: Double?, val op: Double, val forme: android.graphics.Matrix?)

    private inner class Trace(t: org.json.JSONObject) {
        val forme = chemin(jMot(t, "commandes") ?: "", t.optJSONArray("valeurs")?.let(::jNombres) ?: DoubleArray(0))
        val plein: org.json.JSONObject? = t.optJSONObject("remplissage")
        val trait: org.json.JSONObject? = t.optJSONObject("trait")
        val opacite = jNombre(t, "op") ?: 1.0
        val flou = jNombre(t, "flou") ?: 0.0
        val coupes = jObjets(t.optJSONArray("coupes")).map { chemin(jMot(it, "commandes") ?: "", it.optJSONArray("valeurs")?.let(::jNombres) ?: DoubleArray(0)) }
        val anim = t.optJSONObject("anim")?.let(::Animation)
        private val echelle = t.optJSONArray("echelle")?.let(::jNombres)
        private val translation = t.optJSONArray("translation")?.let(::jNombres)
        private val rotation = jNombre(t, "rotation")
        private val decalage = trait?.let { jNombre(it, "decalage") }

        private fun matrice(s: DoubleArray, r: Double, d: DoubleArray): android.graphics.Matrix {
            val o = anim?.origine ?: DoubleArray(2)
            return android.graphics.Matrix().apply { setTranslate(-o[0].toFloat(), -o[1].toFloat()); postScale(s[0].toFloat(), s[1].toFloat()); postRotate(r.toFloat()); postTranslate((d[0] + o[0]).toFloat(), (d[1] + o[1]).toFloat()) }
        }
        /** Ses valeurs à cet instant (secondes depuis l'apparition), comme un navigateur joue ses @keyframes ; sans instant : au repos. */
        fun etat(t: Double?): Etat {
            val base = Triple(echelle ?: doubleArrayOf(1.0, 1.0), rotation ?: 0.0, translation ?: DoubleArray(2))
            val repos = Etat(decalage, opacite, if (echelle != null || rotation != null || translation != null) matrice(base.first, base.second, base.third) else null)
            val a = anim
            if (a == null || t == null || a.duree <= 0) return repos
            val x = (t - a.delai) / a.duree
            if (x < 0 || (a.boucles > 0 && x >= a.boucles)) return repos
            val tour = kotlin.math.floor(x)
            val impair = tour.toLong() % 2 == 1L
            val p = (x - tour).let { if (a.sens == "reverse" || (a.sens == "alternate" && impair) || (a.sens == "alternate-reverse" && !impair)) 1 - it else it }
            fun <T : Any> valeur(lire: (ImageAnimee) -> T?, arret: T, melange: (T, T, Double) -> T): T {
                val images = a.images.mapNotNull { im -> lire(im)?.let { Triple(im.p, it, im.courbe ?: a.courbe) } }.toMutableList()
                if (images.isEmpty()) return arret
                if (images.first().first > 0) images.add(0, Triple(0.0, arret, a.courbe))
                if (images.last().first < 1) images.add(Triple(1.0, arret, a.courbe))
                var i = 0
                while (i + 2 < images.size && p >= images[i + 1].first) i++
                val (p0, v0, c) = images[i]
                val (p1, v1) = images[i + 1]
                return melange(v0, v1, courbe(c, if (p1 > p0) ((p - p0) / (p1 - p0)).coerceIn(0.0, 1.0) else 1.0))
            }
            fun ligne(de: Double, vers: Double, u: Double) = de + (vers - de) * u
            val tirets = if (decalage != null || a.images.any { it.decalage != null }) valeur({ it.decalage }, decalage ?: 0.0, ::ligne) else null
            val forme = if (a.images.none { it.echelle != null }) repos.forme else valeur({ im -> im.echelle?.let { Triple(it, im.rotation, im.translation) } }, base) { d, v, u ->
                Triple(DoubleArray(2) { ligne(d.first[it], v.first[it], u) }, ligne(d.second, v.second, u), DoubleArray(2) { ligne(d.third[it], v.third[it], u) })
            }.let { matrice(it.first, it.second, it.third) }
            return Etat(tirets, valeur({ it.opacite }, opacite, ::ligne), forme)
        }
    }

    /** Une courbe de temps CSS (« cubic-bezier ») : la part du chemin parcourue à la part u du temps. */
    private fun courbe(c: DoubleArray?, u: Double): Double {
        if (c == null || c.size != 4) return u
        fun b(t: Double, x1: Double, x2: Double) = 3 * (1 - t) * (1 - t) * t * x1 + 3 * (1 - t) * t * t * x2 + t * t * t
        var de = 0.0; var a = 1.0; var t = u
        repeat(24) { t = (de + a) / 2; if (b(t, c[0], c[2]) < u) de = t else a = t }
        return b(t, c[1], c[3])
    }

    private fun chemin(commandes: String, v: DoubleArray): android.graphics.Path {
        var i = 0
        fun n() = if (i < v.size) v[i++].toFloat() else 0f
        return android.graphics.Path().apply { for (c in commandes) when (c) { 'M' -> moveTo(n(), n()); 'L' -> lineTo(n(), n()); 'C' -> cubicTo(n(), n(), n(), n(), n(), n()); else -> close() } }
    }

    /** Peint sur une toile Android, à la couleur du texte là où le SVG dit « currentColor ». */
    fun peindreSurToile(c: android.graphics.Canvas, gauche: Float, haut: Float, droite: Float, bas: Float, encre: Color, temps: Double? = null, calme: Boolean = false) {
        val large = droite - gauche
        val haute = bas - haut
        if (large <= 0f || haute <= 0f || largeur <= 0f || hauteur <= 0f) return
        val x = large / largeur
        val y = haute / hauteur
        val e = if (cadrage == "couvre") kotlin.math.max(x, y) else kotlin.math.min(x, y)
        val etire = cadrage == "etire"
        val ex = if (etire) x else e
        val ey = if (etire) y else e
        val dx = if (etire) 0f else ((large - largeur * e) * range[0]).toFloat()
        val dy = if (etire) 0f else ((haute - hauteur * e) * range[1]).toFloat()
        c.save()
        c.clipRect(gauche, haut, droite, bas)
        c.translate(gauche + dx, haut + dy)
        c.scale(ex, ey)
        for (t in if (calme) reduits ?: traces else traces) {
            val etat = t.etat(temps)
            if (etat.op <= 0) continue
            c.save()
            for (coupe in t.coupes) c.clipPath(coupe)
            // Le dessin de la forme, transformée : un trait garde son épaisseur, comme dans un navigateur elle grossit avec elle.
            val forme = etat.forme?.let { m -> android.graphics.Path(t.forme).apply { transform(m) } } ?: t.forme
            val flou = if (t.flou > 0) android.graphics.BlurMaskFilter(kotlin.math.max(0.1, t.flou * 1.73).toFloat(), android.graphics.BlurMaskFilter.Blur.NORMAL) else null
            t.plein?.let { c.drawPath(forme, pinceau(it, encre, etat.op, forme).apply { maskFilter = flou }) }
            t.trait?.let { s ->
                val k = if (s.opt("fixe") == true) 1f / kotlin.math.max(0.001f, kotlin.math.min(ex, ey)) else 1f
                val p = pinceau(s, encre, etat.op, forme)
                p.maskFilter = flou
                p.style = android.graphics.Paint.Style.STROKE
                p.strokeWidth = (s.optDouble("epaisseur", 1.0) * k).toFloat()
                p.strokeCap = when (jMot(s, "bout")) { "butt" -> android.graphics.Paint.Cap.BUTT; "square" -> android.graphics.Paint.Cap.SQUARE; else -> android.graphics.Paint.Cap.ROUND }
                p.strokeJoin = when (jMot(s, "jointure")) { "miter" -> android.graphics.Paint.Join.MITER; "bevel" -> android.graphics.Paint.Join.BEVEL; else -> android.graphics.Paint.Join.ROUND }
                s.optJSONArray("tirets")?.let(::jNombres)?.takeIf { it.isNotEmpty() && it.any { n -> n > 0 } }?.let { l ->
                    val tirets = if (l.size % 2 == 0) l else l + l
                    p.pathEffect = android.graphics.DashPathEffect(FloatArray(tirets.size) { (tirets[it] * k).toFloat() }, ((etat.decalage ?: 0.0) * k).toFloat())
                }
                if (p.strokeWidth > 0) c.drawPath(forme, p)
            }
            c.restore()
        }
        c.restore()
    }

    /** Peint dans ce cadre Compose, à la couleur du texte là où le SVG dit « currentColor ». */
    fun peindre(d: androidx.compose.ui.graphics.drawscope.DrawScope, r: androidx.compose.ui.geometry.Rect, encre: Color, temps: Double? = null, calme: Boolean = false) {
        if (r.width <= 0 || r.height <= 0) return
        d.drawIntoCanvas { toile -> peindreSurToile(toile.nativeCanvas, r.left, r.top, r.right, r.bottom, encre, temps, calme) }
    }

    /** Un peintre vectoriel Compose aux proportions du SVG, pour « ImageHumalis ». */
    fun enPeintre(encre: Color): androidx.compose.ui.graphics.painter.Painter = object : androidx.compose.ui.graphics.painter.Painter() {
        override val intrinsicSize = androidx.compose.ui.geometry.Size(kotlin.math.max(1f, largeur), kotlin.math.max(1f, hauteur))
        override fun androidx.compose.ui.graphics.drawscope.DrawScope.onDraw() {
            peindre(this, androidx.compose.ui.geometry.Rect(androidx.compose.ui.geometry.Offset.Zero, size), encre)
        }
    }

    /** Rend une image matricielle nette quand un fond CSS en attend une. */
    fun enBitmap(maxCote: Int = 1024, encre: Color = Color.Black): Bitmap? {
        if (largeur <= 0f || hauteur <= 0f) return null
        val grand = kotlin.math.max(largeur, hauteur)
        val echelle = if (grand < 256f) 512f / grand else kotlin.math.min(maxCote / grand, 2f)
        val l = kotlin.math.max(1, kotlin.math.min(maxCote, (largeur * echelle).toInt()))
        val h = kotlin.math.max(1, kotlin.math.min(maxCote, (hauteur * echelle).toInt()))
        val image = Bitmap.createBitmap(l, h, Bitmap.Config.ARGB_8888)
        peindreSurToile(android.graphics.Canvas(image), 0f, 0f, l.toFloat(), h.toFloat(), encre)
        return image
    }

    private fun pinceau(j: org.json.JSONObject, encre: Color, opacite: Double, forme: android.graphics.Path): android.graphics.Paint {
        val p = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG)
        val part = (opacite * (jNombre(j, "opacite") ?: 1.0)).coerceIn(0.0, 1.0).toFloat()
        val l = j.optJSONObject("degrade")
        val r = j.optJSONObject("radial")
        val arrets = jObjets((l ?: r)?.optJSONArray("arrets")).map { (jCouleur(it.opt("c")) ?: Color.Transparent) to (jNombre(it, "p") ?: 0.0).toFloat() }
        if (arrets.isEmpty()) {
            val c = jCouleur(j.opt("couleur")) ?: encre
            p.color = c.copy(alpha = c.alpha * part).toArgb()
            return p
        }
        val deux = if (arrets.size == 1) arrets + arrets else arrets
        val couleurs = IntArray(deux.size) { deux[it].first.toArgb() }
        val places = FloatArray(deux.size) { deux[it].second }
        p.shader = if (l != null) {
            val de = l.optJSONArray("de")?.let(::jNombres) ?: DoubleArray(2)
            val a = l.optJSONArray("a")?.let(::jNombres) ?: DoubleArray(2)
            android.graphics.LinearGradient(de[0].toFloat(), de[1].toFloat(), a[0].toFloat(), a[1].toFloat(), couleurs, places, android.graphics.Shader.TileMode.CLAMP)
        } else android.graphics.RadialGradient(r!!.optDouble("cx").toFloat(), r.optDouble("cy").toFloat(), kotlin.math.max(0.01, r.optDouble("r")).toFloat(), couleurs, places, android.graphics.Shader.TileMode.CLAMP)
        // Les proportions d'un dégradé se lisent dans la boîte de la forme.
        val boite = android.graphics.RectF().also { forme.computeBounds(it, true) }
        p.shader.setLocalMatrix(android.graphics.Matrix().apply { setScale(kotlin.math.max(0.001f, boite.width()), kotlin.math.max(0.001f, boite.height())); postTranslate(boite.left, boite.top) })
        p.alpha = kotlin.math.round(part * 255).toInt()
        return p
    }

    companion object {
        private fun jMot(o: org.json.JSONObject, nom: String): String? = o.opt(nom) as? String
        private fun jNombre(o: org.json.JSONObject, nom: String): Double? = (o.opt(nom) as? Number)?.toDouble()
        private fun jNombres(a: org.json.JSONArray): DoubleArray = DoubleArray(a.length()) { (a.opt(it) as? Number)?.toDouble() ?: 0.0 }
        private fun jObjets(a: org.json.JSONArray?): List<org.json.JSONObject> = if (a == null) emptyList() else (0 until a.length()).mapNotNull { a.optJSONObject(it) }
        private fun jCouleur(lu: Any?): Color? {
            val c = lu as? org.json.JSONArray ?: return null
            fun n(i: Int) = c.optDouble(i, if (i == 3) 1.0 else 0.0).toFloat().coerceIn(0f, 1f)
            return Color(n(0), n(1), n(2), n(3))
        }

        /** Lit un document SVG à l'exécution (fichier, adresse distante ou data:image/svg+xml) dans le format d'IconeDessin. */
        fun depuisSvg(texteSvg: String): IconeDessin? = jsonDepuisSvgHumalis(texteSvg)?.let(::IconeDessin)
    }
}

// ─── Lecture SVG dynamique ───

private class NoeudSvgDyn(val tag: String, val attrs: Map<String, String>, val parent: NoeudSvgDyn? = null, val texte: String? = null) {
    val enfants = ArrayList<NoeudSvgDyn>()
}

private val COULEURS_NOMMEES_SVG = mapOf(
    "white" to doubleArrayOf(1.0, 1.0, 1.0, 1.0), "black" to doubleArrayOf(0.0, 0.0, 0.0, 1.0),
    "transparent" to doubleArrayOf(0.0, 0.0, 0.0, 0.0), "none" to doubleArrayOf(0.0, 0.0, 0.0, 0.0),
    "red" to doubleArrayOf(1.0, 0.0, 0.0, 1.0), "blue" to doubleArrayOf(0.0, 0.0, 1.0, 1.0),
    "green" to doubleArrayOf(0.0, 0.5, 0.0, 1.0), "lime" to doubleArrayOf(0.0, 1.0, 0.0, 1.0),
    "yellow" to doubleArrayOf(1.0, 1.0, 0.0, 1.0), "orange" to doubleArrayOf(1.0, 0.647, 0.0, 1.0),
    "purple" to doubleArrayOf(0.5, 0.0, 0.5, 1.0), "gray" to doubleArrayOf(0.5, 0.5, 0.5, 1.0),
    "grey" to doubleArrayOf(0.5, 0.5, 0.5, 1.0), "silver" to doubleArrayOf(0.753, 0.753, 0.753, 1.0),
    "cyan" to doubleArrayOf(0.0, 1.0, 1.0, 1.0), "aqua" to doubleArrayOf(0.0, 1.0, 1.0, 1.0),
    "magenta" to doubleArrayOf(1.0, 0.0, 1.0, 1.0), "fuchsia" to doubleArrayOf(1.0, 0.0, 1.0, 1.0),
    "navy" to doubleArrayOf(0.0, 0.0, 0.5, 1.0), "teal" to doubleArrayOf(0.0, 0.5, 0.5, 1.0),
    "olive" to doubleArrayOf(0.5, 0.5, 0.0, 1.0), "maroon" to doubleArrayOf(0.5, 0.0, 0.0, 1.0),
    "gold" to doubleArrayOf(1.0, 0.843, 0.0, 1.0), "pink" to doubleArrayOf(1.0, 0.753, 0.796, 1.0),
    "coral" to doubleArrayOf(1.0, 0.498, 0.314, 1.0), "crimson" to doubleArrayOf(0.863, 0.078, 0.235, 1.0),
    "indigo" to doubleArrayOf(0.294, 0.0, 0.51, 1.0), "violet" to doubleArrayOf(0.933, 0.51, 0.933, 1.0),
    "turquoise" to doubleArrayOf(0.251, 0.878, 0.816, 1.0), "steelblue" to doubleArrayOf(0.275, 0.51, 0.706, 1.0),
    "skyblue" to doubleArrayOf(0.529, 0.808, 0.922, 1.0), "tomato" to doubleArrayOf(1.0, 0.388, 0.278, 1.0),
)

private fun couleurSvgDyn(v: String?, opacite: Double = 1.0): org.json.JSONArray? {
    if (v == null) return null
    val t = v.trim().lowercase(java.util.Locale.ROOT)
    if (t.isEmpty() || t == "currentcolor" || t == "none") return null
    var c = COULEURS_NOMMEES_SVG[t]?.copyOf()
    if (c == null && t.startsWith("#")) {
        val hex = t.substring(1)
        if (hex.all { it in '0'..'9' || it in 'a'..'f' } && (hex.length in listOf(3, 4, 6, 8))) {
            val x = if (hex.length <= 4) hex.map { "" + it + it }.joinToString("") else hex
            c = doubleArrayOf(
                x.substring(0, 2).toInt(16) / 255.0,
                x.substring(2, 4).toInt(16) / 255.0,
                x.substring(4, 6).toInt(16) / 255.0,
                if (x.length == 8) x.substring(6, 8).toInt(16) / 255.0 else 1.0,
            )
        }
    }
    if (c == null && (t.startsWith("rgb(") || t.startsWith("rgba(")) && t.endsWith(")")) {
        val ps = t.substring(t.indexOf('(') + 1, t.length - 1).split(Regex("[\\s,/]+")).filter { it.isNotEmpty() }
        if (ps.size >= 3) {
            fun comp(s: String) = if (s.endsWith("%")) (s.dropLast(1).toDoubleOrNull() ?: 0.0) * 2.55 else (s.toDoubleOrNull() ?: 0.0)
            val a = if (ps.size >= 4) { val s = ps[3]; if (s.endsWith("%")) (s.dropLast(1).toDoubleOrNull() ?: 100.0) / 100.0 else (s.toDoubleOrNull() ?: 1.0) } else 1.0
            c = doubleArrayOf((comp(ps[0]) / 255.0).coerceIn(0.0, 1.0), (comp(ps[1]) / 255.0).coerceIn(0.0, 1.0), (comp(ps[2]) / 255.0).coerceIn(0.0, 1.0), a.coerceIn(0.0, 1.0))
        }
    }
    return c?.let { org.json.JSONArray().put(it[0]).put(it[1]).put(it[2]).put((it[3] * opacite).coerceIn(0.0, 1.0)) }
}

private fun lireAttributsSvgDyn(source: String): Map<String, String> {
    val attrs = LinkedHashMap<String, String>()
    for (m in Regex("([\\w:.-]+)\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)')").findAll(source)) {
        val cle = m.groupValues[1].let { if (it.equals("viewbox", ignoreCase = true)) "viewBox" else if (it.equals("preserveaspectratio", ignoreCase = true)) "preserveAspectRatio" else it }
        attrs[cle] = if (m.groups[2] != null) m.groupValues[2] else m.groupValues[3]
    }
    return attrs
}

private fun composerMatriceSvg(m: DoubleArray, n: DoubleArray) = doubleArrayOf(
    m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
)

private fun lireTransfoSvgDyn(v: String?): DoubleArray {
    val id = doubleArrayOf(1.0, 0.0, 0.0, 1.0, 0.0, 0.0)
    if (v.isNullOrBlank() || v.trim().equals("none", ignoreCase = true)) return id
    var m = id
    fun ang(s: String): Double = when {
        s.endsWith("rad") -> (s.dropLast(3).toDoubleOrNull() ?: 0.0) * 180.0 / Math.PI
        s.endsWith("turn") -> (s.dropLast(4).toDoubleOrNull() ?: 0.0) * 360.0
        s.endsWith("deg") -> s.dropLast(3).toDoubleOrNull() ?: 0.0
        else -> s.toDoubleOrNull() ?: 0.0
    }
    fun num(s: String?): Double = Regex("^[-+]?(?:\\d+\\.?\\d*|\\.\\d+)(?:[eE][-+]?\\d+)?").find(s?.trim() ?: "")?.value?.toDoubleOrNull() ?: 0.0
    for (f in Regex("([a-zA-Z0-9]+)\\s*\\(([^)]*)\\)").findAll(v)) {
        val a = f.groupValues[2].trim().split(Regex("[\\s,]+")).filter { it.isNotEmpty() }
        val n = when (f.groupValues[1].lowercase(java.util.Locale.ROOT)) {
            "translate" -> doubleArrayOf(1.0, 0.0, 0.0, 1.0, num(a.getOrNull(0)), num(a.getOrNull(1)))
            "translatex" -> doubleArrayOf(1.0, 0.0, 0.0, 1.0, num(a.getOrNull(0)), 0.0)
            "translatey" -> doubleArrayOf(1.0, 0.0, 0.0, 1.0, 0.0, num(a.getOrNull(0)))
            "scale" -> { val sx = a.getOrNull(0)?.let(::num) ?: 1.0; val sy = if (a.size >= 2) num(a[1]) else sx; doubleArrayOf(sx, 0.0, 0.0, sy, 0.0, 0.0) }
            "scalex" -> doubleArrayOf(a.getOrNull(0)?.let(::num) ?: 1.0, 0.0, 0.0, 1.0, 0.0, 0.0)
            "scaley" -> doubleArrayOf(1.0, 0.0, 0.0, a.getOrNull(0)?.let(::num) ?: 1.0, 0.0, 0.0)
            "rotate" -> {
                val r = ang(a.getOrNull(0) ?: "0") * Math.PI / 180.0
                val co = kotlin.math.cos(r); val si = kotlin.math.sin(r)
                val rot = doubleArrayOf(co, si, -si, co, 0.0, 0.0)
                if (a.size >= 3) {
                    val cx = num(a[1]); val cy = num(a[2])
                    composerMatriceSvg(composerMatriceSvg(doubleArrayOf(1.0, 0.0, 0.0, 1.0, cx, cy), rot), doubleArrayOf(1.0, 0.0, 0.0, 1.0, -cx, -cy))
                } else rot
            }
            "skewx" -> doubleArrayOf(1.0, 0.0, kotlin.math.tan(ang(a.getOrNull(0) ?: "0") * Math.PI / 180.0), 1.0, 0.0, 0.0)
            "skewy" -> doubleArrayOf(1.0, kotlin.math.tan(ang(a.getOrNull(0) ?: "0") * Math.PI / 180.0), 0.0, 1.0, 0.0, 0.0)
            "matrix" -> if (a.size >= 6) DoubleArray(6) { num(a[it]) } else id
            else -> id
        }
        m = composerMatriceSvg(m, n)
    }
    return m
}

private fun arcEnCourbesSvgDyn(x0: Double, y0: Double, rxLu: Double, ryLu: Double, angle: Double, grand: Boolean, sens: Boolean, x: Double, y: Double): List<DoubleArray> {
    if (rxLu == 0.0 || ryLu == 0.0) return listOf(doubleArrayOf(x0, y0, x, y, x, y))
    var rx = kotlin.math.abs(rxLu); var ry = kotlin.math.abs(ryLu)
    val phi = angle * Math.PI / 180.0
    val c = kotlin.math.cos(phi); val s = kotlin.math.sin(phi)
    val dx = (x0 - x) / 2.0; val dy = (y0 - y) / 2.0
    val xp = c * dx + s * dy; val yp = -s * dx + c * dy
    val lambda = (xp * xp) / (rx * rx) + (yp * yp) / (ry * ry)
    if (lambda > 1.0) { val k = kotlin.math.sqrt(lambda); rx *= k; ry *= k }
    val num = rx * rx * ry * ry - rx * rx * yp * yp - ry * ry * xp * xp
    val den = rx * rx * yp * yp + ry * ry * xp * xp
    val k = (if (grand == sens) -1.0 else 1.0) * (if (den <= 0.0) 0.0 else kotlin.math.sqrt(kotlin.math.max(0.0, num / den)))
    val cxp = k * rx * yp / ry; val cyp = -k * ry * xp / rx
    val cx = c * cxp - s * cyp + (x0 + x) / 2.0; val cy = s * cxp + c * cyp + (y0 + y) / 2.0
    val t1 = kotlin.math.atan2((yp - cyp) / ry, (xp - cxp) / rx)
    var dt = kotlin.math.atan2((-yp - cyp) / ry, (-xp - cxp) / rx) - t1
    if (sens && dt < 0.0) dt += 2.0 * Math.PI
    if (!sens && dt > 0.0) dt -= 2.0 * Math.PI
    val n = kotlin.math.max(1, kotlin.math.ceil(kotlin.math.abs(dt) / (Math.PI / 2.0)).toInt())
    val pas = dt / n
    val t = (4.0 / 3.0) * kotlin.math.tan(pas / 4.0)
    fun ptX(a: Double, b: Double) = c * rx * a - s * ry * b + cx
    fun ptY(a: Double, b: Double) = s * rx * a + c * ry * b + cy
    return (0 until n).map { i ->
        val a = t1 + i * pas; val b = a + pas
        val ca = kotlin.math.cos(a); val sa = kotlin.math.sin(a)
        val cb = kotlin.math.cos(b); val sb = kotlin.math.sin(b)
        doubleArrayOf(ptX(ca - t * sa, sa + t * ca), ptY(ca - t * sa, sa + t * ca), ptX(cb + t * sb, sb - t * cb), ptY(cb + t * sb, sb - t * cb), ptX(cb, sb), ptY(cb, sb))
    }
}

private fun lireCheminSvgDyn(d: String): Pair<String, DoubleArray> {
    val jetons = Regex("[a-zA-Z]|[-+]?(?:\\d+\\.?\\d*|\\.\\d+)(?:[eE][-+]?\\d+)?").findAll(d).map { it.value }.toMutableList()
    var i = 0
    val commandes = StringBuilder()
    val valeurs = ArrayList<Double>()
    var x = 0.0; var y = 0.0; var departX = 0.0; var departY = 0.0; var ctrlX = 0.0; var ctrlY = 0.0
    var cmd = ""; var prec = ""
    fun nb(): Double = if (i < jetons.size) jetons[i++].toDoubleOrNull() ?: 0.0 else 0.0
    fun drap(): Boolean {
        if (i >= jetons.size) return false
        val j = jetons[i]
        if (j == "0" || j == "1") { i++; return j == "1" }
        val v = j.startsWith("1")
        val reste = j.drop(1)
        if (reste.isEmpty()) i++ else jetons[i] = reste
        return v
    }
    fun courbe(a: Double, b: Double, c: Double, e: Double, f: Double, g: Double) {
        commandes.append('C'); valeurs.add(a); valeurs.add(b); valeurs.add(c); valeurs.add(e); valeurs.add(f); valeurs.add(g)
        ctrlX = c; ctrlY = e; x = f; y = g
    }
    while (i < jetons.size) {
        if (jetons[i].length == 1 && jetons[i][0].isLetter()) cmd = jetons[i++]
        else if (cmd.isEmpty()) { i++; continue }
        val rel = cmd == cmd.lowercase(java.util.Locale.ROOT)
        val ox = if (rel) x else 0.0
        val oy = if (rel) y else 0.0
        when (cmd.uppercase(java.util.Locale.ROOT)) {
            "M" -> { x = ox + nb(); y = oy + nb(); departX = x; departY = y; commandes.append('M'); valeurs.add(x); valeurs.add(y); cmd = if (rel) "l" else "L"; prec = "M"; continue }
            "L" -> { x = ox + nb(); y = oy + nb(); commandes.append('L'); valeurs.add(x); valeurs.add(y) }
            "H" -> { x = ox + nb(); commandes.append('L'); valeurs.add(x); valeurs.add(y) }
            "V" -> { y = oy + nb(); commandes.append('L'); valeurs.add(x); valeurs.add(y) }
            "C" -> courbe(ox + nb(), oy + nb(), ox + nb(), oy + nb(), ox + nb(), oy + nb())
            "S" -> {
                val a = if (prec == "C" || prec == "S") 2 * x - ctrlX else x
                val b = if (prec == "C" || prec == "S") 2 * y - ctrlY else y
                courbe(a, b, ox + nb(), oy + nb(), ox + nb(), oy + nb())
            }
            "Q", "T" -> {
                val qx: Double; val qy: Double
                if (cmd.uppercase(java.util.Locale.ROOT) == "Q") { qx = ox + nb(); qy = oy + nb() }
                else { qx = if (prec == "Q" || prec == "T") 2 * x - ctrlX else x; qy = if (prec == "Q" || prec == "T") 2 * y - ctrlY else y }
                val f = ox + nb(); val g = oy + nb()
                val x0 = x; val y0 = y
                courbe(x0 + (2.0 / 3.0) * (qx - x0), y0 + (2.0 / 3.0) * (qy - y0), f + (2.0 / 3.0) * (qx - f), g + (2.0 / 3.0) * (qy - g), f, g)
                ctrlX = qx; ctrlY = qy
            }
            "A" -> {
                val rx = nb(); val ry = nb(); val ang = nb(); val grand = drap(); val sens = drap(); val f = ox + nb(); val g = oy + nb()
                for (c in arcEnCourbesSvgDyn(x, y, rx, ry, ang, grand, sens, f, g)) courbe(c[0], c[1], c[2], c[3], c[4], c[5])
            }
            // Un nombre après « Z » ne veut rien dire : sans cela, il se relirait sans fin.
            "Z" -> { commandes.append('Z'); x = departX; y = departY; prec = "Z"; cmd = ""; continue }
            else -> i++
        }
        prec = cmd.uppercase(java.util.Locale.ROOT)
    }
    return commandes.toString() to DoubleArray(valeurs.size) { valeurs[it] }
}

private fun cheminFormeSvgDyn(tag: String, attrs: Map<String, String>): String? {
    fun n(cle: String, def: Double = 0.0) = Regex("^[-+]?(?:\\d+\\.?\\d*|\\.\\d+)(?:[eE][-+]?\\d+)?").find(attrs[cle]?.trim() ?: "")?.value?.toDoubleOrNull() ?: def
    return when (tag) {
        "path" -> attrs["d"]
        "circle" -> { val r = n("r"); if (r <= 0.0) null else { val cx = n("cx"); val cy = n("cy"); "M" + (cx - r) + " " + cy + "A" + r + " " + r + " 0 1 0 " + (cx + r) + " " + cy + "A" + r + " " + r + " 0 1 0 " + (cx - r) + " " + cy + "Z" } }
        "ellipse" -> { val rx = n("rx"); val ry = n("ry"); if (rx <= 0.0 || ry <= 0.0) null else { val cx = n("cx"); val cy = n("cy"); "M" + (cx - rx) + " " + cy + "A" + rx + " " + ry + " 0 1 0 " + (cx + rx) + " " + cy + "A" + rx + " " + ry + " 0 1 0 " + (cx - rx) + " " + cy + "Z" } }
        "line" -> "M" + n("x1") + " " + n("y1") + "L" + n("x2") + " " + n("y2")
        "polyline", "polygon" -> {
            val pts = (attrs["points"] ?: "").trim().split(Regex("[\\s,]+")).filter { it.isNotEmpty() }
            if (pts.size < 4) null else buildString {
                var k = 0
                while (k + 1 < pts.size) { append(if (k == 0) 'M' else 'L').append(pts[k]).append(' ').append(pts[k + 1]); k += 2 }
                if (tag == "polygon") append('Z')
            }
        }
        "rect" -> {
            val x = n("x"); val y = n("y"); val l = n("width"); val h = n("height")
            if (l <= 0.0 || h <= 0.0) null else {
                val r = kotlin.math.min(n("rx", n("ry")), kotlin.math.min(l / 2.0, h / 2.0))
                if (r <= 0.0) "M" + x + " " + y + "H" + (x + l) + "V" + (y + h) + "H" + x + "Z"
                else "M" + (x + r) + " " + y + "H" + (x + l - r) + "A" + r + " " + r + " 0 0 1 " + (x + l) + " " + (y + r) + "V" + (y + h - r) + "A" + r + " " + r + " 0 0 1 " + (x + l - r) + " " + (y + h) + "H" + (x + r) + "A" + r + " " + r + " 0 0 1 " + x + " " + (y + h - r) + "V" + (y + r) + "A" + r + " " + r + " 0 0 1 " + (x + r) + " " + y + "Z"
            }
        }
        else -> null
    }
}

private fun declsCssSvgDyn(texte: String): List<Pair<String, String>> =
    texte.split(';').mapNotNull { m ->
        val idx = m.indexOf(':')
        if (idx < 0) null else {
            val k = m.substring(0, idx).trim().lowercase(java.util.Locale.ROOT)
            val v = m.substring(idx + 1).replace(Regex("!\\s*important\\s*$", RegexOption.IGNORE_CASE), "").trim()
            if (k.isNotEmpty() && v.isNotEmpty()) k to v else null
        }
    }

/** Un dessin venu de l'extérieur : au-delà, ce n'est plus une image, et le lire remplirait la mémoire, le temps ou la pile de l'application. */
private const val SVG_LETTRES = 2_000_000
private const val SVG_ELEMENTS = 20_000
private const val SVG_PROFONDEUR = 200
private const val SVG_SELECTEURS = 2_000
private const val SVG_VERIFICATIONS_CSS = 4_000_000L

internal fun jsonDepuisSvgHumalis(texteSvg: String): String? {
    if (texteSvg.length > SVG_LETTRES) return null
    val propre = texteSvg.removePrefix("\uFEFF")
        .replace(Regex("<!--[\\s\\S]*?-->"), "")
        .replace(Regex("<\\?[\\s\\S]*?\\?>"), "")
        .replace(Regex("<!DOCTYPE[^>]*>", RegexOption.IGNORE_CASE), "")
    val entete = Regex("<svg\\b([^>]*)>", RegexOption.IGNORE_CASE).find(propre) ?: return null
    val attrsRacine = lireAttributsSvgDyn(entete.groupValues[1])
    val corps = propre.substring(entete.range.last + 1).replace(Regex("</svg>\\s*$", RegexOption.IGNORE_CASE), "")
    val racine = NoeudSvgDyn("svg", attrsRacine)
    var courant = racine
    fun estNomBalise(c: Char): Boolean = c.isLetterOrDigit() || c == '_' || c == ':' || c == '-'
    var pos = 0
    var elements = 0
    var profondeur = 0
    while (pos < corps.length) {
        val d = corps.indexOf('<', pos)
        if (d < 0 || d + 1 >= corps.length) break
        var p = d + 1
        val fermante = corps[p] == '/'
        if (fermante) p++
        val debutNom = p
        while (p < corps.length && estNomBalise(corps[p])) p++
        if (p == debutNom) { pos = d + 1; continue }
        val nomBrut = corps.substring(debutNom, p)
        var q = p
        var quote = '\u0000'
        var finBalise = -1
        while (q < corps.length) {
            val ch = corps[q]
            if (quote != '\u0000') {
                if (ch == quote) quote = '\u0000'
            } else if (ch == '"' || ch == '\'') {
                quote = ch
            } else if (ch == '>') {
                finBalise = q; break
            } else if (ch == '<') {
                break
            }
            q++
        }
        if (finBalise < 0) { pos = q.coerceAtLeast(d + 1); continue }
        if (++elements > SVG_ELEMENTS || profondeur > SVG_PROFONDEUR) return null
        val trancheAttrs = corps.substring(p, finBalise)
        val autoFermante = !fermante && trancheAttrs.trimEnd().endsWith("/")
        val texteAttrs = if (autoFermante) trancheAttrs.trimEnd().dropLast(1) else trancheAttrs
        if (!fermante && nomBrut.equals("style", ignoreCase = true)) {
            if (autoFermante) {
                courant.enfants.add(NoeudSvgDyn("style", lireAttributsSvgDyn(texteAttrs), courant, ""))
                pos = finBalise + 1
                continue
            }
            val finStyle = corps.indexOf("</style>", finBalise + 1, ignoreCase = true)
            if (finStyle < 0) { pos = finBalise + 1; continue }
            courant.enfants.add(NoeudSvgDyn("style", lireAttributsSvgDyn(texteAttrs), courant, corps.substring(finBalise + 1, finStyle).replace(Regex("<!\\[CDATA\\[|\\]\\]>"), "")))
            pos = finStyle + 8
            continue
        }
        val brut = nomBrut.lowercase(java.util.Locale.ROOT).removePrefix("svg:")
        val tag = when (brut) { "lineargradient" -> "linearGradient"; "radialgradient" -> "radialGradient"; else -> brut }
        pos = finBalise + 1
        if (fermante) {
            var n: NoeudSvgDyn? = courant
            while (n != null && n !== racine) { if (n.tag.equals(tag, ignoreCase = true)) { courant = n.parent ?: racine; break }; n = n.parent }
            profondeur = generateSequence(courant) { it.parent }.count() - 1
            continue
        }
        val noeud = NoeudSvgDyn(tag, lireAttributsSvgDyn(texteAttrs), courant)
        courant.enfants.add(noeud)
        if (!autoFermante) { courant = noeud; profondeur++ }
    }

    fun dim(cle: String): Double? {
        val b = attrsRacine[cle]?.trim() ?: return null
        if (b.isEmpty() || b.endsWith("%")) return null
        return Regex("^[-+]?(?:\\d+\\.?\\d*|\\.\\d+)").find(b)?.value?.toDoubleOrNull()?.takeIf { it > 0.0 }
    }
    val vb = attrsRacine["viewBox"]?.trim()?.split(Regex("[\\s,]+"))?.mapNotNull { it.toDoubleOrNull() }
    val bx: Double; val by: Double; val bw: Double; val bh: Double
    if (vb != null && vb.size == 4 && vb[2] > 0.0 && vb[3] > 0.0) { bx = vb[0]; by = vb[1]; bw = vb[2]; bh = vb[3] }
    else { val l = dim("width"); val h = dim("height"); bx = 0.0; by = 0.0; bw = l ?: h ?: 24.0; bh = h ?: l ?: 24.0 }

    // Règles CSS simples des <style> du SVG (balise, .classe, #id), lues une seule fois.
    val motifSimpleCss = Regex("^([a-zA-Z][\\w-]*|\\*)?((?:[.#][\\w-]+)*)$")
    val motifModCss = Regex("[.#][\\w-]+")
    val motifBlancsCss = Regex("\\s+")
    class PartieSelSvg(val tag: String, val id: String?, val classes: List<String>)
    fun lirePartieSel(sel: String): PartieSelSvg? {
        val m = motifSimpleCss.matchEntire(sel) ?: return null
        val t = m.groupValues[1].let { if (it == "*") "" else it.lowercase(java.util.Locale.ROOT) }
        var id: String? = null
        val classes = ArrayList<String>()
        for (mod in motifModCss.findAll(m.groupValues[2])) {
            val v = mod.value
            if (v[0] == '#') {
                if (id != null && id != v.substring(1)) return null
                id = v.substring(1)
            } else classes.add(v.substring(1))
        }
        return PartieSelSvg(t, id, classes)
    }
    class RegleCss(val parties: List<PartieSelSvg>, val poids: Int, val decls: List<Pair<String, String>>)
    val regles = ArrayList<RegleCss>()
    var totalSelecteurs = 0
    var tropDeStyles = false
    fun lireStyles(n: NoeudSvgDyn) {
        if (tropDeStyles) return
        if (n.tag == "style" && n.texte != null) {
            val css = n.texte.replace(Regex("/\\*[\\s\\S]*?\\*/"), "")
            var idx = 0
            while (idx < css.length) {
                val o = css.indexOf('{', idx); if (o < 0) break
                var prof = 1; var f = o + 1
                while (f < css.length && prof > 0) { if (css[f] == '{') prof++ else if (css[f] == '}') prof--; f++ }
                val tete = css.substring(idx, o).trim()
                val dedans = css.substring(o + 1, (f - 1).coerceAtLeast(o + 1))
                idx = f
                if (!tete.startsWith("@")) {
                    val morc = tete.split(',')
                    totalSelecteurs += morc.size
                    if (totalSelecteurs > SVG_SELECTEURS) { tropDeStyles = true; return }
                    val ds = declsCssSvgDyn(dedans)
                    for (s in morc) {
                        val st = s.trim()
                        if (st.isEmpty()) continue
                        val brutes = st.split(motifBlancsCss).filter { it.isNotEmpty() }
                        val lues = brutes.map(::lirePartieSel)
                        if (lues.isNotEmpty() && lues.all { it != null }) {
                            val poids = st.count { it == '#' } * 10000 + st.count { it == '.' } * 100 + (if (st[0].isLetter()) 1 else 0)
                            regles.add(RegleCss(lues.filterNotNull(), poids, ds))
                        }
                    }
                }
            }
        }
        for (e in n.enfants) { lireStyles(e); if (tropDeStyles) return }
    }
    lireStyles(racine)
    if (tropDeStyles || (elements + 1).toLong() * regles.size > SVG_VERIFICATIONS_CSS) return null

    val classesParNoeud = HashMap<NoeudSvgDyn, Set<String>>()
    fun classesDe(n: NoeudSvgDyn): Set<String> = classesParNoeud.getOrPut(n) {
        val brut = n.attrs["class"] ?: return@getOrPut emptySet()
        brut.split(motifBlancsCss).filter { it.isNotEmpty() }.toSet()
    }
    fun correspondSimple(p: PartieSelSvg, n: NoeudSvgDyn): Boolean {
        if (p.tag.isNotEmpty() && !p.tag.equals(n.tag, ignoreCase = true)) return false
        if (p.id != null && n.attrs["id"] != p.id) return false
        if (p.classes.isNotEmpty()) {
            val cs = classesDe(n)
            for (c in p.classes) if (c !in cs) return false
        }
        return true
    }

    val heritees = setOf("fill", "fill-opacity", "stroke", "stroke-width", "stroke-opacity", "stroke-linecap", "stroke-linejoin", "stroke-dasharray", "stroke-dashoffset", "color", "visibility")
    val presentation = heritees + setOf("opacity", "display", "transform", "vector-effect", "stop-color", "stop-opacity")
    val stylesNoeuds = HashMap<NoeudSvgDyn, Map<String, String>>()
    fun calculerStyles(n: NoeudSvgDyn, parent: Map<String, String>?) {
        val s = LinkedHashMap<String, String>()
        if (parent != null) for ((k, v) in parent) if (k in heritees) s[k] = v
        fun poser(k: String, v: String) { if (v == "inherit") { val h = parent?.get(k); if (h != null) s[k] = h else s.remove(k) } else s[k] = v }
        for ((k, v) in n.attrs) if (k.lowercase(java.util.Locale.ROOT) in presentation) poser(k.lowercase(java.util.Locale.ROOT), v)
        val applicables = regles.filter { r ->
            val parts = r.parties
            if (!correspondSimple(parts.last(), n)) false
            else if (parts.size == 1) true
            else {
                var cur = n.parent
                var pi = parts.size - 2
                while (cur != null && pi >= 0) { if (correspondSimple(parts[pi], cur)) pi--; cur = cur.parent }
                pi < 0
            }
        }.sortedBy { it.poids }
        for (r in applicables) for ((k, v) in r.decls) poser(k, v)
        n.attrs["style"]?.let { for ((k, v) in declsCssSvgDyn(it)) poser(k, v) }
        stylesNoeuds[n] = s
        for (e in n.enfants) calculerStyles(e, s)
    }
    calculerStyles(racine, null)

    // Dégradés linéaires et radiaux.
    fun partDeg(v: String?, d: Double): Double = if (v == null) d else if (v.trim().endsWith("%")) (v.trim().dropLast(1).toDoubleOrNull() ?: (d * 100.0)) / 100.0 else (v.trim().toDoubleOrNull() ?: d)
    val noeudsDeg = LinkedHashMap<String, NoeudSvgDyn>()
    fun chercherDeg(n: NoeudSvgDyn) {
        if ((n.tag == "linearGradient" || n.tag == "radialGradient") && !n.attrs["id"].isNullOrEmpty()) noeudsDeg[n.attrs["id"]!!] = n
        n.enfants.forEach(::chercherDeg)
    }
    chercherDeg(racine)
    fun arretsDe(n: NoeudSvgDyn, vus: MutableSet<NoeudSvgDyn> = HashSet()): org.json.JSONArray {
        val arr = org.json.JSONArray()
        for (e in n.enfants) if (e.tag == "stop") {
            val st = stylesNoeuds[e] ?: emptyMap()
            val c = couleurSvgDyn(st["stop-color"] ?: "black", st["stop-opacity"]?.toDoubleOrNull() ?: 1.0)
            if (c != null) arr.put(org.json.JSONObject().put("p", partDeg(e.attrs["offset"], 0.0).coerceIn(0.0, 1.0)).put("c", c))
        }
        val lien = (n.attrs["href"] ?: n.attrs["xlink:href"])?.removePrefix("#")
        if (arr.length() == 0 && lien != null && noeudsDeg.containsKey(lien) && vus.add(n)) return arretsDe(noeudsDeg[lien]!!, vus)
        return arr
    }
    val lineaires = HashMap<String, org.json.JSONObject>()
    val radiaux = HashMap<String, org.json.JSONObject>()
    for ((id, n) in noeudsDeg) {
        if (n.tag == "linearGradient") {
            lineaires[id] = org.json.JSONObject()
                .put("de", org.json.JSONArray().put(partDeg(n.attrs["x1"], 0.0)).put(partDeg(n.attrs["y1"], 0.0)))
                .put("a", org.json.JSONArray().put(partDeg(n.attrs["x2"], 1.0)).put(partDeg(n.attrs["y2"], 0.0)))
                .put("arrets", arretsDe(n))
        } else {
            val cx = partDeg(n.attrs["cx"], 0.5); val cy = partDeg(n.attrs["cy"], 0.5)
            radiaux[id] = org.json.JSONObject().put("cx", cx).put("cy", cy).put("r", partDeg(n.attrs["r"], 0.5)).put("arrets", arretsDe(n))
        }
    }

    val horsDessin = setOf("defs", "style", "title", "desc", "metadata", "lineargradient", "radialgradient", "filter", "clippath", "mask", "pattern", "marker", "symbol")
    val formesConnues = setOf("path", "circle", "ellipse", "line", "polyline", "polygon", "rect")
    val traces = org.json.JSONArray()

    fun visiter(n: NoeudSvgDyn, m: DoubleArray, opacite: Double) {
        val st = stylesNoeuds[n] ?: emptyMap()
        if (st["display"] == "none") return
        val tag = n.tag.lowercase(java.util.Locale.ROOT)
        if (n !== racine && tag in horsDessin) return
        val mIci = composerMatriceSvg(m, lireTransfoSvgDyn(st["transform"] ?: n.attrs["transform"]))
        val opLocale = st["opacity"]?.toDoubleOrNull() ?: 1.0
        val opTotale = (opacite * opLocale).coerceIn(0.0, 1.0)
        if (tag !in formesConnues) {
            for (e in n.enfants) visiter(e, mIci, opTotale)
            return
        }
        if (st["visibility"] == "hidden") return
        val d = cheminFormeSvgDyn(tag, n.attrs) ?: return
        val (cmds, vals) = lireCheminSvgDyn(d)
        if (cmds.isEmpty()) return
        val valsArr = org.json.JSONArray()
        var k = 0
        while (k + 1 < vals.size) {
            val x = vals[k]; val y = vals[k + 1]
            valsArr.put(mIci[0] * x + mIci[2] * y + mIci[4])
            valsArr.put(mIci[1] * x + mIci[3] * y + mIci[5])
            k += 2
        }
        val echelleTrait = kotlin.math.sqrt(kotlin.math.abs(mIci[0] * mIci[3] - mIci[1] * mIci[2])).let { if (it > 0.0) it else 1.0 }
        val fill = st["fill"] ?: "black"
        val stroke = st["stroke"]
        val fixe = st["vector-effect"] == "non-scaling-stroke"
        fun parTrait(v: Double) = if (fixe) v else v * echelleTrait
        val tr = org.json.JSONObject().put("commandes", cmds).put("valeurs", valsArr)
        if (!fill.equals("none", ignoreCase = true) && !fill.equals("transparent", ignoreCase = true) && tag != "line") {
            val urlFond = Regex("^url\\(\\s*#([^)\\s]+)\\s*\\)").find(fill)?.groupValues?.get(1)
            val remp = org.json.JSONObject().put("opacite", (st["fill-opacity"]?.toDoubleOrNull() ?: 1.0).coerceIn(0.0, 1.0))
            val cFond = couleurSvgDyn(fill)
            if (cFond != null) remp.put("couleur", cFond)
            if (urlFond != null && lineaires.containsKey(urlFond)) remp.put("degrade", lineaires[urlFond])
            if (urlFond != null && radiaux.containsKey(urlFond)) remp.put("radial", radiaux[urlFond])
            tr.put("remplissage", remp)
        }
        if (stroke != null && !stroke.equals("none", ignoreCase = true) && !stroke.equals("transparent", ignoreCase = true)) {
            val ep = parTrait(st["stroke-width"]?.toDoubleOrNull() ?: 1.0)
            if (ep > 0.0) {
                val trObj = org.json.JSONObject()
                    .put("epaisseur", ep)
                    .put("opacite", (st["stroke-opacity"]?.toDoubleOrNull() ?: 1.0).coerceIn(0.0, 1.0))
                couleurSvgDyn(stroke)?.let { trObj.put("couleur", it) }
                if (fixe) trObj.put("fixe", true)
                val dash = st["stroke-dasharray"]
                if (dash != null && dash != "none") {
                    val ts = dash.split(Regex("[\\s,]+")).mapNotNull { it.toDoubleOrNull()?.let(::parTrait) }
                    if (ts.isNotEmpty()) {
                        val ta = org.json.JSONArray(); ts.forEach { ta.put(it) }
                        trObj.put("tirets", ta)
                        st["stroke-dashoffset"]?.toDoubleOrNull()?.let { trObj.put("decalage", parTrait(it)) }
                    }
                }
                st["stroke-linecap"]?.let { trObj.put("bout", it) }
                st["stroke-linejoin"]?.let { trObj.put("jointure", it) }
                tr.put("trait", trObj)
            }
        }
        if (opTotale != 1.0) tr.put("op", opTotale)
        traces.put(tr)
    }

    visiter(racine, doubleArrayOf(1.0, 0.0, 0.0, 1.0, -bx, -by), 1.0)
    val res = org.json.JSONObject().put("largeur", bw).put("hauteur", bh).put("traces", traces)
    val cadre = (attrsRacine["preserveAspectRatio"] ?: "").trim()
    val cadrage = if (cadre.contains("slice")) "couvre" else if (cadre == "none") "etire" else null
    if (cadrage != null) res.put("cadrage", cadrage)
    val al = Regex("x(Min|Mid|Max)Y(Min|Mid|Max)").find(cadre)
    if (al != null && cadrage != "etire" && (al.groupValues[1] != "Mid" || al.groupValues[2] != "Mid")) {
        fun pl(s: String) = if (s == "Min") 0.0 else if (s == "Max") 1.0 else 0.5
        res.put("alignement", org.json.JSONArray().put(pl(al.groupValues[1])).put(pl(al.groupValues[2])))
    }
    return res.toString()
}

// ─── Fin lecture SVG dynamique ───
`;
