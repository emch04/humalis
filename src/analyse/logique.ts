import { verifierNomEnvironnement } from './capture-erreurs.js';
import type { DefinitionFonction } from '../parser/ast.js';
import { decrireType } from './types.js';
import { SIGNATURES_XML_ARCHIVES, estGzip } from './xml-archives.js';
import { analyserEnregistrerImage, analyserEtalonnerCamera, analyserOperationVision, estOperationVision } from './vision.js';
/**
 * Vérifie ce qui s'exécute sur le serveur et le traduit pour le générateur. Une seule passe :
 * l'analyse s'en sert pour les erreurs, la construction de la RI pour le résultat.
 */
import { MELANGE_DECIMAL, OPERATIONS_DECIMALES, comparaisonsDecimales, nombreEcritEnDecimal } from './decimaux-octets.js';
import { verifierFuseaux } from './fuseaux.js';
import { positionTuple } from './types.js';
import { camel } from '../cibles/web/noms.js';
import { enUniteDeBase, uniteDeMesure } from './unites.js';
import type { Page, Route, ApresPaiement, ActionServeur, DocumentServeur, EnvoiNotification, Donnee, Expression, FiltreServeur, InstructionServeur, MorceauAdresse, RequeteLibre, ResumeServeur, Serveur, Source, TachePlanifiee, Test, TypeChamp } from '../parser/ast.js';
import type { FiltreServeurRI, InstructionServeurRI, LigneDocumentRI, ResumeRI, TestServeurRI, ValeurServeurRI } from '../ri/types.js';
import { simplifier } from './elements.js';
import { LOCALE_JOUEURS_SALON, verifierNomEvenement } from './salons.js';
import type { BlocSalon } from '../parser/salons.js';
import { cheminSource, regleDeRoute, routeDeSource as routeDeLaSource, verifierNomsDansLAdresse } from './sources.js';
import { proposerNom } from './suggestions.js';
import { cheminTexte } from './physique.js';
import { accepteUnSon } from '../cibles/commun/parole.js';
import { serviceDesComptes } from './services.js';
import { lireInscription } from './journal-scelle.js';
import { formeIa, refusDonneeProches, refusEtiquettes, refusNombreProches } from './ia-outils.js';

type Portee = Map<string, Donnee>;
type Erreur = (message: string, ligne: number) => void;

/**
 * Les services du projet, le temps d'une analyse ou d'une construction : une action peut lire une fiche d'un autre
 * service, lui demander une action, ou lui signaler un message. Un seul serveur : rien ne change.
 */
let projet: Serveur[] = [];
/** Les sources du programme : une tâche peut appeler l'une de leurs routes (« vers "translate" de la source "deepl" »). */
let sourcesDuProjet: Source[] = [];
import { analyserTableauDuServeur, litUnTableauDuServeur, nomDuChampLibre, type LibreDuTableau, type OutilsTableauxServeur } from './tableaux-serveur.js';
import { analyserOptimDuServeur, type LibreOptimServeur } from './optim-serveur.js';
import { analyserSymboliqueDuServeur, estExpressionSymboliqueServeur, type LibreSymboliqueServeur } from './symbolique-serveur.js';
let calculsNatifs = new Map<string, DefinitionFonction>();
/** Les pages du programme, le temps de son analyse : une notification peut en ouvrir une. */
let pagesDuProgramme: Page[] | undefined;
export function avecPages<T>(pages: Page[], faire: () => T): T {
  const avant = pagesDuProgramme;
  pagesDuProgramme = pages;
  try { return faire(); } finally { pagesDuProgramme = avant; }
}
/** Les tableaux de données du serveur (tableaux-serveur.ts) : l'analyse des programmes, injectée par l'appelant. */
let outilsTableaux: OutilsTableauxServeur | undefined;
export function avecServices<T>(serveurs: Serveur[], faire: () => T, sources: Source[] = [], fonctions: DefinitionFonction[] = [], tableaux?: OutilsTableauxServeur): T {
  const avant = projet;
  const sourcesAvant = sourcesDuProjet;
  const calculsAvant = calculsNatifs;
  const tableauxAvant = outilsTableaux;
  projet = serveurs;
  sourcesDuProjet = sources;
  calculsNatifs = new Map(fonctions.filter((f) => f.calculNatif).map((f) => [f.nom, f]));
  outilsTableaux = tableaux;
  try {
    return faire();
  } finally {
    projet = avant;
    sourcesDuProjet = sourcesAvant;
    calculsNatifs = calculsAvant;
    outilsTableaux = tableauxAvant;
  }
}

const routeNormalisee = (adresse: string) => adresse.replace(/^\/+|\/+$/g, '');

/** Les services qui écoutent ce message de ce service. */
export const ecoutantsDe = (serveur: string, message: string): string[] => projet.filter((s) => (s.receveurs ?? []).some((r) => r.serveur === serveur && r.message === message)).map((s) => s.nom);

/** Le service écrit-il « signaler "message" » quelque part ? */
function signaleLeMessage(serveur: Serveur, message: string): boolean {
  return JSON.stringify([serveur.routes, serveur.taches ?? [], serveur.receveurs ?? []]).includes('"type":"Signaler","message":' + JSON.stringify(message));
}

/** La donnée d'une fiche signalée : lue dans les instructions du service qui signale. */
export function donneeDuMessage(serveur: Serveur, message: string): Donnee | undefined {
  let trouvee: Donnee | undefined;
  const parcourir = (liste: InstructionServeur[], portee: Portee) => {
    const ici = new Map(portee);
    for (const i of liste) {
      if (i.type === 'Signaler' && i.message === message && !trouvee) trouvee = ici.get(i.fiche);
      else if (i.type === 'RequeteServeur' && i.dans !== undefined) ici.delete(i.dans);
      // « calcul nouvelle = premier de sortie ou … » : une fiche de la donnée, qu'on peut signaler.
      else if (i.type === 'CalculServeur' && i.operation === 'premier') {
        const d = serveur.donnees.find((x) => x.nom === i.donnee && !x.comptes);
        if (d) ici.set(i.nom, d);
        else ici.delete(i.nom);
      } else if (i.type === 'CalculServeur' || i.type === 'ValeurServeur') ici.delete(i.nom);
      else if (i.type === 'PourChaqueServeur') {
        const interieur = new Map(ici);
        const nom = i.parcours.type === 'Reference' ? i.parcours.nom : undefined;
        const d = serveur.donnees.find((x) => x.nom === nom && !x.comptes);
        if (d) interieur.set(i.variable, d);
        else interieur.delete(i.variable);
        parcourir(i.corps, interieur);
      } else if (i.type === 'SiServeur') {
        parcourir(i.alors, ici);
        parcourir(i.sinon, ici);
      } else if (i.type === 'AppelService') {
        const autre = projet.find((x) => x.nom === i.serveur);
        const route = autre?.routes.find((r) => routeNormalisee(r.adresse) === routeNormalisee(i.route));
        const d = autre?.donnees.find((x) => x.nom === route?.regles[0]?.donnee);
        if (d) ici.set(i.variable, d);
      }
    }
  };
  for (const route of serveur.routes) {
    const creation = route.apresCreation;
    const creee = serveur.donnees.find((d) => d.nom === creation?.donnee);
    if (creation?.corps && creee) parcourir(creation.corps, new Map([[creee.nom, creee]]));
    const changee = serveur.donnees.find((d) => d.nom === route.apresModification?.donnee);
    if (route.apresModification && changee) parcourir(route.apresModification.corps, new Map([[changee.nom, changee]]));
    for (const action of route.actions ?? []) {
      const d = serveur.donnees.find((x) => x.nom === action.donnee);
      parcourir(action.corps, d ? new Map([[d.nom, d]]) : new Map());
    }
    if (route.apresPaiement) {
      const d = serveur.donnees.find((x) => x.nom === route.apresPaiement!.donnee);
      parcourir(route.apresPaiement.corps, d ? new Map([[d.nom, d]]) : new Map());
    }
  }
  for (const tache of serveur.taches ?? []) parcourir(tache.corps, new Map());
  for (const receveur of serveur.receveurs ?? []) {
    const emetteur = projet.find((x) => x.nom === receveur.serveur);
    const d = emetteur && emetteur !== serveur ? donneeDuMessage(emetteur, receveur.message) : undefined;
    parcourir(receveur.corps, d ? new Map([[receveur.variable, d]]) : new Map());
  }
  return trouvee;
}

const champDe = (d: Donnee, c: string) => d.champs.find((x) => simplifier(x.nom) === simplifier(c));
/** Seuls les tuples et leurs tuples imbriqués ont une forme à suivre dans les calculs souples du serveur. */
type FormeTuple = (FormeTuple | undefined)[];

/** Les comparaisons qui demandent un ordre : deux dates s'y comparent comme des instants. */
const ORDRES = new Set(['inferieur', 'superieur', 'inferieurOuEgal', 'superieurOuEgal']);
type SorteSimple = 'elementXml' | 'listeXml' | 'image' | 'decimal' | 'listeDecimale' | 'octets' | 'nombre' | 'texte' | 'booleen';

const generaliste = (operation: Extract<ValeurServeurRI, { genre: 'generaliste' }>['operation'], ...arguments_: ValeurServeurRI[]): ValeurServeurRI =>
  ({ genre: 'generaliste', operation, arguments: arguments_ });

const vide: ValeurServeurRI = { genre: 'valeur', valeur: '' };

class Traduction {
  constructor(
    private readonly serveur: Serveur,
    private readonly erreur: Erreur,
    private readonly avecUtilisateur: boolean,
    private locaux = new Set<string>(),
    private readonly parametres = new Map<string, TypeChamp>(),
  ) {}

  /** « calcul chers = lire tableau … dont … » : les tableaux nommés, relus par les tableaux qui les citent. */
  private readonly tableaux = new Map<string, Expression>();
  /** Expressions AST des calculs locaux du bloc, pour typer les listes/matrices passées à un bloc d'optimisation. */
  private readonly expressionsLocales = new Map<string, Expression>();
  /** Noms des variables locales connues comme étant de type `formule`. */
  private readonly formulesLocales = new Set<string>();
  /** Noms des variables locales connues comme étant de type `liste de formules`. */
  private readonly listesFormulesLocales = new Set<string>();

  /** Transmet les diagnostics d'un sous-analyseur (tableaux ou optimisation) au serveur. */
  private reporterErreursSousAnalyse(erreurs: readonly { message: string; ligne: number }[]): void {
    for (const { message, ligne } of erreurs) this.erreur(message, ligne);
  }

