/**
 * Les portes de sortie de la Zone 5 (S1) : un robot décrit en URDF ou en MJCF, un monde en SDF ou en MJCF, se
 * chargent tels quels (« robot "bras" depuis "bras.urdf" », « monde "entrepot" depuis "entrepot.sdf" »).
 *
 * Chaque fichier est lu par le lecteur XML strict (sans DOCTYPE ni entité), puis traduit en un arbre de corps MuJoCo.
 * Seule une partie sûre de chaque format est permise : formes simples et modèles OBJ ou STL par chemin relatif,
 * articulations à charnière, glissière ou fixes, masses et inerties. Le reste (inclusions, greffons, adresses
 * package:// ou http://, articulations flottantes) est refusé avec la ligne du fichier. Chaque pièce qui bouge a sa
 * masse (décision 5 : pas de densité par défaut).
 */
import { lireXml, enfant, enfants, ErreurXml, type ElementXml } from './xml.js';

/** Un corps MuJoCo, avec ce que Humalis y ajoute (les sites des capteurs, les contacts). */
export interface CorpsMjcf {
  nom: string;
  pos: [number, number, number];
  quat: [number, number, number, number];
  /** L'articulation qui relie ce corps à son parent (absente : fixé). */
  articulation?: { nom: string; genre: 'hinge' | 'slide' | 'ball' | 'free'; axe: [number, number, number]; borne?: [number, number]; amortissement?: number };
  /** `<inertial … />` déjà écrit, ou rien. */
  inertie?: string;
  /** Les géométries, déjà écrites (avec leur nom). */
  geoms: string[];
  /** Les boîtes de collision, pour un contact sur une face (taille entière, place dans le corps). */
  boites: { taille: [number, number, number]; pos: [number, number, number] }[];
  /** Le point le plus bas des géométries, dans le repère du corps (approché, sans la rotation des géométries). */
  bas?: number;
  enfants: CorpsMjcf[];
  ajouts: string[];
}

export interface Importe {
  racine: CorpsMjcf;
  /** Les modèles 3d nommés : nom MuJoCo du maillage, fichier relatif au fichier importé. */
  maillages: { nom: string; fichier: string; echelle?: string }[];
}

export interface MondeImporte {
  /** Les géométries fixes et les corps libres du monde, déjà écrits. */
  lignes: string[];
  maillages: { nom: string; fichier: string; echelle?: string }[];
  /** Les formes nommées (le nom du modèle), avec leurs géométries et leur corps quand elles bougent. */
  formes: { nom: string; geom: string; corps?: string }[];
  sol?: string;
}

const echapper = (texte: string): string => texte.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const n = (x: number): string => (Math.abs(x) < 1e-12 ? '0' : String(Number(x.toPrecision(10))));
const nommer = (robot: string, nom: string) => `${robot}/${nom.replace(/\s+/g, '_')}`;

/** Un chemin de modèle sûr : relatif, sans « .. », sans adresse, OBJ ou STL. */
function cheminDeModele(chemin: string, fichier: string, ligne: number): string {
  if (/^[a-z][a-z0-9+.-]*:/i.test(chemin) || chemin.startsWith('/') || chemin.startsWith('\\') || chemin.split(/[\\/]/).includes('..') || /[\u0000-\u001f\u007f]/.test(chemin)) {
    throw new ErreurXml(`${fichier}, ligne ${ligne} : le modèle « ${chemin} » doit être un chemin relatif, dans le dossier du fichier (ni package://, ni adresse, ni chemin absolu, ni « .. »).`);
  }
  if (!/\.(obj|stl)$/i.test(chemin)) throw new ErreurXml(`${fichier}, ligne ${ligne} : le modèle « ${chemin} » n'est pas un fichier OBJ ou STL (le simulateur lit ces formats).`);
  return chemin;
}

const nombres = (texte: string | undefined, compte: number, fichier: string, ligne: number, quoi: string, defaut?: number[]): number[] => {
  if (texte === undefined) {
    if (defaut) return defaut;
    throw new ErreurXml(`${fichier}, ligne ${ligne} : il manque ${quoi}.`);
  }
  const valeurs = texte.trim().split(/\s+/).map(Number);
  if (valeurs.length !== compte || valeurs.some((v) => !Number.isFinite(v) || Math.abs(v) > 1e6)) throw new ErreurXml(`${fichier}, ligne ${ligne} : ${quoi} a ${compte} nombres (« ${texte} »).`);
  return valeurs;
};

