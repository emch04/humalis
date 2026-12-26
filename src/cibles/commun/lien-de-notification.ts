import type { Application, Ecran } from '../../ri/types.js';
import { cheminsDesPages } from '../web/projet.js';

/**
 * Une notification du serveur peut porter « lien » : l'adresse d'une page de l'application, avec ses filtres (« /probleme/42?vue=trace »),
 * et « compte » : à qui elle s'adresse. Au toucher, l'application ouvre cette page, l'accueil derrière elle ; tout autre lien ouvre l'accueil.
 */
export interface PageDuLien {
  ecran: Ecran;
  /** Les morceaux de l'adresse ; « :id » reçoit un paramètre. */
  morceaux: string[];
}

/** Les pages qu'un lien peut ouvrir : une adresse sans paramètre passe avant une adresse qui en reçoit un. */
export function pagesDesLiens(application: Application): PageDuLien[] {
  const chemins = cheminsDesPages(application), vues = new Set<string>();
  return application.ecrans.flatMap((ecran) => {
    const chemin = chemins.get(ecran.nom) ?? `/${ecran.nom}`;
    // Une sous-page par défaut partage l'adresse de sa page ; « introuvable » n'est pas une destination.
    if (vues.has(chemin) || ecran.nom === 'introuvable') return [];
    vues.add(chemin);
    return [{ ecran, morceaux: chemin.split('/').filter(Boolean) }];
  }).sort((a, b) => a.morceaux.filter((m) => m.startsWith(':')).length - b.morceaux.filter((m) => m.startsWith(':')).length);
}

/** Les pages où l'on se connecte : celles vers lesquelles une page réservée renvoie un visiteur. */
export function pagesDeConnexion(application: Application): string[] {
  return [...new Set(application.ecrans.flatMap((e) => (e.reservee ? [e.reservee.sinon] : [])))];
}

/** Une adresse de l'application commence par un seul « / » ; rien d'autre n'est suivi. */
const PLUS_LONG = 2000, MORCEAU_MAX = 200;
export const FILTRE_MAX = 500;

/** Swift : « routeDeLAdresse », dans le routeur. */
export function routeDeLAdresseSwift(application: Application, route: (ecran: Ecran, valeurs: { parametres: string[]; filtre: (nom: string, nombre: boolean) => string }) => string): string[] {
  const lignes = [
    '/** Le lien d\'une notification : une page de l\'application et ses filtres ; rien pour une adresse extérieure, inconnue ou mal écrite. */',
    'nonisolated static func routeDeLAdresse(_ adresse: String) -> Route? {',
    `    guard adresse.count <= ${PLUS_LONG}, adresse.hasPrefix("/"), !adresse.hasPrefix("//"), !adresse.contains("\\\\"), let lue = URLComponents(string: adresse), lue.scheme == nil, lue.host == nil else { return nil }`,
    '    let morceaux = lue.percentEncodedPath.split(separator: "/").map { String($0).removingPercentEncoding ?? "" }',
    `    guard morceaux.allSatisfy({ m in !m.isEmpty && m.count <= ${MORCEAU_MAX} && m != "." && m != ".." && !m.contains("/") && !m.unicodeScalars.contains { $0.value < 32 || $0.value == 127 } }) else { return nil }`,
    `    let filtre = { (nom: String) -> String? in lue.queryItems?.last { $0.name == nom }?.value.flatMap { $0.count <= ${FILTRE_MAX} ? $0 : nil } }`,
    '    _ = filtre',
  ];
  for (const { ecran, morceaux } of pagesDesLiens(application)) {
    const parametres = morceaux.flatMap((m, i) => (m.startsWith(':') ? [`morceaux[${i}]`] : []));
    const fixes = morceaux.flatMap((m, i) => (m.startsWith(':') ? [] : [`morceaux[${i}] == ${JSON.stringify(m)}`]));
    const filtre = (nom: string, nombre: boolean) => (nombre ? `filtre(${JSON.stringify(nom)}).flatMap(Double.init)` : `filtre(${JSON.stringify(nom)})`);
    lignes.push(`    if ${[`morceaux.count == ${morceaux.length}`, ...fixes].join(' && ')} { return ${route(ecran, { parametres, filtre })} }`);
  }
  return [...lignes, '    return nil', '}'];
}