  /**
   * Un bloc d'optimisation sur le serveur (`optimiser :`, `planifier tournees :`, `planifier emploi du temps :`,
   * `affecter … a … :`, `resoudre fichier modele "…"`) : analysé comme un petit programme (optim-serveur.ts).
   */
  private optimDeDonnees(e: Expression, portee: Portee): ValeurServeurRI {
    const ligne = (e as { ligne?: number }).ligne ?? 0;
    const candidats = new Set([...this.libres.keys(), ...this.locaux, ...this.parametres.keys(), ...this.sortes.keys()]);
    const libres: LibreOptimServeur[] = [...candidats].filter((nom) => !this.tableaux.has(nom)).map((nom) => {
      const sorte = this.sortes.get(nom) ?? this.sorte({ type: 'Reference', nom, ligne } as Expression, portee);
      const expr = this.expressionsLocales.get(nom);
      const donneeListe = expr?.type === 'Filtre' ? this.donneeDuDont(expr.liste, portee) : undefined;
      const estMatrice = expr?.type === 'OperationGeneraliste' && expr.operation === 'matrice';
      const estListe = Boolean(donneeListe) || expr?.type === 'Liste' || expr?.type === 'Tri' || expr?.type === 'Filtre' || expr?.type === 'ListeAvecFonction';
      return {
        nom,
        ...(sorte === 'texte' || sorte === 'nombre' || sorte === 'booleen' || sorte === 'decimal' ? { sorte } : {}),
        ...(donneeListe ? { donneeListe } : {}),
        ...(estMatrice ? { estMatrice: true } : {}),
        ...(estListe ? { estListe: true } : {}),
        ...(expr ? { expressionAst: expr } : {}),
      };
    });
    const champs = new Map<string, Expression>();
    const voir = (n: unknown): void => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) return n.forEach(voir);
      const o = n as Record<string, unknown>;
      const objet = o.objet as { type?: string; nom?: string } | undefined;
      if (o.type === 'AccesChamp' && objet?.type === 'Reference' && objet.nom && portee.has(objet.nom)) {
        champs.set(nomDuChampLibre(objet.nom, String(o.champ)), o as unknown as Expression);
      }
      for (const [cle, v] of Object.entries(o)) if (cle !== 'lu') voir(v);
    };
    voir([e, ...this.tableaux.values()]);
    for (const [nom, acces] of champs) {
      const objet = (acces as unknown as { objet: { nom: string }; champ: string });
      const sorte = this.sorte(acces, portee);
      libres.push({ nom, champ: { fiche: objet.objet.nom, champ: objet.champ }, ...(sorte === 'texte' || sorte === 'nombre' || sorte === 'booleen' || sorte === 'decimal' ? { sorte } : {}) });
    }
    const analyse = analyserOptimDuServeur(outilsTableaux!, e, this.tableaux, libres);
    this.reporterErreursSousAnalyse(analyse.erreurs);
    if (analyse.erreurs.length || !analyse.valeur) return vide;
    return {
      genre: 'optim',
      valeur: analyse.valeur,
      chaine: analyse.chaine,
      libres: analyse.libres.map((nom) => ({ nom, valeur: this.valeur(champs.get(nom) ?? ({ type: 'Reference', nom, ligne } as Expression), portee) })),
    };
  }

  /**
   * Une expression de calcul symbolique sur le serveur : analysée comme un petit programme
   * afin de réutiliser 100 % des vérifications de `src/analyse/symbolique.ts` et de `src/ri/symbolique.ts`.
   */
  private symboliqueDeDonnees(e: Expression, portee: Portee): ValeurServeurRI {
    const ligne = (e as { ligne?: number }).ligne ?? 0;
    const candidats = new Set([...this.libres.keys(), ...this.locaux, ...this.parametres.keys(), ...this.sortes.keys(), ...this.formulesLocales, ...this.listesFormulesLocales]);
    const libres: LibreSymboliqueServeur[] = [...candidats].filter((nom) => !this.tableaux.has(nom)).map((nom) => {
      const estFormule = this.formulesLocales.has(nom);
      const estListeFormules = this.listesFormulesLocales.has(nom);
      const sorte = estFormule || estListeFormules ? undefined : (this.sortes.get(nom) ?? this.sorte({ type: 'Reference', nom, ligne } as Expression, portee));
      return {
        nom,
        ...(sorte === 'texte' || sorte === 'nombre' || sorte === 'booleen' || sorte === 'decimal' ? { sorte } : {}),
        ...(estFormule ? { estFormule: true } : {}),
        ...(estListeFormules ? { estListeFormules: true } : {}),
      };
    });
    const champs = new Map<string, Expression>();
    const voir = (n: unknown): void => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) return n.forEach(voir);
      const o = n as Record<string, unknown>;
      const objet = o.objet as { type?: string; nom?: string } | undefined;
      if (o.type === 'AccesChamp' && objet?.type === 'Reference' && objet.nom && portee.has(objet.nom)) {
        champs.set(nomDuChampLibre(objet.nom, String(o.champ)), o as unknown as Expression);
      }
      for (const [cle, v] of Object.entries(o)) if (cle !== 'lu') voir(v);
    };
    voir(e);
    for (const [nom, acces] of champs) {
      const objet = (acces as unknown as { objet: { nom: string }; champ: string });
      const sorte = this.sorte(acces, portee);
      libres.push({ nom, champ: { fiche: objet.objet.nom, champ: objet.champ }, ...(sorte === 'texte' || sorte === 'nombre' || sorte === 'booleen' || sorte === 'decimal' ? { sorte } : {}) });
    }
    const analyse = analyserSymboliqueDuServeur(outilsTableaux!, e, libres);
    this.reporterErreursSousAnalyse(analyse.erreurs);
    if (analyse.erreurs.length || !analyse.valeur) return vide;
    return {
      genre: 'symbolique',
      valeur: analyse.valeur,
      libres: analyse.libres.map((nom) => ({ nom, valeur: this.valeur(champs.get(nom) ?? ({ type: 'Reference', nom, ligne } as Expression), portee) })),
    };
  }

  /**
   * Un tableau du serveur : analysé comme un petit programme (tableaux-serveur.ts), avec les valeurs du serveur qu'il
   * lit (paramètres, calculs, valeurs reçues).
   */
  private tableauDeDonnees(e: Expression, portee: Portee): ValeurServeurRI {
    const ligne = (e as { ligne?: number }).ligne ?? 0;
    const candidats = new Set([...this.libres.keys(), ...this.locaux, ...this.parametres.keys(), ...this.sortes.keys()]);
    const libres: LibreDuTableau[] = [...candidats].filter((nom) => !this.tableaux.has(nom)).map((nom) => {
      const sorte = this.sortes.get(nom) ?? this.sorte({ type: 'Reference', nom, ligne } as Expression, portee);
      return { nom, ...(sorte === 'texte' || sorte === 'nombre' || sorte === 'booleen' || sorte === 'decimal' ? { sorte } : {}) };
    });
    // Les champs lus d'une fiche du serveur (« import.seuil ») : chacun une valeur libre.
    const champs = new Map<string, Expression>();
    const voir = (n: unknown): void => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) return n.forEach(voir);
      const o = n as Record<string, unknown>;
      const objet = o.objet as { type?: string; nom?: string } | undefined;
      if (o.type === 'AccesChamp' && objet?.type === 'Reference' && objet.nom && portee.has(objet.nom)) champs.set(nomDuChampLibre(objet.nom, String(o.champ)), o as unknown as Expression);
      for (const [cle, v] of Object.entries(o)) if (cle !== 'lu') voir(v);
    };
    voir([e, ...this.tableaux.values()]);
    for (const [nom, acces] of champs) {
      const objet = (acces as unknown as { objet: { nom: string }; champ: string });
      const sorte = this.sorte(acces, portee);
      libres.push({ nom, champ: { fiche: objet.objet.nom, champ: objet.champ }, ...(sorte === 'texte' || sorte === 'nombre' || sorte === 'booleen' || sorte === 'decimal' ? { sorte } : {}) });
    }
    const analyse = analyserTableauDuServeur(outilsTableaux!, e, this.tableaux, libres);
    this.reporterErreursSousAnalyse(analyse.erreurs);
    if (analyse.erreurs.length) return vide;
    return {
      genre: 'tableau',
      chaine: analyse.chaine,
      libres: analyse.libres.map((nom) => ({ nom, valeur: this.valeur(champs.get(nom) ?? ({ type: 'Reference', nom, ligne } as Expression), portee) })),
      estTableau: analyse.estTableau,
    };
  }

  /** Un tableau nommé (« calcul chers = lire tableau … ») : rien n'est calculé ici ; ceux qui le lisent le recalculent. */
  private nommerTableau(nom: string, valeur: Expression, portee: Portee, ligne: number): InstructionServeurRI | undefined {
    if (!outilsTableaux || !litUnTableauDuServeur(valeur, this.tableaux)) return undefined;
    const lu = this.tableauDeDonnees(valeur, portee);
    if (lu.genre !== 'tableau' || !lu.estTableau) return undefined;
    this.declarerLocal(nom, portee, ligne);
    this.tableaux.set(nom, valeur);
    return { type: 'valeurLocale', nom, valeur: { genre: 'valeur', valeur: null } };
  }

  /** Une fiche qu'une lecture fautive n'a pas pu nommer : déjà signalée, elle ne l'est pas une seconde fois plus bas. */
  private readonly sansDonnee = new Set<string>();
  private libres = new Map<string, number>();
  private tuples = new Map<string, FormeTuple>();
  private sortes = new Map<string, SorteSimple>();
  /** Les calculs qui tiennent une date (« calcul fin = conge.date_fin »). */
  private locauxDates = new Set<string>();
  private prochainIdentifiant = 0;
  /** L'élément lu par un « dont » en cours : ses champs se nomment seuls (« prix est inferieur a 10 »). */
  private elementDont: number | undefined;
  /** « serie dont cle est "x" » : la fiche lue par le « dont » sur une donnée, ses champs se nomment seuls. */
  private elementFiche: { nom: string; donnee: Donnee } | undefined;
  private prochainElement = 0;
  /** « , une par une » n'est permis que sur la boucle seule d'une tâche. */
  permetUneParUne = false;
  /** Dans un bloc « websocket » : « envoyer … au client » et « envoyer … a tous » y sont permis. */
  dansWebsocket = false;
  /** Dans un bloc d'un salon (salons.ts) : « envoyer evenement … au salon » et « joueurs du salon » y sont permis. */
  dansSalon = false;
  /** Dans un bloc « avant chaque requete » : « requete.* » et « refuser avec <statut> » y sont permis. */
  dansAvantRequete = false;
  /** Dans un bloc « quand on recoit » : « repondre », « refuser <statut> » et « requete.* » y sont permis. */
  dansRequeteLibre = false;
  /** Dans « quand … est cree » : « refuser <statut> » y est permis, la création est annulée. */
  dansCreation = false;
  /** « quand … est cree » d'une route où l'on crée sans être connecté : qui peut le faire. */
  creationSansPersonne: { par: 'tous' | 'service'; donnee: string; action: 'creer' | 'modifier' } | undefined;
  /** Dans un bloc « en file d'attente » : l'imbrication est interdite. */
  dansFileAttente = false;

  private lierValeur(nom: string, portee: Portee): number {
    const identifiant = ++this.prochainIdentifiant;
    this.libres.set(nom, identifiant);
    portee.delete(nom);
    return identifiant;
  }

  /** « statut est "ouverte" et total est superieur a 100 » : les champs existent. */
  filtres(liste: FiltreServeur[], donnee: Donnee, portee: Portee, ligne: number): FiltreServeurRI[] {
    return liste.map(({ champ, operateur, valeur }) => {
      const trouve = simplifier(champ) === 'id' ? { nom: 'id' } : champDe(donnee, champ);
      if (!trouve) this.erreur(`la donnée « ${donnee.nom} » n'a pas de champ « ${champ} ». Champs : ${donnee.champs.map((c) => c.nom).join(', ')}.${proposerNom(champ, donnee.champs.map((c) => c.nom))}`, ligne);
      if (trouve && 'enSecret' in trouve && trouve.enSecret) {
        this.erreur(`le champ « ${trouve.nom} » est « en secret » : impossible de chercher ou filtrer sur un champ chiffré.`, ligne);
      }
      if (trouve && 'type' in trouve && trouve.type.genre === 'decimal' && comparaisonsDecimales.has(operateur)) {
        const comparee = operateur === 'egal' ? this.valeurDeChamp(trouve.type, valeur, portee) : this.versDecimal(valeur, portee);
        return { champ: trouve.nom, operateur, valeur: comparee, decimal: true };
      }
      const dates = (trouve && 'type' in trouve && trouve.type.genre === 'date') || this.estDate(valeur, portee);
      return { champ: trouve?.nom ?? champ, operateur, valeur: this.valeur(valeur, portee), ...(dates && ORDRES.has(operateur) ? { dates: true as const } : {}) };
    });
  }

  /** « commande.total », « utilisateur.id » : ce que la valeur désigne. */
  private acces(nom: string, champ: string, portee: Portee, ligne: number): ValeurServeurRI {
    const identifiant = this.libres.get(nom);
    if (identifiant !== undefined) return { genre: 'acces', objet: { genre: 'libre', identifiant }, champ };
    if (this.locaux.has(nom)) return { genre: 'acces', objet: { genre: 'local', nom }, champ };
    // Dans « liste dont attributes.links.al est m.id », un nom seul est un champ de chaque élément.
    if (this.elementDont !== undefined && !portee.has(nom) && nom !== 'utilisateur' && nom !== 'erreur') {
      return { genre: 'acces', objet: { genre: 'acces', objet: { genre: 'libre', identifiant: this.elementDont }, champ: nom }, champ };
    }
    if (nom === 'utilisateur') {
      if (this.dansFileAttente) this.erreur('le travail « en file d’attente » se fait plus tard, sans personne connectée : notez d’abord la valeur, par exemple « calcul auteur = utilisateur.id », puis employez « auteur ».', ligne);
      else if (this.creationSansPersonne?.par === 'tous') this.erreur(`tout le monde peut ${this.creationSansPersonne.action === 'creer' ? 'créer' : 'modifier'} « ${this.creationSansPersonne.donnee} » sur cette route, même sans se connecter : « utilisateur » n’existe pas ici. Écrivez « connecte peut ${this.creationSansPersonne.action} ${this.creationSansPersonne.donnee} ».`, ligne);
      else if (this.creationSansPersonne) this.erreur(`un autre serveur du projet peut ${this.creationSansPersonne.action === 'creer' ? 'créer' : 'modifier'} « ${this.creationSansPersonne.donnee} » sur cette route, sans personne connectée : « utilisateur » n’existe pas ici.`, ligne);
      else if (!this.avecUtilisateur) this.erreur('une tâche planifiée tourne sans personne connectée : « utilisateur » n’existe pas ici.', ligne);
      return { genre: 'utilisateur', champ };
    }
    const donnee = portee.get(nom);
    if (!donnee) {
      if (!this.sansDonnee.has(nom)) this.erreur(`« ${nom} » n'existe pas ici. Valeurs connues : ${[...portee.keys()].join(', ') || 'aucune'}.${proposerNom(nom, [...portee.keys()])}`, ligne);
      return vide;
    }
    if (simplifier(champ) === 'id') return { genre: 'champ', fiche: nom, champ: 'id' };
    const trouve = champDe(donnee, champ);
    if (!trouve) {
      this.erreur(`la donnée « ${donnee.nom} » n'a pas de champ « ${champ} ». Champs : ${donnee.champs.map((c) => c.nom).join(', ')}.${proposerNom(champ, donnee.champs.map((c) => c.nom))}`, ligne);
      return vide;
    }
    return this.champLu(trouve.type, { genre: 'champ', fiche: nom, champ: trouve.nom });
  }

  valeur(e: Expression, portee: Portee): ValeurServeurRI {
    // Un tableau de données, ou une lecture d'un tableau (tableaux-serveur.ts).
    if (outilsTableaux && litUnTableauDuServeur(e, this.tableaux)) return this.tableauDeDonnees(e, portee);
    // Un bloc d'optimisation mathématique (optim-serveur.ts).
    if (outilsTableaux && e.type === 'OperationOptim') return this.optimDeDonnees(e, portee);
    // Une expression de calcul symbolique (symbolique-serveur.ts).
    if (outilsTableaux && estExpressionSymboliqueServeur(e, this.formulesLocales)) return this.symboliqueDeDonnees(e, portee);
    switch (e.type) {
      // « joueurs du salon » : la liste que le salon donne à chacun de ses blocs (salons.ts).
      case 'ValeurSalon':
        if (e.operation !== 'joueurs') this.erreur('« le salon est connecte » se lit dans une page : le serveur, lui, est toujours là.', e.ligne);
        else if (!this.dansSalon) this.erreur(`« joueurs du salon » s'écrit dans un bloc d'un salon du serveur (quand un joueur rejoint, quand un joueur quitte, quand un evenement … arrive dans, a chaque pas de).`, e.ligne);
        return { genre: 'local', nom: LOCALE_JOUEURS_SALON };
      case 'ValeurVoix':
        this.erreur('« micro est coupe », « un son joue » et « … est remonte » se lisent dans une page, pas dans le serveur.', e.ligne);
        return { genre: 'valeur', valeur: false };
      case 'Nombre':
      case 'Booleen':
        return { genre: 'valeur', valeur: e.valeur as number | boolean };
      // « 3 kilometres » : rangé dans l'unité de base (3000 mètres).
      case 'Mesure':
        return { genre: 'valeur', valeur: enUniteDeBase(e.valeur, e.unite) };
      case 'Chaine':
        return {
          genre: 'texte',
          parties: e.parties.map((p) => {
            if (p.type !== 'variable') return { texte: p.valeur };
            const [nom, champ, ...reste] = p.valeur.split('.');
            const identifiant = this.libres.get(nom);
            if (identifiant !== undefined) {
              const racine: ValeurServeurRI = { genre: 'libre', identifiant };
              return { valeur: champ === undefined ? racine : [champ, ...reste].reduce<ValeurServeurRI>((objet, cle) => ({ genre: 'acces', objet, champ: cle }), racine) };
            }
            if (champ === undefined && this.locaux.has(nom)) return { valeur: { genre: 'local', nom } };
            if (champ === undefined || reste.length > 0) {
              this.erreur(`« {${p.valeur}} » : sur le serveur, on montre le champ d'une fiche, par exemple {commande.total}.`, e.ligne);
              return { texte: '' };
            }
            return { valeur: this.acces(nom, champ, portee, e.ligne) };
          }),
        };
      case 'AccesChamp': {
        if (e.objet.type === 'Reference' && e.objet.nom === 'requete') {
          if (!this.dansAvantRequete && !this.dansRequeteLibre) {
            this.erreur('« requete.… » ne s’écrit que dans « avant chaque requete : ».', e.ligne);
            return vide;
          }
          if (e.champ === 'adresse' || e.champ === 'methode') return { genre: 'requete', champ: e.champ };
          this.erreur(`« requete.${e.champ} » n'existe pas : écris requete.entete "…", requete.adresse ou requete.methode.`, e.ligne);
          return vide;
        }
        if (this.sorte(e.objet, portee) === 'elementXml') {
          if (e.champ !== 'nom') this.erreur('un élément XML a le champ « nom ». Pour lire un attribut, utilisez « attribut "…" de … ».', e.ligne);
          return generaliste('nomXml', this.valeur(e.objet, portee), { genre: 'valeur', valeur: e.ligne });
        }
        if (this.sorte(e.objet, portee) === 'image') {
          if (e.champ !== 'largeur' && e.champ !== 'hauteur') {
            this.erreur(`une image a deux champs : « largeur » et « hauteur » ; « ${e.champ} » n'existe pas.`, e.ligne);
            return vide;
          }
          return generaliste(e.champ === 'largeur' ? 'visionLargeur' : 'visionHauteur', this.valeur(e.objet, portee));
        }
        if (e.objet.type === 'Reference') return this.acces(e.objet.nom, e.champ, portee, e.ligne);
        const objet = this.valeur(e.objet, portee);
        if (objet.genre !== 'valeur' && objet.genre !== 'aujourdhui' && objet.genre !== 'calcul' && objet.genre !== 'texte') {
          return this.champLu(this.typeChampServeur(e, portee), { genre: 'acces', objet, champ: e.champ });
        }
        break;
      }
      case 'AppelMethode': {
        if (e.objet.type === 'Reference' && e.objet.nom === 'requete' && e.methode === 'entete') {
          if (!this.dansAvantRequete && !this.dansRequeteLibre) {
            this.erreur('« requete.entete » ne s’écrit que dans « avant chaque requete : ».', e.ligne);
            return vide;
          }
          if (e.arguments.length !== 1) {
            this.erreur('« requete.entete » attend le nom d’un en-tête, par exemple requete.entete "x-version".', e.ligne);
            return vide;
          }
          return { genre: 'requeteEntete', nom: this.valeur(e.arguments[0]!, portee) };
        }
        break;
      }
      case 'Liste':
        return { genre: 'liste', elements: e.elements.map((element) => this.valeur(element, portee)) };
      case 'Agregat':
        if (this.sorte(e.liste, portee) === 'listeDecimale') return generaliste('agregatDecimal', this.valeur(e.liste, portee), { genre: 'valeur', valeur: e.operation });
        break;
      case 'Tri':
        if (!e.champ && this.sorte(e.liste, portee) === 'listeDecimale') return generaliste('trierDecimaux', this.valeur(e.liste, portee), { genre: 'valeur', valeur: e.decroissant });
        break;
      case 'Appel': {
        const f = calculsNatifs.get(e.nom);
        if (!f) break;
        if (this.libres.size || this.elementDont !== undefined || this.elementFiche) {
          this.erreur(`sur le serveur, la fonction « ${e.nom} » attend son résultat. Calculez-le avant le parcours de la liste.`, e.ligne);
          return vide;
        }
        if (e.arguments.length !== f.parametres.length) {
          this.erreur(`la fonction « ${e.nom} » attend ${f.parametres.length} valeurs, mais en reçoit ${e.arguments.length}.`, e.ligne);
          return vide;
        }
        for (const [i, argument] of e.arguments.entries()) {
          const type = f.parametres[i]!.type!;
          const parametre = f.parametres[i]!.nom;
          const valeur = this.sorte(argument, portee);
          const liste = argument.type === 'Liste' || this.typeChampServeur(argument, portee)?.genre === 'liste';
          if ((type.genre === 'liste' && valeur !== undefined) || (type.genre === 'nombre' && (liste || (valeur !== undefined && valeur !== 'nombre')))) {
            this.erreur(`la fonction « ${e.nom} » attend ${type.genre === 'liste' ? 'une liste de nombres' : 'un nombre'} pour « ${parametre} ».`, e.ligne);
          }
        }
        return { genre: 'appelCalculNatif', nom: e.nom, arguments: e.arguments.map((a) => this.valeur(a, portee)) };
      }
      case 'Calcul':
        if (this.sorte(e, portee) === 'decimal') {
          return generaliste(OPERATIONS_DECIMALES[e.operateur], this.versDecimal(e.gauche, portee), this.versDecimal(e.droite, portee));
        }
        if ([e.gauche, e.droite].some((cote) => this.estDate(cote, portee))) {
          this.erreur(`« ${e.operateur} » calcule avec des nombres, et une date n'en est pas un. Sur le serveur, écrivez « jours entre debut et fin », ou « debut plus 3 jours ».`, e.ligne);
        }
        return { genre: 'calcul', operateur: e.operateur, gauche: this.valeur(e.gauche, portee), droite: this.valeur(e.droite, portee) };
      case 'Reference': {
        // Dans « serie dont cle est "x" », un nom seul qui est un champ de la donnée désigne ce champ.
        if (this.elementFiche && (simplifier(e.nom) === 'id' || champDe(this.elementFiche.donnee, e.nom))) return this.acces(this.elementFiche.nom, e.nom, portee, e.ligne);
        const identifiant = this.libres.get(e.nom);
        if (identifiant !== undefined) return { genre: 'libre', identifiant };
        if (simplifier(e.nom) === 'aujourdhui') return { genre: 'aujourdhui' };
        if (this.locaux.has(e.nom)) {
          const lu: ValeurServeurRI = { genre: 'local', nom: e.nom };
          return this.champLu(this.parametres.get(e.nom), lu);
        }
        if (portee.has(e.nom)) return { genre: 'fiche', fiche: e.nom };
        if (this.elementDont !== undefined) return { genre: 'acces', objet: { genre: 'libre', identifiant: this.elementDont }, champ: e.nom };
        if (this.elementFiche) {
          const champs = this.elementFiche.donnee.champs.map((c) => c.nom);
          this.erreur(`« ${e.nom} » n'est ni un champ de « ${this.elementFiche.donnee.nom} » ni une valeur ici. Champs : ${champs.join(', ')}.${proposerNom(e.nom, [...champs, ...this.locaux])}`, e.ligne);
          return vide;
        }
        break;
      }
      // « conge.date_fin plus 3 jours », « jours entre conge.date_debut et conge.date_fin » : comme dans une page.
      case 'DateDecalee':
        this.attendreUneDate(e.date, portee);
        if (![undefined, 'nombre'].includes(this.sorte(e.nombre, portee)) || this.estDate(e.nombre, portee)) this.erreur(`« ${e.signe > 0 ? 'plus' : 'moins'} … ${e.unite} » attend un nombre.`, e.ligne);
        return { genre: 'dateDecalee', date: this.valeur(e.date, portee), nombre: this.valeur(e.nombre, portee), unite: e.unite, signe: e.signe };
      case 'JoursEntre':
        for (const date of [e.debut, e.fin]) this.attendreUneDate(date, portee);
        return { genre: 'joursEntre', debut: this.valeur(e.debut, portee), fin: this.valeur(e.fin, portee) };
      case 'DateDuJour':
        return e.maintenant ? { genre: 'maintenant' } : { genre: 'aujourdhui' };
      case 'Rien':
        return { genre: 'valeur', valeur: null };
      case 'Fiche':
        return { genre: 'objet', champs: e.champs.map((c) => ({ nom: e.tuple ? camel(c.nom) : c.nom, valeur: this.valeur(c.valeur, portee) })) };
      case 'OperationTexte':
        return { genre: 'texteOp', operation: e.operation, valeur: this.valeur(e.valeur, portee) };
      case 'TexteServeur':
        return { genre: 'texteOp', operation: e.operation, valeur: this.valeur(e.valeur, portee) };
      case 'Remplacement':
        return { genre: 'remplacer', cherche: this.valeur(e.cherche, portee), par: this.valeur(e.remplace, portee), dans: this.valeur(e.dans, portee) };
      case 'ValeurAuChoix':
        return { genre: 'choix', test: this.test(e.test, portee), alors: this.valeur(e.alors, portee), sinon: this.valeur(e.sinon, portee) };
      case 'ValeurDeSecours':
        return { genre: 'secours', valeur: this.valeur(e.valeur, portee), secours: this.valeur(e.secours, portee) };
      case 'TableLue': {
        const table = (this.serveur.tables ?? []).find((t) => simplifier(t.nom) === simplifier(e.table));
        const cle = this.valeur(e.cle, portee);
        if (!table) {
          const noms = (this.serveur.tables ?? []).map((t) => t.nom);
          this.erreur(`« ${e.table} de … » : la table « ${e.table} » n'existe pas dans le serveur « ${this.serveur.nom} ». ${noms.length ? `Tables : ${noms.join(', ')}.${proposerNom(e.table, noms)}` : 'Déclarez-la : table ' + e.table + ' : puis une ligne par correspondance ("FINISHED" donne "termine").'}`, e.ligne);
          return vide;
        }
        return { genre: 'table', lignes: table.lignes.map((l) => [l.cle, l.valeur]), cle };
      }
      case 'Horodatage':
        return { genre: 'horodatage', partie: e.partie, valeur: this.valeur(e.valeur, portee) };
      case 'TexteCoupe':
        if (!Number.isInteger(e.longueur) || e.longueur < 1 || e.longueur > 100_000) this.erreur(`« coupe a ${e.longueur} caracteres » : la longueur va de 1 à 100 000 caractères.`, e.ligne);
        return { genre: 'coupe', valeur: this.valeur(e.valeur, portee), longueur: e.longueur };
      case 'FichierTexte':
        // Le contenu est lu par la compilation du projet ; sans lui, l'erreur est déjà dite là.
        return { genre: 'valeur', valeur: e.contenu ?? '' };
      case 'Premier':
        return { genre: 'premier', liste: this.valeur(e.liste, portee) };
      case 'PlusProches':
        this.erreur(`« les ${e.nombre} plus proches » s’écrit seul dans un calcul : calcul proches = les ${e.nombre} plus proches de "…" parmi ${e.donnee}.`, e.ligne);
        return vide;
      case 'Premiers':
        if (e.nombre.type !== 'Nombre') break;
        return { genre: 'premiers', nombre: e.nombre.valeur, liste: this.valeur(e.liste, portee) };
      case 'Compte':
        if (this.sorte(e.liste, portee) === 'octets') return generaliste('compterOctets', this.valeur(e.liste, portee));
        return { genre: 'compte', liste: this.valeur(e.liste, portee) };
      case 'ElementDe': {
        if (this.sorte(e.liste, portee) === 'octets') return generaliste('elementOctets', this.valeur(e.position, portee), this.valeur(e.liste, portee));
        const forme = this.formeTuple(e.liste, portee);
        if (!forme) return { genre: 'element', position: this.valeur(e.position, portee), liste: this.valeur(e.liste, portee) };
        const position = positionTuple(e.position, forme.length);
        if (!position) {
          this.erreur(`la position dans un tuple doit être un nombre entier écrit entre 1 et ${forme.length}.`, e.ligne);
          return vide;
        }
        return { genre: 'acces', objet: this.valeur(e.liste, portee), champ: camel(`element_${position}`) };
      }
      case 'OperationGeneraliste': {
        verifierFuseaux(e, this.erreur.bind(this));
        const premier = e.arguments[0];
        const ecrit = e.operation === 'enDecimal' && premier ? nombreEcritEnDecimal(premier) : undefined;
        const operation = e.operation === 'texteDesOctets' && premier && this.sorte(premier, portee) === 'elementXml' ? 'texteXml' : e.operation;
        const signature = SIGNATURES_XML_ARCHIVES[operation];
        if (signature) {
          if (estGzip(operation)) this.erreur('la compression gzip s’écrit dans le bloc « programme : ». Compilez avec la cible programme ou C.', e.ligne);
          signature.arguments.forEach((attendu, i) => {
            const sorte = this.sorte(e.arguments[i]!, portee);
            if (sorte && (sorte === 'listeXml' ? 'liste' : sorte) !== attendu.genre) this.erreur(`« ${signature.mot} » attend ${decrireType(attendu)} ; vérifiez la valeur donnée.`, e.ligne);
          });
          return generaliste(operation, ...e.arguments.map((a) => this.valeur(a, portee)), { genre: 'valeur', valeur: e.ligne });
        }
        if (estOperationVision(operation)) {
          const types = e.arguments.map((a) => {
            const s = this.sorte(a, portee);
            if (!s) return { genre: 'inconnu' as const };
            if (s === 'listeXml' || s === 'listeDecimale') return { genre: 'liste' as const, de: { genre: 'inconnu' as const } };
            return { genre: s } as import('./types.js').TypeValeur;
          });
          analyserOperationVision(e, operation, types, this.erreur.bind(this));
          return generaliste(operation, ...e.arguments.map((a) => this.valeur(a, portee)));
        }
        if (premier) this.verifierConversion(e.operation, premier, portee);
        return generaliste(e.operation, ...(ecrit?.arguments ?? e.arguments).map((a) => this.valeur(a, portee)));
      }
      // « (n donne n * 2) » : chaque valeur reçue devient une valeur libre, le temps du calcul.
      case 'FonctionAnonyme': {
        const libresAvant = this.libres;
        this.libres = new Map(libresAvant);
        const identifiants = e.parametres.map((p) => {
          const identifiant = ++this.prochainIdentifiant;
          this.libres.set(p.nom, identifiant);
          return identifiant;
        });
        try {
          return { genre: 'fonctionAnonyme', identifiants, corps: this.valeur(e.corps, portee) };
        } finally {
          this.libres = libresAvant;
        }
      }
      case 'ListeAvecFonction': {
        const exemple = { transformer: '(n donne n * 2)', filtrer: '(n donne n est superieur a 10)', trier: '(m donne longueur de m)', cumuler: '(somme et n donne somme + n)' }[e.operation];
        if (e.fonction.type !== 'FonctionAnonyme') {
          this.erreur(`« ${e.operation} … avec » : sur le serveur, la fonction s'écrit sur place, par exemple ${exemple}.`, e.ligne);
          return vide;
        }
        const attendus = e.operation === 'cumuler' ? 2 : 1;
        if (e.fonction.parametres.length !== attendus) {
          this.erreur(`« ${e.operation} … avec » donne à la fonction ${attendus === 2 ? 'deux valeurs : le cumul, puis l\'élément' : 'une valeur : l\'élément'} ${exemple} ; celle-ci en reçoit ${e.fonction.parametres.length}.`, e.ligne);
          return vide;
        }
        return {
          genre: 'listeFonction',
          operation: e.operation,
          liste: this.valeur(e.liste, portee),
          fonction: this.valeur(e.fonction, portee),
          ...(e.depart ? { depart: this.valeur(e.depart, portee) } : {}),
          ...(e.decroissant ? { decroissant: true } : {}),
        };
      }
      case 'TestValeur':
        return { genre: 'condition', test: this.test(e.test, portee) };
      case 'OperationNombre':
        return { genre: 'operationNombre', operation: e.operation, valeur: this.valeur(e.valeur, portee), ...(e.diviseur ? { diviseur: this.valeur(e.diviseur, portee) } : {}) };
      case 'Intervalle':
        return { genre: 'intervalle', debut: this.valeur(e.debut, portee), fin: this.valeur(e.fin, portee) };
      case 'TexteAvant':
        return { genre: 'texteAvant', valeur: this.valeur(e.valeur, portee), repere: this.valeur(e.repere, portee) };
      case 'Filtre': {
        const surDonnee = this.donneeDuDont(e.liste, portee);
        if (surDonnee) {
          const { fiche, test } = this.testSurFiche(surDonnee, e.test, portee);
          return { genre: 'filtreDonnee', donnee: surDonnee.nom, fiche, test };
        }
        const liste = this.valeur(e.liste, portee);
        const identifiant = ++this.prochainIdentifiant;
        const avant = this.elementDont;
        this.elementDont = identifiant;
        try {
          return { genre: 'filtre', liste, identifiant, test: this.test(e.test, portee) };
        } finally {
          this.elementDont = avant;
        }
      }
      default:
        break;
    }
    this.erreur('sur le serveur, une valeur est un texte, un nombre, un champ de fiche (commande.total), une valeur reçue ou un calcul avec eux.', (e as { ligne: number }).ligne);
    return vide;
  }

  test(t: Test, portee: Portee): TestServeurRI {
    if (t.type === 'Combinaison') return { genre: 'combinaison', operateur: t.operateur, gauche: this.test(t.gauche, portee), droite: this.test(t.droite, portee) };
    if (t.droite && comparaisonsDecimales.has(t.operateur) && t.gauche.type !== 'Rien' && t.droite.type !== 'Rien' &&
        (this.sorte(t.gauche, portee) === 'decimal' || this.sorte(t.droite, portee) === 'decimal')) {
      return {
        genre: 'comparaison', operateur: t.operateur,
        gauche: generaliste('comparerDecimaux', this.versDecimal(t.gauche, portee), this.versDecimal(t.droite, portee)),
        droite: { genre: 'valeur', valeur: 0 },
        ...(t.negation ? { negation: true } : {}),
      };
    }
    if (t.droite && (t.operateur === 'egal' || t.operateur === 'different') &&
        this.sorte(t.gauche, portee) === 'octets' && this.sorte(t.droite, portee) === 'octets') {
      return {
        genre: 'comparaison', operateur: t.operateur,
        gauche: generaliste('comparerOctets', this.valeur(t.gauche, portee), this.valeur(t.droite, portee)),
        droite: { genre: 'valeur', valeur: 0 },
        ...(t.negation ? { negation: true } : {}),
      };
    }
    return {
      genre: 'comparaison',
      operateur: t.operateur,
      gauche: this.valeur(t.gauche, portee),
      ...(t.droite ? { droite: this.valeur(t.droite, portee) } : {}),
      ...(t.negation ? { negation: true } : {}),
      ...(t.droite && ORDRES.has(t.operateur) && (this.estDate(t.gauche, portee) || this.estDate(t.droite, portee)) ? { dates: true as const } : {}),
    };
  }

  /** Un nombre, un booléen… à la place d'une date : le calcul ne donnerait rien. */
  private attendreUneDate(expression: Expression, portee: Portee): void {
    const sorte = this.sorte(expression, portee);
    if (sorte && sorte !== 'texte') this.erreur("une date s'écrit comme « aujourd'hui », « 2026-11-07 » ou un champ « date » d'une fiche.", expression.ligne);
  }

  /** Une date : un champ « date », « aujourd'hui », « maintenant », ou un calcul qui en a reçu une. */
  private estDate(expression: Expression, portee: Portee): boolean {
    if (expression.type === 'DateDuJour' || expression.type === 'DateDecalee') return true;
    if (expression.type === 'Reference' && (this.locauxDates.has(expression.nom) || simplifier(expression.nom) === 'aujourdhui')) return true;
    return this.typeChampServeur(expression, portee)?.genre === 'date';
  }

  private versDecimal(expression: Expression, portee: Portee): ValeurServeurRI {
    const ecrit = nombreEcritEnDecimal(expression);
    if (ecrit) return this.valeur(ecrit, portee);
    if (expression.type === 'Calcul') {
      return generaliste(OPERATIONS_DECIMALES[expression.operateur], this.versDecimal(expression.gauche, portee), this.versDecimal(expression.droite, portee));
    }
    const sorte = this.sorte(expression, portee);
    if (sorte && sorte !== 'decimal') this.erreur(MELANGE_DECIMAL, expression.ligne);
    const lu = this.valeur(expression, portee);
    return sorte || expression.type === 'Rien' ? lu : generaliste('decimalDuServeur', lu, { genre: 'valeur', valeur: true });
  }

  private verifierConversion(operation: Extract<ValeurServeurRI, { genre: 'generaliste' }>['operation'], expression: Expression, portee: Portee): void {
    const sorte = this.sorte(expression, portee);
    if (!sorte) return;
    if (operation === 'enDecimal' && sorte !== 'decimal' && sorte !== 'nombre' && sorte !== 'texte') this.erreur('« en decimal de » attend un nombre ou un texte décimal valide.', expression.ligne);
    if (operation === 'octetsDe' && sorte !== 'texte') this.erreur('« octets de » attend un texte.', expression.ligne);
    if (operation === 'texteDesOctets' && sorte !== 'octets') this.erreur('« texte de » attend des octets.', expression.ligne);
  }

  private sorte(expression: Expression, portee: Portee): SorteSimple | undefined {
    if (expression.type === 'Appel' && calculsNatifs.get(expression.nom)?.retour?.genre === 'nombre') return 'nombre';
    if (expression.type === 'Nombre' || expression.type === 'Mesure' || expression.type === 'Compte' || expression.type === 'OperationNombre' || expression.type === 'JoursEntre') return 'nombre';
    if (expression.type === 'Booleen' || expression.type === 'TestValeur') return 'booleen';
    if (expression.type === 'Chaine' || expression.type === 'OperationTexte' && expression.operation !== 'longueur') return 'texte';
    if (expression.type === 'Liste' && expression.elements.length && expression.elements.every((element) => this.sorte(element, portee) === 'decimal')) return 'listeDecimale';
    if (expression.type === 'Tri' && !expression.champ && this.sorte(expression.liste, portee) === 'listeDecimale') return 'listeDecimale';
    if (expression.type === 'Agregat' && this.sorte(expression.liste, portee) === 'listeDecimale') return 'decimal';
    if (expression.type === 'Calcul') {
      return this.sorte(expression.gauche, portee) === 'decimal' || this.sorte(expression.droite, portee) === 'decimal' ? 'decimal' : 'nombre';
    }
    if (expression.type === 'ElementDe' && this.sorte(expression.liste, portee) === 'octets') return 'nombre';
    if (expression.type === 'OperationSymbolique') {
      if (expression.operation === 'enLatex') return 'texte';
      if (expression.operation === 'evaluer' || expression.operation === 'valeurNumerique') return 'nombre';
      return undefined;
    }
    if (expression.type === 'OperationGeneraliste') {
      switch (expression.operation) {
        case 'lireXml': case 'creerXml': case 'premierEnfantXml': return 'elementXml';
        case 'visionGris': case 'visionRedimensionner': case 'visionFlou': case 'visionBords': return 'image';
        case 'visionLargeur': case 'visionHauteur': return 'nombre';
        case 'enfantsXml': case 'enfantsXmlNom': return 'listeXml';
        case 'attributXml': case 'enXml': case 'nomXml': case 'texteXml': return 'texte';
        case 'enDecimal': return 'decimal';
        case 'octetsDe': return 'octets';
        case 'texteDesOctets':
        case 'enJson':
        case 'enBase64':
        case 'enHexadecimal':
        case 'empreinte': return 'texte';
        case 'enNombre': return 'nombre';
      }
    }
    if (expression.type === 'AccesChamp' && expression.objet.type === 'Reference' && expression.objet.nom === 'requete' && (expression.champ === 'adresse' || expression.champ === 'methode')) return 'texte';
    if (expression.type === 'AppelMethode' && expression.objet.type === 'Reference' && expression.objet.nom === 'requete' && expression.methode === 'entete') return 'texte';
    if (expression.type === 'Reference') {
      const locale = this.sortes.get(expression.nom);
      if (locale) return locale;
    }
    const type = this.typeChampServeur(expression, portee);
    if (type?.genre === 'liste' && type.de.genre === 'decimal') return 'listeDecimale';
    const genre = type?.genre;
    if (genre === 'nombre' || genre === 'texte' || genre === 'booleen' || genre === 'decimal' || genre === 'octets') return genre;
    return undefined;
  }

  private champLu(type: TypeChamp | undefined, valeur: ValeurServeurRI): ValeurServeurRI {
    if (type?.genre === 'decimal') return generaliste('decimalDuServeur', valeur);
    if (type?.genre === 'octets') return generaliste('octetsDuServeur', valeur);
    return valeur;
  }

  private valeurDeChamp(type: TypeChamp | undefined, expression: Expression, portee: Portee): ValeurServeurRI {
    if (type?.genre === 'decimal') return generaliste('lireJson', generaliste('enJson', this.versDecimal(expression, portee)));
    if (type?.genre === 'octets') {
      const sorte = this.sorte(expression, portee);
      if (sorte && sorte !== 'octets') this.erreur('un champ « octets » attend des octets. Pour encoder un texte, écrivez « octets de ».', expression.ligne);
      const lu = this.valeur(expression, portee);
      const verifie = sorte ? lu : generaliste('octetsDuServeur', lu, { genre: 'valeur', valeur: true });
      return generaliste('lireJson', generaliste('enJson', verifie));
    }
    if (type?.genre === 'liste' && expression.type === 'Liste') {
      return { genre: 'liste', elements: expression.elements.map((valeur) => this.valeurDeChamp(type.de, valeur, portee)) };
    }
    if (type?.genre === 'fiche' && expression.type === 'Fiche' && expression.tuple) {
      return { genre: 'objet', champs: expression.champs.map((champ, i) => ({ nom: camel(champ.nom), valeur: this.valeurDeChamp(type.champs[i]?.type, champ.valeur, portee) })) };
    }
    return this.valeur(expression, portee);
  }

  private typeChampServeur(expression: Expression, portee: Portee): TypeChamp | undefined {
    if (expression.type === 'Reference') {
      const champ = this.elementFiche && champDe(this.elementFiche.donnee, expression.nom);
      if (champ) return champ.type;
      if (!this.libres.has(expression.nom)) return this.parametres.get(expression.nom);
    }
    if (expression.type !== 'AccesChamp') return undefined;
    if (expression.objet.type === 'Reference') {
      const donnee = portee.get(expression.objet.nom);
      if (donnee) return champDe(donnee, expression.champ)?.type;
    }
    const objet = this.typeChampServeur(expression.objet, portee);
    return objet?.genre === 'fiche' ? objet.champs.find((champ) => champ.nom === expression.champ)?.type : undefined;
  }

  private formeTuple(expression: Expression, portee: Portee): FormeTuple | undefined {
    if (expression.type === 'Fiche' && expression.tuple) return expression.champs.map((champ) => this.formeTuple(champ.valeur, portee));
    if (expression.type === 'Reference' && !this.libres.has(expression.nom)) {
      const forme = this.tuples.get(expression.nom);
      if (forme) return forme;
    }
    if (expression.type === 'ElementDe') {
      const forme = this.formeTuple(expression.liste, portee);
      if (forme) return forme[positionTuple(expression.position, forme.length) - 1];
    }
    const depuisType = (type: TypeChamp | undefined): FormeTuple | undefined =>
      type?.genre === 'fiche' ? type.champs.map((champ) => depuisType(champ.type)) : undefined;
    return depuisType(this.typeChampServeur(expression, portee));
  }

  /** « creer action avec type = "boutique.creation" et nom = boutique.nom » : l'inscription part avec l'action, ou pas du tout. */
  private sceller(journal: NonNullable<Serveur['journauxScelles']>[number], creation: Extract<InstructionServeur, { type: 'CreerFiche' }>['creation'], portee: Portee, ligne: number): InstructionServeurRI {
    if (this.dansFileAttente || this.dansAvantRequete || this.dansWebsocket || this.dansSalon) this.erreur('une inscription au journal scellé va avec une action qui réussit ou échoue en entier : « quand … est cree : », « quand … est modifie : », une action, une tâche ou « quand on recoit … : ».', ligne);
    const { type, niveau, cible, details } = lireInscription(journal, creation, ligne, this.erreur);
    const fiches = [...portee.entries()].reverse();
    const groupe = journal.par === undefined ? undefined
      : fiches.find(([, d]) => d.par === journal.par)?.[0] !== undefined ? { fiche: fiches.find(([, d]) => d.par === journal.par)![0], champ: journal.par }
        : fiches.find(([, d]) => d.nom === journal.par)?.[0] !== undefined ? { fiche: fiches.find(([, d]) => d.nom === journal.par)![0], champ: 'id' } : undefined;
    if (journal.par !== undefined && !groupe) this.erreur(`le journal scellé « ${journal.nom} » est tenu par ${journal.par}, et aucune fiche ici n'indique laquelle.`, ligne);
    const acteur: ValeurServeurRI = this.avecUtilisateur && !this.creationSansPersonne ? { genre: 'utilisateur', champ: 'id' } : { genre: 'valeur', valeur: this.dansRequeteLibre || this.creationSansPersonne?.par === 'tous' ? 'visiteur' : 'serveur' };
    const [premiere] = portee.keys();
    return {
      type: 'sceller', journal: journal.nom, inscription: type, niveau, acteur,
      cible: cible ? this.valeur(cible, portee) : premiere !== undefined ? { genre: 'champ', fiche: premiere, champ: 'id' } : { genre: 'valeur', valeur: '' },
      details: details.map((d) => ({ nom: d.nom, valeur: this.valeur(d.valeur, portee) })), ...(groupe ? { groupe } : {}),
    };
  }

  /** Une notification : si une fiche séparée est là, seuls les comptes de son groupe la reçoivent. */
  notification(envoi: EnvoiNotification, portee: Portee): Extract<InstructionServeurRI, { type: 'notification' }> {
    const { destinataire: d, ligne } = envoi;
    const texte = (morceaux: EnvoiNotification['titre']) => this.valeur({ type: 'Chaine', parties: morceaux, ligne }, portee);
    if (d.genre === 'roles') for (const role of d.roles) if (!(this.serveur.roles ?? []).includes(role) && role !== 'admin') this.erreur(`le rôle « ${role} » n'est pas déclaré. Ajoutez-le au serveur : roles ${[...(this.serveur.roles ?? []), role].join(', ')}.`, ligne);
    const groupe = [...portee.entries()].reverse().find(([, donnee]) => donnee.par !== undefined && donnee.par !== 'compte');
    // Plusieurs services : hors du service des comptes, la notification lui est confiée (il connaît les appareils).
    const gardien = projet.length > 1 ? serviceDesComptes(projet)?.nom : undefined;
    const relais = gardien !== undefined && gardien !== this.serveur.nom && d.genre === 'compte' ? gardien : undefined;
    return {
      ...(relais ? { relais } : {}),
      type: 'notification',
      a: d.genre === 'roles' ? { genre: 'roles', roles: d.roles, ...(groupe ? { groupe: { champ: groupe[1].par!, fiche: groupe[0] } } : {}) } : { genre: 'compte', valeur: this.acces(d.donnee, d.champ, portee, ligne) },
      titre: texte(envoi.titre),
      texte: texte(envoi.texte),
      ...(envoi.boutons?.length ? { boutons: envoi.boutons } : {}),
      ...(envoi.lien ? { lien: this.lien(envoi.lien, portee) } : {}),
    };
  }

  /** « et lien vers "probleme" avec id … » : une page du programme, avec toutes les valeurs que son adresse attend. */
  private lien(lien: NonNullable<EnvoiNotification['lien']>, portee: Portee): { page: string; valeurs: { nom: string; valeur: ValeurServeurRI }[] } {
    if (pagesDuProgramme) {
      const page = pagesDuProgramme.find((p) => p.nom === lien.page);
      if (!page) this.erreur(`« lien vers "${lien.page}" » : cette page n'existe pas.${proposerNom(lien.page, pagesDuProgramme.map((p) => p.nom))}`, lien.ligne);
      else {
        const filtres = (page.filtres ?? []).map((f) => f.nom);
        for (const nom of page.parametres) if (!lien.valeurs.some((v) => v.nom === nom)) this.erreur(`la page « ${page.nom} » attend « ${nom} » : écrivez « lien vers "${page.nom}" avec ${nom} … ».`, lien.ligne);
        for (const v of lien.valeurs) if (!page.parametres.includes(v.nom) && !filtres.includes(v.nom)) this.erreur(`la page « ${page.nom} » n'attend pas « ${v.nom} ». Elle attend : ${[...page.parametres, ...filtres].join(', ') || 'rien'}.`, lien.ligne);
      }
    }
    return { page: lien.page, valeurs: lien.valeurs.map((v) => ({ nom: v.nom, valeur: this.valeur(v.valeur, portee) })) };
  }

  corps(liste: InstructionServeur[], portee: Portee, liaison?: { variable: string; donnee: Donnee } | { variable: string; identifiant: number; sorte?: SorteSimple }): InstructionServeurRI[] {
    const locauxAvant = this.locaux;
    const libresAvant = this.libres;
    const tuplesAvant = this.tuples;
    const sortesAvant = this.sortes;
    const ici = new Map(portee);
    this.locaux = new Set(locauxAvant);
    this.libres = new Map(libresAvant);
    this.tuples = new Map(tuplesAvant);
    this.sortes = new Map(sortesAvant);
    if (liaison) {
      this.tuples.delete(liaison.variable);
      this.sortes.delete(liaison.variable);
      if ('donnee' in liaison) {
        ici.set(liaison.variable, liaison.donnee);
        this.libres.delete(liaison.variable);
      } else {
        ici.delete(liaison.variable);
        this.libres.set(liaison.variable, liaison.identifiant);
        if (liaison.sorte) this.sortes.set(liaison.variable, liaison.sorte);
      }
    }
    const traduites = liste.map((i) => this.instruction(i, ici));
    this.locaux = locauxAvant;
    this.libres = libresAvant;
    this.tuples = tuplesAvant;
    this.sortes = sortesAvant;
    return traduites;
  }

  /** Le champ « fichier » d'une fiche ne s'écrit que par un envoi (la clé de rangement, la taille, le nom viennent du serveur). */
  private pasUnFichier(champ: Donnee['champs'][number], donnee: Donnee, ligne: number): void {
    if (champ.type.genre === 'fichier') this.erreur(`« ${champ.nom} » de « ${donnee.nom} » est un fichier : seul un envoi le remplit (envoyer fichier … vers une route), jamais le serveur lui-même.`, ligne);
  }

  private distante(nom: string, donnee: Donnee): string {
    const proprietaire = projet.find((x) => x.donnees.includes(donnee));
    return `« ${nom} » est une fiche du serveur « ${proprietaire?.nom ?? '?'} » : elle ne se change pas ici. Demandez-le à ce service (faire "…" sur ${nom} du serveur "${proprietaire?.nom ?? '…'}"), ou signalez un message.`;
  }

  /** « vers "translate" de la source "deepl" » : l'adresse complète de la route, et la clé de la source. */
  private routeDeSource(nom: string, route: string, ligne: number, ecrits?: MorceauAdresse[]): { adresse: string; cle?: { variable: string; place: { genre: 'autorisation' } | { genre: 'entete' | 'parametre'; nom: string } }; entetes: { nom: string; valeur: string }[]; base: string; creerSeulement: boolean; depuis: [string, string][] } | undefined {
    const source = sourcesDuProjet.find((s) => s.nom === nom);
    if (!source) {
      const noms = sourcesDuProjet.map((s) => s.nom);
      this.erreur(`la source « ${nom} » n'existe pas. ${noms.length ? `Sources : ${noms.join(', ')}.${proposerNom(nom, noms)}` : 'Déclarez-la : source "' + nom + '" : avec son adresse.'}`, ligne);
      return undefined;
    }
    if (!source.adresse || !/^https:\/\//i.test(source.adresse)) {
      this.erreur(`la source « ${nom} » a besoin d'une adresse HTTPS pour être appelée par le serveur : adresse "https://…".`, ligne);
      return undefined;
    }
    if (!verifierNomsDansLAdresse(route, false, ligne, this.erreur)) return undefined;
    const trouvee = routeDeLaSource(source, route, ecrits);
    if (!trouvee) {
      const routes = source.routes.map((r) => r.adresse);
      this.erreur(`la source « ${nom} » n'a pas de route « ${route} ». Routes : ${routes.join(', ') || 'aucune'}.${proposerNom(route, routes)}`, ligne);
      return undefined;
    }
    if (source.jeton?.genre === 'public') this.erreur(`la source « ${nom} » a un jeton public : le serveur ne l'envoie pas. Écrivez « jeton secret depuis l'environnement "NOM" ».`, ligne);
    const cle = source.jeton?.genre === 'secret' ? { variable: source.jeton.valeur, place: source.jeton.place } : undefined;
    if (cle) verifierNomEnvironnement(cle.variable, ligne, this.erreur);
    return { adresse: source.adresse.replace(/\/+$/, '') + '/' + cheminSource(route), ...(cle ? { cle } : {}), entetes: source.entetes.map((e) => ({ nom: e.nom, valeur: e.valeur })), base: source.adresse.replace(/\/+$/, '') + '/', creerSeulement: regleDeRoute(trouvee, 'creer') !== undefined && regleDeRoute(trouvee, 'lire') === undefined, depuis: source.donnees.flatMap((d) => d.champs.flatMap((c): [string, string][] => (c.depuis !== undefined ? [[c.depuis, c.nom]] : []))) };
  }

  /** Un autre service du projet, nommé. */
  private serviceDistant(nom: string, ligne: number): Serveur | undefined {
    const autre = projet.find((x) => x.nom === nom);
    if (!autre) {
      const noms = projet.filter((x) => x !== this.serveur).map((x) => x.nom);
      this.erreur(`le serveur « ${nom} » n'existe pas dans le projet. Serveurs : ${noms.join(', ') || 'aucun autre'}.${proposerNom(nom, noms)}`, ligne);
      return undefined;
    }
    if (autre === this.serveur) {
      this.erreur(`« du serveur "${nom}" » vise un autre service : ici, on lit et on change les fiches de « ${nom} » directement.`, ligne);
      return undefined;
    }
    return autre;
  }

  /** Une route d'un autre service, et sa donnée. */
  private routeDistante(serveur: string, adresse: string, ligne: number): { route: Serveur['routes'][number]; donnee: Donnee } | undefined {
    const autre = this.serviceDistant(serveur, ligne);
    if (!autre) return undefined;
    const route = autre.routes.find((r) => routeNormalisee(r.adresse) === routeNormalisee(adresse) && !r.interne);
    const donnee = autre.donnees.find((d) => d.nom === route?.regles[0]?.donnee);
    if (!route || !donnee) {
      const routes = autre.routes.filter((r) => !r.interne).map((r) => r.adresse);
      this.erreur(`le serveur « ${serveur} » n'a pas de route « ${adresse} ». Routes : ${routes.join(', ') || 'aucune'}.${proposerNom(adresse, routes)}`, ligne);
      return undefined;
    }
    return { route, donnee };
  }

  /** « serie dont … » : le nom seul d'une donnée du serveur (et non d'une valeur du même nom). */
  private donneeDuDont(liste: Expression, portee: Portee): Donnee | undefined {
    if (liste.type !== 'Reference' || this.libres.has(liste.nom) || this.locaux.has(liste.nom) || portee.has(liste.nom)) return undefined;
    return this.serveur.donnees.find((d) => d.nom === liste.nom && !d.comptes);
  }

  /** Le test d'un « dont » sur une donnée, lu sur chaque fiche sous un nom à elle. */
  private testSurFiche(donnee: Donnee, t: Test, portee: Portee): { fiche: string; test: TestServeurRI } {
    const fiche = `dont_${++this.prochainElement}`;
    const ici = new Map(portee).set(fiche, donnee);
    const avant = this.elementFiche;
    this.elementFiche = { nom: fiche, donnee };
    try {
      return { fiche, test: this.test(t, ici) };
    } finally {
      this.elementFiche = avant;
    }
  }

  /** Dans une tâche planifiée : « demander a agent » est permis. */
  dansTache = false;
  /** Les réponses de l'IA rangées « comme » une donnée : on les lit comme une fiche, on ne les change pas. */
  private readonly reponsesIa = new Set<string>();

  private reponseIa(nom: string, donnee: Donnee | undefined): string {
    const champ = donnee?.champs.find((c) => !c.regle)?.nom ?? 'nom';
    return `« ${nom} » est une réponse de l’IA, pas une fiche rangée : créez la fiche (creer ${donnee?.nom ?? 'demande'} avec ${champ} = ${nom}.${champ} …) ou changez une fiche lue.`;
  }

  /** « demander a ia "…" comme demande dans d » sur le serveur : la réponse en texte, ou en fiche vérifiée. */
  private demandeIa(i: Extract<InstructionServeur, { type: 'DemandeIa' }>, portee: Portee): InstructionServeurRI {
    const noms = [...(this.serveur.ia ? [''] : []), ...(this.serveur.iasNommees ?? []).map((n) => n.nom)];
    if (!noms.length) this.erreur(`« demander a ia » demande la ligne « ia » dans le serveur "${this.serveur.nom}".`, i.ligne);
    else if (i.ia === undefined && !noms.includes('')) this.erreur(`« demander a ia » sans nom demande la ligne « ia » dans le serveur "${this.serveur.nom}" ; ou nommez une de ses IA : demander a ia "${noms[0]}" "…" dans reponse.`, i.ligne);
    else if (i.ia !== undefined && !noms.includes(i.ia)) {
      const nommees = noms.filter((n) => n !== '');
      this.erreur(`l’IA « ${i.ia} » n’existe pas dans le serveur "${this.serveur.nom}". IA du serveur : ${noms.map((n) => (n ? `ia "${n}"` : 'ia')).join(', ')}.${proposerNom(i.ia, nommees)}`, i.ligne);
    }
    const question = this.valeur(i.question, portee);
    const image = i.image ? this.valeur(i.image, portee) : undefined;
    let donnee: Donnee | undefined;
    if (i.comme !== undefined) {
      const types = outilsTableaux?.programme.typesDeclares ?? [];
      const forme = formeIa(i.comme, this.serveur.donnees, types);
      if (!forme) {
        const donnees = this.serveur.donnees.filter((d) => !d.comptes && !d.reponseSeule).map((d) => d.nom);
        this.erreur(`« comme ${i.comme} » : « ${i.comme} » n’est ni une donnée du serveur "${this.serveur.nom}" ni un type du programme. Données : ${donnees.join(', ') || 'aucune'}.${proposerNom(i.comme, [...donnees, ...types.map((t) => t.nom)])}`, i.ligne);
      } else if ('erreur' in forme) this.erreur(forme.erreur, i.ligne);
      else if (forme.genre === 'donnee') donnee = this.serveur.donnees.find((d) => d.nom === i.comme);
    }
    const ri = { type: 'demandeIa' as const, ...(i.ia !== undefined ? { ia: i.ia } : {}), question, ...(i.comme !== undefined ? { comme: i.comme } : {}), ...(image ? { image } : {}), variable: i.variable };
    // Une fiche d'une donnée : ses champs se lisent comme ceux d'une fiche lue (d.produit), vérifiés à la compilation.
    if (donnee) {
      this.declarerLocal(i.variable, portee, i.ligne);
      this.locaux.delete(i.variable);
      portee.set(i.variable, donnee);
      this.reponsesIa.add(i.variable);
      return { ...ri, sortie: 'fiche' };
    }
    // Un type du programme : une valeur libre, dont on lit les champs ; une réponse en texte : une valeur locale.
    if (i.comme !== undefined) return { ...ri, sortie: 'libre', identifiant: this.lierValeur(i.variable, portee) };
    this.declarerLocal(i.variable, portee, i.ligne);
    this.sortes.set(i.variable, 'texte');
    return { ...ri, sortie: 'texte' };
  }

  /** Un nom de calcul : une seule fois par bloc, et jamais celui d'une fiche ou d'une valeur déjà là. */
  private declarerLocal(nom: string, portee: Portee, ligne: number): void {
    if (this.locaux.has(nom) || this.libres.has(nom) || portee.has(nom)) this.erreur(`« ${nom} » existe déjà ici : donnez un autre nom à ce calcul.`, ligne);
    this.libres.delete(nom);
    portee.delete(nom);
    this.locaux.add(nom);
    this.tuples.delete(nom);
    this.sortes.delete(nom);
    this.locauxDates.delete(nom);
  }

  /** La donnée nommée, sinon un message. */
  private donneeDe(nom: string, ligne: number): Donnee | undefined {
    const donnee = this.serveur.donnees.find((d) => d.nom === nom && !d.comptes);
    if (!donnee) this.erreur(`la donnée « ${nom} » n'existe pas. Données : ${this.serveur.donnees.filter((d) => !d.comptes).map((d) => d.nom).join(', ')}.`, ligne);
    return donnee;
  }

  /** « calcul x = somme de total » : le champ est un nombre, sauf pour compter. */
  champCalcul(donnee: Donnee, operation: string, champ: string | undefined, ligne: number): string | undefined {
    if (operation === 'nombre' || champ === undefined) return undefined;
    const trouve = champDe(donnee, champ);
    if (trouve?.type.genre !== 'nombre') this.erreur(`« ${champ} » doit être un champ nombre de « ${donnee.nom} » pour ce calcul.`, ligne);
    return trouve?.nom ?? champ;
  }

  /** Une ligne « tableau de … ou … avec colonnes … » d'un document. */
  tableau(l: Extract<DocumentServeur['lignes'][number], { genre: 'tableau' }>, parent: Donnee): LigneDocumentRI {
    const liee = this.donneeDe(l.donnee, l.ligne);
    if (!liee) return { genre: 'texte', valeur: vide };
    const portee: Portee = new Map([[parent.nom, parent]]);
    if (liee.par !== undefined && liee.par !== parent.par) this.erreur(`« tableau de ${liee.nom} » : cette donnée est séparée par ${liee.par}, et « ${parent.nom} » ${parent.par ? `par ${parent.par}` : "ne l'est pas"}. Les deux doivent l'être de la même façon.`, l.ligne);
    const colonnes = l.colonnes.map((c) => {
      const trouve = simplifier(c) === 'id' ? { nom: 'id' } : champDe(liee, c);
      if (!trouve) this.erreur(`la donnée « ${liee.nom} » n'a pas de champ « ${c} ». Champs : ${liee.champs.map((x) => x.nom).join(', ')}.`, l.ligne);
      return trouve?.nom ?? c;
    });
    return { genre: 'tableau', donnee: liee.nom, filtres: this.filtres(l.filtres, liee, portee, l.ligne), colonnes, ...(liee.par !== undefined ? { groupeDe: parent.nom } : {}) };
  }

  /** Chaque instruction garde sa ligne Humalis (cartes de sources du serveur). */
  private instruction(i: InstructionServeur, portee: Portee): InstructionServeurRI {
    const resultat = this.instructionSansLigne(i, portee);
    return i.ligne > 0 ? { ...resultat, ligne: i.ligne } : resultat;
  }

  private instructionSansLigne(i: InstructionServeur, portee: Portee): InstructionServeurRI {
    switch (i.type) {
      case 'AjoutXmlServeur':
        return { type: 'xml', valeur: generaliste('ajouterXml', this.valeur(i.enfant, portee), this.valeur(i.parent, portee), { genre: 'valeur', valeur: i.ligne }) };
      case 'EnregistrerImage': {
        const sImg = this.sorte(i.image, portee);
        const sChemin = this.sorte(i.chemin, portee);
        const versType = (s: SorteSimple | undefined): import('./types.js').TypeValeur =>
          !s ? { genre: 'inconnu' } : s === 'listeXml' || s === 'listeDecimale' ? { genre: 'liste', de: { genre: 'inconnu' } } : { genre: s };
        analyserEnregistrerImage(i, versType(sImg), versType(sChemin), this.erreur.bind(this));
        return { type: 'enregistrerImage', image: this.valeur(i.image, portee), chemin: this.valeur(i.chemin, portee) };
      }
      case 'EtalonnerCamera': {
        const versType = (s: SorteSimple | undefined): import('./types.js').TypeValeur =>
          !s ? { genre: 'inconnu' } : s === 'listeXml' || s === 'listeDecimale' ? { genre: 'liste', de: { genre: 'inconnu' } } : { genre: s };
        analyserEtalonnerCamera(
          i,
          versType(this.sorte(i.images, portee)),
          versType(this.sorte(i.colonnes, portee)),
          versType(this.sorte(i.lignes, portee)),
          versType(this.sorte(i.tailleCase, portee)),
          this.erreur.bind(this),
        );
        this.declarerLocal(i.variable, portee, i.ligne);
        return {
          type: 'etalonnerCamera',
          images: this.valeur(i.images, portee),
          colonnes: this.valeur(i.colonnes, portee),
          lignes: this.valeur(i.lignes, portee),
          tailleCase: this.valeur(i.tailleCase, portee),
          variable: i.variable,
        };
      }
      case 'OperationArchive': {
        if (!('variable' in i)) {
          this.erreur('le serveur peut lire une archive. Pour la créer ou l’extraire, utilisez un bloc « programme : ».', i.ligne);
          return { type: 'valeurLocale', nom: 'archive', valeur: vide };
        }
        const archive = this.valeur(i.archive, portee);
        const membre = 'membre' in i ? this.valeur(i.membre, portee) : undefined;
        this.declarerLocal(i.variable, portee, i.ligne);
        if (i.operation !== 'lister') this.sortes.set(i.variable, i.operation === 'lireOctets' ? 'octets' : 'texte');
        return { type: 'archive', variable: i.variable, archive, ...(membre ? { membre } : {}), ...(i.operation === 'lireOctets' ? { binaire: true } : {}) };
      }
      case 'ViderCache': {
        // Une route de ce serveur : sa donnée. Sinon, une source : la vérification des sources se fait avec le programme entier.
        const route = this.serveur.routes.find((r) => r.adresse.replace(/^\/+/, '') === i.cible.replace(/^\/+/, ''));
        if (route && !route.cache) this.erreur(`la route « ${i.cible} » n'est pas en cache : écrivez « en cache pendant 5 minutes » dans la route, ou retirez « vider le cache ».`, i.ligne);
        const donnee = route?.regles[0]?.donnee;
        return { type: 'viderCache', cible: i.cible, espace: route ? (donnee ?? i.cible) : 'source:' + i.cible };
      }
      case 'RequeteServeur': {
        if (i.dans !== undefined) {
          if (i.adresseEnvironnement !== undefined) verifierNomEnvironnement(i.adresseEnvironnement, i.ligne, this.erreur);
          const vus = new Set<string>();
          const champs = i.champs.map(({ nom, valeur }) => {
            if (vus.has(nom)) this.erreur(`le champ « ${nom} » est envoyé deux fois dans la requête.`, i.ligne);
            vus.add(nom);
            return { nom, valeur: this.valeur(valeur, portee) };
          });
          const viaSource = i.source !== undefined ? this.routeDeSource(i.source, i.adresse, i.ligne, i.morceaux?.map((m) => ('texte' in m ? m : { ...m, ecrit: '' }))) : undefined;
          const morceaux = i.morceaux?.map((m) => ('texte' in m ? m : { valeur: this.valeur(m.valeur, portee) }));
          // Vers une source : ses valeurs viennent après l'adresse de la source, écrite en dur.
          if (viaSource && morceaux) {
            const premier = morceaux[0]!;
            const reste = 'texte' in premier ? [{ texte: premier.texte.replace(/^\/+/, '') }, ...morceaux.slice(1)] : morceaux;
            morceaux.splice(0, morceaux.length, { texte: viaSource.base }, ...reste);
          }
          return {
            type: 'requeteExterne',
            adresse: viaSource?.adresse ?? i.adresse,
            ...(i.adresseEnvironnement !== undefined ? { adresseEnvironnement: i.adresseEnvironnement } : {}),
            ...(morceaux ? { morceaux } : {}),
            ...(viaSource ? { source: i.source, ...(viaSource.cle ? { cle: viaSource.cle } : {}), ...(viaSource.entetes.length ? { entetes: viaSource.entetes } : {}) } : {}),
            // Une route qui ne sait que créer reçoit un envoi, même sans champ.
            ...(viaSource?.creerSeulement && champs.length === 0 ? { envoiVide: true } : {}),
            ...(viaSource?.depuis.length ? { depuis: viaSource.depuis } : {}),
            champs, variable: i.dans, identifiant: this.lierValeur(i.dans, portee),
          };
        }
        // La capture elle-même est lue à part (capture-erreurs.ts).
        this.erreur('« envoyer requete » s’écrit seulement dans « quand une erreur arrive » du serveur.', i.ligne);
        return { type: 'valeurLocale', nom: 'requete', valeur: vide };
      }
      case 'SiServeur':
        return { type: 'si', test: this.test(i.test, portee), alors: this.corps(i.alors, portee), sinon: this.corps(i.sinon, portee) };
      case 'PourChaqueServeur': {
        if (i.uneParUne && !this.permetUneParUne) this.erreur('« une par une » s’écrit sur la boucle seule d’une tâche, qui parcourt une donnée : chaque fiche y est écrite dès que son tour est fini.', i.ligne);
        const nom = i.parcours.type === 'Reference' ? i.parcours.nom : undefined;
        const donnee = this.serveur.donnees.find((d) => d.nom === nom && !d.comptes);
        if (!donnee) {
          if (nom !== undefined && !this.libres.has(nom) && !this.locaux.has(nom) && simplifier(nom) !== 'aujourdhui') {
            this.erreur(`la donnée « ${nom} » n'existe pas. Données : ${this.serveur.donnees.filter((d) => !d.comptes).map((d) => d.nom).join(', ')}.`, i.ligne);
            return { type: 'pourChaque', variable: i.variable, liste: vide, identifiant: ++this.prochainIdentifiant, corps: [] };
          }
          if (i.filtres.length) this.erreur('les filtres après « ou » dans « pour chaque » sont réservés aux données du serveur.', i.ligne);
          const liste = this.valeur(i.parcours, portee);
          const identifiant = ++this.prochainIdentifiant;
          const sorte = this.sorte(i.parcours, portee) === 'listeXml' ? 'elementXml' as const : undefined;
          return { type: 'pourChaque', variable: i.variable, liste, identifiant, corps: this.corps(i.corps, portee, { variable: i.variable, identifiant, sorte }) };
        }
        const filtres = this.filtres(i.filtres, donnee, portee, i.ligne);
        const uneParUne = i.uneParUne && this.permetUneParUne;
        this.permetUneParUne = false;
        return { type: 'pourChaque', variable: i.variable, donnee: donnee.nom, filtres, corps: this.corps(i.corps, portee, { variable: i.variable, donnee }), ...(uneParUne ? { uneParUne: true as const } : {}) };
      }
      case 'ValeurServeur': {
        // « calcul proches = les 5 plus proches de "…" parmi article » : les fiches au sens le plus proche.
        if (i.valeur.type === 'PlusProches') {
          const p = i.valeur;
          const refus = refusNombreProches(p.nombre) ?? refusDonneeProches(p.nombre, p.donnee, this.serveur.donnees);
          if (refus) this.erreur(refus, i.ligne);
          const texte = this.valeur(p.texte, portee);
          this.declarerLocal(i.nom, portee, i.ligne);
          return { type: 'proches', nom: i.nom, donnee: p.donnee, nombre: p.nombre, texte, identifiant: ++this.prochainIdentifiant };
        }
        // « calcul manga = premier de serie dont … » : une fiche de la donnée, qu'on peut changer ensuite.
        if (i.valeur.type === 'Premier' && i.valeur.liste.type === 'Filtre') {
          const donnee = this.donneeDuDont(i.valeur.liste.liste, portee);
          if (donnee) {
            const { fiche: element, test } = this.testSurFiche(donnee, i.valeur.liste.test, portee);
            this.declarerLocal(i.nom, portee, i.ligne);
            this.locaux.delete(i.nom);
            portee.set(i.nom, donnee);
            return { type: 'premiere', fiche: i.nom, donnee: donnee.nom, filtres: [], test, element };
          }
        }
        const tableauNomme = this.nommerTableau(i.nom, i.valeur, portee, i.ligne);
        if (tableauNomme) return tableauNomme;
        if (i.estSymbole) {
          this.declarerLocal(i.nom, portee, i.ligne);
          this.formulesLocales.add(i.nom);
          return {
            type: 'valeurLocale',
            nom: i.nom,
            valeur: {
              genre: 'symbolique',
              valeur: { type: 'symbolique', noeud: { genre: 'symbole', nom: i.nom, ligne: i.ligne }, ligne: i.ligne },
              libres: [],
            },
          };
        }
        const valeur = this.valeur(i.valeur, portee);
        const forme = this.formeTuple(i.valeur, portee);
        const sorte = this.sorte(i.valeur, portee);
        const date = this.estDate(i.valeur, portee);
        this.declarerLocal(i.nom, portee, i.ligne);
        if (date) this.locauxDates.add(i.nom);
        this.expressionsLocales.set(i.nom, i.valeur);
        if (valeur.genre === 'symbolique' && valeur.valeur.type === 'symbolique') {
          const g = valeur.valeur.noeud.genre;
          if (g === 'gradient' || g === 'resoudreEquation') {
            this.listesFormulesLocales.add(i.nom);
          } else if (g !== 'enLatex' && g !== 'enFonction' && g !== 'evaluer' && g !== 'valeurNumerique' && g !== 'equivalente' && g !== 'resoudreEquations') {
            this.formulesLocales.add(i.nom);
          }
        }
        if (sorte) this.sortes.set(i.nom, sorte);
        if (i.tailleTuple !== undefined && forme?.length !== i.tailleTuple) {
          this.erreur(`la décomposition attend un tuple : ${forme ? `le tuple a ${forme.length} éléments` : 'la taille de la valeur donnée est inconnue'}, et ${i.tailleTuple} variables sont écrites.`, i.ligne);
        } else if (forme) this.tuples.set(i.nom, forme);
        return { type: 'valeurLocale', nom: i.nom, valeur };
      }
      case 'CalculServeur': {
        // Le nom n'est pas une donnée du serveur : la ligne se lit comme une valeur (« premier de reponse.liste »).
        const estDonnee = this.serveur.donnees.some((d) => d.nom === i.donnee && !d.comptes);
        if (!estDonnee && i.valeur && (this.libres.has(i.donnee) || this.locaux.has(i.donnee) || portee.has(i.donnee))) {
          const valeur = this.valeur(i.valeur, portee);
          const sorte = this.sorte(i.valeur, portee);
          const date = this.estDate(i.valeur, portee);
          this.declarerLocal(i.nom, portee, i.ligne);
          if (date) this.locauxDates.add(i.nom);
          if (sorte) this.sortes.set(i.nom, sorte);
          return { type: 'valeurLocale', nom: i.nom, valeur };
        }
        if (i.operation === 'premier') {
          const donnee = this.donneeDe(i.donnee, i.ligne);
          const filtres = donnee ? this.filtres(i.filtres, donnee, portee, i.ligne) : [];
          if (i.champ !== undefined) this.erreur(`« premier de ${i.donnee}.${i.champ} » : on prend une fiche entière, puis on lit son champ (calcul ${i.nom} = premier de ${i.donnee} ou …, puis ${i.nom}.${i.champ}).`, i.ligne);
          this.declarerLocal(i.nom, portee, i.ligne);
          this.locaux.delete(i.nom);
          if (donnee) portee.set(i.nom, donnee);
          else this.sansDonnee.add(i.nom);
          return { type: 'premiere', fiche: i.nom, donnee: donnee?.nom ?? i.donnee, filtres };
        }
        const donnee = this.donneeDe(i.donnee, i.ligne);
        const filtres = donnee ? this.filtres(i.filtres, donnee, portee, i.ligne) : [];
        if (i.operation !== 'nombre' && i.champ === undefined) this.erreur(`quel champ ? On écrit : calcul ${i.nom} = ${i.operation} de ${i.donnee}.total`, i.ligne);
        const champ = donnee ? this.champCalcul(donnee, i.operation, i.champ, i.ligne) : undefined;
        this.libres.delete(i.nom);
        this.locaux.add(i.nom);
        return { type: 'calcul', nom: i.nom, operation: i.operation, donnee: i.donnee, ...(champ !== undefined ? { champ } : {}), filtres };
      }
      case 'DemandeIa':
        return this.demandeIa(i, portee);
      case 'DemandeAgent': {
        if (!this.dansTache) {
          this.erreur('« demander a agent » s’écrit dans une tâche planifiée du serveur (tous les jours a 7 h :), pas dans une action ni un événement.', i.ligne);
        }
        const agents = this.serveur.agents ?? [];
        const cible = agents.find((a) => a.nom === i.agent);
        if (!cible) {
          this.erreur(`l’agent « ${i.agent} » n’existe pas dans le serveur "${this.serveur.nom}". Agents : ${agents.map((a) => a.nom).join(', ') || 'aucun'}.${proposerNom(i.agent, agents.map((a) => a.nom))}`, i.ligne);
        } else if (this.dansTache) {
          // Sans personne derrière un agent à heure fixe, un « avec accord » doit nommer le rôle qui décide.
          const vus = new Set<string>();
          const verifierAccords = (agent: typeof cible) => {
            if (vus.has(agent.nom)) return;
            vus.add(agent.nom);
            for (const o of agent.outils) {
              if (o.genre === 'faire' && o.accord === 'personne') {
                this.erreur(`l’agent « ${agent.nom} » est appelé par une tâche planifiée sans personne derrière lui : précisez quel rôle donne son accord pour « ${o.action} », par exemple « avec accord de gerant ».`, o.ligne);
              }
              if (o.genre === 'mcp' && o.accord === 'personne') {
                this.erreur(`l’agent « ${agent.nom} » est appelé par une tâche planifiée sans personne derrière lui : précisez quel rôle donne son accord pour les outils de « ${o.source} », par exemple « avec accord de gerant ».`, o.ligne);
              }
              if (o.genre === 'confier') {
                const suivant = agents.find((a) => a.nom === o.agent);
                if (suivant) verifierAccords(suivant);
              }
            }
          };
          verifierAccords(cible);
        }
        const question = this.valeur(i.question, portee);
        this.declarerLocal(i.variable, portee, i.ligne);
        this.sortes.set(i.variable, 'texte');
        return { type: 'demandeAgent', agent: i.agent, question, variable: i.variable };
      }
      case 'ClassementIa': {
        const refus = refusEtiquettes(i.etiquettes);
        if (refus) this.erreur(refus, i.ligne);
        if (!this.serveur.ia) this.erreur(`« classer » demande la ligne « ia » dans le serveur "${this.serveur.nom}".`, i.ligne);
        const valeur = this.valeur(i.valeur, portee);
        this.declarerLocal(i.variable, portee, i.ligne);
        this.sortes.set(i.variable, 'texte');
        return { type: 'classerIa', valeur, etiquettes: i.etiquettes, variable: i.variable };
      }
      // « transcrire memo.audio dans dit » : le fichier d'une fiche, envoyé au service réglé dans le .env.
      case 'Transcription': {
        const type = this.typeChampServeur(i.audio, portee);
        const ecrit = cheminTexte(i.audio);
        if (type?.genre !== 'fichier') {
          this.erreur(`${ecrit ? `« ${ecrit} »` : 'cette valeur'} n’est pas le fichier d’une fiche : sur le serveur, « transcrire » prend un champ « fichier » (par exemple : transcrire memo.audio dans dit).`, i.ligne);
        } else if (!accepteUnSon(type)) {
          this.erreur(`le champ « ${ecrit} » n’accepte aucun son : pour le transcrire, écrivez « accepte audio » (ou des extensions comme ".wav", ".mp3", ".m4a").`, i.ligne);
        }
        const audio = this.valeur(i.audio, portee);
        this.declarerLocal(i.variable, portee, i.ligne);
        this.sortes.set(i.variable, 'texte');
        return { type: 'transcription', audio, variable: i.variable };
      }
      case 'ChangerChamp': {
        const donnee = portee.get(i.cible);
        const champ = donnee ? champDe(donnee, i.champ) : undefined;
        if (this.reponsesIa.has(i.cible)) this.erreur(this.reponseIa(i.cible, donnee), i.ligne);
        else if (donnee && !this.serveur.donnees.includes(donnee)) this.erreur(this.distante(i.cible, donnee), i.ligne);
        else if (!donnee) this.erreur(`« ${i.cible} » n'existe pas ici. Valeurs connues : ${[...portee.keys()].join(', ')}.`, i.ligne);
        else if (!champ) this.erreur(`la donnée « ${donnee.nom} » n'a pas de champ « ${i.champ} ». Champs : ${donnee.champs.map((c) => c.nom).join(', ')}.`, i.ligne);
        else if (champ.regle?.genre === 'groupe') this.erreur(`« ${champ.nom} » désigne le groupe de la fiche : on ne le change pas.`, i.ligne);
        else this.pasUnFichier(champ, donnee, i.ligne);
        return { type: 'changer', fiche: i.cible, donnee: donnee?.nom ?? '', champ: champ?.nom ?? i.champ, valeur: this.valeurDeChamp(champ?.type, i.valeur, portee) };
      }
      case 'SupprimerFiche': {
        const donnee = portee.get(i.cible);
        if (this.reponsesIa.has(i.cible)) this.erreur(this.reponseIa(i.cible, donnee), i.ligne);
        else if (donnee && !this.serveur.donnees.includes(donnee)) this.erreur(this.distante(i.cible, donnee), i.ligne);
        else if (!donnee) this.erreur(`« ${i.cible} » n'existe pas ici. Valeurs connues : ${[...portee.keys()].join(', ')}.`, i.ligne);
        return { type: 'supprimer', fiche: i.cible, donnee: donnee?.nom ?? '' };
      }
      case 'AppelService': {
        const lue = this.routeDistante(i.serveur, i.route, i.ligne);
        const id = this.valeur(i.id, portee);
        if (!lue) {
          this.sansDonnee.add(i.variable);
          return { type: 'appelService', serveur: i.serveur, route: i.route, id, variable: i.variable };
        }
        if (!this.avecUtilisateur && !(lue.route.droitsServices ?? []).some((d) => d.serveur === this.serveur.nom && d.actions.includes('lire'))) {
          this.erreur(`ici, personne n'est connecté : le serveur « ${this.serveur.nom} » lit « ${lue.route.adresse} » en son propre nom. Donnez-lui ce droit dans la route du serveur « ${i.serveur} » : le serveur "${this.serveur.nom}" peut lire ${lue.donnee.nom}`, i.ligne);
        }
        this.libres.delete(i.variable);
        portee.set(i.variable, lue.donnee);
        return { type: 'appelService', serveur: i.serveur, route: routeNormalisee(lue.route.adresse), id, variable: i.variable };
      }
      case 'FaireService': {
        const donnee = portee.get(i.cible);
        const valeurs = i.valeurs.map((v) => ({ nom: v.nom, valeur: this.valeur(v.valeur, portee) }));
        const autre = this.serviceDistant(i.serveur, i.ligne);
        if (!donnee) {
          if (!this.sansDonnee.has(i.cible)) this.erreur(`« ${i.cible} » n'existe pas ici. Valeurs connues : ${[...portee.keys()].join(', ') || 'aucune'}.`, i.ligne);
          return { type: 'faireService', serveur: i.serveur, route: '', action: i.action, fiche: i.cible, valeurs };
        }
        if (!autre) return { type: 'faireService', serveur: i.serveur, route: '', action: i.action, fiche: i.cible, valeurs };
        if (!autre.donnees.includes(donnee)) {
          this.erreur(`« ${i.cible} » est une fiche « ${donnee.nom} », qui n'est pas au serveur « ${i.serveur} ». Lisez-la d'abord : envoyer requete vers "…" du serveur "${i.serveur}" avec id … dans ${i.cible}`, i.ligne);
          return { type: 'faireService', serveur: i.serveur, route: '', action: i.action, fiche: i.cible, valeurs };
        }
        const route = autre.routes.find((r) => (r.actions ?? []).some((a) => a.nom === i.action && a.donnee === donnee.nom));
        const action = route?.actions?.find((a) => a.nom === i.action);
        if (!route || !action) {
          const connues = autre.routes.flatMap((r) => (r.actions ?? []).filter((a) => a.donnee === donnee.nom).map((a) => a.nom));
          this.erreur(`le serveur « ${i.serveur} » n'a pas d'action « ${i.action} » sur « ${donnee.nom} ». Actions : ${connues.join(', ') || 'aucune'}.${proposerNom(i.action, connues)}`, i.ligne);
          return { type: 'faireService', serveur: i.serveur, route: '', action: i.action, fiche: i.cible, valeurs };
        }
        const attendus = (action.parametres ?? []).map((p) => p.nom);
        for (const v of i.valeurs) if (!attendus.includes(v.nom)) this.erreur(`l'action « ${i.action} » n'attend pas « ${v.nom} ». Valeurs attendues : ${attendus.join(', ') || 'aucune'}.`, i.ligne);
        for (const nom of attendus) if (!i.valeurs.some((v) => v.nom === nom)) this.erreur(`l'action « ${i.action} » attend « ${nom} » : ajoutez « ${nom} = … » après « avec ».`, i.ligne);
        if (!this.avecUtilisateur && !(route.droitsServices ?? []).some((d) => d.serveur === this.serveur.nom && d.faire === i.action)) {
          this.erreur(`ici, personne n'est connecté : le serveur « ${this.serveur.nom} » fait « ${i.action} » en son propre nom. Donnez-lui ce droit dans la route du serveur « ${i.serveur} » : le serveur "${this.serveur.nom}" peut faire "${i.action}" sur ${donnee.nom}`, i.ligne);
        }
        return { type: 'faireService', serveur: i.serveur, route: routeNormalisee(route.adresse), action: simplifier(i.action).replace(/_/g, '-'), fiche: i.cible, valeurs };
      }
      case 'Signaler': {
        const donnee = portee.get(i.fiche);
        if (!donnee) this.erreur(`« ${i.fiche} » n'existe pas ici : on signale une fiche. Valeurs connues : ${[...portee.keys()].join(', ') || 'aucune'}.`, i.ligne);
        const vers = ecoutantsDe(this.serveur.nom, i.message);
        if (projet.length < 2) this.erreur(`« signaler » parle aux autres services du projet, et il n'y a qu'un serveur.`, i.ligne);
        return { type: 'signaler', message: i.message, fiche: i.fiche, vers };
      }
      case 'FileAttente': {
        if (this.dansAvantRequete) this.erreur('« en file d\'attente » ne s\'écrit pas dans « avant chaque requete ».', i.ligne);
        if (this.dansFileAttente) this.erreur('« en file d\'attente » ne peut pas être imbriqué dans un autre « en file d\'attente ».', i.ligne);
        if (!Number.isInteger(i.essais) || i.essais < 1) {
          this.erreur(`le nombre d'essais de « en file d'attente » doit être un entier d'au moins 1 (ici : ${i.essais}).`, i.ligne);
        }
        const precedent = this.dansFileAttente;
        this.dansFileAttente = true;
        const corps = this.corps(i.corps, portee);
        this.dansFileAttente = precedent;
        return {
          type: 'fileAttente',
          nom: `file_${i.ligne}`,
          essais: Math.max(1, Math.trunc(i.essais)),
          fiches: [...portee.keys()],
          locaux: [...this.locaux],
          corps,
        };
      }
      case 'Refuser':
        if (i.statut !== undefined) {
          if ((!this.dansAvantRequete && !this.dansRequeteLibre && !this.dansCreation) || this.dansFileAttente) this.erreur(`« refuser avec ${i.statut} … » ne s'écrit que dans « avant chaque requete : », « quand on recoit … : » et « quand … est cree : ».`, i.ligne);
          else if (!Number.isInteger(i.statut) || i.statut < 400 || i.statut > 599) {
            this.erreur(`le statut de « refuser avec » doit être un entier entre 400 et 599 (ici : ${i.statut}).`, i.ligne);
          }
        }
        return { type: 'refuser', message: this.valeur(i.message, portee), ...(i.statut !== undefined ? { statut: i.statut } : {}) };
      case 'RepondreServeur':
        if (!this.dansRequeteLibre) {
          this.erreur('« repondre » ne s’écrit que dans « quand on recoit … : ».', i.ligne);
        } else if (!Number.isInteger(i.statut) || i.statut < 200 || i.statut > 599) {
          this.erreur(`le statut de « repondre » doit être un entier entre 200 et 599 (ici : ${i.statut}).`, i.ligne);
        }
        return { type: 'repondre', statut: i.statut, ...(i.valeur ? { valeur: this.valeur(i.valeur, portee) } : {}) };
      case 'NoterServeur':
        return {
          type: 'noter',
          valeurs: i.valeurs.map(({ expression, libelle }, n) => ({
            libelle,
            valeur: this.valeur(expression, portee),
            ...((expression.type === 'Chaine' && libelle.startsWith('"')) || (i.niveau && n === 0) ? { titre: true } : {}),
          })),
          ...(i.niveau ? { niveau: i.niveau } : {}),
        };
      case 'CreerFiche': {
        const { creation } = i;
        const scelle = this.serveur.journauxScelles?.find((j) => j.nom === creation.donnee);
        if (scelle) return this.sceller(scelle, creation, portee, i.ligne);
        const liee = this.serveur.donnees.find((d) => d.nom === creation.donnee && !d.comptes);
        if (!liee) {
          this.erreur(`« creer ${creation.donnee} » : cette donnée n'existe pas. Données : ${this.serveur.donnees.filter((d) => !d.comptes).map((d) => d.nom).join(', ')}.`, i.ligne);
          return { type: 'creer', donnee: creation.donnee, valeurs: [] };
        }
        const avecExpressions = 'expressions' in creation;
        const lues = avecExpressions
          ? creation.expressions.map(({ nom, valeur }) => ({ champ: nom, valeur: this.valeurDeChamp(champDe(liee, nom)?.type, valeur, portee) }))
          : creation.valeurs.map(({ champ, valeur }): { champ: string; valeur: ValeurServeurRI } => ({
            champ, valeur: valeur.genre === 'champ' ? this.acces(valeur.donnee, valeur.champ, portee, i.ligne) : valeur,
          }));
        const vus = new Set<string>();
        const valeurs = lues.map(({ champ, valeur }) => {
          const cible = champDe(liee, champ);
          if (!cible) this.erreur(`« creer ${liee.nom} » : la donnée n'a pas de champ « ${champ} ». Champs : ${liee.champs.map((c) => c.nom).join(', ')}.`, i.ligne);
          else this.pasUnFichier(cible, liee, i.ligne);
          if (avecExpressions && cible && vus.has(cible.nom)) this.erreur(`« creer ${liee.nom} » : le champ « ${champ} » est renseigné deux fois.`, i.ligne);
          if (cible) vus.add(cible.nom);
          return { champ: cible?.nom ?? champ, valeur };
        });
        // Un fichier n'arrive que par un envoi : une fiche créée ici n'en a pas.
        const manquants = liee.champs.filter((c) => !valeurs.some((v) => simplifier(v.champ) === simplifier(c.nom)) && !c.regle && c.type.genre !== 'fichier');
        if (manquants.length > 0) this.erreur(`« creer ${liee.nom} » : il manque ${manquants.map((c) => `« ${c.nom} »`).join(', ')}.`, i.ligne);
        const separee = liee.par === undefined ? undefined : [...portee.entries()].reverse().find(([, d]) => d.par === liee.par)?.[0];
        // « roles … dans chaque boutique » : la boutique elle-même est le groupe des fiches rangées par boutique.
        const leGroupe = separee !== undefined || liee.par === undefined || this.serveur.rolesDans?.groupe !== liee.par ? undefined : [...portee.entries()].reverse().find(([, d]) => d.nom === liee.par)?.[0];
        const groupe = separee ?? leGroupe;
        if (liee.par !== undefined && groupe === undefined) this.erreur(`« creer ${liee.nom} » : cette donnée est séparée par ${liee.par}, et aucune fiche ici n'indique lequel.`, i.ligne);
        return { type: 'creer', donnee: liee.nom, valeurs, ...(avecExpressions ? { verifier: true } : {}), ...(groupe !== undefined ? { groupeDe: groupe } : {}), ...(leGroupe !== undefined ? { groupeCle: 'id' as const } : {}) };
      }
      case 'EmailServeur': {
        if (!this.serveur.emails) this.erreur(`« envoyer email » demande la ligne « emails » dans le serveur "${this.serveur.nom}".`, i.ligne);
        const { destinataire: d } = i.envoi;
        const texte = (morceaux: typeof i.envoi.sujet) => this.valeur({ type: 'Chaine', parties: morceaux, ligne: i.ligne }, portee);
        return {
          type: 'email',
          a: d.genre === 'admins' ? { genre: 'admins' } : d.genre === 'adresse' ? { genre: 'valeur', valeur: { genre: 'valeur', valeur: d.adresse } } : { genre: 'valeur', valeur: this.acces(d.donnee, d.champ, portee, i.ligne) },
          sujet: texte(i.envoi.sujet),
          texte: texte(i.envoi.texte),
        };
      }
      case 'NotificationServeur': {
        return this.notification(i.envoi, portee);
      }
      case 'MiseAJourActivite': {
        const { a } = this.notification({ destinataire: i.pour, titre: [], texte: [], ligne: i.ligne }, portee);
        return { type: 'activite', nom: i.nom, a };
      }
      // « envoyer evenement "…" avec … au salon » : seulement dans un bloc d'un salon (salons.ts).
      case 'EnvoiEvenementSalon':
        if (!this.dansSalon) this.erreur(`« envoyer evenement … au salon » s'écrit dans un bloc d'un salon du serveur (quand un joueur rejoint, quand un joueur quitte, quand un evenement … arrive dans, a chaque pas de).`, i.ligne);
        verifierNomEvenement(i.evenement, i.ligne, this.erreur);
        return { type: 'evenementSalon', nom: i.evenement, ...(i.valeur ? { valeur: this.valeur(i.valeur, portee) } : {}) };
      // « envoyer "bienvenue" au client », « envoyer message.texte a tous » : seulement dans un bloc « websocket ».
      case 'EnvoiWebsocket':
        if (!this.dansWebsocket) this.erreur(`« envoyer … ${i.a === 'client' ? 'au client' : 'a tous'} » s'écrit dans un bloc « websocket "…" pour … : » du serveur (quand un client arrive, quand un message arrive, quand un client part).`, i.ligne);
        return { type: 'websocket', a: i.a, valeur: this.valeur(i.valeur, portee) };
    }
  }
}

