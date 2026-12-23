/** Pages dessinées : un bloc « position: fixed » passe sous le voisin dont le « z-index » est plus grand, et lui laisse ses touchers, comme dans un navigateur. */
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { CssExact } from '../src/cibles/commun/css-exact.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import type { NoeudVue } from '../src/ri/types.js';
import { compilerCompose, manqueCompose } from './aide-compose.js';

const bloc = (classes: string[], ...corps: NoeudVue[]): NoeudVue => ({ type: 'bloc', genre: 'bloc', options: [], classes, corps, ligne: 1 }) as NoeudVue;
const VOILE = '.voile{position:fixed;inset:0;z-index:29}.tete{position:sticky;top:0;z-index:30}';
function enPlace(css: string, vue: (voile: NoeudVue) => NoeudVue[], os: 'ios' | 'android' | 'windows' = 'android') {
  const voile = bloc(['voile']), exact = new CssExact([{ css }], new Set()), lu = exact.resoudre(vue(voile), { largeur: 402, hauteur: 874 }, 'page', os);
  return { ep: (JSON.parse(exact.table.find((t) => lu.de(voile)!.code.endsWith(`.${t.nom}`))!.json) as { ep?: true }).ep, notes: [...exact.nonRepris.keys()].join() };
}

describe('le CSS', () => {
  it.each(['android', 'windows'] as const)('%s : sous un voisin plus haut, il reste à sa place dans la page', (os) => {
    expect(enPlace(VOILE, (v) => [bloc(['tete']), v, bloc(['contenu'])], os).ep).toBe(true);
  });
  it('sinon il est posé devant tout, comme avant', () => {
    expect(enPlace(VOILE.replace('30', '20'), (v) => [bloc(['tete']), v]).ep).toBeUndefined();
    expect(enPlace(VOILE, (v) => [v, bloc(['contenu'])]).ep).toBeUndefined();
    // Apple garde déjà chaque bloc à sa place.
    expect(enPlace(VOILE, (v) => [bloc(['tete']), v], 'ios').ep).toBeUndefined();
  });
  it('dans un bloc que la suite recouvrirait, ou qui coupe, il reste devant, et le rapport le dit', () => {
    const suivi = enPlace(VOILE, (v) => [bloc(['cadre'], bloc(['tete']), v), bloc(['contenu'])]);
    expect([suivi.ep, /z-index/.test(suivi.notes)]).toEqual([undefined, true]);
    expect(enPlace(`${VOILE}.cadre{overflow:hidden}`, (v) => [bloc(['cadre'], bloc(['tete']), v)]).ep).toBeUndefined();
    expect(enPlace(VOILE, (v) => [bloc(['cadre'], bloc(['tete']), v)]).ep).toBe(true);
  });
});

const { application } = compiler(`utiliser style "./e.css"

page "accueil" en pleine fenetre dessinee pour 1440 par 900 :
    variable dit = "rien"
    bloc avec style "tete" :
        titre "Accueil"
        bouton "Menu" avec nom "menu"
        quand l'utilisateur clique sur "menu" :
            changer dit par "menu"
    bloc avec style "voile" :
        texte ""
    texte dit
`);
const options = { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', VOILE]]) };
describe('les cibles', () => {
  const android = new Map([...genererProjetAndroid(application!, options).fichiers].map(([c, t]) => [c, String(t)]));
  it('Android : posé dans la page, à la place que l’écran lui donne', () => {
    const dessin = [...android].find(([c]) => c.endsWith('/Dessin.kt'))![1];
    expect(dessin).toContain('if (style.fx && !style.enPlace && page != null)');
    expect(dessin).toMatch(/s\?\.fx == true && s\.enPlace/);
  });
  it.skipIf(manqueCompose())('Android : le Kotlin produit se compile', () => { expect(compilerCompose(android)).toEqual([]); }, 300_000);
  it('Windows : pareil', () => {
    expect(String(genererProjetWindows(application!, options).fichiers.get('Humalis/Dessin.cs'))).toMatch(/is \{ Fx: true, EnPlace: false \}/);
  });
});
