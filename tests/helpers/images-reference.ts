/**
 * Images de référence déterministes (quelques Ko en PNG) produites par les essais eux-mêmes (zéro dépendance externe)
 * pour vérifier l'égalité stricte des résultats de vision S7 sur C, ROS 2, WebAssembly (Node + Chromium), Apple, Android
 * et Windows.
 */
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
};