/** Swift : garde le lien touché jusqu'à savoir qui est là, puis ouvre sa page. */
export const LIEN_DE_NOTIFICATION_SWIFT = String.raw`
#if !HUMALIS_SANS_FENETRE
/**
 * La page qu'une notification touchée demande. L'application finit de lire sa session ; sans session, elle montre la connexion, puis
 * ouvre la page. Un autre compte que celui de la notification ne l'ouvre jamais.
 */
@MainActor @Observable final class LienDeNotification {
    static let commun = LienDeNotification()
    struct Attente: Equatable { let route: Route; let compte: String?; let numero: Int }
    private(set) var attente: Attente?
    @ObservationIgnored private var numero = 0
    @ObservationIgnored private var connexionMontree = 0
    private static let cle = "humalis.notifications.compte"

    private init() {
        // Les notifications d'un compte qui s'en va partent avec lui, et Apple n'en remet plus à cet appareil, même si notre serveur ne
        // sait rien de la sortie (sans réseau). La même personne revient : reprendreNotifications() réinscrit l'appareil.
        Session.commun.quandSessionFermee.append {
            UNUserNotificationCenter.current().removeAllDeliveredNotifications()
            #if os(macOS)
            NSApplication.shared.unregisterForRemoteNotifications()
            #else
            UIApplication.shared.unregisterForRemoteNotifications()
            #endif
        }
    }

    /** Cet appareil reçoit les notifications de ce compte. */
    func inscrire() { if let compte = Session.commun.compteGarde { UserDefaults.standard.set(compte, forKey: Self.cle) } }

    /** Une notification se montre à son compte seulement ; sans compte écrit, à tous. */
    func estPourIci(_ compte: String?) -> Bool { Self.estPour(compte, ici: Session.commun.compteGarde) }
    nonisolated static func estPour(_ compte: String?, ici: String?) -> Bool { compte == nil || compte == ici }

    func recevoir(_ lien: String?, compte: String?) {
        guard let lien else { return }
        numero += 1
        attente = Attente(route: Routeur.routeDeLAdresse(lien) ?? .accueilHumalis, compte: compte ?? UserDefaults.standard.string(forKey: Self.cle) ?? Session.commun.compteGarde, numero: numero)
    }

    /** Rejouée à chaque changement de session ou de page, tant qu'un lien attend. */
    func suivre() async {
        guard let a = attente else { return }
        await Session.commun.attendre()
        guard !Task.isCancelled, attente == a else { return }
        let ici = Routeur.commun.chemin.last ?? .accueilHumalis
        guard Session.commun.connecte else {
            if connexionMontree != a.numero, let connexion = Routeur.connexions.first {
                connexionMontree = a.numero
                if !Routeur.connexions.contains(ici) { Routeur.commun.aller(connexion) }
            } else if Routeur.connexions.isEmpty { ouvrir(a) }
            return
        }
        if let compte = a.compte, compte != Session.commun.compteGarde { attente = nil; return }
        // Juste après la connexion, le programme va d'abord où il veut ; la page de la notification vient ensuite.
        try? await Task.sleep(for: Routeur.connexions.contains(ici) ? .seconds(2) : .milliseconds(60))
        guard !Task.isCancelled, attente == a else { return }
        ouvrir(a)
    }

    private func ouvrir(_ a: Attente) {
        attente = nil
        Routeur.commun.ouvrirDepuisLExterieur(a.route)
    }
}

struct SuivreLeLienHumalis: ViewModifier {
    private struct Cle: Equatable { let attente: LienDeNotification.Attente?; let connecte: Bool; let compte: String?; let ici: Route? }
    private var cle: Cle {
        // Sans lien en attente, rien n'est demandé à la session.
        guard let attente = LienDeNotification.commun.attente else { return Cle(attente: nil, connecte: false, compte: nil, ici: nil) }
        return Cle(attente: attente, connecte: Session.commun.connecte, compte: Session.commun.compteGarde, ici: Routeur.commun.chemin.last)
    }
    func body(content: Content) -> some View { content.task(id: cle) { await LienDeNotification.commun.suivre() } }
}

/** Le toucher d'une notification : son lien, si le serveur en a mis un. */
nonisolated func lienDeLaReponseHumalis(_ reponse: UNNotificationResponse) -> (lien: String?, compte: String?)? {
    guard reponse.actionIdentifier == UNNotificationDefaultActionIdentifier else { return nil }
    let donnees = reponse.notification.request.content.userInfo
    return (donnees["lien"] as? String, compteDeLaNotificationHumalis(donnees))
}

/** Le compte à qui le serveur l'a envoyée, s'il l'a dit. */
nonisolated func compteDeLaNotificationHumalis(_ donnees: [AnyHashable: Any]) -> String? {
    donnees["compte"] as? String ?? (donnees["compte"] as? NSNumber)?.stringValue
}
#endif
`;

