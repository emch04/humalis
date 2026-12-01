/**
 * La 3D sur le web et le bureau (niveau 3 des jeux, plan 2026-12-01-jeux-niveaux-2-3) : le module
 * `humalis/jeux3d.js` du moteur, notre propre moteur de rendu sur WebGL 2 (approche A). Il lit les modèles
 * convertis à la compilation (.hmod, src/ri/modeles.ts), joue leurs animations (nœuds et squelettes, ceux-ci
 * calculés sur le processeur), dessine cubes, sphères et plans, éclaire avec le soleil, 8 lumières et la lumière
 * ambiante (src/cibles/commun/nuanceurs.ts), et répond au doigt, à la souris et aux sons placés.
 *
 * Repère : des mètres, y vers le haut (celui du glTF) ; angles en degrés ; rotation en y, puis x, puis z.
 */
import type { NoeudVue, Valeur } from '../../ri/types.js';
import type { FormeRI, MateriauRI, SceneRI } from '../../ri/jeux.js';
import { nomDeLaCopie } from '../../ri/medias.js';
import { CIEL, GLSL_CIEL_PIXELS, GLSL_CIEL_SOMMETS, GLSL_PIXELS, GLSL_SOMMETS, LUMIERES_MAX } from './nuanceurs.js';
import type { TraduireJs } from './jeux-web.js';

/** Les noms que le module exporte : une variable du programme ne peut pas les cacher. */
export const NOMS_JEUX3D = ['scene3dHumalis', 'jeuTournerCamera', 'jeuObjetTouche'];

const chaine = (t: string) => JSON.stringify(t);

