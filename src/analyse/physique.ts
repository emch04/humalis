/**
 * La physique des scènes 3d.
 *
 * Une scène 3d « a de la physique » quand une de ses formes a une masse, quand elle a un véhicule, un personnage,
 * une gravité écrite ou une caméra qui ne traverse pas les murs, ou quand la page pousse, conduit ou lance un rayon.
 * Alors :
 * - une forme avec masse, un véhicule, un personnage sont des corps qui bougent ; leur place est celle d'une fiche
 *   (x, y, z écrits « caisse.x, caisse.y, caisse.z »), que Humalis réécrit à chaque image ;
 * - les autres cubes, sphères, plans et modèles sont immobiles et solides, sauf ceux dessinés à la place d'un corps
 *   (le modèle d'un personnage suit son corps, il ne le heurte pas).
 *
 * L'analyse écrit en tête de « a chaque image » (qu'elle ajoute s'il manque) le pas de la physique, puis, pour chaque
 * corps, « changer caisse par <le corps relu> » : des lignes ordinaires, analysées et traduites comme les autres.
 */
import type { Evenement, Expression, Instruction } from '../parser/ast.js';
import type { FormeScene, PhysiqueJeu, Scene, ValeurJeu } from '../parser/ast-jeux.js';
import type { Hote } from './interactions.js';
import { type TypeValeur, BOOLEEN, NOMBRE, estConnu, decrireType } from './types.js';

/** Ce que la représentation intermédiaire et les cibles lisent d'une forme d'une scène qui a de la physique. */
export type RolePhysique = 'mobile' | 'fixe';

/** Le rôle de chaque forme d'une scène qui a de la physique ; une forme sans rôle n'est pas solide. */
export const ROLES_PHYSIQUES = new WeakMap<FormeScene, RolePhysique>();

/**
 * « camera qui suit heros » quand heros est la fiche d'un personnage : de combien la caméra vise au-dessus de ses pieds.
 * Les trois quarts de sa taille, le haut du corps : un géant et une souris sont cadrés pareil. Une autre fiche (une
 * voiture, une balle) n'a pas d'entrée : la caméra vise son point.
 */
export const HAUTEURS_VISEES = new WeakMap<FormeScene, Expression>();
const HAUT_DU_CORPS = 0.75;

function hauteurVisee(taille: Expression): Expression {
  const part: Expression = { type: 'Nombre', valeur: HAUT_DU_CORPS, ligne: taille.ligne };
  if (taille.type === 'Nombre') return { ...part, valeur: Number((taille.valeur * HAUT_DU_CORPS).toPrecision(15)) };
  return { type: 'Calcul', operateur: '*', gauche: taille, droite: part, ligne: taille.ligne };
}

/** Les scènes 3d qui ont de la physique. */
export const SCENES_PHYSIQUES = new WeakSet<Scene>();

/** Les lignes déjà écrites dans une page (l'analyse peut passer deux fois sur le même arbre). */
const PAGES_ECRITES = new WeakSet<Instruction[]>();

/** « avancer » : le pas de la physique, écrit en tête de « a chaque image ». */
export const PAS_PHYSIQUE: PhysiqueJeu['operation'] = 'avancer';

/** « ce que touche le rayon … » : une fiche. */
export const TYPE_RAYON: TypeValeur = {
  genre: 'fiche',
  champs: [
    { nom: 'touche', type: BOOLEEN },
    { nom: 'distance', type: NOMBRE },
    { nom: 'x', type: NOMBRE },
    { nom: 'y', type: NOMBRE },
    { nom: 'z', type: NOMBRE },
  ],
};

/** Les champs qu'un corps réécrit dans sa fiche, quand elle les a : x, y, z toujours. */
export const CHAMPS_CORPS_NOMBRES = ['x', 'y', 'z', 'vitesse_x', 'vitesse_y', 'vitesse_z', 'rotation'] as const;

/** Un corps qui bouge : sa forme, la fiche qui porte sa place (ou la liste de ces fiches), sa scène. */
interface CorpsMobile {
  forme: FormeScene;
  scene: Scene;
  /** La fiche (heros, partie.heros) ou, pour une forme dans « pour chaque caisse dans caisses », la liste. */
  chemin: Expression;
  liste: boolean;
  texte: string;
}

