/**
 * La page de l'éditeur de scène (niveau 6C des jeux), servie par `humalis editer` depuis la mémoire.
 *
 * Elle importe les modules du moteur que la machine sert déjà (`/src/humalis/moteur.js`, `/src/humalis/jeux3d.js`)
 * et appelle `scene3dHumalis` avec ses propres formes : c'est le vrai moteur WebGL 2 de Humalis, avec le soleil, le
 * ciel, le brouillard et les matériaux du jeu (`/__editeur/scene.js`). Un calque 2D posé sur la vue dessine la grille du
 * sol, la boîte de l'objet choisi et les repères. Chaque changement part au serveur (src/editeur-scene/document.ts),
 * qui rend le texte neuf du fichier ; rien n'est écrit sur le disque avant « Enregistrer ».
 *
 * Le JavaScript est écrit sans gabarit ni « ${ » : il vit dans une chaîne de TypeScript.
 */

const ICONES = String.raw`<svg xmlns="http://www.w3.org/2000/svg" style="display:none">
  <symbol id="i-ajouter" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></symbol>
  <symbol id="i-dupliquer" viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></symbol>
  <symbol id="i-supprimer" viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></symbol>
  <symbol id="i-annuler" viewBox="0 0 24 24"><path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></symbol>
  <symbol id="i-retablir" viewBox="0 0 24 24"><path d="m15 14 5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/></symbol>
  <symbol id="i-enregistrer" viewBox="0 0 24 24"><path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/></symbol>
  <symbol id="i-deplacer" viewBox="0 0 24 24"><path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/></symbol>
  <symbol id="i-monter" viewBox="0 0 24 24"><path d="M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4"/></symbol>
  <symbol id="i-tourner" viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.3-5.7"/><path d="M20 4v5h-5"/></symbol>
  <symbol id="i-echelle" viewBox="0 0 24 24"><path d="M4 20 20 4M14 4h6v6M10 20H4v-6"/></symbol>
  <symbol id="i-aimant" viewBox="0 0 24 24"><path d="M6 4v8a6 6 0 0 0 12 0V4h-4v8a2 2 0 0 1-4 0V4z"/><path d="M6 8h4M14 8h4"/></symbol>
  <symbol id="i-recentrer" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/></symbol>
  <symbol id="i-fermer" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></symbol>
  <symbol id="i-modele" viewBox="0 0 24 24"><path d="M12 3 4 7.5v9L12 21l8-4.5v-9z"/><path d="M4 7.5 12 12l8-4.5M12 12v9"/></symbol>
  <symbol id="i-cube" viewBox="0 0 24 24"><rect x="5" y="5" width="14" height="14" rx="1"/></symbol>
  <symbol id="i-sphere" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M4 12c3 3 13 3 16 0"/></symbol>
  <symbol id="i-plan" viewBox="0 0 24 24"><path d="M3 16 9 8h12l-6 8z"/></symbol>
  <symbol id="i-lumiere" viewBox="0 0 24 24"><circle cx="12" cy="11" r="5"/><path d="M10 19h4M12 2v2M3 11h2M19 11h2M5.6 4.6 7 6M18.4 4.6 17 6"/></symbol>
  <symbol id="i-repere" viewBox="0 0 24 24"><path d="M12 21s-6-6.3-6-11a6 6 0 0 1 12 0c0 4.7-6 11-6 11z"/><circle cx="12" cy="10" r="2"/></symbol>
  <symbol id="i-terrain" viewBox="0 0 24 24"><path d="m3 19 6-9 4 5 3-3 5 7z"/></symbol>
  <symbol id="i-arbre" viewBox="0 0 24 24"><path d="M12 3 6 12h4l-3 5h10l-3-5h4zM12 17v4"/></symbol>
  <symbol id="i-cadenas" viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></symbol>
</svg>`;

