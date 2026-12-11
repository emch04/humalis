/**
 * L'analyse syntaxique des jeux (plan 2026-12-01-jeux-et-gpu, phrases validées le 1er décembre) :
 *
 *     scene "terrain" de 800 par 600 avec description "Le terrain" et fond "#101820" :
 *         rectangle a x, y de 100 par 12 avec couleur blanc
 *         cercle a x, y de rayon 8 avec couleur "#FFD23F" et opacite 0,5
 *         ligne de 0, 300 a 800, 300 avec couleur gris
 *         image "heros.png" a x, y de 32 par 32 avec case etape sur 4 et rotation 30 degres
 *         texte "Perdu !" a 330, 300 avec couleur blanc et taille grande
 *     a chaque image tant que en_jeu est vrai : …
 *     jouer le son "rebond.wav" avec volume 0,5
 *     jouer la musique "theme.mp3" en boucle
 *     arreter la musique
 *
 * et les valeurs : « la touche "gauche" est enfoncee », « le bouton "a" de la manette 2 est enfonce »,
 * « axe horizontal de la manette », « l'utilisateur touche "terrain" », « balle touche raquette »,
 * « briques qui touchent balle », « briques qui ne touchent pas balle ».
 *
 * Aucun de ces mots n'est réservé : ils ne comptent qu'à leur place. Les petits mots (« a », « de »,
 * « la », « le », « l' ») sont écartés par le lexer ; on les retrouve avec `liaisonAvant`.
 */
import type { Token } from '../lexer/types.js';
import { normaliser } from '../lexer/motsCles.js';
import type { FluxTokens } from './fluxTokens.js';
import { ErreurSyntaxique } from './erreurs.js';
import type { Comparaison, Evenement, Expression, Instruction } from './ast.js';
import type { SurCarteGraphique } from './ast-gpu.js';
import { BOUTONS_MANETTE, type BoutonManette, type FormeScene, type GenreForme, type MesuresScene, type MouvementJeu, type Scene, type SonJeu, type ValeurJeu } from './ast-jeux.js';
import type { Boucle } from './ast.js';
import type { GenreForme3d } from './ast-jeux.js';
import { analyserForme3d, analyserMateriau, analyserPhysique, analyserTourner, analyserValeurPhysique, estPhysique, estScene3d } from './jeux3d.js';
import { analyserFormeAtmosphere } from './atmosphere.js';
import { analyserFormeTerrain, analyserValeurTerrain } from './terrain.js';
import { analyserFormeInstances } from './instances.js';
import { analyserFormeSon } from './son3d.js';
import { analyserComparaisonZone, analyserFormeZone, analyserValeurRepere } from './zones.js';
import { analyserParDessus, analyserVueDessus, estParDessus, estVueDessus } from './par-dessus.js';
import { analyserFormeNavigation, analyserValeurChemin } from './navigation3d.js';
import { estLeMot } from './miseEnPage.js';
import { commenceUneValeur } from './elements.js';
import { analyserEtalonnage, analyserRenduRealiste, estEtalonnage, estRenduRealiste } from './rendu-realiste.js';
import { analyserLumiereIndirecte, estLumiereIndirecte } from './rendu-r3.js';
import { analyserVent, estVent } from './rendu-r4.js';
import { analyserJouerSequence, analyserSequence, estJouerSequence, estSequence } from './sequences.js';
import { COULEURS_NOMMEES } from './styleHumalis.js';

/** Ce que le parser prête aux jeux. */
export interface OutilsJeux {
  bloc(flux: FluxTokens): Instruction[];
  expression(flux: FluxTokens): Expression;
  comparaison(flux: FluxTokens): Comparaison;
}

/** Plus que 0 pendant la lecture du corps d'une scène : « rectangle », « cercle », « ligne de » y sont des formes. */
let profondeurScene = 0;
/** Plus que 0 dans une scène 3d (niveau 3) : « cube », « camera a … regardant », « lumiere » y sont des formes. */
let profondeur3d = 0;

/** La 3D emprunte au parser ses valeurs, ses blocs et la lecture d'une couleur. */
const outils3d = (outils: OutilsJeux) => ({
  expression: outils.expression,
  couleur: (flux: FluxTokens) => lireCouleur(flux, outils),
  bloc: (flux: FluxTokens) => {
    profondeur3d++;
    try { return outils.bloc(flux); } finally { profondeur3d--; }
  },
});

const valeurSuit = (token: Token): boolean => commenceUneValeur(token) || (token.type === 'PONCTUATION' && (token.valeur === '(' || token.valeur === '-'));
const mot = (token: Token): string => normaliser(token.original ?? token.valeur);
const finDeLigne = (token: Token): boolean => token.type === 'FIN_LIGNE' || token.type === 'FIN_FICHIER' || token.type === 'DEDENT' || token.type === 'INDENT';

// ─── Les instructions ─────────────────────────────────────────────────────

