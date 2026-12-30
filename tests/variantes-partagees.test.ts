import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { VARIANTES_CS } from '../src/cibles/windows/styles-par-numero.js';
import { VARIANTES_KOTLIN } from '../src/cibles/android/projet.js';
import { compiler } from '../src/compilateur.js';
import { partagerLesVariantes } from '../src/cibles/commun/variantes-partagees.js';
import { VARIANTES_SWIFT } from '../src/cibles/apple/styles-par-numero.js';

/** Les copies d'un composant qui ne diffèrent que par leurs styles n'en font plus qu'une, qui reçoit le numéro de sa variante. */
const vue = (nom: string, corps: string, avant = '') => `import SwiftUI\n\nstruct ${nom}: View {\n${avant}  var body: some View {\n${corps}\n  }\n}\n`;
const partager = (f: Record<string, string>) => {
  const entree = new Map(Object.entries(f).map(([n, c]) => [`App/${n.startsWith('Page') ? 'Pages' : 'Composants'}/${n}.swift`, c]));
  const r = partagerLesVariantes(entree, VARIANTES_SWIFT);
  const lire = (n: string) => { const c = [...entree.keys()].find((k) => k.endsWith(`/${n}.swift`))!; return r.retires.includes(c) ? undefined : r.fichiers.get(c) ?? entree.get(c)!; };
  return { ...r, lire };
};

describe('les variantes d’un composant dessiné', () => {
  it('même structure : une seule copie, et chaque style qui change se lit dans un jeu', () => {
    const { lire, jeux } = partager({
      ComposantCarteDessin1: vue('ComposantCarteDessin1', '    EtatVueHumalis { etat_3 in Boite(etat_3.survol ? StylesDessines.s1 : StylesDessines.v4) { Texte(StylesDessines.s9) } }', '  let titre: String\n'),
      ComposantCarteDessin2: vue('ComposantCarteDessin2', '    EtatVueHumalis { etat_7 in Boite(etat_7.survol ? StylesDessines.s2 : StylesDessines.s5) { Texte(StylesDessines.s9) } }', '  let titre: String\n'),
      PageAccueil: vue('PageAccueil', '    ComposantCarteDessin1(titre: "a")\n    ComposantCarteDessin2(titre: "b")'),
    });
    expect(lire('ComposantCarteDessin2')).toBeUndefined();
    expect(lire('ComposantCarteDessin1')).toContain('struct ComposantCarteDessin1: View {\n  let variante: Int\n  let titre: String\n');
    expect(lire('ComposantCarteDessin1')).toContain('Boite(etat_3.survol ? StylesDessines.j(0, variante) : StylesDessines.j(1, variante)) { Texte(StylesDessines.s9) }');
    expect(jeux).toEqual([['s1', 's2'], ['v4', 's5']]);
    expect(lire('PageAccueil')).toContain('ComposantCarteDessin1(variante: 0, titre: "a")\n    ComposantCarteDessin1(variante: 1, titre: "b")');
  });

  it('un composant qui en pose un autre : les deux se partagent, et la variante du second suit celle du premier', () => {
    const { lire, retires } = partager({
      ComposantBasDessin1: vue('ComposantBasDessin1', '    Boite(StylesDessines.s1)'),
      ComposantBasDessin2: vue('ComposantBasDessin2', '    Boite(StylesDessines.s2)'),
      ComposantHautDessin1: vue('ComposantHautDessin1', '    ComposantBasDessin2()'),
      ComposantHautDessin2: vue('ComposantHautDessin2', '    ComposantBasDessin1()'),
      PageAccueil: vue('PageAccueil', '    ComposantHautDessin2()'),
    });
    expect(retires).toHaveLength(2);
    expect(lire('ComposantHautDessin1')).toContain('ComposantBasDessin1(variante: [1, 0][variante])');
    expect(lire('PageAccueil')).toContain('ComposantHautDessin1(variante: 1)');
  });

  it('une structure différente, un appel à une copie différente ou un nom cité comme un type : rien ne se mélange', () => {
    const { retires, fichiers } = partager({
      ComposantADessin1: vue('ComposantADessin1', '    Boite(StylesDessines.s1)'),
      ComposantADessin2: vue('ComposantADessin2', '    Boite(StylesDessines.s1) { Texte("de plus") }'),
      ComposantBDessin1: vue('ComposantBDessin1', '    ComposantADessin1()'),
      ComposantBDessin2: vue('ComposantBDessin2', '    ComposantADessin2()'),
      ComposantCDessin1: vue('ComposantCDessin1', '    Boite(StylesDessines.s1)'),
      ComposantCDessin2: vue('ComposantCDessin2', '    Boite(StylesDessines.s2)'),
      PageAccueil: vue('PageAccueil', '    Montrer(ComposantCDessin2.self)\n    ComposantCDessin1()'),
    });
    expect(retires).toEqual([]);
    expect(fichiers.size).toBe(0);
  });
});

// Les noms que chaque cible donne aux états d'une vue changent avec elle : seul le vrai code produit dit si deux copies se reconnaissent encore.
describe.each([['Apple', genererProjetApple, VARIANTES_SWIFT], ['Android', genererProjetAndroid, VARIANTES_KOTLIN], ['Windows', genererProjetWindows, VARIANTES_CS]] as const)('le vrai code produit pour %s', (_nom, generer, ecriture) => {
  it('un composant posé dans trois blocs de couleurs différentes ne garde qu’une copie, survol, appui, contour, saisie et animation compris', () => {
    const css = `${['a', 'b', 'c'].map((c, i) => `.${c} .carte{color:#11111${i}}.${c} button{background:#2222${i}0}`).join('')}button:hover{opacity:.9}button:active{opacity:.7}button:focus-visible{outline:2px solid red}input:focus-visible{border-color:red}.rond{animation:tourne 1s infinite}@keyframes tourne{to{transform:rotate(90deg)}}`;
    const { application } = compiler(`utiliser style "./e.css"\n\ncomposant "Carte" :\n    variable n = 0\n    bloc avec style "carte" :\n        bouton "Plus"\n        champ "Ville"\n        bloc avec style "rond" :\n            texte "{n}"\n    quand l'utilisateur clique sur "Plus" :\n        changer n par n + 1\n\npage "accueil" dessinee pour 1280 par 820 :\n${['a', 'b', 'c'].map((c) => `    bloc avec style "${c}" :\n        Carte\n`).join('')}`);
    const { fichiers } = (generer as (a: unknown, o: unknown) => { fichiers: Map<string, unknown> })(application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', css]]) });
    const code = new Map([...fichiers].filter((e): e is [string, string] => typeof e[1] === 'string' && /\.(swift|kt|cs)$/.test(e[0]))
      // Android finit d'écrire chaque style « s(12) » après le partage, qui lit « s12 ».
      .map(([c, x]): [string, string] => [c, x.replace(/\bStylesDessines\.([sv])\((\d+)\)/g, 'StylesDessines.$1$2')]));
    const copies = [...code.keys()].filter((c) => ecriture.fichier.test(c));
    expect(copies.length).toBe(3);
    expect(partagerLesVariantes(code, ecriture).retires).toHaveLength(2);
  });
});