/** Android : LienDeNotification.kt. « adresses » : les morceaux de chaque page, puis sa route et ses filtres. */
export function lienDeNotificationKotlin(paquet: string, application: Application, routes: Map<string, { motif: string; parametres: string[]; filtres: string[] }>, accueil: string): string {
  const texte = (t: string) => JSON.stringify(t).replaceAll('$', '\\$');
  const pages = pagesDesLiens(application).map(({ ecran, morceaux }) => {
    const r = routes.get(ecran.nom)!;
    return `PageDuLien(listOf<String>(${morceaux.map((m) => texte(m.startsWith(':') ? ':' : m)).join(', ')}), ${texte(r.motif.split('/{')[0]!.split('?')[0]!)}, listOf<String>(${(ecran.filtres ?? []).map((f) => texte(f.nom)).join(', ')}), listOf<String>(${r.filtres.map(texte).join(', ')}))`;
  });
  const connexions = pagesDeConnexion(application).flatMap((nom) => { const r = routes.get(nom); return r ? [texte(r.motif)] : []; });
  return `// Produit par Humalis : la page qu'une notification touchée demande.
package ${paquet}

import android.content.Intent
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.core.app.NotificationManagerCompat
import androidx.navigation.NavHostController
import kotlinx.coroutines.delay

/** Le lien touché, gardé jusqu'à savoir qui est là. Un autre compte que celui de la notification ne l'ouvre jamais. */
object LienDeNotification {
    class Attente(val route: String, val compte: String?)
    var attente by mutableStateOf<Attente?>(null)
    internal var connexionMontree: Attente? = null
    internal val connexions = listOf<String>(${connexions.join(', ')})
    private const val CLE = "humalis.notifications.compte"
    private var branche = false

    /** Les notifications d'un compte qui s'en va partent avec lui. */
    fun brancher() {
        if (branche) return
        branche = true
        Session.quandSessionFermee.add { NotificationManagerCompat.from(Appli.contexte).cancelAll() }
    }

    /** Cet appareil reçoit les notifications de ce compte. */
    fun inscrire() { Session.compteGarde?.let { Coffre.ecrire(CLE, it) } }

    /** Le système ou l'application a montré la notification : ses données sont dans l'intention qui ouvre l'application. */
    fun recevoir(intent: Intent?) {
        // Rouverte depuis les applications récentes : la même intention revient, son lien a déjà servi.
        if (intent == null || intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0) return
        val lien = try { intent.getStringExtra("lien") } catch (e: RuntimeException) { null } ?: return
        val compte = intent.getStringExtra("compte")
        intent.removeExtra("lien")
        attente = Attente(routeDeLAdresse(lien) ?: ${texte(accueil)}, compte ?: Coffre.lire(CLE) ?: Session.compteGarde)
    }
}

/** Ouvre la page du lien quand la session est lue, l'accueil derrière elle ; sans session, montre d'abord la connexion. */
@Composable
fun SuivreLeLien(nav: NavHostController, actuelle: String?) {
    val a = LienDeNotification.attente ?: return
    val connecte = Session.connecte
    LaunchedEffect(a, connecte, actuelle) {
        if (actuelle == null) return@LaunchedEffect
        Session.attendre()
        val ouvrir = {
            LienDeNotification.attente = null
            nav.navigate(${texte(accueil)}) { popUpTo(nav.graph.id) { inclusive = true } }
            if (a.route != ${texte(accueil)}) nav.navigate(a.route)
        }
        val enConnexion = actuelle in LienDeNotification.connexions
        if (!Session.connecte) {
            val connexion = LienDeNotification.connexions.firstOrNull()
            if (connexion == null) ouvrir()
            else if (LienDeNotification.connexionMontree !== a) {
                LienDeNotification.connexionMontree = a
                if (!enConnexion) nav.navigate(connexion.substringBefore("/{").substringBefore('?')) { popUpTo(nav.graph.id) { inclusive = true } }
            }
            return@LaunchedEffect
        }
        if (a.compte != null && a.compte != Session.compteGarde) { LienDeNotification.attente = null; return@LaunchedEffect }
        // Juste après la connexion, le programme va d'abord où il veut ; la page de la notification vient ensuite.
        delay(if (enConnexion) 2000 else 60)
        ouvrir()
    }
}

// Le lien, puis sa route : sans rien d'Android, pour se vérifier partout.
private class PageDuLien(val morceaux: List<String>, val route: String, val filtres: List<String>, val noms: List<String>)
private val pagesDesLiens = listOf(${pages.join(', ')})

/** Une page de l'application et ses filtres ; rien pour une adresse extérieure, inconnue ou mal écrite. */
fun routeDeLAdresse(adresse: String): String? {
    if (adresse.length > ${PLUS_LONG} || !adresse.startsWith("/") || adresse.startsWith("//") || '\\\\' in adresse) return null
    fun lire(t: String): String? = try { java.net.URLDecoder.decode(t.replace("+", "%2B"), "UTF-8").takeIf { '\\uFFFD' !in it } } catch (e: IllegalArgumentException) { null }
    fun ecrire(t: String) = java.net.URLEncoder.encode(t, "UTF-8").replace("+", "%20")
    val nue = adresse.substringBefore('#')
    val morceaux = nue.substringBefore('?').split('/').filter { it.isNotEmpty() }.map { lire(it) ?: return null }
    if (morceaux.any { m -> m.isEmpty() || m.length > ${MORCEAU_MAX} || m == "." || m == ".." || '/' in m || m.any { it.code < 32 || it.code == 127 } }) return null
    val recus = nue.substringAfter('?', "").split('&').filter { '=' in it }.associate { it.substringBefore('=') to (lire(it.substringAfter('=')) ?: "").take(${FILTRE_MAX}) }
    val page = pagesDesLiens.firstOrNull { p -> p.morceaux.size == morceaux.size && p.morceaux.zip(morceaux).all { (a, m) -> a == ":" || a == m } } ?: return null
    val valeurs = page.morceaux.zip(morceaux).filter { it.first == ":" }.joinToString("") { "/" + ecrire(it.second) }
    val filtres = if (page.filtres.isEmpty()) "" else "?" + page.filtres.zip(page.noms).joinToString("&") { (f, nom) -> nom + "=" + ecrire(recus[f] ?: "") }
    return page.route + valeurs + filtres
}
`;
}

