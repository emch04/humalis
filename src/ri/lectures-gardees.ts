/**
 * « pages gardees sur l'appareil » : quelles lectures se gardent, comment chacune se montre, et ce qui se prépare d'avance.
 * Le compilateur connaît les lectures de chaque page : rien à écrire page par page, et ce qui est gardé a toujours la forme
 * que la page relira.
 *
 * Chaque lecture gardée porte `garde` :
 *  - `montrer` : ce qui est gardé s'affiche tout de suite, le serveur répond derrière, la variable change si la réponse a changé ;
 *  - `rejouer` : la suite du chargement se sert de la réponse ; si elle a changé, le chargement se rejoue avec les réponses neuves ;
 *  - `peindre` : la suite envoie quelque chose ; ce qui est gardé s'affiche, mais la suite attend le serveur ;
 *  - `noter` : une lecture faite par un geste ; le serveur d'abord, ce qui est gardé seulement sans réseau ;
 *  - `preparer` : dans une préparation (`Application.preparations`), une à la fois, rien si la réponse est encore fraîche.
 */
import type { Action, Application, Calcul, ComposantHumalis, Ecran, Gestionnaire, NoeudVue, Valeur } from './types.js';

type Requete = Extract<Action, { type: 'requete' }>;
type Objet = Record<string, unknown>;

/** La connexion, les codes et les clés d'accès : jamais sur l'appareil. */
const RESERVEE = /^\/?auth(\/|$)/;

/** Ce qu'un chargement peut refaire sans conséquence : rien ne part, rien ne s'ajoute deux fois. */
const REJOUABLES = new Set(['affectation', 'ajout', 'retrait', 'locale', 'si', 'repetition', 'repeter', 'tantQue', 'selon', 'essayer', 'enMemeTemps', 'arreter', 'passer', 'nombreIcone', 'visibilite', 'navigation', 'message', 'remplirChamp', 'viderChamp', 'note']);

const objets = (v: unknown, voir: (o: Objet) => boolean | void): void => {
  if (Array.isArray(v)) for (const x of v) objets(x, voir);
  else if (v && typeof v === 'object') {
    if (voir(v as Objet) === false) return;
    for (const x of Object.values(v)) objets(x, voir);
  }
};

/** « {projet.id} » dans un texte : la variable est « projet ». */
const tete = (nom: string): string => nom.split('.', 1)[0]!;

/** La variable est lue quelque part dans ces actions (sa valeur, l'état de sa requête, ou dans un texte). */
function lue(v: unknown, nom: string): boolean {
  let oui = false;
  objets(v, (o) => {
    if ((o.type === 'variable' && o.nom === nom) || (o.type !== 'repetition' && typeof o.variable === 'string' && tete(o.variable) === nom)) oui = true;
    return !oui;
  });
  return oui;
}

const chargements = (e: Ecran): Gestionnaire[] => e.gestionnaires.filter((g) => g.declencheur === 'chargement');

const corpsDe = (a: Action): Action[][] => {
  switch (a.type) {
    case 'si': return [a.alors, a.sinon];
    case 'essayer': return [a.corps, a.siErreur];
    case 'selon': return [...a.cas.map((c) => c.corps), a.sinon];
    case 'repetition': case 'repeter': case 'tantQue': case 'enMemeTemps': return [a.corps];
    default: return [];
  }
};

/** L'adresse écrite, sans ses valeurs : « organisations/{organisation}/accueil ». */
const modele = (r: Requete): string => `${r.source ?? ''} ${r.adresse.replace(/^\//, '')}`;

