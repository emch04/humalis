/** Un chemin que l'on peut reprendre sans échappement dans la commande de construction. */
export function cheminNatifValide(chemin: string, extension: string): boolean {
  const parties = chemin.replace(/^\.\//, '').split('/');
  return chemin.endsWith('.' + extension)
    && parties.every((partie) => /^[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(partie));
}
