/**
 * Le son 3D des jeux (niveau 5G, phrases 51 et 52, et la phrase 28 devenue spatiale) : les constantes et les formules
 * écrites UNE fois, puis recopiées à l'identique dans chaque langage du code produit (JavaScript, Swift, Kotlin, C#),
 * pour que la baisse avec la distance, le Doppler, l'occlusion et l'acoustique d'un lieu soient les mêmes partout.
 *
 * Le moteur de chaque plateforme ne fait que la direction (Web Audio : PannerNode HRTF ; Apple, Android, Windows :
 * le spatialiseur de miniaudio) ; son atténuation et son Doppler à lui sont coupés.
 *
 * Module pur : aucune dépendance `node:*` (il est lu par les générateurs et par les essais).
 */

/** La vitesse du son dans l'air, en m/s. */
export const VITESSE_SON = 343;
/** La portée d'une source sonore de la scène quand elle n'est pas écrite, en mètres. */
export const PORTEE_SON_DEFAUT = 50;
/** Le fondu quand une source disparaît (un « si », une zone qui se décharge), en secondes : sans claquement. */
export const FONDU_ARRET_SON = 0.05;
/** La coupure du passe-bas sans mur, et derrière un mur (« murs qui etouffent le son »), en hertz. */
export const COUPURE_LIBRE = 20000;
export const COUPURE_OCCLUSION = 1200;
/** Le gain gardé derrière un mur. */
export const GAIN_OCCLUSION = 0.6;
/** Le temps pour passer de libre à étouffé (et retour), en secondes. */
export const LISSAGE_OCCLUSION = 0.15;
/** La transition d'une acoustique à une autre, en secondes. */
export const TRANSITION_ACOUSTIQUE = 1;
/** Les bornes du Doppler : une octave vers le bas, une octave vers le haut. */
export const DOPPLER_MIN = 0.5;
export const DOPPLER_MAX = 2;
/** La part de réverbération au plus (reverberation 1). */
export const HUMIDE_MAX = 0.7;
/** Le lissage des vitesses estimées d'un pas à l'autre (0 : figé, 1 : sans lissage). */
export const LISSAGE_VITESSE = 0.2;

/** Les ambiances de « acoustique "…" » : la durée de la réverbération (en secondes) et sa force par défaut (0 à 1). */
export const ACOUSTIQUES: Readonly<Record<string, { duree: number; reverberation: number }>> = {
  exterieur: { duree: 0.5, reverberation: 0.1 },
  foret: { duree: 1, reverberation: 0.2 },
  salle: { duree: 1.3, reverberation: 0.35 },
  couloir: { duree: 1.8, reverberation: 0.4 },
  grotte: { duree: 3.2, reverberation: 0.65 },
  cathedrale: { duree: 5.5, reverberation: 0.75 },
};
export const NOMS_ACOUSTIQUES = Object.keys(ACOUSTIQUES);

type Vec3 = readonly [number, number, number] | readonly number[];

/**
 * Le gain d'une source de la scène à cette distance : une baisse en 1/d au-delà d'une distance de référence (le
 * dixième de la portée, au moins 1 mètre), multipliée par une pente qui s'annule à la portée.
 */
export function gainDistance(distance: number, portee: number): number {
  const p = Math.max(portee, 0.01);
  if (!(distance < p)) return 0;
  const reference = Math.max(1, p / 10);
  return Math.min(1, reference / Math.max(distance, 1e-6)) * (1 - distance / p);
}

/** Le gain d'un son ponctuel (« jouer le son … depuis … ») : la baisse du niveau 3, gardée. */
export function gainPonctuel(distance: number): number {
  return 1 / Math.max(1, distance / 2);
}

/**
 * Le Doppler : la hauteur (1 : inchangée) d'une source qui bouge, entendue par un auditeur qui bouge, le long de
 * l'axe qui les relie. Les vitesses sont en m/s ; la source est ralentie à la moitié de la vitesse du son au plus.
 */
