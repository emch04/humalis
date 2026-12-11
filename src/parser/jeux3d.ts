/**
 * L'analyse syntaxique de la 3D (niveau 3 des jeux, plan 2026-12-01-jeux-niveaux-2-3, phrases 19 à 31
 * validées le 1er décembre) :
 *
 *     materiau "carrosserie" avec couleur "rouge" et metal 0,9 et rugosite 0,2 et texture "peinture.png"
 *     scene 3d "garage" de 800 par 600 avec description "Une voiture au garage" et fond "ciel" :
 *         camera a 0, 2, 8 regardant 0, 0, 0 avec champ de vision 60 degres
 *         camera qui suit voiture a 6 metres derriere
 *         modele "voiture.glb" a voiture.x, voiture.y, voiture.z avec rotation 0, 90, 0 degres et echelle 2 et animation "rouler"
 *         cube a 0, 0, 0 de 1 par 1 par 1 avec materiau "carrosserie"
 *         sphere a 2, 1, 0 de rayon 1
 *         plan a 0, 0, 0 de 50 par 50 avec couleur gris
 *         lumiere du soleil venant de 1, -1, 0,5 avec intensite 3
 *         lumiere a 0, 3, 0 avec couleur "orange" et portee 10
 *         lumiere ambiante 0,2
 *         Ocean a 0, 0, 0 avec hauteur des vagues 0,5
 *     jouer le son "moteur.wav" depuis voiture
 *     tourner la camera de axe horizontal de la souris
 *     si l'utilisateur touche voiture :
 *
 * Les petits mots (« a », « de », « la », « du », « des ») sont écartés par le lexer.
 */
import type { Token } from '../lexer/types.js';
import { normaliser } from '../lexer/motsCles.js';
import type { FluxTokens } from './fluxTokens.js';
import { ErreurSyntaxique } from './erreurs.js';
import type { Expression, Instruction } from './ast.js';
import type { Dessin3d, FormeScene, Materiau, PhysiqueJeu, TournerCamera, ValeurJeu } from './ast-jeux.js';
import { estLeMot } from './miseEnPage.js';
import { commenceUneValeur } from './elements.js';
import { analyserFormeAtmosphere, lireOptionOmbres, lireSansOmbre } from './atmosphere.js';
import { lireOptionAnimation, lireOptionMelange, lireOptionVitesseAnimation } from './squelettes.js';
import { analyserFormeTerrain } from './terrain.js';
import { analyserFormeInstances, lireOptionModeleLointain } from './instances.js';
import { analyserFormeSon } from './son3d.js';
import { analyserFormeZone } from './zones.js';
import { analyserFormeNavigation } from './navigation3d.js';
import { analyserFormeMiseAuPoint } from './rendu-realiste.js';
import { analyserFormeR3 } from './rendu-r3.js';
import { analyserFormeLumiereStudio } from './lumieres-studio.js';
import { EXEMPLES_R4 } from './rendu-r4.js';

/** Ce que le parser prête à la 3D. */
export interface Outils3d {
  expression(flux: FluxTokens): Expression;
  couleur(flux: FluxTokens): Expression;
  bloc?(flux: FluxTokens): Instruction[];
}

const valeurSuit = (token: Token): boolean => commenceUneValeur(token) || (token.type === 'PONCTUATION' && (token.valeur === '(' || token.valeur === '-'));
const finDeLigne = (token: Token): boolean => token.type === 'FIN_LIGNE' || token.type === 'FIN_FICHIER' || token.type === 'DEDENT' || token.type === 'INDENT';
const estEt = (token: Token): boolean => token.type === 'MOT_CLE' && token.valeur === 'et';
const mot = (token: Token): string => normaliser(token.original ?? token.valeur);

/** « 3d » après « scene » : le lexer lit « 3 » puis « d ». */
export function estScene3d(flux: FluxTokens): boolean {
  const trois = flux.regarder(1);
  return trois.type === 'NOMBRE' && trois.valeur === '3' && estLeMot(flux.regarder(2), 'd') && flux.regarder(3).type === 'CHAINE';
}

export const EXEMPLES_3D = {
  vue: 'camera a 0, 2, 8 regardant 0, 0, 0',
  poursuite: 'camera qui suit voiture a 6 metres derriere',
  modele: 'modele "voiture.glb" a 0, 0, 0',
  cube: 'cube a 0, 0, 0 de 1 par 1 par 1',
  sphere: 'sphere a 0, 1, 0 de rayon 1',
  plan: 'plan a 0, 0, 0 de 50 par 50',
  soleil: 'lumiere du soleil venant de 1, -1, 0,5',
  lumiere: 'lumiere a 0, 3, 0 avec portee 10',
  ambiante: 'lumiere ambiante 0,2',
  natif: 'Ocean a 0, 0, 0 avec hauteur des vagues 0,5',
  materiau: 'materiau "carrosserie" avec couleur "rouge" et metal 0,9 et rugosite 0,2',
  vehicule: 'vehicule a voiture.x, voiture.y, voiture.z avec modele "voiture.glb" et masse 1200 et 4 roues de rayon 0,35',
  personnage: 'personnage a heros.x, heros.y, heros.z de 1,8 metres',
  pousser: 'pousser caisse de 0, 6, 0',
  force: 'appliquer une force de 0, 0, -20 a caisse',
  conduire: 'conduire voiture avec acceleration 1 et direction 0 et frein 0',
  deplacer: 'deplacer heros de 2 * ecart, 0, 0',
  vitesse: 'vitesse de caisse',
  rayon: 'ce que touche le rayon depuis voiture vers 0, -1, 0 sur 2 metres',
} as const;

