/**
 * Les tableaux de données en JavaScript (programme Node, et plus tard le web) : chaque nœud du plan devient un
 * descripteur `tableauHumalis({ op, colonnes, source, valeurs, sql, … })`, qui porte à la fois son fragment SQL (écrit à
 * la compilation par tableaux-sql.ts) et ses fonctions pour l'exécuteur de repli. Le moteur est choisi une fois, au
 * premier tableau lu : DuckDB s'il est installé (à côté du programme, dans le dossier courant, ou dans le dossier donné
 * par HUMALIS_DUCKDB), sinon l'exécuteur de repli, écrit ici en JavaScript ; HUMALIS_DONNEES=repli l'impose.
 *
 * DuckDB tourne dans un « worker » ; le programme l'attend (Atomics.wait) : un tableau se lit comme une valeur
 * ordinaire, sans « await ». Les deux moteurs suivent les mêmes règles de sens (voir tableaux-sql.ts).
 */
import { typeLigne, type CalculLigne, type ColonneTableau, type ExpressionLigne, type LectureTableauRI, type NoeudTableau, type TestLigne } from '../../ri/tableaux.js';
import type { Valeur } from '../../ri/types.js';
import { camel, chaine } from '../web/noms.js';
import { MACROS_SQL, expressionSql, fragmentSql } from './tableaux-sql.js';
import { planStatique } from './tableaux-plan.js';

const estIdentifiant = (nom: string) => /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(nom);
const lu = (objet: string, nom: string) => (estIdentifiant(nom) ? `${objet}.${nom}` : `${objet}[${chaine(nom)}]`);

/** Les colonnes : [nom, type, nom JavaScript de la fiche (s'il diffère), nom dans le fichier (s'il diffère)]. */
function colonnesJs(colonnes: ColonneTableau[]): string {
  return `[${colonnes.map((c) => {
    const js = camel(c.nom);
    const parties = [chaine(c.nom), chaine(c.type)];
    if (js !== c.nom || c.source) parties.push(js !== c.nom ? chaine(js) : 'null');
    if (c.source) parties.push(chaine(c.source));
    return `[${parties.join(', ')}]`;
  }).join(', ')}]`;
}

/**
 * Une expression de ligne pour l'exécuteur de repli : `l` est la ligne, `v` les paramètres, `g` le groupe (résumé) ;
 * `f[k][i]` : la valeur de la k-ième fenêtre (« cumul de », « rang par »…) pour la ligne i, calculée avant (`fenetres`).
 */
function ligneJs(e: ExpressionLigne, ligne: number, fenetres?: string[]): string {
  const x = (sous: ExpressionLigne) => ligneJs(sous, ligne, fenetres);
  switch (e.genre) {
    case 'colonne':
      return lu('l', e.nom);
    case 'valeur':
      return `v[${e.rang}]`;
    case 'calcul':
      return `calculLigneHumalis('${e.operateur}', ${x(e.gauche)}, ${x(e.droite)}, ${ligne})`;
    case 'fonction':
      return `fonctionLigneHumalis('${e.nom}', [${e.arguments.map(x).join(', ')}], ${e.chiffres ?? 0}, ${ligne})`;
    case 'test':
      return testJs(e.test, ligne);
    case 'decalage':
      return `decalerLigneHumalis(${x(e.date)}, ${x(e.nombre)}, '${e.unite}', ${e.signe})`;
    case 'agregat':
      if (e.lignes) return 'g.length';
      return `agregerHumalis('${e.operation}', g, (l) => ${x(e.valeur!)}${typeLigne(e) === 'decimal' ? ', true' : ''})`;
    case 'fenetre': {
      const champs = [`op: '${e.operation}'`, `type: '${e.type}'`, `valeur: (l, v) => ${ligneJs(e.valeur, ligne)}`];
      if (e.partition.length) champs.push(`partition: (l, v) => [${e.partition.map((p) => ligneJs(p, ligne)).join(', ')}]`);
      if (e.decroissant) champs.push('decroissant: true');
      if (e.lignes !== undefined) champs.push(`lignes: ${e.lignes}`);
      fenetres!.push(`{ ${champs.join(', ')} }`);
      return `f[${fenetres!.length - 1}][i]`;
    }
  }
}

function testJs(t: TestLigne, ligne: number): string {
  if (t.operateur === 'et' || t.operateur === 'ou') {
    const c = t as Extract<TestLigne, { operateur: 'et' | 'ou' }>;
    return `(${testJs(c.gauche, ligne)} ${c.operateur === 'et' ? '&&' : '||'} ${testJs(c.droite, ligne)})`;
  }
  const s = t as Exclude<TestLigne, { operateur: 'et' | 'ou' }>;
  const appel = `compareLigneHumalis('${s.operateur}', ${ligneJs(s.gauche, ligne)}${s.droite ? `, ${ligneJs(s.droite, ligne)}` : ''})`;
  return s.negation ? `!${appel}` : appel;
}

const calculsJs = (calculs: CalculLigne[], ligne: number, groupe: boolean) =>
  `[${calculs.map((c) => {
    if (groupe) return `[${chaine(c.nom)}, (g, v) => ${ligneJs(c.valeur, ligne)}]`;
    // Une colonne calculée qui lit les lignes voisines : ses fenêtres d'abord, calculées sur tout le tableau.
    const fenetres: string[] = [];
    const corps = ligneJs(c.valeur, ligne, fenetres);
    return fenetres.length ? `[${chaine(c.nom)}, (l, v, f, i) => ${corps}, [${fenetres.join(', ')}]]` : `[${chaine(c.nom)}, (l, v) => ${corps}]`;
  }).join(', ')}]`;

let plansDansLesDescripteurs = false;

/**
 * Pour les essais des exécuteurs de repli natifs : chaque descripteur porte aussi son plan en données
 * (tableaux-plan.ts), que HUMALIS_PLANS relève à l'exécution. Hors des essais, le code produit n'en a pas.
 */
export function avecPlansDeTableaux<T>(actif: boolean, produire: () => T): T {
  const avant = plansDansLesDescripteurs;
  plansDansLesDescripteurs = actif;
  try {
    return produire();
  } finally {
    plansDansLesDescripteurs = avant;
  }
}

/** Le descripteur d'un nœud : `tableauHumalis({ … })`. */
export function tableauJs(noeud: NoeudTableau, x: (v: Valeur) => string): string {
  const champs: string[] = [`op: '${noeud.op}'`, `ligne: ${noeud.ligne}`, `colonnes: ${colonnesJs(noeud.colonnes)}`];
  if (plansDansLesDescripteurs && noeud.op !== 'source') champs.push(`plan: ${JSON.stringify(planStatique(noeud, camel))}`);
  const valeurs = [...noeud.valeurs.map(x)];
  const sql = fragmentSql(noeud);
  switch (noeud.op) {
    case 'lire': {
      valeurs.unshift(x(noeud.chemin));
      // Ce que la compilation a lu du fichier, sinon ce que la phrase écrit (« sans entete », « avec separateur ";" »).
      const f = noeud.fichier;
      const o = noeud.options ?? {};
      if (f) champs.push(`format: '${f.format}'`);
      const separateur = f?.separateur ?? o.separateur;
      if (separateur) champs.push(`separateur: ${chaine(separateur)}`);
      if (f?.virguleDecimale || o.virguleDecimale) champs.push('virguleDecimale: true');
      if (f?.sansEntete || o.sansEntete) champs.push('sansEntete: true');
      break;
    }
    case 'liste':
      valeurs.unshift(x(noeud.liste));
      break;
    case 'source':
      valeurs.unshift(x(noeud.valeur));
      break;
    case 'filtre':
      champs.push(`garder: (l, v) => ${testJs(noeud.test, noeud.ligne)}`);
      break;
    case 'tri':
      champs.push(`cles: [${noeud.cles.map((c) => `[${chaine(c.colonne)}, '${c.type}', ${c.decroissant}]`).join(', ')}]`);
      break;
    case 'premiers':
      valeurs.unshift(x(noeud.nombre));
      break;
    case 'calculs':
      champs.push(`calculs: ${calculsJs(noeud.calculs, noeud.ligne, false)}`);
      break;
    case 'renommer':
      champs.push(`ancien: ${chaine(noeud.ancien)}`, `nouveau: ${chaine(noeud.nouveau)}`);
      break;
    case 'resume':
      champs.push(`cles: ${calculsJs(noeud.cles, noeud.ligne, false)}`, `calculs: ${calculsJs(noeud.calculs, noeud.ligne, true)}`);
      if (noeud.parFrequence) champs.push('parFrequence: true');
      break;
    case 'joindre':
      champs.push(`paires: ${JSON.stringify(noeud.paires)}`, `jointure: '${noeud.jointure}'`, `reliant: ${noeud.reliant}`);
      break;
    case 'sansManquants':
      champs.push(`noms: ${JSON.stringify(noeud.noms.length ? noeud.noms : noeud.colonnes.map((c) => c.nom))}`);
      break;
    case 'remplir':
      champs.push(`colonne: ${chaine(noeud.colonne)}`);
      break;
    case 'statistiques':
      champs.push(`mesurees: ${JSON.stringify(noeud.mesurees)}`);
      break;
    case 'croise':
      champs.push(
        `lignes: [${chaine(noeud.lignes.nom)}, (l, v) => ${ligneJs(noeud.lignes.valeur, noeud.ligne)}, ${chaine(expressionSql(noeud.lignes.valeur, noeud.ligne))}]`,
        `entetes: ['${noeud.entetes.type}', (l, v) => ${ligneJs(noeud.entetes.valeur, noeud.ligne)}, ${chaine(expressionSql(noeud.entetes.valeur, noeud.ligne))}]`,
        `calcul: ['${noeud.calcul.type}', (g, v) => ${ligneJs(noeud.calcul.valeur, noeud.ligne)}, ${chaine(expressionSql(noeud.calcul.valeur, noeud.ligne, '{filtre}'))}]`,
      );
      break;
  }
  if (noeud.op === 'sql') {
    champs.push(`requete: ${chaine(noeud.requete)}`);
    champs.push(`tables: [${noeud.tables.map((t) => `[${chaine(t.nom)}, ${tableauJs(t.noeud, x)}]`).join(', ')}]`);
  }
  if ('source' in noeud) champs.push(`source: ${tableauJs(noeud.source, x)}`);
  if (noeud.op === 'joindre') champs.push(`autre: ${tableauJs(noeud.autre, x)}`);
  if (valeurs.length) champs.push(`valeurs: [${valeurs.join(', ')}]`);
  if (sql) champs.push(`sql: ${chaine(sql)}`);
  // Un champ par ligne : le plan se relit de haut en bas (les sources imbriquées sont décalées d'un cran).
  return `tableauHumalis({\n${champs.map((c) => '  ' + c.replace(/\n/g, '\n  ')).join(',\n')},\n})`;
}

