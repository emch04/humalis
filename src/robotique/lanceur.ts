/**
 * Le lanceur de simulation (Zone 5, S2 à S4) : `humalis lancer base-mobile.humalis cerveau.humalis --monde salle.humalis`
 * et les essais `test "…" dans le monde "…"`.
 *
 * 1. Réunir : le monde (son fichier), les robots qu'il pose (décrits dans le fichier d'un programme, ou dans celui du
 *    monde), les programmes ; vérifier entre les fichiers ce que l'analyse d'un fichier seul ne voit pas (un robot
 *    introuvable, un robot relié à des broches sans micrologiciel, deux programmes qui ne s'entendent pas sur le type
 *    d'un sujet).
 * 2. Écrire le MJCF et le C du monde ; compiler chaque programme pour la carte simulée, puis le monde avec MuJoCo.
 * 3. Lancer le monde, qui lance les programmes et les fait avancer pas à pas.
 */
import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import { copyFileSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { dossierCacheHumalis } from '../cibles/commun/whisper-natif.js';
import { VERSION_OPENCV } from '../cibles/commun/vision-natif.js';
import { ErreurXml } from './xml.js';
import { importerMjcfMonde, importerMjcfRobot, importerSdf, importerUrdf, type Importe, type MondeImporte } from './import.js';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import type { Application } from '../ri/types.js';
import type { Robot } from '../parser/ast-robots.js';
import { genererMicrologiciel, verifierPourCarte } from '../cibles/carte/projet.js';
import { bibliothequesDeclarees } from '../cibles/c/projet.js';
import { appliquerLignesHumalis, avecReperes } from '../cibles/lignes-humalis.js';
import { MESSAGE_DU_CAPTEUR } from '../analyse/robots.js';
import { ecrireMjcf, type PlanDuModele } from './mjcf.js';
import { simulerDansNode } from './monde-node.js';
import { ecrireMondeC } from './monde-simule.js';
import { FENETRE_MAC_M } from './fenetre-mac.js';
import type { MujocoPret } from './mujoco.js';

/** Un fichier compilé : son chemin, son nom (pour le journal), son application. */
export interface FichierCompile {
  chemin: string;
  application: Application;
}

export interface MondeAssemble {
  /** Les refus, en français, avec le fichier et la ligne (« salle.humalis, ligne 6 : … »). */
  erreurs: string[];
  mjcf: string;
  mondeC: string;
  /** Les modèles 3d nommés par le monde ou les robots : leur chemin sur cette machine, et leur nom à côté du MJCF. */
  modeles: { source: string; nom: string }[];
  /** Le nom de chaque programme dans le journal, dans l'ordre. */
  noms: string[];
  /** Le plan du modèle (les noms MuJoCo des parties reliées), pour le monde dans Node. */
  plan: PlanDuModele;
}

export const nomDuProgramme = (chemin: string): string => chemin.replace(/\\/g, '/').split('/').pop()!.replace(/\.humalis$/, '');

const ou = (chemin: string, ligne: number) => `${chemin.replace(/\\/g, '/').split('/').pop()}, ligne ${ligne}`;

/** Les liens d'un robot vers des broches : il lui faut le micrologiciel de son fichier. */
const aDesLiens = (robot: Robot) => robot.moteurs.some((m) => m.modulation || m.sens) || robot.codeurs.length > 0 || robot.capteurs.some((c) => c.genre === 'contact');

/** Un modèle 3d nommé par un fichier : relatif, dans le dossier du fichier, sans lien qui en sorte, d'une taille bornée. */
export function modeleSur(dossier: string, fichier: string): string | undefined {
  const chemin = resolve(dossier, fichier);
  const rel = relative(dossier, chemin);
  if (!rel || rel.startsWith('..' + sep) || rel === '..' || isAbsolute(rel)) return undefined;
  if (!existsSync(chemin) || lstatSync(chemin).isSymbolicLink()) return undefined;
  const reel = relative(realpathSync(dossier), realpathSync(chemin));
  if (reel.startsWith('..' + sep) || isAbsolute(reel)) return undefined;
  if (statSync(chemin).size > 64 * 1024 * 1024) return undefined;
  return chemin;
}

/**
 * Réunit le monde, ses robots et les programmes : le MJCF, le C du monde, ou les refus. `nomMonde` : le monde à prendre
 * dans son fichier (le premier sinon).
 */
export function assemblerMonde(monde: FichierCompile, programmes: FichierCompile[], nomMonde?: string): MondeAssemble {
  const erreurs: string[] = [];
  const noms = programmes.map((p) => nomDuProgramme(p.chemin));
  const vide = { erreurs, mjcf: '', mondeC: '', modeles: [], noms, plan: { robots: [], formes: [], sol: '' } };
  const mondes = monde.application.mondes ?? [];
  const choisi = nomMonde ? mondes.find((m) => m.nom === nomMonde) : mondes[0];
  if (!choisi) {
    erreurs.push(nomMonde
      ? `${nomDuProgramme(monde.chemin)}.humalis ne décrit pas le monde « ${nomMonde} ». Mondes : ${mondes.map((m) => m.nom).join(', ') || 'aucun'}.`
      : `${nomDuProgramme(monde.chemin)}.humalis ne décrit aucun monde : il lui faut un bloc « monde "salle" : » (un sol, des formes, les robots posés).`);
    return vide;
  }
  const importes: { robots: Map<string, Importe & { dossier: string; fichier: string }>; monde?: { donnees: MondeImporte; dossier: string } } = { robots: new Map() };
  if (choisi.depuis) {
    const lu = lireImporte(monde.chemin, choisi.depuis, choisi.ligne);
    if (typeof lu !== 'string') erreurs.push(lu.erreur);
    else {
      try {
        const donnees = /\.xml$/i.test(choisi.depuis) ? importerMjcfMonde(lu, choisi.depuis) : importerSdf(lu, choisi.depuis);
        importes.monde = { donnees, dossier: dossierRelatif(choisi.depuis) };
      } catch (erreur) {
        if (!(erreur instanceof ErreurXml)) throw erreur;
        erreurs.push(erreur.message);
      }
    }
  }
  // Les robots : dans les programmes (avec le programme qui les commande), puis dans le fichier du monde.
  const robots = new Map<string, { robot: Robot; fichier: string; programme?: number }>();
  programmes.forEach((p, i) => {
    for (const robot of p.application.robots ?? []) {
      const deja = robots.get(robot.nom);
      if (deja) erreurs.push(`${ou(p.chemin, robot.ligne)} : le robot « ${robot.nom} » est déjà décrit dans ${ou(deja.fichier, deja.robot.ligne)}.`);
      else robots.set(robot.nom, { robot, fichier: p.chemin, programme: i });
    }
  });
  for (const robot of monde.application.robots ?? []) if (!robots.has(robot.nom)) robots.set(robot.nom, { robot, fichier: monde.chemin });
  for (const pose of choisi.robots) {
    const trouve = robots.get(pose.nom);
    if (!trouve) {
      erreurs.push(`${ou(monde.chemin, pose.ligne)} : le monde « ${choisi.nom} » pose le robot « ${pose.nom} », qui n'est décrit ni dans le fichier du monde ni dans les programmes lancés. Robots : ${[...robots.keys()].join(', ') || 'aucun'}.`);
      continue;
    }
    if (trouve.robot.depuis) {
      const depuis = trouve.robot.depuis;
      const lu = lireImporte(trouve.fichier, depuis, trouve.robot.ligne);
      if (typeof lu !== 'string') erreurs.push(lu.erreur);
      else {
        try {
          const importe = /\.urdf$/i.test(depuis) ? importerUrdf(lu, depuis, pose.nom) : importerMjcfRobot(lu, depuis, pose.nom);
          importes.robots.set(pose.nom, { ...importe, dossier: dossierRelatif(depuis), fichier: depuis });
        } catch (erreur) {
          if (!(erreur instanceof ErreurXml)) throw erreur;
          erreurs.push(erreur.message);
        }
      }
    }
    const micro = trouve.programme === undefined ? undefined : programmes[trouve.programme]!.application.micrologiciel;
    if (aDesLiens(trouve.robot) && (!micro || micro.broches.length === 0)) {
      erreurs.push(`${ou(trouve.fichier, trouve.robot.ligne)} : le robot « ${pose.nom} » se commande par des broches (moteurs, codeurs, contacts) : décrivez-le dans le fichier de son micrologiciel, celui qui a ces branchements, et lancez ce fichier.`);
    }
  }
  // Les sujets : un capteur et un programme, ou deux programmes, s'accordent sur le type de message.
  const recus = new Map<string, { message: string; programme: string; noeud?: string }[]>();
  programmes.forEach((p, i) => {
    const ros = p.application.micrologiciel?.ros;
    for (const r of ros?.recevoirs ?? []) (recus.get(r.sujet) ?? recus.set(r.sujet, []).get(r.sujet)!).push({ message: r.message, programme: noms[i]!, noeud: ros!.noeuds[r.noeud]?.nom });
  });
  programmes.forEach((p, i) => {
    for (const pub of p.application.micrologiciel?.ros?.publications ?? []) {
      for (const r of recus.get(pub.sujet) ?? []) {
        if (r.programme !== noms[i] && r.message !== pub.message) erreurs.push(`les programmes ${noms[i]} et ${r.programme} ne s'accordent pas sur « ${pub.sujet} » : ${noms[i]} y publie des ${pub.message}, le nœud « ${r.noeud} » de ${r.programme} y reçoit des ${r.message}.`);
      }
    }
  });
  for (const pose of choisi.robots) {
    const trouve = robots.get(pose.nom);
    for (const c of trouve?.robot.capteurs ?? []) {
      if (c.genre === 'contact') continue;
      for (const r of recus.get(c.sujet) ?? []) {
        if (r.message !== MESSAGE_DU_CAPTEUR[c.genre]) erreurs.push(`${ou(trouve!.fichier, c.ligne)} : le capteur « ${c.nom} » publie des ${MESSAGE_DU_CAPTEUR[c.genre]} sur « ${c.sujet} », mais le nœud « ${r.noeud} » de ${r.programme} y reçoit des ${r.message}.`);
      }
    }
  }
  if (erreurs.length) return vide;
  const parNom = new Map([...robots].map(([nom, r]) => [nom, r.robot]));
  const { xml, plan, fichiers, erreurs: erreursModele } = ecrireMjcf(choisi, parNom, importes);
  for (const e of erreursModele) erreurs.push(e);
  if (erreurs.length) return vide;
  const modeles: MondeAssemble['modeles'] = [];
  for (const fichier of fichiers) {
    const source = modeleSur(dirname(resolve(monde.chemin)), fichier) ?? programmes.map((p) => modeleSur(dirname(resolve(p.chemin)), fichier)).find(Boolean);
    if (!source) erreurs.push(`le modèle « ${fichier} » est introuvable à côté du monde ou des programmes (ou il sort de leur dossier, ou il dépasse 64 Mo).`);
    else modeles.push({ source, nom: fichier });
  }
  const commandes = programmes.map((p, i) => ({ nom: noms[i]!, robots: (p.application.robots ?? []).map((r) => r.nom) }));
  return { erreurs, mjcf: xml, mondeC: ecrireMondeC(plan, commandes, plan.sol), modeles, noms, plan };
}

/** Le dossier d'un chemin relatif (« modeles/bras.urdf » → « modeles »). */
const dossierRelatif = (chemin: string) => chemin.replace(/\\/g, '/').split('/').slice(0, -1).join('/');

/** Le texte d'un fichier importé (URDF, MJCF, SDF), à côté du fichier Humalis qui le nomme, sans en sortir, 16 Mo au plus. */
function lireImporte(cheminHumalis: string, depuis: string, ligne: number): string | { erreur: string } {
  const dossier = dirname(resolve(cheminHumalis));
  const chemin = resolve(dossier, depuis);
  const rel = relative(dossier, chemin);
  const refus = { erreur: `${ou(cheminHumalis, ligne)} : « ${depuis} » est introuvable à côté de ${nomDuProgramme(cheminHumalis)}.humalis (ou il sort de son dossier, ou il dépasse 16 Mo).` };
  if (!rel || rel.startsWith('..' + sep) || rel === '..' || isAbsolute(rel) || !existsSync(chemin) || lstatSync(chemin).isSymbolicLink()) return refus;
  const reel = relative(realpathSync(dossier), realpathSync(chemin));
  if (reel.startsWith('..' + sep) || isAbsolute(reel) || statSync(chemin).size > 16 * 1024 * 1024) return refus;
  return readFileSync(chemin, 'utf8');
}

/** Les fichiers C apportés par « utiliser code c », et la mise à jour hybride (comme `humalis lancer` sur la carte simulée). */
const sourcesNatives = (fichiers: Map<string, string>) => [...fichiers.keys()].filter((f) => (f.startsWith('natif/') || f.startsWith('maths/')) && f.endsWith('.c'));
const optionsMiseAJour = (fichiers: Map<string, string>) => (fichiers.has('hm-mldsa.c') ? ['-DHC_AVEC_OTA', '-I.', 'hm-mldsa.c'] : []);

/**
 * Compile un programme pour la carte simulée dans `dossier` : rend le chemin de l'exécutable, ou le refus. Les erreurs
 * à l'exécution citent les lignes Humalis.
 */
export function construireProgramme(programme: FichierCompile, dossier: string, compilateur = process.env.CC || 'cc'): { executable?: string; erreur?: string } {
  const refus = verifierPourCarte(programme.application, nomDuProgramme(programme.chemin) + '.humalis');
  if (refus.length) return { erreur: refus.map((d) => `${nomDuProgramme(programme.chemin)}.humalis, ligne ${d.ligne} : ${d.message}`).join('\n') };
  mkdirSync(dossier, { recursive: true });
  const nom = nomDuProgramme(programme.chemin);
  const produits = avecReperes(() => genererMicrologiciel(programme.application, { nom, source: `${nom}.humalis`, simulee: true }));
  const dossierSource = dirname(resolve(programme.chemin));
  const fichiers = appliquerLignesHumalis(produits, { fichiers: [`${nom}.humalis`], versLesSources: '.', dossierAbsolu: dossierSource, lire: () => undefined });
  for (const [relatif, contenu] of fichiers) {
    const destination = join(dossier, relatif);
    mkdirSync(dirname(destination), { recursive: true });
    writeFileSync(destination, contenu);
  }
  const vision = lierLaVision(fichiers, dossier, nom);
  if ('erreur' in vision) return vision;
  const cc = spawnSync(compilateur, ['-O1', '-std=c11', '-ffp-contract=off', '-pthread', '-DH_CARTE', '-DH_CARTE_SIMULEE', '-o', 'micrologiciel', 'programme.c', 'humalis.c', 'carte-simulee.c', ...sourcesNatives(fichiers), ...optionsMiseAJour(fichiers), ...vision.options, '-lm', ...bibliothequesDeclarees(programme.application).map((b) => `-l${b}`)], { cwd: dossier, encoding: 'utf8' });
  if (cc.error || cc.status !== 0) {
    return { erreur: cc.error ? `Le compilateur C « ${compilateur} » est introuvable : la simulation demande un compilateur C.` : `${cc.stderr}\nLe compilateur C a refusé le code produit pour ${nom} : c'est un défaut de Humalis.` };
  }
  return { executable: join(dossier, 'micrologiciel') };
}

/**
 * La vision d'un nœud ROS 2 sur la carte simulée (Zone 5) : l'enveloppe C++ d'OpenCV 5.1, compilée à part dans
 * `dossier`, et les options pour la lier (OpenCV natif du cache de Humalis, ou OPENCV_PREFIX). Rien sans vision.
 */
export function lierLaVision(fichiers: ReadonlyMap<string, string>, dossier: string, nom: string): { options: string[] } | { erreur: string } {
  if (!fichiers.has('humalis-vision.cpp')) return { options: [] };
  const prefixe = process.env.OPENCV_PREFIX ?? join(dossierCacheHumalis(), 'opencv', `natif-${VERSION_OPENCV}`);
  const lib = join(prefixe, 'lib');
  if (!existsSync(join(lib, 'libopencv_core.a')) && !existsSync(join(lib, 'libopencv_core.dylib')) && !existsSync(join(lib, 'libopencv_core.so'))) {
    return { erreur: `${nom}.humalis emploie la vision : sur la carte simulée, elle demande OpenCV ${VERSION_OPENCV} construit pour cette machine (son dossier dans la variable OPENCV_PREFIX).` };
  }
  const cxx = spawnSync(process.env.CXX || 'c++', ['-O2', '-std=c++17', `-I${join(prefixe, 'include', 'opencv5')}`, `-I${join(prefixe, 'include')}`, '-c', 'humalis-vision.cpp', '-o', 'humalis-vision.o'], { cwd: dossier, encoding: 'utf8' });
  if (cxx.error || cxx.status !== 0) return { erreur: `${cxx.stderr}\nLe compilateur C++ a refusé l'enveloppe de la vision : c'est un défaut de Humalis.` };
  const tiers = join(lib, 'opencv5', '3rdparty');
  const bibliothequesOpenCv = ['opencv_dnn', 'opencv_calib', 'opencv_video', 'opencv_objdetect', 'opencv_features', 'opencv_geometry', 'opencv_flann', 'opencv_imgcodecs', 'opencv_imgproc', 'opencv_core'].filter((b) => existsSync(join(lib, `lib${b}.a`)) || existsSync(join(lib, `lib${b}.dylib`)) || existsSync(join(lib, `lib${b}.so`)));
  const tiersA = existsSync(tiers) ? readdirSync(tiers).filter((f) => f.endsWith('.a')).map((f) => join(tiers, f)) : [];
  return { options: ['humalis-vision.o', 'humalis-vision-c.c', `-L${lib}`, ...bibliothequesOpenCv.map((b) => `-l${b}`), ...tiersA, process.platform === 'darwin' ? '-lc++' : '-lstdc++', ...(process.platform === 'darwin' ? ['-framework', 'Accelerate'] : []), `-Wl,-rpath,${lib}`] };
}

/** Les options d'emcc pour une carte simulée dans une page : des fibres pour les tâches, ASYNCIFY pour les pas. */
export const OPTIONS_EMCC_CARTE = ['-O2', '-std=c11', '-ffp-contract=off', '-Wno-ignored-pragmas', '-Wno-unsequenced-volatile', '-DH_CARTE', '-DH_CARTE_SIMULEE',
  '-sASYNCIFY', '-sMODULARIZE=1', '-sEXPORT_ES6=1', '-sENVIRONMENT=web,node', '-sALLOW_MEMORY_GROWTH=1', '-sINITIAL_MEMORY=64MB', '-sMAXIMUM_MEMORY=256MB', '-sSTACK_SIZE=2MB', '-sEXPORT_NAME=programmeHumalis'];

/**
 * Compile un programme pour la carte simulée en WebAssembly (Emscripten, le dossier d'emsdk dans `emsdk`), pour une
 * page : rend le module produit (« nom.mjs », à côté de « nom.wasm »), ou le refus.
 */
export function construireProgrammeWasm(programme: FichierCompile, dossier: string, emsdk: string, cacheEmscripten: string): { module?: string; erreur?: string } {
  const refus = verifierPourCarte(programme.application, nomDuProgramme(programme.chemin) + '.humalis');
  if (refus.length) return { erreur: refus.map((d) => `${nomDuProgramme(programme.chemin)}.humalis, ligne ${d.ligne} : ${d.message}`).join('\n') };
  const nom = nomDuProgramme(programme.chemin);
  const fichiers = genererMicrologiciel(programme.application, { nom, source: `${nom}.humalis`, simulee: true });
  if (fichiers.has('humalis-vision.cpp')) {
    return { erreur: `${nom}.humalis : la vision (taches, lignes, marqueurs…) ne tourne pas encore dans une page : OpenCV n'y est pas compilé en WebAssembly. Lancez ce nœud dans le monde avec « humalis lancer … --monde … ».` };
  }
  if (!existsSync(join(emsdk, 'emsdk_env.sh'))) return { erreur: `emsdk est introuvable dans « ${emsdk} » : une simulation dans une page compile ses programmes en WebAssembly avec Emscripten. Installez emsdk et donnez son dossier dans la variable EMSDK.` };
  mkdirSync(dossier, { recursive: true });
  for (const [relatif, contenu] of fichiers) {
    const destination = join(dossier, relatif);
    mkdirSync(dirname(destination), { recursive: true });
    writeFileSync(destination, contenu);
  }
  const sources = ['programme.c', 'humalis.c', 'carte-simulee.c', ...sourcesNatives(fichiers)];
  const guillemets = (t: string) => `'${t.replace(/'/g, `'\\''`)}'`;
  const commande = `source ${guillemets(join(emsdk, 'emsdk_env.sh'))} >/dev/null 2>&1 && emcc ${[...OPTIONS_EMCC_CARTE, ...sources, '-lm', '-o', `${nom}.mjs`].map(guillemets).join(' ')}`;
  const cc = spawnSync('bash', ['-c', commande], { cwd: dossier, encoding: 'utf8', env: { ...process.env, EM_CACHE: cacheEmscripten } });
  if (cc.status !== 0) return { erreur: `${cc.stderr}\nEmscripten a refusé le code produit pour ${nom} : c'est un défaut de Humalis.` };
  return { module: join(dossier, `${nom}.mjs`) };
}

/** Écrit le MJCF, copie les modèles 3d et compile le monde avec MuJoCo dans `dossier`. */
export function construireMonde(assemble: MondeAssemble, dossier: string, mujoco: MujocoPret, options: { fenetre?: boolean; compilateur?: string } = {}): { executable?: string; modele: string; erreur?: string } {
  const compilateur = options.compilateur ?? (process.env.CC || 'cc');
  mkdirSync(dossier, { recursive: true });
  const modele = join(dossier, 'monde.xml');
  writeFileSync(modele, assemble.mjcf);
  for (const m of assemble.modeles) {
    mkdirSync(dirname(join(dossier, m.nom)), { recursive: true });
    copyFileSync(m.source, join(dossier, m.nom));
  }
  writeFileSync(join(dossier, 'monde.c'), assemble.mondeC);
  // La fenêtre (« --voir ») : sur le Mac, une vue Cocoa avec le rendu OpenGL de MuJoCo ; ailleurs, pas encore.
  const fenetre = options.fenetre === true && process.platform === 'darwin';
  if (fenetre) {
    writeFileSync(join(dossier, 'fenetre.m'), FENETRE_MAC_M);
    const objet = spawnSync(compilateur, ['-c', '-O2', '-fobjc-arc', '-o', 'fenetre.o', 'fenetre.m', ...mujoco.options.filter((o) => o.startsWith('-F') || o.startsWith('-I'))], { cwd: dossier, encoding: 'utf8' });
    if (objet.error || objet.status !== 0) return { modele, erreur: `${objet.stderr}\nLa fenêtre du monde ne se compile pas : c'est un défaut de Humalis.` };
  }
  const cc = spawnSync(compilateur, ['-std=c11', '-O2', ...(fenetre ? ['-DHM_AVEC_FENETRE'] : []), '-o', 'monde', 'monde.c', ...(fenetre ? ['fenetre.o', '-framework', 'Cocoa', '-framework', 'OpenGL'] : []), ...mujoco.options, '-lm'], { cwd: dossier, encoding: 'utf8' });
  if (cc.error || cc.status !== 0) {
    return { modele, erreur: cc.error ? `Le compilateur C « ${compilateur} » est introuvable : la simulation demande un compilateur C.` : `${cc.stderr}\nLe compilateur C a refusé le monde produit : c'est un défaut de Humalis.` };
  }
  return { executable: join(dossier, 'monde'), modele };
}

export interface OptionsDuMonde {
  /** La durée simulée, en microsecondes (10 secondes par défaut). */
  pendant?: number;
  /** 1 : le temps réel ; 4 : quatre fois plus vite ; « max » : aussi vite que possible. */
  vitesse?: number | 'max';
  voir?: boolean;
  /** Un scénario en plus, donné au premier programme (des événements : un appui, une panne de capteur). */
  scenario?: string;
  rapport?: string;
  /** Les temps (en microsecondes) où le rapport s'écrit, une ligne JSON chacun ; sans eux, une ligne à la fin. */
  points?: number[];
  /** Rendre le journal au lieu de l'écrire (les essais). */
  capturer?: boolean;
}

/** Lance le monde compilé avec ses programmes. */
export function executerMonde(monde: { executable: string; modele: string }, programmes: { nom: string; executable: string }[], options: OptionsDuMonde = {}): SpawnSyncReturns<string> {
  const args = [monde.modele, '--pendant', String(options.pendant ?? 10_000_000), '--vitesse', String(options.vitesse ?? 1)];
  if (options.voir) args.push('--voir');
  if (options.rapport) args.push('--rapport', options.rapport);
  if (options.points?.length) args.push('--points', options.points.join(','));
  programmes.forEach((p, i) => {
    args.push('--programme', p.nom, p.executable);
    if (i === 0 && options.scenario) args.push('--scenario', resolve(options.scenario));
  });
  return spawnSync(monde.executable, args, { encoding: 'utf8', stdio: options.capturer ? ['ignore', 'pipe', 'pipe'] : 'inherit', maxBuffer: 256 * 1024 * 1024, cwd: dirname(monde.modele) });
}

/**
 * Joue le monde dans Node, avec MuJoCo en WebAssembly : compile les programmes (cartes simulées) dans `dossier`, puis
 * les fait avancer avec le monde. Rend le code de sortie, ou un refus.
 */
export async function simulerLeMonde(assemble: MondeAssemble, programmes: FichierCompile[], dossier: string, module: string, options: OptionsDuMonde & { ecrire?: (ligne: string) => void } = {}): Promise<{ code: number; erreur?: string }> {
  const executables: { nom: string; executable: string; robots: string[] }[] = [];
  for (const [k, p] of programmes.entries()) {
    const fait = construireProgramme(p, join(dossier, `programme-${k + 1}`));
    if (fait.erreur) return { code: 1, erreur: fait.erreur };
    executables.push({ nom: assemble.noms[k]!, executable: fait.executable!, robots: (p.application.robots ?? []).map((r) => r.nom) });
  }
  const code = await simulerDansNode({
    module, mjcf: assemble.mjcf, modeles: assemble.modeles.map((m) => ({ nom: m.nom, source: m.source })), plan: assemble.plan, programmes: executables,
    pendant: options.pendant ?? 10_000_000, vitesse: options.vitesse ?? 1, ...(options.scenario ? { scenario: resolve(options.scenario) } : {}),
    ...(options.rapport ? { rapport: options.rapport } : {}), ...(options.points ? { points: options.points } : {}),
    ecrire: options.ecrire ?? ((ligne) => process.stdout.write(`${ligne}\n`)),
  });
  return { code };
}

/** « 30 secondes », « 500 millisecondes », « 2 minutes » : en microsecondes ; undefined si ce n'en est pas une. */
export function lireDuree(nombre: string | undefined, unite: string | undefined): number | undefined {
  if (!nombre || !unite) return undefined;
  const x = Number(nombre.replace(',', '.'));
  const facteurs: Record<string, number> = { milliseconde: 1e3, millisecondes: 1e3, ms: 1e3, seconde: 1e6, secondes: 1e6, s: 1e6, minute: 6e7, minutes: 6e7 };
  const f = facteurs[unite.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()];
  if (!f || !Number.isFinite(x) || x <= 0 || x * f > 24 * 3600e6) return undefined;
  return Math.round(x * f / 1000) * 1000;
}
