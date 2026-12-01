/** Les opérations exactes et binaires recopiées dans la bibliothèque Android. */
export const DECIMAUX_OCTETS_KT = String.raw`
private const val erreurPrecisionDecimale = "un décimal exact est limité à 28 chiffres et à 28 décimales."
private val syntaxeDecimale = Regex("([+-]?)([0-9]+)(?:\\.([0-9]+))?(?:[eE]([+-]?[0-9]+))?")
private val espacesDecimaux = Regex("[\\u0009-\\u000D\\u0020\\u00A0\\u1680\\u2000-\\u200A\\u2028\\u2029\\u202F\\u205F\\u3000\\uFEFF]")
private val milliersDecimaux = Regex("\\B(?=(?:[0-9]{3})+(?![0-9]))")

private fun decimalNormalise(v: BigDecimal): BigDecimal? {
    val reduit = v.stripTrailingZeros()
    if (reduit.scale() > 28 || reduit.precision() + maxOf(0, -reduit.scale()) > 28) return null
    return if (reduit.scale() < 0) reduit.setScale(0) else reduit
}

/** Chaque essai d'échelle part du résultat exact pour éviter un double arrondi. */
private fun arrondirDecimal(v: BigDecimal, diviseur: BigDecimal = BigDecimal.ONE, maximum: Int = 28): BigDecimal {
    if (diviseur.signum() == 0) throw ArithmeticException("division par zéro : le diviseur décimal est nul.")
    for (echelle in maximum downTo 0) {
        val candidat = v.divide(diviseur, echelle, RoundingMode.HALF_UP)
        decimalNormalise(candidat)?.let { return it }
    }
    throw ArithmeticException(erreurPrecisionDecimale)
}

/** L'écriture courte d'un nombre binaire qui redonne le même Double à la lecture. */
private fun ecritNombrePourDecimal(v: Double): String {
    if (!v.isFinite()) return ""
    val exact = BigDecimal(v)
    for (precision in 1..17) {
        val court = exact.round(MathContext(precision, RoundingMode.HALF_EVEN))
        if (court.toDouble() == v) return court.toString()
    }
    return v.toString()
}

/** « en decimal de » : conserve les chiffres du texte et traite les exposants avant de changer d'échelle. */
fun enDecimalHumalis(v: Any?): BigDecimal {
    if (v is BigDecimal) return v
    val ecrit = when (v) {
        is String -> v.replace(espacesDecimaux, "").replaceFirst(',', '.')
        is Double -> ecritNombrePourDecimal(v)
        is Number -> v.toString()
        else -> ""
    }
    val lu = syntaxeDecimale.matchEntire(ecrit)
        ?: throw IllegalArgumentException("« en decimal de » attend un nombre ou un texte décimal valide.")
    val (signe, entier, fraction, exposant) = lu.destructured
    val chiffres = (entier + fraction).trimStart('0')
    if (chiffres.isEmpty()) return BigDecimal.ZERO
    val decalage = if (exposant.isEmpty()) 0L else exposant.toLongOrNull() ?: throw ArithmeticException(erreurPrecisionDecimale)
    // Au-delà de la taille du texte et de la précision admise, le résultat déborde.
    val limite = entier.length.toLong() + fraction.length + 28
    if (decalage !in -limite..limite) throw ArithmeticException(erreurPrecisionDecimale)
    val echelle = fraction.length.toLong() - decalage
    val sansZeros = chiffres.trimEnd('0')
    val zeros = minOf(maxOf(0, echelle), (chiffres.length - sansZeros.length).toLong())
    val longueur = chiffres.length - zeros
    val echelleFinale = echelle - zeros
    if (echelleFinale > 28 || longueur + maxOf(0, -echelleFinale) > 28) throw ArithmeticException(erreurPrecisionDecimale)
    val exact = BigDecimal(BigInteger(signe + chiffres.take(longueur.toInt())), echelleFinale.toInt())
    return decimalNormalise(exact) ?: throw ArithmeticException(erreurPrecisionDecimale)
}

fun decimalDuServeurHumalis(v: Any?, strict: Boolean = false): BigDecimal? =
    if (v == null && !strict) null else enDecimalHumalis(v)

fun additionDecimaleHumalis(a: Any?, b: Any?): BigDecimal = arrondirDecimal((a as BigDecimal).add(b as BigDecimal))
fun soustractionDecimaleHumalis(a: Any?, b: Any?): BigDecimal = arrondirDecimal((a as BigDecimal).subtract(b as BigDecimal))
fun produitDecimalHumalis(a: Any?, b: Any?): BigDecimal = arrondirDecimal((a as BigDecimal).multiply(b as BigDecimal))

fun divisionDecimaleHumalis(a: Any?, b: Any?): BigDecimal = arrondirDecimal(a as BigDecimal, b as BigDecimal, 20)

fun comparerDecimauxHumalis(a: Any?, b: Any?): Double = (a as BigDecimal).compareTo(b as BigDecimal).toDouble()

fun trierDecimauxHumalis(v: Any?, decroissant: Boolean): List<BigDecimal> {
    val decimaux = liste(v).map { it as BigDecimal }
    return if (decroissant) decimaux.sortedDescending() else decimaux.sorted()
}

fun agregatDecimalHumalis(v: Any?, operation: Any?): BigDecimal {
    val decimaux = liste(v).map { it as BigDecimal }
    if (decimaux.isEmpty()) return BigDecimal.ZERO
    if (operation == "minimum") return decimaux.min()
    if (operation == "maximum") return decimaux.max()
    val total = decimaux.fold(BigDecimal.ZERO, BigDecimal::add)
    return when (operation) {
        "somme" -> arrondirDecimal(total)
        "moyenne" -> arrondirDecimal(total, BigDecimal.valueOf(decimaux.size.toLong()), 20)
        else -> throw IllegalArgumentException("agrégat décimal inconnu.")
    }
}

fun formaterDecimalHumalis(v: Any?, devise: Any? = null): String {
    val valeur = v as BigDecimal
    val unite = devise as? String
    val ecrit = if (unite.isNullOrEmpty()) valeur else valeur.setScale(if (unite == "FC") 0 else 2, RoundingMode.HALF_UP)
    val parties = ecrit.toPlainString().split('.', limit = 2)
    val montant = parties[0].replace(milliersDecimaux, "\u202f") + if (parties.size == 2) "," + parties[1] else ""
    return if (unite.isNullOrEmpty()) montant else montant + "\u00a0" + when (unite) {
        "EUR" -> "€"
        "USD" -> "$"
        else -> unite
    }
}

fun octetsDeHumalis(t: Any?): ByteArray {
    val codeur = Charsets.UTF_8.newEncoder().replaceWith(byteArrayOf(0xef.toByte(), 0xbf.toByte(), 0xbd.toByte()))
        .onMalformedInput(CodingErrorAction.REPLACE).onUnmappableCharacter(CodingErrorAction.REPLACE)
    val buffer = codeur.encode(CharBuffer.wrap(texte(t)))
    return ByteArray(buffer.remaining()).also { buffer.get(it) }
}

private fun donneesOctetsHumalis(v: Any?): ByteArray = v as? ByteArray ?: octetsDeHumalis(v)
private fun octetNonSigne(v: Byte): Int = v.toInt() and 255
private fun nombrePourOctets(v: Any?): Double = if (v is Number && v !is BigDecimal) v.toDouble() else Double.NaN

fun octetsDuServeurHumalis(v: Any?, strict: Boolean = false): ByteArray? {
    if (v == null && !strict) return null
    if (v is ByteArray) return v
    val erreur = "une suite d’octets en JSON contient des entiers de 0 à 255."
    val elements = v as? List<*> ?: throw IllegalArgumentException(erreur)
    return ByteArray(elements.size) { i ->
        val n = nombrePourOctets(elements[i])
        if (n != Math.floor(n) || n < 0 || n > 255) throw IllegalArgumentException(erreur)
        n.toInt().toByte()
    }
}

fun comparerOctetsHumalis(a: Any?, b: Any?): Double =
    if (a === b || (a is ByteArray && b is ByteArray && a.contentEquals(b))) 0.0 else 1.0

fun texteDesOctetsHumalis(v: Any?): String = try {
    Charsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(v as ByteArray)).toString()
} catch (_: CharacterCodingException) {
    throw IllegalArgumentException("« texte de » : les octets ne forment pas un texte UTF-8 valide.")
}

fun compterOctetsHumalis(v: Any?): Double = (v as ByteArray).size.toDouble()

fun elementOctetsHumalis(position: Any?, v: Any?): Double {
    val octets = v as ByteArray
    val rang = nombrePourOctets(position)
    if (rang != Math.floor(rang) || rang < 1 || rang > octets.size) {
        throw IndexOutOfBoundsException("« element … de » : la position dans les octets est hors des bornes.")
    }
    return octetNonSigne(octets[rang.toInt() - 1]).toDouble()
}
`;
