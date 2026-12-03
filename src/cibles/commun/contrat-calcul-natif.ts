import type { PlateformeCalcul } from '../../parser/calcul-natif.js';
import { GROUPE } from './gpu.js';

/** Efface commentaires et chaînes avant de rechercher la définition effective du noyau. */
function sansCommentaires(source: string): string {
  let profondeur = 0;
  let resultat = '';
  for (const partie of source.matchAll(/\/\*|\*\/|\/\/[^\n]*|"(?:\\.|[^"\\])*"|[^/"*]+|[/"*]/gs)) {
    const texte = partie[0];
    if (texte === '/*') {
      profondeur++;
      resultat += ' ';
    } else if (texte === '*/' && profondeur) {
      profondeur--;
    } else if (!profondeur) {
      resultat += texte.startsWith('//') || texte.startsWith('"') ? ' ' : texte;
    }
  }
  return resultat;
}

export const signatureNuanceur: Record<PlateformeCalcul, string> = {
  web: `@compute @workgroup_size(${GROUPE}) fn principal(…)`,
  apple: 'kernel void principal(…)',
  android: `layout(local_size_x = ${GROUPE}) in; puis void main()`,
};

export function pointEntreeCalculValide(source: string, plateforme: PlateformeCalcul): boolean {
  const contenu = sansCommentaires(source);
  if (plateforme === 'apple') return /\bkernel\s+void\s+principal\s*\([^{};]*\)\s*\{/.test(contenu);
  if (plateforme === 'web') {
    const definition = /((?:@\w+(?:\([^()]*\))?\s*)+)fn\s+principal\s*\(/.exec(contenu);
    if (!definition || !/@compute\b/.test(definition[1]!) ||
      !new RegExp(`@workgroup_size\\(\\s*${GROUPE}u?\\s*(?:,\\s*1u?\\s*(?:,\\s*1u?\\s*)?)?,?\\s*\\)`).test(definition[1]!)) return false;
    let profondeur = 1;
    let fin = definition.index + definition[0].length;
    while (profondeur && fin < contenu.length) {
      const c = contenu[fin++];
      if (c === '(') profondeur++;
      if (c === ')') profondeur--;
    }
    return profondeur === 0 && /^\s*\{/.test(contenu.slice(fin));
  }
  const disposition = /layout\s*\(([^()]*)\)\s*in\s*;/.exec(contenu);
  if (!disposition || !/\bvoid\s+main\s*\(\s*(?:void\s*)?\)\s*\{/.test(contenu)) return false;
  const reglages = disposition[1]!.split(',').map((p) => p.replace(/\s/g, ''));
  return reglages.includes(`local_size_x=${GROUPE}`) && reglages.every((p) => /^local_size_x=/.test(p) || /^local_size_[yz]=1$/.test(p));
}