/**
 * « websocket "partie" pour joueur : » : chaque événement voit « client » (client.id, client.compte) et, quand un
 * message arrive, « message » (message.texte). Ce qu'il écrit dans les données passe par une transaction, comme une tâche.
 */
export function traduireWebsocket(websocket: NonNullable<Serveur['websockets']>[number], serveur: Serveur, erreur: Erreur): Record<'arrivee' | 'message' | 'depart', InstructionServeurRI[]> {
  const roles = new Set(['tous', 'connecte', 'admin', 'membre', ...(serveur.roles ?? [])]);
  for (const qui of websocket.pour) {
    if (!roles.has(qui)) erreur(`« pour ${qui} » : on écrit tous, connecte, ou un rôle du serveur (${[...roles].filter((r) => r !== 'tous' && r !== 'connecte').join(', ')}).${proposerNom(qui, [...roles])}`, websocket.ligne);
  }
  if ((websocket.pour.includes('tous') || websocket.pour.includes('connecte')) && websocket.pour.length > 1) erreur(`« pour ${websocket.pour.join(' et ')} » : « tous » et « connecte » s'écrivent seuls.`, websocket.ligne);
  if (websocket.evenements.length === 0) erreur(`le websocket « ${websocket.nom} » n'a aucun événement : écrivez « quand un message arrive : » et ce qu'il fait.`, websocket.ligne);
  const corps = { arrivee: [] as InstructionServeurRI[], message: [] as InstructionServeurRI[], depart: [] as InstructionServeurRI[] };
  for (const e of websocket.evenements) {
    const traduction = new Traduction(serveur, erreur, false, new Set(e.quand === 'message' ? ['client', 'message'] : ['client']));
    traduction.dansWebsocket = true;
    corps[e.quand] = traduction.corps(e.corps, new Map());
  }
  return corps;
}

