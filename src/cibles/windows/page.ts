/**
 * Une page (ou un composant écrit en Humalis) en C# : une classe dont les variables sont
 * des Signal, les calculs des propriétés, les événements des méthodes `async Task`, et
 * l'affichage une seule expression qui assemble les éléments de la bibliothèque (UI.*).
 */
import { champsSecrets, litUnSecret } from '../commun/secrets-lus.js';
import { copieReservee, nomsSecrets } from '../commun/copie-reservee.js';
import { recoitUneSuite } from '../commun/suites-recues.js';
import { dicte } from '../commun/dictee-web.js';
import { enregistreSansFenetre } from '../commun/enregistrement-web.js';
import { parleEnDirect } from '../commun/voix-web.js';
import { codeDuChoix } from '../commun/icone-choix.js';
import { champsAffiches, contientUnChamp } from '../commun/champs-affiches.js';
import type { ClassesSi } from '../commun/styles-conditionnels.js';
import { contientZoneDefilante, defilementDe } from '../commun/fil.js';
import type { FonctionsConnues } from '../commun/entiers-natifs.js';
import { nomLumiereScene as nomDeLaCopieLumiere } from '../../ri/lumiere/hlum.js';
import type { FormeRI, SceneRI } from '../../ri/jeux.js';
import { PLACES_ECRAN } from '../../parser/ast-jeux.js';
import { placeBandeauMesures } from '../commun/mesures-scene.js';
import type { ComposantHumalis, Ecran, Etat, Gestionnaire, NoeudVue, Option, Saisie, Valeur } from '../../ri/types.js';
import type { Diagnostic } from '../../analyse/erreurs.js';
import { simplifier } from '../../analyse/elements.js';
import { contientEssai, finitToujours, sousActions } from '../../ri/actions.js';
import { estFichierLocal, nomDeLaCopie } from '../../ri/medias.js';
import { sceneAnimee } from '../commun/jeux-web.js';
import { GENRES_3D } from '../../analyse/jeux3d.js';
import { boutonDuBloc, sansBoutonDuBloc } from '../commun/bloc-cliquable.js';
import { libelleEstCache } from './libelles-caches.js';
import { nomDeLIcone } from './icones.js';
import { libellesEnLangues, messageEnLangues, verificationsDuChamp } from '../../i18n/messages.js';
import { messageNatif } from '../commun/messages.js';
import { reglablesDeLaLigne } from '../commun/largeur-native.js';
import { Ecrivain } from '../web/ecrivain.js';
import { EcrivainActions, type HoteActions } from './actions.js';
import { sequencesCs } from './sequence.js';
import { chaineCs, cleJson, commentaireCs, nomComposant, nomCs, nomMethode, nomPage } from './noms.js';
import { OPTIONS_NON_DESSINEES, styleDesOptions } from './styles.js';
import { ExpressionsCs, type ChampPage, type Lieu, type Portee } from './valeurs.js';
import { utiliseTableaux } from '../commun/tableaux-js.js';
import { convertir, parametreDe, type VueNatifCs } from './natifs.js';
import { contenuDeLAppel } from '../commun/composants-dessines.js';
import type { ConditionsRecues, CssExact, ResolutionPage } from '../commun/css-exact.js';
import { EcrivainDessin, type DemandeDessinCs } from './page-dessinee.js';

/** Ce que toutes les pages partagent : le reste du programme. */
export interface ContexteWindows {
  /** « relire la page » est employée : chaque chargement sait se refaire (src/cibles/commun/relecture.ts). */
  seRelit?: boolean;
  /** Les variables partagées entre les pages (« avec partagee »). */
  partages: Map<string, Lieu>;
  /** « memorisee en secret ». */
  partagesSecrets?: Set<string>;
  /** « "fil" est remonte », « aller en bas de "fil" » : chaque fil nommé dit où en est la personne. */
  filsSuivis?: boolean;
  /** L'opacité au repos du bord réglable d'un bloc de ces classes, si le CSS la dit. */
  reposDuBord?: (classes: string[]) => number | undefined;
  /** Option « --mesurer » : active le bandeau et les compteurs sur toutes les scènes. */
  mesurer?: boolean;
  fonctions: FonctionsConnues;
  composants: Map<string, ComposantHumalis>;
  /** Les vues C# écrites à la main (« sur windows "Carte.cs" »), lues dans leur fichier. */
  natifs?: Map<string, VueNatifCs>;
  /** Les styles des dictionnaires XAML (« utiliser style "windows.xaml" sur windows ») : leurs clés. */
  stylesNatifs?: Set<string>;
  /** Les couleurs nommées (thème et couleurs de Humalis). */
  couleurs: Set<string>;
  /** Les styles nommés traduits (« carte » → Styles.Carte). */
  styles: Set<string>;
  diagnostics: Diagnostic[];
  /** Les options qui ne se dessinent pas encore, rencontrées (dites une fois). */
  nonDessinees: Set<string>;
  /** Les styles qui cachent le libellé d'un champ (libelles-caches.ts). */
  libellesCaches?: string[][][];
  /** Les codes des langues du bloc « langues », la langue de base en premier. */
  langues?: string[];
  /** Le CSS du projet, résolu élément par élément, pour les pages « dessinee pour ». */
  css?: CssExact;
  /** Les composants dessinés à l'endroit d'un appel, écrits après les pages. */
  demandes?: DemandeDessinCs[];
}

interface Methode {
  nom: string;
  /** Les variables de boucle reçues en paramètres (noms Humalis). */
  boucles: string[];
}

const GLYPHES_WIDGETS = new Set(['icone', 'badge', 'avatar', 'progression', 'chargement', 'etoiles', 'compteur', 'selecteurLangue', 'fichier', 'qr', 'audio', 'video', 'reunion', 'ondeMicro']);

/** Indente un morceau de code de plusieurs lignes (sauf sa première ligne). */
const decaler = (code: string, espaces = '  ') => code.replace(/\n/g, `\n${espaces}`);

/** `UI.Pile(\n    a,\n    b)` : un appel dont chaque argument est sur sa ligne. */
function appel(fonction: string, args: string[]): string {
  if (args.length === 0) return `${fonction}()`;
  if (args.length === 1 && !args[0].includes('\n') && args[0].length < 80) return `${fonction}(${args[0]})`;
  return `${fonction}(\n  ${args.map((a) => decaler(a)).join(',\n  ')})`;
}

export class GenerateurBloc implements HoteActions {
  readonly x: ExpressionsCs;
  readonly etatsRequetes = new Set<string>();
  readonly fenetres = new Set<string>();
  readonly dansUnePage = true;
  private readonly portee: Portee;
  private readonly actions: EcrivainActions;
  private ligne: number;

  private readonly clics = new Map<string, Methode[]>();
  private readonly survols = new Map<string, Methode[]>();
  /** Le bouton et le signal d'erreur que le CSS dessine pour le choix de fichier en cours d'écriture. */
  private boutonDeFichier?: string;
  private erreurDeFichier?: string;
  private readonly changements = new Map<string, Methode[]>();
  /** « quand l'ordre de taches change » : les méthodes de chaque variable de liste. */
  private readonly ordres = new Map<string, Methode[]>();
  /** « colle un fichier dans "x" » : la méthode du champ. */
  private readonly collages = new Map<string, Methode>();
  private readonly soumissions = new Map<string, Methode>();
  private secrets?: Set<string>;
  private readonly formulaires = new Map<string, string[]>();
  private readonly saisies = new Map<string, Saisie | undefined>();
  private readonly libellesLangues = new Map<string, Map<string, string>>();
  private readonly textesChanges = new Set<string>();
  private readonly visibles = new Set<string>();
  private readonly raccourcis = new Map<string, string>();
  private readonly methodes: string[] = [];
  private readonly chargements: string[] = [];
  private readonly constructeur: string[] = [];
  private readonly touches: { touches: string; appel: string }[] = [];
  /** Les jeux : la méthode de chaque scène qu'on touche, et « a chaque image » dans la page. */
  private readonly touchesScene = new Map<string, string>();
  private jeuEnBoucle = false;
  private readonly nomsPris = new Set<string>();
  private titreVu = false;
  /** « arrive en bas de "catalogue" » : la méthode, et le bouton « Voir plus » sous le bloc. */
  private readonly bas = new Map<string, { methode: Methode; g: Gestionnaire }>();
  /** « glisse vers … sur "x" » : la méthode de chaque sens, par bloc. */
  private readonly gestes = new Map<string, Partial<Record<'gauche' | 'droite' | 'haut' | 'bas', string>>>();
  /** Les variables reçues du système (« fichier », « partage » d'une forme) : lues dans les arguments, sinon leur valeur de départ. */
  readonly depuisArguments = new Set<string>();
  /** Les événements écrits dans une boucle : enregistrés quand tous les champs sont connus. */
  /** Les boucles qui contiennent un champ : leur suivi des lignes (LignesHumalis), et l'identité de la ligne dans le code produit. */
  private readonly bouclesAChamps = new Map<NoeudVue, { suivi: string; cle: string }>();
  /** L'identité de la ligne autour de ce qui s'écrit. */
  private ligneIci?: string;
  private readonly enAttente: { g: Gestionnaire; boucles: string[] }[] = [];
  /** Ce qui donne la position de la ligne à un événement d'une boucle. */
  private readonly rangs = new Map<string, string>();

  constructor(
    private readonly ecran: Ecran,
    private readonly ctx: ContexteWindows,
    private readonly genre: 'page' | 'composant',
    private readonly classe: string,
    private readonly racine?: { classes: string[]; options: Option[] },
    /** Un composant dessiné à l'endroit de son appel : les styles résolus là. */
    private readonly dessin?: ResolutionPage,
    /** Les conditions de style que cet appel lui donne : celles des blocs qui l'entourent. */
    private readonly recues?: ConditionsRecues,
  ) {
    this.ligne = ecran.ligne;
    this.portee = { variables: new Map(ctx.partages), champs: new Map(), fonctions: ctx.fonctions };
    this.x = new ExpressionsCs(this.portee, (quoi) => this.refuser(quoi));
    this.x.affichage = true;
    this.actions = new EcrivainActions(this);
    for (const nom of ecran.etatsRequetes ?? []) this.etatsRequetes.add(nom);
  }

  situer(ligne: number): void {
    this.ligne = ligne;
  }

  avertir(message: string, ligne = this.ligne): void {
    if (!this.ctx.diagnostics.some((d) => d.ligne === ligne && d.message === message)) this.ctx.diagnostics.push({ gravite: 'avertissement', ligne, message });
  }

  /** « copier … » d'un mot de passe tapé ou d'une variable gardée en secret : la copie ne traîne pas. */
  copieReservee(valeur: Valeur): boolean {
    return copieReservee(valeur, new Set([...nomsSecrets(this.ecran.etat), ...(this.ctx.partagesSecrets ?? [])]), (this.secrets ??= champsSecrets(this.ecran.vue)));
  }

  refuser(quoi: string): void {
    const message = quoi.startsWith('«') || quoi.startsWith('une ') || quoi.startsWith('un ')
      ? `${quoi} n'existe pas encore sur la cible Windows : compilez avec une autre cible, ou retirez cette ligne.`
      : `${quoi} ne se traduit pas en C# : vérifiez cette ligne.`;
    if (!this.ctx.diagnostics.some((d) => d.ligne === this.ligne && d.message === message)) this.ctx.diagnostics.push({ gravite: 'erreur', ligne: this.ligne, message });
  }

  private nomUnique(base: string): string {
    let nom = base;
    let i = 2;
    while (this.nomsPris.has(nom) || this.portee.variables.has(nom)) nom = `${base}${i++}`;
    this.nomsPris.add(nom);
    return nom;
  }

  // ─── Le recensement ──────────────────────────────────────────────────────

  private recenser(noeuds: NoeudVue[], boucles: string[], formulaire?: string): void {
    for (const n of noeuds) {
      switch (n.type) {
        case 'element':
          if (n.genre === 'champ') this.recenserChamp(n, formulaire, [...boucles].reverse().find((b) => b.startsWith('cle_ligne_')));
          if (n.raccourci) this.raccourcis.set(n.id, n.raccourci);
          break;
        case 'formulaire':
          this.formulaires.set(n.id, []);
          this.recenser(n.corps, boucles, n.id);
          break;
        case 'bloc':
        case 'carte':
          this.recenser(n.corps, boucles, formulaire);
          break;
        case 'fenetre':
          this.fenetres.add(n.id);
          this.recenser(n.corps, boucles, formulaire);
          break;
        case 'condition':
          this.recenser(n.alors, boucles, formulaire);
          this.recenser(n.sinon, boucles, formulaire);
          break;
        case 'repetition': {
          // Un champ de la boucle a une valeur par ligne : ses événements reçoivent aussi l'identité de la ligne.
          const cle = contientUnChamp(n.corps) ? `cle_ligne_${n.variable}` : undefined;
          if (cle) this.bouclesAChamps.set(n, { suivi: this.nomUnique(nomCs(`lignes_${n.variable}`)), cle: nomCs(cle) });
          const dedans = [...boucles, n.variable, ...(n.rang ? [n.rang] : []), ...(cle ? [cle] : [])];
          for (const g of n.gestionnaires) this.enAttente.push({ g, boucles: dedans });
          this.recenser(n.corps, dedans, formulaire);
          break;
        }
      }
    }
  }

  private recenserChamp(n: Extract<NoeudVue, { type: 'element' }>, formulaire?: string, cle?: string): void {
    const libelle = n.contenu.type === 'texte' && n.contenu.parties.every((p) => 'texte' in p) ? n.contenu.parties.map((p) => ('texte' in p ? p.texte : '')).join('') : n.id;
    const signal = this.nomUnique(nomCs(`champ_${simplifier(libelle) || n.id}`));
    this.portee.champs.set(n.id, { signal: cle ? `${signal}[${nomCs(cle)}]` : signal, ...(cle ? { lignes: signal } : {}), sorte: n.saisie?.sorte ?? 'texte', libelle, cle: cleJson(libelle) });
    this.saisies.set(n.id, n.saisie);
    this.libellesLangues.set(n.id, libellesEnLangues(n.contenu));
    if (formulaire !== undefined) this.formulaires.get(formulaire)?.push(n.id);
  }

