/**
 * « ouverture pendant … : » sur Android : l'écran de lancement du système prend la couleur de l'ouverture (sans icône),
 * puis l'application joue ses éléments par-dessus la première page, une fois par lancement.
 */
export const OUVERTURE_KT = String.raw`// Produit par Humalis : l'ouverture de l'application, jouée une fois au lancement.
package PAQUET

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutLinearInEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay

private object OuvertureJouee { var oui = false }

/**
 * Le contenu se superpose au centre, dans un cadre de 62 % du côté le plus court (360 dp au plus). La première page se
 * construit pendant la pause (650 ms avant la fin), là où rien ne bouge ; les 300 dernières millisecondes, tout remonte
 * un peu et s'efface. « Supprimer les animations » : un fondu, 0,6 seconde au plus.
 */
@Composable
fun OuvertureHumalis(duree: Long, fond: Color?, images: List<String>, contenu: @Composable () -> Unit, application: @Composable () -> Unit) {
    var visible by remember { mutableStateOf(!OuvertureJouee.oui) }
    var racine by remember { mutableStateOf(OuvertureJouee.oui) }
    var pret by remember { mutableStateOf(false) }
    val sortie = remember { Animatable(0f) }
    val reduit = remember { mouvementReduit() }
    Box(Modifier.fillMaxSize()) {
        if (racine) application()
        if (visible) ThemeHumalis {
            val page = MaterialTheme.colorScheme.background
            LaunchedEffect(Unit) {
                // Les images sont lues avant de partir : aucune case vide sur la couleur.
                images.forEach { chargerImage(it) }
                pret = true
                val total = if (reduit) minOf(duree, 600L) else duree
                val pause = maxOf(0L, total - 650L)
                delay(pause)
                racine = true
                delay(maxOf(0L, total - 300L - pause))
                sortie.animateTo(1f, tween(300, easing = FastOutLinearInEasing))
                OuvertureJouee.oui = true
                visible = false
                // Derrière l'application, la fenêtre reprend le fond des pages : la couleur du lancement ne reparaît pas (rotation, clavier).
                Activite.courante?.window?.setBackgroundDrawable(android.graphics.drawable.ColorDrawable(page.toArgb()))
            }
            BoxWithConstraints(
                Modifier.fillMaxSize().graphicsLayer { alpha = 1f - sortie.value }.background(fond ?: page)
                    .pointerInput(Unit) { awaitPointerEventScope { while (true) awaitPointerEvent().changes.forEach { it.consume() } } }
                    .clearAndSetSemantics { },
                contentAlignment = Alignment.Center,
            ) {
                if (pret) Box(
                    Modifier.width(minOf(minOf(maxWidth, maxHeight) * 0.62f, 360.dp)).graphicsLayer { translationY = if (reduit) 0f else -24.dp.toPx() * sortie.value },
                    contentAlignment = Alignment.Center,
                ) { contenu() }
            }
        }
    }
}
`;

/** Une icône vide : Android 12 et plus en pose une d'office sur l'écran de lancement, avant celle de l'ouverture. */
export const ICONE_VIDE = `<?xml version="1.0" encoding="utf-8"?>
<!-- Produit par Humalis : l'écran de lancement n'a que sa couleur, l'ouverture montre le reste. -->
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <size android:width="1dp" android:height="1dp" />
    <solid android:color="@android:color/transparent" />
</shape>
`;

/** Le thème de l'écran de lancement : sa couleur, et sur Android 12 et plus celle de l'écran du système. */
export const themeOuverture = (android12: boolean): string => `<?xml version="1.0" encoding="utf-8"?>
<!-- Produit par Humalis. -->
<resources>
    <style name="Theme.Humalis" parent="android:Theme.Material.Light.NoActionBar">
        <item name="android:windowBackground">@color/fond_ouverture</item>${android12 ? `
        <item name="android:windowSplashScreenBackground">@color/fond_ouverture</item>
        <item name="android:windowSplashScreenAnimatedIcon">@drawable/ouverture_vide</item>` : ''}
    </style>
</resources>
`;

export const couleurOuverture = (couleur: string): string => `<?xml version="1.0" encoding="utf-8"?>
<!-- Produit par Humalis. -->
<resources>
    <color name="fond_ouverture">${couleur}</color>
</resources>
`;
