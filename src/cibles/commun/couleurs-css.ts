/** Les couleurs du CSS que les pages dessinées calculent elles-mêmes : les noms, et les espaces « hsl », « hwb », « oklab » et « oklch ». */

/** Les noms de couleurs du CSS (CSS Color 4). */
export const COULEURS_NOMMEES: Readonly<Record<string, string>> = Object.fromEntries(
  ('aliceblue f0f8ff antiquewhite faebd7 aqua 00ffff aquamarine 7fffd4 azure f0ffff beige f5f5dc bisque ffe4c4 black 000000 blanchedalmond ffebcd blue 0000ff blueviolet 8a2be2 brown a52a2a burlywood deb887 '
    + 'cadetblue 5f9ea0 chartreuse 7fff00 chocolate d2691e coral ff7f50 cornflowerblue 6495ed cornsilk fff8dc crimson dc143c cyan 00ffff darkblue 00008b darkcyan 008b8b darkgoldenrod b8860b darkgray a9a9a9 '
    + 'darkgreen 006400 darkgrey a9a9a9 darkkhaki bdb76b darkmagenta 8b008b darkolivegreen 556b2f darkorange ff8c00 darkorchid 9932cc darkred 8b0000 darksalmon e9967a darkseagreen 8fbc8f darkslateblue 483d8b '
    + 'darkslategray 2f4f4f darkslategrey 2f4f4f darkturquoise 00ced1 darkviolet 9400d3 deeppink ff1493 deepskyblue 00bfff dimgray 696969 dimgrey 696969 dodgerblue 1e90ff firebrick b22222 floralwhite fffaf0 '
    + 'forestgreen 228b22 fuchsia ff00ff gainsboro dcdcdc ghostwhite f8f8ff gold ffd700 goldenrod daa520 gray 808080 green 008000 greenyellow adff2f grey 808080 honeydew f0fff0 hotpink ff69b4 indianred cd5c5c '
    + 'indigo 4b0082 ivory fffff0 khaki f0e68c lavender e6e6fa lavenderblush fff0f5 lawngreen 7cfc00 lemonchiffon fffacd lightblue add8e6 lightcoral f08080 lightcyan e0ffff lightgoldenrodyellow fafad2 '
    + 'lightgray d3d3d3 lightgreen 90ee90 lightgrey d3d3d3 lightpink ffb6c1 lightsalmon ffa07a lightseagreen 20b2aa lightskyblue 87cefa lightslategray 778899 lightslategrey 778899 lightsteelblue b0c4de '
    + 'lightyellow ffffe0 lime 00ff00 limegreen 32cd32 linen faf0e6 magenta ff00ff maroon 800000 mediumaquamarine 66cdaa mediumblue 0000cd mediumorchid ba55d3 mediumpurple 9370db mediumseagreen 3cb371 '
    + 'mediumslateblue 7b68ee mediumspringgreen 00fa9a mediumturquoise 48d1cc mediumvioletred c71585 midnightblue 191970 mintcream f5fffa mistyrose ffe4e1 moccasin ffe4b5 navajowhite ffdead navy 000080 '
    + 'oldlace fdf5e6 olive 808000 olivedrab 6b8e23 orange ffa500 orangered ff4500 orchid da70d6 palegoldenrod eee8aa palegreen 98fb98 paleturquoise afeeee palevioletred db7093 papayawhip ffefd5 peachpuff ffdab9 '
    + 'peru cd853f pink ffc0cb plum dda0dd powderblue b0e0e6 purple 800080 rebeccapurple 663399 red ff0000 rosybrown bc8f8f royalblue 4169e1 saddlebrown 8b4513 salmon fa8072 sandybrown f4a460 seagreen 2e8b57 '
    + 'seashell fff5ee sienna a0522d silver c0c0c0 skyblue 87ceeb slateblue 6a5acd slategray 708090 slategrey 708090 snow fffafa springgreen 00ff7f steelblue 4682b4 tan d2b48c teal 008080 thistle d8bfd8 '
    + 'tomato ff6347 turquoise 40e0d0 violet ee82ee wheat f5deb3 white ffffff whitesmoke f5f5f5 yellow ffff00 yellowgreen 9acd32').split(' ').reduce<[string, string][]>((l, m, i, t) => (i % 2 ? l : [...l, [m, `#${t[i + 1]}`]]), []));