/** Une phrase des jeux en tête de ligne, ou undefined. */
export function analyserInstructionJeu(flux: FluxTokens, outils: OutilsJeux): Instruction | undefined {
  const token = flux.actuel();
  // L'interface par-dessus une scène (I1, I3) : lue partout, l'analyse dit où elle va.
  if (estParDessus(flux)) return analyserParDessus(flux, (f) => blocParDessus(f, outils));
  if (estVueDessus(flux)) return analyserVueDessus(flux, outils.expression);
  // Niveau 6 (phrase 59) : « montrer les mesures de la scene » (lue partout, l'analyse dit où elle va).
  if (token.type === 'MOT_CLE' && token.valeur === 'montrer' && estLeMot(flux.regarder(1), 'mesures') && estLeMot(flux.regarder(2), 'scene') && flux.regarder(1).ligne === token.ligne && flux.regarder(2).ligne === token.ligne) {
    flux.avancer();
    flux.avancer();
    flux.avancer();
    if (!finDeLigne(flux.actuel())) {
      const lu = flux.actuel();
      throw new ErreurSyntaxique(`« ${lu.original ?? lu.valeur} » est de trop ; on écrit : montrer les mesures de la scene`, token.ligne);
    }
    return { type: 'MesuresScene', ligne: token.ligne } satisfies MesuresScene;
  }
  // Palier R2 du rendu réaliste (phrases 63, 64 et 66) : des lignes de la scène 3d (l'analyse dit où elles vont).
  if (estRenduRealiste(flux)) return analyserRenduRealiste(flux, outils.expression);
  if (estEtalonnage(flux, profondeur3d > 0)) return analyserEtalonnage(flux, outils.expression);
  // Palier R3 (phrase 67) : « lumiere indirecte [qui suit le soleil] », une ligne de la scène 3d.
  if (estLumiereIndirecte(flux)) return analyserLumiereIndirecte(flux);
  // Palier R4 (phrase 72) : « vent venant de 1, 0, 0,3 avec force 0,4 », une ligne de la scène 3d.
  if (estVent(flux)) return analyserVent(flux, outils.expression);
  if (profondeurParDessus > 0) refuserFormeParDessus(flux);
  if (estLeMot(token, 'scene') && (flux.regarder(1).type === 'CHAINE' || estScene3d(flux))) return analyserScene(flux, outils);
  // Zone 8 (P4 à P12) : bloc « sequence "…" … : » et « jouer la sequence "…" ».
  if (estSequence(flux)) return analyserSequence(flux, outils.expression);
  if (estJouerSequence(flux)) return analyserJouerSequence(flux);
  // Le niveau 3 : un matériau, « tourner la camera de … ».
  if (estLeMot(token, 'materiau') && flux.regarder(1).type === 'CHAINE') return analyserMateriau(flux, outils3d(outils));
  if (estLeMot(token, 'tourner') && estLeMot(flux.regarder(1), 'camera')) return analyserTourner(flux, outils3d(outils));
  // « a chaque image : » (« a » est un petit mot, écarté).
  if (estLeMot(token, 'chaque') && flux.liaisonAvant()?.valeur === 'a' && estLeMot(flux.regarder(1), 'image')) return analyserChaqueImage(flux, outils);
  if (estLeMot(token, 'jouer') && (estLeMot(flux.regarder(1), 'son') || estLeMot(flux.regarder(1), 'musique')) && flux.regarder(2).type === 'CHAINE') return analyserJouer(flux, outils);
  if (estLeMot(token, 'arreter') && estLeMot(flux.regarder(1), 'musique') && finDeLigne(flux.regarder(2))) {
    flux.avancer();
    flux.avancer();
    return { type: 'SonJeu', operation: 'arreterMusique', ligne: token.ligne } satisfies SonJeu;
  }
  // Le niveau 4 : la physique (pousser, appliquer une force, conduire, deplacer … de x, y, z).
  if (estPhysique(flux)) return analyserPhysique(flux, outils3d(outils));
  // Le niveau 2 (plan 2026-12-01-jeux-niveaux-2-3).
  if (estLeMot(token, 'deplacer') && ligneContient(flux, 'traverser')) return analyserDeplacer(flux, outils);
  if (estLeMot(token, 'rebondir') && ligneContient(flux, 'sur')) return analyserRebondir(flux, outils);
  if (estLeMot(token, 'faire') && estLeMot(flux.regarder(1), 'vibrer')) return analyserVibrer(flux, outils);
  if (estLeMot(token, 'pour') && estLeMot(flux.regarder(1), 'chaque') && flux.regarder(2).type === 'IDENTIFIANT' && estLeMot(flux.regarder(3), 'sur') && flux.regarder(4).type === 'CHAINE') {
    return analyserDoigts(flux, outils);
  }
  // Dans une scène 3d, une forme 2d est lue aussi : l'analyse dit alors qu'elle se dessine dans une scène 2d.
  if (profondeur3d > 0) return analyserForme3d(flux, outils3d(outils)) ?? analyserForme(flux, outils);
  if (profondeurScene > 0) return analyserForme(flux, outils) ?? analyserFormeAtmosphere(flux, outils3d(outils)) ?? analyserFormeTerrain(flux, outils3d(outils)) ?? analyserFormeInstances(flux, outils3d(outils)) ?? analyserFormeZone(flux, outils3d(outils)) ?? analyserFormeNavigation(flux, outils3d(outils)) ?? analyserFormeSon(flux, outils3d(outils));
  return undefined;
}

/**
 * Le bloc de « par-dessus la scene : » : des éléments de page ordinaires, pas des formes. Les profondeurs de la scène
 * repassent à 0 le temps du bloc (« texte "…" » y est l'élément de page), puis reprennent.
 */
function blocParDessus(flux: FluxTokens, outils: OutilsJeux): Instruction[] {
  const scene = profondeurScene;
  const troisD = profondeur3d;
  profondeurScene = 0;
  profondeur3d = 0;
  profondeurParDessus++;
  try {
    return outils.bloc(flux);
  } finally {
    profondeurScene = scene;
    profondeur3d = troisD;
    profondeurParDessus--;
  }
}

/** Plus que 0 dans « par-dessus la scene : » : une forme de scène y est refusée tout de suite, clairement. */
let profondeurParDessus = 0;

/** Les formes qui ne sont pas aussi des éléments de page (« texte » et « image » le sont). */
const FORMES_SEULES = new Set(['rectangle', 'cercle', 'camera', 'tuiles', 'animation', 'particules', 'cube', 'sphere', 'plan', 'modele', 'modeles', 'lumiere', 'soleil', 'ciel', 'brouillard', 'terrain', 'zone', 'morceau', 'vehicule', 'personnage']);

function refuserFormeParDessus(flux: FluxTokens): void {
  const t = flux.actuel();
  const nom = mot(t);
  if (FORMES_SEULES.has(nom) || (nom === 'ligne' && flux.liaisonA(1)?.valeur === 'de')) {
    throw new ErreurSyntaxique(`« ${nom} » se dessine dans la scène, hors de « par-dessus la scene » : ce bloc pose des éléments de page (texte, bouton, image, icone, progression…) à leur place, et la vue de dessus.`, t.ligne);
  }
}

/** Vrai si ce mot vient plus loin sur la ligne en cours. */
function ligneContient(flux: FluxTokens, cherche: string): boolean {
  for (let i = 1; ; i++) {
    const t = flux.regarder(i);
    if (finDeLigne(t) || (t.type === 'PONCTUATION' && t.valeur === ':')) return false;
    if (estLeMot(t, cherche)) return true;
  }
}

