import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { scenesDe, type FormeRI } from '../src/ri/jeux.js';

function compilerScene(corpsScene: string) {
  const source = [
    'page "studio" :',
    '    titre "Studio"',
    '    scene 3d "studio" de 960 par 540 avec description "Une scène de studio" :',
    '        camera a 0, 2, 8 regardant 0, 1, 0',
    ...corpsScene.split('\n').map((l) => `        ${l}`),
  ].join('\n');
  return compiler(source);
}

describe('P2 et P3 : projecteur et panneau lumineux (langage, analyse et RI)', () => {
  it('analyse un projecteur complet avec angle, intensité, couleur, portée et ombres', () => {
    const r = compilerScene(
      'projecteur a 4, 3,2, 2 regardant 4, 0, 2 avec angle 45 degres et intensite 8 et couleur "#fff1d6" et portee 15 metres et ombres',
    );
    const erreurs = r.diagnostics.filter((d) => d.gravite === 'erreur');
    expect(erreurs).toEqual([]);
    const scene = scenesDe(r.application!.ecrans[0]!.vue)[0]!;
    const formes = scene.corps.filter((n): n is FormeRI => n.type === 'forme');
    const proj = formes.find((f) => f.genre === 'projecteur');
    expect(proj).toBeDefined();
    expect(proj!.x).toEqual({ type: 'nombre', valeur: 4 });
    expect(proj!.y).toEqual({ type: 'nombre', valeur: 3.2 });
    expect(proj!.z).toEqual({ type: 'nombre', valeur: 2 });
    expect(proj!.cible).toEqual([
      { type: 'nombre', valeur: 4 },
      { type: 'nombre', valeur: 0 },
      { type: 'nombre', valeur: 2 },
    ]);
    expect(proj!.angle).toEqual({ type: 'nombre', valeur: 45 });
    expect(proj!.intensite).toEqual({ type: 'nombre', valeur: 8 });
    expect(proj!.portee).toEqual({ type: 'nombre', valeur: 15 });
    expect(proj!.ombres).toBe(true);
  });

  it('analyse un projecteur minimal sans options', () => {
    const r = compilerScene('projecteur a 2, 4, 1 regardant 0, 0, 0');
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const scene = scenesDe(r.application!.ecrans[0]!.vue)[0]!;
    const proj = scene.corps.find((n): n is FormeRI => n.type === 'forme' && n.genre === 'projecteur');
    expect(proj).toBeDefined();
    expect(proj!.angle).toBeUndefined();
    expect(proj!.ombres).toBeUndefined();
  });

  it('analyse un panneau lumineux complet avec dimensions, cible, intensité, couleur, portée et ombres', () => {
    const r = compilerScene(
      'panneau lumineux a 0, 4, 2 de 4 par 1,5 regardant 0, 0,8, 0 avec intensite 6 et couleur "#f7fbff" et portee 18 metres et ombres',
    );
    const erreurs = r.diagnostics.filter((d) => d.gravite === 'erreur');
    expect(erreurs).toEqual([]);
    const scene = scenesDe(r.application!.ecrans[0]!.vue)[0]!;
    const pan = scene.corps.find((n): n is FormeRI => n.type === 'forme' && n.genre === 'panneau');
    expect(pan).toBeDefined();
    expect(pan!.x).toEqual({ type: 'nombre', valeur: 0 });
    expect(pan!.y).toEqual({ type: 'nombre', valeur: 4 });
    expect(pan!.z).toEqual({ type: 'nombre', valeur: 2 });
    expect(pan!.largeur).toEqual({ type: 'nombre', valeur: 4 });
    expect(pan!.hauteur).toEqual({ type: 'nombre', valeur: 1.5 });
    expect(pan!.cible).toEqual([
      { type: 'nombre', valeur: 0 },
      { type: 'nombre', valeur: 0.8 },
      { type: 'nombre', valeur: 0 },
    ]);
    expect(pan!.intensite).toEqual({ type: 'nombre', valeur: 6 });
    expect(pan!.portee).toEqual({ type: 'nombre', valeur: 18 });
    expect(pan!.ombres).toBe(true);
  });

  it('analyse un panneau lumineux minimal sans options', () => {
    const r = compilerScene('panneau lumineux a 0, 3, 2 de 2 par 1 regardant 0, 0, 0');
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const scene = scenesDe(r.application!.ecrans[0]!.vue)[0]!;
    const pan = scene.corps.find((n): n is FormeRI => n.type === 'forme' && n.genre === 'panneau');
    expect(pan).toBeDefined();
  });

  it('refuse un angle de projecteur hors de [5, 170]', () => {
    const rBas = compilerScene('projecteur a 0, 3, 0 regardant 0, 0, 0 avec angle 2 degres');
    expect(rBas.diagnostics.some((d) => d.gravite === 'erreur' && /5 à 170/.test(d.message))).toBe(true);
    const rHaut = compilerScene('projecteur a 0, 3, 0 regardant 0, 0, 0 avec angle 175 degres');
    expect(rHaut.diagnostics.some((d) => d.gravite === 'erreur' && /5 à 170/.test(d.message))).toBe(true);
  });

  it('refuse un projecteur ou un panneau lumineux qui regarde son propre emplacement', () => {
    const rProj = compilerScene('projecteur a 2, 3, 1 regardant 2, 3, 1');
    expect(rProj.diagnostics.some((d) => d.gravite === 'erreur' && /même place|propre place/i.test(d.message))).toBe(true);
    const rPan = compilerScene('panneau lumineux a 0, 4, 2 de 4 par 1,5 regardant 0, 4, 2');
    expect(rPan.diagnostics.some((d) => d.gravite === 'erreur' && /même place|propre place/i.test(d.message))).toBe(true);
  });

  it('refuse des dimensions nulles ou négatives sur un panneau lumineux', () => {
    const r = compilerScene('panneau lumineux a 0, 4, 2 de 0 par 1,5 regardant 0, 0, 0');
    expect(r.diagnostics.some((d) => d.gravite === 'erreur' && /largeur/.test(d.message))).toBe(true);
  });

  it('refuse projecteur et panneau lumineux sans regardant ou avec un réglage inconnu', () => {
    const r1 = compilerScene('projecteur a 0, 3, 0 avec intensite 5');
    expect(r1.diagnostics.some((d) => d.gravite === 'erreur')).toBe(true);
    const r2 = compilerScene('panneau lumineux a 0, 4, 2 de 4 par 1,5 avec angle 30 degres');
    expect(r2.diagnostics.some((d) => d.gravite === 'erreur')).toBe(true);
    const r3 = compilerScene('panneau lumineux a 0, 4, 2 de 4 par 1,5 regardant 0, 0, 0 avec angle 30 degres');
    expect(r3.diagnostics.some((d) => d.gravite === 'erreur')).toBe(true);
  });

  it('garde projecteur et panneau comme noms de variables ordinaires', () => {
    const source = [
      'page "noms" :',
      '    variable projecteur = 4',
      '    variable panneau = 2',
      '    titre "Noms"',
      '    texte "{projecteur} et {panneau}"',
    ].join('\n');
    const r = compiler(source);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  });
});
