import { angleCss } from './cibles/commun/couleurs-css.js';
import { arbreSvg, composer, decomposer, IDENTITE, lireAnimation, lireAttributs as lireAttributsSvg, lireCourbe as courbeSvg, lireFeuilleSvg, lireOrigine, lireTransformation, stylesCalcules, type Matrice, type NoeudSvg, type StyleSvg } from './svg-lecture.js';

/**
 * « utiliser icones "./icones.svg" » : un fichier SVG dont chaque <symbol id="nom"> est une icône.
 * Le tracé est lu ici une fois pour toutes : le web reprend le SVG, Apple rejoue les commandes.
 */
export interface TraceIcone {
  /** Les commandes absolues : M, L, C (Q, S, H, V et les arcs sont convertis), Z. */
  commandes: string;
  valeurs: number[];
  /** Absent : pas de remplissage. Sans couleur : celle du texte. */
  remplissage?: { opacite: number; couleur?: CouleurSvg; degrade?: DegradeSvg; radial?: RadialSvg };
  /**
   * Absent : pas de trait. « fixe » : l'épaisseur ne suit pas l'échelle (vector-effect). Les tirets, leur décalage,
   * les bouts et les angles (« stroke-linecap », « stroke-linejoin ») quand le SVG les donne.
   */
  trait?: { epaisseur: number; opacite: number; couleur?: CouleurSvg; fixe?: boolean; tirets?: number[]; decalage?: number; bout?: string; jointure?: string };
  /** L'opacité de l'élément (« opacity »), celle de ses groupes comprise ; absente : 1. */
  op?: number;
  /** « filter: url(#flou) » d'un feGaussianBlur : l'écart du flou, en unités du dessin. */
  flou?: number;
  /** « clip-path: url(#rond) », ou un « mask » fait de formes blanches : les tracés dans lesquels celui-ci se voit, l'un après l'autre. */
  coupes?: { commandes: string; valeurs: number[] }[];
  /** La transformation CSS de départ d'un élément animé (autour de « anim.origine »). */
  echelle?: [number, number];
  rotation?: number;
  translation?: [number, number];
  /** Les @keyframes de l'élément. */
  anim?: AnimationSvg;
}

/** Une image d'une animation : sa place (0 à 1) et les valeurs qu'elle donne. */
export interface ImageAnimationSvg { p: number; decalage?: number; opacite?: number; echelle?: [number, number]; rotation?: number; translation?: [number, number]; courbe?: [number, number, number, number] }
/** Une animation CSS : durée et délai en secondes, boucles (0 : sans fin), sens, courbe (absente : linéaire). */
export interface AnimationSvg { duree: number; delai?: number; boucles: number; sens?: string; courbe?: [number, number, number, number]; origine?: [number, number]; images: ImageAnimationSvg[] }
/** Un dégradé radial, en proportions de la forme : centre, rayon, foyer. */
export interface RadialSvg { cx: number; cy: number; r: number; fx?: number; fy?: number; arrets: { p: number; c: CouleurSvg }[] }

/** Rouge, vert, bleu, opacité, de 0 à 1. */
export type CouleurSvg = [number, number, number, number];
/** Un dégradé linéaire, en proportions de la forme (x1, y1, x2, y2). */
export interface DegradeSvg { de: [number, number]; a: [number, number]; arrets: { p: number; c: CouleurSvg }[] }

const NOMMEES: Record<string, CouleurSvg> = { white: [1, 1, 1, 1], black: [0, 0, 0, 1], transparent: [0, 0, 0, 0], red: [1, 0, 0, 1], blue: [0, 0, 1, 1], green: [0, 0.5, 0, 1] };

/** Une couleur écrite dans un SVG ; undefined pour « currentColor » ou ce qui n'est pas lu. */
export function couleurSvg(v: string | undefined, opacite = 1): CouleurSvg | undefined {
  if (!v) return undefined;
  const t = v.trim().toLowerCase();
  let c: CouleurSvg | undefined = NOMMEES[t];
  const h = /^#([0-9a-f]{3,8})$/.exec(t);
  if (h) {
    const x = h[1]!.length <= 4 ? [...h[1]!].map((k) => k + k).join('') : h[1]!;
    c = [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16) / 255).concat(x.length === 8 ? parseInt(x.slice(6, 8), 16) / 255 : 1) as CouleurSvg;
  }
  const r = /^rgba?\(([^)]*)\)$/.exec(t);
  if (r) {
    const p = r[1]!.split(/[\s,/]+/).filter(Boolean).map((s) => (s.endsWith('%') ? (parseFloat(s) * 2.55) : parseFloat(s)));
    c = [p[0]! / 255, p[1]! / 255, p[2]! / 255, p[3] ?? 1];
  }
  return c ? [c[0], c[1], c[2], Number((c[3] * opacite).toFixed(4))] : undefined;
}

