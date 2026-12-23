/**
 * Une clé d'accès, ou « verifier identite », sur un appareil sans verrouillage : le système refuse sans rien dire de clair.
 * L'application l'explique, ouvre le bon écran des réglages, et reprend quand le verrouillage est créé.
 */
export const VERROUILLAGE_KT = String.raw`// Produit par Humalis : l'appareil sans verrouillage.
package PAQUET

import android.app.KeyguardManager
import android.app.admin.DevicePolicyManager
import android.content.ActivityNotFoundException
import android.content.Intent
import android.os.Build
import android.os.SystemClock
import android.provider.Settings
import androidx.activity.result.contract.ActivityResultContracts
import androidx.lifecycle.Lifecycle
import kotlinx.coroutines.delay

val VERROUILLAGE_POUR_CLE: String get() = "Une clé d'accès a besoin du verrouillage de votre appareil. Créez un code, une empreinte ou un visage dans ses paramètres."
val VERROUILLAGE_POUR_IDENTITE: String get() = "Pour confirmer que c'est vous, cet appareil a besoin d'un verrouillage. Créez un code, une empreinte ou un visage dans ses paramètres."

private fun devant(): Boolean = Activite.courante?.lifecycle?.currentState?.isAtLeast(Lifecycle.State.RESUMED) != false
private fun verrouille(): Boolean = Appli.contexte.getSystemService(KeyguardManager::class.java)?.isDeviceSecure == true

/** Vrai si l'appareil est verrouillé, ou vient de l'être ; faux si la personne remet à plus tard. */
suspend fun proposerVerrouillage(explication: String): Boolean {
    if (verrouille()) return true
    if (!confirmer(explication, "Ouvrir les paramètres", "Plus tard")) return false
    // Le bon écran d'abord ; un appareil qui ne le connaît pas ouvre le suivant.
    val ecrans = buildList {
        if (Build.VERSION.SDK_INT >= 30) add(Intent(Settings.ACTION_BIOMETRIC_ENROLL).putExtra(Settings.EXTRA_BIOMETRIC_AUTHENTICATORS_ALLOWED, android.hardware.biometrics.BiometricManager.Authenticators.BIOMETRIC_STRONG or android.hardware.biometrics.BiometricManager.Authenticators.DEVICE_CREDENTIAL))
        add(Intent(DevicePolicyManager.ACTION_SET_NEW_PASSWORD))
        add(Intent(Settings.ACTION_SECURITY_SETTINGS))
        add(Intent(Settings.ACTION_SETTINGS))
    }
    for (ecran in ecrans) {
        try {
            val depart = SystemClock.elapsedRealtime()
            Activite.demander(ActivityResultContracts.StartActivityForResult(), ecran)
            if (verrouille() || SystemClock.elapsedRealtime() - depart > 800) break
            // Revenu aussitôt : ou bien l'écran est devant, dans sa propre tâche, et la personne en reviendra ; ou bien l'appareil l'a
            // refermé sans rien montrer (certains connaissent ces écrans sans les ouvrir), et le suivant s'ouvre.
            delay(400)
            if (devant()) continue
            while (!devant()) delay(200)
            break
        } catch (_: ActivityNotFoundException) { } catch (_: SecurityException) { }
    }
    return verrouille()
}
`;
