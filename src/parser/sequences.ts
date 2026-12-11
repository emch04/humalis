/**
 * L'analyse syntaxique du bloc « sequence » (Zone 8, P4 à P12, plan 2026-12-11-z8-unreal.md) :
 *
 *     sequence "presentation" de 1920 par 1080 a 24 images par seconde :
 *         qualite cinema
 *         musique "theme.wav" avec volume 0,7 et fondu de 1 seconde
 *         plan "arrivee" de 0 a 5 secondes :
 *             deplacer camera de 18, 4, 22 vers 6, 2,5, 10 regardant 0, 2, 0 avec courbe douce
 *             regler focale a 35 millimetres
 *             animer heure du ciel de 16,5 vers 18,5
 *             fondu depuis noir pendant 0,8 seconde
 *     quand la page se charge :
 *         jouer la sequence "presentation"
 *
 * Aucun mot réservé global : tous les mots sont reconnus dans leur contexte.
 */
import type { Token } from '../lexer/types.js';
import { normaliser } from '../lexer/motsCles.js';
import type { FluxTokens } from './fluxTokens.js';
import { ErreurSyntaxique } from './erreurs.js';
import type { Expression } from './ast.js';
import {
  QUALITES_SEQUENCE,
  type ActionPlanSequence,
  type CibleRegard,
  type CourbeSequence,
  type JouerSequence,
  type MusiqueSequence,
  type PlanSequence,
  type QualiteSequence,
  type Sequence,
} from './ast-sequences.js';
import { estLeMot } from './miseEnPage.js';
import { commenceUneValeur } from './elements.js';

export const EXEMPLES_SEQUENCES = {
  sequence: 'sequence "presentation" de 1920 par 1080 a 24 images par seconde :',
  qualite: 'qualite cinema',
  musique: 'musique "theme.wav" avec volume 0,7 et fondu de 1 seconde',
  plan: 'plan "arrivee" de 0 a 5 secondes :',
  cameraDeplacement: 'deplacer camera de 18, 4, 22 vers 6, 2,5, 10 regardant 0, 2, 0 avec courbe douce',
  cameraChemin: 'deplacer camera sur chemin parcours regardant voiture avec courbe douce',
  cameraOrbite: 'tourner camera autour de voiture a 5 metres et hauteur 1,6 metres de -30 a 45 degres',
  reglerFocale: 'regler focale a 85 millimetres et ouverture a 2,8',
  animerFocale: 'animer focale de 35 vers 85 millimetres',
  animerHeure: 'animer heure du ciel de 16,5 vers 18,5',
  animerExposition: 'animer exposition de 0,8 vers 1,4',
  miseAuPointFiche: 'mise au point sur voiture',
  animerMiseAuPoint: 'animer mise au point de 4 vers 12 metres',
  deplacerCible: 'deplacer voiture de 0, 0, 6 vers 8, 0, 6 avec courbe douce',
  tournerCible: 'tourner voiture de 0, 0, 0 vers 0, 15, 0 degres avec courbe douce',
  jouerAnimation: 'jouer animation "phares" sur voiture a 5,5 secondes',
  fonduDepuis: 'fondu depuis noir pendant 0,8 seconde',
  fonduVers: 'fondu vers noir pendant 1 seconde',
  jouerSequence: 'jouer la sequence "presentation"',
} as const;

const valeurSuit = (token: Token): boolean =>
  commenceUneValeur(token) || (token.type === 'PONCTUATION' && (token.valeur === '(' || token.valeur === '-'));
const finDeLigne = (token: Token): boolean =>
  token.type === 'FIN_LIGNE' || token.type === 'FIN_FICHIER' || token.type === 'DEDENT' || token.type === 'INDENT';
const mot = (token: Token): string => normaliser(token.original ?? token.valeur);
const accepterA = (flux: FluxTokens): boolean => flux.accepterLiaison('a') || flux.accepterLiaison('à');
const accepterPar = (flux: FluxTokens): boolean => {
  if (flux.accepter('MOT_CLE', 'par')) return true;
  if (!estLeMot(flux.actuel(), 'par')) return false;
  flux.avancer();
  return true;
};

const SECONDES = ['seconde', 'secondes', 's'];
const METRES = ['metre', 'metres', 'm'];
const MILLIMETRES = ['millimetre', 'millimetres', 'mm'];
const DEGRES = ['degre', 'degres'];

