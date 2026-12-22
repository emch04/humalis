import type { Gestionnaire, NoeudVue } from '../../ri/types.js';

/** Les champs « mot de passe » d'une vue, à toute profondeur. */
export function champsSecrets(vue: NoeudVue[]): Set<string> {
  const ids = new Set<string>();
  const voir = (o: unknown): void => {
    if (Array.isArray(o)) return o.forEach(voir);
    if (!o || typeof o !== 'object') return;
    const n = o as { type?: string; genre?: string; id?: string; saisie?: { sorte?: string } };
    if (n.type === 'element' && n.genre === 'champ' && n.saisie?.sorte === 'motDePasse' && n.id) ids.add(n.id);
    Object.values(o).forEach(voir);
  };
  voir(vue);
  return ids;
}

/** Vrai si cet événement lit un mot de passe tapé : il se cache alors de nouveau, comme à l'envoi d'un formulaire du web. */
export function litUnSecret(gestionnaire: Gestionnaire, secrets: ReadonlySet<string>): boolean {
  if (secrets.size === 0) return false;
  let lu = false;
  const voir = (o: unknown): void => {
    if (lu || !o || typeof o !== 'object') return;
    if ((o as { type?: string }).type === 'champ' && secrets.has((o as { id: string }).id)) lu = true;
    else Object.values(o).forEach(voir);
  };
  voir(gestionnaire.actions);
  return lu;
}
