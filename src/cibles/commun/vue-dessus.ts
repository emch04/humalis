/**
 * L'interface par-dessus une scène (I1 à I3) : ce que les quatre plateformes partagent, écrit une fois ici et recopié
 * à l'identique dans chaque langage par les générateurs du bas (JavaScript, Swift, Kotlin, C#). Sans `node:*`.
 *
 * La vue de dessus d'une scène 3d : l'œil à `hauteur` mètres au-dessus du centre, le regard vers le bas, le nord
 * (−z) en haut de la case, une perspective de 60° (la hauteur règle donc ce qu'on voit : demi-largeur vue =
 * hauteur × tan 30°). Le centre : la fiche suivie, sinon le milieu des formes posées. La hauteur par défaut (« de quoi
 * voir la portée de la scène ») : la demi-étendue des formes posées, plus 10 %, divisée par tan 30°, 30 m au moins.
 *
 * La passe est allégée (justification dans le plan de construction) : sans ombres, sans ciel, sans brouillard, avec le
 * niveau de détail le plus grossier des terrains.
 */

import { tangente } from './maths-exactes.js';

/** Le champ de vision de la vue de dessus, en degrés. */
export const CHAMP_VUE_DESSUS = 60;
/** tan(30°) : la demi-largeur vue à 1 mètre de hauteur. */
export const TAN_DEMI_CHAMP_VUE_DESSUS = tangente((CHAMP_VUE_DESSUS / 2) * (Math.PI / 180));
/** La hauteur par défaut ne descend pas sous 30 mètres. */
export const HAUTEUR_VUE_DESSUS_MIN = 30;
/** 10 % de marge autour des formes posées. */
export const MARGE_VUE_DESSUS = 1.1;
/** La demi-étendue d'une scène sans forme posée, en mètres. */
export const DEMI_ETENDUE_VIDE = 20;
/** Les plans proche et lointain (le lointain s'ajoute à la hauteur). */
export const PROCHE_VUE_DESSUS = 0.1;
export const LOIN_VUE_DESSUS = 1000;
/** Le fond de la case quand la scène n'en a pas (un gris-vert sombre, lisible sous les formes claires). */
export const FOND_VUE_DESSUS = [0.11, 0.13, 0.15] as const;

/** La marge entre le bord de la scène et les éléments, et l'espace entre deux éléments d'une même place (points). */
export const MARGE_PAR_DESSUS = 12;
export const ESPACE_PAR_DESSUS = 8;

/** Les genres de formes 3d qui comptent dans l'étendue de la scène (ce qui est posé au sol). */
export const GENRES_ETENDUE = ['cube', 'sphere', 'plan', 'modele', 'vehicule', 'personnage', 'terrain', 'zone', 'morceau'] as const;

/** La hauteur par défaut, pour une demi-étendue des formes posées (mètres). */
export function hauteurVueDessus(demiEtendue: number): number {
  return Math.max(HAUTEUR_VUE_DESSUS_MIN, (demiEtendue * MARGE_VUE_DESSUS) / TAN_DEMI_CHAMP_VUE_DESSUS);
}

/** L'étendue de boîtes posées (x, z, demi-largeur en x, demi-profondeur en z) : le centre et la demi-étendue. */
export function etendueVueDessus(boites: readonly (readonly [number, number, number, number])[]): { cx: number; cz: number; demi: number } {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const [x, z, dx, dz] of boites) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
    x0 = Math.min(x0, x - dx);
    x1 = Math.max(x1, x + dx);
    z0 = Math.min(z0, z - dz);
    z1 = Math.max(z1, z + dz);
  }
  if (x0 > x1) return { cx: 0, cz: 0, demi: DEMI_ETENDUE_VIDE };
  return { cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, demi: Math.max((x1 - x0) / 2, (z1 - z0) / 2, 1) };
}

/**
 * La matrice de vue (colonnes, comme WebGL et Metal) d'un œil qui regarde vers le bas, le nord (−z) en haut :
 * x de l'écran = x du monde, y de l'écran = −z du monde, l'œil regarde vers −y.
 */
export function matriceVueDessus(ex: number, ey: number, ez: number): number[] {
  return [1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, -ex, ez, -ey, 1];
}

// ─── La vue de dessus hors écran (« une image sur deux si la scène est lourde ») ───

/** La texture de la vue de dessus : la moitié des pixels de sa case, de 64 à 512 de côté. */
export const RESOLUTION_VUE_DESSUS = 0.5;
export const TEXTURE_VUE_DESSUS_MIN = 64;
export const TEXTURE_VUE_DESSUS_MAX = 512;
/**
 * La scène est « lourde » quand la durée moyenne d'une image passe 18 ms (moins de 55 images par seconde) ; elle
 * redevient légère sous 15 ms. La moyenne est lissée (10 % de la dernière image) ; une image de plus de 100 ms compte
 * pour 100.
 */
