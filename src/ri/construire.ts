import { iconesDuChoix } from '../cibles/commun/icone-choix.js';
import { experienceRI } from './experiences.js';
import { ConstructeurTableaux } from './tableaux.js';
import { traduireOperationOptim } from './optim.js';
import { traduireEnFormuleExacte, traduireOperationSymbolique } from './symbolique.js';
import { SIGNATURES_XML_ARCHIVES } from '../analyse/xml-archives.js';
import { actionsPersistanceVue, localesChargeesDansVue } from './persistance.js';
import { DESTINATIONS_PARTIES } from '../analyse/persistance.js';
import { ligneLocale } from '../fichiers.js';
import { actionsDuSalon, blocsDesSalons, salonsDeLApplication, salonsDuServeur, valeurDuSalon } from './salons.js';
import { sceneDe, formeDe, sonDe, tournerDe, physiqueDe, valeurJeuDe, localePoint, localePointVue, localesEvenement } from './jeux.js';
import { jouerSequenceDe, sequenceDe, type SequenceRI } from './sequences.js';
import { MOUVEMENTS } from '../analyse/jeux.js';
import { valeurGpuDe, paralleleDe, attacherFonctionsGpu } from './gpu.js';
import { enUniteDeBase, uniteDeMesure, mesureEcrite } from '../analyse/unites.js';
import { construireMicrologiciel, construirePilotes } from './embarque.js';
import { simplifier } from '../analyse/elements.js';
import { nomDansLaPage } from '../analyse/sources.js';
import { camel } from '../cibles/web/noms.js';
import type { Test as TestAst,
  Requete,
  ChampEnvoye,
  Programme,
  Page,
  Instruction,
  Expression,
  Comparaison,
  Element,
  GenreEvenement,
  DeclarationVariable,
  Duree,
  Serveur,
  RegleSource,
  Source,
  Style,
  JetonSource,
} from '../parser/ast.js';
import { capturePour, estRelayee } from '../cibles/capture-erreurs.js';
import { lireCapture } from '../analyse/capture-erreurs.js';
import { normaliser } from '../lexer/motsCles.js';
import { chercherIcone } from '../vocabulaire/icones.js';
import { analyserSens, type ResultatAnalyse } from '../analyse/analyse.js';
import { INCONNU, NOMBRE, BOOLEEN, type TypeValeur } from '../analyse/types.js';
import { optionCanonique } from '../analyse/styles.js';
import { adresseNormalisee, conditionsDeRoute, droitsDeRoute } from '../analyse/serveur.js';
import { formeIa, numeroEtiquettes } from '../analyse/ia-outils.js';
import { agentAppareilRI } from './agents-appareil.js';
import { champsDeLaPersonne, choixSuppressionCompte } from '../analyse/suppression-compte.js';
import { avecServices, traduireAction, traduireApresCreation, traduireApresPaiement, traduireAvantRequete, traduireDocument, traduireNotification, traduireReceveur, traduireRequeteLibre, traduireResume, traduireTache, traduireWebsocket } from '../analyse/logique.js';
import { parametresDuChemin } from '../analyse/adresses-serveur.js';
import { cheminDuJournal } from '../analyse/journal-scelle.js';
import { enServices, serviceDesComptes } from '../analyse/services.js';
import type { ProjetServicesRI } from './types.js';
import type { ConnexionExterneRI, InstructionServeurRI, JetonRI } from './types.js';

/** Les blocs d'instructions d'un service (créations, actions, paiements, tâches, messages reçus), traduits. */
function blocsDuService(serveur: Serveur): InstructionServeurRI[][] {
  const blocs: InstructionServeurRI[][] = [];
  for (const route of serveur.routes) {
    const creation = route.apresCreation;
    const creee = serveur.donnees.find((d) => d.nom === creation?.donnee);
    if (creation?.corps && creee) blocs.push(traduireApresCreation(creation.corps, creee, serveur, () => undefined, route));
    const changee = serveur.donnees.find((d) => d.nom === route.apresModification?.donnee);
    if (route.apresModification && changee) blocs.push(traduireApresCreation(route.apresModification.corps, changee, serveur, () => undefined, route, 'modifier'));
    for (const action of route.actions ?? []) blocs.push(traduireAction(action, serveur, () => undefined));
    const payee = route.apresPaiement ? serveur.donnees.find((d) => d.nom === route.apresPaiement!.donnee) : undefined;
    if (route.apresPaiement && payee) blocs.push(traduireApresPaiement(route.apresPaiement, payee, serveur, () => undefined));
  }
  for (const tache of serveur.taches ?? []) blocs.push(traduireTache(tache, serveur, () => undefined));
  for (const ws of serveur.websockets ?? []) blocs.push(...Object.values(traduireWebsocket(ws, serveur, () => undefined)));
  blocs.push(...blocsDesSalons(serveur));
  for (const r of serveur.receveurs ?? []) blocs.push(traduireReceveur(r, serveur, () => undefined).corps);
  return blocs;
}

/** Chaque instruction d'une liste, à toute profondeur. */
function chaqueInstruction(liste: InstructionServeurRI[], voir: (i: InstructionServeurRI) => void): void {
  for (const i of liste) {
    voir(i);
    if (i.type === 'si') {
      chaqueInstruction(i.alors, voir);
      chaqueInstruction(i.sinon, voir);
    }
    if (i.type === 'pourChaque') chaqueInstruction(i.corps, voir);
  }
}

/** Ce qu'un service sait des autres : qui garde les comptes, qui il joint, ce qu'il reçoit, et la table des routes. */
function projetServices(serveur: Serveur, serveurs: Serveur[]): ProjetServicesRI {
  const receveurs = (serveur.receveurs ?? []).map((r) => ({ serveur: r.serveur, message: r.message, variable: r.variable, ligne: r.ligne, ...traduireReceveur(r, serveur, () => undefined) }));
  // Les services joints : ceux qu'une action appelle, ceux qui écoutent un message signalé ici, et le service des comptes
  // quand une notification part d'ici.
  const joints = new Set<string>();
  const comptes = serviceDesComptes(serveurs)?.nom ?? serveurs[0]!.nom;
  for (const bloc of blocsDuService(serveur)) {
    chaqueInstruction(bloc, (i) => {
      if (i.type === 'notification' && i.relais !== undefined) joints.add(comptes);
      if (i.type === 'appelService' || i.type === 'faireService') joints.add(i.serveur);
      if (i.type === 'signaler') for (const v of i.vers) joints.add(v);
    });
  }
  // Le service des comptes prévient les autres quand un jeton ou un compte est fermé : il les joint tous.
  if (serveur.nom === comptes) for (const s of serveurs) if (s !== serveur) joints.add(s.nom);
  joints.delete(serveur.nom);
  // Au service des comptes : ceux qui lui confient des notifications.
  const notifiePar = serveur.nom === comptes
    ? serveurs.filter((s) => s !== serveur && blocsDuService(s).some((bloc) => {
      let trouve = false;
      chaqueInstruction(bloc, (i) => { trouve ||= i.type === 'notification' && i.relais !== undefined; });
      return trouve;
    })).map((s) => s.nom)
    : [];
  return {
    services: serveurs.map((s) => s.nom),
    comptes,
    joints: [...joints],
    receveurs,
    routes: serveurs.flatMap((s) => s.routes.filter((r) => !r.interne).map((r) => ({ adresse: r.adresse.replace(/^\/+|\/+$/g, ''), service: s.nom }))),
    ...(notifiePar.length ? { notifiePar } : {}),
  };
}
import { encreSur } from '../analyse/couleurs.js';
import { lireCible } from '../analyse/navigation.js';
import { imageAuChoix, imageDe, REGLAGES_IMAGE, choixFichierDe } from './medias.js';
import { changerDansLaListe, changerDepuisLaVue } from './boucles.js';
import { unMicroALaFois } from './micro.js';
import { avecCalculsDeBloc, departSansCalculsDeBloc, testSansCalculsDeBloc, calculFragile, type CalculDeBloc, sansCalculsMuets } from './calculs-de-bloc.js';
import { graphiqueDe } from './graphique.js';
import { messageEnLangues } from '../i18n/messages.js';
import type { PartieChaine } from '../lexer/types.js';
import type { ConnexionExterne, LitteralChaine, MorceauAdresse, OperandeRegle, RegleChamp, Route } from '../parser/ast.js';
import { texteSource } from '../parser/langues.js';
import { langueDuMot } from '../i18n/langues.js';
import { espacerLesTextes } from './typographie.js';
import type { TexteEnLangues, PartiesTexte, Reglages, GenreWidget, DispositionRI, ThemeRI, ServeurRI, OperandeRI, SourceRI, PasserelleRI, QuiPeut, Option, Etat, Application, Ecran, NoeudVue, Gestionnaire, Action, MorceauAdresseRI, Valeur, Test, Saisie, MorceauEmail, EnvoiEmailRI, RegleChampRI, FormesRI } from './types.js';
import { lireTouches, millisecondesDe } from '../analyse/interactions.js';
import { MILLISECONDES } from '../parser/interactions.js';

/** La cible d'un lien dans la RI : la page, l'ancre visée, ou l'adresse externe. */
function cibleDe(cible: string | undefined): { cible?: string; versAncre?: string; externe?: string } {
  if (cible === undefined) return {};
  const lue = lireCible(cible);
  if (lue.externe) return { externe: cible.trim() };
  return {
    ...(lue.page !== undefined && lue.page !== '' ? { cible: lue.page } : {}),
    ...(lue.ancre !== undefined ? { versAncre: lue.ancre } : {}),
  };
}

const DECLENCHEURS: Record<GenreEvenement, Gestionnaire['declencheur']> = {
  clic: 'clic',
  survol: 'survol',
  chargement: 'chargement',
  soumission: 'soumission',
  touche: 'touche',
  saisie: 'saisie',
  pauseSaisie: 'pauseSaisie',
  changement: 'changement',
  collage: 'collage',
  bas: 'bas',
  ordre: 'ordre',
  glisse: 'glisse',
  arrierePlan: 'arrierePlan',
  commandeMenu: 'commandeMenu',
  adresseVueWeb: 'adresseVueWeb',
  image: 'image',
  toucheScene: 'toucheScene',
  evenementSalon: 'evenementSalon',
  fermetureFenetre: 'fermetureFenetre',
};

/** Les touches sous leur forme canonique (l'analyse a déjà refusé celles qui n'existent pas). */
const touchesDe = (texte: string) => {
  const lu = lireTouches(texte);
  return 'touches' in lu ? lu.touches : texte;
};

/**
 * Construit la RI d'un programme sans erreur d'analyse. L'analyse a déjà
 * résolu les éléments visés et les types : on ne fait ici que traduire.
 */
