/**
 * Les tableaux de données (zone « données et analyse ») : les phrases qui lisent, transforment, regroupent et joignent
 * un tableau. Un tableau se lit comme une liste de fiches (« dont », « trier … par », « les 10 premiers de »,
 * « nombre de », « t.prix ») ; ce module lit seulement les phrases qui lui sont propres.
 *
 * Préfixées : « lire tableau "ventes.csv" [avec separateur ";"] [et virgule decimale] [sans entete] »,
 * « en tableau de l », « en liste de t », « colonnes a, b et c de t », « colonnes de t », « statistiques de t »,
 * « nombre de manquants de t.c », « compter t par c », « joindre a et b par c [en gardant toutes les lignes [de a]] »,
 * « joindre a et b en reliant a.x avec b.y », « resume de t : » (puis « calcul … = … » et « regroupe par … »),
 * « tableau croise de t par lignes et colonnes avec calcul », « debut de mois de d » (semaine, annee).
 *
 * Postfixées (après une valeur, comme « dont ») : « t sans la colonne c », « t sans les colonnes c et d »,
 * « t sans manquants [de c] », « t avec colonne x = … [et colonne y = …] », « t avec la colonne x a la place de y »,
 * « t en remplissant les manquants de c par v ».
 */
import type { Expression, TableauDonnees } from './ast.js';
import { ErreurSyntaxique } from './erreurs.js';
import type { FluxTokens } from './fluxTokens.js';
import type { Token } from '../lexer/types.js';
import { analyserExpression, chaqueLigne, commenceUneValeur, estLeMot, lireExpressionDuTexte } from './parser.js';

export type OperationTableauNom =
  | 'lire' | 'enTableau' | 'enListe' | 'colonnes' | 'sansColonnes' | 'avecColonnes' | 'renommer' | 'resume' | 'compter'
  | 'joindre' | 'manquants' | 'sansManquants' | 'remplir' | 'statistiques' | 'colonnesDe' | 'croise' | 'debutPeriode'
  /** « cumul de c », « rang par c », « precedent de c », « suivant de c », « moyenne glissante de c sur 7 lignes » : noms = [la sorte]. */
  | 'fenetre'
  /** « requete sql : » puis le SQL recopié tel quel ; source : le SQL, ses « {…} » devenus ?{n} ; parametres : leurs valeurs. */
  | 'sql';

/** Un calcul nommé : « avec colonne total = quantite * prix », « calcul chiffre = somme de total » (dans un résumé). */
export interface CalculNomme {
  nom: string;
  valeur: Expression;
  ligne: number;
}

export interface OperationTableau {
  type: 'OperationTableau';
  operation: OperationTableauNom;
  /** Le tableau sur lequel on travaille ; pour « lire » : le chemin ; pour « en tableau de » : la liste ; pour « debut de … » : la date. */
  source: Expression;
  /** « joindre » : le second tableau ; « en remplissant … par v » : la valeur. */
  autre?: Expression;
  /**
   * Des noms de colonnes : « colonnes … de », « sans les colonnes … », « sans manquants de … », « compter … par c »,
   * « joindre … par … » ; « renommer » : [nouveau, ancien] ; « remplir » : [colonne] ; « debut de … » : [semaine | mois | annee].
   */
  noms?: string[];
  /** « avec colonne … = … » et les calculs d'un résumé. */
  calculs?: CalculNomme[];
  /** « regroupe par a et mois de d » ; « tableau croise de t par lignes et colonnes » : [lignes, colonnes]. */
  cles?: Expression[];
  /** « tableau croise … avec somme de c » : le calcul de chaque case. */
  calcul?: Expression;
  /** « lire tableau » : les options écrites. */
  options?: { separateur?: string; virguleDecimale?: true; sansEntete?: true };
  /** « requete sql : » : les valeurs des « {…} » du SQL, dans l'ordre ; `tables` : les tableaux du programme qu'il lit (analyse). */
  parametres?: Expression[];
  tables?: Expression[];
  /** « rang par prix decroissant ». */
  decroissant?: true;
  /** « joindre » : interne par défaut ; « en gardant toutes les lignes de a » : gauche ; « en gardant toutes les lignes » : complète. */
  jointure?: 'interne' | 'gauche' | 'complete';
  /** « en reliant a.x avec b.y » : la colonne de gauche, puis celle de droite. */
  relie?: [string, string];
  /** « lire tableau "…" » : ce que la compilation a lu du fichier (src/fichiers.ts), ou pourquoi elle n'a pas pu. */
  lu?: import('../analyse/tableaux.js').FichierTableau | { illisible: string };
  ligne: number;
}