export const JEUX3D_JS = String.raw`// Produit par Humalis : la 3D (modèles glTF convertis, formes, lumières, caméra), dessinée avec WebGL 2.
import { effet, nettoyer, signalerErreur } from './moteur.js';
import { tic, definirEcouteur } from './jeux.js';
import { DESSINS } from './dessins3d.js';

const PAS = 1000 / 60;
const RAD = Math.PI / 180;

// ─── Les matrices (4 × 4, par colonnes) ───
const identite = () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
function multiplier(a, b) {
  const r = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let l = 0; l < 4; l++) for (let k = 0; k < 4; k++) r[c * 4 + l] += a[k * 4 + l] * b[c * 4 + k];
  return r;
}
function depuisTRS(t, q, s) {
  const [x, y, z, w] = q;
  return [
    (1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0,
    2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0,
    2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0,
    t[0], t[1], t[2], 1,
  ];
}
/** Une rotation en degrés, appliquée en y, puis x, puis z : un quaternion. */
function quaternionDe(rx, ry, rz) {
  const q = (axe, a) => { const s = Math.sin((a * RAD) / 2); return [axe[0] * s, axe[1] * s, axe[2] * s, Math.cos((a * RAD) / 2)]; };
  const m = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
  return m(m(q([0, 1, 0], ry), q([1, 0, 0], rx)), q([0, 0, 1], rz));
}
function perspective(champ, rapport, pres, loin) {
  const f = 1 / Math.tan((champ * RAD) / 2);
  return [f / rapport, 0, 0, 0, 0, f, 0, 0, 0, 0, (loin + pres) / (pres - loin), -1, 0, 0, (2 * loin * pres) / (pres - loin), 0];
}
const sous = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const croix = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const point = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unite = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
function regarder(oeil, cible) {
  const z = unite(sous(oeil, cible));
  let x = croix([0, 1, 0], z);
  if (Math.hypot(...x) < 1e-6) x = [1, 0, 0];
  x = unite(x);
  const y = croix(z, x);
  return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -point(x, oeil), -point(y, oeil), -point(z, oeil), 1];
}
/** La matrice des normales : l'inverse transposée de la partie 3 × 3 (par colonnes). */
function normalesDe(m) {
  const [a, b, c, d, e, f, g, h, i] = [m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]];
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
  const det = a * A + b * B + c * C || 1;
  return [A / det, B / det, C / det, -(b * i - c * h) / det, (a * i - c * g) / det, -(a * h - b * g) / det, (b * f - c * e) / det, -(a * f - c * d) / det, (a * e - b * d) / det];
}
function inverser(m) {
  const r = new Array(16);
  const [a00, a01, a02, a03, a10, a11, a12, a13, a20, a21, a22, a23, a30, a31, a32, a33] = m;
  const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11;
  const b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12, b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30;
  const b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
  const det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06 || 1;
  r[0] = (a11 * b11 - a12 * b10 + a13 * b09) / det; r[1] = (a02 * b10 - a01 * b11 - a03 * b09) / det; r[2] = (a31 * b05 - a32 * b04 + a33 * b03) / det; r[3] = (a22 * b04 - a21 * b05 - a23 * b03) / det;
  r[4] = (a12 * b08 - a10 * b11 - a13 * b07) / det; r[5] = (a00 * b11 - a02 * b08 + a03 * b07) / det; r[6] = (a32 * b02 - a30 * b05 - a33 * b01) / det; r[7] = (a20 * b05 - a22 * b02 + a23 * b01) / det;
  r[8] = (a10 * b10 - a11 * b08 + a13 * b06) / det; r[9] = (a01 * b08 - a00 * b10 - a03 * b06) / det; r[10] = (a30 * b04 - a31 * b02 + a33 * b00) / det; r[11] = (a21 * b02 - a20 * b04 - a23 * b00) / det;
  r[12] = (a11 * b07 - a10 * b09 - a12 * b06) / det; r[13] = (a00 * b09 - a01 * b07 + a02 * b06) / det; r[14] = (a31 * b01 - a30 * b03 - a32 * b00) / det; r[15] = (a20 * b03 - a21 * b01 + a22 * b00) / det;
  return r;
}
const nombre = (v, defaut = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : defaut);

// ─── Les couleurs ───
const COULEUR = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const signalees = new Set();
/** "#rrggbb" en couleur linéaire (les calculs de lumière se font sans la courbe de l'écran). */
function lineaire(c, defaut) {
  if (c === undefined || c === null) return defaut;
  if (!COULEUR.test(String(c))) {
    if (!signalees.has(c)) { signalees.add(c); signalerErreur(new Error('« ' + c + ' » n’est pas une couleur : écrivez "#e63946" (ou "#e34").')); }
    return defaut;
  }
  let h = String(c).slice(1);
  if (h.length === 3) h = h.replace(/./g, (x) => x + x);
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.pow(v / 255, 2.2));
}

// ─── Les géométries : cube, sphère et plan, de taille 1, centrés ───
function geometrieCube() {
  const faces = [[[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]]];
  const p = [], n = [], u = [], i = [];
  faces.forEach(([nn, x, y], f) => {
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      p.push(...[0, 1, 2].map((k) => (nn[k] + a * x[k] + b * y[k]) / 2));
      n.push(...nn);
      u.push((a + 1) / 2, (1 - b) / 2);
    }
    i.push(f * 4, f * 4 + 1, f * 4 + 2, f * 4, f * 4 + 2, f * 4 + 3);
  });
  return { p, n, u, i };
}
function geometrieSphere() {
  const p = [], n = [], u = [], i = [];
  const L = 32, H = 16;
  for (let y = 0; y <= H; y++) for (let x = 0; x <= L; x++) {
    const t = (y / H) * Math.PI, f = (x / L) * Math.PI * 2;
    const v = [Math.sin(t) * Math.cos(f), Math.cos(t), -Math.sin(t) * Math.sin(f)];
    p.push(...v); n.push(...v); u.push(x / L, y / H);
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < L; x++) { const a = y * (L + 1) + x, b = a + L + 1; i.push(a, b, a + 1, a + 1, b, b + 1); }
  return { p, n, u, i };
}
const geometriePlan = () => ({ p: [-0.5, 0, 0.5, 0.5, 0, 0.5, 0.5, 0, -0.5, -0.5, 0, -0.5], n: [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], u: [0, 1, 1, 1, 1, 0, 0, 0], i: [0, 1, 2, 0, 2, 3] });

// ─── Les modèles (.hmod, src/ri/modeles.ts) ───
/** Un modèle converti : ses listes de nombres lues en place, ses animations, ses images en Blob. */
function lireHmod(octets, adresse) {
  const vue = new DataView(octets);
  if (vue.getUint32(0, false) !== 0x484d4f44) throw new Error('« ' + adresse + ' » n’est pas un modèle converti par Humalis.');
  const longueur = vue.getUint32(8, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(octets, 12, longueur)));
  const debut = 12 + longueur;
  const f = ([o, n]) => new Float32Array(octets, debut + o, n);
  const e = ([o, n]) => new Uint32Array(octets, debut + o, n);
  return {
    ...json,
    primitives: json.maillages.map((liste) => liste.map((p) => ({ ...p, P: f(p.positions), N: f(p.normales), U: f(p.uvs), I: e(p.indices), J: p.articulations ? f(p.articulations) : null, W: p.poids ? f(p.poids) : null }))),
    inverses: json.peaux.map((s) => f(s.inverses)),
    pistes: json.animations.map((a) => ({ ...a, canaux: a.canaux.map((c) => ({ ...c, T: f(c.temps), V: f(c.valeurs) })) })),
    blobs: typeof Blob === 'undefined' ? [] : json.images.map((im) => new Blob([new Uint8Array(octets, debut + im.debut, im.longueur)], { type: im.type })),
  };
}
const modeles = new Map();
/** Le modèle à cette adresse : lu une fois ; undefined tant qu'il arrive. */
function modeleDe(adresse, redessiner) {
  let m = modeles.get(adresse);
  if (!m) {
    m = { pret: false, attente: [] };
    modeles.set(adresse, m);
    fetch(adresse).then((r) => {
      if (!r.ok) throw new Error('le modèle « ' + adresse + ' » est introuvable.');
      return r.arrayBuffer();
    }).then((octets) => {
      Object.assign(m, lireHmod(octets, adresse), { pret: true });
      for (const r of m.attente.splice(0)) r();
    }).catch((erreur) => signalerErreur(erreur));
  }
  if (!m.pret && redessiner && !m.attente.includes(redessiner)) m.attente.push(redessiner);
  return m.pret ? m : undefined;
}

/** Les matrices des nœuds d'un modèle, à ce moment de cette animation (en boucle). */
function posesDe(m, nomAnimation, temps) {
  const locaux = m.noeuds.map((n) => (n.m ? { m: n.m } : { t: [...n.t], r: [...n.r], s: [...n.s] }));
  const piste = nomAnimation === undefined ? undefined : m.pistes.find((a) => a.nom === nomAnimation);
  if (nomAnimation !== undefined && !piste && !signalees.has('anim:' + nomAnimation)) {
    signalees.add('anim:' + nomAnimation);
    signalerErreur(new Error('le modèle n’a pas d’animation « ' + nomAnimation + ' ». Animations : ' + (m.pistes.map((a) => a.nom).join(', ') || 'aucune') + '.'));
  }
  if (piste && piste.duree > 0) {
    const t = temps % piste.duree;
    for (const c of piste.canaux) {
      const local = locaux[c.noeud];
      if (!local || local.m) continue;
      const T = c.T, V = c.V, k = c.chemin === 'r' ? 4 : 3;
      let i = 0;
      while (i < T.length - 1 && T[i + 1] <= t) i++;
      const j = Math.min(i + 1, T.length - 1);
      const a = T[j] > T[i] && !c.marche ? Math.min(1, Math.max(0, (t - T[i]) / (T[j] - T[i]))) : 0;
      const A = Array.from(V.subarray(i * k, i * k + k)), B = Array.from(V.subarray(j * k, j * k + k));
      if (k === 4) {
        // Le plus court chemin entre deux rotations (slerp).
        let d = point(A, B) + A[3] * B[3];
        if (d < 0) { B.forEach((v, n) => (B[n] = -v)); d = -d; }
        let wa = 1 - a, wb = a;
        if (d < 0.9995) { const o = Math.acos(d), so = Math.sin(o); wa = Math.sin((1 - a) * o) / so; wb = Math.sin(a * o) / so; }
        const q = A.map((v, n) => v * wa + B[n] * wb);
        const l = Math.hypot(...q) || 1;
        local.r = q.map((v) => v / l);
      } else local[c.chemin] = A.map((v, n) => v + (B[n] - v) * a);
    }
  }
  const mondes = new Array(m.noeuds.length);
  const visiter = (i, parent) => {
    const l = locaux[i];
    mondes[i] = multiplier(parent, l.m ?? depuisTRS(l.t, l.r, l.s));
    for (const e of m.noeuds[i].enfants) visiter(e, mondes[i]);
  };
  for (const r of m.racines) visiter(r, identite());
  return mondes;
}

/** Les sommets et les triangles d'un modèle au repos, dans son repère (niveau 4 : sa forme solide) ; undefined tant qu'il arrive. */
function geometrieDe(f, redessiner) {
  const m = f.m ? modeleDe(f.m, redessiner) : undefined;
  if (!m) return undefined;
  if (m.geometrie) return m.geometrie;
  const mondes = posesDe(m, undefined, 0);
  const points = [], indices = [];
  m.noeuds.forEach((noeud, i) => {
    if (noeud.maillage === undefined) return;
    const mat = noeud.peau !== undefined ? identite() : mondes[i];
    for (const p of m.primitives[noeud.maillage]) {
      const base = points.length / 3;
      for (let v = 0; v < p.P.length; v += 3) {
        const [x, y, z] = [p.P[v], p.P[v + 1], p.P[v + 2]];
        for (let l = 0; l < 3; l++) points.push(mat[l] * x + mat[4 + l] * y + mat[8 + l] * z + mat[12 + l]);
      }
      for (const k of p.I) indices.push(base + k);
    }
  });
  m.geometrie = { points: new Float32Array(points), indices: new Uint32Array(indices) };
  return m.geometrie;
}

/** Les sommets d'une primitive à peau, placés par les os (sur le processeur) : positions et normales. */
function peau(m, p, peau, mondes) {
  const s = m.peaux[peau];
  const os = s.articulations.map((n, k) => multiplier(mondes[n], Array.from(m.inverses[peau].subarray(k * 16, k * 16 + 16))));
  const n = p.P.length / 3;
  const P = new Float32Array(p.P.length), N = new Float32Array(p.N.length);
  for (let v = 0; v < n; v++) {
    const mat = new Array(16).fill(0);
    for (let k = 0; k < 4; k++) {
      const w = p.W[v * 4 + k];
      if (!w) continue;
      const o = os[p.J[v * 4 + k]] ?? identite();
      for (let c = 0; c < 16; c++) mat[c] += o[c] * w;
    }
    const [x, y, z] = [p.P[v * 3], p.P[v * 3 + 1], p.P[v * 3 + 2]];
    const [a, b, c] = [p.N[v * 3], p.N[v * 3 + 1], p.N[v * 3 + 2]];
    for (let l = 0; l < 3; l++) {
      P[v * 3 + l] = mat[l] * x + mat[4 + l] * y + mat[8 + l] * z + mat[12 + l];
      N[v * 3 + l] = mat[l] * a + mat[4 + l] * b + mat[8 + l] * c;
    }
  }
  return { P, N };
}

// ─── Le rendu WebGL 2 ───
function programme(gl, sommets, pixels) {
  const compiler = (genre, source) => {
    const s = gl.createShader(genre);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('le programme de dessin ne se compile pas : ' + gl.getShaderInfoLog(s));
    return s;
  };
  const p = gl.createProgram();
  gl.attachShader(p, compiler(gl.VERTEX_SHADER, sommets));
  gl.attachShader(p, compiler(gl.FRAGMENT_SHADER, pixels));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('le programme de dessin ne se lie pas : ' + gl.getProgramInfoLog(p));
  const u = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const nom = gl.getActiveUniform(p, i).name.replace(/\[0\]$/, ''); u[nom] = gl.getUniformLocation(p, nom); }
  return { p, u };
}
function tamponDe(gl, g, dynamique) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const attribut = (lieu, donnees, taille) => {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, donnees instanceof Float32Array ? donnees : new Float32Array(donnees), dynamique ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
    gl.enableVertexAttribArray(lieu);
    gl.vertexAttribPointer(lieu, taille, gl.FLOAT, false, 0, 0);
    return b;
  };
  const bP = attribut(0, g.p, 3), bN = attribut(1, g.n, 3);
  attribut(2, g.u, 2);
  const bi = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bi);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, g.i instanceof Uint32Array ? g.i : new Uint32Array(g.i), gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return { vao, n: g.i.length, bP, bN };
}

/** Le moteur d'une scène : son contexte WebGL 2, ses programmes, ses tampons et ses textures. */
function moteur3d(toile, redessiner) {
  const gl = toile.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: false });
  if (!gl) throw new Error('ce navigateur ne sait pas dessiner en 3d (WebGL 2) : la scène reste vide.');
  const formes = programme(gl, ${chaine('§SOMMETS§')}, ${chaine('§PIXELS§')});
  const ciel = programme(gl, ${chaine('§CIEL_SOMMETS§')}, ${chaine('§CIEL_PIXELS§')});
  const geometries = { cube: tamponDe(gl, geometrieCube()), sphere: tamponDe(gl, geometrieSphere()), plan: tamponDe(gl, geometriePlan()) };
  const blanc = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, blanc);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
  const textures = new Map();
  /** Une texture lue d'une adresse ou d'un Blob : le blanc tant qu'elle arrive. */
  const texture = (cle, source) => {
    let t = textures.get(cle);
    if (!t) {
      t = { tex: null };
      textures.set(cle, t);
      const charger = typeof source === 'string' ? fetch(source).then((r) => r.blob()) : Promise.resolve(source);
      charger.then((b) => createImageBitmap(b, { imageOrientation: 'none' })).then((image) => {
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
        t.tex = tex;
        redessiner();
      }).catch((erreur) => signalerErreur(new Error('la texture « ' + cle + ' » ne se lit pas : ' + erreur.message)));
    }
    return t.tex ?? blanc;
  };
  const tampons = new Map();
  return { gl, formes, ciel, geometries, blanc, texture, tampons };
}

// ─── La caméra, les lumières, et ce que la scène dessine ───
let angleCamera = 0;
/** « tourner la camera de 15 » : l'angle horizontal de la caméra de chaque scène 3d, en degrés. */
export function jeuTournerCamera(degres) {
  angleCamera += nombre(Number(degres));
}
const scenes = new Set();

/** La boîte d'une fiche 3d : son centre et ses demi-tailles, ou une sphère. */
function boite3d(f) {
  if (f == null || typeof f !== 'object') return undefined;
  const c = [nombre(f.x), nombre(f.y), nombre(f.z)];
  if (typeof f.rayon === 'number') return { c, r: f.rayon };
  return { c, d: [nombre(f.largeur) / 2, nombre(f.hauteur) / 2, nombre(f.profondeur) / 2] };
}

/** La caméra d'une scène à ce pas : l'œil, ce qu'il regarde, le champ de vision. */
function cameraDe(etat, liste) {
  let cam;
  for (const f of liste) if (f.g === 'vue' || f.g === 'suit') cam = f;
  const champ = cam && cam.ch !== undefined ? Math.max(10, Math.min(170, nombre(cam.ch, 60))) : 60;
  if (cam?.g === 'suit') {
    const b = boite3d(cam.s);
    const cible = b ? b.c : [0, 0, 0];
    const d = Math.max(0.1, nombre(cam.d, 6));
    const a = (nombre(cam.s?.rotation, 0) + angleCamera) * RAD;
    let voulu = [cible[0] - Math.sin(a) * d, cible[1] + d / 3, cible[2] - Math.cos(a) * d];
    // « sans traverser les murs » (niveau 4) : l'œil s'arrête devant le premier mur entre la cible et lui.
    const vise = [cible[0], cible[1] + 1, cible[2]];
    if (cam.st && etat.monde) voulu = etat.monde.camera(vise, voulu);
    // Un lissage à pas fixe : la caméra rejoint sa place sans à-coups, la même chose sur chaque appareil.
    if (!etat.oeil || etat.sauter) { etat.oeil = voulu; etat.sauter = false; }
    const oeil = cam.st && etat.monde ? etat.monde.camera(vise, etat.oeil) : etat.oeil;
    return { oeil, cible, voulu, champ };
  }
  const oeil = cam ? [nombre(cam.x), nombre(cam.y, 2), nombre(cam.z, 8)] : [0, 2, 8];
  let cible = cam ? [nombre(cam.cx), nombre(cam.cy), nombre(cam.cz)] : [0, 0, 0];
  if (angleCamera) {
    const v = sous(cible, oeil), a = -angleCamera * RAD;
    cible = [oeil[0] + v[0] * Math.cos(a) - v[2] * Math.sin(a), cible[1], oeil[2] + v[0] * Math.sin(a) + v[2] * Math.cos(a)];
  }
  return { oeil, cible, champ };
}

/** Le pas d'une scène (60 par seconde) : le temps des animations, le lissage de la caméra qui suit. */
function avancer(etat) {
  etat.pas++;
  const c = etat.camera;
  if (c?.voulu && etat.oeil) etat.oeil = etat.oeil.map((v, i) => v + (c.voulu[i] - v) * 0.15);
}

function dessiner(m, etat, options, liste, toile) {
  const gl = m.gl;
  const ratio = window.devicePixelRatio || 1;
  const largeur = Math.max(1, Math.round(toile.clientWidth * ratio)), hauteur = Math.max(1, Math.round((largeur * options.hauteur) / options.largeur));
  if (toile.width !== largeur || toile.height !== hauteur) { toile.width = largeur; toile.height = hauteur; }
  gl.viewport(0, 0, largeur, hauteur);
  const fond = options.fond ? lineaire(options.fond(), [0, 0, 0]).map((v) => Math.pow(v, 1 / 2.2)) : null;
  gl.clearColor(fond ? fond[0] : 0, fond ? fond[1] : 0, fond ? fond[2] : 0, fond || options.ciel ? 1 : 0);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  if (options.ciel) {
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(m.ciel.p);
    gl.uniform3fv(m.ciel.u.uHaut, ${JSON.stringify(CIEL.haut)});
    gl.uniform3fv(m.ciel.u.uBas, ${JSON.stringify(CIEL.bas)});
    gl.bindVertexArray(null);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  // Les deux faces sont dessinées (la normale se retourne derrière) : un modèle mal orienté reste entier.
  gl.enable(gl.DEPTH_TEST);
  gl.disable(gl.CULL_FACE);
  const camera = (etat.camera = cameraDe(etat, liste));
  const vue = regarder(camera.oeil, camera.cible);
  const projection = perspective(camera.champ, options.largeur / options.hauteur, 0.1, 1000);
  etat.vueProjection = multiplier(projection, vue);
  const u = m.formes.u;
  gl.useProgram(m.formes.p);
  gl.uniformMatrix4fv(u.uVueProjection, false, etat.vueProjection);
  gl.uniform3fv(u.uCamera, camera.oeil);
  // Les lumières : sans soleil ni lumière écrits, un soleil par défaut, pour que la scène ne soit pas noire.
  const soleil = liste.find((f) => f.g === 'soleil');
  const lumieres = liste.filter((f) => f.g === 'lum').slice(0, ${LUMIERES_MAX});
  const ambiante = liste.find((f) => f.g === 'amb');
  const dirSoleil = soleil ? unite([nombre(soleil.dx), nombre(soleil.dy, -1), nombre(soleil.dz)]) : unite([1, -1, -0.5]);
  const forceSoleil = soleil ? Math.max(0, nombre(soleil.i, 3)) : lumieres.length ? 0 : 3;
  const couleurSoleil = soleil ? lineaire(soleil.c, [1, 1, 1]) : [1, 1, 1];
  gl.uniform3fv(u.uSoleilDirection, dirSoleil);
  gl.uniform3fv(u.uSoleil, couleurSoleil.map((v) => v * forceSoleil));
  const fa = ambiante ? Math.max(0, Math.min(1, nombre(ambiante.i, 0.2))) : 0.15;
  gl.uniform3fv(u.uAmbiante, lineaire(ambiante?.c, [1, 1, 1]).map((v) => v * fa));
  gl.uniform1i(u.uNombreLumieres, lumieres.length);
  if (lumieres.length) {
    gl.uniform4fv(u.uLumieres, lumieres.flatMap((l) => [nombre(l.x), nombre(l.y), nombre(l.z), Math.max(0.01, nombre(l.p, 10))]));
    gl.uniform3fv(u.uCouleursLumieres, lumieres.flatMap((l) => lineaire(l.c, [1, 1, 1]).map((v) => v * Math.max(0, nombre(l.i, 10)))));
  }
  gl.activeTexture(gl.TEXTURE0);
  gl.uniform1i(u.uTexture, 0);
  const materiau = (couleur, metal, rugosite, tex) => {
    gl.uniform4fv(u.uCouleur, [...couleur, 1]);
    gl.uniform1f(u.uMetal, Math.max(0, Math.min(1, metal)));
    gl.uniform1f(u.uRugosite, Math.max(0, Math.min(1, rugosite)));
    gl.bindTexture(gl.TEXTURE_2D, tex ?? m.blanc);
  };
  const placer = (modele) => {
    gl.uniformMatrix4fv(u.uModele, false, modele);
    gl.uniformMatrix3fv(u.uNormales, false, normalesDe(modele));
  };
  const temps = etat.pas / 60;
  for (const f of liste) {
    const position = [nombre(f.x), nombre(f.y), nombre(f.z)];
    // Un corps qui bouge (niveau 4) se dessine tourné comme lui.
    const rotation = (f.ph === 'mobile' && etat.monde?.orientation(f)) || quaternionDe(nombre(f.rx), nombre(f.ry), nombre(f.rz));
    const e = nombre(f.e, 1);
    if (f.g === 'cube' || f.g === 'sphere' || f.g === 'plan') {
      const taille = f.g === 'sphere' ? [2 * nombre(f.r, 1), 2 * nombre(f.r, 1), 2 * nombre(f.r, 1)] : [nombre(f.l, 1), f.g === 'plan' ? 1 : nombre(f.h, 1), nombre(f.p, 1)];
      placer(depuisTRS(position, rotation, taille.map((t) => t * e)));
      const mat = f.mat ? etat.materiaux?.[f.mat] : undefined;
      const couleur = lineaire(mat ? mat.c : f.c, [0.8, 0.8, 0.8]);
      materiau(couleur, nombre(mat?.m, 0), nombre(mat?.r, 0.5), mat?.t ? m.texture(mat.t, mat.t) : undefined);
      const g = m.geometries[f.g];
      gl.bindVertexArray(g.vao);
      gl.drawElements(gl.TRIANGLES, g.n, gl.UNSIGNED_INT, 0);
    } else if ((f.g === 'mod' || f.g === 'veh') && f.m) {
      const modele = modeleDe(f.m, options.redessiner);
      if (!modele) continue;
      const racine = depuisTRS(position, rotation, [e, e, e]);
      const mondes = posesDe(modele, f.a === undefined ? undefined : String(f.a), temps);
      modele.noeuds.forEach((noeud, i) => {
        if (noeud.maillage === undefined) return;
        modele.primitives[noeud.maillage].forEach((p, k) => {
          const cle = f.m + '#' + noeud.maillage + '#' + k + (noeud.peau !== undefined ? '#' + i : '');
          let t = m.tampons.get(cle);
          if (!t) { t = tamponDe(gl, { p: p.P, n: p.N, u: p.U, i: p.I }, noeud.peau !== undefined); m.tampons.set(cle, t); }
          if (noeud.peau !== undefined && p.J) {
            // Une peau : les sommets sont déjà dans le repère du modèle ; seule la racine les place.
            const s = peau(modele, p, noeud.peau, mondes);
            gl.bindBuffer(gl.ARRAY_BUFFER, t.bP); gl.bufferSubData(gl.ARRAY_BUFFER, 0, s.P);
            gl.bindBuffer(gl.ARRAY_BUFFER, t.bN); gl.bufferSubData(gl.ARRAY_BUFFER, 0, s.N);
            placer(racine);
          } else placer(multiplier(racine, mondes[i]));
          const mat = modele.materiaux[p.materiau];
          const c = mat ? mat.couleur : [0.8, 0.8, 0.8, 1];
          materiau([c[0], c[1], c[2]], mat ? mat.metal : 0, mat ? mat.rugosite : 0.5, mat && mat.texture !== undefined ? m.texture(f.m + '#image' + mat.texture, modele.blobs[mat.texture]) : undefined);
          gl.bindVertexArray(t.vao);
          gl.drawElements(gl.TRIANGLES, t.n, gl.UNSIGNED_INT, 0);
        });
      });
    }
  }
  gl.bindVertexArray(null);
  // Les dessins écrits à la main (« utiliser dessin 3d … ») : après les formes, dans la même passe.
  for (const f of liste) {
    if (f.g !== 'natif') continue;
    const dessin = DESSINS[f.n];
    if (typeof dessin !== 'function') {
      if (!signalees.has('natif:' + f.n)) { signalees.add('natif:' + f.n); signalerErreur(new Error('le dessin « ' + f.n + ' » n’a pas de fichier pour le web : ajoutez « sur web "./natif/….js" » à sa déclaration.')); }
      continue;
    }
    const e = nombre(f.e, 1);
    try {
      dessin({ gl, vueProjection: etat.vueProjection, camera: camera.oeil, modele: depuisTRS([nombre(f.x), nombre(f.y), nombre(f.z)], quaternionDe(nombre(f.rx), nombre(f.ry), nombre(f.rz)), [e, e, e]), temps, reglages: f.r ?? {} });
    } catch (erreur) {
      if (!signalees.has('natif!' + f.n)) { signalees.add('natif!' + f.n); signalerErreur(erreur); }
    }
  }
}

/** Le rayon de l'œil vers le point touché (coordonnées de la scène à l'écran) : son départ et sa direction. */
function rayon(etat, options, x, y) {
  if (!etat.vueProjection) return undefined;
  const inv = inverser(etat.vueProjection);
  const ndc = [(x / options.largeur) * 2 - 1, 1 - (y / options.hauteur) * 2];
  const ouvrir = (z) => { const v = [0, 1, 2, 3].map((l) => inv[l] * ndc[0] + inv[4 + l] * ndc[1] + inv[8 + l] * z + inv[12 + l]); return [v[0] / v[3], v[1] / v[3], v[2] / v[3]]; };
  const a = ouvrir(-1), b = ouvrir(1);
  return { o: a, d: unite(sous(b, a)) };
}
function touche(r, b) {
  if (!r || !b) return false;
  if (b.r !== undefined) {
    const oc = sous(r.o, b.c), p = point(oc, r.d), q = point(oc, oc) - b.r * b.r;
    return p * p - q >= 0 && (-p + Math.sqrt(Math.max(0, p * p - q))) >= 0;
  }
  let tmin = -Infinity, tmax = Infinity;
  for (let k = 0; k < 3; k++) {
    const lo = b.c[k] - b.d[k], hi = b.c[k] + b.d[k];
    if (Math.abs(r.d[k]) < 1e-9) { if (r.o[k] < lo || r.o[k] > hi) return false; continue; }
    let t1 = (lo - r.o[k]) / r.d[k], t2 = (hi - r.o[k]) / r.d[k];
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
  }
  return tmax >= Math.max(tmin, 0);
}
/** « si l'utilisateur touche voiture » : un doigt posé sur une scène 3d, dont le rayon rencontre la fiche. */
export function jeuObjetTouche(fiche) {
  const b = boite3d(fiche);
  for (const s of scenes) for (const p of s.poses.values()) if (touche(rayon(s.etat, s.options, p.x, p.y), b)) return true;
  return false;
}

// L'écouteur des sons placés : la caméra de la première scène 3d ouverte.
definirEcouteur((depuis) => {
  const s = scenes.values().next().value;
  const b = boite3d(depuis);
  if (!s?.etat.camera || !b) return { balance: 0, volume: 1 };
  const { oeil, cible } = s.etat.camera;
  const avant = unite(sous(cible, oeil)), droite = unite(croix(avant, [0, 1, 0]));
  const v = sous(b.c, oeil), distance = Math.hypot(...v);
  return { balance: distance > 1e-6 ? point(unite(v), droite) : 0, volume: 1 / Math.max(1, distance / 2) };
});

/**
 * Une scène 3d : le canvas garde les proportions écrites et suit la largeur de son bloc ; ce qu'elle dessine est
 * relu quand ce qu'elle lit change, et à chaque image d'une partie ; elle compte ses pas elle-même (animations).
 */
export function scene3dHumalis(toile, options) {
  toile.style.aspectRatio = options.largeur + ' / ' + options.hauteur;
  const etat = { pas: 0, sauter: true, monde: options.monde };
  const poses = new Map();
  const entree = { etat, options, poses };
  scenes.add(entree);
  let liste = [];
  let dessin = 0;
  let m;
  const redessiner = () => {
    if (dessin) return;
    dessin = requestAnimationFrame(() => {
      dessin = 0;
      try {
        m ??= moteur3d(toile, redessiner);
        dessiner(m, etat, options, liste, toile);
      } catch (erreur) {
        signalerErreur(erreur);
      }
    });
  };
  options.redessiner = redessiner;
  effet(() => {
    if (options.boucle) void tic.v;
    try {
      liste = options.dessiner();
      etat.materiaux = options.materiaux;
      // La physique (niveau 4) : chaque forme solide retrouve son corps, ou en crée un.
      etat.monde?.synchroniser(liste, (f) => geometrieDe(f, redessiner));
    } catch (erreur) {
      signalerErreur(erreur);
      liste = [];
    }
    redessiner();
  });
  effet(() => {
    const description = options.description();
    toile.setAttribute('aria-label', description);
    toile.textContent = description;
  });
  // L'horloge : 60 pas par seconde (les animations des modèles, le lissage de la caméra), 5 au plus par image.
  let horloge, dernier, reste = 0;
  const tour = (t) => {
    horloge = requestAnimationFrame(tour);
    if (dernier === undefined) { dernier = t; return; }
    reste += Math.min(t - dernier, PAS * 5);
    dernier = t;
    let n = 0;
    while (reste >= PAS - 0.001 && n < 5) { reste -= PAS; n++; avancer(etat); }
    if (n === 5) reste = 0;
    if (n > 0) redessiner();
  };
  horloge = requestAnimationFrame(tour);
  const suivi = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(redessiner) : undefined;
  suivi?.observe(toile);
  // Le doigt et la souris : le toucher d'une fiche ; un clic de souris capture la souris (Échap la libère).
  const ecran = (e) => {
    const r = toile.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * options.largeur) / (r.width || 1), y: ((e.clientY - r.top) * options.hauteur) / (r.height || 1) };
  };
  toile.addEventListener('pointerdown', (e) => {
    poses.set(e.pointerId, ecran(e));
    if (e.pointerType === 'mouse' && options.capturer && !document.pointerLockElement) toile.requestPointerLock?.()?.catch?.(() => {});
  });
  toile.addEventListener('pointermove', (e) => { if (poses.has(e.pointerId)) poses.set(e.pointerId, ecran(e)); });
  const lever = (e) => poses.delete(e.pointerId);
  toile.addEventListener('pointerup', lever);
  toile.addEventListener('pointercancel', lever);
  toile.addEventListener('webglcontextlost', (e) => { e.preventDefault(); m = undefined; });
  toile.addEventListener('webglcontextrestored', () => redessiner());
  nettoyer(() => {
    scenes.delete(entree);
    etat.monde?.fermer();
    suivi?.disconnect();
    if (dessin) cancelAnimationFrame(dessin);
    if (horloge) cancelAnimationFrame(horloge);
  });
}
`
  .replace(JSON.stringify('§SOMMETS§'), JSON.stringify(GLSL_SOMMETS))
  .replace(JSON.stringify('§PIXELS§'), JSON.stringify(GLSL_PIXELS))
  .replace(JSON.stringify('§CIEL_SOMMETS§'), JSON.stringify(GLSL_CIEL_SOMMETS))
  .replace(JSON.stringify('§CIEL_PIXELS§'), JSON.stringify(GLSL_CIEL_PIXELS));

