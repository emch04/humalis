import { litLeStatut, STATUT_DE_L_ERREUR } from '../../analyse/statut-erreur.js';
import { enCommentaire } from '../commun/commentaire.js';
import { codeDuChoix, lucideDe } from '../commun/icone-choix.js';
import { champsAffiches, contientUnChamp, type Affichage } from '../commun/champs-affiches.js';
import { contientEssai } from '../../ri/actions.js';
import { htmlMisEnForme } from '../commun/mise-en-forme.js';
import { litUneExperience } from '../../ri/experiences.js';
import { valeursQuiAttendent } from '../../ri/actions.js';
import { TEXTES_VERIFICATION, type ReglageVerification } from '../commun/verification-humaine.js';
import { CHEMIN_RELAIS } from '../commun/vue-document.js';
import { chargerDuSiteJs, fonctionBibliothequeJs } from '../commun/bibliotheques-web.js';
import { appelNoyauNatifJs } from '../commun/calcul-natif.js';
import { verificationsDuChamp, messageEnCode, messageFixeEnCode, libellesEnLangues, messageEnLangues, type MessageEnLangues } from '../../i18n/messages.js';
/**
 * Un écran de la représentation intermédiaire → une page du site statique :
 * son contenu de départ, écrit dans le HTML, et son script,
 * qui le redessine d'après l'état.
 *
 * Les deux sont écrits ici, côte à côte, élément par élément, avec les
 * attributs dans le même ordre : le HTML de départ et le premier dessin du
 * script doivent donner exactement la même page.
 */
import { paralleleJs } from '../commun/gpu-web.js';
import { actionSalonJs } from '../commun/salons-js.js';
import { sousActions, listesChangeesSurPlace, estListeNeuve } from '../../ri/actions.js';
import { changementDeCle, NOMS_GENERALISTE } from '../web/generaliste.js';
import { marquerPositionsSures, positionSure } from '../../ri/positions.js';
import { colorerCodeHumalis } from '../commun/colorerCode.js';
import { attributsFrappe } from '../commun/mouvement.js';
import { repereSource } from '../commun/reperes.js';
import { adresseDuLien, departDuChamp, departDuChampJs, imageDuSite, AIDE_ZONE_DE_CODE } from '../commun/liens-et-champs.js';
import { arbreWidget, arbreComposite, initiales, type AideWidget, type AideComposite, type Enfant } from './widgets.js';
import { iconeHtml, etoilesHtml } from './html-elements.js';
import { appelGraphique, htmlGraphique } from './graphique.js';
import { chercherIcone } from '../../vocabulaire/icones.js';
import type { Reglages, Ecran, Etat, NoeudVue, Gestionnaire, Action, Valeur, TypeValeur, ComposantHumalis, Saisie, SorteSaisie, FonctionRI, ImageRI, LangueRI } from '../../ri/types.js';
import { nomDeLaCopie, estFichierLocal, type InfoMedia } from '../../ri/medias.js';
import { simplifier } from '../../analyse/elements.js';
import { Ecrivain } from '../web/ecrivain.js';
import { pascal, camel, chaine } from '../web/noms.js';
import { titreEtDescription } from '../web/titres.js';
import { ficheAvec, typeDe } from '../web/valeurs.js';
import { adresseAvecParametres } from '../web/lectures.js';
import { adresseJs } from '../commun/adresses.js';
import { echapperTexte, attributs } from './html.js';
import { decrireTouches } from '../web/interactions.js';
import {
  type ContexteJs,
  Environnement,
  nomJs,
  expressionJs,
  contenuJs,
  conditionJs,
  estPrimitifEgalJs,
  evaluer,
  listeLue,
  texteDe,
  verifier,
} from './valeurs.js';

export type Element = Extract<NoeudVue, { type: 'element' }>;

/** Ce que les pages du site partagent. */
export interface ContexteSite {
  partages: Etat[];
  /** Les variables partagées remplies par une réponse du serveur : effacées à la fin de la session (commun/partages-serveur.ts). */
  privees?: Set<string>;
  /** Celles que la personne a remplies : elles partent avec elle, jamais avec un visiteur. */
  personnelles?: Set<string>;
  /** Les fenêtres écrites dans le HTML de départ de la page en cours : chaque exemplaire a ses identifiants. */
  fenetresEcrites?: Map<string, number>;
  /** Le code de fonctions.js : chaque page prend aussi dans humalis.js les outils que ces fonctions appellent. */
  codeDesFonctions?: string;
  /** Le début des clés du stockage du navigateur (« humalis:boutique »), comme sur le web. */
  cle: string;
  /** Pour chaque page : son fichier (« index.html », « panier.html »). */
  fichiers: Map<string, string>;
  /** Les composants écrits en Humalis, par nom. */
  composants: Map<string, ComposantHumalis>;
  /** Les images locales lues par la commande : leurs dimensions réservent la place. */
  medias?: Map<string, InfoMedia>;
  /** Les langues du site (bloc « langues ») : le HTML de départ est dans la première. */
  langues?: LangueRI[];
  /** Le mode développement : les fichiers du projet ; chaque élément porte son repère (data-humalis-source). */
  reperes?: readonly string[];
  /** « verification humaine » : le fournisseur choisi au déploiement (HUMALIS_VERIFICATION_…). */
  verification?: ReglageVerification;
}

export interface PageStatique {
  /** Le contenu de départ de <main>, une ligne par élément. */
  html: string[];
  /** Le script de la page (ou la fonction d'un composant). */
  script: string;
  titre: string;
  description: string;
  /** Vrai si la page lit ou change la session. */
  session: boolean;
  /** Vrai si la page place un composant écrit en Humalis. */
  composants: boolean;
  /** Vrai si la page parle au serveur. */
  serveur: boolean;
}

export interface Parametre {
  nom: string;
  type: TypeValeur;
}

export interface Fonction {
  nom: string;
  parametres: Parametre[];
  /** Boîtes des champs de la boucle passées en paramètres au gestionnaire. */
  champs?: string[];
  actions: Action[];
  /** La soumission d'un formulaire : son identifiant (vérifications, puis champs vidés). */
  formulaire?: string;
  /** La ligne Humalis de l'événement (« quand … : »). */
  ligne?: number;
}

/** Le type HTML d'une saisie d'une ligne, selon sa sorte (« champ telephone "…" »). */
const TYPES_SAISIE: Partial<Record<SorteSaisie, { type: string; autocomplete?: string }>> = {
  email: { type: 'email', autocomplete: 'email' },
  telephone: { type: 'tel', autocomplete: 'tel' },
  nombre: { type: 'number' },
  date: { type: 'date' },
  heure: { type: 'time' },
  motDePasse: { type: 'password', autocomplete: 'new-password' },
  adresseWeb: { type: 'url', autocomplete: 'url' },
};

const EVENEMENTS = { clic: 'onclick', survol: 'onmouseenter', changement: 'onchange' } as const;

/** L'étoile d'un champ obligatoire, lue « obligatoire » par le libellé seulement. */
const ETOILE_JS = "creer('span', { class: 'humalis-obligatoire', 'aria-hidden': 'true' }, ' *')";
const ETOILE_HTML = '<span class="humalis-obligatoire" aria-hidden="true"> *</span>';

export function genererPageStatique(ecran: Ecran, site: ContexteSite, source: string): PageStatique {
  site.fenetresEcrites = new Map();
  return new GenerateurPage(ecran, site, source).generer();
}

/** La fonction JavaScript d'un composant écrit en Humalis, et rien d'autre. */
/** fonctions.js : les fonctions écrites en haut du fichier, chargées avant chaque page. */
export function genererFonctionsStatique(fonctions: FonctionRI[], site: ContexteSite, source: string): string {
  const vide: ComposantHumalis = { nom: 'fonctions', etat: [], calculs: [], vue: [], gestionnaires: [], parametres: [], ligne: 0 };
  const generateur = new GenerateurPage(vide, site, '', []);
  return `// Produit par Humalis depuis ${enCommentaire(source)} : les fonctions écrites en haut du fichier.
'use strict';

${fonctions.map((f) => generateur.fonctionGlobale(f)).join('\n')}`;
}

export function genererComposantStatique(composant: ComposantHumalis, site: ContexteSite): string {
  return new GenerateurPage(composant, site, '', composant.parametres).fonctionComposant();
}

/** Le contenu de départ d'un composant placé dans une page, avec ses propriétés. */
function htmlDuComposant(composant: ComposantHumalis, site: ContexteSite, proprietes: Map<string, unknown>, lignes: string[]): void {
  new GenerateurPage(composant, site, '', composant.parametres).htmlComposant(proprietes, lignes);
}

export class GenerateurPage {
  /** Les fenêtres déjà écrites dans le HTML de départ, par identifiant : un composant répété en écrit plusieurs. */
  private get fenetresEcrites(): Map<string, number> {
    // Les composants d'une page s'écrivent par d'autres générateurs : le compte est celui de la page, rangé avec le site.
    return (this.site.fenetresEcrites ??= new Map());
  }
  protected readonly contexte: ContexteJs = { types: new Map(), champs: new Map(), calculs: new Set() };
  protected readonly montres = new Set<string>();
  protected readonly caches = new Set<string>();
  protected readonly textesChanges = new Set<string>();
  /** Pour chaque élément : ses événements (« onclick ») et les appels qu'ils font. */
  protected readonly evenements = new Map<string, Map<string, string[]>>();
  /** Les champs qui ont une sorte ou des options (« champ nombre "Âge" avec obligatoire »). */
  protected readonly saisies = new Map<string, Saisie>();
  /** « champ "Nom" avec valeur nom » : pour chaque champ, le nom de sa valeur de départ et de la dernière suivie. */
  protected readonly departs = new Map<string, { depart: string; suivi: string }>();
  /** Le libellé de chaque champ, pour les messages de vérification. */
  protected readonly libelles = new Map<string, string>();
  /** Le libellé de chaque champ dans les autres langues (« Nom » en anglais « Name »), pour ses messages. */
  protected readonly libellesLangues = new Map<string, Map<string, string>>();
  /** Chaque formulaire : son nom, ses champs, et l'appel de sa soumission s'il en a une. */
  protected readonly formulaires = new Map<string, { nom: string; champs: string[]; soumission?: string; verification?: boolean }>();
  /** Pour un champ ou un bouton placé dans un formulaire : ce formulaire. */
  protected readonly formulaireDe = new Map<string, string>();
  /** Dans la soumission d'un formulaire : après « si erreur », ses champs restent remplis, quoi qu'on ait essayé. */
  protected formulaireEnCours = false;
  /** D'autres actions suivent celle qu'on écrit : un envoi refusé doit les empêcher de s'exécuter. */
  protected reste = false;
  /** Ce qui arrête la suite : « return; », ou « return true; » dans une branche de « en meme temps ». */
  protected arret = 'return;';
  private envoisSuivis = 0;
  /** Dans le bloc d'un « essayer » : le compte des échecs pris avant le bloc ; un échec y rend sa raison. */
  protected essaiEnCours?: string;
  /** Vrai dans le bloc d'un « essayer » : une connexion refusée lève son erreur au lieu de l'afficher. */
  protected dansUnEssai = false;
  /** Le nombre de « essayer » déjà écrits dans la page : chacun a ses noms. */
  protected essaisEcrits = 0;
  protected readonly fonctions: Fonction[] = [];
  protected readonly chargements: Action[] = [];
  /** Où commence chaque « quand la page se charge » dans `chargements` : un refus dans l'un n'arrête pas les autres. */
  private readonly debutsChargement: number[] = [];
  /** Les minuteries écrites dans la page : démarrées par humalis.demarrer. */
  protected readonly minuteries: Extract<Action, { type: 'minuterie' }>[] = [];
  /** Dans le bloc d'une minuterie (hors d'une boucle) : « arreter » arrête la minuterie. */
  protected dansMinuterie = false;
  /** Les raccourcis de la page : « appuie sur "controle+k" » et « avec raccourci ». */
  protected readonly raccourcis: string[] = [];
  /** Les fenêtres de la page : fermées au départ, ouvertes par « montrer ». */
  protected readonly fenetres = new Set<string>();
  /** « arrive en bas de "x" » : pour chaque bloc, la fonction et son gestionnaire. */
  protected readonly basDesBlocs = new Map<string, { fonction: string; gestionnaire: Gestionnaire }>();
  /** « glisse vers … sur "x" » : la fonction de chaque sens, par bloc. */
  protected readonly gestesDesBlocs = new Map<string, Partial<Record<'gauche' | 'droite' | 'haut' | 'bas', string>>>();
  /** Les lectures écrites dans un événement : « la dernière requête gagne ». */
  protected dansEvenement = false;
  protected dernieres = 0;
  protected readonly nomsPris = new Set<string>();
  /** Pour chaque champ : sa clé dans les données envoyées (« email »), comme sur le web. */
  protected readonly clesChamps = new Map<string, string>();
  protected readonly champsEmail = new Set<string>();
  protected readonly champsMotDePasse = new Set<string>();
  /** Le niveau de chaque titre : le premier de la page est <h1>, les suivants <h2> (comme sur le web). */
  protected readonly niveaux = new Map<Element, number>();
  protected titreVu = false;
  protected besoins = { session: false, composants: false, serveur: false };

  constructor(
    protected readonly ecran: Ecran,
    protected readonly site: ContexteSite,
    protected readonly source: string,
    /** Présents quand l'écran est un composant écrit en Humalis. */
    protected readonly parametres?: { nom: string; type: TypeValeur }[],
  ) {
    if (site.langues) this.contexte.langues = true;
    const partages = parametres ? [] : site.partages;
    for (const e of [...partages, ...ecran.etat]) {
      this.contexte.types.set(e.nom, e.type);
      this.nomsPris.add(nomJs(e.nom));
    }
    for (const c of ecran.calculs) {
      this.contexte.types.set(c.nom, c.type);
      this.contexte.calculs.add(c.nom);
      this.nomsPris.add(nomJs(c.nom));
    }
    for (const p of parametres ?? []) this.contexte.types.set(p.nom, p.type);
    // « page "produit" avec parametre id » : lu dans l'adresse (produit.html?id=…), du texte.
    for (const p of ecran.parametresAdresse ?? []) {
      this.contexte.types.set(p, { genre: 'texte' });
      this.nomsPris.add(nomJs(p));
    }
    // « page "accueil" avec filtre fiche » : lu dans l'adresse (index.html?fiche=…), rien s'il manque.
    for (const f of ecran.filtres ?? []) {
      this.contexte.types.set(f.nom, f.nombre ? { genre: 'nombre' } : { genre: 'texte' });
      this.nomsPris.add(nomJs(f.nom));
    }
    this.contexte.facultatives = new Set([...[...ecran.etat, ...ecran.calculs].filter((e) => e.facultatif).map((e) => e.nom), ...(ecran.filtres ?? []).map((f) => f.nom)]);
    this.contexte.sortes = new Map();
    this.recenser(ecran.vue, []);
    for (const g of ecran.gestionnaires) this.enregistrer(g, []);
  }

  /** Comment le script lit une variable : son nom ; le moteur y ajoute « .v ». */
  protected lu(nom: string): string {
    return nomJs(nom);
  }

  protected readonly champsDeBoucle = new Set<string>();
  protected readonly champsParRepetition = new Map<NoeudVue, string[]>();
  /** Site statique : les boucles qui contiennent un champ. Leurs lignes ont une identité (suivreLignes), où leurs champs rangent une valeur par ligne. */
  private readonly bouclesAChamps = new Map<NoeudVue, { suivi: string; cle: string; dans?: string }>();
  /** Un champ de boucle a sa valeur dans un objet, par ligne ; le moteur, lui, donne un signal à chaque ligne qu'il crée. */
  protected get valeursParLigne(): boolean {
    return true;
  }

  // ─── Recensement ────────────────────────────────────────────────────────

  protected recenser(noeuds: NoeudVue[], boucles: Parametre[], formulaire?: string, champsBoucle: string[] = []): void {
    for (const noeud of noeuds) {
      switch (noeud.type) {
        case 'element':
          if (noeud.genre === 'champ') {
            const libelle = texteDeBase(noeud.contenu) ?? noeud.id;
            this.contexte.champs.set(noeud.id, this.nomUnique(`champ_${simplifier(libelle) || noeud.id}`));
            this.clesChamps.set(noeud.id, camel(libelle));
            this.libelles.set(noeud.id, libelle);
            this.libellesLangues.set(noeud.id, libellesEnLangues(noeud.contenu));
            if (noeud.saisie) {
              this.saisies.set(noeud.id, noeud.saisie);
              const sorte = noeud.saisie.sorte;
              if (sorte === 'nombre' || sorte === 'case') this.contexte.sortes?.set(noeud.id, sorte);
            }
            if (noeud.saisie?.valeur) {
              const base = simplifier(libelle) || noeud.id;
              this.departs.set(noeud.id, { depart: this.nomUnique(`depart_${base}`), suivi: this.nomUnique(`suivi_${base}`) });
            }
            if (formulaire !== undefined) this.formulaires.get(formulaire)?.champs.push(noeud.id);
            if (boucles.length > 0) {
              this.champsDeBoucle.add(noeud.id);
              if (!this.valeursParLigne) champsBoucle.push(noeud.id);
            }
          }
          if (formulaire !== undefined && (noeud.genre === 'champ' || noeud.genre === 'bouton')) {
            this.formulaireDe.set(noeud.id, formulaire);
          }
          if (noeud.genre === 'titre' || noeud.genre === 'soustitre') {
            this.niveaux.set(noeud, noeud.genre === 'soustitre' ? noeud.niveau ?? 2 : this.titreVu ? 2 : 1);
          }
          if (noeud.genre === 'titre') {
            this.titreVu = true;
          }
          // « avec raccourci » : la touche clique le bouton ou le lien, ou met le focus dans le champ.
          if (noeud.raccourci !== undefined) {
            this.raccourcis.push(`[${chaine(noeud.raccourci)}, () => ${noeud.genre === 'champ' ? 'focaliser' : 'cliquer'}(${chaine(noeud.id)})]`);
          }
          break;
        case 'widget':
          // « verification humaine » : le formulaire ne part qu'avec le jeton du contrôle.
          if (noeud.genre === 'verificationHumaine' && formulaire !== undefined) {
            const f = this.formulaires.get(formulaire);
            if (f) f.verification = true;
          }
          break;
        case 'formulaire':
          this.formulaires.set(noeud.id, { nom: noeud.nom, champs: [] });
          this.recenser(noeud.corps, boucles, noeud.id, champsBoucle);
          break;
        case 'bloc':
        case 'scene':
          this.recenser(noeud.corps, boucles, formulaire, champsBoucle);
          break;
        case 'fenetre':
          this.fenetres.add(noeud.id);
          this.recenser(noeud.corps, boucles, formulaire, champsBoucle);
          break;
        case 'condition':
          this.recenser(noeud.alors, boucles, formulaire, champsBoucle);
          this.recenser(noeud.sinon, boucles, formulaire, champsBoucle);
          break;
        case 'repetition': {
          this.contexte.types.set(noeud.variable, noeud.typeVariable);
          const dedans = [...boucles, { nom: noeud.variable, type: noeud.typeVariable }, ...(noeud.rang ? [{ nom: noeud.rang, type: { genre: 'nombre' } as const }] : [])];
          if (this.valeursParLigne) {
            this.recenserLignes(noeud, dedans, formulaire, champsBoucle);
            break;
          }
          const champsLocaux = [...champsBoucle];
          this.recenser(noeud.corps, dedans, formulaire, champsLocaux);
          const propres = champsLocaux.slice(champsBoucle.length);
          if (propres.length > 0) this.champsParRepetition.set(noeud, propres);
          const boites = champsLocaux.map((id) => this.contexte.champs.get(id)!.replace(/\.v$/, ''));
          for (const g of noeud.gestionnaires) this.enregistrer(g, dedans, boites);
          break;
        }
        case 'locale':
          this.contexte.types.set(noeud.nom, noeud.typeValeur);
          break;
        case 'composant':
          this.besoins.composants = true;
          break;
      }
    }
  }

