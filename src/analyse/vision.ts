/**
 * Analyse et sécurité de la vision (Zone 5, étape S7, plan 2026-12-10-z5-robots.md § 5.7 et § 8) :
 * - niveaux de gris de img
 * - img redimensionnee a 320 par 240
 * - flou de img de 5 pixels
 * - bords de img
 * - taches de couleur rouge dans img / taches de couleur "#d03030" a 20 pres dans img
 * - lignes dans img
 * - codes qr dans img
 * - img.largeur, img.hauteur
 * - pixel de img a x, y
 * - enregistrer img dans "vue.png"
 * - la plus grande de taches
 */
import type { EnregistrerImage, EtalonnerCamera, Expression, OperationGeneraliste, OperationGeneralisteNom } from '../parser/ast.js';
import type { Diagnostic } from './erreurs.js';
import { lireCouleur } from './couleurs.js';
import { typeFichierChoisi } from './fichiers.js';
import { compatibles, decrireType, INCONNU, listeDe, NOMBRE, NOMBRE_ENTIER, TEXTE, type TypeValeur } from './types.js';
import { memesDimensions, mesureEcrite } from './unites.js';

/** Le plus grand côté et le nombre maximal de pixels permis (sécurité § 8 : bombes de décompression). */
export const DIMENSION_MAX_IMAGE = 8192;
export const PIXELS_MAX_IMAGE = 67_108_864;
export const RAYON_FLOU_MAX = 255;
export const TOLERANCE_COULEUR_DEFAUT = 30;
export const DAMIER_CASES_MIN = 3;
export const DAMIER_CASES_MAX = 50;
export const TAILLE_CASE_MIN_M = 0.0005;
export const TAILLE_CASE_MAX_M = 10;

/** Formats d'image autorisés à la lecture et à l'écriture (sécurité § 8). */
export const EXTENSIONS_IMAGES_PERMISES = ['.png', '.jpg', '.jpeg', '.webp', '.bmp'] as const;

/** Couleurs nommées reconnues par « taches de couleur … dans img ». */
export const COULEURS_VISION = ['bleu', 'rouge', 'vert', 'jaune', 'orange', 'violet', 'rose', 'gris', 'noir', 'blanc'] as const;
const ENSEMBLE_COULEURS_VISION = new Set<string>(COULEURS_VISION);

export const IMAGE: TypeValeur = { genre: 'image' };

export const POINT_VISION: TypeValeur = {
  genre: 'fiche',
  champs: [
    { nom: 'x', type: NOMBRE },
    { nom: 'y', type: NOMBRE },
  ],
};

export const BOITE_VISION: TypeValeur = {
  genre: 'fiche',
  champs: [
    { nom: 'x', type: NOMBRE },
    { nom: 'y', type: NOMBRE },
    { nom: 'largeur', type: NOMBRE },
    { nom: 'hauteur', type: NOMBRE },
  ],
};

export const TACHE_VISION: TypeValeur = {
  genre: 'fiche',
  champs: [
    { nom: 'centre', type: POINT_VISION },
    { nom: 'surface', type: NOMBRE },
    { nom: 'boite', type: BOITE_VISION },
  ],
};

export const LIGNE_VISION: TypeValeur = {
  genre: 'fiche',
  champs: [
    { nom: 'debut', type: POINT_VISION },
    { nom: 'fin', type: POINT_VISION },
    { nom: 'angle', type: NOMBRE },
  ],
};

export const CODE_QR_VISION: TypeValeur = {
  genre: 'fiche',
  champs: [
    { nom: 'texte', type: TEXTE },
    { nom: 'centre', type: POINT_VISION },
    { nom: 'boite', type: BOITE_VISION },
  ],
};

export const PIXEL_VISION: TypeValeur = {
  genre: 'fiche',
  champs: [
    { nom: 'rouge', type: NOMBRE_ENTIER },
    { nom: 'vert', type: NOMBRE_ENTIER },
    { nom: 'bleu', type: NOMBRE_ENTIER },
  ],
};

export const VECTEUR3_VISION: TypeValeur = {
  genre: 'fiche',
  champs: [
    { nom: 'x', type: NOMBRE },
    { nom: 'y', type: NOMBRE },
    { nom: 'z', type: NOMBRE },
  ],
};

