import { enBoitesDuSite } from '../commun/tableaux-dessines.js';
import { IMPRESSION_CS, imprimeUnePage, refusDImprimer } from '../commun/impression-native.js';
import { TABLEAU_DESSINE_CS } from '../commun/tableau-de-donnees-dessine.js';
import { partagerLesDessins } from '../commun/dessins-partages.js';
import { avecPageDePortail } from '../commun/page-de-portail.js';
import { separerOngletsLus } from '../commun/onglets-lus.js';
import { reposDuBord } from '../commun/largeur-native.js';
import { NOMBRE_ICONE_CS } from '../commun/nombre-icone.js';
import { avecTon } from '../commun/ton.js';
import { SIGNATURE_HUMALIS } from '../commun/signature.js';
import { etatsPartagesCs } from './noms.js';
import { CONNEXION_GOOGLE_CS } from './bibliotheque/connexion-google.js';
import { aUneConnexion, partagesDeLaPersonne, partagesDuServeur, secretsDesPages } from '../commun/partages-serveur.js';
import { CODE_DESSINE_CS, MISE_EN_FORME_WPF } from './bibliotheque/mise-en-forme.js';
import { experiencesCs } from '../commun/experiences-natif.js';
import { entiersDuCorps, fonctionsConnues, rendEntierNatif, retourEntier, signatureNative } from '../commun/entiers-natifs.js';
import { FICHIER_ICONE_WINDOWS } from './icone.js';
import { utiliseMatrices, utilisePersistance, utiliseVision, utiliseXml } from '../../ri/actions.js';
import { familleDeLaPolice } from '../../medias/police.js';
import { avecRefusDits } from '../../ri/refus.js';
import { modelesVisionDeclares } from '../commun/modeles-vision.js';
import { fichiersVisionWindows, visionCs } from './vision.js';
import { OPTIM_CS, fichiersOptimWindows } from './optim.js';
import { SYMBOLIQUE_CS, fichiersSymboliqueWindows } from './symbolique.js';
import { utiliseHighs, utiliseOptim, utiliseOrTools } from '../../ri/optim.js';
import { utiliseSymbolique } from '../../ri/symbolique.js';
import { licencesTiercesHighs } from '../commun/optim-natif.js';
import { licencesTiercesOrTools } from '../commun/optim-ortools-natif.js';
import { licencesTiercesSymboliquePur } from '../commun/symbolique-licences.js';
import { PAQUET_RUNTIME_SON_WINDOWS, PAQUET_SON_WINDOWS, son3dCs } from './son3d.js';
import { emploieLeSon3d, lisezmoiSon3d, VERSION_MINIAUDIO } from '../commun/son-natif.js';
import { JOURNAL_CS } from '../commun/journal.js';
import { PERSISTANCE_CS } from './persistance.js';
import { XML_CS } from './xml.js';
/**
 * La cible Windows : un programme Humalis devient un projet .NET (C# et WPF), une
 * application native pour Windows 10 et 11, sans navigateur embarqué. Comme la cible
 * Apple écrit du Swift lisible, celle-ci écrit du C# lisible, qui se compile aussi sur
 * macOS et Linux (`dotnet build`), et se publie en un seul fichier .exe.
 */
import { JEUX_CS, cartesCs } from './jeux.js';
import { SALONS_CS } from './salons.js';
import { JEUX3D_CS, PAQUETS_3D_WINDOWS, dessins3dCs } from './jeux3d.js';
import { SEQUENCE_CS } from './sequence.js';
import { emploieCameraCinema } from '../commun/camera-cinema.js';
import { emploieLesSequences } from '../commun/sequence-calcul.js';
import { MESURES_CS, emploieLesMesures, filtrerMesures, filtrerEffetsMesures } from '../commun/mesures-scene.js';
import { emploieLeRenduRealiste, filtrerRealiste } from '../commun/rendu-realiste.js';
import { realisteCs } from './rendu-realiste.js';
import { emploieLaRefraction, emploieLeVent, emploieLesMatieresFines } from '../commun/rendu-r4.js';
import { emploieLaLumiereIndirecte, emploieLeSuiviDuSoleil, emploieLEau, emploieLesRayons, emploieLesReflets, emploieLeR3, filtrerAccroche } from '../commun/lumiere-indirecte.js';
import { emploieLesLumieresStudio } from '../commun/lumieres-studio.js';
import { NAVIGATION_CS } from '../commun/navigation3d.js';
import { PAQUET_PHYSIQUE_WINDOWS, PHYSIQUE_CS } from './physique.js';
import { emploieLaPhysique } from '../commun/physique-natif.js';
import { CMAKE_TEXTURES_WINDOWS, TEXTURES_CPP, TEXTURES_H, emploieDesTexturesKtx2 } from '../commun/textures-natif.js';
import { CARTE_CS } from './gpu.js';
import { avertissementsLiensVersUnFichier } from '../commun/liens-fichiers.js';
import { TACHES_CS } from './bibliotheque/taches.js';
import { utiliseTaches } from '../web/taches.js';
import { paquetWix, outilsDotnet, scriptPublierWindows, VERSION_WIX } from './installateur.js';
import { misesAJourNatives } from '../commun/mises-a-jour.js';
import { misesAJourCs, PAQUET_NETSPARKLE } from './mises-a-jour.js';
import { finitToujours, listesChangeesSurPlace } from '../../ri/actions.js';
import { refusDesEnvoisAuServeur } from '../commun/envois-serveur.js';
import { champsLibres, nomsDeLaSource } from '../commun/noms-de-champs.js';
import { camel as camelJson } from '../web/noms.js';
import { limitesCsharp } from '../commun/limites-natives.js';
import { limitesDesRoutes } from '../serveur/bornes.js';
import { HUMALIS_LIGNES_CS } from './lignes.js';
import { aDesReperes } from '../lignes-humalis.js';
import type { Diagnostic } from '../../analyse/erreurs.js';
import { cheminPropre, nomDeLaCopie, type InfoMedia } from '../../ri/medias.js';
import type { Application, Ecran, ThemeRI } from '../../ri/types.js';
import { contenuBinaire, octetsAEcrire } from '../binaire.js';
import { fichierDesStyles, FICHIER_DES_STYLES, parNumero, SEUIL_DES_STYLES } from '../commun/styles-par-numero.js';
import { partagerLesVariantes } from '../commun/variantes-partagees.js';
import { RESSOURCE_DES_STYLES, TABLE_DES_STYLES_CS, VARIANTES_CS } from './styles-par-numero.js';
import { TABLEAUX_CS, TABLEAUX_PAGE_CS } from './tableaux.js';
import { Ecrivain } from '../web/ecrivain.js';
import { COULEURS_CSS } from '../web/styles.js';
import { EcrivainActions, sourceCs } from './actions.js';
import { dessinCs, tableDesIconesCs } from './bibliotheque/dessin.js';
import { PEINDRE_DESSIN_CS } from './bibliotheque/peindre-dessin.js';
import { LICENCE_LIBWEBP, WEBP_CS } from './bibliotheque/webp.js';
import { placerDessinCs } from './bibliotheque/placer-dessin.js';
import { baseDuSite, fichiersDuCss, rapportDuDessin } from '../commun/base-du-dessin.js';
import { CssExact } from '../commun/css-exact.js';
import { INTERFACE_CS } from './bibliotheque/interface.js';
import { ADRESSE_EXTERNE_CS } from './bibliotheque/adresses.js';
import { CHAMPS_DE_LIGNES_CS, REACTIF_CS } from './bibliotheque/reactif.js';
import { sourceDeSession } from '../commun/donnees-comptes-web.js';
import { SERVEUR_CS, serveurCs } from './bibliotheque/serveur.js';
import { envoisSourcesCs, lecturesCsAvecEnvois, serveurCsAvecEnvois } from './envois-sources.js';
import { phrasesHorsLigne } from '../../ri/hors-ligne.js';
import { envoisCsAvecEtat, etatServeurCs, lecturesCsAvecEtat, serveurCsAvecEtat } from './etat-serveur.js';
import { lecturesFraichesCs, relitLaPage, systemeCsQuiRelit } from '../commun/relecture.js';
import { LECTURES_GARDEES_CS, preparationsCs, serveurCsAvecLectures } from './lectures-gardees.js';
import { emploieSonValeur } from '../commun/medias-sources.js';
import { DIRECT_CS } from './bibliotheque/temps-reel.js';
import { SYSTEME_CS } from './bibliotheque/systeme.js';
import { VALEURS_CS } from './bibliotheque/valeurs.js';
import { BORD_REGLABLE_CS } from './bibliotheque/bord.js';
import { ADRESSE_DATA_CS, SVG_CS } from './bibliotheque/svg.js';
import { iconesADessiner } from './icones.js';
import { libellesCaches } from './libelles-caches.js';
import { GRAPHIQUE_CS } from './bibliotheque/graphique.js';
import { GEOMETRIE_GRAPHIQUE_CS, GRAPHIQUE_DESSINE_CS } from './bibliotheque/graphique-dessine.js';
import { FICHIERS_CS } from './bibliotheque/fichiers.js';
import { ENREGISTREMENT_CS, RECADRAGE_CS } from './bibliotheque/captures.js';
import { sansCalculsFragiles } from '../../ri/calculs-de-bloc.js';
import { ondeMicroCs } from '../commun/onde-micro-natif.js';
import { dicteeCs, MOTEUR_DICTEE_CS } from './bibliotheque/dictee.js';
import { COLLAGE_CS } from './bibliotheque/collage.js';
import { ENREGISTREMENT_SANS_FENETRE_CS } from './bibliotheque/enregistrement.js';
import { emploieLesSuites } from '../commun/suites-recues.js';
import { SUITES_CS } from './bibliotheque/suites.js';
import { paroleCs } from './bibliotheque/parole.js';
import { avertissementModeleNatif, emploiDeLaParole, modeleDeTranscription } from '../commun/parole.js';
import type { TableModelesIa } from '../commun/ia-appareil.js';
import { emploieModeleGguf, emploieModeleOnnx } from '../commun/ia-natif.js';
import { fichiersWhisperWindows, licencesTiercesWhisperWindows } from '../commun/whisper-natif.js';
import { IA_SERVEUR_CS } from './ia-serveur.js';
import { agentsServeurCs } from './agents-serveur.js';
import { NOM_TELECHARGEMENT_CS, TELECHARGEMENT_BORNE_CS } from './telechargement.js';
import { fichiersLlamaWindows, fichiersOnnxWindows, iaAppareilCs, licencesTiercesIaWindows, utiliseIaAppareilWindows } from './ia-appareil.js';
import { agentsAppareilCs, conversationsIaCs, utiliseAgentsAppareilWindows } from './agents-appareil.js';
import { FLUX_BORNES_CS, NOM_FLUX_BORNES_CS } from './flux-bornes.js';
import { QR_CS } from './bibliotheque/qr.js';
import { LECTEUR_MEDIA_SOURCE_CS, MEDIAS_CS } from './bibliotheque/medias.js';
import { FORMES_CS, TOASTS_CS, ZONE_CS } from './bibliotheque/formes.js';
import { PAQUET_CS } from './bibliotheque/paquet.js';
import { imagesMagasin, manifesteMagasin } from './magasin.js';
import { captureErreursCs } from './capture-erreurs.js';
import { captureClient } from '../capture-erreurs.js';
import { formesWindows, type FormesWindows } from './formes.js';
import { donneesComptesWindows, lisezmoiDonneesComptes, VERSION_SQLITE, type DonneesComptesWindows } from './donnees-comptes.js';
import { bibliothequeEnLangues, chaineCs, cleJson, commentaireCs, nomApplication, nomCs, nomMethode } from './noms.js';
import { GenerateurBloc, classeDe, quatreEspaces, type ContexteWindows } from './page.js';
import { familleCs, reglesDeClasses, styleDesDeclarations } from './styles.js';
import { ExpressionsCs, type Lieu } from './valeurs.js';
import { lireVueNatifCs, type VueNatifCs } from './natifs.js';
import { langueDuStyle, stylesXamlDu } from '../commun/styles-natifs.js';
import { avecSonsSuivisCs, SONS_CS, VOIX_CS, VOIX_SON_CS } from './voix.js';
import { suitLesFils, suitLesSons } from '../commun/voix-web.js';
import { PAQUETS_REUNION_WINDOWS, REUNION_CS } from './bibliotheque/reunion.js';
import { CHARGEMENT_NATIF_CS } from './chargement-natif.js';
import { copieDllMsbuild, nomsDllWindows, type MoteurWindows } from './dll-pretes.js';

export const MARQUE_WINDOWS = '.humalis-windows';

/** La version de .NET visée : une version suivie longtemps (LTS). */
export const DOTNET = 'net10.0-windows';
/** Avec les notifications de Windows 10 (API WinRT) : le SDK de Windows 10 2004, et Windows 10 1809 au moins. */
export const DOTNET_WINRT = 'net10.0-windows10.0.19041.0';

export interface OptionsWindows {
  /** Le nom du projet, tiré du fichier Humalis (« boutique »). */
  nom: string;
  /** Les fichiers de police du thème (« police … depuis »), en base 64. */
  polices?: Map<string, string>;
  /** Les fichiers de données lus par les pages (« lire tableau "ventes.csv" »), copiés à côté de l'application. */
  donneesTableaux?: ReadonlyMap<string, Buffer>;
  source: string;
  /** L'adresse du serveur que l'application appelle. */
  serveur?: string;
  /** La clé publique des mises à jour (« mises-a-jour.pub », à côté du fichier principal). */
  cleMisesAJour?: string;
  /** Option « --mesurer » : active le bandeau et les compteurs sur toutes les scènes. */
  mesurer?: boolean;
  /** Le dossier des données sur l'appareil (« dev.exemple.boutique »). */
  identifiant?: string;
  /** Le contenu des fichiers CSS du projet. */
  fichiersStyle?: Map<string, string>;
  medias?: Map<string, InfoMedia>;
  /** L’icône du logo, au format ICO et en base 64. */
  icone?: string;
  /** Les vues C# écrites à la main (« sur windows "Carte.cs" »), par nom de composant : leur fichier. */
  natifs?: Map<string, { nom: string; contenu: string }>;
  /** Les sources du transcodeur Basis Universal (textures .ktx2), recopiées dans Natif/textures ; lues par la commande. */
  basis?: ReadonlyMap<string, string>;
  /** Réglages `humalis.modeles.json` des modèles IA et de transcription sur l'appareil. */
  modelesIa?: TableModelesIa;
  /** Les modèles ONNX de « objets dans … », vérifiés, par leur nom dans l'application (voir commun/modeles-vision.ts). */
  modelesVision?: ReadonlyMap<string, Buffer>;
  /** Autorise `http://localhost` / `127.0.0.1` pour le téléchargement local des modèles pendant les essais. */
  serveurLocal?: boolean;
  /** Vrai quand la commande lie whisper.cpp v1.9.6 au projet Windows pour « transcrire ». */
  whisperWindows?: boolean;
  /** HUMALIS_DLL_WINDOWS=a-la-main : les DLL natives sont construites par celui qui publie, avec les CMakeLists.txt du projet. */
  dllALaMain?: boolean;
}