export const SEUIL_LOURDE_MS = 18;
export const SEUIL_LEGERE_MS = 15;
export const LISSAGE_IMAGE = 0.1;
export const DUREE_IMAGE_DEPART_MS = 1000 / 60;

/** La taille de la texture pour une case de l × h pixels. */
export function tailleTextureVueDessus(l: number, h: number): [number, number] {
  const t = (v: number) => Math.max(TEXTURE_VUE_DESSUS_MIN, Math.min(TEXTURE_VUE_DESSUS_MAX, Math.round(v * RESOLUTION_VUE_DESSUS)));
  return [t(l), t(h)];
}

/**
 * Le rythme de la vue de dessus : `avancer` reçoit la durée de l'image écoulée et dit s'il faut redessiner la texture.
 * Légère : à chaque image. Lourde : une image sur deux (la texture d'avant est recopiée dans la case entre-temps).
 */
export class RythmeVueDessus {
  moyenne = DUREE_IMAGE_DEPART_MS;
  lourde = false;
  image = 0;
  avancer(dureeMs: number): boolean {
    this.moyenne += (Math.max(0, Math.min(100, dureeMs)) - this.moyenne) * LISSAGE_IMAGE;
    if (!this.lourde && this.moyenne > SEUIL_LOURDE_MS) this.lourde = true;
    else if (this.lourde && this.moyenne < SEUIL_LEGERE_MS) this.lourde = false;
    this.image++;
    return !this.lourde || this.image % 2 === 0;
  }
}

function rythmeJs(): string {
  return `function tailleTextureVueDessus(l, h) {
  const t = (v) => Math.max(${n(TEXTURE_VUE_DESSUS_MIN)}, Math.min(${n(TEXTURE_VUE_DESSUS_MAX)}, Math.round(v * ${n(RESOLUTION_VUE_DESSUS)})));
  return [t(l), t(h)];
}
class RythmeVueDessus {
  constructor() { this.moyenne = ${n(DUREE_IMAGE_DEPART_MS)}; this.lourde = false; this.image = 0; }
  avancer(dureeMs) {
    this.moyenne += (Math.max(0, Math.min(100, dureeMs)) - this.moyenne) * ${n(LISSAGE_IMAGE)};
    if (!this.lourde && this.moyenne > ${n(SEUIL_LOURDE_MS)}) this.lourde = true;
    else if (this.lourde && this.moyenne < ${n(SEUIL_LEGERE_MS)}) this.lourde = false;
    this.image++;
    return !this.lourde || this.image % 2 === 0;
  }
}
`;
}

function rythmeSwift(): string {
  return `/// La vue de dessus hors écran : la taille de sa texture, et son rythme (une image sur deux si la scène est lourde).
func tailleTextureVueDessus(_ l: Double, _ h: Double) -> (Int, Int) {
    func t(_ v: Double) -> Int { max(${n(TEXTURE_VUE_DESSUS_MIN)}, min(${n(TEXTURE_VUE_DESSUS_MAX)}, Int((v * ${n(RESOLUTION_VUE_DESSUS)}).rounded()))) }
    return (t(l), t(h))
}
final class RythmeVueDessusHumalis {
    var moyenne = ${n(DUREE_IMAGE_DEPART_MS)}
    var lourde = false
    var image = 0
    func avancer(_ dureeMs: Double) -> Bool {
        moyenne += (max(0, min(100, dureeMs)) - moyenne) * ${n(LISSAGE_IMAGE)}
        if !lourde && moyenne > ${d(SEUIL_LOURDE_MS)} { lourde = true } else if lourde && moyenne < ${d(SEUIL_LEGERE_MS)} { lourde = false }
        image += 1
        return !lourde || image % 2 == 0
    }
}
`;
}

function rythmeKotlin(): string {
  return `/** La vue de dessus hors écran : la taille de sa texture, et son rythme (une image sur deux si la scène est lourde). */
fun tailleTextureVueDessus(l: Double, h: Double): IntArray {
    fun t(v: Double): Int = maxOf(${n(TEXTURE_VUE_DESSUS_MIN)}, minOf(${n(TEXTURE_VUE_DESSUS_MAX)}, Math.round(v * ${n(RESOLUTION_VUE_DESSUS)}).toInt()))
    return intArrayOf(t(l), t(h))
}
class RythmeVueDessusHumalis {
    var moyenne = ${n(DUREE_IMAGE_DEPART_MS)}
    var lourde = false
    var image = 0
    fun avancer(dureeMs: Double): Boolean {
        moyenne += (maxOf(0.0, minOf(100.0, dureeMs)) - moyenne) * ${n(LISSAGE_IMAGE)}
        if (!lourde && moyenne > ${d(SEUIL_LOURDE_MS)}) lourde = true else if (lourde && moyenne < ${d(SEUIL_LEGERE_MS)}) lourde = false
        image++
        return !lourde || image % 2 == 0
    }
}
`;
}

