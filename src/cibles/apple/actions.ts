/**
 * Les actions Humalis, en Swift : ce qui se passe quand l'utilisateur agit.
 * Une variable SwiftUI est à jour dès qu'on l'écrit :
 * les actions s'écrivent donc simplement, l'une après l'autre.
 */
import { litLeStatut, STATUT_DE_L_ERREUR } from '../../analyse/statut-erreur.js';
import { decouperAdresse } from '../commun/adresses.js';
import { ecrireNoyau } from '../commun/gpu.js';
import type { Action, ActionVoixRI, ArgumentsPage, FormeGardee, MorceauAdresseRI, TypeValeur, Valeur } from '../../ri/types.js';
import { formeSwift } from './envois-sources.js';
import { actionsQuiLevent, sousActions } from '../../ri/actions.js';
import { lireCible } from '../../analyse/navigation.js';
import { Ecrivain } from '../web/ecrivain.js';
import { lieuNote } from '../commun/noter.js';
import { chaineSwift, cleJson, nomRoute, nomSwift } from './noms.js';
import { plusPrecis, type Expr, type Valeurs } from './valeurs.js';

const TEXTE: TypeValeur = { genre: 'texte' };
const NOMBRE: TypeValeur = { genre: 'nombre' };
const BOOLEEN: TypeValeur = { genre: 'booleen' };
/** Une valeur souple (ValeurHumalis) : ce que porte un canal. */
const INCONNU_SWIFT: TypeValeur = { genre: 'inconnu' };

/** Ce que les actions demandent à la page qui les écrit. */
export interface HotePage {
  /** « copier … » d'un mot de passe tapé ou d'une variable gardée en secret. */
  copieReservee?(valeur: Valeur): boolean;
  /** Une fonction dont le type de retour n'est pas connu : ce qu'elle rend devient une valeur souple. */
  retourSouple?: boolean;
  /** Le nom de la fonction écrite, pour le message d'un « rend nombre entier ». */
  nomFonction?: string;
  /** Le type Swift que rend la fonction (toujours présent) : « rendre » y convertit sa valeur. */
  retour?: TypeValeur;
  /** Dans une fonction qui « rend suite de … » : le type des éléments produits par « produire ». */
  retourSuite?: TypeValeur;
  valeurs: Valeurs;
  refuser(ligne: number, quoi: string): void;
  ligne: number;
  /** Les pages du programme, pour écrire les routes. */
  pages: Map<string, { parametres: string[]; filtres: { nom: string; nombre?: boolean }[] }>;
  /** La variable d'un champ, pour effacer un mot de passe. */
  /** Les variables dont la page lit l'état de requête. */
  etatsRequetes: Set<string>;
  /** Vrai si la variable d'état existe. */
  estEtat(nom: string): boolean;
  /** Le nom Swift de l'état de requête d'une variable. */
  nomEtatRequete(nom: string): string;
  /** « relances » de la vue, ou « Partage.commun.relances » pour une variable partagée. */
  relancesDe(nom: string): string;
  /** Vrai pour une variable « avec hors ligne » : sans réseau, pas de message d'erreur. */
  estHorsLigne(nom: string): boolean;
  /** Un son d'un jeu, recopié dans l'application : son nom de ressource. */
  ressource?(chemin: string): string;
}

/** La clé d'un champ envoyé, déjà traduite pour le serveur. */
export type ClesChamps = Map<string, string>;

interface Cadre {
  /** Dans « essayer » : les appels au serveur lèvent leur erreur. */
  essai: boolean;
  /** Dans la soumission d'un formulaire : après « si erreur », ses champs restent remplis. */
  formulaire: boolean;
  /** Dans une branche de « en meme temps » : où noter qu'un envoi a été refusé, pour arrêter la suite. */
  ensemble?: string;
  /** Dans une minuterie, hors d'une boucle : « arreter » l'arrête pour de bon. */
  minuterie: boolean;
  /** Dans une fonction écrite en haut du fichier. */
  fonction: boolean;
  /** Dans un outil d'agent de l'appareil, déplié dans la page : « rendre » donne la valeur au modèle, en JSON. */
  outil?: boolean;
}

/** Après un envoi refusé, la suite de l'événement ne s'exécute pas. */
const sortie = (c: Cadre): string => (c.ensemble ? `${c.ensemble}.refuse = true; return` : 'return');

/** Vrai si l'action, ou une de ses sous-actions, est de ce genre. */
export function contient(actions: Action[], genres: readonly Action['type'][]): boolean {
  return actions.some((a) => genres.includes(a.type) || sousActions(a).some((s) => contient(s, genres)));
}

/** Les noms qu'une suite d'actions modifie : ceux-là s'écrivent « var ». */
export function modifies(actions: Action[]): Set<string> {
  const noms = new Set<string>();
  const voir = (liste: Action[]) => {
    for (const a of liste) {
      if (a.type === 'affectation') noms.add(a.nom);
      if (a.type === 'ajout' || a.type === 'retrait') noms.add(a.liste);
      if (a.type === 'requete' && a.resultat) noms.add(a.resultat);
      // Les listes qu'une boucle sur la carte graphique écrit.
      if (a.type === 'parallele') for (const l of a.noyau.listes) if (l.ecrite) noms.add(l.nom);
      sousActions(a).forEach(voir);
    }
  };
  voir(actions);
  return noms;
}

export class EcrivainActions {
  private numero = 0;
  private jetonsEcrits = 0;

  constructor(
    private readonly hote: HotePage,
    private readonly cles: ClesChamps,
  ) {}

  /** Le corps d'un événement. `formulaire` : sa soumission s'arrête si un envoi est refusé. */
  ecrire(e: Ecrivain, actions: Action[], options: { formulaire?: boolean; fonction?: boolean } = {}): void {
    this.suite(e, actions, { essai: false, formulaire: options.formulaire ?? false, minuterie: false, fonction: options.fonction ?? false }, modifies(actions));
  }

  /** Une minuterie écrite dans la page : `arreter` y est disponible. */
  ecrireMinuterie(e: Ecrivain, actions: Action[]): void {
    this.suite(e, actions, { essai: false, formulaire: false, minuterie: true, fonction: false }, modifies(actions));
  }

  private get v(): Valeurs {
    return this.hote.valeurs;
  }

  private x(valeur: Valeur, attendu?: TypeValeur): Expr {
    return this.v.expr(valeur, attendu);
  }

  private variable(nom: string): Expr | undefined {
    return this.v.portee.variables.get(nom);
  }

  /**
   * La vue a été remplacée pendant l'attente : iOS a annulé la demande, et sa réponse vide n'en est pas une. La suite ne la lit pas.
   * Une fonction, un outil d'agent doivent rendre leur valeur.
   */
  private siQuittee(e: Ecrivain, c: Cadre): void {
    if (!c.fonction && !c.outil) e.ligne(`if Task.isCancelled { ${sortie(c)} }`);
  }

  private suite(e: Ecrivain, actions: Action[], c: Cadre, vars: Set<string>): void {
    for (const action of actions) this.action(e, action, c, vars);
  }

  private dansBranche(e: Ecrivain, actions: Action[], c: Cadre, vars: Set<string>): void {
    const avant = new Map(this.v.portee.variables);
    this.suite(e, actions, c, vars);
    this.v.portee.variables.clear();
    for (const [n, l] of avant) this.v.portee.variables.set(n, l);
  }

  /**
   * « parler a agent "coach" … » vers un agent de l'appareil : chaque outil, déplié dans la page, devient une
   * fermeture que la boucle appelle avec des arguments déjà vérifiés ; ses paramètres sont ses premières constantes.
   */
  private parlerAgentAppareil(e: Ecrivain, a: Extract<Action, { type: 'parlerAgent' }>, c: Cadre, reponse: string): void {
    e.ligne(`${reponse} = ""`);
    e.bloc('do {', () => {
      // Un agent sans outil : Swift n'écrit pas un dictionnaire vide « [] ».
      if (!a.outils?.length) e.ligne('let outilsAgent: [String: OutilAgentHumalis] = [:]');
      else e.bloc('let outilsAgent: [String: OutilAgentHumalis] = [', () => {
        for (const outil of a.outils ?? []) {
          e.bloc(`${chaineSwift(outil.nom)}: { argumentsOutil in`, () => {
            const avant = new Map(this.v.portee.variables);
            const vars = modifies(outil.corps);
            for (const p of outil.parametres) {
              const type = this.v.types.swift(p.typeValeur, false);
              const lu = `argumentsOutil[${chaineSwift(p.cle)}]`;
              const valeur = type === 'Double' ? `AgentsAppareil.nombre(${lu})` : type === 'Int' ? `Int(AgentsAppareil.nombre(${lu}))` : type === 'Bool' ? `AgentsAppareil.booleen(${lu})` : `AgentsAppareil.texte(${lu})`;
              const nom = nomSwift(p.nom);
              e.ligne(`${vars.has(p.nom) ? 'var' : 'let'} ${nom}: ${type} = ${valeur}`);
              this.v.portee.variables.set(p.nom, { code: nom, type: p.typeValeur, opt: false });
            }
            this.suite(e, outil.corps, { ...c, essai: true, outil: true }, vars);
            if (!outil.rend || !outil.corps.some((x) => x.type === 'rendre')) e.ligne(outil.rend ? 'return "null"' : 'return nil');
            this.v.portee.variables.clear();
            for (const [n, l] of avant) this.v.portee.variables.set(n, l);
          }, '},');
        }
      }, ']');
      const appel = `AgentsAppareil.commun.${c.essai ? 'parlerOuEchouer' : 'parler'}(${chaineSwift(a.agent)}, message: ${this.v.texte(a.message)}, outils: outilsAgent) { ${reponse} = $0 }`;
      e.ligne(c.essai ? `try await ${appel}` : `await ${appel}`);
    }, '}');
  }

