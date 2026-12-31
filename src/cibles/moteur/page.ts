/**
 * Un écran de la représentation intermédiaire → une couche du moteur : son
 * HTML de départ, écrit à la compilation, et ses liaisons.
 *
 * Chaque morceau de vue devient un petit arbre (`M`) décrit une seule fois,
 * puis écrit trois fois : en HTML de départ (avec les valeurs de départ), en
 * gabarit (les mêmes éléments, valeurs vides) et en liaisons JavaScript.
 *
 * La logique des événements et des actions vient de la cible statique : ce
 * générateur en hérite, et ne change que la façon de lire et d'écrire une
 * variable (`compteur.v`) et la façon de dessiner.
 */

import { litLeStatut, STATUT_DE_L_ERREUR } from '../../analyse/statut-erreur.js';
import { enCommentaire } from '../commun/commentaire.js';
import { codeDuChoix, lucideDe } from '../commun/icone-choix.js';
import { htmlMisEnForme } from '../commun/mise-en-forme.js';
import { sansTextes } from '../commun/sans-textes.js';
import { chargerDuSiteJs, genreAdresse } from '../commun/bibliotheques-web.js';
import { CHEMIN_RELAIS } from '../commun/vue-document.js';
import { NOMS_VERIFICATION } from '../commun/verification-humaine.js';
import { GenerateurPage, type ContexteSite, type Element, type Fonction, type Parametre, COMPOSITES, BALISES_BLOC, estRepliable, attributsRaccourci, alt, texteLitteral, classesDuBloc, contientRequete, arrete, modifiees } from '../statique/page.js';
import { arbreComposite, arbreWidget, initiales, type Attr, type Enfant } from '../statique/widgets.js';
import { iconeHtml, etoilesHtml } from '../statique/html-elements.js';
import { appelGraphique, htmlGraphique } from '../statique/graphique.js';
import { attributs, echapperTexte } from '../statique/html.js';
import { Environnement, conditionJs, contenuJs, evaluer, expressionJs, nomJs, verifier } from '../statique/valeurs.js';
import { Ecrivain } from '../web/ecrivain.js';
import { camel, chaine, pascal } from '../web/noms.js';
import { premiereValeur, titreEtDescription } from '../web/titres.js';
import { ficheAvec } from '../web/valeurs.js';
import { changementDeCle, NOMS_GENERALISTE } from '../web/generaliste.js';
import { positionSure } from '../../ri/positions.js';
import { NOMS_SALONS } from '../commun/salons-js.js';
import { actionVoixJs, NOMS_DIRECT, NOMS_SONS, parleEnDirect } from '../commun/voix-web.js';
import { recoitUneSuite } from '../commun/suites-recues.js';
import { dicte, NOMS_DICTEE } from '../commun/dictee-web.js';
import { enregistreSansFenetre, NOMS_ENREGISTREMENT } from '../commun/enregistrement-web.js';
import { NOMS_ONDE } from '../commun/onde-web.js';
import { NOMS_JEUX, physiqueJs, reglagesSceneJs, sonJs, variablesDesFormes } from '../commun/jeux-web.js';
import { NOMS_PHYSIQUE } from '../commun/physique-web.js';
import { NOMS_CHEMINS } from '../commun/navigation3d.js';
import { NOMS_JEUX3D, litLaSouris, reglagesScene3dJs } from '../commun/jeux3d-web.js';
import { NOMS_SEQUENCE, sequencesJs } from '../commun/sequence-web.js';
import { NOMS_MESURES_JS, placeBandeauMesures } from '../commun/mesures-scene.js';
import { NOMS_CARTE } from '../commun/gpu-web.js';
import { lieuNote } from '../commun/noter.js';
import { lireCible } from '../../analyse/navigation.js';
import { adresseAvecParametres, lecturesDuChargement } from '../web/lectures.js';
import { adresseJs } from '../commun/adresses.js';
import { attributsFrappe } from '../commun/mouvement.js';
import { colorerCodeHumalis } from '../commun/colorerCode.js';
import { chercherIcone } from '../../vocabulaire/icones.js';
import { messageEnCode, messageEnLangues } from '../../i18n/messages.js';
import { simplifier } from '../../analyse/elements.js';
import { adresseDuLien, departDuChamp, departDuChampJs, imageDuSite, AIDE_ZONE_DE_CODE } from '../commun/liens-et-champs.js';
import type { Action, ComposantHumalis, Ecran, Gestionnaire, NoeudVue, Valeur, ImageRI, ArgumentsPage, Etat } from '../../ri/types.js';
import { utiliseTableaux } from '../commun/tableaux-js.js';
import { litUneExperience } from '../../ri/experiences.js';
import { NOMS_EXPERIENCES } from '../commun/experiences-js.js';
import { NOMS_IA_APPAREIL } from './ia-appareil.js';
import { NOMS_PAROLE } from './parole.js';
import { NOMS_VISION_JS } from '../commun/vision-js.js';
import { NOMS_OPTIM_JS } from '../commun/optim-js.js';
import { NOMS_SYMBOLIQUE_JS } from '../commun/symbolique-js.js';
import { NOMS_AGENTS_APPAREIL } from './agents-appareil.js';
import type { EntreeParDessus } from '../../ri/jeux.js';
import { PLACES_ECRAN } from '../../parser/ast-jeux.js';

/** Un nombre CSS court (4 décimales au plus). */
const arrondiCss = (v: number): string => String(Math.round(v * 10000) / 10000);

type Liste<T> = T[];

export interface MElement {
  tag: string;
  attrs: [string, Attr][];
  enfants: M[];
  /** Des liaisons de plus ; « @ » y désigne l'élément. */
  liaisons?: string[];
  h?: number;
}
export interface MTexte {
  js: string;
  initial: string;
  h?: number;
  seul?: boolean;
}
export interface MSi {
  si: string;
  /** Pour le gabarit : toutes les branches. */
  branches?: M[][];
  /** Pour le HTML de départ : la branche écrite. */
  choix?: number;
  branche?: M[];
  h?: number;
}
export interface MChaque {
  chaque: string;
  variable: string;
  /** Le nom de la position de la ligne, quand un événement la lit. */
  rang?: string;
  corps?: M[];
  lignes?: M[][];
  animation?: boolean;
  h?: number;
}
export interface MZone {
  zone: string;
  initial: string;
  h?: number;
}
export type M = MElement | MTexte | MSi | MChaque | MZone | { texte: string } | { brut: string } | { locale: { nom: string; js: string } };

const estElement = (m: M): m is MElement => 'tag' in m;
const ORPHELINS = new Set(['input', 'img', 'br', 'hr', 'meta', 'link', 'source']);

const el = (tag: string, attrs: [string, Attr | undefined][], enfants: M[] = [], liaisons?: string[]): MElement => ({
  tag,
  attrs: attrs.filter((a): a is [string, Attr] => a[1] !== undefined && a[1] !== false),
  enfants,
  ...(liaisons?.length ? { liaisons } : {}),
});

const dynamique = (a: Attr): a is { js: string; initial: string | boolean } => typeof a === 'object';

/** Donne un numéro à chaque endroit à relier de ce niveau ; les blocs ont les leurs. */
function numeroter(liste: M[], compte = { n: 0 }): void {
  for (const m of liste) {
    if (estElement(m)) {
      const seul = m.enfants.length === 1 && 'js' in m.enfants[0] && !('zone' in m.enfants[0]);
      if (seul) (m.enfants[0] as MTexte).seul = true;
      if (seul || m.liaisons?.length || m.attrs.some(([nom, v]) => dynamique(v) || nom.startsWith('on'))) m.h = compte.n++;
      numeroter(m.enfants, compte);
    } else if ('js' in m) {
      if (!m.seul) m.h = compte.n++;
    } else if ('si' in m || 'chaque' in m || 'zone' in m) {
      m.h = compte.n++;
    }
  }
}

function html(liste: M[]): string {
  let sortie = '';
  liste.forEach((m, i) => {
    if ('texte' in m) sortie += echapperTexte(m.texte);
    else if ('brut' in m) sortie += m.brut;
    else if ('locale' in m) return;
    else if ('tag' in m) {
      const att: [string, string | undefined][] = m.attrs
        .filter(([nom]) => !nom.startsWith('on'))
        .map(([nom, v]) => {
          const valeur = dynamique(v) ? v.initial : v;
          return [nom, valeur === false ? undefined : valeur === true ? 'true' : valeur];
        });
      if (m.h !== undefined) att.push(['data-h', String(m.h)]);
      const ouvert = `<${m.tag}${attributs(att)}>`;
      sortie += ORPHELINS.has(m.tag) ? ouvert : `${ouvert}${html(m.enfants)}</${m.tag}>`;
    } else if ('js' in m) {
      if (m.seul) sortie += echapperTexte(m.initial);
      else {
        sortie += `<!--#${m.h}-->${echapperTexte(m.initial)}`;
        const suivant = liste[i + 1];
        if (suivant && 'texte' in suivant) sortie += '<!---->';
      }
    } else if ('si' in m) {
      if (m.branche && m.choix !== undefined && m.choix >= 0) {
        numeroter(m.branche);
        sortie += `<!--[${m.h}:${m.choix}-->${html(m.branche)}<!--]-->`;
      } else sortie += `<!--[${m.h}--><!--]-->`;
    } else if ('chaque' in m) {
      sortie += `<!--[${m.h}-->`;
      for (const ligne of m.lignes ?? []) {
        numeroter(ligne);
        sortie += `<!--,-->${html(ligne)}`;
      }
      sortie += '<!--]-->';
    } else if ('zone' in m) {
      sortie += `<!--[${m.h}-->${m.initial}<!--]-->`;
    }
  });
  return sortie;
}

/** Ce que le moteur ajoute au contexte du site. */
export interface ContexteMoteur extends ContexteSite {
  /** « relire la page » est employée : chaque chargement sait se refaire (src/cibles/commun/relecture.ts). */
  seRelit?: boolean;
  /** Avec des réponses gardées : « relire la page » en demande de neuves. */
  demandeDuNeuf?: boolean;
  /** « un son joue », « arreter le son » : chaque son joué est suivi (humalis/sons.js). */
  sonsSuivis?: boolean;
  /** « "fil" est remonte », « aller en bas de "fil" » : chaque fil nommé dit où en est la personne. */
  filsSuivis?: boolean;
  /** Les modules JavaScript et les composants d'autres frameworks : nom → chemin d'import depuis src/couches. */
  externes: Map<string, { chemin: string }>;
  /** « utiliser bibliotheque … depuis web "./x.js" » : l'adresse écrite → chemin d'import depuis src/humalis. */
  bibliothequesVoisines?: Map<string, string>;
  /** Ce que le compilateur a lu sur le serveur : « page:variable » → valeur. */
  donnees?: Map<string, unknown>;
  /** La description du site dans chaque langue, en JavaScript, quand une page n'a pas de texte à elle. */
  descriptionSite?: string;
  /** Le nom du site (bloc « site »), ajouté au titre de l'onglet comme dans le HTML de départ. */
  nomSite?: string;
  /** Les chemins des pages (« /produit/:id »). */
  chemins: Map<string, string>;
  /** Les filtres d'adresse de chaque page : un lien n'est actif que si l'adresse a les mêmes. */
  filtresDesPages: Map<string, string[]>;
  /** « avec adresse par langue » : un lien écrit par le script vers une page prend « /en », comme celui de la page écrite d'avance. */
  adresseParLangue?: true;
  /** Option « --mesurer » : active les compteurs et le bandeau sur toutes les scènes sans toucher au fichier. */
  mesurer?: boolean;
}

const ACTIONS_LUES = new Set<Action['type']>(['affectation', 'ajout', 'retrait', 'visibilite', 'changerTexte', 'navigation', 'locale', 'repetition']);

export class GenerateurMoteur extends GenerateurPage {
  /** Vrai pendant l'écriture de « quand la page se charge ». */
  private auChargement = false;
  /** Tout le chargement de la page se refait sans conséquence (src/ri/envois-gardes.ts). */
  private get chargementRelisible(): boolean {
    const g = this.ecran.gestionnaires.filter((x) => x.declencheur === 'chargement');
    return g.length > 0 && g.every((x) => x.relisible);
  }
  /** Le chargement envoie quelque chose : coupé avant son premier envoi, il se refait au retour du serveur (src/ri/lectures-gardees.ts). */
  private get chargementReprenable(): boolean {
    return !this.chargementRelisible && this.ecran.gestionnaires.some((x) => x.declencheur === 'chargement' && x.reprenable) && contientRequete(this.chargements);
  }
  /** Les noms qui ne sont pas des boîtes ici : les paramètres et les variables locales d'une fonction. */
  declare private horsBoites?: Set<string>;
  private gabarits: { nom: string; html: string }[] = [];
  private prefixe = '';
  private imports = new Set<string>();

  constructor(ecran: Ecran, private readonly moteur: ContexteMoteur, source: string, parametres?: { nom: string; type: import('../../ri/types.js').TypeValeur }[]) {
    super(ecran, moteur, source, parametres);
    this.contexte.lu = (nom) => this.lu(nom);
    this.contexte.requetes = true;
    this.contexte.optimAsync = true;
    this.contexte.symboliqueAsync = true;
    for (const [id, variable] of this.contexte.champs) this.contexte.champs.set(id, `${variable}.v`);
    this.prefixe = parametres ? pascal(ecran.nom) : '';
  }

  declare private ordres?: Map<string, string>;

  private ordresDe(): Map<string, string> {
    return (this.ordres ??= new Map());
  }

  /** « a chaque image » : sa fonction et sa condition ; « quand l'utilisateur touche "…" » : une fonction par scène (jeux). */
  declare private jeu?: { boucle?: { fonction: string; tantQue?: import('../../ri/types.js').Test }; touches: Map<string, string> };

  /** « quand un evenement "…" arrive » : chaque fonction et l'événement qu'elle écoute (humalis/salons.js). */
  declare private ecoutesSalon?: { evenement: string; fonction: string }[];

  /** « quand la fenetre "…" se ferme » : l'identifiant de la fenêtre, et la fonction appelée à chaque fermeture. */
  declare private fermetures?: { id: string; fonction: string }[];

  private jeuDe(): NonNullable<typeof this.jeu> {
    return (this.jeu ??= { touches: new Map() });
  }

  /** « l'ordre de taches change » : appelé après chaque déplacement. */
  /** Chaque ligne que le moteur crée a ses propres signaux. */
  protected override get valeursParLigne(): boolean {
    return false;
  }

  protected override enregistrer(gestionnaire: Gestionnaire, parametres: Parametre[], champsBoucle: string[] = []): void {
    // « quand un evenement "tour" arrive » : une fonction, inscrite auprès du salon tant que la page est ouverte.
    if (gestionnaire.declencheur === 'evenementSalon') {
      this.parcourirActions(gestionnaire.actions);
      const evenement = gestionnaire.cibles[0] ?? '';
      const fonction = this.nomUnique(`quandEvenement${pascal(evenement.replace(/-/g, '_'))}`, false);
      this.fonctions.push({ nom: fonction, parametres, actions: gestionnaire.actions, ligne: gestionnaire.ligne });
      (this.ecoutesSalon ??= []).push({ evenement, fonction });
      return;
    }
    if (gestionnaire.declencheur === 'fermetureFenetre') {
      this.parcourirActions(gestionnaire.actions);
      const id = gestionnaire.cibles[0] ?? '';
      const fonction = this.nomUnique(`quandFermeFenetre${pascal(id.replace(/^fenetre_/, ''))}`, false);
      this.fonctions.push({ nom: fonction, parametres, actions: gestionnaire.actions, ligne: gestionnaire.ligne });
      (this.fermetures ??= []).push({ id, fonction });
      return;
    }
    if (gestionnaire.declencheur === 'image' || gestionnaire.declencheur === 'toucheScene') {
      this.parcourirActions(gestionnaire.actions);
      const scene = gestionnaire.cibles[0] ?? '';
      const fonction = this.nomUnique(gestionnaire.declencheur === 'image' ? 'aChaqueImage' : `quandToucheScene${pascal(scene.replace(/^scene-/, ''))}`, false);
      this.fonctions.push({ nom: fonction, parametres, actions: gestionnaire.actions, ligne: gestionnaire.ligne });
      if (gestionnaire.declencheur === 'image') this.jeuDe().boucle = { fonction, ...(gestionnaire.tantQue ? { tantQue: gestionnaire.tantQue } : {}) };
      else this.jeuDe().touches.set(scene, fonction);
      return;
    }
    if (gestionnaire.declencheur !== 'ordre') {
      super.enregistrer(gestionnaire, parametres, champsBoucle);
      return;
    }
    this.parcourirActions(gestionnaire.actions);
    const fonction = this.nomUnique(`quandOrdreChange${pascal(gestionnaire.variable ?? '')}`, false);
    this.fonctions.push({ nom: fonction, parametres, actions: gestionnaire.actions, ligne: gestionnaire.ligne });
    this.ordresDe().set(gestionnaire.variable ?? '', fonction);
  }

  private hors(): Set<string> {
    return (this.horsBoites ??= new Set());
  }

  protected override lu(nom: string): string {
    return this.hors().has(nom) ? nomJs(nom) : `${nomJs(nom)}.v`;
  }

  /** La boîte d'un champ : son nom sans « .v ». */
  private boiteDuChamp(id: string): string {
    return this.contexte.champs.get(id)!.replace(/\.v$/, '');
  }

  // ─── Les adresses ───────────────────────────────────────────────────────

  protected override fichier(nom: string): string {
    return this.moteur.chemins.get(nom) ?? `/${simplifier(nom)}`;
  }

