/**
 * Les éléments du langage qui, dans une page dessinée, s'écrivent avec des boîtes ordinaires : les mêmes balises, les mêmes classes et
 * les mêmes états que sur le site. Le CSS du projet les habille alors sur chaque appareil, par le même chemin que le reste de la page.
 */
import type { Ecran, Gestionnaire, NoeudVue, Test, Valeur } from '../../ri/types.js';

type Bloc = Extract<NoeudVue, { type: 'bloc' }>;
export type Dessinateur = 'apple' | 'android' | 'windows';

const bloc = (balise: string, classes: string[], corps: NoeudVue[], ligne: number): Bloc => ({ type: 'bloc', genre: 'bloc', balise, options: [], classes, corps, ligne });
const variable = (nom: string): Valeur => ({ type: 'variable', nom });
const nombre = (valeur: number): Valeur => ({ type: 'nombre', valeur });

/** Un bouton que le langage n'a pas écrit : l'onglet, le titre d'un déroulant. Son clic s'ajoute aux événements de la page. */
function bouton(n: Bloc, ouvrant: 'onglet' | 'deroulant', id: string, classe: string, enfonce: Test, actions: Gestionnaire['actions'], clics: Gestionnaire[]): NoeudVue {
  clics.push({ declencheur: 'clic', cibles: [id], actions, ligne: n.ligne });
  return { type: 'element', id, genre: 'bouton', contenu: n.titre ?? { type: 'texte', parties: [] }, options: [], classes: [classe], enfonce, ouvrant, ligne: n.ligne, ...(n.reglages?.icone ? { reglages: { icone: n.reglages.icone } } : {}) };
}

/** <ul> et <ol> : une entrée par élément, précédée de sa puce ou de son numéro (« list-style-type », lu dans le CSS). */
function liste(n: Bloc): Bloc {
  const entree = (corps: NoeudVue[], ligne: number): Bloc => bloc('li', [], [bloc('marqueur', [], [], ligne), ...corps], ligne);
  return bloc(n.genre === 'liste' ? 'ul' : 'ol', ['humalis-liste'], n.corps.map((e) => (e.type === 'repetition' ? { ...e, corps: [entree(e.corps, e.ligne)] } : entree([e], e.ligne))), n.ligne);
}

function onglets(n: Bloc, clics: Gestionnaire[]): Bloc {
  const parties = n.corps.filter((c): c is Bloc => c.type === 'bloc' && c.genre === 'onglet'), etat = n.etat!;
  const ouvert = (i: number): Test => ({ gauche: variable(etat), operateur: 'egal', droite: nombre(i) });
  return bloc('div', ['humalis-onglets', ...n.classes], [
    bloc('div', ['humalis-onglets-barre'], parties.map((p, i) => bouton(p, 'onglet', `${etat}_${i + 1}`, 'humalis-onglet', ouvert(i), [{ type: 'affectation', nom: etat, valeur: nombre(i) }], clics)), n.ligne),
    ...parties.map((p, i): NoeudVue => ({ type: 'condition', test: ouvert(i), alors: [bloc('div', ['humalis-onglets-panneau'], p.corps, p.ligne)], sinon: [], ligne: p.ligne })),
  ], n.ligne);
}

function deroulant(n: Bloc, clics: Gestionnaire[]): Bloc {
  const etat = n.etat!, i = n.index;
  const ouvert: Test = i === undefined ? { gauche: variable(etat), operateur: 'vrai' } : { gauche: variable(etat), operateur: 'egal', droite: nombre(i) };
  const poser = (v: boolean) => [{ type: 'affectation' as const, nom: etat, valeur: i === undefined ? ({ type: 'booleen', valeur: v } as Valeur) : nombre(v ? i : -1) }];
  const nom = n.sousMenu ? 'humalis-sous-menu' : 'humalis-deroulant';
  return bloc('div', [nom, ...n.classes], [
    bouton(n, 'deroulant', `${etat}_titre${i === undefined ? '' : `_${i + 1}`}`, n.sousMenu ? `${nom}-bouton` : `${nom}-titre`, ouvert, [{ type: 'si', test: ouvert, alors: poser(false), sinon: poser(true) }], clics),
    { type: 'condition', test: ouvert, alors: [bloc('div', [n.sousMenu ? `${nom}-liste` : `${nom}-zone`], n.corps, n.ligne)], sinon: [], ligne: n.ligne },
  ], n.ligne);
}