/** « deplacer heros sans traverser la couche "murs" de "niveau1.tmj" ». */
function analyserDeplacer(flux: FluxTokens, outils: OutilsJeux): MouvementJeu {
  const debut = flux.avancer();
  const exemple = 'deplacer heros sans traverser la couche "murs" de "niveau1.tmj"';
  if (!valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`il manque la fiche à déplacer : ${exemple}`, debut.ligne);
  const objet = outils.expression(flux);
  if (!estLeMot(flux.actuel(), 'sans') || !estLeMot(flux.regarder(1), 'traverser')) throw new ErreurSyntaxique(`on écrit : ${exemple}`, debut.ligne);
  flux.avancer();
  flux.avancer();
  if (!estLeMot(flux.actuel(), 'couche') || flux.regarder(1).type !== 'CHAINE') throw new ErreurSyntaxique(`il manque la couche des murs, entre guillemets : ${exemple}`, debut.ligne);
  flux.avancer();
  const couche = flux.avancer().valeur;
  flux.accepterLiaison('de');
  if (flux.actuel().type !== 'CHAINE') throw new ErreurSyntaxique(`il manque la carte de Tiled, entre guillemets : ${exemple}`, debut.ligne);
  const fichier = flux.avancer().valeur;
  return { type: 'MouvementJeu', operation: 'deplacer', objet, couche, fichier, ligne: debut.ligne };
}

/** « rebondir balle sur raquette ». */
function analyserRebondir(flux: FluxTokens, outils: OutilsJeux): MouvementJeu {
  const debut = flux.avancer();
  const exemple = 'rebondir balle sur raquette';
  if (!valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`il manque la fiche qui rebondit : ${exemple}`, debut.ligne);
  const objet = outils.expression(flux);
  if (!(flux.accepter('MOT_CLE', 'sur') || (estLeMot(flux.actuel(), 'sur') && flux.avancer()))) throw new ErreurSyntaxique(`on écrit : ${exemple}`, debut.ligne);
  if (!valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`il manque ce sur quoi elle rebondit : ${exemple}`, debut.ligne);
  return { type: 'MouvementJeu', operation: 'rebondir', objet, obstacle: outils.expression(flux), ligne: debut.ligne };
}

/** « faire vibrer la manette 2 pendant 0,2 seconde ». */
function analyserVibrer(flux: FluxTokens, outils: OutilsJeux): SonJeu {
  const debut = flux.avancer();
  flux.avancer();
  const exemple = 'faire vibrer la manette pendant 0,2 seconde';
  if (!estLeMot(flux.actuel(), 'manette')) throw new ErreurSyntaxique(`on fait vibrer une manette : ${exemple}. Pour le téléphone, « vibrer » seul.`, debut.ligne);
  const manette = lireManette(flux);
  if (!estLeMot(flux.actuel(), 'pendant')) throw new ErreurSyntaxique(`il manque la durée : ${exemple}`, debut.ligne);
  flux.avancer();
  return { type: 'SonJeu', operation: 'vibrer', manette, duree: lireSecondes(flux, outils, exemple, debut.ligne), ligne: debut.ligne };
}

/** Ce par quoi diviser une durée pour l'avoir en secondes (une division garde 150 ms = 0,15 exactement). */
const DIVISEURS: Record<string, number> = { milliseconde: 1000, millisecondes: 1000, seconde: 1, secondes: 1 };

/** « 0,2 seconde », « 300 millisecondes », « d secondes » : une durée en secondes. */
function lireSecondes(flux: FluxTokens, outils: OutilsJeux, exemple: string, ligne: number): Expression {
  if (!valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`il manque la durée, un nombre suivi de « seconde » : ${exemple}`, ligne);
  const lue = outils.expression(flux);
  if (lue.type === 'Mesure') {
    const diviseur = DIVISEURS[normaliser(lue.unite)];
    if (diviseur === undefined) throw new ErreurSyntaxique(`une durée se compte en secondes ou en millisecondes : ${exemple}`, ligne);
    return { type: 'Nombre', valeur: lue.valeur / diviseur, ligne: lue.ligne };
  }
  const diviseur = DIVISEURS[mot(flux.actuel())];
  if (diviseur === undefined) throw new ErreurSyntaxique(`il manque l’unité après la durée, seconde ou milliseconde : ${exemple}`, ligne);
  flux.avancer();
  if (diviseur === 1) return lue;
  if (lue.type === 'Nombre') return { type: 'Nombre', valeur: lue.valeur / diviseur, ligne: lue.ligne };
  return { type: 'Calcul', operateur: '/', gauche: lue, droite: { type: 'Nombre', valeur: diviseur, ligne }, ligne };
}

/** « pour chaque doigt sur "niveau" : » : les doigts posés sur la scène, chacun une fiche { x, y }. */
function analyserDoigts(flux: FluxTokens, outils: OutilsJeux): Boucle {
  const debut = flux.avancer();
  flux.avancer();
  const variable = flux.avancer().valeur;
  flux.avancer();
  const scene = flux.avancer().valeur;
  flux.attendre('PONCTUATION', ':', `deux-points à la fin, puis ce qui se passe pour chaque doigt : pour chaque doigt sur "${scene}" :`);
  const liste: ValeurJeu = { type: 'ValeurJeu', operation: 'doigts', scene, ligne: debut.ligne };
  return { type: 'Boucle', variable, liste, corps: outils.bloc(flux), ligne: debut.ligne };
}