// ─── Les formes 3d en JavaScript ───

const GENRES_3D_JS: Partial<Record<FormeRI['genre'], string>> = { vue: 'vue', poursuite: 'suit', modele: 'mod', cube: 'cube', sphere: 'sphere', plan: 'plan', soleil: 'soleil', lumiere: 'lum', ambiante: 'amb', natif: 'natif', vehicule: 'veh', personnage: 'perso' };

/** Une forme 3d en objet court : { g, x, y, z, … } (voir `dessiner` dans JEUX3D_JS). */
export function forme3dJs(f: FormeRI, t: TraduireJs, racine: '/' | '' = '/'): string {
  const x = (v: Valeur | undefined) => (v ? t.x(v) : undefined);
  const champs: [string, string | undefined][] = [
    ['g', chaine(GENRES_3D_JS[f.genre] ?? f.genre)],
    ['x', f.genre === 'soleil' || f.genre === 'ambiante' || f.genre === 'poursuite' ? undefined : x(f.x)],
    ['y', f.genre === 'soleil' || f.genre === 'ambiante' || f.genre === 'poursuite' ? undefined : x(f.y)],
    ['z', x(f.z)],
    ['l', x(f.largeur)],
    ['h', x(f.hauteur)],
    ['p', f.genre === 'lumiere' ? x(f.portee) : x(f.profondeur)],
    ['e', x(f.echelle)],
    ['rx', x(f.rotation3?.[0])],
    ['ry', x(f.rotation3?.[1])],
    ['rz', x(f.rotation3?.[2])],
    ['c', x(f.couleur)],
    ['mat', f.materiau !== undefined ? chaine(f.materiau) : undefined],
    ['m', (f.genre === 'modele' || f.genre === 'vehicule') && f.fichier !== undefined ? chaine(`${racine}modeles/${nomDeLaCopie(f.fichier)}.hmod`) : undefined],
    ['a', x(f.animationModele)],
    ['s', x(f.suivi)],
    ['d', x(f.distance)],
    ['ch', x(f.champ)],
    ['cx', x(f.cible?.[0])],
    ['cy', x(f.cible?.[1])],
    ['cz', x(f.cible?.[2])],
    ['dx', x(f.direction?.[0])],
    ['dy', x(f.direction?.[1])],
    ['dz', x(f.direction?.[2])],
    ['i', x(f.intensite)],
    ['n', f.natif ? chaine(f.natif.nom) : undefined],
    ['r', f.natif ? `{ ${f.natif.reglages.map((r) => `${chaine(r.nom)}: ${t.x(r.valeur)}`).join(', ')} }` : x(f.rayon)],
    // Niveau 4 : le rôle dans la physique, la ligne qui reconnaît le corps, sa masse, sa matière, ses roues.
    ['ph', f.physique ? chaine(f.physique) : undefined],
    ['k', f.physique ? String(f.cle ?? f.ligne) : undefined],
    ['ma', x(f.masse)],
    ['rb', x(f.rebond)],
    ['fr', x(f.frottement)],
    ['nr', f.roues ? String(f.roues.nombre) : undefined],
    ['rr', f.roues ? t.x(f.roues.rayon) : undefined],
    ['st', f.sansTraverser ? 'true' : undefined],
  ];
  return `{ ${champs.filter(([, v]) => v !== undefined).map(([k, v]) => `${k}: ${v}`).join(', ')} }`;
}

