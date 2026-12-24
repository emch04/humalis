import { peutRefuser } from '../commun/valeurs-affichees.js';
import { affecterKotlin, fichierModeleKotlin, optimiserKotlin } from './optim.js';
import { symboliqueKotlin } from './symbolique.js';
import { defautsKotlin } from './salons.js';
import { estOperationPersistance } from '../../analyse/persistance.js';
import { nomDeLaCopie } from '../../ri/medias.js';
/**
 * Les valeurs et les conditions Humalis, en Kotlin. Une valeur est souple
 * (`Any?`) : un texte, un nombre, vrai ou faux, une liste ou une fiche. Les
 * fonctions de Valeurs.kt (`texte`, `nombre`, `champ`…) la lisent comme il faut.
 */
import { ecrireNoyau, noyauTransformer } from '../commun/gpu.js';
import { outilGeneraliste } from '../web/generaliste.js';
import type { PartieVariable, PartiesTexte, Test, Valeur } from '../../ri/types.js';
import { estCombine } from '../../ri/types.js';
import type { NoeudTableau } from '../../ri/tableaux.js';
import { planStatique } from '../commun/tableaux-plan.js';
import { chaineKotlin, cleJson, echapper, nomKotlin } from './noms.js';
import { repereNonLu } from '../../ri/jeux.js';
import { estEntierEcrit, estEntierNatif, genreEntier, ouParametre, signatureNative, type FonctionsConnues } from '../commun/entiers-natifs.js';

/** Ce que les valeurs d'une page peuvent lire. */
export interface Portee {
  /** Le nom Humalis d'une variable, d'un calcul ou d'un paramètre → son code Kotlin. */
  variables: Map<string, string>;
  /** L'identifiant d'un champ → la variable Kotlin de sa saisie, et sa sorte. */
  champs: Map<string, { variable: string; sorte?: 'nombre' | 'case' }>;
  /** Les fonctions écrites en haut du fichier, avec leurs paramètres et ce qu'elles rendent. */
  fonctions: FonctionsConnues;
  /** Dans une fonction : les paramètres « nombre entier » gardés tels quels, des Long en Kotlin. */
  entiers?: Set<string>;
  /** Les variables dont la page suit l'état de requête. */
  etatsRequetes: Set<string>;
  /** Les variables « avec hors ligne » : sans réseau, elles gardent leur dernière réponse, sans message. */
  horsLigne?: Set<string>;
  /** Dans une fonction : les listes qu'elle change sur place ; lues comme une valeur entière, elles sont recopiées. */
  enPlace?: Set<string>;
}

/** Les variables partagées dont l'état de requête est suivi : leur état est dans Partage, le même pour tous les composants. */
export const etatsPartages = new Set<string>();
export const nomEtatRequete = (variable: string): string => `${etatsPartages.has(variable) ? 'Partage.' : ''}etat${nomKotlin(variable).replace(/^./, (c) => c.toUpperCase())}`;
/** Où se range la relecture d'une variable (« recharger ») : la page, ou Partage pour une variable partagée. */
export const relancesDe = (variable: string): string => (etatsPartages.has(variable) ? 'Partage.relances' : 'relances');

const nombreKotlin = (n: number): string => (Number.isInteger(n) ? `${n}.0` : String(n));

export class Valeurs {
  /** Le numéro de la dernière fonction sans nom : chacune nomme ses valeurs reçues à part. */
  private anonymes = 0;

  /** Pendant l'affichage (la page, ses calculs) : une valeur qui se refuse est vide. Ailleurs, l'erreur arrive à « essayer », ou s'affiche. */
  affichage = false;
  /** Combien de valeurs, hors de l'affichage, peuvent se refuser : l'action qui en lit une hors d'« essayer » dit l'erreur sans fermer l'application. */
  refus = 0;

  /** Dans une fonction qui attend : la tâche en cours (« tacheHumalis »), passée à chaque attente. */
  tache: string | undefined;

  constructor(
    readonly portee: Portee,
    private readonly refuser: (quoi: string) => void,
  ) {}

  /** « lancer tache f(x) dans t » : les valeurs sont calculées tout de suite ; f les reçoit, avec sa tâche. */
  tacheLancee(v: { fonction: string; arguments: Valeur[]; relances: number; ligne: number }): string {
    const calculees = v.arguments.map((a, i) => `val v${i} = ${this.argument(v.fonction, i, a)}; `).join('');
    // Dans un projet qui lance des tâches, chaque fonction reçoit la tâche en cours en dernier (Fonctions.kt).
    const args = [...v.arguments.map((_, i) => `v${i}`), 'tache'];
    return `run { ${calculees}lancerTacheHumalis(${chaineKotlin(v.fonction)}, ${v.ligne}, ${v.relances}) { tache -> ${nomKotlin(v.fonction)}(${args.join(', ')}) } }`;
  }