  private action(e: Ecrivain, a: Action, c: Cadre, vars: Set<string>): void {
    // La ligne Humalis de l'action : #sourceLocation dans le projet écrit (voir lignes-humalis.ts).
    e.repere(a.ligne);
    switch (a.type) {
      case 'archive':
        return this.hote.refuser(this.hote.ligne, 'les archives ZIP s’utilisent dans un programme en ligne de commande ou pour une lecture sur le serveur');
      case 'xml':
      case 'persistance':
        e.ligne(this.x(a.valeur).code);
        return;
      // Le multijoueur (Humalis/Salons.swift) : hors d'un « essayer », un échec se dit en message.
      case 'salon': {
        const leve = this.v.peutLever;
        const nom = JSON.stringify(a.salon ?? '');
        if (a.operation === 'creer') e.ligne(leve ? `try await SalonHumalis.partage.creer(${nom})` : `await SalonHumalis.partage.creerOuDire(${nom})`);
        else if (a.operation === 'rejoindre') {
          const code = a.code ? `, code: ${this.v.texte(a.code)}` : '';
          e.ligne(leve ? `try await SalonHumalis.partage.rejoindre(${nom}${code})` : `await SalonHumalis.partage.rejoindreOuDire(${nom}${code})`);
        } else if (a.operation === 'quitter') e.ligne('SalonHumalis.partage.quitter()');
        else if (a.operation === 'partager') e.ligne(`${leve ? 'try' : 'try?'} SalonHumalis.partage.partager(${this.x(a.valeur!).code})`);
        else e.ligne(`${leve ? 'try' : 'try?'} SalonHumalis.partage.envoyer(${JSON.stringify(a.evenement ?? '')}${a.valeur ? `, ValeurHumalis(${this.x(a.valeur).code})` : ''})`);
        return;
      }
      // Parler en direct avec une IA, les sons, les fils (Humalis/Voix.swift).
      case 'voix':
        return this.voix(e, a, c);
      case 'affectation':
        return this.affectation(e, a);
      // Une page préparée d'avance ne se coupe que sur Android : Swift n'a pas de limite de taille.
      case 'appelDePreparation':
        return;
      case 'locale': {
        const valeur = this.x(a.valeur, a.typeValeur.genre === 'inconnu' ? undefined : a.typeValeur);
        const type = plusPrecis(a.typeValeur, valeur.type);
        const code = valeur.opt ? this.v.versOpt(valeur, type) : this.v.vers(valeur, type);
        const nom = nomSwift(a.nom);
        e.ligne(`${vars.has(a.nom) ? 'var' : 'let'} ${nom}: ${this.v.types.swift(type, valeur.opt)} = ${code}`);
        this.v.portee.variables.set(a.nom, { code: nom, type, opt: valeur.opt, ...(valeur.origine ? { origine: valeur.origine } : {}) });
        return;
      }
      case 'lectureFichier': {
        const nom = nomSwift(a.nom), fichier = this.x(a.fichier).code;
        if (c.essai) e.ligne(`let ${nom}: OctetsHumalis = try await octetsDuFichierHumalis(${fichier})`);
        else e.ligne(`guard let ${nom} = await octetsDuFichierOuDire(${fichier}) else { ${sortie(c)} }`);
        this.v.portee.variables.set(a.nom, { code: nom, type: { genre: 'octets' }, opt: false });
        return;
      }
      case 'ajout': {
        const liste = this.variable(a.liste);
        if (!liste) return this.hote.refuser(this.hote.ligne, `« ajouter à ${a.liste} » : cette liste est inconnue ici`);
        const de = this.v.elementDe(liste.type);
        const valeur = this.x(a.valeur, de);
        if (liste.type.genre === 'inconnu') return this.hote.refuser(this.hote.ligne, `« ajouter à ${a.liste} » : cette variable n'est pas une liste connue`);
        // Un ensemble : la valeur seulement si elle n'y est pas (comparée comme « contient »).
        const ajouter = (v: string) => (a.unique ? `if !${liste.code}.contains(${v}) { ${liste.code}.append(${v}) }` : `${liste.code}.append(${v})`);
        if (valeur.opt) e.bloc(`if let valeur = ${valeur.code} {`, () => e.ligne(ajouter(this.v.vers({ code: 'valeur', type: valeur.type, opt: false }, de))));
        else e.ligne(ajouter(this.v.vers(valeur, de)));
        return;
      }
      case 'retrait': {
        const liste = this.variable(a.liste);
        if (!liste || liste.type.genre !== 'liste') return this.hote.refuser(this.hote.ligne, `« retirer de ${a.liste} » : cette variable n'est pas une liste connue`);
        e.ligne(`retirerPremier(&${liste.code}, ${this.v.vers(this.x(a.valeur, liste.type.de), liste.type.de)})`);
        return;
      }
      case 'si':
        e.ligne(`if ${this.v.condition(a.test)} {`);
        e.indenter(() => this.dansBranche(e, a.alors, c, vars));
        if (a.sinon.length > 0) {
          e.ligne('} else {');
          e.indenter(() => this.dansBranche(e, a.sinon, c, vars));
        }
        e.ligne('}');
        return;
      case 'repetition': {
        // « pour chaque v dans m », m étant un canal : chaque valeur attendue, jusqu'à « fermer m ».
        if (a.canal) {
          const nom = nomSwift(a.variable);
          const lu = `${nom}Lu`;
          e.ligne(`while let ${lu} = ${this.v.leve(`await prochaineValeurHumalis(${this.v.canal(a.liste)}, ${this.v.tache ?? 'nil'})`)} {`);
          const type = a.typeVariable.genre === 'inconnu' ? INCONNU_SWIFT : a.typeVariable;
          e.indenter(() => {
            e.ligne(`let ${nom}: ${this.v.types.swift(type, false)} = ${this.v.vers({ code: lu, type: INCONNU_SWIFT, opt: false }, type)}`);
            this.v.portee.variables.set(a.variable, { code: nom, type, opt: false });
            this.dansBranche(e, a.corps, { ...c, minuterie: false }, vars);
          });
          e.ligne('}');
          return;
        }
        // « pour chaque n dans pairs(1000000) » : une suite paresseuse (Sequence Swift).
        if (a.suite) {
          const suiteExpr = this.v.expr(a.liste);
          const nom = nomSwift(a.variable);
          const type = plusPrecis(a.typeVariable, this.v.elementDe(suiteExpr.type));
          this.v.portee.variables.set(a.variable, { code: nom, type, opt: false });
          e.ligne(`for ${nom} in ${suiteExpr.code} {`);
          e.indenter(() => this.dansBranche(e, a.corps, { ...c, minuterie: false }, vars));
          e.ligne('}');
          return;
        }
        // « pour chaque n de 1 a fin » dans une fonction : tous les entiers, sans le plafond de 10 000 des pages.
        const sansPlafond = a.liste.type === 'intervalle' && (c.fonction || a.liste.positions) ? `tousLesEntiers(${this.v.nombre(a.liste.debut)}, ${this.v.nombre(a.liste.fin)})` : undefined;
        const liste = sansPlafond ? { code: sansPlafond, type: { genre: 'liste', de: { genre: 'nombre' } } as TypeValeur, opt: false } : this.v.listePresente(a.liste);
        const nom = nomSwift(a.variable);
        const type = plusPrecis(a.typeVariable, this.v.elementDe(liste.type));
        this.v.portee.variables.set(a.variable, { code: nom, type, opt: false });
        e.ligne(`for ${nom} in ${liste.code} {`);
        e.indenter(() => this.dansBranche(e, a.corps, { ...c, minuterie: false }, vars));
        e.ligne('}');
        return;
      }
      case 'tantQue':
        e.ligne(`while ${this.v.condition(a.test)} {`);
        e.indenter(() => this.dansBranche(e, a.corps, { ...c, minuterie: false }, vars));
        e.ligne('}');
        return;
      case 'repeter':
        e.ligne(`for _ in 0..<Swift.max(0, Int(${this.v.nombre(a.fois)})) {`);
        e.indenter(() => this.dansBranche(e, a.corps, { ...c, minuterie: false }, vars));
        e.ligne('}');
        return;
      case 'arreter':
        if (c.minuterie) {
          e.ligne('arreter()');
          e.ligne('return');
        } else e.ligne('break');
        return;
      case 'passer':
        e.ligne('continue');
        return;
      case 'selon':
        return this.selon(e, a, c, vars);
      case 'essayer':
        return this.essayer(e, a, c, vars);
      case 'attente':
        e.ligne(`try? await Task.sleep(nanoseconds: UInt64(Swift.max(0, ${this.v.nombre(a.duree)}) * ${a.millisecondes} * 1_000_000))`);
        this.siQuittee(e, c);
        // Dans une tâche : « arreter t » l'arrête à la fin de son attente.
        if (this.v.tache) e.ligne(`try verifierArretHumalis(${this.v.tache})`);
        return;
      // Les tâches et les canaux (bibliotheque.swift).
      case 'lancementTache':
        e.ligne(`_ = ${this.v.tacheLancee(a)}`);
        return;
      case 'finDeTache': {
        const tache = this.x(a.tache, { genre: 'tache' });
        if (tache.type.genre !== 'tache') return this.hote.refuser(this.hote.ligne, `« ${a.operation} t » : t n'est pas une tâche connue ici`);
        e.ligne(a.operation === 'attendre' ? this.v.leve(`await attendreTacheHumalis(${tache.code}, ${this.v.tache ?? 'nil'})`) : `arreterTacheHumalis(${tache.code})`);
        return;
      }
      case 'canal':
        if (a.operation === 'envoyer') e.ligne(this.v.leve(`envoyerCanalHumalis(${this.v.canal(a.canal)}, ${this.v.vers(this.x(a.valeur!), INCONNU_SWIFT)}, ${this.v.tache ?? 'nil'})`));
        else e.ligne(`fermerCanalHumalis(${this.v.canal(a.canal)})`);
        return;
      // « en meme temps : » : un groupe de tâches sur l'acteur principal ; la suite attend qu'elles soient toutes finies.
      case 'enMemeTemps': {
        const ensemble = `ensemble${++this.numero}`;
        const taches = a.corps.map((sous) => {
          const corps = new Ecrivain();
          corps.indenter(() => corps.indenter(() => this.dansBranche(corps, [sous], { ...c, ensemble }, vars)));
          return corps.texte();
        });
        // Un envoi refusé dans une branche : les autres finissent, puis la suite de l'événement s'arrête.
        const arrete = taches.some((t) => t.includes(`${ensemble}.refuse`));
        if (arrete) e.ligne(`let ${ensemble} = EnsembleHumalis()`);
        const attend = (code: string) => /\btry\b(?![!?])|\bthrow\b/.test(code);
        const leve = taches.some(attend);
        // Chaque tâche a son nom avant d'entrer dans le groupe : écrite dans « addTask », Xcode 27.2 refuse de la
        // construire (« pattern that the region-based isolation checker does not understand »).
        const noms = taches.map(() => `tache${++this.numero}`);
        for (const [i, tache] of taches.entries()) {
          e.ligne(`let ${noms[i]}: @MainActor @Sendable () async ${attend(tache) ? 'throws ' : ''}-> Void = {`);
          for (const l of tache.trimEnd().split('\n')) e.ligne(l.replace(/^ {2}/, ''));
          e.ligne('}');
        }
        e.ligne(`${leve ? 'try await withThrowingTaskGroup' : 'await withTaskGroup'}(of: Void.self) { groupe in`);
        for (const [i, tache] of taches.entries()) e.indenter(() => e.ligne(`groupe.addTask { ${attend(tache) ? 'try ' : ''}await ${noms[i]}() }`));
        if (leve) e.indenter(() => e.ligne('try await groupe.waitForAll()'));
        e.ligne('}');
        if (arrete) e.ligne(`if ${ensemble}.refuse { ${sortie(c)} }`);
        return;
      }
      case 'broche':
      case 'bus':
      case 'carte':
      case 'ros':
      case 'appelPilote':
        return this.hote.refuser(this.hote.ligne, 'les broches (allumer, regler…) s\'écrivent dans un micrologiciel (--cible carte)');
      case 'reseau':
        return this.hote.refuser(this.hote.ligne, '« ecouter », « se connecter en tcp », « envoyer … a connexion » et les autres phrases du réseau s\'écrivent dans un programme (--cible programme)');
      case 'systeme':
        return this.hote.refuser(this.hote.ligne, '« creer le dossier », « supprimer le fichier » et « lancer la commande » s\'écrivent dans un programme (--cible programme)');
      // « refuser "…" » : rattrapée par « essayer », ou transmise par une fonction « throws » ; ailleurs, l'application
      // s'arrête en disant pourquoi, comme pour une position hors de la liste.
      case 'refus':
        e.ligne(this.v.peutLever ? `throw ErreurHumalis.refus(${this.v.texte(a.message)})` : `fatalError(${this.v.texte(a.message)})`);
        return;
      case 'rendre': {
        if (c.outil) {
          e.ligne(`return AgentsAppareil.json(${this.x(a.valeur).code})`);
          return;
        }
        if (!c.fonction) return this.hote.refuser(this.hote.ligne, '« rendre » hors d\'une fonction');
        // « rend nombre » : la valeur rendue est convertie vers le type de la fonction (« regle(montant) » est souple).
        if (this.hote.retour && !this.hote.retourSouple) {
          e.ligne(`return ${this.v.vers(this.x(a.valeur), this.hote.retour, `la fonction « ${this.hote.nomFonction ?? ''} » (rend nombre entier)`)}`);
          return;
        }
        e.ligne(`return ${this.hote.retourSouple && this.x(a.valeur).type.genre !== 'inconnu' ? `ValeurHumalis(${this.retour(a.valeur)})` : this.retour(a.valeur)}`);
        return;
      }
      case 'message':
        return this.message(e, a, c);
      case 'confirmation': {
        const options = a.ouiEnLangues || a.nonEnLangues || a.oui !== 'Oui' || a.non !== 'Non' ? `, oui: ${a.ouiEnLangues ? this.v.texte(a.ouiEnLangues) : chaineSwift(a.oui)}, non: ${a.nonEnLangues ? this.v.texte(a.nonEnLangues) : chaineSwift(a.non)}` : '';
        e.ligne(`if await confirmer(${this.v.texte(a.question)}${options}) {`);
        e.indenter(() => this.dansBranche(e, a.alors, c, vars));
        if (a.sinon.length > 0) {
          e.ligne('} else {');
          e.indenter(() => this.dansBranche(e, a.sinon, c, vars));
        }
        e.ligne('}');
        return;
      }
      case 'minuterie':
        return this.minuterie(e, a, vars);
      case 'visibilite':
        for (const id of a.ids) e.ligne(`visibilite[${chaineSwift(id)}] = ${a.visible}`);
        return;
      case 'changerTexte':
        for (const id of a.ids) e.ligne(`textes[${chaineSwift(id)}] = ${this.v.enTexte(a.texte)}`);
        return;
      case 'navigation':
        return this.navigation(e, a);
      case 'filtre': {
        const filtre = this.variable(a.nom);
        if (!filtre) return this.hote.refuser(this.hote.ligne, `« changer ${a.nom} » : ce filtre est inconnu ici`);
        const valeur = this.x(a.valeur, filtre.type);
        e.ligne(`${filtre.code} = ${this.v.versOpt(valeur, filtre.type)}`);
        return;
      }
      case 'retour':
        e.ligne(`Routeur.commun.revenir(${a.vers !== undefined ? `sinon: ${this.route(a.vers)}` : ''})`);
        return;
      case 'viderChamp': {
        const champ = this.v.portee.champs.get(a.id);
        if (champ) e.ligne(`${champ.variable} = ${champ.sorte === 'case' ? 'false' : '""'}`);
        return;
      }
      case 'remplirChamp': {
        // « remplir champ … avec … » : comme une valeur de départ (« avec valeur »).
        const champ = this.v.portee.champs.get(a.id);
        if (!champ) return;
        if (champ.sorte === 'case') e.ligne(`${champ.variable} = ${this.v.vers(this.v.expr(a.valeur, { genre: 'booleen' }), { genre: 'booleen' })}`);
        else e.ligne(`${champ.variable} = ${this.v.enTexte(a.valeur)}`);
        return;
      }
      case 'theme':
        e.ligne(`Apparence.commun.definir(.${a.valeur})`);
        return;
      case 'langue':
        e.ligne(a.code === 'automatique' ? 'Langues.commun.suivreAppareil()' : `Langues.commun.changer(${chaineSwift(a.code)})`);
        return;
      case 'impression':
        e.ligne('await ImpressionHumalis.commune.imprimer()');
        return;
      case 'copie': {
        const message = a.message === null ? 'nil' : a.texte ? this.v.texte(a.texte) : chaineSwift(a.message);
        e.ligne(`copier(${this.v.enTexte(a.valeur)}, message: ${message}${this.hote.copieReservee?.(a.valeur) ? ', secret: true' : ''})`);
        return;
      }
      case 'partage':
        return this.partage(e, a);
      case 'telechargementCsv': {
        const liste = this.x(a.liste);
        e.ligne(`guard await telechargerCsv(${liste.opt ? `${liste.code} ?? []` : liste.code}, fichier: ${chaineSwift(a.fichier)}) else { ${sortie(c)} }`);
        return;
      }
      case 'requete':
        return this.requete(e, a, c);
      case 'relirePage':
        e.ligne('RelectureHumalis.commun.relire()');
        return;
      case 'recharger':
        e.ligne(`await ${this.hote.relancesDe(a.variable)}[${chaineSwift(a.variable)}]?()`);
        this.siQuittee(e, c);
        return;
      case 'suppression':
      case 'modification':
        return this.ecriture(e, a, c);
      case 'optimiste':
        return this.optimiste(e, a, c, vars);
      case 'envoiFichier':
        return this.envoiFichier(e, a, c);
      case 'telechargementSource': {
        const adresse = a.morceaux ? this.adresse(a) : chaineSwift(a.adresse);
        const args = `(${adresse}, source: Sources.${nomSwift(a.source)}, fichier: ${this.v.texte(a.fichier)})`;
        e.ligne(`guard ${c.essai ? `try await Serveur.commun.telechargerDeLaSourceOuEchouer${args}` : `await Serveur.commun.telechargerDeLaSource${args}`} else { ${sortie(c)} }`);
        return;
      }
      case 'telechargementBon': {
        const appel = `await Serveur.commun.telechargerBon(${chaineSwift(a.adresse)}, id: ${this.identifiant(a.objet)})`;
        e.ligne(`guard ${c.essai ? `try ${appel.replace('telechargerBon', 'telechargerBonOuEchouer')}` : appel} else { ${sortie(c)} }`);
        return;
      }
      case 'connexion':
        return this.compte(e, c, `seConnecter(email: ${this.v.texte(a.email)}, motDePasse: ${this.motDePasse(e, a.motDePasse)})`);
      case 'retraitJetons': {
        const lue = this.variable(a.nom);
        if (lue?.type.genre === 'inconnu') e.ligne(lue.opt ? `${lue.code} = ${lue.code}.map(Session.sansJetons)` : `${lue.code} = Session.sansJetons(${lue.code})`);
        return;
      }
      case 'ouvertureSession':
        return this.compte(e, c, `ouvrirAvecReponse(ValeurHumalis(${this.x(a.reponse).code}))`);
      case 'connexionGoogle':
      case 'connexionApple': {
        const fournisseur = a.type === 'connexionGoogle' ? 'google' : 'apple';
        // « par "auth/externe" de la source "…" » : les routes d'une API existante, et le code d'une invitation.
        if (a.externe) return this.compte(e, c, `seConnecterParAPI(${chaineSwift(fournisseur)}, prefixe: ${chaineSwift(a.externe.prefixe)}, code: ${a.externe.code ? this.v.texte(a.externe.code) : 'nil'})`);
        return this.compte(e, c, a.type === 'connexionGoogle' ? 'seConnecterAvecGoogle()' : 'seConnecterAvecApple()');
      }
      case 'changementMotDePasse':
        return this.compte(e, c, `changerMotDePasse(actuel: ${this.v.texte(a.actuel)}, nouveau: ${this.v.texte(a.nouveau)})`);
      case 'invitation':
        return this.compte(e, c, `inviter(email: ${this.v.texte(a.email)}, role: ${chaineSwift(a.role)}${a.groupe ? `, groupes: [${chaineSwift(cleJson(a.groupe.champ))}: .texte(${this.v.enTexte(a.groupe.valeur)})]` : ''}${a.champs?.length ? `, champs: [${a.champs.map((ch) => `${chaineSwift(cleJson(ch.champ))}: ValeurHumalis(${this.x(ch.valeur).code})`).join(', ')}]` : ''})`);
      case 'demandeLienMotDePasse':
        return this.compte(e, c, `demanderLienMotDePasse(email: ${this.v.texte(a.email)})`);
      case 'choixMotDePasse':
        return this.compte(e, c, `choisirMotDePasse(nouveau: ${this.v.texte(a.nouveau)})`);
      case 'creationCompte':
        return this.compte(e, c, `creerMonCompte(email: ${this.v.texte(a.email)}, motDePasse: ${this.v.texte(a.motDePasse)}${a.champs?.length ? `, champs: [${a.champs.map((ch) => `${chaineSwift(cleJson(ch.champ))}: ValeurHumalis(${this.x(ch.valeur).code})`).join(', ')}]` : ''})`);
      case 'confirmationAdresse':
        return this.compte(e, c, 'confirmerMonAdresse()');
      case 'reussiteExperience':
        e.ligne(`ExperiencesHumalis.reussite(${chaineSwift(a.nom)})`);
        return;
      case 'deconnexion':
        e.ligne('await Session.commun.seDeconnecter()');
        return;
      case 'suppressionCompte':
        // Réussie, la session se ferme comme avec « se deconnecter » ; refusée, le message du serveur.
        return this.compte(e, c, `supprimerMonCompte(motDePasse: ${a.motDePasse ? this.v.texte(a.motDePasse) : 'nil'})`);
      case 'paiement': {
        const appel = `Serveur.commun.payer(${chaineSwift(a.adresse)}, id: ${this.identifiant(a.objet)})`;
        e.ligne(c.essai ? `try await ${appel.replace('payer(', 'payerOuEchouer(')}` : `guard await ${appel} else { ${sortie(c)} }`);
        return;
      }
      case 'demandeIa': {
        const reponse = this.variable(a.variable);
        if (!reponse) return this.hote.refuser(this.hote.ligne, `« dans ${a.variable} » : cette variable est inconnue ici`);
        // Les outils IA : la forme d'une fiche, une image ; les valeurs insérées partent à part ({ d }).
        // Une question avec une valeur insérée part aussi en morceaux : la valeur est lue comme une donnée (encadrer partout).
        const avecValeurs = a.question.type === 'texte' && !a.question.versions && a.question.parties.some((p) => 'variable' in p);
        if (a.appareil) {
          const q = a.question;
          const question = avecValeurs && q.type === 'texte'
            ? `.liste([${q.parties.map((p) => ('variable' in p ? `.fiche(["d": .texte(${this.v.texte({ type: 'texte', parties: [p] })})])` : `.fiche(["t": .texte(${chaineSwift(p.texte)})])`)).join(', ')}])`
            : `.texte(${this.v.texte(q)})`;
          const recevoir = a.comme !== undefined ? `${reponse.code} = $0` : `${reponse.code} = $0.enTexte`;
          const commeArg = a.comme !== undefined ? `, comme: ${chaineSwift(a.comme)}` : '';
          e.ligne(`${c.essai ? 'try await IaAppareil.commun.demanderOuEchouer' : 'await IaAppareil.commun.demander'}(${chaineSwift(a.ia ?? '')}, question: ${question}${commeArg}) { ${recevoir} }`);
          return;
        }
        if (a.comme !== undefined || a.image || avecValeurs) {
          const q = a.question;
          const question = q.type === 'texte' && !q.versions && q.parties.some((p) => 'variable' in p)
            ? `.liste([${q.parties.map((p) => ('variable' in p ? `.fiche(["d": .texte(${this.v.texte({ type: 'texte', parties: [p] })})])` : `.fiche(["t": .texte(${chaineSwift(p.texte)})])`)).join(', ')}])`
            : `.texte(${this.v.texte(q)})`;
          const champs = [`"question": ${question}`, ...(a.ia !== undefined ? [`"ia": .texte(${chaineSwift(a.ia)})`] : []), ...(a.comme !== undefined ? [`"comme": .texte(${chaineSwift(a.comme)})`] : []), ...(a.image ? ['"image": imageIa'] : [])];
          const recevoir = a.comme !== undefined ? `${reponse.code} = $0` : `${reponse.code} = $0.enTexte`;
          if (a.image) {
            if (c.essai) e.ligne(`let imageIa = try Serveur.commun.imageIa(${this.v.expr(a.image)})`);
            else {
              e.ligne('let imageIa: ValeurHumalis');
              e.ligne(`do { imageIa = try Serveur.commun.imageIa(${this.v.expr(a.image)}) } catch { Messages.commun.afficher(raisonDe(error), .erreur); return }`);
            }
          }
          e.ligne(`${c.essai ? 'try await Serveur.commun.demanderIaAvecOuEchouer' : 'await Serveur.commun.demanderIaAvec'}([${champs.join(', ')}]) { ${recevoir} }`);
          return;
        }
        e.ligne(`${reponse.code} = ""`);
        const appel = `Serveur.commun.demanderIa(${this.v.texte(a.question)}${a.ia !== undefined ? `, ia: ${chaineSwift(a.ia)}` : ''}) { ${reponse.code} += $0 }`;
        e.ligne(c.essai ? `try await ${appel.replace('demanderIa(', 'demanderIaOuEchouer(')}` : `await ${appel}`);
        return;
      }
      case 'classerIa': {
        const humeur = this.variable(a.variable);
        if (!humeur) return this.hote.refuser(this.hote.ligne, `« dans ${a.variable} » : cette variable est inconnue ici`);
        e.ligne(`${c.essai ? 'try await Serveur.commun.demanderIaAvecOuEchouer' : 'await Serveur.commun.demanderIaAvec'}(["classer": .texte(${this.v.texte(a.valeur)}), "parmi": .nombre(${a.parmi})]) { ${humeur.code} = $0.enTexte }`);
        return;
      }
      case 'transcription': {
        const cible = this.variable(a.variable);
        if (!cible) return this.hote.refuser(this.hote.ligne, `« transcrire … dans ${a.variable} » : cette variable est inconnue ici`);
        e.bloc(`if let humalisTexte = await transcrireAudio(${this.v.expr(a.audio).code}) {`, () => e.ligne(`${cible.code} = humalisTexte`));
        return;
      }
      case 'lectureVoix':
        e.ligne(`lireAVoixHaute(${this.v.enTexte(a.texte)})`);
        return;
      case 'parlerAgent': {
        const reponse = this.variable(a.variable);
        if (!reponse) return this.hote.refuser(this.hote.ligne, `« dans ${a.variable} » : cette variable est inconnue ici`);
        if (a.appareil) return this.parlerAgentAppareil(e, a, c, reponse.code);
        e.ligne(`${reponse.code} = ""`);
        const appel = `Serveur.commun.parlerAgent(${chaineSwift(a.route)}, agent: ${chaineSwift(a.agent)}, message: ${this.v.texte(a.message)}) { ${reponse.code} = $0 }`;
        e.ligne(c.essai ? `try await ${appel.replace('parlerAgent(', 'parlerAgentOuEchouer(')}` : `await ${appel}`);
        return;
      }
      case 'activationNotifications':
        e.ligne('await activerNotifications()');
        return;
      case 'enregistrerAudio':
      case 'enregistrerVideo':
      case 'scannerDocument':
      case 'recadrerPhoto': {
        const cible = this.variable(a.variable);
        const phrase = { enregistrerAudio: `enregistrer audio dans ${a.variable}`, enregistrerVideo: `enregistrer video dans ${a.variable}`, scannerDocument: `scanner document dans ${a.variable}`, recadrerPhoto: `recadrer ${a.variable}` }[a.type];
        if (!cible) return this.hote.refuser(this.hote.ligne, `« ${phrase} » : cette variable est inconnue ici`);
        if (cible.type.genre === 'liste') return this.hote.refuser(this.hote.ligne, `« ${phrase} » : cette variable contient plusieurs fichiers`);
        const appel = { enregistrerAudio: a.type === 'enregistrerAudio' && a.sansFenetre ? 'EnregistrementHumalis.commun.enregistrer()' : 'enregistrerMedia("audio")', enregistrerVideo: 'enregistrerMedia("video")', scannerDocument: 'scannerDocument()', recadrerPhoto: `recadrerPhoto(${cible.code})` }[a.type];
        e.bloc(`if let humalisMedia = await ${appel} {`, () => e.ligne(`${cible.code} = humalisMedia`));
        return;
      }
      case 'prisePhoto': {
        const cible = this.variable(a.variable);
        if (!cible) return this.hote.refuser(this.hote.ligne, `« photo dans ${a.variable} » : cette variable est inconnue ici`);
        e.bloc('if let humalisPhoto = await prendrePhoto() {', () => e.ligne(`${cible.code} = humalisPhoto`));
        return;
      }
      case 'localisation': {
        const cible = this.variable(a.variable);
        if (!cible) return this.hote.refuser(this.hote.ligne, `« position dans ${a.variable} » : cette variable est inconnue ici`);
        e.bloc('if let humalisLieu = await lirePosition() {', () => e.ligne(`${cible.code} = ${this.v.types.swift(cible.type)}(latitude: humalisLieu.latitude, longitude: humalisLieu.longitude, precision: humalisLieu.precision)`));
        return;
      }
      case 'scanCode': {
        const cible = this.variable(a.variable);
        if (!cible) return this.hote.refuser(this.hote.ligne, `« scanner code dans ${a.variable} » : cette variable est inconnue ici`);
        e.bloc('if let humalisCode = await scannerCode() {', () => e.ligne(`${cible.code} = humalisCode`));
        return;
      }
      case 'verificationIdentite':
        e.ligne('if await verifierIdentite() {');
        e.indenter(() => this.dansBranche(e, a.alors, c, vars));
        if (a.sinon.length > 0) {
          e.ligne('} else {');
          e.indenter(() => this.dansBranche(e, a.sinon, c, vars));
        }
        e.ligne('}');
        return;
      case 'gesteReunion':
        e.ligne(a.valeur ? `await Reunion.commun.rejoindre(${this.v.texte(a.valeur)})` : `await Reunion.commun.${a.geste}()`);
        return;
      case 'vibration':
        e.ligne('vibrer()');
        return;
      case 'nombreIcone':
        e.ligne(`nombreSurIcone(${this.v.nombre(a.valeur)})`);
        return;
      case 'changementRole': {
        const envoi = `["role": ValeurHumalis(${this.v.texte(a.role)})]`;
        const appel = `"/auth/comptes/:id/role", methode: "POST", envoi: ${envoi}, id: ${this.identifiant(a.cible)}`;
        if (c.essai) e.ligne(`try await Serveur.commun.appelSansReponse(${appel})`);
        else e.ligne(`_ = await Serveur.commun.appelReussi(${appel})`);
        return;
      }
      case 'changementCompte': {
        const paires = a.champs.map((ch) => `${chaineSwift(cleJson(ch.champ))}: ${enValeurSwift(this.x(ch.valeur).code)}`);
        const appel = `"/auth/comptes/:id/champs", methode: "POST", envoi: [${paires.length ? paires.join(', ') : ':'}], id: ${this.identifiant(a.cible)}`;
        if (c.essai) e.ligne(`try await Serveur.commun.appelSansReponse(${appel})`);
        else e.ligne(`_ = await Serveur.commun.appelReussi(${appel})`);
        return;
      }
      // « commencer activite "livraison" » : ActivityKit (voir formes.ts).
      case 'activite':
        e.ligne(`await ActivitesHumalis.${a.mode}(${chaineSwift(a.nom)})`);
        return;
      // « dire » : la réponse de Siri dans une commande vocale, la voix de l'appareil ailleurs.
      case 'dire':
        e.ligne(`Voix.dire(${this.v.texte(a.texte)})`);
        return;
      // Les clés d'accès et la double authentification : voir donnees-comptes.ts.
      case 'signatureDefi': {
        const cible = this.variable(a.resultat);
        if (!cible) return;
        const options = `ValeurHumalis(${this.x(a.options).code})`;
        const ecrire = (lu: string) => `${cible.code} = ${this.v.vers({ code: lu, type: INCONNU_SWIFT, opt: false }, cible.type)}`;
        if (c.essai) e.ligne(ecrire(`try await CompteSecuriseHumalis.signerDefi(${options})`));
        else {
          const n = `signee${++this.numero}`;
          e.ligne(`guard let ${n} = await CompteSecuriseHumalis.signerDefiOuDire(${options}) else { ${sortie(c)} }`);
          e.ligne(ecrire(n));
        }
        return;
      }
      case 'accordGoogle': {
        const cible = this.variable(a.resultat);
        if (!cible) return;
        const ecrire = (lu: string) => `${cible.code} = ${this.v.vers({ code: lu, type: INCONNU_SWIFT, opt: false }, cible.type)}`;
        const identifiant = a.identifiant ? `identifiant: ${this.v.enTexte(a.identifiant)}` : '';
        if (c.essai) e.ligne(ecrire(`try await Session.commun.accordGoogle(${identifiant})`));
        else {
          const n = `accord${++this.numero}`;
          e.ligne(`guard let ${n} = await Session.commun.accordGoogleOuDire(${identifiant}) else { ${sortie(c)} }`);
          e.ligne(ecrire(n));
        }
        return;
      }
      case 'compteSecurise': {
        const appel = `CompteSecuriseHumalis.${a.quoi === 'connexionCle' ? 'seConnecterParCle' : a.quoi === 'ajoutCle' ? 'ajouterCle' : 'activer'}()`;
        // Une fenêtre fermée n'est pas une erreur : la suite ne s'exécute simplement pas.
        if (c.essai) e.ligne(`guard try await ${appel} else { return }`);
        else e.ligne(`guard await CompteSecuriseHumalis.sinonDire({ try await ${appel} }) else { ${sortie(c)} }`);
        return;
      }
      case 'note': {
        // « noter … » : HumalisNotes ne fait rien en Release, et ne calcule même pas les valeurs (@autoclosure).
        // « journal … » : HumalisJournal écrit dans Console.app, aussi en Release (Journal.swift).
        const valeurs = a.valeurs.map((v) => `(${chaineSwift(v.libelle)}, ${this.x(v.valeur).code} as Any?, ${v.titre ? 'true' : 'false'})`);
        if (a.niveau) e.ligne(`HumalisJournal.ecrire(.${a.niveau}, ${chaineSwift(lieuNote(a.ligne))}, [${valeurs.join(', ')}])`);
        else e.ligne(`HumalisNotes.noter(${chaineSwift(lieuNote(a.ligne))}, [${valeurs.join(', ')}])`);
        return;
      }
      // « journal a partir de … » : le bloc programme seulement (refusé ailleurs par l'analyse).
      case 'reglageJournal':
        return;
      case 'fichier':
      case 'quitter':
        // L'analyse les refuse hors du bloc « programme : », qui n'a pas d'application.
        return this.hote.refuser(this.hote.ligne, '« lire le fichier », « ecrire … dans le fichier » et « quitter » s\'écrivent dans un programme (--cible programme)');
      case 'produire': {
        const valeur = this.v.expr(a.valeur, this.hote.retourSuite);
        const convertie = this.hote.retourSuite ? this.v.vers(valeur, this.hote.retourSuite) : valeur.code;
        e.ligne(`try produireHumalis(${convertie})`);
        return;
      }
      case 'parallele': {
        // « pour chaque i … sur la carte graphique » : le noyau Metal, puis les listes écrites (Humalis/CarteGraphique.swift).
        const n = ++this.numero;
        const source = ecrireNoyau('msl', a.noyau, a.corps, a.variable, a.noyau.definitions ?? []).code;
        const lire = (nom: string) => this.v.listePresente({ type: 'variable', nom }).code;
        e.bloc('do {', () => {
          a.noyau.listes.forEach((l, k) => e.ligne(`let l${n}_${k} = CarteGraphiqueHumalis.simple(${lire(l.nom)})`));
          e.ligne(`let debut${n} = (${this.v.nombre(a.debut)}).rounded(.towardZero)`);
          e.ligne(`let tours${n} = max(0, Int((${this.v.nombre(a.fin)}).rounded(.towardZero) - debut${n}) + 1)`);
          const scalaires = a.noyau.scalaires.map((s) => {
            const lu = this.v.expr({ type: 'variable', nom: s.nom });
            return s.genre === 'booleen' ? `Float(${this.v.vers(lu, BOOLEEN)} ? 1 : 0)` : `Float(${this.v.vers(lu, NOMBRE)})`;
          });
          const p = [`Float(debut${n})`, `Float(tours${n})`, ...a.noyau.listes.map((_, k) => `Float(l${n}_${k}.count)`), ...scalaires];
          e.ligne(`let r${n} = ${this.v.leve(`await CarteGraphiqueHumalis.noyau(${chaineSwift(source)}, [${p.join(', ')}], [${a.noyau.listes.map((_, k) => `l${n}_${k}`).join(', ')}], tours: tours${n})`)}`);
          a.noyau.listes.forEach((l, k) => {
            if (!l.ecrite) return;
            const lieu = this.v.portee.variables.get(l.nom);
            const type = lieu?.type;
            const valeur = type?.genre === 'liste' && type.de.genre === 'nombre' ? `CarteGraphiqueHumalis.doubles(r${n}[${k}])` : type?.genre === 'liste' ? `CarteGraphiqueHumalis.valeurs(r${n}[${k}])` : `ValeurHumalis.liste(CarteGraphiqueHumalis.valeurs(r${n}[${k}]))`;
            e.ligne(`${lieu?.code ?? nomSwift(l.nom)} = ${valeur}`);
          });
        });
        return;
      }
      case 'son': {
        // Les sons d'un jeu (Humalis/Jeux.swift) : un fichier recopié, ou une adresse.
        if (a.operation === 'arreterMusique') {
          e.ligne('JeuHumalis.arreterMusique()');
          return;
        }
        if (a.operation === 'vibrer') {
          e.ligne(`JeuHumalis.vibrer(${a.duree ? this.hote.valeurs.nombre(a.duree) : '0.2'}, ${a.manette ?? 1})`);
          return;
        }
        if (a.operation === 'tourner') {
          e.ligne(`Camera3dHumalis.tourner(${a.angle ? this.hote.valeurs.nombre(a.angle) : '0'})`);
          return;
        }
        if (a.valeur) {
          e.ligne(`LecteurMediaSource.jouer(${this.hote.valeurs.enTexte(a.valeur)}${a.volume ? `, volume: ${this.hote.valeurs.nombre(a.volume)}` : ''})`);
          return;
        }
        const fichier = a.fichier ?? '';
        const local = !/^([a-z][a-z0-9+.-]*:|\/)/i.test(fichier.trim());
        const source = local && this.hote.ressource ? `.locale(${chaineSwift(this.hote.ressource(fichier))})` : `.adresse(${chaineSwift(fichier)})`;
        const volume = a.volume ? `, volume: ${this.hote.valeurs.nombre(a.volume)}` : '';
        const depuis = a.depuis ? `, depuis: ${this.hote.valeurs.boiteJeu(this.hote.valeurs.expr(a.depuis))}` : '';
        e.ligne(a.operation === 'son' ? `JeuHumalis.jouerSon(${source}${volume}${depuis})` : `JeuHumalis.jouerMusique(${source}, boucle: ${a.boucle ? 'true' : 'false'}${volume})`);
        return;
      }
      case 'physique': {
        // La physique (Humalis/Physique.swift) : le pas, pousser, une force, conduire, deplacer un personnage.
        this.hote.valeurs.portee.besoins.add('jeux');
        if (a.operation === 'avancer') {
          e.ligne('PhysiqueHumalis.avancer()');
          return;
        }
        const place = this.hote.valeurs.place3d(this.hote.valeurs.expr(a.objet!));
        const n = (v: Valeur | undefined) => (v ? this.hote.valeurs.nombre(v) : '0');
        const vecteur = (a.vecteur ?? []).map((v) => n(v)).join(', ');
        if (a.operation === 'conduire') e.ligne(`PhysiqueHumalis.conduire(${place}, ${n(a.acceleration)}, ${n(a.direction)}, ${n(a.frein)})`);
        else e.ligne(`PhysiqueHumalis.${a.operation === 'pousser' ? 'pousser' : a.operation === 'force' ? 'force' : 'deplacer'}(${place}, ${vecteur})`);
        return;
      }
      case 'enregistrerImage': {
        e.ligne(`try VisionHumalis.enregistrer(${this.v.expr(a.image).code}, chemin: ${this.v.texte(a.chemin)})`);
        return;
      }
      case 'etalonnerCamera': {
        const appel = `try VisionHumalis.etalonner(${this.v.expr(a.images).code}, colonnes: Int(${this.v.nombre(a.colonnes)}), lignes: Int(${this.v.nombre(a.lignes)}), tailleCase: ${this.v.nombre(a.tailleCase)})`;
        const cible = this.variable(a.variable);
        if (cible) {
          e.ligne(`${cible.code} = ${appel}`);
        } else {
          const nom = nomSwift(a.variable);
          e.ligne(`var ${nom}: ValeurHumalis = ${appel}`);
          this.v.portee.variables.set(a.variable, { code: nom, type: { genre: 'inconnu' }, opt: false });
        }
        return;
      }
      case 'recommencerSimulation':
        // La simulation tourne seulement dans une page web : la commande la refuse avant (simulation-page.ts).
        return;
      case 'jouerSequence':
        e.ligne(`Sequence3dHumalis.jouer(${chaineSwift(a.nom)})`);
        return;
      case 'fichierColle': {
        const cible = this.variable(a.variable);
        if (!cible) return this.hote.refuser(this.hote.ligne, `« colle un fichier dans … dans ${a.variable} » : cette variable est inconnue ici`);
        e.bloc('if let humalisColle = CollageHumalis.fichier {', () => e.ligne(`${cible.code} = humalisColle`));
        return;
      }
      case 'photoEcran': {
        // « hors ligne » vers une source : l'écran d'avant, pour garder ce que l'événement change (EnvoisSources.swift).
        const photo = `ecran${a.numero}`;
        if (!a.encore) e.ligne(`var ${photo} = PhotoHumalis()`);
        this.photos.set(a.numero, [...new Map([...(this.photos.get(a.numero) ?? []), ...a.variables].map((v) => [v.repere, v])).values()]);
        for (const v of a.variables) {
          const lue = this.variable(v.nom);
          if (lue) e.ligne(`${photo}.prendre(${chaineSwift(v.repere)}, ${lue.code})`);
        }
        return;
      }
      default: {
        // Une action ajoutée au langage doit être traitée ici : sinon le compilateur TypeScript s'arrête.
        const oubliee: never = a;
        void oubliee;
      }
    }
  }

