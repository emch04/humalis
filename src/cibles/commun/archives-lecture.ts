/**
 * Lecteur ZIP commun au programme, au serveur produit et à la machine. Les générateurs demandent
 * des plages d'octets, ce qui permet de brancher une lecture synchrone ou asynchrone sans charger le ZIP.
 */
export type PlageZip = [debut: number, longueur: number];
export type EntreeArchiveZip = {
  nom: string;
  nomBrut: string;
  drapeaux: number;
  methode: number;
  crc: number;
  compresse: number;
  taille: number;
  position: number;
  dossier: boolean;
  date: string;
};
export type RepertoireZip = { entrees: EntreeArchiveZip[]; debut: number };
type LimitesZip = { entrees: number; repertoire: number; parEntree: number; total: number };
type VueZip = (octets: Uint8Array) => DataView;
type RefusZip = (nom: string, raison: string) => never;
type ValeurZip64 = (vue: DataView, position: number, nom: string) => number;
type NomZip = (nom: string) => string;
type DecoderNomZip = (octets: Uint8Array, drapeaux: number) => string;
type LireRepertoireZip = (taille: number, limites: LimitesZip) => Generator<PlageZip, RepertoireZip, Uint8Array>;
type LireDonneesZip = (entree: EntreeArchiveZip, fin: number) => Generator<PlageZip, Uint8Array, Uint8Array>;
type DebutDesDonneesZip = (entete: Uint8Array, position: number) => number;
type VerifierDonneesZip = (entree: EntreeArchiveZip, octets: Uint8Array) => Uint8Array;

const MAX_RAPPORT_ZIP = 200;
export const MAX_ENTREE_ZIP = 50 * 1024 * 1024;
export const LIMITES_ZIP = { entrees: 100_000, repertoire: 64 * 1024 * 1024, parEntree: MAX_ENTREE_ZIP, total: 8 * 1024 ** 3 };

const vueZip: VueZip = (octets) => new DataView(octets.buffer, octets.byteOffset, octets.byteLength);
export const refusZip: RefusZip = (nom, raison) => {
  throw new Error(nom ? `entrée « ${nom} » : ${raison}` : raison);
};
const valeurZip64: ValeurZip64 = (vue, position, nom) => {
  const valeur = Number(vue.getBigUint64(position, true));
  if (!Number.isSafeInteger(valeur)) refusZip(nom, 'valeur ZIP64 trop grande');
  return valeur;
};

const decoderNomZip: DecoderNomZip = (octets, drapeaux) => {
  // Le drapeau 11 désigne UTF-8. Les anciens ZIP peuvent employer la page de codes DOS 437.
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(octets);
  } catch {
    const ancien = new TextDecoder('utf-8', { ignoreBOM: true }).decode(octets);
    if ((drapeaux & 0x800) !== 0) refusZip(ancien, 'nom UTF-8 illisible');
    const page437 = 'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■ ';
    return Array.from(octets, (octet) => octet < 128 ? String.fromCharCode(octet) : page437[octet - 128]).join('');
  }
};

/** Un nom portable, sans racine, lecteur, flux de fichier ni remontée de dossier. */
export const nomZip: NomZip = (nom) => {
  const normalise = nom.replaceAll('\\', '/');
  if (normalise.startsWith('/') || /[:\x00-\x1f]/.test(normalise) || /(?:^|\/)\.\.(?:\/|$)/.test(normalise)) {
    refusZip(nom, 'chemin interdit dans une archive');
  }
  // Un chemin sans dossier vide ni « . » (le cas ordinaire) est gardé tel quel : il n'est pas découpé en ses dossiers
  // (une archive aux chemins de milliers de dossiers gelait le serveur pendant ce découpage).
  const sansFin = normalise.endsWith('/') ? normalise.slice(0, -1) : normalise;
  if (!/(?:^|\/)\.?(?:\/|$)/.test(sansFin)) return normalise;
  const parties = normalise.split('/');
  const chemin = parties.filter((partie) => partie !== '' && partie !== '.').join('/');
  if (!chemin && !normalise.endsWith('/')) refusZip(nom, 'chemin vide dans une archive');
  return chemin && normalise.endsWith('/') ? chemin + '/' : chemin;
};

