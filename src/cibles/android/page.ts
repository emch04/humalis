/**
 * Une page Humalis (ou un composant) devient une fonction `@Composable` :
 * ses variables sont des états Compose, ses événements des fonctions
 * `suspend`, et ce qu'elle affiche des éléments Material 3.
 */
import { actionsDeLaLigne } from '../commun/actions-de-ligne.js';
import { enCommentaire } from '../commun/commentaire.js';
import { contenuDeLAppel } from '../commun/composants-dessines.js';
import type { ConditionsRecues, CssExact, ResolutionPage } from '../commun/css-exact.js';
import { champsSecrets, litUnSecret } from '../commun/secrets-lus.js';
import { copieReservee, nomsSecrets } from '../commun/copie-reservee.js';
import { recoitUneSuite } from '../commun/suites-recues.js';
import { dicte } from '../commun/dictee-web.js';
import { reglablesDeLaLigne } from '../commun/largeur-native.js';
import { enregistreSansFenetre } from '../commun/enregistrement-web.js';
import { parleEnDirect } from '../commun/voix-web.js';
import { codeDuChoix, iconesDuChoix } from '../commun/icone-choix.js';
import { versUneEntree } from '../commun/entrees.js';
import { champsAffiches, contientUnChamp } from '../commun/champs-affiches.js';
import { contientEssai } from '../../ri/actions.js';
import { styleSelon } from './css.js';
import { CAS_PAR_PROPRIETE, CHOIX_PAR_PROPRIETE, refusStyleConditionnel, seExcluent, tropDeStyles, type ClassesSi } from '../commun/styles-conditionnels.js';
import { contientZoneDefilante, defilementDe } from '../commun/fil.js';
import { nomsChanges } from '../../ri/actions.js';
import type { FonctionsConnues } from '../commun/entiers-natifs.js';
import { nomLumiereScene } from '../../ri/lumiere/hlum.js';
import { simplifier } from '../../analyse/elements.js';
import { lireCible } from '../../analyse/navigation.js';
import { boutonDuBloc, sansBoutonDuBloc } from '../commun/bloc-cliquable.js';
import { libellesEnLangues, messageEnLangues, verificationsDuChamp } from '../../i18n/messages.js';
import { nomDeLaCopie } from '../../ri/medias.js';
import { sceneAnimee } from '../commun/jeux-web.js';
import { GENRES_3D } from '../../analyse/jeux3d.js';
import type { FormeRI, SceneRI } from '../../ri/jeux.js';
import { PLACES_ECRAN, type PlaceEcran } from '../../parser/ast-jeux.js';
import { placeBandeauMesures } from '../commun/mesures-scene.js';
import type { Reglages, Action, ArgumentsPage, Ecran, Gestionnaire, NoeudVue, Option, Saisie, Valeur } from '../../ri/types.js';
import { EcrivainActions, type HoteActions } from './actions.js';
import { sequencesKotlin } from './sequence.js';
import { EcrivainKotlin } from './ecrivain.js';
import { chaineKotlin, cleJson, messageKotlin, nomComposant, nomKotlin } from './noms.js';
import type { CssAndroid, StyleCompose } from './css.js';
import { EcrivainDessin, type DemandeDessinKt, type HoteDessin, type PartiesDuChamp } from './page-dessinee.js';
import { modificateurs, styleTexte, type SorteVue } from './styles.js';
import { etatsPartages, nomEtatRequete, Valeurs, type Portee } from './valeurs.js';
import { utiliseTableaux } from '../commun/tableaux-js.js';
import { convertirKt, parametreKt, type VueNatifKt } from './natifs.js';
import { nomStyleNatif } from '../commun/styles-natifs.js';

/** Les saisies d'une ligne : la touche d'envoi du clavier y envoie le formulaire. */
const UNE_LIGNE = new Set(['texte', 'email', 'telephone', 'nombre', 'date', 'heure', 'motDePasse', 'adresseWeb']);

/** Ce que toutes les pages partagent. */
export interface ContexteAndroid {
  /** « relire la page » est employée : chaque chargement sait se refaire (src/cibles/commun/relecture.ts). */
  seRelit?: boolean;
  /** Les pages où mène la navigation commune (entrees.ts) : un lien sans argument vers l'une d'elles remplace la page ouverte. */
  entrees?: Set<string>;
  paquet: string;
  /** Pour chaque page : la fonction qui donne sa route, et ce qu'elle attend. */
  pages: Map<string, { parametres: string[]; filtres: { nom: string; nombre?: boolean }[] }>;
  /** Option « --mesurer » : active le bandeau et les compteurs sur toutes les scènes. */
  mesurer?: boolean;
  /** La route d'une page, avec ses paramètres déjà écrits en Kotlin. */
  route(page: string, parametres: string[], filtres: string[]): string;
  partages: Map<string, string>;
  /** Les variables partagées « avec hors ligne ». */
  partagesHorsLigne: Set<string>;
  /** « memorisee en secret ». */
  partagesSecrets?: Set<string>;
  fonctions: FonctionsConnues;
  composants: Map<string, { nom: string; type: unknown }[]>;
  /** Les modules JavaScript sans vue Kotlin : refusés une fois par la vérification du projet. */
  composantsExternes: Set<string>;
  /** Les vues Kotlin écrites à la main (« sur android "Carte.kt" »), lues dans leur fichier. */
  natifs?: Map<string, VueNatifKt>;
  /** Les styles écrits en Kotlin (« utiliser style "android.kt" sur android ») : Carte → « carte » (fun Modifier.carte()). */
  stylesNatifs?: Map<string, string>;
  /** Le CSS du projet : le commun, puis « sur application », puis « sur android ». */
  css: CssAndroid;
  /** « "fil" est remonte », « aller en bas de "fil" » : chaque fil nommé dit où en est la personne. */
  filsSuivis?: boolean;
  /** Les couleurs du thème que prennent les actions en glissant. */
  couleursActions?: ('rouge' | 'marque')[];
  /** La clé sous laquelle une variable « avec memorisee » est gardée. */
  cle: string;
  /** Un fichier image recopié dans l'application : son nom dans assets/. */
  ressource(chemin: string): string;
  /** « largeur etroite » du thème : la largeur maximale d'une page, en dp. */
  largeur?: number;
  /** « langues : » : les codes des langues du site, la langue de base en premier. */
  langues?: string[];
  /** Les icônes employées, dessinées dans Icones.kt. */
  icones: Set<string>;
  refuser(ligne: number, message: string): void;
  /** Une erreur dite telle quelle (le message est complet). */
  erreur(ligne: number, message: string): void;
  avertir(ligne: number, message: string): void;
  /** Les pages « dessinee pour » : leur CSS, les icônes que le projet dessine, et les composants à écrire pour un appel. */
  dessin?: { css: CssExact; icones: ReadonlySet<string>; demandes: DemandeDessinKt[] };
}

/** Un événement écrit comme une fonction de la page ; dans une boucle, il reçoit les variables de la boucle. */
interface Fonction {
  nom: string;
  parametres: string[];
  gestionnaire: Gestionnaire;
}

interface Champ {
  id: string;
  variable: string;
  /** Dans un « pour chaque » : le nom de ses valeurs, une par ligne (ChampsDeLignes) ; `variable` y lit celle de la ligne. */
  lignes?: string;
  libelle: string;
  /** Le libellé dans chaque langue du site. */
  libelles: Map<string, string>;
  saisie?: Saisie;
  sorte?: 'nombre' | 'case';
}

const majuscule = (mot: string) => mot.charAt(0).toUpperCase() + mot.slice(1);
const sansGenre = (id: string) => id.replace(/^(titre|texte|image|bouton|lien|champ)_/, '');
const nombreKt = (n: number) => (Number.isInteger(n) ? `${n}.0` : String(n));

export class GenerateurPage implements HoteActions {
  readonly page = true;
  readonly valeurs: Valeurs;
  readonly clesChamps = new Map<string, string>();
  private readonly portee: Portee;
  private readonly actions: EcrivainActions;
  private ligneCourante: number;
  private readonly noms = new Set<string>();
  private readonly fonctions: Fonction[] = [];
  private readonly clics = new Map<string, Fonction[]>();
  /** « quand l'utilisateur survole … » : par élément, ses fonctions ; l'élément est entouré d'une boîte qui écoute. */
  private readonly survols = new Map<string, Fonction[]>();
  private readonly changements = new Map<string, Fonction[]>();
  private readonly survolsEcrits = new Set<string>();
  private readonly soumissions = new Map<string, Fonction>();
  /** « colle un fichier dans "x" » : la fonction du champ. */
  private readonly collages = new Map<string, Fonction>();
  private readonly saisiesSuivies = new Map<string, { fonction: Fonction; pause?: number }[]>();
  private readonly basDesBlocs = new Map<string, Fonction>();
  /** « glisse vers … sur "x" » : la fonction de chaque sens, par bloc. */
  private readonly gestes = new Map<string, Partial<Record<'gauche' | 'droite' | 'haut' | 'bas', Fonction>>>();
  /** « la vue web "x" change d'adresse » : pour chaque vue web, les fonctions qui reçoivent la nouvelle adresse. */
  private readonly adressesVueWeb = new Map<string, Fonction[]>();
  private readonly chargements: Gestionnaire[] = [];
  /** « a chaque image » (sa fonction, sa condition), et une fonction par scène qu'on touche. */
  /** « quand un evenement "…" arrive » : l'événement et sa fonction (Salons.kt). */
  private readonly ecoutesSalon: { evenement: string; fonction: Fonction }[] = [];
  /** « quand la fenetre "…" se ferme » : l'identifiant de la fenêtre, et la fonction appelée à chaque fermeture. */
  private readonly fermetures: { id: string; fonction: Fonction }[] = [];
  private readonly jeu: { boucle?: { fonction: Fonction; tantQue?: import('../../ri/types.js').Test }; touches: Map<string, Fonction> } = { touches: new Map() };
  private readonly champs: Champ[] = [];
  /** Les boucles qui contiennent un champ : leur suivi des lignes (LignesHumalis), et l'identité de la ligne dans le code produit. */
  private readonly bouclesAChamps = new Map<NoeudVue, { suivi: string; cle: string }>();
  /** L'identité de la ligne autour de ce qui s'écrit. */
  private ligneIci?: string;
  private readonly formulaireDe = new Map<string, string>();
  private readonly champsDuFormulaire = new Map<string, string[]>();
  private readonly visibilites = new Map<string, boolean>();
  private readonly textesChanges = new Map<string, string>();
  private readonly fenetres = new Set<string>();
  /** « appuie sur "controle+k" » et « avec raccourci » : les touches écoutées par la page, et ce qu'elles lancent. */
  private readonly raccourcis: { touches: string; action: () => string; apresSaisie?: boolean }[] = [];
  private readonly foyersChamps = new Map<string, string>();
  /** Vrai pendant l'écriture d'une ligne qui glisse : ses « action en glissant » n'y sont pas des boutons. */
  private dansGlisser = false;
  /** La prochaine boucle écrite est dans une liste : la puce de chaque ligne, selon sa place (zéro pour la première). */
  private puceDesLignes?: (depuisZero: string) => string;
  /** « quand l'ordre de taches change : », par variable de liste. */
  private readonly ordres = new Map<string, Fonction>();
  /** « avec ancre "desserts" » : les endroits de la page où un lien peut mener. */
  private readonly ancres = new Set<string>();
  /** Vrai à l'intérieur d'une ligne : un bloc y garde la largeur de son contenu. */
  private dansLigne = false;

  constructor(
    private readonly ecran: Ecran,
    private readonly app: ContexteAndroid,
    private readonly parametres?: { nom: string }[],
    private readonly nomFonction?: string,
    /** Un composant dessiné pour un appel : les styles de cet endroit, et la page où il est. */
    private readonly place?: { exact: ResolutionPage; page: string; recues: ConditionsRecues },
  ) {
    this.ligneCourante = ecran.ligne;
    this.portee = {
      variables: new Map(),
      champs: new Map(),
      fonctions: app.fonctions,
      etatsRequetes: new Set(ecran.etatsRequetes ?? []),
      horsLigne: new Set([...ecran.etat.filter((x) => x.horsLigne).map((x) => x.nom), ...app.partagesHorsLigne]),
    };
    this.valeurs = new Valeurs(this.portee, (quoi) => this.refuser(`${quoi} ne se traduit pas en Kotlin`));
    this.valeurs.affichage = true;
    this.actions = new EcrivainActions(this);
  }

  /** Écrit une action, et dit si une valeur peut s'y refuser hors d'« essayer » : l'erreur s'affiche alors en message (« actionHumalis »). */
  private refuseDans(ecrire: () => void): boolean {
    const avant = this.valeurs.refus;
    this.valeurs.affichage = false;
    try { ecrire(); } finally { this.valeurs.affichage = true; }
    return this.valeurs.refus > avant;
  }
  /** Les lignes d'une fonction, dans « actionHumalis » s'il le faut. */
  private protegees(lignes: string[], refuse: boolean): string[] {
    return refuse ? ['    actionHumalis {', ...lignes.map((l) => (l ? `    ${l}` : l)), '    }'] : lignes;
  }

  /** « copier … » d'un mot de passe tapé ou d'une variable gardée en secret : la copie ne traîne pas. */
  copieReservee(valeur: Valeur): boolean {
    return copieReservee(valeur, new Set([...nomsSecrets(this.ecran.etat), ...(this.app.partagesSecrets ?? [])]), (this.secrets ??= champsSecrets(this.ecran.vue)));
  }

  refuser(message: string): void {
    this.app.refuser(this.ligneCourante, message);
  }

  private nomUnique(base: string): string {
    let nom = base;
    for (let i = 2; this.noms.has(nom) || [...this.portee.variables.values()].includes(nom); i++) nom = `${base}${i}`;
    this.noms.add(nom);
    return nom;
  }

  // ─── HoteActions ─────────────────────────────────────────────────────────

  visibilite(id: string): string {
    return `visible${majuscule(nomKotlin(sansGenre(id) || id))}`;
  }

  texteChange(id: string): string {
    let nom = this.textesChanges.get(id);
    if (!nom) {
      nom = this.nomUnique(`texte${majuscule(nomKotlin(sansGenre(id) || id))}`);
      this.textesChanges.set(id, nom);
    }
    return nom;
  }

  route(page: string, args?: ArgumentsPage): string | undefined {
    const cible = this.app.pages.get(page);
    if (!cible) return undefined;
    const lire = (nom: string) => {
      const donne = args?.find((a) => a.nom === nom);
      return donne ? this.valeurs.t(donne.valeur) : '""';
    };
    return this.app.route(page, cible.parametres.map(lire), cible.filtres.map((f) => lire(f.nom)));
  }

  // ─── Les pages « dessinee pour » (page-dessinee.ts) ───────────────────────

  private dessin?: EcrivainDessin;
  /** Vrai pendant l'écriture d'un élément qui garde l'allure d'Android. */
  private horsDessin = false;
  /** Le bouton que le CSS dessine pour le choix de fichier en cours d'écriture. */
  private boutonDeFichier?: string;
  /** Le menu d'options écrit juste après l'élément qui s'écrit. */
  private options?: Extract<NoeudVue, { type: 'bloc' }>;
  private get dessine(): boolean { return this.dessin !== undefined && !this.horsDessin; }

  private hoteDessin(exact: ResolutionPage): HoteDessin {
    const { css, icones, demandes } = this.app.dessin!;
    const page = this.place?.page ?? this.ecran.nom;
    return {
      valeurs: this.valeurs, css, exact, icones,
      employer: (icone) => { this.app.icones.add(icone); },
      corps: (e, noeuds) => this.ecrireCorps(e, noeuds),
      ordinaire: (e, n) => {
        const avant = this.horsDessin;
        this.horsDessin = true;
        try { this.ecrireNoeud(e, n); } finally { this.horsDessin = avant; }
      },
      demander: (appel, composant, recues) => {
        const vue = contenuDeLAppel(appel, composant);
        // Le même appel, écrit deux fois : la même fonction.
        const lue = demandes.find((d) => d.vue === vue && d.exact === exact);
        if (lue) return lue.fonction;
        const fonction = `${nomComposant(composant.nom)}Dessine${demandes.length + 1}`;
        demandes.push({ composant, vue, exact, fonction, page, recues });
        return fonction;
      },
      avecVariables: (variables, faire) => {
        const avant = variables.map(([nom]) => [nom, this.portee.variables.get(nom)] as const);
        for (const [nom, lue] of variables) this.portee.variables.set(nom, lue);
        try { faire(); } finally { for (const [nom, lue] of avant) if (lue === undefined) this.portee.variables.delete(nom); else this.portee.variables.set(nom, lue); }
      },
      avertir: (message, ligne) => this.app.avertir(ligne, message),
      nomUnique: (base) => this.nomUnique(base),
      fichier: (e, n, bouton) => {
        const avant = this.horsDessin;
        this.horsDessin = true;
        this.boutonDeFichier = bouton;
        try { this.ecrireNoeud(e, n); } finally { this.horsDessin = avant; this.boutonDeFichier = undefined; }
      },
      texteDe: (n) => this.texteDe(n),
      allureDuSysteme: css.allureDuSysteme,
      auClic: (id) => this.auClic(id),
      survol: (id) => { const f = this.survols.get(id); return f?.length ? `portee.launch { ${f.map((x) => this.appelFonction(x)).join('; ')} }` : undefined; },
      actionDuBouton: (n) => this.actionDuBouton(n),
      actionDuLien: (n) => this.actionDuLien(n),
      estOuverte: (n) => {
        const cible = n.cible ? lireCible(n.cible).page : undefined;
        if (cible === undefined) return undefined;
        const parente = JSON.stringify(this.ecran.vue).includes('"type":"sousPage"');
        // Une page parente ne sait qu'à l'écran laquelle de ses sous-pages est ouverte.
        return parente || this.ecran.parent !== undefined ? `nav.currentBackStackEntry?.destination?.route?.substringBefore('?')?.substringBefore("/{") == (${this.route(cible) ?? '""'}).substringBefore('?')` : cible === page ? 'true' : undefined;
      },
      image: (n) => this.sourceDImage(n),
      invalide: n => '(' + testsDuChamp(this.portee.champs.get(n.id)!.variable, n.saisie).join(' || ') + ')',
      champ: (e, n) => this.champDessine(e, n),
      envoiDuChamp: (n) => this.envoiDuChamp(n),
      collageDuChamp: (n) => this.collageDuChamp(n),
      graphique: (n) => this.graphiqueDessine(n),
      tableauDeDonnees: (n) => this.tableauDeDonnees(n),
      options: (noeuds) => this.actionsSysteme(noeuds),
      ancre: (nom) => this.ancre(nom),
      gestes: (id) => {
        const gestes = id !== undefined ? this.gestes.get(id) : undefined;
        const sens = (['gauche', 'droite', 'haut', 'bas'] as const).filter((s) => gestes?.[s]);
        return sens.length ? `.gesteHumalis(${sens.map((s) => `${s} = { portee.launch { ${this.appelFonction(gestes![s]!)} } }`).join(', ')})` : '';
      },
      basDuBloc: (e, id) => this.ecrireBasDuBloc(e, id),
      dansUneLigneQuiGlisse: () => this.dansGlisser,
      aUnBas: (id) => id !== undefined && this.basDesBlocs.has(id),
      fil: (id) => (id !== undefined && this.app.filsSuivis ? `FilsHumalis.fil(${chaineKotlin(id)})` : undefined),
      visibilite: (id) => this.visibilite(id),
      description: (n) => (n.reglages?.description !== undefined || n.reglages?.descriptionValeur ? this.decrite(n.reglages) : undefined),
      enLangues: (texte, versions) => this.enLangues(texte, versions),
      message: (fr) => this.fixe(fr),
      variable: (nom) => this.portee.variables.get(nom),
    };
  }

  // ─── Le recensement ──────────────────────────────────────────────────────

  private declarerVariables(): void {
    const v = this.portee.variables;
    if (this.app.langues) v.set('langue', 'Langues.code');
    for (const [nom, code] of this.app.partages) v.set(nom, code);
    for (const p of this.parametres ?? []) v.set(p.nom, nomKotlin(p.nom));
    for (const p of this.ecran.parametresAdresse ?? []) v.set(p, nomKotlin(p));
    for (const f of this.ecran.filtres ?? []) v.set(f.nom, nomKotlin(f.nom));
    for (const e of this.ecran.etat) v.set(e.nom, nomKotlin(e.nom));
    // Un calcul qui rend un tableau est un état de la page (calculé à part) ; les autres calculs, des fonctions.
    const tableaux = this.calculsDeTableaux();
    for (const c of this.ecran.calculs) v.set(c.nom, tableaux.get(c.nom) === 'fond' ? nomKotlin(c.nom) : `${nomKotlin(c.nom)}()`);
    for (const nom of v.values()) this.noms.add(nom.replace(/\(\)$/, ''));
  }

