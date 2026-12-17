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
/** Les millisecondes d'un jour ou d'un instant écrit ; « aFuseau » : il dit le sien (« Z », « +02:00 »). */
private func instantLuHumalis(_ texte: String?) -> (ms: Double, aFuseau: Bool) {
    guard let texte = texte?.trimmingCharacters(in: .whitespacesAndNewlines),
          let m = texte.wholeMatch(of: #/([0-9]{4})-([0-9]{2})-([0-9]{2})(?:[Tt ]([0-9]{2}):([0-9]{2})(?::([0-9]{2}))?(?:\.([0-9]{1,9}))?([Zz]|[+-][0-9]{2}:?[0-9]{2})?)?/#) else { return (.nan, false) }
    let n = { (s: Substring?) in Int(s ?? "0") ?? 0 }
    var calendrier = Calendar(identifier: .gregorian)
    if let fuseau = m.output.8 {
        let chiffres = fuseau.filter(\.isNumber)
        let secondes = chiffres.isEmpty ? 0 : (n(chiffres.prefix(2)) * 60 + n(chiffres.suffix(2))) * 60 * (fuseau.hasPrefix("-") ? -1 : 1)
        guard let zone = TimeZone(secondsFromGMT: secondes) else { return (.nan, false) }
        calendrier.timeZone = zone
    }
    let (mois, jour, heure, minute, seconde) = (n(m.output.2), n(m.output.3), n(m.output.4), n(m.output.5), n(m.output.6))
    guard (1...12).contains(mois), (1...31).contains(jour), heure < 24, minute < 60, seconde < 60,
          let date = calendrier.date(from: DateComponents(year: n(m.output.1), month: mois, day: jour, hour: heure, minute: minute, second: seconde)) else { return (.nan, false) }
    let fraction = String(m.output.7 ?? "").padding(toLength: 3, withPad: "0", startingAt: 0)
    return ((date.timeIntervalSince1970 * 1000).rounded() + (Double(fraction) ?? 0), m.output.8 != nil)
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
    let c = Calendar(identifier: .gregorian).dateComponents([.year, .month, .day], from: Date(timeIntervalSince1970: lu.ms / 1000))
    return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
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
