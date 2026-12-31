/**
 * La cible Apple des données sur l'appareil, des clés d'accès et de la double authentification.
 * Le portage fidèle de src/cibles/commun/donnees-comptes-web.ts : une vraie base SQLite (la bibliothèque
 * du système), chiffrée avec CryptoKit et une clé gardée au Keychain, la même file et la même
 * synchronisation, l'écran du code à six chiffres et les clés d'accès du système.
 */
import type { Application, Etat } from '../../ri/types.js';
import { avecClesDeLApi, avecEtapeDeLApi, sourceDeSession } from '../commun/donnees-comptes-web.js';
import { chaineSwift, cleJson, nomSwift } from './noms.js';
import type { Types } from './valeurs.js';

export const avecDonneesLocales = (application: Application): boolean => application.partages.some((p) => p.locale);
export const avecCompteSecurise = (application: Application): boolean => avecClesDeLApi(application) || avecEtapeDeLApi(application) || application.serveurs.some((s) => s.doubleAuthentification || s.connexionCleAcces || s.codeMotDePasse);
export const avecClesAcces = (application: Application): boolean => avecClesDeLApi(application) || application.serveurs.some((s) => s.connexionCleAcces);

/** Une fiche d'une donnée locale porte son identifiant, comme toute ligne de la base. */
export function identifierFichesLocales(application: Application, types: Types): void {
  for (const p of application.partages) if (p.locale && p.type.genre === 'liste') types.identifierFiche(p.type.de);
}

