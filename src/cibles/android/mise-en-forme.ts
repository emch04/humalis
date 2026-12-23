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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.Layout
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
    Column(modifier, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        for (bloc in blocs) {
            val place = Modifier.padding(start = (bloc.retrait * 22).dp)
            val contenu = remember(bloc, lien, discret) { enLigne(bloc.morceaux, lien, discret) }
            when (bloc.genre) {
                "titre" -> Text(contenu, place.semantics { heading() }, style = if (bloc.nombre == 1) MaterialTheme.typography.headlineSmall else if (bloc.nombre == 2) MaterialTheme.typography.titleLarge else base, color = base.color, fontWeight = FontWeight.Bold)
                "point" -> Row(place, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (bloc.numerote) Text(bloc.nombre.toString() + ".", style = base) else Text("•", Modifier.clearAndSetSemantics { }, style = base)
                    Text(contenu, style = base)
                }
                "code" -> Text(
                    remember(bloc, allure) { texteDuCode(bloc.code, allure) }, place.clip(RoundedCornerShape(allure.rayon)).background(allure.fond).horizontalScroll(rememberScrollState()).padding(allure.marges),
                    style = allure.police, color = allure.encre, softWrap = false,
                )
                "trait" -> HorizontalDivider(place)
                "tableau" -> TableauMisEnForme(bloc, place, base, lien, discret)
                else -> Text(contenu, place, style = base)
            }
        }
    }
}

/** L'allure du code : celle d'Android, ou celle que le CSS d'une page dessinée donne au bloc, à son texte, aux lignes d'une différence et à un mot. */
data class AllureDuCode(
    val fond: Color, val rayon: Dp = 8.dp, val marges: PaddingValues = PaddingValues(12.dp), val encre: Color, val police: TextStyle,
    val ajoute: Teinte = Teinte(null, Color(0x292EA043)), val retire: Teinte = Teinte(null, Color(0x29DA3633)), val mot: Teinte = Teinte(null, null),
) {
    data class Teinte(val encre: Color?, val fond: Color?)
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

/** Ses colonnes prennent la largeur de leur contenu, 280 points au plus ; trop large pour l'écran, il défile de côté. */
@Composable
private fun TableauMisEnForme(bloc: BlocMisEnForme, modifier: Modifier, style: TextStyle, lien: Color, discret: Color) {
    val trait = MaterialTheme.colorScheme.outlineVariant
    val colonnes = bloc.colonnes.size
    Layout(modifier = modifier.horizontalScroll(rememberScrollState()), content = {
        bloc.rangees.forEachIndexed { y, rangee ->
            bloc.colonnes.forEachIndexed { x, cote ->
                Box(
                    (if (y == 0) Modifier.background(discret).semantics { heading() } else Modifier).border(0.5.dp, trait).padding(horizontal = 10.dp, vertical = 6.dp),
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
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.TextUnitType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.platform.LocalDensity

@Composable
fun TexteMisEnFormeDessine(texte: String, pre: StyleDessine, code: StyleDessine, ajoute: StyleDessine, retire: StyleDessine, mot: StyleDessine) {
    val x = LocalContexteDessin.current
    val d = LocalDensity.current.density
    fun teinte(s: StyleDessine) = AllureDuCode.Teinte(s.encre, s.fonds.firstOrNull()?.c)
    // Le style est en pixels de l'écran, le texte d'Android en points.
    fun points(v: TextUnit) = if (v.isSp) TextUnit(v.value / d, TextUnitType.Sp) else v
    val p = pre.interieur(null, x).map { (it / d).dp }
    val e = code.ecriture(x.z)
    TexteMisEnFormeHumalis(texte, allure = AllureDuCode(
        pre.fonds.firstOrNull()?.c ?: Color.Transparent, (pre.coins[0] * x.z / d).dp, PaddingValues(p[3], p[0], p[1], p[2]), code.encre,
        e.copy(fontSize = points(e.fontSize), letterSpacing = points(e.letterSpacing), lineHeight = points(e.lineHeight)), teinte(ajoute), teinte(retire), teinte(mot),
    ))
}
`;
