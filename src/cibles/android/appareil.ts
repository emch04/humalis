/**
 * Les fonctions de l'appareil sur Android : la photo, le scanner, la position,
 * l'empreinte (ou le code de l'appareil), la vibration et la signature.
 * Chaque demande au système attend sa réponse sans bloquer l'écran. Les
 * gabarits Kotlin s'écrivent `#{…}` : `kotlin()` les remet en `${…}`.
 */

/** Ce qui sert à toutes les demandes au système : l'activité, et une réponse attendue. */
export const SYSTEME_KT = String.raw`// Produit par Humalis : les demandes au système (photo, fichiers, permissions), attendues sans bloquer l'écran.
package PAQUET

import android.annotation.SuppressLint
import androidx.activity.result.contract.ActivityResultContract
import androidx.fragment.app.FragmentActivity
import java.util.UUID
import java.util.concurrent.atomic.AtomicInteger
import androidx.activity.result.ActivityResultLauncher
import android.content.pm.PackageManager
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** Une permission du système : déjà donnée, ou demandée à la personne. */
suspend fun permission(vararg noms: String): Boolean {
    if (noms.any { ContextCompat.checkSelfPermission(Appli.contexte, it) == PackageManager.PERMISSION_GRANTED }) return true
    val reponses = Activite.demander(ActivityResultContracts.RequestMultiplePermissions(), arrayOf(*noms)) ?: return false
    return reponses.values.any { it }
}

/** L'activité de l'application : le système lui répond (photo prise, fichier choisi, permission donnée). */
@SuppressLint("StaticFieldLeak")
object Activite {
    var courante: FragmentActivity? = null
        set(neuve) {
            field = neuve
            // Le mode sombre ou la langue change pendant que la personne choisit une photo : une activité neuve reçoit la réponse.
            if (neuve != null) attentes.values.toList().forEach { it(neuve) }
        }
    private val attentes = LinkedHashMap<String, (FragmentActivity) -> Unit>()
    private val numero = AtomicInteger()
    /** Fermée par le système puis rouverte, l'application garderait la réponse d'une question d'avant : son nom ne revient jamais. */
    private val processus = UUID.randomUUID()

    /** Demande quelque chose au système et attend sa réponse ; rien si l'application n'est pas au premier plan. */
    suspend fun <E, S> demander(contrat: ActivityResultContract<E, S>, entree: E): S? = withContext(Dispatchers.Main) {
        val activite = courante ?: return@withContext null
        val reponse = CompletableDeferred<S>()
        val nom = "humalis-" + processus + "-" + numero.incrementAndGet()
        var lanceur: ActivityResultLauncher<E>? = null
        val brancher = { a: FragmentActivity -> lanceur = a.activityResultRegistry.register(nom, contrat) { reponse.complete(it) } }
        brancher(activite)
        attentes[nom] = brancher
        try {
            lanceur?.launch(entree)
            reponse.await()
        } finally {
            attentes.remove(nom)
            lanceur?.unregister()
        }
    }
}
`;