/** Un nombre suivi, ou non, d'une des unités autorisées (ne franchit jamais une liaison « de »/« a » devant un nombre négatif). */
function sansUnite(
  flux: FluxTokens,
  lireExpr: (f: FluxTokens) => Expression,
  unites: string[],
  exemple: string,
  ligne: number,
  obligatoire = false,
): Expression {
  if (!valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`il manque un nombre : ${exemple}`, ligne);
  // Cas fréquent : un nombre littéral (éventuellement négatif) suivi d'une liaison (« 1,6 metres de -30 ») :
  // on évite qu'analyserSomme lise « -30 » comme une soustraction.
  const signe = flux.verifier('PONCTUATION', '-') && flux.regarder(1).type === 'NOMBRE';
  if (signe || flux.actuel().type === 'NOMBRE') {
    const posNombre = signe ? 1 : 0;
    const apresNombre = flux.regarder(posNombre + 1);
    const estUnite = (apresNombre.type === 'IDENTIFIANT' || apresNombre.type === 'MOT_CLE') && apresNombre.ligne === flux.actuel().ligne && unites.includes(mot(apresNombre));
    const idxSuite = posNombre + (estUnite ? 2 : 1);
    const suite = flux.regarder(idxSuite);
    const operateurColle = suite.type === 'PONCTUATION' && ['+', '-', '*', '/'].includes(suite.valeur) && !flux.liaisonA(idxSuite);
    if (!operateurColle) {
      const l = flux.actuel().ligne;
      if (signe) flux.avancer();
      const val = Number(flux.avancer().valeur) * (signe ? -1 : 1);
      if (estUnite) flux.avancer();
      else if (obligatoire) throw new ErreurSyntaxique(`il manque l’unité attendue : ${exemple}`, ligne);
      return { type: 'Nombre', valeur: val, ligne: l };
    }
  }
  const lue = lireExpr(flux);
  if (lue.type === 'Mesure') {
    if (!unites.includes(normaliser(lue.unite))) {
      throw new ErreurSyntaxique(`« ${lue.unite} » ne va pas ici : ${exemple}`, ligne);
    }
    return { type: 'Nombre', valeur: lue.valeur, ligne: lue.ligne };
  }
  if (unites.includes(mot(flux.actuel()))) {
    flux.avancer();
    return lue;
  }
  if (obligatoire) {
    throw new ErreurSyntaxique(`il manque l’unité attendue : ${exemple}`, ligne);
  }
  return lue;
}

/** Trois coordonnées « x, y, z » séparées par des virgules. */
function lireTrois(
  flux: FluxTokens,
  lireExpr: (f: FluxTokens) => Expression,
  exemple: string,
  ligne: number,
): [Expression, Expression, Expression] {
  flux.accepterLiaison('a');
  flux.accepterLiaison('de');
  const valeurs: Expression[] = [];
  for (let i = 0; i < 3; i++) {
    if (i > 0 && !flux.accepter('PONCTUATION', ',')) {
      throw new ErreurSyntaxique(`une place 3d a trois nombres séparés par une virgule (x, y, z) : ${exemple}`, ligne);
    }
    if (!valeurSuit(flux.actuel())) {
      throw new ErreurSyntaxique(`il manque trois nombres (x, y, z) : ${exemple}`, ligne);
    }
    valeurs.push(lireExpr(flux));
  }
  return valeurs as [Expression, Expression, Expression];
}

/** Une fiche (« voiture », « partie.voiture ») sans avaler les clauses suivantes. */
function lireFiche(flux: FluxTokens, exemple: string, ligne: number): Expression {
  const t = flux.actuel();
  if (t.type !== 'IDENTIFIANT') throw new ErreurSyntaxique(`il manque le nom de la cible : ${exemple}`, ligne);
  flux.avancer();
  let valeur: Expression = { type: 'Reference', nom: t.original ?? t.valeur, ligne: t.ligne };
  while (flux.verifier('PONCTUATION', '.') && (flux.regarder(1).type === 'IDENTIFIANT' || flux.regarder(1).type === 'MOT_CLE')) {
    flux.avancer();
    const champ = flux.avancer();
    valeur = { type: 'AccesChamp', objet: valeur, champ: champ.original ?? champ.valeur, ligne: t.ligne };
  }
  return valeur;
}

/** « regardant voiture » ou « regardant 0, 2, 0 » (aussi utilisé par « autour de … »). */
function lireCibleRegard(
  flux: FluxTokens,
  lireExpr: (f: FluxTokens) => Expression,
  exemple: string,
  ligne: number,
): CibleRegard {
  if (!valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`il manque la cible ou trois coordonnées : ${exemple}`, ligne);
  const premiere = lireExpr(flux);
  if (flux.accepter('PONCTUATION', ',')) {
    if (!valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`il manque trois coordonnées (x, y, z) : ${exemple}`, ligne);
    const deuxieme = lireExpr(flux);
    if (!flux.accepter('PONCTUATION', ',') || !valeurSuit(flux.actuel())) {
      throw new ErreurSyntaxique(`il manque la troisième coordonnée (x, y, z) : ${exemple}`, ligne);
    }
    const troisieme = lireExpr(flux);
    return { genre: 'point', point: [premiere, deuxieme, troisieme] };
  }
  return { genre: 'fiche', fiche: premiere };
}

/** Option de fin de ligne : « [avec courbe douce | lineaire] ». */
function lireCourbeOptionnelle(flux: FluxTokens, exemple: string, ligne: number): CourbeSequence {
  if (!flux.accepter('MOT_CLE', 'avec')) return 'lineaire';
  if (estLeMot(flux.actuel(), 'courbe')) {
    flux.avancer();
    if (estLeMot(flux.actuel(), 'douce')) {
      flux.avancer();
      return 'douce';
    }
    if (estLeMot(flux.actuel(), 'lineaire')) {
      flux.avancer();
      return 'lineaire';
    }
    throw new ErreurSyntaxique(`après « avec courbe », écrivez « douce » ou « lineaire » : ${exemple}`, ligne);
  }
  if (estLeMot(flux.actuel(), 'lineaire')) {
    flux.avancer();
    return 'lineaire';
  }
  const lu = flux.actuel();
  throw new ErreurSyntaxique(`« ${lu.original ?? lu.valeur} » n’est pas une courbe connue : écrivez « avec courbe douce » ou « avec lineaire ». Par exemple : ${exemple}`, ligne);
}

