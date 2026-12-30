/**
 * « {accent "…"} » et « `code` » dans un texte dessiné : le mot reste dans sa phrase, entouré de deux signes que personne n'écrit
 * (zone privée d'Unicode). Une traduction ou une valeur ne change donc rien au chemin du texte ; le moteur de dessin les retire et
 * donne au mot le style de « .humalis-accent » ou de « .humalis-code-ligne ».
 */
import type { NoeudVue, PartiesTexte } from '../../ri/types.js';

type Element = Extract<NoeudVue, { type: 'element' }>;
export const DEBUT_ACCENT = '\uE010', DEBUT_CODE = '\uE011', FIN_MARQUE = '\uE012';

const marque = (parties: PartiesTexte): boolean => parties.some((p) => 'texte' in p && (p.accent || p.code));
const marquer = (parties: PartiesTexte): PartiesTexte => parties.map((p) => ('texte' in p && (p.accent || p.code) ? { texte: `${p.accent ? DEBUT_ACCENT : DEBUT_CODE}${p.texte}${FIN_MARQUE}` } : p));

/** Vrai si ce texte met un mot en valeur, dans l'une de ses langues. */
export function aDesMarques(n: Element): boolean {
  return ['texte', 'titre', 'soustitre'].includes(n.genre) && !n.miseEnForme && n.contenu.type === 'texte' && (marque(n.contenu.parties) || (n.contenu.versions?.some((v) => marque(v.parties)) ?? false));
}

/** Le même élément, ses mots mis en valeur entourés de leurs signes. */
export function avecMarques(n: Element): Element {
  if (n.contenu.type !== 'texte') return n;
  return { ...n, contenu: { ...n.contenu, parties: marquer(n.contenu.parties), ...(n.contenu.versions ? { versions: n.contenu.versions.map((v) => ({ ...v, parties: marquer(v.parties) })) } : {}) } };
}
