/**
 * La lecture des blocs « robot "…" : » et « monde "…" : » (Zone 5, S1 ; phrases du plan, validées le 10 décembre
 * 2026). Voir ast-robots.ts pour la forme de chaque ligne. Les unités sont exigées (une longueur nulle peut s'en passer) ;
 * chaque pièce d'un robot dit sa masse ; les petits mots (« a », « de », « le », « du ») sont écartés par le flux et
 * relus ici quand ils portent du sens (« de 0,1 a 8 metres »).
 */
import type { Token } from '../lexer/types.js';
import { normaliser } from '../lexer/motsCles.js';
import type { FluxTokens } from './fluxTokens.js';
import { ErreurSyntaxique } from './erreurs.js';
import { COULEURS_NOMMEES } from './styleHumalis.js';
import type { CapteurRobot, CodeurRobot, FaceContact, FormeMonde, FormePiece, Monde, MoteurRobot, PieceRobot, Robot, RobotDansLeMonde, Vecteur3 } from './ast-robots.js';

export const EXEMPLES_ROBOTS = {
  robot: 'robot "base" :',
  depuis: 'robot "bras" depuis "bras.urdf"',
  boite: 'chassis : boite de 30 par 20 par 8 centimetres, 2 kilogrammes',
  cylindre: 'roue gauche : cylindre de 3,5 centimetres de rayon et 2 centimetres de large, 60 grammes, a 0, 9, -2 centimetres',
  sphere: 'roulette : sphere de 1 centimetre de rayon, 10 grammes, a 12, 0, -4,5 centimetres',
  moteur: 'moteur gauche : fait tourner roue gauche, 0,3 newtons metres au plus, commande par moteur_gauche et sens_gauche',
  codeur: 'codeur gauche : sur roue gauche, 20 fentes par tour, vers codeur_gauche',
  laser: 'laser : sur le chassis a 0, 0, 6 centimetres, 360 rayons, de 0,1 a 8 metres, publie sur "/scan"',
  camera: 'camera : sur le chassis a 14, 0, 4 centimetres, 640 par 480, champ de vision 60 degres, publie sur "/image"',
  centrale: 'centrale inertielle : sur le chassis a 0, 0, 2 centimetres, publie sur "/imu"',
  distance: 'distance : sur le chassis a 15, 0, 2 centimetres, de 0,02 a 2 metres, publie sur "/portee"',
  articulations: 'articulations : publie sur "/articulations"',
  contact: 'contact : a l\'avant du chassis, vers pare_chocs',
  monde: 'monde "salle" :',
  mondeDepuis: 'monde "entrepot" depuis "entrepot.sdf"',
  sol: 'sol de 6 par 6 metres avec frottement 0,9',
  cube: 'cube "mur" a 3, 0, 0,5 de 0,1 par 6 par 1 metres',
  sphereMonde: 'sphere "balle" a 1, 0, 0,2 de rayon 0,1 metre avec masse 0,05',
  modele: 'modele "etagere.obj" a 2, 1, 0 metres',
  soleil: 'lumiere du soleil venant de 1, -2, -1',
  robotMonde: 'robot "base" a 0, 0, 0 regardant vers 1, 0, 0',
} as const;

/* ─── Les messages : une famille par sorte de faute (catalogue/erreurs-robots.ts) ─── */

/** Une ligne mal écrite : ce qui ne va pas, puis la forme de la ligne. */
const malEcrit = (detail: string, exemple: string, ligne: number) => new ErreurSyntaxique(`${detail} ; la ligne s'écrit : ${exemple}`, ligne);
const unite = (grandeur: string, unites: string, exemple: string, ligne: number) => new ErreurSyntaxique(`${grandeur} demande son unité (${unites}) : dans un robot ou un monde, l'échelle compte. Par exemple : ${exemple}`, ligne);
const limite = (detail: string, ligne: number) => new ErreurSyntaxique(`${detail} (limite de la simulation).`, ligne);
const deja = (detail: string, ligne: number) => new ErreurSyntaxique(`${detail} : gardez-en un seul.`, ligne);
const nomInvalide = (quoi: string, exemple: string, ligne: number) => new ErreurSyntaxique(`${quoi} s'écrit en minuscules sans accent, avec des chiffres, « - » ou « _ » (« ${exemple} »).`, ligne);
const sujetInvalide = (sujet: string, ligne: number) => new ErreurSyntaxique(`« ${sujet} » n'est pas un sujet ROS : il commence par « / » et n'a que des lettres sans accent, des chiffres, « _ » et « / » (« /scan »).`, ligne);
const formatRefuse = (fichier: string, formats: string, ligne: number) => new ErreurSyntaxique(`« ${fichier} » n'est pas d'un format que la simulation lit ici (${formats}).`, ligne);
const cheminRefuse = (fichier: string, ligne: number) => new ErreurSyntaxique(`« ${fichier} » doit être un chemin relatif, dans le dossier du programme (ni adresse, ni chemin absolu, ni « .. »).`, ligne);
const ligneInconnue = (detail: string, ligne: number) => new ErreurSyntaxique(`${detail}.`, ligne);
const piecesDuFichier = (robot: string, fichier: string, ligne: number) => new ErreurSyntaxique(`le robot « ${robot} » vient de « ${fichier} » : ses pièces sont dans ce fichier ; ici, seulement les moteurs, les codeurs et les capteurs.`, ligne);

/* ─── Les unités ──────────────────────────────────────────────────────── */

const LONGUEURS: Record<string, number> = { metre: 1, metres: 1, m: 1, centimetre: 0.01, centimetres: 0.01, cm: 0.01, millimetre: 0.001, millimetres: 0.001, mm: 0.001 };
const MASSES: Record<string, number> = { kilogramme: 1, kilogrammes: 1, kg: 1, gramme: 0.001, grammes: 0.001, g: 0.001 };
const ANGLES: Record<string, number> = { degre: Math.PI / 180, degres: Math.PI / 180, radian: 1, radians: 1 };
/** Les bornes : une description lue d'un fichier qui vient d'ailleurs ne doit pas faire exploser la simulation. */
export const BORNES_ROBOTS = { pieces: 64, capteurs: 32, rayons: 720, formes: 512, longueur: 1000, masse: 100000, couple: 10000, fentes: 100000, pixels: 4096 } as const;

