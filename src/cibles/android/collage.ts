/**
 * « quand l'utilisateur colle un fichier dans "Message" dans piece : », sur Android : l'image du clavier (sa barre, son
 * presse-papiers), « Coller » du menu qui s'ouvre sur le champ, et Ctrl+V d'un clavier branché. Un texte se colle comme avant.
 */
export const COLLAGE_KT = String.raw`// Produit par Humalis : coller une image ou un fichier dans un champ.
package PAQUET

import android.content.ClipboardManager
import android.content.Context
import android.net.Uri
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputConnection
import androidx.compose.foundation.text.contextmenu.builder.item
import androidx.compose.foundation.text.contextmenu.modifier.appendTextContextMenuComponents
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.ExperimentalComposeUiApi
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.isCtrlPressed
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.platform.InterceptPlatformTextInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.PlatformTextInputInterceptor
import androidx.compose.ui.platform.PlatformTextInputMethodRequest
import androidx.core.view.inputmethod.EditorInfoCompat
import androidx.core.view.inputmethod.InputConnectionCompat
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext

object CollageHumalis {
    /** Le fichier que la personne vient de coller : lu tout de suite par l'événement, avant toute attente. */
    var fichier: Map<String, Any?>? = null
        private set
    private val tour = Mutex()

    private fun planche(contexte: Context) = contexte.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager

    /** Une image ou un fichier attend, sans texte : un tableur copie les deux, et c'est le texte qui se colle. Seul le genre est lu ici. */
    fun attend(contexte: Context): Boolean {
        val dit = planche(contexte).primaryClipDescription ?: return false
        val genres = (0 until dit.mimeTypeCount).map { dit.getMimeType(it) }
        return genres.any { !it.startsWith("text/") && it != "application/vnd.android.intent" } && "text/plain" !in genres && "text/html" !in genres
    }

    fun adresses(contexte: Context): List<Uri> = planche(contexte).primaryClip?.let { c -> (0 until c.itemCount).mapNotNull { c.getItemAt(it).uri } } ?: emptyList()

    /** Un événement par fichier, l'un après l'autre. */
    fun donner(portee: CoroutineScope, adresses: List<Uri>, faire: suspend () -> Unit, fini: () -> Unit = {}) {
        portee.launch {
            tour.withLock {
                try {
                    for (adresse in adresses) {
                        fichier = withContext(Dispatchers.IO) { copierFichierColle(adresse) } ?: continue
                        faire()
                    }
                } finally { fini() }
            }
        }
    }
}

private object CollerUnFichier

/** Le champ que cette fonction entoure reçoit aussi les images et les fichiers ; il pose le « Modifier » reçu. */
@OptIn(ExperimentalComposeUiApi::class)
@Composable
fun AvecCollage(coller: suspend () -> Unit, champ: @Composable (Modifier) -> Unit) {
    val contexte = LocalContext.current
    val portee = rememberCoroutineScope()
    val faire by rememberUpdatedState(coller)
    // Le clavier propose ses images seulement à un champ qui dit les accepter.
    val clavier = remember(portee) {
        PlatformTextInputInterceptor { demande, suite ->
            suite.startInputMethod(object : PlatformTextInputMethodRequest {
                override fun createInputConnection(outAttributes: EditorInfo): InputConnection {
                    val lien = demande.createInputConnection(outAttributes)
                    EditorInfoCompat.setContentMimeTypes(outAttributes, arrayOf("image/*"))
                    @Suppress("DEPRECATION")
                    return InputConnectionCompat.createWrapper(lien, outAttributes) { contenu, permis, _ ->
                        val prete = permis and InputConnectionCompat.INPUT_CONTENT_GRANT_READ_URI_PERMISSION != 0
                        if (prete) contenu.requestPermission()
                        CollageHumalis.donner(portee, listOf(contenu.contentUri), { faire() }) { if (prete) contenu.releasePermission() }
                        true
                    }
                }
            })
        }
    }
    val leColler = { CollageHumalis.donner(portee, CollageHumalis.adresses(contexte), { faire() }) }
    InterceptPlatformTextInput(clavier) {
        champ(
            Modifier
                .appendTextContextMenuComponents {
                    if (CollageHumalis.attend(contexte)) item(CollerUnFichier, contexte.getString(android.R.string.paste)) { leColler(); close() }
                }
                .onPreviewKeyEvent { touche ->
                    if (touche.type != KeyEventType.KeyDown || !touche.isCtrlPressed || touche.key != Key.V || !CollageHumalis.attend(contexte)) return@onPreviewKeyEvent false
                    leColler()
                    true
                },
        )
    }
}
`;
