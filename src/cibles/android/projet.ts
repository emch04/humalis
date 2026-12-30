import { enBoitesDuSite } from '../commun/tableaux-dessines.js';
import { IMPRESSION_KT, imprimeUnePage, refusDImprimer } from '../commun/impression-native.js';
import { TABLEAU_DESSINE_KT } from '../commun/tableau-de-donnees-dessine.js';
import { SEUIL_DES_STYLES } from '../commun/styles-par-numero.js';
import { partagerLesVariantes, type EcritureDesVariantes } from '../commun/variantes-partagees.js';
import { avecPageDePortail } from '../commun/page-de-portail.js';
import { couleursDesActions } from '../commun/actions-de-ligne.js';
import { DEPENDANCES_MISES_A_JOUR, misesAJourKt } from './mises-a-jour.js';
import { VERROUILLAGE_KT } from './verrouillage.js';
import { vibrationKt } from './vibration.js';
import { partagerLesDessins } from '../commun/dessins-partages.js';
import { avecTon } from '../commun/ton.js';
import { accesDesComposants } from '../commun/acces-natifs.js';
import { entreesDuMenu } from '../commun/entrees.js';
import { aUneConnexion, partagesDeLaPersonne, partagesDuServeur, secretsDesPages } from '../commun/partages-serveur.js';
import { experiencesKotlin } from '../commun/experiences-natif.js';
import { parametresNoyau } from '../commun/calcul-natif.js';
import { entiersDuCorps, fonctionsConnues, rendEntierNatif, retourEntier, signatureNative } from '../commun/entiers-natifs.js';
import { avecRefusDits } from '../../ri/refus.js';
import { utiliseMatrices, utilisePersistance, utiliseVision, utiliseXml } from '../../ri/actions.js';
import { modelesVisionDeclares } from '../commun/modeles-vision.js';
import { fichiersVisionAndroid, visionKotlin } from './vision.js';
import { OPTIM_KOTLIN, fichiersOptimAndroid } from './optim.js';
import { SYMBOLIQUE_KOTLIN, fichiersSymboliqueAndroid } from './symbolique.js';
import { utiliseHighs } from '../../ri/optim.js';
import { utiliseSymbolique } from '../../ri/symbolique.js';
import { verifierOptimPourLaCible } from '../optim-refus.js';
import { licencesTiercesHighs } from '../commun/optim-natif.js';
import { licencesTiercesSymboliquePur } from '../commun/symbolique-licences.js';
import { PERSISTANCE_KT } from './persistance.js';
import { XML_KT } from './xml.js';
import { TABLEAUX_KT, TABLEAUX_PAGE_KT } from './tableaux.js';
/**
 * La cible Android : un programme Humalis devient un projet Android natif,
 * en Kotlin et Jetpack Compose, construit par Gradle. Comme la cible Apple
 * écrit du SwiftUI, celle-ci écrit du Kotlin lisible, sans navigateur embarqué
 * ni JavaScript.
 */
import { PHYSIQUE_KT, fichiersCppAndroid } from './physique.js';
import { fichiersSonAndroid, son3dKotlin } from './son3d.js';
import { emploieLeSon3d, lisezmoiSon3d } from '../commun/son-natif.js';
import { JEUX_KT, cartesKotlin } from './jeux.js';
import { JEUX3D_KT, dessins3dKotlin } from './jeux3d.js';
import { SEQUENCE_KT } from './sequence.js';
import { emploieCameraCinema } from '../commun/camera-cinema.js';
import { emploieLesSequences } from '../commun/sequence-calcul.js';
import { MESURES_KT, emploieLesMesures, filtrerMesures, filtrerEffetsMesures } from '../commun/mesures-scene.js';
import { emploieLeRenduRealiste, filtrerRealiste } from '../commun/rendu-realiste.js';
import { realisteKotlin } from './rendu-realiste.js';
import { emploieLaRefraction, emploieLeVent, emploieLesMatieresFines } from '../commun/rendu-r4.js';
import { emploieLaLumiereIndirecte, emploieLEau, emploieLesRayons, emploieLesReflets, emploieLeSuiviDuSoleil, emploieLeR3, filtrerAccroche } from '../commun/lumiere-indirecte.js';
import { emploieLesLumieresStudio } from '../commun/lumieres-studio.js';
import { NAVIGATION_KOTLIN } from '../commun/navigation3d.js';
import { CMAKE_TEXTURES_ANDROID, TEXTURES_CPP, TEXTURES_H, TEXTURES_JNI_CPP, emploieDesTexturesKtx2 } from '../commun/textures-natif.js';
import { CARTE_KT } from './gpu.js';
import { avertissementsLiensVersUnFichier } from '../commun/liens-fichiers.js';
import { TACHES_KT } from './taches.js';
import { utiliseTaches } from '../web/taches.js';
import { refusDesEnvoisAuServeur } from '../commun/envois-serveur.js';
import { champsLibres, nomsDeLaSource } from '../commun/noms-de-champs.js';
import { camel as camelJson } from '../web/noms.js';
import { limitesKotlin } from '../commun/limites-natives.js';
import { limitesDesRoutes } from '../serveur/bornes.js';
import { tableKotlin } from '../lignes-humalis.js';
import type { Diagnostic } from '../../analyse/erreurs.js';
import { messagesNatifsDe } from '../commun/messages.js';
import { simplifier } from '../../analyse/elements.js';
import { cheminPropre, nomDeLaCopie, type InfoMedia } from '../../ri/medias.js';
import type { Action, Application, Ecran, ThemeRI } from '../../ri/types.js';
import { finitToujours, listesChangeesSurPlace, nomsChanges, sousActions } from '../../ri/actions.js';
import { contenuBinaire } from '../binaire.js';
import { cheminsDesPages } from '../web/projet.js';
import { COULEURS_CSS } from '../web/styles.js';
import { EcrivainActions } from './actions.js';
import { APPLE_KT, firebaseXml, GOOGLE_KT, notificationsKotlin, type Firebase } from './comptes.js';
import { DIRECT_KT, ENVOIS_KT, fondKotlin } from './temps-reel.js';
import { DEPOT_JITPACK, REUNION_KT, VERSION_LIVEKIT_ANDROID } from './reunion.js';
import { langueDuStyle } from '../commun/styles-natifs.js';
import { CARTES_KT, GRAPHIQUES_KT, LECTEURS_KT, MENUS_KT, MOUVEMENT_KT, NATIFS_KT, QR_KT, VUE_WEB_KT } from './medias.js';
import { ondeMicroKotlin } from '../commun/onde-micro-natif.js';
import { dicteeKotlin, MOTEUR_DICTEE_KT } from './dictee.js';
import { ENREGISTREMENT_KT } from './enregistrement.js';
import { sansCalculsFragiles } from '../../ri/calculs-de-bloc.js';
import { emploieLesSuites } from '../commun/suites-recues.js';
import { SUITES_KT, SUITES_SERVEUR_KT } from './suites.js';
import { besoinsCaptures, capturesKotlin, dependancesCaptures } from './captures.js';
import { NOMBRE_ICONE_KT } from '../commun/nombre-icone.js';
import { COLLAGE_KT } from './collage.js';
import { APPAREIL_KT, CHEMINS_FICHIERS, FICHIERS_KT, LECTURES_KT, SCANNER_KT, SYSTEME_KT } from './appareil.js';
import { CssAndroid, type Portee as PorteeCss } from './css.js';
import { FORMATS_KT } from './formats.js';
import { DEPENDANCE_SALONS, SALONS_KT } from './salons.js';
import { APPEL_PARTOUT_KT, avecSonsSuivisKotlin, SONS_KT, VOIX_KT } from './voix.js';
import { suitLesFils, suitLesSons } from '../commun/voix-web.js';
import { sourceDeSession } from '../commun/donnees-comptes-web.js';
import { FIL_KT } from './fil.js';
import { LARGEUR_KT } from './largeur.js';
import { PAGES_GARDEES_KT } from './pages-gardees.js';
import { CODE_DESSINE_ANDROID, MISE_EN_FORME_ANDROID } from './mise-en-forme.js';
import { envoisSourcesKotlin, lecturesKotlinAvecEnvois, serveurKotlinAvecEnvois } from './envois-sources.js';
import { phrasesHorsLigne } from '../../ri/hors-ligne.js';
import { envoisKotlinAvecEtat, etatServeurKotlin, lecturesKotlinAvecEtat, serveurKotlinAvecEtat } from './etat-serveur.js';
import { lecturesFraichesKotlin, relectureKotlin, relitLaPage } from '../commun/relecture.js';
import { LECTURES_GARDEES_KT, preparationsKotlin, serveurAvecLectures } from './lectures-gardees.js';
import { AGENTS_KT, AGENTS_SERVEUR_KT, GESTES_KT, LANGUES_KT, lecteurMediaSourceKotlin, traduireMessagesKotlin, INTERFACE_KT, MEMOIRE_KT, serveurKotlin, VALEURS_KT, kotlin } from './bibliotheque.js';
import { emploieRendSource, emploieSonValeur } from '../commun/medias-sources.js';
import { EcrivainKotlin } from './ecrivain.js';
import { iconeAdaptativeDuLogo, iconeDuLogo } from './icone.js';
import { AVANT_PLAN_ICONE, CLOCHE_NOTIFICATION, CONSTRUCTION_RACINE, ENVELOPPE_GRADLE, IGNORES_GIT, PROPRIETES_GRADLE, reglesR8, EXTRACTION_DONNEES, SAUVEGARDE, sansMemoireDansLeNuage, SECURITE_RESEAU, TABLE_DEBOGUEUR, THEME_XML, VERSIONS, constructionApp, couleurIcone, iconeAdaptative, manifeste, reglagesGradle } from './gradle.js';
import { iconesKotlin } from './icones.js';
import { baseDuSite, fichiersDuCss, rapportDuDessin } from '../commun/base-du-dessin.js';
import { CssExact } from '../commun/css-exact.js';
import { lienDeNotificationKotlin } from '../commun/lien-de-notification.js';
import { BORDS_DE_PAGE_KT } from '../commun/bords-de-page.js';
import { sensDuDefilementKt } from '../commun/sens-du-defilement.js';
import { BARRE_ETAT_KT } from './barre-etat.js';
import { couleurOuverture, ICONE_VIDE, OUVERTURE_KT, themeOuverture } from './ouverture.js';
import { styleOuverture } from '../commun/style-ouverture.js';
import { separerOngletsLus } from '../commun/onglets-lus.js';
import { BARRE_ONGLETS_KT } from './barre-onglets.js';
import { IMAGES_DE_WIDGETS_KT, TAILLES_WIDGET_ANDROID, WIDGET_DESSINE_KT, WIDGET_DESSINE_XML } from './widget-dessine.js';
import { dessinKt, tableDesIconesKt } from './dessin.js';
import { GEOMETRIE_GRAPHIQUE_KT, GRAPHIQUE_DESSINE_KT } from './graphique-dessine.js';
import { dessinsSvgProjetKt, lireSvgComplet, PEINDRE_DESSIN_KT } from './peindre-dessin.js';
import { PLACER_DESSIN_KT } from './placer-dessin.js';
import { chaineKotlin, cleJson, identifiantAndroid, nomApplication, nomComposant, nomKotlin, nomRoute } from './noms.js';
import { GenerateurPage, type ContexteAndroid } from './page.js';
import { etatsPartages, nomEtatRequete, Valeurs, type Portee } from './valeurs.js';
import { dansLePaquet, lireVueNatifKt, stylesKotlinNommes, type VueNatifKt } from './natifs.js';
import { ecrireFormes, lisezmoiFormes, VERSIONS_FORMES } from './formes.js';
import { captureErreursKotlin } from './capture-erreurs.js';
import { captureClient } from '../capture-erreurs.js';
import { ecrireDonneesComptes, nomLocale, reglagesLocaleKotlin } from './donnees-comptes.js';
import { fichiersLlamaAndroid, iaAppareilKotlin, utiliseIaAppareilAndroid } from './ia-appareil.js';
import { fichiersWhisperAndroid, paroleKotlin, utiliseParoleAndroid } from './parole.js';
import { avertissementModeleNatif, emploiDeLaParole, modeleDeTranscription } from '../commun/parole.js';
import { agentsAppareilKotlin, utiliseAgentsAppareilAndroid } from './agents-appareil.js';
import { emploieIaSysteme, emploieModeleGguf, emploieModeleOnnx } from '../commun/ia-natif.js';
import type { TableModelesIa } from '../commun/ia-appareil.js';

export const MARQUE_ANDROID = '.humalis-projet';

export interface OptionsAndroid {
  /** Le nom du projet, tiré du fichier Humalis (« boutique »). */
  nom: string;
  /** Les fichiers de données lus par les pages (« lire tableau "ventes.csv" »), joints à l'application (assets/). */
  donneesTableaux?: ReadonlyMap<string, Buffer>;
  source: string;
  /** L'adresse du serveur que l'application appelle. */
  serveur?: string;
  /** Option « --mesurer » : active le bandeau et les compteurs sur toutes les scènes. */
  mesurer?: boolean;
  /** L'identifiant de l'application (« dev.exemple.boutique »). */
  identifiant?: string;
  medias?: Map<string, InfoMedia>;
  images?: Map<string, string>;
  /** Les identifiants publics de Firebase (--firebase google-services.json), pour recevoir les notifications. */
  firebase?: Firebase;
  /** L'empreinte SHA-256 du certificat qui signe l'application, pour les liens https:// d'un domaine. */
  empreinte?: string;
  /** Les fichiers de police du thème, en base 64. */
  polices?: Map<string, string>;
  /** Le contenu des fichiers CSS du projet (« utiliser style "…" », avec ou sans « sur android »). */
  fichiersStyle?: Map<string, string>;
  /** Les vues Kotlin écrites à la main (« sur android "Carte.kt" »), par nom de composant : leur fichier. */
  natifs?: Map<string, { nom: string; contenu: string }>;
  /** Le module de la montre (Wear OS) ou de la télévision (Android TV) : seulement les pages « sur montre » ou « sur tele ». */
  appareil?: 'montre' | 'tele';
  /** Les sources de Jolt (la physique), recopiées dans app/src/main/cpp ; lues par la commande. */
  jolt?: ReadonlyMap<string, string>;
  /** Les sources du transcodeur Basis Universal (textures .ktx2), recopiées dans app/src/main/cpp ; lues par la commande. */
  basis?: ReadonlyMap<string, string>;
  /** Les sources de miniaudio (le son 3d), recopiées dans app/src/main/cpp ; lues par la commande. */
  miniaudio?: ReadonlyMap<string, string>;
  /** Réglages des modèles IA sur l'appareil (humalis.modeles.json). */
  modelesIa?: TableModelesIa;
  /** Les modèles ONNX de « objets dans … », vérifiés, par leur nom dans l'application (voir commun/modeles-vision.ts). */
  modelesVision?: ReadonlyMap<string, Buffer>;
  /** Vrai si la commande recopie les sources de whisper.cpp dans app/src/main/cpp/whisper/whisper.cpp. */
  whisperAndroid?: boolean;
  /** Vrai si la commande recopie le SDK Android officiel OpenCV 5.1.0 dans app/src/main/cpp/vision/OpenCV-android-sdk. */
  visionAndroid?: boolean;
}

const PAS_ENCORE = "cela n'est pas encore disponible sur la cible Android";

/** Ce qui n'a pas encore d'équivalent ici : la compilation le dit au lieu de produire quelque chose de faux. */
function verifier(application: Application): Diagnostic[] {
  const d: Diagnostic[] = [];
  // OR-Tools est refusé sur Android (HUM-4093) : HiGHS par NDK/JNI est autorisé en O6.
  d.push(...verifierOptimPourLaCible(application, 'android'));
  // « envoyer fichier … vers "tomes" » vers le serveur du projet : pas encore envoyé par l'application native.
  d.push(...refusDesEnvoisAuServeur(application, 'Android'));
  // « lien … vers "/images/logo.svg" » : sans l'adresse du site, le fichier s'ouvre sur le serveur.
  d.push(...avertissementsLiensVersUnFichier(application, 'Android'));
  d.push(...refusDImprimer(application, 'Android'));
  const avertir = (ligne: number, message: string) => d.push({ gravite: 'avertissement', ligne, message });
  const refuser = (ligne: number, message: string) => d.push({ gravite: 'erreur', ligne, message: `${message} : ${PAS_ENCORE}.` });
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
    // Une vue Kotlin écrite à la main (« sur android "….kt" ») n'est pas encore branchée ; sans elle, rien à montrer.
    if (!utilises.has(c.nom)) continue;
    if (c.android === undefined) d.push({ gravite: 'erreur', ligne: c.ligne, message: `le composant « ${c.nom} » n'a pas de vue Kotlin pour Android, qui n'exécute pas de JavaScript : ajoutez « sur android "./natif/${c.nom}.kt" » à sa ligne « utiliser ${c.module ? 'module' : 'composant'} », ou écrivez-le en Humalis (« composant "${c.nom}" : »).` });
  }
  for (const e of application.ecrans) {
    const parent = e.parent !== undefined ? application.ecrans.find((x) => x.nom === e.parent) : undefined;
    if (parent?.parametresAdresse?.length) refuser(e.ligne, `« page "${e.nom}" dans "${e.parent}" » : une page parente qui attend un paramètre`);
  }
  for (const p of application.theme?.polices ?? []) {
    if (p.fichier && !/\.(ttf|otf)$/i.test(p.fichier)) avertir(1, `la police « ${p.fichier} » n'est pas chargée sur Android, qui lit les fichiers .ttf et .otf : la police du système est utilisée à la place. Ajoutez une version .ttf de « ${p.nom} ».`);
  }
  if (application.barreLaterale) avertir(1, "« avec barre laterale » est sans effet sur Android.");
  const logo = application.site?.logo;
  if (logo && !/\.png$/i.test(logo)) avertir(application.site!.ligne, `le logo « ${logo} » ne peut pas servir d'icône sur Android, qui demande un PNG carré : l'application garde l'icône par défaut.`);
  return d;
}

// ─── Les fichiers partagés ─────────────────────────────────────────────────

const hex = (c: string) => `0xFF${c.slice(1, 7).toUpperCase()}`;

/** Le CSS des pages « dessinee pour », prêt à être résolu élément par élément ; rien s'il n'y en a aucune. */
function cssDesPagesDessinees(application: Application, options: OptionsAndroid): CssExact | undefined {
  if (options.appareil || !application.ecrans.some((e) => e.dessin)) return undefined;
  const feuilles = application.fichiersStyle.filter((f) => langueDuStyle(f.chemin) === 'css' && (!f.plateforme || f.plateforme === 'android' || f.plateforme === 'application')).flatMap((f) => (options.fichiersStyle?.has(f.chemin) ? [{ css: options.fichiersStyle.get(f.chemin)! }] : []));
  // Une police qu'Android ne lit pas (« .woff2 ») laisse la place à la suivante de la liste du CSS.
  const polices = (application.theme?.polices ?? []).filter((p) => p.fichier && /\.(ttf|otf)$/i.test(p.fichier) && options.polices?.has(p.fichier));
  const css = new CssExact([...application.css.map((c) => ({ css: c })), ...feuilles], new Set(polices.map((p) => p.nom)), baseDuSite(application), fichiersDuCss(options.medias, (chemin) => cheminPropre(chemin)));
  for (const c of application.composants) if (!application.composantsExternes.some((x) => x.nom === c.nom)) css.composants.set(c.nom, c);
  css.fenetreLibre = true;
  css.imprime = imprimeUnePage(application);
  css.partagees = new Set(application.partages.map((p) => p.nom));
  return css;
}

/** Les copies d'un composant dessiné, en Kotlin : une fonction, dont la variante est le premier paramètre. */
export const VARIANTES_KOTLIN: EcritureDesVariantes = {
  fichier: /\/(Composant\w+Dessine\d+)\.kt$/,
  nom: /Composant\w+?Dessine\d+/,
  declarer: (code, nom) => {
    if ((code.match(/^(?:private |internal |suspend |data |enum |sealed )*(?:fun|class|object|interface|val|var|typealias) /gm) ?? []).length !== 1) return undefined;
    const tete = `fun ${nom}(`;
    return code.includes(tete) ? code.replace(tete, () => `${tete}variante: Int, `).replace('variante: Int, )', 'variante: Int)') : undefined;
  },
  declaration: /\bfun\s+$/,
  argument: (valeur) => valeur,
  selon: (variantes) => `intArrayOf(${variantes.join(', ')})[variante]`,
};

/** JeuxDeStyles.kt : le style de chaque variante d'un composant partagé ; un nombre négatif est un choix (-1 est le choix 0). */
export function jeuxDeStylesKotlin(paquet: string, jeux: string[][]): string {
  const parPaquet = 400;
  const textes = jeux.map((refs) => refs.map((ref) => (ref.startsWith('v') ? -Number(ref.slice(1)) - 1 : Number(ref.slice(1)))).join(','));
  const e = new EcrivainKotlin();
  e.ligne('// Produit par Humalis : le style de chaque variante d\'un composant que plusieurs endroits partagent.');
  e.ligne(`package ${paquet}`);
  e.ligne();
  const nombre = Math.ceil(textes.length / parPaquet);
  for (let i = 0; i < nombre; i++) e.bloc(`private object TextesDesJeux${i} {`, () => { e.ligne(`val tous = arrayOf(${textes.slice(i * parPaquet, (i + 1) * parPaquet).map((t) => chaineKotlin(t)).join(', ')})`); });
  e.bloc('private object JeuxLus {', () => {
    e.ligne(`private val lus = arrayOfNulls<IntArray>(${textes.length})`);
    e.ligne(`private fun texte(i: Int): String = when (i / ${parPaquet}) { ${Array.from({ length: nombre }, (_, i) => `${i} -> TextesDesJeux${i}.tous[i % ${parPaquet}]`).join('; ')}; else -> "" }`);
    e.ligne("fun lire(i: Int): IntArray = lus[i] ?: texte(i).split(',').map { it.toInt() }.toIntArray().also { lus[i] = it }");
  });
  e.ligne();
  e.bloc('fun StylesDessines.j(jeu: Int, variante: Int): StyleDessine {', () => { e.ligne('val n = JeuxLus.lire(jeu)[variante]'); e.ligne('return if (n < 0) v(-n - 1) else s(n)'); });
  return e.texte();
}

