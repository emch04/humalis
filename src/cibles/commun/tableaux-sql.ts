/**
 * Le SQL des tableaux de données (DuckDB), écrit à la compilation : chaque nœud du plan devient un fragment
 * « SELECT … FROM {0} … », où {0} et {1} désignent les tableaux d'entrée et ?{n} le n-ième paramètre du nœud. Le
 * programme produit assemble les fragments en une requête « WITH t1 AS (…), t2 AS (…) SELECT … » et passe les
 * paramètres à part : une valeur du programme n'est jamais collée dans le texte SQL.
 *
 * Chaque fragment garde une colonne cachée « __rang » : l'ordre des lignes (un entier, ou une structure après une
 * jointure ; DuckDB trie les deux). Elle rend le tri stable, met les groupes dans l'ordre de leur première apparition
 * et les lignes d'une jointure dans l'ordre de leurs tables.
 *
 * Les règles de sens (identiques dans l'exécuteur de repli, src/cibles/commun/tableaux-js.ts) :
 * - textes triés dans l'ordre français (COLLATE fr) ; valeurs manquantes à la fin ;
 * - « est » et « est different de » comparent aussi les manques (IS NOT DISTINCT FROM) ; une autre comparaison avec
 *   un manque est fausse ;
 * - les calculs ignorent les manques ; une somme sans valeur vaut 0 ; l'écart type est celui de la population ;
 * - diviser par zéro est une erreur, avec la ligne Humalis ;
 * - une colonne décimale est un DECIMAL de DuckDB : sommes, produits, minimums et comparaisons y sont exacts ; la
 *   division et la moyenne, que DuckDB rendrait en nombre à virgule, passent par la macro __humalis_division, qui suit
 *   la règle de Humalis (le quotient exact arrondi à 20 décimales, un demi loin de zéro).
 */
import { typeLigne, type CalculLigne, type ExpressionLigne, type NoeudTableau, type OperationAgregat, type TestLigne, type TypeColonne } from '../../ri/tableaux.js';

/** Un nom de colonne SQL, entre guillemets doubles. */
export const nomSql = (nom: string) => `"${nom.replace(/"/g, '""')}"`;

/**
 * Les macros que chaque connexion DuckDB du programme crée en s'ouvrant (programme Node, programme natif, page).
 *
 * __humalis_division(a, b) : la division de deux décimaux selon la règle de Humalis (src/cibles/web/decimaux-octets.ts),
 * que DuckDB n'a pas (sa division de DECIMAL rend un DOUBLE). Chaque décimal est lu par son texte (chiffres et place de
 * la virgule), puis divisé chiffre à chiffre en HUGEINT (une division longue : list_reduce) ; le quotient tronqué à 20
 * décimales et le reste donnent l'arrondi exact, un demi loin de zéro ; au-delà de 8 chiffres avant la virgule, les
 * décimales sont réduites pour tenir en 28 chiffres, comme dans Humalis. Le résultat est un DECIMAL(38, 20) : au plus
 * 18 chiffres avant la virgule. « __h_soit » nomme une valeur calculée une fois (un lambda sur une liste d'un élément).
 *
 * __humalis_texte_decimal(x) : le texte canonique d'un décimal (« 12.5 », sans zéro final), celui du JSON de Humalis.
 */
