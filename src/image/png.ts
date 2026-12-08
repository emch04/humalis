/**
 * Les images PNG lues et écrites à la main (le compilateur n'a aucune dépendance) : le décodeur (8 et 16 bits, gris,
 * RVB, palette, avec ou sans alpha, non entrelacé), un encodeur RGBA 8 bits, et le redimensionnement des icônes (moyenne
 * pondérée par la surface pour réduire, bilinéaire pour agrandir, en alpha prémultiplié : les bords transparents ne
 * noircissent pas). Partagé par l'icône de Windows et les icônes des jeux exportés par Godot.
 */
import { crc32, deflateSync, inflateSync } from 'node:zlib';

/** Le plus grand côté lu (une icône n'a pas besoin de plus ; une image plus grande est refusée plutôt que décodée). */
const DIMENSION_MAX = 8192;

/** Une image en RGBA 8 bits, ligne après ligne. */
export interface ImageRgba {
  largeur: number;
  hauteur: number;
  rgba: Uint8Array;
}

export interface EnTetePng {
  largeur: number;
  hauteur: number;
  profondeur: number;
  couleur: number;
  entrelace: number;
  palette?: Buffer;
  transparence?: Buffer;
  donnees: Buffer[];
}

/** Les morceaux d’un PNG (en-tête, palette, transparence, données) ; undefined s’il est mal formé. */
export function lireMorceauxPng(octets: Buffer): EnTetePng | undefined {
  if (octets.length < 33 || octets.readUInt32BE(0) !== 0x89504e47 || octets.readUInt32BE(4) !== 0x0d0a1a0a) return undefined;
  let largeur = 0, hauteur = 0, profondeur = 0, couleur = 0, entrelace = 0;
  let ihdrVu = false, iendVu = false;
  let palette: Buffer | undefined, transparence: Buffer | undefined;
  const donnees: Buffer[] = [];
  for (let i = 8; i < octets.length;) {
    if (i + 12 > octets.length) return undefined;
    const longueur = octets.readUInt32BE(i);
    if (longueur > octets.length - i - 12) return undefined;
    const type = octets.toString('latin1', i + 4, i + 8);
    const contenu = octets.subarray(i + 8, i + 8 + longueur);
    if (type === 'IHDR') {
      if (ihdrVu || longueur < 13 || contenu[10] !== 0 || contenu[11] !== 0) return undefined;
      largeur = contenu.readUInt32BE(0);
      hauteur = contenu.readUInt32BE(4);
      profondeur = contenu[8]!;
      couleur = contenu[9]!;
      entrelace = contenu[12]!;
      ihdrVu = true;
    } else if (type === 'PLTE') palette = contenu;
    else if (type === 'tRNS') transparence = contenu;
    else if (type === 'IDAT') donnees.push(contenu);
    else if (type === 'IEND') { iendVu = true; break; }
    i += 12 + longueur;
  }
  if (!ihdrVu || !iendVu || donnees.length === 0) return undefined;
  return { largeur, hauteur, profondeur, couleur, entrelace, ...(palette ? { palette } : {}), ...(transparence ? { transparence } : {}), donnees };
}

