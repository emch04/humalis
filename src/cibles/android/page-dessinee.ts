/**
 * Une page « dessinee pour » en Kotlin : chaque élément dans la boîte que son CSS décrit (Dessin.kt), au lieu des composants de
 * Material. Comme sur Apple et Windows, le style de chaque élément vient de commun/css-exact.ts. Les conditions, les boucles et les
 * calculs s'écrivent comme dans une page ordinaire (page.ts).
 */
import { aDesMarques, avecMarques } from '../commun/textes-marques.js';
import { appareilsDuBloc } from '../commun/actions-de-ligne.js';
import type { ComposantHumalis, NoeudVue, Test, Valeur } from '../../ri/types.js';
import { boutonDuBloc, sansBoutonDuBloc } from '../commun/bloc-cliquable.js';
import { composantDessinable, contenuDeLAppel, menuGarde } from '../commun/composants-dessines.js';
import { conditionDEtat, conditionDuParent, PARTIES_DU_CODE, ConditionsRecues, TOUJOURS, type CssExact, type EntreeStyle, type ResolutionPage } from '../commun/css-exact.js';
import { defilementDe } from '../commun/fil.js';
import { codeDuChoix, iconesDuChoix } from '../commun/icone-choix.js';
import type { EcrivainKotlin } from './ecrivain.js';
import { chaineKotlin, nomKotlin } from './noms.js';
import type { Valeurs } from './valeurs.js';

type Element = Extract<NoeudVue, { type: 'element' }>;
type Widget = Extract<NoeudVue, { type: 'widget' }>;
type Bloc = Extract<NoeudVue, { type: 'bloc' }>;
type Appel = Extract<NoeudVue, { type: 'composant' }>;
type Fenetre = Extract<NoeudVue, { type: 'fenetre' }>;

/** Un composant qui garde des données, dessiné pour un appel : ses styles sont ceux de l'endroit où il est écrit. */
export interface DemandeDessinKt { composant: ComposantHumalis; vue: NoeudVue[]; exact: ResolutionPage; fonction: string; page: string; /** Les conditions de style que l'appel lui donne. */ recues: ConditionsRecues }

/** Ce que la saisie d'un champ sait déjà d'elle-même dans une page ordinaire. */
export interface PartiesDuChamp { variable: string; changer: string; actif?: string; libelle: string; indice?: string; choix: string; clavier?: string; oeil?: string; foyer?: string }

/** Ce que la page ordinaire sait déjà écrire, et que la page dessinée reprend. */
export interface HoteDessin {
  invalide(n: Element): string;
  valeurs: Valeurs;
  css: CssExact;
  exact: ResolutionPage;
  /** Les icônes que le projet dessine lui-même (« utiliser icones »). */
  icones: ReadonlySet<string>;
  /** Une icône du catalogue : elle s'écrit dans Icones.kt. */
  employer(icone: string): void;
  corps(e: EcrivainKotlin, noeuds: NoeudVue[]): void;
  /** L'élément tel qu'une page ordinaire l'écrit : ce qui n'a pas de dessin à lui. */
  ordinaire(e: EcrivainKotlin, n: NoeudVue): void;
  /** « fichier … » avec le bouton que le CSS dessine ; « ouvrir » y ouvre le choix du système. */
  fichier(e: EcrivainKotlin, n: Widget, bouton: string): void;
  demander(appel: Appel, composant: ComposantHumalis, recues: ConditionsRecues): string;
  /** Pendant l'écriture d'un composant : ses paramètres sont ces variables. */
  avecVariables(variables: [string, string][], faire: () => void): void;
  avertir(message: string, ligne: number): void;
  nomUnique(base: string): string;
  texteDe(n: Element): string;
  /** Le CSS donne l'allure du système à un élément (« appearance: auto »). */
  allureDuSysteme: boolean;
  auClic(id: string): string | undefined;
  survol(id: string): string | undefined;
  actionDuBouton(n: Element): string | undefined;
  actionDuLien(n: Element): string | undefined | null;
  /** Le lien mène à la page montrée ; rien : la réponse est connue, c'est non. */
  estOuverte(n: Element): string | undefined;
  image(n: Element): { source: string; description: string };
  champ(e: EcrivainKotlin, n: Element): PartiesDuChamp | undefined;
  /** Ce que fait la touche d'envoi du clavier dans ce champ : envoyer son formulaire. */
  envoiDuChamp(n: Element): string | undefined;
  /** « quand l'utilisateur colle un fichier dans … » : ce que ce champ appelle. */
  collageDuChamp(n: Element): string | undefined;
  /** Un graphique : ses libellés et ses séries, puis ses réglages. */
  graphique(n: Extract<NoeudVue, { type: 'graphique' }>): { donnees: string; reglages: string };
  tableauDeDonnees(n: Extract<NoeudVue, { type: 'tableauDonnees' }>): string;
  options(noeuds: NoeudVue[]): string;
  ancre(nom: string): string;
  gestes(id: string | undefined): string;
  /** « arrive en bas de » ce bloc : son bouton « Voir plus ». */
  /** Les « action en glissant » d'une ligne sont derrière elle : rien ne s'écrit à leur place. */
  dansUneLigneQuiGlisse(): boolean;
  aUnBas(id: string | undefined): boolean;
  basDuBloc(e: EcrivainKotlin, id: string | undefined): void;
  fil(id: string | undefined): string | undefined;
  visibilite(id: string): string;
  description(n: { reglages?: Element['reglages'] }): string | undefined;
  enLangues(texte: string, versions?: { code: string; texte: string }[]): string;
  message(fr: string): string;
  variable(nom: string): string | undefined;
}

