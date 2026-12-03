/**
 * L'étalonnage (palier R2 du rendu réaliste, phrase 66) : « etalonnage "soir-dore.cube" a 60 % ».
 *
 * À la compilation, Humalis lit la table de couleurs `.cube` (le format que produisent Blender, DaVinci Resolve et
 * les logiciels photo), la remet sur le domaine 0..1 et l'écrit dans un format binaire simple, identique sur toutes
 * les plateformes (une texture 3D en WebGL 2, Metal, OpenGL ES 3.0 et Direct3D 11).
 *
 * Format binaire .hlut :
 * - octets 0..3 : « HLUT »
 * - octets 4..7 : version (1, uint32 petit-boutiste)
 * - octets 8..11 : taille N de la table (2 à 65, uint32 petit-boutiste)
 * - puis N³ texels RGBA8 (alpha 255), le rouge variant le plus vite, puis le vert, puis le bleu (l'ordre du .cube).
 */
import type { Application } from './types.js';
import type { InfoMedia } from './medias.js';

export const extensionEtalonnage = '.hlut';

/** Une table lue : sa taille et ses valeurs (r, g, b de 0 à 1, rouge le plus rapide). */
export interface TableCube {
  taille: number;
  valeurs: Float32Array;
}

/** Lit un .cube (Adobe / Resolve) : TITLE, LUT_3D_SIZE, DOMAIN_MIN, DOMAIN_MAX, commentaires « # », lignes de couleurs. */
export function lireCube(texte: string, nom = 'la table'): TableCube {
  let taille: number | undefined;
  let min = [0, 0, 0];
  let max = [1, 1, 1];
  const couleurs: number[] = [];
  let lignesCouleur = 0;
  const trois = (morceaux: string[], numero: number): number[] => {
    const v = morceaux.slice(1, 4).map(Number);
    if (morceaux.length < 4 || v.some((x) => !Number.isFinite(x))) throw new Error(`${nom} : la ligne ${numero} ne se lit pas (trois nombres attendus).`);
    return v;
  };
  texte.split(/\r?\n/).forEach((brute, i) => {
    // Le commentaire coupé au premier « # », sans expression qui revient en arrière (une ligne de « # » suivie d'un
    // retour chariot seul coûtait au carré de sa longueur).
    const diese = brute.indexOf('#');
    const ligne = (diese < 0 ? brute : brute.slice(0, diese)).trim();
    if (ligne === '') return;
    const morceaux = ligne.split(/\s+/);
    const mot = morceaux[0]!.toUpperCase();
    if (mot === 'TITLE') return;
    if (mot === 'LUT_1D_SIZE' || mot === 'LUT_1D_INPUT_RANGE') throw new Error(`${nom} est une table 1D : Humalis lit les tables 3D (LUT_3D_SIZE). Exportez-la en 3D, en .cube.`);
    if (mot === 'LUT_3D_SIZE') {
      const n = Number(morceaux[1]);
      if (!Number.isInteger(n) || n < 2 || n > 65) throw new Error(`${nom} : la taille de la table (LUT_3D_SIZE) va de 2 à 65 ; ${morceaux[1] ?? 'rien'} n’en est pas une.`);
      taille = n;
      return;
    }
    if (mot === 'DOMAIN_MIN') { min = trois(morceaux.length === 4 ? morceaux : ['', ...morceaux.slice(1)], i + 1); return; }
    if (mot === 'DOMAIN_MAX') { max = trois(morceaux.length === 4 ? morceaux : ['', ...morceaux.slice(1)], i + 1); return; }
    if (mot === 'LUT_3D_INPUT_RANGE') {
      const a = Number(morceaux[1]);
      const b = Number(morceaux[2]);
      if (!Number.isFinite(a) || !Number.isFinite(b)) throw new Error(`${nom} : la ligne ${i + 1} ne se lit pas.`);
      min = [a, a, a];
      max = [b, b, b];
      return;
    }
    if (/^[A-Z_]+$/.test(mot)) return; // Un mot-clé d'un autre logiciel, sans effet sur la table.
    const v = morceaux.map(Number);
    if (morceaux.length !== 3 || v.some((x) => !Number.isFinite(x))) throw new Error(`${nom} : la ligne ${i + 1} (« ${ligne.slice(0, 40)} ») ne se lit pas : trois nombres attendus.`);
    lignesCouleur++;
    couleurs.push(...v);
  });
  if (taille === undefined) throw new Error(`${nom} n’a pas de ligne LUT_3D_SIZE : ce n’est pas une table .cube en 3D.`);
  const attendu = taille ** 3;
  if (lignesCouleur !== attendu) throw new Error(`${nom} : une table de taille ${taille} a ${attendu} lignes de couleur ; celle-ci en a ${lignesCouleur}.`);
  // DOMAIN_MIN et DOMAIN_MAX (ou LUT_3D_INPUT_RANGE) bornent les couleurs d'entrée, pas les valeurs de la table.
  // L'étalonnage s'applique après le rendu filmique, sur des couleurs de 0 à 1 : une table faite pour d'autres entrées
  // (Log, HDR) donnerait des couleurs fausses, elle est refusée.
  if (min.some((v) => v !== 0) || max.some((v) => v !== 1)) {
    const borne = (v: number[]) => (v.every((x) => x === v[0]) ? String(v[0]) : v.join(' '));
    throw new Error(`${nom} attend des couleurs d’entrée entre ${borne(min)} et ${borne(max)} (une table Log ou HDR). L’étalonnage s’applique après le rendu filmique, sur des couleurs de 0 à 1 : exportez une table pour l’affichage (Rec. 709 ou sRGB).`);
  }
  return { taille, valeurs: Float32Array.from(couleurs) };
}