  /** Une boucle du site statique : `cles`, l'identité des lignes autour, arrive aux événements avec leurs variables. */
  private recenserLignes(noeud: Extract<NoeudVue, { type: 'repetition' }>, dedans: Parametre[], formulaire: string | undefined, cles: string[]): void {
    const cle = contientUnChamp(noeud.corps) ? nomJs(`cle_ligne_${noeud.variable}`) : undefined;
    if (cle) this.bouclesAChamps.set(noeud, { suivi: this.nomUnique(`lignes_${noeud.variable}`), cle, ...(cles.length > 0 ? { dans: cles.at(-1)! } : {}) });
    const autour = cle ? [...cles, cle] : cles;
    const avant = new Set(this.champsDeBoucle);
    this.recenser(noeud.corps, dedans, formulaire, autour);
    if (cle) {
      const propres = [...this.champsDeBoucle].filter((id) => !avant.has(id) && !this.contexte.champs.get(id)!.includes('['));
      for (const id of propres) this.contexte.champs.set(id, `${this.contexte.champs.get(id)!}[${cle}]`);
      this.champsParRepetition.set(noeud, propres);
    }
    for (const g of noeud.gestionnaires) this.enregistrer(g, dedans, autour);
  }

  protected enregistrer(gestionnaire: Gestionnaire, parametres: Parametre[], champsBoucle: string[] = []): void {
    this.parcourirActions(gestionnaire.actions);
    if (gestionnaire.declencheur === 'chargement') {
      this.debutsChargement.push(this.chargements.length);
      this.chargements.push(...gestionnaire.actions);
      return;
    }
    if (gestionnaire.declencheur === 'minuterie') {
      for (const a of gestionnaire.actions) if (a.type === 'minuterie') this.minuteries.push(a);
      return;
    }
    // « quand l'utilisateur arrive en bas de "catalogue" » : la même fonction pour le bas atteint et le bouton.
    if (gestionnaire.declencheur === 'bas') {
      const id = gestionnaire.cibles[0] ?? '';
      const fonction = this.nomUnique(`quandArriveEnBas${pascal(id.replace(/^bloc_/, ''))}`, false);
      this.fonctions.push({ nom: fonction, parametres, actions: gestionnaire.actions, ligne: gestionnaire.ligne });
      this.basDesBlocs.set(id, { fonction, gestionnaire });
      return;
    }
    // « glisse vers la gauche sur "livre" » : une fonction par sens, branchée sur le bloc.
    if (gestionnaire.declencheur === 'glisse') {
      const id = gestionnaire.cibles[0] ?? '';
      const sens = gestionnaire.sens ?? 'gauche';
      const fonction = this.nomUnique(`quandGlisse${pascal(sens)}${pascal(id.replace(/^bloc_/, ''))}`, false);
      this.fonctions.push({ nom: fonction, parametres, actions: gestionnaire.actions, ligne: gestionnaire.ligne });
      this.gestesDesBlocs.set(id, { ...this.gestesDesBlocs.get(id), [sens]: fonction });
      return;
    }
    // « quand l'utilisateur appuie sur "controle+k" » : un raccourci de la page.
    if (gestionnaire.declencheur === 'touche') {
      if (gestionnaire.touches === undefined) return;
      const nom = this.nomUnique(`quandAppuie${pascal(gestionnaire.touches.replace(/\+/g, '_').replace(/[^a-z0-9_]/g, '_'))}`, false);
      this.fonctions.push({ nom, parametres, actions: gestionnaire.actions, ligne: gestionnaire.ligne });
      const dans = gestionnaire.cibles[0];
      this.raccourcis.push(`[${chaine(gestionnaire.touches)}, ${nom}${dans !== undefined ? `, ${chaine(dans)}` : ''}]`);
      return;
    }
    // « ecrit dans "x" » : à chaque frappe ; « arrete d'ecrire dans "x" » : après la pause, ou à la touche Entrée.
    if (gestionnaire.declencheur === 'saisie' || gestionnaire.declencheur === 'pauseSaisie') {
      const id = gestionnaire.cibles[0] ?? '';
      const frappe = gestionnaire.declencheur === 'saisie';
      const nom = this.nomUnique(`quand${frappe ? 'Ecrit' : 'ArreteDEcrire'}${pascal(sansGenre(id))}`, false);
      this.fonctions.push({ nom, parametres, actions: gestionnaire.actions, ligne: gestionnaire.ligne });
      const parAttribut = this.evenements.get(id) ?? new Map<string, string[]>();
      parAttribut.set(frappe ? 'onfrappe' : 'onpause', [frappe ? nom : `{ faire: ${nom}, millisecondes: ${gestionnaire.millisecondes ?? 300} }`]);
      this.evenements.set(id, parAttribut);
      return;
    }
    // « colle un fichier dans "x" dans piece » : une fois par fichier collé.
    if (gestionnaire.declencheur === 'collage') {
      const id = gestionnaire.cibles[0] ?? '';
      const nom = this.nomUnique(`quandColle${pascal(sansGenre(id))}`, false);
      this.fonctions.push({ nom, parametres, actions: gestionnaire.actions, ligne: gestionnaire.ligne });
      const parAttribut = this.evenements.get(id) ?? new Map<string, string[]>();
      parAttribut.set('oncollage', [nom]);
      this.evenements.set(id, parAttribut);
      return;
    }
    // « quand le formulaire "message" est soumis » : la fonction quandSoumisMessage,
    // appelée par le formulaire (Entrée, bouton), qui vérifie ses champs, puis les vide.
    if (gestionnaire.declencheur === 'soumission') {
      const id = gestionnaire.cibles[0] ?? '';
      const formulaire = this.formulaires.get(id);
      if (!formulaire) return;
      const nom = this.nomUnique(`quandSoumis${pascal(formulaire.nom)}`, false);
      this.fonctions.push({ nom, parametres, ...(champsBoucle.length > 0 ? { champs: champsBoucle } : {}), actions: gestionnaire.actions, formulaire: id, ligne: gestionnaire.ligne });
      const args = [...parametres.map((p) => this.lu(p.nom)), ...champsBoucle];
      formulaire.soumission = args.length === 0 ? nom : `() => ${nom}(${args.join(', ')})`;
      return;
    }

    if (gestionnaire.declencheur !== 'clic' && gestionnaire.declencheur !== 'survol' && gestionnaire.declencheur !== 'changement') return;
    const attribut = EVENEMENTS[gestionnaire.declencheur];
    const verbe = { clic: 'Clique', survol: 'Survole', changement: 'Change' }[gestionnaire.declencheur];
    const nom = this.nomUnique(`quand${verbe}${pascal(sansGenre(gestionnaire.cibles[0] ?? ''))}`, false);
    this.fonctions.push({ nom, parametres, ...(champsBoucle.length > 0 ? { champs: champsBoucle } : {}), actions: gestionnaire.actions, ligne: gestionnaire.ligne });
    const args = [...parametres.map((p) => this.lu(p.nom)), ...champsBoucle];
    const appel = args.length === 0 ? nom : `${nom}(${args.join(', ')})`;
    for (const id of gestionnaire.cibles) {
      const parAttribut = this.evenements.get(id) ?? new Map<string, string[]>();
      parAttribut.set(attribut, [...(parAttribut.get(attribut) ?? []), appel]);
      this.evenements.set(id, parAttribut);
    }
  }

  /** Ce que la page écoute sur un élément : l'attribut (« onclick », « onchange »…) et la fonction qui répond. */
  protected evenementsDe(id: string): [string, string][] {
    return [...(this.evenements.get(id) ?? [])].map(([attribut, appels]) => [
      attribut,
      (appels.length === 1 && !appels[0].includes('(')) || attribut === 'onpause'
        ? appels[0]
        : appels.length === 1
          ? `() => ${appels[0]}`
          : `async () => { ${appels.map((a) => `await ${a.includes('(') ? a : `${a}()`};`).join(' ')} }`,
    ]);
  }

  protected parcourirActions(actions: Action[]): void {
    for (const action of actions) {
      switch (action.type) {
        case 'visibilite':
          for (const id of action.ids) (action.visible ? this.montres : this.caches).add(id);
          break;
        case 'changerTexte':
          for (const id of action.ids) this.textesChanges.add(id);
          break;
        case 'requete':
        case 'suppression':
        case 'modification':
          this.besoins.serveur = true;
          break;
        case 'connexion':
          for (const [champ, ids] of [[action.email, this.champsEmail], [action.motDePasse, this.champsMotDePasse]] as const) {
            if (champ.type === 'champ') ids.add(champ.id);
          }
          break;
        case 'locale':
          this.contexte.types.set(action.nom, action.typeValeur);
          break;
        case 'lectureFichier':
          this.contexte.types.set(action.nom, { genre: 'octets' });
          break;
        case 'si':
          this.parcourirActions(action.alors);
          this.parcourirActions(action.sinon);
          break;
        case 'repetition':
          this.contexte.types.set(action.variable, action.typeVariable);
          this.parcourirActions(action.corps);
          break;
        case 'tantQue':
        case 'repeter':
        case 'selon':
        case 'minuterie':
        case 'confirmation':
        case 'verificationIdentite':
        case 'message':
          for (const liste of sousActions(action)) this.parcourirActions(liste);
          break;
        case 'essayer':
          // « si erreur » lit « raison » : un texte.
          this.contexte.types.set('raison', { genre: 'texte' });
          this.contexte.types.set(STATUT_DE_L_ERREUR, { genre: 'nombre' });
          for (const liste of sousActions(action)) this.parcourirActions(liste);
          break;
      }
    }
  }

  protected nomUnique(base: string, enCamel = true): string {
    const nom = enCamel ? nomJs(base) : base;
    let resultat = nom;
    for (let n = 2; this.nomsPris.has(resultat); n++) resultat = `${nom}${n}`;
    this.nomsPris.add(resultat);
    return resultat;
  }

  /** « Copier » dans chaque langue du site, la langue de base (celle du HTML de départ) en premier. */
  protected messageCopier(): MessageEnLangues {
    return (this.site.langues && messageEnLangues('Copier', this.site.langues.map((l) => l.code))) || [{ code: 'fr', texte: 'Copier' }];
  }

  // ─── La page ────────────────────────────────────────────────────────────

  generer(): PageStatique {
    const { titre, description } = titreEtDescription(this.ecran, this.site.langues);

    // Les fonctions et le dessin d'abord : on y lit les variables partagées
    // que la page utilise vraiment.
    const fonctions = new Ecrivain();
    for (const calcul of this.ecran.calculs) this.ecrireCalcul(fonctions, calcul.nom, calcul.valeur);
    for (const fonction of this.fonctions) this.ecrireFonction(fonctions, fonction);
    if (this.chargements.length > 0) {
      fonctions.ligne();
      fonctions.ligne('/** « quand la page se charge » : une fois, au démarrage. */');
      const asynchrone = contientRequete(this.chargements) ? 'async ' : '';
      fonctions.bloc(`${asynchrone}function auChargement() {`, () =>
        this.ecrireChargements(fonctions),
      );
    }
    if (this.minuteries.length > 0) {
      fonctions.ligne();
      fonctions.ligne('/** Les minuteries de la page : démarrées à son ouverture, chacune seulement tant que sa condition est vraie. */');
      fonctions.bloc('const minuteries = [', () => {
        for (const m of this.minuteries) {
          fonctions.bloc('{', () => {
            this.dansMinuterie = true;
            fonctions.bloc(`${contientRequete(m.corps) ? 'async ' : ''}faire(${arrete(m.corps) ? 'arreter' : ''}) {`, () => this.ecrireActions(fonctions, m.corps, new Set(), modifiees(m.corps)), '},');
            this.dansMinuterie = false;
            fonctions.ligne(`millisecondes: () => ${expressionJs(m.millisecondes, this.contexte)},`);
            if (m.mode === 'toutes') fonctions.ligne('repete: true,');
            if (m.tantQue) fonctions.ligne(`actif: () => ${conditionJs(m.tantQue, this.contexte)},`);
          }, '},');
        }
      }, '];');
    }
    if (this.raccourcis.length > 0) {
      fonctions.ligne();
      fonctions.ligne('/** Les raccourcis de la page : ses touches, ce qu’il fait, et l’élément où doit être le focus. */');
      fonctions.bloc('const raccourcis = [', () => this.raccourcis.forEach((r) => fonctions.ligne(`${r},`)), '];');
    }
    const dessin = new Ecrivain();
    dessin.ligne();
    dessin.ligne('/** Le contenu de la page, d’après l’état : au démarrage, puis après chaque événement. */');
    dessin.bloc('function dessiner() {', () => {
      this.ecrireDepartsStatique(dessin);
      this.ecrireRetour(dessin, this.ecran.vue);
    });
    const corps = fonctions.texte() + dessin.texte();
    const partages = this.site.partages.filter((p) => new RegExp(`\\b${nomJs(p.nom)}\\b`).test(corps));

    const etat = new Ecrivain();
    this.ecrireEtat(etat, partages);
    const memoire = new Ecrivain();
    const options = this.ecrireMemoire(memoire, partages);
    if (this.chargements.length > 0) options.push('auChargement');
    if (this.minuteries.length > 0) options.push('minuteries');
    if (this.raccourcis.length > 0) options.push('raccourcis');
    this.besoins.session = /\butilisateur\.(connecte|admin|personne|seConnecter|seDeconnecter|supprimerMonCompte|creerMonCompte|confirmerMonAdresse)\b/.test(corps);
    if (this.besoins.session) options.push('session: true');
    // Un champ que la page lit ailleurs que dans sa saisie (« si champ … », « Bonjour {champ …} ») : elle suit la frappe.
    if (litUnChamp([this.ecran.vue.map(sansEvenements), this.ecran.calculs])) options.push('suivreSaisie: true');

    // Un écrivain vide rend une ligne vide : elle est laissée de côté.
    const code = [etat.texte(), fonctions.texte(), memoire.texte(), dessin.texte(), `\nhumalis.demarrer({ ${options.join(', ')} });\n`]
      .filter((partie) => partie !== '\n')
      .join('')
      .replace(/^\n+/, '');
    const outils = OUTILS_PAGE.filter((o) => new RegExp(`\\b${o}(\\(|\\.)`).test(code) || new RegExp(`\\b${o}(\\(|\\.)`).test(this.site.codeDesFonctions ?? ''));
    const entete = [
      `// Produit par Humalis depuis ${enCommentaire(this.source)} : la page « ${enCommentaire(this.ecran.nom)} ».`,
      '// Son HTML contient déjà le contenu de départ, lisible sans JavaScript ;',
      '// ce script le redessine d’après l’état, après chaque événement.',
      "'use strict';",
      '',
      ...(outils.length > 0 ? [`const { ${outils.join(', ')} } = humalis;`, ''] : []),
    ].join('\n');

    const html: string[] = [];
    this.ecrireGroupeHtml(this.ecran.vue, this.environnement(), html);
    return {
      html,
      script: `${entete}\n${code}`,
      titre,
      description,
      session: this.besoins.session,
      composants: this.besoins.composants,
      serveur: this.besoins.serveur,
    };
  }

  /** `function Fiche({ nom, prix }) { … }` : un composant rend ses éléments. */
  fonctionComposant(): string {
    const parametres = (this.parametres ?? []).map((p) => nomJs(p.nom)).join(', ');
    const corps = new Ecrivain();
    corps.indenter(() => {
      for (const calcul of this.ecran.calculs) {
        corps.bloc(`function ${nomJs(calcul.nom)}() {`, () => corps.ligne(`return ${expressionJs(calcul.valeur, this.contexte)};`));
      }
      this.ecrireRetour(corps, this.ecran.vue);
    });
    const code = corps.texte();
    // Les outils sont pris dans la fonction : un « const » au niveau du
    // fichier se heurterait à celui du script de la page.
    const outils = OUTILS_PAGE.filter((o) => new RegExp(`\\b${o}(\\(|\\.)`).test(code));
    const prise = outils.length > 0 ? `  const { ${outils.join(', ')} } = humalis;\n` : '';
    return `/** Le composant « ${enCommentaire(this.ecran.nom)} »${parametres ? ` : il reçoit ${parametres}` : ''}. */
function ${pascal(this.ecran.nom)}(${parametres ? `{ ${parametres} }` : ''}) {
${prise}${code}}
`;
  }

  htmlComposant(proprietes: Map<string, unknown>, lignes: string[]): void {
    const env = new Environnement(this.contexte.types);
    for (const p of this.parametres ?? []) env.definir(p.nom, proprietes.get(p.nom));
    for (const c of this.ecran.calculs) env.definirCalcul(c.nom, c.valeur);
    this.ecrireGroupeHtml(this.ecran.vue, env, lignes);
  }

  // ─── L'état ─────────────────────────────────────────────────────────────

