/** « .fil:not(:has(textarea:placeholder-shown)) .aide » : le champ est dans un autre composant, sa saisie ne s'y lit pas ; il compte comme vide, comme au départ. */
import { expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';

const composant = (nom: string, corps: string) => `composant "${nom}" :\n    variable tour = 1\n${corps}\n    bouton "Suite ${nom}"\n    quand l'utilisateur clique sur "Suite ${nom}" :\n        changer tour par tour + 1\n`;
const { application, diagnostics } = compiler(`utiliser style "./c.css"\n\n${composant('Saisie', '    champ texte long "Message"')}\n${composant('Aide', '    bloc avec style "aide" :\n        texte "Une aide"')}\npage "accueil" en pleine fenetre dessinee pour 1440 par 900 :\n    bloc avec style "fil" :\n        Aide\n        Saisie\n`);
const produire = (g: unknown, css: string, quels = /Aide\w*\.(swift|kt|cs)$|DESSIN-SUR/) => [...(g as (...a: unknown[]) => { fichiers: Map<string, unknown> })(application, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./c.css', css]]) }).fichiers].filter(([c]) => quels.test(c)).map(([, t]) => String(t)).join('\n');

it('le bloc d’un autre composant suit le champ vide', () => {
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  for (const g of [genererProjetApple, genererProjetAndroid, genererProjetWindows]) {
    const montre = produire(g, '.fil:not(:has(textarea:placeholder-shown)) .aide { display:none; }');
    expect(montre).toContain('Une aide');
    expect(montre).not.toMatch(/\(true \?|if \(true\)/);
    expect(montre).toMatch(/il compte comme vide/);
  }
  // La règle contraire : le bloc est caché, comme au départ dans un navigateur.
  const cache = produire(genererProjetApple, '.fil:has(textarea:placeholder-shown) .aide { display:none; }', /./);
  const style = /BoiteHumalis\((?:varianteHumalis\()?StylesDessines\.(s\d+)[^\n]*\n(?:[^\n]*\n){1,2}\s*Text\(verbatim: "Une aide"\)/.exec(cache.replace(/BoiteHumalis\([^\n]*\n\s*Text\(verbatim: "Une aide"\)/, 'Text(verbatim: "Une aide")').replace('Text(verbatim: "Une aide")', '\nText(verbatim: "Une aide")'))?.[1];
  expect(cache).toMatch(new RegExp(`static let ${style} = StyleHumalis\\.lire\\(#"\\{"d":"none"`));
});
