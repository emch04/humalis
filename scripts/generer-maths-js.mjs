/**
 * Génère `src/cibles/commun/maths-exactes-js.ts` à partir de `src/cibles/commun/maths-exactes.ts`.
 * Les tables (base 64) ne sont pas recopiées : elles sont importées de `./maths-exactes-tables.js`.
 *
 * Exécution : node scripts/generer-maths-js.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';

const source = readFileSync('src/cibles/commun/maths-exactes.ts', 'utf8');

// Retire la ligne d'import des tables et les mots-clés `export ` des fonctions internes.
const sansImport = source.replace(/^import \{[^}]+\} from '\.\/maths-exactes-tables\.js';\r?\n/m, '');
// Retire les helpers de test inutiles dans le runtime produit (`cheminLent` et `cheminPrecis` exportés).
const idxFin = sansImport.indexOf('// ─── Les outils des essais');
const corpsTs = (idxFin >= 0 ? sansImport.slice(0, idxFin) : sansImport)
  .replace(/^export (function|type|const) /gm, '$1 ')
  .trim();

const transpile = stripTypeScriptTypes(corpsTs, { mode: 'transform' }).trim();

// Garde les avis de licence CORE-MATH en tête du code JS transpilé.
const enteteLicence = source.match(/^\/\*\*[\s\S]*?\*\//)?.[0] ?? '';
const corpsJs = transpile.startsWith('/**') ? transpile : `${enteteLicence}\n${transpile}`;

const tablesDecl = `  const SC_U1 = \${JSON.stringify(SC_U1)};
  const SC_U2 = \${JSON.stringify(SC_U2)};
  const EXP_T0 = \${JSON.stringify(EXP_T0)};
  const EXP_T1 = \${JSON.stringify(EXP_T1)};
  const LOG_INVERSE = \${JSON.stringify(LOG_INVERSE)};
  const LOG_LOG_INV = \${JSON.stringify(LOG_LOG_INV)};
  const ATAN_A = \${JSON.stringify(ATAN_A)};
  const ATAN_C = \${JSON.stringify(ATAN_C)};
  const ASIN_CC = \${JSON.stringify(ASIN_CC)};
  const BITS_CONSTANTES = \${JSON.stringify(BITS_CONSTANTES)};
  const PI_BITS = \${JSON.stringify(PI_BITS)};
  const LN2_BITS = \${JSON.stringify(LN2_BITS)};`;

const echapperTemplate = (s) => s.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${');

const fichier = `/**
 * Versions JavaScript (runtime web, Node, statique, jeux) et TypeScript strict (serveur) des fonctions mathématiques
 * arrondies exactement, dérivées automatiquement de \`src/cibles/commun/maths-exactes.ts\` par
 * \`node scripts/generer-maths-js.mjs\`.
 *
 * Initialisation paresseuse : les tables base 64 ne sont décodées qu'au premier appel, et l'assembleur peut éliminer
 * tout le bloc si aucune fonction mathématique n'est employée.
 */
import { ASIN_CC, ATAN_A, ATAN_C, BITS_CONSTANTES, EXP_T0, EXP_T1, LN2_BITS, LOG_INVERSE, LOG_LOG_INV, PI_BITS, SC_U1, SC_U2 } from './maths-exactes-tables.js';

/** Les 10 fonctions mathématiques exactes exposées dans le runtime JS/TS. */
export const NOMS_MATHS_EXACTES = [
  'sinusExactHumalis',
  'cosinusExactHumalis',
  'tangenteExactHumalis',
  'arcSinusExactHumalis',
  'arcCosinusExactHumalis',
  'arcTangenteExactHumalis',
  'atan2ExactHumalis',
  'exponentielleExacteHumalis',
  'logarithmeExactHumalis',
  'puissanceExacteHumalis',
] as const;