function analyserScene(flux: FluxTokens, outils: OutilsJeux): Scene {
  const troisD = estScene3d(flux);
  const debut = flux.avancer();
  if (troisD) {
    flux.avancer();
    flux.avancer();
  }
  const exemple = troisD ? 'scene 3d "garage" de 800 par 600 avec description "Le garage" :' : 'scene "terrain" de 800 par 600 avec description "Le terrain du jeu" :';
  const nom = flux.avancer().valeur;
  if (!flux.accepterLiaison('de') || flux.actuel().type !== 'NOMBRE') throw new ErreurSyntaxique(`une scène a sa taille, en nombres : ${exemple}`, debut.ligne);
  const largeur = Number(flux.avancer().valeur);
  if (!flux.accepter('MOT_CLE', 'par') && !estLeMot(flux.actuel(), 'par')) throw new ErreurSyntaxique(`la largeur et la hauteur sont séparées par « par » : ${exemple}`, debut.ligne);
  if (estLeMot(flux.actuel(), 'par')) flux.avancer();
  if (flux.actuel().type !== 'NOMBRE') throw new ErreurSyntaxique(`la hauteur de la scène est un nombre : ${exemple}`, debut.ligne);
  const hauteur = Number(flux.avancer().valeur);
  const scene: Scene = { type: 'Scene', nom, largeur, hauteur, classes: [], corps: [], ligne: debut.ligne, ...(troisD ? { troisD: true as const } : {}) };
  if (flux.accepter('MOT_CLE', 'avec')) {
    do {
      const option = flux.actuel();
      const nomOption = mot(option);
      if (nomOption === 'description') {
        flux.avancer();
        scene.description = outils.expression(flux);
      } else if (nomOption === 'fond') {
        flux.avancer();
        scene.fond = lireCouleur(flux, outils);
      } else if (nomOption === 'gravite' && troisD) {
        // « avec gravite 9,8 » (niveau 4) : en m/s².
        flux.avancer();
        scene.gravite = outils.expression(flux);
      } else if (option.type === 'MOT_CLE' && option.valeur === 'style') {
        flux.avancer();
        scene.classes.push(...flux.attendre('CHAINE', undefined, 'le nom de la classe CSS entre guillemets').valeur.split(/\s+/).filter(Boolean));
      } else {
        throw new ErreurSyntaxique(`« ${option.original ?? option.valeur} » ne se règle pas sur une scène. Réglages possibles : description, fond, ${troisD ? 'gravite, ' : ''}style.`, option.ligne);
      }
    } while (flux.accepter('MOT_CLE', 'et'));
  }
  flux.attendre('PONCTUATION', ':', `deux-points à la fin de la scène, puis ses formes en dessous : ${exemple}`);
  profondeurScene++;
  if (troisD) profondeur3d++;
  // Une scène 2d dans une scène 3d (ou l'inverse) est refusée par l'analyse ; le compte reprend ici.
  const avant3d = profondeur3d;
  if (!troisD) profondeur3d = 0;
  try {
    scene.corps = outils.bloc(flux);
  } finally {
    profondeurScene--;
    profondeur3d = troisD ? avant3d - 1 : avant3d;
  }
  return scene;
}

function analyserChaqueImage(flux: FluxTokens, outils: OutilsJeux): Evenement {
  const debut = flux.avancer();
  flux.avancer();
  let tantQue: Comparaison | undefined;
  if (estLeMot(flux.actuel(), 'tant') && estLeMot(flux.regarder(1), 'que')) {
    flux.avancer();
    flux.avancer();
    tantQue = outils.comparaison(flux);
  }
  flux.attendre('PONCTUATION', ':', 'deux-points à la fin de « a chaque image », puis ce qui change à chaque image en dessous');
  return { type: 'Evenement', genre: 'image', ...(tantQue ? { tantQue } : {}), corps: outils.bloc(flux), ligne: debut.ligne };
}

function analyserJouer(flux: FluxTokens, outils: OutilsJeux): SonJeu {
  const debut = flux.avancer();
  const musique = estLeMot(flux.avancer(), 'musique');
  const fichier = flux.avancer().valeur;
  const son: SonJeu = { type: 'SonJeu', operation: musique ? 'musique' : 'son', fichier, ligne: debut.ligne };
  for (;;) {
    if (estLeMot(flux.actuel(), 'en') && estLeMot(flux.regarder(1), 'boucle')) {
      if (!musique) throw new ErreurSyntaxique('« en boucle » va avec une musique : jouer la musique "theme.mp3" en boucle. Un son court se joue une fois.', debut.ligne);
      flux.avancer();
      flux.avancer();
      son.boucle = true;
    } else if ((flux.verifier('MOT_CLE', 'avec') || flux.verifier('MOT_CLE', 'et')) && estLeMot(flux.regarder(1), 'volume')) {
      flux.avancer();
      flux.avancer();
      son.volume = outils.expression(flux);
    } else if (estLeMot(flux.actuel(), 'depuis') && !musique) {
      // « jouer le son "moteur.wav" depuis voiture » (niveau 3) : le son vient de cette fiche.
      flux.avancer();
      if (!valeurSuit(flux.actuel())) throw new ErreurSyntaxique('il manque la fiche d’où vient le son : jouer le son "moteur.wav" depuis voiture', debut.ligne);
      son.depuis = outils.expression(flux);
    } else break;
  }
  return son;
}

/** Une couleur : « "#e63946" », un nom (« rouge », lu tout de suite en "#c62828"), ou une valeur (« b.couleur »). */
function lireCouleur(flux: FluxTokens, outils: OutilsJeux): Expression {
  const token = flux.actuel();
  // Un nom (« rouge ») ou un nom entre guillemets (« "orange" ») : lu tout de suite en "#rrggbb".
  const nommee = token.type === 'IDENTIFIANT' || token.type === 'MOT_CLE' ? COULEURS_NOMMEES[mot(token)] : token.type === 'CHAINE' ? COULEURS_NOMMEES[normaliser(token.valeur.trim())] : undefined;
  if (nommee && nommee !== 'transparent') {
    flux.avancer();
    return { type: 'Chaine', parties: [{ type: 'texte', valeur: nommee }], ligne: token.ligne };
  }
  if (!valeurSuit(token)) throw new ErreurSyntaxique('il manque la couleur : avec couleur "#e63946", ou un nom (bleu, rouge, vert, jaune, orange, violet, rose, gris, noir, blanc)', token.ligne);
  return outils.expression(flux);
}

type GenreForme2d = Exclude<GenreForme, GenreForme3d | 'dessus'>;
const FORMES: GenreForme2d[] = ['rectangle', 'cercle', 'ligne', 'image', 'texte', 'camera', 'tuiles', 'animation', 'particules'];
const EXEMPLES: Record<GenreForme2d, string> = {
  rectangle: 'rectangle a x, y de 40 par 10',
  cercle: 'cercle a x, y de rayon 8',
  ligne: 'ligne de 0, 0 a 100, 50',
  image: 'image "heros.png" a x, y de 32 par 32',
  texte: 'texte "Points" a 20, 30',
  camera: 'camera qui suit heros dans un monde de 4000 par 600',
  tuiles: 'tuiles "niveau1.tmj" a 0, 0',
  animation: 'animation "heros.png" a x, y de 32 par 32 avec cases 1 a 6 a 12 images par seconde',
  particules: 'particules a x, y avec couleur "orange" et nombre 40 et duree 0,5 seconde',
};

