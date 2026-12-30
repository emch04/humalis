import type { Mesure } from './css-exact.js';

/** Une étape de « transform » (ou « translate », « rotate », « scale » à part), déjà lue. La matrice est celle du CSS : a, b, c, d, e, f. */
export type EtapeDeTransformation =
  | { g: 't'; x?: Mesure | undefined; y?: Mesure | undefined }
  | { g: 'r'; a: number }
  | { g: 'e'; x: number; y: number }
  | { g: 'm'; m: [number, number, number, number]; e: number; f: number };

/**
 * Ce que dessinent les cibles, du dehors vers le dedans : un déplacement, une rotation, une taille, puis une matrice (a, b, c, d) quand le
 * reste ne suffit pas (« skew », « matrix », une rotation après une taille inégale).
 */
export interface Transformation { tx?: Mesure; ty?: Mesure; ro2?: number; ec?: [number, number]; mt?: [number, number, number, number]; /** Une part ou un calcul déplacé après une rotation : rien ne le dit exactement. */ approche?: true }

type Matrice = [number, number, number, number];
const fois = (m: Matrice, n: Matrice): Matrice => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3]];
const tour = (a: number): Matrice => { const r = (a * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r); return [c, s, -s, c]; };
const net = (n: number, chiffres = 3) => Number(n.toFixed(chiffres)) + 0;
const simple = (m: Mesure) => Object.keys(m).every((k) => k === 'p' || k === 'c');
const nette = (m: Mesure): Mesure => (simple(m) ? { ...(m.p !== undefined ? { p: net(m.p) } : {}), ...(m.c !== undefined ? { c: net(m.c) } : {}) } : m);

/** Les étapes, dans l'ordre où elles sont écrites : chacune se fait dans le repère que laissent les précédentes, comme dans un navigateur. */
export function composer(etapes: readonly EtapeDeTransformation[]): Transformation {
  const place: [Mesure | undefined, Mesure | undefined] = [undefined, undefined];
  let angle: number | undefined, taille: [number, number] | undefined, matrice: Matrice | undefined, approche = false;
  const repere = (): Matrice => matrice ?? fois(tour(angle ?? 0), [taille?.[0] ?? 1, 0, 0, taille?.[1] ?? 1]);
  const passerEnMatrice = () => { matrice ??= repere(); angle = taille = undefined; };
  const ajouter = (i: 0 | 1, m: Mesure | undefined) => {
    if (!m) return;
    const deja = place[i];
    if (!deja || !simple(deja) || !simple(m)) { if (deja && Object.values(deja).some((v) => v !== 0)) approche = true; place[i] = m; return; }
    place[i] = { ...(deja.p !== undefined || m.p !== undefined ? { p: (deja.p ?? 0) + (m.p ?? 0) } : {}), ...(deja.c !== undefined || m.c !== undefined ? { c: (deja.c ?? 0) + (m.c ?? 0) } : {}) };
  };
  const deplacer = (x: Mesure | undefined, y: Mesure | undefined) => {
    const droit = !matrice && !angle;
    if (droit && (!taille || (taille[0] === 1 && taille[1] === 1))) { ajouter(0, x); ajouter(1, y); return; }
    if (droit) {
      const selon = (m: Mesure | undefined, n: number): Mesure | undefined => { if (m && !simple(m)) { approche = true; return m; } return m && { ...(m.p !== undefined ? { p: m.p * n } : {}), ...(m.c !== undefined ? { c: m.c * n } : {}) }; };
      ajouter(0, selon(x, taille![0])); ajouter(1, selon(y, taille![1]));
      return;
    }
    const l = repere(), pixels = (m: Mesure | undefined) => !m || Object.keys(m).every((k) => k === 'p');
    if (!pixels(x) || !pixels(y)) { approche = true; ajouter(0, x); ajouter(1, y); return; }
    const a = x?.p ?? 0, b = y?.p ?? 0;
    ajouter(0, { p: l[0] * a + l[2] * b }); ajouter(1, { p: l[1] * a + l[3] * b });
  };
  for (const e of etapes) {
    if (e.g === 't') deplacer(e.x, e.y);
    else if (e.g === 'r') {
      if (!matrice && (!taille || taille[0] === taille[1])) angle = (angle ?? 0) + e.a;
      else { passerEnMatrice(); matrice = fois(matrice!, tour(e.a)); }
    } else if (e.g === 'e') {
      if (matrice) matrice = fois(matrice, [e.x, 0, 0, e.y]);
      else taille = [(taille?.[0] ?? 1) * e.x, (taille?.[1] ?? 1) * e.y];
    } else {
      if (e.e || e.f) deplacer({ p: e.e }, { p: e.f });
      passerEnMatrice();
      matrice = fois(matrice!, e.m);
    }
  }
  return {
    ...(place[0] ? { tx: nette(place[0]) } : {}), ...(place[1] ? { ty: nette(place[1]) } : {}),
    ...(angle !== undefined ? { ro2: net(angle) } : {}), ...(taille ? { ec: [net(taille[0]), net(taille[1])] as [number, number] } : {}),
    ...(matrice ? { mt: matrice.map((n) => net(n, 5)) as Matrice } : {}), ...(approche ? { approche: true as const } : {}),
  };
}

