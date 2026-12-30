/** Une page ordinaire avec beaucoup de « avec style … si … » sur un même élément : chaque propriété suit les seules conditions qui la changent. */
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { verifierDessin } from './aide-gestes-natifs.js';
import { programme } from './analyse/aide.js';

const STYLES = ['grand', 'rouge', 'fond', 'rond', 'pale', 'large', 'gras'] as const;
const CSS = '.grand{font-size:30px}.rouge{color:#ff0000}.fond{background:#00ff00;color:#0000ff}.rond{border-radius:12px;border:2px solid #333333}.pale{opacity:.4}.large{padding:20px;margin-top:6px}.gras{font-weight:700;font-size:18px}.base{color:#123456;padding:4px}';
const options = { nom: 'Essai', source: 'a.humalis', identifiant: 'fr.essai.a', fichiersStyle: new Map([['./e.css', CSS]]) };
const source = (reste: string) => programme('utiliser style "./e.css"', '', 'page "accueil" :', ...STYLES.map((_, i) => `>variable v${i} = faux`), '>titre "T"', `>texte "A" avec style "base"${reste}`, '>bouton "Tout"', '>quand l\'utilisateur clique sur "Tout" :', ...STYLES.map((_, i) => `>>changer v${i} par vrai`));
const produire = (generer: unknown, reste: string) => {
  const { application, diagnostics } = compiler(source(reste));
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  const r = (generer as (a: unknown, o: unknown) => { fichiers: Map<string, unknown>; diagnostics: { gravite: string; message: string }[] })(application, options);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return r.fichiers;
};
const page = (f: Map<string, unknown>) => String([...f].find(([n]) => /PageAccueil\.(swift|kt)$/.test(n))![1]);
const toutes = STYLES.map((s, i) => ` et style "${s}" si v${i}`).join('');

/** Les lignes de SwiftUI qui restent, une fois les conditions connues. */
function swift(code: string, vraies: number): string[] {
  const lignes = code.split('\n'), debut = lignes.findIndex((l) => /Text\(verbatim: "A"\)|Text\("A"\)/.test(l)), retrait = /^ */.exec(lignes[debut]!)![0].length, corps: string[] = [];
  for (let i = debut + 1; i < lignes.length && (/^ */.exec(lignes[i]!)![0].length > retrait || !lignes[i]!.trim()); i++) corps.push(lignes[i]!.trim());
  const lire = (i: number, sortie: string[]): number => {
    for (; i < corps.length; i++) {
      const l = corps[i]!, c = /^\.siHumalis\(.*\bv(\d)\b.*, \{$/.exec(l);
      if (l === '}, sinon: {' || l === '})') return i;
      if (!c) { if (l !== '$0') sortie.push(l); continue; }
      const alors: string[] = [], sinon: string[] = [];
      i = lire(i + 1, alors); i = lire(i + 1, sinon);
      sortie.push(...((vraies >> Number(c[1])) & 1 ? alors : sinon));
    }
    return i;
  };
  const sortie: string[] = []; lire(0, sortie); return sortie;
}
/** La ligne de Compose qui reste, une fois les conditions connues. */
function compose(code: string, vraies: number): string {
  let l = code.split('\n').find((x) => x.includes('Text("A",'))!.trim();
  for (let tour = 0; tour < 400; tour++) {
    // Le « if » le plus au dedans : ses branches n'en contiennent plus.
    const de = l.lastIndexOf('if (vrai(v')
    if (de < 0) break;
    const k = Number(l[de + 10]), sinon = l.indexOf(' else ', de), alors = l.slice(l.indexOf('))', de) + 3, sinon);
    let fin = sinon + 6, p = 0;
    for (; fin < l.length; fin++) { if (l[fin] === '(') p++; if (l[fin] === ')' && p-- === 0) break; }
    const choisi = (vraies >> k) & 1 ? alors : l.slice(sinon + 6, fin), then = l.slice(0, de).endsWith('.then(');
    l = `${l.slice(0, de - (then ? 6 : 1))}${then ? choisi.replace(/^Modifier/, '') : choisi}${l.slice(fin + 1)}`;
  }
  // Les paramètres de Text sont nommés : leur ordre ne compte pas.
  const [, textes, modifie] = /^Text\("A",? ?(.*?),? ?(modifier = .*)?\)$/.exec(l.replace(/(, )?\w+ = (TextUnit|Color|null)(\.Unspecified)?(?=[,)])/g, ''))!;
  return [...textes!.split(/, (?=\w+ = )/).filter(Boolean).sort(), modifie].join(' | ');
}

describe('sept conditions libres sur un même élément', () => {
  const [apple, android] = [genererProjetApple, genererProjetAndroid].map((g) => page(produire(g, toutes)));
  it('chaque cas a exactement le style des classes écrites en dur', () => {
    for (const vraies of [0, 1, 2, 4, 6, 9, 21, 42, 64, 65, 85, 100, 127]) {
      const enDur = STYLES.filter((_, i) => (vraies >> i) & 1).map((s) => ` et style "${s}"`).join('');
      expect(swift(apple!, vraies), `Apple ${vraies}`).toEqual(swift(page(produire(genererProjetApple, enDur)), 0));
      expect(compose(android!, vraies), `Android ${vraies}`).toBe(compose(page(produire(genererProjetAndroid, enDur)), 0));
    }
  });
  it('le code grandit avec les conditions, pas avec leurs combinaisons', () => {
    expect(apple!.match(/\.siHumalis\(/g)!.length).toBeLessThan(40);
    expect(android!.match(/if \(vrai\(v/g)!.length).toBeLessThan(30);
  });
});
const cibles = [genererProjetApple, genererProjetAndroid].map((g) => ({ fichiers: produire(g, toutes), texte: '' }));
verifierDessin(cibles);
