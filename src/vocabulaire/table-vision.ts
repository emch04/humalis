import type { EntreeVocabulaire } from './types.js';

const EXEMPLE_VISION = `programme :
    lire les octets du fichier "vue.png" dans octets
    variable gris = niveaux de gris de octets
    variable petite = gris redimensionnee a 320 par 240
    variable douce = flou de petite de 5 pixels
    variable contours = bords de douce
    afficher "{contours.largeur}x{contours.hauteur}"
    variable p = pixel de petite a 10, 20
    afficher "{p.rouge},{p.vert},{p.bleu}"
    variable t = taches de couleur rouge dans octets
    si t n'est pas vide :
        variable cible = la plus grande de t
        afficher "{cible.centre.x}"
    variable segs = lignes dans contours
    variable qrs = codes qr dans octets
    variable tags = marqueurs dans octets
    variable objs = objets dans octets avec le modele "modeles/yolo.onnx"
    variable flux = mouvement entre octets et gris
    variable photos = [octets]
    etalonner la camera avec les images photos et un damier de 9 par 6 cases de 25 millimetres dans etalonnage
    afficher "{nombre de segs},{nombre de qrs},{nombre de tags},{nombre de objs},{flux.x},{etalonnage.fx}"
    enregistrer contours dans "sortie.png"
`;

function entree(mot: string, categorie: EntreeVocabulaire['categorie'], produit: string, description: string, variantes: string[] = []): EntreeVocabulaire {
  const cible = { produit };
  return {
    mot,
    categorie,
    concept: 'vision.' + mot.replaceAll(' ', '.'),
    contextes: ['tournure'],
    variantes,
    cibles: { web: cible, desktop: cible, statique: null, serveur: cible },
    statut: 'supporte',
    etape: 0,
    couvre: [],
    exemple: EXEMPLE_VISION,
    description,
  };
}

export const ENTREES_VISION: readonly EntreeVocabulaire[] = [
  entree('niveaux de gris', 'valeur', 'visionGrisHumalis(…)', 'Convertit une image en niveaux de gris (OpenCV).'),
  entree('redimensionnee', 'valeur', 'visionRedimensionnerHumalis(…)', '« img redimensionnee a 320 par 240 » : change la taille d’une image.', ['redimensionne']),
  entree('bords', 'valeur', 'visionBordsHumalis(…)', '« bords de img » : détecte les contours (Canny) d’une image.'),
  entree('taches', 'valeur', 'visionTachesHumalis(…)', '« taches de couleur rouge dans img » (ou « de couleur "#d03030" a 20 pres ») : trouve les taches de couleur (centre, surface, boite).'),
  entree('codes qr', 'valeur', 'visionCodesQrHumalis(…)', '« codes qr dans img » : lit les codes QR d’une image (texte, centre, boite).'),
  entree('pixel', 'valeur', 'visionPixelHumalis(…)', '« pixel de img a x, y » : lit les composantes rouge, vert et bleu d’un pixel.', ['pixels']),
  entree('pres', 'option', 'tolerance', '« taches de couleur "#d03030" a 20 pres dans img » : tolérance de couleur (0 à 255).'),
  entree('la plus grande', 'valeur', 'plusGrandeDeHumalis(…)', '« la plus grande de taches » : rend la tache de plus grande surface (ou le plus grand nombre d’une liste).'),
  entree('marqueurs', 'valeur', 'visionMarqueursHumalis(…)', '« marqueurs dans img » : détecte les marqueurs ArUco et AprilTag (numero, coins, centre ; position et orientation si caméra étalonnée).'),
  entree('objets', 'valeur', 'visionObjetsHumalis(…)', '« objets dans img avec le modele "modeles/yolo.onnx" » : détecte les objets par un modèle ONNX vérifié (etiquette, confiance, boite).'),
  entree('mouvement', 'valeur', 'visionMouvementHumalis(…)', '« mouvement entre img1 et img2 » : calcule le flux optique moyen entre deux images (x, y, amplitude, angle).'),
  entree('etalonner', 'action', 'visionEtalonnerHumalis(…)', '« etalonner la camera avec les images photos et un damier de 9 par 6 cases de 25 millimetres dans etalonnage » : calcule les paramètres de la caméra.'),
  entree('damier', 'option', 'damier', '« un damier de 9 par 6 cases de 25 millimetres » : mire d’étalonnage de caméra.'),
];