/** Un PNG lu en RGBA 8 bits : non entrelacé, 8 ou 16 bits par composante, gris, RVB, palette (8 bits), avec ou sans alpha. */
export function decoderPngRgba(octets: Buffer): ImageRgba | undefined {
  const png = lireMorceauxPng(octets);
  if (!png) return undefined;
  const { largeur, hauteur, profondeur, couleur, entrelace, palette, transparence, donnees } = png;
  const composantes = ({ 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 } as Record<number, number>)[couleur];
  if (!composantes || entrelace !== 0 || largeur === 0 || hauteur === 0 || largeur > DIMENSION_MAX || hauteur > DIMENSION_MAX) return undefined;
  if (!(profondeur === 8 || (profondeur === 16 && couleur !== 3))) return undefined;
  if (couleur === 3 && (!palette || palette.length < 3 || palette.length % 3 !== 0)) return undefined;
  const pas = composantes * (profondeur / 8);
  const ligne = largeur * pas;
  const attendu = hauteur * (ligne + 1);
  let brut: Buffer;
  try { brut = inflateSync(Buffer.concat(donnees), { maxOutputLength: attendu }); } catch { return undefined; }
  if (brut.length !== attendu) return undefined;
  const lignes = new Uint8Array(hauteur * ligne);
  for (let y = 0; y < hauteur; y++) {
    const filtre = brut[y * (ligne + 1)]!;
    const source = y * (ligne + 1) + 1;
    const cible = y * ligne;
    for (let x = 0; x < ligne; x++) {
      const a = x >= pas ? lignes[cible + x - pas]! : 0;
      const b = y > 0 ? lignes[cible - ligne + x]! : 0;
      const c = x >= pas && y > 0 ? lignes[cible - ligne + x - pas]! : 0;
      const v = brut[source + x]!;
      let r: number;
      if (filtre === 0) r = v;
      else if (filtre === 1) r = v + a;
      else if (filtre === 2) r = v + b;
      else if (filtre === 3) r = v + ((a + b) >> 1);
      else if (filtre === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); r = v + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c); }
      else return undefined;
      lignes[cible + x] = r & 0xff;
    }
  }
  const rgba = new Uint8Array(largeur * hauteur * 4);
  const octet = (i: number) => lignes[i * (profondeur / 8)]!; // le poids fort d'une composante de 16 bits
  for (let p = 0; p < largeur * hauteur; p++) {
    const base = p * composantes;
    let r: number, v: number, b: number, alpha = 255;
    if (couleur === 3) {
      const indice = lignes[p]!;
      r = palette![indice * 3] ?? 0; v = palette![indice * 3 + 1] ?? 0; b = palette![indice * 3 + 2] ?? 0;
      alpha = transparence && indice < transparence.length ? transparence[indice]! : 255;
    } else if (couleur === 0 || couleur === 4) {
      r = v = b = octet(base);
      if (couleur === 4) alpha = octet(base + 1);
    } else {
      r = octet(base); v = octet(base + 1); b = octet(base + 2);
      if (couleur === 6) alpha = octet(base + 3);
    }
    rgba.set([r, v, b, alpha], p * 4);
  }
  return { largeur, hauteur, rgba };
}


/**
 * Une image RGBA 8 bits encodée en PNG (sans filtre, compressée au plus fort). `sansAlpha` : en RVB, sans canal alpha
 * (l'icône de l'App Store, qui refuse même un alpha tout opaque) ; l'alpha de l'image est alors ignoré.
 */
export function encoderPngRgba(image: ImageRgba, sansAlpha = false): Buffer {
  const { largeur, hauteur, rgba } = image;
  const composantes = sansAlpha ? 3 : 4;
  const pas = largeur * composantes;
  const lignes = Buffer.alloc(hauteur * (pas + 1));
  for (let y = 0; y < hauteur; y++) {
    if (!sansAlpha) lignes.set(rgba.subarray(y * pas, (y + 1) * pas), y * (pas + 1) + 1);
    else for (let x = 0; x < largeur; x++) lignes.set(rgba.subarray((y * largeur + x) * 4, (y * largeur + x) * 4 + 3), y * (pas + 1) + 1 + x * 3);
  }
  const morceau = (type: string, contenu: Buffer) => {
    const bloc = Buffer.alloc(12 + contenu.length);
    bloc.writeUInt32BE(contenu.length, 0);
    bloc.write(type, 4, 'latin1');
    contenu.copy(bloc, 8);
    bloc.writeUInt32BE(crc32(bloc.subarray(4, 8 + contenu.length)) >>> 0, 8 + contenu.length);
    return bloc;
  };
  const entete = Buffer.alloc(13);
  entete.writeUInt32BE(largeur, 0);
  entete.writeUInt32BE(hauteur, 4);
  entete[8] = 8; // 8 bits par composante
  entete[9] = sansAlpha ? 2 : 6; // RVB ou RGBA
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), morceau('IHDR', entete), morceau('IDAT', deflateSync(lignes, { level: 9 })), morceau('IEND', Buffer.alloc(0))]);
}

