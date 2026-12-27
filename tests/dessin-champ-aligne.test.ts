import { expect, it } from 'vitest';
import { CssExact } from '../src/cibles/commun/css-exact.js';
import { compiler } from '../src/compilateur.js';

// Dans un navigateur, la saisie d'un champ n'hérite pas de « text-align » : elle part du début, même dans un bloc centré.
it.each(['android', 'windows', undefined] as const)('un champ dans un bloc centré écrit depuis le début (%s)', (cible) => {
  const { application } = compiler('utiliser style "./e.css"\n\npage "accueil" dessinee pour 390 par 800 :\n    titre "A"\n    bloc avec style "milieu" :\n        texte "Au milieu"\n        champ "Écrire"\n');
  const lire = (css: string) => {
    const exact = new CssExact([{ css }], new Set());
    exact.resoudre(application!.ecrans[0]!.vue as never, { largeur: 390, hauteur: 800 }, 'page', cible as never);
    return exact.table.map((t) => JSON.parse(t.json) as { ta?: string; t?: number }).filter((s) => s.t === 21);
  };

  expect(lire('.milieu{text-align:center} .milieu input{font-size:21px}').map((s) => s.ta ?? 's')).toEqual(['s']);
  expect(lire('.milieu{text-align:center} .milieu input{font-size:21px;text-align:right}').map((s) => s.ta)).toEqual(['e']);
});
