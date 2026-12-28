/**
 * Le CSS de base des éléments d'écran (icône, badge, avatar, progression,
 * chargement, étoiles, compteur, code QR, onglets, dépliants, carrousel, tableau de données,
 * fil d'Ariane), pour le web, le desktop et le site statique. Chacun n'est
 * écrit que si le code produit s'en sert. Le CSS de l'utilisateur, chargé
 * après, le redéfinit.
 */

import { CARTE_CSS } from './carte.js';
import { CSS_VUE_DOCUMENT } from '../commun/vue-document.js';
import { CSS_VERIFICATION } from '../commun/verification-humaine.js';

const BASE: Record<string, string> = {
  carte: CARTE_CSS,
  icone: `.humalis-icone { width: 1.25em; height: 1.25em; vertical-align: -0.25em; flex: none; }
button .humalis-icone, a .humalis-icone { margin-right: 0.4em; }
button .humalis-icone-seule, a .humalis-icone-seule { margin-right: 0; }`,
  badge: `.humalis-badge { display: inline-block; min-width: 1.5em; padding: 0.1em 0.6em; border-radius: 999px; background: var(--humalis-rouge); color: var(--humalis-rouge-encre); font-size: 0.8em; font-weight: 600; line-height: 1.5; text-align: center; }`,
  avatar: `.humalis-avatar { display: inline-flex; align-items: center; justify-content: center; flex: none; width: 2.5em; height: 2.5em; border-radius: 50%; overflow: hidden; background: var(--humalis-bleu); color: var(--humalis-bleu-encre); font-weight: 600; font-size: 1rem; user-select: none; }
.humalis-avatar img { width: 100%; height: 100%; object-fit: cover; max-width: none; }
.humalis-avatar-bouton { display: inline-flex; flex: none; margin: 0; padding: 0; border: none; border-radius: 50%; background: none; color: inherit; font: inherit; cursor: pointer; }
.humalis-avatar-bouton:focus-visible { outline: 2px solid var(--humalis-bleu); outline-offset: 2px; }`,
  progression: `.humalis-progression { appearance: none; -webkit-appearance: none; width: 100%; height: 0.75rem; border: none; border-radius: 999px; overflow: hidden; background: rgb(138 138 144 / 0.3); accent-color: var(--humalis-bleu); }
.humalis-progression::-webkit-progress-bar { background: rgb(138 138 144 / 0.3); }
.humalis-progression::-webkit-progress-value { background: var(--humalis-bleu); border-radius: 999px; }
.humalis-progression::-moz-progress-bar { background: var(--humalis-bleu); border-radius: 999px; }
.humalis-progression-ligne { display: flex; align-items: center; gap: 0.75rem; margin: 0.75rem 0; }
.humalis-progression-ligne > span { white-space: nowrap; }`,
  chargement: `.humalis-chargement { display: inline-flex; align-items: center; gap: 0.6em; }
.humalis-chargement-rond { width: 1.25em; height: 1.25em; border: 0.2em solid rgb(138 138 144 / 0.35); border-top-color: var(--humalis-bleu); border-radius: 50%; }
@media (prefers-reduced-motion: no-preference) { .humalis-chargement-rond { animation: humalis-tourne 0.8s linear infinite; } @keyframes humalis-tourne { to { transform: rotate(360deg); } } }`,
  etoiles: `.humalis-etoiles { display: flex; width: fit-content; gap: 0.1em; margin: 0.5rem 0; color: var(--humalis-jaune); }
.humalis-etoile { position: relative; display: inline-flex; padding: 0; margin: 0; border: none; background: none; color: inherit; font-size: inherit; line-height: 1; cursor: default; }
button.humalis-etoile { cursor: pointer; }
.humalis-etoile svg { width: 1.2em; height: 1.2em; fill: none; stroke: currentColor; }
.humalis-etoile-pleine svg { fill: currentColor; }
.humalis-etoile-demi .humalis-etoile-fond { fill: none; }
.humalis-etoile-demi .humalis-etoile-moitie { position: absolute; inset: 0; overflow: hidden; width: 50%; }
.humalis-etoile-demi .humalis-etoile-moitie svg { fill: currentColor; }`,
  // L'œil d'un mot de passe, posé dans le champ, à droite.
  'mot-de-passe': `.humalis-mot-de-passe { position: relative; display: flex; }
.humalis-mot-de-passe input { flex: 1; min-width: 0; padding-right: 2.75rem; }
.humalis-mot-de-passe-oeil { position: absolute; right: 0.25rem; top: 50%; transform: translateY(-50%); display: inline-flex; align-items: center; justify-content: center; width: 2.25rem; height: 2.25rem; margin: 0; padding: 0; border: none; border-radius: 0.375rem; background: none; color: inherit; opacity: 0.7; cursor: pointer; }
.humalis-mot-de-passe-oeil:hover, .humalis-mot-de-passe-oeil[aria-pressed="true"] { opacity: 1; }`,
  compteur: `.humalis-compteur { display: flex; width: fit-content; align-items: center; gap: 0.25rem; margin: 0.5rem 0; }
.humalis-compteur button { margin: 0; min-width: 2.25rem; padding: 0.35rem 0.5rem; }
.humalis-compteur button:disabled { opacity: 0.4; cursor: not-allowed; }
.humalis-compteur output { min-width: 2.5ch; text-align: center; font-variant-numeric: tabular-nums; }`,
  // « ajustement remplir » ou « contenir » : l'image remplit son cadre (rognée) ou y tient entière.
  ajustement: `.humalis-ajustement-remplir { object-fit: cover; width: 100%; }
.humalis-ajustement-contenir { object-fit: contain; width: 100%; }`,
  audio: `.humalis-audio { display: block; width: 100%; max-width: 32rem; margin: 0.75rem 0; }
.humalis-audio audio { display: block; width: 100%; }
.humalis-audio-transcription { margin-top: 0.5rem; }
.humalis-audio-transcription summary { cursor: pointer; }`,
  // « audio … avec onde » : le son dessiné par ses propres barres.
  'lecteur-onde': `.humalis-lecteur-onde { display: flex; align-items: center; gap: 0.85rem; box-sizing: border-box; width: 100%; max-width: 27rem; height: 3.25rem; margin: 0.75rem 0; padding: 0 0.85rem 0 0.45rem; border-radius: 1.65rem; background: color-mix(in srgb, currentColor 7%, transparent); }
.humalis-lecteur-onde[hidden] { display: none; }
.humalis-lecteur-onde button { flex: none; display: grid; place-items: center; margin: 0; padding: 0; border: 0; background: none; color: inherit; font: inherit; cursor: pointer; }
.humalis-lecteur-onde .humalis-lecteur-onde-bouton { width: 2.4rem; height: 2.4rem; border-radius: 50%; background: currentColor; }
.humalis-lecteur-onde-bouton svg { width: 1rem; height: 1rem; color: Canvas; }
.humalis-lecteur-onde-bouton:disabled { opacity: 0.35; cursor: default; }
.humalis-lecteur-onde-piste { flex: 1; min-width: 0; display: flex; align-items: center; gap: 2px; height: 1.9rem; cursor: pointer; touch-action: none; }
.humalis-lecteur-onde-piste i { flex: 1; min-width: 0; height: max(3px, calc(var(--h, 0) * 100%)); border-radius: 2px; background: currentColor; opacity: 0.24; transition: height 0.35s ease; }
.humalis-lecteur-onde-piste i[data-lue] { opacity: 1; }
.humalis-lecteur-onde[data-lecture] i { animation: humalis-onde-attend 1.2s ease-in-out infinite; }
.humalis-lecteur-onde[data-lecture] i:nth-child(3n + 1) { animation-delay: 0.12s; }
.humalis-lecteur-onde[data-lecture] i:nth-child(3n + 2) { animation-delay: 0.24s; }
.humalis-lecteur-onde-temps { flex: none; min-width: 2.4rem; font-size: 0.875rem; font-variant-numeric: tabular-nums; text-align: right; opacity: 0.65; }
.humalis-lecteur-onde .humalis-lecteur-onde-vitesse { min-width: 2.5rem; min-height: 2.4rem; font-size: 0.8125rem; font-weight: 600; font-variant-numeric: tabular-nums; }
.humalis-lecteur-onde :is(button, [role="slider"]):focus-visible { outline: 2px solid var(--humalis-bleu); outline-offset: 2px; border-radius: 0.5rem; }
.humalis-lecteur-onde .humalis-lecteur-onde-bouton:focus-visible { border-radius: 50%; }
@keyframes humalis-onde-attend { 50% { opacity: 0.6; } }
@media (prefers-reduced-motion: reduce) { .humalis-lecteur-onde i { animation: none !important; transition: none; } }`,
  // « onde du micro » : la voix, pendant qu'on parle.
  'onde-micro': `.humalis-onde-micro { display: flex; align-items: center; gap: 0.85rem; width: 100%; height: 2.4rem; }
.humalis-onde-micro[hidden] { display: none; }
.humalis-onde-micro canvas { flex: 1; min-width: 0; width: 0; height: 100%; }
.humalis-onde-micro-temps { flex: none; min-width: 2.4rem; font-size: 0.875rem; font-variant-numeric: tabular-nums; text-align: right; opacity: 0.65; }`,
  // Le choix d'un fichier : l'entrée native reste atteignable au clavier, seul son aspect est remplacé par le bouton.
  fichier: `.humalis-fichier { margin: 0.75rem 0; }
.humalis-fichier-entree { position: absolute; width: 1px; height: 1px; margin: -1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.humalis-fichier-bouton { display: inline-block; padding: 0.55rem 1rem; border: 1px solid currentColor; border-radius: 0.375rem; cursor: pointer; }
.humalis-fichier-entree:focus-visible + .humalis-fichier-bouton { outline: 2px solid var(--humalis-bleu); outline-offset: 2px; }
.humalis-fichier-icone { display: inline-flex; align-items: center; justify-content: center; min-width: 2.75rem; min-height: 2.75rem; padding: 0.5rem; border-radius: 999px; }
.humalis-fichier-icone .humalis-icone { width: 1.25rem; height: 1.25rem; }
/* Le libellé d'un bouton à icône reste lu par les lecteurs d'écran, sans se voir. */
.humalis-fichier-libelle { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); clip-path: inset(50%); white-space: nowrap; }
.humalis-fichier-liste { margin: 0.5rem 0 0; padding-left: 1.25rem; }
.humalis-fichier-erreur { margin: 0.5rem 0 0; color: var(--humalis-rouge); }
.humalis-fichier-erreur[hidden] { display: none; }`,
  qr: `.humalis-qr { display: inline-block; padding: 0.75rem; background: #ffffff; border-radius: 0.5rem; line-height: 0; }
.humalis-qr svg { display: block; }`,
  'vue-document': CSS_VUE_DOCUMENT,
  // « champ code » et « avec enfonce » : seulement quand une page s'en sert (voir PRESENCES).
  'zone-de-code': `.humalis-champ textarea[data-humalis-code] { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace; font-size: 0.9375em; line-height: 1.5; tab-size: 4; white-space: pre; overflow-wrap: normal; overflow-x: auto; }`,
  'bouton-enfonce': `button[data-humalis][aria-pressed="true"] { box-shadow: inset 0 0 0 2px currentColor; }`,
  verification: CSS_VERIFICATION,
  'vue-web': `.humalis-vue-web { display: flex; flex-direction: column; gap: 0.5rem; margin: 1rem 0; min-height: 24rem; }
.humalis-vue-web-cadre { flex: 1; width: 100%; min-height: 24rem; border: 1px solid rgb(138 138 144 / 0.5); border-radius: 0.5rem; background: #ffffff; }
.humalis-vue-web-lien { align-self: flex-start; }`,
  onglets: `.humalis-onglets { margin: 1rem 0; }
.humalis-onglets-barre { display: flex; gap: 0.25rem; overflow-x: auto; border-bottom: 1px solid rgb(138 138 144 / 0.5); }
.humalis-onglet { margin: 0; border: none; border-bottom: 3px solid transparent; border-radius: 0.375rem 0.375rem 0 0; padding: 0.6rem 1rem; white-space: nowrap; }
.humalis-onglet[aria-selected="true"] { border-bottom-color: var(--humalis-bleu); font-weight: 600; }
.humalis-onglets-panneau { padding: 1rem 0; }
.humalis-onglets-panneau[hidden] { display: none; }`,
  deroulant: `.humalis-deroulant { border-bottom: 1px solid rgb(138 138 144 / 0.5); }
.humalis-deroulant-titre { display: flex; align-items: center; justify-content: space-between; width: 100%; margin: 0; border: none; border-radius: 0; padding: 0.9rem 0.25rem; text-align: left; font-weight: 600; }
.humalis-deroulant-titre::after { content: ""; flex: none; width: 0.5em; height: 0.5em; margin-left: 1em; border-right: 2px solid currentColor; border-bottom: 2px solid currentColor; transform: rotate(45deg); }
.humalis-deroulant-titre[aria-expanded="true"]::after { transform: rotate(-135deg); }
@media (prefers-reduced-motion: no-preference) { .humalis-deroulant-titre::after { transition: transform 0.15s; } }
.humalis-deroulant-zone { padding: 0 0.25rem 1rem; }
.humalis-deroulant-zone[hidden] { display: none; }`,
  carrousel: `.humalis-carrousel { position: relative; margin: 1rem 0; }
.humalis-carrousel-piste { display: flex; gap: 1rem; overflow-x: auto; scroll-snap-type: x mandatory; scrollbar-width: none; }
@media (prefers-reduced-motion: no-preference) { .humalis-carrousel-piste { scroll-behavior: smooth; } }
.humalis-carrousel-piste::-webkit-scrollbar { display: none; }
.humalis-carrousel-piste > * { flex: 0 0 calc((100% - (var(--humalis-visibles, 1) - 1) * 1rem) / var(--humalis-visibles, 1)); scroll-snap-align: start; margin: 0; min-width: 0; box-sizing: border-box; }
@media (max-width: 639px) { .humalis-carrousel-piste > * { flex-basis: 100%; } }
.humalis-carrousel-piste > img, .humalis-carrousel-piste > figure img { width: 100%; }
.humalis-carrousel-commandes { display: flex; align-items: center; justify-content: center; gap: 0.5rem; margin-top: 0.75rem; }
.humalis-carrousel-commandes button { margin: 0; padding: 0.25rem 0.6rem; }
.humalis-carrousel-points { display: flex; gap: 0.4rem; }
.humalis-carrousel-point { width: 0.7rem; height: 0.7rem; min-width: 0; padding: 0; margin: 0; border-radius: 50%; border: 1px solid currentColor; background: transparent; }
.humalis-carrousel-point[aria-current="true"] { background: currentColor; }`,
  // « tableau bilan par 50 » : les lignes d'un tableau de données, les nombres à droite, défilant en largeur.
  'tableau-donnees': `.humalis-tableau-donnees { max-width: 100%; overflow-x: auto; margin: 0.75rem 0; }
.humalis-tableau-donnees table { border-collapse: collapse; width: 100%; font-variant-numeric: tabular-nums; }
.humalis-tableau-donnees th, .humalis-tableau-donnees td { border-bottom: 1px solid rgb(127 127 127 / 0.3); padding: 0.4rem 0.6rem; text-align: left; }
.humalis-tableau-donnees th { font-weight: 600; }
.humalis-tableau-donnees .humalis-nombre { text-align: right; }
.humalis-tableau-donnees table[aria-busy="true"] { opacity: 0.5; }
.humalis-tableau-etat:empty { display: none; }`,
  // « avec mise en forme » : le texte d'une IA ou d'un serveur. Un mot très long passe à la ligne, un bloc de code défile de côté.
  'mise-en-forme': `.humalis-mise-en-forme { overflow-wrap: anywhere; min-width: 0; }
.humalis-mise-en-forme > * { margin: 0.6em 0; }
.humalis-mise-en-forme > :first-child { margin-top: 0; }
.humalis-mise-en-forme > :last-child { margin-bottom: 0; }
.humalis-mise-en-forme p, .humalis-mise-en-forme li, .humalis-mise-en-forme [class^="humalis-mef-titre"] { white-space: pre-line; }
.humalis-mise-en-forme [class^="humalis-mef-titre"] { font-size: 1em; font-weight: 600; line-height: 1.3; }
.humalis-mise-en-forme .humalis-mef-titre-1 { font-size: 1.35em; }
.humalis-mise-en-forme .humalis-mef-titre-2 { font-size: 1.2em; }
.humalis-mise-en-forme .humalis-mef-titre-3 { font-size: 1.1em; }
.humalis-mise-en-forme .humalis-mef-tableau { max-width: 100%; overflow-x: auto; }
.humalis-mise-en-forme table { border-collapse: collapse; }
.humalis-mise-en-forme th, .humalis-mise-en-forme td { padding: 0.35em 0.75em; border: 1px solid rgb(127 127 127 / 0.35); text-align: start; vertical-align: top; min-width: 3em; }
.humalis-mise-en-forme th { font-weight: 600; background: rgb(127 127 127 / 0.1); }
.humalis-mise-en-forme .humalis-mef-centre { text-align: center; }
.humalis-mise-en-forme .humalis-mef-droite { text-align: end; }
.humalis-mise-en-forme .humalis-mef-ajoute { background: rgba(46, 160, 67, .16); }
.humalis-mise-en-forme .humalis-mef-retire { background: rgba(218, 54, 51, .16); }
.humalis-mise-en-forme ul, .humalis-mise-en-forme ol { padding-inline-start: 1.5em; }
.humalis-mise-en-forme li > ul, .humalis-mise-en-forme li > ol, .humalis-mise-en-forme li > p, .humalis-mise-en-forme li > pre { margin: 0.3em 0; }
.humalis-mise-en-forme pre { max-width: 100%; box-sizing: border-box; overflow-x: auto; padding: 0.75em 1em; border-radius: 0.5em; background: rgb(127 127 127 / 0.14); white-space: pre; overflow-wrap: normal; tab-size: 4; }
.humalis-mise-en-forme code { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: 0.92em; }
.humalis-mise-en-forme :not(pre) > code { padding: 0.1em 0.3em; border-radius: 0.25em; background: rgb(127 127 127 / 0.14); }
.humalis-mise-en-forme a { display: inline; margin: 0; text-decoration: underline; }
.humalis-mise-en-forme hr { border: 0; border-top: 1px solid rgb(127 127 127 / 0.35); }`,
  fil: `.humalis-fil ol { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; margin: 0.75rem 0; padding: 0; list-style: none; }
.humalis-fil li { display: flex; align-items: center; }
.humalis-fil li + li::before { content: "/"; margin-right: 0.5rem; opacity: 0.6; }
.humalis-fil li > * { margin: 0; }
.humalis-page .humalis-fil a { display: inline; margin: 0; }`,
};