const mot = (t: Token): string => normaliser(t.original ?? t.valeur);
const estMot = (t: Token, ...mots: string[]): boolean => (t.type === 'IDENTIFIANT' || t.type === 'MOT_CLE') && mots.includes(mot(t));
const estPonctuation = (t: Token, v: string): boolean => t.type === 'PONCTUATION' && t.valeur === v;
const finDeLigne = (t: Token): boolean => t.type === 'FIN_LIGNE' || t.type === 'FIN_FICHIER' || t.type === 'DEDENT' || t.type === 'INDENT';
const estNomDeBroche = (t: Token): boolean => (t.type === 'IDENTIFIANT' || t.type === 'MOT_CLE') && /^[a-z_][a-z0-9_]*$/u.test(t.valeur);

function nombre(flux: FluxTokens, description: string, exemple: string): number {
  const negatif = estPonctuation(flux.actuel(), '-');
  if (negatif) flux.avancer();
  const t = flux.actuel();
  if (t.type !== 'NOMBRE') throw malEcrit(`${description} est un nombre`, exemple, t.ligne);
  flux.avancer();
  const n = Number(String(t.valeur).replace(',', '.'));
  return negatif ? -n : n;
}

/** L'unité de longueur qui suit, si c'en est une (sans la lire). */
function uniteDeLongueur(flux: FluxTokens): number | undefined {
  const t = flux.actuel();
  return t.type === 'IDENTIFIANT' && Object.hasOwn(LONGUEURS, mot(t)) ? LONGUEURS[mot(t)] : undefined;
}

/** Une longueur : « 30 centimetres ». Sans unité, une longueur non nulle est refusée. */
function longueur(flux: FluxTokens, description: string, exemple: string): number {
  const ligne = flux.actuel().ligne;
  const n = nombre(flux, description, exemple);
  const facteur = uniteDeLongueur(flux);
  if (facteur === undefined) {
    if (n === 0) return 0;
    throw unite(`${description}`, 'metres, centimetres ou millimetres', exemple, ligne);
  }
  flux.avancer();
  return borner(n * facteur, BORNES_ROBOTS.longueur, description, ligne);
}

function borner(valeur: number, borne: number, description: string, ligne: number): number {
  if (!Number.isFinite(valeur) || Math.abs(valeur) > borne) throw limite(`${description} dépasse ${borne}`, ligne);
  return valeur;
}

/**
 * « 0, 9, -2 centimetres » : trois nombres et une unité commune (une place nulle s'en passe). `unite` : l'unité déjà
 * connue pour la ligne (« cube a 3, 0, 0,5 de 0,1 par 6 par 1 metres » : l'unité de la taille vaut pour la place).
 */
function troisNombres(flux: FluxTokens, description: string, exemple: string): { valeurs: [number, number, number]; facteur?: number; ligne: number } {
  const ligne = flux.actuel().ligne;
  const valeurs: number[] = [];
  for (let i = 0; i < 3; i++) {
    if (i > 0 && !flux.accepter('PONCTUATION', ',')) throw malEcrit(`${description} a trois nombres séparés par une virgule et une espace (x, y, z)`, exemple, ligne);
    valeurs.push(nombre(flux, description, exemple));
  }
  const facteur = uniteDeLongueur(flux);
  if (facteur !== undefined) flux.avancer();
  return { valeurs: valeurs as [number, number, number], ...(facteur !== undefined ? { facteur } : {}), ligne };
}

function enMetres(lu: { valeurs: [number, number, number]; facteur?: number; ligne: number }, description: string, exemple: string, facteurDeLaLigne?: number): Vecteur3 {
  const facteur = lu.facteur ?? facteurDeLaLigne;
  if (facteur === undefined) {
    if (lu.valeurs.every((v) => v === 0)) return { x: 0, y: 0, z: 0 };
    throw unite(description, 'metres, centimetres ou millimetres', exemple, lu.ligne);
  }
  const [x, y, z] = lu.valeurs.map((v) => borner(v * facteur, BORNES_ROBOTS.longueur, description, lu.ligne));
  return { x: x!, y: y!, z: z! };
}

/** Une masse : « 2 kilogrammes », « 60 grammes ». */
function masse(flux: FluxTokens, exemple: string, uniteFacultative = false): number {
  const ligne = flux.actuel().ligne;
  const n = nombre(flux, 'la masse', exemple);
  const t = flux.actuel();
  if (t.type === 'IDENTIFIANT' && Object.hasOwn(MASSES, mot(t))) {
    flux.avancer();
    return borner(n * MASSES[mot(t)]!, BORNES_ROBOTS.masse, 'la masse', ligne);
  }
  if (uniteFacultative) return borner(n, BORNES_ROBOTS.masse, 'la masse', ligne);
  throw unite(`la masse`, 'kilogrammes ou grammes', exemple, ligne);
}

function angle(flux: FluxTokens, description: string, exemple: string): number {
  const ligne = flux.actuel().ligne;
  const n = nombre(flux, description, exemple);
  const t = flux.actuel();
  if (!(t.type === 'IDENTIFIANT' && Object.hasOwn(ANGLES, mot(t)))) throw unite(`${description}`, 'degres ou radians', exemple, ligne);
  flux.avancer();
  return n * ANGLES[mot(t)]!;
}

function entier(flux: FluxTokens, description: string, exemple: string, borne: number): number {
  const ligne = flux.actuel().ligne;
  const n = nombre(flux, description, exemple);
  if (!Number.isInteger(n) || n < 1 || n > borne) throw malEcrit(`${description} est un nombre entier, de 1 à ${borne}`, exemple, ligne);
  return n;
}

function attendreMot(flux: FluxTokens, attendu: string, exemple: string): void {
  if (!estMot(flux.actuel(), attendu)) throw malEcrit(`il manque « ${attendu} »`, exemple, flux.actuel().ligne);
  flux.avancer();
}

