/**
 * Un graphique dans une page « dessinee pour » : la géométrie du site (commun/graphique/moteur.ts, calculerGraphique) en Kotlin,
 * comparée au site par un essai, puis chaque forme dessinée avec le style que le CSS donne à sa partie
 * (« .courbe .humalis-graphique-courbe { stroke: … } »).
 */
export const GEOMETRIE_GRAPHIQUE_KT = String.raw`// Produit par Humalis : la géométrie des graphiques, la même que sur le site.
package PAQUET

import java.math.BigDecimal
import java.math.MathContext
import java.math.RoundingMode
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.log10
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin

/** Une forme : une ligne (x, y, x2, y2), un texte, un rect (x, y, l, h), un cercle (x, y, r) ou un chemin (ses ordres et leurs nombres). */
class FormeGraphe(val type: String, val role: String, val couleur: String = "", val x: Double = 0.0, val y: Double = 0.0, val x2: Double = 0.0, val y2: Double = 0.0, val texte: String = "", val ancre: String = "start", val d: List<Any> = emptyList())
class RepereGraphe(val nom: String, val couleur: String, val repere: String)
class Graphe(val largeur: Double, val hauteur: Double) {
    val taille = 14.0
    var vide = false
    val formes = mutableListOf<FormeGraphe>()
    val legende = mutableListOf<RepereGraphe>()
    var entetes = listOf<String>()
    var lignes = listOf<List<String>>()
}
class SerieGraphe(val nom: String, val valeurs: List<Double?>, val couleur: String = "")

object GeometrieGraphique {
    private val PALETTE = listOf("bleu", "orange", "vert", "violet", "rose", "gris")
    private val REPERES = listOf("rond", "carre", "triangle", "losange")
    private const val TAILLE = 14.0
    private const val CARACTERE = TAILLE * 0.62

    private fun arrondir(n: Double) = floor(n * 100 + 0.5) / 100
    private fun graduations(mini: Double, maxi: Double, entiers: Boolean): List<Double> {
        val haut = if (maxi == mini) mini + 1 else maxi
        val brut = (haut - mini) / 5
        val puissance = 10.0.pow(floor(log10(brut)))
        val rapport = brut / puissance
        val pas = max(if (entiers) 1.0 else 0.0, (if (rapport <= 1) 1 else if (rapport <= 2) 2 else if (rapport <= 5) 5 else 10) * puissance)
        return (floor(mini / pas + 1e-9).toInt()..ceil(haut / pas - 1e-9).toInt()).map { BigDecimal(it * pas).round(MathContext(12, RoundingMode.HALF_EVEN)).toDouble() }
    }
    private fun raccourcir(t: String, maximum: Int) = if (t.length > maximum) t.take(maximum - 1) + "…" else t
    private fun pourcentage(part: Double) = floor(part * 100 + 0.5).toInt().toString() + "\u00a0%"

    fun repere(forme: String, x: Double, y: Double, couleur: String): FormeGraphe {
        if (forme == "rond") return FormeGraphe("cercle", "repere", couleur, arrondir(x), arrondir(y), 4.5)
        if (forme == "carre") return FormeGraphe("rect", "repere", couleur, arrondir(x - 4), arrondir(y - 4), 8.0, 8.0)
        val coins = if (forme == "triangle") listOf(0.0 to -5.5, 5.5 to 4.5, -5.5 to 4.5) else listOf(0.0 to -5.5, 5.5 to 0.0, 0.0 to 5.5, -5.5 to 0.0)
        return FormeGraphe("chemin", "repere", couleur, d = coins.flatMapIndexed { i, (dx, dy) -> listOf(if (i == 0) "M" else "L", arrondir(x + dx), arrondir(y + dy)) } + "Z")
    }

    /** Les suites de valeurs présentes : une valeur qui manque coupe la courbe. */
    private fun suites(valeurs: List<Double?>, x: (Int) -> Double, y: (Double) -> Double): List<List<Pair<Double, Double>>> {
        val lues = mutableListOf(mutableListOf<Pair<Double, Double>>())
        valeurs.forEachIndexed { i, v -> if (v == null) lues += mutableListOf<Pair<Double, Double>>() else lues.last() += arrondir(x(i)) to arrondir(y(v)) }
        return lues.filter { it.size > 1 }
    }

    /** Une courbe arrondie qui passe par chaque point et ne dépasse jamais ses voisins. */
    private fun courbeDouce(p: List<Pair<Double, Double>>): List<Any> {
        val n = p.size
        val pentes = p.zipWithNext { a, b -> (b.second - a.second) / (b.first - a.first) }
        fun signe(v: Double) = if (v < 0) -1.0 else 1.0
        val t = DoubleArray(n)
        for (i in 1 until n - 1) t[i] = (signe(pentes[i - 1]) + signe(pentes[i])) * minOf(abs(pentes[i - 1]), abs(pentes[i]), abs(pentes[i - 1] + pentes[i]) / 4)
        if (n == 2) t.fill(pentes[0]) else { t[0] = (3 * pentes[0] - t[1]) / 2; t[n - 1] = (3 * pentes[n - 2] - t[n - 2]) / 2 }
        val d = mutableListOf<Any>("M", p[0].first, p[0].second)
        for (i in 0 until n - 1) {
            val (x0, y0) = p[i]
            val (x1, y1) = p[i + 1]
            val tiers = (x1 - x0) / 3
            d.addAll(listOf("C", arrondir(x0 + tiers), arrondir(y0 + tiers * t[i]), arrondir(x1 - tiers), arrondir(y1 - tiers * t[i + 1]), x1, y1))
        }
        return d
    }

    fun calculer(genre: String, etiquettes: List<String>, series: List<SerieGraphe>, proportions: Pair<Double, Double>?, douce: Boolean, formater: (Double) -> String, largeur: Double, nomEtiquettes: String = "Libellé", nomPart: String = "Part"): Graphe {
        val (pl, ph) = proportions ?: if (largeur >= 640) 16.0 to 9.0 else 4.0 to 3.0
        val g = Graphe(largeur, floor(largeur * ph / pl + 0.5))
        val couleurs = series.mapIndexed { i, s -> s.couleur.ifEmpty { PALETTE[i % PALETTE.size] } }
        val reperes = series.indices.map { REPERES[it % REPERES.size] }
        val valeurs = series.map { s -> etiquettes.indices.map { i -> s.valeurs.getOrNull(i)?.takeIf { it.isFinite() } } }
        val libelles = etiquettes.mapIndexed { i, e -> e.ifEmpty { (i + 1).toString() } }
        if (genre == "camembert") return camembert(g, series.firstOrNull()?.nom ?: "", libelles, valeurs.firstOrNull() ?: emptyList(), formater, nomEtiquettes, nomPart)
        g.entetes = listOf(nomEtiquettes) + series.map { it.nom }
        g.lignes = libelles.mapIndexed { i, l -> listOf(l) + valeurs.map { v -> v[i]?.let(formater) ?: "—" } }
        val presentes = valeurs.flatten().filterNotNull()
        if (presentes.none { it != 0.0 }) { g.vide = true; return g }
        if (series.size > 1) series.forEachIndexed { i, s -> g.legende += RepereGraphe(s.nom, couleurs[i], reperes[i]) }
        // L'axe des valeurs commence à zéro, jamais tronqué.
        val echelle = graduations(min(0.0, presentes.min()), max(0.0, presentes.max()), presentes.all { it == floor(it) })
        val textes = echelle.map(formater)
        val gauche = textes.maxOf { it.length } * CARACTERE + 14
        val droite = largeur - 12
        val bas = g.hauteur - TAILLE - 16
        val y = { v: Double -> bas - ((v - echelle.first()) / (echelle.last() - echelle.first())) * (bas - 12) }
        echelle.forEachIndexed { i, v ->
            g.formes += FormeGraphe("ligne", "grille", x = arrondir(gauche), y = arrondir(y(v)), x2 = arrondir(droite), y2 = arrondir(y(v)))
            g.formes += FormeGraphe("texte", "graduation", x = arrondir(gauche - 8), y = arrondir(y(v) + TAILLE * 0.35), texte = textes[i], ancre = "end")
        }
        g.formes += FormeGraphe("ligne", "axe", x = arrondir(gauche), y = arrondir(y(0.0)), x2 = arrondir(droite), y2 = arrondir(y(0.0)))
        // Les libellés : on en saute selon la place estimée.
        val bande = (droite - gauche) / etiquettes.size
        val x = { i: Int -> gauche + (i + 0.5) * bande }
        val saut = max(1, ceil((min(14, libelles.maxOf { it.length }) * CARACTERE + 10) / bande).toInt())
        libelles.forEachIndexed { i, l -> if (i % saut == 0) g.formes += FormeGraphe("texte", "etiquette", x = arrondir(x(i)), y = g.hauteur - 8, texte = raccourcir(l, 14), ancre = "middle") }
        if (genre == "barres") {
            val groupe = bande * 0.7
            val barre = groupe / series.size
            val ecart = if (series.size > 1) min(2.0, barre * 0.1) else 0.0
            valeurs.forEachIndexed { k, serie ->
                serie.forEachIndexed { i, v ->
                    if (v == null) return@forEachIndexed
                    val debut = gauche + i * bande + (bande - groupe) / 2 + k * barre
                    val dessus = min(y(v), y(0.0))
                    g.formes += FormeGraphe("rect", "barre", couleurs[k], arrondir(debut + ecart / 2), arrondir(dessus), arrondir(barre - ecart), arrondir(abs(y(v) - y(0.0))))
                    if (series.size > 1) g.formes += repere(reperes[k], debut + barre / 2, dessus - 9, couleurs[k])
                }
            }
            return g
        }
        val traces = valeurs.map { suites(it, x, y) }
        // « courbe douce et remplie » : les fonds d'abord, sous tous les traits, jusqu'à la ligne de zéro.
        if (douce) traces.forEachIndexed { k, l -> for (p in l) { val zero = arrondir(y(0.0)); g.formes += FormeGraphe("chemin", "aire", couleurs[k], d = courbeDouce(p) + listOf<Any>("L", p.last().first, zero, "L", p.first().first, zero, "Z")) } }
        traces.forEachIndexed { k, l ->
            for (p in l) g.formes += FormeGraphe("chemin", "courbe", couleurs[k], d = if (douce) courbeDouce(p) else p.flatMapIndexed { i, (a, b) -> listOf(if (i == 0) "M" else "L", a, b) })
            valeurs[k].forEachIndexed { i, v -> if (v != null) g.formes += repere(reperes[k], x(i), y(v), couleurs[k]) }
        }
        return g
    }

    /** Le camembert : une part par valeur positive, depuis le haut, dans le sens des aiguilles d'une montre. */
    private fun camembert(g: Graphe, nom: String, libelles: List<String>, valeurs: List<Double?>, formater: (Double) -> String, nomEtiquettes: String, nomPart: String): Graphe {
        val total = valeurs.sumOf { max(0.0, it ?: 0.0) }
        fun part(v: Double?) = if (v != null && v > 0) pourcentage(v / total) else null
        g.entetes = listOf(nomEtiquettes, nom, nomPart)
        g.lignes = libelles.mapIndexed { i, l -> listOf(l, valeurs[i]?.let(formater) ?: "—", part(valeurs[i]) ?: "—") }
        if (total <= 0) { g.vide = true; return g }
        val cx = g.largeur / 2
        val cy = g.hauteur / 2
        val place = libelles.indices.maxOf { (raccourcir(libelles[it], 12) + " " + (part(valeurs[it]) ?: "")).length } * TAILLE * 0.5 + 14
        val r = arrondir(max(30.0, min(cy - TAILLE - 6, cx - place)))
        fun point(a: Double) = listOf(arrondir(cx + r * cos(a)), arrondir(cy + r * sin(a)))
        var angle = -Math.PI / 2
        var rang = 0
        valeurs.forEachIndexed { i, v ->
            if (v == null || v <= 0) return@forEachIndexed
            val couleur = PALETTE[rang++ % PALETTE.size]
            val fin = angle + v / total * 2 * Math.PI
            fun arc(grand: Double, a: Double) = listOf<Any>("A", r, r, 0.0, grand, 1.0) + point(a)
            g.formes += FormeGraphe("chemin", "part", couleur, d = if (v == total) listOf<Any>("M") + point(-Math.PI / 2) + arc(1.0, Math.PI / 2) + arc(1.0, -Math.PI / 2) + "Z"
                else listOf<Any>("M", arrondir(cx), arrondir(cy), "L") + point(angle) + arc(if (fin - angle > Math.PI) 1.0 else 0.0, fin) + "Z")
            val milieu = (angle + fin) / 2
            g.formes += FormeGraphe("texte", "part", x = arrondir(cx + (r + 10) * cos(milieu)), y = arrondir(cy + (r + 10) * sin(milieu) + TAILLE * 0.35), texte = raccourcir(libelles[i], 12) + " " + part(v), ancre = if (cos(milieu) >= -1e-9) "start" else "end")
            g.legende += RepereGraphe(libelles[i], couleur, "carre")
            angle = fin
        }
        return g
    }
}
`;

