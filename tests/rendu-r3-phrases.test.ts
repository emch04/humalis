// Le rendu réaliste, palier R3 : les phrases 67 à 70 (validées le 2 déc., choix C1 à C10 validés le 3 déc.).
// - 67 : « lumiere indirecte », « lumiere indirecte qui suit le soleil » : une ligne par scène 3d ;
// - 68 : « reflets a 0, 2, 0 dans 20 par 6 par 20 metres » : un lieu de reflets, fixe ;
// - 69 : « eau a 0, 0, -200 de 400 par 400 avec vagues 0,3 », « … avec couleur "#2f6f73" et vagues 0,1 » ;
// - 70 : « brouillard entre 20 et 160 metres avec rayons du soleil » : une option du brouillard.
import { describe, it, expect } from 'vitest';
import { programme } from './analyse/aide.js';
import { compiler } from '../src/compilateur.js';
import type { FormeRI, SceneRI } from '../src/ri/jeux.js';

const scene = (lignes: string[], avant: string[] = [], soleil = 'lumiere du soleil venant de -0,4, -1, -0,3 avec intensite 3 et ombres sur 60 metres') =>
  programme(
    'page "patio" :',
    ...avant.map((l) => `>${l}`),
    '>titre "Patio"',
    '>variable caisse = fiche avec x 0 et y 0 et z 0',
    '>scene 3d "patio" de 960 par 540 avec description "Un patio au soleil du soir" :',
    '>>camera a 0, 2, 8 regardant 0, 1, 0',
    ...(soleil ? [`>>${soleil}`] : []),
    '>>plan a 0, 0, 0 de 40 par 40',
    '>>cube a caisse.x, caisse.y, caisse.z de 1 par 1 par 1',
    ...lignes.map((l) => `>>${l}`),
  );

const erreursDe = (src: string) =>
  compiler(src)
    .diagnostics.filter((d) => d.gravite === 'erreur')
    .map((d) => d.message);