export interface IconeDessinee {
  nom: string;
  largeur: number;
  hauteur: number;
  /** L'intérieur du <symbol>, pour le web. */
  svg: string;
  traces: TraceIcone[];
  /** « preserveAspectRatio » : « couvre » (slice) ou « etire » (none) ; absent : tout voir, centré. */
  cadrage?: 'couvre' | 'etire';
  /** Où le dessin se range dans sa place (« xMidYMax ») : 0, 0,5 ou 1 sur chaque axe ; absent : au milieu. */
  alignement?: [number, number];
  /** Les tracés quand la personne demande moins d'animations (« prefers-reduced-motion: reduce »), s'ils changent. */
  reduit?: TraceIcone[];
  /** Ce que le SVG demande et que le dessin ne reprend pas. */
  nonLus?: string[];
}

/** Convertit un arc SVG en courbes, en coordonnées absolues (méthode du standard SVG). */
function arcEnCourbes(x0: number, y0: number, rxLu: number, ryLu: number, angle: number, grand: boolean, sens: boolean, x: number, y: number): number[][] {
  if (rxLu === 0 || ryLu === 0) return [[x0, y0, x, y, x, y]];
  let rx = Math.abs(rxLu);
  let ry = Math.abs(ryLu);
  const phi = (angle * Math.PI) / 180;
  const c = Math.cos(phi);
  const s = Math.sin(phi);
  const dx = (x0 - x) / 2;
  const dy = (y0 - y) / 2;
  const xp = c * dx + s * dy;
  const yp = -s * dx + c * dy;
  const lambda = (xp * xp) / (rx * rx) + (yp * yp) / (ry * ry);
  if (lambda > 1) {
    rx *= Math.sqrt(lambda);
    ry *= Math.sqrt(lambda);
  }
  const num = rx * rx * ry * ry - rx * rx * yp * yp - ry * ry * xp * xp;
  const den = rx * rx * yp * yp + ry * ry * xp * xp;
  const k = (grand === sens ? -1 : 1) * Math.sqrt(Math.max(0, num / den));
  const cxp = (k * rx * yp) / ry;
  const cyp = (-k * ry * xp) / rx;
  const cx = c * cxp - s * cyp + (x0 + x) / 2;
  const cy = s * cxp + c * cyp + (y0 + y) / 2;
  const t1 = Math.atan2((yp - cyp) / ry, (xp - cxp) / rx);
  let dt = Math.atan2((-yp - cyp) / ry, (-xp - cxp) / rx) - t1;
  if (sens && dt < 0) dt += 2 * Math.PI;
  if (!sens && dt > 0) dt -= 2 * Math.PI;
  const n = Math.max(1, Math.ceil(Math.abs(dt) / (Math.PI / 2)));
  const pas = dt / n;
  const t = (4 / 3) * Math.tan(pas / 4);
  const point = (a: number, b: number) => [c * rx * a - s * ry * b + cx, s * rx * a + c * ry * b + cy];
  const sorties: number[][] = [];
  for (let i = 0; i < n; i++) {
    const a = t1 + i * pas;
    const b = a + pas;
    sorties.push([
      ...point(Math.cos(a) - t * Math.sin(a), Math.sin(a) + t * Math.cos(a)),
      ...point(Math.cos(b) + t * Math.sin(b), Math.sin(b) - t * Math.cos(b)),
      ...point(Math.cos(b), Math.sin(b)),
    ]);
  }
  return sorties;
}