/** Dans une scène : une forme, ou undefined pour les autres lignes (pour chaque, si, variable…). */
function analyserForme(flux: FluxTokens, outils: OutilsJeux): FormeScene | undefined {
  const token = flux.actuel();
  const genre = FORMES.find((g) => estLeMot(token, g));
  if (!genre) return undefined;
  if (genre === 'camera') return analyserCamera(flux, outils);
  if (genre === 'tuiles') {
    flux.avancer();
    if (flux.actuel().type !== 'CHAINE') throw new ErreurSyntaxique(`la carte de Tiled s'écrit entre guillemets, en toutes lettres : ${EXEMPLES.tuiles}`, token.ligne);
    const fichier = flux.avancer().valeur;
    if (flux.liaisonAvant()?.valeur !== 'a') throw new ErreurSyntaxique(`les tuiles ont leur place, après « a » : ${EXEMPLES.tuiles}`, token.ligne);
    const [x, y] = lirePoint(flux, outils, EXEMPLES.tuiles, token.ligne);
    return { type: 'FormeScene', genre, fichier, x, y, ligne: token.ligne };
  }
  // « ligne de … » : une forme ; « ligne : » reste un bloc de mise en page (refusé ensuite dans une scène).
  if (genre === 'ligne' && flux.liaisonA(1)?.valeur !== 'de') return undefined;
  if (genre !== 'ligne' && genre !== 'image' && genre !== 'texte' && genre !== 'animation' && flux.liaisonA(1)?.valeur !== 'a') {
    throw new ErreurSyntaxique(`une forme a sa place, après « a » : ${EXEMPLES[genre]}`, token.ligne);
  }
  flux.avancer();
  const exemple = EXEMPLES[genre];
  const forme: Partial<FormeScene> & { type: 'FormeScene'; genre: GenreForme; ligne: number } = { type: 'FormeScene', genre, ligne: token.ligne };
  if (genre === 'image' || genre === 'texte' || genre === 'animation') {
    if (!valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`il manque ${genre === 'texte' ? 'le texte' : 'le fichier de l’image'} : ${exemple}`, token.ligne);
    forme.contenu = outils.expression(flux);
    if (flux.liaisonAvant()?.valeur !== 'a') throw new ErreurSyntaxique(`une forme a sa place, après « a » : ${exemple}`, token.ligne);
  }
  const [x, y] = lirePoint(flux, outils, exemple, token.ligne);
  forme.x = x;
  forme.y = y;
  if (genre === 'ligne') {
    if (flux.liaisonAvant()?.valeur !== 'a') throw new ErreurSyntaxique(`une ligne va d'un point à un autre : ${exemple}`, token.ligne);
    [forme.x2, forme.y2] = lirePoint(flux, outils, exemple, token.ligne);
  } else if (genre === 'cercle') {
    if (!flux.accepterLiaison('de') || !estLeMot(flux.actuel(), 'rayon')) throw new ErreurSyntaxique(`un cercle a son rayon : ${exemple}`, token.ligne);
    flux.avancer();
    forme.rayon = outils.expression(flux);
  } else if (genre === 'rectangle' || genre === 'image' || genre === 'animation') {
    if (!flux.accepterLiaison('de') || !valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`${genre === 'rectangle' ? 'un rectangle' : 'une image'} a sa taille : ${exemple}`, token.ligne);
    forme.largeur = outils.expression(flux);
    if (!flux.accepter('MOT_CLE', 'par')) {
      if (!estLeMot(flux.actuel(), 'par')) throw new ErreurSyntaxique(`la largeur et la hauteur sont séparées par « par » : ${exemple}`, token.ligne);
      flux.avancer();
    }
    forme.hauteur = outils.expression(flux);
  }
  if (flux.accepter('MOT_CLE', 'avec')) {
    do lireOptionForme(flux, outils, forme, exemple);
    while (flux.accepter('MOT_CLE', 'et'));
  }
  if (genre === 'animation' && !forme.cases) throw new ErreurSyntaxique(`une animation dit ses cases et sa vitesse : ${exemple}`, token.ligne);
  return forme as FormeScene;
}

/** « camera qui suit heros dans un monde de 4000 par 600 avec zoom 2 ». */
function analyserCamera(flux: FluxTokens, outils: OutilsJeux): FormeScene {
  const debut = flux.avancer();
  const exemple = EXEMPLES.camera;
  if (!estLeMot(flux.actuel(), 'qui') || !estLeMot(flux.regarder(1), 'suit')) throw new ErreurSyntaxique(`on écrit : ${exemple}`, debut.ligne);
  flux.avancer();
  flux.avancer();
  if (!valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`il manque la fiche suivie : ${exemple}`, debut.ligne);
  const suivi = outils.expression(flux);
  if (!(flux.accepter('MOT_CLE', 'dans') || (estLeMot(flux.actuel(), 'dans') && flux.avancer()))) throw new ErreurSyntaxique(`la caméra dit la taille du monde : ${exemple}`, debut.ligne);
  if (estLeMot(flux.actuel(), 'un')) flux.avancer();
  if (!estLeMot(flux.actuel(), 'monde')) throw new ErreurSyntaxique(`la caméra dit la taille du monde : ${exemple}`, debut.ligne);
  flux.avancer();
  if (!flux.accepterLiaison('de') || !valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`le monde a sa taille : ${exemple}`, debut.ligne);
  const mondeLargeur = outils.expression(flux);
  if (!flux.accepter('MOT_CLE', 'par')) {
    if (!estLeMot(flux.actuel(), 'par')) throw new ErreurSyntaxique(`la largeur et la hauteur du monde sont séparées par « par » : ${exemple}`, debut.ligne);
    flux.avancer();
  }
  const mondeHauteur = outils.expression(flux);
  const camera: FormeScene = { type: 'FormeScene', genre: 'camera', x: { type: 'Nombre', valeur: 0, ligne: debut.ligne }, y: { type: 'Nombre', valeur: 0, ligne: debut.ligne }, suivi, mondeLargeur, mondeHauteur, ligne: debut.ligne };
  if (flux.accepter('MOT_CLE', 'avec')) {
    if (!estLeMot(flux.actuel(), 'zoom')) throw new ErreurSyntaxique(`une caméra se règle avec son zoom : ${exemple} avec zoom 2`, debut.ligne);
    flux.avancer();
    camera.zoom = outils.expression(flux);
  }
  return camera;
}