export function garderLesLectures(application: Application): Application {
  const gardees = application.pagesGardees;
  if (!gardees) return application;
  const composants = new Map(application.composants.map((c) => [c.nom, c]));
  const avecSession = new Set(application.sources.filter((s) => s.session).map((s) => s.nom));
  // Les pages « jamais », et les composants qu'elles seules emploient : rien de ce qu'elles lisent ne se garde.
  const exclues = ecransJamais(application, composants, new Set(gardees.jamais));
  const jamais = new Set<string>();
  for (const e of exclues) objets([e.gestionnaires, e.vue], (o) => { if (o.type === 'requete') jamais.add(modele(o as unknown as Requete)); });
  // Une adresse que lit aussi le chargement d'une autre page (la liste des projets) se garde pour cette page-là.
  for (const e of [...application.ecrans, ...application.composants]) {
    if (!exclues.has(e)) for (const g of chargements(e)) parcourir(g.actions, (a) => { if (a.type === 'requete') jamais.delete(modele(a)); });
  }

  /** Une lecture simple du serveur de l'application, ou d'une source avec session, hors des pages « jamais ». */
  const gardable = (a: Action): a is Requete =>
    a.type === 'requete' && a.mode !== 'envoyer' && a.resultat !== undefined && !a.corps && !a.rend && !a.suite?.length &&
    (a.source === undefined || avecSession.has(a.source)) && !RESERVEE.test(a.adresse) && !jamais.has(modele(a));

  // Les adresses lues au chargement d'une page ou d'un composant : un geste ne garde que celles-là (révéler un code ne laisse rien).
  const auChargement = new Set<string>();
  const ecrans: Ecran[] = [...application.ecrans, ...application.composants].filter((e) => !exclues.has(e));
  for (const e of ecrans) for (const g of chargements(e)) parcourir(g.actions, (a) => { if (gardable(a)) auChargement.add(modele(a)); });

  for (const e of ecrans) for (const g of chargements(e)) {
    marquer(g.actions, gardable);
    // Au retour du serveur, tout le chargement se refait.
    if (application.sources.some((s) => s.session) && rejouable(g.actions)) g.relisible = true;
  }
  if (application.sources.some((s) => s.session)) for (const e of [...application.ecrans, ...application.composants]) for (const g of chargements(e)) {
    if (!g.relisible) g.reprenable = true;
    effacerLesEchecs(g.actions, e, application);
  }
  objets([ecrans, application.disposition], (o) => {
    const a = o as unknown as Action;
    if (a.type === 'requete' && a.garde === undefined && gardable(a) && auChargement.has(modele(a))) a.garde = 'noter';
  });

  const preparations = gardees.preparer.flatMap((nom) => {
    const page = application.ecrans.find((e) => e.nom === nom);
    const actions = page ? new Preparation(application, composants, gardable).page(page, ouvertures(application, page)) : [];
    return actions.length ? [{ page: nom, actions }] : [];
  });
  return { ...application, ...(preparations.length ? { preparations } : {}) };
}

/** Les liens de l'application vers une page à filtres : « vers "parametres" avec vue "equipe" » ouvre une vue de plus, à préparer aussi. */
function ouvertures(application: Application, page: Ecran): Map<string, Set<string>> {
  const vues = new Map<string, Set<string>>();
  if (!page.filtres?.length) return vues;
  const ecrite = (v: unknown): string | undefined => {
    const parties = (v as { type?: string; parties?: { texte?: string }[] } | undefined)?.type === 'texte' ? (v as { parties: { texte?: string }[] }).parties : undefined;
    return parties?.length === 1 ? parties[0]!.texte : undefined;
  };
  objets([application.ecrans, application.composants, application.disposition], (o) => {
    const arguments_ = o.arguments as { nom: string; valeur: Valeur }[] | undefined;
    if (!Array.isArray(arguments_) || arguments_.length !== 1) return;
    if ((o.type === 'navigation' ? ecrite(o.ecran) : o.cible) !== page.nom) return;
    const [{ nom, valeur }] = arguments_ as [{ nom: string; valeur: Valeur }], texte = ecrite(valeur);
    if (!texte || !page.filtres!.some((f) => f.nom === nom)) return;
    const dejaVues = vues.get(nom) ?? new Set<string>();
    if (dejaVues.size < VUES_AU_PLUS) dejaVues.add(texte);
    vues.set(nom, dejaVues);
  });
  return vues;
}

