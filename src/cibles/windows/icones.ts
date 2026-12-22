import { estIconeDuProjet, chercherIcone } from '../../vocabulaire/icones.js';
import type { Application, NoeudVue, Valeur } from '../../ri/types.js';
import { iconesDuChoix } from '../commun/icone-choix.js';
import { FORMES_LUCIDE } from '../icones-donnees.js';
import { INTERFACE_CS } from './bibliotheque/interface.js';

/** Les noms que la police d'icônes de Windows sait écrire. */
const GLYPHES = new Set([...INTERFACE_CS.slice(INTERFACE_CS.indexOf('glyphes = new()'), INTERFACE_CS.indexOf('public static string Glyphe(')).matchAll(/\["([^"]+)"\] = /g)].map((m) => m[1]!));

/** Le nom écrit après « icone » : le contenu de l'élément. */
export function nomDeLIcone(n: Extract<NoeudVue, { type: 'widget' }>): string | undefined {
  const c = n.contenu;
  return c.type === 'texte' && c.parties.every((p) => 'texte' in p) ? c.parties.map((p) => ('texte' in p ? p.texte : '')).join('') || undefined : undefined;
}

/** Toutes les icônes qu'une application montre : dans ses pages, ses menus, ses onglets et ses formes. */
function iconesEmployees(valeur: unknown, noms = new Set<string>()): Set<string> {
  if (Array.isArray(valeur)) for (const v of valeur) iconesEmployees(v, noms);
  else if (valeur && typeof valeur === 'object') {
    const widget = valeur as { type?: string; genre?: string };
    if (widget.type === 'widget' && widget.genre === 'icone') {
      const nom = nomDeLIcone(valeur as Extract<NoeudVue, { type: 'widget' }>);
      if (nom) noms.add(nom);
    }
    for (const [cle, v] of Object.entries(valeur)) {
      if (cle === 'icone' && typeof v === 'string') noms.add(v);
      else if (cle === 'iconeValeur' && v) for (const nom of iconesDuChoix(v as Valeur)) noms.add(nom);
      else iconesEmployees(v, noms);
    }
  }
  return noms;
}

/**
 * Les icônes à dessiner : celles du projet (« utiliser icones »), qui passent devant celles de Windows, et celles du
 * catalogue que la police n'a pas. Nom → intérieur du SVG. `toutes` : aussi celles de la police, pour une page dessinée, qui a
 * les mêmes icônes que le site.
 */
export function iconesADessiner(application: Application, toutes = false): [string, string][] {
  return [...iconesEmployees(application)].sort().flatMap((nom): [string, string][] => {
    if (!toutes && GLYPHES.has(nom) && !estIconeDuProjet(nom)) return [];
    const lucide = chercherIcone(nom)?.lucide;
    const forme = lucide ? FORMES_LUCIDE[lucide] : undefined;
    return forme ? [[nom, forme]] : [];
  });
}