/** Ce bloc, écrit avec les boîtes du site ; lui-même s'il garde l'élément du système. */
function enBoites(n: Bloc, clics: Gestionnaire[], ou: Dessinateur): Bloc {
  // « etat vide » et « barre d'outils » : sur le site, un bloc et une ligne comme les autres.
  if (n.natif?.genre === 'vide' || n.natif?.genre === 'outils') { const { natif: _natif, ...reste } = n; return reste; }
  // Un menu d'options, un groupe à glisser, une recherche… : chaque application a déjà le sien, quel que soit le bloc qui le porte.
  if (n.natif) return n;
  switch (n.genre) {
    case 'liste': case 'listeNumerotee': return liste(n);
    case 'filAriane': return bloc('nav', ['humalis-fil', ...n.classes], [bloc('ol', [], n.corps.map((c) => bloc('li', [], [c], c.ligne)), n.ligne)], n.ligne);
    case 'onglets': return n.etat && n.corps.every((c) => c.type === 'bloc' && c.genre === 'onglet') ? onglets(n, clics) : n;
    // Un sous-menu qui s'ouvre par-dessus la page garde celui du système : un toucher à côté le ferme.
    case 'deroulant': return n.etat && n.sousMenu !== 'ligne' ? deroulant(n, clics) : n;
    case 'accordeon': return bloc('div', ['humalis-accordeon', ...n.classes], n.corps, n.ligne);
    // Celui qui avance seul garde l'élément du système.
    case 'carrousel': return n.reglages?.automatique ? n
      : bloc('section', ['humalis-carrousel', ...(n.reglages?.visibles ? [`humalis-visibles-${n.reglages.visibles}`] : []), ...n.classes], [bloc('div', ['humalis-carrousel-piste'], n.corps, n.ligne)], n.ligne);
    default: break;
  }
  return n;
}

/** Les mêmes éléments, chacun écrit avec ses boîtes ; `clics` reçoit les événements des boutons ajoutés. */
function dessiner(noeuds: NoeudVue[], clics: Gestionnaire[], ou: Dessinateur): NoeudVue[] {
  let change = false;
  const lus = noeuds.map((n): NoeudVue => {
    let lu: NoeudVue = n;
    if (n.type === 'bloc') lu = enBoites(n, clics, ou);
    if (lu.type === 'condition') {
      const alors = dessiner(lu.alors, clics, ou), sinon = dessiner(lu.sinon, clics, ou);
      if (alors !== lu.alors || sinon !== lu.sinon) lu = { ...lu, alors, sinon };
    } else if (lu.type === 'repetition') {
      // Les boutons d'une ligne se touchent dans leur boucle.
      const siens: Gestionnaire[] = [], corps = dessiner(lu.corps, siens, ou);
      if (corps !== lu.corps) lu = { ...lu, corps, gestionnaires: siens.length ? [...lu.gestionnaires, ...siens] : lu.gestionnaires };
    } else if (lu.type === 'bloc' || lu.type === 'formulaire' || lu.type === 'fenetre') {
      const corps = dessiner(lu.corps, clics, ou);
      if (corps !== lu.corps) lu = { ...lu, corps };
    }
    if (lu !== n) change = true;
    return lu;
  });
  return change ? lus : noeuds;
}

/** Une page ou un composant, ses éléments écrits avec les boîtes du site ; le même objet si rien ne change. */
export function elementsDessines<E extends Ecran>(ecran: E, ou: Dessinateur): E {
  const clics: Gestionnaire[] = [], vue = dessiner(ecran.vue, clics, ou);
  return vue === ecran.vue ? ecran : { ...ecran, vue, ...(clics.length ? { gestionnaires: [...ecran.gestionnaires, ...clics] } : {}) };
}

/** La feuille d'un navigateur pour les listes, et la place de leur puce. */
export const CSS_DES_LISTES = 'ul,ol{display:block;margin:1em 0;padding-left:40px;list-style-type:disc} ol{list-style-type:decimal} li{display:block;position:relative;counter-increment:humalis-li} marqueur{display:block;position:absolute;right:100%;padding-right:.5em;white-space:nowrap}';

const PUCES: Readonly<Record<string, string>> = { disc: '•', circle: '◦', square: '▪', 'disclosure-closed': '▸', 'disclosure-open': '▾' };
const NUMEROS = /^(decimal(-leading-zero)?|(lower|upper)-(alpha|latin|roman))$/;

/** « list-style-type: square », « list-style: none inside » : le genre de puce ; rien si la valeur n'en nomme pas. */
export function genreDePuce(valeur: string): string | undefined {
  return valeur.trim().toLowerCase().split(/\s+/).find((m) => m === 'none' || m in PUCES || NUMEROS.test(m));
}

const romain = (n: number): string => ([[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']] as const).reduce((s, [v, l]) => { while (n >= v) { s += l; n -= v; } return s; }, '');
const lettres = (n: number): string => { let s = ''; for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(97 + ((n - 1) % 26)) + s; return s; };

/** Ce qu'écrit la puce : son « content », comme si le CSS le donnait. `rang` : la place connue de l'entrée ; dans une boucle, l'application la compte. */
export function contenuDePuce(genre: string, rang: number | undefined): string {
  if (genre === 'none') return 'none';
  if (genre in PUCES) return `"${PUCES[genre]}"`;
  if (rang === undefined || genre === 'decimal') return 'counter(humalis-li) "."';
  const bas = genre.endsWith('roman') ? romain(rang) : genre === 'decimal-leading-zero' ? String(rang).padStart(2, '0') : lettres(rang);
  return `"${genre.startsWith('upper') ? bas.toUpperCase() : bas}."`;
}