/** Les formes d'une scène 3d, en tableau : les boucles et les conditions s'y déplient. */
export function formes3dJs(corps: NoeudVue[], t: TraduireJs, racine: '/' | '' = '/'): string {
  const morceaux: string[] = [];
  for (let i = 0; i < corps.length; i++) {
    const n = corps[i]!;
    if (n.type === 'forme') morceaux.push(forme3dJs(n, t, racine));
    else if (n.type === 'condition') morceaux.push(`...(${t.condition(n.test)} ? ${formes3dJs(n.alors, t, racine)} : ${formes3dJs(n.sinon, t, racine)})`);
    else if (n.type === 'repetition') morceaux.push(`...(${t.x(n.liste)} ?? []).flatMap((${t.nom(n.variable)}) => ${formes3dJs(n.corps, t, racine)})`);
    else if (n.type === 'locale') {
      morceaux.push(`...(() => { const ${t.nom(n.nom)} = ${t.x(n.valeur)}; return ${formes3dJs(corps.slice(i + 1), t, racine)}; })()`);
      break;
    }
  }
  return `[${morceaux.join(', ')}]`;
}

/** Les matériaux d'une scène 3d : { nom: { c, m, r, t } }, relus avec ses formes. */
function materiauxJs(materiaux: MateriauRI[] | undefined, t: TraduireJs, racine: '/' | ''): string {
  return `{ ${(materiaux ?? []).map((m) => `${chaine(m.nom)}: { ${[m.couleur ? `c: ${t.x(m.couleur)}` : '', m.metal ? `m: ${t.x(m.metal)}` : '', m.rugosite ? `r: ${t.x(m.rugosite)}` : '', m.texture !== undefined ? `t: ${chaine(/^([a-z][a-z0-9+.-]*:|\/)/i.test(m.texture) ? m.texture : `${racine}images/${nomDeLaCopie(m.texture)}`)}` : ''].filter(Boolean).join(', ')} }`).join(', ')} }`;
}

