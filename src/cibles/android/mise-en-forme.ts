import { MISE_EN_FORME_KT } from '../commun/mise-en-forme-kotlin.js';

/** « texte m.contenu avec mise en forme » en Compose (MiseEnForme.kt, écrit seulement si une page s'en sert). */
export const MISE_EN_FORME_ANDROID = String.raw`// Produit par Humalis : un texte venu d'une IA ou d'un serveur, mis en forme.
package PAQUET

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.absolutePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withLink
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.isSpecified
import androidx.compose.ui.unit.sp

/** Chaque paragraphe est un seul Text, qui se replie ; les listes, les titres et les blocs de code sont de vrais éléments. */
@Composable
fun TexteMisEnFormeHumalis(
    texte: String, modifier: Modifier = Modifier, style: TextStyle = LocalTextStyle.current, color: Color = Color.Unspecified, textAlign: TextAlign? = null,
    fontWeight: FontWeight? = null, fontSize: TextUnit = TextUnit.Unspecified, letterSpacing: TextUnit = TextUnit.Unspecified, lineHeight: TextUnit = TextUnit.Unspecified,
    allure: AllureDuCode = AllureDuCode(MaterialTheme.colorScheme.surfaceVariant, encre = MaterialTheme.colorScheme.onSurfaceVariant, police = MaterialTheme.typography.bodyMedium.copy(fontFamily = FontFamily.Monospace)),
) {
    val blocs = remember(texte) { MiseEnForme.analyser(texte) }
    val base = style.merge(TextStyle(color = color, textAlign = textAlign ?: TextAlign.Unspecified, fontWeight = fontWeight, fontSize = fontSize, letterSpacing = letterSpacing, lineHeight = lineHeight))
    val lien = MaterialTheme.colorScheme.primary
    val discret = allure.mot.fond ?: MaterialTheme.colorScheme.surfaceVariant
    // Les écarts du site se comptent en « em » : 0,6 em entre deux blocs, 1,5 em de retrait par liste.
    val taille = if (base.fontSize.isSpecified) base.fontSize else 16.sp
    val em = with(LocalDensity.current) { taille.toDp() }
    Column(modifier, verticalArrangement = Arrangement.spacedBy(em * 0.6f)) {
        for (bloc in blocs) {
            val place = Modifier.padding(start = em * (1.5f * bloc.retrait))
            val contenu = remember(bloc, lien, discret) { enLigne(bloc.morceaux, lien, discret) }
            when (bloc.genre) {
                // Les titres du site : 1,35, 1,2 et 1,1 fois la taille du texte, en demi-gras, sur des lignes de 1,3 fois leur taille.
                "titre" -> {
                    val k = if (bloc.nombre == 1) 1.35f else if (bloc.nombre == 2) 1.2f else 1.1f
                    Text(contenu, place.semantics { heading() }, style = base.copy(fontSize = taille * k, fontWeight = FontWeight.SemiBold, lineHeight = taille * (k * 1.3f)))
                }
                "point" -> Row(place, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (bloc.numerote) Text(bloc.nombre.toString() + ".", style = base) else Text("•", Modifier.clearAndSetSemantics { }, style = base)
                    Text(contenu, style = base)
                }
                "code" -> Text(
                    remember(bloc, allure) { texteDuCode(bloc.code, allure) }, place.clip(RoundedCornerShape(allure.rayon)).background(allure.fond).bordsDuCode(allure.bords, RoundedCornerShape(allure.rayon)).horizontalScroll(rememberScrollState()).padding(allure.marges),
                    style = allure.police, color = allure.encre, softWrap = false,
                )
                "trait" -> if (allure.pixel != null) HorizontalDivider(place, allure.pixel, GRIS.copy(alpha = 0.35f)) else HorizontalDivider(place)
                "tableau" -> TableauMisEnForme(bloc, place, base, lien, discret, allure.pixel, em)
                else -> Text(contenu, place, style = base)
            }
        }
    }
}

/** Le gris des traits du site (« rgb(127 127 127) »), qui se voit sur un fond clair comme sur un fond sombre. */
private val GRIS = Color(0xFF7F7F7F)

/**
 * Le bord d'un bloc de code : un trait arrondi quand les quatre côtés sont pareils, sinon chaque côté à sa place. Il prend sa place
 * autour du texte, comme dans le navigateur.
 */
private fun Modifier.bordsDuCode(bords: List<AllureDuCode.Trait?>, forme: Shape): Modifier {
    if (bords.all { it == null }) return this
    val premier = bords[0]
    val trace = if (premier != null && bords.all { it == premier }) border(premier.epaisseur, premier.couleur, forme) else drawWithContent {
        drawContent()
        bords.forEachIndexed { i, t ->
            if (t == null) return@forEachIndexed
            val e = t.epaisseur.toPx()
            when (i) {
                0 -> drawRect(t.couleur, Offset.Zero, Size(size.width, e))
                1 -> drawRect(t.couleur, Offset(size.width - e, 0f), Size(e, size.height))
                2 -> drawRect(t.couleur, Offset(0f, size.height - e), Size(size.width, e))
                else -> drawRect(t.couleur, Offset.Zero, Size(e, size.height))
            }
        }
    }
    return trace.absolutePadding(bords[3]?.epaisseur ?: 0.dp, bords[0]?.epaisseur ?: 0.dp, bords[1]?.epaisseur ?: 0.dp, bords[2]?.epaisseur ?: 0.dp)
}

/**
 * L'allure du code : celle d'Android, ou celle que le CSS d'une page dessinée donne au bloc (fond, coins, marges, bord), à son texte, aux
 * lignes d'une différence et à un mot. « pixel » : dans une page dessinée, un pixel du CSS ; les traits et l'en-tête des tableaux
 * prennent alors le gris du site.
 */
data class AllureDuCode(
    val fond: Color, val rayon: Dp = 8.dp, val marges: PaddingValues = PaddingValues(12.dp), val encre: Color, val police: TextStyle,
    val ajoute: Teinte = Teinte(null, Color(0x292EA043)), val retire: Teinte = Teinte(null, Color(0x29DA3633)), val mot: Teinte = Teinte(null, null),
    val bords: List<Trait?> = List(4) { null }, val pixel: Dp? = null,
) {
    data class Teinte(val encre: Color?, val fond: Color?)
    /** Un côté du bord, dans l'ordre du CSS : en haut, à droite, en bas, à gauche. */
    data class Trait(val epaisseur: Dp, val couleur: Color)
}
/** Les lignes d'un bloc de code ; dans une différence (une ligne au moins est ajoutée), « ajoute » et « retire ». La même règle que le site. */
internal fun lignesDuCode(code: String): List<Pair<String, String>> {
    val lignes = code.split("\n")
    if (lignes.none { it.startsWith("+") } || !lignes.all { it.isEmpty() || it[0] in "+-@ " }) return lignes.map { it to "" }
    return lignes.map { it to (if (it.startsWith("+")) "ajoute" else if (it.startsWith("-")) "retire" else "") }
}
private fun texteDuCode(code: String, allure: AllureDuCode): AnnotatedString = buildAnnotatedString {
    lignesDuCode(code).forEachIndexed { i, (ligne, sorte) ->
        if (i > 0) append("\n")
        val teinte = when (sorte) { "ajoute" -> allure.ajoute; "retire" -> allure.retire; else -> null }
        if (teinte == null) append(ligne) else withStyle(SpanStyle(color = teinte.encre ?: Color.Unspecified, background = teinte.fond ?: Color.Unspecified)) { append(ligne) }
    }
}

/**
 * Ses colonnes prennent la largeur de leur contenu, 280 points au plus ; trop large pour l'écran, il défile de côté. Dans une page dessinée
 * (« pixel »), la case du site : 0,35 em et 0,75 em autour du texte, un trait gris d'un pixel, un en-tête gris clair.
 */
@Composable
private fun TableauMisEnForme(bloc: BlocMisEnForme, modifier: Modifier, style: TextStyle, lien: Color, discret: Color, pixel: Dp?, em: Dp) {
    val trait = if (pixel != null) GRIS.copy(alpha = 0.35f) else MaterialTheme.colorScheme.outlineVariant
    val entete = if (pixel != null) GRIS.copy(alpha = 0.1f) else discret
    val colonnes = bloc.colonnes.size
    Layout(modifier = modifier.horizontalScroll(rememberScrollState()), content = {
        bloc.rangees.forEachIndexed { y, rangee ->
            bloc.colonnes.forEachIndexed { x, cote ->
                Box(
                    (if (y == 0) Modifier.background(entete).semantics { heading() } else Modifier).border(pixel ?: 0.5.dp, trait).padding(horizontal = if (pixel != null) em * 0.75f else 10.dp, vertical = if (pixel != null) em * 0.35f else 6.dp),
                    contentAlignment = if (cote == "droite") Alignment.TopEnd else if (cote == "centre") Alignment.TopCenter else Alignment.TopStart,
                ) {
                    Text(enLigne(rangee.getOrElse(x) { emptyList() }, lien, discret), style = style, fontWeight = if (y == 0) FontWeight.SemiBold else null, textAlign = if (cote == "droite") TextAlign.End else if (cote == "centre") TextAlign.Center else TextAlign.Start)
                }
            }
        }
    }) { cellules, _ ->
        // Une cellule ne se mesure qu'une fois : ses dimensions voulues d'abord, puis la place de sa colonne et de sa rangée.
        val largeurs = IntArray(colonnes) { x -> (x until cellules.size step colonnes).maxOf { minOf(cellules[it].maxIntrinsicWidth(Constraints.Infinity), 280.dp.roundToPx()) } }
        val hauteurs = IntArray(cellules.size / colonnes) { y -> (0 until colonnes).maxOf { x -> cellules[y * colonnes + x].minIntrinsicHeight(largeurs[x]) } }
        val posees = cellules.mapIndexed { i, cellule -> cellule.measure(Constraints.fixed(largeurs[i % colonnes], hauteurs[i / colonnes])) }
        layout(largeurs.sum(), hauteurs.sum()) {
            var haut = 0
            for (y in hauteurs.indices) {
                var gauche = 0
                for (x in 0 until colonnes) {
                    posees[y * colonnes + x].placeRelative(gauche, haut)
                    gauche += largeurs[x]
                }
                haut += hauteurs[y]
            }
        }
    }
}

private fun enLigne(morceaux: List<MorceauMisEnForme>, couleur: Color, fondDuCode: Color): AnnotatedString = buildAnnotatedString {
    for (m in morceaux) {
        val ecrire = {
            withStyle(SpanStyle(fontWeight = if (m.gras) FontWeight.Bold else null, fontStyle = if (m.italique) FontStyle.Italic else null, fontFamily = if (m.code) FontFamily.Monospace else null, background = if (m.code) fondDuCode else Color.Unspecified)) { append(m.texte) }
        }
        // L'adresse a été vérifiée : https, mailto ou tel, rien d'autre ne s'ouvre.
        if (m.lien.isEmpty()) ecrire()
        else withLink(LinkAnnotation.Url(m.lien, TextLinkStyles(SpanStyle(color = couleur, textDecoration = TextDecoration.Underline))) { ouvrirExterne(m.lien) }) { ecrire() }
    }
}

${MISE_EN_FORME_KT}`;