export const MARQUEUR_VISION: TypeValeur = {
  genre: 'fiche',
  champs: [
    { nom: 'numero', type: NOMBRE_ENTIER },
    { nom: 'coins', type: listeDe(POINT_VISION) },
    { nom: 'centre', type: POINT_VISION },
    { nom: 'position', type: VECTEUR3_VISION, rien: true },
    { nom: 'orientation', type: VECTEUR3_VISION, rien: true },
  ],
};

export const OBJET_VISION: TypeValeur = {
  genre: 'fiche',
  champs: [
    { nom: 'etiquette', type: TEXTE },
    { nom: 'confiance', type: NOMBRE },
    { nom: 'boite', type: BOITE_VISION },
  ],
};

export const MOUVEMENT_VISION: TypeValeur = {
  genre: 'fiche',
  champs: [
    { nom: 'x', type: NOMBRE },
    { nom: 'y', type: NOMBRE },
    { nom: 'amplitude', type: NOMBRE },
    { nom: 'angle', type: NOMBRE },
  ],
};

export const ETALONNAGE_VISION: TypeValeur = {
  genre: 'fiche',
  champs: [
    { nom: 'largeur', type: NOMBRE_ENTIER },
    { nom: 'hauteur', type: NOMBRE_ENTIER },
    { nom: 'fx', type: NOMBRE },
    { nom: 'fy', type: NOMBRE },
    { nom: 'cx', type: NOMBRE },
    { nom: 'cy', type: NOMBRE },
    { nom: 'matrice', type: listeDe(NOMBRE) },
    { nom: 'distorsion', type: listeDe(NOMBRE) },
    { nom: 'erreur', type: NOMBRE },
  ],
};

export type OperationVisionNom =
  | 'visionGris'
  | 'visionRedimensionner'
  | 'visionFlou'
  | 'visionBords'
  | 'visionTaches'
  | 'visionLignes'
  | 'visionCodesQr'
  | 'visionPixel'
  | 'visionLargeur'
  | 'visionHauteur'
  | 'visionMarqueurs'
  | 'visionObjets'
  | 'visionMouvement';

export const OPERATIONS_VISION = new Set<string>([
  'visionGris',
  'visionRedimensionner',
  'visionFlou',
  'visionBords',
  'visionTaches',
  'visionLignes',
  'visionCodesQr',
  'visionPixel',
  'visionLargeur',
  'visionHauteur',
  'visionMarqueurs',
  'visionObjets',
  'visionMouvement',
]);

export const LIBELLES_VISION: Record<OperationVisionNom, string> = {
  visionGris: 'niveaux de gris de',
  visionRedimensionner: 'redimensionnee a … par',
  visionFlou: 'flou de … de … pixels',
  visionBords: 'bords de',
  visionTaches: 'taches de couleur … dans',
  visionLignes: 'lignes dans',
  visionCodesQr: 'codes qr dans',
  visionPixel: 'pixel de … a',
  visionLargeur: '.largeur',
  visionHauteur: '.hauteur',
  visionMarqueurs: 'marqueurs dans',
  visionObjets: 'objets dans … avec le modele',
  visionMouvement: 'mouvement entre … et',
};

export function estOperationVision(operation: OperationGeneralisteNom | string): operation is OperationVisionNom {
  return OPERATIONS_VISION.has(operation);
}

const TYPE_FICHIER = typeFichierChoisi(false);

/** Une valeur qui peut servir d'image : image, photo/fichier choisi, octets lus d'un fichier, ou valeur encore inconnue. */
export function peutEtreImage(type: TypeValeur): boolean {
  return type.genre === 'image' || type.genre === 'octets' || type.genre === 'inconnu' || (type.genre === 'fiche' && compatibles(type, TYPE_FICHIER));
}

function texteEcrit(expression: Expression | undefined): string | undefined {
  if (!expression || expression.type !== 'Chaine') return undefined;
  if (!expression.parties.every((p) => p.type === 'texte')) return undefined;
  return expression.parties.map((p) => (p as { valeur: string }).valeur).join('');
}

