/**
 * « dessinee pour 1440 par 900 » : le CSS du projet est résolu ici, élément par élément, comme le
 * ferait un navigateur (sélecteurs complets, priorités, héritage). Chaque élément reçoit le style qui en
 * sort, que le moteur de mise en page de la cible applique au point près : Dessin.swift sur Apple.
 * Le survol n'est pas repris : sur Mac, seul l'état réel d'un élément le change.
 */
import { SvgIllisible } from '../../svg-lecture.js';
import type { Valeur, ComposantHumalis, NoeudVue, Test } from '../../ri/types.js';
import { estLaBranche, seCompletent, seExcluent, tropDeStyles } from './styles-conditionnels.js';
import { composantDessinable, contenuDeLAppel } from './composants-dessines.js';
import { lireIconesSvg, type IconeDessinee } from '../../icones-svg.js';
import { composer, etapesDeTransform, type EtapeDeTransformation } from './transformation-css.js';
import { angleCss, couleurEnFonction, COULEURS_NOMMEES, depuisHsl, depuisOklab, depuisOklch, enLineaire, enSrgb, hslDepuis, oklabDepuis, oklchDepuis, remplacerCouleursSystemeCss } from './couleurs-css.js';
import { PARTIES_GRAPHIQUE } from './graphique/parties.js';
import { defilementDe } from './fil.js';
import { PALETTE_GRAPHIQUE } from './graphique/geometrie.js';
import { aDesMarques } from './textes-marques.js';
import { contenuDePuce, CSS_DES_LISTES, genreDePuce } from './elements-dessines.js';
import { effacerDegradesCss, lireDegradeCss } from './degrades-css.js';
import { lireFiltresCss, lireModeFusionCss, type FiltreJ } from './filtres-css.js';

/**
 * zt et zb : les zones sûres du haut et du bas (« env(safe-area-inset-top) »), lues à l'écran ; mx et mn : le plus grand, le plus
 * petit de plusieurs mesures que seul l'écran connaît (« max(18px, env(safe-area-inset-bottom)) »).
 */
export interface Mesure { p?: number; c?: number; v?: number; w?: number; zt?: number; zb?: number; mx?: Mesure[]; mn?: Mesure[] }
type Marge = Mesure | 'auto';
type CouleurJ = [number, number, number, number];
/** p : une part de la longueur ; q : des pixels en plus (« transparent 15px »). */
interface Arret { c: CouleurJ; p: number; q?: number }
/** Une image de fond : son fichier, sa taille (cover, contain, ou largeur et hauteur), sa place et sa répétition. */
interface ImageFond { n: string; s?: 'cover' | 'contain'; w?: Mesure; h?: Mesure; x: Mesure; y: Mesure; rp?: 'r' | 'x' | 'y' }
/** t : la place et la taille d'une couche de dégradé (« center / 100% 1px »), sans quoi elle remplit la boîte ; r.ci : un cercle, jamais une ellipse. */
interface Fond { im?: ImageFond; c?: CouleurJ; l?: { a: number; rp?: true; s: Arret[] }; /** x, y : le centre, en pour cent, et ses pixels en plus (« at 15px 15px »). */ r?: { x: number; y: number; px?: number; py?: number; rx: number; ry: number; ci?: true; rp?: true; s: Arret[] }; co?: { a: number; x: number; y: number; px?: number; py?: number; s: Arret[] }; t?: { w?: Mesure; h?: Mesure; x: Mesure; y: Mesure; rp?: 'r' | 'x' | 'y' } }
interface Ombre { x: number; y: number; f: number; e: number; c: CouleurJ; i?: boolean }
/** mi : le minimum d'un « minmax(mi, …) » ; sans lui, une part (« 1fr ») garde la place de son contenu. */
interface Piste { m?: Mesure; mi?: Mesure; fr?: number; af?: number; ft?: true }

/** Ce qui part vers Swift : seules les valeurs utiles y sont. */
import { Transitions } from './transitions.js';

export interface StyleJ {
  anneau?: number[];
  choisiFond?: CouleurJ; choisiTexte?: CouleurJ; vertical?: true;
  ornementsDuControle?: StyleJ[];
  pas?: Record<string, number[]>;
  d?: string; ix?: boolean; col?: boolean; wr?: boolean; jc?: string; ai?: string; ji?: string; ac?: string; as?: string; js?: string;
  gl?: number; gc?: number; /** Les écarts entre rangées et entre colonnes qui suivent l'écran ou le bloc ; ils remplacent gl et gc. */ gm?: (Mesure | null)[];
  /** « row-reverse », « column-reverse » ; « wrap-reverse ». */ rv?: true; wv?: true;
  co?: Piste[]; ro?: Piste[]; gcs?: number; gce?: number; grs?: number; gre?: number;
  pa?: [number, number, number, number]; /** Les côtés de `pa` qui suivent l'écran (« clamp(16px, 2vw, 28px) ») : leur mesure ; `pa` garde une valeur proche. */ pm?: (Mesure | null)[]; ma?: [Marge, Marge, Marge, Marge];
  /** Apple : elle coupe, ou porte un verre, dans une partie des cas seulement (memeForme). */ cs?: true; vs?: true;
  /** « width: max-content » (m) ou « fit-content » (f) : la largeur du contenu ; une place offerte ne l'étire pas. */ lk?: 'm' | 'f';
  la?: Mesure; ha?: Mesure; lm?: Mesure; hm?: Mesure; lM?: Mesure; hM?: Mesure;
  /** « position: relative » : les éléments « absolute » qu'il contient, même loin, se mesurent sur lui. */
  re?: boolean;
  ab?: boolean; to?: Mesure; ri?: Mesure; bo?: Mesure; le?: Mesure; z?: number;
  fg?: number; fs?: number; fb?: Mesure;
  /** « appearance: auto » : l'allure du système, pour un bouton « enfonce » (un interrupteur). */ sys?: true;
  /** « -apple-visual-effect: -apple-system-glass-material » : le verre d'Apple, qui répond au doigt (1) ou non (2). */ lg?: number;
  /** « backdrop-filter: blur(…) » : le rayon du flou de ce qui est derrière, en pixels, et ses autres filtres (« saturate », « brightness »…). */ bl?: number; bf?: FiltreJ[];
  /** « filter » et « mix-blend-mode ». */ ft?: FiltreJ[]; mb?: string;
  tx?: Mesure; ty?: Mesure; ro2?: number; /** « scale(…) », et son point fixe en pour cent (« transform-origin »). */ ec?: [number, number]; oo?: [number, number]; /** « skew(…) », « matrix(…) » : a, b, c, d, au plus près de l'élément. */ mt?: [number, number, number, number];
  /** « transition », quand la page dit le sens de son défilement : sa durée en secondes, son attente, sa courbe. */ tn?: { d: number; r?: number; c?: [number, number, number, number] };
  /** « animation » : ses étapes (la part du trajet et le style entier), sa durée, son attente, sa courbe, son nombre de fois (0 : sans fin), son sens, ce qui reste avant et après. */
  ka?: { d: number; r?: number; c?: [number, number, number, number]; n?: number; v?: string; f?: string; e: { p: number; s: StyleJ }[] };
  fo?: Fond[]; ar?: [number, number, number, number];
  bd?: ([number, CouleurJ] | null)[]; om?: Ombre[]; po?: [Mesure, Mesure][]; op?: number; oh?: boolean; sc?: boolean; /** « overscroll-behavior: contain » (Android) : au bout de la zone, la page derrière ne bouge pas. */ rd?: boolean; cach?: boolean;
  ic?: number;
  /** Le contenu centré en hauteur dans la boîte, comme celui d'un <button>. */
  cv?: boolean;
  /** Un <button> dans une ligne flexible : il ne rétrécit pas sous sa largeur naturelle, son mot reste entier (une largeur minimale plus grande garde la main). */
  ins?: boolean;
  /** « -webkit-line-clamp » : le nombre de lignes au plus. */
  lc?: number;
  /** « object-fit » d'une image : « cover » ou « contain ». */
  of?: string;
  /** « object-position » : la part de l'image gardée en vue, de 0 (à gauche, en haut) à 1. */
  oj?: [number, number];
  /** Les quatre bords en tirets (« t ») ou en points (« p »). */
  bt?: 't' | 'p';
  /** « caret-color » : le curseur d'une saisie. */
  cr?: CouleurJ;
  /** « cursor » : le nom du curseur de la souris. */
  cu?: string;
  /** « user-select: text » ou « all » : le texte se sélectionne et se copie. */
  se?: true;
  /**
   * « display: table » (d : « table ») et ses rangées (d : « rangee ») : es, « border-spacing » entre les colonnes et entre les rangées ;
   * cl, « border-collapse: collapse » ; tf, « table-layout: fixed ». cb : une cellule « vertical-align: bottom ».
   */
  es?: [number, number]; cl?: true; tf?: true; cb?: true;
  /** À l'impression : 1, une feuille neuve avant lui ; 2, après lui ; 4, il ne se coupe pas entre deux feuilles. */ pj?: number;
  /** « direction: rtl » : ce qu'elle contient se range de droite à gauche. */ dr?: true;
  /** « writing-mode: vertical-rl » (1) ou « vertical-lr » (2) : les lignes du texte sont debout. */ ev?: 1 | 2;
  /** « content: counter(rang) » dans une liste : ce qui se compte avant elle ; le nombre de la ligne prend la place de « \uE000 » dans « ct ». */ nu?: number;
  /** « column-count », « column-width » : un contenu en colonnes de journal. */ cn?: number; cw?: number;
  /** « overflow-x: auto » : le contenu défile de gauche à droite. */
  sx?: boolean;
  /** Un bloc « fixed » sous un voisin dont le « z-index » est plus grand : il reste à sa place dans la page, au lieu d'être posé devant elle. */
  ep?: true;
  /** « scroll-snap-type: x … » d'une rangée qui défile : elle s'ouvre sur l'élément accroché. */
  sp?: true;
  /** « scroll-snap-align » : l'élément s'accroche à la rangée par son début, son milieu ou sa fin. */
  sa?: 's' | 'c' | 'e';
  /** « aspect-ratio » : la largeur divisée par la hauteur. */
  rt?: number;
  /** « grid-auto-rows » : la taille des rangées implicites. */
  ra?: Piste[];
  /** « grid-auto-flow: dense ». */
  dn?: boolean;
  /** Le haut du remplissage ajoute pz fois la zone sûre du haut (« env(safe-area-inset-top) »). */
  pz?: number;
  /** La couleur de la valeur d'une barre de progression ; « appearance: none » d'une liste déroulante. */
  pv?: CouleurJ; an?: true;
  /** « field-sizing: content » d'une zone de texte ; « scrollbar-width: none ». */
  au?: true; sn?: true;
  /** « scrollbar-width: thin » ; « scrollbar-color » : la couleur du curseur, puis celle de la piste. */ baf?: true; bac?: [CouleurJ, CouleurJ];
  /**
   * « animation-timeline: scroll() » : ce que l'élément devient quand la page a défilé de `de` à `a` points (échelle, largeur, hauteur,
   * opacité) ; ox, oy : le point qui ne bouge pas, en pourcentages. Android seulement.
   */
  dz?: { de: number; a: number; op?: [number, number]; sc?: [number, number]; ty?: [Mesure, Mesure]; fo?: [CouleurJ, CouleurJ]; /** Le flou de ce qui est derrière (« backdrop-filter »). */ fl?: [number, number]; la?: number; ha?: number; ox: number; oy: number };
  /** « mask-image » fait d'un dégradé : il efface le fond. */
  mk?: Fond;
  /** « background-clip: text » : le fond ne se peint que dans les lettres. */
  bct?: true;
  /** Une image de fond SVG (data:), tracée sous le contenu : son rang dans la table des masques. */
  fi?: number;
  /** Sa taille et sa place, quand le CSS les donne (« 0 50% / 22px 22px ») ; sans elles, elle couvre la boîte. Le nom ne sert pas. */
  fip?: ImageFond;
  /** « position: fixed » : placé dans l'écran, il n'avance pas avec la page. */
  fx?: boolean;
  /** « position: sticky » : le haut où il s'arrête. */
  sk?: Mesure;
  /** Le texte qu'un « ::before » ou un « ::after » écrit (« content: "€ " »). */
  ct?: string;
  /** « anchor-name » : le nom sous lequel une fenêtre le trouve. */
  nx?: string;
  /**
   * « position-anchor » d'une fenêtre : l'élément contre lequel elle se pose. xc : pour chaque bord (haut, droite, bas, gauche) mesuré sur lui
   * (« bottom: calc(anchor(top) + 10px) »), la part de l'élément où ce bord commence (0 : son haut ou sa gauche, 1 : son bas ou sa droite) ;
   * `to`, `ri`, `bo`, `le` gardent ce qui s'y ajoute.
   */
  xa?: string; xc?: (number | null)[];
  /** « width: anchor-size(width) » : la largeur (l) ou la hauteur (h) de l'élément nommé, ajoutée à la mesure. */ xs?: { la?: 'l' | 'h'; ha?: 'l' | 'h'; lm?: 'l' | 'h'; hm?: 'l' | 'h' };
  /** « order », « text-decoration: underline », « pointer-events: none ». */
  or?: number; td?: string; pe?: boolean;
  /** Windows : « text-underline-offset », en pixels sous la ligne de base. */
  uo?: number;
  /** « text-decoration-color », « -style » (w : ondulé, d : tirets, p : points, l : double) et « -thickness », en pixels. */
  tdc?: CouleurJ; tds?: 'w' | 'd' | 'p' | 'l'; tde?: number;
  /** « text-indent », en pixels ; « text-wrap: balance » ; « hyphens: auto ». */
  ti?: number; ba?: true; hy?: true;
  /** La couleur du texte indicatif (« ::placeholder »). */
  ph?: CouleurJ;
  /** Android, Windows : le style d'un <option> de la liste ouverte, et celui du choix coché (« option:checked »). */ choixListe?: StyleJ; choixCoche?: StyleJ;
  /** « accent-color » : la couleur d'une case cochée, ou de l'action vers la droite d'une ligne qui glisse. */
  aa?: CouleurJ;
  /** « forced-color-adjust: none » : garde ses couleurs propres même en mode Contraste élevé. */
  fc?: true;
  /** Le trait et le remplissage d'une partie de graphique (« stroke », « stroke-width », « fill ») ; fl transparent : « fill: none ». */
  st?: CouleurJ; sw?: number; fl?: CouleurJ; /** « vector-effect: non-scaling-stroke » : l'épaisseur du trait ne suit pas l'échelle du dessin. */ ve?: true;
  // Texte
  t?: number; g?: number; f?: string; c?: CouleurJ; li?: number; lp?: number; tr?: number; ta?: string; cas?: string; nw?: boolean; el?: boolean; it?: boolean; nb?: boolean; eg?: boolean;
  /** Un mot trop long se coupe : « m », sans changer la plus petite largeur (« overflow-wrap: break-word ») ; « a », n'importe où (« anywhere »). Sans elle, un mot reste entier et dépasse, comme dans un navigateur. */
  cm?: 'm' | 'a';
}

/** Un choix de « :has(…) » : un descendant, un enfant (« > x »), ou l'élément qui suit (« + x »). */
interface ChoixHas { c: Compose; direct: boolean; suivant?: true }
interface Selecteur { parties: Compose[]; liens: string[]; pseudo?: Pseudo }
/** « valeur » et « piste » : les deux parties d'une barre de progression (« ::-webkit-progress-value », « ::-webkit-progress-bar »). */
type Pseudo = 'before' | 'after' | 'selection' | 'placeholder' | 'valeur' | 'piste' | 'voile';
const PSEUDOS: readonly Pseudo[] = ['before', 'after', 'selection', 'placeholder', 'valeur', 'piste', 'voile'];
/**
 * Une partie d'un sélecteur. « impossible » : le traducteur ne sait pas la lire (la règle est écartée) ;
 * « jamais » : elle ne convient à aucun élément d'un dessin, qui n'a ni attribut ni état (survol, focus…).
 * « a » : chaque « :has(…) », avec ses choix ; « direct » pour « :has(> x) ».
 */
interface Compose { /** « @container » : le bloc mesuré qui entoure l'élément doit porter ces marques. */ conteneurs?: string[]; /** « [data-humalis="bouton_pause"] » : l'élément de cet identifiant, comme sur le site. */ dataHumalis?: string; racine?: boolean; theme?: 'clair' | 'sombre'; seul?: boolean; places?: Place[]; tag?: string; id?: string; classes: string[]; premier?: boolean; dernier?: boolean; non: Compose[]; a: ChoixHas[][]; ou?: Compose[]; sansPoids?: boolean; impossible?: boolean; jamais?: boolean }
/** Chaque « :has(…) » d'une partie, ceux que « :not(…) » et « :is(…) » contiennent compris. */
const hasDe = (c: Compose): ChoixHas[][] => {
  let lus = hasDesComposes.get(c);
  if (!lus) hasDesComposes.set(c, (lus = [...c.a, ...c.non.flatMap(hasDe), ...(c.ou ?? []).flatMap(hasDe)]));
  return lus;
};
const hasDesComposes = new WeakMap<Compose, ChoixHas[][]>();
/** « :nth-child(2n+1) » : a = 2, b = 1 ; `fin` compte depuis la fin, `memeBalise` ne compte que les éléments de même balise. */
interface Place { a: number; b: number; fin?: boolean; memeBalise?: boolean; ecrit: string }
/** Les conditions d'une règle : la largeur (« @media »), le mode sombre et l'appareil de sa feuille. */
/** Où la page est dessinée. Un ordinateur a une souris, un téléphone et une tablette un doigt. */
/** Les familles génériques du CSS, dans les polices de Windows ; vide : un nom que seul un autre système connaît. */
const FAMILLES_WINDOWS: Record<string, string> = {
  serif: 'Times New Roman', 'sans-serif': 'Arial', 'system-ui': 'Segoe UI Variable Text, Segoe UI', monospace: 'Consolas',
  cursive: 'Comic Sans MS', fantasy: 'Impact', 'ui-serif': '', 'ui-sans-serif': '', 'ui-rounded': '', 'ui-monospace': '', '-apple-system': '', blinkmacsystemfont: '',
};
export type Appareil = 'ios' | 'macos' | 'windows' | 'android';
/** Un écran que l'on touche, de la taille de l'appareil : iPhone, iPad, Android. */
const auDoigt = (os: Appareil): boolean => os === 'ios' || os === 'android';

interface Condition { /** « @container » : les marques du bloc qui se mesure. */ conteneurs?: string[]; /** « (hover: hover) » : avec une souris, ou sans. */ souris?: boolean; min?: number; max?: number; /** « (max-height: 500px) » : la hauteur de l'écran. */ hauteurMin?: number; hauteurMax?: number; /** « (orientation: portrait) » : plus haut que large, ou carré. */ portrait?: boolean; sombre?: boolean; /** « (prefers-contrast: more) » : contraste accru demandé. */ contraste?: boolean; /** « (forced-colors: active) » : palette de contraste élevé forcée par le système. */ couleursForcees?: boolean; /** « (prefers-reduced-motion: reduce) » : animations réduites demandées. */ mouvementReduit?: boolean; /** « @media print », ou « @media screen ». */ impression?: boolean; os?: Appareil; /** « @container (max-width: 34rem) » : seulement dans un conteneur aussi étroit. */ conteneurMax?: number; /** Une requête de conteneur que le dessin ne lit pas. */ jamais?: boolean; /** « @container scroll-state(scrolled: block-end) » : la page vient de descendre ; « block-start » : de remonter. */ defile?: typeof DESCEND | typeof REMONTE }

/** Une façon de voir la page : une largeur d'écran, une hauteur, debout ou couché si une règle le demande, en clair ou en sombre, et selon les préférences d'accessibilité. */
export interface Variante { largeur: number; sombre: boolean; portrait?: boolean; hauteur?: number; contraste?: boolean; couleursForcees?: boolean; mouvementReduit?: boolean; /** Sur le papier. */ impression?: true }
interface Regle { selecteur: Selecteur; specificite: number; rang: number; declarations: [string, string, boolean][]; condition: Condition; projet?: boolean }

const avecSouris = (os: Appareil): boolean => !auDoigt(os);

/** « @media (min-width: 900px) and (max-width: 1200px) » ; undefined : la règle ne vaut jamais pour un dessin. */
export function conditionMedia(requete: string): Condition | undefined {
  const c: Condition = {};
  const texte = requete.replace(/^@media\s*/i, '').trim().toLowerCase();
  for (const morceau of texte.split(',')[0]!.split(/\s+and\s+/)) {
    const m = morceau.trim();
    if (m === '' || m === 'all') continue;
    const support = /^(?:only\s+)?(screen|print)$/.exec(m)?.[1];
    if (support) { c.impression = support === 'print'; continue; }
    const theme = /^\(\s*prefers-color-scheme\s*:\s*(dark|light)\s*\)$/.exec(m);
    if (theme) { if (c.sombre !== undefined && c.sombre !== (theme[1] === 'dark')) return undefined; c.sombre = theme[1] === 'dark'; continue; }
    const contraste = /^\(\s*prefers-contrast\s*:\s*(more|less|no-preference|custom)\s*\)$/.exec(m)?.[1];
    if (contraste) {
      if (contraste === 'less') return undefined;
      const voulue = contraste === 'more' || contraste === 'custom';
      if (c.contraste !== undefined && c.contraste !== voulue) return undefined;
      c.contraste = voulue;
      continue;
    }
    const forcees = /^\(\s*forced-colors\s*:\s*(active|none)\s*\)$/.exec(m)?.[1];
    if (forcees) {
      const voulue = forcees === 'active';
      if (c.couleursForcees !== undefined && c.couleursForcees !== voulue) return undefined;
      c.couleursForcees = voulue;
      continue;
    }
    const mouvement = /^\(\s*prefers-reduced-motion\s*:\s*(reduce|no-preference)\s*\)$/.exec(m)?.[1];
    if (mouvement) {
      const voulue = mouvement === 'reduce';
      if (c.mouvementReduit !== undefined && c.mouvementReduit !== voulue) return undefined;
      c.mouvementReduit = voulue;
      continue;
    }
    // « (hover: hover) » : une souris ; « (pointer: coarse) » : un doigt.
    const souris = /^\(\s*(?:any-)?(?:hover\s*:\s*(hover|none)|pointer\s*:\s*(fine|coarse))\s*\)$/.exec(m);
    if (souris) { c.souris = souris[1] === 'hover' || souris[2] === 'fine'; continue; }
    const sens = /^\(\s*orientation\s*:\s*(portrait|landscape)\s*\)$/.exec(m)?.[1];
    if (sens) { if (c.portrait !== undefined && c.portrait !== (sens === 'portrait')) return undefined; c.portrait = sens === 'portrait'; continue; }
    const l = /^\(\s*(min|max)-(width|height)\s*:\s*([\d.]+)\s*(px|em|rem)?\s*\)$/.exec(m);
    if (!l) return undefined;
    const v = Number(l[3]) * (l[4] === 'em' || l[4] === 'rem' ? 16 : 1);
    if (l[2] === 'height') { if (l[1] === 'min') c.hauteurMin = Math.max(c.hauteurMin ?? 0, v); else c.hauteurMax = Math.min(c.hauteurMax ?? Infinity, v); }
    else if (l[1] === 'min') c.min = Math.max(c.min ?? 0, v);
    else c.max = Math.min(c.max ?? Infinity, v);
  }
  return c;
}

/** Les hauteurs d'une requête écrite dans une autre : les deux valent. */
const enHauteur = (a: Condition, b: Condition): Condition => ({
  ...(a.hauteurMin !== undefined || b.hauteurMin !== undefined ? { hauteurMin: Math.max(a.hauteurMin ?? 0, b.hauteurMin ?? 0) } : {}),
  ...(a.hauteurMax !== undefined || b.hauteurMax !== undefined ? { hauteurMax: Math.min(a.hauteurMax ?? Infinity, b.hauteurMax ?? Infinity) } : {}),
});

/** « @media (max-width: 700px), (orientation: portrait) » : une condition par requête ; la règle vaut si l'une d'elles est vraie. */
const conditionsMedia = (requete: string): Condition[] => requete.replace(/^@media\s*/i, '').split(',').flatMap((r) => conditionMedia(r) ?? []);

/** Un composant écrit à sa place : les noms de ses paramètres, et l'appel qui l'entoure. */
interface AppelDeComposant { noms: Set<string>; /** Ceux qui reçoivent la valeur du même nom (« avec site site ») : ils ne la cachent pas. */ passent: Set<string>; dans?: AppelDeComposant }
export type AppelDeVue = Extract<NoeudVue, { type: 'composant' }>;
/** Une vue à part : la page, ou l'appel d'un composant qui garde des données. `instance` : le composant écrit à sa place qui l'appelle. */
interface Vue { appel?: AppelDeVue; dans?: Vue; instance?: AppelDeComposant }
/** Un élément de la page, avec ce qui l'entoure. */
interface Boite {
  noeud?: NoeudVue;
  /** Le dessin de « avec icone » : un élément <svg> dans celui-ci, comme sur le web. */
  iconeDe?: NoeudVue;
  /** Le bouton d'un choix de fichier : <label class="humalis-fichier-bouton">, comme sur le web. */
  boutonFichierDe?: NoeudVue;
  /** L'étoile d'un champ obligatoire : <span class="humalis-obligatoire"> *</span> dans le <span> du libellé. */
  etoileDe?: NoeudVue;
  /** Le libellé d'un champ obligatoire : le <span> qui entoure son texte et son étoile, comme sur le web. */
  libelleDe?: NoeudVue;
  /** L'œil d'un mot de passe (Windows, où la page le dessine elle-même). */
  oeilDe?: NoeudVue;
  /** Une partie d'un graphique (son dessin, une forme, la légende, la table) : le graphique, et la clé de la partie. */
  partieDe?: { noeud: NoeudVue; cle: string };
  /** Le <label> (ou le <fieldset>) qui entoure un champ, comme sur le web. */
  champDe?: NoeudVue;
  tag: string;
  classes: Set<string>;
  parent?: Boite;
  enfants: Boite[];
  boucle?: object;
  branches: [object, number][];
  /** La vue Swift où l'élément est écrit : la page, ou l'appel d'un composant qui garde des données (sa vue à part). */
  portee?: Vue;
  /** Les « calcul » locaux déjà déclarés là où l'élément est écrit : une condition ne lit qu'eux, pas ceux d'après. */
  locales?: ReadonlySet<string>;
  /** L'appel de composant où l'élément est écrit : ses paramètres n'existent que là. « null » : la page elle-même. */
  instance?: AppelDeComposant | null;
}

/** « avec style "lecture" si lecture » : l'élément qui reçoit les classes, les classes, et la condition. */
interface ClassesSi { boite: Boite; classes: string[]; si: Test }

/**
 * La condition d'un bloc de la page, lue dans un composant qui garde des données : sa vue à part ne la voit pas, l'appel la lui donne
 * (« duParent1 »). `appel` : la vue où elle se calcule, rien pour la page.
 */
export interface ConditionDuParent { type: 'duParent'; cle: string; si: Test; appel?: AppelDeVue }
export const conditionDuParent = (si: Test): ConditionDuParent | undefined => ((si as unknown as ConditionDuParent).type === 'duParent' ? (si as unknown as ConditionDuParent) : undefined);

/** Les conditions qu'un composant reçoit, et le nom de chacune dans sa vue : « duParent1 », dans l'ordre où elles arrivent. */
export class ConditionsRecues {
  private readonly noms = new Map<string, string>();
  constructor(conditions: ConditionDuParent[] = []) { this.ajouter(conditions); }
  ajouter(conditions: ConditionDuParent[]): void { for (const c of conditions) if (!this.noms.has(c.cle)) this.noms.set(c.cle, `duParent${this.noms.size + 1}`); }
  nom(c: ConditionDuParent): string | undefined { return this.noms.get(c.cle); }
  tous(): string[] { return [...this.noms.values()]; }
}

/** Le contraire d'un test : « non (a et b) » vaut « non a ou non b ». */
function nier(t: Test): Test {
  if (t.operateur === 'et' || t.operateur === 'ou') {
    const c = t as Extract<Test, { gauche: Test }>;
    return { operateur: c.operateur === 'et' ? 'ou' : 'et', gauche: nier(c.gauche), droite: nier(c.droite) } as Test;
  }
  return { ...t, negation: !(t as { negation?: boolean }).negation } as Test;
}

/** La marque d'une branche présente (« si … » vrai, ou son « sinon ») : posée par une condition de style, lue par « :has ». */
const MARQUE_PRESENCE = '§presente';

/**
 * Les états d'un élément, posés comme des classes : le survol et le focus, que la vue suit elle-même ; « desactive » et
 * « enfonce », que le programme donne.
 */
const DESCEND = '§descend', REMONTE = '§remonte';
/** « @container equipe (max-width: 760px) » : la marque du bloc nommé quand il est aussi étroit : « §c|equipe|auPlus(760) ». */
const CONTENEUR = '§c|';
/** Les marques d'un « @container » ; rien si le dessin ne sait pas lire sa question. */
function marquesDeConteneur(selecteur: string): string[] | undefined {
  const m = /^@container\s+(?:(?!not\b)([\w-]+)\s+)?(\(.*\))$/s.exec(selecteur.replace(/\s+/g, ' ').trim());
  if (!m) return undefined;
  const marques: string[] = [];
  for (const morceau of m[2]!.split(/\s+and\s+/)) {
    const l = /^\(\s*(?:(min|max)-(?:width|inline-size)\s*:|(?:width|inline-size)\s*(<=|>=|<|>))\s*([\d.]+)\s*(px|em|rem)\s*\)$/.exec(morceau);
    if (!l) return undefined;
    const quoi = l[1] === 'min' || l[2] === '>=' ? 'auMoins' : l[1] === 'max' || l[2] === '<=' ? 'auPlus' : l[2] === '<' ? 'moinsDe' : 'plusDe';
    marques.push(`${CONTENEUR}${m[1] ?? ''}|${quoi}(${Number(l[3]) * (l[4] === 'px' ? 1 : 16)})`);
  }
  return marques;
}
const VISIBLE = '§visible', DEDANS_FOCUS = '§dedansFocus';
const INVALIDE = '§invalide', OBLIGATOIRE = '§obligatoire', CHAMP = '§champ';
const APPUI = '§appui';
const SURVOL = '§survol', FOCUS = '§focus', BLOQUE = '§bloque', ENFONCE = '§enfonce', BASCULE = '§bascule', VIDE = '§vide', COCHE = '§coche', /** « [aria-selected="true"] » d'un onglet, « [aria-expanded="true"] » d'un déroulant ; puis l'attribut, quelle que soit sa valeur. */ OUVERT = '§ouvert', OUVRANT = '§ouvrant';
/** « input[type="checkbox"] » : la sorte de saisie, comme sur le web. Une case n'a pas le fond ni la hauteur des autres champs. */
const TYPES_DE_SAISIE: Record<string, string> = { choix: 'radio', case: 'checkbox', motDePasse: 'password', email: 'email' };
const typeDeSaisie = (type: string): string => `§type-${type}`;
const ETATS_SUIVIS: Record<string, string> = { required: OBLIGATOIRE, invalid: INVALIDE, active: APPUI, hover: SURVOL, focus: FOCUS, 'focus-visible': VISIBLE, 'focus-within': DEDANS_FOCUS, disabled: BLOQUE, 'placeholder-shown': VIDE, checked: COCHE };

/** La condition « l'élément est survolé », « il a le focus » : lue de la vue qui l'entoure (EtatVueHumalis), jamais du programme. */
export interface EtatVue { type: 'etatVue'; numero: number; etat: 'focusVisible' | 'focusDedans' | 'appui' | 'survol' | 'focus' | 'descend' | 'remonte' | 'toujours' | 'largeur'; /** « @container » : la mesure du bloc et sa limite, en pixels. */ limite?: string }
const enEtat = (si: Test): EtatVue | undefined => ((si as unknown as EtatVue).type === 'etatVue' ? (si as unknown as EtatVue) : undefined);
/** Les parties du code d'un texte mis en forme, dans l'ordre où les applications les reçoivent. */
export const PARTIES_DU_CODE = ['pre', 'code', 'ajoute', 'retire', 'mot', 'p'] as const;
export const conditionDEtat = (si: Test): string | undefined => { const lu = enEtat(si); return lu && (lu.etat === 'toujours' ? TOUJOURS : lu.etat === 'largeur' ? `largeur${lu.numero}.${lu.limite}` : deLaPage(lu) ? `DefilementHumalis.${lu.etat}` : `etat${lu.numero}.${lu.etat}`); };
/** Le sens du défilement est celui de la page entière : aucune vue ne le porte. */
const deLaPage = (e: EtatVue): boolean => e.numero < 0;
/** Une condition toujours vraie : son cas s'écrit seul, sans question. */
export const TOUJOURS = 'true';

/** Les conditions de style qui touchent un élément, et le calcul d'un de leurs cas (le cas n° k : les conditions dont le bit est à 1). */
interface CasDeClasses { conds: ClassesSi[]; avec: <T>(k: number, faire: () => T) => T; hParent: (k: number) => Herite; /** Le cas à la place de celui-ci, quand deux de ses conditions ne sont jamais vraies ensemble. */ possible: (k: number) => number; milieux: { style: StyleJ; herite: Herite }[] }

/** Ce dont hérite le contenu, en un texte : deux héritages égaux ont le même. */
const cleHerite = (h: Herite): string => {
  let cle = clesDesHeritages.get(h);
  if (cle === undefined) clesDesHeritages.set(h, (cle = JSON.stringify({ ...h, vars: cleDesVariables(h.vars) })));
  return cle;
};
const clesDesHeritages = new WeakMap<Herite, string>();
/** Les variables CSS dont hérite un élément, en un numéro : souvent des centaines, presque toujours les mêmes. */
const cleDesVariables = (vars: Map<string, string>): number => {
  let numero = numerosDesVariables.get(vars);
  if (numero === undefined) {
    const texte = JSON.stringify([...vars]);
    numero = variablesConnues.get(texte);
    if (numero === undefined) variablesConnues.set(texte, (numero = variablesConnues.size));
    numerosDesVariables.set(vars, numero);
  }
  return numero;
};
const numerosDesVariables = new WeakMap<Map<string, string>, number>();
const variablesConnues = new Map<string, number>();

/** Dans une boucle, une ligne peut être la première, la dernière, ou entre les deux. */
interface Rang { premier: boolean; dernier: boolean; boucle?: object; /** Une ligne sur deux : la deuxième, la quatrième… (`true`), ou la première, la troisième… */ paire?: boolean }
const DEDANS: Rang = { premier: false, dernier: false };

interface Herite { /** « scrollbar-color ». */ bac?: [CouleurJ, CouleurJ]; t: number; g: number; f?: string; c: CouleurJ; tfc?: CouleurJ; li?: number; lp?: number; tr?: number; ta?: string; cas?: string; nw?: boolean; it?: boolean; nb?: boolean; eg?: boolean; cm?: 'm' | 'a'; aa?: CouleurJ; /** « list-style-type ». */ pu?: string; dr?: true; ev?: 1 | 2; ti?: number; ba?: boolean; hy?: boolean; fca?: boolean; vars: Map<string, string> }

export interface EntreeStyle {
  /** Le code Swift du style. */
  code: string;
  /** Celui du style actif, pour un lien vers la page ouverte. */
  actif?: string;
  /**
   * « avec style "choisi" si … » : les conditions, et le style de chaque cas. Le cas n° k a les classes de
   * chaque condition dont le bit est à 1 (bit 0 pour la première condition).
   */
  selon?: { si: Test[]; cas: string[]; avant?: string[]; apres?: string[] };
  avant?: string;
  apres?: string;
  /** « object-fit » d'une image : remplir (cover) ou contenir (contain). */
  ajustement?: 'remplir' | 'contenir';
  /** « object-position », de 0 à 1. */
  visee?: [number, number];
  /** « font-size: 0 » : le texte ne se voit pas, et reste le nom que lit VoiceOver. */
  texteCache?: true;
  masque: boolean;
  /** Une barre dont une règle dépend de la valeur (« progress[value="3"] ») : le style de chacune de ces valeurs. */
  parValeur?: [number, string][];
  /** « largeur reglable » : le côté du voisin, d'où le bord se glisse ; absent sans voisin à côté. */
  bord?: 'droite' | 'gauche';
  /** Le même, façon par façon de voir la page (varianteHumalis) : 1 à droite, -1 à gauche, 0 sans bord. Absent s'il ne change pas. */
  bords?: number[];
}

/** Ce que le navigateur donne avant toute feuille : les mêmes valeurs que Chrome et Safari. */
export const BASE_DU_NAVIGATEUR = `
div,section,header,footer,main,aside,nav,form,fieldset,legend,h1,h2,h3,h4,h5,h6,p,ul,ol,li{display:block}
h1{font-size:2em;font-weight:700;margin:.67em 0} h2{font-size:1.5em;font-weight:700;margin:.83em 0} h3{font-size:1.17em;font-weight:700;margin:1em 0}
h4{font-weight:700;margin:1.33em 0} h5{font-size:.83em;font-weight:700;margin:1.67em 0} h6{font-size:.67em;font-weight:700;margin:2.33em 0}
p{margin:1em 0} ul,ol{margin:1em 0;padding-left:40px}
input,textarea,select{font-size:13.333px;font-weight:400;text-align:start;padding:1px 2px;border:2px solid #767676;background:#ffffff;color:#000000}
textarea{padding:2px}
select{padding:0;border-radius:4px}
button,select{box-sizing:border-box}
fieldset{margin:0 2px;padding:.35em .75em .625em;border:2px solid #c0c0c0}
legend{padding:0 2px}
.humalis-mot-de-passe-oeil{color:inherit;opacity:0.7}
.humalis-graphique-large,.humalis-graphique-etroit{font-size:14px}
.humalis-graphique-vide{margin:0;padding:1rem;border:1px dashed rgb(138 138 144 / 0.6);border-radius:0.5rem}
.humalis-case > input{box-sizing:border-box;width:13px;height:13px;margin:3px 3px 3px 4px;padding:0;border:none;background:transparent}
.humalis-interrupteur > input{width:auto;height:auto;margin:0}
dialog{display:block;inset:0;padding:1em;border:2px solid #000000;background:#ffffff;color:#000000}
@media (prefers-color-scheme:dark){input,textarea,select{border-color:#858585;background:#3b3b3b;color:#ffffff} dialog{border-color:#ffffff;background:#121212;color:#ffffff}}
table{display:table;box-sizing:border-box;border-spacing:2px} caption{display:block;text-align:center} thead,tbody{display:table-row-group} tr{display:table-row} th,td{display:table-cell;padding:1px;vertical-align:middle} th{font-weight:700;text-align:center} .humalis-legende-de-tableau{display:contents} ${CSS_DES_LISTES}
svg{display:inline-block;width:1em;height:1em} button{display:inline-block;text-align:center} a,span,label,code{display:inline} code{font-family:monospace} a{text-decoration:underline} img,input,textarea,select{display:inline-block}
.humalis-ligne{display:flex;flex-wrap:wrap;align-items:center;gap:.75rem}
.humalis-colonne{display:flex;flex-direction:column;gap:.75rem}
.humalis-grille{display:grid;grid-template-columns:repeat(auto-fill,minmax(16rem,1fr));gap:1rem}
`;

const NOMMEES = COULEURS_NOMMEES;
/** Le curseur d'une barre dont le site ne dit que la piste ou la finesse. */
const GRIS_DE_BARRE: CouleurJ = [0.5, 0.5, 0.5, 0.6];
const PROPRIETES_DE_BARRE = { largeur: '-humalis-barre', curseur: '-humalis-barre-curseur', piste: '-humalis-barre-piste' } as const;
/** « .zone::-webkit-scrollbar(-thumb, -track) » : la même chose, dite à la zone elle-même. */
function reglesDeBarre(selecteur: string, declarations: [string, string, boolean][]): { selecteur: string; declarations: [string, string, boolean][] } {
  const m = /^(.*?)::-webkit-scrollbar(-thumb|-track)?$/s.exec(selecteur.trim());
  if (!m) return { selecteur, declarations };
  const base = m[1]!.trim(), dites: [string, string, boolean][] = [];
  for (const [p, v, i] of declarations) {
    if (m[2]) { if (p === 'background' || p === 'background-color') dites.push([m[2] === '-thumb' ? PROPRIETES_DE_BARRE.curseur : PROPRIETES_DE_BARRE.piste, v, i]); }
    else if (p === 'display' && v === 'none') dites.push([PROPRIETES_DE_BARRE.largeur, 'none', i]);
    // Une barre de Chrome a 15 pixels, une fine en a 11 ou moins.
    else if (p === 'width' && /^[\d.]+(px)?$/.test(v)) dites.push([PROPRIETES_DE_BARRE.largeur, parseFloat(v) === 0 ? 'none' : parseFloat(v) <= 11 ? 'thin' : 'auto', i]);
  }
  return { selecteur: !base || /[\s>+~]$/.test(m[1]!) ? `${base} *`.trim() : base, declarations: dites };
}
const ETATS = new Set(['hover', 'focus', 'focus-visible', 'focus-within', 'active', 'visited', 'checked', 'disabled', 'selection', 'target', 'open', 'empty', 'invalid', 'valid', 'required', 'marker', '-webkit-scrollbar', '-webkit-search-cancel-button', 'backdrop', 'modal']);

function separer(texte: string, separateur: (c: string) => boolean): string[] {
  const parties: string[] = [];
  let profondeur = 0, courant = '', guillemet = '';
  for (const c of texte) {
    if (guillemet) { courant += c; if (c === guillemet) guillemet = ''; continue; }
    if (c === '"' || c === "'") { guillemet = c; courant += c; continue; }
    if (c === '(') profondeur++;
    if (c === ')') profondeur--;
    if (profondeur === 0 && separateur(c)) { if (courant.trim()) parties.push(courant.trim()); courant = ''; } else courant += c;
  }
  if (courant.trim()) parties.push(courant.trim());
  return parties;
}
const parEspaces = (v: string) => separer(v, (c) => /\s/.test(c));
const parVirgules = (v: string) => separer(v, (c) => c === ',');
const quatre = <T>(p: T[]): [T, T, T, T] | undefined => (p.length === 1 ? [p[0], p[0], p[0], p[0]] : p.length === 2 ? [p[0], p[1], p[0], p[1]] : p.length === 3 ? [p[0], p[1], p[2], p[1]] : p.length === 4 ? [p[0], p[1], p[2], p[3]] : undefined);
const arrondir = (n: number) => Number(n.toFixed(3));

/** Le contenu d'un sélecteur « a b > c + d », découpé. */
/** Vrai si le texte, hors parenthèses et crochets, contient un combinateur (« > », « + », « ~ » ou un espace entre deux composés). */
function aUnCombinateur(texte: string): boolean {
  let profondeur = 0;
  const t = texte.trim();
  for (const c of t) {
    if (c === '(' || c === '[') profondeur++;
    else if (c === ')' || c === ']') profondeur--;
    else if (profondeur === 0 && (c === '>' || c === '+' || c === '~' || /\s/.test(c))) return true;
  }
  return false;
}

/**
 * « X :is(A, B > C) Y » : quand un choix de « :is() » ou « :where() » a un combinateur, le sélecteur se déplie en un
 * sélecteur par choix (« X A Y », « X B > C Y »), comme le navigateur les accepte. Le reste du composé (« .large:is(…) »)
 * se rattache au dernier composé du choix. Sans choix complexe, rien ne change.
 */
function deplierIs(selecteur: string): string[] {
  const m = /:(is|where)\(/.exec(selecteur);
  if (!m) return [selecteur];
  let profondeur = 1, fin = m.index + m[0].length;
  while (fin < selecteur.length && profondeur > 0) { if (selecteur[fin] === '(') profondeur++; if (selecteur[fin] === ')') profondeur--; fin++; }
  const argument = selecteur.slice(m.index + m[0].length, fin - 1);
  const choix = parVirgules(argument).map((a) => a.trim()).filter(Boolean);
  // Le reste du sélecteur, déplié lui aussi (un second « :is ») ; sans choix complexe, ce « :is » reste tel quel.
  const suite = (avant: string, apres: string, milieu: string) => deplierIs(avant + milieu + apres);
  if (!choix.some(aUnCombinateur)) {
    const apres = deplierIs(selecteur.slice(fin));
    return apres.map((a) => selecteur.slice(0, fin) + a);
  }
  // Les bornes du composé qui porte le « :is » : du dernier combinateur avant lui au premier après lui.
  const borne = (i: number, pas: 1 | -1): number => {
    let p = 0;
    for (; pas === 1 ? i < selecteur.length : i >= 0; i += pas) {
      const c = selecteur[i]!;
      if (c === (pas === 1 ? '(' : ')') || c === (pas === 1 ? '[' : ']')) p++;
      else if (c === (pas === 1 ? ')' : '(') || c === (pas === 1 ? ']' : '[')) p--;
      else if (p === 0 && (c === '>' || c === '+' || c === '~' || /\s/.test(c))) return i;
    }
    return pas === 1 ? selecteur.length : -1;
  };
  const debutCompose = borne(m.index - 1, -1) + 1;
  const finCompose = borne(fin, 1);
  const avant = selecteur.slice(0, debutCompose);
  const apres = selecteur.slice(finCompose);
  const reste = selecteur.slice(debutCompose, m.index) + selecteur.slice(fin, finCompose);
  const balise = /^[a-zA-Z][\w-]*/.exec(reste)?.[0];
  const autres = balise ? reste.slice(balise.length) : reste.replace(/^\*/, '');
  return choix.flatMap((a) => {
    // Le dernier composé du choix reçoit le reste : sa balise en tête, ses classes et ses états à la suite.
    const coupe = a;
    let i = coupe.length - 1, p = 0;
    for (; i >= 0; i--) {
      const c = coupe[i]!;
      if (c === ')' || c === ']') p++;
      else if (c === '(' || c === '[') p--;
      else if (p === 0 && (c === '>' || c === '+' || c === '~' || /\s/.test(c))) break;
    }
    const tete = coupe.slice(0, i + 1);
    let dernier = coupe.slice(i + 1);
    if (balise) {
      const sienne = /^[a-zA-Z][\w-]*/.exec(dernier)?.[0];
      if (sienne && sienne.toLowerCase() !== balise.toLowerCase()) return [];
      dernier = balise + (sienne ? dernier.slice(sienne.length) : dernier.replace(/^\*/, ''));
    }
    return suite(avant, apres, tete + dernier + autres);
  });
}

/** La même règle, lue seulement sous une page qui vient de défiler dans ce sens ; sa priorité ne change pas. */
function sousLaPage(s: Selecteur, sens: string): Selecteur {
  const [premier, ...suite] = s.parties;
  if (premier && (premier.tag === 'html' || premier.racine)) return { ...s, parties: [{ ...premier, classes: [...premier.classes, sens] }, ...suite] };
  return { ...s, parties: [{ tag: 'html', classes: [sens], non: [], a: [] }, ...s.parties], liens: [' ', ...s.liens] };
}

function lireSelecteur(brut: string): Selecteur | undefined {
  let texte = brut.trim();
  let pseudo: Selecteur['pseudo'];
  const avant = /::?(before|after|selection|placeholder)\s*$/.exec(texte);
  if (avant) { pseudo = avant[1] as Pseudo; texte = texte.slice(0, avant.index) || '*'; }
  const barre = /::-webkit-progress-(value|bar)\s*$/.exec(texte);
  if (barre) { pseudo = barre[1] === 'value' ? 'valeur' : 'piste'; texte = texte.slice(0, barre.index); }
  // « dialog::backdrop » : le voile derrière une fenêtre.
  const voile = /::backdrop\s*$/.exec(texte);
  if (voile) { pseudo = 'voile'; texte = texte.slice(0, voile.index); }
  const morceaux: string[] = [];
  const liens: string[] = [];
  let courant = '', profondeur = 0;
  for (let i = 0; i < texte.length; i++) {
    const c = texte[i];
    if (c === '(' || c === '[') profondeur++;
    if (c === ')' || c === ']') profondeur--;
    if (profondeur === 0 && (c === '>' || c === '+' || c === '~' || /\s/.test(c))) {
      let j = i;
      let lien = ' ';
      while (j < texte.length && (/\s/.test(texte[j]) || '>+~'.includes(texte[j]))) { if ('>+~'.includes(texte[j])) lien = texte[j]; j++; }
      if (courant) { morceaux.push(courant); courant = ''; liens.push(lien); }
      i = j - 1;
    } else courant += c;
  }
  if (courant) morceaux.push(courant);
  else if (liens.length) liens.pop();
  if (morceaux.length === 0) { if (pseudo) morceaux.push('*'); else return undefined; }
  const parties: Compose[] = [];
  for (const m of morceaux) {
    const c = lireCompose(m);
    if (!c || c.impossible || c.jamais) return undefined;
    parties.push(c);
  }
  return { parties, liens, ...(pseudo ? { pseudo } : {}) };
}

function lireCompose(m: string): Compose | undefined {
  const c: Compose = { classes: [], non: [], a: [] };
  let i = 0;
  const nom = () => { const debut = i; while (i < m.length && /[\w-]|\\/.test(m[i])) i++; return m.slice(debut, i); };
  if (m[0] === '*') i = 1;
  else if (/[a-zA-Z]/.test(m[0] ?? '')) c.tag = nom().toLowerCase();
  while (i < m.length) {
    const s = m[i++];
    if (s === '.') c.classes.push(nom());
    else if (s === '#') c.id = nom();
    else if (s === '[') {
      // Un attribut : aucun élément dessiné n'en a, sauf « data-humalis », que porte tout élément produit par Humalis.
      const debut = i;
      let profondeur = 1;
      while (i < m.length && profondeur > 0) { if (m[i] === '[') profondeur++; if (m[i] === ']') profondeur--; i++; }
      // « [data-theme="sombre"] » : le thème que la personne a choisi ; l'application le suit comme celui du système.
      const attribut = m.slice(debut, i - 1).trim();
      const theme = /^data-theme\s*=\s*["']?(clair|sombre|light|dark)["']?$/.exec(attribut)?.[1];
      const identifiant = /^data-humalis\s*=\s*["']?([^"'\]]+)["']?$/.exec(attribut)?.[1];
      const type = /^type\s*=\s*["']?([\w-]+)["']?$/.exec(attribut)?.[1];
      if (theme) c.theme = theme === 'sombre' || theme === 'dark' ? 'sombre' : 'clair';
      else if (identifiant !== undefined) c.dataHumalis = identifiant;
      else if (attribut === 'disabled') c.classes.push(BLOQUE);
      else if (type !== undefined && Object.values(TYPES_DE_SAISIE).includes(type)) c.classes.push(typeDeSaisie(type));
      else if (/^aria-(selected|expanded)(\s*=\s*["']?true["']?)?$/.test(attribut)) c.classes.push(attribut.includes('=') ? OUVERT : OUVRANT);
      else if (/^aria-(selected|expanded)\s*=\s*["']?false["']?$/.test(attribut)) { c.classes.push(OUVRANT); c.non.push({ classes: [OUVERT], non: [], a: [] }); }
      else if (/^aria-pressed(\s*=\s*["']?true["']?)?$/.test(attribut)) c.classes.push(attribut === 'aria-pressed' ? BASCULE : ENFONCE);
      else if (/^aria-pressed\s*=\s*["']?false["']?$/.test(attribut)) { c.classes.push(BASCULE); c.non.push({ classes: [ENFONCE], non: [], a: [] }); }
      // « progress[value="3"] » : la hauteur ou la couleur d'une barre selon sa valeur.
      else if (/^value\s*=\s*["']?\d+(\.\d+)?["']?$/.test(attribut)) c.classes.push(valeurDeBarre(/\d+(\.\d+)?/.exec(attribut)![0]));
      else if (attribut !== 'data-humalis') c.jamais = true;
    }
    else if (s === ':') {
      if (m[i] === ':') i++;
      const p = nom();
      let argument = '';
      if (m[i] === '(') {
        let profondeur = 1, j = i + 1;
        while (j < m.length && profondeur > 0) { if (m[j] === '(') profondeur++; if (m[j] === ')') profondeur--; j++; }
        argument = m.slice(i + 1, j - 1);
        i = j;
      }
      if (p === 'valid') { c.classes.push(CHAMP); c.non.push({ classes: [INVALIDE], non: [], a: [] }); }
      else if (ETATS_SUIVIS[p]) c.classes.push(ETATS_SUIVIS[p]!);
      else if (ETATS.has(p)) c.jamais = true;
      else if (p === 'first-child') c.premier = true;
      else if (p === 'last-child') c.dernier = true;
      else if (p === 'only-child') c.seul = true;
      else if (/^(nth(-last)?-(child|of-type)|(first|last|only)-of-type)$/.test(p)) {
        const lu = p.startsWith('nth') ? lirePlace(argument) : { a: 0, b: 1 };
        if (!lu) { c.impossible = true; return c; }
        const commun = { ...lu, ...(p.endsWith('of-type') ? { memeBalise: true } : {}), ecrit: `:${p}${argument ? `(${argument})` : ''}` };
        c.places = [...(c.places ?? []), ...(p === 'only-of-type' ? [commun, { ...commun, fin: true }] : [{ ...commun, ...(p.includes('last') ? { fin: true } : {}) }])];
      }
      else if (p === 'not') {
        // « :not(x) » : x qui ne convient jamais laisse passer tout le monde ; x illisible écarte la règle.
        for (const a of parVirgules(argument)) {
          const n = lireCompose(a);
          if (!n || n.impossible) { c.impossible = true; return c; }
          if (!n.jamais) c.non.push(n);
        }
      } else if (p === 'has') {
        // « :has(> x, y) » : un enfant direct x, ou un descendant y.
        const choix: ChoixHas[] = [];
        for (const a of parVirgules(argument)) {
          const direct = a.startsWith('>'), suivant = a.startsWith('+');
          const n = lireCompose(direct || suivant ? a.slice(1).trim() : a);
          if (!n || n.impossible) { c.impossible = true; return c; }
          if (!n.jamais) choix.push({ c: n, direct, ...(suivant ? { suivant: true as const } : {}) });
        }
        if (choix.length === 0) c.jamais = true;
        else c.a.push(choix);
      } else if (p === 'root') { c.tag = 'html'; c.racine = true; }
      else if (p === 'is' || p === 'where') { c.ou = parVirgules(argument).flatMap((a) => { const n = lireCompose(a); return n && !n.impossible && !n.jamais ? [n] : []; }); if (p === 'where') c.sansPoids = true; }
      else { c.impossible = true; return c; }
    } else { c.impossible = true; return c; }
  }
  return c;
}

/** « 2n+1 », « odd », « -n+3 », « 4 » ; « n of x » n'est pas lu. */
function lirePlace(v: string): { a: number; b: number } | undefined {
  const t = v.trim().toLowerCase().replace(/\s+/g, '');
  if (t === 'odd') return { a: 2, b: 1 };
  if (t === 'even') return { a: 2, b: 0 };
  const m = /^(?:([+-]?\d*)n)?([+-]?\d+)?$/.exec(t);
  if (!m || t === '') return undefined;
  return { a: m[1] === undefined ? 0 : m[1] === '' || m[1] === '+' ? 1 : m[1] === '-' ? -1 : Number(m[1]), b: Number(m[2] ?? 0) };
}

const specificiteDe = (s: Selecteur): number => s.parties.reduce((t, c) => t + poids(c), s.pseudo ? 1 : 0);
function poids(c: Compose): number {
  return (c.id ? 10000 : 0) + (c.classes.length + (c.dataHumalis !== undefined ? 1 : 0) + (c.racine ? 1 : 0) + (c.theme ? 1 : 0) + (c.seul ? 1 : 0) + (c.places?.length ?? 0) + (c.premier ? 1 : 0) + (c.dernier ? 1 : 0) + (c.a.length ? 1 : 0)) * 100 + (c.tag && !c.racine ? 1 : 0) + c.non.reduce((t, n) => t + poids(n), 0) + (c.ou && !c.sansPoids ? Math.max(0, ...c.ou.map(poids)) : 0);
}

function couleur(valeur: string, courante?: CouleurJ): CouleurJ | undefined {
  const v = (NOMMEES[valeur.toLowerCase()] ?? valeur).trim();
  const b = v.toLowerCase();
  if (b === 'transparent') return [0, 0, 0, 0];
  if (b === 'currentcolor' || b === 'inherit') return courante;
  const hex = /^#([0-9a-f]{3,8})$/i.exec(v)?.[1];
  if (hex && [3, 4, 6, 8].includes(hex.length)) {
    const p = hex.length <= 4 ? [...hex].map((c) => c + c).join('') : hex;
    return [parseInt(p.slice(0, 2), 16) / 255, parseInt(p.slice(2, 4), 16) / 255, parseInt(p.slice(4, 6), 16) / 255, p.length === 8 ? parseInt(p.slice(6, 8), 16) / 255 : 1].map(arrondir) as CouleurJ;
  }
  const fonction = couleurEnFonction(v);
  if (fonction) return fonction.map(arrondir) as CouleurJ;
  return couleurMelangee(v, courante);
}

/** Les espaces où « color-mix() » se calcule ici ; un autre est dit dans le rapport. `teinte` : le rang de l'angle, mélangé par le plus court chemin. */
const ESPACES: Record<string, { vers: (c: number[]) => number[]; depuis: (c: number[]) => number[]; teinte?: number }> = {
  srgb: { vers: (c) => c, depuis: (c) => c },
  'srgb-linear': { vers: (c) => c.map(enLineaire), depuis: (c) => c.map(enSrgb) },
  oklab: { vers: oklabDepuis, depuis: depuisOklab },
  oklch: { vers: oklchDepuis, depuis: depuisOklch, teinte: 2 },
  hsl: { vers: hslDepuis, depuis: depuisHsl, teinte: 0 }
};

/** « light-dark(#fff, #111) » : la première couleur en clair, la seconde en sombre. */
function selonLeTheme(valeur: string, sombre: boolean): string {
  for (let i = valeur.toLowerCase().indexOf('light-dark('); i >= 0; i = valeur.toLowerCase().indexOf('light-dark(', i)) {
    let profondeur = 1, j = i + 11;
    for (; j < valeur.length && profondeur > 0; j++) profondeur += valeur[j] === '(' ? 1 : valeur[j] === ')' ? -1 : 0;
    const choix = parVirgules(valeur.slice(i + 11, j - 1));
    if (choix.length !== 2) return valeur;
    valeur = valeur.slice(0, i) + choix[sombre ? 1 : 0]!.trim() + valeur.slice(j);
  }
  return valeur;
}

/** « color-mix(in srgb, var(--encre) 26%, white) » : les parts ramenées à cent, chaque couleur comptée selon son opacité. */
function couleurMelangee(valeur: string, courante?: CouleurJ): CouleurJ | undefined {
  const lu = /^color-mix\(\s*in\s+([\w-]+)\s*,(.*)\)$/is.exec(valeur);
  const espace = lu && ESPACES[lu[1]!.toLowerCase()], termes = lu ? parVirgules(lu[2]!) : [];
  if (!espace || termes.length !== 2) return undefined;
  const lus = termes.map((terme) => {
    const mots = parEspaces(terme.trim()), part = mots.find((m) => /^\d*\.?\d+%$/.test(m));
    return { c: couleur(mots.filter((m) => m !== part).join(' '), courante), part: part === undefined ? undefined : parseFloat(part) / 100 };
  });
  const [un, deux] = lus as [(typeof lus)[0], (typeof lus)[0]];
  if (!un.c || !deux.c || [un, deux].some((x) => x.part !== undefined && x.part > 1)) return undefined;
  const p = un.part ?? (deux.part === undefined ? 0.5 : 1 - deux.part), q = deux.part ?? 1 - p, somme = p + q;
  if (somme === 0) return undefined;
  const a = un.c[3] * (p / somme), b = deux.c[3] * (q / somme), force = a + b;
  if (force === 0) return [0, 0, 0, 0];
  const x = espace.vers(un.c.slice(0, 3)), y = espace.vers(deux.c.slice(0, 3));
  // Un gris n'a pas de teinte : il prend celle de l'autre couleur.
  if (espace.teinte !== undefined) {
    const t = espace.teinte, gris = (c: number[]) => Math.abs(c[1]!) < 1e-4;
    if (gris(x)) x[t] = y[t]!; else if (gris(y)) y[t] = x[t]!;
    if (y[t]! - x[t]! > 180) x[t]! += 360; else if (x[t]! - y[t]! > 180) y[t]! += 360;
    // Seules les parts comptent pour l'angle, pas l'opacité.
    const angle = (x[t]! * p + y[t]! * q) / somme;
    x[t] = y[t] = angle;
  }
  const melange = espace.depuis(x.map((n, i) => (n * a + y[i]! * b) / force)).map((n) => Math.min(1, Math.max(0, n)));
  return [...melange, force * Math.min(1, somme)].map(arrondir) as CouleurJ;
}
/** Un « color-mix() » écrit dans un espace que le dessin ne calcule pas. */
const MELANGE_INCONNU = /color-mix\(\s*in\s+(?!(?:srgb|srgb-linear|oklab|oklch|hsl)\s*,)[^,]*,/i;

interface Contexte { taille: number; dessin: { largeur: number; hauteur: number }; courante: CouleurJ }

/** Une longueur : pixels, pourcentage, vh, vw, ou une somme calculée de ces valeurs. */
/** Dans « min(440px, 100% - 32px) », un calcul s'écrit sans « calc ». */
const enCalcul = (v: string): string => (/\s[-+*/]\s/.test(v) && !/^(calc|min|max|clamp)\(.*\)$/is.test(v.trim()) ? `calc(${v})` : v);

function mesure(v0: string, ctx: Contexte): Mesure | undefined {
  const v = v0.trim();
  if (v === '0') return { p: 0 };
  const simple = /^(-?\d*\.?\d+)(px|rem|em|ch|%|vh|vw|dvh|svh|lvh|dvw|szt|szb)$/i.exec(v);
  if (simple) {
    const n = parseFloat(simple[1]);
    switch (simple[2].toLowerCase()) {
      case 'px': return { p: n };
      case 'rem': return { p: n * 16 };
      case 'em': return { p: n * ctx.taille };
      // La largeur du chiffre « 0 » : six dixièmes de la taille dans presque toutes les polices de texte.
      case 'ch': return { p: n * ctx.taille * 0.6 };
      case '%': return { c: n };
      case 'vh': case 'dvh': case 'svh': case 'lvh': return { v: n };
      case 'szt': return { zt: n };
      case 'szb': return { zb: n };
      default: return { w: n };
    }
  }
  const f = /^(calc|min|max|clamp)\((.*)\)$/is.exec(v);
  if (!f) return undefined;
  if (f[1].toLowerCase() === 'calc') return calcul(f[2], ctx);
  const parties = parVirgules(f[2]).map((p) => mesure(enCalcul(p), ctx));
  if (parties.some((p) => !p)) return undefined;
  // Une largeur ou une hauteur d'écran n'est connue qu'à l'écran (un iPhone, un iPad tourné) : « min(520px, 100vw - 32px) » y est choisi.
  const nombre = (m: Mesure) => (m.c !== undefined || m.zt !== undefined || m.zb !== undefined || m.mx || m.mn || m.v || m.w ? undefined : m.p ?? 0);
  const lus = parties as Mesure[];
  const valeurs = lus.map(nombre);
  if (valeurs.some((x) => x === undefined)) {
    const genre = f[1].toLowerCase();
    return genre === 'max' ? { mx: lus } : genre === 'min' ? { mn: lus } : { mx: [lus[0]!, { mn: [lus[1]!, lus[2]!] }] };
  }
  const n = valeurs as number[];
  if (f[1].toLowerCase() === 'min') return { p: Math.min(...n) };
  if (f[1].toLowerCase() === 'max') return { p: Math.max(...n) };
  return { p: Math.min(n[2], Math.max(n[0], n[1])) };
}

/** « clamp(34px, 3.3vw, 46px) » dans une fenêtre de cette largeur ; rien, si la mesure lit autre chose que des pixels et la largeur. */
const dansLaLargeur = (m: Mesure, largeur: number): number | undefined => {
  const choix = m.mx ?? m.mn;
  if (choix) {
    const lus = choix.map((x) => dansLaLargeur(x, largeur));
    return lus.some((x) => x === undefined) ? undefined : (m.mx ? Math.max : Math.min)(...(lus as number[]));
  }
  return m.c !== undefined || m.v !== undefined || m.zt !== undefined || m.zb !== undefined ? undefined : (m.p ?? 0) + ((m.w ?? 0) * largeur) / 100;
};
/** Une taille de lettres qui suit la largeur de la fenêtre, au pixel. */
const LARGEUR_ECRITE = /\d(?:vw|dvw)\b/i;

/** « max(10px, 2%) » là où une seule mesure se range : la première ; pour « clamp », celle du milieu. */
const uneSeule = (m: Mesure): Mesure => (m.mx ? uneSeule(m.mx[1]?.mn ? m.mx[1] : m.mx[0]!) : m.mn ? uneSeule(m.mn[0]!) : m);

/** « (3 - 1) » : un nombre sans unité, pour multiplier ou diviser une mesure. */
function nombrePur(texte: string): number | undefined {
  const mots = texte.match(/\d*\.?\d+|[-+*/()]/g) ?? [];
  if (!/^[\d\s.+\-*/()]+$/.test(texte) || !mots.length) return undefined;
  let i = 0;
  const facteur = (): number => { const m = mots[i++]; if (m === '-') return -facteur(); if (m === '(') { const n = somme(); i++; return n; } return Number(m); };
  const produit = (): number => { let n = facteur(); while (mots[i] === '*' || mots[i] === '/') n = mots[i++] === '*' ? n * facteur() : n / facteur(); return n; };
  const somme = (): number => { let n = produit(); while (mots[i] === '+' || mots[i] === '-') n = mots[i++] === '+' ? n + produit() : n - produit(); return n; };
  const n = somme();
  return i === mots.length && Number.isFinite(n) ? n : undefined;
}

function calcul(texte: string, ctx: Contexte): Mesure | undefined {
  const termes = separer(texte, (c) => /\s/.test(c));
  const somme: Mesure = {};
  let mixte: Mesure | undefined;
  let signe = 1;
  for (let i = 0; i < termes.length; i++) {
    const t = termes[i];
    if (t === '+') { signe = 1; continue; }
    if (t === '-') { signe = -1; continue; }
    const pur = nombrePur(t);
    let m = pur !== undefined && termes[i + 1] === '*' ? undefined : t.startsWith('(') ? calcul(t.slice(1, -1), ctx) : mesure(t, ctx);
    let facteur = 1;
    if (!m && pur !== undefined && termes[i + 1] === '*') { facteur = pur; i += 2; m = termes[i]!.startsWith('(') ? calcul(termes[i]!.slice(1, -1), ctx) : mesure(termes[i]!, ctx); }
    while (termes[i + 1] === '*' || termes[i + 1] === '/') {
      const n = nombrePur(termes[i + 2] ?? '') ?? NaN;
      facteur = termes[i + 1] === '*' ? facteur * n : facteur / n;
      i += 2;
    }
    if (!m) return undefined;
    // « calc(clamp(14px, 2vw, 28px) + 92px) » : le reste de la somme s'ajoute à chaque choix.
    if (m.mx || m.mn) { if (mixte || signe * facteur !== 1) return undefined; mixte = m; signe = 1; continue; }
    for (const k of ['p', 'c', 'v', 'w', 'zt', 'zb'] as const) if (m[k] !== undefined) somme[k] = (somme[k] ?? 0) + signe * facteur * m[k]!;
    signe = 1;
  }
  return mixte ? avecSomme(mixte, somme) : somme;
}

function avecSomme(m: Mesure, somme: Mesure): Mesure {
  if (m.mx) return { mx: m.mx.map((x) => avecSomme(x, somme)) };
  if (m.mn) return { mn: m.mn.map((x) => avecSomme(x, somme)) };
  const total: Mesure = { ...m };
  for (const k of ['p', 'c', 'v', 'w', 'zt', 'zb'] as const) if (somme[k] !== undefined) total[k] = (total[k] ?? 0) + somme[k]!;
  return total;
}

/** Les couleurs d'un dégradé : les positions manquantes sont réparties, le transparent garde la teinte voisine. */
function arrets(parties: string[], ctx: Contexte): Arret[] {
  const lus: { c: CouleurJ; p?: number; q?: number }[] = [];
  for (const partie of parties) {
    const mots = parEspaces(partie);
    const c = couleur(mots[0], ctx.courante);
    if (!c) continue;
    const positions = mots.slice(1).map((m) => mesure(m, ctx)).filter((m): m is Mesure => m !== undefined);
    if (positions.length === 0) lus.push({ c });
    for (const m of positions) lus.push({ c, p: (m.c ?? 0) / 100, ...(m.p ? { q: m.p } : {}) });
  }
  if (lus.length === 0) return [];
  lus[0].p ??= 0;
  lus[lus.length - 1].p ??= 1;
  for (let i = 1; i < lus.length - 1; i++) {
    if (lus[i].p !== undefined) continue;
    let j = i;
    while (lus[j].p === undefined) j++;
    const debut = lus[i - 1].p!, fin = lus[j].p!;
    const deb = lus[i - 1].q ?? 0, au = lus[j].q ?? 0;
    for (let k = i; k < j; k++) {
      const part = (k - i + 1) / (j - i + 1), q = deb + (au - deb) * part;
      lus[k].p = debut + (fin - debut) * part;
      if (q) lus[k].q = q;
    }
    i = j;
  }
  return lus.map((a, i) => {
    let c = a.c;
    if (c[3] === 0) {
      const voisin = lus.slice(i + 1).find((x) => x.c[3] > 0) ?? [...lus.slice(0, i)].reverse().find((x) => x.c[3] > 0);
      if (voisin) c = [voisin.c[0], voisin.c[1], voisin.c[2], 0];
    }
    return { c, p: arrondir(a.p!), ...(a.q ? { q: arrondir(a.q) } : {}) };
  });
}

/** « cover », « contain », « auto 100% » : la taille d'une image de fond. */
function tailleFond(v: string, ctx: Contexte): Pick<ImageFond, 's' | 'w' | 'h'> {
  const t = v.trim();
  if (t === 'cover' || t === 'contain') return { s: t };
  const [w, h] = parEspaces(t).map((m) => (m === 'auto' ? undefined : mesure(m, ctx)));
  return { ...(w ? { w } : {}), ...(h ? { h } : {}) };
}

/** « 70% 34% », « center », « right 10px » : la place d'une image de fond. */
function placeFond(v: string, ctx: Contexte): Pick<ImageFond, 'x' | 'y'> {
  const mots = parEspaces(v.trim());
  const cote = (m: string, axe: 'x' | 'y'): Mesure | undefined => ({ left: axe === 'x' ? { c: 0 } : undefined, right: axe === 'x' ? { c: 100 } : undefined, top: axe === 'y' ? { c: 0 } : undefined, bottom: axe === 'y' ? { c: 100 } : undefined, center: { c: 50 } } as Record<string, Mesure | undefined>)[m] ?? (/^[a-z]/i.test(m) && !/^(calc|min|max|clamp)/.test(m) ? undefined : mesure(m, ctx));
  if (mots.length === 1) { const seul = mots[0]!; return /^(top|bottom)$/.test(seul) ? { x: { c: 50 }, y: cote(seul, 'y')! } : { x: cote(seul, 'x') ?? { c: 0 }, y: { c: 50 } }; }
  const inverse = /^(top|bottom)$/.test(mots[0] ?? '') || /^(left|right)$/.test(mots[1] ?? '');
  const [a, b] = inverse ? [mots[1]!, mots[0]!] : [mots[0]!, mots[1]!];
  return { x: cote(a, 'x') ?? { c: 0 }, y: cote(b, 'y') ?? { c: 0 } };
}

/** La place et la taille écrites dans une couche de « background » (« 0 50% / 22px 22px »), sans l'image, la couleur ni la répétition. */
function placeEtTaille(couche: string, ctx: Contexte): { place?: string; taille?: string } {
  const sans = effacerDegradesCss(couche.replace(/url\(\s*(["']?).*?\1\s*\)/i, ' ')).replace(/\s*\/\s*/g, '/');
  const mots = parEspaces(sans).filter((m) => !/^(no-repeat|repeat(-[xy])?|space|round|scroll|fixed|local|border-box|padding-box|content-box)$/.test(m) && (m.includes('/') || !couleur(m, ctx.courante)));
  const [place, taille] = mots.join(' ').split('/');
  return { ...(place?.trim() ? { place: place.trim() } : {}), ...(taille?.trim() ? { taille: taille.trim() } : {}) };
}

/** « repeat », « repeat-x », « repeat-y », « no-repeat », « repeat no-repeat » : la répétition d'une couche de fond. */
function lireRepetitionFond(texte: string): 'r' | 'x' | 'y' | 'n' {
  const mots = parEspaces(texte.toLowerCase()).filter((m) => /^(no-repeat|repeat(-[xy])?|space|round)$/.test(m));
  if (mots.length === 0) return 'r';
  if (mots.length === 1) return mots[0] === 'no-repeat' ? 'n' : mots[0] === 'repeat-x' ? 'x' : mots[0] === 'repeat-y' ? 'y' : 'r';
  const rx = mots[0] !== 'no-repeat', ry = mots[1] !== 'no-repeat';
  return rx && ry ? 'r' : rx ? 'x' : ry ? 'y' : 'n';
}

/** « linear-gradient(…) center / 100% 1px no-repeat » : une couche de dégradé qui ne remplit pas sa boîte ou se décale. */
function tuile(couche: string, ctx: Contexte): Pick<Fond, 't'> {
  const { place, taille } = placeEtTaille(couche, ctx);
  const { w, h } = taille ? tailleFond(taille, ctx) : {};
  const rep = lireRepetitionFond(effacerDegradesCss(couche));
  if (rep === 'n') {
    if (!w && !h) return {};
    return { t: { ...(w ? { w } : {}), ...(h ? { h } : {}), ...(place ? placeFond(place, ctx) : { x: { c: 0 }, y: { c: 0 } }) } };
  }
  if (!w && !h && !place) return {};
  return { t: { ...(w ? { w } : {}), ...(h ? { h } : {}), ...(place ? placeFond(place, ctx) : { x: { c: 0 }, y: { c: 0 } }), rp: rep } };
}

/** « scale(.8) », « scale(80%) ». */
const facteur = (v: string): number | undefined => { const n = parseFloat(v); return Number.isNaN(n) ? undefined : v.trim().endsWith('%') ? n / 100 : n; };

const COURBES: Record<string, [number, number, number, number]> = { ease: [0.25, 0.1, 0.25, 1], linear: [0, 0, 1, 1], 'ease-in': [0.42, 0, 1, 1], 'ease-out': [0, 0, 0.58, 1], 'ease-in-out': [0.42, 0, 0.58, 1] };
/** « .4s cubic-bezier(…) .5s 2 alternate both » : la durée, l'attente, la courbe, le nombre de fois (0 : sans fin), le sens, ce qui reste. */
function reglagesDAnimation(mots: string[]): Omit<NonNullable<StyleJ['ka']>, 'e'> {
  const temps = mots.filter((m) => /^-?[\d.]+m?s$/.test(m)).map((m) => parseFloat(m) / (m.endsWith('ms') ? 1000 : 1));
  const cubique = /cubic-bezier\(([^)]*)\)/.exec(mots.join(' '))?.[1]?.split(',').map(Number);
  const c = cubique?.length === 4 && !cubique.some(Number.isNaN) ? (cubique as [number, number, number, number]) : COURBES[mots.find((m) => COURBES[m]) ?? ''];
  const fois = mots.includes('infinite') ? 0 : mots.filter((m) => /^[\d.]+$/.test(m)).map(Number)[0];
  const v = mots.find((m) => /^(alternate|reverse|alternate-reverse)$/.test(m)), f = mots.find((m) => /^(forwards|backwards|both)$/.test(m));
  return { d: temps[0] ?? 0, ...(temps[1] ? { r: temps[1] } : {}), ...(c ? { c } : {}), ...(fois !== undefined && fois !== 1 ? { n: fois } : {}), ...(v ? { v } : {}), ...(f ? { f } : {}) };
}

/** « transform .25s cubic-bezier(…) .1s, opacity .2s » : la plus longue vaut pour l'élément entier. */
function transitionDe(p: string, v: string, avant: StyleJ['tn']): StyleJ['tn'] {
  const lire = (texte: string) => {
    const mots = parEspaces(texte), temps = mots.filter((m) => /^-?[\d.]+m?s$/.test(m)).map((m) => parseFloat(m) / (m.endsWith('ms') ? 1000 : 1));
    const cubique = /cubic-bezier\(([^)]*)\)/.exec(texte)?.[1]?.split(',').map(Number);
    const c = cubique?.length === 4 && cubique.every((n) => !Number.isNaN(n)) ? (cubique as [number, number, number, number]) : COURBES[mots.find((m) => COURBES[m]) ?? ''];
    return { temps, c };
  };
  if (p === 'transition-timing-function') { const { c } = lire(parVirgules(v)[0] ?? ''); return avant && c ? { ...avant, c } : avant; }
  const toutes = parVirgules(v).map(lire).filter((t) => (t.temps[0] ?? 0) > 0).sort((a, b) => b.temps[0]! - a.temps[0]!);
  const longue = toutes[0];
  if (!longue) return undefined;
  if (p === 'transition-duration') return { ...(avant ?? {}), d: longue.temps[0]! };
  return { d: longue.temps[0]!, ...(longue.temps[1] ? { r: longue.temps[1] } : {}), c: longue.c ?? COURBES.ease! };
}

/**
 * « clip-path: circle(20px at 50% 50%) », « ellipse(…) », « inset(…) » : le contour en points, que toutes les cibles savent couper. Le rayon
 * d'un cercle donné en pour cent dépend des deux côtés de la boîte : lu pour une boîte carrée, le cas d'un rond ou d'une pastille.
 */
function contourEnPoints(v: string, lg: (m: string) => Mesure | undefined): [Mesure, Mesure][] | undefined {
  const m = /^(circle|ellipse|inset)\((.*)\)$/is.exec(v.trim());
  if (!m) return undefined;
  const plus = (a: Mesure, b: Mesure, k: number): Mesure => ({ ...(a.c || b.c ? { c: arrondir((a.c ?? 0) + (b.c ?? 0) * k) } : {}), p: arrondir((a.p ?? 0) + (b.p ?? 0) * k) });
  const simple = (x: Mesure | undefined): x is Mesure => x !== undefined && Object.keys(x).every((k) => k === 'c' || k === 'p');
  if (m[1]!.toLowerCase() === 'inset') {
    const [cotes = '', arrondi] = m[2]!.split(/\bround\b/), [h, d = h, b = h, g = d] = parEspaces(cotes.trim()).map(lg);
    if (!simple(h) || !simple(d) || !simple(b) || !simple(g)) return undefined;
    const rayon = arrondi === undefined ? 0 : lg(parEspaces(arrondi.trim())[0] ?? '')?.p;
    if (rayon === undefined) return undefined;
    const tout: Mesure = { c: 100 }, x0 = g, y0 = h, x1 = plus(tout, d, -1), y1 = plus(tout, b, -1);
    if (!rayon) return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    const coin = (x: Mesure, y: Mesure, sx: number, sy: number, de: number): [Mesure, Mesure][] => Array.from({ length: 9 }, (_, i) => {
      const a = ((de + i * 11.25) * Math.PI) / 180;
      return [plus(x, { p: rayon }, sx + Math.cos(a)), plus(y, { p: rayon }, sy + Math.sin(a))];
    });
    return [...coin(x0, y0, 1, 1, 180), ...coin(x1, y0, -1, 1, 270), ...coin(x1, y1, -1, -1, 0), ...coin(x0, y1, 1, -1, 90)];
  }
  const [tailles = '', ou] = m[2]!.split(/\bat\b/), cote = (t?: string) => (!t || /^(closest|farthest)-side$/.test(t) ? { c: 50 } : lg(t));
  const mots = parEspaces(tailles.trim()), rx = cote(mots[0]), ry = m[1]!.toLowerCase() === 'circle' ? rx : cote(mots[1]);
  const MOTS_DE_PLACE: Record<string, string> = { center: '50%', left: '0%', top: '0%', right: '100%', bottom: '100%' };
  let place = parEspaces((ou ?? 'center center').trim());
  if (place.length === 1) place = /^(top|bottom)$/.test(place[0]!) ? ['center', place[0]!] : [place[0]!, 'center'];
  if (/^(top|bottom)$/.test(place[0]!) || /^(left|right)$/.test(place[1]!)) place.reverse();
  const [cx, cy] = place.map((t) => lg(MOTS_DE_PLACE[t] ?? t));
  if (!simple(rx) || !simple(ry) || !simple(cx) || !simple(cy)) return undefined;
  return Array.from({ length: 72 }, (_, i): [Mesure, Mesure] => { const a = (i * Math.PI) / 36; return [plus(cx, rx, Math.cos(a)), plus(cy, ry, Math.sin(a))]; });
}

function lireFond(valeur: string, ctx: Contexte, image: (url: string) => string | undefined = () => undefined): Fond[] | undefined {
  if (valeur === 'none' || valeur === 'transparent') return [];
  const couches: Fond[] = [];
  const outils = { courante: ctx.courante, couleur, arrets: (p: string[]) => arrets(p, ctx), placeFond: (v: string) => placeFond(v, ctx), parVirgules, parEspaces };
  for (const couche of parVirgules(valeur)) {
    const deg = lireDegradeCss(couche, outils);
    const url = /url\(\s*(["']?)(.*?)\1\s*\)/i.exec(couche);
    const nom = url && !/^data:/i.test(url[2]!) ? image(url[2]!) : undefined;
    if (url && nom) {
      // « transparent url(…) 0 50% / 22px 22px no-repeat » : la couleur et la répétition ne sont ni la place ni la taille.
      const { place, taille } = placeEtTaille(couche, ctx);
      const tf = taille ? tailleFond(taille, ctx) : {};
      const rep = lireRepetitionFond(effacerDegradesCss(couche));
      // « center/auto 100% » : la taille garde son second mot.
      couches.push({ im: { n: nom, ...tf, ...(place?.trim() ? placeFond(place, ctx) : { x: { c: 0 }, y: { c: 0 } }), ...(rep !== 'n' && tf.s !== 'cover' ? { rp: rep } : {}) } });
    } else if (deg) {
      couches.push({ ...deg, ...tuile(couche, ctx) });
    }
    // « #07080A url(…) cover » : la couleur de la dernière couche se peint sous son image. Une image transparente, lente ou illisible la laisse voir.
    const c = parEspaces(effacerDegradesCss(couche).replace(/url\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)/gi, ' ')).map((m) => couleur(m, ctx.courante)).find(Boolean);
    if (c && c[3] > 0) couches.push({ c });
  }
  return couches.reverse();
}

function lirePistes(valeur: string, ctx: Contexte): Piste[] {
  if (valeur === 'none') return [];
  const pistes: Piste[] = [];
  for (const mot of parEspaces(valeur)) {
    const rep = /^repeat\((.*)\)$/is.exec(mot);
    if (rep) {
      const [n, ...reste] = parVirgules(rep[1]);
      const interieur = reste.join(',');
      if (/^auto-(fill|fit)$/.test(n)) {
        const m = /^minmax\((.*)\)$/is.exec(interieur.trim());
        const lue = m ? mesure(parVirgules(m[1])[0]!.trim(), ctx) : undefined;
        // « minmax(min(100%, 190px), 1fr) » : la mesure en pixels compte.
        pistes.push({ af: lue?.p ?? lue?.mn?.find((x) => x.p !== undefined)?.p ?? 160, ...(n === 'auto-fit' ? { ft: true as const } : {}) });
      } else for (let i = 0; i < Number(n); i++) pistes.push(...lirePistes(interieur, ctx));
      continue;
    }
    const mm = /^minmax\((.*)\)$/is.exec(mot);
    const lu = mm ? (parVirgules(mm[1])[1] ?? '') : mot;
    const mini = mm ? mesure(parVirgules(mm[1])[0]!.trim(), ctx) : undefined, mi = mini ? { mi: mini } : {};
    if (lu.trim().endsWith('fr')) pistes.push({ fr: parseFloat(lu), ...mi });
    else if (lu.trim() === 'auto' || lu.trim().endsWith('content')) pistes.push({ ...mi });
    else { const m = mesure(lu.trim(), ctx); pistes.push(m ? { m, ...mi } : { ...mi }); }
  }
  return pistes;
}

/** Un côté de l'espace intérieur : des pixels, la zone sûre du haut, ou une mesure lue à l'écran (« 2vw », « 5% », « clamp(…) »). */
function poserInterieur(s: StyleJ, cote: number, m: Mesure): void {
  s.pa ??= [0, 0, 0, 0];
  if (cote === 0) delete s.pz;
  if (s.pm) { s.pm[cote] = null; if (s.pm.every((x) => x === null)) delete s.pm; }
  if (m.mx || m.mn || m.c || m.v || m.w || m.zb || (m.zt && cote !== 0)) {
    s.pa[cote] = (m.mx?.[0] ?? m.mn?.at(-1) ?? m).p ?? 0;
    (s.pm ??= [null, null, null, null])[cote] = m;
  } else {
    s.pa[cote] = m.p ?? 0;
    if (m.zt) s.pz = m.zt;
  }
}

const FLEX: Record<string, string> = { 'flex-start': 's', start: 's', left: 's', 'flex-end': 'e', end: 'e', right: 'e', center: 'c', 'space-between': 'b', 'space-around': 'a', 'space-evenly': 'v', stretch: 'x', normal: 'x', baseline: 'l', 'first baseline': 'l' };
const COTES = ['top', 'right', 'bottom', 'left'] as const;

/** Une icône donnée en masque CSS : dans une adresse data:, ou un fichier SVG du projet. */
/** `masque` : seule la forme compte, jamais ses couleurs (« stroke="#000" ») ; c'est le fond de l'élément qui se voit au travers. */
function iconeDUnMasque(valeur: string, fichiers?: FichiersCss, masque = false): IconeDessinee | undefined {
  const url = /url\(\s*(["']?)data:image\/svg\+xml[^,]*,(.*?)\1\s*\)/is.exec(valeur);
  let svg = url?.[2];
  if (svg !== undefined) { try { svg = decodeURIComponent(svg); } catch { /* écrit tel quel */ } }
  else svg = fichiers?.svg(/url\(\s*(["']?)([^)]*?\.svg)\1\s*\)/i.exec(valeur)?.[2] ?? '');
  if (!svg) return undefined;
  if (masque) svg = svg.replace(/\b(stroke|fill)="(?!none")[^"]*"/gi, '$1="currentColor"');
  const entete = /<svg\b([^>]*)>/i.exec(svg);
  if (!entete) return undefined;
  const interieur = svg.slice(entete.index + entete[0].length).replace(/<\/svg>\s*$/i, '');
  return lireIconesSvg(`<svg><symbol id="masque"${entete[1]}>${interieur}</symbol></svg>`)[0];
}

/** Les images que le CSS nomme (« url("/images/maison.svg") ») : le texte d'un SVG, ou le nom d'une photo dans l'application. */
export interface FichiersCss { svg(url: string): string | undefined; photo(url: string): string | undefined }

/** Les propriétés sans objet dans une application, ou dont SwiftUI fait déjà le travail : elles ne manquent à personne. */
const SANS_OBJET = /^(--.*|container.*|animation.*|-webkit-appearance|scroll-.*|overscroll-.*|field-sizing|font-display|src|isolation|will-change|contain|content|content-visibility|-webkit-box-orient|-webkit-tap-highlight-color|-webkit-font-smoothing|-moz-osx-font-smoothing|text-rendering|font-feature-settings|font-optical-sizing|color-scheme|overflow-wrap|word-break|word-wrap|text-size-adjust|-webkit-text-size-adjust|touch-action|background-origin|-webkit-overflow-scrolling|list-style-(position|image)|mask-repeat|-webkit-mask-repeat|quotes|print-color-adjust|-webkit-print-color-adjust|box-decoration-break)$/;
/** « grid-column: 2 / -1 », « grid-row: span 2 » : la place d'un élément dans sa grille. */
function placerDansLaGrille(s: StyleJ, p: 'grid-column' | 'grid-row' | string, v: string): void {
  const [a, b] = v.split('/').map((x) => x.trim());
  const span = (x?: string) => /^span\s+(\d+)$/.exec(x ?? '')?.[1];
  const debut = span(a) ? undefined : parseInt(a, 10);
  const fin = span(a) ? Number(span(a)) * 1000 : span(b) ? Number(span(b)) * 1000 : b !== undefined ? parseInt(b, 10) : undefined;
  // « auto » (ou une fin sans début) efface la place qu'une règle plus faible donnait.
  if (p === 'grid-column') { delete s.gcs; delete s.gce; } else { delete s.grs; delete s.gre; }
  if (p === 'grid-column') { if (debut && !Number.isNaN(debut)) s.gcs = debut; if (fin !== undefined && !Number.isNaN(fin)) s.gce = fin; }
  else { if (debut && !Number.isNaN(debut)) s.grs = debut; if (fin !== undefined && !Number.isNaN(fin)) s.gre = fin; }
}

/** Les côtés logiques (« padding-inline-start ») : de gauche à droite et de haut en bas, comme les langues des applications. */
const COTES_LOGIQUES: Readonly<Record<string, string>> = Object.fromEntries([
  ...([['inline-start', 'left'], ['inline-end', 'right'], ['block-start', 'top'], ['block-end', 'bottom']] as const).flatMap(([logique, cote]) => [
    [`padding-${logique}`, `padding-${cote}`], [`margin-${logique}`, `margin-${cote}`], [`inset-${logique}`, cote], [`border-${logique}`, `border-${cote}`],
    ...['color', 'width', 'style'].map((x) => [`border-${logique}-${x}`, `border-${cote}-${x}`]),
  ]),
  ...['', 'min-', 'max-'].flatMap((x) => [[`${x}inline-size`, `${x}width`], [`${x}block-size`, `${x}height`]]),
  ['border-start-start-radius', 'border-top-left-radius'], ['border-start-end-radius', 'border-top-right-radius'], ['border-end-end-radius', 'border-bottom-right-radius'], ['border-end-start-radius', 'border-bottom-left-radius'],
]);

/** Les curseurs que Mac, Windows et une souris branchée à Android savent montrer. */
const CURSEURS = new Set(['pointer', 'text', 'not-allowed', 'no-drop', 'grab', 'grabbing', 'move', 'all-scroll', 'ew-resize', 'col-resize', 'e-resize', 'w-resize', 'ns-resize', 'row-resize', 'n-resize', 's-resize', 'crosshair', 'zoom-in', 'zoom-out', 'help', 'wait', 'progress']);
/** Une propriété où « Menu » ou « Canvas » nomme une couleur du système, et non une place de grille, une police ou un texte. */
const PORTE_UNE_COULEUR = /color|^background|^border|^outline|shadow|^fill$|^stroke$|^text-decoration$|^column-rule/;
/** Le trait d'un texte souligné ou barré. */
const STYLES_DU_TRAIT: Readonly<Record<string, 'w' | 'd' | 'p' | 'l' | undefined>> = { wavy: 'w', dashed: 'd', dotted: 'p', double: 'l' };
/** Celles que « appliquer » sait lire. */
const LUES = /^(list-style(-type)?|counter-(reset|increment)|direction|unicode-bidi|writing-mode|column-(count|width)|columns|resize|outline(-width|-offset|-style|-color)?|(page-)?break-(before|after|inside)|display|vertical-align|table-layout|border-(collapse|spacing)|inset-(inline|block)(-(start|end))?|(min-|max-)?(inline|block)-size|rotate|anchor-name|position-anchor|flex(-.*)?|justify-.*|align-.*|place-.*|order|gap|row-gap|column-gap|grid-gap|grid-(template(-(columns|rows))?|auto-(rows|flow)|column|row|area)|appearance|padding(-.*)?|margin(-.*)?|box-sizing|(min-|max-)?(width|height)|position|top|right|bottom|left|inset|z-index|background(-color|-image|-size|-position|-repeat|-clip)?|-webkit-background-clip|-webkit-text-fill-color|border(-.*)?|box-shadow|clip-path|opacity|visibility|overflow(-[xy])?|overscroll-behavior(-y)?|scroll-snap-(type|align)|text-overflow|aspect-ratio|object-(fit|position)|cursor|caret-color|scrollbar-(width|color)|(-webkit-)?user-select|(-webkit-)?line-clamp|transform|transform-origin|scale|filter|mix-blend-mode|(-webkit-)?backdrop-filter|-apple-visual-effect|translate|transition(-duration|-delay|-property|-timing-function)?|(-webkit-)?mask(-image|-size|-position)?|pointer-events|text-decoration(-line|-style|-color|-thickness)?|text-underline-offset|text-indent|text-wrap(-style)?|(-webkit-)?hyphens|color|font(-size|-weight|-family|-style|-variant-numeric)?|line-height|letter-spacing|text-align|text-transform|white-space|stroke|stroke-width|stroke-opacity|vector-effect|stop-color|fill|accent-color|forced-color-adjust)$/;

/** « anchor(top) », « anchor(--bouton left, 10px) » : un bord de l'élément nommé, et la part de cet élément où il se trouve. */
const ANCRE = /anchor\(\s*(?:(--[\w-]+)\s+)?(top|right|bottom|left|center|start|end)\s*(?:,(?:[^()]|\([^()]*\))*)?\)/i;
/** « anchor-size(width) », « anchor-size(--bouton height) » : une taille de l'élément nommé. */
const TAILLE_ANCRE = /anchor-size\(\s*(?:(--[\w-]+)\s+)?(width|height|inline|block)\s*(?:,(?:[^()]|\([^()]*\))*)?\)/i;
const PARTS_ANCRE: Record<string, number> = { top: 0, left: 0, start: 0, center: 0.5, bottom: 1, right: 1, end: 1 };

/** La police à chasse fixe du système (« monospace ») : le dessin la connaît sous ce nom. */
const CHASSE_FIXE = 'monospace';
const AUCUNE_CLASSE: ReadonlySet<string> = new Set();
const AUCUNE_BOITE: Set<Boite> = new Set();
/** Les conditions qui touchent un élément, les classes qu'elles ajoutent, et les branches dont il suit la présence. */
interface ConditionsDUneBoite { conds: ClassesSi[]; changeantes: ReadonlySet<string>; suivies: Set<Boite> }
/** Un élément que le CSS n'affiche pas. */
const CACHE: StyleJ = { d: 'none' };
/** Les balises dont le style reçoit quelque chose de plus que ses déclarations (voir « calculer »). */
/** « [value="3"] » d'une barre, écrit comme une marque : les règles la cherchent comme une classe. */
const PREFIXE_VALEUR = '§valeur:';
function valeurDeBarre(v: number | string): string { return PREFIXE_VALEUR + Number(v); }
const BALISES_COMPLETEES = new Set(['input', 'textarea', 'select', 'progress', 'button']);
/** Le site écrit « display: table » pour qu'un lien aille à la ligne à sa largeur ; ici, un bloc fait de même, et ce lien n'est pas un tableau. */
const LIEN_DU_SITE = /(a:where\(\[data-humalis\]\)\s*\{\s*display:\s*)table/g;
const DU_MOUVEMENT = /^(-webkit-)?(animation|transition)(-.*)?$|^scroll-behavior$/;
/**
 * « @media (prefers-reduced-motion: reduce) { … animation: none } » : l'application coupe déjà ses animations quand la personne le demande.
 * Une règle qui ne parle que de mouvement n'ajoute donc pas une façon de plus de voir chaque page ; « reduce » ne vaut alors jamais.
 */
function sansMouvementSeul(c: Condition, declarations: readonly (readonly [string, string, boolean])[]): Condition {
  if (c.mouvementReduit === undefined || !declarations.every(([p]) => DU_MOUVEMENT.test(p))) return c;
  const { mouvementReduit, ...reste } = c;
  return mouvementReduit ? { ...reste, jamais: true } : reste;
}
/** Une condition que la largeur ou le sens de la fenêtre, ou celle d'un conteneur, peut changer. */
const regardeLaTaille = (c: Condition): boolean => c.min !== undefined || c.max !== undefined || c.hauteurMin !== undefined || c.hauteurMax !== undefined || c.portrait !== undefined || c.conteneurMax !== undefined || c.contraste !== undefined || c.couleursForcees !== undefined || c.mouvementReduit !== undefined || c.impression !== undefined;
/** Les règles qui peuvent viser un élément : toujours, ou selon le cas et la place. `fixesLues` : leurs déclarations, s'il n'y a que des premières. */
interface Tri { /** Parmi elles, celles qui dépendent de l'écran, du thème ou de l'appareil. */ conditionnees?: Regle[]; conditions?: Condition[]; fixes: Regle[]; mouvantes: Regle[]; fixesLues?: [string, string][] }
/** Les tris communs à tous les éléments d'un même chemin : par règles, par taille d'écran, et ceux qui valent pour toutes les tailles. */
interface Lot { par: Map<string, Tri>; parTaille: Map<number, Tri>; partout: Tri[] }
interface TrisDUneBoite { changeantes: ReadonlySet<string>; lot: Lot; visees: Map<Regle, Map<number, boolean>>; declarations: Map<Tri, Map<number, [string, string][]>> }
/** Les noms d'éléments (« [data-humalis="…"] ») que lit un morceau de sélecteur. */
const idsDuCompose = (c: Compose): string[] => [...(c.dataHumalis !== undefined ? [c.dataHumalis] : []), ...c.non.flatMap(idsDuCompose), ...(c.ou ?? []).flatMap(idsDuCompose), ...c.a.flatMap((choix) => choix.flatMap((n) => idsDuCompose(n.c)))];
const SANS_CONDITION: ConditionsDUneBoite = { conds: [], changeantes: AUCUNE_CLASSE, suivies: AUCUNE_BOITE };
/** Ce que le contenu d'un élément reprend de lui : ses conditions, son héritage dans chaque cas. */
interface CasDUneBoite { conds: ClassesSi[]; herites: Herite[]; changent: Set<ClassesSi> }
interface CalculDUneBoite { milieu: { style: StyleJ; herite: Herite }; cas: CasDeClasses; pourLesEnfants: CasDUneBoite; entree?: EntreeStyle; zone: boolean; taille?: string; /** Il a lu un autre élément, dont les règles changent avec l'écran. */ ailleurs?: true }
interface ArbrePage { vue: NoeudVue[]; cadre: Cadre; os: Appareil; html: Boite; body: Boite; racine: Boite; page: Boite; rangees: ConditionsRangees; conditionnee: boolean; conditions: ClassesSi[]; deLargeur?: Regle[]; lettresEnLargeur?: boolean }
/** Ce dont hérite <html>, avant toute règle. */
const HERITE_DE_BASE: Herite = { t: 16, g: 400, c: [0, 0, 0, 1], vars: new Map() };

/** Les conditions de style d'une page, rangées une fois pour tous ses éléments. */
/** Les polices que chaque Mac, iPhone et iPad a déjà : un site qui les nomme les y trouve, l'application aussi. */
const POLICES_DU_SYSTEME = new Set(['Helvetica Neue', 'Helvetica', 'Avenir Next', 'Avenir', 'Arial', 'Verdana', 'Trebuchet MS', 'Futura', 'Gill Sans', 'Optima', 'Georgia', 'Times New Roman', 'Palatino', 'Baskerville', 'Charter', 'Cochin', 'Didot', 'Hoefler Text', 'Menlo', 'Courier New']);

interface ConditionsRangees { parBoite: Map<Boite, ClassesSi[]>; duHas: ClassesSi[] }

export class CssExact {
  contours = false;
  selection = false;
  redimensionnable = false;
  readonly invalides = new WeakMap<Test, Extract<NoeudVue, { type: 'element' }>>();
  actionMessage = false;
  radios = false;
  private styleRadio = false;
  voiles = false;
  ornementsControles = false;
  focusDistinct = false;
  readonly appuis = new Map<NoeudVue, number>();
  /** Ce que les feuilles du projet demandent et que le dessin ne reprend pas : la règle, puis la raison. */
  readonly nonRepris = new Map<string, string>();
  /** Les variables partagées : une condition de style qui ne lit qu'elles vaut dans toutes les vues. */
  partagees = new Set<string>();
  private porteeCourante: Vue = {};
  private visees?: { toutes: Set<string>; aHas: Set<string>; idsHas: Set<string>; tagsHas: Set<string> };
  private readonly declareesParLeProjet = new Set<string>();
  private readonly regles: Regle[] = [];
  /** Chaque style, une fois : son texte, et son nom dans la table. */
  private readonly styles = new Map<string, string>();
  /** Les styles, et les choix, qui suivent l'écran ou le défilement (« fixed », « sticky »). */
  private readonly colles = new Set<string>();
  private readonly accroches = new Set<string>();
  private readonly textes = new Set<string>();
  private readonly ancres = new Set<string>();
  /** Ceux dont la boîte s'efface (« display: contents »), dans une variante au moins. */
  private readonly effaces = new Set<string>();
  readonly iconesDeMasque: IconeDessinee[] = [];
  private readonly indexIcones = new Map<string, number>();

  /** Les composants dessinés à l'endroit de leur appel (voir composants-dessines.ts). */
  readonly composants = new Map<string, ComposantHumalis>();
  private profondeurComposants = 0;

  /** La page en cours lit « env(safe-area-inset-top) » : elle passe sous la barre d'état. */
  private zoneHautLue = false;

  /** Un titre a déjà été posé dans la page en cours : les suivants sont des <h2>, comme sur le site. */
  private titreVu = false;

  /** Le dessin en cours : sa largeur, son appareil et ses préférences d'accessibilité choisissent les règles. */
  private courant: { largeur: number; sombre: boolean; portrait?: boolean; hauteur?: number; contraste?: boolean; couleursForcees?: boolean; mouvementReduit?: boolean; impression?: boolean | undefined; os: Appareil; conteneurEtroit?: boolean } = { largeur: 1440, sombre: false, os: 'macos' };

  /**
   * « base » : la feuille que le site pose avant celles du projet (styles.css de Humalis et le thème) ;
   * le dessin part ainsi du même point que le navigateur.
   */
  constructor(feuilles: { css: string; os?: Appareil }[], private readonly polices: Set<string>, base = '', private readonly fichiers?: FichiersCss) {
    let rang = 0;
    for (const { css, os, projet, navigateur } of [{ css: BASE_DU_NAVIGATEUR, navigateur: true }, { css: base.replace(LIEN_DU_SITE, '$1block') }, ...feuilles.map((f) => ({ ...f, projet: true }))] as { css: string; os?: Appareil; projet?: boolean; navigateur?: boolean }[]) {
      for (const { selecteur, corps, condition: media } of this.blocs(css.replace(/\/\*[\s\S]*?\*\//g, ''))) {
        // La feuille d'un appareil, et une règle réservée à l'autre : jamais.
        const condition: Condition = { ...media, ...(os ? { os } : {}), ...(os && media.os !== undefined && media.os !== os ? { jamais: true } : {}), ...(os && media.souris !== undefined && media.souris !== avecSouris(os) ? { jamais: true } : {}) };
        const ecrites = separer(corps, (c) => c === ';').flatMap((d): [string, string, boolean][] => {
          const deux = d.indexOf(':');
          if (deux <= 0) return [];
          const v = d.slice(deux + 1).trim();
          const important = /!important\s*$/.test(v);
          const nom = d.slice(0, deux).trim().toLowerCase();
          if (projet) {
            if (/safe-area-inset-bottom/i.test(v)) this.basLu = true;
            this.declareesParLeProjet.add(`${nom}: ${v}`);
            if (!SANS_OBJET.test(nom) && !LUES.test(nom)) this.noter(`${selecteur.replace(/\s+/g, ' ')} { ${nom}: ${v} }`, `la propriété « ${nom} » n'a pas d'équivalent dans le dessin`);
          }
          return [[nom, v.replace(/\s*!important\s*$/, ''), important]];
        });
        if (projet && /humalis-choix|\bradio\b|\bfieldset\b|\blegend\b|\blabel\b|\binput\b/.test(selecteur)) this.styleRadio = true;
        if (projet && selecteur.includes('::backdrop')) this.voiles = true;
        if (projet && /\.humalis-message-action\b/.test(selecteur)) this.actionMessage = true;
        for (const brut of parVirgules(selecteur)) {
          const { selecteur: ecrit, declarations } = reglesDeBarre(brut, ecrites);
          // « :is(.liste > h2, .x) » : un choix avec un combinateur devient un sélecteur à part.
          const deplies = deplierIs(ecrit);
          const lus = deplies.map(lireSelecteur);
          if (lus.every((lu) => !lu) && projet) this.noter(ecrit.replace(/\s+/g, ' '), raisonDuSelecteur(ecrit));
          if (lus.some((lu) => lu?.parties.length === 1 && (lu.parties[0]!.tag === 'html' || lu.parties[0]!.racine)) && declarations.some(([p, v]) => /^container(-type)?$/.test(p) && /\bscroll-state\b/.test(v))) this.pageConteneur = true;
          for (const ecritLu of lus) if (ecritLu) { const lu = condition.conteneurs ? { ...ecritLu, parties: ecritLu.parties.map((p, i, l) => (i === l.length - 1 ? { ...p, conteneurs: condition.conteneurs } : p)) } : ecritLu; this.ajouterRegle({ selecteur: condition.defile ? sousLaPage(lu, condition.defile) : lu, // La feuille du navigateur passe toujours après celles du site, même avec un sélecteur plus précis.
            specificite: specificiteDe(lu) - (navigateur ? 1e6 : 0), rang: rang++, declarations, condition: sansMouvementSeul(condition, declarations), ...(projet ? { projet: true } : {}) }); }
        }
      }
    }
  }

  private noter(quoi: string, raison: string): void { if (!this.nonRepris.has(quoi)) this.nonRepris.set(quoi, raison); }

  private readonly trajets = new Map<string, { debut: string; fin: string; milieu: boolean; etapes: Map<number, string> }>();
  private blocs(css: string, condition: Condition = {}): { selecteur: string; corps: string; condition: Condition }[] {
    const sortie: { selecteur: string; corps: string; condition: Condition }[] = [];
    let i = 0;
    while (i < css.length) {
      const ouvre = css.indexOf('{', i);
      if (ouvre < 0) break;
      const selecteur = css.slice(i, ouvre).trim();
      let p = 1, j = ouvre + 1;
      while (j < css.length && p > 0) { if (css[j] === '{') p++; if (css[j] === '}') p--; j++; }
      const corps = css.slice(ouvre + 1, j - 1);
      // « @media » : seule la largeur compte ; elle est comparée à celle du dessin au moment de résoudre.
      if (selecteur.startsWith('@media')) {
        for (const c of conditionsMedia(selecteur)) {
          const sombre = c.sombre ?? condition.sombre, portrait = c.portrait ?? condition.portrait;
          const contraste = c.contraste ?? condition.contraste, couleursForcees = c.couleursForcees ?? condition.couleursForcees, mouvementReduit = c.mouvementReduit ?? condition.mouvementReduit;
          if (c.portrait !== undefined && condition.portrait !== undefined && c.portrait !== condition.portrait) continue;
          const impression = c.impression ?? condition.impression;
          if (c.impression !== undefined && condition.impression !== undefined && c.impression !== condition.impression) continue;
          if (c.contraste !== undefined && condition.contraste !== undefined && c.contraste !== condition.contraste) continue;
          if (c.couleursForcees !== undefined && condition.couleursForcees !== undefined && c.couleursForcees !== condition.couleursForcees) continue;
          if (c.mouvementReduit !== undefined && condition.mouvementReduit !== undefined && c.mouvementReduit !== condition.mouvementReduit) continue;
          // « (prefers-color-scheme: dark) » dans « (prefers-color-scheme: light) » : jamais.
          if (c.sombre === undefined || condition.sombre === undefined || c.sombre === condition.sombre) {
            sortie.push(...this.blocs(corps, { ...(condition.os ? { os: condition.os } : {}), ...(condition.defile ? { defile: condition.defile } : {}), ...(condition.conteneurs ? { conteneurs: condition.conteneurs } : {}), min: Math.max(condition.min ?? 0, c.min ?? 0), max: Math.min(condition.max ?? Infinity, c.max ?? Infinity), ...enHauteur(condition, c), ...(portrait !== undefined ? { portrait } : {}), ...(sombre !== undefined ? { sombre } : {}), ...(impression !== undefined ? { impression } : {}), ...(contraste !== undefined ? { contraste } : {}), ...(couleursForcees !== undefined ? { couleursForcees } : {}), ...(mouvementReduit !== undefined ? { mouvementReduit } : {}), ...((c.souris ?? condition.souris) !== undefined ? { souris: c.souris ?? condition.souris } : {}) }));
          }
        }
      } else if (/^@container\b.*\bscroll-state\(/s.test(selecteur)) {
        // « scrolled: block-end » : le sens du dernier défilement de la page ; les autres états d'un conteneur ne se lisent pas.
        const sens = /^@container\s+(?:[\w-]+\s+)?scroll-state\(\s*scrolled\s*:\s*(block-end|bottom|block-start|top)\s*\)$/.exec(selecteur)?.[1];
        if (!sens) this.noter(selecteur.replace(/\s+/g, ' '), 'le dessin lit « scroll-state(scrolled: block-end) » et « scroll-state(scrolled: block-start) » ; cette règle ne vaut jamais');
        sortie.push(...this.blocs(corps, sens ? { ...condition, defile: /end|bottom/.test(sens) ? DESCEND : REMONTE } : { ...condition, jamais: true }));
      } else if (selecteur.startsWith('@container')) {
        // « @container humalis-graphique (max-width: 34rem) » : la largeur du conteneur, que seul un graphique connaît.
        const marques = /^@container\s+humalis-graphique\b/.test(selecteur) ? undefined : marquesDeConteneur(selecteur);
        const m = marques || !/^@container\s+humalis-graphique\b/.test(selecteur) ? null : /\(\s*max-width\s*:\s*([\d.]+)\s*(px|rem|em)?\s*\)\s*$/.exec(selecteur);
        if (!marques && !m) this.noter(selecteur.replace(/\s+/g, ' '), 'le dessin lit la largeur du bloc (« (max-width: 700px) », « (width > 400px) », avec « and ») ; cette règle ne vaut jamais');
        if (marques) sortie.push(...this.blocs(corps, { ...condition, conteneurs: [...(condition.conteneurs ?? []), ...marques] }));
        else sortie.push(...this.blocs(corps, m ? { ...condition, conteneurMax: Number(m[1]) * (m[2] === 'px' || !m[2] ? 1 : 16) } : { ...condition, jamais: true }));
      } else if (selecteur.startsWith('@supports')) {
        // « (backdrop-filter: blur(1px)) » : le dessin répond pour lui-même, pas pour un navigateur.
        const sait = (test: string) => { const p = /^\(\s*([\w-]+)\s*:/.exec(test.trim())?.[1]?.toLowerCase(); return p !== undefined && (LUES.test(p) || /^(animation-timeline|animation-range|container-type)$/.test(p)); };
        const demande = selecteur.slice('@supports'.length).trim(), contraire = /^not\s+/.test(demande);
        // Le verre d'Apple : oui sur iPhone, iPad et Mac, non sur Android et Windows, comme un navigateur qui ne le connaît pas.
        if (/^\(\s*-apple-visual-effect\s*:[^()]*\)$/i.test(demande.replace(/^not\s+/, ''))) {
          for (const os of (contraire ? ['android', 'windows'] : ['ios', 'macos']) as Appareil[]) if (condition.os === undefined || condition.os === os) sortie.push(...this.blocs(corps, { ...condition, os }));
          i = j;
          continue;
        }
        const vrai = demande.replace(/^not\s+/, '').split(/\s+or\s+/).some((ou) => ou.split(/\s+and\s+/).every(sait));
        if (vrai !== contraire) sortie.push(...this.blocs(corps, condition));
      } else if (/^@(-webkit-)?keyframes\s/.test(selecteur)) {
        // Le départ et l'arrivée d'une animation (« from », « to ») : ce que devient un élément quand la page défile.
        for (const { selecteur: quand, corps: vers } of this.blocs(corps)) {
          const nom = selecteur.replace(/^\S+\s+/, ''), lu = this.trajets.get(nom) ?? { debut: '', fin: '', milieu: false, etapes: new Map<number, string>() };
          for (const q of parVirgules(quand).map((x) => x.trim())) { const part = q === 'from' ? 0 : q === 'to' ? 1 : /^[\d.]+%$/.test(q) ? parseFloat(q) / 100 : NaN; if (part >= 0 && part <= 1) lu.etapes.set(part, `${lu.etapes.get(part) ?? ''};${vers}`); }
          for (const q of parVirgules(quand).map((x) => x.trim())) if (/^(to|100%)$/.test(q)) lu.fin += `;${vers}`; else if (/^(from|0%)$/.test(q)) lu.debut += `;${vers}`; else lu.milieu = true;
          this.trajets.set(nom, lu);
        }
      } else if (!selecteur.startsWith('@') && selecteur) sortie.push({ selecteur, corps, condition });
      i = j;
    }
    return sortie;
  }

  /** Vrai si une règle change quand la fenêtre est plus haute que large. */
  get aDuPortrait(): boolean { return this.regles.some((r) => r.condition.portrait !== undefined); }
  /** Vrai si une règle ne vaut que sur le papier (« @media print ») : la page se résout alors aussi pour lui, en clair. */
  /** Le programme imprime une page (« imprimer la page »). */
  imprime = false;
  /** Vrai si une page peut aller sur le papier : le programme l'imprime, ou son CSS a des règles pour lui. */
  get imprimable(): boolean { return this.imprime || this.aDeLImpression; }
  get aDeLImpression(): boolean { return this.regles.some((r) => r.condition.impression === true); }
  /** Vrai si une règle du projet change quand la personne demande plus de contraste (« prefers-contrast »). */
  get aDuContraste(): boolean { return this.regles.some((r) => r.projet && r.condition.contraste !== undefined); }
  /** Vrai si une règle du projet change quand le système force une palette à contraste élevé (« forced-colors »). */
  get aDesCouleursForcees(): boolean { return this.regles.some((r) => r.projet && r.condition.couleursForcees !== undefined); }
  /** Vrai si une règle du projet donne un style alternatif quand la personne réduit les animations (« prefers-reduced-motion »). */
  get aDuMouvementReduit(): boolean { return this.regles.some((r) => r.projet && r.condition.mouvementReduit !== undefined); }
  /** Vrai si une règle change en mode sombre : la page se résout alors deux fois. */
  get aDuSombre(): boolean {
    const theme = (c: Compose): boolean => c.theme !== undefined || c.non.some(theme) || (c.ou?.some(theme) ?? false);
    // La base du navigateur a les siennes (un champ sombre s'écrit en blanc) : seules, elles ne donnent pas de mode sombre à une page.
    return this.regles.some((r) => r.specificite >= 0 && (r.condition.sombre !== undefined || r.selecteur.parties.some(theme) || r.declarations.some(([, v]) => /light-dark\(/i.test(v))));
  }

  /** Vrai si l'un de ces styles efface sa boîte (« display: contents »). */
  sEfface(code: string): boolean {
    return [...code.matchAll(/StylesDessines\.[sv]\d+/g)].some(([nom]) => this.effaces.has(nom));
  }

  /** Vrai s'ils l'effacent tous : l'élément n'a jamais de boîte. */
  sEffaceToujours(code: string): boolean {
    const noms = [...code.matchAll(/StylesDessines\.[sv]\d+/g)].map(([nom]) => nom);
    return noms.length > 0 && noms.every((nom) => /\.s/.test(nom) && this.effaces.has(nom));
  }

  readonly passages = new Set<string>();
  avecPassage(code: string): boolean {
    return [...code.matchAll(/StylesDessines\.[sv]\d+/g)].some(([nom]) => this.passages.has(nom));
  }
  private readonly enTransition = new Set<string>();
  private readonly auDoigt = new Set<string>();
  private readonly animes = new Set<string>();
  private readonly taillesAuDoigt = new Set<string>();
  /** Vrai si la largeur ou la hauteur de l'un de ces styles suit le défilement. */
  aUneTailleAuDoigt(code: string): boolean {
    return [...code.matchAll(/StylesDessines\.[sv]\d+/g)].some(([nom]) => this.taillesAuDoigt.has(nom));
  }
  /** Vrai si l'un de ces styles joue une animation (« @keyframes »). */
  estAnime(code: string): boolean {
    return [...code.matchAll(/StylesDessines\.[sv]\d+/g)].some(([nom]) => this.animes.has(nom));
  }
  /** Vrai si l'un de ces styles suit le défilement, point par point (« animation-timeline: scroll() »). */
  suitLeDoigt(code: string): boolean {
    return [...code.matchAll(/StylesDessines\.[sv]\d+/g)].some(([nom]) => this.auDoigt.has(nom));
  }
  /** Vrai si l'un de ces styles change avec une « transition » quand la page défile dans l'autre sens. */
  aUneTransition(code: string): boolean {
    return [...code.matchAll(/StylesDessines\.[sv]\d+/g)].some(([nom]) => this.enTransition.has(nom));
  }

  /** Vrai si l'un de ces styles accroche l'élément à sa rangée (« scroll-snap-align »). */
  estAccroche(code: string): boolean {
    return [...code.matchAll(/StylesDessines\.[sv]\d+/g)].some(([nom]) => this.accroches.has(nom));
  }
  /** Vrai si l'un de ces ornements écrit un texte (« content: "€" »). */
  aUnTexte(code: string): boolean {
    return [...code.matchAll(/StylesDessines\.[sv]\d+/g)].some(([nom]) => this.textes.has(nom));
  }
  /** Vrai si l'un de ces styles donne un nom à l'élément pour qu'une fenêtre se pose contre lui (« anchor-name »). */
  estAncre(code: string): boolean {
    return [...code.matchAll(/StylesDessines\.[sv]\d+/g)].some(([nom]) => this.ancres.has(nom));
  }
  /** Vrai si l'un de ces styles suit l'écran ou le défilement (« fixed », « sticky »). */
  estColle(code: string): boolean {
    return [...code.matchAll(/StylesDessines\.[sv]\d+/g)].some(([nom]) => this.colles.has(nom));
  }

  /** « html { container-type: scroll-state } » : la page dit à ses éléments dans quel sens elle vient de défiler. */
  pageConteneur = false;
  /** Vrai si un style rencontré filtre ou floute ce qui est derrière lui. */
  get floute(): boolean { return [...this.styles.keys()].some((json) => json.includes('"bl":') || json.includes('"bf":')); }
  /** Vrai si un texte découpe le fond de sa boîte (« background-clip: text »). */
  get aDuTexteDecoupe(): boolean { return [...this.styles.keys()].some((json) => json.includes('"bct":true')); }
  /** Vrai si une page dit comment est sa propre barre (« html { scrollbar-color: … } »). */
  pageBarree = false;
  /** Vrai si une barre de défilement a sa couleur ou sa finesse (« scrollbar-color », « scrollbar-width: thin »). */
  get barres(): boolean { return [...this.styles.keys()].some((json) => json.includes('"baf":') || json.includes('"bac":')); }
  /** Vrai si un style incline un élément ou lui donne une matrice (« skew », « matrix »). */
  get deforme(): boolean { return [...this.styles.keys()].some((json) => json.includes('"mt":')); }
  /** Vrai si un style rencontré emploie un rayon de flou en direct (« backdrop-filter: blur(…) » ou « filter: blur(…) »). */
  get aDuFlou(): boolean { return [...this.styles.keys()].some((json) => json.includes('"bl":') || /"ft":\[[^\]]*"b":/.test(json)); }
  /** Vrai si une règle suit le sens du défilement de la page. */
  /** Une règle donne l'allure du système à un élément (« appearance: auto »). */
  get allureDuSysteme(): boolean { return this.regles.some((r) => r.declarations.some(([p, v]) => p === 'appearance' && v === 'auto')); }
  get suitLeDefilement(): boolean { return this.pageConteneur && this.regles.some((r) => r.condition.defile); }

  /** Le CSS du projet lit « env(safe-area-inset-bottom) » : ses pages descendent jusqu'au bord de l'écran. */
  basLu = false;

  /** Une page dessinée est « en pleine fenetre » : sur un ordinateur aussi, la largeur de la fenêtre choisit la plage. */
  fenetreLibre = false;

  /**
   * Les largeurs où les règles changent, pour un appareil : le début de chaque plage.
   * Sur iPhone et iPad, l'écran choisit la plage en direct ; sur Mac, la largeur du dessin, sauf « en pleine fenetre ».
   */
  /** La plus petite largeur d'une fenêtre de l'application sur Mac : les plages plus étroites n'y servent jamais. */
  fenetreMinimale = 0;

  debutsDesPlages(os: Appareil): number[] {
    const debuts = new Set<number>([0]);
    for (const { condition: c } of this.regles) {
      if ((c.os !== undefined && c.os !== os) || (c.souris !== undefined && c.souris !== avecSouris(os))) continue;
      if (c.min !== undefined && c.min > 0) debuts.add(c.min);
      if (c.max !== undefined && c.max !== Infinity) debuts.add(arrondir(c.max + 0.01));
    }
    for (const d of this.paliersDesLettres(os)) debuts.add(d);
    const ranges = [...debuts].sort((a, b) => a - b);
    if (auDoigt(os)) return ranges;
    // La plage où commence la plus petite fenêtre devient la première.
    const premiere = ranges.filter((d) => d <= this.fenetreMinimale).at(-1) ?? 0;
    return ranges.filter((d) => d >= premiere);
  }

  /**
   * Le début de chaque plage de hauteur (« max-height: 500px »), de la plus haute à la plus basse : sans règle de hauteur, une seule.
   * La plus haute d'abord : c'est elle qui vaut tant que l'écran n'a pas dit sa taille.
   */
  debutsDesHauteurs(os: Appareil): number[] {
    const debuts = new Set<number>([0]);
    for (const { condition: c } of this.regles) {
      if ((c.os !== undefined && c.os !== os) || (c.souris !== undefined && c.souris !== avecSouris(os))) continue;
      if (c.hauteurMin) debuts.add(c.hauteurMin);
      if (c.hauteurMax !== undefined) debuts.add(arrondir(c.hauteurMax + 0.01));
    }
    return [...debuts].sort((a, b) => b - a);
  }

  /**
   * « font-size: clamp(34px, 3.3vw, 46px) » : les lettres grandissent avec la fenêtre. Chaque pixel de plus commence une plage, là où
   * sa règle vaut ; la taille est donc juste à un demi-pixel près, et les quatre moteurs de dessin n'ont rien à calculer.
   */
  private paliersDesLettres(os: Appareil): number[] {
    let lus = this.paliers.get(os);
    if (lus?.sur !== this.regles.length) this.paliers.set(os, (lus = { sur: this.regles.length, debuts: this.lirePaliers(os) }));
    return lus.debuts;
  }
  private readonly paliers = new Map<Appareil, { sur: number; debuts: number[] }>();
  /**
   * La largeur à résoudre pour cette page : un palier des lettres ne change rien à une page dont aucune règle n'en a, elle garde alors
   * les styles de la plage d'avant.
   */
  private largeurUtile(largeur: number, vue: NoeudVue[], cadre: Cadre, os: Appareil): number {
    const paliers = this.paliersDesLettres(os);
    if (!paliers.includes(largeur) || this.regles.some(({ condition: c }) => c.min === largeur || (c.max !== undefined && arrondir(c.max + 0.01) === largeur)) || this.aDesLettresEnLargeur(vue, cadre, os)) return largeur;
    return this.debutsDesPlages(os).filter((d) => d < largeur && !paliers.includes(d)).at(-1) ?? largeur;
  }
  /**
   * Les classes qu'une boîte de cette page peut porter : celles de l'arbre et de ses conditions, et celles des boîtes que le calcul ajoute
   * lui-même (le bouton radio et sa version cochée, l'option cochée, la ligne sous la souris, la poignée). Une règle qui n'en vise aucune
   * autre ne change rien ici ; en oublier une ferait servir le style d'une largeur d'écran à une autre.
   */
  private classesPossibles(arbre: ArbrePage): Set<string> {
    const presentes = new Set<string>(['humalis-actif', COCHE, SURVOL, typeDeSaisie('radio'), 'humalis-largeur', ...this.valeursDesBarres.map(valeurDeBarre)]);
    const parcourir = (b: Boite): void => { for (const c of b.classes) presentes.add(c); b.enfants.forEach(parcourir); };
    parcourir(arbre.html);
    for (const { classes } of arbre.conditions) for (const c of classes) presentes.add(c);
    return presentes;
  }
  private aDesLettresEnLargeur(vue: NoeudVue[], cadre: Cadre, os: Appareil): boolean {
    const arbre = this.arbreDe(vue, cadre, os);
    return (arbre.lettresEnLargeur ??= (() => {
      const presentes = this.classesPossibles(arbre);
      return this.regles.some((r) => r.declarations.some(([p, v]) => (p === 'font-size' || p === 'font') && this.suitLaLargeur(v)) && r.selecteur.parties.every((x) => x.classes.every((c) => presentes.has(c))));
    })());
  }
  /** Cette valeur, ou la variable CSS qu'elle lit, suit la largeur de la fenêtre. */
  private suitLaLargeur(v: string): boolean {
    if (LARGEUR_ECRITE.test(v)) return true;
    const nom = /var\(\s*(--[\w-]+)/.exec(v)?.[1];
    return nom !== undefined && this.regles.some((r) => r.declarations.some(([p, x]) => p === nom && LARGEUR_ECRITE.test(x)));
  }
  private lirePaliers(os: Appareil): number[] {
    const variables = new Map<string, Set<string>>();
    for (const r of this.regles) for (const [p, v] of r.declarations) if (p.startsWith('--') && LARGEUR_ECRITE.test(v)) variables.set(p, (variables.get(p) ?? new Set()).add(v));
    const debuts: number[] = [];
    for (const { condition: c, declarations } of this.regles) {
      if ((c.os !== undefined && c.os !== os) || (c.souris !== undefined && c.souris !== avecSouris(os))) continue;
      for (const [p, v] of declarations) {
        if (p !== 'font-size' && p !== 'font') continue;
        const nom = /var\(\s*(--[\w-]+)/.exec(v)?.[1];
        for (const ecrit of nom ? variables.get(nom) ?? [] : [v]) {
          if (!LARGEUR_ECRITE.test(ecrit)) continue;
          const m = mesure(/(?:clamp|min|max|calc)\((?:[^()]|\([^()]*\))*\)|[\d.]+d?vw/i.exec(ecrit)![0], { taille: 16, dessin: { largeur: 1440, hauteur: 900 }, courante: [0, 0, 0, 1] });
          let avant: number | undefined;
          for (let l = Math.ceil(Math.max(c.min ?? 0, 240)); m && l <= Math.min(c.max ?? Infinity, 3840); l++) {
            const lue = dansLaLargeur(m, l);
            if (lue === undefined) break;
            if (avant !== undefined && Math.round(lue) !== avant) debuts.push(l);
            avant = Math.round(lue);
          }
        }
      }
    }
    return debuts;
  }

  /** Les règles qui dépendent de la largeur et qui peuvent viser un élément de cette page : leurs classes y sont toutes. */
  private reglesDeLargeur(vue: NoeudVue[], cadre: Cadre, os: Appareil): Regle[] {
    const arbre = this.arbreDe(vue, cadre, os);
    if (arbre.deLargeur) return arbre.deLargeur;
    const presentes = this.classesPossibles(arbre);
    return (arbre.deLargeur = this.regles.filter((r) => (r.condition.min !== undefined || r.condition.max !== undefined || r.condition.hauteurMin !== undefined || r.condition.hauteurMax !== undefined || r.condition.portrait !== undefined) && r.selecteur.parties.every((p) => p.classes.every((c) => presentes.has(c)))));
  }

  /** Les façons de voir la page sur cet appareil, dans l'ordre que lit varianteHumalis. */
  variantes(os: Appareil, dessin: { largeur: number; hauteur: number; pleine?: true }): Variante[] {
    // Sur Mac, une page à l'échelle garde la largeur du dessin dans toutes les plages.
    const largeurs = auDoigt(os) ? this.debutsDesPlages(os) : this.fenetreLibre ? this.debutsDesPlages(os).map((l) => (dessin.pleine ? l : dessin.largeur)) : [dessin.largeur];
    const sombres = this.aDuSombre ? [false, true] : [false];
    // Une page à l'échelle garde le sens et la hauteur de son dessin.
    const libre = auDoigt(os) || (this.fenetreLibre && dessin.pleine);
    const hauteurs = this.debutsDesHauteurs(os);
    // Couché, puis debout.
    const base: Variante[] = !this.aDuPortrait ? largeurs.flatMap((largeur) => sombres.map((sombre) => ({ largeur, sombre })))
      : largeurs.flatMap((largeur) => [false, true].flatMap((debout) => sombres.map((sombre) => ({ largeur, sombre, portrait: libre ? debout : dessin.hauteur >= dessin.largeur }))));
    let resultat = hauteurs.length === 1 ? base : hauteurs.flatMap((h) => base.map((v) => ({ ...v, hauteur: libre ? h : dessin.hauteur })));
    if (this.aDuContraste) resultat = [false, true].flatMap((contraste) => resultat.map((v) => ({ ...v, contraste })));
    if (this.aDesCouleursForcees) resultat = [false, true].flatMap((couleursForcees) => resultat.map((v) => ({ ...v, couleursForcees })));
    if (this.aDuMouvementReduit) resultat = [false, true].flatMap((mouvementReduit) => resultat.map((v) => ({ ...v, mouvementReduit })));
    // Les mêmes sur le papier, à la suite : l'écran garde ses numéros.
    return this.aDeLImpression ? [...resultat, ...resultat.map((v) => ({ ...v, sombre: false, impression: true as const }))] : resultat;
  }

  /**
   * Résout une page pour chacune de ses variantes : un style qui change d'une variante à l'autre
   * est choisi à l'écran par « varianteHumalis(…) ».
   */
  resoudreVariantes(vue: NoeudVue[], dessin: { largeur: number; hauteur: number; pleine?: true }, os: Appareil, cadre: Cadre = 'page'): ResolutionPage {
    this.courant = { ...this.courant, os };
    const variantes = this.variantes(os, dessin);
    // Deux largeurs où les mêmes règles peuvent viser cette page donnent les mêmes styles : la page n'y est résolue qu'une fois.
    const faites = new Map<string, ResolutionPage>();
    const lues = variantes.map((ecrite) => {
      const v = { ...ecrite, largeur: this.largeurUtile(ecrite.largeur, vue, cadre, os) };
      const taille = { largeur: v.largeur, hauteur: dessin.hauteur };
      this.courant = { largeur: v.largeur, sombre: v.sombre, portrait: v.portrait, hauteur: v.hauteur, contraste: v.contraste, couleursForcees: v.couleursForcees, mouvementReduit: v.mouvementReduit, os, impression: v.impression };
      const cle = // Le contraste et les animations réduites ne comptent que par les règles qu'ils ajoutent : une page sans elles n'est calculée qu'une fois.
        `${v.sombre} ${v.impression ?? false} ${this.reglesDeLargeur(vue, cadre, os).filter((r) => this.vaut(r.condition)).map((r) => this.numeroDe(r)).join(' ')}`;
      const faite = faites.get(cle) ?? faites.get(`${v.largeur} ${cle}`);
      if (faite) return faite;
      this.tailleLue = false;
      const lue = this.resoudre(vue, taille, cadre, os, v.sombre, v.portrait, v.hauteur, { contraste: v.contraste, couleursForcees: v.couleursForcees, mouvementReduit: v.mouvementReduit, impression: v.impression });
      // Un style qui lit la taille de l'écran ne vaut que pour cette largeur.
      faites.set(this.tailleLue ? `${v.largeur} ${cle}` : cle, lue);
      return lue;
    });
    if (lues.length === 1) return lues[0];
    const choisir = (codes: string[]) => this.choixDeVariante(codes);
    if (new Set(lues).size === 1) return lues[0]!;
    const aucun = this.ref({ d: 'none' });
    const resolution = new ResolutionPage();
    resolution.fond = choisir(lues.map((l) => l.fond));
    resolution.page = choisir(lues.map((l) => l.page));
    // La page passe sous l'heure dans les façons de la voir où une règle le demande, et là seulement.
    const sous = lues.flatMap((l, i) => (l.pleinEcran ? [i] : []));
    if (sous.length) resolution.pleinEcran = sous.length === lues.length ? true : sous;
    for (const [noeud] of lues[0].toutesLesEnveloppes()) {
      const de = (l: ResolutionPage) => l.enveloppe(noeud)!;
      const pseudos = Object.fromEntries((['avant', 'apres'] as const).flatMap((cle) => {
        const code = choisir(lues.map((l) => de(l)[cle] ?? aucun));
        return code === aucun ? [] : [[cle, code]];
      }));
      resolution.ajouterEnveloppe(noeud, { code: choisir(lues.map((l) => de(l).code)), texte: choisir(lues.map((l) => de(l).texte)), masque: lues.every((l) => de(l).masque), ...pseudos });
    }
    for (const [noeud] of lues[0].toutes()) {
      const entrees = lues.map((l) => l.de(noeud)!);
      const code = choisir(entrees.map((x) => x.code));
      const entree: EntreeStyle = { code, masque: entrees.every((x) => x.masque) };
      const bord = entrees.find((x) => x.bord)?.bord;
      const valeurs = [...new Set(entrees.flatMap((x) => x.parValeur?.map(([v]) => v) ?? []))].sort((a, b) => a - b);
      if (valeurs.length) entree.parValeur = valeurs.map((v) => [v, choisir(entrees.map((x) => x.parValeur?.find(([w]) => w === v)?.[1] ?? x.code))]);
      if (bord) {
        entree.bord = bord;
        const bords = entrees.map((x) => (x.bord === 'droite' ? 1 : x.bord === 'gauche' ? -1 : 0));
        if (new Set(bords).size > 1) entree.bords = bords;
      }
      const ajustement = entrees.find((x) => x.ajustement)?.ajustement;
      if (ajustement) entree.ajustement = ajustement;
      const visee = entrees.find((x) => x.visee)?.visee;
      if (visee) entree.visee = visee;
      if (entrees.some((x) => x.texteCache)) entree.texteCache = true;
      const actif = choisir(entrees.map((x) => x.actif ?? x.code));
      if (actif !== code) entree.actif = actif;
      const selon = entrees.find((x) => x.selon)?.selon;
      if (selon) {
        entree.selon = { si: selon.si, cas: selon.cas.map((_, k) => choisir(entrees.map((x) => x.selon?.cas[k] ?? x.code))) };
        for (const cle of ['avant', 'apres'] as const) {
          if (entrees.some((x) => x.selon?.[cle])) entree.selon[cle] = selon.cas.map((_, k) => choisir(entrees.map((x) => x.selon?.[cle]?.[k] ?? x[cle] ?? aucun)));
        }
      }
      const avant = choisir(entrees.map((x) => x.avant ?? aucun));
      if (avant !== aucun) entree.avant = avant;
      const apres = choisir(entrees.map((x) => x.apres ?? aucun));
      if (apres !== aucun) entree.apres = apres;
      resolution.ajouter(noeud, entree);
    }
    for (const [noeud] of lues[0].toutesLesIcones()) {
      const entrees = lues.map((l) => l.icone(noeud)!);
      const selon = entrees.find((x) => x.selon)?.selon;
      resolution.ajouterIcone(noeud, { code: choisir(entrees.map((x) => x.code)), masque: false, ...(selon ? { selon: { si: selon.si, cas: selon.cas.map((_, k) => choisir(entrees.map((x) => x.selon?.cas[k] ?? x.code))) } } : {}) });
    }
    for (const l of lues) for (const [noeud, numero] of l.etats) resolution.etats.set(noeud, numero);
    for (const l of lues) for (const [noeud, numero] of l.largeurs) resolution.largeurs.set(noeud, numero);
    for (const [noeud, parties] of lues[0].toutesLesParties()) for (const cle of new Set([...parties.keys(), ...lues.flatMap((l) => (l.partiesDe(noeud)?.has('poignee') ? ['poignee'] : []))])) resolution.ajouterPartie(noeud, cle, choisir(lues.map((l) => l.partiesDe(noeud)?.get(cle) ?? aucun)));
    for (const [noeud] of lues[0].tousLesYeux()) resolution.ajouterOeil(noeud, choisir(lues.map((l) => l.oeil(noeud)!)));
    for (const [noeud] of lues[0].toutesLesEtoiles()) resolution.ajouterEtoile(noeud, choisir(lues.map((l) => l.etoile(noeud)!)), lues.every((l) => l.etoileCachee(noeud)));
    for (const [noeud] of lues[0].tousLesLibelles()) resolution.ajouterLibelle(noeud, { texte: choisir(lues.map((l) => l.libelle(noeud)!.texte)), masque: lues.every((l) => l.libelle(noeud)!.masque) });
    for (const [noeud] of lues[0].tousLesBoutonsFichier()) {
      const vus = lues.map((l) => l.boutonFichier(noeud)!), cache = this.ref(CACHE);
      const [avant, apres] = (['avant', 'apres'] as const).map((cle) => (vus.some((v) => v[cle]) ? choisir(vus.map((v) => v[cle] ?? cache)) : undefined));
      resolution.ajouterBoutonFichier(noeud, { code: choisir(vus.map((v) => v.code)), ...(avant ? { avant } : {}), ...(apres ? { apres } : {}), ...(vus.some((v) => v.survol) ? { survol: choisir(vus.map((v) => v.survol ?? v.code)) } : {}) });
    }
    return resolution;
  }

  /** Les valeurs nommées par une règle de barre (« progress[value="3"] »), lues une fois. */
  private get valeursDesBarres(): number[] { return (this.valeursLues ??= [...new Set(this.regles.flatMap((r) => r.selecteur.parties.flatMap((x) => x.classes)).filter((c) => c.startsWith(PREFIXE_VALEUR)).map((c) => Number(c.slice(PREFIXE_VALEUR.length))))]); }
  private valeursLues?: number[];
  /** Le style d'une barre pour chaque valeur qu'une règle nomme : la barre, avec cette valeur, à sa place parmi ses voisines. */
  private stylesParValeur(b: Boite, h: Herite, dessin: { largeur: number; hauteur: number }, sans: string): [number, string][] {
    const freres = b.parent?.enfants, i = freres?.indexOf(b) ?? -1;
    if (!freres || i < 0) return [];
    try {
      return this.valeursDesBarres.flatMap((v): [number, string][] => {
        const avec: Boite = { ...b, classes: new Set([...b.classes, valeurDeBarre(v)]) };
        freres[i] = avec;
        const code = this.ref(this.calculer(avec, DEDANS, h, dessin).style);
        return code === sans ? [] : [[v, code]];
      });
    } finally { freres[i] = b; }
  }

  /** Le style de cette boîte quand la souris est dessus, à sa place parmi ses voisines. */
  private sousLaSouris(b: Boite, h: Herite, dessin: { largeur: number; hauteur: number }): string {
    const freres = b.parent?.enfants, i = freres?.indexOf(b) ?? -1, avec: Boite = { ...b, classes: new Set([...b.classes, SURVOL]) };
    if (freres && i >= 0) freres[i] = avec;
    try { return this.ref(this.calculer(avec, DEDANS, h, dessin).style); } finally { if (freres && i >= 0) freres[i] = b; }
  }

  /** Les conditions qui touchent un élément, gardées d'une taille d'écran à l'autre. */
  private conditionsDe(b: Boite, rangees: ConditionsRangees, duParent: Set<ClassesSi>): ConditionsDUneBoite {
    const mode = this.courant.sombre ? 1 : 0, derniere = this.dernieresConditions.get(b)?.[mode];
    if (derniere?.duParent === duParent) return derniere.lues;
    let gardees = this.conditionsParBoite.get(b);
    if (!gardees) this.conditionsParBoite.set(b, (gardees = new Map()));
    const cle = `${this.courant.sombre} ${[...duParent].map((c) => this.numeroDe(c)).join(' ')}`;
    let lues = gardees.get(cle);
    if (!lues) {
      this.suivies = AUCUNE_BOITE;
      const conds = this.classesSiPour(b, rangees, duParent);
      const pareilles = [...gardees.values()].find((g) => g.conds.length === conds.length && g.conds.every((c, i) => c === conds[i]));
      gardees.set(cle, (lues = pareilles ?? (conds.length ? { conds, changeantes: new Set(conds.flatMap((c) => c.classes)), suivies: new Set(conds.filter((c) => c.classes.includes(MARQUE_PRESENCE)).map((c) => c.boite)) } : SANS_CONDITION)));
    }
    const dernieres = this.dernieresConditions.get(b) ?? [];
    dernieres[mode] = { duParent, lues };
    this.dernieresConditions.set(b, dernieres);
    return lues;
  }
  private readonly dernieresConditions = new WeakMap<Boite, { duParent: Set<ClassesSi>; lues: ConditionsDUneBoite }[]>();
  private readonly conditionsParBoite = new WeakMap<Boite, Map<string, ConditionsDUneBoite>>();

  /** Le style d'un élément dans chacun de ses cas, et ce dont hérite son contenu. */
  private calculerLesCas(enfant: Boite, cle: string, h: Herite, duParent: CasDUneBoite, conds: ClassesSi[], dessin: { largeur: number; hauteur: number }): CalculDUneBoite {
    const avant = { zone: this.zoneHautLue, taille: this.tailleLue, lues: this.luesAilleurs };
    const ailleurs = (this.luesAilleurs = new Map<Boite, Set<Pseudo | undefined>>());
    this.zoneHautLue = false;
    this.tailleLue = false;
    const milieu = this.calculer(enfant, DEDANS, h, dessin);
    const exclusives = conds.flatMap((c, i) => conds.slice(i + 1).flatMap((d, j) => (seExcluent(c.si, d.si) ? [[i, i + 1 + j] as const] : [])));
    const completes = exclusives.filter(([i, j]) => seCompletent(conds[i]!.si, conds[j]!.si));
    const cas: CasDeClasses = {
      conds,
      // « si x » et son « sinon » : ni l'un ni l'autre n'existe pas à l'écran, ce cas se lit comme le « si ».
      possible: (k) => (k === 0 ? 0 : completes.reduce((n, [i, j]) => ((n >> i) & 1 || (n >> j) & 1 ? n : n | (1 << i)), exclusives.reduce((n, [i, j]) => ((n >> i) & 1 && (n >> j) & 1 ? n & ~(1 << j) : n), k))),
      milieux: [milieu],
      hParent: (k) => duParent.herites[duParent.conds.reduce((acc, c, j) => { const i = conds.indexOf(c); return i >= 0 && (k >> i) & 1 ? acc | (1 << j) : acc; }, 0)]!,
      avec: (k, faire) => {
        const ajoutees: [Boite, string][] = [];
        conds.forEach((c, i) => { if ((k >> i) & 1) for (const cl of c.classes) if (!c.boite.classes.has(cl)) { c.boite.classes.add(cl); ajoutees.push([c.boite, cl]); } });
        const casAvant = this.casEnCours;
        this.casEnCours = k;
        try { return faire(); } finally { this.casEnCours = casAvant; for (const [bo, cl] of ajoutees) bo.classes.delete(cl); }
      },
    };
    for (let k = 1; k < 2 ** conds.length; k++) { const p = cas.possible(k); cas.milieux[k] = cas.milieux[p] ??= cas.avec(p, () => this.calculer(enfant, DEDANS, cas.hParent(p), dessin)); }
    // Les conditions qui changent ce dont hérite le contenu : il les suit aussi, même si aucune règle ne le vise.
    const cles = cas.milieux.map((m) => m.herite === milieu.herite ? '' : cleHerite(m.herite));
    if (cles.some((c) => c !== '')) cas.milieux.forEach((m, k) => { cles[k] = cleHerite(m.herite); });
    const changent = new Set(conds.filter((_, i) => cles.some((c, k) => (k >> i) & 1 && c !== cles[k & ~(1 << i)])));
    const calcul: CalculDUneBoite = {
      milieu, cas,
      pourLesEnfants: { conds, herites: cas.milieux.map((m) => m.herite), changent },
      ...(enfant.noeud ? { entree: this.entree(enfant, h, milieu.style, dessin, milieu.herite, cas) } : {}),
      zone: this.zoneHautLue,
      ...(this.tailleLue ? { taille: `${dessin.largeur} ${dessin.hauteur}` } : {}),
    };
    this.luesAilleurs = avant.lues;
    ailleurs.delete(enfant);
    if (ailleurs.size) {
      calcul.ailleurs = true;
      const connues = this.dependances.get(enfant) ?? new Map<Boite, Set<Pseudo | undefined>>();
      this.dependances.set(enfant, connues);
      for (const [x, quoi] of ailleurs) connues.set(x, new Set([...(connues.get(x) ?? []), ...quoi]));
    }
    this.zoneHautLue ||= avant.zone;
    this.tailleLue ||= avant.taille;
    const gardes = this.calculs.get(enfant) ?? new Map<string, CalculDUneBoite>();
    this.calculs.set(enfant, gardes);
    const complete = cle + this.cleAilleurs(enfant);
    gardes.set(calcul.taille ? `${complete} ${calcul.taille}` : complete, calcul);
    return calcul;
  }

  /**
   * Le même élément, à une autre taille d'écran : mêmes règles, même héritage, donc même style. Un style qui lit la taille de
   * l'écran (« vw », « vh ») ne se reprend que pour cette taille.
   */
  private calculDe(b: Boite, h: Herite, duParent: CasDUneBoite, conds: ClassesSi[], dessin: { largeur: number; hauteur: number }): CalculDUneBoite {
    const cle = this.cleDuCalcul(b, h, duParent);
    const calcul = this.dejaCalcule(b, cle, dessin) ?? this.calculerLesCas(b, cle, h, duParent, conds, dessin);
    // Aucune règle de cet élément ne regarde la largeur : la taille suivante le reprendra sans rien relire.
    const sombre = this.courant.sombre ? 1 : 0, tri = this.tris.get(b);
    if (!calcul.taille && !calcul.ailleurs && !this.aConteneursVariables() && b.tag !== 'progress' && tri && [0, 1, 2, 3].every((quoi) => tri.lot.partout[quoi * 2 + sombre])) {
      const inchanges = this.inchanges.get(b) ?? [];
      inchanges[sombre] = { h, duParent, changeantes: this.changeantes, calcul };
      this.inchanges.set(b, inchanges);
    }
    return calcul;
  }
  /** Le calcul de la taille d'écran précédente, si rien de ce qu'il a lu n'a changé. */
  private calculInchange(b: Boite, h: Herite, duParent: CasDUneBoite): CalculDUneBoite | undefined {
    const lu = this.inchanges.get(b)?.[this.courant.sombre ? 1 : 0];
    if (!lu || lu.h !== h || lu.duParent !== duParent || lu.changeantes !== this.changeantes) return undefined;
    if (lu.calcul.zone) this.zoneHautLue = true;
    return lu.calcul;
  }
  private readonly inchanges = new WeakMap<Boite, { h: Herite; duParent: CasDUneBoite; changeantes: ReadonlySet<string>; calcul: CalculDUneBoite }[]>();
  /** Les autres éléments que le calcul de celui-ci a lus (la marge de son premier enfant, le bloc qui le tient), quand leurs règles changent avec l'écran. */
  private readonly dependances = new WeakMap<Boite, Map<Boite, Set<Pseudo | undefined>>>();
  private luesAilleurs?: Map<Boite, Set<Pseudo | undefined>>;
  /** Les règles de ces éléments à la taille en cours : la même réponse, le même calcul. */
  private cleAilleurs(b: Boite): string {
    const lues = this.dependances.get(b);
    return lues ? ` | ${[...lues].flatMap(([x, quoi]) => [...quoi].map((p) => this.numeroDe(this.triees(x, DEDANS, p)))).join(' ')}` : '';
  }
  private dejaCalcule(b: Boite, cleSeule: string, dessin: { largeur: number; hauteur: number }): CalculDUneBoite | undefined {
    const gardes = this.calculs.get(b);
    if (!gardes) return undefined;
    const cle = cleSeule + this.cleAilleurs(b);
    const calcul = gardes.get(cle) ?? gardes.get(`${cle} ${dessin.largeur} ${dessin.hauteur}`);
    if (calcul?.zone) this.zoneHautLue = true;
    if (calcul?.taille) this.tailleLue = true;
    return calcul;
  }
  private cleDuCalcul(b: Boite, h: Herite, duParent: CasDUneBoite): string {
    const regles = [undefined, 'before', 'after', 'placeholder', ...(b.tag === 'progress' ? ['valeur', 'piste'] as const : [])] as const;
    const base = [this.numeroDe(this.changeantes), this.numeroDe(h), ...duParent.herites.map((x) => this.numeroDe(x)), ...duParent.conds.map((c) => this.numeroDe(c)), ...regles.map((p) => this.numeroDe(this.triees(b, DEDANS, p)))].join(',');
    return this.aConteneursVariables() ? `${base},${this.cleConteneursActifs()}` : base;
  }
  private readonly calculs = new WeakMap<Boite, Map<string, CalculDUneBoite>>();
  /** Un style calculé depuis la dernière remise à zéro a lu la taille de l'écran. */
  private tailleLue = false;

  /** Les boîtes d'une page et ses conditions de style : les mêmes pour toutes les tailles d'écran d'un appareil. Seul le dernier arbre est gardé. */
  private arbreDe(vue: NoeudVue[], cadre: Cadre, os: Appareil): ArbrePage {
    if (this.arbre?.vue === vue && this.arbre.cadre === cadre && this.arbre.os === os) return this.arbre;
    const osAvant = this.courant.os;
    if (osAvant !== os) this.courant = { ...this.courant, os };
    try {
      // Une autre page : ce qui était gardé de la précédente ne sert plus, et remplirait la mémoire d'une grande application.
      this.arbre = undefined;
      this.appliquees = new WeakMap();
      this.presences.clear();
      // Rangées par condition du programme, qui vit jusqu'au bout : elles retiendraient toutes les boîtes de chaque page.
      this.porteusesParCondition = new WeakMap();
      this.boiteDesConditions = new WeakMap();
      this.boucleDesConditions = new WeakMap();
      this.porteeDesConditions = new WeakMap();
      this.instanceDesConditions = new WeakMap();
      this.porteeCourante = {};
      this.titreVu = false;
      const html: Boite = { tag: 'html', classes: new Set(), enfants: [], branches: [] };
      const body: Boite = { tag: 'body', classes: new Set(), parent: html, enfants: [], branches: [] };
      html.enfants.push(body);
      const racine: Boite = { tag: 'div', classes: new Set(), parent: body, enfants: [], branches: [] };
      body.enfants.push(racine);
      const page: Boite = cadre === 'barre' ? racine : { tag: cadre === 'page' ? 'main' : 'div', classes: new Set([cadre === 'page' ? 'humalis-page' : 'humalis-widget']), parent: racine, enfants: [], branches: [] };
      if (page !== racine) racine.enfants.push(page);
      this.construire(vue, page, undefined, []);
      this.noterLesChemins(html, 0);
      const conditions = [...this.sensDeLaPage(html), ...this.classesSi(page)];
      return (this.arbre = { vue, cadre, os, html, body, racine, page, rangees: this.ranger(conditions), conditionnee: conditions.length > 0 || this.presenceSi.size > 0, conditions });
    } finally {
      if (this.courant.os !== osAvant) this.courant = { ...this.courant, os: osAvant };
    }
  }
  private arbre?: ArbrePage;

  /**
   * Résout une page : à chaque nœud, ses styles. Comme sur le web : html > body > div (la racine),
   * puis main.humalis-page pour une page, ou directement la barre latérale (header.humalis-entete).
   */
  resoudre(vue: NoeudVue[], dessin: { largeur: number; hauteur: number }, cadre: Cadre = 'page', os: Appareil = 'macos', sombre = false, portrait = false, hauteur = dessin.hauteur, acces?: { contraste?: boolean; couleursForcees?: boolean; mouvementReduit?: boolean; impression?: true }): ResolutionPage {
    this.courant = { largeur: dessin.largeur, sombre, portrait, hauteur, ...acces, os };
    this.zoneHautLue = false;
    const { html, body, racine, page, rangees, conditionnee } = this.arbreDe(vue, cadre, os);
    const resolution = new ResolutionPage();
    const heriteDeBase = HERITE_DE_BASE;
    const hHtml = this.calculer(html, DEDANS, heriteDeBase, dessin).herite;
    const hBody = this.calculer(body, DEDANS, hHtml, dessin).herite;
    const hRacine = this.calculer(racine, DEDANS, hBody, dessin).herite;
    const milieuPage = cadre !== 'barre' ? this.calculer(page, DEDANS, hRacine, dessin) : { style: {} as StyleJ, herite: hRacine };
    const hPage = milieuPage.herite;
    // Le fond du site, de html à body : sur iPhone, il passe sous l'encoche et la barre du bas.
    const fond = [this.calculer(body, DEDANS, hHtml, dessin).style, this.calculer(html, DEDANS, heriteDeBase, dessin).style].find((s) => s.fo?.length)?.fo;
    // La barre de la page : ce que disent html, body ou la page elle-même.
    const barres = [this.calculer(html, DEDANS, heriteDeBase, dessin), this.calculer(body, DEDANS, hHtml, dessin)].map(({ style, herite }) => ({ ...style, bac: herite.bac ?? style.bac }));
    const [sn, baf, bac] = [barres.some((s) => s.sn) || !!milieuPage.style.sn, barres.some((s) => s.baf), barres.map((s) => s.bac).find(Boolean)];
    if (sn || baf || bac) this.pageBarree = true;
    resolution.fond = this.ref({ d: 'block', la: { c: 100 }, ha: { c: 100 }, ...(fond ? { fo: fond } : {}), ...(sn ? { sn } : {}), ...(baf ? { baf } : {}), ...(bac ? { bac } : {}) });
    // La boîte main.humalis-page elle-même : marges, largeur maximale, fond.
    if (cadre !== 'barre') resolution.page = this.ref(milieuPage.style);
    // « avec style "lecture" si lecture » : la classe change aussi le style de ce qu'il y a dedans (« .lecture .liste »), et celui
    // des éléments que vise un « :has(.lecture) ». Chaque cas est calculé avec l'héritage du même cas.
    const styleDe = new Map<Boite, StyleJ>([[page, milieuPage.style]]);
    const casDe = new Map<Boite, CasDUneBoite>([[page, { conds: [], herites: [hPage], changent: new Set() }]]);
    const parcourir = (b: Boite, h: Herite) => {
      const duParent = casDe.get(b)!;
      for (const enfant of b.enfants) {
        const { conds, changeantes, suivies } = conditionnee ? this.conditionsDe(enfant, rangees, duParent.changent) : SANS_CONDITION;
        // Les branches suivies pour cet élément : leur présence se lit dans chaque cas (« :last-child », « :has »).
        this.suivies = suivies;
        this.changeantes = changeantes;
        const calcul = this.calculInchange(enfant, h, duParent) ?? this.calculDe(enfant, h, duParent, conds, dessin);
        const { milieu, cas } = calcul;
        casDe.set(enfant, calcul.pourLesEnfants);
        styleDe.set(enfant, milieu.style);
        if (enfant.noeud) {
          const bord = this.bordDe(enfant, styleDe.get(b));
          const parValeur = enfant.tag === 'progress' ? this.stylesParValeur(enfant, h, dessin, calcul.entree!.code) : [];
          const entree = bord || parValeur.length ? { ...calcul.entree!, ...(bord ? { bord } : {}), ...(parValeur.length ? { parValeur } : {}) } : calcul.entree!;
          resolution.ajouter(enfant.noeud, entree);
          if (entree.selon) this.noterEtats(resolution, conds, [entree.selon.cas, entree.selon.avant ?? [], entree.selon.apres ?? []]);
          const voile = enfant.noeud.type === 'fenetre' ? this.declarationsDe(enfant, DEDANS, 'voile') : [];
          if (this.styleRadio && enfant.tag === 'fieldset') {
            this.radios = true;
            const partie = (tag: string, parent: Boite, classes: string[] = []): Boite => {
              const b: Boite = { tag, classes: new Set(classes), parent, enfants: [], branches: [] };
              parent.enfants.push(b);
              return b;
            };
            const groupe = { ...enfant, enfants: [] }, legende = partie('legend', groupe), label = partie('label', groupe);
            const radio = partie('input', label, [typeDeSaisie('radio')]);
            const etiquette = this.calculer(label, DEDANS, milieu.herite, dessin);
            resolution.ajouterPartie(enfant.noeud, 'legende', this.ref(this.calculer(legende, DEDANS, milieu.herite, dessin).style));
            resolution.ajouterPartie(enfant.noeud, 'libelleRadio', this.ref(etiquette.style));
            for (const nom of ['radio', 'radioCoche']) {
              const cible = nom === 'radioCoche' ? { ...radio, classes: new Set([...radio.classes, COCHE]) } : radio;
              const r = this.calculer(cible, DEDANS, etiquette.herite, dessin);
              resolution.ajouterPartie(enfant.noeud, nom, this.ref({ ...r.style, ...(r.herite.aa ? { aa: r.herite.aa } : {}) }));
            }
          }
          if (bord && this.dessineLaPoignee()) resolution.ajouterPartie(enfant.noeud, 'poignee', this.ref(this.styleDeLaPoignee(enfant, milieu.herite, dessin)));
          if (voile.length) resolution.ajouterPartie(enfant.noeud, 'voile', this.ref(this.appliquer(voile, milieu.herite, dessin, 'block').style));
        }
        if (enfant.iconeDe) {
          const codes = cas.milieux.map((m) => this.ref(m.style));
          resolution.ajouterIcone(enfant.iconeDe, { code: codes[0]!, masque: false, ...(new Set(codes).size > 1 ? { selon: { si: this.conditionsLues(enfant, conds), cas: codes } } : {}) });
          this.noterEtats(resolution, conds, [codes]);
        }
        if (enfant.boutonFichierDe) {
          // Une icône posée devant ou derrière son mot (« ::before »), comme pour tout autre bouton.
          const [avant, apres] = (['before', 'after'] as const).map((quoi) => { const p = this.pseudo(enfant, quoi, milieu.herite, dessin, DEDANS); return p && this.ref(p); });
          const code = this.ref(milieu.style), survol = this.classesVisees().toutes.has(SURVOL) ? this.sousLaSouris(enfant, h, dessin) : code;
          resolution.ajouterBoutonFichier(enfant.boutonFichierDe, { code, ...(avant ? { avant } : {}), ...(apres ? { apres } : {}), ...(survol !== code ? { survol } : {}) });
        }
        if (enfant.etoileDe) resolution.ajouterEtoile(enfant.etoileDe, this.ref(milieu.style), invisible(milieu.style));
        if (enfant.oeilDe) resolution.ajouterOeil(enfant.oeilDe, this.ref(milieu.style));
        if (enfant.libelleDe) resolution.ajouterLibelle(enfant.libelleDe, { texte: this.ref(styleDuTexte(milieu.style)), masque: invisible(milieu.style) });
        if (enfant.partieDe) {
          resolution.ajouterPartie(enfant.partieDe.noeud, enfant.partieDe.cle, this.ref(milieu.style));
          // « tableau … par 50 » : ses lignes impaires, puis ses lignes paires (« tr:nth-child(even) »).
          const rangee = enfant.partieDe.noeud.type !== 'tableauDonnees' ? undefined : enfant.partieDe.cle === 'rangee' ? enfant : enfant.parent?.partieDe?.cle === 'rangee' ? enfant.parent : undefined;
          if (rangee?.boucle) for (const paire of [false, true]) resolution.ajouterPartie(enfant.partieDe.noeud, `${enfant.partieDe.cle}${paire ? '@paire' : ''}`, this.ref(this.calculer(enfant, { premier: false, dernier: false, boucle: rangee.boucle, paire }, h, dessin).style));
          // Les deux dessins d'un graphique : aussi dans un conteneur étroit, où le site passe au dessin étroit.
          if (enfant.partieDe.cle === 'large' || enfant.partieDe.cle === 'etroit') {
            this.courant.conteneurEtroit = true;
            resolution.ajouterPartie(enfant.partieDe.noeud, `${enfant.partieDe.cle}@etroit`, this.ref(this.calculer(enfant, DEDANS, h, dessin).style));
            this.courant.conteneurEtroit = false;
          }
        }
        if (enfant.champDe) {
          // Le texte du libellé : le texte du <label>, sans sa boîte.
          const t = milieu.style;
          // Ses éléments ::before et ::after (une icône posée sur le <label>), comme pour tout autre élément.
          const pseudos = Object.fromEntries((['before', 'after'] as const).flatMap((quoi) => {
            const p = this.pseudo(enfant, quoi, milieu.herite, dessin, DEDANS);
            return p ? [[quoi === 'before' ? 'avant' : 'apres', this.ref(p)]] : [];
          }));
          resolution.ajouterEnveloppe(enfant.champDe, { code: this.ref(t), texte: this.ref(styleDuTexte(t)), masque: t.d === 'none', ...pseudos });
        }
        this.suivies = AUCUNE_BOITE;
        this.changeantes = AUCUNE_CLASSE;
        parcourir(enfant, milieu.herite);
      }
    };
    parcourir(page, hPage);
    // Une page faite d'un seul bloc qui couvre l'écran (« min-height: 100vh ») et d'une seule couleur : sur iPhone, cette couleur
    // passe aussi sous la barre d'état et sous le bas de l'écran, comme le site plein écran sur le téléphone.
    const seul = page.enfants.filter((b) => b.noeud && b.branches.length === 0 && !b.boucle);
    if (cadre === 'page' && seul.length === 1 && page.enfants.length === 1) {
      const st = this.calculer(seul[0]!, DEDANS, hPage, dessin).style;
      const couvre = [st.hm, st.ha].some((m) => (m?.v ?? 0) >= 100);
      const couleur = st.fo?.length === 1 ? st.fo[0]!.c : undefined;
      if (couvre && couleur && couleur[3] === 1 && !st.ab) resolution.fond = this.ref({ d: 'block', la: { c: 100 }, ha: { c: 100 }, fo: [{ c: couleur }] });
    }
    if (this.zoneHautLue && auDoigt(os)) resolution.pleinEcran = true;
    return resolution;
  }

  /**
   * Ce que l'application dessine elle-même, hors des pages : la question oui ou non (« confirmer ») et la pile des messages,
   * comme le site les écrit. Le style de chaque partie, pour chaque variante.
   */
  systeme(dessin: { largeur: number; hauteur: number; pleine?: true }, os: Appareil): Map<string, string> {
    const variantes = this.variantes(os, dessin);
    const lues = variantes.map((v) => {
      this.courant = { largeur: v.largeur, sombre: v.sombre, portrait: v.portrait, hauteur: v.hauteur, contraste: v.contraste, couleursForcees: v.couleursForcees, mouvementReduit: v.mouvementReduit, os, impression: v.impression };
      const html: Boite = { tag: 'html', classes: new Set(), enfants: [], branches: [] };
      const body: Boite = { tag: 'body', classes: new Set(), parent: html, enfants: [], branches: [] };
      const sous = (tag: string, classes: string[], parent: Boite): Boite => { const b: Boite = { tag, classes: new Set(classes), parent, enfants: [], branches: [] }; parent.enfants.push(b); return b; };
      html.enfants.push(body);
      const cles = new Map<string, Boite>();
      const question = sous('dialog', ['humalis-fenetre', 'humalis-confirmation'], body);
      cles.set('question', question);
      cles.set('question-texte', sous('p', ['humalis-confirmation-question'], question));
      const boutons = sous('div', ['humalis-confirmation-boutons'], question);
      cles.set('question-boutons', boutons);
      cles.set('question-non', sous('button', ['humalis-confirmation-non'], boutons));
      cles.set('question-oui', sous('button', ['humalis-confirmation-oui'], boutons));
      const liste = sous('ul', ['humalis-messages'], body);
      cles.set('messages', liste);
      for (const genre of ['info', 'reussite', 'avertissement', 'erreur']) {
        const m = sous('li', ['humalis-message', `humalis-message-${genre}`], liste);
        cles.set(`message-${genre}`, m);
        cles.set(`message-${genre}-texte`, sous('span', ['humalis-message-texte'], m));
        if (this.actionMessage) cles.set(`message-${genre}-action`, sous('button', ['humalis-message-action'], m));
        cles.set(`message-${genre}-fermer`, sous('button', ['humalis-message-fermer'], m));
      }
      const base: Herite = { t: 16, g: 400, c: [0, 0, 0, 1], vars: new Map() };
      const heritages = new Map<Boite, Herite>([[html, this.calculer(html, DEDANS, base, dessin).herite]]);
      const herite = (b: Boite): Herite => heritages.get(b) ?? (heritages.set(b, this.calculer(b, DEDANS, herite(b.parent!), dessin).herite), heritages.get(b)!);
      const styles = new Map([...cles].map(([cle, b]) => [cle, this.ref(this.calculer(b, DEDANS, herite(b.parent!), dessin).style)]));
      if (this.voiles) {
        const cible = { ...question, classes: new Set([...question.classes, 'humalis-question']) };
        const fond = this.appliquer(this.declarationsDe(cible, DEDANS, 'voile'), herite(question), dessin, 'block').style;
        styles.set('question-voile', this.ref(fond.fo ? fond : { ...fond, fo: [{ c: [0, 0, 0, 0.45] }] }));
      }
      // L'icône ou la pastille que le CSS pose devant un message (« .humalis-message::before ») ; « display: none » sans elle.
      for (const [cle, b] of cles) if (b.tag === 'li') styles.set(`${cle}-avant`, this.ref(this.pseudo(b, 'before', herite(b), dessin, DEDANS) ?? { d: 'none' }));
      return styles;
    });
    const choisir = (codes: string[]) => this.choixDeVariante(codes);
    return new Map([...lues[0]!.keys()].map((cle) => [cle, choisir(lues.map((l) => l.get(cle)!))]));
  }

  /**
   * Apple : une boîte qui coupe (« overflow: hidden ») ou porte un verre dans un cas et pas dans l'autre le dit dans tous. Sa vue garde alors
   * la même forme, et son contenu son état : sans cela, tourner le téléphone effaçait le texte en cours.
   */
  private memeForme(codes: string[]): string[] {
    if (this.courant.os === 'android' || this.courant.os === 'windows') return codes;
    // Une page a des centaines de façons de la voir pour quelques styles : chacun se lit une fois.
    const seuls = [...new Set(codes)];
    if (!seuls.every((c) => /^StylesDessines\.s\d+$/.test(c))) return codes;
    const lus = new Map(seuls.map((c) => [c, this.formeDuStyle(c)]));
    const change = (quoi: 'coupe' | 'verre'): boolean => new Set([...lus.values()].map((l) => l[quoi])).size > 1;
    const [cs, vs] = [change('coupe'), change('verre')];
    if (!cs && !vs) return codes;
    const ecrits = new Map(seuls.map((c) => [c, this.ref({ ...(JSON.parse(this.jsonDuStyle(c)) as StyleJ), ...(cs ? { cs: true } : {}), ...(vs ? { vs: true } : {}) })]));
    return codes.map((c) => ecrits.get(c)!);
  }
  private readonly formes = new Map<string, { coupe: boolean; verre: boolean }>();
  private formeDuStyle(code: string): { coupe: boolean; verre: boolean } {
    let lu = this.formes.get(code);
    if (!lu) { const json = this.jsonDuStyle(code); this.formes.set(code, (lu = { coupe: /"(oh|sc|sx)":true/.test(json), verre: /"lg":/.test(json) })); }
    return lu;
  }
  private readonly jsons = new Map<string, string>();
  private jsonDuStyle(code: string): string {
    return this.jsons.get(code) ?? '{}';
  }

  /** Le code Swift d'un style déjà connu, ou tout juste enregistré. */
  /**
   * Le style d'un élément selon la largeur de l'écran et le mode sombre. Au-delà de quatre façons de voir la page, le choix a un
   * nom dans la table des styles : écrit à chaque élément, il ferait des fichiers énormes que Swift mettrait longtemps à lire.
   */
  private choixDeVariante(donnes: string[]): string {
    if (donnes.every((c) => c === donnes[0])) return donnes[0]!;
    const codes = this.memeForme(donnes);
    if (codes.length <= 4) return `varianteHumalis(${codes.join(', ')})`;
    // Dans une liste, le style dépend aussi de la place de la ligne : un choix nommé par place.
    if (codes.some((c) => c.startsWith('rang'))) {
      const alterne = codes.some((c) => c.startsWith('rangAlterneHumalis(')), rangs = alterne ? [0, 1, 2, 3, 4, 5] : [0, 1, 2, 3];
      const places = codes.map((c) => { const lus = c.match(/StylesDessines\.[sv]\d+/g)!; return !c.startsWith('rang') ? rangs.map(() => c) : alterne && lus.length === 4 ? [...lus, lus[2]!, lus[3]!] : lus; });
      return `${alterne ? 'rangAlterneHumalis' : 'rangHumalis'}(§, ${rangs.map((i) => this.choixDeVariante(places.map((l) => l[i]!))).join(', ')})`;
    }
    const cle = codes.join(' ');
    let nom = this.choix.get(cle);
    if (!nom) {
      this.choix.set(cle, (nom = `StylesDessines.v${this.choix.size}`));
      if (codes.some((c) => this.colles.has(c))) this.colles.add(nom);
      if (codes.some((c) => this.accroches.has(c))) this.accroches.add(nom);
      if (codes.some((c) => this.textes.has(c))) this.textes.add(nom);
      if (codes.some((c) => this.numerotes.has(c))) this.numerotes.add(nom);
      if (codes.some((c) => this.ancres.has(c))) this.ancres.add(nom);
      if (codes.some(c => this.passages.has(c))) this.passages.add(nom);
      if (codes.some((c) => this.enTransition.has(c))) this.enTransition.add(nom);
      if (codes.some((c) => this.auDoigt.has(c))) this.auDoigt.add(nom);
      if (codes.some((c) => this.animes.has(c))) this.animes.add(nom);
      if (codes.some((c) => this.taillesAuDoigt.has(c))) this.taillesAuDoigt.add(nom);
      if (codes.some((c) => this.effaces.has(c))) this.effaces.add(nom);
    }
    return nom;
  }
  private readonly choix = new Map<string, string>();

  private ref(style: StyleJ): string {
    const deja = this.nomsDesStyles.get(style);
    if (deja) return deja;
    const cle = JSON.stringify(style);
    let nom = this.styles.get(cle);
    if (!nom) {
      this.styles.set(cle, (nom = `StylesDessines.s${this.styles.size}`));
      this.jsons.set(nom, cle);
      if (/"fx":true|"sk":/.test(cle)) this.colles.add(nom);
      if (cle.includes('"sa":')) this.accroches.add(nom);
      if (style.ct !== undefined) this.textes.add(nom);
      if (style.nu !== undefined) this.numerotes.add(nom);
      if (cle.includes('"nx":')) this.ancres.add(nom);
      if (cle.includes('"pas":')) this.passages.add(nom);
      if (cle.includes('"tn":')) this.enTransition.add(nom);
      if (cle.includes('"dz":')) this.auDoigt.add(nom);
      if (cle.includes('"ka":')) this.animes.add(nom);
      if (/"dz":\{[^}]*"(la|ha)":/.test(cle)) this.taillesAuDoigt.add(nom);
      if (cle.includes('"d":"contents"')) this.effaces.add(nom);
    }
    this.nomsDesStyles.set(style, nom);
    return nom;
  }
  private readonly nomsDesStyles = new WeakMap<StyleJ, string>();

  /** Une règle du projet vise le trait du bord réglable : « .liste > .humalis-largeur::after { opacity: .35 } ». */
  private dessineLaPoignee(): boolean {
    return (this.poigneeVisee ??= this.regles.some((r) => r.selecteur.pseudo === 'after' && r.selecteur.parties.at(-1)!.classes.includes('humalis-largeur')));
  }
  private poigneeVisee?: boolean;
  /**
   * Le trait du bord réglable. Sur le site, la page l'ajoute au bloc en dernier (<div class="humalis-largeur">, son « ::after ») ; il
   * n'est pas dans l'arbre, où il changerait les « :last-child ».
   */
  private styleDeLaPoignee(b: Boite, h: Herite, dessin: { largeur: number; hauteur: number }): StyleJ {
    const poignee: Boite = { tag: 'div', classes: new Set(['humalis-largeur']), parent: b, enfants: [], branches: [] };
    const sien = this.calculer(poignee, DEDANS, h, dessin).herite;
    return this.appliquer(this.declarationsDe(poignee, DEDANS, 'after'), sien, dessin, 'block').style;
  }

  /** « largeur reglable » : de quel côté est le voisin, quand la boîte parente range ses enfants côte à côte. */
  private bordDe(b: Boite, parent: StyleJ | undefined): 'droite' | 'gauche' | undefined {
    const n = b.noeud;
    if (n?.type !== 'bloc' || n.largeurReglable === undefined) return undefined;
    if (!(parent?.d === 'flex' && !parent.col) && !(parent?.d === 'grid' && (parent.co?.length ?? 0) > 1)) return undefined;
    const freres = b.parent?.enfants ?? [], i = this.rangParmi(b), voisin = (f: Boite) => f.noeud !== undefined && f.noeud !== n && !this.exclus(f, b);
    return freres.slice(i + 1).some(voisin) ? 'droite' : freres.slice(0, i).some(voisin) ? 'gauche' : undefined;
  }

  /** Un lien quand sa page est ouverte (« .humalis-actif ») : gardé, il ne relit pas toutes les règles à chaque taille d'écran. */
  private versLaPageOuverte(b: Boite): Boite {
    let ouvert = this.liensOuverts.get(b);
    if (!ouvert) {
      this.liensOuverts.set(b, (ouvert = { ...b, classes: new Set([...b.classes, 'humalis-actif']) }));
      const chemin = b.parent && this.chemins.get(b.parent);
      if (chemin !== undefined) this.noterLeChemin(ouvert, chemin);
    }
    return ouvert;
  }
  private readonly liensOuverts = new WeakMap<Boite, Boite>();
  private entree(b: Boite, h: Herite, style: StyleJ, dessin: { largeur: number; hauteur: number }, herite: Herite, cas?: CasDeClasses): EntreeStyle {
    const n = b.noeud!;
    const entree: EntreeStyle = { code: this.ref(style), masque: style.d === 'none' };
    if ([style, ...(cas?.milieux.map((m) => m.style) ?? [])].some((s) => s.t !== undefined && s.t <= 0)) entree.texteCache = true;
    if (style.of) entree.ajustement = style.of === 'cover' ? 'remplir' : 'contenir';
    if (style.of && style.oj) entree.visee = style.oj;
    // Une ligne de boucle, et ce qu'elle contient, peut changer de style selon sa place : première, dernière.
    let boucle: object | undefined;
    for (let p: Boite | undefined = b; p && !boucle; p = p.parent) boucle = p.boucle;
    // Aucune règle ne regarde la place (« :first-child », « + »…) : toutes les lignes ont le même style.
    if (boucle && !this.regardeLaPlace(b)) boucle = undefined;
    const alterne = boucle !== undefined && this.regardeLaParite(b);
    const selon = (lire: (rang: Rang) => StyleJ): string => {
      if (!boucle) return this.ref(lire(DEDANS));
      const code = (premier: boolean, dernier: boolean, paire?: boolean) => this.ref(lire({ premier, dernier, boucle, ...(paire === undefined ? {} : { paire }) }));
      // « :nth-child(even) » : une ligne sur deux a son style.
      if (alterne) {
        const v = [code(true, true, false), code(true, false, false), code(false, true, false), code(false, false, false), code(false, true, true), code(false, false, true)];
        if (v[2] !== v[4] || v[3] !== v[5]) return `rangAlterneHumalis(§, ${v.join(', ')})`;
      }
      const v = [code(true, true), code(true, false), code(false, true), code(false, false)];
      return new Set(v).size > 1 ? `rangHumalis(§, ${v.join(', ')})` : v[3];
    };
    // Le cas n° k des conditions de style (« avec style "choisi" si … », ici ou plus haut) : les classes de chaque condition vraie.
    const dans = <T>(k: number, faire: (h: Herite) => T): T => (k === 0 || !cas ? faire(h) : cas.avec(k, () => faire(cas.hParent(k))));
    const nCas = 2 ** (cas?.conds.length ?? 0);
    /** Un cas impossible reprend celui qu'il remplace : il ne se lira jamais. */
    const parCas = (faire: (k: number) => string): string[] => {
      const lus: string[] = [];
      for (let k = 0; k < nCas; k++) { const p = cas?.possible(k) ?? k; lus[k] = lus[p] ??= faire(p); }
      return lus;
    };
    const codes = parCas((k) => (!boucle && cas ? this.ref(cas.milieux[k]!.style) : dans(k, (hk) => selon((rang) => this.calculer(b, rang, hk, dessin).style))));
    entree.code = codes[0]!;
    if (nCas > 1) {
      if (new Set(codes).size > 1) entree.selon = { si: this.conditionsLues(b, cas!.conds), cas: codes };
      // Caché seulement s'il l'est dans tous les cas : une classe peut aussi le montrer.
      entree.masque = cas!.milieux.every((m) => m.style.d === 'none');
    }
    if (n.type === 'element' && n.genre === 'lien') {
      const actif = this.calculer(this.versLaPageOuverte(b), DEDANS, h, dessin).style;
      const code = this.ref(actif);
      if (code !== entree.code) entree.actif = code;
    }
    const aucun = this.ref(CACHE);
    for (const quoi of ['before', 'after'] as const) {
      const cle = quoi === 'before' ? 'avant' : 'apres';
      const lus = parCas((k) => dans(k, () => {
        const sien = k === 0 || !cas ? herite : cas.milieux[k]!.herite;
        return selon((rang) => this.pseudo(b, quoi, sien, dessin, rang) ?? CACHE);
      }));
      if (lus[0] !== aucun) entree[cle] = lus[0];
      if (new Set(lus).size > 1) entree.selon = { ...(entree.selon ?? { si: this.conditionsLues(b, cas!.conds), cas: codes }), [cle]: lus };
    }
    return entree;
  }

  /** Le sens du défilement se pose sur la racine : ses règles le lisent de là, comme d'un ancêtre. */
  private sensDeLaPage(html: Boite): ClassesSi[] {
    if (!this.suitLeDefilement || this.courant.os === 'windows') return [];
    return ([[DESCEND, 'descend'], [REMONTE, 'remonte']] as const).filter(([classe]) => this.classesVisees().toutes.has(classe))
      .map(([classe, etat]) => ({ boite: html, classes: [classe], si: { type: 'etatVue', numero: -1, etat } as unknown as Test }));
  }

  /** Les classes ajoutées par une condition (« avec style "lecture" si lecture »), dans l'ordre de la page. */
  private classesSi(racine: Boite): ClassesSi[] {
    const trouvees: ClassesSi[] = [];
    const visiter = (b: Boite) => {
      const n = b.noeud;
      if (n && (n.type === 'element' || n.type === 'bloc') && n.classesSi?.length && b.tag !== 'label') for (const c of n.classesSi) trouvees.push({ boite: b, classes: c.classes, si: c.si });
      if (n && !b.partieDe) trouvees.push(...this.etatsDe(b, n));
      b.enfants.forEach(visiter);
    };
    visiter(racine);
    // Un élément sous « si » que vise un « :has(…) » : sa branche devient une condition de style, qui pose sa marque de présence.
    const { aHas, idsHas, tagsHas } = this.classesVisees();
    const viseDedans = (b: Boite): boolean => (!b.partieDe && tagsHas.has(b.tag)) || [...b.classes].some((cl) => aHas.has(cl)) || (Boolean(b.noeud) && !b.partieDe && idsHas.has(String((b.noeud as { id?: string }).id))) || b.enfants.some(viseDedans);
    const vues = new Set<string>();
    this.presenceSi = new Map();
    this.marquesDeCote = new WeakMap();
    const presences = (b: Boite) => {
      // Toute branche : un « :has » peut la viser, un « :last-child » peut dépendre d'elle (ses marques ne sont suivies que là où elles servent).
      if (b.branches.length) {
        for (const [condition, cote] of b.branches) {
          // Une seule marque par branche dans chaque calcul (chaque variante : largeur, clair ou sombre).
          const cle = `${this.numeroDe(condition)}:${cote}`;
          if (vues.has(cle)) continue;
          vues.add(cle);
          const test = (condition as { test: Test }).test;
          // Neuve à chaque calcul : elle se rattache aux boîtes de ce calcul-ci (sa portée, ses boucles).
          const boucleIci = this.boucleDesConditions.get(condition);
          const porteeIci = this.porteeDesConditions.get(condition);
          const appelIci = this.instanceDesConditions.get(condition);
          const porteuse: Boite = { tag: '§', classes: new Set(), parent: this.boiteDesConditions.get(condition) ?? b, enfants: [], branches: [], ...(boucleIci ? { boucle: boucleIci } : {}), ...(porteeIci ? { portee: porteeIci } : {}), instance: appelIci ?? null };
          this.presences.set(cle, porteuse);
          const deux = this.porteusesParCondition.get(condition) ?? [];
          deux[cote] = porteuse;
          this.porteusesParCondition.set(condition, deux);
          // Hors de la liste commune : seuls les éléments pour qui elle compte la reçoivent (presencesUtiles).
          this.presenceSi.set(porteuse, { boite: porteuse, classes: [MARQUE_PRESENCE], si: estLaBranche(cote === 0 ? test : nier(test), condition, cote) });
        }
      }
      b.enfants.forEach(presences);
    };
    presences(racine);
    return trouvees;
  }

  /** Les conditions d'une page, par élément qui les porte ; et celles dont un « :has(…) » nomme la classe. */
  private ranger(conditions: ClassesSi[]): ConditionsRangees {
    const parBoite = new Map<Boite, ClassesSi[]>(), { aHas } = this.classesVisees();
    for (const c of conditions) parBoite.set(c.boite, [...(parBoite.get(c.boite) ?? []), c]);
    return { parBoite, duHas: conditions.filter((c) => c.classes.some((cl) => aHas.has(cl))) };
  }

  private listerReglesDeConteneur(): Regle[] {
    return (this.reglesDeConteneur ??= this.regles.filter((r) => r.declarations.some(([p]) => /^container(-type|-name)?$/.test(p))));
  }
  private aConteneursVariables(): boolean {
    return (this.conteneursVariables ??= this.listerReglesDeConteneur().some((r) => regardeLaTaille(r.condition) || r.condition.sombre !== undefined));
  }
  private cleConteneursActifs(): string {
    return this.aConteneursVariables() ? this.listerReglesDeConteneur().filter((r) => this.vaut(r.condition)).map((r) => this.numeroDe(r)).join(' ') : '';
  }
  /** « container: equipe / inline-size » : les noms d'un bloc qui se mesure dans la variante en cours ; rien pour les autres. */
  private nomsDeConteneur(b: Boite): string[] | undefined {
    const cle = this.cleConteneursActifs();
    let table = this.conteneursParCle.get(cle);
    if (!table) this.conteneursParCle.set(cle, (table = new WeakMap()));
    const lus = table.get(b);
    if (lus !== undefined) return lus ?? undefined;
    const regles = this.listerReglesDeConteneur();
    let type = '', noms: string[] = [];
    if (regles.length) for (const r of [...regles].sort((x, y) => x.specificite - y.specificite || x.rang - y.rang)) {
      if (!this.vaut(r.condition) || !this.correspond(r.selecteur, b, DEDANS)) continue;
      const mots = (v: string) => v.split(/\s+/).filter((x) => x && x !== 'none');
      for (const [p, v] of r.declarations) {
        if (p === 'container') { const [n, t] = v.split('/').map((x) => x.trim()); noms = mots(n ?? ''); type = t ?? ''; }
        else if (p === 'container-type') type = v;
        else if (p === 'container-name') noms = mots(v);
      }
    }
    const siens = /\b(inline-size|size)\b/.test(type) ? noms : null;
    table.set(b, siens);
    return siens ?? undefined;
  }
  /** Tous les noms sous lesquels cet élément peut devenir un conteneur mesuré dans au moins une variante de cet appareil. */
  private nomsDeConteneurPossibles(b: Boite): string[] | undefined {
    if (!this.aConteneursVariables()) return this.nomsDeConteneur(b);
    const mots = (v: string) => v.split(/\s+/).filter((x) => x && x !== 'none');
    const noms = new Set<string>();
    let mesurable = false;
    for (const r of this.listerReglesDeConteneur()) {
      const c = r.condition;
      if (c.jamais || (c.os !== undefined && c.os !== this.courant.os) || (c.souris !== undefined && c.souris !== avecSouris(this.courant.os))) continue;
      if (!this.correspond(r.selecteur, b, DEDANS)) continue;
      for (const [p, v] of r.declarations) {
        if (p === 'container') { const [n, t] = v.split('/').map((x) => x.trim()); mots(n ?? '').forEach((m) => noms.add(m)); if (/\b(inline-size|size)\b/.test(t ?? '')) mesurable = true; }
        else if (p === 'container-type' && /\b(inline-size|size)\b/.test(v)) mesurable = true;
        else if (p === 'container-name') mots(v).forEach((m) => noms.add(m));
      }
    }
    return mesurable ? [...noms] : undefined;
  }
  private readonly conteneursParCle = new Map<string, WeakMap<Boite, string[] | null>>();
  private conteneursVariables?: boolean;
  private reglesDeConteneur?: Regle[];
  /** Le bloc mesuré le plus proche autour de l'élément porte cette marque. */
  private dansLeConteneur(b: Boite, marque: string): boolean {
    const nom = marque.split('|')[1]!;
    for (let p = b.parent; p; p = p.parent) { const noms = this.nomsDeConteneur(p); if (noms && (nom === '' || noms.includes(nom))) return p.classes.has(marque); }
    return false;
  }

  /** Les états qu'une règle peut lire sur cet élément. */
  private etatsDe(b: Boite, n: NoeudVue): ClassesSi[] {
    const { toutes } = this.classesVisees();
    const etats: ClassesSi[] = [];
    const noms = this.nomsDeConteneurPossibles(b);
    if (noms) for (const marque of toutes) {
      const [debut, nom, limite] = marque.split('|');
      if (`${debut}|` === CONTENEUR && (nom === '' || noms.includes(nom!))) etats.push({ boite: b, classes: [marque], si: { type: 'etatVue', numero: this.numeroDEtat(n), etat: 'largeur', limite } as unknown as Test });
    }
    for (const [classe, etat] of [[APPUI, 'appui'], [SURVOL, 'survol'], [FOCUS, 'focus'], [VISIBLE, 'focusVisible'], [DEDANS_FOCUS, 'focusDedans']] as const) {
      if (toutes.has(classe) && this.reglesNommant(classe).some((r) => this.litEtat(r, classe, b, true) || this.litEtat(r, classe, b, false))) etats.push({ boite: b, classes: [classe], si: { type: 'etatVue', numero: this.numeroDEtat(n), etat } as unknown as Test });
    }
    if (n.type === 'element') {
      if (n.desactive && n.desactive !== true && toutes.has(BLOQUE)) etats.push({ boite: b, classes: [BLOQUE], si: n.desactive });
      if (n.enfonce && n.enfonce !== true && toutes.has(n.ouvrant ? OUVERT : ENFONCE)) etats.push({ boite: b, classes: [n.ouvrant ? OUVERT : ENFONCE], si: n.enfonce });
      // « textarea:placeholder-shown » : la saisie est vide ; « input:checked » : la case est cochée.
      if (n.genre === 'champ') {
        if (toutes.has(INVALIDE) && (n.saisie?.obligatoire || ['email', 'adresseWeb', 'date', 'heure', 'nombre'].includes(n.saisie?.sorte ?? ''))) {
          const si: Test = { gauche: { type: 'champ', id: n.id }, operateur: 'vide' };
          this.invalides.set(si, n);
          etats.push({ boite: b, classes: [INVALIDE], si });
        }
        const sorte = n.saisie?.sorte ?? 'texte', gauche: Valeur = { type: 'champ', id: n.id };
        if (sorte === 'case') { if (toutes.has(COCHE)) etats.push({ boite: b, classes: [COCHE], si: { gauche, operateur: 'vrai' } }); }
        else if (toutes.has(VIDE) && !['choix', 'liste', 'nombre', 'date', 'heure', 'fichier'].includes(sorte)) etats.push({ boite: b, classes: [VIDE], si: { gauche, operateur: 'vide' } });
      }
    }
    return etats;
  }

  /** Les règles qui nomment cette classe, quelle que soit sa place. */
  private reglesNommant(classe: string): Regle[] {
    let lues = this.nommantes.get(classe);
    if (!lues || lues.sur !== this.regles.length) this.nommantes.set(classe, (lues = { sur: this.regles.length, regles: this.regles.filter((r) => this.classesDeRegle(r).has(classe)) }));
    return lues.regles;
  }
  private readonly nommantes = new Map<string, { sur: number; regles: Regle[] }>();

  /**
   * Vrai si une partie de cette règle lit cet état, et convient à cet élément dans cet état ou hors de lui. L'élément visé se lit
   * dans la fin du sélecteur, un parent dans ce qui la précède : « :focus-visible » seul ne dit rien des parents.
   */
  private litEtat(r: Regle, classe: string, b: Boite, vise: boolean): boolean {
    if (!this.classesDeRegle(r).has(classe)) return false;
    if (classe.startsWith(CONTENEUR)) return !vise;
    const nomme = (c: Compose): boolean => c.classes.includes(classe) || c.non.some(nomme) || (c.ou?.some(nomme) ?? false);
    return (vise ? r.selecteur.parties.slice(-1) : r.selecteur.parties.slice(0, -1)).some((p) => {
      if (!nomme(p)) return false;
      if (this.convient(p, b, DEDANS)) return true;
      const ajoutees = [APPUI, VISIBLE, DEDANS_FOCUS, SURVOL, FOCUS, BLOQUE, ENFONCE, OUVERT, DESCEND, REMONTE].filter((c) => !b.classes.has(c));
      ajoutees.forEach((c) => b.classes.add(c));
      try { return this.convient(p, b, DEDANS); } finally { ajoutees.forEach((c) => b.classes.delete(c)); }
    });
  }

  private readonly numerosDEtat = new Map<NoeudVue, number>();
  private numeroDEtat(n: NoeudVue): number {
    if (!this.numerosDEtat.has(n)) this.numerosDEtat.set(n, this.numerosDEtat.size + 1);
    return this.numerosDEtat.get(n)!;
  }
  /** Les états qui changent un des styles de chaque cas : la vue les suit, elle seule. */
  private noterEtats(resolution: ResolutionPage, conds: ClassesSi[], listes: string[][]): void {
    conds.forEach((c, i) => {
      const lu = enEtat(c.si);
      if (lu?.etat === 'focusVisible' || lu?.etat === 'focusDedans') this.focusDistinct = true;
      if (lu?.etat === 'appui' && listes.some(l => l.some((code, k) => l[k ^ (1 << i)] !== undefined && l[k ^ (1 << i)] !== code))) this.appuis.set(c.boite.noeud!, lu.numero);
      if (lu && !deLaPage(lu) && listes.some((l) => l.some((code, k) => l[k ^ (1 << i)] !== undefined && l[k ^ (1 << i)] !== code))) (lu.etat === 'largeur' ? resolution.largeurs : resolution.etats).set(c.boite.noeud!, lu.numero);
    });
  }

  /** La porteuse de la marque d'une branche (condition, côté), pour le calcul en cours ; sans clé texte. */
  private porteuseDe(condition: object, cote: number): Boite | undefined { return this.porteusesParCondition.get(condition)?.[cote]; }
  private porteusesParCondition = new WeakMap<object, (Boite | undefined)[]>();
  /** La condition de style de chaque porteuse de marque, pour le calcul en cours. */
  private presenceSi = new Map<Boite, ClassesSi>();
  /** Les porteuses suivies pour l'élément en cours : la présence de leurs branches se lit dans chaque cas. */
  private suivies = new Set<Boite>();
  /** Les marques de présence des branches, par condition et par côté (0 : « si », 1 : « sinon »). */
  private readonly presences = new Map<string, Boite>();
  private readonly numeros = new WeakMap<object, number>();
  private numeroDe(o: object): number {
    let n = this.numeros.get(o);
    if (n === undefined) this.numeros.set(o, (n = ++this.compteurNumeros));
    return n;
  }
  private compteurNumeros = 0;

  /**
   * Les porteuses des marques de présence utiles à b : pour chaque règle à « :has(…) » qui peut le viser, les branches des
   * éléments qui répondent au « :has », sous un ancêtre de b qui en est le sujet. Les autres branches de la page ne changent
   * rien pour lui : les compter multipliait les cas (seize par élément) et la compilation ne finissait plus.
   */
  private presencesUtiles(b: Boite, cles: string[]): Set<Boite> {
    const utiles = new Set<Boite>();
    const ancetres: Boite[] = [];
    for (let p: Boite | undefined = b; p; p = p.parent) ancetres.push(p);
    for (const cle of cles) {
      for (const { r, has, places } of this.reglesDePresence(cle)) {
        // Le dernier composé vise l'élément lui-même, si le reste du sélecteur lui convient (« .mesures p:last-child » : un p
        // dans .mesures) ; les autres composés visent ses ancêtres.
        const dernierIndice = r.selecteur.parties.length - 1;
        const candidats = (i: number, sans: Compose) => {
          if (i !== dernierIndice) return ancetres.slice(1);
          const reste: Selecteur = { ...r.selecteur, parties: [...r.selecteur.parties.slice(0, -1), sans] };
          return this.correspond(reste, b, DEDANS) ? [b] : [];
        };
        for (const [i, compose, sansHas] of has) {
          for (const sujet of candidats(i, sansHas)) {
            if (!this.convient(sansHas, sujet, DEDANS)) continue;
            for (const p of this.marquesSous(sujet, compose)) utiles.add(p);
          }
        }
        // « :first-child », « :last-child », « :only-child » : les frères sous une condition, avant ou après l'élément visé.
        for (const [i, compose, sansPlace] of places) {
          for (const vise of candidats(i, sansPlace)) {
            const freres = vise.parent?.enfants;
            if (!freres || !this.convient(sansPlace, vise, DEDANS)) continue;
            const i = freres.indexOf(vise);
            // Un frère toujours là (sans condition à lui) décide seul : les frères conditionnels de ce côté ne changent rien.
            const certain = (f: Boite) => !f.boucle && !this.exclus(f, vise) && f.branches.every(([c]) => vise.branches.some(([d]) => d === c));
            const avant = freres.slice(0, i), apres = freres.slice(i + 1);
            // Un « si » et son « sinon » qui ont chacun un frère de ce côté : l'un des deux est toujours là.
            const paireComplete = (liste: Boite[]) => {
              const vus = new Map<object, Set<number>>();
              for (const f of liste) {
                if (f.boucle || this.exclus(f, vise)) continue;
                const propres = f.branches.filter(([c]) => !vise.branches.some(([d]) => d === c));
                if (propres.length !== 1) continue;
                const [c, k] = propres[0]!;
                const cotes = vus.get(c) ?? new Set<number>();
                cotes.add(k);
                vus.set(c, cotes);
                if (cotes.size === 2) return true;
              }
              return false;
            };
            // Des conditions l'une dans l'autre : une seule question, « est-il suivi (ou précédé) d'un frère montré ? », au lieu d'une par branche.
            const seules = [...(compose.premier || compose.seul ? [false] : []), ...(compose.dernier || compose.seul ? [true] : [])].map((cote) => this.marqueDeCote(vise, cote));
            if (seules.every((m) => m !== undefined)) { for (const m of seules) if (m) utiles.add(m); continue; }
            const cote = (liste: Boite[]) => (liste.some(certain) || paireComplete(liste) ? [] : liste);
            const autour = [...(compose.premier || compose.seul ? cote(avant) : []), ...(compose.dernier || compose.seul ? cote(apres) : [])];
            for (const f of autour) {
              for (const [condition, cote] of f.branches) {
                if (vise.branches.some(([d]) => d === condition)) continue;
                const porteuse = this.porteuseDe(condition, cote);
                if (porteuse) utiles.add(porteuse);
              }
            }
          }
        }
      }
    }
    return utiles;
  }

  /** Les règles de cette fin de sélecteur à « :has(…) », « :first-child », « :last-child » ou « :only-child », et chaque composé sans cette partie. */
  private reglesDePresence(cle: string): { r: Regle; has: [number, Compose, Compose][]; places: [number, Compose, Compose][] }[] {
    let lues = this.dePresence.get(cle);
    if (!lues || lues.sur !== this.regles.length) {
      const regles = (this.parFin.get(cle) ?? []).flatMap((r) => {
        const composes = [...r.selecteur.parties.entries()];
        const has = composes.filter(([, c]) => hasDe(c).length).map(([i, c]): [number, Compose, Compose] => [i, c, { ...c, a: [], non: c.non.filter((x) => !hasDe(x).length), ...(c.ou?.some((x) => hasDe(x).length) ? { ou: undefined } : {}) }]);
        const places = composes.filter(([, c]) => c.premier || c.dernier || c.seul).map(([i, c]): [number, Compose, Compose] => [i, c, { ...c, premier: false, dernier: false, seul: false, a: [] }]);
        return has.length || places.length ? [{ r, has, places }] : [];
      });
      this.dePresence.set(cle, (lues = { sur: this.regles.length, regles }));
    }
    return lues.regles;
  }
  private readonly dePresence = new Map<string, { sur: number; regles: { r: Regle; has: [number, Compose, Compose][]; places: [number, Compose, Compose][] }[] }>();

  /**
   * Un frère est-il montré avant (ou après) cette boîte ? Vrai ou faux quand rien n'en décide, sinon la condition exacte, tirée des
   * « si … sinon » l'un dans l'autre. Une boucle peut être vide : elle ne compte pas.
   */
  private montreDeCote(b: Boite, apres: boolean): { test: Test | boolean; conditions: Set<object> } {
    const freres = b.parent?.enfants ?? [], i = this.rangParmi(b), conditions = new Set<object>();
    const ou = (x: Test | boolean, y: Test | boolean): Test | boolean => (x === true || y === true ? true : x === false ? y : y === false ? x : { operateur: 'ou', gauche: x, droite: y });
    const montre = (chemins: [object, number][][]): Test | boolean => {
      if (chemins.some((c) => c.length === 0)) return true;
      let total: Test | boolean = false;
      for (const condition of new Set(chemins.map((c) => c[0]![0]))) {
        conditions.add(condition);
        const test = (condition as { test: Test }).test;
        const cote = (k: number) => montre(chemins.filter((c) => c[0]![0] === condition && c[0]![1] === k).map((c) => c.slice(1)));
        const si = cote(0), sinon = cote(1);
        const alors = si === false ? false : si === true ? test : { operateur: 'et' as const, gauche: test, droite: si };
        // « c, ou bien (pas c, et x) » se dit « c ou x ».
        const autrement = sinon === false ? false : sinon === true ? nier(test) : si === true ? sinon : { operateur: 'et' as const, gauche: nier(test), droite: sinon };
        total = ou(total, si === true && sinon === true ? true : sinon === true && typeof si === 'object' ? { operateur: 'ou', gauche: nier(test), droite: si } : ou(alors, autrement));
      }
      return total;
    };
    const chemins = (apres ? freres.slice(i + 1) : freres.slice(0, Math.max(0, i))).filter((f) => !f.boucle && !this.exclus(f, b)).map((f) => f.branches.filter(([c]) => !b.branches.some(([d]) => d === c)));
    return { test: montre(chemins), conditions };
  }

  /**
   * La marque unique de ce côté, quand plus de deux conditions en décident : « null » si rien n'est à suivre, « undefined » si les
   * marques des branches suffisent, ou si leurs conditions ne se lisent pas au même endroit.
   */
  private marqueDeCote(b: Boite, apres: boolean): Boite | null | undefined {
    let gardees = this.marquesDeCote.get(b);
    if (!gardees) this.marquesDeCote.set(b, (gardees = new Map()));
    if (gardees.has(apres)) return gardees.get(apres);
    const { test, conditions } = this.montreDeCote(b, apres);
    let marque: Boite | null | undefined;
    if (conditions.size > 2) {
      const [premiere] = conditions;
      const ici = [this.porteeDesConditions.get(premiere!), this.boucleDesConditions.get(premiere!)];
      if ([...conditions].every((c) => this.porteeDesConditions.get(c) === ici[0] && this.boucleDesConditions.get(c) === ici[1])) {
        if (typeof test === 'boolean') marque = null;
        else {
          marque = { tag: '§', classes: new Set(), parent: this.boiteDesConditions.get(premiere!) ?? b, enfants: [], branches: [], ...(ici[1] ? { boucle: ici[1] } : {}), ...(ici[0] ? { portee: ici[0] } : {}), instance: this.instanceDesConditions.get(premiere!) ?? null };
          this.presenceSi.set(marque, { boite: marque, classes: [MARQUE_PRESENCE], si: test });
        }
      }
    }
    gardees.set(apres, marque);
    return marque;
  }
  private marquesDeCote = new WeakMap<Boite, Map<boolean, Boite | null | undefined>>();

  /** Sous ce sujet, les porteuses des branches qui mènent à un élément répondant au « :has » de ce composé (gardées par calcul). */
  private marquesSous(sujet: Boite, compose: Compose): Set<Boite> {
    let parCompose = this.marquesParSujet.get(sujet);
    if (!parCompose) this.marquesParSujet.set(sujet, (parCompose = new Map()));
    const deja = parCompose.get(compose);
    if (deja) return deja;
    const trouvees = new Set<Boite>();
    const chercher = (ici: Boite, c: Compose, direct: boolean) => {
      for (const e of ici.enfants) {
        if (this.convient(c, e, DEDANS)) {
          for (let p: Boite | undefined = e; p && p !== sujet; p = p.parent) {
            for (const [condition, cote] of p.branches) {
              const porteuse = this.porteuseDe(condition, cote);
              if (porteuse) trouvees.add(porteuse);
            }
          }
        }
        if (!direct) chercher(e, c, false);
      }
    };
    for (const choix of hasDe(compose)) for (const { c, direct, suivant } of choix) {
      if (!suivant) { chercher(sujet, c, direct); continue; }
      // « :has(+ x) » : les frères qui peuvent venir juste après, jusqu'au premier toujours là.
      const freres = sujet.parent?.enfants ?? [];
      for (const f of freres.slice(this.rangParmi(sujet) + 1)) {
        const propres = f.branches.filter(([condition]) => !sujet.branches.some(([d]) => d === condition));
        for (const [condition, cote] of propres) { const porteuse = this.porteuseDe(condition, cote); if (porteuse) trouvees.add(porteuse); }
        if (propres.length === 0 && !f.boucle) break;
      }
    }
    parCompose.set(compose, trouvees);
    return trouvees;
  }
  private marquesParSujet = new WeakMap<Boite, Map<Compose, Set<Boite>>>();

  /** Vrai si la boîte est montrée dans le cas en cours : chaque branche qui la porte a sa marque (sans marque, elle compte). */
  private presente(b: Boite): boolean {
    return b.branches.every(([condition, cote]) => {
      const porteuse = this.porteuseDe(condition, cote);
      return !porteuse || porteuse.classes.has(MARQUE_PRESENCE);
    });
  }

  /** Les règles d'une fin de sélecteur qui nomment une classe que la page ajoute ou retire, avec ces classes. */
  private reglesMobiles(toutes: ConditionsRangees, mobiles: ReadonlySet<string>, cle: string): [Regle, string[]][] {
    let parFin = this.mobilesParFin.get(toutes);
    if (!parFin) this.mobilesParFin.set(toutes, (parFin = new Map()));
    let lues = parFin.get(cle);
    if (!lues) parFin.set(cle, (lues = (this.parFin.get(cle) ?? []).flatMap((r): [Regle, string[]][] => { const l = [...this.classesDeRegle(r)].filter((cl) => mobiles.has(cl)); return l.length ? [[r, l]] : []; })));
    return lues;
  }
  private readonly mobilesParFin = new WeakMap<ConditionsRangees, Map<string, [Regle, string[]][]>>();

  /** Une règle de cette fin de sélecteur lit cet état sur cet élément : la réponse sert à tout ce que l'élément contient. */
  private lueSous(cle: string, classe: string, porteur: Boite, vise: boolean): boolean {
    let lues = this.etatsLus.get(porteur);
    if (!lues) this.etatsLus.set(porteur, (lues = new Map()));
    let parCle = lues.get(classe);
    if (!parCle) lues.set(classe, (parCle = [new Map(), new Map(), new Map(), new Map()]));
    const reponses = parCle[(this.courant.sombre ? 2 : 0) + (vise ? 1 : 0)]!;
    let lu = reponses.get(cle);
    if (lu === undefined) reponses.set(cle, (lu = (this.parFin.get(cle) ?? []).some((r) => this.litEtat(r, classe, porteur, vise))));
    return lu;
  }
  private readonly etatsLus = new WeakMap<Boite, Map<string, Map<string, boolean>[]>>();

  /**
   * Celles qui touchent cet élément : les siennes, celles de ses ancêtres, et celles qu'un « :has(…) » regarde ailleurs dans la même
   * vue. Seulement si une règle nomme une de leurs classes, et si leur condition se lit là où l'élément est écrit. Quatre au plus.
   */
  private classesSiPour(b: Boite, toutes: ConditionsRangees, duParent: Set<ClassesSi>): ClassesSi[] {
    const visees = this.classesVisees();
    // Les classes que nomment les règles qui peuvent viser cet élément (lui ou son ::before, ::after).
    const nommees = new Set<string>();
    // Les classes qu'il peut recevoir lui-même comptent aussi : « .sombre { … } » le vise quand « sombre » lui est ajoutée.
    const siennesClasses = (toutes.parBoite.get(b) ?? []).flatMap((c) => c.classes);
    const cles = ['*', b.tag, ...[...b.classes, ...siennesClasses].map((c) => `.${c}`)];
    // Seulement celles qui le viseraient dans un cas au moins : « .menu-replie .flottant a » ne dit rien d'un lien du pied de page.
    let mobiles = this.mobilesDe.get(toutes);
    if (!mobiles) this.mobilesDe.set(toutes, (mobiles = new Set([...toutes.parBoite.values()].flatMap((l) => l.flatMap((c) => c.classes)))));
    const avant = this.changeantes;
    this.changeantes = mobiles;
    try {
      for (const cle of cles) for (const [r, mobilesDeRegle] of this.reglesMobiles(toutes, mobiles, cle)) {
        const siennesDeRegle = mobilesDeRegle.filter((cl) => !nommees.has(cl));
        if (siennesDeRegle.length && this.correspond(this.sansCeQuiBouge(r), b, DEDANS)) for (const cl of siennesDeRegle) nommees.add(cl);
      }
    } finally { this.changeantes = avant; }
    const ancetres = new Set<Boite>();
    for (let p: Boite | undefined = b; p; p = p.parent) ancetres.add(p);
    const lisible = (c: ClassesSi) => this.vueDe(c.boite) === this.vueDe(b) || this.neLitQueDesPartagees(c.si);
    const siennes: ClassesSi[] = [], plusHaut: ClassesSi[] = [], ailleurs: ClassesSi[] = [];
    // Les marques de présence qui peuvent changer une règle à « :has(…) » visant cet élément, et elles seules.
    const utiles = this.presenceSi.size ? this.presencesUtiles(b, cles) : new Set<Boite>();
    // Les conditions de l'élément et de ses ancêtres, puis celles qu'un « :has(…) » peut lire ailleurs : aucune autre ne le change.
    const chemin = [...ancetres].reverse().flatMap((p) => toutes.parBoite.get(p) ?? []);
    const avecMarques = [...chemin, ...toutes.duHas.filter((c) => !ancetres.has(c.boite)), ...[...utiles].map((p) => this.presenceSi.get(p)!).filter(Boolean)];
    // Une marque dont la condition lit un « calcul » local déclaré plus loin ne se lit pas ici (Swift le refuserait).
    let localesIci: ReadonlySet<string> = new Set();
    for (let p: Boite | undefined = b; p; p = p.parent) if (p.locales) { localesIci = p.locales; break; }
    // Dans le « sinon », l'autre branche est cachée tant que l'élément est à l'écran : sa marque ne prend pas une des quatre places.
    const absentes = new Set<Boite>();
    for (const p of ancetres) for (const [condition, cote] of p.branches) this.porteusesParCondition.get(condition)?.forEach((m, i) => { if (m && i !== cote) absentes.add(m); });
    const nomsVus = (t: Test) => this.nomsVus(t);
    const lisibleIci = (c: ClassesSi) => nomsVus(c.si).every((n) => !this.nomsLocaux.has(n) || localesIci.has(n));
    for (const c of avecMarques) {
      const marque = c.classes.includes(MARQUE_PRESENCE);
      if (marque && (absentes.has(c.boite) || !lisibleIci(c))) continue;
      if (marque ? !utiles.has(c.boite) : !c.classes.some((cl) => visees.toutes.has(cl))) continue;
      if (!marque && !duParent.has(c) && !c.classes.some((cl) => nommees.has(cl))) continue;
      // Un champ d'un autre composant : sa saisie ne se lit pas d'ici. Il compte comme vide, ce qu'il est au départ.
      if (c.classes.includes(VIDE) && !lisible(c) && !(c.boite.noeud as { saisie?: { valeur?: unknown } } | undefined)?.saisie?.valeur) {
        let vide = this.videsDAilleurs.get(c);
        if (!vide) this.videsDAilleurs.set(c, (vide = { ...c, si: { type: 'etatVue', numero: -1, etat: 'toujours' } as unknown as Test }));
        this.noter(':placeholder-shown autour d’un composant', 'le champ est dans un autre composant, qui garde sa saisie pour lui : il compte comme vide');
        if (ancetres.has(c.boite)) plusHaut.unshift(vide); else ailleurs.push(vide);
        continue;
      }
      if (!this.lectureDe(b, c)) {
        this.noter(marque ? ':has(…) autour d’un composant' : 'avec style … si … autour d’un composant', 'la condition ne se lit ni dans le composant dessiné à part, ni là où il est appelé : il garde le style sans elle');
        continue;
      }
      // Un état ne compte que si une règle le lit sur l'élément qui le porte, et change celui-ci.
      const etat = enEtat(c.si);
      if (etat && !duParent.has(c) && !cles.some((cle) => this.lueSous(cle, c.classes[0]!, c.boite, c.boite === b))) continue;
      if (c.boite === b) siennes.push(c);
      else if (ancetres.has(c.boite)) plusHaut.unshift(c);
      else if (!etat && (marque || c.classes.some((cl) => visees.aHas.has(cl)))) {
        // Dans une boucle qui ne contient pas l'élément, une condition qui lit la ligne n'a pas de sens ici.
        let dansUneBoucle = false;
        const litLaLigne = nomsVus(c.si).some((n) => this.nomsDeBoucle.has(n)) || !lisibleIci(c);
        // Une marque lit la ligne de la boucle où sa condition est écrite : seulement pour un élément de cette ligne.
        const bouclesIci = new Set<object>();
        for (const p of ancetres) if (p.boucle) bouclesIci.add(p.boucle);
        for (let p: Boite | undefined = c.boite; p && !ancetres.has(p); p = p.parent) if (p.boucle && !(marque && bouclesIci.has(p.boucle))) dansUneBoucle = true;
        if (!dansUneBoucle || !litLaLigne) ailleurs.push(c);
      }
    }
    // Au-delà de six conditions, celles du programme d'abord, puis la largeur d'un bloc (la mise en page), puis le survol et le focus.
    const place = (c: ClassesSi): number => { const etat = enEtat(c.si); return !etat ? 0 : etat.etat === 'largeur' ? 1 : 2; };
    const lues = [...siennes, ...plusHaut, ...ailleurs].sort((x, y) => place(x) - place(y));
    // Six conditions libres au plus, davantage quand elles s'excluent (« mode est egal a "a" », « … a "b" ») ; le survol et le focus ne s'ajoutent que tant que les styles restent peu nombreux.
    const gardees: ClassesSi[] = [];
    for (const c of lues) if (gardees.length < 9 && !tropDeStyles([...gardees, c].map((x) => x.si), place(c) ? 16 : 64)) gardees.push(c);
    if (gardees.length < lues.length) this.noter('avec style … si …', 'trop de conditions de style touchent le même élément : au-delà de six, elles ne changent pas son style');
    return gardees;
  }

  private readonly nomsDesTests = new WeakMap<object, string[]>();
  private readonly videsDAilleurs = new WeakMap<ClassesSi, ClassesSi>();
  private readonly classesParRegle = new WeakMap<Regle, Set<string>>();
  /** Les classes qu'une condition pose quelque part dans la page. */
  private readonly mobilesDe = new WeakMap<ConditionsRangees, Set<string>>();
  /** Les classes que nomme une règle, à toutes ses places. */
  private classesDeRegle(r: Regle): Set<string> {
    let lu = this.classesParRegle.get(r);
    if (!lu) {
      const t = new Set<string>();
      const lire = (c: Compose) => { c.classes.forEach((cl) => t.add(cl)); c.conteneurs?.forEach((cl) => t.add(cl)); c.non.forEach(lire); c.ou?.forEach(lire); for (const choix of c.a) for (const { c: x } of choix) lire(x); };
      r.selecteur.parties.forEach(lire);
      this.classesParRegle.set(r, (lu = t));
    }
    return lu;
  }

  /** Les classes que nomment les règles, et celles nommées dans un « :has(…) ». */
  private classesVisees(): { toutes: Set<string>; aHas: Set<string>; idsHas: Set<string>; tagsHas: Set<string> } {
    if (this.visees) return this.visees;
    const toutes = new Set<string>(), aHas = new Set<string>(), idsHas = new Set<string>(), tagsHas = new Set<string>();
    const lire = (c: Compose, dansHas: boolean) => {
      for (const cl of c.classes) { toutes.add(cl); if (dansHas) aHas.add(cl); }
      c.conteneurs?.forEach((cl) => toutes.add(cl));
      if (dansHas && c.dataHumalis !== undefined) idsHas.add(c.dataHumalis);
      // « :has(p) » : une balise seule, sans classe qui la dise.
      if (dansHas && c.tag !== undefined && c.classes.length === 0 && c.dataHumalis === undefined) tagsHas.add(c.tag);
      c.non.forEach((x) => lire(x, dansHas));
      c.ou?.forEach((x) => lire(x, dansHas));
      for (const choix of c.a) for (const { c: x } of choix) lire(x, true);
    };
    for (const r of this.regles) r.selecteur.parties.forEach((c) => lire(c, false));
    this.visees = { toutes, aHas, idsHas, tagsHas };
    return this.visees;
  }

  /** Vrai si la condition ne lit que des variables partagées : elle vaut alors dans toutes les vues. */
  private neLitQueDesPartagees(si: Test): boolean {
    let lu = this.partageesSeules.get(si);
    if (lu === undefined) this.partageesSeules.set(si, (lu = this.neLitQueDesPartageesEntier(si)));
    return lu;
  }
  private readonly partageesSeules = new WeakMap<Test, boolean>();
  private neLitQueDesPartageesEntier(si: Test): boolean {
    const json = JSON.stringify(si);
    const noms = [...json.matchAll(/"type":"variable","nom":"([^"]+)"/g), ...json.matchAll(/"variable":"([^"]+)"/g)].map((m) => m[1]!);
    return noms.length > 0 && noms.every((nom) => this.partagees.has(nom)) && !/"type":"(champ|parametre|element)"/.test(json);
  }

  private construire(noeuds: NoeudVue[], parent: Boite, boucle: object | undefined, branches: [object, number][]): void {
    // Un « calcul » local vaut pour la suite de son bloc seulement.
    const avant = this.localesVues;
    try {
      this.construireSuite(noeuds, parent, boucle, branches);
    } finally {
      this.localesVues = avant;
    }
  }
  /** La boîte où chaque condition de la vue est écrite. */
  private boiteDesConditions = new WeakMap<object, Boite>();
  /** La boucle (« pour chaque … ») où chaque condition est écrite : elle lit sa ligne. */
  private boucleDesConditions = new WeakMap<object, object>();
  /** La portée où chaque condition est écrite : dans un composant à vue propre, elle ne se lit pas depuis la page. */
  private porteeDesConditions = new WeakMap<object, Vue>();
  private instanceDesConditions = new WeakMap<object, AppelDeComposant>();
  private instanceCourante: AppelDeComposant | undefined;

  /** L'appel de composant qui donne ce nom à cet endroit ; rien : la page, ou une variable partagée. */
  private origineDuNom(b: Boite, nom: string): AppelDeComposant | undefined {
    let p: Boite | undefined = b;
    while (p && p.instance === undefined) p = p.parent;
    return this.origineDepuis(p?.instance ?? undefined, nom);
  }
  private origineDepuis(depart: AppelDeComposant | undefined, nom: string): AppelDeComposant | undefined {
    let appel = depart;
    while (appel && (!appel.noms.has(nom) || appel.passent.has(nom))) appel = appel.dans;
    return appel;
  }

  /** La vue où un élément est écrit. */
  private vueDe(b: Boite): Vue | undefined { for (let p: Boite | undefined = b; p; p = p.parent) if (p.portee) return p.portee; return undefined; }
  /**
   * Où se lit cette condition pour cet élément : dans sa propre vue, ou là où son composant est appelé, qui la lui donne. Rien si
   * aucun des deux ne la voit : un état suivi par une autre vue, la saisie d'un autre composant, un nom qui y désigne autre chose.
   */
  private lectureDe(b: Boite, c: ClassesSi): 'ici' | 'appel' | undefined {
    const etat = enEtat(c.si), noms = this.nomsVus(c.si), ici = this.vueDe(b), sienne = this.vueDe(c.boite);
    if (etat && deLaPage(etat)) return 'ici';
    if ((sienne === ici || this.neLitQueDesPartagees(c.si)) && noms.every((n) => this.origineDuNom(c.boite, n) === this.origineDuNom(b, n))) return 'ici';
    // La largeur d'un bloc se donne à un composant, comme une classe ; un survol, non.
    if ((etat && etat.etat !== 'largeur') || !sienne) return undefined;
    let appel = ici;
    while (appel?.dans && appel.dans !== sienne) appel = appel.dans;
    return appel?.dans && noms.every((n) => this.origineDuNom(c.boite, n) === this.origineDepuis(appel.instance, n)) ? 'appel' : undefined;
  }
  /** Les conditions d'un élément, telles que sa vue les lit. */
  private conditionsLues(b: Boite, conds: ClassesSi[]): Test[] {
    return conds.map((c) => {
      if (this.lectureDe(b, c) !== 'appel') return c.si;
      let lue = this.duParent.get(c.si);
      if (!lue) {
        const appel = this.vueDe(c.boite)?.appel;
        this.duParent.set(c.si, (lue = { type: 'duParent', cle: `${appel ? this.numeroDe(appel) : 0} ${JSON.stringify(c.si)}`, si: c.si, ...(appel ? { appel } : {}) }));
      }
      return lue as unknown as Test;
    });
  }
  private readonly duParent = new WeakMap<Test, ConditionDuParent>();
  /** La vue où chaque élément est écrit. */
  private readonly vuesDesNoeuds = new WeakMap<NoeudVue, Vue>();
  /** Les conditions que la page donne à un composant appelé : celles qu'il lit, et celles que lisent les composants qu'il montre. */
  conditionsDonnees(resolution: ResolutionPage, appel: AppelDeVue): ConditionDuParent[] {
    let lues = this.donnees.get(resolution);
    if (!lues) {
      this.donnees.set(resolution, (lues = new Map()));
      for (const [noeud, entree] of [...resolution.toutes(), ...resolution.toutesLesIcones()]) {
        for (const si of entree.selon?.si ?? []) {
          const c = conditionDuParent(si);
          for (let v = this.vuesDesNoeuds.get(noeud); c && v?.appel && v.appel !== c.appel; v = v.dans) lues.set(v.appel, (lues.get(v.appel) ?? new Map<string, ConditionDuParent>()).set(c.cle, c));
        }
      }
    }
    return [...(lues.get(appel)?.values() ?? [])];
  }
  private readonly donnees = new WeakMap<ResolutionPage, Map<AppelDeVue, Map<string, ConditionDuParent>>>();

  /** Les noms qu'une condition lit. */
  private nomsVus(t: Test): string[] {
    const nomsDe = (x: unknown, noms: string[] = []): string[] => {
      if (Array.isArray(x)) x.forEach((y) => nomsDe(y, noms));
      else if (x && typeof x === 'object') {
        const o = x as { type?: unknown; nom?: unknown; variable?: unknown };
        if (o.type === 'variable' && typeof o.nom === 'string') noms.push(o.nom);
        if (typeof o.variable === 'string') noms.push(o.variable);
        Object.values(x).forEach((y) => nomsDe(y, noms));
      }
      return noms;
    };
    let lus = this.nomsDesTests.get(t);
    if (!lus) this.nomsDesTests.set(t, (lus = nomsDe(t)));
    return lus;
  }
  /** Les « calcul » locaux visibles à l'endroit en cours de la vue, et tous ceux de la page. */
  private localesVues: ReadonlySet<string> = new Set();
  private readonly nomsLocaux = new Set<string>();
  /** Les noms que les boucles donnent à leur ligne : une condition qui en lit un ne se comprend que dans sa boucle. */
  private readonly nomsDeBoucle = new Set<string>();

  private construireSuite(noeuds: NoeudVue[], parent: Boite, boucle: object | undefined, branches: [object, number][]): void {
    for (const n of noeuds) {
      // Le bouton d'un bloc cliquable : c'est le bloc qui reçoit le toucher.
      if (n.type === 'element' && n.reglages?.couvre) continue;
      if (n.type === 'locale') {
        this.localesVues = new Set([...this.localesVues, n.nom]);
        this.nomsLocaux.add(n.nom);
      }
      switch (n.type) {
        case 'bloc': {
          // « sur ios : », « sur macos : » : seul celui de l'appareil en cours compte.
          if (n.plateforme === 'ios' || n.plateforme === 'macos' || n.plateforme === 'windows' || n.plateforme === 'android') {
            if (n.plateforme === this.courant.os) this.construire(n.corps, parent, boucle, branches);
            break;
          }
          if (n.natif && n.natif.genre === 'recherche') { this.ajouter(n, parent, boucle, branches); break; }
          const b = this.ajouter(n, parent, boucle, branches);
          this.construire(n.corps, b, undefined, []);
          break;
        }
        case 'formulaire': {
          // Un formulaire « en reglages » reste celui du système ; sinon, le <form> du site.
          if (n.reglages) { this.construire(n.corps, parent, boucle, branches); break; }
          const f = this.ajouter(n, parent, boucle, branches);
          this.construire(n.corps, f, undefined, []);
          break;
        }
        case 'condition':
          // Là où la condition est écrite : sa portée et ses boucles sont celles de cette boîte, même si sa branche
          // appelle un composant à vue propre.
          this.boiteDesConditions.set(n, parent);
          if (boucle) this.boucleDesConditions.set(n, boucle);
          if (this.porteeCourante) this.porteeDesConditions.set(n, this.porteeCourante);
          if (this.instanceCourante) this.instanceDesConditions.set(n, this.instanceCourante);
          this.construire(n.alors, parent, boucle, [...branches, [n, 0]]);
          this.construire(n.sinon, parent, boucle, [...branches, [n, 1]]);
          break;
        case 'repetition':
          this.nomsDeBoucle.add(n.variable);
          if (n.rang) this.nomsDeBoucle.add(n.rang);
          this.construire(n.corps, parent, n, branches);
          break;
        case 'composant': {
          // Comme sur le site : le contenu du composant à sa place, sans boîte autour.
          const composant = this.composants.get(n.nom);
          if (composant && this.profondeurComposants < 8) {
            this.profondeurComposants++;
            // Un composant qui garde des données a sa vue à part : les conditions de la page n'y sont pas lisibles.
            const avant = this.porteeCourante;
            const appelAvant = this.instanceCourante;
            if (!composantDessinable(composant)) this.porteeCourante = { appel: n, dans: avant, ...(appelAvant ? { instance: appelAvant } : {}) };
            const noms = composant.parametres.map((x) => x.nom);
            const passent = noms.filter((nom) => n.proprietes.some((p) => p.nom === nom && p.valeur.type === 'variable' && p.valeur.nom === nom));
            this.instanceCourante = { noms: new Set(noms), passent: new Set(passent), ...(appelAvant ? { dans: appelAvant } : {}) };
            // Comme sur le site : un composant compte ses propres titres, et la page les siens.
            const titreAvant = this.titreVu;
            this.titreVu = false;
            this.construire(contenuDeLAppel(n, composant), parent, boucle, branches);
            this.titreVu = titreAvant;
            this.instanceCourante = appelAvant;
            this.porteeCourante = avant;
            this.profondeurComposants--;
          } else this.ajouter(n, parent, boucle, branches);
          break;
        }
        case 'element': case 'widget': {
          const w = this.ajouter(n, parent, boucle, branches);
          // « avec mise en forme » : <div class="humalis-mise-en-forme"><pre><code>…, une ligne « + », une ligne « - », et un mot de code.
          if (n.type === 'element' && n.miseEnForme) {
            const partie = (tag: string, classes: string[], dans: Boite, cle: string): Boite => { const b: Boite = { partieDe: { noeud: n, cle }, tag, classes: new Set(classes), parent: dans, enfants: [], branches: [] }; dans.enfants.push(b); return b; };
            const corps = partie('div', ['humalis-mise-en-forme', ...(n.classes ?? [])], w, 'mef'), code = partie('code', [], partie('pre', [], corps, 'mef-pre'), 'mef-code');
            partie('span', ['humalis-mef-ajoute'], code, 'mef-ajoute');
            partie('span', ['humalis-mef-retire'], code, 'mef-retire');
            partie('code', ['humalis-code-ligne'], partie('p', [], corps, 'mef-p'), 'mef-mot');
          }
          // « {accent "…"} » et « `code` » : le <span> et le <code> du site, dans la phrase.
          if (n.type === 'element' && aDesMarques(n)) for (const [cle, tag, classe] of [['accent', 'span', 'humalis-accent'], ['code', 'code', 'humalis-code-ligne']] as const) w.enfants.push({ partieDe: { noeud: n, cle }, tag, classes: new Set([classe]), parent: w, enfants: [], branches: [] });
          // Comme sur le site : <div class="humalis-compteur"><button>−</button><output>3</output><button>+</button></div>.
          if (n.type === 'widget' && n.genre === 'compteur') {
            for (const [cle, tag] of [['moins', 'button'], ['valeur', 'output'], ['plus', 'button']] as const) w.enfants.push({ partieDe: { noeud: n, cle }, tag, classes: new Set(), parent: w, enfants: [], branches: [] });
          }
          break;
        }
        case 'fenetre': {
          // Comme sur le site : <dialog class="humalis-fenetre"><div class="humalis-fenetre-contenu"><h2>…</h2><p>…</p>…<button>×</button>.
          const d = this.ajouter(n, parent, boucle, branches);
          const partie = (tag: string, classes: string[], dans: Boite, cle: string): Boite => {
            const b: Boite = { partieDe: { noeud: n, cle }, tag, classes: new Set(classes), parent: dans, enfants: [], branches: [] };
            dans.enfants.push(b);
            return b;
          };
          const contenu = partie('div', ['humalis-fenetre-contenu'], d, 'contenu');
          partie('h2', [], contenu, 'titre');
          if (n.description !== undefined) partie('p', [], contenu, 'description');
          this.construire(n.corps, contenu, undefined, []);
          partie('button', ['humalis-fenetre-fermer'], contenu, 'fermer');
          break;
        }
        case 'tableauDonnees': {
          // Comme sur le site : <div><table><thead><tr><th>…, <tbody><tr><td>…, la phrase d'état et « Voir plus ». Ses rangées et ses
          // colonnes viennent des données : aucune n'est sûrement la première ni la dernière.
          const cadre = this.ajouter(n, parent, boucle, branches);
          const partie = (tag: string, classes: string[], dans: Boite, cle: string, repetee = false): Boite => { const b: Boite = { partieDe: { noeud: n, cle }, tag, classes: new Set(classes), parent: dans, enfants: [], branches: [], ...(repetee ? { boucle: { cle } } : {}) }; dans.enfants.push(b); return b; };
          const table = partie('table', [], cadre, 'table');
          const tete = partie('tr', [], partie('thead', [], table, 'thead'), 'tete');
          partie('th', [], tete, 'titre', true); partie('th', ['humalis-nombre'], tete, 'titre-nombre', true);
          const rangee = partie('tr', [], partie('tbody', [], table, 'tbody'), 'rangee', true);
          partie('td', [], rangee, 'cellule', true); partie('td', ['humalis-nombre'], rangee, 'cellule-nombre', true);
          partie('p', ['humalis-tableau-etat'], cadre, 'etat');
          partie('button', [], cadre, 'bouton');
          break;
        }
        case 'graphique': {
          // Comme sur le site : <figure>, ses deux <svg> et leurs formes, la légende, et la table dépliable.
          const f = this.ajouter(n, parent, boucle, branches);
          const partie = (tag: string, classes: string[], dans: Boite, cle: string): Boite => {
            const b: Boite = { partieDe: { noeud: n, cle }, tag, classes: new Set(classes), parent: dans, enfants: [], branches: [] };
            dans.enfants.push(b);
            return b;
          };
          const couleurs = [...new Set([...n.series.map((s) => s.couleur).filter((c): c is string => !!c), ...PALETTE_GRAPHIQUE])];
          for (const [nom, cle] of [['large', 'l'], ['etroit', 'e']] as const) {
            const svg = partie('svg', [`humalis-graphique-${nom}`], f, nom);
            for (const { role, tag } of PARTIES_GRAPHIQUE) {
              if (role === 'aire' && !n.adoucie) continue;
              partie(tag, [`humalis-graphique-${role}`], svg, `${cle}:${role}`);
              // Le dégradé d'une courbe remplie : la couleur que « stop-color » lui donne.
              if (role === 'aire') for (const c of couleurs) partie('stop', ['humalis-graphique-fondu', `humalis-graphique-c-${c}`], svg, `${cle}:fondu:${c}`);
              if (['courbe', 'repere', 'barre', 'part'].includes(role)) for (const c of couleurs) partie(tag, [`humalis-graphique-${role}`, `humalis-graphique-c-${c}`], svg, `${cle}:${role}:${c}`);
            }
          }
          // La bulle de la valeur lue, et les boutons d'un dessin qui défile : dans la zone que le site pose autour de chaque dessin.
          partie('div', ['humalis-graphique-bulle'], f, 'bulle');
          partie('div', ['humalis-graphique-navigation'], f, 'navigation');
          if (n.series.length > 1) partie('li', [], partie('ul', [], partie('figcaption', ['humalis-graphique-legende'], f, 'legende-boite'), 'legende-liste'), 'legende');
          partie('p', ['humalis-graphique-vide'], f, 'vide');
          const details = partie('details', ['humalis-graphique-donnees'], f, 'donnees');
          partie('summary', [], details, 'resume');
          partie('td', [], partie('table', [], details, 'table-boite'), 'table');
          break;
        }
        default:
          break;
      }
    }
  }

  private ajouter(n: NoeudVue, parent: Boite, boucle: object | undefined, branches: [object, number][]): Boite {
    this.vuesDesNoeuds.set(n, this.porteeCourante);
    // « ios:carte », « macos:carte » : la classe ne vaut que sur son appareil.
    const classes = new Set<string>(((n as { classes?: string[] }).classes ?? []).flatMap((c) => {
      const lue = /^(ios|macos|windows|android):(.+)$/.exec(c);
      return !lue ? [c] : lue[1] === this.courant.os ? [lue[2]] : [];
    }));
    if (n.type === 'element') {
      if (n.desactive === true) classes.add(BLOQUE);
      if (n.enfonce) classes.add(n.ouvrant ? OUVRANT : BASCULE);
      if (n.enfonce === true) classes.add(ENFONCE);
    }
    let tag = 'div';
    if (n.type === 'bloc') {
      // Comme sur le site : le contenu d'un onglet est son panneau ; « .humalis-onglet » est le bouton.
      if (!n.balise) classes.add(n.genre === 'onglet' ? 'humalis-onglets-panneau' : `humalis-${n.genre}`);
      // « avec defilement interne » : le bloc défile seul, avec la règle que le site lui donne.
      if (defilementDe(n.options)) classes.add('humalis-defilement-interne');
      if (n.natif?.genre === 'recherche') tag = 'input';
      else tag = ({ section: 'section', entete: 'header', pied: 'footer', menu: 'nav' } as Record<string, string>)[n.genre] ?? 'div';
      if (n.balise) tag = n.balise;
    } else if (n.type === 'element') {
      // Comme sur le web, un élément ne porte que ses propres classes ; le <label> d'un champ porte humalis-champ.
      tag = { titre: 'h1', soustitre: 'h2', texte: 'p', bouton: 'button', lien: 'a', image: 'img', champ: 'input' }[n.genre] ?? 'div';
      // Comme sur le site : le premier titre de la page est un <h1>, les suivants des <h2> ; un soustitre suit son niveau.
      if (n.genre === 'titre') { tag = this.titreVu ? 'h2' : 'h1'; this.titreVu = true; }
      if (n.genre === 'soustitre') tag = `h${n.niveau ?? 2}`;
      if (n.balise) tag = n.balise;
    } else if (n.type === 'formulaire') {
      tag = 'form';
      classes.add('humalis-formulaire');
    } else if (n.type === 'fenetre') {
      tag = 'dialog';
      classes.add('humalis-fenetre');
    } else if (n.type === 'tableauDonnees') {
      classes.add('humalis-tableau-donnees');
    } else if (n.type === 'graphique') {
      tag = 'figure';
      classes.add('humalis-graphique');
    } else if (n.type === 'widget') {
      tag = n.genre === 'icone' ? 'svg' : n.genre === 'progression' && !n.reglages.pourcentage ? 'progress' : 'div';
      classes.add(`humalis-${n.genre}`);
    }
    // Un champ est écrit dans son <label>, comme sur le web : le libellé, puis la saisie.
    if (n.type === 'element' && n.genre === 'champ') {
      const sorte = n.saisie?.sorte ?? 'texte';
      if (sorte === 'choix') {
        const f: Boite = { noeud: n, tag: 'fieldset', classes: new Set([...classes].filter((c) => c !== 'humalis-champ').concat('humalis-choix')), parent, enfants: [], ...(boucle ? { boucle } : {}), branches, portee: this.porteeCourante, locales: this.localesVues, instance: this.instanceCourante ?? null };
        parent.enfants.push(f);
        return f;
      }
      const label: Boite = { champDe: n, tag: 'label', classes: new Set(sorte === 'case' ? ['humalis-case', ...(n.saisie?.interrupteur ? ['humalis-interrupteur'] : [])] : ['humalis-champ']), parent, enfants: [], ...(boucle ? { boucle } : {}), branches, locales: this.localesVues };
      parent.enfants.push(label);
      // Obligatoire : le libellé et son étoile sont dans un <span> (avant la saisie, après la case), comme sur le web.
      const libelle: Boite | undefined = n.saisie?.obligatoire ? { libelleDe: n, tag: 'span', classes: new Set(), parent: label, enfants: [], branches: [] } : undefined;
      if (libelle) libelle.enfants.push({ etoileDe: n, tag: 'span', classes: new Set(['humalis-obligatoire']), parent: libelle, enfants: [], branches: [] });
      const saisie: Boite = { noeud: n, tag: sorte === 'texteLong' || sorte === 'code' ? 'textarea' : sorte === 'liste' ? 'select' : 'input', classes: new Set([CHAMP, ...(n.saisie?.obligatoire ? [OBLIGATOIRE] : []), ...[...classes].filter((c) => c !== 'humalis-champ'), ...(TYPES_DE_SAISIE[sorte] ? [typeDeSaisie(TYPES_DE_SAISIE[sorte])] : [])]), parent: label, enfants: [], branches: [], portee: this.porteeCourante, locales: this.localesVues, instance: this.instanceCourante ?? null };
      if (libelle && sorte !== 'case') label.enfants.push(libelle);
      label.enfants.push(saisie);
      if (libelle && sorte === 'case') label.enfants.push(libelle);
      if (sorte === 'motDePasse' && (this.courant.os === 'windows' || this.courant.os === 'android')) label.enfants.push({ oeilDe: n, tag: 'button', classes: new Set(['humalis-mot-de-passe-oeil']), parent: label, enfants: [], branches: [] });
      return saisie;
    }
    // La barre latérale est l'en-tête du site : header.humalis-entete.humalis-barre-laterale.
    if (classes.has('humalis-barre-laterale')) { tag = 'header'; classes.add('humalis-entete'); }
    const b: Boite = { noeud: n, tag, classes, parent, enfants: [], ...(boucle ? { boucle } : {}), branches, portee: this.porteeCourante, locales: this.localesVues, instance: this.instanceCourante ?? null };
    parent.enfants.push(b);
    if (n.type === 'element' && n.reglages?.icone) b.enfants.push({ iconeDe: n, tag: 'svg', classes: new Set(n.reglages.seule ? ['humalis-icone', 'humalis-icone-seule'] : ['humalis-icone']), parent: b, enfants: [], branches: [] });
    if (n.type === 'widget' && n.genre === 'fichier') {
      const icone = typeof n.reglages.icone === 'string';
      b.enfants.push({ boutonFichierDe: n, tag: 'label', classes: new Set(icone ? ['humalis-fichier-bouton', 'humalis-fichier-icone'] : ['humalis-fichier-bouton']), parent: b, enfants: [], branches: [] });
    }
    return b;
  }

  private exclus(a: Boite, b: Boite): boolean {
    return a.branches.some(([c, i]) => b.branches.some(([d, j]) => c === d && i !== j));
  }

  /** Ce qui peut précéder cet élément parmi ses frères. */
  private precedents(b: Boite, rang: Rang): Boite[] {
    // L'arbre ne change plus une fois construit : les mêmes voisins à chaque règle, sauf pour la première ligne d'une boucle.
    const premier = Boolean(b.boucle && rang.premier), connus = (premier ? this.precedentsDuPremier : this.precedentsDe).get(b);
    if (connus) return connus;
    const lus = this.chercherPrecedents(b, rang);
    (premier ? this.precedentsDuPremier : this.precedentsDe).set(b, lus);
    return lus;
  }
  private readonly precedentsDe = new WeakMap<Boite, Boite[]>();
  private readonly precedentsDuPremier = new WeakMap<Boite, Boite[]>();

  private chercherPrecedents(b: Boite, rang: Rang): Boite[] {
    const freres = b.parent?.enfants ?? [];
    const i = this.rangParmi(b);
    const possibles: Boite[] = [];
    if (b.boucle && !rang.premier) possibles.push(...freres.filter((f) => f.boucle === b.boucle && !this.exclus(f, b)), ...freres.filter((f) => f.boucle === b.boucle && this.exclus(f, b)));
    if (possibles.length > 0) return possibles;
    for (let j = i - 1; j >= 0; j--) {
      const f = freres[j];
      if (b.boucle && f.boucle === b.boucle) continue;
      if (this.exclus(f, b)) continue;
      possibles.push(f);
      if (f.branches.length === 0 && !f.boucle) break;
    }
    return possibles;
  }

  /** La place de l'élément parmi ses frères ; une copie (« avec style … si ») garde celle de l'original. */
  private rangParmi(b: Boite): number {
    const freres = b.parent?.enfants ?? [];
    const i = freres.indexOf(b);
    return i >= 0 ? i : freres.findIndex((f) => f.noeud === b.noeud && f.champDe === b.champDe && f.iconeDe === b.iconeDe);
  }

  /**
   * Combien de frères, au moins et au plus, sont avant (ou après) cet élément. Une condition compte comme sa branche la plus
   * courte et sa plus longue (un « si … sinon » qui montre toujours un élément en compte un) ; une boucle, de zéro à l'infini.
   */
  private voisins(b: Boite, rang: Rang, apres: boolean, memeBalise = false, presence = false): [number, number] {
    // Gardé par boîte : le compte ne dépend que des frères, sauf quand une marque de présence suivie entre en jeu.
    // Avec des marques suivies (l'élément en cours a des branches à lire), rien n'est gardé ni relu.
    const gardable = !(presence && this.suivies.size);
    const cleMemo = `${+apres}${+memeBalise}${+presence}${+rang.premier}${+rang.dernier}`;
    let memo = this.voisinsMemo.get(b);
    const lu = gardable ? memo?.get(cleMemo) : undefined;
    if (lu) return lu;
    let suivi = false;
    const freres = b.parent?.enfants ?? [b];
    const i = this.rangParmi(b);
    let mini = 0, maxi = 0;
    const choix = new Map<object, [number, number]>();
    for (const f of apres ? freres.slice(i + 1) : freres.slice(0, Math.max(0, i))) {
      if (memeBalise && f.tag !== b.tag) continue;
      if (f.boucle) { if (f.boucle !== b.boucle || !(apres ? rang.dernier : rang.premier)) maxi = Infinity; continue; }
      if (this.exclus(f, b)) continue;
      const libre = f.branches.find(([c]) => !b.branches.some(([d]) => c === d));
      if (!libre) { mini++; maxi++; continue; }
      // Ses branches sont suivies pour cet élément : dans le cas en cours, le frère est là ou non.
      if (presence && this.suivies.size) {
        const propres = f.branches.filter(([c]) => !b.branches.some(([d]) => c === d));
        const porteuses = propres.map(([c, k]) => this.porteuseDe(c, k));
        if (porteuses.every((p) => p && this.suivies.has(p))) {
          suivi = true;
          if (porteuses.every((p) => p!.classes.has(MARQUE_PRESENCE))) { mini++; maxi++; }
          continue;
        }
      }
      const n = choix.get(libre[0]) ?? [0, 0];
      n[libre[1] === 0 ? 0 : 1]++;
      choix.set(libre[0], n);
    }
    // Une condition sans « sinon » peut ne rien montrer : son autre branche compte zéro.
    for (const [c, [x, y]] of choix) { const sansSinon = (c as { sinon?: unknown[] }).sinon?.length === 0; mini += sansSinon ? 0 : Math.min(x, y); maxi += Math.max(x, y); }
    if (b.boucle && !(apres ? rang.dernier : rang.premier)) { mini++; maxi = Infinity; }
    if (gardable && !suivi) {
      if (!memo) this.voisinsMemo.set(b, (memo = new Map()));
      memo.set(cleMemo, [mini, maxi]);
    }
    return [mini, maxi];
  }
  private voisinsMemo = new WeakMap<Boite, Map<string, [number, number]>>();

  private estPremier(b: Boite, rang: Rang): boolean { return this.estAuBout(b, rang, false); }
  private estDernier(b: Boite, rang: Rang): boolean { return this.estAuBout(b, rang, true); }
  private estAuBout(b: Boite, rang: Rang, apres: boolean): boolean {
    const marque = this.marqueDeCote(b, apres);
    if (marque === undefined || (marque && !this.suivies.has(marque))) return this.voisins(b, rang, apres, false, true)[0] === 0;
    if (b.boucle && !(apres ? rang.dernier : rang.premier)) return false;
    return marque ? !marque.classes.has(MARQUE_PRESENCE) : this.montreDeCote(b, apres).test === false;
  }

  /**
   * « :nth-child(3) » : une condition ou une boucle avant l'élément peut changer sa place. La règle vaut si toutes les places
   * possibles conviennent ; si cela dépend des données, elle est écartée, et le rapport le dit.
   */
  private aLaPlace(p: Place, b: Boite, rang: Rang): boolean {
    // Une ligne sur deux d'une liste : le nombre d'éléments écrits avant la liste dit si ses lignes paires tombent sur une place paire.
    if (rang.paire !== undefined && !rang.premier && !p.fin && Math.abs(p.a) === 2 && b.boucle && b.branches.length === 0 && (b.parent?.enfants ?? []).filter((f) => f.boucle === b.boucle).length === 1) {
      const [deja, auPlus] = this.voisins(b, { ...rang, premier: true }, false, p.memeBalise), ici = deja + (rang.paire ? 2 : 3);
      if (deja === auPlus && (p.a > 0 ? ici >= p.b : ici > p.b)) return p.a > 0 && Math.abs(ici - p.b) % 2 === 0;
    }
    const [avant, autant] = this.voisins(b, rang, p.fin === true, p.memeBalise);
    const mini = avant + 1, maxi = autant + 1;
    const va = (n: number) => (p.a === 0 ? n === p.b : (n - p.b) / p.a >= 0 && Number.isInteger((n - p.b) / p.a));
    // Au-delà de quelques tours, la suite se répète : on regarde assez loin pour en être sûr.
    const places = Array.from({ length: Math.min(maxi, mini + 64) - mini + 1 }, (_, k) => mini + k);
    if (places.every(va)) return true;
    if (places.some(va)) this.noter(p.ecrit, "la place de l'élément dépend d'une condition ou d'une liste : la règle n'est pas appliquée");
    return false;
  }

  /** La place dans la boucle ne vaut que pour une ligne de cette boucle. */
  private rangDe(b: Boite, rang: Rang): Rang { return b.boucle && b.boucle === rang.boucle ? rang : DEDANS; }

  private convient(c: Compose, b: Boite, rangLu: Rang): boolean {
    const rang = this.rangDe(b, rangLu);
    if (c.tag && c.tag !== b.tag) return false;
    if (c.id) return false;
    if (c.classes.some((x) => !b.classes.has(x))) return false;
    if (c.conteneurs?.some((x) => !this.dansLeConteneur(b, x))) return false;
    if (c.dataHumalis !== undefined && (!b.noeud || b.partieDe || (b.noeud as { id?: string }).id !== c.dataHumalis)) return false;
    if (c.premier && !this.estPremier(b, rang)) return false;
    if (c.dernier && !this.estDernier(b, rang)) return false;
    if (c.seul && !(this.estPremier(b, rang) && this.estDernier(b, rang))) return false;
    if (c.theme && (b.tag !== 'html' || (c.theme === 'sombre') !== this.courant.sombre)) return false;
    if (c.places?.some((p) => !this.aLaPlace(p, b, rang))) return false;
    if (c.non.some((n) => this.convient(n, b, rang))) return false;
    if (c.ou && !c.ou.some((n) => this.convient(n, b, rang))) return false;
    if (c.a.some((choix) => !choix.some((n) => (n.suivant ? this.precede(b, n.c) : this.contient(b, n.c, n.direct))))) return false;
    return true;
  }

  /** L'élément montré juste après b convient à c (« :has(+ x) »). */
  private precede(b: Boite, c: Compose): boolean {
    const freres = b.parent?.enfants ?? [];
    const suivant = freres.slice(this.rangParmi(b) + 1).find((f) => !this.exclus(f, b) && this.presente(f));
    return suivant !== undefined && this.convient(c, suivant, DEDANS);
  }

  /** Un enfant (« direct ») ou un descendant de b qui convient à c. */
  private contient(b: Boite, c: Compose, direct: boolean): boolean {
    return b.enfants.some((e) => this.presente(e) && (this.convient(c, e, DEDANS) || (!direct && this.contient(e, c, false))));
  }

  private correspond(s: Selecteur, b: Boite, rang: Rang): boolean {
    const verifier = (i: number, ici: Boite, r: Rang): boolean => {
      if (!this.convient(s.parties[i], ici, r)) return false;
      if (i === 0) return true;
      const lien = s.liens[i - 1];
      if (lien === '>') return !!ici.parent && verifier(i - 1, ici.parent, r);
      if (lien === '+' || lien === '~') return this.precedents(ici, this.rangDe(ici, r)).some((f) => verifier(i - 1, f, DEDANS));
      for (let p = ici.parent; p; p = p.parent) if (verifier(i - 1, p, r)) return true;
      return false;
    };
    return verifier(s.parties.length - 1, b, rang);
  }

  /** Le rang d'un SVG donné en data: dans la table des masques, ajouté s'il est nouveau. */
  private imageDeFond(valeur: string, masque = false): number | undefined {
    const cle = `${masque} ${valeur}`;
    if (!this.imagesLues.has(cle)) this.imagesLues.set(cle, this.lireImageDeFond(valeur, masque));
    return this.imagesLues.get(cle);
  }
  private readonly imagesLues = new Map<string, number | undefined>();
  private lireImageDeFond(valeur: string, masque: boolean): number | undefined {
    const nom = /url\(\s*(["']?)(?!data:)([^)]*?)\1\s*\)/i.exec(valeur)?.[2];
    let icone: IconeDessinee | undefined;
    try { icone = iconeDUnMasque(valeur, this.fichiers, masque); } catch (e) {
      if (!(e instanceof SvgIllisible)) throw e;
      this.noter(`url("${nom ?? 'data:'}")`, e.message);
      return undefined;
    }
    if (!icone && nom && !this.fichiers?.photo(nom)) this.noter(`url("${nom}")`, "cette image n'est pas dans l'application : « utiliser dossier \"./images\" » l'y met");
    if (!icone) return undefined;
    // Ce que le SVG demande et que le dessin ne reprend pas (un texte, un filtre d'ombre…) : dit dans le rapport.
    for (const manque of icone.nonLus ?? []) this.noter(`url("${nom ?? 'data:'}") : ${manque}`, "cette partie du SVG n'est pas dessinée dans l'application");
    const cle = JSON.stringify([icone.traces, icone.cadrage, icone.alignement, icone.reduit]);
    if (!this.indexIcones.has(cle)) { this.indexIcones.set(cle, this.iconesDeMasque.length); this.iconesDeMasque.push(icone); }
    return this.indexIcones.get(cle)!;
  }

  private vaut(c: Condition): boolean {
    const { largeur, sombre, os, hauteur = Infinity } = this.courant;
    if (c.jamais || hauteur < (c.hauteurMin ?? 0) || hauteur > (c.hauteurMax ?? Infinity)) return false;
    if (c.conteneurMax !== undefined && !this.courant.conteneurEtroit) return false;
    if (c.impression !== undefined && c.impression !== (this.courant.impression ?? false)) return false;
    return (c.os === undefined || c.os === os)
      && (c.portrait === undefined || c.portrait === (this.courant.portrait ?? false))
      && (c.contraste === undefined || c.contraste === (this.courant.contraste ?? false))
      && (c.couleursForcees === undefined || c.couleursForcees === (this.courant.couleursForcees ?? false))
      && (c.mouvementReduit === undefined || c.mouvementReduit === (this.courant.mouvementReduit ?? false))
      && (c.souris === undefined || c.souris === avecSouris(os))
      && (c.sombre === undefined || c.sombre === sombre)
      && largeur >= (c.min ?? 0) && largeur <= (c.max ?? Infinity);
  }

  /**
   * Les règles rangées par la fin de leur sélecteur (sa première classe, sinon sa balise), comme un navigateur : un élément ne
   * regarde que celles qui peuvent lui convenir.
   */
  private readonly parFin = new Map<string, Regle[]>();
  private ajouterRegle(r: Regle): void {
    this.regles.push(r);
    const fin = r.selecteur.parties.at(-1)!;
    const cle = fin.classes.length ? `.${fin.classes[0]}` : fin.tag ?? '*';
    this.parFin.set(cle, [...(this.parFin.get(cle) ?? []), r]);
  }

  /** Les classes que les cas de l'élément en cours ajoutent. */
  private changeantes: ReadonlySet<string> = AUCUNE_CLASSE;
  /** Les règles qui lisent une place (« :first-child », « + »…) ou un « :has(…) » ; les autres ne dépendent que des classes qu'elles nomment. */
  private readonly liseusesDePlace = new WeakMap<Regle, boolean>();
  /** Une règle qui peut viser l'élément, ou l'un de ses pseudo-éléments, lit la place d'une ligne parmi ses sœurs. */
  private regardeLaPlace(b: Boite): boolean {
    return ([undefined, 'before', 'after', 'placeholder', 'valeur', 'piste'] as const).some((quoi) => this.triees(b, DEDANS, quoi).mouvantes.some((r) => { this.estMouvante(r); return this.liseusesDePlace.get(r); }));
  }

  /** L'une d'elles compte les lignes par deux (« :nth-child(even) »). */
  private regardeLaParite(b: Boite): boolean {
    const compte = (c: Compose): boolean => Boolean(c.places?.some((p) => Math.abs(p.a) === 2 && !p.fin)) || c.non.some(compte) || (c.ou?.some(compte) ?? false);
    return ([undefined, 'before', 'after', 'placeholder', 'valeur', 'piste'] as const).some((quoi) => this.triees(b, DEDANS, quoi).mouvantes.some((r) => r.selecteur.parties.some(compte)));
  }

  /** Une règle « mouvante » pour cet élément peut répondre autrement d'un de ses cas à l'autre, ou selon sa place dans une liste. */
  private estMouvante(r: Regle): boolean {
    let places = this.liseusesDePlace.get(r);
    if (places === undefined) {
      const lit = (c: Compose): boolean => Boolean(c.premier || c.dernier || c.seul || c.places?.length || c.a.length) || c.non.some(lit) || (c.ou?.some(lit) ?? false);
      this.liseusesDePlace.set(r, (places = r.selecteur.liens.some((l) => l === '+' || l === '~') || r.selecteur.parties.some(lit)));
    }
    if (places) return true;
    if (this.changeantes.size) for (const cl of this.classesDeRegle(r)) if (this.changeantes.has(cl)) return true;
    return false;
  }

  /**
   * Une règle mouvante réduite à ce qui ne bouge pas (balises et classes fixes) : si cela ne vise pas l'élément, aucun de ses
   * cas ne le fera. Avec « + » ou « ~ », seulement la fin du sélecteur.
   */
  private sansCeQuiBouge(r: Regle): Selecteur {
    let reduit = this.reduits.get(r);
    if (!reduit) {
      const { parties, liens } = r.selecteur, freres = liens.some((l) => l === '+' || l === '~');
      const reduire = (c: Compose): Compose => ({ ...c, premier: undefined, dernier: undefined, seul: undefined, places: undefined, a: [], non: [], ou: undefined });
      this.reduits.set(r, (reduit = { ...r.selecteur, parties: (freres ? parties.slice(-1) : parties).map(reduire), liens: freres ? [] : liens }));
    }
    if (!this.changeantes.size || !reduit.parties.some((c) => c.classes.some((cl) => this.changeantes.has(cl)) || c.conteneurs?.some((cl) => this.changeantes.has(cl)))) return reduit;
    let sans = this.reduitsSans.get(this.changeantes);
    if (!sans) this.reduitsSans.set(this.changeantes, (sans = new Map()));
    let lu = sans.get(r);
    if (!lu) sans.set(r, (lu = { ...reduit, parties: reduit.parties.map((c) => ({ ...c, classes: c.classes.filter((cl) => !this.changeantes.has(cl)), ...(c.conteneurs ? { conteneurs: c.conteneurs.filter((cl) => !this.changeantes.has(cl)) } : {}) })) }));
    return lu;
  }
  private readonly reduits = new WeakMap<Regle, Selecteur>();

  /** « [data-theme="dark"] » quelque part dans le sélecteur, même dans « :not(…) » ou « :has(…) ». */
  private nommeLeTheme(r: Regle): boolean {
    let lu = this.lisentLeTheme.get(r);
    if (lu === undefined) {
      const lit = (c: Compose): boolean => c.theme !== undefined || c.non.some(lit) || (c.ou?.some(lit) ?? false) || c.a.some((choix) => choix.some((n) => lit(n.c)));
      this.lisentLeTheme.set(r, (lu = r.selecteur.parties.some(lit)));
    }
    return lu;
  }
  private readonly lisentLeTheme = new WeakMap<Regle, boolean>();
  private readonly reduitsSans = new WeakMap<ReadonlySet<string>, Map<Regle, Selecteur>>();

  /** Les règles qui peuvent viser l'élément : celles qui le visent dans tous ses cas, et celles à relire à chaque cas. */
  private triees(b: Boite, rang: Rang, pseudo?: Pseudo): Tri {
    const lot = this.lotDe(b).lot;
    const { sombre } = this.courant;
    const quoi = pseudo ? PSEUDOS.indexOf(pseudo) + 1 : 0, partout = lot.partout[quoi * 2 + (sombre ? 1 : 0)];
    if (partout) return partout;
    const cle = this.numeroDeTaille() * 8 + quoi;
    let tri = lot.parTaille.get(cle);
    if (!tri) {
      // Celles de toutes les tailles d'écran, puis celles de la taille en cours ; deux tailles aux mêmes règles partagent leur tri.
      const cleDeTous = `${pseudo ?? ''} ${sombre}`;
      let tous = lot.par.get(cleDeTous);
      if (!tous) {
        // Seul un sélecteur qui nomme le thème répond autrement en sombre : les autres se relisent dans le tri de l'autre mode.
        const autre = lot.par.get(`${pseudo ?? ''} ${!sombre}`);
        const neutre = (r: Regle): boolean => !this.nommeLeTheme(r);
        lot.par.set(cleDeTous, (tous = { fixes: autre?.fixes.filter(neutre) ?? [], mouvantes: autre?.mouvantes.filter(neutre) ?? [] }));
        // Une classe que ni l'élément ni ses ancêtres ne portent : la règle qui la demande ne le vise pas, sans rien lire de plus.
        const portees = new Set<string>();
        for (let p: Boite | undefined = b; p; p = p.parent) for (const cl of p.classes) portees.add(cl);
        const peut = (s: Selecteur): boolean => s.liens.some((l) => l === '+' || l === '~') || s.parties.every((c) => c.classes.every((cl) => portees.has(cl)));
        for (const fin of new Set(['*', b.tag, ...[...b.classes, ...this.changeantes].map((c) => `.${c}`)])) {
          for (const r of this.parFin.get(fin) ?? []) {
            if (r.selecteur.pseudo !== pseudo || (autre && neutre(r))) continue;
            if (this.estMouvante(r)) { const reduit = this.sansCeQuiBouge(r); if (peut(reduit) && this.correspond(reduit, b, rang)) tous.mouvantes.push(r); }
            else if (peut(r.selecteur) && this.correspond(r.selecteur, b, rang)) tous.fixes.push(r);
          }
        }
      }
      // Seules les règles qui ont une condition changent d'une taille à l'autre : elles seules disent si ce tri est déjà fait.
      const conditionnees = (tous.conditionnees ??= [...tous.fixes, ...tous.mouvantes].filter((r) => Object.values(r.condition).some((v) => v !== undefined)));
      // Les règles d'un même « @media » partagent leur condition : elle se juge une fois pour toutes.
      const conditions = (tous.conditions ??= [...new Set(conditionnees.map((r) => r.condition))]), valent = conditions.map((c) => this.vaut(c));
      const cleDesRegles = `= ${valent.map((v) => (v ? 1 : 0)).join('')} ${pseudo ?? ''} ${sombre}`;
      tri = lot.par.get(cleDesRegles);
      if (!tri) {
        const refusees = new Set(conditions.filter((_, i) => !valent[i])), garde = (r: Regle): boolean => !refusees.has(r.condition);
        lot.par.set(cleDesRegles, (tri = { fixes: tous.fixes.filter(garde), mouvantes: tous.mouvantes.filter(garde) }));
      }
      lot.parTaille.set(cle, tri);
      // Aucune de ces règles ne regarde la largeur : la réponse vaut pour toutes les tailles d'écran.
      if (!conditionnees.some((r) => regardeLaTaille(r.condition))) lot.partout[quoi * 2 + (sombre ? 1 : 0)] = tri;
    }
    return tri;
  }
  private readonly tris = new WeakMap<Boite, TrisDUneBoite>();
  /**
   * Les règles déjà rangées pour cet élément. Celles qui ne regardent que lui et ses ancêtres (balises et classes) sont les mêmes pour
   * tous les éléments au même chemin, d'une page à l'autre : un menu écrit sur quarante pages n'est lu qu'une fois.
   */
  private lotDe(b: Boite): TrisDUneBoite {
    let siens = this.tris.get(b);
    if (siens?.changeantes === this.changeantes) return siens;
    const chemin = this.chemins.get(b);
    let lot: Lot | undefined;
    if (chemin !== undefined) {
      const cle = `${this.courant.os} ${this.regles.length} ${chemin} ${this.numeroDesClasses(this.changeantes)}`;
      lot = this.lots.get(cle);
      if (!lot) this.lots.set(cle, (lot = { par: new Map(), parTaille: new Map(), partout: [] }));
    }
    this.tris.set(b, (siens = { changeantes: this.changeantes, lot: lot ?? { par: new Map(), parTaille: new Map(), partout: [] }, visees: new Map(), declarations: new Map() }));
    return siens;
  }
  private readonly lots = new Map<string, Lot>();
  /** Le chemin de chaque élément d'une page : sa balise, ses classes et son nom, puis ceux de ses ancêtres, en un numéro. */
  private readonly chemins = new WeakMap<Boite, number>();
  private readonly numerosDeChemin = new Map<string, number>();
  private noterLesChemins(b: Boite, parent: number): void {
    const numero = this.noterLeChemin(b, parent);
    for (const e of b.enfants) this.noterLesChemins(e, numero);
  }
  private noterLeChemin(b: Boite, parent: number): number {
    this.idsNommes ??= new Set(this.regles.flatMap((r) => r.selecteur.parties.flatMap(idsDuCompose)));
    const id = b.partieDe ? undefined : (b.noeud as { id?: string } | undefined)?.id;
    const cle = `${parent} ${b.tag} ${[...b.classes].sort().join('.')} ${id !== undefined && this.idsNommes.has(id) ? id : ''}`;
    let numero = this.numerosDeChemin.get(cle);
    if (numero === undefined) this.numerosDeChemin.set(cle, (numero = this.numerosDeChemin.size + 1));
    this.chemins.set(b, numero);
    return numero;
  }
  private idsNommes?: Set<string>;
  private readonly numerosDeClasses = new WeakMap<ReadonlySet<string>, string>();
  private numeroDesClasses(classes: ReadonlySet<string>): string {
    let lu = this.numerosDeClasses.get(classes);
    if (lu === undefined) this.numerosDeClasses.set(classes, (lu = [...classes].sort().join('.')));
    return lu;
  }
  /** Un numéro pour la façon de voir la page en cours (largeur, mode sombre, conteneur étroit). */
  private numeroDeTaille(): number {
    const { largeur, sombre, portrait, hauteur, conteneurEtroit, contraste, couleursForcees, mouvementReduit, impression } = this.courant, d = this.derniereTaille;
    const c = contraste ?? false, f = couleursForcees ?? false, m = mouvementReduit ?? false, i = impression ?? false;
    if (d.largeur === largeur && d.hauteur === hauteur && d.sombre === sombre && d.portrait === portrait && d.etroit === (conteneurEtroit ?? false) && d.contraste === c && d.couleursForcees === f && d.mouvementReduit === m && d.impression === i) return d.numero;
    const cle = `${largeur} ${portrait} ${sombre} ${hauteur} ${conteneurEtroit ?? false} ${c} ${f} ${m} ${i}`;
    let numero = this.tailles.get(cle);
    if (numero === undefined) this.tailles.set(cle, (numero = this.tailles.size));
    this.derniereTaille = { largeur, sombre, portrait, hauteur, etroit: conteneurEtroit ?? false, contraste: c, couleursForcees: f, mouvementReduit: m, impression: i, numero };
    return numero;
  }
  private readonly tailles = new Map<string, number>();
  private derniereTaille: { largeur: number; sombre: boolean; portrait?: boolean; hauteur?: number; etroit: boolean; contraste: boolean; couleursForcees: boolean; mouvementReduit: boolean; impression: boolean; numero: number } = { largeur: NaN, sombre: false, etroit: false, contraste: false, couleursForcees: false, mouvementReduit: false, impression: false, numero: -1 };

  private declarationsDe(b: Boite, rang: Rang, pseudo?: Pseudo): [string, string][] {
    const tri = this.triees(b, rang, pseudo);
    if (this.luesAilleurs && !this.tris.get(b)!.lot.partout[(pseudo ? PSEUDOS.indexOf(pseudo) + 1 : 0) * 2 + (this.courant.sombre ? 1 : 0)]) {
      const siennes = this.luesAilleurs.get(b);
      if (siennes) siennes.add(pseudo); else this.luesAilleurs.set(b, new Set([pseudo]));
    }
    const { fixes, mouvantes } = tri;
    // La même place, dans le même cas : la même réponse.
    const ou = (this.casEnCours * 15 + (rang.paire === undefined ? 0 : rang.paire ? 10 : 5) + (rang === DEDANS ? 0 : 1 + (rang.premier ? 1 : 0) + (rang.dernier ? 2 : 0))) * 2 + (this.courant.sombre ? 1 : 0);
    // Sans règle mouvante, elle vaut aussi pour tous ceux qui partagent ces règles.
    if (!mouvantes.length) return (tri.fixesLues ??= this.declarationsDesRegles(fixes));
    const siennes = this.tris.get(b)!.declarations;
    let parPlace = siennes.get(tri);
    if (!parPlace) siennes.set(tri, (parPlace = new Map()));
    const lue = parPlace.get(ou);
    if (lue) return lue;
    const declarations = this.declarationsDesRegles([...fixes, ...mouvantes.filter((r) => this.viseIci(r, b, rang, ou))]);
    parPlace.set(ou, declarations);
    return declarations;
  }
  /** Le cas des conditions de style en cours de calcul : ses classes sont posées. */
  private casEnCours = 0;
  /** Une règle mouvante vise-t-elle l'élément, à cette place et dans ce cas ? La largeur de l'écran n'y change rien. */
  private viseIci(r: Regle, b: Boite, rang: Rang, ou: number): boolean {
    const { visees } = this.tris.get(b)!;
    let lues = visees.get(r);
    if (!lues) visees.set(r, (lues = new Map()));
    let vise = lues.get(ou);
    if (vise === undefined) lues.set(ou, (vise = this.correspond(r.selecteur, b, rang)));
    return vise;
  }
  private declarationsDesRegles(choisies: Regle[]): [string, string][] {
    // Les mêmes règles donnent toujours les mêmes déclarations, dans le même ordre : une seule liste pour tous les éléments.
    const cle = choisies.map((r) => this.numeroDe(r)).join(' ');
    const connues = this.declarationsPar.get(cle);
    if (connues) return connues;
    const normales = choisies.flatMap((r) => r.declarations.filter((d) => !d[2]).map((d) => ({ d, r })));
    const fortes = choisies.flatMap((r) => r.declarations.filter((d) => d[2]).map((d) => ({ d, r })));
    const ordre = (a: { r: Regle }, c: { r: Regle }) => a.r.specificite - c.r.specificite || a.r.rang - c.r.rang;
    const lues = [...normales.sort(ordre), ...fortes.sort(ordre)].map(({ d }): [string, string] => [d[0], d[1]]);
    this.declarationsPar.set(cle, lues);
    return lues;
  }
  private readonly declarationsPar = new Map<string, [string, string][]>();

  /** « content: "Prix : " "x" » : ses morceaux bout à bout, avec les caractères écrits par leur numéro (« \\201C »). */
  /**
   * « counter-increment: rang » : le nombre d'un élément. Hors d'une liste, il se compte ici ; dans une liste, l'application ajoute le
   * rang de la ligne à ce qui la précède.
   */
  private compter(b: Boite, nom: string, sien: [string, string][]): { nombre: number; liste: boolean } | undefined {
    const compte = (d: [string, string][]) => new RegExp(`(^|\\s)${nom}(\\s|$)`).test(d.filter(([p]) => p === 'counter-increment').at(-1)?.[1] ?? '');
    let p: Boite | undefined = b, boucle: object | undefined;
    if (!compte(sien)) while (p && !compte(this.declarationsDe(p, DEDANS))) p = p.parent;
    for (let x: Boite | undefined = b; x && !boucle; x = x.parent) boucle = x.boucle;
    if (!p) return { nombre: 0, liste: false };
    if (p.branches.length) return undefined;
    let nombre = 0;
    for (const f of (p.parent?.enfants ?? []).slice(0, Math.max(0, this.rangParmi(p)))) {
      if ((f.boucle && f.boucle === p.boucle) || !(compte(this.declarationsDe(f, DEDANS)) || compte(this.declarationsDe(f, DEDANS, 'before')))) continue;
      if (f.boucle || f.branches.length) return undefined;
      nombre++;
    }
    if (boucle && boucle !== p.boucle) return undefined;
    return p.boucle ? { nombre, liste: true } : { nombre: nombre + 1, liste: false };
  }
  private readonly numerotes = new Set<string>();
  /** Vrai si l'un de ces styles écrit le rang de sa ligne. */
  numerote(code: string): boolean { return this.numerotes.size > 0 && [...code.matchAll(/StylesDessines\.[sv]\d+/g)].some(([nom]) => this.numerotes.has(nom)); }
  /** Un style de l'application écrit le rang d'une ligne. */
  get compteurs(): boolean { return this.numerotes.size > 0; }

  private texteDuContenu(valeur: string, compter?: (nom: string) => string): string {
    let texte = '';
    // « content: "›" / "" » : après la barre, ce que dit le lecteur d'écran ; un ornement ne se lit pas.
    for (const m of valeur.replace(/("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')\s*\/.*$/s, '$1').matchAll(/"((?:[^"\\]|\\[\s\S])*)"|'((?:[^'\\]|\\[\s\S])*)'|([^\s"']+(?:\([^)]*\))?)/g)) {
      const mots = m[1] ?? m[2];
      if (mots !== undefined) texte += mots.replace(/\\([0-9a-f]{1,6})\s?|\\([\s\S])/gi, (_, n?: string, c?: string) => (n ? String.fromCodePoint(Math.min(parseInt(n, 16) || 0xfffd, 0x10ffff)) : c === '\n' ? '' : c!));
      else if (compter && /^counter\(/.test(m[3]!)) texte += compter(/^counter\(\s*([\w-]+)/.exec(m[3]!)?.[1] ?? '');
      else if (/^(open|close)-quote$/.test(m[3]!)) texte += m[3] === 'open-quote' ? '“' : '”';
      else if (!/^no-/.test(m[3]!)) this.noter(`content: ${valeur}`, 'le dessin écrit les textes entre guillemets ; une image ou un attribut ne s\'écrivent pas ici');
    }
    return texte;
  }

  private pseudo(b: Boite, quoi: 'before' | 'after', h: Herite, dessin: { largeur: number; hauteur: number }, rang: Rang): StyleJ | undefined {
    let decl = this.declarationsDe(b, rang, quoi);
    // La puce ou le numéro d'une entrée de liste, comme si le CSS l'écrivait.
    if (b.tag === 'marqueur' && quoi === 'before') { const n = this.compter(b, 'humalis-li', decl); decl = [...decl, ['content', contenuDePuce(h.pu ?? 'disc', n && !n.liste ? n.nombre : undefined)]]; }
    const contenu = decl.filter(([p]) => p === 'content').at(-1)?.[1];
    if (contenu === undefined || contenu === 'none' || contenu === 'normal') return undefined;
    const r = this.appliquer(decl, h, dessin, 'inline');
    if (r.style.d === 'none') return undefined;
    let avant: number | undefined;
    const compter = (nom: string): string => {
      const n = this.compter(b, nom, decl);
      if (!n) { this.noter(`content: ${contenu}`, 'ce compteur dépend d\'une condition ou d\'une autre liste : il n\'est pas écrit'); return ''; }
      if (!n.liste) return String(n.nombre);
      avant = n.nombre;
      return '\uE000';
    };
    const ct = this.texteDuContenu(contenu.replace(/var\(\s*(--[\w-]+)\s*(?:,([^()]*))?\)/g, (_, nom: string, repli?: string) => r.herite.vars.get(nom) ?? repli?.trim() ?? ''), compter);
    // Écrit sans « display », il se lit dans la ligne du mot qu'il précède ou suit.
    return ct ? { ...(r.style.d === undefined && !r.style.ab ? { d: 'block', ix: true as const } : {}), ...r.style, ct, ...(avant !== undefined ? { nu: avant } : {}) } : r.style;
  }

  /**
   * Un bloc « fixed » dont un voisin a un « z-index » plus grand. Android et Windows posent un bloc fixe devant toute la page : celui-là
   * reste dans la page, si rien autour ne le couperait et si rien, après ce qui le contient, ne passerait devant lui.
   */
  private sousUnVoisin(b: Boite, s: StyleJ, h: Herite, dessin: { largeur: number; hauteur: number }): boolean {
    if ((this.courant.os !== 'android' && this.courant.os !== 'windows') || !b.parent) return false;
    const de = (x: Boite) => this.appliquer(this.declarationsDe(x, DEDANS), h, dessin, 'block').style;
    if (!b.parent.enfants.some((v) => { if (v === b || v.partieDe) return false; const x = de(v); return !x.fx && x.d !== 'none' && (x.z ?? 0) > (s.z ?? 0); })) return false;
    for (let p: Boite | undefined = b.parent; p?.noeud; p = p.parent) {
      const x = de(p), suite = p.parent?.enfants.slice(p.parent.enfants.indexOf(p) + 1).some((v) => !v.partieDe);
      if (!x.oh && !x.sc && !x.sx && !suite) continue;
      this.noter('position: fixed; z-index', 'un bloc fixe est posé devant toute la page, même sous un voisin au « z-index » plus grand, quand son bloc coupe ce qui dépasse ou que la page continue après lui');
      return false;
    }
    return true;
  }
  /** « anchor(…) » hors d'une fenêtre : ces bords ne sont pas lus, l'élément garde sa place. */
  private sansAncre(b: Boite, lu: { style: StyleJ; herite: Herite }): { style: StyleJ; herite: Herite } {
    if ((!lu.style.xc && !lu.style.xs) || b.tag === 'dialog') return lu;
    // Une bulle ou un menu, posé en absolu à côté de l'élément nommé, dans la même boîte.
    const nomme = (f: Boite) => f !== b && this.declarationsDe(f, DEDANS).some(([p, v]) => p === 'anchor-name' && v.split(',').map((x) => x.trim()).includes(lu.style.xa ?? ''));
    if (lu.style.ab && !lu.style.fx && b.parent?.enfants.some(nomme)) return lu;
    this.noter('anchor(…)', 'un élément se pose contre un élément nommé de la même boîte, en « position: absolute » ; une fenêtre (« fenetre »), contre tout élément nommé de la page');
    const style = { ...lu.style };
    (['to', 'ri', 'bo', 'le'] as const).forEach((k, i) => { if (style.xc![i] !== null) delete style[k]; });
    delete style.xc; delete style.xa; delete style.xs;
    return { style, herite: lu.herite };
  }
  /**
   * Dans une liste, les marges de <ul>, de ses <li> et de leur premier paragraphe n'en font qu'une, comme dans un navigateur : l'écart
   * entre deux entrées est posé par la liste, et ses entrées n'ont plus de marge à elles. Rien pour une liste que le CSS range autrement.
   */
  private margesDeListe(b: Boite, lu: { style: StyleJ; herite: Herite }, h: Herite, dessin: { largeur: number; hauteur: number }): { style: StyleJ; herite: Herite } {
    const li = b.tag === 'li' ? b : b.tag === 'ul' || b.tag === 'ol' ? b.enfants[0] : b.parent?.tag === 'li' ? b.parent : undefined, liste = li?.parent;
    if (li?.tag !== 'li' || !liste || !liste.enfants.every((x) => x.tag === 'li')) return lu;
    const de = (x: Boite, herite: Herite) => this.appliquer(this.declarationsDe(x, DEDANS), herite, dessin, 'block');
    const pixels = (m: Marge | undefined): number | undefined => (m === undefined ? 0 : m === 'auto' || Object.keys(m).some((k) => k !== 'p') ? undefined : m.p ?? 0);
    const nu = (s: StyleJ, cote: 0 | 2) => !s.pa?.[cote] && !s.bd?.[cote] && !s.oh && !s.sc;
    const styleListe = b === liste ? lu : b === li ? de(liste, h) : undefined;
    // Sous une entrée, seul compte ce que l'entrée fait de la marge de son premier et de son dernier paragraphe.
    const contenu = li.enfants.filter((x) => x.tag !== 'marqueur'), entree = b === li ? lu : de(li, b === liste ? lu.herite : h);
    if ((entree.style.d ?? 'block') !== 'block' || styleListe && (styleListe.style.d ?? 'block') !== 'block') return lu;
    if (b !== liste && b !== li) {
      if (b.tag === 'marqueur' || !lu.style.ma || (de(liste, h).style.d ?? 'block') !== 'block') return lu;
      const ma = [...lu.style.ma] as NonNullable<StyleJ['ma']>;
      if (b === contenu[0] && nu(entree.style, 0)) ma[0] = { p: 0 };
      if (b === contenu.at(-1) && nu(entree.style, 2)) ma[2] = { p: 0 };
      return { ...lu, style: { ...lu.style, ma } };
    }
    if (b === li) return lu.style.ma ? { ...lu, style: { ...lu.style, ma: [{ p: 0 }, lu.style.ma[1], { p: 0 }, lu.style.ma[3]] } } : lu;
    const cote = (c: 0 | 2, x: Boite | undefined): number | undefined => {
      const sienne = pixels(entree.style.ma?.[c]), s = x && nu(entree.style, c) ? de(x, entree.herite).style : undefined;
      const dedans = s && !s.ab && ['block', 'flex', 'grid', undefined].includes(s.d) ? pixels(s.ma?.[c]) : 0;
      return sienne === undefined || dedans === undefined ? undefined : Math.max(sienne, dedans);
    };
    const haut = cote(0, contenu[0]), bas = cote(2, contenu.at(-1));
    if (haut === undefined || bas === undefined) return lu;
    const s: StyleJ = { ...lu.style, d: 'flex', col: true, gl: Math.max(haut, bas), ma: [...(lu.style.ma ?? [{ p: 0 }, { p: 0 }, { p: 0 }, { p: 0 }])] as NonNullable<StyleJ['ma']>, pa: [...(lu.style.pa ?? [0, 0, 0, 0])] as NonNullable<StyleJ['pa']> };
    for (const [c, m] of [[0, haut], [2, bas]] as const) {
      const la = pixels(s.ma![c]);
      if (nu(lu.style, c) && la !== undefined) s.ma![c] = { p: Math.max(la, m) }; else s.pa![c] += m;
    }
    return { ...lu, style: s };
  }
  /**
   * La marge du haut d'un bloc et celle de son premier enfant n'en font qu'une, et de même en bas, quand rien ne les sépare (espace
   * intérieur, bord, zone qui défile, hauteur donnée) : comme dans un navigateur, c'est le bloc qui la porte. Un enfant sous condition ou
   * dans une boucle garde la sienne : on ne sait pas ici s'il est là.
   */
  private margesFondues(b: Boite, lu: { style: StyleJ; herite: Herite }, h: Herite, dessin: { largeur: number; hauteur: number }): { style: StyleJ; herite: Herite } {
    if (!b.noeud || b.tag === 'li' || b.tag === 'marqueur') return lu;
    const de = (x: Boite, herite: Herite) => this.appliquer(this.declarationsDe(x, DEDANS), herite, dessin, 'block');
    const pixels = (m: Marge | undefined): number | undefined => (m === undefined ? 0 : m === 'auto' || Object.keys(m).some((k) => k !== 'p') ? undefined : m.p ?? 0);
    // Les éléments d'un carrousel sont dans sa piste, une boîte « flex » : leurs marges restent à eux.
    const piste = (x: Boite): boolean => x.noeud?.type === 'bloc' && x.noeud.genre === 'carrousel';
    const flexible = (x: Boite | undefined): boolean => x !== undefined && (piste(x) || ['flex', 'grid', 'table', 'table-row'].includes(de(x, h).style.d ?? 'block'));
    const horsFlot = (s: StyleJ) => s.ab || s.fx || s.d === 'none' || s.d === 'contents';
    const ouvre = (x: Boite, s: StyleJ, c: 0 | 2): boolean => {
      const n = x.noeud;
      if (!n || !(n.type === 'bloc' && n.largeurReglable === undefined || n.type === 'formulaire') || piste(x) || ['li', 'ul', 'ol', 'marqueur', 'td', 'th', 'caption', 'input'].includes(x.tag)) return false;
      if ((s.d ?? 'block') !== 'block' || s.ix || horsFlot(s) || s.oh || s.sc || s.sx || s.cn || s.cw || s.pa?.[c] || s.pm?.[c] || s.bd?.[c] || c === 2 && (s.ha || s.hm)) return false;
      const ornement = this.declarationsDe(x, DEDANS, c === 0 ? 'before' : 'after').filter(([p]) => p === 'content').at(-1)?.[1];
      return (ornement === undefined || ornement === 'none') && !flexible(x.parent);
    };
    const bout = (x: Boite, herite: Herite, c: 0 | 2): Boite | undefined => {
      const la = x.enfants.filter((e) => e.branches.length !== x.branches.length || e.boucle !== x.boucle || !horsFlot(de(e, herite).style)), e = c === 0 ? la[0] : la.at(-1);
      if (!e || e.branches.length !== x.branches.length || e.boucle !== x.boucle || !e.noeud) return undefined;
      const s = de(e, herite).style, n = e.noeud;
      return !s.ix && ['block', 'flex', 'grid', undefined].includes(s.d) && (n.type === 'bloc' || n.type === 'formulaire' || n.type === 'element' && ['texte', 'titre', 'soustitre'].includes(n.genre)) ? e : undefined;
    };
    const fondre = (a: number, c: number): number => (a >= 0 && c >= 0 ? Math.max(a, c) : a < 0 && c < 0 ? Math.min(a, c) : a + c);
    /** La marge de ce côté, celle de ses enfants comprise ; rien si elle ne se lit pas en pixels. */
    const portee = (x: Boite, s: { style: StyleJ; herite: Herite }, c: 0 | 2): number | undefined => {
      const sienne = pixels(s.style.ma?.[c]), e = ouvre(x, s.style, c) ? bout(x, s.herite, c) : undefined;
      if (!e || sienne === undefined) return sienne;
      const dedans = portee(e, de(e, s.herite), c);
      return dedans === undefined ? undefined : fondre(sienne, dedans);
    };
    let ma: StyleJ['ma'];
    for (const c of [0, 2] as const) {
      const p = b.parent, avant = pixels(lu.style.ma?.[c]);
      if (avant === undefined || lu.style.ix || horsFlot(lu.style)) continue;
      const totale = portee(b, lu, c), duParent = p?.noeud ? de(p, h) : undefined;
      const donnee = totale !== undefined && duParent !== undefined && ouvre(p!, duParent.style, c) && bout(p!, h, c) === b && portee(p!, duParent, c) !== undefined;
      const voulue = donnee ? 0 : totale ?? avant;
      if (voulue !== avant) (ma ??= [...(lu.style.ma ?? [{ p: 0 }, { p: 0 }, { p: 0 }, { p: 0 }])] as NonNullable<StyleJ['ma']>)[c] = { p: arrondir(voulue) };
    }
    return ma ? { ...lu, style: { ...lu.style, ma } } : lu;
  }
  private calculer(b: Boite, rang: Rang, h: Herite, dessin: { largeur: number; hauteur: number }): { style: StyleJ; herite: Herite } {
    const ecrit = this.margesFondues(b, this.margesDeListe(b, this.sansAncre(b, this.appliquer(this.declarationsDe(b, rang), h, dessin, 'block')), h, dessin), h, dessin);
    let lu = ecrit.style.fx && this.sousUnVoisin(b, ecrit.style, h, dessin) ? { style: { ...ecrit.style, ep: true as const }, herite: ecrit.herite } : ecrit;
    const n = b.noeud, apple = this.courant.os === 'macos' || this.courant.os === 'ios';
    // Les contrôles construisent leur boîte eux-mêmes, y compris les saisies à l'intérieur du libellé.
    if (n && (n.type === 'fenetre' || n.type === 'element' && (n.genre === 'champ' || !apple && n.genre === 'image')
      || n.type === 'widget' && (['chargement', 'progression'].includes(n.genre) || !apple && ['icone', 'avatar', 'badge'].includes(n.genre)))) {
      const avant = this.pseudo(b, 'before', lu.herite, dessin, rang), apres = this.pseudo(b, 'after', lu.herite, dessin, rang);
      if (avant || apres) {
        this.ornementsControles = true;
        lu = { ...lu, style: { ...lu.style, ornementsDuControle: [avant ?? CACHE, apres ?? CACHE] } };
      }
    }
    const barre = b.tag === 'header' && b.classes.has('humalis-barre-laterale');
    const accent = lu.herite.aa && (lu.style.sys || (b.tag === 'input' && b.parent?.classes.has('humalis-case')) || [b, b.parent].some((x) => x?.enfants.some((f) => f.noeud?.type === 'bloc' && f.noeud.natif?.genre === 'glisser')));
    if (!barre && !accent && !BALISES_COMPLETEES.has(b.tag)) return lu;
    // Un bouton n'ajoute que ce que dit sa balise : le même style donne toujours le même bouton.
    const simple = b.tag === 'button' && !accent;
    const connu = simple ? this.boutons.get(lu.style) : undefined;
    if (connu) return connu;
    const r = { style: { ...lu.style }, herite: lu.herite };
    if (simple) this.boutons.set(lu.style, r);
    // La barre latérale : la coquille la met à côté de la page ; son placement (« position: fixed ») n'y sert pas.
    if (barre) for (const k of ['ab', 'fx', 'sk', 'to', 'ri', 'bo', 'le', 'z'] as const) delete r.style[k];
    // Une ligne qui glisse aussi : c'est la couleur de son action vers la droite.
    if (accent) r.style.aa = r.herite.aa;
    if (b.tag === 'input' || b.tag === 'textarea' || b.tag === 'select') {
      const choix = this.declarationsDe(b, rang, 'selection');
      if (choix.length) {
        this.selection = true;
        const s = this.appliquer(choix, r.herite, dessin, 'inline').style;
        const fond = s.fo?.find(f => f.c)?.c;
        if (fond) r.style.choisiFond = fond;
        if (choix.some(([p]) => p === 'color') && s.c) r.style.choisiTexte = s.c;
      }
      if (b.tag === 'textarea' && this.declarationsDe(b, rang).filter(([p]) => p === 'resize').at(-1)?.[1] === 'vertical') {
        this.redimensionnable = true;
        r.style.vertical = true;
      }
      const indice = this.declarationsDe(b, rang, 'placeholder');
      if (indice.length) r.style.ph = this.appliquer(indice, r.herite, dessin, 'inline').style.c!;
    }
    // Une barre de progression : sa piste passe sur le fond de l'élément, sa valeur a sa couleur.
    if (b.tag === 'progress') {
      const partie = (quoi: Pseudo) => { const d = this.declarationsDe(b, rang, quoi); return d.length ? this.appliquer(d, r.herite, dessin, 'block').style.fo : undefined; };
      const piste = partie('piste'), valeur = partie('valeur')?.find((f) => f.c)?.c;
      if (piste?.length) r.style.fo = piste;
      if (valeur) r.style.pv = valeur;
      // « background: transparent » sur la valeur : la barre n'est que sa piste, sa couleur ne vient pas du texte.
      else if (this.declarationsDe(b, rang, 'valeur').some(([p, v]) => /^background(-color)?$/.test(p) && /^(transparent|none)$/.test(v))) r.style.pv = [0, 0, 0, 0];
    }
    // La liste ouverte : ses <option>. Sur Mac et iPhone, le navigateur garde le menu du système, et l'application aussi.
    if (b.tag === 'select' && !apple) {
      let options = this.optionsDe.get(b);
      if (!options) this.optionsDe.set(b, (options = [[], [COCHE]].map((c): Boite => ({ champDe: b.champDe ?? n, tag: 'option', classes: new Set(c), parent: b, enfants: [], branches: [] }))));
      const lus = options.map((o) => { const d = this.declarationsDe(o, DEDANS); return d.length ? this.appliquer(d, r.herite, dessin, 'block').style : undefined; });
      if (lus[0]) r.style.choixListe = lus[0];
      if (lus[1] && this.declarationsDe(options[1]!, DEDANS) !== this.declarationsDe(options[0]!, DEDANS)) r.style.choixCoche = lus[1];
    }
    // Une liste sans son allure du système (« appearance: none ») : le site dessine sa flèche lui-même.
    if (b.tag === 'select' && this.declarationsDe(b, rang).some(([p, v]) => /appearance$/.test(p) && v === 'none')) r.style.an = true;
    if (b.tag === 'textarea' && this.declarationsDe(b, rang).filter(([p]) => p === 'field-sizing').at(-1)?.[1] === 'content') r.style.au = true;
    // Dans Chrome et Safari, le contenu d'un <button> est centré en hauteur dans sa boîte, sauf en flex ou en grille.
    // Le texte d'une saisie d'une ligne aussi.
    if ((b.tag === 'button' || b.tag === 'input' || b.tag === 'select') && r.style.d !== 'flex' && r.style.d !== 'grid' && r.style.d !== 'none') r.style.cv = true;
    // « min-width: auto » d'un élément flexible : le navigateur ne le rétrécit pas sous son contenu minimal. Le libellé d'un
    // bouton (souvent un mot) ne se coupe pas ; SwiftUI, lui, couperait le mot. Une largeur minimale écrite garde la main.
    // Même avec « min-width:0 » (une remise à zéro courante, « button { min-width:0 } ») : le navigateur rétrécit alors la
    // boîte, mais le mot déborde dans la marge intérieure sans se couper ; garder la boîte entière en donne l'allure.
    if (b.tag === 'button' && r.style.d !== 'none') r.style.ins = true;
    return r;
  }

  private readonly optionsDe = new WeakMap<Boite, Boite[]>();

  /** Le style que donnent ces déclarations sous ce parent : gardé et partagé. Personne ne change ce style : « calculer » en fait une copie quand la balise y ajoute quelque chose. */
  private appliquer(declarations: [string, string][], parent: Herite, dessin: { largeur: number; hauteur: number }, defaut: string): { style: StyleJ; herite: Herite } {
    let sous = this.appliquees.get(parent);
    if (!sous) this.appliquees.set(parent, (sous = new Map()));
    let parTaille = sous.get(declarations);
    if (!parTaille) sous.set(declarations, (parTaille = new Map()));
    const cleTheme = this.courant.sombre ? 's' : 'c';
    let lu = parTaille.get(cleTheme);
    const taille = lu ? cleTheme : `${dessin.largeur} ${dessin.hauteur} ${cleTheme}`;
    lu ??= parTaille.get(taille);
    if (!lu) {
      const zone = this.zoneHautLue;
      this.zoneHautLue = false;
      // Un style qui lit la taille de l'écran ne se garde que pour cette taille.
      let mesuree = false;
      const espion = { get largeur() { mesuree = true; return dessin.largeur; }, get hauteur() { mesuree = true; return dessin.hauteur; } };
      const fait = this.appliquerEntier(declarations, parent, espion, defaut);
      // Deux héritages égaux sont le même objet : leurs enfants partagent les styles déjà calculés.
      const cle = cleHerite(fait.herite), pareil = this.heritages.get(cle);
      if (pareil) fait.herite = pareil; else this.heritages.set(cle, fait.herite);
      parTaille.set(mesuree ? taille : cleTheme, (lu = { ...fait, zone: this.zoneHautLue, mesuree }));
      this.zoneHautLue = zone;
    }
    if (lu.zone) this.zoneHautLue = true;
    if (lu.mesuree) this.tailleLue = true;
    return lu;
  }
  private readonly boutons = new WeakMap<StyleJ, { style: StyleJ; herite: Herite }>();
  private readonly heritages = new Map<string, Herite>();
  private appliquees = new WeakMap<Herite, Map<[string, string][], Map<string, { style: StyleJ; herite: Herite; zone: boolean; mesuree: boolean }>>>();

  private appliquerEntier(declarations: [string, string][], parent: Herite, dessin: { largeur: number; hauteur: number }, _defaut: string): { style: StyleJ; herite: Herite } {
    // Sans variable de plus, celles du parent servent telles quelles.
    const posees = declarations.filter(([p]) => p.startsWith('--'));
    const vars = posees.length ? new Map([...parent.vars, ...posees]) : parent.vars;
    const resoudre = (v: string, p = '') => {
      let x = v;
      for (let i = 0; i < 8 && x.includes('var('); i++) x = x.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^()]*(?:\([^()]*\))?[^()]*))?\)/g, (tout, nom: string, repli?: string) => vars.get(nom) ?? repli?.trim() ?? '');
      // « env(safe-area-inset-top) » : comme le web avec « viewport-fit=cover », la page passe sous la barre
      // d'état de l'iPhone et la valeur est lue à l'écran. Les autres côtés restent dans la zone sûre (0). Lue seulement
      // pour placer un élément (« top », « inset », un bouton posé en haut de l'écran), elle ne fait pas passer la page
      // dessous : sans plein écran, elle vaut 0 et l'élément reste sous la barre, comme dans Safari ; les titres aussi.
      x = x.replace(/env\(\s*safe-area-inset-top\s*(?:,[^()]*(?:\([^()]*\))?[^()]*)?\)/gi, () => { if (p !== 'top' && p !== 'inset') this.zoneHautLue = true; return '1szt'; });
      // Sur un téléphone ou une tablette, la page descend jusqu'au bord dès que le CSS lit cette marge : elle vaut partout.
      if (p === 'bottom' || p === 'inset' || auDoigt(this.courant.os)) x = x.replace(/env\(\s*safe-area-inset-bottom\s*(?:,[^()]*(?:\([^()]*\))?[^()]*)?\)/gi, '1szb');
      if (/light-dark\(/i.test(x)) x = selonLeTheme(x, this.courant.sombre);
      if (PORTE_UNE_COULEUR.test(p)) x = remplacerCouleursSystemeCss(x, this.courant.sombre).texte;
      return x.replace(/env\(\s*safe-area-inset-(?:right|bottom|left)\s*(?:,[^()]*(?:\([^()]*\))?[^()]*)?\)/gi, '0px');
    };
    // Le sens de l'écriture d'abord : « margin-inline-start » est la marge de droite quand on écrit de droite à gauche.
    const sens = declarations.filter(([p]) => p === 'direction').at(-1)?.[1], droite = sens === 'rtl' || (sens !== 'ltr' && parent.dr === true);
    const logique = (p: string): string => { const lu = COTES_LOGIQUES[p]; return !lu ? p : droite && /inline-(start|end)|-(start|end)-radius$/.test(p) ? lu.replace(/left|right/, (c) => (c === 'left' ? 'right' : 'left')) : lu; };
    const decl = declarations.filter(([p]) => !p.startsWith('--')).map(([p, v]) => [logique(p), resoudre(v, p)] as [string, string]);
    for (const [p, v] of decl) if (MELANGE_INCONNU.test(v)) this.noter(`${p}: ${v}`, 'le dessin mélange les couleurs « in srgb », « in srgb-linear », « in oklab », « in oklch » et « in hsl » : ce mélange-là n\'est pas repris');
    const h: Herite = { ...parent, vars };
    if (droite) h.dr = true; else delete h.dr;
    const contexte0: Contexte = { taille: parent.t, dessin, courante: parent.c };

    // D'abord ce dont dépendent les autres : la taille du texte, puis la couleur courante.
    const lireLigne = (v: string, taille: number) => {
      if (v === 'normal') { delete h.li; delete h.lp; return; }
      if (/^\d*\.?\d+$/.test(v)) { h.li = parseFloat(v); delete h.lp; return; }
      const m = mesure(v, { ...contexte0, taille });
      if (m?.p !== undefined) { h.lp = m.p; delete h.li; }
      else if (m?.c !== undefined) { h.lp = (m.c * taille) / 100; delete h.li; }
    };
    const famille = (v: string) => {
      if (this.courant.os === 'windows') {
        // Windows essaie chaque nom à son tour, comme un navigateur : la liste entière, jusqu'à la première famille générique.
        const lues: string[] = [];
        for (const nom of parVirgules(v).map((f) => f.replace(/^["']|["']$/g, '').trim())) {
          const generique = FAMILLES_WINDOWS[nom.toLowerCase()];
          if (generique !== undefined) { if (generique) { lues.push(generique); break; } continue; }
          if (nom) lues.push(nom);
        }
        if (lues.length) h.f = [...new Set(lues)].join(', '); else delete h.f;
        return;
      }
      if (this.courant.os === 'android') {
        // Les polices que l'application livre, puis les familles génériques d'Android ; un nom d'un autre système est passé.
        const lue = parVirgules(v).map((f) => f.replace(/^["']|["']$/g, '').trim()).find((f) => this.polices.has(f) || /^(ui-|-apple-|blinkmac)?(serif|sans-serif|monospace|system-?(ui|font)?|rounded|cursive|fantasy)$/i.test(f));
        const generique = lue && !this.polices.has(lue) ? /(monospace|sans-serif|serif|cursive)$/i.exec(lue)?.[1]?.toLowerCase() : undefined;
        if (lue && this.polices.has(lue)) h.f = lue; else if (generique && generique !== 'sans-serif') h.f = generique; else delete h.f;
        return;
      }
      // La première famille que l'application a ; une famille générique (« sans-serif ») arrête la recherche : le système.
      const connue = parVirgules(v).map((f) => f.replace(/^["']|["']$/g, '').trim()).find((f) => this.polices.has(f) || POLICES_DU_SYSTEME.has(f) || /^(serif|sans-serif|monospace|system-ui|-apple-system|ui-[a-z-]+|cursive|fantasy)$/.test(f));
      if (connue && (this.polices.has(connue) || POLICES_DU_SYSTEME.has(connue))) h.f = connue;
      else if (connue && /^(ui-)?monospace$/.test(connue)) h.f = CHASSE_FIXE;
      else delete h.f;
    };
    const graisse = (v: string) => { const n = v === 'bold' ? 700 : v === 'normal' ? 400 : v === 'bolder' ? 700 : v === 'lighter' ? 300 : parseFloat(v); if (!Number.isNaN(n)) h.g = n; };
    // « inherit » : la valeur du parent, à son rang dans la cascade (après une règle plus faible).
    const HERITEES: Record<string, (keyof Herite)[]> = { color: ['c'], '-webkit-text-fill-color': ['tfc'], font: ['g', 'it', 'f', 'li', 'lp'], 'font-weight': ['g'], 'font-style': ['it'], 'font-family': ['f'], 'line-height': ['li', 'lp'], 'letter-spacing': ['tr'], 'text-align': ['ta'], 'text-indent': ['ti'], 'text-wrap': ['ba'], hyphens: ['hy'], 'text-transform': ['cas'], 'white-space': ['nw', 'eg'], 'overflow-wrap': ['cm'], 'word-wrap': ['cm'], 'word-break': ['cm'], 'accent-color': ['aa'], 'list-style-type': ['pu'], 'list-style': ['pu'], 'forced-color-adjust': ['fca'] };
    const heriter = (p: string) => {
      const lu = h as unknown as Record<string, unknown>, du = parent as unknown as Record<string, unknown>;
      for (const k of HERITEES[p] ?? []) { if (du[k] === undefined) delete lu[k]; else lu[k] = du[k]; }
    };
    const lettres = (m: Mesure | undefined, ecrit: string) => {
      // Une mesure en pixels ne demande pas la largeur : le style vaut alors pour toutes.
      const lue = m === undefined ? undefined : LARGEUR_ECRITE.test(ecrit) ? dansLaLargeur(m, dessin.largeur) : dansLaLargeur(m, 0);
      if (lue === undefined) this.noter(`font-size: ${ecrit}`, 'la taille des lettres se lit en pixels, en pourcentage, ou avec la largeur de la fenêtre (« clamp(34px, 3.3vw, 46px) »)');
      else h.t = LARGEUR_ECRITE.test(ecrit) ? Math.round(lue) : lue;
    };
    for (const [p, v] of decl) {
      if (v === 'inherit') { if (p === 'font-size' || p === 'font') h.t = parent.t; continue; }
      if (p === 'font-size') {
        const m = mesure(v, contexte0);
        if (m?.c !== undefined) h.t = (parent.t * m.c) / 100; else lettres(m, v);
      } else if (p === 'font') {
        const f = /^((?:[a-z-]+|\d+)\s+)*?(-?\d*\.?\d+(?:px|em|rem|%|vw|dvw)|(?:clamp|min|max|calc)\((?:[^()]|\([^()]*\))*\))(?:\/([^\s]+))?\s+(.*)$/i.exec(v);
        if (f) {
          const avant = v.slice(0, v.indexOf(f[2])).trim();
          h.g = 400;
          delete h.it;
          for (const mot of avant.split(/\s+/).filter(Boolean)) {
            if (/^\d+$/.test(mot) || mot === 'bold') graisse(mot);
            if (mot === 'italic') h.it = true;
          }
          lettres(mesure(f[2], contexte0), f[2]);
          delete h.li; delete h.lp;
          if (f[3]) lireLigne(f[3], h.t);
          famille(f[4]);
        } else if (v === 'inherit') { /* hérité */ }
      }
    }
    for (const [p, v] of decl) {
      if (v === 'inherit') { heriter(p); continue; }
      switch (p) {
        case 'color': { const c = couleur(v, parent.c); if (c) h.c = c; else if (!/^(initial|unset|revert)$/.test(v) && this.declareesParLeProjet.has(`color: ${v}`)) this.noter(`color: ${v}`, 'cette couleur n\'est pas lue'); break; }
        case '-webkit-text-fill-color': { if (/^(currentcolor|initial|unset|revert)$/i.test(v)) delete h.tfc; else { const c = couleur(v, h.c); if (c) h.tfc = c; } break; }
        case 'list-style': case 'list-style-type': { const g = genreDePuce(v); if (g) h.pu = g; break; }
        case 'accent-color': { const c = v === 'auto' ? undefined : couleur(v, h.c); if (c) h.aa = c; else delete h.aa; break; }
        case 'scrollbar-color': { const [a, b] = parEspaces(v).map((m) => couleur(m, h.c)); if (a && b) h.bac = [a, b]; else if (/^(auto|initial|revert)$/.test(v)) delete h.bac; else if (v !== 'unset') this.noter(`scrollbar-color: ${v}`, 'deux couleurs sont attendues : celle du curseur, puis celle de la piste'); break; }
        case 'forced-color-adjust': if (v === 'none') h.fca = true; else delete h.fca; break;
        case 'font-weight': graisse(v); break;
        case 'font-family': famille(v); break;
        case 'font-style': if (v === 'italic') h.it = true; else delete h.it; break;
        case 'font-variant-numeric': if (v.includes('tabular')) h.nb = true; else delete h.nb; break;
        case 'line-height': lireLigne(v, h.t); break;
        case 'letter-spacing': { if (v === 'normal') delete h.tr; else { const m = mesure(v, { ...contexte0, taille: h.t }); if (m?.p !== undefined) h.tr = m.p; } break; }
        case 'text-align': h.ta = { left: 's', center: 'c', justify: 'j', right: 'e', end: droite ? 's' : 'e' }[v] ?? (droite ? 'e' : 's'); break;
        case 'writing-mode': { const n = /^(vertical-rl|sideways-rl|tb-rl)$/.test(v) ? 1 : /^(vertical-lr|sideways-lr|tb-lr|tb)$/.test(v) ? 2 : 0; if (n) h.ev = n; else delete h.ev; break; }
        case 'text-transform': if (v === 'none') delete h.cas; else h.cas = v === 'uppercase' ? 'u' : v === 'lowercase' ? 'l' : v === 'capitalize' ? 'm' : undefined; break;
        case 'overflow-wrap': case 'word-wrap': case 'word-break':
          if (v === 'anywhere' || v === 'break-all') h.cm = 'a'; else if (v === 'break-word') h.cm = p === 'word-break' ? 'a' : 'm'; else delete h.cm;
          break;
        case 'white-space': if (v === 'nowrap' || v === 'pre') h.nw = true; else delete h.nw; if (/^(pre|pre-wrap|break-spaces)$/.test(v)) h.eg = true; else delete h.eg; break;
      }
    }

    const ctx: Contexte = { taille: h.t, dessin, courante: h.c };
    const s: StyleJ = {};
    let transitions: Transitions | undefined;
    let propriete = '';
    /** Ce que le projet écrit et que le dessin ne reprend pas ; les règles de base de Humalis ne se disent pas. */
    const dire = (quoi: string, raison: string, ecrit = `${propriete}: ${valeur}`) => { if (this.declareesParLeProjet.has(ecrit)) this.noter(quoi, raison); };
    let valeur = '';
    const MOTS = /^(auto|none|normal|initial|unset|revert|inherit|fit-content|max-content|min-content)$/;
    const lg = (v: string) => {
      const m = mesure(v, ctx);
      if (!m && !MOTS.test(v) && this.declareesParLeProjet.has(`${propriete}: ${v}`)) this.noter(`${propriete}: ${v}`, 'cette valeur n\'est pas lue');
      // Une espace, une marge, un rayon : une seule mesure ; une taille ou une place garde le plus grand ou le plus petit.
      return m && !/^((min-|max-)?(width|height)|top|right|bottom|left|inset|flex-basis|(row-|column-|grid-)?gap|(margin|padding)(-.*)?)$/.test(propriete) ? uneSeule(m) : m;
    };
    // Un bord, mesuré sur l'écran ou sur l'élément nommé (« anchor(top) »).
    const cote = (k: 'to' | 'ri' | 'bo' | 'le', v: string) => {
      const rang = { to: 0, ri: 1, bo: 2, le: 3 }[k], ancre = ANCRE.exec(v);
      if (s.xc) s.xc[rang] = null;
      if (v === 'auto') { delete s[k]; return; }
      const m = lg(ancre ? v.replace(ANCRE, '0px') : v);
      if (!m) return;
      s[k] = m;
      if (!ancre) return;
      (s.xc ??= [null, null, null, null])[rang] = PARTS_ANCRE[ancre[2]!.toLowerCase()]!;
      if (ancre[1]) nomDirect = ancre[1];
    };
    let nomDirect: string | undefined;
    // Un écart (0 : entre les rangées, 1 : entre les colonnes) ; ce qui suit l'écran ou le bloc garde sa mesure, calculée à l'affichage.
    const ecart = (i: 0 | 1, v: string) => {
      const m = v === 'normal' ? { p: 0 } : lg(v);
      if (!m) return;
      const fixe = Object.keys(m).every((k) => k === 'p');
      if (s.gm) s.gm[i] = null;
      if (fixe) { s[i === 0 ? 'gl' : 'gc'] = m.p ?? 0; return; }
      delete s[i === 0 ? 'gl' : 'gc'];
      (s.gm ??= [null, null])[i] = m;
    };
    // Un arrondi en part de la boîte se calcule une fois ses tailles connues.
    const rayonsEnPart: (number | undefined)[] = [];
    const rayon = (i: number, m: Mesure | undefined) => { rayonsEnPart[i] = m?.c !== undefined && m.c < 50 ? m.c : undefined; s.ar![i] = m?.c === undefined ? (m?.p ?? 0) : m.c >= 50 ? 99999 : 0; };
    let pointFixe: Mesure[] | undefined;
    const illisible = (v: string) => { if (!MOTS.test(v) && this.declareesParLeProjet.has(`${propriete}: ${v}`)) this.noter(`${propriete}: ${v}`, 'cette couleur n\'est pas lue'); };
    const mg = (v: string): Marge | undefined => (v === 'auto' ? 'auto' : lg(v));
    // Chaque bord : son trait, son épaisseur et sa couleur, écrits ensemble ou séparément ; sans trait, il ne se voit pas.
    const bords: { e: number; c?: CouleurJ; trait: boolean; tirets?: 't' | 'p' | undefined }[] = Array.from({ length: 4 }, () => ({ e: 3, trait: false }));
    let contour: (typeof bords)[0] = { e: 3, trait: false }, retrait = 0;
    let boiteAuBord = false;
    const epaisseur = (m: string) => (m === 'thin' ? 1 : m === 'medium' ? 3 : m === 'thick' ? 5 : lg(m)?.p);
    const unTrait = (m: string, ecrit: string) => {
      if (/^(double|groove|ridge|inset|outset)$/.test(m)) dire(ecrit, 'le bord est dessiné d\'un trait plein');
      return !/^(none|hidden|initial|unset)$/.test(m);
    };
    const tirets = (m?: string) => (m === 'dashed' ? 't' as const : m === 'dotted' ? 'p' as const : undefined);
    const TRAIT = /^(none|hidden|solid|dashed|dotted|double|groove|ridge|inset|outset)$/;
    const lireBord = (v: string): (typeof bords)[0] => {
      const mots = parEspaces(v), trait = mots.find((m) => TRAIT.test(m)), e = mots.map(epaisseur).find((x) => x !== undefined), c = mots.map((m) => couleur(m, h.c)).find(Boolean);
      return { e: e ?? 3, ...(c ? { c } : {}), trait: v !== '0' && (trait === undefined || unTrait(trait, `border: ${v}`)), tirets: tirets(trait) };
    };
    /** « border-width: 1px 2px », « border-left-width: 1px » : les bords visés, et leur valeur. */
    const lesBords = (v: string, faire: (b: (typeof bords)[0], mot: string) => void) => {
      const cote = /^border-(top|right|bottom|left)-/.exec(propriete)?.[1], mots = parEspaces(v);
      if (cote) faire(bords[COTES.indexOf(cote as 'top')]!, v); else quatre(mots)?.forEach((m, i) => faire(bords[i]!, m));
    };
    // « translate », « rotate », « scale », puis « transform » : le CSS les applique dans cet ordre, quel que soit celui des règles.
    const forme: Record<'translate' | 'rotate' | 'scale' | 'transform', EtapeDeTransformation[]> = { translate: [], rotate: [], scale: [], transform: [] };
    let formeEcrite = '';
    const barre: { largeur?: string; ancienne?: string; curseur?: CouleurJ; piste?: CouleurJ } = {};
    const couleurDuFond = (v: string) => (v === 'none' ? ([0, 0, 0, 0] as CouleurJ) : parEspaces(v).map((m) => couleur(m, h.c)).find(Boolean));
    let tailles: string[] | undefined, places: string[] | undefined;
    let cellule = false, placeEnHauteur = '';
    let repetitions: ('r' | 'x' | 'y' | 'n')[] | undefined;
    let tailleExplicite = false, placeExplicite = false, repExplicite = false;
    let taillesMasque: string | undefined, placeMasque: string | undefined;
    // La couche de l'image de fond SVG (« fi ») : sa taille et sa place s'y lisent.
    let rangIcone: number | undefined;
    const rangUrl = (v: string) => Math.max(0, parVirgules(v).findIndex((c) => /url\(/i.test(c)));
    const photo = (url: string) => this.fichiers?.photo(url);
    // « stroke-opacity » vaut pour la couleur du trait, que « stroke » vienne avant ou après elle.
    let trait: CouleurJ | undefined, opaciteDuTrait = 1;
    const teinterLeTrait = () => { if (trait) s.st = [trait[0], trait[1], trait[2], arrondir(trait[3] * opaciteDuTrait)]; };
    for (const [p, v] of decl) {
      propriete = p; valeur = v;
      switch (p) {
        case 'background-size': tailles = parVirgules(v); tailleExplicite = true; break;
        case 'background-position': places = parVirgules(v); placeExplicite = true; break;
        case 'background-repeat': repetitions = parVirgules(v).map(lireRepetitionFond); repExplicite = true; break;
        case 'background-clip': case '-webkit-background-clip': if (/\btext\b/i.test(v)) s.bct = true; else delete s.bct; break;
        case 'stroke': { const c = v === 'none' ? [0, 0, 0, 0] as CouleurJ : couleur(v, h.c); if (c) { trait = c; teinterLeTrait(); } break; }
        case 'stop-color': { const c = couleur(v, h.c); if (c) s.fl = c; break; }
        case 'fill': { const c = v === 'none' ? [0, 0, 0, 0] as CouleurJ : couleur(v, h.c); if (c) s.fl = c; break; }
        case 'vector-effect': if (v === 'non-scaling-stroke') s.ve = true; else delete s.ve; break;
        case 'stroke-width': { const n = parseFloat(v); if (!Number.isNaN(n)) s.sw = n; break; }
        case 'stroke-opacity': { const n = parseFloat(v); if (!Number.isNaN(n)) { opaciteDuTrait = v.trim().endsWith('%') ? n / 100 : n; teinterLeTrait(); } break; }
        case 'order': s.or = Number(v) || 0; break;
        case 'pointer-events': if (v === 'none') s.pe = true; else delete s.pe; break;
        case 'text-decoration': case 'text-decoration-line':
          if (/\bunderline\b/.test(v)) s.td = 'u'; else if (/\bline-through\b/.test(v)) s.td = 'b'; else delete s.td;
          if (p === 'text-decoration-line') break;
          delete s.tdc; delete s.tds; delete s.tde;
          for (const mot of parEspaces(v)) {
            if (/^(underline|line-through|overline|none|solid|auto|from-font|inherit|initial|unset|blink)$/.test(mot)) continue;
            const genre = STYLES_DU_TRAIT[mot], m = genre ? undefined : mesure(mot, { ...contexte0, taille: h.t }), c = genre || m ? undefined : couleur(mot, h.c);
            if (genre) s.tds = genre; else if (m?.p !== undefined) s.tde = m.p; else if (c) s.tdc = c;
          }
          break;
        case 'text-decoration-style': { const genre = STYLES_DU_TRAIT[v]; if (genre) s.tds = genre; else delete s.tds; break; }
        case 'text-decoration-color': { const c = couleur(v, h.c); if (c) s.tdc = c; else delete s.tdc; break; }
        case 'text-decoration-thickness': { const m = mesure(v, { ...contexte0, taille: h.t }); if (m?.p !== undefined) s.tde = m.p; else delete s.tde; break; }
        case 'text-underline-offset': { const m = mesure(v, { ...contexte0, taille: h.t }); if (m?.p !== undefined) s.uo = m.p; else delete s.uo; break; }
        case 'text-indent': { const m = mesure(v, { ...contexte0, taille: h.t }); if (m?.p) h.ti = arrondir(m.p); else delete h.ti; break; }
        case 'text-wrap': case 'text-wrap-style': if (/\bbalance\b/.test(v)) h.ba = true; else delete h.ba; break;
        case 'hyphens': case '-webkit-hyphens': if (v === 'auto') h.hy = true; else delete h.hy; break;
        case 'display': {
          if (v === 'none') { s.d = 'none'; break; }
          // La boîte s'efface : ses enfants se rangent dans celle d'au-dessus. Sous Windows, elle reste une boîte simple.
          if (v === 'contents') { s.d = 'contents'; delete s.ix; break; }
          cellule = v === 'table-cell';
          if (v === 'table' || v === 'inline-table') { s.d = 'table'; if (v === 'table') delete s.ix; else s.ix = true; break; }
          if (v === 'table-row') { s.d = 'rangee'; delete s.ix; break; }
          // Un groupe de rangées (« thead », « tbody ») n'a pas de boîte à lui : ses rangées sont celles du tableau.
          if (/^table-(row|header|footer)-group$/.test(v)) { s.d = 'contents'; delete s.ix; break; }
          if (v === 'table-column' || v === 'table-column-group') { s.d = 'none'; break; }
          if (v === 'inline-flex') { s.d = 'flex'; s.ix = true; }
          else if (v === 'inline-grid') { s.d = 'grid'; s.ix = true; }
          else if (v === 'inline' || v === 'inline-block') { s.d = 'block'; s.ix = true; }
          else if (v === 'flex' || v === 'grid') { s.d = v; delete s.ix; }
          else { s.d = 'block'; delete s.ix; }
          break;
        }
        case 'flex-direction': s.col = v.startsWith('column'); if (v.endsWith('-reverse')) s.rv = true; else delete s.rv; break;
        case 'flex-wrap': s.wr = v.startsWith('wrap'); if (v === 'wrap-reverse') s.wv = true; else delete s.wv; break;
        case 'flex-flow': { const m = parEspaces(v); s.col = m.some((x) => x.startsWith('column')); s.wr = m.some((x) => x.startsWith('wrap')); if (m.some((x) => /^(row|column)-reverse$/.test(x))) s.rv = true; else delete s.rv; if (m.includes('wrap-reverse')) s.wv = true; else delete s.wv; break; }
        case 'justify-content': s.jc = FLEX[v] ?? 's'; break;
        case 'align-items': s.ai = FLEX[v] ?? 'x'; break;
        case 'justify-items': s.ji = FLEX[v] ?? 'x'; break;
        case 'align-content': s.ac = FLEX[v] ?? 'x'; break;
        case 'place-items': { const m = parEspaces(v); s.ai = FLEX[m[0]] ?? 'x'; s.ji = FLEX[m[1] ?? m[0]] ?? 'x'; break; }
        case 'place-content': { const m = parEspaces(v); s.ac = FLEX[m[0]] ?? 'x'; s.jc = FLEX[m[1] ?? m[0]] ?? 's'; break; }
        case 'align-self': s.as = FLEX[v] ?? 'x'; break;
        case 'justify-self': s.js = FLEX[v] ?? 'x'; break;
        case 'gap': case 'grid-gap': { const m = parEspaces(v); ecart(0, m[0]!); ecart(1, m[1] ?? m[0]!); break; }
        case 'row-gap': ecart(0, v); break;
        case 'column-gap': ecart(1, v); break;
        // « grid-template: 60px auto minmax(0, 1fr) / 1fr 2fr » : les rangées, puis les colonnes (sans noms de zones).
        case 'grid-template': {
          const [rangees, colonnes] = v.split('/').map((x) => x.trim());
          if (/["']/.test(v) || rangees === undefined) break;
          s.ro = lirePistes(rangees, ctx);
          if (colonnes) s.co = lirePistes(colonnes, ctx); else delete s.co;
          break;
        }
        case 'break-before': case 'break-after': case 'break-inside': case 'page-break-before': case 'page-break-after': case 'page-break-inside': {
          const n = p.endsWith('before') ? 1 : p.endsWith('after') ? 2 : 4;
          s.pj = ((s.pj ?? 0) & ~n) | ((n === 4 ? /^avoid(-page)?$/ : /^(page|always|left|right|recto|verso|all)$/).test(v) ? n : 0);
          if (!s.pj) delete s.pj;
          break;
        }
        case 'column-count': if (Number(v) > 0) s.cn = Number(v); else delete s.cn; break;
        case 'column-width': { const m = lg(v)?.p; if (m) s.cw = m; else delete s.cw; break; }
        case 'columns': { delete s.cn; delete s.cw; for (const m of parEspaces(v)) { if (/^\d+$/.test(m)) s.cn = Number(m); else { const l = lg(m)?.p; if (l) s.cw = l; } } break; }
        case 'border-spacing': { const m = parEspaces(v).map((x) => mesure(x, ctx)?.p ?? 0); s.es = [m[0] ?? 0, m[1] ?? m[0] ?? 0]; break; }
        case 'border-collapse': if (v === 'collapse') s.cl = true; else delete s.cl; break;
        case 'table-layout': if (v === 'fixed') s.tf = true; else delete s.tf; break;
        case 'vertical-align': placeEnHauteur = v; break;
        // « scrollbar-width » et « scrollbar-color » passent devant « ::-webkit-scrollbar », comme dans un navigateur.
        case 'scrollbar-width': barre.largeur = v; break;
        case PROPRIETES_DE_BARRE.largeur: barre.ancienne = v; break;
        case PROPRIETES_DE_BARRE.curseur: case PROPRIETES_DE_BARRE.piste: { const c = couleurDuFond(v); if (c) barre[p === PROPRIETES_DE_BARRE.curseur ? 'curseur' : 'piste'] = c; break; }
        case 'grid-template-columns': s.co = lirePistes(v, ctx); break;
        case 'grid-template-rows': s.ro = lirePistes(v, ctx); break;
        // Les rangées créées au fil des cases, et le placement serré (« dense ») qui comble les trous.
        case 'grid-auto-rows': if (v === 'auto') delete s.ra; else s.ra = lirePistes(v, ctx); break;
        case 'grid-auto-flow': if (/\bdense\b/.test(v)) s.dn = true; else delete s.dn; break;
        case 'grid-column': case 'grid-row': placerDansLaGrille(s, p, v); break;
        // « grid-area: 1 / 3 / 2 / 4 » : la rangée et la colonne du début, puis celles de la fin. Un nom de zone n'est pas une place.
        case 'grid-area': {
          const [rang, colonne, rangFin, colonneFin] = v.split('/').map((x) => x.trim());
          if (!/^(auto|span\s+\d+|-?\d+)$/.test(rang ?? '')) break;
          placerDansLaGrille(s, 'grid-row', [rang!, ...(rangFin !== undefined ? [rangFin] : [])].join(' / '));
          placerDansLaGrille(s, 'grid-column', [colonne ?? 'auto', ...(colonneFin !== undefined ? [colonneFin] : [])].join(' / '));
          break;
        }
        // Le haut peut ajouter la zone sûre de l'iPhone (« env(safe-area-inset-top) ») : pz, lue à l'écran.
        case 'padding': {
          const q = quatre(parEspaces(v).map(lg));
          if (q && q.every((x) => x !== undefined)) q.forEach((x, cote) => poserInterieur(s, cote, x!));
          break;
        }
        case 'padding-top': case 'padding-right': case 'padding-bottom': case 'padding-left': {
          const m = lg(v);
          const cote = COTES.indexOf(p.slice(8) as 'top');
          if (m) poserInterieur(s, cote, m);
          break;
        }
        case 'margin': { const q = quatre(parEspaces(v).map(mg)); if (q && q.every((x) => x !== undefined)) s.ma = q as [Marge, Marge, Marge, Marge]; break; }
        case 'margin-top': case 'margin-right': case 'margin-bottom': case 'margin-left': { const m = mg(v); if (m !== undefined) { s.ma ??= [{ p: 0 }, { p: 0 }, { p: 0 }, { p: 0 }]; s.ma[COTES.indexOf(p.slice(7) as 'top')] = m; } break; }
        // Les côtés logiques : de gauche à droite et de haut en bas, comme toutes les langues du projet.
        case 'margin-block': case 'margin-inline': case 'padding-block': case 'padding-inline': {
          const [debut, fin] = parEspaces(v).map(p.startsWith('margin') ? mg : lg) as (Marge | undefined)[];
          const suite = fin ?? debut;
          const [i, j] = p.endsWith('block') ? [0, 2] : droite ? [1, 3] : [3, 1];
          if (debut === undefined || suite === undefined) break;
          if (p.startsWith('margin')) { s.ma ??= [{ p: 0 }, { p: 0 }, { p: 0 }, { p: 0 }]; s.ma[i!] = debut; s.ma[j!] = suite; }
          else { poserInterieur(s, i!, debut as Mesure); poserInterieur(s, j!, suite as Mesure); }
          break;
        }
        case 'box-sizing': boiteAuBord = v === 'border-box'; break;
        case 'width': case 'height': case 'min-width': case 'min-height': {
          // « width: anchor-size(width) » : ce qui s'ajoute à la taille de l'élément nommé se lit comme une mesure ordinaire.
          const champ = ({ width: 'la', height: 'ha', 'min-width': 'lm', 'min-height': 'hm' } as const)[p as 'width'], ancre = TAILLE_ANCRE.exec(v);
          if (s.xs) delete s.xs[champ];
          if (ancre) {
            const m = lg(v.replace(TAILLE_ANCRE, '0px'));
            if (m) { s[champ] = m; (s.xs ??= {})[champ] = /^(width|inline)$/i.test(ancre[2]!) ? 'l' : 'h'; if (ancre[1]) nomDirect = ancre[1]; }
            if (p === 'width') delete s.lk;
            break;
          }
          if (p === 'min-width') { if (v === 'auto') delete s.lm; else { const m = lg(v); if (m) s.lm = m; } break; }
          if (p === 'min-height') { if (v === 'auto') delete s.hm; else { const m = lg(v); if (m) s.hm = m; } break; }
          const [taille, mini, maxi] = p === 'width' ? (['la', 'lm', 'lM'] as const) : (['ha', 'hm', 'hM'] as const);
          if (p === 'width') { if (v === 'max-content') s.lk = 'm'; else if (v === 'fit-content') s.lk = 'f'; else delete s.lk; }
          if (v === 'auto' || v.endsWith('content')) { delete s[taille]; break; }
          // « min(760px, 100%) » : 100 %, au plus 760 ; « max(200px, 50%) » : 50 %, au moins 200.
          const borne = /^(min|max)\((.*)\)$/is.exec(v);
          const deux = borne ? parVirgules(borne[2]).map((x) => lg(enCalcul(x))) : [];
          const pourcent = deux.find((m) => m?.c !== undefined && m.p === undefined);
          const fixe = deux.find((m) => m && m.c === undefined);
          if (borne && deux.length === 2 && pourcent && fixe) {
            s[taille] = pourcent;
            const cote = borne[1].toLowerCase() === 'min' ? maxi : mini;
            const avant = s[cote];
            const plus = (m: Mesure) => m.c === undefined && m.v === undefined && m.w === undefined && m.zt === undefined;
            s[cote] = avant && plus(avant) && plus(fixe) ? { p: cote === maxi ? Math.min(avant.p ?? 0, fixe.p ?? 0) : Math.max(avant.p ?? 0, fixe.p ?? 0) } : fixe;
            break;
          }
          const m = lg(v);
          if (m) s[taille] = m;
          break;
        }
        case 'max-width': { if (v === 'none') delete s.lM; else { const m = lg(v); if (m) s.lM = m; } break; }
        case 'max-height': { if (v === 'none') delete s.hM; else { const m = lg(v); if (m) s.hM = m; } break; }
        case 'position':
          if (v === 'absolute' || v === 'fixed') s.ab = true; else delete s.ab;
          if (v === 'fixed') s.fx = true; else delete s.fx;
          if (v === 'relative') s.re = true; else delete s.re;
          if (v === 'sticky' || v === '-webkit-sticky') s.sk = {}; else delete s.sk;
          break;
        case 'top': cote('to', v); break;
        case 'right': cote('ri', v); break;
        case 'bottom': cote('bo', v); break;
        case 'left': cote('le', v); break;
        case 'inset': { const q = quatre(parEspaces(v)); if (q) (['to', 'ri', 'bo', 'le'] as const).forEach((k, i) => { delete s[k]; cote(k, q[i]!); }); break; }
        case 'inset-inline': case 'inset-block': { const [d, f = d] = parEspaces(v); const [un, deux] = p.endsWith('inline') ? (droite ? ['ri', 'le'] as const : ['le', 'ri'] as const) : (['to', 'bo'] as const); cote(un, d!); cote(deux, f!); break; }
        case 'anchor-name': { const n = parVirgules(v)[0]!.trim(); if (n.startsWith('--')) s.nx = n; else delete s.nx; break; }
        case 'position-anchor': if (v.startsWith('--')) s.xa = v; else delete s.xa; break;
        case 'z-index': if (v === 'auto') delete s.z; else s.z = Number(v); break;
        case 'flex': {
          if (v === 'none') { s.fg = 0; s.fs = 0; delete s.fb; break; }
          if (v === 'auto') { s.fg = 1; s.fs = 1; delete s.fb; break; }
          const m = parEspaces(v);
          if (/^[\d.]+$/.test(m[0])) {
            s.fg = Number(m[0]);
            s.fs = m[1] !== undefined && /^[\d.]+$/.test(m[1]) ? Number(m[1]) : 1;
            const base = m.find((x, i) => i > 0 && !/^[\d.]+$/.test(x));
            if (base && base !== 'auto') { const b = lg(base); if (b) s.fb = b; } else if (base === 'auto') delete s.fb; else s.fb = { c: 0 };
          } else { const b = lg(m[0]); if (b) s.fb = b; s.fg = 1; s.fs = 1; }
          break;
        }
        case 'flex-grow': s.fg = Number(v); break;
        case 'flex-shrink': s.fs = Number(v); break;
        case 'flex-basis': if (v === 'auto') delete s.fb; else { const b = lg(v); if (b) s.fb = b; } break;
        case 'background': {
          // Le raccourci donne aussi la taille, la place et la répétition de chaque couche : une règle plus loin qui ne change que
          // l'image (« background-image ») les garde, comme dans un navigateur.
          const morceaux = parVirgules(v);
          const lues = morceaux.map((c) => placeEtTaille(c, ctx));
          tailles = lues.map((l) => l.taille ?? 'auto');
          places = lues.map((l) => l.place ?? '0% 0%');
          repetitions = morceaux.map((c) => lireRepetitionFond(effacerDegradesCss(c)));
          tailleExplicite = false; placeExplicite = false; repExplicite = false;
          if (/\btext\b/i.test(effacerDegradesCss(v))) s.bct = true; else delete s.bct;
          const f = lireFond(v, ctx, photo); if (f) s.fo = f;
          const i = this.imageDeFond(v); if (i !== undefined) { s.fi = i; rangIcone = rangUrl(v); } else { delete s.fi; rangIcone = undefined; }
          break;
        }
        case 'background-color': { const c = couleur(v, h.c); if (!c) illisible(v); if (c) s.fo = c[3] === 0 ? [] : [...(s.fo ?? []).filter((x) => !x.c), { c }].sort((a, b) => (a.c ? 0 : 1) - (b.c ? 0 : 1)); break; }
        case 'background-image': { const f = lireFond(v, ctx, photo); if (f) s.fo = [...(s.fo ?? []).filter((x) => x.c), ...f]; const i = this.imageDeFond(v); if (i !== undefined) { s.fi = i; rangIcone = rangUrl(v); } else { delete s.fi; rangIcone = undefined; } break; }
        case 'border-radius': {
          const q = quatre(parEspaces(v.split('/')[0]!).map(lg));
          if (v.includes('/')) dire(`border-radius: ${v}`, 'un coin est rond, jamais ovale : le premier rayon seul sert');
          if (q) { s.ar = [0, 0, 0, 0]; q.forEach((m, i) => rayon(i, m)); }
          break;
        }
        case 'border-top-left-radius': case 'border-top-right-radius': case 'border-bottom-right-radius': case 'border-bottom-left-radius': {
          s.ar ??= [0, 0, 0, 0];
          rayon({ 'border-top-left-radius': 0, 'border-top-right-radius': 1, 'border-bottom-right-radius': 2, 'border-bottom-left-radius': 3 }[p]!, lg(parEspaces(v)[0]!));
          break;
        }
        case 'outline': contour = lireBord(v); contour.trait &&= parEspaces(v).some(m => TRAIT.test(m)); break;
        case 'outline-style': contour.trait = unTrait(v, v); break;
        case 'outline-width': contour.e = epaisseur(v) ?? 3; break;
        case 'outline-color': { const c = couleur(v, h.c); if (c) contour.c = c; break; }
        case 'outline-offset': retrait = lg(v)?.p ?? 0; break;
        case 'border': { const b = lireBord(v); bords.forEach((_, i) => { bords[i] = { ...b }; }); break; }
        case 'border-top': case 'border-right': case 'border-bottom': case 'border-left': bords[COTES.indexOf(p.slice(7) as 'top')] = lireBord(v); break;
        case 'border-inline': case 'border-block': for (const i of p.endsWith('block') ? [0, 2] : [1, 3]) bords[i] = lireBord(v); break;
        case 'border-color': case 'border-top-color': case 'border-right-color': case 'border-bottom-color': case 'border-left-color':
          lesBords(v, (b, m) => { const c = couleur(m, h.c); if (c) b.c = c; else illisible(m); }); break;
        case 'border-width': case 'border-top-width': case 'border-right-width': case 'border-bottom-width': case 'border-left-width':
          lesBords(v, (b, m) => { const e = epaisseur(m); if (e !== undefined) b.e = e; }); break;
        case 'border-style': case 'border-top-style': case 'border-right-style': case 'border-bottom-style': case 'border-left-style':
          lesBords(v, (b, m) => { b.trait = unTrait(m, `${p}: ${v}`); b.tirets = tirets(m); }); break;
        case 'box-shadow': {
          if (v === 'none') { delete s.om; break; }
          s.om = parVirgules(v).flatMap((couche): Ombre[] => {
            const mots = parEspaces(couche);
            const n = mots.map(lg).filter((m): m is Mesure => m?.p !== undefined).map((m) => m.p!);
            const c = mots.map((m) => couleur(m, h.c)).find(Boolean);
            if (n.length < 2 || !c) return [];
            return [{ x: n[0], y: n[1], f: n[2] ?? 0, e: n[3] ?? 0, c, ...(mots.includes('inset') ? { i: true } : {}) }];
          });
          break;
        }
        case 'clip-path': {
          const m = /^polygon\((.*)\)$/is.exec(v);
          if (m) {
            const points = parVirgules(m[1]).map((pt) => parEspaces(pt).map(lg));
            if (points.every((pt) => pt.length >= 2 && pt[0] && pt[1])) s.po = points.map((pt) => [pt[0]!, pt[1]!]);
          } else {
            const contour = contourEnPoints(v, lg);
            if (contour) s.po = contour; else { delete s.po; if (v !== 'none') this.noter(`clip-path: ${v}`, 'cette forme n\'est pas lue'); }
          }
          break;
        }
        case 'caret-color': { const c = couleur(v, h.c); if (c) s.cr = c; else delete s.cr; break; }
        case 'opacity': s.op = parseFloat(v); break;
        case 'visibility': if (v === 'hidden') s.cach = true; else delete s.cach; break;
        case 'overflow': case 'overflow-y': case 'overflow-x': {
          // « overflow-x: auto » : la rangée défile de gauche à droite (sx) ; « overflow-y » ou « overflow » : de haut en bas.
          if (v === 'hidden' || v === 'clip') { s.oh = true; delete s.sc; delete s.sx; }
          else if ((v === 'auto' || v === 'scroll') && p === 'overflow-x') { s.sx = true; delete s.oh; }
          else if (v === 'auto' || v === 'scroll') { s.sc = true; delete s.oh; }
          else if (v === 'visible') { delete s.oh; delete s.sc; delete s.sx; }
          break;
        }
        // Deux mots : le premier pour la hauteur, le second pour la largeur ; seule une rangée s'accroche.
        case 'scroll-snap-align': { const par = ({ start: 's', center: 'c', end: 'e' } as const)[v.split(/\s+/).at(-1)!]; if (par) s.sa = par; else delete s.sa; break; }
        // Au bout de son défilement, la zone garde le geste pour elle. iOS, macOS et Windows ne font déjà pas suivre la page.
        case 'overscroll-behavior': case 'overscroll-behavior-y':
          if (this.courant.os === 'android' && /^(contain|none)$/.test(v.split(/\s+/).at(-1)!)) s.rd = true; else delete s.rd;
          break;
        case 'text-overflow': s.el = v === 'ellipsis'; break;
        // « -webkit-line-clamp: 3 » : le texte s'arrête à trois lignes, avec des points de suspension.
        // « aspect-ratio: 3 / 2 » : la hauteur suit la largeur (rt = largeur / hauteur).
        case 'aspect-ratio': {
          const r = /^\s*([\d.]+)\s*(?:\/\s*([\d.]+))?\s*$/.exec(v.replace(/^auto\s+/, ''));
          if (r && Number(r[1]) > 0 && (r[2] === undefined || Number(r[2]) > 0)) s.rt = arrondir(Number(r[1]) / Number(r[2] ?? 1)); else delete s.rt;
          break;
        }
        case 'object-fit': if (v === 'cover' || v === 'contain') s.of = v; else delete s.of; break;
        case 'object-position': { const o = placeFond(v, ctx); if (o.x.c === 50 && o.y.c === 50) delete s.oj; else if (o.x.c !== undefined && o.y.c !== undefined) s.oj = [arrondir(o.x.c / 100), arrondir(o.y.c / 100)]; break; }
        case 'cursor': { const c = parVirgules(v).at(-1)!.trim(); if (CURSEURS.has(c)) s.cu = c; else delete s.cu; break; }
        case 'user-select': case '-webkit-user-select': if (v === 'text' || v === 'all') s.se = true; else delete s.se; break;
        case 'mask-size': case '-webkit-mask-size': taillesMasque = parVirgules(v)[0]?.trim(); break;
        case 'mask-position': case '-webkit-mask-position': placeMasque = parVirgules(v)[0]?.trim(); break;
        case '-webkit-line-clamp': case 'line-clamp': {
          const n = Number.parseInt(v, 10);
          if (n > 0) s.lc = n; else delete s.lc;
          break;
        }
        case 'transform': {
          const { etapes, horsDuPlan } = etapesDeTransform(v, lg, angleCss, facteur);
          for (const nom of horsDuPlan) dire(`transform: ${v}`, `le dessin déplace, tourne, incline et change la taille dans le plan : « ${nom}() » n'est pas repris`);
          forme.transform = etapes; formeEcrite = `transform: ${v}`;
          break;
        }
        case 'filter': {
          const { etapes, inconnues } = lireFiltresCss(v, ctx.taille, (c) => couleur(c, ctx.courante), ctx.courante, true);
          for (const inc of inconnues) dire(`filter: ${inc}`, `« ${inc} » n'est pas repris dans « filter »`);
          if (etapes.length) s.ft = etapes; else delete s.ft;
          break;
        }
        case 'mix-blend-mode': {
          const mode = lireModeFusionCss(v);
          if (mode === null) delete s.mb;
          else if (mode) s.mb = mode;
          else dire(`mix-blend-mode: ${v}`, 'mode de fusion inconnu');
          break;
        }
        case 'backdrop-filter': case '-webkit-backdrop-filter': {
          const { etapes, inconnues } = lireFiltresCss(v, ctx.taille, (c) => couleur(c, ctx.courante), ctx.courante, false);
          for (const inc of inconnues) dire(`${p}: ${inc}`, `« ${inc} » n'est pas repris dans « ${p} »`);
          const flous = etapes.filter((e) => e.b !== undefined).map((e) => e.b!);
          const autres = etapes.filter((e) => e.b === undefined);
          const rayon = flous.length === 0 ? 0 : flous.length === 1 ? flous[0]! : Math.round(Math.hypot(...flous) * 10000) / 10000;
          if (rayon > 0) s.bl = rayon; else delete s.bl;
          if (autres.length) s.bf = autres; else delete s.bf;
          break;
        }
        // « appearance: auto » : l'allure du système. Un bouton « enfonce » devient son interrupteur ; le reste garde son dessin.
        case 'appearance': if (v === 'auto' && this.courant.os !== 'windows') s.sys = true; else delete s.sys; break;
        // Le vrai verre d'Apple (« Liquid Glass », version 26) : 1 répond au doigt, 2 reste calme (une barre). Ailleurs, le fond et le flou écrits à côté.
        case '-apple-visual-effect': {
          if (!/^-apple-system-glass-material/.test(v)) { delete s.lg; break; }
          if (this.courant.os === 'ios' || this.courant.os === 'macos') s.lg = /subdued/.test(v) ? 2 : 1;
          break;
        }
        case 'scale': { const [x, y = x] = parEspaces(v).map(facteur); forme.scale = x === undefined || y === undefined ? [] : [{ g: 'e', x, y }]; break; }
        case 'translate': { const [x, y] = v === 'none' ? [] : parEspaces(v).map(lg); forme.translate = x || y ? [{ g: 't', x, y }] : []; break; }
        case 'transform-origin': { const o = placeFond(v, ctx); s.oo = [o.x.c ?? 0, o.y.c ?? 0]; pointFixe = [o.x, o.y]; break; }
        case 'rotate': { const a = angleCss(v.trim()); forme.rotate = a === undefined ? [] : [{ g: 'r', a }]; break; }
        case 'transition': case 'transition-duration': case 'transition-timing-function': case 'transition-delay': case 'transition-property':
          (transitions ??= new Transitions()).lire(p, parVirgules(v).map(x => parEspaces(x.trim())));
          if (this.suitLeDefilement && p !== 'transition-property' && p !== 'transition-delay') { const t = transitionDe(p, v, s.tn); if (t) s.tn = t; else delete s.tn; } break;
        case 'mask': case '-webkit-mask': case 'mask-image': case '-webkit-mask-image': {
          const ic = this.imageDeFond(v, true);
          if (ic !== undefined) { s.ic = ic; delete s.mk; }
          // « mask: url(…) center / 16px 16px no-repeat » : la place et la taille suivent l'adresse.
          if (p.endsWith('mask')) {
            const [place = '', taille] = (parVirgules(v)[0] ?? '').replace(/url\((?:"[^"]*"|'[^']*'|[^)]*)\)/i, '').replace(/\b(?:(?:no-)?repeat(?:-[xy])?|round|space|(?:border|padding|content)-box|alpha|luminance|match-source|add)\b/g, '').split('/').map((x) => x.trim());
            placeMasque = place || undefined; taillesMasque = taille || undefined;
          }
          // « mask-image: radial-gradient(…) » : le fond s'efface là où le dégradé est transparent.
          else if (/^(?:-webkit-)?(?:repeating-)?(?:radial|linear|conic)-gradient\(/i.test(v.trim())) { const m = lireFond(v, ctx)?.find((f) => f.r || f.l || f.co); if (m) s.mk = m; }
          else if (v.trim() === 'none') { delete s.ic; delete s.mk; }
          break;
        }
      }
    }
    if (contour.trait && contour.e > 0 && (contour.c ?? h.c)[3] > 0) {
      s.anneau = [contour.e, retrait, ...(contour.c ?? h.c)];
      this.contours = true;
    }
    if (transitions) s.pas = transitions.resultat(COURBES);
    // « background-size », « background-position » et « background-repeat » : une valeur par couche, la première pour celle du dessus.
    const couches = [...(s.fo ?? [])].reverse().filter((f) => !f.c);
    couches.forEach((f, i) => {
      const taille = tailles?.[i % tailles.length], place = places?.[i % places.length], rep = repetitions?.[i % repetitions.length];
      if (f.im) {
        if (taille) { delete f.im.s; delete f.im.w; delete f.im.h; Object.assign(f.im, tailleFond(taille, ctx)); }
        if (place) Object.assign(f.im, placeFond(place, ctx));
        const rFinale = rep ?? f.im.rp ?? 'r';
        if (rFinale === 'n' || f.im.s === 'cover') delete f.im.rp;
        else f.im.rp = rFinale;
      } else if ((f.l || f.r || f.co) && (tailleExplicite || placeExplicite || repExplicite)) {
        const rFinale = rep ?? f.t?.rp ?? 'r';
        const t = f.t ?? { x: { c: 0 }, y: { c: 0 } };
        if (tailleExplicite && taille) {
          delete t.w; delete t.h;
          if (taille !== 'auto') {
            const tf = tailleFond(taille, ctx);
            if (tf.s === 'cover' || tf.s === 'contain') { t.w = { c: 100 }; t.h = { c: 100 }; }
            else Object.assign(t, tf);
          }
        }
        if (placeExplicite && place) Object.assign(t, placeFond(place, ctx));
        if (rFinale === 'n') delete t.rp; else t.rp = rFinale;
        const auRepos = !t.w && !t.h && (t.x.p ?? 0) === 0 && (t.x.c ?? 0) === 0 && (t.y.p ?? 0) === 0 && (t.y.c ?? 0) === 0;
        if (auRepos && !placeExplicite) delete f.t;
        else f.t = t;
      }
    });
    // L'icône d'un masque : à sa taille, à sa place ; sans taille donnée, elle remplit la boîte.
    const placeDuMasque = s.ic !== undefined && s.fi === undefined && taillesMasque && !/^(auto|contain|cover|100%( 100%)?)$/.test(taillesMasque)
      ? { n: '', ...tailleFond(taillesMasque, ctx), ...placeFond(placeMasque ?? '0% 0%', ctx) } : undefined;
    // L'image de fond SVG : sa taille, sa place et sa répétition, si le CSS en donne. Sans taille, elle tient entière dans la boîte (« contain »).
    delete s.fip;
    if (placeDuMasque) s.fip = placeDuMasque;
    if (s.fi !== undefined && rangIcone !== undefined) {
      const taille = tailles?.[rangIcone % tailles.length], place = places?.[rangIcone % places.length], rep = repetitions?.[rangIcone % repetitions.length];
      const donnee = (taille !== undefined && taille !== 'auto') || (place !== undefined && place !== '0% 0%') || (repExplicite && rep !== undefined && rep !== 'n');
      if (donnee) {
        const t = taille && taille !== 'auto' ? tailleFond(taille, ctx) : {};
        const rFinale = rep ?? 'r';
        s.fip = { n: '', ...(t.s || t.w || t.h ? t : { s: 'contain' as const }), ...(place ? placeFond(place, ctx) : { x: { c: 0 }, y: { c: 0 } }), ...(rFinale !== 'n' && t.s !== 'cover' ? { rp: rFinale } : {}) };
      }
    }
    // Une cellule : sa place dans la hauteur de sa rangée ; sa largeur vient de sa colonne, une limite ne la rétrécit pas.
    if (cellule && s.d === 'block') {
      if (placeEnHauteur === 'middle') s.cv = true; else if (placeEnHauteur === 'bottom') s.cb = true;
      delete s.lM;
    }
    // Des colonnes de journal : dans une boîte ordinaire seulement, et une ligne d'écart entre elles si le CSS n'en dit rien.
    if (s.cn || s.cw) { if (s.d && s.d !== 'block') { delete s.cn; delete s.cw; } else if (s.gc === undefined && !s.gm) s.gc = h.t; }
    if (s.d === 'table') { if (!s.la && !s.lk) s.lk = 'f'; } else { delete s.es; delete s.cl; delete s.tf; }
    // « sticky » sans haut donné ne s'arrête nulle part : c'est un élément ordinaire.
    if (s.sk) { if (s.to) { s.sk = s.to; for (const k of ['to', 'ri', 'bo', 'le'] as const) delete s[k]; } else delete s.sk; }
    // En pixels quand la boîte a une taille connue ; une part de son plus petit côté, pour un coin rond.
    const [large, haute] = [s.la, s.ha].map((m) => (m && Object.keys(m).every((k) => k === 'p') ? m.p : undefined));
    rayonsEnPart.forEach((part, i) => {
      if (part === undefined || !s.ar) return;
      if (large !== undefined && haute !== undefined) s.ar[i] = arrondir((Math.min(large, haute) * part) / 100);
      else if ([...this.declareesParLeProjet].some((d) => d.includes('radius') && d.includes(`${part}%`))) this.noter(`border-radius: ${part}%`, 'un arrondi en pour cent se calcule sur une boîte dont la largeur et la hauteur sont données en pixels ; « 50% » marche toujours');
    });
    const { approche, ...transformation } = composer([...forme.translate, ...forme.rotate, ...forme.scale, ...forme.transform]);
    Object.assign(s, transformation);
    if (approche && this.declareesParLeProjet.has(formeEcrite)) this.noter(formeEcrite, 'un déplacement en part de l’élément, écrit après une rotation ou une inclinaison, se fait sans elle ; écris-le avant');
    if (pointFixe?.some((m) => m.p)) {
      if (large && haute) s.oo = pointFixe.map((m, i) => arrondir((m.c ?? 0) + ((m.p ?? 0) * 100) / [large, haute][i]!)) as [number, number];
      else this.noter('transform-origin', 'un point fixe en pixels demande une largeur et une hauteur en pixels ; sinon, donne-le en part de l’élément (« 50% 100% », « bottom »)');
    }
    // Des tirets seulement quand les quatre bords sont pareils ; sinon, un trait plein.
    delete s.bt;
    if (bords[0]!.tirets && bords.every((b) => b.trait && b.e > 0 && b.tirets === bords[0]!.tirets && b.e === bords[0]!.e && JSON.stringify(b.c) === JSON.stringify(bords[0]!.c))) s.bt = bords[0]!.tirets;
    else for (const b of bords) if (b.tirets && b.trait && b.e > 0) { dire(`border-style: ${b.tirets === 't' ? 'dashed' : 'dotted'}`, 'des côtés différents : le bord est dessiné d\'un trait plein'); break; }
    if (bords.some((b) => b.trait && b.e > 0)) s.bd = bords.map((b) => (b.trait && b.e > 0 ? [b.e, b.c ?? h.c] : null));
    // « box-sizing: content-box », la valeur par défaut : width et height ne comptent ni l'espace intérieur ni le bord.
    // Le moteur mesure au bord : on les ajoute, comme le navigateur.
    if (!boiteAuBord) {
      const pa = s.pa ?? [0, 0, 0, 0];
      const ep = (i: number) => (bords[i]!.trait && bords[i]!.e > 0 ? bords[i]!.e : 0);
      const enLargeur = pa[1] + pa[3] + ep(1) + ep(3), enHauteur = pa[0] + pa[2] + ep(0) + ep(2);
      const ajouter = (m: Mesure | undefined, n: number): Mesure | undefined => (m && n ? { ...m, p: arrondir((m.p ?? 0) + n) } : m);
      for (const k of ['la', 'lm', 'lM'] as const) if (s[k]) s[k] = ajouter(s[k], enLargeur);
      for (const k of ['ha', 'hm', 'hM'] as const) if (s[k]) s[k] = ajouter(s[k], enHauteur);
    }
    if (s.gm?.every((m) => m === null)) delete s.gm;
    if (nomDirect) s.xa = nomDirect;
    if (s.xc?.every((x) => x === null)) delete s.xc;
    if (s.xc) {
      // Sans élément nommé, ou sans « position: fixed » : ce bord ne vaut rien, comme dans un navigateur qui ne le trouve pas.
      if (!(s.fx || s.ab) || !s.xa) { (['to', 'ri', 'bo', 'le'] as const).forEach((k, i) => { if (s.xc![i] !== null) delete s[k]; }); delete s.xc; }
    }
    if (s.xs && (!Object.keys(s.xs).length || !(s.fx || s.ab) || !s.xa)) delete s.xs;
    if (!s.xc && !s.xs) delete s.xa;
    // Le texte : tout est écrit sur chaque élément, l'héritage est déjà fait.
    s.t = h.t; s.g = h.g; s.c = h.tfc ?? h.c;
    if (h.f) s.f = h.f;
    if (h.li !== undefined) s.li = h.li;
    if (h.lp !== undefined) s.lp = h.lp;
    if (h.tr !== undefined) s.tr = h.tr;
    // Sans alignement écrit, une ligne commence du côté où l'on écrit.
    if (!s.td) { delete s.tdc; delete s.tds; delete s.tde; delete s.uo; }
    if (h.ti) s.ti = h.ti;
    if (h.ba) s.ba = true;
    if (h.hy && this.courant.os === 'android') s.hy = true;
    if (h.ta === 'j' && (this.courant.os === 'macos' || this.courant.os === 'ios')) this.noter('text-align: justify', 'le texte d\'une application Apple n\'étire pas ses espaces : il est aligné au début de la ligne');
    if (h.ta) s.ta = h.ta; else if (h.dr) s.ta = 'e';
    if (h.dr) s.dr = true;
    if (h.ev) s.ev = h.ev;
    if (h.cas) s.cas = h.cas;
    if (h.nw) s.nw = true;
    if (h.eg) s.eg = true;
    if (h.cm) s.cm = h.cm;
    if (h.it) s.it = true;
    if (h.nb) s.nb = true;
    if (h.fca) s.fc = true;
    if (s.sx && this.accroche(decl)) s.sp = true;
    const dz = this.auDefilement(decl, s, lg, h.c);
    if (dz) s.dz = dz;
    else { const an = this.arriveeDe(declarations, decl, s, parent, dessin, _defaut); if (an) s.ka = an; }
    // Une barre ne se peint que là où quelque chose défile : une zone ici, la page dans « resolution.fond ».
    const largeurDeBarre = barre.largeur && !/^(auto|initial|unset|revert)$/.test(barre.largeur) ? barre.largeur : (barre.ancienne ?? 'auto');
    if (largeurDeBarre === 'none') s.sn = true;
    if (largeurDeBarre === 'thin') s.baf = true;
    const anciennes: [CouleurJ, CouleurJ] | undefined = barre.curseur || barre.piste ? [barre.curseur ?? GRIS_DE_BARRE, barre.piste ?? [0, 0, 0, 0]] : undefined;
    const couleursDeBarre = (s.sc || s.sx ? h.bac : undefined) ?? anciennes;
    if (couleursDeBarre) s.bac = couleursDeBarre;
    return { style: s, herite: h };
  }

  /**
   * « scroll-snap-type: x mandatory », écrit sur la rangée, ou donné le temps d'une animation : la rangée s'ouvre alors sur l'élément
   * accroché, et on la fait défiler librement ensuite.
   */
  private accroche(decl: [string, string][]): boolean {
    const vaut = (v: string) => /^(x|inline|both)\b/.test(v);
    let oui = false;
    for (const [p, v] of decl) {
      if (p === 'scroll-snap-type') oui = vaut(v);
      else if (p === 'animation' || p === 'animation-name') oui ||= v.split(/[\s,]+/).some((nom) => [...(this.trajets.get(nom)?.etapes.values() ?? [])].some((corps) => corps.split(';').some((d) => /^\s*scroll-snap-type\s*:/.test(d) && vaut(d.slice(d.indexOf(':') + 1).trim()))));
    }
    return oui;
  }

  /**
   * « animation: etirer .4s ease .5s backwards » : chaque étape de « @keyframes » est le style entier de l'élément avec ce qu'elle
   * change. Un départ ou une arrivée qu'elle n'écrit pas est le style de l'élément.
   */
  private arriveeDe(declarations: [string, string][], decl: [string, string][], s: StyleJ, parent: Herite, dessin: { largeur: number; hauteur: number }, defaut: string): StyleJ['ka'] {
    if (!decl.some(([p]) => p === 'animation' || p === 'animation-name')) return undefined;
    let nom = '', reglages: Omit<NonNullable<StyleJ['ka']>, 'e'> = { d: 0 };
    for (const [p, v] of decl) {
      if (p === 'animation') {
        // Plusieurs animations à la fois : la première que le dessin connaît.
        const connues = parVirgules(v).map((x) => parEspaces(x)).filter((m) => m.some((x) => this.trajets.has(x))), mots = connues[0];
        nom = mots?.find((x) => this.trajets.has(x)) ?? '';
        if (connues.length > 1) this.noter('animation', 'plusieurs animations sur le même élément : la première est jouée');
        reglages = mots ? reglagesDAnimation(mots) : { d: 0 };
      } else if (p === 'animation-name') nom = parVirgules(v).find((x) => this.trajets.has(x.trim()))?.trim() ?? '';
      else if (p.startsWith('animation-') && nom) {
        const lu = reglagesDAnimation(p === 'animation-delay' ? ['0s', v] : [v]), quoi = p.slice('animation-'.length);
        if (quoi === 'duration') reglages.d = lu.d;
        else if (quoi === 'delay') { if (lu.r) reglages.r = lu.r; else delete reglages.r; }
        else if (quoi === 'timing-function' && lu.c) reglages.c = lu.c;
        else if (quoi === 'iteration-count' && lu.n !== undefined) reglages.n = lu.n;
        else if (quoi === 'direction' && lu.v) reglages.v = lu.v;
        else if (quoi === 'fill-mode' && lu.f) reglages.f = lu.f;
      }
    }
    if (!nom || reglages.d <= 0) return undefined;
    // Une animation qui ne fait qu'accrocher une rangée n'a rien à jouer (« accroche »).
    if ([...this.trajets.get(nom)!.etapes.values()].every((corps) => corps.split(';').every((d) => !d.trim() || /^\s*scroll-/.test(d)))) return undefined;
    if (this.courant.os === 'windows') { this.noter(`@keyframes ${nom}`, 'Windows ne joue pas les animations d’une page dessinée : l’élément est montré arrivé'); return undefined; }
    const etapes = new Map(this.trajets.get(nom)!.etapes);
    for (const bout of [0, 1]) if (!etapes.has(bout)) etapes.set(bout, '');
    const sans = declarations.filter(([p]) => !p.startsWith('animation'));
    const e = [...etapes].sort((a, b) => a[0] - b[0]).map(([p, corps]) => {
      const siennes = separer(corps, (c) => c === ';').flatMap((d): [string, string][] => { const i = d.indexOf(':'); return i > 0 ? [[d.slice(0, i).trim().toLowerCase(), d.slice(i + 1).replace(/\s*!important\s*$/, '').trim()]] : []; });
      return { p, s: this.appliquerEntier([...sans, ...siennes.filter(([q]) => !q.startsWith('animation'))], parent, dessin, defaut).style };
    });
    const repos = JSON.stringify(s);
    if (e.every((x) => JSON.stringify(x.s) === repos)) return undefined;
    return { ...reglages, e };
  }

  /**
   * « animation: retrecir linear both; animation-timeline: scroll(); animation-range: 0 60px » : ce que l'élément devient entre deux
   * points du défilement. Un départ que l'animation n'écrit pas est le style de l'élément.
   */
  private auDefilement(decl: [string, string][], s: StyleJ, lg: (v: string) => Mesure | undefined, courante: CouleurJ): StyleJ['dz'] {
    const lire = (nom: string) => decl.filter(([p]) => p === nom).at(-1)?.[1];
    if (this.courant.os === 'windows' || !/^scroll\(/.test(lire('animation-timeline') ?? '')) return undefined;
    const nom = parEspaces(lire('animation-name') ?? lire('animation') ?? '').find((m) => this.trajets.has(m));
    const bornes = parEspaces(lire('animation-range') ?? `${lire('animation-range-start') ?? '0'} ${lire('animation-range-end') ?? ''}`).map((m) => (/^-?[\d.]+(px)?$/.test(m) ? parseFloat(m) : NaN));
    if (!nom || bornes.length !== 2 || bornes.some(Number.isNaN) || bornes[1]! <= bornes[0]!) {
      this.noter('animation-timeline: scroll()', "suivre le défilement demande une animation connue et une plage en pixels (« animation-range: 0 60px »)");
      return undefined;
    }
    const lues = (corps: string) => new Map(separer(corps, (c) => c === ';').flatMap((d): [string, string][] => { const i = d.indexOf(':'); return i > 0 ? [[d.slice(0, i).trim().toLowerCase(), d.slice(i + 1).trim()]] : []; }));
    const trajet = this.trajets.get(nom)!, debut = lues(trajet.debut), fin = lues(trajet.fin);
    if (trajet.milieu) this.noter(`@keyframes ${nom}`, 'au défilement, seuls le départ et l’arrivée se lisent (« from », « to »)');
    const dit = (p: string) => debut.has(p) || fin.has(p);
    const paire = <T>(p: string, valeur: (v: string) => T | undefined, repos: T): [T, T] | undefined => (dit(p) ? [valeur(debut.get(p) ?? '') ?? repos, valeur(fin.get(p) ?? '') ?? repos] : undefined);
    const fonction = (nom: string) => (v: string) => new RegExp(`${nom}\\(\\s*([^)]*?)\\s*\\)`, 'i').exec(v)?.[1];
    const echelle = (v: string) => { const f = fonction('scale')(v); return f === undefined ? undefined : facteur(f); };
    const vertical = (v: string) => { const y = fonction('translateY')(v) ?? fonction('translate')(v)?.split(',')[1]; return y === undefined ? (v ? { p: 0 } : undefined) : lg(y.trim()); };
    const op = paire('opacity', (v) => facteur(v), s.op ?? 1);
    const sc = paire('scale', facteur, s.ec?.[0] ?? 1) ?? (/scale\(/i.test(`${debut.get('transform')}${fin.get('transform')}`) ? paire('transform', (v) => echelle(v) ?? (v ? 1 : undefined), s.ec?.[0] ?? 1) : undefined);
    const ty = /translate/i.test(`${debut.get('transform')}${fin.get('transform')}`) ? paire<Mesure>('transform', vertical, s.ty ?? { p: 0 }) : undefined;
    const fo = paire<CouleurJ>(dit('background-color') ? 'background-color' : 'background', (v) => couleur(v, courante), s.fo?.at(-1)?.c ?? [0, 0, 0, 0]);
    const rayon = (v: string) => { const f = fonction('blur')(v); return f === undefined ? undefined : parseFloat(f) || 0; };
    const fl = paire('backdrop-filter', rayon, s.bl ?? 0) ?? paire('-webkit-backdrop-filter', rayon, s.bl ?? 0);
    if (fl && this.courant.os === 'android') this.noter('backdrop-filter', 'sur Android, le flou ne suit pas le défilement : la couleur du fond suit seule');
    const pixels = (p: string) => { const m = /^([\d.]+)px$/.exec(fin.get(p) ?? ''); return m ? Number(m[1]) : undefined; };
    const taille = { ...(pixels('width') !== undefined ? { la: pixels('width') } : {}), ...(pixels('height') !== undefined ? { ha: pixels('height') } : {}) };
    // L'opacité, l'échelle et la place de l'élément sont celles du trajet : son style ne les compte pas une seconde fois.
    if (op) delete s.op;
    if (sc) delete s.ec;
    if (ty) delete s.ty;
    if (fo) delete s.fo;
    if (fl) delete s.bl;
    const origine = placeFond(lire('transform-origin') ?? 'center', { taille: 16, courante } as Contexte);
    return { de: bornes[0]!, a: bornes[1]!, ...(op ? { op } : {}), ...(sc ? { sc } : {}), ...(ty ? { ty } : {}), ...(fo ? { fo } : {}), ...(fl ? { fl } : {}), ...taille, ox: origine.x.c ?? 0, oy: origine.y.c ?? 0 };
  }

  /** Les styles rencontrés : le nom de chacun dans StylesDessines, et son écriture en JSON. */
  get table(): { nom: string; json: string }[] { return [...this.styles].map(([json, nom]) => ({ nom: nom.slice('StylesDessines.'.length), json })); }

  /** Chaque choix nommé : la première variante de chaque style, clair et sombre à part quand la page a les deux. */
  get choixNommes(): { nom: string; themes: { debuts: number[]; styles: string[] }[] }[] {
    const pas = this.aDuSombre ? 2 : 1;
    return [...this.choix].map(([cle, nom]) => {
      const codes = cle.split(' ').map((c) => c.slice('StylesDessines.'.length));
      return {
        nom: nom.slice('StylesDessines.'.length),
        themes: Array.from({ length: pas }, (_, theme) => {
          const siens = codes.filter((_, i) => i % pas === theme);
          const debuts = siens.flatMap((c, i) => (i === 0 || c !== siens[i - 1] ? [i] : []));
          return { debuts, styles: debuts.map((i) => siens[i]!) };
        }),
      };
    });
  }

  /** Le code qui déclare tous les styles rencontrés ; une chaîne par style garde la compilation rapide. */
  swift(): string {
    const lignes = [...this.styles].map(([json, nom]) => `    static let ${nom.slice('StylesDessines.'.length)} = StyleHumalis.lire(#"${json.replaceAll('#', '\\u0023')}"#)`);
    const liste = (l: number[]) => l.map((n) => String(n)).join(', ');
    // Les plages de largeur et le mode sombre que lit varianteHumalis : le même ordre que resoudreVariantes.
    const plages = `enum PlagesDessinees {
    #if os(iOS)
    static let debuts: [CGFloat] = [${liste(this.debutsDesPlages('ios'))}]
    static let hauteurs: [CGFloat] = [${liste(this.debutsDesHauteurs('ios'))}]
    #else
    static let debuts: [CGFloat] = [${this.fenetreLibre ? liste(this.debutsDesPlages('macos')) : '0'}]
    static let hauteurs: [CGFloat] = [${liste(this.debutsDesHauteurs('macos'))}]
    #endif
    static let sombre = ${this.aDuSombre}
    static let orientation = ${this.aDuPortrait}
    static let contraste = ${this.aDuContraste}
    static let couleursForcees = ${this.aDesCouleursForcees}
    static let mouvementReduit = ${this.aDuMouvementReduit}
    static let defilement = ${this.suitLeDefilement}
    static let impression = ${this.aDeLImpression}
    static let imprimable = ${this.imprimable}
}
`;
    const choix = this.choixNommes.map(({ nom, themes }) => `    @MainActor static var ${nom}: StyleHumalis { choixHumalis(${themes.map((t) => `[${t.debuts.join(', ')}], [${t.styles.join(', ')}]`).join(', ')}) }`);
    return `enum StylesDessines {\n${[...lignes, ...choix].join('\n')}\n}\n\n${plages}`;
  }
}

/** Pourquoi une règle est laissée de côté. */
function raisonDuSelecteur(s: string): string {
  const etat = [...s.matchAll(/::?([a-z-]+)/g)].map((m) => m[1]!).find((p) => ETATS.has(p));
  if (etat) return `« :${etat} » est un état ou une partie que le dessin ne suit pas : l'élément est dessiné au repos`;
  if (/\[/.test(s)) return "aucun élément dessiné ne porte cet attribut";
  return "ce sélecteur n'est pas lu";
}

/** Où se place ce qu'on résout : dans main.humalis-page, ou à côté (la barre latérale). */
/** « widget » : un widget d'une application dessinée, dans son propre bloc « .humalis-widget ». */
export type Cadre = 'page' | 'barre' | 'widget';

/** Le <label> d'un champ : sa boîte, et le style de son libellé. */
/** Le bouton d'un choix de fichier : son style, et ce que « ::before » et « ::after » posent autour de son mot. */
export interface BoutonDeFichier { code: string; avant?: string; apres?: string; /** Son style sous la souris, quand le CSS en donne un autre. */ survol?: string }
export interface EnveloppeChamp { code: string; texte: string; masque: boolean; avant?: string; apres?: string }
/** Le <span> du libellé d'un champ obligatoire : le style de son texte, et s'il est caché à l'œil (« display: none », masquage accessible). */
export interface LibelleChamp { texte: string; masque: boolean }

/** Le style du texte d'une boîte, sans la boîte : le libellé d'un champ. */
function styleDuTexte(t: StyleJ): StyleJ {
  return { d: 'block', t: t.t, g: t.g, c: t.c, ...(t.f ? { f: t.f } : {}), ...(t.li !== undefined ? { li: t.li } : {}), ...(t.lp !== undefined ? { lp: t.lp } : {}), ...(t.tr !== undefined ? { tr: t.tr } : {}), ...(t.ta ? { ta: t.ta } : {}), ...(t.cas ? { cas: t.cas } : {}), ...(t.it ? { it: true } : {}) };
}

/**
 * Une boîte que l'œil ne voit pas, mais qu'un lecteur d'écran lit : « display: none », « visibility: hidden », « opacity: 0 »,
 * ou le masquage accessible (« position: absolute » dans 1 px sur 1 px, « overflow: hidden »).
 */
function invisible(t: StyleJ): boolean {
  const minuscule = (m: Mesure | undefined) => m?.p !== undefined && m.p <= 1 && m.c === undefined && m.v === undefined && m.w === undefined && !m.mx && !m.mn;
  return t.d === 'none' || t.cach === true || t.op === 0 || (t.ab === true && t.oh === true && minuscule(t.la) && minuscule(t.ha));
}

export class ResolutionPage {
  /** Le style du fond du site (html, body), dessiné sous la zone sûre sur iPhone. */
  fond = 'StyleHumalis.racine';
  /** Le style de la boîte main.humalis-page. */
  page = 'StyleHumalis.racine';
  /** Sur iPhone, la page passe sous la barre d'état (son CSS lit « env(safe-area-inset-top) »). */
  pleinEcran: boolean | number[] = false;
  private readonly enveloppes = new Map<NoeudVue, EnveloppeChamp>();
  ajouterEnveloppe(noeud: NoeudVue, e: EnveloppeChamp): void { this.enveloppes.set(noeud, e); }
  enveloppe(noeud: NoeudVue): EnveloppeChamp | undefined { return this.enveloppes.get(noeud); }
  toutesLesEnveloppes(): IterableIterator<[NoeudVue, EnveloppeChamp]> { return this.enveloppes.entries(); }
  private readonly entrees = new Map<NoeudVue, EntreeStyle>();
  ajouter(noeud: NoeudVue, entree: EntreeStyle): void { this.entrees.set(noeud, entree); }
  de(noeud: NoeudVue): EntreeStyle | undefined { return this.entrees.get(noeud); }
  toutes(): IterableIterator<[NoeudVue, EntreeStyle]> { return this.entrees.entries(); }
  /** Les éléments dont le survol ou le focus change un style, et le numéro de leur état. */
  readonly etats = new Map<NoeudVue, number>();
  /** Les blocs dont la largeur change un style (« @container »), et leur numéro. */
  readonly largeurs = new Map<NoeudVue, number>();
  private readonly icones = new Map<NoeudVue, EntreeStyle>();
  ajouterIcone(noeud: NoeudVue, entree: EntreeStyle): void { this.icones.set(noeud, entree); }
  icone(noeud: NoeudVue): EntreeStyle | undefined { return this.icones.get(noeud); }
  toutesLesIcones(): IterableIterator<[NoeudVue, EntreeStyle]> { return this.icones.entries(); }
  private readonly parties = new Map<NoeudVue, Map<string, string>>();
  ajouterPartie(noeud: NoeudVue, cle: string, code: string): void { this.parties.set(noeud, (this.parties.get(noeud) ?? new Map()).set(cle, code)); }
  partiesDe(noeud: NoeudVue): Map<string, string> | undefined { return this.parties.get(noeud); }
  toutesLesParties(): IterableIterator<[NoeudVue, Map<string, string>]> { return this.parties.entries(); }
  private readonly yeux = new Map<NoeudVue, string>();
  ajouterOeil(noeud: NoeudVue, code: string): void { this.yeux.set(noeud, code); }
  oeil(noeud: NoeudVue): string | undefined { return this.yeux.get(noeud); }
  tousLesYeux(): IterableIterator<[NoeudVue, string]> { return this.yeux.entries(); }
  private readonly etoiles = new Map<NoeudVue, string>();
  private readonly etoilesCachees = new Set<NoeudVue>();
  ajouterEtoile(noeud: NoeudVue, code: string, cachee = false): void { this.etoiles.set(noeud, code); if (cachee) this.etoilesCachees.add(noeud); }
  /** « .humalis-obligatoire { display: none } » : le champ reste obligatoire, son étoile ne se voit pas. */
  etoileCachee(noeud: NoeudVue): boolean { return this.etoilesCachees.has(noeud); }
  etoile(noeud: NoeudVue): string | undefined { return this.etoiles.get(noeud); }
  toutesLesEtoiles(): IterableIterator<[NoeudVue, string]> { return this.etoiles.entries(); }
  private readonly libelles = new Map<NoeudVue, LibelleChamp>();
  ajouterLibelle(noeud: NoeudVue, l: LibelleChamp): void { this.libelles.set(noeud, l); }
  libelle(noeud: NoeudVue): LibelleChamp | undefined { return this.libelles.get(noeud); }
  tousLesLibelles(): IterableIterator<[NoeudVue, LibelleChamp]> { return this.libelles.entries(); }
  private readonly boutonsFichier = new Map<NoeudVue, BoutonDeFichier>();
  ajouterBoutonFichier(noeud: NoeudVue, bouton: BoutonDeFichier): void { this.boutonsFichier.set(noeud, bouton); }
  boutonFichier(noeud: NoeudVue): BoutonDeFichier | undefined { return this.boutonsFichier.get(noeud); }
  tousLesBoutonsFichier(): IterableIterator<[NoeudVue, BoutonDeFichier]> { return this.boutonsFichier.entries(); }
}