export const lireRepertoireZip: LireRepertoireZip = function* (taille, limites) {
  if (!Number.isSafeInteger(taille) || taille < 22) refusZip('', 'archive ZIP incomplète');
  const longueurQueue = Math.min(taille, 22 + 0xffff);
  const positionQueue = taille - longueurQueue;
  const queue = yield [positionQueue, longueurQueue];
  const q = vueZip(queue);
  let fin = -1;
  for (let i = queue.length - 22; i >= 0; i--) {
    if (q.getUint32(i, true) === 0x06054b50 && i + 22 + q.getUint16(i + 20, true) === queue.length) {
      fin = i;
      break;
    }
  }
  if (fin < 0) refusZip('', 'fin du répertoire ZIP introuvable');
  if (q.getUint16(fin + 4, true) !== 0 || q.getUint16(fin + 6, true) !== 0) refusZip('', 'archive ZIP répartie sur plusieurs fichiers');
  const nombreSurCeDisque = q.getUint16(fin + 8, true);
  let nombre = q.getUint16(fin + 10, true);
  if (nombreSurCeDisque !== nombre) refusZip('', 'nombre d’entrées ZIP incohérent');
  let longueur = q.getUint32(fin + 12, true);
  let debut = q.getUint32(fin + 16, true);
  let borne = positionQueue + fin;
  // Le commentaire peut remplir toute la queue. Dans ce cas, le localisateur la précède.
  // Le nombre 65 535 est aussi la valeur exacte possible d'un ZIP classique.
  const bornes64 = longueur === 0xffffffff || debut === 0xffffffff;
  const loc = (bornes64 || nombre === 0xffff) && borne >= 20
    ? vueZip(yield [borne - 20, 20]) : undefined;
  if (loc?.getUint32(0, true) === 0x07064b50) {
    if (loc.getUint32(4, true) !== 0 || loc.getUint32(16, true) !== 1) refusZip('', 'archive ZIP64 répartie sur plusieurs fichiers');
    const position64 = valeurZip64(loc, 8, '');
    if (position64 > borne - 20 - 56) refusZip('', 'fin ZIP64 hors de l’archive');
    const fin64 = vueZip(yield [position64, 56]);
    if (fin64.getUint32(0, true) !== 0x06064b50 || valeurZip64(fin64, 4, '') !== borne - 20 - position64 - 12) {
      refusZip('', 'fin ZIP64 incohérente');
    }
    const nombre64 = valeurZip64(fin64, 32, '');
    if (fin64.getUint32(16, true) !== 0 || fin64.getUint32(20, true) !== 0 || valeurZip64(fin64, 24, '') !== nombre64) {
      refusZip('', 'nombre d’entrées ZIP64 incohérent ou archive répartie sur plusieurs fichiers');
    }
    const longueur64 = valeurZip64(fin64, 40, '');
    const debut64 = valeurZip64(fin64, 48, '');
    if ((nombre !== 0xffff && nombre !== nombre64) ||
      (longueur !== 0xffffffff && longueur !== longueur64) ||
      (debut !== 0xffffffff && debut !== debut64)) refusZip('', 'répertoire ZIP64 incohérent');
    nombre = nombre64;
    longueur = longueur64;
    debut = debut64;
    borne = position64;
  } else if (bornes64) refusZip('', 'localisateur ZIP64 absent');
  if (nombre > limites.entrees) refusZip('', `trop d’entrées dans l’archive ZIP (maximum : ${limites.entrees})`);
  if (longueur > limites.repertoire) refusZip('', 'répertoire ZIP trop grand');
  if (longueur < 46 * nombre || debut > borne || longueur > borne - debut) refusZip('', 'répertoire ZIP hors de l’archive');
  const entrees: EntreeArchiveZip[] = [];
  const repertoire = longueur ? yield [debut, longueur] : new Uint8Array();
  const r = vueZip(repertoire);
  let position = 0;
  let total = 0;
  const noms = new Set<string>();
  for (let i = 0; i < nombre; i++) {
    if (position + 46 > repertoire.length || r.getUint32(position, true) !== 0x02014b50) refusZip('', 'entrée du répertoire ZIP incomplète');
    const debutNom = position + 46;
    const finNom = debutNom + r.getUint16(position + 28, true);
    const finExtra = finNom + r.getUint16(position + 30, true);
    const suite = finExtra + r.getUint16(position + 32, true);
    if (finNom > repertoire.length) refusZip('', 'nom d’une entrée ZIP incomplet');
    const drapeaux = r.getUint16(position + 8, true);
    const nomBrut = decoderNomZip(repertoire.subarray(debutNom, finNom), drapeaux);
    if (suite > repertoire.length) refusZip(nomBrut, 'entrée du répertoire ZIP incomplète');
    const nom = nomZip(nomBrut);
    if ((drapeaux & 0x2041) !== 0) refusZip(nomBrut, 'entrée chiffrée, ce ZIP ne peut pas être lu');
    const attributs = r.getUint32(position + 38, true);
    const mode = (attributs >>> 16) & 0o170000;
    const dossier = nom.endsWith('/') || (attributs & 0x10) !== 0 || mode === 0o040000;
    const methode = r.getUint16(position + 10, true);
    const crc = r.getUint32(position + 16, true);
    let compresse = r.getUint32(position + 20, true);
    let tailleEntree = r.getUint32(position + 24, true);
    let positionLocale = r.getUint32(position + 42, true);
    let disque = r.getUint16(position + 34, true);
    if (compresse === 0xffffffff || tailleEntree === 0xffffffff || positionLocale === 0xffffffff || disque === 0xffff) {
      let extra = finNom;
      while (extra + 4 <= finExtra && r.getUint16(extra, true) !== 1) extra += 4 + r.getUint16(extra + 2, true);
      if (extra + 4 > finExtra) refusZip(nomBrut, 'champ ZIP64 absent');
      const limite = extra + 4 + r.getUint16(extra + 2, true);
      if (limite > finExtra) refusZip(nomBrut, 'champ ZIP64 tronqué');
      let champ = extra + 4;
      const suivant = () => {
        if (champ + 8 > limite) refusZip(nomBrut, 'champ ZIP64 tronqué');
        const valeur = valeurZip64(r, champ, nomBrut);
        champ += 8;
        return valeur;
      };
      if (tailleEntree === 0xffffffff) tailleEntree = suivant();
      if (compresse === 0xffffffff) compresse = suivant();
      if (positionLocale === 0xffffffff) positionLocale = suivant();
      if (disque === 0xffff) {
        if (champ + 4 > limite) refusZip(nomBrut, 'champ ZIP64 tronqué');
        disque = r.getUint32(champ, true);
      }
    }
    const dateDos = r.getUint16(position + 14, true);
    const heureDos = r.getUint16(position + 12, true);
    position = suite;
    if (disque !== 0) refusZip(nomBrut, 'entrée située dans un autre fichier ZIP');
    if (mode === 0o120000 || !nom) continue;
    if (methode !== 0 && methode !== 8) refusZip(nomBrut, 'méthode de compression ZIP inconnue');
    if (tailleEntree > limites.parEntree || total + tailleEntree > limites.total) refusZip(nomBrut, 'taille décompressée trop grande');
    if (compresse > limites.parEntree + 64 * 1024) refusZip(nomBrut, 'taille compressée trop grande');
    if (methode === 0 && compresse !== tailleEntree) refusZip(nomBrut, 'taille stockée incohérente');
    if (methode === 8 && (compresse === 0 || tailleEntree > MAX_RAPPORT_ZIP * compresse)) refusZip(nomBrut, 'rapport de compression trop grand');
    if (dossier && tailleEntree !== 0) refusZip(nomBrut, 'taille de dossier incohérente');
    if (positionLocale > debut - 30 || compresse > debut - 30 - positionLocale) refusZip(nomBrut, 'entrée hors de l’archive');
    const cle = nom.replace(/\/$/, '');
    if (noms.has(cle)) refusZip(nomBrut, 'nom d’entrée en double');
    noms.add(cle);
    total += tailleEntree;
    const date = new Date(Date.UTC(
      1980 + (dateDos >>> 9), Math.max(0, ((dateDos >>> 5) & 15) - 1), Math.max(1, dateDos & 31),
      heureDos >>> 11, (heureDos >>> 5) & 63, (heureDos & 31) * 2,
    )).toISOString();
    entrees.push({ nom, nomBrut, taille: tailleEntree, compresse, methode, drapeaux, crc, position: positionLocale, dossier, date });
  }
  // Une signature facultative du répertoire central peut suivre la dernière fiche.
  if (position !== repertoire.length && (
    position + 6 > repertoire.length || r.getUint32(position, true) !== 0x05054b50 ||
    position + 6 + r.getUint16(position + 4, true) !== repertoire.length
  )) refusZip('', 'taille du répertoire ZIP incohérente');
  return { debut, entrees };
};