/** Le CSS de base des éléments d'écran dont le code produit se sert. */
/** « {saut de ligne} » : le navigateur garde le retour à la ligne, seulement si le programme en écrit un. */
export function cssSautsDeLigne(application: unknown): string {
  return JSON.stringify(application).includes('\\n') ? '\np, h1, h2, h3, h4, h5, h6, .humalis-message { white-space: pre-line; }\n' : '';
}

/** Les règles qui ne suivent pas une classe « humalis-… » : ce qui, dans le code produit, dit qu'elles servent. */
const PRESENCES: Record<string, RegExp> = {
  'zone-de-code': /data-humalis-code/,
  // « avec enfonce » (pas l'œil d'un mot de passe, qui a ses propres règles).
  'bouton-enfonce': /aria-pressed="|'aria-pressed': (?:String\(|'true')/,
};

export function cssElements(codes: string[]): string {
  const regles = Object.entries(BASE)
    .filter(([nom]) => codes.some((c) => (PRESENCES[nom] ? PRESENCES[nom].test(c) : new RegExp(`humalis-${nom}\\b`).test(c)) || (nom === 'mot-de-passe' && (c.includes('<MotDePasse') || /\btype(="|: ')password\b/.test(c)))))
    .map(([, css]) => css);
  return regles.length === 0 ? '' : `\n/* Les éléments d'écran utilisés par cette application. */\n${regles.join('\n')}\n`;
}