/** StylesDessines.kt : les styles des pages dessinées, tels que leur CSS les donne. */
function stylesDessinesKotlin(paquet: string, application: Application, css: CssExact, polices: Map<string, string>): string {
  const dessin = application.ecrans.find((e) => e.dessin)!.dessin!;
  const code = (lu: string) => lu.replaceAll('varianteHumalis(', 'Dessin.varianteHumalis(').replaceAll('StyleHumalis.racine', 'StyleDessine.racine');
  const systeme = [...css.systeme(dessin, 'android')].map(([cle, lu]) => `        ${chaineKotlin(cle)} -> ${code(lu)}`);
  const table = css.table;
  const e = new EcrivainKotlin();
  e.ligne('// Produit par Humalis : les styles des pages « dessinee pour », tels que leur CSS les donne.');
  e.ligne(`package ${paquet}`);
  e.ligne();
  e.ligne('import androidx.compose.ui.text.font.FontFamily');
  e.ligne();
  // Un style se lit la première fois qu'une page le montre, par son numéro dans des paquets de textes. Une fonction par style remplissait
  // la classe : une application de dix-huit mille styles dépassait la limite de Java et ne se construisait plus.
  const parPaquet = 400;
  const paquets = (nom: string, textes: string[]) => {
    for (let i = 0; i * parPaquet < textes.length; i++) {
      e.bloc(`private object ${nom}${i} {`, () => {
        e.bloc('val tous = arrayOf(', () => { for (const texte of textes.slice(i * parPaquet, (i + 1) * parPaquet)) e.ligne(`${chaineKotlin(texte)},`); }, ')');
      });
    }
  };
  const texteDu = (nom: string, textes: string[]) => (textes.length === 0 ? '""' : `when (i / ${parPaquet}) { ${Array.from({ length: Math.ceil(textes.length / parPaquet) }, (_, i) => `${i} -> ${nom}${i}.tous[i % ${parPaquet}]`).join('; ')}; else -> "" }`);
  const textes = table.map(({ json }) => json);
  // « 0,3:s12,s7|0:v4 » : à partir de quelle plage de largeur chaque style vaut, en clair, puis en sombre.
  const choix = css.choixNommes.map(({ themes }) => themes.map((t) => `${t.debuts.join(',')}:${t.styles.join(',')}`).join('|'));
  table.forEach(({ nom }, i) => { if (nom !== `s${i}`) throw new Error(`Le style ${nom} n'est pas à sa place.`); });
  css.choixNommes.forEach(({ nom }, i) => { if (nom !== `v${i}`) throw new Error(`Le choix ${nom} n'est pas à sa place.`); });
  paquets('TextesDesStyles', textes);
  paquets('TextesDesChoix', choix);
  e.bloc('object StylesDessines {', () => {
    e.ligne(`private val lus = arrayOfNulls<StyleDessine>(${table.length})`);
    e.ligne(`private val choisis = arrayOfNulls<ChoixDessin>(${choix.length})`);
    e.ligne(`private fun texteDuStyle(i: Int): String = ${texteDu('TextesDesStyles', textes)}`);
    e.ligne(`private fun texteDuChoix(i: Int): String = ${texteDu('TextesDesChoix', choix)}`);
    e.ligne('/** Un style, par son numéro. */');
    e.ligne('fun s(i: Int): StyleDessine = lus[i] ?: StyleDessine.lire(texteDuStyle(i)).also { lus[i] = it }');
    e.ligne('/** Un choix entre des styles, selon la largeur et le mode sombre, par son numéro. */');
    e.ligne('fun v(i: Int): StyleDessine = Dessin.choixHumalis(choisis[i] ?: ChoixDessin.lire(texteDuChoix(i)).also { choisis[i] = it })');
    e.ligne('/** Le début de chaque plage de largeur (« @media ») ; « sombre » : une règle change en mode sombre. */');
    e.ligne(`val plages = doubleArrayOf(${css.debutsDesPlages('android').map((n) => (Number.isInteger(n) ? `${n}.0` : String(n))).join(', ')})`);
    e.ligne(`const val sombre = ${css.aDuSombre}`);
    e.ligne('/** Le début de chaque plage de hauteur (« max-height »), de la plus haute à la plus basse. */');
    e.ligne(`val hauteurs = doubleArrayOf(${css.debutsDesHauteurs('android').map((n) => (Number.isInteger(n) ? `${n}.0` : String(n))).join(', ')})`);
    e.ligne(`const val orientation = ${css.aDuPortrait}`);
    e.ligne(`const val contraste = ${css.aDuContraste}`);
    e.ligne(`const val couleursForcees = ${css.aDesCouleursForcees}`);
    e.ligne(`const val mouvementReduit = ${css.aDuMouvementReduit}`);
    e.ligne(`const val suitLeDefilement = ${css.suitLeDefilement}`);
    e.ligne(`const val floute = ${css.floute}`);
    e.ligne('/** « @media print » a ses règles ; la page peut aller sur le papier. */');
    e.ligne(`const val impression = ${css.aDeLImpression}`);
    e.ligne(`const val imprimable = ${css.imprimable}`);
    e.ligne(`const val aDuFlou = ${css.aDuFlou}`);
    e.ligne('/** Les polices du projet et celles d\'Android, par le nom que le CSS leur donne. */');
    e.ligne(`val familles: Map<String, FontFamily> = mapOf("serif" to FontFamily.Serif, "monospace" to FontFamily.Monospace, "cursive" to FontFamily.Cursive${[...polices].map(([nom, lue]) => `, ${chaineKotlin(nom)} to ${lue}`).join('')}${application.theme?.polices.some((p) => p.role === 'texte') ? ', "" to Polices.texte' : ''})`);
    e.ligne('/** La question oui ou non et les messages, dessinés comme sur le site : le style de chaque partie. */');
    e.bloc('fun systeme(partie: String): StyleDessine = when (partie) {', () => { for (const l of systeme) e.ligne(l.trim()); e.ligne('else -> StyleDessine.racine'); });
  });
  return e.texte();
}

/** Le nom d'une ressource de police : des minuscules, des chiffres et des « _ », commençant par une lettre. */
const nomRessource = (nom: string): string => `police_${nom.toLowerCase().replace(/\.[a-z0-9]+$/, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')}`;

/** La famille d'une police du thème : son fichier, sinon la famille du système qui lui ressemble. */
function familleKotlin(p: ThemeRI['polices'][number], fichiers: Set<string>, toutes: ThemeRI['polices'] = [p]): string {
  // Les autres graisses du même nom : Compose prend le fichier de la graisse voulue, sinon le plus proche.
  const siennes = toutes.filter((q, i) => q.nom === p.nom && q.fichier && fichiers.has(q.fichier) && toutes.findIndex((r) => r.nom === q.nom && r.fichier === q.fichier) === i);
  if (siennes.some((q) => q.graisse !== undefined)) return `FontFamily(${siennes.map((q) => `Font(R.font.${nomRessource(q.fichier!)}, androidx.compose.ui.text.font.FontWeight(${q.graisse ?? 400}))`).join(', ')})`;
  if (p.fichier && fichiers.has(p.fichier)) return `FontFamily(Font(R.font.${nomRessource(p.fichier)}))`;
  if (p.role === 'code' || /mono|code|courier/i.test(p.nom)) return 'FontFamily.Monospace';
  if (/serif|georgia|times|garamond|playfair|merriweather|lora|baskerville/i.test(p.nom) && !/sans/i.test(p.nom)) return 'FontFamily.Serif';
  return 'FontFamily.Default';
}

/** Les polices livrées, par leur nom : « Polices.geist » pour « font-family: "Geist" ». */
function policesNommees(theme: ThemeRI | undefined, fichiers: ReadonlySet<string>): Map<string, string> {
  const noms = [...new Set((theme?.polices ?? []).filter((p) => p.fichier && fichiers.has(p.fichier)).map((p) => p.nom))];
  return new Map(noms.map((nom) => [nom, `Polices.${nomRessource(nom)}`]));
}

function themeKotlin(paquet: string, theme: ThemeRI | undefined, polices: Set<string> = new Set(), widgetsDessines = false): string {
  const couleurs = new Map(Object.entries(COULEURS_CSS));
  for (const c of theme?.couleurs ?? []) couleurs.set(c.nom, { clair: c.clair, sombre: c.sombre, encreClair: c.encreClair, encreSombre: c.encreSombre });
  const marque = theme?.couleurs.find((c) => c.nom === 'marque') ?? { clair: '#1f5fbf', sombre: '#7fb0ff', encreClair: '#ffffff', encreSombre: '#141416' };
  const e = new EcrivainKotlin();
  e.ligne('// Produit par Humalis : les couleurs, en clair et en sombre, et le thème de l\'application.');
  e.ligne(`package ${paquet}`);
  e.ligne();
  for (const i of ['androidx.compose.foundation.isSystemInDarkTheme', 'androidx.compose.material3.MaterialTheme', 'androidx.compose.material3.Typography', 'androidx.compose.ui.text.font.Font', 'androidx.compose.ui.text.font.FontFamily', 'androidx.compose.material3.darkColorScheme', 'androidx.compose.material3.lightColorScheme', 'androidx.compose.runtime.Composable', 'androidx.compose.runtime.getValue', 'androidx.compose.runtime.mutableStateOf', 'androidx.compose.runtime.setValue', 'androidx.compose.ui.graphics.Color']) e.ligne(`import ${i}`);
  e.ligne();
  e.bloc('object Couleurs {', () => {
    e.ligne(`val accent = CouleurHumalis(${hex(marque.clair)}, ${hex(marque.sombre)})`);
    e.ligne(`val encreAccent = CouleurHumalis(${hex(marque.encreClair)}, ${hex(marque.encreSombre)})`);
    e.ligne('/** Vrai si le thème écrit « couleur marque … ». */');
    e.ligne(`const val MARQUE_CHOISIE = ${theme?.couleurs.some((c) => c.nom === 'marque') ?? false}`);
    // « couleur fond … » et « couleur texte … » : le fond et l'encre de toutes les pages.
    if (theme?.page) e.ligne(`val page = CouleurHumalis(${hex(theme.page.clair)}, ${hex(theme.page.sombre)})`);
    if (theme?.encre) e.ligne(`val encre = CouleurHumalis(${hex(theme.encre.clair)}, ${hex(theme.encre.sombre)})`);
    for (const [nom, c] of couleurs) {
      const k = nomKotlin(nom);
      e.ligne(`val ${k} = CouleurHumalis(${hex(c.clair)}, ${hex(c.sombre)})`);
      e.ligne(`val encre${k.charAt(0).toUpperCase()}${k.slice(1)} = CouleurHumalis(${hex(c.encreClair)}, ${hex(c.encreSombre)})`);
    }
  });
  e.ligne();
  e.ligne('/** Le mode clair ou sombre : celui du système, sauf si la personne en a choisi un (« changer theme par … »). */');
  e.bloc('object Apparence {', () => {
    e.ligne(`private var mode by EtatMemorise("humalis.theme", ${chaineKotlin(theme?.mode ?? 'automatique')})`);
    e.ligne('private var systeme by mutableStateOf(false)');
    e.ligne();
    e.ligne('/** Le mode du système, relu quand il change. */');
    e.ligne('@Composable');
    e.bloc('fun suivre() {', () => {
      e.ligne('val lu = isSystemInDarkTheme()');
      e.ligne('if (systeme != lu) systeme = lu');
    });
    e.ligne('/** « theme est sombre » : aussi dans un événement ou un calcul, pas seulement dans ce qui s\'affiche. */');
    if (widgetsDessines) {
      e.ligne('private var imposee by mutableStateOf<Boolean?>(null)');
      e.ligne('/** Un widget se dessine en clair puis en sombre, quel que soit le mode de l\'application. */');
      e.ligne('internal fun imposer(sombre: Boolean?) { imposee = sombre }');
    }
    e.ligne(`fun sombre(): Boolean = ${widgetsDessines ? 'imposee ?: ' : ''}when (mode) { "clair" -> false; "sombre" -> true; else -> systeme }`);
    e.ligne();
    e.bloc('fun changer(valeur: String) {', () => {
      e.ligne('mode = if (valeur == "bascule") (if (sombre()) "clair" else "sombre") else valeur');
    });
    e.ligne();
    e.ligne('/** « theme est automatique » : le mode suit celui du système. */');
    e.ligne('fun automatique(): Boolean = mode != "clair" && mode != "sombre"');
  });
  e.ligne();
  const enPlus = policesNommees(theme, polices);
  const titres = theme?.polices.find((p) => p.role === 'titres');
  const texte = theme?.polices.find((p) => p.role === 'texte');
  if (titres || texte || enPlus.size) {
    e.ligne();
    e.ligne('/** Les polices du thème : celle des titres, celle du texte, et celles que le CSS nomme. */');
    e.bloc('object Polices {', () => {
      e.ligne(`val titres: FontFamily = ${titres ? familleKotlin(titres, polices, theme!.polices) : texte ? familleKotlin(texte, polices, theme!.polices) : 'FontFamily.Default'}`);
      e.ligne(`val texte: FontFamily = ${texte ? familleKotlin(texte, polices, theme!.polices) : 'FontFamily.Default'}`);
      for (const [nom, code] of enPlus) e.ligne(`val ${code.replace('Polices.', '')}: FontFamily = ${familleKotlin(theme!.polices.find((p) => p.nom === nom && p.fichier && polices.has(p.fichier))!, polices, theme!.polices)}`);
    });
    e.ligne();
    if (titres || texte) e.bloc('private val typographie: Typography = Typography().let { t ->', () => {
      e.ligne('t.copy(');
      e.indenter(() => {
        for (const s of ['displayLarge', 'displayMedium', 'displaySmall', 'headlineLarge', 'headlineMedium', 'headlineSmall', 'titleLarge', 'titleMedium', 'titleSmall']) e.ligne(`${s} = t.${s}.copy(fontFamily = Polices.titres${titres?.graisse !== undefined ? `, fontWeight = androidx.compose.ui.text.font.FontWeight(${titres.graisse})` : ''}),`);
        for (const s of ['bodyLarge', 'bodyMedium', 'bodySmall', 'labelLarge', 'labelMedium', 'labelSmall']) e.ligne(`${s} = t.${s}.copy(fontFamily = Polices.texte${texte?.graisse !== undefined ? `, fontWeight = androidx.compose.ui.text.font.FontWeight(${texte.graisse})` : ''}),`);
      });
      e.ligne(')');
    });
  }
  e.ligne();
  e.ligne('@Composable');
  e.bloc('fun ThemeHumalis(contenu: @Composable () -> Unit) {', () => {
    e.ligne('Apparence.suivre()');
    e.ligne('val sombre = Apparence.sombre()');
    const pages = [
      ...(theme?.page ? ['background = Couleurs.page.lue()'] : []),
      ...(theme?.encre ? ['onBackground = Couleurs.encre.lue()'] : []),
      ...(theme?.page ? ['surface = Couleurs.page.lue()'] : []),
      ...(theme?.encre ? ['onSurface = Couleurs.encre.lue()'] : []),
    ].map((p) => `, ${p}`).join('');
    e.ligne(`val schema = if (sombre) darkColorScheme(primary = Couleurs.accent.lue(), onPrimary = Couleurs.encreAccent.lue()${pages}) else lightColorScheme(primary = Couleurs.accent.lue(), onPrimary = Couleurs.encreAccent.lue()${pages})`);
    e.ligne(`MaterialTheme(colorScheme = schema${titres || texte ? ', typography = typographie' : ''}, content = contenu)`);
  });
  return e.texte();
}

function sourcesKotlin(paquet: string, application: Application, serveur: string): string {
  const { sources } = application;
  const e = new EcrivainKotlin();
  e.ligne("// Produit par Humalis : les API que les pages appellent. Un jeton public part avec l'application ; un secret n'est jamais écrit ici.");
  e.ligne(`package ${paquet}`);
  e.ligne();
  e.bloc('object Sources {', () => {
    for (const s of sources) {
      const noms = nomsDeLaSource(application, s, cleJson);
      const libres = champsLibres(s);
      const champs = [
        `nom = ${chaineKotlin(s.nom)}`,
        // Une source à jeton secret : l'application appelle la passerelle du serveur Humalis, avec sa session ; le secret n'est jamais ici.
        `adresse = ${chaineKotlin(s.passerelle ? `${serveur}/api/passerelle/${encodeURIComponent(s.nom)}` : adresseServeur(s.adresse))}`,
        ...(s.entetes.length ? [`entetes = listOf(${s.entetes.map((h) => `${chaineKotlin(h.nom)} to ${chaineKotlin(h.valeur)}`).join(', ')})`] : []),
        ...(s.jetonPublic && !s.passerelle
          ? [`jeton = ${chaineKotlin(s.jetonPublic.valeur)}`, `placeJeton = ${chaineKotlin(s.jetonPublic.place.genre)}`, ...(s.jetonPublic.place.genre !== 'autorisation' ? [`nomJeton = ${chaineKotlin(s.jetonPublic.place.nom)}`] : [])]
          : []),
        ...(s.enveloppe !== undefined ? [`enveloppe = ${chaineKotlin(s.enveloppe)}`] : []),
        ...(s.erreurDans !== undefined ? [`erreurDans = ${chaineKotlin(s.erreurDans)}`] : []),
        ...(s.session ? ['session = true'] : s.passerelle ? ['session = true', 'compte = false'] : []),
        `essais = ${s.essais ?? 2}`,
        `delai = ${(s.delai ?? 10) * 1000}`,
        ...(noms.length ? [`noms = NomsDeSource(listOf(${noms.map(([api, interne]) => `${chaineKotlin(api)} to ${chaineKotlin(interne)}`).join(', ')})${libres.length ? `, libres = setOf(${libres.map(chaineKotlin).join(', ')})` : ''})`] : []),
      ];
      e.ligne(`val ${nomKotlin(s.nom)} = SourceHumalis(${champs.join(', ')})`);
    }
  });
  return e.texte();
}

