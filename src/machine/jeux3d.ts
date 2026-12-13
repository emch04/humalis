import { contenuBinaire } from '../cibles/binaire.js';
import { transcodeurBasisWebSiPresent } from '../cibles/commun/textures-web.js';
import { lireEnteteKtx2 } from '../medias/ktx2.js';
import { chargerCiels3d } from '../ri/ciels.js';
import { chargerEtalonnages3d } from '../ri/etalonnages.js';
import { chargerModeles3d } from '../ri/modeles.js';
import { chargerMorceaux3d } from '../ri/hscene.js';
import { chargerTerrains3d } from '../ri/terrain.js';
import { chargerNavigation3d, type MemoireNavigation } from '../ri/navigation/index.js';
import { chargerLumiere3d } from '../ri/lumiere/index.js';
import { cacheLumiere } from '../ri/lumiere/cache-disque.js';
import type { Ressources } from './noyau.js';
import { joltWebDuCache } from './jolt-cache.js';

const moduleJolt = 'jolt-physics/wasm-compat';
const cheminJolt = '/humalis/jolt-physics.wasm-compat.js';

/** Raccorde les ressources des jeux 3d au site servi sans Vite. */
export function preparationJeux3d(dire: (message: string) => void): NonNullable<Ressources['jeux3d']> {
  let jolt: string | undefined;
  let licenceJolt: string | undefined;
  // Les tuiles des cartes navigables déjà construites : seules celles dont les formes changent sont refaites.
  const memoireNavigation: MemoireNavigation = new Map();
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
      // Les ciels panoramiques (5A) : convertis en .hciel, comme à la compilation.
      const ciels = chargerCiels3d(application, lire);
      // Les étalonnages du rendu réaliste (R2) : tables .cube converties en .hlut, comme à la compilation.
      const etalonnages = chargerEtalonnages3d(application, lire);
      const medias = new Map([...morceaux.medias, ...modeles.medias, ...terrains.medias, ...ciels.medias, ...etalonnages.medias]);
      // Les cartes navigables (5F) : servies sous /navigation/, comme les morceaux sous /morceaux/.
      if (memoireNavigation.size > 20000) memoireNavigation.clear();
      const navigation = chargerNavigation3d(application, medias, memoireNavigation);
      for (const [c, info] of navigation.medias) medias.set(c, info);
      // La lumière indirecte (R3) : servie sous /lumiere/ ; le cache évite de la recuire à chaque changement.
      const lumiere = chargerLumiere3d(application, medias, { cache: cacheLumiere() });
      for (const [c, info] of lumiere.medias) medias.set(c, info);
      return { medias, erreurs: [...modeles.erreurs, ...terrains.erreurs, ...ciels.erreurs, ...etalonnages.erreurs, ...navigation.erreurs, ...lumiere.erreurs] };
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