  /** Un événement devient une méthode ; on retient ce qui l'appelle. */
  private enregistrer(g: Gestionnaire, boucles: string[]): void {
    const cible = g.cibles[0] ? nomMethode(simplifier(g.cibles[0]) || 'element') : '';
    const base = {
      clic: `QuandClique${cible}`, survol: `QuandSurvole${cible}`, soumission: `QuandEnvoie${cible}`, chargement: 'QuandLaPageSeCharge',
      minuterie: 'QuandLaMinuterieSonne', touche: 'QuandOnAppuie', saisie: `QuandOnEcritDans${cible}`, pauseSaisie: `QuandOnArreteDEcrireDans${cible}`,
      changement: `QuandChange${cible}`, collage: `QuandOnColleDans${cible}`, bas: 'QuandOnArriveEnBas', ordre: 'QuandLOrdreChange', glisse: `QuandOnGlisse${pascalSens(g.sens)}`, commandeMenu: 'QuandLaCommandeEstChoisie', arrierePlan: 'EnArrierePlan',
      adresseVueWeb: 'QuandLAdresseChange', image: 'AChaqueImage', toucheScene: `QuandOnToucheLaScene${nomMethode(simplifier((g.cibles[0] ?? '').replace(/^scene-/, '')) || 'jeu')}`,
      evenementSalon: `QuandLEvenement${nomMethode(simplifier(g.cibles[0] ?? '') || 'evenement')}Arrive`,
      fermetureFenetre: `QuandFermeFenetre${nomMethode(simplifier((g.cibles[0] ?? '').replace(/^fenetre_/, '')) || 'fenetre')}`,
    }[g.declencheur]!;
    // « en arriere plan » d'une page : une tâche planifiée à part (voir formes.ts), pas une méthode de la page.
    if (g.declencheur === 'arrierePlan') {
      if (this.genre !== 'page') this.ctx.diagnostics.push({ gravite: 'erreur', ligne: g.ligne, message: '« en arriere plan : » s\'écrit dans une page, pas dans un composant.' });
      return;
    }
    if (['commandeMenu', 'arrierePlan', 'adresseVueWeb'].includes(g.declencheur)) {
      this.ligne = g.ligne;
      const nom = { bas: '« quand on arrive en bas de »', commandeMenu: '« menu de l\'application »', arrierePlan: '« en arriere plan »', adresseVueWeb: '« quand la vue web … change d\'adresse »' }[g.declencheur as 'bas'];
      this.refuser(nom);
      return;
    }
    const methode: Methode = { nom: this.nomUnique(base), boucles };
    this.ecrireMethode(methode, g);
    if (g.declencheur === 'ordre' && g.variable) this.ordres.set(g.variable, [...(this.ordres.get(g.variable) ?? []), methode]);
    for (const id of g.cibles) {
      if (g.declencheur === 'clic') this.clics.set(id, [...(this.clics.get(id) ?? []), methode]);
      if (g.declencheur === 'changement') this.changements.set(id, [...(this.changements.get(id) ?? []), methode]);
      if (g.declencheur === 'survol') this.survols.set(id, [...(this.survols.get(id) ?? []), methode]);
      if (g.declencheur === 'soumission') this.soumissions.set(id, methode);
      if (g.declencheur === 'collage') this.collages.set(id, methode);
      if (g.declencheur === 'bas') this.bas.set(id, { methode, g });
      if (g.declencheur === 'glisse' && g.sens) this.gestes.set(id, { ...this.gestes.get(id), [g.sens]: methode.nom });
    }
    const lancer = `UI.Lancer(${methode.nom})`;
    switch (g.declencheur) {
      case 'chargement':
      case 'minuterie':
        this.chargements.push(`await ${methode.nom}();`);
        break;
      case 'touche':
        if (g.touches) this.touches.push({ touches: g.touches, appel: lancer });
        break;
      // Les jeux (Humalis/Jeux.cs) : « a chaque image » démarre avec la page et s'arrête en la quittant.
      case 'image': {
        const boucle = this.nomUnique('hBoucle');
        this.chargements.push(`var ${boucle} = JeuHumalis.Boucle(${methode.nom}${g.tantQue ? `, () => ${this.x.condition(g.tantQue)}` : ''});`, `Arreter(${boucle});`);
        this.jeuEnBoucle = true;
        break;
      }
      case 'toucheScene':
        for (const id of g.cibles) this.touchesScene.set(id, methode.nom);
        break;
      // « quand la fenetre "…" se ferme » : chaque passage d'ouverte à fermée, tant que la page est ouverte.
      case 'fermetureFenetre':
        for (const id of g.cibles) this.chargements.push(`SurFermeture(${chaineCs(id)}, ${methode.nom});`);
        break;
      // « quand un evenement "tour" arrive » : la page écoute le salon tant qu'elle est ouverte (Humalis/Salons.cs).
      case 'evenementSalon': {
        const ecoute = this.nomUnique('hSalon');
        this.chargements.push(`var ${ecoute} = SalonHumalis.Ecouter(ev => { if (ev.Nom == ${chaineCs(g.cibles[0] ?? '')}) { SalonHumalis.Recevant(ev); ${lancer}; } });`, `Arreter(${ecoute});`);
        break;
      }
      case 'saisie':
      case 'pauseSaisie':
        for (const id of g.cibles) {
          const champ = this.portee.champs.get(id);
          if (!champ) continue;
          if (g.declencheur === 'saisie') this.constructeur.push(`${champ.signal}.Change += _ => ${lancer};`);
          else {
            const pause = this.nomUnique('hPause');
            this.constructeur.push(`var ${pause} = new Pause(${g.millisecondes ?? 500}, ${methode.nom});`, `Arreter(${pause});`, `${champ.signal}.Change += _ => ${pause}.Relancer();`);
          }
        }
        break;
    }
  }

  private ecrireMethode(m: Methode, g: Gestionnaire): void {
    // Une action qui échoue s'arrête et le dit (UI.Lancer) : ses valeurs ne deviennent pas vides en silence.
    this.x.affichage = false;
    try { this.ecrireMethodeNue(m, g); } finally { this.x.affichage = true; }
  }

  private ecrireMethodeNue(m: Methode, g: Gestionnaire): void {
    this.ligne = g.ligne;
    const e = new Ecrivain();
    const params = m.boucles.map((b) => `object? ${nomCs(b)}`).join(', ');
    if (g.declencheur === 'chargement' && /"garde":"(montrer|rejouer|peindre)"/.test(JSON.stringify(g.actions))) e.ligne(`private readonly LecturesGardees.Chargement garde${m.nom} = new();`);
    e.ligne(`private async Task ${m.nom}(${params})`);
    e.ligne('{');
    e.indenter(() => {
      const noms: [string, Lieu][] = m.boucles.map((b) => [b, { lire: nomCs(b), locale: nomCs(b) }]);
      this.x.avec(noms, () => {
        if (litUnSecret(g, (this.secrets ??= champsSecrets(this.ecran.vue)))) e.ligne('UI.CacherSecrets();');
        if (g.declencheur === 'soumission') for (const id of g.cibles) this.verifications(e, id);
        // Une page qui lit la session attend de savoir qui est connecté.
        const corps = new Ecrivain();
        const formulaires = g.declencheur === 'soumission' && !finitToujours(g.actions) ? g.cibles : [];
        // Après un envoi réussi, les champs du formulaire sont vidés, comme sur le web ; « avec valeur … » : la valeur de départ.
        const vider = formulaires.flatMap((f) => this.formulaires.get(f) ?? []).flatMap((id) => {
          const champ = this.portee.champs.get(id);
          const depart = this.saisies.get(id)?.valeur;
          return champ ? [`${champ.signal}.Ecrire(${depart ? `UI.Depart(${this.x.expr(depart)}, ${chaineCs(champ.sorte)})` : champ.sorte === 'case' ? 'false' : champ.sorte === 'nombre' ? '(object?)null' : '""'});`] : [];
        });
        const rattrape = vider.length > 0 && contientEssai(g.actions);
        if (rattrape) corps.ligne('var garderLesChamps = false;');
        this.actions.ecrire(corps, g.actions, rattrape);
        if (rattrape) {
          // Une erreur rattrapée : la suite s'est exécutée, mais les champs restent remplis pour corriger.
          corps.ligne('if (!garderLesChamps)');
          corps.ligne('{');
          corps.indenter(() => vider.forEach((l) => corps.ligne(l)));
          corps.ligne('}');
        } else for (const l of vider) corps.ligne(l);
        let texte = corps.texte();
        // « relire la page » : refait, ce chargement remplace ses minuteries au lieu d'en ajouter.
        if (this.ctx.seRelit && g.declencheur === 'chargement') { let rang = 0; texte = texte.replace(/\bArreter\((\w*[mM]inuterie\w*)\);/g, (_, nom: string) => `ArreterDuChargement("${m.nom}${++rang}", ${nom});`); }
        if (/\bSession\.(Connecte|Admin|ARole)\b/.test(texte)) e.ligne('await Session.Attendre();');
        if (g.tantQue) e.ligne(`if (!(${this.x.condition(g.tantQue)})) return;`);
        // « pages gardees sur l'appareil » : ses lectures montrent d'abord ce qui est gardé ; il se rejoue si la suite en dépend.
        if (/\bchargementHumalis\./.test(texte)) {
          e.ligne(`var chargementHumalis = garde${m.nom};`);
          e.ligne(`chargementHumalis.Commencer(${m.nom});`);
        }
        for (const l of texte.trimEnd().split('\n')) if (l.length) e.ligne(l);
      });
      if (!finitToujours(g.actions)) e.ligne('await Task.CompletedTask;');
    });
    e.ligne('}');
    this.methodes.push(e.texte());
  }

  /** Ce qui est vérifié avant d'envoyer un formulaire : un champ obligatoire vide, un email mal écrit… */
  private verifications(e: Ecrivain, formulaire: string): void {
    const affiches = champsAffiches(this.ecran.vue);
    const visible = new Map<string, string>();
    for (const id of this.formulaires.get(formulaire) ?? []) {
      const { test, blocs } = affiches.get(id) ?? { blocs: [] };
      const conditions = [...(test ? [`(${this.x.condition(test)})`] : []), ...blocs.filter((b) => this.visibles.has(b)).map((b) => `EstVisible(${chaineCs(b)})`)];
      const champ = this.portee.champs.get(id);
      if (!champ || conditions.length === 0) continue;
      // Un champ qui n'est pas à l'écran vaut vide, et n'est pas vérifié.
      visible.set(id, conditions.join(' && '));
      e.ligne(`if (!(${conditions.join(' && ')})) ${champ.signal}.Ecrire(${champ.sorte === 'case' ? 'false' : champ.sorte === 'nombre' ? 'null' : '""'});`);
    }
    for (const id of this.formulaires.get(formulaire) ?? []) {
      const champ = this.portee.champs.get(id);
      if (!champ) continue;
      const saisie = this.saisies.get(id);
      const versions = this.libellesLangues.get(id) ?? new Map<string, string>();
      const langues = this.ctx.langues ?? ['fr'];
      const messages = verificationsDuChamp('v', saisie, langues.map((code) => ({ code, libelle: versions.get(code) ?? champ.libelle }))).map(([, m]) => (m.length > 1 ? `Langues.T(${m.map((x) => `(${chaineCs(x.code)}, ${chaineCs(x.texte)})`).join(', ')})` : chaineCs(m[0].texte)));
      const tests = testsDuChamp(`${champ.signal}.Valeur`, saisie);
      messages.forEach((message, i) => {
        if (tests[i] === undefined) return;
        e.ligne(`if (${visible.has(id) ? `${visible.get(id)} && (${tests[i]})` : tests[i]}) { Messages.Afficher(${message}, "erreur"); return; }`);
      });
    }
  }

  // ─── La classe ───────────────────────────────────────────────────────────

