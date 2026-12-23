/** « @keyframes » dans une page dessinée : chaque étape devient un style entier, que l'application joue avec la durée et la courbe du CSS. */
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';

const { application } = compiler(`utiliser style "./p.css"

page "accueil" en pleine fenetre dessinee pour 1440 par 900 :
    titre "Bonjour"
    bloc avec style "flottant" :
        bouton "Nouveau" avec nom "nouveau"
        quand l'utilisateur clique sur "nouveau" :
            afficher "Touché"
`);
const fichiers = (generer: unknown, css: string) => [...((generer as (...a: unknown[]) => { fichiers: Map<string, unknown> })(application, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./p.css', css]]) })).fichiers].map(([c, t]) => [c, String(t).replaceAll('\\"', '"')] as const);
const tout = (g: unknown, css: string) => fichiers(g, css).map(([, t]) => t).join('\n');
interface Etape { p: number; s: { op?: number; la?: unknown; ec?: number[]; ro2?: number } }
/** Les animations produites, dans l'ordre des styles. */
const animations = (g: unknown, css: string) => tout(g, css).split('\n').flatMap((l) => { const i = l.indexOf('{"'); if (!l.includes('"ka":') || i < 0) return []; return [(JSON.parse(l.slice(i, l.lastIndexOf('}') + 1)) as { ka: { d: number; e: Etape[] } }).ka]; });

const BOUTON = '.flottant button { width:100%; opacity:1; animation:etirer .4s cubic-bezier(.3,1.4,.5,1) .52s backwards; }\n@keyframes etirer { from { width:64px; opacity:0; } }';
describe('« @keyframes »', () => {
  it('iPhone et Android : le départ écrit, l’arrivée est le style de l’élément', () => {
    for (const g of [genererProjetApple, genererProjetAndroid]) {
      const [a] = animations(g, BOUTON);
      expect(a).toMatchObject({ d: 0.4, r: 0.52, c: [0.3, 1.4, 0.5, 1], f: 'backwards' });
      expect(a!.e.map((e) => [e.p, e.s.la, e.s.op])).toEqual([[0, { p: 64 }, 0], [1, { c: 100 }, 1]]);
    }
  });
  it('plusieurs étapes, une boucle qui revient, un ornement', () => {
    const [a] = animations(genererProjetApple, '.flottant::before { content:""; width:20px; height:20px; opacity:0; animation:arriver 480ms 2 alternate both; }\n@keyframes arriver { 0% { opacity:1; transform:rotate(-90deg) scale(.6); } 55% { opacity:1; transform:rotate(0); } 100% { opacity:0; } }');
    expect(a).toMatchObject({ d: 0.48, n: 2, v: 'alternate', f: 'both' });
    expect(a!.e.map((e) => [e.p, e.s.op, e.s.ro2 ?? 0, e.s.ec ?? null])).toEqual([[0, 1, -90, [0.6, 0.6]], [0.55, 1, 0, null], [1, 0, 0, null]]);
    expect(animations(genererProjetApple, '.flottant { animation:battre 1s infinite; }\n@keyframes battre { 50% { opacity:.4; } }')[0]).toMatchObject({ n: 0, e: [{ p: 0 }, { p: 0.5, s: { op: 0.4 } }, { p: 1 }] });
  });
  it('sur iPhone, l’élément est écrit avec le style de l’étape en cours', () => {
    const page = fichiers(genererProjetApple, BOUTON).find(([c]) => c.endsWith('PageAccueil.swift'))![1];
    expect(page).toMatch(/EtapesHumalis\([^\n]*\) \{ (anime\d+) in[\s\S]*BoiteHumalis\(\1\)[\s\S]*\.itemHumalis\(\1\)/);
  });
  it('une animation sans rien à dessiner ne compte pas ; « none » l’enlève', () => {
    expect(animations(genererProjetApple, '.flottant { animation:rien 1s; }\n@keyframes rien { from { scroll-snap-type:x; } }')).toEqual([]);
    expect(animations(genererProjetApple, `${BOUTON}\n.flottant button { animation:none; }`)).toEqual([]);
  });
  it('« prefers-reduced-motion » : le bloc « no-preference » compte, « reduce » est laissé au réglage de l’appareil', () => {
    expect(animations(genererProjetApple, `@media (prefers-reduced-motion:no-preference) { ${BOUTON.split('\n')[0]} }\n${BOUTON.split('\n')[1]}`)).not.toEqual([]);
    expect(animations(genererProjetApple, `${BOUTON}\n@media (prefers-reduced-motion:reduce) { * { animation:none !important; } }`)).not.toEqual([]);
  });
  it('Windows montre l’élément arrivé, et le dit', () => {
    expect(animations(genererProjetWindows, BOUTON)).toEqual([]);
    expect(tout(genererProjetWindows, BOUTON)).toMatch(/Windows ne joue pas/);
  });
});
