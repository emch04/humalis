/**
 * Analyse sémantique du calcul symbolique exact (Zone 7, étape Y1) :
 * - valide la syntaxe des formules littérales dans « lire formule "…" » dès la compilation
 *   (zéro dépendance externe, mêmes règles et bornes § 8 que le moteur C++ SymEngine) ;
 * - enregistre les déclarations « symbole x, y, t » dans la portée courante avec le type `formule` ;
 * - vérifie « en latex de … » et marque les expressions à traduire en arithmétique symbolique exacte.
 */
import type { Expression } from '../parser/ast.js';
import type { DeclarationSymbole, OperationSymbolique } from '../parser/symbolique.js';
import { FORMULE, TEXTE, decrireType, estConnu, type TypeValeur } from './types.js';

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
const FONCTIONS_CONNUES = new Set(['sin', 'cos', 'tan', 'exp', 'ln', 'log', 'sqrt', 'racine', 'abs']);
const CONSTANTES_CONNUES = new Set(['pi', 'e', 'infini']);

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
      const t = hote.typeDe(expr.formule);
      hote.info.typesNoeuds.set(expr.formule, t);
      if (estConnu(t) && t.genre !== 'formule' && t.genre !== 'nombre' && t.genre !== 'decimal') {
        hote.erreur(`« en latex de » attend une formule (ou une expression numérique) ; ici c'est ${decrireType(t)}.`, expr.formule.ligne);
      }
      return TEXTE;
    }
  }
}
