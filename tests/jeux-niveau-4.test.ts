// Le niveau 4 des jeux, la physique 3d (plan 2026-12-01-jeux-niveaux-2-3, phrases 32 à 41, Jolt) : la lecture, l'analyse,
// le pas et la relecture des corps écrits en tête de « a chaque image », et ce que chaque cible produit (JoltPhysics.js
// pour le web, la couche C sur les sources de Jolt pour Apple et Android, JoltPhysicsSharp pour Windows).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { programme, erreurs } from './analyse/aide.js';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { PHYSIQUE_JS } from '../src/cibles/commun/physique-web.js';
import { PHYSIQUE_CPP, PHYSIQUE_H, PHYSIQUE_JNI_CPP, emploieLaPhysique } from '../src/cibles/commun/physique-natif.js';
import type { FormeRI, SceneRI } from '../src/ri/jeux.js';
import type { NoeudVue } from '../src/ri/types.js';

const lire = (chemin: string) => readFileSync(new URL(`../exemples/jeux/${chemin}`, import.meta.url), 'utf8');
const GARAGE = lire('garage/garage.humalis');
const ESCALIER = lire('escalier/escalier.humalis');
const tout = (f: Map<string, string>) => [...f.values()].join('\n');

/** Une page avec une scène 3d : les lignes de la scène (« >> »), puis celles de « a chaque image » (« >> » aussi). */
const page = (scene: string[], image: string[] = [], variables: string[] = []) =>
  programme(
    'page "p" :',
    '>variable caisse = fiche avec x 0 et y 3 et z 0',
    '>variable voiture = fiche avec x 0 et y 0 et z 0 et largeur 2 et hauteur 1,4 et profondeur 4 et rotation 0',
    '>variable heros = fiche avec x 0 et y 0 et z 4 et au_sol faux',
    ...variables,
    '>titre "P"',
    '>scene 3d "s" de 10 par 10 avec description "s" :',
    ...scene,
    ...(image.length ? ['>a chaque image :', ...image] : []),
  );

function formes(corps: NoeudVue[]): FormeRI[] {
  return corps.flatMap((n) => (n.type === 'forme' ? [n] : n.type === 'repetition' ? formes(n.corps) : n.type === 'condition' ? [...formes(n.alors), ...formes(n.sinon)] : []));
}