/** Vérifie qu'aucun mot superflu ne reste sur la ligne. */
function verifierFinDeLigne(flux: FluxTokens, exemple: string, ligne: number): void {
  if (!finDeLigne(flux.actuel())) {
    const lu = flux.actuel();
    throw new ErreurSyntaxique(`« ${lu.original ?? lu.valeur} » est de trop sur cette ligne : ${exemple}`, ligne);
  }
}

/** Vrai si la ligne commence par « sequence "nom" … : ». */
export function estSequence(flux: FluxTokens): boolean {
  const t = flux.actuel();
  return estLeMot(t, 'sequence') && flux.regarder(1).type === 'CHAINE' && flux.regarder(1).ligne === t.ligne;
}

/** Vrai si la ligne commence par « jouer [la] sequence … ». */
export function estJouerSequence(flux: FluxTokens): boolean {
  const t = flux.actuel();
  return estLeMot(t, 'jouer') && estLeMot(flux.regarder(1), 'sequence') && flux.regarder(1).ligne === t.ligne;
}

/** P12 : « jouer la sequence "presentation" ». */
export function analyserJouerSequence(flux: FluxTokens): JouerSequence {
  const debut = flux.avancer();
  flux.avancer(); // « sequence »
  if (flux.actuel().type !== 'CHAINE') {
    throw new ErreurSyntaxique(`le nom de la séquence s’écrit entre guillemets : ${EXEMPLES_SEQUENCES.jouerSequence}`, debut.ligne);
  }
  const nom = flux.avancer().valeur;
  verifierFinDeLigne(flux, EXEMPLES_SEQUENCES.jouerSequence, debut.ligne);
  return { type: 'JouerSequence', nom, ligne: debut.ligne };
}

/** P4 : « sequence "nom" [de L par H] [a N images par seconde] [pendant D secondes] : ». */
export function analyserSequence(flux: FluxTokens, lireExpr: (f: FluxTokens) => Expression): Sequence {
  const debut = flux.avancer(); // « sequence »
  const ligne = debut.ligne;
  const nom = flux.avancer().valeur;
  let largeur: Expression | undefined;
  let hauteur: Expression | undefined;
  let cadence: Expression | undefined;
  let duree: Expression | undefined;

  while (!flux.verifier('PONCTUATION', ':') && !finDeLigne(flux.actuel())) {
    if (estLeMot(flux.actuel(), 'pendant')) {
      if (duree) throw new ErreurSyntaxique(`« pendant » est déjà donné sur cette séquence : ${EXEMPLES_SEQUENCES.sequence}`, ligne);
      flux.avancer();
      duree = sansUnite(flux, lireExpr, SECONDES, 'sequence "presentation" pendant 12 secondes :', ligne);
      continue;
    }
    const liaison = flux.liaisonAvant()?.valeur;
    if (liaison === 'de') {
      if (largeur) throw new ErreurSyntaxique(`la taille de la séquence est déjà donnée : ${EXEMPLES_SEQUENCES.sequence}`, ligne);
      if (!valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`il manque la largeur de la séquence : ${EXEMPLES_SEQUENCES.sequence}`, ligne);
      largeur = lireExpr(flux);
      if (!accepterPar(flux) || !valeurSuit(flux.actuel())) {
        throw new ErreurSyntaxique(`une taille s’écrit « de largeur par hauteur » : ${EXEMPLES_SEQUENCES.sequence}`, ligne);
      }
      hauteur = lireExpr(flux);
      continue;
    }
    if (liaison === 'a' || liaison === 'à') {
      if (cadence) throw new ErreurSyntaxique(`la cadence de la séquence est déjà donnée : ${EXEMPLES_SEQUENCES.sequence}`, ligne);
      if (!valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`il manque la cadence en images par seconde : ${EXEMPLES_SEQUENCES.sequence}`, ligne);
      cadence = lireExpr(flux);
      if (!estLeMot(flux.actuel(), 'images') && !estLeMot(flux.actuel(), 'image')) {
        throw new ErreurSyntaxique(`la cadence s’écrit « a N images par seconde » : ${EXEMPLES_SEQUENCES.sequence}`, ligne);
      }
      flux.avancer();
      if (!accepterPar(flux) || (!estLeMot(flux.actuel(), 'seconde') && !estLeMot(flux.actuel(), 'secondes'))) {
        throw new ErreurSyntaxique(`la cadence s’écrit « a N images par seconde » : ${EXEMPLES_SEQUENCES.sequence}`, ligne);
      }
      flux.avancer();
      continue;
    }
    const lu = flux.actuel();
    throw new ErreurSyntaxique(`« ${lu.original ?? lu.valeur} » ne va pas dans l’en-tête de la séquence : ${EXEMPLES_SEQUENCES.sequence}`, ligne);
  }

  if (!flux.accepter('PONCTUATION', ':')) {
    throw new ErreurSyntaxique(`il manque deux-points à la fin de la ligne « sequence » : ${EXEMPLES_SEQUENCES.sequence}`, ligne);
  }
  while (flux.accepter('FIN_LIGNE')) { /* avancer */ }
  if (!flux.accepter('INDENT')) {
    throw new ErreurSyntaxique(`un bloc « sequence » attend ses lignes indentées dessous : ${EXEMPLES_SEQUENCES.plan}`, ligne);
  }

  let qualite: Sequence['qualite'];
  let musique: MusiqueSequence | undefined;
  const plans: PlanSequence[] = [];

  while (!flux.verifier('FIN_FICHIER') && !flux.verifier('DEDENT')) {
    while (flux.accepter('FIN_LIGNE')) { /* avancer */ }
    if (flux.verifier('FIN_FICHIER') || flux.verifier('DEDENT')) break;
    const t = flux.actuel();
    if (estLeMot(t, 'qualite')) {
      flux.avancer();
      const valTok = flux.actuel();
      const val = mot(valTok);
      if (!QUALITES_SEQUENCE.includes(val as QualiteSequence)) {
        throw new ErreurSyntaxique(
          `qualité inconnue « ${valTok.original ?? valTok.valeur} » : choisissez apercu, haute, cinema ou photo (${EXEMPLES_SEQUENCES.qualite}).`,
          t.ligne,
        );
      }
      flux.avancer();
      verifierFinDeLigne(flux, EXEMPLES_SEQUENCES.qualite, t.ligne);
      if (qualite) {
        throw new ErreurSyntaxique(`« qualite » est déjà réglée pour cette séquence (ligne ${qualite.ligne}).`, t.ligne);
      }
      qualite = { valeur: val as QualiteSequence, ligne: t.ligne };
    } else if (estLeMot(t, 'musique')) {
      const m = analyserMusiqueSequence(flux, lireExpr);
      if (musique) {
        throw new ErreurSyntaxique(`« musique » est déjà réglée pour cette séquence (ligne ${musique.ligne}).`, t.ligne);
      }
      musique = m;
    } else if (estLeMot(t, 'plan')) {
      plans.push(analyserPlan(flux, lireExpr));
    } else {
      throw new ErreurSyntaxique(
        `« ${t.original ?? t.valeur} » ne va pas dans une séquence. On y écrit : qualite, musique, et plan "…" de T1 a T2 secondes :`,
        t.ligne,
      );
    }
    while (flux.accepter('FIN_LIGNE')) { /* avancer */ }
  }
  flux.accepter('DEDENT');

  return {
    type: 'Sequence',
    nom,
    ...(largeur ? { largeur, hauteur } : {}),
    ...(cadence ? { cadence } : {}),
    ...(duree ? { duree } : {}),
    ...(qualite ? { qualite } : {}),
    ...(musique ? { musique } : {}),
    plans,
    ligne,
  };
}

