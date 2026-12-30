/**
 * Une page « dessinee pour » en C# : chaque élément dans la boîte que son CSS décrit (Humalis/Dessin.cs), au lieu des éléments
 * ordinaires de Windows. Comme sur Apple (src/cibles/apple/page.ts), le style de chaque élément vient de commun/css-exact.ts.
 */
import { aDesMarques, avecMarques } from '../commun/textes-marques.js';
import { appareilsDuBloc } from '../commun/actions-de-ligne.js';
import type { ComposantHumalis, NoeudVue, Test, Valeur } from '../../ri/types.js';
import { boutonDuBloc, sansBoutonDuBloc } from '../commun/bloc-cliquable.js';
import { composantDessinable, contenuDeLAppel, menuGarde } from '../commun/composants-dessines.js';
import { conditionDEtat, conditionDuParent, PARTIES_DU_CODE, ConditionsRecues, TOUJOURS, type CssExact, type EntreeStyle, type ResolutionPage } from '../commun/css-exact.js';
import { defilementDe } from '../commun/fil.js';
import { codeDuChoix } from '../commun/icone-choix.js';
import { chaineCs, nomCs } from './noms.js';
import type { ExpressionsCs, Lieu } from './valeurs.js';

type Element = Extract<NoeudVue, { type: 'element' }>;
type Widget = Extract<NoeudVue, { type: 'widget' }>;
type Bloc = Extract<NoeudVue, { type: 'bloc' }>;
type Appel = Extract<NoeudVue, { type: 'composant' }>;

/** Un composant qui garde des données, dessiné pour un appel : ses styles sont ceux de l'endroit où il est écrit. */
export interface DemandeDessinCs { composant: ComposantHumalis; vue: NoeudVue[]; exact: ResolutionPage; classe: string; /** Les conditions de style que l'appel lui donne. */ recues: ConditionsRecues }

/** Ce que la page ordinaire sait déjà écrire, et que la page dessinée reprend. */
export interface HoteDessin {
  invalide(n: Element): string;
  x: ExpressionsCs;
  css: CssExact;
  exact: ResolutionPage;
  /** Un nom de classe pour un composant dessiné à cet endroit. */
  demander(appel: Appel, composant: ComposantHumalis, recues: ConditionsRecues): string;
  avertir(message: string, ligne: number): void;
  /** L'élément tel qu'une page ordinaire l'écrit : ce qui n'a pas de dessin à lui. */
  ordinaire(n: NoeudVue, boucles: string[], formulaire?: string): string | undefined;
  /** « fichier … » avec le bouton que le CSS dessine : son code reçoit « ouvrir », qui ouvre le choix de Windows. */
  fichier(n: Widget, bouton: string, erreur?: string): string | undefined;
  partiesFichier?(n: Widget): { liste?: EntreeStyle; erreur?: EntreeStyle };
  texteDe(n: Element): string;
  clics(id: string): string | undefined;
  survols(id: string): string | undefined;
  soumission(formulaire: string | undefined): string | undefined;
  allerDuLien(n: Element): string | undefined;
  actionDuLien(n: Element): string | undefined;
  image(n: Element): string;
  sourceMedia(v: Valeur): string;
  /** Le champ sans son libellé : la saisie seule. */
  saisie(n: Element, formulaire?: string, libelle?: string): string;
  visible(id: string): boolean;
  /** Le titre et la description d'une fenêtre, dans la langue choisie. */
  textesDeFenetre(n: Extract<NoeudVue, { type: 'fenetre' }>): { titre: string; description?: string };
  /** Une variable de la page qui se lit et s'écrit : son signal. */
  signal(nom: string): string | undefined;
  /** « quand l'ordre de … change » : l'appel de ses méthodes. */
  ordre(nom: string): string | undefined;
  libelleEnfonce(): string;
  /** Un message de Humalis, dans les langues de l'application. */
  message(fr: string): string;
  description(n: Element): string | undefined;
  /** Le suivi des lignes d'une boucle qui contient un champ. */
  boucleAChamps(n: NoeudVue): { suivi: string; cle: string } | undefined;
  ligneIci(): string | undefined;
  poserLigne(cle: string | undefined): void;
  rang(nom: string, code: string): void;
  gestes(id: string | undefined): string | undefined;
  suitLesFils: boolean;
  composantNatif(n: Appel): string | undefined;
  compteur(n: Widget, styles: string): string | undefined;
  /** Un graphique : ses données, puis ses mots et ses réglages ; le style de chaque partie s'écrit entre les deux. */
  graphique(n: Extract<NoeudVue, { type: 'graphique' }>): { donnees: string[]; reglages: string[] };
  /** « tableau bilan par 50 » : ses données, son état, ses lignes par page. */
  tableauDeDonnees(n: Extract<NoeudVue, { type: 'tableauDonnees' }>): string[];
  /** La ligne Humalis de ce qui s'écrit, pour les messages. */
  ligne(n: NoeudVue): void;
}

const BOITES = ['section', 'bloc', 'contenu', 'entete', 'pied', 'colonne', 'ligne', 'grille', 'menu'];