/** Le .cube converti en .hlut (voir l'en-tête du fichier). */
export function convertirEtalonnage(texte: string, nom: string): Uint8Array {
  const t = lireCube(texte, `« ${nom} »`);
  const n3 = t.taille ** 3;
  const sortie = new Uint8Array(12 + n3 * 4);
  const vue = new DataView(sortie.buffer);
  sortie.set([0x48, 0x4c, 0x55, 0x54], 0); // « HLUT »
  vue.setUint32(4, 1, true);
  vue.setUint32(8, t.taille, true);
  for (let i = 0; i < n3; i++) {
    for (let c = 0; c < 3; c++) sortie[12 + i * 4 + c] = Math.round(Math.min(1, Math.max(0, t.valeurs[i * 3 + c]!)) * 255);
    sortie[12 + i * 4 + 3] = 255;
  }
  return sortie;
}

/**
 * Lit les tables nommées par « etalonnage "…" » dans le programme (les réglages réalistes des scènes) et les convertit
 * en .hlut. Rend les erreurs (vide si tout va bien) et les tables converties, à recopier avec les autres médias.
 */
export function chargerEtalonnages3d(
  application: Application,
  lire: (chemin: string) => Uint8Array | undefined,
): { erreurs: { message: string; ligne: number }[]; medias: Map<string, InfoMedia> } {
  const erreurs: { message: string; ligne: number }[] = [];
  const medias = new Map<string, InfoMedia>();
  const tables = new Map<string, number>();
  const voir = (x: unknown, ligne: number): void => {
    if (Array.isArray(x)) {
      for (const e of x) voir(e, ligne);
      return;
    }
    if (!x || typeof x !== 'object') return;
    const o = x as Record<string, unknown>;
    const ici = typeof o.ligne === 'number' ? o.ligne : ligne;
    const realiste = o.type === 'scene' ? (o.realiste as { etalonnage?: { fichier: string } } | undefined) : undefined;
    if (realiste?.etalonnage && !tables.has(realiste.etalonnage.fichier)) tables.set(realiste.etalonnage.fichier, ici);
    for (const valeur of Object.values(o)) if (valeur && typeof valeur === 'object') voir(valeur, ici);
  };
  for (const e of [...application.ecrans, ...application.composants]) voir(e.vue, 0);
  for (const [fichier, ligne] of tables) {
    const octets = lire(fichier);
    if (octets === undefined) {
      erreurs.push({ message: `la table d’étalonnage « ${fichier} » est introuvable (elle est cherchée à côté du programme).`, ligne });
      continue;
    }
    try {
      const hlut = convertirEtalonnage(new TextDecoder().decode(octets), fichier);
      medias.set(fichier, { octets: hlut.byteLength, genre: 'etalonnage', contenu: Buffer.from(hlut).toString('base64') });
    } catch (e) {
      erreurs.push({ message: (e as Error).message, ligne });
    }
  }
  return { erreurs, medias };
}