function nombreEcrit(expression: Expression | undefined): number | undefined {
  if (!expression) return undefined;
  if (expression.type === 'Nombre') return expression.valeur;
  if (expression.type === 'Calcul' && expression.operateur === '-' && expression.gauche.type === 'Nombre' && expression.gauche.valeur === 0 && expression.droite.type === 'Nombre') {
    return -expression.droite.valeur;
  }
  return undefined;
}

/** Vérifie la sécurité du chemin d'enregistrement d'une image : relatif au projet, sans « .. », format permis. */
export function verifierCheminImage(chemin: string, ligne: number, erreur: (message: string, ligne: number) => void): void {
  const propre = chemin.trim();
  if (propre === '' || propre.includes('\0') || /^[a-z][a-z0-9+.-]*:/i.test(propre) || propre.startsWith('/') || propre.startsWith('\\') || propre.split(/[\\/]/).includes('..')) {
    erreur(`« ${chemin} » n'est pas un chemin d'image autorisé : écrivez un chemin relatif dans le projet, sans « .. » ni chemin absolu (par exemple "vue.png").`, ligne);
    return;
  }
  const minuscule = propre.toLowerCase();
  if (!EXTENSIONS_IMAGES_PERMISES.some((ext) => minuscule.endsWith(ext))) {
    erreur(`le format de « ${chemin} » n'est pas autorisé pour enregistrer une image : utilisez ${EXTENSIONS_IMAGES_PERMISES.join(', ')}.`, ligne);
  }
}

/** Vérifie la sécurité du chemin d'un modèle ONNX : relatif au projet, sans « .. », extension .onnx. */
export function verifierCheminModeleVision(chemin: string, ligne: number, erreur: (message: string, ligne: number) => void): void {
  const propre = chemin.trim();
  if (propre === '' || propre.includes('\0') || /^[a-z][a-z0-9+.-]*:/i.test(propre) || propre.startsWith('/') || propre.startsWith('\\') || propre.split(/[\\/]/).includes('..')) {
    erreur(`« ${chemin} » n'est pas un chemin de modèle autorisé : indiquez un chemin relatif sans « .. » ni chemin absolu (par exemple "modeles/yolo.onnx") ; son empreinte SHA-256 se règle dans humalis.modeles.json.`, ligne);
    return;
  }
  if (!propre.toLowerCase().endsWith('.onnx')) {
    erreur(`le modèle « ${chemin} » doit être un fichier .onnx (par exemple "modeles/yolo.onnx").`, ligne);
  }
}

/** Vérifie une couleur écrite en toutes lettres pour « taches de couleur … ». */
export function verifierCouleurVision(couleur: string, ligne: number, erreur: (message: string, ligne: number) => void): void {
  const propre = couleur.trim().toLowerCase();
  if (ENSEMBLE_COULEURS_VISION.has(propre) || lireCouleur(propre) !== undefined) return;
  erreur(`« ${couleur} » n'est pas une couleur reconnue pour la vision : écrivez une couleur (${COULEURS_VISION.join(', ')}) ou un code comme "#d03030".`, ligne);
}