  protected ecrireEtat(e: Ecrivain, partages: Etat[]): void {
    if (this.ecran.parametresAdresse?.length) {
      e.ligne('// Les paramètres de la page, lus dans son adresse (produit.html?id=…).');
      for (const p of this.ecran.parametresAdresse) {
        e.ligne(`const ${nomJs(p)} = new URLSearchParams(location.search).get(${chaine(camel(p))}) ?? '';`);
      }
    }
    if (this.ecran.filtres?.length) {
      e.ligne('// Les filtres de la page, lus dans son adresse (index.html?fiche=…) : rien s’ils manquent.');
      for (const f of this.ecran.filtres) {
        const lu = `new URLSearchParams(location.search).get(${chaine(f.nom)})`;
        e.ligne(f.nombre
          ? `let ${nomJs(f.nom)} = ((t) => (t === null || t === '' || Number.isNaN(Number(t)) ? null : Number(t)))(${lu});`
          : `let ${nomJs(f.nom)} = ${lu} || null;`);
      }
      // Le retour arrière sur une adresse aux autres filtres : la page repart, comme sur le web.
      e.ligne('let $rechercheFiltres = location.search;');
      e.ligne("addEventListener('popstate', () => { if (location.search !== $rechercheFiltres) location.reload(); });");
    }
    if (this.ecran.etat.length > 0) {
      e.ligne('// L’état de la page.');
      for (const etat of this.ecran.etat) e.ligne(`let ${nomJs(etat.nom)} = ${expressionJs(etat.initiale, this.contexte)};`);
    }
    if (partages.length > 0) {
      e.ligne('// Partagées entre les pages (« avec partagee ») : relues au démarrage.');
      for (const p of partages) e.ligne(`let ${nomJs(p.nom)} = ${expressionJs(p.initiale, this.contexte)};`);
    }
    if (this.contexte.champs.size > 0) {
      e.ligne('// Ce qui est tapé dans les champs.');
      const depart = (id: string) => (this.contexte.sortes?.get(id) === 'case' ? 'false' : "''");
      for (const [id, variable] of this.contexte.champs) if (!variable.includes('[')) e.ligne(`let ${variable} = ${depart(id)};`);
      // Un champ dans un « pour chaque » : une valeur par ligne, rangée sous l'identité de la ligne.
      for (const [noeud, { suivi }] of this.bouclesAChamps) {
        const champs = (this.champsParRepetition.get(noeud) ?? []).map((id) => ({ nom: this.contexte.champs.get(id)!.replace(/\[.*$/, ''), depart: depart(id) }));
        for (const c of champs) e.ligne(`const ${c.nom} = {};`);
        e.ligne(`const ${suivi} = suivreLignes([${champs.map((c) => `[${c.nom}, ${c.depart}]`).join(', ')}]);`);
      }
      // « avec valeur … » : la dernière valeur de départ posée dans le champ (dessiner() la pose).
      for (const [id, { suivi }] of this.departs) e.ligne(`let ${suivi} = ${this.contexte.sortes?.get(id) === 'case' ? 'false' : "''"};`);
    }
    const visibles = [...new Set([...this.montres, ...this.caches, ...this.fenetres])];
    if (visibles.length > 0) {
      // Un élément que l'on montre est caché au départ ; un élément que
      // l'on cache seulement est visible au départ ; une fenêtre est fermée.
      e.ligne('// Les éléments montrés ou cachés.');
      e.ligne(`let visibilite = { ${visibles.map((id) => `${chaine(id)}: ${!this.montres.has(id) && !this.fenetres.has(id)}`).join(', ')} };`);
    }
    if (this.textesChanges.size > 0) {
      e.ligne('// Les textes changés par un événement.');
      e.ligne('let textes = {};');
    }
  }

  protected ecrireCalcul(e: Ecrivain, nom: string, valeur: Valeur): void {
    e.ligne();
    e.ligne(`/** « calcul ${enCommentaire(nom)} » : recalculé à chaque fois. */`);
    e.bloc(`function ${nomJs(nom)}() {`, () => e.ligne(`return ${expressionJs(valeur, this.contexte)};`));
  }

  /**
   * `relire()` et `garder()` : ce qui est gardé hors de la page.
   * Renvoie les options de `humalis.demarrer`.
   */
  protected ecrireMemoire(e: Ecrivain, partages: Etat[]): string[] {
    const gardees: { nom: string; lire: string; garder: string; cle: string }[] = [];
    for (const p of partages) {
      // Les données d'un fichier sont déjà écrites dans chaque page : rien à faire passer d'une page à l'autre.
      if (p.lectureSeule) continue;
      const [lire, garder] = p.memorisee ? ['lireMemoire', 'garderMemoire'] : ['lirePartage', 'garderPartage'];
      gardees.push({ nom: nomJs(p.nom), lire, garder, cle: `${this.site.cle}:partage:${p.nom}` });
    }
    for (const etat of this.ecran.etat) {
      if (!etat.memorisee) continue;
      gardees.push({
        nom: nomJs(etat.nom),
        lire: 'lireMemoire',
        garder: 'garderMemoire',
        cle: `${this.site.cle}:${simplifier(this.ecran.nom)}:${simplifier(etat.nom)}`,
      });
    }
    if (gardees.length === 0) return ['dessiner'];
    e.ligne();
    e.ligne('/** Relit ce qui est gardé hors de la page : partagé entre les pages, ou mémorisé. */');
    e.bloc('function relire() {', () => {
      for (const g of gardees) e.ligne(`${g.nom} = ${g.lire}(${chaine(g.cle)}, ${g.nom});`);
    });
    e.ligne();
    e.ligne('/** Garde ces variables, pour les autres pages et pour le retour du visiteur. */');
    e.bloc('function garder() {', () => {
      for (const g of gardees) e.ligne(`${g.garder}(${chaine(g.cle)}, ${g.nom});`);
    });
    const privees = partages.filter((p) => this.site.privees?.has(p.nom) && !p.lectureSeule);
    const personnelles = partages.filter((p) => this.site.personnelles?.has(p.nom));
    if (privees.length || personnelles.length) {
      e.ligne();
      e.ligne("// La session est finie : ce qui a été lu sur le serveur reprend sa valeur de départ, ici et dans le stockage du navigateur.");
      e.bloc(`addEventListener('humalis:deconnexion', (${personnelles.length ? 'evenement' : ''}) => {`, () => {
        for (const p of privees) e.ligne(`${nomJs(p.nom)} = ${expressionJs(p.initiale, this.contexte)};`);
        if (personnelles.length) e.bloc('if (evenement.detail?.partie) {', () => { for (const p of personnelles) e.ligne(`${nomJs(p.nom)} = ${expressionJs(p.initiale, this.contexte)};`); });
        e.ligne('garder();');
        e.ligne('dessiner();');
      }, '});');
    }
    return ['relire', 'garder', 'dessiner'];
  }

  // ─── Les événements ─────────────────────────────────────────────────────

  /** Les « quand la page se charge », l'un après l'autre ; celui qui peut s'arrêter en route a sa propre fonction. */
  protected ecrireChargements(e: Ecrivain): void {
    const modifs = modifiees(this.chargements);
    const debuts = this.debutsChargement.length > 1 ? this.debutsChargement : [0];
    const declares = new Set<string>();
    debuts.forEach((debut, i) => {
      const evenement = this.chargements.slice(debut, debuts[i + 1]);
      // Deux événements qui déclarent le même nom : le second a sa propre portée.
      const noms = evenement.flatMap((a) => (a.type === 'locale' ? [a.nom] : []));
      const aPart = noms.some((nom) => declares.has(nom));
      for (const nom of noms) declares.add(nom);
      const corps = new Ecrivain();
      this.ecrireActions(corps, evenement, new Set(), modifs);
      const lignes = corps.texte().split('\n').slice(0, -1);
      const ecrire = () => lignes.forEach((l) => e.ligne(l));
      if (i < debuts.length - 1 && /(?:^|[ )])return[ ;]/m.test(corps.texte())) e.bloc(contientRequete(evenement) ? 'await (async () => {' : '(() => {', ecrire, '})();');
      else if (aPart) e.bloc('{', ecrire);
      else ecrire();
    });
  }

  protected ecrireFonction(e: Ecrivain, fonction: Fonction): void {
    const parametres = [...fonction.parametres.map((p) => nomJs(p.nom)), ...(fonction.champs ?? [])].join(', ');
    const asynchrone = contientRequete(fonction.actions) ? 'async ' : '';
    const locales = new Set(fonction.parametres.map((p) => p.nom));
    const formulaire = fonction.formulaire !== undefined ? this.formulaires.get(fonction.formulaire) : undefined;
    e.ligne();
    this.dansEvenement = true;
    e.repere(fonction.ligne);
    e.bloc(`${asynchrone}function ${fonction.nom}(${parametres}) {`, () => {
      if (!formulaire) {
        this.ecrireActions(e, fonction.actions, locales, modifiees(fonction.actions));
        return;
      }
      // La soumission d'un formulaire, comme sur le web : ses champs sont
      // vérifiés, puis, si tout s'est bien passé, vidés. Une requête refusée
      // arrête l'événement : les champs restent remplis pour corriger.
      const affiches = champsAffiches(this.ecran.vue);
      const visible = new Map(formulaire.champs.map((id) => [id, this.champVisible(affiches.get(id))] as const));
      // Un champ qui n'est pas à l'écran vaut vide, et n'est pas vérifié.
      for (const [id, condition] of visible) if (condition) e.ligne(`if (!(${condition})) ${this.contexte.champs.get(id)} = ${this.contexte.sortes?.get(id) === 'case' ? 'false' : "''"};`);
      for (const id of formulaire.champs) {
        for (const [test, message] of this.verifications(id)) {
          const condition = visible.get(id);
          e.bloc(`if (${condition ? `(${condition}) && (${test})` : test}) {`, () => {
            e.ligne(`afficherMessage(${messageEnCode(message, chaine)}, 'erreur');`);
            e.ligne('return;');
          });
        }
      }
      // « verification humaine » : sans jeton, le formulaire ne part pas ; après l'envoi, réussi ou non, le contrôle
      // est remis à zéro (un jeton ne sert qu'une fois).
      if (formulaire.verification) {
        e.bloc('if (!verificationHumaineFaite()) {', () => {
          e.ligne(`afficherMessage(${messageEnCode(messageEnLangues(TEXTES_VERIFICATION.aFaire, (this.site.langues ?? [{ code: 'fr' }]).map((l) => l.code)) ?? [{ code: 'fr', texte: TEXTES_VERIFICATION.aFaire }], chaine)}, 'erreur');`);
          e.ligne("document.querySelector('[data-humalis-verification]')?.focus?.();");
          e.ligne('return;');
        });
      }
      this.formulaireEnCours = true;
      // Vider les champs est une suite de l'événement : un envoi refusé hors d'« essayer » l'arrête, même le dernier.
      this.reste = true;
      const rattrape = contientEssai(fonction.actions);
      if (rattrape) e.ligne('let $garder = false;');
      if (formulaire.verification) {
        e.ligne('try {');
        e.indenter(() => this.ecrireActions(e, fonction.actions, locales, modifiees(fonction.actions)));
        e.bloc('} finally {', () => e.ligne('reinitialiserVerificationHumaine();'), '}');
      } else this.ecrireActions(e, fonction.actions, locales, modifiees(fonction.actions));
      this.formulaireEnCours = false;
      this.reste = false;
      // Une erreur rattrapée : la suite s'est exécutée, mais les champs restent remplis pour corriger.
      if (rattrape) e.ligne('if ($garder) return;');
      for (const id of formulaire.champs) {
        const variable = this.contexte.champs.get(id);
        // Un champ « avec valeur … » revient à sa valeur de départ ; les autres sont vidés.
        if (variable) e.ligne(`${variable} = ${this.departs.get(id)?.suivi ?? (this.contexte.sortes?.get(id) === 'case' ? 'false' : "''")};`);
      }
    });
    this.dansEvenement = false;
  }

  /** Ce qui doit être vrai pour que ce champ soit à l'écran ; undefined : il y est toujours. */
  private champVisible(affichage: Affichage | undefined): string | undefined {
    if (!affichage) return undefined;
    const blocs = affichage.blocs.filter((id) => this.montres.has(id) || this.caches.has(id)).map((id) => `${this.visibilites()}[${chaine(id)}]`);
    return [...(affichage.test ? [`(${conditionJs(affichage.test, this.contexte)})`] : []), ...blocs].join(' && ') || undefined;
  }

  /** Où la page garde ce qui est montré ou caché. */
  protected visibilites(): string {
    return 'visibilite';
  }

  /** « avec valeur … » : la valeur de départ en JavaScript, convertie pour le champ (texte, date, vrai ou faux). */
  protected departEnCode(id: string): string | undefined {
    const saisie = this.saisies.get(id);
    // « avec valeur compte.profil.prenom » : tant que le compte n'est pas lu, le champ attend, vide, sans arrêter la page.
    const sure = (v: Valeur): string => (v.type === 'champDonnee' ? `${sure(v.objet)}?.${camel(v.champ)}` : expressionJs(v, this.contexte));
    return saisie?.valeur ? departDuChampJs(saisie.valeur, sure(saisie.valeur), saisie.sorte) : undefined;
  }

  /**
   * « champ "Nom" avec valeur nom », au début de dessiner() : tant que la personne n'a rien changé au champ
   * (il contient encore la dernière valeur de départ), il suit cette valeur ; ce qu'elle a écrit reste.
   */
  private ecrireDepartsStatique(e: Ecrivain): void {
    for (const [id, { depart, suivi }] of this.departs) {
      const variable = this.contexte.champs.get(id);
      if (!variable) continue;
      e.ligne(`const ${depart} = ${this.departEnCode(id)};`);
      e.ligne(`if (${variable} === ${suivi}) ${variable} = ${depart};`);
      e.ligne(`${suivi} = ${depart};`);
    }
  }

  /** Ce qui est vérifié avant d'envoyer un formulaire, pour ce champ : (condition d'erreur, message), comme sur le web. */
  protected verifications(id: string): [string, MessageEnLangues][] {
    const variable = this.contexte.champs.get(id);
    if (variable === undefined) return [];
    const libelle = this.libelles.get(id) ?? id;
    // Le libellé dans chaque langue du site : sa version, sinon celui de base.
    const libelles = (this.site.langues ?? [{ code: 'fr' }]).map(({ code }) => ({ code, libelle: this.libellesLangues.get(id)?.get(code) ?? libelle }));
    return verificationsDuChamp(variable, this.saisies.get(id), libelles);
  }

  /** Dans une fonction écrite en haut du fichier : « pour chaque n de 1 a … » n'a pas de plafond, et ses listes changent sur place. */
  protected dansFonctionGlobale = false;

  /** Les requêtes lèvent leur erreur elles-mêmes (le programme) : « essayer » est alors un « try » ordinaire. */
  protected requetesDirectes = false;

  /** Les erreurs que « essayer » ne garde pas pour lui (le programme : « quitter avec le code »). */
  protected erreursARelancer(): string | undefined {
    return undefined;
  }

  /**
   * Une fonction écrite en haut du fichier, en JavaScript : ses paramètres sont des variables locales. Une liste
   * reçue qu'elle change sur place est d'abord recopiée : la liste de l'appelant ne bouge pas.
   */
  /** Dans une fonction qui « rend nombre entier » : son nom, pour le message ; chaque « rendre » est vérifié. */
  protected retourEntier: string | undefined;
  /** Dans une fonction qui « rend nombre entre … et … » : ses bornes ; chaque « rendre » est vérifié. */
  protected retourBornes: { min: number; max: number; ou: string } | undefined;

  protected calculNatifWeb = true;

  fonctionGlobale(f: FonctionRI): string {
    // « utiliser bibliotheque … depuis web » : la fonction charge la bibliothèque et vérifie ce qu'elle rend.
    if (f.externe?.web !== undefined) return fonctionBibliothequeJs(f, nomJs, this.chargerBibliotheque(f.externe.web));
    const e = new Ecrivain();
    for (const p of f.parametres) this.contexte.types.set(p.nom, p.type);
    const enPlaceAvant = this.contexte.enPlace;
    const dansFonctionAvant = this.dansFonctionGlobale;
    const enPlace = listesChangeesSurPlace(f.parametres.map((p) => p.nom), f.corps);
    // « element i de l » dans « pour chaque i de 1 a nombre de l » : lu directement, sans vérification (voir ri/positions.ts).
    marquerPositionsSures(f);
    this.contexte.enPlace = enPlace;
    this.dansFonctionGlobale = true;
    e.repere(f.ligne);
    const retourEntierAvant = this.retourEntier;
    this.retourEntier = f.retour.genre === 'nombre' && f.retour.entier ? `la fonction « ${f.nom} » (rend nombre entier)` : undefined;
    this.retourBornes = f.retour.genre === 'nombre' && f.retour.bornes ? { ...f.retour.bornes, ou: `la fonction « ${f.nom} » rend` } : undefined;
    // Une fonction qui attend (un canal, une tâche, une durée) : « async », et la tâche en cours en dernier paramètre.
    const tacheAvant = this.contexte.tacheCourante;
    this.contexte.tacheCourante = f.attend ? 'tacheHumalis' : undefined;
    // « rend suite de … » : un générateur, qui produit ses valeurs à la demande (« produire » devient « yield »).
    e.bloc(`${f.attend ? 'async ' : ''}function${f.suite ? '*' : ''} ${nomJs(f.nom)}(${[...f.parametres.map((p) => nomJs(p.nom)), ...(f.attend ? ['tacheHumalis'] : [])].join(', ')}) {`, () => {
      // « (nombre entier) » : vérifié à l'entrée.
      for (const p of f.parametres) if (p.type.genre === 'nombre' && p.type.entier) e.ligne(`entierHumalis(${nomJs(p.nom)}, ${JSON.stringify(`la fonction « ${f.nom} » (${p.nom})`)});`);
      // « (nombre entre -90 et 90) » : le contrat, vérifié à l'entrée.
      for (const p of f.parametres) if (p.type.genre === 'nombre' && p.type.bornes) e.ligne(`bornesHumalis(${nomJs(p.nom)}, ${p.type.bornes.min}, ${p.type.bornes.max}, ${JSON.stringify(`la fonction « ${f.nom} » attend pour « ${p.nom} »`)});`);
      if (this.calculNatifWeb) for (const ligne of appelNoyauNatifJs(f, nomJs)) e.ligne(ligne);
      for (const p of f.parametres) if (enPlace.has(p.nom)) e.ligne(`${nomJs(p.nom)} = copieHumalis(${nomJs(p.nom)});`);
      this.ecrireActions(e, f.corps, new Set(f.parametres.map((p) => p.nom)), modifiees(f.corps));
    });
    this.retourEntier = retourEntierAvant;
    this.retourBornes = undefined;
    this.contexte.tacheCourante = tacheAvant;
    this.contexte.enPlace = enPlaceAvant;
    this.dansFonctionGlobale = dansFonctionAvant;
    return e.texte();
  }

  /** Le chargement d'une bibliothèque web : le site statique ne charge qu'une adresse du site (vérifié avant). */
  protected chargerBibliotheque(adresse: string): string {
    return chargerDuSiteJs(adresse);
  }

  /** La valeur donnée à une liste changée sur place : recopiée, sauf si elle est toute neuve (ou déjà recopiée en la lisant). */
  protected valeurDeListeEnPlace(nom: string, valeur: Valeur): string {
    const code = expressionJs(valeur, this.contexte);
    if (!this.contexte.enPlace?.has(nom) || estListeNeuve(valeur) || (valeur.type === 'variable' && this.contexte.enPlace.has(valeur.nom))) return code;
    return `copieHumalis(${code})`;
  }

  /**
   * « changer element i de l par v » : sur place dans une fonction (sa propre liste), sinon une nouvelle liste que la page voit.
   * Une position qu'on sait dans la liste (`sure`, voir ri/positions.ts) s'écrit directement.
   */
  protected changementDePosition(nom: string, lu: string, position: Valeur, valeur: Valeur, sure = false): string {
    const x = (v: Valeur) => expressionJs(v, this.contexte);
    if (sure && this.contexte.enPlace?.has(nom)) return `${lu}[${x(position)} - 1] = ${x(valeur)};`;
    return this.contexte.enPlace?.has(nom) ? `changerElementHumalis(${lu}, ${x(position)}, ${x(valeur)});` : `${lu} = avecElementHumalis(${lu}, ${x(position)}, ${x(valeur)});`;
  }

  /** Les lignes d'une boucle de la vue, avec la position de chacune (1 pour la première) si un événement la lit. */
  private enteteDeLignes(noeud: Extract<NoeudVue, { type: 'repetition' }>): string {
    const rang = noeud.rang ? `, depuisZero, _, ${nomJs(noeud.rang)} = depuisZero + 1` : '';
    const lignes = this.bouclesAChamps.get(noeud);
    if (lignes) return `...${lignes.suivi}(${expressionJs(noeud.liste, this.contexte)}${lignes.dans ? `, ${lignes.dans}` : ''}).flatMap(([${nomJs(noeud.variable)}, ${lignes.cle}]${rang}) => `;
    return `...${expressionJs(noeud.liste, this.contexte)}.flatMap((${nomJs(noeud.variable)}${rang}) => `;
  }

  /** « pour chaque n de 1 a fin » dans une fonction : une vraie boucle, sans tableau ni plafond ; ailleurs, la liste de 10 000 nombres au plus. */
  protected enteteDeBoucle(variable: string, liste: Valeur): string {
    const x = (v: Valeur) => expressionJs(v, this.contexte);
    if (liste.type !== 'intervalle' || !(this.dansFonctionGlobale || liste.positions)) return `for (const ${variable} of ${x(liste)}) {`;
    const borne = (v: Valeur) => (v.type === 'nombre' && Number.isInteger(v.valeur) ? String(v.valeur) : `Math.floor(${x(v)})`);
    return `for (let ${variable} = ${borne(liste.debut)}, ${variable}$fin = ${borne(liste.fin)}; ${variable} <= ${variable}$fin; ${variable}++) {`;
  }