/** « x, y » : deux valeurs séparées par une virgule (le petit mot « a » ou « de » qui les précède est déjà lu). */
function lirePoint(flux: FluxTokens, outils: OutilsJeux, exemple: string, ligne: number): [Expression, Expression] {
  flux.accepterLiaison('a');
  flux.accepterLiaison('de');
  if (!valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`il manque la place, deux nombres séparés par une virgule : ${exemple}`, ligne);
  const x = outils.expression(flux);
  if (!flux.accepter('PONCTUATION', ',')) throw new ErreurSyntaxique(`la place s'écrit avec deux nombres séparés par une virgule et une espace : ${exemple}`, ligne);
  return [x, outils.expression(flux)];
}

const TAILLES = ['petite', 'normale', 'grande', 'tres_grande'] as const;

function lireOptionForme(flux: FluxTokens, outils: OutilsJeux, forme: Partial<FormeScene> & { genre: GenreForme }, exemple: string): void {
  const option = flux.actuel();
  const nom = mot(option);
  const possibles =
    forme.genre === 'particules'
      ? 'couleur, nombre, duree'
      : forme.genre === 'animation'
        ? 'cases, rotation, opacite'
        : `couleur, rotation, opacite${forme.genre === 'image' ? ', case' : ''}${forme.genre === 'texte' ? ', taille' : ''}`;
  if (forme.genre === 'particules' && (nom === 'nombre' || nom === 'duree')) {
    flux.avancer();
    if (nom === 'nombre') forme.nombre = outils.expression(flux);
    else forme.duree = lireSecondes(flux, outils, exemple, option.ligne);
  } else if (forme.genre === 'animation' && nom === 'cases') {
    // « cases 1 a 6 a 12 images par seconde » (les « a » sont écartés).
    flux.avancer();
    const exempleCases = 'avec cases 1 a 6 a 12 images par seconde';
    const debut = outils.expression(flux);
    if (flux.liaisonAvant()?.valeur !== 'a' || !valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`on écrit : ${exempleCases} (la première case, la dernière, puis la vitesse)`, option.ligne);
    const fin = outils.expression(flux);
    if (flux.liaisonAvant()?.valeur !== 'a' || !valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`il manque la vitesse : ${exempleCases}`, option.ligne);
    const vitesse = outils.expression(flux);
    if (!estLeMot(flux.actuel(), 'images') || !(estLeMot(flux.regarder(1), 'par') || (flux.regarder(1).type === 'MOT_CLE' && flux.regarder(1).valeur === 'par')) || !estLeMot(flux.regarder(2), 'seconde')) {
      throw new ErreurSyntaxique(`la vitesse se compte en images par seconde : ${exempleCases}`, option.ligne);
    }
    flux.avancer();
    flux.avancer();
    flux.avancer();
    forme.cases = { debut, fin, vitesse };
  } else if (nom === 'couleur') {
    if (forme.genre === 'image' || forme.genre === 'animation') throw new ErreurSyntaxique('une image garde ses couleurs : retirez « couleur ».', option.ligne);
    flux.avancer();
    forme.couleur = lireCouleur(flux, outils);
  } else if (nom === 'rotation' && forme.genre !== 'particules') {
    flux.avancer();
    forme.rotation = outils.expression(flux);
  } else if (nom === 'opacite' && forme.genre !== 'particules') {
    flux.avancer();
    forme.opacite = outils.expression(flux);
  } else if (nom === 'case' && forme.genre === 'image') {
    flux.avancer();
    const numero = outils.expression(flux);
    if (!flux.accepter('MOT_CLE', 'sur') && !(estLeMot(flux.actuel(), 'sur') && flux.avancer())) throw new ErreurSyntaxique('on écrit : avec case etape sur 4 (la case montrée, puis le nombre de cases de la planche)', option.ligne);
    const total = flux.actuel();
    if (total.type !== 'NOMBRE' || !Number.isInteger(Number(total.valeur)) || Number(total.valeur) < 1) throw new ErreurSyntaxique('le nombre de cases de la planche est un entier écrit : avec case etape sur 4', option.ligne);
    flux.avancer();
    forme.case = { numero, total: Number(total.valeur) };
  } else if (nom === 'taille' && forme.genre === 'texte') {
    flux.avancer();
    const valeur = mot(flux.actuel()).replace(/^(petit|normal|grand|tres_grand)$/, '$1e') as (typeof TAILLES)[number];
    if (!TAILLES.includes(valeur)) throw new ErreurSyntaxique('la taille d’un texte de scène : petite, normale, grande ou tres_grande', option.ligne);
    flux.avancer();
    forme.taille = valeur;
  } else {
    const article = forme.genre === 'particules' ? 'des' : forme.genre === 'image' || forme.genre === 'ligne' || forme.genre === 'animation' ? 'une' : 'un';
    throw new ErreurSyntaxique(`« ${option.original ?? option.valeur} » ne se règle pas sur ${article} ${forme.genre}. Réglages possibles : ${possibles}. Par exemple : ${exemple}`, option.ligne);
  }
}

// ─── Les valeurs ──────────────────────────────────────────────────────────

/** « manette 2 » (le « de la » est écarté) : le numéro de la manette, 1 sans numéro. */
function lireManette(flux: FluxTokens): number {
  flux.avancer();
  const numero = flux.actuel();
  if (numero.type !== 'NOMBRE' || numero.ligne !== flux.regarder(-1).ligne) return 1;
  const n = Number(numero.valeur);
  if (!Number.isInteger(n) || n < 1 || n > 4) throw new ErreurSyntaxique('les manettes sont numérotées de 1 à 4 : axe horizontal de la manette 2', numero.ligne);
  flux.avancer();
  return n;
}

