/**
 * Le projet Unreal d'un jeu interactif (cible Unreal) : ce qui s'ajoute au projet de mise en scène
 * (projet.ts) quand le programme est interactif — le module C++ (`Source/<Module>/`), ses cibles, le mode de jeu par
 * défaut, Enhanced Input, le pas fixe de 60 images par seconde, le script d'éditeur qui importe les modèles et les sons
 * que le jeu place lui-même (`Scripts/construire_jeu.py`), les dessins écrits à la main pour Unreal et la
 * documentation. Une scène sans interaction reste sans C++.
 */
import { posix } from 'node:path';
import type { Diagnostic } from '../../analyse/erreurs.js';
import type { Application, Ecran } from '../../ri/types.js';
import type { SceneRI } from '../../ri/jeux.js';
import { estFichierLocal } from '../../ri/medias.js';
import { EXECUTION_CPP, VALEUR_H } from './cpp-execution.js';
import { JEU_INTERFACE_H } from './cpp-jeu-interface.js';
import { genererLogiqueJeu, type JeuCpp } from './cpp-jeu.js';
import { fichiersMathsCpp } from './cpp-logique.js';
import {
  INTERFACE_CPP,
  INTERFACE_H,
  JEU_H,
  MODE_DE_JEU_CPP,
  MODE_DE_JEU_H,
  SAUVEGARDE_CPP,
  SAUVEGARDE_H,
  VEHICULE_CPP,
  VEHICULE_H,
  classeNative,
  fichierBuildCs,
  fichierModuleCpp,
  fichierReglagesH,
  fichierTargetCs,
  jeuCpp,
  verifierNomModuleUnreal,
} from './cpp-moteur.js';

export { estJeuInteractif, formeFixeUnreal } from './cpp-jeu.js';

/** Un dessin 3d tel que la commande le passe : ses fichiers, et leur contenu lu (« sur unreal "./Ocean.cpp" »). */
type DessinLu = { nom: string; unreal?: string; ligne: number; contenus?: { unreal?: string; unrealEntete?: string } };

/** Ce que le jeu ajoute au projet : ses fichiers, ses diagnostics, et de quoi régler le reste du projet. */
export interface ProjetJeuUnreal {
  fichiers: Map<string, string>;
  diagnostics: Diagnostic[];
  jeu: JeuCpp;
}

/** Un chemin confiné sous `Medias/<sous>/` (même règle que projet.ts) : ni `..`, ni chemin absolu, ni dossier caché. */
function copieMedias(sous: string, chemin: string): string | undefined {
  const propre = posix.normalize(chemin.replace(/\\/g, '/')).replace(/^(\.\/)+/, '');
  if (propre === '' || propre === '.' || propre === '..' || propre.startsWith('../') || posix.isAbsolute(propre)) return undefined;
  if (propre.split('/').some((seg) => seg.startsWith('.'))) return undefined;
  return `Medias/${sous}/${propre}`;
}