/**
 * Un bloc d'un salon : « joueur » (id, nom, compte) dans chacun sauf le pas ; « evenement » quand un événement arrive ;
 * « ecart » dans le pas ; « joueurs du salon » partout. Ce qu'il écrit passe par une transaction, comme un websocket.
 */
export function traduireBlocSalon(bloc: BlocSalon, serveur: Serveur, erreur: Erreur): InstructionServeurRI[] {
  const locaux = new Set([LOCALE_JOUEURS_SALON, ...(bloc.quand === 'pas' ? ['ecart'] : ['joueur']), ...(bloc.quand === 'evenement' ? ['evenement'] : [])]);
  const traduction = new Traduction(serveur, erreur, false, locaux);
  traduction.dansSalon = true;
  return traduction.corps(bloc.corps, new Map());
}

export function traduireAction(action: ActionServeur, serveur: Serveur, erreur: Erreur): InstructionServeurRI[] {
  const donnee = serveur.donnees.find((d) => d.nom === action.donnee && !d.comptes);
  if (!donnee) {
    erreur(`la donnée « ${action.donnee} » n'existe pas dans le serveur « ${serveur.nom} ». Données : ${serveur.donnees.filter((d) => !d.comptes).map((d) => d.nom).join(', ') || 'aucune'}.${proposerNom(action.donnee, serveur.donnees.map((d) => d.nom))}`, action.ligne);
    return [];
  }
  const parametres = new Map((action.parametres ?? []).map((p) => [p.nom, p.type]));
  return new Traduction(serveur, erreur, true, new Set(parametres.keys()), parametres).corps(action.corps, new Map([[donnee.nom, donnee]]));
}

