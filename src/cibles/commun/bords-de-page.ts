/**
 * Les bords d'une page dessinée sur un téléphone ou une tablette : la règle d'une page web bord à bord dont le clavier redimensionne
 * le contenu. La même en Swift et en Kotlin, et la même pour une fenêtre posée sur la page.
 *
 * - « 100dvh » va du haut de la page (le bord de l'écran si elle lit « env(safe-area-inset-top) », sinon sous la barre d'état)
 *   jusqu'au clavier ouvert ; sinon jusqu'au bas de l'écran si elle lit « env(safe-area-inset-bottom) », sinon au-dessus de la barre
 *   d'accueil ou de navigation.
 * - « env(safe-area-inset-bottom) » vaut cette barre, et 0 quand le clavier la couvre.
 * - « bottom: 0 » d'un élément « fixed » suit le même bas.
 *
 * Un clavier flottant ou séparé ne couvre pas le bas : rien ne change.
 */
export const BORDS_DE_PAGE_SWIFT = String.raw`/**
 * Les bords de la page, tirés de ce que le système couvre. « visible » : la hauteur que rien ne couvre ; « dessus » et « dessous » : ce
 * qui est couvert, clavier compris ; « heure » : la barre d'état seule ; « barre » : le dessous sans le clavier.
 */
struct BordsDePageHumalis: Equatable {
    let hauteur: CGFloat, haut: CGFloat, bas: CGFloat, clavier: Bool
    init(visible: CGFloat, dessus: CGFloat, heure: CGFloat, dessous: CGFloat, barre: CGFloat?, sousLaBarre: Bool, jusquEnBas: Bool) {
        // Un clavier matériel ne montre que sa barre de raccourcis : elle couvre le bas comme un clavier.
        clavier = barre.map { dessous > $0 + 0.5 } ?? false
        haut = sousLaBarre ? heure : 0
        bas = jusquEnBas && !clavier ? dessous : 0
        hauteur = max(0, visible + (sousLaBarre ? dessus : 0) + bas)
    }
}
`;

export const BORDS_DE_PAGE_KT = String.raw`
/**
 * Les bords de la page, tirés de ce que le système couvre, dans la même unité : « ecran », toute la hauteur ; « heure », la barre
 * d'état ; « barre », la barre de navigation ; « clavier », depuis le bas de l'écran.
 */
data class BordsDePage(val depart: Double, val hauteur: Double, val haut: Double, val bas: Double)

fun bordsDePage(ecran: Double, heure: Double, barre: Double, clavier: Double, sousLaBarre: Boolean, jusquEnBas: Boolean): BordsDePage {
    val ouvert = clavier > barre + 0.5
    val depart = if (sousLaBarre) 0.0 else heure
    val fin = ecran - if (ouvert) clavier else if (jusquEnBas) 0.0 else barre
    return BordsDePage(depart, max(0.0, fin - depart), if (sousLaBarre) heure else 0.0, if (jusquEnBas && !ouvert) barre else 0.0)
}
`;