const LARGEURS: Record<ThemeRI['largeur'], number> = { etroite: 576, normale: 768, large: 1152, pleine: 1600 };

/** Ce qui n'a pas d'équivalent ici : la compilation le dit, plutôt que de produire quelque chose de faux. */
function verifier(application: Application, options: OptionsWindows): { diagnostics: Diagnostic[]; natifs: Map<string, VueNatifCs> } {
  const d: Diagnostic[] = [];
  // « envoyer fichier … vers "tomes" » vers le serveur du projet : pas encore envoyé par l'application native.
  d.push(...refusDesEnvoisAuServeur(application, 'Windows'));
  // « lien … vers "/images/logo.svg" » : sans l'adresse du site, le fichier s'ouvre sur le serveur.
  d.push(...avertissementsLiensVersUnFichier(application, 'Windows'));
  d.push(...refusDImprimer(application, 'Windows'));
  const natifs = new Map<string, VueNatifCs>();
  const refuser = (ligne: number, message: string) => d.push({ gravite: 'erreur', ligne, message });
  for (const c of application.composantsExternes) {
    if (c.windows === undefined) {
      refuser(c.ligne, `le composant « ${c.nom} » n'a pas de vue C# pour Windows, qui n'a pas de navigateur : ajoutez « sur windows "./natif/${c.nom}.cs" » à sa ligne « utiliser ${c.module ? 'module' : 'composant'} », ou écrivez-le en Humalis (« composant "${c.nom}" : »).`);
      continue;
    }
    const fichier = options.natifs?.get(c.nom);
    if (!fichier) continue; // lu par la commande ; absent dans un essai sans fichier
    const vue = lireVueNatifCs(c.nom, fichier.contenu);
    if (typeof vue === 'string') refuser(c.ligne, `${c.windows} : ${vue}`);
    else natifs.set(c.nom, vue);
  }
  for (const s of application.sources) {
    if (s.passerelle) refuser(application.ecrans[0]?.ligne ?? 1, `La source « ${s.nom} » passe par la passerelle du serveur (jeton secret) : ce n'est pas encore possible sur Windows.`);
  }
  return { diagnostics: d, natifs };
}

function couleursCs(theme: ThemeRI | undefined): { code: string; noms: Set<string> } {
  const couleurs = new Map(Object.entries(COULEURS_CSS));
  for (const c of theme?.couleurs ?? []) couleurs.set(c.nom, { clair: c.clair, sombre: c.sombre, encreClair: c.encreClair, encreSombre: c.encreSombre });
  const e = new Ecrivain();
  e.ligne('// Produit par Humalis : les couleurs, en clair et en sombre.');
  e.ligne('using System.Windows.Media;');
  e.ligne('using Humalis;');
  e.ligne();
  e.ligne('namespace Humalis;');
  e.ligne();
  e.ligne('public static class Couleurs');
  e.ligne('{');
  e.indenter(() => {
    for (const [nom, c] of couleurs) {
      const cs = nomMethode(nom);
      e.ligne(`public static Brush ${cs} => Apparence.Choisir(${chaineCs(c.clair)}, ${chaineCs(c.sombre)});`);
      e.ligne(`public static Brush Encre${cs} => Apparence.Choisir(${chaineCs(c.encreClair)}, ${chaineCs(c.encreSombre)});`);
    }
  });
  e.ligne('}');
  return { code: e.texte(), noms: new Set(couleurs.keys()) };
}

/** Les styles nommés : « style "carte" : » et les règles CSS qui visent une seule classe. */
/** Le CSS du projet qui vaut pour Windows : celui des pages, puis ses feuilles. */
function cssDeWindows(application: Application, options: Pick<OptionsWindows, 'fichiersStyle'>): string[] {
  const textes = [...application.css];
  for (const f of application.fichiersStyle) {
    // « utiliser style "windows.css" sur windows » : la feuille propre à Windows (le tri par plateforme est déjà fait).
    if (f.plateforme !== undefined && !['application', 'windows'].includes(f.plateforme)) continue;
    if (langueDuStyle(f.chemin) !== 'css') continue; // un dictionnaire XAML : recopié tel quel, pas traduit
    const contenu = options.fichiersStyle?.get(f.chemin);
    if (contenu !== undefined) textes.push(contenu);
  }
  return textes;
}

/** Les polices livrées avec le projet (« police texte "Geist" depuis "./geist.ttf" ») : WPF lit les .ttf et les .otf. */
function policesLivrees(application: Application, options: OptionsWindows, diagnostics: Diagnostic[]): { fichiers: Map<string, string>; noms: Map<string, string> } {
  const fichiers = new Map<string, string>(), noms = new Map<string, string>();
  const lues: { nom: string; famille: string; fichier: string }[] = [];
  for (const p of application.theme?.polices ?? []) {
    const contenu = p.fichier === undefined ? undefined : options.polices?.get(p.fichier);
    if (p.fichier === undefined || contenu === undefined) continue;
    const famille = /\.(ttf|otf)$/i.test(p.fichier) ? familleDeLaPolice(octetsAEcrire(contenuBinaire(contenu)) as Uint8Array) : undefined;
    if (famille === undefined) {
      diagnostics.push({ gravite: 'avertissement', ligne: 1, message: `la police « ${p.fichier} » n'est pas chargée sur Windows, qui lit les fichiers .ttf et .otf : la police du système est utilisée à la place.` });
      continue;
    }
    const fichier = p.fichier.split(/[\\/]/).pop()!.replace(/[^A-Za-z0-9._-]/g, '_');
    fichiers.set(`Ressources/polices/${fichier}`, contenuBinaire(contenu));
    lues.push({ nom: p.nom.toLowerCase(), famille, fichier });
  }
  // Deux noms du thème pour des fichiers d'une même famille : chacun désigne le sien. Un nom à plusieurs graisses, la famille.
  for (const { nom, famille, fichier } of lues) {
    const partagee = lues.some((l) => l.famille === famille && l.nom !== nom), seul = lues.every((l) => l.nom !== nom || l.fichier === fichier);
    noms.set(nom, `${partagee && seul ? fichier : ''}#${famille}`);
  }
  return { fichiers, noms };
}

function stylesCs(application: Application, options: OptionsWindows, couleurs: Set<string>, diagnostics: Diagnostic[], polices: ReadonlyMap<string, string>): { code: string; noms: Set<string>; ignorees: string[] } {
  const declarations = new Map<string, [string, string][]>();
  let autres = 0;
  const textes = cssDeWindows(application, options);
  for (const css of textes) {
    const lu = reglesDeClasses(css);
    autres += lu.autres;
    for (const r of lu.regles) declarations.set(r.classe, [...(declarations.get(r.classe) ?? []), ...r.declarations]);
  }
  // « style "carte" : » écrit en Humalis : ses déclarations, déjà lues.
  for (const s of application.stylesHumalis ?? []) declarations.set(s.nom, s.declarations);

  const e = new Ecrivain();
  e.ligne('// Produit par Humalis : les styles nommés (« avec style "carte" »).');
  e.ligne('using System;');
  e.ligne('using System.Windows;');
  e.ligne('using System.Windows.Media;');
  e.ligne();
  e.ligne('namespace Humalis;');
  e.ligne();
  e.ligne('public static class Styles');
  e.ligne('{');
  const ignorees: string[] = [];
  const noms = new Set<string>();
  e.indenter(() => {
    e.ligne('/// <summary>Le bloc « carte » : un cadre sur le fond des cartes de Windows.</summary>');
    e.ligne('public static StyleHumalis CarteHumalis => new() { Fond = Apparence.FondCarte, CouleurBordure = Apparence.BordureCarte, Bordure = new Thickness(1), Arrondi = 8, Remplissage = new Thickness(16), Pleine = true };');
    for (const [nom, liste] of declarations) {
      const { proprietes, ignorees: perdues } = styleDesDeclarations(liste, couleurs, polices);
      ignorees.push(...perdues.map((p) => `.${nom} { ${p} }`));
      const cs = nomMethode(nom);
      if (cs === 'CarteHumalis') continue;
      noms.add(nom);
      e.ligne(`public static StyleHumalis ${cs} => new() { ${proprietes.join(', ')} };`);
    }
  });
  e.ligne('}');
  // Quand toutes les pages sont dessinées, leur CSS est lu en entier ailleurs (DESSIN-SUR-WINDOWS.md).
  if ((ignorees.length > 0 || autres > 0) && !application.ecrans.every((x) => x.dessin)) {
    const exemples = ignorees.slice(0, 5).join(' ; ');
    diagnostics.push({
      gravite: 'avertissement',
      ligne: 1,
      message: `Le CSS du projet est traduit en partie sur Windows : ${ignorees.length} déclaration(s) sans équivalent${exemples ? ` (${exemples}${ignorees.length > 5 ? ' …' : ''})` : ''}${autres > 0 ? `, et ${autres} règle(s) qui ne visent pas une seule classe` : ''}. La liste complète est dans CSS-SUR-WINDOWS.md.`,
    });
  }
  return { code: e.texte(), noms, ignorees };
}

/** Le CSS des pages « dessinee pour », prêt à être résolu élément par élément ; undefined s'il n'y en a aucune. */
function cssDesPagesDessinees(application: Application, options: OptionsWindows): CssExact | undefined {
  if (!application.ecrans.some((e) => e.dessin)) return undefined;
  const feuilles = application.fichiersStyle.filter((f) => langueDuStyle(f.chemin) === 'css').flatMap((f) => (options.fichiersStyle?.has(f.chemin) ? [{ css: options.fichiersStyle.get(f.chemin)! }] : []));
  const css = new CssExact([...application.css.map((c) => ({ css: c })), ...feuilles], new Set((application.theme?.polices ?? []).map((p) => p.nom)), baseDuSite(application), fichiersDuCss(options.medias, (chemin) => chemin));
  for (const c of application.composants) if (!application.composantsExternes.some((x) => x.nom === c.nom)) css.composants.set(c.nom, c);
  css.fenetreLibre = application.ecrans.some((e) => e.dessin?.pleine);
  css.partagees = new Set(application.partages.map((p) => p.nom));
  css.imprime = imprimeUnePage(application);
  return css;
}

/** La question oui ou non et les messages, dessinés comme sur le site : le style de chaque partie. */
function systemeDessine(application: Application, css: CssExact): string {
  const dessin = application.ecrans.find((e) => e.dessin)!.dessin!;
  const lignes = [...css.systeme(dessin, 'windows')].map(([cle, code]) => `        ${chaineCs(cle)} => ${code.replaceAll('varianteHumalis(', 'Dessin.varianteHumalis(')},`);
  return `\npublic static class StylesSysteme\n{\n    public static StyleDessine De(string partie) => partie switch\n    {\n${lignes.join('\n')}\n        _ => StyleDessine.Racine,\n    };\n}\n`;
}

/** Les fonctions écrites en haut du fichier : des calculs, en méthodes statiques. */
function fonctionsCs(application: Application, partages: Map<string, Lieu>, diagnostics: Diagnostic[]): string {
  const e = new Ecrivain();
  e.ligne('// Produit par Humalis : les fonctions écrites en haut du fichier.');
  e.ligne('using System;');
  e.ligne('using System.Collections.Generic;');
  e.ligne('using System.Linq;');
  e.ligne('using System.Threading.Tasks;');
  e.ligne('using Humalis;');
  e.ligne();
  e.ligne('namespace Humalis;');
  e.ligne();
  e.ligne('public static class Fonctions');
  e.ligne('{');
  const fonctions = fonctionsConnues(application);
  // Dans un projet qui lance des tâches, chaque fonction reçoit la tâche en cours en dernier (Taches.cs).
  const avecTaches = utiliseTaches(application);
  e.indenter(() => {
    for (const f of application.fonctions) {
      let ligne = f.ligne;
      const refuser = (quoi: string) => {
        const message = `${quoi} n'existe pas encore dans une fonction sur la cible Windows : écrivez-la dans un événement de la page.`;
        if (!diagnostics.some((d) => d.ligne === ligne && d.message === message)) diagnostics.push({ gravite: 'erreur', ligne, message });
      };
      const variables = new Map(partages);
      for (const p of f.parametres) variables.set(p.nom, { lire: nomCs(p.nom), locale: nomCs(p.nom) });
      const enPlace = listesChangeesSurPlace(f.parametres.map((p) => p.nom), f.corps);
      // « (nombre entier) » : un long (long?) dans la signature, converti par celui qui appelle ; une liste d'entiers
      // reste une Liste (de long) ; un paramètre que la fonction change reste souple.
      const natifs = signatureNative(f);
      const typeParametre = (nom: string) => ({ entier: 'long', entierOuRien: 'long?' } as Record<string, string>)[natifs.get(nom) ?? ''] ?? 'object?';
      const x = new ExpressionsCs({ variables, champs: new Map(), fonctions, enPlace, entiers: entiersDuCorps(natifs) }, (quoi) => refuser(quoi));
      // Une fonction qui attend : « async Task<object?> », et la tâche en cours en dernier paramètre.
      x.tache = f.attend ? 'tacheHumalis' : undefined;
      const avertir = (message: string, ici = ligne) => { if (!diagnostics.some((d) => d.ligne === ici && d.message === message)) diagnostics.push({ gravite: 'avertissement', ligne: ici, message }); };
      const actions = new EcrivainActions({ x, refuser, avertir, etatsRequetes: new Set(), fenetres: new Set(), dansUnePage: false, retourEntier: retourEntier(f) });
      e.ligne(`/// <summary>« fonction ${commentaireCs(f.nom)} » (ligne ${f.ligne}).</summary>`);
      const rendLong = rendEntierNatif(f);
      const retourCs = f.suite ? 'IEnumerable<object?>' : f.attend ? 'async Task<object?>' : rendLong ? 'long' : 'object?';
      e.ligne(`public static ${retourCs} ${nomMethode(f.nom)}(${[...f.parametres.map((p) => `${typeParametre(p.nom)} ${nomCs(p.nom)}`), ...(f.suite ? [] : avecTaches ? ['TacheHumalis? tacheHumalis = null'] : f.attend ? ['object? tacheHumalis = null'] : [])].join(', ')})`);
      e.ligne('{');
      e.indenter(() => {
        ligne = f.ligne;
        // Une liste reçue que la fonction change sur place est d'abord recopiée : celle de l'appelant ne bouge pas.
        for (const p of f.parametres) if (enPlace.has(p.nom)) e.ligne(`${nomCs(p.nom)} = V.Copie(${nomCs(p.nom)});`);
        for (const p of f.parametres) if (p.type.genre === 'nombre' && p.type.bornes) e.ligne(`V.Bornes(${nomCs(p.nom)}, ${p.type.bornes.min}d, ${p.type.bornes.max}d, ${chaineCs(`la fonction « ${f.nom} » attend pour « ${p.nom} »`)});`);
        actions.ecrire(e, f.corps);
        if (f.suite) e.ligne('yield break;');
        // Une fonction qui rend un long et dont un chemin finit sans « rendre » : l'erreur le dit (jamais « null »).
        else if (!finitToujours(f.corps)) e.ligne(rendLong ? `throw new InvalidOperationException(${chaineCs(`la fonction « ${f.nom} » doit rendre un nombre entier ; elle a fini sans rien rendre.`)});` : 'return null;');
      });
      e.ligne('}');
      e.ligne();
    }
  });
  e.ligne('}');
  return e.texte();
}

