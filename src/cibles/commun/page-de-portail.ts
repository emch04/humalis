/**
 * Une page HTML à la place d'une réponse : un portail Wi-Fi ou un relais a parlé pour le serveur. Rien n'est arrivé, l'envoi attend.
 * Ajouté au bout du fichier qui parle au serveur, seulement s'il s'en sert.
 */
const CODES = {
  swift: ['PageDePortail.est(', String.raw`
/** Une page à la place d'une réponse : un portail Wi-Fi ou un relais a parlé pour le serveur. */
enum PageDePortail {
    static func est(_ donnees: Data) -> Bool {
        String(decoding: donnees.prefix(400), as: UTF8.self).range(of: "^[\\s\\uFEFF]*<(?:!doctype\\s+html|html)\\b", options: [.regularExpression, .caseInsensitive]) != nil
    }
}
`],
  kotlin: ['estUnePage(', String.raw`
/** Une page à la place d'une réponse : un portail Wi-Fi ou un relais a parlé pour le serveur. */
private val DEBUT_DE_PAGE = Regex("^[\\s\\uFEFF]*<(?:!doctype\\s+html|html)\\b", RegexOption.IGNORE_CASE)
private fun estUnePage(corps: String): Boolean = DEBUT_DE_PAGE.containsMatchIn(corps.take(400))
`],
  cs: ['PageDePortail.Est(', String.raw`
/// <summary>Une page à la place d'une réponse : un portail Wi-Fi ou un relais a parlé pour le serveur.</summary>
internal static class PageDePortail
{
    public static bool Est(string? corps) => System.Text.RegularExpressions.Regex.IsMatch((corps ?? "")[..Math.Min(400, corps?.Length ?? 0)], "^[\\s\\uFEFF]*<(?:!doctype\\s+html|html)\\b", System.Text.RegularExpressions.RegexOptions.IgnoreCase | System.Text.RegularExpressions.RegexOptions.CultureInvariant);
}
`],
} as const;

export const avecPageDePortail = (code: string, langue: keyof typeof CODES): string => (code.includes(CODES[langue][0]) ? `${code.trimEnd()}\n${CODES[langue][1]}` : code);
