/**
 * Calcul symbolique exact dans le serveur produit (Zone 7, étape Y6) :
 * dans une action de route (`connecte peut faire "analyser" sur etude :`) ou une tâche planifiée,
 * `symbole x`, `calcul f = lire formule etude.entree`, `calcul df = derivee de f par rapport a x`,
 * `calcul ltx = en latex de df`, etc.
 *
 * Sur le modèle de `src/analyse/optim-serveur.ts`, chaque expression symbolique du serveur est analysée
 * dans un petit programme afin de réutiliser 100 % des vérifications de `src/analyse/symbolique.ts`
 * (codes HUM-43xx) et la traduction RI commune `src/ri/symbolique.ts`.
 */
import type { DeclarationType, DeclarationVariable, Expression, Instruction, Programme } from '../parser/ast.js';
import type { Valeur } from '../ri/types.js';
import { nomDuChampLibre, type LibreDuTableau, type OutilsTableauxServeur } from './tableaux-serveur.js';

export interface LibreSymboliqueServeur extends LibreDuTableau {
  estFormule?: boolean;
  estListeFormules?: boolean;
}

export interface SymboliqueDuServeur {
  valeur?: Valeur;
  libres: string[];
  erreurs: { message: string; ligne: number }[];
}

const NOM_RESULTAT = 'resultat_symbolique_serveur';

function nomsLus(racine: unknown): Set<string> {
  const noms = new Set<string>();
  const vus = new Set<unknown>();
  const visiter = (n: unknown): void => {
    if (!n || typeof n !== 'object' || vus.has(n)) return;
    vus.add(n);
    if (Array.isArray(n)) return n.forEach(visiter);
    const o = n as Record<string, unknown>;
    if (o.type === 'Reference' && typeof o.nom === 'string') noms.add(o.nom);
    for (const [cle, v] of Object.entries(o)) if (cle !== 'lu') visiter(v);
  };
  visiter(racine);
  return noms;
}

function lignesDe(racine: unknown): { min: number; max: number } {
  let min = Infinity;
  let max = -Infinity;
  const vus = new Set<unknown>();
  const visiter = (n: unknown): void => {
    if (!n || typeof n !== 'object' || vus.has(n)) return;
    vus.add(n);
    if (Array.isArray(n)) return n.forEach(visiter);
    const o = n as Record<string, unknown>;
    if (typeof o.ligne === 'number') {
      min = Math.min(min, o.ligne);
      max = Math.max(max, o.ligne);
    }
    for (const [cle, v] of Object.entries(o)) if (cle !== 'lu') visiter(v);
  };
  visiter(racine);
  return { min, max };
}

function avecChampsLibres(e: Expression, fiches: ReadonlySet<string>): Expression {
  const copier = (n: unknown): unknown => {
    if (!n || typeof n !== 'object') return n;
    if (Array.isArray(n)) return n.map(copier);
    const o = n as Record<string, unknown>;
    if (o.type === 'AccesChamp' && (o.objet as { type?: string; nom?: string })?.type === 'Reference' && fiches.has((o.objet as { nom: string }).nom)) {
      return { type: 'Reference', nom: nomDuChampLibre((o.objet as { nom: string }).nom, String(o.champ)), ligne: o.ligne };
    }
    return Object.fromEntries(Object.entries(o).map(([cle, v]) => [cle, cle === 'lu' ? v : copier(v)]));
  };
  return copier(e) as Expression;
}

function variable(nom: string, valeur: Expression, ligne: number): DeclarationVariable {
  return { type: 'Variable', nom, valeur, ligne } as DeclarationVariable;
}

function departDe(libre: LibreSymboliqueServeur, ligne: number): Instruction {
  if (libre.estFormule) {
    return { type: 'DeclarationSymbole', noms: [libre.nom], ligne };
  }
  if (libre.estListeFormules) {
    return variable(
      libre.nom,
      { type: 'Liste', elements: [{ type: 'OperationSymbolique', operation: 'lireFormule', texte: { type: 'Chaine', parties: [{ type: 'texte', valeur: 'x' }], ligne }, ligne }], ligne } as Expression,
      ligne,
    );
  }
  if (libre.sorte === 'texte') return variable(libre.nom, { type: 'Chaine', parties: [{ type: 'texte', valeur: '' }], ligne }, ligne);
  if (libre.sorte === 'booleen') return variable(libre.nom, { type: 'Booleen', valeur: false, ligne }, ligne);
  return variable(libre.nom, { type: 'Nombre', valeur: 0, ligne }, ligne);
}