/** Un axe redimensionné : chaque point de la sortie, ses points d'entrée et leurs poids (la somme des poids vaut 1). */
function poids(entree: number, sortie: number): { debut: number; poids: number[] }[] {
  const resultat: { debut: number; poids: number[] }[] = [];
  const echelle = entree / sortie;
  for (let i = 0; i < sortie; i++) {
    if (sortie <= entree) {
      // Réduction : la moyenne des points d'entrée couverts, chacun pour la part de sa surface.
      const a = i * echelle;
      const b = (i + 1) * echelle;
      const debut = Math.floor(a);
      const p: number[] = [];
      for (let j = debut; j < Math.min(entree, Math.ceil(b)); j++) p.push((Math.min(b, j + 1) - Math.max(a, j)) / echelle);
      resultat.push({ debut, poids: p });
    } else {
      // Agrandissement : bilinéaire, entre les deux points d'entrée les plus proches du centre.
      const x = Math.min(entree - 1, Math.max(0, (i + 0.5) * echelle - 0.5));
      const j = Math.min(entree - 2, Math.floor(x));
      if (entree === 1) resultat.push({ debut: 0, poids: [1] });
      else resultat.push({ debut: j, poids: [1 - (x - j), x - j] });
    }
  }
  return resultat;
}

/** L'image à une autre taille, en alpha prémultiplié (un bord transparent ne déteint pas sur ses voisins). */
export function redimensionner(image: ImageRgba, largeur: number, hauteur: number): ImageRgba {
  const { largeur: l0, hauteur: h0, rgba } = image;
  const source = new Float64Array(l0 * h0 * 4);
  for (let p = 0; p < l0 * h0; p++) {
    const a = rgba[p * 4 + 3]!;
    source[p * 4] = rgba[p * 4]! * a;
    source[p * 4 + 1] = rgba[p * 4 + 1]! * a;
    source[p * 4 + 2] = rgba[p * 4 + 2]! * a;
    source[p * 4 + 3] = a;
  }
  // Les lignes d'abord (l0 → largeur), puis les colonnes (h0 → hauteur).
  const px = poids(l0, largeur);
  const milieu = new Float64Array(largeur * h0 * 4);
  for (let y = 0; y < h0; y++) {
    for (let x = 0; x < largeur; x++) {
      const { debut, poids: p } = px[x]!;
      for (let k = 0; k < p.length; k++) for (let c = 0; c < 4; c++) milieu[(y * largeur + x) * 4 + c] += source[(y * l0 + debut + k) * 4 + c]! * p[k]!;
    }
  }
  const py = poids(h0, hauteur);
  const sortie = new Uint8Array(largeur * hauteur * 4);
  for (let y = 0; y < hauteur; y++) {
    const { debut, poids: p } = py[y]!;
    for (let x = 0; x < largeur; x++) {
      const v = [0, 0, 0, 0];
      for (let k = 0; k < p.length; k++) for (let c = 0; c < 4; c++) v[c] += milieu[((debut + k) * largeur + x) * 4 + c]! * p[k]!;
      const a = v[3]!;
      const o = (y * largeur + x) * 4;
      if (a > 1e-9) for (let c = 0; c < 3; c++) sortie[o + c] = Math.max(0, Math.min(255, Math.round(v[c]! / a)));
      sortie[o + 3] = Math.max(0, Math.min(255, Math.round(a)));
    }
  }
  return { largeur, hauteur, rgba: sortie };
}

/** Une image d'une seule couleur (transparente sans couleur). */
export function toile(largeur: number, hauteur: number, couleur: [number, number, number, number] = [0, 0, 0, 0]): ImageRgba {
  const rgba = new Uint8Array(largeur * hauteur * 4);
  for (let p = 0; p < largeur * hauteur; p++) rgba.set(couleur, p * 4);
  return { largeur, hauteur, rgba };
}

/** `dessus` posé sur `dessous` à la place (x, y), par son alpha (le mélange « par-dessus » de Porter et Duff). */
export function poser(dessous: ImageRgba, dessus: ImageRgba, x0: number, y0: number): void {
  for (let y = 0; y < dessus.hauteur; y++) {
    const yd = y + y0;
    if (yd < 0 || yd >= dessous.hauteur) continue;
    for (let x = 0; x < dessus.largeur; x++) {
      const xd = x + x0;
      if (xd < 0 || xd >= dessous.largeur) continue;
      const s = (y * dessus.largeur + x) * 4;
      const d = (yd * dessous.largeur + xd) * 4;
      const as = dessus.rgba[s + 3]! / 255;
      const ad = dessous.rgba[d + 3]! / 255;
      const a = as + ad * (1 - as);
      for (let c = 0; c < 3; c++) dessous.rgba[d + c] = a > 0 ? Math.round((dessus.rgba[s + c]! * as + dessous.rgba[d + c]! * ad * (1 - as)) / a) : 0;
      dessous.rgba[d + 3] = Math.round(a * 255);
    }
  }
}