  /** « m fois n », « transformer … avec f », « somme de … » sur la carte graphique (CarteGraphique.kt). */
  private ctxOptim() {
    return {
      x: (v: Valeur) => this.x(v),
      avecLocales: <T>(noms: { nom: string; code: string }[], f: () => T): T => {
        const avant = new Map(this.portee.variables);
        for (const n of noms) this.portee.variables.set(n.nom, n.code);
        try {
          return f();
        } finally {
          this.portee.variables.clear();
          for (const [k, val] of avant) this.portee.variables.set(k, val);
        }
      },
    };
  }

  private valeurGpu(v: Extract<Valeur, { type: 'gpu' }>): string {
    switch (v.operation) {
      case 'somme':
        return `CarteGraphiqueHumalis.somme(${this.x(v.liste!)})`;
      case 'produitMatrices':
        return `CarteGraphiqueHumalis.produit(${this.x(v.gauche!)}, ${this.x(v.droite!)})`;
      case 'transformer': {
        const k = noyauTransformer(v.fonction!, v.noyau.fonctions);
        const glsl = ecrireNoyau('glsl', k.noyau, k.corps, k.variable, v.noyau.definitions ?? []).code;
        const cpu = ecrireNoyau('kotlin', k.noyau, k.corps, k.variable, v.noyau.definitions ?? [], 'noyau').code;
        return `run { ${cpu.replace(/\n/g, '\n')}\n CarteGraphiqueHumalis.transformer(${this.x(v.liste!)}, ${chaineKotlin(glsl)}, ::noyau) }`;
      }
    }
  }

  /** Une valeur lue pendant une partie : touches, manette, doigt, collisions (JeuHumalis, Jeux.kt). */
  private valeurJeu(v: Extract<Valeur, { type: 'jeu' }>): string {
    switch (v.operation) {
      case 'touche':
        return `JeuHumalis.touche(${chaineKotlin(v.touche ?? '')})`;
      case 'bouton':
        return `JeuHumalis.bouton(${chaineKotlin(v.bouton ?? 'a')}, ${v.manette ?? 1})`;
      case 'axe':
        return `JeuHumalis.axe(${chaineKotlin(v.axe ?? 'horizontal')}, ${v.manette ?? 1})`;
      case 'sceneTouchee':
        return `JeuHumalis.sceneTouchee(${chaineKotlin(v.scene ?? '')})`;
      case 'point':
        return `JeuHumalis.point(${chaineKotlin(v.scene ?? '')})`;
      case 'collision':
        return `JeuHumalis.collision(${this.x(v.gauche!)}, ${this.x(v.droite!)})`;
      case 'collisions':
        return `JeuHumalis.collisions(${this.x(v.gauche!)}, ${this.x(v.droite!)}, ${v.negation ? 'true' : 'false'})`;
      case 'doigts':
        return `JeuHumalis.doigtsPoses(${chaineKotlin(v.scene ?? '')})`;
      case 'deplacer':
        return `JeuHumalis.deplacer(${this.x(v.gauche!)}, ${chaineKotlin(v.fichier ?? '')}, ${chaineKotlin(v.couche ?? '')})`;
      case 'rebondir':
        return `JeuHumalis.rebondir(${this.x(v.gauche!)}, ${this.x(v.droite!)})`;
      case 'souris':
        return `JeuHumalis.souris(${chaineKotlin(v.axe ?? 'horizontal')})`;
      case 'objetTouche':
        return `Camera3dHumalis.objetTouche(${this.x(v.gauche!)})`;
      // La physique (Physique.kt, Jolt).
      case 'vitesse':
        return `PhysiqueHumalis.vitesse(${this.x(v.gauche!)})`;
      case 'rayon':
        return `PhysiqueHumalis.rayon(${this.x(v.gauche!)}, ${(v.vecteur ?? []).map((c) => `nombre(${this.x(c)})`).join(', ')}, ${v.distance ? `nombre(${this.x(v.distance)})` : '1.0'})`;
      case 'corps':
        return `PhysiqueHumalis.${v.liste ? 'relireListe' : 'relire'}(${this.x(v.gauche!)}, listOf(${(v.champs ?? ['x', 'y', 'z']).map(chaineKotlin).join(', ')}))`;
      case 'hauteurTerrain': {
        const ressource = `${nomDeLaCopie(v.fichier ?? '')}.hterr`.replace(/[^A-Za-z0-9._-]/g, '_');
        return `Camera3dHumalis.hauteurTerrain(${chaineKotlin(v.fichier ?? '')}, ${chaineKotlin(ressource)}, nombre(${this.x(v.gauche!)}), nombre(${this.x(v.droite!)}))`;
      }
      case 'zoneChargee':
        return `Camera3dHumalis.zoneChargee(${chaineKotlin(v.zone ?? '')})`;
      case 'repere':
        throw repereNonLu(v);
      case 'mesures':
        return `MesuresHumalis.fiche(${chaineKotlin(v.scene ?? '')})`;
      // La suite des jeux : les chemins (Navigation3D.kt).
      case 'chemin':
        return `NavigationHumalis.chemin(${chaineKotlin((v.fichier ?? '').replace(/[^A-Za-z0-9._-]/g, '_'))}, ${this.x(v.gauche!)}, ${this.x(v.droite!)})`;
    }
  }

