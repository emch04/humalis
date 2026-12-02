/**
 * La géométrie de la carte navigable (niveau 5F des jeux, phrase 50) : les triangles de ce que la physique voit comme
 * immobile et solide, avec les mêmes formes que Jolt (src/cibles/commun/physique-web.ts) :
 * - cube : une boîte tournée, centrée sur sa place ;
 * - sphère : centrée sur sa place ;
 * - plan : une dalle de 10 cm sous sa surface ;
 * - modèle : ses triangles au repos (nœuds placés, peaux au repos), à l'échelle, tournés ;
 * - terrain : la grille du HeightFieldShape de Jolt (carrée, puissance de 2, au plus 256, rééchantillonnée).
 *
 * Les cubes, sphères, plans et terrains sont pleins : la construction remplit chaque colonne de leur fond à leur
 * dessus (rien n'est praticable sous eux) ; un modèle est fait de surfaces, comme dans Recast.
 *
 * Module pur (sans `node:*`).
 */

/** Un solide prêt à pixelliser : ses triangles (x, y, z à plat), et s'il est plein. */
export interface SolideNav {
  sommets: Float64Array;
  indices: Uint32Array;
  /** Plein : chaque colonne est remplie de son point le plus bas à son point le plus haut (ou depuis `fond`). */
  plein: boolean;
  /** Le fond d'un terrain : sa colonne commence à cette altitude. */
  fond?: number;
  /** D'où il vient, pour les messages (« ligne 12 », « foret-nord.hscene »). */
  origine?: string;
}

/** Une forme évaluée : les mêmes réglages que ceux que la physique reçoit. */
export interface FormeNav {
  g: 'cube' | 'sphere' | 'plan' | 'mod' | 'terrain';
  x: number;
  y: number;
  z: number;
  l?: number;
  h?: number;
  p?: number;
  r?: number;
  e?: number;
  rx?: number;
  ry?: number;
  rz?: number;
  /** Modèle : ses sommets et ses triangles au repos, dans son repère. */
  modele?: { points: Float32Array | Float64Array; indices: Uint32Array };
  /** Terrain : sa grille d'altitudes [0..1]. */
  terrain?: { colonnes: number; lignes: number; hauteurs: Float32Array };
  origine?: string;
}

const RAD = Math.PI / 180;

/** Le quaternion des angles (degrés), appliqués en y, puis x, puis z : le même que la physique. */
export function quaternionDe(rx: number, ry: number, rz: number): [number, number, number, number] {
  const q = (axe: number[], a: number): number[] => {
    const s = Math.sin((a * RAD) / 2);
    return [axe[0]! * s, axe[1]! * s, axe[2]! * s, Math.cos((a * RAD) / 2)];
  };
  const m = (a: number[], b: number[]): number[] => [
    a[3]! * b[0]! + a[0]! * b[3]! + a[1]! * b[2]! - a[2]! * b[1]!,
    a[3]! * b[1]! - a[0]! * b[2]! + a[1]! * b[3]! + a[2]! * b[0]!,
    a[3]! * b[2]! + a[0]! * b[1]! - a[1]! * b[0]! + a[2]! * b[3]!,
    a[3]! * b[3]! - a[0]! * b[0]! - a[1]! * b[1]! - a[2]! * b[2]!,
  ];
  return m(m(q([0, 1, 0], ry), q([1, 0, 0], rx)), q([0, 0, 1], rz)) as [number, number, number, number];
}

/** Le vecteur v tourné par le quaternion q. */
export function tourner(q: readonly number[], v: readonly number[]): [number, number, number] {
  const [x, y, z, w] = q as [number, number, number, number];
  const tx = 2 * (y * v[2]! - z * v[1]!), ty = 2 * (z * v[0]! - x * v[2]!), tz = 2 * (x * v[1]! - y * v[0]!);
  return [v[0]! + w * tx + (y * tz - z * ty), v[1]! + w * ty + (z * tx - x * tz), v[2]! + w * tz + (x * ty - y * tx)];
}

