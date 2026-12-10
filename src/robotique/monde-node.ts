/**
 * Le monde simulé dans Node (Zone 5, S2 à S4), avec MuJoCo 4.1.0 en WebAssembly (le paquet officiel
 * `@mujoco/mujoco`, téléchargé une fois et vérifié par son empreinte). C'est le moteur de `humalis lancer … --monde`
 * et des essais : le même sur macOS, Linux et Windows, sans compilateur pour le monde, et déterministe.
 *
 * Il suit pas à pas le même protocole que la version C (monde-simule.ts, gardée pour la fenêtre `--voir`) : à chaque
 * pas (1 ms), les capteurs lus dans l'état du monde partent vers les programmes liés (« E … »), chaque programme
 * tourne jusqu'au temps suivant (« T … ») et rend ses broches, ses publications et son journal ; puis les
 * modulations deviennent les commandes des moteurs et MuJoCo avance d'un pas. Le journal garde le format de la
 * carte simulée.
 */
import { spawn, type ChildProcessByStdio } from 'node:child_process';
import type { Readable, Writable } from 'node:stream';
import { readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import type { PlanDuModele } from './mjcf.js';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Mujoco = any;

/** « 120 ms », « 0,5 ms » : le temps du journal de la carte simulée. */
export function tempsDuJournal(us: number): string {
  if (us % 1000 === 0) return `${us / 1000} ms`;
  return `${(us / 1000).toFixed(3).replace(/0+$/, '').replace('.', ',')} ms`;
}

/** « 0,3 », « -12 », « 0 » : au plus `decimales` chiffres après la virgule, sans zéro de trop. */
export function nombreFr(x: number, decimales = 6): string {
  if (!Number.isFinite(x)) x = 0;
  let t = x.toFixed(decimales);
  if (t.includes('.')) t = t.replace(/0+$/, '').replace(/\.$/, '');
  if (t === '-0') t = '0';
  return t.replace('.', ',');
}

interface Programme {
  nom: string;
  enfant: ChildProcessByStdio<Writable, Readable, null>;
  lignes: string[];
  attente?: () => void;
  ferme: boolean;
  fini: boolean;
  code: number;
  noeuds: string[];
  recus: Set<string>;
  etat: string;
  broches: Map<string, number>;
  courant: string[];
  prochain: string[];
  /** Ce que le programme a rendu pendant ce pas, traité dans l'ordre des programmes. */
  rendu: string[];
}

export interface OptionsMondeNode {
  /** Le module MuJoCo (mujoco.js du paquet officiel). */
  module: string;
  mjcf: string;
  /** Les modèles 3d nommés par le MJCF : leur nom dans le MJCF et le fichier sur cette machine. */
  modeles: { nom: string; source: string }[];
  plan: PlanDuModele;
  /** Les programmes, dans l'ordre : leur nom, leur exécutable (carte simulée), les robots qu'ils commandent. */
  programmes: { nom: string; executable: string; robots: string[] }[];
  pendant: number;
  vitesse: number | 'max';
  scenario?: string;
  rapport?: string;
  points?: number[];
  /** Une ligne du journal. */
  ecrire: (ligne: string) => void;
}

/** L'hystérésis du comparateur d'un codeur, en demi-fentes. */
const HYSTERESIS = 0.1;
const PERIODES: Record<string, number> = { laser: 100000, centrale: 10000, distance: 50000, articulations: 20000, camera: 0 };

/** Joue le monde ; rend le code de sortie (0 : la simulation est allée au bout). */
export async function simulerDansNode(o: OptionsMondeNode): Promise<number> {
  const charger = (await import(pathToFileURL(o.module).href)).default as () => Promise<Mujoco>;
  const mj: Mujoco = await charger();
  const objet = (nom: string) => mj.mjtObj[nom].value as number;
  const [CORPS, ARTICULATION, GEOM, SITE, ACTIONNEUR, CAPTEUR] = ['mjOBJ_BODY', 'mjOBJ_JOINT', 'mjOBJ_GEOM', 'mjOBJ_SITE', 'mjOBJ_ACTUATOR', 'mjOBJ_SENSOR'].map(objet);
  const vfs = new mj.MjVFS();
  for (const m of o.modeles) vfs.addBuffer(m.nom, new Uint8Array(readFileSync(m.source)));
  let m: Mujoco;
  try {
    m = mj.MjModel.from_xml_string(o.mjcf, vfs);
  } catch (erreur) {
    process.stderr.write(`monde : MuJoCo refuse le modèle : ${(erreur as Error).message ?? erreur}\n`);
    return 1;
  }
  const d = new mj.MjData(m);
  const id = (genre: number, nom: string, quoi: string): number => {
    const x = mj.mj_name2id(m, genre, nom) as number;
    if (x < 0) throw new Error(`monde : ${quoi} « ${nom} » manque dans le modèle (défaut de Humalis).`);
    return x;
  };
  const plusieurs = o.programmes.length > 1;
  let maintenant = 0;
  const journal = (qui: string | undefined, texte: string, quand = maintenant) => {
    o.ecrire(qui ? (plusieurs ? `[${tempsDuJournal(quand)}] ${qui} : ${texte}` : `[${tempsDuJournal(quand)}] ${texte}`) : `[${tempsDuJournal(quand)}] monde : ${texte}`);
  };

  // Les tables du plan, avec les numéros MuJoCo.
  const robots = o.plan.robots.map((r) => ({ ...r, corps: id(CORPS, r.corps, 'le robot'), nomCorps: r.corps }));
  const programmeDe = (robot: string) => o.programmes.findIndex((p) => p.robots.includes(robot));
  const moteurs = o.plan.robots.flatMap((r) => r.moteurs.map((x) => ({ ...x, actionneur: id(ACTIONNEUR, x.actionneur, 'le moteur'), programme: programmeDe(r.nom) })));
  const codeurs = o.plan.robots.flatMap((r) => r.codeurs.map((x) => ({ ...x, adresse: m.jnt_qposadr[id(ARTICULATION, x.articulation, 'l\'articulation')] as number, programme: programmeDe(r.nom), demi: 0 })));
  const contacts = o.plan.robots.flatMap((r, ir) => r.contacts.map((x) => ({ ...x, robot: ir, geom: id(GEOM, x.geom, 'le contact'), programme: programmeDe(r.nom), actif: false })));
  const capteurs = o.plan.robots.flatMap((r, ir) => r.capteurs.map((c) => ({ c, robot: ir, periode: PERIODES[c.genre]! })));
  const articulations = o.plan.robots.flatMap((r, ir) => r.articulations.map((a) => ({ robot: ir, nom: a, id: id(ARTICULATION, a, 'l\'articulation') })));
  const formes = new Map(o.plan.formes.map((f) => [f.geom, f.nom]));
  const corpsDesFormes = o.plan.formes.filter((f) => f.corps !== undefined).map((f) => ({ nom: f.nom, corps: id(CORPS, f.corps!, 'la forme') }));
  const robotDuGeom = (g: number): number => {
    const racine = m.body_rootid[m.geom_bodyid[g]];
    return robots.findIndex((r) => r.corps === racine);
  };
  const objetDuGeom = (g: number, robot: number): string | undefined => {
    const r = robotDuGeom(g);
    if (r >= 0) return r === robot ? undefined : robots[r]!.nom;
    const nom = mj.mj_id2name(m, GEOM, g) as string;
    if (!nom || nom === o.plan.sol) return undefined;
    return formes.get(nom) ?? '?';
  };
  const cap = (corps: number) => {
    const q = d.xquat;
    const [w, x, y, z] = [q[4 * corps], q[4 * corps + 1], q[4 * corps + 2], q[4 * corps + 3]];
    return Math.atan2(2 * (w * z + x * y), 1 - 2 * (y * y + z * z));
  };

  // Les programmes liés.
  const programmes: Programme[] = o.programmes.map((p, i) => {
    const args = ['--monde', ...(i === 0 && o.scenario ? [o.scenario] : [])];
    const enfant = spawn(p.executable, args, { stdio: ['pipe', 'pipe', 'inherit'] });
    const prog: Programme = { nom: p.nom, enfant, lignes: [], ferme: false, fini: false, code: 0, noeuds: [], recus: new Set(), etat: 'normal', broches: new Map(), courant: [], prochain: [], rendu: [] };
    let reste = '';
    enfant.stdout.setEncoding('utf8');
    enfant.stdout.on('data', (morceau: string) => {
      const tout = reste + morceau;
      const coupees = tout.split('\n');
      reste = coupees.pop()!;
      prog.lignes.push(...coupees);
      prog.attente?.();
    });
    enfant.stdout.on('end', () => { prog.ferme = true; prog.attente?.(); });
    enfant.on('exit', (code, signal) => { prog.code = code ?? 128; if (signal) prog.code = 128; prog.attente?.(); });
    enfant.stdin.on('error', () => {});
    return prog;
  });
  const enAttente = (p: Programme) => new Promise<void>((ok) => { p.attente = () => { p.attente = undefined; ok(); }; });
  /** Ce que le programme rend jusqu'à la fin de son pas (« F »), gardé pour être traité dans l'ordre. */
  const lirePas = async (p: Programme) => {
    if (p.fini) return;
    for (;;) {
      while (p.lignes.length) {
        const ligne = p.lignes.shift()!.replace(/\r$/, '');
        if (ligne === 'F') return;
        p.rendu.push(ligne);
      }
      if (p.ferme) {
        if (p.enfant.exitCode === null && p.enfant.signalCode === null) await new Promise((ok) => p.enfant.once('exit', ok));
        p.fini = true;
        p.code = p.enfant.exitCode ?? 128;
        p.rendu.push('\u0000fin');
        return;
      }
      await enAttente(p);
    }
  };
  /** Traite ce que les programmes ont rendu pendant ce pas, dans leur ordre : journal, broches, publications. */
  const traiter = () => {
    for (const p of programmes) {
      for (const ligne of p.rendu) {
        if (ligne === '\u0000fin') {
          journal(p.nom, `le programme s'est arrêté (code ${p.code}) ; ses moteurs n'ont plus de commande`);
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
          for (const autre of programmes) if (autre !== p && !autre.fini && autre.recus.has(sujet)) autre.prochain.push(`E ${reste}`);
        } else if (genre === 'X') p.etat = reste;
        else if (genre === 'N') p.noeuds.push(reste);
        else if (genre === 'R') p.recus.add(reste);
      }
      p.rendu = [];
    }
  };
  const entree = (programme: number, texte: string) => {
    const p = programmes[programme];
    if (p && !p.fini) p.courant.push(`E ${texte}`);
  };
  const publier = (sujet: string, champs: string) => {
    for (const p of programmes) if (!p.fini && p.recus.has(sujet)) p.courant.push(`E ${sujet} recoit ${champs}`);
  };

  // Les contacts des robots avec les formes nommées et les autres robots.
  const touches: { robot: number; objet: string; premier: number; actif: boolean; vu: boolean }[] = [];
  const suivreContacts = () => {
    for (const t of touches) t.vu = false;
    const liste = d.contact;
    try {
      for (let k = 0; k < d.ncon; k++) {
        const c = liste.get(k);
        const geoms = [c.geom1, c.geom2];
        for (let cote = 0; cote < 2; cote++) {
          const r = robotDuGeom(geoms[cote]!);
          if (r < 0) continue;
          const objetTouche = objetDuGeom(geoms[1 - cote]!, r);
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
      journal(undefined, t.actif ? `${robots[t.robot]!.nom} touche « ${t.objet} »` : `${robots[t.robot]!.nom} ne touche plus « ${t.objet} »`);
    }
  };
  const ecrirePose = (r: number) => {
    const b = robots[r]!.corps;
    journal(undefined, `${robots[r]!.nom} : x ${nombreFr(d.xpos[3 * b], 3)} m, y ${nombreFr(d.xpos[3 * b + 1], 3)} m, cap ${nombreFr(cap(b) * 180 / Math.PI, 1)}°`);
  };
  const groupes = [1, 1, 1, 1, 1, 1];
  const geomTouche = new mj.IntBuffer(1);
  const rayon = (p: number[], v: number[], robot: number, maximum: number): number => {
    let depart = p.slice();
    let parcouru = 0;
    for (let essai = 0; essai < 8; essai++) {
      const dist = mj.mj_ray(m, d, depart, v, groupes, true, -1, geomTouche, null) as number;
      const g = geomTouche.GetView()[0] as number;
      if (dist < 0 || g < 0) return -1;
      if (robotDuGeom(g) !== robot) return parcouru + dist;
      parcouru += dist + 1e-4;
      if (parcouru > maximum) return -1;
      depart = [p[0]! + v[0]! * parcouru, p[1]! + v[1]! * parcouru, p[2]! + v[2]! * parcouru];
    }
    return -1;
  };
  const lireCapteurs = (t: number) => {
    for (const { c, robot, periode } of capteurs) {
      if (periode <= 0 || t === 0 || t % periode !== 0) continue;
      const corps = robots[robot]!.corps;
      const R = d.xmat.slice(9 * corps, 9 * corps + 9) as Float64Array;
      const champs: string[] = [];
      const champ = (nom: string, x: number) => champs.push(`${nom} ${nombreFr(x)}`);
      if (c.genre === 'laser' || c.genre === 'distance') {
        const s = id(SITE, c.site!, 'le capteur');
        const p = [d.site_xpos[3 * s], d.site_xpos[3 * s + 1], d.site_xpos[3 * s + 2]] as number[];
        const n = c.genre === 'laser' ? c.rayons : 1;
        const debut = c.genre === 'laser' ? -Math.PI : 0;
        const pas = c.genre === 'laser' ? 2 * Math.PI / n : 0;
        if (c.genre === 'laser') { champ('angle_min', debut); champ('angle_max', debut + pas * (n - 1)); champ('pas', pas); }
        else { champ('rayonnement', 1); champ('champ_de_vue', 0.05); champ('minimum', c.minimum); champ('maximum', c.maximum); }
        const distances: string[] = [];
        let devant = -1;
        for (let k = 0; k < n; k++) {
          const a = debut + pas * k;
          const l = [Math.cos(a), Math.sin(a), 0];
          const v = [0, 1, 2].map((r) => R[3 * r]! * l[0]! + R[3 * r + 1]! * l[1]! + R[3 * r + 2]! * l[2]!);
          let dist = rayon(p, v, robot, c.maximum);
          // Hors de portée, ou sans écho : 0, une mesure manquée.
          if (dist < c.minimum || dist > c.maximum) dist = 0;
          if (c.genre === 'distance') { champ('distance', dist); devant = dist; break; }
          if (k === n / 2 || (n % 2 === 1 && k === (n - 1) / 2)) devant = dist;
          distances.push(nombreFr(dist, 4));
        }
        const texte = c.genre === 'laser' ? `${champs.join(', ')}, distances [${distances.join('; ')}]` : champs.join(', ');
        publier(c.sujet, texte);
        journal(undefined, devant > 0 ? `${c.sujet} : distance devant ${nombreFr(devant, 2)} m` : `${c.sujet} : rien devant`);
      } else if (c.genre === 'centrale') {
        const acc = m.sensor_adr[id(CAPTEUR, `${c.site}/accelerometre`, 'le capteur')] as number;
        const gyr = m.sensor_adr[id(CAPTEUR, `${c.site}/gyroscope`, 'le capteur')] as number;
        const q = d.xquat;
        const [w, x, y, z] = [q[4 * corps], q[4 * corps + 1], q[4 * corps + 2], q[4 * corps + 3]];
        const roulis = Math.atan2(2 * (w * x + y * z), 1 - 2 * (x * x + y * y));
        const sin = 2 * (w * y - z * x);
        const tangage = Math.abs(sin) >= 1 ? Math.sign(sin) * Math.PI / 2 : Math.asin(sin);
        ['x', 'y', 'z'].forEach((axe, k) => champ(`acceleration.${axe}`, d.sensordata[acc + k]));
        ['x', 'y', 'z'].forEach((axe, k) => champ(`rotation.${axe}`, d.sensordata[gyr + k]));
        champ('roulis', roulis); champ('tangage', tangage); champ('cap', cap(corps));
        publier(c.sujet, champs.join(', '));
      } else if (c.genre === 'articulations') {
        const siennes = articulations.filter((a) => a.robot === robot);
        const noms = siennes.map((a) => `"${a.nom.split('/').slice(1).join('/')}"`).join('; ');
        const positions = siennes.map((a) => nombreFr(d.qpos[m.jnt_qposadr[a.id]])).join('; ');
        const vitesses = siennes.map((a) => nombreFr(d.qvel[m.jnt_dofadr[a.id]])).join('; ');
        publier(c.sujet, `noms [${noms}], positions [${positions}], vitesses [${vitesses}]`);
      }
    }
  };
  /** Les codeurs (deux fronts par fente) et les contacts, vers les entrées des programmes. */
  const lireEntrees = (premier: boolean) => {
    for (const c of codeurs) {
      // La position en demi-fentes ; les fronts tombent entre deux positions de repos (+ 0,5). Le comparateur du codeur
      // a une hystérésis (un dixième de demi-fente) : une roue qui tremble sur une frontière ne fait pas claquer
      // l'entrée.
      const x = d.qpos[c.adresse] * c.fentes / Math.PI + 0.5;
      if (premier) { c.demi = Math.floor(x); continue; }
      const demi = x >= c.demi + 1 + HYSTERESIS ? Math.floor(x - HYSTERESIS) : x < c.demi - HYSTERESIS ? Math.floor(x + HYSTERESIS) : c.demi;
      const ecart = demi - c.demi;
      const pas = ecart > 0 ? 1 : -1;
      for (let k = 0; k !== ecart; k += pas) {
        const h = c.demi + k + pas;
        entree(c.programme, `${c.entree} ${((h % 2) + 2) % 2 === 0 ? 'monte' : 'descend'}`);
      }
      c.demi = demi;
    }
    if (!contacts.length) return;
    const liste = d.contact;
    const touchent = new Set<number>();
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
      entree(c.programme, `${c.entree} ${touche ? 'descend' : 'monte'}`);
    }
  };
  const commandes = () => {
    for (const x of moteurs) {
      let u = 0;
      const p = programmes[x.programme];
      if (p && x.modulation) {
        u = p.broches.get(x.modulation) ?? 0;
        if (x.sens && (p.broches.get(x.sens) ?? 0) > 0.5) u = -u;
      }
      d.ctrl[x.actionneur] = Math.max(-1, Math.min(1, u));
    }
  };
  const ecrireRapport = () => {
    if (!o.rapport) return;
    const pose = (b: number) => {
      const libre = m.body_jntadr[b];
      const dof = m.jnt_dofadr[libre];
      return { x: d.xpos[3 * b], y: d.xpos[3 * b + 1], z: d.xpos[3 * b + 2], vx: d.qvel[dof], vy: d.qvel[dof + 1], vz: d.qvel[dof + 2], cap: cap(b) };
    };
    const etats: Record<string, string> = {};
    for (const p of programmes) for (const n of p.noeuds) etats[n] = p.etat;
    const rapport = {
      temps: maintenant / 1e6,
      robots: Object.fromEntries(robots.map((r) => [r.nom, pose(r.corps)])),
      formes: Object.fromEntries(corpsDesFormes.map((f) => [f.nom, pose(f.corps)])),
      contacts: touches.map((t) => [robots[t.robot]!.nom, t.objet, t.premier]),
      etats,
      programmes: Object.fromEntries(programmes.map((p) => [p.nom, p.fini ? { arrete: p.code } : {}])),
    };
    appendFileSync(o.rapport, JSON.stringify(rapport) + '\n');
  };

  if (o.rapport) writeFileSync(o.rapport, '');
  const finir = (code: number) => {
    for (const p of programmes) if (!p.fini) { p.enfant.stdin.end('Q\n'); }
    vfs.delete?.();
    geomTouche.delete?.();
    d.delete();
    m.delete();
    return code;
  };
  try {
    mj.mj_forward(m, d);
    lireEntrees(true);
    await Promise.all(programmes.map(lirePas));
    traiter();
    for (const { c } of capteurs) if (c.genre === 'camera') journal(undefined, `la caméra « ${c.nom} » n'est pas encore rendue : rien n'est publié sur ${c.sujet} (l'image simulée arrive avec la vision)`);
    const pas = Math.round(m.opt.timestep * 1e6);
    const debut = performance.now();
    robots.forEach((_, r) => ecrirePose(r));
    const points = [...(o.points ?? [])];
    while (maintenant < o.pendant) {
      lireCapteurs(maintenant);
      for (const p of programmes) {
        if (p.fini) continue;
        p.enfant.stdin.write(`${p.courant.length ? `${p.courant.join('\n')}\n` : ''}T ${maintenant + pas}\n`);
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
      while (points.length && points[0]! <= maintenant) { ecrireRapport(); points.shift(); }
      if (o.vitesse !== 'max' && maintenant % 10000 === 0) {
        const avance = maintenant / 1000 / o.vitesse - (performance.now() - debut);
        if (avance > 0) await new Promise((ok) => setTimeout(ok, avance));
      }
    }
    journal(undefined, 'fin de la simulation');
    if (!o.points?.length) ecrireRapport();
    return finir(0);
  } catch (erreur) {
    process.stderr.write(`${(erreur as Error).message}\n`);
    finir(1);
    return 1;
  }
}
