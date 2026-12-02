/**
 * La recherche de chemins des scènes 3d (niveau 5F des jeux, phrase 50) : « chemin depuis sentinelle vers voyageur ».
 *
 * La carte navigable (`.hnav`, src/ri/navigation/hnav.ts) est construite à la compilation ; chaque plateforme la relit
 * et y cherche le chemin le plus court, avec le même algorithme écrit dans chaque langage (JavaScript ici, Swift,
 * Kotlin et C# dans les cibles natives) :
 * - les tuiles raccordées par leurs arêtes de bord (le portail est la part commune des deux arêtes) ;
 * - le point le plus proche sur la carte (boîte de 2 m de côté autour, rayon du marcheur en plus, 4 m de haut) ;
 * - A* sur les polygones (coût et heuristique entre milieux de portails, heuristique × 0,999), comme Detour ;
 * - l'entonnoir : les coins du plus court chemin dans le couloir de polygones, puis le lissage par visibilité sur la
 *   carte (le lancer de rayon de Detour), sans les coins à moins d'une cellule du précédent (le marcheur y est déjà) ;
 * - l'altitude d'un point dans un polygone par ses triangles en éventail.
 * Sans passage (ou loin de la carte), la liste est vide.
 *
 * Les tuiles d'un morceau (5E) remplacent celles de la scène quand il se charge, et les rendent quand il se décharge.
 */

/** Les noms que le module exporte : une variable du programme ne peut pas les cacher. */
export const NOMS_CHEMINS = ['jeuChemin'];

/** Le module JavaScript (web et bureau), sans dépendance : `chemins.js`. */
export const CHEMINS_JS = String.raw`// Produit par Humalis : les chemins des scènes 3d (cartes navigables .hnav construites à la compilation).
const AUCUN = 0xffff, BORD = 0x8000, ECHELLE_H = 0.999;

/** Relit un .hnav (src/ri/navigation/hnav.ts). */
export function lireHnav(octets) {
  const o8 = octets instanceof Uint8Array ? octets : new Uint8Array(octets);
  const v = new DataView(o8.buffer, o8.byteOffset, o8.byteLength);
  if (o8.byteLength < 32 || v.getUint32(0, false) !== 0x484e4156 || v.getUint32(4, true) !== 1) throw new Error('carte navigable illisible');
  const n = v.getUint32(8, true);
  const carte = { cs: v.getFloat32(12, true), hauteur: v.getFloat32(16, true), rayon: v.getFloat32(20, true), montee: v.getFloat32(24, true), tailleTuile: v.getFloat32(28, true), tuiles: [] };
  let o = 32;
  for (let i = 0; i < n; i++) {
    const tx = v.getInt32(o, true), tz = v.getInt32(o + 4, true), ns = v.getUint32(o + 8, true), np = v.getUint32(o + 12, true);
    o += 16;
    const s = new Float32Array(ns * 3);
    for (let k = 0; k < ns * 3; k++, o += 4) s[k] = v.getFloat32(o, true);
    const p = new Uint16Array(np * 12);
    for (let k = 0; k < np * 12; k++, o += 2) p[k] = v.getUint16(o, true);
    carte.tuiles.push({ tx, tz, s, p });
  }
  return carte;
}

const sommet = (t, k) => [t.s[k * 3], t.s[k * 3 + 1], t.s[k * 3 + 2]];
const nombreSommets = (t, i) => { let n = 0; while (n < 6 && t.p[i * 12 + n] !== AUCUN) n++; return n; };
const distance = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
const aire2d = (a, b, c) => (c[0] - a[0]) * (b[2] - a[2]) - (b[0] - a[0]) * (c[2] - a[2]);
const memes = (a, b) => Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[2] - b[2]) < 1e-6;
const entre = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Le point du portail [a, b] que croise le segment p → q (vu de dessus) ; sinon le bout de a ou b le plus court. */
function pointDePassage(p, q, a, b) {
  const rx = q[0] - p[0], rz = q[2] - p[2], sx = b[0] - a[0], sz = b[2] - a[2];
  const den = rx * sz - rz * sx;
  if (Math.abs(den) > 1e-12) {
    const t = ((a[0] - p[0]) * rz - (a[2] - p[2]) * rx) / den;
    const u = ((a[0] - p[0]) * sz - (a[2] - p[2]) * sx) / den;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return entre(a, b, t);
  }
  return distance(p, a) + distance(a, q) <= distance(p, b) + distance(b, q) ? a : b;
}

/** Une carte navigable : la scène et les morceaux chargés, leurs tuiles raccordées. */
export class CarteHumalis {
  constructor() {
    this.couches = new Map();
    this.tuiles = new Map();
    this.liste = [];
    this.cs = 0.2;
    this.rayon = 0.4;
    this.montee = 0.4;
    this.taille = 25.6;
  }
  /** Ajoute la carte de la scène (cle "") ou d'un morceau. */
  ajouter(cle, octets) {
    const c = lireHnav(octets);
    if (cle === '' || this.couches.size === 0) {
      this.cs = c.cs; this.rayon = c.rayon; this.montee = c.montee; this.taille = c.tailleTuile;
    }
    this.couches.delete(cle);
    this.couches.set(cle, c.tuiles);
    this.reconstruire();
  }
  retirer(cle) {
    if (this.couches.delete(cle)) this.reconstruire();
  }
  /** La scène d'abord, puis les morceaux dans l'ordre où ils sont arrivés : chacun remplace les tuiles qu'il refait. */
  reconstruire() {
    this.tuiles = new Map();
    const cles = [...this.couches.keys()].sort((a, b) => (a === '' ? -1 : b === '' ? 1 : 0));
    for (const cle of cles) for (const t of this.couches.get(cle)) this.tuiles.set(t.tx + ',' + t.tz, t);
    this.liste = [...this.tuiles.values()].map((t, id) => this.preparer(t, id));
    this.pretes = new Map(this.liste.map((t) => [t.tx + ',' + t.tz, t]));
    for (const t of this.liste) this.relier(t);
  }
  preparer(t, id) {
    const np = t.p.length / 12;
    const boites = new Float32Array(np * 6);
    for (let i = 0; i < np; i++) {
      const n = nombreSommets(t, i);
      let a = [Infinity, Infinity, Infinity], b = [-Infinity, -Infinity, -Infinity];
      for (let j = 0; j < n; j++) {
        const v = sommet(t, t.p[i * 12 + j]);
        for (let k = 0; k < 3; k++) { a[k] = Math.min(a[k], v[k]); b[k] = Math.max(b[k], v[k]); }
      }
      boites.set([...a, ...b], i * 6);
    }
    return { tx: t.tx, tz: t.tz, s: t.s, p: t.p, np, id, boites, liens: [] };
  }
  relier(t) {
    const voisinDe = (cote) => this.tuilePrete(t.tx + (cote === 0 ? -1 : cote === 2 ? 1 : 0), t.tz + (cote === 1 ? 1 : cote === 3 ? -1 : 0));
    for (let i = 0; i < t.np; i++) {
      const n = nombreSommets(t, i);
      const liens = [];
      for (let j = 0; j < n; j++) {
        const nei = t.p[i * 12 + 6 + j];
        if (nei === AUCUN) continue;
        const a = sommet(t, t.p[i * 12 + j]), b = sommet(t, t.p[i * 12 + (j + 1) % n]);
        if ((nei & BORD) === 0) { liens.push({ t, i: nei, a, b, j }); continue; }
        const cote = nei & 3, voisine = voisinDe(cote);
        if (!voisine) continue;
        const oppose = BORD | ((cote + 2) & 3);
        const u = cote === 0 || cote === 2 ? 2 : 0;
        for (let k = 0; k < voisine.np; k++) {
          const m = nombreSommets(voisine, k);
          for (let l = 0; l < m; l++) {
            if (voisine.p[k * 12 + 6 + l] !== oppose) continue;
            const c = sommet(voisine, voisine.p[k * 12 + l]), d = sommet(voisine, voisine.p[k * 12 + (l + 1) % m]);
            if (Math.abs(a[2 - u] - c[2 - u]) > this.cs * 0.5) continue;
            const lo = Math.max(Math.min(a[u], b[u]), Math.min(c[u], d[u])), hi = Math.min(Math.max(a[u], b[u]), Math.max(c[u], d[u]));
            if (hi - lo < 0.01) continue;
            const surAB = (x) => entre(a, b, (x - a[u]) / ((b[u] - a[u]) || 1));
            const surCD = (x) => entre(c, d, (x - c[u]) / ((d[u] - c[u]) || 1));
            const p0 = surAB(lo), p1 = surAB(hi);
            if (Math.max(Math.abs(p0[1] - surCD(lo)[1]), Math.abs(p1[1] - surCD(hi)[1])) > this.montee + this.cs) continue;
            const devant = (b[u] - a[u]) >= 0;
            liens.push({ t: voisine, i: k, a: devant ? p0 : p1, b: devant ? p1 : p0, j });
          }
        }
      }
      t.liens[i] = liens;
    }
  }
  tuilePrete(tx, tz) {
    return this.pretes ? this.pretes.get(tx + ',' + tz) : undefined;
  }
  /** Le point le plus proche de p dans le polygone i de la tuile t, et s'il est au-dessus du polygone. */
  pointDans(t, i, p) {
    const n = nombreSommets(t, i);
    const vs = [];
    for (let j = 0; j < n; j++) vs.push(sommet(t, t.p[i * 12 + j]));
    let dedans = false;
    for (let j = 0, k = n - 1; j < n; k = j++) {
      const a = vs[j], b = vs[k];
      if ((a[2] > p[2]) !== (b[2] > p[2]) && p[0] < (b[0] - a[0]) * (p[2] - a[2]) / (b[2] - a[2]) + a[0]) dedans = !dedans;
    }
    if (dedans) return { q: [p[0], this.hauteurDans(vs, p), p[2]], dessus: true };
    let meilleur = null, dmin = Infinity;
    for (let j = 0; j < n; j++) {
      const a = vs[j], b = vs[(j + 1) % n];
      const dx = b[0] - a[0], dz = b[2] - a[2];
      const l = dx * dx + dz * dz;
      let s = l > 0 ? ((p[0] - a[0]) * dx + (p[2] - a[2]) * dz) / l : 0;
      s = Math.max(0, Math.min(1, s));
      const q = entre(a, b, s);
      const d = (q[0] - p[0]) ** 2 + (q[2] - p[2]) ** 2;
      if (d < dmin) { dmin = d; meilleur = q; }
    }
    return { q: meilleur, dessus: false };
  }
  /** L'altitude dans un polygone : ses triangles en éventail. */
  hauteurDans(vs, p) {
    for (let k = 1; k + 1 < vs.length; k++) {
      const a = vs[0], b = vs[k], c = vs[k + 1];
      const v0x = c[0] - a[0], v0z = c[2] - a[2], v1x = b[0] - a[0], v1z = b[2] - a[2], v2x = p[0] - a[0], v2z = p[2] - a[2];
      const d00 = v0x * v0x + v0z * v0z, d01 = v0x * v1x + v0z * v1z, d02 = v0x * v2x + v0z * v2z, d11 = v1x * v1x + v1z * v1z, d12 = v1x * v2x + v1z * v2z;
      const den = d00 * d11 - d01 * d01;
      if (Math.abs(den) < 1e-12) continue;
      const u = (d11 * d02 - d01 * d12) / den, w = (d00 * d12 - d01 * d02) / den;
      if (u >= -1e-4 && w >= -1e-4 && u + w <= 1 + 1e-4) return a[1] + (c[1] - a[1]) * u + (b[1] - a[1]) * w;
    }
    let y = 0;
    for (const v of vs) y += v[1];
    return y / vs.length;
  }
  /** Le polygone le plus proche de p (et le point qu'il touche), ou undefined loin de la carte. */
  plusProche(p) {
    const ex = 2 + this.rayon, ey = 4;
    const t0x = Math.floor((p[0] - ex) / this.taille), t1x = Math.floor((p[0] + ex) / this.taille);
    const t0z = Math.floor((p[2] - ex) / this.taille), t1z = Math.floor((p[2] + ex) / this.taille);
    let meilleur, dmin = Infinity;
    for (let tz = t0z; tz <= t1z; tz++) for (let tx = t0x; tx <= t1x; tx++) {
      const t = this.tuilePrete(tx, tz);
      if (!t) continue;
      for (let i = 0; i < t.np; i++) {
        const b = t.boites;
        if (b[i * 6] > p[0] + ex || b[i * 6 + 3] < p[0] - ex || b[i * 6 + 1] > p[1] + ey || b[i * 6 + 4] < p[1] - ey || b[i * 6 + 2] > p[2] + ex || b[i * 6 + 5] < p[2] - ex) continue;
        const { q, dessus } = this.pointDans(t, i, p);
        let d;
        if (dessus) { const dy = Math.abs(p[1] - q[1]) - this.montee; d = dy > 0 ? dy * dy : 0; }
        else d = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2;
        if (d < dmin) { dmin = d; meilleur = { t, i, q }; }
      }
    }
    return meilleur;
  }
  /** Vrai si le segment p → q (vu de dessus) reste sur la carte : il suit les polygones qu'il traverse (le lancer de rayon de Detour). */
  visible(p, q) {
    const depart = this.plusProche(p);
    if (!depart) return false;
    let t = depart.t, i = depart.i;
    const dx = q[0] - p[0], dz = q[2] - p[2];
    for (let pas = 0; pas < 1024; pas++) {
      const n = nombreSommets(t, i);
      let tmin = 0, tmax = 1, sortie = -1;
      for (let k = 0, j = n - 1; k < n; j = k++) {
        const vk = sommet(t, t.p[i * 12 + k]), vj = sommet(t, t.p[i * 12 + j]);
        const ex = vk[0] - vj[0], ez = vk[2] - vj[2];
        const nn = ez * (p[0] - vj[0]) - ex * (p[2] - vj[2]);
        const d = dz * ex - dx * ez;
        if (Math.abs(d) < 1e-8) { if (nn < 0) return false; continue; }
        const s = nn / d;
        if (d < 0) { if (s > tmin) { tmin = s; if (tmin > tmax) return false; } }
        else if (s < tmax) { tmax = s; sortie = j; if (tmax < tmin) return false; }
      }
      if (sortie < 0) return true;
      const x = p[0] + dx * tmax, z = p[2] + dz * tmax;
      let suivant = null;
      for (const lien of t.liens[i] || []) {
        if (lien.j !== sortie) continue;
        const lx = lien.b[0] - lien.a[0], lz = lien.b[2] - lien.a[2], l = lx * lx + lz * lz;
        const u = l > 0 ? ((x - lien.a[0]) * lx + (z - lien.a[2]) * lz) / l : 0;
        if (u >= -0.01 && u <= 1.01) { suivant = lien; break; }
      }
      if (!suivant) return false;
      t = suivant.t; i = suivant.i;
    }
    return false;
  }
  /** Le plus court chemin de a vers b : la liste des étapes [x, y, z] ; vide sans passage. */
  chemin(a, b) {
    if (this.liste.length === 0) return [];
    const depart = this.plusProche(a), arrivee = this.plusProche(b);
    if (!depart || !arrivee) return [];
    const ref = (t, i) => t.id * 65536 + i;
    const fin = ref(arrivee.t, arrivee.i);
    const noeuds = new Map();
    const tas = [];
    const monter = (k) => { while (k > 0) { const p = (k - 1) >> 1; if (tas[p].total <= tas[k].total) break; [tas[p], tas[k]] = [tas[k], tas[p]]; tas[p].place = p; tas[k].place = k; k = p; } };
    const descendre = (k) => { for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < tas.length && tas[l].total < tas[m].total) m = l; if (r < tas.length && tas[r].total < tas[m].total) m = r; if (m === k) break; [tas[m], tas[k]] = [tas[k], tas[m]]; tas[m].place = m; tas[k].place = k; k = m; } };
    const premier = { r: ref(depart.t, depart.i), t: depart.t, i: depart.i, pos: depart.q, cout: 0, total: distance(depart.q, arrivee.q) * ECHELLE_H, parent: null, ouvert: true, ferme: false, place: 0 };
    noeuds.set(premier.r, premier);
    tas.push(premier);
    let trouve = premier.r === fin ? premier : null;
    let iterations = 0;
    while (!trouve && tas.length && iterations++ < 65536) {
      const meilleur = tas[0];
      const dernier = tas.pop();
      if (tas.length) { tas[0] = dernier; dernier.place = 0; descendre(0); }
      meilleur.ouvert = false; meilleur.ferme = true;
      if (meilleur.r === fin) { trouve = meilleur; break; }
      for (const lien of meilleur.t.liens[meilleur.i] || []) {
        const r = ref(lien.t, lien.i);
        if (meilleur.parent && r === meilleur.parent.r) continue;
        let n = noeuds.get(r);
        if (!n) { n = { r, t: lien.t, i: lien.i, pos: null, cout: 0, total: 0, parent: null, ouvert: false, ferme: false, place: -1 }; noeuds.set(r, n); }
        // Le point du portail où passerait la ligne droite vers l'arrivée (sinon le bout le plus court).
        const pos = pointDePassage(meilleur.pos, arrivee.q, lien.a, lien.b);
        let cout, h;
        if (r === fin) { cout = meilleur.cout + distance(meilleur.pos, pos) + distance(pos, arrivee.q); h = 0; }
        else { cout = meilleur.cout + distance(meilleur.pos, pos); h = distance(pos, arrivee.q) * ECHELLE_H; }
        const total = cout + h;
        if ((n.ouvert || n.ferme) && total >= n.total) continue;
        n.parent = meilleur; n.pos = pos; n.cout = cout; n.total = total; n.ferme = false;
        if (n.ouvert) monter(n.place);
        else { n.ouvert = true; n.place = tas.length; tas.push(n); monter(n.place); }
      }
    }
    if (!trouve) return [];
    const couloir = [];
    for (let n = trouve; n; n = n.parent) couloir.unshift(n);
    // Les portails entre polygones voisins du couloir, puis l'arrivée.
    const portails = [];
    for (let k = 0; k + 1 < couloir.length; k++) {
      const lien = (couloir[k].t.liens[couloir[k].i] || []).find((l) => l.t === couloir[k + 1].t && l.i === couloir[k + 1].i);
      portails.push([lien.a, lien.b]);
    }
    portails.push([arrivee.q, arrivee.q]);
    const etapes = [depart.q];
    let apex = depart.q, gauche = depart.q, droite = depart.q, iApex = 0, iGauche = 0, iDroite = 0;
    for (let k = 0; k < portails.length; k++) {
      const [g, d] = portails[k];
      if (aire2d(apex, droite, d) <= 0) {
        if (memes(apex, droite) || aire2d(apex, gauche, d) > 0) { droite = d; iDroite = k; }
        else {
          if (!memes(etapes[etapes.length - 1], gauche)) etapes.push(gauche);
          apex = gauche; iApex = iGauche; gauche = apex; droite = apex; iGauche = iApex; iDroite = iApex; k = iApex; continue;
        }
      }
      if (aire2d(apex, gauche, g) >= 0) {
        if (memes(apex, gauche) || aire2d(apex, droite, g) < 0) { gauche = g; iGauche = k; }
        else {
          if (!memes(etapes[etapes.length - 1], droite)) etapes.push(droite);
          apex = droite; iApex = iDroite; gauche = apex; droite = apex; iGauche = iApex; iDroite = iApex; k = iApex; continue;
        }
      }
    }
    if (!memes(etapes[etapes.length - 1], arrivee.q) || etapes.length === 1 && distance(etapes[0], arrivee.q) > 1e-3) etapes.push(arrivee.q);
    // Le lissage : une étape d'où l'on voit plus loin sur la carte saute les coins intermédiaires (au coin d'une tuile, le
    // couloir trouvé par A* peut faire un petit détour).
    const lisses = [etapes[0]];
    for (let k = 0; k < etapes.length - 1;) {
      let l = etapes.length - 1;
      while (l > k + 1 && !this.visible(etapes[k], etapes[l])) l--;
      lisses.push(etapes[l]);
      k = l;
    }
    // Un coin à moins d'une cellule de l'étape d'avant (le marcheur est déjà dessus) n'est pas une étape.
    const utiles = [lisses[0]];
    for (let k = 1; k < lisses.length; k++) {
      const p = lisses[k], prec = utiles[utiles.length - 1];
      if (k < lisses.length - 1 && Math.hypot(p[0] - prec[0], p[2] - prec[2]) < this.cs) continue;
      utiles.push(p);
    }
    return utiles.map((e) => [Math.round(e[0] * 1000) / 1000, Math.round(e[1] * 1000) / 1000, Math.round(e[2] * 1000) / 1000]);
  }
}

const carte = new CarteHumalis();
const enAttente = new Map();
const nombre = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/** La carte de la scène ou d'un morceau : chargée une fois, retirée quand le morceau se décharge. */
export function chargerNavigation(cle, adresse) {
  if (enAttente.has(cle)) return;
  enAttente.set(cle, adresse);
  fetch(adresse).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status))))).then((octets) => {
    if (enAttente.get(cle) === adresse) carte.ajouter(cle, octets);
  }).catch((e) => console.warn('Humalis : la carte navigable « ' + adresse + ' » n’a pas pu être lue (' + e.message + ').'));
}
export function retirerNavigation(cle) {
  enAttente.delete(cle);
  carte.retirer(cle);
}

/** « chemin depuis sentinelle vers voyageur » : la liste des étapes { x, y, z }, vide sans passage. */
export function jeuChemin(depart, arrivee, adresse) {
  if (adresse) chargerNavigation('', adresse);
  if (!depart || !arrivee) return [];
  return carte.chemin([nombre(depart.x), nombre(depart.y), nombre(depart.z)], [nombre(arrivee.x), nombre(arrivee.y), nombre(arrivee.z)]).map(([x, y, z]) => ({ x, y, z }));
}
`;