/** Les lectures dont ce module a besoin, passées par le parser (elles n'y sont pas exportées). */
export interface OutilsTableau {
  facteur: (flux: FluxTokens) => Expression;
  facteurSeul: (flux: FluxTokens) => Expression;
  valeur: (flux: FluxTokens) => Expression;
}

const mot = (flux: FluxTokens, valeur: string, decalage = 0) => estLeMot(flux.regarder(decalage), valeur);
const de = (flux: FluxTokens, decalage: number) => flux.liaisonA(decalage)?.valeur === 'de';
const estNomSimple = (t: Token) => t.type === 'IDENTIFIANT' || (t.type === 'MOT_CLE' && !t.reserve);

/** Les mots des calculs d'un résumé qui prennent tout le reste de la ligne : « somme de quantite * prix ». */
const CALCULS = ['somme', 'moyenne', 'minimum', 'maximum', 'mediane', 'nombre'] as const;

/** Une phrase de tableau qui commence ici, ou undefined (rien n'est lu). */
export function analyserValeurTableau(flux: FluxTokens, outils: OutilsTableau): Expression | undefined {
  const token = flux.actuel();
  const ligne = token.ligne;

  // « lire tableau "ventes.csv" [avec separateur ";"] [et virgule decimale] [sans entete] ».
  if (estLeMot(token, 'lire') && mot(flux, 'tableau', 1) && commenceUneValeurOuParenthese(flux.regarder(2))) {
    flux.avancer();
    flux.avancer();
    const source = outils.facteurSeul(flux);
    return { type: 'OperationTableau', operation: 'lire', source, options: lireOptions(flux), ligne };
  }

  // « requete sql : » puis le SQL, recopié tel quel par le lexer : une porte de sortie vers DuckDB.
  if (estLeMot(token, 'requete') && estLeMot(flux.regarder(1), 'sql') && flux.regarder(2).valeur === ':') {
    flux.avancer();
    flux.avancer();
    flux.avancer();
    flux.accepter('FIN_LIGNE');
    const brut = flux.attendre('CODE_BRUT', undefined, 'les lignes de la requête SQL, décalées sous « requete sql : »');
    return lireSql(brut.valeur, brut.ligne, ligne);
  }

  // « en tableau de l », « en liste de t ».
  if (estLeMot(token, 'en') && (mot(flux, 'tableau', 1) || mot(flux, 'liste', 1)) && de(flux, 2) && commenceUneValeurOuParenthese(flux.regarder(2))) {
    const operation = mot(flux, 'tableau', 1) ? 'enTableau' : 'enListe';
    flux.avancer();
    flux.avancer();
    return { type: 'OperationTableau', operation, source: outils.facteur(flux), ligne };
  }

  // « nombre de manquants de t.c ».
  if (estLeMot(token, 'nombre') && mot(flux, 'manquants', 1) && de(flux, 1) && de(flux, 2) && commenceUneValeurOuParenthese(flux.regarder(2))) {
    flux.avancer();
    flux.avancer();
    return { type: 'OperationTableau', operation: 'manquants', source: outils.facteur(flux), ligne };
  }

  // « statistiques de t », « colonnes de t ».
  if ((estLeMot(token, 'statistiques') || estLeMot(token, 'colonnes')) && de(flux, 1) && commenceUneValeurOuParenthese(flux.regarder(1))) {
    flux.avancer();
    return { type: 'OperationTableau', operation: estLeMot(token, 'statistiques') ? 'statistiques' : 'colonnesDe', source: outils.facteur(flux), ligne };
  }

  // « colonnes region, produit et prix de t ».
  if (estLeMot(token, 'colonnes') && estNomSimple(flux.regarder(1)) && !de(flux, 1)) {
    const marque = flux.marque();
    flux.avancer();
    const noms = lireNoms(flux, true);
    if (noms && de(flux, 0) && commenceUneValeurOuParenthese(flux.actuel())) {
      return { type: 'OperationTableau', operation: 'colonnes', source: outils.facteur(flux), noms, ligne };
    }
    flux.revenir(marque);
  }

  // « compter t par region ».
  if (estLeMot(token, 'compter') && (commenceUneValeur(flux.regarder(1)) || flux.regarder(1).valeur === '(')) {
    const marque = flux.marque();
    flux.avancer();
    const source = flux.verifier('PONCTUATION', '(') ? outils.facteurSeul(flux) : outils.valeur(flux);
    if (flux.accepter('MOT_CLE', 'par') || (estLeMot(flux.actuel(), 'par') && flux.avancer())) {
      return { type: 'OperationTableau', operation: 'compter', source, noms: [flux.attendreNom('la colonne à compter (compter ventes par region)').nom], ligne };
    }
    flux.revenir(marque);
  }

  // « joindre a et b par c », « joindre a et b en reliant a.x avec b.y » (et non « joindre l avec ", " », qui joint des textes).
  if (estLeMot(token, 'joindre') && (commenceUneValeur(flux.regarder(1)) || flux.regarder(1).valeur === '(')) {
    const marque = flux.marque();
    flux.avancer();
    const gauche = flux.verifier('PONCTUATION', '(') ? outils.facteurSeul(flux) : outils.valeur(flux);
    if (estLeMot(flux.actuel(), 'et')) {
      flux.avancer();
      const droite = flux.verifier('PONCTUATION', '(') ? outils.facteurSeul(flux) : outils.valeur(flux);
      return lireJointure(flux, gauche, droite, ligne);
    }
    flux.revenir(marque);
  }

  // « resume de t : » puis un bloc de « calcul … = … » et « regroupe par … ».
  if (estLeMot(token, 'resume') && de(flux, 1) && commenceUneValeurOuParenthese(flux.regarder(1))) {
    const marque = flux.marque();
    flux.avancer();
    let source: Expression | undefined;
    try {
      source = outils.facteur(flux);
    } catch (erreur) {
      if (!(erreur instanceof ErreurSyntaxique)) throw erreur;
    }
    // Une fois « resume de t : » reconnu, une faute dans son bloc est dite telle quelle.
    if (source && flux.verifier('PONCTUATION', ':') && finDeLigneApres(flux, 1)) {
      flux.avancer();
      return lireResume(flux, source, ligne, outils);
    }
    flux.revenir(marque);
  }

  // « tableau croise de t par region et mois de date_vente avec somme de prix ».
  if (estLeMot(token, 'tableau') && mot(flux, 'croise', 1) && de(flux, 2)) {
    flux.avancer();
    flux.avancer();
    const source = outils.facteurSeul(flux);
    if (!estLeMot(flux.actuel(), 'par')) throw new ErreurSyntaxique('un tableau croisé s’écrit : tableau croise de ventes par region et mois de date_vente avec somme de prix', ligne);
    flux.avancer();
    const lignes = outils.facteur(flux);
    if (!estLeMot(flux.actuel(), 'et')) throw new ErreurSyntaxique('« et » entre la clé des lignes et celle des colonnes : tableau croise de ventes par region et produit avec somme de prix', ligne);
    flux.avancer();
    const colonnes = outils.facteur(flux);
    if (!estLeMot(flux.actuel(), 'avec')) throw new ErreurSyntaxique('« avec » suivi du calcul de chaque case : … avec somme de prix', ligne);
    flux.avancer();
    return { type: 'OperationTableau', operation: 'croise', source, cles: [lignes, colonnes], calcul: lireCalcul(flux, outils), ligne };
  }

  // Sur les lignes voisines (dans « avec colonne … = … ») : « cumul de c », « rang par c [decroissant] »,
  // « precedent de c », « suivant de c », « moyenne glissante de c sur 7 lignes » ; puis « dans chaque g [et h] ».
  const fenetre = lireFenetre(flux, outils);
  if (fenetre) return fenetre;

  // « debut de semaine de d », « debut de mois de d », « debut d'annee de d ».
  if (estLeMot(token, 'debut') && (mot(flux, 'semaine', 1) || mot(flux, 'mois', 1) || mot(flux, 'annee', 1)) && de(flux, 2) && commenceUneValeurOuParenthese(flux.regarder(2))) {
    const periode = mot(flux, 'semaine', 1) ? 'semaine' : mot(flux, 'mois', 1) ? 'mois' : 'annee';
    flux.avancer();
    flux.avancer();
    return { type: 'OperationTableau', operation: 'debutPeriode', source: outils.facteur(flux), noms: [periode], ligne };
  }
  return undefined;
}