/** Une virgule entre deux parties de la ligne ; rend faux à la fin de la ligne. */
function partieSuivante(flux: FluxTokens, exemple: string): boolean {
  if (finDeLigne(flux.actuel())) return false;
  if (!flux.accepter('PONCTUATION', ',')) throw malEcrit(`les parties de la ligne se séparent par une virgule`, exemple, flux.actuel().ligne);
  return true;
}

function finDeLaLigne(flux: FluxTokens, exemple: string): void {
  if (!finDeLigne(flux.actuel())) throw malEcrit(`la ligne est finie, « ${flux.actuel().original ?? flux.actuel().valeur} » est de trop`, exemple, flux.actuel().ligne);
}

function deuxPoints(flux: FluxTokens, exemple: string): void {
  if (!flux.accepter('PONCTUATION', ':')) throw malEcrit(`il manque les deux-points à la fin de la ligne`, exemple, flux.actuel().ligne);
}

/** Les lignes décalées sous un bloc. */
function lignes(flux: FluxTokens, ligne: () => void): void {
  flux.sauterFinsDeLigne();
  if (!flux.accepter('INDENT')) return;
  flux.sauterFinsDeLigne();
  while (!flux.verifier('DEDENT') && !flux.estFini()) {
    ligne();
    flux.sauterFinsDeLigne();
  }
  flux.accepter('DEDENT');
}

/** Un nom fait de plusieurs mots (« roue gauche »), jusqu'au signe qui le termine. */
function nomEnMots(flux: FluxTokens, arret: (t: Token) => boolean): string {
  const mots: string[] = [];
  while (!finDeLigne(flux.actuel()) && !arret(flux.actuel()) && (flux.actuel().type === 'IDENTIFIANT' || flux.actuel().type === 'MOT_CLE')) {
    mots.push(mot(flux.avancer()));
  }
  return mots.join(' ');
}

/** « sur le chassis a 0, 0, 6 centimetres » : la pièce qui porte le capteur, et la place sur elle. */
function surLaPiece(flux: FluxTokens, exemple: string): { piece: string; place: Vecteur3 } {
  attendreMot(flux, 'sur', exemple);
  const piece = nomEnMots(flux, (t) => t.type === 'NOMBRE' || estPonctuation(t, ',') || estPonctuation(t, '-'));
  if (!piece) throw malEcrit(`il manque la pièce qui porte le capteur`, exemple, flux.actuel().ligne);
  if (flux.actuel().type !== 'NOMBRE' && !estPonctuation(flux.actuel(), '-')) return { piece, place: { x: 0, y: 0, z: 0 } };
  return { piece, place: enMetres(troisNombres(flux, 'la place du capteur', exemple), 'la place du capteur', exemple) };
}

function publieSur(flux: FluxTokens, exemple: string): string {
  attendreMot(flux, 'publie', exemple);
  attendreMot(flux, 'sur', exemple);
  const t = flux.actuel();
  if (t.type !== 'CHAINE') throw malEcrit(`le sujet s'écrit entre guillemets`, exemple, t.ligne);
  flux.avancer();
  if (!/^\/[A-Za-z0-9_/]+$/.test(t.valeur)) throw sujetInvalide(t.valeur, t.ligne);
  return t.valeur;
}

function versBroche(flux: FluxTokens, exemple: string): string {
  attendreMot(flux, 'vers', exemple);
  const t = flux.actuel();
  if (!estNomDeBroche(t)) throw malEcrit(`il manque la broche des branchements, par son nom`, exemple, t.ligne);
  flux.avancer();
  return t.valeur;
}

/** « de 0,1 a 8 metres » : la portée d'un capteur (le « a » entre les deux nombres est relu). */
function portee(flux: FluxTokens, exemple: string): { minimum: number; maximum: number } {
  const ligne = flux.actuel().ligne;
  const minimum = nombre(flux, 'la portée', exemple);
  const facteurMin = uniteDeLongueur(flux);
  if (facteurMin !== undefined) flux.avancer();
  if (!flux.accepterLiaison('a') && !flux.accepterLiaison('à')) throw malEcrit(`la portée va d'une distance à une autre`, exemple, ligne);
  const maximum = nombre(flux, 'la portée', exemple);
  const facteur = uniteDeLongueur(flux);
  if (facteur === undefined) throw unite(`la portée`, 'metres, centimetres ou millimetres', exemple, ligne);
  flux.avancer();
  const min = minimum * (facteurMin ?? facteur);
  const max = maximum * facteur;
  if (!(min >= 0 && max > min)) throw malEcrit(`la portée va de la plus petite distance à la plus grande`, exemple, ligne);
  return { minimum: min, maximum: borner(max, BORNES_ROBOTS.longueur, 'la portée', ligne) };
}

/* ─── Le robot ────────────────────────────────────────────────────────── */

export function estUnRobot(flux: FluxTokens): boolean {
  return estMot(flux.actuel(), 'robot') && flux.regarder(1).type === 'CHAINE' && (estPonctuation(flux.regarder(2), ':') || estMot(flux.regarder(2), 'depuis'));
}

export function estUnMonde(flux: FluxTokens): boolean {
  return estMot(flux.actuel(), 'monde') && flux.regarder(1).type === 'CHAINE' && (estPonctuation(flux.regarder(2), ':') || estMot(flux.regarder(2), 'depuis'));
}

/** « depuis "bras.urdf" » : un chemin relatif, à côté du programme. */
function lireDepuis(flux: FluxTokens, extensions: string[], exemple: string): string {
  flux.avancer();
  const t = flux.actuel();
  if (t.type !== 'CHAINE') throw malEcrit(`le fichier s'écrit entre guillemets`, exemple, t.ligne);
  flux.avancer();
  const fichier = t.valeur;
  if (!extensions.some((e) => fichier.toLowerCase().endsWith(e))) {
    throw formatRefuse(fichier, extensions.join(', '), t.ligne);
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(fichier) || fichier.startsWith('/') || fichier.startsWith('\\') || /^[A-Za-z]:/.test(fichier) || fichier.split(/[\\/]/).includes('..') || /[\u0000-\u001f\u007f]/.test(fichier)) {
    throw cheminRefuse(fichier, t.ligne);
  }
  return fichier;
}