/** P6 : « musique "theme.wav" [avec volume 0,7] [et fondu de 1 seconde] ». */
function analyserMusiqueSequence(flux: FluxTokens, lireExpr: (f: FluxTokens) => Expression): MusiqueSequence {
  const debut = flux.avancer();
  const ligne = debut.ligne;
  if (flux.actuel().type !== 'CHAINE') {
    throw new ErreurSyntaxique(`le fichier de musique s’écrit entre guillemets : ${EXEMPLES_SEQUENCES.musique}`, ligne);
  }
  const fichier = flux.avancer().valeur;
  const resultat: MusiqueSequence = { fichier, ligne };
  if (flux.accepter('MOT_CLE', 'avec')) {
    do {
      const opt = flux.actuel();
      const nom = mot(opt);
      flux.avancer();
      if (nom === 'volume') {
        if (!valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`il manque le volume (de 0 à 1) : ${EXEMPLES_SEQUENCES.musique}`, opt.ligne);
        resultat.volume = lireExpr(flux);
      } else if (nom === 'fondu') {
        flux.accepterLiaison('de');
        resultat.fondu = sansUnite(flux, lireExpr, SECONDES, EXEMPLES_SEQUENCES.musique, opt.ligne);
      } else {
        throw new ErreurSyntaxique(`« ${opt.original ?? opt.valeur} » ne se règle pas sur la musique d’une séquence. Réglages possibles : volume, fondu. Par exemple : ${EXEMPLES_SEQUENCES.musique}`, opt.ligne);
      }
    } while (flux.accepter('MOT_CLE', 'et'));
  }
  verifierFinDeLigne(flux, EXEMPLES_SEQUENCES.musique, ligne);
  return resultat;
}

/** P7 : « plan "nom" de T1 a T2 secondes : ». */
function analyserPlan(flux: FluxTokens, lireExpr: (f: FluxTokens) => Expression): PlanSequence {
  const debut = flux.avancer();
  const ligne = debut.ligne;
  if (flux.actuel().type !== 'CHAINE') {
    throw new ErreurSyntaxique(`le nom d’un plan s’écrit entre guillemets : ${EXEMPLES_SEQUENCES.plan}`, ligne);
  }
  const nom = flux.avancer().valeur;
  if (!flux.accepterLiaison('de')) {
    throw new ErreurSyntaxique(`un plan donne son début et sa fin : ${EXEMPLES_SEQUENCES.plan}`, ligne);
  }
  const debutTemps = sansUnite(flux, lireExpr, SECONDES, EXEMPLES_SEQUENCES.plan, ligne);
  if (!accepterA(flux)) {
    throw new ErreurSyntaxique(`un plan donne sa fin après « a » : ${EXEMPLES_SEQUENCES.plan}`, ligne);
  }
  const finTemps = sansUnite(flux, lireExpr, SECONDES, EXEMPLES_SEQUENCES.plan, ligne);
  if (!flux.accepter('PONCTUATION', ':')) {
    throw new ErreurSyntaxique(`il manque deux-points à la fin de la ligne « plan » : ${EXEMPLES_SEQUENCES.plan}`, ligne);
  }
  while (flux.accepter('FIN_LIGNE')) { /* avancer */ }
  if (!flux.accepter('INDENT')) {
    throw new ErreurSyntaxique(`un bloc « plan » attend au moins une ligne indentée dessous : ${EXEMPLES_SEQUENCES.cameraDeplacement}`, ligne);
  }
  const actions: ActionPlanSequence[] = [];
  while (!flux.verifier('FIN_FICHIER') && !flux.verifier('DEDENT')) {
    while (flux.accepter('FIN_LIGNE')) { /* avancer */ }
    if (flux.verifier('FIN_FICHIER') || flux.verifier('DEDENT')) break;
    actions.push(analyserActionPlan(flux, lireExpr));
    while (flux.accepter('FIN_LIGNE')) { /* avancer */ }
  }
  flux.accepter('DEDENT');
  return { nom, debut: debutTemps, fin: finTemps, actions, ligne };
}

