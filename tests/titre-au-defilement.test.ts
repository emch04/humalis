/** « animation-timeline: scroll() » : un grand titre s'efface pendant que le petit nom et le fond de l'en-tête apparaissent. */
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';

const SOURCE = `utiliser style "./p.css"

page "accueil" en pleine fenetre dessinee pour 1440 par 900 :
    bloc avec style "tete" :
        texte "Journal" avec style "nom"
    titre "Journal"
`;
const CSS = `.tete { position:sticky; top:0; animation:fond linear both; animation-timeline:scroll(); animation-range:10px 60px; }
.nom { opacity:0; animation:venir linear both; animation-timeline:scroll(); animation-range:30px 60px; }
h1 { transform-origin:left top; animation:partir linear both; animation-timeline:scroll(); animation-range:0 48px; }
@keyframes fond { to { background-color:rgba(255,255,255,.8); backdrop-filter:blur(12px); } }
@keyframes venir { from { transform:translateY(8px); } to { opacity:1; transform:none; } }
@keyframes partir { from { opacity:1; } to { opacity:0; transform:translateY(-50%) scale(.6); } }`;
const { application } = compiler(SOURCE);
const options = { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./p.css', CSS]]) } as never;
const tout = (f: Map<string, unknown>) => [...f.values()].map(String).join('\n').replaceAll('\\"', '"');

describe('un titre au défilement', () => {
  const apple = tout(genererProjetApple(application!, options).fichiers as Map<string, unknown>);
  const android = tout(genererProjetAndroid(application!, options).fichiers as Map<string, unknown>);
  it('le départ et l’arrivée de chaque trajet, les mêmes sur iPhone et Android', () => {
    for (const code of [apple, android]) {
      expect(code).toContain('"dz":{"de":0,"a":48,"op":[1,0],"sc":[1,0.6],"ty":[{"p":0},{"c":-50}],"ox":0,"oy":0}');
      // Un départ que l'animation n'écrit pas est le style de l'élément : le petit nom est caché, et son style ne le cache pas une seconde fois.
      expect(code).toContain('"dz":{"de":30,"a":60,"op":[0,1],"ty":[{"p":8},{"p":0}],"ox":50,"oy":50}');
      expect(code).toContain('"fo":[[0,0,0,0],[1,1,1,0.8]],"fl":[0,12]');
    }
    expect(apple).not.toMatch(/"op":0[,}]/);
  });
  it('sur Apple, seuls ces éléments suivent le doigt, sous ce qui les tient dans l’écran', () => {
    expect(apple.match(/\.modifier\(AuDefilementHumalis\(/g)!.length).toBeGreaterThanOrEqual(3);
    expect(apple).toMatch(/\.modifier\(AuDefilementHumalis\([^\n]*\n\s*\.modifier\(ColleHumalis\(/);
  });
  it('une largeur suit le défilement sur les deux ; sur Apple, l’élément est écrit avec sa taille du moment', () => {
    const css = { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./p.css', '.tete { width:212px; animation:replier linear both; animation-timeline:scroll(); animation-range:0 60px; }\n@keyframes replier { to { width:64px; } }']]) } as never;
    for (const g of [genererProjetApple, genererProjetAndroid]) expect(tout(g(application!, css).fichiers as Map<string, unknown>)).toContain('"dz":{"de":0,"a":60,"la":64,"ox":50,"oy":50}');
    expect(tout(genererProjetApple(application!, css).fichiers as Map<string, unknown>)).toMatch(/TailleAuDefilementHumalis\([^\n]*\) \{ (anime\d+) in[\s\S]*\.itemHumalis\(\1\)/);
  });
  it('Android dit que son flou ne suit pas le défilement', () => expect(android).toMatch(/le flou ne suit pas le défilement[\s\S]*- `backdrop-filter`/));
});
