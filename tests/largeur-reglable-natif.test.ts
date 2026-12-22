import { describe, expect, it } from 'vitest';
import { verifierLargeurPourLaCible } from '../src/cibles/appareil.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';

// « bloc avec largeur reglable dans l » dans les applications : le même bord que sur le site.

const programme = (...l: string[]) => l.map((x) => x.replace(/^>+/, (g) => '    '.repeat(g.length))).join('\n') + '\n';
const lire = (source: string) => {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return r.application!;
};
const O = { nom: 'Essai', source: 'a.humalis' } as never;
const CSS = '.rang{display:flex}.menu{width:280px;min-width:220px;max-width:440px}.suite{flex:1}';

describe('Windows, page dessinée', () => {
  const page = (declaration: string, tete = 'dessinee pour 1280 par 820') => {
    const a = lire(programme(`page "accueil" ${tete} :`, '>titre "A"', `>variable l = ${declaration}`, '>bloc avec style "rang" :', '>>bloc avec style "menu" et largeur reglable dans l :', '>>>texte "A"', '>>bloc avec style "suite" :', '>>>texte "B"'));
    return String(genererProjetWindows({ ...a, css: [CSS] }, O).fichiers.get('Pages/PageAccueil.cs'));
  };
  it('le bord se glisse, et la variable garde la largeur', () => {
    const lu = page('rien');
    expect(lu).toMatch(/Dessin\.Reglable\(\s*\(\) => [^\n]*StylesDessines\.s\d+\)?,\s*\(\) => l\.Lire\(\),\s*n => l\.Ecrire\(n\),\s*null,\s*\(\) => "Régler la largeur",\s*"largeur_ligne_5",\s*\(style, bord\) => Dessin\.Boite\(\s*style,/);
    expect(lu.match(/Dessin\.Reglable/g)).toHaveLength(1);
    expect(lu).toMatch(/Dessin\.Reglable[\s\S]*"A"[\s\S]*bord\)/);
  });
  it('une largeur déclarée est celle où revient un double-clic', () => {
    expect(page('300')).toMatch(/n => l\.Ecrire\(n\),\s*300,/);
  });
});

const ORDINAIRE = (...l: string[]) => lire(programme('page "accueil" :', '>titre "A"', '>variable l = 300', ...l));
const LIGNE = ORDINAIRE('>ligne :', '>>bloc avec style "menu" et largeur reglable dans l :', '>>>texte "A"', '>>bloc :', '>>>texte "B"');

describe('Windows, page ordinaire', () => {
  it('dans une ligne, le bord se glisse', () => {
    const lu = String(genererProjetWindows({ ...LIGNE, css: [CSS] }, O).fichiers.get('Pages/PageAccueil.cs'));
    expect(lu).toMatch(/UI\.Reglable\(UI\.Styler\([\s\S]*?\), \(\) => l\.Lire\(\), n => l\.Ecrire\(n\), 300, \(\) => "Régler la largeur", "largeur_ligne_5"\)/);
  });
  it('hors d’une ligne, le bloc garde sa largeur', () => {
    const lu = String(genererProjetWindows(ORDINAIRE('>bloc avec largeur reglable dans l :', '>>texte "A"', '>bloc :', '>>texte "B"'), O).fichiers.get('Pages/PageAccueil.cs'));
    expect(lu).not.toContain('Reglable');
  });
});

describe('ce que le compilateur en dit', () => {
  const dit = (a: Parameters<typeof verifierLargeurPourLaCible>[0], cible: string) => verifierLargeurPourLaCible(a, cible).map((d) => `${d.ligne} ${d.message}`);
  it.each(['apple', 'android', 'windows'])('%s : rien dans une ligne ; hors d’une ligne, que le bord ne se glisse pas', (cible) => {
    expect(dit(LIGNE, cible)).toEqual([]);
    expect(dit(ORDINAIRE('>bloc avec largeur reglable dans l :', '>>texte "A"', '>bloc :', '>>texte "B"'), cible)).toEqual([expect.stringMatching(/^4 .*directement dans une « ligne »/)]);
    // Seul dans sa ligne, il n'a pas de voisin.
    expect(dit(ORDINAIRE('>ligne :', '>>bloc avec largeur reglable dans l :', '>>>texte "A"'), cible)).toHaveLength(1);
  });
  it('une page dessinée suit son CSS sur Apple et Windows ; Android ne la dessine pas', () => {
    const a = lire(programme('page "accueil" dessinee pour 1280 par 820 :', '>titre "A"', '>variable l = rien', '>bloc avec style "rang" :', '>>bloc avec largeur reglable dans l :', '>>>texte "A"', '>>bloc :', '>>>texte "B"'));
    expect([dit(a, 'apple').length, dit(a, 'windows').length, dit(a, 'android').length]).toEqual([0, 0, 1]);
  });
});

