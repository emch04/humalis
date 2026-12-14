import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { JEUX3D_JS } from '../src/cibles/commun/jeux3d-web.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { genererProjetGodot } from '../src/cibles/godot/projet.js';
import { genererProjetUnreal } from '../src/cibles/unreal/projet.js';
import type { FormeRI, NoeudVue, SceneRI, Valeur } from '../src/ri/types.js';

// « camera qui suit heros » : la fiche d'un personnage est à ses pieds ; la caméra vise le haut de son corps.
const jeu = (camera: string, formes: string[], variables: string[] = []) => `page "p" :
    variable heros = fiche avec x 0 et y 0 et z 4 et au_sol faux
    variable voiture = fiche avec x 0 et y 0 et z 0 et largeur 2 et hauteur 1,4 et profondeur 4 et rotation 0
${variables.map((v) => `    ${v}\n`).join('')}    titre "P"
    scene 3d "s" de 800 par 500 avec description "s" :
        camera qui suit ${camera} derriere
        plan a 0, 0, 0 de 40 par 40
${formes.map((f) => `        ${f}\n`).join('')}`;
const PERSONNAGE = 'personnage a heros.x, heros.y, heros.z de 1,8 metres';

const application = (source: string) => {
  const { application: app, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return app!;
};
const formesDe = (corps: NoeudVue[]): FormeRI[] => corps.flatMap((n) => (n.type === 'forme' ? [n] : n.type === 'repetition' ? formesDe(n.corps) : []));
const hautVise = (source: string): Valeur | undefined => {
  const scene = application(source).ecrans[0]!.vue.find((n) => n.type === 'scene') as SceneRI;
  return formesDe(scene.corps).find((f) => f.genre === 'poursuite')!.cible?.[1];
};

describe('le point visé', () => {
  it('le haut du corps, selon la taille du personnage, même écrite dans une variable', () => {
    expect(hautVise(jeu('heros a 6 metres', [PERSONNAGE]))).toEqual({ type: 'nombre', valeur: 1.35 });
    expect(hautVise(jeu('heros a 30 metres', ['personnage a heros.x, heros.y, heros.z de 12 metres']))).toEqual({ type: 'nombre', valeur: 9 });
    expect(JSON.stringify(hautVise(jeu('heros a 6 metres', ['personnage a heros.x, heros.y, heros.z de taille'], ['variable taille = 1,8'])))).toMatch(/"nom":"taille".*0\.75/);
    expect(hautVise(jeu('partie.heros a 6 metres', ['personnage a partie.heros.x, partie.heros.y, partie.heros.z de 2 metres'], ['variable partie = fiche avec heros (fiche avec x 0 et y 0 et z 0)']))).toEqual({ type: 'nombre', valeur: 1.5 });
  });

  it('le point de la fiche pour tout le reste : une voiture, une fiche sans corps, un point calculé par le programme', () => {
    expect(hautVise(jeu('voiture a 6 metres', [PERSONNAGE]))).toBeUndefined();
    expect(hautVise(jeu('heros a 6 metres', []))).toBeUndefined();
    expect(hautVise(jeu('heros a 6 metres', ['sphere a heros.x, heros.y, heros.z de rayon 1 avec masse 2']))).toBeUndefined();
    expect(hautVise(jeu('regard a 6 metres', [PERSONNAGE], ['variable regard = fiche avec x 0 et y 1,6 et z 4']))).toBeUndefined();
    expect(hautVise(jeu('heros a 6 metres', ['pour chaque e dans equipe :', '    personnage a e.x, e.y, e.z de 1,8 metres'], ['variable equipe = [fiche avec x 1 et y 0 et z 1]']))).toBeUndefined();
  });

  it('chaque cible le reçoit', () => {
    const source = jeu('heros a 6 metres', [PERSONNAGE]);
    const options = { nom: 'p', source: 'p.humalis' };
    const tout = (fichiers: Iterable<[string, unknown]>) => [...fichiers].filter(([, c]) => typeof c === 'string').map(([, c]) => c).join('\n');
    expect(tout(genererProjetMoteur(application(source), options))).toMatch(/g: "suit", s: heros\.v, d: 6, cx: 0, cy: 1\.35, cz: 0/);
    expect(tout(genererProjetApple(application(source), options).fichiers)).toMatch(/genre: "suit".*cy: 1\.35/);
    expect(tout(genererProjetAndroid(application(source), options).fichiers)).toMatch(/genre = "suit".*cy = nombre\(1\.35\)/);
    expect(tout(genererProjetWindows(application(source), options).fichiers)).toMatch(/Genre = "suit".*Cy = 1\.35/);
    expect(tout(genererProjetGodot(application(source), options).fichiers)).toMatch(/"poursuite".*"cy": 1\.35/);
    expect(tout(genererProjetUnreal(application(source), options).fichiers)).toMatch(/"poursuite".*"cy".*1\.35/);
  });
});

/** La caméra du moteur web, avec ou sans murs. */
const moteur = new Function('effet', 'nettoyer', 'signalerErreur', 'tic', 'definirEcouteur', 'sinusExactHumalis', 'cosinusExactHumalis', 'tangenteExactHumalis', 'arcCosinusExactHumalis', 'atan2ExactHumalis', 'puissanceExacteHumalis', 'arcTangenteExactHumalis',
  `${JEUX3D_JS.replace(/^import .*$/gm, '').replace(/^export /gm, '')}; return { cameraDe, avancer };`)(() => {}, () => {}, (e: Error) => { throw e; }, { v: 0 }, () => {}, Math.sin, Math.cos, Math.tan, Math.acos, Math.atan2, Math.pow, Math.atan) as {
  cameraDe(etat: Record<string, unknown>, liste: object[]): { oeil: number[]; cible: number[] };
  avancer(etat: Record<string, unknown>): void;
};
const suivre = (y: number, d: number, cy?: number, st = false) => [{ g: 'suit', s: { x: 0, y, z: 0 }, d, cy, st }];

describe('la caméra', () => {
  it('cadre pareil un géant et un enfant, et garde son angle', () => {
    for (const taille of [0.5, 1.8, 20]) {
      const { oeil, cible } = moteur.cameraDe({}, suivre(0, taille * 3, taille * 0.75));
      expect(cible[1]! / taille).toBeCloseTo(0.75, 10);
      expect((oeil[1]! - cible[1]!) / taille).toBeCloseTo(1, 10);
      expect(oeil[2]! / taille).toBeCloseTo(-3, 10);
    }
    const sansCorps = moteur.cameraDe({}, suivre(0, 6));
    expect([...sansCorps.oeil, ...sansCorps.cible].map((v) => v + 0)).toEqual([0, 2, -6, 0, 0, 0]);
  });

  it('suit un saut tout de suite, et un personnage qui s’accroupit sans à-coup', () => {
    const etat: Record<string, unknown> = {};
    const vue = (y: number, cy: number) => (etat.camera = moteur.cameraDe(etat, suivre(y, 6, cy))) as { cible: number[] };
    expect(vue(0, 1.35).cible[1]).toBeCloseTo(1.35, 10);
    expect(vue(1, 1.35).cible[1]).toBeCloseTo(2.35, 10);
    expect(vue(0, 0.6).cible[1]).toBeCloseTo(1.35, 10);
    moteur.avancer(etat);
    expect(vue(0, 0.6).cible[1]).toBeCloseTo(1.35 - 0.75 * 0.15, 10);
    for (let i = 0; i < 90; i++) { moteur.avancer(etat); vue(0, 0.6); }
    expect(vue(0, 0.6).cible[1]).toBeCloseTo(0.6, 3);
  });

  it('cherche les murs depuis le point visé, jamais au-dessus du personnage', () => {
    const depuis: number[][] = [];
    const monde = { camera: (vise: number[], voulu: number[]) => { depuis.push([...vise]); return voulu; } };
    moteur.cameraDe({ monde }, suivre(0, 3, 0.375, true));
    expect(depuis.every((p) => p[1] === 0.375)).toBe(true);
    depuis.length = 0;
    moteur.cameraDe({ monde }, suivre(0, 3, undefined, true));
    expect(depuis.every((p) => p[1] === 1)).toBe(true);
  });

  it('ne change pas la fiche suivie', () => {
    const fiche = { x: 0, y: 0, z: 0 };
    moteur.cameraDe({}, [{ g: 'suit', s: fiche, d: 6, cy: 1.35 }]);
    expect(fiche).toEqual({ x: 0, y: 0, z: 0 });
  });
});
