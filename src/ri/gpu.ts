/**
 * Le calcul sur la carte graphique dans la représentation intermédiaire (plan 2026-12-01-jeux-et-gpu).
 *
 * Un noyau est le corps d'une boucle « pour chaque i de a a b sur la carte graphique », ou la fonction de
 * « transformer … sur la carte graphique » : chaque cible le traduit dans la langue de sa carte (WGSL,
 * Metal, GLSL) et dans la sienne pour le processeur, en précision simple (src/cibles/commun/gpu.ts).
 */
import type { Expression, Instruction } from '../parser/ast.js';
import type { SurCarteGraphique } from '../parser/ast-gpu.js';
import { NOYAUX, operationCarteGraphique, type InfoNoyau } from '../analyse/gpu.js';
import type { Action, Application, FonctionRI, Valeur } from './types.js';

/** Ce qu'un noyau lit et écrit, venu d'avant lui ; `definitions` : les fonctions du fichier qu'il appelle. */
export type NoyauRI = InfoNoyau & { definitions?: FonctionRI[] };

/** « pour chaque i de a a b sur la carte graphique : » ; `corps` n'écrit que dans la case i de ses listes. */
export interface ActionParalleleRI {
  type: 'parallele';
  variable: string;
  debut: Valeur;
  fin: Valeur;
  corps: Action[];
  noyau: NoyauRI;
}

/** « m fois n », « transformer … avec f », « somme de … », sur la carte graphique. */
export interface ValeurGpuRI {
  type: 'gpu';
  operation: 'somme' | 'transformer' | 'produitMatrices';
  liste?: Valeur;
  gauche?: Valeur;
  droite?: Valeur;
  /** La fonction de « transformer » : une fonction du fichier, ou une fonction écrite sur place. */
  fonction?: Valeur;
  noyau: NoyauRI;
}

const VIDE: NoyauRI = { listes: [], scalaires: [], fonctions: [] };

export function valeurGpuDe(sur: SurCarteGraphique, valeur: (e: Expression) => Valeur): ValeurGpuRI {
  const noyau = NOYAUX.get(sur) ?? VIDE;
  const v = sur.valeur;
  switch (operationCarteGraphique(sur)) {
    case 'somme':
      return { type: 'gpu', operation: 'somme', liste: valeur((v as Extract<Expression, { type: 'Agregat' }>).liste), noyau };
    case 'transformer': {
      const t = v as Extract<Expression, { type: 'ListeAvecFonction' }>;
      return { type: 'gpu', operation: 'transformer', liste: valeur(t.liste), fonction: valeur(t.fonction), noyau };
    }
    default: {
      const p = v as Extract<Expression, { type: 'OperationGeneraliste' }>;
      return { type: 'gpu', operation: 'produitMatrices', gauche: valeur(p.arguments[0]!), droite: valeur(p.arguments[1]!), noyau };
    }
  }
}

export function paralleleDe(boucle: Extract<Instruction, { type: 'Boucle' }>, valeur: (e: Expression) => Valeur, actions: (i: Instruction[]) => Action[]): ActionParalleleRI {
  const intervalle = boucle.liste as Extract<Expression, { type: 'Intervalle' }>;
  return { type: 'parallele', variable: boucle.variable, debut: valeur(intervalle.debut), fin: valeur(intervalle.fin), corps: actions(boucle.corps), noyau: NOYAUX.get(boucle) ?? VIDE };
}

/** Après la construction : chaque noyau reçoit les fonctions du fichier qu'il appelle (déjà construites). */
export function attacherFonctionsGpu(application: Application): void {
  const parNom = new Map(application.fonctions.map((f) => [f.nom, f]));
  const voir = (x: unknown): void => {
    if (Array.isArray(x)) {
      for (const e of x) voir(e);
      return;
    }
    if (!x || typeof x !== 'object') return;
    const o = x as Record<string, unknown>;
    if ((o.type === 'parallele' || o.type === 'gpu') && o.noyau && typeof o.noyau === 'object') {
      const noyau = o.noyau as NoyauRI;
      const fonction = o.type === 'gpu' && (o.fonction as { type?: string; nom?: string } | undefined)?.type === 'fonctionNommee' ? [(o.fonction as { nom: string }).nom] : [];
      // Les fonctions appelées, et celles qu'elles appellent.
      const noms = new Set([...noyau.fonctions, ...fonction]);
      const aVoir = [...noms];
      while (aVoir.length) {
        for (const m of JSON.stringify(parNom.get(aVoir.pop()!)?.corps ?? []).match(/"type":"appel","nom":"[^"]+"/g) ?? []) {
          const appele = m.slice(22, -1);
          if (!noms.has(appele)) {
            noms.add(appele);
            aVoir.push(appele);
          }
        }
      }
      o.noyau = { ...noyau, fonctions: [...noms], definitions: [...noms].flatMap((n) => (parNom.has(n) ? [parNom.get(n)!] : [])) };
    }
    for (const v of Object.values(o)) if (v && typeof v === 'object') voir(v);
  };
  voir([application.ecrans, application.composants, application.fonctions, application.programme]);
}