describe('jeux, niveau 4 — la lecture et l’analyse', () => {
  it('les exemples du garage et de l’escalier passent sans remarque', () => {
    expect(erreurs(GARAGE)).toEqual([]);
    expect(erreurs(ESCALIER)).toEqual([]);
  });

  it('chaque phrase se lit (32 à 41)', () => {
    const p = page(
      [
        '>>camera qui suit voiture a 7 metres derriere sans traverser les murs',
        '>>plan a 0, 0, 0 de 40 par 40 avec rebond 0,1 et frottement 0,9',
        '>>cube a caisse.x, caisse.y, caisse.z de 1 par 1 par 1 avec masse 10 et rebond 0,3 et frottement 0,8',
        '>>vehicule a voiture.x, voiture.y, voiture.z avec modele "voiture.glb" et masse 1200 et 4 roues de rayon 0,35',
        '>>personnage a heros.x, heros.y, heros.z de 1,8 metres',
      ],
      [
        '>>pousser caisse de 0, 6, 0',
        '>>appliquer une force de 0, 0, -20 a caisse',
        '>>conduire voiture avec acceleration 1 et direction -0,5 et frein 0',
        '>>deplacer heros de 2 * ecart, 0, 0',
        '>>variable v = vitesse de caisse',
        '>>variable sol = ce que touche le rayon depuis voiture vers 0, -1, 0 sur 2 metres',
        '>>si sol.touche est vrai et caisse touche voiture :',
        '>>>changer heros.x par sol.distance',
      ],
    );
    expect(erreurs(p)).toEqual([]);
    expect(erreurs(p.replace('scene 3d "s" de 10 par 10 avec description "s" :', 'scene 3d "s" de 10 par 10 avec description "s" et gravite 1,62 :'))).toEqual([]);
  });

  it('une forme avec masse a la place d’une fiche ; les nombres sont dans leurs bornes', () => {
    expect(erreurs(page(['>>cube a 0, 3, 0 de 1 par 1 par 1 avec masse 10']))[0]).toContain('Humalis réécrit sa place dans une fiche');
    expect(erreurs(page(['>>cube a caisse.x, caisse.y, caisse.z de 1 par 1 par 1 avec masse 0']))[0]).toContain('la masse est plus grande que 0');
    expect(erreurs(page(['>>cube a caisse.x, caisse.y, caisse.z de 1 par 1 par 1 avec masse 1 et rebond 2']))[0]).toContain('le rebond va de 0');
    expect(erreurs(page(['>>personnage a heros.x, heros.y, heros.z de 30 metres']))[0]).toContain('de 0,5 à 20 mètres');
    expect(erreurs(page(['>>cube a caisse.x, caisse.y, caisse.z de 1 par 1 par 1 avec masse 1', '>>sphere a caisse.x, caisse.y, caisse.z de rayon 1 avec masse 1']))[0]).toContain('porte déjà un corps');
    expect(erreurs(page(['>>vehicule a caisse.x, caisse.y, caisse.z avec masse 1200 et 4 roues de rayon 0,3']))[0]).toContain('sa largeur, sa hauteur et sa profondeur');
    expect(() => erreurs(page(['>>vehicule a voiture.x, voiture.y, voiture.z avec masse 1200 et 3 roues de rayon 0,3']))).toThrow('2, 4, 6 ou 8 roues');
    expect(() => erreurs(page(['>>plan a 0, 0, 0 de 4 par 4 avec masse 3']))).toThrow('ne se règle pas');
  });

  it('les phrases de la physique visent ce que la scène a, dans un événement', () => {
    const caisse = ['>>cube a caisse.x, caisse.y, caisse.z de 1 par 1 par 1 avec masse 10'];
    expect(erreurs(page(caisse, ['>>conduire voiture avec acceleration 1']))[0]).toContain('vise un véhicule');
    expect(erreurs(page(caisse, ['>>deplacer heros de 1, 0, 0']))[0]).toContain('vise un personnage');
    expect(erreurs(page(caisse, ['>>conduire voiture avec acceleration 3'])).join('\n')).toContain('l’accélération va de -1 à 1 : 3 n’en est pas une.');
    expect(erreurs(page(caisse, ['>>variable sol = ce que touche le rayon depuis caisse vers 0, 0, 0 sur 2 metres']))[0]).toContain('le rayon a une direction');
    expect(erreurs(programme('page "p" :', '>variable caisse = fiche avec x 0 et y 3 et z 0', '>titre "P"', '>bouton "b"', '>quand l\'utilisateur clique sur "b" :', '>>pousser caisse de 0, 1, 0'))[0]).toContain('la page n’en a pas');
  });
});