  /** Une valeur souple. */
  /**
   * Le code Kotlin qui construit un tableau : son plan en JSON, ses valeurs dans l'ordre du descripteur JavaScript,
   * ses entrées. Un tableau d'une variable de la page (« bilan », calculé à part) est lu tel quel :
   * RienAMontrerHumalis tant qu'il n'est pas prêt.
   */
  tableauKotlin(noeud: NoeudTableau): string {
    if (noeud.op === 'source') return `tableauPresentHumalis(${this.x(noeud.valeur)})`;
    const valeurs = noeud.valeurs.map((v) => this.x(v));
    if (noeud.op === 'lire') valeurs.unshift(`cheminTableauHumalis(${this.x(noeud.chemin)})`);
    else if (noeud.op === 'liste') valeurs.unshift(this.x(noeud.liste));
    else if (noeud.op === 'premiers') valeurs.unshift(this.x(noeud.nombre));
    const entrees = [
      ...('source' in noeud ? [`source = ${this.tableauKotlin(noeud.source)}`] : []),
      ...(noeud.op === 'joindre' ? [`autre = ${this.tableauKotlin(noeud.autre)}`] : []),
    ];
    return `DonneesTableauHumalis(${chaineKotlin(JSON.stringify(planStatique(noeud, cleJson)))}, listOf(${valeurs.join(', ')})${entrees.map((x) => `, ${x}`).join('')})`;
  }

  x(v: Valeur): string {
    // Entre entiers, un dépassement se refuse aussi.
    if (!peutRefuser(v) && !(v.type === 'calcul' && this.entier(v))) return this.xNu(v);
    if (!this.affichage) { this.refus++; return this.xNu(v); }
    // Le calcul entier devient vide, jamais un morceau remplacé au milieu : ce qu'il contient n'est pas gardé à part.
    this.affichage = false;
    const code = this.xNu(v);
    this.affichage = true;
    // Un code lu par Compose lui-même (« mouvementReduit() ») ne s'écrit pas dans un « try ».
    return /\bmouvementReduit\(\)/.test(code) ? code : `valeurOuVide(${this.entier(v) ? '0L' : 'null'}) { ${code} }`;
  }