/** Analyse sémantique des opérations de vision. */
export function analyserOperationVision(
  expression: OperationGeneraliste,
  operation: OperationVisionNom,
  types: TypeValeur[],
  erreur: (message: string, ligne: number) => void,
): TypeValeur {
  const mot = `« ${LIBELLES_VISION[operation]} »`;
  const typeImg = types[0] ?? INCONNU;
  if (!peutEtreImage(typeImg)) {
    erreur(`${mot} attend une image (une image, une photo ou des octets lus d'un fichier) ; la valeur donnée est ${decrireType(typeImg)}.`, expression.ligne);
  }
  const exigerNombre = (indice: number, quoi: string) => {
    const t = types[indice] ?? INCONNU;
    if (t.genre !== 'nombre' && t.genre !== 'inconnu') {
      erreur(`${mot} attend un nombre pour ${quoi} ; la valeur donnée est ${decrireType(t)}.`, expression.ligne);
    }
  };
  switch (operation) {
    case 'visionGris':
    case 'visionBords':
      return IMAGE;
    case 'visionLargeur':
    case 'visionHauteur':
      return NOMBRE_ENTIER;
    case 'visionRedimensionner': {
      exigerNombre(1, 'la largeur');
      exigerNombre(2, 'la hauteur');
      const l = nombreEcrit(expression.arguments[1]);
      const h = nombreEcrit(expression.arguments[2]);
      if (l !== undefined && (l <= 0 || l > DIMENSION_MAX_IMAGE)) {
        erreur(`la largeur demandée (${l}) est hors limites : choisissez entre 1 et ${DIMENSION_MAX_IMAGE} pixels.`, expression.ligne);
      } else if (h !== undefined && (h <= 0 || h > DIMENSION_MAX_IMAGE)) {
        erreur(`la hauteur demandée (${h}) est hors limites : choisissez entre 1 et ${DIMENSION_MAX_IMAGE} pixels.`, expression.ligne);
      } else if (l !== undefined && h !== undefined && l * h > PIXELS_MAX_IMAGE) {
        erreur(`la taille demandée (${l} par ${h}) dépasse la limite de sécurité (${PIXELS_MAX_IMAGE} pixels).`, expression.ligne);
      }
      return IMAGE;
    }
    case 'visionFlou': {
      exigerNombre(1, 'le rayon de flou');
      const r = nombreEcrit(expression.arguments[1]);
      if (r !== undefined && (r <= 0 || r > RAYON_FLOU_MAX)) {
        erreur(`le rayon du flou (${r}) doit être compris entre 1 et ${RAYON_FLOU_MAX} pixels.`, expression.ligne);
      }
      return IMAGE;
    }
    case 'visionTaches': {
      const typeCouleur = types[1] ?? INCONNU;
      if (typeCouleur.genre !== 'texte' && typeCouleur.genre !== 'inconnu') {
        erreur(`${mot} attend un nom de couleur ou un texte "#rrggbb" ; la valeur donnée est ${decrireType(typeCouleur)}.`, expression.ligne);
      }
      const couleurLit = texteEcrit(expression.arguments[1]);
      if (couleurLit !== undefined) verifierCouleurVision(couleurLit, expression.ligne, erreur);
      exigerNombre(2, 'la tolérance de couleur');
      const tol = nombreEcrit(expression.arguments[2]);
      // -1 est la valeur sentinelle interne pour « couleur nommée sans tolérance explicite » (mode HSV).
      if (tol !== undefined && tol !== -1 && (tol < 0 || tol > 255)) {
        erreur(`la tolérance de couleur (${tol}) doit être comprise entre 0 et 255.`, expression.ligne);
      }
      return listeDe(TACHE_VISION);
    }
    case 'visionLignes':
      return listeDe(LIGNE_VISION);
    case 'visionCodesQr':
      return listeDe(CODE_QR_VISION);
    case 'visionPixel':
      exigerNombre(1, 'la position x');
      exigerNombre(2, 'la position y');
      return PIXEL_VISION;
    case 'visionMarqueurs':
      return listeDe(MARQUEUR_VISION);
    case 'visionObjets': {
      const modeleLit = texteEcrit(expression.arguments[1]);
      if (modeleLit === undefined) {
        erreur('« objets dans … avec le modele » attend un chemin de modèle ONNX écrit entre guillemets (par exemple "modeles/yolo.onnx").', expression.ligne);
      } else {
        verifierCheminModeleVision(modeleLit, expression.ligne, erreur);
      }
      return listeDe(OBJET_VISION);
    }
    case 'visionMouvement': {
      const typeImg2 = types[1] ?? INCONNU;
      if (!peutEtreImage(typeImg2)) {
        erreur(`« mouvement entre … et » attend une seconde image ; la valeur donnée est ${decrireType(typeImg2)}.`, expression.ligne);
      }
      return MOUVEMENT_VISION;
    }
  }
}

