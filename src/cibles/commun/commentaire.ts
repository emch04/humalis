/** Un nom ou un titre cité dans un commentaire de bloc du code produit : il n'en sort ni par une fin de commentaire, ni par un saut de ligne. */
export function enCommentaire(texte: string): string {
  return texte.replace(/[\x00-\x1f\x7f\u0085\u2028-\u202e\u2066-\u2069\u061c]+/g, ' ').replace(/\*(?=\/)/g, '* ').replace(/\/(?=\*)/g, '/ ');
}
