/**
 * « \n » et « \t » écrits dans un texte. Rangés à part et ajoutés à la fin du catalogue (`erreurs.ts`). Aucun message
 * n'est écrit ici : le site affiche celui que produit le compilateur.
 */
import type { EntreeErreur, GroupeErreur } from './erreurs';

const e = (
  id: string,
  groupe: GroupeErreur,
  titre: string,
  explication: string,
  correction: string,
  fautif: string,
  corrige: string,
  motif: string,
  options: { gravite?: 'erreur' | 'avertissement'; sites?: number; atteignable?: boolean } = {},
): EntreeErreur => ({
  id, groupe, titre, explication, correction, fautif, corrige, motif,
  gravite: options.gravite ?? (groupe === 'avertissement' ? 'avertissement' : 'erreur'),
  sites: options.sites ?? 1,
  atteignable: options.atteignable ?? true,
});

const page = (...lignes: string[]) => ['page "accueil" :', '    titre "Accueil"', ...lignes.map((l) => `    ${l}`)].join('\n');

export const ENTREES_ERREURS_BARRES: EntreeErreur[] = [
  e('barre-retour-ligne', 'avertissement', 'Un « \\n » écrit dans un texte',
    'Dans d’autres langages, « \\n » passe à la ligne. Ici, ce sont deux caractères : le texte les montre tels quels, et « decouper … par "\\n" » ne coupe rien.',
    'Écris {saut de ligne} à la place.',
    page('variable saisie = "un"', 'calcul lignes = decouper saisie par "\\n"', 'texte "{nombre de lignes}"'),
    page('variable saisie = "un"', 'calcul lignes = decouper saisie par "{saut de ligne}"', 'texte "{nombre de lignes}"'),
    'écrivez {saut de ligne}'),
  e('barre-tabulation', 'avertissement', 'Un « \\t » écrit dans un texte',
    'Dans d’autres langages, « \\t » écrit une tabulation. Ici, ce sont deux caractères, montrés tels quels.',
    'Tape une vraie tabulation entre les guillemets, avec la touche Tab.',
    page('texte "Nom\\tPrix"'),
    page('texte "Nom\tPrix"'),
    'avec la touche Tab'),
];