/** Indente la suite d'un morceau de code. */
const decaler = (code: string) => code.replace(/\n/g, '\n  ');
const liste = (elements: string[]): string => (elements.length === 0 ? 'Array.Empty<object?>()' : elements.length === 1 && !elements[0]!.includes('\n') && elements[0]!.length < 90 ? `new object?[] { ${elements[0]} }` : `new object?[]\n{\n  ${elements.map(decaler).join(',\n  ')},\n}`);
const appel = (fonction: string, args: (string | undefined)[]): string => {
  const lus = args.filter((a): a is string => a !== undefined);
  const court = `${fonction}(${lus.join(', ')})`;
  return court.length < 120 && !court.includes('\n') ? court : `${fonction}(\n  ${lus.map(decaler).join(',\n  ')})`;
};

export class EcrivainDessin {
  /** La place de la ligne en cours dans sa boucle : son rang et le nombre de lignes. */
  private readonly rangs: string[] = [];
  /** Dans un composant écrit à la place de son appel : ses variables de boucle prennent un nom à elles. */
  private profondeur = 0;
  private titreVu = false;

  constructor(private readonly h: HoteDessin, dansUnComposant = false, private readonly recues?: ConditionsRecues) {
    if (dansUnComposant) this.rangs.push('placeDessin.Item1, placeDessin.Item2');
  }

  private get x(): ExpressionsCs { return this.h.x; }

  /** Le code C# d'un style choisi par le compilateur : la variante de l'écran, le rang de la ligne. */
  code(ecrit: string): string {
    return ecrit.replaceAll('varianteHumalis(', 'Dessin.varianteHumalis(').replaceAll('rangHumalis(', 'Dessin.rangHumalis(').replaceAll('rangAlterneHumalis(', 'Dessin.rangAlterneHumalis(').replaceAll('StyleHumalis.racine', 'StyleDessine.Racine').replaceAll('§', this.rangs.at(-1) ?? '0, 1');
  }

  private condition(si: Test): string {
    const champ = this.h.css.invalides.get(si);
    if (champ) return this.h.invalide(champ);
    const duParent = conditionDuParent(si), recue = duParent && this.recues?.nom(duParent);
    // La classe d'un bloc qui entoure l'appel (« avec style … si … ») : sa condition est reçue, ou se calcule ici.
    return conditionDEtat(si) ?? (recue ? `${recue}()` : (duParent && conditionDEtat(duParent.si)) ?? this.x.condition(duParent?.si ?? si));
  }

  /** Le style d'un élément, dans le cas où sont les conditions vraies (« avec style "choisi" si … »). */
  private style(entree: Pick<EntreeStyle, 'code' | 'selon'>, visible?: string): string {
    const choix = (i: number, k: number): string => {
      const { si, cas } = entree.selon!;
      if (i === si.length) return this.code(cas[k]!);
      const alors = choix(i + 1, k | (1 << i)), sinon = choix(i + 1, k);
      if (conditionDEtat(si[i]!) === TOUJOURS) return alors;
      return alors === sinon ? sinon : `(${this.condition(si[i]!)} ? ${alors} : ${sinon})`;
    };
    const lu = entree.selon ? choix(0, 0) : this.code(entree.code);
    return `() => ${visible !== undefined && this.h.visible(visible) ? `EstVisible(${chaineCs(visible)}) ? ${lu} : StyleDessine.Absent` : lu}`;
  }

  private ornement(entree: EntreeStyle, cle: 'avant' | 'apres'): string[] {
    const cas = entree.selon?.[cle];
    const lu = cas ? this.style({ code: entree.code, selon: { si: entree.selon!.si, cas } }) : entree[cle] !== undefined ? `() => ${this.code(entree[cle]!)}` : undefined;
    // « content: counter(rang) » : le rang de la ligne s'écrit à l'affichage.
    if (lu !== undefined && this.h.css.numerote([...(cas ?? []), entree[cle] ?? ''].join(' '))) return [`Dessin.Ornement(() => Dessin.numeroHumalis(${lu.replace(/^\(\) => /, '')}, ${this.code('§')}))`];
    return lu === undefined ? [] : [`Dessin.Ornement(${lu})`];
  }

  private avecOrnements(entree: EntreeStyle, contenu: string[]): string[] {
    return [...this.ornement(entree, 'avant'), ...contenu, ...this.ornement(entree, 'apres')];
  }

  /** « :hover », « :focus » : le style de l'élément et de son contenu suivent son état. */
  private avecEtat(n: NoeudVue, code: string): string {
    const numero = this.h.exact.etats.get(n), largeur = this.h.exact.largeurs.get(n), entree = this.h.exact.de(n);
    // « @container » : le bloc se mesure, et ce qu'il contient suit sa largeur.
    const mesure = largeur === undefined || !entree ? code : `Dessin.AvecLargeur(${this.style(entree)}, largeur${largeur} => ${decaler(code)})`;
    return numero === undefined ? mesure : `Dessin.AvecEtat(etat${numero} => ${decaler(mesure)}${this.h.css.appuis.has(n) ? ', appuiCss: true' : ''}${this.h.css.focusDistinct && n.type === 'bloc' ? ', groupe: true' : ''})`;
  }