const BOITES = ['section', 'bloc', 'contenu', 'entete', 'pied', 'colonne', 'ligne', 'grille', 'menu'];

export class EcrivainDessin {
  /** La place de la ligne en cours dans sa boucle : son rang et le nombre de lignes. */
  readonly rangs: string[] = [];
  /** Le menu à ouvrir depuis l'élément qui s'écrit, et ses options. */
  private menu?: { ouvert: string; options: string };
  private titreVu = false;

  private niveauTitre(n: Element): number {
    if (n.genre === 'titre') {
      const lu = n.niveau ?? (this.titreVu ? 2 : 1);
      this.titreVu = true;
      return Math.min(6, Math.max(1, lu));
    }
    return Math.min(6, Math.max(1, n.niveau ?? 2));
  }

  constructor(private readonly h: HoteDessin, private readonly recues?: ConditionsRecues) {
    if (recues) this.rangs.push('placeDessin.first, placeDessin.second');
  }

  /** Le code Kotlin d'un style choisi par le compilateur : la variante de l'écran, le rang de la ligne. */
  code(ecrit: string): string {
    return ecrit.replaceAll('varianteHumalis(', 'Dessin.varianteHumalis(').replaceAll('rangHumalis(', 'Dessin.rangHumalis(').replaceAll('rangAlterneHumalis(', 'Dessin.rangAlterneHumalis(').replaceAll('StyleHumalis.racine', 'StyleDessine.racine').replaceAll('§', this.rangs.at(-1) ?? '0, 1');
  }

  private condition(si: Test): string {
    const champ = this.h.css.invalides.get(si);
    if (champ) return this.h.invalide(champ);
    const duParent = conditionDuParent(si);
    // La classe d'un bloc qui entoure l'appel (« avec style … si … ») : sa condition est reçue, ou se calcule ici.
    return conditionDEtat(si) ?? (duParent && (this.recues?.nom(duParent) ?? conditionDEtat(duParent.si))) ?? this.h.valeurs.b(duParent?.si ?? si);
  }

  /** Le style d'un élément, dans le cas où sont les conditions vraies (« avec style "choisi" si … »). */
  private lire(entree: Pick<EntreeStyle, 'code' | 'selon'>, horsDe?: number): string {
    const choix = (i: number, k: number): string => {
      const { si, cas } = entree.selon!;
      if (i === si.length) return this.code(cas[k]!);
      const alors = choix(i + 1, k | (1 << i)), sinon = choix(i + 1, k);
      const etat = conditionDEtat(si[i]!);
      if (etat === TOUJOURS) return alors;
      // Un état (survol, focus) qui n'existe pas là où ce style s'écrit : il y est au repos.
      if (horsDe !== undefined && etat?.startsWith(`etat${horsDe}.`)) return sinon;
      return alors === sinon ? sinon : `(if (${this.condition(si[i]!)}) ${alors} else ${sinon})`;
    };
    const lu = entree.selon ? choix(0, 0) : this.code(entree.code);
    return horsDe === undefined && entree.selon && this.h.css.avecPassage(entree.selon.cas.join(' ')) ? `passageDessin(${lu})` : lu;
  }

  /** Le même, dans une variable dès qu'il se calcule : l'élément et son texte lisent le même. */
  private style(e: EcrivainKotlin, entree: Pick<EntreeStyle, 'code' | 'selon'>): string {
    const lu = this.lire(entree);
    if (/^\w+\.\w+$/.test(lu)) return lu;
    const nom = this.h.nomUnique('style');
    e.ligne(`val ${nom} = ${lu}`);
    return nom;
  }

  private ornement(e: EcrivainKotlin, entree: EntreeStyle, cle: 'avant' | 'apres'): void {
    const cas = entree.selon?.[cle];
    const lu = cas ? this.lire({ code: entree.code, selon: { si: entree.selon!.si, cas } }) : entree[cle] !== undefined ? this.code(entree[cle]!) : undefined;
    // « content: counter(rang) » : le rang de la ligne s'écrit à l'affichage.
    if (lu !== undefined) e.ligne(`OrnementDessine(${this.h.css.numerote([...(cas ?? []), entree[cle] ?? ''].join(' ')) ? `Dessin.numeroHumalis(${lu}, ${this.code('§')})` : lu})`);
  }