  protected ecrireActions(e: Ecrivain, actions: Action[], locales: Set<string>, modifiees: Set<string>): void {
    const x = (v: Valeur) => expressionJs(v, this.contexte);
    const resteApres = this.reste;
    for (const [rang, action] of actions.entries()) {
      this.reste = resteApres || rang < actions.length - 1;
      e.repere(action.ligne);
      switch (action.type) {
        case 'produire':
          // « produire n » : la valeur suivante de la suite ; la fonction reprend à la demande d'après.
          e.ligne(`yield ${x(action.valeur)};`);
          break;
        case 'rendre':
          // La fonction s'arrête : sa liste rendue n'a pas besoin d'être recopiée.
          {
            let rendu = listeLue(action.valeur, this.contexte);
            if (this.retourEntier) rendu = `entierHumalis(${rendu}, ${JSON.stringify(this.retourEntier)})`;
            if (this.retourBornes) rendu = `bornesHumalis(${rendu}, ${this.retourBornes.min}, ${this.retourBornes.max}, ${JSON.stringify(this.retourBornes.ou)})`;
            e.ligne(`return ${rendu};`);
          }
          break;
        // « refuser "…" » : une erreur ; « essayer … si erreur » lit son message dans « raison ».
        case 'persistance':
        case 'xml':
          e.ligne(`${x(action.valeur)};`);
          break;
        // Le multijoueur (humalis/salons.js du moteur ; le site statique refuse les salons avant d'arriver ici).
        case 'salon':
          e.ligne(actionSalonJs(action, x));
          break;
        case 'refus':
          e.ligne(`throw new Error(String(${x(action.message)}));`);
          break;
        case 'attente':
          e.ligne(`await attendreHumalis(${action.millisecondes === 1 ? x(action.duree) : `(${x(action.duree)}) * ${action.millisecondes}`});`);
          // Dans une tâche : « arreter t » l'arrête à la fin de son attente.
          if (this.contexte.tacheCourante) e.ligne(`verifierArretHumalis(${this.contexte.tacheCourante});`);
          break;
        // Les tâches et les canaux (web/taches.ts).
        case 'lancementTache':
          e.ligne(`${x({ type: 'tacheLancee', fonction: action.fonction, arguments: action.arguments, relances: action.relances, ligne: action.ligne })};`);
          break;
        case 'finDeTache':
          e.ligne(action.operation === 'attendre' ? `await attendreTacheHumalis(${x(action.tache)}, ${this.contexte.tacheCourante ?? 'undefined'});` : `arreterTacheHumalis(${x(action.tache)});`);
          break;
        case 'canal':
          e.ligne(action.operation === 'envoyer' ? `envoyerCanalHumalis(${x(action.canal)}, ${x(action.valeur!)}, ${this.contexte.tacheCourante ?? 'undefined'});` : `fermerCanalHumalis(${x(action.canal)});`);
          break;
        // « en meme temps : » : chaque action dans sa fonction, lancées ensemble ; la suite attend la dernière.
        case 'enMemeTemps':
          this.ecrireEnsemble(e, action.corps, locales, modifiees);
          break;
        case 'message': {
          // « pendant 10 secondes », « sans disparaitre » ; « avec action "Annuler" : » est un bouton du message.
          const reglages = [...(action.duree ? [`duree: ${x(action.duree)}`] : []), ...(action.persistant ? ['persistant: true'] : [])];
          const appel = `afficherMessage(${x(action.texte)}, '${action.genre}'`;
          if (!action.action) {
            e.ligne(`${appel}${reglages.length > 0 ? `, { ${reglages.join(', ')} }` : ''});`);
            break;
          }
          const bouton = action.action;
          e.bloc(`${appel}, {`, () => {
            for (const r of reglages) e.ligne(`${r},`);
            e.bloc(`action: { libelle: ${chaine(bouton.libelle)}, ${contientRequete(bouton.actions) ? 'async ' : ''}faire() {`, () => this.aPart(() => this.ecrireActions(e, bouton.actions, new Set(locales), modifiees)), '} },');
          }, '});');
          break;
        }
        case 'confirmation':
          // Une question, Oui ou Non : la suite attend la réponse. Elle aide la personne, elle ne protège rien.
          // Les deux boutons dans la langue de la page, quand l'application en a plusieurs (« traductions »).
          e.bloc(`if (await confirmer(${x(action.question)}${action.ouiEnLangues || action.nonEnLangues || action.oui !== 'Oui' || action.non !== 'Non' ? `, { oui: ${action.ouiEnLangues ? x(action.ouiEnLangues) : chaine(action.oui)}, non: ${action.nonEnLangues ? x(action.nonEnLangues) : chaine(action.non)} }` : ''})) {`, () =>
            this.ecrireActions(e, action.alors, locales, modifiees),
          action.sinon.length > 0 ? '} else {' : '}');
          if (action.sinon.length > 0) {
            e.indenter(() => this.ecrireActions(e, action.sinon, locales, modifiees));
            e.ligne('}');
          }
          break;
        case 'impression':
          e.ligne('window.print();');
          break;
        case 'copie':
          // « copier code » : le résultat est dit à la personne, sauf « sans message ».
          e.ligne(
            `await copier(${this.enTexte(action.valeur)}${action.message === null ? ', null' : action.texte ? `, ${x(action.texte)}` : action.message === 'Copié' ? '' : `, ${chaine(action.message)}`});`,
          );
          break;
        case 'telechargementCsv':
          e.ligne(`await telechargerCsv(${x(action.liste)}, ${chaine(action.fichier)});`);
          break;
        case 'enregistrerImage':
          e.ligne(`visionEnregistrerHumalis(${x(action.image)}, ${this.enTexte(action.chemin)});`);
          break;
        case 'etalonnerCamera':
          e.ligne(`${nomJs(action.variable)} = visionEtalonnerHumalis(${x(action.images)}, ${x(action.colonnes)}, ${x(action.lignes)}, ${x(action.tailleCase)});`);
          break;
        case 'partage': {
          // La feuille de partage du système ; sans elle, le lien (ou le texte) est copié.
          const lien = action.lien;
          const adresse = !lien
            ? undefined
            : 'externe' in lien
              ? chaine(lien.externe)
              : `new URL(${lien.arguments?.length ? this.adresseAvec(lien.ecran, lien.arguments) : chaine(this.fichier(lien.ecran))}, location.href).href`;
          const donnees = [`texte: ${this.enTexte(action.texte)}`, ...(action.titre ? [`titre: ${this.enTexte(action.titre)}`] : []), ...(adresse ? [`adresse: ${adresse}`] : [])];
          e.ligne(`await partager({ ${donnees.join(', ')} });`);
          break;
        }
        case 'minuterie': {
          // Lancée par l'événement, annulée quand on quitte la page ; chaque tour redessine la page.
          const options = [...(action.mode === 'toutes' ? ['repete: true'] : []), ...(action.tantQue ? [`tantQue: () => ${conditionJs(action.tantQue, this.contexte)}`] : [])];
          const avant = this.dansMinuterie;
          this.dansMinuterie = true;
          e.bloc(`planifier(${contientRequete(action.corps) ? 'async ' : ''}(${arrete(action.corps) ? 'arreter' : ''}) => {`, () => this.aPart(() => this.ecrireActions(e, action.corps, new Set(locales), modifiees)), `}, ${x(action.millisecondes)}${options.length > 0 ? `, { ${options.join(', ')} }` : ''});`);
          this.dansMinuterie = avant;
          break;
        }
        case 'visibilite':
          for (const id of action.ids) e.ligne(`visibilite = { ...visibilite, ${chaine(id)}: ${action.visible} };`);
          break;
        case 'navigation': {
          const page = texteLitteral(action.ecran);
          // « bouton "Acheter" vers "https://…" » : le site s'ouvre dans un nouvel onglet (https vérifié à la compilation).
          if (action.nouvelOnglet) {
            if (page !== undefined) e.ligne(`window.open(${chaine(page)}, '_blank', 'noopener,noreferrer');`);
            else e.ligne(`{ const vers = ${this.adresse(action.ecran)}; if (vers) window.open(vers, '_blank', 'noopener,noreferrer'); }`);
            break;
          }
          const vers = action.arguments && page !== undefined ? this.adresseAvec(page, action.arguments) : this.adresse(action.ecran);
          // Une adresse variable peut être refusée (javascript:…) : adresseDe rend alors undefined, rien ne s'ouvre.
          if (vers === 'undefined') e.ligne('// Adresse refusée : seuls https, http, mailto et tel quittent le site.');
          else e.ligne(vers.startsWith('adresseDe(') ? `{ const vers = ${vers}; if (vers) location.assign(vers); }` : `location.assign(${vers});`);
          break;
        }
        case 'fichierColle':
          e.ligne(`${nomJs(action.variable)} = fichierColle();`);
          break;
        case 'changerTexte':
          for (const id of action.ids) e.ligne(`textes = { ...textes, ${chaine(id)}: ${x(action.texte)} };`);
          break;
        case 'filtre': {
          // « changer fiche par … » : le filtre change dans la page et dans l'adresse (une entrée de l'historique), sans recharger.
          const v = nomJs(action.nom);
          e.ligne(`${v} = ${x(action.valeur)};`);
          e.ligne(`{ const s = new URLSearchParams(location.search); if (${v} === null || ${v} === undefined || ${v} === '') s.delete(${chaine(action.nom)}); else s.set(${chaine(action.nom)}, String(${v})); $rechercheFiltres = s.toString() ? '?' + s : ''; history.pushState(null, '', location.pathname + $rechercheFiltres + location.hash); }`);
          break;
        }
        case 'viderChamp':
          e.ligne(`${this.contexte.champs.get(action.id)!} = ${this.contexte.sortes?.get(action.id) === 'case' ? 'false' : "''"};`);
          break;
        case 'remplirChamp':
          e.ligne(`${this.contexte.champs.get(action.id)!} = ${departDuChampJs(action.valeur, x(action.valeur), this.contexte.sortes?.get(action.id))};`);
          break;
        case 'theme':
          e.ligne(`definirTheme(${chaine(action.valeur)});`);
          break;
        case 'langue':
          e.ligne(`changerLangue(${chaine(action.code)});`);
          break;
        case 'parallele': {
          // « pour chaque i … sur la carte graphique » : WebGPU, sinon le processeur (commun/gpu-web.ts).
          const lire = (nom: string) => expressionJs({ type: 'variable', nom }, this.contexte);
          for (const l of paralleleJs(action, { x, lu: lire, numero: () => 1, carte: true })) e.ligne(l);
          break;
        }
        case 'affectation':
          if (action.position) {
            e.ligne(this.changementDePosition(action.nom, nomJs(action.nom), action.position, action.valeur, positionSure(action)));
            break;
          }
          if (action.cle) {
            e.ligne(changementDeCle(Boolean(this.contexte.enPlace?.has(action.nom)), nomJs(action.nom), expressionJs(action.cle, this.contexte), expressionJs(action.valeur, this.contexte), action.retraitCle));
            break;
          }
          e.ligne(
            `${nomJs(action.nom)} = ${action.champs ? ficheAvec(nomJs(action.nom), action.champs, x(action.valeur)) : this.valeurDeListeEnPlace(action.nom, action.valeur)};`,
          );
          break;
        case 'locale':
          locales.add(action.nom);
          // Son type, pour l'écrire dans un texte (« {ok} » donne « vrai »).
          this.contexte.types.set(action.nom, action.typeValeur);
          e.ligne(`${modifiees.has(action.nom) ? 'let' : 'const'} ${nomJs(action.nom)} = ${this.valeurDeListeEnPlace(action.nom, action.valeur)};`);
          break;
        case 'ajout':
          // Un ensemble : la valeur seulement si elle n'y est pas.
          if (action.unique) e.ligne(`${nomJs(action.liste)} = ajouterUniqueHumalis(${nomJs(action.liste)}, ${x(action.valeur)});`);
          // Une liste de la fonction grandit sur place ; celle d'une page est remplacée, pour qu'elle se redessine.
          else if (this.contexte.enPlace?.has(action.liste)) e.ligne(`${nomJs(action.liste)}.push(${x(action.valeur)});`);
          else e.ligne(`${nomJs(action.liste)} = [...${nomJs(action.liste)}, ${x(action.valeur)}];`);
          break;
        case 'retrait':
          e.ligne(`${nomJs(action.liste)} = retirerPremier(${nomJs(action.liste)}, ${x(action.valeur)});`);
          break;
        case 'requete': {
          // « par 20 » : le morceau demandé, dans l'adresse.
          const args = [action.source === undefined && action.filtrant?.length ? adresseAvecParametres(action.adresse, action.filtrant, x) : adresseJs(action, x, chaine)];
          if (action.mode === 'envoyer') args.push(this.donnees(action.donnees, action.cles, action.source === undefined));
          // « avec id » : l'identifiant de l'élément à lire.
          if (action.mode === 'lireUn') args.push(x(action.donnees[0]));
          // Vers une route « avec verification humaine » : le jeton du contrôle part dans l'en-tête que lit le serveur.
          const suivi = this.essaiEnCours ?? (action.mode === 'envoyer' ? this.suivreEnvoi(e) : undefined);
          const reglages = [
            ...(action.verificationHumaine && action.mode === 'envoyer' ? ["entetes: { 'x-human-token': jetonVerificationHumaine() }"] : []),
            ...(suivi ? [`temoin: ${suivi}`] : []),
          ];
          const verification = reglages.length > 0 ? `, { ${reglages.join(', ')} }` : '';
          const appel = `await serveur.${action.mode}(${args.join(', ')}`;
          // La valeur actuelle est gardée si le serveur ne répond pas.
          if (action.resultat !== undefined) {
            // « La dernière requête gagne » : une réponse lente ne remplace pas une plus récente. Dans un événement, elle arrête la suite.
            const n = ++this.dernieres;
            e.ligne(`const derniere${n} = derniereRequete(${chaine(action.resultat)});`);
            e.ligne(`const reponse${n} = ${appel}, ${nomJs(action.resultat)}${verification});`);
            if (this.dansEvenement) {
              e.ligne(`if (!derniere${n}()) return;`);
              e.ligne(`${nomJs(action.resultat)} = reponse${n};`);
            } else e.ligne(`if (derniere${n}()) ${nomJs(action.resultat)} = reponse${n};`);
          }
          else e.ligne(`${appel}${verification ? `, undefined${verification}` : ''});`);
          // Un envoi refusé arrête la soumission d'un formulaire : ses champs restent remplis.
          // Dans « essayer », un échec arrête le bloc et passe à « si erreur ».
          if (this.essaiEnCours) e.ligne(`if (${this.essaiEnCours}.refuse) return ${this.essaiEnCours}.raison;`);
          else if (suivi) e.ligne(`if (${suivi}.refuse) ${this.arret}`);
          break;
        }
        case 'suppression':
        case 'modification': {
          const suivi = this.essaiEnCours ?? this.suivreEnvoi(e);
          const options = suivi ? `, { temoin: ${suivi} }` : '';
          const appel =
            action.type === 'suppression'
              ? `await serveur.supprimer(${chaine(action.adresse)}, ${x(action.objet)}.id${options});`
              : `await serveur.modifier(${chaine(action.adresse)}, ${x(action.objet)}.id, { ${action.changements
                  .map((c) => (camel(c.champ) === x(c.valeur) ? x(c.valeur) : `${camel(c.champ)}: ${x(c.valeur)}`))
                  .join(', ')} }${options});`;
          e.ligne(appel);
          if (this.essaiEnCours) e.ligne(`if (${this.essaiEnCours}.refuse) return ${this.essaiEnCours}.raison;`);
          else if (suivi) e.ligne(`if (${suivi}.refuse) ${this.arret}`);
          break;
        }
        case 'connexion': {
          // Le mot de passe est effacé de son champ dès l'envoi : il n'est
          // gardé nulle part. Si la connexion échoue, un message s'affiche et
          // la suite de l'événement ne s'exécute pas.
          const champ = action.motDePasse.type === 'champ' ? this.contexte.champs.get(action.motDePasse.id) : undefined;
          let motDePasse = x(action.motDePasse);
          if (champ) {
            e.ligne(`const motDePasseSaisi = ${champ};`);
            e.ligne(`${champ} = '';`);
            motDePasse = 'motDePasseSaisi';
          }
          // Dans « essayer », un refus lève son erreur : « si erreur » la reçoit.
          e.ligne(`if (!(await utilisateur.seConnecter(${x(action.email)}, ${motDePasse}${this.dansUnEssai ? ', true' : ''}))) return;`);
          break;
        }
        case 'essayer': {
          // Autour d'un événement qui peut refuser : le refus s'affiche et l'événement s'arrête. Une faute du code produit, elle, sort.
          if (action.implicite) {
            e.bloc('try {', () => this.ecrireActions(e, action.corps, locales, modifiees), '} catch (erreur) {');
            e.indenter(() => {
              e.ligne("if (erreur?.name !== 'Error') throw erreur;");
              if (action.siErreur.length) {
                e.ligne('const raison = erreur.message;');
                this.ecrireActions(e, action.siErreur, new Set([...locales, 'raison']), modifiees);
              }
              e.ligne(this.arret);
            });
            e.ligne('}');
            break;
          }
          // « essayer : … si erreur : … », comme sur le web : le bloc est une fonction qui rend la raison d'un échec.
          const n = ++this.essaisEcrits;
          const essai = `temoinEssai${n > 1 ? n : ''}`;
          const raison = `raisonEssai${n > 1 ? n : ''}`;
          const requetes = contientAppelServeur(action.corps);
          // « erreur.statut » : écrit seulement si « si erreur » le lit.
          const avecStatut = litLeStatut(action.siErreur), statut = `statutEssai${n > 1 ? n : ''}`;
          const lus = avecStatut ? ['raison', STATUT_DE_L_ERREUR] : ['raison'];
          // Dans une fonction ou un programme (code sans « await ») : un « try » ordinaire, où « rendre », « arreter »
          // et « passer au suivant » gardent leur sens.
          if (this.dansFonctionGlobale && (!requetes || this.requetesDirectes)) {
            e.bloc('try {', () => {
              const dansEssaiAvant = this.dansUnEssai;
              this.dansUnEssai = true;
              this.ecrireActions(e, action.corps, locales, modifiees);
              this.dansUnEssai = dansEssaiAvant;
            }, '} catch (erreur) {');
            e.indenter(() => {
              const relance = this.erreursARelancer();
              if (relance) e.ligne(`if (${relance}) throw erreur;`);
              e.ligne(`const raison = raisonHumalis(erreur);`);
              if (avecStatut) e.ligne(`const ${nomJs(STATUT_DE_L_ERREUR)} = erreur?.statut ?? null;`);
              this.ecrireActions(e, action.siErreur, new Set([...locales, ...lus]), modifiees);
            });
            e.ligne('}');
            break;
          }
          if (requetes) {
            // Ce que ses demandes y notent si elles sont refusées ; leur message se tait : c'est « si erreur » qui parle.
            e.ligne(`const ${essai} = { tait: true };`);
          }
          e.ligne(`let ${raison}${avecStatut ? `, ${statut}` : ''};`);
          e.ligne('try {');
          e.indenter(() =>
            e.bloc(`${raison} = ${contientRequete(action.corps) ? 'await (async ' : '('}() => {`, () => {
              const avant = this.essaiEnCours;
              const dansEssaiAvant = this.dansUnEssai;
              if (requetes) this.essaiEnCours = essai;
              this.dansUnEssai = true;
              this.ecrireActions(e, action.corps, locales, modifiees);
              this.essaiEnCours = avant;
              this.dansUnEssai = dansEssaiAvant;
              e.ligne('return undefined;');
            }, '})();'),
          );
          e.ligne('} catch (erreur) {');
          e.indenter(() => e.ligne(`${raison} = erreur instanceof Error ? erreur.message : String(erreur);${avecStatut ? ` ${statut} = erreur?.statut ?? null;` : ''}`));
          if (requetes) {
            e.ligne('} finally {');
            e.indenter(() => e.ligne(`${essai}.tait = false;`));
          }
          e.ligne('}');
          if (action.siErreur.length || this.formulaireEnCours) {
            e.bloc(`if (${raison} !== undefined) {`, () => {
              if (this.formulaireEnCours) e.ligne('$garder = true;');
              e.ligne(`const raison = ${raison};`);
              // Un envoi refusé n'est pas levé : le transport garde son statut avec sa raison.
              if (avecStatut) e.ligne(`const ${nomJs(STATUT_DE_L_ERREUR)} = ${requetes ? `${statut} === undefined ? ${essai}.statut ?? null : ${statut}` : statut};`);
              this.ecrireActions(e, action.siErreur, new Set([...locales, ...lus]), modifiees);
            });
          }
          break;
        }
        case 'deconnexion':
          e.ligne('await utilisateur.seDeconnecter();');
          break;
        case 'creationCompte':
          // Refusée (mot de passe faible, adresse mal écrite) : un message s'affiche (ou « si erreur » le reçoit) et la suite ne s'exécute pas.
          e.ligne(`if (!(await utilisateur.creerMonCompte(String(${x(action.email)}), String(${x(action.motDePasse)}), ${action.champs?.length ? `{ ${action.champs.map((c) => `${JSON.stringify(camel(c.champ))}: ${x(c.valeur)}`).join(', ')} }` : 'undefined'}${this.dansUnEssai ? ', true' : ''}))) return;`);
          break;
        case 'confirmationAdresse':
          e.ligne(`if (!(await utilisateur.confirmerMonAdresse(${this.dansUnEssai ? 'true' : ''}))) return;`);
          break;
        case 'reussiteExperience':
          // Une fois par personne ; l'envoi ne retient jamais la page (experiences.js).
          e.ligne(`reussiteExperience(${JSON.stringify(action.nom)});`);
          break;
        case 'suppressionCompte':
          // Refusée (mot de passe faux, dernier admin) : un message s'affiche (ou « si erreur » le reçoit) et la suite ne s'exécute pas.
          e.ligne(`if (!(await utilisateur.supprimerMonCompte(${action.motDePasse ? `String(${x(action.motDePasse)})` : 'undefined'}${this.dansUnEssai ? ', true' : ''}))) return;`);
          break;
        case 'si':
          e.bloc(`if (${conditionJs(action.test, this.contexte)}) {`, () => this.ecrireActions(e, action.alors, locales, modifiees),
            action.sinon.length > 0 ? '} else {' : '}');
          if (action.sinon.length > 0) {
            e.indenter(() => this.ecrireActions(e, action.sinon, locales, modifiees));
            e.ligne('}');
          }
          break;
        case 'repetition':
          locales.add(action.variable);
          // « pour chaque v dans m », m étant un canal (programme) : chaque valeur est attendue, jusqu'à « fermer m ».
          e.bloc(action.canal ? `for await (const ${nomJs(action.variable)} of valeursDuCanalHumalis(${x(action.liste)}, ${this.contexte.tacheCourante ?? 'undefined'})) {` : this.enteteDeBoucle(nomJs(action.variable), action.liste), () =>
            this.dansUneBoucle(() => this.ecrireActions(e, action.corps, locales, modifiees)),
          );
          break;
        case 'tantQue':
          e.bloc(`while (${conditionJs(action.test, this.contexte)}) {`, () => this.dansUneBoucle(() => this.ecrireActions(e, action.corps, locales, modifiees)));
          break;
        case 'repeter':
          // Le compteur porte un nom caché : une variable « fois » de l'auteur reste lisible dans la boucle.
          e.bloc(`for (let humalisFois = 0; humalisFois < ${x(action.fois)}; humalisFois++) {`, () => this.dansUneBoucle(() => this.ecrireActions(e, action.corps, locales, modifiees)));
          break;
        case 'arreter':
          // Dans une minuterie, « arreter » l'arrête pour de bon ; dans une boucle, il en sort.
          if (this.dansMinuterie) {
            e.ligne('arreter();');
            e.ligne('return;');
          } else {
            e.ligne('break;');
          }
          break;
        case 'passer':
          e.ligne('continue;');
          break;
        case 'selon': {
          // Une suite de « if » : le premier cas égal à la valeur.
          const valeur = x(action.valeur);
          const primitif = estPrimitifEgalJs(action.valeur, this.contexte);
          action.cas.forEach((c, i) => {
            const test = c.valeurs
              .map((v) => (primitif || estPrimitifEgalJs(v, this.contexte) ? `${valeur} === ${x(v)}` : `egauxHumalis(${valeur}, ${x(v)})`))
              .join(' || ');
            e.ligne(`${i === 0 ? '' : '} else '}if (${test}) {`);
            e.indenter(() => this.ecrireActions(e, c.corps, locales, modifiees));
          });
          if (action.sinon.length > 0) {
            e.ligne(action.cas.length > 0 ? '} else {' : '{');
            e.indenter(() => this.ecrireActions(e, action.sinon, locales, modifiees));
          }
          if (action.cas.length > 0 || action.sinon.length > 0) e.ligne('}');
          break;
        }
      }
    }
    this.reste = resteApres;
  }

