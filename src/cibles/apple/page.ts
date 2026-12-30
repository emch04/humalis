/**
 * Une page Humalis devient une vue SwiftUI : une variable est un `@State`,
 * un calcul une propriété recalculée, un événement une fonction, et la vue le
 * `body`. Ce qui n'existe pas encore ici est refusé avec la ligne du programme.
 */
import { aDesMarques, avecMarques } from '../commun/textes-marques.js';
import { actionsDeLaLigne, appareilsDuBloc } from '../commun/actions-de-ligne.js';
import { champsSecrets, litUnSecret } from '../commun/secrets-lus.js';
import { sousLaMemeCible } from './sous-la-cible.js';
import { copieReservee, nomsSecrets } from '../commun/copie-reservee.js';
import { codeDuChoix, iconesDuChoix } from '../commun/icone-choix.js';
import { versUneEntree } from '../commun/entrees.js';
import { cite, contientAncre, montreToujours } from './ancres.js';
import { origineEtat, origineParametre, originePartage } from './riens.js';
import { champsAffiches, contientUnChamp } from '../commun/champs-affiches.js';
import { contientEssai, finitToujours } from '../../ri/actions.js';
import { nomsChanges } from '../../ri/actions.js';
import { nomLumiereScene } from '../../ri/lumiere/hlum.js';
import { simplifier } from '../../analyse/elements.js';
import { boutonDuBloc, sansBoutonDuBloc } from '../commun/bloc-cliquable.js';
import { verificationsDuChamp, libellesEnLangues } from '../../i18n/messages.js';
import type { ComposantHumalis, Ecran, Etat, Gestionnaire, LangueRI, NoeudVue, Reglages, Saisie, Test, TypeValeur, Valeur } from '../../ri/types.js';
import { sceneAnimee } from '../commun/jeux-web.js';
import { GENRES_3D } from '../../analyse/jeux3d.js';
import { nomDeLaCopie } from '../../ri/medias.js';
import type { FormeRI, SceneRI } from '../../ri/jeux.js';
import { PLACES_ECRAN, type PlaceEcran } from '../../parser/ast-jeux.js';
import { placeBandeauMesures } from '../commun/mesures-scene.js';
import { Ecrivain } from '../web/ecrivain.js';
import { titreEtDescription } from '../web/titres.js';
import { EcrivainActions, type HotePage } from './actions.js';
import { sequencesSwift } from './sequence.js';
import { nomIcone } from './icones.js';
import { chaineSwift, cleJson, messageSwift, nomComposant, nomPage, nomSwift } from './noms.js';
import { clavier, modificateurs, touches, ESPACES, type Option } from './styles.js';
import { CssApple } from './css.js';
import { nomStyleNatif } from '../commun/styles-natifs.js';
import { reglablesDeLaLigne } from '../commun/largeur-native.js';
import { conditionDEtat, conditionDuParent, PARTIES_DU_CODE, ConditionsRecues, TOUJOURS, type CssExact, type EntreeStyle, type ResolutionPage } from '../commun/css-exact.js';
import { contientZoneDefilante, defilementDe } from '../commun/fil.js';
import { composantDessinable, contenuDeLAppel, menuGarde } from '../commun/composants-dessines.js';
import { CAS_PAR_PROPRIETE, CHOIX_PAR_PROPRIETE, refusStyleConditionnel, seExcluent, tropDeStyles } from '../commun/styles-conditionnels.js';

/** « avec style "choisi" si … » : des classes et leur condition. */
type ClassesSi = { classes: string[]; si: Test };
import { utiliseTableaux } from '../commun/tableaux-js.js';
import { FICHIER_CHOISI, plusPrecis, Valeurs, type Expr, type Lecture, type Portee, type Types } from './valeurs.js';

const TEXTE: TypeValeur = { genre: 'texte' };
const NOMBRE: TypeValeur = { genre: 'nombre' };
const BOOLEEN: TypeValeur = { genre: 'booleen' };

export interface ContexteApple {
  /** « relire la page » est employée : chaque chargement sait se refaire (src/cibles/commun/relecture.ts). */
  seRelit?: boolean;
  /** Les pages où mène la navigation commune (entrees.ts) : un lien sans argument vers l'une d'elles remplace la page ouverte. */
  entrees?: Set<string>;
  /** Le CSS du projet, traduit en modificateurs. */
  css: CssApple;
  /** Le CSS résolu élément par élément, pour les pages « dessinee pour ». */
  cssExact?: CssExact;
  /** Option « --mesurer » : active le bandeau et les compteurs sur toutes les scènes. */
  mesurer?: boolean;
  /** Pour l'essai au point près : chaque élément d'une page dessinée écrit sa place. */
  cadres?: boolean;
  /** « "fil" est remonte », « aller en bas de "fil" » : chaque fil nommé dit où en est la personne. */
  filsSuivis?: boolean;
  /** Un bloc ou une ligne glisse sous le doigt : les boutons se taisent pendant ce geste. */
  glissements?: boolean;
  /** « vibration legere au toucher » : chaque toucher commence par un petit retour sous le doigt. */
  vibration?: boolean;
  /** Les couleurs du thème que prennent les actions en glissant. */
  couleursActions?: ('rouge' | 'marque')[];
  /** Les noms des icônes apportées par le projet. */
  iconesDessinees?: Set<string>;
  types: Types;
  partages: Etat[];
  fonctions: Portee['fonctions'];
  langues?: LangueRI[];
  /** Les pages du programme : leurs paramètres et leurs filtres, pour écrire les routes. */
  pages: HotePage['pages'];
  /** Le début des clés gardées sur l'appareil. */
  cle: string;
  /** Les paramètres de chaque composant écrit en Humalis. */
  composants: Map<string, { nom: string; type: TypeValeur; ouRien?: true }[]>;
  /** Page dessinée : la vue d'un composant à état, dessinée pour cet appel ; `place` si elle lit la place de sa ligne. */
  vueDessinee?: (demande: DemandeDessin) => { nom: string; place: boolean };
  /** Les vues Swift écrites à la main (« sur apple "Carte.swift" »). */
  natifs: Set<string>;
  /** Le numéro de chaque boucle et de chaque composant affiché (enumererHumalis) : le même pour le Mac et pour l'iPhone. */
  numeros: Map<NoeudVue, number>;
  /** Les composants qui affichent une liste, eux-mêmes ou par un autre composant. */
  composantsAvecListe: Set<string>;
  /** Les composants qui peuvent n'avoir rien à montrer alors qu'ils ont à faire (ancres.ts). */
  composantsAncres: Set<string>;
  /** Eux, et les composants qui les montrent. */
  porteursAncres: Set<string>;
  /**
   * Les styles écrits en SwiftUI (« utiliser style "./apple.swift" sur apple »), par nom (Carte pour le style
   * « carte ») : le ViewModifier, et l'appareil s'il ne vaut que pour iOS ou macOS.
   */
  stylesNatifs?: Map<string, { struct: string; os?: 'ios' | 'macos' }[]>;
  /** Les paramètres des vues Swift du projet, lus dans leur fichier : « var valeur: Double = 0 ». */
  typesNatifs?: Map<string, Map<string, TypeValeur>>;
  /** Le nom Swift d'un fichier local copié dans l'application. */
  ressource(chemin: string): string;
  /** Un refus : rien ne sera écrit. */
  refuser(ligne: number, message: string): void;
  /** Ce qui reste possible, avec une différence à connaître. */
  avertir(ligne: number, message: string): void;
  /** Vrai si la page lit la session. */
  session: boolean;
  /** La police des titres du bloc « theme ». */
  policeTitres?: string;
  /** « police titres "…" graisse 500 ». */
  graisseTitres?: number;
  /** La page d'entrée : elle reste sous les autres, et se relit quand on y revient. */
  pageEntree?: string;
}

/** Une page dessinée écrite pour chaque appareil : son code et le style de son fond. */
interface CorpsExact { mac: { corps: string; fond: string; page: string; pleinEcran?: true | number[] }; ios: { corps: string; fond: string; page: string; pleinEcran?: true | number[] } }

/** L'appel d'un composant à état dans une page dessinée, et ses styles résolus à cet endroit, pour chaque appareil. */
export interface DemandeDessin {
  appel: Extract<NoeudVue, { type: 'composant' }>;
  composant: ComposantHumalis;
  macos?: ResolutionPage;
  ios?: ResolutionPage;
  /** Les conditions de style que l'appel lui donne : celles des blocs qui l'entourent. */
  recues: ConditionsRecues;
}

interface Fonction {
  nom: string;
  /** `cleDeLigne` : l'identité de la ligne, pour les champs d'une boucle. */
  parametres: { nom: string; type: TypeValeur; opt: boolean; cleDeLigne?: true }[];
  gestionnaire: Gestionnaire;
  formulaire?: string;
  asynchrone?: boolean;
  code?: string;
}

const majuscule = (mot: string) => mot.charAt(0).toUpperCase() + mot.slice(1);
const sansGenre = (id: string) => id.replace(/^(titre|texte|image|bouton|lien|champ)_/, '');
const UNE_LIGNE = new Set(['texte', 'email', 'telephone', 'nombre', 'date', 'heure', 'motDePasse', 'adresseWeb']);

const SYSTEMES_APPLE: Record<string, string> = { ios: 'iOS', macos: 'macOS', montre: 'watchOS', tele: 'tvOS' };
/** « sur macos : » autour d'un événement : ce qu'il fait n'est compilé que là, l'application des autres systèmes ne le contient pas. */
function seulementSur(g: Gestionnaire, code: string): string {
  const systemes = (g.plateforme ?? '').split('+').flatMap((p) => SYSTEMES_APPLE[p] ?? []);
  return systemes.length ? `#if ${systemes.map((s) => `os(${s})`).join(' || ')}\n${code.replace(/\n*$/, '\n')}#endif\n` : code;
}

/** Un symbole dans sa case : il garde ses proportions, au milieu. Sans le cadre, un symbole plat (« moins ») se posait en haut. */
const SYMBOLE_CENTRE = '.resizable().scaledToFit().frame(maxWidth: .infinity, maxHeight: .infinity)';

export class GenerateurPage implements HotePage {
  /** Pour chaque « arrete d'ecrire » : la variable qui garde la dernière valeur vue. */
  private readonly pauses = new Map<Gestionnaire, string>();
  valeurs!: Valeurs;
  private dansReglages = false;
  /** Les tables de la page : chacune garde son ordre de tri. */
  private readonly tablesTriees: { nom: string; type: string }[] = [];
  ligne = 0;
  pages: HotePage['pages'];
  etatsRequetes: Set<string>;
  private readonly portee: Portee;
  private readonly actions: EcrivainActions;
  private readonly clesChamps = new Map<string, string>();
  private readonly libelles = new Map<string, string>();
  private readonly libellesLangues = new Map<string, Map<string, string>>();
  private readonly saisies = new Map<string, Saisie>();
  /** `lignes` : un champ dans un « pour chaque », une valeur par ligne (ChampsDeLignes). */
  private readonly champsEtat: { id: string; variable: string; sorte?: 'nombre' | 'case'; depart?: string; lignes?: true }[] = [];
  /** Les boucles qui contiennent un champ : leur suivi des lignes (LignesHumalis), et l'identité de la ligne dans le code produit. */
  private readonly bouclesAChamps = new Map<NoeudVue, { suivi: string; cle: string }>();
  private readonly formulaires = new Map<string, { nom: string; champs: string[]; fonction?: Fonction; parametres: string[] }>();
  private readonly formulaireDe = new Map<string, string>();
  private readonly montres = new Set<string>();
  private readonly caches = new Set<string>();
  private readonly fenetres = new Set<string>();
  private readonly textesChanges = new Set<string>();
  private readonly fonctions: Fonction[] = [];
  private readonly clics = new Map<string, Fonction[]>();
  private readonly survols = new Map<string, Fonction[]>();
  private readonly changements = new Map<string, Fonction[]>();
  /** « colle un fichier dans "x" » : la fonction du champ. */
  private readonly collages = new Map<string, Fonction>();
  private readonly chargements: Gestionnaire[] = [];
  private readonly minuteries: Gestionnaire[] = [];
  /** « a chaque image » (sa fonction, sa condition), et une fonction par scène qu'on touche. */
  /** « quand un evenement "…" arrive » : l'événement et sa fonction (Humalis/Salons.swift). */
  private readonly ecoutesSalon: { evenement: string; fonction: Fonction }[] = [];
  /** « quand la fenetre "…" se ferme » : l'identifiant de la fenêtre, et la fonction appelée à chaque fermeture. */
  private readonly fermetures: { id: string; fonction: Fonction }[] = [];
  private readonly jeu: { boucle?: { fonction: Fonction; tantQue?: import('../../ri/types.js').Test }; garde?: string; touches: Map<string, Fonction> } = { touches: new Map() };
  private readonly saisiesSuivies: { gestionnaire: Gestionnaire; fonction: Fonction }[] = [];
  private readonly raccourcis: { touches: string; fonction: Fonction }[] = [];
  private readonly basDesBlocs = new Map<string, Fonction>();
  /** « glisse vers … sur "x" » : la fonction de chaque sens, par bloc. */
  private readonly gestes = new Map<string, Partial<Record<'gauche' | 'droite' | 'haut' | 'bas', Fonction>>>();
  private readonly ordres = new Map<string, Fonction>();
  /** « la vue web "x" change d'adresse » : pour chaque vue web, les fonctions qui reçoivent la nouvelle adresse. */
  private readonly adressesVueWeb = new Map<string, Fonction[]>();
  private readonly champsMotDePasse = new Set<string>();
  private readonly champsEmail = new Set<string>();
  private readonly nomsPris = new Set<string>();
  private titreVu = false;
  private dansLigne = false;

  private readonly ecran: Ecran;

  /** Sur Mac, dans une page « dessinee pour » : le style de chaque nœud. */
  private exact?: ResolutionPage;
  /** L'appareil de la page dessinée en cours d'écriture : ses blocs « sur ios : » ou « sur macos : ». */
  private osExact: 'ios' | 'macos' = 'macos';
  /** Dans une boucle : l'index de la ligne, et leur nombre. */
  private readonly rangsExacts: string[] = [];
  /** Les lignes ouvertes autour d'ici, de la page vers le dedans : la variable Swift de leur identité. */
  private readonly clesDeLignes: string[] = [];

  constructor(
    ecran: Ecran,
    private readonly app: ContexteApple,
    private readonly parametres?: { nom: string; type: TypeValeur; ouRien?: true }[],
    /** Le nom du type, quand ce n'est pas celui de la page (l'en-tête, le pied). */
    private readonly nomForce?: string,
    /** L'en-tête : son premier menu passe dans la barre latérale, sur iPad et Mac. */
    private menuAReplier = false,
    /** Un composant à état d'une page dessinée : les styles de l'endroit où il est appelé. */
    private readonly dessinAppel?: DemandeDessin,
  ) {
    // Une variable qui reçoit un fichier choisi : son type est celui du fichier, pas une fiche ordinaire.
    const choisis = variablesDeFichier(ecran.vue);
    for (const m of JSON.stringify([ecran.vue, ecran.gestionnaires]).matchAll(/"type":"(?:prisePhoto|fichierColle|enregistrerAudio|enregistrerVideo|scannerDocument|recadrerPhoto)","variable":"([^"]+)"/g)) choisis.add(m[1]);
    this.ecran = {
      ...ecran,
      // « en arriere plan » n'appartient pas à la page ouverte : voir arrierePlanSwift.
      gestionnaires: ecran.gestionnaires.filter((g) => g.declencheur !== 'arrierePlan' && g.declencheur !== 'commandeMenu'),
      etat: ecran.etat.map((e) => {
        if (!choisis.has(e.nom)) return e;
        const de = e.type.genre === 'liste' ? e.type.de : e.type;
        const type: TypeValeur = de.genre === 'fiche' ? { ...de, fichier: FICHIER_CHOISI } : { genre: 'fiche', champs: [], fichier: FICHIER_CHOISI };
        // « variable videos = [] » pour un seul fichier choisi : la variable part vide, comme avec « rien ».
        if (e.type.genre !== 'liste' && e.initiale.type === 'liste') return { ...e, type, facultatif: true, initiale: { type: 'rien' } as Valeur };
        return { ...e, type: e.type.genre === 'liste' ? { genre: 'liste', de: type } : type };
      }),
    };
    this.pages = app.pages;
    this.etatsRequetes = new Set(ecran.etatsRequetes ?? []);
    this.portee = {
      variables: new Map(),
      champs: new Map(),
      fonctions: app.fonctions,
      etatsRequetes: this.etatsRequetes,
      besoins: new Set(),
      langues: app.langues !== undefined,
    };
    this.valeurs = new Valeurs(app.types, this.portee, (quoi) => this.refuser(this.ligne, `${quoi} ne se traduit pas en Swift`));
    this.actions = new EcrivainActions(this, this.clesChamps);
  }

  refuser(ligne: number, quoi: string): void {
    this.app.refuser(ligne, `${quoi} (page « ${this.ecran.nom} »).`);
  }

  estEtat(nom: string): boolean {
    return this.portee.variables.has(nom);
  }

  estHorsLigne(nom: string): boolean {
    return [...this.ecran.etat, ...this.app.partages].some((e) => e.nom === nom && e.horsLigne);
  }

  nomEtatRequete(nom: string): string {
    // L'état d'une variable partagée est partagé aussi : un composant lit celui de la requête d'un autre.
    return this.estPartagee(nom) ? `Partage.commun.etat${majuscule(nomSwift(nom))}` : `etat${majuscule(nomSwift(nom))}`;
  }

  /** « copier … » d'un mot de passe tapé ou d'une variable gardée en secret : la copie ne traîne pas. */
  copieReservee(valeur: Valeur): boolean {
    return copieReservee(valeur, nomsSecrets(this.ecran.etat, this.app.partages), (this.secrets ??= champsSecrets(this.ecran.vue)));
  }

  estPartagee(nom: string): boolean {
    return !this.ecran.etat.some((v) => v.nom === nom) && this.app.partages.some((p) => p.nom === nom);
  }

  /** Où se range la relecture d'une variable (« recharger ») : la vue, ou toute l'application pour une variable partagée. */
  relancesDe(nom: string): string {
    return this.estPartagee(nom) ? 'Partage.commun.relances' : 'relances';
  }

  private nomUnique(base: string): string {
    let resultat = base;
    for (let n = 2; this.nomsPris.has(resultat); n++) resultat = `${base}${n}`;
    this.nomsPris.add(resultat);
    return resultat;
  }

  private get nomStruct(): string {
    return this.nomForce ?? (this.parametres ? nomComposant(this.ecran.nom) : nomPage(this.ecran.nom));
  }

  // ─── Recensement ─────────────────────────────────────────────────────────

  private declarerVariables(): void {
    const v = this.portee.variables;
    if (this.app.langues) v.set('langue', { code: 'Langues.commun.code', type: TEXTE, opt: false });
    for (const e of this.app.partages) v.set(e.nom, { code: `Partage.commun.${nomSwift(e.nom)}`, type: e.type, opt: e.facultatif ?? false, origine: originePartage(e.nom) });
    for (const p of this.parametres ?? []) v.set(p.nom, { code: nomSwift(p.nom), type: p.type, opt: p.ouRien === true, origine: origineParametre(`composant ${this.ecran.nom}`, p.nom) });
    for (const p of this.ecran.parametresAdresse ?? []) v.set(p, { code: nomSwift(p), type: TEXTE, opt: false });
    for (const f of this.ecran.filtres ?? []) v.set(f.nom, { code: nomSwift(f.nom), type: f.nombre ? NOMBRE : TEXTE, opt: true });
    for (const e of this.ecran.etat) v.set(e.nom, { code: nomSwift(e.nom), type: e.type, opt: e.facultatif ?? false, origine: origineEtat(this.ecran.nom, e.nom) });
    // Un calcul peut lire ceux écrits plus haut : leur type se précise dans l'ordre.
    for (const c of this.ecran.calculs) {
      const e = this.valeurs.expr(c.valeur, c.type.genre === 'inconnu' ? undefined : c.type);
      // Un calcul de nombres dont la valeur est un Int (« puissance(53) + 1 ») le reste : il ne se change jamais.
      const entier = c.type.genre === 'nombre' && !c.type.entier && !c.type.unite && e.type.genre === 'nombre' && e.type.entier === true && !e.opt;
      v.set(c.nom, { code: nomSwift(c.nom), type: entier && c.type.genre === 'nombre' ? { ...c.type, entier: true as const } : plusPrecis(c.type, e.type), opt: c.facultatif ?? e.opt, calcul: true, ...(e.origine ? { origine: e.origine } : {}) });
    }
  }

  private recenser(noeuds: NoeudVue[], boucles: Fonction['parametres'], formulaire?: string): void {
    for (const noeud of noeuds) {
      this.ligne = noeud.ligne;
      switch (noeud.type) {
        case 'element':
          if (noeud.genre === 'champ') this.recenserChamp(noeud, formulaire, [...boucles].reverse().find((b) => b.cleDeLigne)?.nom);
          if (formulaire !== undefined && (noeud.genre === 'champ' || noeud.genre === 'bouton')) this.formulaireDe.set(noeud.id, formulaire);
          break;
        case 'formulaire':
          this.formulaires.set(noeud.id, { nom: noeud.nom, champs: [], parametres: boucles.map((b) => nomSwift(b.nom)) });
          this.recenser(noeud.corps, boucles, noeud.id);
          break;
        case 'bloc':
          this.recenser(noeud.corps, boucles, formulaire);
          break;
        case 'fenetre':
          this.fenetres.add(noeud.id);
          this.recenser(noeud.corps, boucles, formulaire);
          break;
        case 'condition':
          this.recenser(noeud.alors, boucles, formulaire);
          this.recenser(noeud.sinon, boucles, formulaire);
          break;
        case 'repetition': {
          const liste = this.valeurs.listePresente(noeud.liste);
          const type = plusPrecis(noeud.typeVariable, this.valeurs.elementDe(liste.type));
          this.portee.variables.set(noeud.variable, { code: nomSwift(noeud.variable), type, opt: false });
          // Un champ de la boucle a une valeur par ligne : ses événements reçoivent aussi l'identité de la ligne.
          const cle = contientUnChamp(noeud.corps) ? `cle_ligne_${noeud.variable}` : undefined;
          if (cle) this.bouclesAChamps.set(noeud, { suivi: this.nomUnique(nomSwift(`lignes_${noeud.variable}`)), cle: nomSwift(cle) });
          const dedans = [...boucles, { nom: noeud.variable, type, opt: false }, ...(noeud.rang ? [{ nom: noeud.rang, type: { genre: 'nombre' } as const, opt: false }] : []), ...(cle ? [{ nom: cle, type: TEXTE, opt: false, cleDeLigne: true as const }] : [])];
          this.recenser(noeud.corps, dedans, formulaire);
          for (const g of noeud.gestionnaires) this.enregistrer(g, dedans);
          break;
        }
        case 'locale': {
          const e = this.valeurs.expr(noeud.valeur, noeud.typeValeur.genre === 'inconnu' ? undefined : noeud.typeValeur);
          this.portee.variables.set(noeud.nom, { code: nomSwift(noeud.nom), type: plusPrecis(noeud.typeValeur, e.type), opt: e.opt, ...(e.origine ? { origine: e.origine } : {}) });
          break;
        }
        default:
          break;
      }
    }
  }

  private recenserChamp(noeud: Extract<NoeudVue, { type: 'element' }>, formulaire?: string, cle?: string): void {
    const libelle = noeud.contenu.type === 'texte' && noeud.contenu.parties.every((p) => 'texte' in p) ? noeud.contenu.parties.map((p) => ('texte' in p ? p.texte : '')).join('') : noeud.id;
    const variable = this.nomUnique(nomSwift(`champ_${simplifier(libelle) || noeud.id}`));
    const sorte = noeud.saisie?.sorte === 'nombre' || noeud.saisie?.sorte === 'case' ? noeud.saisie.sorte : undefined;
    this.portee.champs.set(noeud.id, { variable: cle ? `${variable}[${nomSwift(cle)}]` : variable, ...(sorte ? { sorte } : {}) });
    // « avec valeur … » : la dernière valeur de départ posée dans le champ.
    const depart = noeud.saisie?.valeur ? this.nomUnique(`${variable}Depart`) : undefined;
    this.champsEtat.push({ id: noeud.id, variable, ...(sorte ? { sorte } : {}), ...(depart ? { depart } : {}), ...(cle ? { lignes: true } : {}) });
    this.clesChamps.set(noeud.id, cleJson(libelle));
    this.libelles.set(noeud.id, libelle);
    this.libellesLangues.set(noeud.id, libellesEnLangues(noeud.contenu));
    if (noeud.saisie) this.saisies.set(noeud.id, noeud.saisie);
    if (formulaire !== undefined) this.formulaires.get(formulaire)?.champs.push(noeud.id);
  }

  private fonction(nom: string, parametres: Fonction['parametres'], gestionnaire: Gestionnaire, formulaire?: string): Fonction {
    const f: Fonction = { nom: this.nomUnique(nom), parametres, gestionnaire, ...(formulaire ? { formulaire } : {}) };
    this.fonctions.push(f);
    return f;
  }

  private enregistrer(g: Gestionnaire, parametres: Fonction['parametres']): void {
    this.ligne = g.ligne;
    this.parcourirActions(g.actions);
    const cible = g.cibles[0] ?? '';
    const nomCible = majuscule(nomSwift(sansGenre(cible) || 'page'));
    switch (g.declencheur) {
      case 'chargement':
        this.chargements.push(g);
        return;
      case 'minuterie':
        this.minuteries.push(g);
        return;
      case 'bas':
        this.basDesBlocs.set(cible, this.fonction(`quandArriveEnBas${nomCible}`, parametres, g));
        return;
      case 'glisse':
        if (g.sens) this.gestes.set(cible, { ...this.gestes.get(cible), [g.sens]: this.fonction(`quandGlisse${majuscule(g.sens)}${nomCible}`, parametres, g) });
        return;
      case 'ordre':
        this.ordres.set(g.variable ?? '', this.fonction(`quandOrdreChange${majuscule(nomSwift(g.variable ?? 'liste'))}`, parametres, g));
        return;
      case 'touche':
        if (g.touches !== undefined) this.raccourcis.push({ touches: g.touches, fonction: this.fonction(`quandAppuie${majuscule(nomSwift(g.touches.replace(/\+/g, '_')))}`, parametres, g) });
        return;
      case 'saisie':
      case 'pauseSaisie':
        this.saisiesSuivies.push({ gestionnaire: g, fonction: this.fonction(`${g.declencheur === 'saisie' ? 'quandEcrit' : 'quandPause'}${nomCible}`, parametres, g) });
        return;
      case 'collage': {
        const f = this.fonction(`quandColle${nomCible}`, parametres, g);
        for (const id of g.cibles) this.collages.set(id, f);
        return;
      }
      case 'changement': {
        const f = this.fonction(`quandChange${nomCible}`, parametres, g);
        for (const id of g.cibles) this.changements.set(id, [...(this.changements.get(id) ?? []), f]);
        return;
      }
      case 'soumission': {
        const formulaire = this.formulaires.get(cible);
        if (formulaire) formulaire.fonction = this.fonction(`quandSoumis${majuscule(nomSwift(formulaire.nom))}`, parametres, g, cible);
        return;
      }
      // Les jeux : « a chaque image » (une fonction appelée 60 fois par seconde), « quand l'utilisateur touche "…" ».
      case 'image':
        this.jeu.boucle = { fonction: this.fonction('aChaqueImage', parametres, g), ...(g.tantQue ? { tantQue: g.tantQue } : {}) };
        return;
      case 'toucheScene':
        this.jeu.touches.set(cible, this.fonction(`quandToucheScene${majuscule(nomSwift(cible.replace(/^scene-/, '')))}`, parametres, g));
        return;
      // « quand un evenement "tour" arrive » : appelée dans l'ordre d'arrivée, tant que la page est ouverte (Humalis/Salons.swift).
      case 'evenementSalon':
        this.ecoutesSalon.push({ evenement: cible, fonction: this.fonction(`quandEvenement${majuscule(nomSwift(cible.replace(/-/g, '_')))}`, parametres, g) });
        return;
      case 'fermetureFenetre':
        this.fermetures.push({ id: cible, fonction: this.fonction(`quandFermeFenetre${majuscule(nomSwift(cible.replace(/^fenetre_/, '')) || 'fenetre')}`, parametres, g) });
        return;
      case 'adresseVueWeb': {
        // La fonction reçoit la nouvelle adresse (« adresse »), en plus des variables de sa boucle.
        const f = this.fonction(`quandAdresseChange${nomCible}`, [...parametres, { nom: 'adresse', type: TEXTE, opt: false }], g);
        for (const id of g.cibles) this.adressesVueWeb.set(id, [...(this.adressesVueWeb.get(id) ?? []), f]);
        return;
      }
      case 'clic':
      case 'survol': {
        const f = this.fonction(`${g.declencheur === 'clic' ? 'quandClique' : 'quandSurvole'}${nomCible}`, parametres, g);
        const table = g.declencheur === 'clic' ? this.clics : this.survols;
        for (const id of g.cibles) table.set(id, [...(table.get(id) ?? []), f]);
        return;
      }
    }
  }

