import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { programme } from './analyse/aide.js';

/**
 * Dans une page dessinée, un composant qui garde des données (variable, calcul, événement, champ, formulaire) suit le CSS comme
 * le reste : chaque appel a la vue dessinée pour l'endroit où il est, et deux appels de même dessin partagent la même.
 */
const CSS = `
.clair button{color:#112233}.sombre button{color:#445566}.carte{padding:10px;background:#ffffff}
.carte:first-child{padding:20px}.clair>.carte{margin:3px}.clair{padding:1px}
.compte{font-size:30px}label input{border:1px solid #00ff00}
@media(max-width:700px){.compte{font-size:20px}}
`;
const projet = (...lignes: string[]) => {
  const c = compiler(programme('utiliser style "./site.css"', '', ...lignes));
  expect(c.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  const r = genererProjetApple(c.application!, { nom: 'essai', source: 'e.humalis', fichiersStyle: new Map([['./site.css', CSS]]) });
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  const noms = [...r.fichiers.keys()].filter((n) => n.startsWith('Essai/Composants/')).map((n) => n.slice('Essai/Composants/'.length, -'.swift'.length)).sort();
  const lire = (n: string) => String(r.fichiers.get(`Essai/${n}.swift`));
  const styles = new Map([...lire('Humalis/Dessin').matchAll(/static let (s\d+) = StyleHumalis\.lire\(#"(.*?)"#\)/g)].map((m) => [m[1]!, JSON.parse(m[2]!) as Record<string, unknown>]));
  /** Le style (iPhone, largeur d'écran la plus petite) de l'élément nommé ainsi. */
  const style = (code: string, id: string) => {
    const avant = code.slice(0, code.lastIndexOf(`Humalis("${id}")`) < 0 ? code.lastIndexOf(`"${id}"`) : code.lastIndexOf(`Humalis("${id}")`));
    return styles.get([...avant.matchAll(/\.itemHumalis\((?:varianteHumalis\()?(?:rangHumalis\([^,]+, [^,]+, )?StylesDessines\.(s\d+)/g)].at(-1)![1]!)!;
  };
  return { noms, lire, style, avertissements: r.diagnostics.map((d) => d.message) };
};
const COMPTEUR = ['composant "Compteur" :', '>parametre nom', '>variable n = 0', '>calcul double = n * 2', '>bloc avec style "carte" :', '>>texte "{nom} {double}" avec style "compte"', '>>bouton "Plus"', '>>champ "Ville"', '>quand l\'utilisateur clique sur "Plus" :', '>>changer n par n + 1', ''];
const PAGE = ['page "accueil" dessinee pour 1440 par 900 :', '>titre "Essai"'];

describe('Apple, page dessinée : un composant qui garde des données suit le CSS', () => {
  it('son contenu est dessiné, et son état reste dans sa vue', () => {
    const { noms, lire, style } = projet(...COMPTEUR, ...PAGE, '>bloc avec style "clair" :', '>>texte "avant"', '>>Compteur avec nom "a"');
    expect(noms).toEqual(['ComposantCompteurDessin1']);
    const vue = lire('Composants/ComposantCompteurDessin1');
    expect(vue).toContain('struct ComposantCompteurDessin1: View {');
    expect(vue).toMatch(/@State private var n: Double = 0/);
    expect(vue).toMatch(/private func quandCliquePlus\(\)/);
    expect(vue).toContain('SaisieDessineeHumalis(');
    expect(vue).not.toMatch(/\.buttonStyle\(\.bordered\)|VStack\(/);
    expect(style(vue, 'bouton_plus').c).toEqual([0.067, 0.133, 0.2, 1]);
    expect(lire('Pages/PageAccueil')).toContain('ComposantCompteurDessin1(nom: "a")');
  });
  it('chaque endroit a son dessin ; deux endroits de même dessin partagent la même vue', () => {
    const { noms, lire, style } = projet(...COMPTEUR, ...PAGE, '>bloc avec style "clair" :', '>>texte "x"', '>>Compteur avec nom "a"', '>>Compteur avec nom "b"', '>bloc avec style "sombre" :', '>>texte "x"', '>>Compteur avec nom "c"');
    expect(noms).toEqual(['ComposantCompteurDessin1', 'ComposantCompteurDessin2']);
    expect(style(lire('Composants/ComposantCompteurDessin2'), 'bouton_plus').c).toEqual([0.267, 0.333, 0.4, 1]);
    const page = lire('Pages/PageAccueil');
    expect(page.match(/ComposantCompteurDessin1\(nom: "[ab]"\)/g)!.length).toBeGreaterThanOrEqual(2);
    expect(page).toContain('ComposantCompteurDessin2(nom: "c")');
  });
  it('un composant à état dans un autre, dans un composant simple, sous une condition et dans « selon »', () => {
    const { noms, lire } = projet(...COMPTEUR, 'composant "Groupe" :', '>variable ouvert = vrai', '>si ouvert :', '>>Compteur avec nom "dedans"', '>bouton "Fermer"', '>quand l\'utilisateur clique sur "Fermer" :', '>>changer ouvert par faux', '', 'composant "Simple" :', '>parametre p', '>bloc avec style "sombre" :', '>>Compteur avec nom p', '',
      ...PAGE, '>variable etat = "a"', '>bloc avec style "clair" :', '>>Groupe', '>>Simple avec p "s"', '>selon etat :', '>>cas "a" :', '>>>Compteur avec nom "selon"', '>>sinon :', '>>>texte "rien"');
    expect(noms.filter((n) => !/Dessin\d+$/.test(n))).toEqual([]);
    expect(lire('Composants/ComposantGroupeDessin1')).toMatch(/ComposantCompteurDessin\d+\(nom: "dedans"\)/);
    expect(lire('Pages/PageAccueil')).toMatch(/ComposantCompteurDessin\d+\(nom: p\)/);
    expect(lire('Pages/PageAccueil')).toMatch(/ComposantCompteurDessin\d+\(nom: "selon"\)/);
    for (const n of noms) expect(lire(`Composants/${n}`)).not.toContain('⟦');
  });
  it('dans une liste, la première ligne a son style : la place de la ligne arrive au composant', () => {
    const { noms, lire } = projet(...COMPTEUR, ...PAGE, '>bloc avec style "clair" :', '>>pour chaque p dans ["a", "b", "c"] :', '>>>Compteur avec nom p');
    expect(noms).toEqual(['ComposantCompteurDessin1']);
    const vue = lire('Composants/ComposantCompteurDessin1');
    expect(vue).toContain('let placeDessin: (Int, Int)');
    expect(vue).toContain('rangHumalis(placeDessin.0, placeDessin.1, ');
    expect(lire('Pages/PageAccueil')).toContain('ComposantCompteurDessin1(placeDessin: (indexP, totalP), nom: p)');
  });
  it('un composant récursif ne tourne pas sans fin, et la profondeur non dessinée est dite', () => {
    const { noms, avertissements } = projet('composant "Branche" :', '>parametre niveau', '>variable ouvert = vrai', '>texte "niveau {niveau}"', '>si ouvert et niveau est inferieur a 3 :', '>>Branche avec niveau niveau + 1', '>bouton "Plier"', '>quand l\'utilisateur clique sur "Plier" :', '>>changer ouvert par non ouvert', '', ...PAGE, '>Branche avec niveau 1');
    expect(noms.length).toBeLessThan(12);
    expect(avertissements.filter((a) => a.includes('Branche'))).toHaveLength(1);
  });
  it('hors d’une page dessinée, rien ne change ; la vue ordinaire n’est écrite que si elle sert', () => {
    const deux = projet(...COMPTEUR, ...PAGE, '>Compteur avec nom "a"', '', 'page "autre" :', '>titre "Autre"', '>Compteur avec nom "b"');
    expect(deux.noms).toEqual(['ComposantCompteur', 'ComposantCompteurDessin1']);
    expect(deux.lire('Pages/PageAutre')).toContain('ComposantCompteur(nom: "b")');
  });
});