export const GRAPHIQUE_DESSINE_KT = String.raw`// Produit par Humalis : les graphiques des pages dessinées, avec la géométrie du site et le style de chaque partie.
package PAQUET

import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.Density
import kotlin.math.atan2
import kotlin.math.floor
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.sqrt

@Composable
fun GraphiqueDessine(boite: StyleDessine, genre: String, titre: String, description: String, etiquettes: List<String>, series: List<SerieGraphe>, styles: Map<String, StyleDessine>, devise: String? = null, proportions: Pair<Double, Double>? = null, adoucie: Boolean = false, nomEtiquettes: String? = null, modifier: Modifier = Modifier) {
    val z = LocalContexteDessin.current.z
    val ecrire: (Double) -> String = { v -> if (devise != null) formaterArgent(v, devise) else formaterNombre(v) }
    val libelleEntete = nomEtiquettes ?: "Libellé"
    val partEntete = "Part"
    // Le dessin d'une largeur, gardé tant que les données et la langue ne changent pas.
    val gardes = remember(genre, etiquettes, series.map { it.nom to it.valeurs }, proportions, adoucie, libelleEntete, partEntete, ecrire(1.5)) { HashMap<Pair<Double, Pair<Double, Double>?>, Graphe>() }
    fun calculer(unites: Double, p: Pair<Double, Double>?) = gardes.getOrPut(unites to p) { GeometrieGraphique.calculer(genre, etiquettes, series, p, adoucie, ecrire, unites, libelleEntete, partEntete) }
    // Sous 34rem, le site prend le dessin étroit, si le CSS le laisse voir.
    fun etroit(large: Double): Boolean {
        val petit = large / z <= 544
        fun montre(cle: String) = styles[if (petit) cle + "@etroit" else cle]?.absent != true
        return !montre("large") && montre("etroit")
    }
    fun graphe(large: Double): Graphe {
        if (!etroit(large)) return calculer(640.0, proportions)
        val base = calculer(400.0, proportions)
        val place = floor(large / z)
        // Plus de place élargit le dessin étroit : son texte et sa hauteur ne changent pas.
        return if (place > 400) calculer(place, place to base.hauteur) else base
    }
    val mesureur = rememberTextMeasurer(16)
    var ouvert by remember { mutableStateOf(false) }
    // Rien à montrer : le même message que sur le site, à la place du dessin.
    if (calculer(640.0, proportions).vide) {
        val vide = styles["vide"] ?: StyleDessine.racine
        return BoiteDessinee(boite, modifier) { BoiteDessinee(vide, Modifier.semantics { contentDescription = titre }) { TexteDessine(vide, "Aucune donnée à afficher.") } }
    }
    BoiteDessinee(boite, modifier) {
        ProportionDessinee({ l -> graphe(l).let { l * it.hauteur / it.largeur } }, listOf(styles, gardes), Modifier.semantics { contentDescription = titre + ". " + description; role = Role.Image }.drawBehind {
            val g = graphe(size.width.toDouble())
            if (g.vide) return@drawBehind
            val cle = if (etroit(size.width.toDouble())) "e" else "l"
            for (f in g.formes) forme(f, g, cle, (size.width / g.largeur).toFloat(), styles, mesureur)
        })
        val g = calculer(640.0, proportions)
        val legende = styles["legende"]
        if (g.legende.size > 1 && legende != null && !legende.absent) BoiteDessinee(styles["legende-liste"] ?: StyleDessine.racine) {
            for (l in g.legende) BoiteDessinee(legende) {
                val teinte = styles["l:repere:" + l.couleur]?.remplissage ?: legende.encre
                BoiteDessinee(pastille, Modifier.drawBehind { repereLegende(l.repere, teinte) })
                TexteDessine(legende, l.nom)
            }
        }
        val resume = styles["resume"]
        val donnees = styles["donnees"]
        if (resume != null && donnees != null && !donnees.absent) BoiteDessinee(donnees) {
            BoutonDessine(resume, { ouvert = !ouvert }, enfonce = ouvert) { TexteDessine(resume, "Voir les données") }
            if (ouvert) OrdinaireDessine(styles["table"] ?: StyleDessine.racine) { TableauHumalis("", g.entetes, g.lignes) }
        }
    }
}
private val pastille = StyleDessine.lire("{\"d\":\"block\",\"ix\":true,\"la\":{\"p\":13.6},\"ha\":{\"p\":13.6},\"fs\":0}")

/** Le repère d'une série dans la légende : sa forme (rond, carré, triangle ou losange) et sa couleur. */
private fun DrawScope.repereLegende(forme: String, teinte: Color) {
    val k = minOf(size.width, size.height) / 12f
    val f = GeometrieGraphique.repere(forme, 6.0, 6.0, "")
    when (f.type) {
        "cercle" -> drawCircle(teinte, f.x2.toFloat() * k, Offset(f.x.toFloat() * k, f.y.toFloat() * k))
        "rect" -> drawRect(teinte, Offset(f.x.toFloat() * k, f.y.toFloat() * k), Size(f.x2.toFloat() * k, f.y2.toFloat() * k))
        else -> drawPath(chemin(f.d, k), teinte)
    }
}

private fun DrawScope.forme(f: FormeGraphe, g: Graphe, cle: String, k: Float, styles: Map<String, StyleDessine>, mesureur: TextMeasurer) {
    val s = styles[cle + ":" + f.role + ":" + f.couleur] ?: styles[cle + ":" + f.role]
    if (s?.absent == true) return
    val opacite = (s?.opacite ?: 1.0).toFloat()
    if (opacite <= 0f || s?.cache == true) return
    val encre = s?.encre ?: Color.Black
    val trait = s?.contourTrait ?: encre
    val plein = s?.remplissage
    val epaisseur = (s?.epaisseurTrait ?: 1.0).toFloat() * (if (s?.traitFixe == true) density else k)
    fun p(x: Double, y: Double) = Offset(x.toFloat() * k, y.toFloat() * k)
    when (f.type) {
        "ligne" -> drawLine(trait, p(f.x, f.y), p(f.x2, f.y2), epaisseur, alpha = opacite)
        "texte" -> {
            val style = (s ?: StyleDessine.racine.avec("t" to g.taille)).avec("li" to null, "lp" to null).ecriture(k.toDouble()).copy(color = plein ?: encre)
            val t = mesureur.measure(f.texte, style, maxLines = 1, softWrap = false, density = Density(1f, 1f))
            val decale = when (f.ancre) { "end" -> t.size.width.toFloat(); "middle" -> t.size.width / 2f; else -> 0f }
            drawText(t, topLeft = p(f.x, f.y) - Offset(decale, t.firstBaseline), alpha = opacite)
        }
        "rect" -> drawRect(plein ?: trait, p(f.x, f.y), Size(f.x2.toFloat() * k, f.y2.toFloat() * k), opacite)
        "cercle" -> drawCircle(plein ?: trait, f.x2.toFloat() * k, p(f.x, f.y), opacite)
        else -> {
            val c = chemin(f.d, k)
            if (f.role == "aire") {
                // Le fond d'une courbe remplie : sa couleur, qui s'efface jusqu'à zéro ; un « fill » écrit dans le CSS passe avant.
                val teinte = styles[cle + ":fondu:" + f.couleur]?.remplissage ?: styles[cle + ":courbe:" + f.couleur]?.contourTrait ?: encre
                val b = c.getBounds()
                if (plein != null) drawPath(c, plein, opacite) else drawPath(c, Brush.verticalGradient(listOf(teinte.copy(alpha = teinte.alpha * 0.28f), teinte.copy(alpha = 0f)), b.top, b.bottom), opacite)
            } else if (f.role == "courbe") {
                if (plein != null) drawPath(c, plein, opacite)
                drawPath(c, trait, opacite, Stroke(epaisseur, cap = StrokeCap.Round, join = StrokeJoin.Round))
            } else {
                drawPath(c, plein ?: trait, opacite)
                s?.contourTrait?.let { drawPath(c, it, opacite, Stroke(epaisseur)) }
            }
        }
    }
}

/** Un chemin de la géométrie : M, L, C (courbe), A (arc de cercle) et Z, à l'échelle k. */
private fun chemin(d: List<Any>, k: Float): Path {
    val c = Path()
    var i = 0
    var x = 0f
    var y = 0f
    fun n() = (d[i++] as Double).toFloat()
    while (i < d.size) when (d[i++]) {
        "M" -> { x = n() * k; y = n() * k; c.moveTo(x, y) }
        "L" -> { x = n() * k; y = n() * k; c.lineTo(x, y) }
        "C" -> { val a = n() * k; val b = n() * k; val e = n() * k; val f = n() * k; x = n() * k; y = n() * k; c.cubicTo(a, b, e, f, x, y) }
        "A" -> {
            val r = n() * k
            n(); n()
            val grand = n() != 0f
            val sens = n() != 0f
            val fx = n() * k
            val fy = n() * k
            // Le centre de l'arc : sur la médiatrice des deux points, du côté que donnent les deux drapeaux.
            val corde = max(0.0001f, hypot(fx - x, fy - y))
            val h = sqrt(max(0f, r * r - corde * corde / 4)) * (if (grand == sens) -1 else 1)
            val cx = (x + fx) / 2 - (fy - y) / corde * h
            val cy = (y + fy) / 2 + (fx - x) / corde * h
            val de = Math.toDegrees(atan2(y - cy, x - cx).toDouble()).toFloat()
            var tour = Math.toDegrees(atan2(fy - cy, fx - cx).toDouble()).toFloat() - de
            if (sens && tour <= 0) tour += 360f else if (!sens && tour >= 0) tour -= 360f
            c.arcTo(androidx.compose.ui.geometry.Rect(cx - r, cy - r, cx + r, cy + r), de, tour, false)
            x = fx; y = fy
        }
        else -> c.close()
    }
    return c
}
`;
