import { describe, it, expect } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compiler } from '../../src/compilateur.js';
import { genererProjetGodot } from '../../src/cibles/godot/projet.js';
import { genererProjetMoteur } from '../../src/cibles/moteur/projet.js';
import type { InfoMedia } from '../../src/ri/medias.js';
import { importerProjet } from '../aide-godot-jeux.js';
import { jouerDansGodot3d, jouerSurLeMoteur3d, type Entree3d, type Scenario3d } from '../aide-godot-jeux3d.js';

// La cible Godot, étape G5 (plan 2026-12-06-cibles-moteurs) : la physique sur Jolt — les corps, les véhicules, les
// personnages, les forces, « pousser », « conduire », « sans traverser les murs », « rayon depuis ». Les essais qui
// lancent Godot jouent le même scénario sur le moteur de Humalis (dans Node, avec Jolt en WebAssembly, du cache de
// Humalis) et dans Godot (Jolt natif), et comparent les trajectoires. L'écart est borné ; chaque borne est écrite là
// où elle est posée, avec sa raison.
//
// Pourquoi les trajectoires ne sont pas identiques au bit près, comme les places de G4 :
// - Jolt n'est déterministe que dans une même construction : JoltPhysics.js (WebAssembly) et le Jolt de Godot 4.6
//   (natif, arm64) sont deux constructions ; un écart d'un bit grandit dans un empilement qui tombe ;
// - Godot ne montre ni le véhicule de Jolt (VehicleConstraint et son contrôleur à roues), ni son personnage virtuel :
//   le véhicule de Godot porte la suspension, et humalis_physique.gd y ajoute le moteur, l'embrayage, la boîte et les
//   pneus de Jolt (mêmes équations, mêmes réglages), résolus avant chaque pas au lieu de l'être dans le solveur de
//   Jolt ; le personnage glisse par move_and_slide et monte les marches comme celui de Jolt.

const EXEMPLES = new URL('../../exemples/jeux/', import.meta.url).pathname;
const GARAGE = readFileSync(join(EXEMPLES, 'garage/garage.humalis'), 'utf8');
const ESCALIER = readFileSync(join(EXEMPLES, 'escalier/escalier.humalis'), 'utf8');
const godot = process.env.HUMALIS_GODOT;
const avecGodot = Boolean(godot && existsSync(godot));

const compile = (source: string) => {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return application!;
};
const lire = (dossier: string, chemins: string[]) => new Map(chemins.map((c) => [c, readFileSync(join(EXEMPLES, dossier, c)).toString('base64')] as const));
const medias = (dossier: string, chemins: string[]): Map<string, InfoMedia> => new Map([...lire(dossier, chemins)].map(([c, contenu]) => [c, { octets: contenu.length, contenu }]));
const projetGarage = () => genererProjetGodot(compile(GARAGE), { nom: 'garage', source: 'garage.humalis', medias: medias('garage', ['choc.wav']), fichiers3d: lire('garage', ['voiture.glb', 'bras.glb']) });
const projetEscalier = () => genererProjetGodot(compile(ESCALIER), { nom: 'escalier', source: 'escalier.humalis' });

// ─── Le projet produit ────────────────────────────────────────────────────