/** Vrai si un gestionnaire de la page lit la souris : un clic dans la scène la capture. */
export function litLaSouris(texte: string): boolean {
  return /"operation":"souris"/.test(texte);
}

/** La scène 3d en appel de `scene3dHumalis`. */
export function reglagesScene3dJs(scene: SceneRI, t: TraduireJs, extra: { boucle: boolean; description: string; souris: boolean }, racine: '/' | '' = '/'): string {
  return [
    `id: ${chaine(scene.id)}`,
    `largeur: ${scene.largeur}`,
    `hauteur: ${scene.hauteur}`,
    `description: () => ${extra.description}`,
    ...(scene.fond ? [`fond: () => ${t.x(scene.fond)}`] : []),
    ...(scene.ciel ? ['ciel: true'] : []),
    ...(extra.boucle ? ['boucle: true'] : []),
    ...(extra.souris ? ['capturer: true'] : []),
    // Niveau 4 : le monde de la physique (Jolt), sa gravité relue à chaque pas.
    ...(scene.physique ? [`monde: mondePhysique(() => ${scene.gravite ? t.x(scene.gravite) : '9.81'})`] : []),
    `get materiaux() { return ${materiauxJs(scene.materiaux, t, racine)}; }`,
    `dessiner: () => ${formes3dJs(scene.corps, t, racine)}`,
  ].join(', ');
}

