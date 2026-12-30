import { avecPageDePortail } from '../commun/page-de-portail.js';
import { enCommentaire } from '../commun/commentaire.js';
import { VERROUILLAGE_SWIFT } from './verrouillage.js';
import { VOILE_SWIFT } from './voile.js';
import { DROITS_MISES_A_JOUR, MISES_A_JOUR_SWIFT, PAQUET_SPARKLE, reglagesMisesAJour } from './mises-a-jour.js';
import { misesAJourNatives } from '../commun/mises-a-jour.js';
import { avecTon } from '../commun/ton.js';
import { accesDesComposants } from '../commun/acces-natifs.js';
import { entreesDuMenu as pagesEntrees } from '../commun/entrees.js';
import { aUneConnexion, partagesDeLaPersonne, partagesDuServeur, secretsDesPages } from '../commun/partages-serveur.js';
import { composantsAncres, porteursAncres } from './ancres.js';
import { enBoitesDuSite } from '../commun/tableaux-dessines.js';
import { IMPRESSION_SWIFT, imprimeUnePage, refusDImprimer } from '../commun/impression-native.js';
import { TABLEAU_DESSINE_SWIFT } from '../commun/tableau-de-donnees-dessine.js';
import { avecRiens, origineParametre, originePartage, Riens } from './riens.js';
import { CODE_DESSINE_APPLE, MISE_EN_FORME_APPLE } from './mise-en-forme.js';
import { experiencesParlentAuReseau, experiencesSwift } from '../commun/experiences-natif.js';
import { NOM_TELECHARGEMENT_SWIFT, TELECHARGEMENT_BORNE_SWIFT } from './telechargement.js';
import { parametresNoyau } from '../commun/calcul-natif.js';
import { emploieLaRefraction, emploieLesMatieresFines } from '../commun/rendu-r4.js';
import { utiliseFourier, utiliseMatrices, utilisePersistance, utiliseVision, utiliseXml } from '../../ri/actions.js';
import { avecRefusDits } from '../../ri/refus.js';
import { modelesVisionDeclares } from '../commun/modeles-vision.js';
import { annoncer, sansAnnoncer } from '../direct.js';
import { partDesWidgets } from './part-des-widgets.js';
import { PAQUET_VISION_APPLE, paquetVisionApple, visionSwift } from './vision.js';
import { OPTIM_SWIFT, PAQUET_OPTIM_APPLE, paquetOptimApple } from './optim.js';
import { PAQUET_SYMBOLIQUE_APPLE, SYMBOLIQUE_SWIFT, paquetSymboliqueApple } from './symbolique.js';
import { utiliseHighs } from '../../ri/optim.js';
import { utiliseSymbolique } from '../../ri/symbolique.js';
import { verifierOptimPourLaCible } from '../optim-refus.js';
import { licencesTiercesHighs } from '../commun/optim-natif.js';
import { licencesTiercesSymboliquePur } from '../commun/symbolique-licences.js';
import { MATRICES_SWIFT } from './matrices.js';
import { FOURIER_SWIFT } from './fourier.js';
import { PERSISTANCE_SWIFT } from './persistance.js';
import { XML_SWIFT } from './xml.js';
import { TABLEAUX_SWIFT, TABLEAUX_PAGE_SWIFT } from './tableaux.js';
/**
 * La cible Apple : un programme Humalis devient un projet Xcode en SwiftUI,
 * une seule application native pour iPhone, iPad et Mac, sans navigateur
 * embarqué. Comme la cible web écrit du JavaScript lisible, celle-ci écrit du Swift lisible.
 */
import { PAQUET_JOLT, PHYSIQUE_SWIFT, paquetJolt } from './physique.js';
import { PAQUET_SON, paquetSon, son3dSwift } from './son3d.js';
import { emploieLeSon3d, lisezmoiSon3d } from '../commun/son-natif.js';
import { emploieDesTexturesKtx2, TEXTURES_CPP, TEXTURES_H, VERSION_BASIS } from '../commun/textures-natif.js';
import { VERSION_IOS, VERSION_MACOS } from './xcode.js';
import { avertissementsLiensVersUnFichier } from '../commun/liens-fichiers.js';
import { scriptPublier, reglagesExport } from './publier.js';
import { champsLibres, nomsDeLaSource } from '../commun/noms-de-champs.js';
import { camel as camelJson } from '../web/noms.js';
import { limitesSwift } from '../commun/limites-natives.js';
import { limitesDesRoutes } from '../serveur/bornes.js';
import { NOTES_SWIFT } from '../commun/noter.js';
import { JOURNAL_SWIFT } from '../commun/journal.js';
import { avecReunion, PAQUET_LIVEKIT, REUNION_SWIFT } from './temps-reel.js';
import type { TypeValeur } from '../../ri/types.js';
import type { Diagnostic } from '../../analyse/erreurs.js';
import { simplifier } from '../../analyse/elements.js';
import { actionsQuiLevent, finitToujours, sousActions } from '../../ri/actions.js';
import { suiteSansEffetVisible } from '../../ri/suites.js';
import { cheminPropre, nomDeLaCopie, type InfoMedia } from '../../ri/medias.js';
import type { Action, Application, Ecran, Etat, NoeudVue, ThemeRI } from '../../ri/types.js';
import { contenuBinaire } from '../binaire.js';
import { sansConstantes, VARIANTES_SWIFT } from './styles-par-numero.js';
import { fichierDesStyles, FICHIER_DES_STYLES, parNumero, SEUIL_DES_STYLES } from '../commun/styles-par-numero.js';
import { partagerLesVariantes } from '../commun/variantes-partagees.js';
import { encoderPngRgba } from '../../image/png.js';
import { carre, logoUtilisable } from '../godot/icones.js';
import { Ecrivain } from '../web/ecrivain.js';
import { cheminsDesPages, donneesDesPages } from '../web/projet.js';
import { COULEURS_CSS } from '../web/styles.js';
import { EcrivainActions, modifies, type HotePage, enValeurSwift } from './actions.js';
import { FORMATS_SWIFT, INTERFACE_SWIFT, VALEURS_SWIFT } from './bibliotheque.js';
import { cartesSwift } from './jeux.js';
import { dessins3dSwift } from './jeux3d.js';
import { fichiersElements } from './elements.js';
import { emploieLesMesures, filtrerMesures } from '../commun/mesures-scene.js';
import { besoinsCaptures } from './captures.js';
import { sansEspaceFine } from '../../ri/typographie.js';
import { sansCalculsFragiles } from '../../ri/calculs-de-bloc.js';
import { emploieLesSuites } from '../commun/suites-recues.js';
import { SUITES_SWIFT } from './suites.js';
import { SALONS_SWIFT } from './salons.js';
import { avecSonsSuivisSwift, sansReprendreLeMicro, SONS_SWIFT, VOIX_SWIFT } from './voix.js';
import { suitLesFils, suitLesSons } from '../commun/voix-web.js';
import { couleursDesActions } from '../commun/actions-de-ligne.js';
import { nomIcone } from './icones.js';
import { bibliothequeEnLangues, chaineSwift, cleJson, nomApplication, nomComposant, nomPage, nomRoute, nomSwift } from './noms.js';
import { GenerateurPage, type ContexteApple } from './page.js';
import { CssApple } from './css.js';
import { baseDuSite, fichiersDuCss, rapportDuDessin } from '../commun/base-du-dessin.js';
import { CssExact } from '../commun/css-exact.js';
import { styleOuverture } from '../commun/style-ouverture.js';
import { separerOngletsLus } from '../commun/onglets-lus.js';
import { valeursLuesDehors } from '../commun/valeurs-dehors.js';
import { BARRE_ONGLETS_SWIFT, ICONES_ONGLETS_SWIFT, ongletsCompactsSwift, type OngletApple } from './barre-onglets.js';
import { contenuDeLAppel } from '../commun/composants-dessines.js';
import { dessinSwift, tablesDessin } from './dessin.js';
import { touches } from './styles.js';
import { langueDuStyle, stylesSwiftDu } from '../commun/styles-natifs.js';
import { FILTRE_MAX, LIEN_DE_NOTIFICATION_SWIFT, pagesDeConnexion, routeDeLAdresseSwift } from '../commun/lien-de-notification.js';
import { AGENTS_SERVEUR_SWIFT, AGENTS_SWIFT, CONNEXIONS_SWIFT, ENVOIS_SWIFT, LANGUES_SWIFT, lecteurMediaSourceSwift, MEMOIRE_SWIFT, MESSAGES_SWIFT, MINUTERIES_SWIFT, NOTIFICATIONS_SWIFT, serveurSwift, SYSTEME_SWIFT } from './systeme.js';
import { VIBRATION_SWIFT } from './vibration.js';
import { avecNomsDesSources, envoisSourcesSwift, lecturesSwiftAvecEnvois, serveurSwiftAvecEnvois } from './envois-sources.js';
import { phrasesHorsLigne } from '../../ri/hors-ligne.js';
import { envoisSwiftAvecEtat, etatServeurSwift, lecturesSwiftAvecEtat, serveurSwiftAvecEtat } from './etat-serveur.js';
import { lecturesFraichesSwift, relectureSwift, relitLaPage } from '../commun/relecture.js';
import { LECTURES_GARDEES_SWIFT, reperesDesPreparations, serveurSwiftAvecLectures } from './lectures-gardees.js';
import { emploieRendSource, emploieSonValeur } from '../commun/medias-sources.js';
import { Types, Valeurs, plusPrecis, type Portee } from './valeurs.js';
import { genererFormesApple, aDesFormes, type FormesProduites } from './formes.js';
import { captureClient } from '../capture-erreurs.js';
import { captureErreursSwift } from './capture-erreurs.js';
import { avecClesAcces, avecCompteSecurise, avecDonneesLocales, COMPTE_SECURISE_SWIFT, domaineDesCles, DONNEES_LOCALES_SWIFT, identifierFichesLocales, lisezmoiDonneesComptes, localesDuProgramme } from './donnees-comptes.js';
import { confidentialite, type DonneeRecueillie, assets, associationSite, infoSupplementaire, type PaquetSwift, droits, projetXcode, schemaXcode } from './xcode.js';
import { ondeMicroSwift } from '../commun/onde-micro-natif.js';
import { dicteeSwift, usageDeLaDictee } from './dictee.js';
import { PAQUET_WHISPER_APPLE, USAGE_RECONNAISSANCE, paquetWhisperApple, paroleSwift, utiliseParoleApple } from './parole.js';
import { avertissementModeleNatif, emploiDeLaParole, modeleDeTranscription } from '../commun/parole.js';
import { EMPREINTE_WHISPER_APPLE, PUBLICATION_WHISPER_APPLE } from '../commun/whisper-natif.js';
import { iaAppareilSwift, PAQUET_LLAMA_APPLE, PAQUET_ONNX_APPLE, paquetLlamaApple, paquetOnnxApple, utiliseIaAppareilApple } from './ia-appareil.js';
import { agentsAppareilSwift, conversationsIaSwift, utiliseAgentsAppareilApple } from './agents-appareil.js';
import { emploieModeleGguf, emploieModeleOnnx } from '../commun/ia-natif.js';
import type { TableModelesIa } from '../commun/ia-appareil.js';

export const MARQUE_APPLE = '.humalis-projet';

export interface OptionsApple {
  /** Le nom du projet, tiré du fichier Humalis (« boutique »). */
  nom: string;
  /** Les fichiers de données lus par les pages (« lire tableau "ventes.csv" »), joints à l'application. */
  donneesTableaux?: ReadonlyMap<string, Buffer>;
  source: string;
  /** L'adresse du serveur que l'application appelle. */
  serveur?: string;
  /** Option « --mesurer » : active le bandeau et les compteurs sur toutes les scènes. */
  mesurer?: boolean;
  /** L'identifiant du paquet (« dev.exemple.boutique »). */
  identifiant?: string;
  /** L'équipe Apple Developer, pour signer. */
  equipe?: string;
  /** La clé publique des mises à jour (« mises-a-jour.pub », à côté du fichier principal). */
  cleMisesAJour?: string;
  /** Le contenu des fichiers CSS du projet. */
  fichiersStyle?: Map<string, string>;
  medias?: Map<string, InfoMedia>;
  images?: Map<string, string>;
  /** « logo … sur macos » : les fichiers du document d'Icon Composer, en base 64. */
  iconeMac?: Map<string, string>;
  /** Pour chaque composant Swift (« sur apple "Carte.swift" ») : son fichier. */
  natifs?: Map<string, { nom: string; contenu: string }>;
  /** Les fichiers de police du thème, en base 64. */
  polices?: Map<string, string>;
  /** Un test XCUITest, ajouté au projet pour l'essai de bout en bout. */
  essaisUi?: string;
  /** Les sources de Jolt (la physique), recopiées dans le paquet JoltHumalis ; lues par la commande. */
  jolt?: ReadonlyMap<string, string>;
  /** Les sources du transcodeur Basis Universal (textures .ktx2), recopiées dans TexturesHumalis. */
  basis?: ReadonlyMap<string, string>;
  /** Les sources de miniaudio (le son 3d), recopiées dans SonHumalis ; lues par la commande. */
  miniaudio?: ReadonlyMap<string, string>;
  /**
   * Pour l'essai au point près (scripts/essai-apple-dessin.mjs) : chaque élément d'une page dessinée
   * écrit sa place quand l'application est lancée avec HUMALIS_ESSAI_CADRES=1.
   */
  cadres?: boolean;
  /** Réglages des modèles IA sur l'appareil (humalis.modeles.json). */
  modelesIa?: TableModelesIa;
  /** Les modèles ONNX de « objets dans … », vérifiés, par leur nom dans l'application (voir commun/modeles-vision.ts). */
  modelesVision?: ReadonlyMap<string, Buffer>;
  /** Vrai si le XCFramework llama.cpp b10400 est copié localement dans LlamaHumalis/llama.xcframework par la CLI. */
  llamaApple?: boolean;
  /** Vrai si le XCFramework de whisper.cpp est recopié dans WhisperHumalis/whisper.xcframework par la commande. */
  whisperApple?: boolean;
  /** Vrai si OpenCV 5.1.0 est recopié dans VisionHumalis/opencv2.xcframework par la commande. */
  visionApple?: boolean;
  /** Vrai si le XCFramework ONNX Runtime 1.32.0 est copié localement dans OnnxHumalis/onnxruntime.xcframework par la CLI. */
  onnxApple?: boolean;
  /** Vrai si Highs.xcframework (HiGHS 1.16.1 MIT) est copié localement dans OptimHumalis/Highs.xcframework par la CLI. */
  optimApple?: boolean;
  /** Vrai si HumalisSymbolique.xcframework (SymEngine 0.15.0 boostmp) est copié localement par la CLI. */
  symboliqueApple?: boolean;
}

/** Les données des pages : celles des serveurs et des sources. */
function donneesDe(a: Application) {
  return [
    ...a.serveurs.flatMap((s) => donneesDesPages(s).map((d) => ({ ...d, source: s.nom }))),
    ...a.sources.flatMap((s) => s.donnees.map((d) => ({ ...d, source: s.nom }))),
  ];
}

/** Ce qui n'a pas d'équivalent ici : rien n'est écrit, ou la différence est dite. */
function verifier(application: Application): Diagnostic[] {
  const d: Diagnostic[] = [];
  // OR-Tools est refusé sur Apple (HUM-4093) : HiGHS local est autorisé en O6.
  d.push(...verifierOptimPourLaCible(application, 'apple'));
  // « lien … vers "/images/logo.svg" » : sans l'adresse du site, le fichier s'ouvre sur le serveur.
  d.push(...avertissementsLiensVersUnFichier(application, 'Apple'));
  d.push(...refusDImprimer(application, 'Apple'));
  const avertir = (ligne: number, message: string) => d.push({ gravite: 'avertissement', ligne, message });
  const refuser = (ligne: number, message: string) => d.push({ gravite: 'erreur', ligne, message });

  // Seul ce que l'appli affiche compte : un module écrit dans « sur site : » n'est pas refusé ici.
  const utilises = new Set<string>();
  const parcourir = (v: unknown): void => {
    if (Array.isArray(v)) v.forEach(parcourir);
    else if (v && typeof v === 'object') {
      const o = v as Record<string, unknown>;
      if (o.type === 'composant' && typeof o.nom === 'string') utilises.add(o.nom);
      Object.values(o).forEach(parcourir);
    }
  };
  parcourir([application.ecrans, application.disposition]);
  for (const c of application.composantsExternes) {
    if (!utilises.has(c.nom) && c.apple === undefined) continue;
    if (c.apple === undefined) refuser(c.ligne, `${c.module ? `« utiliser module » (${c.nom}) charge une bibliothèque JavaScript, et` : `le composant « ${c.nom} »`} n'a pas de vue Swift pour la cible Apple : ajoutez « sur apple "./natif/${c.nom}.swift" » à sa ligne « utiliser ${c.module ? 'module' : 'composant'} », ou écrivez-le en Humalis (« composant "${c.nom}" : »).`);
  }
  for (const p of application.theme?.polices ?? []) {
    if (p.fichier && !/\.(ttf|otf|woff2?)$/i.test(p.fichier)) avertir(1, `la police « ${p.fichier} » n'est pas chargée sur la cible Apple, qui lit les fichiers .ttf, .otf, .woff et .woff2 : la police du système est utilisée à la place.`);
  }
  const logo = application.site?.logo;
  if (logo && !/\.png$/i.test(logo)) avertir(application.site!.ligne, `le logo « ${logo} » ne peut pas servir d'icône sur la cible Apple, qui demande un PNG carré de 1024×1024 : l'application garde l'icône par défaut.`);
  const apercu = application.ecrans.find((e) => e.apercu);
  if (apercu) avertir(apercu.ligne, "« apercu » est sans effet sur la cible Apple : une application n'a ni onglet, ni moteur de recherche, ni aperçu de partage.");
  if (JSON.stringify(application.ecrans).includes('"type":"choixMotDePasse"') && !application.liensProfonds?.domaine) avertir(1, "« choisir le mot de passe » : le lien reçu par e-mail ouvre le site. Pour qu'il ouvre l'application, ajoutez « liens profonds \"…\" et domaine \"…\" ».");
  if (JSON.stringify(application.ecrans).includes('"type":"confirmationAdresse"') && !application.liensProfonds?.domaine) avertir(1, "« confirmer mon adresse » : le lien reçu par e-mail ouvre le site. Pour qu'il ouvre l'application, ajoutez « liens profonds \"…\" et domaine \"…\" ».");
  return d;
}

// ─── Les fichiers partagés ───────────────────────────────────────────────

function couleursSwift(theme: ThemeRI | undefined): string {
  const hex = (c: string) => `0x${c.slice(1, 7).toUpperCase()}`;
  const couleurs = new Map(Object.entries(COULEURS_CSS).map(([nom, c]) => [nom, c]));
  for (const c of theme?.couleurs ?? []) couleurs.set(c.nom, { clair: c.clair, sombre: c.sombre, encreClair: c.encreClair, encreSombre: c.encreSombre });
  const marque = theme?.couleurs.find((c) => c.nom === 'marque');
  const e = new Ecrivain();
  e.ligne('// Produit par Humalis : les couleurs, en clair et en sombre.');
  e.ligne('import SwiftUI');
  e.ligne();
  e.bloc('enum Couleurs {', () => {
    e.ligne(marque ? `static let accent = couleurHumalis(${hex(marque.clair)}, ${hex(marque.sombre)})` : 'static let accent = Color.accentColor');
    // « couleur fond … » et « couleur texte … » : le fond et l'encre de toutes les pages ; nil, ceux du système.
    e.ligne(`static let page: Color? = ${theme?.page ? `couleurHumalis(${hex(theme.page.clair)}, ${hex(theme.page.sombre)})` : 'nil'}`);
    e.ligne(`static let encre: Color? = ${theme?.encre ? `couleurHumalis(${hex(theme.encre.clair)}, ${hex(theme.encre.sombre)})` : 'nil'}`);
    for (const [nom, c] of couleurs) {
      const swift = nomSwift(nom);
      e.ligne(`static let ${swift} = couleurHumalis(${hex(c.clair)}, ${hex(c.sombre)})`);
      e.ligne(`static let encre${swift.charAt(0).toUpperCase()}${swift.slice(1)} = couleurHumalis(${hex(c.encreClair)}, ${hex(c.encreSombre)})`);
    }
  });
  return e.texte();
}

function donneesSwift(types: Types): string {
  const e = new Ecrivain();
  e.ligne('// Produit par Humalis : les données du serveur et les fiches, telles que les pages les lisent.');
  e.ligne('import Foundation');
  for (const s of types.tous()) {
    e.ligne();
    e.ligne(`/** ${enCommentaire(s.commentaire)} */`);
    e.bloc(`struct ${s.nom}: FicheHumalis, Identifiable {`, () => {
      // Une fiche a un identifiant pour SwiftUI, même sans champ « id ».
      for (const c of s.champs) e.ligne(`var ${c.swift}: ${types.swift(c.type, c.opt)} = ${c.opt ? 'nil' : types.defaut(c.type)}`);
      if (!s.champs.some((c) => c.swift === 'id')) e.ligne('var id: Int { hashValue }');
      if (s.identifiee || s.champs.some((c) => c.swift !== c.cle)) {
        e.ligne();
        e.bloc('enum CodingKeys: String, CodingKey {', () => {
          for (const c of s.champs) e.ligne(c.swift === c.cle ? `case ${c.swift}` : `case ${c.swift} = ${chaineSwift(c.cle)}`);
        });
      }
    });
    e.ligne();
    // À part : le constructeur champ par champ reste disponible.
    e.bloc(`extension ${s.nom} {`, () => {
      if (s.champs.length === 0) {
        e.ligne('init(from decoder: Decoder) throws { self.init() }');
        return;
      }
      // Les noms du constructeur : un champ du programme peut s'appeler pareil (« boite », d'un code QR).
      const libre = (nom: string) => (s.champs.some((c) => c.swift === nom) ? `${nom}Humalis` : nom);
      const [boite, lu, ecrit] = [libre('boite'), libre('decoder'), libre('encoder')];
      e.bloc(`init(from ${lu}: Decoder) throws {`, () => {
        e.ligne(`let ${boite} = try ${lu}.container(keyedBy: CodingKeys.self)`);
        e.ligne('self.init()');
        for (const c of s.champs) {
          e.ligne(c.cle === 'id' && c.type.genre === 'texte' ? `${c.swift} = ${boite}.lireIdentifiant(.${c.swift})` : `${c.swift} = ${boite}.lire(.${c.swift}, ${c.swift})`);
        }
      });
      // Une fiche pas encore enregistrée n'a pas d'identifiant : le JSON ne dit rien plutôt qu'un identifiant vide.
      if (s.identifiee) {
        e.ligne();
        e.bloc(`func encode(to ${ecrit}: Encoder) throws {`, () => {
          e.ligne(`var ${boite} = ${ecrit}.container(keyedBy: CodingKeys.self)`);
          for (const c of s.champs) e.ligne(c.cle === 'id' ? `if !${c.swift}.isEmpty { try ${boite}.encode(${c.swift}, forKey: .${c.swift}) }` : `try ${boite}.encode${c.opt ? 'IfPresent' : ''}(${c.swift}, forKey: .${c.swift})`);
        });
      }
    });
  }
  return e.texte();
}