/** Toutes les actions, les minuteries non comprises : elles repartent seules, et lisent le serveur d'abord. */
function parcourir(actions: Action[], voir: (a: Action) => void): void {
  for (const a of actions) {
    voir(a);
    for (const c of corpsDe(a)) parcourir(c, voir);
  }
}

/** Les pages « jamais » et les composants qu'elles seules emploient. */
function ecransJamais(application: Application, composants: Map<string, ComposantHumalis>, jamais: Set<string>): Set<Ecran> {
  const atteints = (depart: Ecran[]): Set<Ecran> => {
    const vus = new Set<Ecran>();
    const voir = (e: Ecran): void => {
      if (vus.has(e)) return;
      vus.add(e);
      objets(e.vue, (o) => { const c = o.type === 'composant' ? composants.get(o.nom as string) : undefined; if (c) voir(c); });
    };
    depart.forEach(voir);
    return vus;
  };
  const ailleurs = atteints(application.ecrans.filter((e) => !jamais.has(e.nom)));
  return new Set([...atteints(application.ecrans.filter((e) => jamais.has(e.nom)))].filter((e) => !ailleurs.has(e)));
}

/** Comment chaque lecture d'un chargement se montre, selon ce que la suite fait de sa réponse. */
function marquer(actions: Action[], gardable: (a: Action) => a is Requete): void {
  const sur = rejouable(actions);
  const suite = (corps: Action[], apres: Action[]): void => {
    corps.forEach((a, i) => {
      const reste = [...corps.slice(i + 1), ...apres];
      if (gardable(a)) a.garde = !lue(reste, a.resultat!) ? 'montrer' : sur ? 'rejouer' : 'peindre';
      // Dans une boucle, le tour suivant relit le début.
      const boucle = a.type === 'repetition' || a.type === 'repeter' || a.type === 'tantQue';
      for (const c of corpsDe(a)) suite(c, boucle ? [a, ...reste] : reste);
    });
  };
  suite(actions, []);
}

const MARQUE = 'echec_du_chargement_';
/**
 * Un chargement qui se refait (au retour du serveur) repart sur une page où son « si erreur » a déjà écrit : « Impossible de charger »
 * resterait à côté de la liste revenue. Chaque « essayer » se souvient qu'il a échoué ; réussi ensuite, il rend leur valeur de départ aux
 * variables que seul son échec avait changées. Un premier chargement réussi, lui, ne touche à rien.
 */
function effacerLesEchecs(actions: Action[], ecran: Ecran, application: Application): void {
  const essais: Extract<Action, { type: 'essayer' }>[] = [];
  parcourir(actions, (a) => { if (a.type === 'essayer' && !a.implicite) essais.push(a); });
  const ecrites = (corps: Action[], sauf?: Action[]): Set<string> => {
    const noms = new Set<string>();
    const voir = (liste: Action[]): void => {
      if (liste === sauf) return;
      for (const a of liste) {
        if (a.type === 'affectation') noms.add(tete(a.nom));
        if (a.type === 'requete' && a.resultat !== undefined) noms.add(a.resultat);
        if (a.type === 'ajout' || a.type === 'retrait') noms.add(tete(a.liste));
        for (const c of corpsDe(a)) voir(c);
      }
    };
    voir(corps);
    return noms;
  };
  for (const essai of essais) {
    if (JSON.stringify(essai.siErreur).includes(MARQUE)) continue;
    const ailleurs = ecrites(actions, essai.siErreur);
    const etats = [...ecrites(essai.siErreur)].filter((nom) => !ailleurs.has(nom))
      .map((nom) => ecran.etat.find((v) => v.nom === nom) ?? application.partages.find((v) => v.nom === nom))
      .filter((v): v is NonNullable<typeof v> => v !== undefined && !v.lectureSeule && !v.locale);
    if (etats.length === 0) continue;
    const marque = `${MARQUE}${ecran.etat.length + 1}`;
    ecran.etat.push({ nom: marque, type: { genre: 'booleen' }, initiale: FAUX, ligne: essai.ligne ?? ecran.ligne ?? 1 });
    essai.siErreur.unshift({ type: 'affectation', nom: marque, valeur: VRAI });
    essai.corps.push({ type: 'si', test: { gauche: { type: 'variable', nom: marque }, operateur: 'vrai' }, alors: [{ type: 'affectation', nom: marque, valeur: FAUX }, ...etats.map((v): Action => ({ type: 'affectation', nom: v.nom, valeur: v.initiale }))], sinon: [] });
  }
}