export const PAGE_EDITEUR_HTML = String.raw`<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="humalis-editeur" content="§JETON§">
<title>Éditeur de scène — Humalis</title>
<style>
  :root { color-scheme: dark; --fond: #15171c; --panneau: #1d2027; --bord: #2d313b; --texte: #e8e9ec; --doux: #9aa0ad; --accent: #e8a33d; --danger: #e5675c; font: 14px/1.4 system-ui, -apple-system, "Segoe UI", sans-serif; }
  * { box-sizing: border-box; }
  [hidden] { display: none !important; }
  body { margin: 0; background: var(--fond); color: var(--texte); height: 100vh; display: grid; grid-template-rows: auto 1fr; overflow: hidden; }
  header { display: flex; align-items: center; gap: 8px; padding: 6px 10px; border-bottom: 1px solid var(--bord); background: var(--panneau); }
  header h1 { font-size: 14px; font-weight: 600; margin: 0 12px 0 0; white-space: nowrap; }
  .groupe { display: flex; gap: 2px; padding: 0 6px; border-left: 1px solid var(--bord); }
  button.icone { width: 32px; height: 32px; display: inline-grid; place-items: center; background: transparent; border: 1px solid transparent; border-radius: 6px; color: var(--texte); cursor: pointer; padding: 0; }
  button.icone:hover { background: #2a2e38; }
  button.icone:focus-visible, select:focus-visible, input:focus-visible, li button:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
  button.icone[aria-pressed="true"] { background: #3a3222; border-color: var(--accent); color: var(--accent); }
  button.icone:disabled { opacity: .35; cursor: default; }
  svg.ic { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
  select, input { background: #11131a; color: var(--texte); border: 1px solid var(--bord); border-radius: 5px; padding: 4px 6px; font: inherit; }
  #etat-fichier { margin-left: auto; color: var(--doux); font-size: 13px; white-space: nowrap; }
  #etat-fichier[data-modifie="true"] { color: var(--accent); }
  main { display: grid; grid-template-columns: 240px 1fr 250px; min-height: 0; }
  aside { background: var(--panneau); border-right: 1px solid var(--bord); overflow: auto; min-height: 0; }
  aside:last-child { border-right: 0; border-left: 1px solid var(--bord); padding: 10px; }
  aside h2 { font-size: 12px; text-transform: uppercase; letter-spacing: .06em; color: var(--doux); margin: 10px 10px 6px; }
  aside:last-child h2 { margin: 0 0 8px; }
  ul { list-style: none; margin: 0; padding: 0 6px 10px; }
  li button { width: 100%; display: flex; align-items: center; gap: 8px; text-align: left; background: transparent; border: 0; color: var(--texte); padding: 5px 6px; border-radius: 5px; cursor: pointer; font: inherit; }
  li button:hover { background: #262a33; }
  li button[aria-current="true"] { background: #3a3222; color: #ffd28a; }
  li .ligne { margin-left: auto; color: var(--doux); font-size: 12px; font-variant-numeric: tabular-nums; }
  li svg.ic { width: 16px; height: 16px; flex: none; }
  #vue { position: relative; min-width: 0; min-height: 0; display: grid; place-items: center; background: #0d0e12; overflow: hidden; }
  #cadre { position: relative; width: 100%; max-height: 100%; }
  #toile { display: block; width: 100%; height: auto; touch-action: none; }
  #calque { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
  #aide { position: absolute; left: 10px; bottom: 8px; color: var(--doux); font-size: 12px; pointer-events: none; text-shadow: 0 1px 2px #000; }
  .champs { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 6px; margin-bottom: 12px; }
  .champs label { display: grid; gap: 2px; font-size: 12px; color: var(--doux); }
  .champs input { width: 100%; font-variant-numeric: tabular-nums; }
  .seul { grid-template-columns: 1fr; }
  #verrou { display: flex; gap: 8px; color: var(--doux); font-size: 13px; margin-bottom: 12px; }
  #message { min-height: 1.4em; margin-top: 8px; font-size: 13px; color: var(--doux); }
  #message[data-genre="erreur"] { color: var(--danger); }
  #erreur-fichier { margin: 10px; padding: 8px; border: 1px solid var(--danger); border-radius: 6px; color: var(--danger); font-size: 13px; white-space: pre-wrap; }
  dialog { background: var(--panneau); color: var(--texte); border: 1px solid var(--bord); border-radius: 10px; padding: 0; width: min(520px, 92vw); }
  dialog::backdrop { background: rgba(0,0,0,.5); }
  dialog header { border: 0; justify-content: space-between; }
  .grille { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 6px; padding: 10px; max-height: 60vh; overflow: auto; }
  .grille button { display: flex; align-items: center; gap: 8px; padding: 8px; background: #11131a; color: var(--texte); border: 1px solid var(--bord); border-radius: 6px; cursor: pointer; font: inherit; text-align: left; overflow-wrap: anywhere; }
  .grille button:hover, .grille button:focus-visible { border-color: var(--accent); }
  .cache { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
</style>
</head>
<body>
${ICONES}
<header>
  <h1>Éditeur de scène</h1>
  <label class="cache" for="fichier">Fichier .hscene</label>
  <select id="fichier" title="Fichier .hscene"></select>
  <div class="groupe">
    <button class="icone" id="b-ajouter" aria-label="Ajouter un objet" title="Ajouter un objet (A)"><svg class="ic"><use href="#i-ajouter"/></svg></button>
    <button class="icone" id="b-dupliquer" aria-label="Dupliquer" title="Dupliquer (Ctrl+D)"><svg class="ic"><use href="#i-dupliquer"/></svg></button>
    <button class="icone" id="b-supprimer" aria-label="Supprimer" title="Supprimer (Suppr)"><svg class="ic"><use href="#i-supprimer"/></svg></button>
  </div>
  <div class="groupe" role="group" aria-label="Ce que fait le glisser sur l'objet choisi">
    <button class="icone" data-mode="deplacer" aria-pressed="true" aria-label="Déplacer au sol" title="Déplacer au sol (1)"><svg class="ic"><use href="#i-deplacer"/></svg></button>
    <button class="icone" data-mode="monter" aria-pressed="false" aria-label="Monter ou descendre" title="Monter ou descendre (2)"><svg class="ic"><use href="#i-monter"/></svg></button>
    <button class="icone" data-mode="tourner" aria-pressed="false" aria-label="Tourner" title="Tourner (3)"><svg class="ic"><use href="#i-tourner"/></svg></button>
    <button class="icone" data-mode="echelle" aria-pressed="false" aria-label="Mettre à l'échelle" title="Mettre à l'échelle (4)"><svg class="ic"><use href="#i-echelle"/></svg></button>
    <button class="icone" id="b-aimant" aria-pressed="true" aria-label="Aimanter : pas de 0,5 m et de 15°" title="Aimanter : pas de 0,5 m et de 15°"><svg class="ic"><use href="#i-aimant"/></svg></button>
    <button class="icone" id="b-recentrer" aria-label="Recentrer la vue sur l'objet choisi" title="Recentrer la vue (F)"><svg class="ic"><use href="#i-recentrer"/></svg></button>
  </div>
  <div class="groupe">
    <button class="icone" id="b-annuler" aria-label="Annuler" title="Annuler (Ctrl+Z)"><svg class="ic"><use href="#i-annuler"/></svg></button>
    <button class="icone" id="b-retablir" aria-label="Rétablir" title="Rétablir (Ctrl+Maj+Z)"><svg class="ic"><use href="#i-retablir"/></svg></button>
    <button class="icone" id="b-enregistrer" aria-label="Enregistrer les fichiers modifiés" title="Enregistrer les fichiers modifiés (Ctrl+S)"><svg class="ic"><use href="#i-enregistrer"/></svg></button>
  </div>
  <span id="etat-fichier" role="status" aria-live="polite"></span>
</header>
<main>
  <aside aria-labelledby="titre-objets">
    <h2 id="titre-objets">Objets</h2>
    <div id="erreur-fichier" hidden></div>
    <ul id="objets"></ul>
  </aside>
  <section id="vue" aria-label="Vue 3d du décor">
    <div id="cadre">
      <canvas id="toile" tabindex="0"></canvas>
      <canvas id="calque" aria-hidden="true"></canvas>
      <div id="aide">Glisser : tourner la vue · Maj ou clic droit : la déplacer · molette : rapprocher · clic : choisir</div>
    </div>
  </section>
  <aside aria-labelledby="titre-choix">
    <h2 id="titre-choix">Objet choisi</h2>
    <div id="rien">Aucun objet choisi : cliquez dans la vue ou dans la liste.</div>
    <form id="proprietes" hidden>
      <div id="verrou" hidden><svg class="ic"><use href="#i-cadenas"/></svg><span></span></div>
      <div class="champs seul" id="champ-nom" hidden><label>Nom du repère<input id="p-nom" autocomplete="off"></label></div>
      <div class="champs"><label>x (m)<input id="p-x" inputmode="decimal"></label><label>y (m)<input id="p-y" inputmode="decimal"></label><label>z (m)<input id="p-z" inputmode="decimal"></label></div>
      <div class="champs" id="champ-rotation"><label>rotation x (°)<input id="p-rx" inputmode="decimal"></label><label>rotation y (°)<input id="p-ry" inputmode="decimal"></label><label>rotation z (°)<input id="p-rz" inputmode="decimal"></label></div>
      <div class="champs seul" id="champ-direction" hidden><label>Direction (°, autour de la verticale)<input id="p-dir" inputmode="decimal"></label></div>
      <div class="champs seul" id="champ-echelle"><label>Échelle<input id="p-e" inputmode="decimal"></label></div>
    </form>
    <div id="message" role="status" aria-live="polite"></div>
  </aside>
</main>
<dialog id="fenetre-ajouter" aria-labelledby="titre-ajouter">
  <header><h1 id="titre-ajouter">Ajouter au décor</h1><button class="icone" id="b-fermer" aria-label="Fermer" title="Fermer (Échap)"><svg class="ic"><use href="#i-fermer"/></svg></button></header>
  <div class="grille" id="choix-ajouter"></div>
</dialog>
<script type="module" src="/__editeur/editeur.js"></script>
</body>
</html>
`;

