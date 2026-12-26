/**
 * L'icône d'une application Android, tirée du logo du projet. Depuis Android 8, chaque lanceur découpe l'icône à sa forme (un rond, un
 * carré arrondi, une goutte) dans deux couches de 108 points : un fond, et un dessin dont seul le cercle de 66 points au milieu est sûr
 * de se voir. Un logo carré posé tel quel finissait réduit au milieu d'un rond blanc.
 */
import { decoderPngRgba, encoderPngRgba, poser, redimensionner, toile, type ImageRgba } from '../../image/png.js';

/** 108 points sur l'écran le plus fin (quatre pixels par point). */
const COTE = 432;
/** Ce que le lanceur montre au plus : 72 points. */
const VISIBLE = 288;
/** Le rayon du cercle où rien n'est coupé : 33 points. */
const SUR = 132;
/** L'icône d'une notification : 24 points, dont 20 pour le dessin. */
const BARRE = 96, DESSIN_BARRE = 80;

type Couleur = [number, number, number];
export interface IconeDuLogo {
  /** Le fond uni du logo ; sinon une image, son bord prolongé. */
  fond: { couleur: string } | { image: Buffer };
  dessin?: Buffer;
  /** Le dessin en une couleur : les icônes à thème d'Android 13. */
  uneCouleur?: Buffer;
  /** Le dessin en blanc, à la taille de la barre du haut : l'icône des notifications. */
  notification?: Buffer;
}