/** Analyse sémantique de « etalonner la camera avec les images photos et un damier de 9 par 6 cases de 25 millimetres dans etalonnage ». */
export function analyserEtalonnerCamera(
  instruction: EtalonnerCamera,
  typeImages: TypeValeur,
  typeColonnes: TypeValeur,
  typeLignes: TypeValeur,
  typeTailleCase: TypeValeur,
  erreur: (message: string, ligne: number) => void,
): void {
  if (typeImages.genre !== 'inconnu') {
    if (typeImages.genre !== 'liste' || !peutEtreImage(typeImages.de)) {
      erreur(`« etalonner la camera » attend une liste d'images (images, photos ou octets lus de fichiers) ; la valeur donnée est ${decrireType(typeImages)}.`, instruction.ligne);
    }
  }
  if (typeColonnes.genre !== 'nombre' && typeColonnes.genre !== 'inconnu') {
    erreur(`« etalonner la camera » attend un nombre pour les cases en largeur ; la valeur donnée est ${decrireType(typeColonnes)}.`, instruction.ligne);
  }
  if (typeLignes.genre !== 'nombre' && typeLignes.genre !== 'inconnu') {
    erreur(`« etalonner la camera » attend un nombre pour les cases en hauteur ; la valeur donnée est ${decrireType(typeLignes)}.`, instruction.ligne);
  }
  const c = nombreEcrit(instruction.colonnes);
  const l = nombreEcrit(instruction.lignes);
  if (
    (c !== undefined && (!Number.isInteger(c) || c < DAMIER_CASES_MIN || c > DAMIER_CASES_MAX)) ||
    (l !== undefined && (!Number.isInteger(l) || l < DAMIER_CASES_MIN || l > DAMIER_CASES_MAX))
  ) {
    erreur(`le damier doit compter entre ${DAMIER_CASES_MIN} et ${DAMIER_CASES_MAX} cases en largeur et en hauteur.`, instruction.ligne);
  }
  if (instruction.tailleCase.type === 'Mesure') {
    const info = mesureEcrite(instruction.tailleCase.unite);
    const estLongueur = memesDimensions(info.dimension, mesureEcrite('metre').dimension);
    if (!estLongueur) {
      erreur('la taille d’une case du damier doit être une longueur (millimetres, centimetres ou metres).', instruction.ligne);
    } else {
      const metres = instruction.tailleCase.valeur * info.facteur;
      if (metres < TAILLE_CASE_MIN_M || metres > TAILLE_CASE_MAX_M) {
        erreur('la taille d’une case du damier doit être comprise entre 0,5 millimètre et 10 mètres.', instruction.ligne);
      }
    }
  } else if (instruction.tailleCase.type === 'Nombre') {
    erreur('précisez l’unité de la taille d’une case du damier (par exemple 25 millimetres ou 2,5 centimetres).', instruction.ligne);
  } else if (typeTailleCase.genre !== 'nombre' && typeTailleCase.genre !== 'inconnu') {
    erreur(`la taille d’une case du damier doit être une longueur (millimetres, centimetres ou metres) ; la valeur donnée est ${decrireType(typeTailleCase)}.`, instruction.ligne);
  }
}

/** Analyse sémantique de « enregistrer img dans "vue.png" ». */
export function analyserEnregistrerImage(
  instruction: EnregistrerImage,
  typeImage: TypeValeur,
  typeChemin: TypeValeur,
  erreur: (message: string, ligne: number) => void,
): void {
  if (!peutEtreImage(typeImage)) {
    erreur(`« enregistrer … dans » attend une image ; la valeur donnée est ${decrireType(typeImage)}.`, instruction.ligne);
  }
  if (typeChemin.genre !== 'texte' && typeChemin.genre !== 'inconnu') {
    erreur(`« enregistrer … dans » attend un chemin en texte (par exemple "vue.png") ; la valeur donnée est ${decrireType(typeChemin)}.`, instruction.ligne);
  }
  const cheminLit = texteEcrit(instruction.chemin);
  if (cheminLit !== undefined) verifierCheminImage(cheminLit, instruction.ligne, erreur);
}

