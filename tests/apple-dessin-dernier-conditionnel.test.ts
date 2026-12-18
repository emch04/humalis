import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';

/**
 * Défaut 76, suite : « .lieu > p:last-child { text-align:right } » visait la date, alors qu'un bouton la suit quand
 * « present » est vrai (dans le Coffre, le composant AfficherVersion, sous « si v.valeurPresente »). Sur le web, la date
 * n'est la dernière que si le bouton est absent : son style suit la condition.
 */
const SOURCE = programme('utiliser style "./page.css"', '', 'page "accueil" dessinee pour 390 par 800 :', '>variable present = vrai', '>titre "Coffre"',
  '>bloc avec style "lieu" :', '>>texte "Version 12"', '>>texte "13 novembre 2025"', '>>si present :', '>>>bouton "Afficher"');
const CSS = '.lieu { display:flex; gap:12px; }\n.lieu > p:last-child { text-align:right; }';

const c = compiler(SOURCE);
const { fichiers } = genererProjetApple(c.application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./page.css', CSS]]) });
const page = String(fichiers.get('Essai/Pages/PageAccueil.swift'));
const dessin = String(fichiers.get('Essai/Humalis/Dessin.swift'));
const styles = new Map([...dessin.matchAll(/static let (s\d+) = StyleHumalis\.lire\(#"(.*?)"#\)/g)].map((m) => [m[1]!, JSON.parse(m[2]!) as { ta?: string }]));
const lignes = page.split('\n');
const date = lignes[lignes.findIndex((l) => l.includes('Text(verbatim: "13 novembre 2025")')) + 1]!;

describe('« :last-child » suit la condition du frère qui le suit', () => {
  it('compile', () => expect(c.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]));

  it('la date dépend de « present » : à droite seulement sans le bouton', () => {
    expect(date).toContain('present');
    const alignements = [...date.matchAll(/StylesDessines\.(s\d+)/g)].map((m) => styles.get(m[1]!)?.ta ?? 'gauche');
    expect(alignements).toContain('e');
    expect(alignements).toContain('gauche');
  });
});

/** La condition du frère lit un « calcul » local déclaré après l'élément : elle n'est pas lisible là, Swift la refuserait. */
describe('« :last-child » et un calcul local déclaré plus loin', () => {
  const source = programme('utiliser style "./page.css"', '', 'page "accueil" dessinee pour 390 par 800 :', '>variable chiffres = [1, 2]', '>titre "Alertes"',
    '>bloc avec style "lieu" :', '>>texte "Erreurs"', '>>calcul chiffre_lu = nombre de chiffres', '>>si chiffre_lu est superieur a 1 :', '>>>bouton "Voir"');
  const r = compiler(source);
  const f = genererProjetApple(r.application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./page.css', CSS]]) }).fichiers;
  const p = String(f.get('Essai/Pages/PageAccueil.swift')).split('\n');
  const ligne = p[p.findIndex((l) => l.includes('Text(verbatim: "Erreurs")')) + 1]!;
  it('compile, et le texte ne lit pas le calcul déclaré après lui', () => {
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(ligne).not.toContain('chiffreLu');
  });
});