  private voix(e: Ecrivain, a: ActionVoixRI, c: Cadre): void {
    switch (a.operation) {
      // « dicter dans champ "Message" » (Humalis/Dictee.swift) : la suite de l'événement attend la fin de la dictée.
      case 'dicter': {
        const variable = a.variable !== undefined ? this.variable(a.variable) : undefined;
        const cible = a.champ !== undefined ? this.v.portee.champs.get(a.champ)?.variable : variable?.code;
        if (!cible) return this.hote.refuser(this.hote.ligne, `« dicter dans ${a.variable ?? 'champ'} » : cette variable est inconnue ici`);
        const langue = a.suitLaLangue ? 'Configuration.langueEnvoyee' : chaineSwift(a.langue);
        const occupe = a.apresConversation ? ', occupe: ConversationHumalis.commune.active' : '';
        const appel = (nom: string) => `DicteeHumalis.commune.${nom}(langue: ${langue}${a.enLigne ? ', enLigne: true' : ''}${occupe}, lire: { ${variable?.opt ? `${cible} ?? ""` : cible} }, ecrire: { ${cible} = $0 })`;
        e.ligne(c.essai ? `try await ${appel('dicterOuEchouer')}` : `guard await ${appel('dicter')} else { ${sortie(c)} }`);
        return;
      }
      case 'parler': {
        const cible = this.variable(a.variable);
        if (!cible) return this.hote.refuser(this.hote.ligne, `« dans ${a.variable} » : cette variable est inconnue ici`);
        const parametre = (v: Valeur) => {
          const lue = this.v.expr(v);
          return lue.type.genre === 'texte' && !lue.opt ? lue.code : `parametreDe(${lue.code})`;
        };
        const fiche: Expr = { code: 'fiche', type: { genre: 'inconnu' }, opt: false };
        e.bloc(`ConversationHumalis.commune.parler(Sources.${nomSwift(a.source)}, ${this.adresse(a)}, [${a.parametres.map((p) => `(${chaineSwift(p.cle)}, ${parametre(p.valeur)})`).join(', ')}]${a.partout ? ', partout: true' : ''}${a.activite ? `, activite: (debut: { Task { await ActivitesHumalis.commencer(${chaineSwift(a.activite)}, discret: true) } }, fin: { Task { await ActivitesHumalis.terminer(${chaineSwift(a.activite)}) } })` : ''}) { fiche in`, () => {
          e.ligne(`${cible.code} = ${this.v.vers(fiche, cible.type)}`);
        });
        return;
      }
      case 'ecrire':
        e.ligne(`ConversationHumalis.commune.ecrire(${this.v.texte(a.texte)})`);
        return;
      case 'arreterDictee':
        e.ligne(a.attendre ? 'await DicteeHumalis.commune.finir()' : 'DicteeHumalis.commune.arreter()');
        return;
      case 'basDuFil':
        e.ligne(`FilsHumalis.communs.fil(${chaineSwift(a.fil)}).allerEnBas()`);
        return;
      default:
        e.ligne({ raccrocher: 'ConversationHumalis.commune.raccrocher()', couperMicro: 'ConversationHumalis.commune.couperMicro()', activerMicro: 'ConversationHumalis.commune.activerMicro()', couperParole: 'ConversationHumalis.commune.couperParole()', arreterSons: 'SonsHumalis.communs.arreter()', arreterEnregistrement: 'EnregistrementHumalis.commun.arreter()', annulerEnregistrement: 'EnregistrementHumalis.commun.jeter()', arreterReponse: 'ReponsesOuvertesHumalis.arreterTout()' }[a.operation]);
    }
  }