const METRES = ['metre', 'metres', 'm'];

/** « caisse », « partie.caisse » : une fiche nommée (pas un calcul), lue sans prendre le « de » qui suit. */
function lireFiche(flux: FluxTokens, exemple: string, ligne: number): Expression {
  const t = flux.actuel();
  if (t.type !== 'IDENTIFIANT') throw new ErreurSyntaxique(`il manque la fiche du corps, par son nom : ${exemple}`, ligne);
  flux.avancer();
  let valeur: Expression = { type: 'Reference', nom: t.original ?? t.valeur, ligne: t.ligne };
  while (flux.verifier('PONCTUATION', '.') && (flux.regarder(1).type === 'IDENTIFIANT' || flux.regarder(1).type === 'MOT_CLE')) {
    flux.avancer();
    const champ = flux.avancer();
    valeur = { type: 'AccesChamp', objet: valeur, champ: champ.original ?? champ.valeur, ligne: t.ligne };
  }
  return valeur;
}

/** « x, y, z » : trois valeurs séparées par des virgules (le petit mot qui les précède est déjà écarté). */
function lireTrois(flux: FluxTokens, outils: Outils3d, exemple: string, ligne: number): [Expression, Expression, Expression] {
  flux.accepterLiaison('a');
  flux.accepterLiaison('de');
  const valeurs: Expression[] = [];
  for (let i = 0; i < 3; i++) {
    if (i > 0 && !flux.accepter('PONCTUATION', ',')) throw new ErreurSyntaxique(`en 3d, une place a trois nombres séparés par une virgule et une espace (x, y, z) : ${exemple}`, ligne);
    if (!valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`il manque la place, trois nombres (x, y, z) : ${exemple}`, ligne);
    valeurs.push(outils.expression(flux));
  }
  return valeurs as [Expression, Expression, Expression];
}

/** « par » : un mot-clé du lexer ou un nom. */
function accepterPar(flux: FluxTokens): boolean {
  if (flux.accepter('MOT_CLE', 'par')) return true;
  if (!estLeMot(flux.actuel(), 'par')) return false;
  flux.avancer();
  return true;
}

/** Une valeur suivie, ou non, d'une unité (« 6 metres », « 60 degres ») : rend le nombre. */
function sansUnite(flux: FluxTokens, outils: Outils3d, unites: string[], exemple: string, ligne: number): Expression {
  if (!valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`il manque un nombre : ${exemple}`, ligne);
  const lue = outils.expression(flux);
  if (lue.type === 'Mesure') {
    if (!unites.includes(normaliser(lue.unite))) throw new ErreurSyntaxique(`« ${lue.unite} » ne va pas ici : ${exemple}`, ligne);
    return { type: 'Nombre', valeur: lue.valeur, ligne: lue.ligne };
  }
  if (unites.includes(mot(flux.actuel()))) flux.avancer();
  return lue;
}

const DEGRES = ['degre', 'degres'];
const MILLIMETRES = ['millimetre', 'millimetres', 'mm'];

