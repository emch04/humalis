/**
 * simulation.js : la simulation dans une page (Zone 5, S6 ; « simulation "salle" avec base_mobile et cerveau de
 * 800 par 450 »). MuJoCo 4.1.0 (le paquet officiel en WebAssembly) et les programmes (leurs cartes simulées compilées
 * par Emscripten) tournent dans la page, en temps réel, avec le cœur du monde de `humalis lancer` (monde.js) ; le
 * moteur 3d de Humalis (jeux3d.js) dessine les géométries du monde à chaque image.
 *
 * La commande range les fichiers du monde dans public/humalis/simulation/<monde>/ (monde.json : le MJCF, le plan, les
 * programmes ; les modules et le WebAssembly des programmes ; les modèles 3d) et MuJoCo dans public/humalis/mujoco/.
 */
export const SIMULATION_JS = String.raw`// Produit par Humalis : la simulation dans la page (MuJoCo en WebAssembly, licence Apache 2).
import { scene3dHumalis } from './jeux3d.js';
import { tic } from './jeux.js';
import { simulerMonde, programmeWasm } from './monde.js';

const simulations = new Map();
const base = () => (import.meta.env?.BASE_URL ?? '/').replace(/\/?$/, '/');
let mujocoPromesse = null;

/** MuJoCo, chargé une fois pour toutes les simulations de la page. */
function chargerMujoco() {
  mujocoPromesse ??= (async () => {
    const dossier = base() + 'humalis/mujoco/';
    const { default: creer } = await import(/* @vite-ignore */ dossier + 'mujoco.js');
    return creer({ locateFile: (f) => dossier + f });
  })();
  return mujocoPromesse;
}

/* Les géométries de MuJoCo (z vers le haut) dans le repère du moteur 3d (y vers le haut, rotations Y, X puis Z). */
const DEGRES = 180 / Math.PI;
const GEOM = { plan: 0, sphere: 2, capsule: 3, ellipsoide: 4, cylindre: 5, boite: 6, maillage: 7 };

function couleur(rgba, i) {
  const c = (k) => Math.round(Math.max(0, Math.min(1, rgba[4 * i + k])) * 255).toString(16).padStart(2, '0');
  return '#' + c(0) + c(1) + c(2);
}

/** La rotation d'une géométrie (matrice de MuJoCo, par lignes) en angles du moteur, en degrés. */
function angles(r, i) {
  const m = (a, b) => r[9 * i + 3 * a + b];
  // E = C R Cᵀ, avec C : (x, y, z) → (x, z, -y).
  const e = [[m(0, 0), m(0, 2), -m(0, 1)], [m(2, 0), m(2, 2), -m(2, 1)], [-m(1, 0), -m(1, 2), m(1, 1)]];
  // E = Ry(b) Rx(a) Rz(c).
  const s = Math.max(-1, Math.min(1, -e[1][2]));
  const a = Math.asin(s);
  const b = Math.abs(s) < 0.99999 ? Math.atan2(e[0][2], e[2][2]) : Math.atan2(-e[2][0], e[0][0]);
  const c = Math.abs(s) < 0.99999 ? Math.atan2(e[1][0], e[1][1]) : 0;
  return { rx: a * DEGRES, ry: b * DEGRES, rz: c * DEGRES };
}

/** Les formes du moteur 3d pour l'état du monde : chaque géométrie visible, une caméra qui suit le premier robot. */
function formesDuMonde(s) {
  const e = s.etat;
  if (!e) return [{ g: 'vue', x: 0, y: 4, z: 6, cx: 0, cy: 0, cz: 0 }, { g: 'amb', i: 0.6 }];
  const { m, d } = e;
  const formes = [];
  const taille = m.geom_size, rgba = m.geom_rgba, type = m.geom_type, pos = d.geom_xpos, mat = d.geom_xmat;
  for (let i = 0; i < m.ngeom; i++) {
    if (rgba[4 * i + 3] === 0) continue;
    const t = type[i];
    const x = pos[3 * i], y = pos[3 * i + 2], z = -pos[3 * i + 1];
    const c = couleur(rgba, i);
    const sx = taille[3 * i], sy = taille[3 * i + 1], sz = taille[3 * i + 2];
    if (t === GEOM.sphere) { formes.push({ g: 'sphere', x, y, z, r: sx, c }); continue; }
    const rot = angles(mat, i);
    if (t === GEOM.boite) formes.push({ g: 'cube', x, y, z, l: 2 * sx, h: 2 * sz, p: 2 * sy, c, ...rot });
    // Le moteur 3d n'a pas de cylindre : une roue se dessine en boîte de son encombrement (elle tourne, on le voit).
    else if (t === GEOM.cylindre || t === GEOM.capsule) formes.push({ g: 'cube', x, y, z, l: 2 * sx, h: 2 * (sy + (t === GEOM.capsule ? sx : 0)), p: 2 * sx, c, ...rot });
    else if (t === GEOM.ellipsoide) formes.push({ g: 'cube', x, y, z, l: 2 * sx, h: 2 * sz, p: 2 * sy, c, ...rot });
    else if (t === GEOM.plan) formes.push({ g: 'cube', x, y: y - 0.01, z, l: 2 * (sx || 20), h: 0.02, p: 2 * (sy || 20), c, ...rot });
  }
  const corps = s.premierRobot;
  const cx = corps >= 0 ? d.xpos[3 * corps] : 0, cy = corps >= 0 ? d.xpos[3 * corps + 2] : 0, cz = corps >= 0 ? -d.xpos[3 * corps + 1] : 0;
  formes.push({ g: 'vue', x: cx - 1.8, y: cy + 1.6, z: cz + 1.8, cx, cy, cz, ch: 55 });
  formes.push({ g: 'soleil', dx: 1, dy: -2, dz: -1 });
  formes.push({ g: 'amb', i: 0.45 });
  return formes;
}

async function demarrer(s) {
  if (s.arret) s.arret.arrete = true;
  await s.encours;
  const arret = { arrete: false };
  s.arret = arret;
  s.encours = (async () => {
    const dossier = base() + 'humalis/simulation/' + encodeURIComponent(s.options.monde) + '/';
    const donnees = await (await fetch(dossier + 'monde.json')).json();
    const mujoco = await chargerMujoco();
    const modeles = await Promise.all(donnees.modeles.map(async (nom) => ({ nom, octets: new Uint8Array(await (await fetch(dossier + nom)).arrayBuffer()) })));
    const programmes = await Promise.all(donnees.programmes.map(async (p) => {
      const { default: fabrique } = await import(/* @vite-ignore */ dossier + p.module);
      return programmeWasm(p.nom, p.robots, fabrique, { module: { locateFile: (f) => dossier + f }, erreur: (t) => console.error(t) });
    }));
    if (arret.arrete) { for (const p of programmes) p.arreter(); return; }
    s.toile.dataset.etat = 'en-cours';
    await simulerMonde({
      mujoco, mjcf: donnees.mjcf, modeles, plan: donnees.plan, programmes, pendant: Infinity, vitesse: 1, arret,
      ecrire: (ligne) => {
        s.journal.push(ligne);
        if (s.journal.length > 500) s.journal.shift();
        s.toile.dispatchEvent(new CustomEvent('humalis:journal', { detail: ligne }));
      },
      pret: (etat) => {
        s.etat = etat;
        const premier = donnees.plan.robots[0];
        s.premierRobot = premier ? etat.mj.mj_name2id(etat.m, etat.mj.mjtObj.mjOBJ_BODY.value, premier.corps) : -1;
      },
      erreur: (t) => console.error(t),
    });
    s.etat = null;
  })().catch((erreur) => {
    s.etat = null;
    s.toile.dataset.etat = 'erreur';
    console.error('simulation « ' + s.options.monde + ' » : ' + (erreur?.message ?? erreur));
  });
  return s.encours;
}

/** « simulation "salle" … de 800 par 450 » : la toile, dessinée par le moteur 3d, et le monde qui tourne. */
export function simulationHumalis(toile, options) {
  const s = { toile, options, etat: null, premierRobot: -1, journal: [], arret: null, encours: null };
  simulations.set(options.monde, s);
  toile.dataset.etat = 'chargement';
  // L'état du monde, lisible par les essais et par les outils de la page.
  toile.humalisSimulation = { journal: () => s.journal.slice(), rapport: () => s.etat?.rapport() ?? null };
  scene3dHumalis(toile, {
    id: options.id, racine: base(), largeur: options.largeur, hauteur: options.hauteur, boucle: true,
    description: () => options.description,
    get materiaux() { return {}; },
    dessiner: () => formesDuMonde(s),
  });
  demarrer(s);
  // Le moteur 3d redemande ses formes à chaque « tic » : une fois par image, tant que la toile est dans la page.
  const image = () => {
    if (!toile.isConnected) return;
    tic.v = tic.v + 1;
    requestAnimationFrame(image);
  };
  requestAnimationFrame(image);
}

/** « recommencer la simulation "salle" » : le monde et ses programmes repartent du début. */
export async function recommencerSimulationHumalis(monde) {
  const s = simulations.get(monde);
  if (s) await demarrer(s);
}
`;
