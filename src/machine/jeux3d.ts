import { contenuBinaire } from '../cibles/binaire.js';
import { transcodeurBasisWebSiPresent } from '../cibles/commun/textures-web.js';
import { lireEnteteKtx2 } from '../medias/ktx2.js';
import { chargerModeles3d } from '../ri/modeles.js';
import { chargerMorceaux3d } from '../ri/hscene.js';
import { chargerTerrains3d } from '../ri/terrain.js';
import type { Ressources } from './noyau.js';
import { joltWebDuCache } from './jolt-cache.js';

const moduleJolt = 'jolt-physics/wasm-compat';
const cheminJolt = '/humalis/jolt-physics.wasm-compat.js';

/** Raccorde les ressources des jeux 3d au site servi sans Vite. */
export function preparationJeux3d(dire: (message: string) => void): NonNullable<Ressources['jeux3d']> {
  let jolt: string | undefined;
  let licenceJolt: string | undefined;
  return {
    charger(application, lire) {
      // Les morceaux .hscene (5E) d'abord : les modèles et terrains qu'ils posent sont convertis avec les autres,
      // et chaque morceau lu est surveillé comme le reste des ressources.
      const morceaux = chargerMorceaux3d(application, (chemin) => {
        const octets = lire(chemin);
        return octets === undefined ? undefined : new TextDecoder().decode(octets);
      });
      if (morceaux.erreurs.length > 0) return { medias: morceaux.medias, erreurs: morceaux.erreurs };
      const modeles = chargerModeles3d(application, lire, morceaux.modelesSupplementaires);
      const terrains = chargerTerrains3d(application, lire, morceaux.terrainsSupplementaires);
      return {
        medias: new Map([...morceaux.medias, ...modeles.medias, ...terrains.medias]),
        erreurs: [...modeles.erreurs, ...terrains.erreurs],
      };
    },
    verifierTexture: lireEnteteKtx2,
    completer(fichiers) {
      if (fichiers.has('src/humalis/textures-ktx2.js')) {
        for (const [chemin, octets] of transcodeurBasisWebSiPresent(dire)) {
          fichiers.set(chemin, contenuBinaire(octets.toString('base64')));
        }
      }

      const physique = fichiers.get('src/humalis/physique.js');
      if (physique === undefined) return;
      // La variante compatible embarque le WebAssembly dans le module JavaScript ; elle vient du cache (jolt-cache.ts).
      if (jolt === undefined || licenceJolt === undefined) {
        const lu = joltWebDuCache(dire);
        jolt = contenuBinaire(lu.module.toString('base64'));
        licenceJolt = lu.licence;
      }
      fichiers.set(`public${cheminJolt}`, jolt);
      fichiers.set('public/humalis/jolt-physics.LICENSE.txt', licenceJolt);
      fichiers.set('src/humalis/physique.js', physique.replace(`import('${moduleJolt}')`, `import('${cheminJolt}')`));
    },
  };
}