/** Une forme d'une scène 3d, ou undefined pour les autres lignes (pour chaque, si, variable…). */
export function analyserForme3d(flux: FluxTokens, outils: Outils3d): FormeScene | undefined {
  const atmosphere = analyserFormeAtmosphere(flux, outils);
  if (atmosphere) return atmosphere;
  const terrain = analyserFormeTerrain(flux, outils);
  if (terrain) return terrain;
  const instances = analyserFormeInstances(flux, outils);
  if (instances) return instances;
  const son = analyserFormeSon(flux, outils);
  if (son) return son;
  const zone = analyserFormeZone(flux, outils);
  if (zone) return zone;
  const navigation = analyserFormeNavigation(flux, outils);
  if (navigation) return navigation;
  // Palier R2 du rendu réaliste (phrase 65) : « mise au point sur voiture avec flou 0,4 », « mise au point a 12 metres ».
  const miseAuPoint = analyserFormeMiseAuPoint(flux, outils.expression);
  if (miseAuPoint) return miseAuPoint;
  // Palier R3 (phrases 68 et 69) : « reflets a … dans … », « eau a … de … ».
  const r3 = analyserFormeR3(flux, outils);
  if (r3) return r3;
  // Zone 8 (P2 et P3) : « projecteur a … regardant … », « panneau lumineux a … de … par … regardant … ».
  const studio = analyserFormeLumiereStudio(flux, outils);
  if (studio) return studio;
  const token = flux.actuel();
  const zero: Expression = { type: 'Nombre', valeur: 0, ligne: token.ligne };
  const base = { type: 'FormeScene' as const, x: zero, y: zero, ligne: token.ligne };
  if (estLeMot(token, 'camera')) {
    flux.avancer();
    if (estLeMot(flux.actuel(), 'qui') && estLeMot(flux.regarder(1), 'suit')) {
      flux.avancer();
      flux.avancer();
      const exemple = EXEMPLES_3D.poursuite;
      if (!valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`il manque la fiche suivie : ${exemple}`, token.ligne);
      const suivi = outils.expression(flux);
      if (!flux.accepterLiaison('a')) throw new ErreurSyntaxique(`en 3d, la caméra qui suit dit sa distance : ${exemple}`, token.ligne);
      const distance = sansUnite(flux, outils, ['metre', 'metres', 'm'], exemple, token.ligne);
      if (!estLeMot(flux.actuel(), 'derriere')) throw new ErreurSyntaxique(`la caméra se place derrière la fiche suivie : ${exemple}`, token.ligne);
      flux.avancer();
      const forme: FormeScene = { ...base, genre: 'poursuite', suivi, distance };
      // « sans traverser les murs » (niveau 4) : la caméra s'arrête devant ce qui est solide.
      if (estLeMot(flux.actuel(), 'sans') && estLeMot(flux.regarder(1), 'traverser')) {
        flux.avancer();
        flux.avancer();
        if (!estLeMot(flux.actuel(), 'murs')) throw new ErreurSyntaxique(`on écrit : ${exemple} sans traverser les murs`, token.ligne);
        flux.avancer();
        forme.sansTraverser = true;
      }
      lireOptions3d(flux, outils, forme, exemple);
      return forme;
    }
    const exemple = EXEMPLES_3D.vue;
    if (flux.liaisonAvant()?.valeur !== 'a') throw new ErreurSyntaxique(`en 3d, la caméra a sa place et ce qu'elle regarde : ${exemple}, ou ${EXEMPLES_3D.poursuite}`, token.ligne);
    const [x, y, z] = lireTrois(flux, outils, exemple, token.ligne);
    if (!estLeMot(flux.actuel(), 'regardant')) throw new ErreurSyntaxique(`la caméra dit ce qu'elle regarde : ${exemple}`, token.ligne);
    flux.avancer();
    const cible = lireTrois(flux, outils, exemple, token.ligne);
    const forme: FormeScene = { ...base, genre: 'vue', x, y, z, cible };
    lireOptions3d(flux, outils, forme, exemple);
    return forme;
  }
  if (estLeMot(token, 'lumiere')) {
    flux.avancer();
    if (estLeMot(flux.actuel(), 'soleil')) {
      flux.avancer();
      const exemple = EXEMPLES_3D.soleil;
      if (!estLeMot(flux.actuel(), 'venant')) throw new ErreurSyntaxique(`le soleil dit d'où il vient, une direction : ${exemple}`, token.ligne);
      flux.avancer();
      const direction = lireTrois(flux, outils, exemple, token.ligne);
      const forme: FormeScene = { ...base, genre: 'soleil', direction };
      lireOptions3d(flux, outils, forme, exemple);
      return forme;
    }
    if (estLeMot(flux.actuel(), 'ambiante')) {
      flux.avancer();
      const exemple = EXEMPLES_3D.ambiante;
      if (!valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`la lumière ambiante a sa force, de 0 à 1 : ${exemple}`, token.ligne);
      const forme: FormeScene = { ...base, genre: 'ambiante', intensite: outils.expression(flux) };
      lireOptions3d(flux, outils, forme, exemple);
      return forme;
    }
    const exemple = EXEMPLES_3D.lumiere;
    if (flux.liaisonAvant()?.valeur !== 'a') throw new ErreurSyntaxique(`une lumière a sa place, ou vient du soleil, ou est ambiante : ${exemple}, ${EXEMPLES_3D.soleil}, ${EXEMPLES_3D.ambiante}`, token.ligne);
    const [x, y, z] = lireTrois(flux, outils, exemple, token.ligne);
    const forme: FormeScene = { ...base, genre: 'lumiere', x, y, z };
    lireOptions3d(flux, outils, forme, exemple);
    return forme;
  }
  // « vehicule a x, y, z avec modele "…" et masse 1200 et 4 roues de rayon 0,35 » (niveau 4).
  if (estLeMot(token, 'vehicule')) {
    const exemple = EXEMPLES_3D.vehicule;
    flux.avancer();
    if (flux.liaisonAvant()?.valeur !== 'a') throw new ErreurSyntaxique(`un véhicule a sa place, après « a » : ${exemple}`, token.ligne);
    const [x, y, z] = lireTrois(flux, outils, exemple, token.ligne);
    const forme: FormeScene = { ...base, genre: 'vehicule', x, y, z };
    lireOptions3d(flux, outils, forme, exemple);
    lireSansOmbre(flux, forme, exemple);
    if (!forme.masse || !forme.roues) throw new ErreurSyntaxique(`un véhicule a sa masse et ses roues : ${exemple}`, token.ligne);
    return forme;
  }
  // « personnage a heros.x, heros.y, heros.z de 1,8 metres » (niveau 4) : sa place est celle de ses pieds.
  if (estLeMot(token, 'personnage')) {
    const exemple = EXEMPLES_3D.personnage;
    flux.avancer();
    if (flux.liaisonAvant()?.valeur !== 'a') throw new ErreurSyntaxique(`un personnage a sa place, après « a » : ${exemple}`, token.ligne);
    const [x, y, z] = lireTrois(flux, outils, exemple, token.ligne);
    if (!flux.accepterLiaison('de') || !valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`un personnage a sa taille, en mètres : ${exemple}`, token.ligne);
    return { ...base, genre: 'personnage', x, y, z, hauteur: sansUnite(flux, outils, METRES, exemple, token.ligne) };
  }
  const genre = (['modele', 'cube', 'sphere', 'plan'] as const).find((g) => estLeMot(token, g));
  if (genre) {
    const exemple = EXEMPLES_3D[genre];
    flux.avancer();
    const forme: FormeScene = { ...base, genre };
    if (genre === 'modele') {
      if (!valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`il manque le fichier du modèle (glTF, .glb) : ${exemple}`, token.ligne);
      if (flux.actuel().type === 'CHAINE') forme.fichier = flux.avancer().valeur;
      else throw new ErreurSyntaxique(`le fichier du modèle s'écrit entre guillemets, en toutes lettres : il est lu à la compilation. ${exemple}`, token.ligne);
    }
    if (flux.liaisonAvant()?.valeur !== 'a') throw new ErreurSyntaxique(`une forme 3d a sa place, après « a » : ${exemple}`, token.ligne);
    [forme.x, forme.y, forme.z] = lireTrois(flux, outils, exemple, token.ligne);
    if (genre === 'sphere') {
      if (!flux.accepterLiaison('de') || !estLeMot(flux.actuel(), 'rayon')) throw new ErreurSyntaxique(`une sphère a son rayon : ${exemple}`, token.ligne);
      flux.avancer();
      forme.rayon = outils.expression(flux);
    } else if (genre === 'cube' || genre === 'plan') {
      if (!flux.accepterLiaison('de') || !valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`${genre === 'cube' ? 'un cube' : 'un plan'} a sa taille : ${exemple}`, token.ligne);
      forme.largeur = outils.expression(flux);
      if (!accepterPar(flux)) throw new ErreurSyntaxique(`les tailles sont séparées par « par » : ${exemple}`, token.ligne);
      if (genre === 'cube') {
        forme.hauteur = outils.expression(flux);
        if (!accepterPar(flux)) throw new ErreurSyntaxique(`un cube a trois tailles : largeur, hauteur, profondeur. ${exemple}`, token.ligne);
      }
      forme.profondeur = outils.expression(flux);
    }
    lireSansOmbre(flux, forme, exemple);
    lireOptions3d(flux, outils, forme, exemple);
    lireSansOmbre(flux, forme, exemple);
    return forme;
  }
  // « Ocean a 0, 0, 0 avec hauteur des vagues 0,5 » : un dessin écrit à la main (utiliser dessin 3d "Ocean" …).
  if (token.type === 'IDENTIFIANT' && /^[A-Z]/.test(token.original ?? token.valeur) && flux.liaisonA(1)?.valeur === 'a') {
    const exemple = EXEMPLES_3D.natif;
    const nom = flux.avancer().original ?? token.valeur;
    const [x, y, z] = lireTrois(flux, outils, exemple, token.ligne);
    const reglages: { nom: string; valeur: Expression }[] = [];
    if (flux.accepter('MOT_CLE', 'avec')) {
      do {
        // Les mots du nom, puis la valeur : un nombre, un texte, ou le dernier mot avant « et » (une variable).
        const mots: string[] = [];
        for (;;) {
          const t = flux.actuel();
          if ((t.type !== 'IDENTIFIANT' && t.type !== 'MOT_CLE') || estEt(t)) break;
          const suivant = flux.regarder(1);
          if (mots.length > 0 && (finDeLigne(suivant) || estEt(suivant))) break;
          mots.push(mot(t));
          flux.avancer();
        }
        if (mots.length === 0 || !valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`un réglage d'un dessin écrit à la main a son nom, puis sa valeur : ${exemple}`, token.ligne);
        reglages.push({ nom: mots.map((m, i) => (i === 0 ? m : m[0]!.toUpperCase() + m.slice(1))).join(''), valeur: outils.expression(flux) });
      } while (flux.accepter('MOT_CLE', 'et'));
    }
    return { ...base, genre: 'natif', x, y, z, natif: { nom, reglages } };
  }
  return undefined;
}