  generer(espace: string): string {
    const ecran = this.ecran;
    const e = new Ecrivain();
    const champsEtat: string[] = [];
    const initialisations: string[] = [];

    // Les paramètres d'un composant : des valeurs lues à chaque dessin.
    if (this.dessin) champsEtat.push('private readonly (int, int) placeDessin;', ...(this.recues?.tous() ?? []).map((nom) => `private readonly Func<bool> ${nom};`));
    const parametres = this.genre === 'composant' ? (ecran as ComposantHumalis).parametres ?? [] : [];
    for (const p of parametres) {
      const nom = nomCs(p.nom);
      this.nomsPris.add(nom);
      champsEtat.push(`private readonly Func<object?> ${nom};`);
      this.portee.variables.set(p.nom, { lire: `${nom}()` });
    }
    // Les valeurs lues dans l'adresse et les filtres d'une page.
    for (const p of ecran.parametresAdresse ?? []) {
      const nom = this.nomUnique(nomCs(p));
      champsEtat.push(`private readonly Signal ${nom};`);
      initialisations.push(`${nom} = new Signal(arguments.Lire(${chaineCs(p)}));`);
      this.portee.variables.set(p, { lire: `${nom}.Lire()`, signal: nom });
    }
    for (const f of ecran.filtres ?? []) {
      const nom = this.nomUnique(nomCs(f.nom));
      champsEtat.push(`private readonly Signal ${nom};`);
      initialisations.push(`${nom} = new Signal(arguments.Filtre(${chaineCs(f.nom)}${f.nombre ? ', nombre: true' : ''}));`);
      this.portee.variables.set(f.nom, { lire: `${nom}.Lire()`, signal: nom });
    }
    // Les variables : des Signal ; leur valeur de départ peut lire les précédentes.
    for (const etat of ecran.etat) {
      const nom = this.nomUnique(nomCs(etat.nom));
      champsEtat.push(`private readonly Signal ${nom};`);
      initialisations.push(`${nom} = ${this.signalDeDepart(etat)};`);
      this.portee.variables.set(etat.nom, { lire: `${nom}.Lire()`, signal: nom });
    }
    this.recenser(ecran.vue, []);
    this.preparer();
    // Les calculs : des propriétés, recalculées à chaque lecture.
    const calculs: string[] = [];
    // Un calcul qui rend un tableau de données est un signal de la page, calculé à part (TableauxPages.cs).
    const tableaux = this.calculsDeTableaux();
    const nomsCalculs = ecran.calculs.map((c) => {
      const nom = this.nomUnique(nomCs(c.nom));
      this.portee.variables.set(c.nom, tableaux.get(c.nom) === 'fond' ? { lire: `${nom}.Lire()`, signal: nom } : { lire: nom });
      return nom;
    });
    ecran.calculs.forEach((c, i) => {
      if (tableaux.get(c.nom) !== 'fond') {
        calculs.push(`private object? ${nomsCalculs[i]} => ${this.x.expr(c.valeur)};`);
        return;
      }
      champsEtat.push(`private readonly Signal ${nomsCalculs[i]} = new(null);`);
      const construction = c.valeur.type === 'tableau' ? this.x.tableauCs(c.valeur.noeud) : `TableauxPage.Present(${this.x.expr(c.valeur)})`;
      const attente = this.variablesLues(c.valeur).filter((nom) => tableaux.has(nom)).map((nom) => `Etat(${chaineCs(nom)})`);
      this.constructeur.push(`Arreter(new Effet(() => TableauxPage.Calculer(() => ${construction}, ${nomsCalculs[i]}, Etat(${chaineCs(c.nom)}), () => new EtatRequete[] { ${attente.join(', ')} })));`);
    });
    for (const { g, boucles } of this.enAttente) this.enregistrer(g, boucles);
    for (const g of ecran.gestionnaires) this.enregistrer(g, []);
    // « calcul proches = les 5 plus proches de … parmi article » : relue 300 ms après le dernier changement du texte.
    for (const r of ecran.recherchesSens ?? []) {
      const lieu = this.portee.variables.get(r.variable);
      if (!lieu?.signal) continue;
      const pause = this.nomUnique('hProchesPause');
      const jeton = this.nomUnique('hProchesJeton');
      const texte = this.x.enTexte(r.texte);
      this.constructeur.push(
        `var ${pause} = new Pause(300, async () => { var ${jeton} = Jeton(${chaineCs(r.variable)}); var hLus = await IaServeur.Proches(${chaineCs(r.adresse.startsWith('/') ? r.adresse : '/api/' + r.adresse)}, ${texte}, ${r.nombre}); if (EstDernier(${chaineCs(r.variable)}, ${jeton})) ${lieu.signal}.Ecrire(hLus); });`,
        `Arreter(${pause});`,
        `Arreter(new Effet(() => { _ = ${texte}; ${pause}.Relancer(); }));`,
      );
    }
    for (const champ of this.portee.champs.values()) champsEtat.push(`private readonly ${champ.lignes ? 'ChampsDeLignes' : 'Signal'} ${champ.lignes ?? champ.signal} = new(${champ.sorte === 'case' ? 'false' : champ.sorte === 'nombre' ? 'null' : '""'});`);
    for (const { suivi } of this.bouclesAChamps.values()) champsEtat.push(`private readonly LignesHumalis ${suivi} = new();`);
    this.ligne = ecran.ligne;
    const dessinee = this.genre === 'page' && ecran.dessin && this.ctx.css ? this.ctx.css.resoudreVariantes(ecran.vue, ecran.dessin, 'windows') : this.dessin;
    const ecrivain = dessinee ? new EcrivainDessin(this.hoteDessin(dessinee), this.genre === 'composant', this.recues) : undefined;
    const contenuDessine = ecrivain?.contenu(ecran.vue);
    const vue = ecrivain ? '' : this.racine ? `UI.Region(${this.styler(this.vue(ecran.vue, [], undefined), this.racine.classes, this.racine.options, 'bloc')}, ${chaineCs(ecran.nom)})` : this.vue(ecran.vue, [], undefined);

    e.ligne('// Produit par Humalis : ne pas modifier à la main, recompiler le fichier .humalis.');
    e.ligne('using System;');
    e.ligne('using System.Collections.Generic;');
    e.ligne('using System.Linq;');
    e.ligne('using System.Threading.Tasks;');
    e.ligne('using System.Windows;');
    e.ligne('using System.Windows.Controls;');
    e.ligne('using System.Windows.Media;');
    e.ligne('using Humalis;');
    e.ligne();
    e.ligne(`namespace ${espace};`);
    e.ligne();
    e.ligne(`/// <summary>${this.genre === 'page' ? `La page « ${commentaireCs(ecran.nom)} »` : `Le composant « ${commentaireCs(ecran.nom)} »`} (ligne ${ecran.ligne}).</summary>`);
    e.ligne(`public sealed class ${this.classe} : ${this.genre === 'page' ? 'PageHumalis' : 'ComposantHumalis'}`);
    e.ligne('{');
    e.indenter(() => {
      for (const c of champsEtat) e.ligne(c);
      if (champsEtat.length) e.ligne();
      for (const c of calculs) e.ligne(c);
      if (calculs.length) e.ligne();
      if (this.genre === 'page') {
        e.ligne(`public ${this.classe}(Arguments arguments)`);
      } else {
        e.ligne(`public ${this.classe}(${[...parametres.map((p) => `Func<object?> ${nomCs(p.nom)}`), ...(this.recues?.tous() ?? []).map((nom) => `Func<bool> ${nom}`), ...(this.dessin ? ['(int, int) placeDessin = default'] : [])].join(', ')})`);
      }
      e.ligne('{');
      e.indenter(() => {
        for (const p of parametres) e.ligne(`this.${nomCs(p.nom)} = ${nomCs(p.nom)};`);
        for (const nom of this.recues?.tous() ?? []) e.ligne(`this.${nom} = ${nom};`);
        if (this.dessin) e.ligne('this.placeDessin = placeDessin;');
        for (const i of initialisations) e.ligne(i);
        for (const c of this.constructeur) e.ligne(c);
      });
      e.ligne('}');
      e.ligne();
      if (this.genre === 'page') {
        e.ligne(`public override string Nom => ${chaineCs(ecran.nom)};`);
        if (ecran.parametresAdresse?.length) e.ligne(`public override string[] ParametresDAdresse => new[] { ${ecran.parametresAdresse.map((p) => chaineCs(p)).join(', ')} };`);
        if (ecran.reservee) {
          e.ligne(`public override string? Reservee => ${chaineCs(ecran.reservee.qui)};`);
          e.ligne(`public override string? Sinon => ${chaineCs(ecran.reservee.sinon)};`);
        }
        if (ecran.sansEntete) e.ligne('public override bool SansEntete => true;');
        if (ecran.sansPied) e.ligne('public override bool SansPied => true;');
        if (ecran.pleineFenetre) e.ligne('public override bool PleineFenetre => true;');
        e.ligne();
      }
      if (ecrivain && this.genre === 'page') {
        const d = ecran.dessin!;
        e.ligne('public override bool Dessinee => true;');
        e.ligne(`public override FrameworkElement Construire() => new PageDessinee(${d.largeur}, ${d.hauteur}, ${ecran.pleineFenetre === true}, () => ${ecrivain.code(dessinee!.fond)}, () => ${ecrivain.code(dessinee!.page)}, () => ${contenuDessine});`);
      } else if (ecrivain) {
        // Dessiné à la place de son appel : la boîte qui l'appelle place elle-même ce qu'il contient.
        e.ligne(`public override object?[] Dessiner() => ${contenuDessine};`);
        e.ligne('public override FrameworkElement Construire() => new Border();');
      } else e.ligne(`public override FrameworkElement Construire() => ${decaler(vue)};`);
      // Une conversation en direct finit avec la page (ou le composant) qui l'a ouverte.
      if (parleEnDirect([ecran.vue, ecran.gestionnaires])) this.chargements.unshift('Arreter(ConversationHumalis.DeLaPage);');
      // Une réponse reçue peu à peu aussi : la connexion se ferme.
      if (recoitUneSuite([ecran.vue, ecran.gestionnaires])) {
        e.ligne('private readonly ReponsesOuvertesHumalis hSuites = new();');
        this.chargements.unshift('Arreter(hSuites);');
      }
      // Un enregistrement sans fenêtre aussi : rien n'est gardé, le micro s'éteint.
      if (enregistreSansFenetre([ecran.vue, ecran.gestionnaires])) this.chargements.unshift('Arreter(EnregistrementSansFenetre.DeLaPage);');
      if (dicte([ecran.vue, ecran.gestionnaires])) this.chargements.unshift('Arreter(DicteeHumalis.DeLaPage);');
      if (this.ctx.seRelit && this.chargements.length) this.chargements.unshift('SeRelire();');
      if (this.chargements.length) {
        e.ligne();
        e.ligne('public override async Task Charger()');
        e.ligne('{');
        e.indenter(() => this.chargements.forEach((c) => e.ligne(c)));
        e.ligne('}');
      }
      const touches = [...this.touches];
      for (const [id, t] of this.raccourcis) {
        const clics = this.clics.get(id);
        const soumission = this.soumissions.get(id);
        if (clics?.length && clics.every((m) => m.boucles.length === 0)) touches.push({ touches: t, appel: `UI.Lancer(${clics[0].nom})` });
        else if (soumission) touches.push({ touches: t, appel: `UI.Lancer(${soumission.nom})` });
      }
      if (this.bas.size) {
        e.ligne();
        e.ligne('public override async Task EnBas()');
        e.ligne('{');
        e.indenter(() => {
          for (const { methode, g } of this.bas.values()) e.ligne(g.tantQue ? `if (${this.x.condition(g.tantQue)}) await ${methode.nom}();` : `await ${methode.nom}();`);
        });
        e.ligne('}');
      }
      if (touches.length) {
        e.ligne();
        e.ligne('public override bool Touche(string touches)');
        e.ligne('{');
        e.indenter(() => {
          e.ligne('switch (touches)');
          e.ligne('{');
          e.indenter(() => {
            for (const [t, appels] of regrouper(touches)) e.ligne(`case ${chaineCs(t)}: ${appels.map((a) => `${a};`).join(' ')} return true;`);
          });
          e.ligne('}');
          e.ligne('return false;');
        });
        e.ligne('}');
      }
      for (const m of this.methodes) {
        e.ligne();
        for (const l of m.trimEnd().split('\n')) e.ligne(l);
      }
    });
    e.ligne('}');
    return quatreEspaces(e.texte());
  }