/** L'adresse publique du serveur, pour les messages ; « https://ton-serveur » quand elle n'est pas donnée. */
const serveurPublic = (adresse?: string): string => (adresse && /^https:\/\//.test(adresse) ? adresse.replace(/\/+$/, '') : 'https://ton-serveur');

/** L'adresse du serveur vue depuis l'émulateur : « localhost » y désigne le téléphone, l'ordinateur est 10.0.2.2. */
export function adresseServeur(adresse: string): string {
  return adresse.replace(/^http:\/\/(localhost|127\.0\.0\.1)(?=[:/]|$)/i, 'http://10.0.2.2').replace(/\/+$/, '');
}

const ROUTES_KT = String.raw`
/** Où revenir après la connexion : la page réservée qui a renvoyé vers « sinon ». */
object Routes {
    var apresConnexion: String? = null
    /** « carte#desserts » : l'ancre où la page qui s'ouvre doit descendre. */
    var ancre: String? = null
    /** La navigation à l'écran : un geste commencé avant que l'écran tourne finit dans la nouvelle. */
    var ouverte: java.lang.ref.WeakReference<NavHostController>? = null
}

private fun aLEcran(nav: NavHostController): NavHostController = Routes.ouverte?.get() ?: nav

/** L'adresse d'une page de l'historique, avec ses paramètres et ses filtres du moment. */
private fun adresseDe(e: androidx.navigation.NavBackStackEntry): String = entreeDe(e).adresse.value ?:
    Regex("\\{([^}]+)\\}").replace(e.destination.route ?: "") { m -> android.net.Uri.encode(e.arguments?.getString(m.groupValues[1]) ?: "") }

private fun entreeDe(e: androidx.navigation.NavBackStackEntry): EntreeHumalis = androidx.lifecycle.ViewModelProvider(e)[EntreeHumalis::class.java]

/** Un filtre de la page : celui du dernier lien vers elle, sinon celui de l'adresse qui l'a ouverte. */
private fun filtreDe(e: androidx.navigation.NavBackStackEntry, nom: String): String =
    entreeDe(e).adresse.value?.let { android.net.Uri.parse("humalis://page/$it").getQueryParameter(nom) ?: "" } ?: e.arguments?.getString(nom) ?: ""

/** La même page, avec un autre filtre ou le même : elle reste à l'écran, son filtre change et son chargement se refait. */
private fun surPlace(ici: androidx.navigation.NavBackStackEntry?, route: String): Boolean {
    val avant = ici?.let { adresseDe(it) } ?: return false
    if (avant.substringBefore('?') != route.substringBefore('?')) return false
    val garde = entreeDe(ici)
    if (avant != route) garde.filtres.apply { addLast(avant); if (size > 50) removeFirst() }
    garde.montrer(route)
    return true
}

/**
 * Une page se pose sur la précédente. La même page avec un autre filtre (un onglet, un tri) change sur place, sans se redessiner en
 * entier : cent changements n'en gardent qu'une, et « revenir » retrouve le filtre d'avant (les cinquante derniers).
 */
fun allerVers(navDuGeste: NavHostController, route: String) {
    val nav = aLEcran(navDuGeste)
    if (!surPlace(nav.currentBackStackEntry, route)) nav.navigate(route)
}

/** « revenir » : le filtre d'avant de cette page, sinon la page d'avant ; faux s'il n'y a rien. */
fun revenirHumalis(navDuGeste: NavHostController): Boolean {
    val nav = aLEcran(navDuGeste)
    val garde = nav.currentBackStackEntry?.let { entreeDe(it) } ?: return nav.popBackStack()
    garde.montrer(garde.filtres.removeLastOrNull() ?: return nav.popBackStack())
    return true
}

/**
 * Un onglet de la barre : il retrouve ce qu'il montrait. Si le menu d'un grand écran avait ouvert par-dessus la page d'un autre onglet,
 * c'est elle qui reviendrait, et l'onglet touché ne s'ouvrirait jamais : il repart alors de sa propre page.
 */
fun ouvrirOngletHumalis(nav: NavHostController, onglets: List<String>, rang: Int) {
    val route = onglets[rang].substringBefore('?')
    nav.navigate(route) { popUpTo(nav.graph.id) { saveState = true }; launchSingleTop = true; restoreState = true }
    val revenue = onglets.indexOf(nav.currentDestination?.route)
    if (revenue >= 0 && revenue != rang) nav.navigate(route) { popUpTo(nav.graph.id) }
}

/**
 * À la racine d'un onglet, le retour d'Android (le geste ou le bouton) ramène à l'onglet d'avant ; sans historique, au premier.
 * Du premier, il quitte l'application. Une page ouverte par-dessus un onglet garde son propre retour, qui passe avant celui-ci.
 */
@Composable
fun RetourEntreOngletsHumalis(nav: NavHostController, onglets: List<String>, actuelle: String?) {
    val vus = androidx.compose.runtime.saveable.rememberSaveable(saver = androidx.compose.runtime.saveable.listSaver<MutableList<Int>, Int>({ it.toList() }, { it.toMutableList() })) { mutableListOf<Int>() }
    val rang = onglets.indexOf(actuelle)
    if (rang < 0) return
    if (vus.lastOrNull() != rang) { vus.remove(rang); vus.add(rang) }
    val vers = vus.lastOrNull { it != rang } ?: if (rang > 0) 0 else null
    androidx.activity.compose.BackHandler(enabled = vers != null && nav.previousBackStackEntry == null) {
        vus.remove(rang)
        vers?.let { ouvrirOngletHumalis(nav, onglets, it) }
    }
}

/** Un lien de la navigation commune vers une entrée : la page ouverte est remplacée ; la pile repart de la première page. */
fun allerAuMenu(navDuGeste: NavHostController, route: String) {
    val nav = aLEcran(navDuGeste)
    if (surPlace(nav.currentBackStackEntry, route)) return
    nav.navigate(route) { popUpTo(nav.graph.startDestinationId); launchSingleTop = true }
}

/** « aller a "…" puis continuer » : la page qui attendait la connexion, sinon celle donnée. */
fun continuerVers(navDuGeste: NavHostController, sinon: String) {
    val nav = aLEcran(navDuGeste)
    val route = Routes.apresConnexion ?: sinon
    Routes.apresConnexion = null
    nav.navigate(route) { popUpTo(nav.graph.id) { inclusive = true } }
}

/**
 * Une adresse lue dans une variable : externe (https, mailto, tel), une page de l'application par son adresse
 * (« /produit/3 ») ou par son nom (« panier »), comme sur le web. Une page inconnue le dit.
 */
fun ouvrirLien(nav: NavHostController, adresse: String) {
    if (Regex("^[a-z][a-z0-9+.-]*:", RegexOption.IGNORE_CASE).containsMatchIn(adresse.trim())) return ouvrirExterne(adresse)
    val route = depuisChemin(adresse) ?: PAGES_PAR_NOM[adresse.trim().trim('/')]
    if (route != null) allerVers(nav, route)
    else Messages.afficher("La page « " + adresse + " » n'existe pas.", "erreur")
}

/** « /produit/3 » → « produit/3 », d'après les adresses des pages du site. */
fun depuisChemin(chemin: String): String? {
    val morceaux = chemin.substringBefore('?').substringBefore('#').trim('/').split('/').filter { it.isNotEmpty() }
    for ((motif, route) in CHEMINS) {
        val attendus = motif.trim('/').split('/').filter { it.isNotEmpty() }
        if (attendus.size != morceaux.size) continue
        if (attendus.zip(morceaux).all { (a, m) -> a.startsWith(":") || a == m }) {
            var lue = route.substringBefore('?')
            attendus.zip(morceaux).filter { it.first.startsWith(":") }.forEach { (a, m) -> lue = lue.replace("{" + a.drop(1) + "}", Uri.encode(Uri.decode(m))) }
            return lue
        }
    }
    return null
}

/** Une page réservée : les autres sont renvoyés vers « sinon », puis reviennent ici après s'être connectés. */
@Composable
fun GardeHumalis(nav: NavHostController, qui: String, sinon: String, ici: String, contenu: @Composable () -> Unit) {
    LaunchedEffect(Unit) { Session.attendre() }
    if (!Session.pret) {
        Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
        return
    }
    val autorise = when (qui) {
        "connecte" -> Session.connecte
        "admin" -> Session.admin
        else -> Session.aRole(*qui.removePrefix("role:").split(",").map { it.trim() }.toTypedArray())
    }
    if (autorise) contenu()
    else LaunchedEffect(Unit) {
        Routes.apresConnexion = ici
        nav.navigate(sinon) { popUpTo(nav.graph.id) { inclusive = true } }
    }
}
`;

interface RouteAndroid {
  ecran: Ecran;
  motif: string;
  parametres: string[];
  filtres: string[];
}

function routesDe(application: Application): Map<string, RouteAndroid> {
  const routes = new Map<string, RouteAndroid>();
  const pris = new Set<string>();
  for (const e of application.ecrans) {
    let base = nomRoute(e.nom);
    for (let i = 2; pris.has(base); i++) base = `${nomRoute(e.nom)}_${i}`;
    pris.add(base);
    const parametres = (e.parametresAdresse ?? []).map(nomKotlin);
    const filtres = (e.filtres ?? []).map((f) => nomKotlin(f.nom));
    const motif = base + parametres.map((p) => `/{${p}}`).join('') + (filtres.length ? `?${filtres.map((f) => `${f}={${f}}`).join('&')}` : '');
    routes.set(e.nom, { ecran: e, motif, parametres, filtres });
  }
  return routes;
}

/** La route d'une page, avec ses valeurs écrites en Kotlin : `"produit/${Uri.encode(id)}"`. */
function routeKotlin(r: RouteAndroid, parametres: string[], filtres: string[]): string {
  let texte = r.motif.split('/{')[0].split('?')[0];
  parametres.forEach((p) => (texte += `/\${Uri.encode(${p})}`));
  const avecValeur = r.filtres.map((f, i) => ({ f, v: filtres[i] })).filter((x) => x.v !== undefined && x.v !== '""');
  if (avecValeur.length) texte += `?${avecValeur.map((x) => `${x.f}=\${Uri.encode(${x.v})}`).join('&')}`;
  return `"${texte}"`;
}

function applicationKotlin(paquet: string, application: Application, routes: Map<string, RouteAndroid>, entree: Ecran, disposition: { entete?: string; sansEntete: string[]; pied?: string; sansPied: string[] }, onglets: { titre: string; route: string; icone?: string }[], avecApple = false, avecMenus = false, ecransDessines = false, ouverture?: string, ongletsLus = false): string {
  const e = new EcrivainKotlin();
  const parentDe = (x: Ecran) => (x.parent !== undefined ? application.ecrans.find((p) => p.nom === x.parent) : undefined);
  const liensProfonds = liensProfondsDe(application, routes, entree);
  e.ligne("// Produit par Humalis : l'application, ses pages et leur navigation.");
  e.ligne(`package ${paquet}`);
  e.ligne();
  for (const i of [
    'android.net.Uri',
    'android.os.Bundle',
    'androidx.fragment.app.FragmentActivity',
    'androidx.activity.compose.setContent',
    'androidx.activity.enableEdgeToEdge',
    'androidx.compose.foundation.layout.*',
    'androidx.compose.material3.*',
    'androidx.compose.runtime.*',
    'androidx.compose.ui.Alignment',
    'androidx.compose.ui.Modifier',
    'androidx.navigation.NavHostController',
    'androidx.navigation.NavType',
    'androidx.navigation.compose.NavHost',
    'androidx.navigation.compose.composable',
    'androidx.navigation.compose.currentBackStackEntryAsState',
    'androidx.navigation.compose.rememberNavController',
    'androidx.navigation.navArgument',
    'androidx.navigation.navDeepLink',
    'android.content.Intent',
    'kotlinx.coroutines.launch',
    ...(avecMenus ? ['androidx.compose.foundation.focusable', 'androidx.compose.ui.focus.focusRequester', 'androidx.compose.ui.input.key.onPreviewKeyEvent'] : []),
  ]) e.ligne(`import ${i}`);
  e.ligne();
  e.bloc('class MainActivity : FragmentActivity() {', () => {
    e.bloc('override fun onCreate(savedInstanceState: Bundle?) {', () => {
      e.ligne('super.onCreate(savedInstanceState)');
      e.ligne('Appli.contexte = applicationContext');
      e.ligne('Activite.courante = this');
      e.ligne('IntentionRecue.nettoyer(intent)');
      if (application.misesAJourMagasin) e.ligne('MisesAJour.suivre(this)');
      // La mémoire des agents de l'appareil suit le compte dès le lancement.
      if (application.serveurs.length > 0 && utiliseAgentsAppareilAndroid(application)) e.ligne('AgentsAppareil.demarrer()');
      e.ligne('enableEdgeToEdge()');
      // Une application où l'on se connecte ne laisse pas d'image de son écran parmi les applications récentes.
      if (aUneConnexion(application)) e.ligne('if (android.os.Build.VERSION.SDK_INT >= 33) setRecentsScreenshotEnabled(false)');
      if (ecransDessines) e.ligne('BarreDEtat.suivre(this)');
      if (application.liensProfonds) e.ligne('lireLien(intent)');
      // Les fenêtres dessinées sont posées à part de la page : elles écoutent aussi.
      if (application.vibrationAuToucher && ecransDessines) e.ligne('auToucherDesCouches = { Modifier.vibrationAuToucher(androidx.compose.ui.platform.LocalView.current) }');
      const racine = ouverture ? `${ouverture} { ApplicationHumalis() }` : 'ApplicationHumalis()';
      e.ligne(application.vibrationAuToucher ? `setContent { VibrationHumalis { ${racine} } }` : `setContent { ${racine} }`);
    });
    if (aUneConnexion(application)) {
      e.ligne();
      e.ligne("/** Avant Android 13, l'image des applications récentes se prend en quittant l'écran : elle est refusée à ce moment-là seulement, une capture d'écran de la personne marche toujours. */");
      e.bloc('override fun onPause() {', () => {
        e.ligne('if (android.os.Build.VERSION.SDK_INT < 33) window.addFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE)');
        e.ligne('super.onPause()');
      });
    }
    const reprise = [...(aUneConnexion(application) ? ['if (android.os.Build.VERSION.SDK_INT < 33) window.clearFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE)'] : []), ...(application.liensProfonds && avecApple ? ['ConnexionApple.reprise()'] : [])];
    if (reprise.length) {
      e.ligne();
      e.bloc('override fun onResume() {', () => {
        e.ligne('super.onResume()');
        for (const l of reprise) e.ligne(l);
      });
    }
    e.ligne();
    e.ligne("/** Le mode sombre, la taille du texte : l'écran se redessine sans se refaire, et ce que la personne écrivait reste. Les barres du système suivent. */");
    e.bloc('override fun onConfigurationChanged(neuve: android.content.res.Configuration) {', () => {
      e.ligne('super.onConfigurationChanged(neuve)');
      e.ligne('enableEdgeToEdge()');
    });
    e.ligne();
    e.bloc('override fun onDestroy() {', () => {
      e.ligne('if (Activite.courante === this) Activite.courante = null');
      e.ligne('super.onDestroy()');
    });
    e.ligne();
    e.ligne(application.liensProfonds ? '/** Un lien profond reçu quand l\'application est déjà ouverte : la navigation le suit. */' : '/** Ce que le système ou une autre application demande quand celle-ci est déjà ouverte. */');
    e.bloc('override fun onNewIntent(intent: Intent) {', () => {
      e.ligne('super.onNewIntent(intent)');
      e.ligne('IntentionRecue.nettoyer(intent)');
      if (application.liensProfonds) e.ligne('if (lireLien(intent)) Liens.recu = intent');
    });
    if (application.liensProfonds) {
      e.ligne();
      e.ligne('/** Un lien reçu : le retour d\'Apple, ou le jeton d\'un lien de mot de passe ; vrai s\'il mène à une page. */');
      e.bloc('private fun lireLien(intent: Intent?): Boolean {', () => {
        e.ligne('val adresse = intent?.data ?: return false');
        if (avecApple) {
          e.ligne('if (adresse.host == "connexion-apple") { ConnexionApple.recevoir(adresse); return false }');
        }
        e.ligne('adresse.encodedFragment?.takeIf { it.startsWith("jeton=") }?.let { Session.jetonDeLien = android.net.Uri.decode(it.removePrefix("jeton=")) }');
        e.ligne('return true');
      });
    }
  });
  if (application.liensProfonds) {
    e.ligne();
    e.bloc('object Liens {', () => e.ligne('var recu by mutableStateOf<Intent?>(null)'));
  }
  e.ligne();
  e.ligne('/** Les adresses des pages du site et leur route dans l\'application (pour « lien … vers variable »). */');
  const chemins = cheminsDesPages(application);
  e.ligne(`val CHEMINS = listOf(${[...routes.entries()].map(([nom, r]) => `${chaineKotlin(chemins.get(nom) ?? '/')} to ${chaineKotlin(r.motif)}`).join(', ')})`);
  e.ligne('/** Les pages sans paramètre, par leur nom (« rediriger vers variable » qui vaut un nom de page). */');
  e.ligne(`val PAGES_PAR_NOM = mapOf<String, String>(${[...routes.entries()].filter(([, r]) => !r.motif.includes('{')).map(([nom, r]) => `${chaineKotlin(nom)} to ${chaineKotlin(r.motif)}`).join(', ')})`);
  e.ligne();
  e.ligne('@Composable');
  e.bloc('fun ApplicationHumalis() {', () => {
    e.bloc('ThemeHumalis {', () => {
      e.ligne('val nav = rememberNavController()');
      e.ligne('val portee = gestesHumalis');
      e.ligne('androidx.compose.runtime.SideEffect { Routes.ouverte = java.lang.ref.WeakReference(nav) }');
      e.ligne('val actuelle = nav.currentBackStackEntryAsState().value?.destination?.route');
      e.bloc('androidx.compose.runtime.DisposableEffect(nav) {', () => {
        e.ligne(`val fermee = { oublierLesPages(nav, ${onglets.length ? `listOf(${onglets.map((o) => chaineKotlin(o.route)).join(', ')})` : 'emptyList()'}) }`);
        e.ligne('Session.quandSessionFermee.add(fermee)');
        e.ligne('onDispose { Session.quandSessionFermee.remove(fermee) }');
      });
      if (application.liensProfonds) e.ligne('LaunchedEffect(Liens.recu) { Liens.recu?.let { nav.handleDeepLink(it); Liens.recu = null } }');
      const dessinsDuProjet = new Set((application.iconesDessinees ?? []).map((x) => x.nom));
      // La route d'un onglet, sans ses filtres : « problemes?id={id} » s'ouvre par « problemes ».
      const ouvrirOnglet = (rang: string) => `ouvrirOngletHumalis(nav, listOf(${onglets.map((o) => chaineKotlin(o.route)).join(', ')}), ${rang})`;
      if (onglets.length) e.ligne(`RetourEntreOngletsHumalis(nav, listOf(${onglets.map((o) => chaineKotlin(o.route)).join(', ')}), actuelle)`);
      if (onglets.length && ecransDessines) {
        // Une application dessinée : la barre flotte sur ses pages, au téléphone, même tourné. Sur une tablette, la page a sa propre navigation.
        e.ligne(`val routesDesOnglets = listOf(${onglets.map((o) => chaineKotlin(o.route)).join(', ')})`);
        e.ligne('val rangOnglet = routesDesOnglets.indexOf(actuelle)');
        if (!application.barreSurOngletsSeulement) e.ligne('var dernierOnglet by androidx.compose.runtime.saveable.rememberSaveable { mutableStateOf(0) }\n        if (rangOnglet >= 0) dernierOnglet = rangOnglet');
        e.ligne(`val barreVisible = ${application.barreSurOngletsSeulement ? 'rangOnglet >= 0 && ' : ''}androidx.compose.ui.platform.LocalConfiguration.current.let { it.screenWidthDp < 700 || it.smallestScreenWidthDp < 600 } && WindowInsets.ime.getBottom(androidx.compose.ui.platform.LocalDensity.current) == 0`);
        e.ligne('val pageSousLaBarre = rememberPageSousLaBarre()');
        e.ligne('Scaffold { marges ->');
      } else if (onglets.length) {
        // « et badge … » : le nombre au coin de l'icône.
        const iconeOnglet = (icone: string, i: number) => (ongletsLus ? `BadgedBox({ badgeHumalis(lus[${i}].second)?.let { Badge { Text(it) } } }) { Icon(Icones.${nomKotlin(icone)}, null) }` : `Icon(Icones.${nomKotlin(icone)}, null)`);
        e.bloc('Scaffold(bottomBar = {', () => {
          const barre = () => e.bloc(ongletsLus ? 'OngletsLus(nav) { lus -> NavigationBar {' : 'NavigationBar {', () => {
            for (const o of onglets) {
              e.ligne(`NavigationBarItem(selected = actuelle == ${chaineKotlin(o.route)}, onClick = { ${ouvrirOnglet(String(onglets.indexOf(o)))} }, icon = { ${o.icone ? iconeOnglet(o.icone, onglets.indexOf(o)) : ''} }, label = { Text(${ongletsLus ? `lus[${onglets.indexOf(o)}].first` : chaineKotlin(o.titre)}) })`);
            }
          }, ongletsLus ? '} }' : '}');
          // « avec barre seulement sur les onglets » : une page ouverte par-dessus n'a pas la barre.
          if (application.barreSurOngletsSeulement) e.bloc(`if (actuelle in listOf<String?>(${onglets.map((o) => chaineKotlin(o.route)).join(', ')})) {`, barre);
          else barre();
        }, '}) { marges ->');
      } else e.ligne('Scaffold { marges ->');
      e.indenter(() => {
        const clavier = avecMenus ? '.focusRequester(clavierMenus).focusable().onPreviewKeyEvent { raccourciDesMenus(menus, it) { c -> portee.launch { c() } } }' : '';
        if (avecMenus) {
          e.ligne('val menus = remember(nav) { menusDe(nav) }');
          e.ligne('val clavierMenus = remember { androidx.compose.ui.focus.FocusRequester() }');
          e.ligne('LaunchedEffect(Unit) { try { clavierMenus.requestFocus() } catch (e: IllegalStateException) { } }');
        }
        const dessinees = [...routes.values()].filter((r) => r.ecran.dessin && ecransDessines);
        const flottante = onglets.length > 0 && ecransDessines;
        const boite = `Box(Modifier.fillMaxSize().padding(marges).consumeWindowInsets(marges).imePadding()${flottante ? '.padding(bottom = if (barreVisible) HAUTEUR_BARRE_ONGLETS + ECART_BARRE_ONGLETS else androidx.compose.ui.unit.Dp(0f))' : ''}${clavier}) {`;
        // Une page dessinée occupe tout l'écran, barres du système comprises : son CSS dit ce qu'il leur laisse.
        const barreMontree = !onglets.length || flottante ? 'false' : application.barreSurOngletsSeulement ? `actuelle in listOf<String?>(${onglets.map((o) => chaineKotlin(o.route)).join(', ')})` : 'true';
        if (dessinees.length) {
          e.ligne(`val dessinee = ${dessinees.length === routes.size && !disposition.entete ? 'true' : `actuelle in listOf<String?>(${dessinees.filter((r) => !disposition.entete || disposition.sansEntete.includes(r.motif)).map((r) => chaineKotlin(r.motif)).join(', ')})`}`);
          e.ligne(`val bas = if (${barreMontree}) marges.calculateBottomPadding() else androidx.compose.ui.unit.Dp(0f)`);
        }
        const ouvrir = dessinees.length ? `Box(if (dessinee) Modifier.fillMaxSize().padding(bottom = bas)${clavier} else ${boite.slice(4, -3)}) {` : boite;
        const porter = (suite: () => void) => (dessinees.length ? e.bloc(`androidx.compose.runtime.CompositionLocalProvider(LocalPleinEcran provides dessinee${flottante ? ', LocalBarreOnglets provides if (barreVisible) HAUTEUR_BARRE_ONGLETS + ECART_BARRE_ONGLETS else androidx.compose.ui.unit.Dp(0f)' : ''}) {`, suite) : suite());
        porter(() => e.bloc(ouvrir, () => {
          e.bloc(`Column(Modifier.fillMaxSize()${flottante ? '.gardeePourLaBarre(pageSousLaBarre)' : ''}) {`, () => {
            if (avecMenus) e.ligne('BarreMenusHumalis(menus) { c -> portee.launch { c() } }');
            if (disposition.entete) e.ligne(`if (actuelle !in listOf<String?>(${disposition.sansEntete.map((r) => chaineKotlin(r)).join(', ')})) ${disposition.entete}(nav)`);
            e.bloc(`NavHost(nav, startDestination = ${chaineKotlin(routes.get(entree.nom)!.motif)}, modifier = Modifier.weight(1f)${dessinees.length ? ', enterTransition = { androidx.compose.animation.EnterTransition.None }, exitTransition = { androidx.compose.animation.ExitTransition.None }' : ''}) {`, () => {
              for (const [, r] of routes) {
                const args = r.filtres.length ? `, arguments = listOf(${r.filtres.map((f) => `navArgument(${chaineKotlin(f)}) { type = NavType.StringType; defaultValue = "" }`).join(', ')})` : '';
                const liens = liensProfonds.get(r.ecran.nom) ?? [];
                const profonds = liens.length ? `, deepLinks = listOf(${liens.map((l) => `navDeepLink { uriPattern = ${chaineKotlin(l)} }`).join(', ')})` : '';
                const lus = [...r.parametres.map((p) => `${p} = e.arguments?.getString(${chaineKotlin(p)}) ?: ""`), ...r.filtres.map((f) => `${f}Lu = filtreDe(e, ${chaineKotlin(f)})`)];
                let appel = `Page${nomApplication(simplifier(r.ecran.nom) || 'page')}(${['nav', ...lus, ...(r.ecran.parent !== undefined ? ['imbriquee = true'] : [])].join(', ')})`;
                // Une sous-page se montre dans sa page parente, à l'endroit de « sous page » (et ainsi de suite).
                for (let parent = parentDe(r.ecran), vus = 0; parent && vus < 8; parent = parentDe(parent), vus++) {
                  appel = `Page${nomApplication(simplifier(parent.nom) || 'page')}(nav, sousPage = { ${appel} })`;
                }
                const reservee = r.ecran.reservee;
                const sinon = reservee ? routes.get(reservee.sinon) : undefined;
                e.bloc(`composable(${chaineKotlin(r.motif)}${args}${profonds}) { e ->`, () => {
                  if (reservee && sinon) {
                    const ici = routeKotlin(r, r.parametres.map((p) => `e.arguments?.getString(${chaineKotlin(p)}) ?: ""`), []);
                    e.ligne(`PageGardeeHumalis(nav, e) { GardeHumalis(nav, ${chaineKotlin(reservee.qui)}, ${chaineKotlin(sinon.motif.split('/{')[0].split('?')[0])}, ${ici}) { ${appel} } }`);
                  } else e.ligne(`PageGardeeHumalis(nav, e) { ${appel} }`);
                });
              }
            });
            if (disposition.pied) e.ligne(`if (actuelle !in listOf<String?>(${disposition.sansPied.map((r) => chaineKotlin(r)).join(', ')})) ${disposition.pied}(nav)`);
          });
          if (flottante) {
            const donnees = onglets.map((o, i) => {
              const sienne = o.icone && dessinsDuProjet.has(o.icone) ? o.icone : undefined;
              const pleine = sienne && dessinsDuProjet.has(`${sienne}-plein`) ? `${sienne}-plein` : undefined;
              return `OngletHumalis(${ongletsLus ? `lus[${i}].first, lus[${i}].second` : `${chaineKotlin(o.titre)}, ""`}, ${sienne ? chaineKotlin(sienne) : 'null'}, ${pleine ? chaineKotlin(pleine) : 'null'}, ${!sienne && o.icone ? `Icones.${nomKotlin(o.icone)}` : 'null'})`;
            });
            const barre = `BarreOngletsHumalis(listOf(${donnees.join(', ')}), ${application.barreSurOngletsSeulement ? 'rangOnglet' : 'dernierOnglet'}, pageSousLaBarre) { rang -> if (rang != rangOnglet) { ${ouvrirOnglet('rang')} } }`;
            e.ligne(`if (barreVisible) ${ongletsLus ? `OngletsLus(nav) { lus -> ${barre} }` : barre}`);
          }
          e.ligne(`${ecransDessines ? 'MessagesDessines' : 'MessagesHumalis'} { actions -> portee.launch { actions() } }`);
        }));
      });
      e.ligne('}');
      e.ligne(ecransDessines ? 'ConfirmationDessinee()' : 'ConfirmationHumalis()');
    });
  });
  e.ligne(ROUTES_KT.replace(/^\n/, ''));
  return e.texte().replace(/\n+$/, '\n');
}

/**
 * Les liens profonds de chaque page : « magasin://produit/42 » (le schéma), et
 * « https://exemple.fr/essai/produit/42 » avec un domaine. Les morceaux suivent
 * l'adresse de la page sur le site ; « :id » reçoit un paramètre.
 */
function liensProfondsDe(application: Application, routes: Map<string, RouteAndroid>, entree: Ecran): Map<string, string[]> {
  const liens = new Map<string, string[]>();
  const profonds = application.liensProfonds;
  if (!profonds) return liens;
  const chemins = cheminsDesPages(application);
  for (const [nom, r] of routes) {
    // La page d'entrée a l'adresse « / » : « magasin://accueil » l'ouvre aussi.
    if (r.ecran === entree) {
      liens.set(nom, [`${profonds.schema}://${r.motif}`]);
      continue;
    }
    let rang = 0;
    const morceaux = (chemins.get(nom) ?? `/${nom}`).split('/').filter(Boolean).map((m) => (m.startsWith(':') && rang < r.parametres.length ? `{${r.parametres[rang++]}}` : m));
    if (morceaux.length === 0) continue;
    const suite = r.filtres.length ? `?${r.filtres.map((f) => `${f}={${f}}`).join('&')}` : '';
    const chemin = morceaux.join('/');
    liens.set(nom, [`${profonds.schema}://${chemin}${suite}`, ...(profonds.domaine ? [`https://${profonds.domaine.replace(/\/+$/, '')}/${chemin}${suite}`] : [])]);
  }
  return liens;
}

/** Le fichier qui dit à Android que le site confie ses liens https:// à l'application. */
function liensDuSite(identifiant: string, empreinte: string): string {
  return `${JSON.stringify([{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: identifiant, sha256_cert_fingerprints: [empreinte.toUpperCase()] } }], null, 2)}\n`;
}

function lisezmoi(nom: string, identifiant: string, serveur: string | undefined): string {
  return `# ${nom} — application Android

Projet produit par Humalis : Kotlin et Jetpack Compose, sans navigateur embarqué.
Le compilateur réécrit ce dossier à chaque compilation : changez le fichier Humalis, pas ce code.

- Identifiant : \`${identifiant}\`
- Android ${VERSIONS.sdkMinimum === 26 ? '8.0' : VERSIONS.sdkMinimum} au minimum, compilé pour Android 16 (API ${VERSIONS.sdkCible})
- Gradle ${VERSIONS.gradle}, plugin Android ${VERSIONS.pluginAndroid}, Kotlin ${VERSIONS.kotlin}, Compose BOM ${VERSIONS.composeBom}
${serveur ? `- Serveur appelé : \`${serveur}\`\n` : ''}
## Lancer l'application

Avec Android Studio : « Open », choisissez ce dossier, puis ▶ sur un émulateur ou un téléphone.

En ligne de commande (Gradle ${VERSIONS.gradle} et le SDK Android installés) :

\`\`\`sh
echo "sdk.dir=$ANDROID_HOME" > local.properties
gradle assembleDebug
adb install -r app/build/outputs/apk/debug/app-debug.apk
\`\`\`

Depuis l'émulateur, l'ordinateur s'appelle \`10.0.2.2\` : un serveur Humalis lancé sur
\`http://localhost:3000\` est appelé à \`http://10.0.2.2:3000\`. Sur un vrai téléphone,
compilez avec \`--serveur https://…\`.

## Publier

La version et son numéro se donnent à la construction ; la clé de publication vient de l'environnement,
jamais de ce dossier :

\`\`\`sh
export HUMALIS_ANDROID_CLE=/chemin/vers/publication.jks
export HUMALIS_ANDROID_CLE_MOT_DE_PASSE=…
export HUMALIS_ANDROID_CLE_ALIAS=publication
gradle bundleRelease -Phumalis.version=1.2.0 -Phumalis.numero=12
\`\`\`

Le fichier signé est \`app/build/outputs/bundle/release/app-release.aab\`, à déposer sur la Play Console.
Sans \`HUMALIS_ANDROID_CLE\`, la construction « release » n'est pas signée. Chaque publication demande un numéro
plus grand que la précédente.

## Déboguer

Avec l'extension Humalis d'Android Studio, ouvrez aussi le fichier Humalis (File › Open),
posez un point d'arrêt dans sa marge et lancez « Debug 'app' » : l'application s'arrête
sur la ligne Humalis, le pas à pas avance d'une ligne Humalis à la suivante et la vue
Variables montre les variables de la page. La construction « debug » relie le code aux
lignes Humalis d'après \`app/${TABLE_DEBOGUEUR}\`.
`;
}

