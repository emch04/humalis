/**
 * Le cœur du monde simulé, en JavaScript (Zone 5, S2 à S6) : le même dans Node (`humalis lancer --monde`, les
 * essais) et dans une page (l'élément `simulation "…"`). Il avance pas à pas (1 ms) avec MuJoCo en WebAssembly : à
 * chaque pas, les capteurs lus dans l'état du monde partent vers les programmes liés (« E … »), chaque programme
 * tourne jusqu'au temps suivant (« T … ») et rend ses broches, ses publications et son journal ; puis les
 * modulations deviennent les commandes des moteurs et MuJoCo avance d'un pas. Le journal garde le format de la carte
 * simulée.
 *
 * Les programmes y entrent par un adaptateur : `envoyer(texte)` (des lignes « E … » puis « T … ») et `pas()` (une
 * promesse : les lignes rendues jusqu'à « F », et `fini`, `code` quand le programme s'est arrêté). Node les lance
 * comme processus (monde-node.ts), la page comme modules WebAssembly (programmeWasm, ci-dessous).
 *
 * Écrit avec String.raw : livré tel quel aux pages, importé tel quel par Node.
 */
export const MONDE_JS = String.raw`// Produit par Humalis : le monde simulé, avec MuJoCo (licence Apache 2) en WebAssembly.

/** « 120 ms », « 0,5 ms » : le temps du journal de la carte simulée. */
export function tempsDuJournal(us) {
  if (us % 1000 === 0) return (us / 1000) + ' ms';
  return (us / 1000).toFixed(3).replace(/0+$/, '').replace('.', ',') + ' ms';
}

/** « 0,3 », « -12 », « 0 » : au plus « decimales » chiffres après la virgule, sans zéro de trop. */
export function nombreFr(x, decimales = 6) {
  if (!Number.isFinite(x)) x = 0;
  let t = x.toFixed(decimales);
  if (t.includes('.')) t = t.replace(/0+$/, '').replace(/\.$/, '');
  if (t === '-0') t = '0';
  return t.replace('.', ',');
}

/** L'hystérésis du comparateur d'un codeur, en demi-fentes. */
const HYSTERESIS = 0.1;
/** Les périodes des capteurs, en microsecondes. */
const PERIODES = { laser: 100000, centrale: 10000, distance: 50000, articulations: 20000, camera: 200000 };
/** Les octets d'une image au plus (la borne des données du message Image) : une caméra plus fine est rendue plus petite. */
const OCTETS_IMAGE = 65536;
/** La vitesse à vide des moteurs (radians par seconde) : celle du modèle MJCF (VITESSE_A_VIDE). */
const VITESSE_A_VIDE = 10 * Math.PI;
/** Le ciel, vu par une caméra là où aucun rayon ne touche rien (rouge, vert, bleu de 0 à 1). */
const CIEL = [0.62, 0.74, 0.86];

/**
 * Un programme compilé en WebAssembly (la carte simulée par Emscripten) : un adaptateur pour le monde. « fabrique »
 * est la fonction par défaut du module produit (son instanciation lance le programme).
 */
export function programmeWasm(nom, robots, fabrique, options = {}) {
  let lignes = [];
  let attente = null;
  let donner = null;
  let fini = false;
  let code = 0;
  const reveiller = () => { if (attente) { const a = attente; attente = null; a(); } };
  const adaptateur = {
    nom, robots,
    envoyer(texte) { if (donner) { const d = donner; donner = null; d(texte); } else adaptateur.enAttente = texte; },
    async pas() {
      for (;;) {
        const f = lignes.indexOf('F');
        if (f >= 0) { const rendu = lignes.slice(0, f); lignes = lignes.slice(f + 1); return { lignes: rendu, fini: false, code: 0 }; }
        if (fini) { const rendu = lignes; lignes = []; return { lignes: rendu, fini: true, code }; }
        await new Promise((ok) => { attente = ok; });
      }
    },
    arreter() { fini = true; reveiller(); },
  };
  fabrique({
    arguments: ['--monde', ...(options.scenario ? [options.scenario] : [])],
    print: (l) => { lignes.push(l); reveiller(); },
    printErr: (l) => (options.erreur ?? console.error)(nom + ' : ' + l),
    pasSuivant: () => new Promise((ok) => {
      if (adaptateur.enAttente !== undefined) { const t = adaptateur.enAttente; adaptateur.enAttente = undefined; ok(t); }
      else donner = ok;
    }),
    programmeFini: (c) => { fini = true; code = c; reveiller(); },
    ...(options.module ?? {}),
  }).catch((e) => { fini = true; code = 1; (options.erreur ?? console.error)(nom + ' : ' + (e?.message ?? e)); reveiller(); });
  return adaptateur;
}

/**
 * Joue le monde. o : { mujoco (le module MuJoCo instancié), mjcf, modeles ([{ nom, octets }]), plan, programmes
 * (adaptateurs), pendant (µs, Infinity : sans fin), vitesse (1 : temps réel, 'max'), ecrire (une ligne du journal),
 * points, rapport (une ligne JSON par point), pret ({ m, d } : pour dessiner), arret ({ arrete }) }. Rend le code de
 * sortie (0 : la simulation est allée au bout, ou s'est arrêtée sur demande).
 */
export async function simulerMonde(o) {
  const mj = o.mujoco;
  const objet = (nom) => mj.mjtObj[nom].value;
  const [CORPS, ARTICULATION, GEOM, SITE, ACTIONNEUR, CAPTEUR] = ['mjOBJ_BODY', 'mjOBJ_JOINT', 'mjOBJ_GEOM', 'mjOBJ_SITE', 'mjOBJ_ACTUATOR', 'mjOBJ_SENSOR'].map(objet);
  const vfs = new mj.MjVFS();
  for (const x of o.modeles ?? []) vfs.addBuffer(x.nom, x.octets);
  let m;
  try {
    m = mj.MjModel.from_xml_string(o.mjcf, vfs);
  } catch (erreur) {
    (o.erreur ?? console.error)('monde : MuJoCo refuse le modèle : ' + (erreur?.message ?? erreur));
    return 1;
  }
  const d = new mj.MjData(m);
  const id = (genre, nom, quoi) => {
    const x = mj.mj_name2id(m, genre, nom);
    if (x < 0) throw new Error('monde : ' + quoi + ' « ' + nom + ' » manque dans le modèle (défaut de Humalis).');
    return x;
  };
  const plusieurs = o.programmes.length > 1;
  let maintenant = 0;
  const journal = (qui, texte, quand = maintenant) => {
    o.ecrire(qui ? (plusieurs ? '[' + tempsDuJournal(quand) + '] ' + qui + ' : ' + texte : '[' + tempsDuJournal(quand) + '] ' + texte) : '[' + tempsDuJournal(quand) + '] monde : ' + texte);
  };

  // Les tables du plan, avec les numéros MuJoCo.
  const robots = o.plan.robots.map((r) => ({ ...r, corps: id(CORPS, r.corps, 'le robot') }));
  const programmeDe = (robot) => o.programmes.findIndex((p) => p.robots.includes(robot));
  const moteurs = o.plan.robots.flatMap((r, ir) => r.moteurs.map((x) => ({ ...x, robot: ir, actionneur: id(ACTIONNEUR, x.actionneur, 'le moteur'), dof: m.jnt_dofadr[id(ARTICULATION, x.articulation, "l'articulation")], programme: programmeDe(r.nom), cible: 0 })));
  // Les bases commandées par un sujet : deux roues, la gauche (y > 0) et la droite ; chaque consigne (Twist) donne la
  // vitesse de chaque roue, que son moteur suit ; la dernière consigne reste.
  const bases = o.plan.robots.flatMap((_, ir) => {
    const roues = moteurs.filter((x) => x.sujet && x.robot === ir);
    if (roues.length !== 2) return [];
    const [a, b] = roues;
    const [gauche, droite] = a.y > b.y ? [a, b] : [b, a];
    return [{ sujet: a.sujet, gauche, droite, rayon: a.rayon, entraxe: Math.abs(a.y - b.y) }];
  });
  const consigne = (sujet, champs) => {
    const valeurs = {};
    for (const x of champs.matchAll(/(?:^|, )([a-z_.]+) (-?\d+(?:,\d+)?(?:e[+-]?\d+)?)/g)) valeurs[x[1]] = Number(x[2].replace(',', '.'));
    for (const b of bases) {
      if (b.sujet !== sujet) continue;
      const v = valeurs['lineaire.x'] ?? 0, w = valeurs['angulaire.z'] ?? 0;
      if (!Number.isFinite(v) || !Number.isFinite(w)) continue;
      b.gauche.cible = (v - w * b.entraxe / 2) / b.rayon;
      b.droite.cible = (v + w * b.entraxe / 2) / b.rayon;
    }
  };
  const codeurs = o.plan.robots.flatMap((r) => r.codeurs.map((x) => ({ ...x, adresse: m.jnt_qposadr[id(ARTICULATION, x.articulation, "l'articulation")], programme: programmeDe(r.nom), demi: 0 })));
  const contacts = o.plan.robots.flatMap((r, ir) => r.contacts.map((x) => ({ ...x, robot: ir, geom: id(GEOM, x.geom, 'le contact'), programme: programmeDe(r.nom), actif: false })));
  const capteurs = o.plan.robots.flatMap((r, ir) => r.capteurs.map((c) => ({ c, robot: ir, periode: PERIODES[c.genre] })));
  const articulations = o.plan.robots.flatMap((r, ir) => r.articulations.map((a) => ({ robot: ir, nom: a, id: id(ARTICULATION, a, "l'articulation") })));
  const formes = new Map(o.plan.formes.map((f) => [f.geom, f.nom]));
  const corpsDesFormes = o.plan.formes.filter((f) => f.corps !== undefined).map((f) => ({ nom: f.nom, corps: id(CORPS, f.corps, 'la forme') }));
  const robotDuGeom = (g) => {
    const racine = m.body_rootid[m.geom_bodyid[g]];
    return robots.findIndex((r) => r.corps === racine);
  };
  const objetDuGeom = (g, robot) => {
    const r = robotDuGeom(g);
    if (r >= 0) return r === robot ? undefined : robots[r].nom;
    const nom = mj.mj_id2name(m, GEOM, g);
    if (!nom || nom === o.plan.sol) return undefined;
    return formes.get(nom) ?? '?';
  };
  const cap = (corps) => {
    const q = d.xquat;
    const w = q[4 * corps], x = q[4 * corps + 1], y = q[4 * corps + 2], z = q[4 * corps + 3];
    return Math.atan2(2 * (w * z + x * y), 1 - 2 * (y * y + z * z));
  };

  // Les programmes : chacun avec son état, ses broches, ses entrées pour ce pas et pour le suivant.
  const programmes = o.programmes.map((a) => ({ a, nom: a.nom, fini: false, code: 0, noeuds: [], recus: new Set(), etat: 'normal', broches: new Map(), courant: [], prochain: [], rendu: [] }));
  // Un programme qui ne rend plus la main (une boucle sans fin dans une tâche : le temps simulé n'avance plus) est
  // arrêté au bout de ce délai, en temps réel ; le monde continue sans lui.
  const DELAI_PAS = o.delaiPas ?? 10000;
  const lirePas = async (p) => {
    if (p.fini) return;
    let minuterie;
    const r = await Promise.race([p.a.pas(), new Promise((ok) => { minuterie = setTimeout(() => ok(null), DELAI_PAS); })]);
    clearTimeout(minuterie);
    if (r === null) {
      p.fini = true;
      p.code = 1;
      (p.a.tuer ?? p.a.arreter)?.call(p.a);
      p.rendu = ['\u0000bloque'];
      return;
    }
    p.rendu = r.lignes;
    if (r.fini) { p.fini = true; p.code = r.code; p.rendu.push('\u0000fin'); }
  };
  /** Ce que les programmes ont rendu pendant ce pas, dans leur ordre : journal, broches, publications. */
  const traiter = () => {
    for (const p of programmes) {
      for (const ligne of p.rendu) {
        if (ligne === '\u0000bloque') {
          journal(p.nom, 'le programme ne rend plus la main depuis ' + nombreFr(DELAI_PAS / 1000, 1) + " s (une boucle sans fin dans une tâche ?) : il est arrêté ; ses moteurs n'ont plus de commande");
          p.broches.clear();
          continue;
        }
        if (ligne === '\u0000fin') {
          journal(p.nom, "le programme s'est arrêté (code " + p.code + ") ; ses moteurs n'ont plus de commande");
          p.broches.clear();
          continue;
        }
        const genre = ligne[0];
        const reste = ligne.slice(2);
        if (genre === 'J') {
          const espace = reste.indexOf(' ');
          journal(p.nom, reste.slice(espace + 1), Number(reste.slice(0, espace)));
        } else if (genre === 'B') {
          const espace = reste.indexOf(' ');
          p.broches.set(reste.slice(0, espace), Number(reste.slice(espace + 1)));
        } else if (genre === 'P') {
          const sujet = reste.slice(0, reste.indexOf(' '));
          if (bases.length) consigne(sujet, reste.slice(reste.indexOf(' recoit') + 8));
          for (const autre of programmes) if (autre !== p && !autre.fini && autre.recus.has(sujet)) autre.prochain.push('E ' + reste);
        } else if (genre === 'X') p.etat = reste;
        else if (genre === 'N') p.noeuds.push(reste);
        else if (genre === 'R') p.recus.add(reste);
      }
      p.rendu = [];
    }
  };
  const entree = (programme, texte) => {
    const p = programmes[programme];
    if (p && !p.fini) p.courant.push('E ' + texte);
  };
  const publier = (sujet, champs) => {
    for (const p of programmes) if (!p.fini && p.recus.has(sujet)) p.courant.push('E ' + sujet + ' recoit ' + champs);
  };

  // Les contacts des robots avec les formes nommées et les autres robots.
  const touches = [];
  const suivreContacts = () => {
    for (const t of touches) t.vu = false;
    const liste = d.contact;
    try {
      for (let k = 0; k < d.ncon; k++) {
        const c = liste.get(k);
        const geoms = [c.geom1, c.geom2];
        for (let cote = 0; cote < 2; cote++) {
          const r = robotDuGeom(geoms[cote]);
          if (r < 0) continue;
          const objetTouche = objetDuGeom(geoms[1 - cote], r);
          if (!objetTouche || objetTouche === '?') continue;
          let t = touches.find((x) => x.robot === r && x.objet === objetTouche);
          if (!t) touches.push(t = { robot: r, objet: objetTouche, premier: maintenant, actif: false, vu: false });
          t.vu = true;
        }
        c.delete?.();
      }
    } finally { liste.delete(); }
    for (const t of touches) {
      if (t.vu === t.actif) continue;
      t.actif = t.vu;
      journal(undefined, t.actif ? robots[t.robot].nom + ' touche « ' + t.objet + ' »' : robots[t.robot].nom + ' ne touche plus « ' + t.objet + ' »');
    }
  };
  const ecrirePose = (r) => {
    const b = robots[r].corps;
    journal(undefined, robots[r].nom + ' : x ' + nombreFr(d.xpos[3 * b], 3) + ' m, y ' + nombreFr(d.xpos[3 * b + 1], 3) + ' m, cap ' + nombreFr(cap(b) * 180 / Math.PI, 1) + '°');
  };
  const groupes = [1, 1, 1, 1, 1, 1];
  const geomTouche = new mj.IntBuffer(1);
  const rayon = (p, v, robot, maximum) => {
    let depart = p.slice();
    let parcouru = 0;
    for (let essai = 0; essai < 8; essai++) {
      const dist = mj.mj_ray(m, d, depart, v, groupes, true, -1, geomTouche, null);
      const g = geomTouche.GetView()[0];
      if (dist < 0 || g < 0) return -1;
      if (robotDuGeom(g) !== robot) return parcouru + dist;
      parcouru += dist + 1e-4;
      if (parcouru > maximum) return -1;
      depart = [p[0] + v[0] * parcouru, p[1] + v[1] * parcouru, p[2] + v[2] * parcouru];
    }
    return -1;
  };
  // La caméra : un rayon par point de l'image, lancés ensemble (mj_multiRay) depuis la caméra MuJoCo du capteur ; la
  // couleur de la forme touchée, éclairée par le soleil du monde (lumière ambiante et diffuse), le ciel sinon.
  const cameras = new Map();
  const lumiere = (() => {
    if (m.nlight > 0) {
      const l = [-d.light_xdir[0], -d.light_xdir[1], -d.light_xdir[2]];
      const n = Math.hypot(l[0], l[1], l[2]) || 1;
      return [l[0] / n, l[1] / n, l[2] / n];
    }
    return [0.3, 0.2, 0.93];
  });
  const preparerCamera = (c) => {
    let largeur = c.largeur, hauteur = c.hauteur;
    if (largeur * hauteur * 3 > OCTETS_IMAGE) {
      const k = Math.sqrt(OCTETS_IMAGE / (largeur * hauteur * 3));
      largeur = Math.max(1, Math.floor(largeur * k));
      hauteur = Math.max(1, Math.floor(hauteur * k));
      journal(undefined, 'la caméra « ' + c.nom + ' » est rendue en ' + largeur + ' par ' + hauteur + ' (au plus ' + OCTETS_IMAGE + ' octets par image, la borne du message Image)');
    }
    const n = largeur * hauteur;
    const x = { id: id(objet('mjOBJ_CAMERA'), c.site, 'la caméra'), largeur, hauteur, n, directions: new Float64Array(3 * n),
      geoms: new mj.IntBuffer(n), distances: new mj.DoubleBuffer(n), normales: new mj.DoubleBuffer(3 * n) };
    cameras.set(c, x);
    return x;
  };
  const geomSeul = new mj.IntBuffer(1);
  const normaleSeule = new mj.DoubleBuffer(3);
  const rendreCamera = (c, robot) => {
    const x = cameras.get(c) ?? preparerCamera(c);
    const M = d.cam_xmat.slice(9 * x.id, 9 * x.id + 9);
    const p = [d.cam_xpos[3 * x.id], d.cam_xpos[3 * x.id + 1], d.cam_xpos[3 * x.id + 2]];
    // Les axes de la caméra : x à droite, y en haut ; elle regarde vers -z.
    const droite = [M[0], M[3], M[6]], haut = [M[1], M[4], M[7]], avant = [-M[2], -M[5], -M[8]];
    const ty = Math.tan(m.cam_fovy[x.id] * Math.PI / 360);
    const tx = ty * x.largeur / x.hauteur;
    const v = x.directions;
    for (let j = 0; j < x.hauteur; j++) {
      const b = (1 - (2 * j + 1) / x.hauteur) * ty;
      for (let i = 0; i < x.largeur; i++) {
        const a = ((2 * i + 1) / x.largeur - 1) * tx;
        const k = 3 * (j * x.largeur + i);
        const vx = avant[0] + a * droite[0] + b * haut[0], vy = avant[1] + a * droite[1] + b * haut[1], vz = avant[2] + a * droite[2] + b * haut[2];
        const l = Math.hypot(vx, vy, vz);
        v[k] = vx / l; v[k + 1] = vy / l; v[k + 2] = vz / l;
      }
    }
    mj.mj_multiRay(m, d, p, v, groupes, true, -1, x.geoms, x.distances, x.normales, x.n, 1e6);
    const geoms = x.geoms.GetView(), distances = x.distances.GetView(), normales = x.normales.GetView();
    const L = lumiere();
    const octets = new Array(3 * x.n);
    for (let k = 0; k < x.n; k++) {
      let g = geoms[k], nx = normales[3 * k], ny = normales[3 * k + 1], nz = normales[3 * k + 2];
      // Le robot ne se voit pas lui-même (la caméra est dans son châssis) : le rayon repart derrière la pièce touchée.
      if (g >= 0 && distances[k] >= 0 && robotDuGeom(g) === robot) {
        let parcouru = distances[k] + 1e-4;
        g = -1;
        for (let essai = 0; essai < 8; essai++) {
          const depart = [p[0] + v[3 * k] * parcouru, p[1] + v[3 * k + 1] * parcouru, p[2] + v[3 * k + 2] * parcouru];
          const dist = mj.mj_ray(m, d, depart, [v[3 * k], v[3 * k + 1], v[3 * k + 2]], groupes, true, -1, geomSeul, normaleSeule);
          const h = geomSeul.GetView()[0];
          if (dist < 0 || h < 0) break;
          if (robotDuGeom(h) !== robot) { g = h; const nn = normaleSeule.GetView(); nx = nn[0]; ny = nn[1]; nz = nn[2]; break; }
          parcouru += dist + 1e-4;
        }
      }
      let r = CIEL[0], vert = CIEL[1], bleu = CIEL[2];
      if (g >= 0 && distances[k] >= 0) {
        const lambert = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]);
        const e = 0.45 + 0.55 * lambert;
        r = m.geom_rgba[4 * g] * e; vert = m.geom_rgba[4 * g + 1] * e; bleu = m.geom_rgba[4 * g + 2] * e;
      }
      octets[3 * k] = Math.min(255, Math.round(r * 255));
      octets[3 * k + 1] = Math.min(255, Math.round(vert * 255));
      octets[3 * k + 2] = Math.min(255, Math.round(bleu * 255));
    }
    publier(c.sujet, 'hauteur ' + x.hauteur + ', largeur ' + x.largeur + ', codage "rgb8", poids_fort 0, pas ' + 3 * x.largeur + ', donnees [' + octets.join('; ') + ']');
  };
  const lireCapteurs = (t) => {
    for (const { c, robot, periode } of capteurs) {
      if (periode <= 0 || t === 0 || t % periode !== 0) continue;
      const corps = robots[robot].corps;
      const R = d.xmat.slice(9 * corps, 9 * corps + 9);
      const champs = [];
      const champ = (nom, x) => champs.push(nom + ' ' + nombreFr(x));
      if (c.genre === 'laser' || c.genre === 'distance') {
        const s = id(SITE, c.site, 'le capteur');
        const p = [d.site_xpos[3 * s], d.site_xpos[3 * s + 1], d.site_xpos[3 * s + 2]];
        const n = c.genre === 'laser' ? c.rayons : 1;
        const debut = c.genre === 'laser' ? -Math.PI : 0;
        const pas = c.genre === 'laser' ? 2 * Math.PI / n : 0;
        if (c.genre === 'laser') { champ('angle_min', debut); champ('angle_max', debut + pas * (n - 1)); champ('pas', pas); }
        else { champ('rayonnement', 1); champ('champ_de_vue', 0.05); champ('minimum', c.minimum); champ('maximum', c.maximum); }
        const distances = [];
        let devant = -1;
        for (let k = 0; k < n; k++) {
          const a = debut + pas * k;
          const l = [Math.cos(a), Math.sin(a), 0];
          const v = [0, 1, 2].map((r) => R[3 * r] * l[0] + R[3 * r + 1] * l[1] + R[3 * r + 2] * l[2]);
          let dist = rayon(p, v, robot, c.maximum);
          // Hors de portée, ou sans écho : 0, une mesure manquée.
          if (dist < c.minimum || dist > c.maximum) dist = 0;
          if (c.genre === 'distance') { champ('distance', dist); devant = dist; break; }
          if (k === n / 2 || (n % 2 === 1 && k === (n - 1) / 2)) devant = dist;
          distances.push(nombreFr(dist, 4));
        }
        const texte = c.genre === 'laser' ? champs.join(', ') + ', distances [' + distances.join('; ') + ']' : champs.join(', ');
        publier(c.sujet, texte);
        journal(undefined, devant > 0 ? c.sujet + ' : distance devant ' + nombreFr(devant, 2) + ' m' : c.sujet + ' : rien devant');
      } else if (c.genre === 'centrale') {
        const acc = m.sensor_adr[id(CAPTEUR, c.site + '/accelerometre', 'le capteur')];
        const gyr = m.sensor_adr[id(CAPTEUR, c.site + '/gyroscope', 'le capteur')];
        const q = d.xquat;
        const w = q[4 * corps], x = q[4 * corps + 1], y = q[4 * corps + 2], z = q[4 * corps + 3];
        const roulis = Math.atan2(2 * (w * x + y * z), 1 - 2 * (x * x + y * y));
        const sin = 2 * (w * y - z * x);
        const tangage = Math.abs(sin) >= 1 ? Math.sign(sin) * Math.PI / 2 : Math.asin(sin);
        ['x', 'y', 'z'].forEach((axe, k) => champ('acceleration.' + axe, d.sensordata[acc + k]));
        ['x', 'y', 'z'].forEach((axe, k) => champ('rotation.' + axe, d.sensordata[gyr + k]));
        champ('roulis', roulis); champ('tangage', tangage); champ('cap', cap(corps));
        publier(c.sujet, champs.join(', '));
      } else if (c.genre === 'camera') {
        // Une image ne se rend que pour un programme qui la reçoit.
        if (programmes.some((p) => !p.fini && p.recus.has(c.sujet))) rendreCamera(c, robot);
      } else if (c.genre === 'articulations') {
        const siennes = articulations.filter((a) => a.robot === robot);
        const noms = siennes.map((a) => '"' + a.nom.split('/').slice(1).join('/') + '"').join('; ');
        const positions = siennes.map((a) => nombreFr(d.qpos[m.jnt_qposadr[a.id]])).join('; ');
        const vitesses = siennes.map((a) => nombreFr(d.qvel[m.jnt_dofadr[a.id]])).join('; ');
        publier(c.sujet, 'noms [' + noms + '], positions [' + positions + '], vitesses [' + vitesses + ']');
      }
    }
  };
  /** Les codeurs (deux fronts par fente) et les contacts, vers les entrées des programmes. */
  const lireEntrees = (premier) => {
    for (const c of codeurs) {
      // La position en demi-fentes ; les fronts tombent entre deux positions de repos (+ 0,5). Le comparateur du codeur
      // a une hystérésis : une roue qui tremble sur une frontière ne fait pas claquer l'entrée.
      const x = d.qpos[c.adresse] * c.fentes / Math.PI + 0.5;
      if (premier) { c.demi = Math.floor(x); continue; }
      const demi = x >= c.demi + 1 + HYSTERESIS ? Math.floor(x - HYSTERESIS) : x < c.demi - HYSTERESIS ? Math.floor(x + HYSTERESIS) : c.demi;
      const ecart = demi - c.demi;
      const pas = ecart > 0 ? 1 : -1;
      for (let k = 0; k !== ecart; k += pas) {
        const h = c.demi + k + pas;
        entree(c.programme, c.entree + ' ' + (((h % 2) + 2) % 2 === 0 ? 'monte' : 'descend'));
      }
      c.demi = demi;
    }
    if (!contacts.length) return;
    const liste = d.contact;
    const touchent = new Set();
    try {
      for (let k = 0; k < d.ncon; k++) {
        const x = liste.get(k);
        for (const c of contacts) {
          if (x.geom1 !== c.geom && x.geom2 !== c.geom) continue;
          if (robotDuGeom(x.geom1 === c.geom ? x.geom2 : x.geom1) !== c.robot) touchent.add(c.geom);
        }
        x.delete?.();
      }
    } finally { liste.delete(); }
    for (const c of contacts) {
      const touche = touchent.has(c.geom);
      if (premier) { c.actif = touche; continue; }
      if (touche === c.actif) continue;
      c.actif = touche;
      // Une entrée tirée vers le haut : le contact la met à bas.
      entree(c.programme, c.entree + ' ' + (touche ? 'descend' : 'monte'));
    }
  };
  const commandes = () => {
    for (const x of moteurs) {
      let u = 0;
      const p = programmes[x.programme];
      if (x.sujet) {
        // Le moteur suit la vitesse demandée : sa part à vide, plus une correction de l'écart.
        u = (x.cible + 20 * (x.cible - d.qvel[x.dof])) / VITESSE_A_VIDE;
      } else if (p && x.modulation) {
        u = p.broches.get(x.modulation) ?? 0;
        if (x.sens && (p.broches.get(x.sens) ?? 0) > 0.5) u = -u;
      }
      d.ctrl[x.actionneur] = Number.isFinite(u) ? Math.max(-1, Math.min(1, u)) : 0;
    }
  };
  const rapport = () => {
    const pose = (b) => {
      const libre = m.body_jntadr[b];
      const dof = m.jnt_dofadr[libre];
      return { x: d.xpos[3 * b], y: d.xpos[3 * b + 1], z: d.xpos[3 * b + 2], vx: d.qvel[dof], vy: d.qvel[dof + 1], vz: d.qvel[dof + 2], cap: cap(b) };
    };
    const etats = {};
    for (const p of programmes) for (const n of p.noeuds) etats[n] = p.etat;
    return {
      temps: maintenant / 1e6,
      robots: Object.fromEntries(robots.map((r) => [r.nom, pose(r.corps)])),
      formes: Object.fromEntries(corpsDesFormes.map((f) => [f.nom, pose(f.corps)])),
      contacts: touches.map((t) => [robots[t.robot].nom, t.objet, t.premier]),
      etats,
      programmes: Object.fromEntries(programmes.map((p) => [p.nom, p.fini ? { arrete: p.code } : {}])),
    };
  };
  const finir = (code) => {
    for (const p of programmes) p.a.arreter?.();
    vfs.delete?.();
    geomTouche.delete?.();
    geomSeul.delete?.();
    normaleSeule.delete?.();
    for (const x of cameras.values()) { x.geoms.delete?.(); x.distances.delete?.(); x.normales.delete?.(); }
    d.delete();
    m.delete();
    return code;
  };
  const maintenantMs = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  try {
    mj.mj_forward(m, d);
    lireEntrees(true);
    await Promise.all(programmes.map(lirePas));
    traiter();
    const pas = Math.round(m.opt.timestep * 1e6);
    let debut = maintenantMs();
    o.pret?.({ mj, m, d, temps: () => maintenant, rapport });
    robots.forEach((_, r) => ecrirePose(r));
    const points = [...(o.points ?? [])];
    while (maintenant < o.pendant && !o.arret?.arrete) {
      lireCapteurs(maintenant);
      for (const p of programmes) {
        if (p.fini) continue;
        p.a.envoyer((p.courant.length ? p.courant.join('\n') + '\n' : '') + 'T ' + (maintenant + pas) + '\n');
        p.courant = [];
      }
      await Promise.all(programmes.map(lirePas));
      traiter();
      for (const p of programmes) {
        // Les publications reçues pendant ce pas sont données au pas suivant.
        p.courant = p.prochain;
        p.prochain = [];
      }
      commandes();
      mj.mj_step(m, d);
      maintenant += pas;
      suivreContacts();
      lireEntrees(false);
      if (maintenant % 1000000 === 0) robots.forEach((_, r) => ecrirePose(r));
      while (points.length && points[0] <= maintenant) { o.rapport?.(rapport()); points.shift(); }
      if (o.vitesse !== 'max' && maintenant % 10000 === 0) {
        const avance = maintenant / 1000 / o.vitesse - (maintenantMs() - debut);
        if (avance > 0) await new Promise((ok) => setTimeout(ok, avance));
        // Une page cachée ne rattrape pas son retard d'un coup.
        else if (avance < -250) debut += -avance;
      }
    }
    if (!o.arret?.arrete) journal(undefined, 'fin de la simulation');
    if (!o.points?.length) o.rapport?.(rapport());
    return finir(0);
  } catch (erreur) {
    (o.erreur ?? console.error)(erreur?.message ?? String(erreur));
    finir(1);
    return 1;
  }
}
`;
