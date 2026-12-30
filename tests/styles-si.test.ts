import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { programme } from './analyse/aide.js';

/** « avec style "choisi" si … » sur Android et Windows (Apple : apple-styles-si.test.ts). Avant, les deux refusaient le programme. */
const CSS = '.carte { padding: 8px; color: #111111; gap: 4px; } .choisi { background: #ff0000; color: #ffffff; font-size: 20px; gap: 10px; } .ici { opacity: 0.5; } .rien-du-tout { cursor: pointer; } .teinte0 { color: #100000; } .teinte1 { color: #200000; } .teinte2 { color: #300000; } .teinte3 { color: #400000; } .teinte4 { color: #500000; }';
const options = { nom: 'essai', source: 'essai.humalis', fichiersStyle: new Map([['theme.css', CSS]]) };
const page = (...lignes: string[]) => programme('utiliser style "theme.css"', '', 'page "accueil" :', '>variable nuit = faux', '>variable n = 1', '>titre "Accueil"', ...lignes, '>bouton "Lune"', '>quand l\'utilisateur clique sur "Lune" :', '>>changer nuit par non nuit');
const produire = (cible: typeof genererProjetAndroid | typeof genererProjetWindows | typeof genererProjetApple, source: string) => {
  const r = cible(compiler(source).application! as never, options as never);
  return { code: [...r.fichiers].filter(([n]) => /PageAccueil/.test(n)).map(([, c]) => c).join('\n'), erreurs: r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`) };
};
const android = (...l: string[]) => produire(genererProjetAndroid, page(...l));
const windows = (...l: string[]) => produire(genererProjetWindows, page(...l));

describe('« avec style … si … » sur Android', () => {
  it('le fond et la couleur suivent la condition, le reste du style ne change pas', () => {
    const { code, erreurs } = android('>texte "A" avec style "carte" et style "choisi" si nuit');
    expect(erreurs).toEqual([]);
    const ligne = code.split('\n').find((l) => l.includes('Text("A",'))!;
    expect(ligne).toMatch(/\.then\(if \(vrai\(nuit\)\) Modifier\.background\(Color\(0xFFFF0000\)\) else Modifier\)/);
    expect(ligne).toMatch(/color = \(if \(vrai\(nuit\)\) Color\(0xFFFFFFFF\) else Color\(0xFF111111\)\)/);
    expect(ligne).toMatch(/fontSize = \(if \(vrai\(nuit\)\) 20\.sp else TextUnit\.Unspecified\)/);
    expect(ligne.match(/\.padding\(start = 8\.dp/g)).toHaveLength(1);
  });
  it('un bouton, un bloc et son écart, deux conditions sur un même élément', () => {
    const { code, erreurs } = android('>bouton "B" avec style "choisi" si nuit', '>colonne avec style "carte" et style "choisi" si nuit :', '>>texte "C"', '>texte "D" avec style "choisi" si nuit et style "ici" si n est égal à 3');
    expect(erreurs).toEqual([]);
    expect(code).toMatch(/containerColor = \(if \(vrai\(nuit\)\) Color\(0xFFFF0000\) else Color\.Unspecified\)/);
    expect(code).toMatch(/espacement = \(if \(vrai\(nuit\)\) 10\.00 else 4\.00\)\.dp/);
    expect(code.split('\n').find((l) => l.includes('Text("D"'))!.match(/\(if \(|then\(if \(/g)!.length).toBeGreaterThan(2);
  });
  it('un style sans effet ne produit pas de choix', () => expect(android('>texte "A" avec style "rien-du-tout" si nuit').code).not.toMatch(/if \(vrai\(nuit\)\)/));
});

describe('« avec style … si … » sur Windows', () => {
  it('le style est posé de nouveau quand la condition change, sans refaire l’élément', () => {
    const { code, erreurs } = windows('>texte "A" avec style "carte" et style "choisi" si nuit et couleur bleu');
    expect(erreurs).toEqual([]);
    expect(code).toMatch(/UI\.StylerSelon\(UI\.Texte\(.*\), \(\) => new StyleHumalis\?\[\] \{ Styles\.Carte, V\.B\(nuit\.Lire\(\)\) \? Styles\.Choisi : null, new StyleHumalis \{ Couleur = Couleurs\.Bleu \} \}\)/);
  });
  it('un bouton, un champ, un bloc, deux conditions', () => {
    const { code, erreurs } = windows('>bouton "B" avec style "choisi" si nuit', '>champ "E" avec style "choisi" si nuit', '>ligne avec style "choisi" si nuit :', '>>texte "C"', '>texte "D" avec style "choisi" si nuit et style "ici" si n est égal à 3');
    expect(erreurs).toEqual([]);
    expect(code.match(/UI\.StylerSelon\(/g)).toHaveLength(4);
  });
});

it('au-delà de huit conditions libres, ou de quatre sur une même propriété : refusé avec la ligne, sur Apple et Android', () => {
  const conditions = (n: number, style: (i: number) => string) => `>texte "A" avec ${Array.from({ length: n }, (_, i) => `style "${style(i)}" si n est supérieur à ${i}`).join(' et ')}`;
  for (const cible of [genererProjetApple, genererProjetAndroid]) {
    expect(produire(cible, page(conditions(9, () => 'choisi'))).erreurs.join('\n')).toMatch(/^7 : .*huit conditions au plus sur un même élément/);
    // Cinq conditions qui changent la même couleur, chacune à sa façon : seize cas ne suffisent plus.
    expect(produire(cible, page(conditions(5, (i) => `teinte${i}`))).erreurs.join('\n')).toMatch(/^7 : .*quatre sur une même propriété/);
    expect(produire(cible, page(conditions(5, () => 'choisi'))).erreurs).toEqual([]);
  }
});

it('des conditions qui s’excluent (« n est égal à 1 », « n est égal à 2 »…) : autant qu’on veut, un choix chacune', () => {
  const sept = `>texte "A" avec style "ici" si nuit et ${[0, 1, 2, 3, 4, 5].map((i) => `style "choisi" si n est égal à ${i}`).join(' et ')}`;
  for (const cible of [genererProjetApple, genererProjetAndroid]) {
    const { code, erreurs } = produire(cible, page(sept));
    expect(erreurs).toEqual([]);
    for (const i of [0, 1, 2, 3, 4, 5]) expect(code).toMatch(new RegExp(`\\bn\\b[^\\n]*\\b${i}\\b`));
    // Sans les cas impossibles : deux fois sept styles, jamais cent vingt-huit.
    expect(code.length).toBeLessThan(12_000);
  }
  // Deux variables différentes, ou un texte à trou, ne s'excluent pas.
  const libres = `>texte "A" avec ${[0, 1, 2, 3, 4].map((i) => `style "choisi" si "{n}" est égal à "{n}${i}"`).join(' et ')}`;
  expect(produire(genererProjetApple, page(libres.replace(/"\{n\}(\d)"/g, '"{n}$1"').replaceAll('"choisi"', '"teinte0"'))).erreurs).toEqual([]);
});

it('Android : une fonction qui rend le mot « Serveur » n’appelle pas le serveur', () => {
  const source = programme('fonction nom_de avec cle (texte) rend texte :', '>si cle est egal a "s" :', '>>rendre "Serveur {cle}"', '>rendre "Session, nav, portee"', '', 'page "accueil" :', '>titre "Accueil"', '>texte nom_de("s")');
  expect(genererProjetAndroid(compiler(source).application! as never, options as never).diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
});