  /** Le mot de passe est lu, puis effacé de son champ dès l'envoi : il n'est gardé nulle part. */
  private motDePasse(e: Ecrivain, valeur: Valeur): string {
    const code = this.v.texte(valeur);
    if (valeur.type !== 'champ') return code;
    const champ = this.v.portee.champs.get(valeur.id);
    if (!champ) return code;
    const copie = `motDePasse${++this.numero}`;
    e.ligne(`let ${copie} = ${champ.variable}`);
    e.ligne(`${champ.variable} = ""`);
    return copie;
  }

  /** Une action sur le compte : refusée, un message s'affiche (ou « si erreur » la reçoit) et la suite s'arrête. */
  private compte(e: Ecrivain, c: Cadre, appel: string): void {
    if (c.essai) e.ligne(`try await Session.commun.${appel}`);
    else e.ligne(`guard await Session.commun.afficherSiRefus({ try await Session.commun.${appel} }) else { ${sortie(c)} }`);
  }

  /** Un outil qui peut échouer, seul sur sa ligne : « try …Essai » là où l'erreur est rattrapée ou transmise. */
  private outilEnAction(nom: string, args: string): string {
    return this.v.peutLever ? `try ${nom}Essai(${args})` : `${nom}(${args})`;
  }

  private retour(valeur: Valeur): string {
    const e = this.x(valeur);
    // Une fonction qui rend toujours une valeur : l'absence y devient une valeur vide.
    const fonction = this.hote.nomFonction === undefined ? undefined : this.v.portee.fonctions.get(this.hote.nomFonction);
    const facultative = fonction?.opt ?? true;
    // « rend commande ou rien », la variable rendue étant partie de « rien » : elle prend le type annoncé.
    const type = fonction && fonction.retour.genre !== 'inconnu' && e.type.genre === 'inconnu' && !this.hote.retourSouple ? fonction.retour : e.type;
    return facultative ? this.v.versOpt(e, type) : this.v.vers(e, type);
  }

