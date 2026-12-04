import { describe, it, expect } from 'vitest';
import { analyser } from '../src/lexer/lexer.js';
import { analyserSyntaxe } from '../src/parser/parser.js';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { mouvementHorsBloc } from '../src/cibles/commun/mouvement.js';
import { programme, erreurs } from './analyse/aide.js';

/**
 * Le mouvement précis : « animation descente », « depuis 20 » (la distance, en points), « ressort »
 * (un léger dépassement à l'arrivée) et « delai 100 ms » (le délai exact). Demandé pour composer une
 * ouverture animée (plan 2026-11-20-ouverture-animee).
 */
const p = (...lignes: string[]) => programme('page "p" :', ...lignes);
const corps = (source: string) => analyserSyntaxe(analyser(source)).pages[0].corps;
const compile = (source: string) => {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return application!;
};
const fichier = (fichiers: Map<string, string>, fin: string) => [...fichiers.entries()].find(([n]) => n.endsWith(fin))?.[1] ?? '';
const tout = (fichiers: Map<string, string>) => [...fichiers.values()].join('\n');

const PRECIS = p(
  '>titre "Le Fleuve"',
  '>texte "Le tome" avec animation montee depuis 20 et ressort et delai 100 ms',
  '>texte "Le ruban" avec animation descente depuis 15 et delai 950 ms',
);

describe('mouvement précis — le parser', () => {
  it('lit « depuis », « ressort » et « delai … ms » comme des options', () => {
    const [, tome, ruban] = corps(PRECIS) as any[];
    expect(tome.styles).toEqual([
      { propriete: 'animation', valeur: 'montee', depuis: '20' },
      { propriete: 'ressort', valeur: 'oui' },
      { propriete: 'delai', valeur: '100ms' },
    ]);
    expect(ruban.styles).toEqual([
      { propriete: 'animation', valeur: 'descente', depuis: '15' },
      { propriete: 'delai', valeur: '950ms' },
    ]);
  });
  it('« et depuis 20 » s’écrit aussi à part', () => {
    const [, el] = corps(p('>titre "a"', '>texte "b" avec animation montee et depuis 20')) as any[];
    expect(el.styles).toContainEqual({ propriete: 'depuis', valeur: '20' });
  });
  it('« delai 2 secondes » se ramène aux millisecondes', () => {
    const [, el] = corps(p('>titre "a"', '>texte "b" avec animation montee et delai 2 secondes')) as any[];
    expect(el.styles).toContainEqual({ propriete: 'delai', valeur: '2000ms' });
  });
  it('« depuis » et « ressort » restent des noms ailleurs', () => {
    expect(erreurs(p('>titre "a"', '>variable ressort = 1', '>variable depuis = 2', '>texte "{ressort} {depuis}"'))).toEqual([]);
  });
});

describe('mouvement précis — l’analyse', () => {
  it('accepte le programme', () => {
    expect(erreurs(PRECIS)).toEqual([]);
  });
  it('« delai court » reste permis', () => {
    expect(erreurs(p('>titre "a"', '>texte "b" avec animation montee et delai court'))).toEqual([]);
  });
  it('refuse « depuis » ou « ressort » sans animation', () => {
    expect(erreurs(p('>titre "a"', '>texte "b" avec depuis 20'))[0]).toMatch(/« depuis » donne la distance d’une animation/);
    expect(erreurs(p('>titre "a"', '>texte "b" avec ressort'))[0]).toMatch(/« ressort » donne l’arrivée d’une animation/);
  });
  it('refuse une distance qui n’est pas un nombre entre 1 et 400', () => {
    expect(erreurs(p('>titre "a"', '>texte "b" avec animation montee depuis loin'))[0]).toMatch(/« depuis » attend une distance en points/);
    expect(erreurs(p('>titre "a"', '>texte "b" avec animation montee depuis 900'))[0]).toMatch(/« depuis » attend une distance en points/);
  });
  it('refuse un délai sans unité ou trop long', () => {
    expect(erreurs(p('>titre "a"', '>texte "b" avec animation montee et delai 100'))[0]).toMatch(/« delai 100 ms »/);
    expect(erreurs(p('>titre "a"', '>texte "b" avec animation montee et delai 20 secondes'))[0]).toMatch(/10 secondes au plus/);
  });
  it('« ressort » ne va pas avec « apparition » (rien ne bouge)', () => {
    expect(erreurs(p('>titre "a"', '>texte "b" avec animation apparition et ressort'))[0]).toMatch(/« ressort »/);
  });
});