describe('cible Godot — la physique (G5) : le projet produit', () => {
  it('le garage : plus aucun avertissement de physique ; le moteur de la physique, Jolt réglé comme le moteur de Humalis', () => {
    const { fichiers, diagnostics } = projetGarage();
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const dits = diagnostics.map((d) => `${d.ligne} ${d.message}`);
    expect(dits.filter((d) => /physique|G5|véhicule|traverser|vitesse de|pousser|conduire/.test(d))).toEqual([]);
    // Restent le son placé (G6) et le fanion écrit à la main.
    expect(dits.some((d) => d.startsWith('65 « jouer le son … depuis … »'))).toBe(true);
    expect(dits.some((d) => d.startsWith('40 le dessin écrit à la main « Fanion »'))).toBe(true);
    expect(fichiers.has('humalis_physique.gd')).toBe(true);
    const projet = fichiers.get('project.godot')!;
    expect(projet).toContain('3d/physics_engine="Jolt Physics"');
    expect(projet).toContain('jolt_physics_3d/collisions/collision_margin_fraction=0.25');
    const jeu = fichiers.get('jeu.gd')!;
    expect(jeu).toContain('_jeu.allumer_physique(func(): return 9.81)');
    expect(jeu).toMatch(/func _physics_process\(_delta: float\) -> void:\n\tif _jeu\.attendre_premier_pas\(\):\n\t\treturn\n\t_jeu\.avancer\(\)/);
    expect(jeu).toContain('_jeu.avancer_physique()');
    expect(jeu).toMatch(/voiture = _jeu\.relire\(voiture, \["x", "y", "z", "rotation"\]\)/);
    expect(jeu).toMatch(/caisses = _jeu\.relire_liste\(caisses, \["x", "y", "z"\]\)/);
    expect(jeu).toContain('_jeu.conduire(voiture, gaz, volant, freinage)');
    expect(jeu).toContain('_jeu.vitesse_de(voiture)');
    expect(jeu).toContain('_jeu.collision_3d(voiture, mur)');
    expect(jeu).toMatch(/_jeu\.pousser\(caisse, 0\.0, 6\.0, 0\.0\)/);
    // Le véhicule : sa masse, ses roues ; les caisses : leur masse, leur rebond, leur frottement ; la caméra ne traverse pas les murs.
    expect(jeu).toMatch(/"forme": "vehicule", "modele": "res:\/\/modeles\/voiture\.glb", [^\n]*"ph": "mobile", "k": "\d+", "masse": 1200\.0, "roues": 4, "rayon_roues": 0\.35/);
    expect(jeu).toMatch(/"forme": "cube", [^\n]*"materiau": "bois", [^\n]*"ph": "mobile", "k": "\d+", "masse": 15\.0, "rebond": 0\.2, "frottement": 0\.8/);
    expect(jeu).toContain('"sans_traverser": true');
    // Le sol et le mur, écrits dans principale.tscn, gardent leurs valeurs dans _formes : leur corps en est fait.
    expect(jeu).toMatch(/"forme": "plan", [^\n]*"ph": "fixe", [^\n]*"fixe": true\}\)  # écrite dans principale\.tscn/);
  });

  it('l’escalier : le personnage, « deplacer », « pousser » un personnage, une force, « rayon depuis »', () => {
    const { fichiers, diagnostics } = projetEscalier();
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(diagnostics.filter((d) => /physique|G5|personnage|rayon/.test(d.message))).toEqual([]);
    const jeu = fichiers.get('jeu.gd')!;
    expect(jeu).toContain('"forme": "personnage", "x": H.champ(heros, "x"), "y": H.champ(heros, "y"), "z": H.champ(heros, "z"), "hauteur": 1.8, "ph": "mobile", "k": "26"}');
    expect(jeu).toContain('_jeu.deplacer_personnage(heros, dx, 0.0, dz)');
    expect(jeu).toContain('_jeu.pousser(heros, 0.0, 5.0, 0.0)');
    expect(jeu).toContain('_jeu.appliquer_force(balle, -4.0, 0.0, 0.0)');
    expect(jeu).toContain('_jeu.rayon(heros, 0.0, -1.0, 0.0, 5.0)');
    expect(jeu).toMatch(/heros = _jeu\.relire\(heros, \["x", "y", "z", "auSol"\]\)/);
    expect(jeu).toMatch(/balle = _jeu\.relire\(balle, \["x", "y", "z", "vitesseX", "vitesseY", "vitesseZ"\]\)/);
  });
});

// ─── Les trajectoires, contre le moteur de Humalis ───────────────────────

type Forme = { g: string; m: (number | string)[] };
type Releve = { formes: Forme[]; camera?: { m: (number | string)[] }; variables?: Record<string, unknown> };