/** Rejouer ce chargement donne le même état : aucun envoi, et rien qui s'ajoute à ce qui est déjà là. */
export function rejouable(actions: Action[]): boolean {
  let oui = true;
  const posees = new Set<string>();
  parcourir(actions, (a) => {
    if (a.type === 'requete' ? a.mode === 'envoyer' || !!a.corps || !!a.suite?.length : !REJOUABLES.has(a.type)) oui = false;
    if (a.type === 'locale') posees.add(a.nom);
    if (a.type === 'repetition') posees.add(a.variable);
    if (a.type === 'affectation') {
      const partielle = a.champs?.length || a.position || a.cle;
      if (!partielle && !lue(a.valeur, a.nom)) posees.add(a.nom);
      else if (!partielle && !posees.has(a.nom)) oui = false;
    }
    if ((a.type === 'ajout' && !a.unique || a.type === 'retrait') && !posees.has(a.liste)) oui = false;
  });
  return oui;
}

/** Une page se prépare sous ses vues écrites dans l'application, jusqu'à ce nombre. */
const VUES_AU_PLUS = 24;

const VIDE: Valeur = { type: 'rien' } as Valeur;
const FAUX: Valeur = { type: 'booleen', valeur: false } as Valeur;
const VRAI: Valeur = { type: 'booleen', valeur: true } as Valeur;

/**
 * Une page sans écran : ses lectures, et celles des composants qu'elle montrerait, avec leurs conditions. Toutes les variables y
 * sont des copies : préparer une page ne change rien à ce que la personne regarde. Un envoi, un changement de page ou une question
 * arrête la préparation de ce chargement.
 */
class Preparation {
  private numero = 0;
  private readonly partagees = new Map<string, string>();
  private readonly departs: Action[] = [];

  constructor(private readonly application: Application, private readonly composants: Map<string, ComposantHumalis>, private readonly gardable: (a: Action) => a is Requete) {}

  page(page: Ecran, vues: Map<string, Set<string>>): Action[] {
    const corps = vues.size ? [...vues].flatMap(([filtre, valeurs], i) => this.sousChaqueVue(page, filtre, [...(i ? [] : ['']), ...valeurs])) : this.ecran(page, new Map(), []);
    return this.lit(corps) ? sansInutiles([...this.departs, ...corps]) : [];
  }

  /** La même page, une fois par vue. Chaque tour repart des variables partagées telles qu'elles sont : le tour d'avant a pu changer ses copies. */
  private sousChaqueVue(page: Ecran, filtre: string, valeurs: string[]): Action[] {
    const texte = { genre: 'texte' } as never, variable = this.neuf(`vue_${filtre}`);
    const corps = this.ecran(page, new Map([[filtre, { type: 'variable', nom: variable } as Valeur]]), []);
    if (!this.lit(corps)) return [];
    const changees = new Set<string>();
    parcourir(corps, (a) => { if (a.type === 'affectation') changees.add(a.nom); else if (a.type === 'ajout' || a.type === 'retrait') changees.add(a.liste); else if (a.type === 'requete') changees.add(a.resultat!); });
    const remises = this.departs.flatMap((d): Action[] => (d.type === 'locale' && changees.has(d.nom) ? [{ type: 'affectation', nom: d.nom, valeur: d.valeur } as Action] : []));
    const liste = { type: 'liste', elements: valeurs.map((v) => ({ type: 'texte', parties: v ? [{ texte: v }] : [] })) } as Valeur;
    return [{ type: 'repetition', variable, typeVariable: texte, liste, corps: [...remises, ...corps] } as Action];
  }