describe('Apple', () => {
  const swift = (a: Parameters<typeof genererProjetApple>[0], css = '') => {
    const { fichiers } = genererProjetApple({ ...a, css: [css] }, O) as { fichiers: Map<string, string> };
    return String([...fichiers].find(([n]) => n.endsWith('PageAccueil.swift'))![1]);
  };
  const dessinee = (...l: string[]) => lire(programme('page "accueil" dessinee pour 1200 par 760 :', '>titre "A"', '>variable l = rien', ...l));
  const RANG = dessinee('>bloc avec style "rang" :', '>>bloc avec style "menu" et largeur reglable dans l :', '>>>texte "A"', '>>bloc avec style "suite" :', '>>>texte "B"');
  const partie = (code: string, os: 'iOS' | 'macOS') => { const i = code.indexOf('#if os(macOS)'), s = code.indexOf('#else', i); return os === 'macOS' ? code.slice(i, s) : code.slice(s); };

  it('page dessinée : le bord se glisse sur Mac, iPad et iPhone', () => {
    const code = swift(RANG, CSS);
    for (const os of ['iOS', 'macOS'] as const) expect(partie(code, os).match(/PoigneeLargeurHumalis\(/g)).toHaveLength(1);
  });
  it('pas de bord là où l’écran étroit empile les blocs', () => {
    const code = swift(RANG, `${CSS}@media (max-width:700px){.rang{flex-direction:column}}`);
    expect(partie(code, 'macOS')).toMatch(/\.overlay \{ PoigneeLargeurHumalis/);
    expect(partie(code, 'iOS')).toMatch(/\.overlay \{ if coteHumalis\(\[0, 0, 1, 1\]\) != 0 \{ PoigneeLargeurHumalis/);
    expect(partie(code, 'iOS')).toMatch(/\.deLargeurHumalis\(l, cote: coteHumalis\(\[0, 0, 1, 1\]\)\)/);
    // Toujours empilés : rien à glisser.
    expect(swift(RANG, '.menu{width:280px}')).not.toContain('PoigneeLargeurHumalis');
  });
  it('page ordinaire : dans une ligne, avec les limites de son style', () => {
    const code = swift(LIGNE, CSS);
    expect(code).toMatch(/BlocReglableHumalis\(largeur: Binding\(get: \{ l \}, set: \{ l = \$0 \}\), depart: 300, naturelle: 280, minimum: 220, maximum: 440, nom: "Régler la largeur"\) \{/);
    // Le bloc remplit la largeur choisie : celle du style ne l'arrête plus.
    expect(code).not.toMatch(/idealWidth: 280|maxWidth: 440/);
    expect(code.match(/\.frame\(maxWidth: \.infinity, alignment: \.leading\)/g)!.length).toBeGreaterThanOrEqual(2);
  });
  it('un programme sans bord réglable ne change pas', () => {
    expect(swift(ORDINAIRE('>ligne :', '>>bloc :', '>>>texte "{l}"', '>>bloc :', '>>>texte "B"'), CSS)).not.toMatch(/Reglable|alignment: \.leading\)/);
  });
});

describe('Android', () => {
  const kotlin = (a: Parameters<typeof genererProjetAndroid>[0], css = '') => (genererProjetAndroid({ ...a, css: [css] }, O) as { fichiers: Map<string, string> }).fichiers;
  const page = (f: Map<string, string>) => String([...f].find(([n]) => n.endsWith('PageAccueil.kt'))![1]);
  it('dans une ligne, le bord se glisse, dans les limites de son style', () => {
    const f = kotlin(LIGNE, `${CSS}.voisin{min-width:180px}`);
    expect(page(f)).toMatch(/LigneRegleeHumalis\(Modifier, espacement = 12\.dp, alignement = Alignment\.CenterVertically\) \{/);
    expect(page(f)).toMatch(/BlocReglableHumalis\(l, \{ l = it \}, depart = 300\.0, naturelle = 280\.dp, minimum = 220\.dp, maximum = 440\.dp, nom = "Régler la largeur"\) \{/);
    expect(page(f).match(/ColonneHumalis\(Modifier\.fillMaxWidth\(\)/g)).toHaveLength(2);
    expect(page(f)).not.toMatch(/\.width\(280\.dp\)|widthIn\(min = 220/);
    expect([...f.keys()].some((n) => n.endsWith('/LargeurReglable.kt'))).toBe(true);
  });
  it('un programme sans bord réglable ne change pas', () => {
    const f = kotlin(ORDINAIRE('>ligne :', '>>bloc :', '>>>texte "{l}"', '>>bloc :', '>>>texte "B"'), CSS);
    expect(page(f)).not.toMatch(/Reglable|LigneReglee/);
    expect([...f.keys()].some((n) => n.endsWith('/LargeurReglable.kt'))).toBe(false);
  });
});
