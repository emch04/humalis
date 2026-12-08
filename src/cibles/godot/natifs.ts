/**
 * La porte de sortie vers Godot : « utiliser composant "Ocean" sur web "./ocean.js" et sur godot "./ocean.gd" », puis
 * « Ocean a 0, 0, 0 » dans une scène 3d. Le script GDScript ou la scène Godot écrits à la main sont joints au projet
 * produit, dans `natif/` ; le moteur de Humalis en GDScript crée le nœud, lui donne sa place et ses réglages.
 *
 * Un fichier joint nomme ses voisins par `res://natif/…` (le script d'une scène, une texture) : la commande les lit à
 * côté de lui et les joint aussi. Tout autre chemin `res://` doit être un fichier du projet produit.
 */
import { posix } from 'node:path';
import type { Application } from '../../ri/types.js';

/** Le dossier du projet produit où vont les fichiers joints. */
export const DOSSIER_NATIF = 'natif';

/** Les chemins `res://…` écrits entre guillemets dans un fichier de Godot (scène, ressource, script), sans doublon. */
export function cheminsRes(texte: string): string[] {
  return [...new Set([...texte.matchAll(/"(res:\/\/[^"\n]+)"/g)].map((m) => m[1]!))];
}

/** Un fichier de Godot écrit en texte, qui peut nommer d'autres fichiers : il est relu à son tour. */
export function estTexteGodot(chemin: string): boolean {
  return /\.(tscn|tres|gd|gdshader|gdshaderinc)$/i.test(chemin);
}

/** La place dans le projet d'un chemin `res://natif/…` (natif/eau.png) ; undefined s'il n'est pas sous natif/. */
export function placeNatif(res: string): string | undefined {
  if (!res.startsWith(`res://${DOSSIER_NATIF}/`)) return undefined;
  const place = posix.normalize(res.slice('res://'.length));
  return place.startsWith(`${DOSSIER_NATIF}/`) && !place.split('/').includes('..') ? place : undefined;
}

/** La place du fichier joint lui-même : natif/<son nom>. */
export function placeDuFichierJoint(fichier: string): string {
  return `${DOSSIER_NATIF}/${fichier.split(/[\\/]/).pop()!}`;
}

/**
 * Une scène ou une ressource enregistrée par l'éditeur nomme ses voisins par leur uid, connu de son projet d'origine :
 * sans le fichier .uid du voisin, Godot avertirait (« invalid UID ») avant de suivre le chemin. L'uid est alors retiré
 * de la ligne `ext_resource` (Godot en donne un nouveau à l'import) ; avec son fichier .uid, il est gardé.
 */
export function sansUidInconnus(texte: string, existe: (place: string) => boolean): string {
  return texte.replace(/^(\[ext_resource\b[^\n]*?) uid="uid:\/\/[^"]*"([^\n]*\bpath="(res:\/\/[^"]+)"[^\n]*)$/gm, (ligne, avant: string, apres: string, res: string) => {
    const place = placeNatif(res);
    return place === undefined || existe(`${place}.uid`) ? ligne : avant + apres;
  });
}

/** Ce qui ne va pas dans un fichier joint (son genre ne se lit pas), ou undefined. */
export function defautDuFichierJoint(fichier: string, contenu: string): string | undefined {
  if (/\.tscn$/i.test(fichier)) {
    if (!contenu.replace(/^﻿/, '').trimStart().startsWith('[gd_scene')) return `« ${fichier} » n’est pas une scène Godot : une scène .tscn commence par [gd_scene (enregistrez-la depuis l’éditeur de Godot).`;
    return undefined;
  }
  if (contenu.includes('\u0000')) return `« ${fichier} » n’est pas un script GDScript : c’est un fichier binaire.`;
  if (!/^\s*extends\s+\S/m.test(contenu)) return `le script « ${fichier} » n’a pas de ligne « extends » : un composant posé dans une scène 3d prolonge un nœud 3d (extends Node3D, MeshInstance3D…).`;
  return undefined;
}

/**
 * Les fichiers joints pour Godot et leurs défauts : chaque composant qui a son fichier Godot y est recopié (natif/…),
 * avec les voisins lus par la commande ; un chemin `res://` qui ne mène à rien dans le projet est refusé avec sa ligne.
 */
export function fichiersJointsGodot(application: Application, voisins: ReadonlyMap<string, string> | undefined, existe: (chemin: string) => boolean): { fichiers: Map<string, { texte?: string; base64?: string }>; erreurs: { ligne: number; message: string }[] } {
  const fichiers = new Map<string, { texte?: string; base64?: string }>();
  const erreurs: { ligne: number; message: string }[] = [];
  for (const d of application.dessins3d ?? []) {
    const contenu = d.contenus?.godot;
    if (d.godot === undefined || contenu === undefined) continue;
    const defaut = defautDuFichierJoint(d.godot, contenu);
    if (defaut) {
      erreurs.push({ ligne: d.ligne, message: defaut });
      continue;
    }
    const place = placeDuFichierJoint(d.godot);
    const deja = fichiers.get(place);
    if (deja && deja.texte !== contenu) {
      erreurs.push({ ligne: d.ligne, message: `deux fichiers différents se joindraient au projet sous le même nom (${place}) : donnez-leur des noms différents.` });
      continue;
    }
    fichiers.set(place, { texte: /\.tscn$/i.test(d.godot) ? sansUidInconnus(contenu, (c) => voisins?.has(c) ?? false) : contenu });
    // Les voisins nommés par res://natif/…, de proche en proche ; un autre res:// doit être un fichier du projet.
    const genre = /\.tscn$/i.test(d.godot) ? { qui: 'la scène', pres: 'd’elle' } : { qui: 'le script', pres: 'de lui' };
    const aLire: { texte: string; nom: string }[] = [{ texte: contenu, nom: d.godot }];
    const vus = new Set<string>([place]);
    while (aLire.length) {
      const { texte, nom } = aLire.pop()!;
      for (const res of cheminsRes(texte)) {
        const voisin = placeNatif(res);
        if (voisin === undefined) {
          if (!existe(res.slice('res://'.length))) erreurs.push({ ligne: d.ligne, message: `${nom === d.godot ? genre.qui : 'le fichier'} « ${nom} » nomme « ${res} », qui n’est pas dans le projet produit : un fichier joint nomme ses voisins par res://natif/….` });
          continue;
        }
        if (vus.has(voisin)) continue;
        vus.add(voisin);
        const base64 = voisins?.get(voisin);
        if (base64 === undefined) {
          erreurs.push({ ligne: d.ligne, message: `${nom === d.godot ? genre.qui : 'le fichier'} « ${nom} » nomme « ${res} », qui n’est pas joint au projet : posez-le à côté ${nom === d.godot ? genre.pres : 'de lui'} (${voisin}).` });
          continue;
        }
        const uid = voisins?.get(`${voisin}.uid`);
        if (uid !== undefined) fichiers.set(`${voisin}.uid`, { base64: uid });
        if (!estTexteGodot(voisin)) {
          fichiers.set(voisin, { base64 });
          continue;
        }
        const texteVoisin = Buffer.from(base64, 'base64').toString('utf8');
        fichiers.set(voisin, /\.(tscn|tres)$/i.test(voisin) ? { texte: sansUidInconnus(texteVoisin, (c) => voisins?.has(c) ?? false) } : { base64 });
        aLire.push({ texte: texteVoisin, nom: voisin });
      }
    }
  }
  return { fichiers, erreurs };
}