/** Le travailleur du web : une notification touchée ouvre sa page, dans la fenêtre déjà là s'il y en a une. */
export function travailleurDesNotifications(application: Application): string {
  const motifs = pagesDesLiens(application).map(({ morceaux }) => morceaux.map((m) => (m.startsWith(':') ? null : m)));
  return `const PAGES = ${JSON.stringify(motifs)};
// Seulement une page de l'application : une adresse extérieure, inconnue ou mal écrite ouvre l'accueil.
function pageDuLien(lien) {
  if (typeof lien !== 'string' || lien.length > ${PLUS_LONG} || !lien.startsWith('/') || lien.startsWith('//') || lien.includes('\\\\')) return '/';
  try {
    const adresse = new URL(lien, self.location.origin);
    if (adresse.origin !== self.location.origin) return '/';
    const morceaux = lien.split(/[?#]/)[0].split('/').filter(Boolean).map(decodeURIComponent);
    const juste = morceaux.every((m) => m.length <= ${MORCEAU_MAX} && m !== '.' && m !== '..' && !m.includes('/') && !/[\\u0000-\\u001f\\u007f]/.test(m));
    const connue = PAGES.some((p) => p.length === morceaux.length && p.every((m, i) => m === null || m === morceaux[i]));
    return juste && connue ? adresse.pathname + adresse.search : '/';
  } catch {
    return '/';
  }
}
self.addEventListener('push', (evenement) => {
  const message = evenement.data ? evenement.data.json() : {};
  evenement.waitUntil(self.registration.showNotification(message.titre || '', { body: message.texte || '', ...(typeof message.lien === 'string' ? { data: { lien: message.lien } } : {}) }));
});
self.addEventListener('notificationclick', (evenement) => {
  evenement.notification.close();
  const page = pageDuLien(evenement.notification.data?.lien ?? '/');
  evenement.waitUntil((async () => {
    const [fenetre] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (!fenetre) return self.clients.openWindow(page);
    await fenetre.focus();
    // Une fenêtre que ce travailleur ne contrôle pas encore refuse d'être menée ailleurs : la page s'ouvre à côté.
    return page === '/' && !evenement.notification.data?.lien ? undefined : fenetre.navigate(page).catch(() => self.clients.openWindow(page));
  })());
});
`;
}
