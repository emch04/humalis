/**
 * Rendu Compose / Android des dégradés coniques, des dégradés répétés (linéaires et radiaux), de la répétition des tuiles,
 * du découpage sur le texte, des filtres (« filter », « backdrop-filter ») et des modes de fusion (« mix-blend-mode »)
 * pour les pages dessinées.
 */
export const EFFETS_DESSIN_KT = String.raw`
internal data class OmbreFiltreDessin(val x: Double, val y: Double, val f: Double, val c: Color)
internal data class FiltreDessin(
    val flou: Double? = null, val lumiere: Double? = null, val contraste: Double? = null,
    val gris: Double? = null, val saturation: Double? = null, val sepia: Double? = null,
    val teinte: Double? = null, val inverse: Double? = null, val opacite: Double? = null,
    val ombre: OmbreFiltreDessin? = null,
)

internal object FiltresEtFusionDessin {
    private fun couleurJson(v: Any?): Color? {
        val a = v as? JSONArray ?: return null
        if (a.length() < 4) return null
        return Color(a.optDouble(0).toFloat(), a.optDouble(1).toFloat(), a.optDouble(2).toFloat(), a.optDouble(3).toFloat())
    }

    fun lire(liste: JSONArray): List<FiltreDessin> = (0 until liste.length()).mapNotNull { i ->
        val o = liste.optJSONObject(i) ?: return@mapNotNull null
        fun n(cle: String): Double? = if (o.has(cle)) o.optDouble(cle) else null
        val ds = o.optJSONObject("ds")?.let { d ->
            OmbreFiltreDessin(d.optDouble("x", 0.0), d.optDouble("y", 0.0), d.optDouble("f", 0.0), couleurJson(d.opt("c")) ?: Color.Black)
        }
        FiltreDessin(n("b"), n("br"), n("ct"), n("gs"), n("sa"), n("sp"), n("hr"), n("iv"), n("op"), ds)
    }

    fun modeFusion(nom: String?): BlendMode? = when (nom) {
        "multiply" -> BlendMode.Multiply
        "screen" -> BlendMode.Screen
        "overlay" -> BlendMode.Overlay
        "darken", "plus-darker" -> BlendMode.Darken
        "lighten" -> BlendMode.Lighten
        "color-dodge" -> BlendMode.ColorDodge
        "color-burn" -> BlendMode.ColorBurn
        "hard-light" -> BlendMode.Hardlight
        "soft-light" -> BlendMode.Softlight
        "difference" -> BlendMode.Difference
        "exclusion" -> BlendMode.Exclusion
        "hue" -> BlendMode.Hue
        "saturation" -> BlendMode.Saturation
        "color" -> BlendMode.Color
        "luminosity" -> BlendMode.Luminosity
        "plus-lighter" -> BlendMode.Plus
        else -> null
    }

    fun matriceCouleur(etapes: List<FiltreDessin>): ColorFilter? {
        var touche = false
        var m = floatArrayOf(
            1f, 0f, 0f, 0f, 0f,
            0f, 1f, 0f, 0f, 0f,
            0f, 0f, 1f, 0f, 0f,
            0f, 0f, 0f, 1f, 0f,
        )
        fun empiler(n: FloatArray) {
            touche = true
            val r = FloatArray(20)
            for (i in 0..3) {
                for (j in 0..3) {
                    var s = 0f
                    for (k in 0..3) s += n[i * 5 + k] * m[k * 5 + j]
                    r[i * 5 + j] = s
                }
                var b = n[i * 5 + 4]
                for (k in 0..3) b += n[i * 5 + k] * m[k * 5 + 4]
                r[i * 5 + 4] = b
            }
            m = r
        }
        fun saturer(s: Float) = empiler(floatArrayOf(
            0.2126f + 0.7874f * s, 0.7152f - 0.7152f * s, 0.0722f - 0.0722f * s, 0f, 0f,
            0.2126f - 0.2126f * s, 0.7152f + 0.2848f * s, 0.0722f - 0.0722f * s, 0f, 0f,
            0.2126f - 0.2126f * s, 0.7152f - 0.7152f * s, 0.0722f + 0.9278f * s, 0f, 0f,
            0f, 0f, 0f, 1f, 0f,
        ))
        for (f in etapes) {
            f.lumiere?.let { k -> val v = k.toFloat(); empiler(floatArrayOf(v, 0f, 0f, 0f, 0f, 0f, v, 0f, 0f, 0f, 0f, 0f, v, 0f, 0f, 0f, 0f, 0f, 1f, 0f)) }
            f.contraste?.let { k -> val v = k.toFloat(); val d = 0.5f * (1f - v); empiler(floatArrayOf(v, 0f, 0f, 0f, d, 0f, v, 0f, 0f, d, 0f, 0f, v, 0f, d, 0f, 0f, 0f, 1f, 0f)) }
            f.gris?.let { g -> saturer((1.0 - g).toFloat()) }
            f.saturation?.let { s -> saturer(s.toFloat()) }
            f.sepia?.let { sp ->
                val q = (1.0 - sp).toFloat()
                empiler(floatArrayOf(
                    0.393f + 0.607f * q, 0.769f - 0.769f * q, 0.189f - 0.189f * q, 0f, 0f,
                    0.349f - 0.349f * q, 0.686f + 0.314f * q, 0.168f - 0.168f * q, 0f, 0f,
                    0.272f - 0.272f * q, 0.534f - 0.534f * q, 0.131f + 0.869f * q, 0f, 0f,
                    0f, 0f, 0f, 1f, 0f,
                ))
            }
            f.teinte?.let { deg ->
                val a = Math.toRadians(deg)
                val c = cos(a).toFloat(); val s = sin(a).toFloat()
                empiler(floatArrayOf(
                    0.213f + 0.787f * c - 0.213f * s, 0.715f - 0.715f * c - 0.715f * s, 0.072f - 0.072f * c + 0.928f * s, 0f, 0f,
                    0.213f - 0.213f * c + 0.143f * s, 0.715f + 0.285f * c + 0.140f * s, 0.072f - 0.072f * c - 0.283f * s, 0f, 0f,
                    0.213f - 0.213f * c - 0.787f * s, 0.715f - 0.715f * c + 0.715f * s, 0.072f + 0.928f * c + 0.072f * s, 0f, 0f,
                    0f, 0f, 0f, 1f, 0f,
                ))
            }
            f.inverse?.let { iv -> val k = (1.0 - 2.0 * iv).toFloat(); val d = iv.toFloat(); empiler(floatArrayOf(k, 0f, 0f, 0f, d, 0f, k, 0f, 0f, d, 0f, 0f, k, 0f, d, 0f, 0f, 0f, 1f, 0f)) }
            f.opacite?.let { op -> val k = op.toFloat(); empiler(floatArrayOf(1f, 0f, 0f, 0f, 0f, 0f, 1f, 0f, 0f, 0f, 0f, 0f, 1f, 0f, 0f, 0f, 0f, 0f, k, 0f)) }
        }
        if (!touche) return null
        for (i in 0..3) m[i * 5 + 4] *= 255f
        return ColorFilter.colorMatrix(ColorMatrix(m))
    }
}

internal object DegradesEtendusDessin {
    private fun stopsMonotones(paires: List<Pair<Color, Float>>): Pair<IntArray, FloatArray>? {
        if (paires.isEmpty()) return null
        if (paires.size == 1) {
            val c = paires[0].first.toArgb()
            return intArrayOf(c, c) to floatArrayOf(0f, 1f)
        }
        val locs = FloatArray(paires.size) { paires[it].second.coerceIn(0f, 1f) }
        val eps = 0.00002f
        for (i in 1 until locs.size) if (locs[i] <= locs[i - 1]) locs[i] = min(1f, locs[i - 1] + eps)
        for (i in locs.size - 2 downTo 0) if (locs[i] >= locs[i + 1]) locs[i] = max(0f, locs[i + 1] - eps)
        return IntArray(paires.size) { paires[it].first.toArgb() } to locs
    }

    private fun melanger(a: Color, b: Color, t: Float): Color {
        val k = t.coerceIn(0f, 1f)
        return Color(a.red + (b.red - a.red) * k, a.green + (b.green - a.green) * k, a.blue + (b.blue - a.blue) * k, a.alpha + (b.alpha - a.alpha) * k)
    }

    private fun stopsPeriodiques(arrets: List<ArretDessin>, longueur: Double, limite: Double, z: Double): Pair<IntArray, FloatArray>? {
        if (arrets.isEmpty() || limite <= 0.1) return null
        var avant = Double.NEGATIVE_INFINITY
        val places = arrets.map { a -> avant = max(avant, a.p * longueur + a.q * z); avant }
        val debut = places.first()
        val fin = places.last()
        val periode = fin - debut
        if (periode <= 0.1) {
            val c = arrets.last().c.toArgb()
            return intArrayOf(c, c) to floatArrayOf(0f, 1f)
        }
        val kMin = floor(-fin / periode).toInt() - 1
        val kMax = min(kMin + 256, kotlin.math.ceil((limite - debut) / periode).toInt() + 1)
        val bruts = ArrayList<Pair<Color, Double>>((kMax - kMin + 1) * places.size)
        for (k in kMin..kMax) {
            val dec = k * periode
            for (i in places.indices) bruts.add(arrets[i].c to (places[i] + dec))
        }
        val coupe = ArrayList<Pair<Color, Float>>()
        for (i in bruts.indices) {
            val cur = bruts[i]
            if (i > 0 && bruts[i - 1].second < 0.0 && cur.second >= 0.0) {
                val d = cur.second - bruts[i - 1].second
                coupe.add(melanger(bruts[i - 1].first, cur.first, if (d > 0.0) (-bruts[i - 1].second / d).toFloat() else 1f) to 0f)
            }
            if (cur.second in 0.0..limite) {
                coupe.add(cur.first to (cur.second / limite).toFloat())
            } else if (i > 0 && bruts[i - 1].second <= limite && cur.second > limite) {
                if (bruts[i - 1].second < limite) {
                    val d = cur.second - bruts[i - 1].second
                    coupe.add(melanger(bruts[i - 1].first, cur.first, ((limite - bruts[i - 1].second) / d).toFloat()) to 1f)
                }
                break
            }
        }
        return stopsMonotones(coupe)
    }

    fun pinceau(f: FondDessin, r: Rect, z: Double): Brush? {
        if (f.conique != null && f.arretsConique != null) {
            val cx = (r.left + r.width * f.conique[1] / 100.0 + f.conique[3] * z).toFloat()
            val cy = (r.top + r.height * f.conique[2] / 100.0 + f.conique[4] * z).toFloat()
            val (couleurs, places) = stopsMonotones(f.arretsConique.map { it.c to it.p.toFloat() }) ?: return null
            return object : ShaderBrush() {
                override fun createShader(size: Size): Shader = android.graphics.SweepGradient(cx, cy, couleurs, places).apply {
                    setLocalMatrix(android.graphics.Matrix().apply { setRotate((f.conique[0] - 90.0).toFloat(), cx, cy) })
                }
            }
        }
        if (f.lineaire != null && f.repete) {
            val a = Math.toRadians(f.angle)
            val longueur = max(0.1, abs(r.width * sin(a)) + abs(r.height * cos(a)))
            val (couleurs, places) = stopsPeriodiques(f.lineaire, longueur, longueur, z) ?: return null
            val dx = (sin(a) * longueur / 2.0).toFloat()
            val dy = (cos(a) * longueur / 2.0).toFloat()
            return object : ShaderBrush() {
                override fun createShader(size: Size): Shader = android.graphics.LinearGradient(
                    r.center.x - dx, r.center.y + dy, r.center.x + dx, r.center.y - dy,
                    couleurs, places, android.graphics.Shader.TileMode.CLAMP,
                )
            }
        }
        if (f.radial != null && f.arretsRadial != null && f.repete) {
            val cx = r.width * f.radial[0] / 100.0 + f.radial[4] * z
            val cy = r.height * f.radial[1] / 100.0 + f.radial[5] * z
            var rx = max(0.1, r.width * f.radial[2] / 100.0)
            var ry = max(0.1, r.height * f.radial[3] / 100.0)
            if (f.cercle) {
                val h = max(cx, r.width - cx); val v = max(cy, r.height - cy)
                rx = max(0.1, sqrt(h * h + v * v)); ry = rx
            }
            val echelleY = max(0.01, ry / rx)
            val dxMax = max(cx, r.width - cx)
            val dyMax = max(cy, r.height - cy) / echelleY
            val rMax = max(0.1, sqrt(dxMax * dxMax + dyMax * dyMax))
            val (couleurs, places) = stopsPeriodiques(f.arretsRadial, rx, rMax, z) ?: return null
            val centreX = (r.left + cx).toFloat()
            val centreY = (r.top + cy).toFloat()
            return object : ShaderBrush() {
                override fun createShader(size: Size): Shader = android.graphics.RadialGradient(
                    centreX, centreY, rMax.toFloat(), couleurs, places, android.graphics.Shader.TileMode.CLAMP,
                ).apply { setLocalMatrix(android.graphics.Matrix().apply { setScale(1f, echelleY.toFloat(), centreX, centreY) }) }
            }
        }
        return null
    }

    fun DrawScope.peindreTuiles(boite: Rect, cadre: Rect, rp: String?, peindreUn: DrawScope.(Rect) -> Unit) {
        if (cadre.width <= 0.5f || cadre.height <= 0.5f) return
        val repX = rp == "r" || rp == "x"
        val repY = rp == "r" || rp == "y"
        var x0 = cadre.left
        if (repX) {
            x0 = boite.left + ((x0 - boite.left) % cadre.width)
            if (x0 > boite.left) x0 -= cadre.width
        }
        var y0 = cadre.top
        if (repY) {
            y0 = boite.top + ((y0 - boite.top) % cadre.height)
            if (y0 > boite.top) y0 -= cadre.height
        }
        val xFin = if (repX) boite.right else x0 + cadre.width
        val yFin = if (repY) boite.bottom else y0 + cadre.height
        var py = y0; var ny = 0
        while (py < yFin && ny < 256) {
            var px = x0; var nx = 0
            while (px < xFin && nx < 256) {
                val c = Rect(px, py, px + cadre.width, py + cadre.height)
                if (c.overlaps(boite)) peindreUn(c)
                if (!repX) break
                px += cadre.width; nx++
            }
            if (!repY) break
            py += cadre.height; ny++
        }
    }

    fun DrawScope.peindreTexteDecoupe(s: StyleDessine, pose: androidx.compose.ui.text.TextLayoutResult, x: ContexteDessin, photos: Map<String, android.graphics.Bitmap?>, r: Rect) {
        if (r.width <= 0f || r.height <= 0f) return
        val forme = Path().apply { addRect(r) }
        drawIntoCanvas { toile ->
            toile.saveLayer(r, Paint())
            drawText(pose, color = Color.White)
            toile.saveLayer(r, Paint().apply { blendMode = BlendMode.SrcIn })
            with(PeintreDessin) { peindreFonds(s, r, x, forme, photos) }
            toile.restore()
            toile.restore()
        }
        if (s.encre.alpha > 0f) drawText(pose)
    }
}
`;