/** Vrai si une expression AST emploie du calcul symbolique ou porte sur une variable formule connue. */
export function estExpressionSymboliqueServeur(e: Expression, formules: ReadonlySet<string>): boolean {
  let trouve = false;
  const vus = new Set<unknown>();
  const visiter = (n: unknown): void => {
    if (trouve || !n || typeof n !== 'object' || vus.has(n)) return;
    vus.add(n);
    if (Array.isArray(n)) return n.forEach(visiter);
    const o = n as Record<string, unknown>;
    if (o.type === 'OperationSymbolique') {
      trouve = true;
      return;
    }
    if (o.type === 'TestValeur' && (o.test as { operateur?: string })?.operateur === 'equivalente') {
      trouve = true;
      return;
    }
    if (o.type === 'Reference' && typeof o.nom === 'string' && formules.has(o.nom)) {
      // Un simple accès à une variable formule seule peut être laissé tel quel ; on ne passe par le
      // sous-analyseur symbolique que s'il y a un calcul/opération autour.
      return;
    }
    for (const [cle, v] of Object.entries(o)) if (cle !== 'lu') visiter(v);
  };
  visiter(e);
  if (trouve) return true;
  if ((e.type === 'Calcul' || e.type === 'OperationNombre' || e.type === 'OperationGeneraliste') && formules.size > 0) {
    for (const nom of nomsLus(e)) {
      if (formules.has(nom)) return true;
    }
  }
  return false;
}

export function analyserSymboliqueDuServeur(
  outils: OutilsTableauxServeur,
  brute: Expression,
  libres: readonly LibreSymboliqueServeur[],
): SymboliqueDuServeur {
  const erreurs: { message: string; ligne: number }[] = [];
  const fiches = new Set(libres.filter((l) => l.champ).map((l) => l.champ!.fiche));
  const e = fiches.size ? avecChampsLibres(brute, fiches) : brute;

  const lus = nomsLus(e);
  const visibles = libres.filter((l) => lus.has(l.nom));
  const ligne = (e as { ligne?: number }).ligne ?? 1;
  const resultat = variable(NOM_RESULTAT, e, ligne);

  const corps: Instruction[] = [
    ...visibles.map((l) => departDe(l, ligne)),
    resultat,
  ];
  const base = outils.programme;
  const typesDeclares: DeclarationType[] | undefined = base.typesDeclares;
  const programme: Programme = {
    type: 'Programme',
    pages: [],
    styles: [],
    fichiersStyle: [],
    donneesFichiers: [],
    partages: [],
    composantsExternes: [],
    composants: [],
    serveurs: [],
    sources: [],
    fichiersHumalis: [],
    fonctions: base.fonctions,
    tests: [],
    ...(typesDeclares ? { typesDeclares } : {}),
    programme: { corps, ligne },
  };
  const analyse = outils.analyser(programme);
  const plage = lignesDe(e);
  for (const d of analyse.diagnostics) {
    if (d.gravite !== 'erreur') continue;
    if (d.ligne >= plage.min && d.ligne <= plage.max) {
      erreurs.push({ message: d.message, ligne: d.ligne });
    }
  }
  if (erreurs.length || !outils.construire) {
    return { libres: visibles.map((l) => l.nom), erreurs };
  }
  const application = outils.construire(programme, analyse);
  let valeurFinale: Valeur | undefined;
  for (const action of application.programme?.corps ?? []) {
    if (action.type !== 'locale') continue;
    const { nom, valeur } = action as unknown as { nom: string; valeur: Valeur };
    if (nom === NOM_RESULTAT) valeurFinale = valeur;
  }
  if (!valeurFinale) {
    return { libres: [], erreurs: [{ message: 'cette expression symbolique n’a pas pu être traduite pour le serveur.', ligne }] };
  }
  return { valeur: valeurFinale, libres: visibles.map((l) => l.nom), erreurs };
}