export const debutDesDonneesZip: DebutDesDonneesZip = (entete, position) => {
  if (entete.length < 30) return -1;
  const vue = vueZip(entete);
  if (vue.getUint32(0, true) !== 0x04034b50) return -1;
  return position + 30 + vue.getUint16(26, true) + vue.getUint16(28, true);
};

export const lireDonneesZip: LireDonneesZip = function* (entree, fin) {
  const local = yield [entree.position, 30];
  const debut = debutDesDonneesZip(local, entree.position);
  if (debut < 0) refusZip(entree.nom, 'en-tête ZIP local absent');
  if (debut > fin || entree.compresse > fin - debut) refusZip(entree.nom, 'données locales hors de l’archive');
  const vue = vueZip(local);
  const drapeaux = vue.getUint16(6, true);
  if ((drapeaux & 0x2041) !== 0) refusZip(entree.nom, 'entrée chiffrée, ce ZIP ne peut pas être lu');
  if (drapeaux !== entree.drapeaux || vue.getUint16(8, true) !== entree.methode) {
    refusZip(entree.nom, 'drapeaux ou méthode de compression de l’en-tête local incohérents');
  }
  const longueurNom = vue.getUint16(26, true);
  const nomLocal = yield [entree.position + 30, longueurNom];
  if (decoderNomZip(nomLocal, entree.drapeaux) !== entree.nomBrut) refusZip(entree.nom, 'nom local incohérent');
  // Le bit 3 reporte les tailles et le CRC dans le descripteur qui suit les données.
  if ((entree.drapeaux & 8) === 0) {
    if (vue.getUint32(14, true) !== entree.crc) refusZip(entree.nom, 'contrôle CRC local incohérent');
    let compresse = vue.getUint32(18, true);
    let taille = vue.getUint32(22, true);
    if (compresse === 0xffffffff || taille === 0xffffffff) {
      const extra = yield [entree.position + 30 + longueurNom, vue.getUint16(28, true)];
      const champs = vueZip(extra);
      let position = 0;
      while (position + 4 <= extra.length && champs.getUint16(position, true) !== 1) position += 4 + champs.getUint16(position + 2, true);
      if (position + 4 > extra.length) refusZip(entree.nom, 'champ ZIP64 local absent');
      const limite = position + 4 + champs.getUint16(position + 2, true);
      const longueur = ((taille === 0xffffffff ? 1 : 0) + (compresse === 0xffffffff ? 1 : 0)) * 8;
      if (limite > extra.length || limite < position + 4 + longueur) refusZip(entree.nom, 'champ ZIP64 local incomplet');
      position += 4;
      if (taille === 0xffffffff) {
        taille = valeurZip64(champs, position, entree.nom);
        position += 8;
      }
      if (compresse === 0xffffffff) compresse = valeurZip64(champs, position, entree.nom);
    }
    if (compresse !== entree.compresse || taille !== entree.taille) refusZip(entree.nom, 'tailles de l’en-tête local incohérentes');
  }
  if (entree.compresse === 0) return new Uint8Array();
  return yield [debut, entree.compresse];
};

