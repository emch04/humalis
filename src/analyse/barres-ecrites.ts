import type { Programme } from '../parser/ast.js';
import type { Diagnostic } from './erreurs.js';

/**
 * « \n » et « \t » dans un texte : l'habitude d'autres langages. Ici ce sont deux caractères, et « decouper saisie
 * par "\n" » ne coupe jamais rien. Un avertissement, pas une erreur : la barre peut être voulue.
 */

/** Une barre voulue : un chemin de Windows, une barre doublée. */
const CHEMIN = /(?:^|[^A-Za-z])[A-Za-z]:\\|\\\\/;
/** Les commandes de formules qui commencent par n, r ou t (« \theta », « \neq »). */
const FORMULE = /^(?:nabla|natural|ne|neg|neq|newline|ni|nolimits|not|notin|nu|rangle|rbrace|rceil|rfloor|rho|right\w*|tan|tanh|tau|text\w*|tfrac|therefore|theta|tilde|times|to|top|triangle\w*)(?![a-z])/;

/** La première barre écrite d'un texte : « n » ou « t ». */
function barreEcrite(texte: string): 'n' | 't' | undefined {
  if (CHEMIN.test(texte)) return undefined;
  for (const trouve of texte.matchAll(/\\(?=[nt])/g)) {
    const suite = texte.slice(trouve.index + 1);
    if (!FORMULE.test(suite)) return suite[0] as 'n' | 't';
  }
  return undefined;
}

export function avertirBarresEcrites(programme: Programme): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const dits = new Set<string>();
  const vus = new WeakSet<object>();
  const pile: unknown[] = [programme];
  while (pile.length) {
    const noeud = pile.pop();
    if (typeof noeud !== 'object' || noeud === null || vus.has(noeud)) continue;
    vus.add(noeud);
    const o = noeud as { type?: unknown; ligne?: unknown; parties?: unknown };
    if (o.type === 'Chaine' && Array.isArray(o.parties) && typeof o.ligne === 'number') {
      for (const p of o.parties as { type: string; valeur: string }[]) {
        // « {nombre de (decouper x par "\n")} » : les textes écrits entre les accolades.
        const textes = p.type === 'texte' ? [p.valeur] : p.type === 'variable' ? [...p.valeur.matchAll(/"([^"]*)"/g)].map((m) => m[1]!) : [];
        for (const barre of textes.map(barreEcrite)) {
          if (!barre || dits.has(`${o.ligne}${barre}`)) continue;
          dits.add(`${o.ligne}${barre}`);
          diagnostics.push({
            gravite: 'avertissement',
            ligne: o.ligne,
            message: barre === 'n'
              ? '« \\n » s’écrit tel quel dans un texte (deux caractères). Pour passer à la ligne, écrivez {saut de ligne}.'
              : '« \\t » s’écrit tel quel dans un texte (deux caractères). Pour une tabulation, tapez-la entre les guillemets avec la touche Tab.',
          });
        }
      }
    }
    pile.push(...(noeud instanceof Map ? noeud.values() : noeud instanceof Set ? noeud : Object.values(noeud)));
  }
  return diagnostics;
}
