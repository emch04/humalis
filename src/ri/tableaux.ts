/**
 * La représentation intermédiaire des tableaux de données : un plan (lecture, filtre, tri, colonnes, résumé,
 * jointure…), chaque nœud avec les colonnes qu'il rend. Les cibles le traduisent en SQL de DuckDB et en exécuteur de
 * repli (src/cibles/commun/tableaux-sql.ts, src/cibles/commun/tableaux-js.ts).
 *
 * Une expression lue sur chaque ligne (« quantite * prix », « region est "Nord" ») devient une `ExpressionLigne` : les
 * colonnes y sont nommées, et chaque partie qui ne lit aucune colonne est une valeur du programme, calculée une fois et
 * passée au moteur comme paramètre (jamais collée dans le texte SQL).
 */
import type { Comparaison, Expression, Test as TestAst } from '../parser/ast.js';
import type { CalculNomme, OperationTableau } from '../parser/tableaux.js';
import type { ResultatAnalyse } from '../analyse/analyse.js';
import { nomDeCle, schemaConnu, type ColonneTableau, type FichierTableau, type OperationAgregat, type TypeColonne } from '../analyse/tableaux.js';
import type { Valeur } from './types.js';

export type { ColonneTableau, FichierTableau, OperationAgregat, TypeColonne };

export type FonctionLigne =
  | 'annee' | 'mois' | 'jourDuMois' | 'jourDeLaSemaine' | 'debutSemaine' | 'debutMois' | 'debutAnnee'
  | 'arrondi' | 'majuscules' | 'minuscules' | 'longueur' | 'valeurAbsolue' | 'arrondiInferieur' | 'arrondiSuperieur'
  | 'puissance' | 'racine' | 'reste' | 'quotient' | 'enDecimal' | 'enNombre';

export type ExpressionLigne =
  | { genre: 'colonne'; nom: string; type: TypeColonne }
  /** Une valeur du programme (un nombre écrit, une variable, un calcul sans colonne) : `rang` est sa place parmi les paramètres. */
  | { genre: 'valeur'; rang: number; type?: TypeColonne }
  | { genre: 'calcul'; operateur: '+' | '-' | '*' | '/'; gauche: ExpressionLigne; droite: ExpressionLigne }
  | { genre: 'fonction'; nom: FonctionLigne; arguments: ExpressionLigne[]; chiffres?: number }
  | { genre: 'test'; test: TestLigne }
  | { genre: 'decalage'; date: ExpressionLigne; nombre: ExpressionLigne; unite: 'jours' | 'semaines' | 'mois'; signe: 1 | -1 }
  /** Dans un résumé : « somme de prix » ; `lignes` : « nombre de ventes » (toutes les lignes du groupe). */
  | { genre: 'agregat'; operation: OperationAgregat; valeur?: ExpressionLigne; lignes?: true }
  /**
   * Sur la ligne et ses voisines, dans l'ordre du tableau (« avec colonne … = … ») : « cumul de c », « rang par c »,
   * « precedent de c », « suivant de c », « moyenne glissante de c sur `lignes` lignes » ; `partition` : « dans chaque … ».
   */
  | { genre: 'fenetre'; operation: 'cumul' | 'rang' | 'precedent' | 'suivant' | 'moyenneGlissante'; valeur: ExpressionLigne; type: TypeColonne; partition: ExpressionLigne[]; decroissant?: true; lignes?: number };

export type TestLigne =
  | { operateur: 'et' | 'ou'; gauche: TestLigne; droite: TestLigne }
  | { operateur: Exclude<Comparaison['operateur'], never>; gauche: ExpressionLigne; droite?: ExpressionLigne; negation?: true };

/** Une colonne calculée, une clé de regroupement, un calcul de résumé : son nom, son calcul et son type. */
export interface CalculLigne {
  nom: string;
  valeur: ExpressionLigne;
  type: TypeColonne;
}

/**
 * Le type d'une expression de ligne, quand il se déduit de ses colonnes (undefined pour une valeur du programme dont
 * le type n'est pas noté). Sert à savoir qu'un calcul est décimal : la division et la moyenne exactes s'écrivent alors
 * autrement (en SQL, la macro __humalis_division ; dans l'exécuteur de repli, l'arithmétique décimale de Humalis).
 */
