import { describe, expect, it } from 'vitest';
import { compiler } from '../../src/compilateur.js';
import { CssExact } from '../../src/cibles/commun/css-exact.js';
import { baseDuSite } from '../../src/cibles/commun/base-du-dessin.js';
import { enBoitesDuSite } from '../../src/cibles/commun/tableaux-dessines.js';

describe('CssExact : mémoire des variantes face à l’OS courant et à container-type sous @media', () => {
  it('resoudreVariantes garde windows:classe quand fenetreMinimale tombe sur un palier de font-size fluide', () => {
    const src = `utiliser style "./e.css"

page "accueil" en pleine fenetre dessinee pour 1280 par 820 :
    titre "Bonjour"
    texte "Détail" avec style "windows:alerte"
`;
    const css = `
h1 { font-size: calc(0.5px + 10vw); }
.alerte { color: #ff0000; }
`;
    const { application, diagnostics } = compiler(src);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const app = enBoitesDuSite(application!, 'windows');
    const ecran = app.ecrans[0]!;
    const dessin = ecran.dessin!;

    const faire = () => {
      const x = new CssExact([{ css }], new Set(), baseDuSite(app)) as any;
      x.fenetreLibre = true;
      x.fenetreMinimale = 360;
      x.memeForme = (c: string[]) => c;
      x.choixDeVariante = (l: string[]) => (new Set(l).size === 1 ? l[0] : `‹${l.join('¦')}›`);
      return x;
    };
    const A = faire();
    const V = A.variantes('windows', dessin);
    const toutes = A.resoudreVariantes(ecran.vue, dessin, 'windows');
    const lire = (x: any, code: string | undefined, i: number): string =>
      code === undefined ? '-' : (code.startsWith('‹') ? code.slice(1, -1).split('¦')[i]! : code).replace(/StylesDessines\.s\d+/g, (c) => x.jsonDuStyle(c));

    V.forEach((v: any, i: number) => {
      const B = faire();
      B.courant.os = 'windows';
      const l = B.largeurUtile(v.largeur, ecran.vue, 'page', 'windows');
      const seule = B.resoudre(ecran.vue, { largeur: l, hauteur: dessin.hauteur }, 'page', 'windows', v.sombre, v.portrait, v.hauteur);
      for (const [n, e] of seule.toutes()) {
        expect(lire(A, toutes.de(n)?.code, i)).toBe(lire(B, e.code, 0));
      }
    });
  });

  it('resoudreVariantes suit un container-type déclaré sous @media de largeur (min-width et max-width) comme un calcul neuf', () => {
    const src = `utiliser style "./e.css"

page "accueil" en pleine fenetre dessinee pour 1280 par 820 :
    bloc avec style "boite" :
        texte "Contenu" avec style "dedans"
`;
    for (const media of ['min-width: 701px', 'max-width: 700px']) {
      const css = `
@media (${media}) {
  .boite { container-type: inline-size; }
}
@container (max-width: 500px) {
  .dedans { color: #ff0000; }
}
`;
      const { application, diagnostics } = compiler(src);
      expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      const app = enBoitesDuSite(application!, 'apple');
      const ecran = app.ecrans[0]!;
      const dessin = ecran.dessin!;

      const faire = () => {
        const x = new CssExact([{ css }], new Set(), baseDuSite(app)) as any;
        x.fenetreLibre = true;
        x.memeForme = (c: string[]) => c;
        x.choixDeVariante = (l: string[]) => (new Set(l).size === 1 ? l[0] : `‹${l.join('¦')}›`);
        return x;
      };
      const A = faire();
      const V = A.variantes('macos', dessin);
      const toutes = A.resoudreVariantes(ecran.vue, dessin, 'macos');
      const lire = (x: any, code: string | undefined, i: number): string =>
        code === undefined ? '-' : (code.startsWith('‹') ? code.slice(1, -1).split('¦')[i]! : code).replace(/StylesDessines\.s\d+/g, (c) => x.jsonDuStyle(c));

      V.forEach((v: any, i: number) => {
        const B = faire();
        B.courant.os = 'macos';
        const l = B.largeurUtile(v.largeur, ecran.vue, 'page', 'macos');
        const seule = B.resoudre(ecran.vue, { largeur: l, hauteur: dessin.hauteur }, 'page', 'macos', v.sombre, v.portrait, v.hauteur);
        for (const [n, e] of seule.toutes()) {
          const t = toutes.de(n);
          const nb = Math.max(t?.selon?.cas.length ?? 1, e.selon?.cas.length ?? 1);
          const casDe = (x: any, ent: any, idx: number) =>
            ent?.selon ? ent.selon.cas.map((c: string) => lire(x, c, idx)) : Array.from({ length: nb }, () => lire(x, ent?.code, idx));
          expect(casDe(A, t, i), `${media} largeur ${v.largeur}`).toEqual(casDe(B, e, 0));
        }
      });
    }
  });
});
