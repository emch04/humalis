/**
 * « mises a jour par le magasin » sur Android : Google Play (In-App Updates) télécharge la nouvelle version pendant que la
 * personne se sert de l'application. Google Play vérifie et installe ; rien n'est téléchargé d'ailleurs. Une application qui ne
 * vient pas de Google Play ne reçoit rien, et ne dit rien.
 */
export const DEPENDANCES_MISES_A_JOUR = ['implementation("com.google.android.play:app-update-ktx:2.1.0")'];

export const misesAJourKt = (paquet: string): string => `package ${paquet}

import android.app.Activity
import android.content.Context
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import androidx.lifecycle.DefaultLifecycleObserver
import androidx.lifecycle.LifecycleOwner
import com.google.android.play.core.appupdate.AppUpdateInfo
import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.appupdate.AppUpdateOptions
import com.google.android.play.core.install.model.AppUpdateType
import com.google.android.play.core.install.model.InstallStatus
import com.google.android.play.core.install.model.UpdateAvailability

/** Produit par Humalis : « mises a jour par le magasin ». */
object MisesAJour {
    /** La priorité donnée à la publication (0 à 5) : à partir de 4, la correction est urgente et prend tout l'écran. */
    private const val URGENTE = 4
    /** Après un refus, la même version n'est proposée de nouveau qu'au bout de sept jours. */
    private const val PATIENCE = 7L * 24 * 60 * 60 * 1000

    fun suivre(activite: ComponentActivity) {
        val magasin = AppUpdateManagerFactory.create(activite.applicationContext)
        val memoire = activite.getSharedPreferences("humalis-mises-a-jour", Context.MODE_PRIVATE)
        var proposee = 0
        val demande = activite.registerForActivityResult(ActivityResultContracts.StartIntentSenderForResult()) { reponse ->
            if (reponse.resultCode != Activity.RESULT_OK && proposee != 0) {
                memoire.edit().putInt("refusee", proposee).putLong("le", System.currentTimeMillis()).apply()
            }
        }
        fun proposer(info: AppUpdateInfo, type: Int) {
            proposee = info.availableVersionCode()
            magasin.startUpdateFlowForResult(info, demande, AppUpdateOptions.newBuilder(type).build())
        }
        activite.lifecycle.addObserver(object : DefaultLifecycleObserver {
            private var premiere = true

            override fun onResume(owner: LifecycleOwner) {
                val ouverture = premiere
                premiere = false
                magasin.appUpdateInfo.addOnSuccessListener { info ->
                    val urgente = info.updatePriority() >= URGENTE && info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE)
                    when {
                        // Téléchargée la dernière fois : elle s'installe à l'ouverture, avant que la personne ait rien commencé.
                        info.installStatus() == InstallStatus.DOWNLOADED -> if (ouverture) magasin.completeUpdate()
                        info.updateAvailability() == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS -> if (urgente) proposer(info, AppUpdateType.IMMEDIATE)
                        !ouverture || info.updateAvailability() != UpdateAvailability.UPDATE_AVAILABLE -> Unit
                        urgente -> proposer(info, AppUpdateType.IMMEDIATE)
                        memoire.getInt("refusee", 0) == info.availableVersionCode() && System.currentTimeMillis() - memoire.getLong("le", 0) < PATIENCE -> Unit
                        info.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE) -> proposer(info, AppUpdateType.FLEXIBLE)
                    }
                }
            }

            override fun onDestroy(owner: LifecycleOwner) {
                // Seulement quand la personne ferme l'application : pas pendant qu'elle choisit une photo ou tourne l'écran.
                if (activite.isFinishing) magasin.appUpdateInfo.addOnSuccessListener { if (it.installStatus() == InstallStatus.DOWNLOADED) magasin.completeUpdate() }
            }
        })
    }
}
`;
