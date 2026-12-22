/** Ce que le texte d'une dictée doit donner, le même dans chaque langage : ce que le moteur entend, et ce que la personne tape. */
export type Pas = { tape: string } | { dit: string; sure?: true };
export const CAS_DU_TEXTE: { nom: string; depart: string; pas: Pas[]; attendu: string }[] = [
  { nom: 'vide', depart: '', pas: [{ dit: 'bonjour' }, { dit: 'bonjour je' }, { dit: 'bonjour, je viens', sure: true }], attendu: 'Bonjour, je viens' },
  { nom: 'après un texte', depart: 'Chère Léa,', pas: [{ dit: 'merci' }, { dit: 'merci beaucoup', sure: true }], attendu: 'Chère Léa, merci beaucoup' },
  { nom: 'deux phrases, la ponctuation collée', depart: '', pas: [{ dit: 'Bonjour', sure: true }, { dit: 'nous' }, { dit: '. Nous serons quatre', sure: true }], attendu: 'Bonjour. Nous serons quatre' },
  { nom: 'une espace déjà là, une nouvelle ligne', depart: 'Notes :\n', pas: [{ dit: 'acheter du pain', sure: true }], attendu: 'Notes :\nacheter du pain' },
  { nom: 'la personne tape au milieu', depart: '', pas: [{ dit: 'je viens' }, { tape: 'Je viens (sûr)' }, { dit: 'je viens demain' }, { dit: 'je viens demain soir', sure: true }, { dit: 'merci', sure: true }], attendu: 'Je viens (sûr) demain soir merci' },
  { nom: 'le champ vidé (message envoyé)', depart: '', pas: [{ dit: 'premier message' }, { tape: '' }, { dit: 'premier message' }, { dit: 'premier message', sure: true }, { dit: 'second', sure: true }], attendu: 'Second' },
  { nom: 'rien entendu', depart: 'déjà', pas: [{ dit: '' }, { dit: '  ', sure: true }], attendu: 'déjà' },
];