  private parcourirActions(actions: Gestionnaire['actions']): void {
    for (const a of actions) {
      if (a.type === 'visibilite') for (const id of a.ids) (a.visible ? this.montres : this.caches).add(id);
      if (a.type === 'changerTexte') for (const id of a.ids) this.textesChanges.add(id);
      if (a.type === 'connexion') {
        if (a.email.type === 'champ') this.champsEmail.add(a.email.id);
        if (a.motDePasse.type === 'champ') this.champsMotDePasse.add(a.motDePasse.id);
      }
      if (a.type === 'si') {
        this.parcourirActions(a.alors);
        this.parcourirActions(a.sinon);
      } else if (a.type === 'repetition' || a.type === 'tantQue' || a.type === 'repeter' || a.type === 'minuterie' || a.type === 'optimiste') this.parcourirActions(a.corps);
      else if (a.type === 'essayer') {
        this.parcourirActions(a.corps);
        this.parcourirActions(a.siErreur);
      } else if (a.type === 'selon') {
        a.cas.forEach((c) => this.parcourirActions(c.corps));
        this.parcourirActions(a.sinon);
      } else if (a.type === 'confirmation') {
        this.parcourirActions(a.alors);
        this.parcourirActions(a.sinon);
      } else if (a.type === 'message' && a.action) this.parcourirActions(a.action.actions);
    }
  }

  // ─── La page ─────────────────────────────────────────────────────────────

  /** Un widget d'une application dessinée : le même dessin que ses pages, à la taille que le système lui donne. */
  private get estWidget(): boolean { return this.nomForce?.startsWith('VueWidget') === true && this.ecran.dessin !== undefined; }

  generer(): string {
    return sousLaMemeCible(this.toutGenerer());
  }

