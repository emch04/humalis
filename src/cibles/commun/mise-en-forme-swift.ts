/** « avec mise en forme » en Swift : la même analyse que mise-en-forme.ts, unité UTF-16 par unité UTF-16. */
export const MISE_EN_FORME_SWIFT = String.raw`/** « avec mise en forme » : un morceau de texte et ce qu'il porte. Le lien est une adresse vérifiée (https, mailto, tel), vide sinon. */
struct MorceauMisEnForme: Equatable {
    var texte: String
    var gras, italique, code: Bool
    var lien: String
}

struct BlocMisEnForme: Equatable {
    /** paragraphe, titre, point, code, trait ou tableau. */
    var genre: String
    var retrait: Int
    /** Le niveau d'un titre, le numéro d'un point numéroté, le nombre de colonnes d'un tableau. */
    var nombre: Int
    var numerote: Bool
    var code = ""
    var morceaux: [MorceauMisEnForme] = []
    /** Un tableau : le côté de chaque colonne (gauche, centre ou droite), et ses rangées ; la première porte les titres. */
    var colonnes: [String] = []
    var rangees: [[[MorceauMisEnForme]]] = []
}

/**
 * Le texte d'une IA ou d'un serveur : rien de ce qu'il contient n'est cru. L'analyse ne rend que des textes et quelques
 * adresses vérifiées, en un temps proportionnel à la longueur ; elle lit aussi un texte qui n'est pas fini.
 */
enum MiseEnFormeHumalis {
    private struct Signe {
        var c: UInt16
        var debut, fin, nombre: Int
        var ouvre = false, ferme = false, fermeGras = false, fermeItalique = false, ouvreGras = false, ouvreItalique = false
        var jusqua = -1
        var lien = ""
    }

    private static func u(_ c: Character) -> UInt16 { c.utf16.first! }
    private static let texteS = u("t"), codeS = u("k"), etoile = u("*"), souligne = u("_"), accent = u("${'`'}"), crochet = u("["), finCrochet = u("]"), exclamation = u("!")

    private static func chaine(_ t: ArraySlice<UInt16>) -> String { String(decoding: t, as: UTF16.self) }

    static func adresseDeLien(_ a: [UInt16]) -> String {
        if a.count > 2048 { return "" }
        for c in a where c <= 32 || (c >= 127 && c <= 160) || c == 34 || c == 39 || c == 60 || c == 62 || c == 92 || c == 96 || c == 173 || (c >= 0x2000 && c <= 0x206f) || c == 0x3000 || c == 0xfeff { return "" }
        func commence(_ debut: String) -> Bool {
            let d = Array(debut.utf16)
            return a.count >= d.count && zip(a, d).allSatisfy { ($0 >= 65 && $0 <= 90 ? $0 + 32 : $0) == $1 }
        }
        if commence("https://") {
            var fin = 8
            while fin < a.count, a[fin] != 47, a[fin] != 63, a[fin] != 35 { fin += 1 }
            let serveur = a[8..<fin]
            return serveur.isEmpty || serveur.first == 46 || serveur.first == 58 || serveur.contains(64) || serveur.contains(37) ? "" : chaine(a[...])
        }
        if commence("mailto:") {
            let destinataire = a[7..<(a.firstIndex(of: 63) ?? a.count)]
            guard let arobase = destinataire.firstIndex(of: 64), arobase > destinataire.startIndex, arobase < destinataire.endIndex - 1 else { return "" }
            if destinataire[(arobase + 1)...].contains(64) { return "" }
            // Un objet et un texte, rien d'autre : « attach= » joindrait un fichier de l'appareil, « bcc= » un destinataire caché.
            if destinataire.endIndex < a.count {
                for reglage in a[(destinataire.endIndex + 1)...].split(separator: 38, omittingEmptySubsequences: false) {
                    let nom = chaine(reglage.prefix { $0 != 61 }).lowercased()
                    if !reglage.contains(61) || (nom != "subject" && nom != "body") { return "" }
                }
            }
            return chaine(a[...])
        }
        if commence("tel:") {
            var chiffres = 0
            for c in a[4...] {
                if c >= 48 && c <= 57 { chiffres += 1 } else if c != 43 && c != 45 && c != 46 && c != 40 && c != 41 { return "" }
            }
            return chiffres > 0 && a.count <= 40 ? chaine(a[...]) : ""
        }
        return ""
    }

    private static func estMot(_ c: UInt16) -> Bool {
        if c < 192 { return (c >= 48 && c <= 57) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c == 170 || c == 181 || c == 186 }
        return c != 215 && c != 247 && !(c >= 0x2000 && c <= 0x2bff) && !(c >= 0x3000 && c <= 0x303f) && !(c >= 0xd800 && c <= 0xf8ff) && c < 0xfe00
    }

    private static func estBlanc(_ c: UInt16) -> Bool { c == 32 || c == 9 || c == 10 || c == 160 || (c >= 0x2000 && c <= 0x200a) || c == 0x202f || c == 0x3000 }

    private static func estSigne(_ c: UInt16) -> Bool { (c >= 33 && c <= 47) || (c >= 58 && c <= 64) || (c >= 91 && c <= 96) || (c >= 123 && c <= 126) }

    private static func lireDestination(_ t: [UInt16], _ depart: Int, _ adresse: inout [UInt16]) -> Int {
        let n = t.count
        var i = depart + 1
        while i < n, t[i] == 32 { i += 1 }
        let debut = i
        var profondeur = 0
        while i < n {
            let c = t[i]
            if c == 40 {
                profondeur += 1
                if profondeur > 3 { return -1 }
            } else if c == 41 {
                if profondeur == 0 { break }
                profondeur -= 1
            } else if c == 10 { return -1 } else if c == 32 { break }
            i += 1
        }
        if i >= n { return -2 }
        adresse = Array(t[debut..<i])
        if adresse.count > 2, adresse.first == 60, adresse.last == 62 { adresse = Array(adresse.dropFirst().dropLast()) }
        while i < n, t[i] == 32 { i += 1 }
        if i >= n { return -2 }
        if t[i] == 34 {
            i += 1
            while i < n, t[i] != 34, t[i] != 10 { i += 1 }
            if i >= n { return -2 }
            if t[i] != 34 { return -1 }
            i += 1
            while i < n, t[i] == 32 { i += 1 }
            if i >= n { return -2 }
        }
        return t[i] == 41 ? i + 1 : -1
    }

    private static func finDAdresse(_ t: [UInt16], _ depart: Int) -> Int {
        var i = depart, profondeur = 0
        while i < t.count {
            let c = t[i]
            if c <= 32 || c == 34 || c == 42 || c == 60 || c == 62 || (c >= 91 && c <= 94) || c == 96 || (c >= 123 && c <= 160) || c == 171 || c == 187 || (c >= 0x2000 && c <= 0x206f) || c == 0x3000 { break }
            if c == 40 { profondeur += 1 } else if c == 41 {
                if profondeur == 0 { break }
                profondeur -= 1
            }
            i += 1
        }
        while i > depart, [46, 44, 59, 58, 33, 63, 39, 95].contains(t[i - 1]) { i -= 1 }
        return i
    }

    private static func morceaux(_ t: [UInt16], enCours: Bool) -> [MorceauMisEnForme] {
        let n = t.count
        let derniereLigne = enCours ? (t.lastIndex(of: 10) ?? -1) + 1 : n + 1
        var signes: [Signe] = []
        var suivante: [Int: Int] = [:]
        do {
            var parLongueur: [Int: Int] = [:]
            var i = n - 1
            while i >= 0 {
                if t[i] != accent { i -= 1; continue }
                var j = i
                while j >= 0, t[j] == accent { j -= 1 }
                suivante[j + 1] = parLongueur[i - j] ?? -1
                parLongueur[i - j] = j + 1
                i = j
            }
        }

        // 1. Les signes, de gauche à droite.
        var ouvertes: [Int] = []
        var i = 0, debutTexte = 0
        func finirTexte(_ fin: Int) { if fin > debutTexte { signes.append(Signe(c: texteS, debut: debutTexte, fin: fin, nombre: 0)) } }
        let https = Array("https://".utf16)
        while i < n {
            let c = t[i]
            let avant = i > 0 ? t[i - 1] : 32
            if c == 92, i + 1 < n, estSigne(t[i + 1]) {
                finirTexte(i)
                debutTexte = i + 1
                i += 2
                if t[i - 1] == accent { while i < n, t[i] == accent { i += 1 } }
            } else if c == accent {
                var j = i
                while j < n, t[j] == accent { j += 1 }
                let fermante = suivante[i] ?? -1
                if fermante >= 0 {
                    finirTexte(i)
                    signes.append(Signe(c: codeS, debut: j, fin: fermante, nombre: 0))
                    i = fermante + (j - i)
                    debutTexte = i
                } else if i >= derniereLigne, !estMot(avant) {
                    finirTexte(i)
                    if j < n { signes.append(Signe(c: codeS, debut: j, fin: n, nombre: 0)) }
                    i = n
                    debutTexte = n
                } else { i = j }
            } else if c == etoile || c == souligne {
                var j = i
                while j < n, t[j] == c { j += 1 }
                let apres = j < n ? t[j] : 32
                finirTexte(i)
                var s = Signe(c: c, debut: i, fin: j, nombre: j - i)
                s.ouvre = !estBlanc(apres) && (c == etoile || !estMot(avant))
                s.ferme = !estBlanc(avant) && (c == etoile || !estMot(apres))
                signes.append(s)
                i = j
                debutTexte = i
            } else if c == crochet || (c == exclamation && i + 1 < n && t[i + 1] == crochet) {
                finirTexte(i)
                let fin = c == crochet ? i + 1 : i + 2
                ouvertes.append(signes.count)
                signes.append(Signe(c: c, debut: i, fin: fin, nombre: 0))
                i = fin
                debutTexte = i
            } else if c == finCrochet {
                guard let ouvrante = ouvertes.popLast(), i + 1 < n, t[i + 1] == 40 else { i += 1; continue }
                var adresse: [UInt16] = []
                var fin = lireDestination(t, i + 1, &adresse)
                if fin == -2, i >= derniereLigne { fin = n; adresse = [] }
                if fin < 0 { i += 1; continue }
                finirTexte(i)
                signes[ouvrante].jusqua = signes.count
                signes[ouvrante].lien = adresseDeLien(adresse)
                signes.append(Signe(c: c, debut: i, fin: fin, nombre: 0))
                if signes[ouvrante].c == crochet { ouvertes.removeAll(keepingCapacity: true) }
                i = fin
                debutTexte = i
            } else if c == 104 || c == 72, !estMot(avant), i + 8 <= n, zip(t[i..<(i + 8)], https).allSatisfy({ ($0 >= 65 && $0 <= 90 ? $0 + 32 : $0) == $1 }) {
                let fin = finDAdresse(t, i)
                let adresse = fin - i > 2048 ? "" : adresseDeLien(Array(t[i..<fin]))
                if adresse.isEmpty { i = fin > i + 8 ? fin : i + 8; continue }
                finirTexte(i)
                var s = Signe(c: texteS, debut: i, fin: fin, nombre: 0)
                s.lien = adresse
                signes.append(s)
                i = fin
                debutTexte = i
            } else { i += 1 }
        }
        finirTexte(n)

        // 2. Le gras et l'italique. Les attentes : gras puis italique pour « * », puis pour « _ ».
        var attente = [-1, -1, -1, -1]
        func annuler(_ cle: Int) {
            let k = attente[cle]
            if cle % 2 == 0 { signes[k].ouvreGras = false; signes[k].nombre += 2 } else { signes[k].ouvreItalique = false; signes[k].nombre += 1 }
            attente[cle] = -1
        }
        for k in signes.indices where signes[k].c == etoile || signes[k].c == souligne {
            let g = signes[k].c == etoile ? 0 : 2, it = g + 1
            if signes[k].ferme {
                if signes[k].nombre >= 2, attente[g] >= 0 { signes[k].fermeGras = true; signes[k].nombre -= 2; attente[g] = -1 }
                if signes[k].nombre >= 1, attente[it] >= 0 { signes[k].fermeItalique = true; signes[k].nombre -= 1; attente[it] = -1 }
            }
            if signes[k].ouvre {
                if signes[k].nombre >= 2 {
                    if attente[g] >= 0 { annuler(g) }
                    signes[k].ouvreGras = true; signes[k].nombre -= 2; attente[g] = k
                }
                if signes[k].nombre >= 1 {
                    if attente[it] >= 0 { annuler(it) }
                    signes[k].ouvreItalique = true; signes[k].nombre -= 1; attente[it] = k
                }
            }
            if enCours, signes[k].fin == n, signes[k].nombre > 0, signes[k].debut == 0 || estBlanc(t[signes[k].debut - 1]) || attente[g] >= 0 || attente[it] >= 0 { signes[k].nombre = 0 }
        }
        for cle in 0..<4 where attente[cle] >= 0 {
            let debut = signes[attente[cle]].debut
            if debut < derniereLigne || (debut > 0 && estMot(t[debut - 1])) { annuler(cle) }
        }

        // 3. Les morceaux.
        var sortie: [MorceauMisEnForme] = []
        var gras = 0, italique = 0, finLien = -1
        var lien = ""
        func ecrire(_ texte: String, _ code: Bool, _ propre: String) {
            if texte.isEmpty { return }
            let m = MorceauMisEnForme(texte: texte, gras: gras > 0, italique: italique > 0, code: code, lien: finLien >= 0 ? lien : propre)
            if let d = sortie.last, d.gras == m.gras, d.italique == m.italique, d.code == m.code, d.lien == m.lien { sortie[sortie.count - 1].texte += texte } else { sortie.append(m) }
        }
        var k = 0
        while k < signes.count {
            let s = signes[k]
            if s.c == texteS { ecrire(chaine(t[s.debut..<s.fin]), false, s.lien) } else if s.c == codeS {
                var code = t[s.debut..<s.fin].map { $0 == 10 ? 32 : $0 }
                if code.count > 2, code.first == 32, code.last == 32, code.contains(where: { !estBlanc($0) }) { code = Array(code.dropFirst().dropLast()) }
                ecrire(chaine(code[...]), true, "")
            } else if s.c == crochet {
                if s.jusqua < 0 { ecrire("[", false, "") } else { lien = s.lien; finLien = s.jusqua }
            } else if s.c == exclamation {
                if s.jusqua >= 0 { k = s.jusqua } else if s.debut >= derniereLigne { break } else { ecrire("![", false, "") }
            } else if s.c == finCrochet {
                if k == finLien { finLien = -1 }
            } else {
                if s.fermeGras { gras -= 1 }
                if s.fermeItalique { italique -= 1 }
                ecrire(String(repeating: s.c == etoile ? "*" : "_", count: s.nombre), false, "")
                if s.ouvreGras { gras += 1 }
                if s.ouvreItalique { italique += 1 }
            }
            k += 1
        }
        return sortie
    }

    private static func rogner(_ t: ArraySlice<UInt16>) -> [UInt16] {
        var d = t.startIndex, f = t.endIndex
        while d < f, t[d] == 32 || t[d] == 9 { d += 1 }
        while f > d, t[f - 1] == 32 || t[f - 1] == 9 { f -= 1 }
        return Array(t[d..<f])
    }

    /** Les cellules d'une ligne « | a | b | ». Au-delà de 64, ce n'est plus un tableau qu'on lit. */
    private static func cellules(_ ligne: [UInt16]) -> [[UInt16]] {
        var sortie: [[UInt16]] = []
        var cellule: [UInt16] = []
        var fermee = false
        var i = ligne.first == 124 ? 1 : 0
        while i < ligne.count, sortie.count <= 64 {
            fermee = false
            if ligne[i] == 92, i + 1 < ligne.count, ligne[i + 1] == 124 {
                cellule.append(124)
                i += 1
            } else if ligne[i] == 124 {
                sortie.append(rogner(cellule[...]))
                cellule = []
                fermee = true
            } else { cellule.append(ligne[i]) }
            i += 1
        }
        if !fermee, sortie.count <= 64 { sortie.append(rogner(cellule[...])) }
        return sortie
    }

    /** Le côté d'une colonne, lu dans la ligne sous les titres (« :--- », « :-: », « ---: ») ; vide : ce n'est pas cette ligne. */
    private static func cote(_ cellule: [UInt16]) -> String {
        let debut = cellule.first == 58 ? 1 : 0
        let fin = cellule.count > debut && cellule.last == 58 ? cellule.count - 1 : cellule.count
        if fin <= debut || cellule[debut..<fin].contains(where: { $0 != 45 }) { return "" }
        return fin == cellule.count ? "gauche" : debut == 1 ? "centre" : "droite"
    }

    /** Les colonnes d'un tableau qui commencerait à cette ligne ; vide : ce n'en est pas un. En fin de texte, une ligne « | a | b | » en est déjà un. */
    private static func colonnes(_ titres: [UInt16], _ suite: [UInt16]?, derniere: Bool) -> [String] {
        if !titres.contains(124) { return [] }
        let lues = cellules(titres)
        if lues.count > 64 { return [] }
        guard let suite, !(derniere && suite.isEmpty) else {
            return titres[0] == 124 && titres.count > 1 && (titres[1] == 32 || titres.last == 124) ? lues.map { _ in "gauche" } : []
        }
        if !suite.contains(124) { return [] }
        if derniere, titres[0] == 124, suite[0] == 124, suite.allSatisfy({ [124, 45, 58, 32, 9].contains($0) }) {
            let cotes = cellules(suite)
            return lues.indices.map { k in
                let c = k < cotes.count ? cote(cotes[k]) : ""
                return c.isEmpty ? "gauche" : c
            }
        }
        let cotes = cellules(suite).map { cote($0) }
        return cotes.count == lues.count && !cotes.contains("") && (cotes.count > 1 || titres[0] == 124) ? cotes : []
    }

    /** Les blocs d'un texte : paragraphes, titres, points de liste, blocs de code, tableaux et traits de séparation. */
    static func analyser(_ source: String) -> [BlocMisEnForme] {
        var lignes: [[UInt16]] = [[]]
        var avantRetour = false
        for c in source.utf16 {
            if c == 13 { lignes.append([]); avantRetour = true; continue }
            if c == 10 { if !avantRetour { lignes.append([]) } } else if c != 0 { lignes[lignes.count - 1].append(c) }
            avantRetour = false
        }
        var blocs: [BlocMisEnForme] = []
        var textes: [[UInt16]] = []
        var listes: [Int] = [], numeros: [Int] = []
        var ouvert = -1
        func poser(_ genre: String, _ retrait: Int, _ nombre: Int, _ numerote: Bool, _ texte: [UInt16]) -> Int {
            blocs.append(BlocMisEnForme(genre: genre, retrait: retrait, nombre: nombre, numerote: numerote))
            textes.append(texte)
            return blocs.count - 1
        }
        func refermer(_ garder: Int) { listes.removeLast(listes.count - garder); numeros.removeLast(numeros.count - garder) }
        func retraitDe(_ decalage: Int) -> Int {
            var garder = listes.count
            while garder > 0, decalage < 2 || listes[garder - 1] >= decalage { garder -= 1 }
            refermer(garder)
            return garder
        }
        var i = -1
        while i + 1 < lignes.count {
            i += 1
            let ligne = lignes[i]
            let derniere = i == lignes.count - 1
            var decalage = 0
            for c in ligne { if c == 32 { decalage += 1 } else if c == 9 { decalage += 4 } else { break } }
            let reste = rogner(ligne[...])
            if reste.isEmpty { ouvert = -1; continue }
            let c = reste[0]
            var memes = 0
            while memes < reste.count, reste[memes] == c { memes += 1 }
            if derniere, memes == reste.count, memes <= 2, [96, 126, 45, 95, 42, 124].contains(c) { continue }

            if c == 96 || c == 126, memes >= 3, c == 126 || !reste[memes...].contains(96) {
                let b = poser("code", retraitDe(decalage), 0, false, [])
                var contenu: [UInt16] = []
                var premiere = true
                i += 1
                while i < lignes.count {
                    let l = lignes[i]
                    var p = 0
                    while p < l.count, l[p] == 32 || l[p] == 9 { p += 1 }
                    var q = p
                    while q < l.count, l[q] == c { q += 1 }
                    var r = q
                    while r < l.count, l[r] == 32 || l[r] == 9 { r += 1 }
                    if q > p, r == l.count, q - p >= memes || i == lignes.count - 1 { break }
                    var retire = 0
                    while retire < decalage, retire < p, l[retire] == 32 { retire += 1 }
                    if !premiere { contenu.append(10) }
                    premiere = false
                    contenu.append(contentsOf: l[retire...])
                    i += 1
                }
                blocs[b].code = chaine(contenu[...])
                ouvert = -1
                continue
            }

            if c == 45 || c == 42 || c == 95, reste.allSatisfy({ $0 == c || $0 == 32 || $0 == 9 }), reste.filter({ $0 == c }).count >= 3 {
                refermer(0)
                _ = poser("trait", 0, 0, false, [])
                ouvert = -1
                continue
            }

            if c == 35, memes <= 6, memes == reste.count || reste[memes] == 32 || reste[memes] == 9 {
                var f = reste.count
                while f > memes, reste[f - 1] == 35 { f -= 1 }
                if f > memes, reste[f - 1] != 32, reste[f - 1] != 9 { f = reste.count }
                refermer(0)
                _ = poser("titre", 0, memes, false, rogner(reste[memes..<f]))
                ouvert = -1
                continue
            }

            var marque = 0, numero = 0
            var numerote = false
            if c == 45 || c == 42 || c == 43 { marque = 1 } else {
                var p = 0
                while p < reste.count, p < 9, reste[p] >= 48, reste[p] <= 57 { numero = numero * 10 + Int(reste[p]) - 48; p += 1 }
                if p > 0, p < reste.count, reste[p] == 46 || reste[p] == 41 { marque = p + 1; numerote = true }
            }
            if marque > 0, marque < reste.count, reste[marque] != 32, reste[marque] != 9 { marque = 0 }
            if numerote, numero != 1, ouvert >= 0, blocs[ouvert].genre == "paragraphe", listes.isEmpty { marque = 0 }
            if marque > 0 {
                var garder = listes.count
                while garder > 1, listes[garder - 1] > decalage { garder -= 1 }
                refermer(garder)
                if garder == 0 || (decalage >= listes[garder - 1] + 2 && garder < 6) { listes.append(decalage); numeros.append(0) }
                let rang = listes.count - 1
                let valeur = !numerote ? 0 : numeros[rang] > 0 ? numeros[rang] + 1 : numero
                numeros[rang] = valeur
                ouvert = poser("point", rang, valeur, numerote, rogner(reste[marque...]))
                continue
            }
            // Un tableau : une ligne de titres, une ligne de tirets, puis une rangée par ligne qui a une barre.
            let cotes = colonnes(reste, i + 1 < lignes.count ? rogner(lignes[i + 1][...]) : nil, derniere: i + 2 >= lignes.count)
            if !cotes.isEmpty {
                let b = poser("tableau", retraitDe(decalage), cotes.count, false, [])
                var rangees = [cellules(reste)]
                i += 2
                while i < lignes.count, lignes[i].contains(124) { rangees.append(Array(cellules(rogner(lignes[i][...])).prefix(cotes.count))); i += 1 }
                let fini = i < lignes.count
                i -= 1
                blocs[b].colonnes = cotes
                blocs[b].rangees = rangees.enumerated().map { y, r in r.enumerated().map { x, t in morceaux(t, enCours: !fini && y == rangees.count - 1 && x == r.count - 1) } }
                ouvert = -1
                continue
            }
            if ouvert >= 0 { textes[ouvert].append(10); textes[ouvert].append(contentsOf: reste) } else { ouvert = poser("paragraphe", retraitDe(decalage), 0, false, reste) }
        }
        for b in blocs.indices { blocs[b].morceaux = morceaux(textes[b], enCours: b == blocs.count - 1) }
        return blocs.filter { $0.genre == "code" || $0.genre == "trait" || $0.genre == "point" || $0.genre == "tableau" || !$0.morceaux.isEmpty }
    }
}
`;