/** Une lecture d'un tableau : « nombre de t », « t.prix », « somme de t.prix », la ligne d'un résumé… */
export function lectureTableauJs(lecture: LectureTableauRI, noeud: NoeudTableau, x: (v: Valeur) => string): string {
  const t = tableauJs(noeud, x);
  switch (lecture.genre) {
    case 'nombre': return `${t}.nombre()`;
    case 'colonne': return `${t}.colonne(${chaine(lecture.colonne)})`;
    case 'agregat': return `${t}.agregat('${lecture.operation}', ${chaine(lecture.colonne)})`;
    case 'manquants': return `${t}.manquants(${chaine(lecture.colonne)})`;
    case 'fiche': return `${t}.fiche()`;
    case 'liste': return `${t}.enListe()`;
  }
}

/** Vrai si une valeur de la RI (ou une partie) contient un tableau : le moteur des tableaux est alors écrit. */
export function utiliseTableaux(racine: unknown): boolean {
  const vus = new Set<unknown>();
  let trouve = false;
  const visiter = (noeud: unknown): void => {
    if (trouve || !noeud || typeof noeud !== 'object' || vus.has(noeud)) return;
    vus.add(noeud);
    if (Array.isArray(noeud)) return noeud.forEach(visiter);
    const objet = noeud as Record<string, unknown>;
    if (objet.type === 'tableau' && typeof objet.noeud === 'object') trouve = true;
    else if (objet.type === 'lectureTableau') trouve = true;
    else for (const valeur of Object.values(objet)) visiter(valeur);
  };
  visiter(racine);
  return trouve;
}

/** Les imports du moteur, en tête du programme. */
export const IMPORTS_TABLEAUX = `import { writeSync as ecrireSyncTableauxHumalis } from 'node:fs';
import { Worker as WorkerTableauxHumalis, MessageChannel as CanalTableauxHumalis, receiveMessageOnPort as recevoirTableauxHumalis } from 'node:worker_threads';
import { createRequire as requireTableauxHumalis } from 'node:module';
import { fileURLToPath as cheminDeUrlTableauxHumalis } from 'node:url';
`;