export const MACROS_SQL: readonly string[] = [
  "CREATE MACRO __h_echelle(t) AS CASE WHEN contains(t, '.') THEN length(t) - strpos(t, '.') ELSE 0 END",
  "CREATE MACRO __h_puissance(n) AS CAST('1' || repeat('0', CAST(n AS INTEGER)) AS HUGEINT)",
  // Sans valeur initiale (DuckDB 1.5 la veut du type des éléments) : chaque chiffre est une structure, précédée d'un zéro.
  "CREATE MACRO __h_longue(chiffres, d) AS list_reduce(list_prepend({'q': CAST(0 AS HUGEINT), 'r': CAST(0 AS HUGEINT), 'c': CAST(0 AS HUGEINT)}, list_transform(string_split(chiffres, ''), lambda c: {'q': CAST(0 AS HUGEINT), 'r': CAST(0 AS HUGEINT), 'c': CAST(c AS HUGEINT)})), lambda acc, x: {'q': acc.q * 10 + (acc.r * 10 + x.c) // d, 'r': (acc.r * 10 + x.c) % d, 'c': CAST(0 AS HUGEINT)})",
  "CREATE MACRO __h_chiffres(c, e) AS repeat('0', CAST(greatest(e + 1 - length(CAST(c AS VARCHAR)), 0) AS INTEGER)) || CAST(c AS VARCHAR)",
  "CREATE MACRO __h_texte(c, e, negatif) AS (CASE WHEN negatif AND c <> 0 THEN '-' ELSE '' END) || CASE WHEN e = 0 THEN CAST(c AS VARCHAR) ELSE left(__h_chiffres(c, e), CAST(-e AS INTEGER)) || '.' || right(__h_chiffres(c, e), CAST(e AS INTEGER)) END",
  "CREATE MACRO __h_arrondi(y) AS CASE WHEN y.ent <= 8 THEN y.q + CASE WHEN y.r >= y.d - y.r THEN 1 ELSE 0 END ELSE y.q // __h_puissance(y.ent - 8) + CASE WHEN y.q % __h_puissance(y.ent - 8) >= 5 * __h_puissance(y.ent - 9) THEN 1 ELSE 0 END END",
  "CREATE MACRO __h_fin(y) AS CASE WHEN y.ent > 18 THEN error('un décimal d''un tableau garde au plus 18 chiffres avant la virgule après une division ou une moyenne.') ELSE CAST(list_transform([__h_arrondi(y)], lambda c: __h_texte(c, least(20, 28 - y.ent), y.neg))[1] AS DECIMAL(38, 20)) END",
  "CREATE MACRO __h_divise(p) AS list_transform([__h_longue(p.n, p.d)], lambda qr: __h_fin({'q': qr.q, 'r': qr.r, 'd': p.d, 'neg': p.neg, 'ent': greatest(length(CAST(qr.q AS VARCHAR)) - 20, 0)}))[1]",
  "CREATE MACRO __h_division_textes(ta, tb) AS list_transform([{'k': __h_echelle(tb) - __h_echelle(ta) + 20, 'na': replace(replace(ta, '-', ''), '.', ''), 'nb': replace(replace(tb, '-', ''), '.', ''), 'neg': starts_with(ta, '-') <> starts_with(tb, '-')}], lambda s: __h_divise({'n': s.na || repeat('0', CAST(greatest(s.k, 0) AS INTEGER)), 'd': CAST(s.nb AS HUGEINT) * __h_puissance(greatest(-s.k, 0)), 'neg': s.neg}))[1]",
  'CREATE MACRO __humalis_division(a, b) AS __h_division_textes(CAST(a AS VARCHAR), CAST(b AS VARCHAR))',
  "CREATE MACRO __h_sans_zeros(t) AS CASE WHEN contains(t, '.') THEN rtrim(rtrim(t, '0'), '.') ELSE t END",
  "CREATE MACRO __humalis_texte_decimal(x) AS CASE WHEN __h_sans_zeros(CAST(x AS VARCHAR)) IN ('', '-', '-0') THEN '0' ELSE __h_sans_zeros(CAST(x AS VARCHAR)) END",
];

/** Un texte SQL entre apostrophes. */
export const texteSql = (texte: string) => `'${texte.replace(/'/g, "''")}'`;

const JOURS = "['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']";

