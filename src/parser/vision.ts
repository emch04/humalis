/**
 * Analyse syntaxique de la vision (Zone 5, étape S7, plan 2026-12-10-z5-robots.md § 5.7) :
 * - niveaux de gris de img
 * - img redimensionnee a 320 par 240
 * - flou de img de 5 pixels
 * - bords de img
 * - taches de couleur rouge dans img / taches de couleur "#d03030" a 20 pres dans img
 * - lignes dans img
 * - codes qr dans img
 * - pixel de img a x, y
 * - enregistrer img dans "vue.png"
 * - la plus grande de taches
 *
 * Tous les mots restent contextuels : « taches », « flou », « bords », « lignes », « pixel », « codes »,
 * « niveaux » peuvent toujours nommer une variable.
 */
import type { EnregistrerImage, Expression, OperationGeneraliste, OperationGeneralisteNom } from './ast.js';
import { ErreurSyntaxique } from './erreurs.js';
import type { FluxTokens } from './fluxTokens.js';
import { normaliser } from '../lexer/motsCles.js';
import { COULEURS_VISION, TOLERANCE_COULEUR_DEFAUT } from '../analyse/vision.js';
import { commenceUneValeur, estLeMot } from './parser.js';

type LireExpression = (flux: FluxTokens) => Expression;

const COULEURS = new Set<string>(COULEURS_VISION);
const ACCORDS_COULEUR: Record<string, string> = {
  bleue: 'bleu',
  verte: 'vert',
  grise: 'gris',
  noire: 'noir',
  blanche: 'blanc',
  violette: 'violet',
};

const op = (operation: OperationGeneralisteNom, args: Expression[], ligne: number): OperationGeneraliste => ({
  type: 'OperationGeneraliste',
  operation,
  arguments: args,
  ligne,
});

const commenceValeurOuPar = (flux: FluxTokens, decalage = 0): boolean => {
  const t = flux.regarder(decalage);
  return commenceUneValeur(t) || (t.type === 'PONCTUATION' && t.valeur === '(');
};

/**
 * Expressions préfixées de la vision (S7) :
 * - niveaux de gris de img
 * - flou de img de 5 pixels
 * - bords de img
 * - taches de couleur rouge dans img
 * - taches de couleur "#d03030" a 20 pres dans img
 * - lignes dans img
 * - codes qr dans img
 * - pixel de img a x, y
 * - la plus grande de taches
 */
