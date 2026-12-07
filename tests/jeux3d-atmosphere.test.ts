// L'étape 5A des jeux, l'atmosphère (phrases 42, 43 et 44 de la proposition validée) :
// - 42 : ombres du soleil en cascades (`et ombres`, `et ombres sur 80 metres`) et `sans ombre` sur une forme ou un modèle ;
// - 43 : ciel physique (`ciel avec heure 17,5 et nuages 0,4`) ou panoramique (`ciel avec image "coucher-soleil.hdr"`, converti en .hciel) ;
// - 44 : brouillard (`brouillard entre 40 et 220 metres`, `avec couleur "#c9d9e8"`).
import { describe, it, expect } from 'vitest';
import { sinus, cosinus, tangente, arcCosinus, arcTangente2, puissance } from '../src/cibles/commun/maths-exactes.js';
import { readFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { programme, erreurs } from './analyse/aide.js';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { JEUX3D_JS } from '../src/cibles/commun/jeux3d-web.js';
import { traduireNuanceur, ECLAIRAGE, ATMOSPHERE, GLSL_PIXELS, GLSL_OMBRE_SOMMETS, GLSL_CIEL_PIXELS } from '../src/cibles/commun/nuanceurs.js';
import { convertirCiel, chargerCiels3d } from '../src/ri/ciels.js';
import type { FormeRI, SceneRI } from '../src/ri/jeux.js';

const scene3d = (...lignes: string[]) =>
  programme(
    'page "vallee" :',
    '>variable heure_jour = 16,5',
    '>variable taux_nuages = 0,35',
    '>titre "Vallée"',
    '>scene 3d "vallee" de 800 par 500 avec description "Une vallée éclairée par le soleil" :',
    ...lignes.map((l) => `>>${l}`),
  );

/** Fabrique une petite image Radiance .hdr (non-RLE ou RLE) de largeur × hauteur pixels. */
function fabriquerHdr(largeur: number, hauteur: number, rle = false): Uint8Array {
  const entete = `#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${hauteur} +X ${largeur}\n`;
  const morceaux: Uint8Array[] = [new TextEncoder().encode(entete)];
  for (let y = 0; y < hauteur; y++) {
    const haut = y < hauteur / 2;
    // RGBE : ciel bleu lumineux en haut, sol chaud en bas.
    const rgbe: [number, number, number, number] = haut ? [100, 160, 230, 129] : [140, 110, 80, 128];
    if (rle && largeur >= 8) {
      morceaux.push(new Uint8Array([2, 2, (largeur >> 8) & 255, largeur & 255]));
      for (let canal = 0; canal < 4; canal++) {
        // Répétition RLE : 128 + longueur, puis la valeur.
        morceaux.push(new Uint8Array([128 + largeur, rgbe[canal]!]));
      }
    } else {
      const ligne = new Uint8Array(largeur * 4);
      for (let x = 0; x < largeur; x++) {
        ligne[x * 4] = rgbe[0];
        ligne[x * 4 + 1] = rgbe[1];
        ligne[x * 4 + 2] = rgbe[2];
        ligne[x * 4 + 3] = rgbe[3];
      }
      morceaux.push(ligne);
    }
  }
  const total = morceaux.reduce((s, m) => s + m.byteLength, 0);
  const sortie = new Uint8Array(total);
  let pos = 0;
  for (const m of morceaux) {
    sortie.set(m, pos);
    pos += m.byteLength;
  }
  return sortie;
}

/** Fabrique un vrai fichier PNG RGBA 8 bits minimal (sans dépendance). */
function fabriquerPng(largeur: number, hauteur: number): Uint8Array {
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable[n] = c >>> 0;
  }
  const crc32 = (octets: Uint8Array) => {
    let c = 0xffffffff;
    for (const o of octets) c = crcTable[(c ^ o) & 0xff]! ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const morceau = (type: string, donnees: Uint8Array) => {
    const out = new Uint8Array(12 + donnees.byteLength);
    const v = new DataView(out.buffer);
    v.setUint32(0, donnees.byteLength, false);
    for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
    out.set(donnees, 8);
    v.setUint32(8 + donnees.byteLength, crc32(out.subarray(4, 8 + donnees.byteLength)), false);
    return out;
  };
  const ihdr = new Uint8Array(13);
  const vi = new DataView(ihdr.buffer);
  vi.setUint32(0, largeur, false);
  vi.setUint32(4, hauteur, false);
  ihdr[8] = 8; // 8 bits
  ihdr[9] = 6; // RGBA
  const brut = new Uint8Array(hauteur * (1 + largeur * 4));
  for (let y = 0; y < hauteur; y++) {
    const base = y * (1 + largeur * 4);
    brut[base] = 0; // filtre None
    for (let x = 0; x < largeur; x++) {
      const p = base + 1 + x * 4;
      brut[p] = y < hauteur / 2 ? 90 : 210;
      brut[p + 1] = y < hauteur / 2 ? 150 : 180;
      brut[p + 2] = y < hauteur / 2 ? 235 : 140;
      brut[p + 3] = 255;
    }
  }
  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const parties = [sig, morceau('IHDR', ihdr), morceau('IDAT', deflateSync(brut)), morceau('IEND', new Uint8Array(0))];
  const res = new Uint8Array(parties.reduce((s, p) => s + p.byteLength, 0));
  let offset = 0;
  for (const p of parties) {
    res.set(p, offset);
    offset += p.byteLength;
  }
  return res;
}

describe('jeux, étape 5A — lecture et analyse des phrases 42, 43 et 44', () => {
  it('accepte les ombres du soleil (avec ou sans portée) et « sans ombre » sur les formes et modèles', () => {
    expect(
      erreurs(
        scene3d(
          'lumiere du soleil venant de 1, -2, -1 avec intensite 3 et ombres',
          'cube a 0, 2, 0 de 1 par 1 par 1 avec couleur "#ffd23f" sans ombre',
          'sphere a 2, 1, 0 de rayon 1 sans ombre',
          'plan a 0, 0, 0 de 40 par 40 sans ombre',
          'modele "voiture.glb" a 0, 0, 0 sans ombre',
        ),
      ),
    ).toEqual([]);

    expect(
      erreurs(
        scene3d(
          'lumiere du soleil venant de 1, -2, -1 avec intensite 3 et ombres sur 80 metres',
          'cube a 0, 1, 0 de 1 par 1 par 1',
        ),
      ),
    ).toEqual([]);

    expect(
      erreurs(
        scene3d(
          'lumiere du soleil venant de 1, -2, -1 avec ombres sur 120 metres',
          'cube a 0, 1, 0 de 1 par 1 par 1',
        ),
      ),
    ).toEqual([]);
  });

  it('accepte le ciel physique (heure, nuages, variables) et le ciel panoramique (.hdr, .png, .jpg)', () => {
    expect(erreurs(scene3d('ciel avec heure 17,5 et nuages 0,4', 'plan a 0, 0, 0 de 20 par 20'))).toEqual([]);
    expect(erreurs(scene3d('ciel avec heure 12', 'plan a 0, 0, 0 de 20 par 20'))).toEqual([]);
    expect(erreurs(scene3d('ciel avec heure heure_jour et nuages taux_nuages', 'plan a 0, 0, 0 de 20 par 20'))).toEqual([]);
    expect(erreurs(scene3d('ciel avec image "coucher-soleil.hdr"', 'plan a 0, 0, 0 de 20 par 20'))).toEqual([]);
    expect(erreurs(scene3d('ciel avec image "panorama.png"', 'plan a 0, 0, 0 de 20 par 20'))).toEqual([]);
    expect(erreurs(scene3d('ciel avec image "horizon.jpg"', 'plan a 0, 0, 0 de 20 par 20'))).toEqual([]);
  });

  it('accepte le brouillard avec ou sans couleur', () => {
    expect(erreurs(scene3d('brouillard entre 40 et 220 metres', 'plan a 0, 0, 0 de 20 par 20'))).toEqual([]);
    expect(erreurs(scene3d('brouillard entre 30 et 180 metres avec couleur "#c9d9e8"', 'plan a 0, 0, 0 de 20 par 20'))).toEqual([]);
    expect(erreurs(scene3d('brouillard entre 0 et 100 metres avec couleur gris', 'plan a 0, 0, 0 de 20 par 20'))).toEqual([]);
  });

  it('refuse une heure hors de 0 à 24 et des nuages hors de 0 à 1', () => {
    expect(erreurs(scene3d('ciel avec heure 25'))[0]).toContain('va de 0 à 24');
    expect(erreurs(scene3d('ciel avec heure -1'))[0]).toContain('va de 0 à 24');
    expect(erreurs(scene3d('ciel avec heure 12 et nuages 1,5'))[0]).toContain('va de 0 à 1');
    expect(erreurs(scene3d('ciel avec heure 12 et nuages -0,2'))[0]).toContain('va de 0 à 1');
    expect(erreurs(scene3d('ciel avec heure "midi"'))[0]).toContain('est un nombre');
    expect(erreurs(scene3d('ciel avec heure 12 et nuages "plein"'))[0]).toContain('est un nombre');
  });

const erreursToutes = (src: string) =>
  compiler(src)
    .diagnostics.filter((d) => d.gravite === 'erreur')
    .map((d) => d.message);

  it('refuse un ciel mal formé, une image au mauvais format, ou deux ciels dans une scène', () => {
    expect(erreursToutes(scene3d('ciel'))[0]).toContain('se règle avec une heure ou une image');
    expect(erreursToutes(scene3d('ciel avec image "a.hdr" et heure 12'))[0]).toContain('pas les deux');
    expect(erreursToutes(scene3d('ciel avec nuages 0,4'))[0]).toContain('a besoin d’une heure');
    expect(erreursToutes(scene3d('ciel avec image heure_jour'))[0]).toContain('entre guillemets');
    expect(erreursToutes(scene3d('ciel avec image "ciel.bmp"'))[0]).toContain('.hdr, .png ou .jpg');
    expect(erreursToutes(scene3d('ciel avec heure 12', 'ciel avec heure 18'))[0]).toContain('un seul ciel');
  });

  it('refuse un brouillard dont le début dépasse ou égale la fin, négatif, ou en double', () => {
    expect(erreursToutes(scene3d('brouillard entre 220 et 40 metres'))[0]).toContain('avant sa fin');
    expect(erreursToutes(scene3d('brouillard entre 50 et 50 metres'))[0]).toContain('avant sa fin');
    expect(erreursToutes(scene3d('brouillard entre -10 et 100 metres'))[0]).toContain('positif ou nul');
    expect(erreursToutes(scene3d('brouillard entre 0 et 0 metres'))[0]).toContain('plus grande que 0');
    expect(erreursToutes(scene3d('brouillard entre 40 et 200 metres', 'brouillard entre 20 et 100 metres'))[0]).toContain('un seul brouillard');
    expect(erreursToutes(scene3d('brouillard de 40 a 200 metres'))[0]).toContain('entre');
  });

  it('refuse une portée d’ombres non positive, « sans » mal écrit, ou ciel/brouillard en 2D', () => {
    expect(erreursToutes(scene3d('lumiere du soleil venant de 1, -2, -1 avec ombres sur 0 metres'))[0]).toContain('plus grande que 0');
    expect(erreursToutes(scene3d('lumiere du soleil venant de 1, -2, -1 avec ombres sur -15 metres'))[0]).toContain('plus grande que 0');
    expect(erreursToutes(scene3d('cube a 0, 1, 0 de 1 par 1 par 1 sans reflet'))[0]).toContain('sans ombre');
    const scene2d = programme('page "p" :', '>titre "P"', '>scene "s" de 200 par 200 avec description "s" :', '>>ciel avec heure 12');
    expect(erreursToutes(scene2d)[0]).toContain('scène 3d');
  });
});

describe('jeux, étape 5A — la représentation intermédiaire', () => {
  const source = scene3d(
    'ciel avec heure 17,5 et nuages 0,4',
    'lumiere du soleil venant de 1, -2, -1 avec intensite 3 et ombres sur 80 metres',
    'brouillard entre 30 et 180 metres avec couleur "#c9d9e8"',
    'cube a 0, 2, 0 de 1 par 1 par 1 avec couleur "#ffd23f" sans ombre',
    'plan a 0, 0, 0 de 40 par 40',
  );
  const app = compiler(source).application!;
  const scene = app.ecrans[0]!.vue.find((n) => n.type === 'scene') as SceneRI;
  const formes = scene.corps.filter((n): n is FormeRI => n.type === 'forme');

  it('porte les champs d’ombres, de ciel et de brouillard dans la RI', () => {
    const ciel = formes.find((f) => f.genre === 'ciel')!;
    expect(ciel.heure).toEqual({ type: 'nombre', valeur: 17.5 });
    expect(ciel.nuages).toEqual({ type: 'nombre', valeur: 0.4 });
    const soleil = formes.find((f) => f.genre === 'soleil')!;
    expect(soleil.ombres).toBe(true);
    expect(soleil.porteeOmbres).toEqual({ type: 'nombre', valeur: 80 });
    const brouillard = formes.find((f) => f.genre === 'brouillard')!;
    expect(brouillard.debut).toEqual({ type: 'nombre', valeur: 30 });
    expect(brouillard.fin).toEqual({ type: 'nombre', valeur: 180 });
    expect(brouillard.couleur).toBeDefined();
    const cube = formes.find((f) => f.genre === 'cube')!;
    expect(cube.sansOmbre).toBe(true);
    const plan = formes.find((f) => f.genre === 'plan')!;
    expect(plan.sansOmbre).toBeUndefined();
  });
});

describe('jeux, étape 5A — le format panoramique .hciel', () => {
  it('convertit une image Radiance .hdr (brute et RLE) en .hciel avec fond, reflets et horizon', () => {
    for (const rle of [false, true]) {
      const hdr = fabriquerHdr(16, 8, rle);
      const res = convertirCiel('coucher-soleil.hdr', () => hdr);
      expect(new TextDecoder().decode(res.octets.subarray(0, 4))).toBe('HCIE');
      const vue = new DataView(res.octets.buffer, res.octets.byteOffset, res.octets.byteLength);
      expect(vue.getUint32(4, true)).toBe(1);
      const lenJson = vue.getUint32(8, true);
      const meta = JSON.parse(new TextDecoder().decode(res.octets.subarray(12, 12 + lenJson)));
      expect(meta.version).toBe(1);
      expect(meta.format).toBe('rgbm');
      expect(meta.tailleFond).toBeGreaterThanOrEqual(16);
      expect(meta.fond[1]).toBe(6 * meta.tailleFond * meta.tailleFond * 4);
      expect(meta.reflets.length).toBeGreaterThanOrEqual(3);
      expect(meta.horizon).toHaveLength(3);
      expect(meta.ambiante).toHaveLength(3);
    }
  });

  it('convertit une image .png en .hciel', () => {
    const png = fabriquerPng(16, 8);
    const res = convertirCiel('panorama.png', () => png);
    expect(new TextDecoder().decode(res.octets.subarray(0, 4))).toBe('HCIE');
    expect(res.horizon.every((v) => v >= 0 && v <= 1)).toBe(true);
  });

  it('signale une image introuvable ou corrompue', () => {
    expect(() => convertirCiel('absent.hdr', () => undefined)).toThrow('introuvable');
    expect(() => convertirCiel('casse.hdr', () => new Uint8Array([1, 2, 3, 4]))).toThrow();
    expect(() => convertirCiel('casse.png', () => new Uint8Array([1, 2, 3, 4]))).toThrow();
  });

  it('chargerCiels3d collecte et convertit les ciels panoramiques d’une application', () => {
    const app = compiler(scene3d('ciel avec image "coucher-soleil.hdr"', 'plan a 0, 0, 0 de 20 par 20')).application!;
    const hdr = fabriquerHdr(16, 8, true);
    const r = chargerCiels3d(app, (c) => (c === 'coucher-soleil.hdr' ? hdr : undefined));
    expect(r.erreurs).toEqual([]);
    expect(r.medias.get('coucher-soleil.hdr')?.genre).toBe('ciel');
    const manquant = chargerCiels3d(app, () => undefined);
    expect(manquant.erreurs[0]?.message).toContain('introuvable');
  });
});

describe('jeux, étape 5A — les nuanceurs unifiés', () => {
  it('traduit l’atmosphère (brouillard, ciel physique, RGBM, reflets, biais d’ombre) en GLSL, MSL et HLSL', () => {
    const tout = ECLAIRAGE + ATMOSPHERE;
    const glsl = traduireNuanceur(tout, 'glsl');
    expect(glsl).toContain('vec3 brouillardHumalis(');
    expect(glsl).toContain('vec3 cielPhysiqueHumalis(');
    expect(glsl).toContain('vec3 decoderRgbmHumalis(');
    expect(glsl).toContain('vec3 refletEnvironnementHumalis(');
    expect(glsl).toContain('float biaisOmbreHumalis(');
    expect(glsl).not.toMatch(/\b(let|fn|vec3f|f32)\b/);

    const msl = traduireNuanceur(tout, 'msl');
    expect(msl).toContain('float3 brouillardHumalis(');
    expect(msl).toContain('float3 cielPhysiqueHumalis(');
    expect(msl).not.toMatch(/\b\d+\.\d+(?!f)\b/);

    const hlsl = traduireNuanceur(tout, 'hlsl');
    expect(hlsl).toContain('float3 brouillardHumalis(');
    expect(hlsl).toContain('lerp(');
    expect(hlsl).not.toContain('mix(');
    expect(hlsl).not.toContain('fract(');

    expect(GLSL_OMBRE_SOMMETS).toContain('uLumiereVP');
    expect(GLSL_PIXELS).toContain('sampler2DArrayShadow');
    expect(GLSL_PIXELS).toContain('brouillardHumalis');
    expect(GLSL_CIEL_PIXELS).toContain('cielPhysiqueHumalis');
    expect(GLSL_CIEL_PIXELS).toContain('samplerCube');
  });
});

describe('jeux, étape 5A — les 4 plateformes 3D', () => {
  const sourcePhysique = scene3d(
    'ciel avec heure 17,5 et nuages 0,4',
    'lumiere du soleil venant de 1, -2, -1 avec intensite 3 et ombres sur 80 metres',
    'brouillard entre 30 et 180 metres avec couleur "#c9d9e8"',
    'cube a 0, 2, 0 de 1 par 1 par 1 avec couleur "#ffd23f" sans ombre',
    'plan a 0, 0, 0 de 40 par 40',
  );
  const sourcePano = scene3d(
    'ciel avec image "coucher-soleil.hdr"',
    'lumiere du soleil venant de 1, -2, -1 avec intensite 3 et ombres',
    'brouillard entre 40 et 220 metres',
    'cube a 0, 1, 0 de 1 par 1 par 1',
  );
  const appPhysique = compiler(sourcePhysique).application!;
  const appPano = compiler(sourcePano).application!;
  const mediasPano = chargerCiels3d(appPano, () => fabriquerHdr(16, 8, false)).medias;
  const tout = (f: Map<string, string>) => [...f.values()].join('\n');

  it('Web / bureau (WebGL 2) : ombres, ciel physique, ciel .hciel et brouillard', () => {
    const f1 = genererProjetMoteur(appPhysique, { nom: 'vallee', source: 'vallee.humalis' });
    const couche1 = [...f1].find(([n]) => n.startsWith('src/couches/') && n.endsWith('.js'))![1];
    expect(couche1).toContain('g: "ciel", he: 17.5, nu: 0.4');
    expect(couche1).toContain('om: true, po: 80');
    expect(couche1).toContain('g: "brouillard", c: \'#c9d9e8\', db: 30, fn: 180');
    expect(couche1).toContain('so: true');
    expect(f1.get('src/humalis/jeux3d.js')).toBe(JEUX3D_JS);
    expect(JEUX3D_JS).toContain('TEXTURE_2D_ARRAY');
    expect(JEUX3D_JS).toContain('TEXTURE_CUBE_MAP');

    // Vérifie aussi les calculs internes du moteur web : lireHciel, etatCielPhysique, matricesCascades.
    const sourceMoteur = JEUX3D_JS.replace(/^import .*$/gm, '').replace(/^export /gm, '');
    const interne = new Function('effet', 'nettoyer', 'signalerErreur', 'tic', 'definirEcouteur', 'sinusExactHumalis', 'cosinusExactHumalis', 'tangenteExactHumalis', 'arcCosinusExactHumalis', 'atan2ExactHumalis', 'puissanceExacteHumalis', `${sourceMoteur}; return { lireHciel, etatCielPhysique, matricesCascades };`)(
      () => {}, () => {}, (err: Error) => { throw err; }, { v: 0 }, () => {}, sinus, cosinus, tangente, arcCosinus, arcTangente2, puissance,
    );
    const midi = interne.etatCielPhysique(12);
    const minuit = interne.etatCielPhysique(0);
    expect(midi.versSoleil[1]).toBeGreaterThan(0.8);
    expect(midi.forceSoleil).toBeGreaterThan(2.5);
    expect(minuit.versSoleil[1]).toBeLessThan(-0.8);
    expect(minuit.forceSoleil).toBe(0);
    const casc = interne.matricesCascades({ oeil: [0, 2, 8], cible: [0, 0, 0], champ: 60 }, 1.6, [0.4, -0.8, -0.4], 80);
    expect(casc.matrices).toHaveLength(3);
    expect(casc.coupes[2]).toBe(80);
    const hc = convertirCiel('coucher-soleil.hdr', () => fabriquerHdr(16, 8, true)).octets;
    const lu = interne.lireHciel(hc.buffer.slice(hc.byteOffset, hc.byteOffset + hc.byteLength), 'coucher-soleil.hdr.hciel');
    expect(lu.tailleFond).toBeGreaterThanOrEqual(16);
    expect(lu.reflets.length).toBeGreaterThanOrEqual(3);

    const f2 = genererProjetMoteur(appPano, { nom: 'pano', source: 'pano.humalis', medias: mediasPano });
    const couche2 = [...f2].find(([n]) => n.startsWith('src/couches/') && n.endsWith('.js'))![1];
    expect(couche2).toContain('ci: "/ciels/coucher-soleil.hdr.hciel"');
    expect(f2.has('public/ciels/coucher-soleil.hdr.hciel')).toBe(true);
  });

  it('sans ombres : le soleil généré ne porte pas de champ d’ombre', () => {
    const simple = compiler(scene3d('lumiere du soleil venant de 1, -2, -1 avec intensite 3', 'cube a 0, 1, 0 de 1 par 1 par 1')).application!;
    const f = genererProjetMoteur(simple, { nom: 'simple', source: 'simple.humalis' });
    const couche = [...f].find(([n]) => n.startsWith('src/couches/') && n.endsWith('.js'))![1];
    expect(couche).not.toContain('om: true');
    expect(couche).not.toContain('so: true');
  });

  it('Apple (Metal) : ombres en cascades, ciel physique/cube et brouillard', async () => {
    const { genererProjetApple } = await import('../src/cibles/apple/projet.js');
    const { fichiers, diagnostics } = genererProjetApple(appPhysique, { nom: 'vallee', source: 'vallee.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const code = tout(fichiers);
    expect(code).toContain('depth2d_array<float>');
    expect(code).toContain('sample_compare');
    expect(code).toContain('texturecube<float>');
    expect(code).toContain('cielPhysiqueHumalis');
    expect(code).toContain('brouillardHumalis');
    expect(code).toContain('ombres: true');
    expect(code).toContain('porteeOmbres: 80');
    expect(code).toContain('sansOmbre: true');
    expect(code).toContain('genre: "ciel", heure: 17.5, nuages: 0.4');
    expect(code).toContain('genre: "brouillard"');

    const pano = genererProjetApple(appPano, { nom: 'pano', source: 'pano.humalis', medias: mediasPano });
    expect([...pano.fichiers.keys()].some((k) => k.endsWith('.hciel'))).toBe(true);
  });

  it('Android (OpenGL ES 3.0) : ombres en cascades, ciel physique/cube et brouillard', async () => {
    const { genererProjetAndroid } = await import('../src/cibles/android/projet.js');
    const { fichiers, diagnostics } = genererProjetAndroid(appPhysique, { nom: 'vallee', source: 'vallee.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const code = tout(fichiers);
    expect(code).toContain('GL_TEXTURE_2D_ARRAY');
    expect(code).toContain('GL_TEXTURE_CUBE_MAP');
    expect(code).toContain('glPolygonOffset');
    expect(code).toContain('ombres = true');
    expect(code).toContain('porteeOmbres = nombre(80.0)');
    expect(code).toContain('sansOmbre = true');
    expect(code).toContain('genre = "ciel", heure = nombre(17.5), nuages = nombre(0.4)');
    expect(code).toContain('genre = "brouillard"');

    const pano = genererProjetAndroid(appPano, { nom: 'pano', source: 'pano.humalis', medias: mediasPano });
    expect([...pano.fichiers.keys()].some((k) => k.endsWith('.hciel'))).toBe(true);
  });

  it('Windows (Direct3D 11 / Vortice) : ombres en cascades, ciel physique/cube et brouillard', async () => {
    const { genererProjetWindows } = await import('../src/cibles/windows/projet.js');
    const { fichiers, diagnostics } = genererProjetWindows(appPhysique, { nom: 'vallee', source: 'vallee.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const code = tout(fichiers);
    expect(code).toContain('Texture2DArray<float>');
    expect(code).toContain('SampleCmpLevelZero');
    expect(code).toContain('TextureCube');
    expect(code).toContain('cielPhysiqueHumalis');
    expect(code).toContain('brouillardHumalis');
    expect(code).toContain('Ombres = true');
    expect(code).toContain('PorteeOmbres = 80d');
    expect(code).toContain('SansOmbre = true');
    expect(code).toContain('Genre = "ciel", Heure = 17.5d, Nuages = 0.4d');
    expect(code).toContain('Genre = "brouillard"');

    const pano = genererProjetWindows(appPano, { nom: 'pano', source: 'pano.humalis', medias: mediasPano });
    expect([...pano.fichiers.keys()].some((k) => k.endsWith('.hciel'))).toBe(true);
  });

  it('l’exemple exemples/jeux/atmosphere/atmosphere.humalis compile sans erreur sur les 4 cibles', async () => {
    const src = readFileSync(new URL('../exemples/jeux/atmosphere/atmosphere.humalis', import.meta.url), 'utf8');
    const res = compiler(src);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const app = res.application!;
    expect(genererProjetMoteur(app, { nom: 'atmosphere', source: 'atmosphere.humalis' }).has('src/humalis/jeux3d.js')).toBe(true);
    const { genererProjetApple } = await import('../src/cibles/apple/projet.js');
    expect(genererProjetApple(app, { nom: 'atmosphere', source: 'atmosphere.humalis' }).diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const { genererProjetAndroid } = await import('../src/cibles/android/projet.js');
    expect(genererProjetAndroid(app, { nom: 'atmosphere', source: 'atmosphere.humalis' }).diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const { genererProjetWindows } = await import('../src/cibles/windows/projet.js');
    expect(genererProjetWindows(app, { nom: 'atmosphere', source: 'atmosphere.humalis' }).diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  });
});
