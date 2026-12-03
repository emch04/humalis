// Le rendu réaliste, palier R4 : les phrases 71 et 72 (validées le 2 déc., choix C11 à C20 validés le 3 déc.).
// - 71 : « et vernis N », « et refraction N », « et velours N », « et translucidite N » : réglages de « materiau » ;
// - 72 : « vent venant de X, Y, Z avec force N » (une ligne par scène 3d) et « … avec feuillage » (modèles).
import { describe, it, expect } from 'vitest';
import { programme } from './analyse/aide.js';
import { compiler } from '../src/compilateur.js';
import type { FormeRI, SceneRI } from '../src/ri/jeux.js';

const scene = (lignes: string[], avant: string[] = []) =>
  programme(
    'page "vitrine" :',
    ...avant.map((l) => `>${l}`),
    '>titre "Vitrine"',
    '>variable arbres = [fiche avec x 0 et y 0 et z 0, fiche avec x 4 et y 0 et z 0]',
    '>variable caisse = fiche avec x 0 et y 0 et z 0',
    '>scene 3d "vitrine" de 960 par 540 avec description "Une vitrine au vent" :',
    '>>camera a 0, 2, 8 regardant 0, 1, 0',
    '>>lumiere du soleil venant de -0,4, -1, -0,3 avec intensite 3 et ombres sur 60 metres',
    '>>plan a 0, 0, 0 de 40 par 40',
    ...lignes.map((l) => `>>${l}`),
  );

const diagnostics = (src: string, gravite: 'erreur' | 'avertissement') =>
  compiler(src)
    .diagnostics.filter((d) => d.gravite === gravite)
    .map((d) => d.message);
const erreursDe = (src: string) => diagnostics(src, 'erreur');