/** Le moteur des tableaux, écrit dans le programme quand il s'en sert. */
export const TABLEAUX_JS = String.raw`
// ─── Les tableaux de données ─────────────────────────────────────────────

/**
 * Pour les essais des exécuteurs natifs : avec HUMALIS_PLANS=fichier (et des descripteurs qui portent leur plan),
 * chaque lecture d'un tableau écrit une ligne JSON : l'action, le plan avec ses valeurs, et le résultat ou l'erreur.
 */
function releverHumalis(t, action, details, calculer) {
  const fichier = typeof process === 'undefined' ? undefined : process.env.HUMALIS_PLANS;
  if (!fichier || !t.d.plan || relevesEnCoursHumalis > 0) return calculer();
  relevesEnCoursHumalis++;
  try {
    const resultat = calculer();
    const releve = action === 'ecrire' ? (details.chemin.toLowerCase().endsWith('.parquet') ? null : readFileSync(details.chemin, 'utf8')) : valeurReleveeHumalis(resultat);
    appendFileSync(fichier, JSON.stringify({ action, ...details, plan: planReleveHumalis(t), resultat: releve }) + '\n');
    return resultat;
  } catch (erreur) {
    appendFileSync(fichier, JSON.stringify({ action, ...details, plan: planReleveHumalis(t), erreur: String(erreur?.message ?? erreur) }) + '\n');
    throw erreur;
  } finally {
    relevesEnCoursHumalis--;
  }
}
let relevesEnCoursHumalis = 0;

/** Le plan d'un tableau, ses valeurs et ses entrées compris. */
function planReleveHumalis(t) {
  const d = t.d;
  const plan = { ...d.plan, valeurs: (d.valeurs ?? []).map(valeurReleveeHumalis) };
  if (d.source) plan.source = planReleveHumalis(d.source);
  if (d.autre) plan.autre = planReleveHumalis(d.autre);
  if (d.tables) plan.tables = d.tables.map(([nom, table]) => ({ nom, plan: planReleveHumalis(table) }));
  return plan;
}

/** Une valeur en JSON, balisée quand JSON ne la dit pas : un décimal, un nombre qui n'est pas fini, un tableau. */
function valeurReleveeHumalis(v) {
  if (v === null || v === undefined) return null;
  if (estDecimalHumalis(v)) return { $decimal: v.toJSON() };
  if (v instanceof TableauHumalis) return { $tableau: planReleveHumalis(v) };
  if (typeof v === 'number') return Number.isFinite(v) ? v : { $nombre: String(v) };
  if (Array.isArray(v)) return v.map(valeurReleveeHumalis);
  if (typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, valeurReleveeHumalis(x)]));
  return v;
}

/** Un tableau de données : son plan (un descripteur), lu à la demande par DuckDB ou par l'exécuteur de repli. */
class TableauHumalis {
  constructor(d) {
    this.d = d;
    this.colonnes = d.colonnes;
  }
  /** « pour chaque ligne dans t » : chaque ligne, lue comme une fiche. */
  *[Symbol.iterator]() {
    yield* this.enListe();
  }
  toJSON() {
    return this.enListe();
  }
  enListe() {
    return releverHumalis(this, 'liste', {}, () => lignesTableauHumalis(this).map((l) => ficheDeLigneHumalis(l, this.colonnes)));
  }
  nombre() {
    return releverHumalis(this, 'nombre', {}, () => this.nombreSansReleve());
  }
  nombreSansReleve() {
    const duckdb = moteurTableauxHumalis();
    if (!duckdb) return lignesTableauHumalis(this).length;
    return requeteDuckdbHumalis(this, (t) => 'SELECT count(*) AS n FROM ' + t)[0].n;
  }
  colonne(nom) {
    return releverHumalis(this, 'colonne', { nom }, () => this.colonneSansReleve(nom));
  }
  colonneSansReleve(nom) {
    const duckdb = moteurTableauxHumalis();
    if (!duckdb) return lignesTableauHumalis(this).map((l) => l[nom] ?? null);
    const decimal = this.colonnes.find((c) => c[0] === nom)?.[1] === 'decimal';
    return requeteDuckdbHumalis(this, (t) => 'SELECT ' + nomSqlHumalis(nom) + ' AS c FROM ' + t + ' ORDER BY __rang').map((l) => (decimal ? valeurDecimaleHumalis(l.c, nom) : l.c));
  }
  agregat(operation, nom) {
    return releverHumalis(this, 'agregat', { operation, nom }, () => this.agregatSansReleve(operation, nom));
  }
  agregatSansReleve(operation, nom) {
    const duckdb = moteurTableauxHumalis();
    const decimal = this.colonnes.find((c) => c[0] === nom)?.[1] === 'decimal';
    let n;
    let v;
    if (!duckdb) {
      const g = lignesTableauHumalis(this);
      n = g.filter((l) => l[nom] !== null && l[nom] !== undefined).length;
      v = agregerHumalis(operation, g, (l) => l[nom], decimal);
    } else {
      const sql = decimal
        ? { somme: 'sum(c)', moyenne: '__humalis_division(sum(c), count(c))', minimum: 'min(c)', maximum: 'max(c)' }[operation]
        : { somme: 'coalesce(sum(c), 0)', moyenne: 'avg(c)', minimum: 'min(c)', maximum: 'max(c)', mediane: 'median(c)', ecartType: 'stddev_pop(c)', nombre: 'count(c)' }[operation];
      const r = requeteDuckdbHumalis(this, (t) => 'SELECT count(c) AS n, CASE WHEN count(c) = 0 THEN NULL ELSE ' + sql + ' END AS v FROM (SELECT ' + nomSqlHumalis(nom) + ' AS c FROM ' + t + ')')[0];
      n = r.n;
      v = decimal ? valeurDecimaleHumalis(r.v, nom) : r.v;
    }
    // Comme sur une liste : une colonne sans valeur donne 0, sauf la médiane et l'écart type, qui en demandent une.
    if (n === 0) {
      if (operation === 'mediane' || operation === 'ecartType') throw new RangeError('« ' + (operation === 'mediane' ? 'mediane de' : 'ecart type de') + ' » se calcule sur une colonne qui a au moins un nombre ; « ' + nom + ' » n’en a pas.');
      return decimal ? decimalHumalis(0n, 0) : 0;
    }
    return v;
  }
  manquants(nom) {
    return releverHumalis(this, 'manquants', { nom }, () => this.manquantsSansReleve(nom));
  }
  manquantsSansReleve(nom) {
    const duckdb = moteurTableauxHumalis();
    if (!duckdb) return lignesTableauHumalis(this).filter((l) => l[nom] === null || l[nom] === undefined).length;
    return requeteDuckdbHumalis(this, (t) => 'SELECT count(*) - count(' + nomSqlHumalis(nom) + ') AS n FROM ' + t)[0].n;
  }
  /** La seule ligne d'un résumé sans « regroupe par ». */
  fiche() {
    return releverHumalis(this, 'fiche', {}, () => ficheDeLigneHumalis(lignesTableauHumalis(this)[0], this.colonnes));
  }
  /** « ecrire t dans le fichier "x.csv" » : CSV (« ; » et virgule décimale), JSON, JSON par lignes ou Parquet. */
  ecrireHumalis(chemin) {
    releverHumalis(this, 'ecrire', { chemin }, () => ecrireTableauHumalis(this, chemin));
  }
  /** « afficher t » : les 20 premières lignes en colonnes, et le nombre de lignes. */
  enTexteHumalis() {
    return releverHumalis(this, 'texte', {}, () => texteDuTableauHumalis(this));
  }
}

function tableauHumalis(d) {
  if (d.op === 'source') {
    const t = d.valeurs[0];
    if (!(t instanceof TableauHumalis)) throw new TypeError('cette valeur n’est pas un tableau de données (ligne ' + d.ligne + ').');
    return t;
  }
  return new TableauHumalis(d);
}

/** Une ligne (des noms de colonnes) en fiche Humalis (des noms JavaScript). */
function ficheDeLigneHumalis(l, colonnes) {
  const fiche = {};
  for (const c of colonnes) fiche[c[2] ?? c[0]] = l[c[0]] ?? null;
  return fiche;
}

const nomSqlHumalis = (nom) => '"' + String(nom).replace(/"/g, '""') + '"';
const texteSqlHumalis = (texte) => "'" + String(texte).replace(/'/g, "''") + "'";
// Une colonne décimale n'a pas de type fixe ici : son nombre de décimales vient des données (DECIMAL(38, n)).
const TYPES_SQL_HUMALIS = { texte: 'VARCHAR', nombre: 'DOUBLE', entier: 'BIGINT', booleen: 'BOOLEAN', date: 'DATE', decimal: 'VARCHAR' };

/** Une valeur d'une colonne décimale rendue par DuckDB : un décimal (déjà converti), un entier, ou rien. */
function valeurDecimaleHumalis(x, nom) {
  if (x === null || x === undefined || estDecimalHumalis(x)) return x ?? null;
  if (typeof x === 'number' && Number.isInteger(x)) return enDecimalHumalis(x);
  throw new TypeError('la colonne « ' + nom + ' » est décimale, mais le moteur rend un nombre à virgule : dans une requête SQL, écrivez CAST(… AS DECIMAL(18, 2)).');
}

/** Un décimal lu dans DuckDB (son texte, jusqu'à 38 chiffres), ramené aux limites de Humalis (28 chiffres) par sa règle. */
function decimalDeDuckdbHumalis(texte) {
  const [entier, fraction = ''] = String(texte).split('.');
  return bornerQuotientDecimalHumalis(BigInt(entier + fraction), 10n ** BigInt(fraction.length), fraction.length);
}

/** Les lignes d'un tableau, ses colonnes décimales vérifiées (un entier y devient un décimal). */
function lignesDecimalesHumalis(lignes, colonnes) {
  const decimales = colonnes.filter((c) => c[1] === 'decimal').map((c) => c[0]);
  if (!decimales.length) return lignes;
  for (const l of lignes) for (const nom of decimales) l[nom] = valeurDecimaleHumalis(l[nom], nom);
  return lignes;
}
const ordreFrancaisHumalis = new Intl.Collator('fr');

// ─── Les calculs sur une ligne (les mêmes règles qu'en SQL) ──────────────

function calculLigneHumalis(operateur, a, b, ligne) {
  if (a === null || a === undefined || b === null || b === undefined) return null;
  if (estDecimalHumalis(a) || estDecimalHumalis(b)) {
    const x = enDecimalHumalis(a);
    const y = enDecimalHumalis(b);
    if (operateur === '+') return additionDecimaleHumalis(x, y);
    if (operateur === '-') return soustractionDecimaleHumalis(x, y);
    if (operateur === '*') return produitDecimalHumalis(x, y);
    if (y.coefficient === 0n) throw new RangeError('division par zéro (ligne ' + ligne + ').');
    return divisionDecimaleHumalis(x, y);
  }
  if (operateur === '+') return a + b;
  if (operateur === '-') return a - b;
  if (operateur === '*') return a * b;
  if (b === 0) throw new RangeError('division par zéro (ligne ' + ligne + ').');
  return a / b;
}

const JOURS_HUMALIS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const dateUtcHumalis = (d, ligne = 0) => {
  if (typeof d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new RangeError('date invalide (ligne ' + ligne + ').');
  const dt = new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))));
  if (Number.isNaN(dt.getTime()) || dt.toISOString().slice(0, 10) !== d) throw new RangeError('date invalide (ligne ' + ligne + ').');
  return dt;
};
const texteDateUtcHumalis = (date) => date.toISOString().slice(0, 10);
/** L'arrondi d'un double en entier, un demi loin de zéro (comme un CAST de DuckDB). */
const entierLoinDeZeroHumalis = (x) => Math.sign(x) * Math.round(Math.abs(x));

function fonctionLigneHumalis(nom, a, chiffres, ligne) {
  if (a.some((x) => x === null || x === undefined)) return null;
  const [x, y] = a;
  switch (nom) {
    case 'annee': return dateUtcHumalis(x, ligne).getUTCFullYear();
    case 'mois': return dateUtcHumalis(x, ligne).getUTCMonth() + 1;
    case 'jourDuMois': return dateUtcHumalis(x, ligne).getUTCDate();
    case 'jourDeLaSemaine': return JOURS_HUMALIS[dateUtcHumalis(x, ligne).getUTCDay()];
    case 'debutSemaine': {
      const date = dateUtcHumalis(x, ligne);
      date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
      return texteDateUtcHumalis(date);
    }
    case 'debutMois': {
      dateUtcHumalis(x, ligne);
      return x.slice(0, 8) + '01';
    }
    case 'debutAnnee': {
      dateUtcHumalis(x, ligne);
      return x.slice(0, 5) + '01-01';
    }
    case 'arrondi': return arrondirNombreHumalis(x, chiffres ?? 0);
    case 'majuscules': return String(x).toLocaleUpperCase('fr');
    case 'minuscules': return String(x).toLocaleLowerCase('fr');
    case 'longueur': return Array.from(String(x)).length;
    case 'valeurAbsolue': return Math.abs(x);
    case 'arrondiInferieur': return Math.floor(x);
    case 'arrondiSuperieur': return Math.ceil(x);
    case 'puissance': return puissanceExacteHumalis(x, y);
    case 'racine':
      if (x < 0) throw new RangeError("la racine d'un nombre négatif n'existe pas (ligne " + ligne + ').');
      return Math.sqrt(x);
    case 'reste':
      if (y === 0) throw new RangeError('division par zéro (ligne ' + ligne + ').');
      return x % y;
    case 'quotient':
      if (y === 0) throw new RangeError('division par zéro (ligne ' + ligne + ').');
      return Math.trunc(x / y);
    case 'enDecimal': return enDecimalHumalis(x);
    case 'enNombre': return estDecimalHumalis(x) ? Number(x.toJSON()) : x;
  }
  throw new Error('fonction de ligne inconnue : ' + nom);
}

function decalerLigneHumalis(d, n, unite, signe) {
  if (d === null || d === undefined || n === null || n === undefined) return null;
  const pas = entierLoinDeZeroHumalis(n) * signe;
  const date = dateUtcHumalis(d);
  if (unite === 'mois') {
    // Le jour reste le même, ramené au dernier jour du mois s'il n'existe pas (31 janvier + 1 mois → 28 février).
    const jour = date.getUTCDate();
    date.setUTCDate(1);
    date.setUTCMonth(date.getUTCMonth() + pas);
    const dernier = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
    date.setUTCDate(Math.min(jour, dernier));
  } else date.setUTCDate(date.getUTCDate() + pas * (unite === 'semaines' ? 7 : 1));
  return texteDateUtcHumalis(date);
}

/** « est » et « est different de » comparent aussi les manques ; une autre comparaison avec un manque est fausse. */
function compareLigneHumalis(operateur, a, b) {
  const manque = (x) => x === null || x === undefined;
  // Deux décimaux se comparent par leur valeur exacte (0,10 est égal à 0,1).
  if (estDecimalHumalis(a) && estDecimalHumalis(b)) {
    const c = comparerDecimauxHumalis(a, b);
    switch (operateur) {
      case 'egal': return c === 0;
      case 'different': return c !== 0;
      case 'inferieur': return c < 0;
      case 'superieur': return c > 0;
      case 'inferieurOuEgal': return c <= 0;
      case 'superieurOuEgal': return c >= 0;
    }
  }
  switch (operateur) {
    case 'egal': return manque(a) ? manque(b) : !manque(b) && a === b;
    case 'different': return !compareLigneHumalis('egal', a, b);
    case 'rien': return manque(a);
    case 'vide': return a === '';
    case 'vrai': return a === true;
    case 'faux': return a === false;
  }
  if (manque(a) || manque(b)) return false;
  switch (operateur) {
    case 'inferieur': return a < b;
    case 'superieur': return a > b;
    case 'inferieurOuEgal': return a <= b;
    case 'superieurOuEgal': return a >= b;
    case 'contient': return String(a).includes(String(b));
    case 'commencePar': return String(a).startsWith(String(b));
    case 'finitPar': return String(a).endsWith(String(b));
  }
  throw new Error('comparaison inconnue : ' + operateur);
}

/**
 * Un calcul sur un groupe de lignes : les manques sont ignorés ; une somme sans valeur vaut 0, les autres calculs rien.
 * « decimal » : des décimaux, calculés exactement (la somme d'abord, puis la règle de Humalis : comme DuckDB).
 */
function agregerHumalis(operation, g, lire, decimal) {
  const valeurs = [];
  for (const l of g) {
    const x = lire(l);
    if (x !== null && x !== undefined) valeurs.push(x);
  }
  if (operation === 'nombre') return valeurs.length;
  if (decimal) {
    if (operation === 'somme') return agregatDecimalHumalis(valeurs, 'somme');
    return valeurs.length ? agregatDecimalHumalis(valeurs, operation) : null;
  }
  if (operation === 'somme') {
    let s = 0;
    for (const x of valeurs) s += x;
    return s;
  }
  if (!valeurs.length) return null;
  switch (operation) {
    case 'moyenne': {
      let s = 0;
      for (const x of valeurs) s += x;
      return s / valeurs.length;
    }
    case 'minimum': return valeurs.reduce((m, x) => (x < m ? x : m));
    case 'maximum': return valeurs.reduce((m, x) => (x > m ? x : m));
    case 'mediane': return quantileHumalis(valeurs, 0.5);
    case 'ecartType': {
      // L'algorithme de Welford, comme stddev_pop de DuckDB : les deux moteurs rendent les mêmes chiffres.
      let n = 0;
      let moyenne = 0;
      let m2 = 0;
      for (const x of valeurs) {
        n++;
        const ecart = x - moyenne;
        moyenne += ecart / n;
        m2 += ecart * (x - moyenne);
      }
      return Math.sqrt(m2 / n);
    }
  }
  throw new Error('calcul inconnu : ' + operation);
}

/** Le quantile continu (interpolation linéaire entre les deux valeurs voisines), comme quantile_cont et pandas. */
function quantileHumalis(valeurs, q) {
  const tries = [...valeurs].sort((a, b) => a - b);
  const position = (tries.length - 1) * q;
  const bas = Math.floor(position);
  const haut = Math.ceil(position);
  // lo × (1 - d) + hi × d : la même interpolation que quantile_cont de DuckDB.
  const d = position - bas;
  return bas === haut ? tries[bas] : tries[bas] * (1 - d) + tries[haut] * d;
}

/** L'ordre d'un tri : textes dans l'ordre français, manques à la fin dans les deux sens. */
function comparerValeursHumalis(a, b, type) {
  const ma = a === null || a === undefined;
  const mb = b === null || b === undefined;
  if (ma || mb) return ma && mb ? 0 : ma ? 1 : -1;
  if (type === 'texte') return ordreFrancaisHumalis.compare(a, b);
  if (estDecimalHumalis(a) && estDecimalHumalis(b)) return comparerDecimauxHumalis(a, b);
  return a < b ? -1 : a > b ? 1 : 0;
}

// ─── Les fichiers : colonnes, CSV et JSON ────────────────────────────────

const formatDuCheminHumalis = (chemin) => {
  const bas = String(chemin).toLowerCase();
  if (/\.(csv|tsv|txt)$/.test(bas)) return 'csv';
  if (bas.endsWith('.parquet')) return 'parquet';
  if (/\.(json|jsonl|ndjson)$/.test(bas)) return 'json';
  return undefined;
};

/** Un nom de colonne en nom Humalis, comme le compilateur (src/donnees/schema.ts). */
function nomDeColonneHumalis(brut, rang, pris) {
  let nom = String(brut).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae')
    .replace(/[^a-z0-9_]+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');
  if (!nom) nom = 'colonne_' + rang;
  if (/^[0-9]/.test(nom)) nom = 'c_' + nom;
  let unique = nom;
  for (let n = 2; pris.has(unique); n++) unique = nom + '_' + n;
  pris.add(unique);
  return unique;
}

function devinerSeparateurHumalis(premiereLigne) {
  const comptes = new Map([[';', 0], [',', 0], ['\t', 0], ['|', 0]]);
  let dansGuillemets = false;
  for (const c of premiereLigne) {
    if (c === '"') dansGuillemets = !dansGuillemets;
    else if (!dansGuillemets && comptes.has(c)) comptes.set(c, comptes.get(c) + 1);
  }
  let meilleur = ';';
  for (const [c, n] of comptes) if (n > comptes.get(meilleur)) meilleur = c;
  return comptes.get(meilleur) > 0 ? meilleur : ',';
}

function decouperCsvHumalis(texte, separateur, maximum = Infinity) {
  const lignes = [];
  let ligne = [];
  let caseLue = '';
  let dansGuillemets = false;
  let i = texte.charCodeAt(0) === 0xfeff ? 1 : 0;
  for (; i < texte.length && lignes.length < maximum; i++) {
    const c = texte[i];
    if (dansGuillemets) {
      if (c === '"' && texte[i + 1] === '"') { caseLue += '"'; i++; }
      else if (c === '"') dansGuillemets = false;
      else caseLue += c;
    } else if (c === '"' && caseLue === '') dansGuillemets = true;
    else if (c === separateur) { ligne.push(caseLue); caseLue = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && texte[i + 1] === '\n') i++;
      ligne.push(caseLue);
      caseLue = '';
      if (!(ligne.length === 1 && ligne[0] === '')) lignes.push(ligne);
      ligne = [];
    } else caseLue += c;
  }
  if (maximum === Infinity && dansGuillemets) throw new SyntaxError('un guillemet du fichier CSV n’est pas fermé.');
  if (lignes.length < maximum && (caseLue !== '' || ligne.length)) {
    ligne.push(caseLue);
    lignes.push(ligne);
  }
  return lignes;
}

/**
 * Une source de tableau : un chemin (un texte), ou un fichier choisi dans une page ({ nom, brut }). Son nom sert au
 * format et aux messages ; l'environnement (Node, navigateur) fournit sa lecture : texteDeSourceHumalis,
 * existeSourceHumalis, premiereLigneHumalis, et cheminPourDuckdbHumalis pour DuckDB.
 */
const nomDeSourceHumalis = (source) => (source !== null && typeof source === 'object' ? String(source.nom ?? '') : String(source));

/** Ce qu'il faut pour lire un CSV : le séparateur, la virgule décimale, et chaque colonne du fichier (dans son ordre). */
function planCsvHumalis(d, source) {
  const chemin = nomDeSourceHumalis(source);
  let premiere;
  const lirePremiere = () => (premiere ??= premiereLigneHumalis(source));
  const separateur = d.separateur ?? devinerSeparateurHumalis(lirePremiere());
  const virguleDecimale = d.virguleDecimale === true || separateur === ';';
  let fichier;
  if (d.sansEntete) {
    const n = decouperCsvHumalis(lirePremiere(), separateur, 1)[0]?.length ?? 0;
    fichier = Array.from({ length: n }, (_, i) => ({ brut: 'colonne_' + (i + 1), nom: 'colonne_' + (i + 1) }));
  } else {
    const entete = decouperCsvHumalis(lirePremiere(), separateur, 1)[0] ?? [];
    const pris = new Set();
    fichier = entete.map((brut, i) => ({ brut, nom: nomDeColonneHumalis(brut, i + 1, pris) }));
  }
  for (const c of d.colonnes) {
    const trouvee = fichier.find((f) => (c[3] !== undefined ? f.brut === c[3] : f.nom === c[0]));
    if (!trouvee) throw new Error('le fichier « ' + chemin + ' » n’a pas de colonne « ' + (c[3] ?? c[0]) + ' » (ligne ' + d.ligne + ').');
    trouvee.colonne = c;
  }
  return { separateur, virguleDecimale, fichier };
}

const QUOI_PAR_TYPE_HUMALIS = { entier: 'un nombre entier', nombre: 'un nombre', decimal: 'un nombre décimal', date: 'une date (AAAA-MM-JJ)', booleen: 'un booléen (true ou false)' };

/** Le motif d'un décimal écrit dans un fichier : virgule (CSV « ; ») ou point ; sans exposant. Le même en SQL. */
const motifDecimalHumalis = (virguleDecimale) => (virguleDecimale ? '^[+-]?([0-9]+(,[0-9]*)?|,[0-9]+)$' : '^[+-]?([0-9]+([.][0-9]*)?|[.][0-9]+)$');

/** Une case lue dans un fichier, dans le type de sa colonne ; une case vide est un manque (un texte vide pour un texte). */
function valeurDeCaseHumalis(brute, type, virguleDecimale, ou, ligne) {
  if (type === 'texte') return brute;
  const c = brute.trim();
  if (c === '') return null;
  const refus = (quoi) => new TypeError(ou() + ' : « ' + brute + ' » n’est pas ' + quoi + (ligne ? ' (ligne ' + ligne + ').' : '.'));
  switch (type) {
    case 'entier':
      if (!/^[+-]?[0-9]+$/.test(c) || !Number.isSafeInteger(Number(c))) throw refus('un nombre entier');
      return Number(c);
    case 'nombre': {
      const texte = virguleDecimale ? c.replace(',', '.') : c;
      if (!/^[+-]?([0-9]+(\.[0-9]*)?|\.[0-9]+)([eE][+-]?[0-9]+)?$/.test(texte) || (virguleDecimale && /\./.test(c))) throw refus('un nombre');
      return Number(texte);
    }
    case 'decimal': {
      if (!new RegExp(motifDecimalHumalis(virguleDecimale)).test(c)) throw refus('un nombre décimal');
      const texte = c.replace(',', '.');
      return enDecimalHumalis(texte.startsWith('.') || texte.startsWith('-.') || texte.startsWith('+.') ? texte.replace('.', '0.') : texte.replace(/\.$/, ''));
    }
    case 'date':
      if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(c) || texteDateUtcHumalis(dateUtcHumalis(c)) !== c) throw refus('une date (AAAA-MM-JJ)');
      return c;
    case 'booleen': {
      const bas = c.toLowerCase();
      if (bas !== 'true' && bas !== 'false') throw refus('un booléen (true ou false)');
      return bas === 'true';
    }
  }
  return brute;
}

function lireCsvRepliHumalis(d, source) {
  const chemin = nomDeSourceHumalis(source);
  const { separateur, virguleDecimale, fichier } = planCsvHumalis(d, source);
  const lignes = decouperCsvHumalis(texteDeSourceHumalis(source), separateur);
  const donnees = d.sansEntete ? lignes : lignes.slice(1);
  const rangs = d.colonnes.map((c) => fichier.findIndex((f) => f.colonne === c));
  return donnees.map((cases, n) => {
    const l = {};
    d.colonnes.forEach((c, i) => {
      l[c[0]] = valeurDeCaseHumalis(cases[rangs[i]] ?? '', c[1], virguleDecimale, () => 'le fichier « ' + chemin + ' », à sa ligne ' + (n + (d.sansEntete ? 1 : 2)) + ', colonne « ' + c[0] + ' »', d.ligne);
    });
    return l;
  });
}

function lireJsonRepliHumalis(d, source) {
  const chemin = nomDeSourceHumalis(source);
  const texte = texteDeSourceHumalis(source).replace(/^﻿/, '');
  const objets = /\.(jsonl|ndjson)$/i.test(chemin) ? texte.split(/\r?\n/).filter((x) => x.trim()).map((x) => JSON.parse(x)) : JSON.parse(texte);
  if (!Array.isArray(objets)) throw new TypeError('le fichier « ' + chemin + ' » n’est pas une liste d’objets JSON (ligne ' + d.ligne + ').');
  return objets.map((objet, n) => {
    const l = {};
    for (const c of d.colonnes) {
      const x = objet?.[c[3] ?? c[0]];
      const ou = () => 'le fichier « ' + chemin + ' », à son objet ' + (n + 1) + ', colonne « ' + c[0] + ' »';
      if (x === null || x === undefined) l[c[0]] = null;
      else if (c[1] === 'texte') l[c[0]] = typeof x === 'object' ? JSON.stringify(x) : String(x);
      else if (c[1] === 'decimal') {
        if (typeof x !== 'number' && typeof x !== 'string') throw new TypeError(ou() + ' : ' + JSON.stringify(x) + ' n’est pas un nombre décimal.');
        l[c[0]] = valeurDeCaseHumalis(String(x), 'decimal', false, ou, d.ligne);
      }
      else if (c[1] === 'entier' || c[1] === 'nombre') {
        if (typeof x !== 'number' || !Number.isFinite(x) || (c[1] === 'entier' && !Number.isSafeInteger(x))) throw new TypeError(ou() + ' : ' + JSON.stringify(x) + ' n’est pas ' + (c[1] === 'entier' ? 'un nombre entier' : 'un nombre') + '.');
        l[c[0]] = x;
      } else if (c[1] === 'booleen') {
        if (typeof x !== 'boolean') throw new TypeError(ou() + ' : ' + JSON.stringify(x) + ' n’est pas un booléen.');
        l[c[0]] = x;
      } else l[c[0]] = valeurDeCaseHumalis(String(x), 'date', false, ou, d.ligne);
    }
    return l;
  });
}

// ─── L'exécuteur de repli ────────────────────────────────────────────────

const lignesRepliTableauxHumalis = new WeakMap();

/** Les lignes d'un tableau (des objets par nom de colonne), dans leur ordre. */
function lignesTableauHumalis(t) {
  if (t.d.op === 'croise') preparerCroiseHumalis(t);
  const duckdb = moteurTableauxHumalis();
  if (duckdb) {
    // Un tableau croisé nomme ses colonnes en SQL « __case1 »… : elles reprennent ici leur nom.
    const sql = (c) => (t.d.op === 'croise' && c[3] ? c[3] : c[0]);
    const noms = t.colonnes.map((c) => nomSqlHumalis(sql(c))).join(', ');
    const lignes = requeteDuckdbHumalis(t, (n) => 'SELECT ' + noms + ' FROM ' + n + ' ORDER BY __rang');
    return lignesDecimalesHumalis(t.d.op === 'croise' ? lignes.map((l) => Object.fromEntries(t.colonnes.map((c) => [c[0], l[sql(c)]]))) : lignes, t.colonnes);
  }
  return lignesRepliHumalis(t);
}

/** Une adresse n'est pas un fichier : DuckDB ne doit jamais la recevoir. */
function verifierCheminSourceHumalis(source, ligne) {
  if (typeof source === 'string' && /^[a-z][a-z0-9+.-]+:\/\//i.test(source)) throw new Error('« ' + source + ' » est une adresse : un tableau se lit dans un fichier (ligne ' + ligne + ').');
}
/** Le nom exact d'un fichier pour DuckDB : « ventes [2026].csv » n'est pas un motif (il lirait « ventes 2.csv »). */
const cheminExactHumalis = (chemin) => chemin.replace(/[*?[]/g, '[$&]');

function lignesRepliHumalis(t) {
  const deja = lignesRepliTableauxHumalis.get(t);
  if (deja) return deja;
  const d = t.d;
  const v = d.valeurs ?? [];
  const source = () => lignesRepliHumalis(d.source);
  let lignes;
  switch (d.op) {
    case 'lire': {
      const source = v[0];
      verifierCheminSourceHumalis(source, d.ligne);
      const chemin = nomDeSourceHumalis(source);
      const format = d.format ?? formatDuCheminHumalis(chemin);
      if (format === 'parquet') throw new Error('lire un fichier Parquet demande DuckDB (ligne ' + d.ligne + ').' + CONSEIL_DUCKDB_HUMALIS);
      if (!existeSourceHumalis(source)) throw new Error('le fichier « ' + chemin + ' » n’existe pas (ligne ' + d.ligne + ').');
      lignes = format === 'json' ? lireJsonRepliHumalis(d, source) : lireCsvRepliHumalis(d, source);
      break;
    }
    case 'liste': {
      if (!Array.isArray(v[0])) throw new TypeError('« en tableau de » attend une liste de fiches (ligne ' + d.ligne + ').');
      lignes = v[0].map((fiche) => Object.fromEntries(d.colonnes.map((c) => [c[0], fiche?.[c[2] ?? c[0]] ?? null])));
      break;
    }
    case 'filtre':
      lignes = source().filter((l) => d.garder(l, v));
      break;
    case 'tri': {
      const rangs = source().map((l, i) => [l, i]);
      rangs.sort((a, b) => {
        for (const [colonne, type, decroissant] of d.cles) {
          const ma = a[0][colonne] === null || a[0][colonne] === undefined;
          const mb = b[0][colonne] === null || b[0][colonne] === undefined;
          let c = comparerValeursHumalis(a[0][colonne], b[0][colonne], type);
          if (decroissant && !ma && !mb) c = -c;
          if (c) return c;
        }
        return a[1] - b[1];
      });
      lignes = rangs.map((x) => x[0]);
      break;
    }
    case 'premiers': {
      const n = Number(v[0]);
      if (!Number.isFinite(n)) throw new RangeError('le nombre de lignes n’est pas un nombre fini (ligne ' + d.ligne + ').');
      lignes = source().slice(0, Math.max(0, entierLoinDeZeroHumalis(n)));
      break;
    }
    case 'colonnes':
      lignes = source().map((l) => Object.fromEntries(d.colonnes.map((c) => [c[0], l[c[0]] ?? null])));
      break;
    case 'renommer':
      lignes = source().map((l) => Object.fromEntries(d.colonnes.map((c) => [c[0], (c[0] === d.nouveau ? l[d.ancien] : l[c[0]]) ?? null])));
      break;
    case 'calculs': {
      // Une colonne après l'autre : la suivante lit la précédente, et les fenêtres voient tout le tableau.
      let courantes = source().map((l) => ({ ...l }));
      for (const [nom, calculer, fenetres] of d.calculs) {
        const f = (fenetres ?? []).map((w) => fenetreRepliHumalis(w, courantes, v));
        courantes = courantes.map((l, i) => ({ ...l, [nom]: calculer(l, v, f, i) ?? null }));
      }
      lignes = courantes.map((ligne) => Object.fromEntries(d.colonnes.map((c) => [c[0], ligne[c[0]] ?? null])));
      break;
    }
    case 'resume':
      lignes = resumeRepliHumalis(d, source(), v);
      break;
    case 'joindre':
      lignes = jointureRepliHumalis(d, source(), lignesRepliHumalis(d.autre));
      break;
    case 'sansManquants':
      lignes = source().filter((l) => d.noms.every((n) => l[n] !== null && l[n] !== undefined));
      break;
    case 'remplir':
      lignes = source().map((l) => ({ ...l, [d.colonne]: l[d.colonne] ?? v[0] }));
      break;
    case 'statistiques':
      lignes = d.mesurees.map((nom) => {
        const g = source();
        const valeurs = g.map((l) => l[nom]).filter((x) => x !== null && x !== undefined).map((x) => (estDecimalHumalis(x) ? Number(x.toJSON()) : x));
        return {
          colonne: nom, nombre: valeurs.length, manquants: g.length - valeurs.length,
          minimum: agregerHumalis('minimum', valeurs, (x) => x), maximum: agregerHumalis('maximum', valeurs, (x) => x),
          moyenne: agregerHumalis('moyenne', valeurs, (x) => x), ecart_type: agregerHumalis('ecartType', valeurs, (x) => x),
          premier_quartile: valeurs.length ? quantileHumalis(valeurs, 0.25) : null, mediane: agregerHumalis('mediane', valeurs, (x) => x),
          troisieme_quartile: valeurs.length ? quantileHumalis(valeurs, 0.75) : null,
        };
      });
      break;
    case 'croise':
      lignes = croiseRepliHumalis(t, source(), v);
      break;
    case 'sql':
      throw new Error('« requete sql » demande DuckDB (ligne ' + d.ligne + ').' + CONSEIL_DUCKDB_HUMALIS);
    default:
      throw new Error('opération de tableau inconnue : ' + d.op);
  }
  lignesRepliTableauxHumalis.set(t, lignes);
  return lignes;
}

/** Une fenêtre (« cumul de », « rang par »…) : sa valeur pour chaque ligne, dans l'ordre du tableau, groupe par groupe. */
function fenetreRepliHumalis(w, lignes, v) {
  const sortie = new Array(lignes.length).fill(null);
  const groupes = new Map();
  lignes.forEach((l, i) => {
    const cle = JSON.stringify(w.partition ? w.partition(l, v).map((x) => x ?? null) : []);
    if (!groupes.has(cle)) groupes.set(cle, []);
    groupes.get(cle).push(i);
  });
  for (const indices of groupes.values()) {
    const valeurs = indices.map((i) => w.valeur(lignes[i], v) ?? null);
    const n = valeurs.length;
    switch (w.op) {
      case 'cumul': {
        let somme = w.type === 'decimal' ? decimalHumalis(0n, 0) : 0;
        let vu = false;
        valeurs.forEach((x, k) => {
          if (x !== null) { somme = w.type === 'decimal' ? additionDecimaleHumalis(somme, x) : somme + x; vu = true; }
          sortie[indices[k]] = vu ? somme : null;
        });
        break;
      }
      case 'precedent':
        valeurs.forEach((_, k) => { sortie[indices[k]] = k > 0 ? valeurs[k - 1] : null; });
        break;
      case 'suivant':
        valeurs.forEach((_, k) => { sortie[indices[k]] = k < n - 1 ? valeurs[k + 1] : null; });
        break;
      case 'moyenneGlissante':
        valeurs.forEach((_, k) => {
          if (w.type === 'decimal') {
            sortie[indices[k]] = agregerHumalis('moyenne', valeurs.slice(Math.max(0, k - w.lignes + 1), k + 1), (x) => x, true);
            return;
          }
          let somme = 0;
          let compte = 0;
          for (let j = Math.max(0, k - w.lignes + 1); j <= k; j++) if (valeurs[j] !== null) { somme += valeurs[j]; compte++; }
          sortie[indices[k]] = compte ? somme / compte : null;
        });
        break;
      case 'rang': {
        // Le rang de compétition (1, 1, 3…), comme rank() : les égaux ont le même, les manques viennent à la fin.
        const ordre = valeurs.map((x, k) => k).sort((a, b) => {
          const ma = valeurs[a] === null;
          const mb = valeurs[b] === null;
          let c = comparerValeursHumalis(valeurs[a], valeurs[b], w.type);
          if (w.decroissant && !ma && !mb) c = -c;
          return c || a - b;
        });
        let rang = 0;
        ordre.forEach((k, position) => {
          const precedent = position > 0 ? ordre[position - 1] : undefined;
          if (precedent === undefined || comparerValeursHumalis(valeurs[precedent], valeurs[k], w.type) !== 0) rang = position + 1;
          sortie[indices[k]] = rang;
        });
        break;
      }
    }
  }
  return sortie;
}

/** Les groupes d'un résumé, dans l'ordre de leur première apparition (un seul groupe sans clé, même vide). */
function groupesHumalis(lignes, cles, v) {
  const groupes = new Map();
  if (!cles.length) return [{ valeurs: [], lignes }];
  for (const l of lignes) {
    const valeurs = cles.map(([, calculer]) => calculer(l, v) ?? null);
    const cle = JSON.stringify(valeurs);
    let groupe = groupes.get(cle);
    if (!groupe) groupes.set(cle, (groupe = { valeurs, lignes: [] }));
    groupe.lignes.push(l);
  }
  return [...groupes.values()];
}

function resumeRepliHumalis(d, lignes, v) {
  const sortie = groupesHumalis(lignes, d.cles, v).map((groupe) => {
    const l = {};
    d.cles.forEach(([nom], i) => { l[nom] = groupe.valeurs[i]; });
    for (const [nom, calculer] of d.calculs) l[nom] = calculer(groupe.lignes, v) ?? null;
    return l;
  });
  if (d.parFrequence) {
    const nom = d.calculs[0][0];
    const rangs = sortie.map((l, i) => [l, i]).sort((a, b) => b[0][nom] - a[0][nom] || a[1] - b[1]);
    return rangs.map((x) => x[0]);
  }
  return sortie;
}

function jointureRepliHumalis(d, gauche, droite) {
  const cleDe = (l, cote) => {
    const valeurs = d.paires.map((p) => l[p[cote]]);
    return valeurs.some((x) => x === null || x === undefined) ? undefined : JSON.stringify(valeurs);
  };
  const index = new Map();
  droite.forEach((l, i) => {
    const cle = cleDe(l, 1);
    if (cle === undefined) return;
    if (!index.has(cle)) index.set(cle, []);
    index.get(cle).push(i);
  });
  const clesPartagees = d.reliant ? new Set() : new Set(d.paires.map((p) => p[0]));
  const nomsGauche = new Set(Object.keys(gauche[0] ?? {}));
  const assembler = (a, b) => Object.fromEntries(d.colonnes.map((c) => {
    const nom = c[0];
    if (clesPartagees.has(nom)) return [nom, a?.[nom] ?? b?.[nom] ?? null];
    const deGauche = a ? nom in a : nomsGauche.has(nom) || !(b && nom in b);
    return [nom, (deGauche ? a?.[nom] : b?.[nom]) ?? null];
  }));
  const sortie = [];
  const vues = new Set();
  for (const a of gauche) {
    const cle = cleDe(a, 0);
    const trouvees = cle === undefined ? undefined : index.get(cle);
    if (trouvees) {
      for (const i of trouvees) {
        vues.add(i);
        sortie.push(assembler(a, droite[i]));
      }
    } else if (d.jointure !== 'interne') sortie.push(assembler(a, null));
  }
  if (d.jointure === 'complete') droite.forEach((b, i) => { if (!vues.has(i)) sortie.push(assembler(null, b)); });
  return sortie;
}

/** Les colonnes d'un tableau croisé : les valeurs distinctes de la seconde clé, dans l'ordre (français pour des textes). */
function enTetesCroiseHumalis(d, valeurs) {
  const parCle = new Map();
  for (const x of valeurs) if (x !== null && x !== undefined && !parCle.has(JSON.stringify(x))) parCle.set(JSON.stringify(x), x);
  const distinctes = [...parCle.values()];
  distinctes.sort((a, b) => comparerValeursHumalis(a, b, d.entetes[0]));
  return distinctes;
}

const nomDEnTeteHumalis = (x) => (typeof x === 'boolean' ? (x ? 'vrai' : 'faux') : String(x));

function preparerCroiseHumalis(t) {
  if (t.entetes) return;
  const d = t.d;
  const v = d.valeurs ?? [];
  const duckdb = moteurTableauxHumalis();
  const valeurs = duckdb
    ? requeteDuckdbHumalis(d.source, (n) => 'SELECT DISTINCT ' + d.entetes[2] + ' AS e FROM ' + n, v).map((l) => l.e)
    : lignesRepliHumalis(d.source).map((l) => d.entetes[1](l, v));
  t.entetes = enTetesCroiseHumalis(d, valeurs);
  // Les noms des colonnes viennent des données : en SQL, des noms sûrs (DuckDB confond « abricot » et « Abricot »).
  t.colonnes = [d.colonnes[0], ...t.entetes.map((x, i) => [nomDEnTeteHumalis(x), d.calcul[0], null, '__case' + (i + 1)])];
}

function croiseRepliHumalis(t, lignes, v) {
  const d = t.d;
  const groupes = groupesHumalis(lignes, [[d.lignes[0], d.lignes[1]]], v);
  return groupes.map((groupe) => {
    const l = { [d.lignes[0]]: groupe.valeurs[0] };
    for (const x of t.entetes) {
      const dedans = groupe.lignes.filter((ligne) => compareLigneHumalis('egal', d.entetes[1](ligne, v), x));
      l[nomDEnTeteHumalis(x)] = dedans.length ? d.calcul[1](dedans, v) ?? null : null;
    }
    return l;
  });
}

// ─── DuckDB ──────────────────────────────────────────────────────────────

/** DuckDB, quand l'environnement en a un : moteurTableauxHumalis() le donne (ou null), et sa méthode requete(sql, valeurs). */
let etatDuckdbHumalis;

/** Un message de DuckDB : celui de Humalis s'il en vient (« division par zéro (ligne 12). »), sinon dit tel quel. */
function messageDuckdbHumalis(message) {
  // Une erreur levée par le SQL de Humalis (error('… (ligne 12).')) : son texte, sans l'en-tête de DuckDB.
  const notre = /^(?:[A-Za-z ]+Error: )?([\s\S]*\(ligne \d+\)\.)$/.exec(message.trim());
  if (notre) return notre[1].trim();
  // Une case qui n'a pas le type de sa colonne : la même phrase que l'exécuteur de repli.
  const csv = /CSV Error on Line: (\d+)[\s\S]*?Error when converting column "([^"]+)"\. Could not convert string "([^"]*)" to '(\w+)'[\s\S]*?file = ([^\n]+)/.exec(message);
  if (csv) {
    const quoi = { BIGINT: QUOI_PAR_TYPE_HUMALIS.entier, DOUBLE: QUOI_PAR_TYPE_HUMALIS.nombre, DATE: QUOI_PAR_TYPE_HUMALIS.date, BOOLEAN: QUOI_PAR_TYPE_HUMALIS.booleen }[csv[4]] ?? 'du type de sa colonne';
    return 'le fichier « ' + csv[5].trim() + ' », à sa ligne ' + csv[1] + ', colonne « ' + csv[2] + ' » : « ' + csv[3] + ' » n’est pas ' + quoi + '.';
  }
  if (/Needed scale \d+ to accurately represent the multiplication result/.test(message)) return 'un produit de décimaux demande plus de 38 décimales : convertissez un des facteurs (en nombre de …).';
  if (/Overflow in (HUGEINT|DECIMAL|addition|subtraction|multiplication)/i.test(message)) return 'un calcul de décimaux dépasse 38 chiffres.';
  return 'le moteur de données (DuckDB) a refusé : ' + message.replace(/^[A-Za-z ]+Error: /, '');
}

/**
 * Une colonne décimale d'un CSV ou d'un JSON : lue en texte, vérifiée par le même motif que l'exécuteur de repli, puis
 * convertie en DECIMAL(38, n), n étant le plus grand nombre de décimales de la colonne (mesuré une fois, par une
 * première lecture) : chaque chiffre est gardé, sans arrondi.
 */
function caseDecimaleSqlHumalis(brut, nom, chemin, virguleDecimale, echelle, ligne, decalage) {
  const v = 'trim(' + nomSqlHumalis(brut) + ')';
  const texte = virguleDecimale ? 'replace(' + v + ", ',', '.')" : v;
  const refus = texteSqlHumalis('le fichier « ' + chemin + ' », à sa ligne ') + ' || CAST(ordinality + ' + decalage + ' AS VARCHAR) || '
    + texteSqlHumalis(', colonne « ' + nom + ' » : « ') + ' || ' + v + ' || ' + texteSqlHumalis(' » n’est pas un nombre décimal (ligne ' + ligne + ').');
  return 'CASE WHEN ' + v + " IS NULL OR " + v + " = '' THEN NULL WHEN regexp_full_match(" + v + ', ' + texteSqlHumalis(motifDecimalHumalis(virguleDecimale)) + ') THEN CAST(' + texte
    + ' AS DECIMAL(38, ' + echelle + ')) ELSE error(' + refus + ') END';
}

const echellesDecimalesHumalis = new Map();

/** Le plus grand nombre de décimales de chaque colonne décimale d'un fichier (une lecture en texte, retenue). */
function echellesHumalis(lecture, chemin, colonnes, virguleDecimale) {
  if (!colonnes.length) return [];
  const cle = JSON.stringify([chemin, lecture, colonnes]);
  if (echellesDecimalesHumalis.has(cle)) return echellesDecimalesHumalis.get(cle);
  const separateur = virguleDecimale ? "','" : "'.'";
  const mesures = colonnes.map((c, i) => {
    const v = 'trim(' + nomSqlHumalis(c) + ')';
    return 'coalesce(max(CASE WHEN strpos(' + v + ', ' + separateur + ') > 0 THEN length(' + v + ') - strpos(' + v + ', ' + separateur + ') ELSE 0 END), 0) AS e' + i;
  });
  const ligne = etatDuckdbHumalis.requete('SELECT ' + mesures.join(', ') + ' FROM ' + lecture.replace('?{0}', '$1'), [chemin])[0];
  // 28 décimales au plus, comme un décimal de Humalis : au-delà, la conversion le dira.
  const echelles = colonnes.map((_, i) => Math.min(Number(ligne['e' + i]), 28));
  echellesDecimalesHumalis.set(cle, echelles);
  return echelles;
}

/** La lecture d'un fichier en SQL : les colonnes voulues, renommées et typées, et leur ordre dans le fichier (__rang). */
function lectureSqlHumalis(d, source) {
  verifierCheminSourceHumalis(source, d.ligne);
  const chemin = nomDeSourceHumalis(source);
  const format = d.format ?? formatDuCheminHumalis(chemin);
  if (!existeSourceHumalis(source)) throw new Error('le fichier « ' + chemin + ' » n’existe pas (ligne ' + d.ligne + ').');
  const nomDuckdb = cheminPourDuckdbHumalis(source);
  const choix = [];
  let lecture;
  if (format === 'csv') {
    const { separateur, virguleDecimale, fichier } = planCsvHumalis(d, source);
    const types = '{' + fichier.map((f) => texteSqlHumalis(f.brut) + ': ' + texteSqlHumalis(f.colonne ? TYPES_SQL_HUMALIS[f.colonne[1]] : 'VARCHAR')).join(', ') + '}';
    lecture = 'read_csv(?{0}, delim=' + texteSqlHumalis(separateur) + ', header=' + (d.sansEntete ? 'false' : 'true') + (virguleDecimale ? ", decimal_separator=','" : '') + ", quote='\"', escape='\"', columns=" + types + ')';
    const decimales = d.colonnes.filter((c) => c[1] === 'decimal').map((c) => fichier.find((x) => x.colonne === c).brut);
    const echelles = echellesHumalis(lecture, nomDuckdb, decimales, virguleDecimale);
    for (const c of d.colonnes) {
      const f = fichier.find((x) => x.colonne === c);
      // Une case vide d'une colonne de textes est un texte vide, comme dans l'exécuteur de repli.
      if (c[1] === 'decimal') choix.push(caseDecimaleSqlHumalis(f.brut, c[0], chemin, virguleDecimale, echelles[decimales.indexOf(f.brut)], d.ligne, d.sansEntete ? 0 : 1) + ' AS ' + nomSqlHumalis(c[0]));
      else choix.push((c[1] === 'texte' ? 'coalesce(' + nomSqlHumalis(f.brut) + ", '')" : nomSqlHumalis(f.brut)) + ' AS ' + nomSqlHumalis(c[0]));
    }
  } else if (format === 'json') {
    const types = '{' + d.colonnes.map((c) => texteSqlHumalis(c[3] ?? c[0]) + ': ' + texteSqlHumalis(TYPES_SQL_HUMALIS[c[1]])).join(', ') + '}';
    lecture = 'read_json(?{0}, format=' + (/\.(jsonl|ndjson)$/i.test(chemin) ? "'newline_delimited'" : "'array'") + ', columns=' + types + ')';
    const decimales = d.colonnes.filter((c) => c[1] === 'decimal').map((c) => c[3] ?? c[0]);
    const echelles = echellesHumalis(lecture, nomDuckdb, decimales, false);
    for (const c of d.colonnes) {
      const brut = c[3] ?? c[0];
      choix.push((c[1] === 'decimal' ? caseDecimaleSqlHumalis(brut, c[0], chemin, false, echelles[decimales.indexOf(brut)], d.ligne, 0) : nomSqlHumalis(brut)) + ' AS ' + nomSqlHumalis(c[0]));
    }
  } else if (format === 'parquet') {
    // Chaque colonne attendue est dans le fichier (un fichier choisi, ou absent à la compilation, peut ne pas l'avoir).
    const presentes = new Set(etatDuckdbHumalis.requete('SELECT column_name FROM (DESCRIBE SELECT * FROM read_parquet($1))', [nomDuckdb]).map((l) => l.column_name));
    const absente = d.colonnes.find((c) => !presentes.has(c[3] ?? c[0]));
    if (absente) throw new Error('le fichier « ' + chemin + ' » n’a pas de colonne « ' + (absente[3] ?? absente[0]) + ' » (ligne ' + d.ligne + '). Colonnes du fichier : ' + [...presentes].join(', ') + '.');
    // Une colonne décimale garde le DECIMAL du fichier (ses décimales) ; les autres prennent le type de leur colonne.
    for (const c of d.colonnes) choix.push((c[1] === 'decimal' ? nomSqlHumalis(c[3] ?? c[0]) : 'CAST(' + nomSqlHumalis(c[3] ?? c[0]) + ' AS ' + TYPES_SQL_HUMALIS[c[1]] + ')') + ' AS ' + nomSqlHumalis(c[0]));
    // Un seul fichier : son numéro de ligne, lu en parallèle.
    return 'SELECT ' + choix.join(', ') + ', file_row_number + 1 AS __rang FROM read_parquet(?{0}, file_row_number=true)';
  } else throw new Error('« ' + chemin + ' » : un tableau se lit dans un fichier .csv, .tsv, .json, .jsonl ou .parquet (ligne ' + d.ligne + ').');
  return 'SELECT ' + choix.join(', ') + ', ordinality AS __rang FROM ' + lecture + ' WITH ORDINALITY';
}

/** « en tableau de l » : les fiches de la liste, en paramètres (jamais collées dans le texte). */
function listeSqlHumalis(d) {
  const liste = d.valeurs[0];
  if (!Array.isArray(liste)) throw new TypeError('« en tableau de » attend une liste de fiches (ligne ' + d.ligne + ').');
  // Une colonne décimale : DECIMAL(38, n), n étant le plus de décimales de ses valeurs ; chaque décimal passe en texte.
  const types = d.colonnes.map((c) => {
    if (c[1] !== 'decimal') return TYPES_SQL_HUMALIS[c[1]];
    let echelle = 0;
    for (const fiche of liste) {
      const x = fiche?.[c[2] ?? c[0]];
      if (x !== null && x !== undefined) echelle = Math.max(echelle, enDecimalHumalis(x).echelle);
    }
    return 'DECIMAL(38, ' + echelle + ')';
  });
  const choix = d.colonnes.map((c, i) => 'CAST(c' + i + ' AS ' + types[i] + ') AS ' + nomSqlHumalis(c[0]));
  if (!liste.length) return { sql: 'SELECT ' + d.colonnes.map((c, i) => 'CAST(NULL AS ' + types[i] + ') AS ' + nomSqlHumalis(c[0])).join(', ') + ', 0 AS __rang WHERE false', valeurs: [] };
  const valeurs = [];
  const rangees = liste.map((fiche, n) => '(' + [...d.colonnes.map((c) => {
    const x = fiche?.[c[2] ?? c[0]] ?? null;
    valeurs.push(c[1] === 'decimal' && x !== null ? enDecimalHumalis(x).toJSON() : x);
    return '?{' + (valeurs.length - 1) + '}';
  }), String(n + 1)].join(', ') + ')');
  return { sql: 'SELECT ' + choix.join(', ') + ', __rang FROM (VALUES ' + rangees.join(', ') + ') AS v(' + [...d.colonnes.map((_, i) => 'c' + i), '__rang'].join(', ') + ')', valeurs };
}

/** Le SQL d'un tableau croisé : une colonne par valeur de la seconde clé, rien quand la case n'a aucune ligne. */
function croiseSqlHumalis(t) {
  const d = t.d;
  const base = (d.valeurs ?? []).length;
  const valeurs = [...(d.valeurs ?? []), ...t.entetes];
  const cases = t.entetes.map((x, i) => {
    const filtre = d.entetes[2] + ' IS NOT DISTINCT FROM ?{' + (base + i) + '}';
    return 'CASE WHEN count(*) FILTER (WHERE ' + filtre + ') = 0 THEN NULL ELSE ' + d.calcul[2].split('{filtre}').join(filtre) + ' END AS ' + nomSqlHumalis('__case' + (i + 1));
  });
  return { sql: 'SELECT ' + [d.lignes[2] + ' AS ' + nomSqlHumalis(d.lignes[0]), ...cases].join(', ') + ', min(__rang) AS __rang FROM {0} GROUP BY ' + d.lignes[2], valeurs };
}

/**
 * Un paramètre : « $n », ou pour un décimal « CAST($n AS DECIMAL(p, e)) » : e ses décimales, p ses chiffres, au plus
 * juste. Un DECIMAL(38, 0) ferait perdre leurs décimales aux colonnes qu'on lui unit (coalesce garde les chiffres
 * entiers d'abord).
 */
function parametreSqlHumalis(v, n) {
  if (!estDecimalHumalis(v)) return '$' + n;
  const chiffres = (v.coefficient < 0n ? -v.coefficient : v.coefficient).toString().length;
  return 'CAST($' + n + ' AS DECIMAL(' + Math.max(1, chiffres, v.echelle) + ', ' + v.echelle + '))';
}
const valeurSqlHumalis = (v) => (estDecimalHumalis(v) ? v.toJSON() : v);

/** La requête d'un tableau : ses nœuds en « WITH t1 AS (…), … », puis « fin(nom du dernier) » ; les paramètres à part. */
function requeteDuckdbHumalis(t, fin, valeursFin = [], envelopper = (requete) => requete) {
  const ctes = [];
  const valeurs = [];
  const noms = new Map();
  const nommer = (x) => {
    if (noms.has(x)) return noms.get(x);
    const d = x.d;
    const entrees = [d.source, d.autre].filter(Boolean).map(nommer);
    let sql = d.sql;
    let locales = d.valeurs ?? [];
    if (d.op === 'sql') {
      // Chaque tableau nommé dans le SQL devient une table de ce nom, dans son ordre et sans sa colonne cachée.
      for (const [nom, table] of d.tables) ctes.push(nomSqlHumalis(nom) + ' AS (SELECT * EXCLUDE (__rang) FROM ' + nommer(table) + ' ORDER BY __rang)');
      // L'ordre du résultat est celui que donne la requête (son ORDER BY) ; les colonnes, celles du type écrit.
      const choix = d.colonnes.map((c) => (c[1] === 'decimal' ? nomSqlHumalis(c[0]) : 'CAST(' + nomSqlHumalis(c[0]) + ' AS ' + TYPES_SQL_HUMALIS[c[1]] + ')') + ' AS ' + nomSqlHumalis(c[0]));
      sql = 'SELECT ' + choix.join(', ') + ', __rang FROM (SELECT *, row_number() OVER () AS __rang FROM (' + d.requete + '\n))';
    } else if (d.op === 'lire') {
      sql = lectureSqlHumalis(d, locales[0]);
      locales = [cheminPourDuckdbHumalis(locales[0])];
    } else if (d.op === 'liste') ({ sql, valeurs: locales } = listeSqlHumalis(d));
    else if (d.op === 'croise') {
      preparerCroiseHumalis(x);
      ({ sql, valeurs: locales } = croiseSqlHumalis(x));
    } else if (d.op === 'premiers') locales = [Number(locales[0])];
    const decalage = valeurs.length;
    sql = sql.replace(/\?\{(\d+)\}/g, (_, r) => parametreSqlHumalis(locales[Number(r)], decalage + Number(r) + 1)).replace(/\{([01])\}/g, (_, i) => entrees[Number(i)]);
    valeurs.push(...locales.map(valeurSqlHumalis));
    const nom = '__t' + (ctes.length + 1);
    ctes.push(nom + ' AS (' + sql + ')');
    noms.set(x, nom);
    return nom;
  };
  const dernier = nommer(t);
  const decalage = valeurs.length;
  const suite = fin(dernier).replace(/\?\{(\d+)\}/g, (_, r) => parametreSqlHumalis(valeursFin[Number(r)], decalage + Number(r) + 1));
  valeurs.push(...valeursFin.map(valeurSqlHumalis));
  return etatDuckdbHumalis.requete(envelopper('WITH ' + ctes.join(',\n') + '\n' + suite), valeurs);
}

// ─── Écrire et afficher ──────────────────────────────────────────────────

/** Une case d'un CSV écrit : « ; » entre les cases, virgule décimale, guillemets si besoin. */
function caseCsvHumalis(x) {
  if (x === null || x === undefined) return '';
  if (typeof x === 'number') return String(x).replace('.', ',');
  if (typeof x === 'bigint') return String(x);
  if (estDecimalHumalis(x)) return x.toJSON().replace('.', ',');
  if (typeof x === 'boolean') return x ? 'true' : 'false';
  const brut = String(x);
  const texte = /^[=+\-@\t\r]/.test(brut) && !/^[+-]?[0-9 \t\n\r   ().,-]+$/.test(brut) ? "'" + brut : brut;
  return /[;"\r\n]/.test(texte) ? '"' + texte.replace(/"/g, '""') + '"' : texte;
}

/** Une ligne d'un JSON écrit : un objet, ses clés dans l'ordre des colonnes. */
const objetJsonHumalis = (l, noms) => JSON.stringify(Object.fromEntries(noms.map((n) => [n, l[n] ?? null])));

function texteDuTableauHumalis(t) {
  const total = t.nombre();
  const lignes = lignesTableauHumalis(t).slice(0, 20);
  const noms = t.colonnes.map((c) => c[0]);
  const ecrire = (x) => (x === null || x === undefined ? '' : typeof x === 'boolean' ? (x ? 'vrai' : 'faux') : String(x));
  const cases = [noms, ...lignes.map((l) => noms.map((n) => ecrire(l[n])))];
  const largeurs = noms.map((_, i) => Math.max(...cases.map((r) => Array.from(r[i]).length)));
  const nombres = t.colonnes.map((c) => c[1] === 'nombre' || c[1] === 'entier' || c[1] === 'decimal');
  const rangee = (r) => r.map((x, i) => (nombres[i] ? x.padStart(largeurs[i]) : x.padEnd(largeurs[i]))).join('  ').trimEnd();
  const sortie = [rangee(cases[0]), largeurs.map((l) => '─'.repeat(l)).join('  '), ...cases.slice(1).map(rangee)];
  sortie.push(total > lignes.length ? '… ' + total + ' lignes en tout' : total + (total > 1 ? ' lignes' : ' ligne'));
  return sortie.join('\n');
}
`;

