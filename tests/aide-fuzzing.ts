/**
 * Un fuzzing court et reproductible des lecteurs de formats écrits à la main : des entrées abîmées ou hostiles, tirées
 * d'un exemple valide par une suite de hasard à graine fixe (le même échec revient à chaque passage). Aucune
 * dépendance : les mutations sont celles d'un fuzzer classique (bits retournés, octets remplacés, valeurs de 32 bits
 * piégées, coupures, morceaux dupliqués ou insérés).
 */

/** Une suite de hasard à graine fixe (mulberry32). */
export function hasard(graine: number): () => number {
  let etat = graine >>> 0;
  return () => {
    etat = (etat + 0x6d2b79f5) >>> 0;
    let t = etat;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Les valeurs de 32 bits qui font tomber les lecteurs : zéro, un, bornes signées et non signées, tailles voisines. */
export function valeursPiegees(longueur: number): number[] {
  return [0, 1, 2, 0x7f, 0x80, 0xff, 0x100, 0x7fff, 0x8000, 0xffff, 0x10000, 0x7fffffff, 0x80000000, 0xfffffffe, 0xffffffff,
    longueur, longueur + 1, longueur - 1, Math.max(0, longueur - 30)].map((v) => v >>> 0);
}

/** Une entrée abîmée tirée de l'exemple : une à quatre mutations. */
export function muter(exemple: Uint8Array, tirer: () => number): Uint8Array {
  let octets = Uint8Array.from(exemple);
  const entier = (n: number) => Math.floor(tirer() * n);
  const coups = 1 + entier(4);
  for (let c = 0; c < coups; c++) {
    if (octets.length === 0) {
      octets = Uint8Array.from({ length: 1 + entier(64) }, () => entier(256));
      continue;
    }
    const place = entier(octets.length);
    switch (entier(9)) {
      case 0: // un bit retourné
        octets[place] = octets[place]! ^ (1 << entier(8));
        break;
      case 1: // un octet remplacé
        octets[place] = [0, 0xff, 0x7f, 0x80, entier(256)][entier(5)]!;
        break;
      case 2:
      case 3: { // une valeur de 16 ou 32 bits piégée, petit-boutiste ou grand-boutiste
        const valeurs = valeursPiegees(octets.length);
        const valeur = valeurs[entier(valeurs.length)]!;
        const largeur = tirer() < 0.5 ? 2 : 4;
        const grand = tirer() < 0.25;
        for (let i = 0; i < largeur && place + i < octets.length; i++) {
          const decalage = grand ? (largeur - 1 - i) * 8 : i * 8;
          octets[place + i] = (valeur >>> decalage) & 0xff;
        }
        break;
      }
      case 4: // une coupure
        octets = octets.slice(0, place);
        break;
      case 5: { // un morceau dupliqué
        const longueur = Math.min(octets.length - place, 1 + entier(64));
        const morceau = octets.slice(place, place + longueur);
        const fusion = new Uint8Array(octets.length + longueur);
        fusion.set(octets.subarray(0, place + longueur));
        fusion.set(morceau, place + longueur);
        fusion.set(octets.subarray(place + longueur), place + 2 * longueur);
        octets = fusion;
        break;
      }
      case 6: { // des octets au hasard insérés
        const ajout = Uint8Array.from({ length: 1 + entier(16) }, () => entier(256));
        const fusion = new Uint8Array(octets.length + ajout.length);
        fusion.set(octets.subarray(0, place));
        fusion.set(ajout, place);
        fusion.set(octets.subarray(place), place + ajout.length);
        octets = fusion;
        break;
      }
      case 7: { // un morceau effacé
        const longueur = Math.min(octets.length - place, 1 + entier(32));
        const fusion = new Uint8Array(octets.length - longueur);
        fusion.set(octets.subarray(0, place));
        fusion.set(octets.subarray(place + longueur), place);
        octets = fusion;
        break;
      }
      default: { // un morceau recopié ailleurs dans le fichier
        const longueur = Math.min(octets.length - place, 1 + entier(32));
        const ailleurs = entier(octets.length);
        octets.copyWithin(ailleurs, place, place + longueur);
      }
    }
  }
  return octets;
}

/**
 * Les erreurs du moteur JavaScript qui trahissent un lecteur pris en défaut (lecture hors limites, valeur absente,
 * allocation démesurée, récursion sans fin) au lieu d'un refus en français.
 */
const ERREURS_INTERNES = /Offset is outside the bounds|out of bounds|Invalid typed array length|Invalid array length|Array buffer allocation failed|Maximum call stack|Cannot read propert|is not a function|is not iterable|Invalid count value|Invalid string length|of null/i;
/** Ces deux mots se lisent aussi dans un nom piégé (« channannel ») : seule leur casse exacte compte. */
const VALEURS_INTERNES = /\bNaN\b|\bundefined\b|\[object Object\]/;

export interface Bilan {
  essais: number;
  acceptees: number;
  refus: Map<string, number>;
  defauts: { message: string; genre: string; entree: Uint8Array }[];
  plusLent: number;
}

/** Le refus est propre : une Error ordinaire, au message en français, sans trace d'erreur interne. */
export function refusPropre(erreur: unknown): boolean {
  if (!(erreur instanceof Error)) return false;
  if (erreur instanceof TypeError || erreur instanceof RangeError || erreur instanceof ReferenceError || erreur instanceof SyntaxError) return false;
  return !ERREURS_INTERNES.test(erreur.message) && !VALEURS_INTERNES.test(erreur.message);
}

/**
 * Passe « nombre » entrées abîmées dans le lecteur. Chaque entrée doit être lue ou refusée proprement, et vite :
 * au-delà de « msParEntree », la lecture compte comme un défaut (boucle ou coût quadratique).
 */
export async function fuzzer(
  lire: (octets: Uint8Array) => unknown,
  exemples: Uint8Array[],
  { nombre = 2000, graine = 1, msParEntree = 250 }: { nombre?: number; graine?: number; msParEntree?: number } = {},
): Promise<Bilan> {
  const tirer = hasard(graine);
  const bilan: Bilan = { essais: 0, acceptees: 0, refus: new Map(), defauts: [], plusLent: 0 };
  for (let i = 0; i < nombre; i++) {
    const entree = muter(exemples[Math.floor(tirer() * exemples.length)]!, tirer);
    const debut = performance.now();
    try {
      await lire(entree);
      bilan.acceptees++;
    } catch (erreur) {
      if (refusPropre(erreur)) {
        const message = (erreur as Error).message.replace(/\d+/g, 'N').slice(0, 120);
        bilan.refus.set(message, (bilan.refus.get(message) ?? 0) + 1);
      } else {
        bilan.defauts.push({ message: String((erreur as Error)?.message ?? erreur), genre: (erreur as Error)?.constructor?.name ?? typeof erreur, entree });
      }
    }
    const duree = performance.now() - debut;
    bilan.plusLent = Math.max(bilan.plusLent, duree);
    if (duree > msParEntree) bilan.defauts.push({ message: `lecture trop lente : ${Math.round(duree)} ms`, genre: 'lenteur', entree });
    bilan.essais++;
  }
  return bilan;
}

/** Un résumé lisible des défauts, pour le message d'un essai qui échoue. */
export function resumerDefauts(bilan: Bilan): string {
  const vus = new Map<string, number>();
  for (const d of bilan.defauts) vus.set(`${d.genre} : ${d.message.slice(0, 160)}`, (vus.get(`${d.genre} : ${d.message.slice(0, 160)}`) ?? 0) + 1);
  return [...vus].map(([m, n]) => `${n} × ${m}`).join('\n');
}