  /** Une valeur écrite en texte, comme dans « {…} » : un nombre au format français. */
  protected enTexte(valeur: Valeur): string {
    const code = expressionJs(valeur, this.contexte);
    const type = typeDe(valeur, { types: this.contexte.types, champs: this.contexte.champs, sortes: this.contexte.sortes }).genre;
    return type === 'texte' ? code : type === 'nombre' ? `formaterNombre(${code})` : `String(${code})`;
  }

  /** La sentinelle (observée par humalis.js) et le bouton « Voir plus », qui appellent la même fonction. */
  protected voirPlusJs(id: string, fonction: string, bouton: string | null): string[] {
    return [
      `creer('div', { class: 'humalis-sentinelle', 'data-humalis': ${chaine(`${id}-bas`)}, 'aria-hidden': 'true', onbas: ${fonction} })`,
      ...(bouton === null
        ? []
        : [`creer('button', { type: 'button', class: 'humalis-voir-plus', 'data-humalis': ${chaine(`${id}-voir-plus`)}, onclick: ${fonction} }, ${bouton === 'Voir plus' && this.site.langues ? messageFixeEnCode('Voir plus', this.site.langues.map((l) => l.code)) : chaine(bouton)})`]),
    ];
  }

  /** Le corps d'une boucle : « arreter » y sort de la boucle, pas de la minuterie qui l'entoure. */
  protected dansUneBoucle(ecrire: () => void): void {
    const avant = this.dansMinuterie;
    const reste = this.reste;
    this.dansMinuterie = false;
    // Le tour suivant est une suite : un envoi refusé arrête la boucle.
    this.reste = true;
    ecrire();
    this.dansMinuterie = avant;
    this.reste = reste;
  }

  /** Un bloc joué plus tard (une minuterie, le bouton d'un message) : sa suite est à lui, pas à l'événement. */
  protected aPart(ecrire: () => void): void {
    const { reste, arret, formulaireEnCours } = this;
    Object.assign(this, { reste: false, arret: 'return;', formulaireEnCours: false });
    ecrire();
    Object.assign(this, { reste, arret, formulaireEnCours });
  }

  /**
   * Avant un envoi dont dépend la suite : l'objet que « serveur » marque si cet envoi-là est refusé. Compter tous les
   * échecs de la page ne suffit pas : une lecture ratée au même moment n'arrête pas un événement qui a réussi.
   */
  protected suivreEnvoi(e: Ecrivain): string | undefined {
    if (!this.reste) return undefined;
    const nom = `$envoi${++this.envoisSuivis}`;
    e.ligne(`const ${nom} = {};`);
    return nom;
  }

  /** « en meme temps : » : chaque action dans sa branche ; si l'une est refusée, les autres finissent et la suite s'arrête. */
  protected ecrireEnsemble(e: Ecrivain, corps: Action[], locales: Set<string>, modifiees: Set<string>, essai = this.essaiEnCours): void {
    const { reste, arret } = this;
    const suivis = this.envoisSuivis;
    const branches = new Ecrivain();
    // Dans un formulaire aussi, la suite (dont vider les champs) attend la réponse de toutes les branches.
    Object.assign(this, { arret: 'return true;' });
    for (const sous of corps) branches.bloc('(async () => {', () => this.ecrireActions(branches, [sous], locales, modifiees), '})(),');
    Object.assign(this, { reste, arret });
    const arretent = this.envoisSuivis > suivis;
    const n = this.envoisSuivis;
    e.bloc(`${arretent ? `const $ensemble${n} = ` : ''}await Promise.all([`, () => {
      for (const ligne of branches.texte().trimEnd().split('\n')) e.ligne(ligne);
    }, ']);');
    if (essai) e.ligne(`if (${essai}.refuse) return ${essai}.raison;`);
    else if (arretent) e.ligne(`if ($ensemble${n}.includes(true)) ${arret}`);
  }

  /** `{ email: champEmail, age }` : les données envoyées au serveur, comme sur le web. */
  protected donnees(valeurs: Valeur[], cles?: (string | undefined)[], versLeServeur = false): string {
    const paires = valeurs.map((v, i) => {
      const ecrite = cles?.[i];
      // Vers le serveur du programme, « page_lue = 0 » suit le nom du champ (pageLue) ; une API externe garde la clé écrite.
      const cle = ecrite !== undefined ? (/^[A-Za-z_]\w*$/.test(ecrite) ? (versLeServeur ? camel(ecrite) : ecrite) : JSON.stringify(ecrite)) : v.type === 'champ' ? (this.clesChamps.get(v.id) ?? camel(v.id)) : v.type === 'variable' ? nomJs(v.nom) : 'valeur';
      const valeur = expressionJs(v, this.contexte);
      return cle === valeur ? cle : `${cle}: ${valeur}`;
    });
    return `{ ${paires.join(', ')} }`;
  }

  /** L'adresse d'une page à paramètre : `produit.html?id=${…}`. */
  protected adresseAvec(page: string, args: { nom: string; valeur: Valeur }[]): string {
    const requete = args.map((a) => `${camel(a.nom)}=\${encodeURIComponent(String(${expressionJs(a.valeur, this.contexte)}))}`).join('&');
    return `\`${this.fichier(page)}?${requete}\``;
  }

  /** L'adresse d'une page : son fichier, écrit en clair quand on le connaît. */
  protected adresse(ecran: Valeur): string {
    const nom = texteLitteral(ecran);
    // « rediriger vers "https://…" » quitte le site : ce n'est pas le nom d'une page. Un autre schéma n'a pas d'adresse.
    if (nom !== undefined && /^[a-z][a-z0-9+.-]*:/i.test(nom.trim())) return /^(https?|mailto|tel):/i.test(nom.trim()) ? chaine(nom.trim()) : 'undefined';
    if (nom !== undefined) return chaine(this.fichier(nom));
    return `adresseDe(${expressionJs(ecran, this.contexte)})`;
  }

  /** « lien … vers site » à la compilation, comme adresseDuLien() dans humalis.js : le fichier d'une page connue, sinon l'adresse (ou nom.html). */
  protected fichierDeLAdresse(chemin: string): string {
    return this.site.fichiers.get(chemin) ?? (chemin === '' ? 'index.html' : /[.?#/]/.test(chemin) ? chemin : `${chemin}.html`);
  }

  /** Une page absente (déjà signalée par un avertissement) : le nom de la page, en .html. */
  protected fichier(nom: string): string {
    return this.site.fichiers.get(nom) ?? `${simplifier(nom) || 'index'}.html`;
  }

  // ─── La vue, en JavaScript ──────────────────────────────────────────────

  /** `return [ … ];` : les éléments d'un groupe, avec ses variables locales d'abord. */
  protected ecrireRetour(e: Ecrivain, noeuds: NoeudVue[]): void {
    for (const l of noeuds) {
      if (l.type === 'locale') e.ligne(`const ${nomJs(l.nom)} = ${expressionJs(l.valeur, this.contexte)};`);
    }
    e.ligne('return [');
    e.indenter(() => this.ecrireVue(e, noeuds));
    e.ligne('];');
  }

  /** Un groupe placé dans une expression : `[ … ]`, ou une petite fonction s'il a des variables locales. */
  protected ecrireGroupe(e: Ecrivain, noeuds: NoeudVue[], ouverture: string, fermeture: string): void {
    if (noeuds.some((n) => n.type === 'locale')) {
      e.bloc(`${ouverture}(() => {`, () => this.ecrireRetour(e, noeuds), `})()${fermeture}`);
    } else {
      e.bloc(`${ouverture}[`, () => this.ecrireVue(e, noeuds), `]${fermeture}`);
    }
  }

  protected ecrireVue(e: Ecrivain, noeuds: NoeudVue[]): void {
    for (const noeud of noeuds) {
      switch (noeud.type) {
        case 'element': {
          const element = this.elementJs(noeud);
          if (this.montres.has(noeud.id) || this.caches.has(noeud.id)) {
            e.ligne(`...(visibilite[${chaine(noeud.id)}] ? [${element}] : []),`);
          } else {
            e.ligne(`${element},`);
          }
          break;
        }
        case 'condition': {
          e.ligne(`...(${conditionJs(noeud.test, this.contexte)}`);
          e.indenter(() => {
            this.ecrireGroupe(e, noeud.alors, '? ', '');
            if (noeud.sinon.length > 0) this.ecrireGroupe(e, noeud.sinon, ': ', '),');
            else e.ligne(': []),');
          });
          break;
        }
        case 'repetition': {
          const debut = this.enteteDeLignes(noeud);
          if (noeud.corps.some((n) => n.type === 'locale')) {
            e.bloc(`${debut}{`, () => this.ecrireRetour(e, noeud.corps), '}),');
          } else {
            e.bloc(`${debut}[`, () => this.ecrireVue(e, noeud.corps), ']),');
          }
          break;
        }
        case 'widget':
          this.ecrireEnfantJs(e, this.avatarCliquable(noeud, arbreWidget(noeud.genre, this.aide(noeud, this.environnement())), this.environnement()));
          break;
        case 'carte':
          this.carteJs(e, noeud);
          break;
        case 'marqueur':
          // Écrit par sa carte.
          break;
        case 'fenetre': {
          // Fermée au départ ; « montrer » l'ouvre ; Échap, la croix ou un clic à côté la ferment (humalis.fenetre).
          const reglages = [
            `titre: ${chaine(noeud.titre)}`,
            ...(noeud.description !== undefined ? [`description: ${chaine(noeud.description)}`] : []),
            ...(noeud.obligatoire ? ['obligatoire: true'] : []),
            ...(noeud.classes.length > 0 ? [`classes: ${chaine(noeud.classes.join(' '))}`] : []),
            `ouverte: visibilite[${chaine(noeud.id)}]`,
            `fermer: () => { visibilite = { ...visibilite, ${chaine(noeud.id)}: false }; }`,
          ];
          this.ecrireGroupe(e, noeud.corps, `fenetre(${chaine(noeud.id)}, { ${reglages.join(', ')} }, ...`, '),');
          break;
        }
        case 'graphique':
          e.ligne(`${appelGraphique(noeud, (v) => expressionJs(v, this.contexte))},`);
          break;
        case 'codeDocumentation':
          const frappe = attributsFrappe(noeud);
          const marques = frappe ? `, 'data-humalis-frappe': '${frappe.frappe}', 'data-humalis-frappe-cle': '${frappe.cle}'` : '';
          e.ligne(`creer('div', { class: 'humalis-bloc-code-conteneur' }, creer('pre', { class: 'humalis-bloc-code${frappe ? ` ${frappe.classe}` : ''}', 'data-langage': ${chaine(noeud.langage ?? '')}${marques} }, (() => { const code = document.createElement('code'); code.innerHTML = ${chaine(colorerCodeHumalis(noeud.code, noeud.langage))}; return code; })()), creer('button', { type: 'button', onclick: () => copier(${chaine(noeud.code)}) }, ${messageEnCode(this.messageCopier(), chaine)})),`);
          break;
        case 'tableauDocumentation': {
          const cellule = (valeur: Valeur, balise: string) => `creer('${balise}', {}, ${this.contenuAccentJs(valeur, 'texte')})`;
          const rang = (valeurs: Valeur[], balise: string) => `creer('tr', {}, ${valeurs.map((v) => cellule(v, balise)).join(', ')})`;
          e.ligne(`creer('div', { class: 'humalis-tableau-conteneur' }, creer('table', {}, creer('caption', {}, ${this.contenuAccentJs(noeud.legende, 'texte')}), creer('thead', {}, ${rang(noeud.colonnes, 'th')}), creer('tbody', {}, ${noeud.rangees.map((r) => rang(r, 'td')).join(', ')}))),`);
          break;
        }
        case 'bloc': {
          if (noeud.genre === 'liste' || noeud.genre === 'listeNumerotee') {
            const balise = noeud.genre === 'liste' ? 'ul' : 'ol';
            e.ligne(`creer('${balise}', { ${this.repereObjetJs(noeud.ligne)}class: 'humalis-liste' },`);
            e.indenter(() => noeud.corps.forEach((enfant) => {
              if (enfant.type === 'repetition') {
                const debut = this.enteteDeLignes(enfant);
                e.bloc(`${debut}[`, () => this.ecrireGroupe(e, enfant.corps, "creer('li', {}, ...", '),'), ']),');
              } else this.ecrireGroupe(e, [enfant], "creer('li', {}, ...", '),');
            }));
            e.ligne('),');
            break;
          }
          if (COMPOSITES.has(noeud.genre)) {
            this.ecrireEnfantJs(e, arbreComposite(this.aideComposite(noeud, this.environnement())));
            break;
          }
          const balise = BALISES_BLOC[noeud.genre] ?? 'div';
          // « menu repliable » : le bouton « Menu » en premier enfant (l'écouteur est dans humalis.js).
          const bouton = estRepliable(noeud) ? `creer('button', { type: 'button', class: 'humalis-menu-bouton', 'aria-expanded': 'false', 'aria-label': 'Menu' }, creer('span', { class: 'humalis-menu-icone', 'aria-hidden': 'true' })), ` : '';
          // « ligne avec style "nuit" si nuit : » : la classe suit la condition.
          const classesJs = [chaine(classesDuBloc(noeud)), ...(noeud.classesSi ?? []).map((c) => `((${conditionJs(c.si, this.contexte)}) ? ${chaine(` ${c.classes.join(' ')}`)} : '')`)].join(' + ');
          const gestes = noeud.id !== undefined ? this.gestesDesBlocs.get(noeud.id) : undefined;
          const reglee = noeud.largeurReglable !== undefined ? nomJs(noeud.largeurReglable) : undefined;
          const versions = reglee && this.site.langues && messageEnLangues('Régler la largeur', this.site.langues.map((l) => l.code));
          const avantGestes = `${reglee ? 'largeurReglable(' : ''}${gestes ? 'glisserHumalis(' : ''}`;
          const apresGestes = `${gestes ? `, { ${Object.entries(gestes).map(([s, f]) => `${s}: ${f}`).join(', ')} })` : ''}${reglee ? `, { lire: () => ${reglee}, ecrire: (n) => { ${reglee} = n; }, depart: ${noeud.largeurDeDepart ?? 'null'}, nom: () => ${noeud.nomDuBord ? contenuJs(noeud.nomDuBord, this.contexte) : versions ? messageEnCode(versions, chaine) : chaine('Régler la largeur')}${noeud.aideDuBord ? `, aide: () => ${contenuJs(noeud.aideDuBord, this.contexte)}` : ''}, repere: ${chaine(`largeur_ligne_${noeud.ligne}`)} })` : ''}`;
          this.ecrireGroupe(e, noeud.corps, `${avantGestes}creer('${balise}', { ${this.repereObjetJs(noeud.ligne)}class: ${classesJs} }, ${bouton}...`, `)${apresGestes},`);
          // « arrive en bas de » ce bloc : la sentinelle observée et le vrai bouton « Voir plus », tant que la condition est vraie.
          const bas = noeud.id !== undefined ? this.basDesBlocs.get(noeud.id) : undefined;
          if (bas) {
            const enfants = this.voirPlusJs(noeud.id!, bas.fonction, bas.gestionnaire.bouton ?? null);
            const tantQue = bas.gestionnaire.tantQue ? conditionJs(bas.gestionnaire.tantQue, this.contexte) : undefined;
            if (tantQue) e.ligne(`...(${tantQue} ? [${enfants.join(', ')}] : []),`);
            else enfants.forEach((enfant) => e.ligne(`${enfant},`));
          }
          break;
        }
        case 'formulaire': {
          // Entrée ou le bouton envoient le formulaire, sans recharger la page.
          const soumission = this.formulaires.get(noeud.id)?.soumission ?? '() => {}';
          const ouverture = `creer('form', { ${this.repereObjetJs(noeud.ligne)}'data-humalis': ${chaine(noeud.id)}, class: ${chaine(['humalis-formulaire', ...(noeud.classes ?? [])].join(' '))}, novalidate: true, onsubmit: ${soumission} }, ...`;
          if (this.montres.has(noeud.id) || this.caches.has(noeud.id)) {
            this.ecrireGroupe(e, noeud.corps, `...(visibilite[${chaine(noeud.id)}] ? [${ouverture}`, ')] : []),');
          } else {
            this.ecrireGroupe(e, noeud.corps, ouverture, '),');
          }
          break;
        }
        case 'composant': {
          const proprietes = noeud.proprietes.map((p) => `${nomJs(p.nom)}: ${expressionJs(p.valeur, this.contexte)}`);
          e.ligne(`...${noeud.nom}(${proprietes.length ? `{ ${proprietes.join(', ')} }` : ''}),`);
          break;
        }
        case 'locale':
          // Écrite au début de son groupe (ecrireRetour).
          break;
      }
    }
  }