function sourcesCs(application: Application): string {
  const e = new Ecrivain();
  e.ligne('// Produit par Humalis : les API existantes (« source "…" : »).');
  e.ligne('namespace Humalis;');
  e.ligne();
  e.ligne('public static class Sources');
  e.ligne('{');
  e.indenter(() => {
    for (const s of application.sources) {
      const args = [chaineCs(s.nom), chaineCs(s.adresse)];
      if (s.session) args.push('Session: true');
      if (s.enveloppe) args.push(`Enveloppe: ${chaineCs(s.enveloppe)}`);
      if (s.erreurDans) args.push(`ErreurDans: ${chaineCs(s.erreurDans)}`);
      if (s.entetes.length) args.push(`Entetes: new[] { ${s.entetes.map((h) => `(${chaineCs(h.nom)}, ${chaineCs(h.valeur)})`).join(', ')} }`);
      if (s.jetonPublic) {
        args.push(`Jeton: ${chaineCs(s.jetonPublic.valeur)}`);
        const place = s.jetonPublic.place;
        args.push(`PlaceJeton: ${chaineCs(place.genre === 'autorisation' ? 'autorisation' : `${place.genre}:${place.nom}`)}`);
      }
      if (s.essais) args.push(`Essais: ${s.essais}`);
      if (s.delai) args.push(`Delai: ${s.delai * 1000}`);
      const noms = nomsDeLaSource(application, s, cleJson);
      if (noms.length) args.push(`Noms: new NomsDeSource(${noms.map(([api, interne]) => `(${chaineCs(api)}, ${chaineCs(interne)})`).join(', ')})${champsLibres(s).length ? `.Libres(${champsLibres(s).map(chaineCs).join(', ')})` : ''}`);
      e.ligne(`public static readonly Source ${sourceCs(s.nom).slice('Sources.'.length)} = new(${args.join(', ')});`);
    }
  });
  e.ligne('}');
  return e.texte();
}

function partagesCs(application: Application, partages: Map<string, Lieu>): string {
  const e = new Ecrivain();
  e.ligne('// Produit par Humalis : les variables partagées entre les pages (« avec partagee »).');
  e.ligne('using System;');
  e.ligne('using System.Collections.Generic;');
  e.ligne('using Humalis;');
  e.ligne();
  e.ligne('namespace Humalis;');
  e.ligne();
  e.ligne('public static class Partage');
  e.ligne('{');
  const x = new ExpressionsCs({ variables: partages, champs: new Map(), fonctions: fonctionsConnues(application) }, () => {});
  e.indenter(() => {
    for (const p of application.partages) {
      const depart = p.facultatif ? '(object?)null' : x.expr(p.initiale);
      const signal = p.memorisee ? `Memoire.Garder(${chaineCs(`partage.${p.nom}`)}, ${depart}${p.secret ? ', secret: true' : ''})` : `new Signal(${depart})`;
      e.ligne(`public static readonly Signal ${nomCs(p.nom)} = ${signal};`);
    }
    // La session est finie : ce qui a été lu sur le serveur reprend sa valeur de départ (rien ne reste à l'écran de connexion).
    const privees = application.partages.filter((p) => partagesDuServeur(application).has(p.nom));
    // Quelqu'un est parti : ce qu'il avait rempli lui-même aussi.
    const personnelles = aUneConnexion(application) ? application.partages.filter((p) => partagesDeLaPersonne(application).has(p.nom)) : [];
    if (privees.length || personnelles.length) e.ligne(`static Partage() { ${privees.length ? 'Session.SessionFermee += OublierDonneesDuServeur; ' : ''}${personnelles.length ? 'Session.PersonnePartie += OublierLaPersonne; ' : ''}}`);
    if (personnelles.length) {
      e.ligne('public static void OublierLaPersonne()');
      e.ligne('{');
      e.indenter(() => { for (const p of personnelles) e.ligne(`${nomCs(p.nom)}.Ecrire(${p.facultatif ? '(object?)null' : x.expr(p.initiale)});`); });
      e.ligne('}');
    }
    if (privees.length) {
      e.ligne('public static void OublierDonneesDuServeur()');
      e.ligne('{');
      e.indenter(() => { for (const p of privees) e.ligne(`${nomCs(p.nom)}.Ecrire(${p.facultatif ? '(object?)null' : x.expr(p.initiale)});`); });
      e.ligne('}');
    }
  });
  e.ligne('}');
  return e.texte();
}

const CONSTRUCTION_TEXTURES = `  <!-- Le transcodeur KTX2 accompagne l'exécutable, même à la publication. -->
  <Target Name="PreparerTexturesHumalis" Condition="$([MSBuild]::IsOSPlatform('Windows'))">
    <PropertyGroup>
      <CibleTexturesHumalis>$(RuntimeIdentifier)</CibleTexturesHumalis>
      <CibleTexturesHumalis Condition="'$(CibleTexturesHumalis)' == ''">$(DefaultAppHostRuntimeIdentifier)</CibleTexturesHumalis>
      <CibleTexturesHumalis Condition="'$(CibleTexturesHumalis)' == ''">$(NETCoreSdkRuntimeIdentifier)</CibleTexturesHumalis>
      <ArchitectureTexturesHumalis Condition="'$(CibleTexturesHumalis)' == 'win-x64'">x64</ArchitectureTexturesHumalis>
      <ArchitectureTexturesHumalis Condition="'$(CibleTexturesHumalis)' == 'win-arm64'">ARM64</ArchitectureTexturesHumalis>
      <DossierTexturesHumalis>$([MSBuild]::NormalizeDirectory('$(MSBuildProjectDirectory)', '$(IntermediateOutputPath)', 'textures-$(ArchitectureTexturesHumalis)'))</DossierTexturesHumalis>
      <DllTexturesHumalis>$(DossierTexturesHumalis)Release/textures_humalis.dll</DllTexturesHumalis>
    </PropertyGroup>
    <Error Condition="'$(ArchitectureTexturesHumalis)' == ''" Text="Textures KTX2 : choisissez une cible Windows x64 ou ARM64 (win-x64 ou win-arm64)." />
    <ItemGroup>
      <SourcesTexturesHumalis Include="Natif/textures/**/*" />
    </ItemGroup>
    <MakeDir Directories="$(DossierTexturesHumalis)" />
    <WriteLinesToFile File="$(DossierTexturesHumalis)sources.txt" Lines="@(SourcesTexturesHumalis)" Overwrite="true" WriteOnlyWhenDifferent="true" />
  </Target>
  <Target Name="ConstruireTexturesHumalis" DependsOnTargets="PreparerTexturesHumalis"
          Condition="$([MSBuild]::IsOSPlatform('Windows'))"
          Inputs="@(SourcesTexturesHumalis);$(DossierTexturesHumalis)sources.txt;$(MSBuildProjectFullPath)"
          Outputs="$(DllTexturesHumalis);$(DossierTexturesHumalis)construit">
    <Delete Files="$(DossierTexturesHumalis)construit" />
    <Exec Command="cmake --version" IgnoreExitCode="true" IgnoreStandardErrorWarningFormat="true">
      <Output TaskParameter="ExitCode" PropertyName="ResultatCMake" />
    </Exec>
    <Error Condition="'$(ResultatCMake)' != '0'" Text="Textures KTX2 : installez CMake et ajoutez-le au PATH." />
    <Exec Command="cmake -S &quot;$(MSBuildProjectDirectory)/Natif/textures&quot; -B &quot;$(DossierTexturesHumalis).&quot; -A $(ArchitectureTexturesHumalis)" IgnoreExitCode="true" IgnoreStandardErrorWarningFormat="true">
      <Output TaskParameter="ExitCode" PropertyName="ResultatCMake" />
    </Exec>
    <Error Condition="'$(ResultatCMake)' != '0'" Text="Textures KTX2 : échec de la configuration CMake. Installez les outils de construction C++ de Visual Studio, le SDK Windows et le compilateur $(ArchitectureTexturesHumalis). Utilisez une version de CMake compatible avec votre version de Visual Studio." />
    <Exec Command="cmake --build &quot;$(DossierTexturesHumalis).&quot; --config Release" IgnoreExitCode="true" IgnoreStandardErrorWarningFormat="true">
      <Output TaskParameter="ExitCode" PropertyName="ResultatCMake" />
    </Exec>
    <Error Condition="'$(ResultatCMake)' != '0' Or !Exists('$(DllTexturesHumalis)')" Text="Textures KTX2 : CMake n'a pas construit textures_humalis.dll. Vérifiez les erreurs ci-dessus et l'installation des outils de construction C++ de Visual Studio pour $(ArchitectureTexturesHumalis)." />
    <Touch Files="$(DllTexturesHumalis);$(DossierTexturesHumalis)construit" AlwaysCreate="true" />
  </Target>
  <Target Name="InclureTexturesHumalis" BeforeTargets="PrepareForBuild;AssignTargetPaths"
          Condition="'$(DesignTimeBuild)' != 'true'"
          DependsOnTargets="ConstruireTexturesHumalis">
    <Message Condition="!$([MSBuild]::IsOSPlatform('Windows'))" Importance="high" Text="Textures KTX2 : construction native ignorée hors Windows." />
    <ItemGroup Condition="$([MSBuild]::IsOSPlatform('Windows'))">
      <None Include="$(DllTexturesHumalis)">
        <Link>textures_humalis.dll</Link>
        <CopyToOutputDirectory>PreserveNewest</CopyToOutputDirectory>
        <CopyToPublishDirectory>PreserveNewest</CopyToPublishDirectory>
        <ExcludeFromSingleFile>true</ExcludeFromSingleFile>
      </None>
    </ItemGroup>
  </Target>
`;

function csproj(nom: string, application: Application, aDesRessources: boolean, formes?: FormesWindows, winrt = false, donnees?: DonneesComptesWindows, reunion = false, avecKtx2 = false, icone = false, copieDll = '', misesAJour = false): string {
  const physique = emploieLaPhysique(application);
  const matrices = utiliseMatrices(application);
  const troisD = JSON.stringify(application.ecrans).includes('"troisD":true');
  const son3d = troisD && emploieLeSon3d(application);
  return `<Project Sdk="Microsoft.NET.Sdk">
  <!-- Produit par Humalis depuis ${commentaireXml(nom)} : une application WPF pour Windows 10 et 11. -->
  <PropertyGroup>
    <OutputType>WinExe</OutputType>
    <TargetFramework>${formes?.toasts || winrt ? DOTNET_WINRT : DOTNET}</TargetFramework>${formes?.toasts || winrt ? `
    <SupportedOSPlatformVersion>10.0.17763.0</SupportedOSPlatformVersion>` : ''}
    <UseWPF>true</UseWPF>${formes?.zone ? `
    <!-- La zone de notification (NotifyIcon) vient de Windows Forms. -->
    <UseWindowsForms>true</UseWindowsForms>` : ''}
    <!-- Se compile aussi depuis macOS ou Linux (dotnet build). -->
    <EnableWindowsTargeting>true</EnableWindowsTargeting>
    <Nullable>enable</Nullable>
    <ImplicitUsings>disable</ImplicitUsings>
    <LangVersion>latest</LangVersion>
    <AssemblyName>${nomApplication(nom)}</AssemblyName>
    <RootNamespace>${nomApplication(nom)}</RootNamespace>
    <Product>${echapperXml(application.site?.nom ?? nom)}</Product>${application.site?.version !== undefined ? `
    <Version>${echapperXml(application.site.version)}</Version>` : ''}
    <ApplicationManifest>app.manifest</ApplicationManifest>${icone ? `
    <ApplicationIcon>${FICHIER_ICONE_WINDOWS}</ApplicationIcon>` : ''}
    <!-- Le thème Fluent de Windows 11 est encore marqué « à l'essai » par .NET. -->
    <NoWarn>$(NoWarn);WPF0001;CS1998;WFO0003</NoWarn>
    <!-- Le PDB dans l'application, même publiée : les piles d'exceptions nomment les lignes Humalis (#line). -->
    <DebugType>embedded</DebugType>
    <!-- Les lignes suffisent : dans un dépôt Git, .NET recopierait sinon les fichiers .humalis et l'adresse du dépôt dans l'application. -->
    <EnableSourceLink>false</EnableSourceLink>
    <EmbedUntrackedSources>false</EmbedUntrackedSources>${son3d ? `
    <!-- Le son 3d (miniaudio) : ses voix et sa réverbération sont en mémoire native. -->
    <AllowUnsafeBlocks>true</AllowUnsafeBlocks>` : ''}
  </PropertyGroup>
  <!-- Publication (dotnet publish -r win-x64) : ${avecKtx2 || copieDll ? (copieDll ? 'le .exe contient .NET et reste à côté de ses bibliothèques natives.' : 'le .exe contient .NET et reste à côté de la DLL de textures.') : 'un seul fichier .exe, avec .NET dedans (rien à installer).'} -->
  <PropertyGroup Condition="'$(RuntimeIdentifier)' != ''">
    <SelfContained>true</SelfContained>
    <PublishSingleFile>true</PublishSingleFile>
    <IncludeNativeLibrariesForSelfExtract>true</IncludeNativeLibrariesForSelfExtract>
    <EnableCompressionInSingleFile>true</EnableCompressionInSingleFile>
    <!-- Les messages de .NET, dans les langues de l'application seulement : il les apporte en treize langues. -->
    <SatelliteResourceLanguages>${[...new Set([...(application.langues ?? []).map((l) => l.code), 'fr', 'en'])].map(echapperXml).join(';')}</SatelliteResourceLanguages>
  </PropertyGroup>
  <ItemGroup>
    <AssemblyMetadata Include="Generator" Value="${echapperXml(SIGNATURE_HUMALIS)}" />
  </ItemGroup>
${aDesRessources ? `  <ItemGroup>
    <Resource Include="Ressources\\**\\*" />
  </ItemGroup>
` : ''}${application.paquetsWindows?.length ? `  <!-- « paquet windows » : les bibliothèques NuGet des vues C# écrites à la main. -->
  <ItemGroup>
${application.paquetsWindows.map((p) => `    <PackageReference Include="${echapperXml(p.nom)}" Version="${echapperXml(p.version)}" />`).join('\n')}
  </ItemGroup>
` : ''}${reunion ? `  <!-- Les réunions : LiveKit (sa bibliothèque native pour x64 et ARM64 vient avec le paquet), le son par winmm. -->
  <ItemGroup>
${PAQUETS_REUNION_WINDOWS.map((p) => `    <PackageReference Include="${p.nom}" Version="${p.version}" />`).join('\n')}
  </ItemGroup>
` : ''}${troisD ? `  <!-- La 3d : Direct3D 11 par Vortice (licence MIT), seulement quand une page a une scène 3d. -->
  <ItemGroup>
${PAQUETS_3D_WINDOWS.map((p) => `    <PackageReference Include="${p.nom}" Version="${p.version}" />`).join('\n')}${physique ? `\n    <!-- La physique des jeux : Jolt par JoltPhysicsSharp (licence MIT). -->\n    <PackageReference Include="${PAQUET_PHYSIQUE_WINDOWS.nom}" Version="${PAQUET_PHYSIQUE_WINDOWS.version}" />` : ''}${son3d ? `\n    <!-- Le son 3d : miniaudio ${VERSION_MINIAUDIO} déjà compilé, par Hexa.NET.MiniAudio (licence MIT) ; versions exactes. -->\n    <PackageReference Include="${PAQUET_SON_WINDOWS.nom}" Version="[${PAQUET_SON_WINDOWS.version}]" />\n    <PackageReference Include="${PAQUET_RUNTIME_SON_WINDOWS.nom}" Version="[${PAQUET_RUNTIME_SON_WINDOWS.version}]" />` : ''}
  </ItemGroup>
` : ''}${donnees?.sqlite ? `  <!-- « donnee locale » : une base SQLite sur l'appareil. -->
  <ItemGroup>
    <PackageReference Include="Microsoft.Data.Sqlite" Version="${VERSION_SQLITE}" />
  </ItemGroup>
` : ''}${misesAJour ? `  <!-- « mises a jour depuis » : NetSparkle (licence MIT) vérifie et installe les nouvelles versions. -->
  <ItemGroup>
    <PackageReference Include="${PAQUET_NETSPARKLE.nom}" Version="${PAQUET_NETSPARKLE.version}" />
  </ItemGroup>
` : ''}${matrices ? `  <!-- Le calcul matriciel : Math.NET Numerics (licence MIT), ajouté uniquement si le programme utilise des matrices. -->
  <ItemGroup>
    <PackageReference Include="MathNet.Numerics" Version="5.0.0" />
  </ItemGroup>
` : ''}${avecKtx2 ? CONSTRUCTION_TEXTURES : ''}${copieDll}</Project>
`;
}