/** La même recherche en Swift (Apple) : `Humalis/Navigation3D.swift`. */
export const NAVIGATION_SWIFT = `// Produit par Humalis : les chemins des scènes 3d (cartes navigables .hnav construites à la compilation).
import Foundation
import simd

/// Une tuile relue d'un .hnav : ses sommets (x, y, z) et ses polygones (6 sommets puis 6 voisins).
struct TuileBruteNavHumalis {
    let tx: Int
    let tz: Int
    let s: [Double]
    let p: [UInt16]
}

/// Relit un .hnav (src/ri/navigation/hnav.ts).
func lireHnavHumalis(_ d: Data) -> (cs: Double, rayon: Double, montee: Double, taille: Double, tuiles: [TuileBruteNavHumalis])? {
    let o8 = [UInt8](d)
    guard o8.count >= 32, o8[0] == 0x48, o8[1] == 0x4E, o8[2] == 0x41, o8[3] == 0x56 else { return nil }
    func u32(_ o: Int) -> UInt32 { UInt32(o8[o]) | UInt32(o8[o + 1]) << 8 | UInt32(o8[o + 2]) << 16 | UInt32(o8[o + 3]) << 24 }
    func f32(_ o: Int) -> Double { Double(Float(bitPattern: u32(o))) }
    guard u32(4) == 1 else { return nil }
    let n = Int(u32(8))
    var tuiles: [TuileBruteNavHumalis] = []
    var o = 32
    for _ in 0..<n {
        guard o + 16 <= o8.count else { return nil }
        let tx = Int(Int32(bitPattern: u32(o))), tz = Int(Int32(bitPattern: u32(o + 4)))
        let ns = Int(u32(o + 8)), np = Int(u32(o + 12))
        o += 16
        guard o + ns * 12 + np * 24 <= o8.count else { return nil }
        var s = [Double](repeating: 0, count: ns * 3)
        for k in 0..<(ns * 3) { s[k] = f32(o); o += 4 }
        var p = [UInt16](repeating: 0, count: np * 12)
        for k in 0..<(np * 12) { p[k] = UInt16(o8[o]) | UInt16(o8[o + 1]) << 8; o += 2 }
        tuiles.append(TuileBruteNavHumalis(tx: tx, tz: tz, s: s, p: p))
    }
    return (f32(12), f32(20), f32(24), f32(28), tuiles)
}

/// Un lien d'un polygone vers un voisin : le portail [a, b] qu'ils partagent.
struct LienNavHumalis {
    let t: TuileNavHumalis
    let i: Int
    let a: SIMD3<Double>
    let b: SIMD3<Double>
    /// L'arête du polygone (sommet j vers j + 1) que traverse le lien.
    let j: Int
}

/// Une tuile prête : ses polygones, leurs boîtes et leurs liens.
final class TuileNavHumalis {
    let tx: Int
    let tz: Int
    let id: Int
    let s: [Double]
    let p: [UInt16]
    let np: Int
    var boites: [Double]
    var liens: [[LienNavHumalis]]
    init(_ t: TuileBruteNavHumalis, _ id: Int) {
        tx = t.tx; tz = t.tz; self.id = id; s = t.s; p = t.p; np = t.p.count / 12
        boites = [Double](repeating: 0, count: np * 6)
        liens = [[LienNavHumalis]](repeating: [], count: np)
        for i in 0..<np {
            var a = SIMD3<Double>(repeating: .infinity), b = SIMD3<Double>(repeating: -.infinity)
            for j in 0..<nombreSommets(i) {
                let v = sommet(Int(p[i * 12 + j]))
                a = simd_min(a, v); b = simd_max(b, v)
            }
            boites[i * 6] = a.x; boites[i * 6 + 1] = a.y; boites[i * 6 + 2] = a.z
            boites[i * 6 + 3] = b.x; boites[i * 6 + 4] = b.y; boites[i * 6 + 5] = b.z
        }
    }
    func sommet(_ k: Int) -> SIMD3<Double> { SIMD3(s[k * 3], s[k * 3 + 1], s[k * 3 + 2]) }
    func nombreSommets(_ i: Int) -> Int { var n = 0; while n < 6 && p[i * 12 + n] != 0xffff { n += 1 }; return n }
}

/// Un nœud de la recherche A*.
final class NoeudNavHumalis {
    let r: Int
    let t: TuileNavHumalis
    let i: Int
    var pos: SIMD3<Double>
    var cout = 0.0
    var total = 0.0
    var parent: NoeudNavHumalis? = nil
    var ouvert = false
    var ferme = false
    var place = -1
    init(_ r: Int, _ t: TuileNavHumalis, _ i: Int, _ pos: SIMD3<Double>) { self.r = r; self.t = t; self.i = i; self.pos = pos }
}

private func distanceNav(_ a: SIMD3<Double>, _ b: SIMD3<Double>) -> Double { simd_length(b - a) }
private func aire2dNav(_ a: SIMD3<Double>, _ b: SIMD3<Double>, _ c: SIMD3<Double>) -> Double { (c.x - a.x) * (b.z - a.z) - (b.x - a.x) * (c.z - a.z) }
private func memesNav(_ a: SIMD3<Double>, _ b: SIMD3<Double>) -> Bool { abs(a.x - b.x) < 1e-6 && abs(a.z - b.z) < 1e-6 }
private func entreNav(_ a: SIMD3<Double>, _ b: SIMD3<Double>, _ t: Double) -> SIMD3<Double> { a + (b - a) * t }

/// Le point du portail [a, b] que croise le segment p → q (vu de dessus) ; sinon le bout de a ou b le plus court.
private func pointDePassageNav(_ p: SIMD3<Double>, _ q: SIMD3<Double>, _ a: SIMD3<Double>, _ b: SIMD3<Double>) -> SIMD3<Double> {
    let rx = q.x - p.x, rz = q.z - p.z, sx = b.x - a.x, sz = b.z - a.z
    let den = rx * sz - rz * sx
    if abs(den) > 1e-12 {
        let t = ((a.x - p.x) * rz - (a.z - p.z) * rx) / den
        let u = ((a.x - p.x) * sz - (a.z - p.z) * sx) / den
        if t >= 0 && t <= 1 && u >= 0 && u <= 1 { return entreNav(a, b, t) }
    }
    return distanceNav(p, a) + distanceNav(a, q) <= distanceNav(p, b) + distanceNav(b, q) ? a : b
}

/// Une carte navigable : la scène et les morceaux chargés, leurs tuiles raccordées (le même algorithme que chemins.js).
final class CarteNavHumalis {
    private var couches: [(cle: String, tuiles: [TuileBruteNavHumalis])] = []
    private var pretes: [String: TuileNavHumalis] = [:]
    private var liste: [TuileNavHumalis] = []
    var cs = 0.2
    var rayon = 0.4
    var montee = 0.4
    var taille = 25.6

    func ajouter(_ cle: String, _ octets: Data) {
        guard let c = lireHnavHumalis(octets) else { return }
        if cle.isEmpty || couches.isEmpty { cs = c.cs; rayon = c.rayon; montee = c.montee; taille = c.taille }
        couches.removeAll { $0.cle == cle }
        couches.append((cle, c.tuiles))
        reconstruire()
    }
    func retirer(_ cle: String) {
        let avant = couches.count
        couches.removeAll { $0.cle == cle }
        if couches.count != avant { reconstruire() }
    }
    func contient(_ cle: String) -> Bool { couches.contains { $0.cle == cle } }

    /// La scène d'abord, puis les morceaux dans l'ordre où ils sont arrivés : chacun remplace les tuiles qu'il refait.
    private func reconstruire() {
        var tuiles: [String: TuileBruteNavHumalis] = [:]
        var ordre: [String] = []
        let triees = couches.filter { $0.cle.isEmpty } + couches.filter { !$0.cle.isEmpty }
        for c in triees {
            for t in c.tuiles {
                let k = "\\(t.tx),\\(t.tz)"
                if tuiles[k] == nil { ordre.append(k) }
                tuiles[k] = t
            }
        }
        liste = ordre.enumerated().map { TuileNavHumalis(tuiles[$0.element]!, $0.offset) }
        pretes = [:]
        for t in liste { pretes["\\(t.tx),\\(t.tz)"] = t }
        for t in liste { relier(t) }
    }

    private func relier(_ t: TuileNavHumalis) {
        for i in 0..<t.np {
            let n = t.nombreSommets(i)
            var liens: [LienNavHumalis] = []
            for j in 0..<n {
                let nei = t.p[i * 12 + 6 + j]
                if nei == 0xffff { continue }
                let a = t.sommet(Int(t.p[i * 12 + j])), b = t.sommet(Int(t.p[i * 12 + (j + 1) % n]))
                if nei & 0x8000 == 0 { liens.append(LienNavHumalis(t: t, i: Int(nei), a: a, b: b, j: j)); continue }
                let cote = Int(nei & 3)
                guard let voisine = pretes["\\(t.tx + (cote == 0 ? -1 : cote == 2 ? 1 : 0)),\\(t.tz + (cote == 1 ? 1 : cote == 3 ? -1 : 0))"] else { continue }
                let oppose = UInt16(0x8000 | ((cote + 2) & 3))
                let u = cote == 0 || cote == 2 ? 2 : 0
                for k in 0..<voisine.np {
                    let m = voisine.nombreSommets(k)
                    for l in 0..<m {
                        if voisine.p[k * 12 + 6 + l] != oppose { continue }
                        let c = voisine.sommet(Int(voisine.p[k * 12 + l])), d = voisine.sommet(Int(voisine.p[k * 12 + (l + 1) % m]))
                        if abs(a[2 - u] - c[2 - u]) > cs * 0.5 { continue }
                        let lo = max(min(a[u], b[u]), min(c[u], d[u])), hi = min(max(a[u], b[u]), max(c[u], d[u]))
                        if hi - lo < 0.01 { continue }
                        let lab = b[u] - a[u] != 0 ? b[u] - a[u] : 1, lcd = d[u] - c[u] != 0 ? d[u] - c[u] : 1
                        let p0 = entreNav(a, b, (lo - a[u]) / lab), p1 = entreNav(a, b, (hi - a[u]) / lab)
                        let q0 = entreNav(c, d, (lo - c[u]) / lcd), q1 = entreNav(c, d, (hi - c[u]) / lcd)
                        if max(abs(p0.y - q0.y), abs(p1.y - q1.y)) > montee + cs { continue }
                        let devant = b[u] - a[u] >= 0
                        liens.append(LienNavHumalis(t: voisine, i: k, a: devant ? p0 : p1, b: devant ? p1 : p0, j: j))
                    }
                }
            }
            t.liens[i] = liens
        }
    }

    /// Le point le plus proche de p dans le polygone i de la tuile t, et s'il est au-dessus du polygone.
    private func pointDans(_ t: TuileNavHumalis, _ i: Int, _ p: SIMD3<Double>) -> (q: SIMD3<Double>, dessus: Bool) {
        let n = t.nombreSommets(i)
        var vs: [SIMD3<Double>] = []
        for j in 0..<n { vs.append(t.sommet(Int(t.p[i * 12 + j]))) }
        var dedans = false
        var k = n - 1
        for j in 0..<n {
            let a = vs[j], b = vs[k]
            if (a.z > p.z) != (b.z > p.z) && p.x < (b.x - a.x) * (p.z - a.z) / (b.z - a.z) + a.x { dedans.toggle() }
            k = j
        }
        if dedans { return (SIMD3(p.x, hauteurDans(vs, p), p.z), true) }
        var meilleur = vs[0], dmin = Double.infinity
        for j in 0..<n {
            let a = vs[j], b = vs[(j + 1) % n]
            let dx = b.x - a.x, dz = b.z - a.z
            let l = dx * dx + dz * dz
            var s = l > 0 ? ((p.x - a.x) * dx + (p.z - a.z) * dz) / l : 0
            s = max(0, min(1, s))
            let q = entreNav(a, b, s)
            let d = (q.x - p.x) * (q.x - p.x) + (q.z - p.z) * (q.z - p.z)
            if d < dmin { dmin = d; meilleur = q }
        }
        return (meilleur, false)
    }

    /// L'altitude dans un polygone : ses triangles en éventail.
    private func hauteurDans(_ vs: [SIMD3<Double>], _ p: SIMD3<Double>) -> Double {
        var k = 1
        while k + 1 < vs.count {
            let a = vs[0], b = vs[k], c = vs[k + 1]
            let v0x = c.x - a.x, v0z = c.z - a.z, v1x = b.x - a.x, v1z = b.z - a.z, v2x = p.x - a.x, v2z = p.z - a.z
            let d00 = v0x * v0x + v0z * v0z, d01 = v0x * v1x + v0z * v1z, d02 = v0x * v2x + v0z * v2z, d11 = v1x * v1x + v1z * v1z, d12 = v1x * v2x + v1z * v2z
            let den = d00 * d11 - d01 * d01
            k += 1
            if abs(den) < 1e-12 { continue }
            let u = (d11 * d02 - d01 * d12) / den, w = (d00 * d12 - d01 * d02) / den
            if u >= -1e-4 && w >= -1e-4 && u + w <= 1 + 1e-4 { return a.y + (c.y - a.y) * u + (b.y - a.y) * w }
        }
        return vs.reduce(0.0) { $0 + $1.y } / Double(vs.count)
    }

    /// Le polygone le plus proche de p (et le point qu'il touche), ou nil loin de la carte.
    private func plusProche(_ p: SIMD3<Double>) -> (t: TuileNavHumalis, i: Int, q: SIMD3<Double>)? {
        let ex = 2 + rayon, ey = 4.0
        let t0x = Int(floor((p.x - ex) / taille)), t1x = Int(floor((p.x + ex) / taille))
        let t0z = Int(floor((p.z - ex) / taille)), t1z = Int(floor((p.z + ex) / taille))
        var meilleur: (t: TuileNavHumalis, i: Int, q: SIMD3<Double>)? = nil
        var dmin = Double.infinity
        for tz in t0z...t1z {
            for tx in t0x...t1x {
                guard let t = pretes["\\(tx),\\(tz)"] else { continue }
                for i in 0..<t.np {
                    let b = t.boites
                    if b[i * 6] > p.x + ex || b[i * 6 + 3] < p.x - ex || b[i * 6 + 1] > p.y + ey || b[i * 6 + 4] < p.y - ey || b[i * 6 + 2] > p.z + ex || b[i * 6 + 5] < p.z - ex { continue }
                    let (q, dessus) = pointDans(t, i, p)
                    var d: Double
                    if dessus { let dy = abs(p.y - q.y) - montee; d = dy > 0 ? dy * dy : 0 }
                    else { d = simd_length_squared(q - p) }
                    if d < dmin { dmin = d; meilleur = (t, i, q) }
                }
            }
        }
        return meilleur
    }

    /// Vrai si le segment p → q (vu de dessus) reste sur la carte : il suit les polygones qu'il traverse.
    func visible(_ p: SIMD3<Double>, _ q: SIMD3<Double>) -> Bool {
        guard let depart = plusProche(p) else { return false }
        var t = depart.t, i = depart.i
        let dx = q.x - p.x, dz = q.z - p.z
        for _ in 0..<1024 {
            let n = t.nombreSommets(i)
            var tmin = 0.0, tmax = 1.0, sortie = -1
            var j = n - 1
            for k in 0..<n {
                let vk = t.sommet(Int(t.p[i * 12 + k])), vj = t.sommet(Int(t.p[i * 12 + j]))
                let ex = vk.x - vj.x, ez = vk.z - vj.z
                let nn = ez * (p.x - vj.x) - ex * (p.z - vj.z)
                let d = dz * ex - dx * ez
                if abs(d) < 1e-8 { if nn < 0 { return false }; j = k; continue }
                let s = nn / d
                if d < 0 { if s > tmin { tmin = s; if tmin > tmax { return false } } }
                else if s < tmax { tmax = s; sortie = j; if tmax < tmin { return false } }
                j = k
            }
            if sortie < 0 { return true }
            let x = p.x + dx * tmax, z = p.z + dz * tmax
            var suivant: LienNavHumalis? = nil
            for lien in t.liens[i] where lien.j == sortie {
                let lx = lien.b.x - lien.a.x, lz = lien.b.z - lien.a.z, l = lx * lx + lz * lz
                let u = l > 0 ? ((x - lien.a.x) * lx + (z - lien.a.z) * lz) / l : 0
                if u >= -0.01 && u <= 1.01 { suivant = lien; break }
            }
            guard let s = suivant else { return false }
            t = s.t; i = s.i
        }
        return false
    }

    /// Le plus court chemin de a vers b : la liste des étapes ; vide sans passage.
    func chemin(_ a: SIMD3<Double>, _ b: SIMD3<Double>) -> [SIMD3<Double>] {
        if liste.isEmpty { return [] }
        guard let depart = plusProche(a), let arrivee = plusProche(b) else { return [] }
        let fin = arrivee.t.id * 65536 + arrivee.i
        var noeuds: [Int: NoeudNavHumalis] = [:]
        var tas: [NoeudNavHumalis] = []
        func echanger(_ x: Int, _ y: Int) { tas.swapAt(x, y); tas[x].place = x; tas[y].place = y }
        func monter(_ k0: Int) { var k = k0; while k > 0 { let p = (k - 1) >> 1; if tas[p].total <= tas[k].total { break }; echanger(p, k); k = p } }
        func descendre(_ k0: Int) {
            var k = k0
            while true {
                let l = 2 * k + 1, r = l + 1
                var m = k
                if l < tas.count && tas[l].total < tas[m].total { m = l }
                if r < tas.count && tas[r].total < tas[m].total { m = r }
                if m == k { break }
                echanger(m, k); k = m
            }
        }
        let premier = NoeudNavHumalis(depart.t.id * 65536 + depart.i, depart.t, depart.i, depart.q)
        premier.total = distanceNav(depart.q, arrivee.q) * 0.999
        premier.ouvert = true; premier.place = 0
        noeuds[premier.r] = premier
        tas.append(premier)
        var trouve: NoeudNavHumalis? = premier.r == fin ? premier : nil
        var iterations = 0
        while trouve == nil && !tas.isEmpty && iterations < 65536 {
            iterations += 1
            let meilleur = tas[0]
            let dernier = tas.removeLast()
            if !tas.isEmpty { tas[0] = dernier; dernier.place = 0; descendre(0) }
            meilleur.ouvert = false; meilleur.ferme = true
            if meilleur.r == fin { trouve = meilleur; break }
            for lien in meilleur.t.liens[meilleur.i] {
                let r = lien.t.id * 65536 + lien.i
                if let p = meilleur.parent, r == p.r { continue }
                let n = noeuds[r] ?? NoeudNavHumalis(r, lien.t, lien.i, lien.a)
                noeuds[r] = n
                let pos = pointDePassageNav(meilleur.pos, arrivee.q, lien.a, lien.b)
                let cout: Double, h: Double
                if r == fin { cout = meilleur.cout + distanceNav(meilleur.pos, pos) + distanceNav(pos, arrivee.q); h = 0 }
                else { cout = meilleur.cout + distanceNav(meilleur.pos, pos); h = distanceNav(pos, arrivee.q) * 0.999 }
                let total = cout + h
                if (n.ouvert || n.ferme) && total >= n.total { continue }
                n.parent = meilleur; n.pos = pos; n.cout = cout; n.total = total; n.ferme = false
                if n.ouvert { monter(n.place) }
                else { n.ouvert = true; n.place = tas.count; tas.append(n); monter(n.place) }
            }
        }
        guard let bout = trouve else { return [] }
        var couloir: [NoeudNavHumalis] = []
        var c: NoeudNavHumalis? = bout
        while let n = c { couloir.insert(n, at: 0); c = n.parent }
        var portails: [(SIMD3<Double>, SIMD3<Double>)] = []
        if couloir.count > 1 {
            for k in 0..<(couloir.count - 1) {
                if let lien = couloir[k].t.liens[couloir[k].i].first(where: { $0.t === couloir[k + 1].t && $0.i == couloir[k + 1].i }) { portails.append((lien.a, lien.b)) }
            }
        }
        portails.append((arrivee.q, arrivee.q))
        var etapes: [SIMD3<Double>] = [depart.q]
        var apex = depart.q, gauche = depart.q, droite = depart.q
        var iApex = 0, iGauche = 0, iDroite = 0
        var k = 0
        while k < portails.count {
            let (g, d) = portails[k]
            if aire2dNav(apex, droite, d) <= 0 {
                if memesNav(apex, droite) || aire2dNav(apex, gauche, d) > 0 { droite = d; iDroite = k }
                else {
                    if !memesNav(etapes[etapes.count - 1], gauche) { etapes.append(gauche) }
                    apex = gauche; iApex = iGauche; gauche = apex; droite = apex; iGauche = iApex; iDroite = iApex; k = iApex + 1; continue
                }
            }
            if aire2dNav(apex, gauche, g) >= 0 {
                if memesNav(apex, gauche) || aire2dNav(apex, droite, g) < 0 { gauche = g; iGauche = k }
                else {
                    if !memesNav(etapes[etapes.count - 1], droite) { etapes.append(droite) }
                    apex = droite; iApex = iDroite; gauche = apex; droite = apex; iGauche = iApex; iDroite = iApex; k = iApex + 1; continue
                }
            }
            k += 1
        }
        if !memesNav(etapes[etapes.count - 1], arrivee.q) || (etapes.count == 1 && distanceNav(etapes[0], arrivee.q) > 1e-3) { etapes.append(arrivee.q) }
        // Le lissage : une étape d'où l'on voit plus loin sur la carte saute les coins intermédiaires.
        var lisses: [SIMD3<Double>] = [etapes[0]]
        var e0 = 0
        while e0 < etapes.count - 1 {
            var l = etapes.count - 1
            while l > e0 + 1 && !visible(etapes[e0], etapes[l]) { l -= 1 }
            lisses.append(etapes[l])
            e0 = l
        }
        // Un coin à moins d'une cellule de l'étape d'avant (le marcheur est déjà dessus) n'est pas une étape.
        var utiles: [SIMD3<Double>] = [lisses[0]]
        for k in 1..<max(1, lisses.count) {
            let p = lisses[k], prec = utiles[utiles.count - 1]
            if k < lisses.count - 1 && hypot(p.x - prec.x, p.z - prec.z) < cs { continue }
            utiles.append(p)
        }
        let arrondi = { (v: Double) -> Double in (v * 1000 + 0.5).rounded(.down) / 1000 }
        return utiles.map { SIMD3(arrondi($0.x), arrondi($0.y), arrondi($0.z)) }
    }
}

/// Les chemins de la page : la carte de la scène (chargée à la première demande) et celles des morceaux chargés.
@MainActor enum NavigationHumalis {
    static let carte = CarteNavHumalis()
    private static var lues: Set<String> = []
    static func charger(_ cle: String, _ ressource: String) {
        if lues.contains(cle) { return }
        guard let url = Bundle.main.url(forResource: ressource, withExtension: nil), let octets = try? Data(contentsOf: url) else { return }
        lues.insert(cle)
        carte.ajouter(cle, octets)
    }
    static func retirer(_ cle: String) {
        lues.remove(cle)
        carte.retirer(cle)
    }
    /// « chemin depuis sentinelle vers voyageur » : les étapes (x, y, z), vide sans passage.
    static func chemin(_ ressource: String, _ ax: Double, _ ay: Double, _ az: Double, _ bx: Double, _ by: Double, _ bz: Double) -> [SIMD3<Double>] {
        charger("", ressource)
        return carte.chemin(SIMD3(ax, ay, az), SIMD3(bx, by, bz))
    }
}
`;