/** Le module C++ et ce qui l'accompagne, pour la scène 3d `scene` de la page `ecran`. */
export function genererProjetJeuUnreal(application: Application, ecran: Ecran, scene: SceneRI, module: string, source: string, serveur?: string): ProjetJeuUnreal {
  verifierNomModuleUnreal(module);
  const jeu = genererLogiqueJeu(application, ecran, scene, source);
  const diagnostics: Diagnostic[] = [...jeu.diagnostics];
  const fichiers = new Map<string, string>();
  const dossier = `Source/${module}`;

  // Les classes C++ jointes (« sur unreal "./Ocean.cpp" »), recopiées avec leur en-tête voisin.
  const natifs: { nom: string; classe: string; fichier: string }[] = [];
  for (const { nom, fichier } of jeu.natifs) {
    const dessin = (application.dessins3d ?? []).find((d) => d.nom === nom) as DessinLu | undefined;
    const classe = classeNative(fichier);
    const ligne = dessin?.ligne ?? scene.ligne;
    if (!classe) {
      diagnostics.push({ gravite: 'erreur', ligne, message: `« ${fichier} » : sur unreal, le fichier d'un dessin écrit à la main porte le nom de sa classe C++ (une majuscule, sans espace ni accent, comme « Ocean.cpp » pour AOcean).` });
      continue;
    }
    const cpp = dessin?.contenus?.unreal;
    const entete = dessin?.contenus?.unrealEntete;
    if (cpp === undefined || entete === undefined) {
      if (cpp !== undefined && entete === undefined) diagnostics.push({ gravite: 'erreur', ligne, message: `le dessin « ${nom} » pour unreal n'a pas son en-tête : posez « ${classe}.h » à côté de « ${fichier} » (la classe C++ qui hérite de AActor).` });
      continue;
    }
    if (!new RegExp(`\\bclass\\s+(?:\\w+_API\\s+)?A${classe}\\s*:\\s*public\\s+AActor\\b`).test(entete) && !new RegExp(`\\bclass\\s+(?:\\w+_API\\s+)?${classe}\\s*:\\s*public\\s+AActor\\b`).test(entete)) {
      diagnostics.push({ gravite: 'erreur', ligne, message: `le dessin « ${nom} » pour unreal : « ${classe}.h » déclare une classe qui hérite de AActor (class A${classe} : public AActor, avec UCLASS() et GENERATED_BODY()).` });
      continue;
    }
    const nomClasse = new RegExp(`\\bclass\\s+(?:\\w+_API\\s+)?A${classe}\\b`).test(entete) ? `A${classe}` : classe;
    fichiers.set(`${dossier}/Natif/${classe}.cpp`, cpp);
    fichiers.set(`${dossier}/Natif/${classe}.h`, entete);
    natifs.push({ nom, classe: nomClasse, fichier: classe });
  }

  const reglages = { module, physique: jeu.physique, vehicules: jeu.vehicules, rayonRoues: jeu.rayonRoues, natifs, salons: jeu.salons, ...(serveur !== undefined ? { serveur } : {}) };
  fichiers.set(`Source/${module}.Target.cs`, fichierTargetCs(module, false));
  fichiers.set(`Source/${module}Editor.Target.cs`, fichierTargetCs(module, true));
  fichiers.set(`${dossier}/${module}.Build.cs`, fichierBuildCs(reglages));
  fichiers.set(`${dossier}/${module}.cpp`, fichierModuleCpp(module));
  fichiers.set(`${dossier}/HumalisReglages.h`, fichierReglagesH(reglages));
  fichiers.set(`${dossier}/HumalisValeur.h`, VALEUR_H);
  fichiers.set(`${dossier}/HumalisExecution.cpp`, EXECUTION_CPP);
  fichiers.set(`${dossier}/HumalisJeuInterface.h`, JEU_INTERFACE_H);
  fichiers.set(`${dossier}/HumalisLogique.h`, jeu.logiqueH);
  fichiers.set(`${dossier}/HumalisLogique.cpp`, jeu.logiqueCpp);
  for (const [chemin, contenu] of fichiersMathsCpp(`${dossier}/Maths`)) fichiers.set(chemin, contenu);
  fichiers.set(`${dossier}/HumalisModeDeJeu.h`, MODE_DE_JEU_H);
  fichiers.set(`${dossier}/HumalisModeDeJeu.cpp`, MODE_DE_JEU_CPP);
  fichiers.set(`${dossier}/HumalisJeu.h`, JEU_H);
  fichiers.set(`${dossier}/HumalisJeu.cpp`, jeuCpp());
  fichiers.set(`${dossier}/HumalisInterface.h`, INTERFACE_H);
  fichiers.set(`${dossier}/HumalisInterface.cpp`, INTERFACE_CPP);
  fichiers.set(`${dossier}/HumalisSauvegarde.h`, SAUVEGARDE_H);
  fichiers.set(`${dossier}/HumalisSauvegarde.cpp`, SAUVEGARDE_CPP);
  if (jeu.vehicules) {
    fichiers.set(`${dossier}/HumalisVehicule.h`, VEHICULE_H);
    fichiers.set(`${dossier}/HumalisVehicule.cpp`, VEHICULE_CPP);
  }

  // Ce que le script d'éditeur du jeu importe : les modèles que le jeu place lui-même, ses sons (.wav).
  const modeles = jeu.modeles.map((m) => ({ fichier: m, vers: copieMedias('modeles', m) })).filter((m): m is { fichier: string; vers: string } => m.vers !== undefined);
  const sons = jeu.sons.filter((s) => estFichierLocal(s)).map((s) => ({ fichier: s, vers: copieMedias('sons', s) })).filter((s): s is { fichier: string; vers: string } => s.vers !== undefined);
  fichiers.set('Scripts/donnees_jeu.json', `${JSON.stringify({ version: 1, modeles: modeles.map((m) => m.vers), sons: sons.map((s) => s.vers) }, null, 2)}\n`);
  fichiers.set('Scripts/construire_jeu.py', SCRIPT_CONSTRUIRE_JEU_PY);

  return { fichiers, diagnostics, jeu };
}

