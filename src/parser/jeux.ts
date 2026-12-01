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
import { BOUTONS_MANETTE, type BoutonManette, type FormeScene, type GenreForme, type Scene, type SonJeu, type ValeurJeu } from './ast-jeux.js';
import { estLeMot } from './miseEnPage.js';
import { commenceUneValeur } from './elements.js';
import { COULEURS_NOMMEES } from './styleHumalis.js';

/** Ce que le parser prête aux jeux. */
export interface OutilsJeux {
  bloc(flux: FluxTokens): Instruction[];
  expression(flux: FluxTokens): Expression;
  comparaison(flux: FluxTokens): Comparaison;
}

/** Plus que 0 pendant la lecture du corps d'une scène : « rectangle », « cercle », « ligne de » y sont des formes. */
let profondeurScene = 0;

const valeurSuit = (token: Token): boolean => commenceUneValeur(token) || (token.type === 'PONCTUATION' && (token.valeur === '(' || token.valeur === '-'));
const mot = (token: Token): string => normaliser(token.original ?? token.valeur);
const finDeLigne = (token: Token): boolean => token.type === 'FIN_LIGNE' || token.type === 'FIN_FICHIER' || token.type === 'DEDENT' || token.type === 'INDENT';

// ─── Les instructions ─────────────────────────────────────────────────────

/** Une phrase des jeux en tête de ligne, ou undefined. */
export function analyserInstructionJeu(flux: FluxTokens, outils: OutilsJeux): Instruction | undefined {
  const token = flux.actuel();
  if (estLeMot(token, 'scene') && flux.regarder(1).type === 'CHAINE') return analyserScene(flux, outils);
  // « a chaque image : » (« a » est un petit mot, écarté).
  if (estLeMot(token, 'chaque') && flux.liaisonAvant()?.valeur === 'a' && estLeMot(flux.regarder(1), 'image')) return analyserChaqueImage(flux, outils);
  if (estLeMot(token, 'jouer') && (estLeMot(flux.regarder(1), 'son') || estLeMot(flux.regarder(1), 'musique')) && flux.regarder(2).type === 'CHAINE') return analyserJouer(flux, outils);
  if (estLeMot(token, 'arreter') && estLeMot(flux.regarder(1), 'musique') && finDeLigne(flux.regarder(2))) {
    flux.avancer();
    flux.avancer();
    return { type: 'SonJeu', operation: 'arreterMusique', ligne: token.ligne } satisfies SonJeu;
  }
  if (profondeurScene > 0) return analyserForme(flux, outils);
  return undefined;
}

function analyserScene(flux: FluxTokens, outils: OutilsJeux): Scene {
  const debut = flux.avancer();
  const exemple = 'scene "terrain" de 800 par 600 avec description "Le terrain du jeu" :';
  const nom = flux.avancer().valeur;
  if (!flux.accepterLiaison('de') || flux.actuel().type !== 'NOMBRE') throw new ErreurSyntaxique(`une scène a sa taille, en nombres : ${exemple}`, debut.ligne);
  const largeur = Number(flux.avancer().valeur);
  if (!flux.accepter('MOT_CLE', 'par') && !estLeMot(flux.actuel(), 'par')) throw new ErreurSyntaxique(`la largeur et la hauteur sont séparées par « par » : ${exemple}`, debut.ligne);
  if (estLeMot(flux.actuel(), 'par')) flux.avancer();
  if (flux.actuel().type !== 'NOMBRE') throw new ErreurSyntaxique(`la hauteur de la scène est un nombre : ${exemple}`, debut.ligne);
  const hauteur = Number(flux.avancer().valeur);
  const scene: Scene = { type: 'Scene', nom, largeur, hauteur, classes: [], corps: [], ligne: debut.ligne };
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
      } else if (option.type === 'MOT_CLE' && option.valeur === 'style') {
        flux.avancer();
        scene.classes.push(...flux.attendre('CHAINE', undefined, 'le nom de la classe CSS entre guillemets').valeur.split(/\s+/).filter(Boolean));
      } else {
        throw new ErreurSyntaxique(`« ${option.original ?? option.valeur} » ne se règle pas sur une scène. Réglages possibles : description, fond, style.`, option.ligne);
      }
    } while (flux.accepter('MOT_CLE', 'et'));
  }
  flux.attendre('PONCTUATION', ':', `deux-points à la fin de la scène, puis ses formes en dessous : ${exemple}`);
  profondeurScene++;
  try {
    scene.corps = outils.bloc(flux);
  } finally {
    profondeurScene--;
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
    } else break;
  }
  return son;
}