const nombreBorne = (texte: string | undefined, fichier: string, ligne: number, quoi: string, defaut?: number): number => {
  if (texte === undefined) {
    if (defaut !== undefined) return defaut;
    throw new ErreurXml(`${fichier}, ligne ${ligne} : il manque ${quoi}.`);
  }
  const v = Number(texte);
  if (!texte.trim() || !Number.isFinite(v) || Math.abs(v) > 1e6) throw new ErreurXml(`${fichier}, ligne ${ligne} : ${quoi} est un nombre fini et borné (« ${texte} »).`);
  return v;
};

/** Une borne d'articulation : « lower="-1e16" upper="1e16" » (l'usage pour « sans limite ») ne borne rien. */
const bornesArticulation = (limite: ElementXml, fichier: string): [number, number] | undefined => {
  const lire = (cle: 'lower' | 'upper', quoi: string): number => {
    const texte = limite.attributs[cle];
    const v = Number(texte ?? 0);
    if (texte !== undefined && (!texte.trim() || !Number.isFinite(v))) throw new ErreurXml(`${fichier}, ligne ${limite.ligne} : ${quoi} est un nombre fini (« ${texte} »).`);
    return Math.max(-1e6, Math.min(1e6, v));
  };
  const [bas, haut] = [lire('lower', 'la borne basse (lower)'), lire('upper', 'la borne haute (upper)')];
  return bas === -1e6 && haut === 1e6 ? undefined : [bas, haut];
};

const suiteNombres = (texte: string, fichier: string, ligne: number, quoi: string): string => {
  const parts = texte.trim().split(/\s+/);
  // 1e10 est la plus grande valeur que MuJoCo accepte (mjMAXVAL) : une raideur ou une course s'écrit parfois au-delà de 1e6.
  if (!texte.trim() || parts.some((p) => !Number.isFinite(Number(p)) || Math.abs(Number(p)) > 1e10)) {
    throw new ErreurXml(`${fichier}, ligne ${ligne} : ${quoi} contient des nombres non finis ou hors bornes (« ${texte} »).`);
  }
  return parts.map((p) => n(Number(p))).join(' ');
};

/** roulis, tangage, lacet (axes fixes X, Y, Z, comme URDF et SDF) en quaternion (w, x, y, z). */
export function quaternionRpy(r: number, p: number, y: number): [number, number, number, number] {
  const [cr, sr, cp, sp, cy, sy] = [Math.cos(r / 2), Math.sin(r / 2), Math.cos(p / 2), Math.sin(p / 2), Math.cos(y / 2), Math.sin(y / 2)];
  return [cr * cp * cy + sr * sp * sy, sr * cp * cy - cr * sp * sy, cr * sp * cy + sr * cp * sy, cr * cp * sy - sr * sp * cy];
}

/** La dernière ligne de la matrice de rotation d'un quaternion (w, x, y, z) : ce que chaque axe local donne en hauteur. */
const ligneZ = ([w, x, y, z]: number[]): [number, number, number] => [2 * (x! * z! - w! * y!), 2 * (y! * z! + w! * x!), 1 - 2 * (x! * x! + y! * y!)];

/** Une géométrie URDF ou SDF : son écriture MJCF, sa boîte s'il en est une, et son demi-encombrement vertical. */
function geometrie(type: string, attributs: Record<string, number[]>, nom: string, pos: number[], quat: number[], suite: string): { mjcf: string; boite?: [number, number, number]; demi: number } {
  const lieu = `pos="${pos.map(n).join(' ')}" quat="${quat.map(n).join(' ')}"`;
  const rz = ligneZ(quat);
  if (type === 'box') {
    const [x, y, z] = attributs.taille!;
    return { mjcf: `<geom name="${echapper(nom)}" type="box" size="${n(x! / 2)} ${n(y! / 2)} ${n(z! / 2)}" ${lieu}${suite}/>`, boite: [x!, y!, z!], demi: (Math.abs(rz[0]) * x! + Math.abs(rz[1]) * y! + Math.abs(rz[2]) * z!) / 2 };
  }
  if (type === 'cylinder') {
    const [r, l] = attributs.cylindre!;
    return { mjcf: `<geom name="${echapper(nom)}" type="cylinder" size="${n(r!)} ${n(l! / 2)}" ${lieu}${suite}/>`, demi: Math.abs(rz[2]) * l! / 2 + r! * Math.sqrt(Math.max(0, 1 - rz[2] * rz[2])) };
  }
  if (type === 'sphere') {
    const [r] = attributs.sphere!;
    return { mjcf: `<geom name="${echapper(nom)}" type="sphere" size="${n(r!)}" ${lieu}${suite}/>`, demi: r! };
  }
  return { mjcf: `<geom name="${echapper(nom)}" type="mesh" mesh="${echapper(nom)}" ${lieu}${suite}/>`, demi: 0 };
}

