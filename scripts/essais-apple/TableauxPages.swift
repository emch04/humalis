// Les tableaux de données dans une page (zone « données et analyse », D10) : la page d'analyse lit un CSV joint à
// l'application, calcule son bilan hors du fil de l'écran, et le montre trois lignes à la fois.
// Joué par scripts/essai-tableaux-natifs.mjs.
import XCTest

@MainActor
final class TableauxPages: XCTestCase {
    private let app = XCUIApplication()

    override func setUp() async throws {
        continueAfterFailure = false
    }

    private func attendre(_ secondes: Double, _ condition: () -> Bool) -> Bool {
        let fin = Date().addingTimeInterval(secondes)
        while Date() < fin {
            if condition() { return true }
            RunLoop.current.run(until: Date().addingTimeInterval(0.4))
        }
        return condition()
    }

    /** Les textes à l'écran, espaces insécables du français lus comme des espaces. */
    private func vu() -> String {
        app.debugDescription.split(separator: "\n").filter { $0.contains("StaticText") || $0.contains("Button") }.compactMap { ligne in ligne.range(of: "label: '").map { String(ligne[$0.upperBound...].prefix(80)) } }.joined(separator: " | ")
            .replacingOccurrences(of: "\u{00A0}", with: " ").replacingOccurrences(of: "\u{202F}", with: " ")
    }

    private func capture(_ nom: String) {
        let piece = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        piece.name = nom
        piece.lifetime = .keepAlways
        add(piece)
    }

    private func attendreTexte(_ morceau: String, _ delai: Double = 30) {
        if attendre(delai, { vu().contains(morceau) }) {
            print("ESSAI ✓ « \(morceau) »")
            return
        }
        capture("absent")
        XCTFail("le texte « \(morceau) » n'apparaît pas. À l'écran : \(vu())")
    }

    func testBilanDesVentes() {
        app.launch()
        // Le même total et le même bilan que le programme Node (exécuteur de repli JavaScript).
        attendreTexte("Total : 244 469,37")
        attendreTexte("Auvergne-Rhône-Alpes")
        attendreTexte("36 596,99")
        attendreTexte("3 lignes sur 8")
        capture("bilan")
        let plus = app.buttons["Voir plus"].firstMatch
        XCTAssertTrue(plus.waitForExistence(timeout: 20), "« Voir plus » n'apparaît pas. À l'écran : \(vu())")
        var essais = 0
        while !plus.isHittable && essais < 6 {
            app.swipeUp()
            essais += 1
        }
        plus.tap()
        attendreTexte("6 lignes sur 8")
        attendreTexte("Sud")
        capture("voir-plus")
    }
}
