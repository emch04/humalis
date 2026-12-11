/**
 * Les icônes d'un jeu exporté par Godot, tirées du logo du bloc « site » (un PNG carré) : chaque plateforme reçoit les
 * tailles qu'elle demande, rangées dans `icones/` et nommées dans son préréglage d'exportation.
 *
 * - le projet : `icone.png` (1024), l'icône de la fenêtre ; Godot en tire aussi celles du web ;
 * - macOS : `macos.icns`, de 16 à 1024 points, avec les versions Retina : le logo sur un carré arrondi de la couleur du
 *   fond, aux proportions de macOS (sans quoi macOS 26 et plus le pose sur une plaque grise) ;
 * - Windows : `windows.ico`, de 16 à 256 points, que Godot 4.6 pose lui-même dans le .exe ;
 * - Android : `android-192.png`, et l'icône adaptative de 432 points : le logo dans la zone sûre (66 points sur 108),
 *   un fond d'une couleur, et la silhouette (les icônes à thème d'Android 13), seulement si le logo a de la transparence ;
 * - iOS : `ios-1024.png`, en RVB sans canal alpha (l'App Store le refuse, même opaque) ; Godot en tire les autres tailles.
 *
 * Le fond (macOS, icône adaptative, iOS) : la couleur moyenne du bord du logo s'il est opaque jusqu'au bord, sinon le fond de la
 * scène, comme l'icône neutre.
 */
import { decoderPngRgba, encoderPngRgba, poser, redimensionner, toile, type ImageRgba } from '../../image/png.js';

/** Les icônes produites : leur chemin dans le projet → leur contenu (base 64), et les lignes de chaque préréglage. */
export interface IconesGodot {
  fichiers: Map<string, string>;
  /** L'icône du projet (config/icon). */
  projet: string;
  presets: { macos: string[]; windows: string[]; android: string[]; ios: string[] };
}

/** Les entrées d'un .icns, de la plus petite à la plus grande : le type, le côté de son PNG. */
const ICNS: [string, number][] = [['icp4', 16], ['icp5', 32], ['icp6', 64], ['ic07', 128], ['ic08', 256], ['ic09', 512], ['ic10', 1024], ['ic11', 32], ['ic12', 64], ['ic13', 256], ['ic14', 512]];
/** Les tailles d'un .ico de Windows (l'Explorateur, la barre des tâches, les grandes icônes). */
const ICO = [16, 24, 32, 48, 64, 128, 256];

/** Le logo lu, s'il peut servir d'icône : un PNG carré, lisible. */
export function logoUtilisable(octets: Buffer): ImageRgba | undefined {
  const image = decoderPngRgba(octets);
  return image && image.largeur === image.hauteur && image.largeur >= 16 ? image : undefined;
}

/** La couleur moyenne du bord du logo, s'il est opaque jusqu'au bord ; sinon undefined. */
export function couleurDuBord(image: ImageRgba): [number, number, number] | undefined {
  const n = image.largeur;
  const somme = [0, 0, 0];
  let compte = 0;
  for (let i = 0; i < n; i++) {
    for (const [x, y] of [[i, 0], [i, n - 1], [0, i], [n - 1, i]] as const) {
      const p = (y * n + x) * 4;
      if (image.rgba[p + 3]! < 250) return undefined;
      for (let c = 0; c < 3; c++) somme[c] += image.rgba[p + c]!;
      compte++;
    }
  }
  return somme.map((s) => Math.round(s / compte)) as [number, number, number];
}

export const carre = (image: ImageRgba, cote: number) => (image.largeur === cote ? image : redimensionner(image, cote, cote));

/**
 * L'icône macOS : le logo sur un carré arrondi de la couleur du fond, aux proportions du gabarit de macOS (824 points sur
 * 1024, coins de rayon 185) ; sans elle, macOS 26 et plus pose une icône d'une autre forme sur une plaque grise. Les bords
 * sont adoucis (16 échantillons par point).
 */
export function carreArrondiMacos(logo: ImageRgba, fond: [number, number, number, number]): ImageRgba {
  const cote = 1024;
  const marge = 100;
  const taille = 824;
  const rayon = 185;
  const dedans = toile(taille, taille, fond);
  poser(dedans, carre(logo, taille), 0, 0);
  const sortie = toile(cote, cote);
  const couvre = (u: number, v: number) => {
    if (u < 0 || v < 0 || u > taille || v > taille) return false;
    const cx = Math.min(Math.max(u, rayon), taille - rayon);
    const cy = Math.min(Math.max(v, rayon), taille - rayon);
    return (u - cx) ** 2 + (v - cy) ** 2 <= rayon * rayon;
  };
  for (let y = 0; y < taille; y++) {
    for (let x = 0; x < taille; x++) {
      let n = 0;
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) if (couvre(x + (i + 0.5) / 4, y + (j + 0.5) / 4)) n++;
      if (n === 0) continue;
      const d = (y * taille + x) * 4;
      const o = ((y + marge) * cote + x + marge) * 4;
      sortie.rgba.set(dedans.rgba.subarray(d, d + 3), o);
      sortie.rgba[o + 3] = Math.round((dedans.rgba[d + 3]! * n) / 16);
    }
  }
  return sortie;
}