  /** Les éléments d'une boîte, dans un tableau. */
  contenu(noeuds: NoeudVue[], boucles: string[] = [], formulaire?: string): string {
    return liste(this.elements(noeuds, boucles, formulaire));
  }

  private elements(noeuds: NoeudVue[], boucles: string[], formulaire?: string): string[] {
    const lus: string[] = [];
    for (let i = 0; i < noeuds.length; i++) {
      const n = noeuds[i]!;
      if (n.type === 'locale') {
        // Un calcul du bloc : une valeur suivie, lue là où elle sert ; le reste du bloc ne se refait pas avec elle.
        const nom = this.nom(n.nom);
        const valeur = this.x.expr(n.valeur);
        const reste = this.x.avec([[n.nom, { lire: `${nom}.Lire()` }]], () => this.contenu(noeuds.slice(i + 1), boucles, formulaire));
        lus.push(`Dessin.Zone(() =>\n{\n  var ${nom} = new Calcul(() => ${valeur});\n  return ${decaler(reste)};\n})`);
        break;
      }
      // « menu d'options » suit son bouton : il s'ouvre au clic, ou au clic droit si le bouton agit déjà.
      const suivant = noeuds[i + 1];
      const ecrits = this.noeud(n, boucles, formulaire);
      if (suivant?.type === 'bloc' && suivant.natif?.genre === 'options' && ecrits.length > 0) {
        i++;
        const agit = n.type !== 'element' || n.genre !== 'bouton' || this.h.clics(n.id) !== undefined || this.h.soumission(formulaire) !== undefined;
        const options = suivant.corps.filter((o): o is Element => o.type === 'element' && o.genre === 'bouton').map((o) => `(${this.h.texteDe(o)}, ${this.h.clics(o.id) ?? 'null'})`);
        ecrits.push(appel(agit ? 'Dessin.MenuDroit' : 'Dessin.Menu', [ecrits.pop()!, ...options]));
      }
      lus.push(...ecrits);
    }
    return lus;
  }

  private nom(nom: string): string {
    return this.profondeur > 0 ? this.x.nouveauNom(nomCs(nom).replace(/^@/, '')) : nomCs(nom);
  }

  private noeud(n: NoeudVue, boucles: string[], formulaire?: string): string[] {
    this.h.ligne(n);
    switch (n.type) {
      case 'condition': {
        const sinon = n.sinon.length ? `() => ${this.contenu(n.sinon, boucles, formulaire)}` : undefined;
        return [appel('Dessin.Si', [`() => ${this.x.condition(n.test)}`, `() => ${this.contenu(n.alors, boucles, formulaire)}`, sinon])];
      }
      case 'repetition': return [this.boucle(n, boucles, formulaire)];
      case 'composant': return this.composant(n, boucles, formulaire);
      case 'marqueur': case 'locale': case 'forme': return [];
      case 'element': {
        const lu = this.element(n, formulaire);
        return lu === undefined ? [] : [lu];
      }
      case 'bloc': {
        // « sur ordinateur : » : le bloc ne se voit pas, ses éléments sont ceux de la boîte qui l'entoure.
        if (n.genre === 'appareil') return appareilsDuBloc(n).includes('ordinateur') ? this.elements(n.corps, boucles, formulaire) : [];
        const lu = this.bloc(n, boucles, formulaire);
        return lu === undefined ? [] : [lu];
      }
      case 'formulaire': {
        const entree = this.h.exact.de(n);
        if (!entree) return this.elements(n.corps, boucles, n.id);
        if (entree.masque) return [];
        return [this.avecEtat(n, appel('Dessin.Boite', [this.style(entree, n.id), ...this.avecOrnements(entree, this.elements(n.corps, boucles, n.id))]))];
      }
      case 'widget': {
        const lu = this.widget(n, boucles, formulaire);
        return lu === undefined ? [] : [lu];
      }
      case 'fenetre': {
        const entree = this.h.exact.de(n), parties = this.h.exact.partiesDe(n);
        if (!entree || !parties) return this.ordinaire(n, boucles, formulaire);
        const { titre, description } = this.h.textesDeFenetre(n);
        const choix = `partie => partie switch { ${[...parties].map(([cle, code]) => `${chaineCs(cle)} => ${this.code(code)}`).join(', ')}, _ => StyleDessine.Racine }`;
// Son état (« :hover », « :focus ») est celui de la boîte posée par-dessus la page.
        const etat = this.h.exact.etats.get(n);
        return [this.avecEtat(n, appel('Dessin.Fenetre', [`Visibilite(${chaineCs(n.id)}, false)`, `() => ${titre}`, description === undefined ? 'null' : `() => ${description}`, String(n.obligatoire === true), this.style(entree), choix, `() => ${this.contenu(n.corps, boucles, formulaire)}`, ...(etat === undefined ? [] : [`etat: etat${etat}`])]))];
      }
      case 'graphique': {
        const entree = this.h.exact.de(n), parties = this.h.exact.partiesDe(n);
        if (!entree || !parties) return this.ordinaire(n, boucles, formulaire);
        if (entree.masque) return [];
        const { donnees, reglages } = this.h.graphique(n);
        const styles = `() => new()\n{\n  ${[...parties].map(([cle, code]) => `[${chaineCs(cle)}] = ${this.code(code)},`).join('\n  ')}\n}`;
        return [this.avecEtat(n, appel('GraphiquesDessines.Creer', [this.style(entree, n.id), ...donnees, styles, ...reglages]))];
      }
      case 'tableauDonnees': {
        const entree = this.h.exact.de(n), parties = this.h.exact.partiesDe(n);
        if (!entree || !parties) return this.ordinaire(n, boucles, formulaire);
        if (entree.masque) return [];
        const styles = `partie => partie switch { ${[...parties].map(([cle, code]) => `${chaineCs(cle)} => ${this.code(code)}`).join(', ')}, _ => StyleDessine.Racine }`;
        return [this.avecEtat(n, appel('TableauDessine.Creer', [this.style(entree, n.id), ...this.h.tableauDeDonnees(n), styles]))];
      }
      default: return this.ordinaire(n, boucles, formulaire);
    }
  }