/** La transformation d'une forme : ses colonnes x, y, z et sa place (le web range une matrice 4 × 4, Godot ses 12 nombres). */
function colonnes(f: Forme, cote: 'web' | 'godot'): number[][] {
  const m = f.m.map(Number);
  return cote === 'web' ? [[m[0]!, m[1]!, m[2]!], [m[4]!, m[5]!, m[6]!], [m[8]!, m[9]!, m[10]!], [m[12]!, m[13]!, m[14]!]] : [[m[0]!, m[1]!, m[2]!], [m[3]!, m[4]!, m[5]!], [m[6]!, m[7]!, m[8]!], [m[9]!, m[10]!, m[11]!]];
}
const formes = (r: Releve, genre: string) => r.formes.filter((f) => f.g === genre);
const place = (f: Forme, cote: 'web' | 'godot') => colonnes(f, cote)[3]!;
/** Le cap (en degrés) : l'angle de l'avant (+z) autour de y. */
const cap = (f: Forme, cote: 'web' | 'godot') => {
  const z = colonnes(f, cote)[2]!;
  return (Math.atan2(z[0]!, z[2]!) * 180) / Math.PI;
};
const distance = (a: number[], b: number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);
const ecartAngle = (a: number, b: number) => Math.abs(((((a - b) % 360) + 540) % 360) - 180);
const resume = (cote: 'web' | 'godot') => (r: Releve) => ({ formes: r.formes.filter((f) => ['vehicule', 'cube', 'sphere'].includes(f.g)).map((f) => ({ g: f.g, place: place(f, cote), cap: cap(f, cote) })), variables: r.variables });

/** Joue le même scénario, physique allumée, sur le moteur de Humalis et dans Godot. */
function jouerLesDeux(nom: string, source: string, projet: Map<string, string>, couche: string, scenario: Scenario3d & { largeur: number; hauteur: number }, etiquette: string) {
  const racine = mkdtempSync(join(tmpdir(), 'humalis-godot-g5-'));
  try {
    const web = genererProjetMoteur(compile(source), { nom, source: `${nom}.humalis` });
    const reference = jouerSurLeMoteur3d(web, join(racine, 'web'), couche, { ...scenario, physique: true }) as Releve[];
    expect(importerProjet(godot!, projet, join(racine, 'godot'))).toBe(0);
    const joue = jouerDansGodot3d(godot!, join(racine, 'godot'), { ...scenario, physique: true }) as unknown as Releve[];
    expect(joue).toHaveLength(scenario.images);
    // Les trajectoires relevées des deux côtés, gardées pour le compte rendu quand HUMALIS_TRAJECTOIRES est donné.
    if (process.env.HUMALIS_TRAJECTOIRES) {
      mkdirSync(process.env.HUMALIS_TRAJECTOIRES, { recursive: true });
      writeFileSync(join(process.env.HUMALIS_TRAJECTOIRES, `${etiquette}.json`), JSON.stringify({ web: reference.map(resume('web')), godot: joue.map(resume('godot')) }));
    }
    return { reference, joue };
  } finally {
    rmSync(racine, { recursive: true, force: true });
  }
}

/** La vitesse (km/h) de la première forme d'un genre, entre deux images. */
const kmh = (rs: Releve[], k: number, genre: string, cote: 'web' | 'godot') => distance(place(formes(rs[k]!, genre)[0]!, cote), place(formes(rs[k - 1]!, genre)[0]!, cote)) * 60 * 3.6;

/** Les écarts les plus grands d'un essai, écrits quand HUMALIS_TRAJECTOIRES est donné (pour le compte rendu). */
const mesures: Record<string, number> = {};
const noter = (nom: string, valeur: number) => {
  mesures[nom] = Math.max(mesures[nom] ?? 0, valeur);
  return valeur;
};
const ecrireMesures = (etiquette: string) => {
  if (process.env.HUMALIS_TRAJECTOIRES) writeFileSync(join(process.env.HUMALIS_TRAJECTOIRES, `${etiquette}-ecarts.json`), JSON.stringify(mesures, null, 2));
};

const touche = (image: number, nom: 'gauche' | 'droite' | 'haut' | 'bas' | 'espace', fin?: number): Entree3d[] => [{ image, genre: 'appuyer', touche: nom }, ...(fin !== undefined ? [{ image: fin, genre: 'relacher' as const, touche: nom }] : [])];

