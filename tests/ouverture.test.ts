import { describe, it, expect } from 'vitest';
import { analyser } from '../src/lexer/lexer.js';
import { analyserSyntaxe } from '../src/parser/parser.js';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur, verifierPourLeMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetDesktop } from '../src/cibles/desktop/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { erreurs } from './analyse/aide.js';
import { styleOuverture } from '../src/cibles/commun/style-ouverture.js';
import { mediasLocaux } from '../src/ri/medias.js';

/**
 * « ouverture pendant 1,8 secondes : » : une animation de marque jouée une fois au lancement, par-dessus
 * la première page, puis retirée.
 */
const SOURCE = [
  'theme :',
  '    couleur fond clair "#F4F6F8" sombre "#0A0C0F"',
  '',
  'ouverture pendant 1,8 secondes :',
  '    image "logo-tome.svg" avec description "Le tome" et animation montee depuis 20 et ressort et delai 100 ms',
  '    image "logo-ruban.svg" avec decoratif et animation descente depuis 15 et delai 950 ms',
  '',
  'page "accueil" :',
  '    titre "Accueil"',
  '',
].join('\n');

const compile = (source: string) => {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return application!;
};
const messages = (source: string) => compiler(source).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message);
const tout = (fichiers: Map<string, string>) => [...fichiers.values()].join('\n');
const fichier = (fichiers: Map<string, string>, fin: string) => [...fichiers.entries()].find(([n]) => n.endsWith(fin))?.[1] ?? '';

describe('ouverture — le parser', () => {
  it('lit la durée (décimale, en secondes) et le corps', () => {
    const programme = analyserSyntaxe(analyser(SOURCE));
    expect(programme.ouverture).toMatchObject({ type: 'Disposition', genre: 'ouverture', duree: 1800 });
    expect(programme.ouverture!.corps).toHaveLength(2);
  });
  it('« pendant 900 ms » marche aussi', () => {
    const programme = analyserSyntaxe(analyser(SOURCE.replace('pendant 1,8 secondes', 'pendant 900 ms')));
    expect(programme.ouverture!.duree).toBe(900);
  });
  it('« ouverture » reste un nom ailleurs', () => {
    expect(erreurs('page "accueil" :\n    titre "a"\n    variable ouverture = 1\n    texte "{ouverture}"\n')).toEqual([]);
  });
});