/** Les réglages d'une forme 3d : « avec couleur …, materiau "…", rotation a, b, c degres, echelle e, animation "…" ». */
function lireOptions3d(flux: FluxTokens, outils: Outils3d, forme: FormeScene, exemple: string): void {
  if (!flux.accepter('MOT_CLE', 'avec')) return;
  const permis: Record<string, string[]> = {
    vue: ['champ', 'focale', 'ouverture'],
    poursuite: ['champ', 'focale', 'ouverture'],
    modele: ['rotation', 'echelle', 'animation', 'melange', 'vitesse', 'masse', 'rebond', 'frottement', 'modele', 'feuillage'],
    cube: ['couleur', 'materiau', 'rotation', 'echelle', 'masse', 'rebond', 'frottement'],
    sphere: ['couleur', 'materiau', 'rotation', 'echelle', 'masse', 'rebond', 'frottement'],
    plan: ['couleur', 'materiau', 'rotation', 'echelle', 'rebond', 'frottement'],
    vehicule: ['modele', 'masse', 'roues', 'echelle', 'animation', 'melange', 'vitesse'],
    soleil: ['intensite', 'couleur', 'ombres'],
    lumiere: ['intensite', 'couleur', 'portee'],
    ambiante: ['couleur'],
  };
  do {
    const option = flux.actuel();
    // « et 4 roues de rayon 0,35 » : le nombre vient avant le mot.
    if (forme.genre === 'vehicule' && option.type === 'NOMBRE' && estLeMot(flux.regarder(1), 'roues')) {
      const nombre = Number(flux.avancer().valeur);
      flux.avancer();
      if (!Number.isInteger(nombre) || nombre < 2 || nombre > 8 || nombre % 2 !== 0) throw new ErreurSyntaxique(`un véhicule a 2, 4, 6 ou 8 roues : ${nombre} n’en est pas un nombre.`, option.ligne);
      if (!flux.accepterLiaison('de') || !estLeMot(flux.actuel(), 'rayon')) throw new ErreurSyntaxique(`les roues ont leur rayon, en mètres : ${exemple}`, option.ligne);
      flux.avancer();
      forme.roues = { nombre, rayon: sansUnite(flux, outils, METRES, exemple, option.ligne) };
      continue;
    }
    const nom = mot(option);
    if (nom === 'feuillage' && forme.genre !== 'modele') throw new ErreurSyntaxique(`seuls les modèles plient au vent : « avec feuillage » va sur « modele » ou « modeles ». Par exemple : ${EXEMPLES_R4.feuillage}`, option.ligne);
    if (!(permis[forme.genre] ?? []).includes(nom)) {
      throw new ErreurSyntaxique(`« ${option.original ?? option.valeur} » ne se règle pas ici. Réglages possibles : ${(permis[forme.genre] ?? []).join(', ')}. Par exemple : ${exemple}`, option.ligne);
    }
    flux.avancer();
    if (nom === 'couleur') forme.couleur = outils.couleur(flux);
    else if (nom === 'materiau') {
      if (flux.actuel().type !== 'CHAINE') throw new ErreurSyntaxique('le nom du matériau s’écrit entre guillemets : avec materiau "carrosserie"', option.ligne);
      forme.materiau = flux.avancer().valeur;
    } else if (nom === 'rotation') {
      const [a, b, c] = lireTrois(flux, outils, `${exemple} avec rotation 0, 90, 0 degres`, option.ligne);
      if (DEGRES.includes(mot(flux.actuel()))) flux.avancer();
      const nombre = (e: Expression): Expression => (e.type === 'Mesure' && DEGRES.includes(normaliser(e.unite)) ? { type: 'Nombre', valeur: e.valeur, ligne: e.ligne } : e);
      forme.rotation3 = [nombre(a), nombre(b), nombre(c)];
    } else if (nom === 'echelle') forme.echelle = outils.expression(flux);
    else if (nom === 'animation') lireOptionAnimation(flux, outils, forme, option.ligne);
    else if (nom === 'melange') lireOptionMelange(flux, outils, forme, option.ligne);
    else if (nom === 'vitesse') lireOptionVitesseAnimation(flux, outils, forme, option.ligne);
    else if (nom === 'champ') {
      if (!estLeMot(flux.actuel(), 'vision')) throw new ErreurSyntaxique('on écrit : avec champ de vision 60 degres', option.ligne);
      flux.avancer();
      forme.champ = sansUnite(flux, outils, DEGRES, 'avec champ de vision 60 degres', option.ligne);
    } else if (nom === 'focale') {
      forme.focale = sansUnite(flux, outils, MILLIMETRES, 'avec focale 35 millimetres', option.ligne);
    } else if (nom === 'ouverture') {
      if (!valeurSuit(flux.actuel())) throw new ErreurSyntaxique('il manque la valeur de l’ouverture : avec ouverture 2,8', option.ligne);
      forme.ouverture = outils.expression(flux);
    } else if (nom === 'modele') {
      if (forme.genre === 'modele') {
        lireOptionModeleLointain(flux, outils, forme, option.ligne);
      } else {
        if (flux.actuel().type !== 'CHAINE') throw new ErreurSyntaxique(`le fichier du modèle s'écrit entre guillemets, en toutes lettres : il est lu à la compilation. ${exemple}`, option.ligne);
        forme.fichier = flux.avancer().valeur;
      }
    } else if (nom === 'masse') forme.masse = sansUnite(flux, outils, ['kilogramme', 'kilogrammes', 'kg'], `${exemple} avec masse 10`, option.ligne);
    else if (nom === 'rebond') forme.rebond = outils.expression(flux);
    else if (nom === 'frottement') forme.frottement = outils.expression(flux);
    else if (nom === 'intensite') forme.intensite = outils.expression(flux);
    else if (nom === 'ombres') lireOptionOmbres(flux, outils, forme, option.ligne);
    else if (nom === 'portee') forme.portee = sansUnite(flux, outils, ['metre', 'metres', 'm'], 'avec portee 10', option.ligne);
    else if (nom === 'feuillage') forme.feuillage = true;
  } while (flux.accepter('MOT_CLE', 'et'));
}