const echapperXml = (t: string) => t.replace(/[\r\n\0]/g, ' ').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const commentaireXml = (t: string) => t.replace(/[\r\n\0<>]/g, ' ').replace(/--+/g, '-');

const MANIFESTE = `<?xml version="1.0" encoding="utf-8"?>
<!-- Produit par Humalis : Windows 10 et 11, et un affichage net sur chaque écran. -->
<assembly manifestVersion="1.0" xmlns="urn:schemas-microsoft-com:asm.v1">
  <assemblyIdentity version="1.0.0.0" name="Humalis.Application"/>
  <compatibility xmlns="urn:schemas-microsoft-com:compatibility.v1">
    <application>
      <supportedOS Id="{8e0f7a12-bfb3-4fe8-b9a5-48fd50a15a9a}" />
    </application>
  </compatibility>
  <application xmlns="urn:schemas-microsoft-com:asm.v3">
    <windowsSettings>
      <dpiAware xmlns="http://schemas.microsoft.com/SMI/2005/WindowsSettings">true/pm</dpiAware>
      <dpiAwareness xmlns="http://schemas.microsoft.com/SMI/2016/WindowsSettings">PerMonitorV2</dpiAwareness>
      <longPathAware xmlns="http://schemas.microsoft.com/SMI/2016/WindowsSettings">true</longPathAware>
    </windowsSettings>
  </application>
</assembly>
`;

/** Les sources de l'enveloppe de chaque moteur dans le projet, et ce que son CMake attend pour le trouver. */
const A_LA_MAIN: Record<MoteurWindows, string> = {
  optim: '`natif/optim` (HiGHS : `HIGHS_DIR` ou `HUMALIS_HIGHS_C`)',
  ortools: '`natif/optim` (OR-Tools : `ortools_DIR` ou `HUMALIS_ORTOOLS_C`)',
  symbolique: '`natif/symbolique` (SymEngine : `SymEngine_DIR` ou `HUMALIS_SYMENGINE_C`, et `HUMALIS_BOOST_INCLUDE`)',
  vision: '`natif/vision` (OpenCV : `OpenCV_DIR`)',
  llama: '`natif/llama` (llama.cpp : `llama_DIR` ou `HUMALIS_LLAMA_WIN`)',
  whisper: '`natif/whisper` (whisper.cpp : ses sources sont dans le projet)',
  onnx: '`natif/onnx` (ONNX Runtime : ses en-têtes et ses bibliothèques sont dans le projet)',
  textures: '`Natif/textures`',
};

const DOSSIER_A_LA_MAIN: Record<MoteurWindows, string> = { optim: 'natif\\optim', ortools: 'natif\\optim', symbolique: 'natif\\symbolique', vision: 'natif\\vision', llama: 'natif\\llama', whisper: 'natif\\whisper', onnx: 'natif\\onnx', textures: 'Natif\\textures' };

function lisezmoiDll(moteurs: readonly MoteurWindows[], aLaMain: boolean): string {
  const noms = nomsDllWindows(moteurs, aLaMain).map((n) => `\`${n}\``);
  if (!aLaMain) {
    return `Les bibliothèques natives du programme (${noms.join(', ')}) sont déjà construites, dans \`natif/dll\`, pour x64 et
ARM64, avec leurs licences. Ni Visual Studio ni CMake à installer : \`dotnet build\` et \`dotnet publish\` mettent à côté
du \`.exe\` celles de l'architecture construite.

## Construire les bibliothèques natives soi-même

Compilez le programme avec \`HUMALIS_DLL_WINDOWS=a-la-main\` : Humalis ne télécharge alors aucune DLL, et le LISEZMOI du
projet dit où les construire et où les poser.

`;
  }
  return `## Construire les bibliothèques natives soi-même

Ce projet a été compilé avec \`HUMALIS_DLL_WINDOWS=a-la-main\` : construisez ses bibliothèques avec CMake et les outils C++
de Visual Studio, puis posez-les dans \`natif/dll/win-x64\` ou \`natif/dll/win-arm64\` avant \`dotnet build\`.

${moteurs.map((m) => `- ${nomsDllWindows([m], true).map((n) => `\`${n}\``).join(', ')} : ${A_LA_MAIN[m]}`).join('\n')}

\`\`\`powershell
cmake -S ${DOSSIER_A_LA_MAIN[moteurs[0]!]} -B construction -A x64     # ou -A ARM64
cmake --build construction --config Release
\`\`\`

`;
}

function lisezmoi(nom: string, options: OptionsWindows, formes?: FormesWindows, winrt = false, donnees?: DonneesComptesWindows, avecKtx2 = false, version?: string, moteurs: readonly MoteurWindows[] = []): string {
  const app = nomApplication(nom);
  const dll = nomsDllWindows(moteurs, options.dllALaMain);
  const aCote = [...(avecKtx2 ? ['textures_humalis.dll'] : []), ...dll].map((d) => `\`${d}\``).join(', ');
  const plusieurs = dll.length + (avecKtx2 ? 1 : 0) > 1;
  return `# ${nom} — application Windows

Produit par Humalis depuis \`${options.source}\` : une application native pour Windows 10 et 11
(C# et WPF, .NET 10), sans navigateur embarqué. Ne modifiez pas ces fichiers à la main :
recompilez le fichier Humalis.

## Construire

Il faut le SDK .NET 10 (https://dotnet.microsoft.com). La construction marche sur Windows,
sur macOS et sur Linux.

\`\`\`sh
dotnet build
\`\`\`

${avecKtx2 ? `Sur Windows, \`dotnet build\` et \`dotnet publish\` construisent automatiquement \`textures_humalis.dll\`.
Installez les outils de construction C++ de Visual Studio, le SDK Windows et le compilateur x64 ou ARM64
de la cible. Installez CMake et ajoutez-le au PATH (CMake 4.2 ou ultérieur avec Visual Studio 2026).
Sous macOS et Linux, seule la partie .NET est construite.

` : ''}${dll.length > 0 ? lisezmoiDll(moteurs, Boolean(options.dllALaMain)) : ''}## ${dll.length > 0 ? 'Publier l’exécutable et ses bibliothèques' : avecKtx2 ? 'Publier l’exécutable et sa DLL' : 'Publier un seul fichier .exe'}

\`\`\`sh
dotnet publish -c Release -r win-x64
dotnet publish -c Release -r win-arm64
\`\`\`

Le fichier \`${app}.exe\` est dans \`bin/Release/${formes?.toasts || winrt ? DOTNET_WINRT : DOTNET}/win-x64/publish/\`. Il contient .NET :
rien d'autre à installer sur le PC. ${aCote ? `Gardez ${aCote} à côté du \`.exe\`${plusieurs ? ' (elles ne sont cherchées que là)' : ''}. ` : ''}Sans signature de code, Windows affiche un avertissement
(SmartScreen) au premier lancement : « Informations complémentaires », puis « Exécuter quand même ».

## Publier un installateur (.msi), signé

Sur Windows, avec le SDK .NET 10 :

\`\`\`powershell
.\\publier.ps1${version === undefined ? ' -Version 1.2.0' : ''}
.\\publier.ps1${version === undefined ? ' -Version 1.2.0' : ''} -Architecture arm64
\`\`\`

Le script publie le \`.exe\`, construit \`publication\\${app}-${version ?? '1.2.0'}-x64.msi\` avec WiX ${VERSION_WIX} (installé dans le
projet par \`dotnet tool restore\`), et signe ${dll.length > 0 ? 'le tout' : 'les deux'} quand un certificat est donné :
\`HUMALIS_WINDOWS_CERTIFICAT\` (le fichier \`.pfx\`), \`HUMALIS_WINDOWS_CERTIFICAT_MOT_DE_PASSE\` et
\`HUMALIS_WINDOWS_HORODATAGE\` (le serveur d'horodatage de votre autorité de certification). La signature passe par
\`signtool\`, du SDK Windows. L'installateur met l'application dans Program Files avec un raccourci du menu Démarrer ;
une version plus récente remplace l'ancienne, et la désinstallation passe par les Paramètres de Windows.

## Publier dans le Microsoft Store

Le magasin signe l'application : aucun certificat à acheter. Sur Windows, Mac ou Linux, depuis le dossier au-dessus :

\`\`\`sh
humalis paquet-magasin <ce dossier> --nom <nom> --editeur "CN=…" --editeur-affiche <nom> --architecture x64,arm64
\`\`\`

Les trois valeurs se recopient depuis votre compte du magasin (Partner Center, « Product identity »). Les paquets
\`publication/${app}-${version ?? '1.2.0'}-x64.msix\` et \`-arm64.msix\` se déposent ensuite dans Partner Center.${version === undefined ? "\nAjoutez d'abord « version \"1.0.0\" » dans « site : » : le magasin la demande." : ''}

## Le serveur

L'application appelle \`${options.serveur ?? 'http://localhost:3000'}\`. Pour essayer avec un autre
serveur sans recompiler : variable d'environnement \`HUMALIS_SERVEUR\`, dans une construction Debug
seulement (jamais dans l'application publiée).

## Ce qui est gardé sur le PC

- \`avec memorisee\` : \`%LOCALAPPDATA%\\${options.identifiant ?? `humalis.${nom}`}\\memoire.json\` ;
- \`avec memorisee en secret\` et la session : chiffrés par Windows (DPAPI), lisibles seulement par
  la personne connectée à cette session Windows.
${donnees ? lisezmoiDonneesComptes(options.identifiant ?? `humalis.${nom}`, donnees) : ''}${formes?.actives ? `
## Ce que l'application inscrit dans Windows