/**
 * `humalis/dessins3d.js` : les dessins 3d écrits à la main pour le web (« utiliser dessin 3d "Ocean" sur web "…" »),
 * recopiés dans `src/natif/`. Chaque fichier exporte une fonction du nom du dessin (ou par défaut), appelée à chaque
 * image avec { gl, vueProjection, camera, modele, temps, reglages }.
 */
export function dessins3dJs(dessins: { nom: string; web?: string; contenus?: { web?: string } }[] | undefined): { registre: string; fichiers: Map<string, string> } {
  const fichiers = new Map<string, string>();
  const lignes: string[] = [];
  const entrees: string[] = [];
  (dessins ?? []).forEach((d, i) => {
    if (d.web === undefined || d.contenus?.web === undefined) return;
    const nom = d.web.split(/[\\/]/).pop()!;
    fichiers.set(`src/natif/${nom}`, d.contenus.web);
    lignes.push(`import * as d${i} from '../natif/${nom}';`);
    entrees.push(`${chaine(d.nom)}: d${i}[${chaine(d.nom)}] ?? d${i}.default`);
  });
  return { registre: `// Produit par Humalis : les dessins 3d écrits à la main pour le web.\n${lignes.join('\n')}${lignes.length ? '\n' : ''}export const DESSINS = { ${entrees.join(', ')} };\n`, fichiers };
}
