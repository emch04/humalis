/**
 * Les tâches et les canaux (niveau 5) en Kotlin : des coroutines sur le fil principal, qui vivent tant que
 * l'application est ouverte (pas seulement la page). Un canal est un Channel sans limite : « envoyer » ne fait jamais
 * attendre, « recevoir » attend. « arreter t » annule la coroutine : elle s'arrête à sa prochaine attente.
 * Les gabarits Kotlin s'écrivent `#{…}` (voir bibliotheque.ts).
 */
export const TACHES_KT = String.raw`// Produit par Humalis : les tâches et les canaux (niveau 5).
package PAQUET

import android.util.Log
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.async
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.yield

/** « arreter t » : levée dans la tâche à sa prochaine attente ; elle finit sans erreur. */
class ArretTacheHumalis : Exception("tâche arrêtée")

class TacheHumalis(val nom: String, val ligne: Int) {
    var arretee = false
    var attendue = false
    var erreur: Throwable? = null
    var travail: Deferred<Unit>? = null

    companion object {
        /** Une tâche déjà finie : la valeur d'une variable de tâche pas encore lancée. */
        val finie = TacheHumalis("", 0)
    }
}

/** Les tâches vivent avec l'application, sur le fil principal (comme les événements). */
private val porteeTachesHumalis = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)

/** Toutes les tâches lancées. */
val tachesHumalis = mutableListOf<TacheHumalis>()

/** Une attente dans une tâche arrêtée l'arrête. */
fun verifierArretHumalis(tache: TacheHumalis?) {
    if (tache?.arretee == true) throw ArretTacheHumalis()
}

/** L'erreur d'une tâche que personne n'attend : écrite dans le journal, avec sa ligne Humalis. */
fun erreurDeTacheHumalis(tache: TacheHumalis, erreur: Throwable) {
    Log.e("Humalis", "Erreur dans la tâche « #{tache.nom} » (lancée ligne #{tache.ligne}) : #{erreur.message}")
}

/** « lancer tache f(x) dans t avec relance 3 fois » : f travaille à côté ; une erreur la relance, au plus « relances » fois. */
fun lancerTacheHumalis(nom: String, ligne: Int, relances: Int, travail: suspend (TacheHumalis) -> Unit): TacheHumalis {
    val tache = TacheHumalis(nom, ligne)
    tache.travail = porteeTachesHumalis.async {
        var essai = 0
        while (true) {
            yield()
            try {
                verifierArretHumalis(tache)
                travail(tache)
                return@async
            } catch (e: ArretTacheHumalis) {
                return@async
            } catch (e: CancellationException) {
                return@async
            } catch (e: Throwable) {
                if (tache.arretee) return@async
                if (essai >= relances) {
                    tache.erreur = e
                    if (!tache.attendue) erreurDeTacheHumalis(tache, e)
                    throw e
                }
                essai++
            }
        }
        @Suppress("UNREACHABLE_CODE")
        Unit
    }
    tachesHumalis.add(tache)
    return tache
}

fun tacheLueHumalis(mot: String, v: Any?): TacheHumalis = (v as? TacheHumalis) ?: throw IllegalArgumentException("« $mot » attend une tâche (lancer tache compter(10) dans t) ; #{extraitHumalis(v)} n'en est pas une.")

/** « attendre t » : la suite attend que la tâche finisse ; son erreur remonte ici (« essayer » la rattrape). */
suspend fun attendreTacheHumalis(v: Any?, courante: TacheHumalis?) {
    val tache = tacheLueHumalis("attendre", v)
    tache.attendue = true
    verifierArretHumalis(courante)
    try {
        tache.travail?.await()
    } catch (e: CancellationException) {
        // Arrêtée par « arreter t » : elle a fini, sans erreur.
    }
    verifierArretHumalis(courante)
}

/** « arreter t » : la tâche s'arrête à sa prochaine attente (une attente de canal ou de durée est interrompue). */
fun arreterTacheHumalis(v: Any?) {
    val tache = tacheLueHumalis("arreter", v)
    tache.arretee = true
    tache.travail?.cancel()
}

/** « variable m = canal » : une file de valeurs ; « envoyer » ne fait jamais attendre, « recevoir » attend une valeur. */
class CanalHumalis {
    val file = Channel<Any?>(Channel.UNLIMITED)
    var ferme = false
}

fun canalLuHumalis(mot: String, v: Any?): CanalHumalis = (v as? CanalHumalis) ?: throw IllegalArgumentException("« $mot » attend un canal (variable m = canal) ; #{extraitHumalis(v)} n'en est pas un.")

/** « envoyer v dans m ». */
fun envoyerCanalHumalis(canal: Any?, valeur: Any?, courante: TacheHumalis?) {
    val c = canalLuHumalis("envoyer … dans", canal)
    if (c.ferme) throw ErreurHumalis("« envoyer … dans » : ce canal est fermé, il ne reçoit plus rien.")
    verifierArretHumalis(courante)
    c.file.trySend(valeur)
}

/** « recevoir v depuis m » : attend une valeur ; une erreur si le canal est fermé et vide. */
suspend fun recevoirCanalHumalis(canal: Any?, courante: TacheHumalis?): Any? {
    val c = canalLuHumalis("recevoir … depuis", canal)
    verifierArretHumalis(courante)
    val lu = c.file.receiveCatching()
    if (lu.isClosed) throw ErreurHumalis("« recevoir … depuis » : ce canal est fermé et vide, plus rien n'y arrivera.")
    return lu.getOrNull()
}

/** « pour chaque v dans m » : chaque valeur, jusqu'à ce que le canal soit fermé et vide (une liste se lit telle quelle). */
class LectureCanalHumalis(canal: Any?, private val courante: TacheHumalis?) {
    private val c = canal as? CanalHumalis
    private val elements = if (c == null) liste(canal) else emptyList()
    private var position = 0
    var valeur: Any? = null

    /** Passe à la valeur suivante ; faux quand il n'y en a plus. */
    suspend fun suivante(): Boolean {
        if (c == null) {
            if (position >= elements.size) return false
            valeur = elements[position++]
            return true
        }
        verifierArretHumalis(courante)
        val lu = c.file.receiveCatching()
        if (lu.isClosed) return false
        valeur = lu.getOrNull()
        return true
    }
}

/** « fermer m » : plus rien n'y entre ; ceux qui attendent finissent leur « pour chaque ». */
fun fermerCanalHumalis(canal: Any?) {
    val c = canalLuHumalis("fermer", canal)
    c.ferme = true
    c.file.close()
}
`;