/** « axe horizontal de la manette [2] » : une valeur, ou undefined. */
export function analyserValeurJeu(flux: FluxTokens, expression?: (flux: FluxTokens) => Expression): Expression | undefined {
  const token = flux.actuel();
  const repere = analyserValeurRepere(flux);
  if (repere) return repere;
  // Le niveau 4 : « vitesse de caisse », « ce que touche le rayon depuis … ».
  if (expression) {
    const outils = { expression, couleur: () => { throw new Error('pas de couleur ici'); } };
    const physique = analyserValeurPhysique(flux, outils);
    if (physique) return physique;
    const terrain = analyserValeurTerrain(flux, outils);
    if (terrain) return terrain;
    const chemin = analyserValeurChemin(flux);
    if (chemin) return chemin;
  }
  // Niveau 6 (phrase 59) : « mesures de la scene » ou « mesures de la scene "nom" ».
  if (estLeMot(token, 'mesures') && estLeMot(flux.regarder(1), 'scene') && flux.regarder(1).ligne === token.ligne) {
    flux.avancer();
    flux.avancer();
    const suivant = flux.actuel();
    const scene = suivant.type === 'CHAINE' && suivant.ligne === token.ligne ? flux.avancer().valeur : undefined;
    return { type: 'ValeurJeu', operation: 'mesures', ...(scene !== undefined ? { scene } : {}), ligne: token.ligne } satisfies ValeurJeu;
  }
  if (estLeMot(token, 'axe') && (estLeMot(flux.regarder(1), 'horizontal') || estLeMot(flux.regarder(1), 'vertical')) && estLeMot(flux.regarder(2), 'manette')) {
    flux.avancer();
    const axe = mot(flux.avancer()) as 'horizontal' | 'vertical';
    return { type: 'ValeurJeu', operation: 'axe', axe, manette: lireManette(flux), ligne: token.ligne } satisfies ValeurJeu;
  }
  // « axe horizontal de la souris » (niveau 3) : le mouvement de la souris depuis le pas d'avant.
  if (estLeMot(token, 'axe') && (estLeMot(flux.regarder(1), 'horizontal') || estLeMot(flux.regarder(1), 'vertical')) && estLeMot(flux.regarder(2), 'souris')) {
    flux.avancer();
    const axe = mot(flux.avancer()) as 'horizontal' | 'vertical';
    flux.avancer();
    return { type: 'ValeurJeu', operation: 'souris', axe, ligne: token.ligne } satisfies ValeurJeu;
  }
  return undefined;
}

/** « briques qui touchent balle », « briques qui ne touchent pas balle » : la suite d'une valeur. */
export function analyserSuiteJeu(flux: FluxTokens, valeur: Expression, facteur: (flux: FluxTokens) => Expression): Expression {
  if (!estLeMot(flux.actuel(), 'qui')) return valeur;
  const negation = estLeMot(flux.regarder(1), 'ne');
  const verbe = flux.regarder(negation ? 2 : 1);
  if (!estLeMot(verbe, 'touchent') && !estLeMot(verbe, 'touche')) return valeur;
  if (negation && !estLeMot(flux.regarder(3), 'pas')) throw new ErreurSyntaxique('on écrit : briques qui ne touchent pas balle', verbe.ligne);
  for (let i = 0; i < (negation ? 4 : 2); i++) flux.avancer();
  return { type: 'ValeurJeu', operation: 'collisions', gauche: valeur, droite: facteur(flux), ...(negation ? { negation: true } : {}), ligne: valeur.ligne } satisfies ValeurJeu;
}

/** « est enfoncee », « n'est pas enfonce » (le « n' » est écarté) : vrai pour « pas ». */
function lireEnfonce(flux: FluxTokens, exemple: string, ligne: number): boolean {
  if (!flux.accepter('MOT_CLE', 'est')) throw new ErreurSyntaxique(`on écrit : ${exemple}`, ligne);
  const pas = estLeMot(flux.actuel(), 'pas');
  if (pas) flux.avancer();
  if (!/^enfonce(e|es|s)?$/.test(mot(flux.actuel()))) throw new ErreurSyntaxique(`on écrit : ${exemple}`, ligne);
  flux.avancer();
  return pas;
}

/**
 * Une condition des jeux, au début d'une comparaison : « la touche "gauche" est enfoncee »,
 * « le bouton "a" de la manette est enfonce », « l'utilisateur touche "terrain" ». Undefined sinon.
 */
export function analyserComparaisonJeu(flux: FluxTokens, facteur?: (flux: FluxTokens) => Expression): Comparaison | undefined {
  const zone = analyserComparaisonZone(flux);
  if (zone) return zone;
  const token = flux.actuel();
  if (estLeMot(token, 'touche') && flux.regarder(1).type === 'CHAINE' && flux.regarder(2).type === 'MOT_CLE' && flux.regarder(2).valeur === 'est') {
    flux.avancer();
    const touche = flux.avancer().valeur;
    const pas = lireEnfonce(flux, 'si la touche "gauche" est enfoncee :', token.ligne);
    return { type: 'Comparaison', gauche: { type: 'ValeurJeu', operation: 'touche', touche, ligne: token.ligne }, operateur: pas ? 'faux' : 'vrai', ligne: token.ligne };
  }
  if (estLeMot(token, 'bouton') && flux.regarder(1).type === 'CHAINE' && estLeMot(flux.regarder(2), 'manette')) {
    flux.avancer();
    const texte = flux.avancer();
    const bouton = normaliser(texte.valeur).replace(/[_\s]+/g, ' ').trim() as BoutonManette;
    if (!BOUTONS_MANETTE.includes(bouton)) throw new ErreurSyntaxique(`la manette n'a pas de bouton « ${texte.valeur} ». Boutons : ${BOUTONS_MANETTE.join(', ')}.`, texte.ligne);
    const manette = lireManette(flux);
    const pas = lireEnfonce(flux, 'si le bouton "a" de la manette est enfonce :', token.ligne);
    return { type: 'Comparaison', gauche: { type: 'ValeurJeu', operation: 'bouton', bouton, manette, ligne: token.ligne }, operateur: pas ? 'faux' : 'vrai', ligne: token.ligne };
  }
  if (estLeMot(token, 'utilisateur') && estLeMot(flux.regarder(1), 'touche') && flux.regarder(2).type === 'CHAINE') {
    flux.avancer();
    flux.avancer();
    const scene = flux.avancer().valeur;
    return { type: 'Comparaison', gauche: { type: 'ValeurJeu', operation: 'sceneTouchee', scene, ligne: token.ligne }, operateur: 'vrai', ligne: token.ligne };
  }
  // « si l'utilisateur touche voiture : » (niveau 3) : le doigt sur une fiche de la scène 3d.
  if (facteur && estLeMot(token, 'utilisateur') && estLeMot(flux.regarder(1), 'touche') && flux.regarder(2).type === 'IDENTIFIANT') {
    flux.avancer();
    flux.avancer();
    const gauche = facteur(flux);
    return { type: 'Comparaison', gauche: { type: 'ValeurJeu', operation: 'objetTouche', gauche, ligne: token.ligne }, operateur: 'vrai', ligne: token.ligne };
  }
  return undefined;
}

