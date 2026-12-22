/**
 * L'ordre de deux dates lues dans une API (« p.vu_le est superieur a maintenant ») : un instant (« 2026-12-17T10:00:00Z »,
 * avec son décalage, ou l'heure de l'appareil s'il n'en dit pas) ou un jour seul (son minuit, sur l'appareil). Comparer
 * les textes se trompait entre deux fuseaux. Une valeur absente ou illisible n'est ni avant ni après : « pas un nombre »,
 * et aucune comparaison n'est vraie. À la milliseconde, comme le web.
 */

export const DATES_JS = String.raw`
  function comparerDatesHumalis(gauche, droite) {
    function instant(v) {
      const m = typeof v === 'string' ? /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2})(:\d{2})?(?:\.(\d{1,9}))?(Z|[+-]\d{2}:?\d{2})?)?$/i.exec(v.trim()) : null;
      if (!m) return NaN;
      const fuseau = (m[5] ?? '').toUpperCase().replace(/^(.\d{2})(\d{2})$/, '$1:$2');
      return Date.parse(m[1] + 'T' + (m[2] ?? '00:00') + (m[3] ?? ':00') + '.' + (m[4] ?? '').slice(0, 3).padEnd(3, '0') + fuseau);
    }
    return Math.sign(instant(gauche) - instant(droite));
  }
`;