export const MATHS_EXACTES_JS = \`
  let _meHumalis;
  function _mathsExactesHumalis() {
    if (_meHumalis) return _meHumalis;
${tablesDecl}
${echapperTemplate(corpsJs)}
    _meHumalis = { sinus, cosinus, tangente, arcSinus, arcCosinus, arcTangente, arcTangente2, exponentielle, logarithme, puissance };
    return _meHumalis;
  }
  function sinusExactHumalis(x) { return (_meHumalis || _mathsExactesHumalis()).sinus(x); }
  function cosinusExactHumalis(x) { return (_meHumalis || _mathsExactesHumalis()).cosinus(x); }
  function tangenteExactHumalis(x) { return (_meHumalis || _mathsExactesHumalis()).tangente(x); }
  function arcSinusExactHumalis(x) { return (_meHumalis || _mathsExactesHumalis()).arcSinus(x); }
  function arcCosinusExactHumalis(x) { return (_meHumalis || _mathsExactesHumalis()).arcCosinus(x); }
  function arcTangenteExactHumalis(x) { return (_meHumalis || _mathsExactesHumalis()).arcTangente(x); }
  function atan2ExactHumalis(y, x) { return (_meHumalis || _mathsExactesHumalis()).arcTangente2(y, x); }
  function exponentielleExacteHumalis(x) { return (_meHumalis || _mathsExactesHumalis()).exponentielle(x); }
  function logarithmeExactHumalis(x) { return (_meHumalis || _mathsExactesHumalis()).logarithme(x); }
  function puissanceExacteHumalis(x, y) { return (_meHumalis || _mathsExactesHumalis()).puissance(x, y); }
\`;

export const MATHS_EXACTES_TS = \`
interface MathsExactesHumalis {
  sinus(x: number): number;
  cosinus(x: number): number;
  tangente(x: number): number;
  arcSinus(x: number): number;
  arcCosinus(x: number): number;
  arcTangente(x: number): number;
  arcTangente2(y: number, x: number): number;
  exponentielle(x: number): number;
  logarithme(x: number): number;
  puissance(x: number, y: number): number;
}
let _meHumalis: MathsExactesHumalis | undefined;
function _mathsExactesHumalis(): MathsExactesHumalis {
  if (_meHumalis) return _meHumalis;
${tablesDecl}
${echapperTemplate(corpsTs)}
  _meHumalis = { sinus, cosinus, tangente, arcSinus, arcCosinus, arcTangente, arcTangente2, exponentielle, logarithme, puissance };
  return _meHumalis;
}
export function sinusExactHumalis(x: number): number { return (_meHumalis || _mathsExactesHumalis()).sinus(x); }
export function cosinusExactHumalis(x: number): number { return (_meHumalis || _mathsExactesHumalis()).cosinus(x); }
export function tangenteExactHumalis(x: number): number { return (_meHumalis || _mathsExactesHumalis()).tangente(x); }
export function arcSinusExactHumalis(x: number): number { return (_meHumalis || _mathsExactesHumalis()).arcSinus(x); }
export function arcCosinusExactHumalis(x: number): number { return (_meHumalis || _mathsExactesHumalis()).arcCosinus(x); }
export function arcTangenteExactHumalis(x: number): number { return (_meHumalis || _mathsExactesHumalis()).arcTangente(x); }
export function atan2ExactHumalis(y: number, x: number): number { return (_meHumalis || _mathsExactesHumalis()).arcTangente2(y, x); }
export function exponentielleExacteHumalis(x: number): number { return (_meHumalis || _mathsExactesHumalis()).exponentielle(x); }
export function logarithmeExactHumalis(x: number): number { return (_meHumalis || _mathsExactesHumalis()).logarithme(x); }
export function puissanceExacteHumalis(x: number, y: number): number { return (_meHumalis || _mathsExactesHumalis()).puissance(x, y); }
\`;
`;

writeFileSync('src/cibles/commun/maths-exactes-js.ts', fichier);
console.log('Écrit src/cibles/commun/maths-exactes-js.ts (' + fichier.length + ' octets).');