  private prendreMenu(): { ouvert: string; options: string } | undefined {
    const m = this.menu;
    this.menu = undefined;
    return m;
  }

  private avecOrnements(e: EcrivainKotlin, entree: EntreeStyle, contenu: () => void, menu?: { ouvert: string; options: string }): void {
    this.ornement(e, entree, 'avant');
    contenu();
    this.ornement(e, entree, 'apres');
    if (menu) e.ligne(`OptionsDessinees(${menu.ouvert}, { ${menu.ouvert} = false }, ${menu.options})`);
  }

  /** « :focus » (et « :hover » avec une souris) : le style de l'élément et de son contenu suivent son état. */
  private avecEtat(e: EcrivainKotlin, n: NoeudVue, ecrireLa: (suivi: string) => void): void {
    // « @container » : le bloc se mesure, et ce qu'il contient suit sa largeur.
    const largeur = this.h.exact.largeurs.get(n), entree = this.h.exact.de(n);
    const ecrire = largeur === undefined || !entree ? ecrireLa : (suivi: string) => e.bloc(`AvecLargeur(${this.lire(entree, this.h.exact.etats.get(n))}) { largeur${largeur} ->`, () => ecrireLa(`${suivi}.suitLargeur(largeur${largeur})`));
    const numero = this.h.exact.etats.get(n);
    if (numero === undefined) ecrire('');
    else e.bloc(`AvecEtat { etat${numero} ->`, () => ecrire(`.suitEtat(etat${numero}${this.h.css.focusDistinct && n.type === 'bloc' ? ', groupe = true' : this.h.css.focusDistinct && n.type === 'element' && n.genre === 'champ' ? ', saisie = true' : ''})`));
  }

  private modificateur(m: string, seul = false): string {
    return m ? `, ${seul ? '' : 'modifier = '}Modifier${m}` : '';
  }

  /** Ce qui s'ajoute à un élément sans changer son dessin : son ancre, le survol. */
  private autour(n: { id?: string; ancre?: string }): string {
    const survol = n.id !== undefined ? this.h.survol(n.id) : undefined;
    return (n.ancre !== undefined ? `.bringIntoViewRequester(${this.h.ancre(n.ancre)})` : '') + (survol ? `.survolHumalis { ${survol} }` : '');
  }

  /** Vrai si l'élément est écrit ; faux : la page ordinaire l'écrit (une condition, une boucle, un calcul, une sous-page). */
  noeud(e: EcrivainKotlin, n: NoeudVue, options?: Bloc): boolean {
    if (options) {
      const ouvert = this.h.nomUnique('menuOuvert');
      e.ligne(`var ${ouvert} by remember { mutableStateOf(false) }`);
      this.menu = { ouvert, options: this.h.options(options.corps) };
    }
    try { return this.ecrire(e, n); } finally { this.menu = undefined; }
  }

  private ecrire(e: EcrivainKotlin, n: NoeudVue): boolean {
    switch (n.type) {
      case 'condition': case 'repetition': case 'locale': case 'sousPage': case 'marqueur': case 'forme': return false;
      case 'element': this.element(e, n); return true;
      case 'widget': this.widget(e, n); return true;
      case 'bloc':
        // « sur telephone : » : le bloc ne se voit pas, ses éléments sont ceux de la boîte qui l'entoure (« display: contents » sur le web).
        if (n.genre === 'appareil') e.bloc(`SurAppareilHumalis(listOf(${appareilsDuBloc(n).map(chaineKotlin).join(', ')})) {`, () => this.h.corps(e, n.corps));
        else this.bloc(e, n);
        return true;
      case 'composant': this.composant(e, n); return true;
      case 'fenetre': this.fenetre(e, n); return true;
      case 'formulaire': {
        const menu = this.prendreMenu();
        const entree = this.h.exact.de(n);
        if (!entree) this.h.corps(e, n.corps);
        else if (!entree.masque) this.avecEtat(e, n, (suivi) => {
          const style = this.style(e, entree);
          const m = suivi + (menu ? `.menuOptionsDessin(${menu.options}) { ${menu.ouvert} = true }` : '');
          e.bloc(`BoiteDessinee(${style}${this.modificateur(m, true)}) {`, () => this.avecOrnements(e, entree, () => this.h.corps(e, n.corps), menu));
        });
        return true;
      }
      case 'graphique': {
        const entree = this.h.exact.de(n), parties = this.h.exact.partiesDe(n);
        if (!entree || !parties) { this.ordinaire(e, n); return true; }
        if (entree.masque) return true;
        const { donnees, reglages } = this.h.graphique(n);
        const styles = [...parties].map(([cle, code]) => `${chaineKotlin(cle)} to ${this.code(code)}`).join(', ');
        this.avecEtat(e, n, (suivi) => e.ligne(`GraphiqueDessine(${this.lire(entree)}, ${donnees}, mapOf(${styles})${reglages}${this.modificateur(suivi)})`));
        return true;
      }
      case 'tableauDonnees': {
        const entree = this.h.exact.de(n), parties = this.h.exact.partiesDe(n);
        if (!entree || !parties) { this.ordinaire(e, n); return true; }
        if (entree.masque) return true;
        const styles = [...parties].map(([cle, code]) => `${chaineKotlin(cle)} to ${this.code(code)}`).join(', ');
        this.avecEtat(e, n, (suivi) => e.bloc(`BoiteDessinee(${this.style(e, entree)}${this.modificateur(suivi, true)}) {`, () => e.ligne(`TableauDonneesDessine(${this.h.tableauDeDonnees(n)}, styles = mapOf(${styles}))`)));
        return true;
      }
      default: this.ordinaire(e, n); return true;
    }
  }