export function construireRepresentation(
  programme: Programme,
  analyse: ResultatAnalyse,
): Application {
  const salonsApplication = salonsDeLApplication(programme.serveurs);
  // « lire un reglage » qu'une page lit sans identifiant : la route est un objet unique, et la passerelle l'ouvre.
  // « modifier moi dans "profil" » : la passerelle ouvre cette adresse-là, pas « profil/:id ».
  const viseesSeules = new Set([...analyse.reglesOperations.values()].filter((o) => o.seul).map((o) => o.regle));
  const lusSansId = new Set([...analyse.reglesSources].filter(([requete]) => !analyse.lecturesUn.has(requete)).map(([, regle]) => regle));
  const application: Application = {
    ...(salonsApplication ? { salons: salonsApplication } : {}),
    ecrans: programme.pages.map((page) => new Construction(page, analyse).ecran()),
    css: programme.styles.map((b) => b.css),
    ...(programme.stylesHumalis ? { stylesHumalis: programme.stylesHumalis } : {}),
    fichiersStyle: programme.fichiersStyle.map((f) => ({ chemin: f.chemin, ligne: f.ligne, ...(f.plateforme ? { plateforme: f.plateforme } : {}) })),
    partages: programme.partages.map((d) => etatDe(d, analyse)),
    // Une source à jeton secret passe par le premier serveur du programme : lui seul lit le secret.
    serveurs: avecServices(programme.serveurs, () => programme.serveurs.map((serveur, i) => {
      const salons = salonsDuServeur(serveur, programme.pages);
      const ri = { ...serveurRI(serveur, analyse), ...(salons ? { salons } : {}), ...(enServices(programme.serveurs) ? { projet: projetServices(serveur, programme.serveurs) } : {}) };
      // « synchronisee avec "notes" » : cette route sert aussi les changements et les envois par lot.
      const synchronisees = new Set((programme.formes?.donneesLocales ?? []).flatMap((d) => (d.synchronisee !== undefined ? [d.synchronisee.replace(/^\//, '')] : [])));
      for (const route of ri.routes) if (synchronisees.has(route.adresse.replace(/^\//, ''))) route.synchronisee = true;
      const passerelles = i === 0 ? programme.sources.flatMap((s) => passerelleDe(s, lusSansId, viseesSeules)) : [];
      const avecOutils = transcriptionDuServeur(outilsIaDuServeur(ri, serveur, programme, analyse), serveur, analyse);
      return passerelles.length ? { ...avecOutils, passerelles } : avecOutils;
    }), programme.sources, programme.fonctions, { programme, analyser: analyserSens, construire: construireRepresentation }),
    ...(programme.iasAppareil?.length ? { iasAppareil: programme.iasAppareil.map(({ type: _t, ...ia }) => ia) } : {}),
    ...(analyse.agentsAppareil?.size
      ? { agentsAppareil: [...analyse.agentsAppareil.values()].map((a) => agentAppareilRI(a, new Map((programme.definitionsOutils ?? []).map((f) => [f.nom, f])))) }
      : {}),
    ...(programme.iasAppareil?.length
      ? (() => {
          const schemas: Record<string, import('../analyse/ia-outils.js').SchemaIa> = {};
          const donneesServeur = programme.serveurs.find((s) => s.ia || s.iasNommees?.length)?.donnees ?? [];
          for (const nom of analyse.outilsIa?.formes ?? []) {
            const forme = formeIa(nom, donneesServeur, programme.typesDeclares ?? []);
            if (forme && !('erreur' in forme)) schemas[nom] = forme.schema;
          }
          return Object.keys(schemas).length ? { schemasIaAppareil: schemas } : {};
        })()
      : {}),
    sources: programme.sources.map(sourceRI),
    ...(programme.experiences?.length ? { experiences: programme.experiences.map(experienceRI) } : {}),
    ...(programme.theme ? { theme: themeRI(programme.theme) } : {}),
    ...(analyse.langues.langues.length > 1 ? { langues: analyse.langues.langues.map((l) => ({ code: l.code, nom: l.nomPropre })) } : {}),
    ...(analyse.langues.langues.length > 1 && programme.langues?.adresseParLangue ? { adresseParLangue: true, ligneAdresseParLangue: programme.langues.ligne } : {}),
    ...(programme.site
      ? {
          site: {
            ...(programme.site.nom !== undefined ? { nom: programme.site.nom } : {}),
            ...(programme.site.textes?.nom && textesEnLangues(programme.site.textes.nom, analyse) ? { nomLangues: textesEnLangues(programme.site.textes.nom, analyse)! } : {}),
            ...(programme.site.description !== undefined ? { description: programme.site.description } : {}),
            ...(programme.site.textes?.description && textesEnLangues(programme.site.textes.description, analyse) ? { descriptionLangues: textesEnLangues(programme.site.textes.description, analyse)! } : {}),
            ...(programme.site.image !== undefined ? { image: programme.site.image } : {}),
            ...(programme.site.logo !== undefined ? { logo: programme.site.logo } : {}),
            ...(programme.site.logoMac !== undefined ? { logoMac: programme.site.logoMac } : {}),
            ...(programme.site.adresse !== undefined ? { adresse: programme.site.adresse } : {}),
            ...(programme.site.version !== undefined ? { version: programme.site.version } : {}),
            ...(programme.site.numero !== undefined ? { numero: programme.site.numero } : {}),
            indexation: programme.site.indexation,
            ...(programme.site.erreurs ? { dureeErreurs: millisecondesDe(programme.site.erreurs) } : {}),
            ...(programme.site.horsLigne !== undefined ? { horsLigne: true } : {}),
            ...(programme.site.ton?.valeur === 'familier' ? { ton: 'familier' as const } : {}),
            ligne: programme.site.ligne,
          },
        }
      : {}),
    ...(programme.iconesDessinees?.length ? { iconesDessinees: programme.iconesDessinees } : {}),
    ...(programme.dossiersMedias?.length ? { dossiersMedias: programme.dossiersMedias.map((d) => ({ chemin: d.chemin, ligne: d.ligne })) } : {}),
    ...(programme.entete || programme.pied || programme.barreDessinee
      ? {
          disposition: {
            ...(programme.barreDessinee ? { barre: dispositionRI(programme.barreDessinee, analyse) } : {}),
            ...(programme.entete ? { entete: dispositionRI(programme.entete, analyse) } : {}),
            ...(programme.pied ? { pied: dispositionRI(programme.pied, analyse) } : {}),
          },
        }
      : {}),
    ...(programme.ouverture ? { ouverture: { ...dispositionRI(programme.ouverture, analyse), duree: programme.ouverture.duree ?? 1500 } } : {}),
    ...(programme.paquetsSwift?.length ? { paquetsSwift: programme.paquetsSwift } : {}),
    ...(programme.paquetsAndroid?.length ? { paquetsAndroid: programme.paquetsAndroid } : {}),
    ...(programme.paquetsWindows?.length ? { paquetsWindows: programme.paquetsWindows } : {}),
    ...(programme.paquetsCarte?.length ? { paquetsCarte: programme.paquetsCarte } : {}),
    ...(programme.formes ? { formes: formesRI(programme.formes, analyse) } : {}),
    ...(programme.liensProfonds ? { liensProfonds: programme.liensProfonds } : {}),
    ...(programme.misesAJour ? { misesAJour: programme.misesAJour } : {}),
    ...(programme.misesAJourMagasin ? { misesAJourMagasin: programme.misesAJourMagasin } : {}),
    ...(programme.vibrationAuToucher ? { vibrationAuToucher: programme.vibrationAuToucher } : {}),
    ...(programme.pagesGardees ? { pagesGardees: { preparer: programme.pagesGardees.preparer.map((p) => p.nom), jamais: programme.pagesGardees.jamais.map((p) => p.nom), ...(programme.pagesGardees.relireApres ? { relireApres: programme.pagesGardees.relireApres.ms } : {}), ligne: programme.pagesGardees.ligne } } : {}),
    ...(programme.ongletsApplication?.length ? { ongletsApplication: programme.ongletsApplication } : {}),
    ...(programme.barreLaterale ? { barreLaterale: programme.barreLaterale } : {}),
    ...(programme.barreSurOngletsSeulement ? { barreSurOngletsSeulement: true } : {}),
    ...(programme.dessins3d?.length ? { dessins3d: programme.dessins3d.map(({ type: _type, ...d }) => d) } : {}),
    composantsExternes: programme.composantsExternes.map((c) => ({ nom: c.nom, ...(c.chemin !== undefined ? { chemin: c.chemin } : {}), ligne: c.ligne, ...(c.module ? { module: true as const } : {}), ...(c.apple !== undefined ? { apple: c.apple } : {}), ...(c.android !== undefined ? { android: c.android } : {}), ...(c.windows !== undefined ? { windows: c.windows } : {}), ...(c.acces ? { acces: c.acces } : {}) })),
    fonctions: [...analyse.fonctions.values()].map(({ definition, retour, appels, types }) => ({
      nom: definition.nom,
      // Le type écrit (« avec a (point) ») passe avant celui des appels.
      parametres: definition.parametres.map((p, i) => ({ nom: p.nom, type: types?.[i] ?? typeParametre(appels.map((a) => a[i])), ...(p.type?.ouRien ? { ouRien: true as const } : {}) })),
      retour,
      ...(definition.retour?.ouRien ? { retourOuRien: true as const } : {}),
      ...(analyse.fonctionsQuiAttendent.has(definition.nom) ? { attend: true as const } : {}),
      ...(retour.genre === 'suite' ? { suite: true as const } : {}),
      ...(definition.calculNatif ? { calculNatif: definition.calculNatif } : {}),
      ...(definition.externe ? { externe: { ...definition.externe, ...(definition.retour ? {} : { rendVide: true as const }) } } : {}),
      corps: new Construction(
        { type: 'Page', nom: `fonction ${definition.nom}`, parametres: [], corps: [], ligne: definition.ligne },
        analyse,
      ).actionsDe(definition.corps),
      ligne: definition.ligne,
    })),
    composants: programme.composants.map((definition) => ({
      ...new Construction(analyse.pagesComposants.get(definition)!, analyse).ecran(),
      parametres: definition.parametres.map((p) => ({
        nom: p.nom,
        type: typeParametre(analyse.typesParametres.get(`${definition.nom}.${p.nom}`) ?? []),
      })),
    })),
  };
  // « test "double" : » : les essais de fonctions, traduits avant les espaces du français, comme les fonctions qu'ils
  // appellent (un texte attendu et un texte rendu passent par la même typographie).
  const essais = programme.tests.filter((t) => t.page === undefined && !t.monde);
  if (essais.length > 0) {
    const construction = new Construction({ type: 'Page', nom: 'essais', parametres: [], corps: [], ligne: 0 }, analyse);
    application.essais = essais.map((t) => ({
      nom: t.nom,
      ligne: t.ligne,
      verifications: t.etapes.flatMap((e): NonNullable<Application['essais']>[number]['verifications'] =>
        e.type === 'VerifierValeur' ? [{ ligne: e.ligne, valeur: construction.valeurDEssai(e.valeur), attendu: construction.valeurDEssai(e.attendu) }]
          : e.type === 'VerifierRefus' ? [{ ligne: e.ligne, valeur: construction.valeurDEssai(e.valeur), refus: e.message }]
            : []),
    }));
  }
  // Les espaces insécables du français dans les textes affichés : la langue de base est la première du bloc « langues ».
  const codes = analyse.langues.langues.map((l) => l.code);
  espacerLesTextes(application, codes[0] ?? 'fr', codes);
  // « programme : » écrit dans un terminal et dans des fichiers : ses textes gardent des espaces ordinaires (pas d'espace
  // insécable avant « : »), pour que la sortie se relise par d'autres programmes. Il est donc construit après.
  if (programme.programme) {
    application.programme = {
      corps: new Construction({ type: 'Page', nom: 'programme', parametres: [], corps: [], ligne: programme.programme.ligne }, analyse).actionsDe(programme.programme.corps),
      ligne: programme.programme.ligne,
    };
  }
  // « robot "…" : » et « monde "…" : » : déjà en unités du système international, gardés tels quels pour le lanceur.
  if (programme.robots?.length) application.robots = programme.robots;
  if (programme.mondes?.length) application.mondes = programme.mondes;
  // « micrologiciel pour "…" : » : construit comme le programme (ses textes vont au port série, sans espace insécable).
  if (programme.micrologiciel && analyse.carte) {
    application.micrologiciel = construireMicrologiciel(programme, analyse, (corps, ligne) => new Construction({ type: 'Page', nom: 'micrologiciel', parametres: [], corps: [], ligne }, analyse).actionsDe(corps), (e) => traduireValeur(e, analyse));
  }
  if (analyse.pilotes?.size) {
    application.pilotes = construirePilotes(analyse, (corps, ligne, nom) => new Construction({ type: 'Page', nom: `fonction ${nom}`, parametres: [], corps: [], ligne }, analyse).actionsDe(corps));
  }
  // Les requêtes de capture des pages qui portent un secret ou une adresse du .env : le service des comptes les refait.
  const captureDesPages = application.formes?.erreurArrive?.capture;
  const relais = captureDesPages && capturePour(captureDesPages, estRelayee);
  const relaisDans = application.serveurs.find((s) => s.nom === (serviceDesComptes(programme.serveurs)?.nom ?? programme.serveurs[0]?.nom));
  if (relais?.requetes.length && relaisDans) relaisDans.relaisErreurs = relais;
  if (application.site?.ton) for (const serveur of application.serveurs) serveur.ton = application.site.ton;
  if (application.site?.version) {
    for (const serveur of application.serveurs) serveur.version = application.site.version;
  }
  relierLesAppels(application);
  // Les fonctions qu'un noyau de la carte graphique appelle : chaque cible les traduit avec lui (gpu.ts).
  attacherFonctionsGpu(application);
  for (const serveur of application.serveurs) {
    const noms = new Set<string>();
    const vus = new Set<object>();
    const visiter = (objet: unknown) => {
      if (!objet || typeof objet !== 'object' || vus.has(objet)) return;
      vus.add(objet);
      const valeur = objet as { genre?: string; type?: string; nom?: string; valeur?: unknown };
      if (valeur.genre === 'appelCalculNatif' || valeur.type === 'appel' && !valeur.valeur) {
        const nom = valeur.nom!;
        if (!noms.has(nom)) {
          noms.add(nom);
          visiter(application.fonctions.find((f) => f.nom === nom)?.corps);
        }
      }
      Object.values(objet).forEach(visiter);
    };
    visiter(serveur);
    if (noms.size) serveur.calculsNatifs = application.fonctions.filter((f) => noms.has(f.nom));
  }
  // Les expériences sans source : le serveur reçoit leurs mesures et donne leurs résultats (src/cibles/serveur/experiences.ts).
  const experiencesDuServeur = (application.experiences ?? []).filter((e) => e.source === undefined);
  if (experiencesDuServeur.length) for (const serveur of application.serveurs) serveur.experiences = experiencesDuServeur;
  return unMicroALaFois(application);
}

const jetonRI = (j: JetonSource): JetonRI => ({ genre: j.genre, valeur: j.valeur, place: j.place });

/** Les formes : chaque corps passe par la page qui l'a représenté pendant l'analyse. */
function formesRI(formes: NonNullable<Programme['formes']>, analyse: ResultatAnalyse): FormesRI {
  const ecran = (forme: object): Ecran => new Construction(analyse.pagesFormes.get(forme)!, analyse).ecran();
  return {
    ...(formes.erreurArrive ? { erreurArrive: { capture: lireCapture('page', formes.erreurArrive, () => undefined), ligne: formes.erreurArrive.ligne } } : {}),
    widgets: formes.widgets.map(({ corps: _c, ...w }) => ({ ...w, ecran: ecran(formes.widgets.find((x) => x.nom === w.nom)!) })),
    activites: formes.activites.map((a) => ({ nom: a.nom, ecran: ecran(a), ligne: a.ligne })),
    raccourcisIcone: formes.raccourcisIcone,
    commandesVocales: formes.commandesVocales.map(({ corps: _c, ...c }, i) => ({ ...c, ecran: ecran(formes.commandesVocales[i]!) })),
    ...(formes.demarrage ? { demarrage: formes.demarrage } : {}),
    recherches: formes.recherches,
    tuiles: formes.tuiles.map(({ corps: _c, ...t }, i) => ({ ...t, ecran: ecran(formes.tuiles[i]!) })),
    minis: formes.minis,
    voitures: formes.voitures,
    menusClicDroit: formes.menusClicDroit.map(({ corps: _c, ...m }, i) => ({ ...m, ecran: ecran(formes.menusClicDroit[i]!) })),
    claviers: formes.claviers,
    ...(formes.partageRecu ? { partageRecu: { ecran: ecran(formes.partageRecu), ligne: formes.partageRecu.ligne } } : {}),
    fichiersOuverts: formes.fichiersOuverts.map((f) => ({ extensions: f.extensions, ecran: ecran(f), ligne: f.ligne })),
    boutonsNotification: formes.boutonsNotification.map((b) => ({ bouton: b.bouton, ecran: ecran(b), ligne: b.ligne })),
    donneesLocales: formes.donneesLocales,
  };
}

function sourceRI(source: Source): SourceRI {
  return {
    nom: source.nom,
    adresse: source.adresse ?? '',
    session: source.session,
    // Une source à session suit l'enveloppe des packs Astratra.
    enveloppe: source.enveloppe ?? (source.session ? 'data' : undefined),
    erreurDans: source.erreurDans ?? (source.session ? 'message' : undefined),
    entetes: source.entetes.map((e) => ({ nom: e.nom, valeur: e.valeur })),
    // Un jeton secret n'entre jamais ici : les pages appellent la passerelle du serveur.
    ...(source.jeton?.genre === 'secret' ? { passerelle: true } : {}),
    jetonPublic: source.jeton?.genre === 'public' ? { valeur: source.jeton.valeur, place: source.jeton.place } : undefined,
    cache: source.cache,
    essais: source.essais,
    delai: source.delai,
    donnees: source.donnees.map((d) => ({ nom: d.cle ?? d.nom, champs: d.champs.map((c) => ({ nom: c.nom, type: c.type, ...(c.depuis !== undefined ? { depuis: c.depuis } : {}) })) })),
    ...(source.routes.some((r) => r.regles.some((regle) => regle.rend !== undefined)) ? { avecRend: true as const } : {}),
  };
}

/** La passerelle d'une source à jeton secret : ses routes, et qui peut faire quoi par le serveur. */
function passerelleDe(source: Source, lusSansId: Set<RegleSource>, viseesSeules: Set<RegleSource>): PasserelleRI[] {
  if (source.jeton?.genre !== 'secret') return [];
  return [{
    source: source.nom,
    adresse: source.adresse ?? '',
    variable: source.jeton.valeur,
    place: source.jeton.place,
    entetes: source.entetes.map((e) => ({ nom: e.nom, valeur: e.valeur })),
    routes: source.routes.map((route) => {
      const droits: Record<'lire' | 'lireUn' | 'creer' | 'modifier' | 'supprimer', QuiPeut | null> = { lire: null, lireUn: null, creer: null, modifier: null, supprimer: null };
      for (const r of route.regles) if (r.qui !== undefined) droits[r.action === 'lire' && !r.liste ? 'lireUn' : r.action] = r.qui as QuiPeut;
      const objetUnique = route.regles.some((r) => r.action === 'lire' && !r.liste && lusSansId.has(r));
      return { adresse: route.adresse, droits, ...(objetUnique ? { objetUnique } : {}), seuls: route.regles.filter((r) => viseesSeules.has(r) || r.tout).map((r) => r.action), remplacement: route.regles.some((r) => r.action === 'modifier' && r.remplacement) };
    }),
    ...(source.cacheServeur !== undefined ? { cache: source.cacheServeur } : {}),
  }];
}

function dispositionRI(disposition: NonNullable<Programme['entete']>, analyse: ResultatAnalyse): DispositionRI {
  const page = analyse.pagesDispositions.get(disposition)!;
  return {
    ecran: { ...new Construction(page, analyse).ecran(), parametres: [] },
    options: disposition.styles.map((s) => {
      const option = optionCanonique(s.propriete, s.valeur, analyse.couleursTheme);
      return 'erreur' in option ? { nom: s.propriete, valeur: s.valeur } : { nom: option.propriete, valeur: option.valeur };
    }),
    classes: disposition.classes,
  };
}

function themeRI(theme: NonNullable<Programme['theme']>): ThemeRI {
  return {
    couleurs: theme.couleurs.map((c) => {
      const sombre = c.sombre ?? c.clair;
      return { nom: c.nom, clair: c.clair, sombre, encreClair: encreSur(c.clair), encreSombre: encreSur(sombre) };
    }),
    ...(theme.fond ? { page: { clair: theme.fond.clair, sombre: theme.fond.sombre } } : {}),
    ...(theme.texte ? { encre: { clair: theme.texte.clair, sombre: theme.texte.sombre } } : {}),
    polices: theme.polices.map((p) => ({ ...(p.role ? { role: p.role as NonNullable<ThemeRI['polices'][number]['role']> } : {}), nom: p.nom, ...(p.graisse !== undefined ? { graisse: p.graisse } : {}), ...(p.fichier ? { fichier: p.fichier } : {}) })),
    mode: (theme.mode?.valeur ?? 'automatique') as ThemeRI['mode'],
    largeur: (theme.largeur?.valeur ?? 'pleine') as ThemeRI['largeur'],
  };
}

/** « transcrire » dans le serveur : le module de transcription, avec la langue de l'application. */
function transcriptionDuServeur(ri: ServeurRI, serveur: Serveur, analyse: ResultatAnalyse): ServeurRI {
  if (!/"type":"Transcription"/.test(JSON.stringify([serveur.routes, serveur.taches ?? [], serveur.receveurs ?? []]))) return ri;
  return { ...ri, transcription: { langue: analyse.langues.langues[0]?.code ?? 'fr' } };
}

/**
 * Les outils IA rangés dans le serveur qui a l'IA : les schémas des formes (« comme demande ») et les listes
 * d'étiquettes (« classer … parmi […] »), écrits par les pages et par le serveur lui-même.
 */
function outilsIaDuServeur(ri: ServeurRI, serveur: Serveur, programme: Programme, analyse: ResultatAnalyse): ServeurRI {
  if (!serveur.ia && !serveur.iasNommees?.length) return ri;
  const outils = analyse.outilsIa ?? { formes: [], etiquettes: [], imagesPages: false };
  const schemas = outils.formes.flatMap((nom) => {
    const forme = formeIa(nom, serveur.donnees, programme.typesDeclares ?? []);
    return forme && !('erreur' in forme) ? [{ nom, schema: forme.schema }] : [];
  });
  const seSert = /"type":"(DemandeIa|ClassementIa)"/.test(JSON.stringify([serveur.routes, serveur.taches ?? [], serveur.receveurs ?? []]));
  return {
    ...ri,
    ...(schemas.length ? { iaSchemas: schemas } : {}),
    ...(outils.etiquettes.length ? { iaEtiquettes: outils.etiquettes } : {}),
    ...(seSert ? { iaServeur: true as const } : {}),
    ...(outils.imagesPages ? { iaImages: true as const } : {}),
  };
}

function serveurRI(serveur: Serveur, analyse: ResultatAnalyse): ServeurRI {
  const captureErreurs = serveur.captureErreurs ? lireCapture('serveur', serveur.captureErreurs, () => undefined) : undefined;
  const avantRequetes = serveur.avantRequetes?.length ? serveur.avantRequetes.map((a) => traduireAvantRequete(a, serveur, () => undefined)) : undefined;
  const requetesLibres = serveur.requetesLibres?.length
    ? serveur.requetesLibres.map((rl) => ({
        methode: rl.methode,
        chemin: rl.chemin,
        ...(rl.qui !== undefined ? { qui: rl.qui } : {}),
        ...(rl.parametres?.length ? { parametres: rl.parametres.map((p) => ({ nom: p.nom, type: p.type })) } : {}),
        corps: traduireRequeteLibre(rl, parametresDuChemin(rl.chemin), serveur, () => undefined),
        ligne: rl.ligne,
      }))
    : undefined;
  const fidelite = serveur.fidelite;
  const donneesComptes = new Set(serveur.donnees.filter((d) => d.comptes).map((d) => d.nom));
  const routeComptes = serveur.routes.find((r) => donneesComptes.has(r.regles[0]?.donnee ?? '') && !r.regles[0].soi);
  const routeMonCompte = serveur.routes.find((r) => r.regles[0]?.soi);
  const actionsSurSoi = new Set(routeMonCompte?.regles.filter((r) => r.soi).flatMap((r) => r.actions) ?? []);
  const champDe = (donnee: string, champ: string) => serveur.donnees.find((d) => d.nom === donnee)?.champs.find((c) => simplifier(c.nom) === simplifier(champ))?.nom ?? champ;
  const morceaux = (parties: PartieChaine[], donnee: string): MorceauEmail[] =>
    parties.map((p) => (p.type === 'variable' ? { champ: champDe(donnee, p.valeur.split('.')[1] ?? '') } : { texte: p.valeur }));
  const envoisRI = (apres: NonNullable<Route['apresCreation']>): EnvoiEmailRI[] =>
    apres.envois.map(({ destinataire, sujet, texte }) => ({
      destinataire: destinataire.genre === 'champ' ? { genre: 'champ', champ: champDe(apres.donnee, destinataire.champ) } : destinataire,
      sujet: morceaux(sujet, apres.donnee),
      texte: morceaux(texte, apres.donnee),
    }));
  const creationsRI = (apres: NonNullable<Route['apresCreation']>) =>
    apres.creations.map(({ donnee, valeurs, dans }) => ({
      donnee,
      valeurs: valeurs.map(({ champ, valeur }) => ({
        champ: champDe(donnee, champ),
        valeur: valeur.genre === 'champ' ? { genre: 'champ' as const, champ: champDe(apres.donnee, valeur.champ) } : valeur,
      })),
      ...(dans ? { dans: champDe(apres.donnee, dans.champ) } : {}),
    }));
  // « si facture.compte est dans … » : les noms de champs tels qu'ils sont déclarés.
  const conditionsRI = (route: (typeof serveur.routes)[number]) => {
    const donnee = route.regles[0].donnee;
    const propre = (o: OperandeRegle): OperandeRI => (o.genre === 'fiche' ? { genre: 'fiche', champ: o.champ === 'id' ? 'id' : champDe(donnee, o.champ) } : o);
    return Object.fromEntries(Object.entries(conditionsDeRoute(route)).map(([action, liste]) => [action, liste.map(({ qui, si }) => ({ qui, gauche: propre(si.gauche), dans: si.dans, droite: propre(si.droite) }))]));
  };
  // Les noms lus par une règle sont ceux des champs déclarés, accents compris.
  const reglePropre = (regle: RegleChamp, donnee: string): RegleChampRI => {
    switch (regle.genre) {
      case 'nombreDe':
        return { genre: 'nombreDe', liste: champDe(donnee, regle.liste) };
      case 'somme':
        return { ...regle, prix: champDe(regle.donnee, regle.prix), liste: champDe(donnee, regle.liste), ...(regle.plus !== undefined ? { plus: champDe(donnee, regle.plus) } : {}) };
      case 'auPlus':
        return { ...regle, prix: champDe(regle.donnee, regle.prix), par: champDe(donnee, regle.par) };
      default:
        return regle;
    }
  };
  return {
    ...(captureErreurs ? { captureErreurs } : {}),
    ...(avantRequetes?.length ? { avantRequetes } : {}),
    ...(requetesLibres?.length ? { requetesLibres } : {}),
    ...(serveur.journauxScelles?.length ? {
      journauxScelles: serveur.journauxScelles.map((j) => {
        const chemin = cheminDuJournal(j);
        const [parametre] = parametresDuChemin(chemin);
        return {
          nom: j.nom, ...(j.par !== undefined ? { par: j.par } : {}), chemin, ...(parametre !== undefined ? { parametre } : {}),
          ...(j.table ? { table: { nom: j.table.nom, ...(j.par !== undefined ? { colonne: j.colonne?.nom ?? j.par } : {}) } } : {}),
          ...(j.lecture ? { qui: j.lecture.qui } : {}), textes: j.textes.map(({ type, fr, en }) => ({ type, fr, ...(en !== undefined ? { en } : {}) })), ligne: j.ligne,
        };
      }),
    } : {}),
    ...(serveur.documentationApi ? { documentationApi: { pour: serveur.documentationApi.pour } } : {}),
    ...(serveur.journal ? { journal: { ...(serveur.journal.seuil ? { seuil: serveur.journal.seuil } : {}), ...(serveur.journal.json ? { json: true as const } : {}) } } : {}),
    nom: serveur.nom,
    ...(serveur.discussions?.length ? { discussions: serveur.discussions } : {}),
    ...(serveur.salles?.length ? { salles: serveur.salles } : {}),
    donnees: serveur.donnees.filter((d) => !d.comptes).map((d) => ({ nom: d.nom, ...(serveur.rolesDans && d.par === serveur.rolesDans.groupe ? { membres: 'fiche' as const } : serveur.rolesDans && d.nom === serveur.rolesDans.groupe ? { membres: 'groupe' as const } : {}), ...(d.ligne ? { ligne: d.ligne } : {}), ...(d.reponseSeule ? { reponseSeule: true } : {}), ...(d.par !== undefined ? { par: d.par } : {}), ...suppressionCompteRI(d, serveur), ...(d.table ? { table: { nom: d.table.nom, ...(d.table.identifiant !== undefined ? { identifiant: d.table.identifiant } : {}), ...(d.table.identifiants !== undefined ? { identifiants: d.table.identifiants } : {}), ligne: d.table.ligne } } : {}), ...(d.index?.length ? { index: d.index.map((idx) => idx.champs.map((c) => champDe(d.nom, c))) } : {}), champs: d.champs.map((c) => ({ nom: c.nom, type: c.type, ...(c.regle ? { regle: reglePropre(c.regle, d.nom) } : {}), ...(c.nonVide ? { nonVide: true } : {}), ...(c.propre ? { propre: true as const } : {}), ...(c.unique ? { unique: true as const } : {}), ...(c.enSecret ? { enSecret: true as const } : {}), ...(c.bornes ? { bornes: c.bornes } : {}), ...(c.avant !== undefined ? { avant: c.avant } : {}), ...(c.sens ? { sens: true as const } : {}), ...(d.table ? { ...(c.colonne !== undefined ? { colonne: c.colonne } : {}), ligne: c.ligne } : {}) })) })),
    ...(serveur.departs?.length
      ? { departs: serveur.departs.map((d) => ({ donnee: d.donnee, fiches: d.fiches.map((f) => Object.fromEntries(f.champs.map((c) => [champDe(d.donnee, c.champ), c.valeur]))) })) }
      : {}),
    routes: serveur.routes
      .filter((r) => r.regles.length > 0 && !donneesComptes.has(r.regles[0].donnee))
      .map((route) => {
        const droits = droitsDeRoute(route);
        const bon = analyse.bons.has(adresseNormalisee(route.adresse));
        const direct = analyse.directs.has(adresseNormalisee(route.adresse));
        return {
          adresse: route.adresse,
          ...(route.chemin !== undefined ? { chemin: route.chemin } : {}),
          ...(route.enveloppe
            ? {
                enveloppe: {
                  liste: route.enveloppe.liste,
                  ...(route.enveloppe.fiche !== undefined ? { fiche: route.enveloppe.fiche } : {}),
                  ...(route.enveloppe.avecRole ? { avecRole: true as const } : {}),
                  ...(route.enveloppe.message ? { message: { fr: route.enveloppe.message.fr, ...(route.enveloppe.message.en !== undefined ? { en: route.enveloppe.message.en } : {}) } } : {}),
                  ...(route.enveloppe.messageCreation ? { messageCreation: { fr: route.enveloppe.messageCreation.fr, ...(route.enveloppe.messageCreation.en !== undefined ? { en: route.enveloppe.messageCreation.en } : {}) } } : {}),
                  ...(route.enveloppe.messageModification ? { messageModification: { fr: route.enveloppe.messageModification.fr, ...(route.enveloppe.messageModification.en !== undefined ? { en: route.enveloppe.messageModification.en } : {}) } } : {}),
                },
              }
            : {}),
          donnee: route.regles[0].donnee,
          droits,
          ...(route.regles.some((r) => r.verificationHumaine) ? { verificationHumaine: true } : {}),
          ...(route.interne ? { interne: route.interne } : {}),
          ...(Object.keys(conditionsDeRoute(route)).length ? { conditions: conditionsRI(route) } : {}),
          ...(route.apresCreation?.notifications?.length ? { notifications: route.apresCreation.notifications.map((n) => traduireNotification(n, serveur.donnees.find((d) => d.nom === route.regles[0].donnee)!, serveur, () => undefined)) } : {}),
          ...(route.apresPaiement ? { ligneApresPaiement: route.apresPaiement.ligne, apresPaiement: traduireApresPaiement(route.apresPaiement, serveur.donnees.find((d) => d.nom === route.apresPaiement!.donnee)!, serveur, () => undefined), payables: serveur.donnees.find((d) => d.nom === route.apresPaiement!.donnee)!.champs.filter((c) => c.type.genre === 'nombre').map((c) => c.nom) } : {}),
          ...(route.actions?.length ? { actions: route.actions.map((a) => ({ nom: a.nom, qui: a.qui, ...(a.parametres?.length ? { parametres: a.parametres.map((p) => ({ nom: p.nom, type: p.type })) } : {}), corps: traduireAction(a, serveur, () => undefined), ligne: a.ligne })) } : {}),
          ...(route.resumes?.length ? { resumes: route.resumes.map((r) => traduireResume(r, serveur, () => undefined)) } : {}),
          ...(bon ? { bon } : {}),
          ...(direct ? { direct } : {}),
          ...(route.apresCreation?.envois.length ? { envois: envoisRI(route.apresCreation) } : {}),
          ...(route.apresCreation?.corps ? { apresCreation: traduireApresCreation(route.apresCreation.corps, serveur.donnees.find((d) => d.nom === route.apresCreation!.donnee)!, serveur, () => undefined, route) } : {}),
          ...(route.apresModification ? { apresModification: traduireApresCreation(route.apresModification.corps, serveur.donnees.find((d) => d.nom === route.apresModification!.donnee)!, serveur, () => undefined, route, 'modifier') } : {}),
          ...(route.apresCreation?.creations.length ? { creations: creationsRI(route.apresCreation) } : {}),
          ...(route.droitsServices?.length ? { droitsServices: route.droitsServices.map((d) => ({ serveur: d.serveur, actions: d.actions, ...(d.faire !== undefined ? { faire: simplifier(d.faire).replace(/_/g, '-') } : {}) })) } : {}),
          ...(route.cache ? { cache: route.cache.secondes } : {}),
          ligne: route.ligne,
        };
      }),
    ...(routeComptes ? { routeComptes: { adresse: routeComptes.adresse, ...(routeComptes.chemin !== undefined ? { chemin: routeComptes.chemin } : {}), droits: droitsDeRoute(routeComptes), ligne: routeComptes.ligne } } : {}),
    ...(routeMonCompte ? { routeMonCompte: { adresse: routeMonCompte.adresse, ...(routeMonCompte.chemin !== undefined ? { chemin: routeMonCompte.chemin } : {}), ligne: routeMonCompte.ligne, lire: actionsSurSoi.has('lire'), supprimer: actionsSurSoi.has('supprimer') } } : {}),
    ...(serveur.emails ? { emails: true } : {}),
    ...(serveur.invitations ? { invitations: serveur.invitations.page } : {}),
    ...(serveur.inscriptionLibre ? { inscriptionLibre: serveur.inscriptionLibre } : {}),
    ...(serveur.motDePasseOublie ? { motDePasseOublie: serveur.motDePasseOublie.page } : {}),
    ...(serveur.connexionGoogle !== undefined ? { connexionGoogle: true } : {}),
    ...(serveur.connexionApple !== undefined ? { connexionApple: true } : {}),
    ...(serveur.connexionCleAcces !== undefined ? { connexionCleAcces: true } : {}),
    ...(serveur.doubleAuthentification !== undefined ? { doubleAuthentification: true } : {}),
    ...(serveur.moyensDouble ? { moyensDouble: serveur.moyensDouble } : {}),
    ...(serveur.appareilsConfiance ? { appareilsConfiance: serveur.appareilsConfiance.jours } : {}),
    ...(serveur.codeMotDePasse !== undefined ? { codeMotDePasse: true } : {}),
    ...(serveur.roles?.length ? { roles: serveur.roles } : {}),
    ...(serveur.rolesDans ? { rolesDans: { groupe: serveur.rolesDans.groupe, selon: serveur.rolesDans.selon } } : {}),
    ...(serveur.refusDans ? { refusDans: serveur.refusDans.cle } : {}),
    ...(serveur.textesRefus
      ? {
          textesRefus: Object.fromEntries(
            Object.entries(serveur.textesRefus)
              .filter(([, v]) => v !== undefined)
              .map(([k, v]) => [k, { fr: v!.fr, ...(v!.en !== undefined ? { en: v!.en } : {}) }]),
          ),
        }
      : {}),
    ...(analyse.changeDeRole ? { changeDeRole: true } : {}),
    ...(analyse.changeDeCompte ? { changeDeCompte: true } : {}),
    ...(serveur.champsCompte?.length ? { champsCompte: serveur.champsCompte.map((c) => ({ nom: c.nom, type: c.type })) } : {}),
    ...(analyse.activeNotifications ? { activeNotifications: true } : {}),
    ...(serveur.paiements ? { paiements: true } : {}),
    ...(serveur.droitIa ? { droitIa: serveur.droitIa.qui } : {}),
    ...(serveur.iasNommees?.length ? { ias: [...(serveur.ia ? [''] : []), ...serveur.iasNommees.map((n) => n.nom)] } : {}),
    ...(serveur.agents?.length
      ? {
          agents: serveur.agents.map((a) => ({
            nom: a.nom,
            ia: a.ia ?? '',
            consignes: a.consignes?.texte ?? '',
            outils: a.outils.filter((o) => o.genre !== 'fonction').map((o) => (o.genre === 'lire' ? { genre: 'lire' as const, donnee: o.donnee } : o.genre === 'faire' ? { genre: 'faire' as const, action: o.action, donnee: o.donnee, ...(o.accord !== undefined ? { accord: o.accord } : {}) } : o.genre === 'mcp' ? { genre: 'mcp' as const, source: o.source, ...(o.accord !== undefined ? { accord: o.accord } : {}) } : { genre: 'confier' as const, agent: (o as { agent: string }).agent })),
            ...(a.maxEtapes ? { maxEtapes: a.maxEtapes.valeur } : {}),
            ...(a.maxEuros ? { maxEuros: a.maxEuros.valeur } : {}),
            ...(a.memoire ? { memoire: true as const } : {}),
          })),
        }
      : {}),
    ...(serveur.routes.some((r) => r.droitAgent)
      ? { routesAgents: serveur.routes.filter((r) => r.droitAgent).map((r) => ({ adresse: r.adresse, agent: r.droitAgent!.agent, qui: r.droitAgent!.qui })) }
      : {}),
    ...(serveur.routes.some((r) => r.droitsMcp?.length)
      ? {
          routesMcp: serveur.routes
            .filter((r) => r.droitsMcp?.length)
            .map((r) => ({
              adresse: r.adresse,
              outils: r.droitsMcp!.map((d) =>
                d.genre === 'lire'
                  ? { genre: 'lire' as const, donnee: d.donnee, qui: d.qui }
                  : { genre: 'faire' as const, action: d.action, donnee: d.donnee, qui: d.qui, ...(d.accord !== undefined ? { accord: d.accord } : {}) },
              ),
            })),
        }
      : {}),
    ...(serveur.documents?.length ? { documents: serveur.documents.map((d) => ({ nom: d.nom, donnee: d.donnee, lignes: traduireDocument(d, serveur, () => undefined) })) } : {}),
    ...(serveur.taches?.length ? { taches: serveur.taches.map((t, i) => ({ nom: `tache-${i + 1}`, frequence: t.frequence, corps: traduireTache(t, serveur, () => undefined) })) } : {}),
    ...(serveur.websockets?.length ? { websockets: serveur.websockets.map((ws) => ({ nom: ws.nom, pour: ws.pour, ...traduireWebsocket(ws, serveur, () => undefined), ligne: ws.ligne })) } : {}),
    // L'analyse a déjà vérifié le bloc : ses deux lignes sont là, et le champ existe sous ce nom ou un nom voisin (accents).
    ...(fidelite?.gain && fidelite.objectif
      ? {
          fidelite: {
            champ: serveur.donnees.find((d) => d.nom === fidelite.donnee)?.champs.find((c) => simplifier(c.nom) === simplifier(fidelite.champ))?.nom ?? fidelite.champ,
            donnee: fidelite.donnee,
            tampons: fidelite.gain.tampons,
            statut: fidelite.gain.statut,
            objectif: fidelite.objectif.tampons,
            recompense: fidelite.objectif.recompense,
          },
        }
      : {}),
  };
}

/** Le type d'un paramètre : celui de tous ses usages s'ils sont d'accord, sinon inconnu. */
function typeParametre(types: TypeValeur[]): TypeValeur {
  const connus = types.filter((t) => t.genre !== 'inconnu');
  if (connus.length === 0) return INCONNU;
  const premier = JSON.stringify(connus[0]);
  return connus.every((t) => JSON.stringify(t) === premier) ? connus[0] : INCONNU;
}

function etatDe(declaration: DeclarationVariable, analyse: ResultatAnalyse): Etat {
  const etat: Etat = {
    nom: declaration.nom,
    type: analyse.types.get(declaration) ?? INCONNU,
    initiale: traduireValeur(declaration.valeur, analyse),
    ligne: declaration.ligne,
  };
  if (declaration.options?.memorisee) etat.memorisee = true;
  if (declaration.options?.horsLigne) etat.horsLigne = true;
  if (declaration.options?.secret) etat.secret = true;
  if (analyse.facultatives.has(declaration)) etat.facultatif = true;
  if (declaration.fichierDonnees) etat.lectureSeule = true;
  if (declaration.options?.locale) {
    etat.locale = declaration.options.locale;
    // L'exemple ne servait qu'à donner son type à l'analyse : la liste est lue dans la base de l'appareil.
    if (etat.initiale.type === 'liste') etat.initiale = { ...etat.initiale, elements: [] };
  }
  return etat;
}

/** Les éléments d'écran d'une ligne. */
const WIDGETS = new Set(['reunion', 'ondeMicro', 'icone', 'badge', 'avatar', 'progression', 'chargement', 'etoiles', 'compteur', 'qr', 'signature', 'fichier', 'audio', 'video', 'selecteurLangue', 'vueWeb', 'vueDocument', 'verificationHumaine']);
/** Les options qui ne sont pas des styles (elles ne font pas de classe CSS). */
const REGLAGES = new Set(['icone', 'seule', 'couvre', 'commandes', 'description', 'decoratif', 'photo', 'modifiable', 'ouvert', 'plusieurs', 'pourcentage', 'automatique', 'visibles', 'transcription', 'boucle', 'scripts', 'onde']);

/** Un texte qui a des {valeurs}, dans l'une de ses langues. */
const avecDesValeurs = (texte: LitteralChaine): boolean => texte.parties.some((p) => p.type !== 'texte') || (texte.versions ?? []).some((v) => v.parties.some((p) => p.type !== 'texte'));

/** Un texte écrit avec « avec mise en forme » : « `code` », déjà lu dans un texte écrit, redevient ce que la personne a tapé. */
function aLireMisEnForme(valeur: Valeur): Valeur {
  if (valeur.type !== 'texte') return valeur;
  const parties = (liste: typeof valeur.parties): typeof valeur.parties => liste.map((p) => ('texte' in p ? { texte: p.code ? `\`${p.texte}\`` : p.texte } : p));
  return { ...valeur, parties: parties(valeur.parties), ...(valeur.versions ? { versions: valeur.versions.map((v) => ({ ...v, parties: parties(v.parties) })) } : {}) };
}

/** « activite en direct "appel" » du nom de la variable d'un appel « partout » : elle s'affiche avec lui, et disparaît avec lui. */
function relierLesAppels(application: Application): void {
  const activites = new Map((application.formes?.activites ?? []).map((a) => [a.nom, a]));
  if (!activites.size) return;
  const voir = (noeud: unknown): void => {
    if (noeud === null || typeof noeud !== 'object') return;
    const n = noeud as Extract<Action, { type: 'voix' }>;
    if (n.type === 'voix' && n.operation === 'parler' && n.partout && activites.has(n.variable)) {
      n.activite = n.variable;
      activites.get(n.variable)!.appel = true;
    }
    Object.values(noeud).forEach(voir);
  };
  voir([application.ecrans, application.composants, application.disposition]);
}

class Construction {
  /** Les états cachés des onglets et des blocs dépliables, ajoutés à l'état de l'écran. */
  private readonly caches: Etat[] = [];
  private readonly localesChargees = new Map<DeclarationVariable, string>();
  /** Les boucles réécrites jusqu'ici (boucles.ts) : leurs variables ajoutées portent ce numéro. */
  private bouclesChangees = 0;
  private aDesSequences = false;
  /** Les calculs des blocs ouverts, et les conditions qui les entourent (calculs-de-bloc.ts). */
  private readonly calculsDeBloc: CalculDeBloc[] = [];
  private readonly conditionsOuvertes: { test: Test; vrai: boolean }[] = [];

  /** Les champs d'une modification : vers une source, le nom écrit, ou celui du champ de la page comme pour un envoi. */
  private champsEnvoyes(champs: ChampEnvoye[], source: string | undefined): { champ: string; valeur: Valeur }[] {
    return champs.map((c) => ({ champ: source === undefined ? simplifier(c.champ) : this.nomDansLApi(source, c.champ) ?? (c.libelle ? camel(c.champ) : c.champ), valeur: this.valeur(c.valeur) }));
  }

  /** « horodatage : texte depuis "le" » : « avec horodatage = … » envoie « le ». */
  private nomDansLApi(source: string, nom: string): string | undefined {
    return this.analyse.nomsDansLesApis.get(source)?.get(nomDansLaPage(nom));
  }

  /** Les noms écrits dans une requête (« titre = … ») ; vers une source, ceux de l'API. */
  private clesDeLaRequete(requete: Requete): { cles?: (string | undefined)[] } {
    const { source, cles } = requete;
    if (source === undefined || !this.analyse.nomsDansLesApis.has(source) || this.analyse.lecturesUn.has(requete)) return cles ? { cles } : {};
    const trouvees = requete.donnees.map((d, i) => {
      const nom = cles?.[i] ?? (d.type === 'Reference' || d.type === 'Champ' ? d.nom : undefined);
      return (nom !== undefined ? this.nomDansLApi(source, nom) : undefined) ?? cles?.[i];
    });
    return trouvees.some((c) => c !== undefined) ? { cles: trouvees } : {};
  }

  private initialeLocale(instruction: DeclarationVariable): Valeur {
    const depart = this.analyse.symbolique.expressionsFormules.has(instruction.valeur)
      ? traduireEnFormuleExacte(instruction.valeur, this.analyse, (e) => this.valeur(e))
      : this.valeur(instruction.valeur);
    const nom = this.localesChargees.get(instruction);
    return nom === undefined ? depart : { type: 'localeChargee', cache: { type: 'variable', nom }, depart };
  }

  constructor(
    private readonly page: Page,
    private readonly analyse: ResultatAnalyse,
  ) {}

  ecran(): Ecran {
    const etat: Ecran['etat'] = [];
    const calculs: Ecran['calculs'] = [];
    const vue: NoeudVue[] = [];
    const gestionnaires: Gestionnaire[] = [];
    for (const declaration of localesChargeesDansVue(this.page.corps)) {
      const nom = `humalis_partie_locale_${declaration.ligne}`;
      this.localesChargees.set(declaration, nom);
      this.caches.push({ nom, type: this.analyse.types.get(declaration) ?? INCONNU, facultatif: true, initiale: { type: 'rien' }, ligne: declaration.ligne });
    }
    const persistance = actionsPersistanceVue(this.page.corps, (instruction) => this.actions([instruction]), false);
    if (persistance.length) gestionnaires.push({ declencheur: 'chargement', cibles: [], actions: persistance, ligne: persistance[0]?.ligne ?? this.page.ligne });

    const recherchesSens: NonNullable<Ecran['recherchesSens']> = [];
    const sequences: SequenceRI[] = [];
    this.aDesSequences = this.page.corps.some((i) => i.type === 'Sequence');
    for (const instruction of this.page.corps) {
      if (instruction.type === 'Sequence') {
        sequences.push(sequenceDe(instruction, (e) => this.valeur(e)));
        continue;
      }
      // « calcul proches = les 5 plus proches de … parmi article » : une liste, remplie par le serveur.
      if (instruction.type === 'Variable' && instruction.calcul && instruction.valeur.type === 'PlusProches') {
        const p = instruction.valeur;
        etat.push({ nom: instruction.nom, type: this.analyse.types.get(instruction) ?? INCONNU, initiale: { type: 'liste', elements: [] }, ligne: instruction.ligne });
        const brute = this.analyse.recherchesSens.get(p) ?? p.donnee;
        recherchesSens.push({ variable: instruction.nom, adresse: brute.startsWith('/') ? brute : adresseNormalisee(brute), donnee: p.donnee, nombre: p.nombre, texte: this.valeur(p.texte), ligne: instruction.ligne });
        continue;
      }
      if (instruction.type === 'Variable' && instruction.calcul) {
        calculs.push({
          nom: instruction.nom,
          type: this.analyse.types.get(instruction) ?? INCONNU,
          valeur: this.valeur(instruction.valeur),
          ...(this.analyse.facultatives.has(instruction) ? { facultatif: true } : {}),
          ligne: instruction.ligne,
        });
      } else if (instruction.type === 'Variable') {
        etat.push({ ...etatDe(instruction, this.analyse), initiale: this.valeur(instruction.valeur) });
      } else if (instruction.type === 'Evenement') {
        gestionnaires.push(this.gestionnaire(instruction));
      } else if (instruction.type === 'Minuterie') {
        // Une minuterie écrite dans la page démarre à son ouverture.
        gestionnaires.push({ declencheur: 'minuterie', cibles: [], actions: this.actions([instruction]), ligne: instruction.ligne });
      } else {
        vue.push(...this.vue([instruction], gestionnaires));
      }
    }

    return {
      nom: this.page.nom,
      etat: [...etat, ...this.caches],
      calculs,
      ...(recherchesSens.length ? { recherchesSens } : {}),
      vue,
      gestionnaires,
      ...(this.page.parametres.length > 0 ? { parametresAdresse: this.page.parametres } : {}),
      ...(this.page.adresse !== undefined ? { adresse: this.page.adresse } : {}),
      ...(this.page.parent !== undefined ? { parent: this.page.parent } : {}),
      ...(this.page.filtres?.length ? { filtres: this.page.filtres.map((f) => ({ nom: f.nom, ...(f.nombre ? { nombre: true } : {}) })) } : {}),
      ...(this.page.reservee ? { reservee: { qui: this.page.reservee.qui, sinon: this.page.reservee.sinon ?? 'connexion' } } : {}),
      ...etatsRequetesDe(this.page, this.analyse),
      ...(this.page.reglages ? { reglages: true } : {}),
      ...(this.page.pleineFenetre ? { pleineFenetre: true } : {}),
      ...(this.page.barreSysteme ? { barreSysteme: { ...(this.page.barreSysteme.icone !== undefined ? { icone: this.page.barreSysteme.icone } : {}), ...(this.page.barreSysteme.nombre !== undefined ? { nombre: this.page.barreSysteme.nombre } : {}) } } : {}),
      ...(this.page.appareil ? { appareil: this.page.appareil } : {}),
      ...(this.page.dessin ? { dessin: { ...this.page.dessin, ...(this.page.pleineFenetre ? { pleine: true as const } : {}) } } : {}),
      ...(this.page.sansEntete ? { sansEntete: true } : {}),
      ...(this.page.sansPied ? { sansPied: true } : {}),
      ...(this.page.apercu
        ? {
            apercu: {
              ...(this.page.apercu.titre ? { titre: this.valeur(this.page.apercu.titre) } : {}),
              ...(this.page.apercu.description ? { description: this.valeur(this.page.apercu.description) } : {}),
              ...(this.page.apercu.image ? { image: this.valeur(this.page.apercu.image) } : {}),
              indexation: this.page.apercu.indexation,
            },
          }
        : {}),
      ...(sequences.length > 0 ? { sequences } : {}),
      ligne: this.page.ligne,
    };
  }

  private gestionnaire(evenement: Extract<Instruction, { type: 'Evenement' }>): Gestionnaire {
    const declencheur = DECLENCHEURS[evenement.genre];
    const cibles = this.analyse.cibles.get(evenement) ?? [];
    return {
      declencheur,
      cibles,
      // « ecart » (a chaque image) et « point » (touche une scène) : des locales en tête (jeux.ts).
      actions: this.avecSesCalculs([...localesEvenement({ declencheur, cibles, actions: [], ligne: evenement.ligne }, evenement.corps), ...this.actions(evenement.corps)]),
      ...(evenement.touches !== undefined ? { touches: touchesDe(evenement.touches) } : {}),
      ...(evenement.sens !== undefined ? { sens: evenement.sens } : {}),
      // « arrete d'ecrire » attend 300 millisecondes, sauf si une autre durée est écrite.
      ...(evenement.genre === 'pauseSaisie' ? { millisecondes: evenement.duree ? millisecondes(evenement.duree) : 300 } : {}),
      ...(evenement.tantQue ? { tantQue: testSansCalculsDeBloc(this.test(evenement.tantQue), this.calculsDeBloc) } : {}),
      ...(evenement.genre === 'bas' ? { bouton: evenement.bouton === undefined ? 'Voir plus' : evenement.bouton } : {}),
      ...(evenement.variable !== undefined ? { variable: evenement.variable } : {}),
      ...(evenement.menuApplication !== undefined ? { menu: evenement.menuApplication, titreCommande: evenement.titreCommande } : {}),
      ligne: evenement.ligne,
    };
  }

  /** Les actions d'un événement, avec les calculs du bloc où il est écrit. */
  private avecSesCalculs(actions: Action[]): Action[] {
    return avecCalculsDeBloc(actions, this.calculsDeBloc);
  }

  /** Une branche d'un « si » de la vue. */
  private branche(instructions: Instruction[], gestionnaires: Gestionnaire[], test: Test, vrai: boolean): NoeudVue[] {
    this.conditionsOuvertes.push({ test, vrai });
    const noeuds = this.vue(instructions, gestionnaires);
    this.conditionsOuvertes.pop();
    return noeuds;
  }

  /**
   * Les nœuds de la vue. Un événement écrit dans un « si » ou un bloc
   * rejoint `gestionnaires` : ceux de la page, ou ceux de la
   * boucle qui l'entoure, dont il voit la variable.
   */
  private vue(instructions: Instruction[], gestionnaires: Gestionnaire[]): NoeudVue[] {
    const noeuds: NoeudVue[] = [];
    const avant = this.calculsDeBloc.length;

    for (const instruction of instructions) {
      switch (instruction.type) {
        case 'Element': {
          const noeud = instruction.element === 'marqueur' ? this.marqueur(instruction) : this.element(instruction);
          noeuds.push(...(noeud.type === 'element' && noeud.genre === 'image' ? imageAuChoix(noeud) : [noeud]));
          // « bouton "Reprendre" vers "lecteur" » : un clic qui fait « rediriger vers "lecteur" », avec ses paramètres.
          if (instruction.element === 'bouton' && instruction.cible !== undefined && noeud.type === 'element') {
            // « bouton "Acheter" vers "https://…" » : le site s'ouvre à côté ; ses {…} lisent les variables de la page.
            const externe = lireCible(instruction.cible).externe;
            gestionnaires.push({
              declencheur: 'clic',
              cibles: [noeud.id],
              actions: this.avecSesCalculs([{
                type: 'navigation',
                ecran: externe && instruction.cibleParties ? this.valeur({ type: 'Chaine', parties: instruction.cibleParties, ligne: instruction.ligne }) : { type: 'texte', parties: [{ texte: externe ? instruction.cible.trim() : instruction.cible }] },
                ...(instruction.arguments?.length ? { arguments: instruction.arguments.map((a) => ({ nom: a.nom, valeur: this.valeur(a.valeur) })) } : {}),
                ...(externe ? { nouvelOnglet: true as const } : {}),
              }]),
              ligne: instruction.ligne,
            });
          }
          break;
        }

        // La simulation dans une page.
        case 'SimulationPage':
          noeuds.push({ type: 'simulation', id: `simulation-${instruction.monde}`, monde: instruction.monde, avec: instruction.avec, largeur: instruction.largeur, hauteur: instruction.hauteur, ligne: instruction.ligne });
          break;

        // Les jeux (jeux.ts) : la scène et ses formes.
        case 'Scene':
          noeuds.push(sceneDe(instruction, { valeur: (e) => this.valeur(e), vue: (i) => this.vue(i, gestionnaires) }));
          break;
        case 'Materiau':
          // Donné aux scènes 3d de la page (sceneDe, src/ri/jeux.ts).
          break;
        case 'FormeScene':
          noeuds.push(formeDe(instruction, { valeur: (e) => this.valeur(e), vue: (i) => this.vue(i, gestionnaires) }, this.aDesSequences));
          break;

        case 'TableauDonnees':
          noeuds.push({ type: 'tableauDonnees', id: `tableau-${ligneLocale(instruction.ligne)}`, tableau: this.valeur(instruction.valeur), parPage: instruction.parPage ?? 50, ligne: instruction.ligne });
          break;

        case 'Graphique':
          noeuds.push(graphiqueDe(instruction, `graphique-${ligneLocale(instruction.ligne)}`, (e) => this.valeur(e), this.analyse.couleursTheme, {
            serie: (texte) => this.enLangues(texte),
            message: (fr) => messageEnLangues(fr, this.analyse.langues.langues.map((l) => l.code)),
          }));
          break;

        // « afficher "…" » dans la page place un texte, comme « texte "…" ».
        case 'Action':
          if (instruction.action === 'afficher') {
            noeuds.push({
              type: 'element',
              id: `texte_ligne_${ligneLocale(instruction.ligne)}`,
              genre: 'texte',
              contenu: this.valeur(instruction.arguments[0]),
              options: [],
              classes: [],
              ligne: instruction.ligne,
            });
          }
          break;

        case 'Condition': {
          const test = this.test(instruction.test);
          noeuds.push({
            type: 'condition',
            test,
            alors: [...localePointVue(instruction.test, instruction.alors, instruction.ligne), ...this.branche(instruction.alors, gestionnaires, test, true)],
            sinon: this.branche(instruction.sinon, gestionnaires, test, false),
            ligne: instruction.ligne,
          });
          break;
        }

        case 'Boucle': {
          const dansLaBoucle: Gestionnaire[] = [];
          const typeVariable = this.analyse.types.get(instruction) ?? INCONNU;
          const repetition: Extract<NoeudVue, { type: 'repetition' }> = {
            type: 'repetition',
            variable: instruction.variable,
            typeVariable,
            liste: this.listeDeBoucle(instruction),
            corps: this.vue(instruction.corps, dansLaBoucle),
            gestionnaires: dansLaBoucle,
            ...(instruction.deplacement ? { deplacement: true } : {}),
            ...(instruction.animation ? { animation: true } : {}),
            ligne: instruction.ligne,
          };
          changerDepuisLaVue(repetition, { genre: 'liste', de: typeVariable }, new Map([...this.calculsDeLaPage(), ...this.calculsDeBloc.map((c) => [c.nom, c.valeur] as const)]), () => ++this.bouclesChangees);
          noeuds.push(repetition);
          break;
        }

        case 'Evenement':
          gestionnaires.push(this.gestionnaire(instruction));
          break;

        case 'SousPage':
          noeuds.push({ type: 'sousPage', ligne: instruction.ligne });
          break;

        case 'Fenetre': {
          const titreLangues = traductionsDuTexte(instruction.titre, this.analyse);
          const descriptionLangues = instruction.description !== undefined ? traductionsDuTexte(instruction.description, this.analyse) : undefined;
          noeuds.push({
            type: 'fenetre',
            id: this.analyse.fenetres.get(instruction) ?? `fenetre_ligne_${ligneLocale(instruction.ligne)}`,
            titre: instruction.titre,
            ...(titreLangues ? { titreLangues } : {}),
            ...(instruction.description !== undefined ? { description: instruction.description } : {}),
            ...(descriptionLangues ? { descriptionLangues } : {}),
            ...(instruction.obligatoire ? { obligatoire: true } : {}),
            classes: instruction.classes,
            corps: this.vue(instruction.corps, gestionnaires),
            ligne: instruction.ligne,
          });
          break;
        }

        case 'Bloc': {
          const dehors = gestionnaires.length;
          noeuds.push(instruction.genre === 'carte' ? this.carte(instruction, gestionnaires) : { ...this.bloc(instruction, gestionnaires), ...(instruction.plateforme ? { plateforme: instruction.plateforme } : {}), ...(instruction.natif ? { natif: instruction.natif } : {}) } as NoeudVue);
          // « sur site : » : ses événements ne valent que là aussi, même quand l'élément qu'ils écoutent est écrit dehors.
          if (instruction.plateforme) for (const g of gestionnaires.slice(dehors)) g.plateforme ??= instruction.plateforme;
          break;
        }

        case 'CodeDocumentation':
          noeuds.push({ type: 'codeDocumentation', ...(instruction.langage ? { langage: instruction.langage } : {}), ...(instruction.frappe ? { frappe: instruction.frappe } : {}), code: instruction.code, ligne: instruction.ligne });
          break;

        case 'TableauDocumentation':
          noeuds.push({ type: 'tableauDocumentation', legende: this.valeur(instruction.legende!), colonnes: instruction.colonnes.map((c) => this.valeur(c)), rangees: instruction.rangees.map((r) => r.map((c) => this.valeur(c))), ligne: instruction.ligne });
          break;

        case 'Formulaire':
          noeuds.push({
            type: 'formulaire',
            id:
              this.analyse.elements.get(this.page)?.formulaires.find((f) => f.noeud === instruction)?.id ??
              `formulaire_ligne_${instruction.ligne}`,
            nom: instruction.nom,
            ...(instruction.reglages ? { reglages: true } : {}),
            ...(instruction.classes ? { classes: instruction.classes } : {}),
            corps: this.vue(instruction.corps, gestionnaires),
            ligne: instruction.ligne,
          });
          break;

        case 'Composant':
          noeuds.push({
            type: 'composant',
            nom: instruction.nom,
            proprietes: instruction.proprietes.map((p) => ({ nom: p.nom, valeur: this.valeur(p.valeur) })),
            ligne: instruction.ligne,
          });
          break;

        case 'DeclarationSymbole':
          for (const nom of instruction.noms) {
            const symbole: CalculDeBloc = {
              type: 'locale',
              nom,
              typeValeur: { genre: 'formule' },
              valeur: { type: 'symbolique', noeud: { genre: 'symbole', nom, ligne: instruction.ligne }, ligne: instruction.ligne },
              ligne: instruction.ligne,
            };
            noeuds.push(symbole);
            this.calculsDeBloc.push(symbole);
          }
          break;

        case 'Variable': {
          const calcul: CalculDeBloc = {
            type: 'locale',
            nom: instruction.nom,
            typeValeur: this.analyse.types.get(instruction) ?? INCONNU,
            valeur: this.initialeLocale(instruction),
            ligne: instruction.ligne,
          };
          if (calculFragile(calcul.valeur)) calcul.fragile = true;
          noeuds.push(calcul);
          this.calculsDeBloc.push(calcul);
          break;
        }

        // Les autres instructions n'ont pas leur place dans la vue :
        // l'analyse les a déjà refusées.
      }
    }

    this.calculsDeBloc.length = avant;
    return sansCalculsMuets(noeuds);
  }

  private element(element: Element): NoeudVue {
    // La saisie n'est écrite que pour un champ qui a une sorte ou une option :
    // la représentation des anciens programmes ne change pas.
    const indiceLangues =
      element.indice !== undefined
        ? this.enLangues(element.indiceTexte ?? { type: 'Chaine', parties: [{ type: 'texte', valeur: element.indice }], ligne: element.ligne })
        : undefined;
    const options = {
      ...(element.parmi ? { parmi: this.valeur(element.parmi) } : {}),
      ...(element.etiquettes ? { etiquettes: this.valeur(element.etiquettes) } : {}),
      ...(element.obligatoire ? { obligatoire: true } : {}),
      ...(element.interrupteur ? { interrupteur: true as const } : {}),
      ...(element.indice !== undefined ? { indice: element.indice } : {}),
      ...(indiceLangues && !element.indiceTexte?.parties.some((p) => p.type === 'variable') ? { indiceLangues } : {}),
      ...(element.indiceTexte?.parties.some((p) => p.type === 'variable') ? { indiceValeur: this.valeur(element.indiceTexte) } : {}),
      ...(element.valeur ? { valeur: departSansCalculsDeBloc(this.valeur(element.valeur), this.calculsDeBloc, this.conditionsOuvertes) } : {}),
      ...(element.minimum !== undefined ? { minimum: element.minimum } : {}),
      ...(element.maximum !== undefined ? { maximum: element.maximum } : {}),
    };
    const saisie: Saisie | undefined =
      element.element === 'champ' && (element.sorte !== undefined || Object.keys(options).length > 0)
        ? { sorte: element.sorte ?? 'texte', ...options }
        : undefined;
    // Une image : sa description et ses réglages vont dans « image », pas dans les classes.
    const image = element.element === 'image' ? imageDe(element, (e) => this.valeur(e)) : undefined;
    const { options: styles, reglages } = this.separer(image ? element.styles.filter((s) => !REGLAGES_IMAGE.has(normaliser(s.propriete))) : element.styles);
    if (WIDGETS.has(element.element)) {
      return {
        type: 'widget',
        genre: element.element as GenreWidget,
        id: this.analyse.elements.get(this.page)?.idDe(element) ?? `${element.element}_ligne_${ligneLocale(element.ligne)}`,
        contenu: this.valeur(element.contenu),
        options: styles,
        classes: element.classes,
        reglages,
        ...(element.minimum !== undefined ? { minimum: element.minimum } : {}),
        ...(element.maximum !== undefined ? { maximum: element.maximum } : {}),
        ...(element.maximumValeur ? { maximumValeur: this.valeur(element.maximumValeur) } : {}),
        ...(element.fichier ? { fichier: choixFichierDe(element.fichier) } : {}),
        ...(element.element === 'audio' || element.element === 'video' ? { textes: this.textesAudio(element) } : {}),
        ...(element.element === 'avatar' && element.nom !== undefined ? { nom: element.nom, nomLu: this.valeur(element.nomLu ?? { type: 'Chaine', parties: [{ type: 'texte', valeur: element.nom }], ligne: element.ligne }) } : {}),
        ligne: element.ligne,
      };
    }
    return {
      ...(saisie ? { saisie } : {}),
      ...(Object.keys(reglages).length > 0 ? { reglages } : {}),
      type: 'element',
      id: this.analyse.elements.get(this.page)?.idDe(element) ?? `${element.element}_ligne_${ligneLocale(element.ligne)}`,
      genre: element.element as Extract<NoeudVue, { type: 'element' }>['genre'],
      ...(element.niveau !== undefined ? { niveau: element.niveau } : {}),
      contenu: element.miseEnForme ? aLireMisEnForme(this.valeur(element.contenu)) : this.valeur(element.contenu),
      options: styles,
      classes: element.styles.some((s) => s.propriete === 'couvre') ? ['humalis-couvre'] : element.classes,
      ...cibleDe(element.cible),
      ...(element.cibleParties && cibleDe(element.cible).externe ? { externeValeur: this.valeur({ type: 'Chaine', parties: element.cibleParties, ligne: element.ligne }) } : {}),
      ...(element.cibleValeur ? { adresseValeur: this.valeur(element.cibleValeur) } : {}),
      ...(element.ancre !== undefined ? { ancre: element.ancre } : {}),
      ...(element.nouvelOnglet ? { nouvelOnglet: true } : {}),
      ...(element.arguments ? { arguments: element.arguments.map((x) => ({ nom: x.nom, valeur: this.valeur(x.valeur) })) } : {}),
      ...(image ? { image } : {}),
      ...(element.raccourci !== undefined ? { raccourci: touchesDe(element.raccourci) } : {}),
      ...(element.annonce ? { annonce: true } : {}),
      ...(element.miseEnForme ? { miseEnForme: true } : {}),
      ...(element.desactive ? { desactive: element.desactive === true ? true : testDe(element.desactive, this.analyse) } : {}),
      ...(element.enfonce ? { enfonce: element.enfonce === true ? true : testDe(element.enfonce, this.analyse) } : {}),
      ...(element.stylesSi?.length ? { classesSi: element.stylesSi.map((s) => ({ classes: s.classes, si: testDe(s.si, this.analyse) })) } : {}),
      ligne: element.ligne,
    };
  }

  /** Les actions du corps d'une fonction. */
  /** « recevoir v depuis m », « lancer tache … dans t » : v est déclarée ici, ou changée si elle existe déjà. */
  private donnerA(instruction: Instruction, nom: string, type: TypeValeur, valeur: Valeur): Action {
    return this.analyse.declarationsDeTaches.has(instruction) ? { type: 'locale', nom, typeValeur: type, valeur } : { type: 'affectation', nom, valeur };
  }

  actionsDe(instructions: Instruction[]): Action[] {
    return this.actions(instructions);
  }

  /** Chaque action porte la ligne de l'instruction qui l'a écrite. */
  private actions(instructions: Instruction[]): Action[] {
    const resultat: Action[] = [];
    for (const instruction of instructions) {
      const faites = this.actionsSansLigne([instruction]);
      for (const action of [...this.lecturesDe(faites), ...faites]) {
        if (action.ligne === undefined && instruction.ligne > 0) action.ligne = instruction.ligne;
        resultat.push(action);
      }
    }
    return resultat;
  }

  /** Les fichiers que ces actions emploient, à lire avant elles ; ceux d'un bloc intérieur y sont déjà lus. */
  private readonly fichiersPlaces = new Set<string>();
  private lecturesDe(actions: Action[]): Action[] {
    if (this.analyse.fichiersLus.size === 0) return [];
    const ecrites = JSON.stringify(actions);
    return [...this.analyse.fichiersLus.values()].flatMap(({ nom, fichier }): Action[] => {
      if (this.fichiersPlaces.has(nom) || !ecrites.includes(`"${nom}"`)) return [];
      this.fichiersPlaces.add(nom);
      return [{ type: 'lectureFichier', nom, fichier: this.valeur(fichier) }];
    });
  }

  /**
   * « ouvrir la session avec reponse » : la réponse est prise à part et ses jetons sortent de la variable de la page, puis la
   * session s'ouvre. Ratée, « si erreur » ne les voit pas non plus.
   */
  private ouvertureSession(reponse: Expression): Action[] {
    const { champs, type } = this.analyse.jetonsDeSession.get(reponse)!;
    const nom = `session_recue_${reponse.ligne}`;
    // Une réponse de forme inconnue garde ses clés telles que l'API les écrit : elles en sont retirées à l'exécution.
    const vides: Action[] = !champs ? [{ type: 'retraitJetons', nom: (reponse as { nom: string }).nom }] : champs.flatMap((champ) => this.actionsSansLigne([{ type: 'Affectation', nom: (reponse as { nom: string }).nom, champs: [champ], valeur: { type: 'Chaine', parties: [], ligne: reponse.ligne }, ligne: reponse.ligne }]));
    return [{ type: 'locale', nom, typeValeur: type, valeur: this.valeur(reponse) }, ...vides, { type: 'ouvertureSession', reponse: { type: 'variable', nom } }];
  }

  private actionsSansLigne(instructions: Instruction[]): Action[] {
    const actions: Action[] = [];

    for (const instruction of instructions) {
      switch (instruction.type) {
        case 'RecommencerSimulation':
          actions.push({ type: 'recommencerSimulation', monde: instruction.monde });
          break;
        case 'Supposant': {
          const variables = [...new Set(instruction.corps.map((a) => a.type === 'Affectation' ? a.nom : a.type === 'ModificationListe' ? a.liste : '').filter(Boolean))];
          actions.push({ type: 'optimiste', corps: this.actions(instruction.corps), variables });
          break;
        }
        case 'Rendre':
          actions.push({ type: 'rendre', valeur: this.valeur(instruction.valeur) });
          break;
        case 'Produire':
          actions.push({ type: 'produire', valeur: this.valeur(instruction.valeur) });
          break;
        case 'DeclarationSymbole':
          for (const nom of instruction.noms) {
            actions.push({
              type: 'locale',
              nom,
              typeValeur: { genre: 'formule' },
              valeur: { type: 'symbolique', noeud: { genre: 'symbole', nom, ligne: instruction.ligne }, ligne: instruction.ligne },
            });
          }
          break;

        case 'Variable':
          actions.push({
            type: 'locale',
            nom: instruction.nom,
            typeValeur: this.analyse.types.get(instruction) ?? INCONNU,
            valeur: this.initialeLocale(instruction),
          });
          break;

        case 'ActionSalon':
          actions.push(...actionsDuSalon(instruction, (e) => this.valeur(e)));
          break;
        case 'ActionVoix':
          if (instruction.operation === 'parler') {
            actions.push({
              type: 'voix', operation: 'parler', source: instruction.source!, adresse: instruction.adresse!, ...this.morceauxAdresse(instruction),
              parametres: (instruction.parametres ?? []).map((p) => ({ cle: p.cle, valeur: this.valeur(p.valeur) })), variable: instruction.variable!,
              ...(instruction.partout ? { partout: true as const } : {}),
            });
          } else if (instruction.operation === 'ecrire') {
            actions.push({ type: 'voix', operation: 'ecrire', texte: this.valeur(instruction.texte!) });
          } else if (instruction.operation === 'basDuFil') actions.push({ type: 'voix', operation: 'basDuFil', fil: instruction.bloc ?? '' });
          else if (instruction.operation === 'dicter') {
            const champ = instruction.champ ? this.valeur(instruction.champ) : undefined;
            actions.push({
              type: 'voix', operation: 'dicter', ...(champ?.type === 'champ' ? { champ: champ.id } : { variable: instruction.variable! }),
              langue: instruction.langue ?? this.analyse.langues.langues[0]?.code ?? 'fr',
              // Sans langue écrite, la voix suit celle que la personne a choisie.
              ...(!instruction.langue && this.analyse.langues.langues.length > 1 ? { suitLaLangue: true as const } : {}), ...(instruction.enLigne ? { enLigne: true as const } : {}),
            });
          } else actions.push({ type: 'voix', operation: instruction.operation });
          break;
        case 'ActionPersistance':
          actions.push({ type: 'persistance', valeur: { type: 'generaliste', operation: instruction.valeur.operation, arguments: instruction.valeur.arguments.map((argument) => this.valeur(argument)) } });
          break;
        case 'Affectation': {
          // « changer langue par anglais » : la langue choisie par la personne.
          const langue = this.analyse.changementsLangue.get(instruction);
          if (langue !== undefined) {
            actions.push({ type: 'langue', code: langue });
            break;
          }
          if (!instruction.champs && this.page.filtres?.some((f) => f.nom === instruction.nom)) {
            actions.push({ type: 'filtre', nom: instruction.nom, valeur: this.valeur(instruction.valeur) });
            break;
          }
          actions.push({
            type: 'affectation',
            nom: instruction.nom,
            ...(instruction.champs ? { champs: instruction.champs } : {}),
            ...(instruction.position ? { position: this.valeur(instruction.position) } : {}),
            ...(instruction.cle ? { cle: this.valeur(instruction.cle) } : {}),
            ...(instruction.retraitCle ? { retraitCle: true as const } : {}),
            valeur: this.valeur(instruction.valeur),
          });
          const declaration = DESTINATIONS_PARTIES.get(instruction);
          const cache = declaration && this.localesChargees.get(declaration);
          if (cache !== undefined) actions.push({ type: 'affectation', nom: cache, valeur: { type: 'variable', nom: instruction.nom } });
          break;
        }

        case 'OperationArchive':
          actions.push({
            type: 'archive',
            operation: instruction.operation,
            archive: this.valeur(instruction.archive),
            ...('source' in instruction ? { autre: this.valeur(instruction.source) } : {}),
            ...('membre' in instruction ? { autre: this.valeur(instruction.membre) } : {}),
            ...('variable' in instruction ? { variable: instruction.variable } : {}),
          });
          break;
        case 'OperationFichier':
          actions.push({
            type: 'fichier',
            operation: instruction.operation,
            chemin: this.valeur(instruction.chemin),
            ...(instruction.valeur ? { valeur: this.valeur(instruction.valeur) } : {}),
            ...(instruction.variable !== undefined ? { variable: instruction.variable } : {}),
          });
          break;
        case 'Quitter':
          actions.push({ type: 'quitter', code: this.valeur(instruction.code) });
          break;
        case 'Refus':
          actions.push({ type: 'refus', message: this.valeur(instruction.message) });
          break;
        case 'Attente':
          actions.push({ type: 'attente', duree: this.valeur(instruction.duree), millisecondes: instruction.unite });
          break;
        case 'LancementTache': {
          const lancement = { fonction: instruction.appel.nom, arguments: instruction.appel.arguments.map((a) => this.valeur(a)), relances: instruction.relances, ligne: instruction.ligne };
          if (!instruction.variable) actions.push({ type: 'lancementTache', ...lancement });
          else actions.push(this.donnerA(instruction, instruction.variable, { genre: 'tache' }, { type: 'tacheLancee', ...lancement }));
          break;
        }
        case 'FinDeTache':
          actions.push({ type: 'finDeTache', operation: instruction.operation, tache: this.valeur(instruction.tache) });
          break;
        case 'OperationCanal':
          if (instruction.operation === 'recevoir') actions.push(this.donnerA(instruction, instruction.variable!, this.analyse.typesDeReception.get(instruction) ?? INCONNU, { type: 'reception', canal: this.valeur(instruction.canal) }));
          else actions.push({ type: 'canal', operation: instruction.operation, canal: this.valeur(instruction.canal), ...(instruction.valeur ? { valeur: this.valeur(instruction.valeur) } : {}) });
          break;
        case 'EnMemeTemps':
          actions.push({ type: 'enMemeTemps', corps: this.actionsDe(instruction.corps) });
          break;
        case 'ActionBroche':
          actions.push({ type: 'broche', operation: instruction.operation, broche: instruction.broche, ...(instruction.valeur ? { valeur: this.valeur(instruction.valeur) } : {}) });
          break;
        case 'AppelPilote':
          actions.push({ type: 'appelPilote', appareil: instruction.appareil, fonction: instruction.fonction, arguments: instruction.arguments.map((a) => this.valeur(a)) });
          break;
        case 'ActionCarte':
          actions.push({ type: 'carte', operation: instruction.operation, valeurs: instruction.valeurs.map((v) => this.valeur(v)), ...(instruction.nom ? { nom: instruction.nom } : {}), ...(instruction.front ? { front: instruction.front } : {}) });
          break;
        case 'ActionRos':
          actions.push({ type: 'ros', operation: instruction.operation, noms: instruction.noms, ...(instruction.valeur ? { valeur: this.valeur(instruction.valeur) } : {}) });
          break;
        case 'ActionBus': {
          const { operation, genre, bus } = instruction;
          const commun = { genre, ...(bus ? { bus } : {}), ...(instruction.adresse ? { adresse: this.valeur(instruction.adresse) } : {}) };
          if (operation === 'ecrire') {
            actions.push({ type: 'bus', operation, ...commun, valeur: this.valeur(instruction.valeur!) });
            break;
          }
          const lu: Valeur = { type: 'lectureBus', operation, ...commun, ...(instruction.registre ? { registre: this.valeur(instruction.registre) } : {}), ...(instruction.nombre ? { nombre: this.valeur(instruction.nombre) } : {}), ...(instruction.valeur ? { valeur: this.valeur(instruction.valeur) } : {}) };
          const type: TypeValeur = operation === 'lireLigne' ? { genre: 'texte' } : { genre: 'liste', de: { genre: 'nombre', entier: true } };
          actions.push(this.donnerA(instruction, instruction.variable!, type, lu));
          break;
        }
        case 'ActionReseau': {
          if (this.analyse.fermeturesDeCanal.has(instruction)) {
            actions.push({ type: 'canal', operation: 'fermer', canal: { type: 'variable', nom: instruction.nom! } });
            break;
          }
          const { type: _type, ligne: _ligne, port, adresse, valeur, corps, ...reste } = instruction;
          actions.push({ type: 'reseau', ...reste, ...(port ? { port: this.valeur(port) } : {}), ...(adresse ? { adresse: this.valeur(adresse) } : {}), ...(valeur ? { valeur: this.valeur(valeur) } : {}), ...(corps ? { corps: this.actionsDe(corps) } : {}) });
          break;
        }
        case 'ActionSysteme':
          actions.push({ type: 'systeme', operation: instruction.operation, chemin: this.valeur(instruction.chemin), ...(instruction.arguments ? { arguments: this.valeur(instruction.arguments) } : {}), ...(instruction.variable !== undefined ? { variable: instruction.variable } : {}) });
          break;
        case 'ModificationListe':
          if (this.analyse.ajoutsXml.has(instruction)) {
            actions.push({ type: 'xml', nom: instruction.liste, valeur: { type: 'generaliste', operation: 'ajouterXml', arguments: [
              this.valeur(instruction.valeur), { type: 'variable', nom: instruction.liste }, { type: 'nombre', valeur: instruction.ligne },
            ] } });
            break;
          }
          // Deux formes écrites à part : l'union des actions est trop grande pour que TypeScript accepte un type choisi par une condition.
          actions.push(
            instruction.operation === 'ajouter'
              ? { type: 'ajout', liste: instruction.liste, valeur: this.valeur(instruction.valeur), ...(this.analyse.ajoutsUniques.has(instruction) ? { unique: true as const } : {}) }
              : { type: 'retrait', liste: instruction.liste, valeur: this.valeur(instruction.valeur) },
          );
          break;

        case 'Requete':
          actions.push({
            type: 'requete',
            // L'adresse réelle quand la requête vise une route du serveur du fichier.
            adresse: this.analyse.adressesRequetes.get(instruction) ?? depuisLaRacine(instruction.adresse),
            ...this.morceauxAdresse(instruction),
            mode: this.analyse.lecturesUn.has(instruction) ? 'lireUn' : instruction.corps || instruction.donnees.length > 0 || this.analyse.reglesSources.get(instruction)?.action === 'creer' ? 'envoyer' : 'lire',
            donnees: instruction.donnees.map((d) => this.valeur(d)),
            ...this.clesDeLaRequete(instruction),
            resultat: instruction.resultat,
            ...(instruction.direct ? { direct: true } : {}),
            ...(instruction.suite ? { suite: this.actions(instruction.suite) } : {}),
            ...(instruction.corps ? { recu: { nom: instruction.variable!, type: this.analyse.typesRecus.get(instruction) ?? INCONNU }, corps: this.actions(instruction.corps) } : {}),
            ...(instruction.enAttente ? { enAttente: true } : {}),
            ...(this.analyse.requetesVerifiees.has(instruction) ? { verificationHumaine: true } : {}),
            // « par 20 » : le morceau demandé, dans les paramètres de l'adresse (« ?limite=21&depuis=40 »).
            ...(instruction.tranche
              ? {
                  filtrant: [
                    { cle: 'limite', valeur: this.valeur({ type: 'Nombre', valeur: instruction.tranche.limite, ligne: instruction.ligne }) },
                    ...(instruction.tranche.depuis ? [{ cle: 'depuis', valeur: this.valeur(instruction.tranche.depuis) }] : []),
                  ],
                }
              : {}),
            ...(instruction.source !== undefined
              ? {
                  source: instruction.source,
                  filtrant: instruction.filtrant?.map((f) => ({ cle: f.cle, valeur: this.valeur(f.valeur) })),
                  dans: this.analyse.reglesSources.get(instruction)?.dans,
                  ...(this.analyse.reglesSources.get(instruction)?.rend ? { rend: this.analyse.reglesSources.get(instruction)!.rend } : {}),
                }
              : {}),
          });
          break;

        case 'Rechargement':
          actions.push({ type: 'recharger', variable: instruction.variable });
          break;

        case 'RelecturePage':
          actions.push({ type: 'relirePage' });
          break;

        case 'EnvoiFichier': {
          // Vers le serveur du projet : sa route (« /api/tomes »), le champ fichier de sa donnée, les autres champs nommés comme lui.
          const champFichier = this.analyse.champsDesEnvois.get(instruction);
          actions.push({
            type: 'envoiFichier',
            variable: instruction.variable,
            adresse: this.analyse.adressesRequetes.get(instruction) ?? instruction.adresse,
            ...this.morceauxAdresse(instruction),
            source: instruction.source ?? '',
            corpsBrut: instruction.corpsBrut === true,
            ...(this.analyse.methodesDesEnvois.has(instruction) ? { methode: this.analyse.methodesDesEnvois.get(instruction)! } : {}),
            champ: champFichier !== undefined ? camel(champFichier) : instruction.champ ?? 'fichier',
            ...(instruction.suivi !== undefined ? { suivi: instruction.suivi } : {}),
            ...(instruction.resultat !== undefined ? { resultat: instruction.resultat } : {}),
            ...(champFichier !== undefined ? { serveurDuProjet: true, champs: (instruction.champs ?? []).map((c) => ({ champ: camel(c.champ), valeur: this.valeur(c.valeur) })) } : {}),
            ligne: instruction.ligne,
          });
          break;
        }

        case 'Suppression':
          actions.push({
            type: 'suppression',
            adresse: this.analyse.adressesRequetes.get(instruction) ?? instruction.adresse,
            ...this.morceauxAdresse(instruction),
            objet: this.valeur(instruction.objet),
            ...(instruction.source !== undefined ? { source: instruction.source } : {}),
            ...(this.analyse.reglesOperations.get(instruction)?.seul ? { seul: true } : {}),
            ...(instruction.confirmations ? { confirmations: this.champsEnvoyes(instruction.confirmations, instruction.source) } : {}),
            ...(instruction.enAttente ? { enAttente: true } : {}),
          });
          break;

        case 'Modification':
          actions.push({
            type: 'modification',
            adresse: this.analyse.adressesRequetes.get(instruction) ?? instruction.adresse,
            ...this.morceauxAdresse(instruction),
            objet: this.valeur(instruction.objet),
            changements: this.champsEnvoyes(instruction.changements, instruction.source),
            ...(instruction.source !== undefined ? { source: instruction.source } : {}),
            ...(this.analyse.reglesOperations.get(instruction)?.regle.remplacement ? { remplacement: true } : {}),
            ...(this.analyse.reglesOperations.get(instruction)?.seul ? { seul: true } : {}),
            ...(instruction.enAttente ? { enAttente: true } : {}),
          });
          break;

        case 'Action':
          actions.push(this.action(instruction));
          break;

        case 'Connexion':
          actions.push({ type: 'connexion', email: this.valeur(instruction.email), motDePasse: this.valeur(instruction.motDePasse) });
          break;

        case 'ConnexionGoogle':
          actions.push({ type: 'connexionGoogle', ...(instruction.externe ? { externe: this.externe(instruction.externe) } : {}) });
          break;

        case 'ConnexionApple':
          actions.push({ type: 'connexionApple', ...(instruction.externe ? { externe: this.externe(instruction.externe) } : {}) });
          break;

        case 'OuvertureSession':
          actions.push(...this.ouvertureSession(instruction.reponse));
          break;

        case 'ConnexionCleAcces':
          actions.push({ type: 'compteSecurise', quoi: 'connexionCle' });
          break;
        case 'AjoutCleAcces':
          actions.push({ type: 'compteSecurise', quoi: 'ajoutCle' });
          break;
        case 'ActivationDoubleAuthentification':
          actions.push({ type: 'compteSecurise', quoi: 'doubleAuthentification' });
          break;

        case 'TelechargementCsv':
          actions.push({
            type: 'telechargementCsv',
            liste: this.valeur(instruction.liste),
            fichier: `${instruction.fichier ?? (instruction.liste.type === 'Reference' ? instruction.liste.nom : 'donnees')}.csv`,
          });
          break;

        case 'AccordGoogle':
          actions.push({ type: 'accordGoogle', ...(instruction.identifiant ? { identifiant: this.valeur(instruction.identifiant) } : {}), resultat: instruction.resultat });
          break;

        case 'SignatureDefi':
          actions.push({ type: 'signatureDefi', options: this.valeur(instruction.options), resultat: instruction.resultat });
          break;

        case 'TelechargementSource':
          actions.push({
            type: 'telechargementSource',
            adresse: this.analyse.adressesRequetes.get(instruction) ?? instruction.adresse,
            ...this.morceauxAdresse(instruction),
            source: instruction.source,
            fichier: this.valeur(instruction.fichier),
            ligne: instruction.ligne,
          });
          break;

        case 'TelechargementBon':
          actions.push({
            type: 'telechargementBon',
            adresse: this.analyse.adressesRequetes.get(instruction) ?? instruction.donnee,
            objet: this.valeur(instruction.objet),
          });
          break;

        case 'Invitation':
          actions.push({ type: 'invitation', email: this.valeur(instruction.email), role: instruction.role, ...(instruction.groupe ? { groupe: { champ: instruction.groupe.champ, valeur: this.valeur(instruction.groupe.valeur) } } : {}), ...(instruction.champs ? { champs: instruction.champs.map((c) => ({ champ: c.champ, valeur: this.valeur(c.valeur) })) } : {}) });
          break;
        case 'TelechargementDocument':
          // Le même chemin qu'un bon : droits et téléchargement sont déjà là.
          actions.push({ type: 'telechargementBon', adresse: this.analyse.adressesRequetes.get(instruction) ?? '', objet: this.valeur(instruction.objet) });
          break;
        case 'Paiement':
          actions.push({ type: 'paiement', adresse: this.analyse.adressesRequetes.get(instruction) ?? '', objet: this.valeur(instruction.objet) });
          break;
        case 'DemandeIa': {
          const estAppareil = instruction.ia !== undefined && Boolean(this.analyse.iasAppareil?.has(instruction.ia));
          actions.push({ type: 'demandeIa', question: this.valeur(instruction.question), variable: instruction.variable, ...(instruction.ia !== undefined ? { ia: instruction.ia } : {}), ...(instruction.comme !== undefined ? { comme: instruction.comme } : {}), ...(instruction.image ? { image: this.valeur(instruction.image) } : {}), ...(estAppareil ? { appareil: true as const } : {}), ligne: instruction.ligne });
          break;
        }
        case 'ParlerAgent': {
          // Vers un agent de l'appareil : ses outils, dépliés ; leurs premières locales sont les paramètres.
          if (this.analyse.agentsAppareil?.has(instruction.agent)) {
            const outils = (instruction.outils ?? []).map((outil) => {
              const corps = this.actionsDe(outil.corps);
              const parametres = outil.parametres.map((p, i) => {
                const locale = corps[i];
                return { nom: p.nom, cle: p.cle, typeValeur: locale?.type === 'locale' && locale.nom === p.nom ? locale.typeValeur : INCONNU };
              });
              return { nom: outil.fonction, parametres, corps: corps.slice(outil.parametres.length), rend: outil.rend };
            });
            actions.push({ type: 'parlerAgent', agent: instruction.agent, route: '', message: this.valeur(instruction.message), variable: instruction.variable, ligne: instruction.ligne, appareil: true, outils });
            break;
          }
          actions.push({ type: 'parlerAgent', agent: instruction.agent, route: this.analyse.adressesRequetes.get(instruction) ?? '', message: this.valeur(instruction.message), variable: instruction.variable, ligne: instruction.ligne });
          break;
        }
        case 'ClassementIa':
          actions.push({ type: 'classerIa', valeur: this.valeur(instruction.valeur), parmi: numeroEtiquettes(this.analyse.outilsIa?.etiquettes ?? [], instruction.etiquettes), etiquettes: instruction.etiquettes, variable: instruction.variable });
          break;
        case 'Transcription':
          actions.push({ type: 'transcription', audio: this.valeur(instruction.audio), variable: instruction.variable, ligne: instruction.ligne });
          break;
        case 'LectureVoix':
          actions.push({ type: 'lectureVoix', texte: this.valeur(instruction.texte), ligne: instruction.ligne });
          break;
        case 'ActivationNotifications':
          actions.push({ type: 'activationNotifications' });
          break;
        case 'FichierColle':
          actions.push({ type: 'fichierColle', variable: instruction.variable, ligne: instruction.ligne });
          break;
        case 'PrisePhoto':
          actions.push({ type: 'prisePhoto', variable: instruction.variable });
          break;
        case 'EnregistrementMedia':
          actions.push({ type: instruction.media === 'audio' ? 'enregistrerAudio' : 'enregistrerVideo', variable: instruction.variable, ...(instruction.sansFenetre ? { sansFenetre: true } : {}) });
          break;
        case 'EnregistrerImage':
          actions.push({ type: 'enregistrerImage', image: this.valeur(instruction.image), chemin: this.valeur(instruction.chemin), ligne: instruction.ligne });
          break;
        case 'EtalonnerCamera':
          actions.push({
            type: 'etalonnerCamera',
            images: this.valeur(instruction.images),
            colonnes: this.valeur(instruction.colonnes),
            lignes: this.valeur(instruction.lignes),
            tailleCase: this.valeur(instruction.tailleCase),
            variable: instruction.variable,
            ligne: instruction.ligne,
          });
          break;
        case 'ScanDocument':
          actions.push({ type: 'scannerDocument', variable: instruction.variable });
          break;
        case 'RecadragePhoto':
          actions.push({ type: 'recadrerPhoto', variable: instruction.variable });
          break;

        case 'Localisation':
          actions.push({ type: 'localisation', variable: instruction.variable });
          break;
        case 'ScanCode':
          actions.push({ type: 'scanCode', variable: instruction.variable });
          break;
        case 'VerificationIdentite':
          actions.push({ type: 'verificationIdentite', alors: this.actions(instruction.alors), sinon: this.actions(instruction.sinon) });
          break;
        case 'Impression':
          actions.push({ type: 'impression', ligne: instruction.ligne });
          break;

        case 'Vibration':
          actions.push({ type: 'vibration' });
          break;
        case 'NombreSurIcone':
          actions.push({ type: 'nombreIcone', valeur: this.valeur(instruction.valeur) });
          break;
        case 'SonJeu':
          actions.push(sonDe(instruction, { valeur: (e) => this.valeur(e) }));
          break;
        case 'JouerSequence':
          actions.push(jouerSequenceDe(instruction));
          break;
        case 'TournerCamera':
          actions.push(tournerDe(instruction, { valeur: (e) => this.valeur(e) }));
          break;
        case 'PhysiqueJeu':
          actions.push(physiqueDe(instruction, { valeur: (e) => this.valeur(e) }));
          break;
        case 'MouvementJeu':
          // « deplacer heros … », « rebondir balle sur … » : les lignes écrites par l'analyse (src/analyse/jeux.ts).
          actions.push(...this.actionsSansLigne(MOUVEMENTS.get(instruction) ?? []));
          break;
        case 'GesteReunion':
          actions.push({ type: 'gesteReunion', geste: instruction.geste, ...(instruction.valeur ? { valeur: this.valeur(instruction.valeur) } : {}) });
          if (instruction.puis) actions.push(...this.actions(instruction.puis));
          break;
        case 'CommencerActivite':
        case 'TerminerActivite':
          actions.push({ type: 'activite', mode: instruction.type === 'CommencerActivite' ? 'commencer' : 'terminer', nom: instruction.nom });
          break;
        case 'Dire':
          actions.push({ type: 'dire', texte: this.valeur(instruction.texte) });
          break;
        case 'FaireAction':
          // Une action passe par le même chemin qu'une modification : droits, jeton, erreurs et relecture sont déjà là.
          actions.push({ type: 'modification', adresse: this.analyse.adressesRequetes.get(instruction) ?? '', objet: this.valeur(instruction.objet), changements: (instruction.avec ?? []).map((v) => ({ champ: v.champ, valeur: this.valeur(v.valeur) })) });
          break;
        case 'ChangementCompte':
          actions.push({ type: 'changementCompte', cible: this.valeur(instruction.cible), champs: instruction.champs.map((c) => ({ champ: c.champ, valeur: this.valeur(c.valeur) })) });
          break;
        case 'ChangementRole':
          actions.push({ type: 'changementRole', cible: this.valeur(instruction.cible), role: this.valeur(instruction.role) });
          break;
        case 'DemandeLienMotDePasse':
          actions.push({ type: 'demandeLienMotDePasse', email: this.valeur(instruction.email) });
          break;
        case 'ChoixMotDePasse':
          actions.push({ type: 'choixMotDePasse', nouveau: this.valeur(instruction.nouveau) });
          break;
        case 'ChangementMotDePasse':
          actions.push({ type: 'changementMotDePasse', actuel: this.valeur(instruction.actuel), nouveau: this.valeur(instruction.nouveau) });
          break;

        case 'Deconnexion':
          actions.push({ type: 'deconnexion' });
          break;
        case 'CreationCompte':
          actions.push({ type: 'creationCompte', email: this.valeur(instruction.email), motDePasse: this.valeur(instruction.motDePasse), ...(instruction.champs ? { champs: instruction.champs.map((c) => ({ champ: c.champ, valeur: this.valeur(c.valeur) })) } : {}) });
          break;
        case 'ConfirmationAdresse':
          actions.push({ type: 'confirmationAdresse' });
          break;
        case 'CompterReussite':
          actions.push({ type: 'reussiteExperience', nom: instruction.nom });
          break;
        case 'SuppressionCompte':
          actions.push(instruction.motDePasse ? { type: 'suppressionCompte', motDePasse: this.valeur(instruction.motDePasse) } : { type: 'suppressionCompte' });
          break;

        case 'Condition':
          actions.push({
            type: 'si',
            test: this.test(instruction.test),
            alors: [...localePoint(instruction.test, instruction.alors), ...this.actions(instruction.alors)],
            sinon: this.actions(instruction.sinon),
          });
          break;

        case 'Boucle': {
          // « pour chaque i de 1 a n sur la carte graphique : » (gpu.ts).
          if (instruction.carteGraphique) {
            actions.push(paralleleDe(instruction, (e) => this.valeur(e), (i) => this.actions(i)));
            break;
          }
          const typeVariable = this.analyse.types.get(instruction) ?? INCONNU;
          actions.push(...changerDansLaListe({
            type: 'repetition',
            variable: instruction.variable,
            typeVariable,
            liste: this.listeDeBoucle(instruction),
            corps: this.actions(instruction.corps),
            ...(this.analyse.bouclesDeCanal.has(instruction) ? { canal: true as const } : {}),
            ...(this.analyse.bouclesDeSuite.has(instruction) ? { suite: true as const } : {}),
          }, { genre: 'liste', de: typeVariable }, () => ++this.bouclesChangees));
          break;
        }

        case 'Essayer':
          actions.push({ type: 'essayer', corps: this.actions(instruction.corps), siErreur: this.actions(instruction.siErreur) });
          break;
        case 'TantQue':
          actions.push({ type: 'tantQue', test: this.test(instruction.test), corps: this.actions(instruction.corps) });
          break;
        case 'Repeter':
          actions.push({ type: 'repeter', fois: this.valeur(instruction.fois), corps: this.actions(instruction.corps) });
          break;
        case 'Arreter':
          actions.push({ type: 'arreter' });
          break;
        case 'PasserAuSuivant':
          actions.push({ type: 'passer' });
          break;
        case 'Selon': {
          // « selon f : cas cercle : » sur un type à plusieurs formes : le nom de la forme de f, comparé à « cercle ».
          const deFormes = this.analyse.selonsDeFormes.has(instruction);
          actions.push({
            type: 'selon',
            valeur: deFormes ? { type: 'champDonnee', objet: this.valeur(instruction.valeur), champ: 'forme' } : this.valeur(instruction.valeur),
            cas: instruction.cas.map((c) => ({
              valeurs: c.valeurs.map((v) => (deFormes && v.type === 'Reference' ? { type: 'texte', parties: [{ texte: v.nom }] } : this.valeur(v))),
              corps: this.actions(c.corps),
            })),
            sinon: this.actions(instruction.sinon),
          });
          break;
        }

        case 'Minuterie':
          actions.push({
            type: 'minuterie',
            mode: instruction.mode,
            millisecondes: this.duree(instruction.duree),
            ...(instruction.tantQue ? { tantQue: this.test(instruction.tantQue) } : {}),
            corps: this.actions(instruction.corps),
          });
          break;

        case 'Noter':
          actions.push({
            type: 'note',
            valeurs: instruction.valeurs.map(({ expression, libelle }, i) => ({
              libelle,
              valeur: this.valeur(expression),
              // Un texte écrit seul (« noter "Après paiement" ») sert de titre : il s'écrit tel quel.
              // Le message d'un journal aussi, même calculé (« journal message »).
              ...((expression.type === 'Chaine' && libelle.startsWith('"')) || (instruction.niveau && i === 0) ? { titre: true } : {}),
            })),
            ...(instruction.niveau ? { niveau: instruction.niveau } : {}),
          });
          break;

        case 'ReglerJournal':
          actions.push({ type: 'reglageJournal', ...(instruction.seuil ? { seuil: instruction.seuil } : {}), ...(instruction.json ? { json: true } : {}) });
          break;

        case 'Copier':
          actions.push({
            type: 'copie',
            valeur: this.valeur(instruction.valeur),
            message: instruction.message === undefined ? 'Copié' : instruction.message,
            ...(instruction.texte ? { texte: this.valeur(instruction.texte) } : {}),
          });
          break;

        case 'Partager': {
          const lien = instruction.lien;
          const lue = lien ? lireCible(lien.adresse) : undefined;
          actions.push({
            type: 'partage',
            texte: this.valeur(instruction.texte),
            ...(instruction.titre ? { titre: this.valeur(instruction.titre) } : {}),
            ...(lien && lue
              ? {
                  lien: lue.externe
                    ? { externe: lien.adresse.trim() }
                    : { ecran: lue.page ?? this.page.nom, ...(lien.parametres?.length ? { arguments: lien.parametres.map((a) => ({ nom: a.nom, valeur: this.valeur(a.valeur) })) } : {}) },
                }
              : {}),
          });
          break;
        }

        case 'Confirmer':
          actions.push({
            type: 'confirmation',
            question: this.valeur(instruction.question),
            oui: instruction.oui ?? 'Oui',
            non: instruction.non ?? 'Non',
            ...boutonEnLangues('ouiEnLangues', instruction.oui ?? 'Oui', instruction.oui === undefined, this.analyse),
            ...boutonEnLangues('nonEnLangues', instruction.non ?? 'Non', instruction.non === undefined, this.analyse),
            alors: this.actions(instruction.alors),
            sinon: this.actions(instruction.sinon),
          });
          break;

        // Éléments et événements imbriqués : refusés par l'analyse.
      }
    }

    return actions;
  }

  /** Une durée en millisecondes : un nombre écrit, ou un calcul (« delai secondes » : delai * 1000). */
  private duree(duree: Duree): Valeur {
    const facteur = MILLISECONDES[duree.unite];
    if (duree.valeur.type === 'Nombre') return { type: 'nombre', valeur: Math.round(duree.valeur.valeur * facteur) };
    const valeur = this.valeur(duree.valeur);
    return facteur === 1 ? valeur : { type: 'calcul', operateur: '*', gauche: valeur, droite: { type: 'nombre', valeur: facteur } };
  }

  /** Les styles d'un élément ou d'un bloc, séparés de ses réglages. */
  private separer(styles: Style[]): { options: Option[]; reglages: Reglages } {
    const options: Option[] = [];
    const reglages: Record<string, unknown> = {};
    for (const s of styles) {
      const nom = normaliser(s.propriete);
      if (REGLAGES.has(nom)) {
        if (nom === 'photo') reglages.photo = this.valeur({ type: 'Chaine', parties: s.parties ?? [{ type: 'texte', valeur: s.valeur }], ligne: 0 });
        else if (nom === 'automatique' || nom === 'visibles') reglages[nom] = Number(s.valeur);
        else if (nom === 'icone' && s.expression) {
          // « icone ("soleil" si theme est sombre sinon "lune") » : le même élément change de dessin.
          reglages.iconeValeur = this.valeur(s.expression);
          reglages.icone = iconesDuChoix(reglages.iconeValeur as Valeur)[0] ?? 'aide';
        }
        else if (nom === 'icone') reglages.icone = chercherIcone(s.valeur)?.nom ?? s.valeur;
        else if ((nom === 'description' || nom === 'transcription') && s.expression) {
          // « description ("Pause" si lecture sinon "Lire") » : une valeur suivie pendant que la page vit.
          reglages[nom] = '';
          if (nom === 'description') reglages.descriptionValeur = this.valeur(s.expression);
        }
        else if (nom === 'description' || nom === 'transcription') {
          reglages[nom] = s.valeur;
          const texte: LitteralChaine = s.texte ?? { type: 'Chaine', parties: s.parties ?? [{ type: 'texte', valeur: s.valeur }], ligne: 0 };
          const langues = nom === 'description' ? this.enLangues(texte) : undefined;
          if (langues) reglages.descriptionLangues = langues;
          if (nom === 'description' && avecDesValeurs(texte)) reglages.descriptionValeur = this.valeur(texte);
        }
        else reglages[nom] = true;
        continue;
      }
      const option = optionCanonique(s.propriete, s.valeur, this.analyse.couleursTheme);
      options.push('erreur' in option ? { nom: s.propriete, valeur: s.valeur } : { nom: option.propriete, valeur: option.valeur });
      // « animation montee depuis 20 » : la distance, une option à part pour les cibles.
      if (s.depuis !== undefined) options.push({ nom: 'depuis', valeur: s.depuis });
      // « animation montee au defilement » : la marque que lit l'observateur du défilement.
      if (s.defilement) options.push({ nom: 'animation', valeur: 'defilement' });
      // « … et en cascade » : les enfants du bloc s'animent, l'un après l'autre.
      if (s.cascade) options.push({ nom: 'animation', valeur: 'cascade' });
    }
    return { options, reglages: reglages as Reglages };
  }

  /** Un texte en clair dans chaque langue du site ; rien s'il n'a qu'une langue. */
  private enLangues(texte: LitteralChaine | undefined): TexteEnLangues | undefined {
    return texte ? textesEnLangues(texte, this.analyse) : undefined;
  }

  /** La description et la transcription d'un audio, avec leurs {variables}. */
  private textesAudio(element: Element): { description?: Valeur; transcription?: Valeur } {
    const texte = (nom: string): Valeur | undefined => {
      const s = element.styles.find((x) => normaliser(x.propriete) === nom);
      return s ? this.valeur(s.texte ?? { type: 'Chaine', parties: s.parties ?? [{ type: 'texte', valeur: s.valeur }], ligne: element.ligne }) : undefined;
    };
    const description = texte('description');
    const transcription = texte('transcription');
    return { ...(description ? { description } : {}), ...(transcription ? { transcription } : {}) };
  }

  /** Un état caché, dont le nom ne peut pas se confondre avec une variable de l'utilisateur. */
  private etatCache(base: string, ligne: number, type: TypeValeur, initiale: Valeur): string {
    const nom = `${base}_${ligneLocale(ligne)}`;
    this.caches.push({ nom, type, initiale, ligne });
    return nom;
  }

  /** Un bloc de mise en page, ou un bloc d'éléments d'écran avec son état caché. */
  private bloc(instruction: Extract<Instruction, { type: 'Bloc' }>, gestionnaires: Gestionnaire[], groupe?: { etat: string; index: number }): NoeudVue {
    const { options, reglages } = this.separer(instruction.styles);
    // « menu repliable » : la marque que lisent le CSS et le bouton « Menu ».
    if (instruction.repliable) options.push({ nom: 'menu', valeur: 'repliable' });
    // « menu vertical » : la colonne que lit le CSS.
    if (instruction.vertical) options.push({ nom: 'menu', valeur: 'vertical' });
    const noeud: Extract<NoeudVue, { type: 'bloc' }> = {
      type: 'bloc',
      genre: instruction.genre,
      options,
      classes: instruction.cliquable ? ['humalis-cliquable', ...instruction.classes] : instruction.classes,
      ...(instruction.stylesSi?.length ? { classesSi: instruction.stylesSi.map((s) => ({ classes: s.classes, si: testDe(s.si, this.analyse) })) } : {}),
      ...(instruction.ancre !== undefined ? { ancre: instruction.ancre } : {}),
      ...(instruction.largeurReglable !== undefined ? { largeurReglable: instruction.largeurReglable, ...(instruction.nomDuBord ? { nomDuBord: this.valeur(instruction.nomDuBord) } : {}), ...(instruction.aideDuBord ? { aideDuBord: this.valeur(instruction.aideDuBord) } : {}) } : {}),
      ...(this.analyse.largeursDeDepart.has(instruction) ? { largeurDeDepart: this.analyse.largeursDeDepart.get(instruction)! } : {}),
      corps: [],
      ...(instruction.titre ? { titre: this.valeur(instruction.titre) } : {}),
      ...(Object.keys(reglages).length > 0 ? { reglages } : {}),
      ...(instruction.nom !== undefined && this.analyse.blocsNommes.has(instruction.nom) ? { id: this.analyse.blocsNommes.get(instruction.nom)! } : {}),
      ligne: instruction.ligne,
    };
    const enfants = instruction.corps.filter((i): i is Extract<Instruction, { type: 'Bloc' }> => i.type === 'Bloc');
    const ouvert = enfants.findIndex((e) => e.styles.some((s) => normaliser(s.propriete) === 'ouvert'));

    if (instruction.genre === 'onglets' || (instruction.genre === 'accordeon' && !reglages.plusieurs)) {
      // Un seul onglet (ou deroulant) ouvert : son index est l'état caché du groupe.
      const depart = instruction.genre === 'onglets' ? Math.max(ouvert, 0) : ouvert;
      noeud.etat = this.etatCache(instruction.genre === 'onglets' ? 'onglet' : 'accordeon', instruction.ligne, NOMBRE, { type: 'nombre', valeur: depart });
      noeud.corps = instruction.corps.flatMap((enfant) =>
        enfant.type === 'Bloc' ? [this.bloc(enfant, gestionnaires, { etat: noeud.etat!, index: enfants.indexOf(enfant) })] : this.vue([enfant], gestionnaires),
      );
      return noeud;
    }
    if (instruction.genre === 'deroulant' && !groupe) {
      noeud.etat = this.etatCache('ouvert', instruction.ligne, BOOLEEN, { type: 'booleen', valeur: reglages.ouvert === true });
    } else if (groupe) {
      noeud.etat = groupe.etat;
      noeud.index = groupe.index;
    }
    noeud.corps = this.vue(instruction.corps, gestionnaires);
    // « menu : … deroulant "Ressources" : » : le deroulant devient un sous-menu (aussi sous « sur site : »).
    if (instruction.genre === 'menu') {
      const sorte = instruction.vertical ? 'colonne' : 'ligne';
      const marquer = (enfants: NoeudVue[]): void => {
        for (const enfant of enfants) {
          if (enfant.type !== 'bloc') continue;
          if (enfant.genre === 'deroulant') enfant.sousMenu = sorte;
          else if (enfant.plateforme) marquer(enfant.corps);
        }
      };
      marquer(noeud.corps);
    }
    return noeud;
  }

  /** Une carte : son nom, son centre, son zoom, ses tuiles, et ses marqueurs. */
  private carte(instruction: Extract<Instruction, { type: 'Bloc' }>, gestionnaires: Gestionnaire[]): NoeudVue {
    const o = instruction.carte ?? {};
    return {
      type: 'carte',
      id: `carte_ligne_${ligneLocale(instruction.ligne)}`,
      nom: this.valeur(instruction.titre!),
      ...(o.latitude ? { latitude: this.valeur(o.latitude) } : {}),
      ...(o.longitude ? { longitude: this.valeur(o.longitude) } : {}),
      ...(o.zoom ? { zoom: this.valeur(o.zoom) } : {}),
      ...(o.tuiles !== undefined ? { tuiles: { adresse: o.tuiles, attribution: o.attribution ?? '' } } : {}),
      classes: instruction.classes,
      corps: this.vue(instruction.corps, gestionnaires),
      ligne: instruction.ligne,
    };
  }

  /** Un marqueur : l'analyse a déjà vérifié qu'il a sa latitude et sa longitude. */
  private marqueur(element: Element): NoeudVue {
    const lieu = element.lieu!;
    return {
      type: 'marqueur',
      nom: this.valeur(element.contenu),
      ...(lieu.adresse ? { adresse: this.valeur(lieu.adresse) } : {}),
      latitude: this.valeur(lieu.latitude!),
      longitude: this.valeur(lieu.longitude!),
      ligne: element.ligne,
    };
  }

  /** Ce qu'affiche « afficher … » : une mesure s'écrit avec son unité (« 5 m/s »). */
  private texteAffiche(expression: Expression): Valeur {
    const unite = this.analyse.mesuresAffichees.get(expression);
    if (!unite) return this.valeur(expression);
    return { type: 'texte', parties: [{ variable: 'mesure', expression: this.valeur(expression), format: 'nombre' }, { texte: unite === '°' ? '°' : `\u00a0${unite}` }] };
  }

  private action(action: Extract<Instruction, { type: 'Action' }>): Action {
    const ids = this.analyse.cibles.get(action) ?? [];
    switch (action.action) {
      case 'afficher':
      case 'afficherErreur': {
        const suite = action.message;
        return {
          type: 'message',
          genre: action.action === 'afficherErreur' ? 'erreur' : (suite?.genre ?? 'info'),
          texte: this.texteAffiche(action.arguments[0]),
          ...(suite?.duree ? { duree: this.duree(suite.duree) } : {}),
          ...(suite?.persistant ? { persistant: true } : {}),
          ...(suite?.action ? { action: { libelle: suite.action.libelle, actions: this.actions(suite.action.corps) } } : {}),
        };
      }
      case 'montrer':
        return { type: 'visibilite', ids, visible: true };
      case 'cacher':
        return { type: 'visibilite', ids, visible: false };
      case 'rediriger':
        return {
          type: 'navigation',
          ecran: this.valeur(action.arguments[0]),
          ...(action.parametres ? { arguments: action.parametres.map((a) => ({ nom: a.nom, valeur: this.valeur(a.valeur) })) } : {}),
          ...(action.continuer ? { continuer: true } : {}),
        };
      case 'changerTexte':
        return { type: 'changerTexte', ids, texte: this.valeur(action.arguments[1]) };
      case 'viderChamp': {
        const champ = this.valeur(action.arguments[0]);
        return { type: 'viderChamp', id: champ.type === 'champ' ? champ.id : '' };
      }
      case 'remplirChamp': {
        const champ = this.valeur(action.arguments[0]);
        return { type: 'remplirChamp', id: champ.type === 'champ' ? champ.id : '', valeur: this.valeur(action.arguments[1]) };
      }
      case 'changerTheme': {
        const texte = this.valeur(action.arguments[0]);
        const valeur = texte.type === 'texte' && 'texte' in texte.parties[0] ? texte.parties[0].texte : 'automatique';
        return { type: 'theme', valeur: valeur as 'clair' | 'sombre' | 'automatique' | 'bascule' };
      }
      case 'revenir': {
        const vers = action.arguments[0];
        return { type: 'retour', ...(vers && vers.type === 'Chaine' ? { vers: vers.parties.map((p) => (p.type === 'texte' ? p.valeur : '')).join('') } : {}) };
      }
    }
  }

  private test(comparaison: TestAst): Test {
    if (comparaison.type === 'Combinaison') {
      return { operateur: comparaison.operateur, gauche: this.test(comparaison.gauche), droite: this.test(comparaison.droite) };
    }
    return testDe(comparaison, this.analyse);
  }

  /** Une valeur d'un essai de fonctions, traduite comme celles du programme. */
  valeurDEssai(expression: Expression): Valeur {
    return this.valeur(expression);
  }

  /** « pour chaque ligne dans t » sur un tableau de données : ses lignes, lues en liste de fiches (tableaux.ts). */
  /** Les « calcul x = … » écrits dans la page, par leur nom : un événement retrouve par eux la liste d'origine. */
  private calculsDeLaPage(): Map<string, Valeur> {
    return new Map(this.page.corps.flatMap((i) => (i.type === 'Variable' && i.calcul ? [[i.nom, this.valeur(i.valeur)] as const] : [])));
  }

  private listeDeBoucle(boucle: Extract<Instruction, { type: 'Boucle' }>): Valeur {
    const colonnes = this.analyse.tableaux.boucles.get(boucle);
    const liste = this.valeur(boucle.liste);
    if (!colonnes) return liste;
    return { type: 'lectureTableau', lecture: { genre: 'liste' }, tableau: { op: 'source', valeur: liste, colonnes, valeurs: [], ligne: boucle.ligne } };
  }

  /** « organisations/{organisation}/problemes » : les morceaux de l'adresse ; sans source, elle part de la racine du site. */
  private externe(e: ConnexionExterne): ConnexionExterneRI {
    return { prefixe: e.prefixe.replace(/^\/+|\/+$/g, ''), source: e.source, ...(e.code ? { code: this.valeur(e.code) } : {}) };
  }

  private morceauxAdresse(instruction: { morceaux?: MorceauAdresse[]; source?: string }): { morceaux?: MorceauAdresseRI[] } {
    if (!instruction.morceaux) return {};
    const morceaux = instruction.morceaux.map((m): MorceauAdresseRI => ('texte' in m ? { texte: m.texte } : { valeur: this.valeur(m.valeur) }));
    if (instruction.source !== undefined) return { morceaux };
    const premier = morceaux[0]!;
    if ('texte' in premier) morceaux[0] = { texte: depuisLaRacine(premier.texte) };
    else morceaux.unshift({ texte: '/' });
    return { morceaux };
  }

  private valeur(expression: Expression): Valeur {
    return traduireValeur(expression, this.analyse);
  }
}

/** La condition d'un filtre : une comparaison, ou plusieurs reliées par « et » et « ou ». */
function testDe(test: TestAst, analyse: ResultatAnalyse): Test {
  if (test.type === 'Combinaison') return { operateur: test.operateur, gauche: testDe(test.gauche, analyse), droite: testDe(test.droite, analyse) };
  if (test.operateur === 'equivalente') {
    const val = (e: Expression) => traduireValeur(e, analyse);
    return {
      gauche: {
        type: 'symbolique',
        noeud: {
          genre: 'equivalente',
          gauche: traduireEnFormuleExacte(test.gauche, analyse, val),
          droite: traduireEnFormuleExacte(test.droite!, analyse, val),
          ligne: test.ligne,
        },
        ligne: test.ligne,
      },
      operateur: 'vrai',
      ...(test.negation ? { negation: true } : {}),
    };
  }
  const comparaison = analyse.comparaisonsExactes.get(test);
  return {
    gauche: comparaison
      ? { type: 'generaliste', operation: comparaison, arguments: [traduireValeur(test.gauche, analyse), traduireValeur(test.droite!, analyse)] }
      : traduireValeur(test.gauche, analyse),
    operateur: test.operateur,
    ...(test.droite ? { droite: comparaison ? { type: 'nombre', valeur: 0 } : traduireValeur(test.droite, analyse) } : {}),
    ...(test.negation ? { negation: true } : {}),
  };
}

/** Une expression de l'arbre devient une valeur de la RI. */
function traduireValeur(expression: Expression, analyse: ResultatAnalyse): Valeur {
  const valeur = (e: Expression) => traduireValeur(e, analyse);
  // Un tableau de données (un plan) ou une lecture d'un tableau (« nombre de t », « somme de t.prix ») : tableaux.ts.
  if (analyse.tableaux.schemas.has(expression) || analyse.tableaux.lectures.has(expression)) {
    const tableau = new ConstructeurTableaux(analyse, valeur).traduire(expression);
    if (tableau) return tableau;
  }
  switch (expression.type) {
    case 'OperationTableau':
      // Une phrase de tableau refusée par l'analyse : elle n'arrive pas jusqu'ici.
      return { type: 'rien' };
    case 'OperationOptim':
      return traduireOperationOptim(expression, analyse, valeur);
    case 'OperationSymbolique':
      return traduireOperationSymbolique(expression, analyse, valeur);
    case 'SommeOptim':
    case 'AccesDecisionOptim':
      return { type: 'rien' };
    case 'Chaine': {
      const parties = (liste: PartieChaine[]): PartiesTexte =>
        liste.flatMap((p): PartiesTexte => {
          // « {d en kilometres} » : le nombre, puis son unité (« 1,5 km »), avec une espace insécable.
          const unite = analyse.unitesAffichees.get(p);
          return unite ? [...partie(p), { texte: unite === '°' ? '°' : `\u00a0${unite}` }] : partie(p);
        });
      const partie = (p: PartieChaine): PartiesTexte => [((): PartiesTexte[number] => {
          if (p.type === 'texte') return { texte: p.valeur };
          if (p.type === 'accent') return { texte: p.valeur, accent: true };
          if (p.type === 'code') return { texte: p.valeur, code: true };
          const decimal = analyse.formatsDecimaux.get(p);
          if (decimal) return {
            variable: analyse.chemins.get(p) ?? p.valeur,
            expression: { type: 'generaliste', operation: 'formaterDecimal', arguments: [
              valeur(decimal.expression),
              ...(decimal.devise ? [{ type: 'texte' as const, parties: [{ texte: decimal.devise }] }] : []),
            ] },
          };
          const format = analyse.formats.get(p);
          const pluriel = analyse.pluriels.get(p);
          return {
            variable: analyse.chemins.get(p) ?? p.valeur,
            ...(analyse.expressions.has(p) ? { expression: valeur(analyse.expressions.get(p)!) } : {}),
            ...(format ? { format } : {}),
            ...(analyse.majuscules.has(p) ? { majuscule: true } : {}),
            ...(pluriel ? { pluriel } : {}),
            ...(analyse.booleensAffiches.has(p) ? { booleen: true as const } : {}),
          };
        })()];
      const versions = versionsDe(expression, analyse) ?? versionsSansMots(expression, analyse);
      return { type: 'texte', parties: parties(expression.parties), ...(versions ? { versions: versions.map((v) => ({ code: v.code, parties: parties(v.parties) })) } : {}), ...(expression.sansTraduction ? { telQuel: true as const } : {}) };
    }
    case 'Nombre':
      return { type: 'nombre', valeur: expression.valeur };
    // « 3 kilometres » : rangé dans l'unité de base (3000 mètres) ; 15 chiffres sûrs (« 3 centimetres » vaut 0,03).
    case 'CanalVide':
      return { type: 'canalVide' };
    case 'ValeurBroche':
      return { type: 'lectureBroche', lecture: expression.lecture, broche: expression.broche };
    case 'ValeurRos':
      return {
        type: 'valeurRos',
        lecture: expression.lecture,
        ...(expression.message ? { message: expression.message } : {}),
        ...(expression.duree?.type === 'Mesure' ? { duree: Math.round(expression.duree.valeur * mesureEcrite(expression.duree.unite).facteur * 1_000_000) } : {}),
      };
    case 'ListeBornee':
      return { type: 'listeBornee', de: expression.de, borne: expression.borne };
    // « les N plus proches » : seulement dans un calcul de page, traduit par l'écran (recherchesSens).
    case 'PlusProches':
      return { type: 'liste', elements: [] };
    case 'AppelPilote':
      return { type: 'appelPilote', appareil: expression.appareil, fonction: expression.fonction, arguments: expression.arguments.map(valeur) };
    case 'Mesure':
      return { type: 'nombre', valeur: enUniteDeBase(expression.valeur, expression.unite) };
    case 'Booleen':
      return { type: 'booleen', valeur: expression.valeur };
    case 'Rien':
      return { type: 'rien' };
    case 'ValeurAuChoix':
      return { type: 'choix', test: testDe(expression.test, analyse), alors: valeur(expression.alors), sinon: valeur(expression.sinon) };
    // Propres au serveur : l'analyse les refuse dans une page.
    case 'ValeurDeSecours':
    case 'TableLue':
    case 'TexteServeur':
    case 'Horodatage':
    case 'TexteCoupe':
    case 'FichierTexte':
    case 'TexteAvant':
      return { type: 'rien' };
    case 'Intervalle':
      return { type: 'intervalle', debut: valeur(expression.debut), fin: valeur(expression.fin) };
    case 'Liste':
      return { type: 'liste', elements: expression.elements.map((e) => valeur(e)) };
    case 'Reference': {
      // « langue » (la langue choisie) et « anglais » (son code) avec un bloc « langues ».
      const langue = analyse.referencesLangue.get(expression);
      if (langue === 'langue') return { type: 'variable', nom: 'langue' };
      if (langue !== undefined) return { type: 'texte', parties: [{ texte: langue }] };
      if (analyse.referencesFonctions.has(expression)) return { type: 'fonctionNommee', nom: expression.nom };
      // « vide » : une forme sans champ, écrite par son nom.
      const forme = analyse.valeursDeFormes.get(expression);
      if (forme !== undefined) return { type: 'fiche', champs: [{ nom: 'forme', valeur: { type: 'texte', parties: [{ texte: forme }] } }] };
      return { type: 'variable', nom: expression.nom };
    }
    case 'Champ':
      return { type: 'champ', id: analyse.champs.get(expression) ?? expression.nom };
    case 'Calcul': {
      if (analyse.symbolique.expressionsFormules.has(expression)) {
        return traduireEnFormuleExacte(expression, analyse, valeur);
      }
      const decimal = analyse.calculsDecimaux.get(expression);
      if (decimal) return { type: 'generaliste', operation: decimal, arguments: [valeur(expression.gauche), valeur(expression.droite)] };
      // « a + b », « a - b », « 2 * a » sur des matrices : l'opération de matrices (le nombre vient d'abord).
      const matrices = analyse.calculsMatrices.get(expression);
      if (matrices) {
        const args = matrices.nombreADroite ? [expression.droite, expression.gauche] : [expression.gauche, expression.droite];
        return { type: 'generaliste', operation: matrices.operation, arguments: args.map(valeur) };
      }
      return {
        type: 'calcul',
        operateur: expression.operateur,
        gauche: valeur(expression.gauche),
        droite: valeur(expression.droite),
      };
    }
    case 'Compte':
      if (analyse.lecturesOctets.has(expression)) return { type: 'generaliste', operation: 'compterOctets', arguments: [valeur(expression.liste)] };
      return { type: 'compte', liste: valeur(expression.liste) };
    case 'AppelMethode':
    case 'CetteFiche':
      throw new Error(`« ${expression.type} » aurait dû être déplié avant la RI (ligne ${expression.ligne}).`);
    case 'EmballageRole':
      // Une valeur rangée dans une case de rôle : la forme de son type, qui contient la fiche entière.
      return { type: 'fiche', champs: [{ nom: 'forme', valeur: { type: 'texte', parties: [{ texte: expression.nomType }] } }, { nom: expression.nomType, valeur: valeur(expression.valeur) }] };
    case 'Fiche': {
      // « cercle avec rayon 3 » : la valeur porte le nom de sa forme (« selon » le compare).
      const forme = analyse.valeursDeFormes.get(expression);
      const champs = expression.champs.map((c) => ({ nom: c.nom, valeur: valeur(c.valeur) }));
      return { type: 'fiche', champs: forme !== undefined ? [{ nom: 'forme', valeur: { type: 'texte', parties: [{ texte: forme }] } }, ...champs] : champs };
    }
    case 'Appel':
      return { type: 'appel', nom: expression.nom, arguments: expression.arguments.map((a) => valeur(a)), ...(analyse.appelsDeValeurs.has(expression) ? { valeur: true as const } : {}), ...(analyse.fonctionsQuiAttendent.has(expression.nom) && !analyse.appelsDeValeurs.has(expression) ? { attend: true as const } : {}) };
    case 'OperationSysteme':
      return { type: 'systeme', operation: expression.operation, argument: valeur(expression.argument) };
    case 'FonctionAnonyme': {
      const types = analyse.fonctionsAnonymes.get(expression);
      return {
        type: 'fonctionAnonyme',
        parametres: expression.parametres.map((p, i) => ({ nom: p.nom, type: types?.parametres[i] ?? INCONNU })),
        corps: valeur(expression.corps),
        retour: types?.retour ?? INCONNU,
      };
    }
    case 'ListeAvecFonction': {
      const fonction = expression.fonction.type === 'FonctionAnonyme' ? analyse.fonctionsAnonymes.get(expression.fonction) : undefined;
      const recus = fonction?.parametres ?? [];
      return {
        type: 'listeAvecFonction',
        operation: expression.operation,
        liste: valeur(expression.liste),
        fonction: valeur(expression.fonction),
        ...(expression.depart ? { depart: valeur(expression.depart) } : {}),
        ...(expression.decroissant ? { decroissant: true } : {}),
        ...(expression.parallele ? { parallele: true as const, ligne: expression.ligne } : {}),
        element: recus[expression.operation === 'cumuler' ? 1 : 0] ?? INCONNU,
        rendu: fonction?.retour ?? INCONNU,
      };
    }
    case 'AccesChamp': {
      if (analyse.nomsXml.has(expression)) return { type: 'generaliste', operation: 'nomXml', arguments: [
        valeur(expression.objet), { type: 'nombre', valeur: expression.ligne },
      ] };
      if (analyse.dimensionsImage.has(expression)) return { type: 'generaliste', operation: expression.champ === 'largeur' ? 'visionLargeur' : 'visionHauteur', arguments: [
        valeur(expression.objet),
      ] };
      if (analyse.projections.has(expression)) return { type: 'champs', liste: valeur(expression.objet), champ: expression.champ };
      const lu: Valeur = { type: 'champDonnee', objet: valeur(expression.objet), champ: expression.champ };
      const operation = analyse.champsDecimauxOctets.get(expression);
      return operation ? { type: 'generaliste', operation, arguments: [lu] } : lu;
    }
    case 'Agregat':
      if (analyse.listesDecimales.has(expression)) {
        return { type: 'generaliste', operation: 'agregatDecimal', arguments: [valeur(expression.liste), { type: 'texte', parties: [{ texte: expression.operation }] }] };
      }
      return { type: 'agregat', operation: expression.operation, liste: valeur(expression.liste) };
    case 'Arrondi':
      return { type: 'arrondi', valeur: valeur(expression.valeur), ...(expression.chiffres !== undefined ? { chiffres: expression.chiffres } : {}) };
    case 'DateDuJour':
      return { type: 'dateDuJour', maintenant: expression.maintenant };
    case 'DateDecalee':
      return { type: 'dateDecalee', date: valeur(expression.date), nombre: valeur(expression.nombre), unite: expression.unite as 'jours', signe: expression.signe };
    case 'JoursEntre':
      return { type: 'joursEntre', debut: valeur(expression.debut), fin: valeur(expression.fin) };
    case 'TestValeur':
      return { type: 'test', test: testDe(expression.test, analyse) };
    case 'Hasard':
      return { type: 'hasard', minimum: valeur(expression.minimum), maximum: valeur(expression.maximum) };
    case 'Filtre':
      return {
        type: 'filtre',
        liste: valeur(expression.liste),
        champs: analyse.filtres.get(expression) ?? [],
        test: testDe(expression.test, analyse),
      };
    case 'Tri':
      if (analyse.listesDecimales.has(expression)) {
        return { type: 'generaliste', operation: 'trierDecimaux', arguments: [valeur(expression.liste), { type: 'booleen', valeur: expression.decroissant }] };
      }
      return {
        type: 'tri',
        liste: valeur(expression.liste),
        ...(expression.champ !== undefined ? { champ: expression.champ } : {}),
        decroissant: expression.decroissant,
        genre: analyse.tris.get(expression) ?? 'nombre',
      };
    case 'Premier':
      return { type: 'premier', liste: valeur(expression.liste) };
    case 'Groupement':
      return { type: 'groupement', liste: valeur(expression.liste), champ: expression.champ };
    case 'OperationTexte':
      return { type: 'operationTexte', operation: expression.operation, valeur: valeur(expression.valeur) };
    case 'Remplacement':
      return { type: 'remplacement', cherche: valeur(expression.cherche), remplace: valeur(expression.remplace), dans: valeur(expression.dans) };
    case 'Premiers':
      return { type: 'premiers', nombre: valeur(expression.nombre), liste: valeur(expression.liste) };
    case 'ElementDe': {
      if (analyse.lecturesOctets.has(expression)) return { type: 'generaliste', operation: 'elementOctets', arguments: [valeur(expression.position), valeur(expression.liste)] };
      const champ = analyse.champsDeTuple.get(expression);
      if (champ !== undefined) return { type: 'champDonnee', objet: valeur(expression.liste), champ };
      return { type: 'element', position: valeur(expression.position), liste: valeur(expression.liste) };
    }
    case 'ListeRepetee':
      return { type: 'listeRepetee', nombre: valeur(expression.nombre), valeur: valeur(expression.valeur) };
    case 'OperationGeneraliste':
      if (analyse.symbolique.expressionsFormules.has(expression)) {
        return traduireEnFormuleExacte(expression, analyse, valeur);
      }
      const lu = analyse.fichiersLus.get(expression);
      if (lu) {
        const octets: Valeur = { type: 'variable', nom: lu.nom };
        return expression.operation === 'octetsDe' ? octets : { type: 'generaliste', operation: expression.operation, arguments: [octets] };
      }
      const source = analyse.jsonDesSources.get(expression);
      if (source !== undefined) return { type: 'generaliste', operation: 'enJson', arguments: [{ type: 'nomsDeLApi', source, valeur: valeur(expression.arguments[0]!) }] };
      return { type: 'generaliste', operation: expression.operation, arguments: [
        ...expression.arguments.map(valeur),
        ...(SIGNATURES_XML_ARCHIVES[expression.operation] ? [{ type: 'nombre' as const, valeur: expression.ligne }] : []),
      ] };
    case 'OperationNombre':
      if (analyse.symbolique.expressionsFormules.has(expression)) {
        return traduireEnFormuleExacte(expression, analyse, valeur);
      }
      return { type: 'operationNombre', operation: expression.operation, valeur: valeur(expression.valeur), ...(expression.diviseur ? { diviseur: valeur(expression.diviseur) } : {}) };
    case 'EtatUtilisateur':
      return { type: 'utilisateur', etat: expression.etat };
    case 'EtatRequete':
      return { type: 'etatRequete', variable: expression.variable, etat: expression.etat };
    case 'ErreurRequete':
      return { type: 'erreurRequete', variable: expression.variable };
    case 'MouvementReduit':
      return { type: 'mouvementReduit' };
    case 'JetonVerification':
      return { type: 'jetonVerification' };
    case 'AdresseSource':
      return { type: 'adresseSource', source: expression.source };
    case 'ThemeSombre':
      return { type: 'themeSombre' };
    case 'VarianteExperience':
      return { type: 'experience', nom: expression.nom };
    case 'ThemeAutomatique':
      return { type: 'themeAutomatique' };
    case 'HorsLigne':
      return { type: 'horsLigne' };
    case 'DerniereLecture':
      return { type: 'derniereLecture' };
    case 'LangueAutomatique':
      return { type: 'langueAutomatique' };
    case 'ValeurSalon':
      return valeurDuSalon(expression);
    case 'ValeurVoix':
      return { type: 'voix', etat: expression.etat, ...(expression.bloc !== undefined ? { fil: expression.bloc } : {}) };
    case 'ValeurJeu':
      return valeurJeuDe(expression, { valeur });
    case 'SurCarteGraphique':
      return valeurGpuDe(expression, valeur);
  }
}

/** Une durée écrite en chiffres, en millisecondes (l'analyse a refusé les autres là où il le faut). */
function millisecondes(duree: Duree): number {
  return duree.valeur.type === 'Nombre' ? Math.round(duree.valeur.valeur * MILLISECONDES[duree.unite]) : 300;
}

/** Le texte en clair dans chaque langue du site (la langue de base en premier) ; rien s'il n'a qu'une langue. */
/**
 * Les variables dont une page suit l'état de requête : celles qu'elle lit, et chaque variable partagée dont l'état est lu ailleurs
 * (la page qui envoie la requête tient l'état que lit un autre composant).
 */
function etatsRequetesDe(page: Page, analyse: ResultatAnalyse): { etatsRequetes?: string[] } {
  const lus = new Set(analyse.etatsLus.get(page) ?? []);
  for (const ailleurs of analyse.etatsLus.values()) for (const nom of ailleurs) if (analyse.ciblesSourcesPartagees.has(nom)) lus.add(nom);
  return lus.size ? { etatsRequetes: [...lus] } : {};
}

/**
 * Un bouton de « confirmer » dans chaque langue : ses mots pris au bloc « traductions » ; « Oui » et « Non » écrits par Humalis ont
 * leurs versions. Rien pour une application d'une seule langue.
 */
function boutonEnLangues(cle: 'ouiEnLangues' | 'nonEnLangues', mot: string, deHumalis: boolean, analyse: ResultatAnalyse): Partial<Record<typeof cle, Valeur>> {
  const [base, ...autres] = analyse.langues.langues;
  if (!base || autres.length === 0) return {};
  const duBloc = analyse.langues.traductions.get(mot);
  const humalis = deHumalis ? messageEnLangues(mot, analyse.langues.langues.map((l) => l.code)) : undefined;
  const versions = autres.flatMap((l) => {
    const lu = duBloc?.get(l.code);
    const texte = lu ? texteSource(lu) : humalis?.find((v) => v.code === l.code)?.texte;
    return texte !== undefined ? [{ code: l.code, parties: [{ texte }] }] : [];
  });
  if (versions.length === 0) return {};
  return { [cle]: { type: 'texte', parties: [{ texte: mot }], versions: [{ code: base.code, parties: [{ texte: mot }] }, ...versions] } };
}

/** Les versions d'un texte fixe (titre de fenêtre, description) prises au bloc « traductions ». */
function traductionsDuTexte(texte: string, analyse: ResultatAnalyse): TexteEnLangues | undefined {
  const [base, ...autres] = analyse.langues.langues;
  if (!base || autres.length === 0) return undefined;
  const duBloc = analyse.langues.traductions.get(texte);
  if (!duBloc) return undefined;
  const versions = autres.flatMap((l) => {
    const lu = duBloc.get(l.code);
    return lu ? [{ code: l.code, texte: texteSource(lu) }] : [];
  });
  return versions.length > 0 ? [{ code: base.code, texte }, ...versions] : undefined;
}

function textesEnLangues(chaine: LitteralChaine, analyse: ResultatAnalyse): TexteEnLangues | undefined {
  return versionsDe(chaine, analyse)?.map((v) => ({ code: v.code, texte: texteSource(v.parties) }));
}

/**
 * Les versions d'un texte dans chaque langue déclarée, celle de base en
 * premier : écrites à côté (« en anglais "…" »), sinon prises au bloc
 * « traductions ». Rien pour un texte qui n'a qu'une langue.
 */
function versionsDe(chaine: LitteralChaine, analyse: ResultatAnalyse): { code: string; parties: PartieChaine[] }[] | undefined {
  const [base, ...autres] = analyse.langues.langues;
  if (!base || chaine.sansTraduction) return undefined;
  const duBloc = analyse.langues.traductions.get(texteSource(chaine.parties));
  const versions = autres.flatMap((langue) => {
    const ecrite = chaine.versions?.find((v) => langueDuMot(v.langue) === langue);
    const parties = ecrite?.parties ?? duBloc?.get(langue.code);
    return parties ? [{ code: langue.code, parties }] : [];
  });
  return versions.length > 0 ? [{ code: base.code, parties: chaine.parties }, ...versions] : undefined;
}

/** « {debut depuis} » : rien à traduire, mais « il y a 5 minutes » doit se lire « 5 minutes ago ». Un mot accordé (« {n article} ») attend sa version. */
function versionsSansMots(chaine: LitteralChaine, analyse: ResultatAnalyse): { code: string; parties: PartieChaine[] }[] | undefined {
  if (analyse.langues.langues.length < 2 || !analyse.langues.suiventLaLangue.has(chaine)) return undefined;
  const variables = chaine.parties.filter((p) => p.type === 'variable');
  if (variables.some((p) => analyse.pluriels.has(p)) || !variables.some((p) => analyse.formats.has(p) || analyse.majuscules.has(p))) return undefined;
  return analyse.langues.langues.map((l) => ({ code: l.code, parties: chaine.parties }));
}

/**
 * Une adresse sans serveur dans le fichier : « produits » part de la racine du
 * site (/produits), quelle que soit la page qui l'envoie (/produit/42). Une
 * adresse complète (https://…) reste telle quelle.
 */
function depuisLaRacine(adresse: string): string {
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(adresse) || adresse.startsWith('/') ? adresse : `/${adresse}`;
}

/** « a la suppression du compte : … », ou la règle par défaut : rien quand la donnée ne retient pas qui l'a écrite. */
function suppressionCompteRI(donnee: Serveur['donnees'][number], serveur: Serveur): Pick<ServeurRI['donnees'][number], 'suppressionCompte' | 'champsDeLaPersonne'> {
  // Une table qui existe déjà n'est touchée à la suppression d'un compte que si le programme le dit.
  if (donnee.table && !donnee.suppressionCompte) return {};
  const choix = choixSuppressionCompte(donnee, serveur);
  return choix ? { suppressionCompte: choix, champsDeLaPersonne: champsDeLaPersonne(donnee, serveur) } : {};
}
