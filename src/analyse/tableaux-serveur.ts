/**
 * Les tableaux de données dans le serveur (zone « données et analyse », D7) : dans une tâche ou une action,
 * « pour chaque l dans lire tableau "imports/produits.csv" : … », « calcul chers = nombre de (… dont prix est
 * superieur a 100) ».
 *
 * Le serveur a sa propre traduction (logique.ts), sans les types des pages et des programmes. Plutôt que d'y refaire
 * l'analyse des tableaux, chaque tableau du serveur est analysé comme un petit programme : ses valeurs du serveur
 * (un paramètre d'action, un calcul) y deviennent des variables, ses tableaux nommés (« calcul chers = lire tableau … »)
 * y sont écrits avant lui, et l'analyse des programmes rend son schéma, ses erreurs avec leur ligne, et sa valeur dans
 * la représentation intermédiaire commune, que le serveur produit traduit comme le programme Node.
 *
 * Sécurité : un tableau du serveur ne lit qu'un fichier du projet, dont le chemin est écrit tel quel dans le programme ;
 * jamais une valeur venue de la requête, jamais un chemin absolu ni « .. ».
 */
import type { DeclarationVariable, Expression, Instruction, Programme } from '../parser/ast.js';
import type { Application, Valeur } from '../ri/types.js';
import type { ResultatAnalyse } from './analyse.js';

/** Ce que la traduction du serveur reçoit pour analyser ses tableaux (injecté : pas d'import circulaire). */
export interface OutilsTableauxServeur {
  programme: Programme;
  analyser: (programme: Programme) => ResultatAnalyse;
  /** Pendant la construction de la RI seulement : l'analyse, elle, n'a besoin que des erreurs et du type rendu. */
  construire?: (programme: Programme, analyse: ResultatAnalyse) => Application;
}

/** Une valeur du serveur lue par un tableau : son nom, et ce qu'on sait de sa sorte. */
export interface LibreDuTableau {
  nom: string;
  sorte?: 'texte' | 'nombre' | 'booleen' | 'decimal';
  /** Un champ d'une fiche du serveur (« import.seuil ») : la fiche et le champ, lus sous ce nom dans le petit programme. */
  champ?: { fiche: string; champ: string };
}

/** Le nom, dans le petit programme, du champ d'une fiche du serveur. */
export const nomDuChampLibre = (fiche: string, champ: string): string => `${fiche}_champ_${champ}`;

/**
 * Une copie de l'expression où chaque champ d'une fiche du serveur (« import.seuil ») devient une référence à sa valeur
 * libre. Le reste (dont « lu », le schéma lu à la compilation) est partagé, pas recopié.
 */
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

/** Un tableau du serveur, analysé : la suite de valeurs (dans l'ordre), celle qui est rendue, et ses erreurs. */
export interface TableauDuServeur {
  /** Les valeurs du petit programme, dans l'ordre : les tableaux nommés, puis le tableau ou sa lecture. */
  chaine: { nom: string; valeur: Valeur }[];
  /** Les valeurs du serveur qu'il lit (des variables du petit programme, remplies par le serveur). */
  libres: string[];
  /** Vrai si la valeur rendue est un tableau (et non une lecture : un nombre, une liste…). */
  estTableau: boolean;
  erreurs: { message: string; ligne: number }[];
}

const NOM_RESULTAT = 'resultat_du_tableau';

/** Vrai si l'expression rend un tableau ou en lit un (« lire tableau … », « nombre de t », « somme de t.prix »…). */
export function litUnTableauDuServeur(e: Expression, tableaux: ReadonlyMap<string, Expression>): boolean {
  switch (e.type) {
    case 'OperationTableau':
      return true;
    case 'Reference':
      return tableaux.has(e.nom);
    case 'Filtre':
    case 'Tri':
    case 'Premier':
    case 'Premiers':
    case 'Compte':
      return litUnTableauDuServeur(e.liste, tableaux);
    case 'Agregat':
      return litUnTableauDuServeur(e.liste, tableaux);
    case 'AccesChamp':
      return litUnTableauDuServeur(e.objet, tableaux);
    case 'OperationGeneraliste':
      return (e.operation === 'mediane' || e.operation === 'ecartType') && e.arguments[0] !== undefined && litUnTableauDuServeur(e.arguments[0], tableaux);
    default:
      return false;
  }
}

/** Les noms lus dans une expression (références), sans entrer dans ce qui n'en a pas. */
function nomsLus(racine: unknown): Set<string> {
  const noms = new Set<string>();
  const vus = new Set<unknown>();
  const visiter = (n: unknown): void => {
    if (!n || typeof n !== 'object' || vus.has(n)) return;
    vus.add(n);
    if (Array.isArray(n)) return n.forEach(visiter);
    const o = n as Record<string, unknown>;
    if (o.type === 'Reference' && typeof o.nom === 'string') noms.add(o.nom);
    // « lu » : le schéma lu à la compilation, qui n'a pas de références.
    for (const [cle, v] of Object.entries(o)) if (cle !== 'lu') visiter(v);
  };
  visiter(racine);
  return noms;
}

/** Les lignes d'une expression : ses erreurs sont celles du petit programme qui tombent entre elles. */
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