function partageSwift(partages: Etat[], types: Types, cle: string, v: Valeurs, groupe = false, suivies: Set<string> = new Set(), privees: Set<string> = new Set(), etats: Set<string> = new Set(), lusDehors: ReadonlySet<string> = new Set(), personnelles: Set<string> = new Set()): string {
  const e = new Ecrivain();
  e.ligne('// Produit par Humalis : les variables partagées entre les pages.');
  e.ligne('import SwiftUI');
  e.ligne();
  e.ligne('@MainActor @Observable final class Partage {');
  e.indenter(() => {
    e.ligne('static let commun = Partage()');
    for (const p of partages) {
      const initiale = v.expr(p.initiale, p.type);
      const valeur = p.facultatif ? v.versOpt(initiale, p.type) : v.vers(initiale, p.type);
      const nom = nomSwift(p.nom);
      // Avec des widgets ou des extensions : chaque valeur va aussi dans le groupe d'applications.
      const suites = [
        ...(p.memorisee || p.horsLigne ? [`Memoire.ecrire(${chaineSwift(`${cle}:partage:${simplifier(p.nom)}`)}, ${nom}${p.secret ? ', secret: true' : ''}${p.horsLigne ? ', fichier: true' : ''})`] : []),
        // Une donnée chiffrée ne va jamais en clair dans le groupe d'applications.
        ...(groupe && !p.secret && !p.locale?.chiffree && lusDehors.has(p.nom) ? [`if !relecture { GroupeHumalis.ecrire(${chaineSwift(`partage:${simplifier(p.nom)}`)}, ${nom}) }`] : []),
        ...(p.locale ? [`LocalesHumalis.${nom}.marquer()`] : []),
        ...(suivies.has(p.nom) ? [`FormesHumalis.partageChange(${chaineSwift(p.nom)})`] : []),
      ];
      if (suites.length) e.ligne(`var ${nom}: ${types.swift(p.type, p.facultatif)} = ${valeur} { didSet { ${suites.join('; ')} } }`);
      else e.ligne(`var ${nom}: ${types.swift(p.type, p.facultatif)} = ${valeur}`);
    }
    if (groupe) e.ligne('@ObservationIgnored private var relecture = false');
    // L'état des requêtes d'une variable partagée, et sa relecture (« recharger ») : les mêmes pour tous les composants.
    for (const nom of etats) e.ligne(`var etat${nomSwift(nom).charAt(0).toUpperCase()}${nomSwift(nom).slice(1)} = EtatRequete()`);
    if (etats.size) e.ligne('@ObservationIgnored var relances: [String: @MainActor () async -> Void] = [:]');
    e.ligne();
    e.bloc('private init() {', () => {
      // La session est finie : ce qui a été lu sur le serveur reprend sa valeur de départ (rien ne reste à l'écran de connexion).
      if (privees.size) e.ligne('Session.commun.quandSessionFermee.append { Partage.commun.oublierDonneesDuServeur() }');
      if (personnelles.size || (privees.size && etats.size)) e.ligne('Session.commun.quandPersonnePartie.append { Partage.commun.oublierLaPersonne() }');
      for (const p of partages.filter((x) => x.memorisee || x.horsLigne)) e.ligne(`if let lue: ${types.swift(p.type, p.facultatif)} = Memoire.lire(${chaineSwift(`${cle}:partage:${simplifier(p.nom)}`)}${p.secret ? ', secret: true' : ''}${p.horsLigne ? ', fichier: true' : ''}) { ${nomSwift(p.nom)} = lue }`);
      if (groupe) e.ligne('relireDuGroupe()');
      if (groupe) e.ligne(`GroupeHumalis.oublierSauf([${partages.filter((x) => !x.secret && !x.locale?.chiffree && lusDehors.has(x.nom)).map((x) => chaineSwift(`partage:${simplifier(x.nom)}`)).join(', ')}])`);
    });
    if (privees.size) {
      e.ligne();
      e.ligne('/** À la fin de la session : les valeurs lues sur le serveur reprennent leur valeur de départ, ici et sur l\'appareil. */');
      e.bloc('func oublierDonneesDuServeur() {', () => {
        for (const p of partages.filter((x) => privees.has(x.nom))) {
          const initiale = v.expr(p.initiale, p.type);
          e.ligne(`${nomSwift(p.nom)} = ${p.facultatif ? v.versOpt(initiale, p.type) : v.vers(initiale, p.type)}`);
        }
      });
    }
    if (personnelles.size || (privees.size && etats.size)) {
      e.ligne();
      e.ligne('/** Quelqu\'un est parti : ce qu\'il avait rempli lui-même, et l\'état de ses demandes, repartent de zéro. */');
      e.bloc('func oublierLaPersonne() {', () => {
        for (const p of partages.filter((x) => personnelles.has(x.nom))) {
          const initiale = v.expr(p.initiale, p.type);
          e.ligne(`${nomSwift(p.nom)} = ${p.facultatif ? v.versOpt(initiale, p.type) : v.vers(initiale, p.type)}`);
        }
        for (const nom of etats) e.ligne(`etat${nomSwift(nom).charAt(0).toUpperCase()}${nomSwift(nom).slice(1)} = EtatRequete()`);
      });
    }
    if (groupe) {
      e.ligne();
      e.ligne("/** Les valeurs écrites par l'application, relues par un widget ou une extension ; seule une valeur changée est remplacée. */");
      e.bloc('func relireDuGroupe() {', () => {
        e.ligne('relecture = true');
        e.ligne('defer { relecture = false }');
        for (const p of partages.filter((x) => !x.secret && !x.locale?.chiffree && lusDehors.has(x.nom))) {
          const t = types.swift(p.type, p.facultatif);
          const cleGroupe = chaineSwift(`partage:${simplifier(p.nom)}`);
          e.ligne(`if let donnees = GroupeHumalis.lire(${cleGroupe}), donnees != (try? JSONEncoder().encode(${nomSwift(p.nom)})), let lue = try? JSONDecoder().decode(${t}.self, from: donnees) { ${nomSwift(p.nom)} = lue }`);
        }
      });
    }
  });
  e.ligne('}');
  return e.texte();
}

/** Les fonctions appelées dans une suite ou un calcul « en parallele » (et leurs dépendances) : elles tournent hors @MainActor. */
function fonctionsHorsMainActor(application: Application): Set<string> {
  const hors = new Set<string>();
  const visiter = (noeud: unknown, dansParallele: boolean): void => {
    if (!noeud || typeof noeud !== 'object') return;
    if (Array.isArray(noeud)) {
      for (const item of noeud) visiter(item, dansParallele);
      return;
    }
    const obj = noeud as Record<string, unknown>;
    if (obj.type === 'listeAvecFonction' && obj.parallele === true) {
      visiter(obj.fonction, true);
      visiter(obj.liste, dansParallele);
      return;
    }
    if (dansParallele && (obj.type === 'fonctionNommee' || obj.type === 'appel') && typeof obj.nom === 'string') {
      hors.add(obj.nom);
    }
    for (const v of Object.values(obj)) {
      if (v && typeof v === 'object') visiter(v, dansParallele);
    }
  };
  for (const f of application.fonctions) {
    if (f.suite) {
      hors.add(f.nom);
      visiter(f.corps, true);
    }
  }
  visiter([application.ecrans, application.partages, application.fonctions, application.programme], false);
  // Fermeture transitive : toute fonction appelée par une fonction hors @MainActor doit aussi l'être.
  let change = true;
  while (change) {
    change = false;
    for (const f of application.fonctions) {
      if (!hors.has(f.nom)) continue;
      const avant = hors.size;
      visiter(f.corps, true);
      if (hors.size > avant) change = true;
    }
  }
  return hors;
}

