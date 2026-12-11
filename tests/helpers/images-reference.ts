/**
 * Images de référence déterministes (quelques Ko en PNG) produites par les essais eux-mêmes (zéro dépendance externe)
 * pour vérifier l'égalité stricte des résultats de vision S7 sur C, ROS 2, WebAssembly (Node + Chromium), Apple, Android
 * et Windows.
 */
import { createHash } from 'node:crypto';
import { encoderPngRgba } from '../../src/image/png.js';
import { QRCODE_GENERATOR } from '../../src/cibles/statique/qrcode-donnees.js';

function creerRgba(largeur: number, hauteur: number, r: number, g: number, b: number): Uint8Array {
  const rgba = new Uint8Array(largeur * hauteur * 4);
  for (let i = 0; i < largeur * hauteur; i++) {
    rgba[i * 4] = r;
    rgba[i * 4 + 1] = g;
    rgba[i * 4 + 2] = b;
    rgba[i * 4 + 3] = 255;
  }
  return rgba;
}

function peindreRect(
  rgba: Uint8Array,
  largeur: number,
  hauteur: number,
  x0: number,
  y0: number,
  w: number,
  h: number,
  r: number,
  g: number,
  b: number,
): void {
  for (let y = Math.max(0, y0); y < Math.min(hauteur, y0 + h); y++) {
    for (let x = Math.max(0, x0); x < Math.min(largeur, x0 + w); x++) {
      const i = (y * largeur + x) * 4;
      rgba[i] = r;
      rgba[i + 1] = g;
      rgba[i + 2] = b;
      rgba[i + 3] = 255;
    }
  }
}

/**
 * Image de référence « taches » (160×120, fond blanc) :
 * - grande tache rouge (#d03030 = 208, 48, 48) à (20, 30) de 40×30 -> surface = 1200, centre = (39.5, 44.5)
 * - petite tache rouge (#d03030) à (110, 70) de 16×16 -> surface = 256, centre = (117.5, 77.5)
 * - carré bleu (#2040d0 = 32, 64, 208) à (100, 15) de 20×20 -> pixel (110, 25) = { rouge: 32, vert: 64, bleu: 208 }
 */
export function imageReferenceTaches(): Buffer {
  const largeur = 160;
  const hauteur = 120;
  const rgba = creerRgba(largeur, hauteur, 255, 255, 255);
  peindreRect(rgba, largeur, hauteur, 20, 30, 40, 30, 208, 48, 48);
  peindreRect(rgba, largeur, hauteur, 110, 70, 16, 16, 208, 48, 48);
  peindreRect(rgba, largeur, hauteur, 100, 15, 20, 20, 32, 64, 208);
  return encoderPngRgba({ largeur, hauteur, rgba });
}

/**
 * Image de référence « lignes » (160×120, fond noir) :
 * - bande blanche horizontale de x=20..139, y=58..61 (longueur 120, angle ≈ 0°)
 * - bande blanche verticale de x=78..81, y=15..104 (longueur 90, angle ≈ ±90°)
 */
export function imageReferenceLignes(): Buffer {
  const largeur = 160;
  const hauteur = 120;
  const rgba = creerRgba(largeur, hauteur, 0, 0, 0);
  peindreRect(rgba, largeur, hauteur, 20, 58, 120, 4, 255, 255, 255);
  peindreRect(rgba, largeur, hauteur, 78, 15, 4, 90, 255, 255, 255);
  return encoderPngRgba({ largeur, hauteur, rgba });
}

/**
 * Image de référence « qr » : vrai code QR (niveau M, zone calme blanche) encodant `texte` (par défaut "HUMALIS-S7").
 */
export function imageReferenceQr(texte = 'HUMALIS-S7', echelle = 6, marge = 4): Buffer {
  const fabrique = new Function(`${QRCODE_GENERATOR}\nreturn qrcode;`)() as (type: number, niveau: string) => {
    addData(t: string): void;
    make(): void;
    getModuleCount(): number;
    isDark(r: number, c: number): boolean;
  };
  const qr = fabrique(0, 'M');
  qr.addData(texte);
  qr.make();
  const n = qr.getModuleCount();
  const taille = (n + 2 * marge) * echelle;
  const rgba = creerRgba(taille, taille, 255, 255, 255);
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (qr.isDark(r, c)) {
        peindreRect(rgba, taille, taille, (c + marge) * echelle, (r + marge) * echelle, echelle, echelle, 0, 0, 0);
      }
    }
  }
  return encoderPngRgba({ largeur: taille, hauteur: taille, rgba });
}