/* ─── URDF ────────────────────────────────────────────────────────────── */

/** Un robot URDF en arbre de corps MuJoCo ; `robot` préfixe chaque nom (« bras/epaule »). */
export function importerUrdf(source: string, fichier: string, robot: string): Importe {
  const doc = lireXml(source, fichier);
  if (doc.nom !== 'robot') throw new ErreurXml(`${fichier}, ligne ${doc.ligne} : un fichier URDF commence par <robot>.`);
  const liens = new Map(enfants(doc, 'link').map((l) => [l.attributs.name ?? '', l]));
  if (liens.size === 0) throw new ErreurXml(`${fichier}, ligne ${doc.ligne} : le robot n'a aucun lien (<link>).`);
  for (const autre of doc.enfants) if (!['link', 'joint', 'material', 'gazebo', 'transmission'].includes(autre.nom)) {
    throw new ErreurXml(`${fichier}, ligne ${autre.ligne} : <${autre.nom}> n'est pas lu (seulement <link>, <joint>, <material> ; <gazebo> et <transmission> sont ignorés).`);
  }
  const articulations = enfants(doc, 'joint');
  const parents = new Map<string, ElementXml>();
  for (const j of articulations) {
    const enfantLien = enfant(j, 'child')?.attributs.link;
    if (!enfantLien || !liens.has(enfantLien) || !liens.has(enfant(j, 'parent')?.attributs.link ?? '')) throw new ErreurXml(`${fichier}, ligne ${j.ligne} : l'articulation « ${j.attributs.name} » relie des liens inconnus.`);
    if (parents.has(enfantLien)) throw new ErreurXml(`${fichier}, ligne ${j.ligne} : le lien « ${enfantLien} » a deux parents.`);
    parents.set(enfantLien, j);
  }
  const racines = [...liens.keys()].filter((l) => !parents.has(l));
  if (racines.length !== 1) throw new ErreurXml(`${fichier}, ligne ${doc.ligne} : un robot URDF a un seul lien racine (ici : ${racines.join(', ') || 'aucun'}).`);
  const maillages: Importe['maillages'] = [];
  const corps = (nomLien: string, joint?: ElementXml, profondeur = 0): CorpsMjcf => {
    if (profondeur > 64) throw new ErreurXml(`${fichier} : plus de 64 liens à la suite.`);
    const lien = liens.get(nomLien)!;
    const nom = nommer(robot, nomLien);
    const origine = joint ? enfant(joint, 'origin') : undefined;
    const pos = nombres(origine?.attributs.xyz, 3, fichier, origine?.ligne ?? lien.ligne, 'la place (xyz)', [0, 0, 0]) as [number, number, number];
    const [r, p, y] = nombres(origine?.attributs.rpy, 3, fichier, origine?.ligne ?? lien.ligne, 'l\'orientation (rpy)', [0, 0, 0]);
    const c: CorpsMjcf = { nom, pos, quat: quaternionRpy(r!, p!, y!), geoms: [], boites: [], enfants: [], ajouts: [] };
    if (joint) {
      const genre = joint.attributs.type;
      if (genre === 'revolute' || genre === 'continuous' || genre === 'prismatic') {
        const axe = nombres(enfant(joint, 'axis')?.attributs.xyz, 3, fichier, joint.ligne, 'l\'axe', [1, 0, 0]) as [number, number, number];
        const limite = enfant(joint, 'limit');
        const borne = genre !== 'continuous' && limite ? bornesArticulation(limite, fichier) : undefined;
        const dyn = enfant(joint, 'dynamics');
        const amortissement = nombreBorne(dyn?.attributs.damping, fichier, dyn?.ligne ?? joint.ligne, 'l\'amortissement', 0);
        c.articulation = { nom: nommer(robot, joint.attributs.name ?? nomLien), genre: genre === 'prismatic' ? 'slide' : 'hinge', axe, ...(borne && borne[1] > borne[0] ? { borne } : {}), ...(amortissement > 0 ? { amortissement } : {}) };
      } else if (genre !== 'fixed') {
        throw new ErreurXml(`${fichier}, ligne ${joint.ligne} : l'articulation « ${joint.attributs.name} » est ${genre} : seules revolute, continuous, prismatic et fixed sont lues.`);
      }
    }
    const inertiel = enfant(lien, 'inertial');
    const masse = inertiel ? nombreBorne(enfant(inertiel, 'mass')?.attributs.value, fichier, inertiel.ligne, 'la masse') : NaN;
    if (inertiel) {
      if (!(masse > 0)) throw new ErreurXml(`${fichier}, ligne ${inertiel.ligne} : la masse du lien « ${nomLien} » est un nombre plus grand que zéro.`);
      const o = enfant(inertiel, 'origin');
      const op = nombres(o?.attributs.xyz, 3, fichier, o?.ligne ?? inertiel.ligne, 'la place du centre de masse', [0, 0, 0]);
      const [or, opp, oy] = nombres(o?.attributs.rpy, 3, fichier, o?.ligne ?? inertiel.ligne, 'l\'orientation de l\'inertie', [0, 0, 0]);
      const inertieEl = enfant(inertiel, 'inertia');
      const i = inertieEl?.attributs ?? {};
      const valeurs = ['ixx', 'iyy', 'izz', 'ixy', 'ixz', 'iyz'].map((k) => nombreBorne(i[k], fichier, inertieEl?.ligne ?? inertiel.ligne, `l'inertie (${k})`, 0));
      const diagonale = valeurs.slice(0, 3).every((v) => v > 0) ? valeurs : [masse * 1e-4, masse * 1e-4, masse * 1e-4, 0, 0, 0];
      c.inertie = `<inertial pos="${op.map(n).join(' ')}" quat="${quaternionRpy(or!, opp!, oy!).map(n).join(' ')}" mass="${n(masse)}" fullinertia="${diagonale.map(n).join(' ')}"/>`;
    }
    const collisions = enfants(lien, 'collision');
    let bas = Infinity;
    collisions.forEach((col, k) => {
      const g = enfant(col, 'geometry');
      const forme = g?.enfants[0];
      if (!forme) throw new ErreurXml(`${fichier}, ligne ${col.ligne} : la collision n'a pas de forme.`);
      const o = enfant(col, 'origin');
      const gp = nombres(o?.attributs.xyz, 3, fichier, o?.ligne ?? col.ligne, 'la place', [0, 0, 0]);
      const [gr, gpp, gy] = nombres(o?.attributs.rpy, 3, fichier, o?.ligne ?? col.ligne, 'l\'orientation', [0, 0, 0]);
      const nomGeom = k === 0 ? nom : `${nom}-${k + 1}`;
      const suite = inertiel ? ' mass="0" group="1"' : ' group="1"';
      let lu;
      if (forme.nom === 'box') {
        const t = nombres(forme.attributs.size, 3, fichier, forme.ligne, 'la taille de la boîte');
        if (t.some((v) => !(v > 0))) throw new ErreurXml(`${fichier}, ligne ${forme.ligne} : la boîte doit avoir des tailles positives.`);
        lu = geometrie('box', { taille: t }, nomGeom, gp, quaternionRpy(gr!, gpp!, gy!), suite);
      } else if (forme.nom === 'cylinder') {
        const r = nombreBorne(forme.attributs.radius, fichier, forme.ligne, 'le rayon du cylindre');
        const l = nombreBorne(forme.attributs.length, fichier, forme.ligne, 'la longueur du cylindre');
        if (!(r > 0 && l > 0)) throw new ErreurXml(`${fichier}, ligne ${forme.ligne} : le cylindre doit avoir un rayon et une longueur positifs.`);
        lu = geometrie('cylinder', { cylindre: [r, l] }, nomGeom, gp, quaternionRpy(gr!, gpp!, gy!), suite);
      } else if (forme.nom === 'sphere') {
        const r = nombreBorne(forme.attributs.radius, fichier, forme.ligne, 'le rayon de la sphère');
        if (!(r > 0)) throw new ErreurXml(`${fichier}, ligne ${forme.ligne} : la sphère doit avoir un rayon positif.`);
        lu = geometrie('sphere', { sphere: [r] }, nomGeom, gp, quaternionRpy(gr!, gpp!, gy!), suite);
      } else if (forme.nom === 'mesh') {
        const chemin = cheminDeModele(forme.attributs.filename ?? '', fichier, forme.ligne);
        maillages.push({ nom: nomGeom, fichier: chemin, ...(forme.attributs.scale ? { echelle: nombres(forme.attributs.scale, 3, fichier, forme.ligne, 'l\'échelle').map(n).join(' ') } : {}) });
        lu = geometrie('mesh', {}, nomGeom, gp, quaternionRpy(gr!, gpp!, gy!), suite);
      } else throw new ErreurXml(`${fichier}, ligne ${forme.ligne} : la forme <${forme.nom}> n'est pas lue (box, cylinder, sphere, mesh).`);
      if (!Number.isFinite(lu.demi)) throw new ErreurXml(`${fichier}, ligne ${forme.ligne} : la forme a des tailles qui ne sont pas des nombres.`);
      c.geoms.push(lu.mjcf);
      if (lu.boite) c.boites.push({ taille: lu.boite, pos: gp as [number, number, number] });
      bas = Math.min(bas, gp[2]! - lu.demi);
    });
    if (Number.isFinite(bas)) c.bas = bas;
    if (!inertiel && (c.articulation || collisions.length > 0)) {
      throw new ErreurXml(`${fichier}, ligne ${lien.ligne} : le lien « ${nomLien} » n'a pas de masse (<inertial><mass value="…"/></inertial>) : le simulateur en a besoin pour le faire bouger.`);
    }
    for (const j of articulations) if (j.attributs && enfant(j, 'parent')?.attributs.link === nomLien) c.enfants.push(corps(enfant(j, 'child')!.attributs.link!, j, profondeur + 1));
    return c;
  };
  return { racine: corps(racines[0]!), maillages };
}