/** Le domaine des clés d'accès, tiré de l'adresse du serveur ; une adresse http:// n'en a pas. */
export function domaineDesCles(serveur: string | undefined): string | undefined {
  if (!serveur || !/^https:\/\//i.test(serveur)) return undefined;
  try {
    return new URL(serveur).hostname;
  } catch {
    return undefined;
  }
}

function reglagesLocale(application: Application, etat: Etat, cle: string): string {
  const locale = etat.locale!;
  const adresse = locale.synchronisee?.replace(/^\/+/, '');
  const lue = application.serveurs.flatMap((s) => s.routes).find((r) => r.adresse.replace(/^\/+/, '') === adresse);
  const champs = locale.champs.map((c) => chaineSwift(cleJson(c.nom)));
  return `.init(cle: ${chaineSwift(cle)}, nom: ${chaineSwift(nomSwift(etat.nom))}, chiffree: ${locale.chiffree}, champs: [${champs.join(', ')}], route: ${adresse !== undefined ? chaineSwift(lue?.chemin ?? `/api/${adresse}`) : 'nil'}, publique: ${lue?.droits.lire === 'tout_le_monde'})`;
}

/** Humalis/Locales.swift : les données locales de ce programme, reliées à leurs listes partagées. */
export function localesDuProgramme(application: Application, types: Types, cle: string): string {
  const locales = application.partages.filter((p) => p.locale && p.type.genre === 'liste');
  const lignes = locales.map((p) => {
    const nom = nomSwift(p.nom);
    const type = p.type.genre === 'liste' ? types.swift(p.type.de) : 'ValeurHumalis';
    return `    static let ${nom} = DonneeLocaleHumalis(
        reglages: ${reglagesLocale(application, p, cle)},
        lire: { ValeurHumalis(Partage.commun.${nom}).enListe },
        ecrire: { Partage.commun.${nom} = ValeurHumalis.liste($0).converti(sinon: Partage.commun.${nom}) },
        normaliser: { ValeurHumalis(ValeurHumalis.fiche($0).converti(sinon: ${type}())) }
    )`;
  });
  return `// Produit par Humalis : les données locales de ce programme, reliées à leurs listes partagées.
import Foundation

@MainActor enum LocalesHumalis {
${lignes.join('\n')}

    /** Au lancement de l'application : les bases s'ouvrent, et la synchronisation commence. */
    static func demarrerHumalis() {
        DonneeLocaleHumalis.demarrerToutes([${locales.map((p) => nomSwift(p.nom)).join(', ')}])
    }
}
`;
}

/** Ce que le LISEZMOI du projet dit de ces fonctions. */
export function lisezmoiDonneesComptes(application: Application, identifiant: string, equipe: string | undefined, domaine: string | undefined): string {
  const lignes: string[] = [];
  if (avecDonneesLocales(application)) lignes.push("- Les données locales sont dans une base SQLite du dossier de l'application (`Application Support/humalis/locales`), une par compte quand elles sont synchronisées. Avec `avec chiffree`, chaque contenu est chiffré en AES-256-GCM ; la clé reste au Keychain de cet appareil, et la base n'entre pas dans les sauvegardes.");
  if (avecClesAcces(application)) {
    lignes.push(domaine && equipe
      ? sourceDeSession(application)
        ? `- Les clés d'accès : le droit \`webcredentials:${domaine}\` est dans les droits de l'application. L'API doit accepter l'origine \`https://${domaine}\`, et servir en https \`/.well-known/apple-app-site-association\` avec \`{ "webcredentials": { "apps": ["${equipe}.${identifiant}"] } }\`.`
        : `- Les clés d'accès : le droit \`webcredentials:${domaine}\` est dans les droits de l'application. Réglez sur le serveur \`WEBAUTHN_ALLOWED_ORIGINS=https://${domaine}\` et \`WEBAUTHN_APPLE_APP=${equipe}.${identifiant}\` : il sert alors \`/.well-known/apple-app-site-association\`, qu'Apple doit pouvoir lire en https sur \`${domaine}\`.`
      : "- Les clés d'accès demandent une adresse de serveur en https (`--serveur https://…`) et une équipe (`--equipe`) : sans elles, le système refuse de les créer, et l'application le dit à la personne.");
  }
  return lignes.length ? `\n## Données et comptes\n\n${lignes.join('\n')}\n` : '';
}

/** Humalis/DonneesLocales.swift */
export const DONNEES_LOCALES_SWIFT = String.raw`// Produit par Humalis : une donnée locale, une vraie base sur l'appareil, et sa synchronisation.
import CryptoKit
import Foundation
import Network
import SQLite3
import Security
import SwiftUI

typealias ValeursFicheHumalis = [String: ValeurHumalis]

private let tailleDuLot = 100
private let attenteEcriture = 0.4
private let repriseMinimum = 2.0
private let repriseMaximum = 300.0
private let veilleSynchro = 60.0

struct FicheBaseHumalis: Sendable {
    let id: String
    let ordre: Int
    let valeurs: ValeursFicheHumalis
}

/** Une ligne de la file d'envoi : la dernière modification d'une fiche. */
struct LigneFileHumalis: Sendable {
    let id: String
    let operation: String
    let modifieLe: Double
    let supprime: Bool
    let creation: Bool
    let valeurs: ValeursFicheHumalis?
}

struct ContenuBaseHumalis: Sendable {
    let fiches: [FicheBaseHumalis]
    let file: [LigneFileHumalis]
    let curseur: Double
}

struct EcrituresBaseHumalis: Sendable {
    var fiches: [FicheBaseHumalis] = []
    var retirees: [String] = []
    var file: [LigneFileHumalis] = []
    var envoyees: [String] = []
    var curseur: Double?

    var estVide: Bool { fiches.isEmpty && retirees.isEmpty && file.isEmpty && envoyees.isEmpty && curseur == nil }
}

protocol BaseHumalis: Sendable {
    func lire() async throws -> ContenuBaseHumalis
    func appliquer(_ ecritures: EcrituresBaseHumalis) async throws
}

/** La version du contenu chiffré sur l'appareil : en tête de chaque contenu, et dans ses données associées. */
let VERSION_CONTENU_HUMALIS: UInt8 = 1

enum ErreurBaseHumalis: Error {
    case sqlite(String)
    case coffre(OSStatus)
    case illisible
}

/** La base : SQLite du système, chiffrée contenu par contenu si la donnée est « avec chiffree ». */
actor BaseSQLiteHumalis: BaseHumalis {
    private nonisolated(unsafe) let db: OpaquePointer
    private let cle: SymmetricKey?

    init(fichier: URL, cle: SymmetricKey?) throws {
        var ouverte: OpaquePointer?
        let code = sqlite3_open_v2(fichier.path, &ouverte, SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE | SQLITE_OPEN_FULLMUTEX, nil)
        guard code == SQLITE_OK, let ouverte else {
            if let ouverte { sqlite3_close(ouverte) }
            throw ErreurBaseHumalis.sqlite("ouverture : \(code)")
        }
        sqlite3_busy_timeout(ouverte, 5000)
        do {
            try BaseSQLiteHumalis.executer(ouverte, """
            PRAGMA journal_mode = WAL;
            PRAGMA synchronous = FULL;
            CREATE TABLE IF NOT EXISTS fiches (id TEXT PRIMARY KEY, ordre INTEGER NOT NULL, contenu BLOB NOT NULL) WITHOUT ROWID;
            CREATE TABLE IF NOT EXISTS file (id TEXT PRIMARY KEY, operation TEXT NOT NULL, modifieLe INTEGER NOT NULL, supprime INTEGER NOT NULL, creation INTEGER NOT NULL, contenu BLOB) WITHOUT ROWID;
            CREATE TABLE IF NOT EXISTS meta (seule INTEGER PRIMARY KEY CHECK (seule = 1), curseur INTEGER NOT NULL);
            """)
        } catch {
            sqlite3_close(ouverte)
            throw error
        }
        self.db = ouverte
        self.cle = cle
    }

    deinit { sqlite3_close(db) }

    private static func executer(_ db: OpaquePointer, _ sql: String) throws {
        guard sqlite3_exec(db, sql, nil, nil, nil) == SQLITE_OK else { throw ErreurBaseHumalis.sqlite(String(cString: sqlite3_errmsg(db))) }
    }

    private func preparer(_ sql: String) throws -> OpaquePointer {
        var requete: OpaquePointer?
        guard sqlite3_prepare_v2(db, sql, -1, &requete, nil) == SQLITE_OK, let requete else { throw ErreurBaseHumalis.sqlite(String(cString: sqlite3_errmsg(db))) }
        return requete
    }

    private func lier(_ requete: OpaquePointer, _ rang: Int32, _ texte: String) {
        sqlite3_bind_text(requete, rang, texte, -1, unsafeBitCast(-1, to: sqlite3_destructor_type.self))
    }

    private func lier(_ requete: OpaquePointer, _ rang: Int32, _ octets: Data?) {
        guard let octets else { sqlite3_bind_null(requete, rang); return }
        octets.withUnsafeBytes { _ = sqlite3_bind_blob(requete, rang, $0.baseAddress, Int32($0.count), unsafeBitCast(-1, to: sqlite3_destructor_type.self)) }
    }

    private func finir(_ requete: OpaquePointer) throws {
        defer { sqlite3_finalize(requete) }
        guard sqlite3_step(requete) == SQLITE_DONE else { throw ErreurBaseHumalis.sqlite(String(cString: sqlite3_errmsg(db))) }
    }

    private func octets(_ requete: OpaquePointer, _ colonne: Int32) -> Data? {
        guard let debut = sqlite3_column_blob(requete, colonne) else { return nil }
        return Data(bytes: debut, count: Int(sqlite3_column_bytes(requete, colonne)))
    }

    private func texte(_ requete: OpaquePointer, _ colonne: Int32) -> String {
        sqlite3_column_text(requete, colonne).map { String(cString: $0) } ?? ""
    }

    /**
     * AES-256-GCM : [version][nonce, chiffré, étiquette]. La version et l'identifiant de la fiche sont les données
     * associées : changer la version, ou déplacer le contenu vers une autre fiche, fait échouer l'ouverture.
     */
    private func sceller(_ id: String, _ valeurs: ValeursFicheHumalis) throws -> Data {
        let encodeur = JSONEncoder()
        encodeur.outputFormatting = .sortedKeys
        let clair = try encodeur.encode(valeurs)
        guard let cle else { return clair }
        guard let tout = try AES.GCM.seal(clair, using: cle, authenticating: Data([VERSION_CONTENU_HUMALIS]) + Data(id.utf8)).combined else { throw ErreurBaseHumalis.illisible }
        return Data([VERSION_CONTENU_HUMALIS]) + tout
    }

    /** Le contenu versionné ; sinon l'ancien contenu (sans version, l'identifiant seul en données associées), encore lu. */
    private func ouvrir(_ id: String, _ contenu: Data) throws -> ValeursFicheHumalis {
        var clair = contenu
        if let cle {
            let octets = Data(contenu)
            if octets.count > 1 + 12 + 16, octets.first == VERSION_CONTENU_HUMALIS,
               let ouvert = try? AES.GCM.open(AES.GCM.SealedBox(combined: octets.dropFirst()), using: cle, authenticating: Data([VERSION_CONTENU_HUMALIS]) + Data(id.utf8)) {
                clair = ouvert
            } else {
                // Un ancien contenu commence par son nonce, tiré au hasard : son premier octet peut valoir la version.
                clair = try AES.GCM.open(AES.GCM.SealedBox(combined: octets), using: cle, authenticating: Data(id.utf8))
            }
        }
        return try JSONDecoder().decode(ValeursFicheHumalis.self, from: clair)
    }

    func lire() throws -> ContenuBaseHumalis {
        var fiches: [FicheBaseHumalis] = []
        var file: [LigneFileHumalis] = []
        var curseur = 0.0
        let lesFiches = try preparer("SELECT id, ordre, contenu FROM fiches ORDER BY ordre")
        defer { sqlite3_finalize(lesFiches) }
        while sqlite3_step(lesFiches) == SQLITE_ROW {
            let id = texte(lesFiches, 0)
            guard let contenu = octets(lesFiches, 2) else { throw ErreurBaseHumalis.illisible }
            fiches.append(FicheBaseHumalis(id: id, ordre: Int(sqlite3_column_int64(lesFiches, 1)), valeurs: try ouvrir(id, contenu)))
        }
        let laFile = try preparer("SELECT id, operation, modifieLe, supprime, creation, contenu FROM file")
        defer { sqlite3_finalize(laFile) }
        while sqlite3_step(laFile) == SQLITE_ROW {
            let id = texte(laFile, 0)
            let contenu = octets(laFile, 5)
            file.append(LigneFileHumalis(id: id, operation: texte(laFile, 1), modifieLe: Double(sqlite3_column_int64(laFile, 2)), supprime: sqlite3_column_int(laFile, 3) != 0, creation: sqlite3_column_int(laFile, 4) != 0, valeurs: try contenu.map { try ouvrir(id, $0) }))
        }
        let leCurseur = try preparer("SELECT curseur FROM meta WHERE seule = 1")
        defer { sqlite3_finalize(leCurseur) }
        if sqlite3_step(leCurseur) == SQLITE_ROW { curseur = Double(sqlite3_column_int64(leCurseur, 0)) }
        return ContenuBaseHumalis(fiches: fiches, file: file, curseur: curseur)
    }

    func appliquer(_ e: EcrituresBaseHumalis) throws {
        // Chiffrer d'abord : la transaction reste courte.
        let fiches = try e.fiches.map { ($0, try sceller($0.id, $0.valeurs)) }
        let lignes = try e.file.map { l in (l, try l.valeurs.map { try sceller(l.id, $0) }) }
        try BaseSQLiteHumalis.executer(db, "BEGIN IMMEDIATE")
        do {
            for (fiche, contenu) in fiches {
                let r = try preparer("INSERT OR REPLACE INTO fiches (id, ordre, contenu) VALUES (?, ?, ?)")
                lier(r, 1, fiche.id)
                sqlite3_bind_int64(r, 2, Int64(fiche.ordre))
                lier(r, 3, contenu)
                try finir(r)
            }
            for id in e.retirees {
                let r = try preparer("DELETE FROM fiches WHERE id = ?")
                lier(r, 1, id)
                try finir(r)
            }
            for id in e.envoyees {
                let r = try preparer("DELETE FROM file WHERE id = ?")
                lier(r, 1, id)
                try finir(r)
            }
            for (ligne, contenu) in lignes {
                let r = try preparer("INSERT OR REPLACE INTO file (id, operation, modifieLe, supprime, creation, contenu) VALUES (?, ?, ?, ?, ?, ?)")
                lier(r, 1, ligne.id)
                lier(r, 2, ligne.operation)
                sqlite3_bind_int64(r, 3, Int64(ligne.modifieLe))
                sqlite3_bind_int(r, 4, ligne.supprime ? 1 : 0)
                sqlite3_bind_int(r, 5, ligne.creation ? 1 : 0)
                lier(r, 6, contenu)
                try finir(r)
            }
            if let curseur = e.curseur {
                let r = try preparer("INSERT OR REPLACE INTO meta (seule, curseur) VALUES (1, ?)")
                sqlite3_bind_int64(r, 1, Int64(curseur))
                try finir(r)
            }
            try BaseSQLiteHumalis.executer(db, "COMMIT")
        } catch {
            try? BaseSQLiteHumalis.executer(db, "ROLLBACK")
            throw error
        }
    }
}

/** Une base en mémoire : la vraie n'a pas pu s'ouvrir, la page marche quand même le temps de la visite. */
actor BaseEnMemoireHumalis: BaseHumalis {
    private var fiches: [String: FicheBaseHumalis] = [:]
    private var file: [String: LigneFileHumalis] = [:]
    private var curseur = 0.0

    func lire() -> ContenuBaseHumalis { ContenuBaseHumalis(fiches: fiches.values.sorted { $0.ordre < $1.ordre }, file: Array(file.values), curseur: curseur) }

    func appliquer(_ e: EcrituresBaseHumalis) {
        for f in e.fiches { fiches[f.id] = f }
        for id in e.retirees { fiches[id] = nil }
        for id in e.envoyees { file[id] = nil }
        for l in e.file { file[l.id] = l }
        if let c = e.curseur { curseur = c }
    }
}

/** La clé d'une base : dans le coffre du système, propre à cet appareil. */
private enum CleBaseHumalis {
    /** nil seulement si elle n'existe pas : un coffre fermé (appareil verrouillé) n'est pas une clé perdue. */
    static func lire(_ nom: String) throws -> Data? {
        let (statut, donnees) = Coffre.copier(nom)
        if statut == errSecItemNotFound { return nil }
        guard statut == errSecSuccess, let donnees else { throw ErreurBaseHumalis.coffre(statut) }
        return donnees
    }

    static func effacer(_ nom: String) { Coffre.effacer(nom) }

    static func creer(_ nom: String, _ donnees: Data) throws {
        var statut = Coffre.ajouter(nom, donnees)
        // La place d'une clé écrasée : la nouvelle s'y range.
        if statut == errSecDuplicateItem, try lire(nom) == nil { statut = Coffre.changer(nom, donnees) }
        guard statut == errSecSuccess else { throw ErreurBaseHumalis.coffre(statut) }
    }
}

private func ouvrirBaseHumalis(nom: String, chiffree: Bool) throws -> BaseSQLiteHumalis {
    guard let support = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first else { throw ErreurBaseHumalis.illisible }
    // Le nom du fichier ne dit rien du compte.
    let empreinte = SHA256.hash(data: Data(nom.utf8)).map { String(format: "%02x", $0) }.joined()
    var dossier = support.appendingPathComponent("humalis/locales/\(empreinte)", isDirectory: true)
    try FileManager.default.createDirectory(at: dossier, withIntermediateDirectories: true)
    var cle: SymmetricKey?
    if chiffree {
        let nomCle = nom + ":cle"
        if let octets = try CleBaseHumalis.lire(nomCle) {
            cle = SymmetricKey(data: octets)
        } else {
            // Sans sa clé, ce que la base contient est perdu pour toujours : elle repart vide.
            try? FileManager.default.removeItem(at: dossier)
            try FileManager.default.createDirectory(at: dossier, withIntermediateDirectories: true)
            let nouvelle = SymmetricKey(size: .bits256)
            try CleBaseHumalis.creer(nomCle, nouvelle.withUnsafeBytes { Data($0) })
            cle = nouvelle
        }
        // La clé ne quitte pas cet appareil : une sauvegarde de la base ne pourrait jamais être relue.
        var reglages = URLResourceValues()
        reglages.isExcludedFromBackup = true
        try? dossier.setResourceValues(reglages)
    }
    return try BaseSQLiteHumalis(fichier: dossier.appendingPathComponent("base.sqlite"), cle: cle)
}

/** « supprimer mon compte » : la base d'un compte quitte l'appareil, avec sa clé du coffre. */
private func effacerBaseHumalis(nom: String) {
    guard let support = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first else { return }
    let empreinte = SHA256.hash(data: Data(nom.utf8)).map { String(format: "%02x", $0) }.joined()
    try? FileManager.default.removeItem(at: support.appendingPathComponent("humalis/locales/\(empreinte)", isDirectory: true))
    CleBaseHumalis.effacer(nom + ":cle")
}

/**
 * Le cœur : la liste affichée d'un côté, la base de l'autre. La liste reste la vérité de la page : chaque
 * changement y est comparé à ce que la base connaît, et devient une écriture, puis une ligne de la file d'envoi.
 */
@MainActor final class CoeurLocalHumalis {
    private let champs: [String]
    private let route: String?
    private let lire: @MainActor () -> [ValeurHumalis]
    private let ecrire: @MainActor ([ValeurHumalis]) -> Void
    private let normaliser: @MainActor (ValeursFicheHumalis) -> ValeurHumalis
    var planifier: (@MainActor () -> Void)?
    var signaler: (@MainActor (String) -> Void)?

    private var base: (any BaseHumalis)?
    private var pret = false
    /** Change à chaque compte quitté et à chaque base ouverte : une réponse du réseau pour un autre compte n'est pas appliquée. */
    private var generation = 0
    private var connus: [String: Data] = [:]
    private var objets: [String: ValeurHumalis] = [:]
    private var ordres: [String: Int] = [:]
    private var file: [String: LigneFileHumalis] = [:]
    private var curseur = 0.0
    private var prochain = 1
    private var enVol = Set<String>()
    private var suite: Task<Void, Never>?
    private var enCours: Task<Bool, Error>?
    private var encoreUneFois = false
    private var observationPrevue = false
    private var enEcriture = false
    private let encodeur: JSONEncoder = {
        let e = JSONEncoder()
        e.outputFormatting = .sortedKeys
        return e
    }()

    init(champs: [String], route: String?, lire: @escaping @MainActor () -> [ValeurHumalis], ecrire: @escaping @MainActor ([ValeurHumalis]) -> Void, normaliser: @escaping @MainActor (ValeursFicheHumalis) -> ValeurHumalis) {
        self.champs = champs
        self.route = route
        self.lire = lire
        self.ecrire = ecrire
        self.normaliser = normaliser
    }

    @discardableResult private func enOrdre(_ travail: @escaping @MainActor () async throws -> Void) -> Task<Void, Error> {
        let avant = suite
        let tache = Task<Void, Error> { @MainActor in
            await avant?.value
            try await travail()
        }
        suite = Task { _ = try? await tache.value }
        return tache
    }

    private func identifiant(_ fiche: ValeurHumalis) -> String? {
        if case .texte(let id) = fiche["id"], !id.isEmpty { return id }
        return nil
    }

    private func estFiche(_ valeur: ValeurHumalis) -> Bool {
        if case .fiche = valeur { return true }
        return false
    }

    private func valeursDe(_ fiche: ValeurHumalis) -> ValeursFicheHumalis {
        var valeurs: ValeursFicheHumalis = [:]
        for champ in champs { valeurs[champ] = fiche[champ] }
        return valeurs
    }

    private func texteDe(_ valeurs: ValeursFicheHumalis) -> Data { (try? encodeur.encode(valeurs)) ?? Data() }

    /** La forme que la page garde : ce que le serveur renvoie peut être moins précis que les champs déclarés. */
    private func propres(_ brutes: ValeursFicheHumalis) -> ValeursFicheHumalis { valeursDe(normaliser(brutes)) }

    private func publier() {
        let liste = ordres.sorted { $0.value < $1.value }.compactMap { objets[$0.key] }
        ecrireListe(liste)
    }

    private func ecrireListe(_ liste: [ValeurHumalis]) {
        enEcriture = true
        ecrire(liste)
        enEcriture = false
    }

    private func adopter(_ id: String, _ brutes: ValeursFicheHumalis, _ ecritures: inout EcrituresBaseHumalis) -> Bool {
        let valeurs = propres(brutes)
        let texte = texteDe(valeurs)
        if connus[id] == texte { return false }
        connus[id] = texte
        var fiche = valeurs
        fiche["id"] = .texte(id)
        objets[id] = .fiche(fiche)
        if ordres[id] == nil {
            ordres[id] = prochain
            prochain += 1
        }
        ecritures.fiches.append(FicheBaseHumalis(id: id, ordre: ordres[id]!, valeurs: valeurs))
        return true
    }

    private func oublier(_ id: String, _ ecritures: inout EcrituresBaseHumalis) -> Bool {
        guard connus[id] != nil else { return false }
        connus[id] = nil
        objets[id] = nil
        ordres[id] = nil
        ecritures.retirees.append(id)
        return true
    }

    /** Appelée à chaque changement de la liste ; plusieurs changements d'affilée sont comparés une seule fois. */
    func marquer() {
        guard !enEcriture, !observationPrevue else { return }
        observationPrevue = true
        Task { @MainActor [self] in rattraper() }
    }

    /** Ce qui vient de changer dans la page passe avant ce qu'apporte le réseau. */
    private func rattraper() {
        guard observationPrevue else { return }
        observationPrevue = false
        observer(lire())
    }

    private func nouvelleOperation() -> String { UUID().uuidString.replacingOccurrences(of: "-", with: "").lowercased() }

    /** Compare la liste à la base : ce qui a changé part dans la base et dans la file. */
    private func observer(_ liste: [ValeurHumalis]) {
        guard pret, let cible = base else { return }
        var vus = Set<String>()
        var completee = false
        let sortie: [ValeurHumalis] = liste.map { fiche in
            guard estFiche(fiche) else { return fiche }
            if let id = identifiant(fiche), !vus.contains(id) {
                vus.insert(id)
                return fiche
            }
            completee = true
            let id = UUID().uuidString.lowercased()
            vus.insert(id)
            var complete = fiche
            complete["id"] = .texte(id)
            return complete
        }
        var ecritures = EcrituresBaseHumalis()
        let moment = (Date().timeIntervalSince1970 * 1000).rounded()
        for fiche in sortie {
            guard estFiche(fiche), let id = identifiant(fiche) else { continue }
            let valeurs = valeursDe(fiche)
            let texte = texteDe(valeurs)
            let connu = connus[id]
            let nouvelle = connu == nil
            if connu != texte {
                if nouvelle {
                    ordres[id] = prochain
                    prochain += 1
                }
                connus[id] = texte
                objets[id] = fiche
                ecritures.fiches.append(FicheBaseHumalis(id: id, ordre: ordres[id]!, valeurs: valeurs))
                if route != nil {
                    let entree = LigneFileHumalis(id: id, operation: nouvelleOperation(), modifieLe: moment, supprime: false, creation: nouvelle || file[id]?.creation == true, valeurs: valeurs)
                    file[id] = entree
                    ecritures.file.append(entree)
                }
            } else {
                objets[id] = fiche
            }
        }
        for id in Array(connus.keys) where !vus.contains(id) {
            _ = oublier(id, &ecritures)
            guard route != nil else { continue }
            // Créée et supprimée sans avoir jamais quitté l'appareil : le serveur n'a pas à le savoir.
            if file[id]?.creation == true && !enVol.contains(id) {
                file[id] = nil
                ecritures.envoyees.append(id)
            } else {
                let entree = LigneFileHumalis(id: id, operation: nouvelleOperation(), modifieLe: moment, supprime: true, creation: false, valeurs: nil)
                file[id] = entree
                ecritures.file.append(entree)
            }
        }
        if completee { ecrireListe(sortie) }
        if !ecritures.estVide {
            let aEcrire = ecritures
            enOrdre { try await cible.appliquer(aEcrire) }
            if route != nil { planifier?() }
        }
    }

    /**
     * Le compte change : ce que la page vient d'écrire reste au compte quitté, ses fiches quittent l'écran tout de suite,
     * et plus rien n'est lu ni envoyé tant que la base suivante n'est pas ouverte.
     */
    func suspendre() {
        rattraper()
        pret = false
        generation += 1
        connus = [:]
        objets = [:]
        ordres = [:]
        file = [:]
        ecrireListe([])
    }

    /** Ouvre la base d'un compte et publie ce qu'elle contient. */
    func ouvrir(_ nouvelle: any BaseHumalis) async throws {
        rattraper()
        let depart = generation
        try await enOrdre { [self] in
            // Le compte a encore changé pendant l'attente : cette base n'est plus celle qu'on montre.
            guard depart == generation else { return }
            let etaitPret = pret
            pret = false
            generation += 1
            base = nouvelle
            guard try await charger() else { return }
            // Ce qui a été écrit avant l'ouverture de la toute première base n'est pas perdu.
            let enAttente = etaitPret ? [] : lire().filter { estFiche($0) && identifiant($0) == nil }
            pret = true
            if enAttente.isEmpty {
                publier()
            } else {
                ecrireListe(ordres.sorted { $0.value < $1.value }.compactMap { objets[$0.key] } + enAttente)
                observer(lire())
            }
        }.value
    }

    /** Faux si le compte a changé pendant la lecture : rien n'est retenu. */
    private func charger() async throws -> Bool {
        guard let base else { return false }
        let depart = generation
        let lu = try await base.lire()
        guard depart == generation else { return false }
        connus = [:]
        objets = [:]
        ordres = [:]
        file = Dictionary(lu.file.map { ($0.id, $0) }, uniquingKeysWith: { $1 })
        curseur = lu.curseur
        prochain = 1
        for fiche in lu.fiches {
            let valeurs = propres(fiche.valeurs)
            connus[fiche.id] = texteDe(valeurs)
            var complete = valeurs
            complete["id"] = .texte(fiche.id)
            objets[fiche.id] = .fiche(complete)
            ordres[fiche.id] = fiche.ordre
            prochain = max(prochain, fiche.ordre + 1)
        }
        return true
    }

    /** Vrai si l'envoi est fini et que recevoir a un sens. */
    private func envoyer(_ route: String, _ depart: Int) async throws -> Bool {
        var taille = tailleDuLot
        while !file.isEmpty {
            let lot = file.values.sorted { ($0.modifieLe, $0.id) < ($1.modifieLe, $1.id) }.prefix(taille)
            let ids = lot.map(\.id)
            enVol.formUnion(ids)
            let envois: [ValeurHumalis] = lot.map { l in
                var envoi: [String: ValeurHumalis] = ["operation": .texte(l.operation), "id": .texte(l.id), "modifieLe": .nombre(l.modifieLe)]
                if l.supprime { envoi["supprime"] = .booleen(true) } else { envoi["valeurs"] = .fiche(l.valeurs ?? [:]) }
                return .fiche(envoi)
            }
            let reponse: (statut: Int, corps: ValeurHumalis)
            do {
                reponse = try await Serveur.commun.brut(route + "/synchro", methode: "POST", envoi: ["heure": .nombre((Date().timeIntervalSince1970 * 1000).rounded()), "envois": .liste(envois)])
            } catch {
                rattraper()
                enVol.subtract(ids)
                throw error
            }
            rattraper()
            enVol.subtract(ids)
            guard depart == generation else { return false }
            if reponse.statut == 401 || reponse.statut == 403 { return false }
            if reponse.statut == 413 {
                // Trop lourd : on coupe le lot en deux. Une fiche seule trop lourde ne bloque pas les suivantes.
                if lot.count > 1 {
                    taille = (lot.count + 1) / 2
                    continue
                }
                guard let seule = lot.first else { break }
                var ecritures = EcrituresBaseHumalis()
                file[seule.id] = nil
                ecritures.envoyees.append(seule.id)
                let retiree = seule.creation && oublier(seule.id, &ecritures)
                let cible = base
                let aEcrire = ecritures
                try await enOrdre { try await cible?.appliquer(aEcrire) }.value
                guard depart == generation else { return false }
                if retiree { publier() }
                signaler?("Cette fiche est trop lourde pour être envoyée au serveur.")
                continue
            }
            guard (200..<300).contains(reponse.statut) else { throw ErreurHumalis.refus("envoi refusé (\(reponse.statut))") }
            var ecritures = EcrituresBaseHumalis()
            var change = false
            var avance = false
            for resultat in reponse.corps["resultats"].enListe {
                let id = resultat["id"].enTexte
                let encoreLaMeme = file[id]?.operation == resultat["operation"].enTexte
                if encoreLaMeme {
                    file[id] = nil
                    ecritures.envoyees.append(id)
                    avance = true
                }
                // Le serveur a gardé autre chose : sa version remplace la nôtre, sauf si l'on a déjà rechangé cette fiche.
                if resultat["etat"].enTexte != "applique" && encoreLaMeme {
                    if case .fiche(let actuelle) = resultat["actuelle"] { change = adopter(id, actuelle, &ecritures) || change }
                    else { change = oublier(id, &ecritures) || change }
                    if resultat["etat"].enTexte == "refuse" {
                        let raison = resultat["raison"].enTexte
                        signaler?(raison.isEmpty ? "Le serveur a refusé une modification." : raison)
                    }
                }
            }
            let cible = base
            let aEcrire = ecritures
            try await enOrdre { try await cible?.appliquer(aEcrire) }.value
            guard depart == generation else { return false }
            if change { publier() }
            // Un serveur qui ne répond rien sur un lot : on ne boucle pas.
            if !avance { break }
        }
        return true
    }

    private func recevoir(_ route: String, _ depart: Int) async throws {
        while true {
            let reponse = try await Serveur.commun.brut(route + "/synchro", methode: "GET", filtres: [("depuis", String(Int64(curseur)))])
            rattraper()
            guard depart == generation else { return }
            if reponse.statut == 401 || reponse.statut == 403 { return }
            guard (200..<300).contains(reponse.statut) else { throw ErreurHumalis.refus("lecture refusée (\(reponse.statut))") }
            var ecritures = EcrituresBaseHumalis()
            var change = false
            if reponse.corps["reinitialiser"].enBooleen {
                // Absent trop longtemps : seul ce qui attend encore d'être envoyé reste.
                for id in Array(connus.keys) where file[id] == nil { change = oublier(id, &ecritures) || change }
            }
            for changement in reponse.corps["changements"].enListe {
                let id = changement["id"].enTexte
                // Une modification locale attend son tour : elle partira, et le serveur tranchera.
                if file[id] != nil { continue }
                if changement["supprime"].enBooleen { change = oublier(id, &ecritures) || change }
                else if case .fiche(let valeurs) = changement["valeurs"] { change = adopter(id, valeurs, &ecritures) || change }
            }
            curseur = reponse.corps["curseur"].enNombre
            ecritures.curseur = curseur
            let cible = base
            let aEcrire = ecritures
            try await enOrdre { try await cible?.appliquer(aEcrire) }.value
            guard depart == generation else { return }
            if change { publier() }
            if !reponse.corps["encore"].enBooleen { return }
        }
    }

    /** Envoie ce qui attend, puis reçoit ce qui a changé. Une seule à la fois. */
    @discardableResult func synchroniser() async throws -> Bool {
        guard let route, pret else { return false }
        if let enCours {
            encoreUneFois = true
            return try await enCours.value
        }
        let tache = Task<Bool, Error> { @MainActor [self] in
            defer { enCours = nil }
            repeat {
                encoreUneFois = false
                // Un compte quitté dont la base suivante s'ouvre encore : son ouverture relancera l'échange.
                guard pret else { break }
                let depart = generation
                rattraper()
                await suite?.value
                guard depart == generation else { continue }
                if try await envoyer(route, depart) { try await recevoir(route, depart) }
            } while encoreUneFois
            return true
        }
        enCours = tache
        return try await tache.value
    }
}

/** Le réseau de l'appareil : son retour relance les synchronisations. */
@MainActor final class ReseauHumalis {
    static let commun = ReseauHumalis()
    private(set) var enLigne = true
    private var quandDeRetour: [@MainActor () -> Void] = []
    private let moniteur = NWPathMonitor()
    private var demarre = false

    func suivre(_ action: @escaping @MainActor () -> Void) {
        quandDeRetour.append(action)
        guard !demarre else { return }
        demarre = true
        moniteur.pathUpdateHandler = { [weak self] chemin in
            let enLigne = chemin.status == .satisfied
            Task { @MainActor in self?.changer(enLigne) }
        }
        moniteur.start(queue: DispatchQueue(label: "humalis.reseau"))
    }

    private func changer(_ nouveau: Bool) {
        enLigne = nouveau
        if nouveau { for action in quandDeRetour { action() } }
    }
}

/** Une donnée locale dans l'application. Une base par compte : ce qui attend d'être envoyé reste au compte qui l'a écrit. */
@MainActor final class DonneeLocaleHumalis {
    struct Reglages {
        let cle: String
        let nom: String
        let chiffree: Bool
        let champs: [String]
        let route: String?
        let publique: Bool
    }

    private enum Compte: Equatable {
        case inconnu
        case ouvert(String?)
    }

    private let reglages: Reglages
    private let coeur: CoeurLocalHumalis
    private var minuteur: Task<Void, Never>?
    private var veille: Task<Void, Never>?
    private var reprise = repriseMinimum
    private var compteOuvert = Compte.inconnu
    private var ouverture: Task<Void, Never>?
    private var misEnGarde = false
    private var auPremierPlan = true

    init(reglages: Reglages, lire: @escaping @MainActor () -> [ValeurHumalis], ecrire: @escaping @MainActor ([ValeurHumalis]) -> Void, normaliser: @escaping @MainActor (ValeursFicheHumalis) -> ValeurHumalis) {
        self.reglages = reglages
        coeur = CoeurLocalHumalis(champs: reglages.champs, route: reglages.route, lire: lire, ecrire: ecrire, normaliser: normaliser)
        coeur.planifier = { [weak self] in self?.planifier(attenteEcriture) }
        coeur.signaler = { Messages.commun.afficher($0, .erreur) }
    }

    /** Depuis la liste partagée : elle vient de changer. */
    func marquer() { coeur.marquer() }

    /** Le minuteur ne fait qu'attendre : la synchronisation qu'il lance n'est pas annulée avec lui. */
    private func planifier(_ delai: Double) {
        minuteur?.cancel()
        minuteur = Task { @MainActor [self] in
            try? await Task.sleep(for: .seconds(delai))
            if Task.isCancelled { return }
            Task { @MainActor in await lancer() }
        }
    }

    private func lancer() async {
        guard reglages.route != nil, ReseauHumalis.commun.enLigne else { return }
        // Sans session, une route réservée n'a rien à dire : on attend la connexion.
        if compteOuvert == .ouvert(nil) && !reglages.publique { return }
        await Session.commun.relireSiHorsLigne()
        do {
            try await coeur.synchroniser()
            reprise = repriseMinimum
        } catch {
            // Pas de réseau, serveur en panne : on recommence de plus en plus lentement, sans rien dire.
            planifier(reprise)
            reprise = min(reprise * 2, repriseMaximum)
        }
    }

    private func ouvrirCompte(_ compte: String?) async {
        let nom = reglages.cle + ":locale:" + reglages.nom + ":" + (compte ?? "visiteur") + (reglages.chiffree ? ":chiffree" : "")
        let chiffree = reglages.chiffree
        var base: any BaseHumalis
        do {
            base = try await Task.detached { try ouvrirBaseHumalis(nom: nom, chiffree: chiffree) }.value
            try await coeur.ouvrir(base)
        } catch {
            if !misEnGarde { Messages.commun.afficher("Cet appareil ne garde pas les données : elles seront perdues à la fermeture de l'application.", .avertissement) }
            misEnGarde = true
            base = BaseEnMemoireHumalis()
            try? await coeur.ouvrir(base)
        }
        planifier(0)
    }

    /** Appelée quand on connaît le compte (nil : personne) ; sans route, une seule base pour l'appareil. */
    func changerCompte(_ compte: String?) {
        let voulu = Compte.ouvert(reglages.route != nil ? compte : "appareil")
        guard voulu != compteOuvert else { return }
        if compteOuvert != .inconnu { coeur.suspendre() }
        compteOuvert = voulu
        guard case .ouvert(let nom) = voulu else { return }
        let avant = ouverture
        ouverture = Task { @MainActor [self] in
            await avant?.value
            // Un autre compte est arrivé entre-temps : seul le dernier s'ouvre.
            guard compteOuvert == voulu else { return }
            await ouvrirCompte(nom)
        }
    }

    /** « supprimer mon compte » : la page repasse à la base du visiteur, puis celle du compte quitte l'appareil. */
    func oublierCompte(_ compte: String) async {
        guard reglages.route != nil else { return }
        changerCompte(nil)
        await ouverture?.value
        effacerBaseHumalis(nom: reglages.cle + ":locale:" + reglages.nom + ":" + compte + (reglages.chiffree ? ":chiffree" : ""))
    }

    private func demarrer() {
        guard reglages.route != nil, veille == nil else { return }
        ReseauHumalis.commun.suivre { [weak self] in self?.planifier(0) }
        #if !HUMALIS_SANS_FENETRE
        #if os(macOS)
        let actif = NSApplication.didBecomeActiveNotification, inactif = NSApplication.didResignActiveNotification
        #else
        let actif = UIApplication.didBecomeActiveNotification, inactif = UIApplication.didEnterBackgroundNotification
        #endif
        NotificationCenter.default.addObserver(forName: actif, object: nil, queue: .main) { [weak self] _ in
            Task { @MainActor in
                self?.auPremierPlan = true
                self?.planifier(0)
            }
        }
        NotificationCenter.default.addObserver(forName: inactif, object: nil, queue: .main) { [weak self] _ in
            Task { @MainActor in self?.auPremierPlan = false }
        }
        #endif
        veille = Task { @MainActor [weak self] in
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(veilleSynchro))
                guard let moi = self else { return }
                if moi.auPremierPlan { await moi.lancer() }
            }
        }
    }

    /** Le compte est suivi tant que l'application vit : connexion, déconnexion, session finie. */
    static func demarrerToutes(_ donnees: [DonneeLocaleHumalis]) {
        for donnee in donnees { donnee.demarrer() }
        suivreLeCompte(donnees)
        Session.commun.quandCompteSupprime.append { compte in
            for donnee in donnees { await donnee.oublierCompte(compte) }
        }
        Task { @MainActor in await Session.commun.attendre() }
    }

    private static func suivreLeCompte(_ donnees: [DonneeLocaleHumalis]) {
        let compte = withObservationTracking({ Session.commun.compteGarde }, onChange: {
            Task { @MainActor in suivreLeCompte(donnees) }
        })
        for donnee in donnees { donnee.changerCompte(compte) }
    }
}
`;

/** Humalis/CompteSecurise.swift */
export const COMPTE_SECURISE_SWIFT = String.raw`// Produit par Humalis : l'écran du code à six chiffres et les clés d'accès du système.
import SwiftUI
#if !HUMALIS_SANS_FENETRE
import AuthenticationServices
import CoreImage.CIFilterBuiltins
import LocalAuthentication
#endif

private let sansReseauCompte = "Le serveur n'a pas répondu. Réessayez dans un instant."

private func enOctetsHumalis(_ texte: String) -> Data? {
    var base = texte.replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
    base += String(repeating: "=", count: (4 - base.count % 4) % 4)
    return Data(base64Encoded: base)
}

private func enTexteHumalis(_ octets: Data) -> String {
    octets.base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
}

private func raisonDuServeur(_ reponse: (statut: Int, corps: ValeurHumalis), sinon: String) -> String {
    if reponse.statut == 429 { return "Trop de tentatives. Réessayez dans quelques minutes." }
    let dite = (Configuration.erreurDeLApi ?? "erreur").split(separator: ".").reduce(reponse.corps) { $0[String($1)] }
    if case .texte(let raison) = dite, !raison.isEmpty { return raison.prefix(1).uppercased() + raison.dropFirst() + (raison.hasSuffix(".") ? "" : ".") }
    return sinon
}

/** Aucune clé de cet appareil n'a signé : annulée, perdue, ou née à une autre adresse. Un code de secours peut la remplacer. */
private struct CleIndisponibleHumalis: Error { let raison: String }

private let preuveRefusee = "Vous n'avez pas confirmé : rien n'a été fait."

/** Une réponse signée, en hexadécimal : en base64url, elle contient parfois « -- », qu'un pare-feu prend pour du SQL. */
private func enHexaHumalis(_ valeur: ValeurHumalis) -> ValeurHumalis {
    .texte((try? JSONEncoder().encode(valeur))?.map { String(format: "%02x", $0) }.joined() ?? "")
}

@MainActor enum CompteSecuriseHumalis {
    /** Au lancement de l'application : le compte qui a le code passe par l'écran du code. */
    static func brancher() {
        Session.commun.quandCodeDemande = { await demanderCode($0) }
        #if !HUMALIS_SANS_FENETRE
        // « code avant de changer le mot de passe » : le code vient de partir, la fenêtre reste tant qu'il est refusé.
        Session.commun.quandCodeMotDePasse = { indice, action in
            await demanderCodeEnvoye("Changer le mot de passe", MoyenHumalis.Genre.email.phrase(indice), valider: "Changer", action)
        }
        // Sans son explication dans les réglages de l'application, iOS ferme celle qui demande Face ID.
        if Bundle.main.object(forInfoDictionaryKey: "NSFaceIDUsageDescription") != nil {
            Session.commun.confirmerLaPersonne = { (try? await LAContext().evaluatePolicy(.deviceOwnerAuthentication, localizedReason: "Votre session a expiré. Confirmez que c’est bien vous.")) ?? false }
        }
        #endif
        // Une API existante : avant une action sensible, elle demande une preuve récente.
        if Configuration.erreurDeLApi != nil { PreuveRecenteHumalis.commun.demander = { try await prouver() } }
    }

    /** Une action des pages : refusée, le message s'affiche ; vrai si elle a réussi. */
    /** « signer … avec cle d'acces », hors de « essayer » : un refus est dit, et rien n'est rendu. */
    static func signerDefiOuDire(_ options: ValeurHumalis) async -> ValeurHumalis? {
        do {
            return try await signerDefi(options)
        } catch {
            Messages.commun.afficher(raisonDe(error) == pasDeReponse ? sansReseauCompte : raisonDe(error), .erreur)
            return nil
        }
    }

    static func sinonDire(_ action: @MainActor () async throws -> Bool) async -> Bool {
        do {
            return try await action()
        } catch {
            Messages.commun.afficher(raisonDe(error) == pasDeReponse ? sansReseauCompte : raisonDe(error), .erreur)
            return false
        }
    }

    private static func appeler(_ chemin: String, _ corps: [String: ValeurHumalis] = [:], methode: String = "POST") async throws -> (statut: Int, corps: ValeurHumalis) {
        do {
            return try await Serveur.commun.brut(chemin, methode: methode, envoi: methode == "GET" ? nil : corps)
        } catch {
            throw ErreurHumalis.refus(sansReseauCompte)
        }
    }

    #if HUMALIS_SANS_FENETRE
    static func demanderCode(_ etape: ValeurHumalis) async -> Bool { false }
    static func activer() async throws -> Bool { throw ErreurHumalis.refus("Cet appareil ne gère pas la double authentification.") }
    static func ajouterCle() async throws -> Bool { throw ErreurHumalis.refus("Cet appareil ne gère pas les clés d'accès.") }
    static func seConnecterParCle() async throws -> Bool { throw ErreurHumalis.refus("Cet appareil ne gère pas les clés d'accès.") }
    static func prouver() async throws { throw ErreurHumalis.refus("Cet appareil ne gère pas les clés d'accès.") }
    static func signerDefi(_ options: ValeurHumalis) async throws -> ValeurHumalis { throw ErreurHumalis.refus("Cet appareil ne gère pas les clés d'accès.") }
    #else

    /** Après un mot de passe juste, quand le compte a le code : vrai si la session est ouverte. */
    static func demanderCode(_ etape: ValeurHumalis) async -> Bool {
        let lus = MoyenHumalis.lire(etape["moyens"])
        let moyens = lus.isEmpty ? [MoyenHumalis(genre: .application, actif: true, indice: "")] : lus
        return await demanderDansFenetre(sinon: false) { fin in EcranCodeHumalis(jeton: etape["jeton"].enTexte, moyens: moyens, jours: Int(etape["confiance"].enNombre), fin: fin) }
    }

    /** Le code part : avec le jeton de la connexion, ou une fois connecté pour confirmer un réglage. Rend la raison d'un refus. */
    fileprivate static func envoyerCode(_ moyen: MoyenHumalis.Genre, jeton: String? = nil) async -> String? {
        do {
            var corps: [String: ValeurHumalis] = ["moyen": .texte(moyen.rawValue)]
            if let jeton { corps["jeton"] = .texte(jeton) }
            let reponse = try await appeler("/auth/double/envoyer", corps)
            return (200..<300).contains(reponse.statut) ? nil : raisonDuServeur(reponse, sinon: "Le code n’a pas pu partir.")
        } catch {
            return sansReseauCompte
        }
    }

    fileprivate static func verifierCode(_ jeton: String, _ code: String, moyen: MoyenHumalis.Genre?, confiance: Bool) async -> String? {
        do {
            var corps: [String: ValeurHumalis] = ["jeton": .texte(jeton), "code": .texte(code)]
            if let moyen { corps["moyen"] = .texte(moyen.rawValue) }
            if confiance { corps["confiance"] = .booleen(true); corps["nomAppareil"] = .texte(nomAppareil) }
            let reponse = try await appeler("/auth/double/verifier", corps)
            guard (200..<300).contains(reponse.statut) else { return raisonDuServeur(reponse, sinon: "Ce code est incorrect.") }
            await Session.commun.ouvrirSession(reponse.corps)
            return nil
        } catch {
            return sansReseauCompte
        }
    }

    private static func motDePasse(_ titre: String) async -> String? {
        await demanderDansFenetre(sinon: nil) { fin in EcranMotDePasseHumalis(titre: titre, fin: fin) }
    }

    /** « activer double authentification » : le QR et la clé si elle est éteinte, ses réglages si elle est active. */
    static func activer() async throws -> Bool {
        let etat = try await appeler("/auth/double", methode: "GET")
        if etat.statut == 401 { throw ErreurHumalis.refus("Connectez-vous pour continuer.") }
        if absente(etat) { throw ErreurHumalis.refus("Cette API ne propose pas la double authentification.") }
        guard (200..<300).contains(etat.statut) else { throw ErreurHumalis.refus(raisonDuServeur(etat, sinon: sansReseauCompte)) }
        // Plusieurs moyens sur ce serveur : la personne choisit.
        if MoyenHumalis.lire(etat.corps["moyens"]).contains(where: { $0.genre != .application }) {
            return await demanderDansFenetre(sinon: false) { fin in EcranMoyensHumalis(premier: etat.corps, fin: fin) }
        }
        if etat.corps["actif"].enBooleen {
            let restants = Int(etat.corps["codesRestants"].enNombre)
            return await demanderDansFenetre(sinon: false) { fin in EcranGestionDoubleHumalis(codesRestants: restants, fin: fin) }
        }
        return try await activerApplication(motDePasseRequis: etat.corps["motDePasseRequis"].enBooleen)
    }

    /** L'état des moyens, relu après chaque réglage. */
    fileprivate static func etatDesMoyens() async -> ValeurHumalis? {
        guard let etat = try? await appeler("/auth/double", methode: "GET"), (200..<300).contains(etat.statut) else { return nil }
        return etat.corps
    }

    /** Un moyen de plus : le mot de passe, puis le code reçu. Rend les codes de secours de la première protection. */
    fileprivate static func ajouterMoyen(_ moyen: MoyenHumalis.Genre, numero: String?, motDePasseRequis: Bool) async -> (codes: [String]?, raison: String?) {
        var corps: [String: ValeurHumalis] = ["moyen": .texte(moyen.rawValue)]
        if let numero { corps["numero"] = .texte(numero) }
        if motDePasseRequis {
            guard let saisi = await motDePasse("Confirmez votre mot de passe") else { return (nil, nil) }
            corps["motDePasse"] = .texte(saisi)
        }
        do {
            let reponse = try await appeler("/auth/double/moyen", corps)
            guard (200..<300).contains(reponse.statut) else { return (nil, raisonDuServeur(reponse, sinon: "Le code n’a pas pu partir.")) }
            let indice = reponse.corps["indice"].enTexte
            let fini = await demanderCodeEnvoye(moyen.nom, moyen.phrase(indice), valider: "Activer") { code in
                try await appeler("/auth/double/moyen/confirmer", ["moyen": .texte(moyen.rawValue), "code": .texte(code)])
            }
            guard let fini else { return (nil, nil) }
            if case .liste(let codes) = fini["codesSecours"] { return (codes.map(\.enTexte), nil) }
            return (nil, nil)
        } catch {
            return (nil, sansReseauCompte)
        }
    }

    /** Un réglage confirmé par une deuxième étape : l'application si elle est active, sinon un code envoyé. */
    fileprivate static func confirmer(_ titre: String, moyens: [MoyenHumalis], _ action: @escaping @MainActor (String, String) async throws -> (statut: Int, corps: ValeurHumalis)) async -> (corps: ValeurHumalis?, raison: String?) {
        guard let par = moyens.first(where: { $0.actif && $0.genre == .application }) ?? moyens.first(where: \.actif) else { return (nil, nil) }
        if par.genre != .application, let raison = await envoyerCode(par.genre) { return (nil, raison) }
        return (await demanderCodeEnvoye(titre, par.genre.phrase(par.indice) + " Un code de secours convient aussi.", valider: "Confirmer") { try await action($0, par.genre.rawValue) }, nil)
    }
    fileprivate static func retirerMoyen(_ moyen: MoyenHumalis, parmi moyens: [MoyenHumalis]) async -> String? {
        await confirmer("Désactiver : " + moyen.genre.nom, moyens: moyens) { code, par in
            try await appeler("/auth/double/moyen/retirer", ["moyen": .texte(moyen.genre.rawValue), "code": .texte(code), "par": .texte(par)])
        }.raison
    }
    fileprivate static func nouveauxCodes(parmi moyens: [MoyenHumalis]) async -> (codes: [String]?, raison: String?) {
        let fini = await confirmer("Nouveaux codes de secours", moyens: moyens) { code, par in
            try await appeler("/auth/double/codes", ["code": .texte(code), "moyen": .texte(par)])
        }
        guard case .liste(let codes)? = fini.corps?["codesSecours"] else { return (nil, fini.raison) }
        return (codes.map(\.enTexte), nil)
    }
    private static func demanderCodeEnvoye(_ titre: String, _ texte: String, valider: String, _ action: @escaping @MainActor (String) async throws -> (statut: Int, corps: ValeurHumalis)) async -> ValeurHumalis? {
        await demanderDansFenetre(sinon: nil) { fin in
            EcranUnCodeHumalis(titre: titre, texte: texte, valider: valider, action: { code in
                do {
                    let reponse = try await action(code)
                    return (200..<300).contains(reponse.statut) ? (reponse.corps, nil) : (nil, raisonDuServeur(reponse, sinon: "Ce code est incorrect."))
                } catch {
                    return (nil, sansReseauCompte)
                }
            }, fin: fin)
        }
    }

    fileprivate static func activerApplication(motDePasseRequis: Bool) async throws -> Bool {
        var preuve: [String: ValeurHumalis] = [:]
        if motDePasseRequis {
            guard let saisi = await motDePasse("Confirmez votre mot de passe") else { return false }
            preuve["motDePasse"] = .texte(saisi)
        }
        let reponse = try await appeler("/auth/double/activer", preuve)
        guard (200..<300).contains(reponse.statut) else { throw ErreurHumalis.refus(raisonDuServeur(reponse, sinon: "La double authentification n'a pas pu commencer.")) }
        let secret = reponse.corps["secret"].enTexte
        let uri = reponse.corps["uri"].enTexte
        return await demanderDansFenetre(sinon: false) { fin in EcranActivationHumalis(secret: secret, uri: uri, fin: fin) }
    }

    fileprivate static func confirmerCode(_ code: String) async -> (codes: [String]?, raison: String?) {
        do {
            let fin = try await appeler("/auth/double/confirmer", ["code": .texte(code)])
            guard (200..<300).contains(fin.statut) else { return (nil, raisonDuServeur(fin, sinon: "Ce code est incorrect.")) }
            return (fin.corps["codesSecours"].enListe.map(\.enTexte), nil)
        } catch {
            return (nil, sansReseauCompte)
        }
    }

    /** Nouveaux codes, ou désactivation : codes nil et raison nil veut dire désactivée. */
    fileprivate static func agirSurDouble(_ chemin: String, _ code: String) async -> (codes: [String]?, raison: String?) {
        do {
            let reponse = try await appeler(chemin, ["code": .texte(code)])
            guard (200..<300).contains(reponse.statut) else { return (nil, raisonDuServeur(reponse, sinon: "Ce code est incorrect.")) }
            if case .liste(let codes) = reponse.corps["codesSecours"] { return (codes.map(\.enTexte), nil) }
            return (nil, nil)
        } catch {
            return (nil, sansReseauCompte)
        }
    }

    private static var nomAppareil: String {
        #if os(macOS)
        "Mac"
        #else
        UIDevice.current.model
        #endif
    }

    // ─── Une API existante (« session astratra » sur une source) ───────────
    // Ses clés d'accès sont les routes du pack : /auth/webauthn/register et /auth/webauthn/authenticate, dont les
    // réponses rangent leur valeur sous « data ». Un serveur Humalis, lui, répond sur /auth/cle-acces.

    /** Cette API n'a pas cette route. */
    private static func absente(_ reponse: (statut: Int, corps: ValeurHumalis)) -> Bool { Configuration.erreurDeLApi != nil && [404, 405, 501].contains(reponse.statut) }
    private static func donneesDe(_ corps: ValeurHumalis) -> ValeurHumalis { corps["data"] == .rien ? corps : corps["data"] }

    /** Le défi du pack, signé par une clé du compte ; rien si le compte n'en a pas. */
    private static func signerPourLeCompte(annulee: String) async throws -> ValeurHumalis? {
        let defi = try await appeler("/auth/webauthn/authenticate/options")
        if defi.statut == 400 || (defi.statut == 409 && defi.corps["code"] == .rien) { return nil }
        if defi.statut == 401 { throw ErreurHumalis.refus("Connectez-vous pour continuer.") }
        // Le compte a des clés, mais aucune ne signe à cette adresse : l'API le dit avec un code.
        if defi.statut == 409 { throw CleIndisponibleHumalis(raison: raisonDuServeur(defi, sinon: "La confirmation n'a pas été acceptée. Réessayez.")) }
        guard (200..<300).contains(defi.statut) else { throw ErreurHumalis.refus(raisonDuServeur(defi, sinon: "La confirmation n'a pas été acceptée. Réessayez.")) }
        do {
            return try await signer(donneesDe(defi.corps), annulee: annulee, refusee: "La confirmation n'a pas été acceptée. Réessayez.")
        } catch {
            throw CleIndisponibleHumalis(raison: raisonDe(error))
        }
    }

    /** La clé d'accès est perdue, ou ne signe pas ici : un code de secours la remplace une fois. Faux si la personne renonce. */
    private static func demanderSecours() async -> Bool {
        await demanderCodeEnvoye("Confirmez que c’est bien vous", "Vous n'avez plus votre clé d'accès ? Écrivez un de vos codes de secours. Chacun ne sert qu'une fois.", valider: "Confirmer") { code in
            try await appeler("/auth/preuve-secours", ["code": .texte(code.trimmingCharacters(in: .whitespacesAndNewlines))])
        } != nil
    }

    /** La preuve récente, demandée par PreuveRecenteHumalis : la clé d'accès signe, l'API ouvre sa fenêtre. */
    static func prouver() async throws {
        let lue: ValeurHumalis?
        do {
            lue = try await signerPourLeCompte(annulee: preuveRefusee)
        } catch let perdue as CleIndisponibleHumalis {
            if await demanderSecours() { return }
            throw ErreurHumalis.refus(perdue.raison)
        }
        guard let signee = lue else { throw ErreurHumalis.refus("Ce geste demande une clé d'accès, et ce compte n'en a pas : ajoutez-en une, puis recommencez.") }
        let fin = try await appeler("/auth/preuve-recente", ["assertionHex": enHexaHumalis(signee)])
        guard (200..<300).contains(fin.statut) else { throw ErreurHumalis.refus(raisonDuServeur(fin, sinon: "La confirmation n'a pas été acceptée. Réessayez.")) }
    }

    /** Les options d'une clé neuve ; si l'API demande une preuve, une clé déjà là signe, sinon un code de secours, ou le mot de passe. Rien si la personne renonce. */
    private static func optionsDeLApi() async throws -> (statut: Int, corps: ValeurHumalis)? {
        let chemin = "/auth/webauthn/register/options"
        let reponse = try await appeler(chemin)
        if reponse.statut != 403 || reponse.corps["code"] != .rien { return reponse }
        do {
            if let signee = try await signerPourLeCompte(annulee: "La création de la clé d'accès a été annulée.") { return try await appeler(chemin, ["assertionHex": enHexaHumalis(signee)]) }
        } catch let perdue as CleIndisponibleHumalis {
            if await demanderSecours() { return try await appeler(chemin) }
            throw ErreurHumalis.refus(perdue.raison)
        }
        guard let saisi = await motDePasse("Confirmez votre mot de passe") else { return nil }
        return try await appeler(chemin, ["password": .texte(saisi)])
    }

    /** La clé neuve, donnée au pack ; ses codes de secours ne se montrent qu'une fois. */
    private static func donnerALApi(_ cle: ValeurHumalis) async throws {
        let chemin = "/auth/webauthn/register/verify"
        var fin = try await appeler(chemin, ["response": cle, "deviceName": .texte(nomAppareil)])
        if fin.statut == 403, let texte = (try? JSONEncoder().encode(cle)).flatMap({ String(data: $0, encoding: .utf8) }), texte.contains("--") {
            fin = try await appeler(chemin, ["responseHex": enHexaHumalis(cle), "deviceName": .texte(nomAppareil)])
            guard (200..<300).contains(fin.statut) else { throw ErreurHumalis.refus("L'API a refusé cette clé d'accès avant de la lire. Recommencez : une autre clé sera créée.") }
        }
        guard (200..<300).contains(fin.statut) else { throw ErreurHumalis.refus(raisonDuServeur(fin, sinon: "Cette clé d'accès n'a pas été acceptée.")) }
        let codes = donneesDe(fin.corps)["recoveryCodes"].enListe.map(\.enTexte)
        if !codes.isEmpty { _ = await demanderDansFenetre(sinon: true) { fin in EcranCodesDeLaCleHumalis(codes: codes, fin: fin) } }
    }

    /** « ajouter cle d'acces » : les options du serveur, la fenêtre du système, puis la vérification. */
    static func ajouterCle() async throws -> Bool {
        // Avant de parler au serveur : sans code, l'appareil ne crée aucune clé.
        guard await VerrouillageHumalis.proposer(VerrouillageHumalis.pourCle) else { return false }
        var reponse: (statut: Int, corps: ValeurHumalis) = (404, .rien)
        var pack = false
        if Configuration.erreurDeLApi != nil {
            guard let lue = try await optionsDeLApi() else { return false }
            reponse = lue
            pack = !absente(lue)
        }
        if !pack { reponse = try await appeler("/auth/cle-acces/inscription/options") }
        if !pack && reponse.statut == 403 && reponse.corps["motDePasseRequis"].enBooleen {
            guard let saisi = await motDePasse("Confirmez votre mot de passe") else { return false }
            reponse = try await appeler("/auth/cle-acces/inscription/options", ["motDePasse": .texte(saisi)])
        }
        if reponse.statut == 401 { throw ErreurHumalis.refus("Connectez-vous pour continuer.") }
        if absente(reponse) { throw ErreurHumalis.refus("Cette API ne propose pas les clés d'accès.") }
        guard (200..<300).contains(reponse.statut) else { throw ErreurHumalis.refus(raisonDuServeur(reponse, sinon: "La clé d'accès n'a pas pu être préparée.")) }
        let options = pack ? donneesDe(reponse.corps) : reponse.corps
        guard let defi = enOctetsHumalis(options["challenge"].enTexte), let idPersonne = enOctetsHumalis(options["user"]["id"].enTexte) else { throw ErreurHumalis.refus("La clé d'accès n'a pas pu être préparée.") }
        let fournisseur = ASAuthorizationPlatformPublicKeyCredentialProvider(relyingPartyIdentifier: options["rp"]["id"].enTexte)
        let demande = fournisseur.createCredentialRegistrationRequest(challenge: defi, name: options["user"]["name"].enTexte, userID: idPersonne)
        if case .texte(let nom) = options["user"]["displayName"] { demande.displayName = nom }
        if case .texte(let verification) = options["authenticatorSelection"]["userVerification"] { demande.userVerificationPreference = ASAuthorizationPublicKeyCredentialUserVerificationPreference(rawValue: verification) }
        if #available(iOS 17.4, macOS 14.4, *) {
            demande.excludedCredentials = options["excludeCredentials"].enListe.compactMap { enOctetsHumalis($0["id"].enTexte) }.map { ASAuthorizationPlatformPublicKeyCredentialDescriptor(credentialID: $0) }
        }
        let creee: ASAuthorization
        do {
            creee = try await CeremonieCleHumalis().lancer(demande)
        } catch {
            NSLog("Humalis : le système a refusé la clé d'accès : %@", String(describing: error))
            throw ErreurHumalis.refus(raisonCeremonie(error, annulee: "La création de la clé d'accès a été annulée."))
        }
        guard let identite = creee.credential as? ASAuthorizationPlatformPublicKeyCredentialRegistration, let attestation = identite.rawAttestationObject else { throw ErreurHumalis.refus("Cette clé d'accès n'a pas été acceptée.") }
        let reponseCle: ValeurHumalis = .fiche([
            "id": .texte(enTexteHumalis(identite.credentialID)),
            "rawId": .texte(enTexteHumalis(identite.credentialID)),
            "type": .texte("public-key"),
            "clientExtensionResults": .fiche([:]),
            "authenticatorAttachment": .texte("platform"),
            "response": .fiche([
                "clientDataJSON": .texte(enTexteHumalis(identite.rawClientDataJSON)),
                "attestationObject": .texte(enTexteHumalis(attestation)),
                "transports": .liste([.texte("internal"), .texte("hybrid")]),
            ]),
        ])
        if pack { try await donnerALApi(reponseCle) } else {
            let fin = try await appeler("/auth/cle-acces/inscription/verifier", ["reponse": reponseCle, "nom": .texte(nomAppareil)])
            guard (200..<300).contains(fin.statut) else { throw ErreurHumalis.refus(raisonDuServeur(fin, sinon: "Cette clé d'accès n'a pas été acceptée.")) }
        }
        Messages.commun.afficher("Clé d'accès ajoutée.", .reussite)
        return true
    }

    /** « se connecter par cle d'acces » : sans adresse, le système propose les clés de ce domaine. */
    static func seConnecterParCle() async throws -> Bool {
        let debut = try await appeler("/auth/cle-acces/connexion/options")
        // Les routes du pack vérifient une clé d'une personne déjà connectée : elles n'ouvrent pas de session.
        if absente(debut) || (Configuration.erreurDeLApi != nil && debut.statut == 401) { throw ErreurHumalis.refus("Cette API ne propose pas la connexion par clé d'accès. Connectez-vous avec votre e-mail et votre mot de passe.") }
        guard (200..<300).contains(debut.statut) else { throw ErreurHumalis.refus(raisonDuServeur(debut, sinon: "La connexion n'a pas pu commencer.")) }
        let reponseCle = try await signer(debut.corps["options"], annulee: "La connexion par clé d'accès a été annulée.", refusee: "La connexion n'a pas pu commencer.")
        let fin = try await appeler("/auth/cle-acces/connexion/verifier", ["ceremonie": debut.corps["ceremonie"], "reponse": reponseCle])
        guard (200..<300).contains(fin.statut) else { throw ErreurHumalis.refus(raisonDuServeur(fin, sinon: "Cette clé d'accès n'est pas reconnue.")) }
        await Session.commun.ouvrirSession(fin.corps)
        return true
    }

    /** Le défi signé par une clé de l'appareil : celles que l'API nomme, ou toutes celles du domaine. */
    private static func signer(_ options: ValeurHumalis, annulee: String, refusee: String) async throws -> ValeurHumalis {
        guard let defi = enOctetsHumalis(options["challenge"].enTexte) else { throw ErreurHumalis.refus(refusee) }
        let fournisseur = ASAuthorizationPlatformPublicKeyCredentialProvider(relyingPartyIdentifier: options["rpId"].enTexte)
        let demande = fournisseur.createCredentialAssertionRequest(challenge: defi)
        demande.allowedCredentials = options["allowCredentials"].enListe.compactMap { enOctetsHumalis($0["id"].enTexte) }.map { ASAuthorizationPlatformPublicKeyCredentialDescriptor(credentialID: $0) }
        if case .texte(let verification) = options["userVerification"] { demande.userVerificationPreference = ASAuthorizationPublicKeyCredentialUserVerificationPreference(rawValue: verification) }
        let signee: ASAuthorization
        do {
            signee = try await CeremonieCleHumalis().lancer(demande)
        } catch {
            NSLog("Humalis : le système a refusé la clé d'accès : %@", String(describing: error))
            throw ErreurHumalis.refus(raisonCeremonie(error, annulee: annulee))
        }
        guard let identite = signee.credential as? ASAuthorizationPlatformPublicKeyCredentialAssertion else { throw ErreurHumalis.refus("Cette clé d'accès n'est pas reconnue.") }
        var signature: [String: ValeurHumalis] = [
            "clientDataJSON": .texte(enTexteHumalis(identite.rawClientDataJSON)),
            "authenticatorData": .texte(enTexteHumalis(identite.rawAuthenticatorData)),
            "signature": .texte(enTexteHumalis(identite.signature)),
        ]
        if let personne = identite.userID { signature["userHandle"] = .texte(enTexteHumalis(personne)) }
        return .fiche([
            "id": .texte(enTexteHumalis(identite.credentialID)),
            "rawId": .texte(enTexteHumalis(identite.credentialID)),
            "type": .texte("public-key"),
            "clientExtensionResults": .fiche([:]),
            "authenticatorAttachment": .texte("platform"),
            "response": .fiche(signature),
        ])
    }

    /** Les noms d'un défi WebAuthn : décrit par une donnée du programme, il arrive avec les noms du programme (« rpid »). */
    private static func nomsDuDefi(_ valeur: ValeurHumalis) -> ValeurHumalis {
        let noms = ["rpId", "allowCredentials", "userVerification"]
        switch valeur {
        case .liste(let valeurs): return .liste(valeurs.map(nomsDuDefi))
        case .fiche(let champs):
            return .fiche(Dictionary(champs.map { nom, v in (noms.first { $0.lowercased() == nom.lowercased() } ?? nom, nomsDuDefi(v)) }, uniquingKeysWith: { premier, _ in premier }))
        default: return valeur
        }
    }

    /**
     * « signer defi.options avec cle d'acces dans signature » : le défi d'un serveur (des options WebAuthn), signé par une clé de
     * l'appareil ; la réponse WebAuthn telle que le serveur la vérifie.
     */
    static func signerDefi(_ recues: ValeurHumalis) async throws -> ValeurHumalis {
        let options = nomsDuDefi(recues)
        guard case .texte(let defi) = options["challenge"], !defi.isEmpty else { throw ErreurHumalis.refus("Ce défi ne se signe pas : il lui manque « challenge ».") }
        guard await VerrouillageHumalis.proposer(VerrouillageHumalis.pourCle) else { throw ErreurHumalis.refus("La signature a été annulée.") }
        return try await signer(options, annulee: "La signature a été annulée.", refusee: "Ce défi ne se signe pas : il lui manque « challenge ».")
    }

    private static func raisonCeremonie(_ erreur: Error, annulee: String) -> String {
        guard let refus = erreur as? ASAuthorizationError else { return annulee }
        switch refus.code {
        case .canceled: return annulee
        case .failed where (erreur as NSError).localizedDescription.contains("associated"): return "Ce domaine n'est pas associé à cette application : le système refuse la clé d'accès."
        default:
            if refus.code.rawValue == 1006 { return "Cet appareil a déjà une clé d'accès pour ce compte." }
            return "Le système n'a pas pu utiliser de clé d'accès sur cet appareil."
        }
    }
    #endif
}

#if !HUMALIS_SANS_FENETRE
#if os(macOS)
private typealias ControleurHumalis = NSViewController
#else
private typealias ControleurHumalis = UIViewController
#endif

/** La fenêtre du système de la clé d'accès, attendue jusqu'à sa réponse. */
@MainActor private final class CeremonieCleHumalis: NSObject {
    private var suite: CheckedContinuation<ASAuthorization, Error>?
    private var moi: CeremonieCleHumalis?

    func lancer(_ demande: ASAuthorizationRequest) async throws -> ASAuthorization {
        let controleur = ASAuthorizationController(authorizationRequests: [demande])
        controleur.delegate = self
        controleur.presentationContextProvider = self
        moi = self
        return try await withCheckedThrowingContinuation { suite in
            self.suite = suite
            controleur.performRequests()
        }
    }

    func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization) {
        suite?.resume(returning: authorization)
        suite = nil
        moi = nil
    }

    func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
        suite?.resume(throwing: error)
        suite = nil
        moi = nil
    }

    func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor {
        #if os(macOS)
        return NSApplication.shared.keyWindow ?? NSApplication.shared.windows.first ?? NSWindow()
        #else
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        return scenes.flatMap(\.windows).first { $0.isKeyWindow } ?? scenes.first.map { UIWindow(windowScene: $0) } ?? UIWindow()
        #endif
    }
}

// Swift 6.4 (Xcode 27) sait déjà ces protocoles isolés au fil principal ; avant, « @preconcurrency » évite une erreur.
#if compiler(>=6.4)
extension CeremonieCleHumalis: ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding {}
#else
extension CeremonieCleHumalis: @preconcurrency ASAuthorizationControllerDelegate, @preconcurrency ASAuthorizationControllerPresentationContextProviding {}
#endif

#if os(iOS)
/** Le haut de la pile : une fenêtre de la page peut déjà être ouverte. */
@MainActor private func controleurDuHaut() -> UIViewController? {
    let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
    let scene = scenes.first { $0.activationState == .foregroundActive } ?? scenes.first
    guard var haut = (scene?.keyWindow ?? scene?.windows.first)?.rootViewController else { return nil }
    while let suivante = haut.presentedViewController, !suivante.isBeingDismissed { haut = suivante }
    return haut
}
#endif

@MainActor private final class ReponseFenetre<Resultat: Sendable> {
    var suite: CheckedContinuation<Resultat, Never>?
    var hote: ControleurHumalis?

    func finir(_ resultat: Resultat) {
        guard let suite else { return }
        self.suite = nil
        guard let hote else { suite.resume(returning: resultat); return }
        // On attend la fin de la fermeture : une autre fenêtre peut s'ouvrir juste après.
        #if os(macOS)
        hote.presentingViewController?.dismiss(hote)
        suite.resume(returning: resultat)
        #else
        hote.dismiss(animated: true) { suite.resume(returning: resultat) }
        #endif
    }
}

/** Une fenêtre au-dessus de tout, attendue jusqu'à sa réponse. */
@MainActor private func demanderDansFenetre<Resultat: Sendable, Vue: View>(sinon: Resultat, @ViewBuilder _ contenu: (@escaping @MainActor (Resultat) -> Void) -> Vue) async -> Resultat {
    let reponse = ReponseFenetre<Resultat>()
    let vue = contenu { reponse.finir($0) }.preferredColorScheme(Apparence.commun.schema).tint(Couleurs.accent)
    return await withCheckedContinuation { suite in
        reponse.suite = suite
        #if os(macOS)
        guard let parent = (NSApplication.shared.keyWindow ?? NSApplication.shared.mainWindow)?.contentViewController else { reponse.finir(sinon); return }
        let hote = NSHostingController(rootView: vue)
        reponse.hote = hote
        parent.presentAsSheet(hote)
        #else
        guard let parent = controleurDuHaut() else { reponse.finir(sinon); return }
        let hote = UIHostingController(rootView: vue)
        hote.modalPresentationStyle = .formSheet
        // Seule la croix ferme : un geste de trop ne perd pas un code en cours de saisie.
        hote.isModalInPresentation = true
        reponse.hote = hote
        parent.present(hote, animated: true)
        #endif
    }
}

private struct CadreCompteHumalis<Contenu: View>: View {
    let titre: String
    let alerte: String?
    let fermer: @MainActor () -> Void
    @ViewBuilder let contenu: () -> Contenu

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    contenu()
                    if let alerte {
                        Text(verbatim: alerte).font(.callout).foregroundStyle(.red).accessibilityIdentifier("alerte_compte")
                    }
                }
                .padding(20)
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .navigationTitle(titre)
            #if os(iOS)
            .toolbarTitleDisplayMode(.inline)
            #endif
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button { fermer() } label: { Image(systemName: "xmark") }
                        .accessibilityLabel("Fermer")
                        .keyboardShortcut(.cancelAction)
                }
            }
        }
        #if os(macOS)
        .frame(minWidth: 400, minHeight: 320)
        #endif
    }
}

private struct SaisieCodeHumalis: View {
    let etiquette: String
    let chiffres: Bool
    @Binding var texte: String

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(verbatim: etiquette).font(.subheadline.weight(.medium)).accessibilityHidden(true)
            TextField("", text: $texte)
                .textFieldStyle(.roundedBorder)
                .accessibilityLabel(etiquette)
                .accessibilityIdentifier("champ_code")
                .autocorrectionDisabled()
                #if os(iOS)
                .textContentType(.oneTimeCode)
                .keyboardType(chiffres ? .numberPad : .asciiCapable)
                .textInputAutocapitalization(.never)
                #endif
        }
    }
}

private struct BoutonCompteHumalis: View {
    let titre: String
    var principal = true
    var occupe = false
    let action: @MainActor () -> Void

    var body: some View {
        if principal {
            Button { action() } label: { etiquette }.buttonStyle(.borderedProminent).disabled(occupe)
        } else {
            Button { action() } label: { etiquette }.buttonStyle(.bordered).disabled(occupe)
        }
    }

    private var etiquette: some View { Text(verbatim: titre).frame(maxWidth: .infinity) }
}

/** Un moyen de la deuxième étape, tel que le serveur le décrit : son indice est déjà masqué. */
struct MoyenHumalis: Identifiable, Sendable {
    enum Genre: String, Sendable {
        case application, email, sms

        var nom: String {
            switch self {
            case .application: "Application d’authentification"
            case .email: "E-mail"
            case .sms: "SMS"
            }
        }
        func phrase(_ indice: String) -> String {
            switch self {
            case .application: "Saisissez le code affiché par votre application d’authentification."
            case .email: "Saisissez le code envoyé par e-mail à " + indice + ". Regardez aussi dans les indésirables."
            case .sms: "Saisissez le code envoyé par SMS au " + indice + "."
            }
        }
        func choix(_ indice: String) -> String {
            switch self {
            case .application: "Utiliser mon application d’authentification"
            case .email: "Recevoir un code par e-mail (" + indice + ")"
            case .sms: "Recevoir un code par SMS (" + indice + ")"
            }
        }
    }
    let genre: Genre
    let actif: Bool
    let indice: String
    var id: String { genre.rawValue }

    /** Un moyen que cette application ne connaît pas encore est passé. */
    static func lire(_ valeur: ValeurHumalis) -> [MoyenHumalis] {
        guard case .liste(let lignes) = valeur else { return [] }
        return lignes.compactMap { l in Genre(rawValue: l["moyen"].enTexte).map { MoyenHumalis(genre: $0, actif: l["actif"].enBooleen, indice: l["indice"].enTexte) } }
    }
}

private struct EcranCodeHumalis: View {
    let jeton: String
    let moyens: [MoyenHumalis]
    /** « appareils de confiance » : combien de jours ; 0, la question n'est pas posée. */
    let jours: Int
    let fin: @MainActor (Bool) -> Void
    @State private var rang = 0
    @State private var code = ""
    @State private var secours = false
    @State private var confiance = false
    @State private var alerte: String?
    @State private var occupe = false

    private var courant: MoyenHumalis { moyens[rang] }

    private func passer(a nouveau: Int) {
        occupe = true
        Task {
            // Le code de l'application est toujours là ; les autres partent à la demande.
            let raison = moyens[nouveau].genre == .application ? nil : await CompteSecuriseHumalis.envoyerCode(moyens[nouveau].genre, jeton: jeton)
            occupe = false
            alerte = raison ?? (nouveau == rang && !secours ? "Un nouveau code vient de partir." : nil)
            guard raison == nil else { return }
            rang = nouveau
            secours = false
            code = ""
        }
    }

    var body: some View {
        CadreCompteHumalis(titre: "Code de vérification", alerte: alerte, fermer: { fin(false) }) {
            Text(verbatim: secours ? "Saisissez un de vos codes de secours : il ne servira qu’une fois." : courant.genre.phrase(courant.indice))
            SaisieCodeHumalis(etiquette: secours ? "Code de secours" : "Code à six chiffres", chiffres: !secours, texte: $code)
            if jours > 0 {
                Toggle(isOn: $confiance) { Text(verbatim: "Ne plus demander de code sur cet appareil pendant " + String(jours) + " jours").font(.callout) }
                    .accessibilityIdentifier("appareil_de_confiance")
            }
            BoutonCompteHumalis(titre: "Vérifier", occupe: occupe) {
                occupe = true
                Task {
                    if let raison = await CompteSecuriseHumalis.verifierCode(jeton, code, moyen: secours ? nil : courant.genre, confiance: confiance) {
                        alerte = raison
                        code = ""
                        occupe = false
                    } else {
                        fin(true)
                    }
                }
            }
            if !secours, courant.genre != .application {
                BoutonCompteHumalis(titre: "Renvoyer le code", principal: false, occupe: occupe) { passer(a: rang) }
            }
            ForEach(Array(moyens.enumerated()), id: \.element.id) { numero, moyen in
                if secours || numero != rang {
                    BoutonCompteHumalis(titre: moyen.genre.choix(moyen.indice), principal: false, occupe: occupe) { passer(a: numero) }
                }
            }
            if !secours {
                BoutonCompteHumalis(titre: "Utiliser un code de secours", principal: false) {
                    secours = true
                    code = ""
                    alerte = nil
                }
            }
        }
    }
}

/** Un code demandé une fois : il reste à l'écran tant qu'il est refusé. */
private struct EcranUnCodeHumalis: View {
    let titre: String
    let texte: String
    let valider: String
    let action: @MainActor (String) async -> (corps: ValeurHumalis?, raison: String?)
    let fin: @MainActor (ValeurHumalis?) -> Void
    @State private var code = ""
    @State private var alerte: String?
    @State private var occupe = false

    var body: some View {
        CadreCompteHumalis(titre: titre, alerte: alerte, fermer: { fin(nil) }) {
            Text(verbatim: texte)
            // Un code de secours a des lettres : le clavier à chiffres reste pour les réglages qui n'en veulent pas.
            SaisieCodeHumalis(etiquette: "Code", chiffres: valider != "Confirmer", texte: $code)
            BoutonCompteHumalis(titre: valider, occupe: occupe || code.isEmpty) {
                occupe = true
                Task {
                    let resultat = await action(code)
                    if let corps = resultat.corps { return fin(corps) }
                    alerte = resultat.raison
                    code = ""
                    occupe = false
                }
            }
        }
    }
}

/** « activer double authentification » quand le serveur propose plusieurs moyens : la liste, et ce qu'on peut y faire. */
private struct EcranMoyensHumalis: View {
    let premier: ValeurHumalis
    let fin: @MainActor (Bool) -> Void
    @State private var relu: ValeurHumalis?
    @State private var numero = ""
    @State private var numeroDemande = false
    @State private var codes: [String]?
    @State private var alerte: String?
    @State private var occupe = false
    @State private var change = false

    private var etat: ValeurHumalis { relu ?? premier }
    private var moyens: [MoyenHumalis] { MoyenHumalis.lire(etat["moyens"]) }

    /** Un geste, puis l'état relu : l'écran montre toujours ce que le serveur sait. */
    private func faire(_ geste: @escaping @MainActor () async -> (codes: [String]?, raison: String?)) {
        occupe = true
        Task {
            let resultat = await geste()
            alerte = resultat.raison
            codes = resultat.codes
            if let lu = await CompteSecuriseHumalis.etatDesMoyens() {
                change = change || lu["actif"].enBooleen != etat["actif"].enBooleen || resultat.codes != nil
                relu = lu
            }
            occupe = false
        }
    }

    private func toucher(_ moyen: MoyenHumalis) {
        if moyen.actif { return faire { (nil, await CompteSecuriseHumalis.retirerMoyen(moyen, parmi: moyens)) } }
        if moyen.genre == .sms, !numeroDemande { return numeroDemande = true }
        let requis = etat["motDePasseRequis"].enBooleen
        faire {
            if moyen.genre == .application {
                do { _ = try await CompteSecuriseHumalis.activerApplication(motDePasseRequis: requis); return (nil, nil) } catch { return (nil, raisonDe(error)) }
            }
            let resultat = await CompteSecuriseHumalis.ajouterMoyen(moyen.genre, numero: moyen.genre == .sms ? numero : nil, motDePasseRequis: requis)
            if resultat.raison == nil { numeroDemande = false }
            return resultat
        }
    }

    var body: some View {
        CadreCompteHumalis(titre: "Double authentification", alerte: alerte, fermer: { fin(change) }) {
            if let codes {
                CodesSecoursHumalis(codes: codes) { self.codes = nil }
            } else {
                Text(verbatim: etat["actif"].enBooleen ? "Un code est demandé après votre mot de passe. Codes de secours restants : " + String(Int(etat["codesRestants"].enNombre)) + "." : "Choisissez comment prouver que c’est vous, après votre mot de passe.")
                ForEach(moyens) { moyen in
                    Divider()
                    HStack(spacing: 12) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(verbatim: moyen.genre.nom).font(.body.weight(.semibold))
                            Text(verbatim: moyen.actif ? (moyen.indice.isEmpty ? "Actif" : "Actif : " + moyen.indice) : (moyen.indice.isEmpty ? "Pas encore activé" : moyen.indice))
                                .font(.footnote).foregroundStyle(.secondary)
                        }
                        Spacer(minLength: 8)
                        Button { toucher(moyen) } label: { Text(verbatim: moyen.actif ? "Désactiver" : "Activer") }
                            .buttonStyle(.bordered)
                            .disabled(occupe)
                            .accessibilityLabel((moyen.actif ? "Désactiver : " : "Activer : ") + moyen.genre.nom)
                    }
                    if moyen.genre == .sms, numeroDemande, !moyen.actif {
                        VStack(alignment: .leading, spacing: 6) {
                            Text(verbatim: "Écrivez le numéro avec son pays, par exemple +33 6 12 34 56 78.").font(.footnote)
                            TextField("", text: $numero)
                                .textFieldStyle(.roundedBorder)
                                .accessibilityLabel("Numéro de téléphone")
                                .accessibilityIdentifier("champ_numero")
                                #if os(iOS)
                                .textContentType(.telephoneNumber)
                                .keyboardType(.phonePad)
                                #endif
                        }
                    }
                }
                if etat["actif"].enBooleen {
                    Divider()
                    BoutonCompteHumalis(titre: "Nouveaux codes de secours", principal: false, occupe: occupe) { faire { await CompteSecuriseHumalis.nouveauxCodes(parmi: moyens) } }
                }
            }
        }
    }
}

private struct EcranMotDePasseHumalis: View {
    let titre: String
    let fin: @MainActor (String?) -> Void
    @State private var motDePasse = ""

    var body: some View {
        CadreCompteHumalis(titre: titre, alerte: nil, fermer: { fin(nil) }) {
            VStack(alignment: .leading, spacing: 6) {
                Text(verbatim: "Votre mot de passe").font(.subheadline.weight(.medium)).accessibilityHidden(true)
                SecureField("", text: $motDePasse)
                    .textFieldStyle(.roundedBorder)
                    .textContentType(.password)
                    .accessibilityLabel("Votre mot de passe")
                    .accessibilityIdentifier("champ_mot_de_passe_compte")
                    .onSubmit { if !motDePasse.isEmpty { fin(motDePasse) } }
            }
            BoutonCompteHumalis(titre: "Continuer", occupe: motDePasse.isEmpty) { fin(motDePasse) }
        }
    }
}

private struct QrCompteHumalis: View {
    let texte: String

    private var image: CGImage? {
        let filtre = CIFilter.qrCodeGenerator()
        filtre.message = Data(texte.utf8)
        filtre.correctionLevel = "M"
        guard let sortie = filtre.outputImage else { return nil }
        return CIContext().createCGImage(sortie, from: sortie.extent)
    }

    var body: some View {
        Group {
            if let image {
                Image(decorative: image, scale: 1)
                    .interpolation(.none)
                    .resizable()
                    .frame(width: 210, height: 210)
                    .padding(12)
                    .background(.white, in: RoundedRectangle(cornerRadius: 8))
            }
        }
        .frame(maxWidth: .infinity)
        .accessibilityElement()
        .accessibilityLabel("Code QR à scanner dans une application d'authentification")
        .accessibilityIdentifier("qr_double_authentification")
    }
}

/** Les codes de secours d'une première clé d'accès, donnés par l'API et montrés une seule fois. */
private struct EcranCodesDeLaCleHumalis: View {
    let codes: [String]
    let fin: @MainActor (Bool) -> Void

    var body: some View {
        CadreCompteHumalis(titre: "Codes de secours", alerte: nil, fermer: { fin(true) }) {
            CodesSecoursHumalis(explication: "Gardez ces codes en lieu sûr : chacun remplace une fois votre clé d'accès. Ils ne seront plus affichés.", codes: codes) { fin(true) }
        }
    }
}

private struct CodesSecoursHumalis: View {
    var explication = "Gardez ces codes en lieu sûr : chacun remplace une fois le code à six chiffres. Ils ne seront plus affichés."
    let codes: [String]
    let fin: @MainActor () -> Void
    @State private var copie = false

    var body: some View {
        Text(verbatim: explication)
        VStack(alignment: .leading, spacing: 4) {
            ForEach(codes, id: \.self) { code in
                Text(verbatim: code).font(.body.monospaced()).textSelection(.enabled)
            }
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(.quaternary, in: RoundedRectangle(cornerRadius: 8))
        BoutonCompteHumalis(titre: copie ? "Copié" : "Copier", principal: false) {
            copier(codes.joined(separator: "\n"), message: nil, secret: true)
            copie = true
        }
        BoutonCompteHumalis(titre: "J’ai gardé ces codes") { fin() }
    }
}

private struct EcranActivationHumalis: View {
    let secret: String
    let uri: String
    let fin: @MainActor (Bool) -> Void
    @State private var code = ""
    @State private var alerte: String?
    @State private var occupe = false
    @State private var codes: [String]?

    var body: some View {
        CadreCompteHumalis(titre: "Double authentification", alerte: alerte, fermer: { fin(codes != nil) }) {
            if let codes {
                CodesSecoursHumalis(codes: codes) { fin(true) }
            } else {
                Text(verbatim: "Scannez ce code dans votre application d’authentification, puis saisissez le code qu’elle affiche.")
                QrCompteHumalis(texte: uri)
                Text(verbatim: "Clé à saisir à la main : " + secret).font(.footnote).textSelection(.enabled).accessibilityIdentifier("cle_double_authentification")
                SaisieCodeHumalis(etiquette: "Code à six chiffres", chiffres: true, texte: $code)
                BoutonCompteHumalis(titre: "Activer", occupe: occupe) {
                    occupe = true
                    Task {
                        let resultat = await CompteSecuriseHumalis.confirmerCode(code)
                        if let lus = resultat.codes {
                            alerte = nil
                            codes = lus
                        } else {
                            alerte = resultat.raison
                            code = ""
                        }
                        occupe = false
                    }
                }
            }
        }
    }
}

private struct EcranGestionDoubleHumalis: View {
    let codesRestants: Int
    let fin: @MainActor (Bool) -> Void
    @State private var code = ""
    @State private var alerte: String?
    @State private var occupe = false
    @State private var codes: [String]?

    private func agir(_ chemin: String) {
        occupe = true
        Task {
            let resultat = await CompteSecuriseHumalis.agirSurDouble(chemin, code)
            occupe = false
            if let lus = resultat.codes {
                alerte = nil
                codes = lus
            } else if let raison = resultat.raison {
                alerte = raison
            } else {
                Messages.commun.afficher("La double authentification est désactivée.", .reussite)
                fin(true)
            }
        }
    }

    var body: some View {
        CadreCompteHumalis(titre: "Double authentification", alerte: alerte, fermer: { fin(codes != nil) }) {
            if let codes {
                CodesSecoursHumalis(codes: codes) { fin(true) }
            } else {
                Text(verbatim: "La double authentification est active. Codes de secours restants : " + String(codesRestants) + ".")
                SaisieCodeHumalis(etiquette: "Code à six chiffres", chiffres: true, texte: $code)
                BoutonCompteHumalis(titre: "Nouveaux codes de secours", occupe: occupe) { agir("/auth/double/codes") }
                BoutonCompteHumalis(titre: "Désactiver", principal: false, occupe: occupe) { agir("/auth/double/desactiver") }
            }
        }
    }
}
#endif
`;