  /** Ce que le CSS ne dessine pas encore garde l'allure de Windows, à sa place dans la page. */
  private ordinaire(n: NoeudVue, boucles: string[], formulaire?: string): string[] {
    const code = this.h.ordinaire(n, boucles, formulaire);
    if (code === undefined) return [];
    // Une fenêtre ne prend aucune place : elle s'ouvre par-dessus la page.
    if (n.type === 'fenetre') return [code];
    if (n.type !== 'sousPage') {
      const nom = n.type === 'bloc' ? `le bloc « ${n.genre} »` : 'genre' in n && typeof n.genre === 'string' ? `« ${n.genre} »` : `« ${n.type} »`;
      this.h.avertir(`page dessinée : ${nom} n'est pas encore dessiné par le CSS sur Windows ; il garde l'allure de Windows.`, 'ligne' in n && typeof n.ligne === 'number' ? n.ligne : 1);
    }
    const entree = this.h.exact.de(n);
    if (entree?.masque) return [];
    return [entree ? appel('Dessin.Ordinaire', [this.style(entree), code]) : code];
  }

  private boucle(n: Extract<NoeudVue, { type: 'repetition' }>, boucles: string[], formulaire?: string): string {
    const nom = this.nom(n.variable), rang = this.x.nouveauNom('Rang'), total = this.x.nouveauNom('Total');
    if (n.rang) this.h.rang(n.rang, `(double)(${rang} + 1)`);
    const aChamps = this.h.boucleAChamps(n), dans = this.h.ligneIci();
    if (aChamps) this.h.poserLigne(aChamps.cle);
    this.rangs.push(`${rang}, ${total}`);
    const corps = this.x.avec([[n.variable, { lire: nom, locale: nom }]], () => this.contenu(n.corps, [...boucles, n.variable, ...(n.rang ? [n.rang] : [])], formulaire));
    this.rangs.pop();
    if (aChamps) this.h.poserLigne(dans);
    const source = this.x.expr(n.liste);
    const fixes = ['rang', 'total'].filter((_, k) => !new RegExp(`\\b${[rang, total][k]}\\b`).test(corps)).map((mot) => `${mot}: false`);
    if (n.deplacement) {
      const signal = n.liste.type === 'variable' ? this.h.signal(n.liste.nom) : undefined;
      if (!signal) this.h.avertir("« avec deplacement » ne s'applique qu'à une variable de liste : ici, les éléments ne se déplacent pas.", n.ligne);
      else if (n.liste.type === 'variable') {
        const surOrdre = this.h.ordre(n.liste.nom);
        return appel('Dessin.PourDeplacable', aChamps
          ? [signal, `() => ${aChamps.suivi}.Suivre(${source}, ${dans ?? 'null'})`, `(${nom}, ${rang}, ${total}) => ${aChamps.suivi}.Ligne(${dans ?? 'null'}, ${rang}, ${aChamps.cle} => ${corps})`, ...(surOrdre ? [`surOrdre: ${surOrdre}`] : [])]
          : [signal, `() => ${source}`, `(${nom}, ${rang}, ${total}) => ${corps}`, ...(surOrdre ? [`surOrdre: ${surOrdre}`] : []), ...fixes]);
      }
    }
    return appel('Dessin.Pour', aChamps
      ? [`() => ${aChamps.suivi}.Suivre(${source}, ${dans ?? 'null'})`, `(${nom}, ${rang}, ${total}) => ${aChamps.suivi}.Ligne(${dans ?? 'null'}, ${rang}, ${aChamps.cle} => ${corps})`]
      : [`() => ${source}`, `(${nom}, ${rang}, ${total}) => ${corps}`, ...fixes]);
  }