// ─── La physique (niveau 4) ───

/** Vrai si la ligne commence par une phrase de la physique : pousser, appliquer une force, conduire, deplacer … de x, y, z. */
export function estPhysique(flux: FluxTokens): boolean {
  const t = flux.actuel();
  const fiche = flux.regarder(1).type === 'IDENTIFIANT';
  if (estLeMot(t, 'pousser') && fiche) return true;
  if (estLeMot(t, 'appliquer') && estLeMot(flux.regarder(1), 'force')) return true;
  if (estLeMot(t, 'conduire') && fiche) return true;
  if (estLeMot(t, 'deplacer') && fiche) {
    // « deplacer heros de dx, 0, dz » : un « de » puis trois valeurs ; « deplacer … sans traverser … » est le niveau 2.
    for (let i = 1; ; i++) {
      const s = flux.regarder(i);
      if (finDeLigne(s) || (s.type === 'PONCTUATION' && s.valeur === ':')) return false;
      if (estLeMot(s, 'traverser')) return false;
      if (s.type === 'PONCTUATION' && s.valeur === ',') return true;
    }
  }
  return false;
}

/** « pousser caisse de 0, 6, 0 », « appliquer une force de 0, 0, -20 a caisse », « conduire voiture avec … », « deplacer heros de dx, 0, dz ». */
export function analyserPhysique(flux: FluxTokens, outils: Outils3d): PhysiqueJeu {
  const debut = flux.avancer();
  const verbe = mot(debut);
  const ligne = debut.ligne;
  if (verbe === 'appliquer') {
    const exemple = EXEMPLES_3D.force;
    flux.avancer();
    const vecteur = lireTrois(flux, outils, exemple, ligne);
    if (flux.liaisonAvant()?.valeur !== 'a' || flux.actuel().type !== 'IDENTIFIANT') throw new ErreurSyntaxique(`la force s'applique à une fiche : ${exemple}`, ligne);
    return { type: 'PhysiqueJeu', operation: 'force', objet: lireFiche(flux, exemple, ligne), vecteur, ligne };
  }
  if (verbe === 'conduire') {
    const exemple = EXEMPLES_3D.conduire;
    const objet = lireFiche(flux, exemple, ligne);
    const physique: PhysiqueJeu = { type: 'PhysiqueJeu', operation: 'conduire', objet, ligne };
    if (!flux.accepter('MOT_CLE', 'avec')) throw new ErreurSyntaxique(`on dit comment conduire, chaque commande de -1 à 1 : ${exemple}`, ligne);
    do {
      const option = flux.actuel();
      const nom = mot(option) as 'acceleration' | 'direction' | 'frein';
      if (!['acceleration', 'direction', 'frein'].includes(nom)) throw new ErreurSyntaxique(`« ${option.original ?? option.valeur} » ne se règle pas en conduisant. Commandes : acceleration, direction, frein (de -1 à 1). Par exemple : ${exemple}`, option.ligne);
      if (physique[nom]) throw new ErreurSyntaxique(`« ${nom} » est donnée deux fois.`, option.ligne);
      flux.avancer();
      if (!valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`il manque la valeur de « ${nom} », de -1 à 1 : ${exemple}`, option.ligne);
      physique[nom] = outils.expression(flux);
    } while (flux.accepter('MOT_CLE', 'et'));
    return physique;
  }
  const exemple = verbe === 'pousser' ? EXEMPLES_3D.pousser : EXEMPLES_3D.deplacer;
  const objet = lireFiche(flux, exemple, ligne);
  if (flux.liaisonAvant()?.valeur !== 'de') throw new ErreurSyntaxique(`on écrit : ${exemple}`, ligne);
  return { type: 'PhysiqueJeu', operation: verbe === 'pousser' ? 'pousser' : 'deplacer', objet, vecteur: lireTrois(flux, outils, exemple, ligne), ligne };
}