/** Les phrases qui suivent un tableau, comme « dont » ; `valeur` est la valeur déjà lue. */
export function suiteTableau(flux: FluxTokens, valeur: Expression, outils: OutilsTableau): Expression | undefined {
  const ligne = flux.actuel().ligne;
  // « t sans la colonne c », « t sans les colonnes c et d », « t sans manquants [de c] ».
  if (estLeMot(flux.actuel(), 'sans') && (mot(flux, 'colonne', 1) || mot(flux, 'colonnes', 1)) && estNomSimple(flux.regarder(2))) {
    flux.avancer();
    flux.avancer();
    return { type: 'OperationTableau', operation: 'sansColonnes', source: valeur, noms: lireNoms(flux, false) ?? [], ligne };
  }
  if (estLeMot(flux.actuel(), 'sans') && mot(flux, 'manquants', 1)) {
    flux.avancer();
    flux.avancer();
    const noms = de(flux, 0) && estNomSimple(flux.actuel()) ? lireNoms(flux, false) ?? [] : undefined;
    return { type: 'OperationTableau', operation: 'sansManquants', source: valeur, ...(noms ? { noms } : {}), ligne };
  }
  // « t avec colonne x = … [et colonne y = …] », « t avec la colonne x a la place de y ».
  if (estLeMot(flux.actuel(), 'avec') && mot(flux, 'colonne', 1) && estNomSimple(flux.regarder(2))) {
    flux.avancer();
    flux.avancer();
    const premier = flux.attendreNom('le nom de la colonne');
    // « avec la colonne chiffre a la place de total » (« a », « la » et « de » sont des petits mots écartés).
    if (estLeMot(flux.actuel(), 'place')) {
      flux.avancer();
      const ancien = flux.attendreNom('la colonne à renommer (avec la colonne chiffre a la place de total)').nom;
      return { type: 'OperationTableau', operation: 'renommer', source: valeur, noms: [premier.nom, ancien], ligne };
    }
    const calculs: CalculNomme[] = [];
    let nom = premier;
    for (;;) {
      flux.attendre('PONCTUATION', '=', `« = » puis le calcul de la colonne (avec colonne ${nom.nom} = quantite * prix)`);
      calculs.push({ nom: nom.nom, valeur: analyserExpression(flux), ligne: nom.ligne });
      if (!(estLeMot(flux.actuel(), 'et') && mot(flux, 'colonne', 1) && estNomSimple(flux.regarder(2)))) break;
      flux.avancer();
      flux.avancer();
      nom = flux.attendreNom('le nom de la colonne');
    }
    return { type: 'OperationTableau', operation: 'avecColonnes', source: valeur, calculs, ligne };
  }
  // « t en remplissant les manquants de c par v ».
  if (estLeMot(flux.actuel(), 'en') && mot(flux, 'remplissant', 1) && mot(flux, 'manquants', 2)) {
    flux.avancer();
    flux.avancer();
    flux.avancer();
    const colonne = flux.attendreNom('la colonne dont on remplit les manquants (en remplissant les manquants de remise par 0)').nom;
    if (!estLeMot(flux.actuel(), 'par')) throw new ErreurSyntaxique('« par » suivi de la valeur de remplacement : en remplissant les manquants de remise par 0', ligne);
    flux.avancer();
    // La valeur seule : « … par 0 avec colonne total = … » continue sur le tableau, pas sur 0.
    return { type: 'OperationTableau', operation: 'remplir', source: valeur, noms: [colonne], autre: outils.valeur(flux), ligne };
  }
  return undefined;
}