  private xNu(v: Valeur): string {
    switch (v.type) {
      case 'nomsDeLApi':
        return `Sources.${nomKotlin(v.source)}.noms.deLApi(${this.x(v.valeur)})`;
      case 'texte':
        return this.texteLitteral(v);
      case 'nombre':
        return nombreKotlin(v.valeur);
      case 'booleen':
        return String(v.valeur);
      case 'localeChargee':
        return `(${this.x(v.cache)} ?: ${this.x(v.depart)})`;
      case 'rien':
        return 'null';
      case 'liste':
        return `listOf<Any?>(${v.elements.map((e) => this.x(e)).join(', ')})`;
      case 'intervalle':
        return `intervalle(${this.x(v.debut)}, ${this.x(v.fin)})`;
      case 'variable':
        return this.portee.enPlace?.has(v.nom) ? `copieListe(${this.variable(v.nom)})` : this.variable(v.nom);
      case 'champ': {
        const champ = this.portee.champs.get(v.id);
        if (!champ) {
          this.refuser(`le champ « ${v.id} », inconnu ici,`);
          return 'null';
        }
        return champ.sorte === 'nombre' ? `nombre(${champ.variable})` : champ.variable;
      }
      case 'calcul':
        // Entre deux entiers : « + », « - », « * » restent des Long exacts (un dépassement est une erreur).
        if (this.entier(v)) return `${({ '+': 'plus', '-': 'moins', '*': 'fois' } as const)[v.operateur as '+' | '-' | '*']}EntierHumalis(${this.long(v.gauche)}, ${this.long(v.droite)})`;
        if (v.operateur === '+') return `plus(${this.x(v.gauche)}, ${this.x(v.droite)})`;
        return `(${this.n(v.gauche)} ${v.operateur} ${this.n(v.droite)})`;
      case 'compte':
        return `longueur(${this.lue(v.liste)})`;
      case 'fiche':
        return `fiche(${v.champs.map((c) => `${chaineKotlin(cleJson(c.nom))} to ${this.x(c.valeur)}`).join(', ')})`;
      case 'appel':
        // « f(x) », f étant une valeur reçue : appelée par son outil, qui dit l'erreur si f n'est pas une fonction.
        if (v.valeur) return `appelerHumalis(${chaineKotlin(v.nom)}, ${this.variable(v.nom)}${v.arguments.map((a) => `, ${this.x(a)}`).join('')})`;
        if (!this.portee.fonctions.has(v.nom)) {
          this.refuser(`la fonction « ${v.nom} », inconnue ici,`);
          return 'null';
        }
        // Une fonction qui attend : la tâche en cours en dernier.
        return `${nomKotlin(v.nom)}(${[...v.arguments.map((a, i) => this.argument(v.nom, i, a)), ...(v.attend ? [this.tache ?? 'null'] : [])].join(', ')})`;
      case 'systeme':
        this.refuser('« fichiers du dossier », « le fichier … existe » et « environnement », qui s\'écrivent dans un programme (--cible programme),');
        return 'null';
      // Les tâches et les canaux (Taches.kt).
      case 'lectureBroche':
      case 'valeurRos':
      case 'listeBornee':
      case 'lectureBus':
      case 'appelPilote':
        throw new Error('les broches et les listes bornées s\'écrivent dans un micrologiciel (--cible carte)');
      case 'canalVide':
        return 'CanalHumalis()';
      case 'reception':
        return `recevoirCanalHumalis(${this.x(v.canal)}, ${this.tache ?? 'null'})`;
      case 'tacheLancee':
        return this.tacheLancee(v);
      // Une fonction passée comme valeur : un FonctionHumalis (Bibliotheque.kt), qui reçoit ses valeurs dans une liste.
      case 'fonctionNommee': {
        const n = this.portee.fonctions.get(v.nom)?.parametres.length ?? 0;
        return `FonctionHumalis(${n}) { recues -> ${nomKotlin(v.nom)}(${Array.from({ length: n }, (_, i) => this.convertir(v.nom, i, `recues[${i}]`)).join(', ')}) }`;
      }
      case 'fonctionAnonyme': {
        const recues = `recues${++this.anonymes}`;
        const avant = v.parametres.map((p) => [p.nom, this.portee.variables.get(p.nom)] as const);
        const entiersAvant = this.portee.entiers;
        if (entiersAvant) this.portee.entiers = new Set([...entiersAvant].filter((nom) => !v.parametres.some((p) => p.nom === nom)));
        const lignes = v.parametres.map((p, i) => {
          this.portee.variables.set(p.nom, nomKotlin(p.nom));
          return `val ${nomKotlin(p.nom)} = ${recues}[${i}]; `;
        });
        const corps = this.x(v.corps);
        this.portee.entiers = entiersAvant;
        for (const [nom, code] of avant) {
          if (code === undefined) this.portee.variables.delete(nom);
          else this.portee.variables.set(nom, code);
        }
        return `FonctionHumalis(${v.parametres.length}) { ${recues} -> ${lignes.join('')}${corps} }`;
      }
      case 'listeAvecFonction': {
        const f = this.x(v.fonction);
        if (v.operation === 'cumuler') return `cumulerHumalis(${this.lue(v.liste)}, ${f}, ${this.x(v.depart!)})`;
        if (v.operation === 'trier') return `trierAvecHumalis(${this.lue(v.liste)}, ${f}${v.decroissant ? ', true' : ''})`;
        if (v.parallele) return `${v.operation}EnParalleleHumalis(${this.lue(v.liste)}, ${f})`;
        return `${v.operation}Humalis(${this.lue(v.liste)}, ${f})`;
      }
      case 'agregat':
        return `${v.operation}(${this.lue(v.liste)})`;
      case 'arrondi':
        return `arrondi(${this.x(v.valeur)}${v.chiffres ? `, ${v.chiffres}` : ''})`;
      case 'hasard':
        return `hasard(${this.x(v.minimum)}, ${this.x(v.maximum)})`;
      case 'dateDuJour':
        return v.maintenant ? 'maintenant()' : 'dateDuJour()';
      case 'dateDecalee':
        return `decalerDate(${this.t(v.date)}, ${v.signe === -1 ? '-' : ''}${this.n(v.nombre)}, ${chaineKotlin(v.unite)})`;
      case 'joursEntre':
        return `joursEntre(${this.t(v.debut)}, ${this.t(v.fin)})`;
      case 'champs':
        return `champs(${this.lue(v.liste)}, ${chaineKotlin(cleJson(v.champ))})`;
      case 'filtre':
        return `liste(${this.lue(v.liste)}).filter { element -> ${this.dansElement(v.champs, () => this.b(v.test))} }`;
      case 'test':
        return this.b(v.test);
      case 'choix':
        return `(if (${this.b(v.test)}) ${this.x(v.alors)} else ${this.x(v.sinon)})`;
      case 'tri':
        return `trier(${this.lue(v.liste)}, ${v.champ ? chaineKotlin(cleJson(v.champ)) : 'null'}, ${v.decroissant}, ${v.genre === 'nombre'})`;
      case 'groupement':
        return `grouper(${this.x(v.liste)}, ${chaineKotlin(cleJson(v.champ))})`;
      case 'premier':
        return `premier(${this.lue(v.liste)})`;
      case 'operationTexte':
        if (v.operation === 'longueur') return `longueur(${this.x(v.valeur)})`;
        if (v.operation === 'initiales') return `initialesDe(${this.t(v.valeur)})`;
        return `${v.operation}(${this.x(v.valeur)})`;
      case 'remplacement':
        return `remplacer(${this.x(v.cherche)}, ${this.x(v.remplace)}, ${this.x(v.dans)})`;
      case 'premiers':
        return `premiers(${this.x(v.nombre)}, ${this.lue(v.liste)})`;
      // Hors de la liste, par zéro, une racine négative : une erreur qui dit pourquoi (Bibliotheque.kt).
      case 'element':
        return `elementHumalis(${this.x(v.position)}, ${this.lue(v.liste)})`;
      case 'listeRepetee':
        return `listeHumalis(${this.x(v.nombre)}, ${this.x(v.valeur)})`;
      case 'operationNombre':
        if (this.entier(v)) return `${v.operation}EntierHumalis(${this.long(v.valeur)}, ${this.long(v.diviseur!)})`;
        return v.operation === 'racine' ? `racineHumalis(${this.x(v.valeur)})` : `${v.operation}Humalis(${this.x(v.valeur)}, ${this.x(v.diviseur!)})`;
      // Le texte, le JSON et les dictionnaires (Bibliotheque.kt) : les mêmes noms que sur le web.
      case 'generaliste': {
        switch (v.operation) {
          case 'compresserOctets': case 'decompresserOctets':
            this.refuser('la compression gzip s’utilise dans un programme en ligne de commande');
            return 'null';
          case 'lireXml': case 'creerXml': case 'nomXml': case 'texteXml': case 'enXml':
          case 'enfantsXml': case 'enfantsXmlNom': case 'premierEnfantXml':
          case 'attributXml': case 'aAttributXml': case 'ajouterXml': {
            const nom = {
              lireXml: 'lire', creerXml: 'creer', nomXml: 'nom', texteXml: 'texte', enXml: 'ecrire',
              enfantsXml: 'enfants', enfantsXmlNom: 'enfantsNom', premierEnfantXml: 'premierEnfant',
              attributXml: 'attribut', aAttributXml: 'aAttribut', ajouterXml: 'ajouter',
            }[v.operation];
            return `XmlHumalis.${nom}(${v.arguments.map((argument) => this.lue(argument)).join(', ')})`;
          }
        }
        return `${estOperationPersistance(v.operation) ? 'PartiesHumalis.' + v.operation : outilGeneraliste(v.operation)}(${v.arguments.map((a) => this.lue(a)).join(', ')})`;
      }
      case 'champDonnee':
        return `champ(${this.x(v.objet)}, ${chaineKotlin(cleJson(v.champ))})`;
      case 'utilisateur':
        if (v.etat === 'connecte') return 'Session.connecte';
        if (v.etat === 'admin') return 'Session.admin';
        return `Session.aRole(${v.etat.slice(5).split(',').map((r) => chaineKotlin(r.trim())).join(', ')})`;
      case 'etatRequete':
        return `(${nomEtatRequete(v.variable)}.statut == ${chaineKotlin(v.etat)})`;
      case 'erreurRequete':
        return `${nomEtatRequete(v.variable)}.message`;
      case 'mouvementReduit':
        return 'mouvementReduit()';
      // « verification humaine » : refusée sur Android avec sa ligne (le contrôle d'un site) ; un texte vide ici.
      case 'jetonVerification':
        return '""';
      case 'adresseSource':
        return `Sources.${nomKotlin(v.source)}.adresse`;
      case 'jeu':
        return this.valeurJeu(v);
      // Le multijoueur (Salons.kt).
      // Une conversation, un son, un fil remonté (Voix.kt, Sons.kt, fil.ts).
      case 'voix':
        return v.etat === 'microCoupe' ? 'ConversationHumalis.microCoupe' : v.etat === 'sonJoue' ? 'SonsHumalis.joue' : v.etat === 'enregistre' ? 'EnregistrementHumalis.enCours' : v.etat === 'dicte' ? 'DicteeHumalis.enCours' : v.etat === 'dicteePossible' ? 'DicteeHumalis.possible()' : `FilsHumalis.fil(${chaineKotlin(v.fil ?? '')}).remonte`;
      case 'salon':
        switch (v.operation) {
          case 'joueurs': return `SalonHumalis.joueurs(${defautsKotlin(v.typeValeur?.genre === 'liste' ? v.typeValeur.de : undefined)})`;
          case 'connecte': return 'SalonHumalis.connecte';
          case 'code': return 'SalonHumalis.code';
          case 'evenement': return 'SalonHumalis.evenement';
          case 'expediteur': return 'SalonHumalis.expediteur';
        }
        break;
      case 'gpu':
        return this.valeurGpu(v);
      // Les tableaux de données (Tableaux.kt, TableauxPages.kt) : construits dans une fermeture qui peut lever.
      case 'tableau':
        return `tableauSurHumalis { ${this.tableauKotlin(v.noeud)} }`;
      case 'lectureTableau': {
        const l = v.lecture;
        const args = [chaineKotlin(l.genre), ...('colonne' in l ? [chaineKotlin(l.colonne)] : []), ...(l.genre === 'agregat' ? [chaineKotlin(l.operation)] : [])];
        return `lectureTableauHumalis { (${this.tableauKotlin(v.tableau)}).lu(${args.join(', ')}) }`;
      }
      case 'optimiser':
        return optimiserKotlin(v, this.ctxOptim());
      case 'fichierModele':
        return fichierModeleKotlin(v, this.ctxOptim());
      case 'affecter':
        return affecterKotlin(v, this.ctxOptim());
      case 'tournees':
      case 'emploiDuTemps':
        return 'null';
      case 'symbolique':
        return symboliqueKotlin(v, (val) => this.x(val));
      case 'themeSombre':
        return 'Apparence.sombre()';
      case 'themeAutomatique':
        return 'Apparence.automatique()';
      case 'horsLigne':
        return 'HorsLigneHumalis.oui';
      case 'derniereLecture':
        return 'HorsLigneHumalis.derniereLecture';
      case 'langueAutomatique':
        return 'Langues.automatique';
      case 'experience':
        // La variante tirée pour cette personne (Experiences.kt) ; la première lecture compte l'affichage.
        return `ExperiencesHumalis.variante(${chaineKotlin(v.nom)})`;
    }
  }