const sceneRI = (src: string): SceneRI => {
  const res = compiler(src);
  expect(res.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return res.application!.ecrans[0]!.vue.find((n): n is SceneRI => n.type === 'scene')!;
};
const formes = (s: SceneRI, genre: string) => s.corps.filter((n): n is FormeRI => n.type === 'forme' && n.genre === genre);
const nombre = (v: unknown) => (v as { type: string; valeur: number }).valeur;

describe('R4 — 1. Phrase 71 : vernis, réfraction, velours, translucidité', () => {
  it('les quatre réglages voyagent avec le matériau', () => {
    const s = sceneRI(
      scene(['cube a 0, 1, 0 de 1 par 1 par 1 avec materiau "carrosserie"'], [
        'materiau "carrosserie" avec couleur "#b0141c" et metal 0,6 et rugosite 0,4 et vernis 1',
        'materiau "verre" avec couleur "#ffffff" et rugosite 0 et transparence 1 et refraction 1,5',
        'materiau "velours" avec couleur "#3b1f5c" et velours 0,8',
        'materiau "peau" avec couleur "#e0ac8a" et translucidite 0,5',
      ]),
    );
    const m = Object.fromEntries((s.materiaux ?? []).map((x) => [x.nom, x]));
    expect(nombre(m['carrosserie']!.vernis)).toBe(1);
    expect(nombre(m['verre']!.refraction)).toBe(1.5);
    expect(nombre(m['verre']!.transparence)).toBe(1);
    expect(nombre(m['velours']!.velours)).toBe(0.8);
    expect(nombre(m['peau']!.translucidite)).toBe(0.5);
    expect(m['peau']!.vernis).toBeUndefined();
  });

  it('refus : bornes de chaque réglage', () => {
    const avec = (r: string) => scene(['cube a 0, 1, 0 de 1 par 1 par 1 avec materiau "m"'], [`materiau "m" avec couleur "#ffffff" et ${r}`]);
    expect(erreursDe(avec('vernis 1,5'))).toEqual([expect.stringContaining('le vernis va de 0 à 1')]);
    expect(erreursDe(avec('velours -0,2'))).toEqual([expect.stringContaining('le velours va de 0 à 1')]);
    expect(erreursDe(avec('translucidite 2'))).toEqual([expect.stringContaining('la translucidité va de 0 à 1')]);
    expect(erreursDe(avec('transparence 1 et refraction 0,8'))).toEqual([expect.stringContaining('la réfraction est un indice, de 1 à 3')]);
    expect(erreursDe(avec('transparence 1 et refraction 3,5'))).toEqual([expect.stringContaining('la réfraction est un indice, de 1 à 3')]);
    expect(erreursDe(avec('vernis "oui"'))).toEqual([expect.stringContaining('le vernis d’un matériau est un nombre')]);
  });

  it('refus : la réfraction sans transparence (choix C13)', () => {
    const src = scene(['cube a 0, 1, 0 de 1 par 1 par 1 avec materiau "verre"'], ['materiau "verre" avec couleur "#ffffff" et refraction 1,5']);
    expect(erreursDe(src)).toEqual([expect.stringContaining('ajoutez « et transparence N »')]);
  });

  it('refus : un terrain ne prend ni vernis, ni velours', () => {
    const src = programme(
      'page "vitrine" :',
      '>materiau "sol" avec couleur "#806040" et vernis 1',
      '>titre "Vitrine"',
      '>scene 3d "vitrine" de 960 par 540 avec description "Un terrain" :',
      '>>camera a 0, 2, 8 regardant 0, 1, 0',
      '>>terrain "vallee.png" a 0, 0, 0 de 500 par 500 metres et hauteur 80 metres avec materiau "sol"',
    );
    expect(erreursDe(src)).toEqual(expect.arrayContaining([expect.stringContaining('un terrain ne prend pas le vernis ni le velours du matériau « sol »')]));
  });

  it('un mot inconnu cite les nouveaux réglages', () => {
    const src = scene(['cube a 0, 1, 0 de 1 par 1 par 1 avec materiau "m"'], ['materiau "m" avec couleur "#ffffff" et brillance 1']);
    expect(erreursDe(src)).toEqual([expect.stringContaining('vernis, refraction, velours, translucidite')]);
  });
});

describe('R4 — 2. Phrase 72 : le vent et le feuillage', () => {
  it('« vent venant de 1, 0, 0,3 avec force 0,4 » : direction ramenée sur le sol, normée ; force', () => {
    const s = sceneRI(scene(['vent venant de 1, 0, 0,3 avec force 0,4', 'modeles "sapin.glb" selon arbres avec feuillage']));
    expect(s.vent!.force).toBe(0.4);
    expect(s.vent!.x).toBeCloseTo(1 / Math.hypot(1, 0.3), 9);
    expect(s.vent!.z).toBeCloseTo(0.3 / Math.hypot(1, 0.3), 9);
    expect(formes(s, 'vent')).toEqual([]);
  });

  it('« avec feuillage » sur « modeles … selon » et sur « modele », avec d’autres réglages', () => {
    const s = sceneRI(scene(['vent venant de 1, 0, 0 avec force 1', 'modeles "sapin.glb" selon arbres avec portee 250 metres et feuillage', 'modele "buisson.glb" a 2, 0, 1 avec echelle 2 et feuillage', 'modele "banc.glb" a -2, 0, 1']));
    expect(formes(s, 'modeles')[0]!.feuillage).toBe(true);
    const modeles = formes(s, 'modele');
    expect(modeles[0]!.feuillage).toBe(true);
    expect(modeles[1]!.feuillage).toBeUndefined();
  });

  it('sans la phrase, la scène n’a pas de vent', () => {
    expect(sceneRI(scene([])).vent).toBeUndefined();
  });

  it('refus : deux vents, dans un « si », direction nulle sur le sol, force hors de 0 à 2, valeurs qui changent', () => {
    const f = 'modeles "sapin.glb" selon arbres avec feuillage';
    expect(erreursDe(scene(['vent venant de 1, 0, 0 avec force 0,4', 'vent venant de 0, 0, 1 avec force 0,4', f]))).toEqual([expect.stringContaining('un seul vent par scène')]);
    expect(erreursDe(scene(['si caisse.x est plus grand que 2 :', '>vent venant de 1, 0, 0 avec force 0,4', f]))).toEqual([expect.stringContaining('le vent souffle sur toute la scène')]);
    expect(erreursDe(scene(['vent venant de 0, 1, 0 avec force 0,4', f]))).toEqual([expect.stringContaining('le vent souffle à l’horizontale')]);
    expect(erreursDe(scene(['vent venant de 1, 0, 0 avec force 3', f]))).toEqual([expect.stringContaining('la force du vent va de 0 (calme) à 2')]);
    expect(erreursDe(scene(['vent venant de caisse.x, 0, 1 avec force 0,4', f]))).toEqual([expect.stringContaining('le vent est fixe')]);
  });

  it('refus : mal écrit (sans « venant de », sans force)', () => {
    expect(erreursDe(scene(['vent de 1, 0, 0 avec force 0,4']))).toEqual([expect.stringContaining('vent venant de 1, 0, 0,3 avec force 0,4')]);
    expect(erreursDe(scene(['vent venant de 1, 0, 0']))).toEqual([expect.stringContaining('le vent a sa force')]);
  });

  it('refus : le vent hors d’une scène 3d', () => {
    const deuxD = programme('page "jeu" :', '>titre "Jeu"', '>scene "terrain" de 800 par 600 avec description "Le terrain" :', '>>vent venant de 1, 0, 0 avec force 0,4', '>>rectangle a 0, 0 de 10 par 10');
    expect(erreursDe(deuxD)).toEqual([expect.stringContaining('le vent ne souffle que dans une scène 3d')]);
    const dehors = programme('page "jeu" :', '>titre "Jeu"', '>vent venant de 1, 0, 0 avec force 0,4');
    expect(erreursDe(dehors)).toEqual([expect.stringContaining('« vent » s’écrit dans une scène 3d')]);
  });

  it('refus : « avec feuillage » sur une forme qui n’est pas un modèle', () => {
    expect(erreursDe(scene(['vent venant de 1, 0, 0 avec force 0,4', 'cube a 0, 1, 0 de 1 par 1 par 1 avec feuillage']))).toEqual([expect.stringContaining('seuls les modèles plient au vent')]);
  });

  it('avertissement : un vent sans feuillage ni eau ne fait rien (choix C16)', () => {
    expect(diagnostics(scene(['vent venant de 1, 0, 0 avec force 0,4']), 'avertissement')).toEqual(expect.arrayContaining([expect.stringContaining('le vent ne plie rien')]));
    expect(diagnostics(scene(['vent venant de 1, 0, 0 avec force 0,4', 'eau a 0, 0,1, 0 de 10 par 10']), 'avertissement').filter((m) => m.includes('le vent ne plie rien'))).toEqual([]);
  });
});
