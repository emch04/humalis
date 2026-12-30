/** Pages dessinées : ce qui se voit quand une image manque, pendant un défilement, et sous la souris. */
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { compilerCompose, manqueCompose } from './aide-compose.js';

const SOURCE = `utiliser style "./e.css"

page "accueil" dessinee pour 700 par 500 :
    titre "Accueil"
    image "https://exemple.org/absente.png" avec description "Photo du campus"
    bouton icone "corbeille" avec nom "Supprimer"
    quand l'utilisateur clique sur "Supprimer" :
        afficher "Supprimé"
    bloc avec style "liste" :
        texte "Un"
    bloc avec style "liste muette" :
        texte "Deux"
`;
const produire = (generer: unknown) => {
  const { application, diagnostics } = compiler(SOURCE);
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return new Map([...(generer as (a: unknown, o: unknown) => { fichiers: Map<string, unknown> })(application, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', '.liste{height:80px;overflow-y:auto}.muette{scrollbar-width:none}']]) }).fichiers].map(([c, t]) => [c, String(t)]));
};
const lire = (f: Map<string, string>, fin: string) => [...f].find(([c]) => c.endsWith(fin))![1];

describe('Android', () => {
  const f = produire(genererProjetAndroid);
  it('la barre paraît pendant le défilement, sauf « scrollbar-width: none »', () => {
    expect(lire(f, '/Dessin.kt')).toMatch(/if \(!style\.sansBarre\) m = m\.barreQuiDefile\(etat, x\.z, style, style\.defileCote\)/);
    expect([...f.values()].join('').replaceAll('\\"', '"')).toMatch(/"sn":true/);
  });
  it('un bouton nommé montre son nom sous la souris', () => { expect(lire(f, '/Dessin.kt')).toMatch(/contenu\(\); BulleDuNom\(nom, /); });
  it.skipIf(manqueCompose())('le Kotlin produit se compile', () => { expect(compilerCompose(f)).toEqual([]); }, 300_000);
});
it('Apple et Windows : une image manquante laisse sa description', () => {
  expect([...produire(genererProjetApple).values()].find((t) => t.includes('struct ImageDistanteHumalis') || t.includes('Image(systemName: "photo")'))).toMatch(/else if echec \{\s+HStack\(spacing: 8\) \{\s+Image\(systemName: "photo"\)\s+if !description\.isEmpty \{ Text\(verbatim: description\)/);
  const cs = [...produire(genererProjetWindows).values()].find((t) => t.includes('class ImageHumalis'))!;
  expect(cs).toContain('if (description.Length > 0) image.Manque = description;');
  expect(cs).toContain('ImagesHumalis.Poser(image, uri, telechargeur, Manquer)');
});