const FORMES = ['boite', 'cylindre', 'sphere', 'modele'];

function lireForme(flux: FluxTokens, exemple: string): FormePiece {
  const t = flux.avancer();
  const genre = mot(t);
  if (genre === 'boite') {
    const ligne = flux.actuel().ligne;
    const a = nombre(flux, 'la longueur', EXEMPLES_ROBOTS.boite);
    if (!flux.accepter('MOT_CLE', 'par') && !(estMot(flux.actuel(), 'par') && flux.avancer())) throw malEcrit(`une boîte a trois côtés`, EXEMPLES_ROBOTS.boite, ligne);
    const b = nombre(flux, 'la largeur', EXEMPLES_ROBOTS.boite);
    if (!flux.accepter('MOT_CLE', 'par') && !(estMot(flux.actuel(), 'par') && flux.avancer())) throw malEcrit(`une boîte a trois côtés`, EXEMPLES_ROBOTS.boite, ligne);
    const c = nombre(flux, 'la hauteur', EXEMPLES_ROBOTS.boite);
    const facteur = uniteDeLongueur(flux);
    if (facteur === undefined) throw unite(`la taille de la boîte`, 'metres, centimetres ou millimetres', EXEMPLES_ROBOTS.boite, ligne);
    flux.avancer();
    const cotes = [a, b, c].map((v) => borner(v * facteur, BORNES_ROBOTS.longueur, 'la taille', ligne));
    if (cotes.some((v) => v <= 0)) throw malEcrit(`les côtés d'une boîte sont plus grands que zéro`, EXEMPLES_ROBOTS.boite, ligne);
    return { genre: 'boite', longueur: cotes[0]!, largeur: cotes[1]!, hauteur: cotes[2]! };
  }
  if (genre === 'cylindre') {
    const rayon = longueur(flux, 'le rayon', EXEMPLES_ROBOTS.cylindre);
    attendreMot(flux, 'rayon', EXEMPLES_ROBOTS.cylindre);
    if (!flux.accepter('MOT_CLE', 'et')) throw malEcrit(`un cylindre a un rayon et une largeur`, EXEMPLES_ROBOTS.cylindre, flux.actuel().ligne);
    const largeur = longueur(flux, 'la largeur', EXEMPLES_ROBOTS.cylindre);
    if (!estMot(flux.actuel(), 'large', 'long', 'haut')) throw malEcrit(`il manque « de large »`, EXEMPLES_ROBOTS.cylindre, flux.actuel().ligne);
    flux.avancer();
    if (rayon <= 0 || largeur <= 0) throw malEcrit(`un cylindre a un rayon et une largeur plus grands que zéro`, EXEMPLES_ROBOTS.cylindre, t.ligne);
    return { genre: 'cylindre', rayon, largeur };
  }
  if (genre === 'sphere') {
    const rayon = longueur(flux, 'le rayon', EXEMPLES_ROBOTS.sphere);
    attendreMot(flux, 'rayon', EXEMPLES_ROBOTS.sphere);
    if (rayon <= 0) throw malEcrit(`une sphère a un rayon plus grand que zéro`, EXEMPLES_ROBOTS.sphere, t.ligne);
    return { genre: 'sphere', rayon };
  }
  const fichier = flux.actuel();
  if (fichier.type !== 'CHAINE') throw malEcrit('le modèle s\'écrit entre guillemets', 'chassis : modele "chassis.obj", 2 kilogrammes', fichier.ligne);
  flux.avancer();
  verifierModele(fichier.valeur, fichier.ligne);
  void exemple;
  return { genre: 'modele', fichier: fichier.valeur };
}

/** Un modèle 3d de pièce ou de monde : OBJ ou STL (lus par MuJoCo), chemin relatif. */
function verifierModele(fichier: string, ligne: number): void {
  if (!/\.(obj|stl)$/i.test(fichier)) throw formatRefuse(fichier, '.obj, .stl', ligne);
  if (/^[a-z][a-z0-9+.-]*:/i.test(fichier) || fichier.startsWith('/') || fichier.startsWith('\\') || /^[A-Za-z]:/.test(fichier) || fichier.split(/[\\/]/).includes('..') || /[\u0000-\u001f\u007f]/.test(fichier)) {
    throw cheminRefuse(fichier, ligne);
  }
}

function lirePiece(flux: FluxTokens, nom: string, ligne: number): PieceRobot {
  const forme = lireForme(flux, EXEMPLES_ROBOTS.boite);
  const exemple = forme.genre === 'cylindre' ? EXEMPLES_ROBOTS.cylindre : forme.genre === 'sphere' ? EXEMPLES_ROBOTS.sphere : EXEMPLES_ROBOTS.boite;
  let masseLue: number | undefined;
  let place: Vecteur3 | undefined;
  while (partieSuivante(flux, exemple)) {
    // « a 0, 9, -2 centimetres » : le « a » est un petit mot ; trois nombres séparés par des virgules.
    const avecA = flux.liaisonAvant()?.valeur === 'a';
    if (flux.actuel().type === 'NOMBRE' || estPonctuation(flux.actuel(), '-')) {
      const suivant = flux.regarder(1);
      // Un nombre seul (sans les deux autres de la place) : la masse, dont l'unité est exigée.
      if (!avecA && flux.actuel().type === 'NOMBRE' && ((suivant.type === 'IDENTIFIANT' && Object.hasOwn(MASSES, mot(suivant))) || !estPonctuation(suivant, ','))) {
        if (masseLue !== undefined) throw deja(`la pièce « ${nom} » a déjà sa masse`, flux.actuel().ligne);
        masseLue = masse(flux, exemple);
        if (masseLue <= 0) throw malEcrit(`la masse d'une pièce est plus grande que zéro`, exemple, ligne);
        continue;
      }
      if (place) throw deja(`la pièce « ${nom} » a déjà sa place`, flux.actuel().ligne);
      flux.accepterLiaison('a');
      place = enMetres(troisNombres(flux, 'la place de la pièce', exemple), 'la place de la pièce', exemple);
      continue;
    }
    throw malEcrit(`après la forme, une pièce dit sa masse et sa place`, exemple, flux.actuel().ligne);
  }
  return { nom, forme, ...(masseLue !== undefined ? { masse: masseLue } : {}), place: place ?? { x: 0, y: 0, z: 0 }, ligne };
}