export function typeLigne(e: ExpressionLigne): TypeColonne | undefined {
  switch (e.genre) {
    case 'colonne':
      return e.type;
    case 'valeur':
      return e.type;
    case 'calcul': {
      const a = typeLigne(e.gauche);
      const b = typeLigne(e.droite);
      // Humalis ne mélange pas décimal et nombre : un côté décimal rend le calcul décimal.
      if (a === 'decimal' || b === 'decimal') return 'decimal';
      return e.operateur !== '/' && a === 'entier' && b === 'entier' ? 'entier' : 'nombre';
    }
    case 'fonction':
      return e.nom === 'enDecimal' ? 'decimal' : e.nom === 'enNombre' ? 'nombre' : undefined;
    case 'agregat':
      if (e.operation === 'nombre') return 'entier';
      return e.valeur && typeLigne(e.valeur) === 'decimal' ? 'decimal' : undefined;
    case 'fenetre':
      return e.operation === 'rang' ? 'entier' : e.type;
    default:
      return undefined;
  }
}

/** Un nœud du plan ; `colonnes` : ce qu'il rend ; `valeurs` : les paramètres de ses expressions, dans l'ordre des rangs. */
export type NoeudTableau = { colonnes: ColonneTableau[]; valeurs: Valeur[]; ligne: number } & (
  /** `options` : celles écrites dans la phrase (« sans entete »), même quand le fichier n'est pas lu à la compilation. */
  | { op: 'lire'; chemin: Valeur; fichier?: FichierTableau; options?: OperationTableau['options'] }
  | { op: 'liste'; liste: Valeur }
  /** Un tableau déjà construit (une variable, un paramètre, une fonction qui en rend un). */
  | { op: 'source'; valeur: Valeur }
  | { op: 'filtre'; source: NoeudTableau; test: TestLigne }
  | { op: 'tri'; source: NoeudTableau; cles: { colonne: string; type: TypeColonne; decroissant: boolean }[] }
  | { op: 'premiers'; source: NoeudTableau; nombre: Valeur }
  | { op: 'colonnes'; source: NoeudTableau }
  | { op: 'calculs'; source: NoeudTableau; calculs: CalculLigne[] }
  | { op: 'renommer'; source: NoeudTableau; ancien: string; nouveau: string }
  /** « resume de » et « compter … par » (`parFrequence` : du plus fréquent au moins fréquent). */
  | { op: 'resume'; source: NoeudTableau; cles: CalculLigne[]; calculs: CalculLigne[]; parFrequence?: true }
  | { op: 'joindre'; source: NoeudTableau; autre: NoeudTableau; paires: [string, string][]; reliant: boolean; jointure: 'interne' | 'gauche' | 'complete' }
  | { op: 'sansManquants'; source: NoeudTableau; noms: string[] }
  | { op: 'remplir'; source: NoeudTableau; colonne: string }
  | { op: 'statistiques'; source: NoeudTableau; mesurees: string[] }
  | { op: 'croise'; source: NoeudTableau; lignes: CalculLigne; entetes: CalculLigne; calcul: CalculLigne }
  /** « requete sql : » : le SQL (ses valeurs en ?{n}) et les tableaux du programme qu'il nomme. DuckDB seulement. */
  | { op: 'sql'; requete: string; tables: { nom: string; noeud: NoeudTableau }[] }
);

/** Une lecture d'un tableau qui rend autre chose qu'un tableau. */
export type LectureTableauRI =
  | { genre: 'nombre' }
  | { genre: 'colonne'; colonne: string; type: TypeColonne }
  | { genre: 'agregat'; operation: OperationAgregat; colonne: string; type: TypeColonne }
  | { genre: 'fiche' }
  | { genre: 'liste' }
  | { genre: 'manquants'; colonne: string };

/** Construit les valeurs de tableau de la RI ; `valeur` traduit une expression ordinaire. */
export class ConstructeurTableaux {
  constructor(
    private readonly analyse: ResultatAnalyse,
    private readonly valeur: (e: Expression) => Valeur,
  ) {}

