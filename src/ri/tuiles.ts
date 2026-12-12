/**
 * Les cartes de Tiled (plan 2026-12-01-jeux-niveaux-2-3, phrases 12 et 15) : « tuiles "niveau1.tmj" a 0, 0 »
 * et « deplacer heros sans traverser la couche "murs" de "niveau1.tmj" ».
 *
 * La commande lit chaque carte à la compilation (format JSON de Tiled, orthogonal, données non compressées,
 * jeux de tuiles intégrés ou dans un .tsj à côté) et la range dans `application.cartesTuiles` sous une forme
 * simple, la même pour chaque cible : les couches de tuiles (aplaties), leurs numéros en texte, et les jeux
 * de tuiles avec leur image, recopiée comme les autres images. Les erreurs (fichier absent, couche inconnue,
 * format compressé) sont dites à la compilation, à la ligne qui nomme la carte.
 */
import { posix } from 'node:path';
import { cheminDeRessource, estExtensionImageMedia } from './chemins-ressources.js';
import type { Application } from './types.js';

/** Une couche de tuiles : ses numéros (0 pour une case vide), ligne après ligne, séparés par des virgules. */
export interface CoucheTuilesRI {
  nom: string;
  visible: boolean;
  opacite: number;
  donnees: string;
}

/** Un jeu de tuiles : une image découpée en cases. `premier` est le numéro de sa première tuile. */
export interface JeuTuilesRI {
  premier: number;
  /** L'image, relative au fichier Humalis (recopiée avec les autres). */
  image: string;
  colonnes: number;
  nombre: number;
  largeurTuile: number;
  hauteurTuile: number;
  marge: number;
  espacement: number;
}

/** Une carte : sa taille en cases, la taille d'une case, ses couches de tuiles (dans l'ordre du dessin) et ses jeux de tuiles. */
export interface CarteTuilesRI {
  colonnes: number;
  lignes: number;
  largeurTuile: number;
  hauteurTuile: number;
  couches: CoucheTuilesRI[];
  jeux: JeuTuilesRI[];
}

/** Ce que la commande dit d'une carte refusée. */
export interface ErreurTuiles {
  message: string;
  ligne: number;
}

/** Les cartes nommées par le programme : chaque fichier, sa première ligne, et les couches que « deplacer » demande. */
function cartesNommees(application: Application): Map<string, { ligne: number; couches: Map<string, number> }> {
  const cartes = new Map<string, { ligne: number; couches: Map<string, number> }>();
  const voir = (x: unknown, ligne: number): void => {
    if (Array.isArray(x)) {
      for (const e of x) voir(e, ligne);
      return;
    }
    if (!x || typeof x !== 'object') return;
    const o = x as Record<string, unknown>;
    const ici = typeof o.ligne === 'number' ? o.ligne : ligne;
    const tuiles = o.type === 'forme' && o.genre === 'tuiles' && typeof o.fichier === 'string';
    const deplacer = o.type === 'jeu' && o.operation === 'deplacer' && typeof o.fichier === 'string';
    if (tuiles || deplacer) {
      const fichier = o.fichier as string;
      const carte = cartes.get(fichier) ?? { ligne: ici, couches: new Map<string, number>() };
      cartes.set(fichier, carte);
      if (deplacer && typeof o.couche === 'string' && !carte.couches.has(o.couche)) carte.couches.set(o.couche, ici);
    }
    for (const valeur of Object.values(o)) if (valeur && typeof valeur === 'object') voir(valeur, ici);
  };
  for (const e of [...application.ecrans, ...application.composants]) {
    voir(e.vue, 0);
    for (const g of e.gestionnaires) voir(g, g.ligne);
  }
  return cartes;
}

function nomCouche(couche: Record<string, unknown>): string {
  return typeof couche.name === 'string' && couche.name.trim() !== '' ? couche.name : 'sans nom';
}

