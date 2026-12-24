/** Capture native Apple : l'exception et les signaux fatals sont transmis au prochain lancement. */
import { CHEMIN_RELAIS_ERREURS, LIMITES_RAPPORT, MASQUES, ecrireValeur, envoisCible, type CaptureClient, type EcritureCapture } from '../capture-erreurs.js';
import { chaineSwift } from './noms.js';

const ECRITURE: EcritureCapture = {
  erreur: (champ) => `(rapport[${chaineSwift(champ)}] ?? ${champ === 'appels' ? '[Any]()' : '""'})`,
  fixe: (valeur) => (typeof valeur === 'string' ? chaineSwift(valeur) : String(valeur)),
  identifiant: 'UUID().uuidString.lowercased()',
  maintenant: 'instant(Date())',
  acces: (objet, champ) => `champ(${objet}, ${chaineSwift(champ)})`,
  fiche: (champs) => (champs.length ? `([${champs.map(([nom, valeur]) => `${chaineSwift(nom)}: ${valeur}`).join(', ')}] as [String: Any])` : '[String: Any]()'),
  liste: (elements) => (elements.length ? `([${elements.join(', ')}] as [Any])` : '[Any]()'),
  transformer: (liste, element, corps) => `transformer(${liste}) { ${element} in ${corps} }`,
  inverse: (liste) => `inverse(${liste})`,
};

/** Les fonctions de valeurs que ce code appelle, et seulement elles. */
function outils(code: string): string {
  return [
    ['champ(', `private func champ(_ fiche: Any, _ nom: String) -> Any { (fiche as? [String: Any])?[nom] ?? "" }`],
    ['transformer(', `private func transformer(_ liste: Any, _ valeur: (Any) -> Any) -> Any { (liste as? [Any] ?? []).map(valeur) }`],
    ['inverse(', `private func inverse(_ liste: Any) -> Any { Array((liste as? [Any] ?? []).reversed()) }`],
    ['borner(', `/** Le rapport au serveur tient dans ses 16 ko : les appels les plus anciens partent d'abord, puis la fin des textes. */
private func borner(_ corps: [String: Any]) throws -> Data {
    var rapport = corps
    var donnees = try JSONSerialization.data(withJSONObject: rapport)
    while donnees.count > ${LIMITES_RAPPORT.relais} {
        if var appels = rapport["appels"] as? [Any], !appels.isEmpty {
            appels.removeLast()
            rapport["appels"] = appels
        } else {
            let pile = rapport["pile"] as? String ?? "", message = rapport["message"] as? String ?? ""
            let long = pile.count >= message.count ? "pile" : "message"
            let texte = long == "pile" ? pile : message
            if texte.count < 100 { break }
            rapport[long] = String(texte.prefix(texte.count / 2))
        }
        donnees = try JSONSerialization.data(withJSONObject: rapport)
    }
    return donnees
}`],
  ].filter(([nom]) => code.includes(nom!)).map(([, fonction]) => `${fonction}\n\n`).join('');
}