function rythmeCs(): string {
  return `/// <summary>La vue de dessus hors écran : la taille de sa texture, et son rythme (une image sur deux si la scène est lourde).</summary>
public sealed class RythmeVueDessusHumalis
{
    public double Moyenne = ${n(DUREE_IMAGE_DEPART_MS)};
    public bool Lourde;
    public int Image;
    public static (int L, int H) Taille(double l, double h)
    {
        static int T(double v) => System.Math.Max(${n(TEXTURE_VUE_DESSUS_MIN)}, System.Math.Min(${n(TEXTURE_VUE_DESSUS_MAX)}, (int)System.Math.Round(v * ${n(RESOLUTION_VUE_DESSUS)})));
        return (T(l), T(h));
    }
    public bool Avancer(double dureeMs)
    {
        Moyenne += (System.Math.Max(0, System.Math.Min(100, dureeMs)) - Moyenne) * ${n(LISSAGE_IMAGE)};
        if (!Lourde && Moyenne > ${d(SEUIL_LOURDE_MS)}) Lourde = true; else if (Lourde && Moyenne < ${d(SEUIL_LEGERE_MS)}) Lourde = false;
        Image++;
        return !Lourde || Image % 2 == 0;
    }
}
`;
}

// ─── Les recopies, une par langage (mêmes nombres, écrits en toutes lettres) ───

const n = (v: number) => String(v);

/** JavaScript (moteur web et bureau). */
export function vueDessusJs(): string {
  return `const CHAMP_VUE_DESSUS = ${n(CHAMP_VUE_DESSUS)};
const TAN_DEMI_CHAMP_VUE_DESSUS = ${n(TAN_DEMI_CHAMP_VUE_DESSUS)};
const PROCHE_VUE_DESSUS = ${n(PROCHE_VUE_DESSUS)}, LOIN_VUE_DESSUS = ${n(LOIN_VUE_DESSUS)};
const FOND_VUE_DESSUS = [${FOND_VUE_DESSUS.join(', ')}];
function hauteurVueDessus(demi) { return Math.max(${n(HAUTEUR_VUE_DESSUS_MIN)}, (demi * ${n(MARGE_VUE_DESSUS)}) / TAN_DEMI_CHAMP_VUE_DESSUS); }
function etendueVueDessus(boites) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const [x, z, dx, dz] of boites) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
    x0 = Math.min(x0, x - dx); x1 = Math.max(x1, x + dx); z0 = Math.min(z0, z - dz); z1 = Math.max(z1, z + dz);
  }
  if (x0 > x1) return { cx: 0, cz: 0, demi: ${n(DEMI_ETENDUE_VIDE)} };
  return { cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, demi: Math.max((x1 - x0) / 2, (z1 - z0) / 2, 1) };
}
function matriceVueDessus(ex, ey, ez) { return [1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, -ex, ez, -ey, 1]; }
` + rythmeJs();
}

const d = (v: number) => (Number.isInteger(v) ? `${v}.0` : String(v));

/** Swift (Apple, simd en colonnes). */
export function vueDessusSwift(): string {
  return `enum VueDessusHumalis {
    static let champ: Float = ${d(CHAMP_VUE_DESSUS)}
    static let tanDemiChamp: Double = ${n(TAN_DEMI_CHAMP_VUE_DESSUS)}
    static let proche: Float = ${d(PROCHE_VUE_DESSUS)}
    static let loin: Float = ${d(LOIN_VUE_DESSUS)}
    static let fond: SIMD3<Float> = SIMD3<Float>(${FOND_VUE_DESSUS.map(d).join(', ')})
    static func hauteur(_ demi: Double) -> Double { max(${d(HAUTEUR_VUE_DESSUS_MIN)}, (demi * ${n(MARGE_VUE_DESSUS)}) / tanDemiChamp) }
    static func etendue(_ boites: [(Double, Double, Double, Double)]) -> (cx: Double, cz: Double, demi: Double) {
        var x0 = Double.infinity, x1 = -Double.infinity, z0 = Double.infinity, z1 = -Double.infinity
        for (x, z, dx, dz) in boites where x.isFinite && z.isFinite {
            x0 = min(x0, x - dx); x1 = max(x1, x + dx); z0 = min(z0, z - dz); z1 = max(z1, z + dz)
        }
        if x0 > x1 { return (0, 0, ${d(DEMI_ETENDUE_VIDE)}) }
        return ((x0 + x1) / 2, (z0 + z1) / 2, max((x1 - x0) / 2, (z1 - z0) / 2, 1))
    }
    static func vue(_ ex: Float, _ ey: Float, _ ez: Float) -> simd_float4x4 {
        simd_float4x4(SIMD4<Float>(1, 0, 0, 0), SIMD4<Float>(0, 0, 1, 0), SIMD4<Float>(0, -1, 0, 0), SIMD4<Float>(-ex, ez, -ey, 1))
    }
}
` + rythmeSwift();
}

