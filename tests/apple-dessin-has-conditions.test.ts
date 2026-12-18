import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';

/**
 * Défaut 75 : « .activite-direct:has(.avis, .reprise) h2::before » était calculé une seule fois, en comptant les éléments
 * placés sous « si » : le point restait gris alors que « Pause » était affiché. Un élément sous une condition ne compte
 * pour « :has » que si sa branche est vraie : le style suit la condition, comme sur le web.
 */
const SOURCE = programme('utiliser style "./page.css"', '', 'page "accueil" dessinee pour 390 par 800 :', '>variable actif = vrai', '>variable panne = faux', '>titre "Essai"',
  '>bloc avec style "activite-direct" :', '>>soustitre "En direct"', '>>si actif :', '>>>bouton "Pause"', '>>sinon :', '>>>bouton "Reprendre" avec style "reprise"', '>>si panne :', '>>>texte "Panne" avec style "avis"',
  '>bouton "Basculer"', '>quand l\'utilisateur clique sur "Basculer" :', '>>changer actif par faux');
const CSS = '.activite-direct h2::before { content:""; width:8px; height:8px; background:#00ff00; }\n.activite-direct:has(.avis, .reprise) h2::before { background:#808080; }';

const c = compiler(SOURCE);
const { fichiers } = genererProjetApple(c.application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./page.css', CSS]]) });
const page = String(fichiers.get('Essai/Pages/PageAccueil.swift'));
const dessin = String(fichiers.get('Essai/Humalis/Dessin.swift'));
const styles = new Map([...dessin.matchAll(/static let (s\d+) = StyleHumalis\.lire\(#"(.*?)"#\)/g)].map((m) => [m[1]!, JSON.parse(m[2]!) as { fo?: { c: number[] }[] }]));
/** La ligne de la boîte « ::before » du sous-titre : celle juste avant son texte. */
const avant = page.split('\n')[page.split('\n').findIndex((l) => l.includes('Text(verbatim: "En direct")')) - 1]!;
const fonds = [...avant.matchAll(/StylesDessines\.(s\d+)/g)].map((m) => styles.get(m[1]!)?.fo?.[0]?.c.join(','));

describe('Apple, page dessinée : « :has(…) » suit les conditions de ce qu’il vise', () => {
  it('compile', () => expect(c.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]));

  it('le point dépend de « panne » et de « actif »', () => {
    expect(avant).toContain('panne');
    expect(avant).toContain('actif');
  });

  it('vert quand rien n’est visé, gris sinon', () => {
    expect(fonds).toContain('0,1,0,1');
    expect(fonds).toContain('0.502,0.502,0.502,1');
  });

  it('en clair comme en sombre : chaque cas garde sa couleur dans ses deux variantes', () => {
    const paires = [...avant.matchAll(/varianteHumalis\(StylesDessines\.(s\d+), StylesDessines\.(s\d+)\)/g)];
    expect(paires.length).toBeGreaterThanOrEqual(3);
    for (const [, clair, sombre] of paires) expect(styles.get(sombre!)?.fo?.[0]?.c.join(',')).toBe(styles.get(clair!)?.fo?.[0]?.c.join(','));
  });
});

/** Comme la Centrale : le bouton « Reprendre » visé par son identifiant (« [data-humalis="…"] »), sous le « sinon ». */
describe('« :has([data-humalis=\"…\"]) » : l’élément de cet identifiant, sous sa condition', () => {
  const css = '.activite-direct h2::before { content:""; width:8px; height:8px; background:#00ff00; }\n.activite-direct:has([data-humalis="bouton_reprendre"]) h2::before { background:#808080; }';
  const r = genererProjetApple(compiler(SOURCE).application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./page.css', css]]) }).fichiers;
  const pageId = String(r.get('Essai/Pages/PageAccueil.swift'));
  const dessinId = String(r.get('Essai/Humalis/Dessin.swift'));
  const stylesId = new Map([...dessinId.matchAll(/static let (s\d+) = StyleHumalis\.lire\(#"(.*?)"#\)/g)].map((m) => [m[1]!, JSON.parse(m[2]!) as { fo?: { c: number[] }[] }]));
  const ligne = pageId.split('\n')[pageId.split('\n').findIndex((l) => l.includes('Text(verbatim: "En direct")')) - 1]!;
  it('le point dépend de « actif » : gris en pause, vert sinon', () => {
    expect(pageId).toContain('accessibilityIdentifier("bouton_reprendre")');
    expect(ligne).toContain('actif');
    const fonds = [...ligne.matchAll(/StylesDessines\.(s\d+)/g)].map((m) => stylesId.get(m[1]!)?.fo?.[0]?.c.join(','));
    expect(fonds).toContain('0,1,0,1');
    expect(fonds).toContain('0.502,0.502,0.502,1');
  });
});