/* ─── MJCF ────────────────────────────────────────────────────────────── */

const PERMIS_MJCF = new Set(['body', 'geom', 'joint', 'freejoint', 'site', 'inertial', 'camera', 'light']);
const ATTRIBUTS_REFUSES = ['class', 'childclass', 'material', 'hfield', 'plugin', 'user'];
const ATTRIBUTS_NOMBRES_MJCF = new Set([
  'pos', 'quat', 'axisangle', 'xyaxes', 'zaxis', 'euler', 'size', 'fromto', 'mass', 'diaginertia',
  'fullinertia', 'range', 'damping', 'stiffness', 'armature', 'friction', 'solref', 'solimp',
  'fovy', 'ipd', 'dir', 'diffuse', 'ambient', 'specular', 'cutoff', 'exponent', 'density', 'rgba', 'axis', 'ref', 'springref',
]);

/** Un élément MJCF recopié (sans classe ni greffon), ses noms préfixés et ses nombres bornés. */
function recopier(e: ElementXml, prefixe: (nom: string) => string, fichier: string, maillages: Importe['maillages'], meshes: Map<string, { fichier: string; echelle?: string }>): string {
  if (!PERMIS_MJCF.has(e.nom)) throw new ErreurXml(`${fichier}, ligne ${e.ligne} : <${e.nom}> n'est pas lu dans un robot ou un monde importé (seulement body, geom, joint, site, inertial, camera, light).`);
  const attributs = Object.entries(e.attributs).filter(([k]) => !ATTRIBUTS_REFUSES.includes(k)).map(([k, v]) => {
    if (k === 'name' || k === 'joint') return [k, prefixe(v)];
    if (k === 'mesh') {
      const m = meshes.get(v);
      if (!m) throw new ErreurXml(`${fichier}, ligne ${e.ligne} : le maillage « ${v} » n'est pas décrit dans <asset>.`);
      if (!maillages.some((x) => x.nom === prefixe(v))) maillages.push({ nom: prefixe(v), ...m });
      return [k, prefixe(v)];
    }
    if (ATTRIBUTS_NOMBRES_MJCF.has(k)) return [k, suiteNombres(v, fichier, e.ligne, `l'attribut « ${k} »`)];
    return [k, v];
  });
  const debut = `<${e.nom}${attributs.map(([k, v]) => ` ${k}="${echapper(v!)}"`).join('')}`;
  if (e.enfants.length === 0) return `${debut}/>`;
  return `${debut}>${e.enfants.map((x) => recopier(x, prefixe, fichier, maillages, meshes)).join('')}</${e.nom}>`;
}