export const DATES_SWIFT = String.raw`
/** Un seul calendrier pour toute l'application : en créer un à chaque date se voyait dans une longue liste. */
let calendrierHumalis: Calendar = {
    var c = Calendar(identifier: .gregorian)
    c.timeZone = .autoupdatingCurrent
    return c
}()

/** Le nombre de jours depuis le 1er janvier 1970 ; un jour qui n'existe pas (31 février) déborde sur le mois suivant. */
private func joursDepuis1970(_ annee: Int, _ mois: Int, _ jour: Int) -> Int {
    let a = mois <= 2 ? annee - 1 : annee
    let ere = (a >= 0 ? a : a - 399) / 400, dansEre = a - ere * 400
    let dansAnnee = (153 * (mois + (mois > 2 ? -3 : 9)) + 2) / 5 + jour - 1
    return ere * 146097 + dansEre * 365 + dansEre / 4 - dansEre / 100 + dansAnnee - 719468
}

/** L'année, le mois et le jour d'un nombre de jours depuis le 1er janvier 1970. */
private func dateDesJours(_ jours: Int) -> (Int, Int, Int) {
    let z = jours + 719468, ere = (z >= 0 ? z : z - 146096) / 146097, dansEre = z - ere * 146097
    let an = (dansEre - dansEre / 1460 + dansEre / 36524 - dansEre / 146096) / 365
    let dansAnnee = dansEre - (365 * an + an / 4 - an / 100), m = (5 * dansAnnee + 2) / 153
    let mois = m < 10 ? m + 3 : m - 9
    return (an + ere * 400 + (mois <= 2 ? 1 : 0), mois, dansAnnee - (153 * m + 2) / 5 + 1)
}

/**
 * Les millisecondes d'un jour ou d'un instant écrit ; « aFuseau » : il dit le sien (« Z », « +02:00 ») ; « secondes » : il
 * les écrit. Lu caractère par caractère : une expression régulière coûtait plusieurs millièmes de seconde par date.
 */
private func instantLuHumalis(_ texte: String?) -> (ms: Double, aFuseau: Bool, secondes: Bool) {
    let illisible = (ms: Double.nan, aFuseau: false, secondes: false)
    guard var texte = texte?.trimmingCharacters(in: .whitespacesAndNewlines) else { return illisible }
    return texte.withUTF8 { c in
        var i = 0
        func chiffres(_ combien: Int) -> Int? {
            guard i + combien <= c.count else { return nil }
            var n = 0
            for k in i..<(i + combien) { guard c[k] >= 48, c[k] <= 57 else { return nil }; n = n * 10 + Int(c[k] - 48) }
            i += combien
            return n
        }
        func signe(_ s: UInt8) -> Bool { if i < c.count, c[i] == s { i += 1; return true }; return false }
        guard let annee = chiffres(4), signe(45), let mois = chiffres(2), signe(45), let jour = chiffres(2), (1...12).contains(mois), (1...31).contains(jour) else { return illisible }
        var heure = 0, minute = 0, seconde = 0, milli = 0, decalage: Int?, aSecondes = false
        if i < c.count {
            guard signe(84) || signe(116) || signe(32), let h = chiffres(2), signe(58), let m = chiffres(2), h < 24, m < 60 else { return illisible }
            (heure, minute) = (h, m)
            if signe(58) { guard let s = chiffres(2), s < 60 else { return illisible }; seconde = s; aSecondes = true }
            if signe(46) {
                var lus = 0
                while let d = chiffres(1) { if lus < 3 { milli = milli * 10 + d }; lus += 1; if lus > 9 { return illisible } }
                guard lus > 0 else { return illisible }
                for _ in min(lus, 3)..<3 { milli *= 10 }
            }
            if signe(90) || signe(122) { decalage = 0 } else if i < c.count {
                let moins = c[i] == 45
                guard signe(43) || signe(45), let h = chiffres(2) else { return illisible }
                _ = signe(58)
                guard let m = chiffres(2), h * 60 + m <= 18 * 60 else { return illisible }
                decalage = (h * 3600 + m * 60) * (moins ? -1 : 1)
            }
            guard i == c.count else { return illisible }
        }
        if let decalage {
            let total = joursDepuis1970(annee, mois, jour) * 86400 + heure * 3600 + minute * 60 + seconde - decalage
            return (Double(total) * 1000 + Double(milli), true, aSecondes)
        }
        guard let date = calendrierHumalis.date(from: DateComponents(year: annee, month: mois, day: jour, hour: heure, minute: minute, second: seconde)) else { return illisible }
        return ((date.timeIntervalSince1970 * 1000).rounded() + Double(milli), false, aSecondes)
    }
}

/** L'ordre de deux dates d'une API : -1, 0 ou 1 ; « pas un nombre » si l'une manque ou ne se lit pas. */
func comparerDatesHumalis(_ gauche: String?, _ droite: String?) -> Double {
    let ecart = instantLuHumalis(gauche).ms - instantLuHumalis(droite).ms
    return ecart.isNaN ? .nan : ecart < 0 ? -1 : ecart > 0 ? 1 : 0
}

/** Le jour d'une date, « AAAA-MM-JJ » : celui de l'appareil pour un instant avec son fuseau, sinon le jour écrit. */
func jourLocalHumalis(_ texte: String) -> String {
    let lu = instantLuHumalis(texte)
    guard lu.aFuseau, !lu.ms.isNaN else { return String(texte.prefix(10)) }
    let secondes = Int((lu.ms / 1000).rounded(.down)) + TimeZone.autoupdatingCurrent.secondsFromGMT(for: Date(timeIntervalSince1970: lu.ms / 1000))
    let (a, m, j) = dateDesJours(Int((Double(secondes) / 86400).rounded(.down)))
    return ecrireDateHumalis(a, m, j)
}

/** « 2026-01-07 ». */
func ecrireDateHumalis(_ annee: Int, _ mois: Int, _ jour: Int) -> String {
    func deux(_ n: Int) -> String { n < 10 ? "0\(n)" : "\(n)" }
    return "\(annee < 1000 ? String(repeating: "0", count: max(0, 4 - "\(annee)".count)) : "")\(annee)-\(deux(mois))-\(deux(jour))"
}

/** « 14:05 », l'heure d'un instant complet dans un fuseau ; rien si le texte n'en est pas un. */
func heureDInstantHumalis(_ texte: String, _ fuseau: TimeZone) -> String? {
    let lu = instantLuHumalis(texte)
    guard lu.aFuseau, lu.secondes, !lu.ms.isNaN else { return nil }
    let secondes = Int((lu.ms / 1000).rounded(.down)) + fuseau.secondsFromGMT(for: Date(timeIntervalSince1970: lu.ms / 1000))
    let minutes = ((secondes % 86400 + 86400) % 86400) / 60
    return "\(minutes / 60 < 10 ? "0" : "")\(minutes / 60):\(minutes % 60 < 10 ? "0" : "")\(minutes % 60)"
}
`;

