/** « avec mise en forme » en Kotlin : la même analyse que mise-en-forme.ts. */
export const MISE_EN_FORME_KT = String.raw`/** « avec mise en forme » : un morceau de texte et ce qu'il porte. Le lien est une adresse vérifiée (https, mailto, tel), vide sinon. */
data class MorceauMisEnForme(val texte: String, val gras: Boolean, val italique: Boolean, val code: Boolean, val lien: String)

/**
 * Un bloc : paragraphe, titre, point, code, trait ou tableau. nombre : le niveau d'un titre, le numéro d'un point numéroté, les
 * colonnes d'un tableau. Un tableau : le côté de chaque colonne, et ses rangées ; la première porte les titres.
 */
data class BlocMisEnForme(val genre: String, val retrait: Int, val nombre: Int, val numerote: Boolean, val code: String, val morceaux: List<MorceauMisEnForme>, val colonnes: List<String> = emptyList(), val rangees: List<List<List<MorceauMisEnForme>>> = emptyList())

/**
 * Le texte d'une IA ou d'un serveur : rien de ce qu'il contient n'est cru. L'analyse ne rend que des textes et quelques
 * adresses vérifiées, en un temps proportionnel à la longueur ; elle lit aussi un texte qui n'est pas fini.
 */
object MiseEnForme {
    private class Signe(val c: Char, val debut: Int, val fin: Int, var nombre: Int) {
        var ouvre = false
        var ferme = false
        var fermeGras = false
        var fermeItalique = false
        var ouvreGras = false
        var ouvreItalique = false
        var jusqua = -1
        var lien = ""
    }

    private fun commence(t: String, depart: Int, debut: String): Boolean {
        if (depart + debut.length > t.length) return false
        for (i in debut.indices) {
            val c = t[depart + i]
            if ((if (c in 'A'..'Z') c + 32 else c) != debut[i]) return false
        }
        return true
    }

    fun adresseDeLien(a: String): String {
        if (a.length > 2048) return ""
        for (lettre in a) {
            val c = lettre.code
            if (c <= 32 || c in 127..160 || c == 34 || c == 39 || c == 60 || c == 62 || c == 92 || c == 96 || c == 173 || c in 0x2000..0x206f || c == 0x3000 || c == 0xfeff) return ""
        }
        if (commence(a, 0, "https://")) {
            var fin = 8
            while (fin < a.length && a[fin] != '/' && a[fin] != '?' && a[fin] != '#') fin++
            val serveur = a.substring(8, fin)
            return if (serveur.isEmpty() || serveur[0] == '.' || serveur[0] == ':' || serveur.contains('@') || serveur.contains('%')) "" else a
        }
        if (commence(a, 0, "mailto:")) {
            val question = a.indexOf('?')
            val destinataire = a.substring(7, if (question < 0) a.length else question)
            val arobase = destinataire.indexOf('@')
            if (arobase <= 0 || arobase >= destinataire.length - 1 || destinataire.indexOf('@', arobase + 1) >= 0) return ""
            // Un objet et un texte, rien d'autre : « attach= » joindrait un fichier de l'appareil, « bcc= » un destinataire caché.
            if (question >= 0) for (reglage in a.substring(question + 1).split('&')) if (!commence(reglage, 0, "subject=") && !commence(reglage, 0, "body=")) return ""
            return a
        }
        if (commence(a, 0, "tel:")) {
            var chiffres = 0
            for (i in 4 until a.length) {
                if (a[i] in '0'..'9') chiffres++ else if (a[i] != '+' && a[i] != '-' && a[i] != '.' && a[i] != '(' && a[i] != ')') return ""
            }
            return if (chiffres > 0 && a.length <= 40) a else ""
        }
        return ""
    }

    private fun estMot(lettre: Char): Boolean {
        val c = lettre.code
        if (c < 192) return c in 48..57 || c in 65..90 || c in 97..122 || c == 170 || c == 181 || c == 186
        return c != 215 && c != 247 && c !in 0x2000..0x2bff && c !in 0x3000..0x303f && c !in 0xd800..0xf8ff && c < 0xfe00
    }

    private fun estBlanc(lettre: Char): Boolean {
        val c = lettre.code
        return c == 32 || c == 9 || c == 10 || c == 160 || c in 0x2000..0x200a || c == 0x202f || c == 0x3000
    }

    private fun estSigne(lettre: Char): Boolean {
        val c = lettre.code
        return c in 33..47 || c in 58..64 || c in 91..96 || c in 123..126
    }

    private var lue = ThreadLocal<String>()

    private fun lireDestination(t: String, depart: Int): Int {
        val n = t.length
        var i = depart + 1
        while (i < n && t[i] == ' ') i++
        val debut = i
        var profondeur = 0
        while (i < n) {
            val c = t[i]
            if (c == '(') {
                profondeur++
                if (profondeur > 3) return -1
            } else if (c == ')') {
                if (profondeur == 0) break
                profondeur--
            } else if (c == '\n') return -1
            else if (c == ' ') break
            i++
        }
        if (i >= n) return -2
        var adresse = t.substring(debut, i)
        if (adresse.length > 2 && adresse[0] == '<' && adresse[adresse.length - 1] == '>') adresse = adresse.substring(1, adresse.length - 1)
        lue.set(adresse)
        while (i < n && t[i] == ' ') i++
        if (i >= n) return -2
        if (t[i] == '"') {
            i++
            while (i < n && t[i] != '"' && t[i] != '\n') i++
            if (i >= n) return -2
            if (t[i] != '"') return -1
            i++
            while (i < n && t[i] == ' ') i++
            if (i >= n) return -2
        }
        return if (t[i] == ')') i + 1 else -1
    }

    private fun finDAdresse(t: String, depart: Int): Int {
        var i = depart
        var profondeur = 0
        while (i < t.length) {
            val c = t[i].code
            if (c <= 32 || c == 34 || c == 42 || c == 60 || c == 62 || c in 91..94 || c == 96 || c in 123..160 || c == 171 || c == 187 || c in 0x2000..0x206f || c == 0x3000) break
            if (c == 40) profondeur++
            else if (c == 41) {
                if (profondeur == 0) break
                profondeur--
            }
            i++
        }
        while (i > depart && t[i - 1] in ".,;:!?'_") i--
        return i
    }

    private fun morceaux(t: String, enCours: Boolean): List<MorceauMisEnForme> {
        val n = t.length
        val derniereLigne = if (enCours) t.lastIndexOf('\n') + 1 else n + 1
        val signes = ArrayList<Signe>()
        val suivante = HashMap<Int, Int>()
        val parLongueur = HashMap<Int, Int>()
        var i = n - 1
        while (i >= 0) {
            if (t[i] != '${'`'}') {
                i--
                continue
            }
            var j = i
            while (j >= 0 && t[j] == '${'`'}') j--
            suivante[j + 1] = parLongueur[i - j] ?: -1
            parLongueur[i - j] = j + 1
            i = j
        }

        // 1. Les signes, de gauche à droite.
        val ouvertes = ArrayList<Int>()
        i = 0
        var debutTexte = 0
        fun finirTexte(fin: Int) { if (fin > debutTexte) signes.add(Signe('t', debutTexte, fin, 0)) }
        while (i < n) {
            val c = t[i]
            val avant = if (i > 0) t[i - 1] else ' '
            if (c == '\\' && i + 1 < n && estSigne(t[i + 1])) {
                finirTexte(i)
                debutTexte = i + 1
                i += 2
                if (t[i - 1] == '${'`'}') while (i < n && t[i] == '${'`'}') i++
            } else if (c == '${'`'}') {
                var j = i
                while (j < n && t[j] == '${'`'}') j++
                val fermante = suivante[i] ?: -1
                if (fermante >= 0) {
                    finirTexte(i)
                    signes.add(Signe('k', j, fermante, 0))
                    i = fermante + (j - i)
                    debutTexte = i
                } else if (i >= derniereLigne && !estMot(avant)) {
                    finirTexte(i)
                    if (j < n) signes.add(Signe('k', j, n, 0))
                    i = n
                    debutTexte = n
                } else i = j
            } else if (c == '*' || c == '_') {
                var j = i
                while (j < n && t[j] == c) j++
                val apres = if (j < n) t[j] else ' '
                finirTexte(i)
                val s = Signe(c, i, j, j - i)
                s.ouvre = !estBlanc(apres) && (c == '*' || !estMot(avant))
                s.ferme = !estBlanc(avant) && (c == '*' || !estMot(apres))
                signes.add(s)
                i = j
                debutTexte = i
            } else if (c == '[' || (c == '!' && i + 1 < n && t[i + 1] == '[')) {
                finirTexte(i)
                val fin = if (c == '[') i + 1 else i + 2
                ouvertes.add(signes.size)
                signes.add(Signe(c, i, fin, 0))
                i = fin
                debutTexte = i
            } else if (c == ']') {
                val ouvrante = if (ouvertes.isEmpty()) -1 else ouvertes.removeAt(ouvertes.size - 1)
                if (ouvrante < 0 || i + 1 >= n || t[i + 1] != '(') {
                    i++
                    continue
                }
                lue.set("")
                var fin = lireDestination(t, i + 1)
                if (fin == -2 && i >= derniereLigne) {
                    fin = n
                    lue.set("")
                }
                if (fin < 0) {
                    i++
                    continue
                }
                finirTexte(i)
                val s = signes[ouvrante]
                s.jusqua = signes.size
                s.lien = adresseDeLien(lue.get() ?: "")
                signes.add(Signe(']', i, fin, 0))
                if (s.c == '[') ouvertes.clear()
                i = fin
                debutTexte = i
            } else if ((c == 'h' || c == 'H') && !estMot(avant) && commence(t, i, "https://")) {
                val fin = finDAdresse(t, i)
                val adresse = if (fin - i > 2048) "" else adresseDeLien(t.substring(i, fin))
                if (adresse == "") {
                    i = if (fin > i + 8) fin else i + 8
                    continue
                }
                finirTexte(i)
                val s = Signe('t', i, fin, 0)
                s.lien = adresse
                signes.add(s)
                i = fin
                debutTexte = i
            } else i++
        }
        finirTexte(n)

        // 2. Le gras et l'italique. Les attentes : gras puis italique pour « * », puis pour « _ ».
        val attente = intArrayOf(-1, -1, -1, -1)
        fun annuler(cle: Int) {
            val s = signes[attente[cle]]
            if (cle % 2 == 0) {
                s.ouvreGras = false
                s.nombre += 2
            } else {
                s.ouvreItalique = false
                s.nombre += 1
            }
            attente[cle] = -1
        }
        for (k in signes.indices) {
            val s = signes[k]
            if (s.c != '*' && s.c != '_') continue
            val g = if (s.c == '*') 0 else 2
            val it = g + 1
            if (s.ferme) {
                if (s.nombre >= 2 && attente[g] >= 0) {
                    s.fermeGras = true
                    s.nombre -= 2
                    attente[g] = -1
                }
                if (s.nombre >= 1 && attente[it] >= 0) {
                    s.fermeItalique = true
                    s.nombre -= 1
                    attente[it] = -1
                }
            }
            if (s.ouvre) {
                if (s.nombre >= 2) {
                    if (attente[g] >= 0) annuler(g)
                    s.ouvreGras = true
                    s.nombre -= 2
                    attente[g] = k
                }
                if (s.nombre >= 1) {
                    if (attente[it] >= 0) annuler(it)
                    s.ouvreItalique = true
                    s.nombre -= 1
                    attente[it] = k
                }
            }
            if (enCours && s.fin == n && s.nombre > 0 && (s.debut == 0 || estBlanc(t[s.debut - 1]) || attente[g] >= 0 || attente[it] >= 0)) s.nombre = 0
        }
        for (cle in 0..3) {
            if (attente[cle] < 0) continue
            val s = signes[attente[cle]]
            if (s.debut < derniereLigne || (s.debut > 0 && estMot(t[s.debut - 1]))) annuler(cle)
        }

        // 3. Les morceaux.
        class EnCours(val gras: Boolean, val italique: Boolean, val code: Boolean, val lien: String) { val texte = StringBuilder() }
        val sortie = ArrayList<EnCours>()
        var gras = 0
        var italique = 0
        var lien = ""
        var finLien = -1
        fun ecrire(texte: String, code: Boolean, propre: String) {
            if (texte.isEmpty()) return
            val adresse = if (finLien >= 0) lien else propre
            val d = sortie.lastOrNull()
            if (d != null && d.gras == gras > 0 && d.italique == italique > 0 && d.code == code && d.lien == adresse) d.texte.append(texte)
            else sortie.add(EnCours(gras > 0, italique > 0, code, adresse).also { it.texte.append(texte) })
        }
        var k = 0
        while (k < signes.size) {
            val s = signes[k]
            if (s.c == 't') ecrire(t.substring(s.debut, s.fin), false, s.lien)
            else if (s.c == 'k') {
                var code = t.substring(s.debut, s.fin).replace('\n', ' ')
                if (code.length > 2 && code[0] == ' ' && code[code.length - 1] == ' ' && code.any { !estBlanc(it) }) code = code.substring(1, code.length - 1)
                ecrire(code, true, "")
            } else if (s.c == '[') {
                if (s.jusqua < 0) ecrire("[", false, "")
                else {
                    lien = s.lien
                    finLien = s.jusqua
                }
            } else if (s.c == '!') {
                if (s.jusqua >= 0) k = s.jusqua
                else if (s.debut >= derniereLigne) break
                else ecrire("![", false, "")
            } else if (s.c == ']') {
                if (k == finLien) finLien = -1
            } else {
                if (s.fermeGras) gras--
                if (s.fermeItalique) italique--
                ecrire(s.c.toString().repeat(s.nombre), false, "")
                if (s.ouvreGras) gras++
                if (s.ouvreItalique) italique++
            }
            k++
        }
        return sortie.map { MorceauMisEnForme(it.texte.toString(), it.gras, it.italique, it.code, it.lien) }
    }

    private fun vide(c: Char) = c == ' ' || c == '\t'
    private fun rogne(t: String) = t.trim { vide(it) }

    /** Les cellules d'une ligne « | a | b | ». Au-delà de 64, ce n'est plus un tableau qu'on lit. */
    private fun cellules(ligne: String): List<String> {
        val sortie = ArrayList<String>()
        val cellule = StringBuilder()
        var fermee = false
        var i = if (ligne.startsWith('|')) 1 else 0
        while (i < ligne.length && sortie.size <= 64) {
            fermee = false
            if (ligne[i] == '\\' && i + 1 < ligne.length && ligne[i + 1] == '|') {
                cellule.append('|')
                i++
            } else if (ligne[i] == '|') {
                sortie.add(rogne(cellule.toString()))
                cellule.setLength(0)
                fermee = true
            } else cellule.append(ligne[i])
            i++
        }
        if (!fermee && sortie.size <= 64) sortie.add(rogne(cellule.toString()))
        return sortie
    }

    /** Le côté d'une colonne, lu dans la ligne sous les titres (« :--- », « :-: », « ---: ») ; vide : ce n'est pas cette ligne. */
    private fun cote(cellule: String): String {
        val debut = if (cellule.startsWith(':')) 1 else 0
        val fin = if (cellule.length > debut && cellule.endsWith(':')) cellule.length - 1 else cellule.length
        if (fin <= debut || (debut until fin).any { cellule[it] != '-' }) return ""
        return if (fin == cellule.length) "gauche" else if (debut == 1) "centre" else "droite"
    }

    /** Les colonnes d'un tableau qui commencerait à cette ligne ; vide : ce n'en est pas un. En fin de texte, une ligne « | a | b | » en est déjà un. */
    private fun colonnes(titres: String, suite: String?, derniere: Boolean): List<String> {
        if ('|' !in titres) return emptyList()
        val lues = cellules(titres)
        if (lues.size > 64) return emptyList()
        if (suite == null || (derniere && suite.isEmpty())) return if (titres[0] == '|' && titres.length > 1 && (titres[1] == ' ' || titres.endsWith('|'))) lues.map { "gauche" } else emptyList()
        if ('|' !in suite) return emptyList()
        if (derniere && titres[0] == '|' && suite[0] == '|' && suite.all { it in "|-: \t" }) {
            val cotes = cellules(suite)
            return lues.indices.map { cote(cotes.getOrElse(it) { "" }).ifEmpty { "gauche" } }
        }
        val cotes = cellules(suite).map { cote(it) }
        return if (cotes.size == lues.size && "" !in cotes && (cotes.size > 1 || titres[0] == '|')) cotes else emptyList()
    }

    /** Les blocs d'un texte : paragraphes, titres, points de liste, blocs de code, tableaux et traits de séparation. */
    fun analyser(source: String): List<BlocMisEnForme> {
        val lignes = source.replace("\r\n", "\n").replace('\r', '\n').replace("\u0000", "").split('\n')
        val blocs = ArrayList<BlocMisEnForme>()
        val textes = ArrayList<StringBuilder>()
        val listes = ArrayList<Int>()
        val numeros = ArrayList<Int>()
        var ouvert = -1
        fun poser(genre: String, retrait: Int, nombre: Int, numerote: Boolean, texte: String, code: String = ""): Int {
            blocs.add(BlocMisEnForme(genre, retrait, nombre, numerote, code, emptyList()))
            textes.add(StringBuilder(texte))
            return blocs.size - 1
        }
        fun refermer(garder: Int) {
            while (listes.size > garder) {
                listes.removeAt(listes.size - 1)
                numeros.removeAt(numeros.size - 1)
            }
        }
        fun retraitDe(decalage: Int): Int {
            var garder = listes.size
            while (garder > 0 && (decalage < 2 || listes[garder - 1] >= decalage)) garder--
            refermer(garder)
            return garder
        }
        var i = -1
        while (i + 1 < lignes.size) {
            i++
            val ligne = lignes[i]
            val derniere = i == lignes.size - 1
            var decalage = 0
            for (c in ligne) { if (c == ' ') decalage++ else if (c == '\t') decalage += 4 else break }
            val reste = rogne(ligne)
            if (reste.isEmpty()) {
                ouvert = -1
                continue
            }
            val c = reste[0]
            var memes = 0
            while (memes < reste.length && reste[memes] == c) memes++
            if (derniere && memes == reste.length && memes <= 2 && c in "${'`'}~-_*|") continue

            if ((c == '${'`'}' || c == '~') && memes >= 3 && (c == '~' || reste.indexOf('${'`'}', memes) < 0)) {
                val retrait = retraitDe(decalage)
                val contenu = ArrayList<String>()
                i++
                while (i < lignes.size) {
                    val l = lignes[i]
                    var p = 0
                    while (p < l.length && vide(l[p])) p++
                    var q = p
                    while (q < l.length && l[q] == c) q++
                    var r = q
                    while (r < l.length && vide(l[r])) r++
                    if (q > p && r == l.length && (q - p >= memes || i == lignes.size - 1)) break
                    var retire = 0
                    while (retire < decalage && retire < p && l[retire] == ' ') retire++
                    contenu.add(l.substring(retire))
                    i++
                }
                poser("code", retrait, 0, false, "", contenu.joinToString("\n"))
                ouvert = -1
                continue
            }

            if ((c == '-' || c == '*' || c == '_') && reste.all { it == c || vide(it) } && reste.count { it == c } >= 3) {
                refermer(0)
                poser("trait", 0, 0, false, "")
                ouvert = -1
                continue
            }

            if (c == '#' && memes <= 6 && (memes == reste.length || vide(reste[memes]))) {
                var f = reste.length
                while (f > memes && reste[f - 1] == '#') f--
                if (f > memes && !vide(reste[f - 1])) f = reste.length
                refermer(0)
                poser("titre", 0, memes, false, rogne(reste.substring(memes, f)))
                ouvert = -1
                continue
            }

            var marque = 0
            var numero = 0
            var numerote = false
            if (c == '-' || c == '*' || c == '+') marque = 1
            else {
                var p = 0
                while (p < reste.length && p < 9 && reste[p] in '0'..'9') {
                    numero = numero * 10 + (reste[p] - '0')
                    p++
                }
                if (p > 0 && p < reste.length && (reste[p] == '.' || reste[p] == ')')) {
                    marque = p + 1
                    numerote = true
                }
            }
            if (marque > 0 && marque < reste.length && !vide(reste[marque])) marque = 0
            if (numerote && numero != 1 && ouvert >= 0 && blocs[ouvert].genre == "paragraphe" && listes.isEmpty()) marque = 0
            if (marque > 0) {
                var garder = listes.size
                while (garder > 1 && listes[garder - 1] > decalage) garder--
                refermer(garder)
                if (garder == 0 || (decalage >= listes[garder - 1] + 2 && garder < 6)) {
                    listes.add(decalage)
                    numeros.add(0)
                }
                val rang = listes.size - 1
                val valeur = if (!numerote) 0 else if (numeros[rang] > 0) numeros[rang] + 1 else numero
                numeros[rang] = valeur
                ouvert = poser("point", rang, valeur, numerote, rogne(reste.substring(marque)))
                continue
            }
            // Un tableau : une ligne de titres, une ligne de tirets, puis une rangée par ligne qui a une barre.
            val cotes = colonnes(reste, lignes.getOrNull(i + 1)?.let { rogne(it) }, i + 2 >= lignes.size)
            if (cotes.isNotEmpty()) {
                val b = poser("tableau", retraitDe(decalage), cotes.size, false, "")
                val rangees = arrayListOf(cellules(reste))
                i += 2
                while (i < lignes.size && '|' in lignes[i]) rangees.add(cellules(rogne(lignes[i++])).take(cotes.size))
                val fini = i < lignes.size
                i--
                blocs[b] = blocs[b].copy(colonnes = cotes, rangees = rangees.mapIndexed { y, r -> r.mapIndexed { x, t -> morceaux(t, !fini && y == rangees.size - 1 && x == r.size - 1) } })
                ouvert = -1
                continue
            }
            if (ouvert >= 0) textes[ouvert].append('\n').append(reste)
            else ouvert = poser("paragraphe", retraitDe(decalage), 0, false, reste)
        }
        return blocs.mapIndexed { b, bloc -> bloc.copy(morceaux = morceaux(textes[b].toString(), b == blocs.size - 1)) }
            .filter { it.genre == "code" || it.genre == "trait" || it.genre == "point" || it.genre == "tableau" || it.morceaux.isNotEmpty() }
    }
}
`;