/** « vitesse de caisse », « ce que touche le rayon depuis voiture vers 0, -1, 0 sur 2 metres » : une valeur, ou undefined. */
export function analyserValeurPhysique(flux: FluxTokens, outils: Outils3d): ValeurJeu | undefined {
  const t = flux.actuel();
  if (estLeMot(t, 'vitesse') && flux.liaisonA(1)?.valeur === 'de' && flux.regarder(1).type === 'IDENTIFIANT') {
    flux.avancer();
    return { type: 'ValeurJeu', operation: 'vitesse', gauche: lireFiche(flux, EXEMPLES_3D.vitesse, t.ligne), ligne: t.ligne };
  }
  if (estLeMot(t, 'ce') && estLeMot(flux.regarder(1), 'que') && estLeMot(flux.regarder(2), 'touche') && estLeMot(flux.regarder(3), 'rayon')) {
    const exemple = EXEMPLES_3D.rayon;
    for (let i = 0; i < 4; i++) flux.avancer();
    if (!estLeMot(flux.actuel(), 'depuis')) throw new ErreurSyntaxique(`le rayon part d'une fiche : ${exemple}`, t.ligne);
    flux.avancer();
    const gauche = lireFiche(flux, exemple, t.ligne);
    if (!flux.accepter('MOT_CLE', 'vers') && !(estLeMot(flux.actuel(), 'vers') && flux.avancer())) throw new ErreurSyntaxique(`le rayon a sa direction : ${exemple}`, t.ligne);
    const vecteur = lireTrois(flux, outils, exemple, t.ligne);
    if (!flux.accepter('MOT_CLE', 'sur') && !(estLeMot(flux.actuel(), 'sur') && flux.avancer())) throw new ErreurSyntaxique(`le rayon a sa longueur, en mètres : ${exemple}`, t.ligne);
    return { type: 'ValeurJeu', operation: 'rayon', gauche, vecteur, distance: sansUnite(flux, outils, METRES, exemple, t.ligne), ligne: t.ligne };
  }
  return undefined;
}