/** « heros », « partie.heros » : le chemin écrit, ou undefined pour une autre valeur. */
export function cheminTexte(e: Expression | undefined): string | undefined {
  if (!e) return undefined;
  if (e.type === 'Reference') return e.nom;
  if (e.type === 'AccesChamp') {
    const objet = cheminTexte(e.objet);
    return objet === undefined ? undefined : `${objet}.${e.champ}`;
  }
  return undefined;
}

/** La fiche dont x, y et z sont écrits « f.x, f.y, f.z » ; undefined sinon. */
function ficheDeLaPlace(forme: FormeScene): Expression | undefined {
  const champ = (e: Expression | undefined, nom: string) => (e?.type === 'AccesChamp' && e.champ === nom ? e.objet : undefined);
  const fx = champ(forme.x, 'x');
  const fy = champ(forme.y, 'y');
  const fz = champ(forme.z, 'z');
  const t = cheminTexte(fx);
  return t !== undefined && t === cheminTexte(fy) && t === cheminTexte(fz) ? fx : undefined;
}

/** Vrai si cette valeur lit ce chemin (« heros », « heros.y + 0,9 », « partie.heros.x »). */
function lit(e: unknown, chemin: string): boolean {
  if (!e || typeof e !== 'object') return false;
  if (Array.isArray(e)) return e.some((x) => lit(x, chemin));
  const t = cheminTexte(e as Expression);
  if (t !== undefined && (t === chemin || t.startsWith(`${chemin}.`))) return true;
  return Object.values(e).some((x) => lit(x, chemin));
}

const estMobile = (f: FormeScene) => f.masse !== undefined || f.genre === 'vehicule' || f.genre === 'personnage';
const SOLIDES = new Set(['cube', 'sphere', 'plan', 'modele', 'terrain']);

function parcourir(instructions: Instruction[], f: (i: Instruction) => void): void {
  for (const i of instructions) {
    f(i);
    const r = i as unknown as Record<string, unknown>;
    for (const champ of ['corps', 'alors', 'sinon', 'siErreur']) if (Array.isArray(r[champ])) parcourir(r[champ] as Instruction[], f);
    if (i.type === 'Selon') for (const c of i.cas) parcourir(c.corps, f);
  }
}

/** Les formes d'une scène, avec la boucle qui les répète (« pour chaque caisse dans caisses »), la plus proche d'abord. */
function formesAvecBoucles(corps: Instruction[], boucles: { variable: string; liste: Expression }[] = [], sortie: { forme: FormeScene; boucles: { variable: string; liste: Expression }[] }[] = []) {
  for (const i of corps) {
    if (i.type === 'FormeScene') {
      sortie.push({ forme: i, boucles });
      if (i.corps) formesAvecBoucles(i.corps, boucles, sortie);
    } else if (i.type === 'Boucle') formesAvecBoucles(i.corps, [{ variable: i.variable, liste: i.liste }, ...boucles], sortie);
    else if (i.type === 'Condition') {
      formesAvecBoucles(i.alors, boucles, sortie);
      formesAvecBoucles(i.sinon ?? [], boucles, sortie);
    } else if (i.type === 'Selon') for (const c of i.cas) formesAvecBoucles(c.corps, boucles, sortie);
  }
  return sortie;
}

/**
 * Le passage de la page avant son analyse : les scènes qui ont de la physique, le rôle de chaque forme, et les
 * lignes écrites en tête de « a chaque image ». Les erreurs de forme (une masse sans fiche) sont dites ici.
 */