/** Un chemin SVG (« M3 11l9-8 … ») en commandes absolues M, L, C, Z. */
export function lireChemin(d: string): { commandes: string; valeurs: number[] } {
  const jetons = d.match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g) ?? [];
  let i = 0;
  let commandes = '';
  const valeurs: number[] = [];
  let x = 0, y = 0, departX = 0, departY = 0, controleX = 0, controleY = 0;
  let cmd = '';
  let precedente = '';
  const nombre = (): number => (i < jetons.length ? Number(jetons[i++]) || 0 : 0);
  // Les drapeaux d'un arc peuvent être collés : « a1 1 0 01.5 2 ».
  const drapeau = (): boolean => {
    const j = jetons[i];
    if (j === undefined) return false;
    if (j === '0' || j === '1') { i++; return j === '1'; }
    const v = j[0] === '1';
    jetons[i] = j.slice(1);
    return v;
  };
  const courbe = (a: number, b: number, c: number, e: number, f: number, g: number) => {
    commandes += 'C';
    valeurs.push(a, b, c, e, f, g);
    controleX = c; controleY = e; x = f; y = g;
  };
  while (i < jetons.length) {
    if (/^[a-zA-Z]$/.test(jetons[i])) cmd = jetons[i++];
    else if (!cmd) { i++; continue; }
    const rel = cmd === cmd.toLowerCase();
    const ox = rel ? x : 0;
    const oy = rel ? y : 0;
    switch (cmd.toUpperCase()) {
      case 'M':
        x = ox + nombre(); y = oy + nombre(); departX = x; departY = y;
        commandes += 'M'; valeurs.push(x, y);
        cmd = rel ? 'l' : 'L';
        precedente = 'M';
        continue;
      case 'L': x = ox + nombre(); y = oy + nombre(); commandes += 'L'; valeurs.push(x, y); break;
      case 'H': x = ox + nombre(); commandes += 'L'; valeurs.push(x, y); break;
      case 'V': y = oy + nombre(); commandes += 'L'; valeurs.push(x, y); break;
      case 'C': { const a = ox + nombre(), b = oy + nombre(), c = ox + nombre(), e = oy + nombre(), f = ox + nombre(), g = oy + nombre(); courbe(a, b, c, e, f, g); break; }
      case 'S': {
        const a = precedente === 'C' || precedente === 'S' ? 2 * x - controleX : x;
        const b = precedente === 'C' || precedente === 'S' ? 2 * y - controleY : y;
        const c = ox + nombre(), e = oy + nombre(), f = ox + nombre(), g = oy + nombre();
        courbe(a, b, c, e, f, g);
        break;
      }
      case 'Q': case 'T': {
        let qx: number, qy: number;
        if (cmd.toUpperCase() === 'Q') { qx = ox + nombre(); qy = oy + nombre(); }
        else { qx = precedente === 'Q' || precedente === 'T' ? 2 * x - controleX : x; qy = precedente === 'Q' || precedente === 'T' ? 2 * y - controleY : y; }
        const f = ox + nombre(), g = oy + nombre();
        const x0 = x, y0 = y;
        courbe(x0 + (2 / 3) * (qx - x0), y0 + (2 / 3) * (qy - y0), f + (2 / 3) * (qx - f), g + (2 / 3) * (qy - g), f, g);
        controleX = qx; controleY = qy;
        break;
      }
      case 'A': {
        const rx = nombre(), ry = nombre(), angle = nombre(), grand = drapeau(), sens = drapeau(), f = ox + nombre(), g = oy + nombre();
        for (const c of arcEnCourbes(x, y, rx, ry, angle, grand, sens, f, g)) courbe(c[0], c[1], c[2], c[3], c[4], c[5]);
        break;
      }
      case 'Z':
        commandes += 'Z'; x = departX; y = departY;
        // Un nombre après « Z » ne veut rien dire : sans cela, il se relirait sans fin.
        precedente = 'Z'; cmd = '';
        continue;
      default:
        i++;
    }
    precedente = cmd.toUpperCase();
  }
  return { commandes, valeurs: valeurs.map((v) => Number(v.toFixed(3))) };
}


