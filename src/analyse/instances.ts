/**
 * L'analyse sémantique de l'instanciation 3D et des niveaux de détail (niveau 5D, phrase 46) :
 * - « modeles "sapin.glb" selon foret [avec portee …] [et modele lointain "…" apres …] » ;
 * - « modele "tour.glb" a x, y, z avec modele lointain "…" apres … ».
 */
import type { FormeScene } from '../parser/ast-jeux.js';
import type { Hote } from './interactions.js';
import { decrireType, estConnu } from './types.js';
import type { OutilsForme3d } from './jeux3d.js';

const EXTENSIONS_GLTF = /\.(glb|gltf)$/i;
const CHAMPS_OPTIONNELS = ['rotation', 'rx', 'ry', 'rz', 'echelle'] as const;

/** Vérifie une forme « modeles » et/ou l'option « modele lointain » sur « modele » ou « modeles ». */
export function formeInstances(hote: Hote, forme: FormeScene, o: OutilsForme3d): void {
  if (forme.genre === 'modeles') {
    if (forme.fichier !== undefined && !EXTENSIONS_GLTF.test(forme.fichier)) {
      hote.erreur(`« ${forme.fichier} » n’est pas un modèle glTF : enregistrez-le en .glb (par exemple depuis Blender : Fichier › Exporter › glTF 2.0).`, forme.ligne);
    }
    if (forme.sourceInstances) {
      const type = hote.typeDe(forme.sourceInstances);
      if (estConnu(type) && type.genre !== 'liste') {
        hote.erreur(`« selon » attend une liste de fiches (avec x, y, z) : pas ${decrireType(type)}.`, forme.ligne);
      } else if (type.genre === 'liste' && estConnu(type.de)) {
        const el = type.de;
        if (el.genre !== 'fiche') {
          hote.erreur(`chaque élément de la liste de « modeles … selon » est une fiche avec x, y et z : pas ${decrireType(el)}.`, forme.ligne);
        } else if (!el.formes?.length) {
          for (const requis of ['x', 'y', 'z'] as const) {
            const c = el.champs.find((ch) => ch.nom === requis);
            if (!c || (estConnu(c.type) && c.type.genre !== 'nombre')) {
              hote.erreur(`chaque fiche de « modeles … selon » porte x, y et z en nombres : il manque « ${requis} ».`, forme.ligne);
            }
          }
          for (const opt of CHAMPS_OPTIONNELS) {
            const c = el.champs.find((ch) => ch.nom === opt);
            if (c && estConnu(c.type) && c.type.genre !== 'nombre') {
              hote.erreur(`le champ « ${opt} » d’une fiche de « modeles … selon » est un nombre.`, forme.ligne);
            }
          }
        }
      }
    }
  }

  if (forme.modeleLointain !== undefined) {
    if (!EXTENSIONS_GLTF.test(forme.modeleLointain)) {
      hote.erreur(`« ${forme.modeleLointain} » n’est pas un modèle glTF : le modèle lointain est un fichier .glb ou .gltf.`, forme.ligne);
    }
    if (forme.distanceLointain) {
      o.nombre(forme.distanceLointain, 'la distance du modèle lointain est un nombre en mètres');
      if (forme.distanceLointain.type === 'Nombre' && forme.distanceLointain.valeur <= 0) {
        hote.erreur(`la distance du modèle lointain est plus grande que 0 : ${forme.distanceLointain.valeur} n’en est pas une.`, forme.ligne);
      }
      if (
        forme.genre === 'modeles' &&
        forme.portee?.type === 'Nombre' &&
        forme.distanceLointain.type === 'Nombre' &&
        forme.distanceLointain.valeur >= forme.portee.valeur
      ) {
        hote.erreur(`la distance du modèle lointain (${forme.distanceLointain.valeur} m) doit être inférieure à la portée (${forme.portee.valeur} m).`, forme.ligne);
      }
    }
  }
}