function meshesDuMjcf(doc: ElementXml, fichier: string): Map<string, { fichier: string; echelle?: string }> {
  const meshes = new Map<string, { fichier: string; echelle?: string }>();
  for (const autre of doc.enfants) if (['include', 'extension', 'custom', 'deformable', 'replicate'].includes(autre.nom)) {
    throw new ErreurXml(`${fichier}, ligne ${autre.ligne} : <${autre.nom}> est refusé dans un fichier importé (il pourrait lire d'autres fichiers ou charger un greffon).`);
  }
  for (const a of enfants(doc, 'asset')) for (const m of enfants(a, 'mesh')) {
    const chemin = cheminDeModele(m.attributs.file ?? '', fichier, m.ligne);
    const echelle = m.attributs.scale !== undefined ? nombres(m.attributs.scale, 3, fichier, m.ligne, 'l\'échelle').map(n).join(' ') : undefined;
    meshes.set(m.attributs.name ?? chemin.replace(/\.[^.]+$/, '').split('/').pop()!, { fichier: chemin, ...(echelle ? { echelle } : {}) });
  }
  return meshes;
}

/** Un robot MJCF : le premier corps de <worldbody>, recopié (son articulation libre retirée : Humalis la pose). */
export function importerMjcfRobot(source: string, fichier: string, robot: string): Importe {
  const doc = lireXml(source, fichier);
  if (doc.nom !== 'mujoco') throw new ErreurXml(`${fichier}, ligne ${doc.ligne} : un fichier MJCF commence par <mujoco>.`);
  const meshes = meshesDuMjcf(doc, fichier);
  const monde = enfant(doc, 'worldbody');
  const premier = monde && enfants(monde, 'body')[0];
  if (!premier) throw new ErreurXml(`${fichier}, ligne ${doc.ligne} : le fichier n'a pas de corps dans <worldbody>.`);
  const maillages: Importe['maillages'] = [];
  const prefixe = (nom: string) => nommer(robot, nom);
  const contenu = premier.enfants.filter((e) => e.nom !== 'freejoint' && !(e.nom === 'joint' && e.attributs.type === 'free'));
  const racine: CorpsMjcf = {
    nom: prefixe(premier.attributs.name ?? 'corps'), pos: [0, 0, 0], quat: [1, 0, 0, 0],
    geoms: contenu.map((e) => recopier(e, prefixe, fichier, maillages, meshes)), boites: [], enfants: [], ajouts: [],
  };
  return { racine, maillages };
}