/** La même recherche en Kotlin (Android) : `Navigation3D.kt` (paquet de l'application, écrit par la cible). */
export const NAVIGATION_KOTLIN = `// Produit par Humalis : les chemins des scènes 3d (cartes navigables .hnav construites à la compilation).
package PAQUET

/** Une tuile relue d'un .hnav : ses sommets (x, y, z) et ses polygones (6 sommets puis 6 voisins). */
class TuileBruteNavHumalis(val tx: Int, val tz: Int, val s: DoubleArray, val p: IntArray)

class CarteBruteNavHumalis(val cs: Double, val rayon: Double, val montee: Double, val taille: Double, val tuiles: List<TuileBruteNavHumalis>)

/** Relit un .hnav (src/ri/navigation/hnav.ts). */
fun lireHnavHumalis(o8: ByteArray): CarteBruteNavHumalis? {
    if (o8.size < 32 || o8[0] != 0x48.toByte() || o8[1] != 0x4E.toByte() || o8[2] != 0x41.toByte() || o8[3] != 0x56.toByte()) return null
    fun u32(o: Int): Long = (o8[o].toLong() and 0xff) or ((o8[o + 1].toLong() and 0xff) shl 8) or ((o8[o + 2].toLong() and 0xff) shl 16) or ((o8[o + 3].toLong() and 0xff) shl 24)
    fun f32(o: Int): Double = java.lang.Float.intBitsToFloat(u32(o).toInt()).toDouble()
    if (u32(4) != 1L) return null
    val n = u32(8).toInt()
    val tuiles = ArrayList<TuileBruteNavHumalis>()
    var o = 32
    repeat(n) {
        if (o + 16 > o8.size) return null
        val tx = u32(o).toInt(); val tz = u32(o + 4).toInt(); val ns = u32(o + 8).toInt(); val np = u32(o + 12).toInt()
        o += 16
        if (o + ns * 12 + np * 24 > o8.size) return null
        val s = DoubleArray(ns * 3)
        for (k in 0 until ns * 3) { s[k] = f32(o); o += 4 }
        val p = IntArray(np * 12)
        for (k in 0 until np * 12) { p[k] = (o8[o].toInt() and 0xff) or ((o8[o + 1].toInt() and 0xff) shl 8); o += 2 }
        tuiles.add(TuileBruteNavHumalis(tx, tz, s, p))
    }
    return CarteBruteNavHumalis(f32(12), f32(20), f32(24), f32(28), tuiles)
}

/** Un lien d'un polygone vers un voisin : le portail [a, b] qu'ils partagent. */
class LienNavHumalis(val t: TuileNavHumalis, val i: Int, val a: DoubleArray, val b: DoubleArray, val j: Int)

/** Une tuile prête : ses polygones, leurs boîtes et leurs liens. */
class TuileNavHumalis(brute: TuileBruteNavHumalis, val id: Int) {
    val tx = brute.tx
    val tz = brute.tz
    val s = brute.s
    val p = brute.p
    val np = brute.p.size / 12
    val boites = DoubleArray(np * 6)
    val liens = arrayOfNulls<List<LienNavHumalis>>(np)
    init {
        for (i in 0 until np) {
            val a = doubleArrayOf(Double.POSITIVE_INFINITY, Double.POSITIVE_INFINITY, Double.POSITIVE_INFINITY)
            val b = doubleArrayOf(Double.NEGATIVE_INFINITY, Double.NEGATIVE_INFINITY, Double.NEGATIVE_INFINITY)
            for (j in 0 until nombreSommets(i)) {
                val v = sommet(p[i * 12 + j])
                for (k in 0..2) { a[k] = minOf(a[k], v[k]); b[k] = maxOf(b[k], v[k]) }
            }
            for (k in 0..2) { boites[i * 6 + k] = a[k]; boites[i * 6 + 3 + k] = b[k] }
        }
    }
    fun sommet(k: Int) = doubleArrayOf(s[k * 3], s[k * 3 + 1], s[k * 3 + 2])
    fun nombreSommets(i: Int): Int { var n = 0; while (n < 6 && p[i * 12 + n] != 0xffff) n++; return n }
}

/** Un nœud de la recherche A*. */
class NoeudNavHumalis(val r: Int, val t: TuileNavHumalis, val i: Int, var pos: DoubleArray) {
    var cout = 0.0
    var total = 0.0
    var parent: NoeudNavHumalis? = null
    var ouvert = false
    var ferme = false
    var place = -1
}

private fun distanceNav(a: DoubleArray, b: DoubleArray) = Math.sqrt((b[0] - a[0]) * (b[0] - a[0]) + (b[1] - a[1]) * (b[1] - a[1]) + (b[2] - a[2]) * (b[2] - a[2]))
private fun aire2dNav(a: DoubleArray, b: DoubleArray, c: DoubleArray) = (c[0] - a[0]) * (b[2] - a[2]) - (b[0] - a[0]) * (c[2] - a[2])
private fun memesNav(a: DoubleArray, b: DoubleArray) = Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[2] - b[2]) < 1e-6
private fun entreNav(a: DoubleArray, b: DoubleArray, t: Double) = doubleArrayOf(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t)

/** Le point du portail [a, b] que croise le segment p → q (vu de dessus) ; sinon le bout de a ou b le plus court. */
private fun pointDePassageNav(p: DoubleArray, q: DoubleArray, a: DoubleArray, b: DoubleArray): DoubleArray {
    val rx = q[0] - p[0]; val rz = q[2] - p[2]; val sx = b[0] - a[0]; val sz = b[2] - a[2]
    val den = rx * sz - rz * sx
    if (Math.abs(den) > 1e-12) {
        val t = ((a[0] - p[0]) * rz - (a[2] - p[2]) * rx) / den
        val u = ((a[0] - p[0]) * sz - (a[2] - p[2]) * sx) / den
        if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return entreNav(a, b, t)
    }
    return if (distanceNav(p, a) + distanceNav(a, q) <= distanceNav(p, b) + distanceNav(b, q)) a else b
}

/** Une carte navigable : la scène et les morceaux chargés, leurs tuiles raccordées (le même algorithme que chemins.js). */
class CarteNavHumalis {
    private val couches = ArrayList<Pair<String, List<TuileBruteNavHumalis>>>()
    private var pretes = HashMap<String, TuileNavHumalis>()
    private var liste: List<TuileNavHumalis> = emptyList()
    var cs = 0.2
    var rayon = 0.4
    var montee = 0.4
    var taille = 25.6

    fun ajouter(cle: String, octets: ByteArray) {
        val c = lireHnavHumalis(octets) ?: return
        if (cle.isEmpty() || couches.isEmpty()) { cs = c.cs; rayon = c.rayon; montee = c.montee; taille = c.taille }
        couches.removeAll { it.first == cle }
        couches.add(cle to c.tuiles)
        reconstruire()
    }
    fun retirer(cle: String) { if (couches.removeAll { it.first == cle }) reconstruire() }

    /** La scène d'abord, puis les morceaux dans l'ordre où ils sont arrivés : chacun remplace les tuiles qu'il refait. */
    private fun reconstruire() {
        val tuiles = LinkedHashMap<String, TuileBruteNavHumalis>()
        for (c in couches.filter { it.first.isEmpty() } + couches.filter { it.first.isNotEmpty() }) for (t in c.second) tuiles["\${t.tx},\${t.tz}"] = t
        liste = tuiles.values.mapIndexed { id, t -> TuileNavHumalis(t, id) }
        pretes = HashMap()
        for (t in liste) pretes["\${t.tx},\${t.tz}"] = t
        for (t in liste) relier(t)
    }

    private fun relier(t: TuileNavHumalis) {
        for (i in 0 until t.np) {
            val n = t.nombreSommets(i)
            val liens = ArrayList<LienNavHumalis>()
            for (j in 0 until n) {
                val nei = t.p[i * 12 + 6 + j]
                if (nei == 0xffff) continue
                val a = t.sommet(t.p[i * 12 + j]); val b = t.sommet(t.p[i * 12 + (j + 1) % n])
                if (nei and 0x8000 == 0) { liens.add(LienNavHumalis(t, nei, a, b, j)); continue }
                val cote = nei and 3
                val voisine = pretes["\${t.tx + (if (cote == 0) -1 else if (cote == 2) 1 else 0)},\${t.tz + (if (cote == 1) 1 else if (cote == 3) -1 else 0)}"] ?: continue
                val oppose = 0x8000 or ((cote + 2) and 3)
                val u = if (cote == 0 || cote == 2) 2 else 0
                for (k in 0 until voisine.np) {
                    val m = voisine.nombreSommets(k)
                    for (l in 0 until m) {
                        if (voisine.p[k * 12 + 6 + l] != oppose) continue
                        val c = voisine.sommet(voisine.p[k * 12 + l]); val d = voisine.sommet(voisine.p[k * 12 + (l + 1) % m])
                        if (Math.abs(a[2 - u] - c[2 - u]) > cs * 0.5) continue
                        val lo = maxOf(minOf(a[u], b[u]), minOf(c[u], d[u])); val hi = minOf(maxOf(a[u], b[u]), maxOf(c[u], d[u]))
                        if (hi - lo < 0.01) continue
                        val lab = if (b[u] - a[u] != 0.0) b[u] - a[u] else 1.0; val lcd = if (d[u] - c[u] != 0.0) d[u] - c[u] else 1.0
                        val p0 = entreNav(a, b, (lo - a[u]) / lab); val p1 = entreNav(a, b, (hi - a[u]) / lab)
                        val q0 = entreNav(c, d, (lo - c[u]) / lcd); val q1 = entreNav(c, d, (hi - c[u]) / lcd)
                        if (maxOf(Math.abs(p0[1] - q0[1]), Math.abs(p1[1] - q1[1])) > montee + cs) continue
                        val devant = b[u] - a[u] >= 0
                        liens.add(LienNavHumalis(voisine, k, if (devant) p0 else p1, if (devant) p1 else p0, j))
                    }
                }
            }
            t.liens[i] = liens
        }
    }

    /** Le point le plus proche de p dans le polygone i de la tuile t, et s'il est au-dessus du polygone. */
    private fun pointDans(t: TuileNavHumalis, i: Int, p: DoubleArray): Pair<DoubleArray, Boolean> {
        val n = t.nombreSommets(i)
        val vs = List(n) { t.sommet(t.p[i * 12 + it]) }
        var dedans = false
        var k = n - 1
        for (j in 0 until n) {
            val a = vs[j]; val b = vs[k]
            if ((a[2] > p[2]) != (b[2] > p[2]) && p[0] < (b[0] - a[0]) * (p[2] - a[2]) / (b[2] - a[2]) + a[0]) dedans = !dedans
            k = j
        }
        if (dedans) return doubleArrayOf(p[0], hauteurDans(vs, p), p[2]) to true
        var meilleur = vs[0]; var dmin = Double.POSITIVE_INFINITY
        for (j in 0 until n) {
            val a = vs[j]; val b = vs[(j + 1) % n]
            val dx = b[0] - a[0]; val dz = b[2] - a[2]
            val l = dx * dx + dz * dz
            var s = if (l > 0) ((p[0] - a[0]) * dx + (p[2] - a[2]) * dz) / l else 0.0
            s = maxOf(0.0, minOf(1.0, s))
            val q = entreNav(a, b, s)
            val d = (q[0] - p[0]) * (q[0] - p[0]) + (q[2] - p[2]) * (q[2] - p[2])
            if (d < dmin) { dmin = d; meilleur = q }
        }
        return meilleur to false
    }

    /** L'altitude dans un polygone : ses triangles en éventail. */
    private fun hauteurDans(vs: List<DoubleArray>, p: DoubleArray): Double {
        var k = 1
        while (k + 1 < vs.size) {
            val a = vs[0]; val b = vs[k]; val c = vs[k + 1]
            val v0x = c[0] - a[0]; val v0z = c[2] - a[2]; val v1x = b[0] - a[0]; val v1z = b[2] - a[2]; val v2x = p[0] - a[0]; val v2z = p[2] - a[2]
            val d00 = v0x * v0x + v0z * v0z; val d01 = v0x * v1x + v0z * v1z; val d02 = v0x * v2x + v0z * v2z; val d11 = v1x * v1x + v1z * v1z; val d12 = v1x * v2x + v1z * v2z
            val den = d00 * d11 - d01 * d01
            k++
            if (Math.abs(den) < 1e-12) continue
            val u = (d11 * d02 - d01 * d12) / den; val w = (d00 * d12 - d01 * d02) / den
            if (u >= -1e-4 && w >= -1e-4 && u + w <= 1 + 1e-4) return a[1] + (c[1] - a[1]) * u + (b[1] - a[1]) * w
        }
        return vs.sumOf { it[1] } / vs.size
    }

    /** Le polygone le plus proche de p (et le point qu'il touche), ou null loin de la carte. */
    private fun plusProche(p: DoubleArray): Triple<TuileNavHumalis, Int, DoubleArray>? {
        val ex = 2 + rayon; val ey = 4.0
        val t0x = Math.floor((p[0] - ex) / taille).toInt(); val t1x = Math.floor((p[0] + ex) / taille).toInt()
        val t0z = Math.floor((p[2] - ex) / taille).toInt(); val t1z = Math.floor((p[2] + ex) / taille).toInt()
        var meilleur: Triple<TuileNavHumalis, Int, DoubleArray>? = null
        var dmin = Double.POSITIVE_INFINITY
        for (tz in t0z..t1z) for (tx in t0x..t1x) {
            val t = pretes["\$tx,\$tz"] ?: continue
            for (i in 0 until t.np) {
                val b = t.boites
                if (b[i * 6] > p[0] + ex || b[i * 6 + 3] < p[0] - ex || b[i * 6 + 1] > p[1] + ey || b[i * 6 + 4] < p[1] - ey || b[i * 6 + 2] > p[2] + ex || b[i * 6 + 5] < p[2] - ex) continue
                val (q, dessus) = pointDans(t, i, p)
                val d = if (dessus) { val dy = Math.abs(p[1] - q[1]) - montee; if (dy > 0) dy * dy else 0.0 } else (q[0] - p[0]) * (q[0] - p[0]) + (q[1] - p[1]) * (q[1] - p[1]) + (q[2] - p[2]) * (q[2] - p[2])
                if (d < dmin) { dmin = d; meilleur = Triple(t, i, q) }
            }
        }
        return meilleur
    }

    /** Vrai si le segment p → q (vu de dessus) reste sur la carte : il suit les polygones qu'il traverse. */
    fun visible(p: DoubleArray, q: DoubleArray): Boolean {
        val depart = plusProche(p) ?: return false
        var t = depart.first; var i = depart.second
        val dx = q[0] - p[0]; val dz = q[2] - p[2]
        repeat(1024) {
            val n = t.nombreSommets(i)
            var tmin = 0.0; var tmax = 1.0; var sortie = -1
            var j = n - 1
            for (k in 0 until n) {
                val vk = t.sommet(t.p[i * 12 + k]); val vj = t.sommet(t.p[i * 12 + j])
                val ex = vk[0] - vj[0]; val ez = vk[2] - vj[2]
                val nn = ez * (p[0] - vj[0]) - ex * (p[2] - vj[2])
                val d = dz * ex - dx * ez
                if (Math.abs(d) < 1e-8) { if (nn < 0) return false; j = k; continue }
                val s = nn / d
                if (d < 0) { if (s > tmin) { tmin = s; if (tmin > tmax) return false } }
                else if (s < tmax) { tmax = s; sortie = j; if (tmax < tmin) return false }
                j = k
            }
            if (sortie < 0) return true
            val x = p[0] + dx * tmax; val z = p[2] + dz * tmax
            val suivant = (t.liens[i] ?: emptyList()).firstOrNull { lien ->
                if (lien.j != sortie) false else {
                    val lx = lien.b[0] - lien.a[0]; val lz = lien.b[2] - lien.a[2]; val l = lx * lx + lz * lz
                    val u = if (l > 0) ((x - lien.a[0]) * lx + (z - lien.a[2]) * lz) / l else 0.0
                    u >= -0.01 && u <= 1.01
                }
            } ?: return false
            t = suivant.t; i = suivant.i
        }
        return false
    }

    /** Le plus court chemin de a vers b : la liste des étapes ; vide sans passage. */
    fun chemin(a: DoubleArray, b: DoubleArray): List<DoubleArray> {
        if (liste.isEmpty()) return emptyList()
        val depart = plusProche(a) ?: return emptyList()
        val arrivee = plusProche(b) ?: return emptyList()
        val fin = arrivee.first.id * 65536 + arrivee.second
        val noeuds = HashMap<Int, NoeudNavHumalis>()
        val tas = ArrayList<NoeudNavHumalis>()
        fun echanger(x: Int, y: Int) { val t = tas[x]; tas[x] = tas[y]; tas[y] = t; tas[x].place = x; tas[y].place = y }
        fun monter(k0: Int) { var k = k0; while (k > 0) { val p = (k - 1) shr 1; if (tas[p].total <= tas[k].total) break; echanger(p, k); k = p } }
        fun descendre(k0: Int) {
            var k = k0
            while (true) {
                val l = 2 * k + 1; val r = l + 1
                var m = k
                if (l < tas.size && tas[l].total < tas[m].total) m = l
                if (r < tas.size && tas[r].total < tas[m].total) m = r
                if (m == k) break
                echanger(m, k); k = m
            }
        }
        val premier = NoeudNavHumalis(depart.first.id * 65536 + depart.second, depart.first, depart.second, depart.third)
        premier.total = distanceNav(depart.third, arrivee.third) * 0.999
        premier.ouvert = true; premier.place = 0
        noeuds[premier.r] = premier
        tas.add(premier)
        var trouve: NoeudNavHumalis? = if (premier.r == fin) premier else null
        var iterations = 0
        while (trouve == null && tas.isNotEmpty() && iterations++ < 65536) {
            val meilleur = tas[0]
            val dernier = tas.removeAt(tas.size - 1)
            if (tas.isNotEmpty()) { tas[0] = dernier; dernier.place = 0; descendre(0) }
            meilleur.ouvert = false; meilleur.ferme = true
            if (meilleur.r == fin) { trouve = meilleur; break }
            for (lien in meilleur.t.liens[meilleur.i] ?: emptyList()) {
                val r = lien.t.id * 65536 + lien.i
                if (meilleur.parent != null && r == meilleur.parent!!.r) continue
                val n = noeuds.getOrPut(r) { NoeudNavHumalis(r, lien.t, lien.i, lien.a) }
                val pos = pointDePassageNav(meilleur.pos, arrivee.third, lien.a, lien.b)
                val cout: Double; val h: Double
                if (r == fin) { cout = meilleur.cout + distanceNav(meilleur.pos, pos) + distanceNav(pos, arrivee.third); h = 0.0 }
                else { cout = meilleur.cout + distanceNav(meilleur.pos, pos); h = distanceNav(pos, arrivee.third) * 0.999 }
                val total = cout + h
                if ((n.ouvert || n.ferme) && total >= n.total) continue
                n.parent = meilleur; n.pos = pos; n.cout = cout; n.total = total; n.ferme = false
                if (n.ouvert) monter(n.place)
                else { n.ouvert = true; n.place = tas.size; tas.add(n); monter(n.place) }
            }
        }
        val bout = trouve ?: return emptyList()
        val couloir = ArrayList<NoeudNavHumalis>()
        var c: NoeudNavHumalis? = bout
        while (c != null) { couloir.add(0, c); c = c.parent }
        val portails = ArrayList<Pair<DoubleArray, DoubleArray>>()
        for (k in 0 until couloir.size - 1) {
            val lien = (couloir[k].t.liens[couloir[k].i] ?: emptyList()).firstOrNull { it.t === couloir[k + 1].t && it.i == couloir[k + 1].i }
            if (lien != null) portails.add(lien.a to lien.b)
        }
        portails.add(arrivee.third to arrivee.third)
        val etapes = arrayListOf(depart.third)
        var apex = depart.third; var gauche = depart.third; var droite = depart.third
        var iApex = 0; var iGauche = 0; var iDroite = 0
        var k = 0
        while (k < portails.size) {
            val (g, d) = portails[k]
            if (aire2dNav(apex, droite, d) <= 0) {
                if (memesNav(apex, droite) || aire2dNav(apex, gauche, d) > 0) { droite = d; iDroite = k }
                else {
                    if (!memesNav(etapes[etapes.size - 1], gauche)) etapes.add(gauche)
                    apex = gauche; iApex = iGauche; gauche = apex; droite = apex; iGauche = iApex; iDroite = iApex; k = iApex + 1; continue
                }
            }
            if (aire2dNav(apex, gauche, g) >= 0) {
                if (memesNav(apex, gauche) || aire2dNav(apex, droite, g) < 0) { gauche = g; iGauche = k }
                else {
                    if (!memesNav(etapes[etapes.size - 1], droite)) etapes.add(droite)
                    apex = droite; iApex = iDroite; gauche = apex; droite = apex; iGauche = iApex; iDroite = iApex; k = iApex + 1; continue
                }
            }
            k++
        }
        if (!memesNav(etapes[etapes.size - 1], arrivee.third) || (etapes.size == 1 && distanceNav(etapes[0], arrivee.third) > 1e-3)) etapes.add(arrivee.third)
        // Le lissage : une étape d'où l'on voit plus loin sur la carte saute les coins intermédiaires.
        val lisses = arrayListOf(etapes[0])
        var e0 = 0
        while (e0 < etapes.size - 1) {
            var l = etapes.size - 1
            while (l > e0 + 1 && !visible(etapes[e0], etapes[l])) l--
            lisses.add(etapes[l])
            e0 = l
        }
        // Un coin à moins d'une cellule de l'étape d'avant (le marcheur est déjà dessus) n'est pas une étape.
        val utiles = arrayListOf(lisses[0])
        for (j in 1 until lisses.size) {
            val p = lisses[j]; val prec = utiles[utiles.size - 1]
            if (j < lisses.size - 1 && Math.hypot(p[0] - prec[0], p[2] - prec[2]) < cs) continue
            utiles.add(p)
        }
        return utiles.map { e -> DoubleArray(3) { Math.floor(e[it] * 1000 + 0.5) / 1000 } }
    }
}

/** Les chemins de la page : la carte de la scène (chargée à la première demande) et celles des morceaux chargés. */
object NavigationHumalis {
    private val carte = CarteNavHumalis()
    private val lues = HashSet<String>()
    @Synchronized fun charger(cle: String, ressource: String) {
        if (cle in lues) return
        val octets = try { Appli.contexte.assets.open(ressource).use { it.readBytes() } } catch (e: Exception) { return }
        lues.add(cle)
        carte.ajouter(cle, octets)
    }
    @Synchronized fun retirer(cle: String) {
        lues.remove(cle)
        carte.retirer(cle)
    }
    /** « chemin depuis sentinelle vers voyageur » : une liste de fiches { x, y, z }, vide sans passage. */
    @Synchronized fun chemin(ressource: String, depart: Any?, arrivee: Any?): List<Map<String, Any?>> {
        charger("", ressource)
        val a = depart as? Map<*, *> ?: return emptyList()
        val b = arrivee as? Map<*, *> ?: return emptyList()
        return carte.chemin(doubleArrayOf(nombre(a["x"]), nombre(a["y"]), nombre(a["z"])), doubleArrayOf(nombre(b["x"]), nombre(b["y"]), nombre(b["z"])))
            .map { mapOf("x" to it[0], "y" to it[1], "z" to it[2]) }
    }
}
`;