  /** La valeur tenue pour un Long à la compilation (src/cibles/commun/entiers-natifs.ts). */
  entier(v: Valeur): boolean {
    return estEntierNatif(v, this.portee.entiers, this.portee.fonctions);
  }

  /** Un opérande Long : un nombre entier écrit tel quel, sinon l'entier natif. */
  private long(v: Valeur): string {
    return estEntierEcrit(v) ? String(v.valeur) : this.x(v);
  }

  /** La valeur passée au paramètre i de la fonction : convertie vers son type natif (Long, Long?, List<Long>). */
  private argument(fonction: string, i: number, a: Valeur): string {
    const f = this.portee.fonctions.get(fonction);
    const p = f?.parametres[i];
    const genre = p && genreEntier(p.type, p.ouRien);
    // Un nombre entier écrit : tel quel vers un paramètre typé, en Long vers un paramètre resté souple.
    if ((genre === 'entier' || genre === 'entierOuRien') && estEntierEcrit(a)) return signatureNative(f!).has(p!.nom) ? this.long(a) : `${a.valeur}L`;
    if ((genre === 'entier' || genre === 'entierOuRien') && this.entier(a)) return this.long(a);
    if (genre === 'listeEntiers' && a.type === 'liste' && a.elements.every(estEntierEcrit)) return `listOf<Long>(${a.elements.map((e) => this.long(e)).join(', ')})`;
    return this.convertir(fonction, i, this.x(a));
  }