function fonctionsSwift(application: Application, app: ContexteApple, portee: Portee): string {
  const e = new Ecrivain();
  const horsMainActor = fonctionsHorsMainActor(application);
  e.ligne('// Produit par Humalis : les fonctions écrites en haut du fichier.');
  e.ligne('import SwiftUI');
  for (const f of application.fonctions) {
    const info = app.fonctions.get(f.nom)!;
    portee.variables.clear();
    for (const p of f.parametres) portee.variables.set(p.nom, { code: nomSwift(p.nom), type: p.type, opt: p.ouRien === true, origine: origineParametre(`fonction ${f.nom}`, p.nom) });
    let ligne = f.ligne;
    const hote: HotePage = {
      valeurs: new Valeurs(app.types, portee, (quoi) => app.refuser(ligne, `${quoi} ne se traduit pas en Swift (fonction « ${f.nom} »).`)),
      refuser: (l, quoi) => app.refuser(l, `${quoi} (fonction « ${f.nom} »).`),
      ligne,
      pages: app.pages,
      etatsRequetes: new Set(),
      estEtat: () => false,
      nomEtatRequete: (n) => n,
    relancesDe: () => 'relances',
      estHorsLigne: () => false,
      retourSouple: info.retour.genre === 'inconnu',
      nomFonction: f.nom,
      ...(info.opt ? {} : { retour: info.retour }),
      ...(f.suite && info.retour.genre === 'suite' ? { retourSuite: info.retour.de } : {}),
    };
    // Une fonction qui lève une erreur la transmet : ses appels qui échouent s'y écrivent « try ».
    hote.valeurs.peutLever = info.leve === true || f.suite === true;
    // Une fonction qui attend : la tâche en cours est son dernier paramètre.
    hote.valeurs.tache = f.attend ? 'tacheHumalis' : undefined;
    ligne = f.ligne;
    const corps = new Ecrivain();
    // « (nombre entier) » : vérifié à l'entrée (une erreur levée dans une fonction qui lève, sinon l'arrêt).
    corps.indenter(() => {
      // Un paramètre « nombre entier » est un Int : celui qui appelle l'a déjà vérifié en le convertissant.
      for (const p of f.parametres) if (p.type.genre === 'nombre' && p.type.bornes) corps.ligne(`${info.leve || f.suite ? 'try bornesHumalisEssai' : 'bornesHumalis'}(${p.type.entier ? `Double(${nomSwift(p.nom)})` : nomSwift(p.nom)}, ${p.type.bornes.min}, ${p.type.bornes.max}, ${chaineSwift(`la fonction « ${f.nom} » attend pour « ${p.nom} »`)})`);
    });
    const nuanceur = f.calculNatif?.apple?.contenu;
    if (nuanceur !== undefined) corps.indenter(() => {
      const parametres = parametresNoyau(f);
      const listes = parametres.flatMap((p) => p.tampon ? [p.tampon] : []);
      for (const p of parametres) if (p.tampon) corps.ligne(`let ${p.tampon} = CarteGraphiqueHumalis.simple(${nomSwift(p.nom)})`);
      const rendListe = f.retour.genre === 'liste';
      const tours = rendListe ? `${listes[0]}.count` : '1';
      corps.ligne(`let humalisTours = ${tours}`);
      if (rendListe) corps.ligne('if humalisTours == 0 { return [] }');
      const p = parametres.map((p) => p.tampon ? `Float(${p.tampon}.count)` : `Float(${nomSwift(p.nom)})`);
      corps.bloc(`if let humalisTampons = try? await CarteGraphiqueHumalis.noyau(${chaineSwift(nuanceur)}, [${['Float(humalisTours)', ...p].join(', ')}], [${[...listes, '[Float](repeating: 0, count: humalisTours)'].join(', ')}], tours: humalisTours) {`, () => {
        const sortie = `humalisTampons[${listes.length}]`;
        if (f.retour.genre === 'liste' && f.retour.de.genre === 'nombre' && f.retour.de.entier) {
          corps.ligne(`let humalisSortie = ${sortie}.compactMap { Int(exactly: $0) }`);
          corps.ligne('if humalisSortie.count == humalisTours { return humalisSortie }');
        } else if (rendListe) corps.ligne(`return CarteGraphiqueHumalis.doubles(${sortie})`);
        else if (f.retour.genre === 'nombre' && f.retour.entier) corps.ligne(`if let humalisSortie = Int(exactly: ${sortie}[0]) { return humalisSortie }`);
        else corps.ligne(`return Double(${sortie}[0])`);
      });
    });
    corps.indenter(() => new EcrivainActions(hote, new Map()).ecrire(corps, f.corps, { fonction: true }));
    const texte = corps.texte();
    const parametres = [...f.parametres.map((p) => `${nomSwift(p.nom)}: ${app.types.swift(p.type, p.ouRien === true)}`), ...(f.attend ? ['_ tacheHumalis: TacheHumalis? = nil'] : [])].join(', ');
    const changes = modifies(f.corps);
    if (f.suite) {
      // Une suite paresseuse tourne sur son fil producteur (hors @MainActor pour ne pas bloquer l'interface).
      // Sans effet visible : lots progressifs jusqu'à 512 valeurs ; avec effet visible : pas-à-pas strict (1).
      const typeRetour = app.types.swift(info.retour, false);
      const lotMax = suiteSansEffetVisible(f, application) ? 512 : 1;
      e.ligne();
      e.ligne(`func ${nomSwift(f.nom)}(${parametres}) -> ${typeRetour} {`);
      e.ligne(`  SuiteHumalis(lotMax: ${lotMax}) { produireHumalis in`);
      for (const p of f.parametres) if (changes.has(p.nom)) e.ligne(`    var ${nomSwift(p.nom)} = ${nomSwift(p.nom)}`);
      for (const l of texte.trimEnd().split('\n')) if (l.length > 0) e.ligne(`  ${l}`);
      e.ligne('  }');
      e.ligne('}');
      continue;
    }
    const retour = /\breturn\b/.test(texte) ? ` -> ${app.types.swift(info.retour, info.opt)}` : '';
    const acteur = horsMainActor.has(f.nom) && !f.attend && !/\bawait\b/.test(texte) ? '' : '@MainActor ';
    e.ligne();
    e.ligne(`${acteur}func ${nomSwift(f.nom)}(${parametres})${f.attend || /\bawait\b/.test(texte) ? ' async' : ''}${info.leve ? ' throws' : ''}${retour} {`);
    // Un paramètre que la fonction change devient une copie locale (une liste Swift se recopie seulement si elle change).
    for (const p of f.parametres) if (changes.has(p.nom)) e.ligne(`  var ${nomSwift(p.nom)} = ${nomSwift(p.nom)}`);
    for (const l of texte.trimEnd().split('\n')) e.ligne(l);
    // La dernière instruction, sans son repère de ligne Humalis (« /*…55*/return x ») : déjà un « return », rien à ajouter.
    const derniere = (texte.trimEnd().split('\n').at(-1) ?? '').replace(/\/\*.*?\*\//g, '');
    if (retour && !/^\s*return\b.*$/m.test(derniere) && !finitToujours(f.corps)) e.ligne(`  return ${info.opt ? 'nil' : app.types.defaut(info.retour)}`);
    e.ligne('}');
  }
  return e.texte();
}

/** « en arriere plan : » : du code sans page ouverte, qui ne voit donc que les variables partagées. */
/** Preparations.swift : les pages de « preparer », sans écran, sur des copies des variables. */
function preparationsSwift(application: Application, app: ContexteApple, portee: Portee): string {
  portee.variables.clear();
  for (const p of application.partages) portee.variables.set(p.nom, { code: `Partage.commun.${nomSwift(p.nom)}`, type: p.type, opt: p.facultatif ?? false, origine: originePartage(p.nom) });
  if (application.langues) portee.variables.set('langue', { code: 'Langues.commun.code', type: { genre: 'texte' }, opt: false });
  const ligne = application.pagesGardees!.ligne;
  const pages = application.preparations!.map((p, i) => {
    const refuser = (l: number, quoi: string) => app.refuser(l, `« preparer "${p.page}" » : ${quoi}`);
    const hote: HotePage = {
      valeurs: new Valeurs(app.types, portee, (quoi) => refuser(ligne, quoi)),
      refuser, ligne, pages: app.pages, etatsRequetes: new Set(), estEtat: () => false, nomEtatRequete: (n) => n, relancesDe: () => 'relances', estHorsLigne: () => false,
    };
    const corps = new Ecrivain();
    corps.indenter(() => corps.indenter(() => new EcrivainActions(hote, new Map()).ecrire(corps, p.actions)));
    return `    /** « ${enCommentaire(p.page)} » */\n    private static func page${i + 1}() async {\n${corps.texte()}    }`;
  });
  const reperes = reperesDesPreparations(application).map((nom) => enValeurSwift(portee.variables.get(nom)!.code));
  return `// Produit par Humalis : les pages préparées d'avance, sans écran (« preparer »).
import Foundation

@MainActor enum Preparations {
    static let pages: [@MainActor () async -> Void] = [${pages.map((_, i) => `{ await page${i + 1}() }`).join(', ')}]
    static func reperes() -> [ValeurHumalis] { [${reperes.join(', ')}] }

${pages.join('\n\n')}
}
`;
}

function arrierePlanSwift(application: Application, app: ContexteApple, portee: Portee, identifiant: string, envois: boolean): string {
  portee.variables.clear();
  for (const p of application.partages) portee.variables.set(p.nom, { code: `Partage.commun.${nomSwift(p.nom)}`, type: p.type, opt: p.facultatif ?? false, origine: originePartage(p.nom) });
  const corps = new Ecrivain();
  let ligne = 1;
  const precision = ' : « en arriere plan » ne voit que les variables partagées';
  const hote: HotePage = {
    valeurs: new Valeurs(app.types, portee, (quoi) => app.refuser(ligne, `${quoi}${precision}.`)),
    refuser: (l, quoi) => app.refuser(l, `${quoi}${precision}.`),
    ligne,
    pages: app.pages,
    etatsRequetes: new Set(),
    estEtat: () => false,
    nomEtatRequete: (n) => n,
    relancesDe: () => 'relances',
    estHorsLigne: (nom) => application.partages.some((p) => p.nom === nom && p.horsLigne),
  };
  const ecrivain = new EcrivainActions(hote, new Map());
  for (const ecran of application.ecrans) {
    for (const g of ecran.gestionnaires.filter((x) => x.declencheur === 'arrierePlan')) {
      ligne = g.ligne;
      hote.ligne = g.ligne;
      corps.indenter(() => ecrivain.ecrire(corps, g.actions));
    }
  }
  const texte = corps.texte();
  if (/\b(planificateur\.|directs\.|relances\[)/.test(texte)) app.refuser(ligne, '« en arriere plan » : une minuterie ou une lecture « en direct » demande une page ouverte.');
  return `// Produit par Humalis : ce que l'application fait quand le système la réveille.
import SwiftUI
#if os(iOS)
import BackgroundTasks
#endif

enum ArrierePlanHumalis {
    static let identifiant = ${chaineSwift(identifiant)}

    /** Le système choisit le moment : pas avant 15 minutes, souvent plus tard. */
    static func planifier() {
        #if os(iOS)
        let demande = BGAppRefreshTaskRequest(identifier: identifiant)
        demande.earliestBeginDate = Date(timeIntervalSinceNow: 15 * 60)
        try? BGTaskScheduler.shared.submit(demande)
        #endif
    }

    /** Pour les essais : le simulateur ne réveille jamais une application. */
    @MainActor static func lancerSiEssai() {
        #if os(macOS)
        demarrerSurMac()
        #endif
        if ProcessInfo.processInfo.environment["HUMALIS_ESSAI_ARRIERE_PLAN"] != nil { Task { await tacheArrierePlanHumalis() } }
    }

    #if os(macOS)
    @MainActor private static let activite = NSBackgroundActivityScheduler(identifier: identifiant)

    /** Sur Mac, l'application doit être ouverte ; la tâche revient toutes les 15 minutes environ. */
    @MainActor static func demarrerSurMac() {
        activite.repeats = true
        activite.interval = 15 * 60
        activite.schedule { termine in
            #if compiler(>=6.4)
            let fin = termine
            #else
            nonisolated(unsafe) let fin = termine
            #endif
            Task { @MainActor in
                await tacheArrierePlanHumalis()
                fin(.finished)
            }
        }
    }
    #endif
}

@MainActor func tacheArrierePlanHumalis() async {
${/\bjetons\./.test(texte) ? '  let jetons = JetonsRequetes()\n' : ''}${texte}${envois ? '  await EnvoisGardes.commun.envoyer(annoncer: false)\n' : ''}${application.envoisGardes ? '  await EnvoisDesSources.commun.reessayer()\n' : ''}}
`;
}

/** Les commandes des « menu de l'application » : du code sans page ouverte, comme le travail en arrière-plan. */
function commandesSwift(application: Application, app: ContexteApple, portee: Portee): { code: string; menus: { menu: string; commandes: { titre: string; fonction: string; raccourci?: string }[] }[] } {
  portee.variables.clear();
  for (const p of application.partages) portee.variables.set(p.nom, { code: `Partage.commun.${nomSwift(p.nom)}`, type: p.type, opt: p.facultatif ?? false, origine: originePartage(p.nom) });
  const e = new Ecrivain();
  e.ligne("// Produit par Humalis : les commandes des menus de l'application.");
  e.ligne('import SwiftUI');
  const menus: { menu: string; commandes: { titre: string; fonction: string; raccourci?: string }[] }[] = [];
  let n = 0;
  for (const g of application.ecrans.flatMap((x) => x.gestionnaires.filter((y) => y.declencheur === 'commandeMenu'))) {
    const hote: HotePage = {
      valeurs: new Valeurs(app.types, portee, (quoi) => app.refuser(g.ligne, `${quoi} : une commande de menu ne voit que les variables partagées.`)),
      refuser: (l, quoi) => app.refuser(l, `${quoi} : une commande de menu ne voit que les variables partagées.`),
      ligne: g.ligne,
      pages: app.pages,
      etatsRequetes: new Set(),
      estEtat: () => false,
      nomEtatRequete: (x) => x,
      relancesDe: () => 'relances',
      estHorsLigne: () => false,
    };
    const corps = new Ecrivain();
    corps.indenter(() => new EcrivainActions(hote, new Map()).ecrire(corps, g.actions));
    const texte = corps.texte();
    if (/\b(planificateur\.|directs\.|relances\[)/.test(texte)) app.refuser(g.ligne, 'une commande de menu ne peut pas lancer de minuterie ni de lecture « en direct ».');
    const fonction = `commandeMenu${++n}`;
    e.ligne();
    e.ligne(`@MainActor func ${fonction}() async {`);
    if (/\bjetons\./.test(texte)) e.ligne('  let jetons = JetonsRequetes()');
    for (const l of texte.trimEnd().split('\n')) e.ligne(l);
    e.ligne('}');
    let menu = menus.find((m) => m.menu === g.menu);
    if (!menu) menus.push((menu = { menu: g.menu ?? '', commandes: [] }));
    menu.commandes.push({ titre: g.titreCommande ?? '', fonction, ...(g.touches ? { raccourci: g.touches } : {}) });
  }
  return { code: e.texte(), menus };
}

function sourcesSwift(application: Application): string {
  const { sources } = application;
  const e = new Ecrivain();
  e.ligne("// Produit par Humalis : les API que les pages appellent. Un jeton public part avec l'application ; un secret n'est jamais écrit ici.");
  e.ligne('import Foundation');
  e.ligne();
  e.bloc('enum Sources {', () => {
    for (const s of sources) {
      const noms = nomsDeLaSource(application, s, cleJson);
      const libres = champsLibres(s);
      const champs = [
        `nom: ${chaineSwift(s.nom)}`,
        `adresse: ${chaineSwift(s.adresse)}`,
        ...(s.entetes.length ? [`entetes: [${s.entetes.map((h) => `(${chaineSwift(h.nom)}, ${chaineSwift(h.valeur)})`).join(', ')}]`] : []),
        ...(s.jetonPublic ? [`jeton: (${chaineSwift(s.jetonPublic.valeur)}, ${s.jetonPublic.place.genre === 'autorisation' ? '.autorisation' : `.${s.jetonPublic.place.genre}(${chaineSwift(s.jetonPublic.place.nom)})`})`] : []),
        ...(s.enveloppe !== undefined ? [`enveloppe: ${chaineSwift(s.enveloppe)}`] : []),
        ...(s.erreurDans !== undefined ? [`erreurDans: ${chaineSwift(s.erreurDans)}`] : []),
        ...(s.session ? ['session: true'] : []),
        `essais: ${s.essais ?? 2}`,
        `delai: ${(s.delai ?? 10) * 1000}`,
        ...(noms.length ? [`noms: NomsDeSource([${noms.map(([api, interne]) => `(${chaineSwift(api)}, ${chaineSwift(interne)})`).join(', ')}]${libres.length ? `, libres: [${libres.map(chaineSwift).join(', ')}]` : ''})`] : []),
      ];
      e.ligne(`static let ${nomSwift(s.nom)} = SourceHumalis(${champs.join(', ')})`);
    }
  });
  return e.texte();
}

interface EntreeMenu {
  titre: string;
  icone?: string;
  route: string;
  /** Le titre du sous-menu qui la range (« deroulant "Ressources" : » dans le menu), en Swift. */
  groupe?: string;
}

interface Disposition {
  entete?: { nom: string; sans: string[]; css: string[]; haut: boolean };
  pied?: { nom: string; sans: string[]; colle: boolean; css: string[] };
  /** Les liens du menu de l'en-tête : la barre latérale de l'iPad et du Mac, et le menu « Aller à ». */
  menu?: EntreeMenu[];
  /** L'en-tête montre autre chose que son menu : il reste au-dessus des pages, même avec la barre latérale. */
  enteteAvecAutreChose?: boolean;
}

/** Le premier menu d'une suite de nœuds. */
function premierMenu(noeuds: NoeudVue[]): Extract<NoeudVue, { type: 'bloc' }> | undefined {
  for (const n of noeuds) {
    if (n.type !== 'bloc') continue;
    if (n.genre === 'menu') return n;
    const dedans = premierMenu(n.corps);
    if (dedans) return dedans;
  }
  return undefined;
}

/** Vrai si quelque chose d'autre que ce menu est montré. */
function montreAutreChose(noeuds: NoeudVue[], menu: NoeudVue): boolean {
  return noeuds.some((n) => n !== menu && (n.type !== 'bloc' || montreAutreChose(n.corps, menu)));
}

/** « activer notifications » est écrit dans une page ou un composant. */
const activeLesNotifications = (application: Application): boolean => JSON.stringify([application.ecrans, application.composants]).includes('"type":"activationNotifications"');

/** Le routeur : une route par page, et la vue de chaque route. */
function routesSwift(application: Application, app: ContexteApple, entree: Ecran, chemins: Map<string, string>): string {
  // Le retour par balayage entre les onglets vit avec les pages dessinées : les autres gardent la barre du système.
  const balaye = app.cssExact !== undefined;
  const e = new Ecrivain();
  e.ligne('// Produit par Humalis : les pages et la navigation.');
  e.ligne('import SwiftUI');
  e.ligne();
  e.bloc('enum Route: Hashable {', () => {
    for (const ecran of application.ecrans) {
      const info = app.pages.get(ecran.nom)!;
      const valeurs = [...info.parametres.map((p) => `${nomSwift(p)}: String`), ...info.filtres.map((f) => `${nomSwift(f.nom)}: ${f.nombre ? 'Double?' : 'String?'} = nil`)];
      e.ligne(`case ${nomRoute(ecran.nom)}${valeurs.length ? `(${valeurs.join(', ')})` : ''}`);
    }
    e.ligne();
    // Une page d'entrée à filtres : « .accueil() », ses filtres à rien (Swift refuse « .accueil » seul).
    const entreeAFiltres = (app.pages.get(entree.nom)?.filtres.length ?? 0) > 0;
    e.ligne(`static let accueilHumalis: Route = .${nomRoute(entree.nom)}${entreeAFiltres ? '()' : ''}`);
    e.ligne();
    // Revenir en arrière depuis une page de connexion ne ferait que renvoyer vers elle.
    // Une page sans entete et en pleine fenetre occupe aussi toute la fenêtre, sans barre latérale.
    const pagesConnexion = application.ecrans.filter((ecran) => /"type":"connexion(Google|Apple)?"/.test(JSON.stringify(ecran)) || (ecran.sansEntete && ecran.pleineFenetre)).map((ecran) => `.${nomRoute(ecran.nom)}`);
    // Toutes les pages sans retour : « true », sans « default » qu'Xcode dirait jamais atteint.
    e.ligne(pagesConnexion.length === 0 ? 'var sansRetour: Bool { false }' : pagesConnexion.length === application.ecrans.length ? 'var sansRetour: Bool { true }' : `var sansRetour: Bool { switch self { case ${pagesConnexion.join(', ')}: return true; default: return false } }`);
    // Le nom de la page, sans ses paramètres : l'en-tête et le pied se cachent selon lui.
    e.ligne(`var pageHumalis: String { switch self { ${application.ecrans.map((ecran) => `case .${nomRoute(ecran.nom)}: return ${chaineSwift(nomRoute(ecran.nom))}`).join('; ')} } }`);
    e.ligne();
    // La page et ses paramètres d'adresse, sans ses filtres : deux routes égales ici montrent la même page autrement.
    e.ligne(`private var memeAdresse: [String] { switch self { ${application.ecrans.map((ecran) => {
      const info = app.pages.get(ecran.nom)!;
      const fixes = info.parametres.map(nomSwift);
      const valeurs = [...fixes.map((n) => `let ${n}`), ...info.filtres.map(() => '_')];
      return `case .${nomRoute(ecran.nom)}${fixes.length ? `(${valeurs.join(', ')})` : ''}: return [${[chaineSwift(nomRoute(ecran.nom)), ...fixes].join(', ')}]`;
    }).join('; ')} } }`);
    e.ligne('func memePage(que autre: Route) -> Bool { memeAdresse == autre.memeAdresse }');
    e.ligne();
    e.ligne('/** Ouverte par-dessus les autres : elle est couverte dès que la pile monte plus haut qu\'elle. */');
    e.bloc('@MainActor var etage: some View {', () => {
      e.ligne('let rang = (Routeur.commun.chemin.lastIndex(of: self) ?? 0) + 1');
      e.ligne('return EtageHumalis(cachee: { Routeur.commun.chemin.count > rang }) { vue }.id(self)');
    });
    e.ligne();
    e.ligne('/** La vue de chaque page ; une sous-page se montre dans sa page parente. */');
    e.bloc('@MainActor @ViewBuilder var vue: some View {', () => {
      e.bloc('switch self {', () => {
        for (const ecran of application.ecrans) {
          const info = app.pages.get(ecran.nom)!;
          const noms = [...info.parametres, ...info.filtres.map((f) => f.nom)].map(nomSwift);
          e.ligne(`case .${nomRoute(ecran.nom)}${noms.length ? `(${noms.map((n) => `let ${n}`).join(', ')})` : ''}:`);
          e.indenter(() => {
            const appel = `${nomPage(ecran.nom)}(${noms.map((n) => `${n}: ${n}`).join(', ')})`;
            const parent = ecran.parent !== undefined ? application.ecrans.find((p) => p.nom === ecran.parent) : undefined;
            const contenu = parent ? `${nomPage(parent.nom)}(sousPage: AnyView(${appel}))` : appel;
            if (ecran.reservee) {
              const ici = noms.length ? `.${nomRoute(ecran.nom)}(${noms.map((n) => `${n}: ${n}`).join(', ')})` : `.${nomRoute(ecran.nom)}`;
              const qui = ecran.reservee.qui.startsWith('role:') ? `.roles([${ecran.reservee.qui.slice(5).split(',').map(chaineSwift).join(', ')}])` : `.${ecran.reservee.qui}`;
              e.ligne(`GardeHumalis(qui: ${qui}, sinon: ${routeSimple(ecran.reservee.sinon, app)}, ici: ${ici}) { ${contenu} }`);
            } else e.ligne(contenu);
          });
        }
      });
    });
  });
  e.ligne();
  e.ligne('/** Où en est la personne dans les pages. */');
  // Une page touchée dans la petite fenêtre de la barre des menus s'ouvre dans la grande.
  const residente = application.formes?.demarrage?.discret === true && application.ecrans.some((x) => x.barreSysteme);
  const DEPUIS_LA_BARRE = '#if os(macOS) && !HUMALIS_AUTRE_CIBLE\n      defer { ResidenceHumalis.apresUnLien() }\n      #endif';
  e.ligne('@MainActor @Observable final class Routeur {');
  e.indenter(() => {
    e.ligne('static let commun = Routeur()');
    e.bloc('var chemin: [Route] = [] {', () => {
      e.ligne('// Une page retirée emporte ses filtres d\'avant.');
      e.ligne('didSet { if chemin.count < oldValue.count { avant = avant.filter { $0.key < chemin.count } } }');
    });
    e.ligne('/** Mac : les filtres d\'avant de chaque page de la pile, pour « revenir ». */');
    e.ligne('private var avant: [Int: [Route]] = [:]');
    e.ligne('var ancre: String?');
    e.ligne('private(set) var apresConnexion: Route?');
    e.ligne('/** L\'entrée ouverte par un lien de la navigation commune : seule sur la pile, elle n\'a pas de bouton retour. */');
    e.ligne('private(set) var entreeOuverte: Route?');
    e.ligne();
    // Depuis une fenêtre dessinée, sur iPhone et iPad : elle part, puis la page s'ouvre.
    const apresLaFenetre = (suite: string): void => {
      if (!application.ecrans.some((x) => x.dessin)) return;
      e.ligne('#if os(iOS)');
      e.ligne(`if FenetresOuvertesHumalis.fermerPuis({ self.${suite} }) { return }`);
      e.ligne('#endif');
    };
    e.bloc('func aller(_ route: Route, ancre: String? = nil) {', () => {
      if (residente) e.ligne(DEPUIS_LA_BARRE);
      apresLaFenetre('aller(route, ancre: ancre)');
      if (ongletsApple(application).length) e.ligne('if enOnglets, let rang = rangDeLOnglet(route) { choisirOnglet(rang); self.ancre = ancre; return }');
      e.ligne('if route == .accueilHumalis { chemin = []; self.ancre = ancre; return }');
      // Une page de plus reste vivante dans la pile : sur Mac, un onglet ou un tri remplace la page au lieu de s'y ajouter.
      e.ligne('#if os(macOS)');
      e.bloc('if let ici = chemin.last, ici != route, ici.memePage(que: route) {', () => {
        e.ligne('let rang = chemin.count - 1');
        e.ligne('avant[rang] = Array(((avant[rang] ?? []) + [ici]).suffix(50))');
        e.ligne('chemin[rang] = route');
        e.ligne('self.ancre = ancre');
        e.ligne('return');
      });
      e.ligne('#endif');
      e.ligne('if chemin.last != route { chemin.append(route) }');
      e.ligne('self.ancre = ancre');
    });
    e.ligne();
    e.bloc('/** Un lien du menu, ou venu d\'une autre application : la pile repart de cette page. Un onglet s\'ouvre à sa place. */\n  func allerAuMenu(_ route: Route) {', () => {
      if (residente) e.ligne(DEPUIS_LA_BARRE);
      apresLaFenetre('allerAuMenu(route)');
      if (ongletsApple(application).length) e.ligne('if enOnglets, let rang = rangDeLOnglet(route) { choisirOnglet(rang); return }');
      e.ligne('avant = [:]');
      e.ligne('chemin = route == .accueilHumalis ? [] : [route]');
      e.ligne('entreeOuverte = route');
    });
    e.ligne();
    if (ongletsApple(application).length) {
      e.ligne('var onglet = 0');
      e.ligne('var enOnglets = false');
      e.ligne(`private let racinesDesOnglets: [Route] = [${ongletsApple(application).map((o) => routeSimple(o.page, app)).join(', ')}]`);
      e.ligne('/** Les onglets d\'avant, le plus récent à la fin : le balayage depuis le bord gauche y ramène. */');
      e.ligne('private(set) var ongletsAvant: [Int] = []');
      e.bloc('func choisirOnglet(_ rang: Int) {', () => {
        e.bloc('if rang != onglet {', () => {
          if (balaye) e.ligne('#if os(iOS)\n      RetourEntreOngletsHumalis.commun.garder(onglet)\n      #endif');
          e.ligne('ongletsAvant.removeAll { $0 == rang || $0 == onglet }');
          e.ligne('ongletsAvant.append(onglet)');
        });
        e.ligne('onglet = rang');
        e.ligne('chemin = []');
      });
      e.ligne('/** Sans historique (l\'application ouverte par un lien), le retour mène au premier onglet. */');
      e.ligne('var ongletDuRetour: Int? { ongletsAvant.last ?? (onglet == 0 ? nil : 0) }');
      e.bloc('func revenirDOnglet(_ rang: Int) {', () => {
        e.ligne('ongletsAvant.removeAll { $0 == rang }');
        e.ligne('onglet = rang');
        e.ligne('chemin = []');
      });
      e.ligne('/** Une page qui est un onglet : son rang. L\'accueil a deux noms, le sien et celui de la page de départ. */');
      e.ligne(`private func rangDeLOnglet(_ route: Route) -> Int? { racinesDesOnglets.firstIndex(of: route)${app.pages.has(entree.nom) && app.pages.get(entree.nom)!.parametres.length === 0 ? ` ?? (route == .accueilHumalis ? racinesDesOnglets.firstIndex(of: ${routeSimple(entree.nom, app)}) : nil)` : ''} }`);
      e.ligne('/** Changer la vie d\'un onglet refait sa page : après une déconnexion, aucun ne garde ce qu\'il montrait. */');
      e.ligne(`private(set) var vies = [Int](repeating: 0, count: ${ongletsApple(application).length})`);
      e.bloc('func entrerDansLesOnglets() {', () => {
        e.ligne('enOnglets = true');
        if (balaye) e.ligne('#if os(iOS)\n    RetourEntreOngletsHumalis.commun.precedent = { self.enOnglets && self.chemin.isEmpty && self.apresConnexion == nil ? self.ongletDuRetour : nil }\n    RetourEntreOngletsHumalis.commun.ouvrir = { self.revenirDOnglet($0) }\n    #endif');
        e.ligne('if let premiere = chemin.first, let rang = rangDeLOnglet(premiere) { onglet = rang; chemin.removeFirst() }');
      });
      e.ligne('/** La fenêtre s\'élargit (iPad) : la page de l\'onglet reste ouverte, sur la pile. */');
      e.bloc('func quitterLesOnglets() {', () => {
        e.ligne('enOnglets = false');
        e.ligne('if onglet != 0 { chemin.insert(racinesDesOnglets[onglet], at: 0); onglet = 0 }');
      });
      e.ligne();
    }
    e.bloc('func revenir(sinon: Route? = nil) {', () => {
      e.ligne('if let precedente = avant[chemin.count - 1]?.popLast() { chemin[chemin.count - 1] = precedente; return }');
      e.ligne('if !chemin.isEmpty { chemin.removeLast() } else if let sinon { aller(sinon) }');
    });
    e.ligne();
    e.bloc('/** Vers la page de connexion, en se souvenant de la page voulue. */\n  func remplacerPourConnexion(_ route: Route, puis ici: Route) {', () => {
      // Déjà partie de cette page (une déconnexion suivie d'une redirection) : rien à faire.
      const enOnglets = ongletsApple(application).length > 0;
      e.ligne(`guard chemin.last == ici || (chemin.isEmpty && ici == .accueilHumalis)${enOnglets ? ' || (enOnglets && chemin.isEmpty && racinesDesOnglets[onglet] == ici)' : ''} else { return }`);
      e.ligne('apresConnexion = ici');
      if (enOnglets) e.ligne('for rang in vies.indices where rang != onglet { vies[rang] += 1 }');
      e.ligne('if chemin.last == ici { chemin.removeLast() }');
      e.ligne('aller(route)');
    });
    e.ligne();
    e.bloc('/** « continuer vers » : la page voulue avant la connexion, sinon celle-ci. */\n  func continuer(sinon: Route) {', () => {
      e.ligne('if !chemin.isEmpty { chemin.removeLast() }');
      e.ligne('aller(apresConnexion ?? sinon)');
      e.ligne('apresConnexion = nil');
    });
    e.ligne();
    e.bloc('/** Une adresse reçue : une page du programme, ou une adresse externe permise. */\n  func allerVers(_ adresse: String) {', () => {
      e.ligne('if adresse.contains(":") && !adresse.hasPrefix("/") { ouvrirExterne(adresse); return }');
      e.bloc('switch adresse.hasPrefix("/") ? adresse : "/" + adresse {', () => {
        // Une adresse ne mène qu'à une page : la première (une sous-page par défaut partage l'adresse de sa page).
        const vues = new Set<string>();
        for (const ecran of application.ecrans) {
          const info = app.pages.get(ecran.nom)!;
          if (info.parametres.length > 0) continue;
          const chemin = chemins.get(ecran.nom) ?? `/${ecran.nom}`;
          if (vues.has(chemin)) continue;
          vues.add(chemin);
          e.ligne(`case ${chaineSwift(chemin)}: aller(.${nomRoute(ecran.nom)}${info.filtres.length ? '()' : ''})`);
        }
        e.ligne('default: Messages.commun.afficher("Cette page n\'existe pas.", .erreur)');
      });
    });
    e.ligne();
    if (application.liensProfonds) lienProfondSwift(e, application, app, entree, chemins);
    if (activeLesNotifications(application)) {
      e.ligne('/** Les pages où l\'on se connecte. */');
      e.ligne(`static let connexions: [Route] = [${pagesDeConnexion(application).filter((p) => app.pages.has(p)).map((p) => (p === entree.nom ? '.accueilHumalis' : routeSimple(p, app))).join(', ')}]`);
      e.ligne();
      for (const l of routeDeLAdresseSwift(application, (ecran, { parametres, filtre }) => {
        if (ecran === entree && !app.pages.get(ecran.nom)!.filtres.length) return '.accueilHumalis';
        const info = app.pages.get(ecran.nom)!;
        const valeurs = [...info.parametres.map((p, i) => `${nomSwift(p)}: ${parametres[i] ?? '""'}`), ...info.filtres.map((f) => `${nomSwift(f.nom)}: ${filtre(f.nom, Boolean(f.nombre))}`)];
        return `.${nomRoute(ecran.nom)}${valeurs.length ? `(${valeurs.join(', ')})` : ''}`;
      })) e.ligne(l);
      e.ligne();
      e.bloc('/** Une page demandée de l\'extérieur : l\'accueil est derrière elle. */\n  func ouvrirDepuisLExterieur(_ route: Route) {', () => {
        if (ongletsApple(application).length) e.ligne('if enOnglets, let rang = rangDeLOnglet(route) { choisirOnglet(rang); return }');
        e.ligne('avant = [:]');
        e.ligne('entreeOuverte = nil');
        e.ligne('chemin = route == .accueilHumalis ? [] : [route]');
      });
      e.ligne();
    }
    e.bloc('/** L\'adresse publique d\'une page, pour la partager. */\n  nonisolated static func adressePublique(_ page: String) -> String {', () => {
      e.ligne('Configuration.adresseDuSite + "/" + page');
    });
  });
  e.ligne('}');
  return e.texte();
}

/** « magasin://produit/42 » : la page « produit » avec son paramètre ; une page protégée reste gardée par sa page. */
function lienProfondSwift(e: Ecrivain, application: Application, app: ContexteApple, entree: Ecran, chemins: Map<string, string>): void {
  e.bloc('func ouvrirLien(_ url: URL) {', () => {
    const { schema, domaine } = application.liensProfonds!;
    const parLeSchema = `[url.host(percentEncoded: false)].compactMap { $0 } + url.pathComponents.filter { $0 != "/" }`;
    if (domaine) {
      const [hote, ...debut] = domaine.split('/');
      e.ligne('let parties = url.pathComponents.filter { $0 != "/" }');
      e.ligne('let morceaux: [String]');
      e.ligne('if url.scheme?.lowercased() == "https" {');
      e.indenter(() => {
        e.ligne(`guard url.host(percentEncoded: false)?.lowercased() == ${chaineSwift(hote)}, parties.starts(with: [${debut.map(chaineSwift).join(', ')}] as [String]) else { return }`);
        e.ligne(`morceaux = Array(parties.dropFirst(${debut.length}))`);
      });
      e.ligne('} else {');
      e.indenter(() => {
        e.ligne(`guard url.scheme?.lowercased() == ${chaineSwift(schema)} else { return }`);
        e.ligne(`morceaux = ${parLeSchema}`);
      });
      e.ligne('}');
    } else {
      e.ligne(`guard url.scheme?.lowercased() == ${chaineSwift(schema)} else { return }`);
      e.ligne(`let morceaux = ${parLeSchema}`);
    }
    e.ligne('if let fragment = url.fragment(percentEncoded: false), fragment.hasPrefix("jeton=") { Session.commun.jetonDeLien = String(fragment.dropFirst(6)) }');
    // La page d'entrée a l'adresse « / » : « magasin://accueil » l'ouvre aussi, comme sur Android.
    e.ligne(`if morceaux.isEmpty || morceaux == [${chaineSwift(simplifier(entree.nom))}] { allerAuMenu(.accueilHumalis); return }`);
    const autres = application.ecrans.filter((x) => x !== entree);
    // « magasin://recherche?mot=pain » : les filtres de la page, comme dans l'adresse du site et sur Android.
    if (autres.some((x) => app.pages.get(x.nom)!.filtres.length)) {
      e.ligne('let demandes = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems');
      e.ligne(`let filtre = { (nom: String) -> String? in demandes?.last { $0.name == nom }?.value.flatMap { $0.count <= ${FILTRE_MAX} ? $0 : nil } }`);
    }
    for (const ecran of autres) {
      const info = app.pages.get(ecran.nom)!;
      // « /collections/:slug » : un morceau fixe se compare, un « : » reçoit un paramètre, dans l'ordre.
      const morceaux = (chemins.get(ecran.nom) ?? `/${ecran.nom}`).split('/').filter(Boolean);
      let rang = 0;
      const valeurs = morceaux.flatMap((m, i) => (m.startsWith(':') && rang < info.parametres.length ? [`${nomSwift(info.parametres[rang++])}: morceaux[${i}]`] : []));
      valeurs.push(...info.filtres.map((f) => `${nomSwift(f.nom)}: filtre(${chaineSwift(f.nom)})${f.nombre ? '.flatMap(Double.init)' : ''}`));
      const fixes = morceaux.flatMap((m, i) => (m.startsWith(':') ? [] : [`morceaux[${i}] == ${chaineSwift(m)}`]));
      const route = `.${nomRoute(ecran.nom)}${valeurs.length ? `(${valeurs.join(', ')})` : ''}`;
      e.ligne(`if ${[`morceaux.count == ${morceaux.length}`, ...fixes].join(' && ')} { allerAuMenu(${route}); return }`);
    }
    e.ligne('Messages.commun.afficher("Cette page n\'existe pas.", .erreur)');
  });
  e.ligne();
}

function routeSimple(page: string, app: ContexteApple): string {
  const info = app.pages.get(page);
  return `.${nomRoute(page)}${info && info.filtres.length ? '()' : ''}`;
}

function menuSwift(entrees: EntreeMenu[]): string {
  const e = new Ecrivain();
  e.ligne('// Produit par Humalis : le menu de l\'en-tête, dans la barre latérale de l\'iPad et du Mac.');
  e.ligne('import SwiftUI');
  e.ligne();
  e.bloc('struct EntreeMenu: Identifiable {', () => {
    e.ligne('let id: Int');
    e.ligne('let titre: String');
    e.ligne('let icone: String?');
    e.ligne('let route: Route');
  });
  e.ligne();
  e.bloc('@MainActor var entreesDuMenu: [EntreeMenu] {', () => {
    e.ligne('[');
    e.indenter(() => entrees.forEach((m, i) => e.ligne(`EntreeMenu(id: ${i}, titre: ${m.titre}, icone: ${m.icone ? chaineSwift(m.icone) : 'nil'}, route: ${m.route}),`)));
    e.ligne(']');
  });
  // Les entrées à la suite, et celles d'un sous-menu sous son titre (une section dépliable de la barre latérale).
  const groupes: { titre?: string; rangs: number[] }[] = [];
  entrees.forEach((m, i) => {
    const dernier = groupes[groupes.length - 1];
    if (dernier && dernier.titre === m.groupe) dernier.rangs.push(i);
    else groupes.push({ ...(m.groupe ? { titre: m.groupe } : {}), rangs: [i] });
  });
  e.ligne();
  e.bloc('struct GroupeMenu: Identifiable {', () => {
    e.ligne('let id: Int');
    e.ligne('let titre: String?');
    e.ligne('let entrees: [EntreeMenu]');
  });
  e.ligne();
  e.bloc('@MainActor var groupesDuMenu: [GroupeMenu] {', () => {
    e.ligne('let toutes = entreesDuMenu');
    e.ligne('return [');
    e.indenter(() => groupes.forEach((g, i) => e.ligne(`GroupeMenu(id: ${i}, titre: ${g.titre ?? 'nil'}, entrees: [${g.rangs.map((r) => `toutes[${r}]`).join(', ')}]),`)));
    e.ligne(']');
  });
  return e.texte();
}

/** Tailles du système, pour garder les mêmes hauteurs avec la police du thème. */
const STYLES_POLICE: Record<string, number> = { largeTitle: 34, title: 28, title2: 22, title3: 20, headline: 17, body: 17, callout: 16, subheadline: 15, footnote: 13 };

/** Une taille écrite en CSS, ou un style de texte, garde la police du thème au lieu de repasser à celle du système. */
export function avecPoliceDuTheme(code: string, police: string): string {
  const nom = `PolicesHumalis.vrai(${chaineSwift(police)})`;
  return code
    .replace(/\.font\(\.system\(size: ([\d.]+)\)\)/g, `.font(.custom(${nom}, size: $1))`)
    .replace(/\.font\(\.(largeTitle|title3?|title2|headline|callout|subheadline|footnote)\)/g, (_, style: string) =>
      `.font(.custom(${nom}, size: ${STYLES_POLICE[style]}, relativeTo: .${style})${style === 'headline' ? '.weight(.semibold)' : ''})`);
}

/** Les polices du projet, inscrites au démarrage : dans l'application, et dans ses widgets, qui sont un autre programme. */
function inscrirePolices(polices: { fichier: string; nom: string; graisse?: number }[]): string {
  return polices.length
    ? `
    init() {
        for (fichier, nom, graisse) in [${polices.map((p) => `(${chaineSwift(p.fichier)}, ${chaineSwift(p.nom)}, ${p.graisse ?? 400}.0)`).join(', ')}] {
            guard let url = Bundle.main.url(forResource: fichier, withExtension: nil) else { continue }
            CTFontManagerRegisterFontsForURL(url as CFURL, .process, nil)
            // Le nom écrit dans le thème n'est pas toujours celui que porte le fichier.
            let descripteurs = CTFontManagerCreateFontDescriptorsFromURL(url as CFURL) as? [CTFontDescriptor] ?? []
            let noms = descripteurs.compactMap { CTFontDescriptorCopyAttribute($0, kCTFontNameAttribute) as? String }
            if let vrai = noms.first(where: { $0.lowercased().contains("regular") }) ?? noms.first { PolicesHumalis.fichiers[nom, default: []].append((graisse, vrai)) }
        }
    }
`
    : '';
}

function applicationSwift(nom: string, nomAffiche: string, entree: Ecran, disposition: Disposition, polices: { fichier: string; nom: string; graisse?: number }[], policeTexte?: string, notifications = false, fonds: { appels?: string[]; dessin?: { largeur: number; hauteur: number; pleine?: true; barre: boolean; barreVisible?: boolean[] }; barreLaterale?: string; liens?: boolean; domaine?: boolean; envois?: boolean; envoisSources?: boolean; arrierePlan?: boolean; voile?: boolean; preparations?: boolean; locales?: boolean; compteSecurise?: boolean; onglets?: OngletApple[]; ongletsLus?: boolean; barreSurOngletsSeulement?: boolean; menus?: ReturnType<typeof commandesSwift>['menus']; reglages?: string; formes?: FormesProduites['app']; ouverture?: number; imprimable?: boolean } = {}): string {
  // Par la route, et non la page directement : une page d'entrée réservée garde sa protection.
  const racine = entree.reservee ? 'Route.accueilHumalis.vue' : `${nomPage(entree.nom)}()`;
  // Par le nom de la page : une page qui prend un filtre a une route à paramètre, qu'on ne peut pas comparer.
  const sans = (liste: string[]) => (liste.length ? `![${liste.map((r) => chaineSwift(r)).join(', ')}].contains((Routeur.commun.chemin.last ?? .accueilHumalis).pageHumalis)` : 'true');
  const entete = disposition.entete;
  const pied = disposition.pied;
  const menu = disposition.menu && disposition.menu.length > 0 ? disposition.menu : undefined;
  // Avec la barre latérale, un en-tête qui n'a que son menu disparaît.
  const montrerEntete = entete ? `${sans(entete.sans)}${menu && !disposition.enteteAvecAutreChose ? (fonds.onglets ? ' && false' : ' && !large') : ''}${entete.haut ? ' && large' : ''}` : '';
  const piedColle = pied?.colle ? pied : undefined;
  const piedQuiDefile = pied && !pied.colle ? pied : undefined;
  const enteteDansLaPage = entete ? `AnyView(${entete.nom}().padding(.horizontal, 16).padding(.vertical, 8).frame(maxWidth: .infinity, alignment: .leading)${entete.css.length ? `\n${entete.css.join("\n")}\n` : ""})` : '';
  const insets = `${entete ? `
            #if os(iOS)
            .safeAreaInset(edge: .top, spacing: 0) {
                if ${montrerEntete} {
                    VStack(spacing: 0) {
                        ${entete.nom}().padding(.horizontal, 16).padding(.vertical, 8)
                        Divider()
                    }
                    .background(.bar)${entete.css.map((l) => `\n                    ${l}`).join('')}
                }
            }${entete.haut ? `
            .environment(\\.enteteHumalis, !large && ${sans(entete.sans)} ? ${enteteDansLaPage} : nil)` : ''}
            #else
            // Sur Mac, le haut de la fenêtre appartient à la barre de titre : l'en-tête vit dans la page.${menu && !disposition.enteteAvecAutreChose ? '' : `
            .environment(\\.enteteHumalis, ${sans(entete.sans)} ? ${enteteDansLaPage} : nil)`}
            #endif` : ''}${piedColle ? `
            .safeAreaInset(edge: .bottom, spacing: 0) {
                if ${sans(piedColle.sans)} {
                    VStack(spacing: 0) {
                        Divider()
                        ${piedColle.nom}().padding(.horizontal, 16).padding(.vertical, 8)
                    }
                    .background(.bar)${piedColle.css.map((l) => `\n                    ${l}`).join('')}
                }
            }` : ''}${piedQuiDefile ? `
            .environment(\\.piedHumalis, ${sans(piedQuiDefile.sans)} ? AnyView(${piedQuiDefile.nom}().padding(.horizontal, 16).padding(.vertical, 24).frame(maxWidth: .infinity, alignment: .leading)${piedQuiDefile.css.length ? `\n${piedQuiDefile.css.join("\n")}\n` : ""}) : nil)` : ''}`;
  const active = menu
    ? `    /** La page montrée, surlignée dans la barre latérale. */
    private var entreeActive: Int? {
        let ici = Routeur.commun.chemin.last ?? .accueilHumalis
        return entreesDuMenu.first { $0.route == ici }?.id
    }

    /** Les sous-menus refermés dans la barre latérale (ils sont ouverts au départ). */
    @State private var groupesFermes: Set<Int> = []

    /** Une entrée de la barre latérale. */
    @ViewBuilder private func ligneDuMenu(_ entree: EntreeMenu) -> some View {
        Button { Routeur.commun.allerAuMenu(entree.route) } label: {
            Label {
                Text(verbatim: entree.titre)${policeTexte ? `.font(.custom(PolicesHumalis.vrai(${chaineSwift(policeTexte)}), size: 13))` : ''}
            } icon: {
                if let icone = entree.icone { Image(systemName: icone) }
            }
            // Toute la ligne se clique, pas seulement son texte.
            .frame(maxWidth: .infinity, alignment: .leading)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .listRowBackground(entree.id == entreeActive ? Color.accentColor.opacity(0.18) : Color.clear)
        .accessibilityAddTraits(entree.id == entreeActive ? .isSelected : [])
        .accessibilityIdentifier("menu_\\(entree.id)")
    }

`
    : '';
  const pile = `${active}    @ViewBuilder private var pile: some View {
        @Bindable var routeur = Routeur.commun
        NavigationStack(path: $routeur.chemin) {
            EtageHumalis(cachee: { !Routeur.commun.chemin.isEmpty }) { ${racine} }
                .navigationDestination(for: Route.self) { route in route.etage.navigationBarBackButtonHidden(routeur.apresConnexion != nil || route.sansRetour || (routeur.chemin == [route] && routeur.entreeOuverte == route)${menu ? ' || entreesDuMenu.contains { $0.route == route }' : ''}) }
        }${insets}
    }
`;
  const largeur = `    #if os(iOS)
    @Environment(\\.horizontalSizeClass) private var classe
    private var large: Bool { classe == .regular }
    #else
    private let large = true
    #endif
`;
  // Un menu que le système a déjà s'enrichit au lieu d'apparaître en double.
  const groupes: Record<string, string> = { fichier: '.newItem', edition: '.pasteboard', presentation: '.toolbar', affichage: '.toolbar', fenetre: '.windowSize', aide: '.help' };
  const menusEcrits = (fonds.menus ?? []).map((m) => `
            ${groupes[simplifier(m.menu)] ? `CommandGroup(after: ${groupes[simplifier(m.menu)]})` : `CommandMenu(${chaineSwift(m.menu)})`} {${m.commandes.map((c) => `
                Button(${chaineSwift(c.titre)}) { Task { await ${c.fonction}() } }${c.raccourci ? touches(c.raccourci) : ''}`).join('')}
            }`).join('');
  // ⌘ +, ⌘ − et ⌘ 0 : dans toute application Mac, sans rien écrire.
  const commandesEcrites = menu || menusEcrits;
  const imprimer = fonds.imprimable ? '\n            CommandeImprimerHumalis()' : '';
  // Sans menu écrit, iPhone et iPad n'ont aucune commande : un « .commands » vide n'y compile pas avant iOS 27.
  const commandes = `${commandesEcrites ? '' : `
        #if os(macOS)`}
        .commands {${commandesEcrites ? `
            #if os(macOS)
            CommandesAgrandirHumalis()${imprimer}
            #endif` : `
            CommandesAgrandirHumalis()${imprimer}`}${menu ? `
            CommandMenu("Aller à") {
                ForEach(entreesDuMenu.prefix(9)) { entree in
                    Button(entree.titre) { Routeur.commun.allerAuMenu(entree.route) }
                        .keyboardShortcut(KeyEquivalent(Character("\\(entree.id + 1)")), modifiers: .command)
                }
            }` : ''}${menusEcrits}
        }${commandesEcrites ? '' : `
        #endif`}`;
  const ongletsVue = fonds.onglets ? ongletsCompactsSwift(fonds.onglets, { lus: fonds.ongletsLus === true, dessin: fonds.dessin !== undefined, seulement: fonds.barreSurOngletsSeulement === true, insets }) : '';
  const contenu = menu
    ? `        Group {
            // Une page de connexion occupe toute la fenêtre : ni menu ni barre latérale.
            if Routeur.commun.chemin.last?.sansRetour == true {
                pile
            } else if large {${fonds.barreLaterale ? `
                #if os(macOS)
                ${fonds.barreLaterale} { pile }
                #else` : ''}
                NavigationSplitView {
                    List {
                        ForEach(groupesDuMenu) { groupe in
                            // « deroulant "Ressources" : » dans le menu : une section dépliable, ouverte au départ.
                            if let titre = groupe.titre {
                                DisclosureGroup(isExpanded: Binding(get: { !groupesFermes.contains(groupe.id) }, set: { ouvert in if ouvert { groupesFermes.remove(groupe.id) } else { groupesFermes.insert(groupe.id) } })) {
                                    ForEach(groupe.entrees) { entree in ligneDuMenu(entree) }
                                } label: {
                                    Text(verbatim: titre)
                                }
                            } else {
                                ForEach(groupe.entrees) { entree in ligneDuMenu(entree) }
                            }
                        }
                    }
                    .navigationTitle(${chaineSwift(nomAffiche)})
                } detail: {
                    pile
                }
                .environment(\\.menuLateral, true)${fonds.barreLaterale ? `
                #endif` : ''}
            } else {
                ${fonds.onglets ? 'ongletsCompacts' : 'pile'}
            }
        }`
    // Des onglets seulement pour le téléphone : l'iPad et le Mac gardent leurs pages, avec leur propre navigation.
    : fonds.onglets ? `        Group {
            #if os(iOS)
            if classe == .compact || UIDevice.current.userInterfaceIdiom == .phone { ongletsCompacts } else { pile }
            #else
            pile
            #endif
        }` : '        pile';
  const inscrire = inscrirePolices(polices);
  const phase = fonds.envois || fonds.envoisSources || fonds.arrierePlan;
  // Une application arrêtée pendant un appel laisse son activité affichée : elle s'enlève au lancement suivant.
  const auLancement = [...(fonds.appels ?? []).map((nom) => `await ActivitesHumalis.terminer(${chaineSwift(nom)})`), ...(fonds.domaine ? ['if let lien = ProcessInfo.processInfo.environment["HUMALIS_ESSAI_LIEN"], let url = URL(string: lien) { Routeur.commun.ouvrirLien(url) }'] : []), ...(fonds.envois ? ['EnvoisGardes.commun.demarrer()'] : []), ...(fonds.envoisSources ? ['EnvoisDesSources.commun.demarrer()'] : []), ...(fonds.arrierePlan ? ['ArrierePlanHumalis.lancerSiEssai()'] : []), ...(fonds.voile ? ['VoileSessionHumalis.installer()'] : []), ...(fonds.compteSecurise ? ['CompteSecuriseHumalis.brancher()'] : []), ...(fonds.locales ? ['LocalesHumalis.demarrerHumalis()'] : []), ...(fonds.preparations ? ['LecturesGardees.commun.demarrer(Preparations.pages, reperes: Preparations.reperes)'] : [])];
  // Les formes reçoivent les adresses (widget, fichier, partage) et rendent les autres aux liens profonds.
  const ouvrir = fonds.formes?.url ? 'FormesHumalis.ouvrir($0)' : 'Routeur.commun.ouvrirLien($0)';
  const racineScene = `RacineHumalis()${fonds.liens || fonds.formes?.url ? `
                .onOpenURL { ${ouvrir} }
                .handlesExternalEvents(preferring: ["*"], allowing: ["*"])` : ''}${auLancement.length ? `
                .task { ${auLancement.join('; ')} }` : ''}${fonds.formes?.racine ?? ''}`;
  const aLaPhase = phase
    ? `
        .onChange(of: phase) { _, nouvelle in${fonds.envois ? `
            if nouvelle == .active { Task { await EnvoisGardes.commun.envoyer() } }` : ''}${fonds.envoisSources ? `
            if nouvelle == .active { Task { await EnvoisDesSources.commun.reessayer() } }` : ''}${fonds.arrierePlan ? `
            if nouvelle == .background { ArrierePlanHumalis.planifier() }` : ''}
        }`
    : '';
  const tacheFond = fonds.arrierePlan
    ? `
        #if os(iOS)
        .backgroundTask(.appRefresh(ArrierePlanHumalis.identifiant)) {
            await tacheArrierePlanHumalis()
            ArrierePlanHumalis.planifier()
        }
        #endif`
    : '';
  return `// Produit par Humalis : l'application.
import SwiftUI${polices.length ? '\nimport CoreText' : ''}

${fonds.formes?.autresCibles ? `// Les widgets, la montre, la télévision et l'App Clip lisent aussi ce dossier : chacun a son point d'entrée.
#if !HUMALIS_AUTRE_CIBLE
` : ''}@main
struct ${nom}App: App {${notifications || fonds.formes?.delegue ? `
    #if os(macOS)
    @NSApplicationDelegateAdaptor(${fonds.formes?.delegue ? 'DelegueFormesHumalis' : 'DelegueNotifications'}.self) private var delegue
    #else
    @UIApplicationDelegateAdaptor(${fonds.formes?.delegue ? 'DelegueFormesHumalis' : 'DelegueNotifications'}.self) private var delegue
    #endif
` : ''}${phase ? `    @Environment(\\.scenePhase) private var phase\n` : ''}
    #if os(macOS)
    /** Une fenêtre gardée par une version d'avant porte un nom que celle-ci ne connaît pas : macOS l'attendrait, et rien ne s'ouvrirait. */
    private let fenetreNeuve: Void = UserDefaults.standard.register(defaults: ["ApplePersistenceIgnoreState": true])
    #endif
${inscrire}
    var body: some Scene {
        WindowGroup${fonds.formes?.residente ? '(id: "principale")' : ''} {
            ${racineScene}
        }${fonds.liens ? `
        .handlesExternalEvents(matching: ["*"])` : ''}${aLaPhase}${tacheFond}
        #if os(macOS)
        .windowResizability(.contentMinSize)
        .defaultSize(width: ${fonds.dessin ? Math.floor(fonds.dessin.largeur * (fonds.dessin.pleine ? 1 : 0.82)) : 1000}, height: ${fonds.dessin ? Math.floor(fonds.dessin.hauteur * (fonds.dessin.pleine ? 1 : 0.82)) : 720})
        #endif${commandes}${fonds.reglages ? `
        #if os(macOS)
        Settings {
            ${fonds.reglages}.vue.frame(minWidth: 480, minHeight: 360)
        }
        #endif` : ''}${fonds.formes?.scenes ?? ''}
    }
}
${fonds.formes?.autresCibles ? '#endif\n' : ''}
/** La pile des pages, l'en-tête et le pied communs, les messages et les questions. */
struct RacineHumalis: View {
${entete || pied || menu || fonds.onglets ? largeur : ''}${fonds.dessin?.barre ? `    #if os(iOS)
    @Environment(\\.horizontalSizeClass) private var classeDessin
    @Environment(\\.colorScheme) private var themeDessin
    /** La barre dessinée, variante par variante : cachée par le CSS, elle laisse la navigation native. */
    private let barreVisible: [Bool] = [${(fonds.dessin.barreVisible ?? [true]).join(', ')}]
    #endif
` : ''}${pile}${ongletsVue}
${fonds.ouverture ? "    /** Pendant l'ouverture, la première page attend sa pause : sa construction ne fait pas sauter les mouvements. */\n    @State private var racineVisible = false\n" : ''}    var body: some View {
${fonds.ouverture ? '        ZStack { Color.clear.ignoresSafeArea(); if racineVisible {\n' : ''}${fonds.dessin?.barre ? `        Group {
            #if os(macOS)
            CoquilleDessineeHumalis(largeur: ${fonds.dessin.largeur}, hauteur: ${fonds.dessin.hauteur}${fonds.dessin.pleine ? ', pleineFenetre: true' : ''}, sansBarre: Routeur.commun.chemin.last?.sansRetour == true) { BarreSite() } contenu: { pile }
            #else
            // Sur iPad en grand, la barre dessinée comme sur le site ; sur iPhone, la navigation native.
            GeometryReader { g in
                if classeDessin == .regular && barreVisible[min(barreVisible.count - 1, VarianteDessinHumalis.indexPour(g.fenetreHumalis(), themeDessin == .dark))] {
                    CoquilleDessineeHumalis(largeur: ${fonds.dessin.largeur}, hauteur: ${fonds.dessin.hauteur}${fonds.dessin.pleine ? ', pleineFenetre: true' : ''}, sansBarre: Routeur.commun.chemin.last?.sansRetour == true) { BarreSite() } contenu: { pile }
                } else {
    ${contenu.replace(/\n/g, '\n    ')}
                }
            }
            #endif
        }` : contenu}${fonds.ouverture ? '\n        } }' : ''}
${fonds.ouverture ? `        .overlay { OuvertureHumalis(duree: ${fonds.ouverture}, racineVisible: $racineVisible) { OuvertureApp() } }
` : ''}        ${fonds.dessin ? '.overlay { if StylesSysteme.actifs { PileMessagesDessineeHumalis() } }\n        .overlay(alignment: .top) { if !StylesSysteme.actifs { PileMessagesHumalis(' : '.overlay(alignment: .top) { PileMessagesHumalis('}${entete ? (menu && !disposition.enteteAvecAutreChose ? 'decalage: large ? 0 : 56' : 'decalage: 56') : ''})${fonds.dessin ? ' }' : ''} }
        .modifier(QuestionHumalis())${notifications ? '\n        #if !HUMALIS_SANS_FENETRE\n        .modifier(SuivreLeLienHumalis())\n        #endif' : ''}${fonds.dessin ? '\n        .overlay { if StylesSysteme.actifs { QuestionDessineeHumalis() } }' : ''}
        .themeHumalis(Apparence.commun.schema)${policeTexte ? `
        .font(.custom(PolicesHumalis.vrai(${chaineSwift(policeTexte)}), size: 17, relativeTo: .body))` : ''}
        #if os(macOS)${fonds.dessin ? '' : '\n        .modifier(AgrandirVueHumalis())'}
        .frame(minWidth: ${fonds.dessin ? 720 : 480}, minHeight: ${fonds.dessin ? 450 : 400})
        #endif
    }
}
${fonds.barreSurOngletsSeulement && fonds.onglets ? `
extension View {
    /** Une page ouverte par-dessus un onglet : la barre d'onglets se cache (iPhone). */
    @ViewBuilder func sansBarreOngletsHumalis() -> some View {
        #if os(iOS)
        self.toolbar(.hidden, for: .tabBar)
        #else
        self
        #endif
    }
}
` : ''}`;
}

/** Les onglets de la barre de l'iPhone : sans « sur … », ou « sur ios », « sur apple », « sur application ». */
function ongletsApple(application: Application): NonNullable<Application['ongletsApplication']> {
  return (application.ongletsApplication ?? []).filter((o) => !o.plateformes || o.plateformes.some((p) => p === 'ios' || p === 'apple' || p === 'application'));
}

function entreesDuMenu(menu: Extract<NoeudVue, { type: 'bloc' }>, app: ContexteApple, valeurs: Valeurs): EntreeMenu[] {
  const entrees: EntreeMenu[] = [];
  // Un lien réservé à certaines plateformes (« sur site et macos : ») compte si la barre latérale (iPad, Mac) en est.
  const liens = menu.corps.flatMap((n) => (n.type === 'bloc' && n.plateforme && n.plateforme.split('+').some((p) => ['macos', 'apple', 'application'].includes(p)) ? n.corps : [n]));
  const ajouter = (n: NoeudVue, groupe?: string): void => {
    if (n.type !== 'element' || n.genre !== 'lien' || n.cible === undefined) return;
    const info = app.pages.get(n.cible);
    if (!info || info.parametres.length > 0) return;
    entrees.push({
      titre: valeurs.enTexte(n.contenu),
      ...(n.reglages?.icone ? { icone: nomIcone(n.reglages.icone) } : {}),
      route: `.${nomRoute(n.cible)}${info.filtres.length ? '()' : ''}`,
      ...(groupe ? { groupe } : {}),
    });
  };
  for (const n of liens) {
    // « deroulant "Ressources" : » : ses liens, rangés sous son titre dans la barre latérale.
    if (n.type === 'bloc' && n.sousMenu) n.corps.forEach((l) => ajouter(l, n.titre ? valeurs.enTexte(n.titre) : '""'));
    else ajouter(n);
  }
  return entrees;
}

function configurationSwift(application: Application, options: OptionsApple): string {
  const mode = application.theme?.mode ?? 'automatique';
  const adresse = (application.site?.adresse ?? '').replace(/\/+$/, '');
  return `// Produit par Humalis : ce que la compilation a décidé.