/** Un monde MJCF : les géométries et les corps de <worldbody>, recopiés. */
export function importerMjcfMonde(source: string, fichier: string): MondeImporte {
  const doc = lireXml(source, fichier);
  if (doc.nom !== 'mujoco') throw new ErreurXml(`${fichier}, ligne ${doc.ligne} : un fichier MJCF commence par <mujoco>.`);
  const meshes = meshesDuMjcf(doc, fichier);
  const monde = enfant(doc, 'worldbody');
  if (!monde) throw new ErreurXml(`${fichier}, ligne ${doc.ligne} : le fichier n'a pas de <worldbody>.`);
  const maillages: MondeImporte['maillages'] = [];
  const lignes = monde.enfants.map((e) => `    ${recopier(e, (x) => x, fichier, maillages, meshes)}`);
  const formes: MondeImporte['formes'] = [];
  let sol: string | undefined;
  for (const e of monde.enfants) {
    if (e.nom === 'geom' && e.attributs.name) {
      if (!sol && e.attributs.type === 'plane') sol = e.attributs.name;
      else formes.push({ nom: e.attributs.name, geom: e.attributs.name });
    }
    if (e.nom === 'body' && e.attributs.name) for (const g of enfants(e, 'geom')) if (g.attributs.name) formes.push({ nom: e.attributs.name, geom: g.attributs.name, corps: e.attributs.name });
  }
  return { lignes, maillages, formes, ...(sol ? { sol } : {}) };
}

/* ─── SDF ─────────────────────────────────────────────────────────────── */

const texteDe = (e: ElementXml | undefined, nom: string): string | undefined => (e ? enfant(e, nom)?.texte : undefined);