function lireMoteur(flux: FluxTokens, nom: string, ligne: number): MoteurRobot {
  const exemple = EXEMPLES_ROBOTS.moteur;
  attendreMot(flux, 'fait', exemple);
  attendreMot(flux, 'tourner', exemple);
  const piece = nomEnMots(flux, (t) => estPonctuation(t, ','));
  if (!piece) throw malEcrit(`il manque la pièce que le moteur fait tourner`, exemple, ligne);
  let coupleMax: number | undefined;
  let modulation: string | undefined;
  let sens: string | undefined;
  let sujet: string | undefined;
  while (partieSuivante(flux, exemple)) {
    if (flux.actuel().type === 'NOMBRE') {
      const l = flux.actuel().ligne;
      const n = nombre(flux, 'le couple', exemple);
      // « 0,3 newtons metres au plus » (« newton metre », « N m »).
      if (!estMot(flux.actuel(), 'newton', 'newtons', 'n')) throw unite(`le couple`, 'newtons metres', exemple, l);
      flux.avancer();
      if (!estMot(flux.actuel(), 'metre', 'metres', 'm')) throw unite(`le couple`, 'newtons metres', exemple, l);
      flux.avancer();
      if (!estMot(flux.actuel(), 'plus')) throw malEcrit('le couple est le plus fort que le moteur donne (« au plus »)', exemple, l);
      flux.avancer();
      if (!(n > 0)) throw malEcrit(`le couple d'un moteur est plus grand que zéro`, exemple, l);
      coupleMax = borner(n, BORNES_ROBOTS.couple, 'le couple', l);
      continue;
    }
    if (estMot(flux.actuel(), 'commande')) {
      flux.avancer();
      if (!flux.accepter('MOT_CLE', 'par') && !(estMot(flux.actuel(), 'par') && flux.avancer())) throw malEcrit(`il manque « par »`, exemple, flux.actuel().ligne);
      if (flux.actuel().type === 'CHAINE') {
        // « commande par "/cmd_vel" » : une roue d'une base différentielle (l'analyse vérifie la paire).
        const t = flux.avancer();
        if (!/^\/[A-Za-z0-9_/]+$/.test(t.valeur)) throw sujetInvalide(t.valeur, t.ligne);
        sujet = t.valeur;
        continue;
      }
      if (!estNomDeBroche(flux.actuel())) throw malEcrit(`il manque la broche en modulation, par son nom`, exemple, flux.actuel().ligne);
      modulation = flux.avancer().valeur;
      if (flux.accepter('MOT_CLE', 'et')) {
        if (!estNomDeBroche(flux.actuel())) throw malEcrit(`il manque la sortie qui donne le sens, par son nom`, exemple, flux.actuel().ligne);
        sens = flux.avancer().valeur;
      }
      continue;
    }
    throw malEcrit(`un moteur dit son couple et sa commande`, exemple, flux.actuel().ligne);
  }
  if (coupleMax === undefined) throw malEcrit(`le moteur « ${nom} » ne dit pas son couple`, exemple, ligne);
  return { nom, piece, coupleMax, ...(modulation ? { modulation } : {}), ...(sens ? { sens } : {}), ...(sujet ? { sujet } : {}), ligne };
}

function lireCodeur(flux: FluxTokens, nom: string, ligne: number): CodeurRobot {
  const exemple = EXEMPLES_ROBOTS.codeur;
  attendreMot(flux, 'sur', exemple);
  const piece = nomEnMots(flux, (t) => estPonctuation(t, ','));
  if (!piece) throw malEcrit(`il manque la pièce dont le codeur compte les tours`, exemple, ligne);
  let fentes: number | undefined;
  let entree: string | undefined;
  while (partieSuivante(flux, exemple)) {
    if (flux.actuel().type === 'NOMBRE') {
      fentes = entier(flux, 'le nombre de fentes', exemple, BORNES_ROBOTS.fentes);
      attendreMot(flux, 'fentes', exemple);
      if (!flux.accepter('MOT_CLE', 'par') && !(estMot(flux.actuel(), 'par') && flux.avancer())) throw malEcrit(`il manque « par tour »`, exemple, flux.actuel().ligne);
      attendreMot(flux, 'tour', exemple);
      continue;
    }
    if (estMot(flux.actuel(), 'vers')) {
      entree = versBroche(flux, exemple);
      continue;
    }
    throw malEcrit(`un codeur dit ses fentes et son entrée`, exemple, flux.actuel().ligne);
  }
  if (fentes === undefined) throw malEcrit(`le codeur « ${nom} » ne dit pas combien de fentes il compte par tour`, exemple, ligne);
  if (entree === undefined) throw malEcrit(`le codeur « ${nom} » ne dit pas vers quelle entrée il envoie ses impulsions`, exemple, ligne);
  return { nom, piece, fentes, entree, ligne };
}

const FACES: Record<string, FaceContact> = { avant: 'avant', arriere: 'arriere', gauche: 'gauche', droite: 'droite', dessus: 'dessus', dessous: 'dessous' };