/** Une forme SVG en chemin. */
function cheminDe(genre: string, lire: (nom: string) => string | undefined): string | undefined {
  const n = (nom: string, defaut = 0) => Number(lire(nom) ?? defaut);
  switch (genre) {
    case 'path': return lire('d');
    case 'circle': { const r = n('r'), cx = n('cx'), cy = n('cy'); return `M${cx - r} ${cy}A${r} ${r} 0 1 0 ${cx + r} ${cy}A${r} ${r} 0 1 0 ${cx - r} ${cy}Z`; }
    case 'ellipse': { const rx = n('rx'), ry = n('ry'), cx = n('cx'), cy = n('cy'); return `M${cx - rx} ${cy}A${rx} ${ry} 0 1 0 ${cx + rx} ${cy}A${rx} ${ry} 0 1 0 ${cx - rx} ${cy}Z`; }
    case 'line': return `M${n('x1')} ${n('y1')}L${n('x2')} ${n('y2')}`;
    case 'polyline': case 'polygon': { const p = (lire('points') ?? '').trim().split(/[\s,]+/); let d = ''; for (let i = 0; i + 1 < p.length; i += 2) d += `${i === 0 ? 'M' : 'L'}${p[i]} ${p[i + 1]}`; return genre === 'polygon' ? `${d}Z` : d; }
    case 'rect': {
      const x = n('x'), y = n('y'), l = n('width'), h = n('height');
      const r = Math.min(n('rx', n('ry')), l / 2, h / 2);
      if (r <= 0) return `M${x} ${y}H${x + l}V${y + h}H${x}Z`;
      return `M${x + r} ${y}H${x + l - r}A${r} ${r} 0 0 1 ${x + l} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + l - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;
    }
    default: return undefined;
  }
}

/** Une proportion (« 50% », « .5 ») d'un dégradé. */
const part = (v: string | undefined, d: number): number => (v === undefined ? d : v.trim().endsWith('%') ? parseFloat(v) / 100 : Number(v));

/** Les dégradés du fichier, par identifiant (« href » vers un autre dégradé : ses arrêts). */
function degradesDe(racine: NoeudSvg, styles: Map<NoeudSvg, StyleSvg>): { lineaires: Map<string, DegradeSvg>; radiaux: Map<string, RadialSvg> } {
  const lineaires = new Map<string, DegradeSvg>(), radiaux = new Map<string, RadialSvg>(), tous = new Map<string, NoeudSvg>();
  const visiter = (n: NoeudSvg) => { if ((n.tag === 'linearGradient' || n.tag === 'radialGradient') && n.attrs.get('id')) tous.set(n.attrs.get('id')!, n); n.enfants.forEach(visiter); };
  visiter(racine);
  const arrets = (n: NoeudSvg, vus = new Set<NoeudSvg>()): { p: number; c: CouleurSvg }[] => {
    const lus = n.enfants.filter((e) => e.tag === 'stop').flatMap((e) => {
      const st = styles.get(e);
      const c = couleurSvg(st?.get('stop-color') ?? 'black', Number(st?.get('stop-opacity') ?? 1));
      return c ? [{ p: Number(Math.min(1, Math.max(0, part(e.attrs.get('offset'), 0))).toFixed(4)), c }] : [];
    });
    const lien = (n.attrs.get('href') ?? n.attrs.get('xlink:href'))?.replace(/^#/, '');
    if (!lus.length && lien && tous.has(lien) && !vus.has(n)) return arrets(tous.get(lien)!, vus.add(n));
    return lus;
  };
  for (const [id, n] of tous) {
    const a = (k: string, d: number) => part(n.attrs.get(k), d);
    if (n.tag === 'linearGradient') lineaires.set(id, { de: [a('x1', 0), a('y1', 0)], a: [a('x2', 1), a('y2', 0)], arrets: arrets(n) });
    else {
      const cx = a('cx', 0.5), cy = a('cy', 0.5), fx = a('fx', cx), fy = a('fy', cy);
      radiaux.set(id, { cx, cy, r: a('r', 0.5), ...(fx !== cx || fy !== cy ? { fx, fy } : {}), arrets: arrets(n) });
    }
  }
  return { lineaires, radiaux };
}

/** Les flous du fichier : un <filter> fait d'un seul feGaussianBlur ; les autres filtres ne sont pas repris. */
function flousDe(racine: NoeudSvg): Map<string, number | undefined> {
  const sortie = new Map<string, number | undefined>();
  const visiter = (n: NoeudSvg) => {
    if (n.tag === 'filter' && n.attrs.get('id')) {
      const effets = n.enfants.filter((e) => e.tag.startsWith('fe'));
      const flou = effets.length === 1 && effets[0]!.tag === 'feGaussianBlur' ? parseFloat(effets[0]!.attrs.get('stdDeviation') ?? '0') : undefined;
      sortie.set(n.attrs.get('id')!, flou);
    }
    n.enfants.forEach(visiter);
  };
  visiter(racine);
  return sortie;
}

/** Ce qui ne se dessine pas : les définitions, et ce qui sert de modèle. */
const HORS_DESSIN = new Set(['defs', 'style', 'title', 'desc', 'metadata', 'linearGradient', 'radialGradient', 'filter', 'clippath', 'mask', 'pattern', 'marker', 'symbol', 'lineargradient', 'radialgradient']);
const FORMES = new Set(['path', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'rect']);
const PAS_REPRIS = new Set(['text', 'image', 'foreignobject', 'animate', 'animatetransform', 'animatemotion', 'set', 'switch']);
const r4 = (x: number) => Number(x.toFixed(4));

/** Au plus tant d'éléments recopiés par <use>, et de copies dans des copies : un fichier piégé ne fait pas gonfler le dessin. */
const COPIES_AU_PLUS = 5000, PROFONDEUR_DES_COPIES = 8;
/** <use href="#forme" x="4" y="2"> : la forme nommée, recopiée à cette place, comme dans un navigateur. */
function recopierLesUse(fichier: NoeudSvg): void {
  const parId = new Map<string, NoeudSvg>();
  const nommer = (n: NoeudSvg) => { const id = n.attrs.get('id'); if (id && !parId.has(id)) parId.set(id, n); n.enfants.forEach(nommer); };
  nommer(fichier);
  let copies = 0;
  const copier = (n: NoeudSvg, parent: NoeudSvg): NoeudSvg => {
    copies++;
    const c: NoeudSvg = { ...n, attrs: new Map([...n.attrs].filter(([k]) => k !== 'id')), enfants: [], parent };
    c.enfants = copies > COPIES_AU_PLUS ? [] : n.enfants.map((e) => copier(e, c));
    return c;
  };
  const visiter = (n: NoeudSvg, profondeur: number, ouverts: ReadonlySet<NoeudSvg>) => {
    for (const e of n.enfants) {
      if (e.tag.toLowerCase() !== 'use') { visiter(e, profondeur, ouverts); continue; }
      const cible = parId.get((e.attrs.get('href') ?? e.attrs.get('xlink:href') ?? '').replace(/^#/, ''));
      if (!cible || ouverts.has(cible) || profondeur >= PROFONDEUR_DES_COPIES || copies > COPIES_AU_PLUS) continue;
      const nombre = (k: string) => parseFloat(e.attrs.get(k) ?? '') || 0;
      const symbole = ['symbol', 'svg'].includes(cible.tag.toLowerCase()), boite = symbole ? (cible.attrs.get('viewBox') ?? '').trim().split(/[\s,]+/).map(Number) : [];
      const [l, h] = [nombre('width'), nombre('height')], echelle = symbole && l && h && boite[2] && boite[3] ? Math.min(l / boite[2], h / boite[3]) : 1;
      const deplace = `translate(${nombre('x')} ${nombre('y')})${echelle !== 1 ? ` scale(${echelle})` : ''}`;
      const attrs = new Map([...e.attrs].filter(([k]) => !['href', 'xlink:href', 'x', 'y', 'width', 'height'].includes(k)));
      e.tag = 'g';
      e.attrs = attrs;
      // La place de la copie est dans un groupe à elle : la transformation écrite sur le <use> reste la sienne.
      const place: NoeudSvg = { tag: 'g', attrs: new Map([['transform', deplace]]), enfants: [], parent: e };
      e.enfants = [place];
      const copie = copier(symbole ? { ...cible, tag: 'g' } : cible, place);
      if (symbole) copie.attrs = new Map([...copie.attrs].filter(([k]) => !['viewBox', 'width', 'height', 'preserveAspectRatio'].includes(k)));
      place.enfants = [copie];
      visiter(place, profondeur + 1, new Set([...ouverts, cible]));
    }
  };
  visiter(fichier, 0, new Set());
}

/** Les tracés d'un symbole dans une lecture (ordinaire, ou « réduire les animations »). */
function tracesDe(symbole: NoeudSvg, styles: Map<NoeudSvg, StyleSvg>, boite: number[], fichier: NoeudSvg, feuille: ReturnType<typeof lireFeuilleSvg>, nonLus: Set<string>): TraceIcone[] {
  const { lineaires, radiaux } = degradesDe(fichier, styles);
  const flous = flousDe(fichier);
  const traces: TraceIcone[] = [];
  const definitions = new Map<string, NoeudSvg>();
  const definir = (n: NoeudSvg) => { const id = n.attrs.get('id'); if (id && ['clippath', 'mask'].includes(n.tag.toLowerCase())) definitions.set(id, n); n.enfants.forEach(definir); };
  definir(fichier);
  /** Les formes d'un <clipPath> (ou d'un <mask> tout blanc) réunies en un tracé, à la place de l'élément coupé. */
  const coupeDe = (valeur: string | undefined, m: Matrice, masque: boolean): { commandes: string; valeurs: number[] } | undefined => {
    const id = /^url\(\s*["']?#([^)"'\s]+)["']?\s*\)$/.exec(valeur ?? '')?.[1], lu = id === undefined ? undefined : definitions.get(id);
    const unites = lu?.attrs.get(masque ? 'maskContentUnits' : 'clipPathUnits');
    if (!lu || unites === 'objectBoundingBox') return undefined;
    let commandes = '', possible = true;
    const valeurs: number[] = [];
    const reunir = (n: NoeudSvg, m: Matrice) => {
      const st = styles.get(n), t = lireTransformation(st?.get('transform'));
      if (!st || !t) { possible = false; return; }
      const ici = composer(m, t), d = cheminDe(n.tag.toLowerCase(), (cle) => n.attrs.get(cle));
      if (n !== lu && !d && n.tag.toLowerCase() !== 'g') { possible = false; return; }
      if (d) {
        const blanc = couleurSvg(st.get('fill') ?? 'black');
        if (masque && !(blanc && blanc.every((x) => x > 0.99) && Number(st.get('opacity') ?? 1) === 1 && (st.get('stroke') ?? 'none') === 'none')) { possible = false; return; }
        const c = lireChemin(d);
        commandes += c.commandes;
        for (let i = 0; i + 1 < c.valeurs.length; i += 2) valeurs.push(...appliquer(ici, [c.valeurs[i]!, c.valeurs[i + 1]!]));
      }
      n.enfants.forEach((e) => reunir(e, ici));
    };
    reunir(lu, m);
    return possible && commandes ? { commandes, valeurs } : undefined;
  };
  type Coupes = NonNullable<TraceIcone['coupes']>;
  const visiter = (n: NoeudSvg, m: Matrice, opacite: number, flou: number | undefined, coupes: Coupes) => {
    const st = styles.get(n)!;
    if (st.get('display') === 'none') return;
    const tag = n.tag.toLowerCase();
    if (n !== symbole && HORS_DESSIN.has(tag)) return;
    if (PAS_REPRIS.has(tag)) { nonLus.add(`<${n.tag}>`); return; }
    // Son flou : un feGaussianBlur ; un autre filtre est nommé.
    const filtre = /^url\(\s*#([^)\s]+)\s*\)$/.exec(st.get('filter') ?? '')?.[1];
    let sonFlou = flou;
    if (filtre) { const f = flous.get(filtre); if (f !== undefined) sonFlou = f; else nonLus.add(`filtre « ${filtre} »`); }
    // Sa transformation : l'attribut et la propriété CSS (autour de « transform-origin ») ; animée, elle se joue à l'écran.
    const anim = lireAnimation(st);
    const images = anim ? feuille.images.get(anim.nom) : undefined;
    const animeLaForme = Boolean(images?.some((i) => i.decls.some(([k]) => k === 'transform')));
    const origine = lireOrigine(st.get('transform-origin'), boite[2] ?? 24, boite[3] ?? 24);
    const autour = (t: Matrice): Matrice => composer(composer([1, 0, 0, 1, origine[0], origine[1]], t), [1, 0, 0, 1, -origine[0], -origine[1]]);
    const sienne = lireTransformation(st.get('transform'));
    if (!sienne) nonLus.add(`transform « ${st.get('transform')} »`);
    // Un « transform » en attribut tourne autour de 0 0 ; écrit en CSS, autour de « transform-origin ».
    const enCss = n.attrs.get('transform') !== st.get('transform');
    const locale = enCss ? autour(sienne ?? IDENTITE) : (sienne ?? IDENTITE);
    const mIci = animeLaForme ? m : composer(m, locale);
    let siennes = coupes;
    for (const genre of ['clip-path', 'mask'] as const) {
      const v = st.get(genre);
      if (v === undefined || v === 'none') continue;
      const c = coupeDe(v, mIci, genre === 'mask');
      if (c) siennes = [...siennes, c]; else nonLus.add(genre);
    }
    const sonOpacite = Number(st.get('opacity') ?? 1);
    if (!FORMES.has(tag)) {
      for (const e of n.enfants) visiter(e, mIci, opacite * (Number.isNaN(sonOpacite) ? 1 : sonOpacite), sonFlou, siennes);
      return;
    }
    const d = cheminDe(tag, (cle) => n.attrs.get(cle));
    if (!d || st.get('visibility') === 'hidden') return;
    const lu = lireChemin(d);
    const valeurs = lu.valeurs.map((v, i) => (i % 2 === 0 ? v : v)).slice();
    for (let i = 0; i + 1 < valeurs.length; i += 2) {
      const x = valeurs[i]!, y = valeurs[i + 1]!;
      valeurs[i] = Number((mIci[0] * x + mIci[2] * y + mIci[4]).toFixed(3));
      valeurs[i + 1] = Number((mIci[1] * x + mIci[3] * y + mIci[5]).toFixed(3));
    }
    const echelleTrait = Math.sqrt(Math.abs(mIci[0] * mIci[3] - mIci[1] * mIci[2])) || 1;
    const fill = st.get('fill') ?? 'black';
    const stroke = st.get('stroke');
    const fixe = st.get('vector-effect') === 'non-scaling-stroke';
    const parTrait = (v: number) => r4(fixe ? v : v * echelleTrait);
    const urlFond = /^url\(\s*#([^)\s]+)\s*\)/.exec(fill)?.[1];
    if (urlFond && !lineaires.has(urlFond) && !radiaux.has(urlFond)) nonLus.add(`remplissage « ${fill} »`);
    const couleurFond = couleurSvg(fill);
    const tirets = (st.get('stroke-dasharray') ?? 'none') === 'none' ? undefined : st.get('stroke-dasharray')!.split(/[\s,]+/).filter(Boolean).map((x) => parTrait(parseFloat(x)));
    const trace: TraceIcone = {
      commandes: lu.commandes,
      valeurs,
      // Comme en SVG, une forme sans « fill » est remplie (en noir, ou à la couleur du texte avec « currentColor ») ; une ligne ne l'est jamais.
      ...(fill !== 'none' && tag !== 'line' ? { remplissage: { opacite: r4(Number(st.get('fill-opacity') ?? 1)), ...(couleurFond ? { couleur: couleurFond } : {}), ...(urlFond && lineaires.has(urlFond) ? { degrade: lineaires.get(urlFond)! } : {}), ...(urlFond && radiaux.has(urlFond) ? { radial: radiaux.get(urlFond)! } : {}) } } : {}),
      ...(stroke !== undefined && stroke !== 'none'
        ? { trait: {
            epaisseur: parTrait(Number(st.get('stroke-width') ?? 1)), opacite: r4(Number(st.get('stroke-opacity') ?? 1)),
            ...(couleurSvg(stroke) ? { couleur: couleurSvg(stroke)! } : {}), ...(fixe ? { fixe: true } : {}),
            ...(tirets?.length ? { tirets } : {}), ...(st.get('stroke-dashoffset') !== undefined && tirets?.length ? { decalage: parTrait(parseFloat(st.get('stroke-dashoffset')!)) } : {}),
            ...(st.get('stroke-linecap') ? { bout: st.get('stroke-linecap')! } : {}), ...(st.get('stroke-linejoin') ? { jointure: st.get('stroke-linejoin')! } : {}),
          } }
        : {}),
    };
    const op = r4(opacite * (Number.isNaN(sonOpacite) ? 1 : sonOpacite));
    if (op !== 1) trace.op = op;
    if (siennes.length) trace.coupes = siennes;
    if (sonFlou !== undefined && sonFlou > 0) trace.flou = r4(sonFlou * echelleTrait);
    if (anim && !images) nonLus.add(`animation « ${anim.nom} » (aucun @keyframes de ce nom)`);
    if (anim && images?.length) {
      if (anim.autres) nonLus.add('plusieurs animations sur un élément (la première est jouée)');
      if (anim.courbe === null) nonLus.add('courbe de temps « steps » (jouée en ligne droite)');
      if (animeLaForme) {
        const base = decomposer(sienne ?? IDENTITE);
        if (base.echelle[0] !== 1 || base.echelle[1] !== 1) trace.echelle = base.echelle;
        if (base.rotation !== 0) trace.rotation = base.rotation;
        if (base.translation[0] !== 0 || base.translation[1] !== 0) trace.translation = base.translation;
      }
      const lues: ImageAnimationSvg[] = images.map((im) => {
        const sortie: ImageAnimationSvg = { p: im.p };
        for (const [k, v] of im.decls) {
          if (k === 'stroke-dashoffset') sortie.decalage = parTrait(parseFloat(v));
          else if (k === 'opacity') sortie.opacite = r4(opacite * parseFloat(v));
          else if (k === 'transform') {
            const t = lireTransformation(v);
            if (!t) { nonLus.add(`transform animé « ${v} »`); continue; }
            const dec = decomposer(t);
            sortie.echelle = dec.echelle;
            // « rotate(360deg) » est un tour entier, pas zéro : l'angle écrit, quand il dit la même place.
            const angle = [...v.matchAll(/rotate\(\s*([^),\s]+)\s*[),]/g)].reduce((s, m) => s + (angleCss(/[a-z]$/i.test(m[1]!) ? m[1]! : `${m[1]}deg`) ?? NaN), 0);
            const tours = (angle - dec.rotation) / 360, rotation = Number.isFinite(tours) && Math.abs(tours - Math.round(tours)) < 1e-3 ? r4(angle) : dec.rotation;
            if (rotation !== 0) sortie.rotation = rotation;
            if (dec.translation[0] !== 0 || dec.translation[1] !== 0) sortie.translation = dec.translation;
          } else if (k === 'animation-timing-function') { const c = lireCourbe(v); if (c) sortie.courbe = c; }
          else nonLus.add(`« ${k} » animé`);
        }
        return sortie;
      });
      // La forme animée se place dans le dessin par ses groupes : sa matrice compte dans l'origine.
      const o = animeLaForme ? appliquer(m, origine) : undefined;
      trace.anim = {
        duree: anim.duree, boucles: anim.boucles, images: lues,
        ...(anim.delai ? { delai: anim.delai } : {}), ...(anim.sens !== 'normal' ? { sens: anim.sens } : {}), ...(anim.courbe ? { courbe: anim.courbe } : {}),
        ...(o ? { origine: o } : {}),
      };
      if (animeLaForme && (m[0] !== 1 || m[1] !== 0 || m[2] !== 0 || m[3] !== 1)) nonLus.add('forme animée dans un groupe tourné ou agrandi');
    }
    traces.push(trace);
  };
  visiter(symbole, IDENTITE, 1, undefined, []);
  return traces;
}

const appliquer = (m: Matrice, p: [number, number]): [number, number] => [r4(m[0] * p[0] + m[2] * p[1] + m[4]), r4(m[1] * p[0] + m[3] * p[1] + m[5])];

/** Une courbe de temps lue dans une image d'animation (« animation-timing-function »). */
function lireCourbe(v: string): [number, number, number, number] | undefined {
  const c = courbeSvg(v);
  return c ?? undefined;
}

/** Un élément du fichier, réécrit pour le site. */
function ecrireSvg(n: NoeudSvg): string {
  const attrs = [...n.attrs].map(([k, v]) => ` ${k}="${v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')}"`).join('');
  return `<${n.tag}${attrs}>${n.texte ?? ''}${n.enfants.map(ecrireSvg).join('')}</${n.tag}>`;
}

/**
 * Ce qu'une icône emploie du reste du fichier : les dégradés, les découpes, les filtres et les formes qu'elle nomme, de proche en proche,
 * et le <style> du fichier quand elle a des classes. Sans eux, le site la montrerait sans ses couleurs ni son mouvement.
 */
function empruntsDe(interieur: string, fichier: NoeudSvg, textes: string[]): string {
  const parId = new Map<string, NoeudSvg>();
  const nommer = (n: NoeudSvg) => { if (n.tag.toLowerCase() === 'symbol') return; const id = n.attrs.get('id'); if (id && !parId.has(id)) parId.set(id, n); n.enfants.forEach(nommer); };
  nommer(fichier);
  const pris = new Map<string, string>(), propres = new Set([...interieur.matchAll(/\bid\s*=\s*["']([^"']+)["']/g)].map((m) => m[1]!));
  const chercher = (texte: string) => {
    for (const m of texte.matchAll(/url\(\s*(?:&quot;|["'])?#([^)"'&\s]+)|href\s*=\s*["']#([^"']+)["']/g)) {
      const id = (m[1] ?? m[2])!, n = parId.get(id);
      if (!n || pris.has(id) || propres.has(id)) continue;
      pris.set(id, '');
      const ecrit = ecrireSvg(n);
      pris.set(id, ecrit);
      chercher(ecrit);
    }
  };
  chercher(interieur);
  const style = /\bclass\s*=/.test(interieur + [...pris.values()].join('')) ? textes.filter((t) => !interieur.includes(t.trim())) : [];
  if (style.length) chercher(style.join('\n'));
  return `${style.length ? `<style>${style.join('\n')}</style>` : ''}${pris.size ? `<defs>${[...pris.values()].join('')}</defs>` : ''}`;
}

export function lireIconesSvg(contenu: string): IconeDessinee[] {
  const racineAttrs = /<svg\b([^>]*)>/i.exec(contenu)?.[1] ?? '';
  // Le fichier entier : ses <style> et ses <defs> valent pour chaque symbole.
  const lire = () => arbreSvg(contenu.replace(/^[\s\S]*?<svg\b[^>]*>/i, '').replace(/<\/svg>\s*$/i, ''), { tag: 'svg', attrs: lireAttributsSvg(racineAttrs), enfants: [] });
  const fichier = lire(), ecrit = lire();
  recopierLesUse(fichier);
  // Le <style> écrit hors des icônes : il vaut pour chacune.
  const communs: string[] = [];
  const horsIcones = (n: NoeudSvg) => { if (n.tag.toLowerCase() === 'symbol') return; if (n.tag === 'style' && n.texte) communs.push(n.texte); n.enfants.forEach(horsIcones); };
  horsIcones(ecrit);
  const textes: string[] = [];
  const styles = (n: NoeudSvg) => { if (n.tag === 'style' && n.texte) textes.push(n.texte); n.enfants.forEach(styles); };
  styles(fichier);
  const feuille = lireFeuilleSvg(textes);
  const ordinaire = stylesCalcules(fichier, feuille, false);
  const reduite = feuille.regles.some((r) => r.reduit) ? stylesCalcules(fichier, feuille, true) : undefined;
  const symboles: NoeudSvg[] = [];
  const chercher = (n: NoeudSvg) => { if (n.tag === 'symbol') symboles.push(n); n.enfants.forEach(chercher); };
  chercher(fichier);
  return symboles.flatMap((symbole) => {
    const nom = symbole.attrs.get('id');
    if (!nom) return [];
    const boite = (symbole.attrs.get('viewBox') ?? '0 0 24 24').trim().split(/[\s,]+/).map(Number);
    const nonLus = new Set(feuille.nonLus);
    const traces = tracesDe(symbole, ordinaire, boite, fichier, feuille, nonLus);
    const reduit = reduite ? tracesDe(symbole, reduite, boite, fichier, feuille, new Set()) : undefined;
    const cadre = (symbole.attrs.get('preserveAspectRatio') ?? '').trim();
    const cadrage = /slice/.test(cadre) ? 'couvre' : cadre === 'none' ? 'etire' : undefined;
    const al = /x(Min|Mid|Max)Y(Min|Mid|Max)/.exec(cadre);
    const place = (m: string) => (m === 'Min' ? 0 : m === 'Max' ? 1 : 0.5);
    const alignement: [number, number] | undefined = al && cadrage !== 'etire' && (al[1] !== 'Mid' || al[2] !== 'Mid') ? [place(al[1]!), place(al[2]!)] : undefined;
    const interieur = /<symbol\b[^>]*\bid\s*=\s*["']([^"']*)["'][^>]*>([\s\S]*?)<\/symbol>/gi;
    let svg = '';
    for (const m of contenu.matchAll(interieur)) if (m[1] === nom) { svg = m[2]!.trim(); svg = empruntsDe(svg, ecrit, communs) + svg; break; }
    return [{
      nom, largeur: boite[2] ?? 24, hauteur: boite[3] ?? 24, svg, traces,
      ...(cadrage ? { cadrage } : {}), ...(alignement ? { alignement } : {}),
      ...(reduit && JSON.stringify(reduit) !== JSON.stringify(traces) ? { reduit } : {}),
      ...(nonLus.size ? { nonLus: [...nonLus] } : {}),
    } as IconeDessinee];
  });
}
