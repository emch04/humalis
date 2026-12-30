export const RADIOS_KT = String.raw`
@Composable
fun ChoixDessine(style: StyleDessine, legende: StyleDessine, etiquette: StyleDessine, radio: StyleDessine, coche: StyleDessine,
    valeur: String, choix: List<Pair<String, String>>, changer: (String) -> Unit, nom: String, actif: Boolean, modifier: Modifier) {
    val foyers = remember(choix.size) { List(choix.size) { FocusRequester() } }
    BoiteDessinee(style, modifier.selectableGroup()) {
        TexteDessine(legende, nom)
        choix.forEachIndexed { i, (v, mot) ->
            val selection = valeur == v
            val couleur = (if (selection) coche else radio).accent ?: Color(0xFF0075FF)
            val m = Modifier.focusRequester(foyers[i]).onPreviewKeyEvent { touche ->
                val sens = when (touche.nativeKeyEvent.keyCode) {
                    android.view.KeyEvent.KEYCODE_DPAD_LEFT, android.view.KeyEvent.KEYCODE_DPAD_UP -> -1
                    android.view.KeyEvent.KEYCODE_DPAD_RIGHT, android.view.KeyEvent.KEYCODE_DPAD_DOWN -> 1
                    else -> 0
                }
                if (!actif || sens == 0) false else {
                    if (touche.nativeKeyEvent.action == android.view.KeyEvent.ACTION_DOWN) {
                        val j = (i + sens + choix.size) % choix.size
                        foyers[j].requestFocus()
                        changer(choix[j].first)
                    }
                    true
                }
            }.selectable(selected = selection, enabled = actif, role = Role.RadioButton) { changer(v) }
            BoiteDessinee(etiquette, m) {
                androidx.compose.material3.RadioButton(selected = selection, onClick = null, enabled = actif,
                    colors = androidx.compose.material3.RadioButtonDefaults.colors(selectedColor = couleur), modifier = Modifier)
                TexteDessine(etiquette, mot)
            }
        }
    }
}
`;