/** « balle touche raquette », « balle ne touche pas mur » : après la valeur de gauche d'une comparaison. */
export function analyserCollision(flux: FluxTokens, gauche: Expression, facteur: (flux: FluxTokens) => Expression): Comparaison | undefined {
  const negation = estLeMot(flux.actuel(), 'ne') && estLeMot(flux.regarder(1), 'touche');
  if (!negation && !estLeMot(flux.actuel(), 'touche')) return undefined;
  if (negation) {
    flux.avancer();
    flux.avancer();
    if (!estLeMot(flux.actuel(), 'pas')) throw new ErreurSyntaxique('on écrit : si balle ne touche pas mur :', gauche.ligne);
  }
  flux.avancer();
  const droite = facteur(flux);
  return { type: 'Comparaison', gauche: { type: 'ValeurJeu', operation: 'collision', gauche, droite, ligne: gauche.ligne }, operateur: negation ? 'faux' : 'vrai', ligne: gauche.ligne };
}

/** « quand l'utilisateur touche "terrain" » : la suite d'un événement, ou undefined. */
export function lireEvenementToucheScene(flux: FluxTokens): Omit<Evenement, 'type' | 'corps' | 'ligne'> | undefined {
  if ((estLeMot(flux.actuel(), 'touche') || estLeMot(flux.actuel(), 'touches')) && flux.regarder(1).type === 'CHAINE') {
    flux.avancer();
    return { genre: 'toucheScene', cible: flux.avancer().valeur };
  }
  return undefined;
}

// ─── La carte graphique (ast-gpu.ts) ──────────────────────────────────────

/** « sur la carte graphique » (« la » est écarté) suit cette valeur : elle l'enveloppe ; sinon, la valeur seule. */
export function analyserSurCarteGraphique(flux: FluxTokens, valeur: Expression): Expression {
  if (!(flux.verifier('MOT_CLE', 'sur') || estLeMot(flux.actuel(), 'sur')) || !estLeMot(flux.regarder(1), 'carte') || !estLeMot(flux.regarder(2), 'graphique')) return valeur;
  const debut = flux.avancer();
  flux.avancer();
  flux.avancer();
  return { type: 'SurCarteGraphique', valeur, ligne: debut.ligne };
}

const estSur = (e: unknown): e is SurCarteGraphique => !!e && typeof e === 'object' && (e as { type?: string }).type === 'SurCarteGraphique';

/**
 * Remonte « sur la carte graphique », posé par le parser sur la dernière valeur lue, sur l'opération entière
 * (m fois n, transformer … avec f, somme de …), et marque la boucle « pour chaque i de a a b ». Rend le nœud,
 * remplacé s'il le faut ; à appeler sur le programme entier, et sur chaque « {…} » lu plus tard.
 */
export function remonterCarteGraphique(noeud: unknown): unknown {
  if (Array.isArray(noeud)) return noeud.map(remonterCarteGraphique);
  if (!noeud || typeof noeud !== 'object') return noeud;
  const o = noeud as Record<string, unknown>;
  for (const [cle, valeur] of Object.entries(o)) if (valeur && typeof valeur === 'object') o[cle] = remonterCarteGraphique(valeur);
  // « somme de mesures sur la carte graphique » : le parser a lu « mesures sur la carte graphique ».
  if (o.type === 'Agregat' && o.operation === 'somme' && estSur(o.liste)) {
    const sur = o.liste;
    o.liste = sur.valeur;
    return { type: 'SurCarteGraphique', valeur: o, ligne: sur.ligne };
  }
  if (o.type === 'ListeAvecFonction' && o.operation === 'transformer' && estSur(o.fonction)) {
    const sur = o.fonction;
    o.fonction = sur.valeur;
    return { type: 'SurCarteGraphique', valeur: o, ligne: sur.ligne };
  }
  if (o.type === 'OperationGeneraliste' && o.operation === 'produitMatrices' && Array.isArray(o.arguments) && estSur(o.arguments[1])) {
    const sur = o.arguments[1] as SurCarteGraphique;
    o.arguments = [o.arguments[0], sur.valeur];
    return { type: 'SurCarteGraphique', valeur: o, ligne: sur.ligne };
  }
  // « pour chaque i de 1 a n sur la carte graphique : » : la fin de l'intervalle porte la marque.
  // La marque est au bout de la fin : « nombre de xs sur la carte graphique » se lit « nombre de (xs sur …) ».
  if (o.type === 'Boucle' && (o.liste as { type?: string })?.type === 'Intervalle') {
    const intervalle = o.liste as { fin: Expression };
    const sans = sansMarque(intervalle.fin);
    if (sans) {
      intervalle.fin = sans;
      o.carteGraphique = true;
    }
  }
  return o;
}

/** L'expression sans la première marque « sur la carte graphique » qu'elle contient ; undefined si elle n'en a pas. */
function sansMarque(e: Expression): Expression | undefined {
  if (estSur(e)) return e.valeur;
  for (const [cle, valeur] of Object.entries(e)) {
    if (Array.isArray(valeur)) {
      for (let i = 0; i < valeur.length; i++) {
        const v = valeur[i];
        if (v && typeof v === 'object' && 'type' in v) {
          const sans = sansMarque(v as Expression);
          if (sans) {
            const copie = [...valeur];
            copie[i] = sans;
            return { ...e, [cle]: copie } as Expression;
          }
        }
      }
    } else if (valeur && typeof valeur === 'object' && 'type' in valeur) {
      const sans = sansMarque(valeur as Expression);
      if (sans) return { ...e, [cle]: sans } as Expression;
    }
  }
  return undefined;
}
