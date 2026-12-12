/**
 * Commande `humalis importer-blender <fichier.blend> [--sortie <fichier.glb>] [--avec-fichiers-exterieurs]` (Zone 8, § 6.6 & § 10).
 *
 * Exporte un fichier Blender (`.blend`) en modèle glTF 2.0 (`.glb` ou `.gltf`) prêt pour Humalis et Unreal Engine 5.
 * Sécurité (§ 10) :
 * - Blender est toujours lancé sans shell avec `--background --factory-startup --disable-autoexec` afin d'interdire
 *   l'exécution automatique de tout script Python embarqué dans un `.blend` tiers.
 * - Aucun chemin utilisateur n'est interpolé dans le script Python d'export (tout passe par variables d'environnement).
 */
import { spawnSync } from 'node:child_process';
import { closeSync, existsSync, lstatSync, openSync, readFileSync, readSync, statSync, writeFileSync } from 'node:fs';
import { fichiersDuGltf } from '../../ri/modeles.js';
import { avecDossierExport, livrerGroupe } from './sorties.js';
import { basename, dirname, join, resolve } from 'node:path';
import { trouverBlender } from './outils.js';

export type ResultatAnalyseBlender =
  | { ok: true; entree: string; sortie: string; avecExterieurs: boolean }
  | { ok: false; message: string };

/** Permet, pour un fichier Blender à soi, les fichiers qu'il lit hors de son dossier (des textures rangées ailleurs). */
export const OPTION_FICHIERS_EXTERIEURS = '--avec-fichiers-exterieurs';

/** Analyse les arguments de `humalis importer-blender`. */
export function analyserOptionsImporterBlender(args: readonly string[]): ResultatAnalyseBlender {
  let entree: string | undefined;
  let sortie: string | undefined;
  let avecExterieurs = false;

  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === '--sortie') {
      const val = args[i + 1];
      if (!val || val.startsWith('--')) {
        return { ok: false, message: 'L\'option « --sortie » attend un chemin de fichier .glb ou .gltf.' };
      }
      sortie = val;
      i++;
    } else if (a === OPTION_FICHIERS_EXTERIEURS) {
      avecExterieurs = true;
    } else if (a.startsWith('--')) {
      return { ok: false, message: `Option « ${a} » inconnue pour « humalis importer-blender ».` };
    } else if (!entree) {
      entree = a;
    } else {
      return { ok: false, message: `Un seul fichier .blend est attendu par « humalis importer-blender » (reçu aussi : ${a}).` };
    }
  }

  if (!entree) {
    return { ok: false, message: 'Indiquez le fichier Blender (.blend) à convertir : humalis importer-blender modele.blend --sortie modele.glb.' };
  }
  if (!/\.blend$/i.test(entree)) {
    return { ok: false, message: `Le fichier d'entrée « ${entree} » doit porter l'extension .blend.` };
  }

  const destination = sortie ?? entree.replace(/\.blend$/i, '.glb');
  if (!/\.(glb|gltf)$/i.test(destination)) {
    return { ok: false, message: `Le fichier de sortie « ${destination} » doit porter l'extension .glb ou .gltf.` };
  }

  return { ok: true, entree, sortie: destination, avecExterieurs };
}

