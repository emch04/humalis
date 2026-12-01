// Le niveau 3 des jeux, la 3d (plan 2026-12-01-jeux-niveaux-2-3, phrases 19 à 30) : la lecture, l'analyse, la
// représentation, les modèles glTF convertis, le moteur web (WebGL 2), Metal pour Apple, et les refus d'Android et
// de Windows en attendant leur tour.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { programme, erreurs } from './analyse/aide.js';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { JEUX3D_JS } from '../src/cibles/commun/jeux3d-web.js';
import { traduireNuanceur, ECLAIRAGE, GLSL_PIXELS } from '../src/cibles/commun/nuanceurs.js';
import { chargerModeles3d, convertirModele } from '../src/ri/modeles.js';
import type { SceneRI } from '../src/ri/jeux.js';

const GARAGE = readFileSync(new URL('../exemples/jeux/garage/garage.humalis', import.meta.url), 'utf8');
const lireExemple = (chemin: string) => {
  try {
    return new Uint8Array(readFileSync(new URL(`../exemples/jeux/garage/${chemin}`, import.meta.url)));
  } catch {
    return undefined;
  }
};

describe('jeux, niveau 3 — la lecture et l’analyse', () => {
  it('l’exemple du garage passe sans remarque', () => {
    expect(erreurs(GARAGE)).toEqual([]);
  });

  it('les formes 3d ne vont que dans une scène 3d, et les formes 2d hors d’elle', () => {
    const p = (...l: string[]) => programme('page "p" :', '>titre "P"', ...l);
    expect(erreurs(p('>scene 3d "s" de 10 par 10 avec description "s" :', '>>rectangle a 0, 0 de 1 par 1'))[0]).toContain('se dessine dans une scène 2d');
    expect(erreurs(p('>scene "s" de 10 par 10 avec description "s" :', '>>rectangle a 0, 0 de 1 par 1', '>a chaque image :', '>>tourner la camera de 3'))[0]).toContain('la page n’en a pas');
  });

  it('un matériau nommé par une forme existe ; un modèle est en glTF ; la caméra suit une fiche 3d', () => {
    const p = (...l: string[]) => programme('page "p" :', '>variable plat = fiche avec x 0 et y 0 et largeur 1 et hauteur 1', '>titre "P"', '>scene 3d "s" de 10 par 10 avec description "s" :', ...l);
    expect(erreurs(p('>>cube a 0, 0, 0 de 1 par 1 par 1 avec materiau "verre"'))[0]).toContain('pas de matériau « verre »');
    expect(erreurs(p('>>modele "a.fbx" a 0, 0, 0'))[0]).toContain('n’est pas un modèle glTF');
    expect(erreurs(p('>>camera qui suit plat a 4 metres derriere'))[0]).toContain('une fiche 3d');
  });
});

