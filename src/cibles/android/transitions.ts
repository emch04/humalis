export const PASSAGE_KT = String.raw`
@Composable
fun passageDessin(cible: StyleDessine): StyleDessine {
    var ici by remember { mutableStateOf(cible) }
    LaunchedEffect(cible) {
        val pas = cible.j.optJSONObject("pas")
        if (pas != null && ici !== cible) {
            val avant = ici.j
            val temps = pas.keys().asSequence().filter { avant.opt(it)?.toString() != cible.j.opt(it)?.toString() }
                .associateWith { pas.getJSONArray(it) }
            val fin = temps.values.maxOfOrNull { it.getDouble(0) + it.getDouble(1) } ?: 0.0
            var t = 0.0
            var debut = 0L
            while (t < fin) {
                val facteur = coroutineContext[MotionDurationScale]?.scaleFactor ?: 1f
                if (facteur <= 0f) break
                val maintenant = withFrameNanos { it }
                if (debut == 0L) debut = maintenant
                t = (maintenant - debut) / 1e9 / facteur
                ici = StyleDessine(entreStyles(avant, cible.j, 1.0) { cle ->
                    val p = temps[cle] ?: return@entreStyles 1.0
                    val u = t - p.getDouble(1)
                    when {
                        u < 0 -> 0.0
                        u >= p.getDouble(0) -> 1.0
                        else -> CubicBezierEasing(p.getDouble(2).toFloat(), p.getDouble(3).toFloat(), p.getDouble(4).toFloat(), p.getDouble(5).toFloat()).transform((u / p.getDouble(0)).toFloat()).toDouble()
                    }
                })
            }
        }
        ici = cible
    }
    return ici
}
`;