function lireCapteur(flux: FluxTokens, genre: CapteurRobot['genre'], nom: string, ligne: number): CapteurRobot {
  if (genre === 'contact') {
    const exemple = EXEMPLES_ROBOTS.contact;
    const t = flux.actuel();
    if (!(t.type === 'IDENTIFIANT' || t.type === 'MOT_CLE') || !Object.hasOwn(FACES, mot(t))) throw malEcrit(`un contact dit sur quelle face de quelle pièce il est (avant, arriere, gauche, droite, dessus, dessous)`, exemple, t.ligne);
    flux.avancer();
    const piece = nomEnMots(flux, (x) => estPonctuation(x, ','));
    if (!piece) throw malEcrit(`il manque la pièce du contact`, exemple, ligne);
    if (!partieSuivante(flux, exemple) || !estMot(flux.actuel(), 'vers')) throw malEcrit(`le contact dit vers quelle entrée il va`, exemple, ligne);
    const entree = versBroche(flux, exemple);
    finDeLaLigne(flux, exemple);
    return { genre, nom, piece, face: FACES[mot(t)]!, entree, ligne };
  }
  if (genre === 'articulations') {
    const sujet = publieSur(flux, EXEMPLES_ROBOTS.articulations);
    finDeLaLigne(flux, EXEMPLES_ROBOTS.articulations);
    return { genre, nom, sujet, ligne };
  }
  const exemple = EXEMPLES_ROBOTS[genre];
  const { piece, place } = surLaPiece(flux, exemple);
  let sujet: string | undefined;
  let rayons: number | undefined;
  let bornes: { minimum: number; maximum: number } | undefined;
  let image: { largeur: number; hauteur: number } | undefined;
  let champ: number | undefined;
  while (partieSuivante(flux, exemple)) {
    const t = flux.actuel();
    if (estMot(t, 'publie')) {
      sujet = publieSur(flux, exemple);
      continue;
    }
    if (genre === 'laser' && t.type === 'NOMBRE' && estMot(flux.regarder(1), 'rayons', 'rayon')) {
      rayons = entier(flux, 'le nombre de rayons', exemple, BORNES_ROBOTS.rayons);
      flux.avancer();
      continue;
    }
    if ((genre === 'laser' || genre === 'distance') && t.type === 'NOMBRE') {
      bornes = portee(flux, exemple);
      continue;
    }
    if (genre === 'camera' && t.type === 'NOMBRE') {
      const largeur = entier(flux, 'la largeur de l\'image', exemple, BORNES_ROBOTS.pixels);
      if (!flux.accepter('MOT_CLE', 'par') && !(estMot(flux.actuel(), 'par') && flux.avancer())) throw malEcrit(`l'image a une largeur et une hauteur`, exemple, t.ligne);
      image = { largeur, hauteur: entier(flux, 'la hauteur de l\'image', exemple, BORNES_ROBOTS.pixels) };
      continue;
    }
    if (genre === 'camera' && estMot(t, 'champ')) {
      flux.avancer();
      attendreMot(flux, 'vision', exemple);
      champ = angle(flux, 'le champ de vision', exemple);
      if (!(champ > 0 && champ < Math.PI)) throw malEcrit(`le champ de vision va de 0 à 180 degrés`, exemple, t.ligne);
      continue;
    }
    throw malEcrit(`cette partie ne va pas dans la ligne du capteur`, exemple, t.ligne);
  }
  if (!sujet) throw malEcrit(`le capteur « ${nom} » ne dit pas sur quel sujet il publie`, exemple, ligne);
  if (genre === 'laser') {
    if (!rayons || !bornes) throw malEcrit(`un laser dit son nombre de rayons et sa portée`, exemple, ligne);
    return { genre, nom, piece, place, rayons, minimum: bornes.minimum, maximum: bornes.maximum, sujet, ligne };
  }
  if (genre === 'distance') {
    if (!bornes) throw malEcrit(`un capteur de distance dit sa portée`, exemple, ligne);
    return { genre, nom, piece, place, minimum: bornes.minimum, maximum: bornes.maximum, sujet, ligne };
  }
  if (genre === 'camera') {
    if (!image || champ === undefined) throw malEcrit(`une caméra dit la taille de son image et son champ de vision`, exemple, ligne);
    return { genre, nom, piece, place, largeur: image.largeur, hauteur: image.hauteur, champ, sujet, ligne };
  }
  return { genre: 'centrale', nom, piece, place, sujet, ligne };
}

/** Le genre d'une ligne de robot, par le premier mot de son nom. */
function genreDeLigne(nom: string): 'moteur' | 'codeur' | CapteurRobot['genre'] | undefined {
  const premier = nom.split(' ')[0];
  if (premier === 'moteur') return 'moteur';
  if (premier === 'codeur') return 'codeur';
  if (premier === 'laser' || premier === 'camera' || premier === 'distance' || premier === 'contact') return premier;
  if (premier === 'articulation' || premier === 'articulations') return 'articulations';
  if (nom.startsWith('centrale inertielle')) return 'centrale';
  return undefined;
}

export function analyserRobot(flux: FluxTokens): Robot {
  const debut = flux.avancer();
  const nom = flux.avancer().valeur;
  if (!/^[a-z0-9_-]+$/u.test(nom)) throw nomInvalide(`le nom du robot « ${nom} »`, 'base', debut.ligne);
  const depuis = estMot(flux.actuel(), 'depuis') ? lireDepuis(flux, ['.urdf', '.xml'], EXEMPLES_ROBOTS.depuis) : undefined;
  const robot: Robot = { type: 'Robot', nom, ...(depuis ? { depuis } : {}), pieces: [], moteurs: [], codeurs: [], capteurs: [], ligne: debut.ligne };
  if (!flux.accepter('PONCTUATION', ':')) {
    if (depuis && finDeLigne(flux.actuel())) return robot;
    deuxPoints(flux, EXEMPLES_ROBOTS.robot);
  }
  const noms = new Map<string, number>();
  lignes(flux, () => {
    const l = flux.actuel().ligne;
    const nomLigne = nomEnMots(flux, (t) => estPonctuation(t, ':'));
    if (!nomLigne) throw malEcrit(`chaque ligne d'un robot commence par le nom d'une pièce, d'un moteur ou d'un capteur`, EXEMPLES_ROBOTS.boite, l);
    deuxPoints(flux, EXEMPLES_ROBOTS.boite);
    if (noms.has(nomLigne)) throw deja(`« ${nomLigne} » est déjà dans le robot « ${nom} » (ligne ${noms.get(nomLigne)})`, l);
    noms.set(nomLigne, l);
    if (FORMES.includes(mot(flux.actuel())) && !genreDeLigne(nomLigne)) {
      if (depuis) throw piecesDuFichier(nom, depuis, l);
      if (robot.pieces.length === BORNES_ROBOTS.pieces) throw limite(`un robot a au plus ${BORNES_ROBOTS.pieces} pièces`, l);
      robot.pieces.push(lirePiece(flux, nomLigne, l));
      return;
    }
    const genre = genreDeLigne(nomLigne);
    if (!genre) {
      throw ligneInconnue(`« ${nomLigne} » : une ligne de robot est une pièce (boite, cylindre, sphere, modele), un moteur, un codeur ou un capteur (laser, camera, centrale inertielle, distance, articulations, contact)`, l);
    }
    if (genre === 'moteur') robot.moteurs.push(lireMoteur(flux, nomLigne, l));
    else if (genre === 'codeur') robot.codeurs.push(lireCodeur(flux, nomLigne, l));
    else {
      if (robot.capteurs.length === BORNES_ROBOTS.capteurs) throw limite(`un robot a au plus ${BORNES_ROBOTS.capteurs} capteurs`, l);
      robot.capteurs.push(lireCapteur(flux, genre, nomLigne, l));
    }
    finDeLaLigne(flux, EXEMPLES_ROBOTS.boite);
  });
  if (!depuis && robot.pieces.length === 0) throw malEcrit(`le robot « ${nom} » n'a aucune pièce : sa première ligne décrit son corps`, EXEMPLES_ROBOTS.boite, debut.ligne);
  return robot;
}

