/**
 * Commande `humalis importer-blender <fichier.blend> [--sortie <fichier.glb>]` (Zone 8, § 6.6 & § 10).
 *
 * Exporte un fichier Blender (`.blend`) en modèle glTF 2.0 (`.glb` ou `.gltf`) prêt pour Humalis et Unreal Engine 5.
 * Sécurité (§ 10) :
 * - Blender est toujours lancé sans shell avec `--background --factory-startup --disable-autoexec` afin d'interdire
 *   l'exécution automatique de tout script Python embarqué dans un `.blend` tiers.
 * - Aucun chemin utilisateur n'est interpolé dans le script Python d'export (tout passe par variables d'environnement).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { trouverBlender } from './outils.js';

export type ResultatAnalyseBlender =
  | { ok: true; entree: string; sortie: string }
  | { ok: false; message: string };

/** Analyse les arguments de `humalis importer-blender`. */
export function analyserOptionsImporterBlender(args: readonly string[]): ResultatAnalyseBlender {
  let entree: string | undefined;
  let sortie: string | undefined;

  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === '--sortie') {
      const val = args[i + 1];
      if (!val || val.startsWith('--')) {
        return { ok: false, message: 'L\'option « --sortie » attend un chemin de fichier .glb ou .gltf.' };
      }
      sortie = val;
      i++;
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

  return { ok: true, entree, sortie: destination };
}

/** Script Python exécuté dans Blender (zéro interpolation de chemin utilisateur). */
const SCRIPT_EXPORTER_BLENDER_PY = `# -*- coding: utf-8 -*-
import os
import sys
import bpy

sortie = os.environ.get("HUMALIS_BLENDER_SORTIE", "")
fmt = os.environ.get("HUMALIS_BLENDER_FORMAT", "GLB")
if not sortie:
    sys.stderr.write("HUMALIS_BLENDER_SORTIE manquant\\n")
    sys.exit(2)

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
  env?: Record<string, string | undefined>;
  plateforme?: NodeJS.Platform;
}

export type ResultatImporterBlender =
  | { ok: true; sortie: string; versionBlender: string; tailleOctets: number }
  | { ok: false; message: string };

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

  const blender = trouverBlender(options.env, options.plateforme);
  if (!blender) {
    return {
      ok: false,
      message: 'Blender (5.2 LTS ou plus récent) est introuvable sur cette machine : installez Blender ou indiquez son chemin dans HUMALIS_BLENDER.',
    };
  }

  mkdirSync(dirname(sortieAbs), { recursive: true });
  const dossierTmp = mkdtempSync(join(tmpdir(), 'humalis-blender-'));
  const scriptPy = join(dossierTmp, 'exporter_glb.py');
  try {
    writeFileSync(scriptPy, SCRIPT_EXPORTER_BLENDER_PY, 'utf8');
    const formatGltf = /\.gltf$/i.test(sortieAbs) ? 'GLTF_SEPARATE' : 'GLB';
    const args = argumentsBlenderExport(entreeAbs, scriptPy);
    const r = spawnSync(blender.chemin, args, {
      encoding: 'utf8',
      timeout: 300_000,
      maxBuffer: 32 * 1024 * 1024,
      env: {
        ...(options.env ?? process.env),
        HUMALIS_BLENDER_SORTIE: sortieAbs,
        HUMALIS_BLENDER_FORMAT: formatGltf,
      },
    });

    if (r.error || r.status !== 0 || !existsSync(sortieAbs)) {
      const detail = `${r.stderr ?? ''}\n${r.stdout ?? ''}`.trim().split('\n').slice(-12).join('\n');
      return {
        ok: false,
        message: `Blender n'a pas pu exporter « ${basename(entreeAbs)} » vers « ${options.sortie} » : ${detail || r.error?.message || 'erreur inconnue'}.`,
      };
    }

    const tailleOctets = statSync(sortieAbs).size;
    if (tailleOctets < 12) {
      return { ok: false, message: `Le fichier glTF produit « ${options.sortie} » est vide ou incomplet.` };
    }
    if (formatGltf === 'GLB') {
      const entete = readFileSync(sortieAbs).subarray(0, 4).toString('ascii');
      if (entete !== 'glTF') {
        return { ok: false, message: `Le fichier produit « ${options.sortie} » n'est pas un fichier glTF binaire (.glb) valide.` };
      }
    }

    return { ok: true, sortie: sortieAbs, versionBlender: blender.version, tailleOctets };
  } finally {
    rmSync(dossierTmp, { recursive: true, force: true });
  }
}