/** « materiau "carrosserie" avec couleur "rouge" et metal 0,9 et rugosite 0,2 et texture "peinture.png" ». */
export function analyserMateriau(flux: FluxTokens, outils: Outils3d): Materiau {
  const debut = flux.avancer();
  const nom = flux.avancer().valeur;
  const materiau: Materiau = { type: 'Materiau', nom, ligne: debut.ligne };
  if (!flux.accepter('MOT_CLE', 'avec')) throw new ErreurSyntaxique(`un matériau dit au moins une chose : ${EXEMPLES_3D.materiau}`, debut.ligne);
  do {
    const option = flux.actuel();
    const nomOption = mot(option);
    flux.avancer();
    if (nomOption === 'couleur') materiau.couleur = outils.couleur(flux);
    else if (nomOption === 'metal') materiau.metal = outils.expression(flux);
    else if (nomOption === 'rugosite') {
      if (flux.actuel().type === 'CHAINE') materiau.carteRugosite = flux.avancer().valeur;
      else materiau.rugosite = outils.expression(flux);
    } else if (nomOption === 'texture') {
      if (flux.actuel().type !== 'CHAINE') throw new ErreurSyntaxique('l’image d’un matériau s’écrit entre guillemets, en toutes lettres : avec texture "peinture.png"', option.ligne);
      materiau.texture = flux.avancer().valeur;
    } else if (nomOption === 'relief') {
      if (flux.actuel().type !== 'CHAINE') throw new ErreurSyntaxique('la carte de relief d’un matériau s’écrit entre guillemets, en toutes lettres : avec relief "roche-relief.ktx2"', option.ligne);
      materiau.relief = flux.avancer().valeur;
    } else if (nomOption === 'repetition') {
      materiau.repetition = outils.expression(flux);
    } else if (nomOption === 'lueur') {
      // Phrase 61 : « et lueur 6 », ou « et lueur 4 de couleur "#3cc8ff" » (« de » est écarté).
      materiau.lueur = outils.expression(flux);
      if ((flux.actuel().type === 'MOT_CLE' || flux.actuel().type === 'IDENTIFIANT') && mot(flux.actuel()) === 'couleur') {
        flux.avancer();
        materiau.couleurLueur = outils.couleur(flux);
      }
    } else if (nomOption === 'transparence') {
      // Phrase 62 : « et transparence 0,85 » (0 opaque, 1 invisible).
      materiau.transparence = outils.expression(flux);
    } else if (nomOption === 'decoupe') {
      // Phrase 62 : « et decoupe » (les pixels transparents de l'image sont découpés, sans tri).
      materiau.decoupe = true;
    } else if (nomOption === 'vernis' || nomOption === 'refraction' || nomOption === 'velours' || nomOption === 'translucidite') {
      // Phrase 71 (palier R4) : « et vernis 1 », « et refraction 1,5 », « et velours 0,8 », « et translucidite 0,5 ».
      materiau[nomOption] = outils.expression(flux);
    } else throw new ErreurSyntaxique(`« ${option.original ?? option.valeur} » ne se règle pas sur un matériau. Réglages possibles : couleur, metal, rugosite, texture, relief, repetition, lueur, transparence, decoupe, vernis, refraction, velours, translucidite. Par exemple : ${EXEMPLES_3D.materiau}`, option.ligne);
  } while (flux.accepter('MOT_CLE', 'et'));
  return materiau;
}

