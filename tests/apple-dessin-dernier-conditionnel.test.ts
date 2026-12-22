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

/**
 * La fin d'une carte écrite sous plusieurs conditions, l'une dans l'autre, ou dans un composant : l'élément d'avant n'est le dernier
 * que si rien ne se montre après lui. Au-delà de quelques conditions, il passait pour le dernier et perdait sa marge du haut.
 */
describe('« :last-child » et des conditions l’une dans l’autre', () => {
  const carte = (...fin: string[]) => programme('utiliser style "./page.css"', '', 'composant "Retour" :', '>parametre courant', '>bouton "Revenir"', '', 'composant "Carte" :', '>parametre cle', '>parametre formule', '>parametre payable',
    '>bloc avec style "carte" :', '>>bloc avec style "inclus" :', '>>>texte "Inclus"',
    '>>si cle est egal a formule :', '>>>texte "Actuelle"', '>>sinon :', '>>>si cle est egal a "gratuit" :', '>>>>si formule est egal a "essai" :', '>>>>>texte "Après"', '>>>>sinon :', '>>>>>Retour avec courant formule',
    '>>>sinon :', ...fin, '', 'page "accueil" dessinee pour 1200 par 760 :', '>variable formule = "pro"', '>variable payable = vrai', '>titre "T"', '>Carte avec cle "gratuit" et formule formule et payable payable');
  const inclus = (source: string) => {
    const r = compiler(source);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    const f = genererProjetApple(r.application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./page.css', '.carte{display:flex;flex-direction:column}.inclus{flex:1;margin:10px 0 18px}.carte > :last-child{margin-top:auto}']]) }).fichiers;
    const marges = new Map([...String(f.get('Essai/Humalis/Dessin.swift')).matchAll(/static let (s\d+) = StyleHumalis\.lire\(#"(.*?)"#\)/g)].map((m) => [m[1]!, (JSON.parse(m[2]!) as { ma?: unknown[] }).ma?.[0]]));
    const code = String(f.get('Essai/Pages/PageAccueil.swift'));
    const ligne = code.split('\n').find((l) => l.includes('BoiteHumalis(') && [...l.matchAll(/StylesDessines\.(s\d+)/g)].some((m) => (marges.get(m[1]!) as { p?: number })?.p === 10))!;
    return { ligne, marges: [...new Set([...ligne.matchAll(/StylesDessines\.(s\d+)/g)].map((m) => JSON.stringify(marges.get(m[1]!))))] };
  };
  it('toujours suivi : il garde sa marge, sans condition', () => {
    const { ligne, marges } = inclus(carte('>>>>bouton "Choisir"'));
    expect(marges).toEqual(['{"p":10}']);
    expect(ligne).not.toContain('?');
  });
  it('suivi sauf dans un cas : la condition exacte, une seule fois', () => {
    const { ligne, marges } = inclus(carte('>>>>si payable :', '>>>>>bouton "Choisir"'));
    expect(marges.sort()).toEqual(['"auto"', '{"p":10}']);
    expect(ligne).toContain('payable');
    expect(ligne.match(/ \? /g)).toHaveLength(1);
  });
});
