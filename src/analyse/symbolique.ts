/**
 * Analyse sémantique du calcul symbolique exact (Zone 7, étape Y1) :
 * - valide la syntaxe des formules littérales dans « lire formule "…" » dès la compilation
 *   (zéro dépendance externe, mêmes règles et bornes § 8 que le moteur C++ SymEngine) ;
 * - enregistre les déclarations « symbole x, y, t » dans la portée courante avec le type `formule` ;
 * - vérifie « en latex de … » et marque les expressions à traduire en arithmétique symbolique exacte.
 */
import type { Expression } from '../parser/ast.js';
import type { DeclarationSymbole, OperationSymbolique } from '../parser/symbolique.js';
import { FORMULE, INCONNU, NOMBRE, TEXTE, decrireType, estConnu, listeDe, type TypeValeur } from './types.js';

export interface InfoSymbolique {
  /** Expressions composées (Calcul, OperationNombre, OperationGeneraliste) qui produisent une formule exacte. */
  expressionsFormules: Set<Expression>;
  /** Type déduit de chaque sous-expression touchée, utile pour la propagation exacte en RI. */
  typesNoeuds: Map<Expression, TypeValeur>;
  /** Noms déclarés par « symbole x » (pour distinguer un symbole pur d'une formule composée si besoin). */
  symbolesDeclares: Set<string>;
}

export function infoSymboliqueVide(): InfoSymbolique {
  return {
    expressionsFormules: new Set(),
    typesNoeuds: new Map(),
    symbolesDeclares: new Set(),
  };
}

export interface HoteSymbolique {
  erreur: (message: string, ligne: number) => void;
  typeDe: (expression: Expression) => TypeValeur;
  declarerSymbole: (nom: string, ligne: number) => void;
  info: InfoSymbolique;
}

const MAX_LONGUEUR = 4096;
const MAX_PROFONDEUR = 64;
const MAX_SYMBOLES = 64;
const FONCTIONS_CONNUES = new Set(['sin', 'cos', 'tan', 'exp', 'ln', 'log', 'sqrt', 'racine', 'abs', 'atan', 'asin', 'acos']);
const CONSTANTES_CONNUES = new Set(['pi', 'e', 'infini', 'I']);

/**
 * Validateur syntaxique statique pur TypeScript pour « lire formule "…" » (miroir exact du parseur C++).
 * Retourne un message d'erreur en français si la formule est invalide, ou undefined si elle est valide.
 */