/**
 * Bombe PNG factice : en-tête IHDR déclarant 20 000 × 20 000 pixels (doit être refusé AVANT décodage).
 */
export function imageBombePng(): Buffer {
  const valide = encoderPngRgba({ largeur: 2, hauteur: 2, rgba: creerRgba(2, 2, 0, 0, 0) });
  const bombe = Buffer.from(valide);
  bombe.writeUInt32BE(20000, 16);
  bombe.writeUInt32BE(20000, 20);
  return bombe;
}

/** Résultats attendus partagés entre C, ROS 2, WebAssembly (Node + Chromium), Apple, Android et Windows. */
export const ATTENDUS_REFERENCE = {
  taches: {
    largeur: 160,
    hauteur: 120,
    nombreRouge: 2,
    plusGrandeSurface: 1200,
    plusGrandeCentreX: 39.5,
    plusGrandeCentreY: 44.5,
    plusGrandeBoiteLargeur: 40,
    plusGrandeBoiteHauteur: 30,
    pixelBleu: { rouge: 32, vert: 64, bleu: 208 },
  },
  qrTexte: 'HUMALIS-S7',
  decalageMouvement: { dx: 6, dy: -4 },
  marqueurs: { arucoId: 0, apriltagId: 3 },
};

/* ─── Zone 5, étape S8 : marqueurs ArUco/AprilTag, damiers en perspective, flux optique, modèle ONNX ─── */

function peindreMarqueurBits(
  rgba: Uint8Array,
  largeur: number,
  hauteur: number,
  x0: number,
  y0: number,
  cellulePx: number,
  markerSize: number,
  octets: number[],
): void {
  const totalBits = markerSize * markerSize;
  const bits: number[] = [];
  const fullBytes = Math.floor(totalBits / 8);
  for (let i = 0; i < fullBytes; i++) {
    const b = octets[i]!;
    for (let mask = 128; mask > 0; mask >>= 1) bits.push((b & mask) ? 1 : 0);
  }
  const rem = totalBits % 8;
  if (rem > 0) {
    const b = octets[fullBytes]!;
    for (let mask = 1 << (rem - 1); mask > 0; mask >>= 1) bits.push((b & mask) ? 1 : 0);
  }
  const cote = markerSize + 2;
  // Bordure noire (1 cellule tout autour) + bits intérieurs
  peindreRect(rgba, largeur, hauteur, x0, y0, cote * cellulePx, cote * cellulePx, 0, 0, 0);
  for (let r = 0; r < markerSize; r++) {
    for (let c = 0; c < markerSize; c++) {
      if (bits[r * markerSize + c] === 1) {
        peindreRect(
          rgba,
          largeur,
          hauteur,
          x0 + (c + 1) * cellulePx,
          y0 + (r + 1) * cellulePx,
          cellulePx,
          cellulePx,
          255,
          255,
          255,
        );
      }
    }
  }
}

/**
 * Image de référence « marqueurs » (320×240, fond blanc) :
 * - marqueur ArUco DICT_4X4_250 id=0 centré à (80, 120), côté 60 px (6×10 px)
 * - marqueur AprilTag 36h11 id=3 centré à (220, 120), côté 80 px (8×10 px)
 */
export function imageReferenceMarqueurs(): Buffer {
  const largeur = 320;
  const hauteur = 240;
  const rgba = creerRgba(largeur, hauteur, 255, 255, 255);
  // DICT_4X4_1000 id=0 : [181, 50]
  peindreMarqueurBits(rgba, largeur, hauteur, 50, 90, 10, 4, [181, 50]);
  // DICT_APRILTAG_36h11 id=3 : [25, 57, 121, 226, 7]
  peindreMarqueurBits(rgba, largeur, hauteur, 180, 80, 10, 6, [25, 57, 121, 226, 7]);
  return encoderPngRgba({ largeur, hauteur, rgba });
}

