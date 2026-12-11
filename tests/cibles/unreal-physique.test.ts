import { describe, it, expect } from 'vitest';
import { execFileSync, spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { dirname } from 'node:path';
import { copyFileSync, existsSync, readdirSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compiler } from '../../src/compilateur.js';
import { genererProjetMoteur } from '../../src/cibles/moteur/projet.js';
import { nomProjetUnreal } from '../../src/cibles/unreal/projet.js';
import { jouerSurLeMoteur3d } from '../aide-godot-jeux3d.js';
import { genererProjetServeur } from '../../src/cibles/serveur/projet.js';
import { dossierDEssai, installerSiBesoin } from '../aide-installation.js';
import { ARENE_3D } from '../aide-unreal.js';

// Zone 8, étapes U6 et U7, essais réels dans Unreal Engine 5.9 : un jeu de exemples/jeux/ (l'escalier) compilé en C++
// par UnrealBuildTool, assemblé par les scripts d'éditeur, puis lancé hors écran (code 0) ; et un banc de physique —
// une boule qui tombe, une balle qui rebondit, une voiture qui accélère puis freine — joué dans Unreal (Chaos) et sur le
// moteur de Humalis (Jolt, en WebAssembly), trajectoires comparées. Les écarts sont bornés ; chaque borne dit sa raison.
//
// Ces essais compilent un module C++ et lancent Unreal (plusieurs minutes, toute la mémoire d'une machine de 16 Go) :
// ils ne tournent que si HUMALIS_UNREAL (le dossier d'Unreal Engine 5.9) est donné et HUMALIS_UNREAL_JEUX=1.

const racineUnreal = process.env.HUMALIS_UNREAL;
const editeur = racineUnreal ? join(racineUnreal, 'Engine/Binaries/Mac/UnrealEditor-Cmd') : '';
const construire = racineUnreal ? join(racineUnreal, 'Engine/Build/BatchFiles/Mac/Build.sh') : '';
const avecUnreal = process.platform === 'darwin' && process.env.HUMALIS_UNREAL_JEUX === '1' && Boolean(racineUnreal) && existsSync(editeur);
const EXEMPLES = new URL('../../exemples/jeux/', import.meta.url).pathname;
const CLI = new URL('../../src/cli.ts', import.meta.url).pathname;

/** Le banc : quatre corps, un pas compté par le programme (la voiture accélère 3 secondes, puis freine ; le personnage
 * marche 2 secondes, puis saute). */
export const BANC = `page "banc" :
    variable chute = fiche avec x -4 et y 20 et z 0
    variable balle = fiche avec x 0 et y 5 et z 0
    variable voiture = fiche avec x 6 et y 0 et z -30 et largeur 2 et hauteur 1,4 et profondeur 4 et rotation 0
    variable heros = fiche avec x -8 et y 0 et z 0 et au_sol faux
    variable pas_joues = 0
    titre "Banc de physique"
    scene 3d "banc" de 800 par 500 avec description "Une boule qui tombe, une balle qui rebondit, une voiture qui accélère puis freine" et gravite 9,81 :
        camera a 0, 8, 30 regardant 0, 2, 0
        plan a 0, 0, 0 de 200 par 200 avec couleur "#888888"
        sphere a chute.x, chute.y, chute.z de rayon 0,5 avec couleur "#cc3333" et masse 1
        sphere a balle.x, balle.y, balle.z de rayon 0,5 avec couleur "#3366cc" et masse 1 et rebond 0,8
        vehicule a voiture.x, voiture.y, voiture.z avec modele "voiture.glb" et masse 1200 et 4 roues de rayon 0,35
        personnage a heros.x, heros.y, heros.z de 1,8 metres
        cube a heros.x, heros.y + 0,9, heros.z de 0,6 par 1,8 par 0,6 avec couleur "#3a6ea5"
        lumiere du soleil venant de 1, -2, -1
    a chaque image :
        changer pas_joues par pas_joues + 1
        si pas_joues est inferieur a 180 :
            conduire voiture avec acceleration 1 et direction 0 et frein 0
        sinon :
            conduire voiture avec acceleration 0 et direction 0 et frein 1
        si pas_joues est inferieur a 120 :
            deplacer heros de 0, 0, 0,05
        si pas_joues est egal a 150 :
            pousser heros de 0, 5, 0
`;

/** Une séquence de deux plans (l'exemple de l'antisèche), jouée dès le chargement de la page. */
const VISITE = `page "visite" :
    titre "Visite"
    variable sujet = fiche avec x 0 et y 1 et z 0
    scene 3d "visite" de 960 par 540 avec description "Une séquence en 3D" :
        camera a 0, 2, 12 regardant 0, 1, 0 avec focale 35 millimetres et ouverture 2,8
        plan a 0, 0, 0 de 30 par 30 avec couleur "#d9cbb3"
        cube a sujet.x, sujet.y, sujet.z de 2 par 2 par 2 avec couleur "#c0392b"
    sequence "visite" de 1920 par 1080 a 24 images par seconde :
        plan "approche" de 0 a 4 secondes :
            deplacer camera de 0, 2, 12 vers 4, 3, 7 regardant sujet avec courbe douce
        plan "orbite" de 4 a 8 secondes :
            tourner camera autour de sujet a 7 metres et hauteur 2,5 metres de -30 a 60 degres
    quand la page se charge :
        jouer la sequence "visite"
`;

/** Le soir qui tombe : l'heure du ciel avance, le brouillard s'épaissit, l'eau monte, la voiture fait tourner ses roues. */
const SOIR = `page "soir" :
    variable heure = 16
    variable fin_brume = 150
    variable niveau_eau = 0,2
    titre "Le soir tombe"
    scene 3d "soir" de 800 par 500 avec description "Le soleil se couche sur un lac, une voiture fait tourner ses roues" :
        camera a 0, 4, 12 regardant 0, 0, 0
        ciel avec heure heure et nuages 0,3
        brouillard entre 20 et fin_brume metres avec couleur "#c9d9e8"
        eau a 0, niveau_eau, -10 de 20 par 10 avec couleur "#2f6f73"
        modele "voiture.glb" a 0, 0, 0 avec animation "rouler"
    a chaque image :
        changer heure par heure + ecart
        changer fin_brume par fin_brume - ecart
        changer niveau_eau par niveau_eau + ecart / 100
`;

/** Le duel : trois manettes lues, donc trois joueurs locaux. */
const DUEL = `page "duel" :
    variable gauche = fiche avec x -2 et y 0,5 et z 0
    variable droite = fiche avec x 2 et y 0,5 et z 0
    titre "Duel"
    scene 3d "duel" de 800 par 500 avec description "Deux cubes, un par manette" :
        camera a 0, 3, 10 regardant 0, 0, 0
        cube a gauche.x, gauche.y, gauche.z de 1 par 1 par 1
        cube a droite.x, droite.y, droite.z de 1 par 1 par 1
    a chaque image :
        changer gauche.x par gauche.x + axe horizontal de la manette * ecart
        changer droite.x par droite.x + axe horizontal de la manette 2 * ecart
        si le bouton "a" de la manette 3 est enfonce :
            faire vibrer la manette 3 pendant 0,2 seconde
`;

type CorpsReleve = { cle: string; genre: string; x: number; y: number; z: number; vx: number; vy: number; vz: number; rotation: number; auSol: boolean };

/** Produit le projet (la commande), compile son module et assemble le niveau ; rend le .uproject. */
function construireDansUnreal(source: string, dossierSource: string, nom: string, dossier: string, options: string[] = []) {
  const sortie = join(dossier, nom);
  const c = spawnSync('npx', ['tsx', CLI, 'compile', source, '--cible', 'unreal', '--sortie', sortie, '--sans-importer', ...options], { cwd: dossierSource, encoding: 'utf8', timeout: 300_000 });
  expect(c.status, c.stderr).toBe(0);
  const module = nomProjetUnreal(source.replace(/\.humalis$/, ''));
  const uproject = join(sortie, `${module}.uproject`);
  const b = spawnSync(construire, [`${module}Editor`, 'Mac', 'Development', `-Project=${uproject}`, '-WaitMutex', '-MaxParallelActions=2'], { encoding: 'utf8', timeout: 1_800_000, maxBuffer: 256 * 1024 * 1024 });
  expect(b.status, `${b.stdout}\n${b.stderr}`.split('\n').filter((l) => /error/i.test(l)).slice(0, 20).join('\n')).toBe(0);
  for (const script of ['construire_projet.py', 'construire_jeu.py']) {
    const p = spawnSync(editeur, [uproject, '-run=pythonscript', `-script=${join(sortie, 'Scripts', script)}`, '-Unattended', '-NoSplash', '-stdout'], { encoding: 'utf8', timeout: 900_000, maxBuffer: 256 * 1024 * 1024 });
    expect(p.status, script).toBe(0);
  }
  return uproject;
}

/** Produit, construit, puis joue hors écran `pas` pas (au plus vite : le pas fixe ne dépend pas de l'horloge). */
function jouerDansUnreal(source: string, dossierSource: string, nom: string, pas: number, dossier: string) {
  const uproject = construireDansUnreal(source, dossierSource, nom, dossier);
  const releve = join(dossier, `${nom}-releve.jsonl`);
  const j = spawnSync(editeur, [uproject, '-game', '-RenderOffScreen', '-nosound', '-unattended', '-nosplash', '-benchmark', '-fps=60', `-HumalisQuitterApres=${pas}`, `-HumalisReleve=${releve}`, '-stdout'], { encoding: 'utf8', timeout: 900_000, maxBuffer: 256 * 1024 * 1024 });
  const journal = `${j.stdout}`;
  expect(j.status, journal.split('\n').filter((l) => /Error|Fatal|Assert/.test(l)).slice(0, 10).join('\n')).toBe(0);
  expect(journal).toContain(`Humalis : ${pas} pas joués`);
  const lignes = readFileSync(releve, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as { pas: number; corps: CorpsReleve[] });
  expect(lignes).toHaveLength(pas);
  return { lignes, journal };
}

/** Les écarts mesurés, écrits quand HUMALIS_TRAJECTOIRES est donné (pour le compte rendu). */
const mesures: Record<string, number | string> = {};
const noter = (nom: string, valeur: number) => {
  mesures[nom] = Math.max(Number(mesures[nom] ?? 0), valeur);
  return valeur;
};

describe.skipIf(!avecUnreal)('cible Unreal (U6, U7) : dans Unreal Engine 5.9, hors écran', () => {
  const dossier = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'humalis-unreal-jeux-reels-'));

  it('l\'escalier (exemples/jeux) : compilé en C++, assemblé, joué 300 pas (code 0) ; la balle tombe, rebondit et le vent la pousse jusqu\'au mur', () => {
    const { lignes } = jouerDansUnreal('escalier.humalis', join(EXEMPLES, 'escalier'), 'escalier', 300, dossier);
    const balle = (k: number) => lignes[k - 1]!.corps.find((c) => c.genre === 'sphere')!;
    const heros = (k: number) => lignes[k - 1]!.corps.find((c) => c.genre === 'personnage')!;
    expect(balle(1)).toMatchObject({ x: 3, y: 2 });
    // La balle (rayon 0,4) finit contre le mur (sa face à x = -1,6) et posée sur le sol : à 1 cm près.
    expect(Math.abs(balle(300).x - -1.2)).toBeLessThan(0.01);
    expect(Math.abs(balle(300).y - 0.4)).toBeLessThan(0.01);
    // Le personnage, sans touche, reste au sol où il est né ; Unreal le tient à 2,15 cm du sol (la distance au sol du
    // mouvement des personnages), Jolt au contact.
    expect(heros(300).auSol).toBe(true);
    expect(Math.abs(heros(300).y)).toBeLessThan(0.025);
    expect(Math.abs(heros(300).z - -2)).toBeLessThan(0.001);
  }, 3_600_000);

  it('le banc : la chute libre, le rebond et le freinage, comparés au moteur de Humalis (Jolt)', () => {
    const src = join(dossier, 'src-banc');
    mkdirSync(src, { recursive: true });
    writeFileSync(join(src, 'banc.humalis'), BANC);
    copyFileSync(join(EXEMPLES, 'garage/voiture.glb'), join(src, 'voiture.glb'));
    const pas = 420;
    const { lignes } = jouerDansUnreal('banc.humalis', src, 'banc', pas, dossier);
    const r = compiler(BANC);
    const reference = jouerSurLeMoteur3d(genererProjetMoteur(r.application!, { nom: 'banc', source: 'banc.humalis' }), join(dossier, 'web'), 'src/couches/banc.js', { images: pas, largeur: 800, hauteur: 500, entrees: [], physique: true }) as { formes: { g: string; m: (number | string)[] }[] }[];
    // L'image f du moteur de Humalis suit f + 1 pas de la physique ; le relevé p d'Unreal en suit p - 1 (il est pris
    // avant le pas de Chaos de son image) : ils se comparent pour p = f + 2.
    const web = (f: number, genre: string, rang = 0) => {
      const m = reference[f]!.formes.filter((x) => x.g === genre)[rang]!.m.map(Number);
      return { x: m[12]!, y: m[13]!, z: m[14]! };
    };
    const ue = (p: number, cle: (c: CorpsReleve) => boolean) => lignes[p - 1]!.corps.find(cle)!;
    const chute = (c: CorpsReleve) => c.genre === 'sphere' && c.x === -4;
    const balle = (c: CorpsReleve) => c.genre === 'sphere' && c.x === 0;
    const voiture = (c: CorpsReleve) => c.genre === 'vehicule';

    // La chute libre, avant le sol (1,9 s) : les deux intègrent de même (Euler semi-implicite au pas de 1/60 s) ; seul
    // l'amortissement diffère (Jolt : v·(1 - 0,05·dt) ; Chaos : v / (1 + 0,05·dt)) : à 2 mm près.
    for (let f = 0; f < 110; f++) expect(noter('chute libre (m)', Math.abs(web(f, 'sphere', 0).y - ue(f + 2, chute).y)), `image ${f}`).toBeLessThan(0.002);
    // Au repos : Unreal pose la boule (rayon 0,5) à 0,5 m ; Jolt à 0,48 m (sa marge de collision de 2 cm, le « rayon
    // convexe », laisse les formes s'enfoncer d'autant).
    expect(Math.abs(ue(pas, chute).y - 0.5)).toBeLessThan(0.002);
    expect(Math.abs(web(pas - 2, 'sphere', 0).y - 0.48)).toBeLessThan(0.002);
    mesures['repos de la boule, Unreal (m)'] = ue(pas, chute).y;
    mesures['repos de la boule, Jolt (m)'] = web(pas - 2, 'sphere', 0).y;

    // Le rebond (0,8, le plus fort des deux corps l'emporte des deux côtés) : les sommets des trois premiers rebonds.
    const sommets = (hauteurs: number[]) => {
      const s: { image: number; y: number }[] = [];
      for (let k = 1; k < hauteurs.length - 1; k++) if (hauteurs[k]! > hauteurs[k - 1]! && hauteurs[k]! >= hauteurs[k + 1]! && hauteurs[k]! > 0.7) s.push({ image: k, y: hauteurs[k]! });
      return s;
    };
    const sommetsWeb = sommets(Array.from({ length: pas - 2 }, (_, f) => web(f, 'sphere', 1).y));
    const sommetsUe = sommets(Array.from({ length: pas - 2 }, (_, f) => ue(f + 2, balle).y));
    expect(sommetsWeb.length).toBeGreaterThanOrEqual(3);
    expect(sommetsUe.length).toBeGreaterThanOrEqual(3);
    for (let i = 0; i < 3; i++) {
      // La hauteur de chaque sommet : à 12 cm près (mesuré : 3, 6 et 7 cm ; Chaos rend la vitesse au contact par son
      // solveur de restitution, avec un seuil ; Jolt aussi, avec sa marge de 2 cm) ; son instant : à 5 images près.
      expect(noter(`rebond ${i + 1}, hauteur (m)`, Math.abs(sommetsWeb[i]!.y - sommetsUe[i]!.y)), `sommet ${i + 1}`).toBeLessThan(0.12);
      expect(noter(`rebond ${i + 1}, instant (images)`, Math.abs(sommetsWeb[i]!.image - sommetsUe[i]!.image)), `sommet ${i + 1}`).toBeLessThanOrEqual(5);
      mesures[`rebond ${i + 1}, Jolt (m)`] = sommetsWeb[i]!.y;
      mesures[`rebond ${i + 1}, Unreal (m)`] = sommetsUe[i]!.y;
    }

    // La voiture : elle avance tout droit des deux côtés, prend de la vitesse, puis freine et s'arrête.
    const vitesse = (a: { z: number }, b: { z: number }) => Math.abs(b.z - a.z) * 60;
    const vWeb = vitesse(web(176, 'vehicule'), web(177, 'vehicule'));
    const vUe = vitesse(ue(178, voiture), ue(179, voiture));
    mesures['vitesse à 3 s, Jolt (m/s)'] = vWeb;
    mesures['vitesse à 3 s, Unreal (m/s)'] = vUe;
    for (let p = 2; p <= pas; p++) expect(noter('voiture, écart latéral (m)', Math.abs(ue(p, voiture).x - 6))).toBeLessThan(0.05);
    expect(vWeb).toBeGreaterThan(8);
    expect(vUe).toBeGreaterThan(8);
    // Le moteur, l'embrayage, la boîte et les pneus de Chaos ne sont pas ceux de Jolt (couple selon le régime, passage
    // des rapports, courbe de glissement), mais ils sont réglés pareil (500 N·m, cinq rapports, différentiel de 3,42,
    // pneu à 1,2 fois le frottement) : la vitesse après 3 s d'accélération, à 15 % près (mesuré : 0,2 %).
    expect(noter('vitesse à 3 s, écart relatif', Math.abs(vUe - vWeb) / vWeb)).toBeLessThan(0.15);
    // Le freinage : la voiture s'arrête des deux côtés avant la fin (7 s) ; distance d'arrêt et décélération moyenne.
    const arret = (z: (k: number) => number, debut: number, fin: number) => {
      for (let k = debut + 1; k < fin; k++) if (Math.abs(z(k) - z(k - 1)) * 60 < 0.05) return k;
      return -1;
    };
    const arretWeb = arret((f) => web(f, 'vehicule').z, 178, pas - 2);
    const arretUe = arret((p) => ue(p, voiture).z, 180, pas);
    expect(arretWeb).toBeGreaterThan(0);
    expect(arretUe).toBeGreaterThan(0);
    const distanceWeb = web(arretWeb, 'vehicule').z - web(178, 'vehicule').z;
    const distanceUe = ue(arretUe, voiture).z - ue(180, voiture).z;
    mesures['freinage, distance Jolt (m)'] = distanceWeb;
    mesures['freinage, distance Unreal (m)'] = distanceUe;
    mesures['freinage, décélération Jolt (m/s²)'] = (vWeb * vWeb) / (2 * distanceWeb);
    mesures['freinage, décélération Unreal (m/s²)'] = (vUe * vUe) / (2 * distanceUe);
    // La décélération moyenne : bornée par le couple de frein (1 500 N·m par roue des deux côtés) et l'adhérence : à
    // 20 % près (mesuré : 5 %, 6,0 contre 6,3 m/s²).
    const dWeb = (vWeb * vWeb) / (2 * distanceWeb);
    const dUe = (vUe * vUe) / (2 * distanceUe);
    expect(noter('freinage, écart relatif de décélération', Math.abs(dUe - dWeb) / dWeb)).toBeLessThan(0.2);

    // Le personnage : il marche de 5 cm par image pendant 119 images (5,95 m), puis saute à 5 m/s. Le moteur de Humalis
    // dessine le cube qui le suit (0,9 m au-dessus de ses pieds) ; Unreal relève ses pieds. Le pas voulu est pris à
    // l'image suivante des deux côtés ; l'écart mesuré est d'un pas (5 cm), Unreal comptant une image de plus.
    const heros = (c: CorpsReleve) => c.genre === 'personnage';
    const cubeWeb = (f: number) => web(f, 'cube', 0);
    expect(noter('personnage, marche (m)', Math.abs(ue(140, heros).z - cubeWeb(138).z))).toBeLessThan(0.06);
    expect(Math.abs(ue(140, heros).z - 5.95)).toBeLessThan(0.06);
    const sautWeb = Math.max(...Array.from({ length: 120 }, (_, i) => cubeWeb(140 + i).y - 0.9));
    const sautUe = Math.max(...Array.from({ length: 120 }, (_, i) => ue(142 + i, heros).y));
    mesures['saut, Jolt (m)'] = sautWeb;
    mesures['saut, Unreal (m)'] = sautUe;
    // La hauteur du saut : v² / 2g = 1,27 m sans amortissement ; à 10 cm près (le personnage de Jolt part du contact,
    // celui d'Unreal 2,15 cm au-dessus du sol, et chacun quitte le sol à sa façon).
    expect(noter('saut, écart (m)', Math.abs(sautUe - sautWeb))).toBeLessThan(0.1);
    expect(ue(pas, heros).auSol).toBe(true);
    if (process.env.HUMALIS_TRAJECTOIRES) {
      mkdirSync(process.env.HUMALIS_TRAJECTOIRES, { recursive: true });
      writeFileSync(join(process.env.HUMALIS_TRAJECTOIRES, 'unreal-banc-ecarts.json'), JSON.stringify(mesures, null, 2));
    }
  }, 3_600_000);

  it('le garage (exemples/jeux) : véhicule de Chaos, son placé, interface, et le fanion écrit à la main en C++ (P13), compilé, posé et réglé', () => {
    const { lignes, journal } = jouerDansUnreal('garage.humalis', join(EXEMPLES, 'garage'), 'garage', 240, dossier);
    // P13 : la classe AFanion (natif/Fanion.cpp et Fanion.h) est compilée avec le module, posée dans la scène, et
    // « avec vent 1 » renseigne sa propriété Vent.
    expect(journal).toMatch(/Humalis : Fanion\.Vent = 1/);
    // La voiture, sans touche, reste posée sur ses roues à sa place ; les caisses tombent et se posent.
    const voiture = lignes[239]!.corps.find((c) => c.genre === 'vehicule')!;
    expect(voiture.auSol).toBe(true);
    expect(Math.hypot(voiture.x, voiture.z)).toBeLessThan(0.1);
    expect(Math.abs(voiture.y)).toBeLessThan(0.05);
    const caisses = lignes[239]!.corps.filter((c) => c.genre === 'cube');
    expect(caisses).toHaveLength(4);
    for (const c of caisses) expect(c.y).toBeLessThan(3.6);
  }, 3_600_000);

  it('une séquence (U5) jouée en jeu : « jouer la sequence » au chargement lit le vrai actif ULevelSequence', () => {
    const src = join(dossier, 'src-visite');
    mkdirSync(src, { recursive: true });
    writeFileSync(join(src, 'visite.humalis'), VISITE);
    const { journal } = jouerDansUnreal('visite.humalis', src, 'visite', 240, dossier);
    expect(journal).toMatch(/Humalis : séquence \/Game\/Sequences\/Visite\.Visite jouée \(8\.00 s\)/);
    expect(journal).not.toContain('n\'est pas dans le projet');
  }, 3_600_000);

  it('le soir qui tombe : l\'animation du modèle placé par le jeu, le ciel, le brouillard et l\'eau suivent la partie', () => {
    const src = join(dossier, 'src-soir');
    mkdirSync(src, { recursive: true });
    writeFileSync(join(src, 'soir.humalis'), SOIR);
    copyFileSync(join(EXEMPLES, 'garage/voiture.glb'), join(src, 'voiture.glb'));
    const { journal } = jouerDansUnreal('soir.humalis', src, 'soir', 180, dossier);
    expect(journal).toMatch(/Humalis : animation voiture_Anim jouée sur roue_\d/);
    for (const forme of ['ciel', 'brouillard', 'eau']) expect(journal).toContain(`Humalis : « ${forme} » suit la partie`);
    expect(journal).not.toContain('n\'a pas d\'animation');
  }, 3_600_000);

  it('le duel : trois manettes, trois joueurs locaux Enhanced Input dans une seule vue', () => {
    const src = join(dossier, 'src-duel');
    mkdirSync(src, { recursive: true });
    writeFileSync(join(src, 'duel.humalis'), DUEL);
    const { journal } = jouerDansUnreal('duel.humalis', src, 'duel', 120, dossier);
    expect(journal).toContain('Humalis : 3 joueurs locaux (une manette chacun).');
  }, 3_600_000);

  it('les salons : le jeu Unreal rejoint le salon du vrai serveur Humalis, y partage sa place, dit bonjour et reçoit les signes d\'un client', async () => {
    // Le serveur de l'arène, produit par Humalis (--cible serveur), lancé sur cette machine.
    const r = compiler(ARENE_3D);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const dossierServeur = dossierDEssai('humalis-salons-unreal');
    rmSync(join(dossierServeur, 'src'), { recursive: true, force: true });
    rmSync(join(dossierServeur, 'dist'), { recursive: true, force: true });
    for (const [chemin, contenu] of genererProjetServeur(r.application!.serveurs[0]!, { nom: 'arene', source: 'arene.humalis' })) {
      mkdirSync(dirname(join(dossierServeur, chemin)), { recursive: true });
      writeFileSync(join(dossierServeur, chemin), contenu);
    }
    installerSiBesoin(dossierServeur);
    execFileSync('npx', ['tsc'], { cwd: dossierServeur, stdio: 'pipe' });
    const port = 6100 + Math.floor(Math.random() * 800);
    const serveur: ChildProcess = spawn('node', ['dist/src/demarrer.js'], { cwd: dossierServeur, env: { ...process.env, JWT_SECRET: randomBytes(32).toString('hex'), HOST: '127.0.0.1', PORT: String(port), HUMALIS_WEBSOCKET_ORIGINES: 'http://127.0.0.1' }, stdio: 'pipe' });
    // Le client WebSocket d'Unreal (libwebsockets) envoie pour origine « http://<hôte> », sans le port : le serveur
    // le permet par HUMALIS_WEBSOCKET_ORIGINES, comme un autre site (sa règle d'origine reste celle du serveur produit).
    let sortieServeur = '';
    serveur.stdout?.on('data', (m) => (sortieServeur += String(m)));
    serveur.stderr?.on('data', (m) => (sortieServeur += String(m)));
    try {
      const fin = Date.now() + 120_000;
      for (;;) {
        try {
          if ((await fetch(`http://127.0.0.1:${port}/sante`)).status < 500) break;
        } catch {
          // pas encore prêt
        }
        if (Date.now() > fin) throw new Error(`le serveur des salons ne démarre pas :\n${sortieServeur}`);
        await new Promise((ok) => setTimeout(ok, 200));
      }
      // Le jeu, compilé avec l'adresse de ce serveur.
      const src = join(dossier, 'src-arene');
      mkdirSync(src, { recursive: true });
      writeFileSync(join(src, 'arene.humalis'), ARENE_3D);
      const uproject = construireDansUnreal('arene.humalis', src, 'arene', dossier, ['--serveur', `http://127.0.0.1:${port}`]);

      // Le client Node : il entre le premier dans le salon ouvert, relève ce qu'il reçoit, fait signe trois fois dès
      // qu'il voit le joueur d'Unreal.
      const recus: { t: string; [cle: string]: unknown }[] = [];
      let moi = '';
      let signes = 0;
      const ws = new WebSocket(`ws://127.0.0.1:${port}/humalis/salons/arene`);
      ws.addEventListener('open', () => ws.send(JSON.stringify({ t: 'entrer', mode: 'ouvert' })));
      ws.addEventListener('message', (e) => {
        const m = JSON.parse(String(e.data));
        recus.push(m);
        if (m.t === 'entre') moi = String(m.id ?? '');
        if (m.t === 'ping') ws.send(JSON.stringify({ t: 'pong', h: m.h }));
        if (m.t === 'etats' && signes === 0 && (m.j ?? []).some((j: { d?: { x?: number } }) => typeof j.d?.x === 'number')) {
          for (let k = 1; k <= 3; k++) setTimeout(() => ws.send(JSON.stringify({ t: 'ev', n: 'signe', d: {}, s: k })), 300 * k);
          signes = 3;
        }
      });
      await new Promise((ok, ko) => { ws.addEventListener('open', ok); ws.addEventListener('error', ko); });

      // Le jeu, au rythme réel (sans -benchmark) : le salon vit à l'heure de l'horloge. 900 pas, 15 secondes.
      const journal = await new Promise<{ code: number | null; sortie: string }>((ok) => {
        const p = spawn(editeur, [uproject, '-game', '-RenderOffScreen', '-nosound', '-unattended', '-nosplash', '-HumalisQuitterApres=900', '-stdout'], { stdio: 'pipe' });
        let sortie = '';
        p.stdout.on('data', (m) => (sortie += String(m)));
        p.stderr.on('data', (m) => (sortie += String(m)));
        const minuterie = setTimeout(() => p.kill(), 600_000);
        p.on('exit', (code) => { clearTimeout(minuterie); ok({ code, sortie }); });
      });
      ws.close();
      expect(journal.code, journal.sortie.split('\n').filter((l) => /Error|Fatal|Humalis/.test(l)).slice(0, 20).join('\n')).toBe(0);
      expect(journal.sortie).toContain('Humalis : salon « arene » rejoint');
      // Le bonjour d'Unreal arrive chez le client, avec son texte.
      const bonjour = recus.find((m) => m.t === 'ev' && m.n === 'bonjour') as { d?: { texte?: string }; de?: string } | undefined;
      expect(bonjour?.d?.texte).toBe('Unreal');
      // Sa place partagée avance (1 m par seconde de jeu) : le client la voit croître.
      const xs = recus.filter((m) => m.t === 'etats').flatMap((m) => ((m.j as { id: string; d?: { x?: number } }[]) ?? []).filter((j) => j.id === bonjour?.de && typeof j.d?.x === 'number').map((j) => j.d!.x!));
      expect(xs.length).toBeGreaterThan(20);
      for (let i = 1; i < xs.length; i++) expect(xs[i]!).toBeGreaterThanOrEqual(xs[i - 1]!);
      expect(xs[xs.length - 1]! - xs[0]!).toBeGreaterThan(2);
      // Les trois signes du client arrivent chez Unreal, dans l'ordre, avec leur expéditeur.
      for (let k = 1; k <= 3; k++) expect(journal.sortie).toMatch(new RegExp(`signe ${k} de ${moi || '\\S+'}`));
    } finally {
      serveur.kill();
    }
  }, 3_600_000);

  // U8 : l'escalier empaqueté pour macOS par « sh publier.sh macos » (RunUAT BuildCookRun, Shipping), puis lancé hors de
  // l'éditeur, dans une vraie fenêtre. HUMALIS_SIGNATURE donne le certificat qui signe l'application (jamais une
  // signature provisoire pour une application qu'on lance) : sans lui, l'empaquetage est vérifié, pas le lancement.
  it('U8 : l\'escalier empaqueté pour macOS (Shipping), signé, lancé hors de l\'éditeur dans une fenêtre : 300 pas, code 0', () => {
    if (process.platform !== 'darwin') return;
    const uproject = construireDansUnreal('escalier.humalis', join(EXEMPLES, 'escalier'), 'escalier-u8', dossier);
    const projetDossier = dirname(uproject);
    const p = spawnSync('sh', [join(projetDossier, 'publier.sh'), 'macos'], { encoding: 'utf8', timeout: 3_600_000, maxBuffer: 512 * 1024 * 1024, env: { ...process.env, HUMALIS_UNREAL: racineUnreal, HUMALIS_VERSION: '1.0.0' } });
    expect(p.status, `${p.stdout}\n${p.stderr}`.split('\n').filter((l) => /error|Error|ERREUR|refus/.test(l)).slice(0, 20).join('\n')).toBe(0);
    const application = join(projetDossier, 'Empaquetage', 'Mac', 'Escalier.app');
    expect(existsSync(application)).toBe(true);
    expect(spawnSync('codesign', ['--verify', '--deep', '--strict', application], { encoding: 'utf8' }).status).toBe(0);
    if (!process.env.HUMALIS_SIGNATURE) return;
    expect(spawnSync('codesign', ['-dv', application], { encoding: 'utf8' }).stderr).toMatch(/TeamIdentifier=(?!not set)\S+/);
    // Lancé hors de l'éditeur, en fenêtre : il joue 300 pas (la physique, le personnage), écrit son relevé et s'arrête.
    const executable = join(application, 'Contents', 'MacOS', readdirSync(join(application, 'Contents', 'MacOS'))[0]!);
    expect(spawnSync('codesign', ['-dv', application], { encoding: 'utf8' }).stderr).toContain('Identifier=local.humalis.escalier');
    const releve = join(dossier, 'escalier-u8-releve.jsonl');
    const j = spawnSync(executable, ['-windowed', '-ResX=800', '-ResY=500', '-HumalisQuitterApres=300', `-HumalisReleve=${releve}`], { encoding: 'utf8', timeout: 600_000 });
    expect(j.status).toBe(0);
    const lignes = readFileSync(releve, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as { pas: number; corps: CorpsReleve[] });
    expect(lignes).toHaveLength(300);
    const balle = lignes[299]!.corps.find((c) => c.genre === 'sphere')!;
    expect(Math.abs(balle.x - -1.2)).toBeLessThan(0.01);
    expect(Math.abs(balle.y - 0.4)).toBeLessThan(0.01);
  }, 7_200_000);

  it('nettoyage', () => {
    if (!process.env.HUMALIS_GARDER) rmSync(dossier, { recursive: true, force: true });
  });
});