  private affectation(e: Ecrivain, a: Extract<Action, { type: 'affectation' }>): void {
    const cible = this.variable(a.nom);
    if (!cible) return this.hote.refuser(this.hote.ligne, `« changer ${a.nom} » : cette variable est inconnue ici`);
    // « changer element i de l par v » : la liste change à cette position (hors de la liste, l'application s'arrête en le disant).
    // « changer valeur de cle dans d par v » : un dictionnaire, valeur souple (bibliotheque.swift).
    if (a.cle) {
      if (cible.type.genre !== 'inconnu' || cible.opt) return this.hote.refuser(this.hote.ligne, `« changer valeur de … dans ${a.nom} » : cette variable n'est pas un dictionnaire`);
      if (a.retraitCle) e.ligne(this.outilEnAction('retirerCleHumalis', `&${cible.code}, ${this.v.vers(this.x(a.cle), { genre: 'inconnu' })}`));
      else e.ligne(this.outilEnAction('changerValeurHumalis', `&${cible.code}, ${this.v.vers(this.x(a.cle), { genre: 'inconnu' })}, ${this.v.vers(this.x(a.valeur), { genre: 'inconnu' })}`));
      return;
    }
    if (a.position) {
      // Une valeur souple (un paramètre que rien n'appelle avec une liste typée) : la variante de bibliotheque.swift.
      if (cible.type.genre === 'inconnu' && !cible.opt) {
        e.ligne(this.outilEnAction('changerElementHumalis', `&${cible.code}, ${this.v.nombre(a.position)}, ${this.v.vers(this.x(a.valeur), { genre: 'inconnu' })}`));
        return;
      }
      if (cible.type.genre !== 'liste') return this.hote.refuser(this.hote.ligne, `« changer element … de ${a.nom} » : cette variable n'est pas une liste connue`);
      const de = cible.type.de;
      const changer = (code: string): string => this.outilEnAction('changerElementHumalis', `&${code}, ${this.v.nombre(a.position!)}, ${this.v.vers(this.x(a.valeur, de), de)}`);
      // Une liste dans une fiche qui commence à rien (« compte.profil.equipes ») : sans la fiche, il n'y a rien à changer.
      if (cible.opt) e.bloc(`if ${cible.code} != nil {`, () => e.ligne(changer(`${cible.code}!`)));
      else e.ligne(changer(cible.code));
      return;
    }
    if (!a.champs?.length) {
      const valeur = this.x(a.valeur, cible.type);
      // « changer note par rien » : la variable peut ne plus avoir de valeur.
      if (valeur.code === 'nil') this.v.types.riens.noter(cible.origine);
      const code = cible.opt ? this.v.versRien(valeur, cible.type) : this.v.vers(valeur, cible.type);
      // « changer x par x » ne change rien, et Swift refuse d'affecter une variable à elle-même.
      if (code !== cible.code) e.ligne(`${cible.code} = ${code}`);
      return;
    }
    let lue: Expr = cible;
    for (const champ of a.champs) lue = this.v.lireChamp(lue, champ);
    const valeur = this.x(a.valeur, lue.type);
    if (cible.type.genre === 'inconnu') {
      e.ligne(`${cible.code}${cible.opt ? '?' : ''}${a.champs.map((c) => `[${chaineSwift(cleJson(c))}]`).join('')} = ${this.v.vers(valeur, { genre: 'inconnu' })}`);
      return;
    }
    // « changer accueil.phrase par rien » : le champ lui-même peut ne plus avoir de valeur (`chaine` : seul un maillon d'avant manque).
    if (valeur.code === 'nil') this.v.types.riens.noter(lue.origine);
    const code = lue.opt && !lue.chaine ? this.v.versRien(valeur, lue.type) : this.v.vers(valeur, lue.type);
    if (code !== lue.code) e.ligne(`${lue.code} = ${code}`);
  }