export function analyserExpressionVision(
  flux: FluxTokens,
  facteurSeul: LireExpression,
  facteur: LireExpression,
  expression: LireExpression,
): OperationGeneraliste | undefined {
  const t = flux.actuel();
  const ligne = t.ligne;

  // « niveaux de gris de img » (« de » est une liaison)
  if (estLeMot(t, 'niveaux') && estLeMot(flux.regarder(1), 'gris') && flux.liaisonA(1)?.valeur === 'de') {
    flux.avancer();
    flux.avancer();
    if (!commenceValeurOuPar(flux)) {
      throw new ErreurSyntaxique('il manque l’image après « niveaux de gris de » : niveaux de gris de img', ligne);
    }
    return op('visionGris', [facteurSeul(flux)], ligne);
  }

  // « flou de img de 5 pixels » (« de » est une liaison)
  if (estLeMot(t, 'flou') && flux.liaisonA(1)?.valeur === 'de' && commenceValeurOuPar(flux, 1)) {
    flux.avancer();
    const img = facteurSeul(flux);
    if (flux.liaisonAvant()?.valeur !== 'de' || !commenceValeurOuPar(flux)) {
      throw new ErreurSyntaxique('précisez le rayon du flou : flou de img de 5 pixels', ligne);
    }
    const rayon = facteurSeul(flux);
    if (!estLeMot(flux.actuel(), 'pixels') && !estLeMot(flux.actuel(), 'pixel')) {
      throw new ErreurSyntaxique('il manque « pixels » après le rayon : flou de img de 5 pixels', flux.actuel().ligne);
    }
    flux.avancer();
    return op('visionFlou', [img, rayon], ligne);
  }

  // « bords de img » (« de » est une liaison)
  if (estLeMot(t, 'bords') && flux.liaisonA(1)?.valeur === 'de' && commenceValeurOuPar(flux, 1)) {
    flux.avancer();
    return op('visionBords', [facteurSeul(flux)], ligne);
  }

  // « taches de couleur rouge dans img » ou « taches de couleur "#d03030" a 20 pres dans img »
  if (estLeMot(t, 'taches') && estLeMot(flux.regarder(1), 'couleur') && flux.liaisonA(1)?.valeur === 'de') {
    flux.avancer();
    flux.avancer();
    const tokCouleur = flux.actuel();
    let couleur: Expression;
    let estNommee = false;
    const motCouleur = normaliser(tokCouleur.original ?? tokCouleur.valeur);
    const canonique = ACCORDS_COULEUR[motCouleur] ?? motCouleur;
    if ((tokCouleur.type === 'IDENTIFIANT' || tokCouleur.type === 'MOT_CLE') && COULEURS.has(canonique)) {
      flux.avancer();
      estNommee = true;
      couleur = { type: 'Chaine', parties: [{ type: 'texte', valeur: canonique }], ligne: tokCouleur.ligne };
    } else if (commenceValeurOuPar(flux)) {
      couleur = facteurSeul(flux);
    } else {
      throw new ErreurSyntaxique('il manque la couleur : taches de couleur rouge dans img, ou taches de couleur "#d03030" a 20 pres dans img', tokCouleur.ligne);
    }

    let tolerance: Expression;
    // « a 20 pres » (« a » est une liaison)
    if (flux.liaisonAvant()?.valeur === 'a' && commenceValeurOuPar(flux)) {
      tolerance = facteurSeul(flux);
      if (!estLeMot(flux.actuel(), 'pres')) {
        throw new ErreurSyntaxique('il manque « pres » après la tolérance : taches de couleur "#d03030" a 20 pres dans img', flux.actuel().ligne);
      }
      flux.avancer();
    } else {
      // -1 indique « couleur nommée en mode HSV » ; sinon tolérance RGB par défaut (30).
      tolerance = { type: 'Nombre', valeur: estNommee ? -1 : TOLERANCE_COULEUR_DEFAUT, ligne };
    }

    if (!flux.accepter('MOT_CLE', 'dans')) {
      throw new ErreurSyntaxique('il manque « dans » suivi de l’image : taches de couleur rouge dans img', flux.actuel().ligne);
    }
    if (!commenceValeurOuPar(flux)) {
      throw new ErreurSyntaxique('il manque l’image après « dans » : taches de couleur rouge dans img', flux.actuel().ligne);
    }
    const img = facteurSeul(flux);
    return op('visionTaches', [img, couleur, tolerance], ligne);
  }

  // « lignes dans img » (ne confond pas avec « ecrire lignes dans le fichier "…" » ni « lignes du fichier »)
  if (
    estLeMot(t, 'lignes')
    && flux.regarder(1).type === 'MOT_CLE'
    && flux.regarder(1).valeur === 'dans'
    && !estLeMot(flux.regarder(2), 'fichier')
  ) {
    flux.avancer();
    flux.avancer();
    if (!commenceValeurOuPar(flux)) {
      throw new ErreurSyntaxique('il manque l’image après « lignes dans » : lignes dans img', ligne);
    }
    return op('visionLignes', [facteurSeul(flux)], ligne);
  }

  // « codes qr dans img »
  if (estLeMot(t, 'codes') && estLeMot(flux.regarder(1), 'qr') && flux.regarder(2).type === 'MOT_CLE' && flux.regarder(2).valeur === 'dans') {
    flux.avancer();
    flux.avancer();
    flux.avancer();
    if (!commenceValeurOuPar(flux)) {
      throw new ErreurSyntaxique('il manque l’image après « codes qr dans » : codes qr dans img', ligne);
    }
    return op('visionCodesQr', [facteurSeul(flux)], ligne);
  }

  // « pixel de img a x, y » (« de » et « a » sont des liaisons)
  if (estLeMot(t, 'pixel') && flux.liaisonA(1)?.valeur === 'de' && commenceValeurOuPar(flux, 1)) {
    flux.avancer();
    const img = facteurSeul(flux);
    if (flux.liaisonAvant()?.valeur !== 'a' || !commenceValeurOuPar(flux)) {
      throw new ErreurSyntaxique('il manque la position du pixel : pixel de img a x, y', flux.actuel().ligne);
    }
    const x = expression(flux);
    if (!flux.accepter('PONCTUATION', ',')) {
      throw new ErreurSyntaxique('il manque une virgule entre x et y : pixel de img a x, y', flux.actuel().ligne);
    }
    const y = facteurSeul(flux);
    return op('visionPixel', [img, x, y], ligne);
  }

  // « la plus grande de taches » / « le plus grand de … » (« la » / « le » et « de » sont des liaisons)
  if (estLeMot(t, 'plus') && (estLeMot(flux.regarder(1), 'grande') || estLeMot(flux.regarder(1), 'grand')) && flux.liaisonA(2)?.valeur === 'de' && commenceValeurOuPar(flux, 2)) {
    flux.avancer();
    flux.avancer();
    return op('plusGrandeDe', [facteur(flux)], ligne);
  }

  return undefined;
}