/** Les numéros d'une couche : un tableau (Tiled par défaut) ou du base 64 sans compression. */
function numerosDe(couche: Record<string, unknown>, nomCarte: string): number[] {
  const etiquette = nomCouche(couche);
  if (Array.isArray(couche.data)) return couche.data.map((n) => Number(n) || 0);
  if (typeof couche.data === 'string' && couche.encoding === 'base64') {
    if (couche.compression) throw new Error(`la couche « ${etiquette} » de « ${nomCarte} » est compressée (${String(couche.compression)}) : dans Tiled, réglez la carte sur « Format de calque : CSV » ou « Base64 (sans compression) ».`);
    const octets = Buffer.from(couche.data, 'base64');
    const numeros: number[] = [];
    for (let i = 0; i + 3 < octets.length; i += 4) numeros.push(octets.readUInt32LE(i));
    return numeros;
  }
  throw new Error(`la couche « ${etiquette} » de « ${nomCarte} » n'a pas de données lisibles.`);
}

/** Les drapeaux de retournement de Tiled (les 3 bits du haut) : ignorés, la tuile est dessinée telle quelle. */
const SANS_DRAPEAUX = 0x1fffffff;

/** Une carte lue : sa forme simple ; `lire` rend le texte d'un fichier relatif au fichier Humalis, ou undefined. */
export function lireCarteTuiles(fichier: string, lire: (chemin: string) => string | undefined): CarteTuilesRI {
  const texte = lire(fichier);
  if (texte === undefined) throw new Error(`la carte « ${fichier} » est introuvable (elle est cherchée à côté du fichier Humalis).`);
  let carte: Record<string, unknown>;
  try {
    carte = JSON.parse(texte);
  } catch {
    throw new Error(`« ${fichier} » n'est pas une carte de Tiled au format JSON : dans Tiled, « Fichier › Exporter sous… » et choisissez « Carte JSON (*.tmj) ».`);
  }
  if (carte.type !== undefined && carte.type !== 'map') throw new Error(`« ${fichier} » n'est pas une carte de Tiled (type « ${String(carte.type)} »).`);
  if ((carte.orientation ?? 'orthogonal') !== 'orthogonal') throw new Error(`la carte « ${fichier} » est ${String(carte.orientation)} : Humalis lit les cartes orthogonales (des cases carrées ou rectangulaires).`);
  if (carte.infinite) throw new Error(`la carte « ${fichier} » est infinie : dans Tiled, décochez « Infinie » dans ses propriétés (une taille fixe).`);
  const colonnes = Number(carte.width);
  const lignes = Number(carte.height);
  const largeurTuile = Number(carte.tilewidth);
  const hauteurTuile = Number(carte.tileheight);
  if (![colonnes, lignes, largeurTuile, hauteurTuile].every((n) => Number.isInteger(n) && n > 0)) throw new Error(`la carte « ${fichier} » n'a pas de taille lisible (width, height, tilewidth, tileheight).`);
  const dossier = posix.dirname(fichier.split('\\').join('/'));
  // Les couches de tuiles, dans l'ordre du dessin ; les groupes sont aplatis, les calques d'objets et d'images ignorés.
  const couches: CoucheTuilesRI[] = [];
  const parcourir = (liste: unknown, visibleAuDessus: boolean, opaciteAuDessus: number, profondeur = 0) => {
    if (profondeur > 128) throw new Error(`la carte « ${fichier} » imbrique trop de groupes de couches.`);
    for (const c of Array.isArray(liste) ? (liste as Record<string, unknown>[]) : []) {
      if (!c || typeof c !== 'object') continue;
      const visible = visibleAuDessus && c.visible !== false;
      const opacite = opaciteAuDessus * (typeof c.opacity === 'number' ? c.opacity : 1);
      if (c.type === 'group') parcourir(c.layers, visible, opacite, profondeur + 1);
      else if (c.type === 'tilelayer') {
        const etiquette = nomCouche(c);
        const numeros = numerosDe(c, fichier).map((n) => n & SANS_DRAPEAUX);
        if (numeros.length !== colonnes * lignes) throw new Error(`la couche « ${etiquette} » de « ${fichier} » n'a pas ${colonnes} × ${lignes} cases.`);
        couches.push({ nom: typeof c.name === 'string' ? c.name : '', visible, opacite, donnees: numeros.join(',') });
      }
    }
  };
  parcourir(carte.layers, true, 1);
  const jeux: JeuTuilesRI[] = [];
  for (const j of Array.isArray(carte.tilesets) ? (carte.tilesets as Record<string, unknown>[]) : []) {
    if (!j || typeof j !== 'object') continue;
    const premier = Number(j.firstgid);
    if (!Number.isInteger(premier) || premier < 1) throw new Error(`un jeu de tuiles de « ${fichier} » a un identifiant de départ invalide.`);
    let jeu = j;
    let ici = dossier;
    if (typeof j.source === 'string') {
      if (!/\.(tsj|json)$/i.test(j.source)) throw new Error(`le jeu de tuiles « ${j.source} » de « ${fichier} » est au format XML : dans Tiled, exportez-le en JSON (.tsj), ou intégrez-le à la carte.`);
      const chemin = cheminDeRessource(dossier, j.source, fichier);
      const texteJeu = lire(chemin);
      if (texteJeu === undefined) throw new Error(`le jeu de tuiles « ${chemin} » de « ${fichier} » est introuvable.`);
      try {
        jeu = JSON.parse(texteJeu);
      } catch {
        throw new Error(`le jeu de tuiles « ${chemin} » n'est pas du JSON lisible.`);
      }
      ici = posix.dirname(chemin);
    }
    const nomJeu = typeof jeu.name === 'string' && jeu.name.trim() !== '' ? jeu.name : String(premier);
    if (typeof jeu.image !== 'string') throw new Error(`le jeu de tuiles « ${nomJeu} » de « ${fichier} » est une collection d'images : Humalis lit les jeux faits d'une seule image découpée en cases.`);
    const imageJeu = cheminDeRessource(ici, jeu.image, fichier);
    if (!estExtensionImageMedia(imageJeu)) {
      throw new Error(`l'image « ${jeu.image} » du jeu de tuiles « ${nomJeu} » de « ${fichier} » n'est pas une image (PNG, JPEG, WebP…).`);
    }
    jeux.push({
      premier,
      image: imageJeu,
      colonnes: Math.max(1, Number(jeu.columns) || 1),
      nombre: Number(jeu.tilecount) || 0,
      largeurTuile: Number(jeu.tilewidth) || largeurTuile,
      hauteurTuile: Number(jeu.tileheight) || hauteurTuile,
      marge: Number(jeu.margin) || 0,
      espacement: Number(jeu.spacing) || 0,
    });
  }
  jeux.sort((a, b) => a.premier - b.premier);
  return { colonnes, lignes, largeurTuile, hauteurTuile, couches, jeux };
}

