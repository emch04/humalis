/**
 * Les valeurs des pages, sur le serveur : le texte (« minuscules de », « sans balises de », « simplifie de »,
 * « coupe a … caracteres »), les tables, les horodatages, la valeur de secours, les listes reçues d'une API.
 * Le serveur produit et la machine exécutent les mêmes fonctions : chacune se suffit à elle-même, pour être
 * recopiée telle quelle dans le projet produit (codeValeursServeur).
 */
import { generalisteTs } from '../web/generaliste.js';

type Lignes = [string | number, string | number | boolean][];

/** Un texte : une liste se lit « a, b, c », une valeur absente est vide. */
export const texteHumalis = (valeur: unknown): string =>
  valeur === null || valeur === undefined ? '' : Array.isArray(valeur) ? valeur.map((v) => (v === null || v === undefined ? '' : String(v))).filter(Boolean).join(', ') : String(valeur);

export const operationTexteHumalis = (operation: string, valeur: unknown): unknown => {
  const texte = valeur === null || valeur === undefined ? '' : Array.isArray(valeur) ? valeur.map((v) => (v === null || v === undefined ? '' : String(v))).filter(Boolean).join(', ') : String(valeur);
  if (operation === 'majuscules') return texte.toLocaleUpperCase('fr');
  if (operation === 'minuscules') return texte.toLocaleLowerCase('fr');
  if (operation === 'longueur') return Array.isArray(valeur) ? valeur.length : [...texte].length;
  if (operation === 'initiales') return texte.split(/\s+/).filter(Boolean).map((mot) => [...mot][0].toLocaleUpperCase('fr')).join('');
  if (operation === 'sansBalises') {
    const entites = new Map([['amp', '&'], ['lt', '<'], ['gt', '>'], ['quot', '"'], ['apos', "'"], ['nbsp', ' '], ['#39', "'"]]);
    return texte
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<\/(p|div|li|h[1-6])>/gi, ' ')
      .replace(/<[^>]*>/g, '')
      .replace(/&(amp|lt|gt|quot|apos|nbsp|#39);/g, (_, nom) => entites.get(String(nom)) ?? '')
      .replace(/\s+/g, ' ')
      .trim();
  }
  // « simplifie de » : pour comparer deux titres, seules les lettres et les chiffres restent, en minuscules, sans accents.
  if (operation === 'simplifie') return texte.normalize('NFKD').replace(/\p{M}/gu, '').toLocaleLowerCase('fr').replace(/[^\p{L}\p{N}]+/gu, '');
  return texte;
};

export const remplacerHumalis = (cherche: unknown, par: unknown, dans: unknown): string => {
  const morceau = cherche === null || cherche === undefined ? '' : String(cherche);
  const texte = dans === null || dans === undefined ? '' : String(dans);
  return morceau === '' ? texte : texte.split(morceau).join(par === null || par === undefined ? '' : String(par));
};

/** « m.volumes sinon 0 » : une valeur absente, nulle ou un texte vide prend la seconde. */
export const secoursHumalis = (valeur: unknown, secours: unknown): unknown =>
  valeur === undefined || valeur === null || valeur === '' ? secours : valeur;

/** « statuts de m.status » : la valeur de la ligne, ou rien ; une liste se traduit élément par élément, sans les inconnus. */
export const tableHumalis = (lignes: Lignes, cle: unknown): unknown => {
  const cles = Array.isArray(cle) ? cle : [cle];
  const lues = cles.map((c) => lignes.find((ligne) => (typeof ligne[0] === 'number' ? c !== '' && c !== null && Number(c) === ligne[0] : String(c ?? '') === ligne[0]))?.[1]);
  return Array.isArray(cle) ? lues.filter((v) => v !== undefined) : lues[0];
};

/** « jour de l'horodatage x » (« 2026-11-28 »), « heure de l'horodatage x » (« 21:30 ») : des secondes Unix, à l'heure du serveur. */
export const horodatageHumalis = (partie: string, valeur: unknown): string | undefined => {
  const nombre = typeof valeur === 'number' ? valeur : typeof valeur === 'string' && valeur.trim() !== '' ? Number(valeur) : NaN;
  if (!Number.isFinite(nombre)) return undefined;
  // Au-delà de l'an 5000 en secondes, la valeur est déjà en millisecondes.
  const date = new Date(Math.abs(nombre) > 95_617_584_000 ? nombre : nombre * 1000);
  if (Number.isNaN(date.getTime())) return undefined;
  const [heures, minutes, mois, jour] = [date.getHours(), date.getMinutes(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, '0'));
  return partie === 'heure' ? `${heures}:${minutes}` : `${date.getFullYear()}-${mois}-${jour}`;
};

/** « resume coupe a 2000 caracteres » : au plus N caractères, « … » compris, sans couper au milieu d'un caractère. */
export const coupeHumalis = (valeur: unknown, longueur: number): string => {
  const texte = valeur === null || valeur === undefined ? '' : String(valeur);
  const lettres = [...texte];
  if (lettres.length <= longueur) return texte;
  return lettres.slice(0, Math.max(0, longueur - 1)).join('').trimEnd() + '…';
};

export const premierHumalis = (liste: unknown): unknown => (Array.isArray(liste) ? liste[0] : undefined);
export const premiersHumalis = (nombre: number, liste: unknown): unknown[] => (Array.isArray(liste) ? liste.slice(0, Math.max(0, nombre)) : []);
export const compteHumalis = (liste: unknown): number => (Array.isArray(liste) ? liste.length : 0);

/** « de 1 a 3 » : les entiers du début à la fin (rien si la fin est plus petite) ; plus de 10 000 tours est refusé. */
export const intervalleHumalis = (debut: unknown, fin: unknown): number[] => {
  const bas = Math.floor(Number(debut));
  const haut = Math.floor(Number(fin));
  if (!Number.isFinite(bas) || !Number.isFinite(haut) || haut < bas) return [];
  if (haut - bas + 1 > 10_000) throw new Error(`« de ${bas} a ${haut} » ferait plus de 10 000 tours : une boucle ne doit pas figer le serveur.`);
  return Array.from({ length: haut - bas + 1 }, (_, i) => bas + i);
};

/** « element 3 de liste » : l'élément à cette position (la première est 1) ; une position hors de la liste est une erreur. */
export const elementHumalis = (position: unknown, liste: unknown): unknown => {
  const elements = Array.isArray(liste) ? liste : [];
  const n = Number(position);
  if (Number.isInteger(n) && n >= 1 && n <= elements.length) return elements[n - 1];
  const taille = elements.length === 0 ? 'la liste est vide' : `la liste a ${elements.length} élément${elements.length > 1 ? 's' : ''}, de la position 1 à ${elements.length}`;
  throw new Error(`« element ${String(position)} de … » : ${Number.isInteger(n) ? taille : 'la position est un nombre entier'}.`);
};

/** « racine de x », « reste de a par b » (le signe suit a), « quotient de a par b » (la division entière, vers zéro). */
export const nombreHumalis = (operation: string, valeur: unknown, diviseur?: unknown): number => {
  const a = Number(valeur);
  if (operation === 'racine') {
    if (a < 0) throw new Error(`« racine de ${a} » : un nombre négatif n'a pas de racine.`);
    return Math.sqrt(a);
  }
  const b = Number(diviseur);
  if (b === 0) throw new Error(`« ${operation} de ${a} par 0 » : on ne divise pas par zéro.`);
  return operation === 'reste' ? a % b : Math.trunc(a / b);
};

/** « resume avant "(Source:" » : le texte avant le repère, sans les espaces de la fin ; tout le texte s'il n'y est pas. */
export const avantHumalis = (valeur: unknown, repere: unknown): string => {
  const texte = valeur === null || valeur === undefined ? '' : String(valeur);
  const marque = repere === null || repere === undefined ? '' : String(repere);
  const place = marque === '' ? -1 : texte.indexOf(marque);
  return place < 0 ? texte : texte.slice(0, place).trimEnd();
};

/** L'égalité du serveur : 42 et "42" sont égaux (une API rend souvent ses identifiants en texte), et listes/dictionnaires/fiches sont comparés par contenu (sans toucher aux octets). */
export const egalHumalis = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (((typeof a === 'number' && typeof b === 'string') || (typeof a === 'string' && typeof b === 'number')) && String(a).trim() !== '' && String(a).trim() === String(b).trim()) return true;
  if (a == null || b == null || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!egalHumalis(a[i], b[i])) return false;
    return true;
  }
  if (ArrayBuffer.isView(a) || ArrayBuffer.isView(b)) return false;
  const pa = Object.getPrototypeOf(a);
  const pb = Object.getPrototypeOf(b);
  if ((pa !== Object.prototype && pa !== null) || (pb !== Object.prototype && pb !== null)) return false;
  const ca = Object.keys(a);
  const cb = Object.keys(b);
  if (ca.length !== cb.length) return false;
  for (const k of ca) if (!Object.prototype.hasOwnProperty.call(b, k) || !egalHumalis(Reflect.get(a, k), Reflect.get(b, k))) return false;
  return true;
};

