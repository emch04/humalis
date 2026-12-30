import { describe, expect, it } from 'vitest';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';

// « dessinee pour » sur Windows : la page écrite boîte par boîte, avec le style que son CSS donne à chacune.

const projet = (source: string, css = '') => {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  const r = genererProjetWindows({ ...application!, css: [...application!.css, css] }, { nom: 'Essai', source: 'a.humalis' } as never);
  return { fichiers: r.fichiers as Map<string, unknown>, avis: r.diagnostics.map((d) => d.message).join('\n') };
};
const programme = (...l: string[]) => ['page "accueil" dessinee pour 1280 par 820 :', ...l.map((x) => '    ' + x)].join('\n');
const page = (f: Map<string, unknown>) => String(f.get('Pages/PageAccueil.cs'));
/** Le style que porte un élément : son JSON, lu dans la table du projet. */
const style = (f: Map<string, unknown>, numero: string) => JSON.parse(JSON.parse(new RegExp(`${numero} = StyleDessine\\.Lire\\((".*")\\);`).exec(String(f.get('Humalis/StylesDessines.cs')))![1]!)) as Record<string, unknown>;

describe('la page dessinée', () => {
  const { fichiers } = projet(programme(
    'variable ouvert = faux', 'titre "Bonjour"',
    'ligne avec style "barre" :', '    texte "Nom" avec style "nom"', '    bouton "Ouvrir" avec style "plein" et style "actif" si ouvert', '    lien "Aide" vers "aide"',
    'quand l\'utilisateur clique sur "Ouvrir" :', '    changer ouvert par vrai',
    'si ouvert :', '    colonne avec style "voile" :', '        texte "Dessus"',
  ) + '\n\npage "aide" :\n    titre "Aide"\n', '.barre{display:flex;height:60px;justify-content:space-between}.plein{background:#0000ff;color:#fff;border-radius:8px}.actif{background:#ff0000}.plein:hover{opacity:.5}.voile{position:fixed;inset:0;z-index:30}');
  const lu = page(fichiers);

  it('prend toute la fenêtre, à l’échelle de son dessin, avec ses fichiers', () => {
    expect(lu).toContain('public override bool Dessinee => true;');
    expect(lu).toMatch(/Construire\(\) => new PageDessinee\(1280, 820, false, /);
    for (const n of ['PlacerDessin', 'PeindreDessin', 'Dessin', 'StylesDessines']) expect([...fichiers.keys()]).toContain(`Humalis/${n}.cs`);
  });
  it('chaque élément a son style : le flex d’une ligne, le fond d’un bouton, la place d’un voile', () => {
    const styles = [...lu.matchAll(/StylesDessines\.(s\d+)/g)].map((m) => style(fichiers, m[1]!));
    expect(styles).toContainEqual(expect.objectContaining({ d: 'flex', jc: 'b', ha: { p: 60 } }));
    expect(styles).toContainEqual(expect.objectContaining({ fo: [{ c: [0, 0, 1, 1] }], ar: [8, 8, 8, 8] }));
    expect(styles).toContainEqual(expect.objectContaining({ ab: true, fx: true, z: 30 }));
  });
  it('un bouton reste un bouton : son nom, son action ; un lien, un lien', () => {
    expect(lu).toMatch(/Dessin\.Bouton\([\s\S]*?\(\) => "Ouvrir",\s*\(\) => QuandCliqueBoutonOuvrir\(\),\s*"bouton_ouvrir"/);
    expect(lu).toMatch(/Routeur\.AllerVers\("aide"\)[\s\S]*?lien: true/);
  });
  it('une condition de style et le survol changent le style, sans refaire l’élément', () => {
    expect(lu).toMatch(/Dessin\.AvecEtat\(etat\d+ => /);
    expect(lu).toMatch(/V\.B\(ouvert\.Lire\(\)\) \? /);
    expect(lu).toMatch(/etat\d+\.survol \? /);
  });
  it('« si … » laisse la boîte parente placer ce qu’il contient', () => {
    expect(lu).toMatch(/Dessin\.Si\(\s*\(\) => V\.B\(ouvert\.Lire\(\)\),\s*\(\) => new object\?\[\]/);
  });
  it('le CSS qu’elle ne reprend pas est dit, avec sa raison ; le compte des pages ordinaires ne la concerne plus', () => {
    const css = '.a{filter:hue-rotate(40deg);display:grid;color:#111111}.a:visited{color:#222222}.a .b{color:#333333}';
    const seule = projet(programme('texte "A" avec style "a"'), css);
    expect(seule.avis).toContain('DESSIN-SUR-WINDOWS.md');
    expect(seule.avis).not.toContain('CSS-SUR-WINDOWS.md');
    expect([...seule.fichiers.keys()]).not.toContain('CSS-SUR-WINDOWS.md');
    expect(String(seule.fichiers.get('DESSIN-SUR-WINDOWS.md'))).toMatch(/^# Le dessin des pages sur Windows[\s\S]*visited/);
    expect(projet(`${programme('texte "A" avec style "a"')}\n\npage "b" :\n    texte "B" avec style "a"\n`, css).avis).toContain('CSS-SUR-WINDOWS.md');
  });
  it('une page ordinaire du même programme garde les éléments de Windows', () => {
    expect(String(fichiers.get('Pages/PageAide.cs'))).toContain('UI.Titre(1');
  });
});

describe('les listes, les champs et les composants', () => {
  it('une ligne de boucle suit sa place (« :first-child ») et sa liste', () => {
    const lu = page(projet(programme('variable noms = ["a", "b"]', 'titre "T"', 'pour chaque n dans noms :', '    texte n avec style "l"'), '.l+.l{border-top:1px solid #000}').fichiers);
    expect(lu).toMatch(/Dessin\.Pour\(\s*\(\) => noms\.Lire\(\),\s*\(n, (\w+), (\w+)\) =>[\s\S]*Dessin\.rangHumalis\(\1, \2, /);
  });
  it('un champ : le libellé et la saisie, chacun sa boîte', () => {
    const lu = page(projet(programme('titre "T"', 'champ "Nom" avec indice "Votre nom"', 'champ texte long "Message"', 'champ mot de passe "Secret"', 'case a cocher "Accord"', 'liste deroulante "Ville" parmi ["Lyon", "Brest"]')).fichiers);
    expect(lu).toMatch(/Dessin\.Texte\(\(\) => [^\n]+, \(\) => "Nom"\),?\s*Dessin\.Saisie\(\(\) => [^\n]+, UI\.Champ\("[^"]+", "Nom"[^\n]*nu: true\), "Votre nom"\)/);
    expect(lu).toMatch(/nu: true\), null, 4\)/);
    expect(lu).toMatch(/"motDePasse"[^\n]*nu: true/);
    expect(lu).toMatch(/Dessin\.Case\([^\n]*"case"/);
    expect(lu).toMatch(/Dessin\.Liste\([^\n]*"liste"[^\n]*nu: true\), "Choisissez…"\)/);
  });
  it('l’œil d’un mot de passe a la couleur de son CSS, sinon celle du champ, jamais celle du thème de Windows', () => {
    const lire = (css: string) => { const { fichiers } = projet(programme('titre "T"', 'champ mot de passe "Mot de passe"'), css); const n = /oeil: \(\) => (?:Dessin\.varianteHumalis\()?StylesDessines\.(s\d+)/.exec(page(fichiers))?.[1]; return { oeil: n && style(fichiers, n), biblio: String(fichiers.get('Humalis/Dessin.cs')) }; };
    expect(lire('.humalis-champ{color:#112233}').oeil).toMatchObject({ c: [0.067, 0.133, 0.2, 1], op: 0.7 });
    const { oeil, biblio } = lire('.humalis-champ{color:#112233}.humalis-mot-de-passe-oeil{color:#aeaeb2}');
    expect(oeil).toMatchObject({ c: [0.682, 0.682, 0.698, 1] });
    expect(biblio).toMatch(/bouton\.Foreground = \(oeil\?\.Invoke\(\) \?\? s\)\.Pinceau;/);
  });
  it('une police absente de Windows laisse la place à la suivante de « font-family »', () => {
    const { fichiers } = projet(`theme :\n    police code "Charter"\n\n${programme('texte "A" avec style "a"', 'texte "B" avec style "b"', 'texte "C" avec style "c"')}`, '.a{font-family:Charter,Cambria,serif,Arial}.b{font-family:-apple-system,"Segoe UI",sans-serif}.c{font-family:ui-monospace,monospace}');
    const styles = [...page(fichiers).matchAll(/Dessin\.Texte\(\(\) => (?:Dessin\.varianteHumalis\()?StylesDessines\.(s\d+)/g)].map((m) => style(fichiers, m[1]!).f);
    expect(styles).toEqual(['Charter, Cambria, Times New Roman', 'Segoe UI, Arial', 'Consolas']);
  });
  it('une liste vide montre son indice, dans la langue de l’application', () => {
    expect(page(projet(programme('titre "T"', 'liste deroulante "Ville" parmi ["Lyon"] avec indice "Votre ville"')).fichiers)).toMatch(/Dessin\.Liste\([^\n]*nu: true\), "Votre ville"\)/);
  });
  it('au-delà de quatre façons de voir la page, le choix d’un style a un nom', () => {
    const largeurs = [600, 800, 1000, 1200].map((l) => `@media (min-width:${l}px){.a{font-size:${l / 50}px}}`).join('');
    const { fichiers } = projet('page "accueil" dessinee pour 1280 par 820 en pleine fenetre :\n    texte "A" avec style "a"\n', `.a{font-size:10px;color:#111111}${largeurs}@media (prefers-color-scheme:dark){.a{color:#eeeeee}}`);
    const styles = String(fichiers.get('Humalis/StylesDessines.cs'));
    const nom = /Dessin\.Texte\(\(\) => StylesDessines\.(v\d+)/.exec(page(fichiers))![1]!;
    const choix = new RegExp(`StyleDessine ${nom} => Dessin\\.choixHumalis\\(new\\[\\] \\{ ([\\d, ]+) \\}, new\\[\\] \\{ ([^}]+) \\}, new\\[\\] \\{ ([\\d, ]+) \\}, new\\[\\] \\{ ([^}]+) \\}\\);`).exec(styles)!;
    expect([choix[1], choix[3]]).toEqual(['0, 1, 2, 3, 4', '0, 1, 2, 3, 4']);
    const lire = (l: string) => l.split(', ').map((n) => style(fichiers, n));
    expect(lire(choix[2]!).map((s) => s.t)).toEqual([10, 12, 16, 20, 24]);
    expect(lire(choix[4]!).map((s) => (s.c as number[])[0])).toEqual(Array(5).fill(0.933));
  });
  it('la jauge prend la couleur de sa valeur, la case « accent-color », comme sur le site', () => {
    const { fichiers } = projet(programme('titre "T"', 'progression 4 avec maximum 10 et style "j" et description "B"', 'case a cocher "Accord"'), '.j::-webkit-progress-value{background:#00ff00}.j::-webkit-progress-bar{background:#0000ff}.humalis-case{accent-color:#ff0000}');
    const lu = page(fichiers);
    const de = (quoi: string) => style(fichiers, new RegExp(`Dessin\\.${quoi}\\(\\(\\) => (?:Dessin\\.varianteHumalis\\()?StylesDessines\\.(s\\d+)`).exec(lu)![1]!);
    expect(de('Jauge')).toMatchObject({ pv: [0, 1, 0, 1], fo: [{ c: [0, 0, 1, 1] }] });
    expect(de('Case')).toMatchObject({ aa: [1, 0, 0, 1] });
  });
  it('un composant sans données est écrit sur place ; un autre reçoit les styles de l’endroit où il est appelé', () => {
    const { fichiers } = projet(`composant "Pastille" :\n    parametre nom\n    texte nom avec style "p"\n\ncomposant "Plus" :\n    parametre depart\n    variable n = 0\n    texte "{n} {depart}" avec style "p"\n    bouton "Encore"\n    quand l'utilisateur clique sur "Encore" :\n        changer n par n + 1\n\n${programme('titre "T"', 'ligne avec style "a" :', '    Pastille avec nom "x"', '    Plus avec depart 3')}`, '.a .p{color:#ff0000}.p{color:#0000ff}');
    const lu = page(fichiers);
    expect(lu).toMatch(/Dessin\.Texte\([^\n]*, \(\) => V\.T\(\("x"\)\)\)/);
    expect(lu).toMatch(/Dessin\.Composant\(\(\) => new ComposantPlusDessine1\(\(\) => 3d/);
    const plus = String(fichiers.get('Composants/ComposantPlusDessine1.cs'));
    expect(plus).toContain('public override object?[] Dessiner() =>');
    expect(style(fichiers, /Dessin\.Texte\(\(\) => (?:Dessin\.varianteHumalis\()?StylesDessines\.(s\d+)/.exec(plus)![1]!)).toMatchObject({ c: [1, 0, 0, 1] });
  });
  it('un menu d’options s’ouvre sur son bouton, une jauge et un compteur suivent leur CSS', () => {
    const { fichiers, avis } = projet(programme('variable n = 1', 'titre "T"', 'bouton "Niveau"', 'menu d\'options :', '    option "Facile" :', '        changer n par 1', 'progression 3 avec maximum 10 et description "Avancée"', 'compteur n avec minimum 1 et maximum 20 et description "Séries"'));
    const lu = page(fichiers);
    expect(lu).toMatch(/Dessin\.Menu\(\s*Dessin\.Bouton\([\s\S]*?\(\(\) => "Facile", \(\) => QuandCliqueBoutonFacile\(\)\)\)/);
    expect(lu).toContain('Dessin.Jauge(');
    expect(lu).toMatch(/Dessin\.Compteur\([\s\S]*n, 1, 20, \(\) => "Séries"/);
    expect(avis).not.toContain('page dessinée');
  });
  it('ce que le CSS ne dessine pas encore est dit, avec sa ligne', () => {
    expect(projet(programme('titre "T"', 'code qr "https://exemple.fr" avec description "Le site"')).avis).toContain('« qr » n\'est pas encore dessiné par le CSS sur Windows');
  });
});

describe('un contenu qui grandit après l’ouverture', () => {
  it('fait remesurer la page elle-même, pour qu’elle défile', () => {
    const { fichiers } = projet(programme('titre "T"'), '');
    expect(String(fichiers.get('Humalis/Dessin.cs'))).toMatch(/public static void Changer\(UIElement element\)[\s\S]*?if \(d is PageDessinee page\) \{ page\.InvalidateMeasure\(\); return; \}/);
  });
});

describe('une fenêtre', () => {
  it('est dessinée comme le <dialog> du site : sa boîte, son titre, son bouton qui ferme, et son voile', () => {
    const { fichiers, avis } = projet(programme('titre "T"', 'bouton "Ouvrir"', 'fenetre "Détails" :', '    texte "Dedans" avec style "d"', 'quand l\'utilisateur clique sur "Ouvrir" :', '    afficher "Détails"'), '.humalis-fenetre{background:#123456;width:420px}.humalis-fenetre::backdrop{background:#ff000080}.d{color:#00ff00}');
    const lu = page(fichiers);
    expect(lu).toMatch(/Dessin\.Fenetre\(\s*Visibilite\("[^"]+", false\),\s*\(\) => "Détails",\s*null,\s*false,/);
    const code = lu.slice(lu.indexOf('Dessin.Fenetre('));
    const de = (motif: RegExp) => style(fichiers, motif.exec(code)![1]!);
    expect(de(/false,\s*\(\) => (?:Dessin\.varianteHumalis\()?StylesDessines\.(s\d+)/)).toMatchObject({ fo: [{ c: [0.071, 0.204, 0.337, 1] }], la: { p: 420 } });
    expect(de(/"voile" => (?:Dessin\.varianteHumalis\()?StylesDessines\.(s\d+)/)).toMatchObject({ fo: [{ c: [1, 0, 0, expect.closeTo(0.5, 2)] }] });
    for (const partie of ['contenu', 'titre', 'fermer']) expect(code).toContain(`"${partie}" => `);
    expect(code).toMatch(/"Dedans"/);
    expect(avis).not.toContain('page dessinée');
  });
  it('suit « :hover » et « :focus » sur sa boîte posée, pas sur la place vide qu’elle laisse dans la page', () => {
    const { fichiers } = projet(programme('titre "T"', 'bouton "Ouvrir"', 'fenetre "Détails" :', '    texte "Dedans"', 'quand l\'utilisateur clique sur "Ouvrir" :', '    afficher "Détails"'), '.humalis-fenetre{background:#123456}.humalis-fenetre:hover{background:#654321}.humalis-fenetre:focus{background:#111111}');
    const lu = page(fichiers), numero = /Dessin\.AvecEtat\(etat(\d+) => Dessin\.Fenetre\(/.exec(lu)?.[1];
    expect(numero).toBeDefined();
    const fenetre = lu.slice(lu.indexOf('Dessin.Fenetre('));
    expect(fenetre).toContain(`etat${numero}.survol ? `);
    expect(fenetre).toMatch(new RegExp(`etat: etat${numero}\\)`));
    // Aucun état n'est nommé sans être déclaré autour.
    for (const [, n] of lu.matchAll(/\betat(\d+)\./g)) expect(lu).toContain(`AvecEtat(etat${n} => `);
    expect(String(fichiers.get('Humalis/Dessin.cs'))).toMatch(/EtatDessin\? etat = null\)[\s\S]*?etat\?\.Suivre\(carte\);/);
  });
});

describe('les messages et la question', () => {
  it('prennent le CSS du projet, comme sur le site', () => {
    const { fichiers } = projet(programme('titre "T"'), '.humalis-message{background:#123456}');
    const styles = String(fichiers.get('Humalis/StylesDessines.cs'));
    const numero = /"message-info" => (?:Dessin\.varianteHumalis\()?StylesDessines\.(s\d+)/.exec(styles)![1]!;
    expect(style(fichiers, numero).fo).toEqual([{ c: [expect.closeTo(0.071, 2), expect.closeTo(0.204, 2), expect.closeTo(0.337, 2), 1] }]);
    expect(String(fichiers.get('App.cs'))).toContain('Dessin.Systeme = StylesSysteme.De;');
  });
  it('une application sans page dessinée ne porte rien de tout cela', () => {
    const { fichiers } = projet('page "a" :\n    titre "A"\n');
    expect([...fichiers.keys()].filter((n) => n.includes('Dessin'))).toEqual([]);
    expect(String(fichiers.get('App.cs'))).not.toContain('Dessin.');
  });
});

describe('un compteur ordinaire sur Windows', () => {
  it('a ses deux boutons et ses bornes', () => {
    const f = projet('page "a" :\n    titre "A"\n    variable n = 2\n    compteur n avec minimum 1 et maximum 5 et description "Places"\n').fichiers;
    expect(String(f.get('Pages/PageA.cs'))).toMatch(/UI\.Compteur\(n, 1, 5, \(\) => "Places", "[^"]+"\)/);
  });
});