/** Une couleur : « "#e63946" », un nom (« rouge », lu tout de suite en "#c62828"), ou une valeur (« b.couleur »). */
function lireCouleur(flux: FluxTokens, outils: OutilsJeux): Expression {
  const token = flux.actuel();
  const nommee = (token.type === 'IDENTIFIANT' || token.type === 'MOT_CLE') ? COULEURS_NOMMEES[mot(token)] : undefined;
  if (nommee && nommee !== 'transparent') {
    flux.avancer();
    return { type: 'Chaine', parties: [{ type: 'texte', valeur: nommee }], ligne: token.ligne };
  }
  if (!valeurSuit(token)) throw new ErreurSyntaxique('il manque la couleur : avec couleur "#e63946", ou un nom (bleu, rouge, vert, jaune, orange, violet, rose, gris, noir, blanc)', token.ligne);
  return outils.expression(flux);
}

const FORMES: GenreForme[] = ['rectangle', 'cercle', 'ligne', 'image', 'texte'];
const EXEMPLES: Record<GenreForme, string> = {
  rectangle: 'rectangle a x, y de 40 par 10',
  cercle: 'cercle a x, y de rayon 8',
  ligne: 'ligne de 0, 0 a 100, 50',
  image: 'image "heros.png" a x, y de 32 par 32',
  texte: 'texte "Points" a 20, 30',
};

/** Dans une scène : une forme, ou undefined pour les autres lignes (pour chaque, si, variable…). */
function analyserForme(flux: FluxTokens, outils: OutilsJeux): FormeScene | undefined {
  const token = flux.actuel();
  const genre = FORMES.find((g) => estLeMot(token, g));
  if (!genre) return undefined;
  // « ligne de … » : une forme ; « ligne : » reste un bloc de mise en page (refusé ensuite dans une scène).
  if (genre === 'ligne' && flux.liaisonA(1)?.valeur !== 'de') return undefined;
  if (genre !== 'ligne' && genre !== 'image' && genre !== 'texte' && flux.liaisonA(1)?.valeur !== 'a') {
    throw new ErreurSyntaxique(`une forme a sa place, après « a » : ${EXEMPLES[genre]}`, token.ligne);
  }
  flux.avancer();
  const exemple = EXEMPLES[genre];
  const forme: Partial<FormeScene> & { type: 'FormeScene'; genre: GenreForme; ligne: number } = { type: 'FormeScene', genre, ligne: token.ligne };
  if (genre === 'image' || genre === 'texte') {
    if (!valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`il manque ${genre === 'image' ? 'le fichier de l’image' : 'le texte'} : ${exemple}`, token.ligne);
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
  } else if (genre === 'rectangle' || genre === 'image') {
    if (!flux.accepterLiaison('de') || !valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`${genre === 'image' ? 'une image' : 'un rectangle'} a sa taille : ${exemple}`, token.ligne);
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
  return forme as FormeScene;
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
  const possibles = `couleur, rotation, opacite${forme.genre === 'image' ? ', case' : ''}${forme.genre === 'texte' ? ', taille' : ''}`;
  if (nom === 'couleur') {
    if (forme.genre === 'image') throw new ErreurSyntaxique('une image garde ses couleurs : retirez « couleur ».', option.ligne);
    flux.avancer();
    forme.couleur = lireCouleur(flux, outils);
  } else if (nom === 'rotation') {
    flux.avancer();
    forme.rotation = outils.expression(flux);
  } else if (nom === 'opacite') {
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
    throw new ErreurSyntaxique(`« ${option.original ?? option.valeur} » ne se règle pas sur ${forme.genre === 'image' || forme.genre === 'ligne' ? 'une' : 'un'} ${forme.genre}. Réglages possibles : ${possibles}. Par exemple : ${exemple} avec couleur rouge`, option.ligne);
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
export function analyserValeurJeu(flux: FluxTokens): Expression | undefined {
  const token = flux.actuel();
  if (estLeMot(token, 'axe') && (estLeMot(flux.regarder(1), 'horizontal') || estLeMot(flux.regarder(1), 'vertical')) && estLeMot(flux.regarder(2), 'manette')) {
    flux.avancer();
    const axe = mot(flux.avancer()) as 'horizontal' | 'vertical';
    return { type: 'ValeurJeu', operation: 'axe', axe, manette: lireManette(flux), ligne: token.ligne } satisfies ValeurJeu;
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
export function analyserComparaisonJeu(flux: FluxTokens): Comparaison | undefined {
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