function lireFenetre(flux: FluxTokens, outils: OutilsTableau): Expression | undefined {
  const token = flux.actuel();
  const ligne = token.ligne;
  const argument = () => (flux.verifier('PONCTUATION', '(') ? outils.facteurSeul(flux) : outils.valeur(flux));
  let sorte: string | undefined;
  let source: Expression | undefined;
  let decroissant = false;
  let lignes: Expression | undefined;
  if ((estLeMot(token, 'cumul') || estLeMot(token, 'precedent') || estLeMot(token, 'suivant')) && de(flux, 1) && commenceUneValeurOuParenthese(flux.regarder(1))) {
    sorte = estLeMot(token, 'cumul') ? 'cumul' : estLeMot(token, 'precedent') ? 'precedent' : 'suivant';
    flux.avancer();
    source = argument();
  } else if (estLeMot(token, 'rang') && estLeMot(flux.regarder(1), 'par') && commenceUneValeurOuParenthese(flux.regarder(2))) {
    sorte = 'rang';
    flux.avancer();
    flux.avancer();
    source = argument();
    if (estLeMot(flux.actuel(), 'decroissant')) {
      flux.avancer();
      decroissant = true;
    }
  } else if (estLeMot(token, 'moyenne') && mot(flux, 'glissante', 1) && de(flux, 2) && commenceUneValeurOuParenthese(flux.regarder(2))) {
    sorte = 'moyenneGlissante';
    flux.avancer();
    flux.avancer();
    source = argument();
    if (!estLeMot(flux.actuel(), 'sur') || flux.regarder(1).type !== 'NOMBRE' || !mot(flux, 'lignes', 2)) {
      throw new ErreurSyntaxique('une moyenne glissante dit sur combien de lignes : moyenne glissante de prix sur 7 lignes', ligne);
    }
    flux.avancer();
    const n = flux.avancer();
    flux.avancer();
    lignes = { type: 'Nombre', valeur: Number(n.valeur), ligne: n.ligne };
  }
  if (!sorte || !source) return undefined;
  // « dans chaque region [et produit] » : le calcul recommence à chaque groupe.
  let cles: Expression[] | undefined;
  if (estLeMot(flux.actuel(), 'dans') && mot(flux, 'chaque', 1)) {
    flux.avancer();
    flux.avancer();
    cles = [outils.facteur(flux)];
    while (estLeMot(flux.actuel(), 'et') && !mot(flux, 'colonne', 1)) {
      flux.avancer();
      cles.push(outils.facteur(flux));
    }
  }
  return { type: 'OperationTableau', operation: 'fenetre', source, noms: [sorte], ...(cles ? { cles } : {}), ...(lignes ? { autre: lignes } : {}), ...(decroissant ? { decroissant: true as const } : {}), ligne };
}