  /** Vrai si l'expression rend un tableau construit ici (et non une variable qui en contient un). */
  estUnPlan(expression: Expression): boolean {
    return (expression.type === 'OperationTableau' || expression.type === 'Filtre' || expression.type === 'Tri' || expression.type === 'Premiers')
      && this.analyse.tableaux.schemas.has(expression);
  }

  /** La valeur de la RI d'une expression de tableau, ou undefined si elle n'en est pas une. */
  traduire(expression: Expression): Valeur | undefined {
    const lecture = this.analyse.tableaux.lectures.get(expression);
    if (lecture) return this.lecture(expression, lecture);
    if (this.estUnPlan(expression)) {
      return { type: 'tableau', noeud: this.noeud(expression) };
    }
    return undefined;
  }

  private lecture(expression: Expression, lecture: NonNullable<ReturnType<ResultatAnalyse['tableaux']['lectures']['get']>>): Valeur {
    switch (lecture.genre) {
      case 'nombre':
        return { type: 'lectureTableau', lecture: { genre: 'nombre' }, tableau: this.source((expression as Extract<Expression, { type: 'Compte' }>).liste) };
      case 'colonne': {
        const acces = expression as Extract<Expression, { type: 'AccesChamp' }>;
        return { type: 'lectureTableau', lecture: { genre: 'colonne', colonne: lecture.colonne.nom, type: lecture.colonne.type }, tableau: this.source(acces.objet) };
      }
      case 'agregat': {
        const colonne = expression.type === 'Agregat' ? expression.liste : (expression as Extract<Expression, { type: 'OperationGeneraliste' }>).arguments[0]!;
        const acces = colonne as Extract<Expression, { type: 'AccesChamp' }>;
        return { type: 'lectureTableau', lecture: { genre: 'agregat', operation: lecture.operation, colonne: lecture.colonne.nom, type: lecture.colonne.type }, tableau: this.source(acces.objet) };
      }
      case 'manquants': {
        const acces = (expression as OperationTableau).source as Extract<Expression, { type: 'AccesChamp' }>;
        return { type: 'lectureTableau', lecture: { genre: 'manquants', colonne: lecture.colonne.nom }, tableau: this.source(acces.objet) };
      }
      case 'liste':
        return { type: 'lectureTableau', lecture: { genre: 'liste' }, tableau: this.source((expression as OperationTableau).source) };
      case 'fiche':
        return { type: 'lectureTableau', lecture: { genre: 'fiche' }, tableau: this.noeud(expression) };
      case 'colonnes': {
        // « colonnes de t » : connues à la compilation, une liste de fiches { nom, type }.
        const schema = this.colonnesDe((expression as OperationTableau).source);
        return { type: 'liste', elements: schema.map((c) => ({ type: 'fiche', champs: [
          { nom: 'nom', valeur: { type: 'texte', parties: [{ texte: c.nom }] } },
          { nom: 'type', valeur: { type: 'texte', parties: [{ texte: c.type === 'entier' ? 'nombre entier' : c.type }] } },
        ] })) };
      }
    }
  }

  private colonnesDe(expression: Expression): ColonneTableau[] {
    return this.analyse.tableaux.schemas.get(expression)?.colonnes ?? [];
  }

  /** Le nœud d'une source : le plan s'il est écrit ici, sinon la valeur (une variable) telle quelle. */
  private source(expression: Expression): NoeudTableau {
    if (this.estUnPlan(expression)) return this.noeud(expression);
    const colonnes = this.colonnesDe(expression);
    return { op: 'source', valeur: this.valeur(expression), colonnes, valeurs: [], ligne: expression.ligne };
  }

  private noeud(expression: Expression): NoeudTableau {
    const colonnes = this.colonnesDe(expression);
    const ligne = expression.ligne;
    const valeurs: Valeur[] = [];
    const base = { colonnes, valeurs, ligne };
    switch (expression.type) {
      case 'Filtre': {
        const source = this.source(expression.liste);
        return { ...base, op: 'filtre', source, test: this.test(expression.test, source.colonnes, valeurs) };
      }
      case 'Tri': {
        const source = this.source(expression.liste);
        const cle = (nom: string, decroissant: boolean) => ({ colonne: nom, type: source.colonnes.find((c) => c.nom === nom)?.type ?? 'texte', decroissant });
        return { ...base, op: 'tri', source, cles: [cle(expression.champ!, expression.decroissant), ...(expression.puis ?? []).map((p) => cle(p.champ, p.decroissant))] };
      }
      case 'Premiers':
        return { ...base, op: 'premiers', source: this.source(expression.liste), nombre: this.valeur(expression.nombre) };
      case 'OperationTableau':
        return this.operation(expression, base);
      default:
        throw new Error(`« ${expression.type} » n'est pas un plan de tableau (ligne ${ligne}).`);
    }
  }