export const verifierDonneesZip: VerifierDonneesZip = (entree, octets) => {
  if (octets.length !== entree.taille) refusZip(entree.nom, 'taille décompressée réelle incohérente');
  // CRC-32 IEEE, également disponible dans le navigateur où tourne la machine.
  const table = new Uint32Array(256);
  for (let i = 0; i < table.length; i++) {
    let valeur = i;
    for (let bit = 0; bit < 8; bit++) valeur = (valeur >>> 1) ^ ((valeur & 1) ? 0xedb88320 : 0);
    table[i] = valeur;
  }
  let crc = 0xffffffff;
  for (const octet of octets) crc = (crc >>> 8) ^ table[(crc ^ octet) & 255]!;
  if (((crc ^ 0xffffffff) >>> 0) !== entree.crc) refusZip(entree.nom, 'contrôle CRC incorrect');
  return octets;
};

/** Le même lecteur est émis dans les deux cibles, sans import vers les sources du compilateur. */
export function codeLectureZip(typescript: boolean): string {
  const types = typescript ? `
type PlageZip = [debut: number, longueur: number];
type EntreeArchiveZip = { nom: string; nomBrut: string; drapeaux: number; methode: number; crc: number; compresse: number; taille: number; position: number; dossier: boolean; date: string };
type RepertoireZip = { entrees: EntreeArchiveZip[]; debut: number };
type LimitesZip = { entrees: number; repertoire: number; parEntree: number; total: number };
type VueZip = (octets: Uint8Array) => DataView;
type RefusZip = (nom: string, raison: string) => never;
type ValeurZip64 = (vue: DataView, position: number, nom: string) => number;
type NomZip = (nom: string) => string;
type DecoderNomZip = (octets: Uint8Array, drapeaux: number) => string;
type LireRepertoireZip = (taille: number, limites: LimitesZip) => Generator<PlageZip, RepertoireZip, Uint8Array>;
type LireDonneesZip = (entree: EntreeArchiveZip, fin: number) => Generator<PlageZip, Uint8Array, Uint8Array>;
type DebutDesDonneesZip = (entete: Uint8Array, position: number) => number;
type VerifierDonneesZip = (entree: EntreeArchiveZip, octets: Uint8Array) => Uint8Array;
` : '';
  return types + `
const MAX_RAPPORT_ZIP = ${MAX_RAPPORT_ZIP};
const MAX_ENTREE_ZIP = ${MAX_ENTREE_ZIP};
${typescript ? '' : `const LIMITES_ZIP = ${JSON.stringify(LIMITES_ZIP)};`}
` + [
    ['vueZip', 'VueZip', vueZip],
    ['refusZip', 'RefusZip', refusZip],
    ['valeurZip64', 'ValeurZip64', valeurZip64],
    ['decoderNomZip', 'DecoderNomZip', decoderNomZip],
    ['nomZip', 'NomZip', nomZip],
    ['lireRepertoireZip', 'LireRepertoireZip', lireRepertoireZip],
    ['debutDesDonneesZip', 'DebutDesDonneesZip', debutDesDonneesZip],
    ['lireDonneesZip', 'LireDonneesZip', lireDonneesZip],
    ['verifierDonneesZip', 'VerifierDonneesZip', verifierDonneesZip],
  ].map(([nom, type, corps]) => `const ${nom}${typescript ? ': ' + type : ''} = ${texteDeFonction(corps as (...a: never[]) => unknown, typescript)};\n`).join('');
}

/**
 * Le texte d'une fonction du compilateur, recopié dans le code produit. Quand le compilateur tourne par tsx (esbuild),
 * ce texte appelle « __name » pour garder les noms : une enveloppe le fournit alors, sans effet. Compilé par tsc, le
 * texte est rendu tel quel.
 */
export function texteDeFonction(fonction: (...a: never[]) => unknown, typescript = false): string {
  const texte = fonction.toString();
  if (!texte.includes('__name(')) return texte;
  return typescript ? `(() => { const __name = <T,>(f: T, _nom?: string): T => f; return ${texte}; })()` : `(() => { const __name = (f) => f; return ${texte}; })()`;
}
