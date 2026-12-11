/**
 * L'analyse de la 3D (niveau 3 des jeux, plan 2026-12-01-jeux-niveaux-2-3) : les formes d'une scène 3d et les
 * matériaux. La scène elle-même, le son placé, « tourner la camera », la souris et le toucher d'une fiche sont
 * vérifiés par JeuxDeLaPage (jeux.ts), qui appelle ces fonctions.
 */
import type { Expression } from '../parser/ast.js';
import type { FormeScene, GenreForme, Materiau } from '../parser/ast-jeux.js';
import type { Hote } from './interactions.js';
import { formePhysique } from './physique.js';
import { formeAtmosphere } from './atmosphere.js';
import { formeSquelette } from './squelettes.js';
import { EXTENSIONS_TEXTURES_3D, formeTerrain, materiauRiche } from './terrain.js';
import { formeInstances } from './instances.js';
import { formeSon3d } from './son3d.js';
import { formeZone } from './zones.js';
import { formeNavigation } from './navigation3d.js';
import { formeMiseAuPoint, nombreEcrit } from './rendu-realiste.js';
import { formeR3 } from './rendu-r3.js';
import { formeLumiereStudio } from './lumieres-studio.js';
import { materiauR4, terrainR4 } from './rendu-r4.js';

/** Les formes qui ne vivent que dans une scène 3d. */
export const GENRES_3D: ReadonlySet<GenreForme> = new Set<GenreForme>(['vue', 'poursuite', 'modele', 'modeles', 'cube', 'sphere', 'plan', 'soleil', 'lumiere', 'ambiante', 'projecteur', 'panneau', 'natif', 'vehicule', 'personnage', 'ciel', 'brouillard', 'terrain', 'zone', 'morceau', 'navigation', 'son', 'acoustique', 'repere', 'miseAuPoint', 'reflets', 'eau']);

/** Les modèles acceptés : glTF 2.0, en un fichier (.glb) ou en JSON avec ses fichiers (.gltf). */
export const EXTENSIONS_MODELES = /\.(glb|gltf)$/i;

/** Ce que JeuxDeLaPage prête à l'analyse d'une forme 3d. */
export interface OutilsForme3d {
  couleur(e: Expression): void;
  nombre(e: Expression, message: string): void;
  texte(e: Expression, message: string): void;
  materiaux: ReadonlyMap<string, Materiau>;
  /** Les dessins 3d écrits à la main, déclarés en haut du fichier. */
  dessins: ReadonlySet<string>;
  boite3d(e: Expression, exemple: string, quoi: string): void;
  /** Une fiche qui a x, y et z (la caméra suit un personnage, qui n'a pas de taille). */
  point3d(e: Expression, exemple: string, quoi: string): void;
  /** Vrai si la scène en cours a de la physique (« murs qui etouffent le son » en a besoin). */
  scenePhysique?: boolean;
}

/** Un nombre écrit qui doit être plus grand que 0 (ou au moins 0). */
function positif(hote: Hote, e: Expression | undefined, quoi: string, ligne: number, zeroPermis = false): void {
  if (e?.type !== 'Nombre') return;
  if (zeroPermis ? e.valeur < 0 : e.valeur <= 0) {
    const feminin = !quoi.startsWith('le ');
    const regle = zeroPermis ? (feminin ? 'positive ou nulle' : 'positif ou nul') : feminin ? 'plus grande que 0' : 'plus grand que 0';
    hote.erreur(`${quoi} est ${regle} : ${e.valeur} n’en est pas ${feminin ? 'une' : 'un'}.`, ligne);
  }
}

