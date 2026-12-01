/**
 * Les messages des suites paresseuses (1er décembre 2026) : « rend suite de nombres », « produire n »,
 * « lignes du fichier "x" ». Rangés à part et ajoutés au catalogue (`erreurs.ts`).
 */
import type { EntreeErreur, GroupeErreur } from './erreurs';

const e = (id: string, groupe: GroupeErreur, titre: string, explication: string, correction: string, fautif: string, corrige: string, motif: string, options: { sites?: number; atteignable?: boolean } = {}): EntreeErreur => ({
  id, groupe, titre, explication, correction, fautif, corrige, motif, gravite: 'erreur', sites: options.sites ?? 1, atteignable: options.atteignable ?? true,
});

const programme = (avant: string[], lignes: string[]) => [...avant, ...(avant.length ? [''] : []), 'programme :', ...lignes.map((l) => `    ${l}`)].join('\n');

export const ENTREES_ERREURS_SUITES: EntreeErreur[] = [
  e('produire-hors-suite', 'sens', '« produire » hors d\'une fonction qui rend une suite',
    '« produire » donne la valeur suivante d\'une suite : il s\'écrit dans une fonction qui « rend suite de … ».',
    'Écrivez « rend suite de … » sur la fonction, ou « rendre » pour une seule valeur.',
    programme(['fonction f avec n (nombre) rend nombre :\n    produire n\n    rendre n'], ['afficher f(1)']),
    programme(['fonction f avec n (nombre) rend suite de nombres :\n    produire n'], ['pour chaque x dans f(1) :\n        afficher x']),
    '« produire » s’écrit dans une fonction qui « rend suite de … »'),
  e('produire-mauvais-type', 'sens', 'Une valeur produite du mauvais type',
    'Une suite garde un seul genre de valeur : celui qu\'annonce « rend suite de … ».',
    'Produisez une valeur du bon type, ou changez le type de la suite.',
    programme(['fonction f avec n (nombre) rend suite de nombres :\n    produire "x"'], ['pour chaque x dans f(1) :\n        afficher x']),
    programme(['fonction f avec n (nombre) rend suite de nombres :\n    produire n'], ['pour chaque x dans f(1) :\n        afficher x']),
    'produit un texte'),
  e('suite-rendre', 'sens', '« rendre » dans une fonction qui rend une suite',
    'Une fonction qui rend une suite donne chaque valeur avec « produire », et s\'arrête à sa dernière ligne.',
    'Remplacez « rendre » par « produire ».',
    programme(['fonction f avec n (nombre) rend suite de nombres :\n    produire n\n    rendre n'], ['pour chaque x dans f(1) :\n        afficher x']),
    programme(['fonction f avec n (nombre) rend suite de nombres :\n    produire n'], ['pour chaque x dans f(1) :\n        afficher x']),
    'une fonction qui rend une suite'),
];
