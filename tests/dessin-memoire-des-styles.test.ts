import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { CssExact } from '../src/cibles/commun/css-exact.js';
import { baseDuSite } from '../src/cibles/commun/base-du-dessin.js';
import { enBoitesDuSite } from '../src/cibles/commun/tableaux-dessines.js';

/**
 * Le calcul des styles garde beaucoup de résultats d'une taille d'écran à l'autre. Un résultat repris à tort montre le style du téléphone
 * sur l'ordinateur, sans aucune erreur. Ici, des pages et des CSS tirés au hasard (toujours les mêmes, d'après la graine) : chaque façon de
 * voir la page, calculée avec la mémoire, doit donner ce que donne un calcul neuf. « GRAINE=… PAGES=… » pour chercher plus loin.
 */
const C = ['a', 'b', 'c', 'd', 'e'];
let g = 1; const rnd = () => { g = (g * 1103515245 + 12345) & 0x7fffffff; return g / 0x7fffffff; };
const un = <T,>(l: readonly T[]): T => l[Math.floor(rnd() * l.length)]!;
function page(): string {
  let n = 0, l = 'utiliser style "./e.css"\n\npage "accueil" en pleine fenetre dessinee pour 1280 par 820 :\n    variable x = faux\n    variable noms = ["u", "v", "w"]\n';
  const bloc = (p: number, ind: string) => {
    const k = 1 + Math.floor(rnd() * 3);
    for (let i = 0; i < k; i++) {
      const c = un(C), r = rnd(); n++;
      if (p < 3 && r < .4) { l += `${ind}bloc avec style "${c}" :\n`; bloc(p + 1, ind + '    '); }
      else if (r < .5) l += `${ind}texte "t${n}" avec style "${c}"\n`;
      else if (r < .58) l += `${ind}titre "t${n}"\n`;
      else if (r < .66) l += `${ind}bouton "b${n}" avec style "${c}"\n`;
      else if (r < .72) l += `${ind}champ "c${n}" avec style "${c}"\n`;
      else if (r < .77) l += `${ind}${un(["liste deroulante", "choix"])} "l${n}" parmi ["un", "deux"] avec style "${c}"\n`;
      else if (r < .82) l += `${ind}liste :\n${ind}    texte "l${n}"\n${ind}    texte "m${n}" avec style "${c}"\n`;
      else if (r < .88) l += `${ind}si x est vrai :\n${ind}    texte "s${n}" avec style "${c}"\n`;
      else if (r < .94) l += `${ind}pour chaque z dans noms :\n${ind}    texte "{z}" avec style "${c}"\n`;
      else l += `${ind}lien "k${n}" vers "accueil" avec style "${c}"\n`;
    }
  };
  bloc(0, '    ');
  return l;
}
const SEL = () => { const s = () => un([...C.map((c) => '.' + c), ...C.map((c) => '.' + c), 'p', 'button', 'input', 'select', 'a', 'li', 'ul', 'h1', 'div', 'option', 'option:checked', 'legend', 'label', 'input[type="radio"]', 'input[type="radio"]:checked', '.humalis-choix', 'fieldset']);
  let t = s(); if (rnd() < .3) t = `${s()}${un([' ', ' > ', ' + ', ' ~ '])}${t}`; if (rnd() < .28) t += un([':first-child', ':last-child', ':nth-child(even)', ':hover', ':active', ':focus-visible', ':checked', '::before', '::after', '::placeholder', '::selection', ':invalid', ':not(.a)', '.humalis-actif']); return t; };
const DECL = (s: string) => { const px = () => un(['0', '4px', '10px', '20px', '1em', '2vw', 'var(--m)', '5%']);
  const d = [() => `margin:${px()} 0`, () => `margin-top:${px()}`, () => `margin-bottom:${px()}`, () => `padding:${px()}`, () => `color:${un(['red', '#123456', 'light-dark(#111,#eee)', 'var(--c)'])}`, () => `background:${un(['#eee', 'blue', 'none'])}`, () => `display:${un(['flex', 'block', 'none', 'grid'])}`, () => `font-size:${un(['12px', '20px', '1.5em', 'clamp(12px,3vw,40px)'])}`, () => `overflow:hidden`, () => `--m:${un(['3px', '33px'])}`, () => `--c:${un(['green', 'pink'])}`, () => `position:absolute`, () => `border:1px solid red`, () => `font-weight:700`];
  return [...(/::(before|after)/.test(s) ? ['content:"x"'] : []), un(d)(), ...(rnd() < .4 ? [un(d)()] : [])].join(';'); };