  private operation(e: OperationTableau, base: { colonnes: ColonneTableau[]; valeurs: Valeur[]; ligne: number }): NoeudTableau {
    const valeurs = base.valeurs;
    switch (e.operation) {
      case 'lire': {
        const fichier = this.analyse.tableaux.fichiers.get(e);
        return { ...base, op: 'lire', chemin: this.valeur(e.source), ...(fichier ? { fichier } : {}), ...(e.options ? { options: e.options } : {}) };
      }
      case 'enTableau':
        return { ...base, op: 'liste', liste: this.valeur(e.source) };
      case 'sql': {
        for (const p of e.parametres ?? []) valeurs.push(this.valeur(p));
        const requete = e.source.type === 'Chaine' ? e.source.parties.map((p) => p.valeur).join('') : '';
        const tables = (e.tables ?? []).map((t) => ({ nom: (t as Extract<Expression, { type: 'Reference' }>).nom, noeud: this.source(t) }));
        return { ...base, op: 'sql', requete, tables };
      }
      case 'colonnes':
      case 'sansColonnes':
        return { ...base, op: 'colonnes', source: this.source(e.source) };
      case 'renommer':
        return { ...base, op: 'renommer', source: this.source(e.source), nouveau: e.noms![0]!, ancien: e.noms![1]! };
      case 'avecColonnes': {
        const source = this.source(e.source);
        let colonnes = source.colonnes;
        const calculs: CalculLigne[] = [];
        for (const calcul of e.calculs ?? []) {
          const type = base.colonnes.find((c) => c.nom === calcul.nom)?.type ?? 'nombre';
          calculs.push({ nom: calcul.nom, valeur: this.expression(calcul.valeur, colonnes, valeurs), type });
          colonnes = [...colonnes.filter((c) => c.nom !== calcul.nom), { nom: calcul.nom, type }];
        }
        return { ...base, op: 'calculs', source, calculs };
      }
      case 'sansManquants':
        return { ...base, op: 'sansManquants', source: this.source(e.source), noms: e.noms ?? [] };
      case 'remplir':
        valeurs.push(this.valeur(e.autre!));
        return { ...base, op: 'remplir', source: this.source(e.source), colonne: e.noms![0]! };
      case 'resume': {
        const source = this.source(e.source);
        const nomSource = e.source.type === 'Reference' ? e.source.nom : undefined;
        const cles = (e.cles ?? []).map((c) => this.calculDeCle(c, source.colonnes, valeurs, base.colonnes));
        const calculs = (e.calculs ?? []).map((c) => this.calculDeResume(c, source.colonnes, valeurs, base.colonnes, nomSource));
        return { ...base, op: 'resume', source, cles, calculs };
      }
      case 'compter': {
        const source = this.source(e.source);
        const colonne = source.colonnes.find((c) => c.nom === e.noms![0])!;
        const nom = base.colonnes[1]!.nom;
        return { ...base, op: 'resume', source, parFrequence: true,
          cles: [{ nom: colonne.nom, valeur: { genre: 'colonne', nom: colonne.nom, type: colonne.type }, type: colonne.type }],
          calculs: [{ nom, valeur: { genre: 'agregat', operation: 'nombre', lignes: true }, type: 'entier' }] };
      }
      case 'joindre': {
        const source = this.source(e.source);
        const autre = this.source(e.autre!);
        const paires: [string, string][] = e.relie ? [e.relie] : (e.noms ?? []).map((n) => [n, n]);
        return { ...base, op: 'joindre', source, autre, paires, reliant: e.relie !== undefined, jointure: e.jointure ?? 'interne' };
      }
      case 'statistiques': {
        const source = this.source(e.source);
        return { ...base, op: 'statistiques', source, mesurees: source.colonnes.filter((c) => c.type === 'nombre' || c.type === 'entier' || c.type === 'decimal').map((c) => c.nom) };
      }
      case 'croise': {
        const source = this.source(e.source);
        const schema = this.analyse.tableaux.schemas.get(e)!.colonnes;
        const nomSource = e.source.type === 'Reference' ? e.source.nom : undefined;
        const lignes = this.calculDeCle(e.cles![0]!, source.colonnes, valeurs, schema);
        const entetes = this.calculDeCle(e.cles![1]!, source.colonnes, valeurs, schema);
        const calcul = this.calculDeResume({ nom: 'valeur', valeur: e.calcul!, ligne: e.ligne }, source.colonnes, valeurs, schema, nomSource);
        return { ...base, colonnes: [schema[0]!], op: 'croise', source, lignes, entetes, calcul };
      }
      default:
        throw new Error(`« ${e.operation} » ne rend pas un tableau (ligne ${e.ligne}).`);
    }
  }