describe('ouverture — l’analyse', () => {
  it('accepte le programme', () => {
    expect(erreurs(SOURCE)).toEqual([]);
  });
  it('demande sa durée', () => {
    expect(messages(SOURCE.replace('ouverture pendant 1,8 secondes :', 'ouverture pendant :'))[0]).toMatch(/« ouverture pendant 1,8 secondes : »/);
  });
  it('refuse une durée hors de 0,5 à 3 secondes', () => {
    expect(messages(SOURCE.replace('1,8 secondes', '6 secondes'))[0]).toMatch(/de 0,5 à 3 secondes/);
    expect(messages(SOURCE.replace('1,8 secondes', '200 ms'))[0]).toMatch(/de 0,5 à 3 secondes/);
  });
  it('une seule ouverture par application', () => {
    const deux = SOURCE.replace('page "accueil"', 'ouverture pendant 1 seconde :\n    texte "b"\n\npage "accueil"');
    expect(messages(deux)[0]).toMatch(/une seule « ouverture » par application/);
  });
  it('ses éléments sont vérifiés comme ceux d’une page', () => {
    expect(erreurs(SOURCE.replace('animation descente', 'animation rotation'))[0]).toMatch(/« rotation » n'est pas une valeur possible/);
  });
});

describe('ouverture — Apple', () => {
  const { fichiers } = genererProjetApple(compile(SOURCE), { nom: 'e', source: 'e.humalis' });
  const swift = tout(fichiers);
  it('le contenu de l’ouverture est un composant', () => {
    expect(fichier(fichiers, 'Composants/OuvertureApp.swift')).toContain('struct OuvertureApp: View');
  });
  it('la racine la pose par-dessus la première page, avec sa durée', () => {
    expect(swift).toContain('.overlay { OuvertureHumalis(duree: 1800, racineVisible: $racineVisible) { OuvertureApp() } }');
  });
  it('la première page se construit pendant la pause de l’ouverture, pas pendant ses mouvements', () => {
    expect(swift).toContain('@State private var racineVisible = false');
    // Vide, la racine garde tout l'écran : l'ouverture posée dessus a la place de se dessiner.
    expect(swift).toMatch(/ZStack \{ Color\.clear\.ignoresSafeArea\(\); if racineVisible \{/);
    expect(swift).toContain('racineVisible = true');
  });
  it('elle se superpose, se retire à la fin, et suit « réduire les animations »', () => {
    expect(swift).toContain('struct OuvertureHumalis<Contenu: View>: View');
    expect(swift).toContain('ZStack { contenu() }');
    expect(swift).toContain('accessibilityReduceMotion');
    expect(swift).toContain('Couleurs.page');
  });
  it('son contenu (et ses animations) ne part qu’une fois l’application vraiment à l’écran', () => {
    // Au lancement, l'application prépare sa première page : l'horloge de l'ouverture attend qu'elle dessine.
    expect(swift).toContain('@State private var pret = false');
    expect(swift).toMatch(/if pret \{\s*ZStack \{ contenu\(\) \}/);
  });
  it('une image de l’application se lit tout de suite, sans attendre (pas de roue, pas d’animation manquée)', () => {
    expect(swift).toContain('_chargee = State(initialValue: ImageHumalis.locale(source))');
  });
  it('l’écran de lancement du système prend le fond des pages (clair et sombre) : pas d’éclair blanc avant l’ouverture', () => {
    expect(fichier(fichiers, 'Info.plist')).toMatch(/<key>UILaunchScreen<\/key>\s*<dict>\s*<key>UIColorName<\/key>\s*<string>FondLancement<\/string>/);
    const couleur = JSON.parse(fichier(fichiers, 'Assets.xcassets/FondLancement.colorset/Contents.json'));
    expect(couleur.colors[0].color.components).toMatchObject({ red: '0xF4', green: '0xF6', blue: '0xF8' });
    expect(couleur.colors[1].appearances[0]).toEqual({ appearance: 'luminosity', value: 'dark' });
    expect(couleur.colors[1].color.components).toMatchObject({ red: '0x0A', green: '0x0C', blue: '0x0F' });
  });
  it('les images de l’ouverture sont recopiées', () => {
    expect(mediasLocaux(compile(SOURCE)).map((m) => m.chemin)).toEqual(expect.arrayContaining(['logo-tome.svg', 'logo-ruban.svg']));
  });
});

describe('ouverture — le web et le bureau (moteur Humalis)', () => {
  const avecDeuxPages = SOURCE + 'page "panier" :\n    titre "Panier"\n';
  const fichiers = genererProjetMoteur(compile(avecDeuxPages), { nom: 'e', adresse: 'https://x.cd', source: 'e.humalis' });

  it('chaque page porte l’ouverture, cachée au départ, hors de la zone que le moteur reprend', () => {
    for (const page of ['index.html', 'panier/index.html']) {
      const html = fichiers.get(page)!;
      expect(html).toMatch(/<div class="humalis-ouverture" data-duree="1800" aria-hidden="true" hidden><div class="humalis-ouverture-cadre">/);
      expect(html.indexOf('humalis-ouverture')).toBeLessThan(html.indexOf('<div id="racine"'));
      expect(html).toContain('<script src="/humalis/ouverture.js"></script>');
    }
    // Ses images se chargent tout de suite, superposées dans le cadre.
    const html = fichiers.get('index.html')!;
    expect(html).toMatch(/<img src="\/images\/logo-tome\.svg" alt="Le tome"[^>]*loading="eager"/);
    expect(html).toMatch(/<img src="\/images\/logo-ruban\.svg" alt=""[^>]*loading="eager"/);
  });

  it('jouée une fois par session ; « réduire les animations » l’écourte à 0,6 s', () => {
    const script = fichiers.get('public/humalis/ouverture.js')!;
    expect(script).toContain("sessionStorage.getItem('humalis-ouverture')");
    expect(script).toContain("matchMedia('(prefers-reduced-motion: reduce)').matches");
    expect(script).toContain('Math.min(duree, 600)');
    const css = fichiers.get('src/humalis/styles.css')!;
    expect(css).toContain('.humalis-ouverture { position: fixed; inset: 0;');
    expect(css).toContain('.humalis-ouverture[hidden] { display: none; }');
    // Le fondu de sortie n'existe que si la personne n'a pas demandé moins d'animations.
    expect(css).toMatch(/@media \(prefers-reduced-motion: no-preference\) \{\n {2}\.humalis-ouverture \{ transition: opacity 300ms ease-in; \}/);
  });

  it('le compilateur ne l’annonce plus comme non jouée', () => {
    expect(verifierPourLeMoteur(compile(SOURCE)).map((d) => d.message).join('\n')).not.toMatch(/ouverture/);
  });

  it('le bureau la reprend', () => {
    const bureau = genererProjetDesktop(compile(SOURCE), { nom: 'e', source: 'e.humalis' });
    expect(bureau.get('index.html')).toContain('class="humalis-ouverture"');
    expect(bureau.has('public/humalis/ouverture.js')).toBe(true);
  });

  it('sans ouverture, rien de plus', () => {
    const sans = genererProjetMoteur(compile('page "accueil" :\n    titre "Accueil"\n'), { nom: 'e', source: 'e.humalis' });
    expect(sans.has('public/humalis/ouverture.js')).toBe(false);
    expect([...sans.values()].join('\n')).not.toContain('humalis-ouverture');
  });
});

describe('ouverture — Android', () => {
  const android = (source: string, css?: string) => genererProjetAndroid(compile(css ? `utiliser style "./e.css"\n\n${source}` : source), { nom: 'e', source: 'e.humalis', identifiant: 'cd.e', ...(css ? { fichiersStyle: new Map([['./e.css', css]]) } : {}) } as any);
  const produit = android(SOURCE.replaceAll('.svg', '.png'));
  const lire = (fin: string) => String([...produit.fichiers].find(([n]) => n.endsWith(fin))?.[1] ?? '');
  it('la joue par-dessus la première page, ses images lues avant', () => {
    expect(produit.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(produit.diagnostics.map((d) => d.message).join('\n')).not.toMatch(/« ouverture » n’est pas/);
    expect(lire('MainActivity.kt')).toMatch(/setContent \{ OuvertureHumalis\(1800L, androidx\.compose\.ui\.res\.colorResource\(R\.color\.fond_ouverture\), listOf\("[^"]*logo-tome\.png", "[^"]*logo-ruban\.png"\), \{ OuvertureApp\(rememberNavController\(\)\) \}\) \{ ApplicationHumalis\(\) \} \}/);
    expect(lire('OuvertureApp.kt')).toMatch(/animeHumalis\("montee"/);
    expect(lire('Ouverture.kt')).toContain('fun OuvertureHumalis(');
  });
  it('l’écran de lancement du système prend sa couleur, sans l’icône qu’Android pose d’office', () => {
    expect(lire('values-v31/themes.xml')).toMatch(/windowSplashScreenBackground">@color\/fond_ouverture[\s\S]*windowSplashScreenAnimatedIcon">@drawable\/ouverture_vide/);
    expect(lire('values/themes.xml')).toContain('android:windowBackground');
    expect(lire('values/fond_ouverture.xml')).toMatch(/#F4F6F8/i);
    expect(lire('values-night/fond_ouverture.xml')).toMatch(/#0A0C0F/i);
  });
  it('sans ouverture, le thème et le démarrage restent les mêmes', () => {
    const sans = android('page "accueil" :\n    titre "Accueil"\n').fichiers;
    expect([...sans.keys()].filter((n) => /ouverture|values-v31/i.test(n))).toEqual([]);
    expect(String([...sans].find(([n]) => n.endsWith('MainActivity.kt'))![1])).toContain('setContent { ApplicationHumalis() }');
  });
  it('« .humalis-ouverture » donne la couleur, ou la retire', () => {
    const rouge = android(SOURCE, '.humalis-ouverture { background: #E1262D; }').fichiers;
    expect(String([...rouge].find(([n]) => n.endsWith('values/fond_ouverture.xml'))![1])).toContain('#e1262d');
    expect([...rouge.keys()].some((n) => n.endsWith('values-night/fond_ouverture.xml'))).toBe(false);
    expect([...android(SOURCE, '.humalis-ouverture { display: none; }').fichiers.keys()].some((n) => n.endsWith('Ouverture.kt'))).toBe(false);
  });
});

describe('ouverture — sa couleur, dans la feuille de style', () => {
  const apple = (css: string, plateforme = '') => genererProjetApple(compile(`utiliser style "./e.css"${plateforme}\n\n${SOURCE}`), { nom: 'e', source: 'e.humalis', fichiersStyle: new Map([['./e.css', css]]) }).fichiers as unknown as Map<string, string>;
  it('iPhone et iPad : l’écran de lancement et l’ouverture ont la même couleur', () => {
    const f = apple('.humalis-ouverture { background: #E1262D; }');
    const couleur = JSON.parse(fichier(f, 'FondLancement.colorset/Contents.json'));
    for (const c of couleur.colors) expect(c.color.components).toMatchObject({ red: '0xE1', green: '0x26', blue: '0x2D' });
    expect(fichier(f, 'Humalis/Ouverture.swift')).toContain('private var fond: Color { Color("FondLancement") }');
    expect(fichier(f, 'Humalis/Ouverture.swift')).not.toContain('Couleurs.page');
  });
  it('retirée du Mac seulement : l’iPhone la garde', () => {
    const swift = fichier(apple('.humalis-ouverture { display: none; }', ' sur macos'), 'Humalis/Ouverture.swift');
    expect(swift).toMatch(/#if os\(macOS\)\n\s*Color\.clear[^\n]*racineVisible = true[^\n]*\n\s*#else\n\s*if visible/);
    expect(swift.match(/#if/g)!.length).toBe(swift.match(/#endif/g)!.length);
  });
  it('lit la couleur sombre, les trois chiffres, et laisse les autres conditions', () => {
    expect(styleOuverture(['/* .humalis-ouverture { background:#000 } */ .a{color:red} .humalis-ouverture{background:#e12}@media (prefers-color-scheme: dark){.b{x:y}.humalis-ouverture{background-color:#200000;}}@media (max-width:300px){.humalis-ouverture{display:none}}'])).toEqual({ clair: '#ee1122', sombre: '#200000', cachee: false });
  });
});