/** Script Python exécuté dans Blender (zéro interpolation de chemin utilisateur). */
const SCRIPT_EXPORTER_BLENDER_PY = `# -*- coding: utf-8 -*-
import json
import os
import sys
import bpy

sortie = os.environ.get("HUMALIS_BLENDER_SORTIE", "")
fmt = os.environ.get("HUMALIS_BLENDER_FORMAT", "GLB")
rapport = os.environ.get("HUMALIS_BLENDER_RAPPORT", "")
if not sortie or not rapport:
    sys.stderr.write("HUMALIS_BLENDER_SORTIE ou HUMALIS_BLENDER_RAPPORT manquant\\n")
    sys.exit(2)

# Un fichier Blender nomme des fichiers de la machine (images, bibliothèques liées, caches) : ceux qui existent hors de
# son dossier entreraient dans le modèle exporté. Rien n'est exporté tant qu'il en reste, sauf si la commande les permet.
# Les fichiers livrés avec Blender (ses pinceaux, ses polices) restent permis.
permis = [os.path.realpath(os.path.dirname(bpy.data.filepath))]
for genre in ("LOCAL", "SYSTEM"):
    ressources = bpy.utils.resource_path(genre)
    if ressources:
        permis.append(os.path.realpath(ressources))


def dans_un_dossier_permis(reel):
    for racine in permis:
        try:
            if os.path.commonpath([racine, reel]) == racine:
                return True
        except ValueError:
            pass
    return False


dehors = []
for bloc, chemins in bpy.data.file_path_map(include_libraries=True).items():
    # Une police ou un son n'entre pas dans un modèle glTF ; un fichier empaqueté se lit dans le fichier Blender lui-même.
    if isinstance(bloc, (bpy.types.VectorFont, bpy.types.Sound)) or getattr(bloc, "packed_file", None) is not None:
        continue
    for chemin in chemins:
        reel = os.path.realpath(bpy.path.abspath(chemin, library=getattr(bloc, "library", None)))
        # Une image en tuiles (« <UDIM> ») ou une suite numérotée se juge à son dossier.
        present = os.path.exists(reel) or (("<UDIM>" in reel or "#" in os.path.basename(reel)) and os.path.isdir(os.path.dirname(reel)))
        if present and not dans_un_dossier_permis(reel) and reel not in dehors:
            dehors.append(reel)
with open(rapport, "w", encoding="utf-8") as f:
    json.dump({"dehors": dehors}, f)
if dehors and os.environ.get("HUMALIS_BLENDER_EXTERIEURS") != "1":
    sys.exit(3)

bpy.ops.export_scene.gltf(
    filepath=sortie,
    export_format=fmt,
    export_apply=True,
    export_texcoords=True,
    export_normals=True,
    export_materials="EXPORT",
    export_animations=True,
)
`;

/** Tableau d'arguments passés à Blender (sans shell, `--disable-autoexec` obligatoire). */
export function argumentsBlenderExport(entreeAbs: string, scriptPyAbs: string): string[] {
  return [
    '--background',
    '--factory-startup',
    '--disable-autoexec',
    entreeAbs,
    '--python-exit-code',
    '1',
    '--python',
    scriptPyAbs,
  ];
}

export interface OptionsExecutionBlender {
  entree: string;
  sortie: string;
  /** Les fichiers lus hors du dossier du `.blend` entrent dans le modèle (choix dit sur la ligne de commande). */
  avecExterieurs?: boolean;
  env?: Record<string, string | undefined>;
  plateforme?: NodeJS.Platform;
}

export type ResultatImporterBlender =
  | { ok: true; sortie: string; versionBlender: string; tailleOctets: number; exterieurs: string[] }
  | { ok: false; message: string };