/**
 * Forme postfixée : « img redimensionnee a 320 par 240 ».
 */
export function analyserSuiteVision(flux: FluxTokens, gauche: Expression, facteurSeul: LireExpression): Expression {
  let valeur = gauche;
  while (
    flux.actuel().ligne === valeur.ligne &&
    (estLeMot(flux.actuel(), 'redimensionnee') || estLeMot(flux.actuel(), 'redimensionne'))
  ) {
    const ligne = flux.actuel().ligne;
    flux.avancer();
    if (!commenceValeurOuPar(flux)) {
      throw new ErreurSyntaxique('il manque la nouvelle taille : img redimensionnee a 320 par 240', ligne);
    }
    const largeur = facteurSeul(flux);
    if (!flux.accepter('MOT_CLE', 'par')) {
      throw new ErreurSyntaxique('il manque « par » entre la largeur et la hauteur : img redimensionnee a 320 par 240', flux.actuel().ligne);
    }
    if (!commenceValeurOuPar(flux)) {
      throw new ErreurSyntaxique('il manque la hauteur après « par » : img redimensionnee a 320 par 240', flux.actuel().ligne);
    }
    const hauteur = facteurSeul(flux);
    valeur = op('visionRedimensionner', [valeur, largeur, hauteur], ligne);
  }
  return valeur;
}

/**
 * « enregistrer img dans "vue.png" » (ne confond pas avec « enregistrer audio/video dans x »).
 */
export function estEnregistrerImage(flux: FluxTokens): boolean {
  if (!estLeMot(flux.actuel(), 'enregistrer')) return false;
  if ((estLeMot(flux.regarder(1), 'audio') || estLeMot(flux.regarder(1), 'video')) && estLeMot(flux.regarder(2), 'dans')) {
    return false;
  }
  return commenceValeurOuPar(flux, 1);
}

export function analyserEnregistrerImage(flux: FluxTokens, expression: LireExpression): EnregistrerImage {
  const debut = flux.avancer();
  const image = expression(flux);
  if (!flux.accepter('MOT_CLE', 'dans')) {
    throw new ErreurSyntaxique('on écrit : enregistrer img dans "vue.png"', flux.actuel().ligne);
  }
  if (!commenceValeurOuPar(flux)) {
    throw new ErreurSyntaxique('il manque le chemin du fichier après « dans » : enregistrer img dans "vue.png"', flux.actuel().ligne);
  }
  const chemin = expression(flux);
  return { type: 'EnregistrerImage', image, chemin, ligne: debut.ligne };
}
