/** Messages du sous-menu : un « deroulant » posé dans un « menu » (21 décembre 2026). */
import type { EntreeErreur } from './erreurs';

const menu = (lignes: string) => `page "p" :\n    menu :\n        lien "Accueil" vers "p"\n${lignes}    titre "P"\n`;
const bon = menu('        deroulant "Ressources" :\n            lien "Aide" vers "p"\n');

const entree = (id: string, titre: string, fautif: string, motif: string): EntreeErreur => ({
  id, groupe: 'sens', titre, explication: titre, correction: 'Corrige la ligne indiquée selon la phrase complète du guide (« Le fil d’Ariane et le menu »).', fautif, corrige: bon, motif, gravite: 'erreur', sites: 1, atteignable: true,
});

export const ENTREES_ERREURS_SOUS_MENU: EntreeErreur[] = [
  // src/analyse/analyse.ts (verifierSousMenus).
  entree('sous-menu-ouvert', '« avec ouvert » sur un sous-menu', menu('        deroulant "Ressources" avec ouvert :\n            lien "Aide" vers "p"\n'), 'un sous-menu s’ouvre au clic'),
  entree('sous-menu-deux-niveaux', 'Un sous-menu dans un sous-menu', menu('        deroulant "Ressources" :\n            lien "Aide" vers "p"\n            deroulant "Plus" :\n                lien "Blog" vers "p"\n'), 'un sous-menu ne s’ouvre pas dans un autre'),
  entree('sous-menu-autre-que-liens', 'Autre chose qu’un lien dans un sous-menu', menu('        deroulant "Ressources" :\n            texte "Bonjour"\n'), 'ne contient que des liens'),
  entree('sous-menu-vide', 'Un sous-menu sans lien', menu('        deroulant "Ressources" :\n'), 'n’a aucun lien'),
];