export const APPAREIL_KT = String.raw`// Produit par Humalis : la photo, le scanner, la position, l'empreinte, la vibration et la signature.
package PAQUET

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.location.Location
import android.location.LocationManager
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.util.Base64
import androidx.activity.result.contract.ActivityResultContracts
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.location.LocationManagerCompat
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.UUID
import java.util.concurrent.Executors
import kotlin.coroutines.resume
import kotlinx.coroutines.suspendCancellableCoroutine

/** « vibrer » : une courte vibration. */
@SuppressLint("MissingPermission")
fun vibrer() {
    val vibreur = if (Build.VERSION.SDK_INT >= 31) (Appli.contexte.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager).defaultVibrator
    else @Suppress("DEPRECATION") (Appli.contexte.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator)
    vibreur.vibrate(VibrationEffect.createOneShot(80, VibrationEffect.DEFAULT_AMPLITUDE))
}

/** « photo dans cliche » : l'appareil photo du système ; un fichier, comme « fichier … dans ». */
suspend fun prendrePhoto(): Map<String, Any?>? {
    // Une bibliothèque de l'application (le scanner) peut demander l'appareil photo : Android refuse alors aussi celui du système tant que la personne n'a pas dit oui.
    val voulues = Appli.contexte.packageManager.getPackageInfo(Appli.contexte.packageName, PackageManager.GET_PERMISSIONS).requestedPermissions
    if (voulues?.contains(Manifest.permission.CAMERA) == true && !permission(Manifest.permission.CAMERA)) {
        Messages.afficher("L'appareil photo n'est pas permis : autorisez-le dans les réglages de l'appareil.", "erreur")
        return null
    }
    val dossier = File(Appli.contexte.cacheDir, "humalis").apply { mkdirs() }
    val fichier = File(dossier, "photo-" + UUID.randomUUID() + ".jpg")
    val adresse = FileProvider.getUriForFile(Appli.contexte, Appli.contexte.packageName + ".fichiers", fichier)
    // Certains appareils photo répondent « annulé » alors qu'ils ont écrit la photo : c'est le fichier qui fait foi.
    try {
        Activite.demander(ActivityResultContracts.TakePicture(), adresse)
    } catch (_: android.content.ActivityNotFoundException) {
        Messages.afficher("Cet appareil n'a pas d'application pour prendre une photo.", "erreur")
        return null
    }
    if (!fichier.exists() || fichier.length() == 0L) return null
    return fiche("nom" to fichier.name, "taille" to fichier.length().toDouble(), "type" to "image", "apercu" to "file://" + fichier.absolutePath, "mime" to "image/jpeg", "chemin" to fichier.absolutePath)
}

/** « position dans lieu » : demandée une fois ; latitude, longitude et précision en mètres. */
@SuppressLint("MissingPermission")
suspend fun lirePosition(): Map<String, Any?>? {
    if (!permission(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)) {
        Messages.afficher("La position n'est pas permise : autorisez-la dans les réglages de l'appareil.", "erreur")
        return null
    }
    val gestionnaire = Appli.contexte.getSystemService(Context.LOCATION_SERVICE) as LocationManager
    val fournisseur = listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER).firstOrNull { gestionnaire.isProviderEnabled(it) }
    if (fournisseur == null) {
        Messages.afficher("La position de l'appareil est désactivée.", "erreur")
        return null
    }
    val lue: Location? = suspendCancellableCoroutine { suite ->
        LocationManagerCompat.getCurrentLocation(gestionnaire, fournisseur, android.os.CancellationSignal(), Executors.newSingleThreadExecutor()) { lue: Location? -> if (suite.isActive) suite.resume(lue) }
    } ?: gestionnaire.getLastKnownLocation(fournisseur)
    if (lue == null) {
        Messages.afficher("La position n'a pas pu être lue. Réessayez dehors ou près d'une fenêtre.", "erreur")
        return null
    }
    return fiche("latitude" to lue.latitude, "longitude" to lue.longitude, "precision" to lue.accuracy.toDouble())
}

/** « verifier identite » : l'empreinte, le visage ou le code de l'appareil ; vrai si c'est bien la personne. */
suspend fun verifierIdentite(raison: String = "Confirmez que c'est bien vous", discret: Boolean = false): Boolean {
    val activite = Activite.courante ?: return false
    val permis = BiometricManager.Authenticators.BIOMETRIC_WEAK or BiometricManager.Authenticators.DEVICE_CREDENTIAL
    if (BiometricManager.from(activite).canAuthenticate(permis) != BiometricManager.BIOMETRIC_SUCCESS) {
        // Sans verrouillage, l'application l'explique et ouvre les réglages ; il vient d'être créé : la vérification reprend.
        if (discret || !proposerVerrouillage(VERROUILLAGE_POUR_IDENTITE) || BiometricManager.from(activite).canAuthenticate(permis) != BiometricManager.BIOMETRIC_SUCCESS) return false
    }
    return suspendCancellableCoroutine { suite ->
        val invite = BiometricPrompt(activite, ContextCompat.getMainExecutor(activite), object : BiometricPrompt.AuthenticationCallback() {
            override fun onAuthenticationSucceeded(resultat: BiometricPrompt.AuthenticationResult) { if (suite.isActive) suite.resume(true) }
            override fun onAuthenticationError(code: Int, message: CharSequence) { if (suite.isActive) suite.resume(false) }
        })
        invite.authenticate(BiometricPrompt.PromptInfo.Builder().setTitle(raison).setAllowedAuthenticators(permis).build())
    }
}

/** « signature dans trace » : la personne signe du doigt ; la variable reçoit l'image, en PNG écrit en texte. */
@Composable
fun SignatureHumalis(trace: Any?, changer: (Any?) -> Unit, modifier: Modifier = Modifier) {
    val traits = remember { mutableStateListOf<List<Offset>>() }
    val enCours = remember { mutableStateListOf<Offset>() }
    val taille = remember { arrayOf(IntSize.Zero) }
    val encre = MaterialTheme.colorScheme.onSurface
    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Canvas(
            Modifier.fillMaxWidth().height(180.dp)
                .background(MaterialTheme.colorScheme.surfaceVariant, RoundedCornerShape(12.dp))
                .border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(12.dp))
                .onSizeChanged { taille[0] = it }
                .semantics { contentDescription = if (texte(trace).isEmpty()) "Zone de signature, vide" else "Zone de signature, signée" }
                .pointerInput(Unit) {
                    detectDragGestures(
                        onDragStart = { enCours.clear(); enCours.add(it) },
                        onDrag = { change, _ -> enCours.add(change.position) },
                        onDragEnd = {
                            traits.add(enCours.toList())
                            enCours.clear()
                            changer(imageDeSignature(traits, taille[0]))
                        },
                    )
                },
        ) {
            for (trait in traits + listOf(enCours.toList())) {
                if (trait.size < 2) continue
                val chemin = Path().apply { moveTo(trait[0].x, trait[0].y); trait.drop(1).forEach { lineTo(it.x, it.y) } }
                drawPath(chemin, encre, style = Stroke(width = 3.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round))
            }
        }
        if (traits.isNotEmpty()) TextButton(onClick = { traits.clear(); changer("") }) { Text("Effacer") }
    }
}

/** Les traits, dessinés en noir sur blanc dans un PNG : « data:image/png;base64,… ». */
private fun imageDeSignature(traits: List<List<Offset>>, taille: IntSize): String {
    if (taille.width <= 0 || taille.height <= 0) return ""
    val image = Bitmap.createBitmap(taille.width, taille.height, Bitmap.Config.ARGB_8888)
    val toile = android.graphics.Canvas(image)
    toile.drawColor(android.graphics.Color.WHITE)
    val pinceau = android.graphics.Paint().apply { color = android.graphics.Color.BLACK; strokeWidth = 6f; style = android.graphics.Paint.Style.STROKE; strokeCap = android.graphics.Paint.Cap.ROUND; isAntiAlias = true }
    for (trait in traits) for (i in 1 until trait.size) toile.drawLine(trait[i - 1].x, trait[i - 1].y, trait[i].x, trait[i].y, pinceau)
    val sortie = ByteArrayOutputStream()
    image.compress(Bitmap.CompressFormat.PNG, 100, sortie)
    return "data:image/png;base64," + Base64.encodeToString(sortie.toByteArray(), Base64.NO_WRAP)
}

`;