/** Une expression lue sur chaque ligne, en SQL ; `filtre` : la condition d'un tableau croisé, ajoutée à chaque calcul. */
export function expressionSql(e: ExpressionLigne, ligne: number, filtre?: string): string {
  const x = (sous: ExpressionLigne) => expressionSql(sous, ligne, filtre);
  switch (e.genre) {
    case 'colonne':
      return nomSql(e.nom);
    case 'valeur':
      // Un décimal du programme : le programme écrit « CAST(? AS DECIMAL(38, n)) » à l'exécution, n selon sa valeur.
      return e.type === 'date' ? `CAST(?{${e.rang}} AS DATE)` : e.type === 'entier' || e.type === 'nombre' ? `CAST(?{${e.rang}} AS DOUBLE)` : `?{${e.rang}}`;
    case 'calcul': {
      if (e.operateur !== '/') return `(${x(e.gauche)} ${e.operateur} ${x(e.droite)})`;
      const diviseur = x(e.droite);
      const zero = `error(${texteSql(`division par zéro (ligne ${ligne}).`)})`;
      if (typeLigne(e) === 'decimal') return `CASE WHEN ${diviseur} = 0 THEN ${zero} ELSE __humalis_division(${x(e.gauche)}, ${diviseur}) END`;
      return `(CAST(${x(e.gauche)} AS DOUBLE) / CASE WHEN ${diviseur} = 0 THEN ${zero} ELSE ${diviseur} END)`;
    }
    case 'fonction':
      if (e.nom === 'enDecimal') return typeLigne(e.arguments[0]!) === 'decimal' ? x(e.arguments[0]!) : `CAST(${x(e.arguments[0]!)} AS DECIMAL(38, 0))`;
      // Un décimal en nombre à virgule par son texte : l'arrondi correct au plus proche, comme Number("12.34").
      if (e.nom === 'enNombre') return typeLigne(e.arguments[0]!) === 'decimal' ? `CAST(CAST(${x(e.arguments[0]!)} AS VARCHAR) AS DOUBLE)` : `CAST(${x(e.arguments[0]!)} AS DOUBLE)`;
      return fonctionSql(e.nom, e.arguments.map(x), e.chiffres, ligne);
    case 'test':
      return testSql(e.test, ligne);
    case 'decalage': {
      const fonction = e.unite === 'jours' ? 'to_days' : e.unite === 'semaines' ? 'to_weeks' : 'to_months';
      return `CAST(${x(e.date)} ${e.signe < 0 ? '-' : '+'} ${fonction}(CAST(${x(e.nombre)} AS INTEGER)) AS DATE)`;
    }
    case 'agregat':
      return agregatSql(e.operation, e.valeur ? x(e.valeur) : undefined, e.lignes === true, filtre, typeLigne(e) === 'decimal');
    case 'fenetre': {
      // Dans l'ordre du tableau (__rang) ; « dans chaque … » recommence à chaque groupe.
      const partition = e.partition.length ? `PARTITION BY ${e.partition.map(x).join(', ')} ` : '';
      const v = x(e.valeur);
      switch (e.operation) {
        case 'cumul': return `sum(${v}) OVER (${partition}ORDER BY __rang ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)`;
        case 'precedent': return `lag(${v}) OVER (${partition}ORDER BY __rang)`;
        case 'suivant': return `lead(${v}) OVER (${partition}ORDER BY __rang)`;
        case 'moyenneGlissante': {
          const fenetre = `OVER (${partition}ORDER BY __rang ROWS BETWEEN ${(e.lignes ?? 1) - 1} PRECEDING AND CURRENT ROW)`;
          if (e.type === 'decimal') return `CASE WHEN count(${v}) ${fenetre} = 0 THEN NULL ELSE __humalis_division(sum(${v}) ${fenetre}, count(${v}) ${fenetre}) END`;
          return `avg(${v}) ${fenetre}`;
        }
        case 'rang': return `rank() OVER (${partition}ORDER BY ${v}${e.type === 'texte' ? ' COLLATE fr' : ''}${e.decroissant ? ' DESC' : ''} NULLS LAST)`;
      }
    }
  }
}

/**
 * Un calcul sur un groupe ; `filtre` : seulement les lignes qui le vérifient (une case d'un tableau croisé) ;
 * `decimal` : sur des décimaux (la moyenne est exacte).
 */
export function agregatSql(operation: OperationAgregat, valeur: string | undefined, lignes: boolean, filtre?: string, decimal = false): string {
  const quand = filtre ? ` FILTER (WHERE ${filtre})` : '';
  switch (operation) {
    case 'nombre':
      return lignes ? `count(*)${quand}` : `count(${valeur})${quand}`;
    case 'somme':
      // Le 0 écrit tel quel : DuckDB garde alors les décimales de la somme (un DECIMAL(38, 0) les arrondirait).
      return `coalesce(sum(${valeur})${quand}, 0)`;
    case 'moyenne':
      if (decimal) return `CASE WHEN count(${valeur})${quand} = 0 THEN NULL ELSE __humalis_division(sum(${valeur})${quand}, count(${valeur})${quand}) END`;
      return `avg(${valeur})${quand}`;
    case 'minimum':
      return `min(${valeur})${quand}`;
    case 'maximum':
      return `max(${valeur})${quand}`;
    case 'mediane':
      return `median(${valeur})${quand}`;
    case 'ecartType':
      return `stddev_pop(${valeur})${quand}`;
  }
}