/** Une forme d'une scène 3d : ses valeurs ont le bon type, ses réglages écrits sont dans leurs bornes. */
export function forme3d(hote: Hote, forme: FormeScene, o: OutilsForme3d): void {
  const nombres: [string, Expression | undefined][] = [
    ['x', forme.x],
    ['y', forme.y],
    ['z', forme.z],
    ['la largeur', forme.largeur],
    ['la profondeur', forme.profondeur],
    ['le rayon', forme.rayon],
    ['l’échelle', forme.echelle],
    ['le champ de vision', forme.champ],
    ['la focale', forme.focale],
    ['l’ouverture', forme.ouverture],
    ['la distance de la caméra', forme.distance],
    ['l’intensité', forme.intensite],
    ['la portée', forme.portee],
    ...(forme.genre === 'personnage' ? [] : [['la hauteur', forme.hauteur] as [string, Expression | undefined]]),
    ...(forme.rotation3 ?? []).map((e): [string, Expression] => ['la rotation', e]),
    ...(forme.cible ?? []).map((e): [string, Expression] => ['ce que regarde la caméra', e]),
    ...(forme.direction ?? []).map((e): [string, Expression] => ['la direction du soleil', e]),
  ];
  if (forme.genre === 'navigation') return formeNavigation(hote, forme);
  if (forme.genre === 'miseAuPoint') return formeMiseAuPoint(hote, forme, o);
  for (const [quoi, e] of nombres) if (e) o.nombre(e, `${quoi} est un nombre`);
  for (const [quoi, e] of [['la largeur', forme.largeur], ['la hauteur', forme.hauteur], ['la profondeur', forme.profondeur], ['le rayon', forme.rayon], ['l’échelle', forme.echelle], ['la distance de la caméra', forme.distance], ['la portée', forme.portee]] as const) positif(hote, e, quoi, forme.ligne);
  positif(hote, forme.intensite, 'l’intensité d’une lumière', forme.ligne, true);
  if (forme.champ?.type === 'Nombre' && (forme.champ.valeur < 10 || forme.champ.valeur > 170)) hote.erreur(`le champ de vision va de 10 à 170 degrés : ${forme.champ.valeur} n’en est pas un.`, forme.ligne);
  if (forme.champ && forme.focale) hote.erreur('la caméra prend « champ de vision » ou « focale », pas les deux : gardez l’un ou l’autre.', forme.ligne);
  const focaleEcrite = nombreEcrit(forme.focale);
  if (focaleEcrite !== undefined && (focaleEcrite < 10 || focaleEcrite > 300)) hote.erreur(`la focale va de 10 à 300 millimètres : ${focaleEcrite} n’en est pas une.`, forme.ligne);
  const ouvertureEcrite = nombreEcrit(forme.ouverture);
  if (ouvertureEcrite !== undefined && (ouvertureEcrite < 1 || ouvertureEcrite > 22)) hote.erreur(`l’ouverture va de 1 à 22 (par exemple 2,8) : ${ouvertureEcrite} n’en est pas une.`, forme.ligne);
  if (forme.genre === 'soleil' && forme.direction?.every((e) => e.type === 'Nombre' && e.valeur === 0)) hote.erreur('le soleil vient d’une direction : 0, 0, 0 n’en est pas une. Par exemple : lumiere du soleil venant de 1, -1, 0,5', forme.ligne);
  if (forme.genre === 'ambiante' && forme.intensite?.type === 'Nombre' && forme.intensite.valeur > 1) hote.erreur(`la lumière ambiante va de 0 à 1 : ${forme.intensite.valeur} n’en est pas une.`, forme.ligne);
  if (forme.couleur) o.couleur(forme.couleur);
  if (forme.genre === 'poursuite' && forme.suivi) o.point3d(forme.suivi, 'camera qui suit voiture a 6 metres derriere', 'la caméra suit');
  formePhysique(hote, forme, o.nombre);
  formeAtmosphere(hote, forme, o);
  formeSquelette(hote, forme, o);
  formeTerrain(hote, forme, o);
  formeInstances(hote, forme, o);
  formeSon3d(hote, forme, o);
  formeZone(hote, forme);
  formeR3(hote, forme, o);
  formeLumiereStudio(hote, forme, o);
  terrainR4(hote, forme, o.materiaux);
  if (forme.genre === 'modele' && forme.fichier !== undefined && !EXTENSIONS_MODELES.test(forme.fichier)) {
    hote.erreur(`« ${forme.fichier} » n’est pas un modèle glTF : enregistrez-le en .glb (par exemple depuis Blender : Fichier › Exporter › glTF 2.0).`, forme.ligne);
  }
  if (forme.animationModele) o.texte(forme.animationModele, 'le nom d’une animation est un texte');
  if (forme.materiau !== undefined && !o.materiaux.has(forme.materiau)) {
    hote.erreur(o.materiaux.size ? `la page n’a pas de matériau « ${forme.materiau} ». Matériaux : ${[...o.materiaux.keys()].join(', ')}.` : `la page n’a pas de matériau « ${forme.materiau} » : materiau "${forme.materiau}" avec couleur rouge et metal 0 et rugosite 0,5`, forme.ligne);
  }
  // Un terrain est un grand sol opaque : il ne prend ni lueur, ni transparence, ni découpe (palier R1).
  if (forme.genre === 'terrain') {
    for (const nom of [forme.materiau, forme.materiauPente]) {
      if (nom !== undefined && estMateriauR1(o.materiaux.get(nom))) hote.erreur(`un terrain ne prend pas le matériau « ${nom} » : sa lueur, sa transparence ou sa découpe ne s’appliquent qu’aux formes et aux modèles. Donnez au terrain un matériau sans elles.`, forme.ligne);
    }
  }
  if (forme.genre === 'natif' && forme.natif) {
    if (!o.dessins.has(forme.natif.nom)) {
      hote.erreur(`le dessin « ${forme.natif.nom} » n’est pas déclaré : utiliser dessin 3d "${forme.natif.nom}" sur web "./natif/${forme.natif.nom.toLowerCase()}.js" et sur apple "./natif/${forme.natif.nom}.swift"`, forme.ligne);
    }
    // Les réglages sont des nombres : le même contrat dans chaque langue.
    for (const r of forme.natif.reglages) o.nombre(r.valeur, `le réglage « ${r.nom} » d’un dessin écrit à la main est un nombre`);
  }
}