export const PAGE_EDITEUR_JS = String.raw`// L'éditeur de scène de Humalis (humalis editer) : la page. Voir src/editeur-scene/page.ts.
import { signal, racine } from '/src/humalis/moteur.js';
import { scene3dHumalis } from '/src/humalis/jeux3d.js';

const jeton = document.querySelector('meta[name="humalis-editeur"]').content;
const $ = (id) => document.getElementById(id);
const RAD = Math.PI / 180;
const GENRES = { repere: ['i-repere', 'Repère'], plan: ['i-plan', 'Plan'], cube: ['i-cube', 'Cube'], sphere: ['i-sphere', 'Sphère'], modele: ['i-modele', 'Modèle'], lumiere: ['i-lumiere', 'Lumière'], terrain: ['i-terrain', 'Terrain'], natif: ['i-modele', 'Dessin'], instance: ['i-arbre', 'Arbre'] };

// ─── Les échanges avec le serveur de l'éditeur ───
async function api(chemin, corps) {
  const reponse = await fetch('/__editeur/' + chemin, corps === undefined
    ? { headers: { 'x-humalis-editeur': jeton } }
    : { method: 'POST', headers: { 'x-humalis-editeur': jeton, 'content-type': 'application/json' }, body: JSON.stringify(corps) });
  const donnees = await reponse.json();
  if (!reponse.ok) throw new Error(donnees.erreur || 'le serveur de l’éditeur a refusé.');
  return donnees;
}

function dire(texte, genre) {
  const m = $('message');
  m.textContent = texte || '';
  m.dataset.genre = genre || '';
}

// ─── L'état : les fichiers, celui qu'on modifie, l'objet choisi ───
const etat = { fichiers: [], courant: 0, selection: undefined, mode: 'deplacer', aimant: true, boites: new Map(), modeles: [] };
const fichierCourant = () => etat.fichiers[etat.courant];
const objetChoisi = () => fichierCourant() && fichierCourant().objets.find((o) => o.id === etat.selection);

// La caméra en orbite autour d'une cible.
const orbite = { cible: [0, 0, 0], distance: 40, lacet: 35, tangage: 32, champ: 55 };
function oeil() {
  const a = orbite.lacet * RAD, t = orbite.tangage * RAD;
  return [orbite.cible[0] + Math.sin(a) * Math.cos(t) * orbite.distance, orbite.cible[1] + Math.sin(t) * orbite.distance, orbite.cible[2] + Math.cos(a) * Math.cos(t) * orbite.distance];
}

// ─── Les formes données au moteur ───
let scene;
const formes = signal([]);
function placer(f, p) {
  const r = Object.assign({}, f);
  if (r.g === 'mods') {
    r.src = (f.src || []).map((t) => ({ x: t[0] + p[0], y: t[1] + p[1], z: t[2] + p[2], rx: t[3], ry: t[4], rz: t[5], echelle: t[6] }));
  } else {
    if (r.x !== undefined) r.x += p[0];
    if (r.y !== undefined) r.y += p[1];
    r.z = (r.z || 0) + p[2];
  }
  if (r.g === 'natif' && r.reg) r.r = r.reg;
  return r;
}
function redessiner() {
  if (!scene) return;
  const o = oeil();
  const liste = [{ g: 'vue', x: o[0], y: o[1], z: o[2], cx: orbite.cible[0], cy: orbite.cible[1], cz: orbite.cible[2], ch: orbite.champ }].concat(scene.environnement, scene.contexte || []);
  etat.fichiers.forEach((f) => {
    for (const p of f.places) for (const forme of f.formes) liste.push(placer(forme, p));
  });
  formes.v = liste;
  dessinerCalque();
}

// ─── Les matrices (comme le moteur : champ vertical, 0,1 à 1000 m) ───
const sous = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const croix = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unite = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
function base() {
  const o = oeil();
  const z = unite(sous(o, orbite.cible));
  let x = croix([0, 1, 0], z);
  if (Math.hypot(x[0], x[1], x[2]) < 1e-6) x = [1, 0, 0];
  x = unite(x);
  return { o, x, y: croix(z, x), z };
}
function taille() {
  const r = $('toile').getBoundingClientRect();
  return { l: r.width || 1, h: r.height || 1, r };
}
/** Un point du monde à l'écran (pixels CSS), ou undefined derrière la caméra. */
function ecran(p) {
  const b = base(), t = taille();
  const v = sous(p, b.o);
  const cx = v[0] * b.x[0] + v[1] * b.x[1] + v[2] * b.x[2];
  const cy = v[0] * b.y[0] + v[1] * b.y[1] + v[2] * b.y[2];
  const cz = -(v[0] * b.z[0] + v[1] * b.z[1] + v[2] * b.z[2]);
  if (cz < 0.1) return undefined;
  const f = 1 / Math.tan((orbite.champ * RAD) / 2);
  return [(cx * f / (t.l / t.h) / cz + 1) / 2 * t.l, (1 - cy * f / cz) / 2 * t.h];
}
/** Le rayon de l'œil à travers un point de la vue (pixels CSS). */
function rayon(px, py) {
  const b = base(), t = taille();
  const f = Math.tan((orbite.champ * RAD) / 2);
  const nx = (px / t.l) * 2 - 1, ny = 1 - (py / t.h) * 2;
  const d = unite([
    -b.z[0] + nx * f * (t.l / t.h) * b.x[0] + ny * f * b.y[0],
    -b.z[1] + nx * f * (t.l / t.h) * b.x[1] + ny * f * b.y[1],
    -b.z[2] + nx * f * (t.l / t.h) * b.x[2] + ny * f * b.y[2],
  ]);
  return { o: b.o, d };
}
function surPlan(r, hauteur) {
  if (Math.abs(r.d[1]) < 1e-6) return undefined;
  const t = (hauteur - r.o[1]) / r.d[1];
  if (t < 0) return undefined;
  return [r.o[0] + r.d[0] * t, hauteur, r.o[2] + r.d[2] * t];
}

// ─── Les boîtes des objets (pour les choisir et les entourer) ───
function tourner3(p, rx, ry, rz) {
  // Comme le moteur : y, puis x, puis z.
  let [x, y, z] = p;
  const cz = Math.cos(rz * RAD), sz = Math.sin(rz * RAD);
  [x, y] = [x * cz - y * sz, x * sz + y * cz];
  const cx = Math.cos(rx * RAD), sx = Math.sin(rx * RAD);
  [y, z] = [y * cx - z * sx, y * sx + z * cx];
  const cy = Math.cos(ry * RAD), sy = Math.sin(ry * RAD);
  [x, z] = [x * cy + z * sy, -x * sy + z * cy];
  return [x, y, z];
}
function boiteLocale(o, forme) {
  if (o.genre === 'cube') return { min: [-forme.l / 2, -forme.h / 2, -forme.p / 2], max: [forme.l / 2, forme.h / 2, forme.p / 2] };
  if (o.genre === 'plan') return { min: [-forme.l / 2, -0.05, -forme.p / 2], max: [forme.l / 2, 0.05, forme.p / 2] };
  if (o.genre === 'sphere') return { min: [-forme.r, -forme.r, -forme.r], max: [forme.r, forme.r, forme.r] };
  if (o.genre === 'repere') return { min: [-0.4, 0, -0.4], max: [0.4, 1.8, 0.4] };
  if (o.genre === 'lumiere') return { min: [-0.4, -0.4, -0.4], max: [0.4, 0.4, 0.4] };
  if (o.genre === 'terrain') return { min: [0, 0, 0], max: [forme.l || 100, forme.h || 20, forme.p || 100] };
  const source = forme && forme.source;
  const b = source && etat.boites.get(source);
  if (b) return b;
  if (source && !etat.boites.has(source)) {
    etat.boites.set(source, undefined);
    api('boites/' + source.split('/').map(encodeURIComponent).join('/')).then((x) => { etat.boites.set(source, x); dessinerCalque(); }).catch(() => {});
  }
  return { min: [-1, 0, -1], max: [1, 2, 1] };
}
function formeDe(f, o) {
  return f.formes.find((x) => x.ligne === o.ligne);
}
/** Les huit coins d'un objet dans le monde (place du fichier comprise). */
function coins(f, o) {
  const b = boiteLocale(o, formeDe(f, o) || {});
  const e = o.genre === 'repere' || o.genre === 'lumiere' || o.genre === 'terrain' ? 1 : o.echelle || 1;
  const p = f.places[0];
  const sortie = [];
  for (const cx of [b.min[0], b.max[0]]) for (const cy of [b.min[1], b.max[1]]) for (const cz of [b.min[2], b.max[2]]) {
    const r = o.genre === 'terrain' ? [cx, cy, cz] : tourner3([cx * e, cy * e, cz * e], o.rotation[0], o.rotation[1], o.rotation[2]);
    sortie.push([r[0] + o.place[0] + p[0], r[1] + o.place[1] + p[1], r[2] + o.place[2] + p[2]]);
  }
  return sortie;
}
function toucheBoite(r, cs) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const c of cs) for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i], c[i]); max[i] = Math.max(max[i], c[i]); }
  let t0 = 0, t1 = Infinity;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(r.d[i]) < 1e-9) { if (r.o[i] < min[i] || r.o[i] > max[i]) return undefined; continue; }
    let a = (min[i] - r.o[i]) / r.d[i], b = (max[i] - r.o[i]) / r.d[i];
    if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, b);
    if (t0 > t1) return undefined;
  }
  return t0;
}
/** L'objet sous la souris : le plus proche ; un grand sol passe après les petits objets. */
function objetSous(px, py) {
  const f = fichierCourant();
  if (!f) return undefined;
  const r = rayon(px, py);
  let meilleur, distance = Infinity;
  for (const o of f.objets) {
    const t = toucheBoite(r, coins(f, o));
    if (t === undefined) continue;
    const forme = formeDe(f, o) || {};
    const grand = (o.genre === 'plan' || o.genre === 'terrain' || (o.genre === 'cube' && forme.h < 0.5 && forme.l > 8)) ? 1e4 : 0;
    if (t + grand < distance) { distance = t + grand; meilleur = o; }
  }
  return meilleur;
}

// ─── Le calque : la grille, la boîte choisie, les repères ───
function dessinerCalque() {
  const calque = $('calque');
  const t = taille();
  const ratio = window.devicePixelRatio || 1;
  if (calque.width !== Math.round(t.l * ratio) || calque.height !== Math.round(t.h * ratio)) { calque.width = Math.round(t.l * ratio); calque.height = Math.round(t.h * ratio); }
  const g = calque.getContext('2d');
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  g.clearRect(0, 0, t.l, t.h);
  const segment = (a, b) => {
    const pa = ecran(a), pb = ecran(b);
    if (!pa || !pb) return;
    g.moveTo(pa[0], pa[1]); g.lineTo(pb[0], pb[1]);
  };
  // La grille du sol, tous les 5 m autour de la cible.
  const c = [Math.round(orbite.cible[0] / 5) * 5, Math.round(orbite.cible[2] / 5) * 5];
  g.strokeStyle = 'rgba(255,255,255,0.12)'; g.lineWidth = 1; g.beginPath();
  for (let i = -20; i <= 20; i++) {
    for (let k = -20; k < 20; k++) {
      segment([c[0] + i * 5, 0, c[1] + k * 5], [c[0] + i * 5, 0, c[1] + (k + 1) * 5]);
      segment([c[0] + k * 5, 0, c[1] + i * 5], [c[0] + (k + 1) * 5, 0, c[1] + i * 5]);
    }
  }
  g.stroke();
  const f = fichierCourant();
  if (!f) return;
  // Les repères du fichier : une marque, leur nom et leur direction.
  for (const o of f.objets) {
    if (o.genre !== 'repere') continue;
    const p = f.places[0];
    const pied = [o.place[0] + p[0], o.place[1] + p[1], o.place[2] + p[2]];
    const tete = [pied[0], pied[1] + 1.8, pied[2]];
    const a = o.rotation[1] * RAD;
    const devant = [pied[0] + Math.sin(a) * 1.5, pied[1], pied[2] + Math.cos(a) * 1.5];
    const choisi = o.id === etat.selection;
    g.strokeStyle = choisi ? '#ffd28a' : '#e8a33d'; g.lineWidth = 2; g.beginPath(); segment(pied, tete); segment(pied, devant); g.stroke();
    const e = ecran(tete);
    if (e) {
      g.fillStyle = choisi ? '#ffd28a' : '#e8a33d';
      g.beginPath(); g.arc(e[0], e[1], 5, 0, Math.PI * 2); g.fill();
      g.font = '12px system-ui, sans-serif'; g.fillStyle = '#fff'; g.shadowColor = '#000'; g.shadowBlur = 3;
      g.fillText(o.nom, e[0] + 8, e[1] + 4); g.shadowBlur = 0;
    }
  }
  const o = objetChoisi();
  if (o) {
    const k = coins(f, o);
    g.strokeStyle = o.modifiable ? '#ffd28a' : '#9aa0ad'; g.lineWidth = 1.5; g.beginPath();
    for (const [i, j] of [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]) segment(k[i], k[j]);
    g.stroke();
  }
}

// ─── La liste des objets et le panneau de l'objet choisi ───
function etiquette(o) {
  if (o.genre === 'repere') return o.nom;
  if (o.genre === 'instance') return (o.fichier || 'arbre') + ' n° ' + (o.instance + 1);
  if (o.fichier) return o.fichier;
  return GENRES[o.genre][1];
}
function afficherListe() {
  const f = fichierCourant();
  const ul = $('objets');
  ul.replaceChildren();
  $('erreur-fichier').hidden = !(f && f.erreur);
  $('erreur-fichier').textContent = f && f.erreur ? 'Ce fichier ne se lit pas : ' + f.erreur : '';
  if (!f) return;
  for (const o of f.objets) {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.id = o.id;
    if (o.id === etat.selection) b.setAttribute('aria-current', 'true');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'ic'); svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', '#' + GENRES[o.genre][0]);
    svg.append(use);
    const nom = document.createElement('span');
    nom.textContent = etiquette(o);
    const ligne = document.createElement('span');
    ligne.className = 'ligne';
    ligne.textContent = 'l. ' + o.ligne;
    b.append(svg, nom, ligne);
    b.setAttribute('aria-label', GENRES[o.genre][1] + ' ' + etiquette(o) + ', ligne ' + o.ligne + (o.modifiable ? '' : ', verrouillé'));
    b.addEventListener('click', () => choisir(o.id));
    li.append(b);
    ul.append(li);
  }
}
const ecrire = (n) => String(Math.round(n * 1000) / 1000).replace('.', ',');
const lire = (t) => Number(String(t).trim().replace(',', '.'));
function afficherProprietes() {
  const o = objetChoisi();
  $('rien').hidden = Boolean(o);
  $('proprietes').hidden = !o;
  for (const id of ['b-dupliquer', 'b-supprimer', 'b-recentrer']) $(id).disabled = !o;
  if (!o) return;
  $('verrou').hidden = o.modifiable;
  $('verrou').querySelector('span').textContent = o.raison || '';
  const actif = document.activeElement;
  const mettre = (id, v) => { if ($(id) !== actif) $(id).value = ecrire(v); $(id).disabled = !o.modifiable; };
  mettre('p-x', o.place[0]); mettre('p-y', o.place[1]); mettre('p-z', o.place[2]);
  $('champ-nom').hidden = o.genre !== 'repere';
  if (o.genre === 'repere' && $('p-nom') !== actif) $('p-nom').value = o.nom;
  $('champ-rotation').hidden = o.genre === 'repere' || !o.tourne;
  $('champ-direction').hidden = o.genre !== 'repere';
  mettre('p-rx', o.rotation[0]); mettre('p-ry', o.rotation[1]); mettre('p-rz', o.rotation[2]); mettre('p-dir', o.rotation[1]);
  $('champ-echelle').hidden = !o.echelonne;
  mettre('p-e', o.echelle);
}
function afficherEtat() {
  const f = fichierCourant();
  const modifie = Boolean(f && f.texte !== f.base);
  const autres = etat.fichiers.filter((x) => x !== f && x.texte !== x.base).map((x) => x.fichier);
  $('etat-fichier').dataset.modifie = String(modifie || autres.length > 0);
  $('etat-fichier').textContent = (f ? (modifie ? f.fichier + ' : modifié, pas encore enregistré' : f.fichier + ' : enregistré') : '') + (autres.length ? ' · aussi modifié : ' + autres.join(', ') : '');
  $('b-annuler').disabled = !f || f.annuler.length === 0;
  $('b-retablir').disabled = !f || f.retablir.length === 0;
  $('b-enregistrer').disabled = !modifie && autres.length === 0;
  document.title = (modifie || autres.length ? '• ' : '') + 'Éditeur de scène — Humalis';
}
function toutAfficher() {
  afficherListe(); afficherProprietes(); afficherEtat(); redessiner();
}
function choisir(id) {
  etat.selection = id;
  afficherListe(); afficherProprietes(); dessinerCalque();
}

// ─── Les changements : chacun part au serveur, qui rend le texte neuf ───
function prendreDocument(f, doc) {
  f.texte = doc.texte; f.objets = doc.objets; f.formes = doc.formes; f.erreur = doc.erreur;
}
let file = Promise.resolve();
function changer(operation) {
  const f = fichierCourant();
  if (!f) return Promise.resolve();
  file = file.then(async () => {
    try {
      const doc = await api('modifier', { fichier: f.fichier, texte: f.texte, operation });
      f.annuler.push(f.texte); f.retablir.length = 0;
      prendreDocument(f, doc);
      if (operation.type === 'supprimer') etat.selection = undefined;
      else if (doc.selection) etat.selection = doc.selection;
      dire('');
    } catch (err) {
      dire(err.message, 'erreur');
    }
    toutAfficher();
  });
  return file;
}
async function relire(f, texte) {
  const doc = await api('lire', { fichier: f.fichier, texte });
  prendreDocument(f, doc);
  if (!f.objets.some((o) => o.id === etat.selection)) etat.selection = undefined;
  toutAfficher();
}
async function annuler() {
  const f = fichierCourant();
  if (!f || f.annuler.length === 0) return;
  f.retablir.push(f.texte);
  await relire(f, f.annuler.pop());
}
async function retablir() {
  const f = fichierCourant();
  if (!f || f.retablir.length === 0) return;
  f.annuler.push(f.texte);
  await relire(f, f.retablir.pop());
}
/** Enregistre chaque fichier modifié (celui qu'on voit et les autres). */
async function enregistrer() {
  await file;
  const modifies = etat.fichiers.filter((f) => f.texte !== f.base);
  if (modifies.length === 0) return;
  const faits = [];
  for (const f of modifies) {
    try {
      const doc = await api('enregistrer', { fichier: f.fichier, texte: f.texte, base: f.base });
      prendreDocument(f, doc);
      f.base = doc.texte;
      faits.push('« ' + f.fichier + ' »');
    } catch (err) {
      dire(f.fichier + ' : ' + err.message, 'erreur');
      afficherEtat();
      return;
    }
  }
  dire(faits.join(', ') + (faits.length > 1 ? ' sont enregistrés' : ' est enregistré') + ' : le jeu se recharge.');
  afficherEtat();
}

// ─── Glisser dans la vue ───
const pas = (n, p) => (etat.aimant ? Math.round(n / p) * p : n);
let geste;
function position(e) {
  const r = $('toile').getBoundingClientRect();
  return [e.clientX - r.left, e.clientY - r.top];
}
$('toile').addEventListener('contextmenu', (e) => e.preventDefault());
$('toile').addEventListener('pointerdown', (e) => {
  $('toile').focus();
  const [px, py] = position(e);
  const f = fichierCourant();
  const o = e.button === 0 && !e.shiftKey ? objetSous(px, py) : undefined;
  $('toile').setPointerCapture(e.pointerId);
  if (o) {
    if (o.id !== etat.selection) choisir(o.id);
    if (!o.modifiable) { dire(o.raison, 'erreur'); geste = { genre: 'rien' }; return; }
    const p = f.places[0];
    const sol = surPlan(rayon(px, py), o.place[1] + p[1]);
    geste = { genre: 'objet', o, depart: [px, py], ecart: sol ? [o.place[0] + p[0] - sol[0], o.place[2] + p[2] - sol[2]] : [0, 0], place: o.place.slice(), rotation: o.rotation.slice(), echelle: o.echelle, bouge: false };
  } else {
    geste = { genre: e.button === 2 || e.shiftKey ? 'deplacerVue' : 'tournerVue', dernier: [px, py], depart: [px, py], bouge: false };
  }
});
$('toile').addEventListener('pointermove', (e) => {
  if (!geste) return;
  const [px, py] = position(e);
  if (geste.genre === 'tournerVue' || geste.genre === 'deplacerVue') {
    const dx = px - geste.dernier[0], dy = py - geste.dernier[1];
    geste.dernier = [px, py];
    if (Math.abs(px - geste.depart[0]) + Math.abs(py - geste.depart[1]) > 3) geste.bouge = true;
    if (geste.genre === 'tournerVue') {
      orbite.lacet -= dx * 0.4;
      orbite.tangage = Math.max(5, Math.min(85, orbite.tangage + dy * 0.3));
    } else {
      const b = base(), k = orbite.distance * 0.0015;
      orbite.cible = [orbite.cible[0] - b.x[0] * dx * k, orbite.cible[1], orbite.cible[2] - b.x[2] * dx * k];
      const avant = unite([-b.z[0], 0, -b.z[2]]);
      orbite.cible = [orbite.cible[0] + avant[0] * dy * k, orbite.cible[1], orbite.cible[2] + avant[2] * dy * k];
    }
    redessiner();
    return;
  }
  if (geste.genre !== 'objet') return;
  const f = fichierCourant(), o = geste.o, p = f.places[0];
  const dx = px - geste.depart[0], dy = py - geste.depart[1];
  if (Math.abs(dx) + Math.abs(dy) > 2) geste.bouge = true;
  if (!geste.bouge) return;
  if (etat.mode === 'deplacer') {
    const sol = surPlan(rayon(px, py), geste.place[1] + p[1]);
    if (sol) o.place = [pas(sol[0] + geste.ecart[0] - p[0], 0.5), geste.place[1], pas(sol[2] + geste.ecart[1] - p[2], 0.5)];
  } else if (etat.mode === 'monter') {
    o.place = [geste.place[0], pas(geste.place[1] - dy * orbite.distance * 0.002, 0.25), geste.place[2]];
  } else if (etat.mode === 'tourner' && o.tourne) {
    o.rotation = [geste.rotation[0], pas(geste.rotation[1] + dx * 0.5, 15), geste.rotation[2]];
  } else if (etat.mode === 'echelle' && o.echelonne) {
    o.echelle = Math.max(0.05, pas(geste.echelle * Math.exp(-dy * 0.01), 0.05));
  }
  apercu(f, o);
  afficherProprietes();
});
function finirGeste(e) {
  if (!geste) return;
  const g = geste;
  geste = undefined;
  try { $('toile').releasePointerCapture(e.pointerId); } catch {}
  if (g.genre === 'tournerVue' && !g.bouge && e.button === 0) { etat.selection = undefined; afficherListe(); afficherProprietes(); dessinerCalque(); }
  if (g.genre !== 'objet' || !g.bouge) return;
  const o = g.o;
  if (etat.mode === 'deplacer' || etat.mode === 'monter') changer({ type: 'deplacer', id: o.id, place: o.place });
  else if (etat.mode === 'tourner' && o.tourne) changer({ type: 'tourner', id: o.id, rotation: o.rotation });
  else if (etat.mode === 'echelle' && o.echelonne) changer({ type: 'echelle', id: o.id, echelle: o.echelle });
}
$('toile').addEventListener('pointerup', finirGeste);
$('toile').addEventListener('pointercancel', finirGeste);
$('toile').addEventListener('wheel', (e) => {
  e.preventDefault();
  orbite.distance = Math.max(2, Math.min(600, orbite.distance * Math.exp(e.deltaY * 0.001)));
  redessiner();
}, { passive: false });

/** Pendant un glisser : la forme de l'objet suit, sans attendre le serveur. */
function apercu(f, o) {
  const forme = f.formes.find((x) => x.ligne === o.ligne);
  if (forme && o.genre === 'instance') {
    forme.src = forme.src.slice();
    forme.src[o.instance] = [o.place[0], o.place[1], o.place[2], o.rotation[0], o.rotation[1], o.rotation[2], o.echelle];
  } else if (forme) {
    forme.x = o.place[0]; forme.y = o.place[1]; forme.z = o.place[2];
    if (o.tourne) { forme.rx = o.rotation[0]; forme.ry = o.rotation[1]; forme.rz = o.rotation[2]; }
    if (o.echelonne) forme.e = o.echelle;
  }
  redessiner();
}

// ─── Les champs du panneau ───
function surChamp(id, faire) {
  $(id).addEventListener('change', () => {
    const o = objetChoisi();
    if (!o) return;
    faire(o);
  });
}
const nombre = (id) => { const n = lire($(id).value); if (!Number.isFinite(n)) { dire('« ' + $(id).value + ' » n’est pas un nombre.', 'erreur'); return undefined; } return n; };
for (const id of ['p-x', 'p-y', 'p-z']) surChamp(id, (o) => {
  const p = [nombre('p-x'), nombre('p-y'), nombre('p-z')];
  if (p.every(Number.isFinite)) changer({ type: 'deplacer', id: o.id, place: p });
});
for (const id of ['p-rx', 'p-ry', 'p-rz']) surChamp(id, (o) => {
  const r = [nombre('p-rx'), nombre('p-ry'), nombre('p-rz')];
  if (r.every(Number.isFinite)) changer({ type: 'tourner', id: o.id, rotation: r });
});
surChamp('p-dir', (o) => { const a = nombre('p-dir'); if (Number.isFinite(a)) changer({ type: 'tourner', id: o.id, rotation: [0, a, 0] }); });
surChamp('p-e', (o) => { const e = nombre('p-e'); if (Number.isFinite(e)) changer({ type: 'echelle', id: o.id, echelle: e }); });
surChamp('p-nom', (o) => changer({ type: 'renommer', id: o.id, nom: $('p-nom').value }));
$('proprietes').addEventListener('submit', (e) => e.preventDefault());

// ─── Les boutons ───
function choisirMode(mode) {
  etat.mode = mode;
  for (const b of document.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
}
for (const b of document.querySelectorAll('[data-mode]')) b.addEventListener('click', () => choisirMode(b.dataset.mode));
$('b-aimant').addEventListener('click', () => { etat.aimant = !etat.aimant; $('b-aimant').setAttribute('aria-pressed', String(etat.aimant)); });
$('b-dupliquer').addEventListener('click', () => { const o = objetChoisi(); if (o) changer({ type: 'dupliquer', id: o.id }); });
$('b-supprimer').addEventListener('click', () => { const o = objetChoisi(); if (o) changer({ type: 'supprimer', id: o.id }); });
$('b-annuler').addEventListener('click', annuler);
$('b-retablir').addEventListener('click', retablir);
$('b-enregistrer').addEventListener('click', enregistrer);
$('b-recentrer').addEventListener('click', recentrer);
function recentrer() {
  const o = objetChoisi(), f = fichierCourant();
  if (!o) return;
  const p = f.places[0];
  orbite.cible = [o.place[0] + p[0], o.place[1] + p[1], o.place[2] + p[2]];
  orbite.distance = Math.min(orbite.distance, 25);
  redessiner();
}
$('fichier').addEventListener('change', () => { etat.courant = Number($('fichier').value); etat.selection = undefined; toutAfficher(); });

// La fenêtre « Ajouter » : les modèles du dossier et les formes simples, posés au centre de la vue.
function ouvrirAjouter() {
  const grille = $('choix-ajouter');
  grille.replaceChildren();
  const bouton = (icone, texte, operation) => {
    const b = document.createElement('button');
    b.type = 'button';
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'ic'); svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', '#' + icone);
    svg.append(use);
    const s = document.createElement('span'); s.textContent = texte;
    b.append(svg, s);
    b.addEventListener('click', () => { $('fenetre-ajouter').close(); ajouter(operation); });
    grille.append(b);
  };
  for (const m of etat.modeles) bouton('i-modele', m, { genre: 'modele', fichier: m });
  bouton('i-cube', 'Cube', { genre: 'cube' });
  bouton('i-sphere', 'Sphère', { genre: 'sphere' });
  bouton('i-plan', 'Plan', { genre: 'plan' });
  bouton('i-lumiere', 'Lumière', { genre: 'lumiere' });
  bouton('i-repere', 'Repère', { genre: 'repere' });
  $('fenetre-ajouter').showModal();
}
function ajouter(op) {
  const f = fichierCourant();
  if (!f) return;
  const p = f.places[0];
  const t = taille();
  const sol = surPlan(rayon(t.l / 2, t.h / 2), p[1]) || orbite.cible;
  const place = [pas(sol[0] - p[0], 0.5), op.genre === 'cube' ? 0.5 : op.genre === 'sphere' ? 0.5 : op.genre === 'lumiere' ? 3 : 0, pas(sol[2] - p[2], 0.5)];
  changer(Object.assign({ type: 'ajouter', place }, op));
}
$('b-ajouter').addEventListener('click', ouvrirAjouter);
$('b-fermer').addEventListener('click', () => $('fenetre-ajouter').close());

// ─── Le clavier ───
window.addEventListener('keydown', (e) => {
  const dansUnChamp = e.target instanceof Element && e.target.closest('input, select, textarea, dialog');
  const ctrl = e.ctrlKey || e.metaKey;
  if (ctrl && e.key.toLowerCase() === 's') { e.preventDefault(); enregistrer(); return; }
  if (dansUnChamp) return;
  if (ctrl && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) retablir(); else annuler(); return; }
  if (ctrl && e.key.toLowerCase() === 'y') { e.preventDefault(); retablir(); return; }
  if (ctrl && e.key.toLowerCase() === 'd') { e.preventDefault(); $('b-dupliquer').click(); return; }
  if (e.key === 'Delete' || e.key === 'Backspace') { if (objetChoisi()) { e.preventDefault(); $('b-supprimer').click(); } return; }
  if (e.key === 'Escape') { etat.selection = undefined; afficherListe(); afficherProprietes(); dessinerCalque(); return; }
  if (e.key === 'a' || e.key === 'A') { ouvrirAjouter(); return; }
  if (e.key === 'f' || e.key === 'F') { recentrer(); return; }
  if (['1', '2', '3', '4'].includes(e.key)) { choisirMode(['deplacer', 'monter', 'tourner', 'echelle'][Number(e.key) - 1]); return; }
  const fleches = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  const o = objetChoisi();
  if (fleches[e.key] && o && o.modifiable && document.activeElement === $('toile')) {
    e.preventDefault();
    const d = fleches[e.key], k = e.shiftKey ? 5 : 0.5;
    changer({ type: 'deplacer', id: o.id, place: [o.place[0] + d[0] * k, o.place[1], o.place[2] + d[1] * k] });
  }
});
window.addEventListener('beforeunload', (e) => {
  if (etat.fichiers.some((f) => f.texte !== f.base)) e.preventDefault();
});
window.addEventListener('resize', () => dessinerCalque());

// ─── Le départ ───
async function demarrer() {
  let donnees;
  try {
    donnees = await api('etat');
  } catch (err) {
    dire(err.message, 'erreur');
    return;
  }
  if (donnees.erreurs) {
    $('erreur-fichier').hidden = false;
    $('erreur-fichier').textContent = 'Le jeu a des erreurs : corrigez-les, il se recompile tout seul. Rechargez ensuite cette page.\n\n' + donnees.erreurs;
  }
  etat.modeles = donnees.modeles;
  etat.fichiers = donnees.fichiers.map((f) => Object.assign(f, { base: f.texte, annuler: [], retablir: [] }));
  const select = $('fichier');
  select.replaceChildren();
  etat.fichiers.forEach((f, i) => {
    const o = document.createElement('option');
    o.value = String(i);
    o.textContent = f.fichier + (f.genre === 'decor' ? (f.places.length > 1 || f.places[0].some((n) => n !== 0) ? ' (décor posé à ' + f.places.map((p) => p.map(ecrire).join(', ')).join(' ; ') + ')' : ' (décor)') : ' (morceau)');
    select.append(o);
  });
  if (etat.fichiers.length === 0 && !donnees.erreurs) {
    $('erreur-fichier').hidden = false;
    $('erreur-fichier').textContent = 'Ce jeu ne pose aucun décor. Ajoutez dans sa scene 3d une ligne comme : decor "village.hscene", puis relancez humalis editer : le fichier est créé.';
  }
  const premier = etat.fichiers[0];
  const reglages = await import('/__editeur/scene.js?fichier=' + encodeURIComponent(premier ? premier.fichier : '')).catch(() => undefined);
  scene = reglages || { largeur: 960, hauteur: 540, ciel: true, environnement: [], contexte: [], materiaux: {} };
  // Le cadre de la vue : la taille de la scène du jeu, posée au mieux dans la place libre.
  const toile = $('toile');
  const ajuster = () => {
    const v = $('vue').getBoundingClientRect();
    const largeur = Math.min(v.width, v.height * scene.largeur / scene.hauteur);
    $('cadre').style.width = Math.floor(largeur) + 'px';
    dessinerCalque();
  };
  new ResizeObserver(ajuster).observe($('vue'));
  ajuster();
  // Une vue d'ensemble du premier fichier.
  if (premier && premier.objets.length) {
    const p = premier.places[0];
    const xs = premier.objets.map((o) => o.place[0] + p[0]), zs = premier.objets.map((o) => o.place[2] + p[2]);
    orbite.cible = [(Math.min.apply(null, xs) + Math.max.apply(null, xs)) / 2, 0, (Math.min.apply(null, zs) + Math.max.apply(null, zs)) / 2];
    orbite.distance = Math.max(12, Math.min(300, Math.max(Math.max.apply(null, xs) - Math.min.apply(null, xs), Math.max.apply(null, zs) - Math.min.apply(null, zs)) * 1.3));
  }
  racine(() => scene3dHumalis(toile, {
    id: 'editeur', racine: '/', largeur: scene.largeur, hauteur: scene.hauteur,
    description: () => 'Vue 3d de ' + (fichierCourant() ? fichierCourant().fichier : 'la scène') + ' : ' + (fichierCourant() ? fichierCourant().objets.length : 0) + ' objets.',
    ciel: scene.ciel || undefined, fond: scene.fond === undefined ? undefined : () => scene.fond,
    get materiaux() { return scene.materiaux; },
    dessiner: () => formes.v,
  }));
  toutAfficher();
  // Pour l'essai dans un navigateur (scripts/essai-editeur-scene.mjs) : l'état lisible, et les gestes à la souris.
  window.editeurScene = { etat, orbite, ecran: (p) => ecran(p), coins: (f, o) => coins(f, o), changer, enregistrer, attendre: () => file };
}
demarrer();
`;