function fonctionSql(nom: string, a: string[], chiffres: number | undefined, ligne: number): string {
  switch (nom) {
    case 'annee': return `year(${a[0]})`;
    case 'mois': return `month(${a[0]})`;
    case 'jourDuMois': return `day(${a[0]})`;
    case 'jourDeLaSemaine': return `${JOURS}[dayofweek(${a[0]}) + 1]`;
    case 'debutSemaine': return `CAST(date_trunc('week', ${a[0]}) AS DATE)`;
    case 'debutMois': return `CAST(date_trunc('month', ${a[0]}) AS DATE)`;
    case 'debutAnnee': return `CAST(date_trunc('year', ${a[0]}) AS DATE)`;
    case 'arrondi': {
      // Comme « arrondi de » partout ailleurs : la moitié s'éloigne de zéro, sur le nombre tel qu'il s'écrit (1,005 donne
      // 1,01). k + 0,5 divisé par 10ⁿ est le nombre de 64 bits de cette moitié : le comparer à x suffit, sans passer par
      // un texte (DuckDB lit mal « 5.9e-07 » en DECIMAL : 1). Passé 15 chiffres, deux écritures voisines peuvent être
      // le même nombre : on prend alors le texte décimal, là où DuckDB l'écrit sans exposant.
      const n = chiffres ?? 0;
      const v = `CAST(${a[0]} AS DOUBLE)`;
      const p = `abs(${v}) * 1e${n}`;
      const texte = n > 38 ? v : `coalesce(CAST(try_cast(CAST(${v} AS VARCHAR) AS DECIMAL(38, ${n})) AS DOUBLE), ${v})`;
      return `(CASE WHEN ${v} = trunc(${v}) THEN ${v} WHEN ${p} >= 1e14 AND abs(${v}) >= 0.001 AND abs(${v}) < 1e16 THEN ${texte} WHEN ${p} >= 1e17 THEN ${v} ELSE sign(${v}) * (floor(${p}) + CASE WHEN abs(${v}) >= (floor(${p}) + 0.5) / 1e${n} THEN 1 ELSE 0 END) / 1e${n} + 0.0 END)`;
    }
    case 'majuscules': return `upper(${a[0]})`;
    case 'minuscules': return `lower(${a[0]})`;
    case 'longueur': return `length(${a[0]})`;
    case 'valeurAbsolue': return `abs(${a[0]})`;
    case 'arrondiInferieur': return `floor(CAST(${a[0]} AS DOUBLE))`;
    case 'arrondiSuperieur': return `ceil(CAST(${a[0]} AS DOUBLE))`;
    case 'puissance': return `pow(CAST(${a[0]} AS DOUBLE), ${a[1]})`;
    case 'racine': return `CASE WHEN ${a[0]} < 0 THEN error(${texteSql(`la racine d'un nombre négatif n'existe pas (ligne ${ligne}).`)}) ELSE sqrt(${a[0]}) END`;
    case 'reste': return `(CAST(${a[0]} AS DOUBLE) % CASE WHEN ${a[1]} = 0 THEN error(${texteSql(`division par zéro (ligne ${ligne}).`)}) ELSE ${a[1]} END)`;
    case 'quotient': return `trunc(CAST(${a[0]} AS DOUBLE) / CASE WHEN ${a[1]} = 0 THEN error(${texteSql(`division par zéro (ligne ${ligne}).`)}) ELSE ${a[1]} END)`;
    default: throw new Error(`fonction de ligne inconnue : ${nom}`);
  }
}

/** Une condition sur chaque ligne, toujours vraie ou fausse (jamais un manque). */
export function testSql(t: TestLigne, ligne: number): string {
  if (t.operateur === 'et' || t.operateur === 'ou') {
    const c = t as Extract<TestLigne, { operateur: 'et' | 'ou' }>;
    return `(${testSql(c.gauche, ligne)} ${c.operateur === 'et' ? 'AND' : 'OR'} ${testSql(c.droite, ligne)})`;
  }
  const s = t as Exclude<TestLigne, { operateur: 'et' | 'ou' }>;
  const a = expressionSql(s.gauche, ligne);
  const b = s.droite ? expressionSql(s.droite, ligne) : '';
  let resultat: string;
  switch (s.operateur) {
    case 'egal': resultat = `(${a} IS NOT DISTINCT FROM ${b})`; break;
    case 'different': resultat = `(${a} IS DISTINCT FROM ${b})`; break;
    case 'inferieur': resultat = `coalesce(${a} < ${b}, false)`; break;
    case 'superieur': resultat = `coalesce(${a} > ${b}, false)`; break;
    case 'inferieurOuEgal': resultat = `coalesce(${a} <= ${b}, false)`; break;
    case 'superieurOuEgal': resultat = `coalesce(${a} >= ${b}, false)`; break;
    case 'contient': resultat = `coalesce(contains(${a}, ${b}), false)`; break;
    case 'commencePar': resultat = `coalesce(starts_with(${a}, ${b}), false)`; break;
    case 'finitPar': resultat = `coalesce(ends_with(${a}, ${b}), false)`; break;
    case 'rien': resultat = `(${a} IS NULL)`; break;
    case 'vide': resultat = `coalesce(${a} = '', false)`; break;
    case 'vrai': resultat = `coalesce(${a} = true, false)`; break;
    case 'faux': resultat = `coalesce(${a} = false, false)`; break;
    default: throw new Error(`comparaison « ${s.operateur} » non traduite sur une ligne de tableau.`);
  }
  return s.negation ? `(NOT ${resultat})` : resultat;
}