  /** Ce que la page dessinée reprend de la page ordinaire : les événements, les textes, les saisies. */
  private hoteDessin(exact: ResolutionPage): ConstructorParameters<typeof EcrivainDessin>[0] {
    const message = (fr: string) => messageNatif(fr, { langues: (this.ctx.langues ?? ['fr']).map((code) => ({ code }) as never) }, { chaine: chaineCs, langues: (v) => `Langues.T(${v.map((l) => `(${chaineCs(l.code)}, ${chaineCs(l.texte)})`).join(', ')})` });
    return {
      x: this.x, css: this.ctx.css!, exact, suitLesFils: Boolean(this.ctx.filsSuivis),
      demander: (appel, composant, recues) => {
        const demandes = (this.ctx.demandes ??= []);
        const vue = contenuDeLAppel(appel, composant);
        // Le même appel, écrit deux fois (une boucle dans une autre variante) : la même classe.
        const lue = demandes.find((d) => d.vue === vue && d.exact === exact);
        if (lue) return lue.classe;
        const classe = `${nomComposant(composant.nom)}Dessine${demandes.length + 1}`;
        demandes.push({ composant, vue, exact, classe, recues });
        return classe;
      },
      avertir: (message, ligne) => this.avertir(message, ligne),
      ordinaire: (n, boucles, formulaire) => this.noeud(n, boucles, formulaire),
      fichier: (n, bouton, erreur) => {
        this.boutonDeFichier = bouton;
        this.erreurDeFichier = erreur;
        try { return this.noeud(n, [], undefined); } finally { this.boutonDeFichier = undefined; this.erreurDeFichier = undefined; }
      },
      partiesFichier: (n) => {
        const parties = exact.partiesDe(n);
        if (parties?.has('liste') || parties?.has('erreur')) {
          return {
            ...(parties.has('liste') ? { liste: { code: parties.get('liste')!, masque: false } } : {}),
            ...(parties.has('erreur') ? { erreur: { code: parties.get('erreur')!, masque: false } } : {}),
          };
        }
        if (!this.ctx.css) return {};
        const noeudListe: NoeudVue = { type: 'bloc', genre: 'fichier-liste' as never, classes: [], options: [], corps: [], ligne: n.ligne };
        const noeudErreur: NoeudVue = { type: 'element', id: `${n.id}_erreur`, genre: 'texte', contenu: { type: 'texte', parties: [] }, classes: ['humalis-fichier-erreur'], classesSi: [], options: [], ligne: n.ligne };
        const remplacer = (liste: NoeudVue[]): NoeudVue[] => liste.map((x): NoeudVue => {
          if (x === n) return { type: 'bloc', genre: 'fichier' as never, classes: n.classes, options: n.options, corps: [noeudListe, noeudErreur], ligne: n.ligne };
          if (x.type === 'bloc' || x.type === 'formulaire' || x.type === 'fenetre' || x.type === 'repetition' || x.type === 'carte') return { ...x, corps: remplacer(x.corps) };
          if (x.type === 'condition') return { ...x, alors: remplacer(x.alors), sinon: remplacer(x.sinon) };
          return x;
        });
        const r = this.ctx.css.resoudreVariantes(remplacer(this.ecran.vue), this.ecran.dessin ?? { largeur: 1280, hauteur: 820 }, 'windows');
        return { liste: r.de(noeudListe), erreur: r.de(noeudErreur) };
      },
      texteDe: (n) => this.texteDe(n),
      clics: (id) => this.appelMethodes(this.clics.get(id)),
      survols: (id) => this.appelMethodes(this.survols.get(id)),
      soumission: (formulaire) => {
        const lue = formulaire !== undefined ? this.soumissions.get(formulaire) : undefined;
        return lue ? this.appelMethodes([lue]) : undefined;
      },
      allerDuLien: (n) => this.allerDuLien(n),
      actionDuLien: (n) => this.appelMethodes(this.clics.get(n.id), this.allerDuLien(n)),
      image: (n) => this.image(n),
      sourceMedia: (v) => this.sourceMedia(v),
      invalide: n => '(' + testsDuChamp(`${(this.portee.champs.get(n.id) as ChampPage).signal}.Lire()`, n.saisie).join(' || ') + ')',
      saisie: (n, formulaire) => this.champ(n, formulaire).replace(/\)$/, ', nu: true)'),
      visible: (id) => this.visibles.has(id),
      libelleEnfonce: () => message('enfoncé'), message,
      signal: (nom) => this.portee.variables.get(nom)?.signal,
      ordre: (nom) => this.appelMethodes(this.ordres.get(nom)),
      textesDeFenetre: (n) => {
        const enLangues = (texte: string, langues?: { code: string; texte: string }[]) => (langues?.length ? `Langues.T(${langues.map((l) => `(${chaineCs(l.code)}, ${chaineCs(l.texte)})`).join(', ')})` : chaineCs(texte));
        return { titre: enLangues(n.titre, n.titreLangues), ...(n.description !== undefined ? { description: enLangues(n.description, n.descriptionLangues) } : {}) };
      },
      description: (n) => this.descriptionLue(n),
      boucleAChamps: (n) => this.bouclesAChamps.get(n),
      ligneIci: () => this.ligneIci,
      poserLigne: (cle) => { this.ligneIci = cle; },
      rang: (nom, code) => { this.rangs.set(nom, code); },
      gestes: (id) => {
        const g = id !== undefined ? this.gestes.get(id) : undefined;
        return g && (['gauche', 'droite', 'haut', 'bas'] as const).map((s) => g[s] ?? 'null').join(', ');
      },
      composantNatif: (n) => this.composant(n),
      tableauDeDonnees: (n) => this.tableauDeDonnees(n),
      graphique: (n) => {
        const { donnees, textes, enLangues } = this.donneesDuGraphique(n);
        const series = n.series.map((s) => `new SerieLue(${enLangues(s.nom, s.nomLangues)}, ${s.valeur !== undefined ? chaineCs(cleJson(s.valeur)) : 'null'}${s.couleur ? `, ${chaineCs(s.couleur)}` : ''})`);
        return {
          donnees: [...donnees, `() => new[] { ${series.join(', ')} }`],
          reglages: [...textes, `() => new MotsDuGraphique(${[enLangues(n.nomEtiquettes, n.nomEtiquettesLangues), ...['Part', 'Voir les données', 'Aucune donnée à afficher.'].map(message)].join(', ')})`, ...(n.proportions ? [`proportions: (${n.proportions.map((v) => `${v}d`).join(', ')})`] : []), ...(n.adoucie ? ['adoucie: true'] : [])],
        };
      },
      compteur: (n, styles) => {
        const lieu = n.contenu.type === 'variable' ? this.portee.variables.get(n.contenu.nom) : undefined;
        return lieu?.signal ? this.compteur(n, lieu.signal, 'Dessin.Compteur', styles) : undefined;
      },
      ligne: (n) => { if ('ligne' in n && typeof n.ligne === 'number') this.ligne = n.ligne; },
    };
  }

  /** « bouton "E" avec description "Ouvrir le profil" » : ce que le Narrateur lit au lieu du texte. */
  private descriptionLue(n: Extract<NoeudVue, { type: 'element' }>): string | undefined {
    const r = n.reglages;
    if (r?.description === undefined) return undefined;
    return `() => ${r.descriptionValeur ? this.x.enTexte(r.descriptionValeur) : r.descriptionLangues?.length ? `Langues.T(${r.descriptionLangues.map((l) => `(${chaineCs(l.code)}, ${chaineCs(l.texte)})`).join(', ')})` : chaineCs(r.description)}`;
  }

  private signalDeDepart(etat: Etat): string {
    const depart = etat.facultatif ? '(object?)null' : this.x.expr(etat.initiale);
    if (this.depuisArguments.has(etat.nom)) return `new Signal(arguments.Lire(${chaineCs(etat.nom)}) ?? ${depart})`;
    if (etat.memorisee) return `Memoire.Garder(${chaineCs(`${this.ecran.nom}.${etat.nom}`)}, ${depart}${etat.secret ? ', secret: true' : ''})`;
    return `new Signal(${depart})`;
  }

  // ─── La vue ──────────────────────────────────────────────────────────────

  /** Des nœuds en une seule expression : une pile, ou l'élément seul. */
  private vue(noeuds: NoeudVue[], boucles: string[], formulaire: string | undefined, conteneur = 'UI.Pile'): string {
    const elements: string[] = [];
    for (let i = 0; i < noeuds.length; i++) {
      const n = noeuds[i];
      if (n.type === 'locale') {
        // Un calcul du bloc : une valeur suivie, lue là où elle sert ; le reste du bloc ne se refait pas avec elle.
        const nom = nomCs(n.nom);
        const valeur = this.x.expr(n.valeur);
        const reste = this.x.avec([[n.nom, { lire: `${nom}.Lire()` }]], () => this.vue(noeuds.slice(i + 1), boucles, formulaire, conteneur));
        elements.push(`UI.Zone(() =>\n{\n  var ${nom} = new Calcul(() => ${valeur});\n  return ${decaler(reste)};\n})`);
        break;
      }
      // « menu d'options » : le bouton écrit juste au-dessus l'ouvre, s'il n'a pas d'action à lui ; sinon un bouton « … ».
      const options = noeuds[i + 1];
      if (n.type === 'element' && n.genre === 'bouton' && options?.type === 'bloc' && options.natif?.genre === 'options' && !this.clics.get(n.id)?.length && formulaire === undefined) {
        elements.push(this.menuOptions(options, this.noeud(n, boucles, formulaire)));
        i++;
        continue;
      }
      if (n.type === 'bloc' && n.natif?.genre === 'options') {
        elements.push(this.menuOptions(n));
        continue;
      }
      const code = this.noeud(n, boucles, formulaire);
      if (code !== undefined) elements.push(code);
    }
    if (elements.length === 1 && conteneur === 'UI.Pile') return elements[0];
    // Une ligne ou une grille dont le seul contenu est une boucle : chaque élément y prend sa place.
    if (noeuds.length === 1 && noeuds[0].type === 'repetition' && conteneur !== 'UI.Pile' && /^UI\.Pour(?:Deplacable)?\(/.test(elements[0] ?? '')) {
      const panneau = conteneur === 'UI.Ligne' ? 'new PileHumalis { Horizontale = true }' : `new GrilleHumalis${conteneur.startsWith('UI.GrilleDe(') ? ` { Colonnes = ${/\d+/.exec(conteneur)![0]} }` : ''}`;
      return elements[0].startsWith('UI.PourDeplacable(') ? elements[0].replace(/\)$/, `, panneau: ${panneau})`) : elements[0].replace(/\)$/, `, ${panneau})`);
    }
    if (conteneur.startsWith('UI.GrilleDe(')) return appel('UI.GrilleDe', [/\d+/.exec(conteneur)![0], ...elements]);
    return appel(conteneur, elements);
  }

  private menuOptions(n: Extract<NoeudVue, { type: 'bloc' }>, bouton?: string): string {
    const entrees = n.corps.filter((o): o is Extract<NoeudVue, { type: 'element' }> => o.type === 'element' && o.genre === 'bouton').map((o) => `(${this.texteDe(o)}, ${this.appelMethodes(this.clics.get(o.id)) ?? 'null'})`);
    return `UI.MenuOptions(${bouton ?? 'null'}, ${chaineCs(`options-${n.ligne}`)}${entrees.map((x) => `, ${x}`).join('')})`;
  }

  private noeud(n: NoeudVue, boucles: string[], formulaire: string | undefined): string | undefined {
    if ('ligne' in n && typeof n.ligne === 'number') this.ligne = n.ligne;
    switch (n.type) {
      case 'element':
        return this.element(n, boucles, formulaire);
      case 'widget':
        return this.widget(n);
      case 'formulaire':
        return this.styler(this.vue(n.corps, boucles, n.id, 'UI.Pile'), n.classes ?? [], [], 'bloc');
      case 'bloc':
        return this.bloc(n, boucles, formulaire);
      case 'condition': {
        const alors = this.vue(n.alors, boucles, formulaire);
        const sinon = n.sinon.length ? `, () => ${decaler(this.vue(n.sinon, boucles, formulaire))}` : '';
        const choix = `UI.Si(() => ${this.x.condition(n.test)}, () => ${decaler(alors)}${sinon})`;
        return contientZoneDefilante(n) ? `UI.Bornee(${choix})` : choix;
      }
      case 'repetition': {
        if (n.deplacement) {
          const signal = n.liste.type === 'variable' ? this.portee.variables.get(n.liste.nom)?.signal : undefined;
          if (!signal) this.avertir("« avec deplacement » ne s'applique qu'à une variable de liste : ici, les éléments ne se déplacent pas.", n.ligne);
          else {
            const surOrdre = n.liste.type === 'variable' ? this.appelMethodes(this.ordres.get(n.liste.nom)) : undefined;
            return `UI.PourDeplacable(${signal}, ${this.lignes(n, boucles, formulaire)}${surOrdre ? `, surOrdre: ${surOrdre}` : ''})`;
          }
        }
        return `UI.Pour(${this.lignes(n, boucles, formulaire)})`;
      }
      case 'composant':
        return this.composant(n);
      case 'fenetre': {
        const enLangues = (texte: string, langues?: { code: string; texte: string }[]) => (langues?.length ? `Langues.T(${langues.map((l) => `(${chaineCs(l.code)}, ${chaineCs(l.texte)})`).join(', ')})` : chaineCs(texte));
        const corps = this.vue(n.corps, boucles, formulaire);
        return `Fenetre(${chaineCs(n.id)}, ${enLangues(n.titre, n.titreLangues)}, () => ${decaler(corps)}${n.obligatoire ? ', obligatoire: true' : ''}${n.description !== undefined ? `, description: ${enLangues(n.description, n.descriptionLangues)}` : ''})`;
      }
      case 'codeDocumentation':
        return `UI.Code(${chaineCs(n.code)})`;
      case 'tableauDocumentation':
        return `UI.Tableau(new Func<string>[] { ${n.colonnes.map((c) => `() => ${this.x.enTexte(c)}`).join(', ')} }, new Func<string>[][] { ${n.rangees.map((r) => `new Func<string>[] { ${r.map((c) => `() => ${this.x.enTexte(c)}`).join(', ')} }`).join(', ')} })`;
      case 'sousPage':
        return 'SousPage()';
      case 'graphique':
        return this.graphique(n);
      // « tableau bilan par 50 » : le tableau d'un calcul de la page, avec son état ; sinon, écrit dans la page.
      case 'tableauDonnees': {
        return `TableauxPage.Element(${this.tableauDeDonnees(n).join(', ')})`;
      }
      case 'scene':
        return this.parDessus(n, this.scene(n), boucles, formulaire);
      case 'vueDessus':
        // La case de la vue de dessus : la scène y dessine sa seconde passe.
        return `JeuHumalis.CaseVueDessus(${chaineCs(n.scene)}, ${n.rang}, ${n.largeur}, ${n.hauteur}, ${n.largeurScene})`;
      case 'carte':
        return this.carte(n);
      case 'marqueur':
      case 'locale':
      case 'forme':
        return undefined;
    }
  }

  // ─── Les jeux (src/cibles/windows/jeux.ts) ───────────────────────────────

  /**
   * « par-dessus la scene » : JeuHumalis.ParDessus pose la scène et, au-dessus, ses éléments à leurs places,
   * chacun écrit comme dans la page. Sans le bloc, la scène seule, comme avant.
   */
  private parDessus(n: SceneRI, scene: string, boucles: string[], formulaire: string | undefined): string {
    const avecBandeau = Boolean(n.bandeauMesures || this.ctx.mesurer);
    let resultat = scene;
    if (n.parDessus?.length) {
      const places = PLACES_ECRAN.filter((p) => n.parDessus!.some((e) => e.place === p)).map((p) => {
        const elements = n.parDessus!.filter((e) => e.place === p).map((e) => this.noeud(e.noeud, boucles, formulaire)).filter((c): c is string => c !== undefined);
        return `(${chaineCs(p)}, new UIElement?[] { ${elements.join(', ')} })`;
      });
      resultat = `JeuHumalis.ParDessus(${resultat}, ${places.join(', ')})`;
    }
    if (avecBandeau) {
      const place = placeBandeauMesures((n.parDessus ?? []).map((e) => e.place));
      resultat = `MesuresHumalis.AvecBandeau(${resultat}, ${chaineCs(n.id)}, ${chaineCs(place)})`;
    }
    return resultat;
  }

  /** Vrai pendant l'écriture des formes d'une scène 3d (la forme « dessus » y est une Forme3dJeu). */
  private dansScene3d = false;

  /** Une scène : JeuHumalis.Scene, et ses formes relues dans une fermeture à chaque dessin. */
  private scene(n: SceneRI): string {
    if (n.troisD) {
      // Une scène 3d : Direct3D 11 par Vortice (Humalis/Jeux3D.cs) ; ses matériaux sont relus avec ses formes.
      const materiaux = (n.materiaux ?? []).map((m) => `[${chaineCs(m.nom)}] = new Materiau3dJeu(${[
        m.couleur ? `Couleur: ${this.x.enTexte(m.couleur)}` : '',
        m.metal ? `Metal: ${this.x.enNombre(m.metal)}` : '',
        m.rugosite ? `Rugosite: ${this.x.enNombre(m.rugosite)}` : '',
        m.texture !== undefined ? `Texture: ${chaineCs(nomDeLaCopie(m.texture))}` : '',
        m.relief !== undefined ? `Relief: ${chaineCs(nomDeLaCopie(m.relief))}` : '',
        m.carteRugosite !== undefined ? `CarteRugosite: ${chaineCs(nomDeLaCopie(m.carteRugosite))}` : '',
        m.repetition ? `Repetition: ${this.x.enNombre(m.repetition)}` : '',
        m.lueur ? `Lueur: ${this.x.enNombre(m.lueur)}` : '',
        m.couleurLueur ? `CouleurLueur: ${this.x.enTexte(m.couleurLueur)}` : '',
        m.transparence ? `Transparence: ${this.x.enNombre(m.transparence)}` : '',
        m.decoupe ? 'Decoupe: true' : '',
        m.vernis ? `Vernis: ${this.x.enNombre(m.vernis)}` : '',
        m.velours ? `Velours: ${this.x.enNombre(m.velours)}` : '',
        m.translucidite ? `Translucidite: ${this.x.enNombre(m.translucidite)}` : '',
        m.refraction ? `Refraction: ${this.x.enNombre(m.refraction)}` : '',
      ].filter(Boolean).join(', ')})`);
      this.dansScene3d = true;
      let lignes3d: string[];
      try {
        lignes3d = this.formesCs(n.corps);
      } finally {
        this.dansScene3d = false;
      }
      const formes3d = `() =>\n{\n    var formes = new System.Collections.Generic.List<Forme3dJeu>();\n${lignes3d.map((l) => `    ${l}`).join('\n')}\n    return formes;\n}`;
      const souris = /"operation":"souris"/.test(JSON.stringify(this.ecran.gestionnaires));
      const avecMesures = Boolean(n.mesurer || n.bandeauMesures || this.ctx.mesurer);
      // Le monde de la physique (Jolt), et sa gravité relue à chaque image.
      const physique = n.physique ? `, physique: () => new MondePhysiqueHumalis(), gravite: () => ${n.gravite ? this.x.enNombre(n.gravite) : '9.81'}` : '';
      // Les réglages de la scène hors constructeur : lumière indirecte, lieux de reflets, vent, séquences.
      const initialiseur = [
        ...(n.indirecte ? [`Indirecte = ${chaineCs(nomDeLaCopieLumiere(n.id))}`] : []),
        ...(n.indirecte?.suitLeSoleil ? ['SuitSoleil = true'] : []),
        ...(n.corps.some((x) => (x as { type?: string; genre?: string }).type === 'forme' && (x as { genre?: string }).genre === 'reflets') ? ['Lieux = true'] : []),
        ...(n.vent ? [`Vent = new[] { ${n.vent.x}f, ${n.vent.z}f, ${n.vent.force}f }`] : []),
        ...(this.ecran.sequences?.length
          ? [`Sequence = ${sequencesCs(this.ecran.sequences, (v) => this.x.enNombre(v), (v) => this.x.expr(v), !/"type":"jouerSequence"/.test(JSON.stringify(this.ecran.gestionnaires)))}`]
          : []),
      ];
      return `new Scene3dHumalis(${chaineCs(n.id)}, ${n.largeur}, ${n.hauteur}, () => ${this.x.enTexte(n.description)}, ${n.fond ? `() => ${this.x.enTexte(n.fond)}` : 'null'}, ${n.ciel ? 'true' : 'false'}, ${souris ? 'true' : 'false'}, () => new System.Collections.Generic.Dictionary<string, Materiau3dJeu> { ${materiaux.join(', ')} }, ${formes3d}${physique}${avecMesures ? ', mesurer: true' : ''}${n.realiste ? `, realiste: ${realisteCsRI(n.realiste)}` : ''})${initialiseur.length ? ` { ${initialiseur.join(', ')} }` : ''}`;
    }
    const avecMesures = Boolean(n.mesurer || n.bandeauMesures || this.ctx.mesurer);
    const touche = this.touchesScene.get(n.id);
    const formes = `() =>\n{\n    var formes = new System.Collections.Generic.List<FormeJeu>();\n${this.formesCs(n.corps).map((l) => `    ${l}`).join('\n')}\n    return formes;\n}`;
    return `JeuHumalis.Scene(${chaineCs(n.id)}, ${n.largeur}, ${n.hauteur}, () => ${this.x.enTexte(n.description)}, ${n.fond ? `() => ${this.x.enTexte(n.fond)}` : 'null'}, ${this.jeuEnBoucle ? 'true' : 'false'}, ${touche ?? 'null'}, ${formes}${sceneAnimee(n) ? ', anime: true' : ''}${avecMesures ? ', mesurer: true' : ''})`;
  }

  private formesCs(noeuds: NoeudVue[], cible = 'formes'): string[] {
    const lignes: string[] = [];
    for (let i = 0; i < noeuds.length; i++) {
      const m = noeuds[i]!;
      if (m.type === 'forme') lignes.push(`${cible}.Add(${this.formeCs(m)});`);
      else if (m.type === 'condition') {
        lignes.push(`if (${this.x.condition(m.test)})`, '{', ...this.formesCs(m.alors, cible).map((l) => `    ${l}`), '}');
        if (m.sinon.length) lignes.push('else', '{', ...this.formesCs(m.sinon, cible).map((l) => `    ${l}`), '}');
      } else if (m.type === 'repetition') {
        const nom = nomCs(m.variable);
        const corps = this.x.avec([[m.variable, { lire: nom, locale: nom }]], () => this.formesCs(m.corps, cible));
        lignes.push(`foreach (var ${nom} in V.L(${this.x.expr(m.liste)}))`, '{', ...corps.map((l) => `    ${l}`), '}');
      } else if (m.type === 'locale') {
        const nom = nomCs(m.nom);
        lignes.push(`var ${nom} = ${this.x.expr(m.valeur)};`);
        // Une variable de la scène : le reste des formes la voit.
        lignes.push(...this.x.avec([[m.nom, { lire: nom, locale: nom }]], () => this.formesCs(noeuds.slice(i + 1), cible)));
        break;
      }
    }
    return lignes;
  }

  /** Une forme d'une scène 3d : Forme3dJeu (Humalis/Jeux3D.cs). */
  private forme3dCs(f: FormeRI): string {
    const n = (v: Valeur | undefined) => (v ? this.x.enNombre(v) : undefined);
    const genre = { vue: 'vue', poursuite: 'suit', modele: 'mod', modeles: 'mods', cube: 'cube', sphere: 'sphere', plan: 'plan', terrain: 'terrain', zone: 'zone', morceau: 'morceau', soleil: 'soleil', lumiere: 'lum', ambiante: 'amb', natif: 'natif', ciel: 'ciel', brouillard: 'brouillard', vehicule: 'veh', personnage: 'perso', navigation: 'nav', miseAuPoint: 'map' }[f.genre as string] ?? f.genre;
    const sansPlace = f.genre === 'navigation' || f.genre === 'miseAuPoint' || f.genre === 'soleil' || f.genre === 'ambiante' || f.genre === 'poursuite' || f.genre === 'ciel' || f.genre === 'brouillard' || f.genre === 'modeles' || f.genre === 'acoustique' || (f.genre === 'son' && f.suivi !== undefined);
    const champs: [string, string | undefined][] = [
      ['Genre', chaineCs(genre)],
      ['X', sansPlace ? undefined : n(f.x)], ['Y', sansPlace ? undefined : n(f.y)], ['Z', n(f.z)],
      ['L', n(f.largeur)], ['H', n(f.hauteur)], ['P', f.genre === 'lumiere' ? undefined : n(f.profondeur)], ['R', n(f.rayon)], ['E', n(f.echelle)],
      ['Rx', n(f.rotation3?.[0])], ['Ry', n(f.rotation3?.[1])], ['Rz', n(f.rotation3?.[2])],
      ['Couleur', f.couleur ? this.x.enTexte(f.couleur) : undefined],
      ['Materiau', f.materiau !== undefined ? chaineCs(f.materiau) : undefined],
      ['Modele', (f.genre === 'modele' || f.genre === 'vehicule' || f.genre === 'modeles') && f.fichier !== undefined ? chaineCs(`${nomDeLaCopie(f.fichier)}.hmod`) : undefined],
      ['Animation', f.animationModele ? this.x.enTexte(f.animationModele) : undefined],
      ['Suivi', f.suivi ? this.x.expr(f.suivi) : undefined],
      ['D', n(f.distance)], ['Champ', f.genre === 'projecteur' ? (n(f.angle) ?? '45.0') : n(f.champ)], ['Focale', n(f.focale)], ['Ouverture', n(f.ouverture)],
      ['Cx', n(f.cible?.[0])], ['Cy', n(f.cible?.[1])], ['Cz', n(f.cible?.[2])],
      ['Dx', n(f.direction?.[0])], ['Dy', n(f.direction?.[1])], ['Dz', n(f.direction?.[2])],
      ['I', n(f.intensite)], ['Portee', f.genre === 'lumiere' ? n(f.portee) : (f.genre === 'projecteur' || f.genre === 'panneau') ? (n(f.portee) ?? '15.0') : f.genre === 'son' ? (n(f.portee) ?? 'FormulesSonHumalis.PorteeDefaut') : undefined],
      ['Natif', f.natif ? chaineCs(f.natif.nom) : undefined],
      ['Reglages', f.natif?.reglages.length ? `new() { ${f.natif.reglages.map((r) => `[${chaineCs(r.nom)}] = ${this.x.enNombre(r.valeur)}`).join(', ')} }` : undefined],
      // Le rôle dans la physique, la ligne qui reconnaît le corps, sa masse, sa matière, ses roues.
      ['Ph', f.physique ? (f.physique === 'mobile' ? '1' : '0') : undefined],
      ['K', f.physique || f.genre === 'son' ? String(f.cle ?? f.ligne) : f.genre === 'dessus' ? String(f.cle ?? 0) : undefined],
      ['HauteurVue', f.genre === 'dessus' ? n(f.distance) : undefined],
      ['Flou', f.genre === 'miseAuPoint' ? n(f.flou) : undefined],
      ['Vagues', f.genre === 'eau' ? n(f.vagues) : undefined],
      ['Rayons', f.genre === 'brouillard' && f.rayons ? 'true' : undefined],
      ['Masse', n(f.masse)], ['Rebond', n(f.rebond)], ['Frottement', n(f.frottement)],
      ['Roues', f.roues ? String(f.roues.nombre) : undefined], ['RayonRoues', f.roues ? n(f.roues.rayon) : undefined],
      ['St', f.sansTraverser ? 'true' : undefined],
      ['Ombres', f.ombres ? 'true' : undefined],
      ['PorteeOmbres', n(f.porteeOmbres)],
      ['SansOmbre', f.sansOmbre ? 'true' : undefined],
      ['Feuillage', f.feuillage ? 'true' : undefined],
      ['Heure', n(f.heure)],
      ['Nuages', n(f.nuages)],
      ['CielImage', f.genre === 'ciel' && f.fichier !== undefined ? chaineCs(`${nomDeLaCopie(f.fichier)}.hciel`) : undefined],
      ['Debut', n(f.debut)],
      ['Fin', n(f.fin)],
      ['Fondu', n(f.fonduAnimation)],
      ['Melange1', f.melangeAnimation ? this.x.enTexte(f.melangeAnimation.premiere) : undefined],
      ['Melange2', f.melangeAnimation ? this.x.enTexte(f.melangeAnimation.seconde) : undefined],
      ['MelangeFacteur', f.melangeAnimation ? n(f.melangeAnimation.facteur) : undefined],
      ['SansBoucle', f.sansBoucle ? 'true' : undefined],
      ['VitesseAnim', n(f.vitesseAnimation)],
      ['Terrain', f.genre === 'terrain' && f.fichier !== undefined ? chaineCs(`${nomDeLaCopie(f.fichier)}.hterr`) : undefined],
      ['TerrainFichier', f.genre === 'terrain' && f.fichier !== undefined ? chaineCs(f.fichier) : undefined],
      ['MateriauPente', f.materiauPente !== undefined ? chaineCs(f.materiauPente) : undefined],
      ['ModeleLointain', (f.genre === 'modele' || f.genre === 'modeles') && f.modeleLointain !== undefined ? chaineCs(`${nomDeLaCopie(f.modeleLointain)}.hmod`) : undefined],
      ['DistanceLointain', n(f.distanceLointain)],
      ['PorteeInstances', f.genre === 'modeles' ? n(f.portee) : undefined],
      ['SourceInstances', f.genre === 'modeles' && f.sourceInstances ? this.x.expr(f.sourceInstances) : undefined],
      // Le son 3d (Humalis/Son3D.cs).
      ['Son', f.genre === 'son' && f.fichier !== undefined ? chaineCs(estFichierLocal(f.fichier) ? nomDeLaCopie(f.fichier) : f.fichier) : undefined],
      ['Volume', f.genre === 'son' ? n(f.volume) : undefined],
      ['Ambiance', f.genre === 'acoustique' && f.ambiance !== undefined ? chaineCs(f.ambiance) : undefined],
      ['Reverberation', f.genre === 'acoustique' ? n(f.reverberation) : undefined],
      ['Murs', f.genre === 'acoustique' && f.mursEtouffent ? 'true' : undefined],
      ['NomZone', (f.genre === 'zone' || f.genre === 'morceau') && f.nomZone !== undefined ? chaineCs(f.nomZone) : undefined],
      ['Morceau', f.genre === 'morceau' && f.fichier !== undefined ? chaineCs(nomDeLaCopie(f.fichier)) : undefined],
      ['Toujours', f.genre === 'morceau' && f.toujours ? 'true' : undefined],
      // La carte navigable de la scène (sur la ligne « navigation ») ou d'un morceau.
      ['Navigation', f.carteNavigation !== undefined ? chaineCs(f.carteNavigation) : undefined],
      ['CorpsZone', f.genre === 'zone' && f.corps ? `() => { var formesZone = new System.Collections.Generic.List<Forme3dJeu>(); ${this.formesCs(f.corps, 'formesZone').join(' ')} return formesZone; }` : undefined],
      ['Ancre', f.ancre !== undefined ? chaineCs(f.ancre) : undefined],
    ];
    return `new Forme3dJeu { ${champs.filter(([, v]) => v !== undefined).map(([k, v]) => `${k} = ${v}`).join(', ')} }`;
  }

  private formeCs(f: FormeRI): string {
    if (GENRES_3D.has(f.genre) || (f.genre === 'dessus' && this.dansScene3d)) return this.forme3dCs(f);
    // La vue de dessus d'une scène 2d : son rang dans Q.
    if (f.genre === 'dessus') return `new FormeJeu { Genre = 'd', Q = ${f.cle ?? 0} }`;
    const n = (v: Valeur) => this.x.enNombre(v);
    if (f.genre === 'camera') return `new FormeJeu { Genre = 'k', L = ${n(f.mondeLargeur!)}, H = ${n(f.mondeHauteur!)}, Suivi = ${this.x.expr(f.suivi!)}${f.zoom ? `, Z = ${n(f.zoom)}` : ''} }`;
    if (f.genre === 'tuiles') return `new FormeJeu { Genre = 'u', X = ${n(f.x)}, Y = ${n(f.y)}, Carte = ${chaineCs(f.fichier ?? '')} }`;
    const genres: Partial<Record<FormeRI['genre'], string>> = { rectangle: 'r', cercle: 'c', ligne: 'l', image: 'i', texte: 't', camera: 'k', tuiles: 'u', animation: 'a', particules: 'p' };
    const champs: string[] = [`Genre = '${genres[f.genre] ?? 'r'}'`, `X = ${n(f.x)}`, `Y = ${n(f.y)}`];
    if (f.largeur) champs.push(`L = ${n(f.largeur)}`);
    if (f.hauteur) champs.push(`H = ${n(f.hauteur)}`);
    if (f.rayon) champs.push(`R = ${n(f.rayon)}`);
    if (f.x2) champs.push(`X2 = ${n(f.x2)}`);
    if (f.y2) champs.push(`Y2 = ${n(f.y2)}`);
    if (f.genre === 'texte' && f.contenu) champs.push(`Texte = ${this.x.enTexte(f.contenu)}`, `Taille = ${f.taille ?? 20}`);
    if (f.genre === 'image' || f.genre === 'animation') champs.push(`Source = ${f.locale !== undefined ? chaineCs(nomDeLaCopie(f.locale)) : f.contenu ? this.x.enTexte(f.contenu) : '""'}`);
    if (f.couleur) champs.push(`Couleur = ${this.x.enTexte(f.couleur)}`);
    if (f.rotation) champs.push(`Angle = ${n(f.rotation)}`);
    if (f.opacite) champs.push(`Opacite = ${n(f.opacite)}`);
    if (f.case) champs.push(`Case = ${n(f.case.numero)}`, `Total = ${f.case.total}`);
    if (f.cases) champs.push(`Ka = ${n(f.cases.debut)}`, `Kb = ${n(f.cases.fin)}`, `Vitesse = ${n(f.cases.vitesse)}`);
    if (f.nombre) champs.push(`Nombre = ${n(f.nombre)}`);
    if (f.duree) champs.push(`Duree = ${n(f.duree)}`);
    if (f.source !== undefined) champs.push(`Q = ${f.source}`);
    return `new FormeJeu { ${champs.join(', ')} }`;
  }

  /** Un fichier du projet (« extrait.wav ») : le nom de sa copie dans l'application ; une adresse reste telle quelle. */
  private copieLocale(chemin: string): string {
    return estFichierLocal(chemin) ? nomDeLaCopie(chemin) : chemin;
  }

  private sourceMedia(v: Valeur): string {
    return v.type === 'texte' && !v.versions && v.parties.every((p) => 'texte' in p)
      ? chaineCs(this.copieLocale(v.parties.map((p) => ('texte' in p ? p.texte : '')).join('')))
      : this.x.enTexte(v);
  }

  /** Les lignes d'une boucle : la liste, puis ce que chaque élément affiche. */
  private lignes(n: Extract<NoeudVue, { type: 'repetition' }>, boucles: string[], formulaire?: string): string {
    const nom = nomCs(n.variable);
    const rang = this.x.nouveauNom('Rang');
    // La position de la ligne, pour les événements qui la lisent : 1 pour la première.
    if (n.rang) this.rangs.set(n.rang, `(double)(${rang} + 1)`);
    const aChamps = this.bouclesAChamps.get(n);
    const dans = this.ligneIci ?? 'null';
    if (aChamps) this.ligneIci = aChamps.cle;
    const corps = this.x.avec([[n.variable, { lire: nom, locale: nom }]], () => this.vue(n.corps, [...boucles, n.variable, ...(n.rang ? [n.rang] : [])], formulaire));
    if (aChamps) {
      this.ligneIci = dans === 'null' ? undefined : dans;
      return `() => ${aChamps.suivi}.Suivre(${this.x.expr(n.liste)}, ${dans}), (${nom}, ${rang}) => ${aChamps.suivi}.Ligne(${dans}, ${rang}, ${aChamps.cle} => ${decaler(corps)})`;
    }
    return `() => ${this.x.expr(n.liste)}, (${nom}, ${rang}) => ${decaler(corps)}`;
  }

  /** Une carte : son centre et son zoom écrits, sinon ses marqueurs (dans des boucles et des conditions). */
  private carte(n: Extract<NoeudVue, { type: 'carte' }>): string {
    const nombre = (v: Valeur | undefined) => (v === undefined ? '(double?)null' : `(double?)${this.x.enNombre(v)}`);
    const marqueurs = (noeuds: NoeudVue[]): string => {
      const morceaux = noeuds.flatMap((m): string[] => {
        if (m.type === 'marqueur') return [`new[] { new Marqueur(${this.x.enNombre(m.latitude)}, ${this.x.enNombre(m.longitude)}, ${this.x.enTexte(m.nom)}, ${m.adresse ? this.x.enTexte(m.adresse) : 'null'}) }`];
        if (m.type === 'repetition') {
          const nom = nomCs(m.variable);
          const dedans = this.x.avec([[m.variable, { lire: nom, locale: nom }]], () => marqueurs(m.corps));
          return [`V.L(${this.x.expr(m.liste)}).SelectMany((object? ${nom}) => ${dedans})`];
        }
        if (m.type === 'condition') return [`(${this.x.condition(m.test)} ? ${marqueurs(m.alors)} : ${marqueurs(m.sinon)})`];
        return [];
      });
      return morceaux.length === 0 ? 'Array.Empty<Marqueur>()' : morceaux.length === 1 ? morceaux[0] : `${morceaux[0]}${morceaux.slice(1).map((x) => `.Concat(${x})`).join('')}.ToArray()`;
    };
    const args = [this.x.enTexte(n.nom), `() => (${nombre(n.latitude)}, ${nombre(n.longitude)}, ${nombre(n.zoom)})`, `() => ${marqueurs(n.corps)}.ToArray()`];
    if (n.tuiles) args.push(`modele: ${chaineCs(n.tuiles.adresse)}`, `attribution: ${chaineCs(n.tuiles.attribution.replace(/<[^>]+>/g, ''))}`, 'lienAttribution: null');
    return this.styler(`CarteHumalis.Creer(${args.join(', ')})`, n.classes, [], 'bloc');
  }

  /** Les calculs de la page qui lisent un tableau : « fond » s'il rend un tableau, « lecture » sinon. */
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

  /** Les données d'un graphique (son genre, sa liste, ses libellés) et ses textes (sa devise, son nom, sa description). */
  private donneesDuGraphique(n: Extract<NoeudVue, { type: 'graphique' }>) {
    const enLangues = (texte: string, langues?: { code: string; texte: string }[]) => (langues?.length ? `Langues.T(${langues.map((l) => `(${chaineCs(l.code)}, ${chaineCs(l.texte)})`).join(', ')})` : chaineCs(texte));
    return {
      enLangues,
      donnees: [
        chaineCs(n.genre),
        `() => ${this.x.expr(n.liste)}`,
        n.etiquette !== undefined ? chaineCs(cleJson(n.etiquette)) : 'null',
        n.etiquettes !== undefined ? `() => ${this.x.expr(n.etiquettes)}` : 'null',
      ],
      textes: [n.devise !== undefined ? chaineCs(n.devise) : 'null', `() => ${enLangues(n.titre, n.titreLangues)}`, `() => ${this.x.enTexte(n.description)}`],
    };
  }

  /** Un graphique : la liste, ses libellés, ses séries ; le dessin est fait par la bibliothèque. */
  private tableauDeDonnees(n: Extract<NoeudVue, { type: 'tableauDonnees' }>): string[] {
    const v = n.tableau;
    const nom = v.type === 'variable' && this.calculsDeTableaux().get(v.nom) === 'fond' ? v.nom : undefined;
    return [`() => ${this.x.expr(v)} as TableauHumalis`, nom ? `Etat(${chaineCs(nom)})` : 'null', String(n.parPage)];
  }

  private graphique(n: Extract<NoeudVue, { type: 'graphique' }>): string {
    const { donnees, textes, enLangues } = this.donneesDuGraphique(n);
    const series = n.series.map((s, i) => {
      const couleur = s.couleur && this.ctx.couleurs.has(s.couleur) ? `Couleurs.${nomMethode(s.couleur)}` : `Palette.Couleur(${i})`;
      return `new SerieGraphique(${enLangues(s.nom, s.nomLangues)}, ${couleur}, ${s.valeur !== undefined ? chaineCs(cleJson(s.valeur)) : 'null'})`;
    });
    const args = [...donnees, `new[] { ${series.join(', ')} }`, ...textes];
    if (n.proportions) args.push(String(Number((n.proportions[0] / n.proportions[1]).toFixed(4))));
    if (n.adoucie) args.push('adoucie: true');
    return this.styler(`GraphiqueFabrique.Creer(${args.join(', ')})`, n.classes, [], 'bloc');
  }

  /** L'appel d'une méthode d'événement, avec les variables de boucle qu'elle reçoit. */
  private appelMethodes(methodes: Methode[] | undefined, ensuite?: string): string | undefined {
    const appels = (methodes ?? []).map((m) => `${m.nom}(${m.boucles.map((b) => this.rangs.get(b) ?? nomCs(b)).join(', ')})`);
    if (ensuite !== undefined) appels.push(ensuite);
    if (appels.length === 0) return undefined;
    return appels.length === 1 ? `() => ${appels[0]}` : `async () => { ${appels.map((a) => `await ${a};`).join(' ')} }`;
  }

  private styler(code: string, classes: string[], options: Option[], sorte: 'texte' | 'bloc' | 'bouton' | 'champ' | 'image', si: ClassesSi[] = []): string {
    if (si.length) return this.stylerSelon(code, classes, options, sorte, si);
    for (const o of options) if (OPTIONS_NON_DESSINEES.has(o.nom)) this.ctx.nonDessinees.add(o.nom);
    // Un style XAML du même nom passe avant le style traduit : il est posé en dernier, par WPF.
    const natives = classes.map((c) => c.replace(/^windows:/, '')).filter((c) => this.ctx.stylesNatifs?.has(c));
    const styles = classes.filter((c) => this.ctx.styles.has(c) && !natives.includes(c)).map((c) => `Styles.${nomMethode(c)}`);
    const options_ = styleDesOptions(options, this.ctx.couleurs, sorte);
    if (options_) styles.push(options_);
    const traduit = styles.length ? `UI.Styler(${code}, ${styles.join(', ')})` : code;
    return natives.length ? `UI.StyleNatif(${traduit}, ${natives.map(chaineCs).join(', ')})` : traduit;
  }

  /** « avec style "choisi" si … » : le style de l'élément est posé de nouveau quand une condition change. */
  private stylerSelon(code: string, classes: string[], options: Option[], sorte: 'texte' | 'bloc' | 'bouton' | 'champ' | 'image', si: ClassesSi[]): string {
    for (const c of si.flatMap((s) => s.classes)) if (this.ctx.stylesNatifs?.has(c.replace(/^windows:/, ''))) this.refuser(`« avec style "${c}" si … », quand "${c}" est un style XAML,`);
    const natives = classes.filter((c) => this.ctx.stylesNatifs?.has(c.replace(/^windows:/, '')));
    const nommes = (liste: string[]) => liste.filter((c) => this.ctx.styles.has(c) && !natives.includes(c)).map((c) => `Styles.${nomMethode(c)}`);
    const fixes = styleDesOptions(options, this.ctx.couleurs, sorte);
    const styles = [...nommes(classes), ...si.flatMap((s) => nommes(s.classes).map((n) => `${this.x.condition(s.si)} ? ${n} : null`)), ...(fixes ? [fixes] : [])];
    // Sans les classes qui suivent une condition, le reste (style XAML, options non dessinées) suit le chemin ordinaire.
    const base = this.styler(code, natives, options.filter((o) => OPTIONS_NON_DESSINEES.has(o.nom)), sorte);
    return styles.length ? `UI.StylerSelon(${base}, () => new StyleHumalis?[] { ${styles.join(', ')} })` : base;
  }

  private visible(id: string, code: string): string {
    return this.visibles.has(id) ? `UI.Visible(() => EstVisible(${chaineCs(id)}), ${code})` : code;
  }

  private texteDe(n: Extract<NoeudVue, { type: 'element' }>): string {
    const texte = this.x.enTexte(n.contenu);
    return this.textesChanges.has(n.id) ? `() => TexteDe(${chaineCs(n.id)}, () => ${texte})` : `() => ${texte}`;
  }

  private element(n: Extract<NoeudVue, { type: 'element' }>, boucles: string[], formulaire: string | undefined): string {
    const id = chaineCs(n.id);
    const clics = this.appelMethodes(this.clics.get(n.id));
    const survols = this.appelMethodes(this.survols.get(n.id));
    const desactive = n.desactive === undefined ? undefined : n.desactive === true ? '() => true' : `() => ${this.x.condition(n.desactive)}`;
    const avecClic = (code: string) => {
      let r = code;
      if (clics) r = `UI.AuClic(${r}, ${clics})`;
      if (survols) r = `UI.AuSurvol(${r}, ${survols})`;
      return r;
    };
    let code: string;
    switch (n.genre) {
      case 'titre':
      case 'soustitre': {
        const premier = n.genre === 'titre' && !this.titreVu;
        if (n.genre === 'titre') this.titreVu = true;
        const niveau = n.niveau ?? (n.genre === 'soustitre' ? 3 : premier ? 1 : 2);
        code = avecClic(this.styler(`UI.Titre(${niveau}, ${this.texteDe(n)}, ${id})`, n.classes, n.options, 'texte', n.classesSi));
        break;
      }
      case 'texte':
        code = avecClic(this.styler(`${n.miseEnForme ? 'TexteMisEnForme.Vue' : 'UI.Texte'}(${this.texteDe(n)}, ${id})`, n.classes, n.options, 'texte', n.classesSi));
        break;
      case 'bouton': {
        const soumission = formulaire !== undefined ? this.soumissions.get(formulaire) : undefined;
        const action = clics ?? (soumission ? this.appelMethodes([soumission]) : undefined) ?? 'null';
        const args = [this.texteDe(n), action, id];
        if (desactive || n.reglages?.icone || (soumission && !clics)) args.push(desactive ?? 'null');
        if (n.reglages?.icone || (soumission && !clics)) args.push(n.reglages?.icone ? chaineCs(n.reglages.icone) : 'null');
        if (soumission && !clics) args.push('principal: true');
        // « icone ("soleil" si theme est sombre sinon "lune") » : le même bouton redessine son glyphe.
        if (n.reglages?.iconeValeur) args.push(`iconeChoisie: () => ${codeDuChoix(n.reglages.iconeValeur, (t) => this.x.condition(t), (nom) => chaineCs(nom), (c, a, b) => `(${c} ? ${a} : ${b})`)}`);
        if (n.reglages?.seule && n.reglages.icone) args.push('iconeSeule: true');
        // « bouton "E" avec description "Ouvrir le profil" » : le Narrateur lit la description au lieu du texte.
        const lue = this.descriptionLue(n);
        if (lue) args.push(`nom: ${lue}`);
        // « avec enfonce si … » : le Narrateur lit l'état, et le bouton prend le style d'accent quand il est enfoncé.
        if (n.enfonce !== undefined) {
          const etat = messageEnLangues('enfoncé', this.ctx.langues ?? ['fr']);
          args.push(`enfonce: () => ${n.enfonce === true ? 'true' : this.x.condition(n.enfonce)}`, `etatEnfonce: ${etat ? `Langues.T(${etat.map((l) => `(${chaineCs(l.code)}, ${chaineCs(l.texte)})`).join(', ')})` : chaineCs('enfoncé')}`);
        }
        code = this.styler(`UI.Bouton(${args.join(', ')})`, n.classes, n.options, 'bouton', n.classesSi);
        if (survols) code = `UI.AuSurvol(${code}, ${survols})`;
        break;
      }
      case 'lien': {
        const action = this.appelMethodes(this.clics.get(n.id), this.allerDuLien(n)) ?? 'null';
        code = this.styler(`UI.Lien(${this.texteDe(n)}, ${action}, ${id})`, n.classes, n.options, 'texte', n.classesSi);
        break;
      }
      case 'image':
        code = avecClic(this.styler(this.image(n), n.classes, n.options, 'image', n.classesSi));
        break;
      case 'champ':
        code = this.styler(this.champ(n, formulaire), n.classes, n.options, 'champ', n.classesSi);
        break;
    }
    if (n.ancre !== undefined) code = `Routeur.Ancre(${chaineCs(n.ancre)}, ${code})`;
    return this.visible(n.id, code);
  }

  /** Ce que fait un lien : aller à une page, ou ouvrir une adresse externe. */
  private allerDuLien(n: Extract<NoeudVue, { type: 'element' }>): string | undefined {
    // Une adresse à trous porte aussi son texte brut (« …/{m.id} ») : la valeur passe devant.
    if (n.externeValeur !== undefined) return `UI.OuvrirExterne(${this.x.enTexte(n.externeValeur)})`;
    if (n.externe !== undefined) return `UI.OuvrirExterne(${chaineCs(n.externe)})`;
    if (n.adresseValeur !== undefined) return `Routeur.AllerAdresse(${this.x.enTexte(n.adresseValeur)})`;
    // « vers "carte#desserts" » ou « vers "#desserts" » : la page (ou celle-ci), puis l'endroit.
    if (n.versAncre !== undefined) return `Routeur.VersAncre(${n.cible !== undefined ? chaineCs(n.cible) : 'null'}, ${chaineCs(n.versAncre)}${this.actions.arguments(n.arguments)})`;
    if (n.cible !== undefined) return `Routeur.AllerVers(${chaineCs(n.cible)}${this.actions.arguments(n.arguments)})`;

    return undefined;
  }

  private image(n: Extract<NoeudVue, { type: 'element' }>): string {
    const description = n.image?.description ? this.x.enTexte(n.image.description) : '""';
    const source = n.image?.locale !== undefined ? chaineCs(nomDeLaCopie(n.image.locale)) : this.x.enTexte(n.contenu);
    const fixe = `UI.Image(() => ${source}, ${description}, ${chaineCs(n.id)})`;
    const image = /^"(?:[^"\\]|\\.)*"$/.test(description) ? fixe : `UI.Nommer(${fixe}, () => ${description})`;
    return n.image?.zoom ? `UI.Zoom(${image})` : image;
  }

  private champ(n: Extract<NoeudVue, { type: 'element' }>, formulaire: string | undefined): string {
    const champ = this.portee.champs.get(n.id) as ChampPage;
    const saisie = n.saisie;
    const args = [chaineCs(n.id), this.x.enTexte(n.contenu), champ.signal, chaineCs(champ.sorte)];
    const nommes: string[] = [];
    if (saisie?.indiceValeur) nommes.push(`indice: ${this.x.enTexte(saisie.indiceValeur)}`);
    else if (saisie?.indiceLangues?.length) nommes.push(`indice: Langues.T(${saisie.indiceLangues.map((l) => `(${chaineCs(l.code)}, ${chaineCs(l.texte)})`).join(', ')})`);
    else if (saisie?.indice) nommes.push(`indice: ${chaineCs(saisie.indice)}`);
    if (saisie?.parmi) nommes.push(`parmi: () => ${this.x.expr(saisie.parmi)}`);
    if (saisie?.etiquettes) nommes.push(`etiquettes: () => ${this.x.expr(saisie.etiquettes)}`);
    if (n.desactive !== undefined) nommes.push(`desactive: ${n.desactive === true ? '() => true' : `() => ${this.x.condition(n.desactive)}`}`);
    const soumission = formulaire !== undefined ? this.soumissions.get(formulaire) : undefined;
    if (soumission) nommes.push(`entree: () => UI.Lancer(${this.appelMethodes([soumission])})`);
    const changements = this.appelMethodes(this.changements.get(n.id));
    if (changements) nommes.push(`change: () => UI.Lancer(${changements})`);
    const collage = this.collages.get(n.id);
    if (collage) nommes.push(`colle: c => CollageHumalis.Suivre(c, ${this.appelMethodes([collage])})`);
    if (saisie?.interrupteur) nommes.push('interrupteur: true');
    if (libelleEstCache(this.ctx.libellesCaches ?? [], this.blocsOuverts)) nommes.push('sansLibelle: true');
    if (saisie?.valeur) nommes.push(`depart: () => ${this.x.expr(saisie.valeur)}`);
    return `UI.Champ(${[...args, ...nommes].join(', ')})`;
  }

  private widget(n: Extract<NoeudVue, { type: 'widget' }>): string | undefined {
    if (!GLYPHES_WIDGETS.has(n.genre)) {
      // « vue web » : WebView2 n'est pas encore produit pour Windows (son moteur et son dossier de session à installer).
      this.refuser(`« ${n.genre === 'selecteurLangue' ? 'selecteur de langue' : n.genre === 'vueWeb' ? 'vue web' : n.genre === 'vueDocument' ? 'vue document' : n.genre === 'verificationHumaine' ? 'verification humaine' : n.genre} »`);
      return undefined;
    }
    let code: string;
    switch (n.genre) {
      case 'icone':
        // « icone "panier" » : le nom est le contenu ; « icone (… si … sinon …) », un choix redessiné avec sa condition.
        code = n.reglages.iconeValeur
          ? `UI.IconeAuChoix(() => ${codeDuChoix(n.reglages.iconeValeur, (t) => this.x.condition(t), (nom) => chaineCs(nom), (c, a, b) => `(${c} ? ${a} : ${b})`)})`
          : `Icones.Element(${chaineCs(n.reglages.icone ?? nomDeLIcone(n) ?? 'info')}, 20)`;
        break;
      case 'badge':
        code = `UI.Badge(() => ${this.x.enTexte(n.contenu)})`;
        break;
      case 'avatar': {
        const nom = n.reglages.descriptionValeur ? this.x.enTexte(n.reglages.descriptionValeur)
          : n.reglages.descriptionLangues?.length ? `Langues.T(${n.reglages.descriptionLangues.map((l) => `(${chaineCs(l.code)}, ${chaineCs(l.texte)})`).join(', ')})`
          : n.reglages.description !== undefined ? chaineCs(n.reglages.description)
          : this.x.enTexte(n.nomLu ?? n.contenu);
        code = `UI.Avatar(() => ${nom}, () => V.Initiales(${this.x.expr(n.contenu)}), ${n.reglages.photo ? `() => ${this.sourceMedia(n.reglages.photo)}` : 'null'}, ${chaineCs(n.id)})`;
        break;
      }
      case 'progression':
        code = `UI.Progression(() => ${this.x.enNombre(n.contenu)}${n.maximumValeur ? `, () => ${this.x.enNombre(n.maximumValeur)}` : n.maximum !== undefined ? `, ${n.maximum}` : ''}${n.reglages.description && !n.reglages.descriptionValeur ? `, nom: ${chaineCs(n.reglages.description)}` : ''})`;
        break;
      case 'chargement':
        code = 'UI.Chargement()';
        break;
      case 'ondeMicro':
        return 'new OndeDuMicro()';
      case 'selecteurLangue':
        return 'UI.SelecteurLangue()';
      case 'audio':
      case 'video': {
        if (n.reglages.onde) this.avertir(`« avec onde » n'est pas encore dessiné sur la cible Windows : le lecteur habituel est affiché.`, n.ligne);
        const source = n.contenu.type === 'texte' && !n.contenu.versions && n.contenu.parties.every((p) => 'texte' in p)
          ? chaineCs(this.copieLocale(n.contenu.parties.map((p) => ('texte' in p ? p.texte : '')).join('')))
          : this.x.enTexte(n.contenu);
        const description = n.textes?.description ? this.x.enTexte(n.textes.description) : chaineCs(n.reglages.description ?? (n.genre === 'audio' ? 'Audio' : 'Vidéo'));
        const args = [`() => ${source}`, description, n.genre === 'video' ? 'true' : 'false'];
        if (n.reglages.boucle) args.push('boucle: true');
        if (n.textes?.transcription) args.push(`transcription: ${this.x.enTexte(n.textes.transcription)}`);
        code = `Medias.Lecteur(${args.join(', ')})`;
        break;
      }
      // « reunion "…" » : les images des participants (Humalis/Reunion.cs).
      case 'reunion':
        return 'Reunion.Vue()';
      case 'qr': {
        const taille = { petite: 128, normale: 192, grande: 256, tres_grande: 320 }[n.options.find((o) => o.nom === 'taille')?.valeur ?? 'normale'] ?? 192;
        const description = n.reglages.descriptionValeur ? this.x.enTexte(n.reglages.descriptionValeur) : n.reglages.descriptionLangues?.length ? `Langues.T(${n.reglages.descriptionLangues.map((l) => `(${chaineCs(l.code)}, ${chaineCs(l.texte)})`).join(', ')})` : chaineCs(n.reglages.description ?? 'Code QR');
        const dessin = `Qr.Element(() => ${this.x.enTexte(n.contenu)}, ${description}${taille !== 192 ? `, ${taille}` : ''})`;
        return n.reglages.descriptionValeur ? `UI.Nommer(${dessin}, () => ${description})` : dessin;
      }
      case 'fichier': {
        const f = n.fichier;
        const lieu = f ? this.portee.variables.get(f.variable) : undefined;
        if (!f || !lieu?.signal) {
          this.refuser(`« fichier … dans ${f?.variable ?? '?'} » : la variable doit être une variable de la page,`);
          return undefined;
        }
        const familles = `new (string, string[])[] { ${f.familles.filter((fa) => !fa.extensions).map((fa) => `(${chaineCs(fa.nom)}, new[] { ${fa.mime.map(chaineCs).join(', ')} })`).join(', ')} }`;
        // « accepte ".cbz", ".cbr" » : vérifiées au nom du fichier.
        const extensions = f.familles.flatMap((fa) => fa.extensions ?? []);
        const icone = !this.boutonDeFichier && n.reglages.icone ? `, icone: ${chaineCs(n.reglages.icone)}` : '';
        code = `Fichiers.Choix(() => ${this.x.enTexte(n.contenu)}, ${lieu.signal}, ${familles}${f.octets !== undefined ? `, octets: ${f.octets}` : ''}${f.plusieurs ? ', plusieurs: true' : ''}${f.apercu ? '' : ', apercu: false'}, id: ${chaineCs(n.id)}${extensions.length ? `, extensions: new[] { ${extensions.map(chaineCs).join(', ')} }` : ''}${icone}${this.erreurDeFichier ? `, erreur: ${this.erreurDeFichier}` : ''}${this.boutonDeFichier ? `, dessine: ${this.boutonDeFichier}` : ''})`;
        break;
      }
      case 'etoiles': {
        if (n.reglages.modifiable) {
          const lieu = n.contenu.type === 'variable' ? this.portee.variables.get(n.contenu.nom) : undefined;
          if (!lieu?.signal) { this.refuser('« etoiles … avec modifiable » sans une variable de la page'); return undefined; }
          code = `UI.Etoiles(${lieu.signal}, ${n.maximum ?? 5}, ${chaineCs(n.id)})`;
        } else {
          code = `UI.Etoiles(() => ${this.x.enNombre(n.contenu)}${n.maximum !== undefined ? `, ${n.maximum}` : ''})`;
        }
        break;
      }
      case 'compteur': {
        const lieu = n.contenu.type === 'variable' ? this.portee.variables.get(n.contenu.nom) : undefined;
        if (!lieu?.signal) { this.refuser('« compteur » sans une variable de la page'); return undefined; }
        return this.styler(this.compteur(n, lieu.signal), n.classes, n.options, 'bloc');
      }
      default:
        code = `UI.Texte(() => V.Nombre(${this.x.expr(n.contenu)}), ${chaineCs(n.id)})`;
    }
    // Une description avec des {valeurs} les suit ; une icône n'a pas d'autre nom que sa description.
    const r = n.reglages;
    const aValeur = n.genre === 'etoiles';
    if (n.genre !== 'audio' && n.genre !== 'video' && (r.descriptionValeur || ((n.genre === 'icone' || aValeur) && r.description))) {
      // Une note : sa description, puis sa valeur.
      const valeur = aValeur ? ` + " : " + V.Nombre(${this.x.expr(n.contenu)}) + " sur ${n.maximum ?? 5}"` : '';
      code = `UI.Nommer(${code}, () => (${r.descriptionValeur ? this.x.enTexte(r.descriptionValeur) : chaineCs(r.description!)})${valeur})`;
    }
    // « quand l'utilisateur clique sur "…" » vise un avatar par son nom : un bouton que le Narrateur lit sous ce nom.
    const clics = n.genre === 'avatar' && n.nom !== undefined ? this.appelMethodes(this.clics.get(n.id)) : undefined;
    if (clics) return this.styler(`UI.BoutonAutour(${code}, ${clics}, () => ${this.x.enTexte(n.nomLu!)}, ${chaineCs(n.id)})`, n.classes, n.options, 'bouton');
    return this.styler(code, n.classes, n.options, 'texte');
  }

  /** Un compteur : sa variable, ses bornes et le nom que lit le Narrateur. */
  private compteur(n: Extract<NoeudVue, { type: 'widget' }>, signal: string, fonction = 'UI.Compteur', styles = ''): string {
    const borne = (v: number | undefined, sans: string) => (v === undefined ? sans : `${v}`);
    const nom = n.reglages.descriptionValeur ? this.x.enTexte(n.reglages.descriptionValeur) : chaineCs(n.reglages.description ?? 'Quantité');
    return `${fonction}(${styles}${signal}, ${borne(n.minimum, 'double.MinValue')}, ${borne(n.maximum, 'double.MaxValue')}, () => ${nom}, ${chaineCs(n.id)})`;
  }

  private bloc(recu: Extract<NoeudVue, { type: 'bloc' }>, boucles: string[], formulaire: string | undefined): string | undefined {
    this.blocsOuverts.push([`humalis-${recu.genre}`, ...recu.classes]);
    try { return this.blocOuvert(recu, boucles, formulaire); } finally { this.blocsOuverts.pop(); }
  }

  /** Les classes des blocs qui entourent ce qu'on écrit, du plus lointain au plus proche. */
  private readonly blocsOuverts: string[][] = [];
  /** Les blocs « largeur reglable » posés directement dans une ligne. */
  private readonly reglables = new Set<NoeudVue>();

  private blocOuvert(recu: Extract<NoeudVue, { type: 'bloc' }>, boucles: string[], formulaire: string | undefined): string | undefined {
    const bouton = boutonDuBloc(recu), n = sansBoutonDuBloc(recu);
    if (n.natif && !['vide', 'groupe', 'outils', 'actualiser', 'recherche', 'options'].includes(n.natif.genre)) {
      this.refuser(n.natif.genre === 'table' ? 'une table native' : `« ${n.natif.genre} »`);
      return undefined;
    }
    let code: string;
    const titre = n.titre ? `() => ${this.x.enTexte(n.titre)}` : '() => ""';
    switch (n.genre) {
      case 'ligne':
      case 'menu':
        for (const b of reglablesDeLaLigne(n)) this.reglables.add(b);
        code = this.vue(n.corps, boucles, formulaire, 'UI.Ligne');
        if (!code.startsWith('UI.Ligne') && !code.startsWith('UI.Pour')) code = `UI.Ligne(${code})`;
        break;
      case 'grille': {
        const colonnes = Number(n.options.find((o) => o.nom === 'colonnes')?.valeur);
        code = this.vue(n.corps, boucles, formulaire, Number.isInteger(colonnes) && colonnes > 0 ? `UI.GrilleDe(${colonnes})` : 'UI.Grille');
        if (!code.startsWith('UI.Grille') && !code.startsWith('UI.Pour')) code = `UI.Grille(${code})`;
        break;
      }
      case 'liste':
      case 'listeNumerotee': {
        // Une boucle donne une entrée par ligne, chacune avec sa puce ou son numéro.
        const enfants = n.corps
          .map((c) => (c.type === 'repetition' && !c.deplacement ? `new Lignes(${this.lignes(c, boucles, formulaire)})` : this.noeud(c, boucles, formulaire)))
          .filter((c): c is string => c !== undefined);
        code = appel('UI.Puces', [n.genre === 'listeNumerotee' ? 'true' : 'false', ...enfants]);
        break;
      }
      case 'deroulant':
        // « menu : … deroulant "Ressources" : » : un bouton à flèche qui ouvre un menu, une entrée par lien.
        if (n.sousMenu === 'ligne') {
          const entrees = n.corps.filter((l): l is Extract<NoeudVue, { type: 'element' }> => l.type === 'element' && l.genre === 'lien').map((l) => {
            const page = l.cible !== undefined && !l.arguments && l.versAncre === undefined && l.externe === undefined && l.externeValeur === undefined && l.adresseValeur === undefined ? l.cible : undefined;
            return `(${this.texteDe(l)}, ${this.appelMethodes(this.clics.get(l.id), this.allerDuLien(l)) ?? 'null'}, ${page !== undefined ? chaineCs(page) : 'null'})`;
          });
          code = `UI.SousMenu(${titre}, ${chaineCs(`sous-menu-${n.ligne}`)}${entrees.map((x) => `, ${x}`).join('')})`;
          break;
        }
        code = `UI.Deroulant(${titre}, ${decaler(this.vue(n.corps, boucles, formulaire, 'UI.Pile'))})`;
        break;
      case 'accordeon':
        code = appel('UI.Pile', n.corps.map((c) => (c.type === 'bloc' && c.genre === 'deroulant' ? `UI.Deroulant(${c.titre ? `() => ${this.x.enTexte(c.titre)}` : '() => ""'}, ${decaler(this.vue(c.corps, boucles, formulaire, 'UI.Pile'))})` : this.noeud(c, boucles, formulaire))).filter((c): c is string => c !== undefined));
        break;
      case 'onglets': {
        const onglets = n.corps.filter((c): c is Extract<NoeudVue, { type: 'bloc' }> => c.type === 'bloc' && c.genre === 'onglet');
        code = appel('UI.Onglets', onglets.map((o) => `(${o.titre ? `() => ${this.x.enTexte(o.titre)}` : '() => ""'}, () => ${decaler(this.vue(o.corps, boucles, formulaire, 'UI.Pile'))})`));
        break;
      }
      case 'carte':
        code = `UI.Styler(${decaler(this.vue(n.corps, boucles, formulaire, 'UI.Pile'))}, Styles.CarteHumalis)`;
        break;
      case 'appareil':
        // « sur telephone : », « sur ordinateur : » : une application Windows tourne sur un ordinateur.
        code = n.options.some((o) => o.nom === 'sur' && o.valeur === 'ordinateur') ? this.vue(n.corps, boucles, formulaire, 'UI.Pile') : 'UI.Pile()';
        break;
      case 'carrousel':
      case 'filAriane':
        this.ctx.diagnostics.push({ gravite: 'avertissement', ligne: n.ligne, message: `« ${n.genre === 'filAriane' ? 'fil d\'ariane' : n.genre} » s'affiche sur Windows comme un simple bloc : ses éléments, les uns sous les autres.` });
        code = this.vue(n.corps, boucles, formulaire, 'UI.Pile');
        break;
      default:
        code = this.vue(n.corps, boucles, formulaire, 'UI.Pile');
        if (n.titre) code = appel('UI.Pile', [`UI.Titre(2, ${titre})`, code]);
    }
    if (!code.startsWith('UI.')) code = `UI.Pile(${code})`;
    // « defilement interne » : la zone défile seule. Elle, et les blocs qui la tiennent, prennent la place qui reste.
    const defilement = defilementDe(n.options);
    const borne = contientZoneDefilante(n);
    if (defilement) code = `UI.ZoneDefilante(${defilement.depuisLeBas}, ${code}${defilement.depuisLeBas && n.id !== undefined && this.ctx.filsSuivis ? `, FilsHumalis.Fil(${chaineCs(n.id)})` : ''})`;
    const hauteurEcran = n.options.some((o) => o.nom === 'hauteur' && o.valeur === 'ecran');
    code = this.styler(code, n.classes, hauteurEcran ? n.options.filter((o) => o.nom !== 'hauteur') : n.options, 'bloc', n.classesSi);
    // « ligne avec nom "…" et cliquable : » : tout le bloc se clique, sauf ses propres boutons.
    if (bouton) code = `UI.Cliquable(${code}, ${this.texteDe(bouton)}, ${this.appelMethodes(this.clics.get(bouton.id)) ?? 'null'}, ${chaineCs(bouton.id)})`;
    if (hauteurEcran) code = `UI.HauteurEcran(${code}${borne ? ', exacte: true' : ''})`;
    if (borne) code = `UI.Bornee(${code})`;
    if (n.ancre !== undefined) code = `Routeur.Ancre(${chaineCs(n.ancre)}, ${code})`;
    const gestes = n.id !== undefined ? this.gestes.get(n.id) : undefined;
    if (gestes) code = `UI.Glisser(${code}, ${(['gauche', 'droite', 'haut', 'bas'] as const).map((s) => gestes[s] ?? 'null').join(', ')})`;
    // « largeur reglable dans l », directement dans une ligne : son bord se glisse, son voisin prend la place qui reste.
    const signal = n.largeurReglable !== undefined && this.reglables.has(recu) ? this.portee.variables.get(n.largeurReglable)?.signal : undefined, repos = signal ? this.ctx.reposDuBord?.(n.classes) : undefined;
    if (signal) code = `UI.Reglable(${code}, () => ${signal}.Lire(), n => ${signal}.Ecrire(n), ${n.largeurDeDepart ?? 'null'}, () => ${n.nomDuBord ? this.x.enTexte(n.nomDuBord) : messageNatif('Régler la largeur', { langues: (this.ctx.langues ?? ['fr']).map((c) => ({ code: c }) as never) }, { chaine: chaineCs, langues: (v) => `Langues.T(${v.map((l) => `(${chaineCs(l.code)}, ${chaineCs(l.texte)})`).join(', ')})` })}, ${chaineCs(`largeur_ligne_${n.ligne}`)}${repos === undefined ? '' : `, repos: ${repos}`}${n.aideDuBord ? `, aide: () => ${this.x.enTexte(n.aideDuBord)}` : ''})`;
    const bas = n.id !== undefined ? this.bas.get(n.id) : undefined;
    if (bas && bas.g.bouton !== null) {
      // Le bouton « Voir plus » : pour le clavier, et quand la page ne défile pas.
      const bouton = `UI.Bouton(() => ${chaineCs(bas.g.bouton ?? 'Voir plus')}, ${bas.methode.nom}, ${chaineCs(`${n.id}_voir_plus`)})`;
      code = appel('UI.Pile', [code, bas.g.tantQue ? `UI.Si(() => ${this.x.condition(bas.g.tantQue)}, () => ${bouton})` : bouton]);
    }
    if (['menu', 'entete', 'pied'].includes(n.genre)) code = `UI.Region(${code}, ${chaineCs(n.genre)})`;
    return code;
  }

  private composant(n: Extract<NoeudVue, { type: 'composant' }>): string | undefined {
    const natif = this.ctx.natifs?.get(n.nom);
    if (natif) return this.composantNatif(n, natif);
    const c = this.ctx.composants.get(n.nom);
    if (!c) {
      // Sans vue C# : déjà refusé par la vérification du programme.
      return undefined;
    }
    const args = c.parametres.map((p) => {
      const donne = n.proprietes.find((pr) => pr.nom === p.nom);
      return `() => ${donne ? this.x.expr(donne.valeur) : '(object?)null'}`;
    });
    return `UI.Composant(() => new ${nomComposant(n.nom)}(${args.join(', ')}))`;
  }

  /**
   * Une vue C# écrite à la main : les propriétés de la page passent par leur nom au constructeur,
   * converties à son type (string, double, int, bool). Elle est recréée quand une valeur lue change.
   */
  private composantNatif(n: Extract<NoeudVue, { type: 'composant' }>, vue: VueNatifCs): string | undefined {
    const erreur = (message: string) => {
      this.ctx.diagnostics.push({ gravite: 'erreur', ligne: n.ligne, message });
      return undefined;
    };
    const args: string[] = [];
    const donnes = new Set<string>();
    for (const pr of n.proprietes) {
      const parametre = parametreDe(vue, pr.nom);
      if (!parametre) {
        const attendus = vue.parametres.map((p) => p.nom).join(', ') || 'aucun';
        return erreur(`« ${pr.nom} » n'est pas un paramètre du constructeur de la vue C# « ${n.nom} » (paramètres : ${attendus}).`);
      }
      donnes.add(parametre.nom);
      args.push(`${parametre.nom}: ${convertir(this.x.expr(pr.valeur), parametre.genre)}`);
    }
    const manquants = vue.parametres.filter((p) => !p.facultatif && !donnes.has(p.nom)).map((p) => p.nom);
    if (manquants.length > 0) return erreur(`la vue C# « ${n.nom} » attend aussi ${manquants.map((m) => `« ${m} »`).join(', ')} : donnez-${manquants.length > 1 ? 'les' : 'le'} dans la page (« ${n.nom} avec ${manquants[0]} … »), ou une valeur par défaut dans le constructeur.`);
    return `UI.Natif(() => new ${vue.classe}(${args.join(', ')}))`;
  }

  /** Avant d'écrire la vue : ce qui change de texte ou de visibilité (pour ne suivre que ce qui en a besoin). */
  preparer(): void {
    const voir = (actions: Gestionnaire['actions']) => {
      for (const a of actions) {
        if (a.type === 'visibilite') a.ids.forEach((id) => this.visibles.add(id));
        if (a.type === 'changerTexte') a.ids.forEach((id) => this.textesChanges.add(id));
        sousActions(a).forEach(voir);
      }
    };
    const parcourir = (noeuds: NoeudVue[]) => {
      for (const n of noeuds) {
        if ('gestionnaires' in n) n.gestionnaires.forEach((g) => voir(g.actions));
        for (const enfants of ['corps', 'alors', 'sinon'] as const) if (enfants in n) parcourir((n as unknown as Record<string, NoeudVue[]>)[enfants]);
      }
    };
    this.ecran.gestionnaires.forEach((g) => voir(g.actions));
    parcourir(this.ecran.vue);
    // Une fenêtre a sa propre visibilité : elle n'est pas enveloppée.
    for (const id of this.fenetres) this.visibles.delete(id);
  }
}