export function preparerPhysique(hote: Hote, corps: Instruction[]): void {
  const texte = JSON.stringify(corps);
  const phrases = /"type":"PhysiqueJeu"/.test(texte) || /"operation":"(rayon|vitesse)"/.test(texte);
  const scenes: Scene[] = [];
  parcourir(corps, (i) => {
    if (i.type === 'Scene' && i.troisD) scenes.push(i);
  });
  const mobiles: CorpsMobile[] = [];
  for (const scene of scenes) {
    const formes = formesAvecBoucles(scene.corps);
    const physique = phrases || scene.gravite !== undefined || formes.some(({ forme }) => estMobile(forme) || forme.sansTraverser);
    if (!physique) continue;
    SCENES_PHYSIQUES.add(scene);
    // Les corps qui bougent : leur place est celle d'une fiche.
    for (const { forme, boucles } of formes) {
      if (!estMobile(forme)) continue;
      const quoi = forme.genre === 'vehicule' ? 'un véhicule' : forme.genre === 'personnage' ? 'un personnage' : 'une forme avec masse';
      const exemple = forme.genre === 'vehicule' ? 'vehicule a voiture.x, voiture.y, voiture.z avec …' : forme.genre === 'personnage' ? 'personnage a heros.x, heros.y, heros.z de 1,8 metres' : 'cube a caisse.x, caisse.y, caisse.z de 1 par 1 par 1 avec masse 10';
      const fiche = ficheDeLaPlace(forme);
      if (!fiche) {
        hote.erreur(`${quoi} bouge, et Humalis réécrit sa place dans une fiche : écrivez x, y et z de la même fiche (${exemple}).`, forme.ligne);
        continue;
      }
      const racine = fiche.type === 'Reference' ? fiche.nom : undefined;
      const boucle = racine !== undefined ? boucles.find((b) => b.variable === racine) : undefined;
      if (boucle) {
        if (boucles[0] !== boucle || boucles.length > 1) {
          hote.erreur(`${quoi} répété se place dans une seule boucle, « pour chaque ${racine} dans … », sans boucle autour.`, forme.ligne);
          continue;
        }
        const liste = cheminTexte(boucle.liste);
        if (liste === undefined) {
          hote.erreur(`les corps répétés viennent d’une liste gardée dans une variable (pour chaque caisse dans caisses) : Humalis y réécrit leur place.`, forme.ligne);
          continue;
        }
        mobiles.push({ forme, scene, chemin: boucle.liste, liste: true, texte: liste });
      } else {
        const t = cheminTexte(fiche)!;
        const variableDeBoucle = fiche.type === 'AccesChamp' && boucles.some((b) => t.startsWith(`${b.variable}.`));
        if (variableDeBoucle) {
          hote.erreur(`${quoi} répété a la place d’un élément de la liste parcourue (pour chaque caisse dans caisses : … a caisse.x, caisse.y, caisse.z).`, forme.ligne);
          continue;
        }
        mobiles.push({ forme, scene, chemin: fiche, liste: false, texte: t });
      }
    }
    const vus = new Map<string, number>();
    for (const m of mobiles.filter((c) => c.scene === scene)) {
      const deja = vus.get(m.texte);
      if (deja !== undefined) hote.erreur(`« ${m.texte} » porte déjà un corps (ligne ${deja}) : une fiche, un seul corps.`, m.forme.ligne);
      else vus.set(m.texte, m.forme.ligne);
      ROLES_PHYSIQUES.set(m.forme, 'mobile');
    }
    // La caméra qui suit la fiche d'un personnage vise le haut de son corps.
    for (const { forme } of formes) {
      if (forme.genre !== 'poursuite') continue;
      const suivie = cheminTexte(forme.suivi);
      const taille = mobiles.find((m) => m.scene === scene && !m.liste && m.texte === suivie && m.forme.genre === 'personnage')?.forme.hauteur;
      if (taille) HAUTEURS_VISEES.set(forme, hauteurVisee(taille));
    }
    // Les autres formes solides : immobiles, sauf celles dont la place lit un corps (« heros.y + 0,9 ») : elles le suivent.
    for (const { forme, boucles } of formes) {
      if (!SOLIDES.has(forme.genre) || estMobile(forme)) continue;
      const place = [forme.x, forme.y, forme.z];
      const suitUnCorps = mobiles.some((m) => {
        if (m.scene !== scene) return false;
        if (!m.liste) return lit(place, m.texte);
        return boucles.some((b) => cheminTexte(b.liste) === m.texte && lit(place, b.variable));
      });
      if (!suitUnCorps) ROLES_PHYSIQUES.set(forme, 'fixe');
    }
  }
  if (mobiles.length === 0 && scenes.every((s) => !SCENES_PHYSIQUES.has(s))) return;
  if (PAGES_ECRITES.has(corps)) return;
  PAGES_ECRITES.add(corps);
  // « a chaque image » : le pas de la physique, puis chaque corps relu dans sa fiche ; ajouté s'il manque.
  let image = corps.find((i): i is Evenement => i.type === 'Evenement' && i.genre === 'image');
  const ligne = image?.ligne ?? scenes.find((s) => SCENES_PHYSIQUES.has(s))!.ligne;
  if (!image) {
    image = { type: 'Evenement', genre: 'image', corps: [], ligne };
    corps.push(image);
  }
  const relire: Instruction[] = [];
  const ecrits = new Set<string>();
  for (const m of mobiles) {
    if (ecrits.has(m.texte)) continue;
    ecrits.add(m.texte);
    const champs: string[] = [];
    let racine: Expression = m.chemin;
    while (racine.type === 'AccesChamp') {
      champs.unshift(racine.champ);
      racine = racine.objet;
    }
    if (racine.type !== 'Reference') continue;
    const valeur: ValeurJeu = { type: 'ValeurJeu', operation: 'corps', gauche: m.chemin, ...(m.liste ? { liste: true } : {}), ligne };
    relire.push({ type: 'Affectation', nom: racine.nom, ...(champs.length ? { champs } : {}), valeur, ligne });
  }
  image.corps.unshift({ type: 'PhysiqueJeu', operation: PAS_PHYSIQUE, ligne }, ...relire);
}