  /** Les champs, les formulaires et les événements, avant d'écrire quoi que ce soit. */
  private recenser(noeuds: NoeudVue[], boucles: string[], formulaire?: string): void {
    for (const noeud of noeuds) {
      this.ligneCourante = noeud.ligne;
      switch (noeud.type) {
        case 'element':
          if (noeud.ancre !== undefined) this.ancres.add(noeud.ancre);
          if (noeud.genre === 'champ') this.recenserChamp(noeud, formulaire, [...boucles].reverse().find((b) => b.startsWith('cle_ligne_')));
          // « bouton … avec raccourci "controle+s" » fait comme un clic ; « champ … avec raccourci "controle+k" » lui donne le focus.
          if (noeud.raccourci !== undefined && boucles.length === 0) {
            const id = noeud.id;
            if (noeud.genre === 'champ') {
              const foyer = this.nomUnique(`foyer${majuscule(nomKotlin(sansGenre(id) || 'champ'))}`);
              this.foyersChamps.set(id, foyer);
              const t = noeud.raccourci.toLowerCase();
              const apresSaisie = !t.includes('controle') && !t.includes('alt') && t !== 'echap' && !/^f\d+$/.test(t);
              this.raccourcis.push({ touches: noeud.raccourci, apresSaisie, action: () => `try { ${foyer}.requestFocus() } catch (_: IllegalStateException) { }` });
            } else {
              this.raccourcis.push({
                touches: noeud.raccourci,
                action: () => (noeud.genre === 'lien' ? (this.actionDuLien(noeud) ?? '') : (this.clics.get(id) ?? []).map((f) => this.appelFonction(f)).join('; ')),
              });
            }
          }
          if (formulaire !== undefined && (noeud.genre === 'champ' || noeud.genre === 'bouton')) this.formulaireDe.set(noeud.id, formulaire);
          break;
        case 'formulaire':
          this.champsDuFormulaire.set(noeud.id, []);
          this.recenser(noeud.corps, boucles, noeud.id);
          break;
        case 'bloc':
          if (noeud.ancre !== undefined) this.ancres.add(noeud.ancre);
          this.recenser(noeud.corps, boucles, formulaire);
          break;
        case 'fenetre':
          this.fenetres.add(noeud.id);
          this.visibilites.set(noeud.id, false);
          this.recenser(noeud.corps, boucles, formulaire);
          break;
        case 'condition':
          this.recenser(noeud.alors, boucles, formulaire);
          this.recenser(noeud.sinon, boucles, formulaire);
          break;
        case 'repetition': {
          const avant = this.portee.variables.get(noeud.variable);
          this.portee.variables.set(noeud.variable, nomKotlin(noeud.variable));
          // Un champ de la boucle a une valeur par ligne : ses événements reçoivent aussi l'identité de la ligne.
          const cle = contientUnChamp(noeud.corps) ? `cle_ligne_${noeud.variable}` : undefined;
          if (cle) this.bouclesAChamps.set(noeud, { suivi: this.nomUnique(nomKotlin(`lignes_${noeud.variable}`)), cle: nomKotlin(cle) });
          const dedans = [...boucles, noeud.variable, ...(noeud.rang ? [noeud.rang] : []), ...(cle ? [cle] : [])];
          this.recenser(noeud.corps, dedans, formulaire);
          for (const g of noeud.gestionnaires) this.enregistrer(g, dedans);
          if (avant !== undefined) this.portee.variables.set(noeud.variable, avant);
          else this.portee.variables.delete(noeud.variable);
          break;
        }
        default:
          break;
      }
    }
  }

  private recenserChamp(noeud: Extract<NoeudVue, { type: 'element' }>, formulaire?: string, cle?: string): void {
    const libelle = noeud.contenu.type === 'texte' && noeud.contenu.parties.every((p) => 'texte' in p) ? noeud.contenu.parties.map((p) => ('texte' in p ? p.texte : '')).join('') : noeud.id;
    const variable = this.nomUnique(nomKotlin(`champ_${simplifier(libelle) || noeud.id}`));
    const sorte = noeud.saisie?.sorte === 'nombre' || noeud.saisie?.sorte === 'case' ? noeud.saisie.sorte : undefined;
    const lue = cle ? `${variable}[${nomKotlin(cle)}]` : variable;
    this.portee.champs.set(noeud.id, { variable: lue, ...(sorte ? { sorte } : {}) });
    this.champs.push({ id: noeud.id, variable: lue, ...(cle ? { lignes: variable } : {}), libelle, libelles: libellesEnLangues(noeud.contenu), ...(noeud.saisie ? { saisie: noeud.saisie } : {}), ...(sorte ? { sorte } : {}) });
    this.clesChamps.set(noeud.id, cleJson(libelle));
    if (formulaire !== undefined) this.champsDuFormulaire.get(formulaire)?.push(noeud.id);
  }

  private fonction(base: string, parametres: string[], g: Gestionnaire): Fonction {
    const f = { nom: this.nomUnique(base), parametres, gestionnaire: g };
    this.fonctions.push(f);
    return f;
  }

  private enregistrer(g: Gestionnaire, boucles: string[]): void {
    this.ligneCourante = g.ligne;
    const cible = g.cibles[0] ?? '';
    const nomCible = majuscule(nomKotlin(sansGenre(cible) || 'page'));
    this.noterVisibilites(g.actions);
    switch (g.declencheur) {
      case 'chargement':
      case 'minuterie':
        this.chargements.push(g);
        return;
      case 'clic': {
        const f = this.fonction(`quandClique${nomCible}`, boucles, g);
        for (const id of g.cibles) this.clics.set(id, [...(this.clics.get(id) ?? []), f]);
        return;
      }
      case 'collage': {
        const f = this.fonction(`quandColle${nomCible}`, boucles, g);
        for (const id of g.cibles) this.collages.set(id, f);
        return;
      }
      case 'changement': {
        const f = this.fonction(`quandChange${nomCible}`, boucles, g);
        for (const id of g.cibles) this.changements.set(id, [...(this.changements.get(id) ?? []), f]);
        return;
      }
      case 'soumission':
        this.soumissions.set(cible, this.fonction(`quandSoumis${nomCible}`, boucles, g));
        return;
      case 'saisie':
      case 'pauseSaisie': {
        const f = this.fonction(`${g.declencheur === 'saisie' ? 'quandEcrit' : 'quandPause'}${nomCible}`, boucles, g);
        for (const id of g.cibles) this.saisiesSuivies.set(id, [...(this.saisiesSuivies.get(id) ?? []), { fonction: f, ...(g.declencheur === 'pauseSaisie' ? { pause: g.millisecondes ?? 500 } : {}) }]);
        return;
      }
      case 'bas':
        this.basDesBlocs.set(cible, this.fonction(`quandArriveEnBas${nomCible}`, boucles, g));
        return;
      case 'glisse':
        if (g.sens) this.gestes.set(cible, { ...this.gestes.get(cible), [g.sens]: this.fonction(`quandGlisse${majuscule(g.sens)}${nomCible}`, boucles, g) });
        return;
      case 'survol': {
        // La souris, le pavé tactile ou le stylet : au doigt seul, il n'a pas lieu (l'analyse demande aussi un clic).
        const f = this.fonction(`quandSurvole${nomCible}`, boucles, g);
        for (const id of g.cibles) this.survols.set(id, [...(this.survols.get(id) ?? []), f]);
        return;
      }
      case 'commandeMenu':
        // « menu de l'application » : écrit dans Commandes.kt, hors de toute page.
        return;
      case 'arrierePlan':
        // « en arriere plan : » s'écrit dans tacheArrierePlan(), hors de toute page (ArrierePlan.kt).
        return;
      case 'fermetureFenetre':
        this.fermetures.push({ id: cible, fonction: this.fonction(`quandFermeFenetre${majuscule(nomKotlin(cible.replace(/^fenetre_/, '')) || 'fenetre')}`, boucles, g) });
        return;
      case 'adresseVueWeb': {
        // La fonction reçoit la nouvelle adresse (« adresse »), après les variables de sa boucle.
        const f = this.fonction(`quandAdresseChange${nomCible}`, [...boucles, 'adresse'], g);
        for (const id of g.cibles) this.adressesVueWeb.set(id, [...(this.adressesVueWeb.get(id) ?? []), f]);
        return;
      }
      case 'ordre':
        this.ordres.set(g.variable ?? '', this.fonction(`quandOrdreChange${majuscule(nomKotlin(g.variable ?? 'liste'))}`, boucles, g));
        return;
      // Les jeux : « a chaque image » (60 fois par seconde), « quand l'utilisateur touche "…" » (jeux.ts).
      case 'image':
        this.jeu.boucle = { fonction: this.fonction('aChaqueImage', boucles, g), ...(g.tantQue ? { tantQue: g.tantQue } : {}) };
        return;
      case 'toucheScene':
        this.jeu.touches.set(cible, this.fonction(`quandToucheScene${majuscule(nomKotlin(cible.replace(/^scene-/, '')))}`, boucles, g));
        return;
      // « quand un evenement "tour" arrive » : appelée dans l'ordre d'arrivée, tant que la page est ouverte (Salons.kt).
      case 'evenementSalon':
        this.ecoutesSalon.push({ evenement: cible, fonction: this.fonction(`quandEvenement${majuscule(nomKotlin(cible.replace(/-/g, '_')))}`, boucles, g) });
        return;
      case 'touche':
        // Un clavier branché (tablette, Chromebook) : la page écoute ses touches.
        if (g.touches !== undefined) {
          const f = this.fonction(`quandAppuie${majuscule(nomKotlin(g.touches.replace(/\+/g, '_')))}`, boucles, g);
          this.raccourcis.push({ touches: g.touches, action: () => this.appelFonction(f) });
        }
        return;
      default:
        this.refuser(`« ${g.declencheur} »`);
    }
  }

  /** Un élément que l'on montre est caché au départ ; une fenêtre aussi. */
  private noterVisibilites(actions: Action[]): void {
    const voir = (v: unknown): void => {
      if (Array.isArray(v)) v.forEach(voir);
      else if (v && typeof v === 'object') {
        const o = v as Record<string, unknown>;
        if (o.type === 'visibilite' && Array.isArray(o.ids)) {
          for (const id of o.ids as string[]) {
            if (o.visible) this.visibilites.set(id, false);
            else if (!this.visibilites.has(id)) this.visibilites.set(id, true);
          }
        }
        Object.values(o).forEach(voir);
      }
    };
    voir(actions);
  }

  // ─── La page ─────────────────────────────────────────────────────────────

  /** « genererOnglets » : le rang des onglets de cet appareil, dans l'ordre de sa barre. */
  private ongletsLus?: number[];
  genererOnglets(rangs: number[]): string {
    this.ongletsLus = rangs;
    return this.generer();
  }

  /** Un widget d'une application dessinée : le même dessin que ses pages, à la taille que le système lui donne. */
  private get estWidget(): boolean { return this.nomFonction?.startsWith('VueWidget') === true && this.ecran.dessin !== undefined; }