/** Vérifie le conteneur sans charger le maillage binaire en mémoire. */
export function verifierExportBlender(fichier: string): string[] {
  const stat = lstatSync(fichier);
  if (!stat.isFile() || stat.size < 12) throw new Error('Export glTF incomplet.');
  if (/\.gltf$/i.test(fichier)) {
    const voisins = fichiersDuGltf(basename(fichier), readFileSync(fichier));
    // L’export séparé de Blender écrit les tampons et textures à côté du modèle.
    for (const nom of voisins) {
      if (nom !== basename(nom) || !lstatSync(join(dirname(fichier), nom)).isFile()) {
        throw new Error('Un fichier associé au modèle est absent ou hors du dossier d’export.');
      }
    }
    return voisins;
  }
  const fd = openSync(fichier, 'r');
  try {
    const entete = Buffer.alloc(20);
    if (readSync(fd, entete, 0, 20, 0) !== 20 || entete.readUInt32LE(0) !== 0x46546c67 ||
        entete.readUInt32LE(4) !== 2 || entete.readUInt32LE(8) !== stat.size ||
        entete.readUInt32LE(16) !== 0x4e4f534a) throw new Error('Export GLB 2.0 invalide ou incomplet.');
    const tailleJson = entete.readUInt32LE(12);
    if (!tailleJson || tailleJson % 4 || tailleJson > stat.size - 20) throw new Error('Bloc JSON du GLB tronqué.');
    const position = 20 + tailleJson;
    if (position !== stat.size) {
      if (readSync(fd, entete, 0, 8, position) !== 8 || entete.readUInt32LE(4) !== 0x004e4942 ||
          entete.readUInt32LE(0) !== stat.size - position - 8 || stat.size % 4) {
        throw new Error('Bloc binaire du GLB incomplet.');
      }
    }
    return [];
  } finally {
    closeSync(fd);
  }
}

/** Au plus huit chemins, un par ligne. */
export function listeDeFichiers(chemins: readonly string[]): string {
  return chemins.slice(0, 8).map((c) => `\n  ${c}`).join('') + (chemins.length > 8 ? `\n  … et ${chemins.length - 8} de plus` : '');
}

/** Les fichiers que Blender a lus hors du dossier du `.blend`, d'après le rapport du script d'export. */
function fichiersHorsDuDossier(rapport: string): string[] {
  try {
    const lu = JSON.parse(readFileSync(rapport, 'utf8')) as { dehors?: unknown };
    return Array.isArray(lu.dehors) ? lu.dehors.filter((c): c is string => typeof c === 'string') : [];
  } catch {
    return [];
  }
}

/**
 * Les voisins d'un `.gltf` (tampon, textures) portent des noms pris dans le fichier Blender. Un fichier déjà là, à côté de
 * la sortie, n'est remplacé que s'il vient d'un export précédent (l'ancien `.gltf` le nomme) ; un fichier identique reste.
 * Rend les voisins à livrer, ou lève une erreur qui nomme le fichier à ne pas écraser.
 */
function voisinsALivrer(dossier: string, sortieAbs: string, voisins: readonly string[]): string[] {
  let anciens: string[] = [];
  try {
    if (/\.gltf$/i.test(sortieAbs)) anciens = fichiersDuGltf(basename(sortieAbs), readFileSync(sortieAbs));
  } catch {
    // Pas d'export précédent lisible à cet endroit : aucun voisin ne lui appartient.
  }
  const aLivrer: string[] = [];
  for (const nom of voisins) {
    const cible = join(dirname(sortieAbs), nom);
    const etat = lstatSync(cible, { throwIfNoEntry: false });
    if (etat === undefined || anciens.includes(nom)) {
      aLivrer.push(nom);
    } else if (etat.isFile() && readFileSync(cible).equals(readFileSync(join(dossier, nom)))) {
      // Le même fichier (une texture rangée à côté du modèle) : il reste en place.
    } else {
      throw new Error(`« ${nom} », que nomme le fichier Blender, existe déjà à côté de la sortie et ne vient pas d’un export précédent : il n’est pas remplacé. Déplacez-le, ou exportez dans un dossier à part.`);
    }
  }
  return aLivrer;
}