/** Une boîte (demi-tailles) tournée et placée : 12 triangles, normales vers l'extérieur. */
function boite(cx: number, cy: number, cz: number, dx: number, dy: number, dz: number, q: readonly number[]): { sommets: Float64Array; indices: Uint32Array } {
  const sommets = new Float64Array(24);
  for (let k = 0; k < 8; k++) {
    const p = tourner(q, [k & 1 ? dx : -dx, k & 2 ? dy : -dy, k & 4 ? dz : -dz]);
    sommets[k * 3] = cx + p[0];
    sommets[k * 3 + 1] = cy + p[1];
    sommets[k * 3 + 2] = cz + p[2];
  }
  // Faces : -x, +x, -y, +y, -z, +z ; chaque triangle a (b - a) × (c - a) vers l'extérieur.
  const faces = [
    [0, 4, 6, 2], [1, 3, 7, 5],
    [0, 1, 5, 4], [2, 6, 7, 3],
    [0, 2, 3, 1], [4, 5, 7, 6],
  ];
  const indices: number[] = [];
  for (const [a, b, c, d] of faces) indices.push(a!, b!, c!, a!, c!, d!);
  return { sommets, indices: new Uint32Array(indices) };
}

/** Une sphère : 12 tranches, 8 couches (assez fin pour des cellules de la taille du rayon d'un marcheur). */
function sphere(cx: number, cy: number, cz: number, r: number): { sommets: Float64Array; indices: Uint32Array } {
  const tranches = 16, couches = 10;
  const sommets: number[] = [];
  for (let j = 0; j <= couches; j++) {
    const phi = (j / couches) * Math.PI;
    for (let i = 0; i <= tranches; i++) {
      const theta = (i / tranches) * 2 * Math.PI;
      sommets.push(cx + r * Math.sin(phi) * Math.cos(theta), cy + r * Math.cos(phi), cz + r * Math.sin(phi) * Math.sin(theta));
    }
  }
  const indices: number[] = [];
  const ligne = tranches + 1;
  for (let j = 0; j < couches; j++) {
    for (let i = 0; i < tranches; i++) {
      const a = j * ligne + i, b = a + 1, c = a + ligne, d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }
  const s = new Float64Array(sommets);
  const idx = new Uint32Array(indices);
  orienterVersExterieur(s, idx, cx, cy, cz);
  return { sommets: s, indices: idx };
}

/** Retourne chaque triangle dont la normale regarde vers le centre d'un solide convexe. */
function orienterVersExterieur(s: Float64Array, idx: Uint32Array, cx: number, cy: number, cz: number): void {
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t]! * 3, b = idx[t + 1]! * 3, c = idx[t + 2]! * 3;
    const e0 = [s[b]! - s[a]!, s[b + 1]! - s[a + 1]!, s[b + 2]! - s[a + 2]!];
    const e1 = [s[c]! - s[a]!, s[c + 1]! - s[a + 1]!, s[c + 2]! - s[a + 2]!];
    const n = [e0[1]! * e1[2]! - e0[2]! * e1[1]!, e0[2]! * e1[0]! - e0[0]! * e1[2]!, e0[0]! * e1[1]! - e0[1]! * e1[0]!];
    const m = [(s[a]! + s[b]! + s[c]!) / 3 - cx, (s[a + 1]! + s[b + 1]! + s[c + 1]!) / 3 - cy, (s[a + 2]! + s[b + 2]! + s[c + 2]!) / 3 - cz];
    if (n[0]! * m[0]! + n[1]! * m[1]! + n[2]! * m[2]! < 0) {
      const tmp = idx[t + 1]!;
      idx[t + 1] = idx[t + 2]!;
      idx[t + 2] = tmp;
    }
  }
}

/**
 * La grille du HeightFieldShape de Jolt : la même que dans la physique (carrée, puissance de 2 entre 2 et 256,
 * rééchantillonnée en bilinéaire quand l'image n'est pas déjà carrée et de côté puissance de 2).
 */
