/**
 * « largeur reglable » dans les applications. Une page dessinée suit son CSS ; ailleurs, le bord se glisse quand le bloc est posé
 * directement dans une « ligne » : elle place le bloc à la largeur choisie, et son voisin sur la place qui reste.
 */
import type { Application, NoeudVue } from '../../ri/types.js';

type Bloc = Extract<NoeudVue, { type: 'bloc' }>;

/** Les blocs réglables qu'une ligne contient directement. */
export const reglablesDeLaLigne = (ligne: Bloc): Bloc[] =>
  ligne.genre === 'ligne' && ligne.corps.length > 1 ? ligne.corps.filter((n): n is Bloc => n.type === 'bloc' && n.largeurReglable !== undefined) : [];

/** La ligne du programme des blocs réglables dont le bord ne se glisse pas, hors des pages dessinées. */
export function reglablesSansBord(application: Application): number[] {
  const dessinees = application.ecrans.some((e) => e.dessin);
  const vus = new Set<unknown>(), lignes: number[] = [];
  const parcourir = (o: unknown): void => {
    if (Array.isArray(o)) { o.forEach(parcourir); return; }
    if (!o || typeof o !== 'object') return;
    const n = o as Partial<Bloc>;
    if (n.type === 'bloc' && Array.isArray(n.corps)) {
      for (const b of reglablesDeLaLigne(n as Bloc)) vus.add(b);
      if (n.largeurReglable !== undefined && !vus.has(n)) lignes.push(n.ligne!);
    }
    Object.values(o).forEach(parcourir);
  };
  for (const e of application.ecrans) if (!e.dessin) parcourir(e.vue);
  // Un composant peut servir à une page dessinée : son bord y suit le CSS.
  if (!dessinees) for (const c of application.composants) parcourir(c.vue);
  return lignes;
}

/**
 * Le trait du bord réglable au repos, dans une page qui n'est pas dessinée : la dernière règle « .humalis-largeur::after » du projet
 * qui donne une opacité, seule ou sous une classe du bloc (« .liste > .humalis-largeur::after »), hors de tout « @media ».
 */
export function reposDuBord(css: string, classes: readonly string[]): number | undefined {
  const sans = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@[^{;]+\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '');
  let lue: number | undefined;
  for (const [, selecteurs, corps] of sans.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const visee = selecteurs!.split(',').some((s) => { const m = /^\s*(?:\.([\w-]+)\s*(?:>\s*|\s))?\.humalis-largeur::?after\s*$/.exec(s); return m !== null && (m[1] === undefined || classes.includes(m[1])); });
    const opacite = visee ? /(?:^|;)\s*opacity\s*:\s*([\d.]+)(%?)/.exec(corps!) : null;
    if (opacite) lue = Math.min(1, Number(opacite[1]) / (opacite[2] ? 100 : 1));
  }
  return lue;
}
