/**
 * Conversion de repère, de rotations et de couleurs entre Humalis et Unreal Engine 5 (Zone 8, étape U0, § 8.2).
 *
 * - Humalis (comme glTF / WebGL / Godot) : mètres, repère main droite, +X droite, +Y haut, +Z vers soi (-Z avant) ;
 *   rotations Euler (rx, ry, rz) en degrés appliquées dans l'ordre Y, puis X, puis Z.
 * - Unreal Engine 5 : centimètres (× 100), repère main gauche, +X avant, +Y droite, +Z haut ;
 *   `FRotator(Pitch, Yaw, Roll)` en degrés (Pitch autour de +Y, + lève le nez ; Yaw autour de +Z, + tourne à droite ;
 *   Roll autour de +X, + penche le haut vers la droite).
 *
 * Changement de base orthogonal P (det = -1) :
 *   (x, y, z)_H ↦ (-z · 100, x · 100, y · 100)_UE
 * Matrice de rotation équivalente en UE5 : R_UE = P · R_H · P^T (det = +1).
 */

export interface Vecteur3 {
  x: number;
  y: number;
  z: number;
}

export interface RotateurUnreal {
  pitch: number;
  yaw: number;
  roll: number;
}

export interface CouleurLineaire {
  r: number;
  g: number;
  b: number;
  a: number;
}

/** Matrice 3×3 rangée par colonnes : [colonneX, colonneY, colonneZ]. */
export type Matrice3 = [[number, number, number], [number, number, number], [number, number, number]];

const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;
const CM_PAR_METRE = 100;

const zeroPropre = (n: number): number => (Object.is(n, -0) || Math.abs(n) < 1e-12 ? 0 : n);

/** Position en mètres (Humalis) → position en centimètres (Unreal Engine 5). */
export function positionVersUnreal(x: number, y: number, z: number): Vecteur3 {
  return {
    x: zeroPropre(-z * CM_PAR_METRE),
    y: zeroPropre(x * CM_PAR_METRE),
    z: zeroPropre(y * CM_PAR_METRE),
  };
}

/** Inverse exact de `positionVersUnreal` : centimètres (UE5) → mètres (Humalis). */
export function positionDepuisUnreal(x: number, y: number, z: number): Vecteur3 {
  return {
    x: zeroPropre(y / CM_PAR_METRE),
    y: zeroPropre(z / CM_PAR_METRE),
    z: zeroPropre(-x / CM_PAR_METRE),
  };
}

/** Vecteur sans mise à l'échelle (Humalis → UE5). */
export function vecteurVersUnreal(x: number, y: number, z: number): Vecteur3 {
  return {
    x: zeroPropre(-z),
    y: zeroPropre(x),
    z: zeroPropre(y),
  };
}

/** Direction unitaire (Humalis → UE5). Pour un vecteur nul, renvoie +X (avant). */
export function directionVersUnreal(x: number, y: number, z: number): Vecteur3 {
  const v = vecteurVersUnreal(x, y, z);
  const longueur = Math.hypot(v.x, v.y, v.z);
  if (longueur < 1e-12) return { x: 1, y: 0, z: 0 };
  return {
    x: zeroPropre(v.x / longueur),
    y: zeroPropre(v.y / longueur),
    z: zeroPropre(v.z / longueur),
  };
}

/** Échelle UE d'un cube Humalis (largeur X_H, hauteur Y_H, profondeur Z_H en mètres) pour `/Engine/BasicShapes/Cube` (100 cm). */
export function echelleBoiteVersUnreal(largeur: number, hauteur: number, profondeur: number): Vecteur3 {
  return {
    x: zeroPropre(profondeur),
    y: zeroPropre(largeur),
    z: zeroPropre(hauteur),
  };
}

/** Échelle UE d'un plan Humalis (largeur X_H, profondeur Z_H en mètres) pour `/Engine/BasicShapes/Plane` (100 cm). */
export function echellePlanVersUnreal(largeur: number, profondeur: number): Vecteur3 {
  return {
    x: zeroPropre(profondeur),
    y: zeroPropre(largeur),
    z: 1,
  };
}

/** Échelle UE d'une sphère Humalis (rayon en mètres) pour `/Engine/BasicShapes/Sphere` (diamètre 100 cm). */
export function echelleSphereVersUnreal(rayon: number): Vecteur3 {
  const d = zeroPropre(rayon * 2);
  return { x: d, y: d, z: d };
}

/**
 * Matrice de rotation 3×3 dans le repère Humalis (main droite, ordre Y puis X puis Z, identique à `quaternionDe` du moteur).
 * Renvoyée par colonnes : images de (1,0,0)_H, (0,1,0)_H et (0,0,1)_H.
 */
export function matriceRotationHumalis(rx: number, ry: number, rz: number): Matrice3 {
  const qAxe = (ax: number, ay: number, az: number, deg: number): [number, number, number, number] => {
    const demi = (deg * RAD) / 2;
    const s = Math.sin(demi);
    return [ax * s, ay * s, az * s, Math.cos(demi)];
  };
  const mul = (a: [number, number, number, number], b: [number, number, number, number]): [number, number, number, number] => [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
  const [x, y, z, w] = mul(mul(qAxe(0, 1, 0, ry), qAxe(1, 0, 0, rx)), qAxe(0, 0, 1, rz));
  return [
    [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)],
    [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)],
    [2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)],
  ];
}

