import { analyserTableauDonnees, analyserValeurTableau, estTableauDonnees, suiteTableau, type OutilsTableau } from './tableaux.js';
import { analyserValeurOptim } from './optim.js';
import { analyserInstructionSymbole, analyserValeurSymbolique } from './symbolique.js';
import { lireCalculNatif } from './calcul-natif.js';
import { lireReferenceChampRos, recenserTypesRos, restaurerMessages } from './ros.js';
import type { MessageRos } from './messages-ros.js';
import { analyserArchive, analyserExpressionXml, operationXml } from './xml-archives.js';
import { analyserEnregistrerImage, analyserEtalonnerCamera, analyserExpressionVision, analyserSuiteVision, estEnregistrerImage, estEtalonnerCamera } from './vision.js';
import { analyserActionSalon, analyserBlocSalon, analyserLigneSalon, analyserTestSalon, analyserValeurSalon, commenceTestSalon, estLigneSalon, lireEvenementSalon } from './salons.js';
import { analyserActionPersistance, analyserTestPersistance, analyserValeurPersistance, commenceTestPersistance } from './persistance.js';
import { lireBornes } from './bornes.js';
import { analyserAppareilsConfiance, analyserCodeAvant, analyserMoyensDouble } from './double-authentification.js';
import type { UniteDeDate, MoyenDouble, NombreSurIcone, AccordGoogle, BornesChamp, ConnexionExterne, JetonSource, SignatureDefi, TableServeur, TelechargementSource } from './ast.js';
import { variableIa } from '../analyse/noms-ia.js';
import { proposerNom } from '../analyse/suggestions.js';
import { formesConnues } from '../vocabulaire/recherche.js';
import { analyserStyleHumalis, cssDuStyle, declarationsDuStyle, estStyleHumalis, type StyleHumalis } from './styleHumalis.js';
import { deplierFonctionsActions } from './fonctionsActions.js';
import { deplierMethodes } from './methodes.js';
import { deplierOptions } from './options.js';
import { analyserBibliotheque } from './bibliotheque.js';
import { estSite, analyserSite, estApercu, analyserApercu } from './site.js';
import { estLangues, analyserLangues, estTraductions, analyserTraductions, lireVersions, estSelecteurLangue, texteSource } from './langues.js';
import { OPTIONS } from '../analyse/styles.js';
import { ErreurLexicale } from '../lexer/types.js';
import type { Token, PartieChaine } from '../lexer/types.js';
import { analyser as analyserLexique } from '../lexer/lexer.js';
import { FluxTokens } from './fluxTokens.js';
import { analyserActionReseau, analyserWebsocket } from './reseau.js';
import { operationBinaire, lireValeurBinaire } from './binaire.js';
import { declarationsRos } from './ros.js';
import { commencerLectureEmbarque, lireHautEmbarque, micrologicielLu, pilotesLus, lireActionBroche, lireValeurEmbarque, corpsEmbarques, gardeePendantLeSommeil } from './embarque.js';
import { analyserResume, analyserActionServeur, analyserCorpsServeur, analyserDocument, analyserTable, analyserTache, estCreationAvecExpressions, estJetonCapture, estTache } from './logique.js';
import { analyserSource, analyserClausesRequete, analyserJeton, analyserSourceSeule, lireEnCache } from './source.js';
import { analyserEntetePage, analyserAvecPage } from './navigation.js';
import { lirePlace } from './par-dessus.js';
import { ErreurSyntaxique } from './erreurs.js';
import { estUnTest, analyserTest } from './test.js';
import { analyserMonde, analyserRobot, estUnMonde, estUnRobot } from './robots.js';
import { analyserInstructionSimulation } from './simulation.js';
import type { Monde, Robot } from './ast-robots.js';
import { normaliser } from '../lexer/motsCles.js';
import { langueDuStyle, PLATEFORMES_DU_STYLE } from '../cibles/commun/styles-natifs.js';
import { analyserForme, estUneForme, formesVides, variableDeDonneeLocale } from './formes.js';
import { analyserActionVoix, analyserTestVoix, commenceTestVoix } from './voix.js';
import { analyserEnLigne, analyserEtatReunion, analyserEvenementTempsReel, analyserPhraseServeurTempsReel, analyserPhraseTempsReel, analyserValeurTempsReel, commencerPage, estPhraseServeurTempsReel, finirPage, lireProgramme, phrasesDeLaPersonne } from './temps-reel.js';
import { entreePrevue } from '../vocabulaire/recherche.js';
import { langueDuMot } from '../i18n/langues.js';
import { estMot } from './miseEnPage.js';
import { analyserStylePropre, estSurPlateforme, analyserSurPlateforme, estStylePlateforme, lireStylePlateforme, lirePlateforme, estSurAppareil, analyserSurAppareil, estDisposition, analyserDisposition, analyserSansDisposition } from './miseEnPage.js';
import { estCarte, estMarqueur, analyserCarte, analyserMarqueur } from './carte.js';
import { lireElementEcran, estFilAriane, GENRES_AVEC_TITRE } from './elements.js';
import { lireAdresse } from './adresse.js';
import { estChoixFichier, analyserChoixFichier, estEnvoiFichier, analyserEnvoiFichier, analyserTypeFichier } from './fichier.js';
import { estGraphique, analyserGraphique, estSerieSeule, refuserSerieSeule } from './medias.js';
import { estTheme, analyserTheme, estChangerTheme, analyserChangerTheme } from './theme.js';
import { estExperience, analyserExperience, analyserValeurExperience, estCompterReussite, analyserCompterReussite } from './experiences.js';
import { analyserPagesGardees, estPagesGardees } from './pages-gardees.js';
import { analyserAUneSuite, analyserPhraseMorceaux, apresInstruction, lireMorceau, requeteParMorceaux } from './morceaux.js';
import { uniteDeMesure, uniteEnDeuxMots } from '../analyse/unites.js';
import { analyserInstructionJeu, analyserValeurJeu, analyserSuiteJeu, analyserComparaisonJeu, analyserCollision, analyserSurCarteGraphique, remonterCarteGraphique } from './jeux.js';
import { analyserDessin3d } from './jeux3d.js';
import { estInteraction, analyserInteraction, lireSuiteMessage, lireEvenementUtilisateur, estEvenementOrdre, lireEvenementOrdre, estEvenementVueWeb, lireEvenementVueWeb, estEvenementFenetre, lireEvenementFenetre, uniteDe, MILLISECONDES, estUneDuree, type OutilsParser } from './interactions.js';
import { analyserJournal, estJournal } from './journal.js';
import { analyserJournalScelle, estJournalScelle } from './journal-scelle.js';
import type {
  ChampEnvoye,
  Programme,
  OperationGeneralisteNom,
  OperationFichier,
  OperationCanal,
  DroitService,
  Apercu,
  Test,
  Page,
  OptionsVariable,
  ComposantExterne,
  Dessin3d,
  DefinitionComposant,
  Serveur,
  Source,
  Experience,
  Donnee,
  TypeChamp,
  Route,
  Regle,
  Qui,
  ActionDonnee,
  Parametre,
  UsageComposant,
  BlocStyle,
  FichierStyle,
  Instruction,
  Expression,
  DeclarationVariable,
  Element,
  NomElement,
  SorteChamp,
  Formulaire,
  Bloc,
  DefinitionFonction,
  DeclarationType,
  DeclarationRole,
  OptionProgramme,
  FonctionAnonyme,
  LitteralChaine,
  LitteralFiche,
  LitteralListe,
  TypeAnnote,
  CasTest,
  Selon,
  GenreBloc,
  Style,
  Action,
  Affectation,
  ModificationListe,
  OperateurCalcul,
  Requete,
  Condition,
  Comparaison,
  Operateur,
  Boucle,
  Evenement,
  GenreEvenement,
  Connexion, ConnexionGoogle, ConnexionApple, ChangementMotDePasse, Invitation, ChangementRole, ChangementCompte, ResumeServeur, DroitIa, DroitAgent, DroitAgentExterne, AgentServeur, AgentAppareil, OutilAgent, DeclarationIaAppareil, DemandeIa, DemandeAgent, ParlerAgent, ClassementIa, Transcription, LectureVoix, Paiement, ApresPaiement, FaireAction, TelechargementDocument, DocumentServeur, ActionServeur, TachePlanifiee, EnvoiNotification, ConditionRegle, OperandeRegle, DemandeLienMotDePasse, ChoixMotDePasse, ApresCreation, EnvoiEmail, CreationLiee, RegleChamp, ValeurFixe, TelechargementBon, TelechargementCsv, Fidelite, Suppression, SuppressionCompte, CreationCompte, ConfirmationAdresse, Modification, EnvoiFichier, ArgumentPage } from './ast.js';

/**
 * Les fautes trouvées dans des instructions pendant la lecture d'un fichier. Après une faute, la lecture
 * reprend à l'instruction suivante du même bloc : toutes les fautes de grammaire se montrent d'un coup,
 * au lieu d'une seule (revue L6). Le programme n'est pas rendu pour autant : une faute reste une faute.
 */
let reprises: ErreurSyntaxique[] = [];
let lecturesOuvertes = 0;
const FAUTES_AU_PLUS = 20;

/** La première faute du fichier, qui porte les autres. */
function regrouper(fautes: ErreurSyntaxique[]): ErreurSyntaxique {
  const vues = new Set<string>();
  const [premiere, ...autres] = [...fautes].sort((a, b) => a.ligne - b.ligne).filter((f) => !vues.has(f.message) && Boolean(vues.add(f.message)));
  if (autres.length > 0) premiere!.autres = autres;
  return premiere!;
}

/** Les essais de la lecture voient les méthodes telles qu'écrites, avant leur dépliage en fonctions. */
let garderLesMethodes = false;

/** Vrai pendant la lecture d'un fichier de projet (compilerProjet) : les rôles d'un serveur peuvent être déclarés ailleurs. */
let dansUnProjet = false;

export function analyserSyntaxe(tokens: Token[], options: { garderMethodes?: boolean; typesRos?: Record<string, MessageRos>; /** Un fichier d'un projet : son serveur peut continuer dans un autre fichier, rôles compris. */ dansUnProjet?: boolean } = {}): Programme {
  if (lecturesOuvertes === 0) {
    garderLesMethodes = options.garderMethodes === true;
    dansUnProjet = options.dansUnProjet === true;
  }
  // Des phrases dépliées (temps réel, lecture par morceaux) : leurs fautes remontent telles quelles.
  if (lecturesOuvertes > 0) {
    lecturesOuvertes++;
    try {
      return lireProgramme(() => lireLeProgramme(tokens, options.typesRos));
    } finally {
      lecturesOuvertes--;
    }
  }
  lecturesOuvertes = 1;
  reprises = [];
  try {
    const programme = lireProgramme(() => lireLeProgramme(tokens, options.typesRos));
    if (reprises.length > 0) throw regrouper(reprises);
    return programme;
  } catch (erreur) {
    if (erreur instanceof ErreurSyntaxique && reprises.length > 0 && !reprises.includes(erreur) && erreur.autres === undefined) throw regrouper([...reprises, erreur]);
    throw erreur;
  } finally {
    lecturesOuvertes = 0;
    reprises = [];
  }
}

/** Après une faute dans une instruction : avance jusqu'à l'instruction suivante du même bloc, le bloc décalé sous la ligne fautive compris. */
function reprendre(flux: FluxTokens, niveau: number): void {
  for (;;) {
    if (flux.estFini() || flux.niveau() < niveau || (flux.niveau() === niveau && flux.verifier('DEDENT'))) return;
    const lu = flux.avancer();
    if (flux.niveau() === niveau && (lu.type === 'FIN_LIGNE' || lu.type === 'DEDENT') && !flux.verifier('INDENT') && !flux.verifier('FIN_LIGNE')) return;
  }
}

function lireLeProgramme(tokens: Token[], typesRos?: Record<string, MessageRos>): Programme {
  return avecTypesDuProjet(typesDeclaresDans(tokens), () => lireLesInstructions(tokens, typesRos));
}

function lireLesInstructions(tokens: Token[], typesRos?: Record<string, MessageRos>): Programme {
  const flux = new FluxTokens(tokens);
  const pages: Page[] = [];
  const styles: BlocStyle[] = [];
  const fichiersStyle: FichierStyle[] = [];
  const fichiersIcones: { chemin: string; ligne: number }[] = [];
  const dossiersMedias: { chemin: string; ligne: number }[] = [];
  let barreDessinee: Programme['barreDessinee'];
  const donneesFichiers: Programme['donneesFichiers'] = [];
  const partages: DeclarationVariable[] = [];
  const composantsExternes: ComposantExterne[] = [];
  const dessins3d: Dessin3d[] = [];
  let paquetsSwift: NonNullable<Programme['paquetsSwift']> | undefined;
  let formes: Programme['formes'];
  let paquetsAndroid: NonNullable<Programme['paquetsAndroid']> | undefined;
  let paquetsWindows: NonNullable<Programme['paquetsWindows']> | undefined;
  let paquetsCarte: NonNullable<Programme['paquetsCarte']> | undefined;
  let liensProfonds: Programme['liensProfonds'];
  let misesAJour: Programme['misesAJour'];
  let misesAJourMagasin: Programme['misesAJourMagasin'];
  let pagesGardees: Programme['pagesGardees'];
  let vibrationAuToucher: Programme['vibrationAuToucher'];
  let ongletsApplication: Programme['ongletsApplication'];
  let barreLaterale: string | undefined;
  let barreSurOngletsSeulement = false;
  let avecOngletsLus = false;
    const versionsDesOnglets = new Map<string, string>();
  const commandesMenu: Evenement[] = [];
  const fichiersHumalis: { chemin: string; ligne: number }[] = [];
  const composants: DefinitionComposant[] = [];
  const serveurs: Serveur[] = [];
  const iasAppareil: DeclarationIaAppareil[] = [];
  const agentsAppareil: AgentAppareil[] = [];
  const sources: Source[] = [];
  const experiences: Experience[] = [];
  const fonctions: DefinitionFonction[] = [];
  const typesDeclares: DeclarationType[] = [];
  const roles: DeclarationRole[] = [];
  let paquetDeclare: Programme['paquet'];
  const paquetsHumalis: NonNullable<Programme['paquetsHumalis']> = [];
  let programmePrincipal: Programme['programme'];
  commencerLectureEmbarque();
  restaurerMessages(undefined, typesRos ?? recenserTypesRos([tokens]));
  const tests: CasTest[] = [];
  const robots: Robot[] = [];
  const mondes: Monde[] = [];
  let theme: Programme['theme'];
  let site: Programme['site'];
  let langues: Programme['langues'];
  const traductions: NonNullable<Programme['traductions']> = [];
  const constantes: DeclarationVariable[] = [];
  const calculsPartages: DeclarationVariable[] = [];
  let entete: Programme['entete'];
  let pied: Programme['pied'];
  let ouverture: Programme['ouverture'];
  const nomsVus = new Set<string>();

  flux.sauterFinsDeLigne();

  // « style "carte" : » : lus ici, traduits en CSS à la fin, quand le thème est connu.
  const stylesHumalis: StyleHumalis[] = [];
  while (!flux.estFini()) {
    if (estStyleHumalis(flux)) {
      stylesHumalis.push(analyserStyleHumalis(flux));
      flux.sauterFinsDeLigne();
      continue;
    }
    if (flux.verifier('MOT_CLE', 'style') && flux.regarder(1).valeur === ':') {
      const debut = flux.avancer();
      flux.avancer();
      flux.sauterFinsDeLigne();
      const css = flux.accepter('CSS') ? flux.regarder(-1).valeur : '';
      styles.push({ type: 'BlocStyle', css, ligne: debut.ligne });
      flux.sauterFinsDeLigne();
      continue;
    }

    // « entete : » et « pied : » : communs à toutes les pages.
    if (estDisposition(flux)) {
      const disposition = analyserDisposition(flux, { corps: analyserBloc, style: analyserStyle });
      if (disposition.genre === 'barre' ? barreDessinee : disposition.genre === 'entete' ? entete : pied) {
        throw new ErreurSyntaxique(`un seul « ${disposition.genre === 'barre' ? 'barre laterale' : disposition.genre} » par application : il est déjà déclaré plus haut.`, disposition.ligne);
      }
      if (disposition.genre === 'barre') barreDessinee = disposition;
      else if (disposition.genre === 'entete') entete = disposition;
      else pied = disposition;
      flux.sauterFinsDeLigne();
      continue;
    }

    // « ouverture pendant 1,8 secondes : » : jouée une fois au lancement, par-dessus la première page.
    if (estLeMot(flux.actuel(), 'ouverture') && estLeMot(flux.regarder(1), 'pendant')) {
      if (ouverture) throw new ErreurSyntaxique(`une seule « ouverture » par application : elle est déjà déclarée (ligne ${ouverture.ligne}).`, flux.actuel().ligne);
      ouverture = analyserOuverture(flux);
      flux.sauterFinsDeLigne();
      continue;
    }

    // « theme : » : les couleurs, les polices et le mode du projet.
    if (estTheme(flux)) {
      if (theme) throw new ErreurSyntaxique('un seul bloc « theme » par application : réunissez les couleurs et les polices dans le même bloc.', flux.actuel().ligne);
      theme = analyserTheme(flux);
      flux.sauterFinsDeLigne();
      continue;
    }

    // « site : » : la déclaration « je publie » (nom, description, image, logo, adresse).
    if (estSite(flux)) {
      if (site) throw new ErreurSyntaxique(`un seul bloc « site » par application : il est déjà déclaré (ligne ${site.ligne}).`, flux.actuel().ligne);
      if (pages.length > 0) throw new ErreurSyntaxique('le bloc « site » s\'écrit en haut du fichier, avant les pages.', flux.actuel().ligne);
      site = analyserSite(flux);
      flux.sauterFinsDeLigne();
      continue;
    }

    // « langues : » : les langues du site, la première est celle des textes écrits.
    if (estLangues(flux)) {
      if (langues) throw new ErreurSyntaxique(`un seul bloc « langues » par application : il est déjà déclaré (ligne ${langues.ligne}).`, flux.actuel().ligne);
      if (pages.length > 0) throw new ErreurSyntaxique('le bloc « langues » s\'écrit en haut du fichier, avant les pages.', flux.actuel().ligne);
      langues = analyserLangues(flux);
      flux.sauterFinsDeLigne();
      continue;
    }

    // « traductions anglais : » : des versions rangées en un seul endroit.
    if (estTraductions(flux)) {
      traductions.push(analyserTraductions(flux));
      flux.sauterFinsDeLigne();
      continue;
    }

    // « constante tva = 16 » en haut du fichier : elle vaut dans toutes les pages.
    if (estConstante(flux)) {
      constantes.push({ ...analyserVariable(flux), calcul: true, constante: true });
      flux.sauterFinsDeLigne();
      continue;
    }

    // « calcul articles = somme de panier.quantite » en haut du fichier : il se recalcule dans toutes les pages.
    if (flux.verifier('MOT_CLE', 'calcul')) {
      if (pages.length > 0) throw new ErreurSyntaxique('un calcul partagé s\'écrit en haut du fichier, avant les pages.', flux.actuel().ligne);
      calculsPartages.push({ ...analyserVariable(flux), calcul: true });
      flux.sauterFinsDeLigne();
      continue;
    }

    // « variable panier = [] avec partagee », en haut du fichier.
    if (flux.verifier('MOT_CLE', 'variable')) {
      partages.push(analyserVariable(flux));
      flux.sauterFinsDeLigne();
      continue;
    }

    if (estLeMot(flux.actuel(), 'serveur') && flux.regarder(1).type === 'CHAINE') {
      serveurs.push(analyserServeur(flux));
      flux.sauterFinsDeLigne();
      continue;
    }

    // « agent "coach" avec ia "locale" : » en haut du fichier : un agent qui tourne sur l'appareil.
    if (estLeMot(flux.actuel(), 'agent') && flux.regarder(1).type === 'CHAINE') {
      agentsAppareil.push({ ...analyserAgentServeur(flux, true), type: 'AgentAppareil' });
      flux.sauterFinsDeLigne();
      continue;
    }

    // « ia "locale" sur l'appareil [avec le modele "…"] [sinon sur le serveur] ».
    if (estLeMot(flux.actuel(), 'ia')) {
      iasAppareil.push(analyserIaAppareil(flux));
      flux.sauterFinsDeLigne();
      continue;
    }

    // « robot "base" : » et « monde "salle" : » : la simulation (robots.ts).
    if (estUnRobot(flux)) {
      const robot = analyserRobot(flux);
      const deja = robots.find((r) => r.nom === robot.nom);
      if (deja) throw new ErreurSyntaxique(`le robot « ${robot.nom} » est déjà décrit (ligne ${deja.ligne}).`, robot.ligne);
      robots.push(robot);
      flux.sauterFinsDeLigne();
      continue;
    }
    if (estUnMonde(flux)) {
      const monde = analyserMonde(flux);
      const deja = mondes.find((m) => m.nom === monde.nom);
      if (deja) throw new ErreurSyntaxique(`le monde « ${monde.nom} » est déjà décrit (ligne ${deja.ligne}).`, monde.ligne);
      mondes.push(monde);
      flux.sauterFinsDeLigne();
      continue;
    }

    // « test "…" de page "…" : » (fichiers *.test.humalis).
    if (estUnTest(flux)) {
      tests.push(analyserTest(flux, analyserValeurOuTest));
      flux.sauterFinsDeLigne();
      continue;
    }

    // L'embarqué : « branchements : », « tache … : », « quand bouton descend : », « micrologiciel pour "…" : » (embarque.ts).
    if (lireHautEmbarque(flux)) {
      flux.sauterFinsDeLigne();
      continue;
    }

    // « programme : » : ce que fait le programme en ligne de commande, du début à la fin.
    if (estLeMot(flux.actuel(), 'programme') && flux.regarder(1).type === 'PONCTUATION' && flux.regarder(1).valeur === ':') {
      const debut = flux.avancer();
      flux.avancer();
      if (programmePrincipal) throw new ErreurSyntaxique(`un fichier n'a qu'un bloc « programme : » (le premier est ligne ${programmePrincipal.ligne}).`, debut.ligne);
      dansLeProgramme = true;
      let corpsDuProgramme: Instruction[];
      try {
        corpsDuProgramme = analyserBloc(flux);
      } finally {
        dansLeProgramme = false;
      }
      // « option sortie (texte) = … » : dépliées en code qui lit la ligne de commande (src/parser/options.ts).
      programmePrincipal = { corps: deplierOptions(corpsDuProgramme, (source) => analyserSyntaxe(analyserLexique(source)).programme!.corps), ligne: debut.ligne };
      flux.sauterFinsDeLigne();
      continue;
    }

    // « interne fonction … », « interne type … », « interne role … » : dans un paquet, visible seulement dans ce paquet.
    if (estLeMot(flux.actuel(), 'interne') && (estLeMot(flux.regarder(1), 'fonction') || estLeMot(flux.regarder(1), 'type') || estDeclarationRole(flux, 1)) && estUnNom(flux.regarder(2))) {
      flux.avancer();
      if (estLeMot(flux.actuel(), 'fonction')) fonctions.push({ ...analyserFonction(flux), interne: true });
      else if (estLeMot(flux.actuel(), 'role')) roles.push({ ...analyserDeclarationRole(flux), interne: true });
      else typesDeclares.push({ ...analyserDeclarationType(flux), interne: true });
      flux.sauterFinsDeLigne();
      continue;
    }

    // « role affichable : » puis des signatures : ce qu'un type promet de savoir faire.
    if (estDeclarationRole(flux, 0)) {
      roles.push(analyserDeclarationRole(flux));
      flux.sauterFinsDeLigne();
      continue;
    }

    // « type point : » puis ses champs : une forme de fiche, vérifiée par l'analyse. « type compte qui respecte affichable : ».
    if (estLeMot(flux.actuel(), 'type') && estUnNom(flux.regarder(1)) && ((flux.regarder(2).type === 'PONCTUATION' && flux.regarder(2).valeur === ':') || (estLeMot(flux.regarder(2), 'qui') && estLeMot(flux.regarder(3), 'respecte')) || (estLeMot(flux.regarder(2), 'quelque') && estLeMot(flux.regarder(3), 'chose')))) {
      typesDeclares.push(analyserDeclarationType(flux));
      flux.sauterFinsDeLigne();
      continue;
    }

    // « fonction remise avec prix et taux : » ; « fonction » seul reste un nom possible.
    if (estLeMot(flux.actuel(), 'fonction') && estUnNom(flux.regarder(1))) {
      fonctions.push(analyserFonction(flux));
      flux.sauterFinsDeLigne();
      continue;
    }

    if (estLeMot(flux.actuel(), 'source') && flux.regarder(1).type === 'CHAINE') {
      sources.push(analyserSource(flux));
      flux.sauterFinsDeLigne();
      continue;
    }

    // « experience "connexion" : », « experience "connexion" entre "a" et "b" » (experiences.ts).
    if (estExperience(flux)) {
      experiences.push(analyserExperience(flux));
      flux.sauterFinsDeLigne();
      continue;
    }

    // « composant "Fiche" : » ; le mot peut arriver en mot-clé ou en nom.
    if (estLeMot(flux.actuel(), 'composant') && flux.regarder(1).type === 'CHAINE') {
      composants.push(analyserDefinitionComposant(flux));
      flux.sauterFinsDeLigne();
      continue;
    }

    // « onglets de l'application : » : les pages principales.
    if (estLeMot(flux.actuel(), 'onglets') && estLeMot(flux.regarder(1), 'application')) {
      const debut = flux.avancer();
      flux.avancer();
      // « avec barre laterale "Module" » : sur Mac, l'application dessine sa propre barre.
      if (estLeMot(flux.actuel(), 'avec') && estLeMot(flux.regarder(1), 'barre') && estLeMot(flux.regarder(2), 'laterale')) {
        flux.avancer(); flux.avancer(); flux.avancer();
        barreLaterale = flux.attendre('CHAINE', undefined, 'le nom du module de la barre latérale entre guillemets').valeur;
      }
      // « avec barre seulement sur les onglets » : la barre d'onglets se cache sur une page ouverte par-dessus.
      if (estLeMot(flux.actuel(), 'avec') && estLeMot(flux.regarder(1), 'barre') && estLeMot(flux.regarder(2), 'seulement')) {
        flux.avancer(); flux.avancer(); flux.avancer();
        // « les » est une liaison : le flux la saute.
        const sur = flux.accepter('MOT_CLE', 'sur');
        if (sur && estLeMot(flux.actuel(), 'les')) flux.avancer();
        if (!sur || !estLeMot(flux.actuel(), 'onglets')) throw new ErreurSyntaxique('« avec barre seulement » se lit en entier : onglets de l’application avec barre seulement sur les onglets :', flux.actuel().ligne);
        flux.avancer();
        barreSurOngletsSeulement = true;
      }
      flux.attendre('PONCTUATION', ':', 'deux-points à la fin de la ligne');
      ongletsApplication = [];
      const ongletsLus: { nom: Expression; badge?: Expression; ligne: number }[] = [];
      const lireOnglet = (groupe?: string) => {
        const ligne = motAttendu(flux, 'onglet', 'onglet "Accueil" vers "accueil" avec icone "maison"');
        if (!flux.verifier('CHAINE')) flux.attendre('CHAINE', undefined, 'le titre de l’onglet entre guillemets');
        const titre = flux.actuel().valeur;
        // « onglet "Problèmes" en anglais "Issues" » : le nom suit la langue de la personne.
        const nomLu = analyserValeur(flux);
        flux.attendre('MOT_CLE', 'vers', '« vers » puis la page entre guillemets');
        const page = flux.attendre('CHAINE', undefined, 'la page entre guillemets').valeur;
        const icone = lireIcone(flux);
        // « et badge nombre de messages » : le nombre sur l'icône ; rien, 0 ou un texte vide ne montre rien.
        let badge: Expression | undefined;
        if ((flux.verifier('MOT_CLE', 'et') || flux.verifier('MOT_CLE', 'avec')) && estLeMot(flux.regarder(1), 'badge')) {
          flux.avancer();
          const mot = flux.avancer();
          if (flux.verifier('MOT_CLE', 'sur') || flux.verifier('FIN_LIGNE') || flux.actuel().ligne !== mot.ligne) throw new ErreurSyntaxique('« badge » attend ce qu’il montre : onglet "Messages" vers "messages" avec icone "message" et badge non_lus', mot.ligne);
          badge = analyserExpression(flux);
        }
        const versions = nomLu.type === 'Chaine' ? nomLu.versions : undefined;
        ongletsLus.push({ nom: nomLu, badge, ligne });
        if (versions || badge) avecOngletsLus = true;
        if (versions) versionsDesOnglets.set(titre, versions.map((v) => ` en ${v.langue} "${sansGuillemets(texteSource(v.parties))}"`).join(''));
        // « sur ios », « sur site et macos » : les plateformes où l'onglet existe.
        let plateformes: string[] | undefined;
        if (flux.accepter('MOT_CLE', 'sur')) {
          plateformes = [lirePlateforme(flux)];
          while (flux.accepter('MOT_CLE', 'et')) plateformes.push(lirePlateforme(flux));
        }
        ongletsApplication!.push({ titre, page, ...(icone ? { icone } : {}), ...(groupe ? { groupe } : {}), ...(plateformes ? { plateformes } : {}), ligne });
      };
      lignesDuBloc(flux, () => {
        // « groupe "Équipe" : » puis ses onglets, décalés : un intertitre dans le menu.
        if (estLeMot(flux.actuel(), 'groupe')) {
          flux.avancer();
          const groupe = flux.attendre('CHAINE', undefined, 'le titre du groupe entre guillemets').valeur;
          flux.attendre('PONCTUATION', ':', 'deux-points après le titre du groupe');
          lignesDuBloc(flux, () => lireOnglet(groupe));
          return;
        }
        lireOnglet();
      });
      if (ongletsApplication.length === 0) throw new ErreurSyntaxique('« onglets de l’application » attend au moins un onglet en dessous, décalé.', debut.ligne);
      if (avecOngletsLus) {
        // Un texte par nom et par badge, dans l'ordre : ils suivent les mêmes règles que ceux d'une page (langues, variables, calculs).
        const texteLu = (contenu: Expression, ligne: number): Instruction => ({ ...(phrases('texte "x"', ligne)[0] as Element), contenu });
        composants.push({ type: 'DefinitionComposant', nom: COMPOSANT_DES_ONGLETS, parametres: [], corps: ongletsLus.flatMap((o) => [texteLu(o.nom, o.ligne), texteLu(o.badge ?? { type: 'Chaine', parties: [], sansTraduction: true, ligne: o.ligne }, o.ligne)]), ligne: debut.ligne });
      }
      flux.sauterFinsDeLigne();
      continue;
    }

    // « menu de l'application "Fichier" : » puis ses commandes.
    if (estLeMot(flux.actuel(), 'menu') && estLeMot(flux.regarder(1), 'application') && flux.regarder(2).type === 'CHAINE') {
      flux.avancer();
      flux.avancer();
      const menu = flux.avancer().valeur;
      flux.attendre('PONCTUATION', ':', 'deux-points à la fin de la ligne');
      lignesDuBloc(flux, () => {
        const ligne = motAttendu(flux, 'commande', 'commande "Nouveau" avec raccourci "cmd+n" :');
        const titreCommande = flux.attendre('CHAINE', undefined, 'le titre de la commande entre guillemets').valeur;
        let touches: string | undefined;
        if (flux.accepter('MOT_CLE', 'avec')) {
          motAttendu(flux, 'raccourci', 'commande "Nouveau" avec raccourci "cmd+n" :');
          touches = flux.attendre('CHAINE', undefined, 'le raccourci entre guillemets').valeur.replace(/\b(cmd|commande)\b/gi, 'controle');
        }
        flux.attendre('PONCTUATION', ':', 'deux-points à la fin de la commande');
        commandesMenu.push({ type: 'Evenement', genre: 'commandeMenu', menuApplication: menu, titreCommande, ...(touches ? { touches } : {}), corps: analyserBloc(flux), ligne });
      });
      flux.sauterFinsDeLigne();
      continue;
    }

    // « mises a jour depuis "https://…" » : où l'application installée cherche ses nouvelles versions ; « mises a jour par le magasin » : Google Play.
    if (estLeMot(flux.actuel(), 'mises') && estLeMot(flux.regarder(1), 'jour')) {
      const debut = flux.avancer();
      flux.avancer();
      const exemple = 'mises a jour depuis "https://telechargements.exemple.fr/boutique"';
      if (estLeMot(flux.actuel(), 'par')) {
        flux.avancer();
        if (!estLeMot(flux.actuel(), 'magasin')) throw new ErreurSyntaxique('après « mises a jour par », on écrit « le magasin » : mises a jour par le magasin', debut.ligne);
        flux.avancer();
        if (!flux.verifier('FIN_LIGNE') && !flux.estFini()) throw new ErreurSyntaxique('« mises a jour par le magasin » s’écrit seul sur sa ligne.', debut.ligne);
        if (misesAJourMagasin) throw new ErreurSyntaxique('« mises a jour par le magasin » ne s’écrit qu’une fois par application.', debut.ligne);
        misesAJourMagasin = { ligne: debut.ligne };
        flux.sauterFinsDeLigne();
        continue;
      }
      if (!estLeMot(flux.actuel(), 'depuis')) throw new ErreurSyntaxique(`après « mises a jour », « depuis » puis l’adresse entre guillemets : ${exemple}`, debut.ligne);
      flux.avancer();
      if (!flux.verifier('CHAINE')) throw new ErreurSyntaxique(`il manque l’adresse entre guillemets : ${exemple}`, debut.ligne);
      const adresse = flux.avancer().valeur.trim();
      // Les nouvelles versions sont du code qui s'exécute : https seulement, sans mot de passe ni paramètre dans l'adresse.
      if (!/^https:\/\/[a-z0-9.-]+(:\d+)?(\/[^\s?#]*)?$/i.test(adresse)) {
        throw new ErreurSyntaxique(`« ${adresse} » ne convient pas pour des mises à jour : une adresse complète en https://, sans mot de passe, sans « ? » ni « # », par exemple ${exemple}`, debut.ligne);
      }
      if (misesAJour) throw new ErreurSyntaxique('« mises a jour depuis » ne s’écrit qu’une fois par application.', debut.ligne);
      misesAJour = { adresse: adresse.replace(/\/+$/, ''), ligne: debut.ligne };
      flux.sauterFinsDeLigne();
      continue;
    }

    // « vibration legere au toucher » : chaque toucher se sent sous le doigt.
    if (estLeMot(flux.actuel(), 'vibration') && estLeMot(flux.regarder(1), 'legere')) {
      const { ligne } = flux.avancer();
      flux.avancer();
      if (estLeMot(flux.actuel(), 'au')) flux.avancer();
      if (!estLeMot(flux.actuel(), 'toucher')) throw new ErreurSyntaxique('« vibration legere » se lit en entier : vibration legere au toucher.', ligne);
      flux.avancer();
      if (!flux.verifier('FIN_LIGNE') && !flux.estFini()) throw new ErreurSyntaxique('« vibration legere au toucher » s’écrit seul sur sa ligne.', ligne);
      if (vibrationAuToucher) throw new ErreurSyntaxique('« vibration legere au toucher » ne s’écrit qu’une fois par application.', ligne);
      vibrationAuToucher = { ligne };
      flux.sauterFinsDeLigne();
      continue;
    }

    // « pages gardees sur l'appareil » : ce que les pages ont lu s'affiche dès l'ouverture.
    if (estPagesGardees(flux)) {
      const lues = analyserPagesGardees(flux);
      if (pagesGardees) throw new ErreurSyntaxique('« pages gardees sur l’appareil » ne s’écrit qu’une fois : réunissez les pages sous une seule ligne.', lues.ligne);
      pagesGardees = lues;
      flux.sauterFinsDeLigne();
      continue;
    }

    // « liens profonds "magasin" » : les adresses magasin://… ouvrent les pages.
    if (estLeMot(flux.actuel(), 'liens') && estLeMot(flux.regarder(1), 'profonds')) {
      const debut = flux.avancer();
      flux.avancer();
      const schema = flux.attendre('CHAINE', undefined, 'le début des adresses entre guillemets : liens profonds "magasin"').valeur.toLowerCase();
      if (!/^[a-z][a-z0-9+.-]*$/.test(schema) || ['http', 'https', 'file', 'mailto', 'tel'].includes(schema)) {
        throw new ErreurSyntaxique(`« ${schema} » ne peut pas servir de début d’adresse : choisissez un mot propre à l’application, sans espace ni « : », par exemple liens profonds "magasin".`, debut.ligne);
      }
      if (liensProfonds) throw new ErreurSyntaxique('« liens profonds » ne s’écrit qu’une fois par application.', debut.ligne);
      let domaine: string | undefined;
      if (flux.accepter('MOT_CLE', 'et')) {
        if (!estLeMot(flux.actuel(), 'domaine')) flux.attendre('IDENTIFIANT', 'domaine', '« domaine » puis le site entre guillemets');
        flux.avancer();
        domaine = flux.attendre('CHAINE', undefined, 'le site entre guillemets : domaine "exemple.fr/essai"').valeur;
        if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/[A-Za-z0-9._~-]+)*$/.test(domaine)) {
          throw new ErreurSyntaxique(`« ${domaine} » n’est pas un domaine : écrivez seulement le site, sans https:// ni « / » à la fin, par exemple domaine "exemple.fr/essai".`, debut.ligne);
        }
      }
      liensProfonds = { schema, ...(domaine ? { domaine } : {}), ligne: debut.ligne };
      flux.sauterFinsDeLigne();
      continue;
    }

    // Les formes d'application spéciales : widget, activité en direct, raccourcis, voix, clavier…
    if (estUneForme(flux)) {
      analyserForme(flux, (formes ??= formesVides()));
      flux.sauterFinsDeLigne();
      continue;
    }

    // « paquet "dates-fr" version "1.0.0" » : ce fichier est le point d'entrée d'un paquet Humalis.
    if (estLeMot(flux.actuel(), 'paquet') && flux.regarder(1).type === 'CHAINE') {
      const debut = flux.avancer();
      const nom = flux.avancer().valeur;
      if (!estLeMot(flux.actuel(), 'version')) throw new ErreurSyntaxique(`on écrit : paquet "${nom}" version "1.0.0"`, debut.ligne);
      flux.avancer();
      const version = flux.attendre('CHAINE', undefined, 'le numéro de version entre guillemets (version "1.0.0")').valeur;
      if (paquetDeclare) throw new ErreurSyntaxique(`un fichier ne déclare qu'un paquet (« ${paquetDeclare.nom} », ligne ${paquetDeclare.ligne}).`, debut.ligne);
      paquetDeclare = { nom, version, ligne: debut.ligne };
      flux.sauterFinsDeLigne();
      continue;
    }

    // « paquet swift "https://…" version "1.2" » : une bibliothèque Swift pour les vues écrites à la main.
    if (estLeMot(flux.actuel(), 'paquet') && estLeMot(flux.regarder(1), 'swift')) {
      const debut = flux.avancer();
      flux.avancer();
      const adresse = flux.attendre('CHAINE', undefined, 'l’adresse du paquet entre guillemets').valeur;
      flux.attendre('IDENTIFIANT', 'version', '« version » puis le numéro entre guillemets');
      const version = flux.attendre('CHAINE', undefined, 'le numéro de version entre guillemets').valeur;
      let produit: string | undefined;
      if (estLeMot(flux.actuel(), 'produit')) {
        flux.avancer();
        produit = flux.attendre('CHAINE', undefined, 'le nom du produit entre guillemets').valeur;
      }
      (paquetsSwift ??= []).push({ adresse, version, ...(produit ? { produit } : {}), ligne: debut.ligne });
      flux.sauterFinsDeLigne();
      continue;
    }

    if (estLeMot(flux.actuel(), 'paquet') && estLeMot(flux.regarder(1), 'carte')) {
      const debut = flux.avancer();
      flux.avancer();
      const nom = flux.attendre('CHAINE', undefined, 'le composant ESP-IDF entre guillemets (« espace/nom »)').valeur;
      if (!/^[a-z0-9_][a-z0-9_-]*\/[a-z0-9_][a-z0-9_-]*$/.test(nom)) {
        throw new ErreurSyntaxique(`« ${nom} » n'est pas un nom de composant ESP-IDF : écrivez « espace/nom », comme « espressif/led_strip ».`, debut.ligne);
      }
      flux.attendre('IDENTIFIANT', 'version', '« version » puis le numéro entre guillemets');
      const version = flux.attendre('CHAINE', undefined, 'la version exacte entre guillemets (version "3.1.1")').valeur;
      if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version)) {
        throw new ErreurSyntaxique(`« ${version} » n'est pas une version exacte de composant ESP-IDF : écrivez trois nombres, comme « 3.1.1 ».`, debut.ligne);
      }
      (paquetsCarte ??= []).push({ nom, version, ligne: debut.ligne });
      flux.sauterFinsDeLigne();
      continue;
    }

    // « paquet android "groupe:nom" version "1.2" » (Gradle) et « paquet windows "Nom" version "1.2" » (NuGet) :
    // les bibliothèques des vues Kotlin et C# écrites à la main.
    if (estLeMot(flux.actuel(), 'paquet') && (estLeMot(flux.regarder(1), 'android') || estLeMot(flux.regarder(1), 'windows'))) {
      const debut = flux.avancer();
      const android = estLeMot(flux.avancer(), 'android');
      const nom = flux.attendre('CHAINE', undefined, android ? 'le paquet Gradle entre guillemets (« groupe:nom »)' : 'le nom du paquet NuGet entre guillemets').valeur;
      if (android && !/^[\w.-]+:[\w.-]+$/.test(nom)) throw new ErreurSyntaxique(`« ${nom} » n'est pas un paquet Gradle : écrivez « groupe:nom », par exemple « io.coil-kt:coil-compose ».`, debut.ligne);
      if (!android && !/^[A-Za-z0-9_][\w.-]*$/.test(nom)) throw new ErreurSyntaxique(`« ${nom} » n'est pas un nom de paquet NuGet : lettres, chiffres, points et tirets, par exemple « LiveChartsCore.SkiaSharpView.WPF ».`, debut.ligne);
      flux.attendre('IDENTIFIANT', 'version', '« version » puis le numéro entre guillemets');
      const version = flux.attendre('CHAINE', undefined, 'le numéro de version entre guillemets').valeur;
      if (!/^[\w.+-]+$/.test(version)) throw new ErreurSyntaxique(`« ${version} » n'est pas un numéro de version : écrivez par exemple « 2.7.0 ».`, debut.ligne);
      (android ? (paquetsAndroid ??= []) : (paquetsWindows ??= [])).push({ nom, version, ligne: debut.ligne });
      flux.sauterFinsDeLigne();
      continue;
    }

    // « utiliser dessin 3d "Ocean" sur web "…" et sur apple "…" » : un dessin 3d écrit à la main (jeux3d.ts).
    if (flux.verifier('MOT_CLE', 'utiliser') && estLeMot(flux.regarder(1), 'dessin')) {
      dessins3d.push(analyserDessin3d(flux));
      flux.sauterFinsDeLigne();
      continue;
    }

    // « utiliser composant » : une vue écrite à la main dans la langue de chaque plateforme (« sur apple "….swift"
    // et sur android "….kt" et sur windows "….cs" »). « utiliser module » : du JavaScript simple, sans framework,
    // pour le web et le bureau, qui peut avoir aussi ses vues natives.
    if (flux.verifier('MOT_CLE', 'utiliser') && (estLeMot(flux.regarder(1), 'composant') || estLeMot(flux.regarder(1), 'module'))) {
      const debut = flux.avancer();
      const estModule = estLeMot(flux.avancer(), 'module');
      const nom = flux.attendre('CHAINE', undefined, `le nom du ${estModule ? 'module' : 'composant'} entre guillemets`).valeur;
      let chemin: string | undefined;
      if (!estModule && estLeMot(flux.actuel(), 'depuis') && flux.regarder(1).type === 'CHAINE') {
        // L'ancienne forme JavaScript : un composant d'un autre framework n'a plus de place dans la page.
        const fichierJs = flux.regarder(1).valeur;
        throw new ErreurSyntaxique(
          `« utiliser composant » ne prend plus de fichier JavaScript. Pour une bibliothèque JavaScript, écrivez « utiliser module "${nom}" depuis "${fichierJs}" » : le module reçoit l'élément où dessiner et marche sur le web et le bureau. Pour une vue écrite à la main dans la langue d'une plateforme, écrivez « utiliser composant "${nom}" sur apple "….swift" », « sur android "….kt" » ou « sur windows "….cs" ».`,
          debut.ligne,
        );
      }
      if (estModule) {
        if (!estLeMot(flux.actuel(), 'depuis')) flux.attendre('IDENTIFIANT', 'depuis', '« depuis » suivi du chemin du fichier JavaScript');
        flux.avancer();
        chemin = flux.attendre('CHAINE', undefined, 'le chemin du fichier JavaScript entre guillemets').valeur;
      } else if (!estLeMot(flux.actuel(), 'sur')) {
        flux.attendre('IDENTIFIANT', 'sur', '« sur apple », « sur android » ou « sur windows » suivi du fichier natif');
      }
      // « sur apple "Carte.swift" et sur android "Carte.kt" et sur windows "Carte.cs" » : la vue écrite à la main,
      // dans la langue de chaque plateforme. « sur web "./ocean.js" et sur godot "./ocean.gd" » : un composant posé dans
      // une scène 3d (« Ocean a 0, 0, 0 »), dessin écrit à la main sur le web, script ou scène joints au projet Godot.
      const natifs: { apple?: string; android?: string; windows?: string; web?: string; godot?: string; unreal?: string } = {};
      const LANGUES = { apple: ['Swift', '.swift'], android: ['Kotlin', '.kt'], windows: ['C#', '.cs'], web: ['JavaScript', '.js'], godot: ['GDScript', '.gd'], unreal: ['C++', '.cpp'] } as const;
      while (estLeMot(flux.actuel(), 'sur') || (Object.keys(natifs).length > 0 && estLeMot(flux.actuel(), 'et') && estLeMot(flux.regarder(1), 'sur'))) {
        if (estLeMot(flux.actuel(), 'et')) flux.avancer();
        flux.avancer();
        const jeton = flux.avancer();
        const plateforme = normaliser(jeton.original ?? jeton.valeur);
        if (!(plateforme in LANGUES)) {
          throw new ErreurSyntaxique(`« ${jeton.valeur} » : une vue écrite à la main se donne pour apple (Swift), android (Kotlin) ou windows (C#) ; un composant posé dans une scène, aussi pour web (JavaScript), godot (GDScript ou scène Godot) et unreal (C++).`, jeton.ligne);
        }
        const p = plateforme as keyof typeof LANGUES;
        const [langue, extension] = LANGUES[p];
        if (natifs[p] !== undefined) throw new ErreurSyntaxique(`« sur ${p} » est donné deux fois pour « ${nom} ».`, jeton.ligne);
        const fichierNatif = flux.attendre('CHAINE', undefined, p === 'godot' ? 'le chemin du script .gd ou de la scène .tscn entre guillemets' : `le chemin du fichier ${langue} entre guillemets`).valeur;
        const minuscule = fichierNatif.toLowerCase();
        if (p === 'godot' && !minuscule.endsWith('.gd') && !minuscule.endsWith('.tscn')) throw new ErreurSyntaxique(`« ${fichierNatif} » : sur godot, le composant est un script GDScript (.gd) ou une scène Godot (.tscn).`, jeton.ligne);
        if (p === 'web' && !minuscule.endsWith('.js')) throw new ErreurSyntaxique(`« ${fichierNatif} » : sur web, le composant posé dans une scène est un dessin écrit en JavaScript, dans un fichier .js.`, jeton.ligne);
        if (p !== 'godot' && !minuscule.endsWith(extension)) throw new ErreurSyntaxique(`« ${fichierNatif} » : sur ${p}, la vue s'écrit en ${langue}, dans un fichier ${extension}.`, jeton.ligne);
        natifs[p] = fichierNatif;
      }
      // « avec microphone "Pour écrire ce que tu dis." et camera "…" » : ce que la vue demande à l'appareil.
      const acces: NonNullable<ComposantExterne['acces']> = {};
      if (flux.accepter('MOT_CLE', 'avec')) {
        do {
          const jeton = flux.avancer();
          const lu = normaliser(jeton.original ?? jeton.valeur);
          const demande = lu === 'micro' ? 'microphone' : lu;
          if (demande !== 'microphone' && demande !== 'camera' && demande !== 'position' && demande !== 'parole') throw new ErreurSyntaxique(`« ${jeton.original ?? jeton.valeur} » : une vue écrite à la main demande « microphone », « camera », « position » ou « parole » (la reconnaissance de la voix), suivi de sa raison : avec microphone "Pour écrire ce que tu dis."`, jeton.ligne);
          if (acces[demande] !== undefined) throw new ErreurSyntaxique(`« ${demande} » est demandé deux fois pour « ${nom} ».`, jeton.ligne);
          const raison = flux.actuel().type === 'CHAINE' ? flux.avancer().valeur.trim() : '';
          if (raison === '') throw new ErreurSyntaxique(`« avec ${demande} » donne sa raison entre guillemets, que l'appareil montre à la personne : avec ${demande} "Pour écrire ce que tu dis."`, jeton.ligne);
          acces[demande] = raison;
        } while (flux.accepter('MOT_CLE', 'et'));
        if (natifs.apple === undefined && natifs.android === undefined && natifs.windows === undefined) throw new ErreurSyntaxique(`« avec ${Object.keys(acces)[0]} » va avec une vue écrite pour apple, android ou windows ; dans un navigateur, c'est la page qui demande l'accès.`, debut.ligne);
      }
      if (!estModule && (natifs.web !== undefined || natifs.godot !== undefined || natifs.unreal !== undefined)) {
        // Le composant d'une scène : il rejoint les dessins écrits à la main (même place, mêmes réglages).
        if (!/^[A-Z][A-Za-z0-9]*$/.test(nom)) throw new ErreurSyntaxique(`un composant posé dans une scène a un nom qui commence par une majuscule, sans espace ni accent (« Ocean », « Fanion ») : c'est aussi son nom dans la scène (« ${nom.charAt(0).toUpperCase()}${nom.slice(1)} a 0, 0, 0 »).`, debut.ligne);
        dessins3d.push({ type: 'Dessin3d', nom, ...natifs, ligne: debut.ligne, composant: true });
        flux.sauterFinsDeLigne();
        continue;
      }
      if (natifs.web !== undefined || natifs.godot !== undefined || natifs.unreal !== undefined) throw new ErreurSyntaxique(`« sur web », « sur godot » et « sur unreal » vont avec « utiliser composant » : un module a déjà son fichier JavaScript (depuis "…").`, debut.ligne);
      composantsExternes.push({ type: 'ComposantExterne', nom, ...(chemin !== undefined ? { chemin } : {}), ligne: debut.ligne, ...(estModule ? { module: true as const } : {}), ...natifs, ...(Object.keys(acces).length > 0 ? { acces } : {}) });
      flux.sauterFinsDeLigne();
      continue;
    }

    // « utiliser texte "conditions" depuis "./conditions.txt" » : un fichier texte lu à la compilation, tel quel.
    if (flux.verifier('MOT_CLE', 'utiliser') && estLeMot(flux.regarder(1), 'texte') && flux.regarder(2).type === 'CHAINE') {
      const debut = flux.avancer();
      flux.avancer();
      const nom = flux.attendre('CHAINE', undefined, 'le nom du texte entre guillemets').valeur;
      if (!estLeMot(flux.actuel(), 'depuis')) throw new ErreurSyntaxique('écrivez « depuis » puis le chemin du fichier texte : utiliser texte "conditions" depuis "./conditions.txt".', debut.ligne);
      flux.avancer();
      const chemin = flux.attendre('CHAINE', undefined, 'le chemin du fichier texte entre guillemets').valeur;
      donneesFichiers.push({ nom, chemin, ligne: debut.ligne, texte: true });
      flux.sauterFinsDeLigne();
      continue;
    }

    if (flux.verifier('MOT_CLE', 'utiliser') && estLeMot(flux.regarder(1), 'donnees')) {
      const debut = flux.avancer();
      flux.avancer();
      const nom = flux.attendre('CHAINE', undefined, 'le nom des données entre guillemets').valeur;
      if (!estLeMot(flux.actuel(), 'depuis')) throw new ErreurSyntaxique('écrivez « depuis » puis le chemin du fichier CSV ou JSON.', debut.ligne);
      flux.avancer();
      const chemin = flux.attendre('CHAINE', undefined, 'le chemin du fichier CSV ou JSON entre guillemets').valeur;
      donneesFichiers.push({ nom, chemin, ligne: debut.ligne });
      flux.sauterFinsDeLigne();
      continue;
    }

    // « utiliser paquet "dates-fr" » : un paquet Humalis (paquets/ à côté du projet, puis node_modules/).
    if (flux.verifier('MOT_CLE', 'utiliser') && estLeMot(flux.regarder(1), 'paquet') && flux.regarder(2).type === 'CHAINE') {
      const debut = flux.avancer();
      flux.avancer();
      const nom = flux.avancer().valeur;
      // « version "1.2" » : les versions 1.2.x conviennent ; « version "1.2.3" », celle-là seulement.
      let version: string | undefined;
      if (estLeMot(flux.actuel(), 'version')) {
        flux.avancer();
        version = flux.attendre('CHAINE', undefined, 'la version entre guillemets (version "1.2")').valeur;
        if (!/^\d+(\.\d+){0,2}$/.test(version)) throw new ErreurSyntaxique(`« ${version} » n'est pas une version : écrivez « 1 », « 1.2 » ou « 1.2.3 ».`, debut.ligne);
      }
      paquetsHumalis.push({ nom, ligne: debut.ligne, ...(version ? { version } : {}) });
      flux.sauterFinsDeLigne();
      continue;
    }

    // « utiliser bibliotheque "m" : » : des fonctions écrites en C, utilisées par les cibles C et carte (bibliotheque.ts).
    if (flux.verifier('MOT_CLE', 'utiliser') && (
      (estLeMot(flux.regarder(1), 'bibliotheque') && flux.regarder(2).type === 'CHAINE')
      || (estLeMot(flux.regarder(1), 'code') && estLeMot(flux.regarder(2), 'c'))
    )) {
      fonctions.push(...analyserBibliotheque(flux, analyserTypeAnnote));
      flux.sauterFinsDeLigne();
      continue;
    }

    // « utiliser fichier "./panier.humalis" » : un autre fichier du projet.
    if (flux.verifier('MOT_CLE', 'utiliser') && estLeMot(flux.regarder(1), 'fichier')) {
      const debut = flux.avancer();
      flux.avancer();
      const chemin = flux.attendre('CHAINE', undefined, 'le chemin du fichier Humalis entre guillemets').valeur;
      fichiersHumalis.push({ chemin, ligne: debut.ligne });
      flux.sauterFinsDeLigne();
      continue;
    }

    // « utiliser icones "./icones.svg" » : des dessins que le projet apporte.
    if (flux.verifier('MOT_CLE', 'utiliser') && estLeMot(flux.regarder(1), 'icones')) {
      const debut = flux.avancer();
      flux.avancer();
      fichiersIcones.push({ chemin: flux.attendre('CHAINE', undefined, 'le chemin du fichier SVG entre guillemets').valeur, ligne: debut.ligne });
      flux.sauterFinsDeLigne();
      continue;
    }

    // « utiliser dossier "./images" » : tout un dossier de médias, recopié avec le site et les applications.
    if (flux.verifier('MOT_CLE', 'utiliser') && estLeMot(flux.regarder(1), 'dossier')) {
      const debut = flux.avancer();
      flux.avancer();
      dossiersMedias.push({ chemin: flux.attendre('CHAINE', undefined, 'le chemin du dossier entre guillemets, par exemple "./images"').valeur, ligne: debut.ligne });
      flux.sauterFinsDeLigne();
      continue;
    }

    if (flux.verifier('MOT_CLE', 'utiliser')) {
      const debut = flux.avancer();
      flux.attendre('MOT_CLE', 'style', '« style » après « utiliser »');
      const chemin = flux.attendre('CHAINE', undefined, 'le chemin du fichier CSS entre guillemets').valeur;
      const plateforme = flux.accepter('MOT_CLE', 'sur') ? lirePlateforme(flux) : undefined;
      // « utiliser style "./apple.swift" sur apple » : un style écrit dans la langue de la plateforme.
      const langue = langueDuStyle(chemin);
      if (langue !== 'css') {
        const { plateformes, nom: nomLangue } = PLATEFORMES_DU_STYLE[langue];
        if (plateforme === undefined || !plateformes.includes(plateforme)) {
          throw new ErreurSyntaxique(`« ${chemin} » est un style écrit en ${nomLangue} : il ne vaut que pour ${plateformes.map((x) => `« sur ${x} »`).join(', ').replace(/, ([^,]*)$/, ' ou $1')}. Écrivez par exemple « utiliser style "${chemin}" sur ${plateformes[0]} ».`, debut.ligne);
        }
      }
      fichiersStyle.push({ type: 'FichierStyle', chemin, ...(plateforme ? { plateforme } : {}), ligne: debut.ligne });
      flux.sauterFinsDeLigne();
      continue;
    }

    const page = analyserPage(flux);

    if (nomsVus.has(page.nom)) {
      throw new ErreurSyntaxique(
        `la page « ${page.nom} » est déjà déclarée plus haut`,
        page.ligne,
      );
    }

    nomsVus.add(page.nom);
    pages.push(page);
    flux.sauterFinsDeLigne();
  }

  // Les constantes du haut du fichier sont écrites en tête de chaque page et de chaque composant.
  const enTete = [...constantes, ...calculsPartages];
  if (enTete.length > 0) {
    for (const lieu of [...pages, ...composants, ...(entete ? [entete] : []), ...(pied ? [pied] : []), ...(ouverture ? [ouverture] : [])]) lieu.corps.unshift(...enTete.map((c) => ({ ...c })));
  }
  // Les constantes valent aussi dans les fonctions et dans « programme : » : chacun reçoit celles qu'il lit.
  if (constantes.length > 0) {
    for (const f of fonctions) f.corps.unshift(...constantesLues(constantes, f.corps, f.parametres.map((p) => p.nom)));
    if (programmePrincipal) programmePrincipal.corps.unshift(...constantesLues(constantes, programmePrincipal.corps, []));
    for (const corps of corpsEmbarques()) corps.unshift(...constantesLues(constantes, corps, []));
  }
  for (const lieu of [...pages, ...composants, ...(entete ? [entete] : []), ...(pied ? [pied] : []), ...(ouverture ? [ouverture] : [])]) lieu.corps = selonEnConditions(lieu.corps);
  // Les onglets donnent un menu aux cibles sans barre d'onglets : c'est aussi la barre latérale du Mac.
  if (ongletsApplication) {
    let groupeEnCours: string | undefined;
    // Des onglets seulement pour le téléphone (« sur ios et android ») vivent dans sa barre du bas : ils n'ajoutent aucun menu ailleurs.
    const pourLeTelephone = ongletsApplication.every((o) => o.plateformes?.every((p) => p === 'ios' || p === 'android'));
    const lignesDesOnglets: number[] = [];
    const liens = (pourLeTelephone ? [] : ongletsApplication).flatMap((o) => {
      const intertitre = o.groupe && o.groupe !== groupeEnCours ? [`        texte "${sansGuillemets(o.groupe)}" avec style "humalis-menu-groupe"`] : [];
      groupeEnCours = o.groupe;
      const lien = `lien "${sansGuillemets(o.titre)}"${versionsDesOnglets.get(o.titre) ?? ''} vers "${o.page}"${o.icone ? ` avec icone "${o.icone}"` : ''}`;
      // Un onglet propre à certaines plateformes : son lien du menu aussi.
      const lignes = [...intertitre, ...(o.plateformes ? [`        sur ${o.plateformes.join(' et ')} :`, `            ${lien}`] : [`        ${lien}`])];
      // Chaque ligne du menu se signale à celle de son onglet.
      lignesDesOnglets.push(...lignes.map(() => o.ligne));
      return lignes;
    }).join('\n');
    if (liens) {
      const menuOnglets = analyserSyntaxe(analyserLexique(`entete :\n    menu :\n${liens}\n`).map((t) => ({ ...t, ligne: lignesDesOnglets[t.ligne - 3] ?? ongletsApplication![0].ligne }))).entete!;
      if (entete) entete.corps.push(...menuOnglets.corps);
      else entete = menuOnglets;
    }
  }
  if (commandesMenu.length > 0) {
    if (pages.length === 0) throw new ErreurSyntaxique('« menu de l’application » demande au moins une page dans le fichier.', commandesMenu[0].ligne);
    pages[0].corps.push(...commandesMenu);
  }
  // Les styles écrits en Humalis deviennent des classes CSS, après le CSS écrit à la main.
  for (const s of stylesHumalis) styles.push({ type: 'BlocStyle', css: cssDuStyle(s, theme), ligne: s.ligne });
  const stylesDeclares = stylesHumalis.map((s) => ({ nom: s.nom, declarations: declarationsDuStyle(s, theme) }));
  for (const d of formes?.donneesLocales ?? []) partages.push(variableDeDonneeLocale(d));
  const programme: Programme = { type: 'Programme', ...(stylesDeclares.length ? { stylesHumalis: stylesDeclares } : {}), pages, ...(fichiersIcones.length ? { fichiersIcones } : {}), ...(dossiersMedias.length ? { dossiersMedias } : {}), ...(barreDessinee ? { barreDessinee } : {}), ...(ongletsApplication ? { ongletsApplication } : {}), ...(barreLaterale ? { barreLaterale } : {}), ...(barreSurOngletsSeulement ? { barreSurOngletsSeulement } : {}), ...(paquetsSwift ? { paquetsSwift } : {}), ...(formes ? { formes } : {}), ...(paquetsAndroid ? { paquetsAndroid } : {}), ...(paquetsWindows ? { paquetsWindows } : {}), ...(paquetsCarte ? { paquetsCarte } : {}), ...(liensProfonds ? { liensProfonds } : {}), ...(misesAJour ? { misesAJour } : {}), ...(misesAJourMagasin ? { misesAJourMagasin } : {}), ...(pagesGardees ? { pagesGardees } : {}), ...(vibrationAuToucher ? { vibrationAuToucher } : {}), ...(enTete.length > 0 ? { calculsPartages: enTete } : {}), styles, fichiersStyle, donneesFichiers, partages: [...partages, ...declarationsRos()], composantsExternes, composants, serveurs, ...(iasAppareil.length ? { iasAppareil } : {}), ...(agentsAppareil.length ? { agentsAppareil } : {}), sources, ...(experiences.length ? { experiences } : {}), fichiersHumalis, fonctions, ...(typesDeclares.length ? { typesDeclares } : {}), ...(roles.length ? { roles } : {}), ...(paquetDeclare ? { paquet: paquetDeclare } : {}), ...(paquetsHumalis.length ? { paquetsHumalis } : {}), ...(programmePrincipal ? { programme: programmePrincipal } : {}), ...(micrologicielLu() ? { micrologiciel: micrologicielLu()! } : {}), ...(pilotesLus().length ? { pilotes: pilotesLus() } : {}), ...(robots.length ? { robots } : {}), ...(mondes.length ? { mondes } : {}), ...(dessins3d.length ? { dessins3d } : {}), tests, ...(theme ? { theme } : {}), ...(site ? { site } : {}), ...(langues ? { langues } : {}), ...(traductions.length ? { traductions } : {}), ...(entete ? { entete } : {}), ...(pied ? { pied } : {}), ...(ouverture ? { ouverture } : {}) };
  // Les méthodes des types deviennent des fonctions du haut du fichier (src/parser/methodes.ts), avant le dépliage des actions.
  if (!garderLesMethodes) deplierMethodes(programme);
  // Les appels de fonctions d'actions sont remplacés par leur corps (src/parser/fonctionsActions.ts).
  const actions = deplierFonctionsActions(programme);
  if (actions.length) programme.fonctionsActions = actions;
  return programme;
}

/**
 * « ouverture pendant 1,8 secondes : » puis ses éléments, décalés. La durée va de 0,5 à 3 secondes : plus
 * courte, on ne voit rien ; plus longue, l'ouverture fait attendre à chaque lancement.
 */
function analyserOuverture(flux: FluxTokens): NonNullable<Programme['ouverture']> {
  const debut = flux.avancer();
  flux.avancer();
  const nombre = flux.actuel();
  const unite = nombre.type === 'NOMBRE' ? uniteDe(flux.regarder(1)) : undefined;
  if (!unite) throw new ErreurSyntaxique('« ouverture » dit sa durée : « ouverture pendant 1,8 secondes : ».', debut.ligne);
  flux.avancer();
  flux.avancer();
  const duree = Math.round(Number(nombre.valeur) * MILLISECONDES[unite]);
  if (duree < 500 || duree > 3000) {
    throw new ErreurSyntaxique(`une ouverture dure de 0,5 à 3 secondes : plus courte, on ne la voit pas ; plus longue, elle fait attendre à chaque lancement (ici ${String(duree / 1000).replace('.', ',')} s).`, debut.ligne);
  }
  flux.attendre('PONCTUATION', ':', 'deux-points après la durée de « ouverture », puis ses éléments en dessous, décalés');
  return { type: 'Disposition', genre: 'ouverture', duree, styles: [], classes: [], corps: analyserBloc(flux), ligne: debut.ligne };
}

/** « selon jour : », puis des « cas … : » et un « sinon : » décalés. */
function analyserSelon(flux: FluxTokens): Selon {
  const debut = flux.avancer();
  const valeur = analyserExpression(flux);
  flux.attendre('PONCTUATION', ':', 'deux-points après la valeur de « selon »');
  const cas: Selon['cas'] = [];
  let sinon: Instruction[] = [];
  flux.sauterFinsDeLigne();
  flux.attendre('INDENT', undefined, 'des lignes « cas … : » décalées sous « selon »');
  flux.sauterFinsDeLigne();
  while (!flux.verifier('DEDENT') && !flux.estFini()) {
    const ligne = flux.actuel().ligne;
    if (estLeMot(flux.actuel(), 'cas')) {
      flux.avancer();
      const valeurs: Expression[] = [];
      do valeurs.push(analyserExpression(flux));
      while (flux.accepter('MOT_CLE', 'ou'));
      flux.attendre('PONCTUATION', ':', 'deux-points après les valeurs du « cas »');
      cas.push({ valeurs, corps: analyserBloc(flux), ligne });
    } else if (flux.accepter('MOT_CLE', 'sinon')) {
      flux.attendre('PONCTUATION', ':', 'deux-points après « sinon »');
      sinon = analyserBloc(flux);
    } else {
      throw new ErreurSyntaxique('dans « selon », chaque ligne commence par « cas … : » ou « sinon : ».', ligne);
    }
    flux.sauterFinsDeLigne();
  }
  flux.accepter('DEDENT');
  return { type: 'Selon', valeur, cas, sinon, ligne: debut.ligne };
}

/** « selon » écrit dans une page : chaque « cas » devient un « si », seul ce qui s'affiche est concerné. */
function selonEnConditions(corps: Instruction[]): Instruction[] {
  return corps.map((i) => {
    switch (i.type) {
      case 'Selon': {
        let sinon = selonEnConditions(i.sinon);
        for (const cas of [...i.cas].reverse()) {
          const test = cas.valeurs
            .map((droite): Test => ({ type: 'Comparaison', gauche: i.valeur, operateur: 'egal', droite, ligne: cas.ligne }))
            .reduce((gauche, droite) => ({ type: 'Combinaison', operateur: 'ou', gauche, droite, ligne: cas.ligne }));
          sinon = [{ type: 'Condition', test, alors: selonEnConditions(cas.corps), sinon, ligne: cas.ligne }];
        }
        return sinon.length === 1 ? sinon[0] : { type: 'Bloc', genre: 'bloc', styles: [], classes: [], corps: sinon, ligne: i.ligne };
      }
      case 'Condition':
        return { ...i, alors: selonEnConditions(i.alors), sinon: selonEnConditions(i.sinon) };
      case 'Bloc':
      case 'Formulaire':
      case 'Boucle':
      case 'Fenetre':
        return { ...i, corps: selonEnConditions(i.corps) };
      default:
        return i;
    }
  });
}

/** « fonction remise avec prix et taux : », puis le corps décalé. */
export function analyserFonction(flux: FluxTokens): DefinitionFonction {
  const debut = flux.avancer();
  const { nom, parametres, retour } = analyserSignature(flux);
  const calculNatif = lireCalculNatif(flux, parametres, retour, debut.ligne);
  flux.attendre('PONCTUATION', ':', 'deux-points à la fin de la ligne « fonction », puis son corps en dessous, décalé');
  return { type: 'Fonction', nom, parametres, ...(retour ? { retour } : {}), corps: analyserBloc(flux), ...(calculNatif ? { calculNatif } : {}), ligne: debut.ligne };
}

/** « remise avec prix (nombre) et taux rend nombre » : le nom, les valeurs reçues et leur type, le type rendu. */
function analyserSignature(flux: FluxTokens): { nom: string; parametres: DefinitionFonction['parametres']; retour?: TypeAnnote } {
  const { nom } = flux.attendreNom('le nom de la fonction');
  const parametres: DefinitionFonction['parametres'] = [];
  if (flux.accepter('MOT_CLE', 'avec')) {
    do {
      const parametre = flux.attendreNom('le nom d\'une valeur que reçoit la fonction');
      // « avec a (point) » : le type de la valeur reçue, entre parenthèses.
      let type: TypeAnnote | undefined;
      if (flux.accepter('PONCTUATION', '(')) {
        type = analyserTypeAnnote(flux, `le type de « ${parametre.nom} » (texte, nombre, booleen, date, liste de nombres, dictionnaire, fonction, ou un type déclaré)`);
        flux.attendre('PONCTUATION', ')', `une parenthèse fermante ) après le type de « ${parametre.nom} »`);
      }
      parametres.push({ nom: parametre.nom, ...(type ? { type } : {}), ligne: parametre.ligne });
    } while (flux.accepter('MOT_CLE', 'et'));
  }
  // « … rend nombre : » : le type de la valeur rendue.
  let retour: TypeAnnote | undefined;
  if (estLeMot(flux.actuel(), 'rend') && !(flux.regarder(1).type === 'PONCTUATION' && flux.regarder(1).valeur === ':')) {
    flux.avancer();
    retour = analyserTypeAnnote(flux, 'le type de la valeur rendue (fonction distance avec a et b rend nombre :)');
  }
  return { nom, parametres, ...(retour ? { retour } : {}) };
}

/** Les mots d'un type simple, au singulier et au pluriel (« liste de nombres »). */
const TYPES_SIMPLES: Record<string, Exclude<TypeAnnote['genre'], 'liste' | 'nomme' | 'ensemble' | 'sorte' | 'tuple' | 'suite' | 'tableau'>> = {
  texte: 'texte', textes: 'texte', nombre: 'nombre', nombres: 'nombre', booleen: 'booleen', booleens: 'booleen',
  decimal: 'decimal', decimaux: 'decimal', octets: 'octets', image: 'image', images: 'image',
  formule: 'formule', formules: 'formule',
  date: 'date', dates: 'date', dictionnaire: 'dictionnaire', dictionnaires: 'dictionnaire', fonction: 'fonction', fonctions: 'fonction',
};

/**
 * Un type écrit dans le programme : « nombre », « liste de nombres » (« de » est écarté par le lexer), « liste de
 * listes de textes », ou le nom d'un type déclaré (« point », « liste de points »).
 */
export function analyserTypeAnnote(flux: FluxTokens, description: string): TypeAnnote {
  const type = analyserTypeAnnoteSeul(flux, description);
  // « client ou rien » : la valeur peut manquer.
  if (estLeMot(flux.actuel(), 'ou') && estLeMot(flux.regarder(1), 'rien')) {
    flux.avancer();
    flux.avancer();
    return { ...type, ouRien: true };
  }
  return type;
}

/** « entre -90 et 90 » après « nombre » : les bornes comprises, des nombres écrits. */
function lireBornesDuType(flux: FluxTokens, ligne: number): { min: number; max: number } | undefined {
  if (!estLeMot(flux.actuel(), 'entre')) return undefined;
  flux.avancer();
  const nombre = (): number => {
    const moins = flux.verifier('PONCTUATION', '-');
    if (moins) flux.avancer();
    const lu = flux.actuel();
    if (lu.type !== 'NOMBRE') throw new ErreurSyntaxique('« entre » est suivi de deux nombres écrits : nombre entre -90 et 90', ligne);
    flux.avancer();
    return (moins ? -1 : 1) * Number(lu.valeur);
  };
  const min = nombre();
  if (!flux.accepter('MOT_CLE', 'et')) throw new ErreurSyntaxique('on écrit : nombre entre -90 et 90', ligne);
  const max = nombre();
  if (max < min) throw new ErreurSyntaxique(`« entre ${min} et ${max} » : le premier nombre est le plus petit.`, ligne);
  return { min, max };
}

function analyserTypeAnnoteSeul(flux: FluxTokens, description: string): TypeAnnote {
  const token = flux.actuel();
  if (flux.accepter('PONCTUATION', '(')) {
    const elements = lireVirgules(flux, () => analyserTypeAnnote(flux, description));
    return { genre: 'tuple', elements, ligne: token.ligne };
  }
  // « quelque chose », « autre chose », « la meme chose » : une sorte libre (« la » est un petit mot, sauté).
  for (const [mot, nom] of [['quelque', 'quelque chose'], ['autre', 'autre chose'], ['meme', 'quelque chose']] as const) {
    if (estLeMot(token, mot) && estLeMot(flux.regarder(1), 'chose')) {
      flux.avancer();
      flux.avancer();
      return { genre: 'sorte', nom, ligne: token.ligne };
    }
  }
  if (!estUnNom(token) && token.type !== 'MOT_CLE') throw new ErreurSyntaxique(`il manque ${description}`, token.ligne);
  // « rend degres celsius », « (metres par seconde) » : un nombre de cette unité (l'embarqué). « (octets) » est
  // le type des données binaires (TYPES_SIMPLES), le même pour un fichier et pour un bus de la carte.
  const unite = uniteEcriteDansUnType(flux);
  if (unite) return { genre: 'nombre', unite, ligne: token.ligne };
  flux.avancer();
  const mot = normaliser(token.original ?? token.valeur);
  if (mot === 'liste' || mot === 'listes' || mot === 'ensemble' || mot === 'ensembles') {
    const genre = mot.startsWith('liste') ? 'liste' : 'ensemble';
    if (!flux.verifier('PONCTUATION', '(') && !estUnNom(flux.actuel()) && flux.actuel().type !== 'MOT_CLE') throw new ErreurSyntaxique(`on écrit le contenu ${genre === 'liste' ? 'de la liste : liste de nombres, liste de textes, liste de points' : "de l'ensemble : ensemble de textes, ensemble de nombres"}`, token.ligne);
    return { genre, de: analyserTypeAnnoteSeul(flux, description), ligne: token.ligne };
  }
  // « suite de nombres » : des valeurs produites à la demande.
  if ((mot === 'suite' || mot === 'suites') && (estUnNom(flux.actuel()) || flux.actuel().type === 'MOT_CLE' || flux.verifier('PONCTUATION', '('))) {
    return { genre: 'suite', de: analyserTypeAnnoteSeul(flux, description), ligne: token.ligne };
  }
  // « tableau de vente » : un tableau de données dont les lignes ont la forme du type.
  if ((mot === 'tableau' || mot === 'tableaux') && (estUnNom(flux.actuel()) || flux.actuel().type === 'MOT_CLE')) {
    return { genre: 'tableau', de: analyserTypeAnnoteSeul(flux, description), ligne: token.ligne };
  }
  if (mot === 'element' && estLeMot(flux.actuel(), 'xml')) {
    flux.avancer();
    return { genre: 'elementXml', ligne: token.ligne };
  }
  const simple = TYPES_SIMPLES[mot];
  if (simple === 'nombre') {
    // « nombre entier » : un nombre sans virgule ; « nombre entre -90 et 90 » : un contrat sur la valeur.
    const entier = estLeMot(flux.actuel(), 'entier') || estLeMot(flux.actuel(), 'entiers');
    if (entier) flux.avancer();
    const bornes = lireBornesDuType(flux, token.ligne);
    return { genre: 'nombre', ...(entier ? { entier: true as const } : {}), ...(bornes ? { bornes } : {}), ligne: token.ligne };
  }
  if (simple) return { genre: simple, ligne: token.ligne };
  // « boite de nombres », « paire de nombres et textes » : les sortes d'un type générique.
  const debutType = (t: Token) => estUnNom(t) || t.type === 'MOT_CLE' || (t.type === 'PONCTUATION' && t.valeur === '(');
  if (flux.liaisonAvant()?.valeur === 'de' && debutType(flux.actuel()) && !flux.verifier('MOT_CLE', 'rien')) {
    const arguments_: TypeAnnote[] = [analyserTypeAnnoteSeul(flux, description)];
    while (flux.verifier('MOT_CLE', 'et') && debutType(flux.regarder(1)) && !(flux.regarder(1).type === 'IDENTIFIANT' && flux.regarder(2).type === 'PONCTUATION' && flux.regarder(2).valeur === '(')) {
      flux.avancer();
      arguments_.push(analyserTypeAnnoteSeul(flux, description));
    }
    return { genre: 'nomme', nom: token.original ?? token.valeur, arguments: arguments_, ligne: token.ligne };
  }
  return { genre: 'nomme', nom: token.original ?? token.valeur, ligne: token.ligne };
}

/**
 * « p.prix » : un champ d'une donnée du serveur. Après le point, un mot du langage reste un nom (« erreur.page »).
 * « mien.deposer(5) » : un nom collé à une parenthèse après le point appelle une méthode.
 */
/** Vrai quand « .le » suit immédiatement le curseur (à `decalage`), même si « le » est un mot de liaison. */
function liaisonChampLe(flux: FluxTokens, decalage = 0): Token | undefined {
  const point = flux.regarder(decalage);
  const liaison = flux.liaisonA(decalage + 1);
  return point.type === 'PONCTUATION' && point.valeur === '.' && liaison?.valeur === 'le' && liaison.ligne === point.ligne
    ? liaison
    : undefined;
}

/** Lit le nom d'un champ de donnée ; « le » et « serveur » y sont acceptés sans changer leur sens ailleurs. */
function lireNomChampDonnee(flux: FluxTokens): { nom: string; ligne: number } {
  const liaison = flux.liaisonAvant();
  if (flux.verifier('PONCTUATION', ':') && liaison?.valeur === 'le' && liaison.ligne === flux.actuel().ligne) {
    flux.accepterLiaison('le');
    return { nom: liaison.original ?? liaison.valeur, ligne: liaison.ligne };
  }
  if (flux.verifier('MOT_CLE', 'serveur') && flux.regarder(1).type === 'PONCTUATION' && flux.regarder(1).valeur === ':') {
    const token = flux.avancer();
    return { nom: token.original ?? token.valeur, ligne: token.ligne };
  }
  return flux.attendreNom('le nom du champ');
}

function suiteDePoints(flux: FluxTokens, depart: Expression, ligne: number): Expression {
  let valeur = depart;
  while (flux.verifier('PONCTUATION', '.') && (liaisonChampLe(flux) || estMot(flux.regarder(1)))) {
    const liaisonLe = liaisonChampLe(flux);
    flux.avancer();
    let champ: Token;
    if (liaisonLe) {
      flux.accepterLiaison('le');
      champ = liaisonLe;
    } else {
      champ = flux.avancer();
    }
    let nom = champ.original ?? champ.valeur;
    if (estLeMot(champ, 'taille') && estLeMot(flux.actuel(), 'compressee')) {
      flux.avancer();
      nom = 'taille_compressee';
    } else if (estLeMot(champ, 'modifie') && flux.accepterLiaison('le')) {
      nom = 'modifie_le';
    }
    if (flux.verifier('PONCTUATION', '(')) {
      flux.avancer();
      const arguments_: Expression[] = [];
      if (!flux.accepter('PONCTUATION', ')')) {
        do arguments_.push(analyserExpression(flux));
        while (flux.accepter('PONCTUATION', ','));
        flux.attendre('PONCTUATION', ')', `une parenthèse fermante ) après les valeurs données à « ${nom} »`);
      }
      valeur = { type: 'AppelMethode', objet: valeur, methode: nom, arguments: arguments_, ligne };
    } else if (valeur.type === 'Reference' && valeur.nom === 'requete' && nom === 'entete' && flux.actuel().type === 'CHAINE') {
      valeur = { type: 'AppelMethode', objet: valeur, methode: nom, arguments: [analyserFacteurSeul(flux)], ligne };
    } else valeur = { type: 'AccesChamp', objet: valeur, champ: nom, ligne };
  }
  return valeur;
}

/** « type point : » puis, décalés, « x : nombre » et « y : nombre ». */
function analyserDeclarationType(flux: FluxTokens): DeclarationType {
  const debut = flux.avancer();
  const { nom } = flux.attendreNom('le nom du type (type point :)');
  // « de quelque chose et autre chose » : un type générique, dont les sortes se choisissent à l'emploi.
  const sortes: NonNullable<DeclarationType['sortes']> = [];
  if (flux.liaisonAvant()?.valeur === 'de' && estLeMot(flux.actuel(), 'quelque') && estLeMot(flux.regarder(1), 'chose')) {
    flux.avancer();
    flux.avancer();
    sortes.push('quelque chose');
    if (flux.verifier('MOT_CLE', 'et') && estLeMot(flux.regarder(1), 'autre') && estLeMot(flux.regarder(2), 'chose')) {
      flux.avancer();
      flux.avancer();
      flux.avancer();
      sortes.push('autre chose');
    }
  }
  // « qui respecte affichable et comparable » : les rôles que le type promet.
  const respecte: NonNullable<DeclarationType['respecte']> = [];
  if (estLeMot(flux.actuel(), 'qui') && estLeMot(flux.regarder(1), 'respecte')) {
    flux.avancer();
    flux.avancer();
    do {
      const role = flux.attendreNom('le nom d\'un rôle (type compte qui respecte affichable :)');
      respecte.push({ nom: role.nom, ligne: role.ligne });
    } while (flux.accepter('MOT_CLE', 'et'));
  }
  flux.attendre('PONCTUATION', ':', 'deux-points après le nom du type, puis ses champs en dessous, décalés (x : nombre)');
  const champs: DeclarationType['champs'] = [];
  const formes: NonNullable<DeclarationType['formes']> = [];
  const methodes: DefinitionFonction[] = [];
  const lireChamp = () => {
    const champ = flux.attendreNom('le nom d\'un champ du type (x : nombre)');
    flux.attendre('PONCTUATION', ':', `deux-points entre « ${champ.nom} » et son type (${champ.nom} : nombre)`);
    return { nom: champ.nom, type: analyserTypeAnnote(flux, `le type du champ « ${champ.nom} » (texte, nombre, booleen, date, liste de nombres…)`), ligne: champ.ligne };
  };
  chaqueLigne(flux, () => {
    // « fonction deposer avec montant (nombre) : » : une méthode, écrite après les champs.
    if (estLeMot(flux.actuel(), 'fonction') && estUnNom(flux.regarder(1))) {
      const avant = methodeEnCours;
      methodeEnCours = nom;
      try {
        methodes.push(analyserFonction(flux));
      } finally {
        methodeEnCours = avant;
      }
      return;
    }
    if (methodes.length > 0) throw new ErreurSyntaxique(`dans le type « ${nom} », les champs viennent d'abord, puis les fonctions.`, flux.actuel().ligne);
    // « cercle avec rayon : nombre » (ou « vide » seul) : une forme ; « rayon : nombre » : un champ.
    const suivant = flux.regarder(1);
    if (estUnNom(flux.actuel()) && ((suivant.type === 'MOT_CLE' && suivant.valeur === 'avec') || suivant.type === 'FIN_LIGNE' || suivant.type === 'DEDENT' || suivant.type === 'FIN_FICHIER')) {
      const forme = flux.attendreNom('le nom de la forme (cercle avec rayon : nombre)');
      const champsForme: DeclarationType['champs'] = [];
      if (flux.accepter('MOT_CLE', 'avec')) {
        do champsForme.push(lireChamp());
        while (flux.accepter('MOT_CLE', 'et'));
      }
      formes.push({ nom: forme.nom, champs: champsForme, ligne: forme.ligne });
      return;
    }
    champs.push(lireChamp());
  });
  if (formes.length > 0 && champs.length > 0) throw new ErreurSyntaxique(`le type « ${nom} » mêle des champs et des formes : écrivez une forme par ligne (cercle avec rayon : nombre), ou seulement des champs.`, debut.ligne);
  if (champs.length === 0 && formes.length === 0) throw new ErreurSyntaxique(`le type « ${nom} » n'a aucun champ : écrivez-les en dessous, décalés (x : nombre).`, debut.ligne);
  return { type: 'DeclarationType', nom, ...(sortes.length ? { sortes } : {}), champs, ...(formes.length ? { formes } : {}), ...(methodes.length ? { methodes } : {}), ...(respecte.length ? { respecte } : {}), ligne: debut.ligne };
}

/** Vrai pendant la lecture du bloc « programme : » : « option … » y est une option de la ligne de commande. */
let dansLeProgramme = false;

/** « option sortie (texte) = "resultat.txt" : "le fichier écrit" ». */
function analyserOption(flux: FluxTokens): OptionProgramme {
  const debut = flux.avancer();
  const { nom } = flux.attendreNom('le nom de l’option (option sortie (texte) : "le fichier écrit")');
  flux.attendre('PONCTUATION', '(', `le type de l’option entre parenthèses : option ${nom} (texte) : "…"`);
  const typeAnnote = analyserTypeAnnote(flux, `le type de « ${nom} » (texte, nombre, nombre entier ou booleen)`);
  flux.attendre('PONCTUATION', ')', `une parenthèse fermante ) après le type de « ${nom} »`);
  let defaut: OptionProgramme['defaut'];
  if (flux.accepter('PONCTUATION', '=')) {
    const negatif = flux.accepter('PONCTUATION', '-');
    const valeur = flux.avancer();
    if (valeur.type === 'CHAINE' && !negatif) defaut = valeur.valeur;
    else if (valeur.type === 'NOMBRE') defaut = (negatif ? -1 : 1) * Number(valeur.valeur);
    else if (estLeMot(valeur, 'vrai') || estLeMot(valeur, 'faux')) defaut = estLeMot(valeur, 'vrai');
    else throw new ErreurSyntaxique(`la valeur par défaut de « ${nom} » s’écrit telle quelle : un texte entre guillemets, un nombre, vrai ou faux.`, debut.ligne);
  }
  flux.attendre('PONCTUATION', ':', `deux-points puis l’aide de l’option : option ${nom} (…) : "ce qu’elle fait"`);
  const aide = flux.attendre('CHAINE', undefined, `l’aide de l’option entre guillemets : option ${nom} (…) : "ce qu’elle fait"`);
  return { type: 'OptionProgramme', nom, typeAnnote, ...(defaut !== undefined ? { defaut } : {}), aide: aide.valeur, ligne: debut.ligne };
}

/** Le type dont on lit une méthode : « ce compte » y désigne la fiche entière. */
let methodeEnCours: string | undefined;

/** « role affichable : » en début de ligne (`decalage` : après « interne ») ; ailleurs, « role » reste un nom. */
function estDeclarationRole(flux: FluxTokens, decalage: number): boolean {
  return estLeMot(flux.regarder(decalage), 'role') && estUnNom(flux.regarder(decalage + 1)) && flux.regarder(decalage + 2).type === 'PONCTUATION' && flux.regarder(decalage + 2).valeur === ':';
}

/** « role affichable : » puis, décalées, des signatures : « fonction description rend texte », sans deux-points ni corps. */
function analyserDeclarationRole(flux: FluxTokens): DeclarationRole {
  const debut = flux.avancer();
  const { nom } = flux.attendreNom('le nom du rôle (role affichable :)');
  flux.attendre('PONCTUATION', ':', 'deux-points après le nom du rôle, puis ses fonctions en dessous, décalées');
  const fonctions: DeclarationRole['fonctions'] = [];
  chaqueLigne(flux, () => {
    if (!estLeMot(flux.actuel(), 'fonction') || !estUnNom(flux.regarder(1))) throw new ErreurSyntaxique(`le rôle « ${nom} » contient des fonctions : « fonction description rend texte », une par ligne.`, flux.actuel().ligne);
    const ligne = flux.avancer().ligne;
    const signature = analyserSignature(flux);
    if (flux.verifier('PONCTUATION', ':')) throw new ErreurSyntaxique(`un rôle ne contient que des signatures : « ${signature.nom} » s'écrit sans deux-points ni corps ; son corps va dans chaque type qui respecte « ${nom} ».`, ligne);
    fonctions.push({ ...signature, ligne });
  });
  if (fonctions.length === 0) throw new ErreurSyntaxique(`le rôle « ${nom} » n'a aucune fonction : écrivez-les en dessous, décalées (fonction description rend texte).`, debut.ligne);
  return { type: 'DeclarationRole', nom, fonctions, ligne: debut.ligne };
}

/** Les noms des types déclarés (« type point : ») connus du parser : « point avec x 3 et y 4 » en crée une valeur. */
let typesConnus = new Set<string>();

/** Les types déclarés au niveau du fichier, repérés avant la lecture : un type peut servir avant sa déclaration. */
function typesDeclaresDans(tokens: Token[]): string[] {
  const noms: string[] = [];
  for (let i = 0; i + 2 < tokens.length; i++) {
    const avant = tokens[i - 1];
    const enDebut = i === 0 || avant?.type === 'FIN_LIGNE' || avant?.type === 'DEDENT';
    const deuxPoints = (k: number) => tokens[k]?.type === 'PONCTUATION' && tokens[k]!.valeur === ':';
    // « type boite de quelque chose et autre chose : » : les sortes sont sautées.
    let apres = i + 2;
    if (tokens[apres] && estLeMot(tokens[apres]!, 'quelque') && tokens[apres + 1] && estLeMot(tokens[apres + 1]!, 'chose')) {
      apres += 2;
      if (tokens[apres] && estLeMot(tokens[apres]!, 'et') && tokens[apres + 1] && estLeMot(tokens[apres + 1]!, 'autre')) apres += 3;
    }
    const respecte = tokens[apres] !== undefined && estLeMot(tokens[apres]!, 'qui') && tokens[apres + 1] !== undefined && estLeMot(tokens[apres + 1]!, 'respecte');
    if (enDebut && estLeMot(tokens[i]!, 'type') && estUnNom(tokens[i + 1]!) && (deuxPoints(apres) || respecte)) {
      noms.push(normaliser(tokens[i + 1]!.original ?? tokens[i + 1]!.valeur));
      // Les formes du type (« cercle avec rayon : nombre ») : « cercle avec rayon 3 » en crée une valeur.
      let j = apres;
      while (j < tokens.length && !deuxPoints(j) && tokens[j]!.type !== 'FIN_LIGNE') j++;
      j++;
      while (tokens[j]?.type === 'FIN_LIGNE') j++;
      if (tokens[j]?.type !== 'INDENT') continue;
      let profondeur = 0;
      for (j++; j < tokens.length; j++) {
        const t = tokens[j]!;
        if (t.type === 'INDENT') profondeur++;
        else if (t.type === 'DEDENT') {
          if (profondeur === 0) break;
          profondeur--;
        } else if (profondeur === 0 && ['INDENT', 'FIN_LIGNE'].includes(tokens[j - 1]!.type) && estUnNom(t) && tokens[j + 1]?.type === 'MOT_CLE' && tokens[j + 1]!.valeur === 'avec') {
          noms.push(normaliser(t.original ?? t.valeur));
        }
      }
    }
  }
  return noms;
}

/** Les types déclarés dans les autres fichiers du projet (« utiliser fichier ») : connus pendant la lecture de chacun. */
export function avecTypesDuProjet<T>(noms: string[], lire: () => T): T {
  const avant = typesConnus;
  typesConnus = new Set([...avant, ...noms.map((n) => normaliser(n))]);
  try {
    return lire();
  } finally {
    typesConnus = avant;
  }
}

/** Vrai si le token est ce mot, qu'il arrive en mot-clé ou en simple nom. */
export function estLeMot(token: Token, mot: string): boolean {
  return (
    (token.type === 'MOT_CLE' || token.type === 'IDENTIFIANT') &&
    normaliser(token.original ?? token.valeur) === mot
  );
}

/** Parcourt les lignes d'un bloc indenté, une par une. */
export function chaqueLigne(flux: FluxTokens, ligne: () => void): void {
  flux.sauterFinsDeLigne();
  if (!flux.accepter('INDENT')) return;
  flux.sauterFinsDeLigne();
  while (!flux.verifier('DEDENT') && !flux.estFini()) {
    ligne();
    flux.sauterFinsDeLigne();
  }
  flux.accepter('DEDENT');
}

/** Le mot d'un token, sans accent ni majuscule (« Créer » → « creer »). */
const motDe = (token: Token) => normaliser(token.original ?? token.valeur);

const estNomJetonServeur = (t: Token) => t.type === 'IDENTIFIANT' || (t.type === 'MOT_CLE' && !t.reserve);

function analyserServeur(flux: FluxTokens): Serveur {
  const debut = flux.avancer();
  const nom = flux.attendre('CHAINE', undefined, 'le nom du serveur entre guillemets').valeur;
  flux.attendre('PONCTUATION', ':', 'deux-points après le nom du serveur');
  const donnees: Donnee[] = [];
  const routes: Route[] = [];
  let connexionGoogle: number | undefined;
  let connexionApple: number | undefined;
  let connexionCleAcces: number | undefined;
  let doubleAuthentification: number | undefined;
  let moyensDouble: MoyenDouble[] | undefined;
  let appareilsConfiance: Serveur['appareilsConfiance'];
  let codeMotDePasse: number | undefined;
  let roles: string[] | undefined;
  let rolesDans: Serveur['rolesDans'];
  let refusDans: Serveur['refusDans'];
  let textesRefus: NonNullable<Serveur['textesRefus']> | undefined;
  let emails: Serveur['emails'];
  let invitations: Serveur['invitations'];
  let motDePasseOublie: Serveur['motDePasseOublie'];
  let inscriptionLibre: Serveur['inscriptionLibre'];
  let fidelite: Fidelite | undefined;
  const taches: TachePlanifiee[] = [];
  const websockets: NonNullable<Serveur['websockets']> = [];
  const salons: NonNullable<Serveur['salons']> = [];
  const blocsSalons: NonNullable<Serveur['blocsSalons']> = [];
  const tables: TableServeur[] = [];
  const documents: DocumentServeur[] = [];
  let ia: Serveur['ia'];
  const iasNommees: NonNullable<Serveur['iasNommees']> = [];
  const champsCompte: NonNullable<Serveur['champsCompte']> = [];
  let paiements: Serveur['paiements'];
  let droitIa: DroitIa | undefined;
  const agents: AgentServeur[] = [];
  const departs: NonNullable<Serveur['departs']> = [];
  let captureErreurs: Serveur['captureErreurs'];
  let journal: Serveur['journal'];
  let documentationApi: Serveur['documentationApi'];

  const discussions: NonNullable<Serveur['discussions']> = [];
  const salles: NonNullable<Serveur['salles']> = [];
  let comptesDu: Serveur['comptesDu'];
  const receveurs: NonNullable<Serveur['receveurs']> = [];
  const avantRequetes: NonNullable<Serveur['avantRequetes']> = [];
  const requetesLibres: NonNullable<Serveur['requetesLibres']> = [];
  const journauxScelles: NonNullable<Serveur['journauxScelles']> = [];
  // « directeur peut lire eleve » : les rôles sont peut-être déclarés dans un autre fichier (voir reunirServeurs).
  const rolesAttendus: { ligne: number }[] = [];
  const avecRoles = (): boolean | { ligne: number }[] => roles !== undefined || comptesDu !== undefined || (dansUnProjet && rolesAttendus);

  chaqueLigne(flux, () => {
    const token = flux.actuel();
    // « comptes du serveur "comptes" » : les comptes d'un autre service du projet (les articles sont ignorés).
    if (estLeMot(token, 'comptes') && estLeMot(flux.regarder(1), 'serveur') && flux.regarder(2).type === 'CHAINE') {
      flux.avancer();
      flux.avancer();
      if (comptesDu) throw new ErreurSyntaxique(`« comptes du serveur » est déjà écrit ligne ${comptesDu.ligne}.`, token.ligne);
      comptesDu = { serveur: flux.avancer().valeur, ligne: token.ligne };
      return;
    }
    // « avant chaque requete : » ou « avant chaque requete vers "commandes" : ».
    if (estLeMot(token, 'avant') && estLeMot(flux.regarder(1), 'chaque') && estLeMot(flux.regarder(2), 'requete')) {
      const exemple = 'avant chaque requete : (ou avant chaque requete vers "commandes" :)';
      flux.avancer();
      flux.avancer();
      flux.avancer();
      let route: string | undefined;
      if (estLeMot(flux.actuel(), 'vers')) {
        flux.avancer();
        route = flux.attendre('CHAINE', undefined, `le nom de la route entre guillemets : ${exemple}`).valeur;
      }
      flux.attendre('PONCTUATION', ':', `deux-points à la fin de la ligne : ${exemple}`);
      avantRequetes.push({ ...(route !== undefined ? { route } : {}), corps: analyserCorpsServeur(flux), ligne: token.ligne });
      return;
    }
    // « quand on recoit GET|POST|PUT|PATCH|DELETE "/…" [avec …] : » : une adresse libre.
    if (estLeMot(token, 'quand') && estLeMot(flux.regarder(1), 'on') && estLeMot(flux.regarder(2), 'recoit')) {
      const exemple = 'quand on recoit POST "/v1/envoi" avec titre : texte :';
      flux.avancer();
      flux.avancer();
      flux.avancer();
      const verbeJeton = flux.avancer();
      const methode = (verbeJeton.original ?? verbeJeton.valeur).toUpperCase();
      if (!['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(methode)) {
        throw new ErreurSyntaxique(`méthode HTTP inconnue « ${verbeJeton.original ?? verbeJeton.valeur} » : écrivez GET, POST, PUT, PATCH ou DELETE. Par exemple : ${exemple}`, verbeJeton.ligne);
      }
      const chemin = flux.attendre('CHAINE', undefined, `l'adresse entre guillemets : ${exemple}`).valeur;
      const parametres: { nom: string; type: TypeChamp; ligne: number }[] = [];
      if (estLeMot(flux.actuel(), 'avec')) {
        flux.avancer();
        do {
          const champ = flux.attendreNom('le nom de la valeur attendue');
          flux.attendre('PONCTUATION', ':', 'deux-points entre le nom de la valeur et son type (titre : texte)');
          parametres.push({ nom: champ.nom, type: analyserTypeChamp(flux), ligne: champ.ligne });
        } while (flux.accepter('MOT_CLE', 'et'));
      }
      flux.attendre('PONCTUATION', ':', `deux-points à la fin de la ligne : ${exemple}`);
      let qui: Qui | undefined;
      let ligneDroit: number | undefined;
      const rolesOption = avecRoles();
      const corps = analyserCorpsServeur(flux, (f) => {
        let i = 0;
        while (true) {
          const t = f.regarder(i);
          if (t.type === 'FIN_LIGNE' || t.type === 'FIN_FICHIER' || t.type === 'DEDENT') return false;
          if ((estLeMot(t, 'peut') || estLeMot(t, 'peuvent')) && estLeMot(f.regarder(i + 1), 'appeler')) break;
          i++;
        }
        const ligne = f.actuel().ligne;
        const mots: string[] = [];
        for (let k = 0; k < i; k++) mots.push(motDe(f.avancer()));
        f.avancer(); // peut / peuvent
        f.avancer(); // appeler
        const seul = mots[0] === 'seul' || mots[0] === 'seuls';
        const nommes = mots.slice(seul ? 1 : 0).filter((m) => m !== 'et' && m !== ',' && m !== 'admin');
        const lu: Qui | undefined = (
          { 'tout monde': 'tout_le_monde', connecte: 'connecte', 'utilisateur connecte': 'connecte', 'seul admin': 'admin', admin: 'admin' } as Record<string, Qui>
        )[mots.join(' ')] ?? (nommes.length > 0 && (seul || rolesOption) ? (`role:${nommes.join(',')}` as Qui) : undefined);
        if (!lu) throw new ErreurSyntaxique('qui peut appeler cette adresse ? Écrivez « tout le monde peut l\'appeler », « connecte peut l\'appeler » ou « seul … peut l\'appeler ».', ligne);
        if (lu.startsWith('role:') && !seul && Array.isArray(rolesOption)) rolesOption.push({ ligne });
        if (qui !== undefined) throw new ErreurSyntaxique(`qui peut appeler cette adresse est déjà écrit ligne ${ligneDroit}.`, ligne);
        qui = lu;
        ligneDroit = ligne;
        return true;
      });
      requetesLibres.push({
        type: 'RequeteLibre',
        methode: methode as 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
        chemin,
        ...(parametres.length ? { parametres } : {}),
        ...(qui !== undefined ? { qui, ligneDroit } : {}),
        corps,
        ligne: token.ligne,
      });
      return;
    }
    // « quand le serveur "commandes" signale "commande-validee" avec c : » : un message d'un autre service.
    if (estLeMot(token, 'quand') && estLeMot(flux.regarder(1), 'serveur') && flux.regarder(2).type === 'CHAINE') {
      const exemple = 'quand le serveur "commandes" signale "commande-validee" avec c :';
      flux.avancer();
      flux.avancer();
      const serveurSource = flux.avancer().valeur;
      if (!estLeMot(flux.actuel(), 'signale')) throw new ErreurSyntaxique(`on écrit : ${exemple}`, token.ligne);
      flux.avancer();
      const message = flux.attendre('CHAINE', undefined, `le nom du message entre guillemets : ${exemple}`).valeur;
      if (!estLeMot(flux.actuel(), 'avec')) throw new ErreurSyntaxique(`« avec » et le nom de la fiche reçue : ${exemple}`, token.ligne);
      flux.avancer();
      const variable = flux.attendreNom(`le nom de la fiche reçue : ${exemple}`).nom;
      flux.attendre('PONCTUATION', ':', 'deux-points à la fin de la ligne');
      receveurs.push({ serveur: serveurSource, message, variable, corps: analyserCorpsServeur(flux), ligne: token.ligne });
      return;
    }
    // Le multijoueur (salons.ts) : « salon "…" jusqu'a 8 joueurs », ses blocs, rattachés par le nom du salon.
    if (estLigneSalon(flux)) {
      if (estLeMot(token, 'salon')) salons.push(analyserLigneSalon(flux));
      else blocsSalons.push(analyserBlocSalon(flux, (f) => analyserCorpsServeur(f)));
      return;
    }
    if (estPhraseServeurTempsReel(flux)) {
      analyserPhraseServeurTempsReel(flux, { donnees, routes, discussions, salles });
      return;
    }
    if (estLeMot(token, 'quand') && estLeMot(flux.regarder(1), 'erreur') && estLeMot(flux.regarder(2), 'arrive')) {
      flux.avancer(); flux.avancer(); flux.avancer();
      flux.attendre('PONCTUATION', ':', 'deux-points après « quand une erreur arrive »');
      if (captureErreurs) throw new ErreurSyntaxique(`« quand une erreur arrive » est déjà écrit ligne ${captureErreurs.ligne}.`, token.ligne);
      let jeton: JetonSource | undefined;
      const corps = analyserCorpsServeur(flux, (f) => {
        if (!estJetonCapture(f)) return false;
        if (jeton) throw new ErreurSyntaxique(`le jeton de « quand une erreur arrive » est déjà écrit ligne ${jeton.ligne}.`, f.actuel().ligne);
        jeton = analyserJeton(f);
        return true;
      });
      captureErreurs = { corps, ...(jeton ? { jeton } : {}), ligne: token.ligne };
      return;
    }
    // « donnees de depart pour produit : » puis une fiche par ligne : « nom "Café", prix 3 ».
    if ((estLeMot(token, 'donnees') || estLeMot(token, 'donnee')) && estLeMot(flux.regarder(1), 'depart')) {
      flux.avancer();
      flux.avancer();
      if (!estLeMot(flux.actuel(), 'pour')) throw new ErreurSyntaxique('on écrit : donnees de depart pour produit :', token.ligne);
      flux.avancer();
      const donnee = flux.attendreNom('le nom de la donnée : donnees de depart pour produit :').nom;
      flux.attendre('PONCTUATION', ':', 'deux-points après le nom de la donnée');
      const fiches: (typeof departs)[number]['fiches'] = [];
      chaqueLigne(flux, () => {
        const ligne = flux.actuel().ligne;
        const champsFiche: (typeof fiches)[number]['champs'] = [];
        do {
          const champ = flux.attendreNom('le nom d\'un champ : nom "Café", prix 3');
          const valeur = valeurFixe(flux);
          if (valeur?.genre !== 'valeur') throw new ErreurSyntaxique(`après « ${champ.nom} », une valeur : un texte entre guillemets, un nombre, vrai ou faux`, champ.ligne);
          champsFiche.push({ champ: champ.nom, valeur: valeur.valeur, ligne: champ.ligne });
        } while (flux.accepter('PONCTUATION', ','));
        fiches.push({ champs: champsFiche, ligne });
      });
      departs.push({ donnee, fiches, ligne: token.ligne });
      return;
    }
    if (estLeMot(token, 'compte') && flux.regarder(1).valeur === ':') {
      flux.avancer();
      flux.avancer();
      chaqueLigne(flux, () => {
        const champ = flux.attendreNom('le nom du champ du compte');
        flux.attendre('PONCTUATION', ':', 'deux-points entre le nom du champ et son type');
        champsCompte.push({ nom: champ.nom, type: analyserTypeChamp(flux), ligne: champ.ligne });
      });
    } else if (estDroitIa(flux)) {
      const droit = analyserRegle(flux, avecRoles());
      if (droit.type === 'DroitIa') droitIa = droit;
    } else if (estDroitAgent(flux)) {
      throw new ErreurSyntaxique('« … peut parler a agent » s’écrit dans une route, par exemple : route "aide" : puis, en dessous, connecte peut parler a agent "conseiller".', token.ligne);
    } else if (estLeMot(token, 'agent') && estLeMot(flux.regarder(1), 'externe')) {
      throw new ErreurSyntaxique('« agent externe … peut … » s’écrit dans une route, par exemple : route "outils" : puis, en dessous, agent externe connecte peut lire produit.', token.ligne);
    } else if (estLeMot(token, 'agent') && flux.regarder(1).type === 'CHAINE') {
      agents.push(analyserAgentServeur(flux));
    } else if (estLeMot(token, 'paiements')) {
      paiements = analyserBesoin(flux, 'paiements', 'stripe', 'le service de paiement se branche dans le .env');
    } else if (estLeMot(token, 'ia') && flux.regarder(1).type === 'CHAINE') {
      // « ia "rapide" » : une IA nommée, réglée par HUMALIS_IA_RAPIDE_… ; rien d'autre sur la ligne.
      flux.avancer();
      const nom = flux.avancer().valeur;
      if (estLeMot(flux.actuel(), 'sur') && estLeMot(flux.regarder(1), 'appareil')) {
        throw new ErreurSyntaxique(`« ia "${nom}" sur l'appareil » se déclare en haut du fichier, pas dans un bloc « serveur ».`, token.ligne);
      }
      if (!flux.verifier('FIN_LIGNE') && !flux.estFini()) throw new ErreurSyntaxique(`« ia "${nom}" » s’écrit seul : le service se choisit dans le .env (HUMALIS_IA_${variableIa(nom) || 'RAPIDE'}_ADRESSE), pas dans le programme.`, token.ligne);
      iasNommees.push({ nom, ligne: token.ligne });
    } else if (estLeMot(token, 'ia')) {
      if (ia) throw new ErreurSyntaxique(`l’IA sans nom est déjà déclarée dans ce serveur (ligne ${ia.ligne}).`, token.ligne);
      ia = analyserBesoin(flux, 'ia', 'anthropic', 'le service d’IA se choisit dans le .env');
    } else if (estTache(flux)) {
      taches.push(analyserTache(flux));
    } else if (estLeMot(token, 'websocket') && flux.regarder(1).type === 'CHAINE') {
      websockets.push(analyserWebsocket(flux));
    } else if (estLeMot(token, 'table') && estNomJetonServeur(flux.regarder(1)) && flux.regarder(2).valeur === ':') {
      tables.push(analyserTable(flux));
    } else if (estLeMot(token, 'document') && flux.regarder(1).type === 'CHAINE') {
      documents.push(analyserDocument(flux));
    } else if (estLeMot(token, 'documentation')) {
      // « documentation de l'api », « documentation de l'api pour admin » : GET /openapi.json et /documentation.
      flux.avancer();
      if (estLeMot(flux.actuel(), 'de')) flux.avancer();
      if (!estLeMot(flux.actuel(), 'api')) throw new ErreurSyntaxique('écris « documentation de l\'api » (ou « documentation de l\'api pour admin »).', token.ligne);
      flux.avancer();
      let pour: 'tous' | 'admin' = 'tous';
      if (estLeMot(flux.actuel(), 'pour')) {
        flux.avancer();
        const qui = flux.actuel();
        if (!estLeMot(qui, 'admin')) throw new ErreurSyntaxique(`la documentation de l'api se lit par tout le monde, ou seulement par les admins : écris « documentation de l'api » ou « documentation de l'api pour admin »${qui.type === 'IDENTIFIANT' || qui.type === 'MOT_CLE' ? ` (pas « pour ${qui.original ?? qui.valeur} »)` : ''}.`, token.ligne);
        flux.avancer();
        pour = 'admin';
      }
      if (documentationApi) throw new ErreurSyntaxique(`« documentation de l'api » est déjà écrit ligne ${documentationApi.ligne}.`, token.ligne);
      documentationApi = { pour, ligne: token.ligne };
    } else if (estJournalScelle(flux)) {
      journauxScelles.push(analyserJournalScelle(flux, { chaqueLigne, regle: (f) => analyserRegle(f, avecRoles()) }));
    } else if (estJournal(flux)) {
      // « journal a partir de avertissement », « journal en json » : une fois, sous « serveur … : ».
      const lu = analyserJournal(flux, analyserExpression);
      if (lu.type === 'ecrire') throw new ErreurSyntaxique('« journal "…" » écrit un événement : il va dans une action, une tâche ou « quand … » du serveur. Ici, sous « serveur … : », seuls « journal a partir de avertissement » et « journal en json » se règlent.', lu.ligne);
      journal = { ...journal, ...(lu.seuil ? { seuil: lu.seuil } : {}), ...(lu.json ? { json: true as const } : {}), ligne: journal?.ligne ?? lu.ligne };
    } else if (estLeMot(token, 'donnee')) {
      donnees.push(analyserDonnee(flux));
    } else if (estLeMot(token, 'route')) {
      routes.push(analyserRoute(flux, avecRoles()));
    } else if (estLeMot(token, 'double') && estLeMot(flux.regarder(1), 'authentification')) {
      // « double authentification » : un code à six chiffres après le mot de passe.
      flux.avancer();
      flux.avancer();
      if (doubleAuthentification !== undefined) throw new ErreurSyntaxique(`« double authentification » est déjà écrit ligne ${doubleAuthentification}.`, token.ligne);
      doubleAuthentification = token.ligne;
      moyensDouble = analyserMoyensDouble(flux, token.ligne);
    } else if (estLeMot(token, 'appareils') && estLeMot(flux.regarder(1), 'confiance')) {
      // « appareils de confiance pendant 30 jours » : l'appareil connu ouvre la connexion.
      if (appareilsConfiance) throw new ErreurSyntaxique(`« appareils de confiance » est déjà écrit ligne ${appareilsConfiance.ligne}.`, token.ligne);
      appareilsConfiance = analyserAppareilsConfiance(flux);
    } else if (estLeMot(token, 'code') && estLeMot(flux.regarder(1), 'avant')) {
      codeMotDePasse = analyserCodeAvant(flux);
    } else if (estLeMot(token, 'connexion') && estLeMot(flux.regarder(1), 'par') && estLeMot(flux.regarder(2), 'cle') && estLeMot(flux.regarder(3), 'acces')) {
      // « connexion par cle d'acces » : sans mot de passe.
      flux.avancer(); flux.avancer(); flux.avancer(); flux.avancer();
      connexionCleAcces = token.ligne;
    } else if (estLeMot(token, 'connexion')) {
      // « connexion google », « connexion apple » : les portes en plus de l'email et du mot de passe.
      flux.avancer();
      const fournisseur = flux.actuel();
      if (motDe(fournisseur) !== 'google' && motDe(fournisseur) !== 'apple') {
        throw new ErreurSyntaxique(`après « connexion », écrivez le fournisseur : connexion google, connexion apple ou connexion par cle d'acces`, token.ligne);
      }
      flux.avancer();
      if (motDe(fournisseur) === 'apple') connexionApple = token.ligne;
      else connexionGoogle = token.ligne;
    } else if (estLeMot(token, 'refus') && estLeMot(flux.regarder(1), 'dans')) {
      flux.avancer();
      flux.avancer();
      const cle = flux.attendre('CHAINE', undefined, 'le nom de la clé entre guillemets : refus dans "message"').valeur;
      if (refusDans) throw new ErreurSyntaxique(`« refus dans » est déjà écrit ligne ${refusDans.ligne}.`, token.ligne);
      refusDans = { cle, ligne: token.ligne };
    } else if (estLeMot(token, 'texte') && estLeMot(flux.regarder(1), 'refus')) {
      flux.avancer();
      flux.avancer();
      const sorteTok = flux.actuel();
      const sorte = motDe(sorteTok);
      if (sorte !== 'introuvable' && sorte !== 'interdit' && sorte !== 'donnees' && sorte !== 'session' && sorte !== 'csrf') {
        throw new ErreurSyntaxique(`après « texte du refus », écrivez introuvable, interdit, donnees, session ou csrf (trouvé « ${sorteTok.original ?? sorteTok.valeur} »)`, token.ligne);
      }
      flux.avancer();
      const fr = flux.attendre('CHAINE', undefined, `le texte entre guillemets : texte du refus ${sorte} "…"`).valeur;
      let en: string | undefined;
      if (estLeMot(flux.actuel(), 'en') && estLeMot(flux.regarder(1), 'anglais')) {
        flux.avancer();
        flux.avancer();
        en = flux.attendre('CHAINE', undefined, 'le texte en anglais entre guillemets : … en anglais "…"').valeur;
      }
      if (textesRefus?.[sorte]) throw new ErreurSyntaxique(`« texte du refus ${sorte} » est déjà écrit ligne ${textesRefus[sorte]!.ligne}.`, token.ligne);
      textesRefus ??= {};
      textesRefus[sorte] = { fr, ...(en !== undefined ? { en } : {}), ligne: token.ligne };
    } else if (estLeMot(token, 'roles')) {
      // « roles directeur, enseignant et parent ».
      flux.avancer();
      roles = [];
      while (!flux.verifier('FIN_LIGNE') && !flux.estFini()) {
        const mot = flux.avancer();
        // « … dans chaque boutique selon membre » : le même compte est gérant ici, vendeur là.
        if (motDe(mot) === 'dans' && estLeMot(flux.actuel(), 'chaque')) {
          flux.avancer();
          const groupe = flux.attendreNom('ce qui réunit les personnes : roles gerant et vendeur dans chaque boutique selon membre').nom;
          if (!estLeMot(flux.actuel(), 'selon')) throw new ErreurSyntaxique(`dites quelle donnée garde le rôle de chacun : roles ${roles.join(', ')} dans chaque ${groupe} selon membre`, token.ligne);
          flux.avancer();
          rolesDans = { groupe, selon: flux.attendreNom('la donnée qui garde le rôle de chacun : … selon membre').nom, ligne: token.ligne };
          break;
        }
        if (motDe(mot) !== 'et' && mot.valeur !== ',') roles.push(motDe(mot));
      }
    } else if (estLeMot(token, 'emails')) {
      emails = analyserBesoin(flux, 'emails', 'brevo', 'le serveur d’envoi (SMTP) se choisit dans le .env');
    } else if (estLeMot(token, 'invitations')) {
      flux.avancer();
      invitations = { page: pageDuLien(flux, 'invitations'), ligne: token.ligne };
    } else if (estLeMot(token, 'mot') && estLeMot(flux.regarder(1), 'passe') && estLeMot(flux.regarder(2), 'oublie')) {
      flux.avancer();
      flux.avancer();
      flux.avancer();
      motDePasseOublie = { page: pageDuLien(flux, 'mot de passe oublie'), ligne: token.ligne };
    } else if (estLeMot(token, 'inscription') && estLeMot(flux.regarder(1), 'libre')) {
      if (inscriptionLibre) throw new ErreurSyntaxique(`« inscription libre » est déjà écrite ligne ${inscriptionLibre.ligne}.`, token.ligne);
      inscriptionLibre = analyserInscriptionLibre(flux);
    } else if (estLeMot(token, 'fidelite')) {
      if (fidelite) throw new ErreurSyntaxique(`un serveur n'a qu'une seule « fidelite » : elle est déjà écrite ligne ${fidelite.ligne}.`, token.ligne);
      fidelite = analyserFidelite(flux);
    } else {
      throw new ErreurSyntaxique(
        `dans un serveur, on écrit « donnee … : », « route "…" : », « fidelite par … de … : », « connexion google », « emails », « invitations vers "…" » ou « mot de passe oublie vers "…" », mais « ${token.original ?? token.valeur} » a été trouvé`,
        token.ligne,
      );
    }
  });

  completerServeur({ donnees, routes, champsCompte });
  // Dans un projet, les rôles sont peut-être dans un autre fichier : « ses membres » se remplace une fois tous les fichiers lus.
  if (!dansUnProjet) remplacerSesMembres([routes, journauxScelles], rolesDans ? roles : undefined);

  return {
    type: 'Serveur',
    nom,
    donnees,
    routes,
    ...(captureErreurs ? { captureErreurs } : {}),
    ...(journal ? { journal } : {}),
    ...(documentationApi ? { documentationApi } : {}),
    ...(comptesDu ? { comptesDu } : {}),
    ...(receveurs.length ? { receveurs } : {}),
    ...(avantRequetes.length ? { avantRequetes } : {}),
    ...(requetesLibres.length ? { requetesLibres } : {}),
    ...(journauxScelles.length ? { journauxScelles } : {}),
    ...(departs.length ? { departs } : {}),
    ...(discussions.length ? { discussions } : {}),
    ...(salles.length ? { salles } : {}),
    ...(connexionGoogle !== undefined ? { connexionGoogle } : {}),
    ...(connexionApple !== undefined ? { connexionApple } : {}),
    ...(connexionCleAcces !== undefined ? { connexionCleAcces } : {}),
    ...(doubleAuthentification !== undefined ? { doubleAuthentification } : {}),
    ...(moyensDouble ? { moyensDouble } : {}),
    ...(appareilsConfiance ? { appareilsConfiance } : {}),
    ...(codeMotDePasse !== undefined ? { codeMotDePasse } : {}),
    ...(roles?.length ? { roles } : {}),
    ...(rolesDans ? { rolesDans } : {}),
    ...(refusDans ? { refusDans } : {}),
    ...(textesRefus ? { textesRefus } : {}),
    ...(taches.length ? { taches } : {}),
    ...(websockets.length ? { websockets } : {}),
    ...(salons.length ? { salons } : {}),
    ...(blocsSalons.length ? { blocsSalons } : {}),
    ...(tables.length ? { tables } : {}),
    ...(documents.length ? { documents } : {}),
    ...(ia ? { ia } : {}),
    ...(champsCompte.length ? { champsCompte } : {}),
    ...(paiements ? { paiements } : {}),
    ...(droitIa ? { droitIa } : {}),
    ...(agents.length ? { agents } : {}),
    ...(iasNommees.length ? { iasNommees } : {}),
    ...(emails ? { emails } : {}),
    ...(invitations ? { invitations } : {}),
    ...(motDePasseOublie ? { motDePasseOublie } : {}),
    ...(inscriptionLibre ? { inscriptionLibre } : {}),
    ...(fidelite ? { fidelite } : {}),
    ...(rolesAttendus.length && !roles && !comptesDu ? { rolesAttendus } : {}),
    ligne: debut.ligne,
  };
}

/**
 * Ce que les routes d'un serveur ajoutent à ses données : le champ « paye », le champ « auteur », les comptes. Rejoué
 * quand un serveur écrit dans plusieurs fichiers est réuni : une route lit souvent une donnée d'un autre fichier.
 */
export function completerServeur({ donnees, routes, champsCompte = [] }: Pick<Serveur, 'donnees' | 'routes' | 'champsCompte'>): void {
  // Une donnée payée reçoit un champ « paye », que seul le serveur écrit.
  for (const route of routes) {
    if (!route.apresPaiement) continue;
    const payee = donnees.find((d) => d.nom === route.apresPaiement!.donnee);
    if (payee && !payee.champs.some((c) => c.regle?.genre === 'depart' && c.regle.paiement)) {
      payee.champs.push({ nom: 'paye', type: { genre: 'booleen' }, regle: { genre: 'depart', valeur: { genre: 'valeur', valeur: false }, paiement: true }, ligne: route.apresPaiement.ligne });
    }
  }

  // « seul son auteur peut … » : la donnée garde le compte qui a créé chaque fiche.
  for (const regle of routes.flatMap((r) => r.regles)) {
    if (!regle.auteur) continue;
    const lue = donnees.find((d) => d.nom === regle.donnee);
    if (lue && !lue.champs.some((c) => c.nom === 'auteur')) lue.champs.push({ nom: 'auteur', type: { genre: 'texte' }, regle: { genre: 'auteur' }, ligne: regle.ligne });
  }

  // « comptes » dans une règle : les comptes de la connexion, s'il n'existe pas de donnée de ce nom.
  const regleComptes = routes.flatMap((r) => r.regles).find((r) => r.donnee === 'comptes');
  if (regleComptes && !donnees.some((d) => d.nom === 'comptes')) {
    const champ = (nom: string) => ({ nom, type: { genre: 'texte' as const }, ligne: regleComptes.ligne });
    donnees.push({ type: 'Donnee', nom: 'comptes', champs: [...['email', 'role', 'statut'].map(champ), ...champsCompte], comptes: true, ligne: regleComptes.ligne });
  }
}

/** « inscription libre comme client vers "confirmation" » : le rôle du nouveau compte, puis la page du lien de confirmation. */
function analyserInscriptionLibre(flux: FluxTokens): NonNullable<Serveur['inscriptionLibre']> {
  const debut = flux.avancer();
  flux.avancer();
  const comme = flux.actuel();
  const role = flux.regarder(1);
  const vers = flux.regarder(2);
  const page = flux.regarder(3);
  if (!estLeMot(comme, 'comme') || (role.type !== 'IDENTIFIANT' && role.type !== 'MOT_CLE') || !estLeMot(vers, 'vers') || page.type !== 'CHAINE') {
    throw new ErreurSyntaxique('on écrit : inscription libre comme client vers "confirmation"', debut.ligne);
  }
  flux.avancer();
  flux.avancer();
  flux.avancer();
  flux.avancer();
  return { role: motDe(role), page: page.valeur, ligne: debut.ligne };
}

/** « vers "bienvenue" » : la page qu'ouvre le lien d'un e-mail. */
function pageDuLien(flux: FluxTokens, ligne: string): string {
  const exemple = `« ${ligne} » est suivi de la page qu'ouvre le lien : ${ligne} vers "bienvenue"`;
  if (!estLeMot(flux.actuel(), 'vers')) throw new ErreurSyntaxique(exemple, flux.actuel().ligne);
  flux.avancer();
  if (flux.actuel().type !== 'CHAINE') throw new ErreurSyntaxique(exemple, flux.actuel().ligne);
  return flux.avancer().valeur;
}

/**
 * « fidelite par telephone de commande : », puis « 1 tampon par commande livree »
 * et « apres 5 tampons, recompense "Un maillot offert" ». L'analyse vérifie le sens
 * (les champs, les nombres entiers) : ici, on lit seulement les mots.
 */
function analyserFidelite(flux: FluxTokens): Fidelite {
  const debut = flux.avancer();
  flux.attendre('MOT_CLE', 'par', '« par » suivi du champ qui désigne le client (fidelite par telephone de commande)');
  const champ = flux.attendreNom('le nom du champ qui désigne le client').nom;
  const donnee = flux.attendreNom('le nom de la donnée').nom;
  flux.attendre('PONCTUATION', ':', 'deux-points après « fidelite par … de … »');

  const fidelite: Fidelite = { type: 'Fidelite', champ, donnee, ligne: debut.ligne };
  chaqueLigne(flux, () => {
    const token = flux.actuel();
    if (estLeMot(token, 'apres')) {
      flux.avancer();
      const tampons = lireTampons(flux);
      // « apres 5 tampons, recompense » : la virgule se lit si elle est écrite.
      flux.accepter('PONCTUATION', ',');
      if (motDe(flux.actuel()) !== 'recompense') {
        throw new ErreurSyntaxique(`après « apres ${tampons} tampons », écrivez la récompense : recompense "Un cadeau"`, flux.actuel().ligne);
      }
      flux.avancer();
      fidelite.objectif = { tampons, recompense: flux.attendre('CHAINE', undefined, 'la récompense entre guillemets').valeur, ligne: token.ligne };
    } else if (token.type === 'NOMBRE' || (token.type === 'PONCTUATION' && token.valeur === '-')) {
      const tampons = lireTampons(flux);
      flux.attendre('MOT_CLE', 'par', '« par » suivi de la donnée et de son statut (1 tampon par commande livree)');
      const cible = flux.attendreNom('le nom de la donnée').nom;
      const statut = flux.attendreNom('le statut qui donne le tampon').nom;
      fidelite.gain = { tampons, donnee: cible, statut, ligne: token.ligne };
    } else {
      throw new ErreurSyntaxique(
        `dans « fidelite », on écrit « 1 tampon par commande livree » et « apres 5 tampons, recompense "…" », mais « ${token.original ?? token.valeur} » a été trouvé`,
        token.ligne,
      );
    }
  });
  return fidelite;
}

/** « 5 tampons » ou « 1 tampon » : le nombre, tel qu'il est écrit (l'analyse refuse ce qui n'est pas un entier positif). */
function lireTampons(flux: FluxTokens): number {
  const negatif = flux.accepter('PONCTUATION', '-');
  const nombre = Number(flux.attendre('NOMBRE', undefined, 'le nombre de tampons').valeur);
  const mot = flux.actuel();
  if (motDe(mot) !== 'tampon' && motDe(mot) !== 'tampons') {
    throw new ErreurSyntaxique(`après le nombre, écrivez « tampon » ou « tampons » : ${nombre} tampons`, mot.ligne);
  }
  flux.avancer();
  return negatif ? -nombre : nombre;
}

export function analyserDonnee(flux: FluxTokens, ouverte = false): Donnee {
  const debut = flux.avancer();
  const { nom } = flux.attendreNom('le nom de la donnée');
  // « donnee commande par boutique : », « donnee message par compte : ».
  let par: string | undefined;
  if (!ouverte && estLeMot(flux.actuel(), 'par')) {
    flux.avancer();
    par = flux.attendreNom('ce qui sépare les fiches : donnee commande par boutique').nom;
  }
  // « donnee commande dans la table "orders" : » (« la » est une liaison) : une table qui existe déjà.
  let table: Donnee['table'];
  if (!ouverte && estLeMot(flux.actuel(), 'dans') && estLeMot(flux.regarder(1), 'table')) {
    const { ligne } = flux.avancer();
    flux.avancer();
    table = { nom: flux.attendre('CHAINE', undefined, `le nom de la table entre guillemets : donnee ${nom} dans la table "orders"`).valeur, ligne };
  }
  flux.attendre('PONCTUATION', ':', 'deux-points après le nom de la donnée');
  const champs: Donnee['champs'] = [];
  const index: NonNullable<Donnee['index']> = [];
  let suppressionCompte: Donnee['suppressionCompte'];
  chaqueLigne(flux, () => {
    if (!ouverte && estLeMot(flux.actuel(), 'index') && estLeMot(flux.regarder(1), 'sur')) {
      const ligne = flux.avancer().ligne;
      flux.avancer();
      const liste: string[] = [];
      do {
        liste.push(flux.attendreNom("le nom d'un champ pour l'index : index sur statut et cree_le").nom);
      } while (flux.accepter('MOT_CLE', 'et') || flux.accepter('PONCTUATION', ','));
      index.push({ champs: liste, ligne });
      return;
    }
    // « a la suppression du compte : effacer » (« a », « la » et « du » sont déjà sautés) ; « suppression : date » reste un champ.
    if (!ouverte && estLeMot(flux.actuel(), 'suppression') && estLeMot(flux.regarder(1), 'compte') && flux.regarder(2).valeur === ':') {
      const ligne = flux.avancer().ligne;
      flux.avancer();
      flux.avancer();
      const mot = flux.actuel();
      const choix = motDe(mot);
      if (choix !== 'effacer' && choix !== 'anonymiser' && choix !== 'garder') throw new ErreurSyntaxique('après « a la suppression du compte : », écrivez effacer, anonymiser ou garder', ligne);
      if (suppressionCompte) throw new ErreurSyntaxique(`« a la suppression du compte » est déjà écrite pour « ${nom} », ligne ${suppressionCompte.ligne}.`, ligne);
      flux.avancer();
      suppressionCompte = { choix, ligne };
      return;
    }
    // « identifiant dans la colonne "order_id" » ou « identifiant dans les colonnes "a" et "b" » : la clé de la table existante.
    if (!ouverte && estLeMot(flux.actuel(), 'identifiant') && estLeMot(flux.regarder(1), 'dans')) {
      const { ligne } = flux.avancer();
      flux.avancer();
      if (estLeMot(flux.actuel(), 'colonnes')) {
        flux.avancer();
        const colonnes: string[] = [];
        while (flux.actuel().type === 'CHAINE') {
          colonnes.push(flux.avancer().valeur);
          const suite = flux.actuel();
          const separe = (suite.type === 'PONCTUATION' && suite.valeur === ',') || estLeMot(suite, 'et');
          if (!separe || flux.regarder(1).type !== 'CHAINE') break;
          flux.avancer();
        }
        if (colonnes.length < 2) throw new ErreurSyntaxique('une clé composée demande au moins deux colonnes : identifiant dans les colonnes "a" et "b"', ligne);
        if (!table) throw new ErreurSyntaxique(`« identifiant dans les colonnes » vaut pour une table qui existe déjà : écrivez d'abord donnee ${nom} dans la table "…" :`, ligne);
        if (table.identifiant !== undefined || table.identifiants !== undefined) throw new ErreurSyntaxique(`l'identifiant de « ${nom} » est déjà écrit (ligne ${table.ligneIdentifiant}).`, ligne);
        table.identifiants = colonnes;
        table.ligneIdentifiant = ligne;
        return;
      }
      if (!estLeMot(flux.actuel(), 'colonne')) throw new ErreurSyntaxique('on écrit : identifiant dans la colonne "order_id" (ou identifiant dans les colonnes "a" et "b")', ligne);
      flux.avancer();
      const colonne = flux.attendre('CHAINE', undefined, 'le nom de la colonne entre guillemets : identifiant dans la colonne "order_id"').valeur;
      if (!table) throw new ErreurSyntaxique(`« identifiant dans la colonne » vaut pour une table qui existe déjà : écrivez d'abord donnee ${nom} dans la table "…" :`, ligne);
      if (table.identifiant !== undefined || table.identifiants !== undefined) throw new ErreurSyntaxique(`l'identifiant de « ${nom} » est déjà écrit (ligne ${table.ligneIdentifiant}).`, ligne);
      table.identifiant = colonne;
      table.ligneIdentifiant = ligne;
      return;
    }
    const champ = lireNomChampDonnee(flux);
    flux.attendre('PONCTUATION', ':', 'deux-points entre le nom du champ et son type');
    const type = analyserTypeChamp(flux, ouverte, table !== undefined);
    // « horodatage : texte depuis "le" » : les pages lisent « horodatage », l'API garde « le ».
    let depuis: string | undefined;
    if (estLeMot(flux.actuel(), 'depuis')) {
      const { ligne } = flux.avancer();
      if (!ouverte) throw new ErreurSyntaxique('« depuis "…" » donne le nom d’un champ dans une API : il s’écrit dans une donnée d’une source, pas du serveur de ce fichier', ligne);
      depuis = flux.attendre('CHAINE', undefined, `le nom du champ dans l'API, entre guillemets (${champ.nom} : … depuis "le")`).valeur;
      if (depuis.trim() === '') throw new ErreurSyntaxique(`après « depuis », écrivez le nom du champ dans l'API : ${champ.nom} : … depuis "le"`, ligne);
    }
    // Après le type, dans l'ordre qu'on veut : « non vide », une limite (« entre 0 et 100 », « de 2 a 80 caracteres »…)
    // et une règle (« au depart », « du site », « calcule », « au plus … de … par … »).
    let nonVide = false;
    let propre = false;
    let unique = false;
    let enSecret = false;
    let sens = false;
    let regle: RegleChamp | undefined;
    let bornes: BornesChamp | undefined;
    let colonne: string | undefined;
    while (!ouverte) {
      if (estLeMot(flux.actuel(), 'dans') && estLeMot(flux.regarder(1), 'colonne')) {
        const { ligne } = flux.avancer();
        flux.avancer();
        const lue = flux.attendre('CHAINE', undefined, `le nom de la colonne entre guillemets : ${champ.nom} : … dans la colonne "${champ.nom}"`).valeur;
        if (!table) throw new ErreurSyntaxique(`« dans la colonne » range un champ dans une table qui existe déjà : écrivez d'abord donnee ${nom} dans la table "…" :`, ligne);
        if (colonne !== undefined) throw new ErreurSyntaxique(`« ${champ.nom} » est déjà dans la colonne « ${colonne} ».`, ligne);
        colonne = lue;
        continue;
      }
      if (lireNonVide(flux)) {
        nonVide = true;
        continue;
      }
      if (estLeMot(flux.actuel(), 'propre')) {
        flux.avancer();
        propre = true;
        continue;
      }
      if (estLeMot(flux.actuel(), 'unique')) {
        flux.avancer();
        unique = true;
        continue;
      }
      if (estLeMot(flux.actuel(), 'en') && estLeMot(flux.regarder(1), 'secret')) {
        flux.avancer();
        flux.avancer();
        enSecret = true;
        continue;
      }
      // « cherchable par le sens » : « le » est une liaison.
      if (estLeMot(flux.actuel(), 'cherchable')) {
        flux.avancer();
        if (!estLeMot(flux.actuel(), 'par') || !estLeMot(flux.regarder(1), 'sens')) throw new ErreurSyntaxique('on écrit : contenu : texte cherchable par le sens', flux.actuel().ligne);
        flux.avancer();
        flux.avancer();
        sens = true;
        continue;
      }
      const limite = lireBornes(flux);
      if (limite) {
        bornes = { ...bornes, ...limite };
        continue;
      }
      const lue = regle ? undefined : analyserRegleChamp(flux);
      if (!lue) break;
      regle = lue;
    }
    // « (avant "tel") » : le champ s'appelait ainsi ; les fiches déjà écrites gardent leur valeur.
    let avant: string | undefined;
    if (!ouverte && flux.verifier('PONCTUATION', '(') && estLeMot(flux.regarder(1), 'avant')) {
      flux.avancer();
      flux.avancer();
      avant = flux.attendre('CHAINE', undefined, 'l\'ancien nom du champ entre guillemets : telephone : texte (avant "tel")').valeur;
      flux.attendre('PONCTUATION', ')', 'une parenthèse fermante après l\'ancien nom');
    }
    champs.push({ nom: champ.nom, type, ...(regle ? { regle } : {}), ...(nonVide ? { nonVide } : {}), ...(propre ? { propre: true as const } : {}), ...(unique ? { unique: true as const } : {}), ...(enSecret ? { enSecret: true as const } : {}), ...(bornes ? { bornes } : {}), ...(avant !== undefined ? { avant } : {}), ...(sens ? { sens: true as const } : {}), ...(depuis !== undefined ? { depuis } : {}), ...(colonne !== undefined ? { colonne } : {}), ligne: champ.ligne });
  });
  // Dans une table existante, « boutique : boutique dans la colonne "shop_id" » dit où est rangé le groupe de « par boutique ».
  const groupeEcrit = par !== undefined && table ? champs.find((c) => c.nom === par && !c.regle) : undefined;
  if (groupeEcrit) groupeEcrit.regle = { genre: 'groupe' };
  else if (par !== undefined) champs.push({ nom: par, type: { genre: 'texte' }, regle: { genre: 'groupe' }, ligne: debut.ligne });
  return { type: 'Donnee', nom, ...(par !== undefined ? { par } : {}), champs, ...(index.length ? { index } : {}), ...(suppressionCompte ? { suppressionCompte } : {}), ...(table ? { table } : {}), ligne: debut.ligne };
}

/** « non vide » après le type d'un champ. */
function lireNonVide(flux: FluxTokens): boolean {
  if (!estLeMot(flux.actuel(), 'non') || !estLeMot(flux.regarder(1), 'vide')) return false;
  flux.avancer();
  flux.avancer();
  return true;
}

/** Un nom de champ ou de donnée dans une règle du serveur : les mots du langage y restent des noms. */
function nomDansRegle(flux: FluxTokens, exemple: string): string {
  const jeton = flux.actuel();
  if (!estMot(jeton)) throw new ErreurSyntaxique(`on écrit par exemple : ${exemple}`, jeton.ligne);
  flux.avancer();
  return jeton.valeur;
}

/** « "en_attente" », « 0 », « vrai », « aujourd'hui » ; undefined si ce n'est aucun des quatre. */
function valeurFixe(flux: FluxTokens): ValeurFixe | undefined {
  const jeton = flux.actuel();
  if (jeton.type === 'CHAINE') {
    flux.avancer();
    return { genre: 'valeur', valeur: jeton.valeur };
  }
  if (jeton.type === 'NOMBRE') {
    flux.avancer();
    return { genre: 'valeur', valeur: Number(jeton.valeur) };
  }
  if (estLeMot(jeton, 'vrai') || estLeMot(jeton, 'faux')) {
    flux.avancer();
    return { genre: 'valeur', valeur: estLeMot(jeton, 'vrai') };
  }
  if (estLeMot(jeton, 'aujourdhui')) {
    flux.avancer();
    return { genre: 'aujourdhui' };
  }
  if (estLeMot(jeton, 'maintenant')) {
    flux.avancer();
    return { genre: 'maintenant' };
  }
  if (estLeMot(jeton, 'aujourd') && flux.regarder(1).valeur === "'" && estLeMot(flux.regarder(2), 'hui')) {
    flux.avancer();
    flux.avancer();
    flux.avancer();
    return { genre: 'aujourdhui' };
  }
  return undefined;
}

/** Ce qui suit le type d'un champ : « au depart "…" », « du site », « calcule … », « au plus … » (« au » et « du » sont déjà sautés). */
function analyserRegleChamp(flux: FluxTokens): RegleChamp | undefined {
  const jeton = flux.actuel();
  if (estLeMot(jeton, 'site')) {
    flux.avancer();
    return { genre: 'site' };
  }
  if (estLeMot(jeton, 'depart')) {
    flux.avancer();
    const valeur = valeurFixe(flux);
    if (!valeur) throw new ErreurSyntaxique('« au depart » est suivi de la valeur que le serveur donne : un texte entre guillemets, un nombre, vrai, faux, aujourd\'hui ou maintenant.', jeton.ligne);
    return { genre: 'depart', valeur };
  }
  // « par defaut "aucune" » : la valeur prise quand le client n'en envoie pas ; il peut en envoyer une autre.
  if (estLeMot(jeton, 'par') && estLeMot(flux.regarder(1), 'defaut')) {
    flux.avancer();
    flux.avancer();
    const valeur = valeurFixe(flux);
    if (!valeur) throw new ErreurSyntaxique('« par defaut » est suivi de la valeur prise quand le client n\'en envoie pas : un texte entre guillemets, un nombre, vrai, faux ou aujourd\'hui.', jeton.ligne);
    return { genre: 'defaut', valeur };
  }
  if (estLeMot(jeton, 'plus')) {
    const exemple = 'livraison : nombre au plus prix de zone par commune';
    flux.avancer();
    const prix = nomDansRegle(flux, exemple);
    const donnee = nomDansRegle(flux, exemple);
    if (!estLeMot(flux.actuel(), 'par')) throw new ErreurSyntaxique(`on écrit par exemple : ${exemple}`, jeton.ligne);
    flux.avancer();
    return { genre: 'auPlus', prix, donnee, par: nomDansRegle(flux, exemple) };
  }
  if (!estLeMot(jeton, 'calcule')) return undefined;
  const exemple = 'total : nombre calcule somme prix de produit par refs plus livraison, ou quantite : nombre calcule nombre de refs';
  flux.avancer();
  if (estLeMot(flux.actuel(), 'nombre')) {
    flux.avancer();
    return { genre: 'nombreDe', liste: nomDansRegle(flux, exemple) };
  }
  if (!estLeMot(flux.actuel(), 'somme')) throw new ErreurSyntaxique(`on écrit par exemple : ${exemple}`, jeton.ligne);
  flux.avancer();
  const prix = nomDansRegle(flux, exemple);
  const donnee = nomDansRegle(flux, exemple);
  if (!estLeMot(flux.actuel(), 'par')) throw new ErreurSyntaxique(`on écrit par exemple : ${exemple}`, jeton.ligne);
  flux.avancer();
  const liste = nomDansRegle(flux, exemple);
  if (!estLeMot(flux.actuel(), 'plus')) return { genre: 'somme', prix, donnee, liste };
  flux.avancer();
  return { genre: 'somme', prix, donnee, liste, plus: nomDansRegle(flux, exemple) };
}

/** « texte », « nombre », « booleen », « date », « liste de … » ; avec `references`, un autre nom est l'identifiant d'une fiche. */
export function analyserTypeChamp(flux: FluxTokens, ouverte = false, references = false): TypeChamp {
  if (flux.accepter('PONCTUATION', '(')) {
    const elements = lireVirgules(flux, () => analyserTypeChamp(flux, ouverte));
    return { genre: 'fiche', tuple: true, champs: elements.map((type, i) => ({ nom: `element_${i + 1}`, type })) };
  }
  const token = flux.avancer();
  const mot = motDe(token);
  if (mot === 'texte' || mot === 'nombre' || mot === 'booleen' || mot === 'date' || mot === 'decimal' || mot === 'octets') return { genre: mot };
  if (mot === 'decimaux') return { genre: 'decimal' };
  if (mot === 'liste') return { genre: 'liste', de: analyserTypeChamp(flux, ouverte) };
  // « photo : image » : une image envoyée depuis la page (un fichier choisi), gardée par le serveur.
  if (mot === 'image' && !ouverte) return { genre: 'texte', image: true };
  // « tome : fichier accepte ".cbz" avec maximum 500 Mo » : un fichier reçu et rangé par le serveur.
  if (mot === 'fichier' && !ouverte) return analyserTypeFichier(flux);
  // Dans une source : des clés que l'API choisit (« etiquettes : dictionnaire »).
  if (ouverte && (mot === 'dictionnaire' || mot === 'dictionnaires')) return { genre: 'dictionnaire' };
  // Dans une source, un autre nom est une autre donnée de la même source (un objet imbriqué).
  if (ouverte && estUnNom(token)) return { genre: 'donnee', nom: token.original ?? token.valeur };
  // Dans une table existante, « boutique : boutique » : l'analyse vérifie que la donnée (ou le groupe) existe.
  if (references && estUnNom(token)) return { genre: 'texte', reference: token.original ?? token.valeur };
  throw new ErreurSyntaxique(
    `« ${token.original ?? token.valeur} » n'est pas un type de champ. Types possibles : texte, nombre, booleen, date, image, fichier, liste de …`,
    token.ligne,
  );
}

const ACTIONS_DONNEE: ActionDonnee[] = ['lire', 'creer', 'modifier', 'supprimer'];

function analyserRoute(flux: FluxTokens, avecRoles: boolean | { ligne: number }[] = false): Route {
  const debut = flux.avancer();
  const adresse = flux.attendre('CHAINE', undefined, "l'adresse de la route entre guillemets").valeur;
  let chemin: string | undefined;
  if (estLeMot(flux.actuel(), 'adresse')) {
    flux.avancer();
    chemin = flux.attendre('CHAINE', undefined, 'l’adresse exacte entre guillemets : route "commandes" a l\'adresse "/shops/:boutique/orders" :').valeur;
  }
  flux.attendre('PONCTUATION', ':', "deux-points après l'adresse de la route");
  const regles: Regle[] = [];
  const fermees: NonNullable<Route['fermees']> = [];
  const actions: ActionServeur[] = [];
  const resumes: ResumeServeur[] = [];
  let apresCreation: ApresCreation | undefined;
  let apresPaiement: ApresPaiement | undefined;
  let apresModification: Route['apresModification'];
  const droitsServices: DroitService[] = [];
  let cache: Route['cache'];
  let enveloppe: Route['enveloppe'];
  let messageCreation: Route['messageCreation'];
  let messageModification: Route['messageModification'];
  let droitAgent: DroitAgent | undefined;
  const lireMessageRoute = (exemple: string, ligne: number) => {
    const fr = flux.attendre('CHAINE', undefined, `le message entre guillemets : ${exemple}`).valeur;
    let en: string | undefined;
    if (estLeMot(flux.actuel(), 'en') && estLeMot(flux.regarder(1), 'anglais')) {
      flux.avancer();
      flux.avancer();
      en = flux.attendre('CHAINE', undefined, 'le message en anglais entre guillemets : … en anglais "…"').valeur;
    }
    return { fr, ...(en !== undefined ? { en } : {}), ligne };
  };
  const droitsMcp: DroitAgentExterne[] = [];
  chaqueLigne(flux, () => {
    if (estLeMot(flux.actuel(), 'en') && estLeMot(flux.regarder(1), 'cache')) {
      // « en cache pendant 5 minutes » : les lectures de la route se gardent ; une écriture les efface.
      const ligne = flux.actuel().ligne;
      if (cache) throw new ErreurSyntaxique(`« en cache pendant » est déjà écrit pour cette route, ligne ${cache.ligne}.`, ligne);
      cache = { secondes: lireEnCache(flux, 'en cache pendant 5 minutes'), ligne };
    } else if ((flux.verifier('MOT_CLE', 'quand') || estLeMot(flux.actuel(), 'quand')) && estLeMot(flux.regarder(3), 'payee')) {
      const debutQuand = flux.avancer();
      const { nom: donnee } = flux.attendreNom('le nom de la donnée');
      flux.avancer();
      flux.avancer();
      flux.attendre('PONCTUATION', ':', 'deux-points après « est payee »');
      if (apresPaiement) throw new ErreurSyntaxique(`une route n'a qu'un seul « quand … est payee » : il est déjà écrit ligne ${apresPaiement.ligne}.`, debutQuand.ligne);
      apresPaiement = { donnee, corps: analyserCorpsServeur(flux), ligne: debutQuand.ligne };
    } else if ((flux.verifier('MOT_CLE', 'quand') || estLeMot(flux.actuel(), 'quand')) && estLeMot(flux.regarder(2), 'est') && (estLeMot(flux.regarder(3), 'modifie') || estLeMot(flux.regarder(3), 'modifiee'))) {
      const debutQuand = flux.avancer();
      const { nom: donnee } = flux.attendreNom('le nom de la donnée');
      flux.avancer();
      flux.avancer();
      flux.attendre('PONCTUATION', ':', 'deux-points après « est modifie »');
      if (apresModification) throw new ErreurSyntaxique(`une route n'a qu'un seul « quand … est modifie » : il est déjà écrit ligne ${apresModification.ligne}.`, debutQuand.ligne);
      apresModification = { donnee, corps: analyserCorpsServeur(flux), ligne: debutQuand.ligne };
    } else if (flux.verifier('MOT_CLE', 'quand') || estLeMot(flux.actuel(), 'quand')) {
      if (apresCreation) throw new ErreurSyntaxique(`une route n'a qu'un seul « quand … est cree » : il est déjà écrit ligne ${apresCreation.ligne}.`, flux.actuel().ligne);
      apresCreation = analyserApresCreation(flux);
    } else if (estLeMot(flux.actuel(), 'repondre')) {
      const ligne = flux.actuel().ligne;
      flux.avancer();
      flux.attendre('MOT_CLE', 'dans', 'on écrit : repondre dans "orders" (ou repondre dans "orders" et "order")');
      const liste = flux.attendre('CHAINE', undefined, 'le nom de la clé entre guillemets : repondre dans "orders"').valeur;
      let fiche: string | undefined;
      if (flux.verifier('MOT_CLE', 'et') && flux.regarder(1).type === 'CHAINE') {
        flux.avancer();
        fiche = flux.attendre('CHAINE', undefined, 'le nom de la clé pour une fiche entre guillemets : repondre dans "orders" et "order"').valeur;
      }
      let avecRole = false;
      let message: { fr: string; en?: string; ligne: number } | undefined;
      if (estLeMot(flux.actuel(), 'avec') && estLeMot(flux.regarder(1), 'role')) {
        flux.avancer();
        flux.avancer();
        avecRole = true;
      }
      if ((estLeMot(flux.actuel(), 'et') || estLeMot(flux.actuel(), 'avec')) && estLeMot(flux.regarder(1), 'message')) {
        flux.avancer();
        flux.avancer();
        message = lireMessageRoute('… et message "Boutique renommée en {nom}."', ligne);
      }
      if (enveloppe) throw new ErreurSyntaxique(`« repondre dans » est déjà écrit pour cette route, ligne ${enveloppe.ligne}.`, ligne);
      enveloppe = { liste, ...(fiche !== undefined ? { fiche } : {}), ...(avecRole ? { avecRole: true as const } : {}), ...(message ? { message } : {}), ligne };
    } else if (estLeMot(flux.actuel(), 'message')) {
      const ligne = flux.avancer().ligne;
      const quand = motDe(flux.actuel());
      if (quand !== 'creation' && quand !== 'modification') {
        throw new ErreurSyntaxique('après « message », écrivez « a la creation "…" » ou « a la modification "…" »', ligne);
      }
      flux.avancer();
      const lu = lireMessageRoute(`message a la ${quand} "…"`, ligne);
      if (quand === 'creation') {
        if (messageCreation) throw new ErreurSyntaxique(`« message a la creation » est déjà écrit ligne ${messageCreation.ligne}.`, ligne);
        messageCreation = lu;
      } else {
        if (messageModification) throw new ErreurSyntaxique(`« message a la modification » est déjà écrit ligne ${messageModification.ligne}.`, ligne);
        messageModification = lu;
      }
    } else if (estLeMot(flux.actuel(), 'serveur') && flux.regarder(1).type === 'CHAINE') {
      droitsServices.push(analyserDroitService(flux));
    } else if (estLeMot(flux.actuel(), 'agent') && estLeMot(flux.regarder(1), 'externe')) {
      droitsMcp.push(analyserDroitAgentExterne(flux));
    } else if (estLeMot(flux.actuel(), 'personne') && estLeMot(flux.regarder(1), 'ne')) {
      // « personne ne peut supprimer boutique » : « modifier » ne l'ouvre plus.
      const { ligne } = flux.avancer();
      flux.avancer();
      if (!estLeMot(flux.actuel(), 'peut')) throw new ErreurSyntaxique('on écrit : personne ne peut supprimer boutique', ligne);
      flux.avancer();
      const interdites: ActionDonnee[] = [];
      do {
        const token = flux.avancer();
        const action = motDe(token) as ActionDonnee;
        if (!ACTIONS_DONNEE.includes(action)) throw new ErreurSyntaxique(`« ${token.original ?? token.valeur} » n'est pas une action. Actions possibles : ${ACTIONS_DONNEE.join(', ')}.`, ligne);
        interdites.push(action);
      } while (flux.accepter('MOT_CLE', 'et'));
      const donnee = flux.attendreNom('la donnée concernée : personne ne peut supprimer boutique').nom;
      fermees.push(...interdites.map((action) => ({ action, donnee, ligne })));
    } else {
      const lue = analyserRegle(flux, avecRoles);
      if (lue.type === 'Regle') regles.push(lue);
      else if (lue.type === 'ActionServeur') actions.push(lue);
      else if (lue.type === 'ResumeServeur') resumes.push(lue);
      else if (lue.type === 'DroitAgent') {
        if (droitAgent) throw new ErreurSyntaxique(`la route « ${adresse} » ouvre déjà un agent (ligne ${droitAgent.ligne}) : écrivez une autre route pour un autre agent.`, lue.ligne);
        droitAgent = lue;
      } else throw new ErreurSyntaxique('« … peut demander a ia » s’écrit directement dans le serveur, pas dans une route.', lue.ligne);
    }
  });
  if (enveloppe) {
    if (messageCreation) enveloppe.messageCreation = messageCreation;
    if (messageModification) enveloppe.messageModification = messageModification;
  }
  return { type: 'Route', adresse, ...(chemin !== undefined ? { chemin } : {}), ...(enveloppe ? { enveloppe } : {}), ...(!enveloppe && messageCreation ? { messageCreation } : {}), ...(!enveloppe && messageModification ? { messageModification } : {}), regles, ...(fermees.length ? { fermees } : {}), ...(actions.length ? { actions } : {}), ...(resumes.length ? { resumes } : {}), ...(apresCreation ? { apresCreation } : {}), ...(apresModification ? { apresModification } : {}), ...(apresPaiement ? { apresPaiement } : {}), ...(droitsServices.length ? { droitsServices } : {}), ...(cache ? { cache } : {}), ...(droitAgent ? { droitAgent } : {}), ...(droitsMcp.length ? { droitsMcp } : {}), ligne: debut.ligne };
}

/** « agent externe connecte peut lire produit » ; « agent externe connecte peut faire "rembourser" sur commande avec accord ». */
function analyserDroitAgentExterne(flux: FluxTokens): DroitAgentExterne {
  const debut = flux.avancer();
  flux.avancer(); // externe
  const mots: string[] = [];
  while (!estLeMot(flux.actuel(), 'peut') && !estLeMot(flux.actuel(), 'peuvent') && !flux.verifier('FIN_LIGNE') && !flux.estFini()) {
    mots.push(motDe(flux.avancer()));
  }
  const brut = mots.join(' ');
  if (!brut || brut === 'tout monde') {
    throw new ErreurSyntaxique('un agent externe agit toujours au nom d’un compte connecté : écrivez par exemple « agent externe connecte peut lire produit ».', debut.ligne);
  }
  const seul = mots[0] === 'seul' || mots[0] === 'seuls';
  const nommes = mots.slice(seul ? 1 : 0).filter((m) => m !== 'et' && m !== ',' && m !== 'admin');
  const qui: Qui | undefined = (
    { connecte: 'connecte', 'utilisateur connecte': 'connecte', 'seul admin': 'admin', admin: 'admin' } as Record<string, Qui>
  )[brut] ?? (nommes.length > 0 ? (`role:${nommes.join(',')}` as Qui) : undefined);
  if (!qui) {
    throw new ErreurSyntaxique('qui peut utiliser cet outil MCP ? Écrivez « agent externe connecte », « agent externe admin » ou « agent externe <role> ».', debut.ligne);
  }
  if (estLeMot(flux.actuel(), 'peuvent')) flux.avancer();
  else if (estLeMot(flux.actuel(), 'peut')) flux.avancer();
  else throw new ErreurSyntaxique('« agent externe … » doit être suivi de « peut lire <donnee> » ou « peut faire "…" sur <donnee> ».', debut.ligne);

  if (estLeMot(flux.actuel(), 'lire')) {
    flux.avancer();
    const donnee = flux.attendreNom('le nom de la donnée que l’agent externe peut lire : agent externe connecte peut lire produit').nom;
    return { type: 'DroitAgentExterne', qui, genre: 'lire', donnee, ligne: debut.ligne };
  }
  if (estLeMot(flux.actuel(), 'faire')) {
    flux.avancer();
    const action = flux.attendre('CHAINE', undefined, 'le nom de l’action entre guillemets : agent externe connecte peut faire "rembourser" sur commande').valeur;
    if (!estLeMot(flux.actuel(), 'sur')) throw new ErreurSyntaxique(`on écrit : agent externe connecte peut faire "${action}" sur commande`, debut.ligne);
    flux.avancer();
    const donnee = flux.attendreNom('la donnée de l’action : agent externe connecte peut faire "rembourser" sur commande').nom;
    if (flux.verifier('PONCTUATION', ':')) {
      throw new ErreurSyntaxique(`ce droit expose une action déjà écrite dans la route de « ${donnee} », sans deux-points ni corps : agent externe connecte peut faire "${action}" sur ${donnee}`, debut.ligne);
    }
    let accord: 'personne' | string | undefined;
    if (estLeMot(flux.actuel(), 'avec')) {
      flux.avancer();
      if (!estLeMot(flux.actuel(), 'accord')) throw new ErreurSyntaxique(`après « avec », écrivez « accord » ou « accord de gerant » : agent externe connecte peut faire "${action}" sur ${donnee} avec accord`, debut.ligne);
      flux.avancer();
      if (!flux.verifier('FIN_LIGNE') && !flux.verifier('DEDENT') && !flux.estFini() && !flux.verifier('PONCTUATION', ':')) {
        accord = flux.attendreNom('le rôle qui donne son accord : avec accord de gerant').nom;
      } else {
        accord = 'personne';
      }
      if (flux.verifier('PONCTUATION', ':')) {
        throw new ErreurSyntaxique(`ce droit expose une action déjà écrite dans la route de « ${donnee} », sans deux-points ni corps : agent externe connecte peut faire "${action}" sur ${donnee}`, debut.ligne);
      }
    }
    return { type: 'DroitAgentExterne', qui, genre: 'faire', action, donnee, ...(accord !== undefined ? { accord } : {}), ligne: debut.ligne };
  }
  throw new ErreurSyntaxique('un agent externe ne peut que lire une donnée ou faire une action nommée : écrivez « lire <donnee> » ou « faire "…" sur <donnee> ».', debut.ligne);
}

/** « le serveur "commandes" peut lire produit » ; « le serveur "commandes" peut faire "reserver" sur produit » (sans corps : l'action existe déjà). */
function analyserDroitService(flux: FluxTokens): DroitService {
  const debut = flux.avancer();
  const exemple = 'le serveur "commandes" peut lire produit, ou : le serveur "commandes" peut faire "reserver" sur produit';
  const serveur = flux.avancer().valeur;
  if (!estLeMot(flux.actuel(), 'peut')) throw new ErreurSyntaxique(`on écrit : ${exemple}`, debut.ligne);
  flux.avancer();
  if (estLeMot(flux.actuel(), 'faire')) {
    flux.avancer();
    const faire = flux.attendre('CHAINE', undefined, `le nom de l’action entre guillemets : ${exemple}`).valeur;
    if (!estLeMot(flux.actuel(), 'sur')) throw new ErreurSyntaxique(`on écrit : le serveur "${serveur}" peut faire "${faire}" sur produit`, debut.ligne);
    flux.avancer();
    const donnee = flux.attendreNom('la donnée de l’action').nom;
    if (flux.verifier('PONCTUATION', ':')) throw new ErreurSyntaxique(`ce droit donne une action déjà écrite dans la route, sans deux-points ni corps : le serveur "${serveur}" peut faire "${faire}" sur ${donnee}`, debut.ligne);
    return { type: 'DroitService', serveur, actions: [], faire, donnee, ligne: debut.ligne };
  }
  const actions: ActionDonnee[] = [];
  do {
    const token = flux.avancer();
    const action = motDe(token) as ActionDonnee;
    if (!ACTIONS_DONNEE.includes(action)) throw new ErreurSyntaxique(`« ${token.original ?? token.valeur} » n'est pas une action. Actions possibles : ${ACTIONS_DONNEE.join(', ')}, ou faire "…" sur …`, token.ligne);
    actions.push(action);
  } while (flux.accepter('MOT_CLE', 'et'));
  const donnee = flux.attendreNom('la donnée concernée').nom;
  return { type: 'DroitService', serveur, actions, donnee, ligne: debut.ligne };
}

/** « quand message est cree : » puis, décalés, les « envoyer email … ». */
function analyserApresCreation(flux: FluxTokens): ApresCreation {
  const debut = flux.avancer();
  const { nom: donnee } = flux.attendreNom('le nom de la donnée');
  if (!estLeMot(flux.actuel(), 'est') || (!estLeMot(flux.regarder(1), 'cree') && !estLeMot(flux.regarder(1), 'creee'))) {
    throw new ErreurSyntaxique(`dans une route, on écrit « quand ${donnee} est cree : » puis, en dessous, « envoyer email … ».`, debut.ligne);
  }
  flux.avancer();
  flux.avancer();
  flux.attendre('PONCTUATION', ':', 'deux-points après « est cree »');
  const envois: EnvoiEmail[] = [];
  const creations: CreationLiee[] = [];
  const notifications: EnvoiNotification[] = [];
  const corps = analyserCorpsServeur(flux, () => {
    if (estLeMot(flux.actuel(), 'creer') && !estCreationAvecExpressions(flux)) creations.push(analyserCreationLiee(flux));
    else if (estLeMot(flux.actuel(), 'envoyer') && estLeMot(flux.regarder(1), 'notification')) notifications.push(analyserEnvoiNotification(flux));
    else if (estLeMot(flux.actuel(), 'envoyer') && !estLeMot(flux.regarder(1), 'requete')) envois.push(analyserEnvoiEmail(flux));
    else return false;
    return true;
  });
  return { donnee, envois, creations, ...(notifications.length ? { notifications } : {}), ...(corps.length ? { corps } : {}), ligne: debut.ligne };
}

/** « creer suivi avec etape "en_attente" et total commande.total dans commande.suivi ». */
export function analyserCreationLiee(flux: FluxTokens): CreationLiee {
  const exemple = 'creer suivi avec etape "en_attente" et total commande.total dans commande.suivi';
  const debut = flux.avancer();
  const donnee = nomDansRegle(flux, exemple);
  flux.attendre('MOT_CLE', 'avec', `« avec » suivi des valeurs de la fiche : ${exemple}`);
  const valeurs: CreationLiee['valeurs'] = [];
  const champDeFiche = () => {
    const nom = flux.actuel();
    if (!estMot(nom) || flux.regarder(1).valeur !== '.' || !estMot(flux.regarder(2))) throw new ErreurSyntaxique(`on écrit par exemple : ${exemple}`, nom.ligne);
    flux.avancer();
    flux.avancer();
    return { genre: 'champ' as const, donnee: nom.valeur, champ: flux.avancer().valeur };
  };
  do {
    const champ = nomDansRegle(flux, exemple);
    valeurs.push({ champ, valeur: valeurFixe(flux) ?? champDeFiche() });
  } while (flux.accepter('MOT_CLE', 'et'));
  if (!estLeMot(flux.actuel(), 'dans')) return { donnee, valeurs, ligne: debut.ligne };
  flux.avancer();
  const { donnee: parent, champ } = champDeFiche();
  return { donnee, valeurs, dans: { donnee: parent, champ }, ligne: debut.ligne };
}

/** « envoyer email aux admins avec sujet "…" et texte "…" » ; le destinataire peut être "a@b.c" ou commande.email. */
/** « envoyer notification aux gerant et vendeur avec titre "…" et texte "…" », ou « a commande.compte ». */
export function analyserEnvoiNotification(flux: FluxTokens): EnvoiNotification {
  const exemple = 'envoyer notification aux gerant avec titre "Nouveau" et texte "{commande.total}"';
  const debut = flux.avancer();
  flux.avancer();
  let destinataire: EnvoiNotification['destinataire'];
  if (estMot(flux.actuel()) && flux.regarder(1).valeur === '.' && estMot(flux.regarder(2))) {
    const donnee = flux.avancer().valeur;
    flux.avancer();
    destinataire = { genre: 'compte', donnee, champ: flux.avancer().valeur };
  } else {
    const roles: string[] = [];
    while (!estLeMot(flux.actuel(), 'avec') && !flux.verifier('FIN_LIGNE') && !flux.estFini()) {
      const mot = motDe(flux.avancer());
      if (mot !== 'et' && mot !== ',' && mot !== 'aux') roles.push(mot);
    }
    if (roles.length === 0) throw new ErreurSyntaxique(`à qui part cette notification ? ${exemple}`, debut.ligne);
    destinataire = { genre: 'roles', roles };
  }
  const lireTexte = (mot: string) => {
    const jeton = flux.actuel();
    if (!estLeMot(jeton, mot) || flux.regarder(1).type !== 'CHAINE') throw new ErreurSyntaxique(`il manque ${mot} "…" dans cette notification : ${exemple}`, jeton.ligne);
    flux.avancer();
    const chaine = flux.avancer();
    return chaine.parties ?? [{ type: 'texte' as const, valeur: chaine.valeur }];
  };
  flux.attendre('MOT_CLE', 'avec', `« avec titre "…" et texte "…" » après le destinataire : ${exemple}`);
  const titre = lireTexte('titre');
  flux.attendre('MOT_CLE', 'et', `« et texte "…" » après le titre : ${exemple}`);
  const texte = lireTexte('texte');
  // « et boutons "Accepter" et "Refuser" » : la personne répond depuis la notification. « et lien vers "probleme" avec id … » : la page
  // que son toucher ouvre. L'un, l'autre ou les deux, dans l'ordre qu'on veut.
  let boutons: string[] | undefined;
  let lien: EnvoiNotification['lien'];
  for (;;) {
    if (!lien && estLeMot(flux.actuel(), 'et') && estLeMot(flux.regarder(1), 'lien')) {
      const ligne = flux.avancer().ligne;
      flux.avancer();
      flux.attendre('MOT_CLE', 'vers', `« vers "page" » après « lien » : ${exemple} et lien vers "commande" avec id commande.id`);
      lien = { page: flux.attendre('CHAINE', undefined, 'le nom de la page entre guillemets').valeur, valeurs: [], ligne };
      if (flux.accepter('MOT_CLE', 'avec')) {
        do lien.valeurs.push(analyserArgumentPage(flux));
        while (estLeMot(flux.actuel(), 'et') && !(estLeMot(flux.regarder(1), 'boutons') && flux.regarder(2).type === 'CHAINE') && flux.avancer());
      }
      continue;
    }
    if (boutons || !estLeMot(flux.actuel(), 'et') || !estLeMot(flux.regarder(1), 'boutons')) break;
    flux.avancer();
    flux.avancer();
    boutons = [];
    do boutons.push(flux.attendre('CHAINE', undefined, `le texte du bouton : ${exemple} et boutons "Accepter" et "Refuser"`).valeur);
    while (estLeMot(flux.actuel(), 'et') && flux.regarder(1).type === 'CHAINE' && flux.avancer());
    if (boutons.length > 3) throw new ErreurSyntaxique('une notification a au plus trois boutons : les systèmes n’en montrent pas davantage.', debut.ligne);
  }
  return { destinataire, titre, texte, ...(boutons ? { boutons } : {}), ...(lien ? { lien } : {}), ligne: debut.ligne };
}

export function analyserEnvoiEmail(flux: FluxTokens): EnvoiEmail {
  const exemple = 'envoyer email aux admins avec sujet "Nouveau message" et texte "{message.texte}"';
  const debut = flux.actuel();
  if (!estLeMot(debut, 'envoyer') || !estLeMot(flux.regarder(1), 'email')) {
    throw new ErreurSyntaxique(`sous « quand … est cree : », on écrit : ${exemple}`, debut.ligne);
  }
  flux.avancer();
  flux.avancer();
  const cible = flux.actuel();
  let destinataire: EnvoiEmail['destinataire'];
  if (estLeMot(cible, 'admins')) {
    flux.avancer();
    destinataire = { genre: 'admins' };
  } else if (cible.type === 'CHAINE') {
    flux.avancer();
    destinataire = { genre: 'adresse', adresse: cible.valeur };
  } else if (estMot(cible) && flux.regarder(1).valeur === '.' && estMot(flux.regarder(2))) {
    flux.avancer();
    flux.avancer();
    destinataire = { genre: 'champ', donnee: cible.valeur, champ: flux.avancer().valeur };
  } else {
    throw new ErreurSyntaxique(`à qui part cet e-mail ? « aux admins », une adresse entre guillemets, ou le champ d'une fiche (a commande.email). Par exemple : ${exemple}`, cible.ligne);
  }
  const lireTexte = (mot: string) => {
    const jeton = flux.actuel();
    if (!estLeMot(jeton, mot) || flux.regarder(1).type !== 'CHAINE') throw new ErreurSyntaxique(`il manque ${mot} "…" dans cet e-mail : ${exemple}`, jeton.ligne);
    flux.avancer();
    const chaine = flux.avancer();
    return chaine.parties ?? [{ type: 'texte' as const, valeur: chaine.valeur }];
  };
  flux.attendre('MOT_CLE', 'avec', `« avec sujet "…" et texte "…" » après le destinataire : ${exemple}`);
  const sujet = lireTexte('sujet');
  flux.attendre('MOT_CLE', 'et', `« et texte "…" » après le sujet : ${exemple}`);
  return { destinataire, sujet, texte: lireTexte('texte'), ligne: debut.ligne };
}

/** « tout le monde peut lire produit », « seul admin peut modifier produit ». */
/** La ligne dit-elle qui peut interroger l'IA ? */
/** « avec montant = 10 et raison = champ "Raison" ». */
function lireAvec(flux: FluxTokens): { champ: string; valeur: Expression }[] {
  const liste: { champ: string; valeur: Expression }[] = [];
  flux.avancer();
  do {
    const champ = flux.attendreNom('le nom de la valeur').nom;
    flux.attendre('PONCTUATION', '=', `« = » suivi de la valeur de « ${champ} »`);
    liste.push({ champ, valeur: analyserOperande(flux) });
  } while (flux.accepter('MOT_CLE', 'et'));
  return liste;
}

/**
 * « ia », « emails », « paiements » : le programme dit seulement ce dont il a besoin ; le service se choisit dans le .env.
 * L'ancienne forme (« ia par anthropic »…) reste acceptée pour ne casser aucun projet : l'analyse dit alors quoi écrire.
 */
function analyserBesoin(flux: FluxTokens, mot: string, ancien: string, ou: string): { ligne: number; ancien?: string } {
  const debut = flux.avancer();
  if (flux.verifier('FIN_LIGNE') || flux.estFini()) return { ligne: debut.ligne };
  if (estLeMot(flux.actuel(), 'par') && motDe(flux.regarder(1)) === ancien && (flux.regarder(2).type === 'FIN_LIGNE' || flux.regarder(2).type === 'FIN_FICHIER')) {
    flux.avancer();
    flux.avancer();
    return { ligne: debut.ligne, ancien: `${mot} par ${ancien}` };
  }
  throw new ErreurSyntaxique(`« ${mot} » s’écrit seul : ${ou}, pas dans le programme.`, debut.ligne);
}

function estDroitIa(flux: FluxTokens): boolean {
  for (let i = 0; i < 12 && flux.regarder(i).type !== 'FIN_LIGNE'; i++) {
    if (estLeMot(flux.regarder(i), 'peut') || estLeMot(flux.regarder(i), 'peuvent')) return estLeMot(flux.regarder(i + 1), 'demander');
  }
  return false;
}

function estDroitAgent(flux: FluxTokens): boolean {
  for (let i = 0; i < 12 && flux.regarder(i).type !== 'FIN_LIGNE'; i++) {
    if (estLeMot(flux.regarder(i), 'peut') || estLeMot(flux.regarder(i), 'peuvent')) return estLeMot(flux.regarder(i + 1), 'parler');
  }
  return false;
}

/**
 * « agent "conseiller" avec ia "rapide" : » : consignes, outils autorisés, budget et mémoire.
 * En haut du fichier (`appareil`), c'est un agent de l'appareil : ses outils sont des fonctions
 * (« peut utiliser ajouter_seance ») ; l'analyse refuse ce qui ne lui va pas, avec la ligne.
 */
function analyserAgentServeur(flux: FluxTokens, appareil = false): AgentServeur {
  const debut = flux.avancer();
  const nom = flux.attendre('CHAINE', undefined, 'le nom de l’agent entre guillemets : agent "conseiller" :').valeur;
  let ia: string | undefined;
  if (estLeMot(flux.actuel(), 'avec')) {
    flux.avancer();
    if (!estLeMot(flux.actuel(), 'ia') || flux.regarder(1).type !== 'CHAINE') {
      throw new ErreurSyntaxique(`on écrit : agent "${nom}" avec ia "rapide" :`, debut.ligne);
    }
    flux.avancer();
    ia = flux.avancer().valeur;
  }
  flux.attendre('PONCTUATION', ':', `deux-points après la déclaration de l’agent « ${nom} »`);
  let consignes: AgentServeur['consignes'];
  const outils: OutilAgent[] = [];
  let maxEtapes: AgentServeur['maxEtapes'];
  let maxEuros: AgentServeur['maxEuros'];
  let memoire: AgentServeur['memoire'];
  chaqueLigne(flux, () => {
    const t = flux.actuel();
    const { ligne } = t;
    if (estLeMot(t, 'consignes')) {
      flux.avancer();
      const texte = flux.attendre('CHAINE', undefined, 'les consignes de l’agent entre guillemets : consignes "…"');
      if (texte.parties?.some((p) => p.type !== 'texte')) throw new ErreurSyntaxique('les consignes d’un agent s’écrivent en texte fixe, sans valeur insérée.', ligne);
      if (consignes) throw new ErreurSyntaxique(`les consignes de l’agent « ${nom} » sont déjà écrites (ligne ${consignes.ligne}).`, ligne);
      consignes = { texte: texte.valeur, ligne };
      return;
    }
    if (estLeMot(t, 'peut')) {
      flux.avancer();
      if (estLeMot(flux.actuel(), 'lire')) {
        flux.avancer();
        const donnee = flux.attendreNom('le nom de la donnée que l’agent peut lire : peut lire produit').nom;
        outils.push({ genre: 'lire', donnee, ligne });
        return;
      }
      if (estLeMot(flux.actuel(), 'faire')) {
        flux.avancer();
        const action = flux.attendre('CHAINE', undefined, 'le nom de l’action entre guillemets : peut faire "rembourser" sur commande').valeur;
        if (!estLeMot(flux.actuel(), 'sur')) throw new ErreurSyntaxique(`on écrit : peut faire "${action}" sur commande`, ligne);
        flux.avancer();
        const donnee = flux.attendreNom('la donnée de l’action : peut faire "rembourser" sur commande').nom;
        let accord: 'personne' | string | undefined;
        if (estLeMot(flux.actuel(), 'avec')) {
          flux.avancer();
          if (!estLeMot(flux.actuel(), 'accord')) throw new ErreurSyntaxique(`après « avec », écrivez « accord » ou « accord de gerant » : peut faire "${action}" sur ${donnee} avec accord`, ligne);
          flux.avancer();
          // « de » est sauté par le lexer : si un nom suit sur la ligne, c'est le rôle qui donne son accord.
          if (!flux.verifier('FIN_LIGNE') && !flux.verifier('DEDENT') && !flux.estFini()) {
            accord = flux.attendreNom('le rôle qui donne son accord : avec accord de gerant').nom;
          } else {
            accord = 'personne';
          }
        }
        outils.push({ genre: 'faire', action, donnee, ...(accord !== undefined ? { accord } : {}), ligne });
        return;
      }
      if (estLeMot(flux.actuel(), 'confier')) {
        flux.avancer();
        if (!estLeMot(flux.actuel(), 'agent') || flux.regarder(1).type !== 'CHAINE') {
          throw new ErreurSyntaxique('on écrit : peut confier a agent "comptable"', ligne);
        }
        flux.avancer();
        const cible = flux.avancer().valeur;
        outils.push({ genre: 'confier', agent: cible, ligne });
        return;
      }
      if (estLeMot(flux.actuel(), 'utiliser')) {
        flux.avancer();
        // « peut utiliser ajouter_seance » : une fonction du programme ; l'analyse dit où elle est permise.
        if (flux.actuel().type === 'IDENTIFIANT' && !(estLeMot(flux.actuel(), 'outils') && flux.regarder(1).type === 'CHAINE')) {
          const fonction = flux.avancer().valeur;
          outils.push({ genre: 'fonction', fonction, ligne });
          return;
        }
        if (!estLeMot(flux.actuel(), 'outils') || flux.regarder(1).type !== 'CHAINE') {
          throw new ErreurSyntaxique('on écrit : peut utiliser les outils de "meteo"', ligne);
        }
        flux.avancer();
        const source = flux.avancer().valeur;
        let accord: 'personne' | string | undefined;
        if (estLeMot(flux.actuel(), 'avec')) {
          flux.avancer();
          if (!estLeMot(flux.actuel(), 'accord')) {
            throw new ErreurSyntaxique(`après « avec », écrivez « accord » ou « accord de gerant » : peut utiliser les outils de "${source}" avec accord`, ligne);
          }
          flux.avancer();
          // « de » est sauté par le lexer : si un nom suit sur la ligne, c'est le rôle qui donne son accord.
          if (!flux.verifier('FIN_LIGNE') && !flux.verifier('DEDENT') && !flux.estFini()) {
            accord = flux.attendreNom('le rôle qui donne son accord : avec accord de gerant').nom;
          } else {
            accord = 'personne';
          }
        }
        outils.push({ genre: 'mcp', source, ...(accord !== undefined ? { accord } : {}), ligne });
        return;
      }
      throw new ErreurSyntaxique(appareil ? 'dans un agent de l’appareil, après « peut », écrivez « utiliser <fonction> » : peut utiliser ajouter_seance' : 'dans un agent, après « peut », écrivez « lire <donnee> », « faire "…" sur <donnee> » ou « confier a agent "…" ».', ligne);
    }
    // « au plus 10 etapes » ou « au plus 2 euros par conversation » (« au » est sauté par le lexer).
    if (estLeMot(t, 'plus')) {
      flux.avancer();
      const negatif = flux.accepter('PONCTUATION', '-');
      const jetonNombre = flux.attendre('NOMBRE', undefined, 'un nombre après « au plus » : au plus 10 etapes, ou au plus 2 euros par conversation');
      const valeur = (negatif ? -1 : 1) * Number(jetonNombre.valeur);
      if (estLeMot(flux.actuel(), 'etapes') || estLeMot(flux.actuel(), 'etape')) {
        flux.avancer();
        if (maxEtapes) throw new ErreurSyntaxique(`la limite d’étapes de l’agent « ${nom} » est déjà écrite (ligne ${maxEtapes.ligne}).`, ligne);
        maxEtapes = { valeur, ligne };
        return;
      }
      if (estLeMot(flux.actuel(), 'euros') || estLeMot(flux.actuel(), 'euro')) {
        flux.avancer();
        if (!estLeMot(flux.actuel(), 'par') || !estLeMot(flux.regarder(1), 'conversation')) {
          throw new ErreurSyntaxique('on écrit : au plus 2 euros par conversation', ligne);
        }
        flux.avancer();
        flux.avancer();
        if (maxEuros) throw new ErreurSyntaxique(`la limite en euros de l’agent « ${nom} » est déjà écrite (ligne ${maxEuros.ligne}).`, ligne);
        maxEuros = { valeur, ligne };
        return;
      }
      throw new ErreurSyntaxique('après « au plus <nombre> », écrivez « etapes » ou « euros par conversation ».', ligne);
    }
    // « se souvient des conversations » (« se » et « des » sont sautés par le lexer).
    if (estLeMot(t, 'souvient')) {
      flux.avancer();
      if (!estLeMot(flux.actuel(), 'conversations') && !estLeMot(flux.actuel(), 'conversation')) {
        throw new ErreurSyntaxique('on écrit : se souvient des conversations', ligne);
      }
      flux.avancer();
      if (memoire) throw new ErreurSyntaxique(`« se souvient des conversations » est déjà écrit pour l’agent « ${nom} » (ligne ${memoire.ligne}).`, ligne);
      memoire = { ligne };
      return;
    }
    throw new ErreurSyntaxique(
      `ligne inconnue dans l’agent « ${nom} » : « ${t.original ?? t.valeur} ». Écrivez consignes "…", peut lire …, peut faire "…" sur …, peut confier a agent "…", au plus N etapes, au plus N euros par conversation ou se souvient des conversations.`,
      ligne,
    );
  });
  return {
    type: 'AgentServeur',
    nom,
    ...(ia !== undefined ? { ia } : {}),
    ...(consignes ? { consignes } : {}),
    outils,
    ...(maxEtapes ? { maxEtapes } : {}),
    ...(maxEuros ? { maxEuros } : {}),
    ...(memoire ? { memoire } : {}),
    ligne: debut.ligne,
  };
}

/** « ses membres », dans une règle : tous les rôles du groupe. */
const SES_MEMBRES = '§membres';
export function remplacerSesMembres(noeud: unknown, roles: string[] | undefined): void {
  if (Array.isArray(noeud)) return noeud.forEach((n) => remplacerSesMembres(n, roles));
  if (!noeud || typeof noeud !== 'object') return;
  const n = noeud as { qui?: unknown; ligne?: number };
  if (n.qui === `role:${SES_MEMBRES}`) {
    if (!roles?.length) throw new ErreurSyntaxique('« ses membres » demande des rôles par groupe : roles gerant et vendeur dans chaque boutique selon membre', n.ligne ?? 1);
    n.qui = `role:${roles.join(',')}`;
  }
  Object.values(noeud).forEach((v) => remplacerSesMembres(v, roles));
}

/** La faute d'une règle qui ne dit pas qui agit. */
export const QUI_PEUT_AGIR = 'qui peut agir ? Écrivez « tout le monde », « connecte » ou « seul admin », puis « peut … »';

function analyserRegle(flux: FluxTokens, avecRoles: boolean | { ligne: number }[] = false): Regle | ActionServeur | ResumeServeur | DroitIa | DroitAgent {
  const debut = flux.actuel();
  const mots: string[] = [];
  while (!estLeMot(flux.actuel(), 'peut') && !estLeMot(flux.actuel(), 'peuvent') && !flux.verifier('FIN_LIGNE') && !flux.estFini()) {
    mots.push(motDe(flux.avancer()));
  }
  // « seul directeur peut … », « seuls directeur et enseignant peuvent … » : des rôles déclarés dans le serveur. Un admin passe toujours.
  // « seul son auteur peut modifier note » : la personne qui a créé la fiche, et elle seule.
  const auteur = mots.join(' ') === 'seul son auteur';
  if (auteur) mots.splice(0, mots.length, 'connecte');
  // « ses membres peuvent lire boutique » : chaque rôle de cette boutique (remplacé à la fin du serveur, une fois ses rôles connus).
  if (mots.join(' ') === 'ses membres') mots.splice(0, mots.length, 'seuls', SES_MEMBRES);
  const seul = mots[0] === 'seul' || mots[0] === 'seuls';
  const nommes = mots.slice(seul ? 1 : 0).filter((m) => m !== 'et' && m !== ',' && m !== 'admin');
  const qui: Qui | undefined = (
    { 'tout monde': 'tout_le_monde', connecte: 'connecte', 'utilisateur connecte': 'connecte', 'seul admin': 'admin', admin: 'admin' } as Record<string, Qui>
  )[mots.join(' ')] ?? (nommes.length > 0 && (seul || avecRoles) ? (`role:${nommes.join(',')}` as Qui) : undefined);
  if (qui?.startsWith('role:') && !seul && Array.isArray(avecRoles)) {
    // Sans « peut » ensuite, ce n'est pas un rôle : la faute se dit tout de suite.
    if (flux.verifier('FIN_LIGNE') || flux.estFini()) throw new ErreurSyntaxique(QUI_PEUT_AGIR, debut.ligne);
    avecRoles.push({ ligne: debut.ligne });
  }
  if (!qui) throw new ErreurSyntaxique(QUI_PEUT_AGIR, debut.ligne);
  if (estLeMot(flux.actuel(), 'peuvent')) flux.avancer();
  else flux.attendre(flux.actuel().type === 'MOT_CLE' ? 'MOT_CLE' : 'IDENTIFIANT', 'peut', '« peut » suivi d\'une action');

  if (estLeMot(flux.actuel(), 'faire')) return analyserActionServeur(flux, qui, debut.ligne);
  if (estLeMot(flux.actuel(), 'lire') && flux.regarder(1).type === 'CHAINE') return analyserResume(flux, qui, debut.ligne);
  if (estLeMot(flux.actuel(), 'demander')) {
    flux.avancer();
    if (!estLeMot(flux.actuel(), 'ia')) throw new ErreurSyntaxique('on écrit : connecte peut demander a ia', debut.ligne);
    flux.avancer();
    return { type: 'DroitIa', qui, ligne: debut.ligne };
  }
  if (estLeMot(flux.actuel(), 'parler')) {
    flux.avancer();
    if (!estLeMot(flux.actuel(), 'agent') || flux.regarder(1).type !== 'CHAINE') {
      throw new ErreurSyntaxique('on écrit : connecte peut parler a agent "conseiller"', debut.ligne);
    }
    flux.avancer();
    const agent = flux.avancer().valeur;
    return { type: 'DroitAgent', qui, agent, ligne: debut.ligne };
  }

  const actions: ActionDonnee[] = [];
  do {
    const token = flux.avancer();
    const action = motDe(token) as ActionDonnee;
    if (!ACTIONS_DONNEE.includes(action)) {
      throw new ErreurSyntaxique(
        `« ${token.original ?? token.valeur} » n'est pas une action. Actions possibles : ${ACTIONS_DONNEE.join(', ')}.`,
        token.ligne,
      );
    }
    actions.push(action);
  } while (flux.accepter('MOT_CLE', 'et'));

  // « connecte peut lire son compte » : une liste d'une seule fiche, celle de la personne.
  // « connecte peut supprimer son compte » : la personne supprime son propre compte, et aucun autre.
  if (estLeMot(flux.actuel(), 'son') && estLeMot(flux.regarder(1), 'compte')) {
    if (actions.some((a) => a !== 'lire' && a !== 'supprimer')) throw new ErreurSyntaxique('« son compte » se lit ou se supprime : connecte peut lire son compte, connecte peut supprimer son compte', debut.ligne);
    flux.avancer();
    flux.avancer();
    return { type: 'Regle', qui, actions, donnee: 'comptes', soi: true, ligne: debut.ligne };
  }
  const { nom: donnee } = flux.attendreNom('le nom de la donnée');
  if (auteur) {
    if (estLeMot(flux.actuel(), 'si')) throw new ErreurSyntaxique('« seul son auteur » dit déjà quelles fiches : écrivez seulement seul son auteur peut modifier note', debut.ligne);
    return { type: 'Regle', qui, actions, donnee, auteur: true, si: { gauche: { genre: 'fiche', donnee, champ: 'auteur' }, dans: false, droite: { genre: 'utilisateur', champ: 'id' }, ligne: debut.ligne } as ConditionRegle, ligne: debut.ligne };
  }
  if (estLeMot(flux.actuel(), 'si')) {
    flux.avancer();
    return { type: 'Regle', qui, actions, donnee, si: analyserConditionRegle(flux), ligne: debut.ligne };
  }
  // « … peut creer message avec verification humaine » : la création demande le jeton du contrôle anti-robots.
  if (estLeMot(flux.actuel(), 'avec') && estLeMot(flux.regarder(1), 'verification') && estLeMot(flux.regarder(2), 'humaine')) {
    if (!actions.includes('creer')) throw new ErreurSyntaxique(`« avec verification humaine » protège une création : ${mots.join(' ')} peut creer ${donnee} avec verification humaine`, debut.ligne);
    flux.avancer();
    flux.avancer();
    flux.avancer();
    return { type: 'Regle', qui, actions, donnee, verificationHumaine: true, ligne: debut.ligne };
  }
  // « par identifiant » : une fiche à la fois, jamais la liste.
  if (!estLeMot(flux.actuel(), 'par')) return { type: 'Regle', qui, actions, donnee, ligne: debut.ligne };
  flux.avancer();
  if (!estLeMot(flux.actuel(), 'identifiant') || actions.some((a) => a !== 'lire')) {
    throw new ErreurSyntaxique(`« par identifiant » ne vaut que pour la lecture : ${mots.join(' ')} peut lire ${donnee} par identifiant`, debut.ligne);
  }
  flux.avancer();
  return { type: 'Regle', qui, actions, donnee, parIdentifiant: true, ligne: debut.ligne };
}

/** « facture.compte est dans utilisateur.comptes_lies », « utilisateur.id est facture.compte ». */
function analyserConditionRegle(flux: FluxTokens): ConditionRegle {
  const ligne = flux.actuel().ligne;
  const exemple = 'si facture.compte est dans utilisateur.comptes_lies';
  const operande = (): OperandeRegle => {
    const fixe = valeurFixe(flux);
    if (fixe?.genre === 'valeur') return fixe;
    const nom = flux.actuel();
    if (fixe || !estMot(nom) || flux.regarder(1).valeur !== '.' || !estMot(flux.regarder(2))) throw new ErreurSyntaxique(`on écrit par exemple : ${exemple}`, nom.ligne);
    flux.avancer();
    flux.avancer();
    const champ = flux.avancer().valeur;
    return estLeMot(nom, 'utilisateur') ? { genre: 'utilisateur', champ } : { genre: 'fiche', donnee: nom.valeur, champ };
  };
  const gauche = operande();
  if (!estLeMot(flux.actuel(), 'est')) throw new ErreurSyntaxique(`après la première valeur, écrivez « est » ou « est dans » : ${exemple}`, ligne);
  flux.avancer();
  const dans = estLeMot(flux.actuel(), 'dans');
  if (dans) flux.avancer();
  return { gauche, dans, droite: operande(), ligne };
}

function analyserDefinitionComposant(flux: FluxTokens): DefinitionComposant {
  const debut = flux.avancer();
  const nom = flux.attendre('CHAINE', undefined, 'le nom du composant entre guillemets').valeur;
  flux.attendre('PONCTUATION', ':', 'deux-points après le nom du composant');
  const instructions = analyserBloc(flux);
  const parametres = instructions.filter((i): i is Parametre => i.type === 'Parametre');
  const corps = instructions.filter((i) => i.type !== 'Parametre');
  return { type: 'DefinitionComposant', nom, parametres, corps, ligne: debut.ligne };
}

/** « en reglages » à la fin de l'en-tête d'une page ou d'un formulaire. */
function lireEnReglages(flux: FluxTokens): boolean {
  if (!estLeMot(flux.actuel(), 'en') || !estLeMot(flux.regarder(1), 'reglages')) return false;
  flux.avancer();
  flux.avancer();
  return true;
}

function analyserPage(flux: FluxTokens): Page {
  const debut = flux.attendre('MOT_CLE', 'page', 'une déclaration de page');
  const nom = flux.attendre('CHAINE', undefined, 'le nom de la page entre guillemets');
  const entete = analyserEntetePage(flux);
  const { parametres, filtres } = analyserAvecPage(flux);
  const sans = analyserSansDisposition(flux);
  const reglages = lireEnReglages(flux);
  let pleineFenetre = false;
  let dessin: Page['dessin'];
  let barreSysteme: Page['barreSysteme'];
  let appareil: Page['appareil'];
  for (let i = 0; i < 3; i++) {
    // « dans la barre du systeme avec icone "horloge" et nombre reste » : barre des menus du Mac, zone de notification.
    if (estLeMot(flux.actuel(), 'dans') && estLeMot(flux.regarder(1), 'barre') && estLeMot(flux.regarder(2), 'systeme')) {
      const { ligne } = flux.actuel();
      flux.avancer(); flux.avancer(); flux.avancer();
      barreSysteme = { ligne };
      if (estLeMot(flux.actuel(), 'avec') && estLeMot(flux.regarder(1), 'icone')) {
        flux.avancer(); flux.avancer();
        barreSysteme.icone = flux.attendre('CHAINE', undefined, 'le nom de l’icône entre guillemets').valeur;
      }
      // « … et nombre reste » : écrit à côté de l'icône, à toute heure.
      if (estLeMot(flux.actuel(), 'et') && estLeMot(flux.regarder(1), 'nombre')) {
        flux.avancer(); flux.avancer();
        barreSysteme.nombre = flux.attendre('IDENTIFIANT', undefined, 'le nom d’une variable partagée : et nombre reste').valeur;
      }
    }
    // « sur montre », « sur tele » : la page de l'application de la montre ou de la télévision.
    if (flux.verifier('MOT_CLE', 'sur') && (estLeMot(flux.regarder(1), 'montre') || estLeMot(flux.regarder(1), 'tele')) && flux.regarder(2).valeur === ':') {
      flux.avancer();
      appareil = estLeMot(flux.avancer(), 'montre') ? 'montre' : 'tele';
    }
    if (estLeMot(flux.actuel(), 'en') && estLeMot(flux.regarder(1), 'pleine') && estLeMot(flux.regarder(2), 'fenetre')) {
      flux.avancer(); flux.avancer(); flux.avancer();
      pleineFenetre = true;
    }
    if (estLeMot(flux.actuel(), 'dessinee') && estLeMot(flux.regarder(1), 'pour')) {
      flux.avancer(); flux.avancer();
      const largeur = Number(flux.attendre('NOMBRE', undefined, 'la largeur du dessin : dessinee pour 1440 par 900').valeur);
      if (!estLeMot(flux.actuel(), 'par')) throw new ErreurSyntaxique('après la largeur, il faut « par » : dessinee pour 1440 par 900', flux.actuel().ligne);
      flux.avancer();
      const hauteur = Number(flux.attendre('NOMBRE', undefined, 'la hauteur du dessin : dessinee pour 1440 par 900').valeur);
      dessin = { largeur, hauteur };
    }
  }
  flux.attendre('PONCTUATION', ':', 'deux-points après le nom de la page');

  const pageAvant = commencerPage();
  const corps = finirPage(analyserBloc(flux), nom.valeur, pageAvant, debut.ligne);

  // Un morceau « :slug » de l'adresse choisie déclare le paramètre de la page.
  for (const morceau of entete.adresse?.matchAll(/:([A-Za-z_]\w*)/g) ?? []) {
    if (!parametres.includes(morceau[1])) parametres.push(morceau[1]);
  }
  // L'aperçu écrit directement dans la page n'est pas affiché : il décrit la page.
  const apercus = corps.filter((i): i is Apercu => i.type === 'Apercu');
  if (apercus.length > 1) throw new ErreurSyntaxique(`un seul bloc « apercu » par page : il est déjà écrit ligne ${apercus[0].ligne}.`, apercus[1].ligne);
  return {
    type: 'Page',
    nom: nom.valeur,
    ...(reglages ? { reglages } : {}),
    ...(pleineFenetre ? { pleineFenetre } : {}),
    ...(dessin ? { dessin } : {}),
    ...(barreSysteme ? { barreSysteme } : {}),
    ...(appareil ? { appareil } : {}),
    parametres,
    ...(filtres.length > 0 ? { filtres } : {}),
    ...entete,
    ...sans,
    ...(apercus.length ? { apercu: apercus[0] } : {}),
    corps: corps.filter((i) => i.type !== 'Apercu'),
    ligne: debut.ligne,
  };
}

/** Un bloc est la suite d'instructions indentées sous une en-tête. */
/** Ce que la barre d'onglets lit : un texte pour le nom, un pour le badge, onglet après onglet. Rien d'autre ne l'appelle. */
export const COMPOSANT_DES_ONGLETS = 'OngletsHumalis';

const sansGuillemets = (texte: string) => texte.replace(/"/g, '”');

/** Quelques lignes Humalis, lues comme le corps d'une page : l'équivalent simple d'un composant natif. */
function phrases(source: string, ligne: number): Instruction[] {
  const decale = source.split('\n').map((l) => `    ${l}`).join('\n');
  return analyserSyntaxe(analyserLexique(`page "x" :\n${decale}\n`).map((t) => ({ ...t, ligne }))).pages[0].corps;
}

function motAttendu(flux: FluxTokens, mot: string, exemple: string): number {
  if (!estLeMot(flux.actuel(), mot)) throw new ErreurSyntaxique(`on écrit ici : ${exemple}`, flux.actuel().ligne);
  return flux.avancer().ligne;
}

/** Chaque ligne décalée sous la ligne courante. */
function lignesDuBloc(flux: FluxTokens, lire: () => void): void {
  flux.sauterFinsDeLigne();
  if (!flux.accepter('INDENT')) return;
  flux.sauterFinsDeLigne();
  while (!flux.verifier('DEDENT') && !flux.estFini()) {
    lire();
    flux.sauterFinsDeLigne();
  }
  flux.accepter('DEDENT');
}

/** « avec icone "x" » à la fin d'une ligne. */
function lireIcone(flux: FluxTokens): string | undefined {
  if (!flux.verifier('MOT_CLE', 'avec') || !estLeMot(flux.regarder(1), 'icone')) return undefined;
  flux.avancer();
  flux.avancer();
  return flux.attendre('CHAINE', undefined, 'le nom de l’icône entre guillemets').valeur;
}

/** Un bouton et son clic : c'est ce qu'un composant natif affiche, à sa façon, sur chaque cible. */
function boutonEtClic(titre: string, icone: string | undefined, corps: Instruction[], ligne: number): Instruction[] {
  return [...phrases(`bouton "${sansGuillemets(titre)}"${icone ? ` avec icone "${icone}"` : ''}`, ligne), { type: 'Evenement', genre: 'clic', cible: sansGuillemets(titre), corps, ligne }];
}

const blocNatif = (natif: Bloc['natif'], corps: Instruction[], ligne: number, genre: GenreBloc = 'bloc', titre?: Expression): Bloc => ({ type: 'Bloc', genre, natif, styles: [], classes: [], corps, ...(titre ? { titre } : {}), ligne });

/** Les composants natifs ; undefined si la ligne n'en est pas un. Ces mots restent des noms ailleurs. */
function analyserComposantNatif(flux: FluxTokens): Instruction | undefined {
  const a = flux.actuel();
  const b = flux.regarder(1);
  const c = flux.regarder(2);
  if (estLeMot(a, 'recherche') && estLeMot(b, 'dans')) {
    const ligne = flux.avancer().ligne;
    flux.avancer();
    const variable = flux.attendreNom('la variable qui reçoit la recherche').nom;
    let indice = 'Rechercher';
    if (flux.accepter('MOT_CLE', 'avec')) {
      motAttendu(flux, 'indice', 'recherche dans q avec indice "Chercher…"');
      indice = flux.attendre('CHAINE', undefined, 'l’indice entre guillemets').valeur;
    }
    const corps = phrases(`champ "Rechercher" avec indice "${sansGuillemets(indice)}"\nquand l'utilisateur ecrit dans "Rechercher" :\n    changer ${variable} par champ "Rechercher"`, ligne);
    return blocNatif({ genre: 'recherche', variable, indice }, corps, ligne);
  }
  if (estLeMot(a, 'action') && estLeMot(b, 'en') && estLeMot(c, 'glissant')) {
    const ligne = flux.avancer().ligne;
    flux.avancer();
    flux.avancer();
    // « vers la droite » ; « vers la gauche », le sens habituel, peut s'écrire aussi.
    let sens: 'droite' | undefined;
    if (estLeMot(flux.actuel(), 'vers')) {
      const exemple = 'action en glissant vers la droite "Marquer comme lue" :';
      flux.avancer();
      if (estLeMot(flux.actuel(), 'droite')) { flux.avancer(); sens = 'droite'; } else motAttendu(flux, 'gauche', exemple);
    }
    const titre = flux.attendre('CHAINE', undefined, 'le titre de l’action entre guillemets').valeur;
    const icone = lireIcone(flux);
    flux.attendre('PONCTUATION', ':', 'deux-points à la fin de la ligne');
    return blocNatif({ genre: 'glisser', ...(sens ? { sens } : {}) }, boutonEtClic(titre, icone, analyserBloc(flux), ligne), ligne);
  }
  if (estLeMot(a, 'actualiser') && estLeMot(b, 'en') && estLeMot(c, 'tirant')) {
    const ligne = flux.avancer().ligne;
    flux.avancer();
    flux.avancer();
    flux.attendre('PONCTUATION', ':', 'deux-points à la fin de « actualiser en tirant »');
    return blocNatif({ genre: 'actualiser' }, boutonEtClic('Actualiser', 'recharger', analyserBloc(flux), ligne), ligne);
  }
  if (estLeMot(a, 'menu') && estLeMot(b, 'options') && c.valeur === ':') {
    const ligne = flux.avancer().ligne;
    flux.avancer();
    flux.avancer();
    const corps: Instruction[] = [];
    lignesDuBloc(flux, () => {
      const ici = motAttendu(flux, 'option', 'option "Copier" :');
      const titre = flux.attendre('CHAINE', undefined, 'le titre de l’option entre guillemets').valeur;
      const icone = lireIcone(flux);
      flux.attendre('PONCTUATION', ':', 'deux-points à la fin de l’option');
      corps.push(...boutonEtClic(titre, icone, analyserBloc(flux), ici));
    });
    return blocNatif({ genre: 'options' }, corps, ligne, 'deroulant', (phrases('texte "…"', ligne)[0] as Element).contenu);
  }
  if (estLeMot(a, 'etat') && estLeMot(b, 'vide') && c.type === 'CHAINE') {
    const ligne = flux.avancer().ligne;
    flux.avancer();
    const titre = flux.avancer().valeur;
    let icone: string | undefined;
    let description: string | undefined;
    if (flux.accepter('MOT_CLE', 'avec')) {
      do {
        if (estLeMot(flux.actuel(), 'icone')) {
          flux.avancer();
          icone = flux.attendre('CHAINE', undefined, 'le nom de l’icône entre guillemets').valeur;
        } else {
          motAttendu(flux, 'description', 'etat vide "Aucune commande" avec icone "boite" et description "…"');
          description = flux.attendre('CHAINE', undefined, 'la description entre guillemets').valeur;
        }
      } while (flux.accepter('MOT_CLE', 'et'));
    }
    return blocNatif({ genre: 'vide', ...(icone ? { icone } : {}) }, phrases(`soustitre "${sansGuillemets(titre)}"${description !== undefined ? `\ntexte "${sansGuillemets(description)}"` : ''}`, ligne), ligne);
  }
  if (estLeMot(a, 'barre') && estLeMot(b, 'outils')) {
    const ligne = flux.avancer().ligne;
    flux.avancer();
    flux.attendre('PONCTUATION', ':', 'deux-points à la fin de « barre d’outils »');
    return blocNatif({ genre: 'outils' }, analyserBloc(flux), ligne, 'ligne');
  }
  if (estLeMot(a, 'groupe') && b.type === 'CHAINE') {
    const ligne = flux.avancer().ligne;
    const titre = flux.avancer().valeur;
    flux.attendre('PONCTUATION', ':', 'deux-points à la fin du groupe');
    return blocNatif({ genre: 'groupe' }, [...phrases(`soustitre "${sansGuillemets(titre)}"`, ligne), ...analyserBloc(flux)], ligne, 'section');
  }
  if (estLeMot(a, 'table') && (b.type === 'IDENTIFIANT' || b.type === 'MOT_CLE') && c.valeur === ':') {
    const ligne = flux.avancer().ligne;
    const liste = flux.attendreNom('la liste à montrer').nom;
    flux.avancer();
    const colonnes: { titre: string; valeur: Expression }[] = [];
    lignesDuBloc(flux, () => {
      motAttendu(flux, 'colonne', 'colonne "Total" avec c.total');
      const titre = flux.attendre('CHAINE', undefined, 'le titre de la colonne entre guillemets').valeur;
      flux.attendre('MOT_CLE', 'avec', '« avec » puis la valeur de la colonne');
      colonnes.push({ titre, valeur: analyserExpression(flux) });
    });
    const premiere = colonnes[0]?.valeur as { objet?: { nom?: string }; nom?: string } | undefined;
    const variable = premiere?.objet?.nom ?? premiere?.nom;
    if (!variable) throw new ErreurSyntaxique('« table » attend des colonnes écrites sur un élément : colonne "Total" avec c.total', ligne);
    const modele = phrases('texte "x"', ligne)[0] as Element;
    const rangee = phrases(`pour chaque ${variable} dans ${liste} :\n    ligne :\n        texte "x"`, ligne)[0] as Boucle;
    (rangee.corps[0] as Bloc).corps = colonnes.map((col) => ({ ...modele, contenu: col.valeur }));
    return blocNatif({ genre: 'table', colonnes: colonnes.map((col) => col.titre) }, [rangee], ligne);
  }
  return undefined;
}

/** `intercepter` lit lui-même une ligne qui n'est pas une instruction (« jeton … » dans une capture) ; il rend vrai s'il l'a lue. */
export function analyserBloc(flux: FluxTokens, intercepter?: (flux: FluxTokens) => boolean): Instruction[] {
  const instructions: Instruction[] = [];
  flux.sauterFinsDeLigne();

  if (!flux.accepter('INDENT')) {
    return instructions;
  }

  flux.sauterFinsDeLigne();
  const niveau = flux.niveau();

  while (!flux.verifier('DEDENT') && !flux.estFini()) {
    try {
      if (intercepter?.(flux)) {
        flux.sauterFinsDeLigne();
        continue;
      }
      const plusieurs = estDecomposition(flux)
        ? analyserDecomposition(flux)
        : flux.verifier('MOT_CLE', 'quand') ? analyserEvenementTempsReel(flux) : (phraseVoix(flux) ?? analyserPhraseTempsReel(flux) ?? analyserPhraseMorceaux(flux));
      if (plusieurs) instructions.push(...plusieurs);
      else {
        const instruction = analyserInstruction(flux);
        // « envoyer requete … par 20 dans produits » : ce qui suit la lecture d'un premier morceau.
        instructions.push(instruction, ...apresInstruction(instruction));
      }
    } catch (erreur) {
      // La faute est notée, et la lecture reprend à l'instruction suivante de ce bloc.
      if (!(erreur instanceof ErreurSyntaxique) || lecturesOuvertes !== 1 || reprises.length >= FAUTES_AU_PLUS || erreur.autres !== undefined) throw erreur;
      reprises.push(erreur);
      reprendre(flux, niveau);
    }
    flux.sauterFinsDeLigne();
  }

  flux.accepter('DEDENT');
  return instructions;
}

/** Une phrase de conversation, de son ou de fil (voix.ts), avant les appels entre personnes qui partagent des mots. */
function phraseVoix(flux: FluxTokens): Instruction[] | undefined {
  const voix = analyserActionVoix(flux, { expression: analyserExpression, operande: analyserOperande, adresse: lireAdresse }, phrasesDeLaPersonne());
  return voix ? [voix] : undefined;
}

export function analyserInstruction(flux: FluxTokens): Instruction {
  const persistance = analyserActionPersistance(flux, analyserExpression);
  if (persistance) return persistance;
  // Le multijoueur (salons.ts) : creer, rejoindre, quitter, partager, envoyer evenement.
  const salon = analyserActionSalon(flux, analyserExpression);
  if (salon) return salon;
  const natif = analyserComposantNatif(flux);
  if (natif) return natif;
  // La simulation dans une page (simulation.ts).
  const simulation = analyserInstructionSimulation(flux);
  if (simulation) return simulation;
  // Les jeux : « scene … : », « a chaque image : », les formes d'une scène, les sons (jeux.ts).
  const jeu = analyserInstructionJeu(flux, OUTILS);
  if (jeu) return jeu;
  // Le réseau d'un programme : « ecouter en tcp … », « se connecter en tcp … », « envoyer … a connexion »… (reseau.ts).
  const reseau = analyserActionReseau(flux);
  if (reseau) return reseau;
  // L'embarqué : « allumer led », « regler ventilateur a 60 % » (embarque.ts).
  const broche = lireActionBroche(flux);
  if (broche) return broche;

  // Dans un programme : « creer le dossier "x" », « supprimer le fichier "x" » (« le » est écarté par le lexer).
  if (estLeMot(flux.actuel(), 'creer') && estLeMot(flux.regarder(1), 'dossier') && commenceUneValeurOuParenthese(flux.regarder(2))) {
    const debut = flux.avancer();
    flux.avancer();
    return { type: 'ActionSysteme', operation: 'creerDossier', chemin: analyserExpression(flux), ligne: debut.ligne };
  }
  if (estLeMot(flux.actuel(), 'supprimer') && estLeMot(flux.regarder(1), 'fichier') && commenceUneValeurOuParenthese(flux.regarder(2))) {
    const debut = flux.avancer();
    flux.avancer();
    return { type: 'ActionSysteme', operation: 'supprimerFichier', chemin: analyserExpression(flux), ligne: debut.ligne };
  }
  // « lancer la commande "git" avec ["status"] dans resultat » (« la » est écarté par le lexer).
  if (estLeMot(flux.actuel(), 'lancer') && estLeMot(flux.regarder(1), 'commande') && commenceUneValeurOuParenthese(flux.regarder(2))) {
    const debut = flux.avancer();
    flux.avancer();
    const chemin = analyserFacteurSeul(flux);
    let arguments_: Expression | undefined;
    if (flux.accepter('MOT_CLE', 'avec')) arguments_ = analyserFacteurSeul(flux);
    flux.attendre('MOT_CLE', 'dans', '« dans » suivi du nom qui reçoit le résultat (lancer la commande "git" avec ["status"] dans resultat)');
    const { nom } = flux.attendreNom('le nom qui reçoit le résultat (resultat.sortie, resultat.erreur, resultat.code)');
    return { type: 'ActionSysteme', operation: 'commande', chemin, ...(arguments_ ? { arguments: arguments_ } : {}), variable: nom, ligne: debut.ligne };
  }


  if (estLeMot(flux.actuel(), 'tableau') && (flux.regarder(1).type === 'CHAINE' || flux.regarder(1).valeur === ':')) {
    const debut = flux.avancer();
    const legende = flux.verifier('PONCTUATION', ':') ? undefined : analyserValeur(flux);
    flux.attendre('PONCTUATION', ':', 'deux-points après la légende du tableau');
    flux.sauterFinsDeLigne();
    const colonnes: Expression[] = [];
    const rangees: Expression[][] = [];
    if (flux.accepter('INDENT')) {
      flux.sauterFinsDeLigne();
      while (!flux.verifier('DEDENT') && !flux.estFini()) {
        const genre = flux.avancer();
        if (!estLeMot(genre, 'colonnes') && !estLeMot(genre, 'rangee')) throw new ErreurSyntaxique('un tableau contient « colonnes » et « rangee ».', genre.ligne);
        const cellules = [analyserValeur(flux)];
        while (flux.accepter('PONCTUATION', ',')) cellules.push(analyserValeur(flux));
        if (estLeMot(genre, 'colonnes')) colonnes.push(...cellules);
        else rangees.push(cellules);
        flux.sauterFinsDeLigne();
      }
      flux.accepter('DEDENT');
    }
    return { type: 'TableauDocumentation', ...(legende ? { legende } : {}), colonnes, rangees, ligne: debut.ligne };
  }
  if (estLeMot(flux.actuel(), 'liste') && (flux.regarder(1).valeur === ':' || (estLeMot(flux.regarder(1), 'numerotee') && flux.regarder(2).valeur === ':'))) {
    const debut = flux.avancer();
    const numerotee = estLeMot(flux.actuel(), 'numerotee');
    if (numerotee) flux.avancer();
    flux.attendre('PONCTUATION', ':', 'deux-points après « liste »');
    return { type: 'Bloc', genre: numerotee ? 'listeNumerotee' : 'liste', styles: [], classes: [], corps: analyserBloc(flux), ligne: debut.ligne };
  }
  if (estLeMot(flux.actuel(), 'code') && estBlocDeCode(flux)) {
    const debut = flux.avancer();
    const langage = flux.verifier('PONCTUATION', ':') || estLeMot(flux.actuel(), 'avec') ? undefined : flux.avancer().valeur;
    // « avec animation frappe » (au chargement), « … au defilement » (quand le bloc arrive à l'écran).
    let frappe: 'chargement' | 'defilement' | undefined;
    if (estLeMot(flux.actuel(), 'avec')) {
      flux.avancer(); // avec
      flux.avancer(); // animation
      flux.avancer(); // frappe
      frappe = estLeMot(flux.actuel(), 'au') ? (flux.avancer(), flux.avancer(), 'defilement') : 'chargement';
    }
    flux.attendre('PONCTUATION', ':', 'deux-points après « code »');
    flux.accepter('FIN_LIGNE');
    const code = flux.attendre('CODE_BRUT', undefined, 'les lignes du bloc de code').valeur;
    return { type: 'CodeDocumentation', ...(langage ? { langage } : {}), ...(frappe ? { frappe } : {}), code, ligne: debut.ligne };
  }
  if (estLeMot(flux.actuel(), 'en') && estLeMot(flux.regarder(1), 'supposant')) {
    const debut = flux.avancer();
    for (const motAttendu of ['supposant', 'que', 'ca', 'marche']) {
      if (!estLeMot(flux.actuel(), motAttendu)) throw new ErreurSyntaxique(`écrivez « en supposant que ça marche : »`, debut.ligne);
      flux.avancer();
    }
    flux.attendre('PONCTUATION', ':', 'deux-points après « en supposant que ça marche »');
    return { type: 'Supposant', corps: analyserBloc(flux), ligne: debut.ligne };
  }
  if (flux.verifier('MOT_CLE', 'variable')) {
    return analyserVariable(flux);
  }
  const declarationSymbole = analyserInstructionSymbole(flux);
  if (declarationSymbole) return declarationSymbole;

  // « continuer vers "admin" » : là où la personne allait avant de se connecter, sinon cette page.
  if (estLeMot(flux.actuel(), 'continuer') && flux.regarder(1).type === 'MOT_CLE' && flux.regarder(1).valeur === 'vers') {
    const debut = flux.avancer();
    flux.avancer();
    return { type: 'Action', action: 'rediriger', arguments: [analyserExpression(flux)], continuer: true, ligne: debut.ligne };
  }

  // « apercu : » : le titre, la description et l'image de partage de la page.
  if (estApercu(flux)) return analyserApercu(flux, analyserExpression);

  // « sous page » : l'endroit où une page parente montre sa sous-page.
  if (estLeMot(flux.actuel(), 'sous') && estLeMot(flux.regarder(1), 'page')) {
    const debut = flux.avancer();
    flux.avancer();
    return { type: 'SousPage', ligne: debut.ligne };
  }

  // « revenir » ou « revenir vers "catalogue" » : le retour du navigateur ; « revenir » seul reste un nom possible.
  if (estLeMot(flux.actuel(), 'revenir') && (flux.regarder(1).type === 'FIN_LIGNE' || flux.regarder(1).type === 'FIN_FICHIER' || flux.regarder(1).type === 'DEDENT' || (flux.regarder(1).type === 'MOT_CLE' && flux.regarder(1).valeur === 'vers'))) {
    const debut = flux.avancer();
    const vers = flux.accepter('MOT_CLE', 'vers') ? [analyserExpression(flux)] : [];
    return { type: 'Action', action: 'revenir', arguments: vers, ligne: debut.ligne };
  }

  // « recharger produits » ; « recharger » seul reste un nom possible.
  if (estLeMot(flux.actuel(), 'recharger') && estUnNom(flux.regarder(1))) {
    const debut = flux.avancer();
    return { type: 'Rechargement', variable: flux.attendreNom('le nom de la variable à recharger').nom, ligne: debut.ligne };
  }

  // « relire la page » ; « relire » seul reste un nom possible.
  if (estLeMot(flux.actuel(), 'relire') && estLeMot(flux.regarder(1), 'page') && ['FIN_LIGNE', 'FIN_FICHIER', 'DEDENT'].includes(flux.regarder(2).type)) {
    const debut = flux.avancer();
    flux.avancer();
    return { type: 'RelecturePage', ligne: debut.ligne };
  }

  // « essayer : » puis, au même niveau, « si erreur : ».
  if (estLeMot(flux.actuel(), 'essayer') && flux.regarder(1).type === 'PONCTUATION' && flux.regarder(1).valeur === ':') {
    const debut = flux.avancer();
    flux.avancer();
    const corps = analyserBloc(flux);
    flux.sauterFinsDeLigne();
    let siErreur: Instruction[] = [];
    if (flux.verifier('MOT_CLE', 'si') && estLeMot(flux.regarder(1), 'erreur') && flux.regarder(2).type === 'PONCTUATION' && flux.regarder(2).valeur === ':') {
      flux.avancer();
      flux.avancer();
      flux.avancer();
      siErreur = analyserBloc(flux);
    }
    return { type: 'Essayer', corps, siErreur, ligne: debut.ligne };
  }

  // « fonction vider_panier : » dans une page : une fonction d'actions de cette page.
  if (estLeMot(flux.actuel(), 'fonction') && estUnNom(flux.regarder(1))) return analyserFonction(flux);

  // « produire n » : la valeur suivante d'une suite.
  if (estLeMot(flux.actuel(), 'produire') && commenceUneValeurOuParenthese(flux.regarder(1))) {
    const debut = flux.avancer();
    return { type: 'Produire', valeur: analyserExpression(flux), ligne: debut.ligne };
  }

  // « option sortie (texte) = … : "…" », au début d'un programme.
  if (dansLeProgramme && estLeMot(flux.actuel(), 'option') && estUnNom(flux.regarder(1)) && flux.regarder(2).type === 'PONCTUATION' && flux.regarder(2).valeur === '(') return analyserOption(flux);

  // « mien.deposer(5) », « (element 1 de comptes).deposer(5) » seul sur une ligne : l'appel d'une méthode.
  if ((estUnNom(flux.actuel()) && flux.regarder(1).type === 'PONCTUATION' && flux.regarder(1).valeur === '.') || flux.verifier('PONCTUATION', '(')) {
    const m = flux.marque();
    try {
      const appel = analyserExpression(flux);
      if (appel.type === 'AppelMethode' && (flux.verifier('FIN_LIGNE') || flux.verifier('DEDENT') || flux.estFini())) return { type: 'ExecutionMethode', appel, ligne: appel.ligne };
    } catch (erreur) {
      if (!(erreur instanceof ErreurSyntaxique)) throw erreur;
    }
    flux.revenir(m);
  }

  // « vider_panier() » seul sur une ligne : l'appel d'une fonction d'actions (« rendre (a + b) / 2 » n'en est pas un).
  // « afficher (x).solde », avec un espace, est une action suivie d'une valeur entre parenthèses (« texte ("Nuit" si … sinon
  // "Jour") », un élément) ; « ajouter(3) », collé, appelle la fonction « ajouter ».
  const espaceAvantParenthese = flux.regarder(1).colonne > flux.actuel().colonne + (flux.actuel().original ?? flux.actuel().valeur).length;
  if (estUnNom(flux.actuel()) && !((estAction(flux) || estElement(flux)) && espaceAvantParenthese) && !estLeMot(flux.actuel(), 'rendre') && !estLeMot(flux.actuel(), 'refuser') && flux.regarder(1).type === 'PONCTUATION' && flux.regarder(1).valeur === '(') {
    const appel = analyserExpression(flux);
    if (appel.type === 'Appel') return { type: 'Execution', nom: appel.nom, arguments: appel.arguments, ligne: appel.ligne };
  }

  // « constante tva = 16 » ; « constante » seul reste un nom de variable possible.
  if (estConstante(flux)) return { ...analyserVariable(flux), calcul: true, constante: true };

  // « calcul total = … », « calcul gros (tableau de bilan) = … » (le type d'un tableau que le compilateur ne peut pas
  // lire : une requête SQL, un fichier choisi) ; « calcul » seul reste un nom de variable possible.
  if (
    flux.verifier('MOT_CLE', 'calcul') &&
    ((estUnNom(flux.regarder(1)) && flux.regarder(2).type === 'PONCTUATION' && (flux.regarder(2).valeur === '=' || flux.regarder(2).valeur === '(')) ||
      // « calcul de = 1 » : le petit mot est sauté, le « = » suit aussitôt ; analyserVariable dit pourquoi « de » ne peut pas nommer.
      (flux.regarder(1).type === 'PONCTUATION' && flux.regarder(1).valeur === '='))
  ) {
    return { ...analyserVariable(flux), calcul: true };
  }

  if (flux.verifier('MOT_CLE', 'si')) {
    return analyserCondition(flux);
  }

  if (flux.verifier('MOT_CLE', 'quand')) {
    return analyserEvenement(flux);
  }

  // Boucles et choix (tâche 1) : ces mots ne comptent qu'en tête de ligne, à leur place.
  if (estLeMot(flux.actuel(), 'tant') && estLeMot(flux.regarder(1), 'que')) {
    const debut = flux.avancer();
    flux.avancer();
    const test = analyserTestCombine(flux);
    flux.attendre('PONCTUATION', ':', 'deux-points à la fin de « tant que … »');
    return { type: 'TantQue', test, corps: analyserBloc(flux), ligne: debut.ligne };
  }
  if (estLeMot(flux.actuel(), 'repeter') && !(flux.regarder(1).type === 'PONCTUATION' && flux.regarder(1).valeur === '=')) {
    const debut = flux.avancer();
    const fois = analyserExpression(flux);
    if (!estLeMot(flux.actuel(), 'fois')) {
      throw new ErreurSyntaxique('il manque « fois » : écrivez par exemple « repeter 3 fois : ».', flux.actuel().ligne);
    }
    flux.avancer();
    flux.attendre('PONCTUATION', ':', 'deux-points après « fois »');
    return { type: 'Repeter', fois, corps: analyserBloc(flux), ligne: debut.ligne };
  }
  const finDeLigne = (t: Token) => t.type === 'FIN_LIGNE' || t.type === 'FIN_FICHIER' || t.type === 'DEDENT';
  if (estLeMot(flux.actuel(), 'arreter') && finDeLigne(flux.regarder(1))) {
    return { type: 'Arreter', ligne: flux.avancer().ligne };
  }
  if (estLeMot(flux.actuel(), 'passer') && estLeMot(flux.regarder(1), 'suivant')) {
    const debut = flux.avancer();
    flux.avancer();
    return { type: 'PasserAuSuivant', ligne: debut.ligne };
  }
  if (estLeMot(flux.actuel(), 'selon') && !(flux.regarder(1).type === 'PONCTUATION' && flux.regarder(1).valeur === '=')) {
    return analyserSelon(flux);
  }
  // « compter la reussite de l'experience "connexion" » (experiences.ts).
  if (estCompterReussite(flux)) return analyserCompterReussite(flux);

  // « rendre prix * 2 » : la valeur d'une fonction ; « rendre » seul reste un nom possible.
  const apresRendre = flux.regarder(1);
  if (
    estLeMot(flux.actuel(), 'rendre') &&
    (commenceUneValeur(apresRendre) ||
      (apresRendre.type === 'PONCTUATION' && ['(', '-'].includes(apresRendre.valeur)) ||
      (apresRendre.type === 'MOT_CLE' && apresRendre.valeur === 'rien'))
  ) {
    const debut = flux.avancer();
    // « rendre n est superieur a 10 » : une condition, rendue vraie ou fausse.
    return { type: 'Rendre', valeur: analyserValeurOuTest(flux), ligne: debut.ligne };
  }

  if (flux.verifier('MOT_CLE', 'pour')) {
    return analyserBoucle(flux);
  }

  // « creer mon compte avec champ "Email" et champ "Mot de passe" » et « confirmer mon adresse » : l'inscription libre.
  if (estLeMot(flux.actuel(), 'creer') && estLeMot(flux.regarder(1), 'mon') && estLeMot(flux.regarder(2), 'compte')) return analyserCreationCompte(flux);
  if (estLeMot(flux.actuel(), 'confirmer') && estLeMot(flux.regarder(1), 'mon') && estLeMot(flux.regarder(2), 'adresse') && flux.regarder(3).type === 'FIN_LIGNE') {
    const debut = flux.avancer();
    flux.avancer();
    flux.avancer();
    return { type: 'ConfirmationAdresse', ligne: debut.ligne } satisfies ConfirmationAdresse;
  }

  // Les interactions : « apres 3 secondes : », « toutes les … : », « copier … »,
  // « partager … », « confirmer … : », « fenetre "…" : ». Ces mots ne comptent
  // qu'en tête de ligne, suivis de leur valeur ; ailleurs, ce sont des noms.
  if (estInteraction(flux)) {
    return analyserInteraction(flux, OUTILS);
  }

  // « se connecter avec … », « se deconnecter » : « se » est un petit mot
  // déjà sauté, comme dans « la page se charge ».
  // « ouvrir la session avec reponse » : la session qu'une API rend dans une réponse ordinaire.
  if (estLeMot(flux.actuel(), 'ouvrir') && estLeMot(flux.regarder(1), 'session')) {
    const debut = flux.avancer();
    flux.avancer();
    flux.attendre('MOT_CLE', 'avec', '« avec » suivi de la variable qui a reçu la réponse : ouvrir la session avec reponse');
    return { type: 'OuvertureSession', reponse: analyserExpression(flux), ligne: debut.ligne };
  }
  // « se connecter par cle d'acces » : sans mot de passe.
  if (estLeMot(flux.actuel(), 'connecter') && estLeMot(flux.regarder(1), 'par') && estLeMot(flux.regarder(2), 'cle') && estLeMot(flux.regarder(3), 'acces')) {
    const debut = flux.avancer();
    flux.avancer(); flux.avancer(); flux.avancer();
    return { type: 'ConnexionCleAcces', ligne: debut.ligne };
  }
  // « signer defi.options avec cle d'acces dans signature » : le défi d'un serveur, signé par une clé d'accès de l'appareil.
  if (estLeMot(flux.actuel(), 'signer') && flux.regarder(1).type !== 'FIN_LIGNE' && !(flux.regarder(1).type === 'PONCTUATION' && flux.regarder(1).valeur === '=')) {
    const debut = flux.avancer();
    const options = analyserExpression(flux);
    const correcte = flux.verifier('MOT_CLE', 'avec') && estLeMot(flux.regarder(1), 'cle') && estLeMot(flux.regarder(2), 'acces') && flux.regarder(3).type === 'MOT_CLE' && flux.regarder(3).valeur === 'dans';
    if (!correcte) throw new ErreurSyntaxique("on écrit : signer defi.options avec cle d'acces dans signature (le défi envoyé par le serveur, puis la variable qui reçoit la signature)", debut.ligne);
    flux.avancer(); flux.avancer(); flux.avancer(); flux.avancer();
    const resultat = flux.attendreNom('la variable qui reçoit la signature').nom;
    return { type: 'SignatureDefi', options, resultat, ligne: debut.ligne } satisfies SignatureDefi;
  }
  // « demander un accord a google dans accord » (« un » et « a » sont des mots de liaison, déjà sautés).
  if (estLeMot(flux.actuel(), 'demander') && estLeMot(flux.regarder(1), 'accord')) {
    const debut = flux.avancer();
    flux.avancer();
    const exemple = 'on écrit : demander un accord a google dans accord (la variable qui reçoit le code, la preuve et le retour), ou, pour une API : demander un accord a google avec identifiant externes.googleClientId dans accord';
    if (!estLeMot(flux.actuel(), 'google')) throw new ErreurSyntaxique(exemple, debut.ligne);
    flux.avancer();
    let identifiant: Expression | undefined;
    if (estLeMot(flux.actuel(), 'avec')) {
      flux.avancer();
      if (!estLeMot(flux.actuel(), 'identifiant') || estLeMot(flux.regarder(1), 'dans') || flux.regarder(1).type === 'FIN_LIGNE') throw new ErreurSyntaxique(exemple, debut.ligne);
      flux.avancer();
      identifiant = analyserOperande(flux);
    }
    if (!estLeMot(flux.actuel(), 'dans')) throw new ErreurSyntaxique(exemple, debut.ligne);
    flux.avancer();
    const resultat = flux.attendreNom("la variable qui reçoit l'accord de Google").nom;
    return { type: 'AccordGoogle', ...(identifiant ? { identifiant } : {}), resultat, ligne: debut.ligne } satisfies AccordGoogle;
  }
  // « ajouter cle d'acces », « activer double authentification » : sur le compte de la personne connectée.
  if (estLeMot(flux.actuel(), 'ajouter') && estLeMot(flux.regarder(1), 'cle') && estLeMot(flux.regarder(2), 'acces') && flux.regarder(3).type === 'FIN_LIGNE') {
    const debut = flux.avancer();
    flux.avancer(); flux.avancer();
    return { type: 'AjoutCleAcces', ligne: debut.ligne };
  }
  if (estLeMot(flux.actuel(), 'activer') && estLeMot(flux.regarder(1), 'double') && estLeMot(flux.regarder(2), 'authentification')) {
    const debut = flux.avancer();
    flux.avancer(); flux.avancer();
    return { type: 'ActivationDoubleAuthentification', ligne: debut.ligne };
  }
  if (estLeMot(flux.actuel(), 'connecter')) {
    return analyserConnexion(flux);
  }
  if (estLeMot(flux.actuel(), 'deconnecter')) {
    return { type: 'Deconnexion', ligne: flux.avancer().ligne };
  }
  // « supprimer mon compte avec champ "Mot de passe" » ; « supprimer note de "notes" » reste la suppression d'une fiche.
  if (estLeMot(flux.actuel(), 'supprimer') && estLeMot(flux.regarder(1), 'mon') && estLeMot(flux.regarder(2), 'compte')) {
    const debut = flux.avancer();
    flux.avancer();
    flux.avancer();
    if (!flux.accepter('MOT_CLE', 'avec')) return { type: 'SuppressionCompte', ligne: debut.ligne } satisfies SuppressionCompte;
    return { type: 'SuppressionCompte', motDePasse: analyserOperande(flux), ligne: debut.ligne } satisfies SuppressionCompte;
  }

  // « inviter champ "Adresse" comme admin » ; « inviter(…) » reste l'appel d'une fonction de ce nom.
  if (estLeMot(flux.actuel(), 'inviter') && flux.regarder(1).valeur !== '(' && flux.regarder(1).type !== 'FIN_LIGNE') {
    return analyserInvitation(flux);
  }
  // « demander un lien de mot de passe pour champ "Email" » et « choisir le mot de passe avec champ "Nouveau" ».
  if (estLeMot(flux.actuel(), 'demander') && estLeMot(flux.regarder(1), 'lien')) return analyserDemandeLien(flux);
  if (estLeMot(flux.actuel(), 'choisir') && estLeMot(flux.regarder(1), 'mot') && estLeMot(flux.regarder(2), 'passe')) return analyserChoixMotDePasse(flux);

  // « faire "rembourser" sur c » ; « faire » seul reste un nom possible.
  if (estLeMot(flux.actuel(), 'faire') && flux.regarder(1).type === 'CHAINE') {
    const debut = flux.avancer();
    const nom = flux.avancer().valeur;
    if (!estLeMot(flux.actuel(), 'sur')) throw new ErreurSyntaxique(`on écrit : faire "${nom}" sur c`, debut.ligne);
    flux.avancer();
    const objet = analyserOperande(flux);
    return { type: 'FaireAction', nom, objet, ...(estLeMot(flux.actuel(), 'avec') ? { avec: lireAvec(flux) } : {}), ligne: debut.ligne } satisfies FaireAction;
  }

  // « changer compte de c avec … » ; « changer compte par 2 » et « changer compte.nom par … » restent une variable de ce nom.
  if (flux.verifier('MOT_CLE', 'changer') && estLeMot(flux.regarder(1), 'compte') && !estLeMot(flux.regarder(2), 'par') && flux.regarder(2).valeur !== '.' && flux.regarder(2).type !== 'FIN_LIGNE') {
    return analyserChangementCompte(flux);
  }

  // « changer role de c en "vendeur" » ; « changer role par 2 » reste une variable de ce nom.
  if (flux.verifier('MOT_CLE', 'changer') && estLeMot(flux.regarder(1), 'role') && !estLeMot(flux.regarder(2), 'par') && flux.regarder(2).valeur !== '.' && flux.regarder(2).type !== 'FIN_LIGNE') {
    return analyserChangementRole(flux);
  }

  // « changer le mot de passe avec champ "Actuel" et champ "Nouveau" » : celui du compte connecté.
  if (flux.verifier('MOT_CLE', 'changer') && estLeMot(flux.regarder(1), 'mot') && estLeMot(flux.regarder(2), 'passe')) {
    return analyserChangementMotDePasse(flux);
  }

  // « telecharger commandes en csv » : un fichier fait dans l'appareil, à partir d'une liste.
  if (estLeMot(flux.actuel(), 'telecharger') && finitParEnCsv(flux)) {
    return analyserTelechargementCsv(flux);
  }

  // « payer total pour commande » ; « payer » seul reste un nom possible.
  if (estLeMot(flux.actuel(), 'payer') && estUnNom(flux.regarder(1)) && estLeMot(flux.regarder(2), 'pour')) {
    const debut = flux.avancer();
    const champ = flux.avancer().valeur;
    flux.avancer();
    return { type: 'Paiement', champ, objet: analyserOperande(flux), ligne: debut.ligne } satisfies Paiement;
  }

  // « demander a ia "…" dans reponse » (« a » est déjà sauté par le lexer).
  // « demander a ia "rapide" "…" dans reponse » : un texte suivi d'une autre valeur nomme l'IA.
  if (estLeMot(flux.actuel(), 'demander') && estLeMot(flux.regarder(1), 'ia')) return analyserDemandeIa(flux);
  if (estLeMot(flux.actuel(), 'demander') && estLeMot(flux.regarder(1), 'agent')) {
    throw new ErreurSyntaxique('« demander a agent » s’écrit dans une tâche planifiée du serveur (tous les jours a 7 h :), pas dans une page.', flux.actuel().ligne);
  }
  // « parler a agent "conseiller" champ "question" dans reponse » (« a » est sauté par le lexer).
  if (estLeMot(flux.actuel(), 'parler') && estLeMot(flux.regarder(1), 'agent')) return analyserParlerAgent(flux);
  // « classer avis.texte parmi ["content", "neutre", "mecontent"] dans humeur ».
  if (estClassementIa(flux)) return analyserClassementIa(flux);
  // « transcrire note dans texte_dit » et « lire a voix haute texte_dit ».
  if (estTranscription(flux)) return analyserTranscription(flux);
  if (estLectureVoix(flux)) return analyserLectureVoix(flux);

  // Les fonctions de l'appareil : ces mots restent des noms ailleurs.
  if (estLeMot(flux.actuel(), 'enregistrer') && (estLeMot(flux.regarder(1), 'audio') || estLeMot(flux.regarder(1), 'video')) && estLeMot(flux.regarder(2), 'dans')) {
    const debut = flux.avancer();
    const media = flux.avancer().valeur as 'audio' | 'video';
    flux.avancer();
    const variable = flux.attendreNom('la variable qui reçoit le fichier').nom;
    const sansFenetre = estLeMot(flux.actuel(), 'sans') && estLeMot(flux.regarder(1), 'fenetre');
    if (sansFenetre) {
      if (media === 'video') throw new ErreurSyntaxique('« sans fenetre » enregistre la voix seule : une vidéo montre ce que la caméra voit. Écrivez enregistrer video dans clip.', debut.ligne);
      flux.avancer(); flux.avancer();
    }
    return { type: 'EnregistrementMedia', media, ...(sansFenetre ? { sansFenetre } : {}), variable, ligne: debut.ligne };
  }
  if (estEnregistrerImage(flux)) return analyserEnregistrerImage(flux, analyserExpression);
  if (estEtalonnerCamera(flux)) return analyserEtalonnerCamera(flux, analyserFacteurSeul);
  if (estLeMot(flux.actuel(), 'scanner') && estLeMot(flux.regarder(1), 'document') && estLeMot(flux.regarder(2), 'dans')) {
    const debut = flux.avancer(); flux.avancer(); flux.avancer();
    return { type: 'ScanDocument', variable: flux.attendreNom('la variable qui reçoit le document').nom, ligne: debut.ligne };
  }
  // « recadrer photo » : la variable qui contient l'image, ici nommée « photo ».
  if (estLeMot(flux.actuel(), 'recadrer') && estMot(flux.regarder(1)) && flux.regarder(2).type === 'FIN_LIGNE') {
    const debut = flux.avancer();
    const image = flux.avancer();
    return { type: 'RecadragePhoto', variable: image.original ?? image.valeur, ligne: debut.ligne };
  }
  if (estLeMot(flux.actuel(), 'photo') && estLeMot(flux.regarder(1), 'dans')) {
    const debut = flux.avancer();
    flux.avancer();
    return { type: 'PrisePhoto', variable: flux.attendreNom('la variable qui reçoit la photo').nom, ligne: debut.ligne };
  }
  if (estLeMot(flux.actuel(), 'position') && estLeMot(flux.regarder(1), 'dans')) {
    const debut = flux.avancer();
    flux.avancer();
    return { type: 'Localisation', variable: flux.attendreNom('la variable qui reçoit la position').nom, ligne: debut.ligne };
  }
  // « en arriere plan : » : ce que l'application fait quand le système la réveille.
  if (estLeMot(flux.actuel(), 'en') && estLeMot(flux.regarder(1), 'arriere') && estLeMot(flux.regarder(2), 'plan')) {
    const debut = flux.avancer();
    flux.avancer();
    flux.avancer();
    flux.attendre('PONCTUATION', ':', 'deux-points à la fin de « en arriere plan »');
    return { type: 'Evenement', genre: 'arrierePlan', corps: analyserBloc(flux), ligne: debut.ligne };
  }
  if (estLeMot(flux.actuel(), 'scanner') && estLeMot(flux.regarder(1), 'code') && estLeMot(flux.regarder(2), 'dans')) {
    const debut = flux.avancer();
    flux.avancer();
    flux.avancer();
    return { type: 'ScanCode', variable: flux.attendreNom('la variable qui reçoit le code').nom, ligne: debut.ligne };
  }
  if (estLeMot(flux.actuel(), 'verifier') && estLeMot(flux.regarder(1), 'identite')) {
    const debut = flux.avancer();
    flux.avancer();
    flux.attendre('PONCTUATION', ':', 'deux-points à la fin de « verifier identite », puis ce qu’il faut faire si la personne est reconnue');
    const alors = analyserBloc(flux);
    let sinon: Instruction[] = [];
    flux.sauterFinsDeLigne();
    if (flux.accepter('MOT_CLE', 'sinon')) {
      flux.attendre('PONCTUATION', ':', 'deux-points après « sinon »');
      sinon = analyserBloc(flux);
    }
    return { type: 'VerificationIdentite', alors, sinon, ligne: debut.ligne };
  }
  // « imprimer la page » ; « imprimer facture » est dit, plutôt que pris pour un nom inconnu.
  if (estLeMot(flux.actuel(), 'imprimer') && (['FIN_LIGNE', 'CHAINE', 'LIAISON'].includes(flux.regarder(1).type) || estLeMot(flux.regarder(1), 'page') || estUnNom(flux.regarder(1)))) {
    const { ligne } = flux.avancer();
    // Avancer saute les mots de liaison : « la » est déjà passé.
    if (!estLeMot(flux.actuel(), 'page') || flux.regarder(1).type !== 'FIN_LIGNE') throw new ErreurSyntaxique('on imprime la page affichée, entière : imprimer la page. Ce qui ne doit pas être sur le papier se cache dans le style, avec « @media print ».', ligne);
    flux.avancer();
    return { type: 'Impression', ligne };
  }
  if (estLeMot(flux.actuel(), 'vibrer') && flux.regarder(1).type === 'FIN_LIGNE') return { type: 'Vibration', ligne: flux.avancer().ligne };
  // « commencer activite "livraison" », « terminer activite "livraison" » : l'activité en direct.
  if ((estLeMot(flux.actuel(), 'commencer') || estLeMot(flux.actuel(), 'terminer')) && estLeMot(flux.regarder(1), 'activite') && flux.regarder(2).type === 'CHAINE') {
    const debut = flux.avancer();
    flux.avancer();
    const nom = flux.avancer().valeur;
    return estLeMot(debut, 'commencer') ? { type: 'CommencerActivite', nom, ligne: debut.ligne } : { type: 'TerminerActivite', nom, ligne: debut.ligne };
  }
  // « dire "Votre solde est de {solde} €" » : la réponse d'une commande vocale.
  if (estLeMot(flux.actuel(), 'dire') && flux.regarder(1).type === 'CHAINE') {
    const debut = flux.avancer();
    return { type: 'Dire', texte: analyserOperande(flux), ligne: debut.ligne };
  }

  // « activer notifications » ; « activer » seul reste un nom possible.
  if (estLeMot(flux.actuel(), 'activer') && estLeMot(flux.regarder(1), 'notifications')) {
    const debut = flux.avancer();
    flux.avancer();
    return { type: 'ActivationNotifications', ligne: debut.ligne };
  }

  // « telecharger "organisations/{o}/export" de la source "atelier" dans le fichier "export.json" » : la réponse d'une route.
  if (estLeMot(flux.actuel(), 'telecharger') && flux.regarder(1).type === 'CHAINE') {
    const debut = flux.avancer();
    const { adresse, morceaux } = lireAdresse(flux, 'la route entre guillemets');
    const source = analyserSourceSeule(flux);
    if (source === undefined) {
      throw new ErreurSyntaxique(`« telecharger "${adresse}" » lit la route d'une source : on écrit telecharger "${adresse}" de la source "…" dans le fichier "export.json".`, debut.ligne);
    }
    if (!flux.verifier('MOT_CLE', 'dans') || !estLeMot(flux.regarder(1), 'fichier')) {
      throw new ErreurSyntaxique(`« telecharger » enregistre la réponse dans un fichier : on écrit telecharger "${adresse}" de la source "${source}" dans le fichier "export.json".`, debut.ligne);
    }
    flux.avancer();
    flux.avancer();
    return { type: 'TelechargementSource', adresse, ...(morceaux ? { morceaux } : {}), source, fichier: analyserExpression(flux), ligne: debut.ligne } satisfies TelechargementSource;
  }

  // « telecharger document "facture" de c » : le PDF écrit dans le serveur.
  if (estLeMot(flux.actuel(), 'telecharger') && estLeMot(flux.regarder(1), 'document') && flux.regarder(2).type === 'CHAINE') {
    const debut = flux.avancer();
    flux.avancer();
    const nom = flux.avancer().valeur;
    return { type: 'TelechargementDocument', nom, objet: analyserOperande(flux), ligne: debut.ligne } satisfies TelechargementDocument;
  }

  // « telecharger bon de commande de c » : le PDF d'une fiche du serveur.
  if (estLeMot(flux.actuel(), 'telecharger') && estLeMot(flux.regarder(1), 'bon') && estUnNom(flux.regarder(2))) {
    return analyserTelechargementBon(flux);
  }

  // « vider champ "Message" » : remet un champ à vide, après un envoi par exemple.
  if (estLeMot(flux.actuel(), 'vider') && estLeMot(flux.regarder(1), 'champ') && flux.regarder(2).type === 'CHAINE') {
    const debut = flux.avancer();
    return { type: 'Action', action: 'viderChamp', arguments: [analyserOperande(flux)], ligne: debut.ligne };
  }

  // « remplir champ "Adresse" avec habituelle » : écrit une valeur dans un champ (en face de « vider champ »).
  if (estLeMot(flux.actuel(), 'remplir') && estLeMot(flux.regarder(1), 'champ') && flux.regarder(2).type === 'CHAINE') {
    const debut = flux.avancer();
    const champ = analyserOperande(flux);
    if (!estLeMot(flux.actuel(), 'avec')) throw new ErreurSyntaxique('écrivez « avec » puis la valeur : remplir champ "Adresse" avec habituelle.', debut.ligne);
    flux.avancer();
    return { type: 'Action', action: 'remplirChamp', arguments: [champ, analyserExpression(flux)], ligne: debut.ligne };
  }

  // « changer theme par sombre » : le choix clair ou sombre du visiteur.
  if (estChangerTheme(flux)) {
    return analyserChangerTheme(flux);
  }

  // « supprimer p de "produits" », « modifier p dans "produits" avec … » :
  // sur le serveur. « supprimer » et « modifier » seuls restent des noms possibles.
  if ((estLeMot(flux.actuel(), 'supprimer') || estLeMot(flux.actuel(), 'modifier')) && estUnNom(flux.regarder(1))) {
    return analyserOperationServeur(flux);
  }

  // « formulaire "message" : » ; « formulaire » seul reste un nom possible.
  if (flux.verifier('MOT_CLE', 'formulaire') && flux.regarder(1).type === 'CHAINE') {
    return analyserFormulaire(flux);
  }

  // « section "Nos plats" : », « ligne : », « grille avec style "plats" : » :
  // ces mots ne sont des blocs qu'en tête de ligne, suivis de « : », de
  // « avec » ou (pour une section) de son titre ; ailleurs, ce sont des noms.
  if (estBlocMiseEnPage(flux)) {
    return analyserBlocMiseEnPage(flux);
  }

  // « sur application : », « sur site : » : un bloc réservé à une plateforme.
  if (estSurPlateforme(flux)) return analyserSurPlateforme(flux, { corps: analyserBloc });

  // « sur telephone : » : un bloc affiché selon l'appareil.
  if (estSurAppareil(flux)) {
    return analyserSurAppareil(flux, { corps: analyserBloc });
  }

  // « case a cocher "…" », « choix "…" parmi … », « liste deroulante "…"
  // parmi … » : des champs d'une sorte. Ces mots ne sont reconnus que
  // suivis d'un libellé entre guillemets ; ailleurs, ce sont des noms.
  const ligne = flux.actuel().ligne;
  const sorte = lireTournure(flux, ELEMENTS_CHAMP);
  if (sorte) return analyserElement(flux, { element: 'champ', ligne, sorte });

  // « signature dans trace » : la personne signe à l'écran, la variable reçoit l'image.
  if (estLeMot(flux.actuel(), 'signature') && estLeMot(flux.regarder(1), 'dans')) {
    const debut = flux.avancer();
    flux.avancer();
    const variable = flux.attendreNom('la variable qui reçoit la signature');
    return { type: 'Element', element: 'signature', contenu: { type: 'Reference', nom: variable.nom, ligne: debut.ligne }, styles: [], classes: [], ligne: debut.ligne };
  }

  // « fichier "Choisir une photo" dans photo accepte images » : le choix d'un fichier.
  if (estChoixFichier(flux)) return analyserChoixFichier(flux, analyserExpression);

  // « carte "Nos agences" avec zoom 12 : » et « marqueur "Gombe" avec latitude … et longitude … » (src/parser/carte.ts).
  if (estCarte(flux)) return analyserCarte(flux, { expression: analyserExpression, corps: analyserBloc });
  if (estMarqueur(flux)) return analyserMarqueur(flux, analyserExpression);

  // Les éléments d'écran : « icone "panier" », « badge nombre de panier », « code qr "…" »…
  // « graphique en courbe ventes avec … ».
  if (estGraphique(flux)) return analyserGraphique(flux, { expression: analyserExpression });
  // « tableau bilan par 50 » : les lignes d'un tableau de données (src/parser/tableaux.ts).
  if (estTableauDonnees(flux)) return analyserTableauDonnees(flux);
  if (estSerieSeule(flux)) refuserSerieSeule(flux);

  const ligneEcran = flux.actuel().ligne;
  // « selecteur de langue » : le choix de la langue, en tête de ligne seulement.
  if (estSelecteurLangue(flux)) {
    flux.avancer();
    flux.avancer();
    return analyserElement(flux, { element: 'selecteurLangue', ligne: ligneEcran });
  }
  // « onde du micro » en tête de ligne, seule ou suivie de « avec » : la voix, dessinée pendant qu'on parle.
  if (estLeMot(flux.actuel(), 'onde') && estLeMot(flux.regarder(1), 'micro') && (['FIN_LIGNE', 'FIN_FICHIER', 'DEDENT'].includes(flux.regarder(2).type) || estLeMot(flux.regarder(2), 'avec'))) {
    flux.avancer();
    flux.avancer();
    return analyserElement(flux, { element: 'ondeMicro', ligne: ligneEcran });
  }
  // « verification humaine » en tête de ligne, seule ou suivie de « avec » : le contrôle anti-robots d'un formulaire.
  if (estLeMot(flux.actuel(), 'verification') && estLeMot(flux.regarder(1), 'humaine') && (['FIN_LIGNE', 'FIN_FICHIER', 'DEDENT'].includes(flux.regarder(2).type) || estLeMot(flux.regarder(2), 'avec'))) {
    flux.avancer();
    flux.avancer();
    return analyserElement(flux, { element: 'verificationHumaine', ligne: ligneEcran });
  }
  const elementEcran = lireElementEcran(flux);
  if (elementEcran) return analyserElement(flux, { element: elementEcran, ligne: ligneEcran });

  // Dans un programme : « lire le fichier chemin dans contenu », « ecrire texte dans le fichier chemin »,
  // « quitter avec le code 1 » (« le » est un petit mot, sauté).
  const archive = analyserArchive(flux, analyserExpression);
  if (archive) return archive;
  const lectureOctets = estLeMot(flux.regarder(1), 'octets') && estLeMot(flux.regarder(2), 'fichier') && flux.liaisonA(2)?.valeur === 'du';
  const positionChemin = lectureOctets ? 3 : 2;
  if (estLeMot(flux.actuel(), 'lire') && estLeMot(flux.regarder(positionChemin - 1), 'fichier') && commenceUneValeurOuParenthese(flux.regarder(positionChemin))) {
    const debut = flux.avancer();
    if (lectureOctets) flux.avancer();
    flux.avancer();
    const chemin = analyserExpression(flux);
    flux.attendre('MOT_CLE', 'dans', '« dans » suivi de la variable qui reçoit le contenu (lire le fichier "notes.txt" dans contenu)');
    const { nom } = flux.attendreNom('la variable qui reçoit le contenu du fichier');
    return { type: 'OperationFichier', operation: lectureOctets ? 'lireOctets' : 'lire', chemin, variable: nom, ligne: debut.ligne };
  }
  if (estLeMot(flux.actuel(), 'ecrire') && commenceUneValeurOuParenthese(flux.regarder(1))) {
    const debut = flux.avancer();
    const valeur = analyserExpression(flux);
    flux.attendre('MOT_CLE', 'dans', '« dans le fichier » suivi du chemin (ecrire contenu dans le fichier "copie.txt")');
    if (!estLeMot(flux.actuel(), 'fichier')) throw new ErreurSyntaxique('on écrit : ecrire contenu dans le fichier "copie.txt"', debut.ligne);
    flux.avancer();
    return { type: 'OperationFichier', operation: 'ecrire', chemin: analyserExpression(flux), valeur, ligne: debut.ligne };
  }
  // Les tâches et les canaux : « lancer tache f(x) dans t avec relance 3 fois ».
  if (estLeMot(flux.actuel(), 'lancer') && estLeMot(flux.regarder(1), 'tache')) {
    const debut = flux.avancer();
    flux.avancer();
    // L'appel : un nom, puis ses valeurs entre parenthèses (« avec relance » qui suit n'est pas une fiche).
    const exemple = '« lancer tache » est suivi de l\'appel d\'une fonction : lancer tache compter(10) dans t.';
    const nomFonction = flux.actuel();
    if ((nomFonction.type !== 'IDENTIFIANT' && nomFonction.type !== 'MOT_CLE') || !(flux.regarder(1).type === 'PONCTUATION' && flux.regarder(1).valeur === '(')) throw new ErreurSyntaxique(exemple, debut.ligne);
    flux.avancer();
    flux.avancer();
    const valeurs: Expression[] = [];
    while (!flux.accepter('PONCTUATION', ')')) {
      if (valeurs.length && !flux.accepter('PONCTUATION', ',')) throw new ErreurSyntaxique(exemple, debut.ligne);
      valeurs.push(analyserExpression(flux));
    }
    const appel: Extract<Expression, { type: 'Appel' }> = { type: 'Appel', nom: nomFonction.valeur, arguments: valeurs, ligne: nomFonction.ligne };
    let variable: string | undefined;
    let relances = 0;
    // « dans t » et « avec relance 3 fois », dans un ordre ou dans l'autre.
    for (let tour = 0; tour < 2; tour++) {
      if (variable === undefined && flux.accepter('MOT_CLE', 'dans')) variable = flux.attendreNom('le nom de la tâche (lancer tache compter(10) dans t)').nom;
      else if (!relances && estLeMot(flux.actuel(), 'avec') && estLeMot(flux.regarder(1), 'relance')) {
        flux.avancer();
        flux.avancer();
        const nombre = flux.actuel();
        if (nombre.type !== 'NOMBRE' || !estLeMot(flux.regarder(1), 'fois') || !Number.isInteger(Number(nombre.valeur)) || Number(nombre.valeur) < 1) {
          throw new ErreurSyntaxique('on écrit : avec relance 3 fois (un nombre entier, au moins 1).', debut.ligne);
        }
        relances = Number(flux.avancer().valeur);
        flux.avancer();
      }
    }
    return { type: 'LancementTache', appel, ...(variable ? { variable } : {}), relances, ligne: debut.ligne };
  }
  // « attendre t », « arreter t » : t est une tâche lancée (« attendre 2 secondes » est une durée, « arreter » seul sort d'une boucle).
  if ((estLeMot(flux.actuel(), 'attendre') || estLeMot(flux.actuel(), 'arreter')) && !estUneDuree(flux, 1) && (flux.regarder(1).type === 'IDENTIFIANT' || (flux.regarder(1).type === 'MOT_CLE' && !flux.regarder(1).reserve)) && finDeLigne(flux.regarder(2))) {
    const debut = flux.avancer();
    const tache = analyserFacteurSeul(flux);
    return { type: 'FinDeTache', operation: estLeMot(debut, 'attendre') ? 'attendre' : 'arreter', tache, ligne: debut.ligne };
  }
  // « recevoir v depuis m », « fermer m ».
  if (estLeMot(flux.actuel(), 'recevoir') && estLeMot(flux.regarder(2), 'depuis')) {
    const debut = flux.avancer();
    const { nom } = flux.attendreNom('le nom de la variable qui reçoit (recevoir v depuis m)');
    flux.avancer();
    return { type: 'OperationCanal', operation: 'recevoir', variable: nom, canal: analyserFacteurSeul(flux), ligne: debut.ligne };
  }
  if (estLeMot(flux.actuel(), 'fermer') && (flux.regarder(1).type === 'IDENTIFIANT' || (flux.regarder(1).type === 'MOT_CLE' && !flux.regarder(1).reserve)) && finDeLigne(flux.regarder(2))) {
    const debut = flux.avancer();
    return { type: 'OperationCanal', operation: 'fermer', canal: analyserFacteurSeul(flux), ligne: debut.ligne };
  }
  // « attendre 2 secondes » : la suite attend.
  if (estLeMot(flux.actuel(), 'attendre') && estUneDuree(flux, 1)) {
    const debut = flux.avancer();
    const lue = analyserFacteurSeul(flux);
    // « attendre 2 secondes » : le nombre et son unité sont lus ensemble, comme une mesure.
    const mesure = dureeDeMesure(lue);
    if (mesure) return { type: 'Attente', duree: mesure.valeur, unite: MILLISECONDES[mesure.unite], ligne: debut.ligne };
    const unite = uniteDe(flux.avancer())!;
    return { type: 'Attente', duree: lue, unite: MILLISECONDES[unite], ligne: debut.ligne };
  }
  // « en meme temps : » puis les lignes lancées ensemble.
  if (estLeMot(flux.actuel(), 'en') && estLeMot(flux.regarder(1), 'meme') && estLeMot(flux.regarder(2), 'temps') && flux.regarder(3).type === 'PONCTUATION' && flux.regarder(3).valeur === ':') {
    const debut = flux.avancer();
    flux.avancer();
    flux.avancer();
    flux.avancer();
    return { type: 'EnMemeTemps', corps: analyserBloc(flux), ligne: debut.ligne };
  }
  // « exige que montant est superieur a 0 » : un contrat ; s'il n'est pas tenu, c'est un « refuser » avec la condition.
  if (estLeMot(flux.actuel(), 'exige') && estLeMot(flux.regarder(1), 'que')) {
    const debut = flux.avancer();
    flux.avancer();
    const marque = flux.marque();
    const test = analyserTestCombine(flux);
    const ecrit = flux.texteEcritDepuis(marque);
    const message: Expression = { type: 'Chaine', parties: [{ type: 'texte', valeur: `ce qui est exigé n'est pas tenu : ${ecrit}.` }], ligne: debut.ligne };
    return { type: 'Condition', test: nierTest(test), alors: [{ type: 'Refus', message, ligne: debut.ligne }], sinon: [], ligne: debut.ligne };
  }
  // « refuser "Solde insuffisant" » : une erreur que « essayer … si erreur » rattrape (« refuser appel » est au temps réel).
  if (estLeMot(flux.actuel(), 'refuser') && !estLeMot(flux.regarder(1), 'appel') && commenceUneValeurOuParenthese(flux.regarder(1))) {
    const debut = flux.avancer();
    return { type: 'Refus', message: analyserExpression(flux), ligne: debut.ligne };
  }
  if (estLeMot(flux.actuel(), 'quitter') && flux.regarder(1).type === 'MOT_CLE' && flux.regarder(1).valeur === 'avec') {
    const debut = flux.avancer();
    flux.avancer();
    if (!estLeMot(flux.actuel(), 'code')) throw new ErreurSyntaxique('on écrit : quitter avec le code 1 (0 quand tout s\'est bien passé)', debut.ligne);
    flux.avancer();
    return { type: 'Quitter', code: analyserExpression(flux), ligne: debut.ligne };
  }

  // Avant les éléments : « changer texte ... » commence par un mot-clé
  // qui est aussi un nom d'élément.
  if (estAction(flux)) {
    return analyserAction(flux);
  }

  if (estLeMot(flux.actuel(), 'soustitre') && commenceUneValeur(flux.regarder(1))) {
    const ligneSousTitre = flux.avancer().ligne;
    return analyserElement(flux, { element: 'soustitre', ligne: ligneSousTitre });
  }

  if (estElement(flux)) {
    return analyserElement(flux);
  }

  // « parametre nom » ou « parametre total (nombre) », au début d'un composant écrit en Humalis.
  if (estLeMot(flux.actuel(), 'parametre') && estUnNom(flux.regarder(1))) {
    const debut = flux.avancer();
    const parametre = flux.attendreNom('le nom du paramètre');
    let typeAnnote: TypeAnnote | undefined;
    if (flux.accepter('PONCTUATION', '(')) {
      typeAnnote = analyserTypeAnnote(flux, `le type de « ${parametre.nom} » (texte, nombre, booleen, date, liste de nombres, dictionnaire, fonction, ou un type déclaré)`);
      flux.attendre('PONCTUATION', ')', `une parenthèse fermante ) après le type de « ${parametre.nom} »`);
    }
    return { type: 'Parametre', nom: parametre.nom, ...(typeAnnote ? { typeAnnote } : {}), ligne: debut.ligne };
  }

  // « Carte avec titre "…" » : un nom avec une majuscule est un composant.
  if (flux.actuel().type === 'IDENTIFIANT' && /^\p{Lu}/u.test(flux.actuel().valeur)) {
    return analyserUsageComposant(flux);
  }

  const token = flux.actuel();
  if (token.type === 'IDENTIFIANT' && entreePrevue(token.valeur)) {
    throw new ErreurSyntaxique(messageMotPrevu(token), token.ligne);
  }
  // « afficher tangente de 1 » : la ligne précédente s'est arrêtée sur un mot inconnu, et « 1 » reste seul. On nomme
  // le mot inconnu plutôt que ce qui le suit.
  const avant = flux.marque().position > 0 ? flux.regarder(-1) : undefined;
  if (avant && avant.ligne === token.ligne && !['FIN_LIGNE', 'INDENT', 'DEDENT'].includes(avant.type)) {
    const lu = (t: Token) => (t.type === 'CHAINE' ? `"${t.valeur}"` : t.original ?? t.valeur);
    const liaison = flux.liaisonAvant();
    const mesure = uniteSansNombre(flux);
    if (mesure) throw new ErreurSyntaxique(`« ${mesure.ecrite} » ne se lit pas : une unité s'écrit après un nombre, comme « 3 ${mesure.pluriel} ». Après une autre valeur, on multiplie : ${mesure.juste}.`, token.ligne);
    throw new ErreurSyntaxique(
      avant.type === 'IDENTIFIANT'
        ? `« ${lu(avant)}${liaison ? ` ${liaison.original ?? liaison.valeur}` : ''} … » ne se lit pas : « ${avant.valeur} » n'est pas une opération de Humalis (une opération s'écrit comme « racine de 9 »).${avant.valeur.length > 2 ? proposerNom(avant.valeur, formesConnues()) : ''}`
        : `« ${lu(token)} » est de trop sur cette ligne, après « ${lu(avant)} ».`,
      token.ligne,
    );
  }
  throw new ErreurSyntaxique(
    `instruction inconnue : « ${token.valeur || token.type} »${token.type === 'IDENTIFIANT' && token.valeur.length > 2 ? proposerNom(token.valeur, formesConnues()) : ''}`,
    token.ligne,
  );
}

/** « sinus de (x radians) », « changer d par x metres » : une unité écrite après une valeur, près de l'endroit où la lecture s'est arrêtée. */
function uniteSansNombre(flux: FluxTokens): { ecrite: string; pluriel: string; juste: string } | undefined {
  const depart = flux.marque().position;
  const { ligne } = flux.actuel();
  const lire = (decalage: number) => (depart + decalage >= 0 ? flux.regarder(decalage) : undefined);
  const uniteA = (decalage: number) => {
    const t = lire(decalage);
    return t && t.ligne === ligne && (t.type === 'IDENTIFIANT' || t.type === 'MOT_CLE') ? uniteDeMesure(t.original ?? t.valeur) : undefined;
  };
  for (let i = -1; lire(i)?.ligne === ligne && !['FIN_LIGNE', 'INDENT', 'DEDENT', 'FIN'].includes(lire(i)!.type); i++) {
    const valeur = lire(i)!;
    const unite = uniteA(i + 1);
    const fermante = valeur.type === 'PONCTUATION' && valeur.valeur === ')';
    if (!unite || uniteA(i) || !(fermante || valeur.type === 'IDENTIFIANT')) continue;
    const mot = (decalage: number) => lire(decalage)!.original ?? lire(decalage)!.valeur;
    let ecrite = mot(i + 1);
    let juste = `1 ${unite.mot}`;
    for (let j = i + 2; lire(j)?.valeur === 'par' && uniteA(j + 1); j += 2) {
      ecrite += ` par ${mot(j + 1)}`;
      juste += ` par ${uniteA(j + 1)!.mot}`;
    }
    const nom = fermante ? '(…)' : mot(i);
    return { ecrite: `${nom} ${ecrite}`, pluriel: unite.pluriel, juste: `${nom} * ${juste}` };
  }
  return undefined;
}

function analyserUsageComposant(flux: FluxTokens): UsageComposant {
  const debut = flux.avancer();
  const proprietes: UsageComposant['proprietes'] = [];
  if (flux.accepter('MOT_CLE', 'avec')) {
    do {
      const propriete = flux.attendreNom('le nom d\'une propriété du composant');
      proprietes.push({ nom: propriete.nom, valeur: analyserExpression(flux), ligne: propriete.ligne });
    } while (flux.accepter('MOT_CLE', 'et'));
  }
  return { type: 'Composant', nom: debut.valeur, proprietes, ligne: debut.ligne };
}

/**
 * Les constantes du haut du fichier qu'un corps lit (directement ou par une autre constante), dans leur ordre
 * d'écriture. Une valeur reçue du même nom cache la constante.
 */
function constantesLues(constantes: DeclarationVariable[], corps: Instruction[], caches: string[]): DeclarationVariable[] {
  // Le texte écrit entre guillemets ne nomme rien (« Alerte : surchauffe ») : seules ses accolades lisent une valeur.
  const sansTexteEcrit = (_cle: string, v: unknown) => (v && typeof v === 'object' && ['texte', 'accent', 'code'].includes((v as { type?: string }).type ?? '') && typeof (v as { valeur?: unknown }).valeur === 'string' ? undefined : v);
  const lit = (valeur: unknown, nom: string) => new RegExp(`(?<![\\p{L}\\p{N}_])${nom.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')}(?![\\p{L}\\p{N}_])`, 'u').test(JSON.stringify(valeur, sansTexteEcrit));
  const voulues = new Set(constantes.filter((c) => !caches.includes(c.nom) && lit(corps, c.nom)).map((c) => c.nom));
  for (let i = constantes.length - 1; i >= 0; i--) {
    if (!voulues.has(constantes[i].nom)) continue;
    for (const autre of constantes.slice(0, i)) if (!caches.includes(autre.nom) && lit(constantes[i].valeur, autre.nom)) voulues.add(autre.nom);
  }
  return constantes.filter((c) => voulues.has(c.nom)).map((c) => ({ ...c }));
}

/** « constante nom = … » : le mot, un nom, puis « = ». */
function estConstante(flux: FluxTokens): boolean {
  return estLeMot(flux.actuel(), 'constante') && estUnNom(flux.regarder(1)) && flux.regarder(2).type === 'PONCTUATION' && flux.regarder(2).valeur === '=';
}

/**
 * Une valeur, ou une condition qui vaut vrai ou faux : « non ouvert »,
 * « role est dans ["gerant", "direction"] ». On lit la valeur ; si une
 * comparaison suit, on relit le tout comme une condition.
 */
export function analyserValeurOuTest(flux: FluxTokens, lire: (f: FluxTokens) => Expression = analyserExpression): Expression {
  const ligne = flux.actuel().ligne;
  if (estLeMot(flux.actuel(), 'non') || conditionEntreParentheses(flux)) return { type: 'TestValeur', test: analyserTestCombine(flux), ligne };
  const m = flux.marque();
  const lue = lire(flux);
  // « calcul etat = "Lecture" si lecture sinon "Pause" » : en bout de ligne, la valeur au choix s'écrit sans parenthèses.
  const valeur = choixSurLaLigne(flux) ? lireValeurAuChoix(flux, lue) : lue;
  const suite = flux.actuel();
  // « calcul pret = actif et paye », « valide(n) et n est inferieur a 10 », « vrai ou x » : des valeurs vrai ou faux
  // (un nom, un champ, un appel, vrai ou faux) jointes par « et » ou « ou ».
  const VRAI_OU_FAUX = ['Reference', 'AccesChamp', 'Appel', 'AppelMethode', 'Booleen'];
  const jointe = VRAI_OU_FAUX.includes(valeur.type) && suite.type === 'MOT_CLE' && (suite.valeur === 'et' || suite.valeur === 'ou');
  if (jointe || (suite.type === 'MOT_CLE' && suite.valeur === 'est') || estLeMot(suite, 'contient') || estLeMot(suite, 'commence') || estLeMot(suite, 'finit') || estLeMot(suite, 'correspond') || neVerbe(flux, 0)) {
    flux.revenir(m);
    return { type: 'TestValeur', test: analyserTestCombine(flux), ligne };
  }
  return valeur;
}

/** Un « si » qui suit la valeur sur la même ligne (après un bloc, la ligne suivante qui commence par « si » est une condition). */
const choixSurLaLigne = (flux: FluxTokens): boolean => flux.verifier('MOT_CLE', 'si') && !['FIN_LIGNE', 'DEDENT', 'INDENT'].includes(flux.regarder(-1).type);

/**
 * « … si <condition> sinon … » : la valeur au choix, déjà lue jusqu'à « si ». L'autre valeur peut choisir à son tour
 * (« "bien" si n est superieur a 14 sinon "assez bien" si n est superieur a 10 sinon "passable" »).
 */
export function lireValeurAuChoix(flux: FluxTokens, alors: Expression): Expression {
  const debut = flux.attendre('MOT_CLE', 'si', '« si » et la condition du choix');
  const test = analyserTestCombine(flux, () => !estLeMot(flux.actuel(), 'sinon'));
  if (!estLeMot(flux.actuel(), 'sinon')) throw new ErreurSyntaxique('une valeur au choix dit aussi l’autre valeur : calcul etat = "Lecture" si lecture sinon "Pause"', debut.ligne);
  flux.avancer();
  const autre = analyserExpression(flux);
  const sinon = choixSurLaLigne(flux) ? lireValeurAuChoix(flux, autre) : autre;
  return { type: 'ValeurAuChoix', alors, test, sinon, ligne: debut.ligne };
}

/** Lit au moins deux valeurs après la parenthèse ouvrante d'un tuple. */
function lireVirgules<T>(flux: FluxTokens, lire: () => T, premier: T = lire()): T[] {
  const elements = [premier];
  flux.attendre('PONCTUATION', ',', 'une virgule après le premier élément du tuple');
  do elements.push(lire());
  while (flux.accepter('PONCTUATION', ','));
  flux.attendre('PONCTUATION', ')', 'une parenthèse fermante ) après les éléments du tuple');
  return elements;
}

export function estDecomposition(flux: FluxTokens): boolean {
  const suivant = flux.regarder(1);
  return flux.verifier('MOT_CLE', 'variable') && suivant.type === 'PONCTUATION' && suivant.valeur === '(';
}

export function analyserDecomposition(flux: FluxTokens): DeclarationVariable[] {
  const { ligne, colonne } = flux.avancer();
  flux.avancer(); // (
  const noms = lireVirgules(flux, () => flux.attendreNom('le nom de la variable'));
  flux.attendre('PONCTUATION', '=', 'le signe = après les noms des variables');
  const nom = flux.nomCache(`humalis_tuple_${ligne}_${colonne}`);
  const valeur = analyserValeurOuTest(flux);
  return [
    { type: 'Variable', nom, valeur, tailleTuple: noms.length, ligne },
    ...noms.map((variable, i): DeclarationVariable => ({
      type: 'Variable', nom: variable.nom, ligne,
      valeur: { type: 'ElementDe', position: { type: 'Nombre', valeur: i + 1, ligne }, liste: { type: 'Reference', nom, ligne }, ligne },
    })),
  ];
}

export function analyserVariable(flux: FluxTokens): DeclarationVariable {
  const debut = flux.avancer();
  const { nom } = flux.attendreNom('le nom de la variable');
  // « variable choses (liste de affichables) = […] » : le type écrit, comme celui d'un paramètre.
  let typeAnnote: TypeAnnote | undefined;
  if (flux.accepter('PONCTUATION', '(')) {
    typeAnnote = analyserTypeAnnote(flux, `le type de « ${nom} » (texte, nombre, liste de nombres, un type déclaré ou un rôle)`);
    flux.attendre('PONCTUATION', ')', `une parenthèse fermante ) après le type de « ${nom} »`);
  }
  flux.attendre('PONCTUATION', '=', 'le signe = après le nom de la variable');
  const valeur = analyserValeurOuTest(flux);
  // « variable compteur = 0 gardee pendant le sommeil » (embarque.ts) : une variable de la carte qui survit au sommeil.
  if (gardeePendantLeSommeil(flux)) return { type: 'Variable', nom, valeur, options: { gardee: true }, ligne: debut.ligne };

  if (!flux.accepter('MOT_CLE', 'avec')) {
    return { type: 'Variable', nom, valeur, ...(typeAnnote ? { typeAnnote } : {}), ligne: debut.ligne };
  }

  // « avec partagee et memorisee en secret » : les accents sont permis.
  const options: OptionsVariable = {};
  do {
    const option = flux.attendreNom('une option de variable (partagee, memorisee)');
    const mot = normaliser(option.nom);
    if (mot === 'partagee') {
      options.partagee = true;
    } else if (mot === 'hors' && estLeMot(flux.actuel(), 'ligne')) {
      flux.avancer();
      options.horsLigne = true;
    } else if (mot === 'memorisee') {
      options.memorisee = true;
      const suite = flux.actuel();
      if (suite.type === 'IDENTIFIANT' && normaliser(suite.valeur) === 'en') {
        flux.avancer();
        const secret = flux.attendreNom('« secret » après « memorisee en »');
        if (normaliser(secret.nom) !== 'secret') {
          throw new ErreurSyntaxique('« secret » est attendu après « memorisee en »', secret.ligne);
        }
        options.secret = true;
      }
    } else {
      throw new ErreurSyntaxique(
        `« ${option.nom} » n'est pas une option de variable. Options possibles : partagee, memorisee.`,
        option.ligne,
      );
    }
  } while (flux.accepter('MOT_CLE', 'et'));

  return { type: 'Variable', nom, valeur, options, ...(typeAnnote ? { typeAnnote } : {}), ligne: debut.ligne };
}

const ELEMENTS: NomElement[] = ['titre', 'texte', 'image', 'bouton', 'lien', 'champ'];

function estElement(flux: FluxTokens): boolean {
  const token = flux.actuel();
  return token.type === 'MOT_CLE' && ELEMENTS.includes(token.valeur as NomElement);
}

/** Le mot d'un token, sans accent, trait d'union ni tiret bas (« mot_de_passe » → « motdepasse »). */
const formeDe = (token: Token): string =>
  token.type === 'MOT_CLE' || token.type === 'IDENTIFIANT' ? motDe(token).replace(/[-_]/g, '') : '';

/** La sorte écrite juste après « champ », avant le libellé (« champ telephone "…" »). */
const SORTES_CHAMP: [string[], SorteChamp][] = [
  [['mot', 'passe'], 'motDePasse'],
  [['motdepasse'], 'motDePasse'],
  [['texte', 'long'], 'texteLong'],
  [['textelong'], 'texteLong'],
  [['code'], 'code'],
  [['adresse', 'web'], 'adresseWeb'],
  [['adresseweb'], 'adresseWeb'],
  [['email'], 'email'],
  [['telephone'], 'telephone'],
  [['nombre'], 'nombre'],
  [['date'], 'date'],
  [['heure'], 'heure'],
  [['texte'], 'texte'],
];

/** Les champs qui ont leur propre mot en tête de ligne (le « a » de « case a cocher » est un petit mot, sauté). */
const ELEMENTS_CHAMP: [string[], SorteChamp][] = [
  [['case', 'cocher'], 'case'],
  [['caseacocher'], 'case'],
  [['choix'], 'choix'],
  [['liste', 'deroulante'], 'liste'],
  [['liste', 'deroulant'], 'liste'],
  [['listederoulante'], 'liste'],
];

/**
 * Une tournure de la liste, suivie d'un libellé entre guillemets : elle est
 * consommée et sa sorte renvoyée. Sans libellé juste après, rien ne bouge :
 * « champ email » reste le champ dont le libellé est la variable email.
 */
function lireTournure(flux: FluxTokens, tournures: [string[], SorteChamp][]): SorteChamp | undefined {
  for (const [mots, sorte] of tournures) {
    if (mots.every((mot, i) => formeDe(flux.regarder(i)) === mot) && flux.regarder(mots.length).type === 'CHAINE') {
      for (let i = 0; i < mots.length; i++) flux.avancer();
      return sorte;
    }
  }
  return undefined;
}

function analyserFormulaire(flux: FluxTokens): Formulaire {
  const debut = flux.avancer();
  const nom = flux.attendre('CHAINE', undefined, 'le nom du formulaire entre guillemets').valeur;
  const classes: string[] = [];
  if (flux.accepter('MOT_CLE', 'avec')) {
    do {
      if (estStylePlateforme(flux)) {
        classes.push(...lireStylePlateforme(flux));
        continue;
      }
      flux.attendre('MOT_CLE', 'style', '« style » après « avec » : un formulaire n\'a pas d\'autre option');
      classes.push(...flux.attendre('CHAINE', undefined, 'le nom de la classe CSS entre guillemets').valeur.split(/\s+/).filter(Boolean));
    } while (flux.accepter('MOT_CLE', 'et'));
  }
  const reglages = lireEnReglages(flux);
  flux.attendre('PONCTUATION', ':', 'deux-points après le nom du formulaire');
  return { type: 'Formulaire', nom, ...(reglages ? { reglages } : {}), ...(classes.length > 0 ? { classes } : {}), corps: analyserBloc(flux), ligne: debut.ligne };
}

/** Un nombre écrit seul (« 10 », « -5 »), que rien ne prolonge en calcul (« 10 * 2 »). */
function estUnNombreSeul(flux: FluxTokens, decalage: number): boolean {
  const debut = flux.regarder(decalage).type === 'PONCTUATION' && flux.regarder(decalage).valeur === '-' ? decalage + 1 : decalage;
  if (flux.regarder(debut).type !== 'NOMBRE') return false;
  const suite = flux.regarder(debut + 1);
  return !(suite.type === 'PONCTUATION' && ['+', '-', '*', '/', '%'].includes(suite.valeur));
}

/** « minimum 1 », « maximum -5 » : un nombre entier, peut-être négatif. */
const GENRES_BLOC: GenreBloc[] = ['section', 'bloc', 'ligne', 'colonne', 'grille', 'onglets', 'onglet', 'deroulant', 'accordeon', 'carrousel', 'menu'];

/** « colonne "fil" avec … » : le nom se met juste après, comme « avec nom "fil" ». */
const GENRES_NOMMES: GenreBloc[] = ['bloc', 'ligne', 'colonne'];

function estBlocMiseEnPage(flux: FluxTokens): boolean {
  if (estFilAriane(flux)) return true;
  const genre = GENRES_BLOC.find((g) => estLeMot(flux.actuel(), g));
  if (!genre) return false;
  const suivant = flux.regarder(1);
  return (
    (suivant.type === 'PONCTUATION' && suivant.valeur === ':') ||
    (suivant.type === 'MOT_CLE' && suivant.valeur === 'avec') ||
    (genre === 'menu' && (estLeMot(suivant, 'repliable') || estLeMot(suivant, 'vertical'))) ||
    ((genre === 'section' || GENRES_AVEC_TITRE.includes(genre)) && suivant.type === 'CHAINE') ||
    // « colonne "fil" avec defilement interne depuis le bas : » : le nom du bloc.
    (GENRES_NOMMES.includes(genre) && suivant.type === 'CHAINE' && (estLeMot(flux.regarder(2), 'avec') || flux.regarder(2).valeur === ':'))
  );
}

function analyserBlocMiseEnPage(flux: FluxTokens): Bloc {
  const filAriane = estFilAriane(flux);
  const debut = flux.avancer();
  if (filAriane) flux.avancer();
  const genre: GenreBloc = filAriane ? 'filAriane' : GENRES_BLOC.find((g) => estLeMot(debut, g))!;
  // « menu repliable : » : sur un petit écran, un bouton « Menu » ouvre et ferme les liens.
  // « menu vertical : » : les liens en colonne. Les deux se combinent, dans n'importe quel ordre.
  let repliable = false;
  let vertical = false;
  while (genre === 'menu' && (estLeMot(flux.actuel(), 'repliable') || estLeMot(flux.actuel(), 'vertical'))) {
    if (estLeMot(flux.avancer(), 'repliable')) repliable = true;
    else vertical = true;
  }
  // Le titre d'une section devient son premier élément : un « titre » comme les autres.
  const titre: Instruction[] = [];
  let titreBloc: Expression | undefined;
  if (genre === 'section' && flux.verifier('CHAINE')) {
    titre.push({ type: 'Element', element: 'titre', contenu: analyserValeur(flux), styles: [], classes: [], deSection: true, ligne: debut.ligne });
  } else if (GENRES_AVEC_TITRE.includes(genre) && flux.verifier('CHAINE')) {
    titreBloc = analyserValeur(flux);
  }
  const styles: Style[] = [];
  const classes: string[] = [];
  const stylesSi: { classes: string[]; si: Test }[] = [];
  let ancre: string | undefined;
  let nom: string | undefined;
  let largeurReglable: string | undefined;
  let aide: Expression | undefined;
  let nomLu: Expression | undefined;
  let cliquable = false;
  if (GENRES_NOMMES.includes(genre) && flux.verifier('CHAINE')) nom = flux.avancer().valeur;
  if (flux.accepter('MOT_CLE', 'avec')) {
    do {
      if (estStylePlateforme(flux)) {
        classes.push(...lireStylePlateforme(flux));
      } else if (flux.verifier('MOT_CLE', 'style')) {
        flux.avancer();
        const valeur = flux.attendre('CHAINE', undefined, 'le nom de la classe CSS entre guillemets').valeur;
        // « ligne avec style "livre" et style "nuit" si nuit : » : comme sur un élément, la condition s'arrête au prochain « et » ou aux deux-points.
        if (flux.accepter('MOT_CLE', 'si')) stylesSi.push({ classes: valeur.split(/\s+/).filter(Boolean), si: analyserTestCombine(flux, () => flux.verifier('MOT_CLE', 'ou')) });
        else classes.push(...valeur.split(/\s+/).filter(Boolean));
      } else if (estLeMot(flux.actuel(), 'ancre')) {
        flux.avancer();
        ancre = flux.attendre('CHAINE', undefined, "le nom de l'ancre entre guillemets (avec ancre \"desserts\")").valeur;
      } else if (flux.verifier('IDENTIFIANT', 'nom') && flux.regarder(1).type === 'CHAINE') {
        // « avec nom "catalogue" » : pour viser le bloc (« arrive en bas de "catalogue" »).
        flux.avancer();
        nom = flux.actuel().valeur;
        nomLu = analyserFacteurSeul(flux);
      } else if (estLeMot(flux.actuel(), 'aide')) {
        // « avec aide "Glisse pour agrandir" et largeur reglable dans l » : lue sur le bord du bloc, après son nom.
        const mot = flux.avancer();
        if (!flux.verifier('CHAINE')) throw new ErreurSyntaxique(`il manque le texte de l'aide, entre guillemets : ${genre} avec aide "Glisse pour agrandir" et largeur reglable dans largeur_menu :`, mot.ligne);
        aide = analyserFacteurSeul(flux);
      } else if (estLeMot(flux.actuel(), 'cliquable')) {
        // « ligne avec nom "Ouvrir {p.nom}" et cliquable : » : tout le bloc se clique, sous ce nom.
        cliquable = true;
        flux.avancer();
      } else if (estLeMot(flux.actuel(), 'largeur') && estLeMot(flux.regarder(1), 'reglable')) {
        // « largeur reglable dans largeur_menu » : le bord du bloc se glisse, la variable garde sa largeur.
        flux.avancer();
        const mot = flux.avancer();
        if (!flux.accepter('MOT_CLE', 'dans')) throw new ErreurSyntaxique('il manque la variable qui reçoit la largeur : avec largeur reglable dans largeur_menu', mot.ligne);
        largeurReglable = flux.attendreNom('la variable qui reçoit la largeur (largeur reglable dans largeur_menu)').nom;
      } else {
        styles.push(analyserStyle(flux));
      }
    } while (flux.accepter('MOT_CLE', 'et'));
  }
  if (aide !== undefined && largeurReglable === undefined) throw new ErreurSyntaxique(`« aide » va avec « largeur reglable » : le lecteur d'écran la lit sur le bord qui se glisse (${genre} avec aide "Glisse pour agrandir" et largeur reglable dans largeur_menu :).`, debut.ligne);
  if (cliquable) {
    if (!['bloc', 'ligne', 'colonne'].includes(genre)) throw new ErreurSyntaxique(`« cliquable » va avec « bloc », « ligne » ou « colonne », pas avec « ${genre} ».`, debut.ligne);
    if (nomLu === undefined) throw new ErreurSyntaxique(`un bloc cliquable a un nom, lu par le lecteur d'écran et visé par l'événement : ${genre} avec nom "Ouvrir la fiche" et cliquable :`, debut.ligne);
    // Le bouton qui le porte : le clic, le clavier et le lecteur d'écran passent par lui, comme pour tout bouton.
    titre.unshift({ type: 'Element', element: 'bouton', contenu: nomLu, styles: [{ propriete: 'couvre', valeur: 'oui' }], classes: [], ligne: debut.ligne });
    nom = undefined;
  }
  // « bloc avec style "tuile" » sans deux-points : une forme purement visuelle, sans contenu.
  const sansContenu = ['bloc', 'ligne', 'colonne'].includes(genre) && (classes.length > 0 || styles.length > 0 || stylesSi.length > 0) && (flux.estFini() || (flux.verifier('FIN_LIGNE') && flux.regarder(1).type !== 'INDENT'));
  if (!sansContenu) flux.attendre('PONCTUATION', ':', `deux-points à la fin de la ligne « ${genre} », puis son contenu en dessous, décalé`);
  return { type: 'Bloc', genre, styles, classes, ...(cliquable ? { cliquable: true as const } : {}), ...(largeurReglable !== undefined ? { largeurReglable, ...(nomLu !== undefined ? { nomDuBord: nomLu } : {}), ...(aide !== undefined ? { aideDuBord: aide } : {}) } : {}), ...(stylesSi.length > 0 ? { stylesSi } : {}), ...(titreBloc ? { titre: titreBloc } : {}), ...(ancre !== undefined ? { ancre } : {}), ...(nom !== undefined ? { nom } : {}), ...(repliable ? { repliable } : {}), ...(vertical ? { vertical } : {}), corps: [...titre, ...(sansContenu ? [] : analyserBloc(flux))], ligne: debut.ligne };
}

function lireNombre(flux: FluxTokens, description: string): number {
  const negatif = flux.accepter('PONCTUATION', '-');
  const nombre = Number(flux.attendre('NOMBRE', undefined, description).valeur);
  return negatif ? -nombre : nombre;
}

/**
 * Un élément. `enTete` : un champ déjà reconnu à son propre mot
 * (« case a cocher », « choix », « liste deroulante »), mots consommés.
 */
function analyserElement(flux: FluxTokens, enTete?: { element: NomElement; ligne: number; sorte?: SorteChamp }): Element {
  const debut = enTete ? { valeur: enTete.element, ligne: enTete.ligne } : flux.avancer();
  const sorte = enTete?.sorte ?? (debut.valeur === 'champ' ? lireTournure(flux, SORTES_CHAMP) : undefined);
  // « bouton icone "fermer" avec nom "Fermer la fenêtre" » : l'icône seule ; le nom est lu par le lecteur d'écran.
  let iconeSeule: string | undefined;
  // « bouton icone ("soleil" si theme est sombre sinon "lune") avec nom "Thème" » : le même bouton change d'icône.
  let iconeChoisie: Expression | undefined;
  if (debut.valeur === 'bouton' && estLeMot(flux.actuel(), 'icone') && flux.regarder(1).type === 'CHAINE') {
    flux.avancer();
    iconeSeule = flux.avancer().valeur;
  } else if (debut.valeur === 'bouton' && estLeMot(flux.actuel(), 'icone') && flux.regarder(1).type === 'PONCTUATION' && flux.regarder(1).valeur === '(') {
    flux.avancer();
    iconeChoisie = analyserFacteurSeul(flux);
    iconeSeule = '';
  } else if (debut.valeur === 'bouton' && estLeMot(flux.actuel(), 'icone') && estUnNom(flux.regarder(1))) {
    // « bouton icone dessin avec nom "…" » : dans un composant, l'icône que son paramètre reçoit (src/analyse/icones-recues.ts).
    flux.avancer();
    iconeChoisie = analyserFacteurSeul(flux);
    iconeSeule = '';
  }
  // « chargement » seul est un indicateur sans texte.
  let contenu: Expression = iconeSeule !== undefined ? { type: 'Chaine', parties: [], ligne: debut.ligne } :
    (debut.valeur === 'chargement' && !commenceUneValeur(flux.actuel())) || debut.valeur === 'selecteurLangue' || debut.valeur === 'verificationHumaine' || debut.valeur === 'ondeMicro'
      ? { type: 'Chaine', parties: [], ligne: debut.ligne }
      : analyserExpression(flux);
  // « texte "Nuit" si sombre sinon "Jour" » : dans une ligne d'élément, le choix s'écrit entre parenthèses, pour qu'on
  // voie où il finit (les options suivent souvent).
  if (flux.verifier('MOT_CLE', 'si')) {
    let i = 1;
    while (!['FIN_LIGNE', 'FIN_FICHIER', 'INDENT', 'DEDENT'].includes(flux.regarder(i).type) && !estLeMot(flux.regarder(i), 'sinon')) i++;
    if (estLeMot(flux.regarder(i), 'sinon')) throw new ErreurSyntaxique(`mettez le choix entre parenthèses : ${debut.valeur} ("…" si … sinon "…")`, debut.ligne);
  }

  // « choix "Taille" parmi ["S", "M", "L"] » : les valeurs possibles.
  let parmi: Expression | undefined;
  let etiquettes: LitteralListe | undefined;
  if (sorte === 'choix' || sorte === 'liste') {
    if (!estLeMot(flux.actuel(), 'parmi')) {
      const exemple = sorte === 'choix' ? 'choix "Taille" parmi ["S", "M", "L"]' : 'liste deroulante "Pays" parmi pays';
      throw new ErreurSyntaxique(`il manque « parmi » suivi des valeurs possibles, par exemple : ${exemple}`, flux.actuel().ligne);
    }
    flux.avancer();
    if (listeAvecValeurs(flux)) ({ valeurs: parmi, etiquettes } = analyserChoixAvecValeurs(flux));
    else parmi = analyserExpression(flux);
  }

  let cible: string | undefined;
  let cibleParties: PartieChaine[] | undefined;
  let cibleValeur: Expression | undefined;
  if (flux.accepter('MOT_CLE', 'vers')) {
    if (flux.actuel().type !== 'CHAINE' && estUnNom(flux.actuel())) {
      // « lien "Notre site" vers site », « vers reglage.site » : l'adresse est lue dans une variable.
      cibleValeur = analyserExpression(flux);
    } else {
      const jeton = flux.attendre('CHAINE', undefined, "le nom de la page cible entre guillemets, ou la variable qui contient l'adresse");
      // Une adresse ne garde pas de vrai retour à la ligne : il s'y écrit %0A.
      cible = jeton.valeur.replace(/\n/g, '%0A');
      if (jeton.parties?.some((p) => p.type !== 'texte')) cibleParties = jeton.parties.map((p) => (p.type === 'texte' ? { ...p, valeur: p.valeur.replace(/\n/g, '%0A') } : p));
    }
  }

  // « texte "Prêt ?" au centre avec taille tres_grande » : la place d'un élément de « par-dessus la scene ».
  let place = lirePlace(flux);

  const styles: Style[] = [];
  const classes: string[] = [];
  const arguments_: ArgumentPage[] = [];
  let nom: string | undefined;
  /** Le nom d'un bouton qui n'a qu'une icône, avec ses {valeurs} et ses langues. */
  let nomLu: Expression | undefined;
  let ancre: string | undefined;
  let nouvelOnglet = false;
  const saisie: Pick<Element, 'obligatoire' | 'indice' | 'indiceTexte' | 'valeur' | 'minimum' | 'maximum' | 'maximumValeur' | 'raccourci' | 'annonce' | 'miseEnForme' | 'desactive' | 'enfonce' | 'interrupteur' | 'stylesSi'> = {};
  let niveau: number | undefined;
  if (flux.accepter('MOT_CLE', 'avec')) {
    do {
      // « avec nom "connexion" » nomme l'élément ; « avec style "…" » lui
      // donne des classes CSS ; « obligatoire », « indice », « minimum » et
      // « maximum » sont les options d'un champ ; les autres, des styles nommés.
      // Après « vers "produit" », un nom qui n'est pas une option est un
      // paramètre de la page cible : « avec id p.id ».
      const option = formeDe(flux.actuel());
      if (estStylePlateforme(flux)) {
        classes.push(...lireStylePlateforme(flux));
      } else if (cible !== undefined && estArgumentPage(flux)) {
        arguments_.push(analyserArgumentPage(flux));
      } else if (flux.verifier('MOT_CLE', 'style')) {
        flux.avancer();
        const valeur = flux.attendre('CHAINE', undefined, 'le nom de la classe CSS entre guillemets').valeur;
        // « avec style "allume" si nuit » : comme « avec desactive si … », la condition s'arrête au prochain « et ».
        if (flux.accepter('MOT_CLE', 'si')) (saisie.stylesSi ??= []).push({ classes: valeur.split(/\s+/).filter(Boolean), si: analyserTestCombine(flux, () => flux.verifier('MOT_CLE', 'ou')) });
        else classes.push(...valeur.split(/\s+/).filter(Boolean));
      } else if (option === 'ancre') {
        flux.avancer();
        ancre = flux.attendre('CHAINE', undefined, "le nom de l'ancre entre guillemets (avec ancre \"desserts\")").valeur;
      } else if (option === 'nouvel' && formeDe(flux.regarder(1)) === 'onglet') {
        flux.avancer();
        flux.avancer();
        nouvelOnglet = true;
      } else if (flux.verifier('IDENTIFIANT', 'nom')) {
        flux.avancer();
        if ((iconeSeule !== undefined || debut.valeur === 'avatar') && flux.actuel().type === 'CHAINE') {
          nom = flux.actuel().valeur;
          nomLu = analyserFacteurSeul(flux);
        } else nom = flux.attendre('CHAINE', undefined, "le nom de l'élément entre guillemets").valeur;
      } else if (option === 'obligatoire' || option === 'obligatoires') {
        flux.avancer();
        saisie.obligatoire = true;
      } else if (option === 'decoratif') {
        flux.avancer();
        styles.push({ propriete: 'decoratif', valeur: 'oui' });
      } else if (option === 'niveau' && debut.valeur === 'soustitre') {
        flux.avancer();
        niveau = lireNombre(flux, 'un niveau de titre entre 2 et 6');
      } else if (option === 'indice' || option === 'indices') {
        flux.avancer();
        const texteIndice = flux.attendre('CHAINE', undefined, "le texte de l'indice entre guillemets");
        saisie.indice = texteIndice.valeur;
        // « avec indice "Votre nom" en anglais "Your name" » : les versions écrites à côté.
        const versionsIndice = lireVersions(flux);
        if (versionsIndice) saisie.indiceTexte = { type: 'Chaine', parties: [{ type: 'texte', valeur: texteIndice.valeur }], versions: versionsIndice, ligne: texteIndice.ligne };
        // « avec indice "{reglage.boutique}" » : la valeur actuelle écrite en gris dans le champ.
        else if (texteIndice.parties?.some((p) => p.type === 'variable')) saisie.indiceTexte = { type: 'Chaine', parties: texteIndice.parties, ligne: texteIndice.ligne };
      } else if (option === 'valeur' && cible === undefined) {
        // « champ "Nom" avec valeur nom » : ce que le champ contient au départ.
        flux.avancer();
        saisie.valeur = analyserExpression(flux);
      } else if (option === 'maximum' && (commenceUneValeur(flux.regarder(1)) || (flux.regarder(1).type === 'PONCTUATION' && flux.regarder(1).valeur === '(')) && !estUnNombreSeul(flux, 1)) {
        // « progression lus avec maximum serie.tomes » : un maximum lu dans une valeur (l'analyse le réserve à la progression).
        flux.avancer();
        saisie.maximumValeur = analyserExpression(flux);
      } else if (option === 'minimum' || option === 'maximum') {
        flux.avancer();
        saisie[option] = lireNombre(flux, `un nombre après « ${option} » (par exemple « ${option} 1 »)`);
      } else if (option === 'raccourci' && flux.regarder(1).type === 'CHAINE') {
        // « avec raccourci "controle+k" » : la touche qui clique le bouton.
        flux.avancer();
        saisie.raccourci = flux.avancer().valeur;
      } else if (option === 'desactive' || option === 'desactivee' || option === 'desactives' || option === 'desactivees') {
        // « avec desactive si panier est vide » : la condition s'arrête au prochain « et », qui ouvre une autre option ; « ou » la continue.
        flux.avancer();
        saisie.desactive = flux.accepter('MOT_CLE', 'si') ? analyserTestCombine(flux, () => flux.verifier('MOT_CLE', 'ou')) : true;
      } else if (option === 'enfonce' || option === 'enfoncee' || option === 'enfonces' || option === 'enfoncees') {
        // « avec enfonce si gras » : un bouton à deux états ; la condition s'arrête au prochain « et ».
        flux.avancer();
        saisie.enfonce = flux.accepter('MOT_CLE', 'si') ? analyserTestCombine(flux, () => flux.verifier('MOT_CLE', 'ou')) : true;
      } else if (option === 'interrupteur') {
        // « case a cocher "Notifications" avec interrupteur » : la même case, en glissière.
        flux.avancer();
        saisie.interrupteur = true;
      } else if (option === 'annonce' || option === 'annonces') {
        // « avec annonce » : un lecteur d'écran lit ce texte quand il change.
        flux.avancer();
        saisie.annonce = true;
      } else if (option === 'mise') {
        // « texte m.contenu avec mise en forme » : le gras, les listes, le code et les liens écrits dans la valeur.
        const { ligne } = flux.avancer();
        if (!estLeMot(flux.actuel(), 'en') || !estLeMot(flux.regarder(1), 'forme')) throw new ErreurSyntaxique('« avec mise » attend la suite : « avec mise en forme »', ligne);
        flux.avancer();
        flux.avancer();
        if (debut.valeur !== 'texte') throw new ErreurSyntaxique(`« avec mise en forme » ne vaut que pour un texte (ici, ${'original' in debut && debut.original ? debut.original : debut.valeur}) : texte m.contenu avec mise en forme`, ligne);
        saisie.miseEnForme = true;
      } else {
        styles.push(analyserStyle(flux));
      }
    } while (flux.accepter('MOT_CLE', 'et'));
  }

  // « progression vie avec maximum 100 et description "Vie" en haut a droite » : la place peut aussi finir la ligne.
  if (!place) place = lirePlace(flux);

  if (saisie.miseEnForme && place) throw new ErreurSyntaxique('un texte posé par-dessus une scène s’écrit sans « mise en forme » : il tient en quelques mots', debut.ligne);

  if (iconeSeule !== undefined) {
    if (nom === undefined) throw new ErreurSyntaxique(`un bouton qui n'a qu'une icône a besoin d'un nom, lu par le lecteur d'écran : bouton icone "${iconeSeule || 'fermer'}" avec nom "Fermer la fenêtre"`, debut.ligne);
    // Le nom devient le texte du bouton : caché à l'écran, lu à voix haute, et visé par « quand l'utilisateur clique sur ».
    contenu = nomLu ?? { type: 'Chaine', parties: [{ type: 'texte', valeur: nom }], ligne: debut.ligne };
    styles.push({ propriete: 'icone', valeur: iconeSeule, ...(iconeChoisie ? { expression: iconeChoisie } : {}) }, { propriete: 'seule', valeur: 'oui' });
  }

  // La sorte et les options ne vont dans l'arbre que si le programme les écrit.
  return {
    type: 'Element',
    element: debut.valeur as NomElement,
    contenu,
    styles,
    ...(niveau !== undefined ? { niveau } : {}),
    classes,
    nom,
    ...(debut.valeur === 'avatar' && nomLu ? { nomLu } : {}),
    cible,
    ...(cibleParties ? { cibleParties } : {}),
    ...(cibleValeur ? { cibleValeur } : {}),
    ...(arguments_.length > 0 ? { arguments: arguments_ } : {}),
    ...(ancre !== undefined ? { ancre } : {}),
    ...(nouvelOnglet ? { nouvelOnglet } : {}),
    ...(sorte ? { sorte } : {}),
    ...(parmi ? { parmi } : {}),
    ...(etiquettes ? { etiquettes } : {}),
    ...saisie,
    ...(place ? { place } : {}),
    ligne: debut.ligne,
  };
}

/** Les options d'un élément (« couleur bleu », « nom "…" ») : tout autre nom est un paramètre de page. */
const NOMS_OPTIONS = new Set([...Object.keys(OPTIONS), 'nom', 'desactive', 'enfonce', 'style', 'ancre', 'nouvel', 'obligatoire', 'obligatoires', 'indice', 'indices', 'minimum', 'maximum', 'raccourci', 'annonce', 'mise', 'interrupteur']);

function estArgumentPage(flux: FluxTokens): boolean {
  const token = flux.actuel();
  return estUnNom(token) && !NOMS_OPTIONS.has(motDe(token));
}

function analyserArgumentPage(flux: FluxTokens): ArgumentPage {
  const { nom } = flux.attendreNom('le nom du paramètre de la page');
  return { nom, valeur: analyserExpression(flux) };
}

/** Une paire « propriete valeur », par exemple « couleur bleu ». */
function analyserStyle(flux: FluxTokens): Style {
  const propriete = flux.avancer();
  if (propriete.type !== 'MOT_CLE' && propriete.type !== 'IDENTIFIANT') {
    throw new ErreurSyntaxique(
      'un nom de propriété de style est attendu après « avec »',
      propriete.ligne,
    );
  }

  // Les options à tournure propre : « colle », « colle en bas », « degrade bleu vers violet vertical ».
  const propre = analyserStylePropre(flux, propriete);
  if (propre) return propre;

  // « description ("Mettre en pause" si lecture sinon "Lire") », « icone ("micro_coupe" si coupe sinon "micro") » :
  // une valeur entre parenthèses, la valeur au choix le plus souvent.
  if (['description', 'transcription', 'icone'].includes(normaliser(propriete.original ?? propriete.valeur)) && flux.verifier('PONCTUATION', '(')) {
    return { propriete: propriete.valeur, valeur: '', expression: analyserFacteurSeul(flux) };
  }
  // « avec icone dessin » : l'icône reçue par le composant.
  if (normaliser(propriete.original ?? propriete.valeur) === 'icone' && estUnNom(flux.actuel())) {
    return { propriete: propriete.valeur, valeur: '', expression: analyserFacteurSeul(flux) };
  }

  const valeur = flux.avancer();
  if (
    valeur.type !== 'IDENTIFIANT' &&
    valeur.type !== 'MOT_CLE' &&
    valeur.type !== 'CHAINE' &&
    valeur.type !== 'NOMBRE'
  ) {
    throw new ErreurSyntaxique(
      `une valeur est attendue pour le style « ${propriete.valeur} »`,
      valeur.ligne,
    );
  }

  return { propriete: propriete.valeur, valeur: valeur.valeur };
}

function estAction(flux: FluxTokens): boolean {
  const token = flux.actuel();
  return (
    token.type === 'MOT_CLE' &&
    ['afficher', 'cacher', 'montrer', 'rediriger', 'changer', 'envoyer', 'ajouter', 'retirer'].includes(
      token.valeur,
    )
  );
}

function analyserAction(
  flux: FluxTokens,
): Action | Affectation | ModificationListe | Requete | EnvoiFichier | OperationFichier | OperationCanal | NombreSurIcone {
  const debut = flux.avancer();

  // « ajouter nom à panier » : « à » et « de » sont des mots de liaison
  // déjà écartés par le lexer ; « dans » reste permis.
  // « retirer la cle "a" de compte » (« la » et « de » sont des petits mots) : la clé quitte le dictionnaire.
  if (debut.valeur === 'retirer' && estLeMot(flux.actuel(), 'cle') && flux.liaisonAvant()?.valeur === 'la' && commenceUneValeurOuParenthese(flux.regarder(1))) {
    flux.avancer();
    const cle = analyserFacteurSeul(flux);
    const { nom } = flux.attendreNom('le nom du dictionnaire (retirer la cle "a" de compte)');
    return { type: 'Affectation', nom, cle, retraitCle: true, valeur: { type: 'Rien', ligne: debut.ligne }, ligne: debut.ligne };
  }
  if (debut.valeur === 'ajouter' || debut.valeur === 'retirer') {
    // « ajouter piece avec nom "x" à pieces » : « piece » n'est pas un type du programme (« fiche avec … » est une valeur).
    const cree = flux.actuel();
    if (debut.valeur === 'ajouter' && estUnNom(cree) && !estLeMot(cree, 'fiche') && flux.regarder(1).type === 'MOT_CLE' && flux.regarder(1).valeur === 'avec' && estUnNom(flux.regarder(2)) && !typesConnus.has(normaliser(cree.original ?? cree.valeur))) {
      const nom = cree.original ?? cree.valeur;
      throw new ErreurSyntaxique(`« ${nom} avec … » crée une valeur d'un type du programme, et « type ${nom} : » n'est pas déclaré. Une donnée du serveur se crée sur le serveur ; pour en préparer une ici, déclarez un type qui a les mêmes champs.`, debut.ligne);
    }
    const valeur = analyserOperande(flux);
    // « ajouter "fini" au fichier "journal.txt" » (dans un programme) : le texte va à la fin du fichier.
    if (debut.valeur === 'ajouter' && estLeMot(flux.actuel(), 'fichier') && commenceUneValeurOuParenthese(flux.regarder(1))) {
      flux.avancer();
      return { type: 'OperationFichier', operation: 'ajouter', chemin: analyserExpression(flux), valeur, ligne: debut.ligne };
    }
    const liaisonAjout = flux.liaisonAvant()?.valeur === 'a';
    flux.accepter('MOT_CLE', 'dans');
    const nom = lireReferenceChampRos(flux)?.nom ?? flux.attendreNom('le nom de la liste').nom;
    return {
      type: 'ModificationListe',
      operation: debut.valeur,
      valeur,
      liste: nom,
      ...(liaisonAjout ? { liaisonAjout: true as const } : {}),
      ligne: debut.ligne,
    };
  }

  if (debut.valeur === 'afficher') {
    // « afficher erreur "…" » montre un message d'erreur ; « afficher
    // erreur » seul affiche la variable nommée « erreur ».
    const estErreur =
      flux.verifier('MOT_CLE', 'erreur') && commenceUneValeur(flux.regarder(1));
    if (estErreur) flux.avancer();
    // « afficher reussite "…" », « afficher avertissement "…" » : seulement suivis d'un texte.
    const genre = (['reussite', 'avertissement'] as const).find((g) => estLeMot(flux.actuel(), g) && commenceUneValeur(flux.regarder(1)));
    if (genre) flux.avancer();
    const action = estErreur ? 'afficherErreur' : 'afficher';
    const texte = analyserExpression(flux);
    // « afficher nonLues sur l'icone » : le nombre posé sur l'icône de l'application, pas un message.
    if (!estErreur && !genre && flux.verifier('MOT_CLE', 'sur') && estLeMot(flux.regarder(1), 'icone')) {
      flux.avancer();
      flux.avancer();
      if (!['FIN_LIGNE', 'FIN_FICHIER', 'DEDENT'].includes(flux.actuel().type)) {
        throw new ErreurSyntaxique('« afficher … sur l’icone » s’écrit seul : le nombre reste sur l’icône jusqu’au prochain. Un message s’écrit sur une autre ligne (afficher "3 messages" pendant 4 secondes).', debut.ligne);
      }
      return { type: 'NombreSurIcone', valeur: texte, ligne: debut.ligne };
    }
    // « pendant 10 secondes », « sans disparaitre », « avec action "Annuler" : ».
    const message = lireSuiteMessage(flux, OUTILS, genre);
    return {
      type: 'Action',
      action,
      arguments: [texte],
      ...(message ? { message } : {}),
      ligne: debut.ligne,
    };
  }

  if (debut.valeur === 'cacher' || debut.valeur === 'montrer') {
    return {
      type: 'Action',
      action: debut.valeur,
      arguments: [analyserExpression(flux)],
      ligne: debut.ligne,
    };
  }

  if (debut.valeur === 'rediriger') {
    flux.attendre('MOT_CLE', 'vers', '« vers » après « rediriger »');
    const cible = analyserExpression(flux);
    const parametres: ArgumentPage[] = [];
    if (flux.accepter('MOT_CLE', 'avec')) {
      do parametres.push(analyserArgumentPage(flux));
      while (flux.accepter('MOT_CLE', 'et'));
    }
    return {
      type: 'Action',
      action: 'rediriger',
      arguments: [cible],
      ...(parametres.length > 0 ? { parametres } : {}),
      ligne: debut.ligne,
    };
  }

  if (debut.valeur === 'envoyer') {
    // « envoyer fichier photo vers … » ; sinon « envoyer requete vers … ».
    if (estEnvoiFichier(flux)) return analyserEnvoiFichier(flux, debut.ligne, analyserExpression);
    // « envoyer v dans m » : une valeur dans un canal.
    if (!estLeMot(flux.actuel(), 'requete') && commenceUneValeurOuParenthese(flux.actuel())) {
      const marque = flux.marque();
      try {
        const valeur = analyserExpression(flux);
        if (flux.accepter('MOT_CLE', 'dans') && commenceUneValeurOuParenthese(flux.actuel())) {
          const canal = analyserFacteurSeul(flux);
          const fin = flux.actuel();
          if (fin.type === 'FIN_LIGNE' || fin.type === 'FIN_FICHIER' || fin.type === 'DEDENT') return { type: 'OperationCanal', operation: 'envoyer', valeur, canal, ligne: debut.ligne };
        }
      } catch (erreur) {
        if (!(erreur instanceof ErreurSyntaxique)) throw erreur;
      }
      flux.revenir(marque);
    }
    return analyserRequete(flux, debut.ligne);
  }

  // « changer clics par 1 » : nouvelle valeur d'une variable. On le
  // reconnaît à ce qui suit « changer » : un nom, et non « texte » suivi
  // d'une chaîne.
  const estChangerTexte =
    flux.verifier('MOT_CLE', 'texte') && flux.regarder(1).type === 'CHAINE';
  if (!estChangerTexte) {
    // « changer valeur de mot dans compte par 1 » : la clé d'un dictionnaire.
    if (estLeMot(flux.actuel(), 'valeur') && flux.liaisonA(1)?.valeur === 'de' && commenceUneValeurOuParenthese(flux.regarder(1))) {
      flux.avancer();
      const cle = analyserFacteurSeul(flux);
      flux.attendre('MOT_CLE', 'dans', '« dans » suivi du dictionnaire (changer valeur de mot dans compte par 1)');
      const { nom } = flux.attendreNom('le nom du dictionnaire à changer');
      flux.attendre('MOT_CLE', 'par', '« par » suivi de la nouvelle valeur (changer valeur de mot dans compte par 1)');
      return { type: 'Affectation', nom, cle, valeur: analyserValeurOuTest(flux, analyserOperande), ligne: debut.ligne };
    }
    // « changer element i de nombres par 0 » : une position de la liste (le premier est l'élément 1).
    if (estLeMot(flux.actuel(), 'element') && !estLeMot(flux.regarder(1), 'par') && flux.regarder(1).valeur !== '.') {
      flux.avancer();
      const position = analyserFacteurSeul(flux);
      if (!flux.accepterLiaison('de')) throw new ErreurSyntaxique('on écrit : changer element 3 de nombres par 0 (la position, « de », puis la liste)', debut.ligne);
      const nom = lireReferenceChampRos(flux)?.nom ?? flux.attendreNom('le nom de la liste à changer').nom;
      flux.attendre('MOT_CLE', 'par', '« par » suivi de la nouvelle valeur (changer element 3 de nombres par 0)');
      return { type: 'Affectation', nom, position, valeur: analyserValeurOuTest(flux, analyserOperande), ligne: debut.ligne };
    }
    const { nom } = flux.attendreNom('le nom de la variable à changer');
    // « changer client.ville par … » : un champ d'une fiche.
    const champs: string[] = [];
    while (flux.verifier('PONCTUATION', '.') && estUnNom(flux.regarder(1))) {
      flux.avancer();
      const champ = flux.avancer();
      champs.push(champ.original ?? champ.valeur);
    }
    flux.attendre('MOT_CLE', 'par', '« par » suivi de la nouvelle valeur');
    return {
      type: 'Affectation',
      nom,
      ...(champs.length > 0 ? { champs } : {}),
      valeur: analyserValeurOuTest(flux, analyserOperande),
      ligne: debut.ligne,
    };
  }

  // « changer texte de "x" par "y" » — « de » est un mot de liaison, sauté
  // par le flux ; « par » est un mot réservé.
  flux.avancer();
  const cible = analyserExpression(flux);
  flux.attendre('MOT_CLE', 'par', '« par » suivi du nouveau texte');
  const nouveau = analyserExpression(flux);

  return {
    type: 'Action',
    action: 'changerTexte',
    arguments: [cible, nouveau],
    ligne: debut.ligne,
  };
}

function analyserRequete(flux: FluxTokens, ligne: number): Requete {
  flux.attendre('MOT_CLE', 'requete', '« requete » après « envoyer »');
  flux.attendre('MOT_CLE', 'vers', "« vers » suivi de l'adresse");
  // « vers l'environnement "ERREURS_ADRESSE" » : l'adresse est lue dans le .env du serveur (capture des erreurs).
  const adresseEnvironnement = estLeMot(flux.actuel(), 'environnement') ? (flux.avancer(), flux.attendre('CHAINE', undefined, "le nom de la variable d'environnement entre guillemets").valeur) : undefined;
  const { adresse, morceaux } = adresseEnvironnement !== undefined ? { adresse: '' } : lireAdresse(flux, "l'adresse entre guillemets");
  const clauses = analyserClausesRequete(flux);
  // « par 20 » : la liste se lit par morceaux.
  const morceau = lireMorceau(flux);

  const donnees: Expression[] = [];
  const cles: (string | undefined)[] = [];
  let parId = false;
  if (flux.accepter('MOT_CLE', 'avec')) {
    do {
      // « avec id c.telephone » : un seul élément, lu par cette valeur. « avec id » seul reste le nom d'une variable.
      if (donnees.length === 0 && motDe(flux.actuel()) === 'id' && commenceUneValeur(flux.regarder(1))) {
        flux.avancer();
        parId = true;
        cles.push(undefined);
        donnees.push(analyserOperande(flux));
        break;
      }
      // « avec customer = client » : le nom donné à la donnée envoyée (l'API attend ce nom).
      // Avant « = », un mot du langage reste un nom : « page = erreur.page ».
      const nomme = estMot(flux.actuel()) && flux.regarder(1).type === 'PONCTUATION' && flux.regarder(1).valeur === '=';
      const cle = nomme ? flux.avancer() : undefined;
      cles.push(cle ? cle.original ?? cle.valeur : undefined);
      if (nomme) flux.avancer();
      donnees.push(nomme ? analyserExpression(flux) : analyserOperande(flux));
    } while (!recoitChaque(flux) && flux.accepter('MOT_CLE', 'et'));
  }

  let resultat: string | undefined;
  if (flux.accepter('MOT_CLE', 'dans')) {
    resultat = flux.attendreNom('le nom de la variable qui recevra la réponse').nom;
  }
  // « … dans commandes en direct » : la page se met à jour quand le serveur change.
  const direct = estLeMot(flux.regarder(0), 'en') && estLeMot(flux.regarder(1), 'direct');
  if (direct) {
    flux.avancer();
    flux.avancer();
  }
  const enAttente = lireHorsLigne(flux);

  const requete: Requete = { type: 'Requete', adresse, ...(morceaux ? { morceaux } : {}), ...(adresseEnvironnement !== undefined ? { adresseEnvironnement } : {}), ...clauses, donnees, ...(direct ? { direct } : {}), ...(enAttente ? { enAttente } : {}), ...(parId ? { parId } : {}), ...(cles.some((c) => c !== undefined) ? { cles } : {}), resultat, ...(morceau !== undefined ? { morceau } : {}), ligne };
  if (morceau !== undefined) requeteParMorceaux(requete);
  if (recoitChaque(flux)) recevoirChaque(flux, requete);
  return requete;
}

/** « … et recevoir chaque evenement : » commence ici : la réponse arrive peu à peu. */
const recoitChaque = (flux: FluxTokens): boolean => estLeMot(flux.actuel(), 'et') && estLeMot(flux.regarder(1), 'recevoir');

function recevoirChaque(flux: FluxTokens, requete: Requete): void {
  flux.avancer();
  flux.avancer();
  const modele = `envoyer requete vers "${requete.adresse}" de la source "…" avec … et recevoir chaque evenement :`;
  if (!estLeMot(flux.actuel(), 'chaque')) throw new ErreurSyntaxique(`après « recevoir », écrivez « chaque » et un nom : ${modele}`, requete.ligne);
  flux.avancer();
  requete.variable = flux.attendreNom(`le nom de ce qui arrive : ${modele}`).nom;
  flux.attendre('PONCTUATION', ':', `deux-points, puis ce qui se fait à chaque fois, décalé en dessous : ${modele}`);
  if (requete.resultat !== undefined || requete.enAttente || requete.direct || requete.tranche || requete.parId) {
    throw new ErreurSyntaxique(`« recevoir chaque ${requete.variable} » donne la réponse ligne par ligne : écrivez-la sans « dans », « en direct », « hors ligne », « par » ni « avec id ».`, requete.ligne);
  }
  requete.corps = analyserBloc(flux);
}

/** « … hors ligne » à la fin d'un envoi : il attendra le retour du réseau. */
function lireHorsLigne(flux: FluxTokens): boolean {
  if (!estLeMot(flux.regarder(0), 'hors') || !estLeMot(flux.regarder(1), 'ligne')) return false;
  flux.avancer();
  flux.avancer();
  return true;
}

/** « prix = 10 et champ "Titre" » : les champs d'une modification, ou la confirmation d'une suppression. */
function lireChampsEnvoyes(flux: FluxTokens, attendu: (champ: string) => string): ChampEnvoye[] {
  const champs: ChampEnvoye[] = [];
  do {
    if (flux.verifier('MOT_CLE', 'champ')) {
      const valeur = analyserOperande(flux);
      champs.push({ champ: valeur.type === 'Champ' ? valeur.nom : '', valeur, libelle: true });
    } else {
      const champ = flux.attendreNom('le nom du champ à changer').nom;
      flux.attendre('PONCTUATION', '=', attendu(champ));
      champs.push({ champ, valeur: analyserExpression(flux) });
    }
  } while (flux.accepter('MOT_CLE', 'et'));
  return champs;
}

function analyserOperationServeur(flux: FluxTokens): Suppression | Modification {
  const debut = flux.avancer();
  const suppression = estLeMot(debut, 'supprimer');
  // « supprimer tout dans "souvenirs" de la source "api" » : la route entière.
  if (suppression && estLeMot(flux.actuel(), 'tout') && flux.regarder(1).type === 'MOT_CLE' && flux.regarder(1).valeur === 'dans') {
    flux.avancer();
    flux.avancer();
    const visee = lireAdresse(flux, 'la route entre guillemets');
    const source = analyserSourceSeule(flux);
    const confirmations = flux.accepter('MOT_CLE', 'avec') ? lireChampsEnvoyes(flux, (champ) => `« = » suivi de la valeur de « ${champ} »`) : undefined;
    return { type: 'Suppression', tout: true, objet: { type: 'Rien', ligne: debut.ligne }, adresse: visee.adresse, ...(visee.morceaux ? { morceaux: visee.morceaux } : {}), ...(source !== undefined ? { source } : {}), ...(confirmations ? { confirmations } : {}), ...(lireHorsLigne(flux) ? { enAttente: true } : {}), ligne: debut.ligne };
  }
  const { nom } = flux.attendreNom('le nom de la donnée');
  const objet: Expression = { type: 'Reference', nom, ligne: debut.ligne };
  // « de » est un mot de liaison, déjà écarté ; « dans » est attendu après « modifier ».
  if (!suppression) flux.attendre('MOT_CLE', 'dans', `« dans » suivi de la route, après « modifier ${nom} »`);
  const { adresse, morceaux } = lireAdresse(flux, 'la route entre guillemets');
  const source = analyserSourceSeule(flux);
  if (suppression) {
    // « avec confirmation = nom_tape » : certaines API demandent une confirmation dans le corps de la suppression.
    const confirmations = flux.accepter('MOT_CLE', 'avec') ? lireChampsEnvoyes(flux, (champ) => `« = » suivi de la valeur de « ${champ} »`) : undefined;
    return { type: 'Suppression', objet, adresse, ...(morceaux ? { morceaux } : {}), ...(source !== undefined ? { source } : {}), ...(confirmations ? { confirmations } : {}), ...(lireHorsLigne(flux) ? { enAttente: true } : {}), ligne: debut.ligne };
  }

  flux.attendre('MOT_CLE', 'avec', '« avec » suivi des champs à changer (avec prix = 10)');
  const changements = lireChampsEnvoyes(flux, (champ) => `« = » suivi de la nouvelle valeur de « ${champ} »`);
  return { type: 'Modification', objet, adresse, ...(morceaux ? { morceaux } : {}), ...(source !== undefined ? { source } : {}), changements, ...(lireHorsLigne(flux) ? { enAttente: true } : {}), ligne: debut.ligne };
}

/** « se connecter avec champ "email" et champ "mot de passe" » : l'email, puis le mot de passe. */
function analyserConnexion(flux: FluxTokens): Connexion | ConnexionGoogle | ConnexionApple {
  const debut = flux.avancer();
  flux.attendre('MOT_CLE', 'avec', '« avec champ "email" et champ "mot de passe" » (ou « avec google ») après « se connecter »');
  // « se connecter avec google » : la fenêtre de Google ; « par "auth/externe" de la source "x" » : les routes d'une API existante.
  const externe = (fournisseur: string): { externe?: ConnexionExterne } => {
    if (!estLeMot(flux.actuel(), 'par')) return {};
    flux.avancer();
    const prefixe = flux.attendre('CHAINE', undefined, `le préfixe des routes : se connecter avec ${fournisseur} par "auth/externe" de la source "…"`).valeur;
    const source = analyserSourceSeule(flux);
    if (source === undefined) throw new ErreurSyntaxique(`on écrit : se connecter avec ${fournisseur} par "${prefixe}" de la source "…"`, debut.ligne);
    if (!flux.verifier('MOT_CLE', 'avec')) return { externe: { prefixe, source } };
    flux.avancer();
    if (!estLeMot(flux.actuel(), 'code')) throw new ErreurSyntaxique(`après « avec », le code d'une invitation : se connecter avec ${fournisseur} par "${prefixe}" de la source "${source}" avec code champ "Code d’invitation"`, debut.ligne);
    flux.avancer();
    return { externe: { prefixe, source, code: analyserOperande(flux) } };
  };
  if (motDe(flux.actuel()) === 'google') {
    flux.avancer();
    return { type: 'ConnexionGoogle', ...externe('google'), ligne: debut.ligne };
  }
  // « se connecter avec apple » : la fenêtre d'Apple.
  if (motDe(flux.actuel()) === 'apple') {
    flux.avancer();
    return { type: 'ConnexionApple', ...externe('apple'), ligne: debut.ligne };
  }
  const email = analyserOperande(flux);
  flux.attendre('MOT_CLE', 'et', '« et » suivi du champ du mot de passe');
  const motDePasse = analyserOperande(flux);
  return { type: 'Connexion', email, motDePasse, ligne: debut.ligne };
}

/** « inviter champ "Adresse" » : un simple compte ; « comme admin » : un administrateur. */
function analyserInvitation(flux: FluxTokens): Invitation {
  const debut = flux.avancer();
  const email = analyserOperande(flux);
  // « dans boutique b », après le rôle : le groupe du nouveau compte.
  const groupe = () => {
    const lu: Pick<Invitation, 'groupe' | 'champs'> = {};
    if (estLeMot(flux.actuel(), 'dans')) {
      flux.avancer();
      const champ = flux.attendreNom('le groupe : inviter champ "Adresse" comme vendeur dans boutique b').nom;
      lu.groupe = { champ, valeur: analyserOperande(flux) };
    }
    if (estLeMot(flux.actuel(), 'avec')) lu.champs = lireAvec(flux);
    return lu;
  };
  if (!estLeMot(flux.actuel(), 'comme')) return { type: 'Invitation', email, role: 'membre', ...groupe(), ligne: debut.ligne };
  flux.avancer();
  // « comme directeur » : un rôle déclaré dans le serveur (vérifié par l'analyse).
  if (flux.actuel().type === 'IDENTIFIANT' && !estLeMot(flux.actuel(), 'admin')) {
    const role = motDe(flux.avancer());
    return { type: 'Invitation', email, role, ...groupe(), ligne: debut.ligne };
  }
  if (!estLeMot(flux.actuel(), 'admin')) throw new ErreurSyntaxique('après « comme », écrivez « admin » ; sans « comme », la personne invitée est un simple compte connecté.', debut.ligne);
  flux.avancer();
  return { type: 'Invitation', email, role: 'admin', ...groupe(), ligne: debut.ligne };
}

/** « changer compte de c avec telephone = champ "Tél" » (« de » est déjà sauté). */
function analyserChangementCompte(flux: FluxTokens): ChangementCompte {
  const debut = flux.avancer();
  flux.avancer();
  const cible = analyserOperande(flux);
  if (!estLeMot(flux.actuel(), 'avec')) throw new ErreurSyntaxique('on écrit : changer compte de c avec telephone = champ "Téléphone"', debut.ligne);
  return { type: 'ChangementCompte', cible, champs: lireAvec(flux), ligne: debut.ligne };
}

/** « changer role de c en "vendeur" » (« de » est déjà sauté). */
function analyserChangementRole(flux: FluxTokens): ChangementRole {
  const debut = flux.avancer();
  flux.avancer();
  const cible = analyserOperande(flux);
  if (!estLeMot(flux.actuel(), 'en')) throw new ErreurSyntaxique('on écrit : changer role de c en "vendeur"', debut.ligne);
  flux.avancer();
  return { type: 'ChangementRole', cible, role: analyserOperande(flux), ligne: debut.ligne };
}

/** « demander un lien de mot de passe pour champ "Email" » : « un », « de » et « le » sont déjà sautés. */
function analyserDemandeLien(flux: FluxTokens): DemandeLienMotDePasse {
  const debut = flux.avancer();
  flux.avancer();
  if (!estLeMot(flux.actuel(), 'mot') || !estLeMot(flux.regarder(1), 'passe') || !estLeMot(flux.regarder(2), 'pour')) {
    throw new ErreurSyntaxique('on écrit : demander un lien de mot de passe pour champ "Email"', debut.ligne);
  }
  flux.avancer();
  flux.avancer();
  flux.avancer();
  return { type: 'DemandeLienMotDePasse', email: analyserOperande(flux), ligne: debut.ligne };
}

/** « creer mon compte avec champ "Email" et champ "Mot de passe" », puis « avec nom = champ "Nom" » facultatif. */
function analyserCreationCompte(flux: FluxTokens): CreationCompte {
  const debut = flux.avancer();
  flux.avancer();
  flux.avancer();
  const forme = 'on écrit : creer mon compte avec champ "Email" et champ "Mot de passe"';
  if (!flux.accepter('MOT_CLE', 'avec') || flux.verifier('FIN_LIGNE')) throw new ErreurSyntaxique(forme, debut.ligne);
  const email = analyserOperande(flux);
  if (!flux.accepter('MOT_CLE', 'et') || flux.verifier('FIN_LIGNE')) throw new ErreurSyntaxique(forme, debut.ligne);
  const motDePasse = analyserOperande(flux);
  const champs = estLeMot(flux.actuel(), 'avec') ? lireAvec(flux) : undefined;
  return { type: 'CreationCompte', email, motDePasse, ...(champs ? { champs } : {}), ligne: debut.ligne };
}

/** « choisir le mot de passe avec champ "Nouveau" ». */
function analyserChoixMotDePasse(flux: FluxTokens): ChoixMotDePasse {
  const debut = flux.avancer();
  flux.avancer();
  flux.avancer();
  flux.attendre('MOT_CLE', 'avec', '« avec champ "Nouveau mot de passe" » après « choisir le mot de passe »');
  return { type: 'ChoixMotDePasse', nouveau: analyserOperande(flux), ligne: debut.ligne };
}

/** « changer le mot de passe avec champ "Mot de passe actuel" et champ "Nouveau mot de passe" ». */
function analyserChangementMotDePasse(flux: FluxTokens): ChangementMotDePasse {
  const debut = flux.avancer();
  flux.avancer();
  flux.avancer();
  flux.attendre('MOT_CLE', 'avec', '« avec champ "Mot de passe actuel" et champ "Nouveau mot de passe" » après « changer le mot de passe »');
  const actuel = analyserOperande(flux);
  flux.attendre('MOT_CLE', 'et', '« et » suivi du champ du nouveau mot de passe');
  const nouveau = analyserOperande(flux);
  return { type: 'ChangementMotDePasse', actuel, nouveau, ligne: debut.ligne };
}

/** Vrai si la ligne finit par « en csv ». */
function finitParEnCsv(flux: FluxTokens): boolean {
  let i = 1;
  while (flux.regarder(i).type !== 'FIN_LIGNE' && flux.regarder(i).type !== 'FIN_FICHIER') i++;
  return i > 3 && estLeMot(flux.regarder(i - 1), 'csv') && estLeMot(flux.regarder(i - 2), 'en');
}

function analyserTelechargementCsv(flux: FluxTokens): TelechargementCsv {
  const debut = flux.avancer();
  const liste = analyserExpression(flux);
  flux.avancer();
  flux.avancer();
  return { type: 'TelechargementCsv', liste, ligne: debut.ligne };
}

/** « telecharger bon de commande de c » : « de » est un petit mot sauté, comme ailleurs. */
function analyserTelechargementBon(flux: FluxTokens): TelechargementBon {
  const debut = flux.avancer();
  flux.avancer();
  const { nom: donnee } = flux.attendreNom('le nom de la donnée');
  return { type: 'TelechargementBon', donnee, objet: analyserOperande(flux), ligne: debut.ligne };
}

/** Après « sinon : », plus rien : il prend tous les cas qui restent. */
export function refuserUnAutreSinon(flux: FluxTokens): void {
  flux.sauterFinsDeLigne();
  if (flux.verifier('MOT_CLE', 'sinon')) throw new ErreurSyntaxique('« sinon : » prend tous les cas qui restent : il vient une seule fois, en dernier. Écrivez les autres cas avant lui, avec « sinon si … : ».', flux.actuel().ligne);
}

function analyserCondition(flux: FluxTokens): Condition {
  const debut = flux.avancer();
  const test = analyserTestCombine(flux);
  flux.attendre('PONCTUATION', ':', 'deux-points à la fin de la condition');

  const alors = analyserBloc(flux);
  let sinon: Instruction[] = [];

  flux.sauterFinsDeLigne();
  if (flux.accepter('MOT_CLE', 'sinon')) {
    // « sinon si … : » : le cas suivant, comme un « si » écrit sous « sinon : ».
    if (flux.verifier('MOT_CLE', 'si')) sinon = [analyserCondition(flux)];
    else {
      flux.attendre('PONCTUATION', ':', 'deux-points après « sinon »');
      sinon = analyserBloc(flux);
      refuserUnAutreSinon(flux);
    }
  }

  return { type: 'Condition', test, alors, sinon, ligne: debut.ligne };
}

/** Vrai si un nom (« prix », « p.prix »), `decalage` plus loin, est suivi d'une comparaison. */
function lectureComparee(flux: FluxTokens, decalage: number): boolean {
  if (estLeMot(flux.regarder(decalage), 'non')) return true;
  let suite = decalage + 1;
  while (flux.regarder(suite).valeur === '.') suite += 2;
  const mot = flux.regarder(suite);
  return (mot.type === 'MOT_CLE' && mot.valeur === 'est') || estLeMot(mot, 'contient') || estLeMot(mot, 'commence') || estLeMot(mot, 'finit') || neVerbe(flux, suite);
}

/** « ne contient », « ne commence », « ne finit », `decalage` plus loin. */
function neVerbe(flux: FluxTokens, decalage: number): boolean {
  return estLeMot(flux.regarder(decalage), 'ne') && ['contient', 'commence', 'finit'].some((verbe) => estLeMot(flux.regarder(decalage + 1), verbe));
}

/**
 * Ce qui termine une condition : la fin de la ligne, « : », « ) », « , », « et », « ou »,
 * et « avec » ou « sans » (« arrive en bas de "liste" tant que il_reste avec bouton "Voir plus" »).
 */
function finDeCondition(token: Token): boolean {
  if (token.type === 'FIN_LIGNE' || token.type === 'FIN_FICHIER' || token.type === 'DEDENT') return true;
  if (token.type === 'PONCTUATION') return token.valeur === ':' || token.valeur === ')' || token.valeur === ',';
  // « "Lecture" si lecture sinon "Pause" » : la condition d'une valeur au choix finit à « sinon ».
  return (token.type === 'MOT_CLE' && (token.valeur === 'et' || token.valeur === 'ou' || token.valeur === 'avec')) || estLeMot(token, 'sans') || estLeMot(token, 'sinon');
}

/** Un mot qui compare : « est », « contient », « commence », « finit ». */
const motDeComparaison = (token: Token) => (token.type === 'MOT_CLE' && token.valeur === 'est') || estLeMot(token, 'contient') || estLeMot(token, 'commence') || estLeMot(token, 'finit');

/**
 * Après le « et » ou le « ou » d'un filtre (`decalage` : le premier mot qui suit) : une comparaison
 * vient-elle avant la fin de la condition ? « minuscules de titre contient q », « (minuscules de titre)
 * contient q », « (a contient q ou b contient q) » ; pas « prix 3 » (« fiche avec l liste dont a est vrai
 * et prix 3 », où « et » revient à la fiche).
 */
function comparaisonSuit(flux: FluxTokens, decalage: number): boolean {
  if (lectureComparee(flux, decalage)) return true;
  let profondeur = 0;
  for (let i = decalage; ; i++) {
    const token = flux.regarder(i);
    if (token.type === 'FIN_LIGNE' || token.type === 'FIN_FICHIER' || token.type === 'DEDENT' || token.type === 'INDENT') return false;
    if (token.type === 'PONCTUATION' && (token.valeur === '(' || token.valeur === '[')) profondeur++;
    else if (token.type === 'PONCTUATION' && (token.valeur === ')' || token.valeur === ']')) {
      if (profondeur === 0) return false;
      profondeur--;
    } else if (profondeur === 0 && finDeCondition(token)) return false;
    else if (motDeComparaison(token) || comparaisonDeMots(flux, i)) return true;
  }
}

/** « d a la cle "x" », « t correspond au motif "…" » : des comparaisons sans « est » (les petits mots sont sautés). */
function comparaisonDeMots(flux: FluxTokens, i: number): boolean {
  const token = flux.regarder(i);
  return commenceTestPersistance(flux, i) || commenceTestSalon(flux, i) || commenceTestVoix(flux, i) || (estLeMot(token, 'cle') && ['la', 'a'].includes(flux.liaisonA(i)?.valeur ?? '')) || (estLeMot(token, 'correspond') && estLeMot(flux.regarder(i + 1), 'motif')) || estLeMot(token, 'touche');
}

/**
 * « (a contient q ou b contient q) » : une parenthèse qui regroupe des comparaisons, et non une valeur
 * entre parenthèses (« (minuscules de titre) contient q », « (l dont a est vrai) est vide »).
 */
function groupeDeComparaisons(flux: FluxTokens): boolean {
  if (!flux.verifier('PONCTUATION', '(')) return false;
  if (valeursJointes(flux)) return true;
  let profondeur = 0;
  let compare = false;
  for (let i = 0; ; i++) {
    const token = flux.regarder(i);
    if (token.type === 'FIN_LIGNE' || token.type === 'FIN_FICHIER' || token.type === 'DEDENT' || token.type === 'INDENT') return false;
    if (token.type === 'PONCTUATION' && token.valeur === '(') profondeur++;
    else if (token.type === 'PONCTUATION' && token.valeur === ')') {
      profondeur--;
      if (profondeur === 0) return compare && !motDeComparaison(flux.regarder(i + 1)) && !neVerbe(flux, i + 1);
    } else if (motDeComparaison(token) || comparaisonDeMots(flux, i)) compare = true;
  }
}

/** La place après la parenthèse (ou le crochet) ouverte en `i` ; -1 si elle ne se ferme pas sur la ligne. */
function apresLaParenthese(flux: FluxTokens, i: number): number {
  for (let profondeur = 0; ; i++) {
    const token = flux.regarder(i);
    if (['FIN_LIGNE', 'FIN_FICHIER', 'DEDENT', 'INDENT'].includes(token.type)) return -1;
    if (token.type !== 'PONCTUATION') continue;
    if (token.valeur === '(' || token.valeur === '[') profondeur++;
    else if ((token.valeur === ')' || token.valeur === ']') && --profondeur === 0) return i + 1;
  }
}

/**
 * « (actif et n est egal a 32) », « (paye ou vrai) », « (non ouvert et pret) » : une parenthèse qui joint des valeurs vrai ou
 * faux. Pas « (a et b donne a + b) », une fonction, ni « (statut et binaire 1) », un calcul sur les bits.
 */
function valeursJointes(flux: FluxTokens): boolean {
  const est = (i: number, signe: string) => flux.regarder(i).type === 'PONCTUATION' && flux.regarder(i).valeur === signe;
  const fin = apresLaParenthese(flux, 0);
  if (fin < 0 || motDeComparaison(flux.regarder(fin))) return false;
  let i = estLeMot(flux.regarder(1), 'non') ? 2 : 1;
  if (est(i, '(')) i = apresLaParenthese(flux, i);
  else {
    const premier = flux.regarder(i);
    if (premier.type !== 'BOOLEEN' && !estUnNom(premier)) return false;
    i++;
    while (est(i, '.') && estMot(flux.regarder(i + 1))) i += 2;
    if (est(i, '(')) i = apresLaParenthese(flux, i);
  }
  const lien = flux.regarder(i);
  if (lien.type !== 'MOT_CLE' || (lien.valeur !== 'et' && lien.valeur !== 'ou') || estLeMot(flux.regarder(i + 1), 'binaire')) return false;
  for (let j = i; j < fin; j++) if (estLeMot(flux.regarder(j), 'donne')) return false;
  return true;
}

/** « (n est egal a 32 et actif) » en tête d'une valeur : une condition ; pas « ("a" si n est egal a 1 sinon "b") » ni « (l dont n est egal a 1) ». */
function conditionEntreParentheses(flux: FluxTokens): boolean {
  if (!flux.verifier('PONCTUATION', '(')) return false;
  if (valeursJointes(flux)) return true;
  const fin = apresLaParenthese(flux, 0);
  if (fin < 0 || motDeComparaison(flux.regarder(fin))) return false;
  let compare = false;
  for (let i = 1; i < fin - 1; i++) {
    const token = flux.regarder(i);
    if (token.type === 'PONCTUATION' && (token.valeur === '(' || token.valeur === '[')) i = apresLaParenthese(flux, i) - 1;
    else if ((token.type === 'MOT_CLE' && token.valeur === 'si') || ['sinon', 'dont', 'donne'].some((mot) => estLeMot(token, mot))) return false;
    else if (motDeComparaison(token)) compare = true;
  }
  return compare;
}

/** Une comparaison, ou des comparaisons regroupées entre parenthèses. */
function analyserTermeDeTest(flux: FluxTokens): Test {
  // « si non (a contient q ou b contient q) : » : le contraire d'un groupe de comparaisons.
  if (estLeMot(flux.actuel(), 'non') && flux.regarder(1).type === 'PONCTUATION' && flux.regarder(1).valeur === '(') {
    const marque = flux.marque();
    flux.avancer();
    if (groupeDeComparaisons(flux)) {
      flux.avancer();
      const groupe = analyserTestCombine(flux);
      flux.attendre('PONCTUATION', ')', 'une parenthèse fermante )');
      return nierTest(groupe);
    }
    flux.revenir(marque);
  }
  if (!groupeDeComparaisons(flux)) return analyserComparaison(flux);
  flux.avancer();
  const test = analyserTestCombine(flux);
  flux.attendre('PONCTUATION', ')', 'une parenthèse fermante )');
  return test;
}

/** « a ou b et c » se lit « a ou (b et c) » : « et » lie plus fort, comme en logique. */
export function analyserTestCombine(flux: FluxTokens, continuer: () => boolean = () => true): Test {
  let test = analyserEt(flux, continuer);
  while (flux.verifier('MOT_CLE', 'ou') && continuer()) {
    const ligne = flux.avancer().ligne;
    test = { type: 'Combinaison', operateur: 'ou', gauche: test, droite: analyserEt(flux, continuer), ligne };
  }
  return test;
}

function analyserEt(flux: FluxTokens, continuer: () => boolean = () => true): Test {
  let test: Test = analyserTermeDeTest(flux);
  while (flux.verifier('MOT_CLE', 'et') && continuer()) {
    const ligne = flux.avancer().ligne;
    test = { type: 'Combinaison', operateur: 'et', gauche: test, droite: analyserTermeDeTest(flux), ligne };
  }
  return test;
}

function analyserComparaison(flux: FluxTokens): Comparaison {
  const persistance = analyserTestPersistance(flux);
  if (persistance) return persistance;
  const salon = analyserTestSalon(flux);
  if (salon) return salon;
  const voix = analyserTestVoix(flux, phrasesDeLaPersonne());
  if (voix) return voix;
  const etatReunion = analyserEtatReunion(flux);
  if (etatReunion) return etatReunion;
  const etatJeu = analyserComparaisonJeu(flux, analyserOperande);
  if (etatJeu) return etatJeu;
  // « si non actif : » : le contraire d'une valeur ; « si non prix est egal a 1 », « non minuscules de titre
  // contient q » : d'une comparaison, dont la valeur peut être calculée.
  if (estLeMot(flux.actuel(), 'non')) {
    flux.avancer();
    if (comparaisonSuit(flux, 0)) return nier(analyserComparaison(flux));
    const gauche = analyserOperande(flux);
    return { type: 'Comparaison', gauche, operateur: 'faux', seule: true, ligne: gauche.ligne };
  }
  // « utilisateur est connecte », « utilisateur est admin » : l'état de la
  // session, vrai ou faux. Une variable « utilisateur » se compare toujours.
  const etat = flux.regarder(2);
  if (
    estLeMot(flux.actuel(), 'utilisateur') &&
    flux.regarder(1).type === 'MOT_CLE' &&
    flux.regarder(1).valeur === 'est' &&
    (etat.type === 'IDENTIFIANT' || estLeMot(etat, 'connecte') || estLeMot(etat, 'admin') || (estLeMot(etat, 'pas') && (flux.regarder(3).type === 'IDENTIFIANT' || estLeMot(flux.regarder(3), 'connecte') || estLeMot(flux.regarder(3), 'admin'))))
  ) {
    // « utilisateur n'est pas connecte » : le contraire.
    const nie = estLeMot(etat, 'pas');
    const debut = flux.avancer();
    flux.avancer();
    if (nie) flux.avancer();
    const lu = flux.avancer();
    // « utilisateur est directeur » : un rôle déclaré dans le serveur (vérifié par l'analyse).
    const nomme = motDe(lu);
    const gauche: Expression = { type: 'EtatUtilisateur', etat: nomme === 'connecte' || nomme === 'admin' ? nomme : `role:${nomme}`, ligne: debut.ligne };
    return { type: 'Comparaison', gauche, operateur: nie ? 'faux' : 'vrai', ligne: debut.ligne };
  }

  // « mouvement est reduit » : la personne a demandé de réduire les animations ;
  // « mouvement n'est pas reduit » : le contraire (le « n' » est déjà sauté).
  const pas = estLeMot(flux.regarder(2), 'pas') ? 1 : 0;
  if (
    estLeMot(flux.actuel(), 'mouvement') &&
    flux.regarder(1).type === 'MOT_CLE' &&
    flux.regarder(1).valeur === 'est' &&
    estLeMot(flux.regarder(2 + pas), 'reduit')
  ) {
    const debut = flux.avancer();
    for (let i = 0; i < 2 + pas; i++) flux.avancer();
    return { type: 'Comparaison', gauche: { type: 'MouvementReduit', ligne: debut.ligne }, operateur: pas ? 'faux' : 'vrai', ligne: debut.ligne };
  }

  // « theme est sombre », « theme est clair » (et « theme n'est pas sombre ») : le thème affiché ;
  // « theme est automatique » : le thème suit celui du système.
  if (
    estLeMot(flux.actuel(), 'theme') &&
    flux.regarder(1).type === 'MOT_CLE' &&
    flux.regarder(1).valeur === 'est' &&
    (estLeMot(flux.regarder(2 + pas), 'sombre') || estLeMot(flux.regarder(2 + pas), 'clair') || estLeMot(flux.regarder(2 + pas), 'automatique'))
  ) {
    const debut = flux.avancer();
    for (let i = 0; i < 1 + pas; i++) flux.avancer();
    const mot = flux.avancer();
    if (estLeMot(mot, 'automatique')) return { type: 'Comparaison', gauche: { type: 'ThemeAutomatique', ligne: debut.ligne }, operateur: pas ? 'faux' : 'vrai', ligne: debut.ligne };
    const sombre = estLeMot(mot, 'sombre');
    return { type: 'Comparaison', gauche: { type: 'ThemeSombre', ligne: debut.ligne }, operateur: sombre !== Boolean(pas) ? 'vrai' : 'faux', ligne: debut.ligne };
  }

  // « hors ligne » : le serveur n'est plus atteint.
  if (estLeMot(flux.actuel(), 'hors') && estLeMot(flux.regarder(1), 'ligne')) {
    const debut = flux.avancer();
    flux.avancer();
    return { type: 'Comparaison', gauche: { type: 'HorsLigne', ligne: debut.ligne }, operateur: 'vrai', ligne: debut.ligne };
  }

  // « langue est automatique » : la personne n'a pas choisi, la langue suit celle de l'appareil.
  if (estLeMot(flux.actuel(), 'langue') && flux.regarder(1).type === 'MOT_CLE' && flux.regarder(1).valeur === 'est' && estLeMot(flux.regarder(2 + pas), 'automatique')) {
    const debut = flux.avancer();
    for (let i = 0; i < 2 + pas; i++) flux.avancer();
    return { type: 'Comparaison', gauche: { type: 'LangueAutomatique', ligne: debut.ligne }, operateur: pas ? 'faux' : 'vrai', ligne: debut.ligne };
  }

  const gauche = analyserOperande(flux);
  // « balle touche raquette » (jeux.ts).
  const collision = analyserCollision(flux, gauche, analyserFacteurSeul);
  if (collision) return collision;
  // « tant que vrai : », « si faux : » : une valeur écrite ne change jamais, ce n'est pas une condition.
  if (gauche.type === 'Booleen' && finDeCondition(flux.actuel())) {
    throw new ErreurSyntaxique(
      `« ${gauche.valeur ? 'vrai' : 'faux'} » seul n’est pas une condition : sa valeur ne change jamais (« tant que vrai » ne s’arrêterait pas). Comparez une variable, par exemple : compteur est inferieur a 10`,
      gauche.ligne,
    );
  }
  // « t correspond au motif "^[0-9]+$" » (« au » est un petit mot) : le texte suit le motif.
  if (estLeMot(flux.actuel(), 'correspond') && estLeMot(flux.regarder(1), 'motif')) {
    flux.avancer();
    flux.avancer();
    const correspond: Expression = { type: 'OperationGeneraliste', operation: 'correspond', arguments: [gauche, analyserOperande(flux)], ligne: gauche.ligne };
    return { type: 'Comparaison', gauche: correspond, operateur: 'vrai', seule: true, ligne: gauche.ligne };
  }
  // « produits a une suite » : il reste des fiches à lire sur le serveur.
  const aUneSuite = analyserAUneSuite(flux, gauche);
  if (aUneSuite) return aUneSuite;
  // « si actif : », « si p.actif et pret : » : une valeur seule vaut « est vrai » ; « si est_ferie(jour) : »,
  // « si le fichier "x" existe : », « si bouton est appuye : » (embarque.ts) et « si bit 3 de statut : » (binaire.ts) aussi.
  if ((gauche.type === 'Reference' || gauche.type === 'AccesChamp' || gauche.type === 'Appel' || gauche.type === 'ValeurBroche' || (gauche.type === 'ValeurRos' && gauche.lecture === 'aucune') || (gauche.type === 'OperationGeneraliste' && gauche.operation === 'bit') || (gauche.type === 'OperationSysteme' && gauche.operation === 'existe')) && finDeCondition(flux.actuel())) {
    return { type: 'Comparaison', gauche, operateur: 'vrai', seule: true, ligne: gauche.ligne };
  }
  if (estLeMot(flux.actuel(), 'attribut') && flux.regarder(1).type === 'CHAINE' && ["l'", 'a'].includes(flux.liaisonAvant()?.valeur ?? '')) {
    flux.avancer();
    const nom = analyserFacteurSeul(flux);
    return { type: 'Comparaison', gauche: operationXml('aAttributXml', [gauche, nom], gauche.ligne), operateur: 'vrai', ligne: gauche.ligne };
  }
  // « compte a la cle mot » : le dictionnaire a cette clé (« a » et « la » sont des petits mots, sautés).
  if (estLeMot(flux.actuel(), 'cle') && ['la', 'a'].includes(flux.liaisonAvant()?.valeur ?? '') && commenceUneValeurOuParenthese(flux.regarder(1))) {
    flux.avancer();
    const cle = analyserFacteurSeul(flux);
    return { type: 'Comparaison', gauche: { type: 'OperationGeneraliste', operation: 'aLaCle', arguments: [cle, gauche], ligne: gauche.ligne }, operateur: 'vrai', ligne: gauche.ligne };
  }
  // « adresse ne contient pas "@" », « nom ne commence pas par "A" », « fichier ne finit pas par ".pdf" ».
  if (neVerbe(flux, 0)) {
    flux.avancer();
    const verbe = flux.avancer().valeur;
    if (!estLeMot(flux.actuel(), 'pas')) throw new ErreurSyntaxique(`« ne ${verbe} » se finit par « pas » : si texte ne ${verbe} pas ${verbe === 'contient' ? '"b"' : 'par "b"'}`, gauche.ligne);
    flux.avancer();
    if (verbe !== 'contient') flux.attendre('MOT_CLE', 'par', `« par » après « ne ${verbe} pas »`);
    return nier({ type: 'Comparaison', gauche, operateur: verbe === 'contient' ? 'contient' : verbe === 'commence' ? 'commencePar' : 'finitPar', droite: analyserExpression(flux), ligne: gauche.ligne });
  }
  // « panier contient "Livre" », « nom contient "Liv" ».
  if (estLeMot(flux.actuel(), 'contient')) {
    flux.avancer();
    return { type: 'Comparaison', gauche, operateur: 'contient', droite: analyserExpression(flux), ligne: gauche.ligne };
  }
  // « nom commence par "Awa" », « nom finit par "Mbuyi" ».
  for (const [mot, operateur] of [['commence', 'commencePar'], ['finit', 'finitPar']] as const) {
    if (estLeMot(flux.actuel(), mot) && flux.regarder(1).type === 'MOT_CLE' && flux.regarder(1).valeur === 'par') {
      flux.avancer();
      flux.avancer();
      return { type: 'Comparaison', gauche, operateur, droite: analyserExpression(flux), ligne: gauche.ligne };
    }
  }
  flux.attendre('MOT_CLE', 'est', '« est » dans la comparaison');
  // « panier n'est pas vide » : le « n' » est un mot de liaison, déjà sauté ; « pas » retourne la comparaison.
  if (estLeMot(flux.actuel(), 'pas')) {
    flux.avancer();
    return nier(analyserApresEst(flux, gauche));
  }
  return analyserApresEst(flux, gauche);
}

/** Les opérateurs dont le contraire s'écrit directement (« n'est pas egal a » → « different »). */
const CONTRAIRES: Partial<Record<Comparaison['operateur'], Comparaison['operateur']>> = {
  egal: 'different',
  different: 'egal',
  vrai: 'faux',
  faux: 'vrai',
  superieur: 'inferieurOuEgal',
  inferieurOuEgal: 'superieur',
  inferieur: 'superieurOuEgal',
  superieurOuEgal: 'inferieur',
};

/** Le contraire d'une comparaison : l'opérateur contraire s'il existe, sinon une négation. */
/** Le contraire d'un test : « non (a et b) » vaut « non a ou non b ». */
function nierTest(test: Test): Test {
  if (test.type === 'Comparaison') return nier(test);
  return { ...test, operateur: test.operateur === 'et' ? 'ou' : 'et', gauche: nierTest(test.gauche), droite: nierTest(test.droite) };
}

function nier(comparaison: Comparaison): Comparaison {
  const contraire = CONTRAIRES[comparaison.operateur];
  return contraire ? { ...comparaison, operateur: contraire } : { ...comparaison, negation: true };
}

/** Ce qui suit « est » dans une comparaison. */
function analyserApresEst(flux: FluxTokens, gauche: Expression): Comparaison {
  const enLigne = analyserEnLigne(flux, gauche);
  if (enLigne) return enLigne;

  // « produits est en chargement », « est en erreur », « est introuvable » : l'état d'une requête.
  if (gauche.type === 'Reference') {
    const suite = flux.actuel();
    const enMot = estLeMot(suite, 'en') ? flux.regarder(1) : undefined;
    const etat = enMot && (estLeMot(enMot, 'chargement') || estLeMot(enMot, 'erreur')) ? motDe(enMot) : estLeMot(suite, 'introuvable') ? 'introuvable' : undefined;
    if (etat) {
      flux.avancer();
      if (enMot) flux.avancer();
      return {
        type: 'Comparaison',
        gauche: { type: 'EtatRequete', variable: gauche.nom, etat: etat as 'chargement' | 'erreur' | 'introuvable', ligne: gauche.ligne },
        operateur: 'vrai',
        ligne: gauche.ligne,
      };
    }
  }

  if (flux.accepter('MOT_CLE', 'vide')) {
    return { type: 'Comparaison', gauche, operateur: 'vide', ligne: gauche.ligne };
  }
  if (flux.accepter('MOT_CLE', 'vrai')) {
    return { type: 'Comparaison', gauche, operateur: 'vrai', ligne: gauche.ligne };
  }
  if (flux.accepter('MOT_CLE', 'faux')) {
    return { type: 'Comparaison', gauche, operateur: 'faux', ligne: gauche.ligne };
  }
  if (flux.accepter('MOT_CLE', 'rien')) {
    return { type: 'Comparaison', gauche, operateur: 'rien', ligne: gauche.ligne };
  }
  // « si langue est anglais » : le nom d'une langue se compare sans « égal à ».
  if (estMot(flux.actuel()) && langueDuMot(flux.actuel().original ?? flux.actuel().valeur)) {
    const langue = flux.avancer();
    return { type: 'Comparaison', gauche, operateur: 'egal', droite: { type: 'Reference', nom: langue.original ?? langue.valeur, ligne: langue.ligne }, ligne: gauche.ligne };
  }
  // « categorie est dans ["robes", "pagnes"] » : la valeur fait partie de la liste.
  if (flux.accepter('MOT_CLE', 'dans')) {
    return { type: 'Comparaison', gauche, operateur: 'dans', droite: analyserExpression(flux), ligne: gauche.ligne };
  }

  let operateur: Operateur;

  if (estLeMot(flux.actuel(), 'plus')) {
    flux.avancer();
    const grandeur = flux.actuel();
    if (!['grand', 'grande', 'grands', 'grandes', 'petit', 'petite', 'petits', 'petites'].some((mot) => estLeMot(grandeur, mot))) {
      throw new ErreurSyntaxique('après « est plus », écrivez « grand que » ou « petit que »', grandeur.ligne);
    }
    flux.avancer();
    const grand = normaliser(grandeur.original ?? grandeur.valeur).startsWith('grand');
    if (estLeMot(flux.actuel(), 'ou')) {
      flux.avancer();
      const egal = flux.actuel();
      if (!['egal', 'egale', 'egaux', 'egales'].some((mot) => estLeMot(egal, mot))) {
        throw new ErreurSyntaxique('après « plus grand ou », écrivez « égal à »', egal.ligne);
      }
      flux.avancer();
      operateur = grand ? 'superieurOuEgal' : 'inferieurOuEgal';
    } else {
      if (!estLeMot(flux.actuel(), 'que')) {
        throw new ErreurSyntaxique(`après « plus ${grand ? 'grand' : 'petit'} », écrivez « plus ${grand ? 'grand' : 'petit'} que »`, flux.actuel().ligne);
      }
      flux.avancer();
      operateur = grand ? 'superieur' : 'inferieur';
    }
  } else if (['different', 'differente', 'differents', 'differentes'].some((mot) => estLeMot(flux.actuel(), mot))) {
    flux.avancer();
    operateur = 'different';
  } else if (['equivalent', 'equivalente', 'equivalents', 'equivalentes'].some((mot) => estLeMot(flux.actuel(), mot))) {
    flux.avancer();
    operateur = 'equivalente';
  } else if (flux.accepter('MOT_CLE', 'egal')) {
    operateur = 'egal';
  } else if (flux.accepter('MOT_CLE', 'inferieur')) {
    operateur =
      flux.accepter('MOT_CLE', 'ou') && flux.accepter('MOT_CLE', 'egal')
        ? 'inferieurOuEgal'
        : 'inferieur';
  } else if (flux.accepter('MOT_CLE', 'superieur')) {
    operateur =
      flux.accepter('MOT_CLE', 'ou') && flux.accepter('MOT_CLE', 'egal')
        ? 'superieurOuEgal'
        : 'superieur';
  } else if (flux.verifier('CHAINE') || flux.verifier('NOMBRE') || (flux.verifier('IDENTIFIANT') && flux.regarder(1).valeur === '.')) {
    // « si m.status est "FINISHED" », « dont attributes.links.al est m.id » : une valeur se compare sans « égal à »,
    // comme dans un filtre du serveur.
    operateur = 'egal';
  } else {
    const token = flux.actuel();
    throw new ErreurSyntaxique(
      `comparaison inconnue après « est » : « ${token.valeur || token.type} ». Essayez « égal à », « différent de », « supérieur à », « inférieur à », « plus grand que » ou « plus petit que »`,
      token.ligne,
    );
  }

  const droite = analyserExpression(flux);
  return { type: 'Comparaison', gauche, operateur, droite, ligne: gauche.ligne };
}

/** Variable ou champ de formulaire (« champ "email" »). */
/** « code … : » est un bloc de code quand le lexer a recopié ses lignes (CODE_BRUT) juste après les deux-points. */
function estBlocDeCode(flux: FluxTokens): boolean {
  for (let decalage = 1; decalage <= 7; decalage++) {
    if (flux.regarder(decalage).valeur === ':') return flux.regarder(decalage + 2).type === 'CODE_BRUT' || flux.regarder(decalage + 1).type === 'CODE_BRUT';
  }
  return false;
}

/**
 * « ia "locale" sur l'appareil [avec le modele "modeles/petit.gguf"] [sinon sur le serveur] ».
 * Déclarée en haut du fichier ; les liaisons (« l' », « le ») sont déjà sautées par le lexer/flux.
 */
function analyserIaAppareil(flux: FluxTokens): DeclarationIaAppareil {
  const debut = flux.avancer();
  if (flux.actuel().type !== 'CHAINE') {
    throw new ErreurSyntaxique('une IA sur l’appareil porte un nom entre guillemets : ia "locale" sur l\'appareil.', debut.ligne);
  }
  const nom = flux.avancer().valeur;
  if (!estLeMot(flux.actuel(), 'sur') || !estLeMot(flux.regarder(1), 'appareil')) {
    throw new ErreurSyntaxique(`en haut du fichier, on déclare une IA sur l’appareil : ia "${nom}" sur l'appareil (une IA sur le serveur va dans le bloc « serveur »).`, debut.ligne);
  }
  flux.avancer();
  flux.avancer();
  let repliServeur = false;
  let modele: string | undefined;
  let moteur: DeclarationIaAppareil['moteur'] = 'systeme';
  for (;;) {
    if (flux.verifier('FIN_LIGNE') || flux.estFini()) break;
    if (estLeMot(flux.actuel(), 'sinon')) {
      if (repliServeur) throw new ErreurSyntaxique('« sinon sur le serveur » est déjà écrit sur cette ligne.', debut.ligne);
      flux.avancer();
      if (!estLeMot(flux.actuel(), 'sur') || !estLeMot(flux.regarder(1), 'serveur')) {
        throw new ErreurSyntaxique('après « sinon », on écrit : sinon sur le serveur.', debut.ligne);
      }
      flux.avancer();
      flux.avancer();
      repliServeur = true;
      continue;
    }
    if (estLeMot(flux.actuel(), 'avec') && estLeMot(flux.regarder(1), 'modele')) {
      if (modele !== undefined) throw new ErreurSyntaxique('« avec le modele » est écrit deux fois sur la même ligne.', debut.ligne);
      flux.avancer();
      flux.avancer();
      if (flux.actuel().type !== 'CHAINE') {
        throw new ErreurSyntaxique('« avec le modele » attend un chemin relatif entre guillemets : avec le modele "modeles/petit.gguf".', debut.ligne);
      }
      const chemin = flux.avancer().valeur.trim();
      const segments = chemin.split(/[\\/]/);
      if (
        chemin === ''
        || /^(?:https?|file):/i.test(chemin)
        || /^[/\\~]/.test(chemin)
        || /^[A-Za-z]:/.test(chemin)
        || segments.some((s) => s === '..' || s.includes('\0'))
      ) {
        throw new ErreurSyntaxique(`« avec le modele "${chemin}" » : indiquez un chemin relatif sans remonter de dossier (par exemple "modeles/petit.gguf") ; l'adresse et l'empreinte du fichier se règlent dans humalis.modeles.json.`, debut.ligne);
      }
      const min = chemin.toLowerCase();
      if (min.endsWith('.gguf')) moteur = 'gguf';
      else if (min.endsWith('.onnx')) moteur = 'onnx';
      else throw new ErreurSyntaxique(`« avec le modele "${chemin}" » : format non pris en charge. Utilisez un modèle .gguf (llama.cpp) ou .onnx (ONNX Runtime).`, debut.ligne);
      modele = chemin;
      continue;
    }
    throw new ErreurSyntaxique('suite inattendue après « sur l\'appareil » : on écrit « sinon sur le serveur » ou « avec le modele "modeles/petit.gguf" ».', debut.ligne);
  }
  return { type: 'IaAppareil', nom, moteur, ...(modele !== undefined ? { modele } : {}), repliServeur, ligne: debut.ligne };
}

/**
 * « demander a ia "…" dans reponse », dans une page ou sur le serveur (« a » est déjà sauté par le lexer).
 * « demander a ia "rapide" "…" dans reponse » : un texte suivi d'une autre valeur nomme l'IA. Après la question,
 * dans un ordre ou dans l'autre : « avec l'image photo » et « comme demande ».
 */
export function analyserDemandeIa(flux: FluxTokens): DemandeIa {
  const debut = flux.avancer();
  flux.avancer();
  const apres = flux.regarder(1);
  const nomme = flux.actuel().type === 'CHAINE' && (apres.type === 'CHAINE' || apres.type === 'NOMBRE' || ((apres.type === 'IDENTIFIANT' || apres.type === 'MOT_CLE') && !estLeMot(apres, 'dans') && !estLeMot(apres, 'comme') && !estLeMot(apres, 'avec')));
  const ia = nomme ? flux.avancer().valeur : undefined;
  const question = analyserOperande(flux);
  let comme: string | undefined;
  let image: Expression | undefined;
  for (;;) {
    if (comme === undefined && estLeMot(flux.actuel(), 'comme')) {
      flux.avancer();
      comme = flux.attendreNom('la donnée ou le type de la réponse : demander a ia "…" comme demande dans d').nom;
      continue;
    }
    if (image === undefined && estLeMot(flux.actuel(), 'avec') && estLeMot(flux.regarder(1), 'image')) {
      flux.avancer();
      flux.avancer();
      if (estLeMot(flux.actuel(), 'dans') || estLeMot(flux.actuel(), 'comme') || flux.actuel().type === 'FIN_LIGNE') throw new ErreurSyntaxique('on écrit : demander a ia "Que montre cette photo ?" avec l\'image photo dans reponse', debut.ligne);
      image = analyserOperande(flux);
      continue;
    }
    break;
  }
  if (!estLeMot(flux.actuel(), 'dans')) throw new ErreurSyntaxique(comme !== undefined ? 'on écrit : demander a ia "…" comme demande dans d' : 'on écrit : demander a ia "…" dans reponse', debut.ligne);
  flux.avancer();
  const variable = flux.attendreNom('la variable qui reçoit la réponse').nom;
  return { type: 'DemandeIa', ...(ia !== undefined ? { ia } : {}), question, ...(comme !== undefined ? { comme } : {}), ...(image !== undefined ? { image } : {}), variable, ligne: debut.ligne } satisfies DemandeIa;
}

/** « demander a agent "veilleur" "…" dans resume » dans une tâche planifiée du serveur. */
export function analyserDemandeAgent(flux: FluxTokens): DemandeAgent {
  const debut = flux.avancer();
  flux.avancer();
  const exemple = 'demander a agent "veilleur" "Résume les commandes en retard" dans resume';
  if (flux.actuel().type !== 'CHAINE') throw new ErreurSyntaxique(`on écrit : ${exemple}`, debut.ligne);
  const agent = flux.avancer().valeur;
  const question = analyserOperande(flux);
  if (!estLeMot(flux.actuel(), 'dans')) throw new ErreurSyntaxique(`on écrit : ${exemple}`, debut.ligne);
  flux.avancer();
  const variable = flux.attendreNom(`la variable qui reçoit la réponse : ${exemple}`).nom;
  return { type: 'DemandeAgent', agent, question, variable, ligne: debut.ligne };
}

/** « parler a agent "conseiller" champ "question" dans reponse » dans une page. */
export function analyserParlerAgent(flux: FluxTokens): ParlerAgent {
  const debut = flux.avancer();
  flux.avancer();
  const exemple = 'parler a agent "conseiller" champ "question" dans reponse';
  if (flux.actuel().type !== 'CHAINE') throw new ErreurSyntaxique(`on écrit : ${exemple}`, debut.ligne);
  const agent = flux.avancer().valeur;
  if (estLeMot(flux.actuel(), 'dans') || flux.verifier('FIN_LIGNE') || flux.estFini()) {
    throw new ErreurSyntaxique(`on écrit : ${exemple}`, debut.ligne);
  }
  const message = analyserOperande(flux);
  if (!estLeMot(flux.actuel(), 'dans')) throw new ErreurSyntaxique(`on écrit : ${exemple}`, debut.ligne);
  flux.avancer();
  const variable = flux.attendreNom(`la variable qui reçoit la réponse : ${exemple}`).nom;
  return { type: 'ParlerAgent', agent, message, variable, ligne: debut.ligne };
}

/** « classer … parmi [ » en tête de ligne : « classer » reste un nom ailleurs. */
export function estClassementIa(flux: FluxTokens): boolean {
  if (!estLeMot(flux.actuel(), 'classer')) return false;
  for (let i = 1; i < 40; i++) {
    const t = flux.regarder(i);
    if (t.type === 'FIN_LIGNE' || t.type === 'FIN_FICHIER') return false;
    if (estLeMot(t, 'parmi')) return true;
  }
  return false;
}

/** « classer avis.texte parmi ["content", "neutre", "mecontent"] dans humeur ». */
export function analyserClassementIa(flux: FluxTokens): ClassementIa {
  const exemple = 'classer avis.texte parmi ["content", "neutre", "mecontent"] dans humeur';
  const debut = flux.avancer();
  const valeur = analyserOperande(flux);
  if (!estLeMot(flux.actuel(), 'parmi')) throw new ErreurSyntaxique(`on écrit : ${exemple}`, debut.ligne);
  flux.avancer();
  flux.attendre('PONCTUATION', '[', `la liste des étiquettes entre crochets : ${exemple}`);
  const etiquettes: string[] = [];
  while (!flux.verifier('PONCTUATION', ']')) {
    const jeton = flux.actuel();
    if (jeton.type !== 'CHAINE' || jeton.parties?.some((p) => p.type !== 'texte')) throw new ErreurSyntaxique(`les étiquettes s’écrivent entre guillemets, sans valeur insérée : ${exemple}`, debut.ligne);
    etiquettes.push(flux.avancer().valeur);
    if (!flux.accepter('PONCTUATION', ',') && !flux.verifier('PONCTUATION', ']')) throw new ErreurSyntaxique(`les étiquettes se séparent par des virgules : ${exemple}`, debut.ligne);
  }
  flux.avancer();
  if (!estLeMot(flux.actuel(), 'dans')) throw new ErreurSyntaxique(`« dans » et le nom de la variable qui reçoit l’étiquette : ${exemple}`, debut.ligne);
  flux.avancer();
  const variable = flux.attendreNom(`la variable qui reçoit l’étiquette : ${exemple}`).nom;
  return { type: 'ClassementIa', valeur, etiquettes, variable, ligne: debut.ligne };
}

/** « transcrire … » en tête de ligne ; « transcrire(…) » reste l'appel d'une fonction de ce nom. */
export function estTranscription(flux: FluxTokens): boolean {
  return estLeMot(flux.actuel(), 'transcrire') && flux.regarder(1).valeur !== '(' && flux.regarder(1).valeur !== '=';
}

/** « lire a voix haute … » en tête de ligne (« a » est sauté par le lexer). */
export function estLectureVoix(flux: FluxTokens): boolean {
  return estLeMot(flux.actuel(), 'lire') && estLeMot(flux.regarder(1), 'voix');
}

export const EXEMPLE_TRANSCRIPTION = 'transcrire note dans texte_dit';
export const EXEMPLE_LECTURE_VOIX = 'lire a voix haute texte_dit';

/** « transcrire note dans texte_dit » : le son, puis la variable qui reçoit le texte. */
export function analyserTranscription(flux: FluxTokens): Transcription {
  const refus = `on écrit : ${EXEMPLE_TRANSCRIPTION} (le son enregistré, puis la variable qui reçoit le texte).`;
  const debut = flux.avancer();
  if (estLeMot(flux.actuel(), 'dans') || flux.verifier('FIN_LIGNE') || flux.estFini()) throw new ErreurSyntaxique(refus, debut.ligne);
  const audio = analyserOperande(flux);
  if (!estLeMot(flux.actuel(), 'dans')) throw new ErreurSyntaxique(refus, debut.ligne);
  flux.avancer();
  if (!estUnNom(flux.actuel())) throw new ErreurSyntaxique(refus, debut.ligne);
  const variable = flux.attendreNom(refus).nom;
  return { type: 'Transcription', audio, variable, ligne: debut.ligne };
}

/** « lire a voix haute texte_dit » : le texte lu par les voix du système. */
export function analyserLectureVoix(flux: FluxTokens): LectureVoix {
  const refus = `on écrit : ${EXEMPLE_LECTURE_VOIX} (le texte à lire vient après « haute »).`;
  const debut = flux.avancer();
  flux.avancer();
  if (!estLeMot(flux.actuel(), 'haute')) throw new ErreurSyntaxique(refus, debut.ligne);
  flux.avancer();
  if (flux.verifier('FIN_LIGNE') || flux.estFini()) throw new ErreurSyntaxique(refus, debut.ligne);
  return { type: 'LectureVoix', texte: analyserOperande(flux), ligne: debut.ligne };
}

export function analyserOperande(flux: FluxTokens): Expression {
  if (flux.verifier('MOT_CLE', 'champ') && flux.regarder(1).type === 'CHAINE') {
    const debut = flux.avancer();
    const nom = flux.attendre('CHAINE', undefined, 'le nom du champ entre guillemets');
    return { type: 'Champ', nom: nom.valeur, ligne: debut.ligne };
  }
  return analyserExpression(flux);
}

function analyserEvenement(flux: FluxTokens): Evenement {
  const debut = flux.avancer();

  let genre: GenreEvenement;
  let cible: string | undefined;

  // « quand l'ordre de taches change » : après un déplacement dans la liste.
  if (estEvenementOrdre(flux)) {
    const suite = lireEvenementOrdre(flux);
    flux.attendre('PONCTUATION', ':', "deux-points à la fin de l'événement");
    return { type: 'Evenement', ...suite, corps: analyserBloc(flux), ligne: debut.ligne };
  }
  // « quand la fenetre "…" se ferme » : après chaque fermeture de la fenêtre.
  if (estEvenementFenetre(flux)) {
    const suite = lireEvenementFenetre(flux);
    flux.attendre('PONCTUATION', ':', "deux-points à la fin de l'événement");
    return { type: 'Evenement', ...suite, corps: analyserBloc(flux), ligne: debut.ligne };
  }
  // « quand la vue web "service" change d'adresse » : après chaque page ouverte dans la vue web.
  if (estEvenementVueWeb(flux)) {
    const suite = lireEvenementVueWeb(flux);
    flux.attendre('PONCTUATION', ':', "deux-points à la fin de l'événement");
    return { type: 'Evenement', ...suite, corps: analyserBloc(flux), ligne: debut.ligne };
  }

  // « quand un evenement "tour" arrive : » : un événement du salon (salons.ts).
  const evenementSalon = lireEvenementSalon(flux);
  if (evenementSalon !== undefined) {
    flux.attendre('PONCTUATION', ':', "deux-points à la fin de l'événement : quand un evenement \"tour\" arrive :");
    return { type: 'Evenement', genre: 'evenementSalon', cible: evenementSalon, corps: analyserBloc(flux), ligne: debut.ligne };
  }
  if (flux.accepter('MOT_CLE', 'utilisateur')) {
    // « appuie sur "controle+k" », « ecrit dans "…" », « arrete d'ecrire dans "…" », « arrive en bas de "…" ».
    const suite = lireEvenementUtilisateur(flux, OUTILS);
    if (suite) {
      flux.attendre('PONCTUATION', ':', "deux-points à la fin de l'événement");
      const corps = analyserBloc(flux);
      // « colle un fichier dans "…" dans piece » : la variable reçoit le fichier avant tout le reste.
      if (suite.genre === 'collage') corps.unshift({ type: 'FichierColle', variable: suite.variable!, ligne: debut.ligne });
      return { type: 'Evenement', ...suite, corps, ligne: debut.ligne };
    }
    if (flux.accepter('MOT_CLE', 'clique')) {
      genre = 'clic';
      // « clique sur X » : la préposition fait partie de la tournure.
      flux.attendre('MOT_CLE', 'sur', '« sur » suivi de la cible');
    } else if (flux.accepter('MOT_CLE', 'survole')) {
      // « survole X » : verbe transitif direct, pas de préposition.
      genre = 'survol';
    } else {
      const token = flux.actuel();
      throw new ErreurSyntaxique(
        `action utilisateur inconnue : « ${token.valeur || token.type} »`,
        token.ligne,
      );
    }
    cible = flux.attendre('CHAINE', undefined, 'la cible entre guillemets').valeur;
  } else if (flux.accepter('MOT_CLE', 'page')) {
    flux.attendre('MOT_CLE', 'charge', '« se charge » après « la page »');
    genre = 'chargement';
  } else if (flux.accepter('MOT_CLE', 'formulaire')) {
    cible = flux.attendre('CHAINE', undefined, 'le nom du formulaire').valeur;
    flux.attendre('MOT_CLE', 'est', '« est soumis » après le nom du formulaire');
    flux.attendre('MOT_CLE', 'soumis', '« soumis »');
    genre = 'soumission';
  } else {
    const token = flux.actuel();
    throw new ErreurSyntaxique(
      `événement inconnu après « quand » : « ${token.valeur || token.type} »`,
      token.ligne,
    );
  }

  flux.attendre('PONCTUATION', ':', "deux-points à la fin de l'événement");
  const corps = analyserBloc(flux);

  return { type: 'Evenement', genre, cible, corps, ligne: debut.ligne };
}

function analyserBoucle(flux: FluxTokens): Boucle {
  const debut = flux.avancer();
  flux.attendre('MOT_CLE', 'chaque', '« chaque » après « pour »');
  const { nom: variable } = flux.attendreNom('le nom de la variable de boucle');
  // « pour chaque n de 1 a 3 : » (« de » et « a » sont des petits mots écartés) : les entiers de 1 à 3.
  const liste = flux.liaisonA(0)?.valeur === 'de' && !flux.verifier('MOT_CLE', 'dans') ? analyserIntervalle(flux) : (flux.attendre('MOT_CLE', 'dans', '« dans » suivi de la liste à parcourir, ou « de 1 a 3 »'), analyserExpression(flux));
  // « avec deplacement » : chaque élément peut être pris et déplacé. « avec animation » : les lignes glissent quand la liste change.
  let deplacement = false;
  let animation = false;
  if (flux.verifier('MOT_CLE', 'avec') && (estLeMot(flux.regarder(1), 'deplacement') || estLeMot(flux.regarder(1), 'animation'))) {
    flux.avancer();
    for (;;) {
      if (estLeMot(flux.regarder(0), 'deplacement')) deplacement = true;
      else if (estLeMot(flux.regarder(0), 'animation')) animation = true;
      else break;
      flux.avancer();
      if (!flux.verifier('MOT_CLE', 'et')) break;
      flux.avancer();
    }
  }
  flux.attendre('PONCTUATION', ':', 'deux-points à la fin de la boucle');
  const corps = analyserBloc(flux);

  return {
    type: 'Boucle',
    variable,
    liste,
    ...(deplacement ? { deplacement } : {}),
    ...(animation ? { animation } : {}),
    corps,
    ligne: debut.ligne,
  };
}

/** « de 1 a 3 », « de avant a apres - 1 » (le « de » est déjà écarté) : le début, puis la fin après « a ». */
export function analyserIntervalle(flux: FluxTokens): Expression {
  const ligne = flux.actuel().ligne;
  const debut = analyserExpression(flux);
  if (flux.liaisonA(0)?.valeur !== 'a' && !estLeMot(flux.actuel(), 'a')) throw new ErreurSyntaxique('on écrit : pour chaque n de 1 a 3 : (le début, « a », puis la fin)', ligne);
  if (estLeMot(flux.actuel(), 'a')) flux.avancer();
  return { type: 'Intervalle', debut, fin: analyserExpression(flux), ligne };
}

/** Un calcul : des termes séparés par + ou -, de gauche à droite. */
export function analyserExpression(flux: FluxTokens): Expression {
  // « statut et binaire 0x08 », « 1 decale de 4 a gauche » (binaire.ts) : après le calcul.
  let gauche = analyserSomme(flux);
  for (let suite = operationBinaire(flux, gauche, analyserSomme); suite; suite = operationBinaire(flux, gauche, analyserSomme)) gauche = suite;
  return gauche;
}

/** Des termes séparés par + et -. */
function analyserSomme(flux: FluxTokens): Expression {
  let gauche = analyserTerme(flux);
  while (flux.verifier('PONCTUATION', '+') || flux.verifier('PONCTUATION', '-')) {
    const operateur = flux.avancer().valeur as OperateurCalcul;
    const droite = analyserTerme(flux);
    gauche = { type: 'Calcul', operateur, gauche, droite, ligne: gauche.ligne };
  }
  return gauche;
}

/** Des facteurs séparés par * ou / : ils passent avant + et -. */
function analyserTerme(flux: FluxTokens): Expression {
  let gauche = analyserFacteur(flux);
  while (flux.verifier('PONCTUATION', '*') || flux.verifier('PONCTUATION', '/')) {
    const operateur = flux.avancer().valeur as OperateurCalcul;
    const droite = analyserFacteur(flux);
    gauche = { type: 'Calcul', operateur, gauche, droite, ligne: gauche.ligne };
  }
  return gauche;
}

/**
 * Après « plus » ou « moins », la place du mot qui suit la quantité : un nombre ou un nom, un champ (« conge.jours »),
 * un appel (« delai(x) ») ou un calcul entre parenthèses (« (delai + 1) »).
 */
function finDeLaQuantite(flux: FluxTokens): number {
  const est = (i: number, signe: string) => flux.regarder(i).type === 'PONCTUATION' && flux.regarder(i).valeur === signe;
  const apresParenthese = (i: number): number => {
    for (let ouvertes = 0; !['FIN_LIGNE', 'FIN_FICHIER'].includes(flux.regarder(i).type); i++) {
      if (est(i, '(')) ouvertes++;
      else if (est(i, ')') && --ouvertes === 0) return i + 1;
    }
    return i;
  };
  if (est(1, '(')) return apresParenthese(1);
  let i = 2;
  while (est(i, '.')) {
    if (liaisonChampLe(flux, i)) i += 1;
    else if (estMot(flux.regarder(i + 1))) i += 2;
    else break;
  }
  return estMot(flux.regarder(1)) && est(i, '(') ? apresParenthese(i) : i;
}

/**
 * Une valeur, suivie au besoin d'un décalage de date : « aujourd'hui plus 3 jours », « livraison moins 1 semaine ». En heures ou en
 * minutes, c'est un moment précis : « maintenant moins 1 heure ».
 */
function analyserFacteur(flux: FluxTokens): Expression {
  const valeur = analyserFacteurSeul(flux);
  const signe = estLeMot(flux.actuel(), 'plus') ? 1 : estLeMot(flux.actuel(), 'moins') ? -1 : 0;
  const unite = signe ? flux.regarder(finDeLaQuantite(flux)) : flux.regarder(2);
  const UNITES: Record<string, UniteDeDate> = { jour: 'jours', jours: 'jours', semaine: 'semaines', semaines: 'semaines', mois: 'mois', heure: 'heures', heures: 'heures', minute: 'minutes', minutes: 'minutes' };
  const lue = estMot(unite) ? UNITES[normaliser(unite.original ?? unite.valeur)] : undefined;
  if (!signe || !(commenceUneValeur(flux.regarder(1)) || flux.regarder(1).valeur === '(') || !lue) return valeur;
  flux.avancer();
  const lu = analyserFacteurSeul(flux);
  // « 1 heure » se lit d'abord comme une mesure, son unité comprise.
  const duree = lue === 'heures' || lue === 'minutes' ? dureeDeMesure(lu) : undefined;
  if (!duree) flux.avancer();
  const nombre = duree?.valeur ?? lu;
  return { type: 'DateDecalee', date: valeur, nombre, unite: lue, signe: signe as 1 | -1, ligne: valeur.ligne };
}

/** Une unité écrite à la place d'un type : « degres celsius », « metres par seconde » ; sinon undefined (rien n'est lu). */
function uniteEcriteDansUnType(flux: FluxTokens): string | undefined {
  const t = flux.actuel();
  const ligne = t.ligne;
  const motUnite = (x: Token) => (estMot(x) && x.ligne === ligne ? uniteDeMesure(x.original ?? x.valeur) : undefined);
  if (!motUnite(t)) return undefined;
  // « (octets) » seul est le type des données binaires ; « (kilooctets) » ou « (octets par seconde) » restent des unités.
  if (estLeMot(t, 'octets') && !estLeMot(flux.regarder(1), 'par')) return undefined;
  const lue = (): string => {
    const x = flux.actuel();
    const second = flux.regarder(1);
    const deux = estMot(second) && second.ligne === ligne ? uniteEnDeuxMots(x.original ?? x.valeur, second.original ?? second.valeur) : undefined;
    const seule = motUnite(x)!;
    flux.avancer();
    if (deux) flux.avancer();
    return (deux ?? seule).mot;
  };
  let unite = lue();
  while (estLeMot(flux.actuel(), 'par') && motUnite(flux.regarder(1))) {
    flux.avancer();
    unite += ` par ${lue()}`;
  }
  return unite;
}

/**
 * « 100 metres », « 30 degres » : un nombre suivi d'une unité de mesure ; sinon le nombre seul. Aussi
 * « 21 degres celsius » (deux mots), « 65 % » et « 3000 tours par minute » (une unité composée).
 */
function mesureOuNombre(flux: FluxTokens, ecriture: string, ligne: number): Expression {
  const valeur = Number(ecriture);
  const motUnite = (t: Token) => ((t.type === 'IDENTIFIANT' || t.type === 'MOT_CLE') && t.ligne === ligne ? uniteDeMesure(t.original ?? t.valeur) : undefined);
  const suivant = flux.actuel();
  if (suivant.type === 'PONCTUATION' && suivant.valeur === '%' && suivant.ligne === ligne) {
    flux.avancer();
    return { type: 'Mesure', valeur, unite: 'pourcent', ligne };
  }
  const lue = (): string | undefined => {
    const t = flux.actuel();
    const seule = motUnite(t);
    if (!seule) return undefined;
    const second = flux.regarder(1);
    const deux = second.ligne === ligne && estMot(second) ? uniteEnDeuxMots(t.original ?? t.valeur, second.original ?? second.valeur) : undefined;
    flux.avancer();
    if (deux) flux.avancer();
    return (deux ?? seule).mot;
  };
  const premiere = lue();
  // Sans unité : le nombre garde son écriture (« 0,10 »), qu'un décimal exact relit sans passer par un flottant.
  if (!premiere) return { type: 'Nombre', valeur, ecriture, ligne };
  let unite = premiere;
  // « metres par seconde », « tours par minute » : « par » suivi d'une unité.
  while (estLeMot(flux.actuel(), 'par') && flux.actuel().ligne === ligne && motUnite(flux.regarder(1))) {
    flux.avancer();
    unite += ` par ${lue()!}`;
  }
  return { type: 'Mesure', valeur, unite, ligne };
}

/** « attendre 2 secondes » : une durée lue comme une mesure redevient un nombre et son unité de durée. */
export function dureeDeMesure(valeur: Expression): { valeur: Expression; unite: 'milliseconde' | 'seconde' | 'minute' | 'heure' } | undefined {
  if (valeur.type !== 'Mesure' || !['milliseconde', 'seconde', 'minute', 'heure'].includes(valeur.unite)) return undefined;
  return { valeur: { type: 'Nombre', valeur: valeur.valeur, ligne: valeur.ligne }, unite: valeur.unite as 'milliseconde' | 'seconde' | 'minute' | 'heure' };
}

/** Plus que 0 pendant la lecture du nombre de « liste de n fois v » : son « fois » n'est pas un produit de matrices. */
let lectureDuNombreDeFois = 0;

export function analyserFacteurSeul(flux: FluxTokens): Expression {
  const token = flux.actuel();

  // L'embarqué : « bouton est appuye », « tension de sonde », « liste de nombres de 60 au plus » (embarque.ts) ;
  // « non binaire x », « bit 3 de x », « entier de brut 1 a 2, poids fort d'abord » (binaire.ts).
  const carte = lireValeurEmbarque(flux) ?? lireValeurBinaire(flux);
  if (carte) return carte;

  const tempsReel = analyserValeurTempsReel(flux);
  if (tempsReel) return tempsReel;
  // « l'experience "connexion" » : la variante tirée (experiences.ts).
  const experience = analyserValeurExperience(flux);
  if (experience) return experience;
  const persistance = analyserValeurPersistance(flux);
  if (persistance) return persistance;
  const salon = analyserValeurSalon(flux);
  if (salon) return salon;
  const valeurJeu = analyserValeurJeu(flux, analyserExpression);
  if (valeurJeu) return valeurJeu;
  // Les tableaux de données : « lire tableau "ventes.csv" », « resume de ventes : », « joindre a et b par c »… (tableaux.ts).
  const tableau = analyserValeurTableau(flux, OUTILS_TABLEAU);
  if (tableau) return tableau;
  // L'optimisation mathématique : « optimiser : », « resoudre fichier modele "…" » (optim.ts).
  const optim = analyserValeurOptim(flux, OUTILS_TABLEAU);
  if (optim) return optim;
  // Le calcul symbolique exact : « lire formule "…" », « en latex de … », « constante e », « infini » (symbolique.ts).
  const symbolique = analyserValeurSymbolique(flux, OUTILS_TABLEAU);
  if (symbolique) return symbolique;

  // « champ "Confirme" » partout où une valeur est attendue : à droite d'une comparaison,
  // dans « avec telephone = champ "Téléphone" », dans un calcul.
  if (flux.verifier('MOT_CLE', 'champ') && flux.regarder(1).type === 'CHAINE') {
    flux.avancer();
    const nom = flux.attendre('CHAINE', undefined, 'le nom du champ entre guillemets');
    return { type: 'Champ', nom: nom.valeur, ligne: token.ligne };
  }

  // « aujourd'hui » (le lexer lit « aujourd ' hui ») et « maintenant », seuls à leur place.
  if (estLeMot(token, 'aujourdhui') || (estLeMot(token, 'aujourd') && flux.regarder(1).valeur === "'" && estLeMot(flux.regarder(2), 'hui'))) {
    flux.avancer();
    if (estLeMot(token, 'aujourd')) {
      flux.avancer();
      flux.avancer();
    }
    return { type: 'DateDuJour', maintenant: false, ligne: token.ligne };
  }
  if (estLeMot(token, 'maintenant') && ((!estUnNom(flux.regarder(1)) && flux.regarder(1).valeur !== '=') || flux.liaisonA(1)?.valeur === 'a' || estLeMot(flux.regarder(1), 'plus') || estLeMot(flux.regarder(1), 'moins'))) {
    flux.avancer();
    return { type: 'DateDuJour', maintenant: true, ligne: token.ligne };
  }
  // « jours entre debut et fin ».
  if (estLeMot(token, 'jours') && estLeMot(flux.regarder(1), 'entre')) {
    flux.avancer();
    flux.avancer();
    const debut = analyserFacteurSeul(flux);
    flux.attendre('MOT_CLE', 'et', '« et » entre les deux dates (jours entre debut et fin)');
    return { type: 'JoursEntre', debut, fin: analyserFacteurSeul(flux), ligne: token.ligne };
  }

  // « (n donne n * 2) », « (a et b donne a + b) » : une fonction sans nom.
  const anonyme = analyserFonctionAnonyme(flux);
  if (anonyme) return analyserSurCarteGraphique(flux, anonyme);

  if (flux.accepter('PONCTUATION', '(')) {
    const lu = analyserExpression(flux);
    // « ("soleil" si theme est sombre sinon "lune") » : la valeur au choix, entre parenthèses partout où va une valeur.
    const premier = flux.verifier('MOT_CLE', 'si') ? lireValeurAuChoix(flux, lu) : lu;
    const expression: Expression = flux.verifier('PONCTUATION', ',')
      ? { type: 'Fiche', tuple: true, champs: lireVirgules(flux, () => analyserExpression(flux), premier)
          .map((valeur, i) => ({ nom: `element_${i + 1}`, valeur, ligne: valeur.ligne })), ligne: token.ligne }
      : (flux.attendre('PONCTUATION', ')', 'une parenthèse fermante )'), premier);
    // « (element 1 de comptes).deposer(5) », « (element 1 de comptes).solde » : une méthode ou un champ de la valeur entre parenthèses.
    if (flux.verifier('PONCTUATION', '.') && (liaisonChampLe(flux) || estMot(flux.regarder(1)))) return suiteDePoints(flux, expression, token.ligne);
    // « (ventes dont …) avec colonne total = … », « (…) sans manquants » : les phrases qui suivent un tableau (tableaux.ts).
    let suivie = expression;
    for (let suite = suiteTableau(flux, suivie, OUTILS_TABLEAU); suite; suite = suiteTableau(flux, suivie, OUTILS_TABLEAU)) suivie = suite;
    return suivie;
  }

  // « -3 », ou « -prix », qui se lit 0 - prix.
  if (flux.accepter('PONCTUATION', '-')) {
    const suite = flux.actuel();
    if (suite.type === 'NOMBRE') {
      flux.avancer();
      return mesureOuNombre(flux, '-' + suite.valeur, suite.ligne);
    }
    return {
      type: 'Calcul',
      operateur: '-',
      gauche: { type: 'Nombre', valeur: 0, ligne: token.ligne },
      droite: analyserFacteur(flux),
      ligne: token.ligne,
    };
  }

  // « element 3 de nombres », « element (i + 1) de nombres », « liste de 10 fois 0 », « racine de x »,
  // « reste de a par b », « quotient de a par b ». Lus seulement s'ils sont écrits en entier : sinon, le mot reste un nom.
  const operationDeNombres = analyserExpressionVision(flux, analyserFacteurSeul, analyserFacteur, analyserExpression) ?? analyserExpressionXml(flux, analyserFacteurSeul) ?? analyserOperationDeNombres(flux) ?? analyserOperationGeneraliste(flux);
  if (operationDeNombres) return operationDeNombres;

  // « moyenne de notes », « somme de panier.prix » : « de » est déjà écarté.
  for (const operation of ['moyenne', 'somme', 'minimum', 'maximum'] as const) {
    // « somme de (transformer l avec f) » : une valeur entre parenthèses aussi ; « moyenne(10, 4) », collé, reste
    // l'appel d'une fonction écrite par l'auteur.
    const suivant = flux.regarder(1);
    const colle = suivant.type === 'PONCTUATION' && suivant.valeur === '(' && suivant.colonne === token.colonne + (token.original ?? token.valeur).length;
    // « somme - 2 », sans « de », lit une variable nommée « somme ».
    if (estLeMot(token, operation) && flux.liaisonA(1)?.valeur === 'de' && commenceUneValeurOuParenthese(suivant) && !colle) {
      flux.avancer();
      return { type: 'Agregat', operation, liste: analyserFacteur(flux), ligne: token.ligne };
    }
  }
  // « arrondi de x », « arrondi de x a 2 chiffres » (« a » est un petit mot écarté), « arrondi de (a - b) ».
  const apresArrondi = flux.regarder(1);
  if (estLeMot(token, 'arrondi') && (commenceUneValeur(apresArrondi) || (flux.liaisonA(1)?.valeur === 'de' && commenceUneValeurOuParenthese(apresArrondi)))) {
    flux.avancer();
    const valeur = analyserFacteur(flux);
    if (flux.verifier('NOMBRE') && estLeMot(flux.regarder(1), 'chiffres')) {
      const chiffres = Number(flux.avancer().valeur);
      flux.avancer();
      return { type: 'Arrondi', valeur, chiffres, ligne: token.ligne };
    }
    return { type: 'Arrondi', valeur, ligne: token.ligne };
  }
  // « hasard entre 1 et 6 ».
  if (estLeMot(token, 'hasard') && estLeMot(flux.regarder(1), 'entre')) {
    flux.avancer();
    flux.avancer();
    const minimum = analyserFacteur(flux);
    flux.attendre('MOT_CLE', 'et', '« et » entre les deux bornes (hasard entre 1 et 6)');
    const maximum = analyserFacteur(flux);
    // « hasard entre 1 et 6 avec la graine 42 » : la même suite à chaque lancement (« la » est un petit mot).
    if (flux.verifier('MOT_CLE', 'avec') && estLeMot(flux.regarder(1), 'graine')) {
      flux.avancer();
      flux.avancer();
      return { type: 'OperationGeneraliste', operation: 'hasardGraine', arguments: [minimum, maximum, analyserFacteur(flux)], ligne: token.ligne };
    }
    return { type: 'Hasard', minimum, maximum, ligne: token.ligne };
  }

  // « nombre de panier » : « de » est déjà écarté, il reste « nombre panier ». « nombre de (cles de d) » : « de » puis
  // une valeur entre parenthèses, et non l'appel d'une fonction « nombre ».
  if (flux.verifier('MOT_CLE', 'nombre') && (estUnNom(flux.regarder(1)) || (flux.regarder(1).valeur === '(' && flux.regarder(1).type === 'PONCTUATION' && flux.liaisonA(1)?.valeur === 'de'))) {
    flux.avancer();
    return { type: 'Compte', liste: analyserFacteur(flux), ligne: token.ligne };
  }

  // Le serveur : « sans balises de m.description », « simplifie de titre », « jour de l'horodatage p.airingAt »,
  // « le fichier "requetes/catalogue.graphql" » (« de », « l' » et « le » sont déjà écartés).
  if (estLeMot(token, 'sans') && estLeMot(flux.regarder(1), 'balises') && commenceUneValeur(flux.regarder(2))) {
    flux.avancer();
    flux.avancer();
    return { type: 'TexteServeur', operation: 'sansBalises', valeur: analyserFacteur(flux), ligne: token.ligne };
  }
  if (estLeMot(token, 'simplifie') && flux.liaisonA(1)?.valeur === 'de' && commenceUneValeur(flux.regarder(1))) {
    flux.avancer();
    return { type: 'TexteServeur', operation: 'simplifie', valeur: analyserFacteur(flux), ligne: token.ligne };
  }
  if ((estLeMot(token, 'jour') || estLeMot(token, 'heure')) && estLeMot(flux.regarder(1), 'horodatage') && commenceUneValeur(flux.regarder(2))) {
    flux.avancer();
    flux.avancer();
    return { type: 'Horodatage', partie: estLeMot(token, 'jour') ? 'jour' : 'heure', valeur: analyserFacteur(flux), ligne: token.ligne };
  }
  // « derniere lecture » : l'instant de la dernière lecture réussie du serveur.
  if (estLeMot(token, 'derniere') && estLeMot(flux.regarder(1), 'lecture')) {
    flux.avancer();
    flux.avancer();
    return { type: 'DerniereLecture', ligne: token.ligne };
  }
  if (estLeMot(token, 'fuseau') && estLeMot(flux.regarder(1), 'horaire')) {
    flux.avancer();
    flux.avancer();
    return { type: 'OperationGeneraliste', operation: 'fuseauHoraire', arguments: [], ligne: token.ligne };
  }
  if (estLeMot(token, 'date') && estLeMot(flux.regarder(1), 'et') && estLeMot(flux.regarder(2), 'heure') &&
      commenceUneValeurOuParenthese(flux.regarder(3))) {
    flux.avancer();
    flux.avancer();
    flux.avancer();
    const date = analyserFacteurSeul(flux);
    if (!flux.accepterLiaison('a')) throw new ErreurSyntaxique('écrivez « date et heure "2026-12-15 09:30" a "Europe/Paris" » avec le fuseau après « a ».', token.ligne);
    return { type: 'OperationGeneraliste', operation: 'dateEtHeure', arguments: [date, analyserFacteurSeul(flux)], ligne: token.ligne };
  }
  if (estLeMot(token, 'heure') && flux.liaisonA(1)?.valeur === 'de' && commenceUneValeurOuParenthese(flux.regarder(1))) {
    flux.avancer();
    const instant = analyserFacteurSeul(flux);
    if (flux.accepterLiaison('a')) {
      return { type: 'OperationGeneraliste', operation: 'heureDansFuseau', arguments: [instant, analyserFacteurSeul(flux)], ligne: token.ligne };
    }
    return { type: 'OperationGeneraliste', operation: 'heureLocale', arguments: [instant], ligne: token.ligne };
  }
  // « lignes du fichier "gros.csv" » : une suite de textes, lue une ligne à la fois.
  if (estLeMot(token, 'lignes') && estLeMot(flux.regarder(1), 'fichier') && commenceUneValeurOuParenthese(flux.regarder(2))) {
    flux.avancer();
    flux.avancer();
    return { type: 'OperationSysteme', operation: 'lignes', argument: analyserFacteurSeul(flux), ligne: token.ligne };
  }
  // Dans un programme : « fichiers du dossier "x" », « le fichier "x" existe », « environnement "PORT" ».
  if (estLeMot(token, 'fichiers') && estLeMot(flux.regarder(1), 'dossier') && commenceUneValeurOuParenthese(flux.regarder(2))) {
    flux.avancer();
    flux.avancer();
    return { type: 'OperationSysteme', operation: 'fichiers', argument: analyserFacteurSeul(flux), ligne: token.ligne };
  }
  if (estLeMot(token, 'fichier') && commenceUneValeurOuParenthese(flux.regarder(1))) {
    const marque = flux.marque();
    flux.avancer();
    try {
      const chemin = analyserFacteurSeul(flux);
      if (estLeMot(flux.actuel(), 'existe')) {
        flux.avancer();
        return { type: 'OperationSysteme', operation: 'existe', argument: chemin, ligne: token.ligne };
      }
    } catch (erreur) {
      if (!(erreur instanceof ErreurSyntaxique)) throw erreur;
    }
    flux.revenir(marque);
  }
  if (estLeMot(token, 'environnement') && flux.regarder(1).type === 'CHAINE') {
    flux.avancer();
    return { type: 'OperationSysteme', operation: 'environnement', argument: analyserFacteurSeul(flux), ligne: token.ligne };
  }
  if (estLeMot(token, 'fichier') && flux.regarder(1).type === 'CHAINE' && flux.liaisonA(0)?.valeur === 'le') {
    flux.avancer();
    const chemin = flux.avancer();
    if (chemin.parties?.some((p) => p.type !== 'texte')) throw new ErreurSyntaxique('le chemin du fichier s’écrit en entier : le fichier "requetes/catalogue.graphql"', chemin.ligne);
    return { type: 'FichierTexte', chemin: chemin.valeur, ligne: token.ligne };
  }

  // Le texte (tâche 2) : « majuscules de nom », « remplacer "a" par "b" dans nom ».
  for (const operation of ['majuscules', 'minuscules', 'longueur', 'initiales'] as const) {
    if (estLeMot(token, operation) && commenceUneValeur(flux.regarder(1))) {
      flux.avancer();
      return { type: 'OperationTexte', operation, valeur: analyserFacteur(flux), ligne: token.ligne };
    }
  }
  if (estLeMot(token, 'remplacer') && commenceUneValeur(flux.regarder(1))) {
    flux.avancer();
    const cherche = analyserFacteur(flux);
    flux.attendre('MOT_CLE', 'par', '« par » suivi du nouveau texte (remplacer "a" par "b" dans nom)');
    const remplace = analyserFacteur(flux);
    flux.attendre('MOT_CLE', 'dans', '« dans » suivi du texte où remplacer');
    return { type: 'Remplacement', cherche, remplace, dans: analyserFacteur(flux), ligne: token.ligne };
  }

  // « transformer l avec f », « filtrer l avec f », « cumuler l avec f depuis 0 ».
  for (const operation of ['transformer', 'filtrer', 'cumuler'] as const) {
    if (estLeMot(token, operation) && (commenceUneValeur(flux.regarder(1)) || parentheseDetachee(flux))) {
      flux.avancer();
      const liste = flux.verifier('PONCTUATION', '(') ? analyserFacteurSeul(flux) : analyserValeur(flux);
      const exemple = { transformer: 'transformer notes avec (n donne n * 2)', filtrer: 'filtrer notes avec (n donne n est superieur a 10)', cumuler: 'cumuler notes avec (somme et n donne somme + n) depuis 0' }[operation];
      flux.attendre('MOT_CLE', 'avec', `« avec » suivi de la fonction (${exemple})`);
      const fonction = analyserFacteurSeul(flux);
      if (operation !== 'cumuler') {
        const parallele = estLeMot(flux.actuel(), 'en') && estLeMot(flux.regarder(1), 'parallele');
        if (parallele) { flux.avancer(); flux.avancer(); }
        return { type: 'ListeAvecFonction', operation, liste, fonction, ...(parallele ? { parallele: true as const } : {}), ligne: token.ligne };
      }
      if (!estLeMot(flux.actuel(), 'depuis')) throw new ErreurSyntaxique(`« depuis » suivi de la valeur de départ du cumul (${exemple})`, token.ligne);
      flux.avancer();
      return { type: 'ListeAvecFonction', operation, liste, fonction, depart: analyserFacteurSeul(flux), ligne: token.ligne };
    }
  }

  // Les listes (tâche 2) : « trier … par … », « trier … avec f », « premier de … », « les 4 premiers de … ».
  if (estLeMot(token, 'trier') && (commenceUneValeur(flux.regarder(1)) || parentheseDetachee(flux))) {
    flux.avancer();
    const liste = flux.verifier('PONCTUATION', '(') ? analyserFacteurSeul(flux) : analyserValeur(flux);
    if (flux.accepter('MOT_CLE', 'avec')) {
      const fonction = analyserFacteurSeul(flux);
      const decroissantAvec = estLeMot(flux.actuel(), 'decroissant');
      if (decroissantAvec) flux.avancer();
      return { type: 'ListeAvecFonction', operation: 'trier', liste, fonction, ...(decroissantAvec ? { decroissant: true } : {}), ligne: token.ligne };
    }
    const champ = flux.accepter('MOT_CLE', 'par') ? flux.attendreNom('le champ selon lequel trier').nom : undefined;
    const decroissant = estLeMot(flux.actuel(), 'decroissant');
    if (decroissant) flux.avancer();
    // « trier ventes par region puis par prix decroissant » : d'autres clés, à égalité de la précédente.
    const puis: { champ: string; decroissant: boolean }[] = [];
    while (champ !== undefined && estLeMot(flux.actuel(), 'puis') && estLeMot(flux.regarder(1), 'par')) {
      flux.avancer();
      flux.avancer();
      const suivant = flux.attendreNom('le champ selon lequel trier ensuite').nom;
      const sens = estLeMot(flux.actuel(), 'decroissant');
      if (sens) flux.avancer();
      puis.push({ champ: suivant, decroissant: sens });
    }
    return { type: 'Tri', liste, ...(champ !== undefined ? { champ } : {}), decroissant, ...(puis.length ? { puis } : {}), ligne: token.ligne };
  }
  if (estLeMot(token, 'grouper') && (commenceUneValeur(flux.regarder(1)) || parentheseDetachee(flux))) {
    flux.avancer();
    const liste = flux.verifier('PONCTUATION', '(') ? analyserFacteurSeul(flux) : analyserValeur(flux);
    flux.attendre('MOT_CLE', 'par', '« par » suivi du champ selon lequel grouper (grouper produits par categorie)');
    return { type: 'Groupement', liste, champ: flux.attendreNom('le champ selon lequel grouper').nom, ligne: token.ligne };
  }
  if (estLeMot(token, 'premier') && commenceUneValeur(flux.regarder(1))) {
    flux.avancer();
    return { type: 'Premier', liste: analyserFacteur(flux), ligne: token.ligne };
  }
  // « les 5 plus proches de "…" parmi article » : « les » et « de » sont des liaisons.
  if (token.type === 'NOMBRE' && estLeMot(flux.regarder(1), 'plus') && estLeMot(flux.regarder(2), 'proches')) {
    const exemple = 'les 5 plus proches de "retour d\'un colis" parmi article';
    flux.avancer();
    flux.avancer();
    flux.avancer();
    // Le texte cherché : une valeur, ou ce qui est écrit dans un champ de la page (« de champ "Question" »).
    const texte = flux.verifier('MOT_CLE', 'champ') && flux.regarder(1).type === 'CHAINE' ? analyserOperande(flux) : analyserValeur(flux);
    if (!estLeMot(flux.actuel(), 'parmi')) throw new ErreurSyntaxique(`on écrit : ${exemple}`, token.ligne);
    flux.avancer();
    const donnee = flux.attendreNom(`la donnée où chercher : ${exemple}`).nom;
    return { type: 'PlusProches', nombre: Number(token.valeur), texte, donnee, ligne: token.ligne };
  }
  if (token.type === 'NOMBRE' && estLeMot(flux.regarder(1), 'premiers')) {
    flux.avancer();
    flux.avancer();
    return { type: 'Premiers', nombre: { type: 'Nombre', valeur: Number(token.valeur), ligne: token.ligne }, liste: analyserFacteur(flux), ligne: token.ligne };
  }

  // « produits dont prix est inferieur a 20000 ».
  let valeur = analyserValeur(flux);
  // « resume avant "(Source:" » : le texte avant le repère (serveur).
  if (estLeMot(flux.actuel(), 'avant') && flux.regarder(1).type === 'CHAINE') {
    flux.avancer();
    return { type: 'TexteAvant', valeur, repere: analyserValeur(flux), ligne: token.ligne };
  }
  // « resume coupe a 2000 caracteres » (« a » est écarté) : au plus N caractères (serveur).
  if (estLeMot(flux.actuel(), 'coupe') && flux.regarder(1).type === 'NOMBRE' && estLeMot(flux.regarder(2), 'caracteres')) {
    flux.avancer();
    const longueur = Number(flux.avancer().valeur);
    flux.avancer();
    return { type: 'TexteCoupe', valeur, longueur, ligne: token.ligne };
  }
  // « a fois b » : le produit de deux matrices (pas le nombre de « liste de 3 fois 0 »).
  while (!lectureDuNombreDeFois && valeur.type !== 'Nombre' && estLeMot(flux.actuel(), 'fois') && commenceUneValeurOuParenthese(flux.regarder(1))) {
    flux.avancer();
    valeur = { type: 'OperationGeneraliste', operation: 'produitMatrices', arguments: [valeur, analyserFacteurSeul(flux)], ligne: token.ligne };
  }
  // « briques qui touchent balle », « … sur la carte graphique » (jeux.ts), « img redimensionnee a 320 par 240 » (vision.ts).
  valeur = analyserSuiteVision(flux, analyserSurCarteGraphique(flux, analyserSuiteJeu(flux, valeur, analyserFacteurSeul)), analyserFacteurSeul);
  for (;;) {
    if (estLeMot(flux.actuel(), 'dont')) {
      flux.avancer();
      // Le « et » ou le « ou » restent au filtre seulement si une comparaison les suit : « fiche avec l liste dont a est vrai et prix 3 ».
      valeur = { type: 'Filtre', liste: valeur, test: analyserTestCombine(flux, () => comparaisonSuit(flux, 1)), ligne: token.ligne };
      continue;
    }
    // « ventes sans la colonne remise », « … avec colonne total = quantite * prix », « … sans manquants » (tableaux.ts).
    const suite = suiteTableau(flux, valeur, OUTILS_TABLEAU);
    if (!suite) return valeur;
    valeur = suite;
  }
}

/** Les lectures que le module des tableaux emprunte au parser. */
const OUTILS_TABLEAU: OutilsTableau = { facteur: (f) => analyserFacteur(f), facteurSeul: (f) => analyserFacteurSeul(f), valeur: (f) => analyserValeur(f) };

/**
 * Le texte, le JSON et les dictionnaires : « decouper t par "," », « joindre l avec ", " », « caractere 3 de t »,
 * « caracteres 2 a 5 de t », « place de "x" dans t », « sans espaces de t », « en nombre de t », « lire json t »,
 * « en json de v », « dictionnaire vide », « valeur de cle dans d », « cles de d ». Comme pour les nombres, une
 * tournure incomplète est relue depuis le début : « valeur », « place » ou « cles » restent des noms ordinaires.
 */
function analyserOperationGeneraliste(flux: FluxTokens): Expression | undefined {
  const token = flux.actuel();
  const ligne = token.ligne;
  const essayer = (avance: number, lire: () => Expression[] | undefined, operation: OperationGeneralisteNom): Expression | undefined => {
    const marque = flux.marque();
    for (let i = 0; i < avance; i++) flux.avancer();
    try {
      const args = lire();
      if (args) return { type: 'OperationGeneraliste', operation, arguments: args, ligne };
    } catch (erreur) {
      if (!(erreur instanceof ErreurSyntaxique)) throw erreur;
    }
    flux.revenir(marque);
    return undefined;
  };
  const valeur = () => (commenceUneValeurOuParenthese(flux.actuel()) ? analyserFacteurSeul(flux) : undefined);
  // « dictionnaire vide ».
  if (estLeMot(token, 'dictionnaire') && estLeMot(flux.regarder(1), 'vide')) {
    flux.avancer();
    flux.avancer();
    return { type: 'OperationGeneraliste', operation: 'dictionnaireVide', arguments: [], ligne };
  }
  // « matrice [[1, 2], [3, 4]] », « matrice inverse de a ».
  if (estLeMot(token, 'matrice') && estLeMot(flux.regarder(1), 'inverse') && flux.liaisonA(2)?.valeur === 'de') {
    return essayer(2, () => { const v = valeur(); return v && [v]; }, 'inverseMatrice');
  }
  if (estLeMot(token, 'matrice') && commenceUneValeurOuParenthese(flux.regarder(1)) && !flux.liaisonA(1)) {
    return essayer(1, () => { const v = valeur(); return v && [v]; }, 'matrice');
  }
  // « produit scalaire de u et v ».
  if (estLeMot(token, 'produit') && estLeMot(flux.regarder(1), 'scalaire') && flux.liaisonA(2)?.valeur === 'de') {
    return essayer(2, () => {
      const u = analyserFacteurSeul(flux);
      if (!flux.accepter('MOT_CLE', 'et')) return undefined;
      const v = valeur();
      return v && [u, v];
    }, 'produitScalaire');
  }
  // « resoudre systeme a et b ».
  if (estLeMot(token, 'resoudre') && estLeMot(flux.regarder(1), 'systeme')) {
    return essayer(2, () => {
      const a = analyserFacteurSeul(flux);
      if (!flux.accepter('MOT_CLE', 'et')) return undefined;
      const b = valeur();
      return b && [a, b];
    }, 'resoudreSysteme');
  }
  // « resoudre equation differentielle f depuis y0 de t0 a t1 avec pas h [methode raide] ».
  if (estLeMot(token, 'resoudre') && estLeMot(flux.regarder(1), 'equation') && estLeMot(flux.regarder(2), 'differentielle')) {
    return essayer(3, () => {
      const f = analyserFacteurSeul(flux);
      if (!estLeMot(flux.actuel(), 'depuis')) return undefined;
      flux.avancer();
      const y0 = analyserFacteurSeul(flux);
      if (!flux.accepterLiaison('de')) return undefined;
      const t0 = analyserFacteurSeul(flux);
      if (!flux.accepterLiaison('a') && !flux.accepterLiaison('à')) return undefined;
      const t1 = analyserFacteurSeul(flux);
      if (!flux.accepter('MOT_CLE', 'avec')) return undefined;
      if (!estLeMot(flux.actuel(), 'pas')) return undefined;
      flux.avancer();
      const h = analyserFacteurSeul(flux);
      let raide = false;
      if (estLeMot(flux.actuel(), 'methode') && estLeMot(flux.regarder(1), 'raide')) {
        flux.avancer();
        flux.avancer();
        raide = true;
      }
      return [f, y0, t0, t1, h, { type: 'Booleen', valeur: raide, ligne }];
    }, 'resoudreEdo');
  }
  // « valeurs propres de m », « vecteurs propres de m ».
  if ((estLeMot(token, 'valeurs') || estLeMot(token, 'vecteurs')) && estLeMot(flux.regarder(1), 'propres') && flux.liaisonA(2)?.valeur === 'de') {
    return essayer(2, () => { const v = valeur(); return v && [v]; }, estLeMot(token, 'valeurs') ? 'valeursPropres' : 'vecteursPropres');
  }
  // « decomposition lu|qr|cholesky|svd de m ».
  if (estLeMot(token, 'decomposition') && flux.liaisonA(2)?.valeur === 'de') {
    const t1 = flux.regarder(1);
    const op: OperationGeneralisteNom | undefined = estLeMot(t1, 'lu') ? 'decompositionLu'
      : estLeMot(t1, 'qr') ? 'decompositionQr'
      : estLeMot(t1, 'cholesky') ? 'decompositionCholesky'
      : estLeMot(t1, 'svd') ? 'decompositionSvd'
      : undefined;
    if (op) return essayer(2, () => { const v = valeur(); return v && [v]; }, op);
  }
  // « ensemble vide », « identifiant unique ».
  if (estLeMot(token, 'ensemble') && estLeMot(flux.regarder(1), 'vide')) {
    flux.avancer();
    flux.avancer();
    return { type: 'OperationGeneraliste', operation: 'ensembleVide', arguments: [], ligne };
  }
  if (estLeMot(token, 'identifiant') && estLeMot(flux.regarder(1), 'unique')) {
    flux.avancer();
    flux.avancer();
    return { type: 'OperationGeneraliste', operation: 'identifiantUnique', arguments: [], ligne };
  }
  // « lire json t », « lire csv t ».
  if (estLeMot(token, 'lire') && (estLeMot(flux.regarder(1), 'json') || estLeMot(flux.regarder(1), 'csv')) && commenceUneValeurOuParenthese(flux.regarder(2))) {
    return essayer(2, () => [analyserFacteurSeul(flux)], estLeMot(flux.regarder(1), 'json') ? 'lireJson' : 'lireCsv');
  }
  // « en csv de l », « en base64 de t », « depuis base64 de t », « en hexadecimal de t ».
  if ((estLeMot(token, 'en') && (estLeMot(flux.regarder(1), 'csv') || estLeMot(flux.regarder(1), 'base64') || estLeMot(flux.regarder(1), 'hexadecimal'))) || (estLeMot(token, 'depuis') && estLeMot(flux.regarder(1), 'base64'))) {
    if (flux.liaisonA(2)?.valeur === 'de') {
      const operation: OperationGeneralisteNom = estLeMot(token, 'depuis') ? 'depuisBase64' : estLeMot(flux.regarder(1), 'csv') ? 'enCsv' : estLeMot(flux.regarder(1), 'hexadecimal') ? 'enHexadecimal' : 'enBase64';
      return essayer(2, () => { const v = valeur(); return v && [v]; }, operation);
    }
  }
  // « ecart type echantillon de l », « ecart type de l », « sans doublons de l ».
  if (estLeMot(token, 'ecart') && estLeMot(flux.regarder(1), 'type') && estLeMot(flux.regarder(2), 'echantillon') && flux.liaisonA(3)?.valeur === 'de') {
    return essayer(3, () => { const v = valeur(); return v && [v]; }, 'ecartTypeEchantillon');
  }
  if ((estLeMot(token, 'ecart') && estLeMot(flux.regarder(1), 'type')) || (estLeMot(token, 'sans') && estLeMot(flux.regarder(1), 'doublons'))) {
    if (flux.liaisonA(2)?.valeur === 'de') return essayer(2, () => { const v = valeur(); return v && [v]; }, estLeMot(token, 'ecart') ? 'ecartType' : 'sansDoublons');
  }
  // « regression lineaire de u et v ».
  if (estLeMot(token, 'regression') && estLeMot(flux.regarder(1), 'lineaire') && flux.liaisonA(2)?.valeur === 'de') {
    return essayer(2, () => {
      const u = analyserFacteurSeul(flux);
      if (!flux.accepter('MOT_CLE', 'et')) return undefined;
      const v = valeur();
      return v && [u, v];
    }, 'regressionLineaire');
  }
  // « transformee inverse de fourier de spectre », « transformee de fourier de signal ».
  if (estLeMot(token, 'transformee') && estLeMot(flux.regarder(1), 'inverse') && flux.liaisonA(2)?.valeur === 'de' && estLeMot(flux.regarder(2), 'fourier') && flux.liaisonA(3)?.valeur === 'de') {
    return essayer(3, () => { const v = valeur(); return v && [v]; }, 'transformeeInverseFourier');
  }
  if (estLeMot(token, 'transformee') && flux.liaisonA(1)?.valeur === 'de' && estLeMot(flux.regarder(1), 'fourier') && flux.liaisonA(2)?.valeur === 'de') {
    return essayer(2, () => { const v = valeur(); return v && [v]; }, 'transformeeFourier');
  }
  // « test de student de u et v » (les deux « de » sont des petits mots).
  if (estLeMot(token, 'test') && flux.liaisonA(1)?.valeur === 'de' && estLeMot(flux.regarder(1), 'student') && flux.liaisonA(2)?.valeur === 'de') {
    return essayer(2, () => {
      const u = analyserFacteurSeul(flux);
      if (!flux.accepter('MOT_CLE', 'et')) return undefined;
      const v = valeur();
      return v && [u, v];
    }, 'testStudent');
  }
  if (estLeMot(token, 'en') && estLeMot(flux.regarder(1), 'decimal') && flux.liaisonA(2)?.valeur === 'de') {
    return essayer(2, () => { const v = valeur(); return v && [v]; }, 'enDecimal');
  }
  if (flux.liaisonA(1)?.valeur === 'de' && (estLeMot(token, 'octets') || estLeMot(token, 'texte'))) {
    return essayer(1, () => { const v = valeur(); return v && [v]; }, estLeMot(token, 'octets') ? 'octetsDe' : 'texteDesOctets');
  }
  // « en json de v », « en nombre de t ».
  if (estLeMot(token, 'en') && (estLeMot(flux.regarder(1), 'json') || estLeMot(flux.regarder(1), 'nombre')) && flux.liaisonA(2)?.valeur === 'de') {
    return essayer(2, () => { const v = valeur(); return v && [v]; }, estLeMot(flux.regarder(1), 'json') ? 'enJson' : 'enNombre');
  }
  // « sans espaces de t ».
  if (estLeMot(token, 'sans') && estLeMot(flux.regarder(1), 'espaces') && flux.liaisonA(2)?.valeur === 'de') {
    return essayer(2, () => { const v = valeur(); return v && [v]; }, 'sansEspaces');
  }
  // « pi » : le nombre π.
  if (estLeMot(token, 'pi') && !(flux.regarder(1).type === 'PONCTUATION' && ['=', '('].includes(flux.regarder(1).valeur))) {
    flux.avancer();
    return { type: 'OperationGeneraliste', operation: 'pi', arguments: [], ligne };
  }
  // « valeur absolue de x », « arrondi inferieur de x », « arrondi superieur de x ».
  if (estLeMot(token, 'valeur') && estLeMot(flux.regarder(1), 'absolue') && flux.liaisonA(2)?.valeur === 'de') {
    return essayer(2, () => { const v = valeur(); return v && [v]; }, 'valeurAbsolue');
  }
  if (estLeMot(token, 'arrondi') && (estLeMot(flux.regarder(1), 'inferieur') || estLeMot(flux.regarder(1), 'superieur')) && flux.liaisonA(2)?.valeur === 'de') {
    return essayer(2, () => { const v = valeur(); return v && [v]; }, estLeMot(flux.regarder(1), 'inferieur') ? 'arrondiInferieur' : 'arrondiSuperieur');
  }
  // « jour du mois de d », « jour de la semaine de d » (« du », « de » et « la » sont des petits mots).
  if (estLeMot(token, 'jour') && (estLeMot(flux.regarder(1), 'mois') || estLeMot(flux.regarder(1), 'semaine')) && flux.liaisonA(2)?.valeur === 'de') {
    return essayer(2, () => { const v = valeur(); return v && [v]; }, estLeMot(flux.regarder(1), 'mois') ? 'jourDuMois' : 'jourDeLaSemaine');
  }
  // « trouver le motif "…" dans t », « remplacer le motif "…" par "…" dans t » (« le » est un petit mot).
  if (estLeMot(token, 'trouver') && estLeMot(flux.regarder(1), 'motif')) {
    return essayer(2, () => {
      const motif = analyserFacteurSeul(flux);
      if (!flux.accepter('MOT_CLE', 'dans')) return undefined;
      const texte = valeur();
      return texte && [motif, texte];
    }, 'trouverMotif');
  }
  if (estLeMot(token, 'remplacer') && estLeMot(flux.regarder(1), 'motif')) {
    return essayer(2, () => {
      const motif = analyserFacteurSeul(flux);
      if (!flux.accepter('MOT_CLE', 'par')) return undefined;
      const par = analyserFacteurSeul(flux);
      if (!flux.accepter('MOT_CLE', 'dans')) return undefined;
      const texte = valeur();
      return texte && [motif, par, texte];
    }, 'remplacerMotif');
  }
  if (!commenceUneValeurOuParenthese(flux.regarder(1))) return undefined;
  // « decouper t par "," ».
  if (estLeMot(token, 'decouper')) {
    return essayer(1, () => {
      const texte = analyserFacteurSeul(flux);
      if (!flux.accepter('MOT_CLE', 'par')) return undefined;
      const separateur = valeur();
      return separateur && [texte, separateur];
    }, 'decouper');
  }
  // « joindre l avec ", " ».
  if (estLeMot(token, 'joindre')) {
    return essayer(1, () => {
      const liste = analyserFacteurSeul(flux);
      if (!flux.accepter('MOT_CLE', 'avec')) return undefined;
      const separateur = valeur();
      return separateur && [liste, separateur];
    }, 'joindre');
  }
  // « quantile 0,95 de l » : quantile continu linéaire (q entre 0 et 1).
  if (estLeMot(token, 'quantile') && !flux.liaisonA(1)) {
    const q = essayer(1, () => {
      const proportion = analyserFacteurSeul(flux);
      if (!flux.accepterLiaison('de')) return undefined;
      const liste = valeur();
      return liste && [proportion, liste];
    }, 'quantile');
    if (q) return q;
  }
  // « elements 2 a 4 de l » : une tranche de la liste, de la position 2 à la 4.
  if (estLeMot(token, 'elements') && !flux.liaisonA(1)) {
    const tranche = essayer(1, () => {
      const debut = analyserFacteurSeul(flux);
      if (!flux.accepterLiaison('a')) return undefined;
      const fin = analyserFacteurSeul(flux);
      if (!flux.accepterLiaison('de')) return undefined;
      const liste = valeur();
      return liste && [liste, debut, fin];
    }, 'tranche');
    if (tranche) return tranche;
  }
  // « caractere 3 de t » ; « caracteres 2 a 5 de t » (« a » et « de » sont des petits mots, lus ici).
  if ((estLeMot(token, 'caractere') || estLeMot(token, 'caracteres')) && !flux.liaisonA(1)) {
    return essayer(1, () => {
      const debut = analyserFacteurSeul(flux);
      let fin: Expression | undefined;
      if (estLeMot(token, 'caracteres')) {
        if (!flux.accepterLiaison('a')) return undefined;
        fin = analyserFacteurSeul(flux);
      }
      if (!flux.accepterLiaison('de')) return undefined;
      const texte = valeur();
      return texte && (fin ? [texte, debut, fin] : [texte, debut]);
    }, 'caracteres');
  }
  if (flux.liaisonA(1)?.valeur !== 'de') return undefined;
  // « puissance de 2 par 10 ».
  if (estLeMot(token, 'puissance')) {
    return essayer(1, () => {
      const base = analyserFacteurSeul(flux);
      if (!flux.accepter('MOT_CLE', 'par')) return undefined;
      const exposant = valeur();
      return exposant && [base, exposant];
    }, 'puissance');
  }
  // « sinus de x », « cosinus de x », « annee de d », « mois de d », « logarithme de x », « mediane de l »…
  for (const [mot, operation] of [['sinus', 'sinus'], ['cosinus', 'cosinus'], ['annee', 'annee'], ['mois', 'mois'], ['logarithme', 'logarithme'], ['exponentielle', 'exponentielle'], ['tangente', 'tangente'], ['mediane', 'mediane'], ['variance', 'variance'], ['spectre', 'spectre'], ['inverse', 'inverse'], ['empreinte', 'empreinte'], ['ensemble', 'ensembleDe'], ['transposee', 'transposee'], ['determinant', 'determinant'], ['identite', 'identite']] as const) {
    if (estLeMot(token, mot)) return essayer(1, () => { const v = valeur(); return v && [v]; }, operation);
  }
  // « union de a et b », « intersection de a et b », « difference de a et b », « correlation de u et v », « covariance de u et v ».
  for (const operation of ['union', 'intersection', 'difference', 'correlation', 'covariance'] as const) {
    if (!estLeMot(token, operation)) continue;
    return essayer(1, () => {
      const a = analyserFacteurSeul(flux);
      if (!flux.accepter('MOT_CLE', 'et')) return undefined;
      const b = valeur();
      return b && [a, b];
    }, operation);
  }
  // « place de "x" dans t », « valeur de cle dans d ».
  for (const [mot, operation] of [['place', 'place'], ['valeur', 'valeurDans']] as const) {
    if (!estLeMot(token, mot)) continue;
    return essayer(1, () => {
      const premier = analyserFacteurSeul(flux);
      if (!flux.accepter('MOT_CLE', 'dans')) return undefined;
      const second = valeur();
      return second && [premier, second];
    }, operation);
  }
  // « cles de d ».
  if (estLeMot(token, 'cles')) return essayer(1, () => [analyserFacteurSeul(flux)], 'cles');
  return undefined;
}

/** Une valeur qui commence ici : un nom, un nombre, un texte, une liste, une parenthèse, ou un signe moins (« racine de -4 »). */
const commenceUneValeurOuParenthese = (token: Token) => commenceUneValeur(token) || (token.type === 'PONCTUATION' && (token.valeur === '(' || token.valeur === '-'));

/**
 * « element 3 de nombres », « liste de 10 fois 0 », « racine de x », « reste de a par b », « quotient de a par b ».
 * Chaque tournure est relue depuis le début si elle n'est pas complète : « element », « liste » ou « reste » restent
 * alors des noms ordinaires (une variable peut s'appeler « reste »).
 */
function analyserOperationDeNombres(flux: FluxTokens): Expression | undefined {
  const token = flux.actuel();
  const suivant = flux.regarder(1);
  const essayer = (lire: () => Expression | undefined): Expression | undefined => {
    const marque = flux.marque();
    flux.avancer();
    try {
      const lu = lire();
      if (lu) return lu;
    } catch (erreur) {
      if (!(erreur instanceof ErreurSyntaxique)) throw erreur;
    }
    flux.revenir(marque);
    return undefined;
  };
  if (!commenceUneValeurOuParenthese(suivant)) return undefined;
  // « element i de nombres » : « de » se place entre la position et la liste.
  if (estLeMot(token, 'element') && !flux.liaisonA(1)) {
    return essayer(() => {
      const position = analyserFacteurSeul(flux);
      // « element 1, 2 de a » : la ligne 1, la colonne 2 d'une matrice.
      if (flux.verifier('PONCTUATION', ',') && commenceUneValeurOuParenthese(flux.regarder(1))) {
        const marque = flux.marque();
        flux.avancer();
        const colonne = analyserFacteurSeul(flux);
        if (flux.accepterLiaison('de') && commenceUneValeurOuParenthese(flux.actuel())) {
          return { type: 'OperationGeneraliste', operation: 'elementMatrice', arguments: [analyserFacteurSeul(flux), position, colonne], ligne: token.ligne };
        }
        flux.revenir(marque);
      }
      if (!flux.accepterLiaison('de') || !commenceUneValeurOuParenthese(flux.actuel())) return undefined;
      return { type: 'ElementDe', position, liste: analyserFacteurSeul(flux), ligne: token.ligne };
    });
  }
  if (flux.liaisonA(1)?.valeur !== 'de') return undefined;
  if (estLeMot(token, 'liste')) {
    return essayer(() => {
      lectureDuNombreDeFois++;
      let nombre: Expression;
      try {
        nombre = analyserFacteurSeul(flux);
      } finally {
        lectureDuNombreDeFois--;
      }
      if (!estLeMot(flux.actuel(), 'fois') || !commenceUneValeurOuParenthese(flux.regarder(1))) return undefined;
      flux.avancer();
      return { type: 'ListeRepetee', nombre, valeur: analyserFacteurSeul(flux), ligne: token.ligne };
    });
  }
  if (estLeMot(token, 'racine')) {
    return essayer(() => ({ type: 'OperationNombre', operation: 'racine', valeur: analyserFacteurSeul(flux), ligne: token.ligne }));
  }
  for (const operation of ['reste', 'quotient'] as const) {
    if (!estLeMot(token, operation)) continue;
    return essayer(() => {
      const valeur = analyserFacteurSeul(flux);
      if (!flux.accepter('MOT_CLE', 'par')) return undefined;
      return { type: 'OperationNombre', operation, valeur, diviseur: analyserFacteurSeul(flux), ligne: token.ligne };
    });
  }
  return undefined;
}

/** « trier (…) » : une parenthèse séparée du mot, alors que « trier(…) » reste l'appel d'une fonction. */
function parentheseDetachee(flux: FluxTokens): boolean {
  const mot = flux.actuel();
  const suite = flux.regarder(1);
  return suite.type === 'PONCTUATION' && suite.valeur === '(' && suite.ligne === mot.ligne && suite.colonne > mot.colonne + (mot.original ?? mot.valeur).length;
}

function estUnNom(token: Token): boolean {
  return token.type === 'IDENTIFIANT' || (token.type === 'MOT_CLE' && !token.reserve);
}

function analyserValeur(flux: FluxTokens): Expression {
  const token = flux.actuel();

  if (token.type === 'CHAINE') {
    flux.avancer();
    // « "Bienvenue" en anglais "Welcome" » : les versions écrites à côté.
    const versions = lireVersions(flux);
    // « "GitHub" sans traduction » : le même texte dans toutes les langues (un nom propre).
    if (estLeMot(flux.actuel(), 'sans') && estLeMot(flux.regarder(1), 'traduction')) {
      const sans = flux.avancer();
      flux.avancer();
      if (versions) throw new ErreurSyntaxique('ce texte a une version traduite et « sans traduction » : gardez l’un ou l’autre.', sans.ligne);
      return { type: 'Chaine', parties: token.parties ?? [], sansTraduction: true, ligne: token.ligne };
    }
    return { type: 'Chaine', parties: token.parties ?? [], ...(versions ? { versions } : {}), ligne: token.ligne };
  }

  if (token.type === 'NOMBRE') {
    flux.avancer();
    return mesureOuNombre(flux, token.valeur, token.ligne);
  }
  // « variable m = canal » : un canal vide, seul en fin de ligne.
  if (estLeMot(token, 'canal') && ['FIN_LIGNE', 'FIN_FICHIER', 'DEDENT'].includes(flux.regarder(1).type)) {
    flux.avancer();
    return { type: 'CanalVide', ligne: token.ligne };
  }

  if (flux.verifier('MOT_CLE', 'vrai') || flux.verifier('MOT_CLE', 'faux')) {
    flux.avancer();
    return { type: 'Booleen', valeur: token.valeur === 'vrai', ligne: token.ligne };
  }

  if (flux.verifier('MOT_CLE', 'rien')) {
    flux.avancer();
    return { type: 'Rien', ligne: token.ligne };
  }

  // « adresse de la source "atelier" » : l'adresse de base de la source (« de la » sont des petits mots, déjà sautés).
  if (estLeMot(token, 'adresse') && estLeMot(flux.regarder(1), 'source') && flux.regarder(2).type === 'CHAINE') {
    flux.avancer();
    flux.avancer();
    return { type: 'AdresseSource', source: flux.avancer().valeur, ligne: token.ligne };
  }

  // « jeton = verification humaine » : le jeton du contrôle anti-robots de la page (« verification » seul reste un nom).
  if (estLeMot(token, 'verification') && estLeMot(flux.regarder(1), 'humaine')) {
    flux.avancer();
    flux.avancer();
    return { type: 'JetonVerification', ligne: token.ligne };
  }

  if (flux.verifier('PONCTUATION', '[')) {
    return analyserListe(flux);
  }

  // « erreur de produits » (« de » est déjà écarté) : le message de la requête qui remplit la variable.
  if (estLeMot(token, 'erreur') && flux.regarder(1).type === 'IDENTIFIANT') {
    flux.avancer();
    const variable = flux.avancer();
    return { type: 'ErreurRequete', variable: variable.original ?? variable.valeur, ligne: token.ligne };
  }

  // « fiche avec nom "Livre" et prix 12 » ; « fiche » seul reste un nom possible.
  if (estLeMot(token, 'fiche') && flux.regarder(1).type === 'MOT_CLE' && flux.regarder(1).valeur === 'avec') {
    return analyserFiche(flux);
  }
  // « point avec x 3 et y 4 » : une valeur du type déclaré « point ».
  if (estUnNom(token) && typesConnus.has(normaliser(token.original ?? token.valeur)) && flux.regarder(1).type === 'MOT_CLE' && flux.regarder(1).valeur === 'avec' && estUnNom(flux.regarder(2))) {
    return { ...(analyserFiche(flux) as LitteralFiche), modele: token.original ?? token.valeur };
  }

  // « remise(prix, 10) » : un nom collé à une parenthèse appelle une fonction.
  if (flux.verifierNom() && flux.regarder(1).type === 'PONCTUATION' && flux.regarder(1).valeur === '(' &&
      !['de', 'a'].includes(flux.liaisonA(1)?.valeur ?? '')) {
    flux.avancer();
    flux.avancer();
    const arguments_: Expression[] = [];
    if (!flux.accepter('PONCTUATION', ')')) {
      do arguments_.push(analyserExpression(flux));
      while (flux.accepter('PONCTUATION', ','));
      flux.attendre('PONCTUATION', ')', 'une parenthèse fermante ) après les valeurs données à la fonction');
    }
    return { type: 'Appel', nom: token.original ?? token.valeur, arguments: arguments_, ligne: token.ligne };
  }

  // « ce compte », « cette forme » : dans une méthode, la fiche entière.
  if (methodeEnCours && (estLeMot(token, 'ce') || estLeMot(token, 'cet') || estLeMot(token, 'cette')) && estUnNom(flux.regarder(1)) && normaliser(flux.regarder(1).original ?? flux.regarder(1).valeur) === normaliser(methodeEnCours)) {
    flux.avancer();
    flux.avancer();
    return { type: 'CetteFiche', nomType: methodeEnCours, ligne: token.ligne };
  }

  if (flux.verifierNom()) {
    flux.avancer();
    return suiteDePoints(flux, { type: 'Reference', nom: token.original ?? token.valeur, ligne: token.ligne }, token.ligne);
  }

  const liaison = flux.messageLiaison('la variable');
  if (liaison) throw new ErreurSyntaxique(`une valeur est attendue. ${liaison}`, token.ligne);
  // « non » est réservé mais pas encore compris : on le dit, plutôt que de
  // parler d'un nom de variable.
  if (token.type === 'MOT_CLE' && token.reserve && entreePrevue(token.valeur)) {
    throw new ErreurSyntaxique(messageMotPrevu(token), token.ligne);
  }
  if (token.type === 'MOT_CLE' && token.reserve) {
    throw new ErreurSyntaxique(
      `une valeur est attendue, mais « ${token.original ?? token.valeur} » est un mot réservé du langage : il ne peut pas servir de nom de variable.`,
      token.ligne,
    );
  }
  const trouve =
    token.type === 'FIN_LIGNE' || token.type === 'FIN_FICHIER'
      ? "la ligne s'arrête là"
      : `« ${token.valeur || token.type} » a été trouvé`;
  throw new ErreurSyntaxique(`une valeur est attendue, mais ${trouve}`, token.ligne);
}

/** « fiche avec nom "Livre" et prix 12 » : des paires nom valeur, reliées par « et ». */
/**
 * « (n donne n * 2) » : une parenthèse, un ou plusieurs noms reliés par « et », puis « donne » et la valeur rendue.
 * Toute autre parenthèse est un calcul ordinaire.
 */
function analyserFonctionAnonyme(flux: FluxTokens): FonctionAnonyme | undefined {
  if (!flux.verifier('PONCTUATION', '(')) return undefined;
  let i = 1;
  while (estUnNom(flux.regarder(i)) && flux.regarder(i + 1).type === 'MOT_CLE' && flux.regarder(i + 1).valeur === 'et') i += 2;
  if (!estUnNom(flux.regarder(i)) || !estLeMot(flux.regarder(i + 1), 'donne')) return undefined;
  const debut = flux.avancer();
  const parametres: FonctionAnonyme['parametres'] = [];
  do {
    const p = flux.attendreNom('le nom d\'une valeur que reçoit la fonction (n donne n * 2)');
    parametres.push({ nom: p.nom, ligne: p.ligne });
  } while (flux.accepter('MOT_CLE', 'et'));
  flux.avancer();
  // « (n donne n est superieur a 10) » : une condition rendue vraie ou fausse.
  const corps = analyserValeurOuTest(flux);
  flux.attendre('PONCTUATION', ')', 'une parenthèse fermante ) après la valeur rendue (n donne n * 2)');
  return { type: 'FonctionAnonyme', parametres, corps, ligne: debut.ligne };
}

function analyserFiche(flux: FluxTokens): Expression {
  const debut = flux.avancer();
  flux.avancer();
  const champs: { nom: string; valeur: Expression; ligne: number }[] = [];
  do {
    const { nom, ligne } = flux.attendreNom('le nom du champ de la fiche (fiche avec nom "Livre" et prix 12)');
    champs.push({ nom, valeur: analyserExpression(flux), ligne });
  } while (flux.accepter('MOT_CLE', 'et'));
  return { type: 'Fiche', champs, ligne: debut.ligne };
}

/** Ce que le parser prête aux interactions (`./interactions.ts`). */
const OUTILS: OutilsParser = {
  bloc: analyserBloc,
  expression: analyserExpression,
  comparaison: analyserComparaison,
  argumentPage: analyserArgumentPage,
};

/** Le contenu d'un « {…} » qui n'est pas un simple nom : « {nombre de panier} », « {l.prix * l.quantite} ». */
/** `types` : les types et les formes du programme, pour lire « {abscisse(point avec x 3)} ». */
export function lireExpressionDuTexte(source: string, ligne: number, types: string[] = []): Expression {
  return avecTypesDuProjet(types, () => {
    let tokens: Token[];
    try {
      tokens = analyserLexique(source);
    } catch (erreur) {
      // Lu à part, ce texte commence à sa propre ligne 1 : l'erreur se dit à la ligne du programme.
      if (erreur instanceof ErreurLexicale) throw new ErreurSyntaxique(erreur.message.replace(/^Ligne \d+ : /, ''), ligne);
      throw erreur;
    }
    const flux = new FluxTokens(tokens.map((t) => ({ ...t, ligne })));
    const expression = analyserExpression(flux);
    flux.sauterFinsDeLigne();
    if (!flux.estFini()) throw new ErreurSyntaxique(`« ${flux.actuel().valeur} » ne va pas dans ce calcul`, ligne);
    // « {somme de xs sur la carte graphique} » : la marque remonte sur l'opération entière (jeux.ts).
    return remonterCarteGraphique(expression) as Expression;
  });
}

/** Le message d'un mot du vocabulaire prévu mais pas encore pris en charge. */
function messageMotPrevu(token: Token): string {
  return `« ${token.original ?? token.valeur} » n’est pas encore disponible : ce mot est prévu dans le vocabulaire, mais le compilateur ne le comprend pas encore.`;
}

/** Vrai si le token peut commencer une valeur (chaîne, nombre, liste, nom…). */
export function commenceUneValeur(token: Token): boolean {
  return (
    token.type === 'CHAINE' ||
    token.type === 'NOMBRE' ||
    token.type === 'IDENTIFIANT' ||
    (token.type === 'MOT_CLE' && (!token.reserve || ['vrai', 'faux'].includes(token.valeur))) ||
    (token.type === 'PONCTUATION' && token.valeur === '[')
  );
}

/** « ["Haute" valeur "haute", …] » : au moins un choix donne sa valeur. « [valeur, "M"] » reste une liste : « valeur » y est un nom. */
function listeAvecValeurs(flux: FluxTokens): boolean {
  if (!flux.verifier('PONCTUATION', '[')) return false;
  for (let i = 1, niveau = 1; niveau > 0; i++) {
    const token = flux.regarder(i);
    if (token.type === 'FIN_FICHIER') return false;
    if (token.type === 'PONCTUATION' && ['[', '('].includes(token.valeur)) niveau++;
    else if (token.type === 'PONCTUATION' && [']', ')'].includes(token.valeur)) niveau--;
    else if (niveau === 1 && estLeMot(token, 'valeur') && ['CHAINE', 'NOMBRE'].includes(flux.regarder(i + 1).type)) return true;
  }
  return false;
}

/** « ["Haute" en anglais "High" valeur "haute", "Basse" en anglais "Low" valeur "basse"] » : le texte montré, puis la valeur gardée et envoyée. */
function analyserChoixAvecValeurs(flux: FluxTokens): { valeurs: LitteralListe; etiquettes: LitteralListe } {
  const debut = flux.avancer();
  const valeurs: LitteralChaine[] = [], etiquettes: Expression[] = [];
  const vues = new Set<string>();
  do {
    const texte = analyserExpression(flux);
    let valeur: LitteralChaine;
    if (estLeMot(flux.actuel(), 'valeur')) {
      flux.avancer();
      const ecrite = flux.avancer();
      if (ecrite.type !== 'CHAINE' || (ecrite.parties ?? []).some((p) => p.type !== 'texte')) {
        throw new ErreurSyntaxique('la valeur d\'un choix s\'écrit entre guillemets, sans {variable} : "Haute" valeur "haute"', ecrite.ligne);
      }
      if (lireVersions(flux)) throw new ErreurSyntaxique('la traduction s\'écrit avant la valeur : "Haute" en anglais "High" valeur "haute"', ecrite.ligne);
      valeur = { type: 'Chaine', parties: [{ type: 'texte', valeur: ecrite.valeur }], sansTraduction: true, ligne: ecrite.ligne };
    } else if (texte.type === 'Chaine' && texte.parties.every((p) => p.type === 'texte')) {
      // Sans « valeur », le texte écrit est la valeur ; traduit, il lui en faut une (l'analyse le dit).
      valeur = { ...texte, sansTraduction: true };
    } else {
      throw new ErreurSyntaxique('dans cette liste, ce choix n\'a pas de valeur : écrivez-la après son texte, par exemple "Haute" valeur "haute".', texte.ligne);
    }
    const cle = valeur.parties.map((p) => p.valeur).join('');
    if (cle.trim() === '') throw new ErreurSyntaxique('une valeur vide est déjà celle de la liste quand rien n\'est choisi : pour nommer ce cas, écrivez avec indice "Toutes".', valeur.ligne);
    if (vues.has(cle)) throw new ErreurSyntaxique(`deux choix ont la valeur « ${cle} » : donnez à chacun la sienne.`, valeur.ligne);
    vues.add(cle);
    valeurs.push(valeur);
    etiquettes.push(texte);
  } while (flux.accepter('PONCTUATION', ','));
  flux.attendre('PONCTUATION', ']', 'un crochet fermant ] pour la liste');
  return { valeurs: { type: 'Liste', elements: valeurs, ligne: debut.ligne }, etiquettes: { type: 'Liste', elements: etiquettes, ligne: debut.ligne } };
}

function analyserListe(flux: FluxTokens): Expression {
  const debut = flux.avancer();
  const elements: Expression[] = [];

  // « [3,1,2] » se lit [3,1 ; 2] : une virgule collée entre deux chiffres fait un nombre à virgule. On le note pour
  // que l'analyse prévienne, quand la liste sépare aussi ses éléments par des virgules collées.
  let decimale = false;
  let colleeSeparatrice = false;
  if (!flux.verifier('PONCTUATION', ']')) {
    if (flux.actuel().type === 'NOMBRE' && flux.actuel().valeur.includes('.')) decimale = true;
    elements.push(analyserExpression(flux));
    while (flux.verifier('PONCTUATION', ',')) {
      const virgule = flux.avancer();
      const suivant = flux.actuel();
      if (flux.verifier('PONCTUATION', ']')) throw new ErreurSyntaxique('la liste finit par une virgule : retirez-la, ou écrivez l\'élément qui manque avant le crochet ].', virgule.ligne);
      if (suivant.ligne === virgule.ligne && suivant.colonne === virgule.colonne + 1) colleeSeparatrice = true;
      if (suivant.type === 'NOMBRE' && suivant.valeur.includes('.')) decimale = true;
      elements.push(analyserExpression(flux));
    }
  }

  if (elements.length > 0 && ['CHAINE', 'NOMBRE'].includes(flux.actuel().type)) {
    const { original, valeur, type, ligne } = flux.actuel();
    throw new ErreurSyntaxique(`il manque une virgule entre deux éléments de la liste, avant « ${type === 'CHAINE' ? `"${valeur}"` : original ?? valeur} ».`, ligne);
  }
  flux.attendre('PONCTUATION', ']', 'un crochet fermant ] pour la liste');
  return { type: 'Liste', elements, ligne: debut.ligne, ...(decimale && colleeSeparatrice ? { virgulesCollees: true } : {}) };
}