  private selon(e: Ecrivain, a: Extract<Action, { type: 'selon' }>, c: Cadre, vars: Set<string>): void {
    const valeur = this.x(a.valeur);
    const nom = `valeurSelon${++this.numero}`;
    e.ligne(`let ${nom} = ${valeur.code}`);
    const lue: Expr = { code: nom, type: valeur.type, opt: valeur.opt };
    a.cas.forEach((cas, i) => {
      const test = cas.valeurs.map((v) => `${nom} == ${this.v.versOpt(this.x(v, lue.type), lue.type)}`).join(' || ');
      e.ligne(`${i === 0 ? '' : '} else '}if ${test} {`);
      e.indenter(() => this.dansBranche(e, cas.corps, c, vars));
    });
    if (a.sinon.length > 0) {
      e.ligne(a.cas.length > 0 ? '} else {' : 'do {');
      e.indenter(() => this.dansBranche(e, a.sinon, c, vars));
    }
    if (a.cas.length > 0 || a.sinon.length > 0) e.ligne('}');
  }

  private essayer(e: Ecrivain, a: Extract<Action, { type: 'essayer' }>, c: Cadre, vars: Set<string>): void {
    e.ligne('do {');
    // Dans le « do », un appel qui peut échouer (« refuser ») s'écrit « try » : « catch » le reçoit.
    const leveAvant = this.v.peutLever;
    this.v.peutLever = true;
    e.indenter(() => this.dansBranche(e, a.corps, a.implicite ? c : { ...c, essai: true }, vars));
    this.v.peutLever = leveAvant;
    // Swift refuse un « catch » que rien ne peut atteindre : un corps sans appel au serveur ni « refuser » ne lève rien.
    const leve = actionsQuiLevent(a.corps, (nom) => this.v.portee.fonctions.get(nom)?.leve === true);
    if (!leve && !/^\s*(try|.*\btry await\b)/m.test(this.dernierCorps(a.corps))) e.indenter(() => e.ligne('if false { throw ErreurHumalis.refus("") }'));
    // La personne a fermé la fenêtre du code : ce n'est pas une erreur à traiter.
    if (!a.implicite && contient(a.corps, ['connexion'])) {
      e.ligne('} catch ErreurHumalis.annulee {');
      e.indenter(() => e.ligne('return'));
    }
    e.ligne('} catch {');
    const avant = this.v.portee.variables.get('raison');
    this.v.portee.variables.set('raison', { code: 'raison', type: TEXTE, opt: false });
    e.indenter(() => {
      // Ce n'est pas une panne : il n'y a rien à dire.
      this.siQuittee(e, c);
      e.ligne('let raison = raisonDe(error)');
      // « erreur.statut » : écrit seulement si « si erreur » le lit.
      if (litLeStatut(a.siErreur)) {
        this.v.portee.variables.set(STATUT_DE_L_ERREUR, { code: 'statutErreur', type: { genre: 'nombre' }, opt: true });
        e.ligne('let statutErreur: Double? = statutDe(error)');
      }
      if (a.siErreur.length === 0) e.ligne('_ = raison');
      // Dans un formulaire, la suite s'exécute, mais les champs restent remplis pour corriger.
      if (c.formulaire) e.ligne('garder.refuse = true');
      this.dansBranche(e, a.siErreur, c, vars);
      if (a.implicite) e.ligne(sortie(c));
    });
    this.v.portee.variables.delete(STATUT_DE_L_ERREUR);
    if (avant) this.v.portee.variables.set('raison', avant);
    else this.v.portee.variables.delete('raison');
    e.ligne('}');
  }

  /** Vrai si le corps fait un appel qui peut échouer : on écrit donc « try ». */
  private dernierCorps(actions: Action[]): string {
    return contient(actions, ['requete', 'suppression', 'modification', 'connexion', 'ouvertureSession', 'connexionGoogle', 'connexionApple', 'compteSecurise', 'changementMotDePasse', 'suppressionCompte', 'creationCompte', 'confirmationAdresse', 'invitation', 'demandeLienMotDePasse', 'choixMotDePasse', 'envoiFichier', 'telechargementBon', 'telechargementSource']) ? 'try await' : '';
  }

  private message(e: Ecrivain, a: Extract<Action, { type: 'message' }>, c: Cadre): void {
    const reglages = [
      ...(a.duree ? [`duree: ${this.v.nombre(a.duree)}`] : []),
      ...(a.persistant ? ['persistant: true'] : []),
    ];
    const appel = `Messages.commun.afficher(${this.v.enTexte(a.texte)}, .${a.genre}`;
    if (!a.action) {
      e.ligne(`${appel}${reglages.length ? `, ${reglages.join(', ')}` : ''})`);
      return;
    }
    const bouton = a.action;
    e.bloc(`${appel}${reglages.length ? `, ${reglages.join(', ')}` : ''}, action: ActionMessage(libelle: ${chaineSwift(bouton.libelle)}) {`, () => this.dansBranche(e, bouton.actions, { ...c, essai: false, formulaire: false, minuterie: false, ensemble: undefined }, modifies(bouton.actions)), '})');
  }

  private minuterie(e: Ecrivain, a: Extract<Action, { type: 'minuterie' }>, vars: Set<string>): void {
    const tantQue = a.tantQue ? `, tantQue: { ${this.v.condition(a.tantQue)} }` : '';
    const mode = a.mode === 'toutes' ? 'toutes' : 'apres';
    e.bloc(`planificateur.${mode}(${this.v.nombre(a.millisecondes)}, place: placeHumalis${tantQue}) { arreter in`, () => {
      e.ligne('_ = arreter');
      this.dansBranche(e, a.corps, { essai: false, formulaire: false, minuterie: true, fonction: false }, vars);
    });
  }

  private partage(e: Ecrivain, a: Extract<Action, { type: 'partage' }>): void {
    const lien = a.lien && 'externe' in a.lien ? chaineSwift(a.lien.externe) : a.lien ? `Routeur.adressePublique(${chaineSwift(a.lien.ecran)})` : 'nil';
    e.ligne(`partager(texte: ${this.v.enTexte(a.texte)}, titre: ${a.titre ? this.v.enTexte(a.titre) : 'nil'}, adresse: ${lien})`);
  }

  // ─── Navigation ──────────────────────────────────────────────────────────

  /** `Route.produit(id: p.id)` : la route d'une page, avec ses valeurs. */
  route(page: string, args?: ArgumentsPage): string {
    const info = this.hote.pages.get(page);
    if (!info) {
      this.hote.refuser(this.hote.ligne, `le lien vers la page « ${page} », qui n'existe pas dans ce programme`);
      return '.introuvable';
    }
    const valeurs = [
      ...info.parametres.map((p) => {
        const donne = args?.find((a) => a.nom === p || cleJson(a.nom) === cleJson(p));
        return `${nomSwift(p)}: ${donne ? this.v.enTexte(donne.valeur) : '""'}`;
      }),
      ...info.filtres.flatMap((f) => {
        const donne = args?.find((a) => a.nom === f.nom);
        if (!donne) return [];
        const type = f.nombre ? NOMBRE : TEXTE;
        return [`${nomSwift(f.nom)}: ${this.v.versOpt(this.x(donne.valeur, type), type)}`];
      }),
    ];
    return `.${nomRoute(page)}${valeurs.length || info.filtres.length ? `(${valeurs.join(', ')})` : ''}`;
  }