/** Le fournisseur de fichiers : la photo prise par l'appareil s'écrit dans le cache de l'application. */
export const CHEMINS_FICHIERS = `<?xml version="1.0" encoding="utf-8"?>
<!-- Produit par Humalis. -->
<paths>
    <cache-path name="humalis" path="humalis/" />
</paths>
`;

export const SCANNER_KT = String.raw`// Produit par Humalis : le scanner de codes QR et de codes-barres (ZXing).
package PAQUET

/** « scanner code dans valeur » : l'appareil photo lit un code QR ou un code-barres. */
suspend fun scannerCode(): String? {
    val options = com.journeyapps.barcodescanner.ScanOptions()
        .setPrompt("Placez le code dans le cadre")
        .setBeepEnabled(false)
        .setOrientationLocked(false)
    val lu = Activite.demander(com.journeyapps.barcodescanner.ScanContract(), options) ?: return null
    return lu.contents
}
`;

/**
 * `Lectures.kt` : ce que l'application accepte de lire. Le fichier qu'une fiche désigne par son champ « chemin » (une seule
 * règle pour l'envoyer, le joindre à une question, le transcrire, le recadrer, en lire le tableau), et la taille d'une réponse.
 */
export const LECTURES_KT = String.raw`// Produit par Humalis : quels fichiers une fiche peut rouvrir, et combien d'octets une réponse peut donner.
package PAQUET

import java.io.ByteArrayOutputStream
import java.io.File
import java.io.IOException
import java.io.InputStream
import java.util.concurrent.ConcurrentHashMap
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/**
 * Une photo prise, un fichier choisi ou reçu, un son enregistré : l'application en garde une copie dans son cache, et la
 * fiche porte le chemin de cette copie. Une fiche venue d'ailleurs (du serveur, d'un autre compte) peut porter n'importe
 * quel chemin : elle ne fait ouvrir ni la base de l'application, ni ses réglages, ni un autre fichier de l'appareil.
 */
object FichiersGardes {
    private val dossiers = listOf("humalis", "humalis-recus", "humalis-donnees")
    private val retenus = ConcurrentHashMap.newKeySet<String>()

    /** Pour une vue Kotlin écrite à la main : ce fichier, rangé ailleurs, peut lui aussi être rouvert par sa fiche. */
    fun retenir(fichier: File) { retenus.add(fichier.canonicalPath) }

    /** Le fichier, liens suivis ; rien s'il n'existe pas ou si l'application ne l'a pas gardé. */
    fun ouvrir(chemin: String): File? = try {
        val fichier = File(chemin.removePrefix("file://")).canonicalFile
        val cache = Appli.contexte.cacheDir.canonicalFile
        val garde = fichier.path in retenus || dossiers.any { fichier.path.startsWith(File(cache, it).path + File.separator) }
        if (garde && fichier.isFile) fichier else null
    } catch (e: IOException) {
        null
    }
}

/** « en base64 de piece », « octets de piece » : le contenu d'un fichier choisi, 25 Mo au plus. */
suspend fun octetsDuFichierHumalis(fiche: Any?): ByteArray = withContext(Dispatchers.IO) {
    // Hors du fil de l'écran : un gros fichier ne le fige pas.
    val chemin = texte(champ(fiche, "chemin"))
    if (chemin.isEmpty()) throw ErreurHumalis("Choisissez d'abord un fichier.")
    val fichier = FichiersGardes.ouvrir(chemin) ?: throw ErreurHumalis("Le fichier n'a pas pu être lu.")
    if (fichier.length() > 25L * 1024 * 1024) throw ErreurHumalis("Ce fichier est trop gros : 25 Mo au plus.")
    try { fichier.readBytes() } catch (e: IOException) { throw ErreurHumalis("Le fichier n'a pas pu être lu.") }
}

/** Le même, hors d'un « essayer » : la raison s'affiche, et l'événement s'arrête. */
suspend fun octetsDuFichierOuDire(fiche: Any?): ByteArray? =
    try { octetsDuFichierHumalis(fiche) } catch (e: ErreurHumalis) { Messages.afficher(e.raison, "erreur"); null }

/**
 * Tout ce qu'un flux donne, jamais plus que ce plafond (64 Mio) : un corps sans fin arrêterait l'application faute de
 * mémoire. Au-delà, la lecture échoue comme une coupure.
 */
fun octetsBornes(flux: InputStream, octetsMax: Int = 67_108_864): ByteArray {
    val sortie = ByteArrayOutputStream()
    val tampon = ByteArray(64 * 1024)
    while (true) {
        val lus = flux.read(tampon)
        if (lus < 0) return sortie.toByteArray()
        if (sortie.size() + lus > octetsMax) throw IOException("La réponse est trop longue.")
        sortie.write(tampon, 0, lus)
    }
}
`;