export function validerSyntaxeFormuleTexte(source: string): string | undefined {
  if (source.length > MAX_LONGUEUR) {
    return 'la formule dépasse la longueur maximale autorisée (4 096 caractères).';
  }
  let pos = 0;
  let prof = 0;
  const symboles = new Set<string>();
  let erreur: string | undefined;

  const sauterEspaces = () => {
    while (pos < source.length && /\s/.test(source[pos]!)) pos++;
  };
  const courant = () => {
    sauterEspaces();
    return pos < source.length ? source[pos]! : '';
  };
  const estDebutIdent = (c: string) => c !== '' && (/[A-Za-z_]/.test(c) || c.charCodeAt(0) >= 0x80);
  const estSuiteIdent = (c: string) => c !== '' && (/[A-Za-z0-9_]/.test(c) || c.charCodeAt(0) >= 0x80);

  const lireExpr = (): { ok: boolean; estZero?: boolean } => {
    const g = lireTerme();
    if (!g.ok) return g;
    let estZero = g.estZero;
    for (;;) {
      const c = courant();
      if (c === '+' || c === '-') {
        pos++;
        const d = lireTerme();
        if (!d.ok) return d;
        estZero = false;
      } else {
        break;
      }
    }
    return { ok: true, estZero };
  };

  const lireTerme = (): { ok: boolean; estZero?: boolean } => {
    const g = lireUnaire();
    if (!g.ok) return g;
    let estZero = g.estZero;
    for (;;) {
      const c = courant();
      if (c === '*') {
        if (source[pos + 1] === '*') {
          erreur = 'dans « lire formule », écrivez « ^ » plutôt que « ** » pour une puissance.';
          return { ok: false };
        }
        pos++;
        const d = lireUnaire();
        if (!d.ok) return d;
        estZero = Boolean(estZero || d.estZero);
      } else if (c === '/') {
        pos++;
        const d = lireUnaire();
        if (!d.ok) return d;
        if (d.estZero) {
          erreur = 'division par zéro dans « lire formule ».';
          return { ok: false };
        }
        estZero = Boolean(estZero);
      } else {
        break;
      }
    }
    return { ok: true, estZero };
  };

  const lireUnaire = (): { ok: boolean; estZero?: boolean } => {
    const c = courant();
    if (c === '+' || c === '-') {
      pos++;
      if (++prof > MAX_PROFONDEUR) {
        erreur = 'la formule est trop profondément imbriquée (maximum 64 niveaux).';
        return { ok: false };
      }
      const r = lireUnaire();
      prof--;
      return r;
    }
    return lirePuissance();
  };

  const lirePuissance = (): { ok: boolean; estZero?: boolean } => {
    const base = lirePrimaire();
    if (!base.ok) return base;
    if (courant() === '^') {
      pos++;
      if (++prof > MAX_PROFONDEUR) {
        erreur = 'la formule est trop profondément imbriquée (maximum 64 niveaux).';
        return { ok: false };
      }
      const exp = lireUnaire();
      prof--;
      if (!exp.ok) return exp;
      return { ok: true, estZero: false };
    }
    return base;
  };

  const lirePrimaire = (): { ok: boolean; estZero?: boolean } => {
    sauterEspaces();
    if (pos >= source.length) {
      erreur = 'la formule dans « lire formule » s’arrête de façon inattendue.';
      return { ok: false };
    }
    const c = source[pos]!;
    if (c === '(') {
      pos++;
      if (++prof > MAX_PROFONDEUR) {
        erreur = 'la formule est trop profondément imbriquée (maximum 64 niveaux).';
        return { ok: false };
      }
      const inter = lireExpr();
      prof--;
      if (!inter.ok) return inter;
      if (courant() !== ')') {
        erreur = 'il manque une parenthèse fermante « ) » dans « lire formule ».';
        return { ok: false };
      }
      pos++;
      return inter;
    }
    if (/[0-9]/.test(c) || c === '.') {
      const debut = pos;
      let vuPoint = false;
      while (pos < source.length) {
        const ch = source[pos]!;
        if (/[0-9]/.test(ch)) {
          pos++;
        } else if ((ch === '.' || ch === ',') && !vuPoint && pos + 1 < source.length && /[0-9]/.test(source[pos + 1]!)) {
          vuPoint = true;
          pos++;
        } else {
          break;
        }
      }
      const brut = source.slice(debut, pos).replace(',', '.');
      if (!/[0-9]/.test(brut)) {
        erreur = `nombre mal formé « ${brut} » dans « lire formule ».`;
        return { ok: false };
      }
      const estZero = /^0*(?:\.0*)?$/.test(brut);
      return { ok: true, estZero };
    }
    if (estDebutIdent(c)) {
      const debut = pos;
      while (pos < source.length && estSuiteIdent(source[pos]!)) pos++;
      const nom = source.slice(debut, pos);
      if (CONSTANTES_CONNUES.has(nom)) return { ok: true, estZero: false };
      if (courant() === '(') {
        if (!FONCTIONS_CONNUES.has(nom)) {
          erreur = `fonction inconnue « ${nom} » dans « lire formule » (fonctions acceptées : sin, cos, tan, exp, ln, log, racine, sqrt, abs).`;
          return { ok: false };
        }
        pos++;
        if (++prof > MAX_PROFONDEUR) {
          erreur = 'la formule est trop profondément imbriquée (maximum 64 niveaux).';
          return { ok: false };
        }
        const arg = lireExpr();
        prof--;
        if (!arg.ok) return arg;
        if (courant() !== ')') {
          erreur = `il manque une parenthèse fermante « ) » après l’argument de « ${nom} » dans « lire formule ».`;
          return { ok: false };
        }
        pos++;
        return { ok: true, estZero: false };
      }
      if (FONCTIONS_CONNUES.has(nom)) {
        erreur = `dans « lire formule », écrivez des parenthèses après « ${nom} » : ${nom}(x).`;
        return { ok: false };
      }
      symboles.add(nom);
      if (symboles.size > MAX_SYMBOLES) {
        erreur = 'la formule contient trop de symboles distincts (maximum 64).';
        return { ok: false };
      }
      return { ok: true, estZero: false };
    }
    erreur = `caractère inattendu « ${c} » dans « lire formule ».`;
    return { ok: false };
  };

  sauterEspaces();
  if (pos >= source.length) {
    return 'la formule dans « lire formule » est vide.';
  }
  const r = lireExpr();
  if (!r.ok) return erreur ?? 'formule invalide dans « lire formule ».';
  sauterEspaces();
  if (pos < source.length) {
    return `suite inattendue dans « lire formule » à partir de « ${source[pos]} » (pensez au signe « * » pour multiplier).`;
  }
  return undefined;
}

function chaineConstante(expr: Expression): string | undefined {
  if (expr.type === 'Chaine' && expr.parties.every((p) => p.type === 'texte')) {
    return expr.parties.map((p) => (p.type === 'texte' ? p.valeur : '')).join('');
  }
  return undefined;
}