/**
 * « est superieur a », « est inferieur a »… : -1, 0 ou 1, ou « pas un nombre » quand rien ne se compare (la condition
 * est alors fausse). `dates` : l'un des deux est une date, les deux se lisent comme des instants, quelle que soit leur
 * écriture. Sinon des nombres, ou deux textes dans l'ordre, comme dans une page.
 */
export const ordreHumalis = (a: unknown, b: unknown, dates = false): number => {
  const x = !dates ? Number(a) : typeof a === 'string' ? Date.parse(a) : typeof a === 'number' ? a : NaN;
  const y = !dates ? Number(b) : typeof b === 'string' ? Date.parse(b) : typeof b === 'number' ? b : NaN;
  if (!dates && (Number.isNaN(x) || Number.isNaN(y)) && typeof a === 'string' && typeof b === 'string') return a < b ? -1 : a > b ? 1 : 0;
  return x < y ? -1 : x > y ? 1 : x === y ? 0 : NaN;
};

/** « debut plus 3 jours » : « 2026-10-30 » donne « 2026-11-02 » ; un mois trop court garde son dernier jour. Comme dans une page. Un décalage qui sort du calendrier est refusé : la date ne s'efface pas. */
export const decalerDateHumalis = (valeur: unknown, nombre: unknown, unite: string, Refuser: new (message: string) => Error = Error): string => {
  const ecrit = typeof valeur === 'string' ? valeur : '';
  // Des heures ou des minutes : un moment précis, et non un jour.
  if (unite === 'heures' || unite === 'minutes') {
    const depart = Date.parse(ecrit);
    if (Number.isNaN(depart)) return '';
    const moment = new Date(depart + Number(nombre) * (unite === 'heures' ? 3600000 : 60000));
    if (!(moment.getUTCFullYear() >= 0 && moment.getUTCFullYear() <= 9999)) throw new Refuser('Cette date sort du calendrier : le nombre de ' + unite + ' est trop grand.');
    return moment.toISOString();
  }
  const lue = /^\d{4}-\d{2}-\d{2}/.test(ecrit) ? null : new Date(ecrit);
  const d = lue ? new Date(Date.UTC(lue.getFullYear(), lue.getMonth(), lue.getDate())) : new Date(ecrit.slice(0, 10) + 'T00:00:00Z');
  if (Number.isNaN(d.getTime())) return '';
  const pas = Number(nombre);
  if (unite === 'mois') {
    const jour = d.getUTCDate();
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + pas);
    d.setUTCDate(Math.min(jour, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
  } else d.setUTCDate(d.getUTCDate() + pas * (unite === 'semaines' ? 7 : 1));
  if (!(d.getUTCFullYear() >= 0 && d.getUTCFullYear() <= 9999)) throw new Refuser('Cette date sort du calendrier : le nombre de ' + unite + ' est trop grand.');
  return d.toISOString().slice(0, 10);
};

/** « jours entre debut et fin » : négatif si la fin vient avant, 0 si l'une des deux manque. Comme dans une page. */
export const joursEntreHumalis = (debut: unknown, fin: unknown): number => {
  if (!debut || !fin) return 0;
  return Math.round((Date.parse(decalerDateHumalis(fin, 0, 'jours')) - Date.parse(decalerDateHumalis(debut, 0, 'jours'))) / 86400000);
};

/**
 * « vers "https://api.x.org/manga?title={titre}" » : chaque valeur encodée, l'hôte reste celui écrit.
 * Dans le chemin (avant « ? »), un morceau fait d'une valeur ne peut être ni « . », ni « .. », ni vide, et une valeur
 * n'y porte pas de barre : l'encodage ne change pas « .. », et « /objets/../detail » serait appelé comme « /detail »,
 * une autre adresse que celle du programme. « Refuser » : l'erreur à lever (le refus d'une action, sur le serveur).
 */
export const adresseHumalis = (morceaux: ({ texte: string } | { valeur: unknown })[], Refuser: new (message: string) => Error = Error): string => {
  let adresse = '';
  let dansLeChemin = true;
  let morceau = '';
  let avecValeur = false;
  const fermer = () => {
    if (avecValeur && (morceau === '' || morceau === '.' || morceau === '..')) {
      throw new Refuser('API externe : une valeur ' + (morceau === '' ? 'vide' : '« ' + morceau + ' »') + ' ne peut pas servir de morceau d’adresse.');
    }
    morceau = '';
    avecValeur = false;
  };
  for (const m of morceaux) {
    if ('texte' in m) {
      for (const c of m.texte) {
        if (!dansLeChemin) continue;
        if (c === '?' || c === '#') {
          fermer();
          dansLeChemin = false;
        } else if (c === '/') fermer();
        else morceau += c;
      }
      adresse += m.texte;
    } else {
      const brut = m.valeur === null || m.valeur === undefined ? '' : Array.isArray(m.valeur) ? m.valeur.join(',') : String(m.valeur);
      // Une barre, même encodée (« %2F »), qu'une API décoderait avant de lire son chemin : « ..%2Fprive ».
      if (dansLeChemin && /[/\\]/.test(brut)) throw new Refuser('API externe : une valeur avec une barre ne peut pas servir de morceau d’adresse.');
      const texte = encodeURIComponent(brut);
      if (dansLeChemin) {
        morceau += texte;
        avecValeur = true;
      }
      adresse += texte;
    }
  }
  if (dansLeChemin) fermer();
  return adresse;
};

/** Le code recopié dans le projet produit (src/humalis/valeurs.ts) : chaque fonction garde sa signature. */
export function codeValeursServeur(): string {
  return `/** Les valeurs des pages, sur le serveur (Humalis). */
type Lignes = [string | number, string | number | boolean][];

export const texteHumalis: (valeur: unknown) => string = ${texteHumalis.toString()};
export const operationTexteHumalis: (operation: string, valeur: unknown) => unknown = ${operationTexteHumalis.toString()};
export const remplacerHumalis: (cherche: unknown, par: unknown, dans: unknown) => string = ${remplacerHumalis.toString()};
export const secoursHumalis: (valeur: unknown, secours: unknown) => unknown = ${secoursHumalis.toString()};
export const tableHumalis: (lignes: Lignes, cle: unknown) => unknown = ${tableHumalis.toString()};
export const horodatageHumalis: (partie: string, valeur: unknown) => string | undefined = ${horodatageHumalis.toString()};
export const coupeHumalis: (valeur: unknown, longueur: number) => string = ${coupeHumalis.toString()};
export const premierHumalis: (liste: unknown) => unknown = ${premierHumalis.toString()};
export const premiersHumalis: (nombre: number, liste: unknown) => unknown[] = ${premiersHumalis.toString()};
export const compteHumalis: (liste: unknown) => number = ${compteHumalis.toString()};
export const egalHumalis: (a: unknown, b: unknown) => boolean = ${egalHumalis.toString()};
export const ordreHumalis: (a: unknown, b: unknown, dates?: boolean) => number = ${ordreHumalis.toString()};
export const decalerDateHumalis: (valeur: unknown, nombre: unknown, unite: string, Refuser?: new (message: string) => Error) => string = ${decalerDateHumalis.toString()};
export const joursEntreHumalis: (debut: unknown, fin: unknown) => number = ${joursEntreHumalis.toString()};
export const adresseHumalis: (morceaux: ({ texte: string } | { valeur: unknown })[], Refuser?: new (message: string) => Error) => string = ${adresseHumalis.toString()};
export const intervalleHumalis: (debut: unknown, fin: unknown) => number[] = ${intervalleHumalis.toString()};
export const avantHumalis: (valeur: unknown, repere: unknown) => string = ${avantHumalis.toString()};
export const elementHumalis: (position: unknown, liste: unknown) => unknown = ${elementHumalis.toString()};
export const nombreHumalis: (operation: string, valeur: unknown, diviseur?: unknown) => number = ${nombreHumalis.toString()};
${generalisteTs().replace(
    "typeof v === 'object' ? JSON.stringify(v) : String(v)",
    "typeof v === 'object' ? (Reflect.get(v, Symbol.for('humalis.formule')) ? String(v) : JSON.stringify(v)) : String(v)",
  )}`;
}