export function hauteurDoppler(source: Vec3, vitesseSource: Vec3, auditeur: Vec3, vitesseAuditeur: Vec3): number {
  const ux = auditeur[0]! - source[0]!, uy = auditeur[1]! - source[1]!, uz = auditeur[2]! - source[2]!;
  const d = Math.sqrt(ux * ux + uy * uy + uz * uz);
  if (d < 1e-6) return 1;
  const vs = (vitesseSource[0]! * ux + vitesseSource[1]! * uy + vitesseSource[2]! * uz) / d;
  const va = (vitesseAuditeur[0]! * ux + vitesseAuditeur[1]! * uy + vitesseAuditeur[2]! * uz) / d;
  const borne = VITESSE_SON * 0.5;
  const h = (VITESSE_SON - Math.max(-borne, Math.min(borne, va))) / (VITESSE_SON - Math.max(-borne, Math.min(borne, vs)));
  return Math.max(DOPPLER_MIN, Math.min(DOPPLER_MAX, h));
}

/** Les réglages d'une acoustique : la durée de sa réverbération et la part de son « humide » (0 à 0,7). */
export function reglagesAcoustique(ambiance: string, reverberation?: number): { duree: number; humide: number } {
  const a = ACOUSTIQUES[ambiance] ?? ACOUSTIQUES.exterieur!;
  const r = reverberation === undefined || !Number.isFinite(reverberation) ? a.reverberation : Math.max(0, Math.min(1, reverberation));
  return { duree: a.duree, humide: r * HUMIDE_MAX };
}

// ─── Les mêmes formules dans chaque langage du code produit ───

/** Un nombre écrit dans un langage à la C : « 0.5 », « 343.0 » (jamais « 0,5 »). */
const flottant = (n: number): string => (Number.isInteger(n) ? `${n}.0` : String(n));

const tableAcoustiques = (entree: (nom: string, duree: string, force: string) => string, separateur: string): string =>
  Object.entries(ACOUSTIQUES).map(([nom, a]) => entree(nom, flottant(a.duree), flottant(a.reverberation))).join(separateur);

/** En JavaScript (le module des jeux du web). */
export const FORMULES_SON_JS = `// Le son 3D : les formules communes (src/cibles/commun/son3d.ts), les mêmes sur chaque plateforme.
const VITESSE_SON = ${VITESSE_SON}, PORTEE_SON_DEFAUT = ${PORTEE_SON_DEFAUT}, FONDU_ARRET_SON = ${FONDU_ARRET_SON};
const COUPURE_LIBRE = ${COUPURE_LIBRE}, COUPURE_OCCLUSION = ${COUPURE_OCCLUSION}, GAIN_OCCLUSION = ${GAIN_OCCLUSION}, LISSAGE_OCCLUSION = ${LISSAGE_OCCLUSION};
const TRANSITION_ACOUSTIQUE = ${TRANSITION_ACOUSTIQUE}, HUMIDE_MAX = ${HUMIDE_MAX}, LISSAGE_VITESSE = ${LISSAGE_VITESSE};
const ACOUSTIQUES = { ${tableAcoustiques((n, d, f) => `${n}: { duree: ${Number(d)}, reverberation: ${Number(f)} }`, ', ')} };
function gainDistanceHumalis(distance, portee) {
  const p = Math.max(portee, 0.01);
  if (!(distance < p)) return 0;
  const reference = Math.max(1, p / 10);
  return Math.min(1, reference / Math.max(distance, 1e-6)) * (1 - distance / p);
}
function gainPonctuelHumalis(distance) {
  return 1 / Math.max(1, distance / 2);
}
function hauteurDopplerHumalis(source, vitesseSource, auditeur, vitesseAuditeur) {
  const ux = auditeur[0] - source[0], uy = auditeur[1] - source[1], uz = auditeur[2] - source[2];
  const d = Math.sqrt(ux * ux + uy * uy + uz * uz);
  if (d < 1e-6) return 1;
  const vs = (vitesseSource[0] * ux + vitesseSource[1] * uy + vitesseSource[2] * uz) / d;
  const va = (vitesseAuditeur[0] * ux + vitesseAuditeur[1] * uy + vitesseAuditeur[2] * uz) / d;
  const borne = VITESSE_SON * 0.5;
  const h = (VITESSE_SON - Math.max(-borne, Math.min(borne, va))) / (VITESSE_SON - Math.max(-borne, Math.min(borne, vs)));
  return Math.max(${DOPPLER_MIN}, Math.min(${DOPPLER_MAX}, h));
}
function reglagesAcoustiqueHumalis(ambiance, reverberation) {
  const a = ACOUSTIQUES[ambiance] ?? ACOUSTIQUES.exterieur;
  const r = reverberation === undefined || !Number.isFinite(reverberation) ? a.reverberation : Math.max(0, Math.min(1, reverberation));
  return { duree: a.duree, humide: r * HUMIDE_MAX };
}`;