/** Trouve le premier usage de la vision dans un arbre AST ou RI (pour les refus de cible ESP32 et Godot). */
export function premiereVisionDans(racine: unknown): { phrase: string; ligne: number } | undefined {
  const vus = new Set<unknown>();
  const parcourir = (x: unknown, ligneParent: number): { phrase: string; ligne: number } | undefined => {
    if (!x || typeof x !== 'object' || vus.has(x)) return undefined;
    vus.add(x);
    if (Array.isArray(x)) {
      for (const el of x) {
        const trouve = parcourir(el, ligneParent);
        if (trouve) return trouve;
      }
      return undefined;
    }
    const o = x as Record<string, unknown>;
    const ligne = typeof o.ligne === 'number' && o.ligne > 0 ? o.ligne : ligneParent;
    if (o.type === 'EnregistrerImage' || o.type === 'enregistrerImage') {
      return { phrase: 'enregistrer … dans', ligne };
    }
    if (o.type === 'EtalonnerCamera' || o.type === 'etalonnerCamera') {
      return { phrase: 'etalonner la camera', ligne };
    }
    if ((o.type === 'OperationGeneraliste' || o.type === 'generaliste') && typeof o.operation === 'string' && estOperationVision(o.operation)) {
      return { phrase: LIBELLES_VISION[o.operation], ligne };
    }
    for (const v of Object.values(o)) {
      const trouve = parcourir(v, ligne);
      if (trouve) return trouve;
    }
    return undefined;
  };
  return parcourir(racine, 1);
}

/** Retourne la liste dédoublonnée des chemins de modèles ONNX employés par « objets dans … avec le modele "…" ». */
export function modelesVisionDans(racine: unknown): string[] {
  const modeles = new Set<string>();
  const vus = new Set<unknown>();
  const parcourir = (x: unknown): void => {
    if (!x || typeof x !== 'object' || vus.has(x)) return;
    vus.add(x);
    if (Array.isArray(x)) {
      for (const el of x) parcourir(el);
      return;
    }
    const o = x as Record<string, unknown>;
    if ((o.type === 'generaliste' || o.genre === 'generaliste' || o.type === 'OperationGeneraliste') && o.operation === 'visionObjets' && Array.isArray(o.arguments)) {
      const arg = o.arguments[1] as Record<string, unknown> | undefined;
      if (arg && typeof arg.valeur === 'string' && arg.valeur.trim()) {
        modeles.add(arg.valeur.trim());
      } else if (arg && Array.isArray(arg.parties)) {
        const parties = arg.parties as Record<string, unknown>[];
        if (parties.every((p) => typeof p.texte === 'string')) {
          const s = parties.map((p) => p.texte as string).join('').trim();
          if (s) modeles.add(s);
        } else if (parties.every((p) => p.type === 'texte' && typeof p.valeur === 'string')) {
          const s = parties.map((p) => p.valeur as string).join('').trim();
          if (s) modeles.add(s);
        }
      }
    }
    for (const v of Object.values(o)) parcourir(v);
  };
  parcourir(racine);
  return [...modeles];
}

/** Diagnostic de refus pour une carte embarquée (ESP32) qui ne peut pas faire tourner OpenCV. */
export function refusVisionPourCarte(racine: unknown, titreCarte: string): Diagnostic[] {
  const vue = premiereVisionDans(racine);
  if (!vue) return [];
  return [{
    gravite: 'erreur',
    ligne: vue.ligne,
    message: `la vision (« ${vue.phrase} ») ne tourne pas sur une carte ${titreCarte} : envoyez l'image au cerveau (un nœud ROS 2, compilé avec --cible ros2).`,
  }];
}

/** Diagnostic de refus pour la cible Godot. */
export function refusVisionPourGodot(racine: unknown): Diagnostic[] {
  const vue = premiereVisionDans(racine);
  if (!vue) return [];
  return [{
    gravite: 'erreur',
    ligne: vue.ligne,
    message: `la cible godot ne prend pas en charge la vision (« ${vue.phrase} ») : compilez avec --cible web, --cible apple, --cible android, --cible windows, --cible programme, --cible programme --natif ou --cible ros2.`,
  }];
}

/** Diagnostic de refus pour la cible Unreal Engine 5. */
export function refusVisionPourUnreal(racine: unknown): Diagnostic[] {
  const vue = premiereVisionDans(racine);
  if (!vue) return [];
  return [{
    gravite: 'erreur',
    ligne: vue.ligne,
    message: `la cible unreal ne prend pas en charge la vision (« ${vue.phrase} ») : compilez avec --cible web, --cible apple, --cible android, --cible windows, --cible programme, --cible programme --natif ou --cible ros2.`,
  }];
}