const pixel = (i: ImageRgba, x: number, y: number): [number, number, number, number] => {
  const k = (Math.min(i.hauteur - 1, Math.max(0, y)) * i.largeur + Math.min(i.largeur - 1, Math.max(0, x))) * 4;
  return [i.rgba[k]!, i.rgba[k + 1]!, i.rgba[k + 2]!, i.rgba[k + 3]!];
};
const ecart = (a: readonly number[], b: readonly number[]) => Math.max(Math.abs(a[0]! - b[0]!), Math.abs(a[1]! - b[1]!), Math.abs(a[2]! - b[2]!));
const hexa = (c: Couleur) => `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;

/** Le milieu des quatre bords : les coins d'un logo déjà arrondi sont transparents. */
function bord(i: ImageRgba): [number, number, number, number][] {
  const lus: [number, number, number, number][] = [];
  const retrait = Math.round(Math.min(i.largeur, i.hauteur) * 0.015);
  for (let n = 0; n <= 40; n++) {
    const x = Math.round(i.largeur * (0.25 + n / 80)), y = Math.round(i.hauteur * (0.25 + n / 80));
    lus.push(pixel(i, x, retrait), pixel(i, x, i.hauteur - 1 - retrait), pixel(i, retrait, y), pixel(i, i.largeur - 1 - retrait, y));
  }
  return lus;
}

export function iconeDuLogo(octets: Uint8Array, marque: string): IconeDuLogo | undefined {
  const lue = decoderPngRgba(Buffer.from(octets));
  if (!lue || lue.largeur < 48 || lue.hauteur < 48) return undefined;
  // Un logo qui n'est pas carré garde ses proportions.
  const k = VISIBLE / Math.max(lue.largeur, lue.hauteur);
  const logo = redimensionner(lue, Math.max(1, Math.round(lue.largeur * k)), Math.max(1, Math.round(lue.hauteur * k)));
  const bords = bord(lue);
  const opaque = bords.filter((p) => p[3] >= 250).length >= bords.length * 0.95;
  const milieu = (rang: number) => bords.map((p) => p[rang]!).sort((a, b) => a - b)[bords.length >> 1]!;
  const uni: Couleur = [milieu(0), milieu(1), milieu(2)];
  const estUni = opaque && bords.every((p) => ecart(p, uni) <= 10);

  if (opaque && !estUni) {
    // Une photo ou un dégradé : le logo au milieu, son bord prolongé jusqu'au bout du fond. Rien ne se détache.
    const image = toile(COTE, COTE);
    const x0 = (COTE - logo.largeur) >> 1, y0 = (COTE - logo.hauteur) >> 1;
    for (let y = 0; y < COTE; y++) for (let x = 0; x < COTE; x++) {
      const p = pixel(logo, x - x0, y - y0);
      image.rgba.set([p[0], p[1], p[2], 255], (y * COTE + x) * 4);
    }
    return { fond: { image: encoderPngRgba(image, true) } };
  }

  // Ce qui se détache du fond : le dessin lui-même.
  const force = (p: readonly number[]) => (opaque ? ecart(p, uni) / 255 : 1) * (p[3]! / 255);
  let rayon = 0, plus = 0, clair = 0, poids = 0;
  for (let y = 0; y < logo.hauteur; y++) for (let x = 0; x < logo.largeur; x++) {
    const p = pixel(logo, x, y), f = force(p);
    if (f <= 0.08) continue;
    // Les coins vides d'un logo déjà arrondi ne sont pas le dessin.
    rayon = Math.max(rayon, Math.hypot(x + 0.5 - logo.largeur / 2, y + 0.5 - logo.hauteur / 2));
    plus = Math.max(plus, f);
    clair += (0.299 * p[0] + 0.587 * p[1] + 0.114 * p[2]) * f; poids += f;
  }
  if (rayon === 0) return undefined;
  const reduit = Math.min(1, SUR / rayon);
  const dessin = reduit < 1 ? redimensionner(lue, Math.max(1, Math.round(logo.largeur * reduit)), Math.max(1, Math.round(logo.hauteur * reduit))) : logo;
  const couche = (peindre: (p: [number, number, number, number]) => [number, number, number, number]): Buffer => {
    const image = toile(COTE, COTE);
    const peint: ImageRgba = { ...dessin, rgba: Uint8Array.from(dessin.rgba) };
    for (let n = 0; n < peint.rgba.length; n += 4) peint.rgba.set(peindre([peint.rgba[n]!, peint.rgba[n + 1]!, peint.rgba[n + 2]!, peint.rgba[n + 3]!]), n);
    poser(image, peint, (COTE - dessin.largeur) >> 1, (COTE - dessin.hauteur) >> 1);
    return encoderPngRgba(image);
  };
  const seul = Math.max(plus, 0.01);
  // Android ne garde que la transparence de cette icône : le logo entier, fond compris, donnait un rond vide.
  let x0 = lue.largeur, y0 = lue.hauteur, x1 = -1, y1 = -1;
  for (let y = 0; y < lue.hauteur; y++) for (let x = 0; x < lue.largeur; x++) {
    if (force(pixel(lue, x, y)) / seul <= 0.25) continue;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  let notification: Buffer | undefined;
  if (x1 >= x0 && y1 >= y0) {
    const coupe = toile(x1 - x0 + 1, y1 - y0 + 1);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      coupe.rgba.set([255, 255, 255, Math.round(255 * Math.min(1, force(pixel(lue, x, y)) / seul))], ((y - y0) * coupe.largeur + x - x0) * 4);
    }
    const t = DESSIN_BARRE / Math.max(coupe.largeur, coupe.hauteur);
    const petit = redimensionner(coupe, Math.max(1, Math.round(coupe.largeur * t)), Math.max(1, Math.round(coupe.hauteur * t)));
    const image = toile(BARRE, BARRE);
    poser(image, petit, (BARRE - petit.largeur) >> 1, (BARRE - petit.hauteur) >> 1);
    notification = encoderPngRgba(image);
  }
  return {
    // Un logo sans fond : blanc, ou la couleur de la marque quand le dessin est presque blanc.
    fond: { couleur: opaque ? hexa(uni) : clair / poids > 215 ? marque : '#ffffff' },
    dessin: couche((p) => p),
    uneCouleur: couche((p) => [255, 255, 255, Math.round(255 * Math.min(1, force(p) / seul))]),
    ...(notification ? { notification } : {}),
  };
}

export function iconeAdaptativeDuLogo(i: IconeDuLogo): string {
  return `<?xml version="1.0" encoding="utf-8"?>
<!-- Produit par Humalis. -->
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="${'couleur' in i.fond ? '@color/ic_launcher_background' : '@mipmap/ic_launcher_fond'}" />
    <foreground android:drawable="${i.dessin ? '@mipmap/ic_launcher_dessin' : '@android:color/transparent'}" />${i.uneCouleur ? `
    <monochrome android:drawable="@mipmap/ic_launcher_une_couleur" />` : ''}
</adaptive-icon>
`;
}
