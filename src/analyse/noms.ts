import type { Instruction, Programme } from '../parser/ast.js';
import type { Diagnostic } from './erreurs.js';
import { MOTS_CONTEXTUELS, formeCanonique } from '../lexer/motsCles.js';

/**
 * Décision Q14 du plan du vocabulaire : une variable peut porter le nom
 * d'un mot du langage (`variable titre = …`), mais l'analyse le signale
 * par un avertissement doux, jamais par une erreur.
 *
 * Seuls les mots-clés contextuels comptent (éléments, actions,
 * comparaisons…) : les noms d'options comme `nom` ou `couleur` ne valent
 * qu'après « avec » et ne prêtent pas à confusion.
 */
export function avertirNomsDuLangage(programme: Programme): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];

  const avertir = (nom: string, ligne: number) => {
    const canonique = formeCanonique(nom);
    if (canonique && canonique !== 'liste' && MOTS_CONTEXTUELS.has(canonique)) {
      diagnostics.push({
        gravite: 'avertissement',
        message: `la variable « ${nom} » porte le nom d'un mot du langage ; c'est permis, mais cela peut prêter à confusion.`,
        ligne,
      });
    }
  };

  const parcourir = (instructions: Instruction[]) => {
    for (const instruction of instructions) {
      switch (instruction.type) {
        case 'Variable':
          avertir(instruction.nom, instruction.ligne);
          break;
        case 'Boucle':
          avertir(instruction.variable, instruction.ligne);
          parcourir(instruction.corps);
          break;
        case 'Condition':
          parcourir(instruction.alors);
          parcourir(instruction.sinon);
          break;
        case 'Evenement':
        case 'Formulaire':
        case 'Bloc':
          parcourir(instruction.corps);
          break;
      }
    }
  };

  for (const page of programme.pages) parcourir(page.corps);
  return diagnostics;
}

/** Ce qui ferait sortir un nom de la ligne, ou du commentaire, où le code produit le cite. */
const HORS_D_UNE_LIGNE = /[\x00-\x08\x0a-\x1f\x7f\u0085\u2028\u2029]/;

/**
 * Un nom (de page, de scène, de serveur, de donnée, d'événement…) tient sur une ligne. « {saut de ligne} » s'écrit dans un
 * texte à afficher, jamais dans un nom : les noms sont cités dans les commentaires et les réglages du code produit, et un
 * saut de ligne y ferait passer la suite du nom pour du code, sur toutes les cibles.
 */
export function refuserNomsSurPlusieursLignes(programme: Programme): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const dits = new Set<string>();
  const vus = new WeakSet<object>();
  const pile: { noeud: unknown; ligne: number }[] = [{ noeud: programme, ligne: 1 }];
  while (pile.length) {
    const { noeud, ligne: dessus } = pile.pop()!;
    if (typeof noeud !== 'object' || noeud === null || vus.has(noeud)) continue;
    vus.add(noeud);
    const ligne = 'ligne' in noeud && typeof noeud.ligne === 'number' ? noeud.ligne : dessus;
    const nom = 'nom' in noeud && typeof noeud.nom === 'string' ? noeud.nom : undefined;
    if (nom !== undefined && HORS_D_UNE_LIGNE.test(nom) && !dits.has(`${ligne}:${nom}`)) {
      dits.add(`${ligne}:${nom}`);
      const debut = nom.split(HORS_D_UNE_LIGNE)[0]!;
      diagnostics.push({ gravite: 'erreur', ligne, message: `un nom tient sur une ligne : « ${debut}… » contient un saut de ligne ou un caractère invisible. Un saut de ligne s'écrit dans un texte à afficher, pas dans un nom.` });
    }
    const enfants = noeud instanceof Map ? [...noeud.values()] : noeud instanceof Set ? [...noeud] : Object.values(noeud);
    for (let i = enfants.length - 1; i >= 0; i--) pile.push({ noeud: enfants[i], ligne });
  }
  return diagnostics.sort((a, b) => a.ligne - b.ligne);
}
