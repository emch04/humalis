/** Les images d'une page « dessinee pour » : les mêmes cas pour Windows et Android, et la place que Chromium leur donne. */
import { CssExact } from '../src/cibles/commun/css-exact.js';
import { playwright } from './revue-400/aide-z7.js';

export type Taille = readonly [number, number];
export const TAILLES: readonly Taille[] = [[1, 1], [80, 40], [900, 300], [200, 900], [1200, 1600]];
/** Le CSS de la boîte (`b`), de l'image (`i`) et de la légende qui la suit (`l`). La boîte a 450 points de large. */
export const CAS: Record<string, string> = {
  'une figure dans une colonne, à gauche': '.b{display:flex;flex-direction:column;align-items:flex-start;gap:5px;margin:10px 0 14px}.i{display:block;max-width:420px;max-height:300px;object-fit:contain}',
  'une figure dans une colonne, centrée': '.b{display:flex;flex-direction:column;align-items:center}.i{display:block;max-width:420px;max-height:300px}',
  'un bloc ordinaire': '.b{padding:12px}.i{display:block;max-width:100%;max-height:260px}',
  'un bloc ordinaire, sans limite de hauteur': '.i{display:block;max-width:400px}',
  'une largeur choisie': '.i{display:block;width:180px}',
  'une hauteur choisie, avec un bord et un espace intérieur': '.b{display:flex;flex-direction:column;align-items:flex-start}.i{display:block;height:120px;max-width:100%;padding:6px;border:2px solid #000}',
  'une largeur et une hauteur choisies': '.i{display:block;width:120px;height:90px;object-fit:cover}',
  'une grille': '.b{display:grid;grid-template-columns:1fr;gap:8px}.i{display:block;max-width:100%;max-height:200px}',
  'au moins une taille': '.i{display:block;min-width:60px;max-width:400px;max-height:300px}',
};
const COMMUN = '*{box-sizing:border-box}.l{height:20px;width:70px}';
const noeud = (classe: string, corps: unknown[] = []) => ({ type: 'bloc', genre: 'bloc', options: [], classes: [classe], corps, ligne: 1 });

/** Le style de la boîte, de l'image et de la légende, tel que cette cible le reçoit. */
export const styles = (cible: 'windows' | 'android') => Object.fromEntries(Object.entries(CAS).map(([nom, css]) => {
  const exact = new CssExact([{ css: COMMUN + css }], new Set());
  const [image, legende] = [noeud('i'), noeud('l')], boite = noeud('b', [image, legende]);
  const lu = exact.resoudre([boite] as never, { largeur: 450, hauteur: 700 }, 'page', cible);
  const json = (n: unknown) => exact.table.find((t) => lu.de(n as never)!.code.endsWith(`.${t.nom}`))!.json;
  return [nom, [boite, image, legende].map(json)];
}));

/** « cas|taille|élément » : sa place dans Chromium (x, y, largeur, hauteur). */
export async function placesDuNavigateur(): Promise<Map<string, number[]>> {
  const attendues = new Map<string, number[]>();
  const nav = await playwright()!.chromium.launch(), page = await nav.newPage({ viewport: { width: 450, height: 700 } });
  for (const [nom, css] of Object.entries(CAS)) for (const [l, h] of TAILLES) {
    const svg = encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${l}" height="${h}" viewBox="0 0 ${l} ${h}"/>`);
    await page.setContent(`<!doctype html><style>body{margin:0;display:flow-root}::-webkit-scrollbar{display:none}${COMMUN}${css}</style><div class="b" data-n="boite"><img class="i" data-n="image" src="data:image/svg+xml,${svg}"><div class="l" data-n="legende"></div></div>`);
    const lus: [string, number[]][] = await page.evaluate(async () => {
      const d = (globalThis as any).document;
      await d.querySelector('img').decode().catch(() => {});
      return [['page', [0, 0, 450, d.body.getBoundingClientRect().height]], ...[...d.querySelectorAll('[data-n]')].map((e: any) => { const r = e.getBoundingClientRect(); return [e.dataset.n, [r.x, r.y, r.width, r.height]]; })];
    });
    for (const [n, cadre] of lus) attendues.set(`${nom}|${l}x${h}|${n}`, cadre);
  }
  await nav.close();
  return attendues;
}

/** Ce qui s'écarte de Chromium, pour un cas et une taille ; `places` : « cas|taille|arrivée tard|élément ». */
export function ecarts(places: Map<string, number[]>, attendues: Map<string, number[]>, nom: string, taille: string): string[] {
  const lus: string[] = [];
  for (const tard of ['non', 'tard']) for (const n of ['page', 'boite', 'image', 'legende']) {
    const lu = places.get(`${nom}|${taille}|${tard}|${n}`), voulu = attendues.get(`${nom}|${taille}|${n}`)!;
    if (!lu || Math.max(...lu.map((v, i) => Math.abs(v - voulu[i]!))) >= 0.6) lus.push(`${n}${tard === 'tard' ? ' (arrivée tard)' : ''} : ${lu} au lieu de ${voulu}`);
  }
  return lus;
}
export const CHAQUE = Object.keys(CAS).flatMap((nom) => TAILLES.map(([l, h]) => [nom, `${l}x${h}`] as const));