describe('jeux, niveau 3 — la représentation', () => {
  const app = compiler(GARAGE).application!;
  const ecran = app.ecrans[0]!;
  const scene = ecran.vue.find((n) => n.type === 'scene') as SceneRI;

  it('la scène 3d, son ciel, ses matériaux et ses formes', () => {
    expect(scene).toMatchObject({ troisD: true, ciel: true, id: 'scene-garage' });
    expect(scene.fond).toBeUndefined();
    expect(scene.materiaux!.map((m) => m.nom)).toEqual(['beton', 'chrome', 'brique']);
    expect(scene.corps.map((n) => (n.type === 'forme' ? n.genre : n.type))).toEqual(['poursuite', 'plan', 'cube', 'sphere', 'modele', 'modele', 'soleil', 'lumiere', 'ambiante']);
  });

  it('a chaque image : la souris, tourner la camera, le son placé, le toucher d’une fiche', () => {
    const texte = JSON.stringify(ecran.gestionnaires);
    expect(texte).toContain('"operation":"souris","axe":"horizontal"');
    expect(texte).toContain('"type":"son","operation":"tourner"');
    expect(texte).toMatch(/"operation":"son","fichier":"choc\.wav".*"depuis":\{"type":"variable","nom":"mur"/);
    expect(texte).toContain('"operation":"objetTouche"');
  });
});

describe('jeux, niveau 3 — les modèles glTF', () => {
  it('la voiture et le bras se convertissent : animations, boîte, sommets', () => {
    const voiture = convertirModele('voiture.glb', lireExemple);
    expect(voiture.animations).toEqual(['rouler']);
    expect(voiture.sommets).toBe(72);
    expect(voiture.boite.max[1]).toBeCloseTo(1.4, 5);
    expect(new TextDecoder().decode(voiture.octets.subarray(0, 4))).toBe('HMOD');
    const bras = convertirModele('bras.glb', lireExemple);
    expect(bras.animations).toEqual(['plier']);
  });

  it('les modèles refusés le disent : absent, glTF 1, extension de compression', () => {
    expect(() => convertirModele('absent.glb', () => undefined)).toThrow('est introuvable');
    const json = (o: object) => () => new TextEncoder().encode(JSON.stringify(o));
    expect(() => convertirModele('a.gltf', json({ asset: { version: '1.0' } }))).toThrow('glTF 2.0');
    expect(() => convertirModele('a.gltf', json({ asset: { version: '2.0' }, extensionsRequired: ['KHR_draco_mesh_compression'] }))).toThrow('KHR_draco_mesh_compression');
  });

  it('une animation écrite en toutes lettres que le modèle n’a pas est dite à la compilation', () => {
    const app = compiler(GARAGE.replace('animation "rouler"', 'animation "voler"')).application!;
    const r = chargerModeles3d(app, lireExemple);
    expect(r.erreurs[0]!.message).toBe('le modèle « voiture.glb » n\'a pas d\'animation « voler ». Animations : rouler.');
    expect([...r.medias.keys()]).toEqual(['voiture.glb', 'bras.glb']);
    expect(r.medias.get('voiture.glb')!.genre).toBe('modele');
  });
});

/** Les fonctions internes de humalis/jeux3d.js. */
function module3d() {
  const source = JEUX3D_JS.replace(/^import .*$/gm, '').replace(/^export /gm, '');
  return new Function('effet', 'nettoyer', 'signalerErreur', 'tic', 'definirEcouteur', `${source}; return { lireHmod, posesDe, peau, cameraDe, quaternionDe, touche, jeuTournerCamera };`)(
    () => {},
    () => {},
    (e: Error) => {
      throw e;
    },
    { v: 0 },
    () => {},
  );
}

describe('jeux, niveau 3 — le moteur web', () => {
  const m = module3d();
  const charger = (f: string) => {
    const o = convertirModele(f, lireExemple).octets;
    return m.lireHmod(o.buffer.slice(o.byteOffset, o.byteOffset + o.byteLength), f);
  };

  it('le bras se plie : à mi-chemin de l’animation, l’os 2 a tourné de 30 degrés', () => {
    const bras = charger('bras.glb');
    const mondes = m.posesDe(bras, 'plier', 0.25);
    // L'os 2 (nœud 2), à y = 1, tourné de 30° autour de z.
    expect(mondes[2][0]).toBeCloseTo(Math.cos(Math.PI / 6), 5);
    expect(mondes[2][13]).toBeCloseTo(1, 5);
  });

  it('la peau suit les os : le haut du bras plié de 60 degrés', () => {
    const bras = charger('bras.glb');
    const p = bras.primitives[0][0];
    const s = m.peau(bras, p, 0, m.posesDe(bras, 'plier', 0.5));
    // Le sommet 8 (x = -0,25, y = 2) tourne autour de l'os 2, à y = 1.
    expect(s.P[8 * 3]).toBeCloseTo(-0.25 * 0.5 - Math.sin(Math.PI / 3), 4);
    expect(s.P[8 * 3 + 1]).toBeCloseTo(1 + -0.25 * Math.sin(Math.PI / 3) + 0.5, 4);
    // Le bas (y = 0) ne bouge pas.
    expect(s.P[1]).toBeCloseTo(0, 5);
  });

  it('la caméra qui suit se place derrière la fiche, tournée avec elle et par « tourner la camera »', () => {
    const etat: Record<string, unknown> = { sauter: true };
    const c = m.cameraDe(etat, [{ g: 'suit', s: { x: 0, y: 0, z: 0, largeur: 1, hauteur: 1, profondeur: 1, rotation: 90 }, d: 6 }]);
    expect(c.oeil[0]).toBeCloseTo(-6, 5);
    expect(c.oeil[1]).toBeCloseTo(2, 5);
    m.jeuTournerCamera(-90);
    const d = m.cameraDe({ sauter: true }, [{ g: 'suit', s: { x: 0, y: 0, z: 0, rotation: 90 }, d: 6 }]);
    expect(d.oeil[2]).toBeCloseTo(-6, 5);
    m.jeuTournerCamera(90);
  });

  it('le rayon du doigt touche une boîte et une sphère', () => {
    const r = { o: [0, 0, 10], d: [0, 0, -1] };
    expect(m.touche(r, { c: [0, 0, 0], d: [1, 1, 1] })).toBe(true);
    expect(m.touche(r, { c: [5, 0, 0], d: [1, 1, 1] })).toBe(false);
    expect(m.touche(r, { c: [0, 0.5, 0], r: 1 })).toBe(true);
    expect(m.touche({ o: [0, 0, 10], d: [0, 0, 1] }, { c: [0, 0, 0], r: 1 })).toBe(false);
  });

  it('le moteur écrit la scène 3d, ses formes, ses matériaux et recopie les modèles convertis', () => {
    const app = compiler(GARAGE).application!;
    const medias = chargerModeles3d(app, lireExemple).medias;
    const fichiers = genererProjetMoteur(app, { nom: 'garage', source: 'garage.humalis', medias });
    const couche = [...fichiers].find(([n]) => n.startsWith('src/couches/') && n.endsWith('.js'))![1];
    expect(couche).toContain("from '../humalis/jeux3d.js'");
    expect(couche).toContain('scene3dHumalis(r[');
    expect(couche).toContain("{ g: \"suit\", s: voiture.v, d: 7, ch: 60 }");
    expect(couche).toContain('m: "/modeles/voiture.glb.hmod"');
    expect(couche).toContain('ciel: true');
    expect(couche).toContain('capturer: true');
    expect(couche).toContain('jeuTournerCamera(jeuSouris("horizontal"));');
    expect(couche).toContain('jouerSon("/audio/choc.wav", undefined, mur.v);');
    expect(couche).toContain('jeuObjetTouche(boule.v)');
    expect(fichiers.has('public/modeles/voiture.glb.hmod')).toBe(true);
    expect(fichiers.get('src/humalis/jeux3d.js')).toBe(JEUX3D_JS);
  });
});

describe('jeux, niveau 3 — les programmes de dessin', () => {
  it('la lumière, écrite une fois, se traduit en GLSL et en MSL', () => {
    const glsl = traduireNuanceur(ECLAIRAGE, 'glsl');
    expect(glsl).toContain('vec3 lumiereHumalis(vec3 n, vec3 v, vec3 l, vec3 couleur, vec3 base, float metal, float rugosite) {');
    expect(glsl).toContain('float a2 = a * a;');
    expect(glsl).not.toMatch(/\b(let|fn|vec3f|f32)\b/);
    const msl = traduireNuanceur(ECLAIRAGE, 'msl');
    expect(msl).toContain('float3 fresnelHumalis(float vh, float3 f0) {');
    expect(msl).toContain('3.14159265f');
    expect(msl).not.toMatch(/\b\d+\.\d+(?!f)\b/);
    expect(GLSL_PIXELS).toContain('uniform vec4 uLumieres[8];');
  });
});

describe('jeux, niveau 3 — les applications natives', () => {
  const app = compiler(GARAGE).application!;
  const tout = (f: Map<string, string>) => [...f.values()].join('\n');

  it('Apple : Metal, les formes, les matériaux, la souris, le son placé, le toucher', async () => {
    const { genererProjetApple } = await import('../src/cibles/apple/projet.js');
    const { fichiers, diagnostics } = genererProjetApple(app, { nom: 'garage', source: 'garage.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const code = tout(fichiers);
    expect([...fichiers.keys()].some((n) => n.endsWith('Humalis/Jeux3D.swift'))).toBe(true);
    expect(code).toContain('Scene3dHumalis(id: "scene-garage", largeur: 800, hauteur: 500');
    expect(code).toContain('ciel: true, capturer: true, materiaux: { [');
    expect(code).toMatch(/Forme3dJeu\(genre: "mod", x: voiture\.x, y: voiture\.y, z: voiture\.z, rx: 0, ry: voiture\.rotation, rz: 0, modele: "voiture\.glb\.hmod", animation: "rouler"\)/);
    expect(code).toContain('Camera3dHumalis.tourner(JeuHumalis.souris("horizontal"))');
    expect(code).toMatch(/JeuHumalis\.jouerSon\(\.locale\("choc\.wav"\), depuis: BoiteJeu\(x: mur\.x/);
    expect(code).toContain('Camera3dHumalis.objetTouche(BoiteJeu(x: boule.x, y: boule.y, rayon: boule.rayon, z: boule.z))');
  });

  it('Android et Windows : la 3d est refusée clairement, en attendant son tour', async () => {
    const { genererProjetAndroid } = await import('../src/cibles/android/projet.js');
    const android = genererProjetAndroid(app, { nom: 'garage', source: 'garage.humalis' }).diagnostics.map((d) => d.message).join('\n');
    expect(android).toContain('une scène 3d (niveau 3 des jeux) n’existe pas encore sur Android');
    const { genererProjetWindows } = await import('../src/cibles/windows/projet.js');
    const windows = genererProjetWindows(app, { nom: 'garage', source: 'garage.humalis' }).diagnostics.map((d) => d.message).join('\n');
    expect(windows).toContain('« une scène 3d » (niveau 3 des jeux) n\'existe pas encore sur la cible Windows');
  });
});