  private composant(n: Appel, boucles: string[], formulaire?: string): string[] {
    const composant = this.h.css.composants.get(n.nom);
    if (!composant) {
      const natif = this.h.composantNatif(n);
      if (natif === undefined) return [];
      const entree = this.h.exact.de(n);
      return [entree && !entree.masque ? appel('Dessin.Ordinaire', [this.style(entree), natif]) : natif];
    }
    if (this.h.exact.de(n)) {
      this.h.avertir(`page dessinée : le composant « ${n.nom} » se contient lui-même ; au-delà de huit niveaux, il garde l'allure de Windows.`, n.ligne);
      return this.ordinaire(n, boucles, formulaire);
    }
    const valeur = (nom: string): string => {
      const donnee = n.proprietes.find((p) => p.nom === nom)?.valeur as Valeur | undefined;
      return donnee ? this.x.expr(donnee) : '(object?)null';
    };
    if (!composantDessinable(composant)) {
      const donnees = this.h.css.conditionsDonnees(this.h.exact, n);
      const args = [...composant.parametres.map((p) => `() => ${valeur(p.nom)}`), ...donnees.map((c) => `() => ${this.condition(c as unknown as Test)}`), ...(this.rangs.length ? [`placeDessin: (${this.rangs.at(-1)})`] : [])];
      return [`Dessin.Composant(() => new ${this.h.demander(n, composant, new ConditionsRecues(donnees))}(${args.join(', ')}))`];
    }
    // Sans données à lui : son contenu est écrit ici, ses paramètres lus là où il est appelé.
    const lieux = composant.parametres.map((p): [string, Lieu] => [p.nom, { lire: `(${valeur(p.nom)})` }]);
    const titreAvant = this.titreVu;
    this.titreVu = false;
    this.profondeur++;
    try {
      return this.x.avec(lieux, () => this.elements(contenuDeLAppel(n, composant), boucles, formulaire));
    } finally { this.profondeur--; this.titreVu = titreAvant; }
  }

  private bloc(recu: Bloc, boucles: string[], formulaire?: string): string | undefined {
    const bouton = boutonDuBloc(recu), n = sansBoutonDuBloc(recu);
    // Le CSS est rangé sous le bloc tel que la page l'écrit.
    const entree = this.h.exact.de(recu) ?? this.h.exact.de(n);
    if (n.natif || !BOITES.includes(n.genre) || !entree) return this.ordinaire(recu, boucles, formulaire)[0];
    if (entree.masque) return undefined;
    const lu = this.style(entree, n.id);
    // « largeur reglable dans l » : la boîte reçoit la largeur choisie, et son bord après son contenu.
    const signal = n.largeurReglable !== undefined ? this.h.signal(n.largeurReglable) : undefined, trait = (this.h.exact.partiesDe(recu) ?? this.h.exact.partiesDe(n))?.get('poignee');
    const contenu = [...this.avecOrnements(entree, this.elements(n.corps, boucles, formulaire)), ...(signal ? ['bord'] : [])];
    const style = signal ? 'style' : lu;
    let code = defilementDe(n.options)?.depuisLeBas
      ? appel('Dessin.Fil', [style, n.id !== undefined && this.h.suitLesFils ? `FilsHumalis.Fil(${chaineCs(n.id)})` : 'null', ...contenu])
      : menuGarde(recu) ? appel('Dessin.Menu', [chaineCs(menuGarde(recu)!), style, ...contenu]) : appel('Dessin.Boite', [style, ...contenu]);
    if (signal) code = appel('Dessin.Reglable', [lu, `() => ${signal}.Lire()`, `n => ${signal}.Ecrire(n)`, String(n.largeurDeDepart ?? 'null'), `() => ${n.nomDuBord ? this.x.enTexte(n.nomDuBord) : this.h.message('Régler la largeur')}`, chaineCs(`largeur_ligne_${n.ligne}`), `(style, bord) => ${code}`, ...(trait ? [`trait: () => ${this.code(trait)}`] : []), ...(n.aideDuBord ? [`aide: () => ${this.x.enTexte(n.aideDuBord)}`] : [])]);
    if (bouton) code = appel('Dessin.Cliquable', [code, this.h.texteDe(bouton), this.h.clics(bouton.id) ?? 'null', chaineCs(bouton.id)]);
    else if (n.id !== undefined) code = `Dessin.Nommer(${code}, ${chaineCs(n.id)})`;
    const region = n.classes.includes('humalis-barre-laterale') ? 'entete' : ['menu', 'entete', 'pied'].includes(n.genre) ? n.genre : undefined;
    if (region) code = `Dessin.Region(${code}, ${chaineCs(region)})`;
    const gestes = this.h.gestes(n.id);
    if (gestes) code = `UI.Glisser(${code}, ${gestes})`;
    // « display: contents » : la boîte s'efface, ses enfants se rangent dans celle d'au-dessus.
    if (!signal && !bouton && n.id === undefined && !gestes && n.ancre === undefined && entree.selon === undefined && this.h.exact.etats.get(recu) === undefined && this.h.exact.largeurs.get(recu) === undefined && this.h.css.sEffaceToujours(entree.code)) return `new FragmentDessin(${contenu.join(', ')})`;
    if (!signal && this.h.css.sEfface(JSON.stringify([entree.code, entree.selon?.cas ?? []]))) code = `Dessin.Si(() => ((Func<StyleDessine>)(${lu}))().D == "contents", () => ${liste(contenu)}, () => new object?[] { ${code} })`;
    if (n.ancre !== undefined) code = `Routeur.Ancre(${chaineCs(n.ancre)}, ${code})`;
    return this.avecEtat(recu, code);
  }

