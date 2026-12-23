/**
 * Trois règles de la cascade qu'un dessin doit suivre comme un navigateur. Les valeurs attendues sont celles de Chromium pour la
 * même page : le champ hérite du texte de son <label>, une case perd sa marge d'usine, la grille garde sa transparence.
 */
import { describe, expect, it } from 'vitest';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';

const { application } = compiler(`utiliser style "./page.css"

page "accueil" en pleine fenetre dessinee pour 1440 par 900 :
    formulaire "Entrer" :
        champ "Nom"
        case a cocher "Rester"
    graphique en courbe [3, 5, 2] avec couleur rouge et description "Les erreurs"
`);
const css = `form label { font-size:14px; line-height:20px; }
form input { margin:0; font-size:16px; line-height:22px; }
.humalis-graphique-grille { stroke:#dddddd; }`;
const styles = [...genererProjetWindows(application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./page.css', css]]) } as never).fichiers].filter(([c]) => c.endsWith('StylesDessines.cs')).flatMap(([, t]) => [...String(t).matchAll(/Lire\("(.*)"\)/g)].map((m) => JSON.parse(m[1]!.replaceAll('\\"', '"')) as Record<string, any>));

describe('page dessinée : la cascade d’un navigateur', () => {
  it('« font: inherit » du site (« .humalis-champ input ») passe devant « form input »', () => {
    const champ = styles.find((s) => s.bd?.[0]?.[1]?.[0] === 0.541 && s.pa?.[0] === 8)!;
    expect([champ.t, champ.lp]).toEqual([14, 20]);
  });
  it('« margin: 0 » du projet passe devant la marge d’usine d’une case, au sélecteur pourtant plus précis', () => {
    expect(styles.some((s) => s.ma?.[0]?.p === 3 && s.ma?.[3]?.p === 4)).toBe(false);
  });
  it('« stroke » du projet garde le « stroke-opacity » du site', () => {
    expect(styles.map((s) => s.st).filter(Boolean)).toContainEqual([0.867, 0.867, 0.867, 0.15]);
  });
});