/** « materiau "carrosserie" avec couleur … et metal 0,9 et rugosite 0,2 et texture "peinture.png" ». */
export function materiau(hote: Hote, m: Materiau, couleur: (e: Expression) => void): void {
  if (m.couleur) couleur(m.couleur);
  for (const [quoi, e] of [['le métal', m.metal], ['la rugosité', m.rugosite]] as const) {
    if (!e) continue;
    const type = hote.typeDe(e);
    if (type.genre !== 'nombre' && type.genre !== 'inconnu') hote.erreur(`${quoi} d’un matériau est un nombre, de 0 à 1.`, m.ligne);
    if (e.type === 'Nombre' && (e.valeur < 0 || e.valeur > 1)) hote.erreur(`${quoi} va de 0 à 1 : ${e.valeur} n’en est pas ${quoi.startsWith('le ') ? 'un' : 'une'}.`, m.ligne);
  }
  if (m.texture !== undefined && !EXTENSIONS_TEXTURES_3D.test(m.texture)) hote.erreur(`« ${m.texture} » n’est pas une image : la texture d’un matériau est un .png, un .jpg, un .webp ou un .ktx2.`, m.ligne);
  materiauRiche(hote, m);
  materiauR1(hote, m, couleur);
  materiauR4(hote, m);
}

/** Phrases 61 et 62 (palier R1 du rendu réaliste) : « et lueur N [de couleur "…"] », « et transparence N », « et decoupe ». */
function materiauR1(hote: Hote, m: Materiau, couleur: (e: Expression) => void): void {
  if (m.lueur) {
    const type = hote.typeDe(m.lueur);
    if (type.genre !== 'nombre' && type.genre !== 'inconnu') hote.erreur('la lueur d’un matériau est un nombre, sa force : et lueur 6', m.ligne);
    if (m.lueur.type === 'Nombre' && m.lueur.valeur < 0) hote.erreur(`la lueur d’un matériau est positive (0 : pas de lueur) : ${m.lueur.valeur} n’en est pas une.`, m.ligne);
  }
  if (m.couleurLueur) couleur(m.couleurLueur);
  if (m.transparence) {
    const type = hote.typeDe(m.transparence);
    if (type.genre !== 'nombre' && type.genre !== 'inconnu') hote.erreur('la transparence d’un matériau est un nombre, de 0 (opaque) à 1 (invisible) : et transparence 0,85', m.ligne);
    if (m.transparence.type === 'Nombre' && (m.transparence.valeur < 0 || m.transparence.valeur > 1)) hote.erreur(`la transparence d’un matériau va de 0 à 1 : ${m.transparence.valeur} n’en est pas une.`, m.ligne);
  }
  if (m.decoupe && m.texture === undefined) hote.erreur(`la découpe suit la transparence de son image : ajoutez-en une au matériau « ${m.nom} », par exemple et texture "feuille.png"`, m.ligne);
}

/** Vrai si le matériau brille, se voit au travers ou se découpe (phrases 61 et 62). */
export const estMateriauR1 = (m: Materiau | undefined): boolean => !!m && (m.lueur !== undefined || m.transparence !== undefined || m.decoupe === true);
