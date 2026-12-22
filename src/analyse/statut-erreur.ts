/**
 * « si erreur.statut est 429 » dans « si erreur : » : le statut de la réponse refusée, ou rien quand il n'y a pas eu de réponse.
 * Les cibles le reçoivent comme « raison » : une variable du bloc, sous un nom que les programmes n'emploient pas.
 */
export const STATUT_DE_L_ERREUR = 'humalis_statut_erreur';

const DANS_UN_TEXTE = /(^|[^\p{L}\p{N}_.])erreur\.statut(?![\p{L}\p{N}_.])/gu;

/** Remplace « erreur.statut » dans ces instructions par sa variable ; vrai s'il y en avait. */
export function lireStatutDeLErreur(noeud: unknown, vus = new Set<unknown>()): boolean {
  if (!noeud || typeof noeud !== 'object' || vus.has(noeud)) return false;
  vus.add(noeud);
  let trouve = false;
  for (const [cle, valeur] of Object.entries(noeud)) {
    const v = valeur as { type?: string; objet?: { type?: string; nom?: string }; champ?: string; valeur?: unknown; ligne?: number } | null;
    if (v?.type === 'AccesChamp' && v.objet?.type === 'Reference' && v.objet.nom === 'erreur' && v.champ === 'statut') {
      (noeud as Record<string, unknown>)[cle] = { type: 'Reference', nom: STATUT_DE_L_ERREUR, ligne: v.ligne };
      trouve = true;
    } else if (v?.type === 'variable' && typeof v.valeur === 'string' && v.valeur.includes('erreur.statut')) {
      const ecrit = v.valeur.replace(DANS_UN_TEXTE, `$1${STATUT_DE_L_ERREUR}`);
      if (ecrit !== v.valeur) { v.valeur = ecrit; trouve = true; }
    } else if (lireStatutDeLErreur(valeur, vus)) trouve = true;
  }
  return trouve;
}

/** Ces actions lisent-elles « erreur.statut » ? Une cible n'écrit la variable que si elle sert. */
export const litLeStatut = (actions: unknown): boolean => JSON.stringify(actions ?? null).includes(`"${STATUT_DE_L_ERREUR}"`);
