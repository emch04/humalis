/** Messages de la valeur au choix dans les pages et de l'icône au choix d'un bouton (21 décembre 2026). */
import type { EntreeErreur } from './erreurs';

const page = (lignes: string) => `page "lecteur" :\n    variable lecture = faux\n    titre "Lecteur"\n${lignes}`;

const entree = (id: string, titre: string, fautif: string, corrige: string, motif: string, groupe: EntreeErreur['groupe'] = 'sens'): EntreeErreur => ({
  id, groupe, titre, explication: titre, correction: 'Corrige la ligne indiquée selon la phrase complète du guide (« La valeur au choix »).', fautif, corrige, motif, gravite: 'erreur', sites: 1, atteignable: true,
});

export const ENTREES_ERREURS_VALEUR_AU_CHOIX: EntreeErreur[] = [
  // La lecture (src/parser/parser.ts).
  entree('choix-sans-sinon', 'Une valeur au choix sans l’autre valeur', page('    calcul etat = "Lecture" si lecture\n    texte "{etat}"\n'), page('    calcul etat = "Lecture" si lecture sinon "Pause"\n    texte "{etat}"\n'), 'une valeur au choix dit aussi l’autre valeur', 'grammaire'),
  entree('choix-sans-parentheses', 'Un choix sans parenthèses dans une ligne d’élément', page('    texte "Lecture" si lecture sinon "Pause"\n'), page('    texte ("Lecture" si lecture sinon "Pause")\n'), 'mettez le choix entre parenthèses', 'grammaire'),
  entree('icone-variable', 'Une icône prise dans une variable', page('    variable ic = "lune"\n    bouton icone ic avec nom "Thème"\n'), page('    bouton icone ("pause" si lecture sinon "lecture_media") avec nom "Lecture"\n'), 'une icône s’écrit par son nom', 'grammaire'),
  // Le sens (src/analyse/analyse.ts).
  entree('choix-deux-types', 'Les deux valeurs d’un choix de types différents', page('    texte ("Lecture" si lecture sinon 3)\n'), page('    texte ("Lecture" si lecture sinon "Pause")\n'), 'les deux valeurs d’un choix ont le même type'),
];