  /** Une valeur souple convertie vers le type natif du paramètre i ; telle quelle pour les autres. */
  private convertir(fonction: string, i: number, code: string): string {
    const p = this.portee.fonctions.get(fonction)?.parametres[i];
    const genre = p && genreEntier(p.type, p.ouRien);
    if (!genre) return code;
    const outil = { entier: 'entierHumalis', entierOuRien: 'entierOuRienHumalis', listeEntiers: 'listeEntiersHumalis' }[genre];
    return `${outil}(${code}, ${chaineKotlin(ouParametre(fonction, p.nom))})`;
  }

  /** La valeur rendue par une fonction qui rend un nombre entier : un Long (ou rien), vérifié s'il le faut. */
  versEntier(v: Valeur, ou: string, ouRien: boolean): string {
    if (estEntierEcrit(v) || this.entier(v)) return this.long(v);
    if (ouRien && v.type === 'rien') return 'null';
    return `${ouRien ? 'entierOuRienHumalis' : 'entierHumalis'}(${this.lue(v)}, ${chaineKotlin(ou)})`;
  }

  /** « n est inferieur ou egal a 1 » entre entiers : les opérateurs de Kotlin, sur des Long. */
  private comparaisonEntiere(test: Extract<Test, { gauche: Valeur }>): string | undefined {
    const op = { egal: '==', different: '!=', inferieur: '<', superieur: '>', inferieurOuEgal: '<=', superieurOuEgal: '>=' }[test.operateur as string];
    const d = test.droite;
    if (!op || !d) return undefined;
    const ok = (v: Valeur) => this.entier(v) || estEntierEcrit(v);
    if (!ok(test.gauche) || !ok(d) || (!this.entier(test.gauche) && !this.entier(d))) return undefined;
    const cote = (v: Valeur) => (estEntierEcrit(v) ? `${v.valeur}L` : this.x(v));
    return `(${cote(test.gauche)} ${op} ${cote(d)})`;
  }