describe('cible Godot — la physique (G5) : le garage, contre le moteur de Humalis', () => {
  it.skipIf(!avecGodot)('la voiture recule et heurte le mur : même trajectoire, même choc, même place d’arrêt ; les caisses tombent et s’arrêtent au même endroit', () => {
    const { reference, joue } = jouerLesDeux('garage', GARAGE, projetGarage().fichiers, 'src/couches/garage.js', {
      images: 300, largeur: 800, hauteur: 500, variables: ['heurts', 'contre_le_mur'], entrees: touche(30, 'bas'),
    }, 'garage-recule-jusquau-mur');
    let premierWeb = -1;
    let premierGodot = -1;
    for (let k = 0; k < 300; k++) {
      const w = place(formes(reference[k]!, 'vehicule')[0]!, 'web');
      const g = place(formes(joue[k]!, 'vehicule')[0]!, 'godot');
      // La trajectoire : à 1,3 m près en z, à 2 cm près en x. Au démarrage, les roues de Jolt patinent davantage (son
      // moteur monte à 3 150 tours à 18 km/h, celui de Godot à 2 300) : leur pneu, au-delà de 20 % de glissement, tient
      // 1,0 au lieu de 1,2 ; la voiture de Godot prend jusqu'à 1,2 m d'avance pendant les deux premières secondes, puis
      // les vitesses se rejoignent (36,7 et 36,8 km/h à l'image 150).
      expect(noter('recul z', Math.abs(w[2]! - g[2]!)), `z à l'image ${k}`).toBeLessThan(1.3);
      expect(noter('recul x', Math.abs(w[0]! - g[0]!)), `x à l'image ${k}`).toBeLessThan(0.02);
      // La hauteur : la suspension de Jolt s'enfonce de 9,8 cm sous la voiture, celle de Godot de 11 cm (un ressort de
      // 1,5 Hz sur un quart de la masse ; Jolt y compte la masse que voit chaque roue) : à 3 cm près.
      // Hors du choc lui-même (les deux voitures ne touchent pas le mur à la même image, et la caisse s'y cabre).
      if (k > 20 && (k < 140 || k > 200)) expect(noter('recul y', Math.abs(w[1]! - g[1]!)), `y à l'image ${k}`).toBeLessThan(0.03);
      if (premierWeb < 0 && w[2]! < -11.4) premierWeb = k;
      if (premierGodot < 0 && g[2]! < -11.4) premierGodot = k;
    }
    // Le choc contre le mur : à 10 images près (l'avance prise au démarrage) ; le heurt est compté une fois, au choc.
    expect(premierWeb).toBeGreaterThan(100);
    expect(Math.abs(premierWeb - premierGodot)).toBeLessThanOrEqual(10);
    expect(joue[premierGodot - 10]!.variables!.heurts).toBe(0);
    expect(joue[299]!.variables!.heurts).toBe(1);
    // La caméra qui suit, « sans traverser les murs » : la voiture contre le mur, l'œil reste devant lui (le mur va de
    // z = -14,5 à -13,5), des deux côtés. Aux images où les deux voitures sont à 30 cm l'une de l'autre (avant
    // l'avance du démarrage, puis arrêtées contre le mur), l'œil est à 30 cm près du même endroit par rapport à la
    // voiture. Pendant la seconde du choc, l'œil lissé rattrape une voiture arrêtée à une image différente : non comparé.
    let comparees = 0;
    for (let k = 0; k < 300; k++) {
      if (k >= 140 && k < 220) continue;
      if (distance(place(formes(reference[k]!, 'vehicule')[0]!, 'web'), place(formes(joue[k]!, 'vehicule')[0]!, 'godot')) > 0.3) continue;
      comparees++;
      const oeilWeb = (reference[k] as unknown as { camera: { oeil: number[] } }).camera.oeil;
      const oeilGodot = joue[k]!.camera!.m.map(Number).slice(9, 12);
      const w = place(formes(reference[k]!, 'vehicule')[0]!, 'web');
      const g = place(formes(joue[k]!, 'vehicule')[0]!, 'godot');
      expect(noter('recul œil', distance(oeilWeb.map((v, i) => v - w[i]!), oeilGodot.map((v, i) => v - g[i]!))), `l'œil à l'image ${k}`).toBeLessThan(0.3);
    }
    expect(comparees).toBeGreaterThan(100);
    expect((reference[299] as unknown as { camera: { oeil: number[] } }).camera.oeil[2]).toBeGreaterThan(-13.5);
    expect(Number(joue[299]!.camera!.m[11])).toBeGreaterThan(-13.5);
    // L'arrêt contre le mur : à 3 cm près.
    expect(noter('arrêt contre le mur', distance(place(formes(reference[299]!, 'vehicule')[0]!, 'web'), place(formes(joue[299]!, 'vehicule')[0]!, 'godot')))).toBeLessThan(0.03);
    // Les caisses (les cubes 1 à 4, dans l'ordre du dessin) tombent, se posent et s'arrêtent. Celle du bas, celle du
    // milieu et celle de côté : à 3 cm près. Celle du haut tombe de 6 m sur une pile décalée de 10 à 20 cm : elle s'y
    // pose ou en glisse selon un écart de l'ordre du millimètre (un équilibre instable : le moteur de Humalis et Godot
    // n'ont pas la même construction de Jolt) ; elle doit seulement se poser, sur la pile ou au sol, près d'elle.
    const caissesWeb = formes(reference[299]!, 'cube').slice(1, 5);
    const caissesGodot = formes(joue[299]!, 'cube').slice(1, 5);
    for (const i of [0, 1, 3]) expect(noter('caisses posées', distance(place(caissesWeb[i]!, 'web'), place(caissesGodot[i]!, 'godot'))), `caisse ${i}`).toBeLessThan(0.03);
    for (const [c, cote] of [[caissesWeb[2]!, 'web'], [caissesGodot[2]!, 'godot']] as const) {
      const p = place(c, cote);
      expect(p[1]).toBeGreaterThan(0.45);
      expect(p[1]).toBeLessThan(2.6);
      expect(Math.hypot(p[0]!, p[2]! - 9)).toBeLessThan(3);
    }
    noter('choc (images)', Math.abs(premierWeb - premierGodot));
    ecrireMesures('garage-recule-jusquau-mur');
  }, 600_000);

  it.skipIf(!avecGodot)('la voiture avance et tourne par petites touches : même vitesse, même cap ; elle pousse la caisse qu’elle rencontre', () => {
    const entrees: Entree3d[] = [...touche(30, 'haut'), ...[90, 130, 170, 210].flatMap((d) => touche(d, 'droite', d + 6))];
    const { reference, joue } = jouerLesDeux('garage', GARAGE, projetGarage().fichiers, 'src/couches/garage.js', { images: 240, largeur: 800, hauteur: 500, entrees }, 'garage-avance-et-tourne');
    for (let k = 1; k < 240; k++) {
      const w = formes(reference[k]!, 'vehicule')[0]!;
      const g = formes(joue[k]!, 'vehicule')[0]!;
      // Le cap : à 1° près (le volant donne le même angle, les pneus tiennent de la même façon).
      expect(noter('virage cap', ecartAngle(cap(w, 'web'), cap(g, 'godot'))), `cap à l'image ${k}`).toBeLessThan(1);
      // La vitesse : à 5 km/h près. Au démarrage, les roues de Jolt patinent davantage (le pneu y est résolu avec la
      // suspension, dans le solveur de Jolt) : la voiture de Godot prend jusqu'à 1,1 m d'avance en 2 s, puis la reperd.
      if (k > 3) expect(noter('virage km/h', Math.abs(kmh(reference, k, 'vehicule', 'web') - kmh(joue, k, 'vehicule', 'godot'))), `vitesse à l'image ${k}`).toBeLessThan(5);
      expect(noter('virage place', distance(place(w, 'web'), place(g, 'godot'))), `place à l'image ${k}`).toBeLessThan(1.2);
    }
    ecrireMesures('garage-avance-et-tourne');
  }, 600_000);
});