export function grilleJolt(colonnes: number, lignes: number, hauteurs: Float32Array): { n: number; echantillons: Float32Array } {
  if (colonnes === lignes && colonnes >= 2 && (colonnes & (colonnes - 1)) === 0) return { n: colonnes, echantillons: hauteurs };
  let n = 2;
  const maxDim = Math.min(256, Math.max(colonnes, lignes));
  while (n < maxDim) n <<= 1;
  const echantillons = new Float32Array(n * n);
  for (let iz = 0; iz < n; iz++) {
    const fz = (iz / (n - 1)) * (lignes - 1);
    const z0 = Math.min(lignes - 1, Math.floor(fz));
    const z1 = Math.min(lignes - 1, z0 + 1);
    const tz = fz - z0;
    for (let ix = 0; ix < n; ix++) {
      const fx = (ix / (n - 1)) * (colonnes - 1);
      const x0 = Math.min(colonnes - 1, Math.floor(fx));
      const x1 = Math.min(colonnes - 1, x0 + 1);
      const tx = fx - x0;
      const h0 = hauteurs[z0 * colonnes + x0]! * (1 - tx) + hauteurs[z0 * colonnes + x1]! * tx;
      const h1 = hauteurs[z1 * colonnes + x0]! * (1 - tx) + hauteurs[z1 * colonnes + x1]! * tx;
      echantillons[iz * n + ix] = h0 * (1 - tz) + h1 * tz;
    }
  }
  return { n, echantillons };
}

/** Les triangles d'une forme évaluée, comme la physique la voit ; undefined si elle n'a pas de géométrie. */
export function solideDe(f: FormeNav): SolideNav | undefined {
  const e = f.e ?? 1;
  const q = quaternionDe(f.rx ?? 0, f.ry ?? 0, f.rz ?? 0);
  if (f.g === 'cube') {
    const d = [(f.l ?? 1) * e / 2, (f.h ?? 1) * e / 2, (f.p ?? 1) * e / 2].map((v) => Math.max(0.005, v));
    return { ...boite(f.x, f.y, f.z, d[0]!, d[1]!, d[2]!, q), plein: true, origine: f.origine };
  }
  if (f.g === 'sphere') {
    return { ...sphere(f.x, f.y, f.z, Math.max(0.005, (f.r ?? 1) * e)), plein: true, origine: f.origine };
  }
  if (f.g === 'plan') {
    // Une dalle de 10 cm sous sa surface : son centre est 5 cm sous la place, dans le repère tourné.
    const c = tourner(q, [0, -0.05, 0]);
    return { ...boite(f.x + c[0], f.y + c[1], f.z + c[2], Math.max(0.005, (f.l ?? 1) * e / 2), 0.05, Math.max(0.005, (f.p ?? 1) * e / 2), q), plein: true, origine: f.origine };
  }
  if (f.g === 'mod' && f.modele) {
    const pts = f.modele.points;
    const sommets = new Float64Array(pts.length);
    for (let i = 0; i < pts.length; i += 3) {
      const p = tourner(q, [pts[i]! * e, pts[i + 1]! * e, pts[i + 2]! * e]);
      sommets[i] = f.x + p[0];
      sommets[i + 1] = f.y + p[1];
      sommets[i + 2] = f.z + p[2];
    }
    return { sommets, indices: f.modele.indices, plein: false, origine: f.origine };
  }
  if (f.g === 'terrain' && f.terrain) {
    const { n, echantillons } = grilleJolt(f.terrain.colonnes, f.terrain.lignes, f.terrain.hauteurs);
    const l = Math.max(0.1, f.l ?? 100), p = Math.max(0.1, f.p ?? 100), h = Math.max(0.01, f.h ?? 20);
    const sommets = new Float64Array(n * n * 3);
    for (let iz = 0; iz < n; iz++) {
      for (let ix = 0; ix < n; ix++) {
        const k = (iz * n + ix) * 3;
        sommets[k] = f.x - l / 2 + (ix * l) / (n - 1);
        sommets[k + 1] = f.y + echantillons[iz * n + ix]! * h;
        sommets[k + 2] = f.z - p / 2 + (iz * p) / (n - 1);
      }
    }
    const indices = new Uint32Array((n - 1) * (n - 1) * 6);
    let t = 0;
    for (let iz = 0; iz < n - 1; iz++) {
      for (let ix = 0; ix < n - 1; ix++) {
        const a = iz * n + ix, b = a + 1, c = a + n, d = c + 1;
        // Vers le haut : (c - a) × (b - a) a y > 0 quand z croît vers c et x vers b.
        indices[t++] = a; indices[t++] = c; indices[t++] = b;
        indices[t++] = b; indices[t++] = c; indices[t++] = d;
      }
    }
    return { sommets, indices, plein: true, fond: f.y, origine: f.origine };
  }
  return undefined;
}