/**
 * Image de référence d'un seul marqueur ArUco id=0 centré (160, 120) de côté 80 px dans une image 320×240.
 * Pour une caméra étalonnée (fx=fy≈300, cx≈160, cy≈120) et taille de marqueur 0,05 m, z ≈ 300 * 0.05 / 80 = 0.1875 m.
 */
export function imageReferenceMarqueurCentre(): Buffer {
  const largeur = 320;
  const hauteur = 240;
  const rgba = creerRgba(largeur, hauteur, 255, 255, 255);
  // Côté = 6 * 14 = 84 px (centré autour de 160, 120)
  peindreMarqueurBits(rgba, largeur, hauteur, 118, 78, 14, 4, [181, 50]);
  return encoderPngRgba({ largeur, hauteur, rgba });
}

function matRotEuler(rx: number, ry: number, rz: number): number[][] {
  const cx = Math.cos(rx), sx = Math.sin(rx);
  const cy = Math.cos(ry), sy = Math.sin(ry);
  const cz = Math.cos(rz), sz = Math.sin(rz);
  // R = Rz * Ry * Rx
  return [
    [cz * cy, cz * sy * sx - sz * cx, cz * sy * cx + sz * sx],
    [sz * cy, sz * sy * sx + cz * cx, sz * sy * cx - cz * sx],
    [-sy, cy * sx, cy * cx],
  ];
}

function inverser3x3(m: number[][]): number[][] {
  const a = m[0]![0]!, b = m[0]![1]!, c = m[0]![2]!;
  const d = m[1]![0]!, e = m[1]![1]!, f = m[1]![2]!;
  const g = m[2]![0]!, h = m[2]![1]!, i = m[2]![2]!;
  const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  return [
    [(e * i - f * h) / det, (c * h - b * i) / det, (b * f - c * e) / det],
    [(f * g - d * i) / det, (a * i - c * g) / det, (c * d - a * f) / det],
    [(d * h - e * g) / det, (b * g - a * h) / det, (a * e - b * d) / det],
  ];
}

/**
 * Produit 5 vues en perspective synthétiques d'un damier de 9 par 6 cases de 25 mm (0,025 m),
 * filmé par une caméra virtuelle exacte (320×240, fx=fy=300, cx=160, cy=120, distorsion=0).
 */
export function imagesReferenceDamier(): Buffer[] {
  const largeur = 320;
  const hauteur = 240;
  const fx = 300, fy = 300, cx = 160, cy = 120;
  const cols = 9, rows = 6;
  const sq = 0.025; // 25 mm
  const poses: { rx: number; ry: number; rz: number; tx: number; ty: number; tz: number }[] = [
    { rx: 0.25, ry: -0.22, rz: 0.08, tx: -0.10, ty: -0.07, tz: 0.36 },
    { rx: -0.24, ry: 0.28, rz: -0.12, tx: -0.11, ty: -0.06, tz: 0.38 },
    { rx: 0.30, ry: 0.20, rz: 0.18, tx: -0.09, ty: -0.08, tz: 0.40 },
    { rx: -0.18, ry: -0.30, rz: -0.15, tx: -0.12, ty: -0.07, tz: 0.37 },
    { rx: 0.12, ry: 0.32, rz: 0.25, tx: -0.08, ty: -0.09, tz: 0.39 },
  ];

  const vues: Buffer[] = [];
  for (const p of poses) {
    const R = matRotEuler(p.rx, p.ry, p.rz);
    // Homographie H = K * [r1 r2 t] projetant le plan Z=0 du damier vers l'image (u, v, 1)
    const H = [
      [fx * R[0]![0]! + cx * R[2]![0]!, fx * R[0]![1]! + cx * R[2]![1]!, fx * p.tx + cx * p.tz],
      [fy * R[1]![0]! + cy * R[2]![0]!, fy * R[1]![1]! + cy * R[2]![1]!, fy * p.ty + cy * p.tz],
      [R[2]![0]!, R[2]![1]!, p.tz],
    ];
    const Hinv = inverser3x3(H);
    const rgba = creerRgba(largeur, hauteur, 200, 200, 200);
    for (let y = 0; y < hauteur; y++) {
      for (let x = 0; x < largeur; x++) {
        // Sur-échantillonnage 2×2 pour des coins nets et subpixelliques
        let somme = 0;
        for (let sy = 0; sy < 2; sy++) {
          for (let sx = 0; sx < 2; sx++) {
            const u = x + (sx === 0 ? 0.25 : 0.75);
            const v = y + (sy === 0 ? 0.25 : 0.75);
            const w = Hinv[2]![0]! * u + Hinv[2]![1]! * v + Hinv[2]![2]!;
            const X = (Hinv[0]![0]! * u + Hinv[0]![1]! * v + Hinv[0]![2]!) / w;
            const Y = (Hinv[1]![0]! * u + Hinv[1]![1]! * v + Hinv[1]![2]!) / w;
            const gx = X / sq;
            const gy = Y / sq;
            let lum = 200;
            if (gx >= -0.8 && gx < cols + 0.8 && gy >= -0.8 && gy < rows + 0.8) {
              if (gx >= 0 && gx < cols && gy >= 0 && gy < rows) {
                const ic = Math.floor(gx);
                const ir = Math.floor(gy);
                lum = ((ic + ir) % 2 === 0) ? 18 : 245;
              } else {
                lum = 248; // marge blanche autour du damier
              }
            }
            somme += lum;
          }
        }
        const val = Math.round(somme / 4);
        const i = (y * largeur + x) * 4;
        rgba[i] = val;
        rgba[i + 1] = val;
        rgba[i + 2] = val;
        rgba[i + 3] = 255;
      }
    }
    vues.push(encoderPngRgba({ largeur, hauteur, rgba }));
  }
  return vues;
}

