/**
 * Transcodage des textures compressées .ktx2 (Basis Universal, Apache-2.0) sur le web et le bureau (niveau 5C,
 * phrase 47) : `src/humalis/textures-ktx2.js`, ajouté au projet produit uniquement quand une scène utilise au moins
 * une texture .ktx2 (ou un modèle .glb avec KHR_texture_basisu).
 *
 * Au chargement, choisit le meilleur format compressé accepté par la carte graphique WebGL 2 :
 *   ASTC 4×4 -> BC7 -> ETC2 -> S3TC (DXT5) -> repli RGBA8.
 * Gère aussi directement les conteneurs KTX2 RGBA8 (bruts ou supercompressés ZLIB) sans dépendre du Wasm.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { assurerBasis, dossierCacheBasis } from './textures-natif.js';
export { TEXTURES_WEB_JS } from './textures-ktx2.js';

/**
 * Le transcodeur WebAssembly de Basis Universal (construit par le projet, dans l'archive de l'étiquette), téléchargé une
 * fois dans le cache puis copié dans public/humalis/. Sans connexion, la page lit encore les .ktx2 RGBA8.
 */
export function transcodeurBasisWebSiPresent(dire: (message: string) => void = () => {}): Map<string, Buffer> {
  const fichiers = new Map<string, Buffer>();
  try {
    assurerBasis(dire);
  } catch (erreur) {
    dire(`${(erreur as Error).message} Les textures .ktx2 compressées (ETC1S, UASTC) ne se liront pas dans la page.`);
  }
  const base = join(dossierCacheBasis(), 'webgl', 'transcoder', 'build');
  for (const nom of ['basis_transcoder.js', 'basis_transcoder.wasm']) {
    const p = join(base, nom);
    if (existsSync(p)) fichiers.set(`public/humalis/${nom}`, readFileSync(p));
  }
  return fichiers;
}
