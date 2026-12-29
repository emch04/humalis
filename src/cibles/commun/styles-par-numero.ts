import { deflateRawSync } from 'node:zlib';
import type { CssExact } from './css-exact.js';

/**
 * Les styles des pages dessinées, lus par leur numéro. Une constante par style coûte plusieurs centaines d'octets de programme
 * en Swift (dans chacun des deux processeurs d'une application Mac), et se lit au démarrage en C#, avec toutes les autres. Au-delà d'un seuil, leurs textes
 * vont dans un fichier compressé, par blocs, et « StylesDessines.s12 » devient « StylesDessines.s(12) ». Une petite application garde
 * ses constantes, plus faciles à lire et à reprendre à la main.
 */
export const SEUIL_DES_STYLES = 400;
export const FICHIER_DES_STYLES = 'styles-dessines.bin';
const PAR_BLOC = 256;

/**
 * Le fichier : cinq nombres (styles, choix, jeux, textes par bloc, blocs), la fin de chaque bloc, puis les blocs, compressés chacun.
 * Un choix s'écrit « 0,3:12,7|0:4 » : à partir de quelle plage de largeur vaut chaque style, en clair, puis en sombre. Un jeu s'écrit
 * « 12,-8 » : le style de chaque variante d'un composant ; un nombre négatif est un choix (-1 est le choix 0).
 */
export function fichierDesStyles(css: Pick<CssExact, 'table' | 'choixNommes'>, jeux: string[][] = []): string {
  const table = css.table, choix = css.choixNommes;
  table.forEach(({ nom }, i) => { if (nom !== `s${i}`) throw new Error(`Le style ${nom} n'est pas à sa place.`); });
  choix.forEach(({ nom }, i) => { if (nom !== `v${i}`) throw new Error(`Le choix ${nom} n'est pas à sa place.`); });
  const numero = (nom: string): string => {
    const lu = /^s(\d+)$/.exec(nom);
    if (!lu) throw new Error(`Un choix nomme « ${nom} », qui n'est pas un style.`);
    return lu[1]!;
  };
  const textes = [...table.map(({ json }) => json), ...choix.map(({ themes }) => themes.map((t) => `${t.debuts.join(',')}:${t.styles.map(numero).join(',')}`).join('|')),
    ...jeux.map((refs) => refs.map((ref) => (ref.startsWith('v') ? -Number(ref.slice(1)) - 1 : Number(ref.slice(1)))).join(','))];
  const blocs: Uint8Array[] = [];
  for (let i = 0; i < textes.length; i += PAR_BLOC) blocs.push(deflateRawSync(textes.slice(i, i + PAR_BLOC).join('\n'), { level: 9 }));
  const entete = new DataView(new ArrayBuffer(20 + blocs.length * 4));
  [table.length, choix.length, jeux.length, PAR_BLOC, blocs.length].forEach((n, i) => entete.setUint32(i * 4, n, true));
  let fin = 0;
  blocs.forEach((b, i) => { fin += b.length; entete.setUint32(20 + i * 4, fin, true); });
  return Buffer.concat([new Uint8Array(entete.buffer), ...blocs]).toString('base64');
}

/** « StylesDessines.s12 » et « .v7 » lus par leur numéro. */
export const parNumero = (code: string): string => code.replace(/\bStylesDessines\.([sv])(\d+)\b/g, 'StylesDessines.$1($2)');