import Foundation

enum Configuration {
    /** L'adresse du serveur que l'application appelle (--serveur). */
    static let serveur = ${chaineSwift(options.serveur ?? application.sources.find((s) => s.session)?.adresse ?? 'http://localhost:3000')}
${avecCompteSecurise(application) ? `    /** Une API existante (« session astratra » sur une source) : où elle écrit ses messages d'erreur. Rien pour un serveur Humalis. */
    static let erreurDeLApi: String? = ${application.sources.some((s) => s.session) ? chaineSwift(application.sources.find((s) => s.session)!.erreurDans ?? 'message') : 'nil'}\n` : ''}    static let themeDeDepart: Apparence.Mode = .${mode}
    static let adresseDuSite = ${chaineSwift(adresse)}
${application.langues ? `    static let langues: [(code: String, nom: String)] = [${application.langues.map((l) => `(${chaineSwift(l.code)}, ${chaineSwift(l.nom)})`).join(', ')}]\n` : ''}    /** La langue de l'application, envoyée au serveur (Accept-Language) : ses messages arrivent dans la langue affichée, pas dans celle de l'appareil. */
${application.langues?.length ? `    static var langueEnvoyee: String {
        let codes = langues.map(\\.code)
        let gardee = UserDefaults.standard.string(forKey: "humalis:langue")
        let appareil = Locale.preferredLanguages.first.map { String($0.prefix(2)) }
        return [gardee, appareil].compactMap { $0 }.first { codes.contains($0) } ?? codes[0]
    }` : '    static let langueEnvoyee = "fr"'}
}
`;
}

function lisezmoi(nom: string, options: OptionsApple): string {
  return `# ${nom}

