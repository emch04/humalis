/**
 * Option de compilation `--compresser-textures` (niveau 5C, phrase 47) :
 * compresse automatiquement les textures PNG/JPEG des matériaux 3D en `.ktx2` à la compilation,
 * sans modifier le fichier `.humalis`.
 *
 * Côté compilateur uniquement (jamais embarqué dans le jeu produit) :
 * - si `basisu` (Basis Universal CLI) ou `toktx` (KTX-Software) est présent dans le PATH ou `HUMALIS_BASISU`,
 *   encode en vrai Basis Universal (UASTC pour les cartes de relief, ETC1S pour la couleur et la rugosité) ;
 * - sinon, emballe les pixels décodés en KTX2 RGBA8 supercompressé ZLIB (conforme KTX 2.0, lisible sur les 4 cibles)
 *   et informe l'utilisateur qu'installer `basisu` active la compression GPU Basis Universal.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Application, NoeudVue } from './types.js';
import type { InfoMedia } from './medias.js';
import { estFichierLocal } from './medias.js';
import { decoderImagePanoramique } from './ciels.js';
import { creerKtx2Rgba8, lireEnteteKtx2 } from '../medias/ktx2.js';

type EncodeurExterne = { outil: 'basisu' | 'toktx'; binaire: string };

function trouverEncodeur(): EncodeurExterne | undefined {
  const candidatEnv = process.env.HUMALIS_BASISU;
  if (candidatEnv && existsSync(candidatEnv)) {
    return { outil: /toktx/i.test(candidatEnv) ? 'toktx' : 'basisu', binaire: candidatEnv };
  }
  for (const outil of ['basisu', 'toktx'] as const) {
    const res = spawnSync(outil, ['--version'], { stdio: 'ignore' });
    if (!res.error && res.status === 0) return { outil, binaire: outil };
  }
  return undefined;
}

/** Convertit une image PNG/JPEG en octets .ktx2 (via basisu/toktx si présent, sinon KTX2 RGBA8+ZLIB). */
function convertirImageEnKtx2(
  chemin: string,
  octets: Uint8Array,
  role: 'couleur' | 'relief' | 'rugosite',
  encodeur: EncodeurExterne | undefined,
): Uint8Array {
  if (encodeur) {
    const tmp = mkdtempSync(join(tmpdir(), 'humalis-ktx2-'));
    try {
      const ext = /\.jpe?g$/i.test(chemin) ? '.jpg' : '.png';
      const entree = join(tmp, `source${ext}`);
      const sortie = join(tmp, 'sortie.ktx2');
      writeFileSync(entree, octets);
      if (encodeur.outil === 'basisu') {
        const args = ['-ktx2', '-mipmap', '-output_file', sortie];
        if (role === 'relief') args.push('-uastc', '-normal_map', '-linear');
        else if (role === 'rugosite') args.push('-linear');
        args.push(entree);
        execFileSync(encodeur.binaire, args, { stdio: 'ignore' });
      } else {
        const args = ['--t2', '--genmipmap'];
        if (role === 'relief') args.push('--encode', 'uastc', '--normal_mode', '--assign_oetf', 'linear');
        else if (role === 'rugosite') args.push('--encode', 'etc1s', '--assign_oetf', 'linear');
        else args.push('--encode', 'etc1s', '--assign_oetf', 'srgb');
        args.push(sortie, entree);
        execFileSync(encodeur.binaire, args, { stdio: 'ignore' });
      }
      const res = new Uint8Array(readFileSync(sortie));
      lireEnteteKtx2(res, `${chemin}.ktx2`);
      return res;
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }
  // Repli autonome sans binaire externe : décodage PNG/JPEG natif → conteneur KTX2 RGBA8 supercompressé ZLIB.
  const img = decoderImagePanoramique(chemin, octets);
  const rgba = new Uint8Array(img.largeur * img.hauteur * 4);
  for (let i = 0; i < img.largeur * img.hauteur; i++) {
    // `decoderImagePanoramique` linéarise en pow(v, 2.2) : on revient en octets sRGB 8 bits.
    const toByte = (v: number) => Math.max(0, Math.min(255, Math.round(Math.pow(Math.max(0, v), 1 / 2.2) * 255)));
    rgba[i * 4] = toByte(img.pixels[i * 3]!);
    rgba[i * 4 + 1] = toByte(img.pixels[i * 3 + 1]!);
    rgba[i * 4 + 2] = toByte(img.pixels[i * 3 + 2]!);
    rgba[i * 4 + 3] = 255;
  }
  return creerKtx2Rgba8(img.largeur, img.hauteur, rgba, { compresserZlib: true, srgb: role === 'couleur' });
}

/**
 * Parcourt les matériaux 3D de l'application, convertit leurs textures locales PNG/JPEG en `.ktx2`,
 * met à jour la table `medias` et réécrit les chemins dans les matériaux (sans toucher au source Humalis).
 */
export function compresserTexturesApplication(
  application: Application,
  medias: Map<string, InfoMedia>,
  dire: (message: string) => void = () => {},
): { converties: number; outil: string } {
  const encodeur = trouverEncodeur();
  const remplaces = new Map<string, string>();
  const roles = new Map<string, 'couleur' | 'relief' | 'rugosite'>();

  const parcourir = (noeuds: NoeudVue[]) => {
    for (const n of noeuds) {
      if (n.type === 'scene' && n.materiaux) {
        for (const m of n.materiaux) {
          for (const [champ, role] of [['texture', 'couleur'], ['relief', 'relief'], ['carteRugosite', 'rugosite']] as const) {
            const c = m[champ];
            if (typeof c === 'string' && estFichierLocal(c) && /\.(png|jpe?g)$/i.test(c)) {
              if (!roles.has(c)) roles.set(c, role);
            }
          }
        }
      }
      if (n.type === 'condition') { parcourir(n.alors); parcourir(n.sinon); }
      else if ('corps' in n && Array.isArray(n.corps)) parcourir(n.corps as NoeudVue[]);
    }
  };
  for (const e of [...application.ecrans, ...application.composants]) parcourir(e.vue);

  if (roles.size === 0) return { converties: 0, outil: encodeur?.outil ?? 'aucun' };
  if (!encodeur) {
    dire('Note : aucun encodeur Basis Universal (« basisu » ou « toktx ») n’est installé ; --compresser-textures produit des fichiers .ktx2 RGBA8 compressés ZLIB. Installez « basisu » pour activer la compression GPU Basis Universal (ETC1S/UASTC).');
  }

  for (const [chemin, role] of roles) {
    const info = medias.get(chemin);
    if (!info?.contenu) continue;
    const octets = Uint8Array.from(Buffer.from(info.contenu, 'base64'));
    const ktx2 = convertirImageEnKtx2(chemin, octets, role, encodeur);
    const nouveau = `${chemin}.ktx2`;
    const entete = lireEnteteKtx2(ktx2, nouveau);
    medias.set(nouveau, {
      octets: ktx2.byteLength,
      genre: 'image',
      largeur: entete.largeur,
      hauteur: entete.hauteur,
      contenu: Buffer.from(ktx2).toString('base64'),
    });
    remplaces.set(chemin, nouveau);
  }

  const reecrire = (noeuds: NoeudVue[]) => {
    for (const n of noeuds) {
      if (n.type === 'scene' && n.materiaux) {
        for (const m of n.materiaux) {
          if (m.texture && remplaces.has(m.texture)) m.texture = remplaces.get(m.texture)!;
          if (m.relief && remplaces.has(m.relief)) m.relief = remplaces.get(m.relief)!;
          if (m.carteRugosite && remplaces.has(m.carteRugosite)) m.carteRugosite = remplaces.get(m.carteRugosite)!;
        }
      }
      if (n.type === 'condition') { reecrire(n.alors); reecrire(n.sinon); }
      else if ('corps' in n && Array.isArray(n.corps)) reecrire(n.corps as NoeudVue[]);
    }
  };
  for (const e of [...application.ecrans, ...application.composants]) reecrire(e.vue);

  return { converties: remplaces.size, outil: encodeur?.outil ?? 'zlib' };
}