/** Les chemins de « lire tableau » : un texte écrit tel quel, relatif au projet, qui n'en sort pas. */
function verifierLesChemins(racine: unknown, erreurs: { message: string; ligne: number }[]): void {
  const vus = new Set<unknown>();
  const visiter = (n: unknown): void => {
    if (!n || typeof n !== 'object' || vus.has(n)) return;
    vus.add(n);
    if (Array.isArray(n)) return n.forEach(visiter);
    const o = n as Record<string, unknown>;
    if (o.type === 'OperationTableau' && o.operation === 'lire') {
      const source = o.source as Expression;
      const ligne = Number(o.ligne);
      // Un texte sans « {…} » : ses parties sont du texte (et des accents écrits).
      const ecrit = source.type === 'Chaine' && source.parties.every((p) => p.type === 'texte' || p.type === 'accent') ? source.parties.map((p) => p.valeur).join('') : undefined;
      if (ecrit === undefined) {
        erreurs.push({ ligne, message: 'sur le serveur, un tableau se lit dans un fichier du projet dont le chemin est écrit tel quel (lire tableau "imports/produits.csv") : jamais une valeur reçue ni un texte calculé.' });
      } else if (/^([a-z]+:|\/|\\)/i.test(ecrit) || ecrit.split(/[\\/]/).includes('..')) {
        erreurs.push({ ligne, message: `« ${ecrit} » : sur le serveur, un tableau se lit dans un fichier du projet, avec un chemin relatif qui n'en sort pas (ni « / » au début, ni « .. »).` });
      }
    }
    for (const [cle, v] of Object.entries(o)) if (cle !== 'lu') visiter(v);
  };
  visiter(racine);
}

/** Une variable du petit programme : un tableau nommé, une valeur du serveur, ou le résultat. */
function variable(nom: string, valeur: Expression, ligne: number): DeclarationVariable {
  return { type: 'Variable', nom, valeur, ligne } as DeclarationVariable;
}

/** La valeur de départ d'une valeur du serveur dans le petit programme : de sa sorte, sinon un nombre. */
function departDe(libre: LibreDuTableau, ligne: number): Expression {
  if (libre.sorte === 'texte') return { type: 'Chaine', parties: [{ type: 'texte', valeur: '' }], ligne };
  if (libre.sorte === 'booleen') return { type: 'Booleen', valeur: false, ligne };
  return { type: 'Nombre', valeur: 0, ligne };
}

/**
 * Analyse un tableau du serveur. `tableaux` : les tableaux déjà nommés (leur expression) ; `libres` : les valeurs du
 * serveur visibles ici.
 */
export function analyserTableauDuServeur(outils: OutilsTableauxServeur, brute: Expression, tableauxBruts: ReadonlyMap<string, Expression>, libres: readonly LibreDuTableau[]): TableauDuServeur {
  const erreurs: { message: string; ligne: number }[] = [];
  // Les champs des fiches du serveur (« import.seuil ») : des valeurs libres, sous leur propre nom.
  const fiches = new Set(libres.filter((l) => l.champ).map((l) => l.champ!.fiche));
  const e = fiches.size ? avecChampsLibres(brute, fiches) : brute;
  const tableaux = fiches.size ? new Map([...tableauxBruts].map(([nom, x]) => [nom, avecChampsLibres(x, fiches)])) : tableauxBruts;
  // Les tableaux nommés qu'il lit (et ceux qu'ils lisent), dans l'ordre où ils ont été écrits.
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
  verifierLesChemins(tout, erreurs);
  // Un chemin refusé : rien d'autre à dire (le petit programme ajouterait des erreurs qui en découlent).
  if (erreurs.length) return { chaine: [], libres: [], estTableau: false, erreurs };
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
    ...(base.typesDeclares ? { typesDeclares: base.typesDeclares } : {}),
    programme: { corps, ligne },
  };
  const analyse = outils.analyser(programme);
  // Les erreurs qui tombent dans les lignes du tableau (et de ceux qu'il lit) : les autres viennent du petit programme.
  const plages = tout.map(lignesDe);
  for (const d of analyse.diagnostics) {
    if (d.gravite !== 'erreur') continue;
    if (plages.some((p) => d.ligne >= p.min && d.ligne <= p.max)) erreurs.push({ message: d.message, ligne: d.ligne });
  }
  const estTableau = analyse.types.get(resultat)?.genre === 'tableau';
  if (erreurs.length || !outils.construire) return { chaine: [], libres: visibles.map((l) => l.nom), estTableau, erreurs };
  const application = outils.construire(programme, analyse);
  const chaine: { nom: string; valeur: Valeur }[] = [];
  for (const action of application.programme?.corps ?? []) {
    if (action.type !== 'locale') continue;
    const { nom, valeur } = action as unknown as { nom: string; valeur: Valeur };
    if (visibles.some((l) => l.nom === nom)) continue;
    chaine.push({ nom, valeur });
  }
  const rendu = chaine.at(-1);
  if (!rendu || rendu.nom !== NOM_RESULTAT) return { chaine: [], libres: [], estTableau: false, erreurs: [{ message: 'ce tableau n’a pas pu être traduit pour le serveur.', ligne }] };
  return { chaine, libres: visibles.map((l) => l.nom), estTableau, erreurs };
}