  /** Une liste lue sans être gardée (« element … de », « nombre de », « trier »…) : une liste changée sur place n'est pas recopiée. */
  lue(v: Valeur): string {
    return v.type === 'variable' && this.portee.enPlace?.has(v.nom) ? this.variable(v.nom) : this.x(v);
  }

  /** La valeur donnée à une liste changée sur place : une copie à elle (une ArrayList), sauf si la lecture l'a déjà recopiée. */
  pourListeEnPlace(nom: string, v: Valeur): string {
    if (!this.portee.enPlace?.has(nom)) return this.x(v);
    return v.type === 'variable' && this.portee.enPlace.has(v.nom) ? this.x(v) : `copieListe(${this.x(v)})`;
  }

  /** Une valeur lue comme un texte (`String`). */
  t(v: Valeur): string {
    if (v.type === 'texte') return this.texteLitteral(v);
    // Un champ de saisie est déjà un texte.
    if (v.type === 'champ' && this.portee.champs.get(v.id) && !this.portee.champs.get(v.id)!.sorte) return this.portee.champs.get(v.id)!.variable;
    return `texte(${this.x(v)})`;
  }

  /** Une valeur lue comme un nombre (`Double`). */
  n(v: Valeur): string {
    if (v.type === 'nombre') return nombreKotlin(v.valeur);
    if (this.entier(v)) return `${this.x(v)}.toDouble()`;
    if (v.type === 'calcul' && v.operateur !== '+') return this.x(v);
    return `nombre(${this.x(v)})`;
  }

  private variable(nom: string): string {
    const lue = this.portee.variables.get(nom);
    if (lue !== undefined) return lue;
    this.refuser(`la variable « ${nom} », inconnue ici,`);
    return 'null';
  }

  /** Un texte écrit ; avec des langues, chaque version, choisie par t() selon la langue de la personne. */
  private texteLitteral(v: Extract<Valeur, { type: 'texte' }>): string {
    if (v.versions && v.versions.length > 1) return `t(mapOf(${v.versions.map((version) => `${chaineKotlin(version.code)} to ${this.parties(version.parties, version.code)}`).join(', ')}))`;
    return this.parties(v.parties);
  }

  /** Une chaîne Kotlin : le texte écrit et les valeurs « ${…} », formatées dans la langue du texte. */
  parties(parties: PartiesTexte, langue?: string): string {
    return `"${parties.map((p) => ('texte' in p ? echapper(p.texte) : `\${${this.partie(p, langue)}}`)).join('')}"`;
  }