export const FICHIERS_KT = String.raw`// Produit par Humalis : choisir un fichier, l'envoyer avec sa progression, télécharger un bon ou un CSV.
package PAQUET

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.OpenableColumns
import android.webkit.MimeTypeMap
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.core.content.FileProvider
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.util.UUID
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

private val MOTS_DES_FAMILLES = mapOf("images" to "image", "audio" to "audio", "videos" to "video", "pdf" to "pdf", "documents" to "document")
private val REFUS_DES_FAMILLES = mapOf("images" to "une image", "audio" to "un son", "videos" to "une vidéo", "pdf" to "un PDF", "documents" to "un document")

private fun ecrireTaille(octets: Double) = formaterTaille(octets, if (octets >= 1048576) "Mo" else "Ko")

/**
 * Refuse toute adresse file:// ou content:// pointant vers un fournisseur interne de l'application, même écrit en %XX. Un
 * fournisseur que le système ne montre pas est celui d'une autre application : une application voit toujours les siens.
 */
private fun adresseExterneSure(contexte: Context, adresse: Uri): Boolean {
    if (!adresse.scheme.equals("content", ignoreCase = true)) return false
    val brute = adresse.encodedAuthority?.takeIf { it.isNotEmpty() && !it.contains('%') } ?: return false
    val autorite = adresse.authority?.substringAfterLast('@')?.takeIf { it.isNotEmpty() && it == brute.substringAfterLast('@') } ?: return false
    @Suppress("DEPRECATION")
    val fournisseur = try { contexte.packageManager.resolveContentProvider(autorite, 0) } catch (_: Exception) { null }
    return autorite != contexte.packageName && !autorite.startsWith(contexte.packageName + ".") && fournisseur?.packageName != contexte.packageName
}

/** Un fichier choisi, copié dans l'application : ce que la page peut lire (nom, taille, type, apercu). */
private fun recevoir(adresse: Uri, familles: List<Pair<String, List<String>>>, extensions: List<String>, maximum: Double?, apercu: Boolean, seul: Boolean, refus: MutableList<String>): Map<String, Any?>? {
    if (!adresseExterneSure(Appli.contexte, adresse)) {
        refus.add("Ce fichier n'a pas pu être lu.")
        return null
    }
    val resolveur = Appli.contexte.contentResolver
    var nom = "fichier"
    resolveur.query(adresse, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { if (it.moveToFirst()) nom = it.getString(0) ?: nom }
    val sujet = if (seul) "Ce fichier" else nom
    val mime = resolveur.getType(adresse) ?: MimeTypeMap.getSingleton().getMimeTypeFromExtension(nom.substringAfterLast('.', "").lowercase()) ?: "application/octet-stream"
    val famille = familles.firstOrNull { (_, types) -> types.any { it == mime || (it.endsWith("/*") && mime.startsWith(it.dropLast(1))) } }
    // « accepte ".cbz", ".cbr" » : reconnu au nom du fichier.
    val extension = if (nom.contains('.')) "." + nom.substringAfterLast('.').lowercase() else ""
    val parExtension = extension.isNotEmpty() && extension in extensions
    if ((familles.isNotEmpty() || extensions.isNotEmpty()) && famille == null && !parExtension) {
        val refusExtensions = if (extensions.isEmpty()) emptyList() else listOf("un fichier " + if (extensions.size == 1) extensions[0] else extensions.dropLast(1).joinToString(", ") + " ou " + extensions.last())
        refus.add("#{sujet} n'est pas " + (familles.mapNotNull { REFUS_DES_FAMILLES[it.first] } + refusExtensions).joinToString(" ni ") + ".")
        return null
    }
    val dossier = File(Appli.contexte.cacheDir, "humalis").apply { mkdirs() }
    val copie = File(dossier, UUID.randomUUID().toString() + "-" + nom.replace(Regex("[^A-Za-z0-9._-]"), "_"))
    try {
        resolveur.openInputStream(adresse)!!.use { entree -> copie.outputStream().use { entree.copyTo(it) } }
    } catch (e: Exception) {
        refus.add("#{sujet} n'a pas pu être lu.")
        return null
    }
    val taille = copie.length().toDouble()
    if (maximum != null && taille > maximum) {
        copie.delete()
        refus.add("#{sujet} est trop gros : #{ecrireTaille(taille)}, le maximum est #{ecrireTaille(maximum)}.")
        return null
    }
    val visible = apercu && (mime.startsWith("image/") || mime.startsWith("audio/") || mime.startsWith("video/"))
    val type = famille?.let { MOTS_DES_FAMILLES[it.first] } ?: if (parExtension) extension.drop(1) else if (mime.startsWith("image/")) "image" else "fichier"
    return fiche("nom" to nom, "taille" to taille, "type" to type, "apercu" to (if (visible) "file://" + copie.absolutePath else null), "mime" to mime, "chemin" to copie.absolutePath)
}

/** Un fichier collé dans un champ, copié dans l'application comme un fichier choisi. */
internal fun copierFichierColle(adresse: Uri): Map<String, Any?>? = recevoir(adresse, emptyList(), emptyList(), null, true, true, mutableListOf())

/** « fichier "Choisir" dans photo accepte images avec maximum 5 Mo » : le sélecteur de fichiers du système. */
@Composable
fun ChoixFichierHumalis(libelle: String, valeur: Any?, changer: (Any?) -> Unit, familles: List<Pair<String, List<String>>>, maximum: Double? = null, plusieurs: Boolean = false, apercu: Boolean = true, iconeSeule: Boolean = false, extensions: List<String> = emptyList(), modifier: Modifier = Modifier, bouton: (@Composable (ouvrir: () -> Unit) -> Unit)? = null) {
    var erreur by remember { mutableStateOf("") }
    // Des extensions au choix (« .cbz ») n'ont pas toujours de type connu du système : tout se choisit, puis le nom est vérifié.
    val types = (if (extensions.isEmpty()) familles.flatMap { it.second } else emptyList()).ifEmpty { listOf("*/*") }.toTypedArray()
    val lire = { adresses: List<Uri> ->
        val refus = mutableListOf<String>()
        val gardes = adresses.mapNotNull { recevoir(it, familles, extensions, maximum, apercu, adresses.size == 1, refus) }
        erreur = refus.joinToString(" ")
        if (adresses.isNotEmpty()) changer(if (plusieurs) gardes else gardes.firstOrNull())
    }
    val un = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { it?.let { a -> lire(listOf(a)) } }
    val tous = rememberLauncherForActivityResult(ActivityResultContracts.OpenMultipleDocuments()) { lire(it) }
    val noms = if (plusieurs) liste(valeur).map { texte(champ(it, "nom")) } else listOfNotNull(champ(valeur, "nom")?.let { texte(it) })
    val ouvrir = { if (plusieurs) tous.launch(types) else un.launch(types) }
    if (bouton != null) {
        // Page dessinée : le bouton se range dans la boîte que le CSS décrit.
        bouton(ouvrir)
        // Un bouton à icône seule ne dit que son icône : la page montre elle-même le fichier choisi, comme sur le site.
        if (!iconeSeule) for (nom in noms) Text(nom, style = MaterialTheme.typography.bodySmall)
        if (erreur.isNotEmpty()) Text(erreur, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
        return
    }
    Column(modifier, verticalArrangement = Arrangement.spacedBy(4.dp)) {
        OutlinedButton(onClick = ouvrir) { Text(libelle) }
        for (nom in noms) Text(nom, style = MaterialTheme.typography.bodySmall)
        if (erreur.isNotEmpty()) Text(erreur, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
    }
}

/** L'adresse d'un fichier de l'application que les autres applications peuvent ouvrir. */
private fun adressePartagee(fichier: File): Uri = FileProvider.getUriForFile(Appli.contexte, Appli.contexte.packageName + ".fichiers", fichier)

/** Ouvre ou partage un fichier écrit par l'application : le système propose ses applications. */
fun montrerFichier(fichier: File, mime: String) {
    val intention = Intent(Intent.ACTION_VIEW).setDataAndType(adressePartagee(fichier), mime).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    try {
        Appli.contexte.startActivity(Intent.createChooser(intention, fichier.name).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    } catch (e: Exception) {
        Messages.afficher("Aucune application ne sait ouvrir ce fichier.", "erreur")
    }
}

/** Une cellule du CSV : neutralisée si c'est une formule, entre guillemets si elle contient ; " ou un saut de ligne. */
fun celluleCsv(v: Any?): String {
    val lu = texte(v)
    val sur = if (v is String && lu.isNotEmpty() && lu[0] in "=+-@\t\r" && !Regex("^[+-]?[0-9 \t\n\r   ().,-]+$").matches(lu)) "'" + lu else lu
    return if (sur.any { it in ";\"\n\r" }) "\"" + sur.replace("\"", "\"\"") + "\"" else sur
}

/**
 * « telecharger commandes en csv » : le fichier se fait sur l'appareil, puis se partage. Les mêmes règles que le
 * web : toutes les colonnes de toutes les fiches, le point-virgule et la marque UTF-8 pour Excel en français, et une
 * apostrophe devant un texte qui commence par = + - ou @ (le tableur ne le lira pas comme une formule).
 */
suspend fun telechargerCsv(liste: Any?, fichier: String) {
    val lignes: List<Map<*, *>> = liste(liste).map { if (it is Map<*, *>) it else mapOf("valeur" to it) }
    if (lignes.isEmpty()) {
        Messages.afficher("Il n'y a rien à télécharger.", "info")
        return
    }
    val colonnes = LinkedHashSet<String>().apply { lignes.forEach { l -> l.keys.map { it.toString() }.sorted().forEach { add(it) } } }.toList()
    val texte = "\uFEFF" + (listOf(colonnes.joinToString(";") { celluleCsv(it) }) + lignes.map { l -> colonnes.joinToString(";") { celluleCsv(l[it]) } }).joinToString("\r\n")
    val sortie = withContext(Dispatchers.IO) {
        File(File(Appli.contexte.cacheDir, "humalis").apply { mkdirs() }, fichier).also { it.writeText(texte, Charsets.UTF_8) }
    }
    val envoi = Intent(Intent.ACTION_SEND).setType("text/csv").putExtra(Intent.EXTRA_STREAM, adressePartagee(sortie)).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    Appli.contexte.startActivity(Intent.createChooser(envoi, fichier).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
}
`;