/**
 * Ce qui, dans le moteur des tableaux, est propre à Node (le programme) : lire et écrire les fichiers du disque, et
 * DuckDB dans un « worker » que le programme attend (Atomics.wait).
 */
export const TABLEAUX_NODE_JS = String.raw`
// ─── Les tableaux de données dans Node ───────────────────────────────────

const CONSEIL_DUCKDB_HUMALIS = ' Installez-le à côté du programme : npm install @duckdb/node-api';
const texteDeSourceHumalis = (source) => readFileSync(String(source), 'utf8');
const existeSourceHumalis = (source) => existsSync(String(source));
const cheminPourDuckdbHumalis = (source) => cheminExactHumalis(String(source));

/** La première ligne d'un fichier (sans le lire en entier). */
function premiereLigneHumalis(source) {
  const descripteur = openSync(String(source), 'r');
  try {
    const octets = new Uint8Array(65536);
    const n = readSync(descripteur, octets, 0, octets.length, 0);
    const texte = new TextDecoder().decode(octets.subarray(0, n)).replace(/^﻿/, '');
    return texte.split(/\r?\n/, 1)[0] ?? '';
  } finally {
    closeSync(descripteur);
  }
}

/** DuckDB s'il est installé (une seule fois par programme), sinon null : l'exécuteur de repli prend le relais. */
function moteurTableauxHumalis() {
  if (etatDuckdbHumalis !== undefined) return etatDuckdbHumalis;
  etatDuckdbHumalis = null;
  if (process.env.HUMALIS_DONNEES === 'repli') return null;
  const dossiers = [cheminDeUrlTableauxHumalis(new URL('.', import.meta.url)), process.cwd() + '/', ...(process.env.HUMALIS_DUCKDB ? [process.env.HUMALIS_DUCKDB.replace(/\/?$/, '/')] : [])];
  let module;
  for (const dossier of dossiers) {
    try {
      module = requireTableauxHumalis(dossier).resolve('@duckdb/node-api');
      break;
    } catch {
      // Pas ici : le dossier suivant.
    }
  }
  if (!module) return null;
  etatDuckdbHumalis = demarrerDuckdbHumalis(module);
  return etatDuckdbHumalis;
}

/** Le travailleur qui garde la connexion DuckDB. Il refuse toute extension et tout réseau, puis verrouille ses réglages. */
const TRAVAILLEUR_DUCKDB_HUMALIS = ${'`'}
import { workerData } from 'node:worker_threads';
const { port, signal, module } = workerData;
const repondre = (reponse) => {
  port.postMessage(reponse);
  Atomics.store(signal, 0, 1);
  Atomics.notify(signal, 0);
};
let connexion;
let probleme;
let DuckDBInstance;
let DOUBLE;
try {
  ({ DuckDBInstance, DOUBLE } = await import(module));
  const instance = await DuckDBInstance.create(':memory:');
  connexion = await instance.connect();
  // Les macros de Humalis (la division exacte des décimaux…), puis les réglages verrouillés.
  for (const macro of ${JSON.stringify(MACROS_SQL)}) await connexion.run(macro);
  for (const reglage of [
    "SET autoinstall_known_extensions = false",
    "SET autoload_known_extensions = false",
    "SET allow_unsigned_extensions = false",
    "SET allow_community_extensions = false",
    "SET allow_persistent_secrets = false",
    "SET disabled_filesystems = 'HTTPFileSystem,S3FileSystem,HuggingFaceFileSystem'",
    "SET lock_configuration = true",
  ]) await connexion.run(reglage);
} catch (erreur) {
  probleme = String(erreur?.message ?? erreur);
}
Atomics.store(signal, 1, 1);
const convertir = (v) => {
  if (v === null || v === undefined) return null;
  if (typeof v === 'bigint') {
    if (v > 9007199254740991n || v < -9007199254740991n) throw new RangeError('un nombre entier dépasse 9 007 199 254 740 991 : il ne tient pas dans un nombre Humalis.');
    return Number(v);
  }
  if (typeof v === 'object') {
    const sorte = v.constructor?.name;
    // Un décimal garde ses chiffres : son texte, converti en décimal de Humalis dans le programme.
    if (sorte === 'DuckDBDecimalValue') return { d: String(v) };
    return String(v);
  }
  return v;
};
port.on('message', async ({ sql, valeurs }) => {
  if (probleme) return repondre({ erreur: 'DuckDB n’a pas pu démarrer : ' + probleme });
  try {
    // Un nombre entier au-delà de 2⁵³ (1e23) est un nombre à virgule : lié en DOUBLE, et non en BIGINT (qui déborderait).
    const types = valeurs.map((v) => (typeof v === 'number' && Number.isInteger(v) && !Number.isSafeInteger(v) ? DOUBLE : undefined));
    const lecteur = await connexion.runAndReadAll(sql, valeurs, types);
    const noms = lecteur.columnNames();
    repondre({ lignes: lecteur.getRows().map((ligne) => Object.fromEntries(ligne.map((v, i) => [noms[i], convertir(v)]))) });
  } catch (erreur) {
    repondre({ erreur: String(erreur?.message ?? erreur) });
  }
});
${'`'};

