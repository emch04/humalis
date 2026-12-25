import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';

/** Dans une application dessinée, un widget suit le CSS du projet comme une page ; et une barre peut changer de style selon sa valeur. */
const SOURCE = `utiliser style "./site.css"

variable erreurs = 3 avec partagee et memorisee

widget "Suivi" avec taille petite :
    bloc avec style "carte" :
        texte "{erreurs}" avec style "grand"
        progression erreurs avec maximum 9 et description "Erreurs"

page "accueil" dessinee pour 393 par 852 :
    titre "Accueil"
    progression erreurs avec maximum 9 et description "Erreurs"
`;
const CSS = `.humalis-widget { background:#ffffff; }
@media (prefers-color-scheme:dark) { .humalis-widget { background:#1c1c20; } }
.carte { width:100%; height:100vh; }
.grand { font-size:46px; font-weight:700; }
progress { display:block; height:6px; background:#d91e26; }
.carte progress::-webkit-progress-bar, .carte progress::-webkit-progress-value { background:transparent; }
progress[value="0"] { height:3px; }
progress[value="3"] { height:17px; }`;

const { application, diagnostics } = compiler(SOURCE);
const options = { nom: 'essai', source: 'essai.humalis', equipe: 'EQUIPE1234', fichiersStyle: new Map([['./site.css', CSS]]) };
const apple = genererProjetApple(application!, options).fichiers;
const vue = apple.get('EssaiWidgets/Formes/VueWidget1.swift')!;
const dessin = apple.get('Essai/Humalis/Dessin.swift')!;
const style = (nom: string): Record<string, unknown> => JSON.parse(new RegExp(`static let ${nom} = StyleHumalis\\.lire\\(#"(.*?)"#\\)`).exec(dessin)![1]!) as Record<string, unknown>;

describe('un widget d’une application dessinée', () => {
  it('compile', () => expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]));

  it('prend les styles du CSS, dans son bloc « .humalis-widget », et la couleur de ce bloc est celle du widget', () => {
    expect(vue).toContain('WidgetDessineHumalis(fond: ');
    expect(vue).toContain('BoiteHumalis(');
    expect(vue).not.toContain('.font(.title');
    const formes = apple.get('Essai/Humalis/Formes.swift')!;
    expect(formes).toContain('.containerBackground(for: .widget)');
    // Le bloc prend toute la largeur du widget, même quand son contenu est étroit.
    expect(formes).toContain('BoiteHumalis(sansFond(lu)) { contenu() }.itemHumalis(sansFond(lu))');
  });

  it('inscrit les polices du projet dans l’extension, qui est un autre programme', () => {
    const police = 'theme :\n    police "Plex" depuis "./plex.ttf"\n';
    const p = genererProjetApple(compiler(police + SOURCE).application!, { ...options, polices: new Map([['./plex.ttf', new Uint8Array([0, 1, 0, 0])]]) }).fichiers;
    expect(p.get('EssaiWidgets/WidgetsDuSysteme.swift')).toContain('CTFontManagerRegisterFontsForURL');
  });

  it('a son clair et son sombre', () => {
    const fond = /fond: varianteHumalis\((.*?)\)/.exec(vue)?.[1] ?? /fond: (StylesDessines\.v\d+)/.exec(vue)?.[1];
    expect(fond).toBeDefined();
    expect(JSON.stringify([...dessin.matchAll(/StyleHumalis\.lire\(#"(.*?)"#\)/g)].map((m) => m[1])).replace(/\\/g, '')).toMatch(/0\.10?9/);
  });
});

describe('un widget d’une application dessinée, sur Android', () => {
  const { fichiers } = genererProjetAndroid(application!, options);
  const de = (fin: string) => [...fichiers].find(([f]) => f.endsWith(fin))?.[1] ?? '';

  it('est dessiné par les mêmes éléments que les pages, dans une image claire et une sombre', () => {
    expect(de('/VueWidget1.kt')).toMatch(/WidgetDessine\(\{ .* \}\) \{/);
    expect(de('/VueWidget1.kt')).toContain('BoiteDessinee(');
    expect(de('/WidgetSuivi.kt')).toContain('override val sizeMode = SizeMode.Exact');
    expect(de('/WidgetSuivi.kt')).toContain('WidgetEnImage(context, ouvrir) { nav -> VueWidget1(nav) }');
    expect(de('/ImagesDeWidgets.kt')).toContain('Apparence.imposer(sombre)');
    expect(de('/Theme.kt')).toContain('fun sombre(): Boolean = imposee ?: when (mode)');
    expect(de('res/layout/widget_dessine.xml')).toContain('<ImageView');
  });

  it('se refait quand l’application passe à l’arrière-plan', () => expect(de('/Formes.kt')).toContain('ImagesDeWidgets.refaire(); WidgetSuivi().updateAll(contexte)'));

  it('sans page dessinée, rien ne change : le widget garde les éléments du système', () => {
    const simple = compiler('variable n = 3 avec partagee et memorisee\nwidget "Suivi" :\n    texte "{n}"\npage "accueil" :\n    titre "Accueil"\n').application!;
    const lus = [...genererProjetAndroid(simple, { nom: 'essai', source: 'essai.humalis' }).fichiers];
    expect(lus.some(([f]) => f.endsWith('ImagesDeWidgets.kt'))).toBe(false);
    expect(lus.find(([f]) => f.endsWith('/WidgetSuivi.kt'))![1]).toContain('GlanceTheme {');
  });
});

describe('une barre dont le style dépend de la valeur', () => {
  it('Apple : le style de la valeur, sinon celui de la barre ; une valeur transparente ne se peint pas', () => {
    const v = String.raw`varianteHumalis\(StylesDessines\.(\w+), StylesDessines\.\w+\)`;
    const appel = new RegExp(String.raw`styleParValeurHumalis\(${v}, Partage\.commun\.erreurs, \[0: ${v}, 3: ${v}\]\)`).exec(vue);
    expect(appel, vue).not.toBeNull();
    expect(JSON.stringify(style(appel![2]!).ha)).toContain('3');
    expect(JSON.stringify(style(appel![3]!).ha)).toContain('17');
    expect(style(appel![1]!).pv).toEqual([0, 0, 0, 0]);
  });

  it('Android et Windows : la même chose', () => {
    const android = [...genererProjetAndroid(application!, options).fichiers].filter(([f]) => f.endsWith('.kt')).map(([, t]) => t).join('\n');
    expect(android).toMatch(/JaugeDessinee\(styleParValeur\(.*0\.0 to .*3\.0 to /);
    const windows = [...genererProjetWindows(application!, options).fichiers].filter(([f]) => f.endsWith('.cs')).map(([, t]) => t).join('\n');
    expect(windows).toMatch(/Dessin\.Jauge\(Dessin\.StyleParValeur\(.*\(0, \(\) => .*\(3, \(\) => /);
  });
});