/**
 * « quand commande est cree : », « quand commande est modifiee : » : la fiche écrite est connue, et « utilisateur » est la personne
 * connectée qui l'écrit. Sur une route où l'on écrit sans se connecter, ou qu'un autre serveur du projet peut appeler seul, il n'y en a pas.
 */
export function traduireApresCreation(corps: InstructionServeur[], donnee: Donnee, serveur: Serveur, erreur: Erreur, route: Route, action: 'creer' | 'modifier' = 'creer'): InstructionServeurRI[] {
  const traduction = new Traduction(serveur, erreur, true);
  traduction.dansCreation = true;
  const quiEcrit = route.regles.filter((r) => r.actions.includes(action) || (r.actions.includes('modifier') && !route.regles.some((x) => x.actions.includes(action))));
  if (quiEcrit.some((r) => r.qui === 'tout_le_monde')) traduction.creationSansPersonne = { par: 'tous', donnee: donnee.nom, action };
  else if (route.droitsServices?.some((d) => d.actions.includes(action))) traduction.creationSansPersonne = { par: 'service', donnee: donnee.nom, action };
  return traduction.corps(corps, new Map([[donnee.nom, donnee]]));
}

/** Les lignes d'un document : chaque « {commande.total} » existe. */
export function traduireDocument(document: DocumentServeur, serveur: Serveur, erreur: Erreur): LigneDocumentRI[] {
  const donnee = serveur.donnees.find((d) => d.nom === document.donnee && !d.comptes);
  if (!donnee) {
    erreur(`la donnée « ${document.donnee} » n'existe pas. Données : ${serveur.donnees.filter((d) => !d.comptes).map((d) => d.nom).join(', ') || 'aucune'}.`, document.ligne);
    return [];
  }
  const traduction = new Traduction(serveur, erreur, false);
  return document.lignes.map((l) => (l.genre === 'tableau' ? traduction.tableau(l, donnee) : { genre: l.genre, valeur: traduction.valeur({ type: 'Chaine', parties: l.parties, ligne: l.ligne }, new Map([[donnee.nom, donnee]])) }));
}

