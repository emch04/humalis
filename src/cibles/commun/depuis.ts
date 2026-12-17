/**
 * « {debut depuis} » : « il y a 5 minutes », « 5 minutes ago », dans la langue du texte. Les mots sont écrits ici, une
 * seule fois, pour toutes les cibles : les systèmes ne connaissent pas tous le swahili et le lingala. Ces fonctions sont
 * recopiées telles quelles dans les projets produits : rien ne vient d'ailleurs.
 */

/** Pour chaque langue : moins d'une minute, puis la minute, l'heure, le jour, le mois et l'an, chacun pour un et pour plusieurs. */
export function motsDesDurees(): Record<string, string[]> {
  return {
    fr: ['à l’instant', 'il y a # minute', 'il y a # minutes', 'il y a # heure', 'il y a # heures', 'il y a # jour', 'il y a # jours', 'il y a # mois', 'il y a # mois', 'il y a # an', 'il y a # ans'],
    en: ['just now', '# minute ago', '# minutes ago', '# hour ago', '# hours ago', '# day ago', '# days ago', '# month ago', '# months ago', '# year ago', '# years ago'],
    es: ['ahora mismo', 'hace # minuto', 'hace # minutos', 'hace # hora', 'hace # horas', 'hace # día', 'hace # días', 'hace # mes', 'hace # meses', 'hace # año', 'hace # años'],
    pt: ['agora mesmo', 'há # minuto', 'há # minutos', 'há # hora', 'há # horas', 'há # dia', 'há # dias', 'há # mês', 'há # meses', 'há # ano', 'há # anos'],
    sw: ['sasa hivi', 'dakika # iliyopita', 'dakika # zilizopita', 'saa # iliyopita', 'saa # zilizopita', 'siku # iliyopita', 'siku # zilizopita', 'mwezi # uliopita', 'miezi # iliyopita', 'mwaka # uliopita', 'miaka # iliyopita'],
    ln: ['sika oyo', 'eleki miniti #', 'eleki miniti #', 'eleki ngonga #', 'eleki ngonga #', 'eleki mokɔlɔ #', 'eleki mikɔlɔ #', 'eleki sánzá #', 'eleki sánzá #', 'eleki mobú #', 'eleki mibú #'],
  };
}

/** Un nombre de minutes écoulées, en mots. */
export function dureeEcoulee(minutes: number, langue = 'fr'): string {
  const mots = motsDesDurees()[langue] ?? motsDesDurees().fr;
  if (minutes < 1) return mots[0];
  const [rang, n] = minutes < 60 ? [1, minutes] : minutes < 1440 ? [3, Math.floor(minutes / 60)] : minutes < 43200 ? [5, Math.floor(minutes / 1440)] : minutes < 525600 ? [7, Math.floor(minutes / 43200)] : [9, Math.floor(minutes / 525600)];
  return mots[n > 1 ? rang + 1 : rang].replace('#', String(n));
}

/** « il y a 3 jours », « il y a 2 heures », « à l’instant » ; rien pour une valeur absente. */
export function formaterDepuis(valeur: string | null | undefined, langue = 'fr'): string {
  if (!valeur) return '';
  const ecart = Date.now() - new Date(valeur.length === 10 ? `${valeur}T00:00:00` : valeur).getTime();
  return Number.isNaN(ecart) ? '' : dureeEcoulee(Math.floor(ecart / 60000), langue);
}

export const DEPUIS_JS = `${Object.entries({ motsDesDurees, dureeEcoulee, formaterDepuis }).map(([nom, f]) => `  const ${nom} = ${f.toString()};`).join('\n')}\n`;

const liste = (mots: string[]) => mots.map((m) => JSON.stringify(m)).join(', ');
const table = (ligne: (code: string, mots: string) => string) => Object.entries(motsDesDurees()).map(([code, mots]) => `    ${ligne(code, liste(mots))}`).join('\n');

export const DUREES_SWIFT = `private let MOTS_DES_DUREES: [String: [String]] = [
${table((code, mots) => `"${code}": [${mots}],`)}
]

/** Un nombre de minutes écoulées, en mots. */
func dureeEcoulee(_ minutes: Int, langue: String = "fr") -> String {
    let mots = MOTS_DES_DUREES[langue] ?? MOTS_DES_DUREES["fr"]!
    if minutes < 1 { return mots[0] }
    let (rang, n) = minutes < 60 ? (1, minutes) : minutes < 1440 ? (3, minutes / 60) : minutes < 43200 ? (5, minutes / 1440) : minutes < 525600 ? (7, minutes / 43200) : (9, minutes / 525600)
    return mots[n > 1 ? rang + 1 : rang].replacingOccurrences(of: "#", with: String(n))
}`;

export const DUREES_KOTLIN = `private val MOTS_DES_DUREES = mapOf(
${table((code, mots) => `"${code}" to listOf(${mots}),`)}
)

/** Un nombre de minutes écoulées, en mots. */
fun dureeEcoulee(minutes: Long, langue: String = "fr"): String {
    val mots = MOTS_DES_DUREES[langue] ?: MOTS_DES_DUREES.getValue("fr")
    if (minutes < 1) return mots[0]
    val (rang, n) = when {
        minutes < 60 -> 1 to minutes
        minutes < 1440 -> 3 to minutes / 60
        minutes < 43200 -> 5 to minutes / 1440
        minutes < 525600 -> 7 to minutes / 43200
        else -> 9 to minutes / 525600
    }
    return mots[if (n > 1) rang + 1 else rang].replace("#", n.toString())
}`;

export const DUREES_CS = `    private static readonly Dictionary<string, string[]> MotsDesDurees = new()
    {
${table((code, mots) => `    ["${code}"] = new[] { ${mots} },`)}
    };

    /// <summary>Un nombre de minutes écoulées, en mots.</summary>
    public static string DureeEcoulee(int minutes, string langue)
    {
        var mots = MotsDesDurees.GetValueOrDefault(langue) ?? MotsDesDurees["fr"];
        if (minutes < 1) return mots[0];
        var (rang, n) = minutes < 60 ? (1, minutes) : minutes < 1440 ? (3, minutes / 60) : minutes < 43200 ? (5, minutes / 1440) : minutes < 525600 ? (7, minutes / 43200) : (9, minutes / 525600);
        return mots[n > 1 ? rang + 1 : rang].Replace("#", n.ToString(System.Globalization.CultureInfo.InvariantCulture));
    }`;
