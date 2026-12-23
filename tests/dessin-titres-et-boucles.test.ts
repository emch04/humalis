/**
 * Page dessinée : le rang d'un titre et « :has(…) » à travers une boucle, comme sur le site. Un composant compte ses propres titres ;
 * une condition écrite dans une boucle, mais qui ne lit pas la ligne, vaut aussi pour ce qui entoure la boucle.
 */
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';

const TITRES = `utiliser style "./page.css"

composant "Carte" :
    titre "Carte un"
    titre "Carte deux"

page "accueil" en pleine fenetre dessinee pour 1440 par 900 :
    Carte
    titre "Page un"
    titre "Page deux"
`;
const boucle = (condition: string) => `utiliser style "./page.css"

page "accueil" en pleine fenetre dessinee pour 1440 par 900 :
    variable lieu = ""
    bouton "Changer"
    quand l'utilisateur clique sur "Changer" :
        changer lieu par "b"
    bloc avec style "cadre" :
        pour chaque tour dans ["{lieu} a"] :
            si ${condition} :
                bloc avec style "liste" :
                    texte "x"
`;
const CSS = 'h1 { font-size:31px; }\nh2 { font-size:17px; }\n.cadre { display:grid; }\n.cadre:has(.liste) { display:flex; flex-direction:column; }';

const options = { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./page.css', CSS]]) } as never;
const application = (source: string) => {
  const { application: lue, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return lue!;
};
const fichiers = (source: string) => [...genererProjetAndroid(application(source), options).fichiers].map(([c, t]) => [c, String(t)] as const);
/** Le style JSON de chaque nom « sN » de la table. */
const table = (source: string) => {
  const styles = fichiers(source).find(([c]) => c.endsWith('StylesDessines.kt'))![1];
  const lignes = [...styles.matchAll(/^ {8}"(.*)",$/gm)].map((m) => JSON.parse(m[1]!.replaceAll('\\"', '"')) as { t?: number; d?: string });
  return new Map([...styles.matchAll(/val (s\d+): StyleDessine get\(\) = lire\((\d+)\)/g)].map((m) => [m[1]!, lignes[Number(m[2])]!]));
};

describe('page dessinée : titres et boucles', () => {
  it('un composant compte ses propres titres : celui de la page reste le premier', () => {
    const t = table(TITRES);
    const taille = (texte: string) => {
      const code = fichiers(TITRES).map(([, c]) => c).find((c) => c.includes(`"${texte}"`) && c.includes('TexteDessine('))!;
      const avant = code.slice(0, code.indexOf(`"${texte}"`));
      return t.get([...avant.matchAll(/StylesDessines\.(s\d+)/g)].at(-1)![1]!)!.t;
    };
    expect(['Carte un', 'Carte deux', 'Page un', 'Page deux'].map(taille)).toEqual([31, 17, 31, 17]);
  });

  const cadre = (condition: string) => {
    const t = table(boucle(condition));
    const ligne = fichiers(boucle(condition)).find(([c]) => c.endsWith('PageAccueil.kt'))![1].split('\n').find((l) => [...l.matchAll(/StylesDessines\.(s\d+)/g)].some((m) => t.get(m[1]!)?.d === 'grid'));
    return ligne?.replace(/StylesDessines\.(s\d+)/g, (_, s: string) => t.get(s)!.d!) ?? '';
  };
  it('« :has(…) » suit une condition écrite dans une boucle', () => {
    expect(cadre('lieu est different de ""')).toMatch(/if \(!egal\(lieu, ""\)\) [^;]*flex[^;]* else [^;]*grid/);
  });
  it('une condition qui lit la ligne reste dans sa boucle', () => {
    expect(cadre('tour est different de ""')).not.toMatch(/tour/);
  });
  it('Windows et Apple aussi', () => {
    const app = application(boucle('lieu est different de ""'));
    const tout = (f: Map<string, unknown>) => [...f.values()].map(String).join('\n');
    expect(tout(genererProjetWindows(app, options).fichiers as Map<string, unknown>)).toMatch(/Dessin\.Boite\(\s*\(\) => \(.*lieu\.Lire\(\).*\? /);
    expect(tout(genererProjetApple(app, options).fichiers as Map<string, unknown>)).toMatch(/BoiteHumalis\(.*lieu.*\? /);
  });
});
