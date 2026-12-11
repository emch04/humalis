/**
 * L'optimisation mathématique dans le serveur (Zone 6, étape O5) : dans une action de route
 * (`seul gerant peut faire "planifier" sur … :`) ou une tâche planifiée (`tous les jours a 5 h :`),
 * `calcul plan = optimiser : …`, `calcul plan = planifier tournees : …`, `calcul horaire = planifier emploi du temps : …`,
 * `calcul rep = affecter … a … : …`, `calcul res = resoudre fichier modele "…"`.
 *
 * Sur le modèle de `src/analyse/tableaux-serveur.ts`, chaque bloc d'optimisation du serveur est analysé dans un petit
 * programme afin de réutiliser 100 % des vérifications de `src/analyse/optim.ts` (codes HUM-4000..4090, linéarité,
 * unités, cycles de précédence, chemin relatif `.lp`/`.mps`) et la traduction RI commune `src/ri/optim.ts`.
 */
import type { DeclarationType, DeclarationVariable, Donnee, Expression, Instruction, Programme, TypeChamp } from '../parser/ast.js';
import type { Valeur } from '../ri/types.js';
import { nomDuChampLibre, type LibreDuTableau, type OutilsTableauxServeur } from './tableaux-serveur.js';

export interface LibreOptimServeur extends LibreDuTableau {
  /** Si la variable locale du serveur vient d'une liste, d'une matrice ou d'une donnée, son expression ou donnée source. */
  donneeListe?: Donnee;
  estMatrice?: boolean;
  estListe?: boolean;
  expressionAst?: Expression;
}

export interface OptimDuServeur {
  valeur?: Valeur;
  chaine: { nom: string; valeur: Valeur }[];
  libres: string[];
  erreurs: { message: string; ligne: number }[];
}

const NOM_RESULTAT = 'resultat_optim_serveur';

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

function valeurParDefautChamp(tc: TypeChamp, ligne: number): Expression {
  switch (tc.genre) {
    case 'texte':
    case 'date':
    case 'fichier':
    case 'donnee':
      return { type: 'Chaine', parties: [{ type: 'texte', valeur: '' }], ligne };
    case 'booleen':
      return { type: 'Booleen', valeur: false, ligne };
    case 'liste':
      return { type: 'Liste', elements: [], ligne };
    default:
      return { type: 'Nombre', valeur: 0, ligne };
  }
}

function departDe(libre: LibreOptimServeur, ligne: number): Expression {
  if (libre.donneeListe) {
    return {
      type: 'Liste',
      elements: [
        {
          type: 'Fiche',
          champs: libre.donneeListe.champs.map((c) => ({
            nom: c.nom,
            valeur: valeurParDefautChamp(c.type, ligne),
            ligne,
          })),
          ligne,
        } as Expression,
      ],
      ligne,
    };
  }
  if (libre.estMatrice) {
    return {
      type: 'OperationGeneraliste',
      operation: 'matrice',
      arguments: [
        {
          type: 'Liste',
          elements: [
            { type: 'Liste', elements: [{ type: 'Nombre', valeur: 0, ligne }], ligne },
          ],
          ligne,
        },
      ],
      ligne,
    } as Expression;
  }
  if (libre.estListe) {
    if (libre.expressionAst?.type === 'Liste' && libre.expressionAst.elements.length > 0) {
      const premier = libre.expressionAst.elements[0]!;
      if (premier.type === 'Fiche' || premier.type === 'Chaine' || premier.type === 'Nombre' || premier.type === 'Booleen') {
        return { type: 'Liste', elements: [premier], ligne };
      }
    }
    return { type: 'Liste', elements: [], ligne };
  }
  if (libre.sorte === 'texte') return { type: 'Chaine', parties: [{ type: 'texte', valeur: '' }], ligne };
  if (libre.sorte === 'booleen') return { type: 'Booleen', valeur: false, ligne };
  return { type: 'Nombre', valeur: 0, ligne };
}

export function analyserOptimDuServeur(
  outils: OutilsTableauxServeur,
  brute: Expression,
  tableauxBruts: ReadonlyMap<string, Expression>,
  libres: readonly LibreOptimServeur[],
): OptimDuServeur {
  const erreurs: { message: string; ligne: number }[] = [];
  const fiches = new Set(libres.filter((l) => l.champ).map((l) => l.champ!.fiche));
  const e = fiches.size ? avecChampsLibres(brute, fiches) : brute;
  const tableaux = fiches.size ? new Map([...tableauxBruts].map(([nom, x]) => [nom, avecChampsLibres(x, fiches)])) : tableauxBruts;

  // Tableaux nommés éventuellement lus par le bloc d'optimisation.
  const ordre = [...tableaux.keys()];
  const utiles = new Set<string>();
  const parcourir = (x: unknown): void => {
    for (const nom of nomsLus(x)) {
      if (tableaux.has(nom) && !utiles.has(nom)) {
        utiles.add(nom);
        parcourir(tableaux.get(nom));
      }
    }
  };
  parcourir(e);
  const nommes = ordre.filter((nom) => utiles.has(nom));
  const tout = [...nommes.map((nom) => tableaux.get(nom)!), e];

  const lus = new Set(tout.flatMap((x) => [...nomsLus(x)]));
  const visibles = libres.filter((l) => lus.has(l.nom) && !tableaux.has(l.nom));
  const ligne = (e as { ligne?: number }).ligne ?? 1;
  const resultat = variable(NOM_RESULTAT, e, ligne);

  const corps: Instruction[] = [
    ...visibles.map((l) => variable(l.nom, departDe(l, ligne), ligne)),
    ...nommes.map((nom) => variable(nom, tableaux.get(nom)!, (tableaux.get(nom) as { ligne?: number }).ligne ?? ligne)),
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
  const plages = tout.map(lignesDe);
  for (const d of analyse.diagnostics) {
    if (d.gravite !== 'erreur') continue;
    if (plages.some((p) => d.ligne >= p.min && d.ligne <= p.max)) {
      erreurs.push({ message: d.message, ligne: d.ligne });
    }
  }
  if (erreurs.length || !outils.construire) {
    return { chaine: [], libres: visibles.map((l) => l.nom), erreurs };
  }
  const application = outils.construire(programme, analyse);
  const chaine: { nom: string; valeur: Valeur }[] = [];
  let valeurFinale: Valeur | undefined;
  for (const action of application.programme?.corps ?? []) {
    if (action.type !== 'locale') continue;
    const { nom, valeur } = action as unknown as { nom: string; valeur: Valeur };
    if (visibles.some((l) => l.nom === nom)) continue;
    if (nom === NOM_RESULTAT) valeurFinale = valeur;
    else chaine.push({ nom, valeur });
  }
  if (!valeurFinale) {
    return { chaine: [], libres: [], erreurs: [{ message: 'ce bloc d’optimisation n’a pas pu être traduit pour le serveur.', ligne }] };
  }
  return { valeur: valeurFinale, chaine, libres: visibles.map((l) => l.nom), erreurs };
}