/** L'écrivain indente de deux espaces ; le C# s'écrit d'habitude avec quatre. */
export const quatreEspaces = (code: string): string => code.replace(/^( +)/gm, (m) => m + m);

/** Plusieurs événements pour les mêmes touches : tous partent. */
function regrouper(liste: { touches: string; appel: string }[]): Map<string, string[]> {
  const parTouches = new Map<string, string[]>();
  for (const { touches, appel: a } of liste) parTouches.set(touches, [...(parTouches.get(touches) ?? []), a]);
  return parTouches;
}

/** Les conditions d'erreur d'un champ, dans l'ordre des messages de verificationsDuChamp. */
function testsDuChamp(v: string, saisie: Saisie | undefined): string[] {
  const sorte = saisie?.sorte ?? 'texte';
  const vide = `V.Vide(${v})`;
  const tests: string[] = [];
  if (saisie?.obligatoire) {
    if (sorte === 'case') tests.push(`!V.B(${v})`);
    else tests.push(vide);
  }
  const forme = (motif: string) => tests.push(`!${vide} && !V.Correspond(${v}, ${chaineCs(motif)})`);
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
      tests.push(`!${vide} && !V.EstNombre(${v})`);
      if (saisie?.minimum !== undefined) tests.push(`!${vide} && V.N(${v}) < ${saisie.minimum}`);
      if (saisie?.maximum !== undefined) tests.push(`!${vide} && V.N(${v}) > ${saisie.maximum}`);
      break;
  }
  return tests;
}