/** Les modules et greffons du `.uproject` d'un jeu. */
export function modulesEtGreffonsDuJeu(module: string, jeu: JeuCpp): { Modules: object[]; Plugins: { Name: string; Enabled: boolean }[] } {
  const greffons = [{ Name: 'EnhancedInput', Enabled: true }];
  if (jeu.vehicules) greffons.push({ Name: 'ChaosVehiclesPlugin', Enabled: true });
  return { Modules: [{ Name: module, Type: 'Runtime', LoadingPhase: 'Default' }], Plugins: greffons };
}

/** Les réglages du moteur d'un jeu : le mode de jeu Humalis, Enhanced Input, le pas fixe de 60 images par seconde. */
export function reglagesMoteurDuJeu(module: string): { carte: string[]; sections: string[] } {
  return {
    carte: [`GlobalDefaultGameMode=/Script/${module}.HumalisModeDeJeu`],
    sections: [
      '[/Script/Engine.Engine]',
      'bUseFixedFrameRate=True',
      'FixedFrameRate=60.000000',
      '',
      '[/Script/Engine.InputSettings]',
      'DefaultPlayerInputClass=/Script/EnhancedInput.EnhancedPlayerInput',
      'DefaultInputComponentClass=/Script/EnhancedInput.EnhancedInputComponent',
      '',
    ],
  };
}

/** Les dossiers que le jeu charge par leur nom (et non par le niveau) : toujours empaquetés. */
export const DOSSIERS_DU_JEU_INI = [
  '[/Script/UnrealEd.ProjectPackagingSettings]',
  '+DirectoriesToAlwaysCook=(Path="/Game/Modeles")',
  '+DirectoriesToAlwaysCook=(Path="/Game/Sons")',
  '+DirectoriesToAlwaysCook=(Path="/Game/Materiaux")',
  '+DirectoriesToAlwaysCook=(Path="/Game/Sequences")',
  '',
];

/** Les lignes de `construire.sh` qui compilent le module du jeu (UnrealBuildTool), avant d'assembler le niveau. */
export function compilerModuleSh(module: string): string {
  return `# Le module C++ du jeu : compilé par UnrealBuildTool (un fichier à la fois pour 8 Go de mémoire).
RACINE=$(dirname -- "$(dirname -- "$(dirname -- "$(dirname -- "$EDITEUR")")")")
case "$(uname -s)" in
  Darwin) PLATEFORME=Mac ;;
  *) PLATEFORME=Linux ;;
esac
case "$PLATEFORME" in
  Mac) OCTETS=$(sysctl -n hw.memsize 2>/dev/null || echo 0); COEURS=$(sysctl -n hw.ncpu 2>/dev/null || echo 2) ;;
  *) OCTETS=$(awk '/^MemTotal/ { printf "%.0f", $2 * 1024 }' /proc/meminfo 2>/dev/null || echo 0); COEURS=$(nproc 2>/dev/null || echo 2) ;;
esac
TACHES=$(awk -v o="\${OCTETS:-0}" -v c="\${COEURS:-2}" 'BEGIN { n = int(o / 1073741824 / 8 + 0.5); if (n > c) n = c; if (n < 1) n = 1; print n }')
"$RACINE/Engine/Build/BatchFiles/$PLATEFORME/Build.sh" ${module}Editor "$PLATEFORME" Development -Project="$PROJET" -WaitMutex "-MaxParallelActions=$TACHES"
`;
}

/** Les lignes de `construire.ps1` qui compilent le module du jeu. */
export function compilerModulePs1(module: string): string {
  return `# Le module C++ du jeu : compilé par UnrealBuildTool (un fichier à la fois pour 8 Go de mémoire).
$Memoire = (Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory
$Taches = [Math]::Max(1, [Math]::Min([Environment]::ProcessorCount, [Math]::Floor($Memoire / 8GB + 0.5)))
$Racine = Split-Path -Parent (Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $Editeur)))
& (Join-Path $Racine 'Engine\\Build\\BatchFiles\\Build.bat') '${module}Editor' 'Win64' 'Development' "-Project=$Projet" '-WaitMutex' "-MaxParallelActions=$Taches"
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
`;
}