const nombre = (v: string | undefined): number | undefined => { const n = Number(v?.trim() || NaN); return Number.isFinite(n) ? n : undefined; };
const nul = (v: string | undefined) => v === undefined || /^-?0*\.?0+[a-z%]*$/i.test(v.trim());

/**
 * Les étapes de « transform: … ». `lg` lit une longueur, `angle` un angle, `part` un nombre ou un pourcentage. Ce qui sort du plan de l'écran
 * (« rotateX », « perspective », une vraie matrice 3D) est rendu dans `horsDuPlan` ; un « translateZ » ou un « scaleZ » n'y change rien, et passe.
 */
export function etapesDeTransform(v: string, lg: (v: string) => Mesure | undefined, angle: (v: string) => number | undefined, part: (v: string) => number | undefined): { etapes: EtapeDeTransformation[]; horsDuPlan: string[] } {
  const etapes: EtapeDeTransformation[] = [], horsDuPlan: string[] = [];
  if (v.trim() === 'none') return { etapes, horsDuPlan };
  for (const f of v.matchAll(/([a-zA-Z0-9]+)\(((?:[^()]|\((?:[^()]|\([^()]*\))*\))*)\)/g)) {
    const nom = f[1]!.toLowerCase(), a: string[] = [];
    let profondeur = 0, mot = '';
    for (const c of f[2]!) { if (c === '(') profondeur++; if (c === ')') profondeur--; if (c === ',' && !profondeur) { a.push(mot.trim()); mot = ''; } else mot += c; }
    a.push(mot.trim());
    const longueur = (i: number) => (a[i] === undefined ? undefined : lg(a[i]!));
    const biais = (m: string | undefined) => { const n = m === undefined ? 0 : angle(m); return n === undefined ? undefined : Math.tan((n * Math.PI) / 180); };
    if (nom === 'translate' || nom === 'translate3d') etapes.push({ g: 't', x: longueur(0), y: longueur(1) });
    else if (nom === 'translatex') etapes.push({ g: 't', x: longueur(0) });
    else if (nom === 'translatey') etapes.push({ g: 't', y: longueur(0) });
    else if (nom === 'translatez' || nom === 'scalez') continue;
    else if (nom === 'rotate' || nom === 'rotatez' || (nom === 'rotate3d' && nul(a[0]) && nul(a[1]) && (nombre(a[2]) ?? 0) > 0)) { const n = angle(a.at(-1)!); if (n !== undefined) etapes.push({ g: 'r', a: n }); }
    else if (/^scale(x|y|3d)?$/.test(nom)) {
      const x = part(a[0]!), y = a[1] === undefined ? x : part(a[1]);
      if (x !== undefined && y !== undefined) etapes.push({ g: 'e', x: nom === 'scaley' ? 1 : x, y: nom === 'scalex' ? 1 : y });
    } else if (/^skew[xy]?$/.test(nom)) {
      const x = nom === 'skewy' ? 0 : biais(a[0]), y = nom === 'skewy' ? biais(a[0]) : nom === 'skewx' ? 0 : biais(a[1]);
      if (x !== undefined && y !== undefined && (x || y)) etapes.push({ g: 'm', m: [1, y, x, 1], e: 0, f: 0 });
    } else if (nom === 'matrix' || nom === 'matrix3d') {
      const n = a.map(nombre), plan = nom === 'matrix' ? n.length === 6 : n.length === 16 && [2, 3, 6, 7, 8, 9, 11, 14].every((i) => n[i] === 0) && n[15] === 1;
      if (!plan || n.some((x) => x === undefined)) { horsDuPlan.push(f[1]!); continue; }
      const [p, q, r, s, e, g] = (nom === 'matrix' ? n : [0, 1, 4, 5, 12, 13].map((i) => n[i])) as [number, number, number, number, number, number];
      etapes.push({ g: 'm', m: [p, q, r, s], e, f: g });
    } else if (!nul(a.at(-1))) horsDuPlan.push(f[1]!);
  }
  return { etapes, horsDuPlan };
}