/** Le nom de la classe d'une page ou d'un composant. */
export const classeDe = (ecran: Ecran, genre: 'page' | 'composant'): string => (genre === 'page' ? nomPage(ecran.nom) : nomComposant(ecran.nom));

export type { Valeur };

/** « gauche » → « Gauche » : le nom de la méthode d'un geste. */
const pascalSens = (sens: string | undefined) => (sens ? sens[0].toUpperCase() + sens.slice(1) : '');

/** Les réglages du rendu réaliste : ReglagesRealisteHumalis (Humalis/Realiste.cs). */
function realisteCsRI(r: NonNullable<SceneRI['realiste']>): string {
  const reel = (n: number) => (Number.isInteger(n) ? `${n}.0` : String(n));
  return `new ReglagesRealisteHumalis(${[
    r.exposition !== undefined ? `Exposition: ${reel(r.exposition)}` : '',
    r.halo !== undefined ? `Halo: ${reel(r.halo)}` : '',
    r.sansHalo ? 'SansHalo: true' : '',
    r.sansContact ? 'SansContact: true' : '',
    r.etalonnage ? `Etalonnage: ${chaineCs(`${nomDeLaCopie(r.etalonnage.fichier)}.hlut`)}, Force: ${reel(r.etalonnage.force)}` : '',
  ].filter(Boolean).join(', ')})`;
}