  /** Le nom d'une icône qu'une condition choisit. */
  private choixDIcone(choix: Valeur): string {
    return codeDuChoix(choix, (t) => this.x.condition(t), (nom) => chaineCs(nom), (c, a, b) => `(${c} ? ${a} : ${b})`);
  }

  /** L'icône d'un élément, avec le nom qu'une condition peut choisir. */
  private icone(n: Element): string[] {
    const r = n.reglages;
    if (!r?.icone) return [];
    const entree = this.h.exact.icone(n);
    const nom = r.iconeValeur ? this.choixDIcone(r.iconeValeur) : chaineCs(r.icone);
    return [`Dessin.Icone(${entree ? this.style(entree) : '() => StyleDessine.Plein'}, () => ${nom})`];
  }

  /** Un texte mis en forme : le CSS donne l'allure de son code. */
  private miseEnForme(n: Element, id: string): string {
    const parties = this.h.exact.partiesDe(n);
    if (!parties) return `TexteMisEnForme.Vue(${this.h.texteDe(n)}, ${id})`;
    return `TexteMisEnFormeDessine.Vue(${this.h.texteDe(n)}, ${id}, () => new[] { ${PARTIES_DU_CODE.map((cle) => this.code(parties.get(`mef-${cle}`)!)).join(', ')} })`;
  }

  private titre(n: Element): number {
    if (n.genre === 'titre') {
      const lu = n.niveau ?? (this.titreVu ? 2 : 1);
      this.titreVu = true;
      return Math.min(6, Math.max(1, lu));
    }
    return n.genre === 'soustitre' ? Math.min(6, Math.max(1, n.niveau ?? 2)) : 0;
  }