  private calculDeCle(expression: Expression, colonnes: ColonneTableau[], valeurs: Valeur[], sortie: ColonneTableau[]): CalculLigne {
    const nom = nomDeCle(expression)!;
    return { nom, valeur: this.expression(expression, colonnes, valeurs), type: sortie.find((c) => c.nom === nom)?.type ?? 'texte' };
  }

  private calculDeResume(calcul: CalculNomme, colonnes: ColonneTableau[], valeurs: Valeur[], sortie: ColonneTableau[], nomSource: string | undefined): CalculLigne {
    return { nom: calcul.nom, valeur: this.expressionDeResume(calcul.valeur, colonnes, valeurs, nomSource), type: sortie.find((c) => c.nom === calcul.nom)?.type ?? 'nombre' };
  }

  /** Un calcul de résumé : des calculs (somme, moyenne…) reliés par + - * /, et des valeurs du programme. */
  private expressionDeResume(e: Expression, colonnes: ColonneTableau[], valeurs: Valeur[], nomSource: string | undefined): ExpressionLigne {
    const agregat = (operation: OperationAgregat, argument: Expression): ExpressionLigne => {
      if (operation === 'nombre') {
        const nom = argument.type === 'Reference' ? argument.nom : '';
        const colonne = colonnes.find((c) => c.nom === nom);
        return nom === nomSource || !colonne ? { genre: 'agregat', operation, lignes: true } : { genre: 'agregat', operation, valeur: { genre: 'colonne', nom, type: colonne.type } };
      }
      return { genre: 'agregat', operation, valeur: this.expression(argument, colonnes, valeurs) };
    };
    switch (e.type) {
      case 'Agregat':
        return agregat(e.operation, e.liste);
      case 'Compte':
        return agregat('nombre', e.liste);
      case 'OperationGeneraliste':
        if (e.operation === 'mediane' || e.operation === 'ecartType') return agregat(e.operation, e.arguments[0]!);
        break;
      case 'Calcul':
        return { genre: 'calcul', operateur: e.operateur, gauche: this.expressionDeResume(e.gauche, colonnes, valeurs, nomSource), droite: this.expressionDeResume(e.droite, colonnes, valeurs, nomSource) };
      case 'Arrondi':
        return { genre: 'fonction', nom: 'arrondi', arguments: [this.expressionDeResume(e.valeur, colonnes, valeurs, nomSource)], chiffres: e.chiffres ?? 0 };
      default:
        break;
    }
    return this.parametre(e, valeurs);
  }

  private parametre(e: Expression, valeurs: Valeur[], type?: TypeColonne): ExpressionLigne {
    valeurs.push(this.valeur(e));
    return { genre: 'valeur', rang: valeurs.length - 1, ...(type ? { type } : {}) };
  }