/** En Swift (Apple). */
export const FORMULES_SON_SWIFT = `// Le son 3D : les formules communes (les mêmes sur chaque plateforme).
enum FormulesSonHumalis {
    static let vitesseSon = ${flottant(VITESSE_SON)}
    static let porteeDefaut = ${flottant(PORTEE_SON_DEFAUT)}
    static let fonduArret = ${flottant(FONDU_ARRET_SON)}
    static let coupureLibre = ${flottant(COUPURE_LIBRE)}
    static let coupureOcclusion = ${flottant(COUPURE_OCCLUSION)}
    static let gainOcclusion = ${flottant(GAIN_OCCLUSION)}
    static let lissageOcclusion = ${flottant(LISSAGE_OCCLUSION)}
    static let transitionAcoustique = ${flottant(TRANSITION_ACOUSTIQUE)}
    static let humideMax = ${flottant(HUMIDE_MAX)}
    static let lissageVitesse = ${flottant(LISSAGE_VITESSE)}
    static let acoustiques: [String: (duree: Double, reverberation: Double)] = [${tableAcoustiques((n, d, f) => `"${n}": (${d}, ${f})`, ', ')}]

    static func gainDistance(_ distance: Double, _ portee: Double) -> Double {
        let p = max(portee, 0.01)
        if !(distance < p) { return 0 }
        let reference = max(1.0, p / 10)
        return min(1.0, reference / max(distance, 1e-6)) * (1 - distance / p)
    }
    static func gainPonctuel(_ distance: Double) -> Double { 1 / max(1.0, distance / 2) }
    static func hauteurDoppler(_ s: SIMD3<Double>, _ vs: SIMD3<Double>, _ a: SIMD3<Double>, _ va: SIMD3<Double>) -> Double {
        let u = a - s
        let d = (u * u).sum().squareRoot()
        if d < 1e-6 { return 1 }
        let vS = (vs * u).sum() / d, vA = (va * u).sum() / d
        let borne = vitesseSon * 0.5
        let h = (vitesseSon - max(-borne, min(borne, vA))) / (vitesseSon - max(-borne, min(borne, vS)))
        return max(${flottant(DOPPLER_MIN)}, min(${flottant(DOPPLER_MAX)}, h))
    }
    static func reglagesAcoustique(_ ambiance: String, _ reverberation: Double?) -> (duree: Double, humide: Double) {
        let a = acoustiques[ambiance] ?? acoustiques["exterieur"]!
        let r = reverberation.map { $0.isFinite ? max(0, min(1, $0)) : a.reverberation } ?? a.reverberation
        return (a.duree, r * humideMax)
    }
}
`;

/** En Kotlin (Android). */
export const FORMULES_SON_KOTLIN = `// Le son 3D : les formules communes (les mêmes sur chaque plateforme).
object FormulesSonHumalis {
    const val VITESSE_SON = ${flottant(VITESSE_SON)}
    const val PORTEE_DEFAUT = ${flottant(PORTEE_SON_DEFAUT)}
    const val FONDU_ARRET = ${flottant(FONDU_ARRET_SON)}
    const val COUPURE_LIBRE = ${flottant(COUPURE_LIBRE)}
    const val COUPURE_OCCLUSION = ${flottant(COUPURE_OCCLUSION)}
    const val GAIN_OCCLUSION = ${flottant(GAIN_OCCLUSION)}
    const val LISSAGE_OCCLUSION = ${flottant(LISSAGE_OCCLUSION)}
    const val TRANSITION_ACOUSTIQUE = ${flottant(TRANSITION_ACOUSTIQUE)}
    const val HUMIDE_MAX = ${flottant(HUMIDE_MAX)}
    const val LISSAGE_VITESSE = ${flottant(LISSAGE_VITESSE)}
    val ACOUSTIQUES: Map<String, Pair<Double, Double>> = mapOf(${tableAcoustiques((n, d, f) => `"${n}" to (${d} to ${f})`, ', ')})

    fun gainDistance(distance: Double, portee: Double): Double {
        val p = maxOf(portee, 0.01)
        if (!(distance < p)) return 0.0
        val reference = maxOf(1.0, p / 10.0)
        return minOf(1.0, reference / maxOf(distance, 1e-6)) * (1.0 - distance / p)
    }
    fun gainPonctuel(distance: Double): Double = 1.0 / maxOf(1.0, distance / 2.0)
    fun hauteurDoppler(s: DoubleArray, vs: DoubleArray, a: DoubleArray, va: DoubleArray): Double {
        val ux = a[0] - s[0]; val uy = a[1] - s[1]; val uz = a[2] - s[2]
        val d = Math.sqrt(ux * ux + uy * uy + uz * uz)
        if (d < 1e-6) return 1.0
        val vS = (vs[0] * ux + vs[1] * uy + vs[2] * uz) / d
        val vA = (va[0] * ux + va[1] * uy + va[2] * uz) / d
        val borne = VITESSE_SON * 0.5
        val h = (VITESSE_SON - maxOf(-borne, minOf(borne, vA))) / (VITESSE_SON - maxOf(-borne, minOf(borne, vS)))
        return maxOf(${flottant(DOPPLER_MIN)}, minOf(${flottant(DOPPLER_MAX)}, h))
    }
    fun reglagesAcoustique(ambiance: String, reverberation: Double?): Pair<Double, Double> {
        val a = ACOUSTIQUES[ambiance] ?: ACOUSTIQUES.getValue("exterieur")
        val r = if (reverberation == null || !reverberation.isFinite()) a.second else maxOf(0.0, minOf(1.0, reverberation))
        return a.first to r * HUMIDE_MAX
    }
}
`;

