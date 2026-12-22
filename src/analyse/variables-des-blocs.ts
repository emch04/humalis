/**
 * Une variable déclarée dans un bloc, une fenêtre, un formulaire ou un « si », et changée par un événement : elle devient une
 * variable de la page (ou du composant), comme si elle était écrite juste avant ce bloc. Sans événement qui la change, elle
 * reste dans son bloc et suit les valeurs qu'elle lit. Là où la page n'aurait qu'une variable pour plusieurs lignes, ou une
 * valeur de départ qui n'existe pas encore, une erreur le dit.
 */
import type { DeclarationVariable, Instruction, Programme } from '../parser/ast.js';
import type { Diagnostic } from './erreurs.js';

type Noeud = Record<string, unknown> & { type?: string; ligne?: number };
const BOUCLES = new Set(['Boucle', 'TantQue', 'Repeter']);
const CONDITIONS = new Set(['Condition', 'Selon']);

/** Les listes d'instructions qu'une instruction contient (son corps, ses branches, ses cas…). */
function corpsDe(noeud: Noeud): Instruction[][] {
  const listes: Instruction[][] = [];
  for (const valeur of Object.values(noeud)) {
    if (!Array.isArray(valeur) || valeur.length === 0 || typeof valeur[0] !== 'object' || valeur[0] === null) continue;
    if (typeof (valeur[0] as Noeud).type === 'string' && typeof (valeur[0] as Noeud).ligne === 'number') listes.push(valeur as Instruction[]);
    // « selon … : cas … : » : chaque cas a son corps.
    else for (const v of valeur as Noeud[]) if (Array.isArray(v.corps)) listes.push(v.corps as Instruction[]);
  }
  return listes;
}

const parcourir = (valeur: unknown, voir: (noeud: Noeud) => void): void => {
  if (valeur === null || typeof valeur !== 'object') return;
  if (Array.isArray(valeur)) return valeur.forEach((v) => parcourir(v, voir));
  voir(valeur as Noeud);
  Object.values(valeur).forEach((v) => parcourir(v, voir));
};

/** Les variables que des instructions changent : « changer », « ajouter », « retirer », une réponse, un suivi. */
function changees(racine: unknown, noms = new Set<string>()): Set<string> {
  parcourir(racine, (n) => {
    if (BOUCLES.has(n.type ?? '')) return;
    if (n.type === 'Affectation' && typeof n.nom === 'string') noms.add(n.nom);
    for (const cle of n.type === 'ModificationListe' ? ['liste'] : ['resultat', 'suivi', ...(/^(Operation(Fichier|Archive|Canal)|Action|Attente|Lancement|Demande|Classement|Transcription)/.test(n.type ?? '') ? ['variable', 'dans'] : [])]) {
      if (typeof n[cle] === 'string') noms.add(n[cle] as string);
    }
  });
  return noms;
}

/** Les variables changées par un événement écrit dans ce corps. */
function changeesParUnEvenement(corps: Instruction[]): Set<string> {
  const noms = new Set<string>();
  parcourir(corps, (n) => { if (n.type === 'Evenement') changees(n, noms); });
  return noms;
}

/** Les noms qu'une valeur lit. */
export function nomsLus(valeur: unknown): Set<string> {
  const noms = new Set<string>();
  parcourir(valeur, (n) => {
    if (n.type === 'Reference' && typeof n.nom === 'string') noms.add(n.nom);
    // « {produit.nom} » dans un texte : la partie garde ce qui est écrit entre les accolades.
    if (n.type === 'variable' && typeof n.valeur === 'string') noms.add(n.valeur.split(/[. ]/)[0]!);
  });
  return noms;
}

export function remonterVariablesDesBlocs(programme: Programme): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const erreur = (message: string, ligne: number) => void diagnostics.push({ gravite: 'erreur', message, ligne });

  const visiter = (corps: Instruction[], contexte: { boucle: boolean; condition: boolean; locales: Set<string> }, remontees: DeclarationVariable[]): void => {
    const modifiees = changeesParUnEvenement(corps);
    const locales = new Set(contexte.locales);
    for (let i = 0; i < corps.length; i++) {
      const instruction = corps[i]!;
      if (instruction.type === 'Evenement') continue;
      if (instruction.type === 'Variable' && !instruction.calcul) {
        const { nom, ligne } = instruction;
        if (!modifiees.has(nom)) {
          locales.add(nom);
          continue;
        }
        const lus = nomsLus(instruction.valeur);
        if (contexte.boucle) {
          erreur(`« ${nom} » est déclarée dans une boucle et changée par un événement : chaque ligne devrait avoir la sienne. Mettez la ligne dans un composant, où chaque exemplaire garde sa variable, ou déclarez « ${nom} » avant la boucle si une seule suffit.`, ligne);
        } else if ([...lus].some((lu) => locales.has(lu)) || (contexte.condition && lus.size > 0)) {
          erreur(`« ${nom} » est changée par un événement, et sa valeur de départ dépend de ${[...lus].map((lu) => `« ${lu} »`).join(', ')}, qui n'existe qu'ici. Déclarez « ${nom} » en haut de la page, puis donnez-lui sa valeur dans un événement.`, ligne);
        } else {
          remontees.push(instruction);
          corps.splice(i--, 1);
        }
        continue;
      }
      const noeud = instruction as unknown as Noeud;
      const dedans = { boucle: contexte.boucle || BOUCLES.has(noeud.type!), condition: contexte.condition || CONDITIONS.has(noeud.type!), locales };
      for (const liste of corpsDe(noeud)) visiter(liste, dedans, remontees);
    }
  };

  const racines: Instruction[][] = [
    ...programme.pages.map((p) => p.corps),
    ...programme.composants.map((c) => c.corps),
    ...[programme.entete, programme.pied, programme.barreDessinee, programme.ouverture].flatMap((d) => (d ? [d.corps] : [])),
  ];
  for (const racine of racines) {
    for (let i = 0; i < racine.length; i++) {
      const noeud = racine[i]! as unknown as Noeud;
      if (noeud.type === 'Evenement' || noeud.type === 'Variable') continue;
      const remontees: DeclarationVariable[] = [];
      const contexte = { boucle: BOUCLES.has(noeud.type!), condition: CONDITIONS.has(noeud.type!), locales: new Set<string>() };
      for (const liste of corpsDe(noeud)) visiter(liste, contexte, remontees);
      racine.splice(i, 0, ...remontees);
      i += remontees.length;
    }
  }
  return diagnostics;
}