  private lit(actions: Action[]): boolean {
    let oui = false;
    parcourir(actions, (a) => { if (a.type === 'requete') oui = true; });
    return oui;
  }

  private neuf(nom: string): string { return `prepare_${++this.numero}_${nom}`; }

  private ecran(e: Ecran, recus: Map<string, Valeur>, chemin: string[]): Action[] {
    const noms = new Map<string, string>();
    const calculs = new Map<string, Calcul>();
    const actions: Action[] = [];
    const poser = (nom: string, typeValeur: Extract<Action, { type: 'locale' }>['typeValeur'], valeur: Valeur): void => {
      const neuf = this.neuf(nom);
      actions.push({ type: 'locale', nom: neuf, typeValeur, valeur });
      noms.set(nom, neuf);
    };
    for (const p of (e as ComposantHumalis).parametres ?? []) poser(p.nom, p.type, recus.get(p.nom) ?? VIDE);
    // Une page à filtres s'ouvre sans filtre, ou sous la vue qu'on prépare.
    for (const { nom } of e.filtres ?? []) poser(nom, { genre: 'texte' } as never, recus.get(nom) ?? ({ type: 'texte', parties: [] } as Valeur));
    const portee = { noms, calculs };
    for (const etat of e.etat) poser(etat.nom, etat.type, this.valeur(etat.initiale, portee));
    for (const c of e.calculs) calculs.set(c.nom, c);
    for (const g of e.gestionnaires) if (g.declencheur === 'chargement') actions.push(...this.chargement(g.actions, portee));
    actions.push(...this.vue(e.vue, portee, chemin));
    return actions;
  }

  /** Une valeur avec les copies à la place des variables ; un calcul est remplacé par ce qu'il calcule. */
  private valeur<T>(v: T, portee: Portee): T {
    const refaire = (x: unknown): unknown => {
      if (Array.isArray(x)) return x.map(refaire);
      if (!x || typeof x !== 'object') return x;
      const o = x as Objet;
      if (o.type === 'variable') {
        const calcul = portee.calculs.get(o.nom as string);
        return calcul ? refaire(calcul.valeur) : { ...o, nom: this.nom(o.nom as string, portee) };
      }
      if (o.type === 'etatRequete') return FAUX;
      if (o.type === 'erreurRequete') return { type: 'texte', parties: [] };
      const neuf: Objet = {};
      for (const [cle, w] of Object.entries(o)) neuf[cle] = refaire(w);
      // « {organisation} » dans un texte.
      if (typeof o.variable === 'string' && o.type === undefined && o.expression === undefined) {
        const [nom, ...champs] = o.variable.split('.') as [string, ...string[]], calcul = portee.calculs.get(nom);
        if (calcul) neuf.expression = champs.reduce<unknown>((objet, champ) => ({ type: 'champDonnee', objet, champ }), refaire(calcul.valeur));
        else neuf.variable = [this.nom(nom, portee), ...champs].join('.');
      }
      return neuf;
    };
    return refaire(v) as T;
  }

  private nom(nom: string, portee: Portee): string {
    const connu = portee.noms.get(nom) ?? this.partagees.get(nom);
    if (connu) return connu;
    const partagee = this.application.partages.find((p) => p.nom === nom);
    if (!partagee) return nom;
    const neuf = this.neuf(nom);
    this.partagees.set(nom, neuf);
    this.departs.push({ type: 'locale', nom: neuf, typeValeur: partagee.type, valeur: { type: 'variable', nom } as Valeur });
    return neuf;
  }

  /** Un chargement : dès qu'il ferait autre chose que lire et calculer, sa suite ne se joue pas. */
  private chargement(actions: Action[], portee: Portee): Action[] {
    const fini = this.neuf('fini');
    const lues = this.actions(actions, portee, fini);
    return this.lit(lues.actions) ? [{ type: 'locale', nom: fini, typeValeur: { genre: 'booleen' } as never, valeur: FAUX }, ...lues.actions] : [];
  }