/** En C# (Windows). */
export const FORMULES_SON_CS = `// Le son 3D : les formules communes (les mêmes sur chaque plateforme).
public static class FormulesSonHumalis
{
    public const double VitesseSon = ${flottant(VITESSE_SON)};
    public const double PorteeDefaut = ${flottant(PORTEE_SON_DEFAUT)};
    public const double FonduArret = ${flottant(FONDU_ARRET_SON)};
    public const double CoupureLibre = ${flottant(COUPURE_LIBRE)};
    public const double CoupureOcclusion = ${flottant(COUPURE_OCCLUSION)};
    public const double GainOcclusion = ${flottant(GAIN_OCCLUSION)};
    public const double LissageOcclusion = ${flottant(LISSAGE_OCCLUSION)};
    public const double TransitionAcoustique = ${flottant(TRANSITION_ACOUSTIQUE)};
    public const double HumideMax = ${flottant(HUMIDE_MAX)};
    public const double LissageVitesse = ${flottant(LISSAGE_VITESSE)};
    public static readonly System.Collections.Generic.Dictionary<string, (double Duree, double Reverberation)> Acoustiques = new()
    {
        ${tableAcoustiques((n, d, f) => `["${n}"] = (${d}, ${f})`, ', ')}
    };

    public static double GainDistance(double distance, double portee)
    {
        var p = System.Math.Max(portee, 0.01);
        if (!(distance < p)) return 0;
        var reference = System.Math.Max(1.0, p / 10);
        return System.Math.Min(1.0, reference / System.Math.Max(distance, 1e-6)) * (1 - distance / p);
    }
    public static double GainPonctuel(double distance) => 1 / System.Math.Max(1.0, distance / 2);
    public static double HauteurDoppler(double[] s, double[] vs, double[] a, double[] va)
    {
        double ux = a[0] - s[0], uy = a[1] - s[1], uz = a[2] - s[2];
        var d = System.Math.Sqrt(ux * ux + uy * uy + uz * uz);
        if (d < 1e-6) return 1;
        var vS = (vs[0] * ux + vs[1] * uy + vs[2] * uz) / d;
        var vA = (va[0] * ux + va[1] * uy + va[2] * uz) / d;
        var borne = VitesseSon * 0.5;
        var h = (VitesseSon - System.Math.Max(-borne, System.Math.Min(borne, vA))) / (VitesseSon - System.Math.Max(-borne, System.Math.Min(borne, vS)));
        return System.Math.Max(${flottant(DOPPLER_MIN)}, System.Math.Min(${flottant(DOPPLER_MAX)}, h));
    }
    public static (double Duree, double Humide) ReglagesAcoustique(string ambiance, double? reverberation)
    {
        var a = Acoustiques.TryGetValue(ambiance, out var t) ? t : Acoustiques["exterieur"];
        var r = reverberation is double v && double.IsFinite(v) ? System.Math.Max(0, System.Math.Min(1, v)) : a.Reverberation;
        return (a.Duree, r * HumideMax);
    }
}
`;