describe('cible Godot — la physique (G5) : « pousser », contre le moteur de Humalis', () => {
  it.skipIf(!avecGodot)('le doigt sur la boule du garage : chaque caisse est poussée de 6 m/s vers le haut, monte et retombe', () => {
    // La boule (3, 1, -4) est à gauche de l'écran, la caméra derrière la voiture : un clic à (30, 298).
    const entrees: Entree3d[] = [{ image: 90, genre: 'poser', x: 30, y: 298 }, { image: 92, genre: 'lever', x: 30, y: 298 }];
    const { reference, joue } = jouerLesDeux('garage', GARAGE, projetGarage().fichiers, 'src/couches/garage.js', { images: 240, largeur: 800, hauteur: 500, entrees }, 'garage-pousser');
    const hauteurs = (rs: Releve[], cote: 'web' | 'godot') => [0, 1, 3].map((i) => Math.max(...rs.map((r) => place(formes(r, 'cube').slice(1, 5)[i]!, cote)[1]!)));
    // Les caisses du bas, du milieu et de côté : poussées de 6 m/s, elles montent de 1,8 m au-dessus de leur place
    // (6² / 2g) ; la plus haute place atteinte, à 5 cm près ; leur place à chaque image, à 15 cm près (elles se cognent
    // en l'air, puis retombent sur le sol et l'une sur l'autre).
    const hw = hauteurs(reference, 'web');
    const hg = hauteurs(joue, 'godot');
    hw.forEach((h, i) => {
      expect(h, `caisse ${i}`).toBeGreaterThan(1.9);
      expect(noter('pousser : hauteur atteinte', Math.abs(h - hg[i]!)), `caisse ${i}`).toBeLessThan(0.05);
    });
    for (let k = 0; k < 240; k++) {
      for (const i of [0, 1, 3]) {
        const w = place(formes(reference[k]!, 'cube').slice(1, 5)[i]!, 'web');
        const g = place(formes(joue[k]!, 'cube').slice(1, 5)[i]!, 'godot');
        expect(noter('pousser : caisses', distance(w, g)), `caisse ${i} à l'image ${k}`).toBeLessThan(0.15);
      }
    }
    ecrireMesures('garage-pousser');
  }, 600_000);
});