/* ─── Le monde ────────────────────────────────────────────────────────── */

/** « avec couleur rouge et masse 0,5 et frottement 0,9 et rebond 0,3 ». */
function lireOptions(flux: FluxTokens, forme: FormeMonde, permises: string[], exemple: string): void {
  if (!flux.accepter('MOT_CLE', 'avec') && !(estMot(flux.actuel(), 'avec') && flux.avancer())) return;
  do {
    const t = flux.actuel();
    const nom = mot(t);
    if (!permises.includes(nom)) throw malEcrit(`« ${t.original ?? t.valeur} » n'est pas une option ici (${permises.join(', ')})`, `${exemple} avec ${permises[0]} …`, t.ligne);
    flux.avancer();
    if (nom === 'masse') {
      forme.masse = masse(flux, `${exemple} avec masse 0,5`, true);
      if (!(forme.masse > 0)) throw malEcrit('la masse est plus grande que zéro', `${exemple} avec masse 0,5`, t.ligne);
    } else if (nom === 'frottement' || nom === 'rebond') {
      const v = nombre(flux, `le ${nom}`, `${exemple} avec ${nom} 0,5`);
      if (!(v >= 0 && v <= (nom === 'rebond' ? 1 : 10))) throw malEcrit(`le ${nom} va de 0 à ${nom === 'rebond' ? 1 : 10}`, `${exemple} avec ${nom} 0,5`, t.ligne);
      forme[nom] = v;
    } else {
      const c = flux.actuel();
      const valeur = c.type === 'CHAINE' ? c.valeur : mot(c);
      flux.avancer();
      const couleur = Object.hasOwn(COULEURS_NOMMEES, valeur) ? COULEURS_NOMMEES[valeur]! : valeur;
      if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(couleur)) throw malEcrit(`« ${valeur} » n'est pas une couleur (${Object.keys(COULEURS_NOMMEES).filter((n) => n !== 'transparent').join(', ')}, ou "#d03030")`, `${exemple} avec couleur rouge`, c.ligne);
      forme.couleur = couleur;
    }
  } while (flux.accepter('MOT_CLE', 'et'));
}

function lireFormeMonde(flux: FluxTokens, noms: Map<string, number>): FormeMonde {
  const t = flux.avancer();
  const genre = mot(t);
  const ligne = t.ligne;
  let nom: string | undefined;
  if (flux.actuel().type === 'CHAINE' && genre !== 'modele') {
    nom = flux.avancer().valeur;
    if (!/^[a-z0-9_-]+$/u.test(nom)) throw nomInvalide(`le nom « ${nom} »`, 'mur', ligne);
    if (noms.has(nom)) throw deja(`« ${nom} » nomme déjà une forme ou un robot du monde (ligne ${noms.get(nom)})`, ligne);
    noms.set(nom, ligne);
  }
  if (genre === 'sol') {
    const exemple = EXEMPLES_ROBOTS.sol;
    const a = nombre(flux, 'la longueur du sol', exemple);
    if (!flux.accepter('MOT_CLE', 'par') && !(estMot(flux.actuel(), 'par') && flux.avancer())) throw malEcrit(`le sol a une longueur et une largeur`, exemple, ligne);
    const b = nombre(flux, 'la largeur du sol', exemple);
    const facteur = uniteDeLongueur(flux);
    if (facteur === undefined) throw unite(`la taille du sol`, 'metres, centimetres ou millimetres', exemple, ligne);
    flux.avancer();
    if (!(a > 0 && b > 0)) throw malEcrit(`le sol a une longueur et une largeur plus grandes que zéro`, exemple, ligne);
    const forme: FormeMonde = { genre: 'sol', ...(nom ? { nom } : {}), place: { x: 0, y: 0, z: 0 }, taille: { x: borner(a * facteur, BORNES_ROBOTS.longueur, 'le sol', ligne), y: borner(b * facteur, BORNES_ROBOTS.longueur, 'le sol', ligne), z: 0 }, ligne };
    lireOptions(flux, forme, ['frottement', 'rebond', 'couleur'], exemple);
    return forme;
  }
  if (genre === 'modele') {
    const exemple = EXEMPLES_ROBOTS.modele;
    const f = flux.actuel();
    if (f.type !== 'CHAINE') throw malEcrit(`le modèle s'écrit entre guillemets`, exemple, ligne);
    flux.avancer();
    verifierModele(f.valeur, ligne);
    const place = enMetres(troisNombres(flux, 'la place', exemple), 'la place', exemple);
    const forme: FormeMonde = { genre: 'modele', place, fichier: f.valeur, ligne };
    lireOptions(flux, forme, ['frottement', 'rebond', 'couleur'], exemple);
    return forme;
  }
  const exemple = genre === 'cube' ? EXEMPLES_ROBOTS.cube : EXEMPLES_ROBOTS.sphereMonde;
  const placeLue = troisNombres(flux, 'la place', exemple);
  let forme: FormeMonde;
  if (genre === 'cube') {
    const l = flux.actuel().ligne;
    const a = nombre(flux, 'la longueur', exemple);
    if (!flux.accepter('MOT_CLE', 'par') && !(estMot(flux.actuel(), 'par') && flux.avancer())) throw malEcrit(`un cube a trois côtés`, exemple, l);
    const b = nombre(flux, 'la largeur', exemple);
    if (!flux.accepter('MOT_CLE', 'par') && !(estMot(flux.actuel(), 'par') && flux.avancer())) throw malEcrit(`un cube a trois côtés`, exemple, l);
    const c = nombre(flux, 'la hauteur', exemple);
    const facteur = uniteDeLongueur(flux) ?? placeLue.facteur;
    if (facteur === undefined) throw unite(`la taille`, 'metres, centimetres ou millimetres', exemple, l);
    if (uniteDeLongueur(flux) !== undefined) flux.avancer();
    if (!(a > 0 && b > 0 && c > 0)) throw malEcrit(`les côtés d'un cube sont plus grands que zéro`, exemple, l);
    const [x, y, z] = [a, b, c].map((v) => borner(v * facteur, BORNES_ROBOTS.longueur, 'la taille', l));
    forme = { genre: 'cube', ...(nom ? { nom } : {}), place: enMetres(placeLue, 'la place', exemple, facteur), taille: { x: x!, y: y!, z: z! }, ligne };
  } else {
    attendreMot(flux, 'rayon', exemple);
    const n = nombre(flux, 'le rayon', exemple);
    const facteur = uniteDeLongueur(flux) ?? placeLue.facteur;
    if (facteur === undefined) throw unite(`le rayon`, 'metres, centimetres ou millimetres', exemple, ligne);
    if (uniteDeLongueur(flux) !== undefined) flux.avancer();
    const rayon = borner(n * facteur, BORNES_ROBOTS.longueur, 'le rayon', ligne);
    if (!(rayon > 0)) throw malEcrit(`une sphère a un rayon plus grand que zéro`, exemple, ligne);
    forme = { genre: 'sphere', ...(nom ? { nom } : {}), place: enMetres(placeLue, 'la place', exemple, facteur), rayon, ligne };
  }
  lireOptions(flux, forme, ['couleur', 'masse', 'frottement', 'rebond'], exemple);
  return forme;
}

