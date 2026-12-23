// Produit par Humalis : les variables partagées entre les pages.
import SwiftUI

@MainActor @Observable final class Partage {
  static let commun = Partage()

  private init() {
  }
}