describe('cible Godot — la physique (G5) : l’escalier, contre le moteur de Humalis', () => {
  it.skipIf(!avecGodot)('le personnage marche, monte les marches, saute, longe le palier et en tombe ; la balle roule au vent jusqu’au mur ; le rayon sous ses pieds', () => {
    const entrees: Entree3d[] = [...touche(20, 'haut', 200), ...touche(120, 'espace', 126), ...touche(210, 'gauche', 260)];
    const { reference, joue } = jouerLesDeux('escalier', ESCALIER, projetEscalier().fichiers, 'src/couches/escalier.js', { images: 300, largeur: 800, hauteur: 500, entrees, variables: ['altitude', 'hauteur'] }, 'escalier');
    for (let k = 0; k < 300; k++) {
      // Le personnage (le cube dessiné à sa place, le dernier cube de la scène).
      const w = place(formes(reference[k]!, 'cube').at(-1)!, 'web');
      const g = place(formes(joue[k]!, 'cube').at(-1)!, 'godot');
      // Sur le plat, la même place (à 1 cm près). Dans l'escalier, à 10 cm près : le personnage de Jolt monte une marche
      // dans son pas même (CharacterVirtual::WalkStairs), celui de Godot glisse, puis monte de la même façon
      // (_monter_une_marche) à une image près. En quittant le palier, à 20 cm près : le personnage de Jolt reste collé
      // au sol jusqu'à 50 cm sous lui (StickToFloor) un peu plus longtemps que celui de Godot (floor_snap_length).
      const borne = k < 110 ? 0.01 : k < 245 ? 0.1 : 0.2;
      expect(noter(k < 110 ? 'personnage, sur le plat' : k < 245 ? 'personnage, escalier et palier' : 'personnage, chute du palier', distance(w, g)), `le personnage à l'image ${k}`).toBeLessThan(borne);
      // La balle, poussée par le vent (une force) contre le mur : à 40 cm près pendant qu'elle roule et heurte le
      // personnage qui passe, à 5 cm près une fois posée contre le mur (après l'image 260).
      const bw = place(formes(reference[k]!, 'sphere')[0]!, 'web');
      const bg = place(formes(joue[k]!, 'sphere')[0]!, 'godot');
      expect(noter(k < 260 ? 'balle qui roule' : 'balle arrêtée', distance(bw, bg)), `la balle à l'image ${k}`).toBeLessThan(k < 260 ? 0.4 : 0.05);
      // La caméra qui suit le personnage, sans traverser le mur de côté : au même endroit par rapport à lui, à 15 cm près.
      const oeilWeb = (reference[k] as unknown as { camera: { oeil: number[] } }).camera.oeil;
      const oeilGodot = joue[k]!.camera!.m.map(Number).slice(9, 12);
      expect(noter('œil', distance(oeilWeb.map((v, i) => v - w[i]!), oeilGodot.map((v, i) => v - g[i]!))), `l'œil à l'image ${k}`).toBeLessThan(0.15);
      // Le rayon depuis les pieds vers le bas : 0 cm au sol, sur les marches et le palier ; en tombant du palier, la
      // hauteur au-dessus du sol (elle suit l'altitude).
      const v = joue[k]!.variables as { altitude: number; hauteur: number };
      if (k < 110 || (k > 165 && k < 235) || k > 285) expect(v.hauteur, `le rayon à l'image ${k}`).toBe(0);
      if (k > 250 && k < 280) expect(v.hauteur, `le rayon à l'image ${k}`).toBe(v.altitude);
    }
    // Le saut (au sol, espace) : le personnage est monté au-dessus des marches (altitude plus de 1,5 m).
    expect(Math.max(...joue.map((r) => (r.variables as { altitude: number }).altitude))).toBeGreaterThan(150);
    ecrireMesures('escalier');
  }, 600_000);
});