/** Changement de base d'une matrice de rotation Humalis vers Unreal Engine 5 : R_UE = P · R_H · P^T. */
export function matriceVersUnreal(rH: Matrice3): Matrice3 {
  const [c0, c1, c2] = rH;
  return [
    // Colonne X_UE = P · R_H · (0, 0, -1)_H = P · (-c2)
    [c2[2], -c2[0], -c2[1]],
    // Colonne Y_UE = P · R_H · (1, 0, 0)_H = P · c0
    [-c0[2], c0[0], c0[1]],
    // Colonne Z_UE = P · R_H · (0, 1, 0)_H = P · c1
    [-c1[2], c1[0], c1[1]],
  ];
}

/**
 * Matrice 3×3 d'un `FRotator(Pitch, Yaw, Roll)` selon la convention exacte d'Unreal Engine (`FRotationMatrix`) :
 * colonne 0 = axe X (avant), colonne 1 = axe Y (droite), colonne 2 = axe Z (haut).
 */
export function rotateurVersMatriceUnreal(r: RotateurUnreal): Matrice3 {
  const p = r.pitch * RAD;
  const y = r.yaw * RAD;
  const ro = r.roll * RAD;
  const cp = Math.cos(p);
  const sp = Math.sin(p);
  const cy = Math.cos(y);
  const sy = Math.sin(y);
  const cr = Math.cos(ro);
  const sr = Math.sin(ro);
  return [
    [cp * cy, cp * sy, sp],
    [sr * sp * cy - cr * sy, sr * sp * sy + cr * cy, -sr * cp],
    [-(cr * sp * cy + sr * sy), cy * sr - cr * sp * sy, cr * cp],
  ];
}

/** Extrait un `FRotator(Pitch, Yaw, Roll)` exact depuis une matrice de rotation 3×3 en repère UE5. */
export function matriceUnrealVersRotateur(m: Matrice3): RotateurUnreal {
  const [axisX, axisY, axisZ] = m;
  const sinPitch = Math.max(-1, Math.min(1, axisX[2]));
  if (Math.abs(sinPitch) < 1 - 1e-6) {
    const pitch = Math.asin(sinPitch) * DEG;
    const yaw = Math.atan2(axisX[1], axisX[0]) * DEG;
    const roll = Math.atan2(-axisY[2], axisZ[2]) * DEG;
    return { pitch: zeroPropre(pitch), yaw: zeroPropre(yaw), roll: zeroPropre(roll) };
  }
  // Pôle (Pitch = ±90°) : on fixe Pitch exact à ±90°, Roll = 0 et on résout Yaw depuis AxisY = [-sin(Yaw), cos(Yaw), 0].
  const pitch = sinPitch > 0 ? 90 : -90;
  const yaw = Math.atan2(-axisY[0], axisY[1]) * DEG;
  return { pitch, yaw: zeroPropre(yaw), roll: 0 };
}

/** Rotation Euler Humalis (rx, ry, rz en degrés, ordre Y → X → Z) → `FRotator` Unreal Engine 5. */
export function rotationVersUnreal(rx: number, ry: number, rz: number): RotateurUnreal {
  return matriceUnrealVersRotateur(matriceVersUnreal(matriceRotationHumalis(rx, ry, rz)));
}

/** Oriente un acteur UE5 (caméra, projecteur) depuis `oeil` vers `cible` (coordonnées Humalis), sans roulis. */
export function rotateurRegardVersUnreal(oeil: readonly [number, number, number], cible: readonly [number, number, number]): RotateurUnreal {
  return rotateurDirectionVersUnreal([cible[0] - oeil[0], cible[1] - oeil[1], cible[2] - oeil[2]]);
}

/** Oriente un acteur UE5 dont l'axe avant est +X (`ADirectionalLight`, `ACineCameraActor`) selon une direction Humalis. */
export function rotateurDirectionVersUnreal(direction: readonly [number, number, number]): RotateurUnreal {
  const fwd = directionVersUnreal(direction[0], direction[1], direction[2]);
  const pitch = Math.asin(Math.max(-1, Math.min(1, fwd.z))) * DEG;
  const yaw = Math.hypot(fwd.x, fwd.y) < 1e-7 ? 0 : Math.atan2(fwd.y, fwd.x) * DEG;
  return { pitch: zeroPropre(pitch), yaw: zeroPropre(yaw), roll: 0 };
}

function srgbCanalVersLineaire(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/** Couleur sRGB Humalis (`#rgb` ou `#rrggbb`) → `FLinearColor` Unreal Engine 5 (courbe IEC 61966-2-1 exacte). */
export function couleurVersLineaire(couleur: unknown, defaut: CouleurLineaire = { r: 0.8, g: 0.8, b: 0.8, a: 1 }, alpha = 1): CouleurLineaire {
  if (typeof couleur !== 'string') return { ...defaut, a: alpha };
  const texte = couleur.trim();
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(texte);
  if (!m) return { ...defaut, a: alpha };
  let hex = m[1]!;
  if (hex.length === 3) hex = hex.replace(/./g, (c) => c + c);
  const n = parseInt(hex, 16);
  return {
    r: zeroPropre(srgbCanalVersLineaire(((n >> 16) & 255) / 255)),
    g: zeroPropre(srgbCanalVersLineaire(((n >> 8) & 255) / 255)),
    b: zeroPropre(srgbCanalVersLineaire((n & 255) / 255)),
    a: alpha,
  };
}