/** « quand commande est payee : » : l'argent est déjà pris, « refuser » n'y a pas de sens. */
export function traduireApresPaiement(apres: ApresPaiement, donnee: Donnee, serveur: Serveur, erreur: Erreur): InstructionServeurRI[] {
  const contientRefus = (liste: InstructionServeur[]): boolean => liste.some((i) => i.type === 'Refuser' || (i.type === 'SiServeur' && (contientRefus(i.alors) || contientRefus(i.sinon))) || (i.type === 'PourChaqueServeur' && contientRefus(i.corps)));
  if (contientRefus(apres.corps)) erreur('le paiement est déjà fait : « refuser » ne peut plus l’annuler ici.', apres.ligne);
  return new Traduction(serveur, erreur, false).corps(apres.corps, new Map([[donnee.nom, donnee]]));
}

/** « quand commande est cree : envoyer notification … » : la fiche créée est connue. */
export function traduireNotification(envoi: EnvoiNotification, donnee: Donnee, serveur: Serveur, erreur: Erreur): Extract<InstructionServeurRI, { type: 'notification' }> {
  return new Traduction(serveur, erreur, false).notification(envoi, new Map([[donnee.nom, donnee]]));
}

/** « seul gerant peut lire "resume" de commande … : ». */
export function traduireResume(resume: ResumeServeur, serveur: Serveur, erreur: Erreur): ResumeRI {
  const traduction = new Traduction(serveur, erreur, false);
  const donnee = serveur.donnees.find((d) => d.nom === resume.donnee && !d.comptes);
  if (!donnee) {
    erreur(`la donnée « ${resume.donnee} » n'existe pas. Données : ${serveur.donnees.filter((d) => !d.comptes).map((d) => d.nom).join(', ') || 'aucune'}.`, resume.ligne);
    return { nom: resume.nom, qui: resume.qui, filtres: [], calculs: [] };
  }
  const groupe = resume.regroupePar === undefined ? undefined : champDe(donnee, resume.regroupePar);
  if (resume.regroupePar !== undefined && !groupe) erreur(`la donnée « ${donnee.nom} » n'a pas de champ « ${resume.regroupePar} ». Champs : ${donnee.champs.map((c) => c.nom).join(', ')}.`, resume.ligne);
  if (resume.calculs.length === 0) erreur(`le résumé « ${resume.nom} » est vide : écrivez au moins un calcul, par exemple « calcul combien = nombre de ${donnee.nom} ».`, resume.ligne);
  return {
    nom: resume.nom,
    qui: resume.qui,
    filtres: traduction.filtres(resume.filtres, donnee, new Map(), resume.ligne),
    calculs: resume.calculs.map((c) => ({ nom: c.nom, operation: c.operation, ...(c.champ !== undefined ? { champ: traduction.champCalcul(donnee, c.operation, c.champ, c.ligne) } : {}) })),
    ...(groupe ? { regroupePar: groupe.nom } : {}),
  };
}