export function analyserDeclarationSymbole(hote: HoteSymbolique, instr: DeclarationSymbole): void {
  const vus = new Set<string>();
  for (const nom of instr.noms) {
    if (vus.has(nom)) {
      hote.erreur(`le symbole « ${nom} » est écrit deux fois dans la même ligne « symbole ».`, instr.ligne);
      continue;
    }
    vus.add(nom);
    hote.info.symbolesDeclares.add(nom);
    hote.declarerSymbole(nom, instr.ligne);
  }
}

function verifierExpressionFormule(hote: HoteSymbolique, expr: Expression, quoi: string): TypeValeur {
  const t = hote.typeDe(expr);
  hote.info.typesNoeuds.set(expr, t);
  if (estConnu(t) && t.genre !== 'formule' && t.genre !== 'nombre' && t.genre !== 'decimal') {
    hote.erreur(`« ${quoi} » attend une formule (ou une expression numérique) ; ici c'est ${decrireType(t)}.`, expr.ligne);
  }
  return t;
}

function verifierSymboleCible(hote: HoteSymbolique, expr: Expression, quoi: string): void {
  const t = hote.typeDe(expr);
  hote.info.typesNoeuds.set(expr, t);
  if (estConnu(t) && t.genre !== 'formule') {
    hote.erreur(`« ${quoi} » attend un symbole (déclaré avec « symbole x ») ; ici c'est ${decrireType(t)}.`, expr.ligne);
  }
}

export function analyserEquivalenceSymbolique(
  hote: HoteSymbolique,
  gauche: Expression,
  typeGauche: TypeValeur,
  droite: Expression,
  typeDroite: TypeValeur,
  ligne: number,
): void {
  hote.info.typesNoeuds.set(gauche, typeGauche);
  hote.info.typesNoeuds.set(droite, typeDroite);
  for (const t of [typeGauche, typeDroite]) {
    if (estConnu(t) && t.genre !== 'formule' && t.genre !== 'nombre' && t.genre !== 'decimal') {
      hote.erreur(`« est equivalente a » compare deux formules (ou expressions numériques) ; ici c'est ${decrireType(t)}.`, ligne);
    }
  }
}