/** Un rapport qui porte un secret part vers le serveur Humalis (Serveur.base), qui ajoute la clé. */
export function captureErreursSwift(capture: CaptureClient): string {
  const calculs = capture.calculs.map((c) => `            let ${c.code}: Any = ${ecrireValeur(c.valeur, ECRITURE)}\n`).join('');
  const envois = envoisCible(capture, chaineSwift, `adresseServeur + ${chaineSwift(CHEMIN_RELAIS_ERREURS)}`).map((r) => `            do {
                guard let adresse = URL(string: ${r.adresse}) else { return }
                var demande = URLRequest(url: adresse)
                demande.httpMethod = "POST"
                demande.timeoutInterval = 3
                demande.setValue("application/json", forHTTPHeaderField: "Content-Type")
${r.entetes.map(([n, v]) => `                demande.setValue(${chaineSwift(v)}, forHTTPHeaderField: ${chaineSwift(n)})
`).join('')}                demande.httpBody = try ${r.auRelais ? 'borner(' : 'JSONSerialization.data(withJSONObject: '}${ecrireValeur(r.corps, ECRITURE)})
                let (_, reponse) = try await URLSession.shared.data(for: demande)
                if let http = reponse as? HTTPURLResponse, !(200...299).contains(http.statusCode) { return }
            } catch { return /* Le rapport reste en attente après un échec. */ }`).join('\n');
  return `// Produit par Humalis : rapport différé des erreurs fatales Apple.
import Foundation
import Darwin

private let dossierCapture = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
    .appendingPathComponent(Bundle.main.bundleIdentifier ?? ProcessInfo.processInfo.processName, isDirectory: true)
private let fichierCapture = dossierCapture.appendingPathComponent("humalis-erreur.json")
nonisolated(unsafe) private var cheminSignal: UnsafeMutablePointer<CChar>?
/** Préparés à l'installation : un signal ne doit rien allouer. */
nonisolated(unsafe) private var debutSignal: UnsafeMutablePointer<CChar>?
nonisolated(unsafe) private var dateSignal: UnsafeMutablePointer<CChar>?
nonisolated(unsafe) private var ligneSignal: UnsafeMutablePointer<CChar>?
nonisolated(unsafe) private var finSignal: UnsafeMutablePointer<CChar>?
/** Une exception déjà écrite finit par un signal (SIGABRT) : il ne doit pas remplacer son rapport. */
nonisolated(unsafe) private var exceptionEcrite = false

/** Un nombre écrit chiffre par chiffre dans un tampon sur la pile, sans rien allouer ni partager entre fils. */
private func ecrireNombre(_ fd: Int32, _ nombre: Int) {
    var tampon: (CChar, CChar, CChar, CChar, CChar, CChar, CChar, CChar, CChar, CChar, CChar, CChar, CChar, CChar, CChar, CChar, CChar, CChar, CChar, CChar, CChar, CChar, CChar, CChar) = (0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0)
    withUnsafeMutableBytes(of: &tampon) { octets in
        var reste = Swift.max(0, nombre)
        var n = 0
        repeat { octets[23 - n] = UInt8(48 + reste % 10); reste /= 10; n += 1 } while reste > 0 && n < 23
        if let base = octets.baseAddress { _ = write(fd, base.advanced(by: 24 - n), n) }
    }
}

private func signalFatal(_ numero: Int32) {
    if !exceptionEcrite, let cheminSignal, let debutSignal, let dateSignal, let ligneSignal, let finSignal {
        let fd = open(cheminSignal, O_WRONLY | O_CREAT | O_TRUNC | O_NOFOLLOW | O_CLOEXEC, 0o600)
        if fd >= 0 {
            // Le signal, l'instant, puis la dernière ligne Humalis commencée : le reste est remis au lancement suivant.
            _ = write(fd, debutSignal, strlen(debutSignal))
            ecrireNombre(fd, Int(numero))
            _ = write(fd, dateSignal, strlen(dateSignal))
            ecrireNombre(fd, time(nil))
            _ = write(fd, ligneSignal, strlen(ligneSignal))
            ecrireNombre(fd, HumalisLignes.ici)
            _ = write(fd, finSignal, strlen(finSignal))
            _ = close(fd)
        }
    }
    Darwin.signal(numero, SIG_DFL)
    Darwin.raise(numero)
}

/** Masque les secrets, les paramètres d'adresse et le nom du dossier personnel. */
private func nettoyer(_ texte: String, _ longueur: Int = ${LIMITES_RAPPORT.texte}) -> String {
    var resultat = String(texte.prefix(${LIMITES_RAPPORT.texte}))
${MASQUES.map(([motif, remplacement, casse]) => `    resultat = resultat.replacingOccurrences(of: ${chaineSwift(motif)}, with: ${chaineSwift(remplacement)}, options: ${casse ? '[.regularExpression, .caseInsensitive]' : '.regularExpression'})
`).join('')}    return String(resultat.prefix(longueur))
}

/** « 2026-01-31T08:15:00.000Z ». */
private func instant(_ date: Date) -> String {
    let format = ISO8601DateFormatter()
    format.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    return format.string(from: date)
}

#if os(macOS)
private let plateforme = "bureau"
#else
private let plateforme = "ios"
#endif

/**
 * La pile en liste, le plus récent d'abord. « 3   Boutique   0x0104 fonction + 124 » donne l'image et la fonction. La ligne
 * Humalis en cours remplace le premier appel de l'application.
 */
private func appelsDe(_ symboles: [String], _ ligne: String) -> [[String: Any]] {
    let programme = ProcessInfo.processInfo.processName
    var humalis: [String: Any]?
    if let i = ligne.lastIndex(of: ":"), let n = Int(ligne[ligne.index(after: i)...]) {
        humalis = ["fichier": String(ligne[..<i]), "fonction": "", "ligne": n, "du_projet": true]
    }
    var appels: [[String: Any]] = []
    for symbole in symboles.prefix(${LIMITES_RAPPORT.appels}) {
        let parties = symbole.split(separator: " ").map(String.init)
        guard let adresse = parties.firstIndex(where: { $0.hasPrefix("0x") }), adresse >= 2, adresse + 1 < parties.count else { continue }
        let image = parties[1..<adresse].joined(separator: " ")
        var suite = Array(parties[(adresse + 1)...])
        if suite.count > 2, suite[suite.count - 2] == "+" { suite.removeLast(2) }
        let fonction = nettoyer(suite.joined(separator: " "), ${LIMITES_RAPPORT.fonction})
        let estDuProjet = image == programme || image == programme + ".debug.dylib"
        if var ici = humalis, estDuProjet {
            ici["fonction"] = fonction
            appels.append(ici)
            humalis = nil
        } else {
            appels.append(["fichier": nettoyer(image, ${LIMITES_RAPPORT.fichier}), "fonction": fonction, "ligne": 0, "du_projet": estDuProjet])
        }
    }
    if let humalis { appels.insert(humalis, at: 0) }
    return Array(appels.prefix(${LIMITES_RAPPORT.appels}))
}

private func exceptionFatale(_ exception: NSException) {
    let ligne = HumalisLignes.situer(HumalisLignes.ici)
    let pile = (ligne.isEmpty ? "" : "\\(enClair(ligne))\\n") + exception.callStackSymbols.joined(separator: "\\n")
    let rapport: [String: Any] = [
        "message": nettoyer(exception.reason ?? exception.name.rawValue), "type": nettoyer(exception.name.rawValue, ${LIMITES_RAPPORT.type}),
        "pile": nettoyer(pile), "appels": appelsDe(exception.callStackSymbols, ligne), "ligne": ligne,
        "page": nettoyer(CaptureErreurs.page), "version": versionApplication, "date": instant(Date()),
    ]
    #if os(macOS)
    let optionsEcriture: Data.WritingOptions = .atomic
    #else
    let optionsEcriture: Data.WritingOptions = [.atomic, .completeFileProtectionUntilFirstUserAuthentication]
    #endif
    if let donnees = try? JSONSerialization.data(withJSONObject: rapport), (try? donnees.write(to: fichierCapture, options: optionsEcriture)) != nil {
        chmod(fichierCapture.path, 0o600)
        exceptionEcrite = true
    }
}

/** La dernière ligne Humalis commencée (ligne fusionnée du projet), tenue à jour par le code des actions. */
enum HumalisLignes {
    nonisolated(unsafe) static var ici = 0
    static let fichiers: [String] = [/*@humalis-fichiers*/]

    /** « boutique.humalis:12 », ou "" si la ligne est inconnue. */
    static func situer(_ ligne: Int) -> String {
        let k = ligne / 1_000_000
        let locale = ligne % 1_000_000
        return ligne > 0 && k < fichiers.count ? "\\(fichiers[k]):\\(locale)" : ""
    }
}

/** « boutique.humalis:12 » → « ligne 12 de boutique.humalis ». */
private func enClair(_ ligne: String) -> String {
    guard let i = ligne.lastIndex(of: ":") else { return ligne }
    return "ligne \\(ligne[ligne.index(after: i)...]) de \\(ligne[..<i])"
}

private let versionApplication = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? ""

/** Le rapport gardé, lu hors du fil principal, borné en taille et re-nettoyé. */
private func rapportGarde(_ donnees: Data) -> [String: Any]? {
    guard donnees.count <= 262_144, var rapport = (try? JSONSerialization.jsonObject(with: donnees)) as? [String: Any] else { return nil }
    for cle in ["message", "pile", "ligne", "page", "version"] {
        if let v = rapport[cle] as? String { rapport[cle] = nettoyer(v) }
    }
    if let v = rapport["type"] as? String { rapport["type"] = nettoyer(v, ${LIMITES_RAPPORT.type}) }
    if (rapport["version"] as? String ?? "").isEmpty { rapport["version"] = versionApplication }
    if let brute = rapport.removeValue(forKey: "ligneBrute") as? String, let n = Int(brute) {
        let ligne = HumalisLignes.situer(n)
        rapport["ligne"] = ligne
        rapport["appels"] = appelsDe([], ligne)
        if !ligne.isEmpty { rapport["pile"] = "Signal fatal, \\(enClair(ligne))" }
    }
    if let brut = rapport.removeValue(forKey: "signalBrut") as? String, let numero = Int32(brut) {
        rapport["type"] = [SIGABRT: "SIGABRT", SIGILL: "SIGILL", SIGSEGV: "SIGSEGV", SIGBUS: "SIGBUS", SIGFPE: "SIGFPE", SIGTRAP: "SIGTRAP"][numero] ?? "Erreur"
    }
    if let brute = rapport.removeValue(forKey: "dateBrute") as? String, let secondes = Double(brute) { rapport["date"] = instant(Date(timeIntervalSince1970: secondes)) }
    // Un rapport gardé par une version d'avant n'a ni type, ni date, ni appels.
    if rapport["type"] == nil { rapport["type"] = "Erreur" }
    if rapport["date"] == nil { rapport["date"] = instant(Date()) }
    if rapport["appels"] == nil { rapport["appels"] = [Any]() }
    rapport["plateforme"] = plateforme
    return rapport
}

${outils(calculs + envois)}enum CaptureErreurs {
    @MainActor private static var installe = false
    /** La page affichée, tenue à jour par le routeur. */
    nonisolated(unsafe) static var page = ""

    /** Appelée au lancement, sur le fil principal (là où se lit l'adresse du serveur). */
    @MainActor static func installer() {
        guard !installe else { return }
        installe = true
${capture.relais ? '        // Le rapport qui porte un secret part vers le serveur Humalis, qui ajoute la clé.\n        let adresseServeur = Serveur.base\n' : ''}        try? FileManager.default.createDirectory(at: dossierCapture, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
        _ = HumalisLignes.ici
        // Fichier déplacé avant de poser les signaux : un nouvel arrêt n'écrase pas le rapport avant sa lecture.
        let fichierEnCours = dossierCapture.appendingPathComponent("humalis-erreur-en-cours.json")
        try? FileManager.default.removeItem(at: fichierEnCours)
        let aLire = FileManager.default.fileExists(atPath: fichierCapture.path) && ((try? FileManager.default.moveItem(at: fichierCapture, to: fichierEnCours)) != nil)
        cheminSignal = strdup(fichierCapture.path)
        debutSignal = strdup("{\\"message\\":\\"Signal fatal\\",\\"pile\\":\\"\\",\\"page\\":\\"\\",\\"version\\":\\"\\",\\"signalBrut\\":\\"")
        dateSignal = strdup("\\",\\"dateBrute\\":\\"")
        ligneSignal = strdup("\\",\\"ligneBrute\\":\\"")
        finSignal = strdup("\\"}")
        NSSetUncaughtExceptionHandler(exceptionFatale)
        #if os(macOS)
        // AppKit pose son propre gestionnaire au lancement, après celui-ci : il est remis à la première occasion.
        DispatchQueue.main.async { NSSetUncaughtExceptionHandler(exceptionFatale) }
        #endif
        // SIGTRAP : un arrêt du langage Swift (conversion impossible, dépassement) sur une puce Apple.
        var action = sigaction()
        action.__sigaction_u.__sa_handler = signalFatal
        action.sa_flags = SA_RESETHAND
        sigemptyset(&action.sa_mask)
        for numero in [SIGABRT, SIGILL, SIGSEGV, SIGBUS, SIGFPE, SIGTRAP] { sigaction(numero, &action, nil) }
        guard aLire else { return }
        Task.detached {
            defer { try? FileManager.default.removeItem(at: fichierEnCours) }
            guard let attributs = try? FileManager.default.attributesOfItem(atPath: fichierEnCours.path),
                  let taille = (attributs[.size] as? NSNumber)?.intValue, taille <= 262_144,
                  let donnees = try? Data(contentsOf: fichierEnCours),
                  let rapport = rapportGarde(donnees) else { return }
            let cle = (rapport["message"] as? String ?? "") + "|" + (rapport["pile"] as? String ?? "")
            let defauts = UserDefaults.standard
            let date = defauts.double(forKey: "humalis.erreur.minute")
            let compte = defauts.string(forKey: "humalis.erreur.cle") == cle && Date().timeIntervalSince1970 - date < 60 ? defauts.integer(forKey: "humalis.erreur.compte") : 0
            guard compte < 3 else { return }
${calculs}${envois}
            defauts.set(cle, forKey: "humalis.erreur.cle")
            defauts.set(compte + 1, forKey: "humalis.erreur.compte")
            defauts.set(Date().timeIntervalSince1970, forKey: "humalis.erreur.minute")
        }
    }
}
`;
}