/** `jouer.sh` : lance le jeu (une fenêtre), ou hors écran pour un nombre de pas donné (essais). */
export function scriptJouerSh(module: string): string {
  return `#!/bin/sh
# Produit par Humalis (cible unreal) : lance le jeu dans Unreal Engine (sh construire.sh d'abord).
#   sh jouer.sh                   une fenêtre
#   sh jouer.sh --hors-ecran 300  sans fenêtre, 300 pas (5 secondes), puis s'arrête (code 0)
set -eu
ICI=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
PROJET="$ICI/${module}.uproject"
EDITEUR="\${HUMALIS_UNREAL:-}"
if [ -d "$EDITEUR" ]; then
  for c in "$EDITEUR/Engine/Binaries/Mac/UnrealEditor-Cmd" "$EDITEUR/Engine/Binaries/Linux/UnrealEditor-Cmd"; do
    if [ -x "$c" ]; then EDITEUR="$c"; break; fi
  done
fi
if [ ! -x "$EDITEUR" ]; then
  EDITEUR=$(command -v UnrealEditor-Cmd || true)
fi
if [ -z "$EDITEUR" ]; then
  echo "UnrealEditor-Cmd introuvable : indiquez le dossier d'Unreal Engine dans HUMALIS_UNREAL." >&2
  exit 1
fi
if [ "\${1:-}" = "--hors-ecran" ]; then
  exec "$EDITEUR" "$PROJET" -game -RenderOffScreen -nosound -unattended -nosplash -benchmark -fps=60 -HumalisQuitterApres="\${2:-300}" -stdout
fi
exec "$(dirname -- "$EDITEUR")/UnrealEditor" "$PROJET" -game
`;
}

/** La partie du LISEZMOI propre aux jeux. */
export function lisezmoiDuJeu(module: string, jeu: JeuCpp, serveur?: string): string {
  return `
## Le jeu (module C++)

Ce projet est interactif : il a un module C++, \`Source/${module}/\`, qu'Unreal compile avec Xcode (macOS), Visual Studio
(Windows) ou Clang (Linux). \`sh construire.sh\` le compile (UnrealBuildTool), puis assemble le niveau et importe les
modèles et les sons que le jeu place lui-même (\`Scripts/construire_jeu.py\`). \`sh jouer.sh\` lance le jeu.

- \`HumalisLogique.cpp\` : la logique de la page, traduite de Humalis (variables, « a chaque image » au pas fixe de
  60 images par seconde, événements, formes de la scène, interface) ; elle ne dépend pas d'Unreal.
- \`HumalisValeur.h\`, \`HumalisExecution.cpp\`, \`Maths/\` : le moteur d'exécution de la logique (les mêmes calculs, au bit
  près, que les autres cibles de Humalis).
- \`HumalisJeu.cpp\` : l'acteur du jeu, qui accorde la scène avec Unreal : maillages, modèles importés, lumières, caméra
  cinéma, entrées (Enhanced Input), sons${jeu.physique ? ', physique Chaos (corps, matières, rayons, caméra qui ne traverse pas les murs' + (jeu.vehicules ? ', véhicules du greffon ChaosVehiclesPlugin' : '') + ', personnages)' : ''}${jeu.interface ? ', interface (UMG)' : ''}${jeu.sequences ? ', séquences' : ''}${jeu.salons ? ', salons du multijoueur (module WebSockets d\'Unreal, vers votre serveur Humalis : `--cible serveur` ; son adresse est `HUMALIS_SERVEUR` dans `HumalisReglages.h`, donnée par `--serveur` à la compilation)' : ''}.
- \`HumalisSauvegarde.h\` : les parties, les succès et les variables mémorisées, dans une sauvegarde d'Unreal (USaveGame).

Les variables de la logique sont des valeurs C++ (\`hm::Valeur\`) ; on peut reprendre ce code à la main.
${jeu.salons ? `
**Les salons.** Le jeu joue dans les salons de votre serveur Humalis (\`humalis compile … --cible serveur\`). Le client
WebSocket d'Unreal envoie pour origine \`http://<hôte du serveur>\` (sans le port) : ajoutez cette valeur à la variable
\`HUMALIS_WEBSOCKET_ORIGINES\` du serveur, ici \`HUMALIS_WEBSOCKET_ORIGINES=${origineWebSocketUnreal(serveur)}\`.
` : ''}`;
}

/**
 * L'origine qu'envoie le client WebSocket d'Unreal (libwebsockets) au serveur des salons : « http://<hôte> », sans le
 * port, même vers wss://. Le serveur ne l'accepte que si elle est dans HUMALIS_WEBSOCKET_ORIGINES : la commande et le
 * LISEZMOI rappellent la valeur exacte à y mettre (la règle du serveur, elle, ne change pas).
 */
export function origineWebSocketUnreal(serveur = 'http://localhost:3000'): string {
  return `http://${new URL(serveur).hostname}`;
}