type Trois = [number, number, number];
export const enLineaire = (x: number): number => (Math.abs(x) <= 0.04045 ? x / 12.92 : Math.sign(x) * ((Math.abs(x) + 0.055) / 1.055) ** 2.4);
export const enSrgb = (x: number): number => (Math.abs(x) <= 0.0031308 ? x * 12.92 : Math.sign(x) * (1.055 * Math.abs(x) ** (1 / 2.4) - 0.055));

export function oklabDepuis(c: number[]): Trois {
  const [r, v, b] = c.map(enLineaire) as Trois;
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * v + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * v + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * v + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
export function depuisOklab([k, a, b]: number[]): Trois {
  const l = (k! + 0.3963377774 * a! + 0.2158037573 * b!) ** 3, m = (k! - 0.1055613458 * a! - 0.0638541728 * b!) ** 3, s = (k! - 0.0894841775 * a! - 1.291485548 * b!) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map(enSrgb) as Trois;
}
/** « oklch » et « hsl » : la teinte, en degrés, est la dernière ou la première des trois. */
export const oklchDepuis = (c: number[]): Trois => { const [l, a, b] = oklabDepuis(c); return [l, Math.hypot(a, b), ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360]; };
export const depuisOklch = ([l, c, t]: number[]): Trois => depuisOklab([l!, c! * Math.cos((t! * Math.PI) / 180), c! * Math.sin((t! * Math.PI) / 180)]);
export function hslDepuis([r, v, b]: number[]): Trois {
  const haut = Math.max(r!, v!, b!), bas = Math.min(r!, v!, b!), e = haut - bas, l = (haut + bas) / 2;
  if (e === 0) return [0, 0, l];
  const t = haut === r ? ((v! - b!) / e + 6) % 6 : haut === v ? (b! - r!) / e + 2 : (r! - v!) / e + 4;
  return [t * 60, e / (1 - Math.abs(2 * l - 1)), l];
}
export function depuisHsl([t, s, l]: number[]): Trois {
  const f = (n: number) => { const k = (n + (((t! % 360) + 360) % 360) / 30) % 12; return l! - s! * Math.min(l!, 1 - l!) * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  return [f(0), f(8), f(4)];
}

/** « 120 », « 120deg », « .5turn » : des degrés. */
export function angleCss(v: string): number | undefined {
  const lu = /^(-?\d*\.?\d+(?:e-?\d+)?)(deg|turn|rad|grad)?$/i.exec(v.trim());
  return lu ? parseFloat(lu[1]!) * ({ turn: 360, rad: 180 / Math.PI, grad: 0.9 }[lu[2]?.toLowerCase() ?? ''] ?? 1) : undefined;
}

/** « rgb() », « hsl() », « hwb() », « oklab() », « oklch() » : rouge, vert, bleu et opacité, de 0 à 1 ; rien pour un autre espace. */
export function couleurEnFonction(valeur: string): [number, number, number, number] | undefined {
  const lu = /^(rgba?|hsla?|hwb|oklab|oklch)\(([^()]*)\)$/i.exec(valeur.trim());
  if (!lu) return undefined;
  const mots = lu[2]!.split(/[\s,/]+/).filter(Boolean), genre = lu[1]!.toLowerCase().replace(/a$/, '');
  if (mots.length < 3 || mots.length > 4) return undefined;
  /** Un nombre ; un pourcentage vaut cette part de « cent » ; « none » vaut zéro. */
  const nombre = (m: string, cent: number) => (m === 'none' ? 0 : /^-?\d*\.?\d+(?:e-?\d+)?%?$/i.test(m) ? (m.endsWith('%') ? (parseFloat(m) / 100) * cent : parseFloat(m)) : NaN);
  const [a, b, c] = mots as [string, string, string], force = mots[3] === undefined ? 1 : nombre(mots[3], 1), teinte = (m: string) => (m === 'none' ? 0 : angleCss(m) ?? NaN);
  // « hsl(120, 50, 50) » : ces parts s'écrivent aussi sans le signe pour cent.
  const part = (m: string) => nombre(m.endsWith('%') ? m : `${m}%`, 1);
  let rvb: number[];
  if (genre === 'rgb') rvb = [a, b, c].map((m) => nombre(m, 255) / 255);
  else if (genre === 'hsl') rvb = depuisHsl([teinte(a), Math.max(0, Math.min(1, part(b))), part(c)]);
  else if (genre === 'hwb') {
    const blanc = part(b), noir = part(c), somme = blanc + noir;
    rvb = somme >= 1 ? Array(3).fill(blanc / somme) : depuisHsl([teinte(a), 1, 0.5]).map((n) => n * (1 - somme) + blanc);
  } else if (genre === 'oklab') rvb = depuisOklab([nombre(a, 1), nombre(b, 0.4), nombre(c, 0.4)]);
  else rvb = depuisOklch([nombre(a, 1), nombre(b, 0.4), teinte(c)]);
  return [...rvb, force].some(Number.isNaN) ? undefined : [...rvb, force].map((n) => Math.max(0, Math.min(1, n))) as [number, number, number, number];
}

/** Les couleurs système du CSS (CSS Color 4 et synonymes CSS2), en mode clair puis en mode sombre. */
export const COULEURS_SYSTEME_CSS: Readonly<Record<string, readonly [string, string]>> = {
  canvas: ['#ffffff', '#000000'],
  canvastext: ['#000000', '#ffffff'],
  linktext: ['#0000ee', '#9e9eff'],
  visitedtext: ['#551a8b', '#d0adf0'],
  activetext: ['#ff0000', '#ff6b6b'],
  buttonface: ['#f0f0f0', '#2b2b2b'],
  buttontext: ['#000000', '#ffffff'],
  buttonborder: ['#767676', '#ffffff'],
  field: ['#ffffff', '#000000'],
  fieldtext: ['#000000', '#ffffff'],
  highlight: ['#0078d7', '#1aebff'],
  highlighttext: ['#ffffff', '#000000'],
  selecteditem: ['#0078d7', '#1aebff'],
  selecteditemtext: ['#ffffff', '#000000'],
  mark: ['#ffff00', '#ffff00'],
  marktext: ['#000000', '#000000'],
  graytext: ['#6d6d6d', '#a6a6a6'],
  accentcolor: ['#0078d7', '#4cc2ff'],
  accentcolortext: ['#ffffff', '#000000'],
  window: ['#ffffff', '#000000'],
  windowtext: ['#000000', '#ffffff'],
  windowframe: ['#767676', '#ffffff'],
  menutext: ['#000000', '#ffffff'],
  menu: ['#ffffff', '#000000'],
  captiontext: ['#000000', '#ffffff'],
  infobackground: ['#ffffff', '#000000'],
  infotext: ['#000000', '#ffffff'],
  threedface: ['#f0f0f0', '#2b2b2b'],
  threedshadow: ['#767676', '#a6a6a6'],
  threeddarkshadow: ['#000000', '#ffffff'],
  threedhighlight: ['#ffffff', '#767676'],
  threedlightshadow: ['#f0f0f0', '#2b2b2b'],
};

/** Une adresse (« url(canvas.png) ») et un texte entre guillemets ne changent pas. */
const MOTIF_COULEUR_SYSTEME = new RegExp(`url\\([^)]*\\)|"[^"]*"|'[^']*'|(?<![\\w-])(?:${Object.keys(COULEURS_SYSTEME_CSS).join('|')})(?![\\w-(])`, 'gi');

/** Remplace les couleurs système CSS (Canvas, CanvasText, Highlight…) par leur valeur en mode clair ou sombre. */
export function remplacerCouleursSystemeCss(valeur: string, sombre: boolean): { texte: string; change: boolean } {
  let change = false;
  const texte = valeur.replace(MOTIF_COULEUR_SYSTEME, (mot) => {
    const paire = COULEURS_SYSTEME_CSS[mot.toLowerCase()];
    if (!paire) return mot;
    change = true;
    return paire[sombre ? 1 : 0];
  });
  return { texte, change };
}