export function analyserOperationSymbolique(hote: HoteSymbolique, expr: OperationSymbolique): TypeValeur {
  switch (expr.operation) {
    case 'constanteE':
    case 'infini':
      return FORMULE;

    case 'lireFormule': {
      const t = hote.typeDe(expr.texte);
      if (estConnu(t) && t.genre !== 'texte') {
        hote.erreur(`« lire formule » attend un texte ; ici c'est ${decrireType(t)}.`, expr.texte.ligne);
      }
      const lit = chaineConstante(expr.texte);
      if (lit !== undefined) {
        const err = validerSyntaxeFormuleTexte(lit);
        if (err) hote.erreur(err, expr.texte.ligne);
      }
      return FORMULE;
    }

    case 'enLatex': {
      verifierExpressionFormule(hote, expr.formule, 'en latex de');
      return TEXTE;
    }

    case 'enFonction': {
      const nomsVus = new Set<string>();
      for (const v of expr.variables) {
        verifierSymboleCible(hote, v, 'en fonction de');
        if (v.type === 'Reference') {
          if (nomsVus.has(v.nom)) {
            hote.erreur(`le symbole « ${v.nom} » apparaît deux fois dans « en fonction de ».`, v.ligne);
          }
          nomsVus.add(v.nom);
        }
      }
      verifierExpressionFormule(hote, expr.formule, 'en fonction de … de');
      return {
        genre: 'fonction',
        parametres: expr.variables.map(() => NOMBRE),
        retour: NOMBRE,
      };
    }

    case 'derivee': {
      verifierExpressionFormule(hote, expr.formule, 'derivee de');
      verifierSymboleCible(hote, expr.variable, 'par rapport a');
      if (expr.ordre) {
        const to = hote.typeDe(expr.ordre);
        if (estConnu(to) && to.genre !== 'nombre') {
          hote.erreur(`l’ordre dans « derivee d'ordre » doit être un nombre entier entre 1 et 20 ; ici c'est ${decrireType(to)}.`, expr.ordre.ligne);
        } else if (expr.ordre.type === 'Nombre') {
          if (!Number.isInteger(expr.ordre.valeur) || expr.ordre.valeur < 1 || expr.ordre.valeur > 20) {
            hote.erreur(`l’ordre dans « derivee d'ordre » doit être un entier entre 1 et 20 (reçu ${expr.ordre.valeur}).`, expr.ordre.ligne);
          }
        }
      }
      return FORMULE;
    }

    case 'gradient': {
      verifierExpressionFormule(hote, expr.formule, 'gradient de');
      const tv = hote.typeDe(expr.variables);
      if (estConnu(tv) && (tv.genre !== 'liste' || (estConnu(tv.de) && tv.de.genre !== 'formule'))) {
        hote.erreur(`« gradient de … par rapport a » attend une liste de symboles (ex. [x, y]) ; ici c'est ${decrireType(tv)}.`, expr.variables.ligne);
      }
      return listeDe(FORMULE);
    }

    case 'developper': {
      verifierExpressionFormule(hote, expr.formule, 'developper');
      return FORMULE;
    }

    case 'simplifier': {
      verifierExpressionFormule(hote, expr.formule, 'simplifier');
      return FORMULE;
    }

    case 'factoriser': {
      verifierExpressionFormule(hote, expr.formule, 'factoriser');
      return FORMULE;
    }

    case 'substituer': {
      verifierExpressionFormule(hote, expr.formule, 'substituer … dans');
      for (const p of expr.remplacements) {
        verifierSymboleCible(hote, p.cible, 'substituer');
        verifierExpressionFormule(hote, p.valeur, 'substituer … par');
      }
      return FORMULE;
    }

    case 'evaluer': {
      verifierExpressionFormule(hote, expr.formule, 'evaluer');
      for (const p of expr.valeurs) {
        verifierSymboleCible(hote, p.cible, 'evaluer … avec');
        verifierExpressionFormule(hote, p.valeur, 'evaluer … =');
      }
      return NOMBRE;
    }

    case 'valeurNumerique': {
      verifierExpressionFormule(hote, expr.formule, 'valeur numerique de');
      return NOMBRE;
    }

    case 'resoudreEquation': {
      verifierExpressionFormule(hote, expr.gauche, 'resoudre equation');
      verifierExpressionFormule(hote, expr.droite, 'resoudre equation … est egal a');
      verifierSymboleCible(hote, expr.variable, 'resoudre equation … pour');
      return listeDe(FORMULE);
    }

    case 'resoudreEquations': {
      for (const eq of expr.equations) {
        verifierExpressionFormule(hote, eq.gauche, 'resoudre equations');
        verifierExpressionFormule(hote, eq.droite, 'resoudre equations … est egal a');
      }
      const tv = hote.typeDe(expr.variables);
      if (estConnu(tv) && (tv.genre !== 'liste' || (estConnu(tv.de) && tv.de.genre !== 'formule'))) {
        hote.erreur(`« resoudre equations … pour » attend une liste de symboles (ex. [x, y]) ; ici c'est ${decrireType(tv)}.`, expr.variables.ligne);
      }
      return INCONNU;
    }

    case 'primitive': {
      verifierExpressionFormule(hote, expr.formule, 'primitive de');
      verifierSymboleCible(hote, expr.variable, 'primitive de … par rapport a');
      return FORMULE;
    }

    case 'integrale': {
      verifierExpressionFormule(hote, expr.formule, 'integrale de');
      verifierSymboleCible(hote, expr.variable, 'integrale de … par rapport a');
      verifierExpressionFormule(hote, expr.debut, 'integrale de … de');
      verifierExpressionFormule(hote, expr.fin, 'integrale de … a');
      return FORMULE;
    }

    case 'serie': {
      verifierExpressionFormule(hote, expr.formule, 'serie de');
      verifierSymboleCible(hote, expr.variable, 'serie de … par rapport a');
      if (expr.centre) {
        verifierExpressionFormule(hote, expr.centre, 'serie … autour de');
      }
      const to = hote.typeDe(expr.ordre);
      if (estConnu(to) && to.genre !== 'nombre') {
        hote.erreur(`l’ordre dans « serie … a l'ordre » doit être un nombre entier entre 0 et 30 ; ici c'est ${decrireType(to)}.`, expr.ordre.ligne);
      } else if (expr.ordre.type === 'Nombre') {
        if (!Number.isInteger(expr.ordre.valeur) || expr.ordre.valeur < 0 || expr.ordre.valeur > 30) {
          hote.erreur(`l’ordre dans « serie … a l'ordre » doit être un entier entre 0 et 30 (reçu ${expr.ordre.valeur}).`, expr.ordre.ligne);
        }
      }
      return FORMULE;
    }

    case 'limite': {
      verifierExpressionFormule(hote, expr.formule, 'limite de');
      verifierSymboleCible(hote, expr.variable, 'limite … quand');
      verifierExpressionFormule(hote, expr.cible, 'limite … tend vers');
      return FORMULE;
    }
  }
}
