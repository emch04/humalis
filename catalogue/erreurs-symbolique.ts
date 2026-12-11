import type { EntreeErreur } from './erreurs';

const prog = (...lignes: string[]) => ['programme :', ...lignes.map((l) => '    ' + l)].join('\n');

const OK_SYM = prog(
  'symbole x',
  'variable f = puissance de x par 2 + 1',
  'afficher f',
);

const OK_LIRE = prog(
  'variable f = lire formule "x^3 - 3*x + 1"',
  'afficher f',
);

function entree(
  id: string,
  groupe: EntreeErreur['groupe'],
  titre: string,
  explication: string,
  correction: string,
  fautif: string,
  corrige: string,
  motif: string,
  options: { sites?: number; atteignable?: boolean } = {},
): EntreeErreur {
  return {
    id: 'symbolique-' + id,
    groupe,
    titre,
    explication,
    correction,
    fautif,
    corrige,
    motif,
    gravite: 'erreur',
    sites: options.sites ?? 1,
    atteignable: options.atteignable ?? true,
  };
}

export const ENTREES_ERREURS_SYMBOLIQUE: readonly EntreeErreur[] = [
  // ─── Grammaire (src/parser/symbolique.ts : 3 sites) ───
  entree(
    'symbole-sans-nom',
    'grammaire',
    'Nommer au moins une inconnue après « symbole »',
    'La déclaration « symbole » crée une ou plusieurs inconnues mathématiques : elle doit être suivie d’au moins un nom.',
    'Écrivez un ou plusieurs noms séparés par des virgules : « symbole x » ou « symbole x, y, t ».',
    prog('symbole', 'afficher "ok"'),
    OK_SYM,
    '« symbole » attend au moins un nom',
  ),
  entree(
    'lire-formule-sans-texte',
    'grammaire',
    'Donner un texte à « lire formule »',
    '« lire formule » analyse une expression mathématique écrite sous forme de texte.',
    'Écrivez un texte entre guillemets ou une variable de texte après « lire formule ».',
    prog('variable f = lire formule'),
    OK_LIRE,
    '« lire formule » attend un texte contenant une expression',
  ),
  entree(
    'en-latex-sans-formule',
    'grammaire',
    'Donner une formule à « en latex de »',
    '« en latex de » convertit une formule symbolique en texte LaTeX.',
    'Indiquez la formule après « en latex de », par exemple « en latex de f ».',
    prog('symbole x', 'variable s = en latex de'),
    prog('symbole x', 'variable s = en latex de x', 'afficher s'),
    '« en latex de » attend une formule',
  ),

  // ─── Sens (src/analyse/symbolique.ts : 4 sites + src/analyse/analyse.ts : 3 sites) ───
  entree(
    'symbole-doublon-ligne',
    'sens',
    'Ne pas répéter le même symbole sur une ligne',
    'Un même nom d’inconnue apparaît deux fois dans la même ligne « symbole … ».',
    'Ne citez chaque nom de symbole qu’une seule fois.',
    prog('symbole x, x', 'afficher x'),
    prog('symbole x, y', 'afficher x'),
    'est écrit deux fois dans la même ligne « symbole »',
  ),
  entree(
    'lire-formule-attend-texte',
    'sens',
    'Passer un texte à « lire formule »',
    '« lire formule » attend une chaîne de caractères (par exemple "x^2 + 1"), pas un nombre ni une liste.',
    'Mettez la formule entre guillemets ou passez une variable de type texte.',
    prog('variable f = lire formule 42', 'afficher f'),
    OK_LIRE,
    '« lire formule » attend un texte',
  ),
  entree(
    'lire-formule-syntaxe',
    'sens',
    'Corriger la syntaxe de la formule dans « lire formule »',
    'Le texte écrit dans « lire formule » n’est pas une expression mathématique valide (parenthèse manquante, opérateur invalide, fonction inconnue ou dépassement de plafond).',
    'Vérifiez les parenthèses, utilisez « * » pour multiplier et « ^ » pour les puissances.',
    prog('variable f = lire formule "x^2 + (3*x"', 'afficher f'),
    OK_LIRE,
    'dans « lire formule »',
  ),
  entree(
    'en-latex-attend-formule',
    'sens',
    'Passer une formule à « en latex de »',
    '« en latex de » met en forme une formule mathématique (ou un nombre), pas un texte ni un booléen.',
    'Passez une variable de type formule (ou une expression contenant un symbole).',
    prog('variable s = en latex de "bonjour"', 'afficher s'),
    prog('symbole x', 'variable s = en latex de (x + 1)', 'afficher s'),
    '« en latex de » attend une formule',
  ),
  entree(
    'puissance-type-invalide',
    'sens',
    'Élever une formule à une puissance valide',
    '« puissance de … par … » sur une formule attend une formule ou un nombre pour la base et l’exposant.',
    'Remplacez l’argument texte ou booléen par un nombre ou une formule.',
    prog('symbole x', 'variable f = puissance de x par "deux"', 'afficher f'),
    OK_SYM,
    '« puissance de » sur une formule attend une formule ou un nombre',
  ),
  entree(
    'calcul-melange-type',
    'sens',
    'Ne combiner une formule qu’avec des formules ou des nombres',
    'Les opérateurs +, -, *, / sur une formule n’acceptent que des formules ou des nombres, jamais du texte ni des booléens.',
    'Pour afficher une formule dans un texte, écrivez par exemple : "f(x) = {f}".',
    prog('symbole x', 'variable f = x + "abc"', 'afficher f'),
    prog('symbole x', 'afficher "f = {x}"'),
    'impossible de combiner une formule et',
  ),
  entree(
    'division-par-zero',
    'sens',
    'Ne pas diviser une formule par zéro',
    'Une division exacte par 0 n’est pas définie dans une formule.',
    'Remplacez le dénominateur par une valeur non nulle.',
    prog('symbole x', 'variable f = x / 0', 'afficher f'),
    prog('symbole x', 'variable f = x / 2', 'afficher f'),
    'division par zéro dans une formule',
  ),
];
