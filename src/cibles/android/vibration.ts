/**
 * « vibration legere au toucher », sur Android : un petit retour quand un bouton, un lien ou une carte vient de répondre. Écouté une
 * fois à la racine, après tout le monde : ce que rien n'a pris (un fond, un bouton désactivé) et un glissement ne vibrent pas.
 */
export const vibrationKt = (paquet: string): string => String.raw`// Produit par Humalis : « vibration legere au toucher ».
package ${paquet}

import android.view.HapticFeedbackConstants
import android.view.View
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.pointer.changedToUpIgnoreConsumed
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalView

/** Rien n'est retenu : les gestes de la page restent les siens. Le réglage « Vibration au toucher » d'Android décide. */
fun Modifier.vibrationAuToucher(vue: View): Modifier = pointerInput(vue) {
    awaitEachGesture {
        val debut = awaitFirstDown(requireUnconsumed = false)
        var bouge = false
        while (true) {
            val ici = awaitPointerEvent().changes.firstOrNull { it.id == debut.id } ?: break
            if ((ici.position - debut.position).getDistance() > viewConfiguration.touchSlop) bouge = true
            if (ici.changedToUpIgnoreConsumed()) {
                if (!bouge && ici.isConsumed && ici.uptimeMillis - debut.uptimeMillis < viewConfiguration.longPressTimeoutMillis) vue.performHapticFeedback(HapticFeedbackConstants.CONTEXT_CLICK)
                break
            }
        }
    }
}

/** L'application entière. */
@Composable
fun VibrationHumalis(contenu: @Composable () -> Unit) = Box(Modifier.fillMaxSize().vibrationAuToucher(LocalView.current)) { contenu() }
`;
