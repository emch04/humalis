// La voie rapide des nombres entiers dans la cible C.
//
// Un « nombre entier » Humalis est un nombre de JavaScript (un double) sans virgule : exact jusqu'à 2^53, arrondi
// au-delà (factorielle(25) vaut 1.5511210043330986e+25). Un entier machine (int64_t) calcule beaucoup plus vite, mais
// ne garde pas ces résultats. Pour une fonction pure (rien d'autre que des « si » et des « rendre », des calculs + - *
// et des appels à d'autres fonctions pures), le C produit a donc trois morceaux :
//   - `f_e`, en entiers machine : elle rend H_E_DEBORDE dès qu'un nombre sort de -2^53…2^53 ;
//   - `f_d`, la version en doubles, celle d'avant, qui se rappelle elle-même ;
//   - `f`, l'aiguillage : il essaie `f_e`, et reprend tout par `f_d` si elle a débordé.
// La fonction n'ayant aucun effet (ni affichage, ni variable, ni erreur possible), la reprendre ne se voit pas : le
// résultat est toujours celui de Node.
import type { Action, Application, FonctionRI, Test, Valeur } from '../../ri/types.js';
import { enCommentaire } from '../commun/commentaire.js';
import { estCombine } from '../../ri/types.js';

const LIMITE = 2 ** 53;
const COMPARAISONS: Partial<Record<string, string>> = { egal: '==', different: '!=', inferieur: '<', superieur: '>', inferieurOuEgal: '<=', superieurOuEgal: '>=' };
const CALCULS: Partial<Record<string, string>> = { '+': 'h_plus_e', '-': 'h_moins_e', '*': 'h_fois_e' };

const entierType = (t: { genre: string; entier?: boolean; bornes?: unknown }) => t.genre === 'nombre' && t.entier === true && !t.bornes;

/** Les fonctions qui ont une voie rapide : en nombres entiers, pures, et n'appelant que des fonctions qui en ont une. */
export function fonctionsEntieres(application: Application, permise: (f: FonctionRI) => boolean = () => true): Set<string> {
  const parNom = new Map(application.fonctions.map((f) => [f.nom, f]));
  const candidates = new Set(
    application.fonctions
      .filter((f) => permise(f) && !f.externe && !f.suite && !f.attend && !f.calculNatif && !f.retourOuRien && entierType(f.retour) && f.parametres.length > 0 && f.parametres.every((q) => !q.ouRien && entierType(q.type)))
      .map((f) => f.nom),
  );
  for (let change = true; change;) {
    change = false;
    for (const nom of [...candidates]) {
      const f = parNom.get(nom)!;
      const params = new Set(f.parametres.map((q) => q.nom));
      if (!actionsPures(f.corps, params, candidates) || !finit(f.corps)) {
        candidates.delete(nom);
        change = true;
      }
    }
  }
  return candidates;
}

function finit(actions: Action[]): boolean {
  const d = actions[actions.length - 1];
  if (!d) return false;
  if (d.type === 'rendre') return true;
  return d.type === 'si' && finit(d.alors) && finit(d.sinon);
}

function actionsPures(actions: Action[], params: Set<string>, pures: Set<string>): boolean {
  return actions.every((a) => {
    if (a.type === 'rendre') return valeurPure(a.valeur, params, pures);
    if (a.type === 'si') return testPur(a.test, params, pures) && actionsPures(a.alors, params, pures) && actionsPures(a.sinon, params, pures);
    return false;
  });
}

function testPur(t: Test, params: Set<string>, pures: Set<string>): boolean {
  if (estCombine(t)) return testPur(t.gauche, params, pures) && testPur(t.droite, params, pures);
  return COMPARAISONS[t.operateur] !== undefined && t.droite !== undefined && valeurPure(t.gauche, params, pures) && valeurPure(t.droite, params, pures);
}

function valeurPure(v: Valeur, params: Set<string>, pures: Set<string>): boolean {
  switch (v.type) {
    case 'nombre':
      return Number.isInteger(v.valeur) && Math.abs(v.valeur) < LIMITE;
    case 'variable':
      return params.has(v.nom);
    case 'calcul':
      return CALCULS[v.operateur] !== undefined && valeurPure(v.gauche, params, pures) && valeurPure(v.droite, params, pures);
    case 'appel':
      return !v.valeur && pures.has(v.nom) && v.arguments.every((a) => valeurPure(a, params, pures));
    default:
      return false;
  }
}