  /** L'instruction qui va vers une cible écrite (« produit », « carte#desserts », « https://… »). */
  allerVers(cible: string, args?: ArgumentsPage, continuer = false): string {
    const lue = lireCible(cible);
    if (lue.externe) return `ouvrirExterne(${chaineSwift(cible)})`;
    const ancre = lue.ancre !== undefined ? `ancre: ${chaineSwift(lue.ancre)}` : '';
    if (!lue.page) return `Routeur.commun.ancre = ${chaineSwift(lue.ancre ?? '')}`;
    if (continuer) return `Routeur.commun.continuer(sinon: ${this.route(lue.page, args)})`;
    return `Routeur.commun.aller(${this.route(lue.page, args)}${ancre ? `, ${ancre}` : ''})`;
  }

  private navigation(e: Ecrivain, a: Extract<Action, { type: 'navigation' }>): void {
    const page = a.ecran.type === 'texte' && !a.ecran.versions && a.ecran.parties.every((p) => 'texte' in p) ? a.ecran.parties.map((p) => ('texte' in p ? p.texte : '')).join('') : undefined;
    if (page === undefined) {
      e.ligne(`Routeur.commun.allerVers(${this.v.enTexte(a.ecran)})`);
      return;
    }
    e.ligne(this.allerVers(page, a.arguments, a.continuer));
  }

  // ─── Serveur ─────────────────────────────────────────────────────────────

  /** `["email": ValeurHumalis(champEmail)]` : les données envoyées. */
  private donnees(valeurs: Valeur[], cles: (string | undefined)[] | undefined, versLeServeur: boolean): string {
    if (valeurs.length === 0) return '[:]';
    const paires = valeurs.map((v, i) => {
      const ecrite = cles?.[i];
      const cle = ecrite !== undefined ? (versLeServeur && /^[A-Za-z_]\w*$/.test(ecrite) ? cleJson(ecrite) : ecrite) : v.type === 'champ' ? (this.cles.get(v.id) ?? v.id) : v.type === 'variable' ? cleJson(v.nom) : v.type === 'champDonnee' ? cleJson(v.champ) : 'valeur';
      const code = this.x(v);
      return `${chaineSwift(cle)}: ${enValeurSwift(code.code)}`;
    });
    return `[${paires.join(', ')}]`;
  }

  private identifiant(objet: Valeur): string {
    return this.v.vers(this.v.lireChamp(this.x(objet), 'id'), TEXTE);
  }

  /** L'adresse d'un appel : un texte, ou ses morceaux et ses valeurs (« organisations/{organisation}/problemes »). */
  private adresse(a: { adresse: string; morceaux?: MorceauAdresseRI[] }): string {
    if (!a.morceaux) return chaineSwift(a.adresse);
    const { textes, valeurs } = decouperAdresse(a.morceaux);
    return `adresseAvec([${textes.map(chaineSwift).join(', ')}], ${valeurs.map((v) => `morceauDe(${this.v.expr(v).code})`).join(', ')})`;
  }

  /** « … et recevoir chaque evenement : » : le bloc se joue à chaque fiche ; la page ferme la réponse en partant. */
  private recevoirChaque(e: Ecrivain, a: Extract<Action, { type: 'requete' }>, c: Cadre): void {
    const type = a.recu!.type.genre === 'inconnu' ? INCONNU_SWIFT : a.recu!.type;
    const nom = nomSwift(a.recu!.nom);
    const filtres = (a.filtrant ?? []).map((f) => { const lue = this.v.expr(f.valeur); return `(${chaineSwift(f.cle)}, ${lue.type.genre === 'texte' && !lue.opt ? lue.code : `parametreDe(${lue.code})`})`; });
    const reglages = `${this.adresse(a)}, comme: ${this.v.types.swift(type, false)}.self, envoi: ${this.donnees(a.donnees, a.cles, false)}, source: Sources.${nomSwift(a.source!)}${filtres.length ? `, filtres: [${filtres.join(', ')}]` : ''}, page: suites.a(placeHumalis)`;
    const n = ++this.numero, corps = a.corps!, recu = `reception${n}`, refus = `refus${n}`;
    // Hors de « essayer », un envoi refusé dans le bloc arrête l'événement : la réponse se ferme, la suite n'est pas jouée.
    const bloc = new Ecrivain();
    bloc.indenter(() => {
      const avant = this.v.portee.variables.get(a.recu!.nom);
      this.v.portee.variables.set(a.recu!.nom, { code: nom, type, opt: false });
      this.dansBranche(bloc, corps, { ...c, formulaire: false, minuterie: false, ensemble: c.essai ? undefined : refus }, modifies(corps));
      if (avant) this.v.portee.variables.set(a.recu!.nom, avant);
      else this.v.portee.variables.delete(a.recu!.nom);
    });
    const texte = bloc.texte().trimEnd(), arrete = texte.includes(`${refus}.refuse`);
    if (arrete) e.ligne(`let ${refus} = EnsembleHumalis()`);
    if (c.essai) e.ligne(`try await Serveur.commun.recevoirOuEchouer(${reglages}) { ${nom} in`);
    else e.ligne(`let ${recu} = await Serveur.commun.recevoir(${reglages}${arrete ? `, tantQue: { !${refus}.refuse }` : ''}) { ${nom} in`);
    if (texte) texte.split('\n').forEach((l) => e.ligne(l));
    e.ligne('}');
    if (!c.essai) e.ligne(`guard ${recu}${arrete ? `, !${refus}.refuse` : ''} else { ${sortie(c)} }`);
  }

  private requete(e: Ecrivain, a: Extract<Action, { type: 'requete' }>, c: Cadre): void {
    if (a.corps) return this.recevoirChaque(e, a, c);
    const resultat = a.resultat !== undefined ? this.variable(a.resultat) : undefined;
    if (a.resultat !== undefined && !resultat) return this.hote.refuser(this.hote.ligne, `« dans ${a.resultat} » : cette variable est inconnue ici`);
    const suivie = a.resultat !== undefined && this.hote.etatsRequetes.has(a.resultat);
    const options: string[] = [];
    if (a.mode === 'envoyer') options.push(`envoi: ${this.donnees(a.donnees, a.cles, a.source === undefined)}`);
    if (a.mode === 'lireUn') options.push(`id: ${this.v.enTexte(a.donnees[0])}`);
    if (a.source !== undefined) options.push(`source: Sources.${nomSwift(a.source)}`);
    // Un nombre part écrit pour une machine (« 1000 », pas « 1 000 ») : parametreDe.
    const parametre = (v: Valeur) => {
      const lue = this.v.expr(v);
      return lue.type.genre === 'texte' && !lue.opt ? lue.code : `parametreDe(${lue.code})`;
    };
    if (a.filtrant?.length) options.push(`filtres: [${a.filtrant.map((f) => `(${chaineSwift(f.cle)}, ${parametre(f.valeur)})`).join(', ')}]`);
    if (a.dans !== undefined) options.push(`dans: ${chaineSwift(a.dans)}`);
    if (a.rend !== undefined) options.push(`rend: ${chaineSwift(a.rend)}`);
    // « La dernière requête gagne » : pour une même variable, seule la dernière demande partie écrit la valeur et son état. Une
    // variable partagée a un seul registre pour toute l'application : la demande d'un autre composant compte aussi.
    const registre = resultat?.code.startsWith('Partage.commun.') ? 'JetonsRequetes.partages' : 'jetons';
    const jeton = `jeton${++this.jetonsEcrits}`;
    const cle = chaineSwift(a.resultat ?? '');
    const derniere = `${registre}.estDernier(${cle}, ${jeton})`;
    // La réponse s'écrit par « prendre » ; ce qu'elle demande : une autre demande qui pose la même question répond aussi bien (JetonsRequetes).
    const prise = derniere.replace('.estDernier(', '.prendre(');
    const question = a.mode === 'envoyer' ? '' : [a.source !== undefined ? chaineSwift(a.source) : undefined, this.adresse(a), a.mode === 'lireUn' ? this.v.enTexte(a.donnees[0]) : undefined, ...(a.filtrant ?? []).flatMap((f) => [chaineSwift(f.cle), this.v.expr(f.valeur).code])]
      .flatMap((q) => (q === undefined ? [] : [`, ${q}`])).join('');
    if (suivie) options.push(`suivi: { if ${derniere} { ${this.hote.nomEtatRequete(a.resultat!)} = $0 } }`);
    const fin = options.length ? `, ${options.join(', ')}` : '';
    const adresse = this.adresse(a);

    if (!resultat && a.enAttente && a.source !== undefined) {
      this.plusTard(e, a, 'POST', adresse, options.filter((o) => o.startsWith('envoi:')), c);
      return;
    }
    if (!resultat && a.enAttente) {
      this.envoiGarde(e, `${adresse}${fin}`, c);
      return;
    }
    if (!resultat) {
      if (c.essai) e.ligne(`try await Serveur.commun.appelSansReponse(${adresse}${fin})`);
      else if (a.mode === 'envoyer') e.ligne(`guard await Serveur.commun.appelReussi(${adresse}${fin}) else { ${sortie(c)} }`);
      else {
        e.ligne(`_ = await Serveur.commun.appelReussi(${adresse}${fin})`);
        this.siQuittee(e, c);
      }
      return;
    }

    const type = this.v.types.swift(resultat.type);
    // « pages gardees sur l'appareil » : la réponse se garde (LecturesGardees.swift) ; dans une page préparée d'avance, elle ne sert qu'à garder.
    if (a.garde === 'preparer') {
      const lue = `prete${++this.numero}`;
      e.bloc(`if let ${lue} = await LecturesGardees.commun.preparer(${adresse}, comme: ${type}.self${fin}) {`, () => e.ligne(`${resultat.code} = ${lue}`));
      return;
    }
    // La forme de la réponse, pour y poser ce qu'un envoi « hors ligne » a changé à l'écran.
    const pose = a.pose ? `, pose: PoseHumalis(${formeSwift(a.pose.forme)}, [${a.pose.variables.map((v) => `(${chaineSwift(v.repere)}, [${v.chemin.map(chaineSwift).join(', ')}])`).join(', ')}])` : '';
    const lecteur = a.garde ? 'LecturesGardees.commun' : 'Serveur.commun';
    const appel = c.essai ? `try await ${lecteur}.appel(${adresse}, comme: ${type}.self${pose}${fin})` : `await ${lecteur}.lire(${adresse}, comme: ${type}.self${pose}${fin}${this.hote.estHorsLigne(a.resultat!) ? ', horsLigne: true' : ''})`;
    const nom = `reponse${++this.numero}`;
    const lecture = a.mode !== 'envoyer';
    // Au chargement : ce qui est gardé tout de suite, le serveur derrière (`chargementHumalis`, posé par la page).
    const gardeeDAbord = a.garde === 'montrer' || a.garde === 'rejouer' || a.garde === 'peindre';
    const lireGardee = (): void => {
      const jetonGarde = `jeton${++this.jetonsEcrits}`, dernier = a.pose ? `(${registre}.estDernier(${cle}, ${jetonGarde}) || EnvoisDesSources.commun.relecture)` : `${registre}.estDernier(${cle}, ${jetonGarde})`, pris = dernier.replace('.estDernier(', '.prendre('), lue = `gardee${++this.numero}`;
      // Une variable écrite dans le chargement lui-même ne change plus après lui.
      const reste = this.hote.estEtat(a.resultat!) || resultat.code.startsWith('Partage.commun.');
      const plusTard = reste ? `${resultat.opt ? `, vider: { if ${dernier} { ${resultat.code} = nil } }` : ''}, plusTard: { if ${pris} { ${resultat.code} = $0 } }` : '';
      e.ligne(`let ${jetonGarde} = ${registre}.nouveau(${cle}${question})`);
      const demande = `(${chaineSwift(a.garde!)}, ${adresse}, comme: ${type}.self${pose}${fin.replaceAll(derniere, () => dernier)}${!c.essai && this.hote.estHorsLigne(a.resultat!) ? ', horsLigne: true' : ''}${plusTard})`;
      e.bloc(`if let ${lue} = ${c.essai ? 'try await chargementHumalis.lireOuEchouer' : 'await chargementHumalis.lire'}${demande}, ${pris} {`, () => e.ligne(`${resultat.code} = ${lue}`));
    };
    // Une lecture sait se rejouer : « recharger » et le bouton « Réessayer » s'en servent.
    if (lecture && (suivie || a.direct) && !c.essai) {
      const charge = `charger${this.numero}`;
      e.bloc(`let ${charge}: @MainActor () async -> Void = {`, () => {
        e.ligne(`let ${jeton} = ${registre}.nouveau(${cle}${question})`);
        // « suite » : ce qui suit chaque lecture réussie (un message arrivé, un appel), relectures en direct comprises.
        e.bloc(`if let ${nom} = ${appel}, ${prise} {`, () => {
          e.ligne(`${resultat.code} = ${nom}`);
          if (a.suite) this.suite(e, a.suite, { ...c, essai: false, formulaire: false, ensemble: undefined }, modifies(a.suite));
        });
      });
      if (suivie) e.ligne(`${this.hote.relancesDe(a.resultat!)}[${chaineSwift(a.resultat!)}] = ${charge}`);
      if (gardeeDAbord) lireGardee();
      else e.ligne(`await ${charge}()`);
      this.siQuittee(e, c);
      // « en direct » : le serveur annonce un changement, la page relit la route avec ses droits.
      if (a.direct) e.ligne(`directs.ecouter(${adresse}, place: placeHumalis, relire: ${charge})`);
      return;
    }
    if (gardeeDAbord) lireGardee();
    // Une réponse arrivée après celle d'une requête plus récente (une recherche tapée vite) ne remplace rien.
    else e.ligne(`let ${jeton} = ${registre}.nouveau(${cle}${question})`);
    if (!lecture && !c.essai) {
      // Une réponse vide n'est pas un refus : la variable garde sa valeur, et la suite s'exécute.
      const envoi = `try await Serveur.commun.appel(${adresse}, comme: ${type}.self${pose}${fin})`;
      e.ligne(`guard let ${nom} = await Serveur.commun.tenter(${suivie ? 'muet: true, ' : ''}{ ${envoi} }) else { ${sortie(c)} }`);
      e.ligne(`if let ${nom}, ${prise} { ${resultat.code} = ${nom} }`);
      return;
    }
    if (!gardeeDAbord) e.bloc(`if let ${nom} = ${appel}, ${prise} {`, () => e.ligne(`${resultat.code} = ${nom}`));
    if (!c.essai) this.siQuittee(e, c);
    // Dans « essayer », la lecture lève son erreur ; la relecture, elle, se contente de la dire.
    if (a.direct && c.essai) {
      const relire = `relire${this.numero}`;
      e.bloc(`let ${relire}: @MainActor () async -> Void = {`, () => {
        e.bloc(`if let direct = await ${lecteur}.lire(${adresse}, comme: ${type}.self${pose}${fin}) {`, () => e.ligne(`${resultat.code} = direct`));
      });
      e.ligne(`directs.ecouter(${adresse}, place: placeHumalis, relire: ${relire})`);
    }
  }