À chaque lancement, l'application s'inscrit pour la personne connectée (registre HKCU, sans droits
d'administrateur) : « Ouvrir avec », clic droit de l'Explorateur, lancement à l'ouverture de la
session, « Envoyer vers », notifications, tâche planifiée de l'arrière-plan, selon le programme.
Pour tout retirer avant de supprimer le .exe :

\`\`\`sh
${nomApplication(nom)}.exe --desinstaller
\`\`\`
` : ''}`;
}

/** Les espaces de noms de .NET et d'Humalis que le code produit cite. */
const ESPACES_PRIS = ['System', 'Windows', 'Microsoft', 'Humalis'];

/**
 * Une application nommée comme une pièce d'Humalis (« chemins », « messages », « session ») : son espace de noms cacherait cette pièce,
 * et le projet ne se construirait pas. Seul cet espace change ; le programme et le fichier .exe gardent leur nom.
 */
function avecNomLibre(fichiers: Map<string, string>, app: string): void {
  const type = new RegExp(`\\b(?:class|struct|interface|enum|record|delegate \\S+)\\s+${app}\\b`);
  if (!ESPACES_PRIS.includes(app) && ![...fichiers].some(([nom, code]) => nom.endsWith('.cs') && typeof code === 'string' && type.test(code))) return;
  for (const [nom, code] of fichiers) {
    if (typeof code !== 'string') continue;
    if (nom.endsWith('.cs')) fichiers.set(nom, code.replace(new RegExp(`^(namespace|using) ${app};`, 'gm'), `$1 ${app}Application;`));
    else if (nom.endsWith('.csproj')) fichiers.set(nom, code.replace(`<RootNamespace>${app}</RootNamespace>`, `<RootNamespace>${app}Application</RootNamespace>`));
  }
}

export function genererProjetWindows(complete: Application, options: OptionsWindows): { fichiers: Map<string, string>; diagnostics: Diagnostic[]; moteurs: MoteurWindows[] } {
  return avecTon(complete.site?.ton, complete, options, produireProjetWindows);
}

function produireProjetWindows(complete: Application, options: OptionsWindows): { fichiers: Map<string, string>; diagnostics: Diagnostic[]; moteurs: MoteurWindows[] } {
  const application = avecRefusDits(enBoitesDuSite(sansCalculsFragiles(separerOngletsLus(complete).application), 'windows'));
  const { diagnostics, natifs } = verifier(application, options);
  etatsPartagesCs.clear();
  for (const p of application.partages) if ([...application.ecrans, ...application.composants].some((e) => e.etatsRequetes?.includes(p.nom))) etatsPartagesCs.add(p.nom);
  let stylesParNumero: CssExact | undefined;
  const fichiers = new Map<string, string>();
  const app = nomApplication(options.nom);
  // « utiliser style "./windows.xaml" sur windows » : des styles WPF écrits à la main, dans un ResourceDictionary.
  const stylesNatifs = new Set<string>();
  const dictionnaires: { nom: string; contenu: string }[] = [];
  for (const f of application.fichiersStyle) {
    const contenu = options.fichiersStyle?.get(f.chemin);
    if (langueDuStyle(f.chemin) !== 'xaml' || contenu === undefined) continue;
    if (!/<ResourceDictionary\b/.test(contenu)) {
      diagnostics.push({ gravite: 'erreur', ligne: f.ligne, message: `« ${f.chemin} » doit être un dictionnaire de styles WPF : <ResourceDictionary xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation" …>, avec un <Style x:Key="carte" …> par style.` });
      continue;
    }
    const cles = stylesXamlDu(contenu);
    if (cles.length === 0) diagnostics.push({ gravite: 'avertissement', ligne: f.ligne, message: `« ${f.chemin} » ne déclare aucun style : écrivez <Style x:Key="carte" TargetType="Border"> pour le style « carte ».` });
    cles.forEach((c) => stylesNatifs.add(c));
    dictionnaires.push({ nom: f.chemin.split(/[/\\]/).pop()!.replace(/[\r\n\0]/g, '_'), contenu });
  }
  const { code: couleurs, noms: nomsCouleurs } = couleursCs(application.theme);
  const polices = policesLivrees(application, options, diagnostics);
  for (const [chemin, contenu] of polices.fichiers) fichiers.set(chemin, contenu);
  const { code: styles, noms: nomsStyles, ignorees: cssIgnore } = stylesCs(application, options, nomsCouleurs, diagnostics, polices.noms);

  const partages = new Map<string, Lieu>(application.partages.map((p) => [p.nom, { lire: `Partage.${nomCs(p.nom)}.Lire()`, signal: `Partage.${nomCs(p.nom)}` }]));
  // « si langue est anglais » : la langue choisie par la personne.
  if (application.langues?.length && !partages.has('langue')) partages.set('langue', { lire: 'Langues.Actuelle' });
  const ctx: ContexteWindows = {
    ...(relitLaPage(application) ? { seRelit: true } : {}),
    partages,
    partagesSecrets: new Set(application.partages.filter((p) => p.secret).map((p) => p.nom)),
    ...(suitLesFils([application.ecrans, application.composants, application.disposition]) ? { filsSuivis: true } : {}),
    ...(options.mesurer ? { mesurer: true } : {}),
    fonctions: fonctionsConnues(application),
    composants: new Map(application.composants.map((c) => [c.nom, c])),
    natifs,
    stylesNatifs,
    couleurs: nomsCouleurs,
    styles: nomsStyles,
    diagnostics,
    nonDessinees: new Set(),
    libellesCaches: libellesCaches(cssDeWindows(application, options).join('\n')),
    reposDuBord: (classes) => reposDuBord(cssDeWindows(application, options).join('\n'), classes),
    ...(application.langues?.length ? { langues: application.langues.map((l) => l.code) } : {}),
  };

  const css = cssDesPagesDessinees(application, options);
  if (css) ctx.css = css;
  for (const ecran of application.ecrans) {
    const classe = classeDe(ecran, 'page');
    fichiers.set(`Pages/${classe}.cs`, new GenerateurBloc(ecran, ctx, 'page', classe).generer(app));
  }
  for (const c of application.composants) {
    const classe = classeDe(c, 'composant');
    fichiers.set(`Composants/${classe}.cs`, new GenerateurBloc(c, ctx, 'composant', classe).generer(app));
  }
  if (css) {
    // Un composant qui garde des données, dessiné à l'endroit de chaque appel ; il peut lui-même en appeler d'autres.
    const demandes = (ctx.demandes ??= []);
    for (let i = 0; i < demandes.length; i++) {
      const { composant, vue, exact, classe, recues } = demandes[i]!;
      fichiers.set(`Composants/${classe}.cs`, new GenerateurBloc({ ...composant, vue }, ctx, 'composant', classe, undefined, exact, recues).generer(app));
    }
    partagerLesDessins(fichiers, new Map(demandes.map((d) => [d.classe, `Composants/${d.classe}.cs`])));
    fichiers.set('Humalis/PlacerDessin.cs', placerDessinCs(css.passages.size > 0));
    fichiers.set('Humalis/Impression.cs', IMPRESSION_CS);
    fichiers.set('Humalis/PeindreDessin.cs', PEINDRE_DESSIN_CS);
    fichiers.set('Humalis/Dessin.cs', dessinCs(css) + tableDesIconesCs(application.iconesDessinees ?? [], css.iconesDeMasque, iconesADessiner(application, true)));
    const systeme = systemeDessine(application, css);
    if (css.table.length > SEUIL_DES_STYLES) stylesParNumero = css;
    const table = stylesParNumero ? TABLE_DES_STYLES_CS.trimEnd() : `public static class StylesDessines\n{\n${[...css.table.map(({ nom, json }) => `    public static readonly StyleDessine ${nom} = StyleDessine.Lire(${chaineCs(json)});`), ...css.choixNommes.map(({ nom, themes }) => `    public static StyleDessine ${nom} => Dessin.choixHumalis(${themes.map((t) => `new[] { ${t.debuts.join(', ')} }, new[] { ${t.styles.join(', ')} }`).join(', ')});`)].join('\n')}\n}`;
    fichiers.set('Humalis/StylesDessines.cs', `// Produit par Humalis : les styles des pages « dessinee pour », tels que leur CSS les donne.\n${stylesParNumero ? 'using System;\n\n' : ''}namespace Humalis;\n\n${table}\n${systeme}`);
  }
  const disposition: { entete?: string; pied?: string } = {};
  for (const partie of ['entete', 'pied'] as const) {
    const d = application.disposition?.[partie];
    if (!d) continue;
    const classe = partie === 'entete' ? 'Entete' : 'Pied';
    const ecran = { ...d.ecran, nom: partie, parametres: [] };
    const code = new GenerateurBloc(ecran, ctx, 'composant', classe, { classes: d.classes, options: d.options }).generer(app);
    fichiers.set(`Composants/${classe}.cs`, code);
    disposition[partie] = classe;
  }

  // Les formes d'application : zone de notification, Jump List, « Ouvrir avec », clic droit, notifications…
  const formes = formesWindows(application, ctx, app);
  for (const [chemin, code] of formes.fichiers) fichiers.set(chemin, code);

  // Les données sur l'appareil, le code à six chiffres et les clés d'accès.
  const donnees = donneesComptesWindows(application, diagnostics);
  for (const [chemin, code] of donnees.fichiers) fichiers.set(chemin, code);

  // « sur ios » : un onglet propre à d'autres plateformes reste hors de la fenêtre Windows.
  const ongletsWindows = (application.ongletsApplication ?? []).filter((o) => !o.plateformes || o.plateformes.some((p) => p === 'windows' || p === 'application'));
  if (application.ouverture) diagnostics.push({ gravite: 'avertissement', ligne: application.ouverture.ecran.ligne, message: '« ouverture » n’est pas encore jouée sur Windows : l’application s’ouvre directement sur sa première page.' });
  if (application.barreSurOngletsSeulement) diagnostics.push({ gravite: 'avertissement', ligne: application.ongletsApplication?.[0]?.ligne ?? 1, message: '« avec barre seulement sur les onglets » est sans effet sur Windows : les onglets y restent dans la fenêtre.' });
  if (ctx.nonDessinees.size > 0) {
    diagnostics.push({ gravite: 'avertissement', ligne: 1, message: `Sur Windows, ${[...ctx.nonDessinees].map((o) => `« ${o} »`).join(', ')} ne se dessine pas encore : les éléments s'affichent sans ce mouvement ou cet effet.` });
  }

  // La page d'entrée : « accueil », sinon la première page sans paramètre.
  const simple = (e: Ecran) => !e.parametresAdresse?.length && e.parent === undefined && !formes.pagesBarre.has(e.nom);
  const entree = application.ecrans.find((e) => e.nom === 'accueil' && simple(e)) ?? application.ecrans.find((e) => simple(e) && e.nom !== 'introuvable') ?? application.ecrans[0];

  const pages = new Ecrivain();
  pages.ligne('// Produit par Humalis : les pages de l\'application, par leur nom et par leur adresse.');
  pages.ligne('using Humalis;');
  pages.ligne();
  pages.ligne(`namespace ${app};`);
  pages.ligne();
  pages.ligne('public static class Pages');
  pages.ligne('{');
  pages.indenter(() => {
    pages.ligne(`public const string Entree = ${chaineCs(entree?.nom ?? 'accueil')};`);
    pages.ligne();
    pages.ligne('public static PageHumalis? Creer(string nom, Arguments arguments) => nom switch');
    pages.ligne('{');
    pages.indenter(() => {
      // Une page « dans » une autre se dessine dans sa parente ; une parente ouverte seule prend l'enfant de même adresse.
      const parNom = new Map(application.ecrans.map((e) => [e.nom, e]));
      const adresseDe = (e: Ecran) => (e.adresse ?? `/${e.nom}`).replace(/\/+$/, '');
      const creation = (e: Ecran, enfant?: string): string => {
        const propre = `new ${classeDe(e, 'page')}(arguments)`;
        const ici = enfant ? `PageHumalis.Imbriquer(${propre}, ${enfant})` : propre;
        const parente = e.parent !== undefined ? parNom.get(e.parent) : undefined;
        return parente ? creation(parente, ici) : ici;
      };
      for (const e of application.ecrans) {
        const parDefaut = application.ecrans.find((x) => x.parent === e.nom && adresseDe(x) === adresseDe(e));
        pages.ligne(`${chaineCs(e.nom)} => ${parDefaut ? creation(parDefaut) : creation(e)},`);
      }
      pages.ligne('_ => null,');
    });
    pages.ligne('};');
    pages.ligne();
    pages.ligne('/// <summary>« /produits/12 » → la page « produit » et son paramètre.</summary>');
    pages.ligne('public static (string nom, Arguments arguments)? ParAdresse(string adresse)');
    pages.ligne('{');
    pages.indenter(() => {
      pages.ligne('var morceaux = adresse.Split(\'?\')[0].Trim(\'/\').Split(\'/\', System.StringSplitOptions.RemoveEmptyEntries);');
      for (const e of application.ecrans) {
        const modele = (e.adresse ?? `/${e.nom}${(e.parametresAdresse ?? []).map((p) => `/:${p}`).join('')}`).replace(/^\/+|\/+$/g, '').split('/').filter(Boolean);
        const conditions = [`morceaux.Length == ${modele.length}`, ...modele.flatMap((m, i) => (m.startsWith(':') ? [] : [`morceaux[${i}] == ${chaineCs(m)}`]))];
        const args = modele.flatMap((m, i) => (m.startsWith(':') ? [`[${chaineCs(m.slice(1))}] = System.Uri.UnescapeDataString(morceaux[${i}])`] : []));
        pages.ligne(`if (${conditions.join(' && ')}) return (${chaineCs(e.nom)}, new Arguments { ${args.join(', ')} });`);
      }
      if (entree) pages.ligne(`if (morceaux.Length == 0) return (${chaineCs(entree.nom)}, new Arguments());`);
      pages.ligne('return null;');
    });
    pages.ligne('}');
  });
  pages.ligne('}');

  const identifiant = options.identifiant ?? `humalis.${options.nom}`;
  const titre = application.site?.nom ?? options.nom;
  const misesAJour = misesAJourNatives(application, options.cleMisesAJour);
  if (misesAJour) fichiers.set('Humalis/MisesAJour.cs', misesAJourCs(misesAJour));
  const appCs = `// Produit par Humalis : le démarrage de l'application.
using System;
using System.Windows;
using Humalis;

namespace ${app};

public static class Programme
{
    [STAThread]
    public static void Main(${formes.actives ? 'string[] arguments' : ''})
    {
        Configuration.Nom = ${chaineCs(titre)};
        Configuration.Serveur = ${chaineCs(options.serveur ?? sourceDeSession(application)?.adresse ?? 'http://localhost:3000')};
${sourceDeSession(application) ? `        Configuration.ErreurDeLApi = ${chaineCs(sourceDeSession(application)!.erreurDans ?? 'message')};\n` : ''}        Configuration.AdresseDuSite = ${chaineCs((application.site?.adresse ?? '').replace(/\/+$/, ''))};
        Configuration.Identifiant = ${chaineCs(identifiant)};
        Configuration.ModeDepart = ${chaineCs(application.theme?.mode ?? 'automatique')};
        Chemins.Registre = System.IO.Path.Combine(Memoire.Dossier, "fichiers-choisis");
        Configuration.LargeurContenu = ${application.theme ? LARGEURS[application.theme.largeur] : 960};
${entree?.dessin ? `        Configuration.TaillePage = new System.Windows.Size(${entree.dessin.largeur}, ${entree.dessin.hauteur});\n` : ''}${css ? `        Dessin.Plages = new double[] { ${css.fenetreLibre ? css.debutsDesPlages('windows').join(', ') : '0'} };\n        Dessin.Hauteurs = new double[] { ${css.debutsDesHauteurs('windows').join(', ')} };\n        Dessin.Sombre = ${css.aDuSombre};\n        Dessin.Orientation = ${css.aDuPortrait};\n${css.aDuContraste ? '        Dessin.Contraste = true;\n' : ''}${css.aDesCouleursForcees ? '        Dessin.CouleursForcees = true;\n' : ''}${css.aDuMouvementReduit ? '        Dessin.MouvementReduit = true;\n' : ''}        (Dessin.Impression, Dessin.Imprimable) = (${css.aDeLImpression}, ${css.imprimable});\n        Dessinees.Imprimer = Dessin.Imprimable ? ImpressionHumalis.Imprimer : null;\n        Dessin.Systeme = StylesSysteme.De;\n        (Dessinees.Message, Dessinees.Question, Dessinees.Couche) = (Dessin.Message, Dessin.Question, () => Dessin.Couche);\n${[...new Set((application.theme?.polices ?? []).map((p) => p.nom))].map((nom) => `        StyleDessine.Familles[${chaineCs(nom)}] = ${familleCs([nom], polices.noms).replace(/new (FontFamily)/, "new System.Windows.Media.$1")};\n`).join('')}` : ''}${application.theme?.page ? `        Configuration.FondPage = (${chaineCs(application.theme.page.clair)}, ${chaineCs(application.theme.page.sombre)});\n` : ''}${application.theme?.encre ? `        Configuration.EncrePage = (${chaineCs(application.theme.encre.clair)}, ${chaineCs(application.theme.encre.sombre)});\n` : ''}
${formes.actives ? `        // Les formes de l'application : un seul lancement à la fois, inscrit dans Windows.
        if (FormesApplication.Avant(arguments)) return;