// ─── G5 est terminée quand la voiture du garage roule et heurte le mur dans Godot comme sur le web ─────────
// Avec HUMALIS_GODOT_FENETRE=1, le garage est joué dans une vraie fenêtre de Godot (rendu par la carte graphique) ;
// les captures vont dans HUMALIS_CAPTURES (sinon un dossier temporaire), et, avec HUMALIS_TRAJECTOIRES, les
// trajectoires relevées des deux côtés.

describe('cible Godot — la physique (G5) : le garage dans une vraie fenêtre de Godot', () => {
  it.skipIf(!avecGodot || process.env.HUMALIS_GODOT_FENETRE !== '1')('la voiture recule, heurte le mur et s’y arrête, comme sur le moteur de Humalis ; captures', () => {
    const captures = join(process.env.HUMALIS_CAPTURES ?? mkdtempSync(join(tmpdir(), 'humalis-godot-g5-captures-')), 'garage-mur');
    mkdirSync(captures, { recursive: true });
    const images = [0, 60, 120, 150, 160, 170, 200, 299];
    const { reference, joue } = jouerLesDeux('garage', GARAGE, projetGarage().fichiers, 'src/couches/garage.js', {
      images: 300, largeur: 800, hauteur: 500, fenetre: true, captures: images, dossierCaptures: captures, variables: ['heurts', 'kmh'], entrees: touche(30, 'bas'),
    }, 'garage-fenetre');
    for (const k of images) expect(existsSync(join(captures, `image-${String(k).padStart(4, '0')}.png`)), `capture ${k}`).toBe(true);
    // Les mêmes bornes que l'essai sans fenêtre.
    for (let k = 0; k < 300; k++) {
      const w = place(formes(reference[k]!, 'vehicule')[0]!, 'web');
      const g = place(formes(joue[k]!, 'vehicule')[0]!, 'godot');
      expect(Math.abs(w[2]! - g[2]!), `z à l'image ${k}`).toBeLessThan(1.3);
      expect(Math.abs(w[0]! - g[0]!), `x à l'image ${k}`).toBeLessThan(0.02);
    }
    expect(joue[299]!.variables!.heurts).toBe(1);
    expect(distance(place(formes(reference[299]!, 'vehicule')[0]!, 'web'), place(formes(joue[299]!, 'vehicule')[0]!, 'godot'))).toBeLessThan(0.03);
  }, 600_000);
});
