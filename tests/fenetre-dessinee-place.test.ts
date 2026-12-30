import { describe, expect, it } from 'vitest';
import { DESSIN_CS } from '../src/cibles/windows/bibliotheque/dessin.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';

/* « fenetre » dans une page dessinée est le <dialog> du site. Le navigateur le tient aux quatre bords (« inset: 0 ») : une marge
   du haut choisie et un bas « auto » la posent en haut. Vu sur un vrai Windows : elle restait au milieu, et une fenêtre plus haute
   que l'écran y perdait son bouton du bas. */
const SOURCE = 'page "a" dessinee pour 1280 par 820 :\n    fenetre "Recherche" avec style "r" :\n        texte "Bonjour"\n';
const boite = (css: string, generer: typeof genererProjetWindows) => {
  const { application } = compiler(SOURCE);
  const fichiers = (generer as (a: unknown, o: unknown) => { fichiers: Map<string, unknown> })({ ...application!, css: [css] }, { nom: 'Essai', source: 'a.humalis' }).fichiers;
  const tout = [...fichiers.values()].filter((v): v is string => typeof v === 'string').join('\n').replaceAll('\\"', '"').replaceAll('\\$', '$');
  return tout.split('\n').find((l) => l.includes('"la":{"p":321}')) ?? '';
};
const cibles = [['Windows', genererProjetWindows], ['Android', genererProjetAndroid], ['Apple', genererProjetApple]] as unknown as [string, typeof genererProjetWindows][];

describe('la place d’une fenêtre dessinée', () => {
  for (const [nom, generer] of cibles) {
    it(`${nom} : elle tient aux quatre bords, sauf ceux que le CSS choisit`, () => {
      const haut = boite('.r{width:321px;margin-top:12vh;margin-bottom:auto}', generer);
      expect(haut).toMatch(/"to":\{"p":0\}/);
      expect(haut).toMatch(/"bo":\{"p":0\}/);
      expect(haut).toMatch(/"ma":\[[^\]]*"auto"/);
      const coin = boite('.r{width:321px;position:fixed;inset:auto auto 82px 14px;margin:0}', generer);
      expect(coin).toMatch(/"bo":\{"p":82\}/);
      expect(coin).not.toMatch(/"to":\{"p":0\}/);
    });
  }
  it('Windows : plus haute que l’écran, elle défile, et garde une marge', () => {
    const i = DESSIN_CS.indexOf('public static FrameworkElement Fenetre(');
    const fenetre = DESSIN_CS.slice(i, DESSIN_CS.indexOf('\n    }\n', i));
    expect(fenetre).toMatch(/pile\.Children\.Add\(new ZoneDefilanteHumalis\(false\) \{ Content = [^}]*Coin\(boite\(\), Contre\(\), pose\.Lire\(\) as Size\?\)[^}]*\}[^}]*Focusable = false/);
    expect(fenetre).toMatch(/Hm = new MesureDessin \{ V = 100 \}/);
    expect(fenetre).toMatch(/v == "s" \? haut!\.Value : v == "c" \? 12 \* x\.Z : 0/);
  });
});