  /** `creer('p', { … }, contenu)`. */
  protected elementJs(noeud: Element): string {
    const commun = (avant: [string, string][] = []): [string, string][] => {
      const liste: [string, string][] = [...this.repereJs(noeud.ligne), ...avant, ["'data-humalis'", chaine(noeud.id)]];
      const classes = this.classes(noeud);
      // « avec style "allume" si nuit » : la classe suit la condition.
      if (noeud.classesSi?.length) liste.push(['class', [chaine(classes), ...noeud.classesSi.map((c) => `((${conditionJs(c.si, this.contexte)}) ? ${chaine(`${classes ? ' ' : ''}${c.classes.join(' ')}`)} : '')`)].join(' + ')]);
      else if (classes) liste.push(['class', chaine(classes)]);
      // « avec annonce » : un lecteur d'écran lit l'élément quand il change.
      if (noeud.annonce) liste.push(["'aria-live'", "'polite'"], ["'aria-atomic'", "'true'"]);
      for (const [nom, valeur] of attributsRaccourci(noeud)) liste.push([chaine(nom), chaine(valeur)]);
      liste.push(...this.evenementsDe(noeud.id));
      return liste;
    };
    const objet = (liste: [string, string][]) => `{ ${liste.map(([n, v]) => `${n}: ${v}`).join(', ')} }`;
    // Une icône avant le texte (avec icone "panier") : un enfant de plus, avant le contenu.
    const lucideIcone = noeud.reglages?.icone ? chercherIcone(noeud.reglages.icone)?.lucide : undefined;
    const seule = noeud.reglages?.seule === true;
    // « bouton "E" avec description "Ouvrir le profil" » : le nom lu, dans la langue courante ; sinon celui d'une icône seule.
    const nomLu = noeud.genre === 'bouton' && noeud.reglages?.description !== undefined
      ? (noeud.reglages.descriptionValeur ? contenuJs(noeud.reglages.descriptionValeur, this.contexte) : noeud.reglages.descriptionLangues ? messageEnCode(noeud.reglages.descriptionLangues, chaine) : chaine(noeud.reglages.description))
      : seule ? contenuJs(noeud.contenu, this.contexte) : undefined;
    // « icone ("soleil" si theme est sombre sinon "lune") » : le choix, refait à chaque dessin.
    const choix = noeud.reglages?.iconeValeur;
    // Sans texte à côté, l'icône n'a pas de marge.
    const classeIcone = chaine(seule ? 'humalis-icone humalis-icone-seule' : 'humalis-icone');
    const iconeJs = choix ? codeDuChoix(choix, (t) => conditionJs(t, this.contexte), (nom) => `icone(${chaine(lucideDe(nom))}, ${classeIcone})`) : lucideIcone ? `icone(${chaine(lucideIcone)}, ${classeIcone})` : undefined;
    const contenu = seule && iconeJs ? iconeJs :
      (iconeJs ? `${iconeJs}, ` : '') +
      (this.textesChanges.has(noeud.id)
        ? `textes[${chaine(noeud.id)}] ?? ${contenuJs(noeud.contenu, this.contexte)}`
        : this.contenuAccentJs(noeud.contenu, noeud.genre));

    switch (noeud.genre) {
      case 'titre':
      case 'soustitre':
        return `creer('h${this.niveaux.get(noeud) ?? 1}', ${objet(commun())}, ${contenu})`;
      case 'texte':
        if (noeud.miseEnForme) {
          const attributs = commun().map(([nom, v]): [string, string] => (nom === 'class' || nom === "'class'" ? [nom, `'humalis-mise-en-forme ' + (${v})`] : [nom, v]));
          if (!attributs.some(([nom]) => nom === 'class' || nom === "'class'")) attributs.push(['class', "'humalis-mise-en-forme'"]);
          return `mettreEnForme(creer('div', ${objet(attributs)}), ${this.textesChanges.has(noeud.id) ? `textes[${chaine(noeud.id)}] ?? ` : ''}${contenuJs(noeud.contenu, this.contexte)})`;
        }
        return `creer('p', ${objet(commun())}, ${contenu})`;
      case 'bouton': {
        // Le bouton d'un formulaire l'envoie (Entrée aussi) ; un bouton qui a son propre clic garde son clic.
        const envoie = this.formulaireDe.has(noeud.id) && !this.evenements.has(noeud.id);
        return `creer('button', ${objet(commun([['type', envoie ? "'submit'" : "'button'"], ...(nomLu !== undefined ? ([['\'aria-label\'', nomLu]] as [string, string][]) : []), ...this.desactiveJs(noeud), ...this.enfonceJs(noeud)]))}, ${contenu})`;
      }
      case 'lien': {
        // « lien … vers site » : https, http, mailto et tel tels quels ; un autre schéma, sans adresse ; le reste, une page du site.
        const vers = noeud.adresseValeur
          ? `adresseDuLien(${expressionJs(noeud.adresseValeur, this.contexte)})`
          : noeud.externe !== undefined
            ? chaine(noeud.externe)
            : noeud.arguments && noeud.cible !== undefined ? this.adresseAvec(noeud.cible, noeud.arguments) : chaine(this.fichier(noeud.cible ?? ''));
        const onglet: [string, string][] = noeud.nouvelOnglet ? [['target', "'_blank'"], ['rel', "'noopener noreferrer'"]] : [];
        return `creer('a', ${objet(commun([['href', vers], ...onglet]))}, ${contenu})`;
      }
      case 'image': {
        const srcJs = this.sourceImageJs(noeud.contenu);
        if (noeud.image) {
          const img = `creer('img', ${objet(commun(this.attributsImage(noeud.image, noeud.contenu, (v) => expressionJs(v, this.contexte), chaine, (n) => `'${n}'`, srcJs)))})`;
          return noeud.image.zoom ? `zoomHumalis(${img})` : img;
        }
        const source = texteLitteral(noeud.contenu);
        const src = srcJs;
        return `creer('img', ${objet(commun([['src', src], ['alt', chaine(noeud.reglages?.decoratif ? '' : noeud.reglages?.description ?? alt(source))], ...(noeud.reglages?.decoratif ? [['aria-hidden', "'true'"] as [string, string]] : [])]))})`;
      }
      case 'champ':
        return this.champJs(noeud, commun, objet, contenu);
    }
  }

  /** « avec enfonce [si …] » : aria-pressed ("true" ou "false"), recalculé à chaque rendu. */
  protected enfonceJs(noeud: Element): [string, string][] {
    return noeud.enfonce ? [["'aria-pressed'", noeud.enfonce === true ? "'true'" : `String(Boolean(${conditionJs(noeud.enfonce, this.contexte)}))`]] : [];
  }

  protected enfonceHtml(noeud: Element, env: Environnement | null): [string, string][] {
    if (!noeud.enfonce) return [];
    return [['aria-pressed', noeud.enfonce === true || (env && verifier(noeud.enfonce, env, new Map())) ? 'true' : 'false']];
  }

  /** « avec desactive [si …] » : l'attribut disabled, recalculé à chaque rendu. */
  protected desactiveJs(noeud: Element): [string, string][] {
    return noeud.desactive ? [['disabled', noeud.desactive === true ? 'true' : conditionJs(noeud.desactive, this.contexte)]] : [];
  }

  /** Le même attribut dans le HTML de départ, avec les valeurs de départ. */
  protected desactiveHtml(noeud: Element, env: Environnement | null): [string, string][] {
    return noeud.desactive === true || (noeud.desactive && env && verifier(noeud.desactive, env, new Map())) ? [['disabled', '']] : [];
  }

  /** Un champ, selon sa sorte : saisie d'une ligne, texte long, case, choix ou liste (comme sur le web). */
  protected champJs(
    noeud: Element,
    commun: (avant?: [string, string][]) => [string, string][],
    objet: (liste: [string, string][]) => string,
    contenu: string,
  ): string {
    const variable = this.contexte.champs.get(noeud.id)!;
    const saisie = noeud.saisie;
    const sorte = saisie?.sorte ?? 'texte';
    const lu = `(evenement) => { ${variable} = evenement.target.value; }`;
    const libelle = saisie?.obligatoire ? `creer('span', {}, ${contenu}, ${ETOILE_JS})` : contenu;
    const options = (liste: [string, string][]) => {
      if (saisie?.obligatoire) liste.push(['required', 'true']);
      if (saisie?.indiceValeur && sorte !== 'liste') liste.push(['placeholder', expressionJs(saisie.indiceValeur, this.contexte)]);
      else if (saisie?.indice !== undefined && sorte !== 'liste') liste.push(['placeholder', saisie.indiceLangues ? messageEnCode(saisie.indiceLangues, chaine) : chaine(saisie.indice)]);
      if (saisie?.minimum !== undefined) liste.push(['min', String(saisie.minimum)]);
      if (saisie?.maximum !== undefined) liste.push(['max', String(saisie.maximum)]);
      liste.push(...this.desactiveJs(noeud));
      return liste;
    };
    // « "Haute" valeur "haute" » : le texte que la personne lit, au rang de sa valeur.
    // « $valeur » et « $rang » : aucune variable du programme ne peut porter ces noms, l'étiquette lit donc toujours les siennes.
    const rang = saisie?.etiquettes ? ', $rang' : '', texteLu = saisie?.etiquettes ? `(${expressionJs(saisie.etiquettes, this.contexte)})[$rang]` : '$valeur';
    switch (sorte) {
      case 'case': {
        const liste = options(commun([['type', "'checkbox'"], ...(saisie?.interrupteur ? [['role', "'switch'"] as [string, string]] : [])]));
        liste.push(['checked', variable], ['oninput', `(evenement) => { ${variable} = evenement.target.checked; }`]);
        return `creer('label', { class: 'humalis-case${saisie?.interrupteur ? ' humalis-interrupteur' : ''}' }, creer('input', ${objet(liste)}), ${libelle})`;
      }
      case 'choix': {
        const parmi = saisie?.parmi ? expressionJs(saisie.parmi, this.contexte) : '[]';
        // Les boutons radio d'une ligne forment leur propre groupe.
        const ligne = /\[(\w+)\]$/.exec(variable)?.[1];
        const groupe_ = ligne ? `${chaine(`${noeud.id}-`)} + ${ligne}` : chaine(noeud.id);
        const radio = `creer('input', { type: 'radio', name: ${groupe_}, value: $valeur, checked: ${variable} === $valeur, oninput: () => { ${variable} = $valeur; } })`;
        const classes = this.classes(noeud);
        const groupe: [string, string][] = [...this.repereJs(noeud.ligne), ["'data-humalis'", chaine(noeud.id)], ['class', chaine(classes ? `${classes} humalis-choix` : 'humalis-choix')], ...this.evenementsDe(noeud.id), ...this.desactiveJs(noeud)];
        return `creer('fieldset', ${objet(groupe)}, creer('legend', {}, ${libelle}), ...${parmi}.map(($valeur${rang}) => creer('label', {}, ${radio}, ${texteLu})))`;
      }
      case 'liste': {
        const parmi = saisie?.parmi ? expressionJs(saisie.parmi, this.contexte) : '[]';
        const liste = options(commun());
        liste.push(['oninput', lu]);
        const premiere = `creer('option', { value: '', selected: ${variable} === '' }, ${saisie?.indiceLangues ? messageEnCode(saisie.indiceLangues, chaine) : chaine(saisie?.indice ?? 'Choisissez…')})`;
        return `creer('label', { class: 'humalis-champ' }, ${libelle}, creer('select', ${objet(liste)}, ${premiere}, ...${parmi}.map(($valeur${rang}) => creer('option', { value: $valeur, selected: ${variable} === $valeur }, ${texteLu}))))`;
      }
      case 'texteLong':
      case 'code': {
        const code = sorte === 'code';
        const aide = this.site.langues && messageEnLangues(AIDE_ZONE_DE_CODE, this.site.langues.map((l) => l.code));
        const liste = options(commun(code ? [['rows', '12'], ["'data-humalis-code'", "'true'"], ['spellcheck', "'false'"], ['autocorrect', "'off'"], ['autocapitalize', "'off'"], ['title', aide ? messageEnCode(aide, chaine) : chaine(AIDE_ZONE_DE_CODE)]] : [['rows', '4']]));
        liste.push(['value', variable], ['oninput', lu]);
        return `creer('label', { class: 'humalis-champ' }, ${libelle}, creer('textarea', ${objet(liste)}))`;
      }
      default: {
        // Les champs de « se connecter » gardent le rôle que le navigateur connaît (username, current-password).
        const genre = this.genreChamp(noeud) ?? TYPES_SAISIE[sorte];
        const liste = commun();
        if (genre) liste.push(['type', chaine(genre.type)]);
        if (genre?.autocomplete) liste.push(['autocomplete', chaine(genre.autocomplete)]);
        options(liste);
        liste.push(['value', variable], ['oninput', lu]);
        return `creer('label', { class: 'humalis-champ' }, ${libelle}, creer('input', ${objet(liste)}))`;
      }
    }
  }

  /**
   * Les attributs d'une image, dans le même ordre pour le HTML de départ et le script :
   * la copie locale, la description (vide si décorative), les dimensions lues, la priorité, les proportions.
   * `valeur` traduit une valeur, `texte` écrit un texte fixe (entre guillemets pour le script).
   */
  protected attributsImage(image: ImageRI, contenu: Valeur, valeur: (v: Valeur) => string, texte: (t: string) => string, cle: (n: string) => string = (n) => n, source?: string): [string, string][] {
    const info = image.locale !== undefined ? this.site.medias?.get(image.locale) : undefined;
    const attributs: [string, string][] = [
      [cle('src'), image.locale !== undefined ? texte(`images/${nomDeLaCopie(image.locale)}`) : source ?? valeur(contenu)],
      [cle('alt'), image.description ? valeur(image.description) : texte('')],
    ];
    if (info?.largeur && info.hauteur) attributs.push([cle('width'), texte(String(info.largeur))], [cle('height'), texte(String(info.hauteur))]);
    attributs.push(image.prioritaire ? [cle('fetchpriority'), texte('high')] : [cle('loading'), texte('lazy')], [cle('decoding'), texte('async')]);
    if (!image.description) attributs.push([cle('aria-hidden'), texte('true')]);
    if (image.proportions) attributs.push([cle('style'), texte(`aspect-ratio: ${image.proportions[0]} / ${image.proportions[1]}`)]);
    return attributs;
  }

  protected racineImage: '/' | '' = '';

  /** La source d'une image dans le script : un chemin local lu dans une variable ou les données part de la racine du site. */
  protected sourceImageJs(contenu: Valeur): string {
    const fixe = texteLitteral(contenu);
    return fixe !== undefined ? chaine(imageDuSite(fixe, this.racineImage) ?? '') : `imageDuSite(${expressionJs(contenu, this.contexte)})`;
  }

  protected classes(noeud: Element): string {
    // Les styles nommés d'abord, puis les classes CSS de l'utilisateur, comme sur le web.
    return [...noeud.options.map((o) => `humalis-${o.nom}-${o.valeur}`), ...noeud.classes].join(' ');
  }

  protected genreChamp(noeud: Element): { type: string; autocomplete: string } | undefined {
    if (this.champsMotDePasse.has(noeud.id)) return { type: 'password', autocomplete: 'current-password' };
    if (this.champsEmail.has(noeud.id)) return { type: 'email', autocomplete: 'username' };
    return undefined;
  }

  // ─── La vue, en HTML de départ ──────────────────────────────────────────

  /** Les valeurs de départ de la page : variables, partagées, calculs. */
  protected environnement(): Environnement {
    const env = new Environnement(this.contexte.types);
    // Un paramètre de l'adresse n'est connu qu'à l'ouverture de la page : vide au départ.
    for (const p of this.ecran.parametresAdresse ?? []) env.definir(p, '');
    // Un filtre aussi : rien au départ.
    for (const f of this.ecran.filtres ?? []) env.definir(f.nom, null);
    // Le HTML de départ est écrit dans la première langue du site.
    if (this.site.langues) env.definir('langue', this.site.langues[0].code);
    for (const e of [...this.site.partages, ...this.ecran.etat]) env.definir(e.nom, evaluer(e.initiale, env));
    for (const c of this.ecran.calculs) env.definirCalcul(c.nom, c.valeur);
    return env;
  }

  protected ecrireHtml(noeuds: NoeudVue[], env: Environnement, lignes: string[]): void {
    for (const noeud of noeuds) {
      switch (noeud.type) {
        case 'element':
          // Un élément que l'on montre est caché au départ.
          if (!this.montres.has(noeud.id)) lignes.push(this.elementHtml(noeud, env));
          break;
        case 'condition':
          // « selon l'experience … » : la variante dépend de la personne, le HTML de départ laisse la place vide.
          if (litUneExperience(noeud.test)) break;
          this.ecrireGroupeHtml(verifier(noeud.test, env, this.contexte.champs) ? noeud.alors : noeud.sinon, env, lignes);
          break;
        case 'repetition': {
          const liste = evaluer(noeud.liste, env);
          for (const element of Array.isArray(liste) ? liste : []) {
            this.ecrireGroupeHtml(noeud.corps, env.enfant().definir(noeud.variable, element), lignes);
          }
          break;
        }
        case 'widget':
          this.ecrireEnfantHtml(this.avatarCliquable(noeud, arbreWidget(noeud.genre, this.aide(noeud, env)), env), env, lignes);
          break;
        case 'carte':
          this.carteHtml(noeud, env, lignes);
          break;
        case 'marqueur':
          // Écrit par sa carte.
          break;
        case 'fenetre': {
          // Écrite fermée (sans « open ») : le HTML de départ est celui d'une page sans fenêtre ouverte. Dans un composant répété,
          // chaque exemplaire a ses identifiants (« -2 », « -3 »…), comme fenetre() les donne ensuite.
          const rang = (this.fenetresEcrites.get(noeud.id) ?? 0) + 1;
          this.fenetresEcrites.set(noeud.id, rang);
          const unique = rang > 1 ? `${noeud.id}-${rang}` : noeud.id;
          lignes.push(`<dialog${attributs([['data-humalis', noeud.id], ['class', ['humalis-fenetre', ...noeud.classes].join(' ')], ['aria-labelledby', `${unique}-titre`], ['aria-describedby', noeud.description !== undefined ? `${unique}-description` : undefined]])}>`);
          lignes.push('<div class="humalis-fenetre-contenu">');
          lignes.push(`<h2${attributs([['id', `${unique}-titre`]])}>${echapperTexte(noeud.titre)}</h2>`);
          if (noeud.description !== undefined) lignes.push(`<p${attributs([['id', `${unique}-description`]])}>${echapperTexte(noeud.description)}</p>`);
          this.ecrireGroupeHtml(noeud.corps, env, lignes);
          lignes.push('<button type="button" class="humalis-fenetre-fermer" aria-label="Fermer">×</button>');
          lignes.push('</div>');
          lignes.push('</dialog>');
          break;
        }
        case 'graphique':
          lignes.push(htmlGraphique(noeud, (v) => this.initial(v, env), (v) => this.texteInitial(v, env)));
          break;
        case 'codeDocumentation':
          const frappe = attributsFrappe(noeud);
          const marques = frappe ? ` data-humalis-frappe="${frappe.frappe}" data-humalis-frappe-cle="${frappe.cle}"` : '';
          lignes.push(`<div class="humalis-bloc-code-conteneur"><pre class="humalis-bloc-code${frappe ? ` ${frappe.classe}` : ''}" data-langage="${echapperTexte(noeud.langage ?? '')}"${marques}><code>${colorerCodeHumalis(noeud.code, noeud.langage)}</code></pre><button type="button">${echapperTexte(this.messageCopier()[0].texte)}</button></div>`);
          break;
        case 'tableauDocumentation': {
          const cellule = (v: Valeur, balise: string) => `<${balise}>${this.contenuAccentHtml(v, 'texte', env)}</${balise}>`;
          lignes.push('<div class="humalis-tableau-conteneur"><table>');
          lignes.push(`<caption>${this.contenuAccentHtml(noeud.legende, 'texte', env)}</caption><thead><tr>${noeud.colonnes.map((v) => cellule(v, 'th')).join('')}</tr></thead><tbody>`);
          for (const rangee of noeud.rangees) lignes.push(`<tr>${rangee.map((v) => cellule(v, 'td')).join('')}</tr>`);
          lignes.push('</tbody></table></div>');
          break;
        }
        case 'bloc': {
          if (noeud.genre === 'liste' || noeud.genre === 'listeNumerotee') {
            const balise = noeud.genre === 'liste' ? 'ul' : 'ol';
            lignes.push(`<${balise}${attributs([this.repereHtml(noeud.ligne)])} class="humalis-liste">`);
            for (const enfant of noeud.corps) {
              if (enfant.type === 'repetition') {
                const valeurs = evaluer(enfant.liste, env);
                for (const valeur of Array.isArray(valeurs) ? valeurs : []) {
                  lignes.push('<li>');
                  this.ecrireGroupeHtml(enfant.corps, env.enfant().definir(enfant.variable, valeur), lignes);
                  lignes.push('</li>');
                }
                continue;
              }
              lignes.push('<li>');
              this.ecrireGroupeHtml([enfant], env, lignes);
              lignes.push('</li>');
            }
            lignes.push(`</${balise}>`);
            break;
          }
          if (COMPOSITES.has(noeud.genre)) {
            this.ecrireEnfantHtml(arbreComposite(this.aideComposite(noeud, env)), env, lignes);
            break;
          }
          const balise = BALISES_BLOC[noeud.genre] ?? 'div';
          const vraies = (noeud.classesSi ?? []).filter((c) => verifier(c.si, env, new Map())).flatMap((c) => c.classes);
          lignes.push(`<${balise}${attributs([this.repereHtml(noeud.ligne), ['class', [classesDuBloc(noeud), ...vraies].join(' ')]])}>`);
          if (estRepliable(noeud)) lignes.push('<button type="button" class="humalis-menu-bouton" aria-expanded="false" aria-label="Menu"><span class="humalis-menu-icone" aria-hidden="true"></span></button>');
          this.ecrireGroupeHtml(noeud.corps, env, lignes);
          lignes.push(`</${balise}>`);
          const bas = noeud.id !== undefined ? this.basDesBlocs.get(noeud.id) : undefined;
          if (bas && (!bas.gestionnaire.tantQue || verifier(bas.gestionnaire.tantQue, env, this.contexte.champs))) {
            lignes.push(`<div class="humalis-sentinelle" data-humalis="${noeud.id}-bas" aria-hidden="true"></div>`);
            if (bas.gestionnaire.bouton !== null) lignes.push(`<button type="button" class="humalis-voir-plus" data-humalis="${noeud.id}-voir-plus">${echapperTexte(bas.gestionnaire.bouton ?? 'Voir plus')}</button>`);
          }
          break;
        }
        case 'formulaire': {
          // Un formulaire que l'on montre est caché au départ.
          if (this.montres.has(noeud.id)) break;
          lignes.push(`<form${attributs([this.repereHtml(noeud.ligne), ['data-humalis', noeud.id], ['class', ['humalis-formulaire', ...(noeud.classes ?? [])].join(' ')], ['novalidate', 'true']])}>`);
          this.ecrireGroupeHtml(noeud.corps, env, lignes);
          lignes.push('</form>');
          break;
        }
        case 'composant': {
          const composant = this.site.composants.get(noeud.nom);
          if (!composant) throw new Error(`le composant « ${noeud.nom} » n'est pas écrit en Humalis`);
          const proprietes = new Map(noeud.proprietes.map((p) => [p.nom, evaluer(p.valeur, env)]));
          htmlDuComposant(composant, this.site, proprietes, lignes);
          break;
        }
        case 'locale':
          break;
      }
    }
  }