/** Un monde SDF : ses modèles (fixes ou libres), en géométries MuJoCo ; chaque modèle est une forme nommée. */
export function importerSdf(source: string, fichier: string): MondeImporte {
  const doc = lireXml(source, fichier);
  if (doc.nom !== 'sdf') throw new ErreurXml(`${fichier}, ligne ${doc.ligne} : un fichier SDF commence par <sdf>.`);
  const monde = enfant(doc, 'world');
  if (!monde) throw new ErreurXml(`${fichier}, ligne ${doc.ligne} : le fichier n'a pas de <world>.`);
  const lignes: string[] = [];
  const maillages: MondeImporte['maillages'] = [];
  const formes: MondeImporte['formes'] = [];
  let sol: string | undefined;
  for (const e of monde.enfants) {
    if (e.nom === 'include') throw new ErreurXml(`${fichier}, ligne ${e.ligne} : <include> est refusé (il irait chercher un modèle ailleurs) : recopiez le modèle dans le fichier.`);
    if (e.nom !== 'model') continue;
    const nom = e.attributs.name ?? `modele-${lignes.length + 1}`;
    const fixe = texteDe(e, 'static') === 'true' || texteDe(e, 'static') === '1';
    const pose = nombres(texteDe(e, 'pose'), 6, fichier, enfant(e, 'pose')?.ligne ?? e.ligne, 'la pose (x y z roulis tangage lacet)', [0, 0, 0, 0, 0, 0]);
    if (enfants(e, 'model').length || enfants(e, 'include').length) throw new ErreurXml(`${fichier}, ligne ${e.ligne} : le modèle « ${nom} » contient d'autres modèles : ils ne sont pas lus.`);
    const geoms: string[] = [];
    const nomsGeoms: string[] = [];
    let masse = 0;
    for (const lien of enfants(e, 'link')) {
      const pl = nombres(texteDe(lien, 'pose'), 6, fichier, enfant(lien, 'pose')?.ligne ?? lien.ligne, 'la pose du lien', [0, 0, 0, 0, 0, 0]);
      const inertiel = enfant(lien, 'inertial');
      const m = nombreBorne(texteDe(inertiel, 'mass'), fichier, inertiel?.ligne ?? lien.ligne, 'la masse', 0);
      if (m < 0) throw new ErreurXml(`${fichier}, ligne ${inertiel?.ligne ?? lien.ligne} : la masse du lien doit être positive.`);
      if (m > 0) masse += m;
      for (const col of enfants(lien, 'collision')) {
        const pc = nombres(texteDe(col, 'pose'), 6, fichier, enfant(col, 'pose')?.ligne ?? col.ligne, 'la pose de la collision', [0, 0, 0, 0, 0, 0]);
        const forme = enfant(col, 'geometry')?.enfants[0];
        if (!forme) throw new ErreurXml(`${fichier}, ligne ${col.ligne} : la collision n'a pas de forme.`);
        // Les poses s'ajoutent sans composer les rotations des liens et des collisions (un modèle de monde est d'ordinaire posé à plat).
        const p = [pl[0]! + pc[0]!, pl[1]! + pc[1]!, pl[2]! + pc[2]!];
        const q = quaternionRpy(pl[3]! + pc[3]!, pl[4]! + pc[4]!, pl[5]! + pc[5]!);
        const nomGeom = geoms.length === 0 ? nom : `${nom}-${geoms.length + 1}`;
        const priorite = ' priority="1"';
        if (forme.nom === 'plane') {
          const taille = nombres(texteDe(forme, 'size'), 2, fichier, forme.ligne, 'la taille du plan', [100, 100]);
          if (taille.some((v) => !(v > 0))) throw new ErreurXml(`${fichier}, ligne ${forme.ligne} : la taille du plan doit être positive.`);
          geoms.push(`<geom name="${echapper(nomGeom)}" type="plane" size="${n(taille[0]! / 2)} ${n(taille[1]! / 2)} 0.1" pos="${p.map(n).join(' ')}" quat="${q.map(n).join(' ')}"${priorite}/>`);
          nomsGeoms.push(nomGeom);
          if (!sol) sol = nomGeom;
          continue;
        }
        const attributs: Record<string, number[]> = {};
        let type = forme.nom;
        if (forme.nom === 'box') {
          attributs.taille = nombres(texteDe(forme, 'size'), 3, fichier, forme.ligne, 'la taille de la boîte');
          if (attributs.taille.some((v) => !(v > 0))) throw new ErreurXml(`${fichier}, ligne ${forme.ligne} : la boîte doit avoir des tailles positives.`);
        } else if (forme.nom === 'cylinder') {
          const r = nombreBorne(texteDe(forme, 'radius'), fichier, forme.ligne, 'le rayon du cylindre');
          const l = nombreBorne(texteDe(forme, 'length'), fichier, forme.ligne, 'la longueur du cylindre');
          if (!(r > 0 && l > 0)) throw new ErreurXml(`${fichier}, ligne ${forme.ligne} : le cylindre doit avoir un rayon et une longueur positifs.`);
          attributs.cylindre = [r, l];
        } else if (forme.nom === 'sphere') {
          const r = nombreBorne(texteDe(forme, 'radius'), fichier, forme.ligne, 'le rayon de la sphère');
          if (!(r > 0)) throw new ErreurXml(`${fichier}, ligne ${forme.ligne} : la sphère doit avoir un rayon positif.`);
          attributs.sphere = [r];
        } else if (forme.nom === 'mesh') {
          const chemin = cheminDeModele(texteDe(forme, 'uri') ?? '', fichier, forme.ligne);
          const echelle = texteDe(forme, 'scale');
          maillages.push({ nom: nomGeom, fichier: chemin, ...(echelle ? { echelle: nombres(echelle, 3, fichier, forme.ligne, 'l\'échelle').map(n).join(' ') } : {}) });
          type = 'mesh';
        } else throw new ErreurXml(`${fichier}, ligne ${forme.ligne} : la forme <${forme.nom}> n'est pas lue (box, cylinder, sphere, plane, mesh).`);
        const lu = geometrie(type, attributs, nomGeom, p, q, fixe ? priorite : ` mass="0"${priorite}`);
        if (!Number.isFinite(lu.demi)) throw new ErreurXml(`${fichier}, ligne ${forme.ligne} : la forme a des tailles qui ne sont pas des nombres.`);
        geoms.push(lu.mjcf);
        nomsGeoms.push(nomGeom);
      }
    }
    const quat = quaternionRpy(pose[3]!, pose[4]!, pose[5]!);
    if (fixe || geoms.every((g) => g.includes('type="plane"'))) {
      lignes.push(`    <body name="${echapper(nom)}" pos="${pose.slice(0, 3).map(n).join(' ')}" quat="${quat.map(n).join(' ')}">`, ...geoms.map((g) => `      ${g}`), '    </body>');
      for (const g of nomsGeoms) if (g !== sol) formes.push({ nom, geom: g });
    } else {
      if (!(masse > 0)) throw new ErreurXml(`${fichier}, ligne ${e.ligne} : le modèle « ${nom} » bouge (il n'est pas <static>) mais n'a pas de masse : le simulateur en a besoin.`);
      lignes.push(`    <body name="${echapper(nom)}" pos="${pose.slice(0, 3).map(n).join(' ')}" quat="${quat.map(n).join(' ')}">`, '      <freejoint/>', `      <inertial pos="0 0 0" mass="${n(masse)}" diaginertia="${n(masse * 0.01)} ${n(masse * 0.01)} ${n(masse * 0.01)}"/>`, ...geoms.map((g) => `      ${g}`), '    </body>');
      for (const g of nomsGeoms) formes.push({ nom, geom: g, corps: nom });
    }
  }
  return { lignes, maillages, formes, ...(sol ? { sol } : {}) };
}

