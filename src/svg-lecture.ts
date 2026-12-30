/**
 * Un SVG lu comme un navigateur le lit, pour le rejouer sans navigateur (le dessin Apple) : l'arbre des éléments, les
 * propriétés héritées des groupes et leurs « transform », le <style> du fichier (plus fort que les attributs, moins que
 * « style="" »), les dégradés, le flou, les tirets, et les @keyframes. Ce qui n'est pas repris est nommé.
 */

export interface NoeudSvg {
  tag: string;
  attrs: Map<string, string>;
  enfants: NoeudSvg[];
  parent?: NoeudSvg;
  /** Le texte d'un <style>. */
  texte?: string;
}

const ATTRIBUT = /([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

export function lireAttributs(source: string): Map<string, string> {
  const attrs = new Map<string, string>();
  for (const m of source.matchAll(ATTRIBUT)) attrs.set(m[1]!.toLowerCase() === 'viewbox' ? 'viewBox' : m[1]!, m[2] ?? m[3] ?? '');
  return attrs;
}

/** Au-delà, un SVG n'est plus une image : le lire épuiserait la pile, le temps ou la mémoire. */
const LETTRES_AU_PLUS = 5_000_000, ELEMENTS_AU_PLUS = 50_000, PROFONDEUR_AU_PLUS = 200, SELECTEURS_AU_PLUS = 2_000, VERIFICATIONS_CSS_AU_PLUS = 4_000_000;
export class SvgIllisible extends Error {}

/** Les éléments d'un morceau de SVG, en arbre, sous une racine donnée. */
export function arbreSvg(contenu: string, racine: NoeudSvg): NoeudSvg {
  if (contenu.length > LETTRES_AU_PLUS) throw new SvgIllisible('ce SVG dépasse 5 Mo');
  const propre = contenu.replace(/<!--[\s\S]*?-->/g, '').replace(/<\?[\s\S]*?\?>/g, '').replace(/<!DOCTYPE[^>]*>/gi, '');
  let courant = racine;
  const balise = /<style\b([^>]*)>([\s\S]*?)<\/style>|<(\/?)([\w:-]+)((?:[^<>"']|"[^"]*"|'[^']*')*?)(\/?)>/gi;
  let elements = 0, profondeur = 0;
  for (const m of propre.matchAll(balise)) {
    if (++elements > ELEMENTS_AU_PLUS) throw new SvgIllisible(`ce SVG a plus de ${ELEMENTS_AU_PLUS} éléments`);
    if (profondeur > PROFONDEUR_AU_PLUS) throw new SvgIllisible(`ce SVG a plus de ${PROFONDEUR_AU_PLUS} groupes l'un dans l'autre`);
    if (m[2] !== undefined) {
      courant.enfants.push({ tag: 'style', attrs: lireAttributs(m[1] ?? ''), enfants: [], parent: courant, texte: m[2].replace(/<!\[CDATA\[|\]\]>/g, '') });
      continue;
    }
    const tag = m[4]!.toLowerCase().replace(/^svg:/, '');
    if (m[3] === '/') {
      for (let n: NoeudSvg | undefined = courant; n && n !== racine; n = n.parent) if (n.tag.toLowerCase() === tag) { courant = n.parent ?? racine; break; }
      profondeur = 0;
      for (let n: NoeudSvg | undefined = courant; n && n !== racine; n = n.parent) profondeur++;
      continue;
    }
    const noeud: NoeudSvg = { tag: tag === 'lineargradient' ? 'linearGradient' : tag === 'radialgradient' ? 'radialGradient' : tag === 'fegaussianblur' ? 'feGaussianBlur' : tag, attrs: lireAttributs(m[5] ?? ''), enfants: [], parent: courant };
    courant.enfants.push(noeud);
    if (m[6] !== '/') { courant = noeud; profondeur++; }
  }
  return racine;
}

// ─── Le CSS d'un SVG ───────────────────────────────────────────────────────────────────────────────────────────────

interface Selecteur { parties: { tag?: string; id?: string; classes: string[]; combinateur: ' ' | '>' }[]; poids: number; lisible: boolean }
export interface RegleSvg { selecteurs: Selecteur[]; decls: [string, string, boolean][]; ordre: number; reduit: boolean }
export interface FeuilleSvg { regles: RegleSvg[]; images: Map<string, { p: number; decls: [string, string][] }[]>; nonLus: Set<string> }

/** Les déclarations « a: b; c: d » (« !important » noté). */
function declarations(texte: string): [string, string, boolean][] {
  const sortie: [string, string, boolean][] = [];
  let profondeur = 0, debut = 0;
  const morceaux: string[] = [];
  for (let i = 0; i <= texte.length; i++) {
    const c = texte[i];
    if (c === '(') profondeur++;
    else if (c === ')') profondeur--;
    else if ((c === ';' && profondeur === 0) || i === texte.length) { morceaux.push(texte.slice(debut, i)); debut = i + 1; }
  }
  for (const m of morceaux) {
    const i = m.indexOf(':');
    if (i < 0) continue;
    const nom = m.slice(0, i).trim().toLowerCase();
    let valeur = m.slice(i + 1).trim();
    const important = /!\s*important\s*$/i.test(valeur);
    if (important) valeur = valeur.replace(/!\s*important\s*$/i, '').trim();
    if (nom && valeur) sortie.push([nom, valeur, important]);
  }
  return sortie;
}

function lireSelecteur(texte: string): Selecteur {
  const parties: Selecteur['parties'] = [];
  let lisible = true, ids = 0, classes = 0, tags = 0;
  const jetons = texte.trim().replace(/\s*>\s*/g, ' > ').split(/\s+/);
  let combinateur: ' ' | '>' = ' ';
  for (const j of jetons) {
    if (j === '>') { combinateur = '>'; continue; }
    const m = /^([a-zA-Z][\w-]*|\*)?((?:[.#][\w-]+)*)$/.exec(j);
    if (!m) { lisible = false; break; }
    const partie = { classes: [] as string[], combinateur, ...(m[1] && m[1] !== '*' ? { tag: m[1].toLowerCase() } : {}) } as Selecteur['parties'][number];
    if (partie.tag) tags++;
    for (const s of m[2]!.match(/[.#][\w-]+/g) ?? []) {
      if (s[0] === '#') { partie.id = s.slice(1); ids++; } else { partie.classes.push(s.slice(1)); classes++; }
    }
    parties.push(partie);
    combinateur = ' ';
  }
  return { parties, poids: ids * 10000 + classes * 100 + tags, lisible };
}

/** Le bloc entre accolades qui commence à « debut » (juste après « { ») : sa fin. */
function finDeBloc(texte: string, debut: number): number {
  let profondeur = 1;
  for (let i = debut; i < texte.length; i++) {
    if (texte[i] === '{') profondeur++;
    else if (texte[i] === '}' && --profondeur === 0) return i;
  }
  return texte.length;
}

/** Lit le CSS des <style> d'un SVG : règles, @keyframes, et les règles « prefers-reduced-motion: reduce » à part. */
export function lireFeuilleSvg(textes: string[]): FeuilleSvg {
  const feuille: FeuilleSvg = { regles: [], images: new Map(), nonLus: new Set() };
  let ordre = 0, totalSelecteurs = 0;
  const lire = (css: string, reduit: boolean) => {
    let i = 0;
    while (i < css.length) {
      const ouvre = css.indexOf('{', i);
      if (ouvre < 0) break;
      const tete = css.slice(i, ouvre).trim();
      const fin = finDeBloc(css, ouvre + 1);
      const corps = css.slice(ouvre + 1, fin);
      i = fin + 1;
      if (/^@(-webkit-)?keyframes\b/i.test(tete)) {
        const nom = tete.replace(/^@(-webkit-)?keyframes\s+/i, '').trim().replace(/^["']|["']$/g, '');
        const images: { p: number; decls: [string, string][] }[] = [];
        let k = 0;
        while (k < corps.length) {
          const o = corps.indexOf('{', k);
          if (o < 0) break;
          const f = finDeBloc(corps, o + 1);
          const decls = declarations(corps.slice(o + 1, f)).map(([n, v]) => [n, v] as [string, string]);
          for (const s of corps.slice(k, o).split(',')) {
            const t = s.trim().toLowerCase();
            const p = t === 'from' ? 0 : t === 'to' ? 1 : parseFloat(t) / 100;
            if (!Number.isNaN(p)) images.push({ p: Number(p.toFixed(4)), decls });
          }
          k = f + 1;
        }
        feuille.images.set(nom, images.sort((a, b) => a.p - b.p));
      } else if (/^@media\b/i.test(tete)) {
        const condition = tete.slice(6).trim();
        if (/prefers-reduced-motion\s*:\s*reduce/i.test(condition)) lire(corps, true);
        else if (!/prefers-reduced-motion\s*:\s*no-preference/i.test(condition)) feuille.nonLus.add(`@media ${condition}`);
        else lire(corps, reduit);
      } else if (tete.startsWith('@')) {
        feuille.nonLus.add(tete.split(/\s/)[0]!);
      } else {
        const bruts = tete.split(',');
        totalSelecteurs += bruts.length;
        if (totalSelecteurs > SELECTEURS_AU_PLUS) throw new SvgIllisible(`ce SVG a plus de ${SELECTEURS_AU_PLUS} sélecteurs CSS`);
        const selecteurs = bruts.map(lireSelecteur);
        for (const s of selecteurs) if (!s.lisible) feuille.nonLus.add(`sélecteur « ${tete.trim()} »`);
        feuille.regles.push({ selecteurs: selecteurs.filter((s) => s.lisible), decls: declarations(corps), ordre: ordre++, reduit });
      }
    }
  };
  for (const t of textes) lire(t.replace(/\/\*[\s\S]*?\*\//g, ''), false);
  return feuille;
}

function correspond(partie: Selecteur['parties'][number], n: NoeudSvg): boolean {
  if (partie.tag && partie.tag !== n.tag.toLowerCase()) return false;
  if (partie.id && n.attrs.get('id') !== partie.id) return false;
  if (partie.classes.length) {
    const siennes = new Set((n.attrs.get('class') ?? '').split(/\s+/));
    if (!partie.classes.every((c) => siennes.has(c))) return false;
  }
  return true;
}

function vise(s: Selecteur, n: NoeudSvg): boolean {
  const ps = s.parties;
  if (!ps.length || !correspond(ps[ps.length - 1]!, n)) return false;
  let courant: NoeudSvg | undefined = n;
  for (let i = ps.length - 2; i >= 0; i--) {
    const direct = ps[i + 1]!.combinateur === '>';
    let trouve: NoeudSvg | undefined;
    for (let p = courant?.parent; p; p = direct ? undefined : p.parent) if (correspond(ps[i]!, p)) { trouve = p; break; }
    if (!trouve) return false;
    courant = trouve;
  }
  return true;
}

// ─── Les styles calculés ───────────────────────────────────────────────────────────────────────────────────────────

/** Ce qu'un élément transmet à ses enfants, comme en SVG. */
const HERITEES = new Set(['fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray', 'stroke-dashoffset', 'stroke-miterlimit', 'color', 'visibility']);
/** Les attributs qui sont aussi des propriétés : plus faibles que toute règle CSS. */
const PRESENTATION = new Set([...HERITEES, 'opacity', 'filter', 'display', 'transform', 'transform-origin', 'vector-effect', 'stop-color', 'stop-opacity', 'clip-path', 'mask']);

export type StyleSvg = Map<string, string>;

/** Le style calculé de chaque élément, dans la lecture ordinaire ou « réduire les animations ». */
export function stylesCalcules(racine: NoeudSvg, feuille: FeuilleSvg, reduit: boolean): Map<NoeudSvg, StyleSvg> {
  const sortie = new Map<NoeudSvg, StyleSvg>();
  const regles = feuille.regles.filter((r) => reduit || !r.reduit);
  const parNoeud = regles.reduce((acc, r) => acc + r.selecteurs.length, 0);
  let verifications = 0;
  const visiter = (n: NoeudSvg, parent: StyleSvg | undefined) => {
    verifications += parNoeud;
    if (verifications > VERIFICATIONS_CSS_AU_PLUS) throw new SvgIllisible('les règles CSS de ce SVG sont trop lourdes');
    const s: StyleSvg = new Map();
    if (parent) for (const [k, v] of parent) if (HERITEES.has(k)) s.set(k, v);
    const poser = (k: string, v: string) => { if (v === 'inherit') { const h = parent?.get(k); if (h !== undefined) s.set(k, h); else s.delete(k); } else s.set(k, v); };
    for (const [k, v] of n.attrs) if (PRESENTATION.has(k)) poser(k, v);
    const lues: { poids: number; ordre: number; decls: [string, string, boolean][] }[] = [];
    for (const r of regles) {
      const touche = r.selecteurs.filter((sel) => vise(sel, n));
      if (touche.length) lues.push({ poids: Math.max(...touche.map((t) => t.poids)), ordre: r.ordre, decls: r.decls });
    }
    lues.sort((a, b) => a.poids - b.poids || a.ordre - b.ordre);
    const enLigne = declarations(n.attrs.get('style') ?? '');
    for (const important of [false, true]) {
      for (const l of lues) for (const [k, v, imp] of l.decls) if (imp === important) poser(k, v);
      for (const [k, v, imp] of enLigne) if (imp === important) poser(k, v);
    }
    sortie.set(n, s);
    for (const e of n.enfants) visiter(e, s);
  };
  visiter(racine, undefined);
  return sortie;
}

// ─── Les transformations ───────────────────────────────────────────────────────────────────────────────────────────

/** Une matrice [a, b, c, d, e, f] : x' = a x + c y + e, y' = b x + d y + f. */
export type Matrice = [number, number, number, number, number, number];
export const IDENTITE: Matrice = [1, 0, 0, 1, 0, 0];

export function composer(m: Matrice, n: Matrice): Matrice {
  return [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
}

const longueur = (v: string): number => parseFloat(v);
const angle = (v: string): number => (/rad$/.test(v) ? (parseFloat(v) * 180) / Math.PI : /turn$/.test(v) ? parseFloat(v) * 360 : parseFloat(v));

/** « translate(10 20) scale(2) rotate(45) », en attribut ou en CSS, en une matrice ; undefined si elle n'est pas lue. */
export function lireTransformation(v: string | undefined): Matrice | undefined {
  if (!v || v.trim() === 'none') return IDENTITE;
  let m: Matrice = IDENTITE;
  const fonctions = [...v.matchAll(/([a-zA-Z0-9]+)\s*\(([^)]*)\)/g)];
  if (!fonctions.length) return undefined;
  for (const f of fonctions) {
    const a = f[2]!.trim().split(/[\s,]+/).filter(Boolean);
    const nom = f[1]!.toLowerCase();
    let n: Matrice;
    switch (nom) {
      case 'translate': n = [1, 0, 0, 1, longueur(a[0] ?? '0'), longueur(a[1] ?? '0')]; break;
      case 'translatex': n = [1, 0, 0, 1, longueur(a[0] ?? '0'), 0]; break;
      case 'translatey': n = [1, 0, 0, 1, 0, longueur(a[0] ?? '0')]; break;
      case 'scale': { const sx = parseFloat(a[0] ?? '1'); n = [sx, 0, 0, a[1] !== undefined ? parseFloat(a[1]) : sx, 0, 0]; break; }
      case 'scalex': n = [parseFloat(a[0] ?? '1'), 0, 0, 1, 0, 0]; break;
      case 'scaley': n = [1, 0, 0, parseFloat(a[0] ?? '1'), 0, 0]; break;
      case 'rotate': {
        const r = (angle(a[0] ?? '0') * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
        n = [c, s, -s, c, 0, 0];
        if (a.length === 3) { const cx = parseFloat(a[1]!), cy = parseFloat(a[2]!); n = composer(composer([1, 0, 0, 1, cx, cy], n), [1, 0, 0, 1, -cx, -cy]); }
        break;
      }
      case 'skewx': n = [1, 0, Math.tan((angle(a[0] ?? '0') * Math.PI) / 180), 1, 0, 0]; break;
      case 'skewy': n = [1, Math.tan((angle(a[0] ?? '0') * Math.PI) / 180), 0, 1, 0, 0]; break;
      case 'matrix': n = a.map(Number) as Matrice; break;
      default: return undefined;
    }
    m = composer(m, n);
  }
  return m;
}

/** Une matrice sans biais en translation, rotation (degrés) et échelle : ce que l'animation fait varier. */
export function decomposer(m: Matrice): { translation: [number, number]; rotation: number; echelle: [number, number] } {
  const sx = Math.hypot(m[0], m[1]);
  const rotation = (Math.atan2(m[1], m[0]) * 180) / Math.PI;
  const sy = sx === 0 ? Math.hypot(m[2], m[3]) : (m[0] * m[3] - m[1] * m[2]) / sx;
  const r = (x: number) => Number(x.toFixed(4));
  return { translation: [r(m[4]), r(m[5])], rotation: r(rotation), echelle: [r(sx), r(sy)] };
}

/** « transform-origin » d'un élément SVG (« transform-box: view-box ») : en unités du dessin. */
export function lireOrigine(v: string | undefined, largeur: number, hauteur: number): [number, number] {
  if (!v) return [0, 0];
  const mots = v.trim().split(/\s+/);
  const lire = (m: string | undefined, total: number, axe: 'x' | 'y'): number => {
    if (m === undefined) return total / 2;
    const cles: Record<string, number> = axe === 'x' ? { left: 0, center: 0.5, right: 1 } : { top: 0, center: 0.5, bottom: 1 };
    if (m in cles) return cles[m]! * total;
    return m.endsWith('%') ? (parseFloat(m) / 100) * total : parseFloat(m) || 0;
  };
  const inverse = /^(top|bottom)$/.test(mots[0] ?? '') || /^(left|right)$/.test(mots[1] ?? '');
  const [a, b] = inverse ? [mots[1], mots[0]] : [mots[0], mots[1]];
  return [lire(a, largeur, 'x'), lire(b ?? (mots.length === 1 && /^(top|bottom)$/.test(mots[0]!) ? mots[0] : undefined), hauteur, 'y')];
}

/** « 3.2s », « 400ms » en secondes. */
export const duree = (v: string): number => (v.endsWith('ms') ? parseFloat(v) / 1000 : parseFloat(v));

const COURBES: Record<string, [number, number, number, number]> = { ease: [0.25, 0.1, 0.25, 1], 'ease-in': [0.42, 0, 1, 1], 'ease-out': [0, 0, 0.58, 1], 'ease-in-out': [0.42, 0, 0.58, 1] };

/** Une courbe de temps : undefined pour « linear » ; les autres en cubic-bezier. */
export function lireCourbe(v: string | undefined): [number, number, number, number] | undefined | null {
  if (!v || v === 'linear') return undefined;
  if (COURBES[v]) return COURBES[v];
  const b = /^cubic-bezier\(([^)]*)\)$/.exec(v);
  if (b) { const p = b[1]!.split(',').map(Number); if (p.length === 4 && p.every((x) => !Number.isNaN(x))) return p as [number, number, number, number]; }
  return null;
}

/** L'« animation » d'un élément, raccourci et propriétés séparées : la première des animations nommées. */
export function lireAnimation(s: StyleSvg): { nom: string; duree: number; delai: number; boucles: number; sens: string; courbe?: [number, number, number, number] | null; autres: boolean } | undefined {
  const raccourci = s.get('animation');
  const listes = (raccourci ?? '').split(/,(?![^(]*\))/).map((x) => x.trim()).filter(Boolean);
  let nom = s.get('animation-name'), d = s.get('animation-duration'), delai = s.get('animation-delay'), n = s.get('animation-iteration-count'), sens = s.get('animation-direction'), courbe = s.get('animation-timing-function');
  if (listes.length) {
    const temps: string[] = [];
    for (const mot of listes[0]!.split(/\s+(?![^(]*\))/)) {
      if (/^-?[\d.]+m?s$/.test(mot)) temps.push(mot);
      else if (mot === 'infinite' || /^[\d.]+$/.test(mot)) n ??= mot;
      else if (/^(normal|reverse|alternate|alternate-reverse)$/.test(mot)) sens ??= mot;
      else if (/^(linear|ease|ease-in|ease-out|ease-in-out|step-start|step-end)$/.test(mot) || /^(cubic-bezier|steps)\(/.test(mot)) courbe ??= mot;
      else if (/^(none|forwards|backwards|both|running|paused)$/.test(mot)) { if (mot === 'none') nom ??= 'none'; }
      else nom ??= mot;
    }
    d ??= temps[0];
    delai ??= temps[1];
  }
  if (!nom || nom === 'none' || !d || duree(d) <= 0) return undefined;
  return { nom: nom.split(',')[0]!.trim(), duree: duree(d), delai: delai ? duree(delai) : 0, boucles: !n || n === '1' ? 1 : n === 'infinite' ? 0 : parseFloat(n), sens: sens ?? 'normal', courbe: lireCourbe(courbe), autres: listes.length > 1 };
}