export function analyserMonde(flux: FluxTokens): Monde {
  const debut = flux.avancer();
  const nom = flux.avancer().valeur;
  if (!/^[a-z0-9_-]+$/u.test(nom)) throw nomInvalide(`le nom du monde « ${nom} »`, 'salle', debut.ligne);
  const depuis = estMot(flux.actuel(), 'depuis') ? lireDepuis(flux, ['.sdf', '.xml', '.world'], EXEMPLES_ROBOTS.mondeDepuis) : undefined;
  const monde: Monde = { type: 'Monde', nom, ...(depuis ? { depuis } : {}), formes: [], robots: [], ligne: debut.ligne };
  if (!flux.accepter('PONCTUATION', ':')) {
    if (depuis && finDeLigne(flux.actuel())) return monde;
    deuxPoints(flux, EXEMPLES_ROBOTS.monde);
  }
  const noms = new Map<string, number>();
  lignes(flux, () => {
    const t = flux.actuel();
    const l = t.ligne;
    if (estMot(t, 'sol', 'cube', 'sphere', 'modele')) {
      if (monde.formes.length === BORNES_ROBOTS.formes) throw limite(`un monde a au plus ${BORNES_ROBOTS.formes} formes`, l);
      if (estMot(t, 'sol') && monde.formes.some((f) => f.genre === 'sol')) throw deja('le monde a déjà un sol', l);
      monde.formes.push(lireFormeMonde(flux, noms));
    } else if (estMot(t, 'lumiere')) {
      flux.avancer();
      attendreMot(flux, 'soleil', EXEMPLES_ROBOTS.soleil);
      attendreMot(flux, 'venant', EXEMPLES_ROBOTS.soleil);
      const lu = troisNombres(flux, 'la direction', EXEMPLES_ROBOTS.soleil);
      const [x, y, z] = lu.valeurs;
      if (x === 0 && y === 0 && z === 0) throw malEcrit(`la direction de la lumière n'est pas nulle`, EXEMPLES_ROBOTS.soleil, l);
      monde.soleil = { x, y, z };
    } else if (estMot(t, 'robot') && flux.regarder(1).type === 'CHAINE') {
      flux.avancer();
      const nomRobot = flux.avancer().valeur;
      if (noms.has(nomRobot)) throw deja(`« ${nomRobot} » nomme déjà une forme ou un robot du monde (ligne ${noms.get(nomRobot)})`, l);
      noms.set(nomRobot, l);
      const place = enMetres(troisNombres(flux, 'la place du robot', EXEMPLES_ROBOTS.robotMonde), 'la place du robot', EXEMPLES_ROBOTS.robotMonde);
      let regard: Vecteur3 = { x: 1, y: 0, z: 0 };
      if (estMot(flux.actuel(), 'regardant')) {
        flux.avancer();
        attendreMot(flux, 'vers', EXEMPLES_ROBOTS.robotMonde);
        const [x, y, z] = troisNombres(flux, 'la direction du regard', EXEMPLES_ROBOTS.robotMonde).valeurs;
        if (x === 0 && y === 0) throw malEcrit(`le robot regarde une direction à l'horizontale, pas nulle`, EXEMPLES_ROBOTS.robotMonde, l);
        regard = { x, y, z };
      }
      const r: RobotDansLeMonde = { nom: nomRobot, place, regard, ligne: l };
      monde.robots.push(r);
    } else {
      throw malEcrit(`une ligne de monde est un sol, un cube, une sphère, un modèle, la lumière du soleil ou un robot`, EXEMPLES_ROBOTS.cube, l);
    }
    finDeLaLigne(flux, EXEMPLES_ROBOTS.cube);
  });
  return monde;
}
