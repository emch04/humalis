/**
 * Partie sans dépendance Node.js du support KTX2 (Basis Universal, Apache-2.0) :
 * utilisable dans le bundle navigateur (`dist/navigateur.js`) comme dans le compilateur CLI.
 */
import type { InfoMedia } from '../../ri/medias.js';

/**
 * Vrai uniquement si le programme ou ses médias emploient au moins une texture `.ktx2`
 * (matériau 3D ou modèle `.hmod` contenant `image/ktx2`). Sans `.ktx2`, coût et build restent inchangés.
 */
export function emploieDesTexturesKtx2(application: unknown, medias?: Map<string, InfoMedia>): boolean {
  if (/\.ktx2"/i.test(JSON.stringify((application as { ecrans?: unknown }).ecrans ?? application))) return true;
  if (medias) {
    for (const [chemin, info] of medias) {
      if (/\.ktx2$/i.test(chemin)) return true;
      if (info.genre === 'modele' && info.contenu) {
        const tranche = info.contenu.slice(0, 4096);
        const debut = typeof Buffer !== 'undefined'
          ? Buffer.from(tranche, 'base64').toString('utf8')
          : typeof atob === 'function'
            ? atob(tranche.slice(0, tranche.length - (tranche.length % 4)))
            : '';
        if (debut.includes('image/ktx2')) return true;
      }
    }
  }
  return false;
}

export const TEXTURES_WEB_JS = String.raw`// Produit par Humalis : lecteur et transcodeur KTX2 (Basis Universal, Apache-2.0) pour WebGL 2.

const SIG_KTX2 = [0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a];

// Codes TranscoderTextureFormat de Basis Universal (basisu_transcoder.h).
const CTF_ETC2_RGBA = 1;
const CTF_BC3_RGBA = 3;
const CTF_BC7_RGBA = 6;
const CTF_ASTC_4x4_RGBA = 10;
const CTF_RGBA32 = 13;

let promesseBasis;
function chargerBasisWasm() {
  promesseBasis ??= new Promise((ok, err) => {
    const essayer = async () => {
      try {
        if (typeof globalThis.BASIS === 'function') return ok(await globalThis.BASIS());
        const rep = await fetch('/humalis/basis_transcoder.js');
        if (!rep.ok) return err(new Error('le transcodeur WebAssembly Basis Universal (basis_transcoder.js) est absent.'));
        const code = await rep.text();
        const blob = new Blob([code], { type: 'text/javascript' });
        const url = URL.createObjectURL(blob);
        try {
          await new Promise((r, rej) => {
            const s = document.createElement('script');
            s.src = url;
            s.onload = r;
            s.onerror = rej;
            document.head.appendChild(s);
          });
        } finally {
          URL.revokeObjectURL(url);
        }
        if (typeof globalThis.BASIS !== 'function') return err(new Error('le transcodeur Basis Universal ne s’est pas initialisé.'));
        const moduleBasis = await globalThis.BASIS({ locateFile: (f) => '/humalis/' + f });
        moduleBasis.initializeBasis();
        ok(moduleBasis);
      } catch (e) {
        err(e);
      }
    };
    void essayer();
  });
  return promesseBasis;
}

/** Choisit le format compressé WebGL 2 optimal disponible sur cette carte graphique (ASTC -> BC7 -> ETC2 -> S3TC -> RGBA8). */
export function detecterFormatKtx2Web(gl) {
  const astc = gl.getExtension('WEBGL_compressed_texture_astc');
  if (astc) return { nom: 'astc', ctf: CTF_ASTC_4x4_RGBA, glFormat: astc.COMPRESSED_RGBA_ASTC_4x4_KHR, compresse: true };
  const bptc = gl.getExtension('EXT_texture_compression_bptc');
  if (bptc) return { nom: 'bc7', ctf: CTF_BC7_RGBA, glFormat: bptc.COMPRESSED_RGBA_BPTC_UNORM_EXT, compresse: true };
  const etc = gl.getExtension('WEBGL_compressed_texture_etc');
  if (etc) return { nom: 'etc2', ctf: CTF_ETC2_RGBA, glFormat: etc.COMPRESSED_RGBA8_ETC2_EAC, compresse: true };
  const s3tc = gl.getExtension('WEBGL_compressed_texture_s3tc');
  if (s3tc) return { nom: 's3tc', ctf: CTF_BC3_RGBA, glFormat: s3tc.COMPRESSED_RGBA_S3TC_DXT5_EXT, compresse: true };
  return { nom: 'rgba8', ctf: CTF_RGBA32, glFormat: gl.RGBA, compresse: false };
}

async function decompresserZlib(octets) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('ce navigateur ne sait pas décompresser ZLIB (DecompressionStream absent).');
  }
  const flux = new Blob([octets]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(flux).arrayBuffer());
}

function appliquerAnisotropieWeb(gl) {
  const ext = gl.getExtension('EXT_texture_filter_anisotropic') || gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic') || gl.getExtension('MOZ_EXT_texture_filter_anisotropic');
  if (!ext) return;
  const maxA = gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 1;
  gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, maxA));
}

/** Charge un tampon .ktx2 dans une texture WebGL 2 (transcodage GPU multi-mipmaps si Basis Universal, repli RGBA8). */
export async function chargerTextureKtx2Web(gl, tampon, cle) {
  const octets = tampon instanceof Uint8Array ? tampon : new Uint8Array(tampon);
  if (octets.byteLength < 104 || SIG_KTX2.some((v, i) => octets[i] !== v)) {
    throw new Error('« ' + cle + ' » n’est pas une texture KTX2 valide.');
  }
  const vue = new DataView(octets.buffer, octets.byteOffset, octets.byteLength);
  const vkFormat = vue.getUint32(12, true);
  const largeur = vue.getUint32(20, true);
  const hauteur = vue.getUint32(24, true);
  const supercompression = vue.getUint32(44, true);
  const nivOffset = vue.getUint32(80, true) + vue.getUint32(84, true) * 0x100000000;
  const nivLongueur = vue.getUint32(88, true) + vue.getUint32(92, true) * 0x100000000;

  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);

  // KTX2 RGBA8 (brut ou supercompressé ZLIB) : chargement direct + génération des mipmaps GPU.
  if (vkFormat === 37 || vkFormat === 43) {
    let pixels = octets.subarray(nivOffset, nivOffset + nivLongueur);
    if (supercompression === 3) pixels = await decompresserZlib(pixels);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, largeur, hauteur, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    appliquerAnisotropieWeb(gl);
    return tex;
  }

  // Basis Universal (ETC1S / UASTC, vkFormat == 0) : transcodage WebAssembly de tous les niveaux mip présents.
  const basis = await chargerBasisWasm();
  const ktx = new basis.KTX2File(octets);
  try {
    if (!ktx.isValid() || !ktx.startTranscoding()) {
      throw new Error('« ' + cle + ' » : échec de l’ouverture KTX2 dans Basis Universal.');
    }
    const nbNiveaux = Math.max(1, typeof ktx.getLevels === 'function' ? ktx.getLevels() : 1);
    let cible = detecterFormatKtx2Web(gl);
    const transcoderTous = (c) => {
      const couches = [];
      for (let mip = 0; mip < nbNiveaux; mip++) {
        const w = Math.max(1, largeur >> mip);
        const h = Math.max(1, hauteur >> mip);
        const taille = ktx.getImageTranscodedSizeInBytes(mip, 0, 0, c.ctf);
        const dst = new Uint8Array(taille);
        if (!ktx.transcodeImage(dst, mip, 0, 0, c.ctf, 0, -1, -1)) return null;
        couches.push({ mip, w, h, dst });
      }
      return couches;
    };
    let couches = transcoderTous(cible);
    if (!couches) {
      // Repli RGBA8 garanti si le format compressé échoue.
      cible = { nom: 'rgba8', ctf: CTF_RGBA32, glFormat: gl.RGBA, compresse: false };
      couches = transcoderTous(cible);
      if (!couches) throw new Error('« ' + cle + ' » : transcodage Basis Universal impossible.');
    }
    if (cible.compresse) {
      for (const { mip, w, h, dst } of couches) {
        gl.compressedTexImage2D(gl.TEXTURE_2D, mip, cible.glFormat, w, h, 0, dst);
      }
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_BASE_LEVEL, 0);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, couches.length - 1);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, couches.length > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      appliquerAnisotropieWeb(gl);
    } else {
      if (couches.length > 1) {
        for (const { mip, w, h, dst } of couches) {
          gl.texImage2D(gl.TEXTURE_2D, mip, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, dst);
        }
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_BASE_LEVEL, 0);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, couches.length - 1);
      } else {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, largeur, hauteur, 0, gl.RGBA, gl.UNSIGNED_BYTE, couches[0].dst);
        gl.generateMipmap(gl.TEXTURE_2D);
      }
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      appliquerAnisotropieWeb(gl);
    }
    return tex;
  } finally {
    ktx.close();
    ktx.delete();
  }
}
`;