  private partie(p: PartieVariable, langue?: string): string {
    const valeur = p.expression ?? cheminVersValeur(p.variable);
    const x = this.x(valeur);
    const en = langue !== undefined && langue !== 'fr' ? `, ${chaineKotlin(langue)}` : '';
    const lu = (() => {
      if (p.pluriel) return `accorder(nombre(${x}), ${chaineKotlin(p.pluriel)}${en})`;
      switch (p.format) {
        case 'lettres':
          return `formaterEnLettres(nombre(${x})${en})`;
        case 'dateLongue':
          return `formaterDateLongue(texte(${x})${en})`;
        case 'date':
          return `formaterDate(texte(${x})${en})`;
        case 'nombre':
          return `formaterNombre(${x}${en})`;
        case 'depuis':
          return `formaterDepuis(texte(${x})${en})`;
        case 'Ko':
        case 'Mo':
          return `formaterTaille(nombre(${x}), ${chaineKotlin(p.format)}${en})`;
        case 'FC':
        case 'EUR':
        case 'USD':
          return `formaterArgent(nombre(${x}), ${chaineKotlin(p.format)}${en})`;
        default:
          return `texte(${x})`;
      }
    })();
    return p.majuscule ? `avecMajuscule(${lu}${en})` : lu;
  }

  /** Dans « produits dont prix est inferieur a 10 », chaque nom de champ est lu sur l'élément. */
  private dansElement(champs: string[], ecrire: () => string): string {
    const avant = new Map(this.portee.variables);
    for (const nom of champs) this.portee.variables.set(nom, `champ(element, ${chaineKotlin(cleJson(nom))})`);
    const entiersAvant = this.portee.entiers;
    if (entiersAvant) this.portee.entiers = new Set([...entiersAvant].filter((nom) => !champs.includes(nom)));
    const code = ecrire();
    this.portee.entiers = entiersAvant;
    this.portee.variables.clear();
    for (const [nom, lecture] of avant) this.portee.variables.set(nom, lecture);
    return code;
  }

  /** Une condition (`Boolean`). */
  b(test: Test): string {
    if (estCombine(test)) {
      const partie = (t: Test) => (estCombine(t) ? `(${this.b(t)})` : this.b(t));
      return `${partie(test.gauche)} ${test.operateur === 'et' ? '&&' : '||'} ${partie(test.droite)}`;
    }
    if (test.negation) return `!(${this.b({ ...test, negation: false })})`;
    const entiers = this.comparaisonEntiere(test);
    if (entiers) return entiers;
    const g = this.x(test.gauche);
    const d = test.droite ? this.x(test.droite) : 'null';
    switch (test.operateur) {
      case 'dans':
        return `contient(${d}, ${g})`;
      case 'contient':
        return `contient(${g}, ${d})`;
      case 'vide':
        return `estVide(${g})`;
      case 'vrai':
        // Ce qui vaut déjà vrai ou faux n'a pas besoin d'être converti.
        return ['booleen', 'utilisateur', 'etatRequete', 'test', 'themeSombre', 'themeAutomatique', 'langueAutomatique', 'mouvementReduit', 'horsLigne'].includes(test.gauche.type) ? g : `vrai(${g})`;
      case 'faux':
        return `!vrai(${g})`;
      case 'rien':
        return `(${g} == null)`;
      case 'commencePar':
        return `texte(${g}).startsWith(texte(${d}))`;
      case 'finitPar':
        return `texte(${g}).endsWith(texte(${d}))`;
      case 'egal':
        return d === 'null' ? `(${g} == null)` : `egal(${g}, ${d})`;
      case 'different':
        return d === 'null' ? `(${g} != null)` : `!egal(${g}, ${d})`;
      case 'inferieur':
        return `plusPetitHumalis(${g}, ${d})`;
      case 'superieur':
        return `plusGrandHumalis(${g}, ${d})`;
      case 'inferieurOuEgal':
        return `auPlusHumalis(${g}, ${d})`;
      case 'superieurOuEgal':
        return `auMoinsHumalis(${g}, ${d})`;
    }
  }
}

/** « p.prix » écrit dans un texte : la variable, puis chaque champ. */
export function cheminVersValeur(chemin: string): Valeur {
  const [premier, ...reste] = chemin.split('.');
  return reste.reduce<Valeur>((objet, champ) => ({ type: 'champDonnee', objet, champ }), { type: 'variable', nom: premier });
}