const MED = ['(max-width:700px)', '(min-width:701px)', '(max-width:1100px)', '(prefers-color-scheme:dark)', '(max-width:700px) and (prefers-color-scheme:dark)', 'print', '(prefers-contrast:more)', '(orientation:portrait)', '(prefers-reduced-motion:reduce)', '(max-height:600px)'];
function css(): string { let t = ''; for (let i = 0, k = 4 + Math.floor(rnd() * 12); i < k; i++) { const s = SEL(), r = `${s}{${DECL(s)}}`; t += rnd() < .5 ? `@media ${un(MED)}{${r}}\n` : `${r}\n`; } return t; }
const lireAbsent = '{"d":"none"}';
const PAGES = Number(process.env.PAGES ?? 45);

describe('la mémoire du calcul des styles', () => {
  it.each(process.env.GRAINE ? [Number(process.env.GRAINE)] : [7, 4242, 90210])('graine %i : chaque taille d’écran a le style d’un calcul neuf', (graine) => {
    g = graine;
    let pages = 0, compares = 0, mauvais = 0;
    const motifs = new Map<string, { n: number; ex: string }>();
    while (pages < PAGES) {
      const depart = g, src = page(), f = css();
      const { application, diagnostics } = compiler(src);
      if (!application || diagnostics.some((d) => d.gravite === 'erreur')) continue;
      pages++;
      const os = un(['macos', 'ios', 'android', 'windows'] as const), app = enBoitesDuSite(application, os === 'macos' || os === 'ios' ? 'apple' : os), ecran = app.ecrans[0]!, dessin = ecran.dessin!;
      const faire = () => { const x = new CssExact([{ css: f }], new Set(), baseDuSite(app)) as any; x.fenetreLibre = true; x.memeForme = (c: string[]) => c;  x.choixDeVariante = (l: string[]) => (new Set(l).size === 1 ? l[0] : `‹${l.join('¦')}›`); return x; };
      const A = faire(); if (os === 'ios' || os === 'macos') { try { A.resoudreVariantes(ecran.vue, dessin, os === 'ios' ? 'macos' : 'ios'); } catch { /* rien */ } } const V = A.variantes(os, dessin);
      let toutes: any; toutes = A.resoudreVariantes(ecran.vue, dessin, os);
      const lire = (x: any, code: string | undefined, i: number): string => code === undefined ? '-' : (code.startsWith('‹') ? code.slice(1, -1).split('¦')[i]! : code).replace(/StylesDessines\.s\d+/g, (c) => x.jsonDuStyle(c));
      V.forEach((v: any, i: number) => {
        const B = faire(); const l = B.largeurUtile(v.largeur, ecran.vue, 'page', os);
        const seule = B.resoudre(ecran.vue, { largeur: l, hauteur: dessin.hauteur }, 'page', os, v.sombre, v.portrait, v.hauteur, { contraste: v.contraste, couleursForcees: v.couleursForcees, mouvementReduit: v.mouvementReduit, impression: v.impression });
        const cmp = (quoi: string, n: any, a?: string, b?: string) => { compares++; const p = lire(A, a, i), q = lire(B, b, 0); if (p !== q) { mauvais++; const cle = `${quoi} ${n.genre ?? n.type}`; const m = motifs.get(cle) ?? { n: 0, ex: `graine ${depart} os ${os} variante ${JSON.stringify(v)}\n${src}\n${f}\nAVEC ${p.slice(0, 500)}\nSANS ${q.slice(0, 500)}` }; m.n++; if (src.length + f.length < m.ex.length - 1100) m.ex = `graine ${depart} os ${os} variante ${JSON.stringify(v)}\n${src}\n${f}\nAVEC ${p.slice(0, 500)}\nSANS ${q.slice(0, 500)}`; motifs.set(cle, m); } };
        for (const [n, e] of seule.toutes()) { const t = toutes.de(n); cmp('code', n, t?.code, e.code); cmp('avant', n, t?.avant ?? lireAbsent, e.avant ?? lireAbsent); cmp('actif', n, t?.actif ?? t?.code, e.actif ?? e.code);
          if (e.selon && t?.selon && e.selon.cas.length === t.selon.cas.length) e.selon.cas.forEach((c: string, k: number) => cmp('cas', n, t.selon.cas[k], c)); }
        for (const [n, ps] of seule.toutesLesParties()) for (const [k, c] of ps) cmp('partie ' + k, n, toutes.partiesDe(n)?.get(k), c);
        cmp('fond', { genre: '' }, toutes.fond, seule.fond); cmp('page', { genre: '' }, toutes.page, seule.page);
      });
    }
    expect([...motifs].map(([k, m]) => `${k} : ${m.n}\n${m.ex}`)[0], `${mauvais} différences`).toBeUndefined();
    expect(compares).toBeGreaterThan(1000);
  }, 180_000);
});