/**
 * Lit les cartes nommées par le programme et les range dans `application.cartesTuiles`. Rend les erreurs
 * (vide si tout va bien) et les images des jeux de tuiles, à recopier avec les autres médias.
 */
export function chargerCartesTuiles(application: Application, lire: (chemin: string) => string | undefined): { erreurs: ErreurTuiles[]; images: { chemin: string; ligne: number }[] } {
  const erreurs: ErreurTuiles[] = [];
  const images: { chemin: string; ligne: number }[] = [];
  const cartes: Record<string, CarteTuilesRI> = {};
  for (const [fichier, { ligne, couches }] of cartesNommees(application)) {
    try {
      const carte = lireCarteTuiles(fichier, lire);
      cartes[fichier] = carte;
      for (const [couche, ligneCouche] of couches) {
        if (!carte.couches.some((c) => c.nom === couche)) {
          const noms = carte.couches.map((c) => c.nom);
          erreurs.push({ message: `la carte « ${fichier} » n'a pas de couche de tuiles « ${couche} ». ${noms.length ? `Couches : ${noms.join(', ')}.` : 'Elle n’a aucune couche de tuiles.'}`, ligne: ligneCouche });
        }
      }
      for (const j of carte.jeux) if (!images.some((i) => i.chemin === j.image)) images.push({ chemin: j.image, ligne });
    } catch (e) {
      erreurs.push({ message: (e as Error).message, ligne });
    }
  }
  if (Object.keys(cartes).length > 0) application.cartesTuiles = cartes;
  return { erreurs, images };
}