export const DATES_KOTLIN = String.raw`
private val DATE_API_HUMALIS = Regex("([0-9]{4}-[0-9]{2}-[0-9]{2})(?:[Tt ]([0-9]{2}:[0-9]{2})(:[0-9]{2})?(?:\\.([0-9]{1,9}))?([Zz]|[+-][0-9]{2}:?[0-9]{2})?)?")

private fun instantApiHumalis(v: Any?): Double {
    val m = (v as? String)?.trim()?.let { DATE_API_HUMALIS.matchEntire(it) } ?: return Double.NaN
    val (jour, heure, secondes, fraction, fuseau) = m.destructured
    return try {
        val local = java.time.LocalDateTime.parse(jour + "T" + heure.ifEmpty { "00:00" } + secondes.ifEmpty { ":00" })
        val zone = when {
            fuseau.isEmpty() -> java.time.ZoneId.systemDefault()
            fuseau.equals("z", ignoreCase = true) -> java.time.ZoneOffset.UTC
            else -> java.time.ZoneOffset.of(fuseau)
        }
        (local.atZone(zone).toEpochSecond() * 1000 + fraction.take(3).padEnd(3, '0').toLong()).toDouble()
    } catch (_: java.time.DateTimeException) {
        Double.NaN
    }
}

/** L'ordre de deux dates d'une API : -1, 0 ou 1 ; « pas un nombre » si l'une manque ou ne se lit pas. */
fun comparerDatesHumalis(gauche: Any?, droite: Any?): Double = Math.signum(instantApiHumalis(gauche) - instantApiHumalis(droite))

/** Le jour d'une date, « AAAA-MM-JJ » : celui de l'appareil pour un instant avec son fuseau, sinon le jour écrit. */
fun jourLocalHumalis(v: Any?): String {
    val ecrit = (v as? String) ?: v?.toString() ?: ""
    val ms = if (DATE_API_HUMALIS.matchEntire(ecrit.trim())?.groupValues?.get(5).isNullOrEmpty()) Double.NaN else instantApiHumalis(ecrit)
    if (ms.isNaN()) return ecrit.take(10)
    return java.time.Instant.ofEpochMilli(ms.toLong()).atZone(java.time.ZoneId.systemDefault()).toLocalDate().toString()
}
`;

export const DATES_CS = String.raw`
    private static double InstantApi(object? v)
    {
        var m = System.Text.RegularExpressions.Regex.Match((v as string)?.Trim() ?? "", @"\A([0-9]{4}-[0-9]{2}-[0-9]{2})(?:[Tt ]([0-9]{2}:[0-9]{2})(:[0-9]{2})?(?:\.([0-9]{1,9}))?([Zz]|[+-][0-9]{2}:?[0-9]{2})?)?\z");
        if (!m.Success) return double.NaN;
        string G(int i, string sinon) => m.Groups[i].Success ? m.Groups[i].Value : sinon;
        var fuseau = G(5, "").ToUpperInvariant();
        if (fuseau.Length == 5) fuseau = fuseau[..3] + ":" + fuseau[3..];
        if (fuseau == "Z") fuseau = "+00:00";
        var texte = G(1, "") + "T" + G(2, "00:00") + G(3, ":00") + fuseau;
        // Sans décalage écrit : l'heure de l'appareil.
        if (!DateTimeOffset.TryParseExact(texte, fuseau.Length == 0 ? "yyyy-MM-dd'T'HH:mm:ss" : "yyyy-MM-dd'T'HH:mm:sszzz", System.Globalization.CultureInfo.InvariantCulture, System.Globalization.DateTimeStyles.AssumeLocal, out var lue)) return double.NaN;
        return lue.ToUnixTimeMilliseconds() + int.Parse(G(4, "")[..Math.Min(3, G(4, "").Length)].PadRight(3, '0'), System.Globalization.CultureInfo.InvariantCulture);
    }

    /// <summary>L'ordre de deux dates d'une API : -1, 0 ou 1 ; « pas un nombre » si l'une manque ou ne se lit pas.</summary>
    public static double ComparerDates(object? gauche, object? droite)
    {
        var ecart = InstantApi(gauche) - InstantApi(droite);
        return double.IsNaN(ecart) ? double.NaN : Math.Sign(ecart);
    }

    /// <summary>Le jour d'une date, « AAAA-MM-JJ » : celui de l'appareil pour un instant avec son fuseau, sinon le jour écrit.</summary>
    public static string JourLocal(string texte)
    {
        var jour = texte.Length > 10 ? texte[..10] : texte;
        if (!System.Text.RegularExpressions.Regex.IsMatch(texte, @"[0-9]{2}:[0-9]{2}.*([Zz]|[+-][0-9]{2}:?[0-9]{2})\z")) return jour;
        var ms = InstantApi(texte);
        return double.IsNaN(ms) ? jour : DateTimeOffset.FromUnixTimeMilliseconds((long)ms).ToLocalTime().ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture);
    }
`;