function demarrerDuckdbHumalis(module) {
  const signal = new Int32Array(new SharedArrayBuffer(8));
  const { port1, port2 } = new CanalTableauxHumalis();
  const travailleur = new WorkerTableauxHumalis(TRAVAILLEUR_DUCKDB_HUMALIS, { eval: true, type: 'module', workerData: { port: port2, signal, module }, transferList: [port2] });
  travailleur.unref();
  port1.unref();
  return {
    requete(sql, valeurs) {
      // HUMALIS_DONNEES_TRACE=1 : chaque requête et sa durée, sur la sortie d'erreur.
      const debut = process.env.HUMALIS_DONNEES_TRACE ? performance.now() : 0;
      Atomics.store(signal, 0, 0);
      port1.postMessage({ sql, valeurs });
      // Le travailleur démarre en moins d'une minute ; une requête, elle, prend le temps qu'il lui faut.
      for (let attente = 0; Atomics.wait(signal, 0, 0, 1000) === 'timed-out'; attente++) {
        if (attente >= 60 && Atomics.load(signal, 1) === 0) throw new Error('DuckDB ne répond pas : son démarrage a échoué. Relancez avec HUMALIS_DONNEES=repli pour lire sans lui.');
      }
      const reponse = recevoirTableauxHumalis(port1).message;
      if (debut) process.stderr.write('[DuckDB ' + Math.round(performance.now() - debut) + ' ms] ' + sql.replace(/\s+/g, ' ').slice(0, 300) + '\n');
      if (reponse.erreur !== undefined) throw new Error(messageDuckdbHumalis(reponse.erreur));
      for (const ligne of reponse.lignes) {
        for (const nom in ligne) {
          const v = ligne[nom];
          if (v !== null && typeof v === 'object' && typeof v.d === 'string') ligne[nom] = decimalDeDuckdbHumalis(v.d);
        }
      }
      return reponse.lignes;
    },
  };
}