  private actions(actions: Action[], parente: Portee, fini: string): { actions: Action[]; arrete: boolean } {
    const portee = { noms: new Map(parente.noms), calculs: parente.calculs };
    const faites: Action[] = [];
    for (const [i, a] of actions.entries()) {
      const lue = this.action(a, portee, fini);
      faites.push(...lue.actions);
      if (!lue.arrete) continue;
      if (this.finit(lue.actions, fini)) return { actions: faites, arrete: true };
      const reste = this.actions(actions.slice(i + 1), portee, fini);
      if (reste.actions.length) faites.push({ type: 'si', test: { gauche: { type: 'variable', nom: fini } as Valeur, operateur: 'faux' }, alors: reste.actions, sinon: [] });
      return { actions: faites, arrete: true };
    }
    return { actions: faites, arrete: false };
  }

  /** La dernière action arrête toujours le chargement : ce qui suit ne se jouerait jamais. */
  private finit(actions: Action[], fini: string): boolean {
    const a = actions.at(-1);
    return a?.type === 'affectation' && a.nom === fini;
  }

  private action(a: Action, portee: Portee, fini: string): { actions: Action[]; arrete: boolean } {
    const arret = { actions: [{ type: 'affectation', nom: fini, valeur: { type: 'booleen', valeur: true } as Valeur } as Action], arrete: true };
    const sous = (corps: Action[]) => this.actions(corps, portee, fini);
    switch (a.type) {
      case 'locale': {
        const valeur = this.valeur(a.valeur, portee), nom = this.neuf(a.nom);
        portee.noms.set(a.nom, nom);
        return { actions: [{ ...a, nom, valeur }], arrete: false };
      }
      case 'affectation':
        return { actions: [{ ...this.valeur(a, portee), nom: this.nom(a.nom, portee) }], arrete: false };
      case 'ajout': case 'retrait':
        return { actions: [{ ...this.valeur(a, portee), liste: this.nom(a.liste, portee) }], arrete: false };
      case 'si': {
        const [alors, sinon] = [sous(a.alors), sous(a.sinon)];
        return { actions: [{ ...a, test: this.valeur(a.test, portee), alors: alors.actions, sinon: sinon.actions }], arrete: alors.arrete || sinon.arrete };
      }
      case 'selon': {
        const cas = a.cas.map((c) => ({ valeurs: this.valeur(c.valeurs, portee), ...sous(c.corps) })), sinon = sous(a.sinon);
        return { actions: [{ ...a, valeur: this.valeur(a.valeur, portee), cas: cas.map((c) => ({ valeurs: c.valeurs, corps: c.actions })), sinon: sinon.actions }], arrete: sinon.arrete || cas.some((c) => c.arrete) };
      }
      case 'repetition': {
        const variable = this.neuf(a.variable);
        const corps = this.actions(a.corps, { noms: new Map([...portee.noms, [a.variable, variable]]), calculs: portee.calculs }, fini);
        return corps.arrete ? arret : { actions: [{ ...a, variable, liste: this.valeur(a.liste, portee), corps: corps.actions }], arrete: false };
      }
      // Une lecture n'échoue pas ici : la suite d'un « si erreur » n'a pas lieu.
      case 'essayer': return sous(a.corps);
      // Une demande à la fois.
      case 'enMemeTemps': return sous(a.corps);
      case 'requete': {
        if (!this.gardable(a)) return arret;
        const { direct: _direct, garde: _garde, ...lecture } = this.valeur(a, portee);
        return { actions: [{ ...lecture, resultat: this.nom(a.resultat!, portee), garde: 'preparer' }], arrete: false };
      }
      // Ce qui se voit : rien à voir ici.
      case 'message': case 'nombreIcone': case 'visibilite': case 'remplirChamp': case 'viderChamp': case 'note': case 'minuterie':
        return { actions: [], arrete: false };
      default: return arret;
    }
  }