  private toutGenerer(): string {
    this.ligne = this.ecran.ligne;
    this.declarerVariables();
    this.recenser(this.ecran.vue, []);
    const variablesDeLaPage = new Map(this.portee.variables);
    for (const g of this.ecran.gestionnaires) this.enregistrer(g, []);
    for (const f of this.fonctions) this.ecrireFonction(f, variablesDeLaPage);

    const chargements = this.corpsDesChargements(variablesDeLaPage);
    const minuteries = this.corpsDesMinuteries(variablesDeLaPage);
    // « a chaque image tant que … » : la condition, lue avec les variables de la page.
    this.restaurer(variablesDeLaPage);
    if (this.jeu.boucle?.tantQue) this.jeu.garde = this.valeurs.condition(this.jeu.boucle.tantQue);

    const vue = new Ecrivain();
    this.restaurer(variablesDeLaPage);
    vue.indenter(() => vue.indenter(() => vue.indenter(() => this.ecrireVue(vue, this.ecran.vue))));
    const corps = vue.texte();

    // « dessinee pour » : la même page au point près, sur Mac à l'échelle de la fenêtre, sur iPhone et iPad
    // à la largeur de l'écran ; chaque appareil avec ses feuilles et ses blocs « sur ios : » ou « sur macos : ».
    let corpsExact: CorpsExact | undefined;
    if (this.dessinAppel) corpsExact = this.corpsDeLAppel(this.dessinAppel, variablesDeLaPage);
    else if (this.ecran.dessin && this.app.cssExact) {
      const ecrire = (os: 'ios' | 'macos') => {
        this.osExact = os;
        this.titreExactVu = false;
        this.exact = this.app.cssExact!.resoudreVariantes(this.ecran.vue, this.ecran.dessin!, os, this.nomForce === 'BarreSite' ? 'barre' : this.estWidget ? 'widget' : 'page');
        const dessinee = new Ecrivain();
        this.restaurer(variablesDeLaPage);
        dessinee.indenter(() => dessinee.indenter(() => dessinee.indenter(() => this.ecrireVue(dessinee, this.ecran.vue))));
        const texte = this.avecCadres(dessinee.texte());
        const lu = { corps: texte, fond: this.exact.fond, page: this.exact.page, ...(this.exact.pleinEcran ? { pleinEcran: this.exact.pleinEcran } : {}) };
        this.exact = undefined;
        this.osExact = 'macos';
        return lu;
      };
      corpsExact = { mac: ecrire('macos'), ios: ecrire('ios') };
    }

    const tout = corps + (corpsExact ? corpsExact.mac.corps + corpsExact.ios.corps : '') + this.fonctions.map((f) => f.code ?? '').join('') + chargements.join('') + minuteries.map((m) => m.corps).join('')
      // Ce que la page attache lit sa place dans la pile (ecrireAttaches).
      + (minuteries.length || this.ecoutesSalon.length || this.jeu.boucle || this.fermetures.length || this.saisiesSuivies.length ? ' placeHumalis ' : '');
    const e = new Ecrivain();
    e.ligne('// Produit par Humalis.');
    e.ligne('import SwiftUI');
    if (/\bMarker\(/.test(tout)) e.ligne('import MapKit');
    e.ligne();
    e.bloc(`struct ${this.nomStruct}: View {`, () => {
      const initialisation = this.etatsInitialisesEnsemble();
      this.ecrireProprietes(e, tout, initialisation);
      if (initialisation.size > 0) this.ecrireInitialisation(e, tout, initialisation);
      e.ligne();
      this.ecrireBody(e, corps, chargements, minuteries, corpsExact);
      for (const f of this.fonctions) e.ligne(`\n${f.code}`.trimEnd());
      chargements.forEach((c) => {
        e.ligne();
        for (const l of c.trimEnd().split('\n')) e.ligne(l);
      });
    });
    const code = this.nommerLesVues(e.texte());
    if (!/\b(SceneHumalis|Scene3dHumalis|JeuHumalis|PhysiqueHumalis|Camera3dHumalis|boucleDeJeu)\b/.test(code)) return code;
    // Les routes et les composants gardent le même constructeur dans les cibles sans moteur de jeu.
    const remplacement = new Ecrivain();
    remplacement.bloc(`struct ${this.nomStruct}: View {`, () => {
      this.ecrireParametresVue(remplacement, tout);
      remplacement.ligne('var body: some View { EmptyView() }');
    });
    const debutVue = code.indexOf(`struct ${this.nomStruct}: View {`);
    return `${code.slice(0, debutVue)}#if !HUMALIS_AUTRE_CIBLE\n${code.slice(debutVue)}#else\n${remplacement.texte()}#endif\n`;
  }

  /** Les onglets de l'iPhone : une vue qui lit leurs noms et leurs badges, et les donne à la barre (« rangs » : ceux de cet appareil). */
  genererOnglets(rangs: number[]): string {
    this.declarerVariables();
    const textes = this.ecran.vue.map((n) => (n.type === 'element' ? this.valeurs.enTexte(n.contenu) : '""'));
    const lus = rangs.map((r) => `OngletLu(${textes[2 * r]}, ${textes[2 * r + 1]})`);
    const e = new Ecrivain();
    e.ligne('// Produit par Humalis : le nom et le badge de chaque onglet.');
    e.ligne('import SwiftUI');
    e.ligne();
    e.bloc(`struct ${this.nomStruct}: View {`, () => {
      e.ligne('let barre: ([OngletLu]) -> AnyView');
      this.ecrireProprietes(e, lus.join('\n'), new Set());
      e.ligne();
      e.ligne(`var body: some View { barre([${lus.join(', ')}]) }`);
    });
    return e.texte();
  }

  /** Le contenu d'un composant à état, avec les styles résolus à l'endroit de son appel. */
  private corpsDeLAppel(demande: DemandeDessin, variables: Map<string, Lecture>): CorpsExact {
    const ecrire = (os: 'ios' | 'macos') => {
      this.osExact = os;
      this.titreExactVu = false;
      // Un appel qui n'existe que sur un appareil (« sur ios : ») n'est dessiné que pour lui ; l'autre ne le montre jamais.
      this.exact = demande[os] ?? demande[os === 'ios' ? 'macos' : 'ios'];
      const e = new Ecrivain();
      this.restaurer(variables);
      // La ligne de la boucle où il est appelé : sa place arrive avec l'appel.
      this.rangsExacts.push('placeDessin.0, placeDessin.1');
      e.indenter(() => e.indenter(() => e.indenter(() => this.ecrireVue(e, this.ecran.vue))));
      this.rangsExacts.pop();
      this.exact = undefined;
      this.osExact = 'macos';
      return { corps: this.avecCadres(e.texte()), fond: '', page: '' };
    };
    return { mac: ecrire('macos'), ios: ecrire('ios') };
  }

  /** L'essai au point près : la place de chaque élément, sous le nom que le site lui donne. */
  private avecCadres(texte: string): string {
    return this.app.cadres ? texte.replace(/\.(accessibilityIdentifier|identifiantHumalis)\(("[^"]*")\)/g, (tout, _f, id: string) => `${tout}.modifier(CadreEssaiHumalis(id: ${id}))`) : texte;
  }

  /** Les composants à état appelés ici, dans l'ordre : leur vue n'est nommée qu'une fois leur style connu pour chaque appareil. */
  private readonly demandes = new Map<NoeudVue, { rang: number; demande: DemandeDessin }>();

  /** « ⟦2|index, total⟧( » : le nom de la vue dessinée pour l'appel n° 2, et la place de sa ligne si elle la lit. */
  private nommerLesVues(code: string): string {
    const vues = [...this.demandes.values()].map(({ demande }) => this.app.vueDessinee!(demande));
    return code.replace(/⟦(\d+)\|([^⟧]*)⟧\((\)?)/g, (_tout, rang: string, place: string, vide?: string) => {
      const vue = vues[Number(rang)]!;
      return `${vue.nom}(${vue.place ? `placeDessin: (${place})${vide ? '' : ', '}` : ''}${vide ?? ''}`;
    });
  }

  private restaurer(variables: Map<string, Lecture>): void {
    this.portee.variables.clear();
    for (const [n, l] of variables) this.portee.variables.set(n, l);
  }

  /** Une fonction d'événement : `async` seulement si elle attend quelque chose. */
  private secrets?: Set<string>;
  private ecrireFonction(f: Fonction, variables: Map<string, Lecture>): void {
    this.restaurer(variables);
    for (const p of f.parametres) this.portee.variables.set(p.nom, { code: nomSwift(p.nom), type: p.type, opt: p.opt });
    this.ligne = f.gestionnaire.ligne;
    const corps = new Ecrivain();
    corps.indenter(() => {
      if (litUnSecret(f.gestionnaire, (this.secrets ??= champsSecrets(this.ecran.vue)))) corps.ligne('SecretsHumalis.commun.cacher()');
      if (f.formulaire !== undefined) this.ecrireVerifications(corps, f.formulaire);
      const rattrape = f.formulaire !== undefined && contientEssai(f.gestionnaire.actions);
      if (rattrape) corps.ligne('let garder = EnsembleHumalis()');
      this.actions.ecrire(corps, f.gestionnaire.actions, { formulaire: f.formulaire !== undefined });
      // Une erreur rattrapée : la suite s'est exécutée, mais les champs restent remplis pour corriger.
      if (rattrape) corps.ligne('if garder.refuse { return }');
      if (f.formulaire !== undefined && !finitToujours(f.gestionnaire.actions)) {
        for (const id of this.formulaires.get(f.formulaire)?.champs ?? []) {
          const champ = this.portee.champs.get(id);
          // Un champ « avec valeur … » revient à sa valeur de départ ; les autres sont vidés.
          const depart = this.champsEtat.find((c) => c.id === id)?.depart;
          if (champ) corps.ligne(`${champ.variable} = ${depart ? `${depart} ?? ` : ''}${champ.sorte === 'case' ? 'false' : '""'}`);
        }
      }
    });
    const texte = corps.texte();
    f.asynchrone = /\bawait\b/.test(texte);
    const parametres = f.parametres.map((p) => `_ ${nomSwift(p.nom)}: ${this.app.types.swift(p.type, p.opt)}`).join(', ');
    const indente = texte.replace(/^(?=.)/gm, '  ');
    // « changer t.fait » : un paramètre de Swift ne change pas, sa copie si.
    const changes = nomsChanges(f.gestionnaire.actions);
    const copies = f.parametres.filter((p) => changes.has(p.nom)).map((p) => `    var ${nomSwift(p.nom)} = ${nomSwift(p.nom)}\n`).join('');
    f.code = `  private func ${f.nom}(${parametres})${f.asynchrone ? ' async' : ''} {\n${seulementSur(f.gestionnaire, copies + indente)}  }\n`;
  }

  private ecrireVerifications(e: Ecrivain, formulaire: string): void {
    const affiches = champsAffiches(this.ecran.vue);
    const visible = new Map<string, string>();
    for (const id of this.formulaires.get(formulaire)?.champs ?? []) {
      const { test, blocs } = affiches.get(id) ?? { blocs: [] };
      const conditions = [...(test ? [`(${this.valeurs.condition(test)})`] : []), ...blocs.filter((b) => this.montres.has(b) || this.caches.has(b)).map((b) => `visibilite[${chaineSwift(b)}] == true`)];
      const champ = this.portee.champs.get(id);
      if (!champ || conditions.length === 0) continue;
      // Un champ qui n'est pas à l'écran vaut vide, et n'est pas vérifié.
      visible.set(id, conditions.join(' && '));
      e.ligne(`if !(${conditions.join(' && ')}) { ${champ.variable} = ${champ.sorte === 'case' ? 'false' : '""'} }`);
    }
    for (const id of this.formulaires.get(formulaire)?.champs ?? []) {
      const champ = this.portee.champs.get(id);
      if (!champ) continue;
      const saisie = this.saisies.get(id);
      const libelle = this.libelles.get(id) ?? id;
      const libelles = (this.app.langues ?? [{ code: 'fr' }]).map(({ code }) => ({ code, libelle: this.libellesLangues.get(id)?.get(code) ?? libelle }));
      const messages = verificationsDuChamp(champ.variable, saisie, libelles).map(([, message]) => message);
      const tests = testsDuChamp(champ.variable, saisie);
      messages.forEach((message, i) => {
        const texte = message.length === 1 ? chaineSwift(message[0].texte) : `t([${message.map((m) => `${chaineSwift(m.code)}: ${chaineSwift(m.texte)}`).join(', ')}])`;
        e.bloc(`if ${visible.has(id) ? `${visible.get(id)} && (${tests[i]})` : tests[i]} {`, () => {
          e.ligne(`Messages.commun.afficher(${texte}, .erreur)`);
          e.ligne('return');
        });
      });
    }
  }

  private corpsDesChargements(variables: Map<string, Lecture>): string[] {
    return this.chargements.map((g, i) => {
      this.restaurer(variables);
      this.ligne = g.ligne;
      const corps = new Ecrivain();
      corps.indenter(() => this.actions.ecrire(corps, g.actions));
      // Le chargement repart au retour de la page : ses minuteries d'avant s'arrêtent, pour ne pas tourner deux fois.
      const depart = `planificateurDepart${this.chargements.length > 1 ? i + 1 : ''}`, brut = corps.texte();
      const pose = /\bplanificateur\./.test(brut) ? `  ${depart}.annuler()\n` : '';
      const texte = pose + brut.replace(/\bplanificateur\./g, `${depart}.`);
      // Une page qui lit la session attend de savoir qui est connecté.
      const session = /\bSession\.commun\.(connecte|admin|aRole)\b/.test(texte) ? '  await Session.commun.attendre()\n' : '';
      const nom = `auChargement${this.chargements.length > 1 ? i + 1 : ''}`;
      // « pages gardees sur l'appareil » : ses lectures montrent d'abord ce qui est gardé ; il se rejoue si la suite en dépend.
      const garde = /\bchargementHumalis\./.test(texte) ? `  let chargementHumalis = chargementGarde${i + 1}\n  chargementHumalis.commencer { await ${nom}() }\n` : '';
      return `private func ${nom}() async {\n${seulementSur(g, session + garde + texte)}}\n`;
    });
  }

  private corpsDesMinuteries(variables: Map<string, Lecture>): { nom: string; corps: string; id?: string; garde?: string; ms: string; repete: boolean }[] {
    return this.minuteries.flatMap((g, i) =>
      g.actions.flatMap((a) => {
        if (a.type !== 'minuterie') return [];
        this.restaurer(variables);
        this.ligne = g.ligne;
        const corps = new Ecrivain();
        this.actions.ecrireMinuterie(corps, a.corps);
        const garde = a.tantQue ? this.valeurs.condition(a.tantQue) : undefined;
        return [{ nom: `minuterie${i + 1}`, corps: seulementSur(g, corps.texte()), ...(garde ? { garde, id: garde } : {}), ms: this.valeurs.nombre(a.millisecondes), repete: a.mode === 'toutes' }];
      }),
    );
  }

  private ecrireParametresVue(e: Ecrivain, tout: string): void {
    const types = this.app.types;
    if (/\bplaceDessin\b/.test(tout)) e.ligne('let placeDessin: (Int, Int)');
    for (const p of this.parametres ?? []) e.ligne(`let ${nomSwift(p.nom)}: ${types.swift(p.type, p.ouRien === true)}`);
    // La classe d'un bloc qui entoure l'appel (« avec style … si … ») : sa condition, calculée là-bas.
    for (const nom of this.dessinAppel?.recues.tous() ?? []) e.ligne(`var ${nom}: Bool = false`);
    for (const p of this.ecran.parametresAdresse ?? []) e.ligne(`let ${nomSwift(p)}: String`);
    if (/\bsousPage\b/.test(tout)) e.ligne('var sousPage: AnyView? = nil');
    for (const f of this.ecran.filtres ?? []) e.ligne(`@State var ${nomSwift(f.nom)}: ${f.nombre ? 'Double?' : 'String?'}`);
  }

  private ecrireProprietes(e: Ecrivain, tout: string, initialisation: ReadonlySet<string>): void {
    const types = this.app.types;
    this.ecrireParametresVue(e, tout);
    for (const etat of this.ecran.etat) {
      if (initialisation.has(etat.nom)) e.ligne(`@State private var ${nomSwift(etat.nom)}: ${types.swift(etat.type, etat.facultatif ?? false)}`);
      else this.ecrireEtat(e, etat);
    }
    for (const champ of this.champsEtat) e.ligne(`@State private var ${champ.variable} = ${champ.lignes ? 'ChampsDeLignes(' : ''}${champ.sorte === 'case' ? 'false' : '""'}${champ.lignes ? ')' : ''}`);
    for (const { suivi } of this.bouclesAChamps.values()) e.ligne(`@State private var ${suivi} = LignesHumalis()`);
    for (const { gestionnaire } of this.saisiesSuivies) {
      const champ = gestionnaire.declencheur === 'pauseSaisie' ? this.portee.champs.get(gestionnaire.cibles[0] ?? '') : undefined;
      if (!champ) continue;
      const nom = `pause${this.pauses.size + 1}${majuscule(champ.variable)}`;
      this.pauses.set(gestionnaire, nom);
      e.ligne(`@State private var ${nom}: ${champ.sorte === 'case' ? 'Bool' : 'String'}? = nil`);
    }
    for (const champ of this.champsEtat) if (champ.depart) e.ligne(`@State private var ${champ.depart}: ${champ.sorte === 'case' ? 'Bool' : 'String'}? = nil`);
    const visibles = [...new Set([...this.montres, ...this.caches, ...this.fenetres])];
    if (visibles.length > 0) {
      const initiales = visibles.map((id) => `${chaineSwift(id)}: ${!this.montres.has(id) && !this.fenetres.has(id)}`).join(', ');
      e.ligne(`@State private var visibilite: [String: Bool] = [${initiales}]`);
    }
    if (this.textesChanges.size > 0) e.ligne('@State private var textes: [String: String] = [:]');
    // Les calculs de tableau ont leur propre état (EtatCalculHumalis, écrit avec eux).
    for (const nom of this.etatsRequetes) if (!this.calculsDeTableaux().has(nom) && !this.estPartagee(nom)) e.ligne(`@State private var ${this.nomEtatRequete(nom)} = EtatRequete()`);
    if (/(?<!\.)\brelances\[/.test(tout)) e.ligne('@State private var relances: [String: @MainActor () async -> Void] = [:]');
    if (/\bjetons\./.test(tout)) e.ligne('@State private var jetons = JetonsRequetes()');
    for (const nom of new Set(tout.match(/\bchargementGarde\d+\b/g) ?? [])) e.ligne(`@State private var ${nom} = LecturesGardees.Chargement()`);
    if (this.tablesTriees.length > 0) {
      e.ligne('#if os(macOS)');
      for (const t of this.tablesTriees) e.ligne(`@State private var ${t.nom}: [KeyPathComparator<LigneTableHumalis<${t.type}>>] = []`);
      e.ligne('#endif');
    }
    if (/\bplanificateur\./.test(tout)) e.ligne('@State private var planificateur = Planificateur()');
    for (const nom of planificateursDuDepart(tout)) e.ligne(`@State private var ${nom} = Planificateur()`);
    if (/\bdirects\./.test(tout)) e.ligne('@State private var directs = ConnexionsDirect()');
    if (/\bplaceHumalis\b/.test(tout)) e.ligne('@Environment(\\.placeHumalis) private var placeHumalis');
    if (/, page: suites\b/.test(tout)) e.ligne('@State private var suites = ReponsesOuvertesHumalis()');
    if (this.portee.besoins.has('cheminHumalis')) e.ligne('@Environment(\\.cheminHumalis) private var cheminHumalis');
    if (this.portee.besoins.has('mouvementReduit')) e.ligne('@Environment(\\.accessibilityReduceMotion) private var mouvementReduit');
    if (this.portee.besoins.has('themeSombre')) e.ligne('@Environment(\\.colorScheme) private var apparence');
    if (/\bmenuLateral\b/.test(tout)) e.ligne('@Environment(\\.menuLateral) private var menuLateral');
    const tableaux = this.calculsDeTableaux();
    for (const c of this.ecran.calculs) {
      const lecture = this.calculs(c.nom);
      if (!lecture) continue;
      // Un calcul qui rend un tableau se calcule à part, hors du fil principal (ecrireCalculDeTableau).
      if (tableaux.get(c.nom) === 'fond') {
        this.ecrireCalculDeTableau(e, c.nom, c.valeur);
        continue;
      }
      const v = this.valeurs.expr(c.valeur, lecture.type.genre === 'inconnu' ? undefined : lecture.type);
      e.ligne(`private var ${lecture.code}: ${types.swift(lecture.type, lecture.opt)} { ${lecture.opt ? this.valeurs.versOpt(v, lecture.type) : this.valeurs.vers(v, lecture.type)} }`);
      // « total est en chargement » : l'état des calculs de tableau qu'il lit.
      if (tableaux.has(c.nom)) e.ligne(`private var ${this.nomEtatRequete(c.nom)}: EtatCalculHumalis { .reunir([${this.etatsLusPar(c.valeur).join(', ')}]) }`);
    }
  }

  /**
   * Les calculs de la page qui lisent un tableau de données : « fond » s'il rend un tableau (calculé à part, dans un
   * état de la page), « lecture » sinon (« total = somme de ventes.prix », lu sur le tableau déjà calculé).
   */
  private calculsDeTableaux(): Map<string, 'fond' | 'lecture'> {
    return new Map(this.ecran.calculs.filter((c) => utiliseTableaux(c.valeur)).map((c) => [c.nom, c.type.genre === 'tableau' ? 'fond' : 'lecture'] as const));
  }

  /** Les variables de la page qu'une valeur lit, par leur nom. */
  private variablesLues(valeur: Valeur): string[] {
    const noms = new Set<string>();
    const visiter = (n: unknown): void => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) return n.forEach(visiter);
      const o = n as { type?: unknown; nom?: unknown };
      if (o.type === 'variable' && typeof o.nom === 'string') noms.add(o.nom);
      for (const v of Object.values(n)) visiter(v);
    };
    visiter(valeur);
    return [...noms];
  }

  /** Les états des calculs de tableau qu'une valeur lit. */
  private etatsLusPar(valeur: Valeur): string[] {
    const tableaux = this.calculsDeTableaux();
    return this.variablesLues(valeur).filter((nom) => tableaux.has(nom)).map((nom) => this.nomEtatRequete(nom));
  }

  /**
   * « calcul bilan = resume de ventes : … » : le tableau et son état sont des états de la page ; calculerBilan() le
   * construit (sur le fil principal, qui lit la page), puis le calcule hors du fil principal, et le relance quand ce
   * qu'il lit change (cleBilan, suivie par .task(id:) dans le corps).
   */
  private ecrireCalculDeTableau(e: Ecrivain, nom: string, valeur: Valeur): void {
    const n = nomSwift(nom);
    const N = majuscule(n);
    const etat = this.nomEtatRequete(nom);
    const tableaux = this.calculsDeTableaux();
    const cles = this.variablesLues(valeur).flatMap((v) => {
      const lue = this.portee.variables.get(v);
      if (!lue) return [];
      if (tableaux.get(v) === 'fond') return [`.tableau(${nomSwift(v)}.map(ObjectIdentifier.init))`, `.etat(${this.nomEtatRequete(v)})`];
      if (lue.type.genre === 'fonction' || lue.type.genre === 'tableau') return [];
      return [`.valeur(ValeurHumalis(${lue.code}))`];
    });
    const construction = valeur.type === 'tableau' ? this.valeurs.tableauSwift(valeur.noeud) : `try tableauPresentHumalis(${this.valeurs.expr(valeur).code})`;
    const attente = this.etatsLusPar(valeur);
    e.ligne(`@State private var ${n}: DonneesTableauHumalis? = nil`);
    e.ligne(`@State private var ${etat} = EtatCalculHumalis()`);
    e.ligne(`private var cle${N}: [CleDeCalculHumalis] { [${cles.join(', ')}] }`);
    e.bloc(`private func calculer${N}() async {`, () => {
      e.ligne('let construit: DonneesTableauHumalis');
      suite(e, 'do {', () => e.ligne(`construit = try { () throws -> DonneesTableauHumalis in ${construction} }()`));
      suite(e, '} catch is RienAMontrerHumalis {', () => {
        e.ligne('// Une entrée se calcule encore, ou rien n\'est choisi : son état, sans tableau.');
        e.ligne(`${n} = nil`);
        e.ligne(`${etat} = .reunir([${attente.join(', ')}])`);
        e.ligne('return');
      });
      suite(e, '} catch {', () => {
        e.ligne(`${n} = nil`);
        e.ligne(`${etat} = EtatCalculHumalis(statut: .erreur, message: raisonDe(error))`);
        e.ligne('return');
      });
      e.ligne('}');
      e.ligne(`${etat} = EtatCalculHumalis(statut: .chargement)`);
      suite(e, 'do {', () => {
        e.ligne('let calcule = try await calculerTableauHumalis(construit)');
        e.ligne('if Task.isCancelled { return }');
        e.ligne(`${n} = calcule`);
        e.ligne(`${etat} = EtatCalculHumalis()`);
      });
      suite(e, '} catch {', () => {
        e.ligne('if Task.isCancelled { return }');
        e.ligne(`${n} = nil`);
        e.ligne(`${etat} = EtatCalculHumalis(statut: .erreur, message: raisonDe(error))`);
      });
      e.ligne('}');
    });
  }

  /**
   * Une projection de fiche et son état source partagent la valeur calculée au démarrage. Une variable qui commence par ce
   * que la vue reçoit (« variable note = m.note ») attend « init » : Swift interdit qu'une propriété en initialise une autre.
   */
  private etatsInitialisesEnsemble(): Set<string> {
    const etats = this.ecran.etat.filter((etat) => !etat.memorisee && !etat.horsLigne);
    const noms = new Set(etats.map((etat) => etat.nom));
    const aUneProjection = etats.some(({ initiale }) => initiale.type === 'champDonnee' &&
      initiale.objet.type === 'variable' && noms.has(initiale.objet.nom));
    const recus = new Set([...(this.parametres ?? []).map((p) => p.nom), ...(this.ecran.parametresAdresse ?? []), ...(this.ecran.filtres ?? []).map((f) => f.nom)]);
    const litUnRecu = (noeud: unknown): boolean => {
      if (Array.isArray(noeud)) return noeud.some(litUnRecu);
      if (!noeud || typeof noeud !== 'object') return false;
      const n = noeud as { type?: unknown; nom?: unknown; variable?: unknown };
      // « {nom} » dans un texte : la variable est écrite par son chemin.
      if ((n.type === 'variable' && recus.has(String(n.nom))) || (typeof n.variable === 'string' && recus.has(n.variable.split('.')[0]!))) return true;
      return Object.values(noeud).some(litUnRecu);
    };
    return aUneProjection || etats.some((etat) => litUnRecu(etat.initiale)) ? noms : new Set();
  }

  private ecrireInitialisation(e: Ecrivain, tout: string, ensemble: ReadonlySet<string>): void {
    const types = this.app.types;
    const parametres = [
      ...(/\bplaceDessin\b/.test(tout) ? [['placeDessin', '(Int, Int)']] as const : []),
      ...(this.parametres ?? []).map(({ nom, type }) => [nomSwift(nom), types.swift(type)] as const),
      ...(this.dessinAppel?.recues.tous() ?? []).map((nom) => [nom, 'Bool = false'] as const),
      ...(this.ecran.parametresAdresse ?? []).map((nom) => [nomSwift(nom), 'String'] as const),
      ...(this.ecran.filtres ?? []).map(({ nom, nombre }) => [nomSwift(nom), nombre ? 'Double? = nil' : 'String? = nil'] as const),
      ...(/\bsousPage\b/.test(tout) ? [['sousPage', 'AnyView? = nil']] as const : []),
    ];
    e.ligne();
    e.bloc(`init(${parametres.map(([nom, type]) => `${nom}: ${type}`).join(', ')}) {`, () => {
      const filtres = new Set((this.ecran.filtres ?? []).map((f) => nomSwift(f.nom)));
      for (const [nom] of parametres) {
        e.ligne(filtres.has(nom) ? `_${nom} = State(initialValue: ${nom})` : `self.${nom} = ${nom}`);
      }
      const precedents = new Set<string>();
      for (const etat of this.ecran.etat) {
        if (!ensemble.has(etat.nom)) continue;
        const nom = nomSwift(etat.nom);
        const type = types.swift(etat.type, etat.facultatif ?? false);
        precedents.add(etat.nom);
        e.ligne(`let ${nom}: ${type} = ${this.valeurInitiale(etat, precedents)}`);
        e.ligne(`_${nom} = State(initialValue: ${nom})`);
      }
    });
  }

  private calculs(nom: string): Lecture | undefined {
    return this.portee.variables.get(nom);
  }

  /**
   * La valeur de départ d'une variable, sans lire une autre variable de la page : Swift interdit qu'une propriété
   * en initialise une autre (« variable taille = longueur de mot »). Chaque variable citée est remplacée par sa
   * propre valeur de départ, jusqu'au bout.
   */
  private initialeAutonome(valeur: Valeur, vues: ReadonlySet<string> = new Set()): Valeur {
    const etats = new Map(this.ecran.etat.map((x) => [x.nom, x]));
    const remplacer = (noeud: unknown, deja: ReadonlySet<string>): unknown => {
      if (Array.isArray(noeud)) return noeud.map((n) => remplacer(n, deja));
      if (!noeud || typeof noeud !== 'object') return noeud;
      const n = noeud as { type?: unknown; nom?: unknown };
      if (n.type === 'variable' && typeof n.nom === 'string' && etats.has(n.nom) && !deja.has(n.nom)) {
        return remplacer(etats.get(n.nom)!.initiale, new Set([...deja, n.nom]));
      }
      return Object.fromEntries(Object.entries(noeud).map(([cle, v]) => [cle, remplacer(v, deja)]));
    };
    return remplacer(valeur, vues) as Valeur;
  }

  private valeurInitiale(etat: Etat, precedents: ReadonlySet<string>): string {
    const v = this.valeurs.expr(this.initialeAutonome(etat.initiale, precedents), etat.type);
    return etat.facultatif ? this.valeurs.versOpt(v, etat.type) : this.valeurs.vers(v, etat.type);
  }

  private ecrireEtat(e: Ecrivain, etat: Etat): void {
    const types = this.app.types;
    const opt = etat.facultatif ?? false;
    const type = types.swift(etat.type, opt);
    const initiale = this.valeurInitiale(etat, new Set([etat.nom]));
    const nom = nomSwift(etat.nom);
    if (etat.memorisee || etat.horsLigne) {
      const cle = `${this.app.cle}:${simplifier(this.ecran.nom)}:${simplifier(etat.nom)}`;
      e.ligne(`@Memorisee(${chaineSwift(cle)}${etat.secret ? ', secret: true' : ''}${etat.horsLigne ? ', fichier: true' : ''}) private var ${nom}: ${type} = ${initiale}`);
    } else e.ligne(`@State private var ${nom}: ${type} = ${initiale}`);
  }

  /** « glisse vers … sur "x" » : le modificateur des gestes de ce bloc, s'il en a. */
  private gestesDe(id: string | undefined): string[] {
    const gestes = id !== undefined ? this.gestes.get(id) : undefined;
    if (!gestes) return [];
    const sens = (['gauche', 'droite', 'haut', 'bas'] as const).filter((s) => gestes[s]);
    return [`.gesteHumalis(${sens.map((s) => `${s}: { ${this.appel(gestes[s]!)} }`).join(', ')})`];
  }

  /** L'appel d'une fonction d'événement, avec ses variables de boucle. */
  private appel(f: Fonction): string {
    const args = f.parametres.map((p) => nomSwift(p.nom)).join(', ');
    return f.asynchrone ? `Task { await ${f.nom}(${args}) }` : `${f.nom}(${args})`;
  }

  /** Ce qui est attaché ici a besoin d'une ancre : le contenu peut être vide (ancres.ts). */
  private ancree(attaches: string): boolean {
    return attaches.trim() !== '' && !montreToujours(this.ecran.vue, (id) => !this.montres.has(id) && !this.caches.has(id));
  }

  /** Ce qui est attaché à toute la page ou à tout le composant : chargements, minuteries, écoutes, raccourcis. */
  private ecrireAttaches(chargements: string[], minuteries: ReturnType<GenerateurPage['corpsDesMinuteries']>): string {
    const e = new Ecrivain();
    e.indenter(() => {
      for (const n of this.ecran.vue) if (n.type === 'bloc' && n.natif) this.modificateurNatif(e, n);
      // Les calculs de tableau : relancés quand ce qu'ils lisent change.
      for (const [nom, genre] of this.calculsDeTableaux()) {
        if (genre === 'fond') e.ligne(`.tacheHumalis(id: cle${majuscule(nomSwift(nom))}) { await calculer${majuscule(nomSwift(nom))}() }`);
      }
      chargements.forEach((_, i) => {
        const nom = `auChargement${chargements.length > 1 ? i + 1 : ''}`;
        const tour = this.app.seRelit ? ['RelectureHumalis.commun.tour'] : [], adresse = (this.ecran.parametresAdresse ?? []).map(nomSwift);
        const parametres = adresse.length ? [...adresse, ...tour.map((t) => `"\\(${t})"`)] : tour;
        // Couverte par une autre, la page reste là ; quand elle revient devant, son chargement repart une fois.
        e.ligne(`.tacheHumalis(${parametres.length ? `id: ${parametres.length === 1 ? parametres[0] : `[${parametres.join(', ')}]`}, ` : ''}auRetour: true) { await ${nom}() }`);
      });
      // « a chaque image » : 60 pas par seconde tant que la page est ouverte (Humalis/Jeux.swift).
      const boucle = this.jeu.boucle;
      if (boucle) {
        e.bloc(`.tacheHumalis${this.jeu.garde ? `(id: ${this.jeu.garde})` : ''} {`, () => {
          if (this.jeu.garde) e.ligne(`guard ${this.jeu.garde} else { return }`);
          e.ligne(`await boucleDeJeu(actif: { ${this.jeu.garde ? `${this.jeu.garde} && ` : ''}placeHumalis?.couverte != true }) { ${this.appel(boucle.fonction)} }`);
        });
      }
      if (this.ecoutesSalon.length > 0) {
        e.bloc('.tacheHumalis {', () => {
          e.bloc('for await evenement in SalonHumalis.partage.evenements() {', () => {
            e.ligne('if placeHumalis?.couverte == true { continue }');
            e.ligne('SalonHumalis.partage.recevant(evenement)');
            e.bloc('switch evenement.nom {', () => {
              for (const { evenement, fonction } of this.ecoutesSalon) e.ligne(`case ${JSON.stringify(evenement)}: ${fonction.asynchrone ? 'await ' : ''}${fonction.nom}()`);
              e.ligne('default: break');
            });
          });
        });
      }
      for (const m of minuteries) {
        e.bloc(`.tacheHumalis${m.id ? `(id: ${m.id})` : ''} {`, () => {
          if (m.garde) e.ligne(`guard ${m.garde} else { return }`);
          e.bloc(`await minuterie(${m.ms}, repete: ${m.repete}, place: placeHumalis) { arreter in`, () => {
            e.ligne('_ = arreter');
            for (const l of m.corps.trimEnd().split('\n')) if (l !== '') e.ligne(l);
          });
        });
      }
      // « champ "Nom" avec valeur nom » : tant que la personne n'a rien changé au champ, il suit sa valeur de départ.
      for (const champ of this.champsEtat) {
        const saisie = this.saisies.get(champ.id);
        if (!champ.depart || !saisie?.valeur) continue;
        e.ligne(`.onChange(of: ${this.departSwift(saisie.valeur, saisie.sorte)}, initial: true) { _, nouvelle in if ${champ.depart} == nil || ${champ.variable} == ${champ.depart} { ${champ.variable} = nouvelle }; ${champ.depart} = nouvelle }`);
      }
      // « quand la fenetre "…" se ferme » : chaque passage d'ouverte à fermée (son bouton, glisser vers le bas, Échap, « cacher »).
      for (const { id, fonction } of this.fermetures) e.ligne(`.onChange(of: visibilite[${chaineSwift(id)}] ?? false) { avant, apres in if avant && !apres && placeHumalis?.couverte != true { ${this.appel(fonction)} } }`);
      for (const { gestionnaire, fonction } of this.saisiesSuivies) {
        const champ = this.portee.champs.get(gestionnaire.cibles[0] ?? '');
        if (!champ) continue;
        if (gestionnaire.declencheur === 'saisie') e.ligne(`.onChange(of: ${champ.variable}) { if placeHumalis?.couverte != true { ${this.appel(fonction)} } }`);
        else {
          // La tâche part aussi à l'ouverture de la page : seule une valeur que la personne change compte, comme dans un navigateur.
          const lue = this.pauses.get(gestionnaire)!, depart = this.champsEtat.find((x) => x.variable === champ.variable)?.depart;
          e.ligne(`.tacheHumalis(id: ${champ.variable}) { let ecrite = ${champ.variable}; if ${lue} == nil || ${lue} == ecrite${depart ? ` || ecrite == ${depart}` : ''} { ${lue} = ecrite; return }; ${lue} = ecrite; try? await Task.sleep(for: .milliseconds(${gestionnaire.millisecondes ?? 300})); if !Task.isCancelled { ${fonction.asynchrone ? 'await ' : ''}${fonction.nom}() } }`);
        }
      }
      // « calcul proches = les 5 plus proches de … parmi article » : relue 300 ms après le dernier changement
      // du texte ; SwiftUI annule la lecture précédente quand le texte change.
      for (const r of this.ecran.recherchesSens ?? []) {
        const etat = this.ecran.etat.find((x) => x.nom === r.variable);
        const texte = this.valeurs.texte(r.texte);
        e.ligne(`.tacheHumalis(id: ${texte}) { try? await Task.sleep(for: .milliseconds(300)); if Task.isCancelled { return }; if let lus = await Serveur.commun.proches(${chaineSwift(r.adresse.startsWith('/') ? r.adresse : '/api/' + r.adresse)}, texte: ${texte}, nombre: ${r.nombre}, comme: ${this.app.types.swift(etat?.type ?? { genre: 'inconnu' } as never, false)}.self) { ${nomSwift(r.variable)} = lus } }`);
      }
      for (const { touches: t, fonction } of this.raccourcis) e.ligne(`.background { Button("") { ${this.appel(fonction)} }${touches(t)}.opacity(0).accessibilityHidden(true) }`);
      const code = this.fonctions.map((f) => f.code).join('') + chargements.join('');
      const quittee = [...(/planificateur\./.test(code) ? ['planificateur.annuler()'] : []), ...planificateursDuDepart(code).map((nom) => `${nom}.annuler()`), ...(/\bdirects\./.test(code) ? ['directs.annuler()'] : []), ...(/, page: suites\b/.test(code) ? ['suites.arreter()'] : [])];
      // Le micro et la caméra s'arrêtent dès que la page est couverte ; le reste attend son retour.
      const couverte = [...(/\bConversationHumalis\.commune\.parler\(/.test(code) ? ['ConversationHumalis.commune.raccrocherAvecLaPage()'] : []), ...(/\bEnregistrementHumalis\.commun\.enregistrer\(/.test(code) ? ['EnregistrementHumalis.commun.jeter()'] : []), ...(/\bDicteeHumalis\.commune\.dicter/.test(code) ? ['DicteeHumalis.commune.arreter()'] : [])];
      const fins = [...(couverte.length ? [`couverte: { ${couverte.join('; ')} }`] : []), ...(quittee.length ? [`quittee: { ${quittee.join('; ')} }`] : [])];
      if (fins.length > 0) e.ligne(`.finHumalis(${fins.join(', ')})`);
    });
    return e.texte();
  }

  private ecrireBody(e: Ecrivain, corps: string, chargements: string[], minuteries: ReturnType<GenerateurPage['corpsDesMinuteries']>, corpsExact?: CorpsExact): void {
    const { titre } = titreEtDescription(this.ecran, this.app.langues);
    const titreCode = this.titreCode(titre);
    const attaches = this.ecrireAttaches(chargements, minuteries);
    e.bloc('var body: some View {', () => {
      // Une ancre doit exister pour qu'on y aille : une page qui en a construit tout son contenu.
      // Un bloc « sur ios : » ne change pas la forme de la page : ses enfants comptent comme ceux de la page.
      const directs = this.noeudsDirects();
      const paresseuse = directs.some((n) => n.type === 'repetition') && !contientAncre(directs, this.app.composantsAncres) && !JSON.stringify(this.ecran.vue).includes('"ancre"');
      const racine = this.ecran.vue.some((n) => n.type === 'formulaire' && n.reglages) ? ', racine: .reglages' : directs.some((n) => n.type === 'repetition' && (actionsDeLaLigne(n.corps, false).length > 0 || actionsDeLaLigne(n.corps, false, 'droite').length > 0)) ? ', racine: .liste' : '';
      if (corpsExact !== undefined && this.dessinAppel) {
        e.ligne('Group {');
        if (this.ancree(attaches)) e.ligne('  AncreHumalis().itemHumalis(.absent)');
        const lignes = (lu: { corps: string }) => { for (const l of lu.corps.trimEnd().split('\n')) if (l !== '') e.ligne(l.slice(2)); };
        if (corpsExact.mac.corps === corpsExact.ios.corps) lignes(corpsExact.mac);
        else {
          e.ligne('#if os(macOS)');
          lignes(corpsExact.mac);
          e.ligne('#else');
          lignes(corpsExact.ios);
          e.ligne('#endif');
        }
        e.ligne('}');
      } else if (corpsExact !== undefined && this.estWidget) {
        const widget = (lu: { corps: string; page: string }) => {
          e.ligne(`WidgetDessineHumalis(fond: ${lu.page}) {`);
          for (const l of lu.corps.trimEnd().split('\n')) if (l !== '') e.ligne(l.slice(2));
          e.ligne('}');
        };
        e.ligne('Group {');
        if (corpsExact.mac.corps === corpsExact.ios.corps && corpsExact.mac.page === corpsExact.ios.page) widget(corpsExact.ios);
        else {
          e.ligne('#if os(macOS)');
          widget(corpsExact.mac);
          e.ligne('#else');
          widget(corpsExact.ios);
          e.ligne('#endif');
        }
        e.ligne('}');
      } else if (corpsExact !== undefined) {
        const d = this.ecran.dessin!;
        const jusquEnBas = this.app.cssExact!.basLu;
        const page = (lu: { corps: string; fond: string; page: string; pleinEcran?: true | number[] }, ios: boolean) => {
          const fond = `${ios && lu.fond !== 'StyleHumalis.racine' ? `, fond: ${lu.fond}` : ''}${this.app.cssExact!.pageBarree && lu.fond !== 'StyleHumalis.racine' ? `, barreDeDefilement: ${lu.fond}` : ''}`;
          const plein = ios ? `${lu.pleinEcran === true ? ', pleinEcran: true' : lu.pleinEcran ? `, pleinEcranParmi: [${lu.pleinEcran.join(', ')}]` : ''}${jusquEnBas ? ', jusquEnBas: true' : ''}` : '';
          e.ligne(this.nomForce ? 'Group {' : `PageDessineeHumalis(largeur: ${d.largeur}, hauteur: ${d.hauteur}${fond}${plein}${!ios && d.pleine ? `, titre: ${titreCode}` : ''}) {`);
          // La boîte main.humalis-page, comme sur le site ; la barre latérale n'en a pas.
          const boite = this.nomForce !== 'BarreSite';
          if (boite) e.ligne(`  BoitePageHumalis(${lu.page}) {`);
          for (const l of lu.corps.trimEnd().split('\n')) if (l !== '') e.ligne(boite ? l : l.slice(2));
          if (boite) e.ligne(this.app.cadres ? '  }.modifier(CadreEssaiHumalis(id: "@page"))' : '  }');
          e.ligne('}');
        };
        e.ligne('Group {');
        // Le même code sur les deux appareils : écrit une seule fois.
        if (corpsExact.mac.corps === corpsExact.ios.corps && corpsExact.mac.page === corpsExact.ios.page && (corpsExact.ios.fond === 'StyleHumalis.racine' || this.nomForce) && !corpsExact.ios.pleinEcran && (!jusquEnBas || this.nomForce) && (!d.pleine || this.nomForce)) page(corpsExact.mac, false);
        else {
          e.ligne('#if os(macOS)');
          page(corpsExact.mac, false);
          e.ligne('#else');
          page(corpsExact.ios, true);
          e.ligne('#endif');
        }
        e.ligne('}');
      } else {
        // Un seul élément : la pile ne change pas sa place. À plusieurs, chacun garde la sienne, sans repère.
        const regionSite = this.ecran.vue.length !== 1 ? undefined : this.nomForce === 'EnteteSite' ? 'entete' : this.nomForce === 'PiedSite' ? 'pied' : undefined;
        const groupe = this.parametres !== undefined || this.nomForce !== undefined;
        e.ligne(regionSite ? 'VStack(alignment: .leading, spacing: 0) {' : groupe ? 'Group {' : `PageHumalis(titre: ${titreCode}${paresseuse ? ', paresseuse: true' : ''}${racine}${this.ecran.pleineFenetre ? ', pleineFenetre: true' : ''}${this.ecran.barreSysteme ? ', barre: true' : ''}) {`);
        if (groupe && this.ancree(attaches)) e.ligne(`  AncreHumalis()${this.app.cssExact ? '.itemHumalis(.absent)' : ''}`);
        for (const l of corps.trimEnd().split('\n')) if (l !== '') e.ligne(l.slice(2));
        e.ligne(regionSite ? `}.modifier(RegionHumalis(genre: .${regionSite}))` : '}');
      }
      for (const l of attaches.trimEnd().split('\n')) if (l !== '') e.ligne(l);
    });
  }

  /** Ce qu'un composant natif pose sur la page entière : barre d'outils, recherche, actualisation. */
  private modificateurNatif(e: Ecrivain, n: Extract<NoeudVue, { type: 'bloc' }>): void {
    const natif = n.natif!;
    if (natif.genre === 'outils') {
      e.bloc('.toolbar {', () => e.bloc('ToolbarItemGroup(placement: .primaryAction) {', () => this.ecrireCorps(e, n.corps)));
    } else if (natif.genre === 'recherche') {
      const lue = this.portee.variables.get(natif.variable!);
      if (!lue) return this.refuser(n.ligne, `« recherche dans ${natif.variable} » : cette variable est inconnue ici`);
      const lien = lue.code.includes('.') ? `Binding(get: { ${lue.code} }, set: { ${lue.code} = $0 })` : `$${lue.code}`;
      // Sur iPhone, dans une liste, la recherche se cacherait jusqu'à ce qu'on tire la page.
      e.ligne('#if os(iOS)');
      e.ligne(`.searchable(text: ${lien}, placement: .navigationBarDrawer(displayMode: .always), prompt: ${chaineSwift(natif.indice ?? 'Rechercher')})`);
      e.ligne('#else');
      e.ligne(`.searchable(text: ${lien}, prompt: ${chaineSwift(natif.indice ?? 'Rechercher')})`);
      e.ligne('#endif');
    } else if (natif.genre === 'actualiser') {
      const bouton = n.corps.find((c) => c.type === 'element');
      const f = bouton && bouton.type === 'element' ? this.clics.get(bouton.id)?.[0] : undefined;
      if (!f) return;
      const args = f.parametres.map((p) => nomSwift(p.nom)).join(', ');
      e.ligne('#if os(iOS)');
      e.ligne(`.refreshable { ${f.asynchrone ? 'await ' : ''}${f.nom}(${args}) }`);
      e.ligne('#else');
      e.bloc('.toolbar {', () => e.bloc('ToolbarItem(placement: .primaryAction) {', () => this.ecrireCorps(e, n.corps)));
      e.ligne('#endif');
    }
  }

  /** Vrai si le composant natif s'est écrit ; sinon, le bloc s'écrit comme son équivalent. */
  private ecrireNatif(e: Ecrivain, n: Extract<NoeudVue, { type: 'bloc' }>): boolean {
    const natif = n.natif!;
    const enTete = this.ecran.vue.includes(n);
    switch (natif.genre) {
      case 'vide': {
        const titre = n.corps[0];
        const description = n.corps[1];
        const texte = (v: NoeudVue | undefined) => (v && v.type === 'element' ? this.valeurs.enTexte(v.contenu) : '""');
        e.ligne(`ContentUnavailableView { Label(${texte(titre)}, systemImage: ${chaineSwift(natif.icone ? nomIcone(natif.icone) : 'tray')}) }${description ? ` description: { Text(verbatim: ${texte(description)}) }` : ''}`);
        return true;
      }
      case 'outils':
      case 'recherche':
      case 'actualiser':
        return enTete;
      case 'options':
      case 'glisser':
        return true;
      case 'groupe': {
        if (!this.dansReglages) return false;
        const titre = n.corps[0];
        e.bloc(`Section(${titre && titre.type === 'element' ? this.valeurs.enTexte(titre.contenu) : '""'}) {`, () => this.ecrireCorps(e, n.corps.slice(1)));
        return true;
      }
      case 'table': {
        const rangee = n.corps[0];
        const ligne = rangee?.type === 'repetition' ? rangee.corps[0] : undefined;
        if (rangee?.type !== 'repetition' || ligne?.type !== 'bloc') return false;
        const liste = this.valeurs.listePresente(rangee.liste);
        const nom = nomSwift(rangee.variable);
        const avant = new Map(this.portee.variables);
        this.portee.variables.set(rangee.variable, { code: nom, type: plusPrecis(rangee.typeVariable, this.valeurs.elementDe(liste.type)), opt: false });
        const typeLigne = this.app.types.swift(this.portee.variables.get(rangee.variable)!.type);
        const tri = `triTable${this.tablesTriees.length + 1}`;
        this.tablesTriees.push({ nom: tri, type: typeLigne });
        // Chaque colonne a sa clé de tri : un nombre se trie comme un nombre, le reste comme un texte.
        const cles = ligne.corps.map((cellule) => {
          if (cellule.type !== 'element') return '.texte("")';
          const lue = this.valeurs.expr(cellule.contenu);
          return lue.type.genre === 'nombre' ? `.nombre(${lue.opt ? `${lue.code} ?? 0` : lue.code})` : `.texte(${this.valeurs.enTexte(cellule.contenu)})`;
        });
        e.ligne('#if os(macOS)');
        // Les types écrits en entier : sans eux, le compilateur Swift abandonne à partir de quatre colonnes.
        const ligneTable = `LigneTableHumalis<${typeLigne}>`;
        e.ligne(`let lignes${tri}: [${ligneTable}] = ${liste.code}.enumerated().map { (rangTable: Int, ${nom}: ${typeLigne}) -> ${ligneTable} in ${ligneTable}(id: rangTable, valeur: ${nom}, cles: [${cles.join(', ')}]) }.sorted(using: ${tri})`);
        e.bloc(`Table(lignes${tri}, sortOrder: $${tri}) {`, () => {
          (natif.colonnes ?? []).forEach((titre, i) => {
            e.bloc(`TableColumn(${chaineSwift(titre)}, value: \\${ligneTable}.cles[${i}]) { rangee in`, () => {
              e.ligne(`let ${nom} = rangee.valeur`);
              this.ecrireNoeud(e, ligne.corps[i]);
            });
          });
        });
        e.indenter(() => e.ligne('.frame(minHeight: 320)'));
        e.ligne('#else');
        this.restaurer(avant);
        this.ecrireCorps(e, n.corps);
        e.ligne('#endif');
        return true;
      }
      default:
        return false;
    }
  }

  private titreCode(titre: string): string {
    // « apercu : titre "Réglages" » : le titre que la page se donne, dans l'onglet du site comme dans la fenêtre.
    if (this.ecran.apercu?.titre) return this.valeurs.texte(this.ecran.apercu.titre);
    const premier = (noeuds: NoeudVue[]): Valeur | undefined => {
      for (const n of noeuds) {
        if (n.type === 'element' && n.genre === 'titre') return n.contenu;
        if (n.type === 'bloc') {
          const v = premier(n.corps);
          if (v) return v;
        }
      }
      return undefined;
    };
    const valeur = premier(this.ecran.vue);
    return valeur?.type === 'texte' && valeur.versions ? this.valeurs.texte(valeur) : chaineSwift(titre);
  }

  // ─── La vue ──────────────────────────────────────────────────────────────

  private ecrireVue(e: Ecrivain, noeuds: NoeudVue[]): void {
    noeuds.forEach((noeud, i) => {
      const suivant = noeuds[i + 1];
      // « menu d'options » : il se pose sur l'élément juste au-dessus.
      if (suivant?.type === 'bloc' && suivant.natif?.genre === 'options' && this.boutonSansAction(noeud)) {
        // Un bouton qui n'a pas d'action à lui ouvre son menu au toucher, comme au clic sur le site.
        this.menuDuBouton = suivant.corps;
        this.ecrireNoeud(e, noeud);
        this.menuDuBouton = undefined;
      } else if (suivant?.type === 'bloc' && suivant.natif?.genre === 'options') {
        e.bloc('Group {', () => this.ecrireNoeud(e, noeud));
        e.indenter(() => e.bloc('.contextMenu {', () => this.boutonsSysteme(e, suivant.corps)));
      } else this.ecrireNoeud(e, noeud);
    });
  }

  /** « menu d'options » d'un bouton sans action : ses options, écrites dans un Menu à la place du Button. */
  private menuDuBouton?: NoeudVue[];

  private boutonSansAction(noeud: NoeudVue): boolean {
    return noeud.type === 'element' && noeud.genre === 'bouton' && (this.clics.get(noeud.id) ?? []).length === 0 && this.formulaireDe.get(noeud.id) === undefined
      && noeud.cible === undefined && noeud.adresseValeur === undefined && noeud.externe === undefined && noeud.externeValeur === undefined;
  }

  /** Dans une application où une ligne glisse, un bouton touché pendant ce geste ne répond pas : SwiftUI jouerait les deux. */
  private auToucher(faire: string): string {
    const suite = faire && this.app.vibration ? `VibrationHumalis.toucher(); ${faire}` : faire;
    return suite && this.app.glissements ? `if GlissementHumalis.libre { ${suite} }` : suite;
  }

  /** Le début d'un bouton : « Button { … } label: { », ou « Menu { options } label: { » pour un bouton à menu. */
  private debutBouton(e: Ecrivain, faire: string[]): boolean {
    const menu = this.menuDuBouton;
    if (!menu || faire.length > 0) {
      e.ligne(`Button { ${this.auToucher(faire.join('; '))} } label: {`);
      return false;
    }
    this.menuDuBouton = undefined;
    e.bloc('Menu {', () => this.boutonsSysteme(e, menu), '} label: {');
    return true;
  }

  /** Glisser et menus n'acceptent que des boutons simples : un titre et une icône, sans mise en forme. */
  private boutonsSysteme(e: Ecrivain, noeuds: NoeudVue[]): void {
    for (const n of noeuds) {
      if (n.type === 'bloc' && n.plateforme !== undefined && SYSTEMES_APPLE[n.plateforme]) {
        e.ligne(`#if os(${SYSTEMES_APPLE[n.plateforme]})`);
        this.boutonsSysteme(e, n.corps);
        e.ligne('#endif');
      }
      if (n.type === 'condition') {
        const { test, sinon } = this.conditionLue(n);
        e.bloc(`if ${test} {`, () => this.boutonsSysteme(e, n.alors));
        if (n.sinon.length) e.bloc(sinon ? `else if ${sinon} {` : 'else {', () => this.boutonsSysteme(e, n.sinon));
      }
      if (n.type !== 'element' || n.genre !== 'bouton') continue;
      const faire = (this.clics.get(n.id) ?? []).map((f) => this.appel(f)).join('; ');
      const titre = this.valeurs.enTexte(n.contenu);
      e.ligne(n.reglages?.icone ? `Button(${titre}, systemImage: ${chaineSwift(nomIcone(n.reglages.icone))}) { ${faire} }` : `Button(${titre}) { ${faire} }`);
    }
  }

  /** Les éléments de la page, en traversant les blocs « sur ios : » et « sur macos : ». */
  private noeudsDirects(): NoeudVue[] {
    return this.ecran.vue.flatMap((n) => (n.type === 'bloc' && n.plateforme ? n.corps : [n]));
  }

  /** Le style du bloc qui fait la ligne d'une boucle, même écrit dans un « si » : ses coins et sa couleur servent à ses actions. */
  private styleDeLaLigne(corps: NoeudVue[]): string | undefined {
    for (const n of corps) {
      if (n.type === 'bloc' && n.plateforme !== undefined) { const lu = n.plateforme === this.osExact ? this.styleDeLaLigne(n.corps) : undefined; if (lu) return lu; }
      else if (n.type === 'bloc' && !n.natif) { const entree = this.exact!.de(n); return entree && this.codeExact(entree, this.exact!.etats.get(n)); }
      else if (n.type === 'condition') {
        const alors = this.styleDeLaLigne(n.alors), sinon = this.styleDeLaLigne(n.sinon);
        if (alors && sinon && alors !== sinon) return `(${this.valeurs.condition(n.test)} ? ${alors} : ${sinon})`;
        if (alors ?? sinon) return alors ?? sinon;
      }
    }
    return undefined;
  }

  /** Les actions d'un côté d'une ligne dessinée ; celles d'un « si » suivent l'état de la ligne. */
  private actionsGlissees(noeuds: NoeudVue[]): string {
    const listes: string[] = [];
    let suite: string[] = [];
    const finir = () => { if (suite.length) listes.push(`[${suite.join(', ')}]`); suite = []; };
    for (const n of noeuds) {
      if (n.type === 'condition') {
        finir();
        const { test, sinon } = this.conditionLue(n);
        const autre = n.sinon.length ? this.actionsGlissees(n.sinon) : '[]';
        listes.push(`actionsSelonHumalis(${test}, ${this.actionsGlissees(n.alors)}, sinon: ${sinon && n.sinon.length ? `actionsSelonHumalis(${sinon}, ${autre}, sinon: [])` : autre})`);
      } else if (n.type === 'element' && n.genre === 'bouton') {
        suite.push(`ActionGlisseeHumalis(titre: ${this.valeurs.enTexte(n.contenu)}, icone: ${n.reglages?.icone ? chaineSwift(nomIcone(n.reglages.icone)) : 'nil'}) { ${(this.clics.get(n.id) ?? []).map((f) => this.appel(f)).join('; ')} }`);
      }
    }
    finir();
    return listes.length ? listes.join(' + ') : '[]';
  }

  /** Le corps d'une ligne de boucle, avec ses actions en glissant. */
  private ecrireLigneDeBoucle(e: Ecrivain, noeud: Extract<NoeudVue, { type: 'repetition' }>): void {
    const du = (sens?: 'droite') => actionsDeLaLigne(noeud.corps, this.exact !== undefined, sens, this.exact ? this.osExact : undefined);
    const actions = [...du(), ...du('droite')];
    if (actions.length === 0) return this.ecrireCorps(e, noeud.corps);
    if (this.exact) {
      e.bloc('Group {', () => this.ecrireCorps(e, noeud.corps));
      const couleurs = (this.app.couleursActions ?? []).map((nom) => `, ${nom}: (Couleurs.${nom}, Couleurs.encre${majuscule(nom)})`).join('');
      e.indenter(() => e.ligne(`.modifier(ActionsEnGlissantHumalis(${this.styleDeLaLigne(noeud.corps) ?? 'StyleHumalis.racine'}, ${this.actionsGlissees(du())}${du('droite').length ? `, droite: ${this.actionsGlissees(du('droite'))}` : ''}${couleurs}))`));
      return;
    }
    if (!this.noeudsDirects().includes(noeud)) this.app.avertir(noeud.ligne, "« action en glissant » : la boucle n'est pas directement dans la page, l'action est proposée au toucher prolongé.");
    e.bloc('Group {', () => this.ecrireCorps(e, noeud.corps));
    e.indenter(() => {
      e.bloc('.contextMenu {', () => this.boutonsSysteme(e, actions));
      e.ligne('#if os(iOS)');
      if (du().length) e.bloc('.swipeActions(edge: .trailing) {', () => this.boutonsSysteme(e, du()));
      if (du('droite').length) e.bloc('.swipeActions(edge: .leading) {', () => this.boutonsSysteme(e, du('droite')));
      e.ligne('#endif');
    });
  }

  /** Les enfants d'un bloc ; rien à montrer : une vue vide (un `if` vide ne se compile pas toujours). */
  private ecrireCorps(e: Ecrivain, noeuds: NoeudVue[]): void {
    const avant = new Map(this.portee.variables);
    if (noeuds.length === 0) e.ligne('EmptyView()');
    else this.ecrireVue(e, noeuds);
    this.restaurer(avant);
  }

  /** Enveloppe un nœud dans « montré ou caché », si un événement le demande. */
  private visible(e: Ecrivain, id: string, ecrire: () => void): void {
    if (this.montres.has(id) || this.caches.has(id)) e.bloc(`if visibilite[${chaineSwift(id)}] == true {`, ecrire);
    else ecrire();
  }

  private animations = 0;
  private ecrireNoeud(e: Ecrivain, noeud: NoeudVue): void {
    this.ligne = noeud.ligne;
    const etat = this.exact?.etats.get(noeud);
    if (etat !== undefined) {
      // Un style change au survol ou avec le focus : la vue qui entoure l'élément suit son état.
      this.exact!.etats.delete(noeud);
      const focus = this.app.cssExact!.focusDistinct;
      const options = focus && noeud.type === 'bloc' ? '(groupe: true)' : focus && noeud.type === 'element' && noeud.genre === 'champ' ? '(saisie: true)' : '';
      e.bloc(`EtatVueHumalis${options} { etat${etat} in`, () => this.ecrireNoeud(e, noeud));
      this.exact!.etats.set(noeud, etat);
      return;
    }
    const entree = this.exact?.de(noeud);
    // « @container » : le bloc se mesure, et ce qu'il contient suit sa largeur.
    const largeur = this.exact?.largeurs.get(noeud);
    if (largeur !== undefined && entree && !entree.masque) {
      this.exact!.largeurs.delete(noeud);
      e.bloc(`LargeurVueHumalis(${this.codeExact(entree)}) { largeur${largeur} in`, () => this.ecrireNoeud(e, noeud));
      this.exact!.largeurs.set(noeud, largeur);
      return;
    }
    if (entree && !entree.masque && !this.enAnimation.has(entree)) {
      const code = this.codeExact(entree);
      const suit = this.app.cssExact!.estAnime(code) ? 'EtapesHumalis' : this.app.cssExact!.aUneTailleAuDoigt(code) ? 'TailleAuDefilementHumalis' : entree.selon && this.app.cssExact!.avecPassage(code) ? 'PassageHumalis' : undefined;
      if (suit) {
        const nom = `anime${++this.animations}`;
        this.enAnimation.set(entree, { nom, code });
        e.bloc(`${suit}(${code}) { ${nom} in`, () => this.ecrireNoeud(e, noeud));
        this.enAnimation.delete(entree);
        return;
      }
    }
    if (this.exact && this.ecrireExact(e, noeud)) return;
    if (this.exact) {
      // Une barre de progression est dessinée par son propre chemin ; avec « et pourcentage », celle du système garde son chiffre.
      const barre = noeud.type === 'widget' && noeud.genre === 'progression' && !noeud.reglages.pourcentage && this.exact.de(noeud) !== undefined;
      if (!barre) this.direAlluresOrdinaire(noeud);
      // Son allure est celle du système, sa place reste celle de son CSS : marges, largeur, case de la rangée ou de la grille.
      const entree = (noeud.type === 'element' && noeud.genre !== 'champ') || noeud.type === 'widget' ? this.exact.de(noeud) : undefined;
      if (entree?.masque) return;
      if (entree && !barre) {
        const exact = this.exact;
        e.ligne('Group {');
        e.indenter(() => { this.exact = undefined; try { this.ecrireNoeud(e, noeud); } finally { this.exact = exact; } });
        e.ligne('}');
        e.ligne(`  .itemHumalis(${this.codeExact(entree)})`);
        return;
      }
    }
    switch (noeud.type) {
      case 'element':
        return this.visible(e, noeud.id, () => this.ecrireElement(e, noeud));
      case 'widget':
        return this.visible(e, noeud.id, () => this.ecrireWidget(e, noeud));
      case 'formulaire':
        return this.visible(e, noeud.id, () => {
          if (noeud.reglages) {
            const avant = this.dansReglages;
            this.dansReglages = true;
            this.ecrireCorps(e, noeud.corps);
            this.dansReglages = avant;
            return;
          }
          e.bloc('VStack(alignment: .leading, spacing: 12) {', () => this.ecrireCorps(e, noeud.corps));
          e.indenter(() => e.ligne(`.identifiantHumalis(${chaineSwift(noeud.id)})`));
        });
      case 'bloc':
        return this.ecrireBloc(e, noeud);
      case 'condition':
        return this.ecrireCondition(e, noeud);
      case 'repetition':
        return this.ecrireRepetition(e, noeud);
      case 'locale': {
        const v = this.valeurs.expr(noeud.valeur, noeud.typeValeur.genre === 'inconnu' ? undefined : noeud.typeValeur);
        const type = plusPrecis(noeud.typeValeur, v.type);
        const code = v.opt ? this.valeurs.versOpt(v, type) : this.valeurs.vers(v, type);
        e.ligne(`let ${nomSwift(noeud.nom)}: ${this.app.types.swift(type, v.opt)} = ${code}`);
        this.portee.variables.set(noeud.nom, { code: nomSwift(noeud.nom), type, opt: v.opt, ...(v.origine ? { origine: v.origine } : {}) });
        return;
      }
      case 'composant':
        return this.ecrireComposant(e, noeud);
      case 'sousPage':
        e.bloc('if let sousPage {', () => e.ligne('sousPage'));
        return;
      case 'fenetre':
        return this.ecrireFenetre(e, noeud);
      case 'graphique':
        return this.ecrireGraphique(e, noeud);
      // « tableau bilan par 50 » : le tableau d'un calcul de la page, avec son état ; sinon, écrit dans le corps.
      case 'tableauDonnees':
        return this.ecrireTableauDeDonnees(e, noeud);
      case 'scene':
        return this.ecrireScene(e, noeud);
      case 'vueDessus':
        // La case de la vue de dessus : la scène y dessine sa seconde passe.
        e.ligne(`CaseVueDessusHumalis(scene: ${chaineSwift(noeud.scene)}, rang: ${noeud.rang}, largeur: ${noeud.largeur}, hauteur: ${noeud.hauteur}, largeurScene: ${noeud.largeurScene})`);
        return;
      case 'forme':
        return;
      case 'carte':
        return this.ecrireCarte(e, noeud);
      case 'marqueur':
        return;
      case 'codeDocumentation':
        e.ligne(`CodeHumalis(code: ${chaineSwift(noeud.code)})`);
        return;
      case 'tableauDocumentation': {
        const ligne = (l: Valeur[]) => `[${l.map((c) => this.valeurs.enTexte(c)).join(', ')}]`;
        e.ligne(`TableauHumalis(legende: ${this.valeurs.enTexte(noeud.legende)}, colonnes: ${ligne(noeud.colonnes)}, rangees: [${noeud.rangees.map(ligne).join(', ')}])`);
        return;
      }
    }
  }

  /** « tableau bilan par 50 » ; « styles » : dessiné par le CSS du projet. */
  private ecrireTableauDeDonnees(e: Ecrivain, noeud: Extract<NoeudVue, { type: 'tableauDonnees' }>, styles?: string): void {
    this.portee.besoins.add('tableaux');
    const v = noeud.tableau;
    const fond = v.type === 'variable' && this.calculsDeTableaux().get(v.nom) === 'fond';
    const tableau = fond ? nomSwift((v as { nom: string }).nom) : this.valeurs.expr(v).code;
    e.ligne(`${styles === undefined ? 'TableauDonneesHumalis' : 'TableauDonneesDessineHumalis'}(tableau: ${tableau}${fond ? `, etat: ${this.nomEtatRequete((v as { nom: string }).nom)}` : ''}, parPage: ${noeud.parPage}${styles === undefined ? '' : `, styles: [${styles}]`})`);
  }

  // ─── « dessinee pour » : chaque élément dans sa boîte CSS ───

  /** Un nom que Humalis ajoute au code (« cleEdition ») : autre si le programme a déjà une fonction ou une variable de ce nom. */
  private nomLibre(nom: string): string {
    const pris = [...this.valeurs.portee.fonctions.keys(), ...this.valeurs.portee.variables.keys()].some((n) => nomSwift(n) === nom);
    return pris ? `${nom}Humalis` : nom;
  }

  /** Le style d'un élément. `horsDe` : le numéro d'un état (survol, focus) qui n'existe pas là où ce style s'écrit ; il y est au repos. */
  private codeExact(entree: EntreeStyle, horsDe?: number): string {
    const anime = this.enAnimation.get(entree);
    if (anime) return anime.nom;
    const rang = (code: string) => code.replaceAll('§', this.rangsExacts.at(-1) ?? '0, 1');
    if (!entree.selon) return rang(entree.code);
    // « avec style "choisi" si … » : le style du cas où sont les conditions vraies.
    const { si, cas } = entree.selon;
    const choix = (i: number, k: number): string => {
      if (i === si.length) return rang(cas[k]!);
      if (si.some((s, j) => (k >> j) & 1 && seExcluent(s, si[i]!))) return choix(i + 1, k);
      const alors = choix(i + 1, k | (1 << i));
      const sinon = choix(i + 1, k);
      const etat = conditionDEtat(si[i]!);
      if (etat === TOUJOURS) return alors;
      if (horsDe !== undefined && etat?.startsWith(`etat${horsDe}.`)) return sinon;
      return alors === sinon ? sinon : `(${etat ?? this.conditionDeStyle(si[i]!)} ? ${alors} : ${sinon})`;
    };
    const ecrit = choix(0, 0);
    // Un long choix en une seule expression dépasse ce que Swift accepte d'analyser : ses conditions se calculent d'abord, puis chaque cas se lit seul.
    if (ecrit.length < 450 || (ecrit.match(/ \? /g)?.length ?? 0) < 5) return ecrit;
    const employees = new Set<number>();
    const parCas = (i: number, k: number): string => {
      if (i === si.length) return `return ${rang(cas[k]!)}`;
      if (si.some((s, j) => (k >> j) & 1 && seExcluent(s, si[i]!))) return parCas(i + 1, k);
      const alors = parCas(i + 1, k | (1 << i)), sinon = parCas(i + 1, k), etat = conditionDEtat(si[i]!);
      if (etat === TOUJOURS) return alors;
      if ((horsDe !== undefined && etat?.startsWith(`etat${horsDe}.`)) || alors === sinon) return sinon;
      employees.add(i);
      return `if c${i} { ${alors} }; ${sinon}`;
    };
    const corps = parCas(0, 0);
    return `({ () -> StyleHumalis in ${[...employees].sort((x, y) => x - y).map((i) => `let c${i}: Bool = ${conditionDEtat(si[i]!) ?? this.conditionDeStyle(si[i]!)}; `).join('')}${corps} }())`;
  }

  /** Une condition de style : reçue de l'appel (« duParent1 »), ou calculée ici. */
  private conditionDeStyle(si: Test): string {
    const champ = this.app.cssExact?.invalides.get(si);
    if (champ) return '(' + testsDuChamp(this.portee.champs.get(champ.id)!.variable, champ.saisie).join(' || ') + ')';
    const duParent = conditionDuParent(si);
    return (duParent && (this.dessinAppel?.recues.nom(duParent) ?? conditionDEtat(duParent.si))) ?? this.valeurs.condition(duParent?.si ?? si);
  }

  /** ::before ou ::after, choisi comme le style de l'élément quand une condition de style le change. */
  private pseudoDe(entree: EntreeStyle, cle: 'avant' | 'apres'): string | undefined {
    const cas = entree.selon?.[cle];
    return cas ? this.codeExact({ ...entree, selon: { si: entree.selon!.si, cas } }) : entree[cle];
  }

  private pseudoExact(code: string, bouton = false): string {
    const ecrit = this.app.cssExact!.numerote(code) ? `numeroHumalis(${code}, §)` : code;
    const lu = ecrit.replaceAll('§', this.rangsExacts.at(-1) ?? '0, 1');
    const boite = (s: string) => `BoiteHumalis(${s}) { ${this.app.cssExact!.aUnTexte(lu) ? `OrnementEcritHumalis(s: ${s})` : 'EmptyView()'} }${bouton ? `.modifier(OrnementToucheHumalis(s: ${s}))` : ''}.itemHumalis(${s})${this.colle(s, lu).join('')}`;
    return this.app.cssExact!.estAnime(lu) ? `EtapesHumalis(${lu}) { s in ${boite('s')} }` : boite(lu);
  }

  /** « defilement interne depuis le bas » : les réglages de la zone ; un fil nommé dit si la personne est remontée. */
  private filSuivi(noeud: { id?: string }): string {
    return `depuisLeBas: true${noeud.id !== undefined && this.app.filsSuivis ? `, suiviPar: FilsHumalis.communs.fil(${chaineSwift(noeud.id)})` : ''}`;
  }

  /** Les éléments écrits dans leur animation : leur style est celui de l'étape en cours. */
  private readonly enAnimation = new Map<EntreeStyle, { nom: string; code: string }>();
  /** Le style d'un élément animé, tel que StylesDessines le nomme. */
  private styleEcrit(style: string): string { return [...this.enAnimation.values()].find((a) => a.nom === style)?.code ?? style; }

  /** « position: fixed » ou « sticky » : l'élément garde sa place dans l'écran pendant que la page défile ; « transition » : il change avec elle. */
  private colle(style: string, ecrit = this.styleEcrit(style)): string[] {
    return [...(this.app.cssExact!.estAncre(ecrit) ? [`.modifier(AncreDuCssHumalis(${style}))`] : []), ...(this.app.cssExact!.estAccroche(ecrit) ? [`.modifier(ParOuAccrocherHumalis(${style}))`] : []), ...(this.app.cssExact!.suitLeDoigt(ecrit) ? [`.modifier(AuDefilementHumalis(${style}))`] : []), ...(this.app.cssExact!.estColle(ecrit) ? [`.modifier(ColleHumalis(${style}))`] : []), ...(this.app.cssExact!.aUneTransition(ecrit) ? [`.modifier(TransitionAuDefilementHumalis(${style}))`] : [])];
  }

  /** La boîte d'un élément, ses éléments ::before et ::after autour de ce qu'elle contient. */
  private boiteExacte(e: Ecrivain, noeud: NoeudVue, interieur: () => void, extra: string[] = [], code?: string, reglages = ''): void {
    const entree = this.exact!.de(noeud);
    if (entree?.masque) return;
    let style = code ?? (entree ? this.codeExact(entree) : 'StyleHumalis.racine');
    // « largeur reglable dans l » : le bord se glisse là où l'écran met le bloc à côté d'un autre.
    if (noeud.type === 'bloc' && noeud.largeurReglable !== undefined && entree?.bord) {
      const l = this.valeurs.expr({ type: 'variable', nom: noeud.largeurReglable });
      const nu = style, depart = noeud.largeurDeDepart === undefined ? 'nil' : String(noeud.largeurDeDepart);
      const cote = entree.bords ? `coteHumalis([${entree.bords.join(', ')}])` : undefined;
      style = `${nu}.deLargeurHumalis(${l.code}${cote ? `, cote: ${cote}` : ''})`;
      const ecrire = l.opt ? `${l.code} = $0` : `if let n = $0 { ${l.code} = n }`;
      const trait = this.exact!.partiesDe(noeud)?.get('poignee')?.replaceAll('§', this.rangsExacts.at(-1) ?? '0, 1');
      const poignee = `PoigneeLargeurHumalis(s: ${nu}, largeur: Binding(get: { ${l.code} }, set: { ${ecrire} }), depart: ${depart}, droite: ${cote ? `${cote} > 0` : entree.bord === 'droite'}, nom: ${this.nomDuBord(noeud)}${this.aideDuBord(noeud)}${trait ? `, trait: ${trait}` : ''})`;
      extra = [...extra, `§.overlay { ${cote ? `if ${cote} != 0 { ${poignee} }` : poignee} }`];
    }
    const autour = [...extra.filter((x) => x.startsWith('§')).map((x) => x.slice(1)), `.itemHumalis(${style})`, ...this.colle(style), ...this.stylesNatifsDe(noeud.type === 'bloc' || noeud.type === 'element' ? noeud.classes : []).natives, ...extra.filter((x) => !x.startsWith('§'))];
    // « display: contents » : sans boîte, son identifiant et ses gestes n'ont rien où se poser ; ils ne valent que dans les autres cas.
    const efface = this.app.cssExact!.sEfface(this.styleEcrit(style));
    e.bloc(`${efface ? 'BoiteEffaceeHumalis' : 'BoiteHumalis'}(${style}${reglages}) {`, () => {
      if (entree && this.pseudoDe(entree, 'avant')) e.ligne(this.pseudoExact(this.pseudoDe(entree, 'avant')!));
      interieur();
      if (entree && this.pseudoDe(entree, 'apres')) e.ligne(this.pseudoExact(this.pseudoDe(entree, 'apres')!));
    }, efface ? '} autour: { boite in' : '}');
    if (efface) { e.indenter(() => { e.ligne('boite'); e.indenter(() => autour.forEach((l) => e.ligne(l))); }); e.ligne('}'); return; }
    e.indenter(() => autour.forEach((l) => e.ligne(l)));
  }

  private texteExact(e: Ecrivain, noeud: Extract<NoeudVue, { type: 'element' }>, code: string): void {
    const icone = noeud.reglages?.icone;
    if (icone) {
      const entreeIcone = this.exact!.icone(noeud);
      const style = entreeIcone ? this.codeExact(entreeIcone) : 'StyleHumalis.racine';
      e.ligne(`BoiteHumalis(${style}) { ${this.dessinIcone(noeud.reglages!, SYMBOLE_CENTRE)}.foregroundStyle(couleurHumalis(${style})).accessibilityHidden(true).itemHumalis(StyleHumalis.plein) }.itemHumalis(${style})`);
    }
    // « bouton icone "…" avec nom "…" » : l'icône seule, comme sur le site ; le nom est donné à VoiceOver par le bouton.
    if (icone && noeud.reglages?.seule) return;
    if (noeud.miseEnForme) {
      const parties = this.exact!.partiesDe(noeud);
      const styles = parties && PARTIES_DU_CODE.map((cle) => `, ${cle}: ${parties.get(`mef-${cle}`)!.replaceAll('§', this.rangsExacts.at(-1) ?? '0, 1')}`).join('');
      e.ligne(`${styles ? 'TexteMisEnFormeDessineHumalis' : 'TexteMisEnFormeHumalis'}(texte: ${this.texteMisEnForme(noeud)}${styles ?? ''}).foregroundStyle(couleurHumalis(${code}))`);
      return;
    }
    const marques = !this.textesChanges.has(noeud.id) && aDesMarques(noeud) ? this.exact!.partiesDe(noeud) : undefined;
    if (marques) {
      const style = (cle: string) => (marques.has(cle) ? marques.get(cle)!.replaceAll('§', this.rangsExacts.at(-1) ?? '0, 1') : 'nil');
      e.ligne(`TexteMarqueHumalis(${this.valeurs.enTexte(avecMarques(noeud).contenu)}, ${code}, accent: ${style('accent')}, code: ${style('code')})`);
      return;
    }
    const texte = this.contenuTexte(noeud.contenu, noeud.id), mots = /^Text\(verbatim: ([\s\S]*)\)$/.exec(texte)?.[1];
    // Un texte calculé n'est écrit qu'une fois : la vue le lit pour l'écrire et pour mesurer ses mots.
    if (mots !== undefined && !/^"[^"\\]*"$/.test(mots)) { e.ligne(`TexteCalculeHumalis(${mots}, ${code})`); return; }
    e.ligne(texte);
    e.indenter(() => e.ligne(`.modifier(StyleTexteHumalis(${code}${mots === undefined ? '' : `, mots: ${mots}`}))`));
  }

  /**
   * Dans une page dessinée, ce qui n'est pas dessiné par le CSS garde l'allure de l'application : le compilateur le dit, une fois
   * par sorte d'élément. Les conditions, boucles et variables ne se voient pas ; un champ est dessiné par son propre chemin.
   */
  private direAlluresOrdinaire(noeud: NoeudVue): void {
    if (['condition', 'repetition', 'locale', 'composant', 'marqueur', 'sousPage'].includes(noeud.type)) return;
    if (noeud.type === 'element' && noeud.genre === 'champ' || noeud.type === 'widget' && noeud.genre === 'ondeMicro') return;
    if (noeud.type === 'bloc' && (noeud.plateforme !== undefined || noeud.natif?.genre === 'options' || noeud.natif?.genre === 'glisser')) return;
    const sorte = 'genre' in noeud && typeof noeud.genre === 'string' ? `${noeud.type} ${noeud.genre}` : noeud.type;
    const nom = noeud.type === 'bloc' ? `le bloc « ${noeud.genre} »` : noeud.type === 'element' || noeud.type === 'widget' ? `« ${noeud.genre} »` : `« ${noeud.type} »`;
    this.app.avertir(noeud.ligne, `page dessinée : ${nom} n'est pas encore dessiné par le CSS sur iPhone, iPad et Mac ; il garde l'allure de l'application (${sorte}).`);
  }

  /** Vrai si le nœud est écrit ici ; sinon, il suit le chemin ordinaire. */
  private ecrireExact(e: Ecrivain, noeud: NoeudVue): boolean {
    if (noeud.type === 'fenetre' && this.exact!.de(noeud) && this.exact!.partiesDe(noeud)) {
      // Comme le <dialog> du site : la boîte, son titre, sa description, son bouton qui ferme, et le voile derrière.
      const parties = [...this.exact!.partiesDe(noeud)!].map(([cle, code]) => `${chaineSwift(cle)}: ${code.replaceAll('§', this.rangsExacts.at(-1) ?? '0, 1')}`);
      const lien = `Binding(get: { visibilite[${chaineSwift(noeud.id)}] == true }, set: { visibilite[${chaineSwift(noeud.id)}] = $0 })`;
      e.ligne(`FenetreDessineeHumalis(ouverte: ${lien}, titre: ${chaineSwift(noeud.titre)}${noeud.description !== undefined ? `, description: ${chaineSwift(noeud.description)}` : ''}${noeud.obligatoire ? ', obligatoire: true' : ''}, boite: ${this.codeExact(this.exact!.de(noeud)!)}, styles: [${parties.join(', ')}]) {`);
      e.indenter(() => this.ecrireCorps(e, noeud.corps));
      e.ligne('}');
      // Comme un <dialog> fermé (« display:none ») : son ancre ne prend aucune place dans la ligne de son parent.
      e.ligne('  .layoutValue(key: CleItemHumalis.self, value: StyleHumalis.absent)');
      return true;
    }
    if (noeud.type === 'fenetre') {
      // Une fenêtre reste celle du système : ce qu'elle contient n'est pas à l'échelle de la page.
      const avant = this.exact;
      this.exact = undefined;
      this.ecrireFenetre(e, noeud);
      this.exact = avant;
      e.ligne('  .layoutValue(key: CleItemHumalis.self, value: StyleHumalis.absent)');
      return true;
    }
    if (noeud.type === 'formulaire' && !noeud.reglages && this.exact!.de(noeud)) {
      this.visible(e, noeud.id, () => this.boiteExacte(e, noeud, () => this.ecrireCorps(e, noeud.corps), [`.identifiantHumalis(${chaineSwift(noeud.id)})`]));
      return true;
    }
    if (noeud.type === 'bloc') {
      if (noeud.plateforme === 'ios' || noeud.plateforme === 'macos') {
        if (noeud.plateforme === this.osExact) this.ecrireCorps(e, noeud.corps);
        return true;
      }
      // Une page dessinée vit sur l'iPhone, l'iPad et le Mac : la montre et la télévision ont leurs propres pages.
      if (noeud.plateforme === 'montre' || noeud.plateforme === 'tele') return true;
      if (noeud.natif?.genre === 'recherche' && noeud.natif.variable) {
        const lue = this.portee.variables.get(noeud.natif.variable);
        if (!lue) return false;
        const entree = this.exact!.de(noeud);
        const code = entree ? this.codeExact(entree) : 'StyleHumalis.racine';
        this.boiteExacte(e, noeud, () => {
          e.ligne(`TextField("", text: $${lue.code}, prompt: Text(verbatim: ${chaineSwift(noeud.natif!.indice ?? '')}))`);
          e.indenter(() => { e.ligne('.textFieldStyle(.plain)'); e.ligne(`.modifier(StyleTexteHumalis(${code}))`); });
        });
        return true;
      }
      if (noeud.natif) return false;
      // « sur telephone : » : le bloc ne se voit pas, ses éléments sont ceux de la boîte qui l'entoure (« display: contents » sur le web).
      if (noeud.genre === 'appareil') {
        e.bloc(`SurAppareilHumalis([${appareilsDuBloc(noeud).map((a) => `.${a}`).join(', ')}]) {`, () => this.ecrireCorps(e, noeud.corps));
        return true;
      }
      // Le carrousel garde son défilement natif, posé dans la boîte que son CSS dessine (marges, hauteur).
      if (noeud.genre === 'carrousel' && this.exact!.de(noeud)) {
        this.boiteExacte(e, noeud, () => {
          e.bloc('CarrouselHumalis {', () => this.ecrireCorps(e, noeud.corps));
          e.indenter(() => e.ligne('.itemHumalis(StyleHumalis.plein)'));
        });
        return true;
      }
      if (!['section', 'bloc', 'contenu', 'entete', 'pied', 'colonne', 'ligne', 'grille', 'menu'].includes(noeud.genre)) return false;
      const region = noeud.classes.includes('humalis-barre-laterale') ? 'entete' : ['menu', 'entete', 'pied'].includes(noeud.genre) ? noeud.genre : undefined;
      this.boiteExacte(e, noeud, () => this.ecrireCorps(e, sansBoutonDuBloc(noeud).corps), [...this.clicDuBloc(noeud), ...(region ? [`.modifier(RegionHumalis(genre: .${region}))`] : noeud.classes.includes('humalis-onglets-barre') ? ['.modifier(OngletsLusHumalis())'] : []), ...(noeud.ancre !== undefined ? [`.id(${chaineSwift(noeud.ancre)})`] : []), ...this.gestesDe(noeud.id)], undefined, defilementDe(noeud.options)?.depuisLeBas ? `, ${this.filSuivi(noeud)}` : menuGarde(noeud) ? `, menu: ${chaineSwift(menuGarde(noeud)!)}` : '');
      return true;
    }
    if (noeud.type === 'widget' && noeud.genre === 'icone') {
      const entree = this.exact!.de(noeud);
      if (!entree) return false;
      const code = this.codeExact(entree);
      this.boiteExacte(e, noeud, () => {
        const lu = noeud.reglages.icone ?? (this.valeurs.enTexte(noeud.contenu).replace(/^"|"$/g, '') || 'info');
        e.ligne(`${this.app.iconesDessinees?.has(lu) ? `IconeDessineeHumalis(nom: ${chaineSwift(lu)})` : `Image(systemName: ${chaineSwift(nomIcone(lu))})${SYMBOLE_CENTRE}`}.foregroundStyle(couleurHumalis(${code})).itemHumalis(StyleHumalis.plein)`);
      }, noeud.reglages.description !== undefined || noeud.reglages.descriptionValeur ? ['.accessibilityElement(children: .ignore)', ...this.descriptionLue(noeud.reglages), '.accessibilityAddTraits(.isImage)', ...this.descriptionLue(noeud.reglages).map((l) => l.replace('.accessibilityLabel(', '.bulleHumalis('))] : ['.accessibilityHidden(true)']);
      return true;
    }
    if (noeud.type === 'widget' && noeud.genre === 'fichier') {
      // Le bouton tel que le CSS du site le dessine (<label class="humalis-fichier-bouton">), dans la boîte du choix.
      const entree = this.exact!.de(noeud);
      const lu = this.exact!.boutonFichier(noeud);
      if (!entree || !lu) return false;
      const etat = lu.survol ? `survole${++this.animations}` : undefined, bouton = lu.survol ? `(${etat}.survol ? ${lu.survol} : ${lu.code})` : lu.code;
      if (entree.masque) return true;
      const libelle = this.valeurs.enTexte(noeud.contenu);
      const icone = typeof noeud.reglages.icone === 'string' ? noeud.reglages.icone : undefined;
      const contenu = icone
        ? `${this.app.iconesDessinees?.has(icone) ? `IconeDessineeHumalis(nom: ${chaineSwift(icone)})` : `Image(systemName: ${chaineSwift(nomIcone(icone))}).resizable().scaledToFit()`}.foregroundStyle(couleurHumalis(${bouton})).frame(width: 20, height: 20).accessibilityLabel(Text(verbatim: ${libelle}))`
        : `Text(verbatim: ${libelle}).modifier(StyleTexteHumalis(${bouton}))`;
      const etiquette = `, etiquette: AnyView(${etat ? `EtatVueHumalis { ${etat} in ` : ''}BoiteHumalis(${bouton}) { ${[lu.avant && this.pseudoExact(lu.avant, true), contenu, lu.apres && this.pseudoExact(lu.apres, true)].filter(Boolean).join('; ')} }.modifier(CibleTactileHumalis())${etat ? ' }' : ''})${icone ? ', iconeSeule: true' : ''}`;
      this.visible(e, noeud.id, () => this.boiteExacte(e, noeud, () => this.ecrireFichier(e, noeud, '', etiquette), [`.identifiantHumalis(${chaineSwift(noeud.id)})`]));
      return true;
    }
    if (noeud.type === 'widget' && ['badge', 'chargement', 'compteur'].includes(noeud.genre)) {
      const entree = this.exact!.de(noeud), parties = this.exact!.partiesDe(noeud), id = `.accessibilityIdentifier(${chaineSwift(noeud.id)})`;
      if (!entree || (noeud.genre === 'compteur' && (!parties || noeud.contenu.type !== 'variable'))) return false;
      if (entree.masque) return true;
      const code = this.codeExact(entree);
      this.visible(e, noeud.id, () => {
        if (noeud.genre === 'badge') return this.boiteExacte(e, noeud, () => { const mots = this.valeurs.enTexte(noeud.contenu); e.ligne(`TexteCalculeHumalis(${mots}, ${code})`); }, [id]);
        if (noeud.genre === 'chargement') {
          const ecrit = noeud.contenu.type !== 'texte' || noeud.contenu.parties.length > 0;
          e.ligne(`ChargementDessineHumalis(s: ${code}${ecrit ? `, nom: ${this.valeurs.enTexte(noeud.contenu)}` : ''})`);
        } else {
          const partie = (cle: string) => parties!.get(cle)!.replaceAll('§', this.rangsExacts.at(-1) ?? '0, 1'), r = noeud.reglages;
          const nom = r.descriptionValeur ? this.valeurs.enTexte(r.descriptionValeur) : r.description !== undefined ? chaineSwift(r.description) : 'nil';
          e.ligne(`CompteurDessineHumalis(s: ${code}, moins: ${partie('moins')}, nombre: ${partie('valeur')}, plus: ${partie('plus')}, valeur: ${this.lienDuWidget(noeud, NOMBRE)}, minimum: ${noeud.minimum ?? 0}, maximum: ${noeud.maximum ?? 'Double.greatestFiniteMagnitude'}, description: ${nom})`);
        }
        e.indenter(() => [`.itemHumalis(${code})`, ...this.colle(code), id].forEach((l) => e.ligne(l)));
      });
      return true;
    }
    if (noeud.type === 'widget' && noeud.genre === 'avatar') {
      // L'avatar prend la boîte que son CSS dessine (taille, fond, arrondi, police), comme sur le site.
      const entree = this.exact!.de(noeud);
      if (!entree) return false;
      if (entree.masque) return true;
      const code = this.codeExact(entree);
      const nom = this.valeurs.enTexte(noeud.contenu);
      const photo = noeud.reglages.photo ? this.valeurs.enTexte(noeud.reglages.photo) : undefined;
      const plein = '.frame(minWidth: 0, maxWidth: .infinity, minHeight: 0, maxHeight: .infinity)';
      const initiales = () => {
        e.ligne(`Text(verbatim: initialesDe(${nom}))`);
        e.indenter(() => [`.modifier(StyleTexteHumalis(${code}))`, `${plein}.itemHumalis(StyleHumalis.plein)`].forEach((l) => e.ligne(l)));
      };
      const clics = noeud.nom !== undefined ? this.clics.get(noeud.id) ?? [] : [];
      this.visible(e, noeud.id, () => this.boiteExacte(e, noeud, () => {
        if (!photo) return initiales();
        e.ligne(`if !${photo}.isEmpty {`);
        e.indenter(() => e.ligne(`ImageHumalis(source: .adresse(${photo}), description: ${nom}, ajustement: .remplir)${plein}.clipped().itemHumalis(StyleHumalis.plein)`));
        e.ligne('} else {');
        e.indenter(initiales);
        e.ligne('}');
      }, ['.accessibilityElement(children: .ignore)', `.accessibilityLabel(Text(verbatim: ${noeud.nomLu ? this.valeurs.enTexte(noeud.nomLu) : nom}))`, ...this.toucher(clics), `.accessibilityIdentifier(${chaineSwift(noeud.id)})`]));
      return true;
    }
    if (noeud.type === 'composant') return this.composantExact(e, noeud);
    if (noeud.type === 'tableauDonnees') {
      const parties = this.exact!.partiesDe(noeud);
      if (!this.exact!.de(noeud) || !parties) return false;
      const styles = [...parties].map(([cle, code]) => `${chaineSwift(cle)}: ${code.replaceAll('§', this.rangsExacts.at(-1) ?? '0, 1')}`).join(', ');
      this.boiteExacte(e, noeud, () => this.ecrireTableauDeDonnees(e, noeud, styles), [`.accessibilityIdentifier(${chaineSwift(noeud.id)})`]);
      return true;
    }
    if (noeud.type === 'graphique') {
      const parties = this.exact!.partiesDe(noeud);
      if (!this.exact!.de(noeud) || !parties) return false;
      // Le même dessin que le site : sa géométrie, et le style de chaque partie (Humalis/GraphiquesDessines.swift).
      const styles = [...parties].map(([cle, code]) => `${chaineSwift(cle)}: ${code.replaceAll('§', this.rangsExacts.at(-1) ?? '0, 1')}`).join(', ');
      const nomEtiquettes = noeud.nomEtiquettes !== 'Libellé' ? `, nomEtiquettes: ${noeud.nomEtiquettesLangues ? `t([${noeud.nomEtiquettesLangues.map((v) => `${chaineSwift(v.code)}: ${chaineSwift(v.texte)}`).join(', ')}])` : chaineSwift(noeud.nomEtiquettes)}` : '';
      this.boiteExacte(e, noeud, () => e.ligne(`${this.appelGraphique(noeud, 'GraphiqueDessineHumalis')}${noeud.adoucie ? ', adoucie: true' : ''}, styles: [${styles}]${nomEtiquettes}).itemHumalis(StyleHumalis.ligne)`), [`.accessibilityIdentifier(${chaineSwift(noeud.id)})`]);
      return true;
    }
    if (noeud.type !== 'element') return false;
    const entree = this.exact!.de(noeud);
    if (!entree) return false;
    if (entree.masque) return true;
    const code = this.codeExact(entree);
    const id = `.accessibilityIdentifier(${chaineSwift(noeud.id)})`;
    const clics = this.clics.get(noeud.id) ?? [];
    switch (noeud.genre) {
      case 'titre': case 'soustitre': case 'texte': {
        const niveau = noeud.genre === 'texte' ? 0 : this.niveauTitreExact(noeud);
        this.visible(e, noeud.id, () => this.boiteExacte(e, noeud, () => this.texteExact(e, noeud, code), [...(entree.texteCache ? ['.accessibilityElement(children: .ignore)', `.accessibilityLabel(${this.contenuTexte(noeud.contenu, noeud.id)})`] : []), ...this.toucher(clics), ...(niveau === 0 ? [] : ['.accessibilityAddTraits(.isHeader)', `.accessibilityHeading(.h${niveau})`]), id]));
        return true;
      }
      case 'image':
        this.visible(e, noeud.id, () => this.ecrireImage(e, noeud, id, [], clics, []));
        return true;
      case 'bouton': case 'lien': {
        let faire = clics.map((f) => this.appel(f));
        let style = code;
        if (noeud.genre === 'bouton') {
          const formulaire = this.formulaireDe.get(noeud.id);
          const soumission = formulaire !== undefined && clics.length === 0 ? this.formulaires.get(formulaire)?.fonction : undefined;
          if (soumission) faire = [this.appel(soumission)];
        } else if (noeud.cible !== undefined) {
          const route = this.actions.route(noeud.cible, noeud.arguments);
          faire.push(this.nomForce === 'BarreSite' || versUneEntree(this.app.entrees ?? new Set(), noeud) ? `Routeur.commun.allerAuMenu(${route})` : `Routeur.commun.aller(${route})`);
          if (entree.actif) style = `(estOuverteHumalis(${route}) ? ${entree.actif} : ${code})`;
        } else if (noeud.adresseValeur !== undefined) faire.push(`Routeur.commun.allerVers(${this.valeurs.enTexte(noeud.adresseValeur)})`);
        else if (noeud.externeValeur !== undefined) faire.push(`ouvrirExterne(${this.valeurs.enTexte(noeud.externeValeur)})`);
        else if (noeud.externe !== undefined) faire.push(`ouvrirExterne(${chaineSwift(noeud.externe)})`);
        const mis = noeud.enfonce === undefined || !this.app.cssExact?.allureDuSysteme ? undefined : noeud.enfonce === true ? 'true' : this.valeurs.condition(noeud.enfonce);
        this.visible(e, noeud.id, () => {
          if (mis !== undefined) {
            const lu = noeud.reglages?.description !== undefined ? this.descriptionLue(noeud.reglages).join('') : '';
            const etat = noeud.desactive === undefined ? '' : `.disabled(${noeud.desactive === true ? 'true' : this.valeurs.condition(noeud.desactive)})`;
            e.ligne(`if ${style}.sys == true {`);
            e.indenter(() => e.ligne(`InterrupteurBoutonHumalis(s: ${style}, mis: ${mis}, nom: ${this.valeurs.enTexte(noeud.contenu)}) { ${this.auToucher(faire.join('; '))} }${etat}${lu}${id}`));
            e.ligne('} else {');
          }
          const enMenu = this.debutBouton(e, faire);
          e.indenter(() => {
            e.bloc(`BoiteHumalis(${style}) {`, () => {
              if (this.pseudoDe(entree, 'avant')) e.ligne(this.pseudoExact(this.pseudoDe(entree, 'avant')!, true));
              this.texteExact(e, noeud, style);
              if (this.pseudoDe(entree, 'apres')) e.ligne(this.pseudoExact(this.pseudoDe(entree, 'apres')!, true));
            });
            e.indenter(() => e.ligne('.modifier(CibleTactileHumalis())'));
          });
          e.ligne('}');
          // Un texte que le CSS cache (« font-size: 0 », le logo venant d'un ::before) reste le nom lu par VoiceOver.
          const nomSeul = noeud.reglages?.description !== undefined ? this.descriptionLue(noeud.reglages) : (noeud.reglages?.seule && noeud.reglages.icone) || entree.texteCache ? [`.accessibilityLabel(${this.contenuTexte(noeud.contenu, noeud.id)})`] : [];
          nomSeul.push(...nomSeul.map((l) => l.replace('.accessibilityLabel(', '.bulleHumalis(')));
          const appui = this.app.cssExact!.appuis.get(noeud);
          const reglagesCss = [this.app.cssExact!.contours && entree.selon ? `contourCss: ${style}.anneau != nil` : '', appui ? `appuiCss: etat${appui}.appuiCss` : ''].filter(Boolean);
          const boutonCss = reglagesCss.length ? `.buttonStyle(BoutonDessineHumalis(${reglagesCss.join(', ')}))` : undefined;
          e.indenter(() => [...(enMenu ? ['.menuStyle(.button)', '.menuIndicator(.hidden)'] : []), boutonCss ? boutonCss : this.osExact === 'macos' && !enMenu && (this.pseudoDe(entree, 'avant') ?? this.pseudoDe(entree, 'apres')) ? '.buttonStyle(BoutonQuiDepasseHumalis())' : noeud.desactive || this.osExact === 'macos' ? '.buttonStyle(BoutonDessineHumalis())' : '.buttonStyle(.plain)', `.itemHumalis(${style})`, ...this.colle(style), ...this.stylesNatifsDe(noeud.classes).natives, ...(noeud.genre === 'lien' ? ['.accessibilityAddTraits(.isLink)'] : []), ...this.desactive(noeud), ...(noeud.enfonce ? [((mis) => (noeud.ouvrant === 'deroulant' ? `.accessibilityValue(Text(verbatim: ${mis} ? ${messageSwift('Déplié', this.app)} : ${messageSwift('Replié', this.app)}))` : `.accessibilityAddTraits(${mis} ? .isSelected : [])`))(noeud.enfonce === true ? 'true' : this.valeurs.condition(noeud.enfonce))] : []), ...(noeud.raccourci !== undefined ? [touches(noeud.raccourci)] : []), ...nomSeul, id].forEach((l) => e.ligne(l)));
          if (mis !== undefined) e.ligne('}');
        });
        return true;
      }
      default:
        return false;
    }
  }

  /**
   * Le test d'un « si », et celui de son « sinon » s'il en faut un : une condition sur la session attend la réponse du serveur, sinon
   * la page montrerait un instant la version « visiteur ».
   */
  private conditionLue(noeud: Extract<NoeudVue, { type: 'condition' }>): { test: string; sinon?: string } {
    const test = this.valeurs.condition(noeud.test);
    return /\bSession\.commun\.(connecte|admin|aRole)\b/.test(test) ? { test: `Session.commun.pret && (${test})`, sinon: 'Session.commun.pret' } : { test };
  }

  private ecrireCondition(e: Ecrivain, noeud: Extract<NoeudVue, { type: 'condition' }>): void {
    const { test, sinon } = this.conditionLue(noeud);
    e.ligne(`if ${test} {`);
    e.indenter(() => this.ecrireCorps(e, noeud.alors));
    if (noeud.sinon.length > 0) {
      e.ligne(sinon ? `} else if ${sinon} {` : '} else {');
      e.indenter(() => this.ecrireCorps(e, noeud.sinon));
    }
    e.ligne('}');
  }

  private readonly numerosAppel = new Map<NoeudVue, number>();

  private numeroDe(noeud: NoeudVue): number {
    // Une vue dessinée compte pour elle seule : le même dessin, appelé ailleurs, reste le même code.
    const numeros = this.dessinAppel ? this.numerosAppel : this.app.numeros;
    if (!numeros.has(noeud)) numeros.set(noeud, numeros.size + 1);
    return numeros.get(noeud)!;
  }

  /** L'identité de ce qui entoure cet endroit : la ligne d'une boucle, sinon la place du composant. */
  private placeIci(): string | undefined {
    const ligne = this.clesDeLignes.at(-1);
    if (ligne || !this.parametres) return ligne;
    this.portee.besoins.add('cheminHumalis');
    return 'cheminHumalis';
  }

  private ecrireRepetition(e: Ecrivain, noeud: Extract<NoeudVue, { type: 'repetition' }>): void {
    const liste = this.valeurs.listePresente(noeud.liste);
    const nom = nomSwift(noeud.variable);
    const type = plusPrecis(noeud.typeVariable, this.valeurs.elementDe(liste.type));
    const avant = new Map(this.portee.variables);
    this.portee.variables.set(noeud.variable, { code: nom, type, opt: false });
    const index = this.nomLibre(`index${majuscule(nom)}`);
    const total = this.nomLibre(`total${majuscule(nom)}`);
    const deplacable = noeud.deplacement && noeud.liste.type === 'variable';
    const aChamps = this.bouclesAChamps.get(noeud);
    // La position de la ligne, pour les événements qui la lisent : 1 pour la première.
    const ecrireRang = () => {
      if (noeud.rang) e.ligne(`let ${nomSwift(noeud.rang)} = Double(${index} + 1)`);
    };
    // Le rang d'une ligne (première, dernière) lit le total compté une fois, pas la liste à chaque ligne.
    this.rangsExacts.push(deplacable ? `${index}, ${liste.code}.count` : `${index}, ${total}`);
    if (noeud.deplacement && noeud.liste.type === 'variable') {
      const lue = this.portee.variables.get(noeud.liste.nom);
      const ordre = this.ordres.get(noeud.liste.nom);
      e.bloc(`ForEach(Array(${liste.code}.enumerated()), id: \\.offset) { ${index}, ${nom} in`, () => {
        ecrireRang();
        if (aChamps) e.ligne(`let ${aChamps.cle} = ${aChamps.suivi}.cles(${liste.code})[${index}]`);
        e.bloc(`LigneDeplacableHumalis(index: ${index}, total: ${liste.code}.count) { depart, arrivee in`, () => {
          e.ligne(`${lue!.code}.swapAt(depart, arrivee)`);
          if (ordre) e.ligne(this.appel(ordre));
        }, '} contenu: {');
        e.indenter(() => this.ecrireCorps(e, noeud.corps));
        e.ligne('}');
      });
    } else {
      // Une donnée du serveur a son identifiant : une ligne garde son état quand la liste change.
      const identifiant = type.genre === 'donnee' && this.app.types.champ(type, 'id') ? ' { String(describing: $0.id) }' : '';
      const dans = this.placeIci();
      const cle = aChamps?.cle ?? this.nomLibre(`cle${majuscule(nom)}`);
      this.clesDeLignes.push(cle);
      e.bloc(`ForEach(enumererHumalis(${liste.code}, boucle: ${this.numeroDe(noeud)}${dans ? `, dans: ${dans}` : ''}${aChamps ? `, suivi: ${aChamps.suivi}` : ''})${identifiant}, id: \\.cle) { ${index}, ${nom}, ${total}, ${cle} in`, () => {
        e.ligne(`let _ = (${index}, ${total}, ${cle})`);
        ecrireRang();
        this.ecrireLigneDeBoucle(e, noeud);
      });
      this.clesDeLignes.pop();
    }
    if (noeud.animation) {
      this.portee.besoins.add('mouvementReduit');
      e.indenter(() => e.ligne(`.animation(mouvementReduit ? nil : .default, value: ${liste.code})`));
    }
    this.rangsExacts.pop();
    this.restaurer(avant);
  }

  /**
   * Dans une page dessinée, un composant sans état est écrit à sa place (composants-dessines.ts) :
   * ses paramètres deviennent des constantes, dans un Group qui ne compte pas dans la mise en page.
   */
  private composantExact(e: Ecrivain, noeud: Extract<NoeudVue, { type: 'composant' }>): boolean {
    const composant = this.app.cssExact?.composants.get(noeud.nom);
    if (!composant) return false;
    // Au-delà d'une certaine profondeur (un composant qui se contient), le style n'est plus résolu : la vue ordinaire, et on le dit.
    if (this.exact!.de(noeud)) {
      this.app.avertir(noeud.ligne, `page dessinée : le composant « ${noeud.nom} » se contient lui-même ; au-delà de huit niveaux, il garde l'allure ordinaire de l'application.`);
      return false;
    }
    if (!composantDessinable(composant)) {
      const lue = this.demandes.get(noeud) ?? { rang: this.demandes.size, demande: { appel: noeud, composant, recues: new ConditionsRecues() } };
      lue.demande[this.osExact] = this.exact!;
      this.demandes.set(noeud, lue);
      // Le Mac et l'iPhone peuvent en donner d'autres : une même vue, celles que l'un ne donne pas y restent fausses.
      const { recues } = lue.demande, donnees = this.app.cssExact!.conditionsDonnees(this.exact!, noeud);
      recues.ajouter(donnees);
      const suite = recues.tous().flatMap((nom) => { const c = donnees.find((x) => recues.nom(x) === nom); return c ? [`${nom}: ${this.conditionDeStyle(c as unknown as Test)}`] : []; });
      this.appelerComposant(e, noeud, `⟦${lue.rang}|${this.rangsExacts.at(-1) ?? '0, 1'}⟧`, composant.parametres, suite);
      return true;
    }
    const avant = new Map(this.portee.variables);
    const titreAvant = this.titreExactVu;
    this.titreExactVu = false;
    e.bloc('Group {', () => {
      const valeurs = composant.parametres.map((p) => {
        const donne = noeud.proprietes.find((x) => cleJson(x.nom) === cleJson(p.nom));
        return donne ? this.argument(donne.valeur, p) : p.ouRien ? 'nil' : this.app.types.defaut(p.type);
      });
      // « Lien avec site site » : la constante ne peut pas porter le nom de la valeur qu'elle reçoit.
      const noms = composant.parametres.map((p) => {
        let nom = nomSwift(p.nom);
        while (valeurs.some((v) => new RegExp(`(?<![\\w.])${nom.replace(/`/g, '')}\\b`).test(v))) nom = `${nom.replace(/`/g, '')}Recu`;
        return nom;
      });
      composant.parametres.forEach((p, i) => e.ligne(`let ${noms[i]}: ${this.app.types.swift(p.type, p.ouRien === true)} = ${valeurs[i]}`));
      for (const [i, p] of composant.parametres.entries()) this.portee.variables.set(p.nom, { code: noms[i]!, type: p.type, opt: p.ouRien === true, origine: origineParametre(`composant ${composant.nom}`, p.nom) });
      this.ecrireCorps(e, contenuDeLAppel(noeud, composant));
    });
    this.titreExactVu = titreAvant;
    this.restaurer(avant);
    return true;
  }

  /** La valeur donnée à un paramètre ; s'il peut être rien, l'absence lui arrive telle quelle. */
  private argument(valeur: Valeur, p: { type: TypeValeur; ouRien?: true }): string {
    const lue = this.valeurs.expr(valeur, p.type);
    return p.ouRien ? this.valeurs.versRien(lue, p.type) : this.valeurs.vers(lue, p.type);
  }

  private ecrireComposant(e: Ecrivain, noeud: Extract<NoeudVue, { type: 'composant' }>): void {
    if (this.app.natifs.has(noeud.nom)) {
      // Une valeur peut-être absente (« moi.nom » avant le chargement) : la valeur par défaut de son type.
      const args = noeud.proprietes.map((p) => {
        const x = this.valeurs.expr(p.valeur);
        // Le type écrit dans la vue Swift : un texte « 72 » devient le nombre 72 si elle attend un Double.
        const attendu = this.app.typesNatifs?.get(noeud.nom)?.get(nomSwift(p.nom));
        return `${nomSwift(p.nom)}: ${attendu ? this.valeurs.vers(x, attendu) : x.opt ? this.valeurs.vers(x, x.type) : x.code}`;
      }).join(', ');
      e.ligne(`NatifHumalis { ${noeud.nom}(${args}) }`);
      return;
    }
    const parametres = this.app.composants.get(noeud.nom);
    // Un module JavaScript sans vue Swift : déjà refusé par la vérification du programme.
    if (!parametres) return;
    this.appelerComposant(e, noeud, nomComposant(noeud.nom), parametres);
  }

  private appelerComposant(e: Ecrivain, noeud: Extract<NoeudVue, { type: 'composant' }>, nom: string, parametres: { nom: string; type: TypeValeur; ouRien?: true }[], suite: string[] = []): void {
    // Les arguments dans l'ordre de la déclaration : c'est l'ordre des paramètres en Swift.
    const args = parametres.flatMap((p) => {
      const donne = noeud.proprietes.find((x) => cleJson(x.nom) === cleJson(p.nom));
      return [`${nomSwift(p.nom)}: ${donne ? this.argument(donne.valeur, p) : p.ouRien ? 'nil' : this.app.types.defaut(p.type)}`];
    });
    e.ligne(`${nom}(${[...args, ...suite].join(', ')})`);
    if (this.app.composantsAvecListe.has(noeud.nom)) {
      const dans = this.placeIci();
      e.ligne(`  .environment(\\.cheminHumalis, "${dans ? `\\(${dans})` : ''}c${this.numeroDe(noeud)}/")`);
    }
  }

  private ecrireFenetre(e: Ecrivain, noeud: Extract<NoeudVue, { type: 'fenetre' }>): void {
    const lien = `Binding(get: { visibilite[${chaineSwift(noeud.id)}] == true }, set: { visibilite[${chaineSwift(noeud.id)}] = $0 })`;
    const enLangues = (texte: string, langues?: { code: string; texte: string }[]) =>
      langues?.length ? `t([${langues.map((v) => `${chaineSwift(v.code)}: ${chaineSwift(v.texte)}`).join(', ')}])` : chaineSwift(texte);
    e.ligne(`FenetreHumalis(ouverte: ${lien}, titre: ${enLangues(noeud.titre, noeud.titreLangues)}${noeud.description !== undefined ? `, description: ${enLangues(noeud.description, noeud.descriptionLangues)}` : ''}${noeud.obligatoire ? ', obligatoire: true' : ''}) {`);
    e.indenter(() => this.ecrireCorps(e, noeud.corps));
    e.ligne('}');
  }

  private modifieurs(e: Ecrivain, noeudOptions: Option[], sorte: Parameters<typeof modificateurs>[1], extra: string[] = [], si?: ClassesSi[], plein = false): void {
    this.blocPlein = plein;
    const classes = noeudOptions.find((o) => o.nom === 'css')?.valeur.split(' ').filter(Boolean) ?? [];
    const lignes = [...modificateurs(noeudOptions, sorte, { dansLigne: this.dansLigne }), ...this.stylesSelon(classes, sorte, si ?? []), ...extra];
    this.blocPlein = false;
    e.indenter(() => lignes.forEach((l) => e.ligne(l)));
  }

  /** Le style traduit de ces classes (CSS, puis styles écrits en SwiftUI). */
  private stylesDe(classes: string[], sorte: Parameters<typeof modificateurs>[1], tranche?: number): string[] {
    const { traduites, natives } = this.stylesNatifsDe(classes);
    if (tranche !== undefined) return tranche < CssApple.TRANCHES ? this.app.css.modificateurs(traduites, sorte, this.blocPlein, tranche) : natives;
    return [...this.app.css.modificateurs(traduites, sorte, this.blocPlein), ...natives];
  }

  /**
   * « avec style "choisi" si … » : le style est calculé pour chaque cas, avec et sans la classe, et l'application
   * choisit selon la condition (siHumalis). Un cas qui ne change rien sur Apple ne produit pas de choix.
   */
  private stylesSelon(classes: string[], sorte: Parameters<typeof modificateurs>[1], si: ClassesSi[]): string[] {
    // Une page dessinée choisit ses styles dans son CSS : ce passage-ci n'y sert qu'à une fenêtre du système, avec les premières conditions.
    if ((this.ecran.dessin && this.app.cssExact) || this.dessinAppel) while (tropDeStyles(si.map((c) => c.si))) si = si.slice(0, -1);
    const parPropriete = tropDeStyles(si.map((c) => c.si));
    if (parPropriete && tropDeStyles(si.map((c) => c.si), CAS_PAR_PROPRIETE)) {
      this.refuser(this.ligne, refusStyleConditionnel(si.flatMap((c) => c.classes)));
      return this.stylesDe(classes, sorte);
    }
    let tranche: number | undefined;
    const cas = (i: number, ajoutees: string[], vraies: Test[]): string[] => {
      if (i === si.length) return this.stylesDe([...classes, ...ajoutees], sorte, tranche);
      // Une condition que la précédente rend impossible ne se demande pas.
      if (vraies.some((v) => seExcluent(v, si[i]!.si))) return cas(i + 1, ajoutees, vraies);
      const alors = cas(i + 1, [...ajoutees, ...si[i]!.classes], [...vraies, si[i]!.si]);
      const sinon = cas(i + 1, ajoutees, vraies);
      if (alors.join('\n') === sinon.join('\n')) return sinon;
      const corps = (lignes: string[]) => ['    $0', ...lignes.map((l) => (l.startsWith('#') ? l : `        ${l}`))];
      return [`.siHumalis(${this.valeurs.condition(si[i]!.si)}, {`, ...corps(alors), '}, sinon: {', ...corps(sinon), '})'];
    };
    if (!parPropriete) return cas(0, [], []);
    // Beaucoup de conditions : la couleur suit celles qui changent la couleur, le fond celles qui changent le fond, dans le même ordre.
    const tranches = Array.from({ length: CssApple.TRANCHES + 1 }, (_, n) => { tranche = n; return cas(0, [], []); });
    if (tranches.some((lignes) => lignes.filter((l) => l.includes('.siHumalis(')).length > CHOIX_PAR_PROPRIETE)) this.refuser(this.ligne, refusStyleConditionnel(si.flatMap((c) => c.classes)));
    return tranches.flat();
  }

  /**
   * Les styles écrits en SwiftUI pour ces classes : « .modifier(StyleCarte()) », sous « #if os(…) » s'il ne vaut
   * que pour un appareil. Un style natif pour iPhone, iPad et Mac remplace le CSS traduit de la même classe ;
   * pour un seul appareil, il s'ajoute après lui.
   */
  private stylesNatifsDe(classes: string[]): { traduites: string[]; natives: string[] } {
    const table = this.app.stylesNatifs;
    if (!table) return { traduites: classes, natives: [] };
    const natives: string[] = [];
    const traduites = classes.filter((classe) => {
      const lus = table.get(nomStyleNatif(classe.replace(/^(apple|ios|macos):/, '')));
      if (!lus) return true;
      for (const l of lus) natives.push(...(l.os ? [`#if os(${l.os === 'ios' ? 'iOS' : 'macOS'})`, `.modifier(${l.struct}())`, '#endif'] : [`.modifier(${l.struct}())`]));
      return lus.every((l) => l.os !== undefined);
    });
    return { traduites, natives };
  }

  /** L'écart de cette pile, pour l'ancre d'un composant qu'elle contient : elle le reprend, et ne se voit pas. */
  private ecart(corps: NoeudVue[], espace: number | string): string[] {
    return cite(corps, this.app.porteursAncres) ? [`.environment(\\.ecartHumalis, ${espace})`] : [];
  }

  /** « ligne avec nom "…" et cliquable : » : le bloc entier reçoit le toucher, le clavier et VoiceOver sous ce nom. */
  private clicDuBloc(noeud: Extract<NoeudVue, { type: 'bloc' }>): string[] {
    const bouton = boutonDuBloc(noeud);
    if (!bouton) return [];
    const clics = this.clics.get(bouton.id) ?? [];
    return [`.modifier(BlocCliquableHumalis(nom: ${this.valeurs.enTexte(bouton.contenu)}, identifiant: ${chaineSwift(bouton.id)}) { ${clics.map((f) => this.appel(f)).join('; ')} })`];
  }

  /** Le bloc en cours remplit la largeur que sa ligne lui donne (il est réglable, ou à côté d'un bloc réglable). */
  private blocPlein = false;
  /** Les blocs d'une ligne qui a un bord réglable. */
  private readonly rangeesReglees = new Set<NoeudVue>();

  /** Le nom du bord réglable : celui du bloc, sinon « Régler la largeur ». */
  private nomDuBord(noeud: Extract<NoeudVue, { type: 'bloc' }>): string {
    return noeud.nomDuBord ? this.valeurs.enTexte(noeud.nomDuBord) : messageSwift('Régler la largeur', this.app);
  }

  /** « avec aide "…" » sur ce bloc : le conseil que VoiceOver lit après le nom. */
  private aideDuBord(noeud: Extract<NoeudVue, { type: 'bloc' }>): string {
    return noeud.aideDuBord ? `, aide: ${this.valeurs.enTexte(noeud.aideDuBord)}` : '';
  }

  /** « largeur reglable dans l », directement dans une ligne : son bord se glisse, son voisin prend la place qui reste. */
  private ecrireBloc(e: Ecrivain, recu: Extract<NoeudVue, { type: 'bloc' }>): void {
    if (!this.rangeesReglees.has(recu)) { this.ecrireBlocNu(e, recu); return; }
    const { naturelle, minimum, maximum } = this.app.css.largeurs(recu.classes);
    if (recu.largeurReglable === undefined) {
      this.ecrireBlocNu(e, recu);
      if (minimum) e.indenter(() => e.ligne(`.layoutValue(key: MinimumHumalis.self, value: ${minimum})`));
      return;
    }
    const l = this.valeurs.expr({ type: 'variable', nom: recu.largeurReglable }), repos = this.app.css.reposDuBord(recu.classes);
    const reglages = [
      `largeur: Binding(get: { ${l.code} }, set: { ${l.opt ? `${l.code} = $0` : `if let n = $0 { ${l.code} = n }`} })`, `depart: ${recu.largeurDeDepart ?? 'nil'}`,
      ...(naturelle ? [`naturelle: ${naturelle}`] : []), ...(minimum ? [`minimum: ${minimum}`] : []), ...(maximum ? [`maximum: ${maximum}`] : []), `nom: ${this.nomDuBord(recu)}${this.aideDuBord(recu)}`,
      ...(repos === undefined ? [] : [`repos: ${repos}`]),
    ];
    e.bloc(`BlocReglableHumalis(${reglages.join(', ')}) {`, () => this.ecrireBlocNu(e, recu));
  }

  private ecrireBlocNu(e: Ecrivain, noeudRecu: Extract<NoeudVue, { type: 'bloc' }>): void {
    const auClic = this.clicDuBloc(noeudRecu), noeudLu = sansBoutonDuBloc(noeudRecu);
    if (noeudLu.natif && this.ecrireNatif(e, noeudLu)) return;
    // « sur ios : », « sur macos : », « sur montre : », « sur tele : » : le projet Xcode est commun à tous.
    if (noeudLu.plateforme !== undefined && SYSTEMES_APPLE[noeudLu.plateforme]) {
      e.ligne(`#if os(${SYSTEMES_APPLE[noeudLu.plateforme]})`);
      this.ecrireCorps(e, noeudLu.corps);
      e.ligne('#endif');
      return;
    }
    const noeud = { ...noeudLu, options: [...noeudLu.options, { nom: 'css', valeur: noeudLu.classes.join(' ') }] };
    const options = noeud.options;
    const valeurDe = (nom: string) => options.find((o) => o.nom === nom)?.valeur;
    const espace = valeurDe('espacement') !== undefined ? (ESPACES[valeurDe('espacement')!] ?? 12) : this.app.css.ecart(noeud.classes);
    // « defilement interne » : la zone défile seule. Elle, et les blocs qui la tiennent, prennent la place qui reste.
    const defilement = defilementDe(options);
    const borne = contientZoneDefilante(noeudLu);
    if (borne) for (const o of options) if (o.nom === 'hauteur' && o.valeur === 'ecran') options[options.indexOf(o)] = { nom: 'hauteur', valeur: 'ecran_exact' };
    const zone = (ecrire: () => void) => (defilement ? e.bloc(`ZoneDefilanteHumalis${defilement.depuisLeBas ? `(${this.filSuivi(noeud)})` : ''} {`, ecrire) : ecrire());
    const regionOrdinaire = ['menu', 'entete', 'pied'].includes(noeud.genre) ? [`.modifier(RegionHumalis(genre: .${noeud.genre}))`] : [];
    const avecAncre = [...regionOrdinaire, ...(noeud.ancre !== undefined ? [`.id(${chaineSwift(noeud.ancre)})`] : []), ...this.gestesDe(noeud.id), ...(borne ? ['.layoutValue(key: BorneeHumalis.self, value: true)'] : [])];
    const dansLigneAvant = this.dansLigne, plein = this.rangeesReglees.has(noeudRecu);
    switch (noeud.genre) {
      case 'section':
      case 'bloc':
      case 'contenu':
      case 'entete':
      case 'pied':
      case 'colonne': {
        const alignement = { debut: '.leading', centree: '.center', fin: '.trailing', etire: '.leading' }[valeurDe('alignement') ?? 'debut'] ?? '.leading';
        this.dansLigne = false;
        // Une liste longue dans un bloc : seules les lignes visibles sont construites. Dans une ligne, la colonne prend la
        // largeur de son contenu : elle doit le connaître en entier, sinon elle se règle sur le premier élément.
        const pile = noeud.corps.some((n) => n.type === 'repetition') && noeud.ancre === undefined && !defilement?.depuisLeBas && !dansLigneAvant && !contientAncre(noeud.corps, this.app.composantsAncres) ? 'LazyVStack' : 'VStack';
        zone(() => e.bloc(`${pile}(alignment: ${alignement}, spacing: ${espace ?? 12}) {`, () => this.ecrireCorps(e, noeud.corps)));
        this.dansLigne = dansLigneAvant;
        this.modifieurs(e, options, 'bloc', [...this.ecart(noeud.corps, espace ?? 12), ...auClic, ...avecAncre], noeud.classesSi, plein);
        break;
      }
      case 'ligne':
      case 'menu': {
        const vertical = noeud.genre === 'menu' && valeurDe('menu') === 'vertical';
        if (noeud.genre === 'menu' && this.menuAReplier) {
          this.menuAReplier = false;
          e.bloc('if !menuLateral {', () => this.ecrireBloc(e, noeud));
          break;
        }
        if (vertical) {
          zone(() => e.bloc(`VStack(alignment: .leading, spacing: ${espace ?? 12}) {`, () => this.ecrireCorps(e, noeud.corps)));
        } else {
          const alignement = { debut: '.top', centree: '.center', fin: '.bottom' }[valeurDe('alignement') ?? (borne ? 'debut' : 'centree')] ?? '.center';
          const repartition = valeurDe('repartition') ?? 'debut';
          this.dansLigne = true;
          if (reglablesDeLaLigne(noeudLu).length) for (const c of noeudLu.corps) this.rangeesReglees.add(c);
          zone(() => e.bloc(`LigneHumalis(espacement: ${espace ?? 12}, alignement: ${alignement}, repartition: .${repartition}) {`, () => this.ecrireCorps(e, noeud.corps)));
          if (reglablesDeLaLigne(noeudLu).length) e.indenter(() => e.ligne('.modifier(LigneReglableHumalis())'));
          this.dansLigne = dansLigneAvant;
        }
        this.modifieurs(e, options, 'bloc', [...this.ecart(noeud.corps, espace ?? 12), ...auClic, ...avecAncre], noeud.classesSi, plein);
        break;
      }
      case 'grille':
        this.dansLigne = false;
        zone(() => e.bloc(`GrilleHumalis(colonnes: ${Number(valeurDe('colonnes') ?? 3)}, espacement: ${espace ?? 16}) {`, () => this.ecrireCorps(e, noeud.corps)));
        this.dansLigne = dansLigneAvant;
        this.modifieurs(e, options, 'bloc', avecAncre, noeud.classesSi);
        break;
      case 'appareil':
        e.bloc(`SurAppareilHumalis([${options.filter((o) => o.nom === 'sur').map((o) => `.${o.valeur}`).join(', ')}]) {`, () => this.ecrireCorps(e, noeud.corps));
        break;
      case 'liste':
      case 'listeNumerotee':
        this.ecrireListe(e, noeud);
        break;
      case 'onglets': {
        const onglets = noeud.corps.filter((n): n is Extract<NoeudVue, { type: 'bloc' }> => n.type === 'bloc');
        const variable = noeud.etat ? this.portee.variables.get(noeud.etat)!.code : '';
        const titres = onglets.map((o) => (o.titre ? this.valeurs.enTexte(o.titre) : '""'));
        e.bloc(`OngletsHumalis(choisi: Binding(get: { Int(${variable}) }, set: { ${variable} = Double($0) }), titres: [${titres.join(', ')}]) {`, () => {
          onglets.forEach((o, i) => e.bloc(`if Int(${variable}) == ${i} {`, () => this.ecrireCorps(e, o.corps)));
        });
        break;
      }
      case 'deroulant': {
        if (noeud.sousMenu === 'ligne') {
          this.ecrireSousMenu(e, noeud);
          break;
        }
        const lue = noeud.etat ? this.portee.variables.get(noeud.etat)!.code : '';
        const groupe = noeud.index !== undefined;
        const ouvert = groupe ? `Binding(get: { ${lue} == ${noeud.index} }, set: { ${lue} = $0 ? ${noeud.index} : -1 })` : `$${lue}`;
        e.bloc(`DeroulantHumalis(titre: ${noeud.titre ? this.valeurs.enTexte(noeud.titre) : '""'}, ouvert: ${ouvert}) {`, () => this.ecrireCorps(e, noeud.corps));
        break;
      }
      case 'accordeon':
        e.bloc('VStack(alignment: .leading, spacing: 0) {', () => this.ecrireCorps(e, noeud.corps));
        break;
      case 'carrousel':
        e.bloc('CarrouselHumalis {', () => this.ecrireCorps(e, noeud.corps));
        break;
      case 'filAriane':
        e.bloc('LigneHumalis(espacement: 8, alignement: .center) {', () => {
          noeud.corps.forEach((enfant, i) => {
            if (i > 0) e.ligne('Image(systemName: "chevron.right").font(.caption).foregroundStyle(.secondary).accessibilityHidden(true)');
            this.ecrireVue(e, [enfant]);
          });
        });
        break;
      case 'onglet':
      case 'carte':
        this.refuser(noeud.ligne, `le bloc « ${noeud.genre} » à cet endroit ne se traduit pas en SwiftUI`);
        break;
    }
    // « arrive en bas de » ce bloc : le bouton « Voir plus », et la suite qui se charge seule en bas de la page.
    if (noeud.id !== undefined && this.basDesBlocs.has(noeud.id)) {
      const f = this.basDesBlocs.get(noeud.id)!;
      const tantQue = f.gestionnaire.tantQue ? this.valeurs.condition(f.gestionnaire.tantQue) : undefined;
      const bouton = f.gestionnaire.bouton;
      const ecrire = () => e.ligne(`VoirPlusHumalis(libelle: ${bouton === undefined || bouton === null ? 'nil' : chaineSwift(bouton)}) { ${f.asynchrone ? 'await ' : ''}${f.nom}() }`);
      if (tantQue) e.bloc(`if ${tantQue} {`, ecrire);
      else ecrire();
    }
  }

  private ecrireListe(e: Ecrivain, noeud: Extract<NoeudVue, { type: 'bloc' }>): void {
    // Le numéro d'une entrée : celles d'avant, écrites une à une ou données par une boucle, puis sa place.
    let ecrites = 0;
    const comptees: string[] = [];
    const puce = (place?: string) => {
      if (noeud.genre === 'liste') return '"•"';
      if (place === undefined && comptees.length === 0) return `"${ecrites + 1}."`;
      return `"\\(${[...comptees, ...(place === undefined ? [] : [place]), ecrites + 1].join(' + ')})."`;
    };
    e.bloc('VStack(alignment: .leading, spacing: 6) {', () => {
      noeud.corps.forEach((enfant) => {
        if (enfant.type === 'repetition') {
          const liste = this.valeurs.listePresente(enfant.liste);
          const nom = nomSwift(enfant.variable);
          const type = plusPrecis(enfant.typeVariable, this.valeurs.elementDe(liste.type));
          const avant = new Map(this.portee.variables);
          this.portee.variables.set(enfant.variable, { code: nom, type, opt: false });
          e.bloc(`ForEach(Array(${liste.code}.enumerated()), id: \\.offset) { position, ${nom} in`, () => {
            if (enfant.rang) e.ligne(`let ${nomSwift(enfant.rang)} = Double(position + 1)`);
            e.bloc('HStack(alignment: .firstTextBaseline, spacing: 8) {', () => {
              e.ligne(`Text(verbatim: ${puce('position')})`);
              e.bloc('VStack(alignment: .leading, spacing: 4) {', () => this.ecrireCorps(e, enfant.corps));
            });
          });
          comptees.push(`${liste.code}.count`);
          this.restaurer(avant);
          return;
        }
        e.bloc('HStack(alignment: .firstTextBaseline, spacing: 8) {', () => {
          e.ligne(`Text(verbatim: ${puce()})`);
          this.ecrireVue(e, [enfant]);
        });
        ecrites++;
      });
    });
    this.modifieurs(e, noeud.options, 'bloc', [], noeud.classesSi);
  }

  // ─── Les éléments ────────────────────────────────────────────────────────

  /** Ce que lit « avec mise en forme » : la valeur de l'élément, ou le texte qu'une action lui a donné. */
  private texteMisEnForme(noeud: Extract<NoeudVue, { type: 'element' }>): string {
    const ecrit = this.valeurs.enTexte(noeud.contenu);
    return this.textesChanges.has(noeud.id) ? `textes[${chaineSwift(noeud.id)}] ?? ${ecrit}` : ecrit;
  }

  private contenuTexte(valeur: Valeur, id?: string): string {
    if (id !== undefined && this.textesChanges.has(id)) return `Text(verbatim: textes[${chaineSwift(id)}] ?? ${this.valeurs.enTexte(valeur)})`;
    if (valeur.type === 'texte' && !valeur.versions && valeur.parties.some((p) => 'texte' in p && (p.accent || p.code))) {
      const morceaux = valeur.parties.map((p) => ('texte' in p ? `.init(${chaineSwift(p.texte)}${p.accent ? ', accent: true' : ''}${p.code ? ', code: true' : ''})` : `.init(${this.valeurs.parties([p])})`));
      return `texteRiche([${morceaux.join(', ')}])`;
    }
    return `Text(verbatim: ${this.valeurs.enTexte(valeur)})`;
  }

  private ecrireElement(e: Ecrivain, noeudLu: Extract<NoeudVue, { type: 'element' }>): void {
    const noeud = { ...noeudLu, options: [...noeudLu.options, { nom: 'css', valeur: noeudLu.classes.join(' ') }] };
    const id = `.accessibilityIdentifier(${chaineSwift(noeud.id)})`;
    const ancre = noeud.ancre !== undefined ? [`.id(${chaineSwift(noeud.ancre)})`] : [];
    const survol = (this.survols.get(noeud.id) ?? []).map((f) => `.onHover { dedans in if dedans { ${this.appel(f)} } }`);
    const annonce = noeud.annonce ? ['.accessibilityAddTraits(.updatesFrequently)'] : [];
    const clics = this.clics.get(noeud.id) ?? [];
    switch (noeud.genre) {
      case 'titre':
      case 'soustitre': {
        const premier = noeud.genre === 'titre' && !this.titreVu;
        if (noeud.genre === 'titre') this.titreVu = true;
        // Sur la montre et la télé, la barre du haut montre déjà le titre de la page : le premier titre n'y est pas
        // répété (sur l'iPhone, c'est la barre qui s'efface).
        const seulDansLaBarre = premier && !(this.parametres || this.nomForce);
        if (seulDansLaBarre) e.ligne('#if !os(watchOS) && !os(tvOS)');
        e.ligne(this.contenuTexte(noeud.contenu, noeud.id));
        e.indenter(() => {
          const aTaille = noeud.options.some((o) => o.nom === 'taille');
          const police = this.app.policeTitres;
          // La petite fenêtre de la barre des menus a l'allure du système : son titre est celui d'un panneau.
          if (this.ecran.barreSysteme) e.ligne('.font(Font.headline)'); // « .font(.headline) » prendrait la police du thème.
          else if (!aTaille) e.ligne(police ? `.font(.custom(PolicesHumalis.vrai(${chaineSwift(police)}${this.app.graisseTitres !== undefined ? `, ${this.app.graisseTitres}` : ''}), size: ${premier ? 34 : 22}, relativeTo: ${premier ? '.largeTitle' : '.title2'}))` : premier ? '.font(.largeTitle)' : '.font(.title2)');
          // La graisse du fichier des titres, s'il dit la sienne ; le gras sinon.
          if (this.app.graisseTitres === undefined) e.ligne('.bold()');
          const niveau = Math.min(6, Math.max(1, noeud.niveau ?? (noeud.genre === 'soustitre' ? 2 : premier ? 1 : 2)));
          e.ligne('.accessibilityAddTraits(.isHeader)');
          e.ligne(`.accessibilityHeading(.h${niveau})`);
        });
        this.modifieurs(e, noeud.options, 'texte', [...this.toucher(clics), ...survol, ...annonce, id, ...ancre], noeud.classesSi);
        if (seulDansLaBarre) e.ligne('#endif');
        return;
      }
      case 'texte':
        e.ligne(noeud.miseEnForme ? `TexteMisEnFormeHumalis(texte: ${this.texteMisEnForme(noeud)})` : this.contenuTexte(noeud.contenu, noeud.id));
        if (noeud.reglages?.decoratif) e.indenter(() => e.ligne('.accessibilityHidden(true)'));
        this.modifieurs(e, noeud.options, 'texte', [...this.toucher(clics), ...survol, ...annonce, id, ...ancre], noeud.classesSi);
        return;
      case 'bouton':
        return this.ecrireBouton(e, noeud, id, ancre, survol);
      case 'lien':
        return this.ecrireLien(e, noeud, id, ancre, survol);
      case 'image':
        return this.ecrireImage(e, noeud, id, ancre, clics, survol);
      case 'champ':
        // Le nœud d'origine : le CSS d'une page dessinée est rangé par nœud.
        return this.ecrireChamp(e, noeud, id, noeudLu);
    }
  }

  private titreExactVu = false;
  private niveauTitreExact(noeud: Extract<NoeudVue, { type: 'element' }>): number {
    if (noeud.genre === 'titre') {
      const lu = noeud.niveau ?? (this.titreExactVu ? 2 : 1);
      this.titreExactVu = true;
      return Math.min(6, Math.max(1, lu));
    }
    return Math.min(6, Math.max(1, noeud.niveau ?? 2));
  }

  private toucher(clics: Fonction[]): string[] {
    if (clics.length === 0) return [];
    return [`.onTapGesture { ${this.auToucher(clics.map((f) => this.appel(f)).join('; '))} }`, '.accessibilityAddTraits(.isButton)'];
  }

  /**
   * L'icône d'un élément : un symbole du système, un dessin du projet (« utiliser icones »), ou celle du choix
   * « icone ("soleil" si theme est sombre sinon "lune") », dont les deux peuvent se mêler. `symbole` : les réglages d'un symbole.
   */
  private dessinIcone(reglages: Reglages, symbole = ''): string {
    const propre = (nom: string) => this.app.iconesDessinees?.has(nom) === true;
    const seule = (nom: string) => (propre(nom) ? `IconeDessineeHumalis(nom: ${chaineSwift(nom)})` : `Image(systemName: ${chaineSwift(nomIcone(nom))})${symbole}`);
    const choix = reglages.iconeValeur;
    if (!choix) return seule(reglages.icone ?? 'aide');
    const noms = iconesDuChoix(choix);
    const nomChoisi = (ecrire: (nom: string) => string) => codeDuChoix(choix, (t) => this.valeurs.condition(t), ecrire, (c, a, b) => `(${c} ? ${a} : ${b})`);
    // La même vue, dont seul le nom suit le choix.
    if (noms.every(propre)) return `IconeDessineeHumalis(nom: ${nomChoisi(chaineSwift)})`;
    if (!noms.some(propre)) return `Image(systemName: ${nomChoisi((nom) => chaineSwift(nomIcone(nom)))})${symbole}`;
    return `Group { ${codeDuChoix(choix, (t) => this.valeurs.condition(t), seule, (c, a, b) => `if ${c} { ${a} } else { ${b} }`)} }`;
  }

  private icone(nom: string | undefined): string {
    if (nom && this.app.iconesDessinees?.has(nom)) return `IconeDessineeHumalis(nom: ${chaineSwift(nom)}).accessibilityHidden(true)`;
    return nom ? `Image(systemName: ${chaineSwift(nomIcone(nom))}).accessibilityHidden(true)` : '';
  }

  /** Le libellé d'un bouton ou d'un lien, avec son icône ; une icône seule garde son nom pour le lecteur d'écran. */
  private ecrireLibelle(e: Ecrivain, noeud: Extract<NoeudVue, { type: 'element' }>): void {
    // « icone ("soleil" si theme est sombre sinon "lune") » : la même Image, dont le symbole suit le choix.
    const icone = noeud.reglages?.iconeValeur ? `${this.dessinIcone(noeud.reglages)}.accessibilityHidden(true)` : this.icone(noeud.reglages?.icone);
    const texte = this.contenuTexte(noeud.contenu, noeud.id);
    // « bouton icone "…" avec nom "…" » : l'icône seule, et son nom pour VoiceOver.
    if (noeud.reglages?.seule && noeud.reglages.icone) {
      e.ligne(`${this.dessinIcone(noeud.reglages)}.accessibilityLabel(${texte})`);
      return;
    }
    if (icone) {
      e.bloc('HStack(spacing: 6) {', () => {
        e.ligne(icone);
        e.ligne(texte);
      });
    } else e.ligne(texte);
  }

  /** « avec description "Ouvrir le profil" » : ce que VoiceOver lit au lieu du texte. */
  private descriptionLue(r: Reglages): string[] {
    return [`.accessibilityLabel(Text(verbatim: ${r.descriptionValeur ? this.valeurs.enTexte(r.descriptionValeur) : r.descriptionLangues ? `t([${r.descriptionLangues.map((v) => `${chaineSwift(v.code)}: ${chaineSwift(v.texte)}`).join(', ')}])` : chaineSwift(r.description!)}))`];
  }

  private ecrireBouton(e: Ecrivain, noeud: Extract<NoeudVue, { type: 'element' }>, id: string, ancre: string[], survol: string[]): void {
    const clics = this.clics.get(noeud.id) ?? [];
    const formulaire = this.formulaireDe.get(noeud.id);
    const soumission = formulaire !== undefined && clics.length === 0 ? this.formulaires.get(formulaire)?.fonction : undefined;
    const faire = [...clics, ...(soumission ? [soumission] : [])].map((f) => this.appel(f));
    const enMenu = this.debutBouton(e, faire);
    e.indenter(() => this.ecrireLibelle(e, noeud));
    e.ligne('}');
    const fond = noeud.options.find((o) => o.nom === 'fond')?.valeur;
    const raccourci = noeud.raccourci !== undefined ? [touches(noeud.raccourci)] : [];
    // « bouton "E" avec description "Ouvrir le profil" » : VoiceOver lit la description au lieu du texte.
    const r = noeud.reglages;
    const nomLu = r?.description !== undefined ? this.descriptionLue(r) : [];
    // « avec enfonce si … » : VoiceOver annonce « sélectionné », et le bouton prend le fond de la marque.
    const enfonce = noeud.enfonce === undefined ? undefined : noeud.enfonce === true ? 'true' : this.valeurs.condition(noeud.enfonce);
    this.modifieurs(e, noeud.options, 'bouton', [
      ...this.desactive(noeud),
      ...nomLu,
      ...(enfonce !== undefined ? [`.accessibilityAddTraits(${enfonce} ? .isSelected : [])`, `.background(RoundedRectangle(cornerRadius: 8).fill(${enfonce} ? Couleurs.accent.opacity(0.25) : Color.clear))`] : []),
      ...(fond ? ['.buttonStyle(.borderedProminent)', `.tint(Couleurs.${nomSwift(fond)})`, `.foregroundStyle(Couleurs.encre${nomSwift(fond).charAt(0).toUpperCase()}${nomSwift(fond).slice(1)})`] : this.ecran.barreSysteme ? ['.tint(.primary)'] : ['.buttonStyle(.bordered)', '.tint(Couleurs.accent)']),
      ...(enMenu ? ['.menuStyle(.button)', '.menuIndicator(.hidden)'] : []),
      ...raccourci,
      ...survol,
      id,
      ...ancre,
    ], noeud.classesSi);
  }

  /** « avec desactive [si …] » : .disabled suit la condition. */
  private desactive(noeud: Extract<NoeudVue, { type: 'element' }>): string[] {
    return noeud.desactive ? [`.disabled(${noeud.desactive === true ? 'true' : this.valeurs.condition(noeud.desactive)})`] : [];
  }

  /** « avec valeur … » en Swift : vrai ou faux pour une case, un texte sinon (une date coupée à AAAA-MM-JJ). */
  private departSwift(valeur: Valeur, sorte: string): string {
    if (sorte === 'case') return this.valeurs.vers(this.valeurs.expr(valeur, { genre: 'booleen' }), { genre: 'booleen' });
    const texte = this.valeurs.enTexte(valeur);
    return sorte === 'date' ? `jourLocalHumalis(${texte})` : texte;
  }

  private ecrireLien(e: Ecrivain, noeud: Extract<NoeudVue, { type: 'element' }>, id: string, ancre: string[], survol: string[]): void {
    e.ligne(`Button { ${this.auToucher(this.actionDuLien(noeud))} } label: {`);
    e.indenter(() => this.ecrireLibelle(e, noeud));
    e.ligne('}');
    const couleur = noeud.options.some((o) => o.nom === 'couleur' || o.nom === 'texte');
    this.modifieurs(e, noeud.options, 'lien', [...(this.ecran.barreSysteme ? ['.tint(.primary)'] : ['.buttonStyle(.plain)', ...(couleur ? [] : ['.foregroundStyle(Couleurs.accent)'])]), '.accessibilityAddTraits(.isLink)', ...(noeud.raccourci !== undefined ? [touches(noeud.raccourci)] : []), ...survol, id, ...ancre], noeud.classesSi);
  }

  /** Ce que fait un lien : ses événements, puis la page, l'adresse externe ou l'ancre où il mène. */
  private actionDuLien(noeud: Extract<NoeudVue, { type: 'element' }>): string {
    const clics = (this.clics.get(noeud.id) ?? []).map((f) => this.appel(f));
    let aller: string;
    // « lien … vers site » : une page du programme, ou une adresse externe permise (https, http, mailto, tel).
    if (noeud.adresseValeur !== undefined) aller = `Routeur.commun.allerVers(${this.valeurs.enTexte(noeud.adresseValeur)})`;
    else if (noeud.externeValeur !== undefined) aller = `ouvrirExterne(${this.valeurs.enTexte(noeud.externeValeur)})`;
    else if (noeud.externe !== undefined) aller = `ouvrirExterne(${chaineSwift(noeud.externe)})`;
    else if (noeud.cible !== undefined && versUneEntree(this.app.entrees ?? new Set(), noeud)) aller = `Routeur.commun.allerAuMenu(${this.actions.route(noeud.cible, noeud.arguments)})`;
    else if (noeud.cible !== undefined) aller = `Routeur.commun.aller(${this.actions.route(noeud.cible, noeud.arguments)}${noeud.versAncre !== undefined ? `, ancre: ${chaineSwift(noeud.versAncre)}` : ''})`;
    else if (noeud.versAncre !== undefined) aller = `Routeur.commun.ancre = ${chaineSwift(noeud.versAncre)}`;
    else aller = 'Routeur.commun.aller(.accueilHumalis)';
    return [...clics, aller].join('; ');
  }

  /**
   * « menu : … deroulant "Ressources" : » : un vrai Menu (un bouton qui ouvre la liste du système), une entrée par lien ;
   * le lien de la page montrée porte une coche.
   */
  private ecrireSousMenu(e: Ecrivain, noeud: Extract<NoeudVue, { type: 'bloc' }>): void {
    const titre = noeud.titre ? this.valeurs.enTexte(noeud.titre) : '""';
    e.ligne('Menu {');
    e.indenter(() => {
      for (const lien of noeud.corps) {
        if (lien.type !== 'element' || lien.genre !== 'lien') continue;
        const texte = this.valeurs.enTexte(lien.contenu);
        const route = lien.cible !== undefined && !lien.arguments && lien.versAncre === undefined && lien.adresseValeur === undefined && lien.externeValeur === undefined && lien.externe === undefined ? this.actions.route(lien.cible, lien.arguments) : undefined;
        e.ligne(`Button { ${this.auToucher(this.actionDuLien(lien))} } label: {`);
        e.indenter(() => e.ligne(route ? `if (Routeur.commun.chemin.last ?? .accueilHumalis) == ${route} { Label { Text(verbatim: ${texte}) } icon: { Image(systemName: "checkmark") } } else { Text(verbatim: ${texte}) }` : `Text(verbatim: ${texte})`));
        e.ligne('}');
      }
    });
    e.ligne('} label: {');
    e.indenter(() => e.bloc('HStack(spacing: 4) {', () => {
      e.ligne(`Text(verbatim: ${titre})`);
      e.ligne('Image(systemName: "chevron.down").imageScale(.small).accessibilityHidden(true)');
    }));
    e.ligne('}');
    e.ligne('.fixedSize()');
  }

  private ecrireImage(e: Ecrivain, noeud: Extract<NoeudVue, { type: 'element' }>, id: string, ancre: string[], clics: Fonction[], survol: string[]): void {
    const image = noeud.image;
    const texte = noeud.contenu.type === 'texte' && noeud.contenu.parties.every((p) => 'texte' in p) ? noeud.contenu.parties.map((p) => ('texte' in p ? p.texte : '')).join('') : undefined;
    const source = image?.locale !== undefined ? `.locale(${chaineSwift(this.app.ressource(nomDeLaCopie(image.locale)))})` : `.adresse(${this.valeurs.enTexte(noeud.contenu)})`;
    const description = noeud.reglages?.decoratif ? '""' : image?.description ? this.valeurs.enTexte(image.description) : noeud.reglages?.description ? chaineSwift(noeud.reglages.description) : texte !== undefined && !image?.locale ? chaineSwift(texte.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ')) : '""';
    const proportions = image?.proportions ? `, proportions: ${image.proportions[0]} / ${image.proportions[1]}` : '';
    const ajustement = noeud.options.find((o) => o.nom === 'ajustement')?.valeur;
    const ligneImage = `ImageHumalis(source: ${source}, description: ${description}${proportions}${ajustement ? `, ajustement: .${ajustement}` : ''})`;
    if (this.exact) {
      // « object-fit » : l'image remplit sa boîte (rognée au centre) ou y tient entière.
      const { ajustement: lu, visee } = this.exact.de(noeud) ?? {};
      const imageExacte = lu && !ajustement ? `ImageHumalis(source: ${source}, description: ${description}${proportions}, ajustement: .${lu}${visee ? `, visee: UnitPoint(x: ${visee[0]}, y: ${visee[1]})` : ''})` : ligneImage;
      // « cover » remplit la boîte, rognée ; « contain » y tient entière, au centre (object-position du navigateur).
      const pleineBoite = '.frame(minWidth: 0, maxWidth: .infinity, minHeight: 0, maxHeight: .infinity)';
      const cadre = (lu ?? ajustement) === 'remplir' ? `${pleineBoite}.clipped()` : lu === 'contenir' ? pleineBoite : '';
      const zoomExact = image?.zoom ? `.zoomHumalis(${this.valeurs.enTexte(noeud.contenu)})` : '';
      // « border-radius » : une image est toujours coupée par ses coins, comme dans un navigateur.
      this.boiteExacte(e, noeud, () => e.ligne(`${imageExacte}${cadre}${zoomExact}.modifier(CoinsImageHumalis(s: ${this.exact!.de(noeud) ? this.codeExact(this.exact!.de(noeud)!) : 'StyleHumalis.racine'})).itemHumalis(StyleHumalis.plein)`), [id, ...ancre, ...(image?.zoom ? ['.clipped()'] : [])]);
      return;
    }
    e.ligne(image?.zoom ? `${ligneImage}.zoomHumalis(${this.valeurs.enTexte(noeud.contenu)})` : ligneImage);
    this.modifieurs(e, noeud.options, 'image', [...(this.nomForce === 'EnteteSite' ? ['.frame(maxHeight: 44, alignment: .leading)'] : []), ...this.toucher(clics), ...survol, id, ...ancre], noeud.classesSi);
  }

  private ecrireChamp(e: Ecrivain, noeud: Extract<NoeudVue, { type: 'element' }>, idBrut: string, origine: NoeudVue = noeud): void {
    const id = idBrut.replace('.accessibilityIdentifier(', '.identifiantHumalis(');
    const champ = this.portee.champs.get(noeud.id)!;
    const saisie = noeud.saisie;
    const sorte = saisie?.sorte ?? 'texte';
    const libelle = this.valeurs.enTexte(noeud.contenu);
    // « quand l'utilisateur change … » : le lien prévient quand la personne choisit, jamais quand la page pose une valeur.
    const changements = this.changements.get(noeud.id);
    const lien = changements ? `suiviHumalis($${champ.variable}) { ${changements.map((f) => this.appel(f)).join('; ')} }` : `$${champ.variable}`;
    const formulaire = this.formulaireDe.get(noeud.id);
    const soumission = formulaire !== undefined ? this.formulaires.get(formulaire)?.fonction : undefined;
    const obligatoire = saisie?.obligatoire ? ', obligatoire: true' : '';
    const indice = saisie?.indiceValeur ? `, indice: ${this.valeurs.enTexte(saisie.indiceValeur)}` : saisie?.indiceLangues ? `, indice: t([${saisie.indiceLangues.map((v) => `${chaineSwift(v.code)}: ${chaineSwift(v.texte)}`).join(', ')}])` : saisie?.indice !== undefined ? `, indice: ${chaineSwift(saisie.indice)}` : '';
    // Une valeur dont le type n'est pas connu (un champ d'une fiche reçue) devient un texte.
    const enTextes = (liste: Valeur): string => {
      const lue = this.valeurs.listePresente(liste);
      return lue.type.genre === 'liste' && lue.type.de.genre === 'texte' ? lue.code : `${lue.code}.map { texteDe($0) }`;
    };
    const valeurs = saisie?.parmi ? enTextes(saisie.parmi) : '[]';
    // « "Haute" valeur "haute" » : ce que la personne lit, au rang de sa valeur.
    const etiquettes = saisie?.etiquettes ? `, etiquettes: ${enTextes(saisie.etiquettes)}` : '';
    const envoi: string[] = [];
    if (soumission && UNE_LIGNE.has(sorte)) envoi.push(`.onSubmit { ${this.appel(soumission)} }`, '.submitLabel(.send)');
    const pause = this.saisiesSuivies.find((s) => s.gestionnaire.cibles[0] === noeud.id && s.gestionnaire.declencheur === 'pauseSaisie');
    if (pause && !soumission) envoi.push(`.onSubmit { ${this.appel(pause.fonction)} }`);
    const collage = this.collages.get(noeud.id);
    if (collage) envoi.push(`.collerFichiersHumalis { ${collage.asynchrone ? 'await ' : ''}${collage.nom}() }`);
    const estMotDePasse = sorte === 'motDePasse' || this.champsMotDePasse.has(noeud.id);
    // Dans une page dessinée : le <label> et sa saisie, dessinés par le CSS comme sur le site.
    const lu = this.exact?.enveloppe(origine);
    const saisieLue = this.exact?.de(origine);
    if (this.exact && saisieLue && (lu || sorte === 'choix')) {
      const apres = [...this.desactive(noeud), ...envoi, id];
      if (sorte === 'choix') {
        const parties = this.exact.partiesDe(origine);
        const groupe = parties?.has('radio') ? `ChoixDessineHumalis(legende: ${parties.get('legende')}, etiquette: ${parties.get('libelleRadio')}, radio: ${parties.get('radio')}, coche: ${parties.get('radioCoche')}, ` : 'ChoixHumalis(';
        this.boiteExacte(e, origine, () => e.ligne(`${groupe}libelle: ${libelle}, valeurs: ${valeurs}${etiquettes}, choisi: ${lien}${obligatoire}).itemHumalis(StyleHumalis.plein)`), apres);
        return;
      }
      if (lu!.masque) return;
      const s = this.codeExact(saisieLue);
      // L'étoile d'un champ obligatoire a sa propre couleur (« .humalis-obligatoire »), comme sur le site.
      const etoile = this.exact.etoileCachee(origine) ? undefined : this.exact.etoile(origine);
      const marque = saisie?.obligatoire && !this.exact.etoileCachee(origine) ? ' + " *"' : '';
      // Le <span> du libellé d'un champ obligatoire : son style ; caché à l'œil, il reste le nom lu par VoiceOver.
      const span = this.exact.libelle(origine);
      const libelleLu = span?.masque ? undefined : `${etoile ? `(Text(verbatim: ${libelle}) + Text(verbatim: " *").foregroundStyle(couleurHumalis(${etoile})))` : `Text(verbatim: ${libelle}${marque})`}.modifier(StyleTexteHumalis(${span?.texte ?? lu!.texte}))`;
      // La saisie dessinée est à part de son libellé : elle porte toujours son nom, que le libellé se voie ou non.
      const nom = `, nom: ${libelle}`;
      // La case porte toujours son nom (sinon VoiceOver lit celui de son dessin, « carré ») ; la liste, quand il est caché ;
      // la date le porte déjà (« libelle »).
      if (sorte === 'case' || (span?.masque && sorte === 'liste')) apres.unshift(`.accessibilityLabel(Text(verbatim: ${libelle}))`);
      const indiceLu = saisie?.indice !== undefined || saisie?.indiceValeur || saisie?.indiceLangues ? indice.replace(/^, indice: /, '') : 'nil';
      const saisieCode = sorte === 'case'
        ? `${saisie?.interrupteur ? 'InterrupteurDessineHumalis' : 'CaseDessineeHumalis'}(s: ${s}, coche: ${lien})`
        : sorte === 'liste'
          ? `ListeDessineeHumalis(s: ${s}, valeurs: ${valeurs}${etiquettes}, choisi: ${lien}, indice: ${indiceLu === 'nil' ? messageSwift('Choisissez…', this.app) : indiceLu})`
          : sorte === 'date' || sorte === 'heure'
            ? `BoiteHumalis(${s}) { ChampDateHumalis(libelle: ${libelle}, texte: ${lien}, genre: .${sorte}).labelsHidden().itemHumalis(StyleHumalis.plein) }.itemHumalis(${s})`
            : `SaisieDessineeHumalis(s: ${s}, texte: ${lien}, indice: ${indiceLu}${sorte === 'texteLong' ? ', lignes: 4' : sorte === 'code' ? ', lignes: 12, code: true' : `, clavier: .${clavier(sorte, this.champsEmail.has(noeud.id))}`}${estMotDePasse ? `, secret: true, nouveau: ${!this.champsMotDePasse.has(noeud.id)}` : ''}${nom})`;
      e.bloc(`BoiteHumalis(${lu!.code}) {`, () => {
        if (lu!.avant) e.ligne(this.pseudoExact(lu!.avant));
        // Sur le web, la case vient avant son libellé, la saisie après.
        if (sorte !== 'case' && libelleLu) e.ligne(libelleLu);
        e.ligne(saisieCode);
        e.indenter(() => apres.forEach((l) => e.ligne(l)));
        if (sorte === 'case' && libelleLu) e.ligne(libelleLu);
        if (lu!.apres) e.ligne(this.pseudoExact(lu!.apres));
      });
      e.indenter(() => e.ligne(`.itemHumalis(${lu!.code})`));
      return;
    }
    switch (sorte) {
      case 'case':
        e.ligne(`Toggle(isOn: ${lien}) { Text(verbatim: ${libelle}${saisie?.obligatoire ? ' + " *"' : ''}) }`);
        if (saisie?.interrupteur) e.indenter(() => e.ligne('.toggleStyle(.switch)'));
        break;
      case 'choix':
        e.ligne(`ChoixHumalis(libelle: ${libelle}, valeurs: ${valeurs}${etiquettes}, choisi: ${lien}${obligatoire})`);
        break;
      case 'liste':
        e.ligne(`ListeHumalis(libelle: ${libelle}, valeurs: ${valeurs}${etiquettes}, choisi: ${lien}${obligatoire}${indice})`);
        break;
      case 'texteLong':
      case 'code':
        e.ligne(`TexteLongHumalis(libelle: ${libelle}, texte: ${lien}${obligatoire}${indice}${sorte === 'code' ? ', code: true' : ''})`);
        break;
      case 'date':
      case 'heure':
        e.ligne(`ChampDateHumalis(libelle: ${libelle}, texte: ${lien}, genre: .${sorte}${obligatoire})`);
        break;
      default:
        if (estMotDePasse) e.ligne(`MotDePasseHumalis(libelle: ${libelle}, texte: ${lien}, nouveau: ${!this.champsMotDePasse.has(noeud.id)}${obligatoire}${indice})`);
        else e.ligne(`ChampHumalis(libelle: ${libelle}, texte: ${lien}, clavier: .${clavier(sorte, this.champsEmail.has(noeud.id))}${obligatoire}${indice})`);
    }
    if (noeud.raccourci !== undefined) this.app.avertir(noeud.ligne, "un raccourci clavier sur un champ n'est pas encore produit sur la cible Apple : il est ignoré.");
    this.modifieurs(e, noeud.options, 'champ', [...this.desactive(noeud), ...envoi, id], noeud.classesSi);
  }

  // ─── Les éléments d'écran ────────────────────────────────────────────────

  /** La variable qu'un compteur ou des étoiles modifient, en « Binding ». */
  private lienDuWidget(noeud: Extract<NoeudVue, { type: 'widget' }>, type: TypeValeur): string {
    const lue = noeud.contenu.type === 'variable' ? this.portee.variables.get(noeud.contenu.nom) : undefined;
    if (!lue) {
      this.refuser(noeud.ligne, `« ${noeud.genre} » demande une variable pour garder sa valeur`);
      return '.constant(0)';
    }
    return this.app.types.egaux(lue.type, type) && !lue.opt ? (lue.code.includes('.') ? `Binding(get: { ${lue.code} }, set: { ${lue.code} = $0 })` : `$${lue.code}`) : `Binding(get: { ${this.valeurs.vers(lue, type)} }, set: { ${lue.code} = $0 })`;
  }

  private ecrireWidget(e: Ecrivain, noeud: Extract<NoeudVue, { type: 'widget' }>): void {
    const id = `.identifiantHumalis(${chaineSwift(noeud.id)})`;
    const r = noeud.reglages;
    const decrite = r.descriptionValeur ? this.valeurs.enTexte(r.descriptionValeur) : r.description !== undefined ? chaineSwift(r.description) : undefined;
    const description = decrite ?? 'nil';
    const lue = noeud.contenu.type === 'variable' ? this.portee.variables.get(noeud.contenu.nom) : undefined;
    const lien = (type: TypeValeur): string => this.lienDuWidget(noeud, type);
    switch (noeud.genre) {
      case 'icone': {
        // Le nom est le texte de l'élément : « icone "panier" ».
        const lu = r.icone ?? (this.valeurs.enTexte(noeud.contenu).replace(/^"|"$/g, '') || 'info');
        const nom = nomIcone(lu);
        e.ligne(this.app.iconesDessinees?.has(lu) ? `IconeDessineeHumalis(nom: ${chaineSwift(lu)})` : `Image(systemName: ${chaineSwift(nom)})`);
        this.modifieurs(e, noeud.options, 'texte', [decrite !== undefined ? `.accessibilityLabel(${decrite})` : '.accessibilityHidden(true)', id]);
        return;
      }
      case 'badge':
        e.ligne(`BadgeHumalis(texte: ${this.valeurs.enTexte(noeud.contenu)})`);
        this.modifieurs(e, noeud.options.filter((o) => o.nom !== 'fond'), 'bloc', [id]);
        return;
      case 'avatar': {
        const photo = r.photo ? `, photo: ${this.valeurs.enTexte(r.photo)}` : '';
        const avatar = `AvatarHumalis(nom: ${this.valeurs.enTexte(noeud.contenu)}${photo})`;
        // « quand l'utilisateur clique sur "…" » vise l'avatar par son nom : un bouton que VoiceOver lit sous ce nom.
        const clics = noeud.nom !== undefined ? this.clics.get(noeud.id) ?? [] : [];
        if (clics.length > 0) {
          e.ligne(`Button { ${this.auToucher(clics.map((f) => this.appel(f)).join('; '))} } label: {`);
          e.indenter(() => e.ligne(avatar));
          e.ligne('}');
          this.modifieurs(e, noeud.options, 'bloc', ['.buttonStyle(.plain)', `.accessibilityLabel(Text(verbatim: ${this.valeurs.enTexte(noeud.nomLu!)}))`, id]);
          return;
        }
        e.ligne(avatar);
        this.modifieurs(e, noeud.options, 'bloc', [id]);
        return;
      }
      case 'progression': {
        const entree = r.pourcentage ? undefined : this.exact?.de(noeud);
        if (entree) {
          if (entree.masque) return;
          e.ligne(`BarreDessineeHumalis(s: ${entree.parValeur ? `styleParValeurHumalis(${this.codeExact(entree)}, ${this.valeurs.nombre(noeud.contenu)}, [${entree.parValeur.map(([v, code]) => `${v}: ${code}`).join(', ')}])` : this.codeExact(entree)}, valeur: ${this.valeurs.nombre(noeud.contenu)}, maximum: ${noeud.maximumValeur ? this.valeurs.nombre(noeud.maximumValeur) : noeud.maximum ?? 100}, description: ${description})`);
          e.ligne(`  ${id}.itemHumalis(${this.codeExact(entree)})`);
          return;
        }
        e.ligne(`ProgressionHumalis(valeur: ${this.valeurs.nombre(noeud.contenu)}, maximum: ${noeud.maximumValeur ? this.valeurs.nombre(noeud.maximumValeur) : r.pourcentage ? 100 : (noeud.maximum ?? 100)}, description: ${description}, pourcentage: ${r.pourcentage ?? false})`);
        this.modifieurs(e, noeud.options, 'bloc', [id]);
        return;
      }
      case 'chargement':
        e.ligne(`ChargementHumalis(texte: ${this.valeurs.enTexte(noeud.contenu)})`);
        this.modifieurs(e, noeud.options, 'bloc', [id]);
        return;
      case 'etoiles':
        if (r.modifiable) e.ligne(`EtoilesHumalis(note: ${lien(NOMBRE)}, maximum: ${noeud.maximum ?? 5}${decrite !== undefined ? `, description: ${decrite}` : ''})`);
        else e.ligne(`EtoilesHumalis(note: .constant(${this.valeurs.nombre(noeud.contenu)}), maximum: ${noeud.maximum ?? 5}, modifiable: false${decrite !== undefined ? `, description: ${decrite}` : ''})`);
        this.modifieurs(e, noeud.options, 'bloc', [id]);
        return;
      case 'compteur':
        e.ligne(`CompteurHumalis(valeur: ${lien(NOMBRE)}, minimum: ${noeud.minimum ?? 0}, maximum: ${noeud.maximum ?? 'Double.greatestFiniteMagnitude'}, description: ${description})`);
        this.modifieurs(e, noeud.options, 'bloc', [id]);
        return;
      case 'qr':
        e.ligne(`QrHumalis(texte: ${this.valeurs.enTexte(noeud.contenu)}, description: ${description})`);
        this.modifieurs(e, noeud.options, 'bloc', [id]);
        return;
      case 'audio': {
        if (noeud.reglages.onde) this.app.avertir(noeud.ligne, `« avec onde » n'est pas encore dessiné sur la cible Apple : le lecteur habituel est affiché.`);
        const fichier = noeud.contenu.type === 'texte' && noeud.contenu.parties.every((p) => 'texte' in p) ? noeud.contenu.parties.map((p) => ('texte' in p ? p.texte : '')).join('') : undefined;
        const local = fichier !== undefined && !/^([a-z][a-z0-9+.-]*:|\/)/i.test(fichier.trim());
        const source = local ? `.locale(${chaineSwift(this.app.ressource(fichier!))})` : `.adresse(${this.valeurs.enTexte(noeud.contenu)})`;
        const textes = noeud.textes;
        e.ligne(`LecteurHumalis(source: ${source}, description: ${textes?.description ? this.valeurs.enTexte(textes.description) : description}, transcription: ${textes?.transcription ? this.valeurs.enTexte(textes.transcription) : 'nil'}, boucle: ${r.boucle ?? false})`);
        this.modifieurs(e, noeud.options, 'bloc', [id]);
        return;
      }
      case 'video': {
        const fichier = noeud.contenu.type === 'texte' && noeud.contenu.parties.every((p) => 'texte' in p) ? noeud.contenu.parties.map((p) => ('texte' in p ? p.texte : '')).join('') : undefined;
        const local = fichier !== undefined && !/^([a-z][a-z0-9+.-]*:|\/)/i.test(fichier.trim());
        const source = local ? `.locale(${chaineSwift(this.app.ressource(fichier!))})` : `.adresse(${this.valeurs.enTexte(noeud.contenu)})`;
        const textes = noeud.textes;
        e.ligne(`VideoHumalis(source: ${source}, description: ${textes?.description ? this.valeurs.enTexte(textes.description) : description}, transcription: ${textes?.transcription ? this.valeurs.enTexte(textes.transcription) : 'nil'}, boucle: ${r.boucle ?? false})`);
        this.modifieurs(e, noeud.options, 'bloc', [id]);
        return;
      }
      // « reunion "…" » : les images des participants (Humalis/Reunion.swift).
      case 'reunion':
        e.ligne('ReunionVue()');
        this.modifieurs(e, noeud.options, 'bloc', [id]);
        return;
      case 'signature':
        e.ligne(`SignatureHumalis(trace: ${lien(TEXTE)})`);
        this.modifieurs(e, noeud.options, 'bloc', [id]);
        return;
      case 'ondeMicro':
        e.ligne('OndeDuMicroHumalis()');
        this.modifieurs(e, noeud.options, 'bloc', [id]);
        return;
      case 'selecteurLangue':
        e.ligne('SelecteurLangueHumalis()');
        this.modifieurs(e, noeud.options, 'bloc', [id]);
        return;
      case 'fichier':
        return this.ecrireFichier(e, noeud, id);
      case 'verificationHumaine':
        return this.refuser(noeud.ligne, '« verification humaine » n’existe pas dans une application Apple : le contrôle anti-robots est celui d’un site');
      case 'vueDocument':
        // WKWebView sans réseau ni stockage gardé (Humalis/VueWeb.swift) : le document écrit par le programme.
        e.ligne(`VueDocumentHumalis(contenu: ${this.valeurs.enTexte(noeud.contenu)}, description: ${decrite ?? '"Aperçu"'}, scripts: ${r.scripts ? 'true' : 'false'})`);
        this.modifieurs(e, noeud.options, 'bloc', [id]);
        return;
      case 'vueWeb': {
        // WKWebView, avec le magasin de données par défaut (Humalis/VueWeb.swift) ; la page reçoit les adresses visitées.
        const suivis = this.adressesVueWeb.get(noeud.id) ?? [];
        const suivi = suivis.length > 0 ? `, quandAdresseChange: { adresse in ${suivis.map((f) => this.appel(f)).join('; ')} }` : '';
        e.ligne(`VueWebHumalis(adresse: ${this.valeurs.enTexte(noeud.contenu)}, description: ${decrite ?? '"Page web"'}${suivi})`);
        this.modifieurs(e, noeud.options, 'bloc', [id]);
        return;
      }
    }
  }

  private ecrireFichier(e: Ecrivain, noeud: Extract<NoeudVue, { type: 'widget' }>, id: string, etiquette = ''): void {
    const choix = noeud.fichier!;
    const lue = this.portee.variables.get(choix.variable);
    if (!lue) return this.refuser(noeud.ligne, `« fichier dans ${choix.variable} » : cette variable est inconnue ici`);
    const familles = `[${choix.familles.map((f) => `FamilleFichier(nom: ${chaineSwift(f.nom)}, mime: [${f.mime.map(chaineSwift).join(', ')}]${f.extensions ? `, extensions: [${f.extensions.map(chaineSwift).join(', ')}]` : ''})`).join(', ')}]`;
    const lien = `Binding(get: { ${lue.code} }, set: { ${lue.code} = $0 })`;
    e.ligne(`ChoixFichierHumalis(libelle: ${this.valeurs.enTexte(noeud.contenu)}, ${choix.plusieurs ? 'liste' : 'fichier'}: ${lien}, familles: ${familles}${choix.octets !== undefined ? `, maximum: ${choix.octets}` : ''}, apercu: ${choix.apercu}${etiquette})`);
    if (etiquette) return;
    this.modifieurs(e, noeud.options, 'bloc', [id]);
  }

  private ecrireGraphique(e: Ecrivain, noeud: Extract<NoeudVue, { type: 'graphique' }>): void {
    const proportions = noeud.proportions ? `, proportions: ${noeud.proportions[0]} / ${noeud.proportions[1]}` : '';
    e.ligne(`${this.appelGraphique(noeud, 'GraphiqueHumalis').replace(/, couleurs: \[[^\]]*\]|, proportions: \[[^\]]*\]/g, '')}${proportions}${noeud.adoucie ? ', adoucie: true' : ''})`);
    e.indenter(() => e.ligne(`.accessibilityIdentifier(${chaineSwift(noeud.id)})`));
  }

  /** L'appel d'un graphique, sans sa parenthèse finale : ses libellés, ses séries, ses couleurs et ses proportions. */
  private appelGraphique(noeud: Extract<NoeudVue, { type: 'graphique' }>, vue: string): string {
    const liste = this.valeurs.listePresente(noeud.liste);
    const de = this.valeurs.elementDe(liste.type);
    const element: Expr = { code: '$0', type: de, opt: false };
    const etiquettes = noeud.etiquette !== undefined
      ? `${liste.code}.map { ${this.valeurs.vers(this.valeurs.lireChamp(element, noeud.etiquette), TEXTE)} }`
      : noeud.etiquettes
        ? `${this.valeurs.listePresente(noeud.etiquettes).code}.map { texteDe($0) }`
        : `${liste.code}.indices.map { String($0 + 1) }`;
    const series = noeud.series.map((s) => {
      const valeurs = s.valeur !== undefined ? `${liste.code}.map { ${this.valeurs.vers(this.valeurs.lireChamp(element, s.valeur), NOMBRE)} }` : de.genre === 'nombre' ? liste.code : `${liste.code}.map { ${this.valeurs.vers(element, NOMBRE)} }`;
      const nom = s.nomLangues ? `t([${s.nomLangues.map((v) => `${chaineSwift(v.code)}: ${chaineSwift(v.texte)}`).join(', ')}])` : chaineSwift(s.nom);
      return `SerieHumalis(nom: ${nom}, valeurs: ${valeurs}${s.couleur ? `, couleur: Couleurs.${nomSwift(s.couleur)}` : ''})`;
    });
    const titre = noeud.titreLangues ? `t([${noeud.titreLangues.map((v) => `${chaineSwift(v.code)}: ${chaineSwift(v.texte)}`).join(', ')}])` : chaineSwift(noeud.titre);
    const couleurs = `, couleurs: [${noeud.series.map((s) => chaineSwift(s.couleur ?? '')).join(', ')}]`;
    return `${vue}(genre: .${noeud.genre}, titre: ${titre}, description: ${this.valeurs.enTexte(noeud.description)}, etiquettes: ${etiquettes}, series: [${series.join(', ')}]${couleurs}${noeud.devise ? `, devise: .${noeud.devise}` : ''}${noeud.proportions ? `, proportions: [${noeud.proportions[0]}, ${noeud.proportions[1]}]` : ''}`;
  }

  // ─── Les jeux (src/cibles/apple/jeux.ts) ─────────────────────────────────

  /** Une scène : SceneHumalis, et ses formes relues dans une fermeture à chaque dessin. */
  private ecrireScene(e: Ecrivain, noeud: SceneRI): void {
    this.portee.besoins.add('jeux');
    if (noeud.troisD) {
      // Une scène 3d : Metal (Humalis/Jeux3D.swift) ; ses matériaux sont relus avec ses formes.
      const materiaux = (noeud.materiaux ?? []).map((m) => `${chaineSwift(m.nom)}: Materiau3dJeu(${[
        m.couleur ? `couleur: ${this.valeurs.texte(m.couleur)}` : '',
        m.metal ? `metal: ${this.valeurs.nombre(m.metal)}` : '',
        m.rugosite ? `rugosite: ${this.valeurs.nombre(m.rugosite)}` : '',
        m.texture !== undefined ? `texture: ${chaineSwift(this.app.ressource(nomDeLaCopie(m.texture)))}` : '',
        m.relief !== undefined ? `relief: ${chaineSwift(this.app.ressource(nomDeLaCopie(m.relief)))}` : '',
        m.carteRugosite !== undefined ? `carteRugosite: ${chaineSwift(this.app.ressource(nomDeLaCopie(m.carteRugosite)))}` : '',
        m.repetition ? `repetition: ${this.valeurs.nombre(m.repetition)}` : '',
        m.lueur ? `lueur: ${this.valeurs.nombre(m.lueur)}` : '',
        m.couleurLueur ? `couleurLueur: ${this.valeurs.texte(m.couleurLueur)}` : '',
        m.transparence ? `transparence: ${this.valeurs.nombre(m.transparence)}` : '',
        m.decoupe ? 'decoupe: true' : '',
        m.vernis ? `vernis: ${this.valeurs.nombre(m.vernis)}` : '',
        m.velours ? `velours: ${this.valeurs.nombre(m.velours)}` : '',
        m.translucidite ? `translucidite: ${this.valeurs.nombre(m.translucidite)}` : '',
        m.refraction ? `refraction: ${this.valeurs.nombre(m.refraction)}` : '',
      ].filter(Boolean).join(', ')})`);
      const avecBandeau = Boolean(noeud.bandeauMesures || this.app.mesurer);
      const avecMesures = Boolean(avecBandeau || noeud.mesurer);
      const reglages3d = [
        `id: ${chaineSwift(noeud.id)}`,
        `largeur: ${noeud.largeur}`,
        `hauteur: ${noeud.hauteur}`,
        `description: ${this.valeurs.enTexte(noeud.description)}`,
        ...(noeud.fond ? [`fond: ${this.valeurs.texte(noeud.fond)}`] : []),
        ...(noeud.ciel ? ['ciel: true'] : []),
        ...(/"operation":"souris"/.test(JSON.stringify(this.ecran.gestionnaires)) ? ['capturer: true'] : []),
        ...(avecMesures ? ['mesurer: true'] : []),
        // La chaîne d'image et ses réglages (absents sans « rendu realiste »).
        ...(noeud.realiste ? [`realiste: ${this.realisteSwift(noeud.realiste)}`] : []),
        // La lumière indirecte cuite à la compilation (absente sans « lumiere indirecte »).
        ...(noeud.indirecte ? [`indirecte: ${chaineSwift(this.app.ressource(nomLumiereScene(noeud.id)))}`] : []),
        ...(noeud.indirecte?.suitLeSoleil ? ['suitSoleil: true'] : []),
        ...(noeud.corps.some((n) => (n as FormeRI).type === 'forme' && (n as FormeRI).genre === 'reflets') ? ['lieux: true'] : []),
        // Le vent de la scène (direction x, z et force).
        ...(noeud.vent ? [`vent: SIMD3<Float>(${noeud.vent.x}, ${noeud.vent.z}, ${noeud.vent.force})`] : []),
        `materiaux: { [${materiaux.length ? materiaux.join(', ') : ':'}] }`,
        // Le monde de la physique (Jolt), et sa gravité relue à chaque image.
        ...(noeud.physique ? ['physique: { MondePhysiqueHumalis() }', `gravite: { ${noeud.gravite ? this.valeurs.nombre(noeud.gravite) : '9.81'} }`] : []),
        ...(this.ecran.sequences?.length
          ? [`sequence: ${sequencesSwift(
              this.ecran.sequences,
              (v) => this.valeurs.nombre(v),
              (v) => this.valeurs.boiteJeu(this.valeurs.expr(v)),
              (v) => {
                const liste = this.valeurs.listePresente(v);
                const b = this.valeurs.boiteJeu({ code: '$0', type: this.valeurs.elementDe(liste.type), opt: false });
                return `${liste.code}.map { let b = ${b}; return SIMD3(b.x, b.y, b.z ?? 0) }`;
              },
              !/"type":"jouerSequence"/.test(JSON.stringify(this.ecran.gestionnaires)),
            )}`]
          : []),
      ];
      e.bloc(`Scene3dHumalis(${reglages3d.join(', ')}) {`, () => {
        e.ligne('var formes: [Forme3dJeu] = []');
        this.dansScene3d = true;
        try {
          this.ecrireFormes(e, noeud.corps);
        } finally {
          this.dansScene3d = false;
        }
        e.ligne('return formes');
      });
      this.ecrireParDessus(e, noeud);
      if (avecBandeau) {
        const place = placeBandeauMesures((noeud.parDessus ?? []).map((x) => x.place));
        e.indenter(() => e.ligne(`.overlay { BandeauMesuresHumalis(scene: ${chaineSwift(noeud.id)}, place: ${chaineSwift(place)}) }`));
      }
      return;
    }
    const avecBandeau = Boolean(noeud.bandeauMesures || this.app.mesurer);
    const avecMesures = Boolean(avecBandeau || noeud.mesurer);
    const touche = this.jeu.touches.get(noeud.id);
    const reglages = [
      `id: ${chaineSwift(noeud.id)}`,
      `largeur: ${noeud.largeur}`,
      `hauteur: ${noeud.hauteur}`,
      `description: ${this.valeurs.enTexte(noeud.description)}`,
      ...(noeud.fond ? [`fond: ${this.valeurs.texte(noeud.fond)}`] : []),
      ...(this.jeu.boucle ? ['boucle: true'] : []),
      ...(sceneAnimee(noeud) ? ['anime: true'] : []),
      ...(avecMesures ? ['mesurer: true'] : []),
      ...(touche ? [`touche: { ${this.appel(touche)} }`] : []),
    ];
    e.bloc(`SceneHumalis(${reglages.join(', ')}) {`, () => {
      e.ligne('var formes: [FormeJeu] = []');
      this.ecrireFormes(e, noeud.corps);
      e.ligne('return formes');
    });
    this.ecrireParDessus(e, noeud);
    if (avecBandeau) {
      const place = placeBandeauMesures((noeud.parDessus ?? []).map((x) => x.place));
      e.indenter(() => e.ligne(`.overlay { BandeauMesuresHumalis(scene: ${chaineSwift(noeud.id)}, place: ${chaineSwift(place)}) }`));
    }
  }

  /** Vrai pendant l'écriture des formes d'une scène 3d (la forme « dessus » y est une Forme3dJeu). */
  private dansScene3d = false;

  /**
   * « par-dessus la scene » : un .overlay posé sur la scène, hors de son élément d'accessibilité, avec une
   * place (PlaceHumalis) par place écrite. En bas, le premier écrit est au bord : écrit en dernier dans la pile, et lu
   * en premier par VoiceOver (accessibilitySortPriority).
   */
  private ecrireParDessus(e: Ecrivain, noeud: SceneRI): void {
    if (!noeud.parDessus?.length) return;
    const alignements: Record<PlaceEcran, string> = {
      'haut-gauche': '.topLeading', haut: '.top', 'haut-droite': '.topTrailing',
      gauche: '.leading', centre: '.center', droite: '.trailing',
      'bas-gauche': '.bottomLeading', bas: '.bottom', 'bas-droite': '.bottomTrailing',
    };
    e.indenter(() => e.bloc('.overlay {', () => {
      e.bloc(`ParDessusHumalis(scene: ${chaineSwift(noeud.id)}) {`, () => {
        for (const rangee of [PLACES_ECRAN.slice(0, 3), PLACES_ECRAN.slice(3, 6), PLACES_ECRAN.slice(6)]) {
          const milieu = rangee[0] === 'gauche';
          e.bloc(milieu ? 'RangeeHumalis(milieu: true) {' : 'RangeeHumalis {', () => {
            let vide = true;
            for (const place of rangee) {
              const entrees = noeud.parDessus!.filter((x) => x.place === place);
              if (entrees.length === 0) continue;
              vide = false;
              const enBas = place.startsWith('bas');
              e.bloc(`PlaceHumalis(alignement: ${alignements[place]}, rang: ${rangee.indexOf(place)}) {`, () => {
                const ordre = enBas ? [...entrees].reverse() : entrees;
                ordre.forEach((entree) => {
                  if (!enBas) return this.ecrireNoeud(e, entree.noeud);
                  e.bloc('Group {', () => this.ecrireNoeud(e, entree.noeud));
                  e.indenter(() => e.ligne(`.accessibilitySortPriority(${entrees.length - entrees.indexOf(entree)})`));
                });
              });
            }
            if (vide) e.ligne('Color.clear.frame(height: 0)');
          });
        }
      });
    }));
  }

  private ecrireFormes(e: Ecrivain, noeuds: NoeudVue[], cible = 'formes'): void {
    const avant = new Map(this.portee.variables);
    for (const n of noeuds) {
      this.ligne = n.ligne;
      if (n.type === 'forme') e.ligne(`${cible}.append(${this.formeSwift(n)})`);
      else if (n.type === 'condition') {
        e.ligne(`if ${this.valeurs.condition(n.test)} {`);
        e.indenter(() => this.ecrireFormes(e, n.alors, cible));
        if (n.sinon.length > 0) {
          e.ligne('} else {');
          e.indenter(() => this.ecrireFormes(e, n.sinon, cible));
        }
        e.ligne('}');
      } else if (n.type === 'repetition') {
        const liste = this.valeurs.listePresente(n.liste);
        const nom = nomSwift(n.variable);
        const type = plusPrecis(n.typeVariable, this.valeurs.elementDe(liste.type));
        const dehors = new Map(this.portee.variables);
        this.portee.variables.set(n.variable, { code: nom, type, opt: false });
        e.bloc(`for ${nom} in ${liste.code} {`, () => this.ecrireFormes(e, n.corps, cible));
        this.restaurer(dehors);
      } else if (n.type === 'locale') {
        const v = this.valeurs.expr(n.valeur, n.typeValeur.genre === 'inconnu' ? undefined : n.typeValeur);
        const nom = nomSwift(n.nom);
        e.ligne(`let ${nom} = ${v.code}`);
        this.portee.variables.set(n.nom, { code: nom, type: v.type, opt: v.opt });
      }
    }
    this.restaurer(avant);
  }

  /** Les réglages du rendu réaliste : ReglagesRealisteHumalis, dans l'ordre de Humalis/Realiste.swift. */
  private realisteSwift(r: NonNullable<SceneRI['realiste']>): string {
    return `ReglagesRealisteHumalis(${[
      r.exposition !== undefined ? `exposition: ${reelSwiftRI(r.exposition)}` : '',
      r.halo !== undefined ? `halo: ${reelSwiftRI(r.halo)}` : '',
      r.sansHalo ? 'sansHalo: true' : '',
      r.sansContact ? 'sansContact: true' : '',
      r.etalonnage ? `etalonnage: ${chaineSwift(this.app.ressource(`${nomDeLaCopie(r.etalonnage.fichier)}.hlut`))}, force: ${reelSwiftRI(r.etalonnage.force)}` : '',
    ].filter(Boolean).join(', ')})`;
  }

  /** Une forme d'une scène 3d : Forme3dJeu, ses champs dans l'ordre de Humalis/Jeux3D.swift. */
  private forme3dSwift(f: FormeRI): string {
    const n = (v: Valeur | undefined) => (v ? this.valeurs.nombre(v) : undefined);
    const genre = { vue: 'vue', poursuite: 'suit', modele: 'mod', modeles: 'mods', cube: 'cube', sphere: 'sphere', plan: 'plan', terrain: 'terrain', zone: 'zone', morceau: 'morceau', soleil: 'soleil', lumiere: 'lum', ambiante: 'amb', natif: 'natif', ciel: 'ciel', brouillard: 'brouillard', vehicule: 'veh', personnage: 'perso', navigation: 'nav', miseAuPoint: 'map' }[f.genre as string] ?? f.genre;
    const sansPlace = f.genre === 'soleil' || f.genre === 'miseAuPoint' || f.genre === 'navigation' || f.genre === 'ambiante' || f.genre === 'poursuite' || f.genre === 'ciel' || f.genre === 'brouillard' || f.genre === 'modeles' || f.genre === 'acoustique' || (f.genre === 'son' && f.suivi !== undefined);
    const champs: [string, string | undefined][] = [
      ['genre', chaineSwift(genre)],
      ['x', sansPlace ? undefined : n(f.x)],
      ['y', sansPlace ? undefined : n(f.y)],
      ['z', n(f.z)],
      ['l', n(f.largeur)],
      ['h', n(f.hauteur)],
      ['p', f.genre === 'lumiere' ? undefined : n(f.profondeur)],
      ['r', n(f.rayon)],
      ['e', n(f.echelle)],
      ['rx', n(f.rotation3?.[0])],
      ['ry', n(f.rotation3?.[1])],
      ['rz', n(f.rotation3?.[2])],
      ['couleur', f.couleur ? this.valeurs.texte(f.couleur) : undefined],
      ['materiau', f.materiau !== undefined ? chaineSwift(f.materiau) : undefined],
      ['modele', (f.genre === 'modele' || f.genre === 'vehicule' || f.genre === 'modeles') && f.fichier !== undefined ? chaineSwift(this.app.ressource(`${nomDeLaCopie(f.fichier)}.hmod`)) : undefined],
      ['animation', f.animationModele ? this.valeurs.enTexte(f.animationModele) : undefined],
      ['suivi', f.suivi ? this.valeurs.boiteJeu(this.valeurs.expr(f.suivi)) : undefined],
      ['d', n(f.distance)],
      ['champ', f.genre === 'projecteur' ? (n(f.angle) ?? '45.0') : n(f.champ)],
      ['focale', n(f.focale)],
      ['ouverture', n(f.ouverture)],
      ['cx', n(f.cible?.[0])],
      ['cy', n(f.cible?.[1])],
      ['cz', n(f.cible?.[2])],
      ['dx', n(f.direction?.[0])],
      ['dy', n(f.direction?.[1])],
      ['dz', n(f.direction?.[2])],
      ['i', n(f.intensite)],
      ['portee', f.genre === 'lumiere' ? n(f.portee) : (f.genre === 'projecteur' || f.genre === 'panneau') ? (n(f.portee) ?? '15.0') : f.genre === 'son' ? (n(f.portee) ?? 'FormulesSonHumalis.porteeDefaut') : undefined],
      ['natif', f.natif ? chaineSwift(f.natif.nom) : undefined],
      ['reglages', f.natif?.reglages.length ? `[${f.natif.reglages.map((r) => `${chaineSwift(r.nom)}: ${this.valeurs.nombre(r.valeur)}`).join(', ')}]` : undefined],
      // Le rôle dans la physique, la ligne qui reconnaît le corps, sa masse, sa matière, ses roues.
      ['ph', f.physique ? (f.physique === 'mobile' ? '1' : '0') : undefined],
      ['k', f.physique || f.genre === 'son' ? String(f.cle ?? f.ligne) : f.genre === 'dessus' ? String(f.cle ?? 0) : undefined],
      ['masse', n(f.masse)],
      ['rebond', n(f.rebond)],
      ['frottement', n(f.frottement)],
      ['roues', f.roues ? String(f.roues.nombre) : undefined],
      ['rayonRoues', f.roues ? n(f.roues.rayon) : undefined],
      ['st', f.sansTraverser ? 'true' : undefined],
      ['ombres', f.ombres ? 'true' : undefined],
      ['porteeOmbres', n(f.porteeOmbres)],
      ['sansOmbre', f.sansOmbre ? 'true' : undefined],
      ['feuillage', f.feuillage ? 'true' : undefined],
      ['heure', n(f.heure)],
      ['nuages', n(f.nuages)],
      ['cielImage', f.genre === 'ciel' && f.fichier !== undefined ? chaineSwift(this.app.ressource(`${nomDeLaCopie(f.fichier)}.hciel`)) : undefined],
      ['debut', n(f.debut)],
      ['fin', n(f.fin)],
      ['fondu', n(f.fonduAnimation)],
      ['melange1', f.melangeAnimation ? this.valeurs.enTexte(f.melangeAnimation.premiere) : undefined],
      ['melange2', f.melangeAnimation ? this.valeurs.enTexte(f.melangeAnimation.seconde) : undefined],
      ['melangeFacteur', f.melangeAnimation ? n(f.melangeAnimation.facteur) : undefined],
      ['sansBoucle', f.sansBoucle ? 'true' : undefined],
      ['vitesseAnim', n(f.vitesseAnimation)],
      ['terrain', f.genre === 'terrain' && f.fichier !== undefined ? chaineSwift(this.app.ressource(`${nomDeLaCopie(f.fichier)}.hterr`)) : undefined],
      ['terrainFichier', f.genre === 'terrain' && f.fichier !== undefined ? chaineSwift(f.fichier) : undefined],
      ['materiauPente', f.materiauPente !== undefined ? chaineSwift(f.materiauPente) : undefined],
      ['modeleLointain', (f.genre === 'modele' || f.genre === 'modeles') && f.modeleLointain !== undefined ? chaineSwift(this.app.ressource(`${nomDeLaCopie(f.modeleLointain)}.hmod`)) : undefined],
      ['distanceLointain', n(f.distanceLointain)],
      ['porteeInstances', f.genre === 'modeles' ? n(f.portee) : undefined],
      // Le son 3d (Humalis/Son3D.swift).
      ['son', f.genre === 'son' && f.fichier !== undefined ? chaineSwift(this.app.ressource(f.fichier)) : undefined],
      ['volume', f.genre === 'son' ? n(f.volume) : undefined],
      ['ambiance', f.genre === 'acoustique' && f.ambiance !== undefined ? chaineSwift(f.ambiance) : undefined],
      ['reverberation', f.genre === 'acoustique' ? n(f.reverberation) : undefined],
      ['murs', f.genre === 'acoustique' && f.mursEtouffent ? 'true' : undefined],
      ['nomZone', (f.genre === 'zone' || f.genre === 'morceau') && f.nomZone !== undefined ? chaineSwift(f.nomZone) : undefined],
      ['morceau', f.genre === 'morceau' && f.fichier !== undefined ? chaineSwift(this.app.ressource(nomDeLaCopie(f.fichier))) : undefined],
      ['toujours', f.genre === 'morceau' && f.toujours ? 'true' : undefined],
      // La carte navigable de la scène (sur la ligne « navigation ») ou d'un morceau.
      ['navigation', f.carteNavigation !== undefined ? chaineSwift(this.app.ressource(f.carteNavigation)) : undefined],
      ['ancre', f.ancre !== undefined ? chaineSwift(f.ancre) : undefined],
    ];
    if (f.genre === 'dessus') champs.push(['hauteurVue', n(f.distance)]);
    if (f.genre === 'miseAuPoint') champs.push(['flou', n(f.flou)]);
    if (f.genre === 'eau') champs.push(['vagues', n(f.vagues)]);
    if (f.genre === 'brouillard' && f.rayons) champs.push(['rayons', 'true']);
    if (f.genre === 'zone' && f.corps) {
      const eZone = new Ecrivain();
      this.ecrireFormes(eZone, f.corps, 'formesZone');
      const bloc = `{ () -> [Forme3dJeu] in var formesZone: [Forme3dJeu] = []; ${eZone.texte().trim().replace(/\n+/g, '; ')}; return formesZone }`;
      champs.push(['corpsZone', bloc]);
    }
    if (f.genre === 'modeles' && f.sourceInstances) {
      const liste = this.valeurs.listePresente(f.sourceInstances);
      const de = this.valeurs.elementDe(liste.type);
      let lecteur: string;
      if (de.genre === 'fiche') {
        const a = (nom: string) => de.champs.some((c) => c.nom === nom);
        const lire = (nom: string, defaut: string) =>
          a(nom) ? `Float(${this.valeurs.vers(this.valeurs.lireChamp({ code: '_f', type: de, opt: false }, nom), NOMBRE)})` : defaut;
        const ry = a('ry') ? lire('ry', '0.0') : lire('rotation', '0.0');
        lecteur = `{ _i in let _f = _inst[_i]; return Instance3dDonnee(x: ${lire('x', '0.0')}, y: ${lire('y', '0.0')}, z: ${lire('z', '0.0')}, rx: ${lire('rx', '0.0')}, ry: ${ry}, rz: ${lire('rz', '0.0')}, e: ${lire('echelle', '1.0')}) }`;
      } else {
        lecteur = `{ _i in instance3dDepuisValeur(_inst[_i]) }`;
      }
      champs.push(['nbInstances', '_inst.count'], ['lireInstance', lecteur]);
      return `{ let _inst = ${liste.code}; return Forme3dJeu(${champs.filter(([, v]) => v !== undefined).map(([k, v]) => `${k}: ${v}`).join(', ')}) }()`;
    }
    return `Forme3dJeu(${champs.filter(([, v]) => v !== undefined).map(([k, v]) => `${k}: ${v}`).join(', ')})`;
  }

  private formeSwift(f: FormeRI): string {
    if (GENRES_3D.has(f.genre) || (f.genre === 'dessus' && this.dansScene3d)) return this.forme3dSwift(f);
    // La vue de dessus d'une scène 2d : son rang dans q.
    if (f.genre === 'dessus') return `FormeJeu(genre: "d", q: ${f.cle ?? 0})`;
    const n = (v: Valeur) => this.valeurs.nombre(v);
    if (f.genre === 'camera') {
      return `FormeJeu(genre: "k", l: ${n(f.mondeLargeur!)}, h: ${n(f.mondeHauteur!)}, suivi: ${this.valeurs.boiteJeu(this.valeurs.expr(f.suivi!))}${f.zoom ? `, z: ${n(f.zoom)}` : ''})`;
    }
    if (f.genre === 'tuiles') return `FormeJeu(genre: "u", x: ${n(f.x)}, y: ${n(f.y)}, carte: ${chaineSwift(f.fichier ?? '')})`;
    const genres: Partial<Record<FormeRI['genre'], string>> = { rectangle: 'r', cercle: 'c', ligne: 'l', image: 'i', texte: 't', camera: 'k', tuiles: 'u', animation: 'a', particules: 'p' };
    const champs: string[] = [`genre: ${chaineSwift(genres[f.genre] ?? 'r')}`, `x: ${n(f.x)}`, `y: ${n(f.y)}`];
    if (f.largeur) champs.push(`l: ${n(f.largeur)}`);
    if (f.hauteur) champs.push(`h: ${n(f.hauteur)}`);
    if (f.rayon) champs.push(`r: ${n(f.rayon)}`);
    if (f.x2) champs.push(`x2: ${n(f.x2)}`);
    if (f.y2) champs.push(`y2: ${n(f.y2)}`);
    if (f.genre === 'texte' && f.contenu) champs.push(`texte: ${this.valeurs.enTexte(f.contenu)}`, `taille: ${f.taille ?? 20}`);
    if (f.genre === 'image' || f.genre === 'animation') champs.push(`source: ${f.locale !== undefined ? `.locale(${chaineSwift(this.app.ressource(nomDeLaCopie(f.locale)))})` : `.adresse(${f.contenu ? this.valeurs.enTexte(f.contenu) : '""'})`}`);
    if (f.couleur) champs.push(`couleur: ${this.valeurs.texte(f.couleur)}`);
    if (f.rotation) champs.push(`angle: ${n(f.rotation)}`);
    if (f.opacite) champs.push(`opacite: ${n(f.opacite)}`);
    if (f.case) champs.push(`kase: ${n(f.case.numero)}`, `total: ${f.case.total}`);
    // L'ordre des champs suit celui de FormeJeu (Humalis/Jeux.swift).
    if (f.cases) champs.push(`ka: ${n(f.cases.debut)}`, `kb: ${n(f.cases.fin)}`, `vitesse: ${n(f.cases.vitesse)}`);
    if (f.nombre) champs.push(`nombre: ${n(f.nombre)}`);
    if (f.duree) champs.push(`duree: ${n(f.duree)}`);
    if (f.source !== undefined) champs.push(`q: ${f.source}`);
    return `FormeJeu(${champs.join(', ')})`;
  }

  /** Les sons d'un jeu : le fichier recopié dans l'application (ses actions le demandent ici). */
  ressource(chemin: string): string {
    return this.app.ressource(nomDeLaCopie(chemin));
  }

  private ecrireCarte(e: Ecrivain, noeud: Extract<NoeudVue, { type: 'carte' }>): void {
    if (noeud.tuiles) this.app.avertir(noeud.ligne, "sur la cible Apple, une carte utilise toujours Plans d'Apple : le fournisseur de tuiles choisi est ignoré.");
    const centre = noeud.latitude && noeud.longitude ? `, latitude: ${this.valeurs.nombre(noeud.latitude)}, longitude: ${this.valeurs.nombre(noeud.longitude)}` : '';
    const zoom = noeud.zoom ? `, zoom: ${this.valeurs.nombre(noeud.zoom)}` : '';
    e.bloc(`CarteHumalis(nom: ${this.valeurs.enTexte(noeud.nom)}${centre}${zoom}) {`, () => this.ecrireMarqueurs(e, noeud.corps));
    e.indenter(() => e.ligne(`.accessibilityIdentifier(${chaineSwift(noeud.id)})`));
  }

  private ecrireMarqueurs(e: Ecrivain, noeuds: NoeudVue[]): void {
    for (const n of noeuds) {
      this.ligne = n.ligne;
      if (n.type === 'marqueur') {
        const adresse = n.adresse ? ` + " — " + ${this.valeurs.enTexte(n.adresse)}` : '';
        e.ligne(`Marker(${this.valeurs.enTexte(n.nom)}${adresse}, coordinate: CLLocationCoordinate2D(latitude: ${this.valeurs.nombre(n.latitude)}, longitude: ${this.valeurs.nombre(n.longitude)}))`);
      } else if (n.type === 'condition') {
        e.ligne(`if ${this.valeurs.condition(n.test)} {`);
        e.indenter(() => this.ecrireMarqueurs(e, n.alors));
        if (n.sinon.length > 0) {
          e.ligne('} else {');
          e.indenter(() => this.ecrireMarqueurs(e, n.sinon));
        }
        e.ligne('}');
      } else if (n.type === 'repetition') {
        const liste = this.valeurs.listePresente(n.liste);
        const nom = nomSwift(n.variable);
        const type = plusPrecis(n.typeVariable, this.valeurs.elementDe(liste.type));
        const avant = new Map(this.portee.variables);
        this.portee.variables.set(n.variable, { code: nom, type, opt: false });
        e.bloc(`ForEach(Array(${liste.code}.enumerated()), id: \\.offset) { _, ${nom} in`, () => this.ecrireMarqueurs(e, n.corps));
        this.restaurer(avant);
      }
    }
  }
}

/** Les variables qui reçoivent un fichier (« fichier "…" dans photo »). */
function variablesDeFichier(noeuds: NoeudVue[]): Set<string> {
  const noms = new Set<string>();
  const voir = (liste: NoeudVue[]) => {
    for (const n of liste) {
      if (n.type === 'widget' && n.fichier) noms.add(n.fichier.variable);
      if (n.type === 'condition') {
        voir(n.alors);
        voir(n.sinon);
      } else if ('corps' in n && Array.isArray(n.corps)) voir(n.corps as NoeudVue[]);
    }
  };
  voir(noeuds);
  return noms;
}

/** Les tests Swift, dans l'ordre des messages de `verificationsDuChamp`. */
function testsDuChamp(v: string, saisie: Saisie | undefined): string[] {
  const sorte = saisie?.sorte ?? 'texte';
  const vide = `estVideHumalis(${v})`;
  const tests: string[] = [];
  if (saisie?.obligatoire) {
    if (sorte === 'case') tests.push(`!${v}`);
    else if (sorte === 'choix' || sorte === 'liste') tests.push(`${v}.isEmpty`);
    else tests.push(vide);
  }
  const forme = (motif: string) => tests.push(`!${vide} && !correspondHumalis(${v}, ${chaineSwift(motif)})`);
  switch (sorte) {
    case 'email':
      forme('^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$');
      break;
    case 'date':
      forme('^\\d{4}-\\d{2}-\\d{2}$');
      break;
    case 'heure':
      forme('^\\d{2}:\\d{2}$');
      break;
    case 'adresseWeb':
      forme('^https?://\\S+$');
      break;
    case 'nombre':
      tests.push(`!${vide} && !estUnNombre(${v})`);
      if (saisie?.minimum !== undefined) tests.push(`!${vide} && nombreDe(${v}) < ${saisie.minimum}`);
      if (saisie?.maximum !== undefined) tests.push(`!${vide} && nombreDe(${v}) > ${saisie.maximum}`);
      break;
  }
  return tests;
}

/** Un nombre écrit, en Double Swift (« 0.6 », « 1.0 »). */
function reelSwiftRI(n: number): string {
  return Number.isInteger(n) ? `${n}.0` : String(n);
}

/** Une partie d'une suite « do { … } catch { … } » : sa ligne, puis son contenu décalé (l'accolade se ferme à la main). */
function suite(e: Ecrivain, ligne: string, contenu: () => void): void {
  e.ligne(ligne);
  e.indenter(contenu);
}

/** Les minuteries posées par « quand la page se charge » : un planificateur par chargement. */
const planificateursDuDepart = (code: string): string[] => [...new Set([...code.matchAll(/\b(planificateurDepart\d*)\./g)].map((m) => m[1]!))];
