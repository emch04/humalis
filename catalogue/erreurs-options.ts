/**
 * Les messages des options de la ligne de commande (1er décembre 2026) : « option sortie (texte) = "…" : "…" » au début
 * d'un « programme : ». Rangés à part et ajoutés au catalogue (`erreurs.ts`).
 */
import type { EntreeErreur, GroupeErreur } from './erreurs';

const e = (id: string, groupe: GroupeErreur, titre: string, explication: string, correction: string, fautif: string, corrige: string, motif: string, options: { sites?: number; atteignable?: boolean } = {}): EntreeErreur => ({
  id, groupe, titre, explication, correction, fautif, corrige, motif, gravite: 'erreur', sites: options.sites ?? 1, atteignable: options.atteignable ?? true,
});

const programme = (lignes: string[]) => ['programme :', ...lignes.map((l) => `    ${l}`)].join('\n');

export const ENTREES_ERREURS_OPTIONS: EntreeErreur[] = [
  e('option-valeur-defaut-ecrite', 'grammaire', 'Une valeur par défaut qui n\'est pas écrite telle quelle',
    'La valeur par défaut d\'une option s\'écrit telle quelle : un texte entre guillemets, un nombre, vrai ou faux.',
    'Écrivez la valeur elle-même, sans calcul.',
    programme(['option fois (nombre) = deux : "x"', 'afficher fois']), programme(['option fois (nombre) = 2 : "x"', 'afficher fois']),
    's’écrit telle quelle'),
  e('option-aide', 'grammaire', 'Une option sans son aide',
    'Chaque option dit ce qu\'elle fait, après deux-points et entre guillemets : c\'est le texte que « --aide » affiche.',
    'Ajoutez « : "ce qu\'elle fait" ».',
    programme(['option fois (nombre) = 2', 'afficher fois']), programme(['option fois (nombre) = 2 : "le nombre de passages"', 'afficher fois']),
    'deux-points puis l’aide de l’option', { sites: 0 }),
  e('option-type', 'sens', 'Un type d\'option qui ne se lit pas sur la ligne de commande',
    'Une option reçoit un mot de la ligne de commande : un texte, un nombre, un nombre entier ou un booléen.',
    'Choisissez l\'un de ces types, ou lisez la suite de la ligne dans « arguments ».',
    programme(['option noms (liste de textes) : "x"', 'afficher 1']), programme(['option nom (texte) = "x" : "x"', 'afficher nom']),
    'une option est un texte, un nombre, un nombre entier ou un booléen'),
  e('option-defaut-type', 'sens', 'Une valeur par défaut du mauvais type',
    'La valeur par défaut d\'une option est du type de l\'option.',
    'Donnez une valeur du bon type.',
    programme(['option fois (nombre) = "trois" : "x"', 'afficher fois']), programme(['option fois (nombre) = 3 : "x"', 'afficher fois']),
    'la valeur par défaut de « fois »'),
  e('option-tardive', 'sens', 'Une option écrite après d\'autres lignes',
    'Les options se lisent avant tout le reste : elles s\'écrivent au début du programme.',
    'Remontez la ligne « option … » en haut du bloc « programme : ».',
    programme(['afficher 1', 'option nom (texte) = "x" : "x"']), programme(['option nom (texte) = "x" : "x"', 'afficher nom']),
    'une option s’écrit au début du programme'),
  e('option-deux-fois', 'sens', 'Une option écrite deux fois',
    'Chaque option a son nom.',
    'Retirez l\'une des deux, ou renommez-la.',
    programme(['option nom (texte) = "x" : "x"', 'option nom (texte) = "y" : "y"', 'afficher nom']), programme(['option nom (texte) = "x" : "x"', 'afficher nom']),
    'est déjà écrite plus haut'),
  e('option-aide-reservee', 'sens', 'Une option nommée « aide »',
    '« --aide » est l\'option qui affiche l\'aide : elle existe toujours.',
    'Donnez un autre nom à votre option.',
    programme(['option aide (booleen) : "x"', 'afficher 1']), programme(['option detail (booleen) : "x"', 'afficher detail']),
    'est déjà l’option qui affiche l’aide'),
];