Projet SwiftUI produit par Humalis depuis \`${options.source}\` : une seule application native pour iPhone, iPad et Mac.

Le compilateur réécrit ce dossier à chaque compilation : pour du Swift écrit à la main, utilisez \`sur apple "Vue.swift"\` dans le fichier Humalis.

## Lancer

Ouvrez \`${nom}.xcodeproj\` dans Xcode, choisissez un simulateur ou « My Mac », puis lancez. Ou en ligne de commande :

\`\`\`sh
xcodebuild -project ${nom}.xcodeproj -scheme ${nom} -destination 'platform=iOS Simulator,name=iPhone 17 Pro' build
xcodebuild -project ${nom}.xcodeproj -scheme ${nom} -destination 'platform=macOS' build
\`\`\`

Il faut Xcode 16 ou plus récent ; l'application tourne à partir d'iOS 17 et de macOS 14.

${options.serveur ? `L'application appelle le serveur \`${options.serveur}\`. ` : ''}La variable d'environnement \`HUMALIS_SERVEUR\` remplace l'adresse du serveur au lancement, pour essayer, dans une construction Debug seulement (jamais dans l'application publiée).

## Signer et publier

${options.equipe ? `Le projet est réglé pour l'équipe \`${options.equipe}\`.` : "Recompilez avec `--equipe VOTRE_EQUIPE` (les 10 caractères de votre compte Apple Developer) et `--identifiant com.exemple.application`."}

\`\`\`sh
sh publier.sh ipa          # build/ipa/${nom}.ipa : iPhone et iPad, pour l'App Store et TestFlight
sh publier.sh envoyer      # la même archive, envoyée sur App Store Connect (TestFlight)
sh publier.sh pkg          # build/pkg/${nom}.pkg : l'installateur Mac
\`\`\`

La version se donne à la construction : \`HUMALIS_VERSION=1.2.0 HUMALIS_NUMERO=12 sh publier.sh ipa\`. Chaque envoi
demande un numéro plus grand que le précédent.

Sans compte dans Xcode, la clé d'App Store Connect signe, envoie et notarise : \`HUMALIS_ASC_CLE\` (le fichier
\`AuthKey_….p8\`), \`HUMALIS_ASC_CLE_ID\` et \`HUMALIS_ASC_EMETTEUR\`. Pour un installateur Mac distribué hors du
Mac App Store, donnez aussi \`HUMALIS_SIGNATURE_INSTALLEUR="Developer ID Installer: …"\` : l'application est
signée « Developer ID », l'installateur aussi, puis notarisé. Sans ce certificat, le \`.pkg\` n'est pas signé et ne
sert que pour vos propres Mac. Apple demande une version récente d'Xcode pour accepter un envoi.

Le fichier \`Info.plist\` déclare que l'application ne chiffre qu'avec ce que fournit le système (HTTPS, Keychain). Si vous ajoutez votre propre chiffrement en Swift, changez cette déclaration. Avec une adresse \`http://localhost\`, il permet aussi le réseau local : compilez avec \`--serveur https://…\` pour publier.
`;
}

/** Ce que les formes d'application demandent de savoir pour les essayer et les publier. */
function lisezmoiFormes(nom: string, application: Application, formes: FormesProduites): string {
  const f = application.formes;
  const lignes: string[] = [];
  for (const c of formes.cibles) {
    const quoi = c.genre === 'montre' ? "l'application de l'Apple Watch, rangée dans celle de l'iPhone" : c.genre === 'tele' ? "l'application de l'Apple TV (son propre schéma : `-scheme " + c.nom + "`)" : c.genre === 'clip' ? "l'App Clip (une page, sans installation)" : c.nom.endsWith('Widgets') ? 'les widgets, les activités en direct et les tuiles' : c.nom.endsWith('Partage') ? "l'extension de partage" : 'un clavier (Réglages > Général > Clavier > Claviers)';
    lignes.push(`- \`${c.nom}\` : ${quoi}.`);
  }
  if (formes.groupe) lignes.push(`- Le groupe d'applications \`${formes.groupe}\` relie l'application à ses extensions : Xcode le crée avec votre équipe (\`--equipe\`).${formes.groupeMac ? ` Sur Mac, il s'appelle \`<équipe>.${formes.groupe.slice(6)}\` : Apple n'y demande aucune déclaration.` : ''}`);
  if (f?.voitures.length) lignes.push(`- **CarPlay** : Apple doit d'abord accorder à votre compte le droit \`com.apple.developer.carplay-driving-task\` (demande sur developer.apple.com/carplay). Une fois le droit accordé, ajoutez la clé à \`${nom}/${nom}.entitlements\`. Pour essayer avant : le Simulator des Xcode qui l'ont encore (Xcode 16) montre l'écran de voiture (I/O > External Displays > CarPlay), avec \`${nom}/${nom}-simulateur.entitlements\` ; à partir d'Xcode 27, Device Hub remplace le Simulator et son « CarPlay Simulator » demande un vrai iPhone branché par câble, donc le droit accordé.`);
  if (f?.partageRecu) lignes.push("- Le partage reçu : sur Mac, l'application s'ouvre et le lit tout de suite ; sur iPhone, une extension ne peut pas ouvrir l'application : le partage est lu dès qu'on revient dans l'application.");
  if (f?.menusClicDroit.length) lignes.push("- Le clic droit du Finder (Services, Actions rapides) apparaît une fois l'application lancée depuis le dossier Applications.");
  if (f?.commandesVocales.some((v) => v.parametres.length)) lignes.push('- Siri ne reconnaît dans une phrase que des valeurs connues d\'avance : un `{…}` libre est demandé juste après la phrase.');
  if (f?.boutonsNotification.length) lignes.push("- Les boutons des notifications : le serveur donne à la notification la catégorie `humalis.boutons:Accepter|Refuser` (ses boutons, dans l'ordre).");
  return `\n## Formes de l'application\n\n${lignes.join('\n')}\n`;
}

/**
 * Les états de survol d'une vue, numérotés depuis 1 dans cette vue. Leur compteur court sur toute l'application : sans cela,
 * deux dessins identiques d'un composant ne se ressemblaient jamais, et chacun gardait sa copie.
 */