  generer(): string {
    this.declarerVariables();
    this.recenser(this.ecran.vue, []);
    for (const g of this.ecran.gestionnaires) this.enregistrer(g, []);

    const nom = this.nomFonction ?? `Page${majuscule(simplifier(this.ecran.nom).replace(/_(.)/g, (_, c: string) => c.toUpperCase()))}`;
    const resolue = this.place?.exact ?? (this.ecran.dessin && this.app.dessin && !this.parametres ? this.app.dessin.css.resoudreVariantes(this.ecran.vue, this.ecran.dessin, 'android', this.estWidget ? 'widget' : 'page') : undefined);
    if (resolue) this.dessin = new EcrivainDessin(this.hoteDessin(resolue), this.place?.recues);
    const vue = new EcrivainKotlin();
    // Les onglets de la barre : leurs noms et leurs badges, donnés à qui la dessine.
    if (this.ongletsLus) vue.indenter(() => vue.indenter(() => vue.indenter(() => vue.ligne(`barre(listOf(${this.ongletsLus!.map((r) => { const t = (k: number) => { const n = this.ecran.vue[k]; return n?.type === 'element' ? this.valeurs.t(n.contenu) : '""'; }; return `Pair(${t(2 * r)}, ${t(2 * r + 1)})`; }).join(', ')}))`))));
    else vue.indenter(() => vue.indenter(() => vue.indenter(() => this.ecrireCorps(vue, this.ecran.vue))));
    const evenements = this.ecrireFonctions();

    const e = new EcrivainKotlin();
    e.ligne(`// Produit par Humalis depuis ${this.parametres ? 'le composant' : 'la page'} « ${enCommentaire(this.ecran.nom)} ».`);
    e.ligne(`package ${this.app.paquet}`);
    e.ligne();
    for (const i of IMPORTS) e.ligne(`import ${i}`);
    e.ligne();
    const signature = [
      'nav: NavHostController',
      ...(this.ongletsLus ? ['barre: @Composable (List<Pair<String, String>>) -> Unit'] : []),
      ...(this.parametres ?? []).map((p) => `${nomKotlin(p.nom)}: Any? = null`),
      ...(this.place ? ['placeDessin: Pair<Int, Int> = Pair(0, 1)', ...this.place.recues.tous().map((nom) => `${nom}: Boolean = false`)] : []),
      ...(this.ecran.parametresAdresse ?? []).map((p) => `${nomKotlin(p)}: String`),
      ...(this.ecran.filtres ?? []).map((f) => `${nomKotlin(f.nom)}Lu: String = ""`),
      ...(JSON.stringify(this.ecran.vue).includes('"type":"sousPage"') ? ['sousPage: (@Composable () -> Unit)? = null'] : []),
      // Une sous-page se place dans sa page parente, qui défile déjà.
      ...(this.ecran.parent !== undefined && !this.parametres ? ['imbriquee: Boolean = false'] : []),
    ];
    e.ligne('@OptIn(ExperimentalMaterial3Api::class)');
    e.ligne('@Composable');
    e.bloc(`fun ${nom}(${signature.join(', ')}) {`, () => {
      e.ligne('val vieHumalis = vieDePageHumalis()');
      e.ligne('val portee = vieHumalis.portee');
      // Une conversation en direct finit avec la page (ou le composant) qui l'a ouverte.
      if (parleEnDirect([this.ecran.vue, this.ecran.gestionnaires])) e.ligne('DisposableEffect(Unit) { onDispose { ConversationHumalis.raccrocherAvecLaPage() } }');
      // Une réponse reçue peu à peu aussi : la connexion se ferme.
      if (recoitUneSuite([this.ecran.vue, this.ecran.gestionnaires])) {
        e.ligne('val suites = garder { ReponsesOuvertesHumalis().also { s -> s.devant = { vieHumalis.devant() }; vieHumalis.aLaFin { s.arreter() } } }');
      }
      // Un enregistrement sans fenêtre aussi : rien n'est gardé, le micro s'éteint.
      if (enregistreSansFenetre([this.ecran.vue, this.ecran.gestionnaires])) e.ligne('DisposableEffect(Unit) { onDispose { EnregistrementHumalis.jeter() } }');
      if (dicte([this.ecran.vue, this.ecran.gestionnaires])) e.ligne('DisposableEffect(Unit) { onDispose { DicteeHumalis.arreter() } }');
      e.ligne('val relances = vieHumalis.relances');
      e.ligne('val jetons = vieHumalis.jetons');
      for (const f of this.ecran.filtres ?? []) {
        const depart = f.nombre ? `${nomKotlin(f.nom)}Lu.toDoubleOrNull()` : `${nomKotlin(f.nom)}Lu.ifEmpty { null }`;
        e.ligne(`var ${nomKotlin(f.nom)} by garder(${nomKotlin(f.nom)}Lu) { mutableStateOf<Any?>(${depart}) }`);
      }
      for (const etat of this.ecran.etat) {
        const depart = this.valeurs.x(etat.initiale);
        if (etat.memorisee || etat.secret || etat.horsLigne) e.ligne(`var ${nomKotlin(etat.nom)} by remember { EtatMemorise(${chaineKotlin(`${this.app.cle}.${this.ecran.nom}.${etat.nom}`)}, ${depart}${etat.secret ? ', secret = true' : ''}) }`);
        else e.ligne(`var ${nomKotlin(etat.nom)} by garder { mutableStateOf<Any?>(${depart}) }`);
      }
      const tableaux = this.calculsDeTableaux();
      for (const v of this.portee.etatsRequetes) if (!tableaux.has(v) && !etatsPartages.has(v)) e.ligne(`var ${nomEtatRequete(v)} by garder { mutableStateOf(EtatRequete()) }`);
      // Les calculs qui rendent un tableau : le tableau et son état (TableauxPages.kt).
      for (const [nom, genre] of tableaux) {
        if (genre !== 'fond') continue;
        e.ligne(`var ${nomKotlin(nom)} by remember { mutableStateOf<DonneesTableauHumalis?>(null) }`);
        e.ligne(`var ${nomEtatRequete(nom)} by remember { mutableStateOf(EtatRequete()) }`);
      }
      // « avec valeur … » : écrites après les calculs, qu'elles peuvent lire (une fonction locale se déclare avant d'être appelée).
      const departs: string[] = [];
      for (const { suivi } of this.bouclesAChamps.values()) e.ligne(`val ${suivi} = garder { LignesHumalis() }`);
      for (const c of this.champs) {
        const depart = c.sorte === 'case' ? 'false' : '""';
        if (c.lignes) e.ligne(`val ${c.lignes} = garder { ChampsDeLignes(${depart}) }`);
        else e.ligne(`var ${c.variable} by garder { mutableStateOf(${depart}) }`);
        if (c.saisie?.valeur) {
          // La valeur de départ : le champ la suit tant qu'il lui est égal, comme sur le site (un message envoyé le vide).
          const valeur = c.sorte === 'case' ? `vrai(${this.valeurs.x(c.saisie.valeur)})` : this.valeurs.t(c.saisie.valeur);
          e.ligne(`var ${c.variable}Suivi by garder { mutableStateOf(${depart}) }`);
          departs.push(`val ${c.variable}Depart = ${valeur}`, `LaunchedEffect(${c.variable}Depart) { if (${c.variable} == ${c.variable}Suivi) ${c.variable} = ${c.variable}Depart; ${c.variable}Suivi = ${c.variable}Depart }`);
        }
      }
      for (const id of this.saisiesSuivies.keys()) {
        if (this.saisiesSuivies.get(id)!.some((s) => s.pause !== undefined)) e.ligne(`var frappes${majuscule(this.champVariable(id) ?? 'x')} by remember { mutableIntStateOf(0) }`);
      }
      // « calcul proches = les 5 plus proches de … parmi article » : relue 300 ms après le dernier changement
      // du texte ; Compose annule la lecture précédente quand le texte change.
      for (const r of this.ecran.recherchesSens ?? []) {
        const texte = this.valeurs.t(r.texte);
        e.ligne(`LaunchedEffect(${texte}) { delay(300); Serveur.proches(${chaineKotlin(r.adresse.startsWith('/') ? r.adresse : '/api/' + r.adresse)}, ${texte}, ${r.nombre})?.let { ${nomKotlin(r.variable)} = it } }`);
      }
      // Une fenêtre se ferme avec la page qu'une autre couvre ; un bloc caché ou montré le reste.
      const posees = new Set(fenetresDe(this.ecran.vue));
      for (const [id, depart] of this.visibilites) e.ligne(`var ${this.visibilite(id)} by ${posees.has(id) ? 'remember' : 'garder'} { mutableStateOf(${depart}) }`);
      for (const nom of this.textesChanges.values()) e.ligne(`var ${nom} by garder { mutableStateOf<String?>(null) }`);
      for (const foyer of this.foyersChamps.values()) e.ligne(`val ${foyer} = remember { FocusRequester() }`);
      for (const ancre of this.ancres) e.ligne(`val ${this.ancre(ancre)} = remember { BringIntoViewRequester() }`);
      if (this.ancres.size > 0) {
        // Un lien d'une autre page (« carte#desserts ») : la page descend jusqu'à l'ancre une fois dessinée.
        e.bloc('suspend fun allerAncre(ancre: String) {', () => {
          e.bloc('when (ancre) {', () => {
            for (const ancre of this.ancres) e.ligne(`${chaineKotlin(ancre)} -> ${this.ancre(ancre)}.bringIntoView()`);
          });
        });
        e.ligne('LaunchedEffect(Unit) { Routes.ancre?.let { Routes.ancre = null; delay(150); allerAncre(it) } }');
      }
      // Un calcul est relu à chaque fois : il suit les variables qu'il lit.
      for (const c of this.ecran.calculs) {
        if (tableaux.get(c.nom) === 'fond') this.ecrireCalculDeTableau(e, c.nom, c.valeur);
        else e.ligne(`fun ${nomKotlin(c.nom)}(): Any? = ${this.valeurs.x(c.valeur)}`);
        // « total est en chargement » : l'état des calculs de tableau qu'il lit.
        if (tableaux.get(c.nom) === 'lecture') e.ligne(`val ${nomEtatRequete(c.nom)} = reunirEtatsHumalis(listOf(${this.etatsLusPar(c.valeur).join(', ')}))`);
      }
      for (const ligne of departs) e.ligne(ligne);
      for (const ligne of evenements) e.ligne(ligne);
      for (const [i, g] of this.chargements.entries()) {
        const corps = new EcrivainKotlin();
        this.ligneCourante = g.ligne;
        // Une minuterie de la page reprend quand sa condition redevient vraie ; lancée par un geste, elle finit avec elle.
        this.actions.minuterieDePage = g.declencheur === 'minuterie';
        const refuse = this.refuseDans(() => corps.indenter(() => this.actions.ecrire(corps, g.actions)));
        this.actions.minuterieDePage = false;
        // Le chargement repart au retour de la page : ses minuteries d'avant s'arrêtent. Celles de la page, elles, tournent toujours.
        const brut = corps.texte(), minuterie = g.declencheur === 'minuterie';
        const texte = minuterie ? brut : brut.replace(/\bvieHumalis\.affichage\.launch \{ (?=delay\(|while \()/g, 'departHumalis.launch { ');
        // Une page qui lit la session attend de savoir qui est connecté.
        const session = /\bSession\.(connecte|admin|aRole)\b/.test(texte);
        const f = `auChargement${this.chargements.length > 1 ? i + 1 : ''}`;
        if (/\bchargementHumalis\./.test(texte)) e.ligne(`val chargementGarde${i + 1} = remember { LecturesGardees.Chargement(vieHumalis.affichage) }`);
        e.ligne(`suspend fun ${f}() {`);
        if (minuterie) e.ligne(`    if (!vieHumalis.premiere(${chaineKotlin(f)})) return`);
        else if (texte !== brut) e.ligne('    val departHumalis = vieHumalis.departs()');
        if (session) e.ligne('    Session.attendre()');
        // « pages gardees sur l'appareil » : ses lectures montrent d'abord ce qui est gardé ; il se rejoue si la suite en dépend.
        if (/\bchargementHumalis\./.test(texte)) {
          e.ligne(`    val chargementHumalis = chargementGarde${i + 1}`);
          e.ligne(`    chargementHumalis.commencer { ${f}() }`);
        }
        for (const l of this.protegees(texte.trimEnd().split('\n'), refuse)) e.ligne(l);
        e.ligne('}');
        // Les filtres reçus par l'adresse : un lien vers la même page avec un autre filtre relance le chargement.
        const recus = (this.ecran.filtres ?? []).map((filtre) => `${nomKotlin(filtre.nom)}Lu`);
        const tour = this.app.seRelit ? ['RelectureHumalis.tour'] : [];
        e.ligne(`LaunchedEffect(${this.parametres ? tour[0] ?? 'Unit' : [...recus, 'toursDePageHumalis()', ...tour].join(', ')}) { ${f}() }`);
      }
      // « quand la fenetre "…" se ferme » : chaque passage d'ouverte à fermée (son bouton, retour, toucher dehors, « cacher »).
      for (const [i, { id, fonction }] of this.fermetures.entries()) {
        e.ligne(`val ouverteFenetre${i + 1} = ${this.visibilite(id)}`);
        e.ligne(`var etaitOuverte${i + 1} by remember { mutableStateOf(false) }`);
        e.ligne(`LaunchedEffect(ouverteFenetre${i + 1}) { if (etaitOuverte${i + 1} && !ouverteFenetre${i + 1}) portee.launch { ${this.appelFonction(fonction)} }; etaitOuverte${i + 1} = ouverteFenetre${i + 1} }`);
      }
      if (this.ecoutesSalon.length > 0) {
        e.ligne(`LaunchedEffect(Unit) { SalonHumalis.evenements.collect { evenement -> SalonHumalis.recevant(evenement); when (evenement.nom) { ${this.ecoutesSalon.map(({ evenement, fonction }) => `${chaineKotlin(evenement)} -> ${this.appelFonction(fonction)}`).join('; ')} } } }`);
      }
      // « a chaque image » : 60 pas par seconde, relancé quand sa condition redevient vraie (Jeux.kt).
      const boucle = this.jeu.boucle;
      if (boucle) {
        const garde = boucle.tantQue ? this.valeurs.b(boucle.tantQue) : undefined;
        e.ligne(`LaunchedEffect(${garde ?? 'Unit'}) { ${garde ? `if (${garde}) ` : ''}boucleDeJeu({ ${garde ?? 'true'} }) { ${this.appelFonction(boucle.fonction)} } }`);
      }
      for (const [id, suivies] of this.saisiesSuivies) {
        const variable = this.champVariable(id);
        for (const s of suivies) {
          if (s.pause === undefined || !variable) continue;
          const frappes = `frappes${majuscule(variable)}`;
          e.ligne(`LaunchedEffect(${frappes}) { if (${frappes} > 0) { delay(${s.pause}); ${s.fonction.nom}() } }`);
        }
      }
      e.ligne();
      // Une page défile, avec ses marges ; un composant se place là où on l'écrit.
      const largeur = this.app.largeur ? `.widthIn(max = ${this.app.largeur}.dp)` : '';
      const ecoute = this.raccourcis.map((r) => ({ touches: r.touches, code: r.action(), apresSaisie: r.apresSaisie === true })).filter((r) => r.code);
      if (ecoute.length && !this.parametres) {
        e.ligne('val clavier = remember { FocusRequester() }');
        e.ligne('LaunchedEffect(Unit) { try { clavier.requestFocus() } catch (e: IllegalStateException) { } }');
      }
      const avantSaisie = ecoute.filter((r) => !r.apresSaisie);
      const apresSaisie = ecoute.filter((r) => r.apresSaisie);
      const brancheTouches = (liste: typeof ecoute) => liste.map((r) => `correspond(evenement, ${chaineKotlin(r.touches)}) -> { portee.launch { ${r.code} }; true }`).join('; ');
      const touches = ecoute.length && !this.parametres
        ? `.focusRequester(clavier).focusable()`
          + (avantSaisie.length ? `.onPreviewKeyEvent { evenement -> when { ${brancheTouches(avantSaisie)}; else -> false } }` : '')
          + (apresSaisie.length ? `.onKeyEvent { evenement -> when { ${brancheTouches(apresSaisie)}; else -> false } }` : '')
        : '';
      const disposition = this.nomFonction === 'EnteteSite' || this.nomFonction === 'PiedSite';
      // « defilement interne » : la page dit sa hauteur visible (sous la barre, au-dessus du clavier) à ses zones.
      const visible = this.ecran.vue.some(contientZoneDefilante) ? '.mesureVisibleHumalis()' : '';
      const racine = disposition
        ? `ColonneHumalis(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp).regionHumalis(${chaineKotlin(this.nomFonction === 'EnteteSite' ? 'entete' : 'pied')})) {`
        : this.parametres
        ? 'ColonneHumalis {'
        : this.ecran.parent !== undefined
          ? `ColonneHumalis(if (imbriquee) Modifier.fillMaxWidth() else Modifier.fillMaxSize()${visible}.verticalScroll(rememberScrollState()).padding(16.dp)${largeur}, espacement = 16.dp) {`
          : `ColonneHumalis(Modifier.fillMaxSize()${touches}${visible}.verticalScroll(rememberScrollState()).padding(16.dp)${largeur}, espacement = 16.dp) {`;
      // Les onglets lus : aucune boîte autour de la barre, sa place (« en bas ») est celle que lui donne la page.
      if (this.ongletsLus) { for (const l of vue.texte().trimEnd().split('\n')) e.ligne(l.trimStart()); return; }
      if (this.dessin) {
        const corps = () => { for (const l of vue.texte().trimEnd().split('\n')) e.ligne(l.slice(12)); };
        if (this.place) { corps(); return; }
        if (this.estWidget) { e.bloc(`WidgetDessine({ ${this.dessin.code(resolue!.page)} }) {`, corps); return; }
        const [fond, page] = [this.dessin.code(resolue!.fond), this.dessin.code(resolue!.page)];
        const entiere = (suite: () => void) => e.bloc(`PageDessinee({ ${fond} }, { ${page} }, ${Array.isArray(resolue!.pleinEcran) ? `Dessin.parmi(${resolue!.pleinEcran.join(', ')})` : resolue!.pleinEcran}, ${this.app.dessin!.css.basLu}${touches ? `, Modifier${touches}` : ''}) {`, suite);
        if (this.ecran.parent === undefined) { entiere(corps); return; }
        // Une sous-page prend la place que sa page parente lui laisse ; ouverte seule, elle est la page.
        e.bloc('val contenuDessine: @Composable () -> Unit = {', corps);
        e.ligne(`if (imbriquee) BoiteDessinee(${page}, contenu = contenuDessine)`);
        e.bloc('else {', () => entiere(() => e.ligne('contenuDessine()')));
        return;
      }
      const actualiser = this.actualisation();
      const corpsRacine = () =>
        e.bloc(racine, () => {
          for (const l of vue.texte().trimEnd().split('\n')) e.ligne(l.slice(12));
        });
      if (actualiser !== undefined) e.bloc(`ActualiserHumalis({ ${actualiser} }) {`, corpsRacine);
      else corpsRacine();
    });
    // Les jetons de requête (« la dernière requête gagne ») : seulement dans une page qui envoie des requêtes.
    const texte = e.texte();
    return /\bjetons\./.test(texte) ? texte : texte.replace(/^ *val jetons = vieHumalis\.jetons\n/m, '');
  }

  private champVariable(id: string): string | undefined {
    return this.portee.champs.get(id)?.variable;
  }

  /** Chaque événement devient une fonction `suspend` locale ; dans une boucle, elle reçoit ses variables. */
  private secrets?: Set<string>;
  private ecrireFonctions(): string[] {
    const lignes: string[] = [];
    for (const f of this.fonctions) {
      this.ligneCourante = f.gestionnaire.ligne;
      const avant = new Map(this.portee.variables);
      for (const p of f.parametres) this.portee.variables.set(p, nomKotlin(p));
      const corps = new EcrivainKotlin();
      const refuse = this.refuseDans(() => corps.indenter(() => {
        if (litUnSecret(f.gestionnaire, (this.secrets ??= champsSecrets(this.ecran.vue)))) corps.ligne('SecretsHumalis.cacher()');
        if (f.gestionnaire.declencheur === 'soumission') this.ecrireVerifications(corps, f.gestionnaire.cibles[0] ?? '');
        if (f.gestionnaire.tantQue) corps.ligne(`if (!(${this.valeurs.b(f.gestionnaire.tantQue)})) return`);
        const rattrape = f.gestionnaire.declencheur === 'soumission' && contientEssai(f.gestionnaire.actions);
        if (rattrape) corps.ligne('var garderLesChamps = false');
        this.actions.ecrire(corps, f.gestionnaire.actions, { formulaire: f.gestionnaire.declencheur === 'soumission' });
        // Une erreur rattrapée : la suite s'est exécutée, mais les champs restent remplis pour corriger.
        if (rattrape) corps.ligne('if (garderLesChamps) return');
        // Après un envoi réussi, les champs du formulaire sont vidés, comme sur le web.
        if (f.gestionnaire.declencheur === 'soumission') {
          for (const id of this.champsDuFormulaire.get(f.gestionnaire.cibles[0] ?? '') ?? []) {
            const champ = this.champs.find((c) => c.id === id);
            // Un champ « avec valeur … » revient à sa valeur de départ ; les autres sont vidés.
            if (champ?.saisie?.valeur) corps.ligne(`${champ.variable} = ${champ.variable}Depart`);
            else if (champ) corps.ligne(`${champ.variable} = ${champ.sorte === 'case' ? 'false' : '""'}`);
          }
        }
      }));
      this.portee.variables.clear();
      for (const [n, c] of avant) this.portee.variables.set(n, c);
      lignes.push(`suspend fun ${f.nom}(${f.parametres.map((p) => `${nomKotlin(p)}: Any?`).join(', ')}) {`);
      // « changer t.fait » : un paramètre de Kotlin ne change pas, sa copie si.
      const changes = nomsChanges(f.gestionnaire.actions);
      for (const p of f.parametres) if (changes.has(p)) lignes.push(`    var ${nomKotlin(p)} = ${nomKotlin(p)}`);
      lignes.push(...this.protegees(corps.texte().trimEnd().split('\n').filter((l, i, t) => !(t.length === 1 && l === '')), refuse));
      lignes.push('}');
    }
    return lignes;
  }

  /** Avant l'envoi : les messages du web, dans le même ordre. */
  private ecrireVerifications(e: EcrivainKotlin, formulaire: string): void {
    const affiches = champsAffiches(this.ecran.vue);
    const visible = new Map<string, string>();
    for (const id of this.champsDuFormulaire.get(formulaire) ?? []) {
      const { test, blocs } = affiches.get(id) ?? { blocs: [] };
      const conditions = [...(test ? [`(${this.valeurs.b(test)})`] : []), ...blocs.filter((b) => this.visibilites.has(b) && !this.fenetres.has(b)).map((b) => this.visibilite(b))];
      const champ = this.champs.find((c) => c.id === id);
      if (!champ || conditions.length === 0) continue;
      // Un champ qui n'est pas à l'écran vaut vide, et n'est pas vérifié.
      visible.set(id, conditions.join(' && '));
      e.ligne(`if (!(${conditions.join(' && ')})) ${champ.variable} = ${champ.sorte === 'case' ? 'false' : '""'}`);
    }
    for (const id of this.champsDuFormulaire.get(formulaire) ?? []) {
      const champ = this.champs.find((c) => c.id === id);
      if (!champ) continue;
      const langues = (this.app.langues ?? ['fr']).map((code) => ({ code, libelle: champ.libelles.get(code) ?? champ.libelle }));
      const messages = verificationsDuChamp(champ.variable, champ.saisie, langues).map(([, m]) => (m.length === 1 ? chaineKotlin(m[0].texte) : `t(mapOf(${m.map((x) => `${chaineKotlin(x.code)} to ${chaineKotlin(x.texte)}`).join(', ')}))`));
      const tests = testsDuChamp(champ.variable, champ.saisie);
      messages.forEach((message, i) => {
        if (tests[i]) e.ligne(`if (${visible.has(id) ? `${visible.get(id)} && (${tests[i]})` : tests[i]}) { Messages.afficher(${message}, "erreur"); return }`);
      });
    }
  }

  // ─── La vue ──────────────────────────────────────────────────────────────

  private ecrireCorps(e: EcrivainKotlin, noeuds: NoeudVue[]): void {
    noeuds.forEach((n, i) => {
      const suivant = noeuds[i + 1];
      if (this.dessine) {
        if (n.type === 'bloc' && n.natif?.genre === 'options' && i > 0) return;
        this.options = suivant?.type === 'bloc' && suivant.natif?.genre === 'options' ? suivant : undefined;
        this.ecrireNoeud(e, n);
        return;
      }
      // « menu d'options » : un appui long sur l'élément juste au-dessus ouvre ses options.
      if (suivant?.type === 'bloc' && suivant.natif?.genre === 'options' && !(n.type === 'bloc' && n.natif)) {
        e.bloc(`OptionsHumalis(${this.actionsSysteme(suivant.corps)}) {`, () => this.ecrireNoeud(e, n));
        return;
      }
      const precedent = noeuds[i - 1];
      if (n.type === 'bloc' && n.natif?.genre === 'options' && precedent !== undefined && !(precedent.type === 'bloc' && precedent.natif)) return;
      this.ecrireNoeud(e, n);
    });
  }

  /** Le style du bloc qui fait la ligne d'une boucle, même écrit dans un « si » : ses coins et sa couleur servent à ses actions. */
  private styleDeLaLigne(corps: NoeudVue[]): string | undefined {
    for (const n of corps) {
      if (n.type === 'bloc' && !n.natif) return this.dessin!.styleDe(n);
      if (n.type !== 'condition') continue;
      const alors = this.styleDeLaLigne(n.alors), sinon = this.styleDeLaLigne(n.sinon);
      if (alors && sinon && alors !== sinon) return `(if (${this.valeurs.b(n.test)}) ${alors} else ${sinon})`;
      if (alors ?? sinon) return alors ?? sinon;
    }
    return undefined;
  }

  /** Les boutons d'un composant natif (glisser, options) : leur titre et ce que leur clic fait. */
  private actionsSysteme(noeuds: NoeudVue[], avecIcones = false): string {
    const listes: string[] = [];
    let actions: string[] = [];
    const finir = () => { if (actions.length) listes.push(`listOf(${actions.join(', ')})`); actions = []; };
    for (const n of noeuds) {
      // Un « si » : l'action suit l'état de la ligne.
      if (n.type === 'condition') {
        finir();
        listes.push(`(if (${this.valeurs.b(n.test)}) ${this.actionsSysteme(n.alors, avecIcones)} else ${this.actionsSysteme(n.sinon, avecIcones)})`);
      }
      if (n.type !== 'element' || n.genre !== 'bouton') continue;
      const faire = (this.clics.get(n.id) ?? []).map((f) => this.appelFonction(f)).join('; ');
      const icone = avecIcones ? n.reglages?.icone : undefined;
      if (icone) this.app.icones.add(icone);
      actions.push(`ActionHumalis(${this.valeurs.t(n.contenu)}${icone ? `, Icones.${nomKotlin(icone)}` : ''}) { ${faire ? `portee.launch { ${faire} }` : ''} }`);
    }
    finir();
    return listes.length ? listes.join(' + ') : 'emptyList()';
  }

  /** « actualiser en tirant : » écrit directement dans la page : ce que fait le geste, ou rien. */
  private actualisation(): string | undefined {
    const bloc = this.ecran.vue.find((n): n is Extract<NoeudVue, { type: 'bloc' }> => n.type === 'bloc' && n.natif?.genre === 'actualiser');
    const bouton = bloc?.corps.find((n): n is Extract<NoeudVue, { type: 'element' }> => n.type === 'element' && n.genre === 'bouton');
    if (!bouton || this.parametres || this.nomFonction === 'EnteteSite' || this.nomFonction === 'PiedSite') return undefined;
    return (this.clics.get(bouton.id) ?? []).map((f) => this.appelFonction(f)).join('; ');
  }

  /** Un élément montré ou caché par la page. */
  private visible(e: EcrivainKotlin, id: string | undefined, ecrire: () => void): void {
    if (id !== undefined && this.visibilites.has(id) && !this.fenetres.has(id)) e.bloc(`if (${this.visibilite(id)}) {`, ecrire);
    else ecrire();
  }

  private ecrireNoeud(e: EcrivainKotlin, noeud: NoeudVue): void {
    this.ligneCourante = noeud.ligne;
    const id = (noeud.type === 'element' || noeud.type === 'bloc') ? noeud.id : undefined;
    if (this.dessine) {
      const options = this.options;
      this.options = undefined;
      let ecrit = false;
      const cache = 'id' in noeud && noeud.id !== undefined && (noeud.type === 'element' || noeud.type === 'bloc' || noeud.type === 'widget' || noeud.type === 'formulaire') ? noeud.id : undefined;
      this.visible(e, cache, () => { ecrit = this.dessin!.noeud(e, noeud, options); });
      if (ecrit) return;
    }
    const survol = id !== undefined && !this.survolsEcrits.has(id) ? this.survols.get(id) : undefined;
    if (survol?.length) {
      this.survolsEcrits.add(id!);
      e.bloc(`Box(Modifier.survolHumalis { portee.launch { ${survol.map((f) => this.appelFonction(f)).join('; ')} } }) {`, () => this.ecrireNoeud(e, noeud));
      this.survolsEcrits.delete(id!);
      return;
    }
    switch (noeud.type) {
      case 'element':
        if (noeud.ancre !== undefined) {
          e.bloc(`Box(Modifier.bringIntoViewRequester(${this.ancre(noeud.ancre)})) {`, () => this.visible(e, noeud.id, () => this.ecrireElement(e, noeud)));
          return;
        }
        return this.visible(e, noeud.id, () => this.ecrireElement(e, noeud));
      case 'widget':
        return this.visible(e, noeud.id, () => this.ecrireWidget(e, noeud));
      case 'formulaire':
        e.bloc('ColonneHumalis {', () => this.ecrireCorps(e, noeud.corps));
        return;
      case 'bloc':
        if (noeud.ancre !== undefined) {
          e.bloc(`Box(Modifier${contientZoneDefilante(noeud) ? '.borneeHumalis()' : ''}.bringIntoViewRequester(${this.ancre(noeud.ancre)})) {`, () => this.visible(e, noeud.id, () => this.ecrireBloc(e, noeud)));
          return;
        }
        return this.visible(e, noeud.id, () => this.ecrireBloc(e, noeud));
      case 'condition':
        e.ligne(`if (${this.valeurs.b(noeud.test)}) {`);
        e.indenter(() => this.ecrireCorps(e, noeud.alors));
        if (noeud.sinon.length) {
          e.ligne('} else {');
          e.indenter(() => this.ecrireCorps(e, noeud.sinon));
        }
        e.ligne('}');
        return;
      case 'repetition': {
        const nom = nomKotlin(noeud.variable);
        const puce = this.puceDesLignes;
        this.puceDesLignes = undefined;
        const aChamps = this.bouclesAChamps.get(noeud);
        const dansLigne = this.ligneIci ?? '""', ligneAvant = this.ligneIci;
        if (aChamps) this.ligneIci = aChamps.cle;
        const avant = this.portee.variables.get(noeud.variable);
        const lue = noeud.liste.type === 'variable' ? this.portee.variables.get(noeud.liste.nom) : undefined;
        if (noeud.deplacement && noeud.liste.type === 'variable' && lue !== undefined) {
          // « avec deplacement » : la variable de liste prend le nouvel ordre ; « quand l'ordre … change » suit.
          const ordre = this.ordres.get(noeud.liste.nom);
          const place = `liste(${lue}).indexOfFirst { it === ${nom} }`;
          if (this.dessine) this.dessin!.rangs.push(`(${place}).coerceAtLeast(0), liste(${lue}).size`);
          e.bloc(`ListeDeplacableHumalis(liste(${lue}), { ${lue} = it }, { ${ordre ? `portee.launch { ${this.appelFonction(ordre)} }` : ''} }${this.dessine ? ', dessinee = true' : ''}) { ${nom} ->`, () => {
            this.portee.variables.set(noeud.variable, nom);
            if (aChamps) e.ligne(`val ${aChamps.cle} = ${aChamps.suivi}.cles(liste(${lue}), ${dansLigne}).getOrElse(${place}) { "" }`);
            if (noeud.rang) e.ligne(`val ${nomKotlin(noeud.rang)}: Any? = (${place} + 1).toDouble()`);
            if (puce) this.ecrirePuce(e, puce(`(${place})`), () => this.ecrireCorps(e, noeud.corps));
            else this.ecrireCorps(e, noeud.corps);
          });
          if (this.dessine) this.dessin!.rangs.pop();
          this.ligneIci = ligneAvant;
          if (avant !== undefined) this.portee.variables.set(noeud.variable, avant);
          else this.portee.variables.delete(noeud.variable);
          return;
        }
        if (noeud.deplacement) this.app.avertir(noeud.ligne, "« avec deplacement » ne s'applique qu'à une variable de liste : ici, les éléments ne se déplacent pas.");
        const du = (sens?: 'droite') => actionsDeLaLigne(noeud.corps, this.dessine, sens);
        const contenu = () => {
          // « action en glissant » : la ligne glisse vers la gauche et montre ses actions.
          if (du().length || du('droite').length) {
            const avant = this.dansGlisser;
            const siennes = this.actionsSysteme(du(), this.dessine) + (du('droite').length ? `, ${this.actionsSysteme(du('droite'), this.dessine)}` : '')
              + (this.dessine ? (this.app.couleursActions ?? []).map((nom) => `, ${nom} = Couleurs.${nom} to Couleurs.encre${majuscule(nom)}`).join('') : '');
            const entree = this.dessine ? this.styleDeLaLigne(noeud.corps) : undefined;
            e.bloc(`${this.dessine ? `GlisserDessine(${entree ?? 'StyleDessine.racine'}, ` : 'GlisserHumalis('}${siennes}) {`, () => {
              this.dansGlisser = true;
              this.ecrireCorps(e, noeud.corps);
              this.dansGlisser = avant;
            });
          } else this.ecrireCorps(e, noeud.corps);
        };
        const ligne = () => (puce ? this.ecrirePuce(e, puce('depuisZero'), contenu) : contenu());
        const boucle = () => {
          if (aChamps) e.ligne(`val ${aChamps.suivi}Lues = liste(${this.valeurs.x(noeud.liste)})`).ligne(`val ${aChamps.suivi}Cles = ${aChamps.suivi}.cles(${aChamps.suivi}Lues, ${dansLigne})`);
          const dessinee = this.dessine ? this.nomUnique('lignes') : undefined;
          if (dessinee) e.ligne(`val ${dessinee} = ${aChamps ? `${aChamps.suivi}Lues` : `liste(${this.valeurs.x(noeud.liste)})`}`);
          const lignes = dessinee ?? (aChamps ? `${aChamps.suivi}Lues` : `liste(${this.valeurs.x(noeud.liste)})`);
          if (dessinee) this.dessin!.rangs.push(`depuisZero, ${dessinee}.size`);
          e.bloc(noeud.rang || puce || aChamps || dessinee ? `for ((depuisZero, ${nom}) in ${lignes}.withIndex()) {` : `for (${nom} in ${lignes}) {`, () => {
            this.portee.variables.set(noeud.variable, nom);
            // La position de la ligne, pour les événements qui la lisent : 1 pour la première.
            if (noeud.rang) e.ligne(`val ${nomKotlin(noeud.rang)}: Any? = (depuisZero + 1).toDouble()`);
            // Une ligne que ses événements changent garde son identité : sa place, jamais son contenu.
            if (aChamps) e.ligne(`val ${aChamps.cle} = ${aChamps.suivi}Cles[depuisZero]`);
            e.bloc(aChamps ? `key(${aChamps.cle}) {` : `key(identifiant(${nom}).ifEmpty { ${noeud.rang ? 'depuisZero' : `${nom}.hashCode()`}.toString() }) {`, () => {
              // « avec animation » : une ligne qui arrive apparaît en fondu.
              if (noeud.animation && !dessinee) e.bloc('Column(Modifier.animeHumalis("apparition", 300, 0)) {', ligne);
              else ligne();
            });
          });
          if (dessinee) this.dessin!.rangs.pop();
        };
        // La liste garde sa place en douceur quand des lignes arrivent ou partent.
        if (noeud.animation && !this.dessine) e.bloc('ColonneHumalis(Modifier.animateContentSize()) {', boucle);
        else boucle();
        this.ligneIci = ligneAvant;
        if (avant !== undefined) this.portee.variables.set(noeud.variable, avant);
        else this.portee.variables.delete(noeud.variable);
        return;
      }
      case 'locale': {
        const nom = this.nomUnique(nomKotlin(noeud.nom));
        e.ligne(`val ${nom}: Any? = ${this.valeurs.x(noeud.valeur)}`);
        this.portee.variables.set(noeud.nom, nom);
        return;
      }
      case 'composant': {
        const natif = this.app.natifs?.get(noeud.nom);
        if (natif) return this.ecrireVueKotlin(e, noeud, natif);
        const parametres = this.app.composants.get(noeud.nom);
        // Un module JavaScript sans vue Kotlin est déjà refusé, une fois, par la vérification du projet.
        if (!parametres) return this.app.composantsExternes.has(noeud.nom) ? undefined : this.refuser(`le composant « ${noeud.nom} », inconnu ici,`);
        const args = noeud.proprietes.map((p) => `${nomKotlin(p.nom)} = ${this.valeurs.x(p.valeur)}`);
        e.ligne(`${nomComposant(noeud.nom)}(${['nav', ...args].join(', ')})`);
        return;
      }
      case 'fenetre':
        return this.ecrireFenetre(e, noeud);
      case 'sousPage':
        // La sous-page choisie par l'adresse ; seule, la page parente n'en montre aucune.
        e.ligne('sousPage?.invoke()');
        return;
      case 'graphique':
        return this.ecrireGraphique(e, noeud);
      // « tableau bilan par 50 » : le tableau d'un calcul de la page, avec son état ; sinon, écrit dans la page.
      case 'tableauDonnees': {
        e.ligne(`TableauDonneesHumalis(${this.tableauDeDonnees(noeud)})`);
        return;
      }
      case 'scene':
        return this.ecrireScene(e, noeud);
      case 'vueDessus':
        // La case de la vue de dessus : la scène y dessine sa seconde passe.
        e.ligne(`CaseVueDessusHumalis(scene = ${chaineKotlin(noeud.scene)}, rang = ${noeud.rang}, largeur = ${noeud.largeur}.0, hauteur = ${noeud.hauteur}.0, largeurScene = ${noeud.largeurScene}.0)`);
        return;
      case 'forme':
        return;
      case 'carte':
        return this.ecrireCarte(e, noeud);
      case 'marqueur':
        return;
      case 'codeDocumentation':
        e.ligne(`Text(${chaineKotlin(noeud.code)}, fontFamily = FontFamily.Monospace, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.fillMaxWidth().background(MaterialTheme.colorScheme.surfaceVariant, RoundedCornerShape(8.dp)).padding(12.dp))`);
        return;
      case 'tableauDocumentation': {
        const ligne = (l: Valeur[]) => `listOf(${l.map((c) => this.valeurs.t(c)).join(', ')})`;
        e.ligne(`TableauHumalis(${this.valeurs.t(noeud.legende)}, ${ligne(noeud.colonnes)}, listOf(${noeud.rangees.map(ligne).join(', ')}))`);
        return;
      }
    }
  }

  /** Vrai si le composant natif d'Android s'est écrit ; sinon, le bloc s'écrit comme son équivalent simple. */
  private ecrireNatif(e: EcrivainKotlin, n: Extract<NoeudVue, { type: 'bloc' }>): boolean {
    const natif = n.natif!;
    switch (natif.genre) {
      case 'vide': {
        const texte = (v: NoeudVue | undefined) => (v && v.type === 'element' ? this.valeurs.t(v.contenu) : '""');
        const icone = natif.icone ?? 'boite';
        this.app.icones.add(icone);
        e.ligne(`EtatVideHumalis(${texte(n.corps[0])}, ${n.corps[1] ? texte(n.corps[1]) : 'null'}, Icones.${nomKotlin(icone)})`);
        return true;
      }
      case 'actualiser':
        // Écrit dans la page, il devient le geste de tirer vers le bas ; ailleurs, un bouton.
        return this.ecran.vue.includes(n) && this.actualisation() !== undefined;
      case 'glisser':
        // Hors d'une boucle, l'action reste un bouton ; dans une boucle, la ligne glisse (voir la répétition).
        return this.dansGlisser;
      default:
        return false;
    }
  }

  // ─── Les jeux (src/cibles/android/jeux.ts) ───────────────────────────────

  /** Un son ou une image d'un jeu, recopié dans assets/ : son nom. */
  ressource(chemin: string): string {
    return this.app.ressource(nomDeLaCopie(chemin));
  }

  /** Une scène : SceneHumalis, et ses formes relues dans une fonction à chaque dessin. */
  private ecrireScene(e: EcrivainKotlin, noeud: SceneRI): void {
    if (noeud.troisD) {
      // Une scène 3d : OpenGL ES 3.0 (Jeux3D.kt) ; ses matériaux sont relus avec ses formes.
      const materiaux = (noeud.materiaux ?? []).map((m) => `${chaineKotlin(m.nom)} to Materiau3dJeu(${[
        m.couleur ? `couleur = ${this.valeurs.t(m.couleur)}` : '',
        m.metal ? `metal = nombre(${this.valeurs.x(m.metal)})` : '',
        m.rugosite ? `rugosite = nombre(${this.valeurs.x(m.rugosite)})` : '',
        m.texture !== undefined ? `texture = ${chaineKotlin(this.app.ressource(nomDeLaCopie(m.texture)))}` : '',
        m.relief !== undefined ? `relief = ${chaineKotlin(this.app.ressource(nomDeLaCopie(m.relief)))}` : '',
        m.carteRugosite !== undefined ? `carteRugosite = ${chaineKotlin(this.app.ressource(nomDeLaCopie(m.carteRugosite)))}` : '',
        m.repetition ? `repetition = nombre(${this.valeurs.x(m.repetition)})` : '',
        m.lueur ? `lueur = nombre(${this.valeurs.x(m.lueur)})` : '',
        m.couleurLueur ? `couleurLueur = ${this.valeurs.t(m.couleurLueur)}` : '',
        m.transparence ? `transparence = nombre(${this.valeurs.x(m.transparence)})` : '',
        m.decoupe ? 'decoupe = true' : '',
        m.vernis ? `vernis = nombre(${this.valeurs.x(m.vernis)})` : '',
        m.velours ? `velours = nombre(${this.valeurs.x(m.velours)})` : '',
        m.translucidite ? `translucidite = nombre(${this.valeurs.x(m.translucidite)})` : '',
        m.refraction ? `refraction = nombre(${this.valeurs.x(m.refraction)})` : '',
      ].filter(Boolean).join(', ')})`);
      const avecBandeau = Boolean(noeud.bandeauMesures || this.app.mesurer);
      const avecMesures = Boolean(avecBandeau || noeud.mesurer);
      const reglages3d = [
        `id = ${chaineKotlin(noeud.id)}`,
        `largeur = ${noeud.largeur}.0`,
        `hauteur = ${noeud.hauteur}.0`,
        `description = ${this.valeurs.t(noeud.description)}`,
        ...(noeud.fond ? [`fond = ${this.valeurs.t(noeud.fond)}`] : []),
        ...(noeud.ciel ? ['ciel = true'] : []),
        ...(noeud.vent ? [`vent = floatArrayOf(${noeud.vent.x}f, ${noeud.vent.z}f, ${noeud.vent.force}f)`] : []),
        ...(avecMesures ? ['mesurer = true'] : []),
        // La chaîne d'image et ses réglages (absents sans « rendu realiste »).
        ...(noeud.realiste ? [`realiste = ${realisteKotlinRI(noeud.realiste, (c) => this.app.ressource(c))}`] : []),
        // La lumière indirecte cuite à la compilation (absente sans « lumiere indirecte »).
        ...(noeud.indirecte ? [`indirecte = ${chaineKotlin(this.app.ressource(nomLumiereScene(noeud.id)))}`] : []),
        ...(noeud.indirecte?.suitLeSoleil ? ['suitSoleil = true'] : []),
        ...(noeud.corps.some((n) => (n as FormeRI).type === 'forme' && (n as FormeRI).genre === 'reflets') ? ['lieux = true'] : []),
        `materiaux = { mapOf(${materiaux.join(', ')}) }`,
        // Le monde de la physique (Jolt), et sa gravité relue à chaque image.
        ...(noeud.physique ? ['physique = { MondePhysiqueHumalis() }', `gravite = { ${noeud.gravite ? `nombre(${this.valeurs.x(noeud.gravite)})` : '9.81'} }`] : []),
        ...(this.ecran.sequences?.length
          ? [`sequence = { ${sequencesKotlin(
              this.ecran.sequences,
              (v) => this.valeurs.x(v),
              !/"type":"jouerSequence"/.test(JSON.stringify(this.ecran.gestionnaires)),
            )} }`]
          : []),
      ];
      this.avecParDessus(e, noeud, () => e.bloc(`Scene3dHumalis(${reglages3d.join(', ')}) {`, () => {
        e.ligne('val formes = mutableListOf<Forme3dJeu>()');
        this.dansScene3d = true;
        try {
          this.ecrireFormes(e, noeud.corps);
        } finally {
          this.dansScene3d = false;
        }
        e.ligne('formes');
      }));
      return;
    }
    const avecBandeau = Boolean(noeud.bandeauMesures || this.app.mesurer);
    const avecMesures = Boolean(avecBandeau || noeud.mesurer);
    const touche = this.jeu.touches.get(noeud.id);
    const reglages = [
      `id = ${chaineKotlin(noeud.id)}`,
      `largeur = ${noeud.largeur}.0`,
      `hauteur = ${noeud.hauteur}.0`,
      `description = ${this.valeurs.t(noeud.description)}`,
      ...(noeud.fond ? [`fond = ${this.valeurs.t(noeud.fond)}`] : []),
      ...(this.jeu.boucle ? ['boucle = true'] : []),
      ...(sceneAnimee(noeud) ? ['anime = true'] : []),
      ...(avecMesures ? ['mesurer = true'] : []),
      ...(touche ? [`touche = { portee.launch { ${this.appelFonction(touche)} } }`] : []),
    ];
    this.avecParDessus(e, noeud, () => e.bloc(`SceneHumalis(${reglages.join(', ')}) {`, () => {
      e.ligne('val formes = mutableListOf<FormeJeu>()');
      this.ecrireFormes(e, noeud.corps);
      e.ligne('formes');
    }));
  }

  /** Vrai pendant l'écriture des formes d'une scène 3d (la forme « dessus » y est une Forme3dJeu). */
  private dansScene3d = false;

  /**
   * « par-dessus la scene » : la scène et, dans la même Box, ParDessusHumalis avec une place par place
   * écrite. En bas, le premier écrit est au bord : écrit en dernier dans la colonne, lu en premier par TalkBack
   * (traversalIndex). Sans le bloc, la scène seule, comme avant.
   */
  private avecParDessus(e: EcrivainKotlin, noeud: SceneRI, scene: () => void): void {
    const avecBandeau = Boolean(noeud.bandeauMesures || this.app.mesurer);
    if (!noeud.parDessus?.length && !avecBandeau) return scene();
    const alignements: Record<PlaceEcran, [string, string]> = {
      'haut-gauche': ['Alignment.TopStart', 'Alignment.Start'], haut: ['Alignment.TopCenter', 'Alignment.CenterHorizontally'], 'haut-droite': ['Alignment.TopEnd', 'Alignment.End'],
      gauche: ['Alignment.CenterStart', 'Alignment.Start'], centre: ['Alignment.Center', 'Alignment.CenterHorizontally'], droite: ['Alignment.CenterEnd', 'Alignment.End'],
      'bas-gauche': ['Alignment.BottomStart', 'Alignment.Start'], bas: ['Alignment.BottomCenter', 'Alignment.CenterHorizontally'], 'bas-droite': ['Alignment.BottomEnd', 'Alignment.End'],
    };
    e.bloc('Box {', () => {
      scene();
      if (noeud.parDessus?.length) {
        e.bloc(`ParDessusHumalis(scene = ${chaineKotlin(noeud.id)}, modifier = Modifier.matchParentSize()) {`, () => {
          const rangees = [PLACES_ECRAN.slice(0, 3), PLACES_ECRAN.slice(3, 6), PLACES_ECRAN.slice(6)];
          for (const [r, rangee] of rangees.entries()) {
            e.bloc(rangee[0] === 'gauche' ? `RangeeHumalis(milieu = true, rang = ${r}) {` : `RangeeHumalis(rang = ${r}) {`, () => {
              for (const place of rangee) {
                const entrees = noeud.parDessus!.filter((x) => x.place === place);
                if (entrees.length === 0) continue;
                const enBas = place.startsWith('bas');
                const [boite, colonne] = alignements[place];
                e.bloc(`PlaceHumalis(${boite}, ${colonne}, rang = ${rangee.indexOf(place)}) {`, () => {
                  const ordre = enBas ? [...entrees].reverse() : entrees;
                  for (const entree of ordre) {
                    if (!enBas) this.ecrireNoeud(e, entree.noeud);
                    else e.bloc(`Box(Modifier.semantics { traversalIndex = ${entrees.indexOf(entree)}f }) {`, () => this.ecrireNoeud(e, entree.noeud));
                  }
                });
              }
            });
          }
        });
      }
      if (avecBandeau) {
        const place = placeBandeauMesures((noeud.parDessus ?? []).map((x) => x.place));
        e.ligne(`BandeauMesuresHumalis(scene = ${chaineKotlin(noeud.id)}, place = ${chaineKotlin(place)}, modifier = Modifier.matchParentSize())`);
      }
    });
  }

  /** Une entrée d'une liste : sa puce ou son numéro, puis son contenu. */
  private ecrirePuce(e: EcrivainKotlin, puce: string, contenu: () => void): void {
    e.bloc('Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {', () => {
      e.ligne(puce);
      e.bloc('Column(Modifier.weight(1f)) {', contenu);
    });
  }

  private ecrireFormes(e: EcrivainKotlin, noeuds: NoeudVue[], cible = 'formes'): void {
    const avant = new Map(this.portee.variables);
    for (const n of noeuds) {
      this.ligneCourante = n.ligne;
      if (n.type === 'forme') e.ligne(`${cible}.add(${this.formeKotlin(n)})`);
      else if (n.type === 'condition') {
        e.ligne(`if (${this.valeurs.b(n.test)}) {`);
        e.indenter(() => this.ecrireFormes(e, n.alors, cible));
        if (n.sinon.length > 0) {
          e.ligne('} else {');
          e.indenter(() => this.ecrireFormes(e, n.sinon, cible));
        }
        e.ligne('}');
      } else if (n.type === 'repetition') {
        const nom = nomKotlin(n.variable);
        const dehors = new Map(this.portee.variables);
        this.portee.variables.set(n.variable, nom);
        e.bloc(`for (${nom} in liste(${this.valeurs.x(n.liste)})) {`, () => this.ecrireFormes(e, n.corps, cible));
        this.portee.variables.clear();
        for (const [k, v] of dehors) this.portee.variables.set(k, v);
      } else if (n.type === 'locale') {
        const nom = nomKotlin(n.nom);
        e.ligne(`val ${nom}: Any? = ${this.valeurs.x(n.valeur)}`);
        this.portee.variables.set(n.nom, nom);
      }
    }
    this.portee.variables.clear();
    for (const [k, v] of avant) this.portee.variables.set(k, v);
  }

  /** Une forme d'une scène 3d : Forme3dJeu (Jeux3D.kt). */
  private forme3dKotlin(f: FormeRI): string {
    const n = (v: Valeur | undefined) => (v ? `nombre(${this.valeurs.x(v)})` : undefined);
    const genre = { vue: 'vue', poursuite: 'suit', modele: 'mod', modeles: 'mods', cube: 'cube', sphere: 'sphere', plan: 'plan', terrain: 'terrain', zone: 'zone', morceau: 'morceau', soleil: 'soleil', lumiere: 'lum', ambiante: 'amb', natif: 'natif', ciel: 'ciel', brouillard: 'brouillard', vehicule: 'veh', personnage: 'perso', navigation: 'nav', miseAuPoint: 'map' }[f.genre as string] ?? f.genre;
    const sansPlace = f.genre === 'navigation' || f.genre === 'miseAuPoint' || f.genre === 'soleil' || f.genre === 'ambiante' || f.genre === 'poursuite' || f.genre === 'ciel' || f.genre === 'brouillard' || f.genre === 'modeles' || f.genre === 'acoustique' || (f.genre === 'son' && f.suivi !== undefined);
    const champs: [string, string | undefined][] = [
      ['genre', chaineKotlin(genre)],
      ['x', sansPlace ? undefined : n(f.x)], ['y', sansPlace ? undefined : n(f.y)], ['z', n(f.z)],
      ['l', n(f.largeur)], ['h', n(f.hauteur)], ['p', f.genre === 'lumiere' ? undefined : n(f.profondeur)], ['r', n(f.rayon)], ['e', n(f.echelle)],
      ['rx', n(f.rotation3?.[0])], ['ry', n(f.rotation3?.[1])], ['rz', n(f.rotation3?.[2])],
      ['couleur', f.couleur ? this.valeurs.t(f.couleur) : undefined],
      ['materiau', f.materiau !== undefined ? chaineKotlin(f.materiau) : undefined],
      ['modele', (f.genre === 'modele' || f.genre === 'vehicule' || f.genre === 'modeles') && f.fichier !== undefined ? chaineKotlin(this.app.ressource(`${nomDeLaCopie(f.fichier)}.hmod`)) : undefined],
      ['animation', f.animationModele ? this.valeurs.t(f.animationModele) : undefined],
      ['suivi', f.suivi ? this.valeurs.x(f.suivi) : undefined],
      ['d', n(f.distance)], ['champ', f.genre === 'projecteur' ? (n(f.angle) ?? '45.0') : n(f.champ)], ['focale', n(f.focale)], ['ouverture', n(f.ouverture)],
      ['cx', n(f.cible?.[0])], ['cy', n(f.cible?.[1])], ['cz', n(f.cible?.[2])],
      ['dx', n(f.direction?.[0])], ['dy', n(f.direction?.[1])], ['dz', n(f.direction?.[2])],
      ['i', n(f.intensite)], ['portee', f.genre === 'lumiere' ? n(f.portee) : (f.genre === 'projecteur' || f.genre === 'panneau') ? (n(f.portee) ?? '15.0') : f.genre === 'son' ? (n(f.portee) ?? 'FormulesSonHumalis.PORTEE_DEFAUT') : undefined],
      ['natif', f.natif ? chaineKotlin(f.natif.nom) : undefined],
      ['reglages', f.natif?.reglages.length ? `mapOf(${f.natif.reglages.map((r) => `${chaineKotlin(r.nom)} to nombre(${this.valeurs.x(r.valeur)})`).join(', ')})` : undefined],
      // Le rôle dans la physique, la ligne qui reconnaît le corps, sa masse, sa matière, ses roues.
      ['ph', f.physique ? (f.physique === 'mobile' ? '1' : '0') : undefined],
      ['k', f.physique || f.genre === 'son' ? String(f.cle ?? f.ligne) : f.genre === 'dessus' ? String(f.cle ?? 0) : undefined],
      ['masse', n(f.masse)], ['rebond', n(f.rebond)], ['frottement', n(f.frottement)],
      ['roues', f.roues ? String(f.roues.nombre) : undefined], ['rayonRoues', f.roues ? n(f.roues.rayon) : undefined],
      ['st', f.sansTraverser ? 'true' : undefined],
      ['ombres', f.ombres ? 'true' : undefined],
      ['porteeOmbres', n(f.porteeOmbres)],
      ['sansOmbre', f.sansOmbre ? 'true' : undefined],
      ['feuillage', f.feuillage ? 'true' : undefined],
      ['heure', n(f.heure)],
      ['nuages', n(f.nuages)],
      ['cielImage', f.genre === 'ciel' && f.fichier !== undefined ? chaineKotlin(this.app.ressource(`${nomDeLaCopie(f.fichier)}.hciel`)) : undefined],
      ['debut', n(f.debut)],
      ['fin', n(f.fin)],
      ['fondu', n(f.fonduAnimation)],
      ['melange1', f.melangeAnimation ? this.valeurs.t(f.melangeAnimation.premiere) : undefined],
      ['melange2', f.melangeAnimation ? this.valeurs.t(f.melangeAnimation.seconde) : undefined],
      ['melangeFacteur', f.melangeAnimation ? n(f.melangeAnimation.facteur) : undefined],
      ['sansBoucle', f.sansBoucle ? 'true' : undefined],
      ['vitesseAnim', n(f.vitesseAnimation)],
      ['terrain', f.genre === 'terrain' && f.fichier !== undefined ? chaineKotlin(this.app.ressource(`${nomDeLaCopie(f.fichier)}.hterr`)) : undefined],
      ['terrainFichier', f.genre === 'terrain' && f.fichier !== undefined ? chaineKotlin(f.fichier) : undefined],
      ['materiauPente', f.materiauPente !== undefined ? chaineKotlin(f.materiauPente) : undefined],
      ['modeleLointain', (f.genre === 'modele' || f.genre === 'modeles') && f.modeleLointain !== undefined ? chaineKotlin(this.app.ressource(`${nomDeLaCopie(f.modeleLointain)}.hmod`)) : undefined],
      ['distanceLointain', n(f.distanceLointain)],
      ['porteeInstances', f.genre === 'modeles' ? n(f.portee) : undefined],
      ['sourceInstances', f.genre === 'modeles' && f.sourceInstances ? this.valeurs.x(f.sourceInstances) : undefined],
      // Le son 3d (Son3D.kt).
      ['son', f.genre === 'son' && f.fichier !== undefined ? chaineKotlin(this.app.ressource(f.fichier)) : undefined],
      ['volume', f.genre === 'son' ? n(f.volume) : undefined],
      ['ambiance', f.genre === 'acoustique' && f.ambiance !== undefined ? chaineKotlin(f.ambiance) : undefined],
      ['reverberation', f.genre === 'acoustique' ? n(f.reverberation) : undefined],
      ['murs', f.genre === 'acoustique' && f.mursEtouffent ? 'true' : undefined],
      ['nomZone', (f.genre === 'zone' || f.genre === 'morceau') && f.nomZone !== undefined ? chaineKotlin(f.nomZone) : undefined],
      ['morceau', f.genre === 'morceau' && f.fichier !== undefined ? chaineKotlin(this.app.ressource(nomDeLaCopie(f.fichier))) : undefined],
      ['toujours', f.genre === 'morceau' && f.toujours ? 'true' : undefined],
      ['hauteurVue', f.genre === 'dessus' ? n(f.distance) : undefined],
      // La carte navigable de la scène (sur la ligne « navigation ») ou d'un morceau.
      ['navigation', f.carteNavigation !== undefined ? chaineKotlin(this.app.ressource(f.carteNavigation)) : undefined],
      // Le flou de la mise au point.
      ['flou', f.genre === 'miseAuPoint' ? n(f.flou) : undefined],
      // La force des vagues de l'eau.
      ['vagues', f.genre === 'eau' ? n(f.vagues) : undefined],
      ['rayons', f.genre === 'brouillard' && f.rayons ? 'true' : undefined],
      ['ancre', f.ancre !== undefined ? chaineKotlin(f.ancre) : undefined],
    ];
    if (f.genre === 'zone' && f.corps) {
      const eZone = new EcrivainKotlin();
      this.ecrireFormes(eZone, f.corps, 'formesZone');
      const bloc = `{ val formesZone = mutableListOf<Forme3dJeu>(); ${eZone.texte().trim().replace(/\n+/g, '; ')}; formesZone }`;
      champs.push(['corpsZone', bloc]);
    }
    return `Forme3dJeu(${champs.filter(([, v]) => v !== undefined).map(([k, v]) => `${k} = ${v}`).join(', ')})`;
  }

  private formeKotlin(f: FormeRI): string {
    if (GENRES_3D.has(f.genre) || (f.genre === 'dessus' && this.dansScene3d)) return this.forme3dKotlin(f);
    // La vue de dessus d'une scène 2d : son rang dans q.
    if (f.genre === 'dessus') return `FormeJeu(genre = 'd', q = ${f.cle ?? 0})`;
    const n = (v: Valeur) => `nombre(${this.valeurs.x(v)})`;
    if (f.genre === 'camera') return `FormeJeu(genre = 'k', l = ${n(f.mondeLargeur!)}, h = ${n(f.mondeHauteur!)}, suivi = ${this.valeurs.x(f.suivi!)}${f.zoom ? `, z = ${n(f.zoom)}` : ''})`;
    if (f.genre === 'tuiles') return `FormeJeu(genre = 'u', x = ${n(f.x)}, y = ${n(f.y)}, carte = ${chaineKotlin(f.fichier ?? '')})`;
    const genres: Partial<Record<FormeRI['genre'], string>> = { rectangle: 'r', cercle: 'c', ligne: 'l', image: 'i', texte: 't', camera: 'k', tuiles: 'u', animation: 'a', particules: 'p' };
    const champs: string[] = [`genre = '${genres[f.genre] ?? 'r'}'`, `x = ${n(f.x)}`, `y = ${n(f.y)}`];
    if (f.largeur) champs.push(`l = ${n(f.largeur)}`);
    if (f.hauteur) champs.push(`h = ${n(f.hauteur)}`);
    if (f.rayon) champs.push(`r = ${n(f.rayon)}`);
    if (f.x2) champs.push(`x2 = ${n(f.x2)}`);
    if (f.y2) champs.push(`y2 = ${n(f.y2)}`);
    if (f.genre === 'texte' && f.contenu) champs.push(`texte = ${this.valeurs.t(f.contenu)}`, `taille = ${f.taille ?? 20}.0`);
    if (f.genre === 'image' || f.genre === 'animation') champs.push(`source = ${f.locale !== undefined ? chaineKotlin(this.app.ressource(nomDeLaCopie(f.locale))) : f.contenu ? this.valeurs.t(f.contenu) : '""'}`);
    if (f.couleur) champs.push(`couleur = ${this.valeurs.t(f.couleur)}`);
    if (f.rotation) champs.push(`angle = ${n(f.rotation)}`);
    if (f.opacite) champs.push(`opacite = ${n(f.opacite)}`);
    if (f.case) champs.push(`kase = ${n(f.case.numero)}`, `total = ${f.case.total}`);
    if (f.cases) champs.push(`ka = ${n(f.cases.debut)}`, `kb = ${n(f.cases.fin)}`, `vitesse = ${n(f.cases.vitesse)}`);
    if (f.nombre) champs.push(`nombre = ${n(f.nombre)}`);
    if (f.duree) champs.push(`duree = ${n(f.duree)}`);
    if (f.source !== undefined) champs.push(`q = ${f.source}`);
    return `FormeJeu(${champs.join(', ')})`;
  }

  private appelFonction(f: Fonction): string {
    return `${f.nom}(${f.parametres.map((p) => this.portee.variables.get(p) ?? nomKotlin(p)).join(', ')})`;
  }

  /** Ce qu'un clic déclenche : les fonctions des événements, avec les variables des boucles. */
  private auClic(id: string): string | undefined {
    const fonctions = this.clics.get(id);
    if (!fonctions?.length) return undefined;
    return `portee.launch { ${fonctions.map((f) => `${f.nom}(${f.parametres.map((p) => this.portee.variables.get(p) ?? nomKotlin(p)).join(', ')})`).join('; ')} }`;
  }

  private texteDe(noeud: Extract<NoeudVue, { type: 'element' }>): string {
    const ecrit = this.valeurs.t(noeud.contenu);
    const change = this.textesChanges.get(noeud.id);
    return change ? `(${change} ?: ${ecrit})` : ecrit;
  }

  private ecrireElement(e: EcrivainKotlin, noeud: Extract<NoeudVue, { type: 'element' }>): void {
    const options = noeud.options;
    switch (noeud.genre) {
      case 'titre':
      case 'soustitre':
      case 'texte': {
        const sorte: SorteVue = 'texte';
        const css = this.css(noeud.classes, 'texte', noeud.classesSi);
        const style = styleTexte(options, noeud.genre === 'titre' ? `titre${noeud.niveau ?? 1}` : noeud.genre, css.texte);
        const m = modificateurs(options, sorte, css);
        const semantique = noeud.genre === 'texte' ? (noeud.annonce ? '.semantics { liveRegion = LiveRegionMode.Polite }' : '') : '.semantics { heading() }';
        const modificateur = m || semantique ? `modifier = Modifier${m}${semantique}` : '';
        e.ligne(`${noeud.miseEnForme ? 'TexteMisEnFormeHumalis' : 'Text'}(${this.texteDe(noeud)}, ${style}${modificateur}`.replace(/, $/, '') + ')');
        return;
      }
      case 'image':
        return this.ecrireImage(e, noeud);
      case 'bouton':
        return this.ecrireBouton(e, noeud);
      case 'lien':
        return this.ecrireLien(e, noeud);
      case 'champ':
        return this.ecrireChamp(e, noeud);
    }
  }

  /** L'adresse d'une image (le nom de sa copie dans l'application, ou celle que la page donne) et ce que TalkBack en lit. */
  private sourceDImage(noeud: Extract<NoeudVue, { type: 'element' }>): { source: string; description: string } {
    const locale = noeud.image?.locale;
    const source = locale ? chaineKotlin(this.app.ressource(nomDeLaCopie(locale))) : this.valeurs.t(noeud.contenu);
    return { source, description: noeud.image?.description ? this.valeurs.t(noeud.image.description) : 'null' };
  }

  private ecrireImage(e: EcrivainKotlin, noeud: Extract<NoeudVue, { type: 'element' }>): void {
    const { source, description } = this.sourceDImage(noeud);
    const proportions = noeud.image?.proportions ? `.aspectRatio(${noeud.image.proportions[0]}f / ${noeud.image.proportions[1]}f)` : '';
    const m = modificateurs(noeud.options, 'image', this.css(noeud.classes, 'autre', noeud.classesSi));
    const zoom = noeud.image?.zoom ? `.zoomHumalis(${source})` : '';
    e.ligne(`ImageHumalis(${source}, ${description}, Modifier.fillMaxWidth()${proportions}${m}${zoom}${proportions ? ', remplir = true' : ''})`);
  }

  private ancre(nom: string): string {
    return `ancre${majuscule(nomKotlin(nom))}`;
  }

  /** Aller à une ancre : sur cette page, la page descend ; sur une autre, on y va puis elle descend. */
  allerAncre(page: string | undefined, ancre: string, args?: ArgumentsPage): string | undefined {
    if (page === undefined || page === this.ecran.nom) return this.ancres.has(ancre) ? `portee.launch { allerAncre(${chaineKotlin(ancre)}) }` : undefined;
    const route = this.route(page, args);
    return route ? `Routes.ancre = ${chaineKotlin(ancre)}; allerVers(nav, ${route})` : undefined;
  }

  /** Un message de Humalis (« Fermer »), dans chaque langue du site s'il en a plusieurs. */
  private fixe(fr: string): string {
    return this.app.langues ? messageKotlin(fr, { langues: this.app.langues.map((code) => ({ code })) } as never) : chaineKotlin(fr);
  }

  /** La description d'un élément : son texte avec ses valeurs, sinon le texte fixe dans la langue courante. */
  private decrite(r: Reglages): string {
    return r.descriptionValeur ? this.valeurs.t(r.descriptionValeur) : this.enLangues(r.description!, r.descriptionLangues);
  }

  /** Un texte fixe, et ses versions dans les autres langues du site. */
  private enLangues(texte: string, versions?: { code: string; texte: string }[]): string {
    if (!versions || versions.length < 2) return chaineKotlin(texte);
    return `t(mapOf(${versions.map((v) => `${chaineKotlin(v.code)} to ${chaineKotlin(v.texte)}`).join(', ')}))`;
  }

  /**
   * Ce que le CSS des classes donne à cet élément. Un style écrit en Kotlin (« fun Modifier.carte() ») passe
   * avant le CSS traduit de la même classe : il est posé en premier, autour de l'élément.
   */
  private css(classes: string[] | undefined, sorte: 'texte' | 'bouton' | 'bloc' | 'autre', si: ClassesSi[] = [], enMorceaux = tropDeStyles(si.map((c) => c.si)), dehors = true): StyleCompose {
    const refuser = () => this.refuser(`${refusStyleConditionnel(si.flatMap((c) => c.classes))} Ici,`);
    if (dehors && enMorceaux) {
      if (tropDeStyles(si.map((c) => c.si), CAS_PAR_PROPRIETE)) { refuser(); return this.css(classes, sorte); }
      // Beaucoup de conditions : chaque propriété ne suit que celles qui la changent.
      const style = this.css(classes, sorte, si, true, false);
      const morceaux = [...style.texte.values(), ...Object.values(style.morceaux!).flat(), style.fond ?? '', style.forme ?? '', style.bordure ?? ''];
      if (morceaux.some((m) => m.split('if (').length - 1 > CHOIX_PAR_PROPRIETE)) refuser();
      return style;
    }
    if (si.length > 0) {
      // Le style est calculé avec et sans la classe, et l'application choisit selon la condition.
      const [premiere, ...autres] = si;
      // Une condition que celle-ci rend impossible ne se demande pas dans ce cas.
      const alors = this.css([...(classes ?? []), ...premiere!.classes], sorte, autres.filter((c) => !seExcluent(c.si, premiere!.si)), enMorceaux, false);
      return styleSelon(this.valeurs.b(premiere!.si), alors, this.css(classes, sorte, autres, enMorceaux, false));
    }
    const table = this.app.stylesNatifs;
    const natives = (classes ?? []).flatMap((c) => {
      const fonction = table?.get(nomStyleNatif(c.replace(/^android:/, '')));
      return fonction ? [{ classe: c, fonction }] : [];
    });
    const style = this.app.css.style((classes ?? []).filter((c) => !natives.some((n) => n.classe === c)), sorte, sorte === 'bloc' && this.blocPlein, enMorceaux);
    const posees = natives.map((n) => `.${n.fonction}()`).join('');
    if (style.morceaux) style.morceaux.dehors.unshift(posees);
    return natives.length ? { ...style, dehors: posees + style.dehors } : style;
  }

  /** Une vue Kotlin écrite à la main : les propriétés de la page passent par leur nom, au type de ses paramètres. */
  private ecrireVueKotlin(e: EcrivainKotlin, noeud: Extract<NoeudVue, { type: 'composant' }>, vue: VueNatifKt): void {
    const donnes = new Set<string>();
    const args: string[] = [];
    for (const p of noeud.proprietes) {
      const parametre = parametreKt(vue, p.nom);
      if (!parametre) {
        this.app.erreur(noeud.ligne, `« ${p.nom} » n'est pas un paramètre de la vue Kotlin « ${noeud.nom} » (paramètres : ${vue.parametres.map((x) => x.nom).join(', ') || 'aucun'}).`);
        return;
      }
      donnes.add(parametre.nom);
      args.push(`${parametre.nom} = ${convertirKt(this.valeurs.x(p.valeur), parametre.genre)}`);
    }
    const manquants = vue.parametres.filter((p) => !p.facultatif && !donnes.has(p.nom)).map((p) => `« ${p.nom} »`);
    if (manquants.length) {
      this.app.erreur(noeud.ligne, `la vue Kotlin « ${noeud.nom} » attend aussi ${manquants.join(', ')} : donnez-${manquants.length > 1 ? 'les' : 'le'} dans la page, ou une valeur par défaut dans la fonction.`);
      return;
    }
    e.ligne(`${vue.nom}(${args.join(', ')})`);
  }

  private icone(nom: string, description = 'null', taille = 20, teinte?: string, choix?: Valeur): string {
    // « icone ("soleil" si theme est sombre sinon "lune") » : la même icône, dont le dessin suit le choix.
    if (choix) for (const n of iconesDuChoix(choix)) this.app.icones.add(n);
    else this.app.icones.add(nom);
    const dessin = choix ? codeDuChoix(choix, (t) => this.valeurs.b(t), (n) => `Icones.${nomKotlin(n)}`, (c, a, b) => `(if (${c}) ${a} else ${b})`) : `Icones.${nomKotlin(nom)}`;
    return `Icon(${dessin}, ${description}, Modifier.size(${taille}.dp)${teinte ? `, tint = ${teinte}` : ''})`;
  }

  /** Ce que fait un bouton : ses événements, sinon l'envoi de son formulaire. */
  private actionDuBouton(noeud: Extract<NoeudVue, { type: 'element' }>): string | undefined {
    const action = this.auClic(noeud.id), formulaire = this.formulaireDe.get(noeud.id);
    return action ?? (formulaire !== undefined ? this.envoiDuFormulaire(formulaire) : undefined);
  }

  private envoiDuFormulaire(formulaire: string): string | undefined {
    const f = this.soumissions.get(formulaire);
    return f && `portee.launch { ${f.nom}(${f.parametres.map((p) => this.portee.variables.get(p) ?? nomKotlin(p)).join(', ')}) }`;
  }

  /** Dans un champ d'une ligne, la touche ✓ du clavier envoie le formulaire, comme « Entrée » sur le web et sur iPhone. */
  private envoiDuChamp(noeud: Extract<NoeudVue, { type: 'element' }>): string | undefined {
    const formulaire = this.formulaireDe.get(noeud.id);
    return formulaire !== undefined && UNE_LIGNE.has(noeud.saisie?.sorte ?? 'texte') ? this.envoiDuFormulaire(formulaire) : undefined;
  }

  private ecrireBouton(e: EcrivainKotlin, noeud: Extract<NoeudVue, { type: 'element' }>): void {
    const action = this.actionDuBouton(noeud);
    const desactive = noeud.desactive === true ? 'enabled = false, ' : noeud.desactive ? `enabled = !(${this.valeurs.b(noeud.desactive)}), ` : '';
    const options = noeud.options;
    const valeur = (n: string) => options.find((o) => o.nom === n)?.valeur;
    const css = this.css(noeud.classes, 'bouton', noeud.classesSi);
    const icone = noeud.reglages?.icone;
    const texte = this.texteDe(noeud);
    if (icone && noeud.reglages?.seule) {
      // « bouton icone … avec nom "Thème" et description "…" » : TalkBack lit la description, comme sur le web.
      const lu = noeud.reglages.description !== undefined ? this.decrite(noeud.reglages) : texte;
      e.bloc(`IconButton(onClick = {${action ? ` ${action} ` : ''}}${parametre(desactive)}${parametre(modificateur(modificateurs(options, 'bouton', css)))}) {`, () => e.ligne(this.icone(icone, lu, 24, undefined, noeud.reglages?.iconeValeur)));
      return;
    }
    const fond = valeur('fond');
    const couleurs =
      fond && fond !== 'translucide'
        ? `colors = ButtonDefaults.buttonColors(containerColor = Couleurs.${nomKotlin(fond)}.lue(), contentColor = Couleurs.encre${majuscule(nomKotlin(fond))}.lue()), `
        : css.fond
          ? `colors = ButtonDefaults.buttonColors(containerColor = ${css.fond}${css.texte.has('color') ? `, contentColor = ${css.texte.get('color')}` : ''}), `
          : '';
    const forme = formeBouton(valeur('bordure')) || (css.forme ? `shape = ${css.forme}, ` : '');
    const bordure = css.bordure ? `border = ${css.bordure}, ` : '';
    const genre = valeur('style') === 'secondaire' || valeur('variante') === 'secondaire' ? 'OutlinedButton' : 'Button';
    // « bouton "E" avec description "Ouvrir le profil" » : TalkBack lit la description au lieu du texte.
    const r = noeud.reglages;
    const nomLu = (r?.description !== undefined ? `.semantics { contentDescription = ${this.decrite(r)} }` : '')
      // « avec enfonce si … » : TalkBack annonce « sélectionné ».
      + (noeud.enfonce !== undefined ? `.semantics { selected = ${noeud.enfonce === true ? 'true' : this.valeurs.b(noeud.enfonce)} }` : '');
    e.bloc(`${genre}(onClick = {${action ? ` ${action} ` : ''}}${parametre(desactive)}${parametre(couleurs)}${parametre(forme)}${parametre(bordure)}${parametre(modificateur(modificateurs(options, 'bouton', css) + nomLu))}) {`, () => {
      if (icone) {
        e.ligne(this.icone(icone, 'null', 20, undefined, noeud.reglages?.iconeValeur));
        e.ligne('Spacer(Modifier.width(8.dp))');
      }
      const style = styleTexte(options, 'bouton', css.texte).replace(/, $/, '');
      e.ligne(`Text(${texte}${style ? `, ${style}` : ''})`);
    });
  }

  private ecrireLien(e: EcrivainKotlin, noeud: Extract<NoeudVue, { type: 'element' }>): void {
    const lu = this.actionDuLien(noeud);
    if (lu === null) return;
    const action = lu;
    const icone = noeud.reglages?.icone;
    const css = this.css(noeud.classes, 'texte', noeud.classesSi);
    const m = modificateurs(noeud.options, 'lien', css);
    const style = styleTexte(noeud.options, 'lien', new Map([...css.texte].filter(([nom]) => nom !== 'color')));
    const contenu = `Text(${this.texteDe(noeud)}, ${style}color = MaterialTheme.colorScheme.primary, textDecoration = TextDecoration.Underline)`;
    if (!icone) {
      e.ligne(`${contenu.replace(/\)$/, `, modifier = Modifier.clickable(role = Role.Button) { ${action ?? ''} }${m})`)}`);
      return;
    }
    e.bloc(`Row(Modifier.clickable(role = Role.Button) { ${action ?? ''} }${m}, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {`, () => {
      e.ligne(this.icone(icone, 'null', 20, 'MaterialTheme.colorScheme.primary'));
      e.ligne(contenu);
    });
  }

  /** Ce que fait un lien (ses événements, puis la page, l'ancre ou l'adresse où il mène) ; null s'il est refusé. */
  private actionDuLien(noeud: Extract<NoeudVue, { type: 'element' }>): string | undefined | null {
    let action: string | undefined = this.auClic(noeud.id);
    // Une adresse à trous porte aussi son texte brut (« …/{m.id} ») : la valeur passe devant.
    if (noeud.externeValeur) action = `ouvrirExterne(${this.valeurs.t(noeud.externeValeur)})`;
    else if (noeud.externe) action = `ouvrirExterne(${chaineKotlin(noeud.externe)})`;
    else if (noeud.adresseValeur) action = `ouvrirLien(nav, ${this.valeurs.t(noeud.adresseValeur)})`;
    else if (noeud.versAncre !== undefined || (noeud.cible && lireCible(noeud.cible).ancre !== undefined)) {
      const lue = noeud.cible ? lireCible(noeud.cible) : {};
      const ancre = noeud.versAncre?.replace(/^.*#/, '') ?? (lue as { ancre?: string }).ancre ?? '';
      const page = noeud.versAncre?.includes('#') && !noeud.versAncre.startsWith('#') ? noeud.versAncre.split('#')[0] : (lue as { page?: string }).page ?? noeud.cible;
      action = [action, this.allerAncre(page === '' ? undefined : page, ancre, noeud.arguments)].filter(Boolean).join('; ') || undefined;
    } else if (noeud.cible) {
      const lue = lireCible(noeud.cible);
      const route = lue.page ? this.route(lue.page, noeud.arguments) : undefined;
      if (lue.page && !route) {
        this.refuser(`le lien vers « ${lue.page} », une page qui n'existe pas,`);
        return null;
      }
      if (route) action = [action, `${versUneEntree(this.app.entrees ?? new Set(), noeud) ? 'allerAuMenu' : 'allerVers'}(nav, ${route})`].filter(Boolean).join('; ');
    }
    return action;
  }

  /** Ce qu'un champ garde et fait à chaque frappe, quel que soit son dessin. */
  private partiesDuChamp(noeud: Extract<NoeudVue, { type: 'element' }>) {
    const champ = this.champs.find((c) => c.id === noeud.id);
    if (!champ) return undefined;
    const v = champ.variable;
    // Le nom de ce qui accompagne le champ : sans la ligne (« champNote[cle] »).
    const base = champ.lignes ?? v;
    const saisie = noeud.saisie;
    const sorte = saisie?.sorte ?? 'texte';
    const suivies = this.saisiesSuivies.get(noeud.id) ?? [];
    const apres = [
      ...suivies.filter((s) => s.pause === undefined).map((s) => `portee.launch { ${s.fonction.nom}() }`),
      ...(suivies.some((s) => s.pause !== undefined) ? [`frappes${majuscule(base)}++`] : []),
    ];
    // « champ code » : une tabulation tapée (clavier branché) devient quatre espaces.
    // « quand l'utilisateur change … » : au geste, quand la valeur est nouvelle ; une date ou une heure, une fois entière.
    const changements = (this.changements.get(noeud.id) ?? []).map((f) => this.appelFonction(f));
    const change = `change${majuscule(base)}`;
    const entiere = sorte === 'date' ? ' && (it.isEmpty() || Regex("\\\\d{4}-\\\\d{2}-\\\\d{2}").matches(it))' : sorte === 'heure' ? ' && (it.isEmpty() || Regex("\\\\d{2}:\\\\d{2}").matches(it))' : '';
    if (changements.length) apres.push(`if (${change}) portee.launch { ${changements.join('; ')} }`);
    const changer = `{ ${changements.length ? `val ${change} = ${v} != it${entiere}; ` : ''}${v} = it${sorte === 'code' ? '.replace("\\t", "    ")' : ''}${apres.map((a) => `; ${a}`).join('')} }`;
    const actif = noeud.desactive === true ? 'false' : noeud.desactive ? `!(${this.valeurs.b(noeud.desactive)})` : undefined;
    // « "Haute" valeur "haute" » : la valeur, et le texte que la personne lit.
    const choix = saisie?.parmi && saisie.etiquettes ? `choixAvecEtiquettes(${this.valeurs.x(saisie.parmi)}, ${this.valeurs.x(saisie.etiquettes)})` : undefined;
    const indice = saisie?.indiceValeur ? this.valeurs.t(saisie.indiceValeur) : saisie?.indice ? this.enLangues(saisie.indice, saisie.indiceLangues) : undefined;
    const clavier = ({ email: 'KeyboardType.Email', telephone: 'KeyboardType.Phone', nombre: 'KeyboardType.Decimal', motDePasse: 'KeyboardType.Password', adresseWeb: 'KeyboardType.Uri' } as Record<string, string>)[sorte];
    return { v, base, saisie, sorte, changer, actif, choix, indice, clavier, libelle: this.valeurs.t(noeud.contenu) };
  }

  /** « quand l'utilisateur colle un fichier dans … » : ce que ce champ appelle. */
  private collageDuChamp(noeud: { id: string }): string | undefined {
    const f = this.collages.get(noeud.id);
    return f && this.appelFonction(f);
  }

  /** L'œil d'un mot de passe : montrer ce qu'on a tapé, jusqu'à l'envoi. */
  private oeil(e: EcrivainKotlin, base: string): string {
    const oeil = this.nomUnique(`${base}Visible`);
    this.app.icones.add('oeil').add('oeil_barre');
    e.ligne(`val ${oeil} = remember(SecretsHumalis.tour) { mutableStateOf(false) }`);
    return oeil;
  }

  /** Le même champ, pour une page dessinée : la saisie seule, sans le cadre de Material. */
  private champDessine(e: EcrivainKotlin, noeud: Extract<NoeudVue, { type: 'element' }>): PartiesDuChamp | undefined {
    const lu = this.partiesDuChamp(noeud);
    if (!lu) return undefined;
    const { v, base, saisie, sorte, changer, actif, choix, indice, clavier, libelle } = lu;
    if (sorte === 'date') this.app.icones.add('calendrier');
    else if (sorte === 'heure') this.app.icones.add('horloge');
    const sansCorrection = sorte === 'code' || sorte === 'date' || sorte === 'heure';
    return {
      variable: v, changer, libelle, ...(actif ? { actif } : {}),
      ...(indice ? { indice } : sorte === 'date' ? { indice: '"AAAA-MM-JJ"' } : sorte === 'heure' ? { indice: '"HH:MM"' } : {}),
      choix: choix ? `${choix}.map { (possible, montre) -> possible to montre }` : `liste(${saisie?.parmi ? this.valeurs.x(saisie.parmi) : 'null'}).map { texte(it) to texte(it) }`,
      ...(sansCorrection ? { clavier: 'KeyboardOptions(capitalization = KeyboardCapitalization.None, autoCorrectEnabled = false, keyboardType = KeyboardType.Ascii)' } : clavier ? { clavier: `KeyboardOptions(keyboardType = ${clavier})` } : {}),
      ...(sorte === 'motDePasse' ? { oeil: this.oeil(e, base) } : {}),
      ...(this.foyersChamps.has(noeud.id) ? { foyer: this.foyersChamps.get(noeud.id)! } : {}),
    };
  }

  private ecrireChamp(e: EcrivainKotlin, noeud: Extract<NoeudVue, { type: 'element' }>): void {
    const lu = this.partiesDuChamp(noeud);
    if (!lu) return;
    const { v, base, saisie, sorte, changer, choix, indice, clavier, libelle } = lu;
    const desactive = lu.actif ? `enabled = ${lu.actif}, ` : '';
    const foyer = this.foyersChamps.get(noeud.id);
    const modFoyer = foyer ? `.focusRequester(${foyer})` : '';
    const m = modificateurs(noeud.options, 'champ', this.css(noeud.classes, 'autre', noeud.classesSi));
    const boucle = choix ? `for ((possible, montre) in ${choix}) {` : `for (possible in liste(${saisie?.parmi ? this.valeurs.x(saisie.parmi) : 'null'}).map { texte(it) }) {`;
    const montre = choix ? 'montre' : 'possible';
    switch (sorte) {
      case 'case':
        e.bloc(`Row(Modifier${modFoyer}.toggleable(value = ${v}, role = Role.${saisie?.interrupteur ? 'Switch' : 'Checkbox'}, ${desactive}onValueChange = ${changer})${m}, verticalAlignment = Alignment.CenterVertically) {`, () => {
          e.ligne(`${saisie?.interrupteur ? 'Switch' : 'Checkbox'}(checked = ${v}, onCheckedChange = null${desactive ? `, ${desactive.replace(/, $/, '')}` : ''})`);
          e.ligne('Spacer(Modifier.width(8.dp))');
          e.ligne(`Text(${libelle})`);
        });
        return;
      case 'choix':
        e.bloc(`Column(Modifier${modFoyer}.selectableGroup()${m}) {`, () => {
          e.ligne(`Text(${libelle}, style = MaterialTheme.typography.labelLarge)`);
          e.bloc(boucle, () => {
            e.bloc(`Row(Modifier.fillMaxWidth().selectable(selected = ${v} == possible, role = Role.RadioButton${desactive ? `, ${desactive.replace(/, $/, '')}` : ''}, onClick = { val it = possible; ${changer.slice(2, -2)} }).padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {`, () => {
              e.ligne(`RadioButton(selected = ${v} == possible, onClick = null)`);
              e.ligne('Spacer(Modifier.width(8.dp))');
              e.ligne(`Text(${montre})`);
            });
          });
        });
        return;
      case 'liste': {
        const ouvert = this.nomUnique(`${base}Ouvert`);
        e.ligne(`var ${ouvert} by remember { mutableStateOf(false) }`);
        e.bloc(`ExposedDropdownMenuBox(expanded = ${ouvert}, onExpandedChange = { ${ouvert} = it }${m ? `, modifier = Modifier${m}` : ''}) {`, () => {
          e.ligne(`OutlinedTextField(${choix ? `${choix}.firstOrNull { it.first == ${v} }?.second ?: ${v}` : v}, {}, readOnly = true, ${desactive}label = { Text(${libelle}) }, trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(${ouvert}) }, modifier = Modifier${modFoyer}.menuAnchor(ExposedDropdownMenuAnchorType.PrimaryNotEditable).fillMaxWidth())`);
          e.bloc(`ExposedDropdownMenu(expanded = ${ouvert}, onDismissRequest = { ${ouvert} = false }) {`, () => {
            e.bloc(boucle, () => {
              e.ligne(`DropdownMenuItem(text = { Text(${montre}) }, onClick = { val it = possible; ${changer.slice(2, -2)}; ${ouvert} = false })`);
            });
          });
        });
        return;
      }
      default: {
        if (sorte === 'date') this.app.icones.add('calendrier');
        else if (sorte === 'heure') this.app.icones.add('horloge');
        const oeil = sorte === 'motDePasse' ? this.oeil(e, base) : '', envoi = this.envoiDuChamp(noeud);
        const sansCorrection = sorte === 'code' || sorte === 'date' || sorte === 'heure';
        const optionsClavier = [
          ...(sansCorrection ? ['capitalization = KeyboardCapitalization.None', 'autoCorrectEnabled = false', 'keyboardType = KeyboardType.Ascii'] : clavier ? [`keyboardType = ${clavier}`] : []),
          ...(envoi ? ['imeAction = androidx.compose.ui.text.input.ImeAction.Done'] : []),
        ];
        const reglages = [
          `label = { Text(${libelle}) }`,
          ...(indice ? [`placeholder = { Text(${indice}) }`] : sorte === 'date' ? ['placeholder = { Text("AAAA-MM-JJ") }'] : sorte === 'heure' ? ['placeholder = { Text("HH:MM") }'] : []),
          ...(optionsClavier.length ? [`keyboardOptions = KeyboardOptions(${optionsClavier.join(', ')})`] : []),
          ...(envoi ? [`keyboardActions = androidx.compose.foundation.text.KeyboardActions(onDone = { defaultKeyboardAction(androidx.compose.ui.text.input.ImeAction.Done); ${envoi} })`] : []),
          // « champ code » : chasse fixe, ni correction ni majuscule.
          ...(sorte === 'code' ? ['textStyle = LocalTextStyle.current.copy(fontFamily = FontFamily.Monospace)'] : []),
          ...(sorte === 'motDePasse' ? [`visualTransformation = if (${oeil}.value) VisualTransformation.None else PasswordVisualTransformation()`, `trailingIcon = { OeilHumalis(${oeil}, if (${oeil}.value) Icones.${nomKotlin('oeil_barre')} else Icones.oeil) }`] : []),
          ...(sorte === 'date' || sorte === 'heure' ? [`trailingIcon = { BoutonDateHeureHumalis(${chaineKotlin(sorte)}, ${libelle}, ${v}, ${lu.actif ?? 'true'}, Icones.${sorte === 'date' ? 'calendrier' : 'horloge'}, ${changer}) }`] : []),
          sorte === 'texteLong' ? 'minLines = 3' : sorte === 'code' ? 'minLines = 8' : 'singleLine = true',
        ];
        const colle = this.collageDuChamp(noeud);
        const champ = `OutlinedTextField(${v}, ${changer}, ${desactive}${reglages.join(', ')}, modifier = ${colle ? 'collage' : 'Modifier'}.fillMaxWidth()${modFoyer}${m}${envoi ? `.entreeEnvoie { ${envoi} }` : ''})`;
        if (colle) e.bloc(`AvecCollage({ ${colle} }) { collage ->`, () => e.ligne(champ));
        else e.ligne(champ);
      }
    }
  }

  private ecrireWidget(e: EcrivainKotlin, noeud: Extract<NoeudVue, { type: 'widget' }>): void {
    const contenu = noeud.contenu;
    const description = noeud.reglages.description ? this.decrite(noeud.reglages) : 'null';
    const m = modificateurs(noeud.options, 'bloc', this.css(noeud.classes, 'autre'));
    switch (noeud.genre) {
      case 'icone': {
        const nom = noeud.reglages.icone ?? (contenu.type === 'texte' ? contenu.parties.map((p) => ('texte' in p ? p.texte : '')).join('') : '');
        this.app.icones.add(nom);
        e.ligne(`Icon(Icones.${nomKotlin(nom)}, ${noeud.reglages.decoratif ? 'null' : description}, Modifier.size(24.dp)${m})`);
        return;
      }
      case 'badge':
        e.ligne(`Text(${this.valeurs.t(contenu)}, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSecondaryContainer, modifier = Modifier${m}.background(MaterialTheme.colorScheme.secondaryContainer, RoundedCornerShape(50)).padding(horizontal = 10.dp, vertical = 2.dp))`);
        return;
      case 'avatar': {
        const photo = noeud.reglages.photo;
        const avatar = () => e.bloc(`Box(Modifier.size(48.dp).clip(CircleShape).background(MaterialTheme.colorScheme.primaryContainer)${m}, contentAlignment = Alignment.Center) {`, () => {
          if (photo) e.ligne(`ImageHumalis(${this.valeurs.t(photo)}, ${this.valeurs.t(contenu)}, Modifier.fillMaxSize(), remplir = true)`);
          else e.ligne(`Text(initialesDe(${this.valeurs.t(contenu)}), color = MaterialTheme.colorScheme.onPrimaryContainer, style = MaterialTheme.typography.titleMedium)`);
        });
        // « quand l'utilisateur clique sur "…" » vise l'avatar par son nom : un bouton que TalkBack lit sous ce nom.
        const action = noeud.nom !== undefined ? this.auClic(noeud.id) : undefined;
        if (action) e.bloc(`Box(Modifier.clickable(role = Role.Button) { ${action} }.semantics { contentDescription = ${this.valeurs.t(noeud.nomLu!)} }) {`, avatar);
        else avatar();
        return;
      }
      case 'progression': {
        // « avec maximum serie.tomes » : le maximum suit la valeur ; 0 (une série sans tome) laisse la barre vide.
        const progres = noeud.maximumValeur
          ? `val m = ${this.valeurs.n(noeud.maximumValeur)}; (if (m > 0) ${this.valeurs.n(contenu)} / m else 0.0).toFloat().coerceIn(0f, 1f)`
          : `(${this.valeurs.n(contenu)} / ${nombreKt(noeud.maximum ?? 100)}).toFloat().coerceIn(0f, 1f)`;
        // « avec description "Vie" » : le nom que TalkBack lit avec la valeur.
        e.ligne(`LinearProgressIndicator(progress = { ${progres} }, modifier = Modifier.fillMaxWidth()${noeud.reglages.description ? `.semantics { contentDescription = ${description} }` : ''}${m})`);
        return;
      }
      case 'chargement':
        e.ligne(`CircularProgressIndicator(Modifier.semantics { contentDescription = ${contenu.type === 'texte' && contenu.parties.length ? this.valeurs.t(contenu) : '"Chargement"'} }${m})`);
        return;
      case 'etoiles': {
        this.app.icones.add('etoile');
        const max = noeud.maximum ?? 5;
        const note = this.valeurs.n(contenu);
        const lue = noeud.reglages.modifiable && contenu.type === 'variable' ? this.portee.variables.get(contenu.nom) : undefined;
        if (lue) {
          e.bloc(`Row(Modifier.selectableGroup().semantics { ${noeud.reglages.description ? `contentDescription = ${description}; stateDescription` : 'contentDescription'} = formaterNombre(${note}) + " sur ${max}" }${m}, verticalAlignment = Alignment.CenterVertically) {`, () => {
            e.bloc(`for (rang in 1..${max}) {`, () => {
              e.bloc(`Box(Modifier.sizeIn(minWidth = 36.dp, minHeight = 36.dp).selectable(selected = Math.round(${note}) == rang.toLong(), role = Role.RadioButton, onClick = { ${lue} = if (${lue} is Long) rang.toLong() else rang.toDouble() }).semantics { contentDescription = rang.toString() + " sur ${max}" }, contentAlignment = Alignment.Center) {`, () => {
                e.ligne(`Icon(Icones.etoile, null, Modifier.size(24.dp), tint = if (rang <= Math.round(${note})) Color(0xFFF5A623) else MaterialTheme.colorScheme.outlineVariant)`);
              });
            });
          });
          return;
        }
        e.bloc(`Row(Modifier.semantics(mergeDescendants = true) { ${noeud.reglages.description ? `contentDescription = ${description}; stateDescription` : 'contentDescription'} = formaterNombre(${note}) + " sur ${max}" }${m}) {`, () => {
          e.bloc(`for (rang in 1..${max}) {`, () => {
            e.ligne(`Icon(Icones.etoile, null, Modifier.size(20.dp), tint = if (rang <= Math.round(${note})) Color(0xFFF5A623) else MaterialTheme.colorScheme.outlineVariant)`);
          });
        });
        return;
      }
      // « reunion "…" » : les images des participants (Reunion.kt).
      case 'reunion':
        e.ligne(`ReunionVue(${m ? `Modifier${m}` : ''})`);
        return;
      case 'signature': {
        const lue = contenu.type === 'variable' ? this.portee.variables.get(contenu.nom) : undefined;
        if (!lue) return this.refuser('« signature » demande une variable pour garder sa valeur');
        e.ligne(`SignatureHumalis(${lue}, { ${lue} = it }${m ? `, Modifier${m}` : ''})`);
        return;
      }
      case 'fichier': {
        const choix = noeud.fichier;
        const lue = choix ? this.portee.variables.get(choix.variable) : undefined;
        if (!choix || !lue) return this.refuser(`« fichier dans ${choix?.variable ?? '…'} » : cette variable est inconnue ici`);
        const familles = `listOf(${choix.familles.filter((f) => !f.extensions).map((f) => `${chaineKotlin(f.nom)} to listOf(${f.mime.map(chaineKotlin).join(', ')})`).join(', ')})`;
        // « accepte ".cbz", ".cbr" » : vérifiées au nom du fichier.
        const extensions = choix.familles.flatMap((f) => f.extensions ?? []);
        e.ligne(`ChoixFichierHumalis(${this.valeurs.t(contenu)}, ${lue}, { ${lue} = it }, ${familles}${choix.octets !== undefined ? `, maximum = ${choix.octets}.0` : ''}${choix.plusieurs ? ', plusieurs = true' : ''}${choix.apercu ? '' : ', apercu = false'}${extensions.length ? `, extensions = listOf(${extensions.map(chaineKotlin).join(', ')})` : ''}${this.boutonDeFichier && noeud.reglages.icone ? ', iconeSeule = true' : ''}${this.boutonDeFichier ? `, bouton = ${this.boutonDeFichier}` : m ? `, modifier = Modifier${m}` : ''})`);
        return;
      }
      case 'qr':
        e.ligne(`QrHumalis(${this.valeurs.t(contenu)}, ${description}${m ? `, Modifier${m}` : ''})`);
        return;
      case 'vueWeb': {
        // WebView (VueWeb.kt) : une hauteur fixe, ou celle de l'écran (« hauteur ecran ») ; une page qui défile n'en donne pas.
        const ecranEntier = noeud.options.some((o) => o.nom === 'hauteur' && o.valeur === 'ecran');
        const autres = modificateurs(noeud.options.filter((o) => o.nom !== 'hauteur'), 'bloc', this.css(noeud.classes, 'autre'));
        const taille = ecranEntier ? '.height(LocalConfiguration.current.screenHeightDp.dp)' : '.height(480.dp)';
        const suivis = this.adressesVueWeb.get(noeud.id) ?? [];
        // Le dernier paramètre de chaque fonction est l'adresse ; les autres sont les variables de la boucle.
        const appels = suivis.map((f) => `${f.nom}(${f.parametres.map((p, i) => (i === f.parametres.length - 1 ? 'nouvelleAdresse' : (this.portee.variables.get(p) ?? nomKotlin(p)))).join(', ')})`);
        const suivi = appels.length > 0 ? `, quandAdresseChange = { nouvelleAdresse -> portee.launch { ${appels.join('; ')} } }` : '';
        const nom = noeud.reglages.description ? this.decrite(noeud.reglages) : '"Page web"';
        e.ligne(`VueWebHumalis(adresse = ${this.valeurs.t(contenu)}, description = ${nom}, modifier = Modifier.fillMaxWidth()${taille}${autres}${suivi})`);
        return;
      }
      case 'verificationHumaine':
        return this.refuser('« verification humaine » : le contrôle anti-robots est celui d’un site, il n’existe pas dans une application Android');
      case 'vueDocument': {
        // WebView sans réseau (VueWeb.kt) : une hauteur fixe, ou celle de l'écran (« hauteur ecran »).
        const ecranEntier = noeud.options.some((o) => o.nom === 'hauteur' && o.valeur === 'ecran');
        const autres = modificateurs(noeud.options.filter((o) => o.nom !== 'hauteur'), 'bloc', this.css(noeud.classes, 'autre'));
        const taille = ecranEntier ? '.height(LocalConfiguration.current.screenHeightDp.dp)' : '.height(480.dp)';
        const nom = noeud.reglages.description ? this.decrite(noeud.reglages) : '"Aperçu"';
        e.ligne(`VueDocumentHumalis(contenu = ${this.valeurs.t(contenu)}, description = ${nom}, scripts = ${noeud.reglages.scripts ? 'true' : 'false'}, modifier = Modifier.fillMaxWidth()${taille}${autres})`);
        return;
      }
      case 'audio':
      case 'video': {
        if (noeud.reglages.onde) this.app.avertir(noeud.ligne, `« avec onde » n'est pas encore dessiné sur la cible Android : le lecteur habituel est affiché.`);
        const ecrit = contenu.type === 'texte' && contenu.parties.every((p) => 'texte' in p) ? contenu.parties.map((p) => ('texte' in p ? p.texte : '')).join('') : undefined;
        const locale = ecrit !== undefined && !/^([a-z][a-z0-9+.-]*:|\/)/i.test(ecrit.trim());
        const source = locale ? chaineKotlin(this.app.ressource(nomDeLaCopie(ecrit!))) : this.valeurs.t(contenu);
        const textes = noeud.textes;
        const legende = textes?.description ? this.valeurs.t(textes.description) : description;
        const transcription = textes?.transcription ? this.valeurs.t(textes.transcription) : 'null';
        e.ligne(`${noeud.genre === 'audio' ? 'LecteurHumalis' : 'VideoHumalis'}(${source}, ${locale}, ${legende}, ${transcription}${noeud.reglages.boucle ? ', boucle = true' : ''}${m ? `, modifier = Modifier${m}` : ''})`);
        return;
      }
      case 'ondeMicro':
        e.ligne(`OndeDuMicroHumalis(${m ? `Modifier${m}` : ''})`);
        return;
      case 'selecteurLangue':
        if (!this.app.langues) return;
        e.ligne(`SelecteurLangueHumalis(${m ? `Modifier${m}` : ''})`);
        return;
      case 'compteur': {
        const lu = `texte(${this.valeurs.x(contenu)})`;
        const nomme = noeud.reglages.description ? `.semantics { contentDescription = ${description}; stateDescription = ${lu} }` : '';
        e.ligne(`Text(${lu}, style = MaterialTheme.typography.displaySmall${m || nomme ? `, modifier = Modifier${nomme}${m}` : ''})`);
        return;
      }
      default:
        return this.refuser(`l'élément ${({ qr: '« qr »', fichier: '« fichier »', audio: '« audio »', video: '« video »', signature: '« signature »', selecteurLangue: '« selecteur de langue »' } as Record<string, string>)[noeud.genre] ?? `« ${noeud.genre} »`}`);
    }
  }

  /** Le bloc en cours remplit la largeur que sa ligne lui donne (il est réglable, ou à côté d'un bloc réglable). */
  private blocPlein = false;
  /** Les blocs d'une ligne qui a un bord réglable. */
  private readonly rangeesReglees = new Set<NoeudVue>();

  /** « largeur reglable dans l », directement dans une ligne : son bord se glisse, son voisin prend la place qui reste. */
  private ecrireBloc(e: EcrivainKotlin, recu: Extract<NoeudVue, { type: 'bloc' }>): void {
    const lue = recu.largeurReglable !== undefined && this.rangeesReglees.has(recu) ? this.portee.variables.get(recu.largeurReglable) : undefined;
    if (!lue) { this.ecrireBlocNu(e, recu); return; }
    const { naturelle, minimum, maximum } = this.app.css.largeurs(recu.classes), repos = this.app.css.reposDuBord(recu.classes);
    const dp = (nom: string, n?: number) => (n ? [`${nom} = ${n}.dp`] : []);
    const reglages = [lue, `{ ${lue} = it }`, `depart = ${recu.largeurDeDepart === undefined ? 'null' : nombreKt(recu.largeurDeDepart)}`, ...dp('naturelle', naturelle), ...dp('minimum', minimum), ...dp('maximum', maximum), `nom = ${recu.nomDuBord ? this.valeurs.t(recu.nomDuBord) : messageKotlin('Régler la largeur', { langues: (this.app.langues ?? ['fr']).map((code) => ({ code })) } as never)}`, ...(recu.aideDuBord ? [`aide = ${this.valeurs.t(recu.aideDuBord)}`] : []), ...(repos === undefined ? [] : [`repos = ${repos}f`])];
    e.bloc(`BlocReglableHumalis(${reglages.join(', ')}) {`, () => this.ecrireBlocNu(e, recu));
  }

  private ecrireBlocNu(e: EcrivainKotlin, noeudRecu: Extract<NoeudVue, { type: 'bloc' }>): void {
    if (noeudRecu.natif && this.ecrireNatif(e, noeudRecu)) return;
    // « ligne avec nom "…" et cliquable : » : le bloc entier reçoit le toucher, et TalkBack lit son nom.
    const bouton = boutonDuBloc(noeudRecu), noeud = sansBoutonDuBloc(noeudRecu);
    const auClic = bouton ? `.semantics { contentDescription = ${this.valeurs.t(bouton.contenu)} }.clickable(role = Role.Button) { ${(this.clics.get(bouton.id) ?? []).map((f) => `portee.launch { ${this.appelFonction(f)} }`).join('; ')} }` : '';
    // « defilement interne » : la zone défile seule. Elle, et les blocs qui la tiennent, prennent la place qui reste.
    const defilement = defilementDe(noeud.options);
    const borne = contientZoneDefilante(noeud);
    const options = borne ? noeud.options.map((o) => (o.nom === 'hauteur' && o.valeur === 'ecran' ? { nom: 'hauteur', valeur: 'ecran_exact' } : o)) : noeud.options;
    const valeur = (nom: string) => options.find((o) => o.nom === nom)?.valeur;
    const plein = this.rangeesReglees.has(noeudRecu);
    this.blocPlein = plein;
    const css = this.css(noeud.classes, 'bloc', noeud.classesSi);
    this.blocPlein = false;
    const minimum = plein && noeud.largeurReglable === undefined ? this.app.css.largeurs(noeud.classes).minimum : undefined;
    const espace = { aucune: 0, petite: 8, moyenne: 16, grande: 32 }[valeur('espacement') ?? ''] ?? (css.ecartSelon ? css.ecartSelon(noeud.genre === 'grille' ? 16 : 12) : css.ecart !== undefined ? Number(css.ecart.toFixed(2)) : noeud.genre === 'grille' ? 16 : 12);
    const gestes = noeud.id !== undefined ? this.gestes.get(noeud.id) : undefined;
    const sens = (['gauche', 'droite', 'haut', 'bas'] as const).filter((s) => gestes?.[s]);
    const regionOrdinaire = ['menu', 'entete', 'pied'].includes(noeud.genre) ? `.regionHumalis(${chaineKotlin(noeud.genre)})` : '';
    const exterieur = (minimum ? `.minimumHumalis(${minimum}.dp)` : '') + (borne ? '.borneeHumalis()' : '') + regionOrdinaire + auClic + modificateurs(options, 'bloc', css) + (sens.length ? `.gesteHumalis(${sens.map((s) => `${s} = { portee.launch { ${this.appelFonction(gestes![s]!)} } }`).join(', ')})` : '');
    // Le style entoure la zone ; ce qui défile est dedans, avec sa propre colonne.
    const m = defilement ? '' : exterieur;
    const zone = (ecrire: () => void, plein = '') => (defilement ? e.bloc(`ZoneDefilanteHumalis(Modifier${plein}${exterieur}${defilement.depuisLeBas ? `, depuisLeBas = true${noeud.id !== undefined && this.app.filsSuivis ? `, suiviPar = FilsHumalis.fil(${chaineKotlin(noeud.id)})` : ''}` : ''}) {`, ecrire) : ecrire());
    const colonne = borne && !defilement ? 'ColonneBorneeHumalis' : 'ColonneHumalis';
    switch (noeud.genre) {
      case 'ligne':
      case 'menu':
      case 'filAriane':
        if (noeud.genre === 'menu' && valeur('menu') === 'vertical') {
          zone(() => e.bloc(`${colonne}(Modifier${m}, espacement = ${espace}.dp) {`, () => this.ecrireCorps(e, noeud.corps)));
          break;
        }
        {
          const alignement = { debut: 'Alignment.Top', centree: 'Alignment.CenterVertically', fin: 'Alignment.Bottom' }[valeur('alignement') ?? (borne ? 'debut' : 'centree')] ?? 'Alignment.CenterVertically';
          const avant = this.dansLigne;
          this.dansLigne = true;
          const reglee = reglablesDeLaLigne(noeudRecu).length > 0;
          if (reglee) for (const c of noeud.corps) this.rangeesReglees.add(c);
          zone(() => e.bloc(`${reglee ? 'LigneRegleeHumalis' : 'LigneHumalis'}(Modifier${m}, espacement = ${noeud.genre === 'filAriane' ? 8 : espace}.dp${reglee ? '' : `, repartition = ${chaineKotlin(valeur('repartition') ?? 'debut')}`}, alignement = ${alignement}) {`, () => {
            noeud.corps.forEach((enfant, i) => {
              if (noeud.genre === 'filAriane' && i > 0) e.ligne('Text("›", color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.clearAndSetSemantics { })');
              this.ecrireNoeud(e, enfant);
            });
          }));
          this.dansLigne = avant;
        }
        break;
      case 'grille':
        zone(() => e.bloc(`GrilleHumalis(${Number(valeur('colonnes') ?? 2)}, Modifier${m}, espacement = ${espace}.dp) {`, () => this.ecrireCorps(e, noeud.corps)));
        break;
      case 'appareil':
        // « sur telephone : » : le bloc n'est montré que sur ces appareils (comme sur Apple).
        e.bloc(`SurAppareilHumalis(listOf(${options.filter((o) => o.nom === 'sur').map((o) => chaineKotlin(String(o.valeur))).join(', ')})) {`, () => this.ecrireCorps(e, noeud.corps));
        break;
      case 'liste':
      case 'listeNumerotee': {
        const numero = this.nomUnique('rang');
        e.bloc(`ColonneHumalis(Modifier${m}, espacement = 6.dp) {`, () => {
          const numerotee = noeud.genre === 'listeNumerotee';
          if (numerotee) e.ligne(`var ${numero} = 0`);
          for (const enfant of noeud.corps) {
            // Une boucle donne une entrée par ligne, chacune avec sa puce ou son numéro.
            if (enfant.type === 'repetition') {
              this.puceDesLignes = (depuisZero) => (numerotee ? `Text("\${${numero} + ${depuisZero} + 1}.")` : 'Text("•")');
              this.ecrireNoeud(e, enfant);
              if (numerotee) e.ligne(`${numero} += liste(${this.valeurs.x(enfant.liste)}).size`);
              continue;
            }
            this.ecrirePuce(e, numerotee ? `Text("\${++${numero}}.")` : 'Text("•")', () => this.ecrireNoeud(e, enfant));
          }
        });
        break;
      }
      case 'deroulant': {
        const lue = noeud.etat ? this.portee.variables.get(noeud.etat) : undefined;
        const ouvert = lue ? (noeud.index !== undefined ? `egal(${lue}, ${nombreKt(noeud.index)})` : `vrai(${lue})`) : 'false';
        const basculer = lue ? (noeud.index !== undefined ? `${lue} = if (${ouvert}) -1.0 else ${nombreKt(noeud.index)}` : `${lue} = !vrai(${lue})`) : '';
        // « menu : … deroulant "Ressources" : » : un bouton qui ouvre un DropdownMenu, une entrée par lien ; la page
        // montrée porte une coche. Son état est celui du déroulant.
        if (noeud.sousMenu === 'ligne' && lue) {
          e.bloc(`Box(Modifier${m}) {`, () => {
            e.bloc(`TextButton(onClick = { ${basculer} }, modifier = Modifier.semantics { stateDescription = if (${ouvert}) "déplié" else "replié" }) {`, () => {
              e.ligne(`Text(${noeud.titre ? this.valeurs.t(noeud.titre) : '""'})`);
              e.ligne(`Text(if (${ouvert}) " ▴" else " ▾", modifier = Modifier.clearAndSetSemantics { })`);
            });
            e.bloc(`DropdownMenu(expanded = ${ouvert}, onDismissRequest = { ${lue} = false }) {`, () => {
              for (const lien of noeud.corps) {
                if (lien.type !== 'element' || lien.genre !== 'lien') continue;
                const action = this.actionDuLien(lien);
                if (action === null) continue;
                const page = lien.cible !== undefined && !lien.arguments && lien.versAncre === undefined && !lien.externe && !lien.externeValeur && !lien.adresseValeur ? lireCible(lien.cible).page : undefined;
                const route = page ? this.route(page, undefined) : undefined;
                const coche = route ? `, leadingIcon = if (nav.currentBackStackEntry?.destination?.route == ${route}) { { ${this.icone('coche', 'null', 18)} } } else null` : '';
                e.ligne(`DropdownMenuItem(text = { Text(${this.texteDe(lien)}) }, onClick = { ${lue} = false; ${action ?? ''} }${coche})`);
              }
            });
          });
          break;
        }
        e.bloc(`Column(Modifier.fillMaxWidth()${m}) {`, () => {
          e.bloc(`Row(Modifier.fillMaxWidth().clickable(role = Role.Button) { ${basculer} }.padding(vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {`, () => {
            e.ligne(`Text(${noeud.titre ? this.valeurs.t(noeud.titre) : '""'}, style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))`);
            e.ligne(`Text(if (${ouvert}) "−" else "+", style = MaterialTheme.typography.titleMedium)`);
          });
          e.bloc(`if (${ouvert}) {`, () => e.bloc('ColonneHumalis(Modifier.padding(bottom = 12.dp)) {', () => this.ecrireCorps(e, noeud.corps)));
          e.ligne('HorizontalDivider()');
        });
        break;
      }
      case 'onglets': {
        const onglets = noeud.corps.filter((n): n is Extract<NoeudVue, { type: 'bloc' }> => n.type === 'bloc');
        const lue = noeud.etat ? this.portee.variables.get(noeud.etat) : undefined;
        if (!lue) return this.refuser('des onglets sans état');
        e.bloc(`Column(Modifier.fillMaxWidth()${m}) {`, () => {
          e.bloc(`PrimaryTabRow(selectedTabIndex = nombre(${lue}).toInt()) {`, () => {
            onglets.forEach((o, i) => e.ligne(`Tab(selected = nombre(${lue}).toInt() == ${i}, onClick = { ${lue} = ${i}.0 }, text = { Text(${o.titre ? this.valeurs.t(o.titre) : '""'}) })`));
          });
          e.ligne('Spacer(Modifier.height(12.dp))');
          onglets.forEach((o, i) => e.bloc(`if (nombre(${lue}).toInt() == ${i}) {`, () => e.bloc('ColonneHumalis {', () => this.ecrireCorps(e, o.corps))));
        });
        break;
      }
      case 'carrousel':
        e.bloc(`Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState())${m}, horizontalArrangement = Arrangement.spacedBy(${espace}.dp)) {`, () => {
          for (const enfant of noeud.corps) e.bloc('Box(Modifier.width(280.dp)) {', () => this.ecrireNoeud(e, enfant));
        });
        break;
      case 'onglet':
      case 'carte':
        return this.refuser(`le bloc « ${noeud.genre} » à cet endroit`);
      default: {
        // section, bloc, contenu, entete, pied, colonne, accordeon, appareil : une colonne.
        const alignement = { debut: 'Alignment.Start', centree: 'Alignment.CenterHorizontally', fin: 'Alignment.End', etire: 'Alignment.Start' }[valeur('alignement') ?? 'debut'] ?? 'Alignment.Start';
        // Comme sur le web, un bloc décoré prend toute la largeur ; dans une ligne, il garde celle de son contenu.
        const plein = !this.dansLigne && (noeud.genre === 'section' || valeur('fond') !== undefined || valeur('ombre') !== undefined || css.decor !== '') ? '.fillMaxWidth()' : '';
        const avantColonne = this.dansLigne;
        zone(() => e.bloc(`${colonne}(Modifier${defilement ? '' : plein}${m}, espacement = ${noeud.genre === 'accordeon' ? 0 : espace}.dp, alignement = ${alignement}) {`, () => {
          // Les enfants d'une colonne retrouvent toute sa largeur.
          this.dansLigne = false;
          this.ecrireCorps(e, noeud.corps);
          this.dansLigne = avantColonne;
        }), plein);
      }
    }
    this.ecrireBasDuBloc(e, noeud.id);
  }

  /** « arrive en bas de » ce bloc : le bouton « Voir plus ». */
  private ecrireBasDuBloc(e: EcrivainKotlin, id: string | undefined): void {
    const f = id !== undefined ? this.basDesBlocs.get(id) : undefined;
    if (f) {
      const tantQue = f.gestionnaire.tantQue ? this.valeurs.b(f.gestionnaire.tantQue) : 'true';
      const args = f.parametres.map((p) => this.portee.variables.get(p) ?? nomKotlin(p)).join(', ');
      e.bloc(`if (${tantQue}) {`, () => e.ligne(`TextButton(onClick = { portee.launch { ${f.nom}(${args}) } }) { Text(${f.gestionnaire.bouton ? chaineKotlin(f.gestionnaire.bouton) : this.fixe('Voir plus')}) }`));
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
    return this.variablesLues(valeur).filter((nom) => tableaux.has(nom)).map((nom) => nomEtatRequete(nom));
  }

  /**
   * « calcul bilan = resume de ventes : … » : construit dans la page, calculé hors du fil principal, relancé quand ce
   * qu'il lit change (les clés du LaunchedEffect).
   */
  private ecrireCalculDeTableau(e: EcrivainKotlin, nom: string, valeur: Valeur): void {
    const n = nomKotlin(nom);
    const etat = nomEtatRequete(nom);
    const tableaux = this.calculsDeTableaux();
    const cles = this.variablesLues(valeur).flatMap((v) => {
      const lue = this.portee.variables.get(v);
      if (!lue) return [];
      return tableaux.get(v) === 'fond' ? [nomKotlin(v), nomEtatRequete(v)] : [lue];
    });
    const construction = valeur.type === 'tableau' ? this.valeurs.tableauKotlin(valeur.noeud) : `tableauPresentHumalis(${this.valeurs.x(valeur)})`;
    const attente = this.etatsLusPar(valeur);
    e.bloc(`LaunchedEffect(${cles.length ? cles.join(', ') : 'Unit'}) {`, () => {
      suite(e, 'val construit = try {', () => e.ligne(construction));
      suite(e, '} catch (rien: RienAMontrerHumalis) {', () => {
        e.ligne('// Une entrée se calcule encore, ou rien n\'est choisi : son état, sans tableau.');
        e.ligne(`${n} = null`);
        e.ligne(`${etat} = reunirEtatsHumalis(listOf(${attente.join(', ')}))`);
        e.ligne('return@LaunchedEffect');
      });
      suite(e, '} catch (erreur: Exception) {', () => {
        e.ligne(`${n} = null`);
        e.ligne(`${etat} = EtatRequete("erreur", raisonDe(erreur))`);
        e.ligne('return@LaunchedEffect');
      });
      e.ligne('}');
      e.ligne(`${etat} = EtatRequete("chargement")`);
      suite(e, 'try {', () => {
        e.ligne(`${n} = calculerTableauHumalis(construit)`);
        e.ligne(`${etat} = EtatRequete()`);
      });
      e.ligne('} catch (arret: kotlinx.coroutines.CancellationException) {');
      e.ligne('    throw arret');
      suite(e, '} catch (erreur: Exception) {', () => {
        e.ligne(`${n} = null`);
        e.ligne(`${etat} = EtatRequete("erreur", raisonDe(erreur))`);
      });
      e.ligne('}');
    });
  }

  /** Le même graphique, pour une page dessinée : la couleur de chaque série par son nom, que le CSS du site connaît. */
  private tableauDeDonnees(noeud: Extract<NoeudVue, { type: 'tableauDonnees' }>): string {
    const v = noeud.tableau;
    const fond = v.type === 'variable' && this.calculsDeTableaux().get(v.nom) === 'fond';
    return `${fond ? nomKotlin((v as { nom: string }).nom) : `(${this.valeurs.x(v)}) as? DonneesTableauHumalis`}${fond ? `, ${nomEtatRequete((v as { nom: string }).nom)}` : ''}, parPage = ${noeud.parPage}`;
  }

  private graphiqueDessine(noeud: Extract<NoeudVue, { type: 'graphique' }>): { donnees: string; reglages: string } {
    const { titre, etiquettes, liste } = this.donneesDuGraphique(noeud);
    const series = noeud.series.map((s) => {
      const valeurs = `${liste}.map { v -> ${s.valeur !== undefined ? `champ(v, ${chaineKotlin(cleJson(s.valeur))})` : 'v'}?.let { nombre(it) } }`;
      return `SerieGraphe(${this.enLangues(s.nom, s.nomLangues)}, ${valeurs}${s.couleur ? `, ${chaineKotlin(s.couleur)}` : ''})`;
    });
    const nomEtiquettes = noeud.nomEtiquettes !== 'Libellé' ? `, nomEtiquettes = ${this.enLangues(noeud.nomEtiquettes, noeud.nomEtiquettesLangues)}` : '';
    return {
      donnees: `${chaineKotlin(noeud.genre)}, ${titre}, ${this.valeurs.t(noeud.description)}, ${etiquettes}, listOf(${series.join(', ')})`,
      reglages: `${noeud.devise ? `, devise = ${chaineKotlin(noeud.devise)}` : ''}${noeud.proportions ? `, proportions = Pair(${noeud.proportions.map((n) => nombreKt(n)).join(', ')})` : ''}${noeud.adoucie ? ', adoucie = true' : ''}${nomEtiquettes}`,
    };
  }

  private donneesDuGraphique(noeud: Extract<NoeudVue, { type: 'graphique' }>): { titre: string; etiquettes: string; liste: string } {
    const liste = `liste(${this.valeurs.x(noeud.liste)})`;
    const etiquettes = noeud.etiquette !== undefined
      ? `${liste}.map { texte(champ(it, ${chaineKotlin(cleJson(noeud.etiquette))})) }`
      : noeud.etiquettes
        ? `liste(${this.valeurs.x(noeud.etiquettes)}).map { texte(it) }`
        : `${liste}.indices.map { (it + 1).toString() }`;
    return { liste, etiquettes, titre: noeud.titreLangues && noeud.titreLangues.length > 1 ? this.enLangues(noeud.titre, noeud.titreLangues) : chaineKotlin(noeud.titre) };
  }

  private ecrireGraphique(e: EcrivainKotlin, noeud: Extract<NoeudVue, { type: 'graphique' }>): void {
    const { titre, etiquettes, liste } = this.donneesDuGraphique(noeud);
    const series = noeud.series.map((s) => {
      const valeurs = s.valeur !== undefined ? `${liste}.map { nombre(champ(it, ${chaineKotlin(cleJson(s.valeur))})) }` : `${liste}.map { nombre(it) }`;
      const nom = s.nomLangues && s.nomLangues.length > 1 ? this.enLangues(s.nom, s.nomLangues) : chaineKotlin(s.nom);
      return `SerieHumalis(${nom}, ${valeurs}${s.couleur ? `, Couleurs.${nomKotlin(s.couleur)}` : ''})`;
    });
    const proportions = noeud.proportions ? `, proportions = ${noeud.proportions[0]}f / ${noeud.proportions[1]}f` : '';
    const css = this.css(noeud.classes, 'bloc');
    const m = css.dehors + css.decor + css.dedans;
    e.ligne(`GraphiqueHumalis(${chaineKotlin(noeud.genre)}, ${titre}, ${this.valeurs.t(noeud.description)}, ${etiquettes}, listOf(${series.join(', ')})${noeud.devise ? `, devise = ${chaineKotlin(noeud.devise)}` : ''}${proportions}${noeud.adoucie ? ', adoucie = true' : ''}${m ? `, modifier = Modifier${m}` : ''})`);
  }

  private ecrireCarte(e: EcrivainKotlin, noeud: Extract<NoeudVue, { type: 'carte' }>): void {
    const lieux = new EcrivainKotlin();
    lieux.indenter(() => this.ecrireLieux(lieux, noeud.corps));
    const centre = noeud.latitude && noeud.longitude ? `, latitude = ${this.valeurs.n(noeud.latitude)}, longitude = ${this.valeurs.n(noeud.longitude)}` : '';
    const zoom = noeud.zoom ? `, zoom = ${this.valeurs.n(noeud.zoom)}` : '';
    const tuiles = noeud.tuiles ? `, tuiles = ${chaineKotlin(noeud.tuiles.adresse)} to ${chaineKotlin(noeud.tuiles.attribution)}` : '';
    e.ligne(`CarteHumalis(${this.valeurs.t(noeud.nom)}, buildList {`);
    for (const l of lieux.texte().trimEnd().split('\n')) if (l) e.ligne(l);
    e.ligne(`}${centre}${zoom}${tuiles})`);
  }

  /** Les marqueurs d'une carte, dans ses boucles et ses conditions. */
  private ecrireLieux(e: EcrivainKotlin, noeuds: NoeudVue[]): void {
    for (const n of noeuds) {
      this.ligneCourante = n.ligne;
      if (n.type === 'marqueur') {
        const adresse = n.adresse ? ` + " — " + ${this.valeurs.t(n.adresse)}` : '';
        e.ligne(`add(LieuHumalis(${this.valeurs.t(n.nom)}${adresse}, ${this.valeurs.n(n.latitude)}, ${this.valeurs.n(n.longitude)}))`);
      } else if (n.type === 'condition') {
        e.ligne(`if (${this.valeurs.b(n.test)}) {`);
        e.indenter(() => this.ecrireLieux(e, n.alors));
        if (n.sinon.length) {
          e.ligne('} else {');
          e.indenter(() => this.ecrireLieux(e, n.sinon));
        }
        e.ligne('}');
      } else if (n.type === 'repetition') {
        const nom = nomKotlin(n.variable);
        const avant = this.portee.variables.get(n.variable);
        this.portee.variables.set(n.variable, nom);
        e.bloc(`for (${nom} in liste(${this.valeurs.x(n.liste)})) {`, () => this.ecrireLieux(e, n.corps));
        if (avant !== undefined) this.portee.variables.set(n.variable, avant);
        else this.portee.variables.delete(n.variable);
      } else if (n.type === 'locale') {
        const nom = this.nomUnique(nomKotlin(n.nom));
        e.ligne(`val ${nom}: Any? = ${this.valeurs.x(n.valeur)}`);
        this.portee.variables.set(n.nom, nom);
      }
    }
  }

  private ecrireFenetre(e: EcrivainKotlin, noeud: Extract<NoeudVue, { type: 'fenetre' }>): void {
    const visible = this.visibilite(noeud.id);
    e.bloc(`if (${visible}) {`, () => {
      e.bloc(`Dialog(onDismissRequest = { ${noeud.obligatoire ? '' : `${visible} = false`} }) {`, () => {
        e.bloc('Surface(shape = RoundedCornerShape(16.dp), tonalElevation = 6.dp) {', () => {
          e.bloc('ColonneHumalis(Modifier.padding(24.dp).verticalScroll(rememberScrollState())) {', () => {
            e.ligne(`Text(${this.enLangues(noeud.titre, noeud.titreLangues)}, style = MaterialTheme.typography.headlineSmall, modifier = Modifier.semantics { heading() })`);
            if (noeud.description) e.ligne(`Text(${this.enLangues(noeud.description, noeud.descriptionLangues)}, color = MaterialTheme.colorScheme.onSurfaceVariant)`);
            this.ecrireCorps(e, noeud.corps);
            if (!noeud.obligatoire) e.ligne(`TextButton(onClick = { ${visible} = false }, modifier = Modifier.align(Alignment.End)) { Text(${this.fixe('Fermer')}) }`);
          });
        });
      });
    });
  }
}

/** `modifier = Modifier…`, ou rien quand il n'y a aucun modificateur. */
const modificateur = (m: string): string => (m ? `modifier = Modifier${m}` : '');
/** Un paramètre de plus, précédé de sa virgule ; « enabled = false, » perd sa virgule finale. */
const parametre = (p: string): string => (p ? `, ${p.replace(/, $/, '')}` : '');

/** La forme d'un bouton : « bordure arrondie » (le défaut de Material), « carree », « douce ». */
function formeBouton(bordure: string | undefined): string {
  if (bordure === 'carree') return 'shape = RectangleShape, ';
  if (bordure === 'douce') return 'shape = RoundedCornerShape(8.dp), ';
  return '';
}

/** Les tests Kotlin, dans l'ordre des messages de `verificationsDuChamp`. */
function testsDuChamp(v: string, saisie: Saisie | undefined): string[] {
  const sorte = saisie?.sorte ?? 'texte';
  const vide = `${v}.isBlank()`;
  const tests: string[] = [];
  if (saisie?.obligatoire) {
    if (sorte === 'case') tests.push(`!${v}`);
    else if (sorte === 'choix' || sorte === 'liste') tests.push(`${v}.isEmpty()`);
    else tests.push(vide);
  }
  const forme = (motif: string) => tests.push(`!${vide} && !Regex(${chaineKotlin(motif)}).matches(${v}.trim())`);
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
      tests.push(`!${vide} && ${v}.trim().replace(',', '.').toDoubleOrNull() == null`);
      if (saisie?.minimum !== undefined) tests.push(`!${vide} && nombre(${v}) < ${nombreKt(saisie.minimum)}`);
      if (saisie?.maximum !== undefined) tests.push(`!${vide} && nombre(${v}) > ${nombreKt(saisie.maximum)}`);
      break;
  }
  return tests;
}

export const IMPORTS = [
  'android.net.Uri',
  'androidx.compose.animation.animateContentSize',
  'androidx.compose.foundation.*',
  'androidx.compose.foundation.relocation.BringIntoViewRequester',
  'androidx.compose.foundation.relocation.bringIntoViewRequester',
  'androidx.compose.foundation.layout.*',
  'androidx.compose.foundation.selection.*',
  'androidx.compose.foundation.shape.CircleShape',
  'androidx.compose.foundation.shape.RoundedCornerShape',
  'androidx.compose.foundation.text.KeyboardOptions',
  'androidx.compose.material3.*',
  'androidx.compose.runtime.*',
  'androidx.compose.ui.Alignment',
  'androidx.compose.ui.Modifier',
  'androidx.compose.ui.focus.FocusRequester',
  'androidx.compose.ui.focus.focusRequester',
  'androidx.compose.ui.input.key.onKeyEvent',
  'androidx.compose.ui.input.key.onPreviewKeyEvent',
  'androidx.compose.ui.draw.alpha',
  'androidx.compose.ui.draw.clip',
  'androidx.compose.ui.draw.shadow',
  'androidx.compose.ui.graphics.Brush',
  'androidx.compose.ui.graphics.Color',
  'androidx.compose.ui.graphics.RectangleShape',
  'androidx.compose.ui.platform.LocalConfiguration',
  'androidx.compose.ui.semantics.*',
  'androidx.compose.ui.text.font.FontFamily',
  'androidx.compose.ui.text.font.FontWeight',
  'androidx.compose.ui.text.input.KeyboardCapitalization',
  'androidx.compose.ui.text.input.KeyboardType',
  'androidx.compose.ui.text.input.PasswordVisualTransformation',
  'androidx.compose.ui.text.input.VisualTransformation',
  'androidx.compose.ui.text.style.TextAlign',
  'androidx.compose.ui.text.style.TextDecoration',
  'androidx.compose.ui.unit.dp',
  'androidx.compose.ui.unit.TextUnit',
  'androidx.compose.ui.unit.sp',
  'androidx.compose.ui.window.Dialog',
  'androidx.navigation.NavHostController',
  'kotlinx.coroutines.delay',
  'kotlinx.coroutines.launch',
];

export type { Option, Valeur };

/** Les réglages du rendu réaliste : ReglagesRealisteHumalis (Realiste.kt). */
function realisteKotlinRI(r: NonNullable<SceneRI['realiste']>, ressource: (chemin: string) => string): string {
  const reel = (n: number) => (Number.isInteger(n) ? `${n}.0` : String(n));
  return `ReglagesRealisteHumalis(${[
    r.exposition !== undefined ? `exposition = ${reel(r.exposition)}` : '',
    r.halo !== undefined ? `halo = ${reel(r.halo)}` : '',
    r.sansHalo ? 'sansHalo = true' : '',
    r.sansContact ? 'sansContact = true' : '',
    r.etalonnage ? `etalonnage = ${chaineKotlin(ressource(`${nomDeLaCopie(r.etalonnage.fichier)}.hlut`))}, force = ${reel(r.etalonnage.force)}` : '',
  ].filter(Boolean).join(', ')})`;
}

/** Une partie d'une suite « do { … } catch { … } » : sa ligne, puis son contenu décalé (l'accolade se ferme à la main). */
function suite(e: EcrivainKotlin, ligne: string, contenu: () => void): void {
  e.ligne(ligne);
  e.indenter(contenu);
}

/** Les fenêtres écrites dans une vue, où qu'elles soient. */
function fenetresDe(n: unknown): string[] {
  if (Array.isArray(n)) return n.flatMap(fenetresDe);
  if (n === null || typeof n !== 'object') return [];
  const o = n as { type?: unknown; id?: unknown };
  return [...(o.type === 'fenetre' && typeof o.id === 'string' ? [o.id] : []), ...Object.values(n).flatMap(fenetresDe)];
}