/** L'écriture MJCF d'un arbre de corps. */
export function ecrireCorps(c: CorpsMjcf, retrait: string): string[] {
  const lignes = [`${retrait}<body name="${echapper(c.nom)}" pos="${c.pos.map(n).join(' ')}" quat="${c.quat.map(n).join(' ')}">`];
  const a = c.articulation;
  if (a?.genre === 'free') lignes.push(`${retrait}  <freejoint name="${echapper(a.nom)}"/>`);
  else if (a) lignes.push(`${retrait}  <joint name="${echapper(a.nom)}" type="${a.genre}" axis="${a.axe.map(n).join(' ')}"${a.borne ? ` range="${a.borne.map(n).join(' ')}"` : ''}${a.amortissement ? ` damping="${n(a.amortissement)}"` : ''}/>`);
  if (c.inertie) lignes.push(`${retrait}  ${c.inertie}`);
  for (const g of c.geoms) lignes.push(`${retrait}  ${g}`);
  for (const x of c.ajouts) lignes.push(`${retrait}  ${x}`);
  for (const e of c.enfants) lignes.push(...ecrireCorps(e, `${retrait}  `));
  lignes.push(`${retrait}</body>`);
  return lignes;
}

/** Les corps de l'arbre, à plat. */
export function tousLesCorps(c: CorpsMjcf): CorpsMjcf[] {
  return [c, ...c.enfants.flatMap(tousLesCorps)];
}