describe('jeux, niveau 4 — la représentation', () => {
  const app = compiler(GARAGE).application!;
  const ecran = app.ecrans[0]!;
  const scene = ecran.vue.find((n) => n.type === 'scene') as SceneRI;

  it('la scène a de la physique et sa gravité ; chaque forme solide a son rôle', () => {
    expect(scene).toMatchObject({ troisD: true, physique: true, gravite: { type: 'nombre', valeur: 9.81 } });
    const roles = formes(scene.corps).map((f) => `${f.genre}:${f.physique ?? '-'}`);
    expect(roles).toEqual(['poursuite:-', 'plan:fixe', 'cube:fixe', 'sphere:fixe', 'vehicule:mobile', 'cube:mobile', 'modele:fixe', 'cube:fixe', 'natif:-', 'soleil:-', 'lumiere:-', 'ambiante:-']);
    const vehicule = formes(scene.corps).find((f) => f.genre === 'vehicule')!;
    expect(vehicule).toMatchObject({ fichier: 'voiture.glb', roues: { nombre: 4, rayon: { type: 'nombre', valeur: 0.35 } }, masse: { type: 'nombre', valeur: 1200 } });
    // La caisse du véhicule : la boîte de sa fiche.
    expect(JSON.stringify(vehicule.largeur)).toContain('"champ":"largeur"');
    expect(formes(scene.corps).find((f) => f.genre === 'poursuite')!.sansTraverser).toBe(true);
  });

  it('a chaque image commence par le pas de la physique, puis relit chaque corps dans sa fiche', () => {
    const image = ecran.gestionnaires.find((g) => g.declencheur === 'image')!;
    const debut = JSON.stringify(image.actions.slice(0, 4));
    expect(image.actions[0]).toMatchObject({ type: 'physique', operation: 'avancer' });
    expect(debut).toMatch(/"operation":"corps","gauche":\{"type":"variable","nom":"voiture"\},"champs":\["x","y","z","rotation"\]/);
    expect(debut).toMatch(/"operation":"corps","gauche":\{"type":"variable","nom":"caisses"\},"champs":\["x","y","z"\],"liste":true/);
  });

  it('une forme dessinée près d’un corps le suit, sans être un obstacle', () => {
    const esc = compiler(ESCALIER).application!.ecrans[0]!;
    const s = esc.vue.find((n) => n.type === 'scene') as SceneRI;
    const cubes = formes(s.corps).filter((f) => f.genre === 'cube');
    // Le dernier cube se dessine à heros.y + 0,9 : il suit le personnage.
    expect(cubes.at(-1)!.physique).toBeUndefined();
    expect(cubes.slice(0, -1).every((f) => f.physique === 'fixe')).toBe(true);
    expect(JSON.stringify(esc.gestionnaires)).toMatch(/"champs":\["x","y","z","au_sol"\]/);
  });

  it('une page sans physique n’en a pas', () => {
    const n3 = compiler(readFileSync(new URL('./jeux/garage-niveau-3.humalis', import.meta.url), 'utf8')).application!;
    expect(emploieLaPhysique(n3)).toBe(false);
    expect(emploieLaPhysique(app)).toBe(true);
  });
});

describe('jeux, niveau 4 — le web (JoltPhysics.js)', () => {
  const app = compiler(GARAGE).application!;
  const fichiers = genererProjetMoteur(app, { nom: 'garage', source: 'garage.humalis' });

  it('humalis/physique.js est écrit, et le paquet jolt-physics ajouté', () => {
    expect(fichiers.get('src/humalis/physique.js')).toBe(PHYSIQUE_JS);
    expect(JSON.parse(fichiers.get('package.json')!).dependencies['jolt-physics']).toBe('1.1.2');
    expect(PHYSIQUE_JS).toContain("import('jolt-physics/wasm-compat')");
    expect(PHYSIQUE_JS).not.toContain('${');
  });

  it('la page avance, relit, conduit, et passe le monde à sa scène', () => {
    const code = [...fichiers].filter(([c]) => c.startsWith('src/couches/') && c.endsWith('.js')).map(([, t]) => t).join('\n');
    expect(code).toMatch(/jeuAvancer\(\);\s+voiture\.v = jeuCorps\(voiture\.v, \["x","y","z","rotation"\]\);\s+caisses\.v = jeuCorpsListe\(caisses\.v, \["x","y","z"\]\);/);
    expect(code).toContain('jeuConduire(voiture.v, gaz, volant, freinage);');
    expect(code).toContain('jeuPousser(caisse, 0, 6, 0);');
    expect(code).toContain('monde: mondePhysique(() => 9.81)');
    expect(code).toContain('{ g: "veh", x: voiture.v.x, y: voiture.v.y, z: voiture.v.z, l: voiture.v.largeur, h: voiture.v.hauteur, p: voiture.v.profondeur, m: "/modeles/voiture.glb.hmod"');
    expect(code).toContain('ph: "mobile", k: 37, ma: 15, rb: 0.2, fr: 0.8');
    expect(code).toContain('{ g: "suit", s: voiture.v, d: 7, ch: 60, st: true }');
  });

  it('« touche » devient un vrai contact quand les deux fiches sont des corps', () => {
    expect(fichiers.get('src/humalis/jeux.js')).toContain('const contact = contacts?.(a, b);');
    expect(PHYSIQUE_JS).toContain('definirContacts((a, b) => {');
  });
});

