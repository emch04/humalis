/**
 * « bouton icone ("soleil" si theme est sombre sinon "lune") » : l'icône au choix d'un même bouton. La RI la garde
 * comme une valeur au choix dont les feuilles sont des noms d'icônes, tous vérifiés et embarqués à la compilation.
 * Chaque cible écrit le choix avec ses conditions et son propre dessin d'icône : le bouton reste le même, seul son
 * dessin change, si bien que le focus du clavier et le lecteur d'écran gardent leur place.
 */
import type { Test, Valeur } from '../../ri/types.js';
import { chercherIcone } from '../../vocabulaire/icones.js';

/** Le nom français, canonique, d'une feuille du choix (« lune »), ou undefined si ce n'est pas un nom écrit. */
function nomDe(valeur: Valeur): string | undefined {
  if (valeur.type !== 'texte' || !valeur.parties.every((p) => 'texte' in p)) return undefined;
  const ecrit = valeur.parties.map((p) => ('texte' in p ? p.texte : '')).join('');
  return chercherIcone(ecrit)?.nom ?? ecrit;
}

/** Toutes les icônes du choix, dans l'ordre où elles sont écrites. */
export function iconesDuChoix(valeur: Valeur): string[] {
  if (valeur.type === 'choix') return [...iconesDuChoix(valeur.alors), ...iconesDuChoix(valeur.sinon)];
  const nom = nomDe(valeur);
  return nom === undefined ? [] : [nom];
}

/**
 * Le code du choix dans une cible : `condition` écrit un test, `feuille` le dessin d'une icône (par son nom français),
 * `ternaire` assemble « si … alors … sinon … » à la façon du langage (`c ? a : b`, `if (c) a else b`).
 */
export function codeDuChoix(
  valeur: Valeur,
  condition: (test: Test) => string,
  feuille: (nom: string) => string,
  ternaire: (test: string, alors: string, sinon: string) => string = (c, a, b) => `((${c}) ? ${a} : ${b})`,
): string {
  if (valeur.type === 'choix') return ternaire(condition(valeur.test), codeDuChoix(valeur.alors, condition, feuille, ternaire), codeDuChoix(valeur.sinon, condition, feuille, ternaire));
  return feuille(nomDe(valeur) ?? 'aide');
}

/** Le nom de Lucide d'une icône (pour le web) ; « circle-help » si elle est inconnue. */
export const lucideDe = (nom: string): string => chercherIcone(nom)?.lucide ?? 'circle-help';
