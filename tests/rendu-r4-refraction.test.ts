// Le rendu réaliste, palier R4c : la réfraction (phrase 71, « et transparence 1 et refraction 1,5 »), lue dans la copie
// de la scène (celle de l'eau, choix C12), écrite une fois en WGSL et vérifiée en l'exécutant.
import { describe, it, expect } from 'vitest';
import { nuanceurEnJs } from '../src/cibles/commun/nuanceur-js.js';
import { ATMOSPHERE, ECLAIRAGE, GLSL_PIXELS_R1 } from '../src/cibles/commun/nuanceurs.js';
import { GLSL_PIXELS_R1_HD } from '../src/cibles/commun/rendu-realiste.js';
import { versIndirecte } from '../src/cibles/commun/lumiere-indirecte.js';
import { versReflets } from '../src/cibles/commun/reflets.js';
import { MATIERES_FINES, REFLET_FIN, REFRACTION, TAILLE_MATIERE_FINE, versFines } from '../src/cibles/commun/matieres-fines.js';
import { MSL_MATIERE } from '../src/cibles/apple/jeux3d.js';
import { HLSL_MATIERE } from '../src/cibles/windows/jeux3d.js';

type V = number[];
const f = nuanceurEnJs<{
  refractionHumalis: (c: V, alpha: number, fond: V, teinte: V, env: V, n: V, v: V, indice: number) => V;
  decalageRefractionHumalis: (n: V, v: V, indice: number, droite: V, haut: V) => V;
  fondLineaireHumalis: (c: V, lineaire: number) => V;
  finirHumalis: (c: V) => V;
}>(ECLAIRAGE + ATMOSPHERE + MATIERES_FINES + REFLET_FIN + REFRACTION);
const N = [0, 0, 1];
const norme = (a: V) => { const l = Math.hypot(...a); return a.map((x) => x / l); };

describe('R4c — la réfraction en WGSL', () => {
  it('un matériau opaque (alpha 1) garde sa lumière ; un verre (alpha 0) montre le fond teinté et le ciel selon Fresnel', () => {
    const c = [0.3, 0.2, 0.1];
    f.refractionHumalis(c, 1, [1, 1, 1], [1, 1, 1], [0, 0, 0], N, N, 1.5).forEach((x, i) => expect(x).toBeCloseTo(c[i]!, 12));
    const verre = f.refractionHumalis(c, 0, [0.5, 0.5, 0.5], [1, 0.5, 0.5], [2, 2, 2], N, N, 1.5);
    // De face, l'indice 1,5 renvoie 4 % : ((1,5 − 1) / (1,5 + 1))².
    expect(verre[0]).toBeCloseTo(0.5 * 0.96 + 2 * 0.04, 9);
    expect(verre[1]).toBeCloseTo(0.25 * 0.96 + 2 * 0.04, 9);
    // En rasant, presque tout est reflet.
    const rasant = f.refractionHumalis(c, 0, [0.5, 0.5, 0.5], [1, 1, 1], [2, 2, 2], N, norme([1, 0, 0.02]), 1.5);
    expect(rasant[0]!).toBeGreaterThan(1.5);
  });
  it('le fond se décale selon la normale et l’indice, pas de face ni avec l’indice 1', () => {
    const droite = [1, 0, 0], haut = [0, 1, 0];
    expect(f.decalageRefractionHumalis(N, N, 1.5, droite, haut).map((x) => Math.abs(x))).toEqual([0, 0]);
    const v = norme([0.6, 0, 1]);
    f.decalageRefractionHumalis(N, v, 1, droite, haut).forEach((x) => expect(x).toBeCloseTo(0, 9));
    const d = f.decalageRefractionHumalis(N, v, 1.5, droite, haut);
    expect(Math.abs(d[0]!)).toBeGreaterThan(0.01);
    expect(d[1]).toBeCloseTo(0, 9);
    // Plus l'indice est fort, plus le fond se tord.
    expect(Math.abs(f.decalageRefractionHumalis(N, v, 2.4, droite, haut)[0]!)).toBeGreaterThan(Math.abs(d[0]!));
  });
  it('le fond recopié revient en lumière linéaire (sans rendu réaliste, il était déjà fini pour l’écran)', () => {
    const l = [0.2, 1.5, 4];
    const fini = f.finirHumalis(l);
    f.fondLineaireHumalis(fini, 0).forEach((x, i) => expect(x).toBeCloseTo(l[i]!, 3));
    expect(f.fondLineaireHumalis(l, 1)).toEqual(l);
  });
});

describe('R4c — la réfraction dans la variante « fines »', () => {
  for (const [langue, source, lecture] of [['glsl', GLSL_PIXELS_R1, 'texture(uFondRefraction'], ['msl', MSL_MATIERE, 'fondRefraction.sample('], ['hlsl', HLSL_MATIERE, 'uFondRefraction.Sample(']] as const) {
    it(`${langue} : le verre lit la copie de la scène et devient opaque ; la matière passe à ${TAILLE_MATIERE_FINE} vec4`, () => {
      const s = versFines(source, langue);
      expect(s).toContain(lecture);
      expect(s).toMatch(/c = refractionHumalis\(c, alpha, /);
      expect(s).toMatch(/alpha = 1\.0/);
      if (langue !== 'msl') expect(s).toContain(`uMatiere[${TAILLE_MATIERE_FINE}];`);
    });
  }
});

describe('R4c — WebGL et OpenGL ES : seize images au plus dans un programme', () => {
  // Le programme le plus chargé (exemple de la Zone 8, la villa) : rendu réaliste, lumière indirecte, lieux de reflets
  // et un verre de modèle. WebGL refuse de lier un programme de pixels qui déclare plus de seize images
  // (MAX_TEXTURE_IMAGE_UNITS) : la copie de la scène prend le nom de l'image de pente (unité 7, terrains seulement).
  it('la variante « fines » du programme complet déclare seize images au plus', () => {
    const complet = versFines(versReflets(versIndirecte(GLSL_PIXELS_R1_HD, 'glsl'), 'glsl'), 'glsl');
    const images = complet.match(/^uniform\s+(?:highp\s+|mediump\s+|lowp\s+)?sampler\w+\s+\w+;/gm) ?? [];
    expect(images.length).toBeLessThanOrEqual(16);
    expect(complet).toContain('texture(uFondRefraction');
  });
});