/** Le même texte dans une page dessinée : le CSS donne l'allure du code (CodeDessine.kt). */
export const CODE_DESSINE_ANDROID = String.raw`// Produit par Humalis : le code d'un texte mis en forme, dans une page dessinée.
package PAQUET

import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.material3.LocalTextStyle
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.TextUnitType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.platform.LocalDensity

/** « p » : le style d'un paragraphe (« mef-p »), quand la page le donne ; sans lui, celui du texte, que la page a déjà posé (RicheDessine). */
@Composable
fun TexteMisEnFormeDessine(texte: String, pre: StyleDessine, code: StyleDessine, ajoute: StyleDessine, retire: StyleDessine, mot: StyleDessine, p: StyleDessine? = null) {
    val x = LocalContexteDessin.current
    val d = LocalDensity.current.density
    fun teinte(s: StyleDessine) = AllureDuCode.Teinte(s.encre, s.fonds.firstOrNull()?.c)
    // Le style est en pixels de l'écran, le texte d'Android en points.
    fun points(v: TextUnit) = if (v.isSp) TextUnit(v.value / d, TextUnitType.Sp) else v
    fun ecriture(s: StyleDessine) = s.ecriture(x.z).let { e -> e.copy(fontSize = points(e.fontSize), letterSpacing = points(e.letterSpacing), lineHeight = points(e.lineHeight)) }
    val pa = pre.interieur(null, x).map { (it / d).dp }
    val bords = List(4) { i -> if (pre.bords[i] > 0 && pre.bordsC[i].alpha > 0f) AllureDuCode.Trait((pre.bords[i] * x.z / d).dp, pre.bordsC[i]) else null }
    TexteMisEnFormeHumalis(texte, style = p?.let(::ecriture) ?: LocalTextStyle.current, allure = AllureDuCode(
        pre.fonds.firstOrNull()?.c ?: Color.Transparent, (pre.coins[0] * x.z / d).dp, PaddingValues(pa[3], pa[0], pa[1], pa[2]), code.encre,
        ecriture(code), teinte(ajoute), teinte(retire), teinte(mot), bords, (x.z / d).dp,
    ))
}
`;
