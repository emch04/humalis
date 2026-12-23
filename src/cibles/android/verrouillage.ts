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
import android.provider.Settings
import androidx.activity.result.contract.ActivityResultContracts

val VERROUILLAGE_POUR_CLE: String get() = "Une clé d'accès a besoin du verrouillage de votre appareil. Créez un code, une empreinte ou un visage dans ses réglages."
val VERROUILLAGE_POUR_IDENTITE: String get() = "Pour confirmer que c'est vous, cet appareil a besoin d'un verrouillage. Créez un code, une empreinte ou un visage dans ses réglages."

private fun verrouille(): Boolean = Appli.contexte.getSystemService(KeyguardManager::class.java)?.isDeviceSecure == true

/** Vrai si l'appareil est verrouillé, ou vient de l'être ; faux si la personne remet à plus tard. */
suspend fun proposerVerrouillage(explication: String): Boolean {
    if (verrouille()) return true
    if (!confirmer(explication, "Ouvrir les réglages", "Plus tard")) return false
    // Le bon écran d'abord ; un appareil qui ne le connaît pas ouvre le suivant.
    val ecrans = buildList {
        if (Build.VERSION.SDK_INT >= 30) add(Intent(Settings.ACTION_BIOMETRIC_ENROLL).putExtra(Settings.EXTRA_BIOMETRIC_AUTHENTICATORS_ALLOWED, android.hardware.biometrics.BiometricManager.Authenticators.BIOMETRIC_STRONG or android.hardware.biometrics.BiometricManager.Authenticators.DEVICE_CREDENTIAL))
        add(Intent(DevicePolicyManager.ACTION_SET_NEW_PASSWORD))
        add(Intent(Settings.ACTION_SECURITY_SETTINGS))
    }
    for (ecran in ecrans) {
        try {
            Activite.demander(ActivityResultContracts.StartActivityForResult(), ecran)
            break
        } catch (_: ActivityNotFoundException) { }
    }
    return verrouille()
}
`;