/** La version en entiers machine (`f_e`) d'une fonction de la voie rapide. */
export function versionEntiere(f: FonctionRI, nomC: string, nomsC: Map<string, string>, paramsC: string[]): { prototype: string; texte: string } {
  const params = new Map(f.parametres.map((q, i) => [q.nom, paramsC[i]!]));
  const valeur = (v: Valeur): string => {
    switch (v.type) {
      case 'nombre':
        return `INT64_C(${v.valeur})`;
      case 'variable':
        return params.get(v.nom)!;
      case 'calcul':
        return `${CALCULS[v.operateur]}(${valeur(v.gauche)}, ${valeur(v.droite)})`;
      case 'appel':
        return `${nomsC.get(v.nom)}_e(${v.arguments.map(argument).join(', ')})`;
      default:
        throw new Error(`valeur hors de la voie rapide : ${v.type}`);
    }
  };
  // « n - 1 » passé à une fonction rapide : sans vérification, car la fonction appelée vérifie ses bornes à l'entrée
  // (n est dans les bornes et le nombre écrit sous 2^53 : aucun dépassement d'int64_t).
  const argument = (v: Valeur): string =>
    v.type === 'calcul' && (v.operateur === '+' || v.operateur === '-') && v.gauche.type === 'variable' && v.droite.type === 'nombre'
      ? `(${valeur(v.gauche)} ${v.operateur} ${valeur(v.droite)})`
      : valeur(v);
  let compteur = 0;
  // Un terme de comparaison qui n'est pas un simple nom ou nombre est calculé avant le « if » : débordé, la voie
  // rapide s'arrête là, sans jamais choisir une branche sur un nombre faux.
  const terme = (v: Valeur, avant: string[], r: string): string => {
    if (v.type === 'nombre' || v.type === 'variable') return valeur(v);
    const t = `h_t${++compteur}`;
    avant.push(`${r}int64_t ${t} = ${valeur(v)};`, `${r}if (${t} == H_E_DEBORDE) return H_E_DEBORDE;`);
    return t;
  };
  const test = (t: Test, avant: string[], r: string): string =>
    estCombine(t) ? `(${test(t.gauche, avant, r)} ${t.operateur === 'et' ? '&&' : '||'} ${test(t.droite, avant, r)})` : `(${terme(t.gauche, avant, r)} ${COMPARAISONS[t.operateur]} ${terme(t.droite!, avant, r)})`;
  const actions = (liste: Action[], r: string): string[] =>
    liste.flatMap((a) => {
      if (a.type === 'rendre') return [`${r}return ${valeur(a.valeur)};`];
      if (a.type !== 'si') throw new Error(`action hors de la voie rapide : ${a.type}`);
      const avant: string[] = [];
      const condition = test(a.test, avant, r);
      return [...avant, `${r}if ${condition} {`, ...actions(a.alors, `${r}  `), ...(a.sinon.length ? [`${r}} else {`, ...actions(a.sinon, `${r}  `)] : []), `${r}}`];
    });
  const entete = `H_PEUT_SERVIR static int64_t ${nomC}_e(${paramsC.map((c) => `int64_t ${c}`).join(', ')})`;
  const garde = `  if (${paramsC.map((c) => `!h_e_dans(${c})`).join(' || ')}) return H_E_DEBORDE;`;
  const texte = `/* ${enCommentaire(f.nom)} en entiers machine : rend H_E_DEBORDE dès qu'un nombre sort de -2^53…2^53 (la version en doubles reprend) */\n${entete} {\n${garde}\n${actions(f.corps, '  ').join('\n')}\n  return H_E_DEBORDE;\n}\n`;
  return { prototype: `${entete};`, texte };
}

/** L'aiguillage (`f`) : la voie rapide si chaque nombre reçu est un entier sous 2^53, sinon (ou si elle déborde) les doubles. */
export function aiguillage(f: FonctionRI, nomC: string, paramsC: string[]): { prototype: string; texte: string } {
  const entete = `H_PEUT_SERVIR static double ${nomC}(${paramsC.map((c) => `double ${c}`).join(', ')})`;
  const sur = paramsC.map((c) => `h_e_sur(${c})`).join(' && ');
  const appel = `${nomC}_e(${paramsC.map((c) => `(int64_t)${c}`).join(', ')})`;
  const texte = `/* ${enCommentaire(f.nom)} : la voie rapide en entiers machine, sinon la version en doubles (le même résultat que Node) */\n${entete} {\n  if (${sur}) {\n    int64_t r = ${appel};\n    if (r != H_E_DEBORDE) return (double)r;\n  }\n  return ${nomC}_d(${paramsC.join(', ')});\n}\n`;
  return { prototype: `${entete};`, texte };
}
