/** Les parties d'un graphique, comme le site les écrit : leur balise, et leur clé dans la table des styles. */
export const PARTIES_GRAPHIQUE: { role: string; tag: string }[] = [
  { role: 'grille', tag: 'line' }, { role: 'axe', tag: 'line' }, { role: 'graduation', tag: 'text' }, { role: 'etiquette', tag: 'text' },
  { role: 'aire', tag: 'path' }, { role: 'courbe', tag: 'path' }, { role: 'repere', tag: 'circle' }, { role: 'barre', tag: 'rect' }, { role: 'part', tag: 'path' },
];
