export const ANNEAU_KT = String.raw`
    s.j.optJSONArray("anneau")?.let { a ->
        m = m.drawWithContent {
            drawContent()
            val trait = (a.getDouble(0) * x.z).toFloat()
            val ajout = (a.getDouble(1) * x.z).toFloat() + trait / 2
            val couleur = Color(a.getDouble(2).toFloat(), a.getDouble(3).toFloat(), a.getDouble(4).toFloat(), a.getDouble(5).toFloat())
            val cadre = Rect(Offset.Zero, size).inflate(ajout)
            if (!cadre.isEmpty) drawPath(androidx.compose.ui.graphics.Path().apply { addRoundRect(PeintreDessin.forme(cadre, s.coins, x.z)) }, couleur, style = Stroke(trait))
        }
    }`;
export const FOCUS_KT = String.raw`val mode = androidx.compose.ui.platform.LocalInputModeManager.current
    val suivi = hoverable(etat.source).onFocusChanged {
        etat.focus = !groupe && it.isFocused
        etat.focusDedans = it.hasFocus
        etat.focusVisible = etat.focus && (saisie || mode.inputMode == androidx.compose.ui.input.InputMode.Keyboard)
    }
    return if (groupe) suivi.focusGroup() else suivi`;