` : ''}${application.langues?.length ? `        Langues.Toutes = new[] { ${application.langues.map((l) => `(${chaineCs(l.code)}, ${chaineCs(l.nom)})`).join(', ')} };
` : ''}        Langues.Initialiser();
        var application = new System.Windows.Application { ShutdownMode = ShutdownMode.OnMainWindowClose };
        // La première page se charge avant application.Run() : sans ce contexte, la suite d'un « await » reprendrait hors du fil de l'interface.
        System.Threading.SynchronizationContext.SetSynchronizationContext(new System.Windows.Threading.DispatcherSynchronizationContext(application.Dispatcher));
        // Une exception venue d'une ligne Humalis est écrite avec cette ligne (fenêtre Sortie, sortie d'erreur).
        HumalisLignes.Installer(application);
        Effet.Signaler = HumalisLignes.Rattrapee;
${application.formes?.erreurArrive ? '        CaptureErreurs.Installer(application);\n' : ''}
        Apparence.Appliquer();
${dictionnaires.map((d) => `        // « utiliser style "${commentaireCs(d.nom)}" sur windows » : chargé après le thème, il passe devant.
        application.Resources.MergedDictionaries.Add(new ResourceDictionary { Source = new Uri(${chaineCs(`/${app};component/Styles/${d.nom}`)}, UriKind.Relative) });