/** P8 à P11 : une ligne à l'intérieur d'un bloc « plan ». */
function analyserActionPlan(flux: FluxTokens, lireExpr: (f: FluxTokens) => Expression): ActionPlanSequence {
  const t = flux.actuel();
  const ligne = t.ligne;
  const v = mot(t);

  // P8 / P10 : deplacer camera … | deplacer cible …
  if (v === 'deplacer') {
    flux.avancer();
    if (estLeMot(flux.actuel(), 'camera')) {
      flux.avancer();
      // P8 : deplacer camera sur chemin liste_points regardant …
      if (flux.accepter('MOT_CLE', 'sur') || (estLeMot(flux.actuel(), 'sur') && flux.avancer())) {
        if (!estLeMot(flux.actuel(), 'chemin')) {
          throw new ErreurSyntaxique(`on écrit : ${EXEMPLES_SEQUENCES.cameraChemin}`, ligne);
        }
        flux.avancer();
        if (!valeurSuit(flux.actuel())) {
          throw new ErreurSyntaxique(`il manque la liste des points du chemin : ${EXEMPLES_SEQUENCES.cameraChemin}`, ligne);
        }
        const chemin = lireExpr(flux);
        if (!estLeMot(flux.actuel(), 'regardant')) {
          throw new ErreurSyntaxique(`la caméra dit ce qu’elle regarde : ${EXEMPLES_SEQUENCES.cameraChemin}`, ligne);
        }
        flux.avancer();
        const regardant = lireCibleRegard(flux, lireExpr, EXEMPLES_SEQUENCES.cameraChemin, ligne);
        const courbe = lireCourbeOptionnelle(flux, EXEMPLES_SEQUENCES.cameraChemin, ligne);
        verifierFinDeLigne(flux, EXEMPLES_SEQUENCES.cameraChemin, ligne);
        return { genre: 'cameraChemin', chemin, regardant, courbe, ligne };
      }
      // P8 : deplacer camera de X1, Y1, Z1 vers X2, Y2, Z2 regardant …
      if (flux.liaisonAvant()?.valeur !== 'de') {
        throw new ErreurSyntaxique(`on écrit : ${EXEMPLES_SEQUENCES.cameraDeplacement}, ou ${EXEMPLES_SEQUENCES.cameraChemin}`, ligne);
      }
      const de = lireTrois(flux, lireExpr, EXEMPLES_SEQUENCES.cameraDeplacement, ligne);
      if (!flux.accepter('MOT_CLE', 'vers')) {
        throw new ErreurSyntaxique(`il manque « vers » et la position d’arrivée : ${EXEMPLES_SEQUENCES.cameraDeplacement}`, ligne);
      }
      const vers = lireTrois(flux, lireExpr, EXEMPLES_SEQUENCES.cameraDeplacement, ligne);
      if (!estLeMot(flux.actuel(), 'regardant')) {
        throw new ErreurSyntaxique(`la caméra dit ce qu’elle regarde : ${EXEMPLES_SEQUENCES.cameraDeplacement}`, ligne);
      }
      flux.avancer();
      const regardant = lireCibleRegard(flux, lireExpr, EXEMPLES_SEQUENCES.cameraDeplacement, ligne);
      const courbe = lireCourbeOptionnelle(flux, EXEMPLES_SEQUENCES.cameraDeplacement, ligne);
      verifierFinDeLigne(flux, EXEMPLES_SEQUENCES.cameraDeplacement, ligne);
      return { genre: 'cameraDeplacement', de, vers, regardant, courbe, ligne };
    }
    // P10 : deplacer cible de X1, Y1, Z1 vers X2, Y2, Z2 [avec courbe douce | lineaire]
    const cible = lireFiche(flux, EXEMPLES_SEQUENCES.deplacerCible, ligne);
    if (flux.liaisonAvant()?.valeur !== 'de') {
      throw new ErreurSyntaxique(`il manque « de » et la position de départ : ${EXEMPLES_SEQUENCES.deplacerCible}`, ligne);
    }
    const de = lireTrois(flux, lireExpr, EXEMPLES_SEQUENCES.deplacerCible, ligne);
    if (!flux.accepter('MOT_CLE', 'vers')) {
      throw new ErreurSyntaxique(`il manque « vers » et la position d’arrivée : ${EXEMPLES_SEQUENCES.deplacerCible}`, ligne);
    }
    const vers = lireTrois(flux, lireExpr, EXEMPLES_SEQUENCES.deplacerCible, ligne);
    const courbe = lireCourbeOptionnelle(flux, EXEMPLES_SEQUENCES.deplacerCible, ligne);
    verifierFinDeLigne(flux, EXEMPLES_SEQUENCES.deplacerCible, ligne);
    return { genre: 'deplacerCible', cible, de, vers, courbe, ligne };
  }

  // P8 / P10 : tourner camera autour de … | tourner cible de … vers … degres
  if (v === 'tourner') {
    flux.avancer();
    if (estLeMot(flux.actuel(), 'camera')) {
      flux.avancer();
      if (!estLeMot(flux.actuel(), 'autour')) {
        throw new ErreurSyntaxique(`on écrit : ${EXEMPLES_SEQUENCES.cameraOrbite}`, ligne);
      }
      flux.avancer();
      flux.accepterLiaison('de');
      const autour = lireCibleRegard(flux, lireExpr, EXEMPLES_SEQUENCES.cameraOrbite, ligne);
      if (!accepterA(flux)) {
        throw new ErreurSyntaxique(`il manque le rayon de l’orbite après « a » : ${EXEMPLES_SEQUENCES.cameraOrbite}`, ligne);
      }
      const rayon = sansUnite(flux, lireExpr, METRES, EXEMPLES_SEQUENCES.cameraOrbite, ligne);
      if (!flux.accepter('MOT_CLE', 'et') || !estLeMot(flux.actuel(), 'hauteur')) {
        throw new ErreurSyntaxique(`il manque « et hauteur H metres » : ${EXEMPLES_SEQUENCES.cameraOrbite}`, ligne);
      }
      flux.avancer();
      const hauteur = sansUnite(flux, lireExpr, METRES, EXEMPLES_SEQUENCES.cameraOrbite, ligne);
      if (!flux.accepterLiaison('de')) {
        throw new ErreurSyntaxique(`il manque les angles de l’orbite (« de -30 a 45 degres ») : ${EXEMPLES_SEQUENCES.cameraOrbite}`, ligne);
      }
      const angleDebut = sansUnite(flux, lireExpr, DEGRES, EXEMPLES_SEQUENCES.cameraOrbite, ligne);
      if (!accepterA(flux)) {
        throw new ErreurSyntaxique(`il manque « a » et l’angle d’arrivée : ${EXEMPLES_SEQUENCES.cameraOrbite}`, ligne);
      }
      const angleFin = sansUnite(flux, lireExpr, DEGRES, EXEMPLES_SEQUENCES.cameraOrbite, ligne);
      const courbe = lireCourbeOptionnelle(flux, EXEMPLES_SEQUENCES.cameraOrbite, ligne);
      verifierFinDeLigne(flux, EXEMPLES_SEQUENCES.cameraOrbite, ligne);
      return { genre: 'cameraOrbite', autour, rayon, hauteur, angleDebut, angleFin, courbe, ligne };
    }
    // P10 : tourner cible de RX1, RY1, RZ1 vers RX2, RY2, RZ2 degres [avec courbe douce | lineaire]
    const cible = lireFiche(flux, EXEMPLES_SEQUENCES.tournerCible, ligne);
    if (flux.liaisonAvant()?.valeur !== 'de') {
      throw new ErreurSyntaxique(`il manque « de » et la rotation de départ : ${EXEMPLES_SEQUENCES.tournerCible}`, ligne);
    }
    const de = lireTrois(flux, lireExpr, EXEMPLES_SEQUENCES.tournerCible, ligne);
    if (!flux.accepter('MOT_CLE', 'vers')) {
      throw new ErreurSyntaxique(`il manque « vers » et la rotation d’arrivée : ${EXEMPLES_SEQUENCES.tournerCible}`, ligne);
    }
    const vers = lireTrois(flux, lireExpr, EXEMPLES_SEQUENCES.tournerCible, ligne);
    if (DEGRES.includes(mot(flux.actuel()))) flux.avancer();
    const depouillerDegres = (e: Expression): Expression =>
      e.type === 'Mesure' && DEGRES.includes(normaliser(e.unite)) ? { type: 'Nombre', valeur: e.valeur, ligne: e.ligne } : e;
    const courbe = lireCourbeOptionnelle(flux, EXEMPLES_SEQUENCES.tournerCible, ligne);
    verifierFinDeLigne(flux, EXEMPLES_SEQUENCES.tournerCible, ligne);
    return {
      genre: 'tournerCible',
      cible,
      de: de.map(depouillerDegres) as [Expression, Expression, Expression],
      vers: vers.map(depouillerDegres) as [Expression, Expression, Expression],
      courbe,
      ligne,
    };
  }

  // P9 : regler focale a F millimetres [et ouverture a O]
  if (v === 'regler') {
    flux.avancer();
    if (!estLeMot(flux.actuel(), 'focale')) {
      throw new ErreurSyntaxique(`on écrit : ${EXEMPLES_SEQUENCES.reglerFocale}`, ligne);
    }
    flux.avancer();
    if (!accepterA(flux)) {
      throw new ErreurSyntaxique(`il manque « a » et la focale en millimètres : ${EXEMPLES_SEQUENCES.reglerFocale}`, ligne);
    }
    const focale = sansUnite(flux, lireExpr, MILLIMETRES, EXEMPLES_SEQUENCES.reglerFocale, ligne);
    let ouverture: Expression | undefined;
    if (flux.accepter('MOT_CLE', 'et')) {
      if (!estLeMot(flux.actuel(), 'ouverture')) {
        throw new ErreurSyntaxique(`après « et », on règle l’ouverture : ${EXEMPLES_SEQUENCES.reglerFocale}`, ligne);
      }
      flux.avancer();
      accepterA(flux);
      if (!valeurSuit(flux.actuel())) {
        throw new ErreurSyntaxique(`il manque la valeur de l’ouverture : ${EXEMPLES_SEQUENCES.reglerFocale}`, ligne);
      }
      ouverture = lireExpr(flux);
    }
    verifierFinDeLigne(flux, EXEMPLES_SEQUENCES.reglerFocale, ligne);
    return { genre: 'reglerFocale', focale, ...(ouverture ? { ouverture } : {}), ligne };
  }

  // P9 : animer focale | animer heure du ciel | animer exposition | animer mise au point
  if (v === 'animer') {
    flux.avancer();
    const cible = mot(flux.actuel());
    if (cible === 'focale') {
      flux.avancer();
      if (!flux.accepterLiaison('de')) throw new ErreurSyntaxique(`on écrit : ${EXEMPLES_SEQUENCES.animerFocale}`, ligne);
      const d = sansUnite(flux, lireExpr, MILLIMETRES, EXEMPLES_SEQUENCES.animerFocale, ligne);
      if (!flux.accepter('MOT_CLE', 'vers')) throw new ErreurSyntaxique(`il manque « vers » et la focale finale : ${EXEMPLES_SEQUENCES.animerFocale}`, ligne);
      const f = sansUnite(flux, lireExpr, MILLIMETRES, EXEMPLES_SEQUENCES.animerFocale, ligne);
      verifierFinDeLigne(flux, EXEMPLES_SEQUENCES.animerFocale, ligne);
      return { genre: 'animerFocale', debut: d, fin: f, ligne };
    }
    if (cible === 'heure') {
      flux.avancer();
      if (!estLeMot(flux.actuel(), 'ciel')) throw new ErreurSyntaxique(`on écrit : ${EXEMPLES_SEQUENCES.animerHeure}`, ligne);
      flux.avancer();
      if (!flux.accepterLiaison('de')) throw new ErreurSyntaxique(`on écrit : ${EXEMPLES_SEQUENCES.animerHeure}`, ligne);
      if (!valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`il manque l’heure de départ : ${EXEMPLES_SEQUENCES.animerHeure}`, ligne);
      const d = lireExpr(flux);
      if (!flux.accepter('MOT_CLE', 'vers') || !valeurSuit(flux.actuel())) {
        throw new ErreurSyntaxique(`il manque « vers » et l’heure d’arrivée : ${EXEMPLES_SEQUENCES.animerHeure}`, ligne);
      }
      const f = lireExpr(flux);
      verifierFinDeLigne(flux, EXEMPLES_SEQUENCES.animerHeure, ligne);
      return { genre: 'animerHeure', debut: d, fin: f, ligne };
    }
    if (cible === 'exposition') {
      flux.avancer();
      if (!flux.accepterLiaison('de')) throw new ErreurSyntaxique(`on écrit : ${EXEMPLES_SEQUENCES.animerExposition}`, ligne);
      if (!valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`il manque l’exposition de départ : ${EXEMPLES_SEQUENCES.animerExposition}`, ligne);
      const d = lireExpr(flux);
      if (!flux.accepter('MOT_CLE', 'vers') || !valeurSuit(flux.actuel())) {
        throw new ErreurSyntaxique(`il manque « vers » et l’exposition d’arrivée : ${EXEMPLES_SEQUENCES.animerExposition}`, ligne);
      }
      const f = lireExpr(flux);
      verifierFinDeLigne(flux, EXEMPLES_SEQUENCES.animerExposition, ligne);
      return { genre: 'animerExposition', debut: d, fin: f, ligne };
    }
    if (cible === 'mise' && estLeMot(flux.regarder(1), 'point')) {
      flux.avancer();
      flux.avancer();
      if (!flux.accepterLiaison('de')) throw new ErreurSyntaxique(`on écrit : ${EXEMPLES_SEQUENCES.animerMiseAuPoint}`, ligne);
      const d = sansUnite(flux, lireExpr, METRES, EXEMPLES_SEQUENCES.animerMiseAuPoint, ligne);
      if (!flux.accepter('MOT_CLE', 'vers')) throw new ErreurSyntaxique(`il manque « vers » et la distance d’arrivée : ${EXEMPLES_SEQUENCES.animerMiseAuPoint}`, ligne);
      const f = sansUnite(flux, lireExpr, METRES, EXEMPLES_SEQUENCES.animerMiseAuPoint, ligne);
      verifierFinDeLigne(flux, EXEMPLES_SEQUENCES.animerMiseAuPoint, ligne);
      return { genre: 'animerMiseAuPoint', debut: d, fin: f, ligne };
    }
    throw new ErreurSyntaxique(
      `dans un plan, on anime : focale, heure du ciel, exposition ou mise au point. Par exemple : ${EXEMPLES_SEQUENCES.animerHeure}`,
      ligne,
    );
  }

  // P9 : mise au point sur cible
  if (v === 'mise' && estLeMot(flux.regarder(1), 'point')) {
    flux.avancer();
    flux.avancer();
    if (!flux.accepter('MOT_CLE', 'sur') && !(estLeMot(flux.actuel(), 'sur') && flux.avancer())) {
      throw new ErreurSyntaxique(`on écrit : ${EXEMPLES_SEQUENCES.miseAuPointFiche}`, ligne);
    }
    const cible = lireFiche(flux, EXEMPLES_SEQUENCES.miseAuPointFiche, ligne);
    verifierFinDeLigne(flux, EXEMPLES_SEQUENCES.miseAuPointFiche, ligne);
    return { genre: 'miseAuPointFiche', cible, ligne };
  }

  // P10 : jouer animation "nom" sur cible [a T secondes] [sans boucle] [et vitesse V]
  if (v === 'jouer') {
    flux.avancer();
    if (!estLeMot(flux.actuel(), 'animation')) {
      throw new ErreurSyntaxique(`dans un plan, on écrit : ${EXEMPLES_SEQUENCES.jouerAnimation}`, ligne);
    }
    flux.avancer();
    if (flux.actuel().type !== 'CHAINE') {
      throw new ErreurSyntaxique(`le nom de l’animation s’écrit entre guillemets : ${EXEMPLES_SEQUENCES.jouerAnimation}`, ligne);
    }
    const nom = flux.avancer().valeur;
    if (!flux.accepter('MOT_CLE', 'sur') && !(estLeMot(flux.actuel(), 'sur') && flux.avancer())) {
      throw new ErreurSyntaxique(`précisez la cible après « sur » : ${EXEMPLES_SEQUENCES.jouerAnimation}`, ligne);
    }
    const cible = lireFiche(flux, EXEMPLES_SEQUENCES.jouerAnimation, ligne);
    let instant: Expression | undefined;
    let sansBoucle: true | undefined;
    let vitesse: Expression | undefined;
    for (;;) {
      if (accepterA(flux)) {
        instant = sansUnite(flux, lireExpr, SECONDES, EXEMPLES_SEQUENCES.jouerAnimation, ligne);
        continue;
      }
      if (estLeMot(flux.actuel(), 'sans') && estLeMot(flux.regarder(1), 'boucle')) {
        flux.avancer();
        flux.avancer();
        sansBoucle = true;
        continue;
      }
      if ((flux.accepter('MOT_CLE', 'et') || flux.accepter('MOT_CLE', 'avec')) && estLeMot(flux.actuel(), 'vitesse')) {
        flux.avancer();
        if (!valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`il manque la vitesse de l’animation : ${EXEMPLES_SEQUENCES.jouerAnimation}`, ligne);
        vitesse = lireExpr(flux);
        continue;
      }
      if (estLeMot(flux.actuel(), 'vitesse')) {
        flux.avancer();
        if (!valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`il manque la vitesse de l’animation : ${EXEMPLES_SEQUENCES.jouerAnimation}`, ligne);
        vitesse = lireExpr(flux);
        continue;
      }
      break;
    }
    verifierFinDeLigne(flux, EXEMPLES_SEQUENCES.jouerAnimation, ligne);
    return { genre: 'jouerAnimation', nom, cible, ...(instant ? { instant } : {}), ...(sansBoucle ? { sansBoucle } : {}), ...(vitesse ? { vitesse } : {}), ligne };
  }

  // P11 : fondu depuis noir pendant S seconde(s) | fondu vers noir pendant S seconde(s)
  if (v === 'fondu') {
    flux.avancer();
    let genre: 'fonduDepuisNoir' | 'fonduVersNoir';
    if (flux.accepter('MOT_CLE', 'depuis') || (estLeMot(flux.actuel(), 'depuis') && flux.avancer())) {
      genre = 'fonduDepuisNoir';
    } else if (flux.accepter('MOT_CLE', 'vers') || (estLeMot(flux.actuel(), 'vers') && flux.avancer())) {
      genre = 'fonduVersNoir';
    } else {
      throw new ErreurSyntaxique(`un fondu s’écrit « fondu depuis noir pendant … » ou « fondu vers noir pendant … » : ${EXEMPLES_SEQUENCES.fonduDepuis}`, ligne);
    }
    if (!estLeMot(flux.actuel(), 'noir')) {
      throw new ErreurSyntaxique(`on écrit : ${genre === 'fonduDepuisNoir' ? EXEMPLES_SEQUENCES.fonduDepuis : EXEMPLES_SEQUENCES.fonduVers}`, ligne);
    }
    flux.avancer();
    if (!estLeMot(flux.actuel(), 'pendant')) {
      throw new ErreurSyntaxique(`précisez la durée après « pendant » : ${genre === 'fonduDepuisNoir' ? EXEMPLES_SEQUENCES.fonduDepuis : EXEMPLES_SEQUENCES.fonduVers}`, ligne);
    }
    flux.avancer();
    const duree = sansUnite(flux, lireExpr, SECONDES, EXEMPLES_SEQUENCES.fonduDepuis, ligne);
    verifierFinDeLigne(flux, EXEMPLES_SEQUENCES.fonduDepuis, ligne);
    return { genre, duree, ligne };
  }

  throw new ErreurSyntaxique(
    `« ${t.original ?? t.valeur} » ne va pas dans un plan. On y écrit : deplacer camera, tourner camera, regler focale, animer, mise au point, deplacer, tourner, jouer animation ou fondu.`,
    ligne,
  );
}