/** Les champs qu'un corps réécrit dans cette fiche : x, y, z, et ceux de la vitesse, la rotation et au_sol qu'elle a. */
export function champsDuCorps(type: TypeValeur): string[] {
  if (type.genre !== 'fiche') return ['x', 'y', 'z'];
  const a = (nom: string, genre: 'nombre' | 'booleen') => type.champs.some((c) => c.nom === nom && (!estConnu(c.type) || c.type.genre === genre));
  return [...CHAMPS_CORPS_NOMBRES.filter((c) => a(c, 'nombre')), ...(a('au_sol', 'booleen') ? ['au_sol'] : [])];
}

/** Les vérifications d'une forme 3d dans la physique : masse, rebond, frottement, roues, taille d'un personnage. */
export function formePhysique(hote: Hote, forme: FormeScene, nombre: (e: Expression, message: string) => void): void {
  const ecrit = (e: Expression | undefined) => (e?.type === 'Nombre' ? e.valeur : undefined);
  if (forme.masse) {
    nombre(forme.masse, 'la masse est un nombre de kilogrammes');
    const m = ecrit(forme.masse);
    if (m !== undefined && m <= 0) hote.erreur(`la masse est plus grande que 0 : ${m} kg n’en est pas une. Sans masse, la forme est immobile et solide.`, forme.ligne);
  }
  if (forme.rebond) {
    nombre(forme.rebond, 'le rebond est un nombre, de 0 à 1');
    const r = ecrit(forme.rebond);
    if (r !== undefined && (r < 0 || r > 1)) hote.erreur(`le rebond va de 0 (aucun) à 1 (sans perte) : ${r} n’en est pas un.`, forme.ligne);
  }
  if (forme.frottement) {
    nombre(forme.frottement, 'le frottement est un nombre, de 0 à 1 ou un peu plus');
    const f = ecrit(forme.frottement);
    if (f !== undefined && f < 0) hote.erreur(`le frottement est positif ou nul : ${f} n’en est pas un.`, forme.ligne);
  }
  if (forme.roues) {
    nombre(forme.roues.rayon, 'le rayon des roues est un nombre de mètres');
    const r = ecrit(forme.roues.rayon);
    if (r !== undefined && r <= 0) hote.erreur(`le rayon des roues est plus grand que 0 : ${r} n’en est pas un.`, forme.ligne);
  }
  if (forme.genre === 'personnage' && forme.hauteur) {
    nombre(forme.hauteur, 'la taille d’un personnage est un nombre de mètres');
    const h = ecrit(forme.hauteur);
    if (h !== undefined && (h < 0.5 || h > 20)) hote.erreur(`un personnage mesure de 0,5 à 20 mètres : ${h} n’en est pas une taille.`, forme.ligne);
  }
  if (forme.genre === 'vehicule' && forme.fichier !== undefined && !/\.(glb|gltf)$/i.test(forme.fichier)) {
    hote.erreur(`« ${forme.fichier} » n’est pas un modèle glTF : enregistrez-le en .glb (par exemple depuis Blender : Fichier › Exporter › glTF 2.0).`, forme.ligne);
  }
  if (forme.genre === 'vehicule') {
    // Le châssis : la boîte de la fiche (largeur, hauteur, profondeur).
    const fiche = ficheDeLaPlace(forme);
    if (fiche) {
      const type = hote.typeDe(fiche);
      const a = (nom: string) => type.genre === 'fiche' && type.champs.some((c) => c.nom === nom);
      if (estConnu(type) && type.genre === 'fiche' && !(a('largeur') && a('hauteur') && a('profondeur'))) {
        hote.erreur(`la fiche d’un véhicule a sa largeur, sa hauteur et sa profondeur (la boîte de la caisse, roues comprises) : ${decrireType(type)} ne les a pas.`, forme.ligne);
      } else {
        // La caisse : la boîte de sa fiche.
        forme.largeur ??= { type: 'AccesChamp', objet: fiche, champ: 'largeur', ligne: forme.ligne };
        forme.hauteur ??= { type: 'AccesChamp', objet: fiche, champ: 'hauteur', ligne: forme.ligne };
        forme.profondeur ??= { type: 'AccesChamp', objet: fiche, champ: 'profondeur', ligne: forme.ligne };
      }
    }
  }
}