/** La même recherche en C# (Windows) : `Humalis/Navigation3D.cs`. */
export const NAVIGATION_CS = `// Produit par Humalis : les chemins des scènes 3d (cartes navigables .hnav construites à la compilation).
#nullable enable
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;

namespace Humalis;

/// <summary>Une tuile relue d'un .hnav : ses sommets (x, y, z) et ses polygones (6 sommets puis 6 voisins).</summary>
internal sealed record TuileBruteNavHumalis(int Tx, int Tz, double[] S, int[] P);

internal sealed record CarteBruteNavHumalis(double Cs, double Rayon, double Montee, double Taille, List<TuileBruteNavHumalis> Tuiles);

/// <summary>Un lien d'un polygone vers un voisin : le portail [a, b] qu'ils partagent.</summary>
internal sealed record LienNavHumalis(TuileNavHumalis T, int I, double[] A, double[] B, int J);

/// <summary>Une tuile prête : ses polygones, leurs boîtes et leurs liens.</summary>
internal sealed class TuileNavHumalis
{
    public readonly int Tx, Tz, Id, Np;
    public readonly double[] S;
    public readonly int[] P;
    public readonly double[] Boites;
    public readonly List<LienNavHumalis>[] Liens;
    public TuileNavHumalis(TuileBruteNavHumalis t, int id)
    {
        Tx = t.Tx; Tz = t.Tz; Id = id; S = t.S; P = t.P; Np = t.P.Length / 12;
        Boites = new double[Np * 6];
        Liens = new List<LienNavHumalis>[Np];
        for (var i = 0; i < Np; i++)
        {
            Liens[i] = new List<LienNavHumalis>();
            var a = new[] { double.PositiveInfinity, double.PositiveInfinity, double.PositiveInfinity };
            var b = new[] { double.NegativeInfinity, double.NegativeInfinity, double.NegativeInfinity };
            for (var j = 0; j < NombreSommets(i); j++)
            {
                var v = Sommet(P[i * 12 + j]);
                for (var k = 0; k < 3; k++) { a[k] = Math.Min(a[k], v[k]); b[k] = Math.Max(b[k], v[k]); }
            }
            for (var k = 0; k < 3; k++) { Boites[i * 6 + k] = a[k]; Boites[i * 6 + 3 + k] = b[k]; }
        }
    }
    public double[] Sommet(int k) => new[] { S[k * 3], S[k * 3 + 1], S[k * 3 + 2] };
    public int NombreSommets(int i) { var n = 0; while (n < 6 && P[i * 12 + n] != 0xffff) n++; return n; }
}

/// <summary>Un nœud de la recherche A*.</summary>
internal sealed class NoeudNavHumalis
{
    public readonly int R, I;
    public readonly TuileNavHumalis T;
    public double[] Pos;
    public double Cout, Total;
    public NoeudNavHumalis? Parent;
    public bool Ouvert, Ferme;
    public int Place = -1;
    public NoeudNavHumalis(int r, TuileNavHumalis t, int i, double[] pos) { R = r; T = t; I = i; Pos = pos; }
}

/// <summary>Une carte navigable : la scène et les morceaux chargés, leurs tuiles raccordées (le même algorithme que chemins.js).</summary>
internal sealed class CarteNavHumalis
{
    private readonly List<(string Cle, List<TuileBruteNavHumalis> Tuiles)> couches = new();
    private Dictionary<string, TuileNavHumalis> pretes = new();
    private List<TuileNavHumalis> liste = new();
    public double Cs = 0.2, Rayon = 0.4, Montee = 0.4, Taille = 25.6;

    /// <summary>Relit un .hnav (src/ri/navigation/hnav.ts).</summary>
    public static CarteBruteNavHumalis? Lire(byte[] o8)
    {
        if (o8.Length < 32 || o8[0] != 0x48 || o8[1] != 0x4E || o8[2] != 0x41 || o8[3] != 0x56) return null;
        uint U32(int o) => BitConverter.ToUInt32(o8, o);
        double F32(int o) => BitConverter.ToSingle(o8, o);
        if (U32(4) != 1) return null;
        var n = (int)U32(8);
        var tuiles = new List<TuileBruteNavHumalis>();
        var p0 = 32;
        for (var t = 0; t < n; t++)
        {
            if (p0 + 16 > o8.Length) return null;
            var tx = BitConverter.ToInt32(o8, p0); var tz = BitConverter.ToInt32(o8, p0 + 4);
            var ns = (int)U32(p0 + 8); var np = (int)U32(p0 + 12);
            p0 += 16;
            if (p0 + ns * 12 + np * 24 > o8.Length) return null;
            var s = new double[ns * 3];
            for (var k = 0; k < ns * 3; k++) { s[k] = F32(p0); p0 += 4; }
            var p = new int[np * 12];
            for (var k = 0; k < np * 12; k++) { p[k] = BitConverter.ToUInt16(o8, p0); p0 += 2; }
            tuiles.Add(new TuileBruteNavHumalis(tx, tz, s, p));
        }
        return new CarteBruteNavHumalis(F32(12), F32(20), F32(24), F32(28), tuiles);
    }

    public void Ajouter(string cle, byte[] octets)
    {
        if (Lire(octets) is not CarteBruteNavHumalis c) return;
        if (cle.Length == 0 || couches.Count == 0) { Cs = c.Cs; Rayon = c.Rayon; Montee = c.Montee; Taille = c.Taille; }
        couches.RemoveAll(x => x.Cle == cle);
        couches.Add((cle, c.Tuiles));
        Reconstruire();
    }
    public void Retirer(string cle) { if (couches.RemoveAll(x => x.Cle == cle) > 0) Reconstruire(); }

    /// <summary>La scène d'abord, puis les morceaux dans l'ordre où ils sont arrivés : chacun remplace les tuiles qu'il refait.</summary>
    private void Reconstruire()
    {
        var tuiles = new Dictionary<string, TuileBruteNavHumalis>();
        var ordre = new List<string>();
        foreach (var c in couches.Where(x => x.Cle.Length == 0).Concat(couches.Where(x => x.Cle.Length > 0)))
            foreach (var t in c.Tuiles)
            {
                var k = $"{t.Tx},{t.Tz}";
                if (!tuiles.ContainsKey(k)) ordre.Add(k);
                tuiles[k] = t;
            }
        liste = ordre.Select((k, id) => new TuileNavHumalis(tuiles[k], id)).ToList();
        pretes = new Dictionary<string, TuileNavHumalis>();
        foreach (var t in liste) pretes[$"{t.Tx},{t.Tz}"] = t;
        foreach (var t in liste) Relier(t);
    }

    private static double Distance(double[] a, double[] b) => Math.Sqrt((b[0] - a[0]) * (b[0] - a[0]) + (b[1] - a[1]) * (b[1] - a[1]) + (b[2] - a[2]) * (b[2] - a[2]));
    private static double Aire2d(double[] a, double[] b, double[] c) => (c[0] - a[0]) * (b[2] - a[2]) - (b[0] - a[0]) * (c[2] - a[2]);
    private static bool Memes(double[] a, double[] b) => Math.Abs(a[0] - b[0]) < 1e-6 && Math.Abs(a[2] - b[2]) < 1e-6;
    private static double[] Entre(double[] a, double[] b, double t) => new[] { a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t };

    /// <summary>Le point du portail [a, b] que croise le segment p → q (vu de dessus) ; sinon le bout de a ou b le plus court.</summary>
    private static double[] PointDePassage(double[] p, double[] q, double[] a, double[] b)
    {
        double rx = q[0] - p[0], rz = q[2] - p[2], sx = b[0] - a[0], sz = b[2] - a[2];
        var den = rx * sz - rz * sx;
        if (Math.Abs(den) > 1e-12)
        {
            var t = ((a[0] - p[0]) * rz - (a[2] - p[2]) * rx) / den;
            var u = ((a[0] - p[0]) * sz - (a[2] - p[2]) * sx) / den;
            if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return Entre(a, b, t);
        }
        return Distance(p, a) + Distance(a, q) <= Distance(p, b) + Distance(b, q) ? a : b;
    }

    private void Relier(TuileNavHumalis t)
    {
        for (var i = 0; i < t.Np; i++)
        {
            var n = t.NombreSommets(i);
            var liens = new List<LienNavHumalis>();
            for (var j = 0; j < n; j++)
            {
                var nei = t.P[i * 12 + 6 + j];
                if (nei == 0xffff) continue;
                var a = t.Sommet(t.P[i * 12 + j]); var b = t.Sommet(t.P[i * 12 + (j + 1) % n]);
                if ((nei & 0x8000) == 0) { liens.Add(new LienNavHumalis(t, nei, a, b, j)); continue; }
                var cote = nei & 3;
                if (!pretes.TryGetValue($"{t.Tx + (cote == 0 ? -1 : cote == 2 ? 1 : 0)},{t.Tz + (cote == 1 ? 1 : cote == 3 ? -1 : 0)}", out var voisine)) continue;
                var oppose = 0x8000 | ((cote + 2) & 3);
                var u = cote == 0 || cote == 2 ? 2 : 0;
                for (var k = 0; k < voisine.Np; k++)
                {
                    var m = voisine.NombreSommets(k);
                    for (var l = 0; l < m; l++)
                    {
                        if (voisine.P[k * 12 + 6 + l] != oppose) continue;
                        var c = voisine.Sommet(voisine.P[k * 12 + l]); var d = voisine.Sommet(voisine.P[k * 12 + (l + 1) % m]);
                        if (Math.Abs(a[2 - u] - c[2 - u]) > Cs * 0.5) continue;
                        double lo = Math.Max(Math.Min(a[u], b[u]), Math.Min(c[u], d[u])), hi = Math.Min(Math.Max(a[u], b[u]), Math.Max(c[u], d[u]));
                        if (hi - lo < 0.01) continue;
                        var lab = b[u] - a[u] != 0 ? b[u] - a[u] : 1; var lcd = d[u] - c[u] != 0 ? d[u] - c[u] : 1;
                        var p0 = Entre(a, b, (lo - a[u]) / lab); var p1 = Entre(a, b, (hi - a[u]) / lab);
                        var q0 = Entre(c, d, (lo - c[u]) / lcd); var q1 = Entre(c, d, (hi - c[u]) / lcd);
                        if (Math.Max(Math.Abs(p0[1] - q0[1]), Math.Abs(p1[1] - q1[1])) > Montee + Cs) continue;
                        var devant = b[u] - a[u] >= 0;
                        liens.Add(new LienNavHumalis(voisine, k, devant ? p0 : p1, devant ? p1 : p0, j));
                    }
                }
            }
            t.Liens[i] = liens;
        }
    }

    /// <summary>Le point le plus proche de p dans le polygone i de la tuile t, et s'il est au-dessus du polygone.</summary>
    private (double[] Q, bool Dessus) PointDans(TuileNavHumalis t, int i, double[] p)
    {
        var n = t.NombreSommets(i);
        var vs = new double[n][];
        for (var j = 0; j < n; j++) vs[j] = t.Sommet(t.P[i * 12 + j]);
        var dedans = false;
        for (int j = 0, k = n - 1; j < n; k = j++)
        {
            var a = vs[j]; var b = vs[k];
            if ((a[2] > p[2]) != (b[2] > p[2]) && p[0] < (b[0] - a[0]) * (p[2] - a[2]) / (b[2] - a[2]) + a[0]) dedans = !dedans;
        }
        if (dedans) return (new[] { p[0], HauteurDans(vs, p), p[2] }, true);
        var meilleur = vs[0]; var dmin = double.PositiveInfinity;
        for (var j = 0; j < n; j++)
        {
            var a = vs[j]; var b = vs[(j + 1) % n];
            double dx = b[0] - a[0], dz = b[2] - a[2];
            var l = dx * dx + dz * dz;
            var s = l > 0 ? ((p[0] - a[0]) * dx + (p[2] - a[2]) * dz) / l : 0;
            s = Math.Max(0, Math.Min(1, s));
            var q = Entre(a, b, s);
            var d = (q[0] - p[0]) * (q[0] - p[0]) + (q[2] - p[2]) * (q[2] - p[2]);
            if (d < dmin) { dmin = d; meilleur = q; }
        }
        return (meilleur, false);
    }

    /// <summary>L'altitude dans un polygone : ses triangles en éventail.</summary>
    private static double HauteurDans(double[][] vs, double[] p)
    {
        for (var k = 1; k + 1 < vs.Length; k++)
        {
            var a = vs[0]; var b = vs[k]; var c = vs[k + 1];
            double v0x = c[0] - a[0], v0z = c[2] - a[2], v1x = b[0] - a[0], v1z = b[2] - a[2], v2x = p[0] - a[0], v2z = p[2] - a[2];
            double d00 = v0x * v0x + v0z * v0z, d01 = v0x * v1x + v0z * v1z, d02 = v0x * v2x + v0z * v2z, d11 = v1x * v1x + v1z * v1z, d12 = v1x * v2x + v1z * v2z;
            var den = d00 * d11 - d01 * d01;
            if (Math.Abs(den) < 1e-12) continue;
            double u = (d11 * d02 - d01 * d12) / den, w = (d00 * d12 - d01 * d02) / den;
            if (u >= -1e-4 && w >= -1e-4 && u + w <= 1 + 1e-4) return a[1] + (c[1] - a[1]) * u + (b[1] - a[1]) * w;
        }
        return vs.Sum(v => v[1]) / vs.Length;
    }

    /// <summary>Le polygone le plus proche de p (et le point qu'il touche), ou null loin de la carte.</summary>
    private (TuileNavHumalis T, int I, double[] Q)? PlusProche(double[] p)
    {
        double ex = 2 + Rayon, ey = 4;
        int t0x = (int)Math.Floor((p[0] - ex) / Taille), t1x = (int)Math.Floor((p[0] + ex) / Taille);
        int t0z = (int)Math.Floor((p[2] - ex) / Taille), t1z = (int)Math.Floor((p[2] + ex) / Taille);
        (TuileNavHumalis T, int I, double[] Q)? meilleur = null;
        var dmin = double.PositiveInfinity;
        for (var tz = t0z; tz <= t1z; tz++)
            for (var tx = t0x; tx <= t1x; tx++)
            {
                if (!pretes.TryGetValue($"{tx},{tz}", out var t)) continue;
                for (var i = 0; i < t.Np; i++)
                {
                    var b = t.Boites;
                    if (b[i * 6] > p[0] + ex || b[i * 6 + 3] < p[0] - ex || b[i * 6 + 1] > p[1] + ey || b[i * 6 + 4] < p[1] - ey || b[i * 6 + 2] > p[2] + ex || b[i * 6 + 5] < p[2] - ex) continue;
                    var (q, dessus) = PointDans(t, i, p);
                    double d;
                    if (dessus) { var dy = Math.Abs(p[1] - q[1]) - Montee; d = dy > 0 ? dy * dy : 0; }
                    else d = (q[0] - p[0]) * (q[0] - p[0]) + (q[1] - p[1]) * (q[1] - p[1]) + (q[2] - p[2]) * (q[2] - p[2]);
                    if (d < dmin) { dmin = d; meilleur = (t, i, q); }
                }
            }
        return meilleur;
    }

    /// <summary>Vrai si le segment p → q (vu de dessus) reste sur la carte : il suit les polygones qu'il traverse.</summary>
    public bool Visible(double[] p, double[] q)
    {
        if (PlusProche(p) is not { } depart) return false;
        var (t, i, _) = depart;
        double dx = q[0] - p[0], dz = q[2] - p[2];
        for (var pas = 0; pas < 1024; pas++)
        {
            var n = t.NombreSommets(i);
            double tmin = 0, tmax = 1;
            var sortie = -1;
            for (int k = 0, j = n - 1; k < n; j = k++)
            {
                var vk = t.Sommet(t.P[i * 12 + k]); var vj = t.Sommet(t.P[i * 12 + j]);
                double ex = vk[0] - vj[0], ez = vk[2] - vj[2];
                var nn = ez * (p[0] - vj[0]) - ex * (p[2] - vj[2]);
                var d = dz * ex - dx * ez;
                if (Math.Abs(d) < 1e-8) { if (nn < 0) return false; continue; }
                var s = nn / d;
                if (d < 0) { if (s > tmin) { tmin = s; if (tmin > tmax) return false; } }
                else if (s < tmax) { tmax = s; sortie = j; if (tmax < tmin) return false; }
            }
            if (sortie < 0) return true;
            double x = p[0] + dx * tmax, z = p[2] + dz * tmax;
            LienNavHumalis? suivant = null;
            foreach (var lien in t.Liens[i])
            {
                if (lien.J != sortie) continue;
                double lx = lien.B[0] - lien.A[0], lz = lien.B[2] - lien.A[2], l = lx * lx + lz * lz;
                var u = l > 0 ? ((x - lien.A[0]) * lx + (z - lien.A[2]) * lz) / l : 0;
                if (u >= -0.01 && u <= 1.01) { suivant = lien; break; }
            }
            if (suivant is null) return false;
            t = suivant.T; i = suivant.I;
        }
        return false;
    }

    /// <summary>Le plus court chemin de a vers b : la liste des étapes ; vide sans passage.</summary>
    public List<double[]> Chemin(double[] a, double[] b)
    {
        var vide = new List<double[]>();
        if (liste.Count == 0) return vide;
        var depart = PlusProche(a); var arrivee = PlusProche(b);
        if (depart is null || arrivee is null) return vide;
        var (dt, di, dq) = depart.Value; var (at, ai, aq) = arrivee.Value;
        var fin = at.Id * 65536 + ai;
        var noeuds = new Dictionary<int, NoeudNavHumalis>();
        var tas = new List<NoeudNavHumalis>();
        void Echanger(int x, int y) { (tas[x], tas[y]) = (tas[y], tas[x]); tas[x].Place = x; tas[y].Place = y; }
        void Monter(int k) { while (k > 0) { var p = (k - 1) >> 1; if (tas[p].Total <= tas[k].Total) break; Echanger(p, k); k = p; } }
        void Descendre(int k)
        {
            while (true)
            {
                int l = 2 * k + 1, r = l + 1, m = k;
                if (l < tas.Count && tas[l].Total < tas[m].Total) m = l;
                if (r < tas.Count && tas[r].Total < tas[m].Total) m = r;
                if (m == k) break;
                Echanger(m, k); k = m;
            }
        }
        var premier = new NoeudNavHumalis(dt.Id * 65536 + di, dt, di, dq) { Total = Distance(dq, aq) * 0.999, Ouvert = true, Place = 0 };
        noeuds[premier.R] = premier;
        tas.Add(premier);
        NoeudNavHumalis? trouve = premier.R == fin ? premier : null;
        var iterations = 0;
        while (trouve is null && tas.Count > 0 && iterations++ < 65536)
        {
            var meilleur = tas[0];
            var dernier = tas[^1];
            tas.RemoveAt(tas.Count - 1);
            if (tas.Count > 0) { tas[0] = dernier; dernier.Place = 0; Descendre(0); }
            meilleur.Ouvert = false; meilleur.Ferme = true;
            if (meilleur.R == fin) { trouve = meilleur; break; }
            foreach (var lien in meilleur.T.Liens[meilleur.I])
            {
                var r = lien.T.Id * 65536 + lien.I;
                if (meilleur.Parent is not null && r == meilleur.Parent.R) continue;
                if (!noeuds.TryGetValue(r, out var n)) { n = new NoeudNavHumalis(r, lien.T, lien.I, lien.A); noeuds[r] = n; }
                var pos = PointDePassage(meilleur.Pos, aq, lien.A, lien.B);
                double cout, h;
                if (r == fin) { cout = meilleur.Cout + Distance(meilleur.Pos, pos) + Distance(pos, aq); h = 0; }
                else { cout = meilleur.Cout + Distance(meilleur.Pos, pos); h = Distance(pos, aq) * 0.999; }
                var total = cout + h;
                if ((n.Ouvert || n.Ferme) && total >= n.Total) continue;
                n.Parent = meilleur; n.Pos = pos; n.Cout = cout; n.Total = total; n.Ferme = false;
                if (n.Ouvert) Monter(n.Place);
                else { n.Ouvert = true; n.Place = tas.Count; tas.Add(n); Monter(n.Place); }
            }
        }
        if (trouve is null) return vide;
        var couloir = new List<NoeudNavHumalis>();
        for (var c = trouve; c is not null; c = c.Parent) couloir.Insert(0, c);
        var portails = new List<(double[] G, double[] D)>();
        for (var k = 0; k + 1 < couloir.Count; k++)
        {
            var lien = couloir[k].T.Liens[couloir[k].I].FirstOrDefault(l => ReferenceEquals(l.T, couloir[k + 1].T) && l.I == couloir[k + 1].I);
            if (lien is not null) portails.Add((lien.A, lien.B));
        }
        portails.Add((aq, aq));
        var etapes = new List<double[]> { dq };
        double[] apex = dq, gauche = dq, droite = dq;
        int iApex = 0, iGauche = 0, iDroite = 0;
        for (var k = 0; k < portails.Count; k++)
        {
            var (g, d) = portails[k];
            if (Aire2d(apex, droite, d) <= 0)
            {
                if (Memes(apex, droite) || Aire2d(apex, gauche, d) > 0) { droite = d; iDroite = k; }
                else
                {
                    if (!Memes(etapes[^1], gauche)) etapes.Add(gauche);
                    apex = gauche; iApex = iGauche; gauche = apex; droite = apex; iGauche = iApex; iDroite = iApex; k = iApex; continue;
                }
            }
            if (Aire2d(apex, gauche, g) >= 0)
            {
                if (Memes(apex, gauche) || Aire2d(apex, droite, g) < 0) { gauche = g; iGauche = k; }
                else
                {
                    if (!Memes(etapes[^1], droite)) etapes.Add(droite);
                    apex = droite; iApex = iDroite; gauche = apex; droite = apex; iGauche = iApex; iDroite = iApex; k = iApex; continue;
                }
            }
        }
        if (!Memes(etapes[^1], aq) || (etapes.Count == 1 && Distance(etapes[0], aq) > 1e-3)) etapes.Add(aq);
        // Le lissage : une étape d'où l'on voit plus loin sur la carte saute les coins intermédiaires.
        var lisses = new List<double[]> { etapes[0] };
        for (var e0 = 0; e0 < etapes.Count - 1;)
        {
            var l = etapes.Count - 1;
            while (l > e0 + 1 && !Visible(etapes[e0], etapes[l])) l--;
            lisses.Add(etapes[l]);
            e0 = l;
        }
        // Un coin à moins d'une cellule de l'étape d'avant (le marcheur est déjà dessus) n'est pas une étape.
        var utiles = new List<double[]> { lisses[0] };
        for (var j = 1; j < lisses.Count; j++)
        {
            var p = lisses[j]; var prec = utiles[^1];
            if (j < lisses.Count - 1 && Math.Sqrt((p[0] - prec[0]) * (p[0] - prec[0]) + (p[2] - prec[2]) * (p[2] - prec[2])) < Cs) continue;
            utiles.Add(p);
        }
        return utiles.Select(e => e.Select(v => Math.Floor(v * 1000 + 0.5) / 1000).ToArray()).ToList();
    }
}

/// <summary>Les chemins de la page : la carte de la scène (chargée à la première demande) et celles des morceaux chargés.</summary>
public static class NavigationHumalis
{
    private static readonly CarteNavHumalis carte = new();
    private static readonly HashSet<string> lues = new();
    private static readonly object verrou = new();
    public static void Charger(string cle, string ressource)
    {
        lock (verrou)
        {
            if (lues.Contains(cle)) return;
            if (Medias.Adresse(ressource) is not Uri u || !File.Exists(u.LocalPath)) return;
            lues.Add(cle);
            carte.Ajouter(cle, File.ReadAllBytes(u.LocalPath));
        }
    }
    public static void Retirer(string cle)
    {
        lock (verrou) { lues.Remove(cle); carte.Retirer(cle); }
    }
    /// <summary>« chemin depuis sentinelle vers voyageur » : une liste de fiches { x, y, z }, vide sans passage.</summary>
    public static object? Chemin(string ressource, object? depart, object? arrivee)
    {
        Charger("", ressource);
        double[] Place(object? f) => new[] { V.N(V.Champ(f, "x")), V.N(V.Champ(f, "y")), V.N(V.Champ(f, "z")) };
        List<double[]> etapes;
        lock (verrou) etapes = carte.Chemin(Place(depart), Place(arrivee));
        return new Liste(etapes.Select(e => (object?)V.FicheDe(("x", e[0]), ("y", e[1]), ("z", e[2]))));
    }
}
`;
