// Produit par Humalis : les couleurs, en clair et en sombre.
import SwiftUI

enum Couleurs {
  static let accent = Color.accentColor
  static let page: Color? = nil
  static let encre: Color? = nil
  static let bleu = couleurHumalis(0x1F5FBF, 0x7FB0FF)
  static let encreBleu = couleurHumalis(0xFFFFFF, 0x141416)
  static let rouge = couleurHumalis(0xC62828, 0xFF8A80)
  static let encreRouge = couleurHumalis(0xFFFFFF, 0x141416)
  static let vert = couleurHumalis(0x2E7D32, 0x81C784)
  static let encreVert = couleurHumalis(0xFFFFFF, 0x141416)
  static let jaune = couleurHumalis(0xF2C200, 0xFFE066)
  static let encreJaune = couleurHumalis(0x1D1D1F, 0x141416)
  static let orange = couleurHumalis(0xE65100, 0xFFAB70)
  static let encreOrange = couleurHumalis(0xFFFFFF, 0x141416)
  static let violet = couleurHumalis(0x6A3FB5, 0xC3A6FF)
  static let encreViolet = couleurHumalis(0xFFFFFF, 0x141416)
  static let rose = couleurHumalis(0xC2185B, 0xF48FB1)
  static let encreRose = couleurHumalis(0xFFFFFF, 0x141416)
  static let gris = couleurHumalis(0x5F6368, 0xB0B3B8)
  static let encreGris = couleurHumalis(0xFFFFFF, 0x141416)
  static let noir = couleurHumalis(0x1D1D1F, 0x000000)
  static let encreNoir = couleurHumalis(0xFFFFFF, 0xF2F2F4)
  static let blanc = couleurHumalis(0xFFFFFF, 0xFFFFFF)
  static let encreBlanc = couleurHumalis(0x1D1D1F, 0x141416)
}