/** « pousser … », « appliquer une force … », « conduire … », « deplacer … de x, y, z » : dans un événement d'une page qui a de la physique. */
export function phrasePhysique(hote: Hote, p: PhysiqueJeu, o: { dansUnEvenement: boolean; aDeLaPhysique: boolean; genres: ReadonlySet<string>; nombre: (e: Expression, message: string) => void; fiche3d: (e: Expression, exemple: string) => void }): void {
  if (p.operation === 'avancer') return;
  const exemples = { pousser: 'pousser caisse de 0, 6, 0', force: 'appliquer une force de 0, 0, -20 a caisse', conduire: 'conduire voiture avec acceleration 1 et direction 0 et frein 0', deplacer: 'deplacer heros de 2 * ecart, 0, 0' } as const;
  const exemple = exemples[p.operation];
  if (!o.dansUnEvenement) {
    hote.erreur(`« ${exemple.split(' ')[0]} » s’écrit dans un événement ou dans « a chaque image » : ${exemple}.`, p.ligne);
    return;
  }
  if (!o.aDeLaPhysique) {
    hote.erreur(`« ${exemple} » fait bouger un corps d’une scène 3d, et la page n’en a pas : cube a caisse.x, caisse.y, caisse.z de 1 par 1 par 1 avec masse 10.`, p.ligne);
    return;
  }
  if (p.operation === 'conduire' && !o.genres.has('vehicule')) hote.erreur(`« conduire » vise un véhicule de la scène, et elle n’en a pas : vehicule a voiture.x, voiture.y, voiture.z avec modele "voiture.glb" et masse 1200 et 4 roues de rayon 0,35`, p.ligne);
  if (p.operation === 'deplacer' && !o.genres.has('personnage')) hote.erreur(`« deplacer … de x, y, z » vise un personnage de la scène, et elle n’en a pas : personnage a heros.x, heros.y, heros.z de 1,8 metres`, p.ligne);
  if (p.objet) o.fiche3d(p.objet, exemple);
  for (const v of p.vecteur ?? []) o.nombre(v, 'chaque nombre du vecteur (x, y, z) est un nombre');
  for (const [nom, v] of [['l’accélération', p.acceleration], ['la direction', p.direction], ['le frein', p.frein]] as const) {
    if (!v) continue;
    o.nombre(v, `${nom} est un nombre, de -1 à 1`);
    if (v.type === 'Nombre' && (v.valeur < -1 || v.valeur > 1)) hote.erreur(`${nom} va de -1 à 1 : ${v.valeur} n’en est pas une.`, p.ligne);
  }
}