/**
 * Les lignes d'un tableau, par blocs : le calcul se fait d'abord (une table temporaire de DuckDB, ou toutes les lignes en
 * mémoire), puis « suivant() » rend un bloc après l'autre (100 000 lignes), et null à la fin ; « fin() » range.
 */
function blocsDeLignesHumalis(t) {
  const duckdb = moteurTableauxHumalis();
  if (!duckdb || t.d.op === 'croise') {
    let toutes = lignesTableauHumalis(t);
    return { suivant: () => { const bloc = toutes; toutes = null; return bloc; }, fin: () => {} };
  }
  const noms = t.colonnes.map((c) => nomSqlHumalis(c[0])).join(', ');
  requeteDuckdbHumalis(t, (n) => 'SELECT ' + noms + ', row_number() OVER (ORDER BY __rang) AS __n FROM ' + n, [], (requete) => 'CREATE OR REPLACE TEMP TABLE __ecriture_humalis AS ' + requete);
  const taille = 100_000;
  let debut = 0;
  let fini = false;
  return {
    suivant() {
      if (fini) return null;
      const lignes = etatDuckdbHumalis.requete('SELECT ' + noms + ' FROM __ecriture_humalis WHERE __n > $1 AND __n <= $2 ORDER BY __n', [debut, debut + taille]);
      debut += taille;
      if (lignes.length < taille) fini = true;
      return lignesDecimalesHumalis(lignes, t.colonnes);
    },
    fin: () => etatDuckdbHumalis.requete('DROP TABLE IF EXISTS __ecriture_humalis', []),
  };
}