/**
 * Deux images texturées (160×120) dont la seconde est décalée exactement de (dx, dy) pixels.
 */
export function imagesReferenceMouvement(dx = 6, dy = -4): { avant: Buffer; apres: Buffer } {
  const largeur = 160;
  const hauteur = 120;
  const rendre = (ox: number, oy: number): Buffer => {
    const rgba = new Uint8Array(largeur * hauteur * 4);
    for (let y = 0; y < hauteur; y++) {
      for (let x = 0; x < largeur; x++) {
        const px = x - ox;
        const py = y - oy;
        const v = 128
          + 48 * Math.sin(px * 0.17) * Math.cos(py * 0.17)
          + 42 * Math.cos((px + py) * 0.12)
          + 30 * Math.sin((px - 1.5 * py) * 0.11);
        const c = Math.max(0, Math.min(255, Math.round(v)));
        const i = (y * largeur + x) * 4;
        rgba[i] = c;
        rgba[i + 1] = c;
        rgba[i + 2] = c;
        rgba[i + 3] = 255;
      }
    }
    return encoderPngRgba({ largeur, hauteur, rgba });
  };
  return { avant: rendre(0, 0), apres: rendre(dx, dy) };
}

/** Image unie d'une couleur RGB donnée (pour tester le modèle ONNX de détection d'objets). */
export function imageReferenceCouleur(r: number, g: number, b: number, largeur = 64, hauteur = 48): Buffer {
  return encoderPngRgba({ largeur, hauteur, rgba: creerRgba(largeur, hauteur, r, g, b) });
}