const etatsNumerotes = (code: string): string => {
  const numeros = new Map([...new Set([...code.matchAll(/\bEtatVueHumalis \{ etat(\d+) in/g)].map((m) => m[1]!))].map((n, i) => [n, i + 1] as const));
  return numeros.size === 0 ? code : code.replace(/\betat(\d+)\b/g, (mot, n: string) => (numeros.has(n) ? `etat_${numeros.get(n)}` : mot));
};

/** La question et les messages des pages dessinées, par appareil (Humalis/Dessin.swift). */
function stylesSysteme(css: CssExact, dessin: { largeur: number; hauteur: number; pleine?: true }): string {
  const table = (os: 'ios' | 'macos') => [...css.systeme(dessin, os)].map(([cle, code]) => `            ${chaineSwift(cle)}: ${code},`).join('\n');
  return `
/** La question oui ou non et les messages, dessinés comme sur le site. */
@MainActor enum StylesSysteme {
    static let actifs = true
    static var table: [String: StyleHumalis] {
        #if os(macOS)
        [
${table('macos')}
        ]
        #else
        [
${table('ios')}
        ]
        #endif
    }
}
`;
}

/** Les composants qui affichent une liste, eux-mêmes ou par un composant qu'ils contiennent. */
function composantsAvecListe(application: Application): Set<string> {
  const avec = new Set<string>();
  const contient = (o: unknown): boolean => {
    if (Array.isArray(o)) return o.some(contient);
    if (!o || typeof o !== 'object') return false;
    const n = o as { type?: unknown; nom?: unknown };
    if (n.type === 'repetition' || (n.type === 'composant' && avec.has(String(n.nom)))) return true;
    return Object.values(o).some(contient);
  };
  for (let avant = -1; avant !== avec.size;) {
    avant = avec.size;
    for (const c of application.composants) if (contient(c.vue)) avec.add(c.nom);
  }
  return avec;
}

/** « glisse vers … sur "x" », et l'« action en glissant » d'une page dessinée ; celle d'une liste ordinaire est tenue par le système. */
function blocsQuiGlissent(application: Application, dessinee: boolean): boolean {
  const texte = JSON.stringify([application.ecrans, application.composants, application.disposition]) ?? '';
  return /"declencheur":"glisse"/.test(texte) || (dessinee && /"genre":"glisser"/.test(texte));
}

/** Range dans le dossier d'une extension le Swift dont elle se sert, et les polices, images et sons qu'il nomme. */
function partDeLExtension(fichiers: Map<string, string>, application: string, extension: string): void {
  const sources = new Map<string, string>();
  const depart: string[] = [];
  for (const [chemin, contenu] of fichiers) {
    if (typeof contenu !== 'string' || !chemin.endsWith('.swift')) continue;
    if (chemin.startsWith(`${extension}/`)) depart.push(contenu);
    else if (chemin.startsWith(`${application}/`) && chemin !== `${application}/${application}App.swift`) sources.set(chemin.slice(application.length + 1), contenu);
  }
  const part = partDesWidgets(sources, depart);
  for (const [chemin, contenu] of part.fichiers) fichiers.set(`${extension}/${chemin}`, contenu);
  // Une image dont l'adresse se calcule peut être n'importe laquelle de celles de l'application.
  const imageCalculee = depart.some((c) => /\bsource: \.adresse\((?!"https?:)/.test(c));
  const nommee = (nom: string) => part.texte.includes(nom);
  for (const [chemin, contenu] of [...fichiers]) {
    const ressource = chemin.startsWith(`${application}/`) ? chemin.slice(application.length + 1) : '';
    const image = /^Assets\.xcassets\/([^/]+)\.imageset\//.exec(ressource)?.[1];
    const fichier = /^Ressources\/([^/]+)$/.exec(ressource)?.[1];
    const garde = ressource === 'PrivacyInfo.xcprivacy'
      || (image !== undefined && (imageCalculee || nommee(image)))
      || (fichier !== undefined && (nommee(fichier) || (imageCalculee && /\.(?:png|jpe?g|webp|gif|heic|avif)$/i.test(fichier))));
    if (garde) fichiers.set(`${extension}/${ressource}`, contenu);
  }
  if ([...fichiers.keys()].some((c) => c.startsWith(`${extension}/Assets.xcassets/`))) fichiers.set(`${extension}/Assets.xcassets/Contents.json`, `${JSON.stringify({ info: { author: 'xcode', version: 1 } })}\n`);
}

/** Les fichiers du projet, ou les refus : rien n'est écrit tant qu'une construction manque. */
export function genererProjetApple(complete: Application, options: OptionsApple): { fichiers: Map<string, string>; diagnostics: Diagnostic[] } {
  return avecTon(complete.site?.ton, complete, options, produireProjetApple);
}

function produireProjetApple(complete: Application, options: OptionsApple): { fichiers: Map<string, string>; diagnostics: Diagnostic[] } {
  // L'espace fine disparaît presque dans les polices d'Apple (moins d'un point en gras) : « Quel projet? ».
  const application = avecRefusDits(enBoitesDuSite(sansCalculsFragiles(sansEspaceFine(complete)), 'apple'));
  // Ce qui est comparé à « rien » se découvre en écrivant : on recommence tant qu'il s'en ajoute (riens.ts).
  const riens = new Riens();
  // Les tours de recherche se font sans les pages dessinées, qui ne lisent pas d'autres valeurs et coûtent le plus ;
  // le dernier tour écrit tout, et recommence s'il en trouve encore.
  const sansDessin = { ...application, ecrans: application.ecrans.map(({ dessin: _d, ...e }) => e) };
  for (let connus = -1; connus !== riens.connus.size;) {
    connus = riens.connus.size;
    sansAnnoncer(() => ecrireProjetApple(avecRiens(sansDessin, riens), options, riens));
  }
  for (;;) {
    const connus = riens.connus.size;
    const produit = ecrireProjetApple(avecRiens(application, riens), options, riens);
    if (riens.connus.size === connus) return produit;
  }
}

function ecrireProjetApple(recue: Application, options: OptionsApple, riens: Riens): { fichiers: Map<string, string>; diagnostics: Diagnostic[] } {
  const { application, onglets: textesDesOnglets } = separerOngletsLus(recue);
  const diagnostics = verifier(application);
  const nom = nomApplication(options.nom);
  const cle = `humalis:${simplifier(options.nom) || 'application'}`;
  const refuser = (ligne: number, message: string) => diagnostics.push({ gravite: 'erreur', ligne, message: `${message.replace(/\.$/, '')} : cela n'est pas encore disponible sur la cible Apple.` });
  const avertir = (ligne: number, message: string) => {
    if (!diagnostics.some((d) => d.message === message)) diagnostics.push({ gravite: 'avertissement', ligne, message });
  };

  const types = new Types(application, donneesDe, riens);
  identifierFichesLocales(application, types);
  const fonctions: Portee['fonctions'] = new Map();
  const pages: HotePage['pages'] = new Map(application.ecrans.map((e) => [e.nom, { parametres: e.parametresAdresse ?? [], filtres: e.filtres ?? [] }]));
  const ressources = new Map<string, string>();
  // « utiliser style "./apple.swift" sur apple » : des styles écrits en SwiftUI, recopiés tels quels.
  const stylesNatifs: NonNullable<ContexteApple['stylesNatifs']> = new Map();
  const fichiersSwift: { nom: string; contenu: string }[] = [];
  for (const f of application.fichiersStyle) {
    const contenu = options.fichiersStyle?.get(f.chemin);
    if (langueDuStyle(f.chemin) !== 'swift' || contenu === undefined) continue;
    const os = f.plateforme === 'ios' || f.plateforme === 'macos' ? f.plateforme : undefined;
    const noms = stylesSwiftDu(contenu);
    if (noms.length === 0) avertir(f.ligne, `« ${f.chemin} » ne déclare aucun style : écrivez « struct StyleCarte: ViewModifier { … } » pour le style « carte ».`);
    for (const n of noms) stylesNatifs.set(n, [...(stylesNatifs.get(n) ?? []), { struct: `Style${n}`, ...(os ? { os } : {}) }]);
    const nomFichier = f.chemin.split('/').pop()!;
    fichiersSwift.push({ nom: nomFichier, contenu: os ? `#if os(${os === 'ios' ? 'iOS' : 'macOS'})\n${contenu}\n#endif\n` : contenu });
  }
  const feuilles = application.fichiersStyle.filter((f) => langueDuStyle(f.chemin) === 'css').flatMap((f) => (options.fichiersStyle?.has(f.chemin) ? [{ css: options.fichiersStyle.get(f.chemin)!, ...(f.plateforme === 'ios' || f.plateforme === 'macos' ? { os: f.plateforme } : {}) }] : []));
  const css = new CssApple([...application.css.map((c) => ({ css: c })), ...feuilles], new Set((application.theme?.polices ?? []).filter((p) => p.fichier).map((p) => p.nom)));
  if (css.total > 0) {
    avertir(application.fichiersStyle[0]?.ligne ?? 1, `CSS : ${css.traduites} déclarations sur ${css.total} traduites en SwiftUI (${Math.round((css.traduites * 100) / css.total)} %). Le reste est listé, avec sa raison, dans CSS-SUR-APPLE.md.`);
  }
  // « .humalis-ouverture { background: … } » : la couleur de l'ouverture et de l'écran de lancement.
  const styleOuvertureDe = (os: 'ios' | 'macos') => styleOuverture(feuilles.filter((f) => !('os' in f) || f.os === os).map((f) => f.css));
  const dessinPrincipal = application.ecrans.find((e) => e.dessin)?.dessin;
  const cssExact = dessinPrincipal
    ? new CssExact([...application.css.map((c) => ({ css: c })), ...feuilles], new Set((application.theme?.polices ?? []).map((p) => p.nom)), baseDuSite(application), fichiersDuCss(options.medias))
    : undefined;
  for (const c of application.composants) if (cssExact && !application.composantsExternes.some((x) => x.nom === c.nom)) cssExact.composants.set(c.nom, c);
  if (cssExact) cssExact.imprime = imprimeUnePage(application);
  if (cssExact) cssExact.fenetreLibre = application.ecrans.some((e) => e.dessin?.pleine);
  // La fenêtre principale a au moins 720 points de large, celle des réglages 480 (applicationSwift) ; une barre latérale prend sur la page.
  // Agrandie au double (⌘ +), elle n'offre plus que la moitié : la page prend alors ses règles d'écran étroit, comme dans un navigateur.
  if (cssExact && application.disposition?.barre === undefined && !application.barreLaterale) cssExact.fenetreMinimale = (application.ecrans.some((e) => e.reglages) ? 480 : 720) / 2;
  if (cssExact) cssExact.partagees = new Set(application.partages.map((p) => p.nom));
  const ancres = composantsAncres(application);
  const app: ContexteApple = {
    ...(relitLaPage(application) ? { seRelit: true } : {}),
    css,
    entrees: pagesEntrees(application),
    ...(stylesNatifs.size ? { stylesNatifs } : {}),
    ...(options.mesurer ? { mesurer: true } : {}),
    ...(options.cadres ?? process.env.HUMALIS_ESSAI_CADRES === '1' ? { cadres: true } : {}),
    ...(cssExact ? { cssExact } : {}),
    ...(suitLesFils([application.ecrans, application.composants, application.disposition]) ? { filsSuivis: true } : {}),
    ...(blocsQuiGlissent(application, cssExact !== undefined) ? { glissements: true } : {}),
    ...(application.vibrationAuToucher ? { vibration: true } : {}),
    ...(couleursDesActions(application.theme).length ? { couleursActions: couleursDesActions(application.theme) } : {}),
    ...(application.iconesDessinees?.length ? { iconesDessinees: new Set(application.iconesDessinees.map((i) => i.nom)) } : {}),
    types,
    partages: application.partages,
    fonctions,
    ...(application.langues ? { langues: application.langues } : {}),
    pages,
    cle,
    composants: new Map(application.composants.map((c) => [c.nom, c.parametres])),
    natifs: new Set(application.composantsExternes.filter((c) => c.apple !== undefined).map((c) => c.nom)),
    numeros: new Map(),
    composantsAvecListe: composantsAvecListe(application),
    composantsAncres: ancres,
    porteursAncres: porteursAncres(application, ancres),
    typesNatifs: typesDesNatifs(options.natifs),
    ressource(chemin) {
      const fichier = chemin.replace(/[^A-Za-z0-9._-]/g, '_');
      ressources.set(chemin, fichier);
      return fichier;
    },
    refuser,
    avertir,
    session: false,
    ...(application.theme?.polices.find((p) => p.role === 'titres') ? { policeTitres: application.theme.polices.find((p) => p.role === 'titres')!.nom, graisseTitres: application.theme.polices.find((p) => p.role === 'titres')!.graisse } : {}),
  };

  const portee: Portee = { variables: new Map(), champs: new Map(), fonctions, etatsRequetes: new Set(), besoins: new Set(), langues: application.langues !== undefined };
  const valeurs = new Valeurs(types, portee, (quoi) => refuser(1, `${quoi} ne se traduit pas en Swift`));
  // Le type de retour d'une fonction : celui écrit par la représentation intermédiaire, sinon celui de son premier « rendre ».
  for (const f of application.fonctions) fonctions.set(f.nom, { parametres: f.parametres, retour: f.retour, opt: f.retourOuRien === true, ...(f.attend ? { attend: true } : {}) });
  // Les fonctions qui peuvent lever une erreur (« refuser », ou une fonction qui lève) : « throws » en Swift.
  const levent = new Set<string>();
  for (let change = true; change; ) {
    change = false;
    for (const f of application.fonctions) {
      // Une fonction qui attend (un canal, une tâche) peut lever : un canal fermé, une tâche arrêtée.
      // Une fonction suite ne lève pas à l'appel : son corps tourne dans la fermeture SuiteHumalis.
      if (!f.suite && !levent.has(f.nom) && (f.attend || actionsQuiLevent(f.corps, (nom) => levent.has(nom)))) {
        levent.add(f.nom);
        change = true;
      }
    }
  }
  for (const nom of levent) fonctions.get(nom)!.leve = true;
  for (const f of application.fonctions) {
    portee.variables.clear();
    for (const p of f.parametres) portee.variables.set(p.nom, { code: nomSwift(p.nom), type: p.type, opt: p.ouRien === true, origine: origineParametre(`fonction ${f.nom}`, p.nom) });
    const rendus: { valeur: Parameters<Valeurs['expr']>[0] }[] = [];
    const chercher = (actions: Action[]) => {
      for (const a of actions) {
        if (a.type === 'locale') portee.variables.set(a.nom, { code: nomSwift(a.nom), type: a.typeValeur, opt: false });
        // « pour chaque c dans l : rendre c » : la variable de la boucle est connue de ce qu'on rend.
        if (a.type === 'repetition') portee.variables.set(a.variable, { code: nomSwift(a.variable), type: a.typeVariable ?? (a.liste.type === 'intervalle' ? { genre: 'nombre' } : valeurs.elementDe(valeurs.listePresente(a.liste).type)), opt: false });
        if (a.type === 'rendre') rendus.push({ valeur: a.valeur });
        sousActions(a).forEach(chercher);
      }
    };
    chercher(f.corps);
    const lu = rendus[0] ? valeurs.expr(rendus[0].valeur) : undefined;
    if (lu) fonctions.set(f.nom, { parametres: f.parametres, retour: plusPrecis(f.retour, lu.type), opt: lu.opt || f.retourOuRien === true, ...(levent.has(f.nom) ? { leve: true } : {}), ...(f.attend ? { attend: true } : {}) });
  }
  portee.variables.clear();

  // Une page de la montre, de la télévision ou de la barre des menus n'est pas celle où l'application s'ouvre.
  const horsEntree = (e: Ecran) => e.appareil !== undefined || e.barreSysteme !== undefined;
  const simple = (e: Ecran) => !e.parametresAdresse?.length && e.parent === undefined && !horsEntree(e);
  const entree = application.ecrans.find((e) => e.nom === 'accueil' && simple(e)) ?? application.ecrans.find((e) => simple(e) && e.nom !== 'introuvable') ?? application.ecrans.find(simple) ?? application.ecrans[0];
  app.pageEntree = entree.nom;

  const fichiers = new Map<string, string>();
  if (css.total > 0) fichiers.set('CSS-SUR-APPLE.md', css.rapport());
  const dossier = nom;
  const policeDuTheme = application.theme?.polices.find((p) => p.role === 'texte')?.nom;
  // La vue ordinaire d'un composant peut être retirée à la fin (pages dessinées) : elle ne s'annonce que si elle reste.
  const peutEtreRetires = new Set(cssExact ? application.composants.map((c) => `Composants/${nomComposant(c.nom)}.swift`) : []);
  const ecrire = (chemin: string, contenu: string) => {
    const code = policeDuTheme && chemin.endsWith('.swift') && !chemin.startsWith('Natif/') ? avecPoliceDuTheme(contenu, policeDuTheme) : contenu;
    fichiers.set(`${dossier}/${chemin}`, code);
    if (/^(?:Pages|Composants)\/.*\.swift$|^Humalis\/Fonctions\.swift$/.test(chemin) && !peutEtreRetires.has(chemin)) annoncer(chemin, code);
  };

  for (const f of fichiersSwift) ecrire(`Natif/Styles/${f.nom}`, f.contenu);
  // Page dessinée : un composant à état a une vue par dessin ; deux appels qui donnent le même code partagent la même.
  const vuesDessinees = new Map<string, { nom: string; place: boolean }>();
  app.vueDessinee = (demande) => {
    const base = `${nomComposant(demande.composant.nom)}Dessin`;
    const code = etatsNumerotes(new GenerateurPage({ ...demande.composant, vue: contenuDeLAppel(demande.appel, demande.composant) }, app, demande.composant.parametres, `${base}0`, false, demande).generer());
    let vue = vuesDessinees.get(code);
    if (!vue) {
      vue = { nom: `${base}${[...vuesDessinees.values()].filter((v) => v.nom.startsWith(base) && /^\d+$/.test(v.nom.slice(base.length))).length + 1}`, place: code.includes('let placeDessin: ') };
      vuesDessinees.set(code, vue);
      ecrire(`Composants/${vue.nom}.swift`, code.replaceAll(`${base}0`, vue.nom));
    }
    return vue;
  };
  for (const c of application.composants) ecrire(`Composants/${nomComposant(c.nom)}.swift`, new GenerateurPage(c, app, c.parametres).generer());
  const disposition: Disposition = {};
  for (const [genre, composant, d] of [['entete', 'EnteteSite', application.disposition?.entete], ['pied', 'PiedSite', application.disposition?.pied]] as const) {
    if (!d) continue;
    const menu = genre === 'entete' ? premierMenu(d.ecran.vue) : undefined;
    ecrire(`Composants/${composant}.swift`, new GenerateurPage({ ...d.ecran, nom: composant }, app, [], composant, menu !== undefined).generer());
    const sans = application.ecrans.filter((e) => (genre === 'entete' ? e.sansEntete : e.sansPied)).map((e) => nomRoute(e.nom));
    const cssCommun = app.css.modificateurs([`humalis-${genre}`, ...d.classes], 'bloc');
    if (genre === 'pied') disposition.pied = { nom: composant, sans, colle: d.options.some((o) => o.nom === 'colle'), css: cssCommun };
    else disposition.entete = { nom: composant, sans, css: cssCommun, haut: (JSON.stringify(d.ecran.vue).match(/"type":"element"/g)?.length ?? 0) > 5 };
    if (menu) {
      disposition.menu = entreesDuMenu(menu, app, valeurs);
      disposition.enteteAvecAutreChose = montreAutreChose(d.ecran.vue, menu);
    }
  }
  // « ouverture pendant … : » : son contenu est un composant (un groupe : ses éléments se superposent dans la vue
  // qui le joue, OuvertureHumalis, par-dessus la première page).
  if (application.ouverture) {
    ecrire('Composants/OuvertureApp.swift', new GenerateurPage({ ...application.ouverture.ecran, nom: 'OuvertureApp' }, app, [], 'OuvertureApp').generer());
    ecrire('Humalis/Ouverture.swift', ouvertureSwift(styleOuvertureDe('ios').clair !== undefined, styleOuvertureDe('ios').cachee, styleOuvertureDe('macos').cachee));
  }
  // « barre laterale » : une racine qui porte ses styles, écrite comme une page, à l'échelle de la fenêtre.
  const barre = application.disposition?.barre;
  let barreVisible: boolean[] | undefined;
  if (barre && !dessinPrincipal) {
    avertir(barre.ecran.ligne, "« barre laterale : » n'est dessinée sur Mac et sur iPad qu'avec des pages « dessinee pour … » : sans elles, l'application garde sa barre latérale native, tirée des onglets ou du menu.");
  }
  if (barre && dessinPrincipal) {
    const racine: NoeudVue = { type: 'bloc', genre: 'bloc', options: barre.options, classes: ['humalis-barre-laterale', ...barre.classes], corps: barre.ecran.vue, ligne: barre.ecran.ligne };
    ecrire('Composants/BarreSite.swift', new GenerateurPage({ ...barre.ecran, nom: 'BarreSite', vue: [racine], dessin: dessinPrincipal }, app, [], 'BarreSite').generer());
    // Sur iPad, la barre se dessine dans les variantes où le CSS la montre.
    barreVisible = cssExact!.variantes('ios', dessinPrincipal).map((v) => !cssExact!.resoudre([racine], { largeur: v.largeur, hauteur: dessinPrincipal.hauteur }, 'barre', 'ios', v.sombre, v.portrait, v.hauteur).de(racine)?.masque);
  }
  for (const ecran of application.ecrans) ecrire(`Pages/${nomPage(ecran.nom)}.swift`, new GenerateurPage(ecran, app).generer());
  if (application.fonctions.length > 0) ecrire('Humalis/Fonctions.swift', fonctionsSwift(application, app, portee));
  const identifiantApp = options.identifiant ?? `local.humalis.${simplifier(options.nom).replace(/_/g, '-') || 'application'}`;
  for (const c of application.composants) {
    if (c.gestionnaires.some((g) => g.declencheur === 'arrierePlan')) refuser(c.ligne, '« en arriere plan : » s\'écrit dans une page, pas dans un composant.');
  }
  const avecEnvois = /\b(appelOuGarder|appelReussiOuGarder)\(/.test([...fichiers.values()].join('\n'));
  const avecArrierePlan = application.ecrans.some((x) => x.gestionnaires.some((g) => g.declencheur === 'arrierePlan'));
  const identifiantFond = `${identifiantApp}.arriere-plan`;
  const commandesEcrites = commandesSwift(application, app, portee);
  if (commandesEcrites.menus.length > 0) ecrire('Humalis/Commandes.swift', commandesEcrites.code);
  const lusApple = ongletsApple(application);
  const ongletsSwift = (lusApple.length ? lusApple : undefined)?.map((o) => {
    if (!app.pages.has(o.page) || app.pages.get(o.page)!.parametres.length > 0) refuser(o.ligne, `l'onglet « ${o.titre} » vise la page « ${o.page} », qui n'existe pas ou attend un paramètre.`);
    const du = new Set((application.iconesDessinees ?? []).map((x) => x.nom));
    // « messages » et « messages-plein » dans le fichier d'icônes du projet : la seconde est celle de la page ouverte.
    const dessinee = o.icone && du.has(o.icone) ? { dessinee: { nom: o.icone, ...(du.has(`${o.icone}-plein`) ? { pleine: `${o.icone}-plein` } : {}) } } : {};
    return { titre: o.titre, route: `Route${routeSimple(o.page, app)}`, icone: o.icone && !dessinee.dessinee ? nomIcone(o.icone) : 'circle', ...dessinee };
  });
  if (ongletsSwift && (textesDesOnglets || ongletsSwift.some((o) => o.dessinee))) {
    ecrire('Humalis/BarreOnglets.swift', BARRE_ONGLETS_SWIFT + (ongletsSwift.some((o) => o.dessinee) ? ICONES_ONGLETS_SWIFT : ''));
    // Les noms et les badges des onglets de l'iPhone, dans l'ordre de sa barre.
    if (textesDesOnglets) ecrire('Composants/OngletsLus.swift', new GenerateurPage(textesDesOnglets, app, [], 'OngletsLus').genererOnglets(lusApple.map((o) => application.ongletsApplication!.indexOf(o))));
  }
  const pageReglages = application.ecrans.find((x) => x.reglages);
  if (pageReglages && (app.pages.get(pageReglages.nom)?.parametres.length ?? 0) > 0) refuser(pageReglages.ligne, `« page "${pageReglages.nom}" en reglages » : une page de réglages n'attend pas de paramètre.`);
  if (application.preparations?.length) ecrire('Humalis/Preparations.swift', preparationsSwift(application, app, portee));
  if (avecArrierePlan) ecrire('Humalis/ArrierePlan.swift', arrierePlanSwift(application, app, portee, identifiantFond, avecEnvois));
  if (avecEnvois) ecrire('Humalis/Envois.swift', ENVOIS_SWIFT);

  if (!simple(entree)) refuser(entree.ligne, `la page d'entrée « ${entree.nom} » attend un paramètre`);
  const cheminsPages = cheminsDesPages(application);
  ecrire('Humalis/Routes.swift', routesSwift(application, app, entree, cheminsPages));
  const notifications = activeLesNotifications(application);
  // « mettre a jour activite » : le serveur envoie la mise à jour par APNs, au jeton que l'application lui donne.
  const jetonActivite = (application.formes?.activites.length ?? 0) > 0 && JSON.stringify(application.serveurs ?? []).includes('"type":"activite"');
  if (jetonActivite && !options.equipe) avertir(1, "« mettre a jour activite » : sans --equipe, l'activité en direct ne peut pas recevoir les mises à jour du serveur. Compilez avec --equipe.");
  // Les formes d'application (widget, Siri, Spotlight, montre…) : leurs fichiers, et les cibles de plus du projet.
  const formes = aDesFormes(application)
    ? genererFormesApple({ application, app, portee, nom, nomAffiche: application.site?.nom ?? options.nom, identifiant: identifiantApp, ...(options.equipe ? { equipe: options.equipe } : {}), liens: application.liensProfonds !== undefined, notifications, jetonActivite: jetonActivite && options.equipe !== undefined })
    : undefined;
  for (const [chemin, contenu] of formes?.fichiers ?? []) {
    if (chemin.startsWith(`${dossier}/`)) ecrire(chemin.slice(dossier.length + 1), contenu);
    else fichiers.set(chemin, contenu);
  }
  // Les styles ne sont connus qu'une fois toutes les pages et tous les widgets écrits.
  if (cssExact || application.iconesDessinees?.length) {
    const systeme = cssExact && dessinPrincipal ? stylesSysteme(cssExact, dessinPrincipal) : '@MainActor enum StylesSysteme {\n    static let actifs = false\n    static let table: [String: StyleHumalis] = [:]\n}\n';
    ecrire('Humalis/Impression.swift', IMPRESSION_SWIFT);
    ecrire('Humalis/Dessin.swift', dessinSwift(cssExact) + systeme + tablesDessin(application.iconesDessinees ?? [], cssExact?.iconesDeMasque ?? [], (cssExact ?? new CssExact([], new Set())).swift()));
  }
  const stylesParNumero = cssExact !== undefined && cssExact.table.length > SEUIL_DES_STYLES;
  if (notifications && !options.equipe) avertir(1, "« activer notifications » : sans --equipe, l'application demande la permission mais ne peut pas recevoir de notification d'Apple. Compilez avec --equipe pour qu'elle les reçoive.");
  const policesCopiees = (application.theme?.polices ?? []).flatMap((p) => (p.fichier && /\.(ttf|otf|woff2?)$/i.test(p.fichier) && options.polices?.has(p.fichier) ? [{ fichier: p.fichier, nom: p.nom, ...(p.graisse !== undefined ? { graisse: p.graisse } : {}) }] : [])).filter((p, i, toutes) => toutes.findIndex((q) => q.fichier === p.fichier && q.nom === p.nom && q.graisse === p.graisse) === i);
  if (aUneConnexion(application)) ecrire('Humalis/Voile.swift', VOILE_SWIFT);
  const appels = [...new Set([...JSON.stringify([application.ecrans, application.composants, application.disposition ?? null]).matchAll(/"partout":true,(?:"ligne":\d+,)?"activite":"([^"\\]+)"/g)].map((m) => m[1]!))];
  let codeApplication = applicationSwift(nom, application.site?.nom ?? options.nom, entree, disposition, policesCopiees.map((p) => ({ ...p, fichier: nomFichierPlat(p.fichier) })), application.theme?.polices.find((p) => p.role === 'texte')?.nom, notifications, { ...(dessinPrincipal ? { dessin: { ...dessinPrincipal, barre: application.disposition?.barre !== undefined, ...(barreVisible ? { barreVisible } : {}) } } : {}), barreLaterale: application.barreLaterale, liens: application.liensProfonds !== undefined, domaine: application.liensProfonds?.domaine !== undefined, envois: avecEnvois, envoisSources: application.envoisGardes !== undefined, arrierePlan: avecArrierePlan, preparations: !!application.preparations?.length, locales: avecDonneesLocales(application), compteSecurise: avecCompteSecurise(application), ...(ongletsSwift ? { onglets: ongletsSwift, ...(textesDesOnglets ? { ongletsLus: true } : {}) } : {}), ...(application.barreSurOngletsSeulement ? { barreSurOngletsSeulement: true } : {}), ...(commandesEcrites.menus.length ? { menus: commandesEcrites.menus } : {}), ...(pageReglages ? { reglages: `Route${routeSimple(pageReglages.nom, app)}` } : {}), ...(formes ? { formes: formes.app } : {}), ...(application.ouverture ? { ouverture: application.ouverture.duree } : {}), ...(aUneConnexion(application) ? { voile: true } : {}), ...(appels.length ? { appels } : {}), ...(cssExact?.imprimable ? { imprimable: true } : {}) });
  if (application.formes?.erreurArrive) {
    ecrire('Humalis/CaptureErreurs.swift', captureErreursSwift(captureClient(application.formes)));
    // La page en cours, pour « erreur.page » : dans le « didSet » que la pile des pages a déjà (Swift n'en accepte qu'un).
    const suiviDeLaPile = 'didSet { if chemin.count < oldValue.count {';
    for (const [chemin, code] of fichiers) {
      if (typeof code === 'string' && code.includes(suiviDeLaPile)) fichiers.set(chemin, code.replace(suiviDeLaPile, 'didSet { CaptureErreurs.page = chemin.last.map { String(describing: $0) } ?? ""; if chemin.count < oldValue.count {'));
    }
    // Une police du thème a déjà son « init() » : la capture s'y installe en premier.
    codeApplication = codeApplication.includes('    init() {')
      ? codeApplication.replace('    init() {', '    init() {\n        CaptureErreurs.installer()')
      : codeApplication.replace(`struct ${nom}App: App {`, `struct ${nom}App: App {\n    init() { CaptureErreurs.installer() }`);
  }
  // « mises a jour depuis » : sur Mac, Sparkle cherche la nouvelle version au lancement.
  const misesAJour = misesAJourNatives(application, options.cleMisesAJour);
  if (misesAJour) {
    const demarrer = '#if os(macOS)\n        MisesAJourHumalis.demarrer()\n        #endif';
    codeApplication = codeApplication.includes('    init() {')
      ? codeApplication.replace('    init() {', `    init() {\n        ${demarrer}\n       `)
      : codeApplication.replace(`struct ${nom}App: App {`, `struct ${nom}App: App {\n    init() {\n        ${demarrer}\n    }`);
    ecrire('Humalis/MisesAJour.swift', MISES_A_JOUR_SWIFT);
  }
  ecrire(`${nom}App.swift`, codeApplication);
  if (disposition.menu?.length) ecrire('Humalis/Menu.swift', menuSwift(disposition.menu));
  const widgets = `${nom}Widgets/WidgetsDuSysteme.swift`, codeWidgets = fichiers.get(widgets);
  if (typeof codeWidgets === 'string' && cssExact && policesCopiees.length) {
    fichiers.set(widgets, codeWidgets.replace('import WidgetKit\n', 'import WidgetKit\nimport CoreText\n').replace('struct WidgetsHumalis: WidgetBundle {\n', () => `struct WidgetsHumalis: WidgetBundle {${inscrirePolices(policesCopiees.map((p) => ({ ...p, fichier: nomFichierPlat(p.fichier) })))}`));
  }
  for (const p of policesCopiees) ecrire(`Ressources/${nomFichierPlat(p.fichier)}`, contenuBinaire(options.polices!.get(p.fichier)!));
  ecrire('Humalis/Configuration.swift', configurationSwift(application, options));
  if (application.sources.length > 0) ecrire('Humalis/Sources.swift', sourcesSwift(application));

  // Les variables partagées peuvent citer des types de fiches : avant Donnees.swift.
  portee.variables.clear();
  ecrire('Humalis/Partage.swift', partageSwift(application.partages, types, cle, valeurs, formes?.groupe !== undefined, formes?.suivies, partagesDuServeur(application), new Set(application.partages.map((p) => p.nom).filter((nom) => [...application.ecrans, ...application.composants].some((e) => e.etatsRequetes?.includes(nom)))), valeursLuesDehors(application), aUneConnexion(application) ? partagesDeLaPersonne(application) : undefined));

  if (avecDonneesLocales(application)) {
    ecrire('Humalis/DonneesLocales.swift', DONNEES_LOCALES_SWIFT);
    ecrire('Humalis/Locales.swift', localesDuProgramme(application, types, cle));
  }
  if (avecCompteSecurise(application)) {
    ecrire('Humalis/CompteSecurise.swift', COMPTE_SECURISE_SWIFT);
    ecrire('Humalis/Verrouillage.swift', VERROUILLAGE_SWIFT);
  }

  // La vue ordinaire d'un composant que seules des pages dessinées appellent ne servirait à rien.
  if (cssExact) {
    for (let retires = true; retires;) {
      retires = false;
      for (const c of application.composants) {
        const chemin = `${dossier}/Composants/${nomComposant(c.nom)}.swift`;
        if (!fichiers.has(chemin) || [...fichiers].some(([f, code]) => f !== chemin && typeof code === 'string' && new RegExp(`\\b${nomComposant(c.nom)}\\(`).test(code))) continue;
        fichiers.delete(chemin);
        retires = true;
      }
    }
  }
  for (const chemin of peutEtreRetires) {
    const code = fichiers.get(`${dossier}/${chemin}`);
    if (typeof code === 'string') annoncer(chemin, code);
  }
  // Ce que les feuilles demandent et que le dessin ne reprend pas : dit, avec la raison, jamais passé sous silence.
  if (cssExact && cssExact.nonRepris.size > 0) {
    fichiers.set('DESSIN-SUR-APPLE.md', rapportDuDessin(cssExact.nonRepris, 'iPhone, iPad et Mac'));
    avertir(application.fichiersStyle[0]?.ligne ?? 1, `Pages dessinées : ${cssExact.nonRepris.size} règles ou valeurs CSS ne sont pas reprises. La liste, avec la raison de chacune, est dans DESSIN-SUR-APPLE.md.`);
  }
  const pagesCode = [...fichiers.values()].join('\n');
  ecrire('Humalis/Valeurs.swift', VALEURS_SWIFT + NOTES_SWIFT);
  if (/TexteMisEnForme(Dessine)?Humalis\(/.test(pagesCode)) ecrire('Humalis/MiseEnForme.swift', MISE_EN_FORME_APPLE);
  if (pagesCode.includes('TexteMisEnFormeDessineHumalis(')) ecrire('Humalis/CodeDessine.swift', CODE_DESSINE_APPLE);
  if (pagesCode.includes('HumalisJournal.')) ecrire('Humalis/Journal.swift', JOURNAL_SWIFT);
  const avecMatrices = utiliseMatrices(application);
  if (avecMatrices) ecrire('Humalis/Matrices.swift', MATRICES_SWIFT);
  if (utiliseFourier(application)) ecrire('Humalis/Fourier.swift', FOURIER_SWIFT);
  if (utilisePersistance(application)) ecrire('Humalis/Parties.swift', PERSISTANCE_SWIFT);
  if (utiliseXml(application)) ecrire('Humalis/XmlHumalis.swift', XML_SWIFT);
  // Les tableaux de données des pages : l'exécuteur de repli en Swift, et les fichiers lus, joints à l'application
  // sous le nom que cheminTableauHumalis cherche.
  if (/\bDonneesTableauHumalis\b|\bTableauDonnees(Dessine)?Humalis\(/.test(pagesCode)) {
    if (/\bTableauDonneesDessineHumalis\(/.test(pagesCode)) ecrire('Humalis/TableauDessine.swift', TABLEAU_DESSINE_SWIFT);
    ecrire('Humalis/Tableaux.swift', TABLEAUX_SWIFT);
    ecrire('Humalis/TableauxPages.swift', TABLEAUX_PAGE_SWIFT);
    for (const [chemin, contenu] of options.donneesTableaux ?? []) ecrire(`Ressources/${chemin.replace(/^\.\//, '').replace(/[^A-Za-z0-9._-]/g, '_')}`, contenuBinaire(contenu.toString('base64')));
  }
  ecrire('Humalis/Formats.swift', FORMATS_SWIFT);
  ecrire('Humalis/Interface.swift', INTERFACE_SWIFT);
  ecrire('Humalis/Couleurs.swift', couleursSwift(application.theme));
  ecrire('Humalis/Messages.swift', MESSAGES_SWIFT);
  ecrire('Humalis/Systeme.swift', SYSTEME_SWIFT);
  if (relitLaPage(application)) ecrire('Humalis/Relecture.swift', relectureSwift(!!application.pagesGardees));
  if (application.vibrationAuToucher) ecrire('Humalis/Vibration.swift', VIBRATION_SWIFT);
  if (avecReunion(application)) ecrire('Humalis/Reunion.swift', REUNION_SWIFT);
  ecrire('Humalis/Minuteries.swift', MINUTERIES_SWIFT);
  ecrire('Humalis/Memoire.swift', MEMOIRE_SWIFT);
  // « quand une erreur arrive » avec un secret : les rapports partent vers le serveur (Serveur.base), qui ajoute la clé.
  const avecIaAppareil = utiliseIaAppareilApple(application);
  const avecRepliIa = Boolean(application.iasAppareil?.some((ia) => ia.repliServeur));
  const reseau = /\b(Serveur\.commun|Session\.commun|GardeHumalis|SalonHumalis)\b/.test(pagesCode) || captureClient(application.formes).relais || avecRepliIa;
  // Le multijoueur : les salons du serveur Humalis (salons.ts).
  if (/\bSalonHumalis\b/.test(pagesCode)) ecrire('Humalis/Salons.swift', SALONS_SWIFT);
  // Parler en direct avec une IA, et les sons en cours (voix.ts).
  const sonsSuivis = suitLesSons([application.ecrans, application.composants, application.disposition]);
  const enDirect = /\bConversationHumalis\b/.test(pagesCode);
  if (enDirect) ecrire('Humalis/Voix.swift', VOIX_SWIFT);
  // « dicter dans champ "Message" ».
  const avecDictee = /\bDicteeHumalis\b|\bdicteePossibleHumalis\(/.test(pagesCode);
  if (avecDictee) ecrire('Humalis/Dictee.swift', dicteeSwift(application, /\bEnregistrementHumalis\b/.test(pagesCode)));
  if (/\bOndeDuMicroHumalis\(/.test(pagesCode)) ecrire('Humalis/OndeDuMicro.swift', ondeMicroSwift({ enregistrement: /\bEnregistrementHumalis\b/.test(pagesCode), dictee: avecDictee }));
  if (sonsSuivis) ecrire('Humalis/Sons.swift', SONS_SWIFT);
  // La session est lue par le serveur : les deux vont ensemble.
  const avecParlerAgent = /\bparlerAgent(?:OuEchouer)?\(/.test(pagesCode);
  // Les expériences : le seau recopié, la clé dans UserDefaults, les mesures par le client réseau (experiences-natif.ts).
  if (application.experiences?.length) ecrire('Humalis/Experiences.swift', experiencesSwift(application));
  if (reseau || application.sources.length > 0 || experiencesParlentAuReseau(application)) {
    const lu = application.pagesGardees ? serveurSwiftAvecLectures(serveurSwift(application)) : serveurSwift(application);
    const phrases = phrasesHorsLigne(application), envois = application.envoisGardes !== undefined, avecFile = envois ? serveurSwiftAvecEnvois(lu) : lu;
    // « pages gardees » : l'état du serveur, un seul pour toute l'application.
    const codeServeur = avecPageDePortail(application.pagesGardees ? serveurSwiftAvecEtat(avecFile, phrases) : avecFile, 'swift');
    if (application.pagesGardees) {
      ecrire('Humalis/LecturesGardees.swift', lecturesFraichesSwift(lecturesSwiftAvecEtat(envois ? lecturesSwiftAvecEnvois(LECTURES_GARDEES_SWIFT) : LECTURES_GARDEES_SWIFT, envois, phrases), application));
      ecrire('Humalis/EtatServeur.swift', etatServeurSwift(envois, phrases));
    }
    if (application.envoisGardes) {
      const file = avecNomsDesSources(envoisSourcesSwift(application), nomSwift);
      ecrire('Humalis/EnvoisSources.swift', application.pagesGardees ? envoisSwiftAvecEtat(file) : file);
    }
    ecrire(
      'Humalis/Serveur.swift',
      (avecParlerAgent ? codeServeur.replace('\n}\n\n/** Un champ du formulaire est du texte', `\n${AGENTS_SERVEUR_SWIFT}\n}\n\n/** Un champ du formulaire est du texte`) : codeServeur) + (emploieLesSuites(application) ? SUITES_SWIFT : ''),
    );
    // Les limites des données, vérifiées avant l'envoi comme sur le serveur.
    ecrire('Humalis/Limites.swift', limitesSwift(limitesDesRoutes(application.serveurs, camelJson)));
  }
  if (emploieSonValeur(application)) {
    ecrire('Humalis/LecteurMedia.swift', avecSonsSuivisSwift(lecteurMediaSourceSwift((reseau || application.sources.length > 0) && emploieRendSource(application)), sonsSuivis));
  }
  if (avecParlerAgent) {
    // Les routes d'agents que les pages appellent : leurs demandes encore en attente reviennent à l'ouverture.
    const routesAgents = new Map<string, string>();
    JSON.stringify([application.ecrans, application.composants], (_cle, v: unknown) => { const a = v as { type?: string; route?: string; agent?: string }; if (a && typeof a === 'object' && a.type === 'parlerAgent' && a.route && a.agent) routesAgents.set(a.route, a.agent); return v; });
    ecrire('Humalis/Agents.swift', AGENTS_SWIFT.replace('ROUTES_AGENTS', () => `[${[...routesAgents].map(([route, agent]) => `(route: ${chaineSwift(route)}, agent: ${chaineSwift(agent)})`).join(', ')}]`));
    const appPath = `${dossier}/${nom}App.swift`;
    const contenuApp = fichiers.get(appPath);
    if (typeof contenuApp === 'string') {
      fichiers.set(appPath, contenuApp.replace('        .modifier(QuestionHumalis())', '        .overlay(alignment: .bottom) { PileAccordsAgentHumalis() }\n        .modifier(QuestionHumalis())'));
    }
  }
  const avecGgufApple = emploieModeleGguf(application);
  const avecOnnxApple = emploieModeleOnnx(application);
  const localIa = /^http:\/\/(localhost|127\.0\.0\.1)([:/]|$)/i.test(options.serveur ?? '')
    || Object.values(options.modelesIa ?? {}).some((m) => /^http:\/\/(localhost|127\.0\.0\.1)([:/]|$)/i.test(m.adresse));
  // La parole : la reconnaissance et les voix du système, sur l'appareil.
  // whisper.cpp (XCFramework officiel recopié par la commande) : seulement si la page transcrit avec un modèle déclaré.
  const modeleParole = emploiDeLaParole(application).transcrire !== undefined ? modeleDeTranscription(options.modelesIa) : undefined;
  const whisperApple = modeleParole && options.whisperApple ? { modele: modeleParole, autoriserLocal: /^http:\/\/(localhost|127\.0\.0\.1)([:/]|$)/i.test(modeleParole.reglage.adresse) } : undefined;
  if (utiliseParoleApple(application)) ecrire('Humalis/Parole.swift', paroleSwift(application, whisperApple));
  if (whisperApple) for (const [chemin, contenu] of paquetWhisperApple(PUBLICATION_WHISPER_APPLE, EMPREINTE_WHISPER_APPLE)) fichiers.set(chemin, contenu);
  else diagnostics.push(...avertissementModeleNatif(application, options.modelesIa, 'Apple'));
  const avecVisionApple = utiliseVision(application);
  if (avecVisionApple) {
    ecrire('Humalis/Vision.swift', visionSwift(modelesVisionDeclares(application, options.modelesIa)));
    for (const [fichier, contenu] of options.modelesVision ?? []) ecrire(`Ressources/${fichier}`, contenuBinaire(contenu.toString('base64')));
    for (const [chemin, contenu] of paquetVisionApple(options.visionApple !== false)) fichiers.set(chemin, contenu);
  }
  const avecOptimApple = utiliseHighs({
    ecrans: application.ecrans,
    composants: application.composants,
    fonctions: application.fonctions,
    partages: application.partages,
  });
  if (avecOptimApple) {
    ecrire('Humalis/Optim.swift', OPTIM_SWIFT);
    for (const [chemin, contenu] of paquetOptimApple(options.optimApple !== false)) fichiers.set(chemin, contenu);
    const existant = fichiers.get('LICENCES-TIERCES.md');
    fichiers.set('LICENCES-TIERCES.md', existant ? `${existant}\n\n${licencesTiercesHighs('mobile')}` : licencesTiercesHighs('mobile'));
  }
  const avecSymboliqueApple = utiliseSymbolique({
    ecrans: application.ecrans,
    composants: application.composants,
    fonctions: application.fonctions,
    partages: application.partages,
  });
  if (avecSymboliqueApple) {
    ecrire('Humalis/Symbolique.swift', SYMBOLIQUE_SWIFT);
    for (const [chemin, contenu] of paquetSymboliqueApple(options.symboliqueApple !== false)) fichiers.set(chemin, contenu);
    const existant = fichiers.get('LICENCES-TIERCES.md');
    fichiers.set('LICENCES-TIERCES.md', existant ? `${existant}\n\n${licencesTiercesSymboliquePur('mobile')}` : licencesTiercesSymboliquePur('mobile'));
  }
  // Le téléchargement borné des modèles (en flux, coupé au-delà de la taille maximale), partagé par les modèles de texte et de parole.
  if (avecIaAppareil || whisperApple) ecrire(NOM_TELECHARGEMENT_SWIFT, TELECHARGEMENT_BORNE_SWIFT);
  if (avecIaAppareil) {
    ecrire('Humalis/IaAppareil.swift', iaAppareilSwift(application, options.modelesIa, localIa) + conversationsIaSwift(application));
    // Les agents de l'appareil : la boucle portée en Swift.
    if (utiliseAgentsAppareilApple(application)) {
      const avecCompte = reseau || application.sources.length > 0;
      ecrire('Humalis/AgentsAppareil.swift', agentsAppareilSwift(application, avecCompte));
      // La mémoire des agents de l'appareil suit le compte dès le lancement.
      const cheminApp = `${dossier}/${nom}App.swift`;
      const codeApp = fichiers.get(cheminApp);
      if (avecCompte && typeof codeApp === 'string') fichiers.set(cheminApp, codeApp.replace('        .modifier(QuestionHumalis())', '        .task { AgentsAppareil.commun.suivreLeCompte() }\n        .modifier(QuestionHumalis())'));
    }
    if (avecGgufApple) {
      for (const [chemin, contenu] of paquetLlamaApple(Boolean(options.llamaApple))) fichiers.set(chemin, contenu);
    }
    if (avecOnnxApple) {
      for (const [chemin, contenu] of paquetOnnxApple(Boolean(options.onnxApple))) fichiers.set(chemin, contenu);
    }
  }
  // Une vue Swift écrite à la main peut aussi appeler la connexion Apple ou Google.
  const codeAvecNatifs = [pagesCode, ...[...(options.natifs ?? [])].map(([, natif]) => natif.contenu)].join('\n');
  if (/\bseConnecter(Avec(Apple|Google)|ParAPI)\(|\baccordGoogle(OuDire)?\(/.test(codeAvecNatifs)) ecrire('Humalis/Connexions.swift', CONNEXIONS_SWIFT);
  if (application.langues) ecrire('Humalis/Langues.swift', LANGUES_SWIFT);
  const tout = [...fichiers.values()].join('\n');
  const avecMesures = Boolean(options.mesurer) || emploieLesMesures(application);
  const fichiersJeux = new Set([
    'Humalis/Jeux.swift', 'Humalis/Jeux3D.swift', 'Humalis/Physique.swift', 'Humalis/Mesures.swift',
    'Humalis/CartesTuiles.swift', 'Humalis/Dessins3D.swift', 'Humalis/TexturesKtx2.swift', 'Humalis/Realiste.swift',
  ]);
  for (const [chemin, contenu] of fichiersElements(tout, avecMesures, emploieLesMatieresFines(application, options.medias), emploieLaRefraction(application, options.medias))) {
    const suivi = chemin === 'Humalis/Jeux.swift' ? avecSonsSuivisSwift(contenu, sonsSuivis) : contenu;
    ecrire(chemin, chemin === 'Humalis/Jeux.swift' && enDirect ? sansReprendreLeMicro(suivi) : suivi);
  }
  // La physique : Humalis/Physique.swift, et Jolt compilé dans le paquet local JoltHumalis.
  const physique = /\b(PhysiqueHumalis|MondePhysiqueHumalis)\b/.test(tout);
  if (physique) {
    ecrire('Humalis/Physique.swift', filtrerMesures(PHYSIQUE_SWIFT, avecMesures));
    for (const [chemin, contenu] of paquetJolt(options.jolt)) fichiers.set(chemin, contenu);
  }
  const avecKtx2 = /\b(Scene3dHumalis|Camera3dHumalis)\b/.test(tout) && emploieDesTexturesKtx2(application, options.medias);
  if (avecKtx2) {
    const paquetBasis = 'TexturesHumalis';
    const racineB = `${paquetBasis}/Sources/${paquetBasis}`;
    const avecSourcesBasis = options.basis !== undefined && options.basis.size > 0;
    const defs = avecSourcesBasis ? ', .define("HUMALIS_AVEC_BASIS", to: "1"), .define("BASISD_SUPPORT_KTX2", to: "1"), .define("BASISD_SUPPORT_KTX2_ZSTD", to: "1"), .define("BASISU_SUPPORT_SSE", to: "0")' : '';
    fichiers.set(`${paquetBasis}/Package.swift`, `// swift-tools-version:5.9
// Produit par Humalis : transcodeur KTX2 (Basis Universal ${VERSION_BASIS}, licence Apache-2.0) et sa couche C.
import PackageDescription

let package = Package(
    name: "${paquetBasis}",
    platforms: [.iOS("${VERSION_IOS}"), .macOS("${VERSION_MACOS}")],
    products: [.library(name: "${paquetBasis}", targets: ["${paquetBasis}"])],
    targets: [
        .target(
            name: "${paquetBasis}",
            path: "Sources/${paquetBasis}",
            exclude: [${avecSourcesBasis ? '"BasisUniversal/LICENSE", "BasisUniversal/zstd/LICENSE"' : ''}],
            publicHeadersPath: "include",
            cxxSettings: [.headerSearchPath("."), .define("NDEBUG", .when(configuration: .release))${defs}]
        ),
    ],
    cxxLanguageStandard: .cxx17
)
`);
    fichiers.set(`${racineB}/include/textures_humalis.h`, TEXTURES_H);
    fichiers.set(`${racineB}/textures_humalis.cpp`, TEXTURES_CPP);
    for (const [c, contenu] of options.basis ?? []) fichiers.set(`${racineB}/${c}`, contenu);
    ecrire('Humalis/TexturesKtx2.swift', `// Produit par Humalis : branchement du transcodeur Basis Universal (.ktx2) pour Metal.
import Foundation
import TexturesHumalis

@MainActor enum InitTexturesKtx2Humalis {
    static let pret: Bool = {
        TranscodeurKtx2Humalis.transcoder = { donnees, formatCible in
            var sortie = HTTextureDecodee()
            let ok: Int32 = donnees.withUnsafeBytes { ptr in
                guard let base = ptr.bindMemory(to: UInt8.self).baseAddress else { return 0 }
                return ht_transcoder_ktx2(base, Int32(donnees.count), formatCible, &sortie)
            }
            guard ok == 1, let buf = sortie.donnees, sortie.tailleOctets > 0 else { return nil }
            let copie = Data(bytes: buf, count: Int(sortie.tailleOctets))
            var niveaux: [NiveauKtx2Humalis] = []
            let nbNiv = max(1, min(16, Int(sortie.niveaux)))
            withUnsafeBytes(of: sortie.largeursNiveaux) { lw in
                withUnsafeBytes(of: sortie.hauteursNiveaux) { lh in
                    withUnsafeBytes(of: sortie.decalagesNiveaux) { lo in
                        withUnsafeBytes(of: sortie.taillesNiveaux) { lt in
                            let wPtr = lw.bindMemory(to: Int32.self)
                            let hPtr = lh.bindMemory(to: Int32.self)
                            let oPtr = lo.bindMemory(to: Int32.self)
                            let tPtr = lt.bindMemory(to: Int32.self)
                            for k in 0..<nbNiv {
                                niveaux.append(NiveauKtx2Humalis(largeur: Int(wPtr[k]), hauteur: Int(hPtr[k]), decalage: Int(oPtr[k]), taille: Int(tPtr[k])))
                            }
                        }
                    }
                }
            }
            let w = Int(sortie.largeur), h = Int(sortie.hauteur), fmt = sortie.format
            ht_liberer_texture(&sortie)
            return TextureKtx2Humalis(largeur: w, hauteur: h, format: fmt, donnees: copie, niveaux: niveaux)
        }
        return true
    }()
}
`);
    const appPath = `${dossier}/${nom}App.swift`;
    const appCode = fichiers.get(appPath);
    if (appCode) {
      if (appCode.includes('init() {')) {
        fichiers.set(appPath, appCode.replace('init() {', 'init() { _ = InitTexturesKtx2Humalis.pret;'));
      } else {
        fichiers.set(appPath, appCode.replace(`struct ${nom}App: App {`, `struct ${nom}App: App {\n    init() { _ = InitTexturesKtx2Humalis.pret }`));
      }
    }
  }
  // Le son 3d : Humalis/Son3D.swift, et miniaudio compilé dans le paquet local SonHumalis.
  const avecSon3d = /\bScene3dHumalis\b/.test(tout) && emploieLeSon3d(application);
  if (avecSon3d) {
    ecrire('Humalis/Son3D.swift', son3dSwift(physique));
    for (const [chemin, contenu] of paquetSon(options.miniaudio)) fichiers.set(chemin, contenu);
    const appPath = `${dossier}/${nom}App.swift`;
    const appCode = fichiers.get(appPath);
    if (appCode) {
      fichiers.set(appPath, appCode.includes('init() {') ? appCode.replace('init() {', 'init() { _ = Son3dHumalis.pret;') : appCode.replace(`struct ${nom}App: App {`, `struct ${nom}App: App {\n    init() { _ = Son3dHumalis.pret }`));
    }
  }
  // Les cartes de Tiled des jeux (src/ri/tuiles.ts) : leurs données, et leurs images recopiées comme les autres.
  if (/\b(SceneHumalis|Scene3dHumalis|JeuHumalis)\b/.test(tout)) ecrire('Humalis/CartesTuiles.swift', cartesSwift(application.cartesTuiles, (c) => app.ressource(nomDeLaCopie(c))));
  // Les dessins 3d écrits à la main (« utiliser dessin 3d … sur apple "…" ») : leurs fichiers, et le registre qui les crée.
  if (/\bScene3dHumalis\b/.test(tout)) {
    ecrire('Humalis/Dessins3D.swift', dessins3dSwift(application.dessins3d));
    for (const d of application.dessins3d ?? []) {
      if (d.apple === undefined || d.contenus?.apple === undefined) continue;
      const chemin = `Natif/${d.apple.split(/[\\/]/).pop()!}`;
      ecrire(chemin, d.contenus.apple);
      fichiersJeux.add(chemin);
    }
  }
  ecrire('Humalis/Donnees.swift', donneesSwift(types));

  // Les fichiers écrits à la main (« sur apple "…" »).
  for (const [, natif] of options.natifs ?? []) ecrire(`Natif/${natif.nom}`, natif.contenu);

  // Les images et les sons : recopiés dans l'application, sous un nom plat.
  for (const [chemin, info] of options.medias ?? []) {
    // « utiliser dossier "./images" » : chaque fichier, sous un nom plat que SourceMedia.fichierLocal retrouve
    // à partir du chemin lu dans une variable (« images/couvertures/tome-1.jpg » : images_couvertures_tome-1.jpg).
    if (info.dossier) {
      if (info.contenu !== undefined) ecrire(`Ressources/${cheminPropre(chemin).replace(/[^A-Za-z0-9._-]/g, '_')}`, contenuBinaire(info.contenu));
      continue;
    }
    const copie = nomDeLaCopie(chemin) + (info.genre === 'modele' ? '.hmod' : info.genre === 'ciel' ? '.hciel' : info.genre === 'terrain' ? '.hterr' : info.genre === 'etalonnage' ? '.hlut' : '');
    const fichier = ressources.get(copie) ?? ressources.get(chemin) ?? (info.genre === 'modele' || info.genre === 'terrain' || info.genre === 'morceau' || info.genre === 'navigation' || info.genre === 'etalonnage' || info.genre === 'lumiere' ? copie.replace(/[^A-Za-z0-9._-]/g, '_') : undefined);
    if (!fichier || info.contenu === undefined) continue;
    // Un SVG passe par le catalogue d'images : c'est là que le système sait le dessiner.
    if (/\.svg$/i.test(fichier)) {
      const nomAsset = fichier.replace(/\.svg$/i, '');
      ecrire(`Assets.xcassets/${nomAsset}.imageset/${fichier}`, contenuBinaire(info.contenu));
      ecrire(`Assets.xcassets/${nomAsset}.imageset/Contents.json`, `${JSON.stringify({ images: [{ filename: fichier, idiom: 'universal' }], info: { author: 'xcode', version: 1 }, properties: { 'preserves-vector-representation': true } }, null, 2)}\n`);
    } else ecrire(`Ressources/${fichier}`, contenuBinaire(info.contenu));
  }

  const logo = application.site?.logo;
  const octetsLogo = logo && /\.png$/i.test(logo) ? options.images?.get(logo) : undefined;
  const logoLu = octetsLogo === undefined ? undefined : logoUtilisable(Buffer.from(octetsLogo, 'base64'));
  for (const [chemin, contenu] of assets(logoLu ? 'tailles' : octetsLogo !== undefined, marqueDe(application.theme))) ecrire(chemin, contenu);
  // « logo … sur macos » : le document d'Icon Composer, que le réglage de Xcode donne au Mac seulement.
  for (const [f, octets] of options.iconeMac ?? []) ecrire(`IconeMac.icon/${f}`, contenuBinaire(octets));
  if (octetsLogo !== undefined) {
    const icone = (nom: string, octets: string) => ecrire(`Assets.xcassets/AppIcon.appiconset/${nom}`, contenuBinaire(octets));
    const image = (cote: number) => encoderPngRgba(carre(logoLu!, cote)).toString('base64');
    icone('icone.png', !logoLu || (logoLu.largeur === 1024) ? octetsLogo : image(1024));
    if (logoLu) for (const cote of [16, 32, 64, 128, 256, 512]) icone(`icone-${cote}.png`, image(cote));
  }
  // « couleur fond … » : l'écran de lancement du système prend le fond des pages, en clair et en sombre (pas d'éclair blanc).
  const lancement = application.ouverture ? styleOuvertureDe('ios') : undefined;
  const fondLancement = lancement?.clair && !lancement.cachee ? { clair: lancement.clair, sombre: lancement.sombre ?? lancement.clair } : application.theme?.page;
  if (fondLancement) ecrire('Assets.xcassets/FondLancement.colorset/Contents.json', couleurDuCatalogue(fondLancement.clair, fondLancement.sombre));
  const avecFichiers = /\b(ChoixFichierHumalis|prendrePhoto)\b|\bawait scannerDocument\(/.test(tout);
  // « telecharger … » : « Enregistrer sous » écrit dans le fichier choisi.
  const droitsFichiers = /"type":"telechargement(Csv|Bon|Source)"/.test(JSON.stringify([application.ecrans, application.composants, application.fonctions])) ? 'ecrire' as const : avecFichiers;
  // Une réunion prend la caméra et le micro.
  const reunion = avecReunion(application);
  const acces = accesDesComposants(application, 'apple');
  const pourElle = reunion ? { ...besoinsCaptures(tout), camera: true, micro: true } : enDirect ? { ...besoinsCaptures(tout), micro: true } : besoinsCaptures(tout);
  // Une vue écrite à la main demande le micro ou la caméra : le Mac a besoin du droit, et tous de la raison.
  const appareilsCaptures = { ...pourElle, ...(acces.microphone || acces.parole ? { micro: true } : {}), ...(acces.camera ? { camera: true } : {}) };
  // « se connecter avec google » sur Mac : le navigateur rend son code à l'application sur 127.0.0.1.
  const captures = { ...appareilsCaptures, ...(/\baccordGoogle(OuDire)?\(|\bseConnecterAvecGoogle\(|\bseConnecterParAPI\("google"/.test(codeAvecNatifs) ? { retourLocal: true } : {}) };
  const avecPosition = /\blirePosition\(/.test(tout) || acces.position !== undefined;
  // Sans équipe, l'application ne peut pas être signée avec ce droit : elle ne se construirait plus.
  const domaineLiens = options.equipe ? application.liensProfonds?.domaine : undefined;
  const avecConnexionApple = /\bseConnecterAvecApple\(|\bseConnecterParAPI\("apple"/.test(codeAvecNatifs);
  if (avecConnexionApple && !options.equipe) avertir(1, "« se connecter avec apple » : sans --equipe, la fenêtre d'Apple ne peut pas s'ouvrir, et l'application le dit à la personne. Compilez avec --equipe.");
  const droitConnexionApple = avecConnexionApple && options.equipe !== undefined;
  // Les clés d'accès : le système ne les accorde qu'à un domaine https associé à l'application.
  const domaineCles = avecClesAcces(application) ? domaineDesCles(options.serveur ?? application.sources.find((x) => x.session)?.adresse) : undefined;
  const droitCles = options.equipe ? domaineCles : undefined;
  if (avecClesAcces(application) && !droitCles) avertir(1, "les clés d'accès demandent un serveur en https (--serveur https://…) et une équipe (--equipe) : sans eux, le système les refuse, et l'application le dit à la personne.");
  ecrire(`${nom}.entitlements`, droits(droitsFichiers, (notifications || jetonActivite) && options.equipe ? 'ios' : undefined, avecPosition, domaineLiens, droitConnexionApple, formes?.groupe, '', captures, droitCles));
  const notificationsMac = (notifications || jetonActivite) && options.equipe !== undefined;
  const droitsMac = notificationsMac || misesAJour !== undefined || formes?.groupeMac !== undefined;
  if (droitsMac) ecrire(`${nom}-mac.entitlements`, droits(droitsFichiers, notificationsMac ? 'mac' : undefined, avecPosition, domaineLiens, droitConnexionApple && !misesAJour, formes?.groupeMac ?? formes?.groupe, misesAJour ? DROITS_MISES_A_JOUR : '', captures, droitCles));
  // CarPlay demande un droit qu'Apple accorde sur demande : sans lui, seul le Simulator d'Xcode 16 montre l'écran de voiture (Xcode 27 : un vrai iPhone).
  if (formes?.droitsSimulateur) ecrire(`${nom}-simulateur.entitlements`, droits(droitsFichiers, (notifications || jetonActivite) && options.equipe ? 'ios' : undefined, avecPosition, domaineLiens, droitConnexionApple, formes.groupe, formes.droitsSimulateur, captures, droitCles));
  if (application.liensProfonds?.domaine && !options.equipe) avertir(application.liensProfonds.ligne, `« domaine "${application.liensProfonds.domaine}" » : sans --equipe, les liens https:// ouvrent le site et pas l'application. Compilez avec --equipe.`);
  if (domaineLiens) {
    fichiers.set('a-publier-sur-le-site/.well-known/apple-app-site-association', associationSite(options.equipe!, identifiantApp, domaineLiens));
    avertir(application.liensProfonds!.ligne, `« domaine "${domaineLiens}" » : publiez a-publier-sur-le-site/.well-known/apple-app-site-association sur ${domaineLiens.split('/')[0]} pour que les liens https:// ouvrent l'application.`);
  }
  if (notifications) ecrire('Humalis/Notifications.swift', NOTIFICATIONS_SWIFT + LIEN_DE_NOTIFICATION_SWIFT);
  // La fiche de confidentialité : ce que le programme envoie, lu dans son code ; l'auteur y ajoute ce que lui seul sait (un nom, une adresse postale…).
  const envoieDesFichiers = /\bteleverser(?:OuEchouer)?\(/.test(codeAvecNatifs);
  const recueillies: DonneeRecueillie[] = [
    ...(aUneConnexion(application) ? (['EmailAddress', 'UserID'] as const) : []),
    ...(envoieDesFichiers && /\b(?:prendrePhoto|ChoixFichierHumalis)\(/.test(codeAvecNatifs) ? (['PhotosorVideos'] as const) : []),
    ...(enDirect || (envoieDesFichiers && /\bEnregistrementHumalis\b/.test(codeAvecNatifs)) ? (['AudioData'] as const) : []),
    ...(notifications ? (['DeviceID'] as const) : []),
    ...(application.formes?.erreurArrive ? (['CrashData'] as const) : []),
  ];
  ecrire('PrivacyInfo.xcprivacy', confidentialite(recueillies));

  const nomAffiche = application.site?.nom ?? options.nom;
  // Le système refuse http:// : seul le réseau local reste permis, pour essayer.
  const adresses = [...(reseau || application.sources.length > 0 ? [options.serveur ?? application.sources.find((x) => x.session)?.adresse ?? 'http://localhost:3000'] : []), ...application.sources.map((x) => x.adresse)];
  const serveurLocal = adresses.some((a) => /^http:\/\/(localhost|127\.0\.0\.1)([:/]|$)/i.test(a)) || (avecIaAppareil && localIa) || Boolean(whisperApple?.autoriserLocal);
  for (const adresse of new Set(adresses)) {
    if (/^http:\/\//i.test(adresse) && !/^http:\/\/(localhost|127\.0\.0\.1)([:/]|$)/i.test(adresse)) avertir(1, `l'application Apple ne peut pas appeler « ${adresse} » : le système bloque http://. Utilisez https://.`);
  }
  const info = infoSupplementaire(serveurLocal, { acces, reunion, camera: /\b(prendrePhoto|scannerCode)\(/.test(tout) || appareilsCaptures.camera, micro: appareilsCaptures.micro, dictee: avecDictee, voix: enDirect, voixPartout: /\bConversationHumalis\.commune\.parler\(.*, partout: true\b/.test(pagesCode), ...(emploiDeLaParole(application).transcrire !== undefined ? { reconnaissance: USAGE_RECONNAISSANCE } : avecDictee ? { reconnaissance: usageDeLaDictee(application) } : {}), identite: /\bverifierIdentite\(/.test(tout) || application.serveurs.some((s) => s.appareilsConfiance), position: avecPosition, ...(application.liensProfonds ? { liens: { schema: application.liensProfonds.schema, identifiant: identifiantApp } } : {}), ...(avecArrierePlan ? { arrierePlan: identifiantFond } : {}), ...(formes?.schemaInterne ? { schemaInterne: formes.schemaInterne } : {}), ...(formes?.infos ? { formes: formes.infos } : {}), ...(fondLancement ? { fondLancement: true } : {}) });
  fichiers.set('Info.plist', misesAJour ? info.replace('\n</dict>\n</plist>', `${reglagesMisesAJour(misesAJour)}\n</dict>\n</plist>`) : info);
  const jeuxExclus = [...fichiersJeux].filter((chemin) => fichiers.has(`${dossier}/${chemin}`));
  if (jeuxExclus.length) {
    for (const chemin of fichiers.keys()) {
      if (chemin.startsWith(`${dossier}/Ressources/`) && /\.(ktx2|hmod|hciel|hterr|hscene|hlut)$/i.test(chemin)) {
        jeuxExclus.push(chemin.slice(dossier.length + 1));
      }
    }
  }
  // OpenCV, HiGHS et SymEngine sont construits pour les puces Apple seulement.
  const pucesAppleSeulement = avecVisionApple || avecOptimApple || avecSymboliqueApple;
  fichiers.set(
    `${nom}.xcodeproj/project.pbxproj`,
    projetXcode({
      nom,
      nomAffiche,
      version: application.site?.version,
      numero: application.site?.numero,
      identifiant: identifiantApp,
      ...(options.equipe ? { equipe: options.equipe } : {}),
      icone: octetsLogo !== undefined,
      ...(options.iconeMac?.size ? { iconeMac: true } : {}),
      serveurLocal,
      paquets: [...paquetsDe(application, refuser), ...(reunion ? [PAQUET_LIVEKIT] : []), ...(misesAJour ? [PAQUET_SPARKLE] : []), ...(physique ? [{ adresse: '', version: '', produit: PAQUET_JOLT, local: PAQUET_JOLT }] : []), ...(avecKtx2 ? [{ adresse: '', version: '', produit: 'TexturesHumalis', local: 'TexturesHumalis' }] : []), ...(avecSon3d ? [{ adresse: '', version: '', produit: PAQUET_SON, local: PAQUET_SON }] : []), ...(avecGgufApple ? [{ adresse: '', version: '', produit: PAQUET_LLAMA_APPLE, local: PAQUET_LLAMA_APPLE }] : []), ...(avecOnnxApple ? [{ adresse: '', version: '', produit: PAQUET_ONNX_APPLE, local: PAQUET_ONNX_APPLE }] : []), ...(whisperApple ? [{ adresse: '', version: '', produit: PAQUET_WHISPER_APPLE, local: PAQUET_WHISPER_APPLE }] : []), ...(avecVisionApple ? [{ adresse: '', version: '', produit: PAQUET_VISION_APPLE, local: PAQUET_VISION_APPLE }] : []), ...(avecOptimApple ? [{ adresse: '', version: '', produit: PAQUET_OPTIM_APPLE, local: PAQUET_OPTIM_APPLE }] : []), ...(avecSymboliqueApple ? [{ adresse: '', version: '', produit: PAQUET_SYMBOLIQUE_APPLE, local: PAQUET_SYMBOLIQUE_APPLE }] : [])],
      droitsMac,
      essaisUi: options.essaisUi !== undefined,
      fichiers: avecFichiers,
      ...(formes?.cibles.length ? { cibles: formes.cibles } : {}),
      jeuxExclus,
      ...(formes?.droitsSimulateur ? { droitsSimulateur: true } : {}),
      ...(avecMatrices ? { avecMatrices: true } : {}),
      ...(pucesAppleSeulement ? { pucesAppleSeulement: true } : {}),
      ...(stylesParNumero && !avecMatrices && !physique && !pucesAppleSeulement && !jeuxExclus.length ? { petiteTaille: true } : {}),
    }),
  );
  fichiers.set(`${nom}.xcodeproj/xcshareddata/xcschemes/${nom}.xcscheme`, schemaXcode(nom, options.essaisUi !== undefined));
  // Les messages que Humalis écrit lui-même, dans chaque langue de l'application (les pages traduisent les leurs).
  if (application.langues && application.langues.length > 1) {
    const codes = application.langues.map((l) => l.code);
    for (const [chemin, contenu] of fichiers) {
      if (typeof contenu === 'string' && /\/Humalis\/\w+\.swift$/.test(chemin) && !/\/(?:Fonctions|Partage|Configuration|CaptureErreurs)\.swift$/.test(chemin)) fichiers.set(chemin, bibliothequeEnLangues(contenu, codes));
    }
  }
  // L'extension des widgets est un programme à part : elle reçoit sa part du code et des ressources, pas une copie de l'application.
  if (formes?.cibles.some((c) => c.nom === `${nom}Widgets`)) partDeLExtension(fichiers, dossier, `${nom}Widgets`);
  // Les widgets gardent leurs quelques constantes ; l'application, au-delà du seuil, lit chaque style par son numéro.
  if (stylesParNumero) {
    const partage = partagerLesVariantes(new Map([...fichiers].filter(([c, t]) => typeof t === 'string' && c.startsWith(`${dossier}/`) && c.endsWith('.swift'))), VARIANTES_SWIFT);
    for (const [chemin, code] of partage.fichiers) fichiers.set(chemin, code);
    for (const chemin of partage.retires) fichiers.delete(chemin);
    ecrire(`Ressources/${FICHIER_DES_STYLES}`, contenuBinaire(fichierDesStyles(cssExact!, partage.jeux)));
  }
  if (stylesParNumero) for (const [chemin, code] of fichiers) {
    if (typeof code !== 'string' || !chemin.startsWith(`${dossier}/`) || !chemin.endsWith('.swift') || !code.includes('StylesDessines')) continue;
    fichiers.set(chemin, parNumero(chemin === `${dossier}/Humalis/Dessin.swift` ? sansConstantes(code) : code));
  }
  // La télévision a sa propre application, donc son propre schéma.
  formes?.cibles.forEach((c, rang) => {
    if (c.genre === 'tele') fichiers.set(`${nom}.xcodeproj/xcshareddata/xcschemes/${c.nom}.xcscheme`, schemaXcode(nom, false, { nom: c.nom, rang, projet: nom }));
  });
  if (options.essaisUi !== undefined) fichiers.set(`${nom}Essais/Parcours.swift`, options.essaisUi);
  // Publier : l'IPA (App Store, TestFlight) et l'installateur Mac, en une commande (publier.sh).
  fichiers.set('publier.sh', scriptPublier(nom, misesAJour?.adresse, nomAffiche));
  fichiers.set('publier/ipa.plist', reglagesExport('app-store-connect', options.equipe));
  fichiers.set('publier/envoyer.plist', reglagesExport('app-store-connect', options.equipe, 'upload'));
  fichiers.set('publier/mac.plist', reglagesExport('developer-id', options.equipe));
  fichiers.set(MARQUE_APPLE, `Projet produit par Humalis depuis ${options.source}.\nLe compilateur réécrit ce dossier à chaque compilation.\n`);
  fichiers.set('LISEZMOI.md', lisezmoi(nom, options) + (pucesAppleSeulement ? `\n## Sur Mac\n\nLa vision, l'optimisation et le calcul symbolique de cette application demandent un Mac à puce Apple (M1 ou plus récent).\n` : '') + (formes ? lisezmoiFormes(nom, application, formes) : '') + lisezmoiDonneesComptes(application, identifiantApp, options.equipe, domaineCles) + (avecSon3d ? lisezmoiSon3d('ses sources sont téléchargées une fois à la compilation, vérifiées par leur empreinte SHA-256 et compilées dans le paquet local `SonHumalis`, avec leur licence.') : ''));
  // Les secrets des pages partent avec la personne, même quand leur page n'est pas ouverte.
  const secrets = secretsDesPages(application).map((s) => chaineSwift(`${cle}:${simplifier(s.ecran)}:${simplifier(s.nom)}`));
  if (secrets.length) for (const [nom, contenu] of fichiers) {
    if (typeof contenu === 'string' && nom.endsWith('.swift')) fichiers.set(nom, contenu.replace('        for partie in quandPersonnePartie { partie() }\n', () => `        for partie in quandPersonnePartie { partie() }\n        for secret in [${secrets.join(', ')}] { Coffre.effacer(secret) }\n`));
  }
  return { fichiers, diagnostics };
}

const nomFichierPlat = (chemin: string): string => chemin.replace(/^(\.\/)+/, '').replace(/[^A-Za-z0-9._-]/g, '_');

/** Les paquets Swift, avec leur nom de produit : celui du dépôt, sauf s'il est écrit. */
function paquetsDe(application: Application, refuser: (ligne: number, message: string) => void): PaquetSwift[] {
  return (application.paquetsSwift ?? []).flatMap((p) => {
    if (!/^https:\/\/\S+$/.test(p.adresse)) {
      refuser(p.ligne, `l'adresse du paquet « ${p.adresse} » doit commencer par https://`);
      return [];
    }
    if (!/^\d+(\.\d+){0,2}$/.test(p.version)) {
      refuser(p.ligne, `la version « ${p.version} » du paquet doit s'écrire avec des chiffres, comme "1.2" ou "1.2.3"`);
      return [];
    }
    const parties = p.version.split('.');
    while (parties.length < 3) parties.push('0');
    return [{ adresse: p.adresse, version: parties.join('.'), produit: p.produit ?? p.adresse.replace(/\/$/, '').split('/').pop()!.replace(/\.git$/, '') }];
  });
}

function marqueDe(theme: ThemeRI | undefined): { clair: string; sombre: string } | undefined {
  const marque = theme?.couleurs.find((c) => c.nom === 'marque');
  return marque ? { clair: marque.clair, sombre: marque.sombre } : undefined;
}

/** Les paramètres d'une vue Swift écrite à la main : « var valeur: Double = 0 » donne valeur → nombre. */
export function typesDesNatifs(natifs?: Map<string, { nom: string; contenu: string }>): Map<string, Map<string, TypeValeur>> {
  const sortie = new Map<string, Map<string, TypeValeur>>();
  const genres: Record<string, TypeValeur['genre']> = { Double: 'nombre', Int: 'nombre', CGFloat: 'nombre', Float: 'nombre', String: 'texte', Bool: 'booleen' };
  for (const [nom, { contenu }] of natifs ?? []) {
    const vue = new RegExp(`struct\\s+${nom}\\s*:[^{]*\\{([\\s\\S]*?)(?:var\\s+body\\b|$)`).exec(contenu);
    if (!vue) continue;
    const params = new Map<string, TypeValeur>();
    for (const m of vue[1]!.matchAll(/^\s*(?:var|let)\s+(\w+)\s*:\s*(\w+)\s*(?:=|$)/gm)) {
      const genre = genres[m[2]!];
      if (genre) params.set(m[1]!, { genre } as TypeValeur);
    }
    sortie.set(nom, params);
  }
  return sortie;
}

/**
 * « ouverture pendant … : » : jouée une fois au lancement (la vue vit dans la racine), par-dessus la première
 * page, sur le fond des pages. Ses éléments se superposent, centrés dans un cadre de 62 % du côté le plus court
 * (360 points au plus) : des images découpées dans un même cadre se recomposent exactement. Les 300 dernières
 * millisecondes, tout remonte un peu et s'efface. « Réduire les animations » : un fondu, 0,6 seconde au plus.
 */
const ouvertureSwift = (couleur: boolean, cacheeIOS: boolean, cacheeMac: boolean): string => {
  let swift = OUVERTURE_SWIFT;
  if (couleur) swift = swift.replace(/    #if os\(macOS\)\n    private var fond[\s\S]*?#endif\n/, '    /// La couleur de « .humalis-ouverture », la même que celle de l\'écran de lancement.\n    private var fond: Color { Color("FondLancement") }\n');
  // « display: none » pour l'un des appareils : la première page y est là tout de suite.
  const sans = [...(cacheeIOS ? ['os(iOS)'] : []), ...(cacheeMac ? ['os(macOS)'] : [])];
  if (sans.length) swift = swift.replace('        if visible {\n', `        #if ${sans.join(' || ')}\n        Color.clear.allowsHitTesting(false).onAppear { racineVisible = true }\n        #else\n        if visible {\n`).replace('                visible = false\n            }\n        }\n', '                visible = false\n            }\n        }\n        #endif\n');
  return swift;
};

const OUVERTURE_SWIFT = String.raw`// Produit par Humalis : l'ouverture de l'application, jouée une fois au lancement.
import SwiftUI

struct OuvertureHumalis<Contenu: View>: View {
    let duree: Double
    /// La première page, dessous : montrée pendant la pause de l'ouverture (650 ms avant la fin), là où rien ne bouge.
    @Binding var racineVisible: Bool
    @ViewBuilder let contenu: () -> Contenu
    @Environment(\.accessibilityReduceMotion) private var reduit
    @State private var visible = true
    @State private var sortie = false
    /// Au lancement, l'application prépare sa première page avant de dessiner : le contenu (et ses animations)
    /// ne part qu'une fois l'écran vraiment affiché, et l'horloge de l'ouverture avec lui.
    @State private var pret = false

    #if os(macOS)
    private var fond: Color { Couleurs.page ?? Color(nsColor: .windowBackgroundColor) }
    #else
    private var fond: Color { Couleurs.page ?? Color(uiColor: .systemBackground) }
    #endif

    var body: some View {
        if visible {
            GeometryReader { g in
                ZStack {
                    fond.ignoresSafeArea()
                    if pret {
                        ZStack { contenu() }
                            .frame(width: min(min(g.size.width, g.size.height) * 0.62, 360))
                            .offset(y: sortie && !reduit ? -24 : 0)
                            .opacity(sortie ? 0 : 1)
                    }
                }
                .frame(width: g.size.width, height: g.size.height)
            }
            .ignoresSafeArea()
            .opacity(sortie ? 0 : 1)
            .allowsHitTesting(!sortie)
            .accessibilityHidden(true)
            .task {
                // Cette attente ne se termine qu'une fois le fil principal libre : l'application dessine.
                try? await Task.sleep(nanoseconds: 60_000_000)
                pret = true
                let total = reduit ? min(duree, 600) : duree
                let pause = max(0, total - 650)
                try? await Task.sleep(nanoseconds: UInt64(pause * 1_000_000))
                racineVisible = true
                try? await Task.sleep(nanoseconds: UInt64(max(0, total - 300 - pause) * 1_000_000))
                withAnimation(.easeIn(duration: 0.3)) { sortie = true }
                try? await Task.sleep(nanoseconds: 300_000_000)
                visible = false
            }
        }
    }
}
`;

/** Une couleur du catalogue d'images (clair, puis sombre), au format qu'écrit Xcode. */
function couleurDuCatalogue(clair: string, sombre: string): string {
  const composantes = (hexa: string) => {
    const h = hexa.replace('#', '').padEnd(6, '0').slice(0, 6).toUpperCase();
    return { alpha: '1.000', blue: `0x${h.slice(4, 6)}`, green: `0x${h.slice(2, 4)}`, red: `0x${h.slice(0, 2)}` };
  };
  return `${JSON.stringify({
    colors: [
      { color: { 'color-space': 'srgb', components: composantes(clair) }, idiom: 'universal' },
      { appearances: [{ appearance: 'luminosity', value: 'dark' }], color: { 'color-space': 'srgb', components: composantes(sombre) }, idiom: 'universal' },
    ],
    info: { author: 'xcode', version: 1 },
  }, null, 2)}\n`;
}