  protected ecrireGroupeHtml(noeuds: NoeudVue[], env: Environnement, lignes: string[]): void {
    const dedans = env.enfant();
    for (const l of noeuds) if (l.type === 'locale') dedans.definir(l.nom, evaluer(l.valeur, dedans));
    this.ecrireHtml(noeuds, dedans, lignes);
  }

  // ─── Les éléments d'écran (widgets.ts) ──────────────────────────────────

  protected initial(valeur: Valeur, env: Environnement): unknown {
    try {
      return evaluer(valeur, env);
    } catch {
      return undefined;
    }
  }

  protected contenuAccentJs(valeur: Valeur, genre: string): string {
    if (valeur.type !== 'texte' || !['titre', 'soustitre', 'texte'].includes(genre)) return contenuJs(valeur, this.contexte);
    const parties = (liste: typeof valeur.parties) => liste.map((p) => 'texte' in p
      ? p.accent ? `creer('span', { class: 'humalis-accent' }, ${chaine(p.texte)})` : p.code ? `creer('code', { class: 'humalis-code-ligne' }, ${chaine(p.texte)})` : chaine(p.texte)
      : contenuJs({ type: 'texte', parties: [p] }, this.contexte)).join(', ');
    const accent = (liste: typeof valeur.parties) => liste.some((p) => 'texte' in p && (p.accent || p.code));
    if (!accent(valeur.parties) && !valeur.versions?.some((v) => accent(v.parties))) return contenuJs(valeur, this.contexte);
    if (valeur.versions) return `...(${valeur.versions.slice(1).map((v) => `langue() === ${chaine(v.code)} ? [${parties(v.parties)}] : `).join('')}[${parties(valeur.versions[0].parties)}])`;
    return parties(valeur.parties);
  }

  protected contenuAccentHtml(valeur: Valeur, genre: string, env: Environnement): string {
    if (valeur.type !== 'texte' || !['titre', 'soustitre', 'texte'].includes(genre) || !valeur.parties.some((p) => 'texte' in p && (p.accent || p.code))) return echapperTexte(texteDe(valeur, env, this.contexte.champs));
    return valeur.parties.map((p) => {
      const texte = echapperTexte('texte' in p ? p.texte : texteDe({ type: 'texte', parties: [p] }, env, this.contexte.champs));
      return 'texte' in p && p.accent ? `<span class="humalis-accent">${texte}</span>` : 'texte' in p && p.code ? `<code class="humalis-code-ligne">${texte}</code>` : texte;
    }).join('');
  }

  protected texteInitial(valeur: Valeur, env: Environnement): string {
    try {
      return texteDe(valeur, env, this.contexte.champs);
    } catch {
      return '';
    }
  }

  protected classesDe(noeud: { options: { nom: string; valeur: string }[]; classes: string[] }): string {
    return [...noeud.options.map((o) => `humalis-${o.nom}-${o.valeur}`), ...noeud.classes].join(' ');
  }

  /** « description "Redémarrer {nom}" » : l'expression qui suit ses valeurs, et le texte de départ. */
  protected descriptionLue(reglages: Reglages | undefined, env: Environnement): { description?: { js: string; initial: string } } {
    const valeur = reglages?.descriptionValeur;
    return valeur ? { description: { js: contenuJs(valeur, this.contexte), initial: this.texteInitial(valeur, env) } } : {};
  }

  protected aide(noeud: Extract<NoeudVue, { type: 'widget' }>, env: Environnement): AideWidget {
    const texte = texteLitteral(noeud.contenu);
    return {
      valeur: { js: expressionJs(noeud.contenu, this.contexte), initial: this.initial(noeud.contenu, env) },
      texte: { js: contenuJs(noeud.contenu, this.contexte), initial: this.texteInitial(noeud.contenu, env) },
      ...(texte !== undefined ? { litteral: texte } : {}),
      classes: this.classesDe(noeud),
      styles: noeud.options.map((o) => `${o.nom}_${o.valeur}`),
      reglages: noeud.reglages,
      ...this.descriptionLue(noeud.reglages, env),
      ...(noeud.minimum !== undefined ? { minimum: noeud.minimum } : {}),
      ...(noeud.maximum !== undefined ? { maximum: noeud.maximum } : {}),
      ...(noeud.maximumValeur ? { maximumValeur: { js: expressionJs(noeud.maximumValeur, this.contexte), initial: this.initial(noeud.maximumValeur, env) } } : {}),
      ...(noeud.reglages.photo ? { photo: { js: this.sourceImageJs(noeud.reglages.photo), initial: imageDuSite(this.initial(noeud.reglages.photo, env), this.racineImage) ?? '' } } : {}),
      ...(noeud.contenu.type === 'variable' ? { variable: this.lu(noeud.contenu.nom) } : {}),
      ...(this.site.langues ? { langues: this.site.langues } : {}),
      ...(noeud.genre === 'audio' || noeud.genre === 'video' ? { audio: this.audioDe(noeud, env) } : {}),
      ...(noeud.genre === 'vueDocument' ? { relais: this.cheminRelais } : {}),
      ...(noeud.genre === 'verificationHumaine' && this.site.verification ? { verification: this.site.verification } : {}),
      id: noeud.id,
    };
  }

  /** La page relais des « vue document … avec scripts » : à côté des pages du site statique (toutes au même niveau). */
  protected cheminRelais = CHEMIN_RELAIS;

  /** Un audio : un fichier local est copié dans audio/ ; les textes sont fixes ou calculés par le script. */
  protected audioDe(noeud: Extract<NoeudVue, { type: 'widget' }>, env: Environnement): NonNullable<AideWidget['audio']> {
    const attribut = (valeur: Valeur): string | { js: string; initial: string } =>
      texteLitteral(valeur) ?? { js: contenuJs(valeur, this.contexte), initial: this.texteInitial(valeur, env) };
    const fichier = texteLitteral(noeud.contenu);
    const { description, transcription } = noeud.textes ?? {};
    return {
      source: fichier !== undefined && estFichierLocal(fichier) ? `${noeud.genre === 'video' ? 'video' : 'audio'}/${nomDeLaCopie(fichier)}` : attribut(noeud.contenu),
      ...(description ? { description: attribut(description) } : {}),
      ...(transcription ? { transcription: { js: contenuJs(transcription, this.contexte), initial: this.texteInitial(transcription, env) } } : {}),
    };
  }

  protected aideComposite(noeud: Extract<NoeudVue, { type: 'bloc' }>, env: Environnement): AideComposite {
    const enfants = noeud.corps.filter((n): n is Extract<NoeudVue, { type: 'bloc' }> => n.type === 'bloc');
    const titre = (v: Valeur | undefined) => (v ? { js: contenuJs(v, this.contexte), initial: this.texteInitial(v, env) } : { js: "''", initial: '' });
    const etat = noeud.etat ? { js: this.lu(noeud.etat), initial: this.initial({ type: 'variable', nom: noeud.etat }, env) as number | boolean } : undefined;
    const aide: AideComposite = {
      genre: noeud.genre as AideComposite['genre'],
      id: `${noeud.genre}-${noeud.ligne % 1_000_000}`,
      classes: this.classesDe(noeud),
      reglages: noeud.reglages ?? {},
      ...this.descriptionLue(noeud.reglages, env),
      parties:
        noeud.genre === 'onglets'
          ? enfants.map((o) => ({ titre: titre(o.titre), icone: o.reglages?.icone, corps: o.corps }))
          : noeud.genre === 'deroulant'
            ? [{ titre: titre(noeud.titre), icone: noeud.reglages?.icone, corps: noeud.corps }]
            : noeud.genre === 'filAriane'
              ? noeud.corps.map((c) => ({ titre: titre(undefined), corps: [c] }))
              : [],
      ...(etat ? { etat } : {}),
      corps: noeud.corps,
      ...(noeud.sousMenu ? { sousMenu: noeud.sousMenu } : {}),
    };
    if (noeud.genre === 'deroulant' && etat) {
      const groupe = noeud.index !== undefined;
      aide.ouvert = groupe
        ? { js: `${etat.js} === ${noeud.index}`, initial: etat.initial === noeud.index }
        : { js: etat.js, initial: etat.initial === true };
      aide.basculer = groupe ? `${etat.js} = ${etat.js} === ${noeud.index} ? -1 : ${noeud.index}` : `${etat.js} = !${etat.js}`;
    }
    return aide;
  }

  // ─── La carte ────────────────────────────────────

  /** Les classes de la carte, comme sur le web : celle de Humalis, puis celles de l'utilisateur. */
  protected classesCarte(noeud: Extract<NoeudVue, { type: 'carte' }>): string {
    return ['humalis-carte', ...noeud.classes].join(' ');
  }

  /** Les lieux de départ : les marqueurs, boucles et conditions évalués avec les valeurs de départ. */
  protected lieuxInitiaux(noeuds: NoeudVue[], env: Environnement): { nom: string; adresse?: string; latitude: number; longitude: number }[] {
    return noeuds.flatMap((noeud) => {
      if (noeud.type === 'marqueur') {
        return [{
          nom: this.texteInitial(noeud.nom, env),
          ...(noeud.adresse ? { adresse: this.texteInitial(noeud.adresse, env) } : {}),
          latitude: Number(this.initial(noeud.latitude, env)),
          longitude: Number(this.initial(noeud.longitude, env)),
        }];
      }
      if (noeud.type === 'condition') return litUneExperience(noeud.test) ? [] : this.lieuxInitiaux(verifier(noeud.test, env, this.contexte.champs) ? noeud.alors : noeud.sinon, env);
      if (noeud.type === 'repetition') {
        const liste = evaluer(noeud.liste, env);
        return (Array.isArray(liste) ? liste : []).flatMap((element) => this.lieuxInitiaux(noeud.corps, env.enfant().definir(noeud.variable, element)));
      }
      return [];
    });
  }

  /** Le HTML de départ d'une carte : sa zone (vide) et la liste des lieux, lisible sans JavaScript. */
  protected carteHtml(noeud: Extract<NoeudVue, { type: 'carte' }>, env: Environnement, lignes: string[]): void {
    const nom = this.texteInitial(noeud.nom, env);
    const lieux = this.lieuxInitiaux(noeud.corps, env);
    const lien = (l: { latitude: number; longitude: number }) => `https://www.openstreetmap.org/?mlat=${l.latitude}&mlon=${l.longitude}#map=15/${l.latitude}/${l.longitude}`;
    lignes.push(`<section${attributs([['aria-label', nom], ['class', this.classesCarte(noeud)]])}>`);
    lignes.push('<div class="humalis-carte-zone"></div>');
    lignes.push(`<ul${attributs([['aria-label', `Les lieux de la carte : ${nom}`], ['class', 'humalis-carte-lieux']])}>`);
    for (const lieu of lieux) {
      lignes.push(
        `<li><strong>${echapperTexte(lieu.nom)}</strong>${lieu.adresse ? `<span>${echapperTexte(lieu.adresse)}</span>` : ''}<a${attributs([['href', lien(lieu)], ['aria-label', `Ouvrir dans OpenStreetMap : ${lieu.nom}`]])}>Ouvrir dans OpenStreetMap</a></li>`,
      );
    }
    if (lieux.length === 0 && noeud.latitude && noeud.longitude) {
      const centre = { latitude: Number(this.initial(noeud.latitude, env)), longitude: Number(this.initial(noeud.longitude, env)) };
      lignes.push(`<li><a${attributs([['href', lien(centre)]])}>Ouvrir dans OpenStreetMap</a></li>`);
    }
    lignes.push('</ul>');
    lignes.push('</section>');
  }

  /** Les lieux d'une carte en JavaScript : un objet par marqueur, un `flatMap` par « pour chaque », un choix par « si ». */
  protected lieuxJs(e: Ecrivain, noeuds: NoeudVue[]): void {
    for (const noeud of noeuds) {
      if (noeud.type === 'marqueur') {
        const adresse = noeud.adresse ? `, adresse: ${contenuJs(noeud.adresse, this.contexte)}` : '';
        e.ligne(`{ nom: ${contenuJs(noeud.nom, this.contexte)}${adresse}, latitude: ${expressionJs(noeud.latitude, this.contexte)}, longitude: ${expressionJs(noeud.longitude, this.contexte)} },`);
      } else if (noeud.type === 'condition') {
        e.ligne(`...(${conditionJs(noeud.test, this.contexte)} ? [`);
        e.indenter(() => this.lieuxJs(e, noeud.alors));
        if (noeud.sinon.length > 0) {
          e.ligne('] : [');
          e.indenter(() => this.lieuxJs(e, noeud.sinon));
          e.ligne(']),');
        } else {
          e.ligne('] : []),');
        }
      } else if (noeud.type === 'repetition') {
        e.bloc(`...${expressionJs(noeud.liste, this.contexte)}.flatMap((${nomJs(noeud.variable)}) => [`, () => this.lieuxJs(e, noeud.corps), ']),');
      }
    }
  }

  /** `carteLieux(id, nom, réglages, [lieux], classes),` : humalis.js dessine la carte et la liste. */
  protected carteJs(e: Ecrivain, noeud: Extract<NoeudVue, { type: 'carte' }>): void {
    const reglages = [
      ...(noeud.latitude && noeud.longitude ? [`latitude: ${expressionJs(noeud.latitude, this.contexte)}`, `longitude: ${expressionJs(noeud.longitude, this.contexte)}`] : []),
      ...(noeud.zoom ? [`zoom: ${expressionJs(noeud.zoom, this.contexte)}`] : []),
      ...(noeud.tuiles ? [`tuiles: ${chaine(noeud.tuiles.adresse)}`, `attribution: ${chaine(noeud.tuiles.attribution)}`] : []),
    ];
    e.bloc(`carteLieux(${chaine(noeud.id)}, ${contenuJs(noeud.nom, this.contexte)}, ${reglages.length > 0 ? `{ ${reglages.join(', ')} }` : '{}'}, [`, () => this.lieuxJs(e, noeud.corps), `], ${chaine(this.classesCarte(noeud))}),`);
  }

  /**
   * « quand l'utilisateur clique sur "Ouvrir le profil" » vise un avatar par son nom : il devient un bouton
   * qui porte ce nom pour le lecteur d'écran. Les autres widgets restent tels quels.
   */
  protected avatarCliquable(noeud: Extract<NoeudVue, { type: 'widget' }>, enfant: Enfant, env: Environnement | null): Enfant {
    const appels = noeud.genre === 'avatar' && noeud.nom !== undefined ? this.evenements.get(noeud.id)?.get('onclick') : undefined;
    if (!appels?.length) return enfant;
    const reference = appels.length === 1 && !appels[0].includes('(');
    const clic = reference ? appels[0] : appels.length === 1 ? `() => ${appels[0]}` : `async () => { ${appels.map((a) => `await ${a.includes('(') ? a : `${a}()`};`).join(' ')} }`;
    return { tag: 'button', attrs: [['type', 'button'], ['class', 'humalis-avatar-bouton'], ['aria-label', texteLitteral(noeud.nomLu!) ?? { js: contenuJs(noeud.nomLu!, this.contexte), initial: env ? String(evaluer(noeud.nomLu!, env) ?? '') : '' }], ['onclick', clic]], enfants: [enfant] };
  }

  /** Un arbre de widgets.ts, en JavaScript : `creer('tag', { … }, enfants…),`. */
  protected ecrireEnfantJs(e: Ecrivain, enfant: Enfant): void {
    if ('tag' in enfant) {
      const attrs = enfant.attrs
        .filter(([, v]) => v !== false)
        .map(([nom, v]) => {
          const cle = /^[a-z]+$/.test(nom) ? nom : chaine(nom);
          return `${cle}: ${typeof v === 'string' ? (nom.startsWith('on') ? v : chaine(v)) : typeof v === 'boolean' ? String(v) : v.js}`;
        });
      e.bloc(`creer(${chaine(enfant.tag)}, { ${attrs.join(', ')} },`, () => enfant.enfants.forEach((c) => this.ecrireEnfantJs(e, c)), '),');
    } else if ('texte' in enfant) {
      e.ligne(`${chaine(enfant.texte)},`);
    } else if ('js' in enfant) {
      e.ligne(`${enfant.js},`);
    } else if ('vue' in enfant) {
      this.ecrireGroupe(e, enfant.vue, '...', ',');
    } else if ('icone' in enfant) {
      e.ligne(`icone(${chaine(enfant.icone)}, ${chaine(enfant.classe ?? 'humalis-icone')}${enfant.label ? `, ${typeof enfant.label === 'string' ? chaine(enfant.label) : enfant.label.js}` : ''}),`);
    } else if ('qr' in enfant) {
      e.ligne(`codeQr(${enfant.qr}),`);
    } else if ('avatar' in enfant) {
      e.ligne(`avatar(${enfant.avatar.nom}, ${enfant.avatar.photo ?? "''"}),`);
    } else if ('etoiles' in enfant) {
      const { js, maximum, change, label, classes } = enfant.etoiles;
      e.ligne(`etoiles(${js}, ${maximum}, ${change ?? 'undefined'}, ${typeof label === 'string' ? chaine(label) : label.js}, ${chaine(classes)}),`);
    }
  }