/** Convertit un fichier `.blend` en `.glb` / `.gltf` via Blender (5.2 LTS / 5.3+) si installé, sinon refus clair. */
export function importerBlender(options: OptionsExecutionBlender): ResultatImporterBlender {
  const entreeAbs = resolve(options.entree);
  const sortieAbs = resolve(options.sortie);

  if (!/\.blend$/i.test(entreeAbs)) {
    return { ok: false, message: `Le fichier d'entrée « ${options.entree} » doit porter l'extension .blend.` };
  }
  if (!/\.(glb|gltf)$/i.test(sortieAbs)) {
    return { ok: false, message: `Le fichier de sortie « ${options.sortie} » doit porter l'extension .glb ou .gltf.` };
  }
  if (!existsSync(entreeAbs) || !statSync(entreeAbs).isFile()) {
    return { ok: false, message: `Le fichier Blender « ${options.entree} » est introuvable.` };
  }

  if (existsSync(sortieAbs) && !statSync(sortieAbs).isFile()) {
    return { ok: false, message: `La sortie « ${options.sortie} » n'est pas un fichier.` };
  }
  const blender = trouverBlender(options.env, options.plateforme);
  if (!blender) {
    return {
      ok: false,
      message: 'Blender (5.2 LTS ou plus récent) est introuvable sur cette machine : installez Blender ou indiquez son chemin dans HUMALIS_BLENDER.',
    };
  }

  try {
    return avecDossierExport(sortieAbs, (dossier) => {
      const scriptPy = join(dossier, 'exporter_glb.py');
      const rapport = join(dossier, 'rapport.json');
      const produit = join(dossier, basename(sortieAbs));
      writeFileSync(scriptPy, SCRIPT_EXPORTER_BLENDER_PY, 'utf8');
      const formatGltf = /\.gltf$/i.test(sortieAbs) ? 'GLTF_SEPARATE' : 'GLB';
      const args = argumentsBlenderExport(entreeAbs, scriptPy);
      const r = spawnSync(blender.chemin, args, {
        encoding: 'utf8',
        timeout: 300_000,
        maxBuffer: 32 * 1024 * 1024,
        env: {
          ...(options.env ?? process.env),
          HUMALIS_BLENDER_SORTIE: produit,
          HUMALIS_BLENDER_FORMAT: formatGltf,
          HUMALIS_BLENDER_RAPPORT: rapport,
          // Toujours posée : seule l'option de la commande permet, jamais une variable de la machine.
          HUMALIS_BLENDER_EXTERIEURS: options.avecExterieurs ? '1' : '0',
        },
      });

      const dehors = fichiersHorsDuDossier(rapport);
      if (dehors.length > 0 && !options.avecExterieurs) {
        const liste = listeDeFichiers(dehors);
        return {
          ok: false,
          message: `« ${options.entree} » lit ${dehors.length > 1 ? `${dehors.length} fichiers` : 'un fichier'} hors de son dossier, qui ${dehors.length > 1 ? 'entreraient' : 'entrerait'} dans le modèle exporté : rien n'a été écrit.${liste}\nRangez ${dehors.length > 1 ? 'ces fichiers' : 'ce fichier'} dans le dossier du fichier Blender, ou empaquetez-${dehors.length > 1 ? 'les' : 'le'} dedans (Blender : Fichier › Données externes › Empaqueter les ressources). Si ce fichier Blender est à vous, « ${OPTION_FICHIERS_EXTERIEURS} » les permet.`,
        };
      }
      if (r.error || r.status !== 0 || !existsSync(produit)) {
        const detail = `${r.stderr ?? ''}\n${r.stdout ?? ''}`.trim().split('\n').slice(-12).join('\n');
        return {
          ok: false,
          message: `Blender n'a pas pu exporter « ${basename(entreeAbs)} » vers « ${options.sortie} » : ${detail || r.error?.message || 'erreur inconnue'}.`,
        };
      }

      const voisins = voisinsALivrer(dossier, sortieAbs, verifierExportBlender(produit));
      const tailleOctets = statSync(produit).size;
      livrerGroupe(dossier, dirname(sortieAbs), [...voisins, basename(sortieAbs)], true);
      return { ok: true, sortie: sortieAbs, versionBlender: blender.version, tailleOctets, exterieurs: dehors };
    });
  } catch (e) {
    return { ok: false, message: `Impossible d’exporter « ${options.sortie} » : ${(e as Error).message}` };
  }
}