  /** Ce que le CSS ne dessine pas encore garde l'allure d'Android, à sa place dans la page. */
  private ordinaire(e: EcrivainKotlin, n: NoeudVue): void {
    const nom = n.type === 'bloc' ? `le bloc « ${n.genre} »` : 'genre' in n && typeof n.genre === 'string' ? `« ${n.genre} »` : `« ${n.type} »`;
    this.h.avertir(`page dessinée : ${nom} n'est pas encore dessiné par le CSS sur Android ; il garde l'allure d'Android.`, 'ligne' in n && typeof n.ligne === 'number' ? n.ligne : 1);
    const entree = this.h.exact.de(n);
    if (entree?.masque) return;
    const style = entree ? this.style(e, entree) : 'StyleDessine.ligne';
    e.bloc(`OrdinaireDessine(${style}) {`, () => this.h.ordinaire(e, n));
  }

  private composant(e: EcrivainKotlin, n: Appel): void {
    const composant = this.h.css.composants.get(n.nom);
    if (!composant) {
      const entree = this.h.exact.de(n);
      if (entree?.masque) return;
      e.bloc(`OrdinaireDessine(${entree ? this.style(e, entree) : 'StyleDessine.ligne'}) {`, () => this.h.ordinaire(e, n));
      return;
    }
    if (this.h.exact.de(n)) {
      this.h.avertir(`page dessinée : le composant « ${n.nom} » se contient lui-même ; au-delà de huit niveaux, il garde l'allure d'Android.`, n.ligne);
      e.bloc('OrdinaireDessine(StyleDessine.ligne) {', () => this.h.ordinaire(e, n));
      return;
    }
    const valeur = (nom: string): string => {
      const donnee = n.proprietes.find((p) => p.nom === nom)?.valeur as Valeur | undefined;
      return donnee ? this.h.valeurs.x(donnee) : 'null';
    };
    if (!composantDessinable(composant)) {
      const donnees = this.h.css.conditionsDonnees(this.h.exact, n), recues = new ConditionsRecues(donnees);
      e.ligne(`${this.h.demander(n, composant, recues)}(${['nav', ...composant.parametres.map((p) => `${nomKotlin(p.nom)} = ${valeur(p.nom)}`), ...(this.rangs.length ? [`placeDessin = Pair(${this.rangs.at(-1)})`] : []), ...donnees.map((c) => `${recues.nom(c)} = ${this.condition(c as unknown as Test)}`)].join(', ')})`);
      return;
    }
    // Sans données à lui : son contenu est écrit ici, ses paramètres lus là où il est appelé.
    const vue = contenuDeLAppel(n, composant);
    const ecrit = JSON.stringify(vue);
    const variables = composant.parametres.filter((p) => ecrit.includes(`"${p.nom}"`) || ecrit.includes(p.nom)).map((p): [string, string] => {
      const nom = this.h.nomUnique(nomKotlin(p.nom).replace(/`/g, ''));
      e.ligne(`val ${nom}: Any? = ${valeur(p.nom)}`);
      return [p.nom, nom];
    });
    const titreAvant = this.titreVu;
    this.titreVu = false;
    this.h.avecVariables(variables, () => this.h.corps(e, vue));
    this.titreVu = titreAvant;
  }

  private fenetre(e: EcrivainKotlin, n: Fenetre): void {
    const entree = this.h.exact.de(n), parties = this.h.exact.partiesDe(n);
    if (!entree || !parties) { this.h.ordinaire(e, n); return; }
    const visible = this.h.visibilite(n.id);
    e.bloc(`if (${visible}) {`, () => this.avecEtat(e, n, (suivi) => {
      const style = this.style(e, entree);
      const partie = `{ partie -> when (partie) { ${[...parties].map(([cle, code]) => `${chaineKotlin(cle)} -> ${this.code(code)}`).join('; ')}; else -> StyleDessine.racine } }`;
      e.bloc(`FenetreDessinee({ ${visible} = false }, ${this.h.enLangues(n.titre, n.titreLangues)}, ${n.description ? this.h.enLangues(n.description, n.descriptionLangues) : 'null'}, ${n.obligatoire === true}, ${style}, ${partie}${this.modificateur(suivi, true)}) {`, () => this.h.corps(e, n.corps));
    }));
  }

  /** Le style d'un bloc, pour ce qui l'entoure. */
  styleDe(n: NoeudVue): string | undefined {
    const entree = this.h.exact.de(n);
    return entree && !entree.masque ? this.lire(entree, this.h.exact.etats.get(n)) : undefined;
  }

  private bloc(e: EcrivainKotlin, recu: Bloc): void {
    const menuBloc = this.prendreMenu();
    const bouton = boutonDuBloc(recu), n = sansBoutonDuBloc(recu);
    // Le CSS est rangé sous le bloc tel que la page l'écrit.
    const entree = this.h.exact.de(recu) ?? this.h.exact.de(n);
    if (n.natif?.genre === 'glisser' && this.h.dansUneLigneQuiGlisse()) return;
    if (n.natif || !BOITES.includes(n.genre) || !entree) { this.ordinaire(e, recu); return; }
    if (entree.masque) return;
    this.avecEtat(e, recu, (suivi) => {
      const style = this.style(e, entree);
      const action = bouton ? this.h.auClic(bouton.id) ?? '' : undefined;
      const toucher = menuBloc
        ? (bouton ? `.semantics { contentDescription = ${this.h.texteDe(bouton)} }.menuOptionsDessin(${menuBloc.options}, clic = { ${action} }) { ${menuBloc.ouvert} = true }` : `.menuOptionsDessin(${menuBloc.options}) { ${menuBloc.ouvert} = true }`)
        : (bouton ? `.semantics { contentDescription = ${this.h.texteDe(bouton)} }.auClicDessin { ${action} }` : '');
      const region = n.classes.includes('humalis-barre-laterale') ? 'entete' : ['menu', 'entete', 'pied'].includes(n.genre) ? n.genre : undefined;
      const m = suivi + this.autour(n) + (region ? `.regionDessin(${chaineKotlin(region)})` : '') + toucher + this.h.gestes(n.id);
      const fil = defilementDe(n.options)?.depuisLeBas ? `, depuisLeBas = true${this.h.fil(n.id) ? `, suiviPar = ${this.h.fil(n.id)}` : ''}` : '';
      const menu = menuGarde(recu);
      e.bloc(`BoiteDessinee(${style}${this.modificateur(m, true)}${fil}${menu ? `, menu = ${chaineKotlin(menu)}` : ''}) {`, () => this.avecOrnements(e, entree, () => {
        this.h.corps(e, n.corps);
        if (this.h.aUnBas(n.id)) e.bloc(`RicheDessine(${style}) {`, () => this.h.basDuBloc(e, n.id));
      }, menuBloc));
    });
  }

  /** Une icône et son dessin : celui du projet par son nom, ou celui du catalogue. */
  private icone(e: EcrivainKotlin, style: string, nom: string, choix: Valeur | undefined, suite = ''): void {
    for (const lu of choix ? iconesDuChoix(choix) : [nom]) if (!this.h.icones.has(lu)) this.h.employer(lu);
    const selon = (code: (lu: string) => string) => (choix ? codeDuChoix(choix, (t) => this.h.valeurs.b(t), code, (c, a, b) => `(if (${c}) ${a} else ${b})`) : code(nom));
    e.ligne(`IconeDessinee(${style}, ${selon(chaineKotlin)}, ${selon((lu) => (this.h.icones.has(lu) ? 'null' : `Icones.${nomKotlin(lu)}`))}${suite})`);
  }

  private contenuTexte(e: EcrivainKotlin, n: Element, style: string): void {
    const r = n.reglages;
    if (r?.icone) {
      const entree = this.h.exact.icone(n);
      this.icone(e, entree ? this.lire(entree) : 'StyleDessine.plein', r.icone, r.iconeValeur);
      if (r.seule) return;
    }
    const parties = n.miseEnForme ? this.h.exact.partiesDe(n) : undefined;
    if (n.miseEnForme) e.ligne(`RicheDessine(${style}) { ${parties ? 'TexteMisEnFormeDessine' : 'TexteMisEnFormeHumalis'}(${[this.h.texteDe(n), ...(parties ? PARTIES_DU_CODE.map((cle) => this.code(parties.get(`mef-${cle}`)!)) : [])].join(', ')}) }`);
    else {
      const marques = aDesMarques(n) ? this.h.exact.partiesDe(n) : undefined;
      e.ligne(marques ? `TexteDessine(${style}, ${this.h.texteDe(avecMarques(n))}, accent = ${this.code(marques.get('accent')!)}, code = ${this.code(marques.get('code')!)})` : `TexteDessine(${style}, ${this.h.texteDe(n)})`);
    }
  }

  private element(e: EcrivainKotlin, n: Element): void {
    const menu = this.prendreMenu();
    if (n.genre === 'champ') { this.champ(e, n); return; }
    const entree = this.h.exact.de(n);
    if (!entree) { this.ordinaire(e, n); return; }
    if (entree.masque) return;
    const niveau = n.genre === 'titre' || n.genre === 'soustitre' ? this.niveauTitre(n) : 0;
    this.avecEtat(e, n, (suivi) => {
      const autour = suivi + this.autour(n);
      switch (n.genre) {
        case 'titre': case 'soustitre': case 'texte': {
          const style = this.style(e, entree), clic = this.h.auClic(n.id);
          const toucher = menu
            ? `.menuOptionsDessin(${menu.options}${clic ? `, clic = { ${clic} }` : ''}) { ${menu.ouvert} = true }`
            : (clic ? `.auClicDessin { ${clic} }` : '');
          const m = autour + (n.genre === 'texte' ? (n.annonce ? '.semantics { liveRegion = LiveRegionMode.Polite }' : '') : `.titreDessin(${niveau})`) + (entree.texteCache ? `.semantics { contentDescription = ${this.h.texteDe(n)} }` : '') + toucher;
          e.bloc(`BoiteDessinee(${style}${this.modificateur(m, true)}) {`, () => this.avecOrnements(e, entree, () => this.contenuTexte(e, n, style), menu));
          return;
        }
        case 'image': {
          const { source, description } = this.h.image(n), clic = this.h.auClic(n.id);
          const toucher = menu
            ? `.menuOptionsDessin(${menu.options}${clic ? `, clic = { ${clic} }` : ''}) { ${menu.ouvert} = true }`
            : (clic ? `.auClicDessin { ${clic} }` : '');
          const m = autour + (n.image?.zoom ? `.zoomHumalis(${source})` : '') + toucher;
          if (menu) {
            e.bloc(`ImageDessinee(${this.lire(entree)}, ${source}, ${description}${this.modificateur(m, true)}) {`, () => {
              e.ligne(`OptionsDessinees(${menu.ouvert}, { ${menu.ouvert} = false }, ${menu.options})`);
            });
          } else e.ligne(`ImageDessinee(${this.lire(entree)}, ${source}, ${description}${this.modificateur(m, true)})`);
          return;
        }
        case 'bouton': case 'lien': {
          const lien = n.genre === 'lien';
          const action = lien ? this.h.actionDuLien(n) : this.h.actionDuBouton(n);
          if (action === null) return;
          // Un lien vers la page ouverte a le style que le CSS donne à « .humalis-actif ».
          const ouverte = lien && entree.actif && n.cible !== undefined ? this.h.estOuverte(n) : undefined;
          const style = ouverte ? this.h.nomUnique('style') : this.style(e, entree);
          if (ouverte) e.ligne(`val ${style} = if (${ouverte}) ${this.code(entree.actif!)} else ${this.lire(entree)}`);
          const seule = n.reglages?.icone !== undefined && n.reglages.seule === true;
          // « font-size: 0 » : le texte ne se voit pas, seule son icône reste ; TalkBack le lit.
          const nom = this.h.description(n) ?? (seule || entree.texteCache ? this.h.texteDe(n) : undefined);
          const ouvrir = menu ? `{ ${menu.ouvert} = true }` : undefined;
          const args = [
            style, action ? `{ ${action} }` : ouvrir ?? 'null',
            ...(this.h.css.appuis.has(n) ? [`appuiCss = etat${this.h.css.appuis.get(n)}`] : []),
            ...(action && ouvrir ? [`appuiLong = ${ouvrir}`] : []),
            ...(menu ? [`optionsMenu = ${menu.options}`] : []),
            ...(nom !== undefined ? [`nom = ${nom}`] : []),
            ...(n.desactive === undefined ? [] : [`actif = ${n.desactive === true ? 'false' : `!(${this.h.valeurs.b(n.desactive)})`}`]),
            ...(n.enfonce === undefined ? [] : [`enfonce = ${n.enfonce === true ? 'true' : this.h.valeurs.b(n.enfonce)}`]),
            ...(n.ouvrant ? [`ouvrant = ${chaineKotlin(n.ouvrant)}`] : []),
          ];
          const dessiner = () => e.bloc(`BoutonDessine(${args.join(', ')}${this.modificateur(autour)}) {`, () => this.avecOrnements(e, entree, () => this.contenuTexte(e, n, style), menu));
          // « appearance: auto » sur un bouton « enfonce » : la glissière d'Android.
          if (n.enfonce !== undefined && action && this.h.allureDuSysteme) {
            e.ligne(`if (${style}.systeme) InterrupteurBoutonDessine(${style}, ${n.enfonce === true ? 'true' : this.h.valeurs.b(n.enfonce)}, ${nom ?? this.h.texteDe(n)}, ${n.desactive === undefined ? 'true' : n.desactive === true ? 'false' : `!(${this.h.valeurs.b(n.desactive)})`}${this.modificateur(autour)}) { ${action} }`);
            e.bloc('else {', dessiner);
          } else dessiner();
          return;
        }
        default: this.ordinaire(e, n);
      }
    });
  }

  /** Un champ : son <label>, le libellé et la saisie, chacun dans la boîte du CSS, comme sur le site. */
  private champ(e: EcrivainKotlin, n: Element): void {
    const label = this.h.exact.enveloppe(n), saisie = this.h.exact.de(n);
    const sorte = n.saisie?.sorte ?? 'texte';
    if (!saisie) { this.ordinaire(e, n); return; }
    const parties = this.h.exact.partiesDe(n);
    if (sorte === 'choix' && parties?.has('radio')) {
      const lu = this.h.champ(e, n);
      if (lu) this.avecEtat(e, n, suivi => {
        const styles = ['legende', 'libelleRadio', 'radio', 'radioCoche'].map(c => this.code(parties.get(c)!));
        e.ligne(`ChoixDessine(${this.lire(saisie)}, ${styles.join(', ')}, ${lu.variable}, ${lu.choix}, ${lu.changer}, ${lu.libelle}, ${lu.actif ?? 'true'}, Modifier${suivi})`);
      });
      return;
    }
    if (sorte === 'choix' || !label) { e.bloc(`OrdinaireDessine(${this.lire(saisie)}) {`, () => this.h.ordinaire(e, n)); return; }
    if (label.masque) return;
    const lu = this.h.champ(e, n);
    if (!lu) return;
    this.avecEtat(e, n, (suivi) => {
      const span = this.h.exact.libelle(n), etoile = this.h.exact.etoileCachee(n) ? undefined : this.h.exact.etoile(n);
      const texteLibelle = this.code(span?.texte ?? label.texte);
      const texte = () => {
        if (span?.masque) return;
        if (!etoile) e.ligne(`TexteDessine(${texteLibelle}, ${lu.libelle})`);
        else e.bloc(`BoiteDessinee(${texteLibelle}) {`, () => e.ligne(`TexteDessine(${texteLibelle}, ${lu.libelle})`).ligne(`TexteDessine(${this.code(etoile)}, " *")`));
      };
      const pseudo = (code: string | undefined) => { if (code !== undefined) e.ligne(`OrnementDessine(${this.code(code)})`); };
      const actif = lu.actif ? `, actif = ${lu.actif}` : '';
      const m = suivi + this.autour(n);
      if (sorte === 'case') {
        const interrupteur = n.saisie?.interrupteur === true;
        const mCase = m + (lu.foyer ? `.focusRequester(${lu.foyer}).focusable()` : '');
        e.bloc(`EtiquetteDessinee(${this.code(label.code)}, ${lu.variable}, ${lu.changer}, ${interrupteur}, ${lu.actif ?? 'true'}${this.modificateur(mCase)}) {`, () => {
          pseudo(label.avant);
          // Sur le web, la case vient avant son libellé, la saisie après.
          const style = this.style(e, saisie);
          e.ligne(interrupteur ? `InterrupteurDessine(${style}, ${lu.variable}, ${lu.actif ?? 'true'})` : `CaseDessinee(${style}, ${lu.variable})`);
          texte();
          pseudo(label.apres);
        });
        return;
      }
      e.bloc(`BoiteDessinee(${this.code(label.code)}${this.modificateur(m, true)}) {`, () => {
        pseudo(label.avant);
        texte();
        const style = this.style(e, saisie), oeil = this.h.exact.oeil(n);
        if (sorte === 'liste') e.ligne(`ListeDessinee(${style}, ${lu.variable}, ${lu.choix}, ${lu.changer}, ${lu.libelle}, ${lu.indice ?? this.h.message('Choisissez…')}${actif}${lu.foyer ? `, modifier = Modifier.focusRequester(${lu.foyer}).focusable()` : ''})`);
        else e.ligne(`SaisieDessinee(${[
          style, lu.variable, lu.changer, lu.libelle,
          ...(lu.indice ? [`indice = ${lu.indice}`] : []),
          ...(sorte === 'texteLong' ? ['lignes = 4'] : sorte === 'code' ? ['lignes = 12'] : []),
          ...(lu.clavier ? [`clavier = ${lu.clavier}`] : []),
          ...(this.h.collageDuChamp(n) ? [`autour = { champ -> AvecCollage({ ${this.h.collageDuChamp(n)} }, champ) }`] : []),
          ...(this.h.envoiDuChamp(n) ? [`envoyer = { ${this.h.envoiDuChamp(n)} }`] : []),
          ...(lu.oeil ? [`oeil = ${lu.oeil}`, ...(oeil === undefined ? [] : [`styleOeil = ${this.code(oeil)}`])] : []),
          ...(sorte === 'date' || sorte === 'heure' ? [`choixDateHeure = ${chaineKotlin(sorte)}`, `iconeChoix = Icones.${sorte === 'date' ? 'calendrier' : 'horloge'}`] : []),
          ...(lu.foyer ? [`foyer = ${lu.foyer}`] : []),
        ].join(', ')}${actif})`);
        pseudo(label.apres);
      });
    });
  }

  private widget(e: EcrivainKotlin, n: Widget): void {
    const entree = this.h.exact.de(n);
    if (entree?.masque) return;
    const x = this.h.valeurs;
    const suite = (m: string) => this.modificateur(m, true);
    const dessiner = (ecrire: (m: string) => void) => this.avecEtat(e, n, (suivi) => ecrire(suivi + this.autour(n)));
    if (entree && n.genre === 'icone') {
      const ecrit = n.contenu.type === 'texte' ? n.contenu.parties.map((p) => ('texte' in p ? p.texte : '')).join('') : '';
      return dessiner((m) => this.icone(e, this.lire(entree), n.reglages.icone ?? ecrit, n.reglages.iconeValeur, `${n.reglages.decoratif ? '' : `, ${this.h.description(n) ?? 'null'}`}${this.modificateur(m)}`));
    }
    if (entree && n.genre === 'badge') {
      return dessiner((m) => { const s = this.style(e, entree); e.bloc(`BoiteDessinee(${s}${suite(m)}) {`, () => e.ligne(`TexteDessine(${s}, ${x.t(n.contenu)})`)); });
    }
    const choix = n.genre === 'fichier' ? this.h.exact.boutonFichier(n) : undefined;
    if (entree && choix) {
      const code = this.code(choix.code), nom = x.t(n.contenu), orne = (c?: string) => (c ? `OrnementDessine(${this.code(c)}); ` : '');
      const icone = n.reglages.icone, dedans = icone ? `IconeDessinee(${code}, ${this.h.icones.has(icone) ? `${chaineKotlin(icone)}, null` : `${chaineKotlin(icone)}, Icones.${nomKotlin(icone)}`})` : `TexteDessine(${code}, ${nom})`;
      if (icone && !this.h.icones.has(icone)) this.h.employer(icone);
      return dessiner((m) => e.bloc(`BoiteDessinee(${this.style(e, entree)}${suite(m)}) {`, () => this.h.fichier(e, n, `{ ouvrir -> BoutonDessine(${code}, ouvrir, nom = ${nom}) { ${orne(choix.avant)}${dedans}${choix.apres ? `; ${orne(choix.apres).slice(0, -2)}` : ''} } }`)));
    }
    if (entree && n.genre === 'chargement') {
      const ecrit = n.contenu.type !== 'texte' || n.contenu.parties.length > 0;
      return dessiner((m) => e.ligne(`ChargementDessine(${this.lire(entree)}, ${ecrit ? `${x.t(n.contenu)}, ecrit = true` : this.h.message('Chargement')}${this.modificateur(m)})`));
    }
    if (entree && n.genre === 'avatar') {
      return dessiner((m) => {
        const s = this.style(e, entree), clic = n.nom !== undefined ? this.h.auClic(n.id) : undefined;
        const nom = x.t(n.nomLu ?? n.contenu);
        const contenu = () => (n.reglages.photo ? e.ligne(`ImageDessinee(StyleDessine.photo, ${x.t(n.reglages.photo)}, null)`) : e.ligne(`TexteDessine(${s}, initialesDe(${x.t(n.contenu)}))`));
        if (clic) e.bloc(`BoutonDessine(${s}, { ${clic} }, nom = ${nom}${this.modificateur(m)}) {`, contenu);
        else e.bloc(`BoiteDessinee(${s}${suite(m)}${n.reglages.photo ? ', coupeSonContenu = true' : ''}) {`, contenu);
      });
    }
    if (entree && n.genre === 'progression') {
      const maximum = n.maximumValeur ? x.n(n.maximumValeur) : `${Number(n.maximum ?? 100).toFixed(1)}`;
      return dessiner((m) => e.ligne(`JaugeDessinee(${entree.parValeur ? `styleParValeur(${this.lire(entree)}, ${x.n(n.contenu)}, ${entree.parValeur.map(([v, code]) => `${v.toFixed(Number.isInteger(v) ? 1 : 3)} to ${this.code(code)}`).join(', ')})` : this.lire(entree)}, ${x.n(n.contenu)} / ${maximum}, ${this.h.description(n) ?? 'null'}${suite(m)})`));
    }
    const parties = this.h.exact.partiesDe(n);
    const variable = n.contenu.type === 'variable' ? this.h.variable(n.contenu.nom) : undefined;
    if (entree && parties && n.genre === 'compteur' && variable) {
      const bornes = n as { minimum?: number; maximum?: number };
      const borne = (v: number | undefined, sinon: string) => (v === undefined ? sinon : `${v}.0`);
      return dessiner((m) => e.ligne(`CompteurDessine(${[this.lire(entree), ...['moins', 'valeur', 'plus'].map((cle) => this.code(parties.get(cle)!)), `nombre(${variable})`, `{ ${variable} = it }`, borne(bornes.minimum, 'Double.NEGATIVE_INFINITY'), borne(bornes.maximum, 'Double.POSITIVE_INFINITY'), this.h.description(n) ?? '""'].join(', ')}${suite(m)})`));
    }
    this.ordinaire(e, n);
  }
}