/* ─── Encodeur protobuf minimal pour produire un vrai modèle ONNX (opset 11, IR 7) sans dépendance ─── */
function pbVarint(v: number | bigint): Buffer {
  let n = typeof v === 'bigint' ? v : BigInt(v);
  if (n < 0n) n = (1n << 64n) + n;
  const out: number[] = [];
  do {
    let b = Number(n & 0x7fn);
    n >>= 7n;
    if (n !== 0n) b |= 0x80;
    out.push(b);
  } while (n !== 0n);
  return Buffer.from(out);
}
const pbTag = (field: number, wire: number) => pbVarint((field << 3) | wire);
const pbInt = (field: number, v: number | bigint) => Buffer.concat([pbTag(field, 0), pbVarint(v)]);
const pbBytes = (field: number, buf: Buffer | string) => {
  const b = typeof buf === 'string' ? Buffer.from(buf, 'utf8') : buf;
  return Buffer.concat([pbTag(field, 2), pbVarint(b.length), b]);
};
function pbFloats(vals: number[]): Buffer {
  const b = Buffer.alloc(vals.length * 4);
  for (let i = 0; i < vals.length; i++) b.writeFloatLE(vals[i]!, i * 4);
  return b;
}
function pbInt64s(vals: number[]): Buffer {
  const b = Buffer.alloc(vals.length * 8);
  for (let i = 0; i < vals.length; i++) b.writeBigInt64LE(BigInt(vals[i]!), i * 8);
  return b;
}
function onnxValueInfo(name: string, elemType: number, dims: number[]): Buffer {
  const shape = Buffer.concat(dims.map((d) => pbBytes(1, pbInt(1, d))));
  const tensorType = Buffer.concat([pbInt(1, elemType), pbBytes(2, shape)]);
  const typeProto = pbBytes(1, tensorType);
  return Buffer.concat([pbBytes(1, name), pbBytes(2, typeProto)]);
}
function onnxTensorFloat(name: string, dims: number[], vals: number[]): Buffer {
  return Buffer.concat([
    ...dims.map((d) => pbInt(1, d)),
    pbInt(2, 1), // FLOAT
    pbBytes(8, name),
    pbBytes(9, pbFloats(vals)),
  ]);
}
function onnxTensorInt64(name: string, dims: number[], vals: number[]): Buffer {
  return Buffer.concat([
    ...dims.map((d) => pbInt(1, d)),
    pbInt(2, 7), // INT64
    pbBytes(8, name),
    pbBytes(9, pbInt64s(vals)),
  ]);
}
function onnxNode(opType: string, inputs: string[], outputs: string[], name: string): Buffer {
  return Buffer.concat([
    ...inputs.map((i) => pbBytes(1, i)),
    ...outputs.map((o) => pbBytes(2, o)),
    pbBytes(3, name),
    pbBytes(4, opType),
  ]);
}

/**
 * Petit modèle ONNX réel (opset 11, ~450 octets) exécuté par cv::dnn::readNetFromONNX :
 *   input [1, 3, 16, 16] (RGB 0..1) -> GlobalAveragePool [1, 3, 1, 1] -> Conv 1×1 [1, 6, 1, 1] -> Reshape [1, 6, 1]
 * Format YOLOv8 [1, 4 + 2 classes, 1 box] :
 *   - boîte (0.5, 0.5, 0.4, 0.4) normalisée
 *   - score classe 0 ("cible_rouge") = 1.0*R - 0.5*G - 0.5*B
 *   - score classe 1 ("cible_bleue") = -0.5*R - 0.5*G + 1.0*B
 */
export function modeleReferenceOnnx(): { octets: Buffer; sha256: string; etiquettes: string[] } {
  // Poids W [6, 3, 1, 1] : 6 filtres sur 3 canaux (R, G, B)
  const W = [
    0, 0, 0,      // cx
    0, 0, 0,      // cy
    0, 0, 0,      // w
    0, 0, 0,      // h
    1.0, -0.5, -0.5, // score classe 0 (rouge)
    -0.5, -0.5, 1.0, // score classe 1 (bleu)
  ];
  const B = [0.5, 0.5, 0.4, 0.4, 0.0, 0.0];
  const nodePool = onnxNode('GlobalAveragePool', ['input'], ['avg'], 'pool');
  const nodeConv = onnxNode('Conv', ['avg', 'W', 'B'], ['conv'], 'conv1x1');
  const nodeReshape = onnxNode('Reshape', ['conv', 'shape'], ['output'], 'reshape');

  const graph = Buffer.concat([
    pbBytes(1, nodePool),
    pbBytes(1, nodeConv),
    pbBytes(1, nodeReshape),
    pbBytes(2, 'detecteur_humalis_s8'),
    pbBytes(5, onnxTensorFloat('W', [6, 3, 1, 1], W)),
    pbBytes(5, onnxTensorFloat('B', [6], B)),
    pbBytes(5, onnxTensorInt64('shape', [3], [1, 6, 1])),
    pbBytes(11, onnxValueInfo('input', 1, [1, 3, 16, 16])),
    pbBytes(12, onnxValueInfo('output', 1, [1, 6, 1])),
  ]);
  const opset = Buffer.concat([pbBytes(1, ''), pbInt(2, 11)]);
  const octets = Buffer.concat([
    pbInt(1, 7), // ir_version = 7
    pbBytes(2, 'humalis-test'),
    pbBytes(7, graph),
    pbBytes(8, opset),
  ]);
  const sha256 = createHash('sha256').update(octets).digest('hex');
  return { octets, sha256, etiquettes: ['cible_rouge', 'cible_bleue'] };
}