export function traduireTache(tache: TachePlanifiee, serveur: Serveur, erreur: Erreur): InstructionServeurRI[] {
  const traduction = new Traduction(serveur, erreur, false);
  traduction.dansTache = true;
  // « , une par une » : la boucle seule de la tâche, sur une donnée.
  const [seule] = tache.corps;
  traduction.permetUneParUne = tache.corps.length === 1 && seule.type === 'PourChaqueServeur' && seule.uneParUne === true && seule.parcours.type === 'Reference' && serveur.donnees.some((d) => d.nom === (seule.parcours as { nom: string }).nom && !d.comptes);
  return traduction.corps(tache.corps, new Map());
}

/** « quand le serveur "commandes" signale "commande-validee" avec c : » : la fiche reçue a la donnée signalée. */
export function traduireReceveur(receveur: NonNullable<Serveur['receveurs']>[number], serveur: Serveur, erreur: Erreur): { donnee: string; corps: InstructionServeurRI[] } {
  // Un seul serveur : l'analyse du projet le dit déjà.
  if (projet.length < 2) return { donnee: '', corps: [] };
  const emetteur = projet.find((x) => x.nom === receveur.serveur);
  if (!emetteur || emetteur === serveur) {
    const noms = projet.filter((x) => x !== serveur).map((x) => x.nom);
    erreur(emetteur ? `un service ne s'écoute pas lui-même : « quand le serveur » nomme un autre service.` : `le serveur « ${receveur.serveur} » n'existe pas dans le projet. Serveurs : ${noms.join(', ') || 'aucun autre'}.${proposerNom(receveur.serveur, noms)}`, receveur.ligne);
    return { donnee: '', corps: [] };
  }
  const donnee = donneeDuMessage(emetteur, receveur.message);
  // Le message est signalé, mais sa fiche est fautive : l'erreur est déjà dans l'autre service.
  if (!donnee && signaleLeMessage(emetteur, receveur.message)) return { donnee: '', corps: [] };
  if (!donnee) {
    erreur(`le serveur « ${receveur.serveur} » ne signale jamais « ${receveur.message} » : écrivez-y « signaler "${receveur.message}" avec … » dans une action, une tâche ou un message reçu.`, receveur.ligne);
    return { donnee: '', corps: [] };
  }
  return { donnee: donnee.nom, corps: new Traduction(serveur, erreur, false).corps(receveur.corps, new Map([[receveur.variable, donnee]])) };
}

