/**
 * « onglets de l'application » dans une application dessinée : une capsule qui flotte sur la page, floutée derrière elle, et une
 * pastille qui glisse d'un onglet à l'autre, au toucher ou sous le doigt. Les pages passent dessous ; « env(safe-area-inset-bottom) »
 * leur dit la place qu'elle prend.
 */
export const BARRE_ONGLETS_KT = String.raw`// Produit par Humalis : la barre d'onglets d'une application dessinée.
package PAQUET

import android.os.Build
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.spring
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.horizontalDrag
import androidx.compose.foundation.gestures.awaitHorizontalTouchSlopOrCancellation
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.BlurEffect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.Paint
import androidx.compose.ui.graphics.TileMode
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.layer.GraphicsLayer
import androidx.compose.ui.graphics.layer.drawLayer
import androidx.compose.ui.graphics.rememberGraphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.rememberVectorPainter
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.max
import androidx.compose.ui.unit.sp
import kotlin.math.abs
import kotlin.math.roundToInt
import kotlinx.coroutines.launch

/** Un onglet : son nom et son badge, relus quand la langue ou une donnée change ; son icône, celle du projet ou de Humalis. */
class OngletHumalis(val nom: String, badge: String, val icone: String?, val pleine: String?, val dessin: ImageVector?) {
    val badge: String? = badgeHumalis(badge)
}

/** La hauteur de la barre, et son écart avec les boutons ou la barre de gestes du système. */
internal val HAUTEUR_BARRE_ONGLETS = 66.dp
internal val ECART_BARRE_ONGLETS = 8.dp

/** L'image de la page, gardée pour être floutée sous la barre (Android 12 et plus). */
@Composable
fun rememberPageSousLaBarre(): GraphicsLayer? { val image = rememberGraphicsLayer(); return if (Build.VERSION.SDK_INT >= 31) image else null }
fun Modifier.gardeePourLaBarre(image: GraphicsLayer?): Modifier = if (image == null) this else drawWithContent { image.record { this@drawWithContent.drawContent() }; drawLayer(image) }

@Composable
fun BoxScope.BarreOngletsHumalis(onglets: List<OngletHumalis>, choisi: Int, page: GraphicsLayer?, choisir: (Int) -> Unit) {
    val sombre = Apparence.sombre()
    val encre = if (sombre) Color(0xFFF5F5F7) else Color(0xFF111113)
    val forme = RoundedCornerShape(HAUTEUR_BARRE_ONGLETS / 2)
    val portee = rememberCoroutineScope()
    val reduit = remember { mouvementReduit() }
    val pastille = remember { Animatable(choisi.toFloat()) }
    val prise = remember { Animatable(0f) }
    val choisirIci by rememberUpdatedState(choisir)
    LaunchedEffect(choisi) { if (reduit) pastille.snapTo(choisi.toFloat()) else pastille.animateTo(choisi.toFloat(), spring(dampingRatio = 0.72f, stiffness = 380f)) }
    val copie = rememberGraphicsLayer()
    var ici by remember { mutableStateOf(Offset.Zero) }
    val dessous = WindowInsets.navigationBars.asPaddingValues().calculateBottomPadding()
    Box(
        Modifier.align(Alignment.BottomCenter).padding(start = 18.dp, end = 18.dp, bottom = max(16.dp, dessous + ECART_BARRE_ONGLETS)).widthIn(max = 480.dp).fillMaxWidth().height(HAUTEUR_BARRE_ONGLETS)
            .shadow(14.dp, forme, ambientColor = Color.Black.copy(alpha = 0.35f), spotColor = Color.Black.copy(alpha = 0.35f)).clip(forme)
            .onGloballyPositioned { ici = it.positionInRoot() }
            .drawBehind {
                if (page != null) {
                    val force = 22.dp.toPx()
                    copie.renderEffect = BlurEffect(force, force, TileMode.Clamp)
                    copie.record { translate(-ici.x, -ici.y) { drawLayer(page) } }
                    drawLayer(copie)
                }
                drawRect(if (sombre) Color(0xFF222228).copy(alpha = if (page != null) 0.72f else 0.97f) else Color.White.copy(alpha = if (page != null) 0.72f else 0.97f))
            }
            .border(1.dp, if (sombre) Color.White.copy(alpha = 0.10f) else Color.Black.copy(alpha = 0.05f), forme)
            .padding(horizontal = 5.dp)
            // Le doigt prend la pastille et la mène : elle s'arrête à l'onglet le plus proche.
            .pointerInput(onglets.size) {
                val part = size.width.toFloat() / onglets.size
                awaitEachGesture {
                    val appui = awaitFirstDown()
                    portee.launch { prise.animateTo(1f, spring(stiffness = 600f)) }
                    val depart = (appui.position.x / part).toInt().coerceIn(0, onglets.size - 1)
                    var lieu = depart.toFloat()
                    var glisse = false
                    val debut = awaitHorizontalTouchSlopOrCancellation(appui.id) { evenement, _ -> evenement.consume(); glisse = true }
                    if (debut != null) {
                        fun suivre(x: Float) { lieu = (x / part - 0.5f).coerceIn(0f, onglets.size - 1f); portee.launch { pastille.snapTo(lieu) } }
                        suivre(debut.position.x)
                        horizontalDrag(debut.id) { it.consume(); suivre(it.position.x) }
                    }
                    portee.launch { prise.animateTo(0f, spring(dampingRatio = 0.6f, stiffness = 420f)) }
                    val leve = currentEvent.changes.firstOrNull { it.id == appui.id }
                    val vers = if (glisse) lieu.roundToInt() else if (leve != null && !leve.pressed && leve.position.y in 0f..size.height.toFloat()) depart else null
                    if (vers != null) {
                        // Reposée sur l'onglet déjà ouvert, elle y revient ; sinon la page suit, et elle avec.
                        portee.launch { pastille.animateTo(vers.toFloat(), spring(dampingRatio = 0.72f, stiffness = 380f)) }
                        choisirIci(vers)
                    }
                }
            },
        contentAlignment = Alignment.CenterStart,
    ) {
        Canvas(Modifier.fillMaxSize()) {
            val part = size.width / onglets.size
            // En chemin, la pastille s'étire un peu, comme une goutte ; sous le doigt, elle grossit.
            val etire = (abs(pastille.velocity) * 0.012f).coerceAtMost(0.16f) + prise.value * 0.05f
            val l = part * (1f + etire)
            val h = 54.dp.toPx() * (1f + prise.value * 0.05f - etire * 0.2f)
            val x = (part * (pastille.value + 0.5f) - l / 2).coerceIn(0f, size.width - l)
            drawRoundRect(if (sombre) Color.White.copy(alpha = 0.14f) else Color.Black.copy(alpha = 0.08f), Offset(x, (size.height - h) / 2), Size(l, h), CornerRadius(h / 2))
        }
        Row(Modifier.fillMaxSize(), verticalAlignment = Alignment.CenterVertically) {
            onglets.forEachIndexed { i, o ->
                val la = i == choisi
                Column(
                    Modifier.weight(1f).fillMaxHeight().clearAndSetSemantics {
                        contentDescription = if (o.badge != null) o.nom + ", " + o.badge else o.nom
                        role = Role.Tab
                        selected = la
                        onClick { choisirIci(i); true }
                    }.graphicsLayer { val p = (1f - abs(pastille.value - i)).coerceIn(0f, 1f); val e = 1f + 0.07f * p * prise.value; scaleX = e; scaleY = e },
                    horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center,
                ) {
                    Box {
                        val nom = if (la) o.pleine ?: o.icone else o.icone
                        val sienne = nom?.let { IconesDessinees.table[it] }
                        if (sienne != null) Canvas(Modifier.size(26.dp)) {
                            // Comme sur iPhone et sur le site : le dessin donne la forme, la barre donne la couleur.
                            drawIntoCanvas { toile ->
                                toile.saveLayer(Rect(Offset.Zero, size), Paint().apply { colorFilter = ColorFilter.tint(encre, BlendMode.SrcIn) })
                                sienne.peindre(this, Rect(Offset.Zero, size), encre)
                                toile.restore()
                            }
                        }
                        else if (o.dessin != null) { val peintre = rememberVectorPainter(o.dessin); Canvas(Modifier.size(26.dp)) { with(peintre) { draw(size, colorFilter = ColorFilter.tint(encre)) } } }
                        if (o.badge != null) Box(Modifier.align(Alignment.TopEnd).offset(x = 11.dp, y = (-4).dp).defaultMinSize(18.dp, 18.dp).clip(RoundedCornerShape(9.dp)).drawBehind { drawRect(Color(0xFFD91E26)) }.padding(horizontal = 5.dp), contentAlignment = Alignment.Center) {
                            Text(o.badge, color = Color.White, fontSize = with(LocalDensity.current) { 11.dp.toSp() }, fontWeight = FontWeight.SemiBold, lineHeight = with(LocalDensity.current) { 18.dp.toSp() }, maxLines = 1)
                        }
                    }
                    // Le nom tient dans la pastille : au-delà de sa place, il ne suit plus la taille du texte.
                    val taille = minOf(11f * LocalDensity.current.fontScale, 13f)
                    Text(o.nom, color = encre, fontSize = with(LocalDensity.current) { taille.dp.toSp() }, fontWeight = FontWeight.SemiBold, lineHeight = with(LocalDensity.current) { (taille + 2).dp.toSp() }, maxLines = 1, overflow = TextOverflow.Ellipsis, letterSpacing = (-0.1).sp, modifier = Modifier.padding(top = 2.dp))
                }
            }
        }
    }
}
`;