/**
 * Les pages d'un appareil : le téléphone (sans « sur montre » ni « sur tele »), la montre ou la télévision.
 * Un bloc « sur montre : » n'est gardé que dans l'application de la montre, « sur tele : » dans celle de la télévision.
 */
function pourAppareil(application: Application, appareil?: 'montre' | 'tele'): Application {
  const filtrer = (v: unknown): unknown => {
    if (Array.isArray(v)) {
      return v.flatMap((n) => {
        const p = n && typeof n === 'object' ? (n as { plateforme?: string }).plateforme : undefined;
        if (p === 'montre' || p === 'tele') return p === appareil ? (filtrer((n as { corps: unknown[] }).corps) as unknown[]) : [];
        return [filtrer(n)];
      });
    }
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, filtrer(x)]));
    return v;
  };
  const ecrans = application.ecrans.filter((e) => e.appareil === appareil).map((e) => filtrer({ ...e, appareil: undefined }) as Ecran);
  const resultat: Application = { ...application, ecrans, composants: filtrer(application.composants) as Application['composants'] };
  if (application.disposition) resultat.disposition = filtrer(application.disposition) as Application['disposition'];
  if (appareil) {
    // L'application de la montre ou de la télévision n'a que ses pages : pas de formes, de liens profonds ni d'onglets.
    delete resultat.formes;
    delete resultat.liensProfonds;
    delete resultat.ongletsApplication;
    delete resultat.ouverture;
    if (appareil === 'montre') delete resultat.disposition;
  }
  return resultat;
}

/** Les fichiers propres à la montre (Wear OS) et à la télévision (Android TV). */
const CADRE_MONTRE_KT = String.raw`// Produit par Humalis : le cadre de l'application de la montre (Compose for Wear OS).
package PAQUET

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.unit.dp
import androidx.wear.compose.material3.AppScaffold
import androidx.wear.compose.material3.MaterialTheme
import androidx.wear.compose.material3.ScreenScaffold
import androidx.wear.compose.material3.TimeText

/** Les marges du haut et du bas de l'écran rond (sous l'heure, dans la courbe), posées dans le contenu qui défile. */
private val LocalMargesMontre = staticCompositionLocalOf { PaddingValues(0.dp) }

/** Les marges du haut et du bas de la montre, pour la colonne qui défile d'une page. */
@Composable
fun margesMontre(): PaddingValues = LocalMargesMontre.current

/**
 * L'heure en haut de l'écran rond, et des marges qui suivent sa courbe ; on revient en arrière en glissant vers la droite.
 * Les marges du haut et du bas vont dans la page qui défile (margesMontre) : une ligne passe sous l'heure et jusqu'au
 * bord de l'écran au lieu d'être rognée par un cadre fixe.
 */
@Composable
fun CadreMontre(contenu: @Composable () -> Unit) {
    val rond = LocalConfiguration.current.isScreenRound
    val largeur = LocalConfiguration.current.screenWidthDp
    val enPlus = if (rond) 18.dp else 4.dp
    MaterialTheme {
        AppScaffold(timeText = { TimeText() }) {
            ScreenScaffold { marges ->
                CompositionLocalProvider(LocalMargesMontre provides PaddingValues(top = marges.calculateTopPadding() + enPlus, bottom = marges.calculateBottomPadding() + enPlus)) {
                    Box(Modifier.fillMaxSize().padding(horizontal = if (rond) (largeur * 0.08f).dp else 4.dp)) {
                        contenu()
                    }
                }
            }
        }
    }
}
`;

/** La colonne qui défile d'une page (src/cibles/android/page.ts), où la montre ajoute les marges de son écran rond. */
const DEFILEMENT_PAGE = '.verticalScroll(rememberScrollState()).padding(16.dp)';

const CADRE_TELE_KT = String.raw`// Produit par Humalis : le cadre de l'application de la télévision.
package PAQUET

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

/**
 * Les marges de sécurité d'un téléviseur (48 sur 27 points), peintes du fond de l'application (clair ou sombre, comme
 * elle) ; la télécommande passe d'un élément à l'autre avec les flèches, et « OK » le touche, comme un doigt.
 */
@Composable
fun CadreTele(contenu: @Composable () -> Unit) {
    ThemeHumalis {
        Box(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background).padding(horizontal = 48.dp, vertical = 27.dp)) {
            contenu()
        }
    }
}
`;

const BANNIERE_TELE = `<?xml version="1.0" encoding="utf-8"?>
<!-- Produit par Humalis : la bannière de l'application dans l'accueil d'Android TV (320 × 180). -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="320dp"
    android:height="180dp"
    android:viewportWidth="320"
    android:viewportHeight="180">
    <path android:fillColor="@color/ic_launcher_background" android:pathData="M0,0h320v180h-320z" />
    <path android:fillColor="#FFFFFF" android:pathData="M136,60h12v24h24v-24h12v60h-12v-24h-24v24h-12z" />
</vector>
`;

/**
 * Le module de la montre ou de la télévision : un projet produit pour ses seules pages, rangé dans « montre/ »
 * ou « tele/ », avec le même identifiant d'application que le téléphone (Google Play les relie ainsi).
 */
