import type { EcritureDesVariantes } from '../commun/variantes-partagees.js';
import { FICHIER_DES_STYLES } from '../commun/styles-par-numero.js';

/** Les copies d'un composant dessiné, en Swift : une vue, dont la variante est le premier membre. */
export const VARIANTES_SWIFT: EcritureDesVariantes = {
  fichier: /\/Composants\/(Composant\w+Dessin\d+)\.swift$/,
  nom: /Composant\w+?Dessin\d+/,
  declarer: (code, nom) => {
    // Une vue seule dans son fichier, sans constructeur écrit : Swift en fait un, dans l'ordre des membres.
    if ((code.match(/^(?:@\w+ )*(?:private |fileprivate |final )*(?:struct|class|enum|extension|func|actor) /gm) ?? []).length !== 1 || /^\s*(?:private )?init\(/m.test(code)) return undefined;
    const tete = `struct ${nom}: View {\n`;
    return code.includes(tete) ? code.replace(tete, () => `${tete}  let variante: Int\n`) : undefined;
  },
  declaration: /\bstruct\s+$/,
  argument: (valeur) => `variante: ${valeur}`,
  selon: (variantes) => `[${variantes.join(', ')}][variante]`,
};

/** Dans Dessin.swift : la table des constantes laisse la place au lecteur du fichier. */
export function sansConstantes(dessin: string): string {
  const debut = dessin.indexOf('enum StylesDessines {\n'), fin = dessin.indexOf('\n}\n', debut);
  if (debut < 0 || fin < 0) throw new Error('La table des styles est introuvable.');
  return dessin.slice(0, debut) + TABLE_DES_STYLES_SWIFT + dessin.slice(fin + 3);
}

export const TABLE_DES_STYLES_SWIFT = String.raw`/** Les styles des pages, par leur numéro : leurs textes sont dans « ${FICHIER_DES_STYLES} », et chacun se lit une fois, quand une page le montre. */
enum StylesDessines {
    static func s(_ numero: Int) -> StyleHumalis { TableDesStylesHumalis.commune.style(numero) }
    /** Un choix entre des styles, selon la largeur et le mode sombre. */
    @MainActor static func v(_ numero: Int) -> StyleHumalis {
        let v = VarianteDessinHumalis.commune
        _ = v.tour
        let table = TableDesStylesHumalis.commune
        return table.style(table.choisir(numero, v.index))
    }
    /** Le style d'une variante, dans un composant que plusieurs endroits partagent. */
    @MainActor static func j(_ jeu: Int, _ variante: Int) -> StyleHumalis {
        let lu = TableDesStylesHumalis.commune.duJeu(jeu, variante)
        return lu < 0 ? v(-lu - 1) : s(lu)
    }
}

private final class TableDesStylesHumalis: @unchecked Sendable {
    static let commune = TableDesStylesHumalis()

    /** À partir de quelle plage de largeur vaut chaque style ; « sombre » à part quand la page a les deux modes. */
    private struct Choix { var clair: [(debut: Int, style: Int)]; var sombre: [(debut: Int, style: Int)]? }

    private let verrou = NSLock()
    private let octets: Data
    private let parBloc: Int
    private let debutDesBlocs: Int
    private let nombreDeBlocs: Int
    private var styles: [StyleHumalis?]
    private var choix: [Choix?]
    private var jeux: [[Int]?]
    /** Les derniers blocs ouverts : les styles d'une page se suivent dans la table. */
    private var blocs: [(numero: Int, textes: [Substring])] = []

    private init() {
        let lu = Bundle.main.url(forResource: "${FICHIER_DES_STYLES}", withExtension: nil).flatMap { try? Data(contentsOf: $0, options: .mappedIfSafe) } ?? Data()
        if lu.count < 20 { NSLog("%@", "[humalis] ${FICHIER_DES_STYLES} manque dans l'application : les pages n'ont pas leurs styles.") }
        func nombre(_ rang: Int) -> Int { lu.count >= rang * 4 + 4 ? (0..<4).reduce(0) { $0 | Int(lu[rang * 4 + $1]) << ($1 * 8) } : 0 }
        octets = lu
        styles = Array(repeating: nil, count: nombre(0))
        choix = Array(repeating: nil, count: nombre(1))
        jeux = Array(repeating: nil, count: nombre(2))
        parBloc = max(1, nombre(3))
        nombreDeBlocs = nombre(4)
        debutDesBlocs = 20 + nombre(4) * 4
    }

    func style(_ numero: Int) -> StyleHumalis {
        verrou.lock()
        defer { verrou.unlock() }
        guard styles.indices.contains(numero) else { return StyleHumalis() }
        if let lu = styles[numero] { return lu }
        let lu = StyleHumalis.lire(String(texte(numero)))
        styles[numero] = lu
        return lu
    }

    func choisir(_ numero: Int, _ index: Int) -> Int {
        verrou.lock()
        defer { verrou.unlock() }
        guard choix.indices.contains(numero) else { return -1 }
        let c = choix[numero] ?? lireChoix(texte(styles.count + numero))
        choix[numero] = c
        guard let sombre = c.sombre else { return Self.palier(c.clair, index) }
        return Self.palier(index % 2 == 0 ? c.clair : sombre, index / 2)
    }

    func duJeu(_ numero: Int, _ variante: Int) -> Int {
        verrou.lock()
        defer { verrou.unlock() }
        guard jeux.indices.contains(numero) else { return styles.count }
        let j = jeux[numero] ?? texte(styles.count + choix.count + numero).split(separator: ",").compactMap { Int($0) }
        jeux[numero] = j
        return j.indices.contains(variante) ? j[variante] : styles.count
    }

    private static func palier(_ liste: [(debut: Int, style: Int)], _ plage: Int) -> Int { (liste.last { $0.debut <= plage } ?? liste.first)?.style ?? -1 }

    private func lireChoix(_ texte: Substring) -> Choix {
        let modes = texte.split(separator: "|").map { mode -> [(debut: Int, style: Int)] in
            let listes = mode.split(separator: ":").map { $0.split(separator: ",").compactMap { Int($0) } }
            return listes.count == 2 ? zip(listes[0], listes[1]).map { (debut: $0, style: $1) } : []
        }
        return Choix(clair: modes.first ?? [], sombre: modes.count > 1 ? modes[1] : nil)
    }

    private func fin(_ bloc: Int) -> Int { bloc < 0 ? 0 : (0..<4).reduce(0) { $0 | Int(octets[20 + bloc * 4 + $1]) << ($1 * 8) } }

    private func texte(_ rang: Int) -> Substring {
        let bloc = rang / parBloc
        if let ouvert = blocs.first(where: { $0.numero == bloc }) { return rang % parBloc < ouvert.textes.count ? ouvert.textes[rang % parBloc] : "" }
        guard bloc < nombreDeBlocs else { return "" }
        let de = debutDesBlocs + fin(bloc - 1), a = debutDesBlocs + fin(bloc)
        guard de <= a, a <= octets.count, let lu = try? (octets.subdata(in: de..<a) as NSData).decompressed(using: .zlib) else { return "" }
        let textes = String(decoding: lu as Data, as: UTF8.self).split(separator: "\n", omittingEmptySubsequences: false)
        if blocs.count >= 8 { blocs.removeFirst() }
        blocs.append((numero: bloc, textes: textes))
        return rang % parBloc < textes.count ? textes[rang % parBloc] : ""
    }
}
`;
