/**
 * Vérification du calcul sur plusieurs cœurs (« transformer … en parallele », « filtrer … en parallele »).
 *
 * Chaque morceau calculé sur un cœur doit rester indépendant : on refuse toute fonction qui change
 * une variable partagée, qui affiche, qui envoie (canal, requête, réseau) ou qui attend (durée, tâche, canal),
 * y compris indirectement par une autre fonction appelée.
 */
import type { DefinitionFonction, Expression, Instruction, ListeAvecFonction } from '../parser/ast.js';

type FonctionsConnues = ReadonlyMap<string, { definition: DefinitionFonction }>;

/**
 * Inspecte une fonction passée à « transformer … en parallele » ou « filtrer … en parallele ».
 * Signale une erreur en français si la fonction n'est pas indépendante.
 */
export function verifierFonctionParallele(
  expression: ListeAvecFonction,
  fonctions: FonctionsConnues,
  partages: ReadonlySet<string>,
  erreur: (message: string, ligne: number) => void,
): void {
  const op = expression.operation;
  const f = expression.fonction;
  if (f.type === 'FonctionAnonyme' || (f.type === 'Reference' && fonctions.has(f.nom))) {
    const raison = f.type === 'FonctionAnonyme'
      ? inspecterExpression(f.corps, fonctions, partages, new Set())
      : inspecterFonction(fonctions.get(f.nom)!.definition, fonctions, partages, new Set());
    if (raison) {
      const qui = f.type === 'FonctionAnonyme' ? 'cette fonction' : `la fonction « ${f.nom} »`;
      erreur(`« ${op} … en parallele » refuse ${qui} : elle ${raison} ; chaque morceau doit rester indépendant.`, expression.ligne);
    }
    return;
  }
  if (f.type === 'Reference') {
    // Une variable locale ou inconnue : on ne peut pas garantir à la compilation qu'elle est indépendante.
    erreur(
      `« ${op} … en parallele » demande une fonction nommée ou écrite sur place (par exemple « (n donne n * n) »), pour vérifier que chaque morceau reste indépendant.`,
      expression.ligne,
    );
  }
}

/** Collecte les noms déclarés localement dans le corps d'une fonction (paramètres + locales). */
function localesDeFonction(def: DefinitionFonction): Set<string> {
  const locales = new Set<string>(def.parametres.map((p) => p.nom));
  const parcourir = (noeud: unknown): void => {
    if (!noeud || typeof noeud !== 'object') return;
    if (Array.isArray(noeud)) {
      for (const item of noeud) parcourir(item);
      return;
    }
    const obj = noeud as Record<string, unknown>;
    if (obj.type === 'Variable' && typeof obj.nom === 'string') locales.add(obj.nom);
    if (obj.type === 'Boucle' && typeof obj.variable === 'string') locales.add(obj.variable);
    for (const v of Object.values(obj)) {
      if (v && typeof v === 'object') parcourir(v);
    }
  };
  parcourir(def.corps);
  return locales;
}

/** Inspecte le corps d'une fonction nommée et toutes les fonctions qu'elle appelle. */
function inspecterFonction(
  def: DefinitionFonction,
  fonctions: FonctionsConnues,
  partages: ReadonlySet<string>,
  visitees: Set<string>,
): string | undefined {
  if (visitees.has(def.nom)) return undefined;
  visitees.add(def.nom);
  const locales = localesDeFonction(def);
  return inspecterBloc(def.corps, locales, fonctions, partages, visitees);
}

function inspecterBloc(
  instructions: readonly Instruction[],
  locales: ReadonlySet<string>,
  fonctions: FonctionsConnues,
  partages: ReadonlySet<string>,
  visitees: Set<string>,
): string | undefined {
  for (const inst of instructions) {
    const raison = inspecterInstruction(inst, locales, fonctions, partages, visitees);
    if (raison) return raison;
  }
  return undefined;
}