function moduleAppareil(application: Application, options: OptionsAndroid, appareil: 'montre' | 'tele', identifiant: string): { fichiers: Map<string, string>; diagnostics: Diagnostic[] } {
  const paquet = `${identifiant}.${appareil}`;
  const produit = genererProjetAndroid(application, { ...options, identifiant: paquet, appareil });
  const fichiers = new Map<string, string>();
  const code = `${appareil}/src/main/java/${paquet.replace(/\./g, '/')}`;
  for (const [chemin, contenu] of produit.fichiers) {
    if (!chemin.startsWith('app/')) continue;
    fichiers.set(`${appareil}/${chemin.slice(4)}`, contenu);
  }
  const ecrire = (chemin: string, f: (t: string) => string) => fichiers.set(chemin, f(fichiers.get(chemin)!));
  ecrire(`${appareil}/build.gradle.kts`, (t) => {
    let r = t.replace(`applicationId = "${paquet}"`, `applicationId = "${identifiant}"`);
    if (appareil === 'montre') {
      r = r.replace(/minSdk = \d+/, 'minSdk = 30');
      r = r.replace('    debugImplementation(', `    // Compose for Wear OS : le cadre rond, l'heure, et le retour en glissant.\n    implementation("androidx.wear.compose:compose-material3:${VERSIONS_FORMES.montre}")\n    implementation("androidx.wear.compose:compose-navigation:${VERSIONS_FORMES.montre}")\n    debugImplementation(`);
    } else {
      r = r.replace('    debugImplementation(', `    // Compose for TV : la télécommande et les marges du téléviseur.\n    implementation("androidx.tv:tv-material:${VERSIONS_FORMES.tele}")\n    debugImplementation(`);
    }
    return r;
  });
  ecrire(`${appareil}/src/main/AndroidManifest.xml`, (t) => {
    if (appareil === 'montre') {
      return t
        .replace('<application', '<uses-feature android:name="android.hardware.type.watch" />\n\n    <application')
        .replace('        <activity', '        <meta-data android:name="com.google.android.wearable.standalone" android:value="true" />\n        <activity');
    }
    return t
      .replace('<application', '<uses-feature android:name="android.software.leanback" android:required="true" />\n    <uses-feature android:name="android.hardware.touchscreen" android:required="false" />\n\n    <application\n        android:banner="@drawable/banniere_tele"')
      .replace('<category android:name="android.intent.category.LAUNCHER" />', '<category android:name="android.intent.category.LAUNCHER" />\n                <category android:name="android.intent.category.LEANBACK_LAUNCHER" />');
  });
  if (appareil === 'montre') {
    ecrire(`${appareil}/src/main/res/values/themes.xml`, (t) => t.replace('android:Theme.Material.Light.NoActionBar', 'android:Theme.DeviceDefault.NoActionBar'));
    // L'écran d'une montre est toujours noir (le cadre Wear OS), même quand le système n'est pas « en mode sombre » :
    // le thème clair du téléphone y écrivait un texte presque noir, illisible (essai sur Wear OS 5).
    ecrire(`${code}/Theme.kt`, (t) => {
      const avant = 'fun sombre(): Boolean = when (mode) { "clair" -> false; "sombre" -> true; else -> systeme }', lu = 'val lu = isSystemInDarkTheme()';
      if (!t.includes(avant) || !t.includes(lu)) throw new Error('Theme.kt de la montre : la lecture du mode a changé');
      return t.replace(avant, "// L'écran de la montre est toujours noir : le texte et les couleurs sont ceux du mode sombre.\n    fun sombre(): Boolean = true").replace(lu, 'val lu = true');
    });
    ecrire(`${code}/MainActivity.kt`, (t) =>
      t
        .replace('import androidx.navigation.compose.NavHost\n', 'import androidx.wear.compose.navigation.SwipeDismissableNavHost\n')
        .replace('import androidx.navigation.compose.composable\n', 'import androidx.wear.compose.navigation.composable\n')
        .replace('import androidx.navigation.compose.rememberNavController\n', 'import androidx.wear.compose.navigation.rememberSwipeDismissableNavController\n')
        .replace('rememberNavController()', 'rememberSwipeDismissableNavController()')
        .replace(/\bNavHost\(nav, /, 'SwipeDismissableNavHost(nav, ')
        .replace(/^( *)setContent \{ (.*) \}$/m, (_, marge: string, page: string) => `${marge}setContent { CadreMontre { ${page} } }`),
    );
    // Les marges du cadre rond vont dans la colonne qui défile de chaque page (voir CadreMontre).
    for (const [chemin, texte] of fichiers) {
      if (chemin.startsWith(`${code}/`) && chemin.endsWith('.kt') && texte.includes(DEFILEMENT_PAGE)) {
        fichiers.set(chemin, texte.split(DEFILEMENT_PAGE).join('.verticalScroll(rememberScrollState()).padding(margesMontre()).padding(16.dp)'));
      }
    }
    fichiers.set(`${code}/CadreMontre.kt`, kotlin(paquet, CADRE_MONTRE_KT));
  } else {
    ecrire(`${code}/MainActivity.kt`, (t) => t.replace(/^( *)setContent \{ (.*) \}$/m, (_, marge: string, page: string) => `${marge}setContent { CadreTele { ${page} } }`));
    fichiers.set(`${code}/CadreTele.kt`, kotlin(paquet, CADRE_TELE_KT));
    fichiers.set(`${appareil}/src/main/res/drawable/banniere_tele.xml`, BANNIERE_TELE);
    if (!fichiers.has(`${appareil}/src/main/res/values/ic_launcher_background.xml`)) fichiers.set(`${appareil}/src/main/res/values/ic_launcher_background.xml`, couleurIcone(application.theme?.couleurs.find((c) => c.nom === 'marque')?.clair ?? '#1f5fbf'));
  }
  return { fichiers, diagnostics: produit.diagnostics };
}

/** L'identifiant de l'application : celui donné par --identifiant, sinon « local.humalis.<nom> ». */
export const identifiantDe = (nom: string, donne?: string): string => identifiantAndroid(donne ?? `local.humalis.${simplifier(nom) || 'application'}`);

/** Le type Kotlin d'un paramètre « nombre entier » (src/cibles/commun/entiers-natifs.ts). */
const TYPES_ENTIERS_KOTLIN = { entier: 'Long', entierOuRien: 'Long?', listeEntiers: 'List<Long>' } as const;

/**
 * Des lignes à faire avant la première page, dans MainActivity.kt, quoi que l'application pose autour d'elle (« ouverture »,
 * « vibration legere au toucher »). Chercher « setContent { ApplicationHumalis() } » en entier perdait ces lignes en silence.
 */
function avantLaPremierePage(activite: string, lignes: string[]): string {
  const lancement = '\n        setContent { ';
  if (!activite.includes(lancement)) throw new Error('MainActivity.kt a changé : « setContent » est introuvable, le démarrage ne peut pas y être écrit.');
  return activite.replace(lancement, () => `${lignes.map((l) => `\n        ${l}`).join('')}${lancement}`);
}

/** Une ligne de l'activité déjà ouverte qui reçoit une nouvelle intention, une fois celle-ci nettoyée. */
function enRoute(activite: string, ligne: string): string {
  const nettoyee = '        super.onNewIntent(intent)\n        IntentionRecue.nettoyer(intent)\n';
  if (!activite.includes(nettoyee)) throw new Error('MainActivity.kt a changé : ce qui arrive en route ne peut pas y être écrit.');
  return activite.replace(nettoyee, () => `${nettoyee}        ${ligne}\n`);
}

/**
 * Ce que l'activité reçoit vient souvent d'une autre application, qui peut y écrire n'importe quoi. La bibliothèque de navigation lit
 * l'intention toute seule : ses propres clés, ou une adresse « androidx.navigation », ouvriraient n'importe quelle page avec n'importe
 * quelles valeurs, sans passer par les liens que le programme déclare.
 */
const INTENTION_KT = String.raw`// Produit par Humalis : ce que le système ou une autre application demande, nettoyé avant d'être lu.
package PAQUET

import android.content.Intent
import android.os.Bundle

object IntentionRecue {
    private val ordres = listOf("deepLinkIds", "deepLinkArgs", "deepLinkExtras", "deepLinkIntent").map { "android-support-nav:controller:" + it }

    fun nettoyer(intent: Intent?) {
        if (intent == null) return
        try {
            // Un contenu illisible (une classe inconnue ici) fermerait l'application à la première lecture.
            intent.extras?.keySet()
            for (cle in ordres) intent.removeExtra(cle)
        } catch (e: RuntimeException) {
            intent.replaceExtras(null as Bundle?)
        }
        if (intent.data?.encodedAuthority?.equals("androidx.navigation", ignoreCase = true) == true) intent.data = null
    }
}
`;

/**
 * Ce que chaque processus de l'application prépare avant tout : son contexte, puis les objets qui tiennent un état d'écran. Né sur un
 * autre fil pendant que l'écran se compose, un état est refusé par Compose, et l'application se ferme : cela arrivait au tout premier
 * lancement, quand le téléphone est lent. Le système la réveille aussi sans l'ouvrir (un widget, une tâche de fond, une notification) :
 * c'est donc le processus qui prépare, pas seulement la première page.
 */
function etatsPrets(fichiers: Map<string, string>, dossier: string, paquet: string): void {
  const objets: string[] = [];
  for (const [nom, code] of fichiers) {
    if (!nom.startsWith(`${dossier}/`) || !nom.endsWith('.kt')) continue;
    for (const m of code.matchAll(/^(?:internal )?object (\w+)[^\n]*\{\n([\s\S]*?)^\}/gm)) if (/^ {4}[^\n]*(?:\bmutable\w*State\w*Of\b|\bEtatMemorise\()/m.test(m[2]!)) objets.push(m[1]!);
  }
  const preparer = objets.length > 0;
  const activite = `${dossier}/MainActivity.kt`, contexte = '        Appli.contexte = applicationContext\n', code = fichiers.get(activite);
  if (!code?.includes(contexte)) throw new Error('MainActivity.kt a changé : les états de l\'écran ne peuvent pas être créés au démarrage.');
  fichiers.set(`${dossier}/ProcessusHumalis.kt`, `// Produit par Humalis : le processus de l'application, quelle que soit la raison qui le réveille.
package ${paquet}

import android.app.Application

/** Un widget, une tâche de fond ou une notification réveille l'application sans ouvrir de page : tout est prêt pour eux aussi. */
class ProcessusHumalis : Application() {
    override fun onCreate() {
        super.onCreate()
        Appli.contexte = this
        HumalisLignes.installer(this)
${fichiers.has(`${dossier}/CaptureErreurs.kt`) ? '        CaptureErreurs.installer(this)\n' : ''}${preparer ? '        EtatsPrets.preparer()\n' : ''}    }
}
`);
  if (!preparer) return;
  // Pendant une restauration, Android ouvre l'activité sans ce processus : elle prépare aussi.
  fichiers.set(activite, code.replace(contexte, `${contexte}        EtatsPrets.preparer()\n`));
  fichiers.set(`${dossier}/EtatsPrets.kt`, `// Produit par Humalis : les états que l'écran lit, créés avant tout le reste.
package ${paquet}

/** Créé sur un autre fil pendant que l'écran se compose, un état ne peut pas être lu : l'application se fermerait. */
internal object EtatsPrets {
    private var objets: List<Any> = emptyList()

    fun preparer() {
        objets = listOf(${objets.sort().join(', ')})
    }
}
`);
}

export function genererProjetAndroid(recue: Application, options: OptionsAndroid): { fichiers: Map<string, string>; diagnostics: Diagnostic[] } {
  return avecTon(recue.site?.ton, recue, options, produireProjetAndroid);
}

function produireProjetAndroid(recue: Application, options: OptionsAndroid): { fichiers: Map<string, string>; diagnostics: Diagnostic[] } {
  const { application: sansOnglets, onglets: textesDesOnglets } = separerOngletsLus(recue);
  const complete = enBoitesDuSite(sansCalculsFragiles(sansOnglets), 'android');
  // Le téléphone n'a que ses pages ; celles de la montre et de la télévision vont dans leur module.
  const application = avecRefusDits(pourAppareil(complete, options.appareil));
  const diagnostics = verifier(application);
  // Les variables partagées dont l'état de requête est suivi : leur état est dans Partage (nomEtatRequete).
  etatsPartages.clear();
  for (const p of application.partages) if ([...application.ecrans, ...application.composants].some((e) => e.etatsRequetes?.includes(p.nom))) etatsPartages.add(p.nom);
  const refuser = (ligne: number, message: string) => {
    const texte = `${message.replace(/\.$/, '')} : ${PAS_ENCORE}.`;
    if (!diagnostics.some((d) => d.message === texte)) diagnostics.push({ gravite: 'erreur', ligne, message: texte });
  };
  const avertir = (ligne: number, message: string) => {
    if (!diagnostics.some((d) => d.message === message)) diagnostics.push({ gravite: 'avertissement', ligne, message });
  };

  const nom = nomApplication(options.nom);
  const identifiant = identifiantDe(options.nom, options.identifiant);
  const paquet = identifiant;
  const dossierCode = `app/src/main/java/${paquet.replace(/\./g, '/')}`;
  const fichiers = new Map<string, string>();
  const ecrireCode = (fichier: string, contenu: string) => fichiers.set(`${dossierCode}/${fichier}`, contenu);

  // Les vues et les styles écrits à la main en Kotlin : lus ici, recopiés dans le paquet de l'application.
  const natifs = new Map<string, VueNatifKt>();
  for (const c of application.composantsExternes) {
    const fichier = c.android !== undefined ? options.natifs?.get(c.nom) : undefined;
    if (!fichier) continue;
    const vue = lireVueNatifKt(c.nom, fichier.contenu);
    if (typeof vue === 'string') diagnostics.push({ gravite: 'erreur', ligne: c.ligne, message: `${c.android} : ${vue}` });
    else {
      natifs.set(c.nom, vue);
      ecrireCode(`natif/${fichier.nom}`, dansLePaquet(fichier.contenu, paquet));
    }
  }
  const stylesNatifs = new Map<string, string>();
  for (const f of application.fichiersStyle) {
    const contenu = options.fichiersStyle?.get(f.chemin);
    if (langueDuStyle(f.chemin) !== 'kotlin' || contenu === undefined) continue;
    const lus = stylesKotlinNommes(contenu);
    if (lus.size === 0) avertir(f.ligne, `« ${f.chemin} » ne déclare aucun style : écrivez « fun Modifier.carte(): Modifier = … » pour le style « carte ».`);
    for (const [cle, fonction] of lus) stylesNatifs.set(cle, fonction);
    ecrireCode(`natif/styles/${f.chemin.split('/').pop()!}`, dansLePaquet(contenu, paquet));
  }

  const routes = routesDe(application);
  const ressources = new Map<string, string>();
  const icones = new Set<string>();
  const partages = new Map(application.partages.map((p) => [p.nom, `Partage.${nomKotlin(p.nom)}`]));
  const fonctions = fonctionsConnues(application);
  // Le CSS commun (facultatif), puis les feuilles « sur application », puis celles « sur android ».
  // Un style natif (.kt, .swift, .xaml) n'est pas du CSS : il n'est pas traduit.
  const feuilles = application.fichiersStyle.filter((f) => langueDuStyle(f.chemin) === 'css').flatMap((f) => {
    const css = options.fichiersStyle?.get(f.chemin);
    const portee: PorteeCss = f.plateforme === 'android' ? 'android' : f.plateforme === 'application' ? 'application' : 'commun';
    return css === undefined ? [] : [{ css, portee }];
  });
  // « un son joue », « "fil" est remonte » : suivis seulement quand le programme le demande.
  const sonsSuivis = suitLesSons([application.ecrans, application.composants, application.disposition]);
  const policesLues = new Set((application.theme?.polices ?? []).flatMap((p) => (p.fichier && /\.(ttf|otf)$/i.test(p.fichier) && options.polices?.has(p.fichier) ? [p.fichier] : [])));
  const exact = cssDesPagesDessinees(application, options);
  if (exact) icones.add('oeil').add('oeil_barre');
  const css = new CssAndroid([...application.css.map((c) => ({ css: c, portee: 'commun' as PorteeCss })), ...feuilles], policesNommees(application.theme, policesLues));
  // Une application entièrement dessinée suit son CSS tel quel : le compte des déclarations traduites pour Material n'y dit rien.
  if (css.total > 0 && !application.ecrans.every((e) => e.dessin)) {
    avertir(application.fichiersStyle[0]?.ligne ?? 1, `CSS : ${css.traduites} déclarations sur ${css.total} traduites en Compose (${Math.round((css.traduites * 100) / css.total)} %). Le reste est listé, avec sa raison, dans CSS-SUR-ANDROID.md.`);
    fichiers.set('CSS-SUR-ANDROID.md', css.rapport());
  }
  const app: ContexteAndroid = {
    ...(relitLaPage(application) ? { seRelit: true } : {}),
    entrees: entreesDuMenu(application),
    css,
    filsSuivis: suitLesFils([application.ecrans, application.composants, application.disposition]),
    couleursActions: couleursDesActions(application.theme),
    paquet,
    pages: new Map(application.ecrans.map((e) => [e.nom, { parametres: e.parametresAdresse ?? [], filtres: e.filtres ?? [] }])),
    route: (page, parametres, filtres) => routeKotlin(routes.get(page)!, parametres, filtres),
    partages,
    partagesHorsLigne: new Set(application.partages.filter((p) => p.horsLigne).map((p) => p.nom)),
    partagesSecrets: new Set(application.partages.filter((p) => p.secret).map((p) => p.nom)),
    fonctions,
    composants: new Map(application.composants.map((c) => [c.nom, c.parametres])),
    composantsExternes: new Set(application.composantsExternes.map((c) => c.nom)),
    ...(natifs.size ? { natifs } : {}),
    ...(stylesNatifs.size ? { stylesNatifs } : {}),
    ...(options.mesurer ? { mesurer: true } : {}),
    erreur: (ligne, message) => {
      if (!diagnostics.some((d) => d.message === message)) diagnostics.push({ gravite: 'erreur', ligne, message });
    },
    cle: `humalis.${simplifier(options.nom) || 'application'}`,
    ressource(chemin) {
      const fichier = chemin.replace(/[^A-Za-z0-9._-]/g, '_');
      ressources.set(chemin, fichier);
      return fichier;
    },
    icones,
    ...(exact ? { dessin: { css: exact, icones: new Set((application.iconesDessinees ?? []).map((i) => i.nom)), demandes: [] } } : {}),
    refuser,
    avertir,
    ...(application.langues && application.langues.length > 1 ? { langues: application.langues.map((l) => l.code) } : {}),
    ...(application.theme && application.theme.largeur !== 'pleine' ? { largeur: { etroite: 576, normale: 768, large: 1152 }[application.theme.largeur] } : {}),
  };

  const simple = (e: Ecran) => !e.parametresAdresse?.length && e.parent === undefined;
  const entree = application.ecrans.find((e) => e.nom === 'accueil' && simple(e)) ?? application.ecrans.find((e) => simple(e) && e.nom !== 'introuvable') ?? application.ecrans.find(simple) ?? application.ecrans[0];
  if (!simple(entree)) refuser(entree.ligne, `la page d'entrée « ${entree.nom} » attend un paramètre`);

  // Les pages, les composants, l'en-tête et le pied.
  for (const ecran of application.ecrans) ecrireCode(`Page${nomApplication(simplifier(ecran.nom) || 'page')}.kt`, new GenerateurPage(ecran, app, undefined, `Page${nomApplication(simplifier(ecran.nom) || 'page')}`).generer());
  for (const c of application.composants) ecrireCode(`${nomComposant(c.nom)}.kt`, new GenerateurPage(c, app, c.parametres, nomComposant(c.nom)).generer());
  if (app.dessin) {
    // Une application dessinée dessine aussi ses widgets : le même CSS, à la taille que l'écran d'accueil leur donne.
    const widgets = application.formes?.widgets ?? [];
    widgets.forEach((w, i) => ecrireCode(`VueWidget${i + 1}.kt`, new GenerateurPage({ ...w.ecran, dessin: TAILLES_WIDGET_ANDROID[w.taille ?? 'petite']! }, app, undefined, `VueWidget${i + 1}`).generer()));
    if (widgets.length) {
      ecrireCode('ImagesDeWidgets.kt', kotlin(paquet, IMAGES_DE_WIDGETS_KT));
      fichiers.set('app/src/main/res/layout/widget_dessine.xml', WIDGET_DESSINE_XML);
    }
    // Un composant qui garde des données, dessiné à l'endroit de chaque appel ; il peut lui-même en appeler d'autres.
    const { demandes } = app.dessin;
    for (let i = 0; i < demandes.length; i++) {
      const { composant, vue, exact: place, fonction, page, recues } = demandes[i]!;
      ecrireCode(`${fonction}.kt`, new GenerateurPage({ ...composant, vue }, app, composant.parametres, fonction, { exact: place, page, recues }).generer());
    }
    partagerLesDessins(fichiers, new Map(demandes.map((d) => [d.fonction, `${dossierCode}/${d.fonction}.kt`])));
    ecrireCode('PlacerDessin.kt', kotlin(paquet, PLACER_DESSIN_KT + BORDS_DE_PAGE_KT + sensDuDefilementKt(app.dessin.css.passages.size > 0)));
    ecrireCode('PeindreDessin.kt', kotlin(paquet, PEINDRE_DESSIN_KT) + tableDesIconesKt(application.iconesDessinees ?? [], app.dessin.css.iconesDeMasque));
    ecrireCode('Dessin.kt', kotlin(paquet, dessinKt(app.dessin.css) + (widgets.length ? WIDGET_DESSINE_KT : '')));
    ecrireCode('BarreDEtat.kt', kotlin(paquet, BARRE_ETAT_KT));
    ecrireCode('Impression.kt', `package ${paquet}\n${IMPRESSION_KT}`);
    ecrireCode('StylesDessines.kt', stylesDessinesKotlin(paquet, application, app.dessin.css, policesNommees(application.theme, policesLues)));
    if (app.dessin.css.nonRepris.size > 0) {
      fichiers.set('DESSIN-SUR-ANDROID.md', rapportDuDessin(app.dessin.css.nonRepris, 'Android'));
      avertir(application.fichiersStyle[0]?.ligne ?? 1, `Pages dessinées : ${app.dessin.css.nonRepris.size} règles ou valeurs CSS ne sont pas reprises. La liste, avec la raison de chacune, est dans DESSIN-SUR-ANDROID.md.`);
    }
    if (app.dessin.css.aDuFlou) {
      avertir(application.fichiersStyle[0]?.ligne ?? 1, 'Pages dessinées sur Android : sous Android 12 (API 31), le système ne calcule pas un rayon de flou en direct ; « backdrop-filter » se replie sur un fond presque opaque lisible et « filter: blur() » reste net.');
    }
  }
  const disposition: { entete?: string; sansEntete: string[]; pied?: string; sansPied: string[] } = { sansEntete: [], sansPied: [] };
  for (const [genre, composant, d] of [['entete', 'EnteteSite', application.disposition?.entete], ['pied', 'PiedSite', application.disposition?.pied]] as const) {
    if (!d) continue;
    const racine = { type: 'bloc' as const, genre: 'bloc' as const, options: d.options, classes: d.classes, corps: d.ecran.vue, ligne: d.ecran.ligne };
    ecrireCode(`${composant}.kt`, new GenerateurPage({ ...d.ecran, nom: composant, vue: [racine] }, app, [], composant).generer());
    const sans = application.ecrans.filter((e) => (genre === 'entete' ? e.sansEntete : e.sansPied)).map((e) => routes.get(e.nom)!.motif);
    if (genre === 'entete') Object.assign(disposition, { entete: composant, sansEntete: sans });
    else Object.assign(disposition, { pied: composant, sansPied: sans });
  }

  // « ouverture pendant … : » : ses éléments sont un composant, joué par-dessus la première page.
  const ouverte = application.ouverture ? styleOuverture(feuilles.map((f) => f.css)) : undefined;
  const fondOuverture = ouverte && !ouverte.cachee ? { clair: ouverte.clair ?? application.theme?.page?.clair, sombre: ouverte.sombre ?? ouverte.clair ?? application.theme?.page?.sombre } : undefined;
  let ouverture: string | undefined;
  if (application.ouverture && fondOuverture) {
    const o = application.ouverture;
    const code = new GenerateurPage({ ...o.ecran, nom: 'OuvertureApp' }, app, [], 'OuvertureApp').generer();
    ecrireCode('OuvertureApp.kt', code);
    ecrireCode('Ouverture.kt', kotlin(paquet, OUVERTURE_KT));
    const images = [...new Set([...code.matchAll(/\bImageHumalis\(("(?:[^"\\]|\\.)*")/g)].map((m) => m[1]!))];
    ouverture = `OuvertureHumalis(${o.duree}L, ${fondOuverture.clair ? 'androidx.compose.ui.res.colorResource(R.color.fond_ouverture)' : 'null'}, listOf(${images.join(', ')}), { OuvertureApp(rememberNavController()) })`;
  }

  // Les onglets en bas de l'écran.
  // « sur ios » : un onglet propre à d'autres plateformes reste hors de la barre Android.
  const onglets = (application.ongletsApplication ?? []).filter((o) => !o.plateformes || o.plateformes.some((p) => p === 'android' || p === 'application')).flatMap((o) => {
    const r = routes.get(o.page);
    if (!r || r.parametres.length > 0) {
      refuser(o.ligne, `l'onglet « ${o.titre} » vise la page « ${o.page} », qui n'existe pas ou attend un paramètre`);
      return [];
    }
    // Une icône du projet a son propre dessin.
    if (o.icone && !(app.dessin && application.iconesDessinees?.some((x) => x.nom === o.icone))) icones.add(o.icone);
    return [{ titre: o.titre, route: r.motif, ...(o.icone ? { icone: o.icone } : {}) }];
  });

  if (textesDesOnglets && onglets.length) {
    const deCetAppareil = application.ongletsApplication!.flatMap((o, i) => (!o.plateformes || o.plateformes.some((p) => p === 'android' || p === 'application') ? [i] : []));
    ecrireCode('OngletsLus.kt', new GenerateurPage(textesDesOnglets, app, [], 'OngletsLus').genererOnglets(deCetAppareil));
  }
  if (onglets.length && app.dessin) ecrireCode('BarreOnglets.kt', kotlin(paquet, BARRE_ONGLETS_KT));

  // Les fonctions écrites en haut du fichier.
  const avecTaches = utiliseTaches(application);
  if (application.fonctions.length > 0) {
    const e = new EcrivainKotlin();
    e.ligne('// Produit par Humalis : les fonctions écrites en haut du fichier.');
    e.ligne(`package ${paquet}`);
    e.ligne();
    // Une fonction qui attend (« attendre 2 secondes ») : une coroutine.
    if (application.fonctions.some((f) => f.attend)) {
      e.ligne('import kotlinx.coroutines.delay');
      e.ligne();
    }
    for (const f of application.fonctions) {
      const enPlace = listesChangeesSurPlace(f.parametres.map((p) => p.nom), f.corps);
      const changes = nomsChanges(f.corps);
      // « (nombre entier) » : un Long (Long?, List<Long>) dans la signature, converti par celui qui appelle ; un
      // paramètre que la fonction change reste souple.
      const natifs = signatureNative(f);
      const typeParametre = (nom: string) => { const genre = natifs.get(nom); return genre ? TYPES_ENTIERS_KOTLIN[genre] : 'Any?'; };
      const portee: Portee = { variables: new Map([...partages, ...f.parametres.map((p) => [p.nom, nomKotlin(p.nom)] as [string, string])]), champs: new Map(), fonctions, etatsRequetes: new Set(), enPlace, entiers: entiersDuCorps(natifs) };
      const valeurs = new Valeurs(portee, (quoi) => refuser(f.ligne, `${quoi} ne se traduit pas en Kotlin`));
      // Une fonction qui attend : « suspend », et la tâche en cours en dernier paramètre.
      valeurs.tache = f.attend ? 'tacheHumalis' : undefined;
      const actions = new EcrivainActions({
        valeurs,
        visibilite: () => '',
        texteChange: () => '',
        route: () => undefined,
        allerAncre: () => undefined,
        clesChamps: new Map(),
        refuser: (m) => refuser(f.ligne, `${m} dans une fonction`),
        retourEntier: retourEntier(f),
      });
      const corps = new EcrivainKotlin();
      corps.indenter(() => actions.ecrire(corps, f.corps, { fonction: true }));
      const texte = corps.texte();
      // Un mot écrit dans un texte (« rendre "Serveur" ») n'est pas un appel.
      if (/\b(?:(?:Serveur|Session|portee|vieHumalis|nav)\.[a-z]|confirmer\(|allerVers\(nav\b)/.test(texte.replace(/"(?:[^"\\$]|\\.)*"/g, '""'))) refuser(f.ligne, `la fonction « ${f.nom} » appelle le serveur ou change de page ; une fonction calcule seulement une valeur`);
      if (f.suite) {
        // Une suite paresseuse : « sequence { yield(…) } », calculée à la demande.
        e.ligne(`fun ${nomKotlin(f.nom)}(${f.parametres.map((p) => `${nomKotlin(p.nom)}: ${typeParametre(p.nom)}`).join(', ')}): Sequence<Any?> = sequence {`);
        for (const p of f.parametres) if (p.type.genre === 'nombre' && p.type.bornes) e.ligne(`    bornesHumalis(${nomKotlin(p.nom)}, ${p.type.bornes.min}.0, ${p.type.bornes.max}.0, ${chaineKotlin(`la fonction « ${f.nom} » attend pour « ${p.nom} »`)})`);
        for (const p of f.parametres) if (changes.has(p.nom)) e.ligne(`    var ${nomKotlin(p.nom)} = ${enPlace.has(p.nom) ? `copieListe(${nomKotlin(p.nom)})` : nomKotlin(p.nom)}`);
        e.ligne(texte.trimEnd());
        e.ligne('}');
        e.ligne();
        continue;
      }
      const rendLong = rendEntierNatif(f);
      e.ligne(`${f.attend ? 'suspend ' : ''}fun ${nomKotlin(f.nom)}(${[...f.parametres.map((p) => `${nomKotlin(p.nom)}: ${typeParametre(p.nom)}`), ...(avecTaches ? ['tacheHumalis: TacheHumalis? = null'] : f.attend ? ['tacheHumalis: Any? = null'] : [])].join(', ')}): ${rendLong ? 'Long' : 'Any?'} {`);
      for (const p of f.parametres) if (p.type.genre === 'nombre' && p.type.bornes) e.ligne(`    bornesHumalis(${nomKotlin(p.nom)}, ${p.type.bornes.min}.0, ${p.type.bornes.max}.0, ${chaineKotlin(`la fonction « ${f.nom} » attend pour « ${p.nom} »`)})`);
      const nuanceur = f.calculNatif?.android?.contenu;
      if (nuanceur !== undefined) {
        const parametres = parametresNoyau(f);
        const listes = parametres.flatMap((p) => p.tampon ? [p.tampon] : []);
        for (const p of parametres) if (p.tampon) e.ligne(`    val ${p.tampon} = CarteGraphiqueHumalis.simple(${nomKotlin(p.nom)})`);
        const rendListe = f.retour.genre === 'liste';
        const tours = rendListe ? `${listes[0]}.size` : '1';
        e.ligne(`    val humalisTours = ${tours}`);
        if (rendListe) e.ligne('    if (humalisTours == 0) return emptyList<Any?>()');
        e.ligne('    val humalisSortie = FloatArray(humalisTours)');
        const p = parametres.map((p) => p.tampon ? `${p.tampon}.size.toFloat()` : `nombre(${nomKotlin(p.nom)}).toFloat()`);
        e.ligne(`    if (CarteGraphiqueHumalis.essayerNoyau(${chaineKotlin(nuanceur)}, floatArrayOf(${['humalisTours.toFloat()', ...p].join(', ')}), arrayOf(${[...listes, 'humalisSortie'].join(', ')}), humalisTours)) {`);
        if (f.retour.genre === 'liste' && f.retour.de.genre === 'nombre' && f.retour.de.entier) {
          e.ligne('        if (humalisSortie.all { it.isFinite() && it % 1f == 0f }) return CarteGraphiqueHumalis.doubles(humalisSortie)');
        } else if (rendListe) e.ligne('        return CarteGraphiqueHumalis.doubles(humalisSortie)');
        else if (f.retour.genre === 'nombre' && f.retour.entier) e.ligne('        if (humalisSortie[0].isFinite() && humalisSortie[0] % 1f == 0f) return humalisSortie[0].toDouble()');
        else e.ligne('        return humalisSortie[0].toDouble()');
        e.ligne('    }');
      }
      // Un paramètre que la fonction change devient une variable locale ; une liste changée sur place, une copie à elle.
      for (const p of f.parametres) if (changes.has(p.nom)) e.ligne(`    var ${nomKotlin(p.nom)} = ${enPlace.has(p.nom) ? `copieListe(${nomKotlin(p.nom)})` : nomKotlin(p.nom)}`);
      e.ligne(texte.trimEnd());
      // Une fonction qui rend un Long et dont un chemin finit sans « rendre » : l'erreur le dit (jamais « null »).
      if (rendLong) {
        if (!finitToujours(f.corps)) e.ligne(`    throw IllegalStateException(${chaineKotlin(`la fonction « ${f.nom} » doit rendre un nombre entier ; elle a fini sans rien rendre.`)})`);
      } else if (f.corps.at(-1)?.type !== 'rendre') e.ligne('    return null');
      e.ligne('}');
      e.ligne();
    }
    ecrireCode('Fonctions.kt', e.texte().replace(/\n+$/, '\n'));
  }

  // Les variables partagées entre les pages.
  if (application.partages.length > 0) {
    const portee: Portee = { variables: new Map(), champs: new Map(), fonctions, etatsRequetes: new Set() };
    const valeurs = new Valeurs(portee, (quoi) => refuser(1, `${quoi} ne se traduit pas en Kotlin`));
    const e = new EcrivainKotlin();
    e.ligne('// Produit par Humalis : les variables partagées entre les pages.');
    e.ligne(`package ${paquet}`);
    e.ligne();
    e.ligne('import androidx.compose.runtime.getValue');
    e.ligne('import androidx.compose.runtime.mutableStateOf');
    e.ligne('import androidx.compose.runtime.setValue');
    e.ligne();
    e.bloc('object Partage {', () => {
      for (const p of application.partages) {
        const depart = valeurs.x(p.initiale);
        if (p.locale) {
          // Une donnée locale : une liste comme une autre pour les pages, une base sur l'appareil (DonneesLocales.kt).
          e.ligne(`val ${nomLocale(p.nom)} = DonneeLocale(${reglagesLocaleKotlin(application, p.nom, p.locale)}, ${depart})`);
          e.ligne(`var ${nomKotlin(p.nom)} by ${nomLocale(p.nom)}`);
        } else if (p.memorisee || p.secret || p.horsLigne) e.ligne(`var ${nomKotlin(p.nom)} by EtatMemorise(${chaineKotlin(`${app.cle}.${p.nom}`)}, ${depart}${p.secret ? ', secret = true' : ''})`);
        else e.ligne(`var ${nomKotlin(p.nom)} by mutableStateOf<Any?>(${depart})`);
      }
      // L'état des requêtes d'une variable partagée, et sa relecture (« recharger ») : les mêmes pour tous les composants.
      for (const nom of etatsPartages) e.ligne(`var ${nomEtatRequete(nom)} by mutableStateOf(EtatRequete())`.replace('var Partage.', 'var '));
      if (etatsPartages.size) e.ligne('val relances = HashMap<String, suspend () -> Unit>()');
      // La session est finie : ce qui a été lu sur le serveur reprend sa valeur de départ (rien ne reste à l'écran de connexion).
      const privees = application.partages.filter((p) => partagesDuServeur(application).has(p.nom));
      if (privees.length) {
        e.ligne('init { Session.quandSessionFermee += { oublierDonneesDuServeur() } }');
        e.bloc('fun oublierDonneesDuServeur() {', () => { for (const p of privees) e.ligne(`${nomKotlin(p.nom)} = ${valeurs.x(p.initiale)}`); });
      }
      // Quelqu'un est parti : ce qu'il avait rempli lui-même aussi, et l'état de ses demandes.
      const personnelles = aUneConnexion(application) ? application.partages.filter((p) => partagesDeLaPersonne(application).has(p.nom)) : [];
      if (personnelles.length || (privees.length && etatsPartages.size)) {
        e.ligne('init { Session.quandPersonnePartie += { oublierLaPersonne() } }');
        e.bloc('fun oublierLaPersonne() {', () => {
          for (const p of personnelles) e.ligne(`${nomKotlin(p.nom)} = ${valeurs.x(p.initiale)}`);
          for (const nom of etatsPartages) e.ligne(`${nomEtatRequete(nom)} = EtatRequete()`.replace('Partage.', ''));
        });
      }
    });
    ecrireCode('Partage.kt', e.texte());
  }

  const serveur = adresseServeur(options.serveur ?? application.sources.find((s) => s.session)?.adresse ?? 'http://localhost:3000');
  const e = new EcrivainKotlin();
  e.ligne("// Produit par Humalis : l'adresse du serveur, choisie à la compilation (--serveur).");
  e.ligne(`package ${paquet}`);
  e.ligne();
  const session = sourceDeSession(application);
  e.bloc('object Configuration {', () => {
    e.ligne(`const val SERVEUR = ${chaineKotlin(serveur)}`);
    // Une API existante (« session astratra » sur une source) : où elle écrit ses messages d'erreur. Rien pour un serveur Humalis.
    e.ligne(`val ERREUR_DE_L_API: String? = ${session ? chaineKotlin(session.erreurDans ?? 'message') : 'null'}`);
    // L'adresse du site en ligne (bloc « site : ») : un lien vers « /images/logo.svg » y mène.
    e.ligne(`const val ADRESSE_DU_SITE = ${chaineKotlin((application.site?.adresse ?? '').replace(/\/+$/, ''))}`);
    // La langue de l'application, envoyée au serveur (Accept-Language) : ses messages arrivent dans la langue affichée.
    e.ligne(application.langues && application.langues.length > 1 ? 'val LANGUE_ENVOYEE: String get() = Langues.code' : `const val LANGUE_ENVOYEE = ${chaineKotlin(application.langues?.[0]?.code ?? 'fr')}`);
  });
  ecrireCode('Configuration.kt', e.texte());
  if (application.sources.length > 0) ecrireCode('Sources.kt', sourcesKotlin(paquet, application, serveur));
  if (/^http:\/\//.test(serveur) && !/^http:\/\/(10\.0\.2\.2|localhost|127\.0\.0\.1)([:/]|$)/.test(serveur)) {
    avertir(1, `l'application Android ne peut pas appeler « ${serveur} » : le système bloque http://. Utilisez https://.`);
  }

  // « menu de l'application » : le menu « ⋮ » en haut de l'application, et les raccourcis d'un clavier branché.
  const commandes = application.ecrans.flatMap((x) => x.gestionnaires.filter((g) => g.declencheur === 'commandeMenu'));
  const menus: { menu: string; commandes: { titre: string; fonction: string; raccourci?: string }[] }[] = [];
  if (commandes.length > 0) {
    const portee: Portee = { variables: new Map(partages), champs: new Map(), fonctions, etatsRequetes: new Set(), horsLigne: new Set(application.partages.filter((p) => p.horsLigne).map((p) => p.nom)) };
    let ligne = commandes[0].ligne;
    const precision = ' : une commande de menu ne voit que les variables partagées';
    const valeurs = new Valeurs(portee, (quoi) => refuser(ligne, `${quoi}${precision}`));
    // Une commande peut ouvrir une page (sans paramètre : aucune page n'est ouverte pour les donner).
    const route = (page: string) => {
      const r = routes.get(page);
      return r ? routeKotlin(r, r.parametres.map(() => '""'), []) : undefined;
    };
    const actions = new EcrivainActions({ valeurs, visibilite: () => '', texteChange: () => '', route, allerAncre: () => undefined, clesChamps: new Map(), refuser: (m) => refuser(ligne, `${m}${precision}`) });
    const e = new EcrivainKotlin();
    e.ligne("// Produit par Humalis : les commandes des menus de l'application.");
    e.ligne(`package ${paquet}`);
    e.ligne();
    e.ligne('import android.net.Uri');
    e.ligne('import androidx.navigation.NavHostController');
    e.ligne();
    let n = 0;
    for (const g of commandes) {
      ligne = g.ligne;
      const corps = new EcrivainKotlin();
      corps.indenter(() => actions.ecrire(corps, g.actions));
      // Le registre des demandes, propre à cette commande (« la dernière requête gagne »).
      const texte = (/\bjetons\./.test(corps.texte()) ? '    val jetons = JetonsRequetes()\n' : '') + corps.texte();
      if (/\b(portee|vieHumalis|relances|confirmer)\b/.test(texte)) refuser(g.ligne, 'une commande de menu ne peut pas lancer de minuterie ni de lecture « en direct », ni poser une question');
      const fonction = `commandeMenu${++n}`;
      e.ligne('@Suppress("UNUSED_PARAMETER")');
      e.ligne(`suspend fun ${fonction}(nav: NavHostController) {`);
      for (const l of texte.trimEnd().split('\n')) if (l.trim()) e.ligne(l.replace(/^ {4}/, '    '));
      e.ligne('}');
      e.ligne();
      let menu = menus.find((m) => m.menu === g.menu);
      if (!menu) menus.push((menu = { menu: g.menu ?? '', commandes: [] }));
      menu.commandes.push({ titre: g.titreCommande ?? '', fonction, ...(g.touches ? { raccourci: g.touches } : {}) });
    }
    e.bloc('fun menusDe(nav: NavHostController): List<MenuHumalis> = listOf(', () => {
      for (const m of menus) {
        e.ligne(`MenuHumalis(${chaineKotlin(m.menu)}, listOf(${m.commandes.map((c) => `CommandeHumalis(${chaineKotlin(c.titre)}, ${c.raccourci ? chaineKotlin(c.raccourci) : 'null'}) { ${c.fonction}(nav) }`).join(', ')})),`);
      }
    }, ')');
    ecrireCode('Commandes.kt', e.texte().replace(/\n+$/, '\n'));
    ecrireCode('Menus.kt', kotlin(paquet, MENUS_KT));
  }

  const avecApple = application.liensProfonds !== undefined && /\bseConnecterAvecApple\(/.test([...fichiers.values()].join('\n'));
  if (application.misesAJourMagasin) ecrireCode('MisesAJour.kt', misesAJourKt(paquet));
  if (application.vibrationAuToucher) ecrireCode('Vibration.kt', vibrationKt(paquet));
  ecrireCode('MainActivity.kt', applicationKotlin(paquet, application, routes, entree, disposition, onglets, avecApple, menus.length > 0, app.dessin !== undefined, ouverture, textesDesOnglets !== undefined));
  // Les lignes Humalis : la table est remplie quand le projet est écrit (cibles/lignes-humalis.ts).
  ecrireCode('HumalisLignes.kt', tableKotlin(paquet, [], []));
  const cheminActiviteLignes = `${dossierCode}/MainActivity.kt`;
  fichiers.set(cheminActiviteLignes, avantLaPremierePage(fichiers.get(cheminActiviteLignes)!, ['HumalisLignes.installer(applicationContext)']));
  if (application.formes?.erreurArrive) {
    ecrireCode('CaptureErreurs.kt', kotlin(paquet, captureErreursKotlin(captureClient(application.formes))));
    // La page en cours, pour « erreur.page ».
    for (const [chemin, code] of fichiers) {
      if (code.includes('val nav = rememberNavController()')) fichiers.set(chemin, code.replace(/^(\s*)val nav = rememberNavController\(\)$/m, (ligne, marge: string) => `${ligne}\n${marge}androidx.compose.runtime.DisposableEffect(nav) {\n${marge}    val suivi = androidx.navigation.NavController.OnDestinationChangedListener { _, destination, _ -> CaptureErreurs.page = destination.route ?: "" }\n${marge}    nav.addOnDestinationChangedListener(suivi)\n${marge}    onDispose { nav.removeOnDestinationChangedListener(suivi) }\n${marge}}`));
    }
    const cheminActivite = `${dossierCode}/MainActivity.kt`;
    fichiers.set(cheminActivite, avantLaPremierePage(fichiers.get(cheminActivite)!, ['CaptureErreurs.installer(applicationContext)']));
  }
  // Les polices livrées avec le projet (.ttf, .otf) : des ressources de l'application.
  const policesCopiees = new Set<string>();
  for (const p of application.theme?.polices ?? []) {
    if (!p.fichier || !/\.(ttf|otf)$/i.test(p.fichier) || !options.polices?.has(p.fichier)) continue;
    fichiers.set(`app/src/main/res/font/${nomRessource(p.fichier)}.${p.fichier.split('.').pop()!.toLowerCase()}`, contenuBinaire(options.polices.get(p.fichier)!));
    policesCopiees.add(p.fichier);
  }
  ecrireCode('Theme.kt', themeKotlin(paquet, application.theme, policesCopiees, app.dessin !== undefined && (application.formes?.widgets.length ?? 0) > 0));
  ecrireCode('Valeurs.kt', kotlin(paquet, VALEURS_KT));
  if (utilisePersistance(application)) ecrireCode('Parties.kt', kotlin(paquet, PERSISTANCE_KT));
  if (utiliseXml(application)) ecrireCode('XmlHumalis.kt', kotlin(paquet, XML_KT));
  // Les tableaux de données des pages : l'exécuteur de repli en Kotlin, et les fichiers lus, joints dans assets/
  // sous le nom que cheminTableauHumalis cherche.
  if ([...fichiers.values()].some((c) => /\bDonneesTableauHumalis\b|\bTableauDonnees(Humalis|Dessine)\(/.test(c))) {
    if ([...fichiers.values()].some((c) => /\bTableauDonneesDessine\(/.test(c))) ecrireCode('TableauDessine.kt', `package ${paquet}\n${TABLEAU_DESSINE_KT}`);
    ecrireCode('Tableaux.kt', `package ${paquet}\n${TABLEAUX_KT}`);
    ecrireCode('TableauxPages.kt', `package ${paquet}\n${TABLEAUX_PAGE_KT}`);
    for (const [chemin, contenu] of options.donneesTableaux ?? []) fichiers.set(`app/src/main/assets/${chemin.replace(/^\.\//, '').replace(/[^A-Za-z0-9._-]/g, '_')}`, contenuBinaire(contenu.toString('base64')));
  }
  // Les tâches et les canaux : seulement quand le programme en lance.
  if (utiliseTaches(application)) ecrireCode('Taches.kt', kotlin(paquet, TACHES_KT));
  ecrireCode('Formats.kt', kotlin(paquet, FORMATS_KT));
  const svgsLocaux = [];
  const clesSvgVues = new Set<string>();
  for (const [chemin, info] of options.medias ?? []) {
    if (!/\.svg$/i.test(chemin) || info.contenu === undefined) continue;
    const texteSvg = Buffer.from(info.contenu, 'base64').toString('utf8');
    const copie = nomDeLaCopie(chemin);
    const cle = info.dossier ? cheminPropre(chemin) : (ressources.get(copie) ?? ressources.get(chemin) ?? copie.replace(/[^A-Za-z0-9._-]/g, '_'));
    if (clesSvgVues.has(cle)) continue;
    const lu = lireSvgComplet(cle, texteSvg);
    if (lu) {
      clesSvgVues.add(cle);
      svgsLocaux.push(lu);
    }
  }
  ecrireCode('Interface.kt', kotlin(paquet, INTERFACE_KT) + dessinsSvgProjetKt(svgsLocaux));
  ecrireCode('Memoire.kt', kotlin(paquet, MEMOIRE_KT));
  const avecRendSource = emploieRendSource(application);
  const avecLectures = !!application.pagesGardees;
  const codeServeur = avecLectures ? serveurAvecLectures(serveurKotlin(avecRendSource)) : serveurKotlin(avecRendSource);
  const phrases = phrasesHorsLigne(application), envois = application.envoisGardes !== undefined, avecFile = envois ? serveurKotlinAvecEnvois(codeServeur) : codeServeur;
  // « pages gardees » : l'état du serveur, un seul pour toute l'application.
  ecrireCode('Serveur.kt', kotlin(paquet, avecPageDePortail(avecLectures ? serveurKotlinAvecEtat(avecFile, phrases) : avecFile, 'kotlin')));
  if (avecLectures) {
    ecrireCode('LecturesGardees.kt', kotlin(paquet, lecturesFraichesKotlin(lecturesKotlinAvecEtat(envois ? lecturesKotlinAvecEnvois(LECTURES_GARDEES_KT) : LECTURES_GARDEES_KT, envois, phrases), application)));
    ecrireCode('EtatServeur.kt', kotlin(paquet, etatServeurKotlin(envois, phrases)));
  }
  if (envois) {
    const file = envoisSourcesKotlin(application, nomKotlin);
    ecrireCode('EnvoisSources.kt', kotlin(paquet, avecLectures ? envoisKotlinAvecEtat(file) : file));
  }
  if (emploieSonValeur(application)) ecrireCode('LecteurMedia.kt', kotlin(paquet, avecSonsSuivisKotlin(lecteurMediaSourceKotlin(avecRendSource), sonsSuivis)));
  // Les expériences : le seau recopié, la clé dans les préférences, les mesures par le client réseau (experiences-natif.ts).
  if (application.experiences?.length) ecrireCode('Experiences.kt', experiencesKotlin(application, paquet));
  // Les limites des données, vérifiées avant l'envoi comme sur le serveur.
  ecrireCode('Limites.kt', kotlin(paquet, limitesKotlin(limitesDesRoutes(application.serveurs, camelJson))));
  ecrireCode('Icones.kt', iconesKotlin(paquet, icones));
  // Les données locales, le code à six chiffres et les clés d'accès : écrits avant de lire ce qu'il faut (le QR, par exemple).
  const donneesComptes = ecrireDonneesComptes({ application, paquet, ecrireCode, code: [...fichiers.values()].join('\n') });
  // Ce que les pages emploient, lu avant d'ajouter la bibliothèque qui le définit.
  const codePages = [...fichiers.values()].join('\n');
  if (/TexteMisEnForme(Humalis|Dessine)\(/.test(codePages)) ecrireCode('MiseEnForme.kt', kotlin(paquet, MISE_EN_FORME_ANDROID));
  if (/TexteMisEnFormeDessine\(/.test(codePages)) ecrireCode('CodeDessine.kt', kotlin(paquet, CODE_DESSINE_ANDROID));
  if (/ZoneDefilanteHumalis\(/.test(codePages) || app.dessin) ecrireCode('Fil.kt', kotlin(paquet, FIL_KT));
  ecrireCode('PagesGardees.kt', kotlin(paquet, PAGES_GARDEES_KT));
  if (/BlocReglableHumalis\(/.test(codePages)) ecrireCode('LargeurReglable.kt', kotlin(paquet, LARGEUR_KT));
  if (/\.(gesteHumalis|zoomHumalis)\(/.test(codePages)) ecrireCode('Gestes.kt', kotlin(paquet, GESTES_KT));
  const avecParlerAgent = /\bparlerAgent(?:OuEchouer)?\(/.test(codePages);
  if (avecParlerAgent) {
    // Les routes d'agents que les pages appellent : leurs demandes encore en attente reviennent à l'ouverture.
    const routesAgents = new Map<string, string>();
    JSON.stringify([complete.ecrans, complete.composants], (_cle, v: unknown) => { const a = v as { type?: string; route?: string; agent?: string }; if (a && typeof a === 'object' && a.type === 'parlerAgent' && a.route && a.agent) routesAgents.set(a.route, a.agent); return v; });
    ecrireCode('Agents.kt', kotlin(paquet, AGENTS_KT).replace('ROUTES_AGENTS', () => `listOf(${[...routesAgents].map(([route, agent]) => `${chaineKotlin(route)} to ${chaineKotlin(agent)}`).join(', ')})`));
    const cheminServeur = `app/src/main/java/${paquet.replace(/\./g, '/')}/Serveur.kt`;
    const contenuServeur = fichiers.get(cheminServeur);
    if (typeof contenuServeur === 'string') {
      const complet = contenuServeur.replace('\n}\n\n/** La personne connectée', `\n${AGENTS_SERVEUR_KT}\n}\n\n/** La personne connectée`);
      if (complet === contenuServeur) throw new Error('Serveur.kt : la place des agents est introuvable.');
      fichiers.set(cheminServeur, complet);
    }
  }
  if (emploieLesSuites(application)) {
    // Une réponse reçue peu à peu (suites.ts) : dans Serveur.kt, qui connaît les en-têtes, la session et les refus.
    const cheminServeur = `app/src/main/java/${paquet.replace(/\./g, '/')}/Serveur.kt`;
    const contenu = fichiers.get(cheminServeur);
    if (typeof contenu === 'string') {
      const complet = contenu.replace('\n}\n\n/** La personne connectée', () => `\n${SUITES_SERVEUR_KT}\n}\n\n/** La personne connectée`) + SUITES_KT;
      if (!complet.includes('recevoirOuEchouer')) throw new Error('Serveur.kt : la place des réponses reçues peu à peu est introuvable.');
      fichiers.set(cheminServeur, complet);
    }
  }
  if (utiliseIaAppareilAndroid(application)) {
    const localIa = /^http:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2)([:/]|$)/i.test(options.serveur ?? '')
      || Object.values(options.modelesIa ?? {}).some((m) => /^http:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2)([:/]|$)/i.test(m.adresse));
    ecrireCode('IaAppareil.kt', kotlin(paquet, iaAppareilKotlin(application, options.modelesIa, localIa)));
    // Les agents de l'appareil : la boucle portée en Kotlin.
    if (utiliseAgentsAppareilAndroid(application)) ecrireCode('AgentsAppareil.kt', agentsAppareilKotlin(application).replace('package PAQUET', `package ${paquet}`));
  }
  // La parole : la reconnaissance et les voix du système, sur l'appareil.
  // whisper.cpp (sources recopiées par la commande, compilées par le NDK) : seulement si la page transcrit avec un modèle.
  const modeleParole = emploiDeLaParole(application).transcrire !== undefined ? modeleDeTranscription(options.modelesIa) : undefined;
  const whisperAndroid = modeleParole && options.whisperAndroid ? { modele: modeleParole, autoriserLocal: /^http:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2)([:/]|$)/i.test(modeleParole.reglage.adresse) } : undefined;
  if (utiliseParoleAndroid(application)) ecrireCode('Parole.kt', kotlin(paquet, paroleKotlin(application, whisperAndroid)));
  if (!whisperAndroid) diagnostics.push(...avertissementModeleNatif(application, options.modelesIa, 'Android'));
  ecrireCode('Systeme.kt', kotlin(paquet, SYSTEME_KT));
  if (relitLaPage(application)) ecrireCode('Relecture.kt', kotlin(paquet, relectureKotlin(!!application.pagesGardees)));
  ecrireCode('IntentionRecue.kt', kotlin(paquet, INTENTION_KT));
  ecrireCode('Lectures.kt', kotlin(paquet, LECTURES_KT));
  ecrireCode('Fichiers.kt', kotlin(paquet, FICHIERS_KT));
  const besoins = {
    photo: /\bprendrePhoto\(/.test(codePages),
    position: /\blirePosition\(/.test(codePages),
    identite: /\bverifierIdentite\(/.test(codePages) || (application.serveurs.some((s) => s.appareilsConfiance) && /\bseConnecter\(/.test(codePages)),
    scanner: /\bscannerCode\(/.test(codePages),
    vibration: /\bvibrer\(/.test(codePages),
    // Un fichier écrit par l'application (photo, bon, CSV) s'ouvre ailleurs par le fournisseur de fichiers.
    fichiers: /\b(prendrePhoto|telechargerBon|telechargerBonOuEchouer|telechargerCsv)\(/.test(codePages),
  };
  // Parler en direct avec une IA (Voix.kt) : par OkHttp, comme les salons.
  const enDirect = /\bConversationHumalis\b/.test(codePages);
  if (enDirect) ecrireCode('Voix.kt', kotlin(paquet, VOIX_KT));
  // « partout » : le service qui garde l'appel hors de l'écran.
  const appelPartout = /\bAppelPartoutHumalis\b/.test(codePages);
  if (appelPartout) ecrireCode('AppelPartout.kt', kotlin(paquet, APPEL_PARTOUT_KT));
  if (sonsSuivis) ecrireCode('Sons.kt', kotlin(paquet, SONS_KT));
  const avecAppareil = besoins.photo || besoins.position || besoins.identite || besoins.vibration || enDirect || /\bSignatureHumalis\(/.test(codePages);
  if (avecAppareil) ecrireCode('Appareil.kt', kotlin(paquet, APPAREIL_KT));
  if (/\bnombreSurIcone\(/.test(codePages)) ecrireCode('NombreIcone.kt', kotlin(paquet, NOMBRE_ICONE_KT));
  if (besoins.scanner) ecrireCode('Scanner.kt', kotlin(paquet, SCANNER_KT));
  // Les réunions et les appels (LiveKit) : seulement si une page s'en sert.
  const avecReunion = /\b(Reunion\.|ReunionVue\()/.test(codePages);
  // Le multijoueur : les salons du serveur Humalis, par OkHttp (salons.ts).
  const avecSalons = /\bSalonHumalis\b/.test(codePages);
  if (avecSalons) ecrireCode('Salons.kt', kotlin(paquet, SALONS_KT));
  if (avecReunion) ecrireCode('Reunion.kt', kotlin(paquet, REUNION_KT));
  const medias = {
    qr: /\bQrHumalis\(/.test(codePages),
    lecteurs: /\b(LecteurHumalis|VideoHumalis)\(/.test(codePages),
    cartes: /\bCarteHumalis\(/.test(codePages),
    vueWeb: /\b(VueWebHumalis|VueDocumentHumalis)\(/.test(codePages),
  };
  // « enregistrer audio dans … », « scanner document dans … », « recadrer … » : voir captures.ts.
  const captures = besoinsCaptures(codePages);
  const avecCaptures = captures.son || captures.video || captures.scan || captures.recadrage;
  if (avecCaptures) ecrireCode('Captures.kt', kotlin(paquet, capturesKotlin(captures)));
  // « quand l'utilisateur colle un fichier dans … ».
  if (/\bAvecCollage\(/.test(codePages)) ecrireCode('Collage.kt', kotlin(paquet, COLLAGE_KT));
  // « enregistrer audio dans note sans fenetre ».
  const sansFenetre = /\bEnregistrementHumalis\b/.test(codePages);
  if (sansFenetre) ecrireCode('Enregistrement.kt', kotlin(paquet, ENREGISTREMENT_KT));
  // « dicter dans champ "Message" ».
  const avecDictee = /\bDicteeHumalis\b/.test(codePages);
  if (avecDictee) {
    ecrireCode('Dictee.kt', kotlin(paquet, dicteeKotlin(application)));
    ecrireCode('MoteurDictee.kt', kotlin(paquet, MOTEUR_DICTEE_KT));
  }
  if (/\bOndeDuMicroHumalis\(/.test(codePages)) ecrireCode('OndeDuMicro.kt', kotlin(paquet, ondeMicroKotlin({ enregistrement: sansFenetre, dictee: avecDictee })));
  // La réécoute avant validation emploie les lecteurs de l'application.
  // Captures.kt contient toujours l'écran du micro, qui fait réécouter le son : recadrer ou scanner demande aussi Lecteurs.kt.
  if (avecCaptures) medias.lecteurs = true;
  if (medias.qr) ecrireCode('Qr.kt', kotlin(paquet, QR_KT));
  if (medias.lecteurs) ecrireCode('Lecteurs.kt', kotlin(paquet, LECTEURS_KT));
  if (medias.cartes) ecrireCode('Cartes.kt', kotlin(paquet, CARTES_KT));
  if (medias.vueWeb) ecrireCode('VueWeb.kt', kotlin(paquet, VUE_WEB_KT));
  ecrireCode('Graphiques.kt', kotlin(paquet, GRAPHIQUES_KT));
  if (/\bGraphiqueDessine\(/.test(codePages)) {
    ecrireCode('GeometrieGraphique.kt', kotlin(paquet, GEOMETRIE_GRAPHIQUE_KT));
    ecrireCode('GraphiqueDessine.kt', kotlin(paquet, GRAPHIQUE_DESSINE_KT));
  }
  // Les jeux : scènes, « a chaque image », clavier, manettes, doigt et sons (jeux.ts). Une scène 3d s'en sert aussi
  // (couleurs, vue de dessus), même sans logique de jeu.
  const avecMesures = Boolean(options.mesurer) || emploieLesMesures(application);
  // Le rendu réaliste : seulement si une scène a « rendu realiste ».
  const avecRealiste = emploieLeRenduRealiste(application);
  if (/\b(SceneHumalis|Scene3dHumalis|JeuHumalis|boucleDeJeu|ParDessusHumalis|MesuresHumalis|BandeauMesuresHumalis)\b/.test(codePages)) {
    if (avecMesures) ecrireCode('Mesures.kt', kotlin(paquet, filtrerEffetsMesures(MESURES_KT, avecRealiste, emploieLeR3(application))));
  }
  if (/\b(SceneHumalis|Scene3dHumalis|JeuHumalis|boucleDeJeu|ParDessusHumalis)\b/.test(codePages)) {
    ecrireCode('Jeux.kt', kotlin(paquet, avecSonsSuivisKotlin(filtrerMesures(JEUX_KT, avecMesures), sonsSuivis)));
    // Les cartes de Tiled des jeux (src/ri/tuiles.ts) : leurs données, et leurs images recopiées dans assets/.
    ecrireCode('CartesTuiles.kt', kotlin(paquet, cartesKotlin(application.cartesTuiles, (c) => app.ressource(nomDeLaCopie(c)))));
  }
  // La 3d : OpenGL ES 3.0 (jeux3d.ts), les dessins écrits à la main et leur registre.
  if (/\bScene3dHumalis\b/.test(codePages)) {
    // La lumière indirecte : seulement si une scène a « lumiere indirecte ».
    const avecSequences = emploieLesSequences(application);
    ecrireCode('Jeux3D.kt', kotlin(paquet, filtrerAccroche(filtrerAccroche(filtrerAccroche(filtrerAccroche(filtrerAccroche(filtrerAccroche(filtrerAccroche(filtrerAccroche(filtrerAccroche(filtrerAccroche(filtrerAccroche(filtrerAccroche(filtrerRealiste(filtrerMesures(JEUX3D_KT, avecMesures), avecRealiste), 'indirecte', emploieLaLumiereIndirecte(application)), 'suitsoleil', emploieLeSuiviDuSoleil(application)), 'eau', emploieLEau(application) || emploieLesRayons(application) || emploieLaRefraction(application, options.medias)), 'rayons', emploieLesRayons(application)), 'reflets', emploieLesReflets(application)), 'r3mesures', avecMesures && emploieLeR3(application)), 'fines', emploieLesMatieresFines(application, options.medias)), 'vent', emploieLeVent(application)), 'sources', emploieLesMatieresFines(application, options.medias) || emploieLeVent(application)), 'cinema', avecSequences || emploieCameraCinema(application)), 'sequence', avecSequences), 'studio', emploieLesLumieresStudio(application))));
    if (avecSequences) ecrireCode('Sequence3D.kt', kotlin(paquet, SEQUENCE_KT));
    if (avecRealiste) ecrireCode('Realiste.kt', kotlin(paquet, realisteKotlin(avecMesures)));
    // Les chemins : la scène charge les cartes navigables, les pages y cherchent leurs chemins.
    ecrireCode('Navigation3D.kt', kotlin(paquet, NAVIGATION_KOTLIN));
    ecrireCode('DessinsHumalis.kt', kotlin(paquet, dessins3dKotlin(application.dessins3d)));
    for (const d of application.dessins3d ?? []) {
      if (d.android === undefined || d.contenus?.android === undefined) continue;
      const contenu = d.contenus.android;
      ecrireCode(d.android.split(/[\\/]/).pop()!, /^\s*package\s/m.test(contenu) ? contenu : `package ${paquet}\n\n${contenu}`);
    }
  }
  // La physique : Physique.kt, et Jolt avec sa couche C compilés par CMake (physique.ts).
  const physique = /\b(PhysiqueHumalis|MondePhysiqueHumalis)\b/.test(codePages);
  if (physique) {
    ecrireCode('Physique.kt', kotlin(paquet, filtrerMesures(PHYSIQUE_KT, avecMesures)));
    for (const [chemin, contenu] of fichiersCppAndroid(paquet, options.jolt)) fichiers.set(chemin, contenu);
  }
  // Les textures compressées .ktx2 (Basis Universal → ASTC / ETC2 / RGBA8) : uniquement si le jeu emploie .ktx2.
  const avecKtx2 = /\bScene3dHumalis\b/.test(codePages) && emploieDesTexturesKtx2(application, options.medias);
  if (avecKtx2) {
    ecrireCode(
      'TexturesKtx2.kt',
      `// Produit par Humalis : transcodeur KTX2 (Basis Universal, Apache-2.0) par JNI.\npackage ${paquet}\n\nobject TexturesKtx2Natif {\n    init { System.loadLibrary("textureshumalis") }\n    @JvmStatic external fun transcoder(octets: ByteArray, formatCible: Int, infos: IntArray): ByteArray?\n}\n\nobject InitTexturesKtx2Humalis {\n    fun installer() {\n        TranscodeurKtx2Humalis.transcoder = { octets, cible ->\n            val infos = IntArray(68)\n            val donnees = TexturesKtx2Natif.transcoder(octets, cible, infos)\n            if (donnees != null && infos[0] > 0 && infos[1] > 0) {\n                val nbNiv = kotlin.math.min(16, kotlin.math.max(1, infos[3]))\n                val niveaux = (0 until nbNiv).map { m -> intArrayOf(infos[4 + m * 4], infos[5 + m * 4], infos[6 + m * 4], infos[7 + m * 4]) }\n                TextureTranscodeeHumalis(donnees, infos[0], infos[1], infos[2], niveaux)\n            } else null\n        }\n    }\n}\n`,
    );
    const dossierTex = physique ? 'app/src/main/cpp/textures' : 'app/src/main/cpp';
    fichiers.set(`${dossierTex}/CMakeLists.txt`, CMAKE_TEXTURES_ANDROID);
    fichiers.set(`${dossierTex}/textures_humalis.h`, TEXTURES_H);
    fichiers.set(`${dossierTex}/textures_humalis.cpp`, TEXTURES_CPP);
    fichiers.set(`${dossierTex}/textures_jni.cpp`, TEXTURES_JNI_CPP.replace('CLASSE_TEXTURES_HUMALIS', `${paquet.replace(/\./g, '/')}/TexturesKtx2Natif`));
    for (const [chemin, contenu] of options.basis ?? []) fichiers.set(`${dossierTex}/${chemin}`, contenu);
    if (physique) {
      const cmake = fichiers.get('app/src/main/cpp/CMakeLists.txt') ?? '';
      fichiers.set('app/src/main/cpp/CMakeLists.txt', `${cmake}\nadd_subdirectory(textures)\n`);
    }
  }
  // Le son 3d : Son3D.kt, et miniaudio avec sa couche C compilés par CMake (son3d.ts).
  const avecSon3d = /\bScene3dHumalis\b/.test(codePages) && emploieLeSon3d(application);
  if (avecSon3d) {
    ecrireCode('Son3D.kt', kotlin(paquet, son3dKotlin(physique)));
    const autreNatif = physique || avecKtx2;
    for (const [chemin, contenu] of fichiersSonAndroid(paquet, options.miniaudio, autreNatif ? 'app/src/main/cpp/son' : 'app/src/main/cpp')) fichiers.set(chemin, contenu);
    if (autreNatif) {
      const cmake = fichiers.get('app/src/main/cpp/CMakeLists.txt') ?? '';
      fichiers.set('app/src/main/cpp/CMakeLists.txt', `${cmake}\nadd_subdirectory(son)\n`);
    }
  }
  // L'IA sur l'appareil avec modèle .gguf (llama.cpp b10400 précompilé par JNI).
  const avecIaGguf = emploieModeleGguf(application);
  const avecIaOnnx = emploieModeleOnnx(application);
  const avecIaSysteme = emploieIaSysteme(application);
  if (avecIaGguf) {
    const autreNatif = physique || avecKtx2 || avecSon3d;
    for (const [chemin, contenu] of fichiersLlamaAndroid(paquet, autreNatif ? 'app/src/main/cpp/llama' : 'app/src/main/cpp')) {
      fichiers.set(chemin, contenu);
    }
    if (autreNatif) {
      const cmake = fichiers.get('app/src/main/cpp/CMakeLists.txt') ?? '';
      fichiers.set('app/src/main/cpp/CMakeLists.txt', `${cmake}\nadd_subdirectory(llama)\n`);
    }
  }
  // « transcrire » avec whisper.cpp : son pont JNI dans cpp/whisper (les sources, recopiées par la commande, à côté).
  if (whisperAndroid) {
    for (const [chemin, contenu] of fichiersWhisperAndroid(paquet, 'app/src/main/cpp/whisper')) fichiers.set(chemin, contenu);
    const cmake = fichiers.get('app/src/main/cpp/CMakeLists.txt') ?? '# Produit par Humalis : les bibliothèques natives.\ncmake_minimum_required(VERSION 3.22.1)\nproject(natifs_humalis C CXX)\n';
    fichiers.set('app/src/main/cpp/CMakeLists.txt', `${cmake}\nadd_subdirectory(whisper)\n`);
  }
  const avecVisionAndroid = utiliseVision(application);
  if (avecVisionAndroid) {
    ecrireCode('Vision.kt', kotlin(paquet, visionKotlin(modelesVisionDeclares(application, options.modelesIa))));
    for (const [fichier, contenu] of options.modelesVision ?? []) fichiers.set(`app/src/main/assets/${fichier}`, contenuBinaire(contenu.toString('base64')));
    for (const [chemin, contenu] of fichiersVisionAndroid(paquet, 'app/src/main/cpp/vision')) fichiers.set(chemin, contenu);
    const cmake = fichiers.get('app/src/main/cpp/CMakeLists.txt') ?? '# Produit par Humalis : les bibliothèques natives.\ncmake_minimum_required(VERSION 3.22.1)\nproject(natifs_humalis C CXX)\n';
    fichiers.set('app/src/main/cpp/CMakeLists.txt', `${cmake}\nadd_subdirectory(vision)\n`);
  }
  const avecOptimAndroid = utiliseHighs({
    ecrans: application.ecrans,
    composants: application.composants,
    fonctions: application.fonctions,
    partages: application.partages,
  });
  if (avecOptimAndroid) {
    ecrireCode('Optim.kt', kotlin(paquet, OPTIM_KOTLIN));
    for (const [chemin, contenu] of fichiersOptimAndroid(paquet, 'app/src/main/cpp/optim')) fichiers.set(chemin, contenu);
    const cmake = fichiers.get('app/src/main/cpp/CMakeLists.txt') ?? '# Produit par Humalis : les bibliothèques natives.\ncmake_minimum_required(VERSION 3.22.1)\nproject(natifs_humalis C CXX)\n';
    fichiers.set('app/src/main/cpp/CMakeLists.txt', `${cmake}\nadd_subdirectory(optim)\n`);
    const existant = fichiers.get('LICENCES-TIERCES.md');
    fichiers.set('LICENCES-TIERCES.md', existant ? `${existant}\n\n${licencesTiercesHighs('mobile')}` : licencesTiercesHighs('mobile'));
  }
  const avecSymboliqueAndroid = utiliseSymbolique({
    ecrans: application.ecrans,
    composants: application.composants,
    fonctions: application.fonctions,
    partages: application.partages,
  });
  if (avecSymboliqueAndroid) {
    ecrireCode('Symbolique.kt', kotlin(paquet, SYMBOLIQUE_KOTLIN));
    for (const [chemin, contenu] of fichiersSymboliqueAndroid(paquet, 'app/src/main/cpp/symbolique')) fichiers.set(chemin, contenu);
    const cmake = fichiers.get('app/src/main/cpp/CMakeLists.txt') ?? '# Produit par Humalis : les bibliothèques natives.\ncmake_minimum_required(VERSION 3.22.1)\nproject(natifs_humalis C CXX)\n';
    fichiers.set('app/src/main/cpp/CMakeLists.txt', `${cmake}\nadd_subdirectory(symbolique)\n`);
    const existant = fichiers.get('LICENCES-TIERCES.md');
    fichiers.set('LICENCES-TIERCES.md', existant ? `${existant}\n\n${licencesTiercesSymboliquePur('mobile')}` : licencesTiercesSymboliquePur('mobile'));
  }
  // La carte graphique : OpenGL ES 3.1, sinon le processeur (gpu.ts).
  if (/\bCarteGraphiqueHumalis\./.test(codePages)) ecrireCode('CarteGraphique.kt', kotlin(paquet, CARTE_KT));
  ecrireCode('Mouvement.kt', kotlin(paquet, MOUVEMENT_KT));
  if (/\b(ActualiserHumalis|GlisserHumalis|OptionsHumalis|EtatVideHumalis)\(/.test(codePages) || app.dessin) ecrireCode('Natifs.kt', kotlin(paquet, NATIFS_KT));
  // « en arriere plan : » : une tâche que WorkManager lance, avec les seules variables partagées.
  const fonds = application.ecrans.flatMap((x) => x.gestionnaires.filter((g) => g.declencheur === 'arrierePlan'));
  const avecEnvois = /\bappel(Reussi)?OuGarder\(/.test(codePages);
  if (fonds.length > 0) {
    const portee: Portee = { variables: new Map(partages), champs: new Map(), fonctions, etatsRequetes: new Set(), horsLigne: new Set(application.partages.filter((p) => p.horsLigne).map((p) => p.nom)) };
    let ligne = fonds[0].ligne;
    const precision = ' : « en arriere plan » ne voit que les variables partagées';
    const valeurs = new Valeurs(portee, (quoi) => refuser(ligne, `${quoi}${precision}`));
    const actions = new EcrivainActions({ valeurs, visibilite: () => '', texteChange: () => '', route: () => undefined, allerAncre: () => undefined, clesChamps: new Map(), refuser: (m) => refuser(ligne, `${m}${precision}`) });
    const corps = new EcrivainKotlin();
    for (const g of fonds) {
      ligne = g.ligne;
      corps.indenter(() => actions.ecrire(corps, g.actions));
    }
    const texte = (/\bjetons\./.test(corps.texte()) ? '    val jetons = JetonsRequetes()\n' : '') + corps.texte();
    if (/\b(portee|vieHumalis|relances|nav|confirmer)\b/.test(texte)) refuser(ligne, '« en arriere plan » : une minuterie, une lecture « en direct », une question ou un changement de page demandent une page ouverte');
    ecrireCode('ArrierePlan.kt', fondKotlin(paquet, texte, avecEnvois || /\bappel(Reussi)?OuGarder\(/.test(texte), (application.formes?.widgets.length ?? 0) > 0));
  }
  // « preparer "accueil" » : ses lectures, sans écran, sur des copies des variables.
  if (application.preparations?.length) {
    let page = '';
    const portee: Portee = { variables: new Map([...partages, ...(application.langues ? [['langue', 'Langues.code'] as const] : [])]), champs: new Map(), fonctions, etatsRequetes: new Set(), horsLigne: new Set() };
    const refus = (m: string) => refuser(application.pagesGardees!.ligne, `« preparer "${page}" » : ${m}`);
    const valeurs = new Valeurs(portee, refus);
    const depart = new Map(portee.variables);
    ecrireCode('Preparations.kt', preparationsKotlin(application, paquet, partages, (faites, nom, champs) => {
      page = nom;
      portee.variables.clear();
      for (const [n, code] of [...depart, ...champs]) portee.variables.set(n, code);
      const corps = new EcrivainKotlin();
      new EcrivainActions({ valeurs, visibilite: () => '', texteChange: () => '', route: () => undefined, allerAncre: () => undefined, clesChamps: new Map(), refuser: refus }).ecrire(corps, faites);
      return corps.texte();
    }));
    const activitePrincipale = `${dossierCode}/MainActivity.kt`;
    fichiers.set(activitePrincipale, avantLaPremierePage(fichiers.get(activitePrincipale)!, ['LecturesGardees.demarrer(Preparations.pages, Preparations::reperes)']));
  }
  if (application.envoisGardes) {
    const principale = `${dossierCode}/MainActivity.kt`;
    fichiers.set(principale, avantLaPremierePage(fichiers.get(principale)!, ['EnvoisDesSources.demarrer()']));
  }
  const avecGardes = avecEnvois || [...fichiers.values()].some((f) => /\bappel(Reussi)?OuGarder\(/.test(f));
  if (avecGardes) ecrireCode('Envois.kt', kotlin(paquet, ENVOIS_KT));
  if (/\becouterDirect\(/.test(codePages)) ecrireCode('Direct.kt', kotlin(paquet, DIRECT_KT));
  // L'activité démarre les envois gardés et planifie la tâche d'arrière-plan.
  const activite = `${dossierCode}/MainActivity.kt`;
  fichiers.set(activite, avantLaPremierePage(fichiers.get(activite)!, [...donneesComptes.demarrage, ...(avecKtx2 ? ['InitTexturesKtx2Humalis.installer()'] : []), ...(avecSon3d ? ['Son3dHumalis.installer()'] : []), ...(avecGardes ? ['EnvoisGardes.demarrer()'] : []), ...(fonds.length ? ['ArrierePlan.planifier(applicationContext)'] : [])]));
  if (donneesComptes.fenetres) fichiers.set(activite, fichiers.get(activite)!.replace(/^( *)ConfirmationHumalis\(\)\n/m, '$1ConfirmationHumalis()\n$1FenetreSecuriteHumalis()\n'));
  if (avecParlerAgent) fichiers.set(activite, fichiers.get(activite)!.replace(/^( *)ConfirmationHumalis\(\)\n/m, '$1ConfirmationHumalis()\n$1AccordsAgentHumalis { actions -> portee.launch { actions() } }\n'));
  // Les formes d'application spéciales : widgets, tuiles, partage, clavier, activités, voiture…
  const formes = ecrireFormes({
    application,
    paquet,
    partages,
    fonctions,
    route: (page, parametres = []) => {
      const r = routes.get(page);
      return r ? routeKotlin(r, r.parametres.map((_, i) => parametres[i] ?? '""'), []) : undefined;
    },
    parametresDe: (page) => routes.get(page)?.parametres ?? [],
    refuser,
    avertir,
    dessine: app.dessin !== undefined,
    ecrireCode,
    ecrireFichier: (chemin, contenu) => fichiers.set(chemin, contenu),
    code: [...fichiers.values()].join('\n'),
  });
  if (formes.actif) {
    // L'activité transmet ce qu'elle reçoit (raccourci, partage, fichier, commande vocale) ; la première page prête le fait.
    let code = fichiers.get(activite)!;
    code = avantLaPremierePage(code, ['if (savedInstanceState == null) FormesHumalis.recevoir(applicationContext, intent)']);
    code = enRoute(code, 'FormesHumalis.recevoir(applicationContext, intent)');
    code = code.replace('    override fun onDestroy() {', '    /** En passant à l\'arrière-plan : les widgets et la recherche du téléphone reprennent les dernières valeurs. */\n    override fun onStop() {\n        super.onStop()\n        FormesHumalis.quitter(applicationContext)\n    }\n\n    override fun onDestroy() {');
    if (app.dessin && application.formes?.widgets.length) code = code.replace('    override fun onDestroy() {', "    /** Un widget se dessinait derrière : l'écran reprend aussitôt son thème et sa largeur. */\n    override fun onStart() {\n        ImagesDeWidgets.ceder()\n        super.onStart()\n    }\n\n    override fun onDestroy() {");
    code = code.replace('        val actuelle = nav.currentBackStackEntryAsState().value?.destination?.route\n', '        val actuelle = nav.currentBackStackEntryAsState().value?.destination?.route\n        LaunchedEffect(FormesHumalis.enAttente) { FormesHumalis.enAttente?.let { FormesHumalis.enAttente = null; portee.launch { actionHumalis { it(nav) } } } }\n');
    fichiers.set(activite, code);
  }
  // « activer notifications » : Firebase Cloud Messaging, avec les identifiants donnés par --firebase.
  const avecNotifications = /\bactiverNotifications\(/.test(codePages) || formes.notifications;
  if (formes.notifications && !/\bactiverNotifications\(/.test(codePages)) avertir(1, "les boutons des notifications et l'activité mise à jour par le serveur arrivent par Firebase : écrivez « activer notifications » dans une page, sinon cet appareil ne les reçoit pas.");
  if (avecNotifications) {
    ecrireCode('Notifications.kt', notificationsKotlin(paquet, options.firebase, formes.donnees));
    if (options.firebase) fichiers.set('app/src/main/res/values/firebase.xml', firebaseXml(options.firebase));
    // La notification touchée ouvre la page de son lien, l'application déjà ouverte ou non.
    ecrireCode('LienDeNotification.kt', lienDeNotificationKotlin(paquet, application, routes, routes.get(entree.nom)!.motif.split('/{')[0]!.split('?')[0]!));
    let code = avantLaPremierePage(fichiers.get(activite)!, ['NotificationsHumalis.configurer(applicationContext)', 'LienDeNotification.brancher()', 'if (savedInstanceState == null) LienDeNotification.recevoir(intent)']);
    code = enRoute(code, 'LienDeNotification.recevoir(intent)');
    const suivie = '        val actuelle = nav.currentBackStackEntryAsState().value?.destination?.route\n';
    fichiers.set(activite, code.replace(suivie, `${suivie}        SuivreLeLien(nav, actuelle)\n`));
    if (!options.firebase) avertir(1, "« activer notifications » : sans --firebase, l'application demande la permission mais ne peut pas recevoir de notification. Compilez avec --firebase google-services.json (téléchargé depuis la console Firebase), et réglez HUMALIS_FCM_COMPTE sur le serveur.");
  }
  const connexions = { google: /\bseConnecter(AvecGoogle|ParAPI)\(/.test(codePages), apple: /\bseConnecterAvecApple\(/.test(codePages) };
  if (/\bseConnecterParAPI\("apple"/.test(codePages)) avertir(1, "« se connecter avec apple par … » sur Android : ces routes ne donnent pas d'identifiant Apple pour Android ; l'application le dit à la personne. Google, lui, y marche.");
  if (connexions.google) {
    ecrireCode('ConnexionGoogle.kt', kotlin(paquet, GOOGLE_KT));
    avertir(1, `« se connecter avec google » sur Android : créez aussi, dans la Google Cloud Console, un ID client de type « Android » pour ${identifiant} (avec l'empreinte SHA-1 du certificat). Le serveur garde l'ID client Web dans GOOGLE_CLIENT_ID.`);
  }
  if (connexions.apple) {
    if (!application.liensProfonds) refuser(1, '« se connecter avec apple » sur Android demande « liens profonds "…" » en haut du fichier : Apple renvoie la personne dans l\'application par ce lien');
    else {
      ecrireCode('ConnexionApple.kt', kotlin(paquet, APPLE_KT));
      avertir(application.liensProfonds.ligne, `« se connecter avec apple » sur Android : réglez APPLE_RETOUR_ANDROID=${application.liensProfonds.schema}://connexion-apple sur le serveur, et ajoutez ${serveurPublic(options.serveur)}/auth/apple/retour aux adresses de retour de l'identifiant de services (APPLE_SERVICE_ID) chez Apple.`);
    }
  }
  // Appareil.kt explique l'appareil sans verrouillage, même quand aucune page ne le demande : les deux vont ensemble.
  if (fichiers.has(`${dossierCode}/Appareil.kt`) && !fichiers.has(`${dossierCode}/Verrouillage.kt`)) {
    ecrireCode('Verrouillage.kt', kotlin(paquet, VERROUILLAGE_KT));
    donneesComptes.aTraduire.push('Verrouillage.kt');
  }
  if (app.langues) {
    const codes = app.langues;
    ecrireCode('Langues.kt', kotlin(paquet, LANGUES_KT).replace('LANGUES_DU_SITE', () => `listOf(${application.langues!.map((l) => `${chaineKotlin(l.code)} to ${chaineKotlin(l.nom)}`).join(', ')})`));
    // Les messages de Humalis écrits dans la bibliothèque passent par t(), dans chaque langue du site.
    const messages = messagesNatifsDe(codes);
    // Toute la bibliothèque, sauf ce qui porte les mots du programme (ses pages, ses fonctions, ses variables, ses widgets).
    const duProgramme = /^(Page[A-Z0-9]|Composant|VueWidget|Widget|Tuile|Boutons|Voiture|Recherche|Fonctions|Partage|Preparations|StylesDessines|HumalisLignes|Configuration)/;
    for (const [chemin, code] of [...fichiers]) {
      const fichier = chemin.startsWith(`${dossierCode}/`) ? chemin.slice(dossierCode.length + 1) : '';
      if (!fichier.endsWith('.kt') || fichier.includes('/') || (duProgramme.test(fichier) && fichier !== 'PagesGardees.kt')) continue;
      fichiers.set(chemin, traduireMessagesKotlin(code, codes, messages));
    }
  }

  // Les images : recopiées dans assets/, sous un nom plat.
  const policesDuTheme = new Set((application.theme?.polices ?? []).flatMap((p) => (p.fichier ? [cheminPropre(p.fichier)] : [])));
  for (const [chemin, info] of options.medias ?? []) {
    // « utiliser dossier "./images" » : au même chemin, que la page lit tel quel (assets.open("images/…")).
    if (info.dossier) {
      // Une police du thème est déjà une ressource de l'application ; celle qu'Android ne lit pas ne lui sert à rien.
      if (policesDuTheme.has(cheminPropre(chemin)) || /\.woff2?$/i.test(chemin)) continue;
      if (info.contenu !== undefined) fichiers.set(`app/src/main/assets/${cheminPropre(chemin)}`, contenuBinaire(info.contenu));
      continue;
    }
    const copie = nomDeLaCopie(chemin) + (info.genre === 'modele' ? '.hmod' : info.genre === 'ciel' ? '.hciel' : info.genre === 'terrain' ? '.hterr' : info.genre === 'etalonnage' ? '.hlut' : '');
    const fichier = ressources.get(copie) ?? ressources.get(chemin) ?? (info.genre === 'modele' || info.genre === 'terrain' || info.genre === 'morceau' || info.genre === 'navigation' || info.genre === 'etalonnage' || info.genre === 'lumiere' ? copie.replace(/[^A-Za-z0-9._-]/g, '_') : undefined);
    if (fichier && info.contenu !== undefined) fichiers.set(`app/src/main/assets/${fichier}`, contenuBinaire(info.contenu));
  }

  // Gradle, le manifeste et les ressources.
  const nomAffiche = application.site?.nom ?? options.nom;
  // La montre et la télévision : un module chacune, à côté de l'application du téléphone.
  const modules: string[] = [];
  if (!options.appareil) {
    for (const appareil of ['montre', 'tele'] as const) {
      if (!complete.ecrans.some((x) => x.appareil === appareil)) continue;
      const m = moduleAppareil(complete, options, appareil, identifiant);
      for (const [chemin, contenu] of m.fichiers) fichiers.set(chemin, contenu);
      for (const d of m.diagnostics) if (!diagnostics.some((x) => x.message === d.message)) diagnostics.push(d);
      modules.push(appareil);
    }
  }
  fichiers.set(
    'settings.gradle.kts',
    reglagesGradle(nom)
      .replace('include(":app")', ['app', ...modules].map((m) => `include(":${m}")`).join('\n'))
      .replace(/(dependencyResolutionManagement \{[\s\S]*?mavenCentral\(\)\n)/, (bloc) => (avecReunion ? bloc + DEPOT_JITPACK : bloc)),
  );
  fichiers.set('build.gradle.kts', CONSTRUCTION_RACINE);
  // Des pages dessinées très imbriquées : le compilateur de Kotlin demande plus de mémoire, et une pile plus profonde.
  // Le compilateur de Kotlin garde toute l'application en mémoire : plus elle a de fichiers, plus il lui en faut.
  const fichiersKotlin = [...fichiers.keys()].filter((f) => f.endsWith('.kt')).length;
  const memoireKotlin = fichiersKotlin > 2500 ? 8192 : fichiersKotlin > 1000 ? 6144 : app.dessin ? 4096 : undefined;
  // R8 relit toute l'application dans Gradle lui-même : une grande lui demande aussi davantage. Quand le démon de Kotlin échoue, Gradle
  // recommence dans son propre processus : sans la même pile, cette seconde tentative cachait la vraie erreur derrière un débordement.
  const grandePile = memoireKotlin ? PROPRIETES_GRADLE.replace(/^(org\.gradle\.jvmargs=-Xmx\d+m)/m, '$1 -Xss32m') : PROPRIETES_GRADLE;
  const gradleProprietes = fichiersKotlin > 1000 ? grandePile.replace('-Xmx2048m', '-Xmx4096m') : grandePile;
  fichiers.set('gradle.properties', memoireKotlin ? `${gradleProprietes}kotlin.daemon.jvmargs=-Xmx${memoireKotlin}m -Xss32m\n` : gradleProprietes);
  fichiers.set('gradle/wrapper/gradle-wrapper.properties', ENVELOPPE_GRADLE);
  fichiers.set('app/regles-r8.pro', reglesR8({ matrices: utiliseMatrices(application), google: Boolean(connexions.google), iaOnnx: avecIaOnnx, iaGguf: avecIaGguf }));
  fichiers.set('app/build.gradle.kts', constructionApp(identifiant, nomAffiche, { version: application.site?.version, numero: application.site?.numero, physique, ktx2: avecKtx2, son: avecSon3d, matrices: utiliseMatrices(application), appareil: avecAppareil, scanner: besoins.scanner, ...medias, ...connexions, travail: fonds.length > 0, notifications: avecNotifications, iaAppareil: avecIaSysteme, iaGguf: avecIaGguf, iaOnnx: avecIaOnnx, ...(whisperAndroid ? { whisper: true } : {}), ...(avecVisionAndroid ? { vision: true } : {}), ...(avecOptimAndroid ? { optim: true } : {}), ...(avecSymboliqueAndroid ? { symbolique: true } : {}), ...(application.paquetsAndroid?.length ? { paquets: application.paquetsAndroid } : {}), formes: [...new Set([...formes.dependances, ...(application.misesAJourMagasin ? DEPENDANCES_MISES_A_JOUR : []), ...dependancesCaptures(captures), ...donneesComptes.dependances, ...(avecReunion ? [`implementation("io.livekit:livekit-android:${VERSION_LIVEKIT_ANDROID}")`] : []), ...(avecSalons || enDirect ? [DEPENDANCE_SALONS] : [])])] }));
  const acces = accesDesComposants(application, 'android');
  fichiers.set('app/src/main/AndroidManifest.xml', manifeste(true, application.liensProfonds, { ...besoins, ...(application.preparations?.length ? { etatReseau: true } : {}), ...(acces.position ? { position: true } : {}), onnx: avecIaOnnx, notifications: avecNotifications, micro: acces.microphone !== undefined || acces.parole !== undefined || captures.son || captures.video || sansFenetre || avecDictee || avecReunion || enDirect, camera: acces.camera !== undefined || captures.video || avecReunion, audio: avecReunion || enDirect, ...(appelPartout ? { appelPartout } : {}), ecranCapture: captures.son || captures.video || captures.recadrage, ...(avecDictee || emploiDeLaParole(application).transcrire !== undefined || acces.parole ? { reconnaissance: true } : {}), ...(emploiDeLaParole(application).lire !== undefined ? { voix: true } : {}) }, { ...formes, permissions: [...formes.permissions, ...donneesComptes.permissions] }));
  if (besoins.fichiers) fichiers.set('app/src/main/res/xml/chemins_fichiers.xml', CHEMINS_FICHIERS);
  const domaine = application.liensProfonds?.domaine;
  if (domaine && options.empreinte) {
    fichiers.set('a-publier-sur-le-site/.well-known/assetlinks.json', liensDuSite(identifiant, options.empreinte));
    avertir(application.liensProfonds!.ligne, `« domaine "${domaine}" » : publiez a-publier-sur-le-site/.well-known/assetlinks.json sur ${domaine.split('/')[0]} pour que les liens https:// ouvrent l'application.`);
  } else if (domaine) {
    avertir(application.liensProfonds!.ligne, `« domaine "${domaine}" » : sans --empreinte, Android ne peut pas vérifier que le site confie ses liens https:// à l'application ; il les propose dans une liste. Compilez avec --empreinte (l'empreinte SHA-256 du certificat, donnée par « keytool -list -v »).`);
  }
  fichiers.set('app/src/main/res/values/themes.xml', fondOuverture?.clair ? themeOuverture(false) : THEME_XML);
  if (fondOuverture?.clair) {
    fichiers.set('app/src/main/res/values-v31/themes.xml', themeOuverture(true));
    fichiers.set('app/src/main/res/drawable/ouverture_vide.xml', ICONE_VIDE);
    fichiers.set('app/src/main/res/values/fond_ouverture.xml', couleurOuverture(fondOuverture.clair));
    if (fondOuverture.sombre && fondOuverture.sombre !== fondOuverture.clair) fichiers.set('app/src/main/res/values-night/fond_ouverture.xml', couleurOuverture(fondOuverture.sombre));
  }
  fichiers.set('app/src/main/res/xml/network_security_config.xml', SECURITE_RESEAU);
  // Le rapport d'un arrêt fatal n'existe que dans une application qui capture ses erreurs : les autres gardent les mêmes règles qu'avant.
  const regles = (xml: string): string => (application.formes?.erreurArrive ? xml : xml.replace(/^.*humalis_capture_erreurs\.xml.*\n/gm, ''));
  const auNuage = (xml: string): string => (aUneConnexion(application) ? sansMemoireDansLeNuage(xml) : xml);
  fichiers.set('app/src/main/res/xml/sauvegarde.xml', auNuage(regles(SAUVEGARDE)));
  fichiers.set('app/src/main/res/xml/extraction_donnees.xml', auNuage(regles(EXTRACTION_DONNEES)));
  const logo = application.site?.logo;
  const octetsLogo = logo && /\.png$/i.test(logo) ? options.images?.get(logo) : undefined;
  const marque = application.theme?.couleurs.find((c) => c.nom === 'marque')?.clair ?? '#1f5fbf';
  if (octetsLogo !== undefined) {
    fichiers.set('app/src/main/res/mipmap-xxxhdpi/ic_launcher.png', contenuBinaire(octetsLogo));
    // Le lanceur découpe l'icône à sa forme : le logo lui arrive en deux couches. Un PNG illisible reste tel quel.
    const icone = iconeDuLogo(Buffer.from(octetsLogo, 'base64'), marque);
    if (icone) {
      const image = (nom: string, octets: Buffer | undefined) => { if (octets) fichiers.set(`app/src/main/res/mipmap-xxxhdpi/${nom}.png`, contenuBinaire(octets.toString('base64'))); };
      fichiers.set('app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml', iconeAdaptativeDuLogo(icone));
      if ('couleur' in icone.fond) fichiers.set('app/src/main/res/values/ic_launcher_background.xml', couleurIcone(icone.fond.couleur));
      else image('ic_launcher_fond', icone.fond.image);
      image('ic_launcher_dessin', icone.dessin);
      image('ic_launcher_une_couleur', icone.uneCouleur);
      if (icone.notification) fichiers.set('app/src/main/res/drawable-xxxhdpi/ic_notification.png', contenuBinaire(icone.notification.toString('base64')));
    }
  } else {
    fichiers.set('app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml', iconeAdaptative());
    fichiers.set('app/src/main/res/values/ic_launcher_background.xml', couleurIcone(marque));
    fichiers.set('app/src/main/res/drawable/ic_launcher_foreground.xml', AVANT_PLAN_ICONE);
  }
  // L'icône des notifications, seulement dans une application qui en montre.
  const imageNotification = 'app/src/main/res/drawable-xxxhdpi/ic_notification.png';
  if (![...fichiers.values()].some((t) => /R\.drawable\.ic_notification|@drawable\/ic_notification/.test(t))) fichiers.delete(imageNotification);
  else if (!fichiers.has(imageNotification)) fichiers.set('app/src/main/res/drawable/ic_notification.xml', CLOCHE_NOTIFICATION);
  fichiers.set('.gitignore', IGNORES_GIT);
  fichiers.set(MARQUE_ANDROID, `Projet produit par Humalis depuis ${options.source}.\nLe compilateur réécrit ce dossier à chaque compilation.\n`);
  fichiers.set('LISEZMOI.md', lisezmoi(nom, identifiant, serveur) + lisezmoiFormes(application) + (avecSon3d ? lisezmoiSon3d('ses sources sont téléchargées une fois à la compilation, vérifiées par leur empreinte SHA-256 et compilées par CMake dans la bibliothèque `sonhumalis`, avec leur licence.') : '') + (modules.length ? `\n## La montre et la télévision\n\n${modules.map((m) => (m === 'montre' ? '- `montre/` : l\'application Wear OS (Compose for Wear OS), pour Wear OS 3 et plus.' : '- `tele/` : l\'application Android TV (Compose for TV), menée à la télécommande.')).join('\n')}\n\n\`gradle assembleDebug\` construit les ${modules.length + 1} applications ; chacune s'installe sur son appareil.\n` : ''));
  // Chaque style se lit par son numéro : « StylesDessines.s12 » demanderait une fonction par style, et une classe Java en a une limite.
  if (app.dessin && app.dessin.css.table.length > SEUIL_DES_STYLES) {
    const partage = partagerLesVariantes(new Map([...fichiers].filter(([c]) => c.startsWith(dossierCode) && c.endsWith('.kt'))), VARIANTES_KOTLIN);
    for (const [chemin, code] of partage.fichiers) fichiers.set(chemin, code);
    for (const chemin of partage.retires) fichiers.delete(chemin);
    if (partage.jeux.length) fichiers.set(`${dossierCode}/JeuxDeStyles.kt`, jeuxDeStylesKotlin(paquet, partage.jeux));
  }
  if (app.dessin) for (const [chemin, code] of fichiers) if (chemin.endsWith('.kt') && code.includes('StylesDessines.')) fichiers.set(chemin, code.replace(/\bStylesDessines\.([sv])(\d+)\b/g, 'StylesDessines.$1($2)'));
  etatsPrets(fichiers, dossierCode, paquet);
  // Les secrets des pages partent avec la personne, même quand leur page n'est pas ouverte.
  const secrets = secretsDesPages(application).map((s) => chaineKotlin(`${app.cle}.${s.ecran}.${s.nom}`));
  if (secrets.length) for (const [nom, contenu] of fichiers) {
    if (typeof contenu === 'string' && nom.endsWith('.kt')) fichiers.set(nom, contenu.replace('        quandPersonnePartie.forEach { it() }\n', () => `        quandPersonnePartie.forEach { it() }\n        for (secret in listOf(${secrets.join(', ')})) Coffre.effacer(secret)\n`));
  }
  return { fichiers, diagnostics };
}