describe('jeux, niveau 4 — les applications natives', () => {
  const app = compiler(GARAGE).application!;
  const sources = new Map([['Jolt/Jolt.h', '// Jolt'], ['Jolt/Core/Core.cpp', '// Jolt']]);

  it('la couche C : un en-tête, Jolt derrière, et un verrou pour les deux fils d’Android', () => {
    expect(PHYSIQUE_H).toContain('int hp_corps(double x, double y, double z, double *etat);');
    expect(PHYSIQUE_CPP).toContain('#include <Jolt/Physics/Vehicle/WheeledVehicleController.h>');
    expect(PHYSIQUE_CPP).toContain('#define VERROU std::lock_guard<std::recursive_mutex> garde(verrou())');
    // 18 fonctions de la physique, hp_occlusion (le son 3d, niveau 5G) et hp_zones_non_chargees (les zones, niveau 5E).
    expect(PHYSIQUE_CPP.match(/\n  VERROU;/g)!.length).toBe(20);
    expect(PHYSIQUE_JNI_CPP).toContain('env->FindClass("CLASSE_HUMALIS")');
  });

  it('Apple : Physique.swift, le paquet local JoltHumalis avec les sources de Jolt, et les formes qui portent leur rôle', async () => {
    const { genererProjetApple } = await import('../src/cibles/apple/projet.js');
    const { fichiers, diagnostics } = genererProjetApple(app, { nom: 'garage', source: 'garage.humalis', jolt: sources });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const code = tout(fichiers);
    expect([...fichiers.keys()].some((c) => c.endsWith('Humalis/Physique.swift'))).toBe(true);
    expect(fichiers.get('JoltHumalis/Package.swift')).toContain('publicHeadersPath: "include"');
    expect(fichiers.get('JoltHumalis/Sources/JoltHumalis/Jolt/Core/Core.cpp')).toBe('// Jolt');
    expect(fichiers.get('JoltHumalis/Sources/JoltHumalis/include/physique_humalis.h')).toBe(PHYSIQUE_H);
    expect(fichiers.get('garage.xcodeproj/project.pbxproj') ?? [...fichiers].find(([c]) => c.endsWith('.pbxproj'))![1]).toContain('isa = XCLocalSwiftPackageReference;\n\t\t\trelativePath = JoltHumalis;');
    expect(code).toContain('PhysiqueHumalis.avancer()');
    expect(code).toMatch(/voiture = PhysiqueHumalis\.relire\(voiture, voiture\.x, voiture\.y, voiture\.z\) \{ f, e in f\.x = e\[0\]; f\.y = e\[1\]; f\.z = e\[2\]; f\.rotation = e\[6\] \}/);
    expect(code).toContain('caisses = caisses.map { ficheHumalis in PhysiqueHumalis.relire(ficheHumalis, ficheHumalis.x, ficheHumalis.y, ficheHumalis.z)');
    expect(code).toContain('PhysiqueHumalis.conduire(voiture.x, voiture.y, voiture.z, gaz, volant, freinage)');
    expect(code).toContain('physique: { MondePhysiqueHumalis() }, gravite: { 9.81 }');
    expect(code).toMatch(/Forme3dJeu\(genre: "veh", x: voiture\.x, y: voiture\.y, z: voiture\.z, l: voiture\.largeur, h: voiture\.hauteur, p: voiture\.profondeur, modele: "voiture\.glb\.hmod", animation: "rouler", ph: 1, k: 35, masse: 1200, roues: 4, rayonRoues: 0\.35\)/);
  });

  it('Apple : la caméra suit une fiche 3d sans largeur ni hauteur (le personnage de l’escalier n’a que x, y, z)', async () => {
    const { genererProjetApple } = await import('../src/cibles/apple/projet.js');
    const escalier = compiler(ESCALIER).application!;
    const { fichiers, diagnostics } = genererProjetApple(escalier, { nom: 'escalier', source: 'escalier.humalis', jolt: sources });
    expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    expect(tout(fichiers)).toMatch(/suivi: BoiteJeu\(x: heros\.x, y: heros\.y, largeur: 0, hauteur: 0, z: heros\.z\)/);
  });

  it('Android : Physique.kt, la couche C et Jolt compilés par CMake, le lien JNI vers la classe du paquet', async () => {
    const { genererProjetAndroid } = await import('../src/cibles/android/projet.js');
    const { fichiers, diagnostics } = genererProjetAndroid(app, { nom: 'garage', source: 'garage.humalis', jolt: sources });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const code = tout(fichiers);
    expect([...fichiers.keys()].some((c) => c.endsWith('/Physique.kt'))).toBe(true);
    expect(fichiers.get('app/src/main/cpp/CMakeLists.txt')).toContain('add_library(physiquehumalis SHARED');
    expect(fichiers.get('app/src/main/cpp/Jolt/Core/Core.cpp')).toBe('// Jolt');
    expect(fichiers.get('app/src/main/cpp/physique_jni.cpp')).toMatch(/FindClass\("[a-z_/]+\/PhysiqueNatif"\)/);
    expect(fichiers.get('app/build.gradle.kts')).toContain('path = file("src/main/cpp/CMakeLists.txt")');
    expect(fichiers.get('app/build.gradle.kts')).toContain('ndkVersion = "27.1.12297006"');
    expect(code).toContain('PhysiqueHumalis.relireListe(caisses, listOf("x", "y", "z"))');
    expect(code).toContain('physique = { MondePhysiqueHumalis() }');
  });

  it('Windows : Physique.cs et le paquet JoltPhysicsSharp', async () => {
    const { genererProjetWindows } = await import('../src/cibles/windows/projet.js');
    const { fichiers, diagnostics } = genererProjetWindows(app, { nom: 'garage', source: 'garage.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const code = tout(fichiers);
    expect([...fichiers.keys()].some((c) => c.endsWith('Humalis/Physique.cs'))).toBe(true);
    expect(code).toContain('<PackageReference Include="JoltPhysicsSharp" Version="2.30.0" />');
    expect(code).toContain('static MondePhysiqueHumalis() => Foundation.Init(false);');
    expect(code).toContain('voiture.Ecrire(PhysiqueHumalis.Relire(voiture.Lire(), new[] { "x", "y", "z", "rotation" }));');
    expect(code).toContain('physique: () => new MondePhysiqueHumalis(), gravite: () => 9.81');
  });

  it('une page sans physique n’apporte ni Jolt, ni paquet', async () => {
    const n3 = compiler(readFileSync(new URL('./jeux/garage-niveau-3.humalis', import.meta.url), 'utf8')).application!;
    const { genererProjetWindows } = await import('../src/cibles/windows/projet.js');
    expect(tout(genererProjetWindows(n3, { nom: 'g', source: 'g.humalis' }).fichiers)).not.toContain('JoltPhysicsSharp');
    expect(JSON.parse(genererProjetMoteur(n3, { nom: 'g', source: 'g.humalis' }).get('package.json')!).dependencies?.['jolt-physics']).toBeUndefined();
  });
});
