import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { programme } from './analyse/aide.js';

/** Dans une page dessinée : ce que le CSS d'une vraie application emploie, lu comme un navigateur le lit. */
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 12h16"/></svg>';
const MEDIAS = new Map<string, unknown>([['./images/trait.svg', { genre: 'image', dossier: true, contenu: Buffer.from(SVG).toString('base64') }], ['./images/fond.webp', { genre: 'image', dossier: true, contenu: 'eA==' }]]);
const dessiner = (css: string, ...lignes: string[]) => {
  const c = compiler(programme('utiliser style "./site.css"', '', 'page "accueil" dessinee pour 1440 par 900 :', ...lignes));
  expect(c.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  const r = genererProjetApple(c.application!, { nom: 'essai', source: 'e.humalis', fichiersStyle: new Map([['./site.css', css]]), medias: MEDIAS as never });
  const lire = (n: string) => String(r.fichiers.get(`Essai/${n}.swift`));
  const styles = new Map([...lire('Humalis/Dessin').matchAll(/static let (s\d+) = StyleHumalis\.lire\(#"(.*?)"#\)/g)].map((m) => [m[1]!, JSON.parse(m[2]!) as Record<string, any>]));
  const ios = lire('Pages/PageAccueil').split('#else')[1] ?? lire('Pages/PageAccueil');
  /** Les styles de l'élément, dans l'ordre des variantes (une seule si rien ne change). */
  const de = (id: string, pseudo?: 'avant' | 'apres') => {
    const fin = ios.indexOf(`"${id}"`);
    expect(fin, id).toBeGreaterThan(0);
    const bloc = ios.slice(0, fin);
    const codes = pseudo ? [...bloc.matchAll(/\{ EmptyView\(\) \}\.itemHumalis\((.*)\)$/gm)] : [...bloc.matchAll(/^ *\.itemHumalis\((.*)\)$/gm)];
    return [...codes.at(-1)![1]!.matchAll(/StylesDessines\.(s\d+)/g)].map((m) => styles.get(m[1]!)!);
  };
  return { de, ios, styles, lire, rapport: String(r.fichiers.get('DESSIN-SUR-APPLE.md') ?? ''), avertissements: r.diagnostics.map((d) => d.message) };
};
const QUATRE = ['>bloc avec style "menu" :', ...['Un', 'Deux', 'Trois', 'Quatre'].map((t) => `>>bouton "${t}"`)];

describe('Apple, page dessinée : les sélecteurs', () => {
  it(':nth-child, :nth-last-child, :only-child et les voisins de même balise', () => {
    const { de } = dessiner('.menu>:nth-child(n+3){display:none}.menu>:nth-child(2){color:#112233}.seul>:only-child{color:#445566}.mele>p:first-of-type{color:#778899}.mele>:nth-last-child(1){font-size:40px}',
      ...QUATRE, '>bloc avec style "seul" :', '>>texte "x"', '>bloc avec style "mele" :', '>>bouton "b"', '>>texte "y"', '>>texte "z"');
    expect(de('bouton_un')[0]!.d).not.toBe('none');
    expect(de('bouton_deux')[0]!.c).toEqual([0.067, 0.133, 0.2, 1]);
    expect(de('texte_x')[0]!.c).toEqual([0.267, 0.333, 0.4, 1]);
    expect(de('texte_y')[0]!.c).toEqual([0.467, 0.533, 0.6, 1]);
    expect(de('texte_z')[0]!.t).toBe(40);
    expect(de('texte_z')[0]!.c).not.toEqual([0.467, 0.533, 0.6, 1]);
  });
  it('un élément caché par :nth-child n’est pas écrit', () => {
    const { ios } = dessiner('.menu>:nth-child(n+3){display:none}', ...QUATRE);
    expect(ios).toContain('"bouton_deux"');
    expect(ios).not.toContain('"bouton_trois"');
  });
  it('une place qui dépend d’une condition : appliquée si elle est sûre, sinon dite dans le rapport', () => {
    const css = '.menu>:nth-child(3){color:#112233}.menu>:nth-child(n+2){font-size:30px}';
    const { de, rapport } = dessiner(css, '>variable ouvert = vrai', '>bloc avec style "menu" :', '>>texte "un"', '>>si ouvert :', '>>>texte "oui"', '>>texte "fin"');
    expect(de('texte_fin')[0]!.t).toBe(30);
    expect(rapport).toContain(':nth-child(3)');
  });
  it('« :root[data-theme="sombre"] », le thème choisi par la personne, donne les couleurs du mode sombre', () => {
    const { de } = dessiner(':root{--e:#112233}:root[data-theme="sombre"]{--e:#ffffff}p{color:var(--e)}', '>texte "x"');
    expect(de('texte_x').map((s) => s.c)).toEqual([[0.067, 0.133, 0.2, 1], [1, 1, 1, 1]]);
    const media = dessiner(':root{--e:#112233}@media(prefers-color-scheme:dark){:root:not([data-theme="clair"]){--e:#ffffff}}p{color:var(--e)}', '>texte "x"');
    expect(media.de('texte_x').map((s) => s.c)).toEqual([[0.067, 0.133, 0.2, 1], [1, 1, 1, 1]]);
  });
});

describe('Apple, page dessinée : les images du CSS', () => {
  it('une icône en masque et un fond SVG, pris dans les fichiers du projet', () => {
    const { de, lire } = dessiner('.maison{--i:url("/images/trait.svg")}.maison::before{content:"";width:20px;height:20px;background:currentColor;mask:var(--i) center/contain no-repeat}.logo{background:url("/images/trait.svg") center/contain no-repeat}', '>texte "m" avec style "maison"', '>texte "l" avec style "logo"');
    expect(de('texte_m', 'avant')[0]!.ic).toBe(0);
    expect(de('texte_l')[0]!.fi).toBe(0);
    expect(lire('Humalis/Dessin')).toMatch(/static let masques: \[IconeJSON\] = \[\s*lire\(/);
  });
  it('une photo sous deux dégradés : sa taille et sa place', () => {
    const { de } = dessiner('.p{background:linear-gradient(90deg,#000000,transparent),url("/images/fond.webp");background-size:auto,cover;background-position:0 0,70% 34%;background-repeat:no-repeat}.q{background:url(/images/fond.webp) center/auto 100% no-repeat}', '>texte "p" avec style "p"', '>texte "q" avec style "q"');
    const fo = de('texte_p')[0]!.fo;
    expect(fo[0]).toEqual({ im: { n: 'images_fond.webp', s: 'cover', x: { c: 70 }, y: { c: 34 } } });
    expect(fo[1].l).toBeDefined();
    expect(de('texte_q')[0]!.fo).toEqual([{ im: { n: 'images_fond.webp', h: { c: 100 }, x: { c: 50 }, y: { c: 50 } } }]);
  });
  it('une couleur écrite avec l’image reste dessous : on la voit tant que l’image manque', () => {
    const { de } = dessiner('.p{background:url("/images/trait.svg") 0 0/cover no-repeat,#07080A url("/images/fond.webp") 100% 50%/cover no-repeat}.q{background:transparent url(/images/fond.webp) 0 0}.r{background:linear-gradient(90deg,#ff0000,#00ff00),#0000ff}', '>texte "p" avec style "p"', '>texte "q" avec style "q"', '>texte "r" avec style "r"');
    const p = de('texte_p')[0]!.fo;
    expect(p.map((f: object) => Object.keys(f)[0])).toEqual(['c', 'im']);
    expect(p[0].c[3]).toBe(1);
    expect(de('texte_q')[0]!.fo.map((f: object) => Object.keys(f)[0])).toEqual(['im']);
    // Le rouge du dégradé n'est pas une couleur de fond.
    expect(de('texte_r')[0]!.fo[0].c).toEqual([0, 0, 1, 1]);
    expect(de('texte_r')[0]!.fo).toHaveLength(2);
  });
  it('un fichier que l’application n’a pas est dit', () => {
    expect(dessiner('.p{background:url("/images/absente.png")}', '>texte "p" avec style "p"').rapport).toContain('/images/absente.png');
  });
});

describe('Apple, page dessinée : les places et les propriétés', () => {
  it('« position: fixed » se place dans l’écran, « sticky » suit le défilement', () => {
    const { de, ios, styles } = dessiner('.bas{position:fixed;inset:auto 14px max(18px,env(safe-area-inset-bottom))}.haut{position:sticky;top:5px}', '>bloc avec style "bas" :', '>>texte "barre"', '>texte "titre" avec style "haut"');
    const bloc = ios.slice(0, ios.indexOf('"texte_titre"'));
    expect(bloc.match(/\.modifier\(ColleHumalis\(/g)).toHaveLength(2);
    expect(de('texte_titre')[0]!.sk).toEqual({ p: 5 });
    const barre = styles.get(/ColleHumalis\((?:varianteHumalis\()?StylesDessines\.(s\d+)/.exec(bloc)![1]!)!;
    expect(barre).toMatchObject({ ab: true, fx: true, le: { p: 14 }, ri: { p: 14 }, bo: { mx: [{ p: 18 }, { zb: 1 }] } });
    expect(barre.to).toBeUndefined();
  });
  it('marges et espaces logiques, ordre, souligné, gris d’invite, toucher traversant, min() et max() mêlés', () => {
    const { de } = dessiner('p{margin:0;margin-block:3px 6px;margin-inline:auto;padding-inline:10px;order:4;text-decoration:underline;pointer-events:none;width:max(50%,200px);height:min(100%,40px)}', '>texte "x"');
    const s = de('texte_x')[0]!;
    expect(s.ma).toEqual([{ p: 3 }, 'auto', { p: 6 }, 'auto']);
    expect(s.pa).toEqual([0, 10, 0, 10]);
    expect(s).toMatchObject({ or: 4, td: 'u', pe: true });
  });
  it('ce qui n’est pas repris est listé avec sa raison, et dit une seule fois', () => {
    const { rapport, avertissements } = dessiner('p{mix-blend-mode:multiply;cursor:pointer;color:#112233}p:focus{color:red}p:visited{color:red}a[target]{color:red}', '>texte "x"');
    expect(rapport).toMatch(/p:visited/);
    // Suivi : le focus, le curseur et le mode de fusion d'un élément sont repris.
    expect(rapport).not.toMatch(/mix-blend-mode/);
    expect(rapport).not.toMatch(/p:focus/);
    expect(rapport).not.toMatch(/cursor/);
    expect(avertissements.filter((a) => a.includes('DESSIN-SUR-APPLE.md'))).toHaveLength(1);
  });
});

describe('Apple, page dessinée : un graphique', () => {
  const CSS = '.courbe .humalis-graphique{margin:0}.courbe .humalis-graphique>.humalis-graphique-large{display:block}.courbe .humalis-graphique>.humalis-graphique-etroit{display:none}.courbe :is(.humalis-graphique-grille,.humalis-graphique-donnees){display:none}.courbe .humalis-graphique-repere{opacity:0}.courbe .humalis-graphique-courbe{stroke:#6a3fb5;stroke-width:3.5}@media(max-width:700px){.courbe .humalis-graphique-courbe{stroke-width:5}}';
  it('la géométrie du site, et le style de chaque partie', () => {
    const { ios, lire, styles } = dessiner(CSS, '>variable points = [3, 8, 2]', '>bloc avec style "courbe" :', '>>graphique en courbe points avec couleur violet et proportions 5 sur 2 et description "Erreurs"');
    expect(ios).toContain('GraphiqueDessineHumalis(genre: .courbe');
    expect(ios).not.toContain('GraphiqueHumalis(');
    const table = new Map([...ios.matchAll(/"([\w:@-]+)": (?:varianteHumalis\()?StylesDessines\.(s\d+)/g)].map((m) => [m[1]!, styles.get(m[2]!)!]));
    expect(table.get('l:courbe:violet')).toMatchObject({ st: [0.416, 0.247, 0.71, 1], sw: 5 });
    expect(table.get('l:grille')!.d).toBe('none');
    expect(table.get('l:repere:violet')!.op).toBe(0);
    expect(table.get('donnees')!.d).toBe('none');
    // Le site passe au dessin étroit sous 34rem ; ce CSS garde le large partout.
    expect(table.get('large@etroit')!.d).not.toBe('none');
    expect(table.get('etroit@etroit')!.d).toBe('none');
    expect(table.get('etroit')!.d).toBe('none');
    expect(lire('Humalis/GraphiquesDessines')).toContain('function calculerGraphique(config, lignes, formater, largeur)');
  });
  it('sans CSS du projet : le dessin étroit sous 34rem, comme le site', () => {
    const { ios, styles } = dessiner('', '>variable points = [3, 8, 2]', '>graphique en courbe points avec description "Erreurs"');
    const table = new Map([...ios.matchAll(/"([\w:@-]+)": (?:varianteHumalis\()?StylesDessines\.(s\d+)/g)].map((m) => [m[1]!, styles.get(m[2]!)!]));
    expect(table.get('large@etroit')!.d).toBe('none');
    expect(table.get('etroit@etroit')!.d).not.toBe('none');
    expect(table.get('large')!.d).not.toBe('none');
  });
});

describe('Apple, page dessinée : fenêtres, questions et messages', () => {
  const CSS = '.humalis-fenetre-contenu{display:grid;gap:10px;width:min(520px,calc(100vw - 32px));padding:24px;border-radius:24px}.humalis-confirmation{width:min(440px,calc(100vw - 32px));border-radius:24px;padding:24px;font-size:17px}.humalis-confirmation-boutons .humalis-confirmation-oui{background:#1d1d1f;color:#ffffff}.humalis-message-erreur{background:#d11f26}';
  it('une fenêtre est le <dialog> du site, avec son contenu dessiné', () => {
    const { ios, styles } = dessiner(CSS, '>bouton "Ouvrir"', '>fenetre "Ajouter une clé" :', '>>champ "Nom"', '>>bouton "Enregistrer"', '>quand l\'utilisateur clique sur "Ouvrir" :', '>>montrer "Ajouter une clé"');
    expect(ios).toContain('FenetreDessineeHumalis(ouverte:');
    expect(ios).not.toContain('FenetreHumalis(');
    expect(ios).toContain('SaisieDessineeHumalis(');
    const table = new Map([...ios.matchAll(/"(contenu|titre|fermer)": (?:varianteHumalis\()?StylesDessines\.(s\d+)/g)].map((m) => [m[1]!, styles.get(m[2]!)!]));
    expect(table.get('contenu')).toMatchObject({ d: 'grid', pa: [24, 24, 24, 24], ar: [24, 24, 24, 24] });
    expect(table.get('titre')!.t).toBe(24);
  });
  it('la question et les messages suivent le CSS, au-dessus de toutes les pages', () => {
    const { lire, styles } = dessiner(CSS, '>texte "x"');
    const dessin = lire('Humalis/Dessin');
    const de = (cle: string) => styles.get(new RegExp(`"${cle}": (?:varianteHumalis\\()?StylesDessines\\.(s\\d+)`).exec(dessin)![1]!)!;
    expect(de('question')).toMatchObject({ ar: [24, 24, 24, 24], t: 17 });
    expect(de('question-oui').fo).toEqual([{ c: [0.114, 0.114, 0.122, 1] }]);
    expect(de('message-erreur').fo).toEqual([{ c: [0.82, 0.122, 0.149, 1] }]);
    expect(de('messages')).toMatchObject({ fx: true });
    expect(lire('EssaiApp')).toContain('QuestionDessineeHumalis()');
  });
  it('des messages à droite, avec leur icône : la place et le « ::before » de leur CSS', () => {
    const { lire, styles } = dessiner('.humalis-messages{top:80px;left:auto;right:20px;transform:none}.humalis-message-erreur::before{content:"";width:20px;height:20px;background:#ff0000}', '>texte "x"');
    const dessin = lire('Humalis/Dessin');
    const de = (cle: string) => styles.get(new RegExp(`"${cle}": (?:varianteHumalis\\()?StylesDessines\\.(s\\d+)`).exec(dessin)![1]!)! as Record<string, unknown>;
    expect(de('messages')).toMatchObject({ ri: expect.anything(), to: expect.anything() });
    expect(de('messages').le).toBeUndefined();
    expect(de('messages').tx).toBeUndefined();
    expect(de('message-erreur-avant').fo).toEqual([{ c: [1, 0, 0, 1] }]);
    expect(de('message-reussite-avant').d).toBe('none');
    expect(dessin).toContain('droite != nil ? .topTrailing');
  });
});

describe('Apple, page dessinée : rien ne garde l’allure ordinaire en silence', () => {
  it('un élément que le CSS ne dessine pas encore est dit, une fois par sorte', () => {
    const { avertissements } = dessiner('', '>variable p = 3', '>etoiles p', '>etoiles p', '>texte "x"');
    expect(avertissements.filter((a) => a.includes('« etoiles » n\'est pas encore dessiné'))).toHaveLength(1);
    expect(avertissements.filter((a) => a.includes('« texte »'))).toEqual([]);
  });
});