/** Kotlin (Android, tableaux en colonnes comme android.opengl.Matrix). */
export function vueDessusKotlin(): string {
  return `object VueDessusHumalis {
    const val CHAMP = ${d(CHAMP_VUE_DESSUS)}f
    const val TAN_DEMI_CHAMP = ${n(TAN_DEMI_CHAMP_VUE_DESSUS)}
    const val PROCHE = ${d(PROCHE_VUE_DESSUS)}f
    const val LOIN = ${d(LOIN_VUE_DESSUS)}f
    val FOND = floatArrayOf(${FOND_VUE_DESSUS.map((v) => `${d(v)}f`).join(', ')})
    fun hauteur(demi: Double): Double = maxOf(${d(HAUTEUR_VUE_DESSUS_MIN)}, (demi * ${n(MARGE_VUE_DESSUS)}) / TAN_DEMI_CHAMP)
    fun etendue(boites: List<DoubleArray>): DoubleArray {
        var x0 = Double.POSITIVE_INFINITY; var x1 = Double.NEGATIVE_INFINITY
        var z0 = Double.POSITIVE_INFINITY; var z1 = Double.NEGATIVE_INFINITY
        for (b in boites) {
            if (!b[0].isFinite() || !b[1].isFinite()) continue
            x0 = minOf(x0, b[0] - b[2]); x1 = maxOf(x1, b[0] + b[2]); z0 = minOf(z0, b[1] - b[3]); z1 = maxOf(z1, b[1] + b[3])
        }
        if (x0 > x1) return doubleArrayOf(0.0, 0.0, ${d(DEMI_ETENDUE_VIDE)})
        return doubleArrayOf((x0 + x1) / 2, (z0 + z1) / 2, maxOf((x1 - x0) / 2, (z1 - z0) / 2, 1.0))
    }
    fun vue(ex: Float, ey: Float, ez: Float): FloatArray = floatArrayOf(1f, 0f, 0f, 0f, 0f, 0f, 1f, 0f, 0f, -1f, 0f, 0f, -ex, ez, -ey, 1f)
}
` + rythmeKotlin();
}

/** C# (Windows ; des tableaux en colonnes, comme le moteur Direct3D de Humalis). */
export function vueDessusCs(): string {
  return `public static class VueDessusHumalis
{
    public const float Champ = ${d(CHAMP_VUE_DESSUS)}f;
    public const double TanDemiChamp = ${n(TAN_DEMI_CHAMP_VUE_DESSUS)};
    public const float Proche = ${d(PROCHE_VUE_DESSUS)}f;
    public const float Loin = ${d(LOIN_VUE_DESSUS)}f;
    public static readonly float[] Fond = { ${FOND_VUE_DESSUS.map((v) => `${d(v)}f`).join(', ')} };
    public static double Hauteur(double demi) => System.Math.Max(${d(HAUTEUR_VUE_DESSUS_MIN)}, (demi * ${n(MARGE_VUE_DESSUS)}) / TanDemiChamp);
    public static (double cx, double cz, double demi) Etendue(System.Collections.Generic.IEnumerable<(double x, double z, double dx, double dz)> boites)
    {
        double x0 = double.PositiveInfinity, x1 = double.NegativeInfinity, z0 = double.PositiveInfinity, z1 = double.NegativeInfinity;
        foreach (var (x, z, dx, dz) in boites)
        {
            if (!double.IsFinite(x) || !double.IsFinite(z)) continue;
            x0 = System.Math.Min(x0, x - dx); x1 = System.Math.Max(x1, x + dx); z0 = System.Math.Min(z0, z - dz); z1 = System.Math.Max(z1, z + dz);
        }
        if (x0 > x1) return (0, 0, ${d(DEMI_ETENDUE_VIDE)});
        return ((x0 + x1) / 2, (z0 + z1) / 2, System.Math.Max(System.Math.Max((x1 - x0) / 2, (z1 - z0) / 2), 1));
    }
    public static float[] Vue(float ex, float ey, float ez) => new float[] { 1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, -ex, ez, -ey, 1 };
}
` + rythmeCs();
}