  /** Les composants que la page montrerait, sous leurs conditions. Une fenêtre ne s'ouvre pas seule. */
  private vue(noeuds: NoeudVue[], parente: Portee, chemin: string[]): Action[] {
    const portee = { noms: new Map(parente.noms), calculs: parente.calculs };
    const faites: Action[] = [];
    for (const n of noeuds) {
      if (n.type === 'locale') {
        const nom = this.neuf(n.nom);
        faites.push({ type: 'locale', nom, typeValeur: n.typeValeur, valeur: this.valeur(n.valeur, portee) });
        portee.noms.set(n.nom, nom);
      } else if (n.type === 'condition') {
        const [alors, sinon] = [this.vue(n.alors, portee, chemin), this.vue(n.sinon, portee, chemin)];
        if (this.lit(alors) || this.lit(sinon)) faites.push({ type: 'si', test: this.valeur(n.test, portee), alors, sinon });
      } else if (n.type === 'repetition') {
        const variable = this.neuf(n.variable);
        const corps = this.vue(n.corps, { noms: new Map([...portee.noms, [n.variable, variable]]), calculs: portee.calculs }, chemin);
        // Une liste de fiches qui lisent chacune le serveur : les premières seulement.
        if (this.lit(corps)) faites.push({ type: 'repetition', variable, typeVariable: n.typeVariable, liste: { type: 'premiers', nombre: { type: 'nombre', valeur: 3 }, liste: this.valeur(n.liste, portee) } as Valeur, corps } as Action);
      } else if (n.type === 'composant') {
        const c = this.composants.get(n.nom);
        if (!c || chemin.includes(n.nom) || chemin.length > 12) continue;
        const corps = this.ecran(c, new Map(n.proprietes.map((p) => [p.nom, this.valeur(p.valeur, portee)])), [...chemin, n.nom]);
        // Un composant fait bloc : ses copies ne se mêlent pas à celles du suivant.
        if (this.lit(corps)) faites.push(...corps);
      } else if (n.type !== 'fenetre') {
        for (const v of Object.values(n)) {
          if (Array.isArray(v) && v.some((x) => x && typeof x === 'object' && typeof (x as Objet).type === 'string')) faites.push(...this.vue(v as NoeudVue[], portee, chemin));
        }
      }
    }
    return this.lit(faites) ? faites : [];
  }
}

/** Sans les copies que rien ne lit : une préparation ne calcule que ce qui mène à une lecture. */
function sansInutiles(actions: Action[]): Action[] {
  for (;;) {
    const ecrites = new Set<string>();
    parcourir(actions, (a) => { if (a.type === 'locale') ecrites.add(a.nom); });
    const utiles = new Set<string>();
    objets(actions, (o) => {
      if (o.type === 'variable') utiles.add(o.nom as string);
      else if (typeof o.variable === 'string' && o.type !== 'repetition') utiles.add(tete(o.variable));
      if (o.type === 'requete' && typeof o.resultat === 'string') utiles.add(o.resultat);
    });
    const inutile = (nom: string): boolean => ecrites.has(nom) && !utiles.has(nom);
    let change = false;
    const trier = (corps: Action[]): Action[] => corps.flatMap((a): Action[] => {
      if ((a.type === 'locale' && inutile(a.nom)) || (a.type === 'affectation' && inutile(a.nom)) || ((a.type === 'ajout' || a.type === 'retrait') && inutile(a.liste))) { change = true; return []; }
      switch (a.type) {
        case 'si': {
          const reste = { ...a, alors: trier(a.alors), sinon: trier(a.sinon) };
          if (reste.alors.length || reste.sinon.length) return [reste];
          change = true;
          return [];
        }
        case 'selon': return [{ ...a, cas: a.cas.map((c) => ({ ...c, corps: trier(c.corps) })), sinon: trier(a.sinon) }];
        case 'repetition': {
          const reste = { ...a, corps: trier(a.corps) };
          if (reste.corps.length) return [reste];
          change = true;
          return [];
        }
        default: return [a];
      }
    });
    actions = trier(actions);
    if (!change) return actions;
  }
}

interface Portee {
  noms: Map<string, string>;
  calculs: Map<string, Calcul>;
}