/** Un .icns : son en-tête, puis une entrée par taille (le PNG tel quel). */
function icns(logo: ImageRgba): Buffer {
  const entrees = ICNS.map(([type, cote]) => {
    const png = encoderPngRgba(carre(logo, cote));
    const entete = Buffer.alloc(8);
    entete.write(type, 0, 'latin1');
    entete.writeUInt32BE(png.length + 8, 4);
    return Buffer.concat([entete, png]);
  });
  const entete = Buffer.alloc(8);
  entete.write('icns', 0, 'latin1');
  entete.writeUInt32BE(8 + entrees.reduce((n, e) => n + e.length, 0), 4);
  return Buffer.concat([entete, ...entrees]);
}

/** Un .ico : son répertoire, puis chaque taille en PNG (32 bits, 0 pour 256 dans le répertoire). */
export function ico(logo: ImageRgba): Buffer {
  const images = ICO.map((cote) => encoderPngRgba(carre(logo, cote)));
  const entete = Buffer.alloc(6 + 16 * images.length);
  entete.writeUInt16LE(1, 2); // type ICO
  entete.writeUInt16LE(images.length, 4);
  let decalage = entete.length;
  images.forEach((png, k) => {
    const e = 6 + k * 16;
    entete[e] = ICO[k]! % 256;
    entete[e + 1] = ICO[k]! % 256;
    entete.writeUInt16LE(1, e + 4); // un plan de couleur
    entete.writeUInt16LE(32, e + 6);
    entete.writeUInt32LE(png.length, e + 8);
    entete.writeUInt32LE(decalage, e + 12);
    decalage += png.length;
  });
  return Buffer.concat([entete, ...images]);
}

/**
 * Les icônes du jeu, tirées du logo (déjà lu par logoUtilisable). `fondScene` : la couleur du fond de la scène, pour un
 * logo transparent.
 */
export function iconesDuLogo(logo: ImageRgba, fondScene: [number, number, number]): IconesGodot {
  const fichiers = new Map<string, string>();
  const ecrire = (nom: string, octets: Buffer) => fichiers.set(`icones/${nom}`, octets.toString('base64'));
  const res = (nom: string) => `"res://icones/${nom}"`;
  const bord = couleurDuBord(logo);
  const fond: [number, number, number, number] = [...(bord ?? fondScene), 255];
  ecrire('icone.png', encoderPngRgba(carre(logo, 1024)));
  ecrire('macos.icns', icns(carreArrondiMacos(logo, fond)));
  ecrire('windows.ico', ico(logo));
  ecrire('android-192.png', encoderPngRgba(carre(logo, 192)));
  // L'icône adaptative : 108 points, dont le lanceur montre au moins le cercle de 66 du milieu ; le logo y tient.
  const premierPlan = toile(432, 432);
  poser(premierPlan, carre(logo, 264), 84, 84);
  ecrire('android-premier-plan.png', encoderPngRgba(premierPlan));
  ecrire('android-fond.png', encoderPngRgba(toile(432, 432, fond)));
  const silhouette = bord === undefined;
  if (silhouette) {
    const blanc = { largeur: 432, hauteur: 432, rgba: Uint8Array.from(premierPlan.rgba, (v, i) => (i % 4 === 3 ? v : 255)) };
    ecrire('android-monochrome.png', encoderPngRgba(blanc));
  }
  // iOS : le logo sur son fond, sans transparence.
  const ios = toile(1024, 1024, fond);
  poser(ios, carre(logo, 1024), 0, 0);
  ecrire('ios-1024.png', encoderPngRgba(ios, true));
  return {
    fichiers,
    projet: 'res://icones/icone.png',
    presets: {
      macos: [`application/icon=${res('macos.icns')}`],
      windows: [`application/icon=${res('windows.ico')}`],
      android: [
        `launcher_icons/main_192x192=${res('android-192.png')}`,
        `launcher_icons/adaptive_foreground_432x432=${res('android-premier-plan.png')}`,
        `launcher_icons/adaptive_background_432x432=${res('android-fond.png')}`,
        ...(silhouette ? [`launcher_icons/adaptive_monochrome_432x432=${res('android-monochrome.png')}`] : []),
      ],
      ios: [`icons/icon_1024x1024=${res('ios-1024.png')}`],
    },
  };
}