function inspecterInstruction(
  inst: Instruction,
  locales: ReadonlySet<string>,
  fonctions: FonctionsConnues,
  partages: ReadonlySet<string>,
  visitees: Set<string>,
): string | undefined {
  const obj = inst as unknown as Record<string, unknown>;
  switch (inst.type) {
    case 'Affectation':
      if (partages.has(inst.nom) && !locales.has(inst.nom)) return `change la variable partagée « ${inst.nom} »`;
      return inspecterNoeudExpression(inst.valeur, fonctions, partages, visitees)
        ?? (inst.position ? inspecterNoeudExpression(inst.position, fonctions, partages, visitees) : undefined)
        ?? (inst.cle ? inspecterNoeudExpression(inst.cle, fonctions, partages, visitees) : undefined);
    case 'ModificationListe':
      if (partages.has(inst.liste) && !locales.has(inst.liste)) return `change la variable partagée « ${inst.liste} »`;
      return inspecterNoeudExpression(inst.valeur, fonctions, partages, visitees);
    case 'Action':
      if (inst.action === 'afficher' || inst.action === 'afficherErreur') return 'affiche un message';
      return 'modifie la page';
    case 'Attente':
      return 'attend une durée';
    case 'OperationCanal':
      if (inst.operation === 'recevoir') return 'attend une valeur d’un canal';
      return 'envoie dans un canal';
    case 'LancementTache':
    case 'FinDeTache':
    case 'EnMemeTemps':
      return 'attend ou lance une tâche';
    case 'Requete':
    case 'ActionReseau':
      return 'envoie une requête';
    case 'OperationArchive':
      if ('source' in inst) return 'écrit une archive ou extrait ses fichiers';
      return inspecterNoeudExpression(inst, fonctions, partages, visitees);
    case 'OperationFichier':
      if (inst.operation === 'ecrire' || inst.operation === 'ajouter') return 'écrit dans un fichier';
      return inspecterNoeudExpression(inst, fonctions, partages, visitees);
    case 'ActionSysteme':
      return 'agit sur le système';
    case 'Produire':
      return 'produit une suite';
    case 'Quitter':
      return 'quitte le programme';
    case 'Condition': {
      const rTest = inspecterNoeudExpression(inst.test, fonctions, partages, visitees);
      if (rTest) return rTest;
      const rAlors = inspecterBloc(inst.alors, locales, fonctions, partages, visitees);
      if (rAlors) return rAlors;
      return inst.sinon ? inspecterBloc(inst.sinon, locales, fonctions, partages, visitees) : undefined;
    }
    case 'Boucle': {
      const rEntete = (inst.liste ? inspecterNoeudExpression(inst.liste, fonctions, partages, visitees) : undefined)
        ?? (obj.test ? inspecterNoeudExpression(obj.test, fonctions, partages, visitees) : undefined)
        ?? (obj.fois ? inspecterNoeudExpression(obj.fois, fonctions, partages, visitees) : undefined);
      if (rEntete) return rEntete;
      return inspecterBloc(inst.corps, locales, fonctions, partages, visitees);
    }
    default: {
      // « noter … » ou « essayer : … si erreur : … » ou « selon … » ou actions de la page.
      if (obj.type === 'Noter') return 'affiche une note';
      if (obj.type === 'Essayer' && Array.isArray(obj.corps)) {
        const r = inspecterBloc(obj.corps as Instruction[], locales, fonctions, partages, visitees);
        if (r) return r;
        if (Array.isArray(obj.siErreur)) return inspecterBloc(obj.siErreur as Instruction[], locales, fonctions, partages, visitees);
        return undefined;
      }
      if (obj.type === 'Selon') {
        const rVal = inspecterNoeudExpression(obj.valeur, fonctions, partages, visitees);
        if (rVal) return rVal;
        if (Array.isArray(obj.cas)) {
          for (const cas of obj.cas as { valeurs?: unknown[]; corps?: Instruction[] }[]) {
            if (cas.valeurs) {
              for (const v of cas.valeurs) {
                const rv = inspecterNoeudExpression(v, fonctions, partages, visitees);
                if (rv) return rv;
              }
            }
            if (cas.corps) {
              const rc = inspecterBloc(cas.corps, locales, fonctions, partages, visitees);
              if (rc) return rc;
            }
          }
        }
        if (Array.isArray(obj.sinon)) return inspecterBloc(obj.sinon as Instruction[], locales, fonctions, partages, visitees);
        return undefined;
      }
      if (obj.type === 'Variable' || obj.type === 'Retour' || obj.type === 'Refus' || obj.type === 'Arreter' || obj.type === 'Passer') {
        return inspecterNoeudExpression(obj, fonctions, partages, visitees);
      }
      // Autres instructions avec sous-blocs ou expressions (ex. FaireAction, Connexion, etc.).
      if (obj.type === 'FaireAction' || obj.type === 'Connexion' || obj.type === 'DemandeIa' || obj.type === 'ParlerAgent' || obj.type === 'Paiement') {
        return 'envoie une action extérieure';
      }
      return inspecterNoeudExpression(obj, fonctions, partages, visitees);
    }
  }
}

function inspecterExpression(
  expr: Expression,
  fonctions: FonctionsConnues,
  partages: ReadonlySet<string>,
  visitees: Set<string>,
): string | undefined {
  return inspecterNoeudExpression(expr, fonctions, partages, visitees);
}

/** Parcourt récursivement toute sous-expression pour repérer appels impurs ou tâches. */
function inspecterNoeudExpression(
  noeud: unknown,
  fonctions: FonctionsConnues,
  partages: ReadonlySet<string>,
  visitees: Set<string>,
): string | undefined {
  if (!noeud || typeof noeud !== 'object') return undefined;
  if (Array.isArray(noeud)) {
    for (const item of noeud) {
      const r = inspecterNoeudExpression(item, fonctions, partages, visitees);
      if (r) return r;
    }
    return undefined;
  }
  const obj = noeud as Record<string, unknown>;
  if (obj.type === 'LancementTache') return 'attend ou lance une tâche';
  if (obj.type === 'Appel' && typeof obj.nom === 'string' && fonctions.has(obj.nom)) {
    const r = inspecterFonction(fonctions.get(obj.nom)!.definition, fonctions, partages, visitees);
    if (r) return r;
  }
  if (obj.type === 'Reference' && typeof obj.nom === 'string' && fonctions.has(obj.nom)) {
    const r = inspecterFonction(fonctions.get(obj.nom)!.definition, fonctions, partages, visitees);
    if (r) return r;
  }
  for (const [cle, v] of Object.entries(obj)) {
    if (cle === 'ligne' || cle === 'type') continue;
    if (v && typeof v === 'object') {
      const r = inspecterNoeudExpression(v, fonctions, partages, visitees);
      if (r) return r;
    }
  }
  return undefined;
}