const sceneRI = (src: string): SceneRI => {
  const res = compiler(src);
  expect(res.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return res.application!.ecrans[0]!.vue.find((n): n is SceneRI => n.type === 'scene')!;
};

const formes = (s: SceneRI, genre: string) => s.corps.filter((n): n is FormeRI => n.type === 'forme' && n.genre === genre);
const nombre = (v: unknown) => (v as { type: string; valeur: number }).valeur;

describe('R3 — 1. Phrase 67 : la lumière indirecte', () => {
  it('« lumiere indirecte » : la scène porte la lumière indirecte, calculée à la compilation', () => {
    const s = sceneRI(scene(['lumiere indirecte']));
    expect(s.indirecte).toEqual({});
    expect(formes(s, 'indirecte')).toEqual([]);
  });

  it('« lumiere indirecte qui suit le soleil » avec un ciel à heure', () => {
    const s = sceneRI(scene(['lumiere indirecte qui suit le soleil', 'ciel avec heure 17,5 et nuages 0,2']));
    expect(s.indirecte).toEqual({ suitLeSoleil: true });
  });

  it('sans la phrase, la scène n’a pas de lumière indirecte', () => {
    expect(sceneRI(scene([])).indirecte).toBeUndefined();
  });

  it('refus : deux lignes, mot de trop, hors d’une scène 3d, dans un « si »', () => {
    expect(erreursDe(scene(['lumiere indirecte', 'lumiere indirecte']))).toEqual([expect.stringContaining('une seule ligne « lumiere indirecte » par scène')]);
    expect(erreursDe(scene(['lumiere indirecte partout']))).toEqual([expect.stringContaining('« partout » est de trop')]);
    expect(erreursDe(scene(['lumiere indirecte qui suit la lune', 'ciel avec heure 12']))).toEqual([expect.stringContaining('lumiere indirecte qui suit le soleil')]);
    expect(erreursDe(scene(['si caisse.x est plus grand que 2 :', '>lumiere indirecte']))).toEqual([expect.stringContaining('vaut pour toute la scène')]);
    const deuxD = programme('page "jeu" :', '>titre "Jeu"', '>scene "terrain" de 800 par 600 avec description "Le terrain" :', '>>lumiere indirecte', '>>rectangle a 0, 0 de 10 par 10');
    expect(erreursDe(deuxD)).toEqual([expect.stringContaining('ne va que dans une scène 3d')]);
  });

  it('refus : « qui suit le soleil » sans ciel à heure', () => {
    expect(erreursDe(scene(['lumiere indirecte qui suit le soleil']))).toEqual([expect.stringContaining('suit l’heure du ciel')]);
    expect(erreursDe(scene(['lumiere indirecte qui suit le soleil', 'ciel avec image "soir.hdr"']))).toEqual([expect.stringContaining('suit l’heure du ciel')]);
  });

  it('refus : un soleil dont la direction change, sans ciel à heure (ni calculée, ni suivie)', () => {
    const src = scene(['lumiere indirecte'], ['variable vent = 0,5'], 'lumiere du soleil venant de vent, -1, 0 avec intensite 3');
    expect(erreursDe(src)).toEqual([expect.stringContaining('la direction du soleil change')]);
    // Avec un ciel à heure, l'heure seule est suivie (choix C1) : le soleil écrit doit alors être fixe aussi.
    const fixe = scene(['lumiere indirecte', 'ciel avec heure moment'], ['variable moment = 17']);
    expect(erreursDe(fixe)).toEqual([]);
  });
});

describe('R3 — 2. Phrase 68 : les reflets d’un lieu', () => {
  it('« reflets a 0, 2, 0 dans 20 par 6 par 20 metres » : place et taille du lieu', () => {
    const [r] = formes(sceneRI(scene(['reflets a 0, 2, 0 dans 20 par 6 par 20 metres'])), 'reflets');
    expect(r).toBeDefined();
    expect([nombre(r!.x), nombre(r!.y), nombre(r!.z)]).toEqual([0, 2, 0]);
    expect([nombre(r!.largeur), nombre(r!.hauteur), nombre(r!.profondeur)]).toEqual([20, 6, 20]);
  });

  it('« metres » est facultatif', () => {
    expect(formes(sceneRI(scene(['reflets a 1, 2, 3 dans 4 par 5 par 6'])), 'reflets')).toHaveLength(1);
  });

  it('refus : sans « dans », deux tailles, taille nulle, lieu qui bouge, plus de 8 lieux', () => {
    expect(erreursDe(scene(['reflets a 0, 2, 0 de 20 par 6 par 20 metres']))).toEqual([expect.stringContaining('reflets a 0, 2, 0 dans 20 par 6 par 20 metres')]);
    expect(erreursDe(scene(['reflets a 0, 2, 0 dans 20 par 6 metres']))).toEqual([expect.stringContaining('trois tailles')]);
    expect(erreursDe(scene(['reflets a 0, 2, 0 dans 20 par 0 par 20 metres']))).toEqual([expect.stringContaining('la hauteur est plus grande que 0')]);
    expect(erreursDe(scene(['reflets a caisse.x, 2, 0 dans 20 par 6 par 20 metres']))).toEqual([expect.stringContaining('un lieu de reflets est fixe')]);
    const neuf = Array.from({ length: 9 }, (_, i) => `reflets a ${i * 10}, 2, 0 dans 8 par 4 par 8 metres`);
    expect(erreursDe(scene(neuf))).toEqual([expect.stringContaining('8 lieux de reflets au plus')]);
  });
});

describe('R3 — 3. Phrase 69 : l’eau', () => {
  it('« eau a 0, 0, -200 de 400 par 400 avec vagues 0,3 »', () => {
    const [e] = formes(sceneRI(scene(['eau a 0, 0, -200 de 400 par 400 avec vagues 0,3'])), 'eau');
    expect([nombre(e!.x), nombre(e!.y), nombre(e!.z)]).toEqual([0, 0, -200]);
    expect([nombre(e!.largeur), nombre(e!.profondeur)]).toEqual([400, 400]);
    expect(nombre(e!.vagues)).toBe(0.3);
    expect(e!.couleur).toBeUndefined();
  });

  it('« eau a 0, 1,5, 0 de 30 par 12 avec couleur "#2f6f73" et vagues 0,1 », et l’eau seule', () => {
    const [e] = formes(sceneRI(scene(['eau a 0, 1,5, 0 de 30 par 12 avec couleur "#2f6f73" et vagues 0,1'])), 'eau');
    expect(nombre(e!.y)).toBe(1.5);
    expect(e!.couleur).toBeDefined();
    expect(nombre(e!.vagues)).toBe(0.1);
    const [seule] = formes(sceneRI(scene(['eau a 0, 0, 0 de 10 par 10'])), 'eau');
    expect(seule!.vagues).toBeUndefined();
  });

  it('refus : réglage inconnu, vagues hors de 0 à 1, taille nulle, sans taille', () => {
    expect(erreursDe(scene(['eau a 0, 0, 0 de 10 par 10 avec houle 2']))).toEqual([expect.stringContaining('Réglages possibles : couleur, vagues')]);
    expect(erreursDe(scene(['eau a 0, 0, 0 de 10 par 10 avec vagues 1,5']))).toEqual([expect.stringContaining('les vagues vont de 0 à 1')]);
    expect(erreursDe(scene(['eau a 0, 0, 0 de 0 par 10']))).toEqual([expect.stringContaining('plus grande que 0')]);
    expect(erreursDe(scene(['eau a 0, 0, 0']))).toEqual([expect.stringContaining('eau a 0, 0, -200 de 400 par 400 avec vagues 0,3')]);
  });
});

describe('R3 — 4. Phrase 70 : les rayons du soleil dans le brouillard', () => {
  it('« brouillard entre 20 et 160 metres avec rayons du soleil »', () => {
    const [b] = formes(sceneRI(scene(['brouillard entre 20 et 160 metres avec rayons du soleil'])), 'brouillard');
    expect(b!.rayons).toBe(true);
    expect(b!.couleur).toBeUndefined();
  });

  it('avec la couleur : « … avec couleur "#c9d9e8" et rayons du soleil »', () => {
    const [b] = formes(sceneRI(scene(['brouillard entre 20 et 160 metres avec couleur "#c9d9e8" et rayons du soleil'])), 'brouillard');
    expect(b!.rayons).toBe(true);
    expect(b!.couleur).toBeDefined();
  });

  it('un brouillard sans rayons n’en porte pas', () => {
    expect(formes(sceneRI(scene(['brouillard entre 20 et 160 metres'])), 'brouillard')[0]!.rayons).toBeUndefined();
  });

  it('refus : « rayons » seul, sans soleil, soleil sans ombres (choix C3)', () => {
    expect(erreursDe(scene(['brouillard entre 20 et 160 metres avec rayons']))).toEqual([expect.stringContaining('rayons du soleil')]);
    expect(erreursDe(scene(['brouillard entre 20 et 160 metres avec rayons du soleil'], [], ''))).toEqual([expect.stringContaining('demandent un soleil')]);
    const sansOmbres = scene(['brouillard entre 20 et 160 metres avec rayons du soleil'], [], 'lumiere du soleil venant de -0,4, -1, -0,3 avec intensite 3');
    expect(erreursDe(sansOmbres)).toEqual([expect.stringContaining('ajoutez « et ombres » au soleil')]);
  });
});