/** Le script d'éditeur qui importe les modèles et les sons que le jeu place lui-même (lu dans Scripts/donnees_jeu.json). */
export const SCRIPT_CONSTRUIRE_JEU_PY = `# -*- coding: utf-8 -*-
"""Produit par Humalis (cible unreal) : importe les modèles et les sons que le jeu place lui-même (Scripts/donnees_jeu.json)."""
import json
import os
import re
import unreal


def _nom_actif(texte, prefixe="Actif"):
    propre = re.sub(r"[^A-Za-z0-9_]+", "_", str(texte or "")).strip("_")
    if not propre or not propre[0].isalpha():
        propre = f"{prefixe}_{propre}" if propre else prefixe
    return propre[:48]


def _importer_gltf_humalis(taches):
    """Importe des modèles glTF dans le repère de Humalis.

    Interchange range le z de glTF sur l'axe Y d'Unreal, quand Humalis (ses positions, ses rotations, la caméra) le
    range sur -X : un quart de tour en lacet, appliqué à toute la scène importée, remet chaque modèle dans le repère
    de Humalis. Le réglage d'Unreal n'est changé que le temps de l'import, et jamais enregistré.
    """
    pipeline = unreal.load_asset("/Interchange/Pipelines/DefaultGLTFAssetsPipeline")
    avant = pipeline.get_editor_property("import_offset_rotation") if pipeline is not None else None
    if pipeline is not None:
        pipeline.set_editor_property("import_offset_rotation", unreal.Rotator(pitch=0.0, yaw=90.0, roll=0.0))
    try:
        unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks(taches)
    finally:
        if pipeline is not None:
            pipeline.set_editor_property("import_offset_rotation", avant)


def _importer(racine, chemin_relatif, dossier, prefixe):
    if not chemin_relatif or os.path.isabs(chemin_relatif):
        unreal.log_warning(f"Humalis : chemin interdit : {chemin_relatif}")
        return False
    medias_dir = os.path.realpath(os.path.join(racine, "Medias"))
    chemin_disque = os.path.realpath(os.path.join(racine, chemin_relatif))
    if (chemin_disque != medias_dir and not chemin_disque.startswith(medias_dir + os.sep)) or not os.path.isfile(chemin_disque):
        unreal.log_warning(f"Humalis : fichier introuvable : {chemin_relatif}")
        return False
    nom = _nom_actif(os.path.splitext(os.path.basename(chemin_relatif))[0], prefixe)
    tache = unreal.AssetImportTask()
    tache.filename = chemin_disque
    tache.destination_path = f"{dossier}/{nom}" if prefixe == "Modele" else dossier
    if prefixe != "Modele":
        tache.destination_name = nom
    tache.automated = True
    tache.replace_existing = True
    tache.save = True
    _importer_gltf_humalis([tache]) if prefixe == "Modele" else unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks([tache])
    return True


def _construire():
    racine = os.path.normpath(unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir()))
    with open(os.path.join(racine, "Scripts", "donnees_jeu.json"), "r", encoding="utf-8") as f:
        donnees = json.load(f)
    faits = 0
    for chemin in donnees.get("modeles", []):
        faits += 1 if _importer(racine, chemin, "/Game/Modeles", "Modele") else 0
    for chemin in donnees.get("sons", []):
        faits += 1 if _importer(racine, chemin, "/Game/Sons", "Son") else 0
    unreal.EditorAssetLibrary.save_directory("/Game", only_if_is_dirty=True, recursive=True)
    unreal.log(f"Humalis : {faits} fichiers du jeu importés.")


_construire()
`;