describe('mouvement précis — le web', () => {
  const fichiers = genererProjetMoteur(compile(PRECIS), { nom: 'e', adresse: 'https://x.cd', source: 'e.humalis' });
  const css = tout(fichiers);
  it('les classes du délai, de la distance et du ressort sont posées', () => {
    expect(css).toContain('humalis-delai-100ms');
    expect(css).toContain('humalis-depuis-20');
    expect(css).toContain('humalis-ressort-oui');
  });
  it('leur CSS : variables, descente, courbe du ressort', () => {
    expect(css).toContain('.humalis-delai-100ms { --humalis-delai: 100ms; }');
    expect(css).toContain('.humalis-depuis-20 { --humalis-depuis: 20px; }');
    expect(css).toMatch(/\.humalis-ressort-oui \{ --humalis-courbe: cubic-bezier\(/);
    expect(css).toMatch(/@keyframes humalis-descente \{ from \{ opacity: 0; transform: translateY\(calc\(-1 \* var\(--humalis-depuis, 1rem\)\)\); \} \}/);
    expect(css).toMatch(/@keyframes humalis-montee \{ from \{ opacity: 0; transform: translateY\(var\(--humalis-depuis, 1rem\)\); \} \}/);
    expect(css).toContain('var(--humalis-courbe, ease-out)');
  });
  it('tout reste sous « prefers-reduced-motion: no-preference »', () => {
    const feuilles = [...fichiers.entries()].filter(([n]) => n.endsWith('.css')).map(([, c]) => c);
    for (const f of feuilles) expect(mouvementHorsBloc(f)).toEqual([]);
  });
});

describe('mouvement précis — Apple', () => {
  const { fichiers } = genererProjetApple(compile(PRECIS), { nom: 'e', source: 'e.humalis' });
  const swift = tout(fichiers);
  it('la distance, le ressort et le délai exact arrivent jusqu’à la vue', () => {
    expect(swift).toContain('.modifier(AnimeHumalis(animation: .montee, duree: 300, delai: 100, depuis: 20, ressort: true))');
    expect(swift).toContain('.modifier(AnimeHumalis(animation: .descente, duree: 300, delai: 950, depuis: 15, ressort: false))');
  });
  it('la descente et le ressort existent dans le mouvement', () => {
    expect(swift).toMatch(/enum AnimationHumalis \{ case apparition, montee, descente, agrandissement \}/);
    expect(swift).toContain('.spring(');
  });
});

describe('mouvement précis — Android', () => {
  const { fichiers } = genererProjetAndroid(compile(PRECIS), { nom: 'e', source: 'e.humalis', identifiant: 'cd.e' } as any);
  const kotlin = tout(fichiers);
  it('la distance, le ressort et le délai exact arrivent jusqu’à l’élément', () => {
    expect(kotlin).toContain('.animeHumalis("montee", 300, 100, 20, true)');
    expect(kotlin).toContain('.animeHumalis("descente", 300, 950, 15, false)');
  });
  it('la descente et le ressort existent dans le mouvement', () => {
    expect(kotlin).toContain('"descente"');
    expect(kotlin).toContain('spring(');
  });
});

describe('mouvement précis — Windows', () => {
  it('compile, et dit que le mouvement n’est pas encore dessiné', () => {
    const { diagnostics } = genererProjetWindows(compile(PRECIS), { nom: 'e', source: 'e.humalis' } as any);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(diagnostics.map((d) => d.message).join('\n')).toMatch(/depuis|ressort|animation/);
  });
});
