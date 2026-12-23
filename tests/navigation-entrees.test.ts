import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { entreesDuMenu } from '../src/cibles/commun/entrees.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';

/**
 * Sur iPhone, chaque toucher de la barre du bas empilait une page : la pile grandissait, et une flèche de retour apparaissait sur
 * Problèmes, Santé, Assistant… Un lien sans argument vers une « entrée » (une page où mène une navigation présente sur plusieurs pages)
 * remplace maintenant la page ouverte ; un lien vers le détail d'un élément empile toujours.
 */
const SOURCE = programme(
  'composant "Barre" :', '>bloc avec style "navigation" :', '>>lien "Accueil" vers "accueil"', '>>lien "Problèmes" vers "problemes"', '>>lien "Santé" vers "sante"', '',
  'page "accueil" :', '>titre "Accueil"', '>Barre', '>lien "Le problème 3" vers "problemes" avec id "3"', '>lien "Aide" vers "aide"', '',
  'page "problemes" avec filtre id :', '>titre "Problèmes"', '>Barre', '',
  'page "sante" :', '>titre "Santé"', '>Barre', '',
  'page "aide" :', '>titre "Aide"');
const r = compiler(SOURCE);
const options = { nom: 'Essai', source: 'a.humalis' };
const tout = (fichiers: Map<string, unknown>, motif: RegExp) => [...fichiers].filter(([n]) => motif.test(n)).map(([, c]) => String(c)).join('\n');

describe('les entrées de la navigation commune remplacent la page ouverte', () => {
  it('compile', () => expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]));
  it('les entrées : celles d’un composant appelé par plusieurs pages, pas une page où seul le contenu d’une page mène', () => {
    expect([...entreesDuMenu(r.application!)].sort()).toEqual(['accueil', 'problemes', 'sante']);
  });
  it('Apple : la barre repart de l’entrée, le détail empile, et une entrée seule sur la pile n’a pas de bouton retour', () => {
    const f = genererProjetApple(r.application as never, options).fichiers;
    const swift = tout(f, /\.swift$/);
    expect(swift).toContain('Routeur.commun.allerAuMenu(.problemes())');
    expect(swift).toContain('Routeur.commun.allerAuMenu(.sante)');
    expect(swift).toMatch(/Routeur\.commun\.aller\(\.problemes\(id: "3"\)\)/);
    expect(swift).toContain('Routeur.commun.aller(.aide)');
    expect(swift).toContain('entreeOuverte = route');
    expect(swift).toContain('(routeur.chemin == [route] && routeur.entreeOuverte == route)');
  });
  it('Android : la barre repart de la première page, le détail empile', () => {
    const kt = tout(genererProjetAndroid(r.application as never, options).fichiers, /\.kt$/);
    expect(kt).toContain('fun allerAuMenu(navDuGeste: NavHostController, route: String) {\n    val nav = aLEcran(navDuGeste)\n    if (surPlace(nav.currentBackStackEntry, route)) return\n    nav.navigate(route) { popUpTo(nav.graph.startDestinationId); launchSingleTop = true }');
    expect(kt).toMatch(/allerAuMenu\(nav, "sante"\)/);
    expect(kt).toMatch(/allerVers\(nav, "problemes\?id=\$\{[^}]*\}"\)|allerVers\(nav, "problemes\?id=3"\)/);
    expect(kt).toMatch(/allerVers\(nav, "aide"\)/);
  });
});
