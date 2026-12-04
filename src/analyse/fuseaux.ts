import type { Expression, OperationGeneraliste } from '../parser/ast.js';
import { distanceEdition } from './suggestions.js';

type Signaler = (message: string, ligne: number) => void;

function texteEcrit(expression: Expression): string | undefined {
  if (expression.type !== 'Chaine' || expression.parties.some((partie) => partie.type !== 'texte')) return undefined;
  return expression.parties.map((partie) => partie.valeur).join('');
}

function fuseauConnu(nom: string): boolean {
  // Intl accepte aussi des décalages numériques, qui ne sont pas des noms IANA.
  if (!/^[a-z][a-z0-9_+/-]*$/i.test(nom)) return false;
  try {
    new Intl.DateTimeFormat('fr', { timeZone: nom });
    return true;
  } catch {
    return false;
  }
}

/** Le plus long nom IANA fait une trentaine de lettres : au-delà, aucun n'est « proche » (R400-Z6-3). */
const LONGUEUR_FUSEAU_MAX = 64;

function fuseauProche(nom: string): string {
  if (nom.length > LONGUEUR_FUSEAU_MAX) return 'UTC';
  let meilleur = 'UTC';
  let minimum = distanceEdition(nom, meilleur);
  for (const zone of Intl.supportedValuesOf('timeZone')) {
    const distance = distanceEdition(nom, zone);
    if (distance < minimum) {
      meilleur = zone;
      minimum = distance;
    }
  }
  return meilleur;
}

function dateValide(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2} [0-2]\d:[0-5]\d$/.test(date) || date.startsWith('0000') || date.slice(11, 13) >= '24') return false;
  const iso = date.replace(' ', 'T') + ':00.000Z';
  const instant = new Date(iso);
  return Number.isFinite(instant.getTime()) && instant.toISOString() === iso;
}

/** Les textes écrits sont vérifiés dès la compilation, y compris dans les calculs du serveur. */
export function verifierFuseaux(expression: OperationGeneraliste, erreur: Signaler): void {
  if (expression.operation !== 'heureDansFuseau' && expression.operation !== 'dateEtHeure') return;
  const [date, zone] = expression.arguments;
  const nom = texteEcrit(zone);
  if (nom !== undefined && !fuseauConnu(nom)) {
    erreur(`le fuseau « ${nom} » est inconnu. Peut-être « ${fuseauProche(nom)} » ?`, zone.ligne);
  }
  if (expression.operation === 'dateEtHeure') {
    const texte = texteEcrit(date);
    if (texte !== undefined && !dateValide(texte)) erreur(`« date et heure » attend une date au format AAAA-MM-JJ HH:MM ; « ${texte} » n'en est pas une.`, date.ligne);
  }
}