/** « avant chaque requete : » ou « avant chaque requete vers "commandes" : ». */
export function traduireAvantRequete(avant: NonNullable<Serveur['avantRequetes']>[number], serveur: Serveur, erreur: Erreur): { route?: string; corps: InstructionServeurRI[]; ligne: number } {
  const routes = serveur.routes.map((r) => routeNormalisee(r.adresse));
  let route: string | undefined;
  if (avant.route !== undefined) {
    const cible = routeNormalisee(avant.route);
    if (!routes.includes(cible)) {
      erreur(`la route « ${avant.route} » n'existe pas dans le serveur "${serveur.nom}". Routes : ${routes.join(', ') || 'aucune'}.`, avant.ligne);
    }
    route = cible;
  }
  const traduction = new Traduction(serveur, erreur, false);
  traduction.dansAvantRequete = true;
  return { ...(route !== undefined ? { route } : {}), corps: traduction.corps(avant.corps, new Map()), ligne: avant.ligne };
}

/** « quand on recoit POST "/v1/envoi" avec titre : texte : ». */
export function traduireRequeteLibre(
  rl: RequeteLibre,
  parametresChemin: string[],
  serveur: Serveur,
  erreur: Erreur,
): InstructionServeurRI[] {
  const types = new Map<string, TypeChamp>();
  for (const p of parametresChemin) types.set(p, { genre: 'texte' });
  for (const p of rl.parametres ?? []) types.set(p.nom, p.type);
  const avecUtilisateur = rl.qui !== undefined && rl.qui !== 'tout_le_monde';
  const traduction = new Traduction(serveur, erreur, avecUtilisateur, new Set(types.keys()), types);
  traduction.dansRequeteLibre = true;
  return traduction.corps(rl.corps, new Map());
}