  /** Un arbre de widgets.ts, en HTML de départ. */
  protected ecrireEnfantHtml(enfant: Enfant, env: Environnement, lignes: string[]): void {
    if ('tag' in enfant) {
      const attrs = attributs(
        enfant.attrs
          .filter(([nom]) => !nom.startsWith('on'))
          .map(([nom, v]): [string, string | undefined] => {
            const valeur = typeof v === 'object' ? v.initial : v;
            return [nom, valeur === false ? undefined : valeur === true ? 'true' : valeur];
          }),
      );
      const vides = ['progress'].includes(enfant.tag) && enfant.enfants.length === 0;
      if (vides) {
        lignes.push(`<${enfant.tag}${attrs}></${enfant.tag}>`);
        return;
      }
      lignes.push(`<${enfant.tag}${attrs}>`);
      for (const c of enfant.enfants) this.ecrireEnfantHtml(c, env, lignes);
      lignes.push(`</${enfant.tag}>`);
    } else if ('texte' in enfant) {
      lignes.push(echapperTexte(enfant.texte));
    } else if ('js' in enfant) {
      lignes.push(echapperTexte(enfant.initial));
    } else if ('vue' in enfant) {
      this.ecrireGroupeHtml(enfant.vue, env, lignes);
    } else if ('icone' in enfant) {
      lignes.push(iconeHtml(enfant.icone, enfant.classe ?? 'humalis-icone', typeof enfant.label === 'object' ? enfant.label.initial : enfant.label));
    } else if ('qr' in enfant) {
      // Le code est dessiné par le script : aucun encodeur dans le compilateur.
    } else if ('avatar' in enfant) {
      const { initialNom, initialPhoto } = enfant.avatar;
      lignes.push(initialPhoto ? `<img${attributs([['src', initialPhoto], ['alt', '']])}>` : `<span aria-hidden="true">${echapperTexte(initiales(initialNom))}</span>`);
    } else if ('etoiles' in enfant) {
      const { initial, maximum, change, label, classes } = enfant.etoiles;
      lignes.push(etoilesHtml(initial, maximum, change !== undefined, typeof label === 'string' ? label : label.initial, classes));
    }
  }

  /** Le même champ que champJs, en HTML de départ : vide, rien de coché, rien de choisi (sauf « avec valeur … »). */
  protected champHtml(noeud: Element, env: Environnement, classes: string | undefined, contenu: string): string {
    const saisie = noeud.saisie;
    const sorte = saisie?.sorte ?? 'texte';
    const depart = saisie?.valeur ? departDuChamp(evaluer(saisie.valeur, env), sorte) : undefined;
    const libelle = saisie?.obligatoire ? `<span>${contenu}${ETOILE_HTML}</span>` : contenu;
    const base: [string, string | undefined][] = [this.repereHtml(noeud.ligne), ['data-humalis', noeud.id], ['class', classes]];
    const options = (liste: [string, string | undefined][]) => [
      ...liste,
      ['required', saisie?.obligatoire ? 'true' : undefined] as [string, string | undefined],
      ['placeholder', sorte !== 'liste' && !saisie?.indiceValeur ? saisie?.indice : undefined] as [string, string | undefined],
      ['min', saisie?.minimum !== undefined ? String(saisie.minimum) : undefined] as [string, string | undefined],
      ['max', saisie?.maximum !== undefined ? String(saisie.maximum) : undefined] as [string, string | undefined],
      ...this.desactiveHtml(noeud, env),
    ];
    const parmi = () => {
      const valeurs = saisie?.parmi ? evaluer(saisie.parmi, env) : [];
      const textes = saisie?.etiquettes ? evaluer(saisie.etiquettes, env) : valeurs;
      return (Array.isArray(valeurs) ? valeurs : []).map((v, i) => ({ v: String(v), texte: String((textes as unknown[])[i]) }));
    };
    switch (sorte) {
      case 'case':
        return `<label class="humalis-case${saisie?.interrupteur ? ' humalis-interrupteur' : ''}"><input${attributs(options([['type', 'checkbox'], ...(saisie?.interrupteur ? [['role', 'switch'] as [string, string]] : []), ...base, ['checked', depart === true ? 'true' : undefined]]))}>${libelle}</label>`;
      case 'choix': {
        const radios = parmi()
          .map(({ v, texte }) => `<label><input${attributs([['type', 'radio'], ['name', noeud.id], ['value', v]])}>${echapperTexte(texte)}</label>`)
          .join('');
        return `<fieldset${attributs([this.repereHtml(noeud.ligne), ['data-humalis', noeud.id], ['class', classes ? `${classes} humalis-choix` : 'humalis-choix'], ...this.desactiveHtml(noeud, env)])}><legend>${libelle}</legend>${radios}</fieldset>`;
      }
      case 'liste': {
        const choix = parmi().map(({ v, texte }) => `<option${attributs([['value', v]])}>${echapperTexte(texte)}</option>`).join('');
        return `<label class="humalis-champ">${libelle}<select${attributs(options(base))}><option value="" selected="true">${echapperTexte(saisie?.indice ?? 'Choisissez…')}</option>${choix}</select></label>`;
      }
      case 'texteLong':
        return `<label class="humalis-champ">${libelle}<textarea${attributs(options([['rows', '4'], ...base]))}>${typeof depart === 'string' ? echapperTexte(depart) : ''}</textarea></label>`;
      case 'code':
        return `<label class="humalis-champ">${libelle}<textarea${attributs(options([['rows', '12'], ['data-humalis-code', 'true'], ['spellcheck', 'false'], ['autocorrect', 'off'], ['autocapitalize', 'off'], ['title', AIDE_ZONE_DE_CODE], ...base]))}>${typeof depart === 'string' ? echapperTexte(depart) : ''}</textarea></label>`;
      default: {
        const genre = this.genreChamp(noeud) ?? TYPES_SAISIE[sorte];
        const liste = options([...base, ['type', genre?.type], ['autocomplete', genre?.autocomplete], ['value', typeof depart === 'string' && depart !== '' ? depart : undefined]]);
        return `<label class="humalis-champ">${libelle}<input${attributs(liste)}></label>`;
      }
    }
  }

  /** Le mode développement : le fichier et la ligne Humalis de l'élément, en HTML (attributs() l'échappe ; absent sans le mode). */
  protected repereHtml(ligne: number): [string, string | undefined] {
    return ['data-humalis-source', this.site.reperes ? repereSource(ligne, this.site.reperes) : undefined];
  }

  /** Le même repère pour creer() : rien sans le mode. */
  protected repereJs(ligne: number): [string, string][] {
    const repere = this.site.reperes ? repereSource(ligne, this.site.reperes) : undefined;
    return repere === undefined ? [] : [["'data-humalis-source'", chaine(repere)]];
  }

  /** `'data-humalis-source': '…', ` au début d'un objet d'attributs écrit à la main. */
  protected repereObjetJs(ligne: number): string {
    return this.repereJs(ligne).map(([nom, valeur]) => `${nom}: ${valeur}, `).join('');
  }

  protected elementHtml(noeud: Element, env: Environnement): string {
    // « avec style "allume" si nuit » : le HTML de départ porte les classes dont la condition est vraie au départ.
    const vraies = (noeud.classesSi ?? []).filter((c) => verifier(c.si, env, new Map())).flatMap((c) => c.classes);
    const classes = [this.classes(noeud), ...vraies].filter(Boolean).join(' ') || undefined;
    const commun = (avant: [string, string | undefined][] = []) =>
      attributs([this.repereHtml(noeud.ligne), ...avant, ['data-humalis', noeud.id], ['class', classes], ...(noeud.annonce ? ([['aria-live', 'polite'], ['aria-atomic', 'true']] as [string, string][]) : []), ...attributsRaccourci(noeud)]);
    const lucideHtml = noeud.reglages?.iconeValeur ? lucideDe(String(evaluer(noeud.reglages.iconeValeur, env))) : noeud.reglages?.icone ? chercherIcone(noeud.reglages.icone)?.lucide : undefined;
    const seuleHtml = noeud.reglages?.seule ? texteLitteral(noeud.contenu) ?? String(evaluer(noeud.contenu, env) ?? '') : undefined;
    const nomLuHtml = noeud.genre === 'bouton' && noeud.reglages?.description !== undefined ? this.descriptionLue(noeud.reglages, env).description?.initial ?? noeud.reglages.description : seuleHtml;
    const contenu = (lucideHtml ? iconeHtml(lucideHtml, seuleHtml !== undefined ? 'humalis-icone humalis-icone-seule' : 'humalis-icone') : '') + (seuleHtml !== undefined && lucideHtml ? '' : this.contenuAccentHtml(noeud.contenu, noeud.genre, env));
    switch (noeud.genre) {
      case 'titre':
      case 'soustitre': {
        const h = `h${this.niveaux.get(noeud) ?? 1}`;
        return `<${h}${commun()}>${contenu}</${h}>`;
      }
      case 'texte':
        if (noeud.miseEnForme) return `<div${attributs([this.repereHtml(noeud.ligne), ['data-humalis', noeud.id], ['class', ['humalis-mise-en-forme', classes].filter(Boolean).join(' ')], ...(noeud.annonce ? ([['aria-live', 'polite'], ['aria-atomic', 'true']] as [string, string][]) : [])])}>${htmlMisEnForme(texteDe(noeud.contenu, env, this.contexte.champs))}</div>`;
        return `<p${commun()}>${contenu}</p>`;
      case 'bouton': {
        const envoie = this.formulaireDe.has(noeud.id) && !this.evenements.has(noeud.id);
        return `<button${commun([['type', envoie ? 'submit' : 'button'], ...(nomLuHtml !== undefined ? ([['aria-label', nomLuHtml]] as [string, string][]) : []), ...this.desactiveHtml(noeud, env), ...this.enfonceHtml(noeud, env)])}>${contenu}</button>`;
      }
      case 'lien': {
        // Les mêmes valeurs que le script, calculées à la compilation.
        const requete = (noeud.arguments ?? []).map((a) => `${camel(a.nom)}=${encodeURIComponent(String(evaluer(a.valeur, env)))}`).join('&');
        const onglet: [string, string][] = noeud.nouvelOnglet ? [['target', '_blank'], ['rel', 'noopener noreferrer']] : [];
        const href = noeud.adresseValeur
          ? adresseDuLien(evaluer(noeud.adresseValeur, env), (chemin) => this.fichierDeLAdresse(chemin))
          : noeud.externe ?? this.fichier(noeud.cible ?? '') + (requete ? `?${requete}` : '');
        return `<a${commun([['href', href], ...onglet])}>${contenu}</a>`;
      }
      case 'image': {
        const src = imageDuSite(evaluer(noeud.contenu, env), '') ?? '';
        if (noeud.image) return `<img${commun(this.attributsImage(noeud.image, noeud.contenu, (v) => String(evaluer(v, env)), (t) => t, undefined, src))}>`;
        const source = texteLitteral(noeud.contenu);
        return `<img${commun([['src', src], ['alt', noeud.reglages?.decoratif ? '' : noeud.reglages?.description ?? alt(source)], ...(noeud.reglages?.decoratif ? [['aria-hidden', 'true'] as [string, string]] : [])])}>`;
      }
      case 'champ':
        return this.champHtml(noeud, env, classes, contenu);
    }
  }
}

/** « menu repliable » : un bouton « Menu » le replie sur un petit écran. */
export const estRepliable = (noeud: { options: { nom: string; valeur: string }[] }) => noeud.options.some((o) => o.nom === 'menu' && o.valeur === 'repliable');

/** Les blocs d'éléments d'écran, décrits par widgets.ts. */
export const COMPOSITES = new Set<string>(['onglets', 'deroulant', 'accordeon', 'carrousel', 'filAriane']);

/** La balise de chaque bloc : une section, l'en-tête et le pied de la page, sinon une boîte. */
export const BALISES_BLOC: Partial<Record<string, string>> = { section: 'section', entete: 'header', pied: 'footer', menu: 'nav' };

/** Les outils de humalis.js qu'une page peut prendre. */
/** « avec raccourci » : annoncé au lecteur d'écran (aria-keyshortcuts) et visible au survol (title). */
export function attributsRaccourci(noeud: Element): [string, string][] {
  if (noeud.raccourci === undefined) return [];
  const { aria, texte } = decrireTouches(noeud.raccourci);
  const libelle = texteLitteral(noeud.contenu);
  return [['aria-keyshortcuts', aria], ['title', libelle ? `${libelle} (${texte})` : texte]];
}

const OUTILS_PAGE = [
  'suivreLignes',
  'glisserHumalis',
  'zoomHumalis',
  'largeurReglable',
  'mettreEnForme',
  'creer',
  'adresseDuLien',
  'imageDuSite',
  'icone',
  'avatar',
  'etoiles',
  'codeQr',
  'carteLieux',
  'definirTheme',
  't',
  'langue',
  'changerLangue',
  'langueAutomatique',
  'afficherMessage',
  'planifier',
  'mouvementReduit',
  'themeSombre',
  'themeAutomatique',
  'horsLigne',
  'derniereLecture',
  'copier',
  'partager',
  'telechargerCsv',
  'derniereRequete',
  'cliquer',
  'focaliser',
  'fenetre',
  'confirmer',
  'retirerPremier',
  ...NOMS_GENERALISTE,
  'elementHumalis',
  'fichierColle',
  'raisonHumalis',
  'entierHumalis',
  'bornesHumalis',
  'avecElementHumalis',
  'changerElementHumalis',
  'copieHumalis',
  'listeHumalis',
  'trierNombresHumalis',
  'racineHumalis',
  'resteHumalis',
  'quotientHumalis',
  'grouper',
  'formaterNombre',
  'formaterDate',
  'formaterArgent',
  'accorder',
  'formaterTaille',
  'dateDuJour',
  'maintenant',
  'decalerDate',
  'joursEntre',
  'jourLocal',
  'formaterDepuis',
  'formaterDateLongue',
  'formaterEnLettres',
  'avecMajuscule',
  'initialesDe',
  'adresseDe',
  'lirePartage',
  'garderPartage',
  'lireMemoire',
  'garderMemoire',
  'serveur',
  'utilisateur',
  // « verification humaine » : le formulaire lit le jeton du contrôle, puis le remet à zéro.
  'jetonVerificationHumaine',
  'verificationHumaineFaite',
  'reinitialiserVerificationHumaine',
  // « utiliser bibliotheque … depuis web » : les fonctions de fonctions.js l'appellent.
  'bibliothequeHumalis',
];

/** Le texte de remplacement d'une image, tiré de son nom de fichier (comme sur le web). */
export function alt(source: string | undefined): string {
  return source !== undefined ? source.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ') : '';
}

/** Le texte écrit en clair, sans « {…} » ni versions dans d'autres langues ; sinon rien. */
export function texteLitteral(valeur: Valeur): string | undefined {
  if (valeur.type === 'texte' && valeur.versions) return undefined;
  return texteDeBase(valeur);
}

/** Le texte écrit en clair dans la langue de base (son identité), même s'il a d'autres versions. */
export function texteDeBase(valeur: Valeur): string | undefined {
  if (valeur.type !== 'texte' || !valeur.parties.every((p) => 'texte' in p)) return undefined;
  return valeur.parties.map((p) => ('texte' in p ? p.texte : '')).join('');
}

/** « bouton_voir_le_panier » → « voir_le_panier ». */
export function sansGenre(id: string): string {
  return id.replace(/^(titre|texte|image|bouton|lien|champ)_/, '');
}

/** Un envoi vers le serveur (création, modification, suppression), boucles et conditions comprises. */
/** Un appel au serveur des données (pas la connexion, qui passe par la session). */
function contientAppelServeur(actions: Action[]): boolean {
  return actions.some(
    (a) =>
      ['requete', 'suppression', 'modification'].includes(a.type) ||
      (a.type !== 'minuterie' && a.type !== 'message' && sousActions(a).some((liste) => contientAppelServeur(liste))),
  );
}

/**
 * Vrai si les actions attendent quelque chose (une requête, une réponse, le
 * presse-papier) : la fonction est alors `async`. Le bloc d'une minuterie ou
 * du bouton d'un message s'exécute plus tard, à part : il ne compte pas.
 */
export function contientRequete(actions: Action[]): boolean {
  return actions.some(
    (a) =>
      ATTENTES.has(a.type) ||
      (a.type === 'voix' && (a.operation === 'dicter' || (a.operation === 'arreterDictee' && a.attendre === true))) ||
      // Les tâches et les canaux : une attente, une boucle sur un canal, ou une valeur qui attend.
      a.type === 'attente' ||
      a.type === 'enMemeTemps' ||
      a.type === 'finDeTache' ||
      (a.type === 'repetition' && a.canal === true) ||
      valeursQuiAttendent(a) ||
      (a.type !== 'minuterie' && a.type !== 'message' && sousActions(a).some((liste) => contientRequete(liste))),
  );
}


const ATTENTES = new Set<Action['type']>(['relirePage', 'ouvertureSession', 'lectureFichier', 'salon', 'parallele', 'gesteReunion', 'compteSecurise', 'prisePhoto', 'enregistrerAudio', 'enregistrerVideo', 'recadrerPhoto', 'scannerDocument', 'scanCode', 'localisation', 'verificationIdentite', 'changementCompte', 'paiement', 'demandeIa', 'parlerAgent', 'classerIa', 'transcription', 'lectureVoix', 'changementRole', 'activationNotifications', 'requete', 'suppression', 'modification', 'connexion', 'deconnexion', 'suppressionCompte', 'creationCompte', 'confirmationAdresse', 'confirmation', 'copie', 'partage', 'telechargementCsv', 'recharger', 'envoiFichier', 'telechargementBon', 'telechargementSource', 'signatureDefi', 'connexionGoogle', 'connexionApple', 'changementMotDePasse', 'invitation', 'demandeLienMotDePasse', 'choixMotDePasse', 'essayer']);

/** Vrai si le bloc d'une minuterie contient « arreter » pour elle (hors d'une boucle). */
export function arrete(actions: Action[]): boolean {
  return actions.some((a) => a.type === 'arreter' || (!['repetition', 'tantQue', 'repeter', 'minuterie', 'message'].includes(a.type) && sousActions(a).some(arrete)));
}

/** Les noms changés par des actions : déclarés avec `let` s'ils sont locaux. */
export function modifiees(actions: Action[], noms = new Set<string>()): Set<string> {
  for (const a of actions) {
    if (a.type === 'affectation') noms.add(a.nom);
    if (a.type === 'ajout' || a.type === 'retrait') noms.add(a.liste);
    if (a.type === 'requete' && a.resultat !== undefined) noms.add(a.resultat);
    if ((a.type === 'fichier' || a.type === 'etalonnerCamera') && a.variable !== undefined) noms.add(a.variable);
    // Les listes qu'une boucle sur la carte graphique écrit.
    if (a.type === 'parallele') for (const l of a.noyau.listes) if (l.ecrite) noms.add(l.nom);
    for (const liste of sousActions(a)) modifiees(liste, noms);
  }
  return noms;
}

/** « humalis-ligne humalis-fond-vert fiche » : la classe du bloc, ses styles nommés, puis les classes CSS de l'utilisateur. */
export function classesDuBloc(noeud: Extract<NoeudVue, { type: 'bloc' }>): string {
  return [`humalis-${noeud.genre}`, ...noeud.options.map((o) => `humalis-${o.nom}-${o.valeur}`), ...noeud.classes].join(' ');
}

/** Les gestionnaires d'une boucle ne se dessinent pas : seul ce que la page affiche compte. */
const sansEvenements = (noeud: NoeudVue): unknown => JSON.parse(JSON.stringify(noeud, (cle, v: unknown) => (cle === 'gestionnaires' ? undefined : v)));

/** Vrai si une valeur affichée lit un champ (« si champ "Oui" est vrai », « Bonjour {champ "Nom"} »). */
function litUnChamp(objet: unknown): boolean {
  if (Array.isArray(objet)) return objet.some(litUnChamp);
  if (!objet || typeof objet !== 'object') return false;
  return (objet as { type?: unknown }).type === 'champ' || Object.values(objet).some(litUnChamp);
}