  protected override adresseAvec(page: string, args: ArgumentsPage): string {
    let chemin = this.fichier(page).replace(/\\/g, '\\\\').replace(/`/g, '\\`');
    const requete: string[] = [];
    for (const a of args) {
      const nom = camel(a.nom);
      const valeur = `\${encodeURIComponent(String(${expressionJs(a.valeur, this.contexte)}))}`;
      if (chemin.includes(`:${nom}`)) chemin = chemin.replace(`:${nom}`, valeur);
      else requete.push(`${a.nom}=${valeur}`);
    }
    return `\`${chemin}${requete.length ? `?${requete.join('&')}` : ''}\``;
  }

  /**
   * Une adresse à trous (« https://wa.me/…?text={message} ») : dès qu'un préfixe est écrit, chaque valeur insérée est
   * encodée selon sa place, pour ne changer ni l'hôte ni la suite de l'adresse. Un chemin garde ses « / », un numéro
   * ou un courriel son « + » et son « @ » ; « https://{site} » laisse la valeur donner l'hôte, telle quelle.
   */
  private adresseEncodee(valeur: Valeur): string {
    if (valeur.type !== 'texte' || valeur.versions || valeur.parties.every((p) => 'texte' in p)) return expressionJs(valeur, this.contexte);
    let avant = '';
    const morceaux = valeur.parties.map((p, i) => {
      if ('texte' in p) {
        avant += p.texte;
        return p.texte.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${').replace(/\n/g, '%0A');
      }
      const lu = expressionJs({ type: 'texte', parties: [p] }, this.contexte);
      const debut = avant.trim();
      avant += '…';
      if (debut === '') return `\${${lu}}`;
      const encode = `encodeURIComponent(${lu})`;
      if (/[?#]/.test(debut)) return `\${${encode}}`;
      if (/^[a-z][a-z0-9+.-]*:\/\/$/i.test(debut)) {
        const suite = valeur.parties[i + 1];
        return suite === undefined || ('texte' in suite && /^[/?#]/.test(suite.texte)) ? `\${${lu}}` : `\${${encode}}`;
      }
      if (/^(?:[a-z][a-z0-9+.-]*:\/\/[^/]+|…[^/]*|\/[^/]+)\//i.test(debut)) return `\${${encode}.replaceAll('%2F', '/')}`;
      if (/^[a-z][a-z0-9+.-]*:(?!\/\/)/i.test(debut)) return `\${${encode}.replaceAll('%2B', '+').replaceAll('%40', '@')}`;
      return `\${${encode}}`;
    });
    return `\`${morceaux.join('')}\``;
  }

  /** Une adresse qui commence par une variable (même après des espaces) : seuls les schémas sûrs ou un chemin local (« /… », jamais « //… ») passent. */
  private adresseDeLien(valeur: Valeur): string {
    const adresse = this.adresseEncodee(valeur);
    const commenceParVariable =
      valeur.type !== 'texte' ||
      (() => {
        const premierNonVide = valeur.parties.find((p) => !('texte' in p) || p.texte.trim() !== '');
        return premierNonVide !== undefined && 'variable' in premierNonVide;
      })();
    return commenceParVariable
      ? `((adresse) => { const propre = String(adresse ?? '').replace(/^[\\u0000- ]+|[\\u0000- ]+$|[\\t\\n\\r]/g, ''); return /^(https?:\\/\\/|mailto:|tel:|\\/(?!\\/))/i.test(propre) ? propre : '#'; })(${adresse})`
      : adresse;
  }

  private adresseInitiale(page: string, args: ArgumentsPage, env: Environnement): string {
    let chemin = this.fichier(page);
    const requete: string[] = [];
    for (const a of args) {
      const nom = camel(a.nom);
      const valeur = encodeURIComponent(String(evaluer(a.valeur, env)));
      if (chemin.includes(`:${nom}`)) chemin = chemin.replace(`:${nom}`, valeur);
      else requete.push(`${a.nom}=${valeur}`);
    }
    return chemin + (requete.length ? `?${requete.join('&')}` : '');
  }

  // ─── Les actions ────────────────────────────────────────────────────────

  protected override visibilites(): string {
    return 'visibilite.v';
  }

  protected override ecrireFonction(e: Ecrivain, fonction: Fonction): void {
    this.avecHors(fonction.parametres.map((p) => p.nom), () => super.ecrireFonction(e, fonction));
  }

  private avecHors(noms: string[], f: () => void): void {
    const avant = new Set(this.hors());
    for (const n of noms) this.hors().add(n);
    f();
    this.horsBoites = avant;
  }

  /** Une bibliothèque web : une adresse du site (jamais regroupée), un paquet ou un fichier voisin (regroupés par Vite). */
  protected override chargerBibliotheque(adresse: string): string {
    const genre = genreAdresse(adresse);
    if (genre === 'site') return chargerDuSiteJs(adresse);
    if (genre === 'paquet') return `() => import(${chaine(adresse)})`;
    const chemin = this.moteur.bibliothequesVoisines?.get(adresse);
    if (!chemin) throw new Error(`la bibliothèque « ${adresse} » n'a pas été lue`);
    return `() => import(${chaine(chemin)})`;
  }

  /** Les pages du moteur ont des adresses imbriquées (« /produit/12 ») : la page relais et les images partent de la racine. */
  protected override cheminRelais = `/${CHEMIN_RELAIS}`;
  protected override racineImage: '/' | '' = '/';

  override fonctionGlobale(f: import('../../ri/types.js').FonctionRI): string {
    let code = '';
    this.avecHors(f.parametres.map((p) => p.nom), () => {
      code = super.fonctionGlobale(f);
    });
    return `export ${code}`;
  }

  protected override ecrireActions(e: Ecrivain, actions: Action[], locales: Set<string>, modif: Set<string>): void {
    const x = (v: Valeur) => expressionJs(v, this.contexte);
    const resteApres = this.reste;
    for (const [rang, action] of actions.entries()) {
      this.reste = resteApres || rang < actions.length - 1;
      e.repere(action.ligne);
      if (action.type === 'note') {
        // « noter … » : Vite remplace import.meta.env.DEV par faux à la construction ; l'appel disparaît du site construit.
        // « journal … » : gardé dans le site construit (information et plus).
        const valeurs = action.valeurs.map((v) => `[${chaine(v.libelle)}, ${x(v.valeur)}${v.titre ? ', true' : ''}]`);
        if (action.niveau) e.ligne(`journalHumalis(${chaine(action.niveau)}, ${chaine(lieuNote(action.ligne))}, [${valeurs.join(', ')}]);`);
        else e.ligne(`if (import.meta.env.DEV) noter(${chaine(lieuNote(action.ligne))}, [${valeurs.join(', ')}]);`);
        continue;
      }
      if (action.type === 'reglageJournal') continue;
      if (!ACTIONS_LUES.has(action.type) && this.actionEnPlus(e, action, locales, modif)) continue;
      switch (action.type) {
        case 'affectation':
          if (action.position) {
            e.ligne(this.changementDePosition(action.nom, this.lu(action.nom), action.position, action.valeur, positionSure(action)));
            break;
          }
          if (action.cle) {
            e.ligne(changementDeCle(Boolean(this.contexte.enPlace?.has(action.nom)), this.lu(action.nom), x(action.cle), x(action.valeur), action.retraitCle));
            break;
          }
          e.ligne(`${this.lu(action.nom)} = ${action.champs ? ficheAvec(this.lu(action.nom), action.champs, x(action.valeur)) : this.valeurDeListeEnPlace(action.nom, action.valeur)};`);
          break;
        case 'xml':
          if (this.hors().has(action.nom)) e.ligne(`${x(action.valeur)};`);
          else e.ligne(`${this.lu(action.nom)} = { ...${x(action.valeur)} };`);
          break;
        case 'ajout':
          // Un ensemble : la valeur seulement si elle n'y est pas.
          if (action.unique) e.ligne(`${this.lu(action.liste)} = ajouterUniqueHumalis(${this.lu(action.liste)}, ${x(action.valeur)});`);
          // Une liste de la fonction grandit sur place ; celle d'une page est remplacée, pour qu'elle se redessine.
          else if (this.contexte.enPlace?.has(action.liste)) e.ligne(`${this.lu(action.liste)}.push(${x(action.valeur)});`);
          else e.ligne(`${this.lu(action.liste)} = [...${this.lu(action.liste)}, ${x(action.valeur)}];`);
          break;
        case 'retrait':
          e.ligne(`${this.lu(action.liste)} = retirerPremier(${this.lu(action.liste)}, ${x(action.valeur)});`);
          break;
        case 'visibilite':
          for (const id of action.ids) e.ligne(`visibilite.v = { ...visibilite.v, ${chaine(id)}: ${action.visible} };`);
          break;
        case 'viderChamp':
          e.ligne(`${this.contexte.champs.get(action.id)!} = ${this.contexte.sortes?.get(action.id) === 'case' ? 'false' : "''"};`);
          break;
        case 'remplirChamp':
          // « remplir champ … avec … » : la valeur, écrite comme une valeur de départ (« avec valeur »).
          e.ligne(`${this.contexte.champs.get(action.id)!} = ${departDuChampJs(action.valeur, x(action.valeur), this.contexte.sortes?.get(action.id))};`);
          break;
        case 'changerTexte':
          for (const id of action.ids) e.ligne(`textes.v = { ...textes.v, ${chaine(id)}: ${x(action.texte)} };`);
          break;
        case 'navigation': {
          const page = texteLitteral(action.ecran);
          // « bouton "Acheter" vers "https://…" » : le site s'ouvre dans un nouvel onglet (https vérifié à la compilation).
          if (action.nouvelOnglet) {
            const cibleJs = page !== undefined ? chaine(page) : `String(${this.adresseEncodee(action.ecran)})`;
            e.ligne(`if (location.protocol === 'humalis:') naviguer(${cibleJs}); else window.open(${cibleJs}, '_blank', 'noopener,noreferrer');`);
            break;
          }
          if (page === undefined) {
            // Une adresse reçue : une page, ou une adresse permise ; naviguer refuse le reste avec un message.
            const ecrite = action.ecran.type === 'texte' && action.ecran.parties[0] && 'texte' in action.ecran.parties[0] && lireCible(action.ecran.parties[0].texte).externe;
            e.ligne(`naviguer(String(${ecrite ? this.adresseEncodee(action.ecran) : x(action.ecran)}));`);
            break;
          }
          const lue = lireCible(page);
          if (lue.externe) {
            e.ligne(`naviguer(${chaine(page)});`);
            break;
          }
          const ancre = lue.ancre ? `#${lue.ancre}` : '';
          const vers = action.arguments && lue.page ? this.adresseAvec(lue.page, action.arguments) : chaine(this.fichier(lue.page ?? page) + ancre);
          e.ligne(`naviguer(${action.continuer ? `apresLaGarde() ?? ${vers}` : vers});`);
          break;
        }
        case 'lectureFichier': {
          this.hors().add(action.nom);
          locales.add(action.nom);
          const lu = nomJs(action.nom), lire = `await octetsDuFichierHumalis(${expressionJs(action.fichier, this.contexte)}`;
          if (this.dansEssai) e.ligne(`const ${lu} = ${lire});`);
          else {
            e.ligne(`const ${lu} = ${lire}, afficherMessage);`);
            e.ligne(`if (!${lu}) return;`);
          }
          break;
        }
        case 'locale':
          this.hors().add(action.nom);
          super.ecrireActions(e, [action], locales, modif);
          break;
        case 'repetition':
          this.hors().add(action.variable);
          super.ecrireActions(e, [action], locales, modif);
          break;
        default:
          super.ecrireActions(e, [action], locales, modif);
      }
    }
    this.reste = resteApres;
  }

  protected override ecrireEnsemble(e: Ecrivain, corps: Action[], locales: Set<string>, modif: Set<string>): void {
    super.ecrireEnsemble(e, corps, locales, modif, this.essai);
  }

  protected override suivreEnvoi(e: Ecrivain): string | undefined {
    return this.temoin ?? super.suivreEnvoi(e);
  }

  /** L'objet que « serveur » remplit si la demande est refusée : celui du « essayer » en cours, sinon celui de « optimiste ». */
  private get temoin(): string | undefined {
    return this.essai ?? this.optimiste?.temoin;
  }

  /** Ce qu'il faut pour réécrire une variable après un échec (« optimiste ») ; annulé après la première requête. */
  private optimiste?: { avant: string; temoin: string; variables: string[] };
  private essai?: string;
  private dansEssai = false;
  private compteurs = { chargeurs: 0, essais: 0, optimistes: 0, signatures: 0 };

  /** La variable d'une réponse : une réponse lente ne remplace pas une plus récente, dans un événement. */
  /**
   * « La dernière requête gagne » : pour une même variable, seule la dernière demande partie écrit la valeur et son état ; une
   * réponse dépassée est ignorée, même quand le composant qui l'a demandée n'est plus à l'écran. La clé est la boîte de la
   * variable : la même pour une variable partagée, une par exemplaire pour celle d'un composant.
   */
  private derniere(e: Ecrivain, variable: string): string {
    const n = ++this.dernieres;
    e.ligne(`const $derniere${n} = derniereRequete(${this.hors().has(variable) ? chaine(variable) : nomJs(variable)});`);
    return `$derniere${n}`;
  }

  private reponse(e: Ecrivain, variable: string, appel: string, derniere = this.derniere(e, variable)): void {
    const n = this.dernieres;
    e.ligne(`const $reponse${n} = ${appel};`);
    // Dans un événement, une réponse dépassée arrête la suite ; ailleurs, elle n'écrit simplement rien.
    if (this.dansEvenement) {
      e.ligne(`if (!${derniere}()) return;`);
      e.ligne(`${this.lu(variable)} = $reponse${n};`);
    } else e.ligne(`if (${derniere}()) ${this.lu(variable)} = $reponse${n};`);
  }

  /** « … et recevoir chaque evenement : » : le bloc se joue à chaque fiche ; la page ferme la réponse en partant. */
  private recevoirChaque(e: Ecrivain, a: Extract<Action, { type: 'requete' }>, nom: string, corps: Action[], locales: Set<string>, modif: Set<string>): void {
    const x = (v: Valeur) => expressionJs(v, this.contexte);
    const suivi = this.suivreEnvoi(e);
    const filtres = (a.filtrant ?? []).map((f) => `${chaine(f.cle)}: ${x(f.valeur)}`);
    e.bloc(`await serveur.recevoir(${adresseJs(a, x, chaine)}, ${this.donnees(a.donnees, a.cles, false)}, async (${nomJs(nom)}) => {`, () => {
      const { optimiste, reste, arret } = this;
      Object.assign(this, { optimiste: undefined, reste: false, arret: 'return;' });
      this.avecHors([nom], () => this.ecrireActions(e, corps, new Set([...locales, nom]), modif));
      // Allé jusqu'au bout : la fiche suivante se lit.
      e.ligne('return true;');
      Object.assign(this, { optimiste, reste, arret });
    }, `}, { source: ${chaine(a.source ?? '')}, page: $suites${filtres.length ? `, filtres: { ${filtres.join(', ')} }` : ''}${suivi ? `, temoin: ${suivi}` : ''} });`);
    this.apresAppel(e, true, suivi);
  }

  private estPartagee(nom: string): boolean {
    return !this.ecran.etat.some((v) => v.nom === nom) && this.site.partages.some((p) => p.nom === nom);
  }

  /** Où se range la relecture d'une variable : la page, ou toute l'application pour une variable partagée (« recharger »). */
  private relances(nom: string): string {
    return this.estPartagee(nom) ? 'relancesPartagees' : 'relances';
  }

  /** Après un appel au serveur : un échec arrête « essayer » ; un envoi refusé, la suite de l'événement. */
  private apresAppel(e: Ecrivain, envoi: boolean, suivi?: string): void {
    const opt = this.optimiste;
    // « optimiste » dans « essayer » : l'écran revient en arrière avant que « si erreur » ne parle.
    if (this.essai && opt) e.bloc(`if (${this.essai}.refuse) {`, () => { for (const nom of opt.variables) e.ligne(`${this.lu(nom)} = ${opt.avant}.${camel(nom)};`); });
    if (this.essai) e.ligne(`if (${this.essai}.refuse) return ${this.essai}.raison;`);
    else if (suivi && !opt) e.ligne(`if (${suivi}.refuse) ${this.arret}`);
    if (opt && !this.essai) {
      e.bloc(`if (${opt.temoin}.refuse) {`, () => {
        for (const nom of opt.variables) e.ligne(`${this.lu(nom)} = ${opt.avant}.${camel(nom)};`);
        e.ligne(`afficherMessage("L'action n'a pas été prise en compte : on a remis les choses comme avant.", 'erreur');`);
        e.ligne('return;');
      });
    }
    this.optimiste = undefined;
  }

  /**
   * « parler a agent "coach" … » vers un agent de l'appareil : chaque outil, déplié dans la page, devient une
   * fonction que la boucle appelle avec des arguments déjà vérifiés contre le schéma ; ses paramètres sont ses premières
   * variables locales. Une fonction qui « rend » une valeur la rend au modèle.
   */
  private parlerAgentAppareil(e: Ecrivain, action: Extract<Action, { type: 'parlerAgent' }>, locales: Set<string>, modif: Set<string>): void {
    const x = (v: Valeur) => expressionJs(v, this.contexte);
    e.bloc('{', () => {
      e.bloc('const outilsAgent = {', () => {
        for (const outil of action.outils ?? []) {
          e.bloc(`${JSON.stringify(outil.nom)}: async (argumentsOutil) => {`, () => {
            const dedans = new Set(locales);
            for (const p of outil.parametres) {
              const lu = `argumentsOutil[${JSON.stringify(p.cle)}]`;
              const valeur = p.typeValeur.genre === 'nombre' ? `Number(${lu})` : p.typeValeur.genre === 'booleen' ? `${lu} === true` : `String(${lu} ?? '')`;
              e.ligne(`let ${nomJs(p.nom)} = ${valeur};`);
              dedans.add(p.nom);
              this.hors().add(p.nom);
              this.contexte.types.set(p.nom, p.typeValeur);
            }
            this.aPart(() => this.ecrireActions(e, outil.corps, dedans, new Set([...modif, ...modifiees(outil.corps)])));
            if (!outil.rend) e.ligne('return undefined;');
          }, '},');
        }
      }, '};');
      e.ligne(`if (!(await parlerAgentAppareil(${chaine(action.agent)}, String(${x(action.message)}), (texte) => { ${this.lu(action.variable)} = texte; }, outilsAgent, ${this.dansEssai}))) return;`);
    }, '}');
  }

  /** « relire la page » : le chargement s'inscrit pour se refaire ; refait, il arrête ses minuteries d'avant. */
  private chargementQuiSeRefait(corps: Ecrivain, debut: string, fin: string): void {
    if (!this.moteur.seRelit) { corps.bloc(debut, () => this.avecHors([], () => this.ecrireChargements(corps)), fin); return; }
    const dedans = new Ecrivain();
    this.avecHors([], () => this.ecrireChargements(dedans));
    const ecrit = dedans.texte(), texte = ecrit.replace(/\bplanifier\(/g, 'planifierAuDepart('), minuteries = texte !== ecrit;
    if (minuteries) corps.ligne('const planifierAuDepart = minuteriesDuChargement();');
    corps.bloc(debut, () => {
      if (minuteries) corps.ligne('planifierAuDepart.arreter();');
      for (const l of texte.trimEnd().split('\n')) corps.ligne(l);
    }, fin);
    corps.ligne('seRelire(auChargement);');
  }

  protected override ecrireChargements(e: Ecrivain): void {
    this.auChargement = true;
    try { super.ecrireChargements(e); } finally { this.auChargement = false; }
  }

  /** Un envoi gardé sans réseau : la suite continue ; refusé par le serveur, elle s'arrête. */
  private horsLigne(e: Ecrivain, appel: string): void {
    if (this.dansEssai) e.ligne(`await appareil.envoyerHorsLigne(${appel}${appel.startsWith("'DELETE'") ? ', undefined' : ''}, true);`);
    else if (this.reste) e.ligne(`if (!(await appareil.envoyerHorsLigne(${appel}))) ${this.arret}`);
    else e.ligne(`await appareil.envoyerHorsLigne(${appel});`);
  }

  /** Les photos de l'écran de cette page (« photoEcran ») : ce que chaque envoi « hors ligne » compare. */
  private readonly photos = new Map<number, { nom: string; repere: string; forme: unknown }[]>();

  /** « … hors ligne » vers une source : gardé avec ce qu'il a changé à l'écran, puis envoyé. */
  private plusTard(e: Ecrivain, action: { source?: string; photo?: number }, methode: string, champs: string[]): void {
    const photo = action.photo === undefined ? [] : this.photos.get(action.photo) ?? [];
    const ecran = photo.map((v) => `[${JSON.stringify(v.forme)}, ${chaine(v.repere)}, $ecran${action.photo}[${chaine(v.repere)}], ${this.lu(v.nom)}]`);
    const appel = `await envoyerPlusTard({ source: ${chaine(action.source!)}, methode: ${chaine(methode)}, ${[...champs, ...(ecran.length ? [`ecran: [${ecran.join(', ')}]`] : []), ...(this.dansEssai ? ['lever: true'] : [])].join(', ')} })`;
    if (!this.dansEssai && this.reste) e.ligne(`if (!(${appel})) ${this.arret}`);
    else e.ligne(`${appel};`);
  }

  /** Les actions propres au moteur : rend vrai si l'action est écrite ici. */
  protected actionEnPlus(e: Ecrivain, action: Action, locales: Set<string>, modif: Set<string>): boolean {
    const x = (v: Valeur) => expressionJs(v, this.contexte);
    const lit = (v: Valeur) => `String(${x(v)})`;
    switch (action.type) {
      case 'recommencerSimulation':
        e.ligne(`void recommencerSimulationHumalis(${chaine(action.monde)});`);
        return true;
      case 'optimiste': {
        const n = ++this.compteurs.optimistes;
        const avant = `$avant${n}`;
        const temoin = `$optimiste${n}`;
        e.ligne(`const ${avant} = structuredClone({ ${action.variables.map((nom) => `${camel(nom)}: ${this.lu(nom)}`).join(', ')} });`);
        this.ecrireActions(e, action.corps, locales, modif);
        if (!this.essai) e.ligne(`const ${temoin} = {};`);
        this.optimiste = { avant, temoin, variables: action.variables };
        return true;
      }
      case 'photoEcran': {
        this.photos.set(action.numero, [...new Map([...(this.photos.get(action.numero) ?? []), ...action.variables].map((v) => [v.repere, v])).values()]);
        const neuves = `{ ${action.variables.map((v) => `${chaine(v.repere)}: ${this.lu(v.nom)}`).join(', ')} }`;
        e.ligne(action.encore ? `$ecran${action.numero} = photoEcran($ecran${action.numero}, ${neuves});` : `let $ecran${action.numero} = photoEcran({}, ${neuves});`);
        return true;
      }
      case 'requete': {
        if (action.corps) {
          this.recevoirChaque(e, action, action.recu!.nom, action.corps, locales, modif);
          return true;
        }
        if (action.enAttente && action.source !== undefined) {
          this.plusTard(e, action, 'POST', [`adresse: ${adresseJs(action, x, chaine)}`, `corps: ${this.donnees(action.donnees, action.cles, false)}`]);
          return true;
        }
        if (action.enAttente) {
          this.horsLigne(e, `'POST', ${chaine(action.adresse)}, ${this.donnees(action.donnees, action.cles, action.source === undefined)}`);
          return true;
        }
        // « calcul … = photos dont produit est egal a id » : seulement les photos de ce produit.
        const filtre = action.mode === 'lire' && action.source === undefined && action.resultat !== undefined ? lecturesDuChargement(this.ecran).find((l) => l.variable === action.resultat)?.filtre : undefined;
        // « par 20 » : le morceau demandé, dans l'adresse.
        const morceau = action.source === undefined && action.filtrant?.length ? adresseAvecParametres(action.adresse, action.filtrant, x) : undefined;
        const args = [morceau ?? (filtre ? `\`${action.adresse}?${encodeURIComponent(filtre.champ)}=\${encodeURIComponent(${this.lu(filtre.parametre)})}\`` : adresseJs(action, x, chaine))];
        if (action.mode === 'envoyer') args.push(this.donnees(action.donnees, action.cles, action.source === undefined));
        if (action.mode === 'lireUn') args.push(x(action.donnees[0]));
        if (action.resultat !== undefined) args.push(this.lu(action.resultat));
        const options: string[] = [];
        const suivie = action.resultat !== undefined && (this.ecran.etatsRequetes?.includes(action.resultat) ?? false);
        const lecture = (action.source !== undefined && action.mode !== 'envoyer') || action.direct === true;
        if (action.source !== undefined) {
          const filtres = (action.filtrant ?? []).map((f) => `${/^[A-Za-z_]\w*$/.test(f.cle) ? f.cle : chaine(f.cle)}: ${x(f.valeur)}`);
          const n = this.compteurs.chargeurs + 1;
          options.push(
            `source: ${chaine(action.source)}`,
            ...(filtres.length > 0 ? [`filtres: { ${filtres.join(', ')} }`] : []),
            ...(action.dans !== undefined ? [`dans: ${chaine(action.dans)}`] : []),
            ...(action.rend !== undefined ? [`rend: ${chaine(action.rend)}`] : []),
            ...(lecture && action.resultat !== undefined ? ['contourner', `relancer: () => $charger${n}(true)`] : []),
            ...(action.pose ? [`pose: { forme: ${JSON.stringify(action.pose.forme)}, variables: [${action.pose.variables.map((v) => `[${chaine(v.repere)}, ${JSON.stringify(v.chemin)}]`).join(', ')}] }`] : []),
            ...(suivie ? [`suivi: (etat) => { if ($derniere${this.dernieres + 1}()) ${camel(action.resultat!)}Req.v = etat; }`, 'silencieux: true'] : []),
            // À l'ouverture : la dernière réponse connue s'affiche tout de suite, la nouvelle la remplace.
            ...(this.auChargement && lecture && action.resultat !== undefined && action.rend === undefined ? [`deja: (connue) => { if ($derniere${this.dernieres + 1}()) ${this.lu(action.resultat)} = connue; }`] : []),
          );
        }
        // Vers une route « avec verification humaine » : le jeton du contrôle part dans l'en-tête que lit le serveur.
        if (action.verificationHumaine && action.source === undefined && action.mode === 'envoyer') {
          options.push("entetes: { 'x-human-token': jetonVerificationHumaine() }");
        }
        const suivi = action.mode === 'envoyer' ? this.suivreEnvoi(e) : this.temoin;
        if (suivi) options.push(`temoin: ${suivi}`);
        if (options.length > 0) args.push(...(action.resultat === undefined ? ['undefined'] : []), `{ ${options.join(', ')} }`);
        if (action.resultat !== undefined) {
          const appel = `await serveur.${action.mode}(${args.join(', ')})`;
          if (lecture) {
            const n = ++this.compteurs.chargeurs;
            e.bloc(`const $charger${n} = async (contourner = false) => {`, () => {
              const derniere = this.derniere(e, action.resultat!);
              e.ligne(`const $reponse${this.dernieres} = ${appel};`);
              e.ligne(`if (!${derniere}()) return;`);
              e.ligne(`${this.lu(action.resultat!)} = $reponse${this.dernieres};`);
              if (action.suite) this.ecrireActions(e, action.suite, locales, modif);
            }, '};');
            if (suivie) e.ligne(`${this.relances(action.resultat)}.${camel(action.resultat)} = $charger${n};`);
            if ((action.pose || (action.garde && action.source !== undefined)) && this.auChargement && !this.chargementRelisible) e.ligne(`relireApresRefus(() => $charger${n}());`);
            e.ligne(`await $charger${n}();`);
            if (action.direct) e.ligne(`enDirect(${chaine(action.adresse)}, () => $charger${n}(true));`);
          } else this.reponse(e, action.resultat, appel);
        } else e.ligne(`await serveur.${action.mode}(${args.join(', ')});`);
        this.apresAppel(e, action.mode === 'envoyer', suivi);
        return true;
      }
      case 'suppression':
      case 'modification':
      case 'telechargementBon': {
        if (action.type !== 'telechargementBon' && action.enAttente && action.source !== undefined) {
          const envoyes = action.type === 'modification' ? action.changements : action.confirmations;
          this.plusTard(e, action, action.type === 'suppression' ? 'DELETE' : action.remplacement ? 'PUT' : 'PATCH', [
            `adresse: ${adresseJs(action, x, chaine)}`,
            ...(action.seul ? [] : [`id: ${x(action.objet)}.id`]),
            ...(envoyes ? [`corps: { ${envoyes.map((c) => `${chaine(c.champ)}: ${x(c.valeur)}`).join(', ')} }`] : []),
          ]);
          return true;
        }
        if (action.type !== 'telechargementBon' && action.enAttente) {
          const fiche = `${chaine(action.adresse + '/')} + encodeURIComponent(String(${x(action.objet)}.id))`;
          this.horsLigne(e, action.type === 'suppression' ? `'DELETE', ${fiche}` : `'PATCH', ${fiche}, { ${action.changements.map((c) => `${camel(c.champ)}: ${x(c.valeur)}`).join(', ')} }`);
          return true;
        }
        const suivi = this.suivreEnvoi(e);
        const reglages = [
          ...(action.type !== 'telechargementBon' && action.source !== undefined ? [`source: ${chaine(action.source)}`, ...(action.type === 'modification' && action.remplacement ? ['remplacement: true'] : []), ...(action.seul ? ['seul: true'] : [])] : []),
          ...(suivi ? [`temoin: ${suivi}`] : []),
        ];
        const options = reglages.length > 0 ? `, { ${reglages.join(', ')} }` : '';
        const appel =
          action.type === 'telechargementBon'
            ? `await serveur.telecharger(${chaine(action.adresse)}, ${x(action.objet)}.id${options});`
            : action.type === 'suppression'
              ? `await serveur.supprimer(${adresseJs(action, x, chaine)}, ${action.seul ? 'null' : `${x(action.objet)}.id`}${options}${action.confirmations ? `, { ${action.confirmations.map((c) => `${chaine(c.champ)}: ${x(c.valeur)}`).join(', ')} }` : ''});`
              : `await serveur.modifier(${adresseJs(action, x, chaine)}, ${action.seul ? 'null' : `${x(action.objet)}.id`}, { ${action.changements.map((c) => `${action.source === undefined ? camel(c.champ) : chaine(c.champ)}: ${x(c.valeur)}`).join(', ')} }${options});`;
        const facultatif = action.type === 'telechargementBon' && action.objet.type === 'variable' && this.contexte.facultatives?.has(action.objet.nom);
        if (facultatif) e.bloc(`if (${x(action.objet)} !== null) {`, () => e.ligne(appel));
        else e.ligne(appel);
        this.apresAppel(e, true, suivi);
        return true;
      }
      case 'telechargementSource': {
        const suivi = this.suivreEnvoi(e);
        e.ligne(`await serveur.telechargerDeLaSource(${adresseJs(action, x, chaine)}, ${x(action.fichier)}, { source: ${chaine(action.source)}${suivi ? `, temoin: ${suivi}` : ''} });`);
        this.apresAppel(e, true, suivi);
        return true;
      }
      case 'relirePage':
        e.ligne(`${this.moteur.demandeDuNeuf ? 'demanderDuNeuf(); ' : ''}await relireLaPage();`);
        return true;
      case 'recharger':
        e.ligne(`await ${this.relances(action.variable)}.${camel(action.variable)}?.();`);
        return true;
      case 'envoiFichier': {
        const suivie = action.resultat !== undefined && (this.ecran.etatsRequetes?.includes(action.resultat) ?? false);
        const suivi = this.suivreEnvoi(e);
        const options = [
          ...(action.source ? [`source: ${chaine(action.source)}`, ...(action.resultat !== undefined ? ['attendue: true'] : [])] : []),
          action.corpsBrut ? 'corpsBrut: true' : `champ: ${chaine(action.champ)}`,
          // La route modifie : PATCH, ou PUT « par remplacement ».
          ...(action.methode ? [`methode: ${chaine(action.methode)}`] : []),
          // Le serveur du projet : les autres champs de la fiche partent dans le même formulaire.
          ...(action.champs?.length ? [`champs: { ${action.champs.map((c) => `${chaine(c.champ)}: ${x(c.valeur)}`).join(', ')} }`] : []),
          ...(action.suivi !== undefined ? [`progression: (valeur) => { ${this.lu(action.suivi)} = valeur; }`] : []),
          ...(suivie ? [`suivi: (etat) => { ${camel(action.resultat!)}Req.v = etat; }`, 'silencieux: true'] : this.essai ? [] : ['message: afficherMessage']),
          ...(suivi ? [`temoin: ${suivi}`] : []),
        ];
        const appel = `await televerser(${this.lu(action.variable)}, ${adresseJs(action, x, chaine)}, { ${options.join(', ')} }, ${action.resultat !== undefined ? this.lu(action.resultat) : 'null'})`;
        if (action.resultat !== undefined) {
          // Comme une autre réponse : celle d'une session finie, ou d'un envoi dépassé, ne s'écrit pas.
          const derniere = this.derniere(e, action.resultat);
          const recue = derniere.replace('$derniere', '$recue');
          e.ligne(`const ${recue} = ${appel};`);
          e.ligne(`if (!${derniere}()) return;`);
          e.ligne(`${this.lu(action.resultat)} = ${recue};`);
        } else e.ligne(`${appel};`);
        this.apresAppel(e, true, suivi);
        return true;
      }
      case 'connexion': {
        const champ = action.motDePasse.type === 'champ' ? this.contexte.champs.get(action.motDePasse.id) : undefined;
        let motDePasse = x(action.motDePasse);
        if (champ) {
          e.ligne(`const motDePasseSaisi = ${champ};`);
          e.ligne(`${champ} = '';`);
          motDePasse = 'motDePasseSaisi';
        }
        e.ligne(`if (!(await utilisateur.seConnecter(${x(action.email)}, ${motDePasse}${this.dansEssai ? ', true' : ''}))) return;`);
        return true;
      }
      case 'compteSecurise': {
        const methode = action.quoi === 'connexionCle' ? 'seConnecterParCle' : action.quoi === 'ajoutCle' ? 'ajouterCle' : 'activerDoubleAuthentification';
        e.ligne(`if (!(await utilisateur.${methode}(${this.dansEssai ? 'true' : ''}))) return;`);
        return true;
      }
      case 'signatureDefi': {
        const n = ++this.compteurs.signatures;
        e.ligne(`const $signee${n} = await utilisateur.signerDefi(${x(action.options)}${this.dansEssai ? ', true' : ''});`);
        if (!this.dansEssai) e.ligne(`if ($signee${n} === false) return;`);
        e.ligne(`${this.lu(action.resultat)} = $signee${n};`);
        return true;
      }
      case 'retraitJetons': {
        const lue = this.lu(action.nom);
        e.ligne(`if (${lue} && typeof ${lue} === 'object') { const { token: $t, refreshToken: $r, refreshtoken: $s, ...reste } = ${lue}; ${lue} = reste; }`);
        return true;
      }
      case 'ouvertureSession':
        e.ligne(`if (!(await utilisateur.ouvrirSession(${expressionJs(action.reponse, this.contexte)}?.token${this.dansEssai ? ', true' : ''}))) return;`);
        return true;
      case 'connexionGoogle':
      case 'connexionApple': {
        const methode = action.type === 'connexionGoogle' ? 'seConnecterAvecGoogle' : 'seConnecterAvecApple';
        // « par "auth/externe" de la source "…" » : les routes d'une API existante, et le code d'une invitation.
        const externe = action.externe ? `${this.dansEssai ? 'true' : 'false'}, { prefixe: ${chaine(action.externe.prefixe)}${action.externe.code ? `, code: ${x(action.externe.code)}` : ''} }` : this.dansEssai ? 'true' : '';
        e.ligne(`if (!(await utilisateur.${methode}(${externe}))) return;`);
        return true;
      }
      case 'changementMotDePasse':
        e.ligne(`if (!(await utilisateur.changerMotDePasse(${lit(action.actuel)}, ${lit(action.nouveau)}${this.dansEssai ? ', true' : ''}))) return;`);
        return true;
      case 'invitation':
        e.ligne(`if (!(await utilisateur.inviter(${lit(action.email)}, '${action.role}'${action.groupe || action.champs ? `, ${this.dansEssai}, ${action.groupe ? `{ ${JSON.stringify(camel(action.groupe.champ))}: String(${x(action.groupe.valeur)}) }` : 'undefined'}${action.champs ? `, { ${action.champs.map((c) => `${JSON.stringify(camel(c.champ))}: ${x(c.valeur)}`).join(', ')} }` : ''}` : this.dansEssai ? ', true' : ''}))) return;`);
        return true;
      case 'paiement':
        e.ligne(`if (!(await utilisateur.payer(${chaine(action.adresse)}, ${x(action.objet)}.id, ${this.dansEssai}))) return;`);
        return true;
      case 'enregistrerAudio':
      case 'enregistrerVideo':
        e.bloc('{', () => {
          if (action.sansFenetre) e.ligne('const resultatAppareil = await enregistrerSansFenetre();');
          else e.ligne('const resultatAppareil = await appareil.enregistrerMedia(' + JSON.stringify(action.type === 'enregistrerAudio' ? 'audio' : 'video') + ');');
          e.ligne(`if (resultatAppareil) ${this.lu(action.variable)} = resultatAppareil;`);
        }, '}');
        return true;
      case 'recadrerPhoto':
        e.bloc('{', () => {
          e.ligne(`const resultatAppareil = await appareil.recadrerPhoto(${this.lu(action.variable)});`);
          e.ligne(`if (resultatAppareil) ${this.lu(action.variable)} = resultatAppareil;`);
        }, '}');
        return true;
      case 'fichierColle':
        e.ligne(`${this.lu(action.variable)} = fichierColle();`);
        return true;
      case 'prisePhoto':
        e.bloc('{', () => {
          e.ligne('const $resultat = await appareil.prendrePhoto();');
          e.ligne(`if ($resultat) ${this.lu(action.variable)} = $resultat;`);
        }, '}');
        return true;
      case 'scanCode':
        e.bloc('{', () => {
          e.ligne('const $resultat = await appareil.scannerCode();');
          e.ligne(`if ($resultat !== null) ${this.lu(action.variable)} = $resultat;`);
        }, '}');
        return true;
      case 'localisation':
        e.bloc('{', () => {
          e.ligne('const $resultat = await appareil.position();');
          e.ligne(`if ($resultat) ${this.lu(action.variable)} = $resultat;`);
        }, '}');
        return true;
      case 'gesteReunion':
        e.ligne(action.valeur ? `await reunion.rejoindre(${x(action.valeur)});` : `await reunion.${action.geste}();`);
        return true;
      case 'voix':
        if (action.operation === 'parler') this.besoins.serveur = true;
        if (action.operation === 'dicter') {
          const cible = action.champ !== undefined ? this.contexte.champs.get(action.champ)! : this.lu(action.variable!);
          const langue = action.suitLaLangue ? 'langue()' : chaine(action.langue);
          e.ligne(`if (!(await dicter(() => ${cible}, ($dit) => { ${cible} = $dit; }, { langue: ${langue}${action.enLigne ? ', enLigne: true' : ''}${action.apresConversation ? ', occupe: conversationOuverte' : ''} }${this.dansEssai ? ', true' : ''}))) return;`);
          return true;
        }
        e.ligne(actionVoixJs(action, x, (a) => adresseJs(a, x, chaine), (nom) => this.lu(nom)));
        return true;
      case 'impression':
        e.ligne('window.print();');
        return true;
      case 'vibration':
        e.ligne('appareil.vibrer();');
        return true;
      case 'nombreIcone':
        e.ligne(`appareil.nombreSurIcone(${x(action.valeur)});`);
        return true;
      case 'son':
        if (action.valeur && this.moteur.sonsSuivis) {
          e.ligne(`jouerSonSuivi(${x(action.valeur)}${action.volume ? `, ${x(action.volume)}` : ''});`);
        } else if (action.valeur) {
          e.ligne(`((u, v) => { if (!u) return; const a = new Audio(String(u)); if (v !== undefined) a.volume = Number(v); void a.play().catch(() => {}); })(${x(action.valeur)}, ${action.volume ? x(action.volume) : 'undefined'});`);
        } else {
          e.ligne(sonJs(action, x));
        }
        return true;
      case 'physique':
        e.ligne(physiqueJs(action, x));
        return true;
      case 'jouerSequence':
        e.ligne(`jouerSequenceHumalis(${chaine(action.nom)});`);
        return true;
      case 'verificationIdentite':
        e.bloc('if (await appareil.verifierIdentite()) {', () => this.ecrireActions(e, action.alors, locales, modif), action.sinon.length > 0 ? '} else {' : '}');
        if (action.sinon.length > 0) e.bloc('', () => this.ecrireActions(e, action.sinon, locales, modif), '}');
        return true;
      case 'demandeIa': {
        // Une question avec une valeur insérée ({message}) part en morceaux, même sans outil : la valeur est lue comme une
        // donnée par le serveur (encadrer partout).
        const avecValeurs = action.question.type === 'texte' && !action.question.versions && action.question.parties.some((p) => 'variable' in p);
        const morceaux = avecValeurs && action.question.type === 'texte'
          ? `[${action.question.parties.map((p) => ('variable' in p ? `{ d: ${lit({ type: 'texte', parties: [p] })} }` : `{ t: ${JSON.stringify(p.texte)} }`)).join(', ')}]`
          : lit(action.question);
        if (action.appareil) {
          const opts = action.comme !== undefined ? `, { comme: ${JSON.stringify(action.comme)} }` : '';
          e.ligne(`if (!(await demanderIaAppareil(${JSON.stringify(action.ia ?? '')}, ${morceaux}, (valeur) => { ${this.lu(action.variable)} = valeur; }, ${this.dansEssai}${opts}))) return;`);
          return true;
        }
        if (action.comme === undefined && !action.image && !avecValeurs) {
          e.ligne(`if (!(await utilisateur.demanderIa(${lit(action.question)}, (texte) => { ${this.lu(action.variable)} = texte; }, ${this.dansEssai}${action.ia !== undefined ? `, ${JSON.stringify(action.ia)}` : ''}))) return;`);
          return true;
        }
        // Les outils IA : les valeurs insérées partent à part ({ d }), lues comme des données par le serveur.
        e.bloc('{', () => {
          if (action.image) {
            e.ligne(`const imageIa = await utilisateur.imageEnvoyee(${x(action.image)}, ${this.dansEssai});`);
            e.ligne('if (imageIa === null) return;');
          }
          const corps = `{ question: ${morceaux}${action.ia !== undefined ? `, ia: ${JSON.stringify(action.ia)}` : ''}${action.comme !== undefined ? `, comme: ${JSON.stringify(action.comme)}` : ''}${action.image ? ', image: imageIa' : ''} }`;
          e.ligne(`if (!(await utilisateur.demanderIaAvec(${corps}, (valeur) => { ${this.lu(action.variable)} = valeur; }, ${this.dansEssai}))) return;`);
        }, '}');
        return true;
      }
      case 'classerIa':
        e.ligne(`if (!(await utilisateur.demanderIaAvec({ classer: ${lit(action.valeur)}, parmi: ${action.parmi} }, (valeur) => { ${this.lu(action.variable)} = valeur; }, ${this.dansEssai}))) return;`);
        return true;
      case 'transcription':
        e.ligne(`if (!(await transcrireAudio(${x(action.audio)}, (texte) => { ${this.lu(action.variable)} = texte; }, ${this.dansEssai}))) return;`);
        return true;
      case 'lectureVoix':
        e.ligne(`await lireAVoixHaute(${lit(action.texte)});`);
        return true;
      case 'etalonnerCamera': {
        const appel = `visionEtalonnerHumalis(${x(action.images)}, ${x(action.colonnes)}, ${x(action.lignes)}, ${x(action.tailleCase)})`;
        const estEtat = this.ecran.etat.some((v) => v.nom === action.variable) || this.site.partages.some((p) => p.nom === action.variable);
        if (estEtat || locales.has(action.variable)) {
          e.ligne(`${this.lu(action.variable)} = ${appel};`);
        } else {
          this.hors().add(action.variable);
          locales.add(action.variable);
          e.ligne(`let ${nomJs(action.variable)} = ${appel};`);
        }
        return true;
      }
      case 'parlerAgent':
        if (action.appareil) {
          this.parlerAgentAppareil(e, action, locales, modif);
          return true;
        }
        e.ligne(`if (!(await utilisateur.parlerAgent(${chaine(action.route)}, ${chaine(action.agent)}, ${lit(action.message)}, (texte) => { ${this.lu(action.variable)} = texte; }, ${this.dansEssai}))) return;`);
        return true;
      case 'activationNotifications':
        e.ligne(`if (!(await utilisateur.activerNotifications(${this.dansEssai}))) return;`);
        return true;
      case 'changementCompte':
        e.ligne(`if (!(await utilisateur.changerCompte(String(${x(action.cible)}?.id ?? ${x(action.cible)}), { ${action.champs.map((c) => `${JSON.stringify(camel(c.champ))}: ${x(c.valeur)}`).join(', ')} }, ${this.dansEssai}))) return;`);
        return true;
      case 'changementRole':
        e.ligne(`if (!(await utilisateur.changerRole(String(${x(action.cible)}?.id ?? ${x(action.cible)}), ${lit(action.role)}, ${this.dansEssai}))) return;`);
        return true;
      case 'demandeLienMotDePasse':
        e.ligne(`if (!(await utilisateur.demanderLienMotDePasse(${lit(action.email)}${this.dansEssai ? ', true' : ''}))) return;`);
        return true;
      case 'choixMotDePasse':
        e.ligne(`if (!(await utilisateur.choisirMotDePasse(${lit(action.nouveau)}${this.dansEssai ? ', true' : ''}))) return;`);
        return true;
      case 'deconnexion':
        e.ligne('await utilisateur.seDeconnecter();');
        return true;
      case 'creationCompte':
        // Refusée (mot de passe faible, adresse mal écrite) : un message s'affiche (ou « si erreur » le reçoit) et la suite ne s'exécute pas.
        e.ligne(`if (!(await utilisateur.creerMonCompte(${lit(action.email)}, ${lit(action.motDePasse)}, ${action.champs?.length ? `{ ${action.champs.map((c) => `${JSON.stringify(camel(c.champ))}: ${x(c.valeur)}`).join(', ')} }` : 'undefined'}${this.dansEssai ? ', true' : ''}))) return;`);
        return true;
      case 'confirmationAdresse':
        e.ligne(`if (!(await utilisateur.confirmerMonAdresse(${this.dansEssai ? 'true' : ''}))) return;`);
        return true;
      case 'suppressionCompte':
        // Refusée (mot de passe faux, dernier admin) : un message s'affiche (ou « si erreur » le reçoit) et la suite ne s'exécute pas.
        e.ligne(`if (!(await utilisateur.supprimerMonCompte(${action.motDePasse ? lit(action.motDePasse) : 'undefined'}${this.dansEssai ? ', true' : ''}))) return;`);
        return true;
      case 'filtre':
        e.ligne(`changerFiltre(${chaine(action.nom)}, ${x(action.valeur)});`);
        return true;
      case 'retour':
        e.ligne(`revenir(${action.vers !== undefined ? chaine(this.fichier(action.vers)) : ''});`);
        return true;
      case 'essayer': {
        // Autour d'un événement qui peut refuser : le refus s'affiche et l'événement s'arrête. Une faute du code produit, elle, sort.
        if (action.implicite) {
          e.bloc('try {', () => this.ecrireActions(e, action.corps, locales, modif), '} catch (erreur) {');
          e.indenter(() => {
            e.ligne("if (erreur?.name !== 'Error') throw erreur;");
            if (action.siErreur.length) {
              e.ligne('const raison = erreur.message;');
              this.avecHors(['raison'], () => this.ecrireActions(e, action.siErreur, new Set([...locales, 'raison']), modif));
            }
            e.ligne(this.arret);
          });
          e.ligne('}');
          return true;
        }
        const n = ++this.compteurs.essais;
        const essai = `$essai${n}`;
        const raison = `$raison${n}`;
        // « erreur.statut » : écrit seulement si « si erreur » le lit.
        const avecStatut = litLeStatut(action.siErreur), statut = `$statut${n}`;
        const lus = avecStatut ? ['raison', STATUT_DE_L_ERREUR] : ['raison'];
        const requetes = JSON.stringify(action.corps).match(/"type":"(requete|suppression|modification|envoiFichier|telechargementSource)"/) !== null;
        // Dans une fonction (code sans « await ») : un « try » ordinaire, où « rendre », « arreter » et
        // « passer au suivant » gardent leur sens ; « si erreur » s'écrit dans le « catch ».
        if (this.dansFonctionGlobale && !requetes) {
          e.bloc('try {', () => {
            const dansAvant = this.dansEssai;
            this.dansEssai = true;
            this.ecrireActions(e, action.corps, locales, modif);
            this.dansEssai = dansAvant;
          }, '} catch (erreur) {');
          e.indenter(() => {
            e.ligne('const raison = erreur instanceof Error ? erreur.message : String(erreur);');
            if (avecStatut) e.ligne(`const ${nomJs(STATUT_DE_L_ERREUR)} = erreur?.statut ?? null;`);
            this.avecHors(lus, () => this.ecrireActions(e, action.siErreur, new Set([...locales, ...lus]), modif));
          });
          e.ligne('}');
          return true;
        }
        if (requetes) {
          // Ce que ses demandes y notent si elles sont refusées ; leur message se tait, « si erreur » parle.
          e.ligne(`const ${essai} = { tait: true };`);
        }
        e.ligne(`let ${raison}${avecStatut ? `, ${statut}` : ''};`);
        e.ligne('try {');
        e.indenter(() => e.bloc(`${raison} = ${contientRequete(action.corps) ? 'await (async ' : '('}() => {`, () => {
          const avant = this.essai;
          const dansAvant = this.dansEssai;
          if (requetes) this.essai = essai;
          this.dansEssai = true;
          this.ecrireActions(e, action.corps, locales, modif);
          this.essai = avant;
          this.dansEssai = dansAvant;
          e.ligne('return undefined;');
        }, '})();'));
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
            this.avecHors(lus, () => this.ecrireActions(e, action.siErreur, new Set([...locales, ...lus]), modif));
          });
        }
        return true;
      }
      default:
        return false;
    }
  }

  // ─── La couche ──────────────────────────────────────────────────────────

  private nomGabarit(contenu: string): string {
    const trouve = this.gabarits.find((g) => g.html === contenu);
    if (trouve) return trouve.nom;
    const nom = `$g${this.prefixe}${this.gabarits.length + 1}`;
    this.gabarits.push({ nom, html: contenu });
    return nom;
  }

  private ecrireEtatMoteur(e: Ecrivain): void {
    const adresse = this.ecran.parametresAdresse ?? [];
    for (const p of adresse) e.ligne(`const ${nomJs(p)} = signal(adresse.parametres[${chaine(camel(p))}] ?? '');`);
    for (const f of this.ecran.filtres ?? []) e.ligne(`const ${nomJs(f.nom)} = filtre(${chaine(f.nom)}, ${f.nombre ? 'true' : 'false'});`);
    for (const etat of this.ecran.etat) {
      const initiale = expressionJs(etat.initiale, this.contexte);
      const cle = `${this.ecran.nom}:${etat.nom}`;
      e.repere(etat.ligne).ligne(`const ${nomJs(etat.nom)} = signal(${this.moteur.donnees?.has(cle) ? `adresse.donnees[${chaine(cle)}] ?? ${initiale}` : initiale});`);
    }
    for (const [id, variable] of this.contexte.champs) {
      if (this.champsDeBoucle.has(id)) continue;
      e.ligne(`const ${variable.replace(/\.v$/, '')} = signal(${this.contexte.sortes?.get(id) === 'case' ? 'false' : "''"});`);
    }
    // « avec valeur … » : la dernière valeur de départ posée dans le champ (l'effet plus bas la pose).
    for (const [id, { suivi }] of this.departs) e.ligne(`let ${suivi} = ${this.contexte.sortes?.get(id) === 'case' ? 'false' : "''"};`);
    const visibles = [...new Set([...this.montres, ...this.caches, ...this.fenetres])];
    if (visibles.length > 0) e.ligne(`const visibilite = signal({ ${visibles.map((id) => `${chaine(id)}: ${!this.montres.has(id) && !this.fenetres.has(id)}`).join(', ')} });`);
    if (this.textesChanges.size > 0) e.ligne('const textes = signal({});');
    const deTableaux = this.calculsDeTableaux();
    const suivies = (this.ecran.etatsRequetes ?? []).filter((nom) => !deTableaux.has(nom));
    // L'état d'une variable partagée est partagé aussi (partages.js) : un composant lit celui de la requête d'un autre.
    for (const nom of suivies) if (!this.estPartagee(nom)) e.ligne(`const ${camel(nom)}Req = signal(REPOS);`);
    if (suivies.length > 0) e.ligne('const relances = {};');
  }

  /**
   * « champ "Nom" avec valeur nom » : tant que la personne n'a rien changé au champ (il contient encore la
   * dernière valeur de départ), il suit cette valeur quand elle change ; ce qu'elle a écrit reste.
   */
  private ecrireDepartsMoteur(e: Ecrivain): void {
    for (const [id, { depart, suivi }] of this.departs) {
      const boite = this.boiteDuChamp(id);
      e.bloc('effet(() => {', () => {
        e.ligne(`const ${depart} = ${this.departEnCode(id)};`);
        e.ligne(`if (${boite}.x === ${suivi}) ${boite}.v = ${depart};`);
        e.ligne(`${suivi} = ${depart};`);
      }, '});');
    }
  }

  /** « calcul proches = les 5 plus proches de … parmi article » : relu par le serveur quand le texte change. */
  private ecrireRecherchesSens(e: Ecrivain): void {
    for (const r of this.ecran.recherchesSens ?? []) {
      e.repere(r.ligne).ligne(`effet(() => serveur.prochesHumalis(${chaine(this.ecran.nom + ':' + r.variable)}, ${chaine(r.adresse.startsWith('/') ? r.adresse : '/api/' + r.adresse)}, ${expressionJs(r.texte, this.contexte)}, ${r.nombre}, (liste) => { ${this.lu(r.variable)} = liste; }));`);
    }
  }

  protected override ecrireCalcul(e: Ecrivain, nom: string, valeur: Valeur): void {
    // Un calcul qui lit un tableau de données attend ses résultats : son état (« bilan est en chargement »,
    // « erreur de bilan ») est dans bilanReq (tableaux.js).
    if (utiliseTableaux(valeur)) {
      e.ligne(`const ${camel(nom)}Req = signal(REPOS_TABLEAU);`);
      e.ligne(`const ${nomJs(nom)} = calculAttenduHumalis(() => ${expressionJs(valeur, this.contexte)}, ${camel(nom)}Req);`);
      return;
    }
    e.ligne(`const ${nomJs(nom)} = calcul(() => ${expressionJs(valeur, this.contexte)});`);
  }

  /** Les calculs de la page qui lisent un tableau : leur état se déclare avec eux (ecrireCalcul). */
  private calculsDeTableaux(): Set<string> {
    return new Set(this.ecran.calculs.filter((c) => utiliseTableaux(c.valeur)).map((c) => c.nom));
  }

  /** Les variables « memorisee » de la page. */
  private ecrireMemoireMoteur(e: Ecrivain): string[] {
    const gardees = this.ecran.etat.filter((etat: Etat) => etat.memorisee || etat.horsLigne);
    // Une page déjà vue s'affiche tout de suite avec sa dernière réponse, puis relit le serveur.
    const lectures = lecturesDuChargement(this.ecran).map((l) => ({
      variable: l.variable,
      code: (this.ecran.parametresAdresse ?? []).concat((this.ecran.filtres ?? []).map((f) => f.nom)).reduce((c, p) => c.replace(new RegExp(`encodeURIComponent\\(${camel(p)}\\)`, 'g'), `encodeURIComponent(${this.lu(p)})`), l.code),
    }));
    if (gardees.length === 0 && lectures.length === 0) return [];
    const cle = (etat: Etat) => chaine(`${etat.horsLigne ? 'humalis-hors-ligne:' : ''}${this.site.cle}:${simplifier(this.ecran.nom)}:${simplifier(etat.nom)}`);
    e.bloc('function relire() {', () => {
      for (const l of lectures) e.ligne(`${this.lu(l.variable)} = lectureGardee(${l.code}, ${nomJs(l.variable)}.x);`);
      // « memorisee en secret » : dans le coffre de l'ordinateur (bureau), jamais dans le stockage du navigateur.
      const secretes = gardees.filter((etat) => etat.memorisee && etat.secret);
      const ordinaires = gardees.filter((etat) => !secretes.includes(etat));
      const horsLigne = ordinaires.filter((etat) => etat.horsLigne && !etat.memorisee);
      for (const etat of ordinaires) e.ligne(`${nomJs(etat.nom)}.v = lireMemoire(${cle(etat)}, ${nomJs(etat.nom)}.x);`);
      for (const etat of ordinaires) e.ligne(`effet(() => garderMemoire(${cle(etat)}, ${nomJs(etat.nom)}.v));`);
      if (horsLigne.length > 0) {
        e.bloc('const oublierHorsLigne = () => {', () => {
          for (const etat of horsLigne) e.ligne(`${nomJs(etat.nom)}.v = ${expressionJs(etat.initiale, this.contexte)};`);
          e.ligne(`const effacer = () => { try { for (const c of [${horsLigne.map((etat) => cle(etat)).join(', ')}]) localStorage.removeItem(c); } catch {} };`);
          // La remise à zéro réveille « garderMemoire », qui réécrirait la clé juste après : on efface aussi derrière lui.
          e.ligne('effacer();');
          e.ligne('queueMicrotask(effacer);');
        }, '};');
        e.ligne("for (const fin of ['humalis:deconnexion', 'humalis:compte-supprime', 'humalis:fin-de-session']) globalThis.addEventListener?.(fin, oublierHorsLigne);");
        e.ligne("nettoyer(() => { for (const fin of ['humalis:deconnexion', 'humalis:compte-supprime', 'humalis:fin-de-session']) globalThis.removeEventListener?.(fin, oublierHorsLigne); });");
      }
      for (const etat of secretes) e.ligne(`memoriserSecret(${cle(etat)}, ${nomJs(etat.nom)});`);
    });
    return ['relire'];
  }

  /** Les valeurs de départ, avec ce que le compilateur a lu sur le serveur. */
  protected override environnement(): Environnement {
    const env = super.environnement();
    for (const e of this.ecran.etat) {
      const cle = `${this.ecran.nom}:${e.nom}`;
      if (this.moteur.donnees?.has(cle)) env.definir(e.nom, this.moteur.donnees.get(cle));
    }
    return env;
  }

  /**
   * « humalis developper » : la couche inscrit ses variables pour
   * l'inspecteur (window.__humalisCouches), et les retire quand on la quitte.
   * Seulement en développement : rien n'est écrit sans les repères, et Vite
   * retire le bloc du site construit (import.meta.env.DEV).
   */
  private ecrireInspection(e: Ecrivain): void {
    if (!this.moteur.reperes) return;
    const noms = [
      ...(this.ecran.parametresAdresse ?? []).map((p) => ({ nom: p, ligne: this.ecran.ligne })),
      ...(this.ecran.filtres ?? []).map((f) => ({ nom: f.nom, ligne: this.ecran.ligne })),
      ...this.ecran.etat.map((v) => ({ nom: v.nom, ligne: v.ligne })),
      ...this.ecran.calculs.map((c) => ({ nom: c.nom, ligne: c.ligne ?? this.ecran.ligne })),
    ];
    if (noms.length === 0) return;
    const variables = noms.map((v) => `${chaine(v.nom)}: { boite: ${nomJs(v.nom)}, lieu: ${chaine(lieuNote(v.ligne))} }`).join(', ');
    e.bloc('if (import.meta.env.DEV) {', () => {
      e.ligne(`const inspection = { page: ${chaine(this.ecran.nom)}, lieu: ${chaine(lieuNote(this.ecran.ligne))}, variables: { ${variables} } };`);
      e.ligne('(window.__humalisCouches ??= new Set()).add(inspection);');
      e.ligne("window.dispatchEvent(new Event('humalis:couches'));");
      e.ligne("nettoyer(() => { window.__humalisCouches.delete(inspection); window.dispatchEvent(new Event('humalis:couches')); });");
    });
  }

  /** Le script de la couche : une fois par écran. */
  scriptCouche(): { script: string; session: boolean; serveur: boolean } {
    const corps = new Ecrivain();
    const options: string[] = [];
    corps.indenter(() => {
      this.ecrireEtatMoteur(corps);
      for (const calcul of this.ecran.calculs) this.ecrireCalcul(corps.repere(calcul.ligne), calcul.nom, calcul.valeur);
      this.ecrireRecherchesSens(corps);
      this.ecrireDepartsMoteur(corps);
      this.ecrireInspection(corps);
      for (const fonction of this.fonctions) this.ecrireFonction(corps, fonction);
      // Une conversation en direct finit avec la page (ou le composant) qui l'a ouverte.
      if (parleEnDirect([this.ecran.vue, this.ecran.gestionnaires])) corps.ligne('finirAvecLaPage();');
      if (enregistreSansFenetre([this.ecran.vue, this.ecran.gestionnaires])) corps.ligne('jeterAvecLaPage();');
      if (dicte([this.ecran.vue, this.ecran.gestionnaires])) corps.ligne('finirLaDicteeAvecLaPage();');
      if (recoitUneSuite([this.ecran.vue, this.ecran.gestionnaires])) corps.ligne('const $suites = suitesDeLaPage();');
      // « a chaque image » : 60 pas par seconde tant que la page est ouverte (humalis/jeux.js).
      const boucle = this.jeu?.boucle;
      if (boucle) corps.ligne(`boucleDeJeu({ pas: ${boucle.fonction}${boucle.tantQue ? `, actif: () => ${conditionJs(boucle.tantQue, this.contexte)}` : ''} });`);
      for (const ecoute of this.ecoutesSalon ?? []) corps.ligne(`salonEcouter(${chaine(ecoute.evenement)}, ${ecoute.fonction});`);
      // « quand la fenetre "…" se ferme » : chaque passage d'ouverte à fermée (son bouton, la croix, Échap, un toucher dehors,
      // « cacher ») ; l'événement part hors de l'effet, qui ne fait que regarder.
      for (const [i, f] of (this.fermetures ?? []).entries()) {
        corps.ligne(`let $ouverte${i + 1} = false;`);
        corps.ligne(`effet(() => { const lue = visibilite.v[${chaine(f.id)}] === true; if ($ouverte${i + 1} && !lue) queueMicrotask(${f.fonction}); $ouverte${i + 1} = lue; });`);
      }
      if (this.chargements.length > 0) {
        const asynchrone = contientRequete(this.chargements) ? 'async ' : '';
        this.chargementQuiSeRefait(corps, `${asynchrone}function auChargement() {`, '}');
        options.push(this.chargementReprenable ? 'auChargement: chargementRepris(auChargement)' : 'auChargement');
        if (this.chargementRelisible) corps.ligne('relireApresRefus(auChargement);');
      }
      if (this.minuteries.length > 0) this.ecrireMinuteries(corps, options);
      if (this.raccourcis.length > 0) {
        corps.bloc('const raccourcis = [', () => this.raccourcis.forEach((r) => corps.ligne(`${r},`)), '];');
        options.push('raccourcis');
      }
      options.push(...this.ecrireMemoireMoteur(corps));
      const arbre = this.groupe(this.ecran.vue, null);
      numeroter(arbre);
      this.liaisons(arbre, corps);
      // La description de la page suit la langue, comme son titre.
      // L'aperçu écrit en plusieurs langues passe avant le premier texte de la page.
      const decrite = this.ecran.apercu?.description;
      const description = decrite?.type === 'texte' && decrite.versions ? decrite : this.site.langues ? premiereValeur('texte', this.ecran.vue, this.site.langues) : undefined;
      const enLangues = description?.type === 'texte' && description.versions ? expressionJs(description, this.contexte) : !this.parametres && this.ecran.vue.length > 0 ? this.moteur.descriptionSite : undefined;
      if (enLangues) corps.ligne(`descriptionDeLaPage(() => ${enLangues});`);
      corps.ligne(`return { ${options.join(', ')} };`);
    });
    const code = this.avecPlanificateur(corps.texte());
    const session = /\butilisateur\.\w+/.test(code);
    return {
      script: `${this.entete(code)}

export default function couche(r, adresse) {
${code}}
`,
      session,
      serveur: this.besoins.serveur,
    };
  }

  /** Une minuterie lancée par un événement appartient à sa couche, ou à son composant. */
  private avecPlanificateur(code: string): string {
    const direct = /\benDirect\(/.test(code) ? '  const enDirect = directDeCouche();\n' : '';
    return direct + (/\bplanifier\(/.test(code) ? `  const planifier = planificateur();\n${code}` : code);
  }

  /** Le HTML de départ de la couche, avec celui de sa sous-couche. */
  htmlDepart(sous?: string): string {
    this.sousPageDepart = sous;
    const depart = this.groupe(this.ecran.vue, this.environnement());
    numeroter(depart);
    return html(depart);
  }

  titres(langue?: string): { titre: string; description: string } {
    return titreEtDescription(this.ecran, this.site.langues, langue);
  }

  /** Le début du fichier : ce qu'il importe, et ses gabarits. */
  private entete(code: string, chemin = '../humalis'): string {
    return `// Produit par Humalis depuis ${enCommentaire(this.source || this.ecran.nom)} : « ${enCommentaire(this.ecran.nom)} ».
${importsDe(code, chemin, this.moteur, this.site.partages.map((p) => nomJs(p.nom)))}
${this.gabarits.map((g) => `const ${g.nom} = /*#__PURE__*/ gabarit(${chaine(g.html)});`).join('\n')}`;
  }

  private ecrireMinuteries(e: Ecrivain, options: string[]): void {
    e.bloc('const minuteries = [', () => {
      for (const m of this.minuteries) {
        e.bloc('{', () => {
          this.dansMinuterie = true;
          e.bloc(`${contientRequete(m.corps) ? 'async ' : ''}faire(${arrete(m.corps) ? 'arreter' : ''}) {`, () => this.ecrireActions(e, m.corps, new Set(), modifiees(m.corps)), '},');
          this.dansMinuterie = false;
          e.ligne(`millisecondes: () => ${expressionJs(m.millisecondes, this.contexte)},`);
          if (m.mode === 'toutes') e.ligne('repete: true,');
          if (m.tantQue) e.ligne(`actif: () => ${conditionJs(m.tantQue, this.contexte)},`);
        }, '},');
      }
    }, '];');
    options.push('minuteries');
  }

  // ─── Un composant écrit en Humalis ──────────────────────────────────────

  /** `export function Carte(r, { titre }) { … }`, et son gabarit. */
  composantMoteur(): { code: string; gabarit: string } {
    const parametres = (this.parametres ?? []).map((p) => nomJs(p.nom)).join(', ');
    const corps = new Ecrivain();
    corps.indenter(() => {
      this.ecrireEtatMoteur(corps);
      for (const calcul of this.ecran.calculs) this.ecrireCalcul(corps.repere(calcul.ligne), calcul.nom, calcul.valeur);
      for (const fonction of this.fonctions) this.ecrireFonction(corps, fonction);
      // Une conversation en direct finit avec la page (ou le composant) qui l'a ouverte.
      if (parleEnDirect([this.ecran.vue, this.ecran.gestionnaires])) corps.ligne('finirAvecLaPage();');
      if (enregistreSansFenetre([this.ecran.vue, this.ecran.gestionnaires])) corps.ligne('jeterAvecLaPage();');
      if (dicte([this.ecran.vue, this.ecran.gestionnaires])) corps.ligne('finirLaDicteeAvecLaPage();');
      if (recoitUneSuite([this.ecran.vue, this.ecran.gestionnaires])) corps.ligne('const $suites = suitesDeLaPage();');
      const options: string[] = [];
      if (this.minuteries.length > 0) this.ecrireMinuteries(corps, options);
      if (options.length > 0) corps.ligne('minuteriesDeCouche(minuteries);');
      if (this.raccourcis.length > 0) corps.bloc('ecouterRaccourcis([', () => this.raccourcis.forEach((r) => corps.ligne(`${r},`)), ']);');
      const memoire = this.ecrireMemoireMoteur(corps);
      const arbre = this.groupe(this.ecran.vue, null);
      numeroter(arbre);
      this.liaisons(arbre, corps);
      // « avec valeur … » : comme dans une page, le champ suit sa valeur de départ tant que la personne n'y a rien écrit.
      this.ecrireDepartsMoteur(corps);
      if (memoire.length > 0) corps.ligne('relire();');
      if (this.chargements.length > 0) {
        if (this.chargementRelisible) {
          this.chargementQuiSeRefait(corps, 'const auChargement = async () => {', '};');
          corps.ligne('relireApresRefus(auChargement);');
          corps.ligne('executer(auChargement);');
        } else if (this.moteur.seRelit) {
          this.chargementQuiSeRefait(corps, 'const auChargement = async () => {', '};');
          corps.ligne(this.chargementReprenable ? 'executer(chargementRepris(auChargement));' : 'executer(auChargement);');
        } else if (this.chargementReprenable) corps.bloc('executer(chargementRepris(async () => {', () => this.avecHors([], () => this.ecrireChargements(corps)), '}));');
        else corps.bloc('executer(async () => {', () => this.avecHors([], () => this.ecrireChargements(corps)), '});');
      }
    });
    const arbre = this.groupe(this.ecran.vue, null);
    numeroter(arbre);
    const nom = pascal(this.ecran.nom);
    return {
      gabarit: html(arbre),
      code: `${this.gabarits.map((g) => `const ${g.nom} = /*#__PURE__*/ gabarit(${chaine(g.html)});`).join('\n')}
export const $g${nom} = /*#__PURE__*/ gabarit(${chaine(html(arbre))});
export function ${nom}(r${parametres ? `, { ${parametres} }` : ''}) {
${this.avecPlanificateur(corps.texte())}}
`,
    };
  }

  /** Le HTML de départ d'un composant, avec ses propriétés. */
  departComposant(proprietes: Map<string, unknown>): string {
    const env = new Environnement(this.contexte.types);
    if (this.site.langues) env.definir('langue', this.site.langues[0].code);
    for (const p of this.site.partages) env.definir(p.nom, evaluer(p.initiale, env));
    for (const p of this.parametres ?? []) env.definir(p.nom, proprietes.get(p.nom));
    for (const e of this.ecran.etat) env.definir(e.nom, evaluer(e.initiale, env));
    for (const c of this.ecran.calculs) env.definirCalcul(c.nom, c.valeur);
    const depart = this.groupe(this.ecran.vue, env);
    numeroter(depart);
    return html(depart);
  }

  /** Une valeur, en JavaScript. */
  expression(valeur: Valeur): string {
    return expressionJs(valeur, this.contexte);
  }

  /** Un fichier fonctions.js ou composants.js : seulement ses imports. */
  importsDuFichier(code: string): string {
    return importsDe(code, '.', this.moteur, this.site.partages.map((p) => nomJs(p.nom)));
  }

  // ─── La vue en arbre ────────────────────────────────────────────────────

  /** « par-dessus la scene » : une case par place écrite, dans l'ordre des neuf places ; l'ordre écrit dans chacune. */
  private parDessusM(entrees: EntreeParDessus[], env: Environnement | null): MElement {
    const places = PLACES_ECRAN.filter((p) => entrees.some((e) => e.place === p));
    return el('div', [['class', 'humalis-par-dessus']], places.map((p) => el('div', [['class', `humalis-place humalis-place-${p}`]], this.groupe(entrees.filter((e) => e.place === p).map((e) => e.noeud), env))));
  }

  private groupe(noeuds: NoeudVue[], env: Environnement | null): M[] {
    const dedans = env?.enfant() ?? null;
    const sortie: M[] = [];
    for (const l of noeuds) {
      if (l.type !== 'locale') continue;
      if (dedans) dedans.definir(l.nom, evaluer(l.valeur, dedans));
      sortie.push({ locale: { nom: nomJs(l.nom), js: `lecture(() => ${expressionJs(l.valeur, this.contexte)})` } });
    }
    for (const n of noeuds) this.noeudM(n, dedans, sortie);
    return sortie;
  }

  /** Les valeurs de départ, ou rien pour un gabarit. */
  private txt(v: Valeur, env: Environnement | null): string {
    return env ? this.texteInitial(v, env) : '';
  }

  private dyn(v: Valeur, env: Environnement | null): { js: string; initial: string } {
    return { js: contenuJs(v, this.contexte), initial: this.txt(v, env) };
  }

  /** Une expression qu'on écrit dans un attribut, avec sa valeur de départ. */
  private attr(v: Valeur, env: Environnement | null): Attr {
    const fixe = texteLitteral(v);
    if (fixe !== undefined) return fixe;
    return { js: expressionJs(v, this.contexte), initial: env ? String(this.initial(v, env) ?? '') : false };
  }

  private enVisibilite(id: string, m: M[], env: Environnement | null, sortie: M[]): void {
    if (!this.montres.has(id) && !this.caches.has(id)) {
      sortie.push(...m);
      return;
    }
    const js = `visibilite.v[${chaine(id)}] ? 0 : -1`;
    if (!env) sortie.push({ si: js, branches: [m] });
    else {
      const visible = !this.montres.has(id);
      sortie.push(visible ? { si: js, choix: 0, branche: m } : { si: js, choix: -1 });
    }
  }

  /** Chaque morceau produit garde la ligne Humalis de son nœud (`l`), pour la carte de sources. */
  private noeudM(noeud: NoeudVue, env: Environnement | null, sortie: M[]): void {
    const debut = sortie.length;
    this.noeudMSansLigne(noeud, env, sortie);
    if (noeud.ligne > 0) for (let i = debut; i < sortie.length; i++) (sortie[i] as { l?: number }).l ??= noeud.ligne;
  }

  private noeudMSansLigne(noeud: NoeudVue, env: Environnement | null, sortie: M[]): void {
    switch (noeud.type) {
      case 'element':
        this.enVisibilite(noeud.id, [this.elementM(noeud, env)], env, sortie);
        break;
      case 'condition': {
        const js = `${conditionJs(noeud.test, this.contexte)} ? 0 : ${noeud.sinon.length > 0 ? 1 : -1}`;
        if (!env) sortie.push({ si: js, branches: [this.groupe(noeud.alors, null), this.groupe(noeud.sinon, null)] });
        // « selon l'experience … » : la variante dépend de la personne, le HTML de départ laisse la place vide ; la page
        // la remplit au démarrage, sans jamais montrer une variante puis l'autre.
        else if (litUneExperience(noeud.test)) sortie.push({ si: js, choix: -1 });
        else {
          const vrai = verifier(noeud.test, env, this.contexte.champs);
          const choix = vrai ? 0 : noeud.sinon.length > 0 ? 1 : -1;
          sortie.push({ si: js, choix, ...(choix >= 0 ? { branche: this.groupe(vrai ? noeud.alors : noeud.sinon, env) } : {}) });
        }
        break;
      }
      case 'repetition': {
        const locaux: M[] = (this.champsParRepetition.get(noeud) ?? []).map((id) => ({
          locale: { nom: this.boiteDuChamp(id), js: `signal(${this.contexte.sortes?.get(id) === 'case' ? 'false' : "''"})` },
        }));
        if (noeud.deplacement && noeud.liste.type === 'variable') {
          const surOrdre = this.ordresDe().get(noeud.liste.nom);
          const lignes: MChaque = { ...this.chaqueM(noeud, (dedans) => [...locaux, el('div', [['role', 'listitem'], ['data-deplacable', 'true']], this.groupe(noeud.corps, dedans))], env), ...(noeud.animation ? { animation: true } : {}) };
          sortie.push(el('div', [['role', 'list'], ['class', 'humalis-liste-deplacable']], [lignes], [`listeDeplacable(@, ${nomJs(noeud.liste.nom)}${surOrdre ? `, ${surOrdre}` : ''});`]));
          break;
        }
        sortie.push({ ...this.chaqueM(noeud, (dedans) => [...locaux, ...this.groupe(noeud.corps, dedans)], env), ...(noeud.animation ? { animation: true } : {}) });
        break;
      }
      case 'widget':
        if (noeud.genre === 'fichier') {
          const f = noeud.fichier!;
          const icone = noeud.reglages.icone ? chercherIcone(noeud.reglages.icone)?.lucide : undefined;
          const reglages = [
            `libelle: () => ${contenuJs(noeud.contenu, this.contexte)}`,
            `boite: ${nomJs(f.variable)}`,
            `familles: ${JSON.stringify(f.familles)}`,
            ...(f.octets !== undefined ? [`maximum: ${f.octets}`] : []),
            ...(f.plusieurs ? ['plusieurs: true'] : []),
            `apercu: ${f.apercu}`,
            ...(icone ? [`iconeHtml: ${chaine(iconeHtml(icone, 'humalis-icone'))}`] : []),
            `classes: ${chaine(['humalis-fichier', ...noeud.options.map((o) => `humalis-${o.nom}-${o.valeur}`), ...noeud.classes].join(' '))}`,
          ];
          sortie.push(el('div', [], [], [`choixFichier(@, { ${reglages.join(', ')} });`]));
          break;
        }
        sortie.push(...this.enfantM(this.avatarCliquable(noeud, arbreWidget(noeud.genre, this.aideMoteur(noeud, env)), env), env));
        break;
      case 'carte': {
        const e = new Ecrivain();
        // Dans la carte, les boucles sont de vraies boucles JavaScript : leurs variables ne sont pas des boîtes.
        const variables = (liste: NoeudVue[]): string[] => liste.flatMap((n) => (n.type === 'repetition' ? [n.variable, ...variables(n.corps)] : n.type === 'condition' ? [...variables(n.alors), ...variables(n.sinon)] : []));
        this.avecHors(variables(noeud.corps), () => this.carteJs(e, noeud));
        const lignes: string[] = [];
        if (env) this.carteHtml(noeud, env, lignes);
        sortie.push({ zone: `[${e.texte().trim().replace(/,$/, '')}]`, initial: lignes.join('') });
        break;
      }
      case 'marqueur':
      case 'locale':
        break;
      case 'fenetre': {
        const fermer = `() => { visibilite.v = { ...visibilite.v, ${chaine(noeud.id)}: false }; }`;
        const texteTraduit = (texte: string, langues?: { code: string; texte: string }[]): M =>
          langues ? { js: messageEnCode(langues, chaine), initial: env ? texte : '' } : { texte };
        const contenu: M[] = [
          el('h2', [['id', `${noeud.id}-titre`]], [texteTraduit(noeud.titre, noeud.titreLangues)]),
          ...(noeud.description !== undefined ? [el('p', [['id', `${noeud.id}-description`]], [texteTraduit(noeud.description, noeud.descriptionLangues)])] : []),
          ...this.groupe(noeud.corps, env),
          el('button', [['type', 'button'], ['class', 'humalis-fenetre-fermer'], ['aria-label', this.messageAttr('Fermer', env)], ['onclick', fermer]], [{ texte: '×' }]),
        ];
        sortie.push(el('dialog', [['data-humalis', noeud.id], ['class', ['humalis-fenetre', ...noeud.classes].join(' ')], ['aria-labelledby', `${noeud.id}-titre`], ['aria-describedby', noeud.description !== undefined ? `${noeud.id}-description` : undefined]], [el('div', [['class', 'humalis-fenetre-contenu']], contenu)], [`fenetre(@, () => visibilite.v[${chaine(noeud.id)}], ${fermer}, ${noeud.obligatoire ? 'true' : 'false'});`]));
        break;
      }
      case 'graphique':
        sortie.push({ zone: `[${appelGraphique(noeud, (v) => expressionJs(v, this.contexte))}]`, initial: env ? htmlGraphique(noeud, (v) => this.initial(v, env), (v) => this.texteInitial(v, env)) : '' });
        break;
      // « tableau bilan par 50 » : le tableau se remplit dans la page (tableaux.js), le temps de son calcul.
      case 'tableauDonnees': {
        // Un calcul de tableau de la page montre aussi son état : « Chargement… », puis son erreur s'il en a une.
        const lu = noeud.tableau.type === 'variable' && this.calculsDeTableaux().has(noeud.tableau.nom) ? `, etat: ${camel(noeud.tableau.nom)}Req` : '';
        sortie.push(el('div', [['class', 'humalis-tableau-donnees']], [], [`tableauDonneesHumalis(@, () => ${expressionJs(noeud.tableau, this.contexte)}, { parPage: ${noeud.parPage}, id: ${chaine(noeud.id)}${lu} });`]));
        break;
      }
      case 'simulation': {
        // La simulation dans la page : un canvas que le moteur 3d redessine, le monde et ses programmes en
        // WebAssembly (humalis/simulation.js).
        const description = `Simulation du monde « ${noeud.monde} »`;
        sortie.push(el('canvas', [['class', 'humalis-scene humalis-simulation'], ['id', noeud.id], ['role', 'img'], ['aria-label', description], ['width', String(noeud.largeur)], ['height', String(noeud.hauteur)]], [{ texte: description }], [`simulationHumalis(@, { id: ${chaine(noeud.id)}, monde: ${chaine(noeud.monde)}, largeur: ${noeud.largeur}, hauteur: ${noeud.hauteur}, description: ${chaine(description)} });`]));
        break;
      }
      case 'scene': {
        // Une scène : un canvas, redessiné par humalis/jeux.js (2d) ou humalis/jeux3d.js (3d, WebGL 2) ; ses boucles
        // et ses variables sont de vraies variables JavaScript.
        let reglages = '';
        const traduire = { x: (v: Valeur) => expressionJs(v, this.contexte), condition: (t: import('../../ri/types.js').Test) => conditionJs(t, this.contexte), nom: nomJs };
        const avecBandeau = Boolean(noeud.bandeauMesures || this.moteur.mesurer);
        const avecMesures = Boolean(avecBandeau || noeud.mesurer);
        const placeMesures = avecBandeau ? placeBandeauMesures((noeud.parDessus ?? []).map((e) => e.place)) : undefined;
        const aJouerSequence = /"type":"jouerSequence"/.test(JSON.stringify(this.ecran.gestionnaires));
        this.avecHors(variablesDesFormes(noeud.corps), () => {
          const sequence = noeud.troisD && this.ecran.sequences?.length
            ? sequencesJs(this.ecran.sequences, traduire, !aJouerSequence)
            : undefined;
          reglages = noeud.troisD
            ? reglagesScene3dJs(noeud, traduire, { boucle: this.jeu?.boucle !== undefined, description: contenuJs(noeud.description, this.contexte), souris: litLaSouris(JSON.stringify(this.ecran.gestionnaires)), ...(avecMesures ? { mesurer: true } : {}), ...(avecBandeau ? { bandeauMesures: true, placeMesures } : {}), ...(sequence ? { sequence } : {}) })
            : reglagesSceneJs(noeud, traduire, { touche: this.jeu?.touches.get(noeud.id), boucle: this.jeu?.boucle !== undefined, description: contenuJs(noeud.description, this.contexte), ...(avecMesures ? { mesurer: true } : {}), ...(avecBandeau ? { bandeauMesures: true, placeMesures } : {}) });
        });
        const description = env ? this.texteInitial(noeud.description, env) : '';
        const toile = el('canvas', [['class', ['humalis-scene', ...noeud.classes].join(' ')], ['id', noeud.id], ['role', 'img'], ['aria-label', description], ['width', String(noeud.largeur)], ['height', String(noeud.hauteur)]], [{ texte: description }], [`${noeud.troisD ? 'scene3dHumalis' : 'sceneHumalis'}(@, { ${reglages} });`]);
        // « par-dessus la scene » et bandeau des mesures : le canevas dans son cadre relatif.
        const enfantsCadre: M[] = [toile, ...(noeud.parDessus?.length ? [this.parDessusM(noeud.parDessus, env)] : [])];
        sortie.push(noeud.parDessus?.length || avecBandeau ? el('div', [['class', 'humalis-scene-cadre']], enfantsCadre) : toile);
        break;
      }
      case 'vueDessus':
        // La case de la vue de dessus : la scène y dessine sa seconde passe ; sa taille est une part de la scène.
        sortie.push(el('div', [
          ['class', 'humalis-vue-dessus'],
          ['data-humalis-dessus', String(noeud.rang)],
          ['role', 'img'],
          ['aria-label', this.messageAttr('Vue de dessus', env)],
          ['style', `width: ${arrondiCss((noeud.largeur / noeud.largeurScene) * 100)}cqw; aspect-ratio: ${noeud.largeur} / ${noeud.hauteur}`],
        ]));
        break;
      case 'forme':
        // Dessinée par sa scène.
        break;
      case 'codeDocumentation': {
        const frappe = attributsFrappe(noeud);
        // Le code est déjà dans la page : le bouton le relit, le script ne le porte pas une seconde fois.
        const copier = `(evenement) => copier(evenement.currentTarget.previousElementSibling.querySelector('code').textContent)`;
        const message = this.messageCopier();
        const texte: M = message.length > 1 ? { js: messageEnCode(message, chaine), initial: env ? message[0].texte : '' } : { texte: message[0].texte };
        sortie.push(el('div', [['class', 'humalis-bloc-code-conteneur']], [
          el('pre', [['class', `humalis-bloc-code${frappe ? ` ${frappe.classe}` : ''}`], ['data-langage', noeud.langage ?? ''], ['data-humalis-frappe', frappe?.frappe], ['data-humalis-frappe-cle', frappe?.cle]], [el('code', [], [{ brut: colorerCodeHumalis(noeud.code, noeud.langage) }])]),
          el('button', [['type', 'button'], ['onclick', copier]], [texte]),
        ]));
        break;
      }
      case 'tableauDocumentation': {
        const cellule = (v: Valeur, tag: string) => el(tag, [], this.contenuM(v, 'texte', env));
        sortie.push(el('div', [['class', 'humalis-tableau-conteneur']], [el('table', [], [
          el('caption', [], this.contenuM(noeud.legende, 'texte', env)),
          el('thead', [], [el('tr', [], noeud.colonnes.map((v) => cellule(v, 'th')))]),
          el('tbody', [], noeud.rangees.map((r) => el('tr', [], r.map((v) => cellule(v, 'td'))))),
        ])]));
        break;
      }
      case 'bloc':
        this.blocM(noeud, env, sortie);
        break;
      case 'formulaire': {
        const soumission = this.formulaires.get(noeud.id)?.soumission ?? '() => {}';
        const f = el('form', [this.repereHtml(noeud.ligne) as [string, Attr | undefined], ['data-humalis', noeud.id], ['class', ['humalis-formulaire', ...(noeud.classes ?? [])].join(' ')], ['novalidate', 'true']], this.groupe(noeud.corps, env), [`soumettre(@, ${soumission});`]);
        this.enVisibilite(noeud.id, [f], env, sortie);
        break;
      }
      case 'composant':
        this.composantM(noeud, env, sortie);
        break;
      case 'sousPage':
        sortie.push(el('div', [['class', 'humalis-page humalis-sous-page'], ['data-c', String(this.niveau + 1)]], env ? [{ brut: this.sousPageDepart ?? '' }] : []));
        break;
    }
  }

  /** La profondeur de cette couche, et le HTML de sa sous-page au départ (écrit par le projet). */
  niveau = 0;
  sousPageDepart: string | undefined;

  private chaqueM({ liste, variable, rang }: { liste: Valeur; variable: string; rang?: string }, corps: (env: Environnement | null) => M[], env: Environnement | null): MChaque {
    const js = expressionJs(liste, this.contexte);
    const base: MChaque = { chaque: js, variable: nomJs(variable), ...(rang ? { rang: nomJs(rang) } : {}) };
    if (!env) return { ...base, corps: corps(null) };
    const valeurs = this.initial(liste, env);
    return { ...base, lignes: (Array.isArray(valeurs) ? valeurs : []).map((v) => corps(env.enfant().definir(variable, v))) };
  }

  private blocM(noeud: Extract<NoeudVue, { type: 'bloc' }>, env: Environnement | null, sortie: M[]): void {
    if (noeud.genre === 'liste' || noeud.genre === 'listeNumerotee') {
      const enfants: M[] = noeud.corps.map((enfant) =>
        enfant.type === 'repetition'
          ? { ...this.chaqueM(enfant, (dedans) => [el('li', [], this.groupe(enfant.corps, dedans))], env), ...(enfant.animation ? { animation: true } : {}) }
          : el('li', [], this.groupe([enfant], env)),
      );
      sortie.push(el(noeud.genre === 'liste' ? 'ul' : 'ol', [this.repereHtml(noeud.ligne) as [string, Attr | undefined], ['class', 'humalis-liste']], enfants));
      return;
    }
    if (COMPOSITES.has(noeud.genre)) {
      const environnement = env ?? new Environnement(this.contexte.types);
      sortie.push(...this.enfantM(arbreComposite(this.aideComposite(noeud, environnement)), env));
      return;
    }
    const enfants: M[] = [
      ...(estRepliable(noeud) ? [{ brut: '<button type="button" class="humalis-menu-bouton" aria-expanded="false" aria-label="Menu"><span class="humalis-menu-icone" aria-hidden="true"></span></button>' } as M] : []),
      ...this.groupe(noeud.corps, env),
    ];
    // Comme sur le web : l'en-tête, le <main> de la page, le pied, côte à côte.
    if (noeud.genre === 'contenu' && this.coucheContenu !== undefined) {
      sortie.push(el('main', [['id', 'contenu'], ['class', 'humalis-page'], ['data-c', String(this.coucheContenu)], ...(this.pageCachee ? ([['hidden', 'true']] as [string, Attr][]) : [])], [{ brut: env ? (this.sousPageDepart ?? '') : '' }]));
      return;
    }
    // Le lien « Aller au contenu », premier élément de la page, dans la langue choisie.
    if (noeud.genre === 'entete' && this.coucheContenu !== undefined) sortie.push(el('a', [['class', 'humalis-aller-au-contenu'], ['href', '#contenu']], [this.messageM('Aller au contenu', env)]));
    // « glisse vers … sur "x" » : les gestes se branchent sur le bloc, une fois dessiné.
    const gestes = noeud.id !== undefined ? this.gestesDesBlocs.get(noeud.id) : undefined;
    const liaisonGestes = gestes ? [`glisserHumalis(@, { ${Object.entries(gestes).map(([s, f]) => `${s}: ${f}`).join(', ')} });`] : [];
    // « defilement interne depuis le bas » : le fil suit sa fin (commun/fil.ts) ; il s'arrête avec ce qui l'a dessiné.
    const liaisonFil = noeud.options.some((o) => o.nom === 'defilement' && o.valeur === 'bas') ? [noeud.id !== undefined && this.moteur.filsSuivis ? `suivreLeBas(@, signalerFil(${chaine(noeud.id)}, @));` : 'suivreLeBas(@);'] : [];
    // « largeur reglable dans l » : la poignée, une fois le bloc dessiné.
    const nomPoignee = this.messageAttr('Régler la largeur', env), reglee = noeud.largeurReglable !== undefined ? this.lu(noeud.largeurReglable) : '';
    const liaisonLargeur = reglee ? [`blocReglable(@, { lire: () => ${reglee}, ecrire: (n) => { ${reglee} = n; }, depart: ${noeud.largeurDeDepart ?? 'null'}, nom: () => ${noeud.nomDuBord ? contenuJs(noeud.nomDuBord, this.contexte) : typeof nomPoignee === 'string' ? chaine(nomPoignee) : (nomPoignee as { js: string }).js}${noeud.aideDuBord ? `, aide: () => ${contenuJs(noeud.aideDuBord, this.contexte)}` : ''}, repere: ${chaine(`largeur_ligne_${noeud.ligne}`)} });`] : [];
    const noeudBloc = el(BALISES_BLOC[noeud.genre] ?? 'div', [this.repereHtml(noeud.ligne) as [string, Attr | undefined], ['class', this.classesDuBlocM(noeud, env)], ['id', noeud.ancre]], enfants, [...liaisonGestes, ...liaisonFil, ...liaisonLargeur]);
    if (noeud.id !== undefined) this.enVisibilite(noeud.id, [noeudBloc], env, sortie);
    else sortie.push(noeudBloc);
    const bas = noeud.id !== undefined ? this.basDesBlocs.get(noeud.id) : undefined;
    if (!bas) return;
    const fonction = bas.fonction;
    const m: M[] = [
      el('div', [['class', 'humalis-sentinelle'], ['data-humalis', `${noeud.id}-bas`], ['aria-hidden', 'true']], [], [`observerLeBas(@, ${fonction});`]),
      ...(bas.gestionnaire.bouton === null ? [] : [el('button', [['type', 'button'], ['class', 'humalis-voir-plus'], ['data-humalis', `${noeud.id}-voir-plus`], ['onclick', fonction]], [this.messageM(bas.gestionnaire.bouton ?? 'Voir plus', env)])]),
    ];
    if (!bas.gestionnaire.tantQue) {
      sortie.push(...m);
      return;
    }
    const js = `${conditionJs(bas.gestionnaire.tantQue, this.contexte)} ? 0 : -1`;
    if (!env) sortie.push({ si: js, branches: [m] });
    else sortie.push(verifier(bas.gestionnaire.tantQue, env, this.contexte.champs) ? { si: js, choix: 0, branche: m } : { si: js, choix: -1 });
  }

  /** La couche de la disposition met ici le numéro de son emplacement pour le contenu de la page. */
  coucheContenu: number | undefined;
  /** Une page réservée reste cachée tant que la session n'a pas répondu. */
  pageCachee = false;

  private composantM(noeud: Extract<NoeudVue, { type: 'composant' }>, env: Environnement | null, sortie: M[]): void {
    const externe = this.moteur.externes.get(noeud.nom);
    const props = noeud.proprietes.map((p) => `${camel(p.nom)}: ${expressionJs(p.valeur, this.contexte)}`).join(', ');
    if (externe) {
      this.imports.add(noeud.nom);
      sortie.push(el('div', [], [], [`monterModule(@, () => import(${chaine(externe.chemin)}), () => ({ ${props} }));`]));
      return;
    }
    const composant = this.moteur.composants.get(noeud.nom);
    if (!composant) throw new Error(`le composant « ${noeud.nom} » n'est pas écrit en Humalis`);
    const nom = pascal(noeud.nom);
    const proprietes = noeud.proprietes.map((p) => `${nomJs(p.nom)}: lecture(() => ${expressionJs(p.valeur, this.contexte)})`).join(', ');
    const js = '0';
    if (!env) {
      sortie.push({ si: js, branches: [[{ brut: '' }]], ...{ composant: { nom, proprietes } } } as MSi);
      return;
    }
    const valeurs = new Map(noeud.proprietes.map((p) => [p.nom, this.initial(p.valeur, env)]));
    sortie.push({ si: js, choix: 0, branche: [{ brut: new GenerateurMoteur(composant, this.moteur, '', (composant as ComposantHumalis).parametres).departComposant(valeurs) }] });
  }

  private contenuM(valeur: Valeur, genre: string, env: Environnement | null, id?: string): M[] {
    if (id !== undefined && this.textesChanges.has(id)) {
      return [{ js: `textes.v[${chaine(id)}] ?? ${contenuJs(valeur, this.contexte)}`, initial: this.txt(valeur, env) }];
    }
    if (valeur.type !== 'texte') return [this.dyn(valeur, env)];
    const accent = (liste: typeof valeur.parties) => liste.some((p) => 'texte' in p && (p.accent || p.code));
    const avecAccents = ['titre', 'soustitre', 'texte'].includes(genre) && (accent(valeur.parties) || valeur.versions?.some((v) => accent(v.parties)));
    if (avecAccents && valeur.versions) {
      return [{ zone: `[${this.contenuAccentJs(valeur, genre)}]`, initial: env ? this.contenuAccentHtml(valeur, genre, env) : '' }];
    }
    if (avecAccents) {
      return valeur.parties.map((p): M =>
        'texte' in p
          ? p.accent
            ? el('span', [['class', 'humalis-accent']], [{ texte: p.texte }])
            : p.code
              ? el('code', [['class', 'humalis-code-ligne']], [{ texte: p.texte }])
              : { texte: p.texte }
          : this.dyn({ type: 'texte', parties: [p] }, env),
      );
    }
    const fixe = texteLitteral(valeur);
    return fixe !== undefined ? [{ texte: fixe }] : [this.dyn(valeur, env)];
  }

  private communM(noeud: Element, avant: [string, Attr | undefined][] = [], env: Environnement | null = null): [string, Attr | undefined][] {
    const liste: [string, Attr | undefined][] = [this.repereHtml(noeud.ligne) as [string, Attr | undefined], ...avant, ['id', noeud.ancre], ['data-humalis', noeud.id], ['class', this.classesM(noeud, env)]];
    if (noeud.annonce) liste.push(['aria-live', 'polite'], ['aria-atomic', 'true']);
    for (const a of attributsRaccourci(noeud)) liste.push(a);
    liste.push(...this.evenementsDe(noeud.id));
    return liste;
  }

  /**
   * Le titre de l'onglet tiré de l'aperçu de la page, s'il est écrit en plusieurs langues : en JavaScript, complété du
   * nom du site comme le HTML de départ (titreComplet). Undefined sans aperçu traduit.
   */
  private titreDeLApercu(): string | undefined {
    const titre = this.ecran.apercu?.titre;
    if (titre?.type !== 'texte' || !titre.versions) return undefined;
    return this.titreComplet(expressionJs(titre, this.contexte));
  }

  /**
   * Le titre de l'onglet, complété du nom du site comme le HTML de départ (titreComplet de publication.ts). Un titre
   * encore vide (une lecture en route) reste vide : l'onglet garde alors le sien.
   */
  private titreComplet(texte: string): string {
    const nom = this.moteur.nomSite;
    return nom ? `((titre) => (!titre.trim() || titre.includes(${chaine(nom)}) ? titre : titre + ${chaine(` | ${nom}`)}))(String(${texte}))` : texte;
  }

  private elementM(noeud: Element, env: Environnement | null): MElement {
    const lucideIcone = noeud.reglages?.icone ? chercherIcone(noeud.reglages.icone)?.lucide : undefined;
    // « bouton icone "…" avec nom "…" » : l'icône seule ; le nom va dans aria-label.
    const seule = noeud.reglages?.seule === true;
    // « icone ("soleil" si theme est sombre sinon "lune") » : une zone suivie dans le même élément ; seul le dessin change.
    const choix = noeud.reglages?.iconeValeur;
    // Sans texte à côté, l'icône n'a pas de marge.
    const classeIcone = seule ? 'humalis-icone humalis-icone-seule' : 'humalis-icone';
    const icone: M | undefined = choix
      ? {
          zone: `[${codeDuChoix(choix, (t) => conditionJs(t, this.contexte), (nom) => `icone(${chaine(lucideDe(nom))}, ${chaine(classeIcone)})`)}]`,
          initial: env ? iconeHtml(lucideDe(String(evaluer(choix, env))), classeIcone) : '',
        }
      : lucideIcone ? { brut: iconeHtml(lucideIcone, classeIcone) } : undefined;
    const contenu: M[] = [...(icone ? [icone] : []), ...(seule ? [] : this.contenuM(noeud.contenu, noeud.genre, env, noeud.id))];
    switch (noeud.genre) {
      case 'titre':
      case 'soustitre': {
        const niveau = this.niveaux.get(noeud) ?? 1;
        const dyn = niveau === 1 && (texteLitteral(noeud.contenu) === undefined || this.textesChanges.has(noeud.id));
        // Une page qui a un aperçu (« apercu : titre "…" en anglais "…" ») : l'onglet suit l'aperçu, dans la langue choisie,
        // comme le HTML de départ ; sinon, son premier titre.
        const apercu = niveau === 1 ? this.titreDeLApercu() : undefined;
        const premier = contenuJs(noeud.contenu, this.contexte);
        const suivi = apercu ?? this.titreComplet(this.textesChanges.has(noeud.id) ? `textes.v[${chaine(noeud.id)}] ?? ${premier}` : premier);
        return el(`h${niveau}`, this.communM(noeud, [], env), contenu, dyn || apercu ? [`titreDeLaPage(() => ${suivi});`] : undefined);
      }
      case 'texte':
        // « avec mise en forme » : les éléments sont créés un à un par le script ; le HTML de départ est déjà mis en forme.
        if (noeud.miseEnForme) {
          const js = `${this.textesChanges.has(noeud.id) ? `textes.v[${chaine(noeud.id)}] ?? ` : ''}${contenuJs(noeud.contenu, this.contexte)}`;
          return el('div', avecClasseMiseEnForme(this.communM(noeud, [], env)), [{ brut: env ? htmlMisEnForme(this.txt(noeud.contenu, env)) : '' }], [`effet(() => mettreEnForme(@, ${js}));`]);
        }
        return el('p', this.communM(noeud, [], env), contenu);
      case 'bouton': {
        const envoie = this.formulaireDe.has(noeud.id) && !this.evenements.has(noeud.id);
        return el('button', this.communM(noeud, [['type', envoie ? 'submit' : 'button'], ...this.nomLuM(noeud, seule, env), ...this.desactiveM(noeud, env), ...this.enfonceM(noeud, env)], env), contenu);
      }
      case 'lien':
        return el('a', this.communM(noeud, this.attrsLien(noeud, env), env), contenu);
      case 'image':
        return el('img', this.communM(noeud, this.attrsImage(noeud, env), env), [], noeud.image?.zoom ? ['zoomHumalis(@);'] : []);
      case 'champ':
        return this.champM(noeud, env, contenu);
    }
  }

  /**
   * Le nom lu par le lecteur d'écran : « bouton "E" avec description "…" » (dans la langue courante),
   * sinon celui d'un « bouton icone "…" avec nom "…" ».
   */
  private nomLuM(noeud: Element, seule: boolean, env: Environnement | null): [string, Attr][] {
    const r = noeud.reglages;
    const lue = this.descriptionLue(r, env ?? new Environnement(this.contexte.types)).description;
    if (lue) return [['aria-label', lue]];
    if (r?.description !== undefined) return [['aria-label', r.descriptionLangues ? { js: messageEnCode(r.descriptionLangues, chaine), initial: r.description } : r.description]];
    if (!seule) return [];
    // « avec nom "Supprimer {p.nom}" » : le nom suit sa valeur, dans la langue courante.
    const fixe = texteLitteral(noeud.contenu);
    return [['aria-label', fixe ?? { js: contenuJs(noeud.contenu, this.contexte), initial: env ? this.txt(noeud.contenu, env) : '' }]];
  }

  /** Les classes d'un bloc ; « ligne avec style "nuit" si nuit : » : la classe suit la condition pendant que la page vit. */
  private classesDuBlocM(noeud: Extract<NoeudVue, { type: 'bloc' }>, env: Environnement | null): Attr {
    const classes = classesDuBloc(noeud);
    if (!noeud.classesSi?.length) return classes;
    const js = [chaine(classes), ...noeud.classesSi.map((c) => `((${conditionJs(c.si, this.contexte)}) ? ${chaine(` ${c.classes.join(' ')}`)} : '')`)].join(' + ');
    const vraies = env ? noeud.classesSi.filter((c) => verifier(c.si, env, new Map())).flatMap((c) => c.classes) : [];
    return { js, initial: [classes, ...vraies].join(' ') };
  }

  /** Les classes ; « avec style "allume" si nuit » : la classe suit la condition pendant que la page vit. */
  private classesM(noeud: Element, env: Environnement | null): Attr | undefined {
    const classes = this.classes(noeud);
    if (!noeud.classesSi?.length) return classes || undefined;
    const js = [chaine(classes), ...noeud.classesSi.map((c) => `((${conditionJs(c.si, this.contexte)}) ? ${chaine(`${classes ? ' ' : ''}${c.classes.join(' ')}`)} : '')`)].join(' + ');
    const vraies = env ? noeud.classesSi.filter((c) => verifier(c.si, env, new Map())).flatMap((c) => c.classes) : [];
    return { js, initial: [classes, ...vraies].filter(Boolean).join(' ') };
  }

  /** « avec desactive si … » : l'attribut disabled suit la condition pendant que la page vit. */
  private desactiveM(noeud: Element, env: Environnement | null): [string, Attr][] {
    if (noeud.desactive === true) return [['disabled', true]];
    if (!noeud.desactive) return [];
    return [['disabled', { js: conditionJs(noeud.desactive, this.contexte), initial: env ? verifier(noeud.desactive, env, new Map()) : false }]];
  }

  /** « avec enfonce si … » : aria-pressed vaut "true" ou "false", et suit la condition. */
  private enfonceM(noeud: Element, env: Environnement | null): [string, Attr][] {
    if (noeud.enfonce === true) return [['aria-pressed', 'true']];
    if (!noeud.enfonce) return [];
    return [['aria-pressed', { js: `String(Boolean(${conditionJs(noeud.enfonce, this.contexte)}))`, initial: env ? String(verifier(noeud.enfonce, env, new Map())) : 'false' }]];
  }

  private attrsLien(noeud: Element, env: Environnement | null): [string, Attr | undefined][] {
    const onglet: [string, Attr | undefined][] = noeud.nouvelOnglet ? [['target', '_blank'], ['rel', 'noopener noreferrer']] : [];
    if (noeud.externeValeur) return [['href', { js: this.adresseDeLien(noeud.externeValeur), initial: false }], ...onglet];
    // « lien … vers site » : la page du site ou l'adresse externe, décidée à l'affichage (navigation.js).
    if (noeud.adresseValeur) return [['href', { js: `adresseDuLien(${expressionJs(noeud.adresseValeur, this.contexte)})`, initial: env ? (adresseDuLien(this.initial(noeud.adresseValeur, env), (chemin) => (this.site.fichiers.has(chemin) ? this.fichier(chemin) : `/${chemin}`)) ?? false) : false }], ...onglet];
    if (noeud.externe !== undefined) return [['href', noeud.externe], ...onglet];
    const filtres = noeud.cible !== undefined ? this.moteur.filtresDesPages.get(noeud.cible) : undefined;
    if (filtres?.length) onglet.push(['data-filtres', filtres.join(' ')]);
    const ancre = noeud.versAncre !== undefined ? `#${noeud.versAncre}` : '';
    if (noeud.cible === undefined && ancre) return [['href', ancre], ...onglet];
    const dansLaLangue = (js: string) => (this.moteur.adresseParLangue ? `adresseDansLaLangue(${js})` : js);
    if (noeud.arguments?.length && noeud.cible !== undefined) {
      const initial = env ? this.adresseInitiale(noeud.cible, noeud.arguments, env) : false;
      const js = this.adresseAvec(noeud.cible, noeud.arguments);
      return [['href', { js: dansLaLangue(ancre ? `${js} + ${chaine(ancre)}` : js), initial: initial === false ? false : initial + ancre }], ...onglet];
    }
    // Le repère se pose toujours : le même morceau s'écrit d'avance (avec env) et naît dans le navigateur (sans env) ;
    // un repère de plus d'un seul côté décalerait tous les suivants.
    const href = this.fichier(noeud.cible ?? '') + ancre;
    return [['href', this.moteur.adresseParLangue ? { js: dansLaLangue(chaine(href)), initial: env ? href : false } : href], ...onglet];
  }

  private attrsImage(noeud: Element, env: Environnement | null): [string, Attr | undefined][] {
    if (noeud.image) return this.attrsImageRiche(noeud.image, noeud.contenu, env);
    const source = texteLitteral(noeud.contenu);
    return [['src', this.sourceImage(noeud.contenu, env)], ['alt', noeud.reglages?.decoratif ? '' : noeud.reglages?.description ?? alt(source)], ['aria-hidden', noeud.reglages?.decoratif ? 'true' : undefined]];
  }

  private attrsImageRiche(image: ImageRI, contenu: Valeur, env: Environnement | null): [string, Attr | undefined][] {
    const valeurs: Valeur[] = [];
    const paires = this.attributsImage(image, contenu, (v) => `\u0000${valeurs.push(v) - 1}`, (t) => t);
    return paires.map(([nom, v]): [string, Attr] => {
      const marque = v.match(/^\u0000(\d+)$/);
      if (marque) return [nom, nom === 'src' ? this.sourceImage(valeurs[Number(marque[1])], env) : this.attr(valeurs[Number(marque[1])], env)];
      return [nom, nom === 'src' && v.startsWith('images/') ? `/${v}` : v];
    });
  }

  /** La source d'une image : un chemin local lu dans une variable ou les données part de la racine du site, quelle que soit la page. */
  private sourceImage(v: Valeur, env: Environnement | null): Attr {
    const fixe = texteLitteral(v);
    if (fixe !== undefined) return imageDuSite(fixe, '/') ?? '';
    return { js: `imageDuSite(${expressionJs(v, this.contexte)})`, initial: env ? imageDuSite(this.initial(v, env), '/') ?? '' : false };
  }

  private champM(noeud: Element, env: Environnement | null, contenu: M[]): MElement {
    const boite = this.boiteDuChamp(noeud.id);
    const saisie = noeud.saisie;
    const sorte = saisie?.sorte ?? 'texte';
    const etoile: M = { brut: '<span class="humalis-obligatoire" aria-hidden="true"> *</span>' };
    const libelle: M[] = saisie?.obligatoire ? [el('span', [], [...contenu, etoile])] : contenu;
    const indice: Attr | undefined = saisie?.indiceValeur
      ? { js: expressionJs(saisie.indiceValeur, this.contexte), initial: env ? this.txt(saisie.indiceValeur, env) : false }
      : saisie?.indice === undefined
        ? undefined
        : saisie.indiceLangues
          ? { js: messageEnCode(saisie.indiceLangues, chaine), initial: env ? saisie.indice : false }
          : saisie.indice;
    // « avec valeur … » : le HTML de départ montre déjà la valeur ; modele() la reprend sans la perdre.
    const depart = env && saisie?.valeur && sorte !== 'case' && sorte !== 'choix' && sorte !== 'liste' && sorte !== 'texteLong' && sorte !== 'code' ? departDuChamp(this.initial(saisie.valeur, env), sorte) : undefined;
    const options = (liste: [string, Attr | undefined][]): [string, Attr | undefined][] => [
      ...liste,
      ['value', typeof depart === 'string' && depart !== '' ? depart : undefined],
      ['required', saisie?.obligatoire ? 'true' : undefined],
      ['placeholder', sorte !== 'liste' ? indice : undefined],
      ['min', saisie?.minimum !== undefined ? String(saisie.minimum) : undefined],
      ['max', saisie?.maximum !== undefined ? String(saisie.maximum) : undefined],
      ...this.desactiveM(noeud, env),
    ];
    // « "Haute" valeur "haute" » : la valeur, et le texte que la personne lit.
    const parmi = (ligne: (valeur: string, initial: string, texte: string, texteInitial: string) => MElement): MChaque => {
      if (!saisie?.parmi) return { chaque: '[]', variable: 'valeur', ...(env ? { lignes: [] } : { corps: [] }) };
      const js = expressionJs(saisie.parmi, this.contexte);
      if (saisie.etiquettes) {
        // Les valeurs ne changent pas avec la langue : les lignes restent, et la liste garde ce qui est choisi. Seul le texte se relit.
        const texte = `(${expressionJs(saisie.etiquettes, this.contexte)})[(${js}).indexOf(valeur.v)]`;
        if (!env) return { chaque: js, variable: 'valeur', corps: [ligne('valeur.v', '', texte, '')] };
        const valeurs = this.initial(saisie.parmi, env) as unknown[], textes = this.initial(saisie.etiquettes, env) as unknown[];
        return { chaque: js, variable: 'valeur', lignes: valeurs.map((v, i) => [ligne('valeur.v', String(v), texte, String(textes[i]))]) };
      }
      if (!env) return { chaque: js, variable: 'valeur', corps: [ligne('valeur.v', '', 'valeur.v', '')] };
      const valeurs = this.initial(saisie.parmi, env);
      return { chaque: js, variable: 'valeur', lignes: (Array.isArray(valeurs) ? valeurs : []).map((v) => [ligne('valeur.v', String(v), 'valeur.v', String(v))]) };
    };
    switch (sorte) {
      case 'case':
        return el('label', [['class', saisie?.interrupteur ? 'humalis-case humalis-interrupteur' : 'humalis-case']], [el('input', options(this.communM(noeud, [['type', 'checkbox'], ...(saisie?.interrupteur ? [['role', 'switch'] as [string, Attr]] : [])])), [], [`modele(@, ${boite}, 'checked');`]), ...libelle]);
      case 'choix': {
        const classes = this.classes(noeud);
        const radios = parmi((v, initial, texte, texteInitial) => el('label', [], [
          el('input', [['type', 'radio'], ['name', this.champsDeBoucle.has(noeud.id) ? { js: `groupeDeLigne(${boite}, ${chaine(noeud.id)})`, initial: noeud.id } : noeud.id], ['value', { js: v, initial }], ['checked', { js: `${boite}.v === ${v}`, initial: false }], ['oninput', `() => { ${boite}.v = ${v}; }`]]),
          { js: texte, initial: texteInitial },
        ]));
        return el('fieldset', [this.repereHtml(noeud.ligne) as [string, Attr | undefined], ['data-humalis', noeud.id], ['class', classes ? `${classes} humalis-choix` : 'humalis-choix'], ...this.evenementsDe(noeud.id), ...this.desactiveM(noeud, env)], [el('legend', [], libelle), radios]);
      }
      case 'liste': {
        const premiere = el('option', [['value', ''], ['selected', 'true']], saisie?.indiceLangues ? [{ js: messageEnCode(saisie.indiceLangues, chaine), initial: env ? (saisie.indice ?? '') : '' }] : [this.messageM(saisie?.indice ?? 'Choisissez…', env)]);
        const choix = parmi((v, initial, texte, texteInitial) => el('option', [['value', { js: v, initial }]], [{ js: texte, initial: texteInitial }]));
        return el('label', [['class', 'humalis-champ']], [...libelle, el('select', options(this.communM(noeud)), [premiere, choix], [`modele(@, ${boite});`])]);
      }
      case 'texteLong':
        return el('label', [['class', 'humalis-champ']], [...libelle, el('textarea', options(this.communM(noeud, [['rows', '4']])), [], [`modele(@, ${boite});`])]);
      case 'code':
        // « champ code » : chasse fixe (CSS), ni correction ni majuscule ; Tab, Maj+Tab et Échap (activerZoneDeCode).
        return el('label', [['class', 'humalis-champ']], [...libelle, el('textarea', options(this.communM(noeud, [['rows', '12'], ['data-humalis-code', 'true'], ['spellcheck', 'false'], ['autocorrect', 'off'], ['autocapitalize', 'off'], ['title', this.messageAttr(AIDE_ZONE_DE_CODE, env)]])), [], [`modele(@, ${boite});`, 'activerZoneDeCode(@);'])]);
      default: {
        const genre = this.genreChamp(noeud) ?? TYPES_SAISIE[sorte];
        return el('label', [['class', 'humalis-champ']], [...libelle, el('input', options([...this.communM(noeud), ['type', genre?.type], ['autocomplete', genre?.autocomplete]]), [], [`modele(@, ${boite});`, ...(genre?.type === 'password' ? ['activerMotDePasse(@);'] : [])])]);
      }
    }
  }

  private aideMoteur(noeud: Extract<NoeudVue, { type: 'widget' }>, env: Environnement | null) {
    const environnement = env ?? new Environnement(this.contexte.types);
    const aide = { ...this.aide(noeud, environnement), moteur: true };
    if (noeud.genre === 'progression' && !env) aide.valeur.initial = 0;
    return aide;
  }

  private versionsDe(texte: string): ReturnType<typeof messageEnLangues> {
    return this.site.langues ? messageEnLangues(texte, this.site.langues.map((l) => l.code)) : undefined;
  }

  /** Un message de Humalis écrit dans la page : il suit la langue de la personne. */
  private messageM(texte: string, env: Environnement | null): M {
    const versions = this.versionsDe(texte);
    return versions ? { js: messageEnCode(versions, chaine), initial: env ? texte : '' } : { texte };
  }

  private messageAttr(texte: string, env: Environnement | null): Attr {
    const versions = this.versionsDe(texte);
    return versions ? { js: messageEnCode(versions, chaine), initial: env ? texte : false } : texte;
  }

  /** Un arbre de widgets.ts : le même arbre, relié finement. */
  private enfantM(enfant: Enfant, env: Environnement | null): M[] {
    if ('tag' in enfant) {
      const attrs: [string, Attr][] = enfant.attrs.map(([nom, v]) => [nom, nom === 'aria-label' && typeof v === 'string' ? this.messageAttr(v, env) : !env && typeof v === 'object' ? { js: v.js, initial: false } : v]);
      const fixees = attrs.filter(([, v]) => v !== false).map(([nom, v]): [string, Attr] => [nom, nom === 'src' && typeof v === 'string' && /^(audio|images)\//.test(v) ? `/${v}` : v]);
      const carrousel = enfant.attrs.some(([nom]) => nom === 'data-humalis-carrousel');
      // « vue document » : le cadre isolé est bâti (et rebâti à chaque document) par activerVueDocument.
      const vueDocument = enfant.attrs.some(([nom]) => nom === 'data-humalis-vue-document');
      // « verification humaine » : le contrôle du fournisseur est rendu dans le conteneur (activerVerificationHumaine).
      const verification = enfant.attrs.some(([nom]) => nom === 'data-humalis-verification');
      return [{ tag: enfant.tag, attrs: fixees, enfants: enfant.enfants.flatMap((c) => this.enfantM(c, env)), ...(carrousel ? { liaisons: ['activerCarrousel(@);'] } : vueDocument ? { liaisons: ['activerVueDocument(@);'] } : verification ? { liaisons: ['activerVerificationHumaine(@);'] } : {}) }];
    }
    if ('texte' in enfant) return [this.messageM(enfant.texte, env)];
    if ('js' in enfant) return [{ js: enfant.js, initial: env ? enfant.initial : '' }];
    if ('vue' in enfant) return this.groupe(enfant.vue, env);
    if ('icone' in enfant) {
      if (typeof enfant.label === 'object') return [{ zone: `[icone(${chaine(enfant.icone)}, ${chaine(enfant.classe ?? 'humalis-icone')}, ${enfant.label.js})]`, initial: env ? iconeHtml(enfant.icone, enfant.classe ?? 'humalis-icone', enfant.label.initial) : '' }];
      return [{ brut: iconeHtml(enfant.icone, enfant.classe ?? 'humalis-icone', enfant.label) }];
    }
    if ('qr' in enfant) return [{ zone: `[codeQr(${enfant.qr})]`, initial: '' }];
    if ('vivant' in enfant) return [{ zone: `[${enfant.vivant}]`, initial: '' }];
    if ('signature' in enfant) return [{ zone: `[appareil.signature(document.createElement('span'), (valeur) => { ${enfant.signature} = valeur; })]`, initial: '' }];
    if ('avatar' in enfant) {
      const { nom, photo, initialNom, initialPhoto } = enfant.avatar;
      return [{ zone: `[avatar(${nom}, ${photo ?? "''"})]`, initial: !env ? '' : initialPhoto ? `<img${attributs([['src', initialPhoto], ['alt', '']])}>` : `<span aria-hidden="true">${echapperTexte(initiales(initialNom))}</span>` }];
    }
    const { js, initial, maximum, change, label, classes } = enfant.etoiles;
    return [{ zone: `[etoiles(${js}, ${maximum}, ${change ?? 'undefined'}, ${typeof label === 'string' ? chaine(label) : label.js}, ${chaine(classes)})]`, initial: env ? etoilesHtml(initial, maximum, change !== undefined, typeof label === 'string' ? label : label.initial, classes) : '' }];
  }

  // ─── Les liaisons ───────────────────────────────────────────────────────

  private liaisons(liste: M[], e: Ecrivain, ligne?: number): void {
    const avecLocales = liste.some((m) => 'locale' in m);
    if (avecLocales) e.ligne('{');
    const ecrire = () => {
      for (const m of liste) this.liaison(m, e, ligne);
    };
    if (avecLocales) e.indenter(ecrire);
    else ecrire();
    if (avecLocales) e.ligne('}');
  }

  private bloc(contenu: M[], e: Ecrivain, entree: string, sortie: string, params = '(r)', ligne?: number): void {
    numeroter(contenu);
    const nom = this.nomGabarit(html(contenu));
    e.repere(ligne).bloc(`${entree}${nom}, ${params} => {`, () => this.liaisons(contenu, e, ligne), `}${sortie}`);
  }

  private liaison(m: M, e: Ecrivain, heritee?: number): void {
    // La ligne Humalis du nœud (ou de son parent) devant chaque ligne écrite.
    const l = (m as { l?: number }).l ?? heritee;
    const ecrire = (texte: string) => e.repere(l).ligne(texte);
    if ('locale' in m) {
      ecrire(`const ${m.locale.nom} = ${m.locale.js};`);
    } else if ('tag' in m) {
      this.liaisons(m.enfants, e, l);
      const r = `r[${m.h}]`;
      if (m.h === undefined) return;
      for (const [nom, v] of m.attrs) {
        if (nom.startsWith('on')) {
          if (typeof v !== 'string') continue;
          if (nom === 'onpause') ecrire(`ecouterLaPause(${r}, ${v});`);
          else if (nom === 'oncollage') ecrire(`ecouterLeCollage(${r}, ${v});`);
          else ecrire(`ecouter(${r}, ${chaine(nom === 'onfrappe' ? 'input' : nom.slice(2))}, ${v});`);
        } else if (dynamique(v)) ecrire(`attribut(${r}, ${chaine(nom)}, () => ${v.js});`);
      }
      for (const liaison of m.liaisons ?? []) ecrire(liaison.replace(/@/g, r));
      if (m.enfants.length === 1 && 'js' in m.enfants[0] && m.enfants[0].seul) ecrire(`texte(${r}, () => ${m.enfants[0].js});`);
    } else if ('si' in m) {
      const composant = (m as MSi & { composant?: { nom: string; proprietes: string } }).composant;
      if (composant) {
        ecrire(`si(r[${m.h}], () => 0, [[$g${composant.nom}, (r) => ${composant.nom}(r, { ${composant.proprietes} })]]);`);
        return;
      }
      ecrire(`si(r[${m.h}], () => ${m.si}, [`);
      e.indenter(() => {
        for (const branche of m.branches ?? []) {
          if (branche.length === 0) ecrire('null,');
          else this.bloc(branche, e, '[', '],', '(r)', l);
        }
      });
      ecrire(']);');
    } else if ('chaque' in m) {
      this.bloc(m.corps ?? [], e, `chaque(r[${m.h}], () => ${m.chaque}, `, m.animation ? ', animerListe);' : ');', `(r, ${m.variable}${m.rang ? `, ${m.rang}` : ''})`, l);
    } else if ('zone' in m) {
      ecrire(`zone(r[${m.h}], () => ${m.zone});`);
    } else if ('js' in m && !m.seul) {
      ecrire(`texte(r[${m.h}], () => ${m.js});`);
    }
  }
}


const TYPES_SAISIE: Partial<Record<string, { type: string; autocomplete?: string }>> = {
  email: { type: 'email', autocomplete: 'email' },
  telephone: { type: 'tel', autocomplete: 'tel' },
  nombre: { type: 'number' },
  date: { type: 'date' },
  heure: { type: 'time' },
  motDePasse: { type: 'password', autocomplete: 'new-password' },
  adresseWeb: { type: 'url', autocomplete: 'url' },
};

/** Les noms que les pages produites emploient : une variable du programme ne peut pas les cacher. */
export const NOMS_RESERVES = (): Set<string> => new Set(['appareil', 'reunion', 'r', 'adresse', 'couche', 'relances', 'minuteries', 'raccourcis', 'session', 'valeur', 'evenement', 'etat', ...NOMS_MOTEUR, ...NOMS_OUTILS, ...NOMS_NAV, ...NOMS_ADAPT, ...NOMS_SERVEUR, ...NOMS_EXPERIENCES_JS, 'listeDeplacable', 'choixFichier', 'humalisGraphique', ...NOMS_JEUX, ...NOMS_SALONS, ...NOMS_DIRECT, ...NOMS_ENREGISTREMENT, ...NOMS_ONDE, ...NOMS_DICTEE, ...NOMS_SONS, ...NOMS_JEUX3D, ...NOMS_SEQUENCE, ...NOMS_PHYSIQUE, ...NOMS_CHEMINS, ...NOMS_CARTE, ...NOMS_MESURES_JS, ...NOMS_TABLEAUX, ...NOMS_OPTIM_JS]);

const NOMS_MOTEUR = ['animerListe', 'signal', 'calcul', 'lecture', 'effet', 'nettoyer', 'gabarit', 'texte', 'attribut', 'ecouter', 'soumettre', 'ecouterLaPause', 'ecouterLeCollage', 'fichierColle', 'modele', 'groupeDeLigne', 'si', 'chaque', 'zone', 'contenu', 'executer'];
const NOMS_OUTILS = ['seRelire', 'relireLaPage', 'minuteriesDuChargement', 'formaterDateLongue', 'formaterEnLettres', 'avecMajuscule', 'initialesDe', 'creer', 'icone', 'avatar', 'etoiles', 'codeQr', 'carteLieux', 'fenetre', 'observerLeBas', 'blocReglable', 'suivreLeBas', 'mettreEnForme', 'glisserHumalis', 'zoomHumalis', 'titreDeLaPage', 'descriptionDeLaPage', 'activerCarrousel', 'activerMotDePasse', 'activerZoneDeCode', 'activerVueDocument', ...NOMS_VERIFICATION, 'bibliothequeHumalis', 'imageDuSite', 'afficherMessage', 'planifier', 'planificateur', 'minuteriesDeCouche', 'ecouterRaccourcis', 'mouvementReduit', 'themeSombre', 'themeAutomatique', 'horsLigne', 'derniereLecture', 'copier', 'partager', 'telechargerCsv', 'octetsDuFichierHumalis', 'confirmer', 'noter', 'journalHumalis', ...NOMS_GENERALISTE, 'retirerPremier', 'elementHumalis', 'raisonHumalis', 'entierHumalis', 'bornesHumalis', 'avecElementHumalis', 'changerElementHumalis', 'copieHumalis', 'listeHumalis', 'trierNombresHumalis', 'racineHumalis', 'resteHumalis', 'quotientHumalis', 'grouper', 'formaterNombre', 'formaterDate', 'formaterArgent', 'accorder', 'formaterTaille', 'dateDuJour', 'maintenant', 'decalerDate', 'joursEntre', 'jourLocal', 'formaterDepuis', 'lireMemoire', 'garderMemoire', 'memoriserSecret', 'cliquer', 'focaliser', 't', 'langue', 'changerLangue', 'langueAutomatique', 'definirTheme'];
const NOMS_NAV = ['naviguer', 'adresseDe', 'adresseDuLien', 'filtre', 'revenir', 'changerFiltre', 'apresLaGarde', 'adresseDansLaLangue'];
const NOMS_ADAPT = ['monterModule'];
const NOMS_EXPERIENCES_JS = NOMS_EXPERIENCES;
const NOMS_SERVEUR = ['demanderDuNeuf', 'chargementRepris', 'serveur', 'nomsDeLApi', 'suitesDeLaPage', 'arreterLesReponses', 'adresseAvec', 'derniereRequete', 'utilisateur', 'televerser', 'REPOS', 'lectureGardee', 'directDeCouche', 'ADRESSES_DES_SOURCES', 'photoEcran', 'envoyerPlusTard', 'relireApresRefus'];
/** Les tableaux de données (tableaux.js). */
/** Ce que la page prend de tableaux.js : le moteur, et les fonctions qu'appellent les descripteurs de tableaux. */
export const NOMS_TABLEAUX = ['tableauHumalis', 'calculAttenduHumalis', 'tableauDonneesHumalis', 'REPOS_TABLEAU', 'agregerHumalis', 'calculLigneHumalis', 'compareLigneHumalis', 'decalerLigneHumalis', 'fonctionLigneHumalis'];

/**
 * Les noms que le code emploie (appelés, lus ou passés comme valeur), trouvés en une seule lecture du code.
 * Un nom compte s'il n'est ni précédé d'un point ou d'une lettre, ni suivi d'une lettre, et s'il est suivi de « ( . { } , ) ] ; »
 * ou de la fin d'une ligne. Une lettre accentuée est une lettre : « Prêt. » n'appelle pas « t ».
 */
export function nomsEmployes(code: string): Set<string> {
  const noms = new Set<string>();
  // « ADRESSES_DES_SOURCES["…"] » : un nom suivi d'un crochet compte aussi.
  for (const trouve of code.matchAll(/(?<![.\p{L}\p{N}_$])[\p{L}_$][\p{L}\p{N}_$]*(?=\s*[(.{},)\[\];]|$)/gmu)) noms.add(trouve[0]);
  return noms;
}

/** Tous les noms que le code d'une page peut importer du moteur (tests/noms-dans-les-textes.test.ts). */
export const NOMS_IMPORTES = (): string[] => [...NOMS_MOTEUR, ...NOMS_OUTILS, ...NOMS_NAV, ...NOMS_JEUX, ...NOMS_SALONS, ...NOMS_DIRECT, ...NOMS_ENREGISTREMENT, ...NOMS_ONDE, ...NOMS_DICTEE, ...NOMS_SONS, ...NOMS_JEUX3D, ...NOMS_SEQUENCE, ...NOMS_PHYSIQUE, ...NOMS_CHEMINS, ...NOMS_MESURES_JS, ...NOMS_CARTE, ...NOMS_TABLEAUX, ...NOMS_IA_APPAREIL, ...NOMS_PAROLE, ...NOMS_AGENTS_APPAREIL, ...NOMS_SERVEUR, ...NOMS_EXPERIENCES_JS];

/** La classe « humalis-mise-en-forme », à côté de celles que le programme donne (qui peuvent suivre une condition). */
function avecClasseMiseEnForme(attrs: [string, Attr | undefined][]): [string, Attr | undefined][] {
  return attrs.map(([nom, v]) => (nom !== 'class' ? [nom, v] : [nom, v && typeof v === 'object' ? { js: `'humalis-mise-en-forme ' + ${v.js}`, initial: `humalis-mise-en-forme ${v.initial || ''}`.trim() } : `humalis-mise-en-forme ${v || ''}`.trim()]));
}

/** Les outils que `usageElements` cherche par leur appel (src/cibles/statique/elements-js.ts). */
const ELEMENTS_APPELES = new Set(['mettreEnForme', 'icone', 'avatar', 'etoiles', 'codeQr', 'carteLieux']);

function importsDe(codeEntier: string, dossier: string, moteur: ContexteMoteur, partages: string[]): string {
  // Les noms du code seulement : un mot d'un texte n'est pas un outil.
  const code = sansTextes(codeEntier);
  const employes = nomsEmployes(code);
  // Les éléments dessinés (« etoiles(… ») ne sont exportés que s'ils sont appelés : « etoiles.glb », dans un texte, n'en est pas un.
  const prendre = (noms: string[]) => noms.filter((n) => employes.has(n) && (!ELEMENTS_APPELES.has(n) || new RegExp(`(?<![.\\p{L}\\p{N}_$])${n}\\(`, 'u').test(code)));
  const ligne = (noms: string[], fichier: string) => (noms.length ? `import { ${noms.join(', ')} } from '${fichier}';\n` : '');
  const composants = [...moteur.composants.keys()].flatMap((n) => {
    const nom = pascal(n);
    return new RegExp(`\\b${nom}\\(`).test(code) ? [nom, `$g${nom}`] : [];
  });
  // Appelée (« remise(… ») ou passée comme valeur (« appliquer(remise, … »).
  const fonctions = [...(moteur.fonctionsGlobales ?? [])].filter((n) => new RegExp(`(?<![.\\p{L}\\p{N}_$])${n}(?=\\s*[(,)])`, 'u').test(code));
  return (
    ligne(['gabarit', ...prendre(NOMS_MOTEUR.filter((n) => n !== 'gabarit'))], `${dossier}/moteur.js`) +
    ligne(prendre(NOMS_OUTILS), `${dossier}/outils.js`) +
    // Partout où l'action est écrite : une page, un composant ou une fonction partagée.
    ligne(/(?<![.\p{L}\p{N}_$])reunion\.\w+\(/u.test(code) ? ['reunion'] : [], `${dossier}/reunion.js`) +
    ligne(/(?<![.\p{L}\p{N}_$])appareil\.\w+\(/u.test(code) ? ['appareil'] : [], `${dossier}/appareil.js`) +
    ligne(prendre(NOMS_NAV), `${dossier}/navigation.js`) +
    ligne(/\bhumalisGraphique\./.test(code) ? ['humalisGraphique'] : [], `${dossier}/graphique.js`) +
    ligne(prendre(NOMS_JEUX), `${dossier}/jeux.js`) +
    ligne(prendre(NOMS_SALONS), `${dossier}/salons.js`) +
    ligne(prendre(NOMS_DIRECT), `${dossier}/direct.js`) +
    ligne(prendre(NOMS_ENREGISTREMENT), `${dossier}/enregistrement.js`) +
    ligne(prendre(NOMS_DICTEE), `${dossier}/dictee.js`) +
    ligne(prendre(NOMS_ONDE), `${dossier}/onde.js`) +
    ligne(prendre(NOMS_SONS), `${dossier}/sons.js`) +
    ligne(prendre(NOMS_JEUX3D), `${dossier}/jeux3d.js`) +
    ligne(prendre(NOMS_SEQUENCE), `${dossier}/sequence.js`) +
    ligne(prendre(['simulationHumalis', 'recommencerSimulationHumalis']), `${dossier}/simulation.js`) +
    ligne(prendre(NOMS_PHYSIQUE), `${dossier}/physique.js`) +
    ligne(prendre(NOMS_CHEMINS), `${dossier}/chemins.js`) +
    ligne(prendre(NOMS_MESURES_JS), `${dossier}/mesures.js`) +
    ligne(prendre(NOMS_CARTE), `${dossier}/carte.js`) +
    ligne(prendre(['listeDeplacable']), `${dossier}/deplacement.js`) +
    ligne(prendre(['choixFichier']), `${dossier}/fichier.js`) +
    ligne(prendre(NOMS_TABLEAUX), `${dossier}/tableaux.js`) +
    ligne(prendre(NOMS_ADAPT), `${dossier}/adaptateurs.js`) +
    ligne(prendre(NOMS_IA_APPAREIL), `${dossier}/ia-appareil.js`) +
    ligne(prendre(NOMS_PAROLE), `${dossier}/parole.js`) +
    ligne(prendre([...NOMS_VISION_JS]), `${dossier}/vision.js`) +
    ligne(prendre([...NOMS_OPTIM_JS]), `${dossier}/optim.js`) +
    ligne(prendre([...NOMS_SYMBOLIQUE_JS]), `${dossier}/symbolique.js`) +
    ligne(prendre(NOMS_AGENTS_APPAREIL), `${dossier}/agents-appareil.js`) +
    ligne(prendre(NOMS_SERVEUR), `${dossier}/serveur.js`) +
    ligne(prendre(NOMS_EXPERIENCES_JS), `${dossier}/experiences.js`) +
    ligne([...partages.filter((n) => new RegExp(`(?<![.\\w$])${n}\\.v\\b`).test(code)), ...partages.map((n) => `${n}Req`).filter((n) => new RegExp(`(?<![.\\w$])${n}\\.v\\b`).test(code)), ...(/\brelancesPartagees\./.test(code) ? ['relancesPartagees'] : [])], `${dossier}/partages.js`) +
    ligne(fonctions, `${dossier}/fonctions.js`) +
    ligne(composants, `${dossier}/composants.js`)
  ).trimEnd();
}

declare module '../statique/page.js' {
  interface ContexteSite {
    /** Les noms JavaScript des fonctions écrites en haut du fichier. */
    fonctionsGlobales?: string[];
  }
}

export type { Liste };