/** « tourner la camera de axe horizontal de la souris » (« la » et « de » sont écartés). */
export function analyserTourner(flux: FluxTokens, outils: Outils3d): TournerCamera {
  const debut = flux.avancer();
  flux.avancer();
  if (!valeurSuit(flux.actuel())) throw new ErreurSyntaxique('il manque l’angle, en degrés : tourner la camera de 15', debut.ligne);
  return { type: 'TournerCamera', angle: sansUnite(flux, outils, DEGRES, 'tourner la camera de 15', debut.ligne), ligne: debut.ligne };
}

const LANGUES_DESSIN = { web: ['JavaScript', '.js'], apple: ['Swift', '.swift'], android: ['Kotlin', '.kt'], windows: ['C#', '.cs'], godot: ['GDScript', '.gd'], unreal: ['C++', '.cpp'] } as const;

/** « utiliser dessin 3d "Ocean" sur web "./natif/ocean.js" et sur apple "./natif/Ocean.swift" … » (phrase 31), « … et sur godot "./natif/ocean.gd" », « … et sur unreal "./natif/Ocean.cpp" » (P13). */
export function analyserDessin3d(flux: FluxTokens): Dessin3d {
  const debut = flux.avancer();
  flux.avancer();
  const exemple = 'utiliser dessin 3d "Ocean" sur web "./natif/ocean.js" et sur apple "./natif/Ocean.swift"';
  const trois = flux.actuel();
  if (trois.type !== 'NOMBRE' || trois.valeur !== '3' || !estLeMot(flux.regarder(1), 'd')) throw new ErreurSyntaxique(`on écrit : ${exemple}`, debut.ligne);
  flux.avancer();
  flux.avancer();
  if (flux.actuel().type !== 'CHAINE') throw new ErreurSyntaxique(`le nom du dessin s'écrit entre guillemets : ${exemple}`, debut.ligne);
  const nom = flux.avancer().valeur;
  if (!/^[A-Z][A-Za-z0-9]*$/.test(nom)) throw new ErreurSyntaxique(`le nom d'un dessin écrit à la main commence par une majuscule, sans espace ni accent (« Ocean », « Fanion ») : c'est aussi son nom dans chaque langue.`, debut.ligne);
  const dessin: Dessin3d = { type: 'Dessin3d', nom, ligne: debut.ligne };
  let premier = true;
  while (estLeMot(flux.actuel(), 'sur') || (!premier && estLeMot(flux.actuel(), 'et') && estLeMot(flux.regarder(1), 'sur')) || (!premier && estEt(flux.actuel()) && estLeMot(flux.regarder(1), 'sur'))) {
    if (!estLeMot(flux.actuel(), 'sur')) flux.avancer();
    flux.avancer();
    const jeton = flux.avancer();
    const plateforme = mot(jeton) as keyof typeof LANGUES_DESSIN;
    if (!(plateforme in LANGUES_DESSIN)) throw new ErreurSyntaxique(`« ${jeton.original ?? jeton.valeur} » : un dessin écrit à la main se donne pour web (JavaScript), apple (Swift), android (Kotlin), windows (C#), godot (GDScript ou scène Godot) ou unreal (C++).`, jeton.ligne);
    const [langue, extension] = LANGUES_DESSIN[plateforme];
    if (dessin[plateforme] !== undefined) throw new ErreurSyntaxique(`« sur ${plateforme} » est donné deux fois pour « ${nom} ».`, jeton.ligne);
    if (flux.actuel().type !== 'CHAINE') throw new ErreurSyntaxique(`il manque le chemin du fichier ${langue}, entre guillemets : ${exemple}`, jeton.ligne);
    const fichier = flux.avancer().valeur;
    // « sur godot "./natif/ocean.gd" » ou « "….tscn" » : le script ou la scène Godot joints au projet (phrase du 8 déc.).
    if (plateforme === 'godot') {
      if (!/\.(gd|tscn)$/i.test(fichier)) throw new ErreurSyntaxique(`« ${fichier} » : sur godot, le dessin est un script GDScript (.gd) ou une scène Godot (.tscn).`, jeton.ligne);
    } else if (!fichier.toLowerCase().endsWith(extension)) throw new ErreurSyntaxique(`« ${fichier} » : sur ${plateforme}, le dessin s'écrit en ${langue}, dans un fichier ${extension}.`, jeton.ligne);
    dessin[plateforme] = fichier;
    premier = false;
  }
  if (premier) throw new ErreurSyntaxique(`un dessin écrit à la main donne son fichier pour au moins une plateforme : ${exemple}`, debut.ligne);
  return dessin;
}