/**
 * « ecrire t dans le fichier "x.csv" » : CSV (« ; » et virgule décimale), JSON (une ligne par objet), JSON par lignes
 * ou Parquet. CSV et JSON s'écrivent ici, par le même code quel que soit le moteur : le fichier est le même, octet pour
 * octet, avec ou sans DuckDB (et dans le programme natif). Le Parquet, lui, demande DuckDB.
 */
function ecrireTableauHumalis(t, chemin) {
  const bas = chemin.toLowerCase();
  const format = bas.endsWith('.parquet') ? 'parquet' : /\.(jsonl|ndjson)$/.test(bas) ? 'jsonl' : bas.endsWith('.json') ? 'json' : /\.(csv|txt)$/.test(bas) ? 'csv' : undefined;
  if (!format) throw new Error('« ecrire … dans le fichier » : un tableau s’écrit dans un fichier .csv, .json, .jsonl ou .parquet (« ' + chemin + ' »).');
  if (t.d.op === 'croise') preparerCroiseHumalis(t);
  if (format === 'parquet') {
    if (!moteurTableauxHumalis()) throw new Error('« ecrire … dans le fichier » : écrire un fichier Parquet demande DuckDB. Installez-le à côté du programme : npm install @duckdb/node-api');
    // Un tableau croisé nomme ses colonnes « __case1 »… en SQL : elles reprennent ici leur nom.
    const colonnes = t.colonnes.map((c) => (t.d.op === 'croise' && c[3] ? nomSqlHumalis(c[3]) + ' AS ' : '') + nomSqlHumalis(c[0])).join(', ');
    requeteDuckdbHumalis(t, (n) => 'SELECT ' + colonnes + ' FROM ' + n + ' ORDER BY __rang', [], (requete) => 'COPY (' + requete + ') TO ' + texteSqlHumalis(chemin) + ' (FORMAT parquet)');
    return;
  }
  const noms = t.colonnes.map((c) => c[0]);
  // Le calcul d'abord : une erreur (un fichier illisible) ne laisse pas de fichier à moitié écrit.
  const blocs = blocsDeLignesHumalis(t);
  try {
    const fichier = openSync(chemin, 'w');
    try {
      let premiere = true;
      if (format === 'csv') ecrireSyncTableauxHumalis(fichier, noms.map(caseCsvHumalis).join(';') + '\n');
      for (let lignes = blocs.suivant(); lignes !== null; lignes = blocs.suivant()) {
        let texte = '';
        for (const l of lignes) {
          if (format === 'csv') texte += noms.map((n) => caseCsvHumalis(l[n])).join(';') + '\n';
          else if (format === 'jsonl') texte += objetJsonHumalis(l, noms) + '\n';
          else texte += (premiere ? '[\n ' : ',\n ') + objetJsonHumalis(l, noms);
          premiere = false;
        }
        ecrireSyncTableauxHumalis(fichier, texte);
      }
      if (format === 'json') ecrireSyncTableauxHumalis(fichier, premiere ? '[]\n' : '\n]\n');
    } finally {
      closeSync(fichier);
    }
  } finally {
    blocs.fin();
  }
}

`;