  /** Une expression lue sur chaque ligne : les noms des colonnes y désignent les cases de la ligne. */
  expression(e: Expression, colonnes: ColonneTableau[], valeurs: Valeur[]): ExpressionLigne {
    const lit = (x: Expression | TestAst | undefined): boolean => {
      let trouve = false;
      const vus = new Set<unknown>();
      const visiter = (noeud: unknown): void => {
        if (trouve || !noeud || typeof noeud !== 'object' || vus.has(noeud)) return;
        vus.add(noeud);
        if (Array.isArray(noeud)) return noeud.forEach(visiter);
        const objet = noeud as Record<string, unknown>;
        if (objet.type === 'Reference' && colonnes.some((c) => c.nom === objet.nom)) trouve = true;
        for (const valeur of Object.values(objet)) visiter(valeur);
      };
      visiter(x);
      return trouve;
    };
    if (!lit(e)) return this.parametre(e, valeurs);
    const x = (sous: Expression) => this.expression(sous, colonnes, valeurs);
    switch (e.type) {
      case 'Reference': {
        const colonne = colonnes.find((c) => c.nom === e.nom)!;
        return { genre: 'colonne', nom: colonne.nom, type: colonne.type };
      }
      case 'Calcul':
        return { genre: 'calcul', operateur: e.operateur, gauche: x(e.gauche), droite: x(e.droite) };
      case 'Arrondi':
        return { genre: 'fonction', nom: 'arrondi', arguments: [x(e.valeur)], chiffres: e.chiffres ?? 0 };
      case 'OperationTexte':
        return { genre: 'fonction', nom: e.operation as FonctionLigne, arguments: [x(e.valeur)] };
      case 'OperationNombre':
        return { genre: 'fonction', nom: e.operation, arguments: [x(e.valeur), ...(e.diviseur ? [x(e.diviseur)] : [])] };
      case 'OperationGeneraliste':
        return { genre: 'fonction', nom: e.operation as FonctionLigne, arguments: e.arguments.map(x) };
      case 'OperationTableau': {
        if (e.operation === 'fenetre') {
          const valeur = x(e.source);
          const type: TypeColonne = valeur.genre === 'colonne' ? valeur.type : typeLigne(valeur) === 'decimal' ? 'decimal' : 'nombre';
          return {
            genre: 'fenetre', operation: e.noms![0] as Extract<ExpressionLigne, { genre: 'fenetre' }>['operation'], valeur, type,
            partition: (e.cles ?? []).map(x), ...(e.decroissant ? { decroissant: true as const } : {}),
            ...(e.autre?.type === 'Nombre' ? { lignes: e.autre.valeur } : {}),
          };
        }
        const periode = e.noms![0];
        return { genre: 'fonction', nom: periode === 'semaine' ? 'debutSemaine' : periode === 'mois' ? 'debutMois' : 'debutAnnee', arguments: [x(e.source)] };
      }
      case 'TestValeur':
        return { genre: 'test', test: this.test(e.test, colonnes, valeurs) };
      case 'DateDecalee':
        return { genre: 'decalage', date: x(e.date), nombre: x(e.nombre), unite: e.unite as 'jours', signe: e.signe };
      default:
        throw new Error(`« ${e.type} » ne se calcule pas sur une ligne de tableau (ligne ${e.ligne}) : l'analyse aurait dû le refuser.`);
    }
  }

  test(t: TestAst, colonnes: ColonneTableau[], valeurs: Valeur[]): TestLigne {
    if (t.type === 'Combinaison') return { operateur: t.operateur, gauche: this.test(t.gauche, colonnes, valeurs), droite: this.test(t.droite, colonnes, valeurs) };
    const gauche = this.expression(t.gauche, colonnes, valeurs);
    // Une valeur comparée à une colonne prend son type (une date écrite « 2026-01-01 » face à une colonne de dates).
    const typeEnFace = gauche.genre === 'colonne' ? gauche.type : undefined;
    let droite: ExpressionLigne | undefined;
    if (t.droite) {
      droite = this.expression(t.droite, colonnes, valeurs);
      if (droite.genre === 'valeur' && typeEnFace) droite = { ...droite, type: typeEnFace };
      if (gauche.genre === 'valeur' && droite.genre === 'colonne') Object.assign(gauche, { type: droite.type });
    }
    return { operateur: t.operateur, gauche, ...(droite ? { droite } : {}), ...(t.negation ? { negation: true as const } : {}) };
  }
}

/** Le schéma d'un tableau rangé dans une variable : pour les cibles qui en ont besoin. */
export { schemaConnu };