const colonnesSql = (noms: string[]) => noms.map(nomSql).join(', ');

/** L'ordre d'un tri : les clés, les textes dans l'ordre français, puis l'ordre d'avant (tri stable). */
function ordreSql(cles: { colonne: string; type: TypeColonne; decroissant: boolean }[]): string {
  return [...cles.map((c) => `${nomSql(c.colonne)}${c.type === 'texte' ? ' COLLATE fr' : ''}${c.decroissant ? ' DESC' : ''} NULLS LAST`), '__rang'].join(', ');
}

/** Le fragment SQL d'un nœud (sans les lectures de fichiers, écrites par le programme selon le fichier). */
export function fragmentSql(noeud: NoeudTableau): string | undefined {
  const sortie = noeud.colonnes.map((c) => c.nom);
  switch (noeud.op) {
    case 'lire':
    case 'liste':
    case 'source':
    case 'croise':
    case 'sql':
      return undefined;
    case 'filtre':
      return `SELECT * FROM {0} WHERE ${testSql(noeud.test, noeud.ligne)}`;
    case 'tri':
      return `SELECT ${colonnesSql(sortie)}, row_number() OVER (ORDER BY ${ordreSql(noeud.cles)}) AS __rang FROM {0}`;
    case 'premiers':
      return 'SELECT * FROM {0} ORDER BY __rang LIMIT greatest(CAST(?{0} AS BIGINT), 0)';
    case 'colonnes':
      return `SELECT ${colonnesSql(sortie)}, __rang FROM {0}`;
    case 'renommer':
      return `SELECT ${noeud.colonnes.map((c) => (c.nom === noeud.nouveau ? `${nomSql(noeud.ancien)} AS ${nomSql(c.nom)}` : nomSql(c.nom))).join(', ')}, __rang FROM {0}`;
    case 'calculs': {
      // Une couche par colonne calculée : la suivante peut lire la précédente.
      let sql = '{0}';
      let colonnes = noeud.source.colonnes.map((c) => c.nom);
      for (const calcul of noeud.calculs) {
        colonnes = [...colonnes.filter((c) => c !== calcul.nom), calcul.nom];
        const choix = colonnes.map((c) => (c === calcul.nom ? `${expressionSql(calcul.valeur, noeud.ligne)} AS ${nomSql(c)}` : nomSql(c)));
        sql = `(SELECT ${choix.join(', ')}, __rang FROM ${sql})`;
      }
      return sql.slice(1, -1);
    }
    case 'resume':
      return resumeSql(noeud.cles, noeud.calculs, noeud.ligne, noeud.parFrequence === true);
    case 'joindre':
      return jointureSql(noeud);
    case 'sansManquants': {
      const noms = noeud.noms.length ? noeud.noms : sortie;
      return `SELECT * FROM {0} WHERE ${noms.map((n) => `${nomSql(n)} IS NOT NULL`).join(' AND ')}`;
    }
    case 'remplir': {
      // Pour un décimal, « c + 0 * valeur » donne aux deux branches les mêmes décimales : coalesce de deux DECIMAL
      // d'échelles différentes garderait les chiffres entiers et arrondirait les décimales.
      const decimale = noeud.colonnes.find((c) => c.nom === noeud.colonne)?.type === 'decimal';
      const rempli = (n: string) => (decimale ? `coalesce(${n} + 0 * ?{0}, ?{0})` : `coalesce(${n}, ?{0})`);
      return `SELECT ${noeud.colonnes.map((c) => (c.nom === noeud.colonne ? `${rempli(nomSql(c.nom))} AS ${nomSql(c.nom)}` : nomSql(c.nom))).join(', ')}, __rang FROM {0}`;
    }
    case 'statistiques':
      return noeud.mesurees.map((nom, i) => {
        // Une colonne décimale se résume en nombres à virgule (par son texte : l'arrondi au plus proche).
        const decimale = noeud.source.colonnes.find((c) => c.nom === nom)?.type === 'decimal';
        const c = decimale ? `CAST(CAST(${nomSql(nom)} AS VARCHAR) AS DOUBLE)` : nomSql(nom);
        return `SELECT ${texteSql(nom)} AS "colonne", count(${c}) AS "nombre", count(*) - count(${c}) AS "manquants", CAST(min(${c}) AS DOUBLE) AS "minimum", `
          + `CAST(max(${c}) AS DOUBLE) AS "maximum", avg(${c}) AS "moyenne", stddev_pop(${c}) AS "ecart_type", quantile_cont(${c}, 0.25) AS "premier_quartile", `
          + `median(${c}) AS "mediane", quantile_cont(${c}, 0.75) AS "troisieme_quartile", ${i + 1} AS __rang FROM {0}`;
      }).join(' UNION ALL ');
  }
}