/** Les fonctions de DuckDB qui lisent un fichier, exécutent une autre requête ou montrent les réglages du moteur. */
const FONCTIONS_HORS_TABLEAUX = /"?\b(read_\w+|parquet_\w+|glob|sniff_csv|query|query_table|json_execute_serialized_sql|seq_scan|arrow_scan\w*|duckdb_\w+|pragma_\w+|which_secret|(?:sqlite|postgres|mysql|iceberg|delta)_\w+)"?\s*\(/i;
/** Un fichier nommé à la place d'un tableau : FROM 'ventes.csv', JOIN "dossier/ventes.parquet", FROM ventes, 'autre.csv'. */
const FICHIER_COMME_TABLEAU = /\b(?:FROM|JOIN)\s+(?:[\w".]+(?:\s+(?:AS\s+)?\w+)?\s*,\s*)*(?:'|"[^"]*[./\\:*][^"]*")/gi;

/**
 * Une « requete sql » lit les tableaux du programme : un fichier passe par « lire tableau », qui contrôle son chemin et ses
 * colonnes. C'est un garde-fou pour qui écrit la requête (une valeur « {…} » est toujours un paramètre, jamais du SQL) ;
 * COPY, INSERT ou DELETE échouent d'eux-mêmes : la requête est mise entre parenthèses, où DuckDB n'accepte qu'une lecture.
 */
function refuserLectureDeFichier(sql: string, ligne: number): void {
  const sansTextes = sql.replace(/'(?:[^']|'')*'/g, "''");
  let trouve: string | undefined = FONCTIONS_HORS_TABLEAUX.exec(sansTextes)?.[1];
  FICHIER_COMME_TABLEAU.lastIndex = 0;
  for (let m; !trouve && (m = FICHIER_COMME_TABLEAU.exec(sansTextes)); ) {
    const avant = sansTextes.slice(0, m.index);
    // « nom IS DISTINCT FROM 'x' », « TRIM(' ' FROM nom) », « EXTRACT(year FROM '2026-01-01') » : FROM n'y désigne pas un tableau.
    if (/\bIS\s+(?:NOT\s+)?DISTINCT\s*$/i.test(avant) || /\b(?:TRIM|SUBSTRING|OVERLAY|EXTRACT)\s*\([^()]*$/i.test(avant)) continue;
    trouve = 'FROM un fichier';
  }
  if (trouve) throw new ErreurSyntaxique(`une « requete sql » lit les tableaux du programme, pas un fichier ni le moteur (${trouve}) : lisez d’abord le fichier avec « lire tableau ».`, ligne);
}

/**
 * Le SQL d'une « requete sql : » : une seule requête de lecture (SELECT, WITH ou FROM). Chaque « {valeur} » hors des
 * apostrophes devient un paramètre lié ?{n} ; entre apostrophes, il est refusé (il serait collé dans le texte).
 */
function lireSql(sql: string, ligneSql: number, ligne: number): Expression {
  if (!sql.trim()) throw new ErreurSyntaxique('une requête SQL s’écrit sous « requete sql : », sur les lignes décalées qui suivent.', ligne);
  let sortie = '';
  const parametres: Expression[] = [];
  let guillemet: string | undefined;
  let lisible = '';
  let sansCommentaires = '';
  for (let i = 0; i < sql.length; i++) {
    const c = sql[i]!;
    if (guillemet) {
      sortie += c;
      lisible += ' ';
      sansCommentaires += c;
      if (c === guillemet) {
        if (sql[i + 1] === guillemet) { const d = sql[++i]!; sortie += d; sansCommentaires += d; continue; }
        guillemet = undefined;
      } else if (c === '{' && guillemet === "'") {
        throw new ErreurSyntaxique('une valeur « {…} » entre apostrophes serait collée dans le texte SQL : écrivez-la hors des apostrophes, ville = {ville} (elle devient un paramètre).', ligneSql + sql.slice(0, i).split('\n').length - 1);
      }
      continue;
    }
    if (c === "'" || c === '"') { guillemet = c; sortie += c; lisible += ' '; sansCommentaires += c; continue; }
    if (c === '-' && sql[i + 1] === '-') {
      const fin = sql.indexOf('\n', i);
      const reste = fin < 0 ? sql.length : fin;
      sortie += sql.slice(i, reste);
      lisible += ' '.repeat(reste - i);
      sansCommentaires += ' ';
      i = reste - 1;
      continue;
    }
    if (c === '/' && sql[i + 1] === '*') {
      const fin = sql.indexOf('*/', i + 2);
      if (fin < 0) throw new ErreurSyntaxique('un commentaire /* … */ de la requête SQL n’est pas fermé.', ligne);
      const reste = fin + 2;
      sortie += sql.slice(i, reste);
      lisible += ' '.repeat(reste - i);
      sansCommentaires += ' ';
      i = reste - 1;
      continue;
    }
    if (c === '{') {
      const fin = sql.indexOf('}', i);
      if (fin < 0) throw new ErreurSyntaxique('une accolade « { » de la requête SQL n’est pas fermée.', ligne);
      const lignePlace = ligneSql + sql.slice(0, i).split('\n').length - 1;
      parametres.push(lireExpressionDuTexte(sql.slice(i + 1, fin), lignePlace));
      const marque = `?{${parametres.length - 1}}`;
      sortie += marque;
      lisible += ' '.repeat(marque.length);
      sansCommentaires += marque;
      i = fin;
      continue;
    }
    sortie += c;
    lisible += c;
    sansCommentaires += c;
  }
  // Une seule requête, de lecture : ni INSTALL, ni ATTACH, ni SET, ni COPY, ni deux requêtes, ni lecture directe de fichier.
  const texte = lisible.trim().replace(/;\s*$/, '');
  if (texte.includes(';')) throw new ErreurSyntaxique('une « requete sql » contient une seule requête : retirez le « ; » du milieu.', ligne);
  const premier = /^\s*\(?\s*([A-Za-z]+)/.exec(texte)?.[1]?.toUpperCase();
  if (premier !== 'SELECT' && premier !== 'WITH' && premier !== 'FROM') {
    throw new ErreurSyntaxique(`une « requete sql » lit des données : elle commence par SELECT, WITH ou FROM${premier ? ` (et non ${premier})` : ''}.`, ligne);
  }
  refuserLectureDeFichier(sansCommentaires, ligne);
  // Les mots du SQL (hors chaînes et commentaires) : l'analyse y reconnaît les tableaux du programme.
  const noms = [...new Set(texte.match(/[A-Za-z_][A-Za-z0-9_]*/g) ?? [])];
  return { type: 'OperationTableau', operation: 'sql', source: { type: 'Chaine', parties: [{ type: 'texte', valeur: sortie.trim().replace(/;\s*$/, '') }], ligne }, parametres, noms, ligne };
}

function commenceUneValeurOuParenthese(t: Token): boolean {
  return commenceUneValeur(t) || (t.type === 'PONCTUATION' && t.valeur === '(');
}

/** Vrai si la ligne s'arrête juste après le jeton à ce décalage. */
function finDeLigneApres(flux: FluxTokens, decalage: number): boolean {
  const t = flux.regarder(decalage);
  return t.type === 'FIN_LIGNE' || t.type === 'INDENT' || t.type === 'DEDENT' || t.type === 'FIN_FICHIER';
}

/**
 * Des noms séparés par des virgules et un « et » : « region, produit et prix ». Avec `avantDe`, la liste s'arrête au
 * nom précédé de « de » (la source de « colonnes … de t »). undefined si rien de tel n'est écrit.
 */
function lireNoms(flux: FluxTokens, avantDe: boolean): string[] | undefined {
  const noms: string[] = [];
  for (;;) {
    if (!estNomSimple(flux.actuel())) return undefined;
    noms.push(flux.attendreNom('le nom d’une colonne').nom);
    if (flux.verifier('PONCTUATION', ',')) {
      flux.avancer();
      continue;
    }
    if (estLeMot(flux.actuel(), 'et') && estNomSimple(flux.regarder(1)) && !(avantDe && de(flux, 1))) {
      flux.avancer();
      continue;
    }
    return noms;
  }
}

function lireOptions(flux: FluxTokens): OperationTableau['options'] {
  const options: NonNullable<OperationTableau['options']> = {};
  const lireUne = (): boolean => {
    if (estLeMot(flux.actuel(), 'separateur') && flux.regarder(1).type === 'CHAINE') {
      flux.avancer();
      const s = flux.avancer();
      if (s.valeur.length !== 1) throw new ErreurSyntaxique(`le séparateur d'un CSV est un seul caractère, comme ";" ou "," (et non "${s.valeur}").`, s.ligne);
      options.separateur = s.valeur;
      return true;
    }
    if (estLeMot(flux.actuel(), 'virgule') && mot(flux, 'decimale', 1)) {
      flux.avancer();
      flux.avancer();
      options.virguleDecimale = true;
      return true;
    }
    return false;
  };
  for (;;) {
    if ((estLeMot(flux.actuel(), 'avec') || estLeMot(flux.actuel(), 'et')) && (mot(flux, 'separateur', 1) || (mot(flux, 'virgule', 1) && mot(flux, 'decimale', 2)))) {
      flux.avancer();
      lireUne();
      continue;
    }
    if (estLeMot(flux.actuel(), 'sans') && mot(flux, 'entete', 1)) {
      flux.avancer();
      flux.avancer();
      options.sansEntete = true;
      continue;
    }
    if (estLeMot(flux.actuel(), 'et') && mot(flux, 'sans', 1) && mot(flux, 'entete', 2)) {
      flux.avancer();
      continue;
    }
    break;
  }
  return Object.keys(options).length ? options : undefined;
}

function lireJointure(flux: FluxTokens, gauche: Expression, droite: Expression, ligne: number): Expression {
  const exemple = 'joindre ventes et clients par client_id, ou joindre ventes et magasins en reliant ventes.region avec magasins.code';
  let noms: string[] | undefined;
  let relie: [string, string] | undefined;
  if (estLeMot(flux.actuel(), 'par')) {
    flux.avancer();
    noms = lireNoms(flux, false);
    if (!noms) throw new ErreurSyntaxique(`la colonne commune après « par » : ${exemple}`, ligne);
  } else if (estLeMot(flux.actuel(), 'en') && mot(flux, 'reliant', 1)) {
    flux.avancer();
    flux.avancer();
    const colonneDe = (cote: Expression, quoi: string): string => {
      const objet = flux.attendreNom(`la table de ${quoi}`).nom;
      flux.attendre('PONCTUATION', '.', `un point entre la table et sa colonne (${exemple})`);
      const colonne = flux.attendreNom(`la colonne de ${quoi}`).nom;
      if (cote.type === 'Reference' && cote.nom !== objet) throw new ErreurSyntaxique(`« en reliant » nomme d'abord une colonne de « ${cote.nom} » (${objet}.${colonne} n'en est pas une).`, ligne);
      return colonne;
    };
    const a = colonneDe(gauche, 'gauche');
    if (!estLeMot(flux.actuel(), 'avec')) throw new ErreurSyntaxique(`« avec » entre les deux colonnes reliées : ${exemple}`, ligne);
    flux.avancer();
    relie = [a, colonneDe(droite, 'droite')];
  } else {
    throw new ErreurSyntaxique(`une jointure dit comment relier les lignes : ${exemple}`, ligne);
  }
  let jointure: OperationTableau['jointure'] = 'interne';
  // « en gardant toutes les lignes [de a] » (« les » et « de » sont des petits mots écartés).
  if (estLeMot(flux.actuel(), 'en') && mot(flux, 'gardant', 1)) {
    flux.avancer();
    flux.avancer();
    if (!(estLeMot(flux.actuel(), 'toutes') || estLeMot(flux.actuel(), 'tout')) || !mot(flux, 'lignes', 1)) {
      throw new ErreurSyntaxique('on écrit « en gardant toutes les lignes de ventes » (jointure à gauche) ou « en gardant toutes les lignes » (jointure complète).', ligne);
    }
    flux.avancer();
    flux.avancer();
    if (de(flux, 0) && estNomSimple(flux.actuel())) {
      const nom = flux.attendreNom('la table dont on garde toutes les lignes').nom;
      if (gauche.type === 'Reference' && nom === gauche.nom) jointure = 'gauche';
      else if (droite.type === 'Reference' && nom === droite.nom) {
        throw new ErreurSyntaxique(`pour garder toutes les lignes de « ${nom} », écrivez-la d'abord : joindre ${nom} et ${gauche.type === 'Reference' ? gauche.nom : '…'} … en gardant toutes les lignes de ${nom}.`, ligne);
      } else throw new ErreurSyntaxique(`« en gardant toutes les lignes de ${nom} » : « ${nom} » doit être la première table de la jointure.`, ligne);
    } else jointure = 'complete';
  }
  return { type: 'OperationTableau', operation: 'joindre', source: gauche, autre: droite, ...(noms ? { noms } : {}), ...(relie ? { relie } : {}), jointure, ligne };
}

/**
 * Le calcul d'un résumé ou d'une case de tableau croisé. « somme de quantite * prix » : un mot de calcul en tête prend
 * tout le reste de la ligne (comme somme(quantite * prix) en SQL) ; « (somme de a) / (nombre de t) » s'écrit entre
 * parenthèses.
 */
function lireCalcul(flux: FluxTokens, outils: OutilsTableau): Expression {
  // « nombre de t - nombre de duree » : des termes reliés par + - * /, de gauche à droite (des parenthèses pour mêler * et +).
  let gauche = lireTermeDeCalcul(flux, outils);
  while (['+', '-', '*', '/'].some((o) => flux.verifier('PONCTUATION', o))) {
    const operateur = flux.avancer().valeur as '+' | '-' | '*' | '/';
    gauche = { type: 'Calcul', operateur, gauche, droite: lireTermeDeCalcul(flux, outils), ligne: gauche.ligne };
  }
  return gauche;
}

function lireTermeDeCalcul(flux: FluxTokens, outils: OutilsTableau): Expression {
  const token = flux.actuel();
  const ecartType = estLeMot(token, 'ecart') && mot(flux, 'type', 1) && de(flux, 2);
  const calcul = CALCULS.find((c) => estLeMot(token, c) && de(flux, 1) && commenceUneValeurOuParenthese(flux.regarder(1)));
  if (!calcul && !ecartType) return analyserExpression(flux);
  flux.avancer();
  if (ecartType) flux.avancer();
  // « nombre de ventes » : le nombre de lignes du groupe (ou des valeurs présentes d'une colonne) ; une seule valeur.
  const argument = calcul === 'nombre' ? outils.facteur(flux) : analyserExpression(flux);
  const ligne = token.ligne;
  if (ecartType) return { type: 'OperationGeneraliste', operation: 'ecartType', arguments: [argument], ligne };
  if (calcul === 'mediane') return { type: 'OperationGeneraliste', operation: 'mediane', arguments: [argument], ligne };
  if (calcul === 'nombre') return { type: 'Compte', liste: argument, ligne };
  return { type: 'Agregat', operation: calcul!, liste: argument, ligne };
}

function lireResume(flux: FluxTokens, source: Expression, ligne: number, outils: OutilsTableau): Expression {
  const calculs: CalculNomme[] = [];
  let cles: Expression[] | undefined;
  chaqueLigne(flux, () => {
    const t = flux.actuel();
    if (estLeMot(t, 'regroupe')) {
      flux.avancer();
      if (!estLeMot(flux.actuel(), 'par')) throw new ErreurSyntaxique('on écrit « regroupe par region » (ou « regroupe par region et mois de date_vente »).', t.ligne);
      flux.avancer();
      if (cles) throw new ErreurSyntaxique('un résumé n’a qu’un « regroupe par » : écrivez toutes les clés sur la même ligne (regroupe par region et mois de date_vente).', t.ligne);
      cles = [outils.facteur(flux)];
      while (estLeMot(flux.actuel(), 'et')) {
        flux.avancer();
        cles.push(outils.facteur(flux));
      }
      return;
    }
    if (!estLeMot(t, 'calcul')) throw new ErreurSyntaxique('dans un résumé, on écrit « calcul chiffre = somme de prix » ou « regroupe par region ».', t.ligne);
    flux.avancer();
    const nom = flux.attendreNom('le nom du calcul (calcul chiffre = somme de prix)');
    flux.attendre('PONCTUATION', '=', `« = » puis le calcul (calcul ${nom.nom} = somme de prix)`);
    calculs.push({ nom: nom.nom, valeur: lireCalcul(flux, outils), ligne: nom.ligne });
  });
  if (!calculs.length) throw new ErreurSyntaxique('un résumé calcule au moins une valeur : calcul chiffre = somme de prix', ligne);
  return { type: 'OperationTableau', operation: 'resume', source, calculs, ...(cles ? { cles } : {}), ligne };
}

/** « tableau bilan par 50 » en tête de ligne d'une page (et non « tableau croise de … », une valeur). */
export function estTableauDonnees(flux: FluxTokens): boolean {
  if (!estLeMot(flux.actuel(), 'tableau')) return false;
  const suivant = flux.regarder(1);
  if (estLeMot(suivant, 'croise')) return false;
  return suivant.type === 'IDENTIFIANT' || (suivant.type === 'PONCTUATION' && suivant.valeur === '(');
}

/** « tableau bilan », « tableau bilan par 50 » : le tableau montré, et combien de lignes à la fois. */
export function analyserTableauDonnees(flux: FluxTokens): TableauDonnees {
  const debut = flux.avancer();
  const valeur = analyserExpression(flux);
  const element: TableauDonnees = { type: 'TableauDonnees', valeur, ligne: debut.ligne };
  if (estLeMot(flux.actuel(), 'par')) {
    flux.avancer();
    const nombre = flux.actuel();
    if (nombre.type !== 'NOMBRE' || !Number.isInteger(Number(nombre.valeur)) || Number(nombre.valeur) < 1) {
      throw new ErreurSyntaxique('« par » donne combien de lignes montrer à la fois, un nombre entier : tableau bilan par 50', nombre.ligne);
    }
    flux.avancer();
    element.parPage = Number(nombre.valeur);
  }
  return element;
}