  private element(n: Element, formulaire?: string): string | undefined {
    const entree = this.h.exact.de(n);
    if (n.genre === 'champ') return this.champ(n, formulaire);
    if (!entree) return this.ordinaire(n, [], formulaire)[0];
    if (entree.masque) return undefined;
    const niveauTitre = this.titre(n);
    const style = this.style(entree, n.id), id = chaineCs(n.id), clics = this.h.clics(n.id), survols = this.h.survols(n.id);
    const marques = aDesMarques(n) ? this.h.exact.partiesDe(n) : undefined;
    const contenuTexte = (nu: string): string[] => [...this.icone(n), ...(n.reglages?.seule && n.reglages.icone ? [] : [n.miseEnForme ? `Dessin.Riche(${nu}, ${this.miseEnForme(n, id)})` : marques ? `Dessin.Marque(${nu}, ${this.h.texteDe(avecMarques(n))}, () => ${this.code(marques.get('accent')!)}, () => ${this.code(marques.get('code')!)}, ${niveauTitre})` : `Dessin.Texte(${nu}, ${this.h.texteDe(n)}${niveauTitre ? `, titre: ${niveauTitre}` : ''})`])];
    const nu = this.style(entree);
    let code: string;
    switch (n.genre) {
      case 'titre': case 'soustitre': case 'texte':
        code = `Dessin.Nommer(${appel('Dessin.Boite', [style, ...this.avecOrnements(entree, contenuTexte(nu))])}, ${id})`;
        if (clics) code = `Dessin.AuClic(${code}, ${clics})`;
        break;
      case 'image':
        code = `Dessin.Image(${style}, ${this.h.image(n)})`;
        if (clics) code = `Dessin.AuClic(${code}, ${clics})`;
        break;
      case 'bouton': case 'lien': {
        const lien = n.genre === 'lien';
        const action = lien ? this.h.actionDuLien(n) : clics ?? this.h.soumission(formulaire);
        // Un lien vers la page ouverte a le style que le CSS donne à « .humalis-actif ».
        const ici = lien && entree.actif && n.cible !== undefined ? `() => Routeur.EstOuverte(${chaineCs(n.cible)}) ? ${this.code(entree.actif)} : ${style.replace(/^\(\) => /, '')}` : style;
        const desactive = n.desactive === undefined ? undefined : `desactive: () => ${n.desactive === true ? 'true' : this.x.condition(n.desactive)}`;
        const enfonce = n.enfonce === undefined ? undefined : `enfonce: () => ${n.enfonce === true ? 'true' : this.x.condition(n.enfonce)}, etatEnfonce: ${this.h.libelleEnfonce()}${n.ouvrant ? `, ouvrant: ${chaineCs(n.ouvrant)}` : ''}`;
        code = appel('Dessin.Bouton', [ici, this.h.description(n) ?? this.h.texteDe(n), action ?? 'null', id, liste(this.avecOrnements(entree, contenuTexte(ici.replace(/EstVisible\("[^"]*"\) \? (.*) : StyleDessine\.Absent$/, '$1')))), desactive, lien ? 'lien: true' : undefined, enfonce]);
        break;
      }
      default: return this.ordinaire(n, [], formulaire)[0];
    }
    if (survols) code = `UI.AuSurvol(${code}, ${survols})`;
    if (n.ancre !== undefined) code = `Routeur.Ancre(${chaineCs(n.ancre)}, ${code})`;
    return this.avecEtat(n, code);
  }

  /** Un champ : son <label>, le libellé et la saisie, chacun dans la boîte du CSS, comme sur le site. */
  private champ(n: Element, formulaire?: string): string | undefined {
    const label = this.h.exact.enveloppe(n), saisie = this.h.exact.de(n);
    const sorte = n.saisie?.sorte ?? 'texte';
    if (!saisie) return this.ordinaire(n, [], formulaire)[0];
    const parties = this.h.exact.partiesDe(n);
    if (sorte === 'choix' && parties?.has('radio')) {
      const styles = ['legende', 'libelleRadio', 'radio', 'radioCoche'].map(c => `() => ${this.code(parties.get(c)!)}`);
      return this.avecEtat(n, appel('Dessin.ChoixDessine', [this.style(saisie, n.id), ...styles, this.h.saisie(n, formulaire)]));
    }
    if (sorte === 'choix' || !label) return this.avecEtat(n, appel('Dessin.Ordinaire', [this.style(saisie, n.id), this.h.ordinaire(n, [], formulaire)]));
    if (label.masque) return undefined;
    const style = this.style(saisie), libelle = this.x.enTexte(n.contenu);
    const span = this.h.exact.libelle(n), etoile = this.h.exact.etoileCachee(n) ? undefined : this.h.exact.etoile(n);
    const texteLibelle = `() => ${this.code(span?.texte ?? label.texte)}`;
    const texte = span?.masque ? [] : etoile ? [`Dessin.Boite(${texteLibelle}, Dessin.Texte(${texteLibelle}, () => ${libelle}), Dessin.Texte(() => ${this.code(etoile)}, () => " *"))`] : [`Dessin.Texte(${texteLibelle}, () => ${libelle})`];
    const indice = n.saisie?.indiceValeur ? this.x.enTexte(n.saisie.indiceValeur) : n.saisie?.indiceLangues?.length ? `Langues.T(${n.saisie.indiceLangues.map((l) => `(${chaineCs(l.code)}, ${chaineCs(l.texte)})`).join(', ')})` : n.saisie?.indice !== undefined ? chaineCs(n.saisie.indice) : 'null';
    const lu = this.h.saisie(n, formulaire), oeil = this.h.exact.oeil(n);
    const controle = sorte === 'case' ? (n.saisie?.interrupteur ? `Dessin.Interrupteur(${style}, ${lu})` : `Dessin.Case(${style}, ${lu})`)
      : sorte === 'liste' ? `Dessin.Liste(${style}, ${lu}, ${indice === 'null' ? this.h.message('Choisissez…') : indice})`
        : sorte === 'date' ? `Dessin.Ordinaire(${style}, ${lu})`
          : sorte === 'heure' ? `Dessin.Heure(${style}, ${lu}, ${indice})`
            : `Dessin.Saisie(${style}, ${lu}, ${indice}${sorte === 'texteLong' ? ', 4' : sorte === 'code' ? ', 12' : ''}${oeil === undefined ? '' : `, oeil: () => ${this.code(oeil)}`})`;
    const pseudo = (code: string | undefined) => (code === undefined ? [] : [`Dessin.Ornement(() => ${this.code(code)})`]);
    const styleLabel = `() => ${this.h.visible(n.id) ? `EstVisible(${chaineCs(n.id)}) ? ${this.code(label.code)} : StyleDessine.Absent` : this.code(label.code)}`;
    // Sur le web, la case vient avant son libellé, la saisie après.
    const dedans = sorte === 'case' ? [controle, ...texte] : [...texte, controle];
    return this.avecEtat(n, appel(sorte === 'case' ? 'Dessin.Etiquette' : 'Dessin.Boite', [styleLabel, ...pseudo(label.avant), ...dedans, ...pseudo(label.apres)]));
  }

  private widget(n: Widget, boucles: string[], formulaire?: string): string | undefined {
    const entree = this.h.exact.de(n);
    if (entree?.masque) return undefined;
    if (entree && n.genre === 'icone') {
      const nom = n.reglages.iconeValeur ? this.choixDIcone(n.reglages.iconeValeur) : n.reglages.icone !== undefined ? chaineCs(n.reglages.icone) : this.x.enTexte(n.contenu);
      return this.avecEtat(n, `Dessin.Icone(${this.style(entree, n.id)}, () => ${nom}${n.reglages.descriptionValeur ? `, () => ${this.x.enTexte(n.reglages.descriptionValeur)}` : n.reglages.descriptionLangues?.length ? `, () => Langues.T(${n.reglages.descriptionLangues.map((l) => `(${chaineCs(l.code)}, ${chaineCs(l.texte)})`).join(', ')})` : n.reglages.description !== undefined ? `, () => ${chaineCs(n.reglages.description)}` : ''})`);
    }
    if (entree && n.genre === 'badge') {
      const style = this.style(entree, n.id);
      return this.avecEtat(n, `Dessin.Boite(${style}, Dessin.Texte(${style}, () => ${this.x.enTexte(n.contenu)}))`);
    }
    if (entree && n.genre === 'chargement') {
      const ecrit = n.contenu.type !== 'texte' || n.contenu.parties.length > 0;
      return this.avecEtat(n, `Dessin.Chargement(${this.style(entree, n.id)}, () => ${ecrit ? this.x.enTexte(n.contenu) : this.h.message('Chargement')}, ${ecrit})`);
    }
    if (entree && n.genre === 'avatar') {
      const nu = this.style(entree);
      const clics = n.nom !== undefined ? this.h.clics(n.id) : undefined;
      const nom = n.reglages.descriptionValeur ? this.x.enTexte(n.reglages.descriptionValeur)
        : n.reglages.descriptionLangues?.length ? `Langues.T(${n.reglages.descriptionLangues.map((l) => `(${chaineCs(l.code)}, ${chaineCs(l.texte)})`).join(', ')})`
        : n.reglages.description !== undefined ? chaineCs(n.reglages.description)
        : this.x.enTexte(n.nomLu ?? n.contenu);
      if (!n.reglages.photo) {
        const texte = `Dessin.Texte(${nu}, () => V.Initiales(${this.x.expr(n.contenu)}))`;
        const code = clics ? `Dessin.Bouton(${this.style(entree, n.id)}, () => ${nom}, ${clics}, ${chaineCs(n.id)}, new object?[] { ${texte} })` : `Dessin.Boite(${this.style(entree, n.id)}, ${texte})`;
        return this.avecEtat(n, code);
      }
      return this.avecEtat(n, appel('Dessin.Avatar', [
        this.style(entree, n.id),
        nu,
        `() => ${nom}`,
        `() => V.Initiales(${this.x.expr(n.contenu)})`,
        `() => ${this.h.sourceMedia(n.reglages.photo)}`,
        chaineCs(n.id),
        ...(clics ? [`clic: ${clics}`] : []),
      ]));
    }
    const choix = n.genre === 'fichier' ? this.h.exact.boutonFichier(n) : undefined;
    if (entree && choix) {
      const choixStyle = choix as typeof choix & { selon?: EntreeStyle['selon'] };
      const nu = choix.survol ? `() => survole.survol ? ${this.code(choix.survol)} : ${this.code(choix.code)}` : this.style(choixStyle), nom = `() => ${this.x.enTexte(n.contenu)}`;
      const mot = n.reglages.icone !== undefined ? `Dessin.Icone(${nu}, () => ${chaineCs(n.reglages.icone)})` : `Dessin.Texte(${nu}, ${nom})`;
      const dedans = this.avecOrnements({ masque: false, ...choixStyle }, [mot]);
      const parties = this.h.partiesFichier?.(n);
      const sig = this.h.signal(n.fichier!.variable)!;
      const morceauxListe = n.reglages.icone !== undefined || parties?.liste?.masque
        ? []
        : parties?.liste
          ? [`Dessin.Si(() => Fichiers.TexteChoisi(${sig}).Length > 0, () => new object?[] { Dessin.Boite(${this.style(parties.liste)}, Dessin.Texte(${this.style(parties.liste)}, () => Fichiers.TexteChoisi(${sig}))) })`]
          : [`Fichiers.Nom(${sig})`];
      const avecErreur = parties?.erreur !== undefined;
      const code = this.h.fichier(n, `ouvrir => ${choix.survol ? 'Dessin.AvecEtat(survole => ' : ''}Dessin.Bouton(${nu}, ${nom}, ouvrir, ${chaineCs(n.id)}, new object?[] { ${dedans.join(', ')} })${choix.survol ? ')' : ''}`, avecErreur ? 'hErrFichier' : undefined);
      if (code === undefined) return undefined;
      const morceauxErreur = parties?.erreur && !parties.erreur.masque
        ? [`Dessin.Si(() => V.T(hErrFichier.Lire()).Length > 0, () => new object?[] { Dessin.Alerte(${this.style(parties.erreur)}, () => V.T(hErrFichier.Lire())) })`]
        : [];
      const boite = appel('Dessin.Boite', [this.style(entree, n.id), code, ...morceauxListe, ...morceauxErreur]);
      return this.avecEtat(n, avecErreur ? `Fichiers.AvecErreur(hErrFichier => ${boite})` : boite);
    }
    if (entree && n.genre === 'progression') {
      const maximum = n.maximumValeur ? this.x.enNombre(n.maximumValeur) : String(n.maximum ?? 100);
      const nom = n.reglages.descriptionValeur ? this.x.enTexte(n.reglages.descriptionValeur) : chaineCs(n.reglages.description ?? 'Progression');
      return this.avecEtat(n, `Dessin.Jauge(${entree.parValeur ? `Dessin.StyleParValeur(${this.style(entree, n.id)}, () => ${this.x.enNombre(n.contenu)}, ${entree.parValeur.map(([v, code]) => `(${v}, () => ${this.code(code)})`).join(', ')})` : this.style(entree, n.id)}, () => ${this.x.enNombre(n.contenu)}, () => ${maximum}, () => ${nom})`);
    }
    const parties = this.h.exact.partiesDe(n);
    if (entree && parties && n.genre === 'compteur') {
      const code = this.h.compteur(n, `${this.style(entree, n.id)}, ${['moins', 'valeur', 'plus'].map((cle) => `() => ${this.code(parties.get(cle)!)}`).join(', ')}, `);
      if (code) return this.avecEtat(n, code);
    }
    return this.ordinaire(n, boucles, formulaire)[0];
  }
}
