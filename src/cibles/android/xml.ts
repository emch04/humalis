/** Les éléments XML en Kotlin et leur lecture avec XmlPullParser. */
export const XML_KT = String.raw`// Produit par Humalis : les éléments XML, leur lecture et leur écriture.
package PAQUET

import android.util.Xml
import androidx.compose.runtime.mutableStateOf
import java.io.IOException
import java.io.StringReader
import java.lang.ref.WeakReference
import org.xmlpull.v1.XmlPullParser
import org.xmlpull.v1.XmlPullParserException

/** Un élément XML garde les morceaux de texte entre ses enfants. */
internal class ElementXmlHumalis(val nom: String) {
    val attributs = linkedMapOf<String, String>()
    private val revision = mutableStateOf(0)
    private val morceaux = mutableListOf<Any>()
    val contenu: List<Any>
        get() {
            revision.value
            return morceaux
        }
    var parent: WeakReference<ElementXmlHumalis>? = null
        private set

    fun ajouter(enfant: ElementXmlHumalis, notifier: Boolean = false) {
        enfant.parent = WeakReference(this)
        morceaux.add(enfant)
        if (notifier) revision.value++
    }

    fun ajouterTexte(texte: String) {
        morceaux.add(texte)
    }

    fun copie(): ElementXmlHumalis {
        val resultat = ElementXmlHumalis(nom)
        resultat.attributs.putAll(attributs)
        for (morceau in contenu) {
            if (morceau is ElementXmlHumalis) resultat.ajouter(morceau.copie())
            else resultat.ajouterTexte(morceau as String)
        }
        return resultat
    }

    override fun toString(): String = XmlHumalis.texte(this, 0.0)
}

internal object XmlHumalis {
    private const val profondeurMaximale = 256
    private const val debutNom = """:A-Z_a-z\x{00C0}-\x{00D6}\x{00D8}-\x{00F6}\x{00F8}-\x{02FF}\x{0370}-\x{037D}\x{037F}-\x{1FFF}\x{200C}-\x{200D}\x{2070}-\x{218F}\x{2C00}-\x{2FEF}\x{3001}-\x{D7FF}\x{F900}-\x{FDCF}\x{FDF0}-\x{FFFD}\x{10000}-\x{EFFFF}"""
    private val nomValide = Regex("""[$debutNom][$debutNom.0-9\x{00B7}\x{0300}-\x{036F}\x{203F}-\x{2040}-]*""")

    private fun erreur(ligne: Double, raison: String): ErreurHumalis = ErreurHumalis("ligne #{ligne.toInt()} : $raison.")
    private fun element(valeur: Any?, ligne: Double): ElementXmlHumalis =
        valeur as? ElementXmlHumalis ?: throw erreur(ligne, "un élément XML est attendu")
    private fun chaine(valeur: Any?, ligne: Double): String =
        valeur as? String ?: throw erreur(ligne, "un texte est attendu")

    private fun verifierTexte(texte: String, ligne: Double) {
        var indice = 0
        while (indice < texte.length) {
            val caractere = texte.codePointAt(indice)
            when (caractere) {
                9, 10, 13, in 0x20..0xD7FF, in 0xE000..0xFFFD, in 0x10000..0x10FFFF -> Unit
                else -> throw erreur(ligne, "un caractère est interdit en XML")
            }
            indice += Character.charCount(caractere)
        }
    }

    private fun verifierNom(nom: String, ligne: Double) {
        if (!nomValide.matches(nom)) throw erreur(ligne, "nom XML invalide « $nom »")
    }

    private fun verifierSansDoctype(texte: String, ligne: Double) {
        var i = 0
        while (i < texte.length) {
            val debut = texte.indexOf('<', i)
            if (debut < 0) return
            if (texte.startsWith("<!--", debut)) {
                val fin = texte.indexOf("-->", debut + 4)
                if (fin < 0) return
                i = fin + 3
            } else if (texte.startsWith("<![CDATA[", debut)) {
                val fin = texte.indexOf("]]>", debut + 9)
                if (fin < 0) return
                i = fin + 3
            } else if (texte.startsWith("<?", debut)) {
                val fin = texte.indexOf("?>", debut + 2)
                if (fin < 0) return
                i = fin + 2
            } else if (texte.startsWith("<!DOCTYPE", debut)) {
                throw erreur(ligne, "DOCTYPE est interdit en XML")
            } else {
                var j = debut + 1
                var guillemet: Char = '\u0000'
                while (j < texte.length) {
                    val c = texte[j]
                    if (guillemet != '\u0000') {
                        if (c == guillemet) guillemet = '\u0000'
                    } else if (c == '"' || c == '\'') {
                        guillemet = c
                    } else if (c == '>') {
                        j++
                        break
                    }
                    j++
                }
                i = j
            }
        }
    }

    fun lire(valeur: Any?, ligne: Double): ElementXmlHumalis {
        val texte = chaine(valeur, ligne)
        verifierTexte(texte, ligne)
        verifierSansDoctype(texte, ligne)
        val pile = ArrayList<ElementXmlHumalis>()
        var racine: ElementXmlHumalis? = null
        try {
            val lecteur = Xml.newPullParser()
            lecteur.setFeature(XmlPullParser.FEATURE_PROCESS_NAMESPACES, false)
            lecteur.setFeature(XmlPullParser.FEATURE_PROCESS_DOCDECL, false)
            lecteur.setInput(StringReader(texte.removePrefix("\uFEFF")))
            while (true) {
                when (val evenement = lecteur.nextToken()) {
                    XmlPullParser.END_DOCUMENT -> break
                    XmlPullParser.DOCDECL -> throw erreur(ligne, "DOCTYPE est interdit en XML")
                    XmlPullParser.START_TAG -> {
                        if (pile.size >= profondeurMaximale) throw erreur(ligne, "la profondeur du XML dépasse 256 éléments")
                        val element = ElementXmlHumalis(lecteur.name)
                        verifierNom(element.nom, ligne)
                        for (indice in 0 until lecteur.attributeCount) {
                            val nom = lecteur.getAttributeName(indice)
                            val contenu = lecteur.getAttributeValue(indice)
                            verifierNom(nom, ligne)
                            verifierTexte(contenu, ligne)
                            if (element.attributs.put(nom, contenu) != null) {
                                throw erreur(ligne, "attribut XML répété « $nom »")
                            }
                        }
                        val parent = pile.lastOrNull()
                        if (parent != null) parent.ajouter(element)
                        else if (racine == null) racine = element
                        else throw erreur(ligne, "le XML contient plusieurs éléments à la racine")
                        pile.add(element)
                    }
                    XmlPullParser.END_TAG -> pile.removeAt(pile.lastIndex)
                    XmlPullParser.ENTITY_REF, XmlPullParser.CDSECT, XmlPullParser.TEXT, XmlPullParser.IGNORABLE_WHITESPACE -> {
                        val morceau = lecteur.text ?: throw erreur(ligne, "une référence XML est inconnue")
                        verifierTexte(morceau, ligne)
                        val parent = pile.lastOrNull()
                        if (parent != null) parent.ajouterTexte(morceau)
                        else if (evenement == XmlPullParser.CDSECT || evenement == XmlPullParser.ENTITY_REF ||
                            morceau.any { it !in " \t\r\n" }) {
                            throw erreur(ligne, "du texte se trouve hors de la racine XML")
                        }
                    }
                }
            }
        } catch (_: XmlPullParserException) {
            throw erreur(ligne, "le texte ne forme pas un document XML valide")
        } catch (_: IOException) {
            throw erreur(ligne, "le texte XML est illisible")
        } catch (_: IllegalArgumentException) {
            throw erreur(ligne, "le texte ne forme pas un document XML valide")
        }
        if (pile.isNotEmpty()) throw erreur(ligne, "un élément XML est resté ouvert")
        return racine ?: throw erreur(ligne, "le texte ne contient aucun élément XML")
    }

    fun creer(nomBrut: Any?, texteBrut: Any?, pairesBrutes: Any?, ligne: Double): ElementXmlHumalis {
        val nom = chaine(nomBrut, ligne)
        verifierNom(nom, ligne)
        val resultat = ElementXmlHumalis(nom)
        val paires = pairesBrutes as? List<*> ?: throw erreur(ligne, "des attributs XML sont attendus")
        for (paire in paires) {
            if (paire !is List<*> || paire.size != 2) throw erreur(ligne, "un attribut XML attend un nom et un texte")
            val cle = chaine(paire[0], ligne)
            val valeur = chaine(paire[1], ligne)
            verifierNom(cle, ligne)
            verifierTexte(valeur, ligne)
            if (resultat.attributs.put(cle, valeur) != null) throw erreur(ligne, "attribut XML répété « $cle »")
        }
        if (texteBrut != null) {
            val texte = chaine(texteBrut, ligne)
            verifierTexte(texte, ligne)
            resultat.ajouterTexte(texte)
        }
        return resultat
    }

    fun nom(valeur: Any?, ligne: Double): String = element(valeur, ligne).nom
    fun enfants(valeur: Any?, ligne: Double): List<ElementXmlHumalis> =
        element(valeur, ligne).contenu.filterIsInstance<ElementXmlHumalis>()

    fun enfantsNom(nom: Any?, valeur: Any?, ligne: Double): List<ElementXmlHumalis> {
        val cle = chaine(nom, ligne)
        return enfants(valeur, ligne).filter { it.nom == cle }
    }

    fun premierEnfant(nom: Any?, valeur: Any?, ligne: Double): ElementXmlHumalis? {
        val cle = chaine(nom, ligne)
        return enfants(valeur, ligne).firstOrNull { it.nom == cle }
    }

    fun attribut(nom: Any?, valeur: Any?, ligne: Double): String? = element(valeur, ligne).attributs[chaine(nom, ligne)]
    fun aAttribut(valeur: Any?, nom: Any?, ligne: Double): Boolean = attribut(nom, valeur, ligne) != null

    fun texte(valeur: Any?, ligne: Double): String = buildString {
        fun lireTexte(courant: ElementXmlHumalis) {
            for (morceau in courant.contenu) {
                if (morceau is ElementXmlHumalis) lireTexte(morceau)
                else append(morceau as String)
            }
        }
        lireTexte(element(valeur, ligne))
    }

    fun ajouter(enfantBrut: Any?, parentBrut: Any?, ligne: Double) {
        val enfant = element(enfantBrut, ligne)
        val parent = element(parentBrut, ligne)
        var profondeur = 1
        var courant: ElementXmlHumalis? = parent
        while (courant != null) {
            if (courant === enfant) throw erreur(ligne, "ajouter cet élément XML créerait une boucle")
            profondeur++
            courant = courant.parent?.get()
        }
        fun verifier(element: ElementXmlHumalis, niveau: Int) {
            if (niveau > profondeurMaximale) throw erreur(ligne, "la profondeur du XML dépasse 256 éléments")
            for (descendant in enfants(element, ligne)) verifier(descendant, niveau + 1)
        }
        verifier(enfant, profondeur)
        parent.ajouter(enfant.copie(), notifier = true)
    }

    private fun StringBuilder.echappe(texte: String, attribut: Boolean) {
        for (caractere in texte) {
            when (caractere) {
                '&' -> append("&amp;")
                '<' -> append("&lt;")
                '>' -> append("&gt;")
                '"' -> if (attribut) append("&quot;") else append(caractere)
                '\t' -> if (attribut) append("&#9;") else append(caractere)
                '\n' -> if (attribut) append("&#10;") else append(caractere)
                '\r' -> append("&#13;")
                else -> append(caractere)
            }
        }
    }

    fun ecrire(valeur: Any?, ligne: Double): String = buildString {
        append("<?xml version=\"1.0\" encoding=\"UTF-8\"?>")
        fun ecrireElement(courant: ElementXmlHumalis) {
            append('<').append(courant.nom)
            for (cle in courant.attributs.keys.sorted()) {
                append(' ').append(cle).append("=\"")
                echappe(courant.attributs.getValue(cle), true)
                append('"')
            }
            if (courant.contenu.isEmpty()) {
                append("/>")
                return
            }
            append('>')
            for (morceau in courant.contenu) {
                if (morceau is ElementXmlHumalis) ecrireElement(morceau)
                else echappe(morceau as String, false)
            }
            append("</").append(courant.nom).append('>')
        }
        ecrireElement(element(valeur, ligne))
    }
}
`;