`).join('')}${ongletsWindows.length ? `        FenetrePrincipale.Onglets = new (string, string, string?)[] { ${ongletsWindows.map((o) => `(${chaineCs(o.titre)}, ${chaineCs(o.page)}, ${o.icone ? chaineCs(o.icone) : 'null'})`).join(', ')} };\n` : ''}        Routeur.Fabrique = Pages.Creer;
        Routeur.ParAdresse = Pages.ParAdresse;
${iconesADessiner(application).map(([nom, svg]) => `        Icones.Dessins[${chaineCs(nom)}] = ${chaineCs(svg)};\n`).join('')}${(application.theme?.polices ?? []).flatMap((p) => (p.role ? [{ ...p, role: p.role }] : [])).map((p) => `        Polices.${{ titres: 'Titres', texte: 'Texte', code: 'Code' }[p.role]} = ${familleCs([p.nom, ...(p.role === 'code' ? ['Cascadia Mono', 'Consolas'] : ['Segoe UI'])], polices.noms).replace('new FontFamily', 'new System.Windows.Media.FontFamily')};\n`).join('')}        var fenetre = new FenetrePrincipale(${disposition.entete ? `() => new ${disposition.entete}().Monter()` : 'null'}, ${disposition.pied ? `() => new ${disposition.pied}().Monter()` : 'null'});
        application.MainWindow = fenetre;
${application.theme?.polices.some((p) => p.role === 'texte') ? '        fenetre.FontFamily = Polices.Texte;\n' : ''}${(['titres', 'texte'] as const).map((role) => ({ role, graisse: application.theme?.polices.find((p) => p.role === role)?.graisse })).map(({ role, graisse }) => (graisse === undefined ? '' : role === 'titres' ? `        Polices.GraisseTitres = FontWeight.FromOpenTypeWeight(${graisse});\n` : `        fenetre.FontWeight = FontWeight.FromOpenTypeWeight(${graisse});\n`)).join('')}${application.theme?.page || application.theme?.encre ? '        Apparence.PeindreFenetre(fenetre);\n' : ''}${donnees.actif ? '        DonneesComptes.Demarrer(fenetre);\n' : ''}        ${formes.actives ? 'FormesApplication.Demarrer(application, fenetre, arguments);' : 'fenetre.Show();'}
        Routeur.Aller(Pages.Entree);
${misesAJour ? '        MisesAJour.Demarrer();\n' : ''}${application.pagesGardees ? '        // Réduite, la fenêtre ne demande rien au serveur ; revenue devant, elle demande aussitôt s\'il répond.\n        EtatDuServeur.Devant = () => fenetre.WindowState != WindowState.Minimized;\n        application.Activated += (_, _) => EtatDuServeur.RevenueDevant();\n' : ''}${application.envoisGardes ? '        UI.Lancer(EnvoisDesSources.Demarrer);\n' : ''}${application.preparations?.length ? '        UI.Lancer(() => LecturesGardees.Demarrer(Preparations.Pages, Preparations.Reperes));\n' : ''}        application.Run();
${misesAJour ? '        MisesAJour.InstallerALaFermeture();\n' : ''}    }
}
`;

  const aDesRessources = (options.medias?.size ?? 0) > 0 || polices.fichiers.size > 0;
  fichiers.set(MARQUE_WINDOWS, 'Ce dossier a été produit par Humalis (cible Windows). Recompiler le fichier .humalis le remplace.\n');
  // « enregistrer audio dans … » : Windows.Media.Capture demande un .NET qui connaît les API de Windows.
  const codePages = [...fichiers.values()].join('\n');
  const enDirect = /\bConversationHumalis\./.test(codePages);
  const sonsSuivis = suitLesSons([application.ecrans, application.composants, application.disposition]);
  const avecFenetre = /\bEnregistrement\.Media\(/.test(codePages);
  const sansFenetre = /\bEnregistrementSansFenetre\./.test(codePages);
  const avecEnregistrement = avecFenetre || sansFenetre;
  if (/\bCollageHumalis\.Suivre\(/.test(codePages)) fichiers.set('Humalis/Collage.cs', COLLAGE_CS);
  if (avecFenetre) fichiers.set('Humalis/Enregistrement.cs', ENREGISTREMENT_CS);
  if (sansFenetre) fichiers.set('Humalis/EnregistrementSansFenetre.cs', ENREGISTREMENT_SANS_FENETRE_CS);
  // « dicter dans champ "Message" sinon en ligne ».
  const avecDictee = /\bDicteeHumalis\./.test(codePages);
  if (avecDictee) {
    fichiers.set('Humalis/Dictee.cs', dicteeCs(application));
    fichiers.set('Humalis/MoteurDictee.cs', MOTEUR_DICTEE_CS);
  }
  if (/\bnew OndeDuMicro\(/.test(codePages)) fichiers.set('Humalis/OndeDuMicro.cs', ondeMicroCs({ enregistrement: sansFenetre, dictee: avecDictee }));
  // « lire a voix haute … » / « transcrire … » : API WinRT de Windows (même TargetFramework).
  const emploiParole = emploiDeLaParole(application);
  const avecParole = /\bParole\.(LireAVoixHaute|Transcrire)\(/.test(codePages);
  const modeleWhisper = modeleDeTranscription(options.modelesIa);
  const avecWhisper = emploiParole.transcrire !== undefined && Boolean(options.whisperWindows) && modeleWhisper !== undefined;
  if (emploiParole.transcrire !== undefined && modeleWhisper !== undefined && !options.whisperWindows) {
    diagnostics.push(...avertissementModeleNatif(application, options.modelesIa, 'Windows'));
  }
  if (avecParole) {
    fichiers.set('Humalis/Parole.cs', paroleCs(application, avecWhisper ? { modele: modeleWhisper!, autoriserLocal: Boolean(options.serveurLocal) } : undefined));
  }
  // L'intelligence artificielle (IA serveur, agents serveur, IA appareil, agents appareil) : émis uniquement si le programme les emploie.
  const avecIaAppareil = utiliseIaAppareilWindows(application);
  const avecAgentsAppareil = utiliseAgentsAppareilWindows(application);
  const avecParlerAgent = /\bAgentsServeur\.Parler(?:OuEchouer)?\(/.test(codePages);
  const avecRepliServeur = Boolean(application.iasAppareil?.some((ia) => ia.repliServeur));
  const avecIaServeur = /\bIaServeur\./.test(codePages) || avecRepliServeur;
  const avecGguf = avecIaAppareil && emploieModeleGguf(application);
  const avecOnnx = avecIaAppareil && emploieModeleOnnx(application);
  const avecTelechargement = avecIaAppareil || avecWhisper;

  if (avecIaServeur) fichiers.set('Humalis/IaServeur.cs', IA_SERVEUR_CS);
  const avecSuites = emploieLesSuites(application);
  if (avecSuites) fichiers.set('Humalis/Suites.cs', SUITES_CS);
  if (avecIaServeur || avecParlerAgent || avecSuites) fichiers.set(NOM_FLUX_BORNES_CS, FLUX_BORNES_CS);
  if (avecParlerAgent) {
    const routesAgents = new Map<string, string>();
    JSON.stringify([application.ecrans, application.composants], (_cle, v: unknown) => {
      const a = v as { type?: string; route?: string; agent?: string; appareil?: boolean };
      if (a && typeof a === 'object' && a.type === 'parlerAgent' && !a.appareil && a.route && a.agent) routesAgents.set(a.route, a.agent);
      return v;
    });
    fichiers.set('Humalis/Agents.cs', agentsServeurCs([...routesAgents.entries()].map(([route, agent]) => ({ route, agent }))));
  }
  if (avecTelechargement) fichiers.set(NOM_TELECHARGEMENT_CS, TELECHARGEMENT_BORNE_CS);
  if (avecIaAppareil) {
    fichiers.set('Humalis/IaAppareil.cs', iaAppareilCs(application, options.modelesIa, Boolean(options.serveurLocal), conversationsIaCs(application)));
    if (avecGguf) for (const [chemin, contenu] of fichiersLlamaWindows('natif/llama')) fichiers.set(chemin, contenu);
    if (avecOnnx) for (const [chemin, contenu] of fichiersOnnxWindows('natif/onnx')) fichiers.set(chemin, contenu);
  }
  if (avecAgentsAppareil) {
    fichiers.set('Humalis/AgentsAppareil.cs', agentsAppareilCs(application, application.serveurs.length > 0));
  }
  if (avecWhisper) {
    for (const [chemin, contenu] of fichiersWhisperWindows('natif/whisper')) fichiers.set(chemin, contenu);
  }
  if (/\bTexteMisEnForme(Dessine)?\.Vue\(/.test(codePages)) fichiers.set('Humalis/MiseEnForme.cs', MISE_EN_FORME_WPF);
  if (/\bTexteMisEnFormeDessine\.Vue\(/.test(codePages)) fichiers.set('Humalis/CodeDessine.cs', CODE_DESSINE_CS);
  if (/\bRecadrage\.Photo\(/.test(codePages)) fichiers.set('Humalis/Recadrage.cs', RECADRAGE_CS);
  if (/\bIconeApplication\.Nombre\(/.test(codePages)) fichiers.set('Humalis/NombreIcone.cs', NOMBRE_ICONE_CS);
  // Les réunions et les appels : LiveKit natif (livekit_ffi.dll), la caméra par Windows.Media.Capture.
  const avecReunion = /\bReunion\.(Vue|Rejoindre|Quitter)\(/.test(codePages);
  if (avecReunion) fichiers.set('Humalis/Reunion.cs', REUNION_CS);
  if (application.formes?.erreurArrive) fichiers.set('Humalis/CaptureErreurs.cs', captureErreursCs(captureClient(application.formes), application.site?.version ?? '1.0.0'));
  // La capture des erreurs nomme elle-même les fichiers Humalis de la pile (erreur.appels).
  fichiers.set('Humalis/HumalisLignes.cs', application.formes?.erreurArrive ? HUMALIS_LIGNES_CS.replace('private static string NomDe(', 'internal static string NomDe(') : HUMALIS_LIGNES_CS);
  // « se connecter avec google par … » : navigateur du système, retour local, PKCE et « state » (RFC 8252).
  if (/\bConnexionGoogleHumalis\.(SeConnecter(ParAPI)?|Accord)\(/.test(codePages)) fichiers.set('Humalis/ConnexionGoogle.cs', CONNEXION_GOOGLE_CS);
  // Les bibliothèques natives : System32 ou le dossier de l'application, jamais une DLL posée ailleurs.
  fichiers.set('Humalis/ChargementNatif.cs', CHARGEMENT_NATIF_CS);
  if ([...fichiers.values()].some((code) => code.includes('HumalisJournal.Ecrire('))) fichiers.set('Humalis/HumalisJournal.cs', JOURNAL_CS);
  // Les dictionnaires de styles XAML : compilés avec le projet (une erreur XAML arrête dotnet build).
  for (const d of dictionnaires) fichiers.set(`Styles/${d.nom}`, d.contenu);
  // Les vues C# écrites à la main, recopiées telles quelles.
  for (const [nom, fichier] of options.natifs ?? []) if (natifs.has(nom)) fichiers.set(`Natif/${fichier.nom}`, fichier.contenu);
  fichiers.set('app.manifest', MANIFESTE);
  // Au lancement : les cartes d'accord, et la mémoire des agents de l'appareil, qui suit le compte dès maintenant.
  const auLancement = [
    ...(avecParlerAgent ? ['AccordsAgent.Installer(fenetre);'] : []),
    ...(avecAgentsAppareil && application.serveurs.length > 0 ? ['AgentsAppareil.SuivreLeCompte();'] : []),
  ];
  fichiers.set('App.cs', auLancement.length > 0 ? appCs.replace('        Routeur.Aller(Pages.Entree);', () => `${auLancement.map((l) => `        ${l}\n`).join('')}        Routeur.Aller(Pages.Entree);`) : appCs);
  fichiers.set('Pages.cs', quatreEspaces(pages.texte()));
  fichiers.set('Humalis/Couleurs.cs', quatreEspaces(couleurs));
  fichiers.set('Humalis/Styles.cs', quatreEspaces(styles));
  fichiers.set('Humalis/Fonctions.cs', quatreEspaces(fonctionsCs(application, partages, diagnostics)));
  fichiers.set('Humalis/Partage.cs', quatreEspaces(partagesCs(application, partages)));
  fichiers.set('Humalis/Sources.cs', quatreEspaces(sourcesCs(application)));
  fichiers.set('Humalis/Valeurs.cs', VALEURS_CS);
  if (utilisePersistance(application)) fichiers.set('Humalis/Parties.cs', PERSISTANCE_CS);
  if (utiliseXml(application)) fichiers.set('Humalis/XmlHumalis.cs', XML_CS);
  // Les tâches et les canaux : seulement quand le programme en lance.
  if (utiliseTaches(application)) fichiers.set('Humalis/Taches.cs', TACHES_CS);
  fichiers.set('Humalis/Reactif.cs', REACTIF_CS);
  if ([...fichiers.values()].some((c) => typeof c === 'string' && /\b(ChampsDeLignes|LignesHumalis)\b/.test(c))) fichiers.set('Humalis/ChampsDeLignes.cs', CHAMPS_DE_LIGNES_CS);
  fichiers.set('Humalis/Interface.cs', INTERFACE_CS);
  fichiers.set('Humalis/BordReglable.cs', BORD_REGLABLE_CS);
  fichiers.set('Humalis/AdresseExterne.cs', ADRESSE_EXTERNE_CS);
  fichiers.set('Humalis/Systeme.cs', relitLaPage(application) ? systemeCsQuiRelit(SYSTEME_CS, !!application.pagesGardees) : SYSTEME_CS);
  const codeServeur = application.pagesGardees ? serveurCsAvecLectures(serveurCs(application)) : serveurCs(application);
  const phrases = phrasesHorsLigne(application), envois = application.envoisGardes !== undefined, avecFile = envois ? serveurCsAvecEnvois(codeServeur) : codeServeur;
  // « pages gardees » : l'état du serveur, un seul pour toute l'application.
  fichiers.set('Humalis/Serveur.cs', avecPageDePortail(application.pagesGardees ? serveurCsAvecEtat(avecFile, phrases) : avecFile, 'cs'));
  if (application.pagesGardees) {
    fichiers.set('Humalis/LecturesGardees.cs', lecturesFraichesCs(lecturesCsAvecEtat(envois ? lecturesCsAvecEnvois(LECTURES_GARDEES_CS) : LECTURES_GARDEES_CS, envois, phrases), application));
    fichiers.set('Humalis/EtatServeur.cs', etatServeurCs(envois, phrases));
  }
  if (envois) {
    const file = envoisSourcesCs(application, sourceCs);
    fichiers.set('Humalis/EnvoisSources.cs', application.pagesGardees ? envoisCsAvecEtat(file) : file);
  }
  // « preparer "accueil" » : ses lectures, sans écran, sur des copies des variables.
  if (application.preparations?.length) {
    let page = '';
    const { ligne } = application.pagesGardees!;
    const refuser = (quoi: string) => { diagnostics.push({ gravite: 'erreur', ligne, message: `« preparer "${page}" » : ${quoi} n'existe pas encore dans une page préparée d'avance sur la cible Windows.` }); };
    fichiers.set('Humalis/Preparations.cs', preparationsCs(application, app, (nom) => partages.get(nom)?.lire, (e, faites, nom) => {
      page = nom;
      const x = new ExpressionsCs({ variables: new Map(partages), champs: new Map(), fonctions: fonctionsConnues(application) }, refuser);
      new EcrivainActions({ x, refuser, etatsRequetes: new Set(), fenetres: new Set(), dansUnePage: true }).ecrire(e, faites);
    }));
  }
  // Les expériences : le seau recopié, la clé dans la mémoire de l'appareil, les mesures par le client réseau (experiences-natif.ts).
  if (application.experiences?.length) fichiers.set('Humalis/Experiences.cs', experiencesCs(application));
  // Les limites des données, vérifiées avant l'envoi comme sur le serveur.
  fichiers.set('Humalis/Limites.cs', limitesCsharp(limitesDesRoutes(application.serveurs, camelJson)));
  fichiers.set('Humalis/Direct.cs', DIRECT_CS);
  fichiers.set('Humalis/Svg.cs', SVG_CS);
  fichiers.set('Humalis/AdresseData.cs', ADRESSE_DATA_CS);
  fichiers.set('Humalis/Webp.cs', WEBP_CS);
  fichiers.set('LICENCE-LIBWEBP.txt', LICENCE_LIBWEBP);
  fichiers.set('Humalis/Graphique.cs', GRAPHIQUE_CS);
  if (/\bGraphiquesDessines\.Creer\(/.test(codePages)) {
    fichiers.set('Humalis/GeometrieGraphique.cs', GEOMETRIE_GRAPHIQUE_CS);
    fichiers.set('Humalis/GraphiqueDessine.cs', GRAPHIQUE_DESSINE_CS);
  }
  fichiers.set('Humalis/Fichiers.cs', FICHIERS_CS);
  fichiers.set('Humalis/Qr.cs', QR_CS);
  fichiers.set('Humalis/Medias.cs', MEDIAS_CS);
  if (emploieSonValeur(application)) fichiers.set('Humalis/LecteurMedia.cs', avecSonsSuivisCs(LECTEUR_MEDIA_SOURCE_CS, sonsSuivis));
  // Parler en direct avec une IA (voix.ts), et les sons en cours.
  if (enDirect) {
    fichiers.set('Humalis/Voix.cs', VOIX_CS);
    fichiers.set('Humalis/VoixSon.cs', VOIX_SON_CS);
  }
  if (sonsSuivis) fichiers.set('Humalis/Sons.cs', SONS_CS);
  // Le multijoueur : les salons du serveur Humalis (salons.ts).
  if ([...fichiers.values()].some((c) => /\bSalonHumalis\./.test(c))) fichiers.set('Humalis/Salons.cs', SALONS_CS);
  // Les jeux : scènes, « a chaque image », clavier, manettes, souris et sons (jeux.ts). Une scène 3d s'en sert aussi
  // (couleurs, vue de dessus), même sans logique de jeu.
  const avecMesures = Boolean(options.mesurer) || emploieLesMesures(application);
  const aDesJeux = [...fichiers.values()].some((c) => /\b(JeuHumalis\.|Scene3dHumalis\(|MesuresHumalis\.)/.test(c));
  // Le rendu réaliste : seulement si une scène a « rendu realiste ».
  const avecRealiste = emploieLeRenduRealiste(application);
  if (avecMesures && aDesJeux) fichiers.set('Humalis/Mesures.cs', filtrerEffetsMesures(MESURES_CS, avecRealiste, emploieLeR3(application)));
  if ([...fichiers.values()].some((c) => /\bJeuHumalis\.|\bScene3dHumalis\(/.test(c))) {
    fichiers.set('Humalis/Jeux.cs', avecSonsSuivisCs(filtrerMesures(JEUX_CS, avecMesures), sonsSuivis));
    // Les cartes de Tiled des jeux (src/ri/tuiles.ts) : leurs données ; leurs images sont recopiées avec les autres médias.
    fichiers.set('Humalis/CartesTuiles.cs', cartesCs(application.cartesTuiles));
  }
  // La physique : Jolt par JoltPhysicsSharp (physique.ts).
  if (emploieLaPhysique(application)) fichiers.set('Humalis/Physique.cs', filtrerMesures(PHYSIQUE_CS, avecMesures));
  // Le son 3d : miniaudio par Hexa.NET.MiniAudio, branché au démarrage (son3d.ts).
  if ([...fichiers.values()].some((c) => /\bScene3dHumalis\(/.test(c)) && emploieLeSon3d(application)) {
    fichiers.set('Humalis/Son3D.cs', son3dCs(emploieLaPhysique(application)));
    const demarrage = fichiers.get('App.cs');
    if (demarrage) fichiers.set('App.cs', demarrage.replace('        Routeur.Aller(Pages.Entree);', '        Son3dHumalis.Installer();\n        Routeur.Aller(Pages.Entree);'));
  }
  // La 3d : Direct3D 11 par Vortice (jeux3d.ts), les dessins écrits à la main et leur registre.
  const avec3d = [...fichiers.values()].some((c) => /\bScene3dHumalis\(/.test(c));
  const avecKtx2 = avec3d && emploieDesTexturesKtx2(application, options.medias);
  if (avec3d) {
    // La lumière indirecte : seulement si une scène a « lumiere indirecte ».
    const avecSequences = emploieLesSequences(application);
    const avecStudio = emploieLesLumieresStudio(application);
    let cs3d = filtrerAccroche(filtrerAccroche(filtrerAccroche(filtrerAccroche(filtrerAccroche(filtrerAccroche(filtrerAccroche(filtrerAccroche(filtrerAccroche(filtrerAccroche(filtrerAccroche(filtrerRealiste(filtrerMesures(JEUX3D_CS, avecMesures), avecRealiste), 'indirecte', emploieLaLumiereIndirecte(application)), 'suitsoleil', emploieLeSuiviDuSoleil(application)), 'eau', emploieLEau(application) || emploieLesRayons(application) || emploieLaRefraction(application, options.medias)), 'rayons', emploieLesRayons(application)), 'reflets', emploieLesReflets(application)), 'r3mesures', avecMesures && emploieLeR3(application)), 'fines', emploieLesMatieresFines(application, options.medias)), 'vent', emploieLeVent(application)), 'cinema', avecSequences || emploieCameraCinema(application)), 'sequence', avecSequences), 'studio', avecStudio);
    if (avecStudio) cs3d = cs3d.replace(/Compiler\.Compile\(([^,]+), "pixelsHumalis",/g, 'Compiler.Compile(Matiere3dHumalis.VersStudio($1), "pixelsHumalis",');
    fichiers.set('Humalis/Jeux3D.cs', cs3d);
    if (avecSequences) fichiers.set('Humalis/Sequence3D.cs', SEQUENCE_CS);
    if (avecRealiste) fichiers.set('Humalis/Realiste.cs', realisteCs(avecMesures, emploieLesReflets(application)));
    // Les chemins : la scène charge les cartes navigables, les pages y cherchent leurs chemins.
    fichiers.set('Humalis/Navigation3D.cs', NAVIGATION_CS);
    fichiers.set('Humalis/DessinsHumalis.cs', dessins3dCs(application.dessins3d));
    for (const d of application.dessins3d ?? []) if (d.windows !== undefined && d.contenus?.windows !== undefined) fichiers.set(`Natif/${d.windows.split(/[\\/]/).pop()!}`, d.contenus.windows);
    if (avecKtx2) {
      fichiers.set('Humalis/TexturesKtx2.cs', `// Produit par Humalis : transcodeur KTX2 (Basis Universal, Apache-2.0) vers BC7 pour Direct3D 11.
using System;
using System.Runtime.InteropServices;

namespace Humalis;

internal static class InitTexturesKtx2Humalis
{
    [StructLayout(LayoutKind.Sequential)]
    private struct Int16Bloc
    {
        public int v0, v1, v2, v3, v4, v5, v6, v7, v8, v9, v10, v11, v12, v13, v14, v15;
        public int Lire(int i) => i switch { 0 => v0, 1 => v1, 2 => v2, 3 => v3, 4 => v4, 5 => v5, 6 => v6, 7 => v7, 8 => v8, 9 => v9, 10 => v10, 11 => v11, 12 => v12, 13 => v13, 14 => v14, _ => v15 };
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct HTTextureDecodee
    {
        public int Largeur;
        public int Hauteur;
        public int Format;
        public int TailleOctets;
        public int Niveaux;
        public Int16Bloc LargeursNiveaux;
        public Int16Bloc HauteursNiveaux;
        public Int16Bloc DecalagesNiveaux;
        public Int16Bloc TaillesNiveaux;
        public IntPtr Donnees;
    }

    [DllImport("textures_humalis", CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    private static extern int ht_transcoder_ktx2(byte[] octets, int longueur, int formatCible, out HTTextureDecodee sortie);

    [DllImport("textures_humalis", CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    private static extern void ht_liberer_texture(ref HTTextureDecodee sortie);

    public static void Installer()
    {
        TranscodeurKtx2Humalis.Transcoder = (octets, formatCible) =>
        {
            try
            {
                if (ht_transcoder_ktx2(octets, octets.Length, formatCible, out var res) != 1 || res.Donnees == IntPtr.Zero || res.TailleOctets <= 0)
                {
                    if (res.Donnees != IntPtr.Zero) ht_liberer_texture(ref res);
                    return null;
                }
                var copie = new byte[res.TailleOctets];
                Marshal.Copy(res.Donnees, copie, 0, res.TailleOctets);
                var nbNiv = Math.Min(16, Math.Max(1, res.Niveaux));
                var niveaux = new (int W, int H, int Off, int Len)[nbNiv];
                for (var m = 0; m < nbNiv; m++)
                {
                    niveaux[m] = (res.LargeursNiveaux.Lire(m), res.HauteursNiveaux.Lire(m), res.DecalagesNiveaux.Lire(m), res.TaillesNiveaux.Lire(m));
                }
                int w = res.Largeur, h = res.Hauteur, fmt = res.Format;
                ht_liberer_texture(ref res);
                return (w, h, fmt, copie, niveaux);
            }
            catch (DllNotFoundException) { return null; }
        };
    }
}
`);
      if (options.dllALaMain) {
        fichiers.set('Natif/textures/CMakeLists.txt', CMAKE_TEXTURES_WINDOWS);
        fichiers.set('Natif/textures/textures_humalis.h', TEXTURES_H);
        fichiers.set('Natif/textures/textures_humalis.cpp', TEXTURES_CPP);
        for (const [chemin, contenu] of options.basis ?? []) fichiers.set(`Natif/textures/${chemin}`, contenu);
      }
      const demarrage = fichiers.get('App.cs');
      if (demarrage) fichiers.set('App.cs', demarrage.replace('        Routeur.Aller(Pages.Entree);', '        InitTexturesKtx2Humalis.Installer();\n        Routeur.Aller(Pages.Entree);'));
    }
  }
  // Les tableaux de données des pages : l'exécuteur de repli en C#, et les fichiers lus, copiés dans Donnees\ à côté de
  // l'application (et hors du fichier unique publié) sous le nom que TableauxPage.Chemin cherche.
  const avecTableaux = [...fichiers.values()].some((c) => /\bTableauxPage\.|\bTableauDessine\./.test(c));
  if ([...fichiers.values()].some((c) => /\bTableauDessine\./.test(c))) fichiers.set('Humalis/TableauDessine.cs', TABLEAU_DESSINE_CS);
  if (avecTableaux) {
    fichiers.set('Humalis/Tableaux.cs', TABLEAUX_CS);
    fichiers.set('Humalis/TableauxPages.cs', TABLEAUX_PAGE_CS);
    for (const [chemin, contenu] of options.donneesTableaux ?? []) fichiers.set(`Donnees/${chemin.replace(/^\.\//, '').replace(/[^A-Za-z0-9._-]/g, '_')}`, contenuBinaire(contenu.toString('base64')));
  }
  const avecVisionWindows = utiliseVision(application);
  if (avecVisionWindows) {
    fichiers.set('Humalis/Vision.cs', visionCs(modelesVisionDeclares(application, options.modelesIa)));
    for (const [fichier, contenu] of options.modelesVision ?? []) fichiers.set(`Modeles/${fichier}`, contenuBinaire(contenu.toString('base64')));
    for (const [chemin, contenu] of fichiersVisionWindows('natif/vision')) fichiers.set(chemin, contenu);
  }
  const partieClientWindows = {
    ecrans: application.ecrans,
    composants: application.composants,
    fonctions: application.fonctions,
    partages: application.partages,
  };
  const avecOptimWindows = utiliseOptim(partieClientWindows);
  if (avecOptimWindows) {
    const highs = utiliseHighs(partieClientWindows);
    const ortools = utiliseOrTools(partieClientWindows);
    fichiers.set('Humalis/Optim.cs', OPTIM_CS);
    for (const [chemin, contenu] of fichiersOptimWindows('natif/optim', { highs: highs || !ortools, ortools })) {
      fichiers.set(chemin, contenu);
    }
    const notices = [
      ...(fichiers.has('LICENCES-TIERCES.md') ? [fichiers.get('LICENCES-TIERCES.md')!] : []),
      ...(highs || !ortools ? [licencesTiercesHighs('windows')] : []),
      ...(ortools ? [licencesTiercesOrTools()] : []),
    ];
    if (notices.length > 0) fichiers.set('LICENCES-TIERCES.md', notices.join('\n\n'));
  }
  const avecSymboliqueWindows = utiliseSymbolique(partieClientWindows);
  if (avecSymboliqueWindows) {
    fichiers.set('Humalis/Symbolique.cs', SYMBOLIQUE_CS);
    for (const [chemin, contenu] of fichiersSymboliqueWindows('natif/symbolique')) {
      fichiers.set(chemin, contenu);
    }
    const existant = fichiers.get('LICENCES-TIERCES.md');
    fichiers.set('LICENCES-TIERCES.md', existant ? `${existant}\n\n${licencesTiercesSymboliquePur('windows')}` : licencesTiercesSymboliquePur('windows'));
  }
  const licencesZone4 = [
    ...(avecGguf || avecOnnx ? [licencesTiercesIaWindows(avecGguf, avecOnnx)] : []),
    ...(avecWhisper ? [licencesTiercesWhisperWindows()] : []),
  ].filter(Boolean);
  if (licencesZone4.length > 0) {
    const existant = fichiers.get('LICENCES-TIERCES.md');
    fichiers.set('LICENCES-TIERCES.md', existant ? `${existant}\n\n${licencesZone4.join('\n\n')}` : licencesZone4.join('\n\n'));
  }
  // Les DLL natives du programme, et elles seules : toutes prêtes, ou construites à la main.
  const moteurs: MoteurWindows[] = [
    ...(avecOptimWindows && (utiliseHighs(partieClientWindows) || !utiliseOrTools(partieClientWindows)) ? ['optim' as const] : []),
    ...(avecOptimWindows && utiliseOrTools(partieClientWindows) ? ['ortools' as const] : []),
    ...(avecSymboliqueWindows ? ['symbolique' as const] : []),
    ...(avecVisionWindows ? ['vision' as const] : []),
    ...(avecGguf ? ['llama' as const] : []),
    ...(avecWhisper ? ['whisper' as const] : []),
    ...(avecOnnx ? ['onnx' as const] : []),
    ...(avecKtx2 && !options.dllALaMain ? ['textures' as const] : []),
  ];
  // À la main, la DLL des textures garde sa construction automatique par MSBuild et CMake.
  const texturesConstruites = avecKtx2 && Boolean(options.dllALaMain);
  let projetCs = csproj(options.nom, application, aDesRessources, formes, avecEnregistrement || avecDictee || avecReunion || avecParole || enDirect || donnees.hello, donnees, avecReunion, texturesConstruites, options.icone !== undefined, copieDllMsbuild(moteurs, options.dllALaMain), misesAJour !== undefined);
  if (avecTableaux && options.donneesTableaux?.size) {
    projetCs = projetCs.replace('</Project>', `  <!-- Les fichiers que lisent les tableaux des pages : à côté de l'application, hors du fichier unique publié. -->
  <ItemGroup>
    <None Include="Donnees\\**\\*" CopyToOutputDirectory="PreserveNewest" CopyToPublishDirectory="PreserveNewest" ExcludeFromSingleFile="true" />
  </ItemGroup>
</Project>`);
  }
  if (stylesParNumero) projetCs = projetCs.replace('</Project>', () => `${RESSOURCE_DES_STYLES}</Project>`);
  if (options.modelesVision?.size) {
    projetCs = projetCs.replace('</Project>', `  <!-- Les modèles de la vision, dans le programme lui-même. -->
  <ItemGroup>
    <EmbeddedResource Include="Modeles\\*.onnx" LogicalName="humalis.%(Filename)" />
  </ItemGroup>
</Project>`);
  }
  fichiers.set(`${app}.csproj`, projetCs);
  if (options.icone !== undefined) fichiers.set(FICHIER_ICONE_WINDOWS, contenuBinaire(options.icone));
  // La carte graphique : sur le processeur, en précision simple (gpu.ts).
  if ([...fichiers.values()].some((c) => /\bCarteGraphiqueHumalis\./.test(c))) fichiers.set('Humalis/CarteGraphique.cs', CARTE_CS);
  if (formes.actives) fichiers.set('Humalis/Formes.cs', FORMES_CS);
  if (formes.zone) fichiers.set('Humalis/Zone.cs', ZONE_CS);
  if (formes.toasts) fichiers.set('Humalis/Toasts.cs', TOASTS_CS);
  if (formes.actives || misesAJour) fichiers.set('Humalis/Paquet.cs', PAQUET_CS);
  for (const [chemin, info] of options.medias ?? []) {
    // « utiliser dossier "./images" » : au même chemin, que UI.Image retrouve (pack://…/Ressources/images/…).
    if (info.contenu !== undefined) fichiers.set(`Ressources/${info.dossier ? cheminPropre(chemin) : nomDeLaCopie(chemin)}${info.genre === 'modele' ? '.hmod' : info.genre === 'ciel' ? '.hciel' : info.genre === 'terrain' ? '.hterr' : info.genre === 'etalonnage' ? '.hlut' : ''}`, contenuBinaire(info.contenu));
  }
  if (css && css.nonRepris.size > 0) {
    fichiers.set('DESSIN-SUR-WINDOWS.md', rapportDuDessin(css.nonRepris, 'Windows'));
    diagnostics.push({ gravite: 'avertissement', ligne: application.fichiersStyle[0]?.ligne ?? 1, message: `Pages dessinées : ${css.nonRepris.size} règles ou valeurs CSS ne sont pas reprises. La liste, avec la raison de chacune, est dans DESSIN-SUR-WINDOWS.md.` });
  }
  const cssPerdu = diagnostics.find((d) => d.message.includes('CSS-SUR-WINDOWS.md'));
  if (cssPerdu) fichiers.set('CSS-SUR-WINDOWS.md', `# Le CSS sur Windows\n\n${cssPerdu.message}\n\n## Les déclarations sans équivalent\n\n${cssIgnore.map((l) => `- \`${l}\``).join('\n')}\n`);
  // Publier : l'installateur .msi (WiX) et la signature de code, par publier.ps1.
  const nomAffiche = application.site?.nom ?? options.nom;
  fichiers.set('installateur/Application.wxs', paquetWix(app, nomAffiche, application.site?.nom ?? options.nom, options.identifiant ?? `humalis.${options.nom}`, texturesConstruites, application.site?.version, moteurs, options.dllALaMain, formes.actives));
  // Le paquet du Microsoft Store : son manifeste et ses images, que « humalis paquet-magasin » complète.
  const filme = avecReunion || /\bEnregistrement\.Media\("video"/.test(codePages);
  fichiers.set('magasin/AppxManifest.xml', manifesteMagasin(application, { executable: app, nomAffiche, identifiant, micro: filme || avecEnregistrement || avecDictee || enDirect, camera: filme }));
  if (options.icone !== undefined) for (const [image, png] of imagesMagasin(Buffer.from(options.icone, 'base64'))) fichiers.set(`magasin/images/${image}`, contenuBinaire(png.toString('base64')));
  fichiers.set('.config/dotnet-tools.json', outilsDotnet(misesAJour !== undefined));
  fichiers.set('publier.ps1', scriptPublierWindows(app, nomAffiche, texturesConstruites, application.site?.version, nomsDllWindows(moteurs, options.dllALaMain), misesAJour));
  fichiers.set('LISEZMOI.md', lisezmoi(options.nom, options, formes, avecEnregistrement || avecDictee || avecReunion || avecParole || enDirect || donnees.hello, donnees, texturesConstruites, application.site?.version, moteurs) + (fichiers.has('Humalis/Son3D.cs')
    ? lisezmoiSon3d('il est déjà compilé dans le paquet Hexa.NET.MiniAudio, pour Windows x64 (`win-x64`) et ARM64 (`win-arm64`) ; `dotnet publish -r …` met dans le `.exe` la bibliothèque `miniaudio.dll` de cette architecture.', [{ ...PAQUET_SON_WINDOWS, licence: 'MIT' }, { ...PAQUET_RUNTIME_SON_WINDOWS, licence: 'MIT' }])
    : ''));
  // Le débogueur de Visual Studio (« Uniquement mon code ») ne s'arrête pas dans la bibliothèque produite.
  // Un type « partial » écrit dans plusieurs fichiers (la classe V et sa vision) ne reçoit l'attribut qu'une fois.
  const partiels = new Set<string>();
  // Les messages que Humalis écrit lui-même, dans chaque langue de l'application (les pages traduisent les leurs).
  if (application.langues && application.langues.length > 1) {
    const codes = application.langues.map((l) => l.code);
    for (const [chemin, contenu] of fichiers) if (typeof contenu === 'string' && estBibliotheque(chemin, contenu)) fichiers.set(chemin, bibliothequeEnLangues(contenu, codes));
  }
  for (const [chemin, contenu] of fichiers) if (estBibliotheque(chemin, contenu)) fichiers.set(chemin, horsCodeUtilisateur(contenu, partiels));
  // Au-delà du seuil, chaque style se lit par son numéro, et les copies d'un composant qui ne changent que de styles n'en font plus qu'une.
  if (stylesParNumero) {
    const partage = partagerLesVariantes(new Map([...fichiers].filter(([c, t]) => typeof t === 'string' && c.endsWith('.cs'))), VARIANTES_CS);
    for (const [chemin, code] of partage.fichiers) fichiers.set(chemin, code);
    for (const chemin of partage.retires) fichiers.delete(chemin);
    fichiers.set(`Humalis/${FICHIER_DES_STYLES}`, contenuBinaire(fichierDesStyles(stylesParNumero, partage.jeux)));
    for (const [chemin, code] of fichiers) if (typeof code === 'string' && chemin.endsWith('.cs') && code.includes('StylesDessines.')) fichiers.set(chemin, parNumero(code));
  }
  // Avec les lignes Humalis (compile), le C# sans ligne Humalis est caché au débogueur, comme le reste du code produit (lignes-humalis.ts).
  if ([...fichiers.values()].some(aDesReperes)) {
    for (const [chemin, contenu] of fichiers) if (chemin.endsWith('.cs') && !aDesReperes(contenu)) fichiers.set(chemin, `#line hidden\n${contenu}`);
  }
  // Les secrets des pages partent avec la personne, même quand leur page n'est pas ouverte.
  const secrets = secretsDesPages(application).map((s) => chaineCs(`${s.ecran}.${s.nom}`));
  if (secrets.length) for (const [nom, contenu] of fichiers) {
    if (typeof contenu === 'string' && nom.endsWith('.cs')) fichiers.set(nom, contenu.replace('        PersonnePartie?.Invoke();\n', () => `        PersonnePartie?.Invoke();\n        foreach (var secret in new[] { ${secrets.join(', ')} }) Coffre.Ecrire(secret, "null");\n`));
  }
  avecNomLibre(fichiers, app);
  return { fichiers, diagnostics, moteurs };
}

/** Les fichiers sous Humalis/ qui portent le code de l'auteur (fonctions, valeurs partagées, « quand une erreur arrive »). */
const CODE_DE_L_AUTEUR = new Set(['Humalis/Fonctions.cs', 'Humalis/Partage.cs', 'Humalis/CaptureErreurs.cs']);

/** Un fichier de la bibliothèque produite : sous Humalis/, sans aucune ligne Humalis. */
const estBibliotheque = (chemin: string, contenu: string): boolean =>
  chemin.startsWith('Humalis/') && chemin.endsWith('.cs') && !CODE_DE_L_AUTEUR.has(chemin) && !aDesReperes(contenu);

const TYPE_DE_PREMIER_NIVEAU = /^(?:(?:public|internal|static|sealed|abstract|partial|readonly)\s+)*(?:class|struct|record)\s/;

/**
 * `[DebuggerNonUserCode]` devant chaque type de premier niveau : le pas à pas
 * (F11) passe par-dessus, les points d'arrêt de l'auteur restent dans les
 * fichiers .humalis. Les fichiers produits ont un espace de noms « fichier »
 * (`namespace Humalis;`) : leurs types commencent à la colonne 0.
 */
export function horsCodeUtilisateur(cs: string, partiels = new Set<string>()): string {
  return cs
    .split('\n')
    .map((ligne) => {
      if (!TYPE_DE_PREMIER_NIVEAU.test(ligne)) return ligne;
      const partiel = /\bpartial\s+(?:class|struct|record)\s+(\w+)/.exec(ligne)?.[1];
      if (partiel !== undefined) {
        if (partiels.has(partiel)) return ligne;
        partiels.add(partiel);
      }
      return `[System.Diagnostics.DebuggerNonUserCode]\n${ligne}`;
    })
    .join('\n');
}