  private ecriture(e: Ecrivain, a: Extract<Action, { type: 'suppression' | 'modification' }>, c: Cadre): void {
    const source = a.source !== undefined ? `, source: Sources.${nomSwift(a.source)}` : '';
    const objet = this.x(a.objet);
    const id = a.seul ? '' : objet.opt ? `identifiant${++this.numero}` : this.identifiant(a.objet);
    const avecId = a.seul ? '' : `, id: ${id}`;
    const ecrire = () => {
      const adresse = this.adresse(a);
      const paires = (a.type === 'suppression' ? a.confirmations ?? [] : a.changements).map((ch) => `${chaineSwift(a.source === undefined ? cleJson(ch.champ) : ch.champ)}: ${enValeurSwift(this.x(ch.valeur).code)}`);
      let appel: string;
      if (a.type === 'suppression') appel = `methode: "DELETE"${paires.length ? `, envoi: [${paires.join(', ')}]` : ''}${avecId}${source}`;
      else {
        appel = `methode: ${a.remplacement ? '"PUT"' : '"PATCH"'}, envoi: [${paires.length ? paires.join(', ') : ':'}]${avecId}${source}`;
      }
      if (a.enAttente && a.source !== undefined) this.plusTard(e, a, a.type === 'suppression' ? 'DELETE' : a.remplacement ? 'PUT' : 'PATCH', adresse, [...(paires.length || a.type === 'modification' ? [`envoi: [${paires.join(', ') || ':'}]`] : []), ...(a.seul ? [] : [`id: ${id}`])], c);
      else if (a.enAttente) this.envoiGarde(e, `${adresse}, ${appel}`, c);
      else if (c.essai) e.ligne(`try await Serveur.commun.appelSansReponse(${adresse}, ${appel})`);
      else e.ligne(`guard await Serveur.commun.appelReussi(${adresse}, ${appel}) else { ${sortie(c)} }`);
    };
    if (objet.opt && !a.seul) {
      const lu = this.v.vers(this.v.lireChamp({ code: 'objet', type: objet.type, opt: false }, 'id'), TEXTE);
      e.bloc(`if let objet = ${objet.code} {`, () => {
        e.ligne(`let ${id} = ${lu}`);
        ecrire();
      });
    } else ecrire();
  }

  private readonly photos = new Map<number, { nom: string; repere: string; forme: FormeGardee }[]>();

  /** « … hors ligne » vers une source : gardé avec ce qu'il a changé à l'écran, puis envoyé. */
  private plusTard(e: Ecrivain, a: { source?: string; photo?: number }, methode: string, adresse: string, reste: string[], c: Cadre): void {
    const photo = a.photo === undefined ? [] : this.photos.get(a.photo) ?? [];
    const ecran = photo.flatMap((v) => { const lue = this.variable(v.nom); return lue ? [`(${formeSwift(v.forme)}, ${chaineSwift(v.repere)}, ecran${a.photo}[${chaineSwift(v.repere)}], ValeurHumalis(${lue.code}))`] : []; });
    const arguments_ = [`Sources.${nomSwift(a.source!)}`, chaineSwift(methode), adresse, ...reste, ...(ecran.length ? [`ecran: [${ecran.join(', ')}]`] : [])].join(', ');
    if (c.essai) e.ligne(`try await EnvoisDesSources.commun.envoyer(${arguments_})`);
    else e.ligne(`guard await EnvoisDesSources.commun.envoyerReussi(${arguments_}) else { ${sortie(c)} }`);
  }

  /** « … hors ligne » : sans réseau l'envoi attend et le geste continue ; un refus du serveur reste un refus. */
  private envoiGarde(e: Ecrivain, arguments_: string, c: Cadre): void {
    if (c.essai) e.ligne(`try await Serveur.commun.appelOuGarder(${arguments_})`);
    else e.ligne(`guard await Serveur.commun.appelReussiOuGarder(${arguments_}) else { ${sortie(c)} }`);
  }

  private optimiste(e: Ecrivain, a: Extract<Action, { type: 'optimiste' }>, c: Cadre, vars: Set<string>): void {
    const n = ++this.numero;
    const gardees = a.variables.map((nom) => ({ nom, lue: this.variable(nom) })).filter((v) => v.lue);
    for (const { nom, lue } of gardees) e.ligne(`let avant${n}${nomSwift(nom).replace(/^./, (l) => l.toUpperCase())} = ${lue!.code}`);
    e.ligne('do {');
    e.indenter(() => this.dansBranche(e, a.corps, { ...c, essai: true }, vars));
    if (!this.dernierCorps(a.corps)) e.indenter(() => e.ligne('if false { throw ErreurHumalis.refus("") }'));
    e.ligne('} catch {');
    e.indenter(() => {
      for (const { nom, lue } of gardees) e.ligne(`${lue!.code} = avant${n}${nomSwift(nom).replace(/^./, (l) => l.toUpperCase())}`);
      e.ligne('Messages.commun.afficher("L\'action n\'a pas été prise en compte : on a remis les choses comme avant.", .erreur)');
      e.ligne(sortie(c));
    });
    e.ligne('}');
  }

  private envoiFichier(e: Ecrivain, a: Extract<Action, { type: 'envoiFichier' }>, c: Cadre): void {
    const fichier = this.variable(a.variable);
    if (!fichier) return this.hote.refuser(this.hote.ligne, `« envoyer fichier ${a.variable} » : cette variable est inconnue ici`);
    const suivi = a.suivi !== undefined ? this.variable(a.suivi) : undefined;
    const resultat = a.resultat !== undefined ? this.variable(a.resultat) : undefined;
    const options = [
      // Sans source : le serveur du projet, avec la session (une route dont la donnée a un champ fichier, les pièces jointes d'une discussion).
      a.source ? `source: Sources.${nomSwift(a.source)}` : 'source: nil',
      a.corpsBrut ? 'corpsBrut: true' : `champ: ${chaineSwift(a.champ)}`,
      ...(a.methode ? [`methode: ${chaineSwift(a.methode)}`] : []),
      // Les autres champs de la fiche, dans le même formulaire, nommés comme sur le web.
      ...(a.serveurDuProjet && a.champs?.length ? [`champs: [${a.champs.map((ch) => `${chaineSwift(ch.champ)}: ${enValeurSwift(this.x(ch.valeur).code)}`).join(', ')}]`] : []),
      ...(a.source && resultat ? ['attendue: true'] : []),
      ...(suivi ? [`progression: { ${suivi.code} = $0 }`] : []),
    ].join(', ');
    const type = resultat ? this.v.types.swift(resultat.type) : 'ValeurHumalis';
    const appel = `try await Serveur.commun.televerserOuEchouer(${fichier.code}, vers: ${a.morceaux ? this.adresse(a) : chaineSwift(a.source ? a.adresse : '/' + a.adresse.replace(/^\/+/, ''))}, comme: ${type}.self, ${options})`;
    const nom = `reponse${++this.numero}`;
    if (c.essai) {
      if (resultat) e.bloc(`if let ${nom} = ${appel} {`, () => e.ligne(`${resultat.code} = ${nom}`));
      else e.ligne(`_ = ${appel}`);
      return;
    }
    // L'état « en erreur » d'une variable suivie montre déjà le message.
    e.ligne(`guard ${resultat ? `let ${nom} = ` : ''}await Serveur.commun.tenter({ ${appel} })${resultat ? '' : ' != nil'} else { ${sortie(c)} }`);
    if (resultat) e.ligne(`if let ${nom} { ${resultat.code} = ${nom} }`);
  }
}

/** Une valeur envoyée au serveur ; « [] » seul n'a pas de type en Swift. */
export function enValeurSwift(code: string): string {
  return code.trim() === '[]' ? '.liste([])' : `ValeurHumalis(${code})`;
}