function resumeSql(cles: CalculLigne[], calculs: CalculLigne[], ligne: number, parFrequence: boolean): string {
  const choix = [
    ...cles.map((c) => `${expressionSql(c.valeur, ligne)} AS ${nomSql(c.nom)}`),
    ...calculs.map((c) => `${expressionSql(c.valeur, ligne)} AS ${nomSql(c.nom)}`),
  ];
  const groupe = cles.length ? ` GROUP BY ${cles.map((c) => expressionSql(c.valeur, ligne)).join(', ')}` : '';
  const resume = `SELECT ${choix.join(', ')}, min(__rang) AS __rang FROM {0}${groupe}`;
  if (!parFrequence) return resume;
  // « compter … par » : du plus fréquent au moins fréquent, à égalité dans l'ordre d'apparition.
  const compte = nomSql(calculs[0]!.nom);
  return `SELECT * EXCLUDE (__rang), row_number() OVER (ORDER BY ${compte} DESC, __rang) AS __rang FROM (${resume})`;
}

function jointureSql(noeud: Extract<NoeudTableau, { op: 'joindre' }>): string {
  const gauche = new Set(noeud.source.colonnes.map((c) => c.nom));
  const clesDroite = noeud.reliant ? new Set<string>() : new Set(noeud.paires.map(([, b]) => b));
  const choix = noeud.colonnes.map((c) => {
    const n = nomSql(c.nom);
    // « par client_id » dans une jointure complète : la clé vient de l'un ou de l'autre côté.
    if (!noeud.reliant && clesDroite.has(c.nom) && gauche.has(c.nom)) {
      if (noeud.jointure !== 'complete') return `a.${n}`;
      // Une clé décimale : les deux côtés ramenés aux mêmes décimales (voir « remplir »).
      return c.type === 'decimal' ? `coalesce(a.${n} + coalesce(0 * b.${n}, 0), b.${n} + coalesce(0 * a.${n}, 0)) AS ${n}` : `coalesce(a.${n}, b.${n}) AS ${n}`;
    }
    return gauche.has(c.nom) ? `a.${n}` : `b.${n}`;
  });
  const sorte = noeud.jointure === 'interne' ? 'JOIN' : noeud.jointure === 'gauche' ? 'LEFT JOIN' : 'FULL JOIN';
  const sur = noeud.paires.map(([x, y]) => `a.${nomSql(x)} = b.${nomSql(y)}`).join(' AND ');
  // L'ordre : les lignes de gauche dans leur ordre, chacune suivie de ses correspondances ; dans une jointure complète,
  // les lignes de droite sans correspondance à la fin. Un rang composé (une structure) plutôt qu'une numérotation,
  // qui demanderait de trier toute la jointure ; il s'imbrique sans déborder quand on joint une jointure.
  return `SELECT ${choix.join(', ')}, {'sans_gauche': a.__rang IS NULL, 'gauche': a.__rang, 'droite': b.__rang} AS __rang FROM {0} a ${sorte} {1} b ON ${sur}`;
}
