/** Pages dessinées : « (orientation: portrait) », l'heure sur une tablette, et les lettres qui suivent la largeur de la fenêtre. */
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { CssExact } from '../src/cibles/commun/css-exact.js';
import { compiler } from '../src/compilateur.js';

const SOURCE = `utiliser style "./e.css"

page "accueil" en pleine fenetre dessinee pour 1440 par 900 :
    bloc "scene" avec style "scene" :
        titre "Bonjour" avec style "grand"
`;
const vue = () => { const r = compiler(SOURCE); expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]); return r.application!; };
const exact = (css: string) => { const x = new CssExact([{ css }], new Set()); x.fenetreLibre = true; return x; };
const PLEINE = { largeur: 1440, hauteur: 900, pleine: true } as const;
/** Le style de chaque façon de voir la page, écrite « largeur sens ». */
function parFacon(css: string, quoi: 'scene' | 'titre', os: 'ios' | 'android' | 'macos' | 'windows' = 'ios') {
  const x = exact(css), application = vue(), page = application.ecrans[0]!, variantes = x.variantes(os, PLEINE);
  const bloc = page.vue[0]! as Extract<(typeof page.vue)[number], { type: 'bloc' }>;
  return new Map(variantes.map((v) => {
    const entree = x.resoudre(page.vue, { largeur: v.largeur, hauteur: 900 }, 'page', os, v.sombre, v.portrait).de(quoi === 'scene' ? bloc : bloc.corps[0]!)!;
    return [`${v.largeur}${v.portrait === undefined ? '' : v.portrait ? ' debout' : ' couché'}`, JSON.parse([...x.styles].find(([, nom]) => nom === entree.code)![0]) as Record<string, unknown>];
  }));
}

describe('une règle lit le sens de l’écran', () => {
  const CSS = '.scene { display:flex; }\n@media (max-width:700px), (max-width:1100px) and (orientation:portrait) { .scene { flex-direction:column; } }';
  for (const os of ['ios', 'android', 'macos', 'windows'] as const) {
    it(`${os} : en colonne au téléphone, et sur une tablette debout seulement`, () => {
      const lus = parFacon(CSS, 'scene', os);
      expect([...lus].map(([k, s]) => `${k} : ${s.col === true}`)).toEqual([
        '0 couché : true', '0 debout : true', '700.01 couché : false', '700.01 debout : true', '1100.01 couché : false', '1100.01 debout : false',
      ]);
    });
  }
  it('sans règle d’orientation, les façons de voir la page restent les mêmes', () => {
    expect(exact('.scene { color:red; }\n@media (max-width:700px) { .scene { color:blue; } }').variantes('ios', PLEINE)).toEqual([{ largeur: 0, sombre: false }, { largeur: 700.01, sombre: false }]);
  });
  it('une page à l’échelle garde le sens de son dessin', () => {
    expect(exact(CSS).variantes('macos', { largeur: 1440, hauteur: 900 }).every((v) => v.portrait === false)).toBe(true);
  });
  it('chaque application compte de la même façon', () => {
    const options = { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', CSS]]) } as never;
    const tout = (f: Map<string, unknown>) => [...f.values()].map(String).join('\n');
    const apple = tout(genererProjetApple(vue(), options).fichiers), android = tout(genererProjetAndroid(vue(), options).fichiers), windows = tout(genererProjetWindows(vue(), options).fichiers);
    expect(apple).toContain('static let orientation = true');
    expect(apple).toMatch(/PlagesDessinees\.orientation \? debut \* 2 \+ \(taille\.height >= taille\.width \? 1 : 0\) : debut/);
    expect(android).toContain('const val orientation = true');
    expect(android).toMatch(/if \(StylesDessines\.orientation\) debut \* 2 \+ \(if \(hauteur >= largeur\) 1 else 0\) else debut/);
    expect(windows).toContain('Dessin.Orientation = true;');
    expect(windows).toMatch(/Orientation \? debut \* 2 \+ \(fenetre\.Height >= fenetre\.Width \? 1 : 0\) : debut/);
  });
});

describe('la page passe sous l’heure là où sa règle vaut', () => {
  const page = (css: string) => { const { fichiers } = genererProjetApple(vue(), { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', css]]) } as never); return String([...fichiers].find(([c]) => c.endsWith('PageAccueil.swift'))![1]); };
  it('au téléphone seulement, quand la règle est dans un « @media »', () => {
    const css = '@media (max-width:700px) { .scene { padding-top:env(safe-area-inset-top); } }';
    expect(page(css)).toContain(', pleinEcranParmi: [0, 1])');
    const { fichiers } = genererProjetAndroid(vue(), { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', css]]) } as never);
    expect(String([...fichiers].find(([c]) => c.endsWith('PageAccueil.kt'))![1])).toMatch(/PageDessinee\(\{ .+ \}, \{ .+ \}, Dessin\.parmi\(0, 1\), false/);
  });
  it('le système n’y pose pas son voile gris (iOS 26)', () => {
    const { fichiers } = genererProjetApple(vue(), { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', '.scene { color:red; }']]) } as never);
    const dessin = [...fichiers.values()].map(String).join('\n');
    expect(dessin).toMatch(/if #available\(iOS 26\.0, macOS 26\.0, \*\) \{ content\.scrollEdgeEffectHidden\(/);
    expect(dessin).toContain('.modifier(SansVoileDeBordHumalis(bords: (plein ? Edge.Set.top : []).union(jusquEnBas ? .bottom : [])))');
  });
  it('partout, quand elle vaut partout ; nulle part sans elle', () => {
    expect(page('.scene { padding-top:env(safe-area-inset-top); }\n@media (max-width:700px) { .scene { color:red; } }')).toContain(', pleinEcran: true)');
    expect(page('.scene { color:red; }')).not.toContain('pleinEcran');
  });
});

describe('des lettres qui suivent la largeur de la fenêtre', () => {
  const taille = (css: string, largeur: number) => { const lus = [...parFacon(css, 'titre')].filter(([k]) => parseFloat(k) <= largeur); return lus.at(-1)![1].t; };
  it('« clamp(34px, 3.3vw, 46px) » : juste à un demi-pixel près, à toute largeur', () => {
    const css = '.grand { font-size:clamp(34px,3.3vw,46px); }';
    for (const l of [390, 834, 1030, 1060, 1100, 1194, 1280, 1366, 1440, 1920]) expect(Math.abs((taille(css, l) as number) - Math.min(46, Math.max(34, l * 0.033))), `${l}`).toBeLessThanOrEqual(0.5);
    expect(taille(css, 390)).toBe(34);
    expect(taille(css, 1920)).toBe(46);
  });
  it('dans « font », et par une variable CSS', () => {
    expect(taille('.grand { font:600 clamp(20px,2vw,30px)/1.2 sans-serif; }', 1300)).toBe(26);
    expect(taille('html { --grand:clamp(20px,2vw,30px); }\n.grand { font-size:var(--grand); }', 1300)).toBe(26);
  });
  it('une taille que le dessin ne sait pas lire est dite', () => {
    const x = exact('.grand { font-size:5vh; }'); x.resoudre(vue().ecrans[0]!.vue, { largeur: 390, hauteur: 844 }, 'page', 'ios');
    expect([...x.nonRepris.keys()]).toContain('font-size: 5vh');
  });
});
