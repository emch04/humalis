export const HAUTEUR_KT = String.raw`
    var hauteurChoisie by remember { mutableDoubleStateOf(0.0) }
    val reglable = lignes > 1 && style.j.optBoolean("vertical")
    val mini = max(haute, (style.hm?.en(null, x) ?: 0.0) - dedans[0] - dedans[2])
    val hauteurZone = if (reglable) (if (hauteurChoisie > 0) hauteurChoisie else haute * lignes).coerceIn(mini, max(mini, plafond)) else haute * lignes
`;
export const POIGNEE_KT = String.raw`
                if (reglable) {
                    val glisser = androidx.compose.foundation.gestures.rememberDraggableState { delta ->
                        hauteurChoisie = (hauteurZone + delta).coerceIn(mini, max(mini, plafond))
                    }
                    Box(Modifier.align(Alignment.BottomEnd).size(28.dp).draggable(glisser, Orientation.Vertical)
                        .semantics { contentDescription = "Hauteur du champ" }
                        .drawBehind {
                            for (i in 1..3) {
                                val l = size.width * i / 5
                                drawLine(style.encre, Offset(size.width - l, size.height), Offset(size.width, size.height - l), 1.5f)
                            }
                        })
                }`;
export const SELECTION_KT = String.raw`
                        var edition by remember { mutableStateOf(androidx.compose.ui.text.input.TextFieldValue(valeur)) }
                        val lu = if (edition.text == valeur) edition else edition.copy(text = valeur)
                        val encreChoisie = couleurDessin(style.j.opt("choisiTexte"))
                        val transformation = if (oeil != null && !oeil.value) PasswordVisualTransformation() else if (encreChoisie == null || lu.selection.collapsed) VisualTransformation.None else VisualTransformation { texte ->
                            val marque = androidx.compose.ui.text.AnnotatedString.Builder(texte)
                            marque.addStyle(androidx.compose.ui.text.SpanStyle(color = encreChoisie), lu.selection.min, lu.selection.max)
                            androidx.compose.ui.text.input.TransformedText(marque.toAnnotatedString(), androidx.compose.ui.text.input.OffsetMapping.Identity)
                        }`;
