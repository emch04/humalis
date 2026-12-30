#!/usr/bin/env node
import { assemblerMonde, construireMonde, construireProgramme, executerMonde, lierLaVision, lireDuree, simulerLeMonde } from './robotique/lanceur.js';
import { preparerGazebo } from './robotique/gazebo-commande.js';
import { preparerMujoco, preparerMujocoWasm, type MujocoPret } from './robotique/mujoco.js';
import { preparerSimulationsDeLaPage, simulationsDeLApplication, verifierSimulationPourLaCible } from './robotique/simulation-page.js';
import { verifierTableauxPourLaCible } from './cibles/tableaux-refus.js';
import { verifierOptimPourLaCible } from './cibles/optim-refus.js';
import { verifierSymboliquePourLaCible } from './cibles/symbolique-refus.js';
import { lireHighsWeb, preparerHighsAndroidNdk, preparerHighsNpm, preparerHighsXcframework, preparerLibHighsNative, trouverHighsXcframework, trouverLibHighsNative, trouverNdkAndroid } from './cibles/commun/optim-natif.js';
import { preparerEnveloppeOrTools } from './cibles/commun/optim-ortools-natif.js';
import { preparerPaquetOrTools } from './cibles/commun/optim-ortools-installer.js';
import { lireOrToolsWasm } from './cibles/commun/optim-ortools-wasm.js';
import {
  lireSymboliqueWasm,
  preparerEnTetesBoost,
  preparerEnveloppeSymEngine,
  preparerSymEngineAndroidNdk,
  preparerSymEngineXcframework,
  preparerSymboliqueWasm,
  trouverNdkAndroidSymbolique,
  trouverSymEngineXcframework,
} from './cibles/commun/symbolique-natif.js';
import { fichiersModelesOptim, utiliseHighs, utiliseOrTools, utiliseOrToolsCpSat, utiliseOrToolsRouting } from './ri/optim.js';
import { utiliseSymbolique } from './ri/symbolique.js';
import { donneesDesTableaux, extensionsDuckdbWasm } from './donnees/fichiers-pages.js';
import { contenuBinaire } from './cibles/binaire.js';
import { VERSION_DUCKDB_WASM } from './cibles/moteur/tableaux.js';
import { utiliseTableaux } from './cibles/commun/tableaux-js.js';
import { genererProgramme, verifierPourLeProgramme } from './cibles/programme/projet.js';
import { genererProgrammeC, verifierPourC, bibliothequesC, bibliothequesDeclarees, verifierBibliothequesHorsC, utiliseMatricesC, OPTIONS_WASM, LANCER_WASM } from './cibles/c/projet.js';
import { avecMiseAJour, genererMicrologiciel, verifierPourCarte, verifierPaquetsCarte, rapportMemoire } from './cibles/carte/projet.js';
import { nomPaquetRos } from './cibles/carte/ros2.js';
import { carteNommee } from './embarque/cartes.js';
import { estFichierLocal, lireDossiersMedias, mediasLocaux, type InfoMedia } from './ri/medias.js';
import { dimensionsImage } from './image/entete.js';
import { execFileSync, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { appendFileSync, chmodSync, closeSync, copyFileSync, cpSync, existsSync, fstatSync, lstatSync, openSync, readSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, delimiter, dirname, isAbsolute, join, posix, relative, resolve, sep } from 'node:path';
import { creerLecteurProjet } from './fichier-au-dessus.js';
import { peserCommande } from './outils/poids/commande.js';
import { importsRelatifs, paquetsSansVersion, versionsDesModules, type ModuleLu } from './cibles/web/modules.js';
import { genreAdresse, verifierBibliothequesWeb } from './cibles/commun/bibliotheques-web.js';
import { lireReglageVerification, verifierVerificationHumaine, type ReglageVerification } from './cibles/commun/verification-humaine.js';

/** « verification humaine » : le fournisseur choisi au déploiement, lu une fois dans l'environnement de la commande. */
let reglageVerificationLu: { valeur: ReglageVerification | undefined } | undefined;
function reglageVerification(): ReglageVerification | undefined {
  reglageVerificationLu ??= { valeur: lireReglageVerification(process.env) };
  return reglageVerificationLu.valeur;
}
import { activerReperes, appliquerLignesHumalis } from './cibles/lignes-humalis.js';
import { decrire, suivreLaTraduction } from './cibles/direct.js';
import { compilerProjet, situer } from './fichiers.js';
import type { Diagnostic } from './analyse/erreurs.js';
import { appliquerExigence, resumerQualite } from './analyse/diagnosticsQualite.js';
import { prevenirDesTuiles } from './analyse/carte.js';
import { verifierVueWebPourLaCible } from './cibles/commun/vue-web.js';
import { cheminsDesPages, verifierPourLeWeb, adressesDeRequetes, MARQUE } from './cibles/web/projet.js';
import { genererProjetServeur, MARQUE_SERVEUR, politiqueDuDossier } from './cibles/serveur/projet.js';
import { fichiersEntree } from './cibles/serveur/entree.js';
import { simplifier } from './analyse/elements.js';
import { rapportJson } from './analyse/json.js';
import { verifierSourcesPourLaCible, verifierNavigationPourLaCible, verifierFichiersPourLaCible, verifierAdresseParLangue } from './cibles/sources.js';
import { genererProjetMoteur, verifierPourLeMoteur, MARQUE_MOTEUR } from './cibles/moteur/projet.js';
import { lecturesPermises, lireLesDonnees, type ReglageLecture } from './cibles/moteur/lecture-construction.js';
import { genererProjetStatique, verifierPourLeStatique, MARQUE_STATIQUE } from './cibles/statique/projet.js';
import { chargerCartesTuiles } from './ri/tuiles.js';
import { EXTENSION_RESSOURCE_ACTIVE, signatureImage } from './ri/chemins-ressources.js';
import { chargerModeles3d, fichiersDuGltf } from './ri/modeles.js';
import { emploieLaPhysique, sourcesDeJoltTexte } from './cibles/commun/physique-natif.js';
import { emploieLeSon3d, sourcesDeMiniaudio } from './cibles/commun/son-natif.js';
import { chargerCiels3d } from './ri/ciels.js';
import { chargerEtalonnages3d } from './ri/etalonnages.js';
import { chargerTerrains3d } from './ri/terrain.js';
import { chargerNavigation3d } from './ri/navigation/index.js';
import { chargerLumiere3d } from './ri/lumiere/index.js';
import { cacheLumiere } from './ri/lumiere/cache-disque.js';
import { chargerMorceaux3d } from './ri/hscene.js';
import { compresserTexturesApplication } from './ri/compression-textures.js';
import { lireEnteteKtx2 } from './medias/ktx2.js';
import { emploieDesTexturesKtx2, sourcesDeBasisTexte } from './cibles/commun/textures-natif.js';
import { transcodeurBasisWebSiPresent } from './cibles/commun/textures-web.js';
import { adresseDesMisesAJour } from './cibles/commun/mises-a-jour.js';
import { FICHIER_CLE_PUBLIQUE, lireClePublique } from './mises-a-jour/cles.js';
import { genererProjetDesktop, MARQUE_DESKTOP, SERVEUR_PAR_DEFAUT } from './cibles/desktop/projet.js';
import { genererProjetApple, MARQUE_APPLE } from './cibles/apple/projet.js';
import { genererProjetAndroid, identifiantDe, MARQUE_ANDROID } from './cibles/android/projet.js';
import { validerTableModelesIa, type TableModelesIa } from './cibles/commun/ia-appareil.js';
import { emploiDeLaParole, modeleDeTranscription, verifierParolePourCible } from './cibles/commun/parole.js';
import { copierFramework } from './cibles/commun/copie-frameworks.js';
import { copierSourcesWhisper, dossierCacheHumalis, installerWhisperWindows, lireWhisperWeb, preparerSourcesWhisper, preparerWhisperApple } from './cibles/commun/whisper-natif.js';
import { lireVisionWeb, licencesOpenCvApple, preparerOpenCvAndroid, preparerOpenCvApple } from './cibles/commun/vision-natif.js';
import { modelesVisionDans } from './analyse/vision.js';
import { preparerModelesVision } from './cibles/commun/modeles-vision.js';
import { partiesWebDe, utiliseVision, utiliseVisionDnn } from './ri/actions.js';
import { transcritAvecWhisper } from './cibles/moteur/parole.js';
import { emploieModeleGguf, emploieModeleOnnx, installerBinairesIaAndroid, installerBinairesIaApple, installerBinairesIaWindows } from './cibles/commun/ia-natif.js';
import { lireFirebase, type Firebase } from './cibles/android/comptes.js';
import { genererProjetWindows, MARQUE_WINDOWS } from './cibles/windows/projet.js';
import { installerDllWindows, preparerDllWindows, provenanceDllWindows, type DllPreparees } from './cibles/windows/dll-pretes.js';
import { genererProjetGodot, verifierPourGodot, fichiers3dDuJeu, fichiers3dDesMorceaux, MARQUE_GODOT, VERSION_GODOT as VERSION_GODOT_CLI } from './cibles/godot/projet.js';
import { copieDeLaMusique, genererProjetUnreal, verifierPourUnreal, fichiers3dPourUnreal, nomProjetUnreal, MARQUE_UNREAL, VERSION_UNREAL as VERSION_UNREAL_CLI } from './cibles/unreal/projet.js';
import { actionsParallelesUnreal, cheminMalLuParUnreal, OPTIONS_UNREAL_FERMEES, trouverFfmpeg, trouverUnreal, verifierMetalToolchainMac } from './cibles/unreal/outils.js';
import {
  analyserOptionsFilmer,
  assemblerVideoFfmpeg,
  estimerOctetsImages,
  premiereImageComplete,
  verifierBornesFilmer,
  lieuxDuRenduFilmer,
  verifierEspaceFilmer,
} from './cibles/unreal/rendu-video.js';
import { actifsSequences } from './cibles/unreal/sequences.js';
import { livrerGroupe } from './cibles/unreal/sorties.js';
import { analyserOptionsImporterBlender, importerBlender, listeDeFichiers } from './cibles/unreal/blender.js';
import { avertissementCodeRecu, retirerCachePython } from './cibles/unreal/code-recu.js';
import { origineWebSocketUnreal } from './cibles/unreal/jeu-projet.js';
import { scenesDe } from './ri/jeux.js';
import { cheminsRes, DOSSIER_NATIF, estTexteGodot, placeDuFichierJoint, placeNatif } from './cibles/godot/natifs.js';
import { iconeWindows } from './cibles/windows/icone.js';
import { verifierAccordPourLaCible, verifierAppareilPourLaCible, verifierLargeurPourLaCible } from './cibles/appareil.js';
import { verifierFormesPourLaCible } from './cibles/formes.js';
import { verifierFormesBureau } from './cibles/desktop/formes.js';
import { verifierTempsReelPourLaCible } from './cibles/temps-reel.js';
import { verifierVoixPourLaCible } from './cibles/voix.js';
import { verifierSalonsPourLaCible } from './cibles/salons.js';
import { pourLaCible } from './ri/plateforme.js';
import { gestionnairesDuProgramme, contientAction } from './cibles/web/interactions.js';
import type { Application } from './ri/types.js';
import { etatDesPacks, verifierProjet, ErreurPackageJson } from './packs.js';
import { creerPaquet, creerProjet } from './outils/nouveau.js';
import { formaterSource } from './outils/formatage.js';
import { developper, trouverPrincipal } from './outils/developpement.js';
import { lancer, listerFichiers } from './machine/lancer.js';
import { extraitDeCode } from './outils/extrait.js';
import { ecrireSiChange, refuserLesLiens, refuserLesLiensDesMoteurs, RefusDEcrire, retirerAnciensProduits } from './outils/ecriture.js';
import { testerProjet } from './outils/tests.js';
import { paquetMagasin } from './outils/paquet-magasin.js';
import { CIBLES_MAGASIN, pointsMagasin, type CompilationMagasin } from './outils/magasins.js';
import { reponseSimple } from './outils/version.js';
import { lireLaCible, nomMontre } from './outils/cibles.js';

const AIDE = `Utilisation :
  humalis --version
  humalis nouveau <nom>
  humalis paquet nouveau <nom>
  humalis essayer
  humalis formater <fichier.humalis> [--verifier]
  humalis documenter <fichier.humalis | dossier-du-paquet> [--sortie <dossier>] [--json]
  humalis developper [<fichier.humalis>] [--port <nombre>]
  humalis lancer [<fichier.humalis>] [--port <nombre>] [--ouvrir] [--mesurer]
  humalis lancer <programme.humalis> [-- <arguments du programme>…]
  humalis lancer <micrologiciel.humalis> [--scenario <fichier>]
  humalis lancer <programme.humalis>… --monde <monde.humalis> [--pendant 30 secondes] [--vitesse 4|max] [--voir]
  humalis editer <jeu.humalis> [--port <nombre>] [--sans-ouvrir]
  humalis signer cles <dossier>
  humalis signer cles-application <dossier>
  humalis signer <micrologiciel.bin> --cle <dossier-des-cles> --version <numéro> [--sortie <fichier>]
  humalis signer <micrologiciel.bin> --cle <dossier-des-cles> --classique [--sortie <fichier>]
  humalis profiler <programme.humalis> [-- <arguments du programme>…]
  humalis profiler <jeu.humalis> --cible web [--duree <secondes>]
  humalis tester [<dossier-ou-fichier.test.humalis>] [--detail]
  humalis verifier-magasin <fichier.humalis> --cible apple|android|windows|web
  humalis paquet-magasin <projet Windows> --nom <nom> --editeur "CN=…" --editeur-affiche <nom> [--architecture x64,arm64]
  humalis verifier <fichier.humalis> [--exigeant] [--ri] [--cible <cible>] [--json]
  humalis compile <fichier.humalis> --cible web --sortie <dossier> [--adresse https://…] [--exigeant] [--compresser-textures] [--mesurer]
  humalis compile <fichier.humalis> --cible web --statique --sortie <dossier> [--adresse https://…]
  humalis compile <fichier.humalis> --cible web --sortie <dossier> [--lire-serveur https://…]
  humalis compile <fichier.humalis> --cible apple --sortie <dossier> [--serveur https://…] [--identifiant com.exemple.app] [--equipe ABCDE12345] [--mesurer] [--direct <fichier>]
  humalis compile <fichier.humalis> --cible android --sortie <dossier> [--serveur https://…] [--identifiant com.exemple.app] [--empreinte AA:BB:…] [--firebase google-services.json] [--mesurer]
  humalis compile <fichier.humalis> --cible windows --sortie <dossier> [--serveur https://…] [--identifiant dev.exemple.app] [--mesurer]
  humalis compile <fichier.humalis> --cible linux --sortie <dossier> [--serveur https://…] [--mesurer]
  humalis compile <jeu.humalis> --cible godot --sortie <dossier> [--serveur https://…] [--identifiant org.exemple.jeu] [--equipe ABCDE12345] [--sans-importer]
  humalis compile <scene.humalis> --cible unreal --sortie <dossier> [--serveur https://…] [--identifiant org.exemple.jeu] [--sans-importer]
  humalis filmer <scene.humalis> [--sequence <nom>] --cible unreal --sortie <film.mp4> [--format mp4|prores|images] [--qualite apercu|haute|cinema|photo] [--duree-max <secondes>] [--delai-max <secondes>]
  humalis importer-blender <modele.blend> [--sortie <modele.glb>] [--avec-fichiers-exterieurs]
  humalis compile <fichier.humalis> --cible serveur --sortie <dossier> [--service <nom>]
  humalis compile <fichier.humalis> --cible programme --sortie <dossier>
  humalis compile <fichier.humalis> --cible programme --natif --sortie <dossier> [--sans-construire]
  humalis compile <fichier.humalis> --cible programme --wasm --sortie <dossier> [--sans-construire]
  humalis compile <fichier.humalis> --cible carte --sortie <dossier> [--simulee] [--sans-construire] [--version <numéro>]
  humalis compile <fichier.humalis> --cible ros2 --sortie <dossier> [--sans-construire]
  humalis compile <robot.humalis> [nœuds.humalis…] [--monde <monde.humalis>] --cible gazebo --sortie <dossier>
  humalis peser <application> [--reference <rapport.json>] [--budget <poids.json>] [--limite "80 Mo"] [--json <fichier>] [--accepter "<raison>"] [--exiger]
  humalis packs [--verifier <dossier>]
  humalis editeur --stdio

lancer    fait tourner un fichier tout de suite, sans projet produit, sans
          npm install et sans construction : le programme est compilé en
          mémoire, son bloc « serveur » tourne aussi en mémoire (données,
          droits, comptes d'essai), et la page change à chaque
          enregistrement en gardant l'état des variables quand c'est
          possible. Les e-mails et notifications sont gardés dans le panneau
          /__machine au lieu de partir ; paiement, PDF et IA ne sont pas
          simulés (la commande le dit au démarrage). Rien n'est écrit sur
          le disque. Pour un vrai projet avec npm, voir developper.
          Avec --monde, les micrologiciels et les nœuds donnés tournent
          ensemble, chacun sur sa carte simulée, dans le monde simulé par
          MuJoCo 4.1.0 (en WebAssembly ; avec --voir, la bibliothèque C ;
          téléchargé une fois, empreinte vérifiée) : pas de 1 ms,
          moteurs, codeurs, contacts et capteurs reliés, sujets reliés sans
          ROS ; --pendant (10 secondes par défaut), --vitesse (1 : temps
          réel, max : aussi vite que possible), --voir (la fenêtre, sur
          le Mac).
editer    ouvre l'éditeur de scène dans le navigateur, sur la machine
          locale : les fichiers .hscene que le jeu pose (« decor »,
          « morceau ») s'y préparent à la souris (poser, déplacer, tourner,
          mettre à l'échelle, supprimer des modèles, des formes, des lumières
          et des repères), vus avec le vrai moteur 3d et la lumière du jeu.
          Ctrl+S enregistre le .hscene, qui reste un texte lisible ; le jeu,
          servi à côté comme par lancer, se recharge. Un décor posé par le jeu
          qui n'existe pas encore est créé. Aucun compte, rien en ligne.
peser     dit ce que pèse une application déjà construite (.app, .ipa, .apk,
          .aab, .exe, .zip, dossier d'un site), morceau par morceau, et ce
          qui est à regarder : débogage oublié, fichiers en double, code
          copié dans une extension. Compare avec la version de référence
          (poids/<plateforme>.json) et tient le budget du projet
          (poids.json) : avertit, et ne bloque que si le budget le dit.
verifier  affiche les erreurs et les avertissements avec leur ligne. Avec
          --cible, dit aussi ce que cette cible refuserait ou ignorerait
          (ce que « compile » dirait), sans rien écrire. Avec --ri, affiche
          aussi la représentation intermédiaire (pour qui travaille sur le
          compilateur).
verifier-magasin vérifie la version, le numéro, l’icône, le poids des médias,
          les permissions et le débogage avant publication, sans écrire de projet.
paquet-magasin fait le paquet .msix du Microsoft Store depuis un projet produit par
          --cible windows, sur Windows, Mac ou Linux (il faut le SDK .NET 10).
          Le nom et l'éditeur se recopient depuis votre compte du magasin,
          qui signe le paquet : aucun certificat à acheter.
compile   produit un projet complet pour la cible choisie : web (un site
          prérendu, une page HTML par adresse ; avec --statique, HTML, CSS
          et JavaScript, sans construction), apple (SwiftUI natif, iPhone,
          iPad et Mac), android (Kotlin et Jetpack Compose), windows (C# et
          WPF natif, Windows 10 et 11), linux (Electron), serveur (Node +
          packs Astratra), programme (en ligne de commande : Node ; avec
          --natif, du C compilé en code machine ; avec --wasm, en
          WebAssembly), carte (le micrologiciel d'une carte ESP32), ros2
          (un paquet ROS 2), gazebo (un robot et son monde pour Gazebo
          Harmonic, avec les nœuds, par docker compose), godot (un jeu en
          projet Godot 4.6) ou unreal (une scène 3d en projet Unreal Engine
          5.9).
filmer    rend une « sequence » d'une scène 3d en vidéo cinématographique hors
          écran par Unreal Engine 5.9 (Movie Render Queue) puis assemble en
          .mp4 (H.264) ou .mov (ProRes) via FFmpeg (--format images pour garder
          les PNG).
importer-blender convertit un fichier Blender (.blend) en modèle glTF (.glb)
          prêt pour Humalis et Unreal (--factory-startup --disable-autoexec).
          Un fichier lu hors du dossier du .blend est refusé, sauf avec
          --avec-fichiers-exterieurs (pour un .blend à vous).
packs     compare les packs Astratra du compilateur à leur dernière version
          sur npm. Avec --verifier, dit si un projet déjà produit est en retard.
editeur   le serveur de langage Humalis (LSP), sur l'entrée et la sortie
          standard : c'est la commande qu'un éditeur lance pour montrer les
          erreurs, le survol, la complétion, la déclaration, le plan et la
          mise en forme (JetBrains, Zed, Neovim, Helix, Emacs, Sublime Text,
          Visual Studio…). Elle ne s'utilise pas à la main.`;

/** Les fichiers du projet compilé, pour situer les diagnostics des cibles (« panier.humalis, ligne 6 »). */
let fichiersDuProjet: string[] = [];

/** « --json » : les diagnostics sont gardés, puis écrits en une fois sur la sortie standard, à la fin de la commande. */
let diagnosticsJson: Diagnostic[] | undefined;

/**
 * Un message de la commande elle-même (un fichier introuvable, une image trop petite, une adresse bloquée) : sans
 * « --json », le même texte qu'avant ; avec, un diagnostic du rapport. « ligne » : celle du programme qui le cause,
 * 0 quand il concerne tout le fichier ou la commande.
 */
function direCommande(texte: string, gravite: Diagnostic['gravite'], message: string, ligne = 0, categorie?: Diagnostic['categorie']): void {
  // « --exigeant » : un avertissement de publication de la commande devient une erreur, comme ceux du programme.
  const durci = categorie !== undefined && gravite === 'avertissement' && exigeantCommande;
  if (durci) refusExigeant = true;
  const vraie = durci ? 'erreur' : gravite;
  if (diagnosticsJson) diagnosticsJson.push(situer({ gravite: vraie, message, ligne, ...(categorie ? { categorie } : {}) }, fichiersDuProjet));
  else console.error(durci ? texte.replace(/^Avertissement/, 'Erreur') : texte);
}
let exigeantCommande = false;
let refusExigeant = false;
/** « --compresser-textures » : compresse les textures PNG/JPEG des matériaux 3D en .ktx2. */
let compresserTexturesCommande = false;
/** « --mesurer » : active le bandeau et les compteurs sur toutes les scènes sans toucher au fichier. */
let mesurerCommande = false;

function afficherDiagnostics(diagnostics: Diagnostic[]): void {
  if (diagnosticsJson) {
    diagnosticsJson.push(...diagnostics.map((brut) => situer(brut, fichiersDuProjet)));
    return;
  }
  for (const brut of diagnostics) {
    const d = situer(brut, fichiersDuProjet);
    const genre = d.gravite === 'erreur' ? 'Erreur' : 'Avertissement';
    const ou = d.fichier === undefined ? '' : `${d.fichier}, `;
    console.error(`${genre}, ${ou}ligne ${d.ligne} : ${d.message}`);
    // Une erreur montre le code en cause ; les avertissements restent sur une ligne.
    if (d.gravite === 'erreur' && !controleMagasin) {
      const extrait = extraitDuFichier(d.fichier, d.ligne, d.message);
      if (extrait) console.error(`${extrait}\n`);
    }
  }
}

let cheminPrincipal: string | undefined;

function extraitDuFichier(fichier: string | undefined, ligne: number, message: string): string | undefined {
  if (cheminPrincipal === undefined) return undefined;
  try {
    return extraitDeCode(readFileSync(fichier === undefined ? cheminPrincipal : join(dirname(cheminPrincipal), fichier), 'utf8'), ligne, message);
  } catch {
    return undefined;
  }
}

/** « ligne 3 », ou « pages/panier.humalis, ligne 3 » pour une ligne d'un fichier utilisé. */
function position(ligne: number): string {
  const d = situer({ gravite: 'erreur', message: '', ligne }, fichiersDuProjet);
  return d.fichier === undefined ? `ligne ${d.ligne}` : `${d.fichier}, ligne ${d.ligne}`;
}

function resoudreFichierProjet(dossierProjet: string, cheminRelatif: string): { ok: true; chemin: string } | { ok: false; motif: 'invalide' | 'sort' | 'cache' | 'lien' | 'absent'; erreur: string } {
  if (!cheminRelatif || cheminRelatif.includes('\0')) {
    return { ok: false, motif: 'invalide', erreur: `chemin de ressource invalide (« ${cheminRelatif} »).` };
  }
  const propre = cheminRelatif.replace(/\\/g, '/');
  if (/^([a-z][a-z0-9+.-]*:|\/\/)/i.test(propre) || isAbsolute(cheminRelatif) || isAbsolute(propre)) {
    return { ok: false, motif: 'sort', erreur: `« ${cheminRelatif} » sort du dossier du programme : seul un chemin relatif au projet est accepté.` };
  }
  const baseAbs = resolve(dossierProjet);
  const cibleLex = resolve(baseAbs, propre);
  const relLex = relative(baseAbs, cibleLex);
  if (!relLex || relLex === '..' || relLex.startsWith('..' + sep) || isAbsolute(relLex)) {
    return { ok: false, motif: 'sort', erreur: `« ${cheminRelatif} » sort du dossier du programme : une ressource ne lit que les fichiers du projet.` };
  }
  if (relLex.split(sep).some((partie) => partie.startsWith('.'))) {
    return { ok: false, motif: 'cache', erreur: `« ${cheminRelatif} » désigne un fichier ou un dossier caché : il ne part pas dans le jeu construit.` };
  }
  if (!existsSync(cibleLex)) return { ok: false, motif: 'absent', erreur: `« ${cheminRelatif} » est introuvable.` };
  try {
    const racineReelle = realpathSync(baseAbs);
    const cibleReelle = realpathSync(cibleLex);
    const relReel = relative(racineReelle, cibleReelle);
    if (!relReel || relReel === '..' || relReel.startsWith('..' + sep) || isAbsolute(relReel)) {
      return { ok: false, motif: 'lien', erreur: `« ${cheminRelatif} » est un lien symbolique vers un fichier hors du dossier du programme.` };
    }
    if (!statSync(cibleReelle).isFile()) return { ok: false, motif: 'absent', erreur: `« ${cheminRelatif} » n’est pas un fichier.` };
    return { ok: true, chemin: cibleReelle };
  } catch {
    return { ok: false, motif: 'absent', erreur: `« ${cheminRelatif} » est introuvable.` };
  }
}

/** Compile le fichier et ceux qu'il utilise (« utiliser fichier "…" »), lus sur le disque. */
function compilerLeFichier(chemin: string, source: string, ecrireVerrou = false) {
  cheminPrincipal = chemin;
  const dossierProjet = dirname(resolve(chemin));
  const lecteur = creerLecteurProjet(dossierProjet);
  const resultat = compilerProjet(chemin, lecteur.lire, source, {
    // « lire tableau "ventes.parquet" » : un morceau du fichier (le début d'un CSV, la fin d'un Parquet), dans le projet.
    lireMorceau: lecteur.lireMorceau,
    lireNatif: (autre, ici) => {
      try {
        if (!lecteur.resoudreAutorise(autre, false)) return undefined;
        const fichier = realpathSync(autre);
        const relatif = relative(realpathSync(ici || '.'), fichier);
        if (!relatif || isAbsolute(relatif) || relatif === '..' || relatif.startsWith('..' + sep)) return undefined;
        return statSync(fichier).isFile() ? readFileSync(fichier, 'utf8') : undefined;
      } catch {
        return undefined;
      }
    },
    interfaceRosInstallee: (adresse) => (process.env.AMENT_PREFIX_PATH ?? '').split(delimiter).filter(Boolean)
      .some((prefixe) => ['.msg', '.idl'].some((extension) => existsSync(join(prefixe, 'share', adresse + extension)))),
  });
  fichiersDuProjet = resultat.fichiers ?? [];
  verifierVerrou(chemin, resultat, ecrireVerrou);
  return resultat;
}

/**
 * humalis.verrou.json, à côté du fichier principal : la version exacte et l'empreinte de chaque paquet Humalis
 * employé. « compile » l'écrit pour un paquet qui n'y est pas encore ; un paquet qui a changé depuis est signalé.
 */
function verifierVerrou(chemin: string, resultat: ReturnType<typeof compilerProjet>, ecrire: boolean): void {
  if (!resultat.paquets?.length) return;
  const fichier = join(dirname(resolve(chemin)), 'humalis.verrou.json');
  let verrou: Record<string, { version: string; empreinte?: string }> = Object.create(null);
  let etatVerrou: ReturnType<typeof lstatSync> | undefined;
  try { etatVerrou = lstatSync(fichier); } catch { etatVerrou = undefined; }
  if (etatVerrou) {
    if (etatVerrou.isSymbolicLink() || !etatVerrou.isFile()) {
      resultat.diagnostics.push({ gravite: 'avertissement', ligne: 1, message: 'humalis.verrou.json est un lien symbolique ou n\'est pas un fichier ordinaire : il est refusé.' });
      return;
    }
    try {
      const lu = JSON.parse(readFileSync(fichier, 'utf8')) as unknown;
      if (!lu || typeof lu !== 'object' || Array.isArray(lu)) throw new Error('format');
      for (const [nom, entree] of Object.entries(lu as Record<string, unknown>)) {
        if (nom === '__proto__') continue;
        if (entree && typeof entree === 'object' && !Array.isArray(entree) && typeof (entree as { version?: unknown }).version === 'string') {
          const v = entree as { version: string; empreinte?: unknown };
          verrou[nom] = { version: v.version, ...(typeof v.empreinte === 'string' ? { empreinte: v.empreinte } : {}) };
        }
      }
    } catch {
      resultat.diagnostics.push({ gravite: 'avertissement', ligne: 1, message: 'humalis.verrou.json n\'est pas du JSON lisible : il est ignoré. Supprimez-le pour qu\'il soit réécrit.' });
      return;
    }
  }
  let change = false;
  for (const paquet of resultat.paquets) {
    const garde = Object.hasOwn(verrou, paquet.nom) ? verrou[paquet.nom] : undefined;
    if (!garde) {
      verrou[paquet.nom] = { version: paquet.version, ...(paquet.empreinte ? { empreinte: paquet.empreinte } : {}) };
      change = true;
      continue;
    }
    // Un verrou d'avant la 4.2.1 : ses fichiers Humalis sont les mêmes, l'empreinte complète prend la place de l'ancienne.
    if (garde.version === paquet.version && garde.empreinte && paquet.empreinte && garde.empreinte === paquet.empreinteAvant && garde.empreinte !== paquet.empreinte) {
      verrou[paquet.nom] = { version: paquet.version, empreinte: paquet.empreinte };
      change = true;
      continue;
    }
    if (garde.version !== paquet.version || (garde.empreinte && paquet.empreinte && garde.empreinte !== paquet.empreinte)) {
      const quoi = garde.version !== paquet.version ? `de la version ${garde.version} à la ${paquet.version}` : `sans changer de version (${paquet.version}), ses fichiers ont changé`;
      resultat.diagnostics.push({ gravite: 'avertissement', ligne: 1, message: `le paquet « ${paquet.nom} » a changé depuis humalis.verrou.json, ${quoi}. Vérifiez ce changement, puis retirez sa ligne du verrou pour l'accepter.` });
    }
  }
  if (ecrire && change) {
    try {
      if (lstatSync(fichier).isSymbolicLink()) return;
    } catch {
      // Le fichier n'existe pas encore : écriture atomique ci-dessous.
    }
    const provisoire = `${fichier}.humalis-temp-${process.pid}`;
    writeFileSync(provisoire, JSON.stringify(verrou, null, 2) + '\n', { flag: 'wx' });
    renameSync(provisoire, fichier);
  }
}

function lire(chemin: string): string | undefined {
  try {
    return readFileSync(chemin, 'utf8');
  } catch {
    console.error(`Impossible de lire le fichier « ${chemin} ».`);
    return undefined;
  }
}

/** Lit « --nom valeur » dans les arguments. */
function option(arguments_: string[], nom: string): string | undefined {
  const position = arguments_.indexOf(`--${nom}`);
  return position === -1 ? undefined : arguments_[position + 1];
}

/** Vrai pendant « verifier --cible » : rien ne s'écrit sur le disque. */
let aBlanc = false;

/** Pendant la vérification magasin, les produits restent en mémoire et aucun téléchargement n’est lancé. */
let controleMagasin: CompilationMagasin | undefined;

async function verifierMagasin(arguments_: string[]): Promise<number> {
  const [chemin, optionCible, valeurCible, ...options] = arguments_;
  const cible = CIBLES_MAGASIN.find((c) => c === valeurCible);
  if (!chemin?.endsWith('.humalis') || optionCible !== '--cible' || !cible) {
    console.log('Utilisation : humalis verifier-magasin <fichier.humalis> --cible apple|android|windows|web');
    return 1;
  }
  const debogage: string[] = [];
  for (let i = 0; i < options.length; i++) {
    const nom = options[i]!.split('=')[0]!;
    if (nom !== '--diagnostics-port' && nom !== '--essais-ui') {
      console.log(`Option inconnue pour « verifier-magasin » : ${nom}. Utilisez « --cible ${cible} ».`);
      return 1;
    }
    debogage.push(nom);
    if (options[i] === nom && options[i + 1] && !options[i + 1]!.startsWith('--')) i++;
  }

  const compilation: CompilationMagasin = {};
  const dire = console.error;
  const messages: string[] = [];
  aBlanc = true;
  controleMagasin = compilation;
  console.error = (...morceaux: unknown[]) => void messages.push(morceaux.map(String).join(' '));
  let code = 1;
  try {
    code = await compile([chemin, '--cible', cible, '--sortie', join(tmpdir(), 'humalis-verification-jamais-ecrite')]);
  } catch (erreur) {
    messages.push(`Erreur : ${(erreur as Error).message}`);
  } finally {
    controleMagasin = undefined;
    aBlanc = false;
    console.error = dire;
  }

  const compilee = code === 0 && !messages.some((message) => /^Erreur(?:,| :)/.test(message));
  console.log(`Vérification avant publication — ${cible}`);
  console.log(compilee ? 'OK — Le programme compile pour cette cible.' : 'À corriger — La compilation échoue. Corrigez les points ci-dessous puis relancez la commande.');
  for (const message of messages) {
    if (/^(Erreur|Avertissement)(?:,| :)/.test(message) || (!compilee && !compilation.fichiers && message.trim())) console.log(`  ${message.trim()}`);
  }
  const points = pointsMagasin(chemin, cible, compilation, debogage);
  for (const { etat, texte } of points) console.log(`${etat} — ${texte}`);
  return compilee && points.every(({ etat }) => etat !== 'À corriger') ? 0 : 1;
}

/**
 * « humalis verifier fichier.humalis --cible apple » : tout ce que la compilation pour cette cible dirait
 * (ce qu'elle refuse, ce qu'elle ignore), sans rien écrire. Le projet est produit en mémoire, puis oublié.
 */
async function verifierPourUneCible(chemin: string, cible: string, arguments_: string[]): Promise<number> {
  const lecture = lireLaCible(arguments_);
  const montre = 'erreur' in lecture ? cible : nomMontre(lecture.cible, { wasm: arguments_.includes('--wasm') });
  const dire = console.error;
  const lignes: string[] = [];
  aBlanc = true;
  console.error = (...morceaux: unknown[]) => void lignes.push(morceaux.map(String).join(' '));
  let code: number;
  try {
    const gardees = arguments_.filter((a, i) => i > 0 && a !== '--ri' && a !== '--cible' && arguments_[i - 1] !== '--cible' && a !== chemin);
    code = await compile([chemin, ...(cible === '' ? [] : ['--cible', cible]), '--sortie', join(tmpdir(), 'humalis-verification-jamais-ecrite'), ...gardees]);
  } finally {
    console.error = dire;
    aBlanc = false;
  }
  // Ce qui ne se dit qu'après une écriture n'a pas sa place dans une vérification.
  const utiles = lignes.filter((l) => !/ écrit(e|s|es)? dans « |^Pour l[ae] (lancer|construire)|^Pour le |^Les requêtes vers le serveur partent|rien n'a été écrit|^Les dépendances ont changé/.test(l.trim()) && l.trim() !== '');
  for (const ligne of utiles) dire(ligne);
  if (code === 0) dire(utiles.length === 0 ? `Aucune erreur pour la cible ${montre}.` : `Aucune erreur pour la cible ${montre} (voir ce qui précède).`);
  else if (code === 1) dire(`\nLe programme ne peut pas être produit pour la cible ${montre}.`);
  return code;
}

function compile(arguments_: string[]): number | Promise<number> {
  const [chemin] = arguments_;
  if (option(arguments_, 'composants') !== undefined) {
    console.error('L\'option --composants n\'existe plus : Humalis ne produit plus de pages à déposer dans un autre projet. Écrivez --sortie <dossier> pour produire le site complet.');
    return 2;
  }
  const sortie = option(arguments_, 'sortie');
  if (!chemin || !sortie) {
    console.error(AIDE);
    return 2;
  }
  // « --cible web --statique », « --cible linux », « --cible programme --natif » (et les anciens noms statique, desktop,
  // c, acceptés pour toujours) : traduits ici en nom interne ; la suite ne connaît que lui.
  const lecture = lireLaCible(arguments_);
  if ('erreur' in lecture) {
    console.error(lecture.erreur);
    return 2;
  }
  const { cible } = lecture;

  if ((cible === 'web' || cible === 'desktop') && !moteurAccepte(option(arguments_, 'moteur'), moteurDuProjet(chemin))) return 2;

  const source = lire(chemin);
  if (source === undefined) return 2;
  // Le code produit porte ses lignes Humalis : ecrire() en fait des cartes de sources ou des directives.
  activerReperes(true);
  exigeantCommande = arguments_.includes('--exigeant');
  refusExigeant = false;
  compresserTexturesCommande = arguments_.includes('--compresser-textures');
  mesurerCommande = arguments_.includes('--mesurer');

  const resultat = compilerLeFichier(chemin, source, !controleMagasin && !aBlanc);
  const application = resultat.application ? pourLaCible(resultat.application, cible) : undefined;
  if (controleMagasin) controleMagasin.application = application;
  const diagnostics = appliquerExigence(resultat.diagnostics, arguments_.includes('--exigeant'));
  afficherDiagnostics(diagnostics);
  const resume = resumerQualite(diagnostics);
  if (resume) console.error(resume);
  if (!application || diagnostics.some((d) => d.gravite === 'erreur')) {
    console.error('\nLe programme a des erreurs : rien n\'a été écrit.');
    return 1;
  }
  if (cible === 'gazebo') return compileGazebo({ chemin, application }, arguments_, sortie);

  // « avec animation » n'existe que sur le web et Apple et Android ; « en direct » partout sauf les pages statiques : dit plutôt que perdu en silence.
  const programme = JSON.stringify(application.ecrans);
  if (programme.includes('"animation":true') && cible !== 'web' && cible !== 'serveur' && cible !== 'apple' && cible !== 'android') {
    const message = '« avec animation » n\'a d\'effet que sur le web : ici, les lignes changent sans glisser.';
    direCommande('Avertissement : ' + message, 'avertissement', message);
  }
  if (programme.includes('"direct":true') && cible === 'statique') {
    const message = `« en direct » n'a pas d'effet sur un site statique (--cible ${nomMontre(cible)}) : ici, la liste est lue une fois.`;
    direCommande('Avertissement : ' + message, 'avertissement', message);
  }

  // « quand la vue web … change d'adresse » : un cadre de navigateur ne le permet pas (web, statique, bureau).
  afficherDiagnostics(verifierVueWebPourLaCible(application, cible));

  const paquetsCarte = verifierPaquetsCarte(application, cible);
  afficherDiagnostics(paquetsCarte);
  if (paquetsCarte.length) return 1;

  // « utiliser bibliotheque … depuis web » : du JavaScript, que seules les pages (web, statique, bureau) chargent.
  const bibliothequesWeb = verifierBibliothequesWeb(application, cible);
  afficherDiagnostics(bibliothequesWeb);
  if (bibliothequesWeb.length > 0) {
    console.error('\nLe programme ne peut pas être produit pour cette cible : rien n\'a été écrit.');
    return 1;
  }

  // « verification humaine » : le contrôle anti-robots d'un site ; le fournisseur est lu dans l'environnement.
  let reglage: ReglageVerification | undefined;
  try {
    reglage = reglageVerification();
  } catch (erreur) {
    console.error(`Erreur : ${(erreur as Error).message}`);
    return 1;
  }
  const verifications = verifierVerificationHumaine(application, cible, reglage);
  afficherDiagnostics(verifications);
  if (verifications.some((d) => d.gravite === 'erreur')) {
    console.error('\nLe programme ne peut pas être produit pour cette cible : rien n\'a été écrit.');
    return 1;
  }

  // Un micrologiciel tourne sur une carte : la cible carte, seulement.
  if (application.micrologiciel && cible !== 'carte' && !(cible === 'ros2' && application.micrologiciel.carte === 'ros2')) {
    console.error(`Ce fichier est un micrologiciel (ligne ${application.micrologiciel.ligne}) : compilez-le avec --cible carte (un projet ESP-IDF), ou --cible carte --simulee pour l'essayer sur cette machine.`);
    return 1;
  }
  if (cible === 'carte') {
    const refusOptim = [...verifierOptimPourLaCible(application, cible), ...verifierSymboliquePourLaCible(application, cible), ...verifierSimulationPourLaCible(application, cible)];
    if (refusOptim.length > 0) {
      afficherDiagnostics(refusOptim);
      console.error('\nLe programme ne peut pas être produit pour cette cible : rien n\'a été écrit.');
      return 1;
    }
    return compileCarte(application, chemin, sortie, arguments_.includes('--simulee'), arguments_.includes('--sans-construire'), option(arguments_, 'version'));
  }

  // « utiliser bibliotheque » : des fonctions C, que seule la cible C sait appeler.
  if (cible !== 'c') {
    const horsC = verifierBibliothequesHorsC(application, cible);
    afficherDiagnostics(horsC);
    if (horsC.length > 0) {
      console.error('\nLe programme ne peut pas être produit pour cette cible : rien n\'a été écrit.');
      return 1;
    }
  }

  if (cible === 'ros2' || cible === 'godot' || cible === 'unreal') {
    const refusOptim = [...verifierOptimPourLaCible(application, cible), ...verifierSymboliquePourLaCible(application, cible), ...verifierSimulationPourLaCible(application, cible)];
    if (refusOptim.length > 0) {
      afficherDiagnostics(refusOptim);
      console.error('\nLe programme ne peut pas être produit pour cette cible : rien n\'a été écrit.');
      return 1;
    }
  }
  if (cible === 'ros2') return compileRos2(application, chemin, sortie, arguments_.includes('--sans-construire'));
  if (cible === 'godot') return compileGodot(application, chemin, sortie, option(arguments_, 'serveur'), { identifiant: option(arguments_, 'identifiant'), equipe: option(arguments_, 'equipe'), sansImporter: arguments_.includes('--sans-importer') });
  if (cible === 'unreal') return compileUnreal(application, chemin, sortie, { sansImporter: arguments_.includes('--sans-importer'), serveur: option(arguments_, 'serveur'), identifiant: option(arguments_, 'identifiant') });

  // Les tuiles d'une carte viennent d'un fournisseur qui reçoit l'adresse IP des visiteurs : dit une fois.
  if (cible === 'web' || cible === 'statique' || cible === 'desktop' || cible === 'android' || cible === 'windows') afficherDiagnostics(prevenirDesTuiles(application));

  // Les formes d'application spéciales (widget, tuile, clavier…) : refusées là où elles ne sont pas encore écrites.
  const formes = [...verifierFormesPourLaCible(application, cible), ...verifierTempsReelPourLaCible(application, cible), ...verifierSalonsPourLaCible(application, cible), ...verifierVoixPourLaCible(application, cible), ...verifierAccordPourLaCible(application, cible), ...verifierLargeurPourLaCible(application, cible), ...verifierTableauxPourLaCible(application, cible), ...verifierOptimPourLaCible(application, cible), ...verifierSymboliquePourLaCible(application, cible), ...verifierSimulationPourLaCible(application, cible)];
  if (formes.length > 0) afficherDiagnostics(formes);
  if (formes.some((d) => d.gravite === 'erreur')) {
    console.error('\nLe programme ne peut pas être produit pour cette cible : rien n\'a été écrit.');
    return 1;
  }

  if (cible !== 'apple' && cible !== 'serveur') {
    const appareil = verifierAppareilPourLaCible(application, cible);
    if (appareil.length > 0) afficherDiagnostics(appareil);
    if (appareil.some((d) => d.gravite === 'erreur')) {
      console.error('\nLe programme ne peut pas être produit pour cette cible : rien n\'a été écrit.');
      return 1;
    }
  }

  if (cible === 'programme') return compileProgramme(application, chemin, sortie);
  if (cible === 'c') return compileC(application, chemin, sortie, arguments_.includes('--sans-construire'), arguments_.includes('--wasm'));
  if (cible === 'serveur') return compileServeur(application, chemin, sortie, resultat.textesSources, option(arguments_, 'service'));
  if (cible === 'statique') return compileStatique(application, chemin, sortie, option(arguments_, 'adresse'));
  if (cible === 'desktop') return compileDesktop(application, chemin, sortie, option(arguments_, 'serveur'));
  if (arguments_.includes('--direct') && (option(arguments_, 'direct') ?? '--').startsWith('--')) {
    console.error('--direct attend un fichier : « --direct traduction.jsonl ».');
    return 2;
  }
  if (cible === 'apple') return avecLeDirect(option(arguments_, 'direct'), cible, application, resultat.textesSources, () => compileApple(application, chemin, sortie, arguments_));
  if (cible === 'android') return compileAndroid(application, chemin, sortie, arguments_);
  if (cible === 'windows') return compileWindows(application, chemin, sortie, arguments_);

  // Ce que la cible web ne sait pas faire (« memorisee en secret ») ou fait en séquentiel (« en parallele »).
  const pourLeWeb = verifierPourLeWeb(application);
  afficherDiagnostics(pourLeWeb);
  if (pourLeWeb.some((d) => d.gravite === 'erreur')) {
    console.error('\nLe programme ne peut pas être produit pour le web : rien n\'a été écrit.');
    return 1;
  }

  return compileMoteur(application, chemin, sortie, option(arguments_, 'adresse'), option(arguments_, 'diagnostics-port'), option(arguments_, 'lire-serveur'));
}

/**
 * « --direct <fichier> » : la traduction s'écrit dans ce fichier au fur et à mesure, une ligne JSON par fichier de code produit, pour
 * qui veut la montrer pendant qu'elle se fait. Les textes Humalis y sont aussi : le fichier se rejoue seul, plus tard.
 */
function avecLeDirect(vers: string | undefined, cible: string, application: Application, textes: string[] | undefined, compiler: () => number): number {
  if (vers === undefined) return compiler();
  const debut = `{"etape":"debut","cible":`;
  if (existsSync(vers) && (!statSync(vers).isFile() || (statSync(vers).size > 0 && !readFileSync(vers, 'utf8').startsWith(debut)))) {
    console.error(`« ${vers} » existe déjà et n'est pas un direct de Humalis : il n'a pas été remplacé. Donnez un autre fichier à --direct.`);
    return 2;
  }
  const depart = performance.now();
  const dire = (evenement: object) => appendFileSync(vers, `${JSON.stringify({ ...evenement, ms: Math.round(performance.now() - depart) })}\n`);
  writeFileSync(vers, '');
  dire({ etape: 'debut', cible, pages: application.ecrans.map((e) => e.nom), composants: application.composants.length, sources: fichiersDuProjet.map((nom, i) => ({ nom, texte: textes?.[i] ?? '' })) });
  suivreLaTraduction((fichier, contenu) => dire(decrire(fichier, contenu)));
  let code = 1;
  try { code = compiler(); } finally {
    suivreLaTraduction(undefined);
    dire({ etape: code === 0 ? 'fini' : 'echec' });
  }
  return code;
}

/**
 * « --moteur » et « "moteur" » de humalis.projet.json : seul « humalis » reste accepté, sans effet (des scripts et des
 * projets l'écrivent déjà). Faux après avoir dit pourquoi.
 */
function moteurAccepte(demande: string | undefined, duProjet: string | undefined): boolean {
  for (const [valeur, ou] of [[demande, '--moteur'], [duProjet, 'humalis.projet.json']] as const) {
    if (valeur === undefined || valeur === 'humalis') continue;
    const retirer = ou === '--moteur' ? `Retirez --moteur ${valeur}.` : `Retirez « "moteur": "${valeur}" » de humalis.projet.json.`;
    console.error(valeur === 'react'
      ? `React a été retiré de Humalis : le site et l'application de bureau sont produits par le moteur Humalis. ${retirer}`
      : `Le moteur « ${valeur} » n'existe pas : le site et l'application de bureau sont produits par le moteur Humalis. ${retirer}`);
    return false;
  }
  return true;
}

/**
 * Un dossier produit par une ancienne version de Humalis, avec React : ses pages (src/pages/*.tsx) resteraient à côté
 * de celles du moteur. Il n'est ni repris ni effacé.
 */
function ancienProjetReact(sortie: string): boolean {
  if (controleMagasin || !existsSync(join(sortie, MARQUE))) return false;
  const pages = join(sortie, 'src', 'pages');
  if (existsSync(pages) && statSync(pages).isDirectory() && readdirSync(pages).some((f) => f.endsWith('.tsx'))) return true;
  try {
    const paquet = JSON.parse(readFileSync(join(sortie, 'package.json'), 'utf8')) as { dependencies?: Record<string, unknown>; devDependencies?: Record<string, unknown> };
    return ['react', 'react-dom'].some((nom) => nom in (paquet.dependencies ?? {}) || nom in (paquet.devDependencies ?? {}));
  } catch {
    return false;
  }
}

/** Faux après avoir dit pourquoi : le dossier vient d'une ancienne version de Humalis (voir ancienProjetReact). */
function pasUnAncienProjet(sortie: string): boolean {
  if (!ancienProjetReact(sortie)) return true;
  console.error(`Le dossier « ${sortie} » a été produit par une ancienne version de Humalis, avec React : rien n'a été écrit, pour ne rien mélanger. Videz-le, ou choisissez un dossier neuf.`);
  return false;
}

/**
 * « humalis developper » : l'inspecteur, chargé avant tout autre script de la
 * page pour voir aussi les premières requêtes. Jamais dans une compilation
 * normale (seulement avec --diagnostics-port).
 */
function avecInspecteur(html: string, port: string): string {
  // « crossorigin » : le navigateur envoie l'origine de la page, que le panneau exige.
  const balise = `<script crossorigin src="http://localhost:${port}/inspecteur.js"></script>`;
  return /<meta charset="utf-8">/i.test(html) ? html.replace(/(<meta charset="utf-8">)/i, `$1\n    ${balise}`) : html.replace('<head>', `<head>\n    ${balise}`);
}

/** Un dossier non vide doit porter la marque d'un projet produit par Humalis. */
function dossierLibre(sortie: string, marque: string): boolean {
  if (controleMagasin) return true;
  if (existsSync(sortie) && readdirSync(sortie).length > 0 && !existsSync(join(sortie, marque))) {
    console.error(
      `Le dossier « ${sortie} » n'est pas vide et n'a pas été produit par Humalis : rien n'a été écrit. Choisissez un dossier vide.`,
    );
    return false;
  }
  return true;
}

/**
 * Écrit le projet produit. Les repères de lignes Humalis y deviennent des
 * cartes de sources (JavaScript), des directives de ligne (Swift, C#) ou
 * une table (Kotlin) : voir cibles/lignes-humalis.ts.
 */
function ecrire(sortie: string, produits: Map<string, string>): void {
  // « verifier --cible » : le projet est produit pour entendre ce que la cible en dit, jamais écrit.
  if (controleMagasin) controleMagasin.fichiers = produits;
  if (aBlanc) return;
  const dossierSource = cheminPrincipal ? dirname(resolve(cheminPrincipal)) : process.cwd();
  const fichiers = appliquerLignesHumalis(produits, {
    fichiers: fichiersDuProjet.length > 0 ? fichiersDuProjet : [cheminPrincipal ? basename(cheminPrincipal) : 'programme.humalis'],
    versLesSources: relative(resolve(sortie), dossierSource).split('\\').join('/') || '.',
    dossierAbsolu: dossierSource,
    lire: (fichier) => {
      try { return readFileSync(join(dossierSource, fichier), 'utf8'); } catch { return undefined; }
    },
  });
  const dependances = (): string => {
    try {
      const { dependencies, devDependencies } = JSON.parse(readFileSync(join(sortie, 'package.json'), 'utf8'));
      return JSON.stringify({ dependencies, devDependencies });
    } catch {
      return '';
    }
  };
  // Un dossier repris, ou reçu déjà rempli avec un projet : rien ne s'écrit au travers d'un lien symbolique qu'il contient.
  refuserLesLiens(sortie, fichiers.keys());
  refuserLesLiensDesMoteurs(sortie);
  const avant = dependances();
  for (const [relatif, contenu] of fichiers) ecrireSiChange(join(sortie, relatif), contenu);
  retirerAnciensProduits(sortie, fichiers);
  if (avant && avant !== dependances() && existsSync(join(sortie, 'node_modules'))) {
    console.error('Les dépendances ont changé : relancez npm install dans ce dossier.');
  }
}

/** Les fichiers de « utiliser style "…" », cherchés à côté du fichier Humalis ; undefined si l'un manque (le message est affiché). */
function lireFichiersStyle(application: Application, chemin: string): Map<string, string> | undefined {
  const fichiersStyle = new Map<string, string>();
  const dossierProjet = dirname(chemin);
  for (const style of application.fichiersStyle) {
    const res = resoudreFichierProjet(dossierProjet, style.chemin);
    if (!res.ok) {
      const message = res.motif === 'absent'
        ? `le fichier de style « ${style.chemin} » est introuvable (il est cherché à côté de ${basename(chemin)}).`
        : res.erreur;
      direCommande(`Erreur, ${position(style.ligne)} : ${message}`, 'erreur', message, style.ligne);
      return undefined;
    }
    fichiersStyle.set(style.chemin, readFileSync(res.chemin, 'utf8'));
  }
  return fichiersStyle;
}

/**
 * Les images locales des pages, cherchées à côté du fichier Humalis : leur taille,
 * leurs dimensions (lues à la main) et leurs octets, recopiés dans le projet produit.
 */
function lireMedias(application: Application, chemin: string): Map<string, InfoMedia> | undefined {
  const medias = new Map<string, InfoMedia>();
  const ici = dirname(chemin);
  let erreurChemin: { message: string; ligne: number } | undefined;
  const lireOctetsSur = (c: string, ligne = 0): Buffer | undefined => {
    const res = resoudreFichierProjet(ici, c);
    if (!res.ok) {
      if (res.motif !== 'absent') erreurChemin ??= { message: res.erreur, ligne };
      return undefined;
    }
    try { return readFileSync(res.chemin); } catch { return undefined; }
  };
  const lireTexteSur = (c: string): string | undefined => lireOctetsSur(c)?.toString('utf8');
  const signalerChemin = (): undefined => {
    if (!erreurChemin) return undefined;
    direCommande(`Erreur, ${position(erreurChemin.ligne)} : ${erreurChemin.message}`, 'erreur', erreurChemin.message, erreurChemin.ligne);
    return undefined;
  };
  // Les cartes de Tiled des jeux : lues d'abord, leurs images de tuiles sont recopiées avec les autres.
  const tuiles = chargerCartesTuiles(application, lireTexteSur);
  if (erreurChemin) return signalerChemin();
  if (tuiles.erreurs.length > 0) {
    for (const e of tuiles.erreurs) direCommande(`Erreur, ${position(e.ligne)} : ${e.message}`, 'erreur', e.message, e.ligne);
    return undefined;
  }
  // Les morceaux 3d (.hscene) : lus et convertis avant les modèles/terrains pour embarquer leurs médias.
  const morceaux = chargerMorceaux3d(application, lireTexteSur);
  if (erreurChemin) return signalerChemin();
  if (morceaux.erreurs.length > 0) {
    for (const e of morceaux.erreurs) direCommande(`Erreur, ${position(e.ligne)} : ${e.message}`, 'erreur', e.message, e.ligne);
    return undefined;
  }
  for (const [c, info] of morceaux.medias) medias.set(c, info);
  // Les modèles 3d : convertis à la compilation (src/ri/modeles.ts), recopiés avec les autres médias.
  const modeles = chargerModeles3d(application, (c) => lireOctetsSur(c), morceaux.modelesSupplementaires);
  if (erreurChemin) return signalerChemin();
  if (modeles.erreurs.length > 0) {
    for (const e of modeles.erreurs) direCommande(`Erreur, ${position(e.ligne)} : ${e.message}`, 'erreur', e.message, e.ligne);
    return undefined;
  }
  for (const [c, info] of modeles.medias) medias.set(c, info);
  // Les ciels panoramiques 3d : convertis en .hciel à la compilation (src/ri/ciels.ts).
  const ciels = chargerCiels3d(application, (c) => lireOctetsSur(c));
  if (erreurChemin) return signalerChemin();
  if (ciels.erreurs.length > 0) {
    for (const e of ciels.erreurs) direCommande(`Erreur, ${position(e.ligne)} : ${e.message}`, 'erreur', e.message, e.ligne);
    return undefined;
  }
  for (const [c, info] of ciels.medias) medias.set(c, info);
  // Les étalonnages : tables .cube converties en .hlut (src/ri/etalonnages.ts).
  const etalonnages = chargerEtalonnages3d(application, (c) => lireOctetsSur(c));
  if (erreurChemin) return signalerChemin();
  if (etalonnages.erreurs.length > 0) {
    for (const e of etalonnages.erreurs) direCommande(`Erreur, ${position(e.ligne)} : ${e.message}`, 'erreur', e.message, e.ligne);
    return undefined;
  }
  for (const [c, info] of etalonnages.medias) medias.set(c, info);
  // Les terrains 3d : images d'altitudes PNG converties en .hterr (src/ri/terrain.ts).
  const terrains = chargerTerrains3d(application, (c) => lireOctetsSur(c), morceaux.terrainsSupplementaires);
  if (erreurChemin) return signalerChemin();
  if (terrains.erreurs.length > 0) {
    for (const e of terrains.erreurs) direCommande(`Erreur, ${position(e.ligne)} : ${e.message}`, 'erreur', e.message, e.ligne);
    return undefined;
  }
  for (const [c, info] of terrains.medias) medias.set(c, info);
  // Les cartes navigables : construites depuis les formes immobiles, les modèles, les terrains et les morceaux.
  const navigation = chargerNavigation3d(application, medias);
  for (const a of navigation.avertissements) direCommande(`Avertissement, ${position(a.ligne)} : ${a.message}`, 'avertissement', a.message, a.ligne);
  if (navigation.erreurs.length > 0) {
    for (const e of navigation.erreurs) direCommande(`Erreur, ${position(e.ligne)} : ${e.message}`, 'erreur', e.message, e.ligne);
    return undefined;
  }
  for (const [c, info] of navigation.medias) medias.set(c, info);
  // La lumière indirecte : cuite depuis les formes immobiles, les modèles, les terrains et les morceaux.
  const lumiere = chargerLumiere3d(application, medias, { cache: cacheLumiere() });
  for (const a of lumiere.avertissements) direCommande(`Avertissement, ${position(a.ligne)} : ${a.message}`, 'avertissement', a.message, a.ligne);
  if (lumiere.erreurs.length > 0) {
    for (const e of lumiere.erreurs) direCommande(`Erreur, ${position(e.ligne)} : ${e.message}`, 'erreur', e.message, e.ligne);
    return undefined;
  }
  for (const [c, info] of lumiere.medias) medias.set(c, info);
  // Les dessins 3d écrits à la main : le fichier de chaque plateforme, lu ici pour toutes les cibles.
  for (const d of application.dessins3d ?? []) {
    d.contenus = {};
    for (const plateforme of ['web', 'apple', 'android', 'windows', 'godot', 'unreal'] as const) {
      const fichier = d[plateforme];
      if (fichier === undefined) continue;
      const res = resoudreFichierProjet(ici, fichier);
      if (!res.ok) {
        const message = res.motif === 'absent'
          ? `le fichier du ${d.composant ? 'composant' : 'dessin'} « ${d.nom} » pour ${plateforme} est introuvable (${fichier}, cherché à côté de ${basename(chemin)}).`
          : res.erreur;
        direCommande(`Erreur, ${position(d.ligne)} : ${message}`, 'erreur', message, d.ligne);
        return undefined;
      }
      d.contenus[plateforme] = readFileSync(res.chemin, 'utf8');
      // La classe C++ pour Unreal a son en-tête voisin (Ocean.cpp, Ocean.h), confiné de même dans le projet.
      if (plateforme === 'unreal') {
        const entete = resoudreFichierProjet(ici, fichier.replace(/\.cpp$/i, '.h'));
        if (entete.ok) d.contenus.unrealEntete = readFileSync(entete.chemin, 'utf8');
      }
    }
  }
  for (const media of mediasLocaux(application)) {
    if (EXTENSION_RESSOURCE_ACTIVE.test(media.chemin)) {
      const message = `« ${media.chemin} » est une ressource ou un script de moteur, pas un média : seuls des fichiers d'image, de son ou de vidéo sont acceptés ici.`;
      direCommande(`Erreur, ${position(media.ligne)} : ${message}`, 'erreur', message, media.ligne);
      return undefined;
    }
    const res = resoudreFichierProjet(ici, media.chemin);
    if (!res.ok) {
      const quoi = media.genre === 'audio' ? 'le son' : media.genre === 'video' ? 'la vidéo' : "l'image";
      const message = res.motif === 'absent'
        ? `${quoi} « ${media.chemin} » est introuvable (${media.genre === 'audio' ? 'il est cherché' : 'elle est cherchée'} à côté de ${basename(chemin)}).`
        : res.erreur;
      direCommande(`Erreur, ${position(media.ligne)} : ${message}`, 'erreur', message, media.ligne);
      return undefined;
    }
    const octets = readFileSync(res.chemin);
    if (media.genre === 'audio' && octets.length > 10 * 1024 * 1024) {
      const message = `le son « ${media.chemin} » pèse ${Math.round(octets.length / (1024 * 1024))} Mo : c'est lourd à télécharger, surtout sur un téléphone.`;
      direCommande(`Avertissement, ${position(media.ligne)} : ${message}`, 'avertissement', message, media.ligne);
    }
    if (media.genre === 'video' && octets.length > 50 * 1024 * 1024) {
      const message = `la vidéo « ${media.chemin} » pèse ${Math.round(octets.length / (1024 * 1024))} Mo : c'est lourd à télécharger, surtout sur un téléphone. Une adresse vers un service vidéo peut convenir mieux.`;
      direCommande(`Avertissement, ${position(media.ligne)} : ${message}`, 'avertissement', message, media.ligne);
    }
    if (media.genre === 'image' && /\.ktx2$/i.test(media.chemin)) {
      try {
        lireEnteteKtx2(octets, media.chemin);
      } catch (erreur) {
        const message = (erreur as Error).message;
        direCommande(`Erreur, ${position(media.ligne)} : ${message}`, 'erreur', message, media.ligne);
        return undefined;
      }
    }
    const dimensions = media.genre === 'image' ? dimensionsImage(octets) : undefined;
    medias.set(media.chemin, { octets: octets.length, genre: media.genre, ...(dimensions ? { largeur: dimensions.largeur, hauteur: dimensions.hauteur } : {}), contenu: octets.toString('base64') });
  }
  // Option --compresser-textures : convertit les textures PNG/JPEG des matériaux 3D en .ktx2.
  if (compresserTexturesCommande) {
    try {
      compresserTexturesApplication(application, medias, (m) => console.error(m));
    } catch (erreur) {
      const message = `compression des textures : ${(erreur as Error).message}`;
      direCommande(`Erreur : ${message}`, 'erreur', message);
      return undefined;
    }
  }
  // « utiliser dossier "./images" » : tous les médias du dossier, recopiés au même chemin.
  const dossiers = lireDossiersMedias(application, (d) => listerFichiers(join(ici, d)), (c) => lireOctetsSur(c));
  if (erreurChemin) return signalerChemin();
  if (dossiers.erreurs.length > 0) {
    for (const e of dossiers.erreurs) direCommande(`Erreur, ${position(e.ligne)} : ${e.message}`, 'erreur', e.message, e.ligne);
    return undefined;
  }
  for (const [c, info] of dossiers.medias) if (!medias.has(c)) medias.set(c, info);
  return medias;
}

/**
 * Le logo et l'image de partage du bloc « site », cherchés à côté du fichier Humalis, en base 64.
 * Leurs dimensions sont lues dans l'en-tête (à la main) pour prévenir d'un aperçu pauvre.
 */
function lireImagesDuSite(application: Application, chemin: string): Map<string, string> | undefined {
  const images = new Map<string, string>();
  const site = application.site;
  if (!site) return images;
  const dossierProjet = dirname(chemin);
  for (const [role, fichier] of [['logo', site.logo], ['image', site.image]] as const) {
    if (!fichier || /^https?:\/\//.test(fichier)) continue;
    const res = resoudreFichierProjet(dossierProjet, fichier);
    if (!res.ok) {
      const message = res.motif === 'absent'
        ? `le fichier « ${fichier} » (${role} du bloc « site ») est introuvable (il est cherché à côté de ${basename(chemin)}).`
        : res.erreur;
      direCommande(`Erreur, ${position(site.ligne)} : ${message}`, 'erreur', message, site.ligne);
      return undefined;
    }
    const octets = readFileSync(res.chemin);
    images.set(fichier, octets.toString('base64'));
    const dimensions = dimensionsImage(octets);
    if (role === 'logo' && dimensions && (dimensions.largeur !== dimensions.hauteur || dimensions.largeur < 512)) {
      const message = `le logo « ${fichier} » fait ${dimensions.largeur}×${dimensions.hauteur} : une icône nette demande un carré de 512×512 au moins.`;
      direCommande('Avertissement : ' + message, 'avertissement', message, site.ligne, 'publication');
    }
    if (role === 'image' && dimensions && (dimensions.largeur < 600 || dimensions.hauteur < 315)) {
      const message = `l'image de partage « ${fichier} » fait ${dimensions.largeur}×${dimensions.hauteur} : les réseaux sociaux la montrent mal en dessous de 600×315 (1200×630 conseillé).`;
      direCommande('Avertissement : ' + message, 'avertissement', message, site.ligne, 'publication');
    }
    if (octets.length > 5 * 1024 * 1024) {
      const message = `« ${fichier} » pèse plus de 5 Mo : les aperçus de partage risquent de l'ignorer.`;
      direCommande('Avertissement : ' + message, 'avertissement', message, site.ligne, 'publication');
    }
  }
  if (refusExigeant) {
    console.error('\nLe programme a des erreurs : rien n\'a été écrit.');
    return undefined;
  }
  return images;
}

/**
 * « logo "./Boutique.icon" sur macos » : le document d'Icon Composer, un dossier. Son « icon.json » et les images qu'il nomme, en
 * base 64, par leur chemin dans le document. Rien d'autre n'est recopié.
 */
function lireIconeDuMac(application: Application, chemin: string): Map<string, string> | undefined | null {
  const document = application.site?.logoMac?.replace(/\/+$/, '');
  if (!document) return undefined;
  const lus = new Map<string, string>();
  const refuser = (message: string) => { direCommande(`Erreur, ${position(application.site!.ligne)} : ${message}`, 'erreur', message, application.site!.ligne); return null; };
  const lire = (nom: string): Buffer | string => {
    const res = resoudreFichierProjet(dirname(chemin), `${document}/${nom}`);
    if (!res.ok && res.motif === 'absent') return nom === 'icon.json' ? `le document « ${document} » (« logo … sur macos ») est introuvable : un dossier fait par Icon Composer, à côté de ${basename(chemin)}.` : `« ${nom} » est introuvable dans « ${document} » (« logo … sur macos »).`;
    if (!res.ok) return res.erreur;
    const octets = readFileSync(res.chemin);
    lus.set(nom, octets.toString('base64'));
    return octets;
  };
  const decrit = lire('icon.json');
  if (typeof decrit === 'string') return refuser(decrit);
  const images = new Set<string>();
  try {
    JSON.parse(decrit.toString('utf8'), (cle, valeur) => {
      if (/^image-name/.test(cle)) for (const v of [valeur].flat()) { const nom = typeof v === 'object' && v ? v.value : v; if (typeof nom === 'string') images.add(nom); }
      return valeur as unknown;
    });
  } catch { return refuser(`« ${document}/icon.json » est illisible : ouvrez le document dans Icon Composer et enregistrez-le.`); }
  for (const image of images) {
    const lue = image.includes('/') || image.includes('\\') ? `« ${document}/icon.json » nomme une image hors de son dossier « Assets » : « ${image} ».` : lire(`Assets/${image}`);
    if (typeof lue === 'string') return refuser(lue);
  }
  return lus;
}

/** Les fichiers de police du thème (police … depuis "…"), cherchés à côté du fichier Humalis, en base 64. */
function lirePolices(application: Application, chemin: string): Map<string, string> | undefined {
  const polices = new Map<string, string>();
  const dossierProjet = dirname(chemin);
  for (const police of application.theme?.polices ?? []) {
    if (!police.fichier) continue;
    const res = resoudreFichierProjet(dossierProjet, police.fichier);
    if (!res.ok) {
      const message = res.motif === 'absent'
        ? `le fichier de police « ${police.fichier} » est introuvable (il est cherché à côté de ${basename(chemin)}).`
        : res.erreur;
      direCommande('Erreur : ' + message, 'erreur', message);
      return undefined;
    }
    polices.set(police.fichier, readFileSync(res.chemin).toString('base64'));
  }
  return polices;
}

/**
 * Les fichiers JavaScript de « utiliser module … depuis "…" », cherchés à côté
 * du fichier Humalis, avec ou sans leur extension.
 */
function lireModules(application: Application, chemin: string): Map<string, ModuleLu> | undefined {
  const modules = new Map<string, ModuleLu>();
  const dossierProjet = dirname(chemin);
  for (const module of application.composantsExternes) {
    if (module.chemin === undefined) continue; // une vue native seulement : refusée avant pour le web
    let trouve: string | undefined;
    let erreurChemin: string | undefined;
    for (const ext of ['', '.js', '.ts']) {
      const res = resoudreFichierProjet(dossierProjet, module.chemin + ext);
      if (res.ok) {
        trouve = res.chemin;
        break;
      }
      if (res.motif !== 'absent') {
        erreurChemin = res.erreur;
        break;
      }
    }
    if (erreurChemin) {
      direCommande(`Erreur, ${position(module.ligne)} : ${erreurChemin}`, 'erreur', erreurChemin, module.ligne);
      return undefined;
    }
    if (!trouve) {
      console.error(
        `Erreur, ${position(module.ligne)} : le fichier du module « ${module.nom} » est introuvable (${module.chemin}, cherché à côté de ${basename(chemin)}, avec ou sans .js, .ts).`,
      );
      return undefined;
    }
    const versions = versionsPresDuModule(trouve, dossierProjet);
    const contenu = readFileSync(trouve, 'utf8');
    const voisins = lireVoisins(trouve, contenu);
    if (typeof voisins === 'string') {
      console.error(`Erreur, ${position(module.ligne)} : le module « ${module.nom} » ${voisins}`);
      return undefined;
    }
    modules.set(module.chemin, { nom: basename(trouve), contenu, ...(versions ? { versions } : {}), ...(voisins.size ? { voisins } : {}) });
  }
  // « utiliser bibliotheque … depuis web » : un fichier voisin est lu comme un module ; un paquet prend la version du
  // package.json le plus proche du fichier Humalis (l'entrée sert aux dépendances du projet produit).
  for (const f of application.fonctions) {
    const adresse = f.externe?.web;
    if (adresse === undefined || modules.has(adresse)) continue;
    if (genreAdresse(adresse) === 'paquet') {
      const versions = versionsPresDuModule(chemin, dossierProjet);
      modules.set(adresse, { nom: `paquet-${adresse.replace(/[^A-Za-z0-9.-]+/g, '-')}.js`, contenu: `import '${adresse}';`, ...(versions ? { versions } : {}) });
      continue;
    }
    if (genreAdresse(adresse) !== 'voisin') continue;
    const res = resoudreFichierProjet(dossierProjet, adresse);
    if (!res.ok) {
      const message = res.motif === 'absent'
        ? `le fichier de la bibliothèque « ${f.externe!.bibliotheque} » est introuvable (${adresse}, cherché à côté de ${basename(chemin)}).`
        : res.erreur;
      direCommande(`Erreur, ${position(f.ligne)} : ${message}`, 'erreur', message, f.ligne);
      return undefined;
    }
    const trouve = res.chemin;
    const contenu = readFileSync(trouve, 'utf8');
    const voisins = lireVoisins(trouve, contenu);
    if (typeof voisins === 'string') {
      console.error(`Erreur, ${position(f.ligne)} : la bibliothèque « ${f.externe!.bibliotheque} » ${voisins}`);
      return undefined;
    }
    const versions = versionsPresDuModule(trouve, dossierProjet);
    modules.set(adresse, { nom: basename(trouve), contenu, ...(versions ? { versions } : {}), ...(voisins.size ? { voisins } : {}) });
  }
  // Un paquet importé sans version fixée partirait en « latest » : une version majeure suivante peut tout changer.
  const versions = versionsDesModules(modules.values());
  for (const [cle, fichier] of modules) {
    const libres = paquetsSansVersion([fichier.contenu, ...(fichier.voisins?.values() ?? [])], versions);
    if (libres.length === 0) continue;
    const composant = application.composantsExternes.find((c) => c.chemin === cle);
    const bibliotheque = application.fonctions.find((f) => f.externe?.web === cle);
    if (bibliotheque) {
      const message = `la bibliothèque « ${bibliotheque.externe!.bibliotheque} » ${libres.map((p) => `« ${p} »`).join(', ')} n'a pas de version fixée : npm installerait la dernière, qui peut ne plus marcher. Écrivez la version dans un package.json à côté du fichier Humalis (« "dependencies": { "${libres[0]}": "1.2.3" } »).`;
      direCommande(`Avertissement, ${position(bibliotheque.ligne)} : ${message}`, 'avertissement', message, bibliotheque.ligne);
      continue;
    }
    const message = `le module « ${composant?.nom ?? cle} » importe ${libres.map((p) => `« ${p} »`).join(', ')} sans version fixée : npm installerait la dernière, qui peut ne plus marcher. Écrivez la version dans un package.json à côté du module (« "dependencies": { "${libres[0]}": "1.2.3" } »).`;
    direCommande(`Avertissement, ${position(composant?.ligne ?? 1)} : ${message}`, 'avertissement', message, composant?.ligne ?? 1);
  }
  return modules;
}

/** Les fichiers qu'un module peut importer à côté de lui : du code, du style, des données. */
const EXTENSIONS_VOISINS = ['.js', '.mjs', '.ts', '.css', '.json'];

/**
 * Les fichiers voisins qu'importe un module (« import './x.js' »), et les leurs, lus une fois chacun : chemin depuis le
 * dossier du module → contenu. Rien ne sort de ce dossier. Une phrase d'erreur (sans majuscule) si l'un manque, sort
 * du dossier, ou n'est pas du texte.
 */
function lireVoisins(module: string, code: string): Map<string, string> | string {
  const racine = dirname(resolve(module));
  const voisins = new Map<string, string>();
  const aLire: { depuis: string; code: string }[] = [{ depuis: resolve(module), code }];
  while (aLire.length > 0) {
    const { depuis, code: texte } = aLire.shift()!;
    for (const specificateur of importsRelatifs(texte)) {
      const base = resolve(dirname(depuis), specificateur);
      const relatif = relative(racine, base);
      if (relatif === '' || relatif.startsWith('..') || isAbsolute(relatif)) {
        return `importe « ${specificateur} », hors du dossier du module : placez ce fichier à côté du module, ou dans un de ses sous-dossiers.`;
      }
      const candidats = [base, ...EXTENSIONS_VOISINS.map((e) => base + e), join(base, 'index.js')];
      const trouve = candidats.find((c) => existsSync(c) && !statSync(c).isDirectory());
      if (!trouve) return `importe « ${specificateur} », introuvable (cherché à côté de ${basename(depuis)}, avec ou sans ${EXTENSIONS_VOISINS.join(', ')}).`;
      if (!EXTENSIONS_VOISINS.some((e) => trouve.endsWith(e))) {
        return `importe « ${specificateur} », qui n'est pas du code, du style ni des données (${EXTENSIONS_VOISINS.join(', ')}) : une image ou une police se place dans public/ et se charge par son adresse (« /logo.png »).`;
      }
      // Un lien symbolique ne fait pas sortir du dossier non plus.
      const reel = relative(realpathSync(racine), realpathSync(trouve));
      if (reel.startsWith('..') || isAbsolute(reel)) return `importe « ${specificateur} », un lien vers un fichier hors du dossier du module : copiez ce fichier à côté du module.`;
      const cle = relative(racine, trouve).split(sep).join('/');
      if (cle === basename(module) || voisins.has(cle)) continue;
      const contenu = readFileSync(trouve, 'utf8');
      voisins.set(cle, contenu);
      if (!trouve.endsWith('.css') && !trouve.endsWith('.json')) aLire.push({ depuis: trouve, code: contenu });
    }
  }
  return voisins;
}

/**
 * Les versions écrites dans le package.json le plus proche du module (dependencies, puis peerDependencies, puis
 * devDependencies), en remontant de son dossier jusqu'à celui du fichier Humalis. Undefined s'il n'y en a pas.
 */
function versionsPresDuModule(fichier: string, racine: string): Record<string, string> | undefined {
  let limite: string;
  try { limite = realpathSync(resolve(racine)); } catch { limite = resolve(racine); }
  for (let dossier = resolve(dirname(fichier)); ; dossier = dirname(dossier)) {
    const paquet = join(dossier, 'package.json');
    if (existsSync(paquet)) {
      try {
        const paquetReel = realpathSync(paquet);
        const rel = relative(limite, paquetReel);
        if (!rel || rel === '..' || rel.startsWith('..' + sep) || isAbsolute(rel)) return undefined;
        const lu = JSON.parse(readFileSync(paquetReel, 'utf8')) as Record<string, unknown>;
        const versions: Record<string, string> = {};
        for (const cle of ['devDependencies', 'peerDependencies', 'dependencies']) {
          const liste = lu[cle];
          if (liste && typeof liste === 'object') for (const [nom, version] of Object.entries(liste)) if (typeof version === 'string') versions[nom] = version;
        }
        return versions;
      } catch {
        return undefined;
      }
    }
    if (dossier === limite || dirname(dossier) === dossier || (!dossier.startsWith(limite + sep) && dossier !== resolve(racine) && !dossier.startsWith(resolve(racine) + sep))) return undefined;
  }
}

function compileDesktop(application: Application, chemin: string, sortie: string, serveur: string | undefined): number {
  if (application.ecrans.length === 0) {
    console.error(`Le fichier ${basename(chemin)} ne contient aucune page : rien n'a été écrit.`);
    return 1;
  }
  if (serveur !== undefined && !/^https?:\/\/[^/\s]+/.test(serveur)) {
    console.error(`L'adresse du serveur « ${serveur} » doit commencer par http:// ou https:// (par exemple --serveur https://mon-serveur.cd).`);
    return 2;
  }
  // Ce que le moteur ne sait pas faire arrête la compilation ; « memorisee en secret » est gardé dans le coffre de l'ordinateur.
  const refus = verifierPourLeMoteur(application).filter((d) => !(d.gravite === 'erreur' && d.message.startsWith('« memorisee en secret »')));
  afficherDiagnostics(refus);
  if (refus.some((d) => d.gravite === 'erreur')) {
    console.error('\nLe programme ne peut pas être produit pour le bureau : rien n\'a été écrit.');
    return 1;
  }
  if (!dossierLibre(sortie, MARQUE_DESKTOP) || !pasUnAncienProjet(sortie)) return 1;
  // L'application est une origine sûre (humalis://) : le moteur bloque une adresse http:// (sauf sur cet ordinateur).
  const enClair = [...application.ecrans, ...application.composants]
    .flatMap((e) => adressesDeRequetes(e))
    .filter((a) => /^http:\/\//i.test(a) && !/^http:\/\/(localhost|127\.0\.0\.1)([:/]|$)/i.test(a));
  for (const adresse of new Set(enClair)) {
    const message = `l'application de bureau ne peut pas appeler « ${adresse} » : une adresse http:// est bloquée par Electron. Utilisez https://.`;
    direCommande('Avertissement : ' + message, 'avertissement', message);
  }
  // Electron n'a pas de feuille de partage du système : « partager » copie le lien.
  const partage = gestionnairesDuProgramme(application).find((g) => contientAction(g.actions, (a) => a.type === 'partage'));
  if (partage) {
    const message = `sur l'application de bureau, « partager » copie le lien (ou le texte) et le dit : Electron n'a pas de feuille de partage.`;
    direCommande(`Avertissement (ligne ${partage.ligne}) : ${message}`, 'avertissement', message, partage.ligne);
  }
  // Les fichiers de « utiliser style "…" », cherchés à côté du fichier Humalis.
  const fichiersStyle = lireFichiersStyle(application, chemin);
  if (!fichiersStyle) return 1;
  const modules = lireModules(application, chemin);
  if (!modules) return 1;
  const nom = basename(chemin).replace(/\.humalis$/, '');
  const polices = lirePolices(application, chemin);
  if (!polices) return 1;
  const images = lireImagesDuSite(application, chemin);
  if (!images) return 1;
  const medias = lireMedias(application, chemin);
  if (!medias) return 1;
  const tableaux = donneesPourLesPages(application, chemin);
  if (!tableaux) return 1;
  const modelesIa = lireModelesIa(application, chemin, /^http:\/\/(localhost|127\.0\.0\.1)([:/]|$)/i.test(serveur ?? ''));
  if (modelesIa === null) return 1;
  // « transcrire » sur le bureau : whisper.cpp, donc un modèle déclaré.
  const refusParoleBureau = verifierParolePourCible(application, 'desktop', modelesIa);
  if (refusParoleBureau.length > 0) {
    afficherDiagnostics(refusParoleBureau);
    return 1;
  }
  const whisperWeb = whisperWebSiBesoin(application, modelesIa);
  if (whisperWeb === null) return 1;
  const visionWeb = visionWebSiBesoin(application);
  if (visionWeb === null) return 1;
  const optimWeb = optimPourLesPages(application, chemin);
  if (optimWeb === null) return 1;
  const symboliqueWeb = symboliquePourLesPages(application);
  if (symboliqueWeb === null) return 1;
  const options = { nom, source: basename(chemin), fichiersStyle, modules, serveur, polices, images, medias, ...tableaux, ...(modelesIa ? { modelesIa } : {}), ...(whisperWeb ? { whisperWeb } : {}), ...(visionWeb ? { visionWeb } : {}), ...optimWeb, ...(symboliqueWeb ? { symboliqueWeb } : {}), ...(mesurerCommande ? { mesurer: true } : {}) };
  // Les formes spéciales : la limite du Finder.
  afficherDiagnostics(verifierFormesBureau(application));
  const fichiers = genererProjetDesktop(application, options);
  ecrire(sortie, fichiers);
  console.error(`Projet desktop (Electron) écrit dans « ${sortie} » avec le moteur Humalis (${fichiers.size} fichiers).`);
  // Les requêtes passent par le relais du processus principal.
  if ([...application.ecrans, ...application.composants].some((e) => adressesDeRequetes(e).some((a) => a.startsWith('/')))) {
    console.error(`Les requêtes vers le serveur partent de l'application vers ${serveur ?? SERVEUR_PAR_DEFAUT} ; HUMALIS_SERVEUR la remplace au lancement.`);
  }
  // Une application installée qui ne se met pas à jour garde son moteur d'origine, et ses failles avec.
  if (adresseDesMisesAJour(application) === undefined) {
    console.error('Note : sans adresse de mises à jour, l\'application installée ne se mettra pas à jour seule. Écrivez en haut du fichier : mises a jour depuis "https://…"');
  }
  console.error(`Pour la lancer : cd ${sortie} && npm install && npm start (voir LISEZMOI.md)`);
  return 0;
}

/** « lireServeur » et « lireSources » du humalis.projet.json, ou --lire-serveur : rien par défaut. */
function reglageDeLecture(chemin: string, adresse: string | undefined): ReglageLecture | undefined {
  let lu: { lireServeur?: unknown; lireSources?: unknown } = {};
  try {
    lu = JSON.parse(readFileSync(join(dirname(chemin), 'humalis.projet.json'), 'utf8')) as typeof lu;
  } catch {
    // Pas de projet : seule la commande peut le demander.
  }
  const serveur = adresse ?? (typeof lu.lireServeur === 'string' ? lu.lireServeur : undefined);
  const sources = Array.isArray(lu.lireSources) ? lu.lireSources.filter((s): s is string => typeof s === 'string') : [];
  return serveur !== undefined || sources.length > 0 ? { ...(serveur !== undefined ? { adresse: serveur } : {}), sources } : undefined;
}

/** Lit `humalis.modeles.json` à côté du fichier Humalis (adresse https et empreinte sha256 des modèles sur l'appareil). */
function lireModelesIa(application: Application, chemin: string, autoriserLocal = false): TableModelesIa | undefined | null {
  // Les modèles des IA sur l'appareil, celui de « transcrire », ou ceux de la vision ONNX.
  if (!application.iasAppareil?.some((ia) => ia.modele !== undefined) && emploiDeLaParole(application).transcrire === undefined && modelesVisionDans(application).length === 0) return undefined;
  const fichier = join(dirname(chemin), 'humalis.modeles.json');
  if (!existsSync(fichier)) return undefined;
  let brut: unknown;
  try {
    brut = JSON.parse(readFileSync(fichier, 'utf8'));
  } catch {
    console.error(`Erreur : ${fichier} n'est pas du JSON lisible.`);
    return null;
  }
  const { table, erreurs } = validerTableModelesIa(brut, autoriserLocal);
  if (erreurs.length > 0) {
    for (const e of erreurs) console.error(`Erreur : ${e}`);
    return null;
  }
  return table;
}

/** Les modèles ONNX de la vision, à emporter dans une application native ; null si l'un d'eux manque (le message est dit). */
function modelesVisionSiBesoin(application: Application, chemin: string, modelesIa: TableModelesIa | undefined): Map<string, Buffer> | null {
  if (controleMagasin || aBlanc) return new Map();
  try {
    return preparerModelesVision(application, modelesIa, { dossier: dirname(chemin), dire: (m) => console.error(m) });
  } catch (erreur) {
    console.error(`Erreur : ${(erreur as Error).message}`);
    return null;
  }
}

/** « "moteur" » dans le humalis.projet.json à côté du fichier. */
function moteurDuProjet(chemin: string): string | undefined {
  try {
    const manifeste = JSON.parse(readFileSync(join(dirname(chemin), 'humalis.projet.json'), 'utf8')) as { moteur?: unknown };
    return typeof manifeste.moteur === 'string' ? manifeste.moteur : undefined;
  } catch {
    return undefined;
  }
}

async function compileMoteur(application: Application, chemin: string, sortie: string, adresse?: string, portDiagnostics?: string, lireServeur?: string): Promise<number> {
  if (application.ecrans.length === 0) {
    console.error(`Le fichier ${basename(chemin)} ne contient aucune page : rien n'a été écrit.`);
    return 1;
  }
  const refus = verifierPourLeMoteur(application);
  afficherDiagnostics(refus);
  if (refus.some((d) => d.gravite === 'erreur')) {
    console.error('\nLe programme ne peut pas encore être produit avec le moteur Humalis : rien n\'a été écrit.');
    return 1;
  }
  if (!dossierLibre(sortie, MARQUE_MOTEUR) || !pasUnAncienProjet(sortie)) return 1;
  const fichiersStyle = lireFichiersStyle(application, chemin);
  if (!fichiersStyle) return 1;
  const externes = lireModules(application, chemin);
  if (!externes) return 1;
  const polices = lirePolices(application, chemin);
  if (!polices) return 1;
  // « avec adresse par langue » sans adresse publique : les liens hreflang, qui demandent des adresses complètes, ne
  // s'écrivent pas (en développement, ils ne servent à rien : rien à dire).
  if (application.adresseParLangue && !(adresse ?? application.site?.adresse) && portDiagnostics === undefined) {
    const ligne = application.ligneAdresseParLangue ?? 0;
    const message = 'sans --adresse, les pages de chaque langue ne se nomment pas entre elles pour les moteurs de recherche (liens hreflang) : ces liens demandent l\'adresse complète du site. Ajoutez « --adresse https://… » à la commande, ou « adresse "https://…" » dans le bloc « site ».';
    direCommande(`Avertissement, ${position(ligne)} : ${message}`, 'avertissement', message, ligne, 'publication');
  }
  const images = lireImagesDuSite(application, chemin);
  if (!images) return 1;
  if (refusExigeant) {
    console.error('\nLe programme a des erreurs : rien n\'a été écrit.');
    return 1;
  }
  const medias = lireMedias(application, chemin);
  if (!medias) return 1;
  const nom = basename(chemin).replace(/\.humalis$/, '');
  // Lire le serveur à la construction : seulement si le projet le demande, jamais en développement.
  let donnees: Map<string, unknown> | undefined;
  const reglage = !controleMagasin && portDiagnostics === undefined ? reglageDeLecture(chemin, lireServeur) : undefined;
  if (reglage) {
    const { lectures, refus } = lecturesPermises(application, reglage);
    for (const raison of refus) direCommande(`Avertissement : ${raison}`, 'avertissement', raison);
    const lu = await lireLesDonnees(lectures);
    for (const raison of lu.avertissements) direCommande(`Avertissement : ${raison}`, 'avertissement', raison);
    donnees = lu.donnees;
    console.error(`Lu à la construction : ${donnees.size} sur ${lectures.length}.`);
  }
  const basisWeb = !controleMagasin && emploieDesTexturesKtx2(application, medias) ? transcodeurBasisWebSiPresent((m) => console.error(m)) : undefined;
  const tableaux = donneesPourLesPages(application, chemin);
  if (!tableaux) return 1;
  const modelesIa = lireModelesIa(application, chemin, true);
  if (modelesIa === null) return 1;
  // « transcrire » sur le web : whisper.cpp, donc un modèle déclaré.
  const refusParoleWeb = verifierParolePourCible(application, 'web', modelesIa);
  if (refusParoleWeb.length > 0) {
    afficherDiagnostics(refusParoleWeb);
    return 1;
  }
  const whisperWeb = whisperWebSiBesoin(application, modelesIa);
  if (whisperWeb === null) return 1;
  const visionWeb = visionWebSiBesoin(application);
  if (visionWeb === null) return 1;
  const optimWeb = optimPourLesPages(application, chemin);
  if (optimWeb === null) return 1;
  const symboliqueWeb = symboliquePourLesPages(application);
  if (symboliqueWeb === null) return 1;
  // La simulation dans une page : MuJoCo, et les programmes du monde compilés par Emscripten.
  let simulations: Map<string, Buffer | string> | undefined;
  if (simulationsDeLApplication(application).simulations.length > 0) {
    const travail = mkdtempSync(join(tmpdir(), 'humalis-simulation-'));
    try {
      const prepare = preparerSimulationsDeLaPage(application, chemin, {
        compiler: (f) => {
          const r = compilerLeFichier(f, readFileSync(f, 'utf8'));
          const erreurs = r.diagnostics.filter((d) => d.gravite === 'erreur');
          return erreurs.length || !r.application ? erreurs.map((d) => `${basename(f)}, ligne ${d.ligne} : ${d.message}`).join('\n') : { chemin: f, application: r.application };
        },
        emsdk: process.env.EMSDK, cacheEmscripten: join(dossierCacheHumalis(), 'emscripten'), travail,
        mujocoWasm: () => preparerMujocoWasm({ dire: (m) => console.error(m) }),
      });
      if (typeof prepare === 'string') { console.error(`Erreur : ${prepare}`); return 1; }
      simulations = prepare;
    } catch (erreur) {
      console.error(`Erreur : ${(erreur as Error).message}`);
      return 1;
    } finally {
      rmSync(travail, { recursive: true, force: true });
    }
  }
  const fichiers = genererProjetMoteur(application, { nom, source: basename(chemin), fichiersStyle, polices, images, medias, externes, ...(basisWeb?.size ? { basisWeb } : {}), ...tableaux, ...(modelesIa ? { modelesIa } : {}), ...(whisperWeb ? { whisperWeb } : {}), ...(visionWeb ? { visionWeb } : {}), ...optimWeb, ...(symboliqueWeb ? { symboliqueWeb } : {}), ...(simulations ? { simulations } : {}), ...(adresse ?? application.site?.adresse ? { adresse: adresse ?? application.site?.adresse } : {}), ...(portDiagnostics !== undefined ? { sources: fichiersDuProjet } : {}), ...(donnees ? { donnees } : {}), ...(mesurerCommande ? { mesurer: true } : {}), ...(reglageVerification() ? { verification: reglageVerification()! } : {}) });
  // « humalis developper » : l'aide au survol et le panneau des erreurs, dans chaque page.
  if (portDiagnostics !== undefined) {
    for (const [nom, contenu] of fichiers) {
      if (nom.endsWith('.html')) fichiers.set(nom, avecInspecteur(contenu, portDiagnostics).replace('</body>', `<script type="module" src="http://localhost:${portDiagnostics}/diagnostics.js"></script></body>`));
    }
  }
  ecrire(sortie, fichiers);
  console.error(`Site écrit dans « ${sortie} » avec le moteur Humalis (${fichiers.size} fichiers).`);
  console.error(`Pour le lancer : cd ${sortie} && npm install && npm run dev`);
  return 0;
}

function compileApple(application: Application, chemin: string, sortie: string, arguments_: string[]): number {
  if (application.ecrans.length === 0) {
    console.error(`Le fichier ${basename(chemin)} ne contient aucune page : rien n'a été écrit.`);
    return 1;
  }
  const serveur = option(arguments_, 'serveur');
  if (serveur !== undefined && !/^https?:\/\/[^/\s]+/.test(serveur)) {
    console.error(`L'adresse du serveur « ${serveur} » doit commencer par http:// ou https:// (par exemple --serveur https://mon-serveur.fr).`);
    return 2;
  }
  if (!dossierLibre(sortie, MARQUE_APPLE)) return 1;
  const nom = basename(chemin).replace(/\.humalis$/, '');
  const styles = lireFichiersStyle(application, chemin);
  if (!styles) return 1;
  const images = lireImagesDuSite(application, chemin);
  if (!images) return 1;
  const medias = lireMedias(application, chemin);
  if (!medias) return 1;
  const natifs = lireNatifs(application, chemin, 'apple', 'Swift');
  if (!natifs) return 1;
  const polices = lirePolices(application, chemin);
  if (!polices) return 1;
  const identifiant = option(arguments_, 'identifiant');
  const equipe = option(arguments_, 'equipe');
  // « --essais-ui » : un test XCUITest ajouté au projet, pour l'essai de bout en bout (scripts/essai-apple-parcours.mjs).
  const essaisUi = option(arguments_, 'essais-ui');
  const jolt = sourcesJoltSiBesoin(application);
  if (jolt === null) return 1;
  const basis = sourcesBasisSiBesoin(application, medias);
  const miniaudio = sourcesMiniaudioSiBesoin(application);
  if (miniaudio === null) return 1;
  const donneesTableaux = donneesDesPagesNatives(application, chemin);
  if (!donneesTableaux) return 1;
  const modelesIa = lireModelesIa(application, chemin, true);
  if (modelesIa === null) return 1;
  const llamaApple = !controleMagasin && emploieModeleGguf(application);
  const onnxApple = !controleMagasin && emploieModeleOnnx(application);
  // « transcrire » avec un modèle déclaré : le XCFramework officiel de whisper.cpp, vérifié puis recopié.
  const whisperApple = !controleMagasin && emploiDeLaParole(application).transcrire !== undefined && modeleDeTranscription(modelesIa) !== undefined;
  const modelesVision = modelesVisionSiBesoin(application, chemin, modelesIa);
  if (modelesVision === null) return 1;
  const cleMisesAJour = cleDesMisesAJour(application, chemin);
  if (cleMisesAJour === null) return 1;
  const iconeMac = lireIconeDuMac(application, chemin);
  if (iconeMac === null) return 1;
  const { fichiers, diagnostics } = genererProjetApple(application, { nom, source: basename(chemin), ...(iconeMac ? { iconeMac } : {}), ...(cleMisesAJour ? { cleMisesAJour } : {}), fichiersStyle: styles, images, medias, natifs, polices, ...(donneesTableaux.size ? { donneesTableaux } : {}), ...(modelesIa ? { modelesIa } : {}), ...(modelesVision.size ? { modelesVision } : {}), ...(llamaApple ? { llamaApple: true } : {}), ...(onnxApple ? { onnxApple: true } : {}), ...(whisperApple ? { whisperApple: true } : {}), ...(essaisUi ? { essaisUi: readFileSync(essaisUi, 'utf8') } : {}), ...(serveur ? { serveur } : {}), ...(identifiant ? { identifiant } : {}), ...(equipe ? { equipe } : {}), ...(jolt ? { jolt } : {}), ...(basis ? { basis } : {}), ...(miniaudio ? { miniaudio } : {}), ...(mesurerCommande ? { mesurer: true } : {}) });
  afficherDiagnostics(diagnostics);
  if (diagnostics.some((d) => d.gravite === 'erreur')) {
    console.error('\nLe programme ne peut pas être produit pour Apple : rien n\'a été écrit.');
    return 1;
  }
  ecrire(sortie, fichiers);
  if (whisperApple) {
    try {
      const xcframework = preparerWhisperApple((m) => console.error(m));
      const destination = join(sortie, 'WhisperHumalis', 'whisper.xcframework');
      copierFramework(xcframework, destination);
    } catch (erreur) {
      console.error(`Erreur : ${(erreur as Error).message}`);
      return 1;
    }
  }
  if (!controleMagasin && utiliseVision(application)) {
    try {
      const framework = preparerOpenCvApple((m) => console.error(m));
      const destination = join(sortie, 'VisionHumalis', 'opencv2.xcframework');
      copierFramework(framework, destination);
      writeFileSync(join(sortie, 'VisionHumalis', 'LICENCES-TIERCES.txt'), licencesOpenCvApple());
    } catch (erreur) {
      console.error(`Erreur : ${(erreur as Error).message}`);
      return 1;
    }
  }
  const clientOptimApple = { ecrans: application.ecrans, composants: application.composants, fonctions: application.fonctions, partages: application.partages };
  if (!controleMagasin && utiliseHighs(clientOptimApple)) {
    try {
      const xcf = trouverHighsXcframework() ?? preparerHighsXcframework({ dire: (m) => console.error(m) });
      const destination = join(sortie, 'OptimHumalis', 'Highs.xcframework');
      copierFramework(xcf, destination);
    } catch (erreur) {
      console.error(`Erreur : ${(erreur as Error).message}`);
      return 1;
    }
  }
  if (!controleMagasin && utiliseSymbolique(clientOptimApple)) {
    try {
      const xcf = trouverSymEngineXcframework() ?? preparerSymEngineXcframework({ dire: (m) => console.error(m) });
      const destination = join(sortie, 'SymboliqueHumalis', 'HumalisSymbolique.xcframework');
      copierFramework(xcf, destination);
    } catch (erreur) {
      console.error(`Erreur : ${(erreur as Error).message}`);
      return 1;
    }
  }
  if (!controleMagasin && (llamaApple || onnxApple)) {
    try {
      installerBinairesIaApple(sortie, application, (m) => console.error(m));
    } catch (erreur) {
      console.error(`Erreur : ${(erreur as Error).message}`);
      return 1;
    }
  }
  console.error(`Projet Apple (SwiftUI) écrit dans « ${sortie} » (${fichiers.size} fichiers).`);
  console.error(`Pour le lancer : ouvrez le fichier .xcodeproj dans Xcode (voir LISEZMOI.md).`);
  return 0;
}

/** Les sources de Jolt (la physique), quand le programme en a ; null si elles manquent (le message est dit). */
function sourcesJoltSiBesoin(application: Application): Map<string, string> | undefined | null {
  if (controleMagasin || !emploieLaPhysique(application)) return undefined;
  try {
    return sourcesDeJoltTexte((m) => console.error(m));
  } catch (erreur) {
    console.error(`Erreur : ${(erreur as Error).message}`);
    return null;
  }
}

/** whisper.cpp en WebAssembly (« transcrire »), livré dans le paquet et vérifié ; null s'il manque (le message est dit). */
function whisperWebSiBesoin(application: Application, modelesIa: TableModelesIa | undefined): Map<string, Buffer> | undefined | null {
  if (!transcritAvecWhisper(application, modelesIa)) return undefined;
  try {
    return lireWhisperWeb();
  } catch (erreur) {
    console.error(`Erreur : ${(erreur as Error).message}`);
    return null;
  }
}

/** OpenCV 5.1.0 en WebAssembly (vision S7/S8), noyau seul ou noyau+dnn selon le programme ; null s'il manque. */
function visionWebSiBesoin(application: Application): Map<string, Buffer> | undefined | null {
  const partieWeb = partiesWebDe(application);
  if (!utiliseVision(partieWeb)) return undefined;
  try {
    return lireVisionWeb(utiliseVisionDnn(partieWeb) ? 'dnn' : 'noyau');
  } catch (erreur) {
    console.error(`Erreur : ${(erreur as Error).message}`);
    return null;
  }
}

/** SymEngine WASM local pour les pages web et bureau. */
function symboliquePourLesPages(application: Application): Map<string, Buffer> | undefined | null {
  const client = { ecrans: application.ecrans, composants: application.composants, fonctions: application.fonctions, partages: application.partages };
  if (!utiliseSymbolique(client)) return undefined;
  try {
    return lireSymboliqueWasm({ dire: (m) => console.error(m) });
  } catch (erreur) {
    console.error(`Erreur : ${(erreur as Error).message}`);
    return null;
  }
}

/** HiGHS WASM (local), or-tools-wasm (option locale HUMALIS_ORTOOLS_WASM) et fichiers .lp/.mps pour les pages. */
function optimPourLesPages(
  application: Application,
  cheminFichier: string,
): { highsWeb?: Map<string, Buffer>; ortoolsWasm?: Map<string, Buffer>; fichiersModelesOptim?: Map<string, Buffer> } | null {
  const client = { ecrans: application.ecrans, composants: application.composants, fonctions: application.fonctions, partages: application.partages };
  const aHighs = utiliseHighs(client);
  const aCpSat = utiliseOrToolsCpSat(client);
  const aRouting = utiliseOrToolsRouting(client);
  if (!aHighs && !aCpSat && !aRouting) return {};
  const resultat: { highsWeb?: Map<string, Buffer>; ortoolsWasm?: Map<string, Buffer>; fichiersModelesOptim?: Map<string, Buffer> } = {};
  if (aHighs) {
    try {
      resultat.highsWeb = lireHighsWeb({ dire: (m) => console.error(m) });
    } catch (erreur) {
      console.error(`Erreur : ${(erreur as Error).message}`);
      return null;
    }
  }
  if (aCpSat || aRouting) {
    const lu = lireOrToolsWasm(process.env.HUMALIS_ORTOOLS_WASM, { cpsat: aCpSat, routing: aRouting });
    if (!lu.fichiers) {
      console.error(`Erreur : ${lu.manque}. Placez ce calcul dans une action du serveur ou réglez HUMALIS_ORTOOLS_WASM.`);
      return null;
    }
    resultat.ortoolsWasm = lu.fichiers;
  }
  const modeles = fichiersModelesOptim(client);
  if (modeles.length > 0) {
    const dossier = dirname(cheminFichier);
    const map = new Map<string, Buffer>();
    for (const rel of modeles) {
      const res = resoudreFichierProjet(dossier, rel);
      if (!res.ok) {
        const message = res.motif === 'absent'
          ? `le fichier modèle « ${rel} » est introuvable (cherché à côté de ${basename(cheminFichier)}).`
          : res.erreur;
        direCommande(`Erreur : ${message}`, 'erreur', message);
        return null;
      }
      map.set(rel, readFileSync(res.chemin));
    }
    resultat.fichiersModelesOptim = map;
  }
  return resultat;
}

/** Le paquet OR-Tools de cette machine, à la place de l'ancien. */
function copierPaquetOrTools(paquet: string, destination: string): void {
  rmSync(destination, { recursive: true, force: true });
  mkdirSync(dirname(destination), { recursive: true });
  cpSync(paquet, destination, { recursive: true });
}

/** OR-Tools de cette machine dans un serveur produit (rien pour « --a-blanc », ni sans tournées ou contraintes logiques). */
function poserOrTools(paquet: string | undefined, sortie: string): void {
  if (paquet && !aBlanc) copierPaquetOrTools(paquet, join(sortie, 'optim', 'ortools', `${process.platform}-${process.arch}`));
}

/** Les moteurs de calcul d'un serveur (optimisation et calcul symbolique) ; null, et l'erreur dite, si l'un ne se prépare pas. */
function moteursPourLeServeur(
  serveur: Application['serveurs'][number],
  chemin: string,
): { fichiers: { highsWeb?: Map<string, Buffer>; fichiersModelesOptim?: Map<string, Buffer>; symboliqueWeb?: Map<string, Buffer> }; paquetOrTools?: string } | null {
  const optim = optimPourLeServeur(serveur, chemin);
  if (optim === null) return null;
  const { paquetOrTools, ...fichiers } = optim;
  if (!utiliseSymbolique(serveur)) return { fichiers, paquetOrTools };
  try {
    return { fichiers: { ...fichiers, symboliqueWeb: lireSymboliqueWasm({ dire: (m) => console.error(m) }) }, paquetOrTools };
  } catch (erreur) {
    console.error(`Erreur : ${(erreur as Error).message}`);
    return null;
  }
}

/** HiGHS WASM, fichiers .lp/.mps et OR-Tools de cette machine pour un serveur produit. */
function optimPourLeServeur(
  serveur: Application['serveurs'][number],
  cheminFichier: string,
): { highsWeb?: Map<string, Buffer>; fichiersModelesOptim?: Map<string, Buffer>; paquetOrTools?: string } | null {
  const aHighs = utiliseHighs(serveur);
  const aOrTools = utiliseOrTools(serveur);
  if (!aHighs && !aOrTools) return {};
  const resultat: { highsWeb?: Map<string, Buffer>; fichiersModelesOptim?: Map<string, Buffer>; paquetOrTools?: string } = {};
  if (aHighs) {
    try {
      resultat.highsWeb = lireHighsWeb({ dire: (m) => console.error(m) });
    } catch (erreur) {
      console.error(`Erreur : ${(erreur as Error).message}`);
      return null;
    }
  }
  if (aOrTools) {
    try {
      resultat.paquetOrTools = preparerPaquetOrTools({ dire: (m) => console.error(m) });
    } catch (erreur) {
      console.error(`Erreur : ${(erreur as Error).message}`);
      return null;
    }
  }
  const modeles = fichiersModelesOptim(serveur);
  if (modeles.length > 0) {
    const dossier = dirname(cheminFichier);
    const map = new Map<string, Buffer>();
    for (const rel of modeles) {
      const res = resoudreFichierProjet(dossier, rel);
      if (!res.ok) {
        const message = res.motif === 'absent'
          ? `le fichier modèle « ${rel} » est introuvable (cherché à côté de ${basename(cheminFichier)}).`
          : res.erreur;
        direCommande(`Erreur : ${message}`, 'erreur', message);
        return null;
      }
      map.set(rel, readFileSync(res.chemin));
    }
    resultat.fichiersModelesOptim = map;
  }
  return resultat;
}

/** Les sources de miniaudio (le son 3d), quand le programme en a ; null si elles manquent (le message est dit). */
function sourcesMiniaudioSiBesoin(application: Application): Map<string, string> | undefined | null {
  if (controleMagasin || !emploieLeSon3d(application)) return undefined;
  try {
    return sourcesDeMiniaudio((m) => console.error(m));
  } catch (erreur) {
    console.error(`Erreur : ${(erreur as Error).message}`);
    return null;
  }
}

/** Les sources du transcodeur Basis Universal, quand le programme utilise des textures .ktx2. */
function sourcesBasisSiBesoin(application: Application, medias: Map<string, InfoMedia>): Map<string, string> | undefined {
  if (controleMagasin || !emploieDesTexturesKtx2(application, medias)) return undefined;
  try {
    return sourcesDeBasisTexte((m) => console.error(m));
  } catch (erreur) {
    console.error(`Note : ${(erreur as Error).message}`);
    return undefined;
  }
}

/** Les vues écrites à la main pour une plateforme (« sur windows "Carte.cs" »), cherchées à côté du fichier Humalis. */
function lireNatifs(application: Application, chemin: string, plateforme: 'apple' | 'android' | 'windows', langue: string): Map<string, { nom: string; contenu: string }> | undefined {
  const natifs = new Map<string, { nom: string; contenu: string }>();
  const dossierProjet = dirname(chemin);
  for (const c of application.composantsExternes) {
    const relatif = c[plateforme];
    if (relatif === undefined) continue;
    const res = resoudreFichierProjet(dossierProjet, relatif);
    if (!res.ok) {
      const message = res.motif === 'absent'
        ? `le fichier ${langue} du composant « ${c.nom} » est introuvable (${relatif}, cherché à côté de ${basename(chemin)}).`
        : res.erreur;
      direCommande(`Erreur, ${position(c.ligne)} : ${message}`, 'erreur', message, c.ligne);
      return undefined;
    }
    natifs.set(c.nom, { nom: basename(res.chemin), contenu: readFileSync(res.chemin, 'utf8') });
  }
  return natifs;
}

function compileWindows(application: Application, chemin: string, sortie: string, arguments_: string[]): number {
  if (application.ecrans.length === 0) {
    console.error(`Le fichier ${basename(chemin)} ne contient aucune page : rien n'a été écrit.`);
    return 1;
  }
  const serveur = option(arguments_, 'serveur');
  if (serveur !== undefined && !/^https?:\/\/[^/\s]+/.test(serveur)) {
    console.error(`L'adresse du serveur « ${serveur} » doit commencer par http:// ou https:// (par exemple --serveur https://mon-serveur.fr).`);
    return 2;
  }
  if (!dossierLibre(sortie, MARQUE_WINDOWS)) return 1;
  const nom = basename(chemin).replace(/\.humalis$/, '');
  const fichiersStyle = lireFichiersStyle(application, chemin);
  if (!fichiersStyle) return 1;
  const medias = lireMedias(application, chemin);
  if (!medias) return 1;
  let icone: string | undefined;
  const site = application.site;
  if (site?.logo && estFichierLocal(site.logo)) {
    const resLogo = resoudreFichierProjet(dirname(chemin), site.logo);
    if (resLogo.ok) {
      icone = iconeWindows(site.logo, readFileSync(resLogo.chemin))?.toString('base64');
      if (!icone) {
        const message = `le logo « ${site.logo} » ne peut pas devenir l'icône Windows : il faut un PNG carré d'au moins 256 pixels, ou un .ico qui contient une image de 256 pixels. L'application garde l'icône ordinaire de Windows.`;
        direCommande(`Avertissement, ${position(site.ligne)} : ${message}`, 'avertissement', message, site.ligne);
      }
    } else {
      const message = resLogo.motif === 'absent'
        ? 'le fichier du logo Windows est illisible. Dans « site : », indiquez un fichier local avec « logo "./logo.ico" ».'
        : resLogo.erreur;
      direCommande(`Avertissement, ${position(site.ligne)} : ${message}`, 'avertissement', message, site.ligne);
    }
  }
  const natifs = lireNatifs(application, chemin, 'windows', 'C#');
  if (!natifs) return 1;
  const identifiant = option(arguments_, 'identifiant');
  let dllALaMain: boolean;
  try {
    dllALaMain = provenanceDllWindows().genre === 'a-la-main';
  } catch (erreur) {
    console.error(`Erreur : ${(erreur as Error).message}`);
    return 2;
  }
  const basis = dllALaMain ? sourcesBasisSiBesoin(application, medias) : undefined;
  const donneesTableaux = donneesDesPagesNatives(application, chemin);
  if (!donneesTableaux) return 1;
  const modelesIa = lireModelesIa(application, chemin, true);
  if (modelesIa === null) return 1;
  const whisperWindows = emploiDeLaParole(application).transcrire !== undefined && modeleDeTranscription(modelesIa) !== undefined;
  const modelesVision = modelesVisionSiBesoin(application, chemin, modelesIa);
  if (modelesVision === null) return 1;
  const polices = lirePolices(application, chemin);
  if (!polices) return 1;
  const cleMisesAJour = cleDesMisesAJour(application, chemin);
  if (cleMisesAJour === null) return 1;
  const { fichiers, diagnostics, moteurs } = genererProjetWindows(application, { nom, source: basename(chemin), ...(cleMisesAJour ? { cleMisesAJour } : {}), polices, ...(dllALaMain ? { dllALaMain } : {}), fichiersStyle, medias, natifs, ...(donneesTableaux.size ? { donneesTableaux } : {}), ...(modelesIa ? { modelesIa } : {}), ...(modelesVision.size ? { modelesVision } : {}), ...(whisperWindows ? { whisperWindows: true } : {}), ...(icone ? { icone } : {}), ...(serveur ? { serveur } : {}), ...(identifiant ? { identifiant } : {}), ...(basis ? { basis } : {}), ...(mesurerCommande ? { mesurer: true } : {}) });
  afficherDiagnostics(diagnostics);
  if (diagnostics.some((d) => d.gravite === 'erreur')) {
    console.error('\nLe programme ne peut pas être produit pour Windows : rien n\'a été écrit.');
    return 1;
  }
  // Les DLL natives du programme sont téléchargées et vérifiées avant d'écrire : un refus ne laisse pas un projet à moitié prêt.
  const avecDll = moteurs.length > 0 && !dllALaMain && !aBlanc && !controleMagasin;
  let dll: DllPreparees | undefined;
  if (avecDll) {
    try {
      dll = preparerDllWindows(moteurs, { dire: (m) => console.error(m) });
    } catch (erreur) {
      console.error(`Erreur : ${(erreur as Error).message}`);
      return 1;
    }
  }
  ecrire(sortie, fichiers);
  if (dll) installerDllWindows(sortie, dll);
  if (dllALaMain && !aBlanc && !controleMagasin) {
    try {
      if (emploieModeleOnnx(application)) installerBinairesIaWindows(sortie, application, (m) => console.error(m));
      if (whisperWindows) installerWhisperWindows(sortie, (m) => console.error(m));
    } catch (erreur) {
      console.error(`Erreur : ${(erreur as Error).message}`);
      return 1;
    }
  }
  console.error(`Projet Windows (C# et WPF) écrit dans « ${sortie} » (${fichiers.size} fichiers).`);
  const produit = moteurs.length > 0 ? 'le .exe et ses bibliothèques natives' : fichiers.has('Natif/textures/CMakeLists.txt') ? 'le .exe et sa DLL de textures' : 'un seul fichier .exe';
  console.error(`Pour le construire : dotnet build, puis dotnet publish -c Release -r win-x64 pour ${produit} (voir LISEZMOI.md).`);
  return 0;
}

/**
 * Godot sur cette machine, pour importer les fichiers du jeu après la compilation : HUMALIS_GODOT, GODOT, « godot » du
 * PATH, puis l'application rangée dans /Applications ; avec sa version. undefined s'il n'y en a pas.
 */
function godotInstalle(): { chemin: string; version: string } | undefined {
  const candidats = [process.env.HUMALIS_GODOT, process.env.GODOT, 'godot', '/Applications/Godot.app/Contents/MacOS/Godot'].filter((c): c is string => Boolean(c));
  for (const chemin of candidats) {
    const v = spawnSync(chemin, ['--headless', '--version'], { encoding: 'utf8', timeout: 60_000 });
    const version = /^(\d+)\.(\d+)(?:\.\d+)?\.[a-z]+/m.exec(v.stdout ?? '');
    if (!v.error && v.status === 0 && version) return { chemin, version: version[0] };
  }
  return undefined;
}

/**
 * Les voisins des fichiers joints pour Godot (« sur godot "./natif/ocean.tscn" ») : chaque chemin res://natif/… qu'ils
 * nomment est lu à côté d'eux, de proche en proche (natif/… → contenu en base 64). undefined après un refus dit.
 */
function lireVoisinsGodot(application: Application, chemin: string): Map<string, string> | undefined {
  const voisins = new Map<string, string>();
  const ici = dirname(chemin);
  for (const d of application.dessins3d ?? []) {
    if (d.godot === undefined || d.contenus?.godot === undefined) continue;
    const base = posix.dirname(d.godot.replace(/\\/g, '/'));
    const aLire = [{ texte: d.contenus.godot, nom: d.godot }];
    const vus = new Set([placeDuFichierJoint(d.godot)]);
    while (aLire.length) {
      const { texte, nom } = aLire.pop()!;
      for (const res of cheminsRes(texte)) {
        const place = placeNatif(res);
        if (place === undefined || vus.has(place)) continue;
        vus.add(place);
        const relatif = posix.join(base, place.slice(DOSSIER_NATIF.length + 1));
        const lu = resoudreFichierProjet(ici, relatif);
        if (!lu.ok) {
          const message = lu.motif === 'absent' ? `le fichier « ${res} », que nomme « ${nom} », est introuvable (cherché à côté de lui : ${relatif}).` : lu.erreur;
          direCommande(`Erreur, ${position(d.ligne)} : ${message}`, 'erreur', message, d.ligne);
          return undefined;
        }
        const octets = readFileSync(lu.chemin);
        voisins.set(place, octets.toString('base64'));
        // Son fichier .uid (Godot 4.4 et plus), s'il est là : la scène qui le nomme par son uid le retrouve.
        const uid = resoudreFichierProjet(ici, `${relatif}.uid`);
        if (uid.ok) voisins.set(`${place}.uid`, readFileSync(uid.chemin).toString('base64'));
        if (estTexteGodot(place)) aLire.push({ texte: octets.toString('utf8'), nom: relatif });
      }
    }
  }
  return voisins;
}

function adresseServeurGodotValide(serveur: string): boolean {
  if (/[\s"'<>\\\x00-\x1f\x7f]/.test(serveur)) return false;
  let u: URL;
  try {
    u = new URL(serveur);
  } catch {
    return false;
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
  if (!u.hostname || u.username !== '' || u.password !== '' || u.search !== '' || u.hash !== '') return false;
  return true;
}

/** « --cible godot » : un projet Godot 4.6 (project.godot, principale.tscn, jeu.gd), réservé aux jeux. */
function compileGodot(application: Application, chemin: string, sortie: string, serveur: string | undefined, reglages: { identifiant?: string; equipe?: string; sansImporter: boolean }): number {
  if (serveur !== undefined && !adresseServeurGodotValide(serveur)) {
    console.error(`L'adresse du serveur « ${serveur} » doit être une adresse http:// ou https:// valide, sans identifiants ni paramètres (par exemple --serveur https://jeu.exemple.org).`);
    return 2;
  }
  if (reglages.identifiant !== undefined && !/^[A-Za-z][A-Za-z0-9_-]*(\.[A-Za-z][A-Za-z0-9_-]*)+$/.test(reglages.identifiant)) {
    console.error(`L'identifiant « ${reglages.identifiant} » doit être un nom inversé d'au moins deux parties, chacune commençant par une lettre (par exemple --identifiant org.exemple.jeu).`);
    return 2;
  }
  if (reglages.equipe !== undefined && !/^[A-Z0-9]{10}$/.test(reglages.equipe)) {
    console.error(`L'équipe « ${reglages.equipe} » doit être l'identifiant de votre équipe Apple Developer : 10 lettres majuscules et chiffres (par exemple --equipe ABCDE12345).`);
    return 2;
  }
  const refus = verifierPourGodot(application);
  if (refus.length > 0) {
    afficherDiagnostics(refus);
    console.error('\nLe programme ne peut pas être produit pour Godot : rien n\'a été écrit.');
    return 1;
  }
  if (!dossierLibre(sortie, MARQUE_GODOT)) return 1;
  const nom = basename(chemin).replace(/\.humalis$/, '');
  // Les images, les sons et les cartes de Tiled du jeu : lus ici, recopiés dans le projet.
  const medias = lireMedias(application, chemin);
  if (!medias) return 1;
  // La porte de sortie : les voisins des scripts et des scènes Godot joints (res://natif/…), lus à côté d'eux.
  const fichiersNatifs = lireVoisinsGodot(application, chemin);
  if (!fichiersNatifs) return 1;
  // Le logo du bloc « site » : l'icône du jeu exporté en est tirée.
  const images = lireImagesDuSite(application, chemin);
  if (!images) return 1;
  // Les modèles glTF et les ciels panoramiques, tels qu'ils sont écrits : Godot les importe lui-même. Ceux que posent
  // les décors et les morceaux (.hscene) aussi.
  const fichiers3d = new Map<string, string>();
  const aLire = fichiers3dDuJeu(application);
  for (const fichier of fichiers3dDesMorceaux(medias)) if (!aLire.some((f) => f.fichier === fichier)) aLire.push({ fichier, ligne: application.ecrans[0]?.ligne ?? 1 });
  for (const { fichier, ligne } of aLire) {
    const res = resoudreFichierProjet(dirname(chemin), fichier);
    if (!res.ok) {
      const message = res.motif === 'absent' ? `le fichier « ${fichier} » est introuvable (cherché à côté de ${basename(chemin)}).` : res.erreur;
      direCommande(`Erreur, ${position(ligne)} : ${message}`, 'erreur', message, ligne);
      return 1;
    }
    const octets = readFileSync(res.chemin);
    fichiers3d.set(fichier, octets.toString('base64'));
    if (!/\.gltf$/i.test(fichier)) continue;
    // Un .gltf nomme ses tampons et ses images : ils sont recopiés avec lui.
    let dependances: string[];
    try {
      dependances = fichiersDuGltf(fichier, octets);
    } catch (e) {
      const message = (e as Error).message;
      direCommande(`Erreur, ${position(ligne)} : ${message}`, 'erreur', message, ligne);
      return 1;
    }
    for (const dependance of dependances) {
      const dep = resoudreFichierProjet(dirname(chemin), dependance);
      if (!dep.ok) {
        const message = dep.motif === 'absent' ? `le fichier « ${dependance} », que nomme « ${fichier} », est introuvable (cherché à côté de ${basename(chemin)}).` : dep.erreur;
        direCommande(`Erreur, ${position(ligne)} : ${message}`, 'erreur', message, ligne);
        return 1;
      }
      const octetsDep = readFileSync(dep.chemin);
      if (!/\.bin$/i.test(dependance) && !signatureImage(octetsDep)) {
        const message = `l'image « ${dependance} », que nomme « ${fichier} », n'est pas une image PNG, JPEG, WebP ou KTX2 valide.`;
        direCommande(`Erreur, ${position(ligne)} : ${message}`, 'erreur', message, ligne);
        return 1;
      }
      fichiers3d.set(dependance, octetsDep.toString('base64'));
    }
  }
  const { fichiers, diagnostics } = genererProjetGodot(application, { nom, source: basename(chemin), medias, fichiers3d, ...(fichiersNatifs.size ? { fichiersNatifs } : {}), ...(images.size ? { images } : {}), ...(serveur !== undefined ? { serveur } : {}), ...(reglages.identifiant ? { identifiant: reglages.identifiant } : {}), ...(reglages.equipe ? { equipe: reglages.equipe } : {}) });
  afficherDiagnostics(diagnostics);
  if (diagnostics.some((d) => d.gravite === 'erreur')) {
    console.error('\nLe programme ne peut pas être produit pour Godot : rien n\'a été écrit.');
    return 1;
  }
  ecrire(sortie, fichiers);
  if (aBlanc) return 0;
  console.error(`Projet Godot écrit dans « ${sortie} » (${fichiers.size} fichiers).`);
  // Godot est installé : les images, les sons et les modèles sont importés tout de suite (le jeu se lance alors sans
  // passer par l'éditeur, et s'exporte).
  const godot = reglages.sansImporter ? undefined : godotInstalle();
  const [majeure, mineure] = (godot?.version ?? '0.0').split('.').map(Number);
  if (godot && (majeure! > 4 || (majeure === 4 && mineure! >= 6))) {
    console.error(`Import des fichiers du jeu par Godot ${godot.version}…`);
    const fini = spawnSync(godot.chemin, ['--headless', '--path', sortie, '--import'], { encoding: 'utf8', timeout: 900_000, maxBuffer: 64 * 1024 * 1024 });
    const erreurs = `${fini.stderr ?? ''}`.split('\n').filter((l) => /ERROR/.test(l));
    if (fini.error || fini.status !== 0) {
      console.error(`${fini.stderr ?? ''}\nGodot n'a pas pu importer les fichiers du jeu (le projet est écrit) : ouvrez-le dans l'éditeur pour voir ce qui ne va pas.`);
      return 1;
    }
    if (erreurs.length) console.error(`Godot a importé les fichiers du jeu, avec ces messages :\n${erreurs.join('\n')}`);
    else console.error('Fichiers du jeu importés.');
  } else if (godot) {
    console.error(`Godot ${godot.version} est trop ancien pour ce projet (il faut Godot ${VERSION_GODOT_CLI} ou plus récent) : rien n'a été importé.`);
  }
  console.error(`Pour le lancer : godot --path ${sortie} ; pour l'ouvrir : Godot ${VERSION_GODOT_CLI} ou plus récent, « Importer » puis project.godot. Pour l'exporter : sh ${join(sortie, 'publier.sh')} macos | windows | linux | web | android | play | ios (voir LISEZMOI.md).`);
  return 0;
}

/** « --cible unreal » : un projet Unreal Engine 5.9 (sans C++ en U1), réservé aux scènes 3d. */
function compileUnreal(application: Application, chemin: string, sortie: string, reglages: { sansImporter: boolean; filmeEnsuite?: boolean; serveur?: string; identifiant?: string }): number {
  // L'identifiant du jeu empaqueté : un nom inversé, comme pour Godot.
  if (reglages.identifiant !== undefined && !/^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$/.test(reglages.identifiant)) {
    console.error(`L'identifiant « ${reglages.identifiant} » doit être un nom inversé d'au moins deux parties, chacune commençant par une lettre (par exemple --identifiant org.exemple.jeu).`);
    return 2;
  }
  // Le serveur des salons : une adresse http(s) complète, sans identifiants ni paramètres.
  if (reglages.serveur !== undefined && !adresseServeurValide(reglages.serveur)) {
    console.error(`L'adresse du serveur « ${reglages.serveur} » doit être une adresse http:// ou https:// valide, sans identifiants ni paramètres (par exemple --serveur https://mon-serveur.fr).`);
    return 2;
  }
  // Unreal est lancé sur ce dossier : son chemin ne doit rien porter que le moteur lirait de travers.
  const malLu = reglages.sansImporter ? undefined : cheminMalLuParUnreal(sortie);
  if (malLu !== undefined) {
    console.error(`Le dossier « ${resolve(sortie)} » porte ${malLu} dans son chemin : Unreal Engine le lirait de travers (un autre script que celui du projet, ou pas de projet du tout). Rien n'a été écrit : choisissez un autre dossier, ou compilez avec --sans-importer.`);
    return 1;
  }
  const refus = verifierPourUnreal(application);
  if (refus.length > 0) {
    afficherDiagnostics(refus);
    console.error('\nLe programme ne peut pas être produit pour Unreal Engine : rien n\'a été écrit.');
    return 1;
  }
  if (!dossierLibre(sortie, MARQUE_UNREAL)) return 1;
  const nom = basename(chemin).replace(/\.humalis$/, '');
  const medias = lireMedias(application, chemin);
  if (!medias) return 1;
  // Le logo du bloc « site » : les icônes du jeu empaqueté.
  const images = lireImagesDuSite(application, chemin);
  if (!images) return 1;

  const fichiers3d = new Map<string, string>();
  const aLireUnreal = fichiers3dPourUnreal(application);
  for (const fichier of fichiers3dDesMorceaux(medias)) {
    if (!aLireUnreal.some((f) => f.fichier === fichier)) aLireUnreal.push({ fichier, ligne: application.ecrans[0]?.ligne ?? 1 });
  }
  for (const { fichier, ligne } of aLireUnreal) {
    const res = resoudreFichierProjet(dirname(chemin), fichier);
    if (!res.ok) {
      const message = res.motif === 'absent' ? `le fichier « ${fichier} » est introuvable (cherché à côté de ${basename(chemin)}).` : res.erreur;
      direCommande(`Erreur, ${position(ligne)} : ${message}`, 'erreur', message, ligne);
      return 1;
    }
    const octets = readFileSync(res.chemin);
    fichiers3d.set(fichier, octets.toString('base64'));
    if (!/\.(glb|gltf)$/i.test(fichier)) continue;
    let dependances: string[];
    try {
      dependances = fichiersDuGltf(fichier, octets);
    } catch (e) {
      const message = (e as Error).message;
      direCommande(`Erreur, ${position(ligne)} : ${message}`, 'erreur', message, ligne);
      return 1;
    }
    for (const dependance of dependances) {
      const dep = resoudreFichierProjet(dirname(chemin), dependance);
      if (!dep.ok) {
        const message = dep.motif === 'absent' ? `le fichier « ${dependance} », que nomme « ${fichier} », est introuvable (cherché à côté de ${basename(chemin)}).` : dep.erreur;
        direCommande(`Erreur, ${position(ligne)} : ${message}`, 'erreur', message, ligne);
        return 1;
      }
      const octetsDep = readFileSync(dep.chemin);
      if (!/\.bin$/i.test(dependance) && !signatureImage(octetsDep)) {
        const message = `l'image « ${dependance} », que nomme « ${fichier} », n'est pas une image PNG, JPEG, WebP ou KTX2 valide.`;
        direCommande(`Erreur, ${position(ligne)} : ${message}`, 'erreur', message, ligne);
        return 1;
      }
      fichiers3d.set(dependance, octetsDep.toString('base64'));
    }
  }

  const { fichiers, diagnostics } = genererProjetUnreal(application, { nom, source: basename(chemin), medias, fichiers3d, ...(images.size ? { images } : {}), ...(reglages.identifiant !== undefined ? { identifiant: reglages.identifiant } : {}), ...(reglages.serveur !== undefined ? { serveur: reglages.serveur } : {}) });
  afficherDiagnostics(diagnostics);
  if (diagnostics.some((d) => d.gravite === 'erreur')) {
    console.error('\nLe programme ne peut pas être produit pour Unreal Engine : rien n\'a été écrit.');
    return 1;
  }
  ecrire(sortie, fichiers);
  if (aBlanc) return 0;

  const nomProjet = nomProjetUnreal(nom);
  console.error(`Projet Unreal Engine ${VERSION_UNREAL_CLI} écrit dans « ${sortie} » (${fichiers.size} fichiers).`);

  retirerCachePython(sortie);
  const ue = reglages.sansImporter ? undefined : trouverUnreal();
  // Un dossier reçu déjà rempli peut porter du code qu'Unreal lance de lui-même : dit avant de le lancer.
  if (ue?.ok || reglages.filmeEnsuite) {
    const avertissement = avertissementCodeRecu(sortie, new Set(fichiers.keys()));
    if (avertissement !== undefined) console.error(avertissement);
  }
  if (ue) {
    if (ue.ok) {
      const uprojectAbs = resolve(sortie, `${nomProjet}.uproject`);
      // Un jeu interactif a un module C++ : Unreal ne l'ouvre qu'une fois compilé (UnrealBuildTool, deux tâches à la
      // fois pour une machine de 16 Go), avant les scripts d'éditeur.
      const jeu = fichiers.has(`Source/${nomProjet}/${nomProjet}.Build.cs`);
      if (jeu) {
        console.error(`Compilation du module C++ du jeu par Unreal Engine ${ue.version}…`);
        const windows = process.platform === 'win32';
        const plateforme = windows ? 'Win64' : process.platform === 'darwin' ? 'Mac' : 'Linux';
        const outil = windows ? join(ue.racine, 'Engine', 'Build', 'BatchFiles', 'Build.bat') : join(ue.racine, 'Engine', 'Build', 'BatchFiles', plateforme, 'Build.sh');
        const construit = spawnSync(outil, [`${nomProjet}Editor`, plateforme, 'Development', `-Project=${uprojectAbs}`, '-WaitMutex', `-MaxParallelActions=${actionsParallelesUnreal()}`], { encoding: 'utf8', timeout: 3_600_000, maxBuffer: 256 * 1024 * 1024 });
        if (construit.error || construit.status !== 0) {
          const detail = `${construit.stdout ?? ''}\n${construit.stderr ?? ''}`.split('\n').filter((l) => /error|erreur/i.test(l)).slice(0, 20).join('\n');
          console.error(`${detail}\nUnreal Engine n'a pas pu compiler le module C++ du jeu (le projet est écrit) : ouvrez ${nomProjet}.uproject ou relancez avec --sans-importer.`);
          return 1;
        }
      }
      console.error(`Import et assemblage du niveau par Unreal Engine ${ue.version}…`);
      const scriptAbs = resolve(sortie, 'Scripts', 'construire_projet.py');
      const fini = spawnSync(ue.editeurCmd, [uprojectAbs, '-run=pythonscript', `-script=${scriptAbs}`, '-Unattended', '-NoSplash', ...OPTIONS_UNREAL_FERMEES, '-stdout'], {
        encoding: 'utf8',
        timeout: 900_000,
        maxBuffer: 64 * 1024 * 1024,
      });
      if (fini.error || fini.status !== 0) {
        const detail = `${fini.stderr ?? ''}\n${fini.stdout ?? ''}`.trim().split('\n').slice(-20).join('\n');
        console.error(`${detail}\nUnreal Engine n'a pas pu importer le projet (le projet est écrit) : ouvrez ${nomProjet}.uproject ou relancez avec --sans-importer.`);
        return 1;
      }
      if (jeu) {
        const scriptJeu = resolve(sortie, 'Scripts', 'construire_jeu.py');
        const importe = spawnSync(ue.editeurCmd, [uprojectAbs, '-run=pythonscript', `-script=${scriptJeu}`, '-Unattended', '-NoSplash', ...OPTIONS_UNREAL_FERMEES, '-stdout'], { encoding: 'utf8', timeout: 900_000, maxBuffer: 64 * 1024 * 1024 });
        if (importe.error || importe.status !== 0) {
          console.error(`Unreal Engine n'a pas pu importer les modèles et les sons du jeu (le projet est écrit) : relancez sh ${join(sortie, 'construire.sh')}.`);
          return 1;
        }
      }
      console.error('Niveau Unreal Engine assemblé (/Game/Cartes/Principale.umap).');
    } else if (ue.raison === 'variable-invalide') {
      console.error(ue.message);
      return 1;
    } else {
      console.error(ue.message);
    }
  }
  // Les salons : la règle d'origine du serveur ne change pas ; la commande rappelle la valeur exacte à y autoriser.
  if (fichiers.get(`Source/${nomProjet}/HumalisReglages.h`)?.includes('#define HUMALIS_SALONS 1')) {
    console.error(`Les salons : sur le serveur Humalis, ajoutez ${origineWebSocketUnreal(reglages.serveur)} à HUMALIS_WEBSOCKET_ORIGINES (le client WebSocket d'Unreal envoie cette origine, sans le port).`);
  }
  if (fichiers.has('jouer.sh')) console.error(`Pour compiler le jeu et assembler le niveau : sh ${join(sortie, 'construire.sh')} ; pour le lancer : sh ${join(sortie, 'jouer.sh')} (voir LISEZMOI.md).`);
  else console.error(`Pour assembler le niveau : sh ${join(sortie, 'construire.sh')} (ou --apercu pour une capture hors écran) ; pour l'ouvrir : Unreal Engine ${VERSION_UNREAL_CLI}, ${nomProjet}.uproject (voir LISEZMOI.md).`);
  console.error(`Pour l'empaqueter : sh ${join(sortie, 'publier.sh')} macos | ios | android | linux (ou .\\publier.ps1 windows sous Windows).`);
  return 0;
}

/** Une adresse de serveur http(s) complète, sans identifiants, requête ni fragment. */
function adresseServeurValide(adresse: string): boolean {
  // L'adresse est gardée telle quelle dans le jeu : URL seule accepterait « https:jeux.fr », des espaces ou un retour à la ligne.
  if (!/^https?:\/\/[^/\s]+(\/\S*)?$/.test(adresse) || /[\x00-\x1f\x7f\\"]/.test(adresse)) return false;
  let u: URL;
  try {
    u = new URL(adresse);
  } catch {
    return false;
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
  if (!u.hostname || u.username !== '' || u.password !== '' || u.search !== '' || u.hash !== '') return false;
  return true;
}

/** « humalis filmer » : rend une séquence 3d hors écran avec Unreal Engine 5.9 (MRQ) puis assemble en .mp4 / .mov (FFmpeg) ou suite PNG. */
function filmerCommande(arguments_: string[]): number {
  const analyse = analyserOptionsFilmer(arguments_);
  if (!analyse.ok) {
    console.error(analyse.message);
    return 2;
  }
  const opts = analyse.options;
  const source = lire(opts.fichier);
  if (source === undefined) return 2;

  const resultat = compilerLeFichier(opts.fichier, source);
  const { application, diagnostics } = resultat;
  afficherDiagnostics(diagnostics);
  if (!application || diagnostics.some((d) => d.gravite === 'erreur')) {
    console.error('\nLe programme contient des erreurs : le rendu vidéo ne peut pas démarrer.');
    return 1;
  }

  const refusUnreal = verifierPourUnreal(application);
  if (refusUnreal.length > 0) {
    afficherDiagnostics(refusUnreal);
    console.error('\nLe programme ne peut pas être filmé avec Unreal Engine.');
    return 1;
  }

  const ecran3d = application.ecrans.find((e) => scenesDe(e.vue).some((s) => s.troisD));
  const sequences = ecran3d?.sequences ?? [];
  if (sequences.length === 0) {
    console.error('Ce fichier ne contient aucune « sequence "…" » : ajoutez un bloc sequence dans la page de la scène 3d.');
    return 1;
  }

  const actifs = actifsSequences(sequences);
  const seq =
    opts.sequence !== undefined
      ? sequences.find((s) => s.nom === opts.sequence) ?? sequences[actifs.indexOf(opts.sequence)]
      : sequences.length === 1
        ? sequences[0]
        : undefined;
  if (!seq) {
    const noms = sequences.map((s) => `« ${s.nom} »`).join(', ');
    if (opts.sequence !== undefined) {
      console.error(`La séquence « ${opts.sequence} » est introuvable dans ${basename(opts.fichier)} (séquences disponibles : ${noms}).`);
    } else {
      console.error(`Ce fichier contient plusieurs séquences (${noms}) : indiquez laquelle filmer avec --sequence <nom>.`);
    }
    return 1;
  }

  const largeur = opts.largeur ?? seq.largeur;
  const hauteur = opts.hauteur ?? seq.hauteur;
  const verifDuree = verifierBornesFilmer({ ...seq, largeur, hauteur }, { dureeMax: opts.dureeMax });
  if (!verifDuree.ok) {
    console.error(verifDuree.message);
    return 1;
  }

  const qualite = opts.qualite ?? seq.qualite;
  const cadence = Math.round(seq.cadence);
  const nbImages = Math.max(1, Math.round(seq.duree * cadence));
  const actif = actifs[sequences.indexOf(seq)]!;

  const sortieParDefaut =
    opts.format === 'images' ? `${actif}-images` : opts.format === 'prores' ? `${actif}.mov` : `${actif}.mp4`;
  const sortieFinale = resolve(opts.sortie ?? sortieParDefaut);

  const estimation = estimerOctetsImages(largeur, hauteur, nbImages, qualite);
  if (existsSync(sortieFinale) && statSync(sortieFinale).isDirectory() !== (opts.format === 'images')) {
    console.error(opts.format === 'images'
      ? `La sortie « ${sortieFinale} » existe et n'est pas un dossier : une suite d'images s'écrit dans un dossier.`
      : `La sortie « ${sortieFinale} » est un dossier : une vidéo s'écrit dans un fichier.`);
    return 1;
  }
  const verifDisque = verifierEspaceFilmer(
    lieuxDuRenduFilmer({ format: opts.format, sortie: sortieFinale, ...(opts.projet !== undefined ? { projet: resolve(opts.projet) } : {}), dossierTemporaire: tmpdir(), octetsImages: estimation }),
  );
  if (!verifDisque.ok) {
    console.error(verifDisque.message);
    return 1;
  }

  if (opts.format !== 'images' && !trouverFfmpeg()) {
    console.error(
      'FFmpeg est introuvable sur cette machine pour assembler la vidéo : installez FFmpeg (ou indiquez son chemin dans HUMALIS_FFMPEG), ou relancez avec --format images pour conserver la suite d\'images PNG.',
    );
    return 1;
  }

  const ue = trouverUnreal();
  if (!ue.ok) {
    console.error(ue.message);
    return 1;
  }

  const metal = verifierMetalToolchainMac();
  if (!metal.installe) {
    console.error(
      `Le rendu vidéo hors écran Unreal Engine demande le composant Xcode MetalToolchain (${metal.detail ?? 'absent'}) : lancez « xcodebuild -downloadComponent MetalToolchain ».`,
    );
    return 1;
  }

  const projetTemporaire = opts.projet === undefined;
  const malLu = cheminMalLuParUnreal(opts.projet ?? tmpdir());
  if (malLu !== undefined) {
    console.error(`Le dossier « ${resolve(opts.projet ?? tmpdir())} » porte ${malLu} dans son chemin : Unreal Engine le lirait de travers (un autre script que celui du projet, ou pas de projet du tout). Choisissez un autre dossier avec --projet.`);
    return 1;
  }
  const dossierProjet = projetTemporaire ? mkdtempSync(join(tmpdir(), 'humalis-filmer-')) : resolve(opts.projet!);
  let dossierImages: string | undefined;
  let conserverImages = false;

  try {
    const codeCompile = compileUnreal(application, opts.fichier, dossierProjet, { sansImporter: Boolean(opts.sansImporter), filmeEnsuite: true });
    if (codeCompile !== 0) return codeCompile;

    // Un projet gardé (--projet) vient parfois d'ailleurs : la prise et le rapport ne passent par aucun lien symbolique.
    refuserLesLiens(dossierProjet, [join('Rendus', actif, 'images'), join('Saved', 'humalis-rendu.json')], false);
    const parentImages = opts.format === 'images' ? sortieFinale : join(dossierProjet, 'Rendus', actif);
    mkdirSync(parentImages, { recursive: true });
    dossierImages = mkdtempSync(join(parentImages, 'images-'));
    const nomProjet = nomProjetUnreal(basename(opts.fichier).replace(/\.humalis$/, ''));
    const uprojectAbs = resolve(dossierProjet, `${nomProjet}.uproject`);
    const scriptRenduAbs = resolve(dossierProjet, 'Scripts', 'rendre_sequence.py');

    console.error(
      `Rendu Movie Render Queue (${qualite}, ${largeur}×${hauteur}, ${cadence} i/s, ${nbImages} images) par Unreal Engine ${ue.version}…`,
    );

    const envRendu: NodeJS.ProcessEnv = {
      ...process.env,
      HUMALIS_SEQUENCE: seq.nom,
      HUMALIS_ECHAUFFEMENT: opts.echauffement?.toString() ?? '',
      HUMALIS_QUALITE: qualite,
      HUMALIS_DOSSIER_IMAGES: dossierImages,
      HUMALIS_LARGEUR: String(largeur),
      HUMALIS_HAUTEUR: String(hauteur),
      HUMALIS_CADENCE: String(cadence),
    };

    const rendu = spawnSync(
      ue.editeurCmd,
      [uprojectAbs, '-Unattended', '-NoSplash', ...OPTIONS_UNREAL_FERMEES, '-RenderOffScreen', `-ExecutePythonScript=${scriptRenduAbs}`, '-stdout'],
      {
        encoding: 'utf8',
        env: envRendu,
        timeout: Math.round(opts.delaiMax * 1000),
        maxBuffer: 64 * 1024 * 1024,
      },
    );

    const rapportPath = join(dossierProjet, 'Saved', 'humalis-rendu.json');
    const rapport = existsSync(rapportPath)
      ? JSON.parse(readFileSync(rapportPath, 'utf8')) as {
          succes?: boolean; erreur?: string; nb_images_ecrites?: number; sequence?: string; actif?: string;
          largeur?: number; hauteur?: number; cadence?: number; dossier_images?: string;
        }
      : undefined;

    if (rendu.error || rendu.status !== 0 || rapport?.succes !== true ||
        rapport.sequence !== seq.nom || rapport.actif !== actif || rapport.cadence !== cadence ||
        rapport.largeur !== largeur || rapport.hauteur !== hauteur || rapport.nb_images_ecrites !== nbImages ||
        rapport.dossier_images !== dossierImages || premiereImageComplete(dossierImages, nbImages) !== 0) {
      const detail = rapport?.erreur ?? `${rendu.stderr ?? ''}\n${rendu.stdout ?? ''}`.trim().split('\n').slice(-20).join('\n');
      console.error(`Unreal Engine n'a pas pu rendre la séquence « ${seq.nom} » : ${detail || 'erreur inconnue'}.`);
      return 1;
    }

    if (opts.format === 'images') {
      const noms = Array.from({ length: nbImages }, (_, i) => `image_${String(i).padStart(4, '0')}.png`);
      livrerGroupe(dossierImages, sortieFinale, noms, true);
      const restes = readdirSync(sortieFinale).filter((n) => /^image_\d{4,}\.png$/.test(n)).length - nbImages;
      if (restes > 0) console.error(`Avertissement : ${restes} image${restes > 1 ? 's' : ''} d'un rendu plus long reste${restes > 1 ? 'nt' : ''} dans « ${sortieFinale} ».`);
      if (!projetTemporaire) writeFileSync(rapportPath, JSON.stringify({ ...rapport, dossier_images: sortieFinale }, null, 2));
      console.error(`Suite de ${rapport.nb_images_ecrites} images PNG écrite dans « ${sortieFinale} ».`);
      return 0;
    }

    if (!projetTemporaire) {
      // Un projet gardé ne garde qu'une prise par séquence : des milliers d'images s'accumuleraient à chaque rendu.
      const prise = join(dossierImages, '..', 'images');
      rmSync(prise, { recursive: true, force: true });
      renameSync(dossierImages, prise);
      dossierImages = prise;
      writeFileSync(rapportPath, JSON.stringify({ ...rapport, dossier_images: prise }, null, 2));
      conserverImages = true;
    }
    let musique: { fichier: string; volume: number; fondu: number } | undefined;
    if (seq.musique) {
      // La copie faite par la compilation (lue de façon confinée, dans le dossier du programme), jamais le chemin écrit.
      const copie = copieDeLaMusique(seq.musique.fichier);
      const fichierAudio = copie !== undefined ? join(dossierProjet, copie) : undefined;
      if (fichierAudio === undefined || !existsSync(fichierAudio)) {
        console.error(`La musique « ${seq.musique.fichier} » n'a pas été recopiée dans le projet : la vidéo n'est pas assemblée.`);
        return 1;
      }
      musique = { fichier: fichierAudio, volume: seq.musique.volume, fondu: seq.musique.fondu };
    }

    const encodage = assemblerVideoFfmpeg({
      dossierImages,
      cadence,
      format: opts.format,
      qualite,
      sortie: sortieFinale,
      duree: seq.duree,
      ...(musique ? { musique } : {}),
    });
    if (!encodage.ok) {
      console.error(encodage.message);
      return 1;
    }

    console.error(
      `Vidéo ${opts.format === 'prores' ? 'ProRes (.mov)' : 'H.264 (.mp4)'} écrite dans « ${encodage.sortie} » (${encodage.nbImages} images, ${seq.duree} s à ${cadence} i/s).`,
    );
    return 0;
  } catch (e) {
    console.error(`Le rendu vidéo a échoué : ${(e as Error).message}`);
    return 1;
  } finally {
    if (dossierImages && !conserverImages && (opts.format === 'images' || !projetTemporaire)) {
      rmSync(dossierImages, { recursive: true, force: true });
    }
    if (projetTemporaire) {
      try {
        rmSync(dossierProjet, { recursive: true, force: true });
      } catch {
        // Nettoyage temporaire non bloquant.
      }
    }
  }
}

/** « humalis importer-blender » : convertit un .blend en .glb prêt pour Humalis et Unreal (--disable-autoexec). */
function importerBlenderCommande(arguments_: string[]): number {
  const analyse = analyserOptionsImporterBlender(arguments_);
  if (!analyse.ok) {
    console.error(analyse.message);
    return 2;
  }
  const res = importerBlender({ entree: analyse.entree, sortie: analyse.sortie, avecExterieurs: analyse.avecExterieurs });
  if (!res.ok) {
    console.error(res.message);
    return 1;
  }
  console.error(`Modèle glTF écrit dans « ${res.sortie} » (${res.tailleOctets} octets, Blender ${res.versionBlender}).`);
  if (res.exterieurs.length > 0) console.error(`Fichiers lus hors du dossier du fichier Blender :${listeDeFichiers(res.exterieurs)}`);
  return 0;
}

function compileAndroid(application: Application, chemin: string, sortie: string, arguments_: string[]): number {
  if (application.ecrans.length === 0) {
    console.error(`Le fichier ${basename(chemin)} ne contient aucune page : rien n'a été écrit.`);
    return 1;
  }
  const serveur = option(arguments_, 'serveur');
  if (serveur !== undefined && !/^https?:\/\/[^/\s]+/.test(serveur)) {
    console.error(`L'adresse du serveur « ${serveur} » doit commencer par http:// ou https:// (par exemple --serveur https://mon-serveur.fr).`);
    return 2;
  }
  if (!dossierLibre(sortie, MARQUE_ANDROID)) return 1;
  const nom = basename(chemin).replace(/\.humalis$/, '');
  const images = lireImagesDuSite(application, chemin);
  if (!images) return 1;
  const medias = lireMedias(application, chemin);
  if (!medias) return 1;
  const fichiersStyle = lireFichiersStyle(application, chemin);
  if (!fichiersStyle) return 1;
  const polices = lirePolices(application, chemin);
  if (!polices) return 1;
  const identifiant = option(arguments_, 'identifiant');
  const empreinte = option(arguments_, 'empreinte');
  // --firebase google-services.json : les identifiants publics du projet Firebase, pour les notifications.
  const cheminFirebase = option(arguments_, 'firebase');
  let firebase: Firebase | undefined;
  if (cheminFirebase !== undefined) {
    if (!existsSync(cheminFirebase)) {
      console.error(`Le fichier « ${cheminFirebase} » est introuvable : donnez le google-services.json téléchargé depuis la console Firebase.`);
      return 2;
    }
    firebase = lireFirebase(readFileSync(cheminFirebase, 'utf8'), identifiantDe(nom, identifiant));
    if (!firebase) {
      console.error(`« ${cheminFirebase} » ne contient pas d'application Android « ${identifiantDe(nom, identifiant)} » : ajoutez-la dans la console Firebase, ou compilez avec le bon --identifiant.`);
      return 2;
    }
  }
  const natifs = lireNatifs(application, chemin, 'android', 'Kotlin');
  if (!natifs) return 1;
  const jolt = sourcesJoltSiBesoin(application);
  if (jolt === null) return 1;
  const basis = sourcesBasisSiBesoin(application, medias);
  const miniaudio = sourcesMiniaudioSiBesoin(application);
  if (miniaudio === null) return 1;
  const donneesTableaux = donneesDesPagesNatives(application, chemin);
  if (!donneesTableaux) return 1;
  const modelesIa = lireModelesIa(application, chemin, true);
  if (modelesIa === null) return 1;
  // « transcrire » avec un modèle déclaré : les sources de whisper.cpp, vérifiées puis recopiées.
  const whisperAndroid = !controleMagasin && emploiDeLaParole(application).transcrire !== undefined && modeleDeTranscription(modelesIa) !== undefined;
  const modelesVision = modelesVisionSiBesoin(application, chemin, modelesIa);
  if (modelesVision === null) return 1;
  const { fichiers, diagnostics } = genererProjetAndroid(application, { natifs, nom, source: basename(chemin), images, medias, fichiersStyle, polices, ...(donneesTableaux.size ? { donneesTableaux } : {}), ...(modelesIa ? { modelesIa } : {}), ...(modelesVision.size ? { modelesVision } : {}), ...(whisperAndroid ? { whisperAndroid: true } : {}), ...(empreinte ? { empreinte } : {}), ...(firebase ? { firebase } : {}), ...(serveur ? { serveur } : {}), ...(identifiant ? { identifiant } : {}), ...(jolt ? { jolt } : {}), ...(basis ? { basis } : {}), ...(miniaudio ? { miniaudio } : {}), ...(mesurerCommande ? { mesurer: true } : {}) });
  afficherDiagnostics(diagnostics);
  if (diagnostics.some((d) => d.gravite === 'erreur')) {
    console.error('\nLe programme ne peut pas être produit pour Android : rien n\'a été écrit.');
    return 1;
  }
  ecrire(sortie, fichiers);
  if (whisperAndroid) {
    try {
      copierSourcesWhisper(preparerSourcesWhisper((m) => console.error(m)), join(sortie, 'app', 'src', 'main', 'cpp', 'whisper', 'whisper.cpp'));
    } catch (erreur) {
      console.error(`Erreur : ${(erreur as Error).message}`);
      return 1;
    }
  }
  if (!controleMagasin && utiliseVision(application)) {
    try {
      const sdk = preparerOpenCvAndroid((m) => console.error(m));
      const destination = join(sortie, 'app', 'src', 'main', 'cpp', 'vision', 'OpenCV-android-sdk');
      rmSync(destination, { recursive: true, force: true });
      cpSync(sdk, destination, { recursive: true });
    } catch (erreur) {
      console.error(`Erreur : ${(erreur as Error).message}`);
      return 1;
    }
  }
  const clientOptimAndroid = { ecrans: application.ecrans, composants: application.composants, fonctions: application.fonctions, partages: application.partages };
  if (!controleMagasin && utiliseHighs(clientOptimAndroid) && trouverNdkAndroid()) {
    try {
      for (const abi of ['arm64-v8a', 'x86_64'] as const) {
        const inst = preparerHighsAndroidNdk(abi, { dire: (m) => console.error(m) });
        const destination = join(sortie, 'app', 'src', 'main', 'cpp', 'optim', 'highs-prebuilt', abi);
        rmSync(destination, { recursive: true, force: true });
        cpSync(inst.dossierInstall, destination, { recursive: true });
      }
    } catch (erreur) {
      console.error(`Erreur : ${(erreur as Error).message}`);
      return 1;
    }
  }
  if (!controleMagasin && utiliseSymbolique(clientOptimAndroid) && trouverNdkAndroidSymbolique()) {
    try {
      for (const abi of ['arm64-v8a', 'x86_64'] as const) {
        const inst = preparerSymEngineAndroidNdk(abi, { dire: (m) => console.error(m) });
        const destination = join(sortie, 'app', 'src', 'main', 'cpp', 'symbolique', 'symengine-prebuilt', abi);
        rmSync(destination, { recursive: true, force: true });
        cpSync(inst.dossierInstall, destination, { recursive: true });
      }
      const boostSrc = preparerEnTetesBoost({ dire: (m) => console.error(m) });
      const boostDest = join(sortie, 'app', 'src', 'main', 'cpp', 'symbolique', 'boost-headers');
      rmSync(boostDest, { recursive: true, force: true });
      cpSync(boostSrc, boostDest, { recursive: true });
    } catch (erreur) {
      console.error(`Erreur : ${(erreur as Error).message}`);
      return 1;
    }
  }
  if (!controleMagasin && emploieModeleGguf(application)) {
    try {
      installerBinairesIaAndroid(sortie, application, (m) => console.error(m));
    } catch (erreur) {
      console.error(`Erreur : ${(erreur as Error).message}`);
      return 1;
    }
  }
  console.error(`Projet Android (Kotlin et Jetpack Compose) écrit dans « ${sortie} » (${fichiers.size} fichiers).`);
  console.error(`Pour le lancer : ouvrez le dossier dans Android Studio (voir LISEZMOI.md).`);
  return 0;
}

/**
 * « --cible carte » : le micrologiciel, en un projet ESP-IDF (construit par idf.py quand il est là), ou avec « --simulee »
 * pour la carte simulée de cette machine (construite par cc). Le rapport de mémoire est dit à chaque fois.
 */
function compileCarte(application: Application, chemin: string, sortie: string, simulee: boolean, sansConstruire: boolean, texteVersion?: string): number {
  if (!application.micrologiciel) {
    console.error(`Le fichier ${basename(chemin)} n'a pas de bloc « micrologiciel pour "esp32-s3" : » : la cible carte produit le micrologiciel d'une carte.`);
    return 1;
  }
  // --version : le numéro de ce micrologiciel, le plancher de l'anti-retour dès la sortie d'usine (le même que pour
  // « humalis signer … --version »).
  if (texteVersion !== undefined && (!/^[1-9][0-9]{0,9}$/.test(texteVersion) || Number(texteVersion) > 0xffffffff)) {
    console.error('Le numéro de version est un entier, au moins 1 (par exemple --version 3).');
    return 2;
  }
  const version = texteVersion === undefined ? undefined : Number(texteVersion);
  if (version === undefined && !simulee && avecMiseAJour(application.micrologiciel)) {
    console.error('Avertissement : ce micrologiciel se met à jour à distance, mais n\'a pas de numéro (--version 3, le même que pour « humalis signer ») : une carte flashée par le câble, qui n\'a encore validé aucune mise à jour, accepterait toute version signée, même plus ancienne.');
  }
  // Un fichier de nœuds seul (sans « micrologiciel pour ») vise un ordinateur sous Linux : c'est le paquet ROS 2.
  if (application.micrologiciel.carte === 'ros2' && !simulee) return compileRos2(application, chemin, sortie, sansConstruire);
  const refus = verifierPourCarte(application, basename(chemin), simulee);
  afficherDiagnostics(refus);
  if (refus.some((d) => d.gravite === 'erreur')) {
    console.error('\nLe micrologiciel ne peut pas être produit : rien n\'a été écrit.');
    return 1;
  }
  const nom = basename(chemin).replace(/\.humalis$/, '');
  // HUMALIS_MICRO_ROS : une copie locale de micro-ROS (construite une fois), au lieu de celle du registre d'Espressif.
  const fichiers = genererMicrologiciel(application, { nom, source: basename(chemin), simulee, ...(version ? { version } : {}), ...(process.env.HUMALIS_MICRO_ROS ? { microRos: process.env.HUMALIS_MICRO_ROS } : {}) });
  ecrire(sortie, fichiers);
  if (aBlanc) return 0;
  const carte = carteNommee(application.micrologiciel.carte)!;
  console.error(`Micrologiciel ${simulee ? 'pour la carte simulée' : `pour l'${carte.titre} (projet ESP-IDF)`} écrit dans « ${sortie} » (${fichiers.size} fichiers).`);
  console.error(rapportMemoire(application, basename(chemin)));
  if (simulee) {
    if (sansConstruire) {
      console.error(`Pour le construire : cd ${sortie} && make`);
      return 0;
    }
    const compilateur = process.env.CC || 'cc';
    const fini = spawnSync(compilateur, ['-O2', '-std=c11', '-ffp-contract=off', '-pthread', '-DH_CARTE', '-DH_CARTE_SIMULEE', '-o', 'micrologiciel', 'programme.c', 'humalis.c', 'carte-simulee.c', ...sourcesNatives(fichiers), ...optionsMiseAJour(fichiers), '-lm', ...bibliothequesDeclarees(application).map((b) => `-l${b}`)], { cwd: sortie, encoding: 'utf8' });
    if (fini.error || fini.status !== 0) {
      console.error(fini.error ? `Le compilateur C « ${compilateur} » est introuvable : le code est écrit ; construisez-le avec make dans « ${sortie} ».` : `${fini.stderr}\nLe compilateur C a refusé le code produit : c'est un défaut de Humalis, pas de votre micrologiciel.`);
      return 1;
    }
    console.error(`Pour le lancer : ${join(sortie, 'micrologiciel')} scenario.txt   (voir LISEZMOI.md pour le scénario)`);
    return 0;
  }
  const idf = spawnSync('idf.py', ['--version'], { encoding: 'utf8' });
  if (sansConstruire || idf.error || idf.status !== 0) {
    console.error(`Pour le construire : . $IDF_PATH/export.sh && cd ${sortie} && idf.py set-target ${carte.cibleIdf} && idf.py build${idf.error && !sansConstruire ? '   (idf.py n\'est pas dans le PATH : le projet est écrit, rien n\'est construit)' : ''}`);
    return 0;
  }
  for (const etape of [['set-target', carte.cibleIdf], ['build']]) {
    const fini = spawnSync('idf.py', etape, { cwd: sortie, stdio: 'inherit' });
    if (fini.status !== 0) {
      console.error(`\nidf.py ${etape.join(' ')} a échoué : si l'erreur vient du C produit, c'est un défaut de Humalis.`);
      return 1;
    }
  }
  console.error(`Pour l'envoyer sur la carte : cd ${sortie} && idf.py -p <port série> flash monitor`);
  return 0;
}

/**
 * « humalis compile robot.humalis --cible gazebo --sortie robot-gz » : le monde et ses robots pour Gazebo Harmonic, le
 * pont ros_gz et les paquets ROS 2 des nœuds ; « cd robot-gz && docker compose up » les lance.
 */
function compileGazebo(principal: { chemin: string; application: Application }, arguments_: string[], sortie: string): number {
  const compilerAutre = (fichier: string): { chemin: string; application: Application } | string => {
    const texte = lire(fichier);
    if (texte === undefined) return `${basename(fichier)} ne se lit pas.`;
    const r = compilerLeFichier(fichier, texte);
    const erreurs = r.diagnostics.filter((d) => d.gravite === 'erreur');
    if (!r.application || erreurs.length) return `${basename(fichier)} a des erreurs :\n${erreurs.map((d) => `  ligne ${d.ligne} : ${d.message}`).join('\n')}`;
    return { chemin: fichier, application: r.application };
  };
  // Les autres fichiers donnés (comme « humalis lancer ») et le monde (--monde).
  const avecValeur = new Set(['--sortie', '--cible', '--monde', '--moteur', '--version']);
  const autres = arguments_.slice(1).filter((a, i, tous) => a.endsWith('.humalis') && !avecValeur.has(tous[i - 1] ?? (i === 0 ? arguments_[0]! : '')));
  const lus: { chemin: string; application: Application }[] = [principal];
  for (const f of autres) {
    const lu = compilerAutre(f);
    if (typeof lu === 'string') { console.error(`Erreur : ${lu}`); return 1; }
    lus.push(lu);
  }
  const cheminMonde = option(arguments_, 'monde');
  let monde: { chemin: string; application: Application } | undefined;
  if (cheminMonde !== undefined) {
    const lu = compilerAutre(cheminMonde);
    if (typeof lu === 'string') { console.error(`Erreur : ${lu}`); return 1; }
    monde = lu;
  }
  const projet = preparerGazebo(lus, monde);
  if (typeof projet === 'string' || projet.erreurs.length) {
    for (const e of typeof projet === 'string' ? [projet] : projet.erreurs) console.error(`Erreur : ${e}`);
    console.error('\nLe dossier pour Gazebo ne peut pas être produit : rien n\'a été écrit.');
    return 1;
  }
  ecrire(sortie, projet.fichiers);
  if (aBlanc) return 0;
  // Les modèles 3d (OBJ, STL), déjà vérifiés : copiés tels quels à côté de leur modèle.
  refuserLesLiens(sortie, projet.copies.map((c) => c.cible), false);
  for (const c of projet.copies) {
    mkdirSync(dirname(join(sortie, c.cible)), { recursive: true });
    copyFileSync(c.source, join(sortie, c.cible));
  }
  for (const note of projet.notes) console.error(note);
  console.error(`Monde pour Gazebo Harmonic écrit dans « ${sortie} » (${projet.fichiers.size} fichiers${projet.noeuds.length ? `, nœuds : ${projet.noeuds.join(', ')}` : ''}).`);
  console.error(`Pour le lancer : cd ${sortie} && docker compose up`);
  return 0;
}

/** « humalis compile robot.humalis --cible ros2 --sortie robot-ros2 » : le paquet ROS 2, construit dans Docker s'il est là. */
function compileRos2(application: Application, chemin: string, sortie: string, sansConstruire: boolean): number {
  const m = application.micrologiciel;
  if (!m?.ros || m.carte !== 'ros2') {
    console.error(`La cible ros2 produit un paquet ROS 2 depuis un fichier de nœuds (« noeud "base_mobile" : ») sans « micrologiciel pour » ; ${m?.ros ? 'les nœuds d\'une carte s\'essaient avec --cible carte --simulee' : `${basename(chemin)} n'a pas de nœud`}.`);
    return 1;
  }
  const refus = verifierPourCarte(application, basename(chemin), false);
  afficherDiagnostics(refus);
  if (refus.some((d) => d.gravite === 'erreur')) {
    console.error('\nLe paquet ne peut pas être produit : rien n\'a été écrit.');
    return 1;
  }
  const nom = basename(chemin).replace(/\.humalis$/, '');
  const fichiers = genererMicrologiciel(application, { nom, source: basename(chemin), simulee: false });
  ecrire(sortie, fichiers);
  if (aBlanc) return 0;
  const paquet = nomPaquetRos(nom, Object.values(m.ros.types).filter((t) => t.personnel || t.externe).map((t) => t.ros.split('/')[0]!));
  console.error(`Paquet ROS 2 « ${paquet} » écrit dans « ${sortie} » (${fichiers.size} fichiers).`);
  const docker = spawnSync('docker', ['version', '--format', '{{.Server.Version}}'], { encoding: 'utf8' });
  if (sansConstruire || docker.error || docker.status !== 0) {
    console.error(`Pour le construire : cd ${sortie} && docker build -t ${paquet} .${!sansConstruire ? '   (Docker ne répond pas : le paquet est écrit, rien n\'est construit)' : ''}`);
    return 0;
  }
  const fini = spawnSync('docker', ['build', '-t', paquet, '.'], { cwd: sortie, stdio: 'inherit' });
  if (fini.status !== 0) {
    console.error('\nLa construction a échoué : si l\'erreur vient du C produit, c\'est un défaut de Humalis.');
    return 1;
  }
  console.error(`Pour le lancer : docker run --rm -it --network host ${paquet}`);
  return 0;
}

/**
 * La clé publique des mises à jour, à côté du fichier principal ; undefined s'il n'y en a pas (l'application ne se met alors
 * pas à jour seule, et la commande le dit quand le programme le demande), null si le fichier est abîmé.
 */
function cleDesMisesAJour(application: Application, chemin: string): string | undefined | null {
  const fichier = join(dirname(resolve(chemin)), FICHIER_CLE_PUBLIQUE);
  if (!existsSync(fichier)) {
    if (application.misesAJour) console.error(`Note : « mises a jour depuis » demande une clé, et « ${FICHIER_CLE_PUBLIQUE} » manque à côté du programme : l'application ne se mettra pas à jour seule. Créez la clé avec « humalis signer cles-application <dossier> ».`);
    return undefined;
  }
  const cle = lireClePublique(readFileSync(fichier, 'utf8'));
  if (cle) return cle;
  console.error(`Erreur : « ${FICHIER_CLE_PUBLIQUE} » n'est pas une clé publique de mises à jour (« humalis signer cles-application <dossier> » l'écrit).`);
  return null;
}

/**
 * « humalis signer cles-application dossier » crée la paire Ed25519 des mises à jour d'une application Mac ou Windows.
 * « humalis signer cles dossier » crée les deux paires de clés (ECDSA P-256 et ML-DSA-65), ou complète un dossier d'avant
 * les signatures hybrides ; « humalis signer station.bin --cle dossier --version 3 » écrit station.signe.bin au format hybride (HMUP), le
 * fichier que la carte télécharge et vérifie avant de l'installer. « --classique » : l'ancien format (ECDSA seul), pour la
 * dernière mise à jour des cartes déjà livrées, vers un micrologiciel qui connaît le format hybride.
 */
async function signer(args: string[]): Promise<number> {
  const { creerClesDeSignature, signerMicrologiciel, signerMicrologicielHybride, versionDuMicrologiciel } = await import('./embarque/signature.js');
  try {
    if (args[0] === 'cles-application') {
      if (args.length !== 2) { console.error(AIDE); return 2; }
      const { creerClesApplication } = await import('./mises-a-jour/cles.js');
      const { privee, publique, dejaLa } = creerClesApplication(resolve(args[1]!));
      console.log(`Clé privée des mises à jour${dejaLa ? ' (déjà là, gardée)' : ''} : ${privee}`);
      console.log('Gardez-la hors du projet, avec une copie en lieu sûr : sans elle, les applications déjà installées ne pourront plus jamais se mettre à jour.');
      console.log(`Clé publique : ${publique} (copiez-la à côté du fichier principal de l'application)`);
      return 0;
    }
    if (args[0] === 'cles') {
      if (args.length !== 2) { console.error(AIDE); return 2; }
      const { privee, priveeMlDsa, publique, completee } = creerClesDeSignature(resolve(args[1]!));
      if (completee) console.log(`Dossier complété : la clé ECDSA P-256 reste (${privee}) ; la clé ML-DSA-65 s'ajoute.`);
      else console.log(`Clé privée ECDSA P-256 : ${privee}`);
      console.log(`Clé privée ML-DSA-65 : ${priveeMlDsa}`);
      console.log('(gardez les clés privées hors du dépôt : elles signent les mises à jour)');
      console.log(`Clé publique : ${publique} (les deux clés, à écrire dans « mettre a jour depuis … signee par … »)`);
      return 0;
    }
    const fichier = args[0];
    const indice = (option: string) => args.indexOf(option);
    const cle = indice('--cle');
    const sortie = indice('--sortie');
    const version = indice('--version');
    const classique = indice('--classique');
    const permis = new Set([0, cle, cle + 1, ...(sortie > 0 ? [sortie, sortie + 1] : []), ...(version > 0 ? [version, version + 1] : []), ...(classique > 0 ? [classique] : [])]);
    const mal = !fichier || fichier.startsWith('--') || cle < 1 || !args[cle + 1] || (sortie > 0 && !args[sortie + 1]) || args.some((_, i) => !permis.has(i));
    if (mal || (classique > 0) === (version > 0)) {
      if (!mal && version < 0 && classique < 0) console.error('Donnez le numéro de version (--version 3) : la carte refuse un numéro plus petit que le sien, ou égal.');
      if (!mal && version > 0 && classique > 0) console.error('« --classique » n\'a pas de numéro de version : l\'ancien format n\'en porte pas.');
      console.error(AIDE);
      return 2;
    }
    const numero = version > 0 ? args[version + 1]! : '';
    if (version > 0 && (!/^[1-9][0-9]{0,9}$/.test(numero) || Number(numero) > 0xffffffff)) {
      console.error('Le numéro de version est un entier, au moins 1 (par exemple --version 3).');
      return 2;
    }
    // --cle : le dossier des clés, ou sa clé privée ECDSA (cle-privee.pem) ; la clé ML-DSA-65 est à côté.
    const chemin = resolve(args[cle + 1]!);
    const dossier = existsSync(chemin) && statSync(chemin).isDirectory() ? chemin : dirname(chemin);
    const privee = dossier === chemin ? join(dossier, 'cle-privee.pem') : chemin;
    const destination = sortie > 0 ? args[sortie + 1]! : fichier!.replace(/(\.bin)?$/, '.signe.bin');
    if (!existsSync(privee)) {
      console.error(`Erreur : la clé « ${privee} » est introuvable (« humalis signer cles <dossier> » crée les clés).`);
      return 1;
    }
    if (classique > 0) {
      writeFileSync(destination, signerMicrologiciel(readFileSync(fichier!), readFileSync(privee, 'utf8')));
      console.error('Format classique (ECDSA seul) : seulement pour les cartes déjà livrées, une dernière fois, vers un micrologiciel qui connaît le format hybride, et tant que la signature classique est sûre.');
      console.log(`Micrologiciel signé (classique) : ${destination}`);
      return 0;
    }
    const priveeMlDsa = join(dossier, 'cle-privee-ml-dsa.pem');
    if (!existsSync(priveeMlDsa)) {
      console.error(`Erreur : « ${priveeMlDsa} » manque : « humalis signer cles ${dossier} » ajoute la clé ML-DSA-65 sans toucher à la clé ECDSA ; « --classique » signe encore à l'ancienne pour les cartes déjà livrées.`);
      return 1;
    }
    const binaire = readFileSync(fichier!);
    // Le numéro que le micrologiciel porte (humalis compile … --version) : la carte s'en sert comme plancher de
    // l'anti-retour ; signé sous un autre numéro, elle refuserait ses propres mises à jour ou en accepterait d'anciennes.
    const porte = versionDuMicrologiciel(binaire);
    if (porte !== undefined && porte !== Number(numero)) {
      console.error(`Erreur : ce micrologiciel a été construit avec --version ${porte} ; signez-le avec le même numéro (--version ${porte}).`);
      return 1;
    }
    writeFileSync(destination, signerMicrologicielHybride(binaire, { privee: readFileSync(privee, 'utf8'), priveeMlDsa: readFileSync(priveeMlDsa, 'utf8'), version: Number(numero) }));
    console.log(`Micrologiciel signé (ECDSA P-256 et ML-DSA-65, version ${numero}) : ${destination}`);
    return 0;
  } catch (erreur) {
    console.error(`Erreur : ${(erreur as Error).message}`);
    return 1;
  }
}

/** Un fichier qui a un bloc « micrologiciel pour … », ou des nœuds ROS 2 : « humalis lancer » le fait tourner sur la carte simulée. */
function estUnMicrologiciel(chemin: string | undefined): boolean {
  if (!chemin || !chemin.endsWith('.humalis') || !existsSync(chemin)) return false;
  return /^(micrologiciel\s+pour\s|noeud\s+")/m.test(readFileSync(chemin, 'utf8'));
}

/** « humalis lancer micrologiciel.humalis --scenario s.txt » : sur la carte simulée, avec les lignes Humalis dans les erreurs. */
function lancerMicrologiciel(chemin: string, scenario: string | undefined): number {
  const source = lire(chemin);
  if (source === undefined) return 2;
  activerReperes(true);
  const resultat = compilerLeFichier(chemin, source);
  afficherDiagnostics(resultat.diagnostics.filter((d) => d.gravite === 'erreur'));
  if (!resultat.application || resultat.diagnostics.some((d) => d.gravite === 'erreur')) return 1;
  const refus = verifierPourCarte(resultat.application, basename(chemin));
  afficherDiagnostics(refus);
  if (refus.length > 0) return 1;
  if (scenario !== undefined && !existsSync(scenario)) {
    console.error(`Le scénario « ${scenario} » est introuvable.`);
    return 2;
  }
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-carte-'));
  try {
    const produits = genererMicrologiciel(resultat.application, { nom: basename(chemin, '.humalis'), source: basename(chemin), simulee: true });
    const dossierSource = dirname(resolve(chemin));
    const fichiers = appliquerLignesHumalis(produits, { fichiers: [basename(chemin)], versLesSources: '.', dossierAbsolu: dossierSource, lire: (f) => { try { return readFileSync(join(dossierSource, f), 'utf8'); } catch { return undefined; } } });
    for (const [relatif, contenu] of fichiers) {
      const destination = join(dossier, relatif);
      mkdirSync(dirname(destination), { recursive: true });
      writeFileSync(destination, contenu);
    }
    const compilateur = process.env.CC || 'cc';
    const vision = lierLaVision(fichiers, dossier, basename(chemin, '.humalis'));
    if ('erreur' in vision) { console.error(vision.erreur); return 1; }
    const cc = spawnSync(compilateur, ['-O1', '-std=c11', '-ffp-contract=off', '-pthread', '-DH_CARTE', '-DH_CARTE_SIMULEE', '-o', 'micrologiciel', 'programme.c', 'humalis.c', 'carte-simulee.c', ...sourcesNatives(fichiers), ...optionsMiseAJour(fichiers), ...vision.options, '-lm', ...bibliothequesDeclarees(resultat.application).map((b) => `-l${b}`)], { cwd: dossier, encoding: 'utf8' });
    if (cc.error || cc.status !== 0) {
      console.error(cc.error ? `Le compilateur C « ${compilateur} » est introuvable : la carte simulée demande un compilateur C.` : `${cc.stderr}\nLe compilateur C a refusé le code produit : c'est un défaut de Humalis.`);
      return 1;
    }
    return spawnSync(join(dossier, 'micrologiciel'), scenario ? [resolve(scenario)] : [], { stdio: 'inherit' }).status ?? 1;
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

/**
 * « humalis lancer base-mobile.humalis cerveau.humalis --monde salle.humalis [--pendant 30 secondes] [--vitesse 4|max]
 * [--voir] [--scenario s.txt] » : les programmes, chacun sur sa carte simulée, dans le monde simulé par MuJoCo.
 */
async function lancerDansLeMonde(args: string[]): Promise<number> {
  const fichiers: string[] = [];
  let i = 0;
  while (i < args.length && !args[i]!.startsWith('--')) fichiers.push(args[i++]!);
  const reste = args.slice(i);
  const cheminMonde = option(reste, 'monde');
  if (!cheminMonde || !cheminMonde.endsWith('.humalis')) {
    console.error('« --monde » attend le fichier du monde : humalis lancer base-mobile.humalis --monde salle.humalis');
    return 2;
  }
  if (fichiers.length === 0) {
    console.error('Il manque le programme à lancer dans le monde : humalis lancer base-mobile.humalis --monde salle.humalis');
    return 2;
  }
  const ip = reste.indexOf('--pendant');
  const pendant = ip < 0 ? 10_000_000 : lireDuree(reste[ip + 1], reste[ip + 2]);
  if (pendant === undefined) {
    console.error('« --pendant » attend une durée et son unité : --pendant 30 secondes (ou millisecondes, minutes).');
    return 2;
  }
  const texteVitesse = option(reste, 'vitesse');
  const vitesse = texteVitesse === undefined ? 1 : texteVitesse === 'max' ? 'max' : Number(texteVitesse.replace(',', '.'));
  if (vitesse !== 'max' && !(vitesse > 0 && vitesse <= 1000)) {
    console.error('« --vitesse » attend un nombre (4 : quatre fois plus vite que le temps réel) ou « max » (aussi vite que possible).');
    return 2;
  }
  const scenario = option(reste, 'scenario');
  if (scenario !== undefined && !existsSync(scenario)) {
    console.error(`Le scénario « ${scenario} » est introuvable.`);
    return 2;
  }
  activerReperes(true);
  const compiles: { chemin: string; application: Application }[] = [];
  for (const chemin of [...fichiers, cheminMonde]) {
    const source = lire(chemin);
    if (source === undefined) return 2;
    const resultat = compilerLeFichier(chemin, source);
    const erreurs = resultat.diagnostics.filter((d) => d.gravite === 'erreur');
    if (erreurs.length) console.error(`${basename(chemin)} :`);
    afficherDiagnostics(erreurs);
    if (!resultat.application || erreurs.length) return 1;
    compiles.push({ chemin, application: resultat.application });
  }
  const monde = compiles.pop()!;
  const assemble = assemblerMonde(monde, compiles);
  if (assemble.erreurs.length) {
    for (const e of assemble.erreurs) console.error(`Erreur : ${e}`);
    return 1;
  }
  const voir = reste.includes('--voir');
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-monde-'));
  try {
    // La fenêtre : le monde en C, lié à la bibliothèque native de MuJoCo (sa vue OpenGL). Sinon, et si la bibliothèque
    // native ne s'installe pas ici, le monde tourne dans Node avec MuJoCo en WebAssembly : le même moteur, le même journal.
    if (voir) {
      let mujoco: MujocoPret | undefined;
      try { mujoco = preparerMujoco({ dire: (m) => console.error(m) }); } catch (erreur) {
        console.error(`Avertissement : ${(erreur as Error).message} La simulation tourne sans fenêtre.`);
      }
      if (mujoco && assemble.plan.robots.some((r) => r.moteurs.some((m) => m.sujet))) {
        console.error('Avertissement : dans la fenêtre (--voir), une base commandée par un sujet reste immobile ; sans --voir, le monde la joue.');
      }
      if (mujoco) {
        const executables: { nom: string; executable: string }[] = [];
        for (const [k, programme] of compiles.entries()) {
          const fait = construireProgramme(programme, join(dossier, `programme-${k + 1}`));
          if (fait.erreur) { console.error(fait.erreur); return 1; }
          executables.push({ nom: assemble.noms[k]!, executable: fait.executable! });
        }
        const construit = construireMonde(assemble, join(dossier, 'monde'), mujoco, { fenetre: true });
        if (construit.erreur) { console.error(construit.erreur); return 1; }
        return executerMonde({ executable: construit.executable!, modele: construit.modele }, executables, { pendant, vitesse, voir: true, ...(scenario ? { scenario } : {}) }).status ?? 1;
      }
    }
    let module: string;
    try { module = preparerMujocoWasm({ dire: (m) => console.error(m) }); } catch (erreur) {
      console.error(`Erreur : ${(erreur as Error).message}`);
      return 1;
    }
    const fini = await simulerLeMonde(assemble, compiles, dossier, module, { pendant, vitesse, ...(scenario ? { scenario } : {}) });
    if (fini.erreur) console.error(fini.erreur);
    return fini.code;
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

/** Un fichier qui a un bloc « programme : » et aucune page : « humalis lancer » le fait tourner au lieu d'ouvrir un site. */
function estUnProgramme(chemin: string | undefined): boolean {
  if (!chemin || !chemin.endsWith('.humalis') || !existsSync(chemin)) return false;
  const source = readFileSync(chemin, 'utf8');
  return /^programme\s*:/m.test(source) && !/^page\s/m.test(source);
}

/** « humalis lancer programme.humalis -- arguments » : compilé en mémoire, écrit dans un dossier temporaire, lancé par Node. */
function lancerProgramme(chemin: string, args: string[]): number {
  const source = lire(chemin);
  if (source === undefined) return 2;
  const resultat = compilerLeFichier(chemin, source);
  afficherDiagnostics(resultat.diagnostics.filter((d) => d.gravite === 'erreur'));
  if (!resultat.application || resultat.diagnostics.some((d) => d.gravite === 'erreur')) return 1;
  const refus = verifierPourLeProgramme(resultat.application);
  afficherDiagnostics(refus);
  if (refus.length > 0) return 1;
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-programme-'));
  const fichier = join(dossier, 'programme.mjs');
  const produits = genererProgramme(resultat.application, { nom: basename(chemin, '.humalis'), source: basename(chemin) });
  ecrire(dossier, produits);
  if (utiliseHighs([resultat.application.programme, resultat.application.fonctions])) {
    const paquet = preparerHighsNpm({ dire: (m) => console.error(m) });
    const dossierHighs = join(dossier, 'highs');
    mkdirSync(dossierHighs, { recursive: true });
    writeFileSync(join(dossierHighs, 'highs.mjs'), readFileSync(paquet.mjs));
    writeFileSync(join(dossierHighs, 'highs.wasm'), readFileSync(paquet.wasm));
  }
  if (utiliseSymbolique([resultat.application.programme, resultat.application.fonctions])) {
    const paquetSym = preparerSymboliqueWasm({ dire: (m) => console.error(m) });
    const dossierSym = join(dossier, 'symbolique');
    mkdirSync(dossierSym, { recursive: true });
    writeFileSync(join(dossierSym, 'humalis-symbolique.mjs'), readFileSync(paquetSym.mjs));
    writeFileSync(join(dossierSym, 'humalis-symbolique.wasm'), readFileSync(paquetSym.wasm));
  }
  const envLancer: NodeJS.ProcessEnv = { ...process.env };
  if (utiliseOrTools([resultat.application.programme, resultat.application.fonctions])) {
    const envOr = preparerEnveloppeOrTools({ dire: (m) => console.error(m) });
    envLancer.HUMALIS_ORTOOLS_CLI = envOr.binaireCli;
  }
  try {
    return spawnSync(process.execPath, [fichier, ...args], { stdio: 'inherit', env: envLancer }).status ?? 1;
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

/**
 * « humalis profiler programme.humalis -- arguments » : le programme tourne sous le profileur de Node ; le temps, les
 * appels et la mémoire sont dits en lignes Humalis (par la carte de sources du programme).
 */
async function profilerLeProgramme(chemin: string, args: string[]): Promise<number> {
  const source = lire(chemin);
  if (source === undefined) return 2;
  activerReperes(true);
  const resultat = compilerLeFichier(chemin, source);
  afficherDiagnostics(resultat.diagnostics.filter((d) => d.gravite === 'erreur'));
  if (!resultat.application || resultat.diagnostics.some((d) => d.gravite === 'erreur')) return 1;
  const refus = verifierPourLeProgramme(resultat.application);
  afficherDiagnostics(refus);
  if (refus.length > 0) return 1;
  const produits = genererProgramme(resultat.application, { nom: basename(chemin, '.humalis'), source: basename(chemin) });
  produits.delete('LISEZMOI.md');
  // Les chemins de la carte partent du dossier du fichier principal : le profileur les lit de là.
  const dossierSource = dirname(resolve(chemin));
  const fichiers = appliquerLignesHumalis(produits, {
    fichiers: fichiersDuProjet.length > 0 ? fichiersDuProjet : [basename(chemin)],
    versLesSources: '.',
    dossierAbsolu: dossierSource,
    lire: (fichier) => {
      try { return readFileSync(join(dossierSource, fichier), 'utf8'); } catch { return undefined; }
    },
  });
  const { profilerProgramme } = await import('./outils/profiler.js');
  const { code, rapport } = await profilerProgramme(fichiers, args, { nom: basename(chemin), sources: dossierSource });
  console.error(`\n${rapport}`);
  return code;
}

/** « --cible programme » : le bloc « programme : », en un programme Node en ligne de commande (programme.mjs). */
function compileProgramme(application: Application, chemin: string, sortie: string): number {
  const refus = verifierPourLeProgramme(application);
  afficherDiagnostics(refus);
  if (refus.some((d) => d.gravite === 'erreur')) {
    console.error('\nLe programme en ligne de commande ne peut pas être produit : rien n\'a été écrit.');
    return 1;
  }
  const nom = basename(chemin).replace(/\.humalis$/, '');
  const fichiers = genererProgramme(application, { nom, source: basename(chemin) });
  ecrire(sortie, fichiers);
  if (!aBlanc && utiliseHighs([application.programme, application.fonctions])) {
    const paquet = preparerHighsNpm({ dire: (m) => console.error(m) });
    const dossierHighs = join(sortie, 'highs');
    mkdirSync(dossierHighs, { recursive: true });
    writeFileSync(join(dossierHighs, 'highs.mjs'), readFileSync(paquet.mjs));
    writeFileSync(join(dossierHighs, 'highs.wasm'), readFileSync(paquet.wasm));
  }
  if (!aBlanc && utiliseSymbolique([application.programme, application.fonctions])) {
    const paquetSym = preparerSymboliqueWasm({ dire: (m) => console.error(m) });
    const dossierSym = join(sortie, 'symbolique');
    mkdirSync(dossierSym, { recursive: true });
    writeFileSync(join(dossierSym, 'humalis-symbolique.mjs'), readFileSync(paquetSym.mjs));
    writeFileSync(join(dossierSym, 'humalis-symbolique.wasm'), readFileSync(paquetSym.wasm));
  }
  if (!aBlanc && utiliseOrTools([application.programme, application.fonctions])) {
    // Le programme et ses bibliothèques : le dossier produit marche aussi sur une autre machine du même système.
    copierPaquetOrTools(preparerPaquetOrTools({ dire: (m) => console.error(m) }), join(sortie, 'ortools'));
  }
  console.error(`Programme écrit dans « ${sortie} » (${fichiers.size} fichiers).`);
  console.error(`Pour le lancer : node ${join(sortie, 'programme.mjs')}`);
  return 0;
}

/**
 * Les tableaux de données des pages (web, bureau) : les fichiers lus, recopiés dans le site, et les extensions de
 * DuckDB-WASM si HUMALIS_DUCKDB_EXTENSIONS les donne ; undefined (et les erreurs dites) si un fichier manque.
 */
function donneesPourLesPages(application: Application, chemin: string): { donneesTableaux?: Map<string, Buffer>; extensionsDuckdb?: Map<string, Buffer> } | undefined {
  if (!utiliseTableaux([application.ecrans, application.composants])) return {};
  const lus = donneesDesTableaux([application.ecrans, application.composants], dirname(chemin));
  if (lus.erreurs.length) {
    afficherDiagnostics(lus.erreurs.map((e) => ({ gravite: 'erreur' as const, ...e })));
    console.error('\nLe site ne peut pas être produit : rien n\'a été écrit.');
    return undefined;
  }
  const extensions = extensionsDuckdbWasm();
  if (!extensions.fichiers) {
    console.error(`Les tableaux de ce site se calculent en mémoire (CSV, JSON, listes) : ${extensions.manque}. Pour lire un Parquet ou écrire une « requete sql », donnez les extensions icu, parquet et json de DuckDB-WASM ${VERSION_DUCKDB_WASM} avec HUMALIS_DUCKDB_EXTENSIONS (le LISEZMOI du site dit où les prendre).`);
  }
  return { ...(lus.fichiers.size ? { donneesTableaux: lus.fichiers } : {}), ...(extensions.fichiers ? { extensionsDuckdb: extensions.fichiers } : {}) };
}

/** Les fichiers de données lus par les pages d'une application native (Apple, Android) : joints à l'application. */
function donneesDesPagesNatives(application: Application, chemin: string): Map<string, Buffer> | undefined {
  if (!utiliseTableaux([application.ecrans, application.composants])) return new Map();
  const lus = donneesDesTableaux([application.ecrans, application.composants], dirname(chemin));
  if (lus.erreurs.length) {
    afficherDiagnostics(lus.erreurs.map((e) => ({ gravite: 'erreur' as const, ...e })));
    console.error('\nL\'application ne peut pas être produite : rien n\'a été écrit.');
    return undefined;
  }
  return lus.fichiers;
}

/**
 * Les fichiers que lisent les tableaux d'un serveur (« lire tableau "imports/produits.csv" » dans une tâche ou une
 * action), recopiés dans donnees-tableaux/, le seul dossier où le serveur les lit. Faux (et l'erreur dite) si l'un
 * d'eux n'est pas à côté du fichier Humalis : il pourra aussi être déposé là plus tard, sur le serveur.
 */
function joindreDonneesDuServeur(serveur: Application['serveurs'][number], chemin: string, fichiers: Map<string, string>): boolean {
  const lus = donneesDesTableaux(serveur, dirname(chemin));
  // Un fichier absent à la compilation n'est pas une erreur ici : le type écrit a donné ses colonnes, et il sera déposé
  // dans le dossier des tableaux du serveur.
  const refus = lus.erreurs.filter((e) => !/n'est pas à côté du fichier Humalis/.test(e.message));
  if (refus.length) {
    afficherDiagnostics(refus.map((e) => ({ gravite: 'erreur' as const, ...e })));
    console.error('\nLe serveur ne peut pas être produit : rien n\'a été écrit.');
    return false;
  }
  for (const [nom, contenu] of lus.fichiers) fichiers.set(`donnees-tableaux/${nom}`, contenuBinaire(contenu.toString('base64')));
  return true;
}

/** Les fichiers C apportés par « utiliser code c ». */
function sourcesNatives(fichiers: Map<string, string>): string[] {
  return [...fichiers.keys()].filter((f) => (f.startsWith('natif/') || f.startsWith('maths/')) && f.endsWith('.c'));
}

/** La mise à jour hybride sur la carte simulée : la vérification ML-DSA-65 (hm-mldsa.c, mldsa-native) quand elle est là. */
function optionsMiseAJour(fichiers: Map<string, string>): string[] {
  return fichiers.has('hm-mldsa.c') ? ['-DHC_AVEC_OTA', '-I.', 'hm-mldsa.c'] : [];
}

/**
 * « --cible programme --natif » : le bloc « programme : », en un programme C (programme.c et l'exécution humalis.c), puis compilé par
 * le compilateur C de la machine (cc, ou celui de la variable CC) ; « --sans-construire » n'écrit que le code.
 */
function compileC(application: Application, chemin: string, sortie: string, sansConstruire: boolean, wasm: boolean): number {
  const refus = verifierPourC(application, basename(chemin), { wasm });
  afficherDiagnostics(refus);
  if (refus.some((d) => d.gravite === 'erreur')) {
    console.error('\nLe programme C ne peut pas être produit : rien n\'a été écrit.');
    return 1;
  }
  const nom = basename(chemin).replace(/\.humalis$/, '');
  const fichiers = genererProgrammeC(application, { nom, source: basename(chemin) });
  if (wasm) fichiers.set('lancer.mjs', LANCER_WASM);
  ecrire(sortie, fichiers);
  if (aBlanc) return 0;
  console.error(`Programme C écrit dans « ${sortie} » (${fichiers.size} fichiers).`);
  if (sansConstruire) {
    console.error(`Pour le construire : cd ${sortie} && make${wasm ? ' wasm' : ''}`);
    return 0;
  }
  const liens = bibliothequesC(application).map((b) => `-l${b}`);
  // Calcul matriciel : Accelerate sur macOS, OpenBLAS ailleurs si installé, sinon repli en C pur.
  const optionsBlas: string[] = [];
  const liensBlas: string[] = [];
  if (!wasm && utiliseMatricesC(application)) {
    if (process.platform === 'darwin') {
      optionsBlas.push('-DH_BLAS_ACCELERATE', '-DACCELERATE_NEW_LAPACK');
      liensBlas.push('-framework', 'Accelerate');
    } else {
      const pkg = spawnSync('pkg-config', ['--libs', 'openblas'], { encoding: 'utf8' });
      const libs = pkg.status === 0 ? pkg.stdout.trim().split(/\s+/).filter(Boolean) : [];
      if (libs.length > 0) {
        optionsBlas.push('-DH_BLAS_OPENBLAS');
        liensBlas.push(...libs);
      } else {
        optionsBlas.push('-DH_SANS_BLAS');
      }
    }
  }
  // Les tableaux de données : humalis-tableaux.c, lié à la bibliothèque C de DuckDB (HUMALIS_DUCKDB_C, DUCKDB_C, ou le
  // dossier « duckdb » à côté du programme, comme le Makefile).
  const tableaux: string[] = [];
  if (fichiers.has('humalis-tableaux.c')) {
    const duckdb = resolve(sortie, process.env.HUMALIS_DUCKDB_C || process.env.DUCKDB_C || 'duckdb');
    if (!existsSync(join(duckdb, 'duckdb.h'))) {
      console.error(`Ce programme lit des tableaux de données : il se lie à la bibliothèque C de DuckDB (duckdb.h et libduckdb), introuvable dans « ${duckdb} ». Le code est écrit. Téléchargez-la sur duckdb.org (la bibliothèque C, libduckdb), puis donnez son dossier avec la variable HUMALIS_DUCKDB_C, ou construisez dans « ${sortie} » avec : make DUCKDB_C=/dossier/de/duckdb`);
      return 1;
    }
    tableaux.push('humalis-tableaux.c', `-I${duckdb}`, `-L${duckdb}`, '-lduckdb', ...(process.platform === 'win32' ? [] : [`-Wl,-rpath,${duckdb}`]));
  }
  // L'optimisation mathématique : HiGHS (humalis-optim.c) et/ou OR-Tools (humalis-ortools.cpp).
  const optimC: string[] = [];
  if (fichiers.has('humalis-optim.c')) {
    let inst;
    try {
      inst = trouverLibHighsNative() ?? preparerLibHighsNative({ dire: (m) => console.error(m) });
    } catch (erreur) {
      console.error(`Ce programme utilise l'optimisation (HiGHS) : ${erreur instanceof Error ? erreur.message : String(erreur)}`);
      return 1;
    }
    const cppLib = process.platform === 'darwin' ? '-lc++' : '-lstdc++';
    optimC.push('humalis-optim.c', `-I${inst.dossierInclude}`, inst.bibliotheque, cppLib);
  }
  if (fichiers.has('humalis-ortools.cpp')) {
    let envOr;
    try {
      envOr = preparerEnveloppeOrTools({ dire: (m) => console.error(m) });
    } catch (erreur) {
      console.error(`Ce programme utilise l'optimisation (OR-Tools) : ${erreur instanceof Error ? erreur.message : String(erreur)}`);
      return 1;
    }
    optimC.push(envOr.objetWrapper, ...envOr.drapeauxLien);
  }
  if (fichiers.has('humalis-symbolique.cpp')) {
    let envSym;
    try {
      envSym = preparerEnveloppeSymEngine({ dire: (m) => console.error(m) });
    } catch (erreur) {
      console.error(`Ce programme utilise le calcul symbolique (SymEngine) : ${erreur instanceof Error ? erreur.message : String(erreur)}`);
      return 1;
    }
    optimC.push(envSym.objetWrapper, ...envSym.drapeauxLien);
  }
  // « --wasm » : clang de wasi-sdk (WASI_SDK_PATH, sinon /opt/wasi-sdk), lancé ensuite par Node (lancer.mjs).
  const wasiSdk = process.env.WASI_SDK_PATH || '/opt/wasi-sdk';
  const compilateur = wasm ? join(wasiSdk, 'bin', 'clang') : process.env.CC || 'cc';
  const executable = wasm ? 'programme.wasm' : process.platform === 'win32' ? 'programme.exe' : 'programme';
  const options = wasm ? ['--target=wasm32-wasip1', ...OPTIONS_WASM] : ['-O2', '-std=c11', '-ffp-contract=off', '-pthread', ...optionsBlas];
  const fini = spawnSync(compilateur, [...options, '-o', executable, 'programme.c', 'humalis.c', ...sourcesNatives(fichiers), ...tableaux, ...optimC, ...liens, ...liensBlas, ...(wasm ? ['-lsetjmp'] : [])], { cwd: sortie, encoding: 'utf8' });
  if (fini.error) {
    console.error(wasm
      ? `wasi-sdk est introuvable (${compilateur}) : le code est écrit. Donnez son dossier avec la variable WASI_SDK_PATH, ou construisez avec make wasm dans « ${sortie} ».`
      : `Le compilateur C « ${compilateur} » est introuvable : le code est écrit ; construisez-le avec make dans « ${sortie} », ou donnez le compilateur avec la variable CC.`);
    return 1;
  }
  if (fini.status !== 0) {
    const lien = /undefined (symbol|reference)|library not found|cannot find -l|unable to find library/i.test(fini.stderr);
    if (tableaux.length && lien && /duckdb/i.test(fini.stderr)) {
      console.error(`${fini.stderr}\nL'éditeur de liens ne trouve pas la bibliothèque C de DuckDB dans « ${tableaux[1]!.slice(2)} » (libduckdb) : vérifiez ce dossier (HUMALIS_DUCKDB_C), ou construisez avec make DUCKDB_C=/dossier/de/duckdb.`);
      return 1;
    }
    console.error(`${fini.stderr}\n${lien ? 'L\'éditeur de liens ne trouve pas une fonction ou une bibliothèque de « utiliser bibliotheque » ou « utiliser code c » : vérifiez son nom et celui de la fonction après « depuis ».' : 'Le compilateur C a refusé le code produit : c\'est un défaut de Humalis, pas de votre programme.'}`);
    return 1;
  }
  console.error(`Pour le lancer : ${wasm ? `node ${join(sortie, 'lancer.mjs')}` : join(sortie, executable)}`);
  return 0;
}

function compileStatique(application: Application, chemin: string, sortie: string, adresse?: string): number {
  if (application.ecrans.length === 0) {
    console.error(`Le fichier ${basename(chemin)} ne contient aucune page : rien n'a été écrit.`);
    return 1;
  }
  // Ce qu'un site statique ne sait pas faire (module, secret…).
  const pourLeStatique = [...verifierAdresseParLangue(application, 'statique'), ...verifierPourLeStatique(application), ...verifierSourcesPourLaCible(application, 'statique'), ...verifierNavigationPourLaCible(application, 'statique'), ...verifierFichiersPourLaCible(application, 'statique')];
  afficherDiagnostics(pourLeStatique);
  if (pourLeStatique.some((d) => d.gravite === 'erreur')) {
    console.error('\nLe programme ne peut pas être produit en site statique : rien n\'a été écrit.');
    return 1;
  }
  if (!dossierLibre(sortie, MARQUE_STATIQUE)) return 1;
  // Les fichiers de « utiliser style "…" », cherchés à côté du fichier Humalis.
  const fichiersStyle = lireFichiersStyle(application, chemin);
  if (!fichiersStyle) return 1;
  const nom = basename(chemin).replace(/\.humalis$/, '');
  const polices = lirePolices(application, chemin);
  if (!polices) return 1;
  const images = lireImagesDuSite(application, chemin);
  if (!images) return 1;
  const medias = lireMedias(application, chemin);
  if (!medias) return 1;
  const fichiers = genererProjetStatique(application, { nom, source: basename(chemin), fichiersStyle, polices, images, medias, ...(adresse ? { adresse } : {}), ...(reglageVerification() ? { verification: reglageVerification()! } : {}) });
  ecrire(sortie, fichiers);
  console.error(`Site statique écrit dans « ${sortie} » (${fichiers.size} fichiers).`);
  console.error(`Pour le voir : ouvrez ${join(sortie, 'index.html')} dans un navigateur, ou servez le dossier (voir LISEZMOI.md).`);
  return 0;
}

function compileServeur(application: Application, chemin: string, sortie: string, textesSources: readonly string[] | undefined, service?: string): number {
  if (application.serveurs.length === 0) {
    console.error(`Le fichier ${basename(chemin)} ne contient aucun bloc « serveur "…" : ».`);
    return 1;
  }
  if (application.serveurs.length > 1) return compileServices(application, chemin, sortie, textesSources, service);
  if (service !== undefined && service !== application.serveurs[0].nom) {
    console.error(`Le projet n'a pas de serveur « ${service} » : son seul serveur est « ${application.serveurs[0].nom} ».`);
    return 1;
  }
  if (!dossierLibre(sortie, MARQUE_SERVEUR)) return 1;
  const moteurs = moteursPourLeServeur(application.serveurs[0], chemin);
  if (moteurs === null) return 1;
  const fichiers = genererProjetServeur(application.serveurs[0], {
    nom: application.serveurs[0].nom,
    source: basename(chemin),
    chemins: cheminsDesPages(application),
    // Les commentaires « # » au-dessus des routes, données et actions décrivent openapi.json.
    textesSources,
    ...moteurs.fichiers,
  });
  if (!joindreDonneesDuServeur(application.serveurs[0], chemin, fichiers)) return 1;
  ecrire(sortie, fichiers);
  poserOrTools(moteurs.paquetOrTools, sortie);
  console.error(`Serveur écrit dans « ${sortie} » (${fichiers.size} fichiers).`);
  console.error(`Pour le lancer : cd ${sortie} && npm install && npm test && npm run build && npm start (voir LISEZMOI.md)`);
  return 0;
}

/**
 * Un projet en services : un dossier par service (chacun un projet Node complet et autonome), le relais « entree »
 * et un LISEZMOI qui dit quoi régler. « --service catalogue » ne produit que ce service, pour le déployer à part.
 */
function compileServices(application: Application, chemin: string, sortie: string, textesSources: readonly string[] | undefined, service?: string): number {
  const serveurs = application.serveurs;
  if (!serveurs.every((s) => s.projet)) {
    console.error(`Le fichier ${basename(chemin)} a ${serveurs.length} blocs « serveur », qui gardent chacun leurs comptes : pour en faire des services, écrivez dans chacun sauf un « comptes du serveur "${serveurs[0].nom}" ». Rien n'a été écrit.`);
    return 1;
  }
  const choisis = service === undefined ? serveurs : serveurs.filter((s) => s.nom === service);
  if (choisis.length === 0) {
    console.error(`Le projet n'a pas de serveur « ${service} ». Services : ${serveurs.map((s) => s.nom).join(', ')}.`);
    return 1;
  }
  const dossierDe = (nom: string) => join(sortie, simplifier(nom).replace(/_/g, '-') || 'serveur');
  for (const s of choisis) if (!dossierLibre(dossierDe(s.nom), MARQUE_SERVEUR)) return 1;
  if (service === undefined && !dossierLibre(join(sortie, 'entree'), MARQUE_SERVEUR)) return 1;
  for (const s of choisis) {
    // Un dossier neuf signe en hybride ; un dossier produit avant le post-quantique passe en transition datée.
    const marque = join(dossierDe(s.nom), MARQUE_SERVEUR);
    const politiqueParDefaut = politiqueDuDossier(existsSync(marque) ? readFileSync(marque, 'utf8') : undefined);
    if (politiqueParDefaut.politique === 'transition') console.error(`Service « ${s.nom} » : produit avant les signatures hybrides, il passe en transition jusqu'au ${politiqueParDefaut.jusqua} (voir LISEZMOI.md : donner à chaque service ses deux clés).`);
    const moteurs = moteursPourLeServeur(s, chemin);
    if (moteurs === null) return 1;
    const fichiers = genererProjetServeur(s, { nom: s.nom, source: basename(chemin), chemins: cheminsDesPages(application), textesSources, politiqueParDefaut, ...moteurs.fichiers });
    if (!joindreDonneesDuServeur(s, chemin, fichiers)) return 1;
    ecrire(dossierDe(s.nom), fichiers);
    poserOrTools(moteurs.paquetOrTools, dossierDe(s.nom));
    console.error(`Service « ${s.nom} » écrit dans « ${dossierDe(s.nom)} » (${fichiers.size} fichiers).`);
  }
  if (service === undefined) {
    const entree = fichiersEntree(serveurs);
    entree.set(MARQUE_SERVEUR, 'Produit par Humalis.\n');
    ecrire(join(sortie, 'entree'), entree);
    ecrire(sortie, new Map([['LISEZMOI.md', lisezmoiServices(serveurs, sortie)]]));
    console.error(`Relais « entree » écrit dans « ${join(sortie, 'entree')} ».`);
    console.error(`Pour les lancer : voir ${join(sortie, 'LISEZMOI.md')} (une clé des jetons, un secret partagé, l'adresse de chaque service).`);
  }
  return 0;
}

/** Le LISEZMOI d'un projet en services : ce qu'il faut régler, dans l'ordre. */
function lisezmoiServices(serveurs: Application['serveurs'], sortie: string): string {
  const comptes = serveurs[0].projet!.comptes;
  const dossier = (nom: string) => simplifier(nom).replace(/_/g, '-') || 'serveur';
  const port = (i: number) => 3001 + i;
  return `# Les services du projet

Produit par Humalis : ${serveurs.length} services (${serveurs.map((s) => `« ${s.nom} »`).join(', ')}), chacun dans son dossier, et le
relais « entree », une seule adresse publique devant eux. « ${comptes} » garde les comptes ; les autres reconnaissent ses jetons.

## 1. Les secrets, une fois pour tout le projet

\`\`\`sh
cd ${dossier(comptes)} && npm install && npm run cles    # la clé des jetons : privée (ce service), publique (les autres)
\`\`\`

Puis, dans chaque service, \`npm install && npm run cle-service\` : ses deux clés, ES256 et ML-DSA-65 (post-quantique),
avec lesquelles il signe ses appels et ses messages (les deux signatures sont exigées). Ses clés privées
(\`HUMALIS_SERVICE_CLE_PRIVEE\`) restent dans son .env ; ses clés publiques vont dans le .env de chacun des autres
(\`HUMALIS_SERVICE_<NOM>_CLE\`). Aucun secret n'est partagé : un service ne peut pas signer au nom d'un autre. Node 24.8 au moins.

Changer une clé sans coupure : chez les autres services, les nouvelles clés publiques se mettent devant les anciennes
(séparées par des virgules) ; puis le service prend ses nouvelles clés privées ; puis les anciennes se retirent. Une clé
qui a fui : son identifiant (affiché par \`npm run cle-service\`) dans \`HUMALIS_SECURITE_CLES_REVOQUEES\`, dans chaque
service. Un projet produit avant les signatures hybrides passe de lui-même en transition à la compilation suivante
(jusqu'à une date écrite dans \`.humalis-projet\`) : donne à chaque service ses deux clés, puis
\`HUMALIS_SECURITE_POLITIQUE=hybride\` (voir le guide, « Changer de clé »).

## 2. Chaque service

Dans chaque dossier : \`cp .env.exemple .env\`, puis la base (\`DATABASE_URL\` ou \`HUMALIS_BASE\`), sa clé privée et la clé
publique des autres services, la clé des jetons, les adresses des services qu'il joint, et \`HUMALIS_RELAIS=1\` derrière le relais ; chaque service n'écoute que le relais (\`HUMALIS_ECOUTE=127.0.0.1\`, ou un réseau privé).

| Service | Dossier | Port proposé |
| --- | --- | --- |
${serveurs.map((s, i) => `| ${s.nom} | \`${dossier(s.nom)}/\` | ${port(i)} |`).join('\n')}

\`\`\`sh
${serveurs.map((s, i) => `cd ${dossier(s.nom)} && npm install && npm test && npm run build && PORT=${port(i)} npm start`).join('\n')}
\`\`\`

Chaque service a sa base, ses sauvegardes, son \`/sante\` et son arrêt propre ; il se déploie et se met à jour seul :
\`humalis compile … --cible serveur --sortie ${sortie} --service <nom>\`.

## 3. Le relais « entree »

\`\`\`sh
cd entree && cp .env.exemple .env && npm start     # http://localhost:8080
\`\`\`

Les pages, le web (\`VITE_HUMALIS_SERVEUR\`) et les applications (\`--serveur\`) parlent à cette seule adresse.

## Ce qu'il faut savoir

- Une action reste « tout ou rien » dans son service. Si elle a déjà fait une action chez un autre service puis refuse,
  ce qui a été fait là-bas reste fait : pour changer un autre service, préfère « signaler », qui ne part que si tout a réussi.
- Un message est livré au moins une fois, et traité une seule fois ; l'ordre de deux messages n'est pas garanti.
- Une déconnexion ou un compte fermé est annoncé aux autres services dès qu'il arrive ; un changement de rôle compte
  ailleurs au prochain jeton (quinze minutes au plus).
`;
}

/** La dernière version publiée d'un paquet, lue par npm ; undefined sans réponse. */
function derniereVersion(nom: string): string | undefined {
  try {
    return execFileSync('npm', ['view', nom, 'version'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 30000 }).trim() || undefined;
  } catch {
    return undefined;
  }
}

function packs(arguments_: string[]): number {
  const dossier = option(arguments_, 'verifier');
  if (arguments_.includes('--verifier')) {
    if (!dossier) {
      console.error(AIDE);
      return 2;
    }
    const paquet = lire(join(dossier, 'package.json'));
    if (paquet === undefined) return 2;
    let retards: ReturnType<typeof verifierProjet>;
    try {
      retards = verifierProjet(paquet);
    } catch (erreur) {
      if (!(erreur instanceof ErreurPackageJson)) throw erreur;
      console.error(`Erreur, ${join(dossier, 'package.json')} : ${erreur.message}`);
      return 1;
    }
    for (const r of retards) console.error(`Avertissement : ${r.message}`);
    if (retards.length === 0) console.error(`Les packs Astratra de « ${dossier} » sont à la version de ce Humalis.`);
    console.error(`Pour les failles connues des autres dépendances : cd ${dossier} && npm audit`);
    return retards.length > 0 ? 1 : 0;
  }

  for (const ligne of etatDesPacks(derniereVersion)) {
    const derniere = ligne.derniere === undefined || ligne.derniere === ligne.epinglee ? '' : ` → ${ligne.derniere}`;
    console.log(`${ligne.nom} (${ligne.cible}) : ${ligne.epinglee}${derniere} — ${ligne.conseil}`);
  }
  return 0;
}


function principal(tous: string[]): number | Promise<number> {
  // « --json » (verifier et compile) : la sortie standard ne porte que le rapport ; le code de sortie ne change pas.
  if ((tous[0] === 'verifier' || tous[0] === 'compile') && tous.includes('--json')) {
    const sans = tous.filter((a) => a !== '--json');
    diagnosticsJson = [];
    const ecrire = (code: number): number => {
      console.log(JSON.stringify(rapportJson(diagnosticsJson ?? [], basename(sans[1] ?? '')), null, 2));
      diagnosticsJson = undefined;
      return code;
    };
    const resultat = principal(sans);
    return resultat instanceof Promise ? resultat.then(ecrire) : ecrire(resultat);
  }
  const arguments_ = tous;
  const [commande, chemin] = arguments_;

  if (commande === 'nouveau') {
    if (!chemin || arguments_.length !== 2) { console.error(AIDE); return 2; }
    try {
      const dossier = creerProjet(process.cwd(), chemin);
      console.log(`Projet créé dans « ${dossier} ».\ncd ${chemin}\nhumalis developper\nhumalis tester`);
      return 0;
    } catch (erreur) { console.error((erreur as Error).message); return 1; }
  }
  // « humalis essayer » : la ligne de commande interactive.
  if (commande === 'essayer') {
    if (arguments_.length !== 1) { console.error(AIDE); return 2; }
    return import('./outils/essayer.js').then(({ essayer }) => essayer());
  }
  // « humalis paquet nouveau dates-fr » : un paquet Humalis dans paquets/, prêt à « utiliser paquet ».
  if (commande === 'paquet') {
    if (chemin !== 'nouveau' || arguments_.length !== 3) { console.error(AIDE); return 2; }
    try {
      const dossier = creerPaquet(process.cwd(), arguments_[2]!);
      console.log(`Paquet créé dans « ${dossier} ».\nDans un projet : utiliser paquet "${arguments_[2]}"`);
      return 0;
    } catch (erreur) { console.error((erreur as Error).message); return 1; }
  }
  if (commande === 'formater') {
    if (!chemin || !chemin.endsWith('.humalis') || arguments_.length > 3 || (arguments_.length === 3 && arguments_[2] !== '--verifier')) { console.error(AIDE); return 2; }
    try {
      if (lstatSync(chemin).isSymbolicLink()) { console.error(`Erreur : « ${chemin} » est un lien symbolique.`); return 1; }
    } catch { /* la lecture ci-dessous dira si le fichier manque */ }
    const source = lire(chemin);
    if (source === undefined) return 1;
    try {
      const resultat = formaterSource(source);
      if (resultat === source) { console.log('Déjà bien formaté.'); return 0; }
      if (arguments_[2] === '--verifier') { console.error('Formatage nécessaire.'); return 1; }
      if (lstatSync(chemin).isSymbolicLink()) { console.error(`Erreur : « ${chemin} » est un lien symbolique.`); return 1; }
      const temporaire = `${chemin}.humalis-temp-${process.pid}`;
      writeFileSync(temporaire, resultat, { flag: 'wx' });
      renameSync(temporaire, chemin);
      console.log('Fichier formaté.');
      return 0;
    } catch (erreur) { console.error(`Erreur, ${chemin} : ${(erreur as Error).message}`); return 1; }
  }

  // « humalis documenter » : les fonctions et les types (hors « interne »), leurs contrats, commentaires et essais.
  if (commande === 'documenter') {
    if (!chemin || chemin.startsWith('--')) { console.error(AIDE); return 2; }
    const fichier = existsSync(chemin) && statSync(chemin).isDirectory() ? join(chemin, 'paquet.humalis') : chemin;
    if (!fichier.endsWith('.humalis')) { console.error(`« ${chemin} » n'est ni un fichier .humalis ni le dossier d'un paquet (avec son paquet.humalis).`); return 2; }
    const source = lire(fichier);
    if (source === undefined) return 1;
    const json = arguments_.includes('--json');
    const sortieDoc = option(arguments_, 'sortie');
    return import('./outils/documenter.js').then(({ documenter, enMarkdown }) => {
      let doc;
      try {
        doc = documenter(source, basename(fichier));
      } catch (erreur) {
        console.error(`Erreur, ${fichier} : ${(erreur as Error).message}`);
        return 1;
      }
      const texte = json ? JSON.stringify(doc, null, 2) + '\n' : enMarkdown(doc);
      if (sortieDoc === undefined) {
        process.stdout.write(texte);
        return 0;
      }
      mkdirSync(sortieDoc, { recursive: true });
      const cible = join(sortieDoc, `${doc.titre.replace(/[^a-zA-Z0-9._-]+/g, '-')}.${json ? 'json' : 'md'}`);
      writeFileSync(cible, texte);
      console.error(`Documentation écrite dans « ${cible} » (${doc.fonctions.length} fonction${doc.fonctions.length > 1 ? 's' : ''}, ${doc.types.length} type${doc.types.length > 1 ? 's' : ''}).`);
      return 0;
    });
  }

  // « humalis signer » : la signature d'un micrologiciel pour « mettre a jour depuis … signee par … ».
  if (commande === 'signer') return signer(arguments_.slice(1));
  if (commande === 'compile') return compile(arguments_.slice(1));
  if (commande === 'filmer') return filmerCommande(arguments_.slice(1));
  if (commande === 'importer-blender') return importerBlenderCommande(arguments_.slice(1));
  if (commande === 'paquet-magasin') return paquetMagasin(arguments_.slice(1));
  if (commande === 'verifier-magasin') return verifierMagasin(arguments_.slice(1));
  if (commande === 'peser') return peserCommande(arguments_.slice(1));
  if (commande === 'packs') return packs(arguments_.slice(1));

  if (commande !== 'verifier' || !chemin) {
    console.error(AIDE);
    return 2;
  }

  // « --cible apple » : la vérification va jusqu'à ce que cette cible refuserait.
  const cibleVerifiee = option(arguments_, 'cible');
  if (cibleVerifiee !== undefined || arguments_.includes('--cible')) return verifierPourUneCible(chemin, cibleVerifiee ?? '', arguments_);

  const source = lire(chemin);
  if (source === undefined) return 2;

  const resultat = compilerLeFichier(chemin, source);
  const { application } = resultat;
  const diagnostics = appliquerExigence(resultat.diagnostics, arguments_.includes('--exigeant'));
  afficherDiagnostics(diagnostics);
  const resume = resumerQualite(diagnostics);
  if (resume) console.error(resume);

  if (!application || diagnostics.some((d) => d.gravite === 'erreur')) {
    const nombre = diagnostics.filter((d) => d.gravite === 'erreur').length;
    console.error(`\n${nombre} erreur${nombre > 1 ? 's' : ''} : le programme n'est pas compilé.`);
    return 1;
  }

  console.error(diagnostics.length === 0 ? 'Aucune erreur.' : 'Aucune erreur (voir les avertissements).');
  if (arguments_.includes('--ri')) console.log(JSON.stringify(application, null, 2));
  return 0;
}

const argumentsCli = process.argv.slice(2);
const reponse = reponseSimple(argumentsCli, AIDE);
// Le nom du fichier est cité dans le code et les réglages produits : il tient sur une ligne, comme tout nom.
const fichierSurPlusieursLignes = argumentsCli.find((argument) => argument.endsWith('.humalis') && /[\x00-\x08\x0a-\x1f\x7f\u0085\u2028\u2029]/.test(argument));
if (reponse !== undefined) {
  console.log(reponse);
} else if (fichierSurPlusieursLignes !== undefined) {
  console.error(`Le nom du fichier ${JSON.stringify(fichierSurPlusieursLignes)} contient un saut de ligne ou un caractère invisible : renommez-le sur une seule ligne.`);
  process.exitCode = 2;
} else if (argumentsCli[0] === 'tester') {
  const optionsTester = argumentsCli.slice(1);
  const ciblesTester = optionsTester.filter((argument) => argument !== '--detail');
  if (ciblesTester.length > 1 || optionsTester.filter((argument) => argument === '--detail').length > 1 || ciblesTester.some((argument) => argument.startsWith('--'))) { console.error(AIDE); process.exitCode = 2; }
  else { try { process.exitCode = await testerProjet(ciblesTester[0] ?? process.cwd(), optionsTester.includes('--detail')); }
    catch (erreur) { console.error((erreur as Error).message); process.exitCode = 1; } }
} else if (argumentsCli[0] === 'developper') {
  const autres = argumentsCli.slice(1);
  const valeurPort = option(autres, 'port');
  const fichiers = autres.filter((argument) => !argument.startsWith('--') && argument !== valeurPort);
  const port = valeurPort === undefined ? 5173 : Number(valeurPort);
  if (fichiers.length > 1 || !Number.isInteger(port) || port < 1 || port > 65534 || autres.some((argument) => argument.startsWith('--') && argument !== '--port')) {
    console.error(AIDE);
    process.exitCode = 2;
  } else {
    try { process.exitCode = await developper(fichiers[0] ?? trouverPrincipal(process.cwd()), port); }
    catch (erreur) { console.error((erreur as Error).message); process.exitCode = 1; }
  }
} else if (argumentsCli[0] === 'profiler') {
  // « humalis profiler programme.humalis -- arguments » : garde le comportement exact pour les programmes.
  // « humalis profiler jeu.humalis --cible web --duree 15 » : profile un jeu dans Chromium sans tête.
  const separation = argumentsCli.indexOf('--');
  const avant = separation < 0 ? argumentsCli.slice(1) : argumentsCli.slice(1, separation);
  const cibleProfil = option(avant, 'cible');
  const dureeTexte = option(avant, 'duree');
  const fichiersProfil = avant.filter((a, i) => !a.startsWith('--') && avant[i - 1] !== '--cible' && avant[i - 1] !== '--duree');
  const optionsInconnues = avant.some((a) => a.startsWith('--') && a !== '--cible' && a !== '--duree');
  if (!optionsInconnues && cibleProfil === undefined && dureeTexte === undefined && fichiersProfil.length === 1 && estUnProgramme(fichiersProfil[0])) {
    process.exitCode = await profilerLeProgramme(fichiersProfil[0]!, separation < 0 ? [] : argumentsCli.slice(separation + 1));
  } else if (!optionsInconnues && fichiersProfil.length === 1 && fichiersProfil[0]!.endsWith('.humalis') && existsSync(fichiersProfil[0]!) && !estUnProgramme(fichiersProfil[0])) {
    const cibleChoisie = cibleProfil ?? 'web';
    const duree = dureeTexte === undefined ? 15 : Number(dureeTexte);
    if (cibleChoisie !== 'web') {
      console.error(`« humalis profiler » pour un jeu tourne avec --cible web (reçu : ${cibleChoisie}).`);
      process.exitCode = 2;
    } else if (!Number.isFinite(duree) || duree <= 0 || duree > 600) {
      console.error(`La durée de « humalis profiler » est un nombre de secondes entre 0 et 600 (ex. --duree 15).`);
      process.exitCode = 2;
    } else {
      const { profilerJeuWeb } = await import('./outils/profiler-jeu.js');
      const { code, rapport } = await profilerJeuWeb(fichiersProfil[0]!, { duree, dire: (m) => console.error(m) });
      console.error(`\n${rapport}`);
      process.exitCode = code;
    }
  } else {
    console.error(fichiersProfil.length === 1 && fichiersProfil[0]!.endsWith('.humalis') && existsSync(fichiersProfil[0]!) ? `« humalis profiler » mesure un programme ou un jeu : ${fichiersProfil[0]} n'a pas de bloc « programme : » et les options passées sont invalides.` : AIDE);
    process.exitCode = 2;
  }
} else if (argumentsCli[0] === 'lancer' && argumentsCli.includes('--monde')) {
  // « --monde salle.humalis » : les programmes dans un monde simulé par MuJoCo.
  process.exitCode = await lancerDansLeMonde(argumentsCli.slice(1));
} else if (argumentsCli[0] === 'lancer' && estUnMicrologiciel(argumentsCli[1])) {
  // « micrologiciel pour … » : sur la carte simulée, avec son scénario.
  process.exitCode = lancerMicrologiciel(argumentsCli[1]!, option(argumentsCli.slice(2), 'scenario'));
} else if (argumentsCli[0] === 'lancer' && estUnProgramme(argumentsCli[1])) {
  // « programme : » sans page : le programme tourne tout de suite, avec ce qui suit « -- » pour arguments.
  const separation = argumentsCli.indexOf('--');
  process.exitCode = lancerProgramme(argumentsCli[1], separation < 0 ? [] : argumentsCli.slice(separation + 1));
} else if (argumentsCli[0] === 'lancer') {
  const autres = argumentsCli.slice(1);
  const valeurPort = option(autres, 'port');
  const fichiers = autres.filter((argument) => !argument.startsWith('--') && argument !== valeurPort);
  const port = valeurPort === undefined ? 5173 : Number(valeurPort);
  if (fichiers.length > 1 || !Number.isInteger(port) || port < 0 || port > 65515 || autres.some((argument) => argument.startsWith('--') && argument !== '--port' && argument !== '--ouvrir' && argument !== '--mesurer')) {
    console.error(AIDE);
    process.exitCode = 2;
  } else {
    try { process.exitCode = await lancer(fichiers[0] ?? trouverPrincipal(process.cwd()), { port, ouvrir: autres.includes('--ouvrir'), mesurer: autres.includes('--mesurer'), dire: (m) => console.error(m) }); }
    catch (erreur) { console.error((erreur as Error).message); process.exitCode = 1; }
  }
} else if (argumentsCli[0] === 'editer') {
  // L'éditeur de scène des jeux (6C) : la machine de « lancer », plus les adresses /__editeur.
  const autres = argumentsCli.slice(1);
  const valeurPort = option(autres, 'port');
  const fichiers = autres.filter((argument) => !argument.startsWith('--') && argument !== valeurPort);
  const port = valeurPort === undefined ? 5174 : Number(valeurPort);
  if (fichiers.length > 1 || !Number.isInteger(port) || port < 0 || port > 65515 || autres.some((argument) => argument.startsWith('--') && argument !== '--port' && argument !== '--sans-ouvrir')) {
    console.error(AIDE);
    process.exitCode = 2;
  } else {
    try {
      const { editer } = await import('./editeur-scene/serveur.js');
      process.exitCode = await editer(fichiers[0] ?? trouverPrincipal(process.cwd()), { port, ouvrir: !autres.includes('--sans-ouvrir'), dire: (m) => console.error(m) });
    } catch (erreur) { console.error((erreur as Error).message); process.exitCode = 1; }
  }
} else if (argumentsCli[0] === 'editeur') {
  // Les clients LSP ajoutent parfois « --clientProcessId=1234 » : accepté, sans effet.
  const autres = argumentsCli.slice(1).filter((argument) => !/^--clientProcessId(=\d+)?$/.test(argument));
  if (autres.length !== 1 || autres[0] !== '--stdio') {
    console.error(AIDE);
    process.exitCode = 2;
  } else {
    // Le serveur, construit avec le paquet (scripts/construire-editeur.mjs), prend la main sur l'entrée standard.
    const serveur = './editeur/serveur.js';
    await import(serveur);
  }
} else {
  try {
    process.exitCode = await principal(argumentsCli);
  } catch (erreur) {
    if (!(erreur instanceof RefusDEcrire)) throw erreur;
    console.error(erreur.message);
    process.exitCode = 1;
  }
}
