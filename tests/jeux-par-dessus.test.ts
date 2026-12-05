// L'interface par-dessus une scène (phrases I1, I2, I3 validées le 2 déc.) :
// - par-dessus la scene :            (dans une scène 2d ou 3d, une fois)
// - texte "Score : {score}" en haut a gauche          (les neuf places)
// - vue de dessus de 160 par 160 en bas a gauche qui suit voiture avec hauteur 120 metres
//
// Couvre : lecture et refus (grammaire et analyse), représentation intermédiaire, formules communes de la vue de
// dessus et leur recopie, code produit sur le moteur web, Apple, Android et Windows, et l'exemple.
import { describe, it, expect } from 'vitest';
import { programme } from './analyse/aide.js';
import { analyser } from '../src/lexer/lexer.js';
import { analyserSyntaxe } from '../src/parser/parser.js';
import { compiler } from '../src/compilateur.js';
import type { Element } from '../src/parser/ast.js';
import type { ParDessusScene, Scene, VueDessus } from '../src/parser/ast-jeux.js';
import type { FormeRI, SceneRI } from '../src/ri/jeux.js';
import { readFileSync } from 'node:fs';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { JEUX3D_JS } from '../src/cibles/commun/jeux3d-web.js';
import {
  DEMI_ETENDUE_VIDE,
  HAUTEUR_VUE_DESSUS_MIN,
  MARGE_VUE_DESSUS,
  TAN_DEMI_CHAMP_VUE_DESSUS,
  etendueVueDessus,
  hauteurVueDessus,
  matriceVueDessus,
  vueDessusCs,
  vueDessusJs,
  vueDessusKotlin,
  vueDessusSwift,
  RythmeVueDessus,
  tailleTextureVueDessus,
  TEXTURE_VUE_DESSUS_MIN,
  TEXTURE_VUE_DESSUS_MAX,
  SEUIL_LOURDE_MS,
  SEUIL_LEGERE_MS,
  LISSAGE_IMAGE,
  RESOLUTION_VUE_DESSUS,
} from '../src/cibles/commun/vue-dessus.js';

const erreursDe = (source: string) => compiler(source).diagnostics.filter((d) => d.gravite === 'erreur' && d.categorie !== 'accessibilite').map((d) => d.message);

/** Une page avec une scène 3d dont les lignes sont `lignes` (indentées d'un cran sous la scène). */
const page3d = (lignes: string[], avant: string[] = [], apres: string[] = []) =>
  programme(
    'page "course" :',
    '>variable voiture = fiche avec x 0 et y 0 et z 0 et largeur 2 et hauteur 1 et profondeur 4',
    '>variable tour = 1',
    '>variable vie = 80',
    '>variable en_pause = faux',
    ...avant.map((l) => `>${l}`),
    '>scene 3d "course" de 960 par 540 avec description "Une voiture sur un circuit" :',
    '>>camera qui suit voiture a 7 metres derriere',
    '>>cube a voiture.x, voiture.y, voiture.z de 2 par 1 par 4 avec couleur rouge',
    ...lignes.map((l) => `>>${l}`),
    ...apres.map((l) => `>${l}`),
  );

/** Une page avec une scène 2d. */
const page2d = (lignes: string[], apres: string[] = []) =>
  programme(
    'page "jeu" :',
    '>variable score = 0',
    '>variable heros = fiche avec x 10 et y 10 et largeur 20 et hauteur 20',
    '>scene "terrain" de 800 par 600 avec description "Le terrain" et fond "#101820" :',
    '>>camera qui suit heros dans un monde de 4000 par 600',
    '>>rectangle a heros.x, heros.y de 20 par 20 avec couleur blanc',
    ...lignes.map((l) => `>>${l}`),
    ...apres.map((l) => `>${l}`),
  );

const sceneDe = (source: string): Scene => {
  const pages = analyserSyntaxe(analyser(source)) as unknown;
  let trouvee: Scene | undefined;
  const voir = (x: unknown): void => {
    if (trouvee || !x || typeof x !== 'object') return;
    if (Array.isArray(x)) return x.forEach(voir);
    const o = x as Record<string, unknown>;
    if (o.type === 'Scene') {
      trouvee = o as unknown as Scene;
      return;
    }
    Object.values(o).forEach(voir);
  };
  voir(pages);
  if (!trouvee) throw new Error('pas de scène');
  return trouvee;
};

const parDessusDe = (scene: Scene): ParDessusScene => scene.corps.find((i): i is ParDessusScene => i.type === 'ParDessusScene')!;

const sceneRI = (source: string): SceneRI => {
  const res = compiler(source);
  expect(res.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return res.application!.ecrans[0]!.vue.find((n): n is SceneRI => n.type === 'scene')!;
};

describe('I1 et I2 : le bloc « par-dessus la scene » et les neuf places', () => {
  it('lit les phrases validées dans une scène 3d, sans erreur', () => {
    const source = page3d([
      'par-dessus la scene :',
      '>texte "Tour {tour} sur 3" en haut a gauche',
      '>progression vie avec maximum 100 et description "Vie" en haut a droite',
      '>bouton "Pause" en bas a droite',
    ], [], ['quand l\'utilisateur clique sur "Pause" :', '>changer en_pause par vrai']);
    expect(erreursDe(source)).toEqual([]);
    const bloc = parDessusDe(sceneDe(source));
    expect(bloc).toBeDefined();
    const places = bloc.corps.map((i) => (i as Element).place);
    expect(places).toEqual(['haut-gauche', 'haut-droite', 'bas-droite']);
  });

  it('lit les neuf places, et la place avant « avec » comme à la fin de la ligne', () => {
    const lignes = [
      ['en haut a gauche', 'haut-gauche'],
      ['en haut', 'haut'],
      ['en haut a droite', 'haut-droite'],
      ['a gauche', 'gauche'],
      ['au centre', 'centre'],
      ['a droite', 'droite'],
      ['en bas a gauche', 'bas-gauche'],
      ['en bas', 'bas'],
      ['en bas a droite', 'bas-droite'],
    ] as const;
    const source = page2d([
      'par-dessus la scene :',
      ...lignes.map(([p], i) => (i % 2 === 0 ? `>texte "Ligne ${i}" ${p}` : `>texte "Ligne ${i}" avec taille grande ${p}`)),
      '>texte "Prêt ?" au centre avec taille tres_grande',
    ]);
    expect(erreursDe(source)).toEqual([]);
    const bloc = parDessusDe(sceneDe(source));
    expect(bloc.corps.map((i) => (i as Element).place)).toEqual([...lignes.map(([, p]) => p), 'centre']);
    const pret = bloc.corps.at(-1) as Element;
    expect(pret.styles.some((s) => s.propriete === 'taille')).toBe(true);
  });

  it('lit des « si » dont les branches ont des éléments placés', () => {
    const source = page3d([
      'par-dessus la scene :',
      '>si en_pause est vrai :',
      '>>texte "En pause" au centre',
      '>sinon :',
      '>>texte "Tour {tour}" en haut',
    ]);
    expect(erreursDe(source)).toEqual([]);
  });

  it('refuse une place hors de « par-dessus la scene »', () => {
    expect(erreursDe(programme('page "a" :', '>texte "Bonjour" en haut a gauche')).join('\n')).toMatch(/par-dessus la scene/);
  });

  it('refuse un élément sans place dans le bloc', () => {
    expect(erreursDe(page3d(['par-dessus la scene :', '>texte "Score"'])).join('\n')).toMatch(/sa place/);
  });

  it('refuse un second bloc, un bloc dans un « si » et un bloc hors d’une scène', () => {
    expect(erreursDe(page3d(['par-dessus la scene :', '>texte "a" en haut', 'par-dessus la scene :', '>texte "b" en bas'])).join('\n')).toMatch(/une seule fois/);
    expect(erreursDe(page3d(['si tour est egal a 1 :', '>par-dessus la scene :', '>>texte "a" en haut'])).join('\n')).toMatch(/directement dans la scène/);
    expect(erreursDe(programme('page "a" :', '>par-dessus la scene :', '>>texte "a" en haut')).join('\n')).toMatch(/dans une scène/);
  });

  it('refuse une forme de scène, une boucle et un champ dans le bloc', () => {
    expect(erreursDe(page2d(['par-dessus la scene :', '>rectangle a 0, 0 de 10 par 10 en haut'])).join('\n')).toMatch(/par-dessus la scene/);
    expect(erreursDe(page3d(['par-dessus la scene :', '>pour chaque n dans [1, 2] :', '>>texte "{n}" en haut'])).join('\n')).toMatch(/pour chaque/);
    expect(erreursDe(page3d(['par-dessus la scene :', '>champ "Nom" en haut'])).join('\n')).toMatch(/par-dessus la scene/);
  });

  it('le bouton du bloc reste visé par « quand l’utilisateur clique sur »', () => {
    const scene = sceneRI(page3d(['par-dessus la scene :', '>bouton "Pause" en bas a droite'], [], ['quand l\'utilisateur clique sur "Pause" :', '>changer en_pause par vrai']));
    const entree = scene.parDessus![0]!;
    expect(entree.place).toBe('bas-droite');
    expect(entree.noeud.type).toBe('element');
    const res = compiler(page3d(['par-dessus la scene :', '>bouton "Pause" en bas a droite'], [], ['quand l\'utilisateur clique sur "Pause" :', '>changer en_pause par vrai']));
    const gestionnaires = res.application!.ecrans[0]!.gestionnaires;
    expect(gestionnaires.some((g) => g.declencheur === 'clic' && g.cibles.includes((entree.noeud as { id: string }).id))).toBe(true);
  });
});

describe('I3 : la vue de dessus', () => {
  it('lit « vue de dessus de L par H [place] [qui suit …] [avec hauteur N metres] »', () => {
    const source = page3d([
      'par-dessus la scene :',
      '>vue de dessus de 160 par 160 en bas a gauche qui suit voiture',
      '>vue de dessus de 200 par 200 en haut a droite avec hauteur 120 metres',
    ]);
    expect(erreursDe(source)).toEqual([]);
    const [a, b] = parDessusDe(sceneDe(source)).corps as VueDessus[];
    expect(a).toMatchObject({ type: 'VueDessus', largeur: 160, hauteur: 160, place: 'bas-gauche' });
    expect(a!.suivi).toBeDefined();
    expect(b).toMatchObject({ type: 'VueDessus', largeur: 200, hauteur: 200, place: 'haut-droite' });
    expect(b!.hauteurVue).toBeDefined();
  });

  it('lit la vue de dessus d’une scène 2d', () => {
    expect(erreursDe(page2d(['par-dessus la scene :', '>vue de dessus de 200 par 120 en bas a droite']))).toEqual([]);
  });

  it('refuse la vue de dessus hors du bloc, « qui suit » et « avec hauteur » en 2d, une taille ou une hauteur fausses', () => {
    expect(erreursDe(page3d(['vue de dessus de 160 par 160 en bas a gauche'])).join('\n')).toMatch(/par-dessus la scene/);
    expect(erreursDe(page2d(['par-dessus la scene :', '>vue de dessus de 200 par 120 en bas qui suit heros'])).join('\n')).toMatch(/3d/);
    expect(erreursDe(page2d(['par-dessus la scene :', '>vue de dessus de 200 par 120 en bas avec hauteur 50 metres'])).join('\n')).toMatch(/3d/);
    expect(erreursDe(page3d(['par-dessus la scene :', '>vue de dessus de 8 par 160 en bas'])).join('\n')).toMatch(/16 à 4000/);
    expect(erreursDe(page3d(['par-dessus la scene :', '>vue de dessus de 160 par 160 en bas avec hauteur 0 metres'])).join('\n')).toMatch(/plus que 0/);
    expect(erreursDe(page3d(['par-dessus la scene :', '>vue de dessus de 160 par 160'])).join('\n')).toMatch(/sa place/);
  });
});

describe('La représentation intermédiaire', () => {
  it('donne à la scène ses entrées placées et ajoute une forme « dessus » en fin de formes', () => {
    const scene = sceneRI(page3d([
      'par-dessus la scene :',
      '>texte "Tour {tour} sur 3" en haut a gauche',
      '>vue de dessus de 160 par 160 en bas a gauche qui suit voiture avec hauteur 80 metres',
    ]));
    expect(scene.parDessus!.map((e) => [e.place, e.noeud.type])).toEqual([['haut-gauche', 'element'], ['bas-gauche', 'vueDessus']]);
    const vue = scene.parDessus![1]!.noeud as Extract<SceneRI['corps'][number], { type: 'vueDessus' }>;
    expect(vue).toMatchObject({ scene: scene.id, rang: 0, largeur: 160, hauteur: 160 });
    const derniere = scene.corps.at(-1) as FormeRI;
    expect(derniere).toMatchObject({ type: 'forme', genre: 'dessus', cle: 0 });
    expect(derniere.suivi).toBeDefined();
    expect(derniere.hauteur).toBeDefined();
    expect(scene.corps.some((n) => (n as { type: string }).type === 'parDessus')).toBe(false);
  });

  it('descend un « si » jusqu’à chaque élément, qui garde sa place', () => {
    const scene = sceneRI(page3d([
      'par-dessus la scene :',
      '>si en_pause est vrai :',
      '>>texte "En pause" au centre',
      '>>bouton "Reprendre" en bas',
      '>sinon :',
      '>>texte "Tour {tour}" en haut',
    ]));
    expect(scene.parDessus!.map((e) => e.place)).toEqual(['centre', 'bas', 'haut']);
    for (const e of scene.parDessus!) expect(e.noeud.type).toBe('condition');
    const sinon = scene.parDessus![2]!.noeud as Extract<SceneRI['corps'][number], { type: 'condition' }>;
    expect(sinon.alors).toEqual([]);
    expect(sinon.sinon).toHaveLength(1);
  });

  it('une scène sans bloc garde exactement sa représentation', () => {
    const scene = sceneRI(page3d([]));
    expect(scene.parDessus).toBeUndefined();
    expect(scene.corps.some((n) => n.type === 'forme' && n.genre === 'dessus')).toBe(false);
  });
});

describe('Les formules communes de la vue de dessus et leur recopie', () => {
  it('hauteur par défaut, étendue et matrice de vue', () => {
    expect(hauteurVueDessus(0)).toBe(HAUTEUR_VUE_DESSUS_MIN);
    expect(hauteurVueDessus(100)).toBeCloseTo((100 * MARGE_VUE_DESSUS) / Math.tan(Math.PI / 6), 9);
    expect(etendueVueDessus([])).toEqual({ cx: 0, cz: 0, demi: DEMI_ETENDUE_VIDE });
    expect(etendueVueDessus([[10, -20, 5, 5], [50, 20, 10, 10]])).toEqual({ cx: 32.5, cz: 2.5, demi: 27.5 });
    // Un point 10 m sous l'œil est droit devant (x = y = 0, z = -10) ; le nord (-z) est en haut de l'écran.
    const m = matriceVueDessus(3, 50, -7);
    const appliquer = (p: number[]) => [0, 1, 2].map((r) => m[r]! * p[0]! + m[4 + r]! * p[1]! + m[8 + r]! * p[2]! + m[12 + r]!);
    expect(appliquer([3, 40, -7])).toEqual([0, 0, -10]);
    expect(appliquer([3, 50, -8])[1]).toBeCloseTo(1, 9);
    expect(appliquer([4, 50, -7])[0]).toBeCloseTo(1, 9);
  });

  it('recopie les mêmes nombres en JavaScript, Swift, Kotlin et C#', () => {
    const nombres = [String(TAN_DEMI_CHAMP_VUE_DESSUS), String(MARGE_VUE_DESSUS)];
    for (const code of [vueDessusJs(), vueDessusSwift(), vueDessusKotlin(), vueDessusCs()]) {
      for (const n of nombres) expect(code).toContain(n);
      expect(code).toMatch(/30(\.0)?\b/);
      expect(code).toMatch(/1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, -ex, ez, -ey, 1|SIMD4<Float>\(0, -1, 0, 0\)|1f, 0f, 0f, 0f, 0f, 0f, 1f, 0f, 0f, -1f, 0f, 0f, -ex, ez, -ey, 1f/);
    }
  });
});

/** Le module produit sans ses import/export : ses fonctions internes, et sa syntaxe vérifiée. */
const interne = (source: string, noms: string[], parametres: string[]): Record<string, (...a: unknown[]) => unknown> =>
  new Function(...parametres, `${source.replace(/^import .*$/gm, '').replace(/^export /gm, '')}; return { ${noms.join(', ')} };`)(...parametres.map(() => () => undefined));

describe('Le moteur web et le bureau', () => {
  const source3d = page3d([
    'par-dessus la scene :',
    '>texte "Tour {tour} sur 3" en haut a gauche',
    '>progression vie avec maximum 100 et description "Vie" en haut a droite',
    '>bouton "Pause" en bas a droite',
    '>vue de dessus de 160 par 160 en bas a gauche qui suit voiture',
  ], [], ['quand l\'utilisateur clique sur "Pause" :', '>changer en_pause par vrai']);

  const pageDe = (fichiers: Map<string, string>) =>
    [...fichiers.entries()].filter(([k]) => k === 'index.html' || k.startsWith('src/pages/') || k.startsWith('src/routes/') || k.startsWith('src/couches/')).map(([, v]) => v).join('\n');

  it('pose le canevas dans un cadre, les éléments dans leurs places, et la case de la vue de dessus', () => {
    const app = compiler(source3d).application!;
    const fichiers = genererProjetMoteur(app, { nom: 'course', source: 'course.humalis' });
    const page = pageDe(fichiers);
    expect(page).toContain('humalis-scene-cadre');
    expect(page).toContain('humalis-place humalis-place-haut-gauche');
    expect(page).toContain('humalis-place humalis-place-bas-droite');
    expect(page).toContain('data-humalis-dessus');
    expect(page).toMatch(/16\.6667cqw/);
    // L'ordre des places : haut-gauche, haut-droite, bas-gauche, bas-droite.
    expect(page.indexOf('humalis-place-haut-gauche')).toBeLessThan(page.indexOf('humalis-place-haut-droite'));
    expect(page.indexOf('humalis-place-bas-gauche')).toBeLessThan(page.indexOf('humalis-place-bas-droite'));
    const css = fichiers.get('src/humalis/styles.css')!;
    expect(css).toContain('env(safe-area-inset-top)');
    expect(css).toContain('.humalis-par-dessus');
    expect(css).toContain('pointer-events: none');
    expect(css).toContain('column-reverse');
  });

  it('dessine la vue de dessus 3d par une seconde passe découpée (viewport, scissor), sans ombres', () => {
    const app = compiler(source3d).application!;
    const fichiers = genererProjetMoteur(app, { nom: 'course', source: 'course.humalis' });
    const jeux3d = fichiers.get('src/humalis/jeux3d.js') ?? JEUX3D_JS;
    expect(jeux3d).toContain('gl.scissor(r.x, y, r.l, r.h)');
    expect(jeux3d).toContain('passeCouleur(vp, oeil, false)');
    expect(jeux3d).toContain('cascades && principale ? 1 : 0');
    const pageJs = pageDe(fichiers);
    expect(pageJs).toMatch(/g: "dessus"[^}]*k: 0/);
    const f = interne(jeux3d, ['etendueVueDessus', 'hauteurVueDessus', 'boitesEtendue', 'matriceVueDessus'], ['effet', 'nettoyer', 'signal', 'signalerErreur', 'tic', 'definirEcouteur', 'caseVueDessus', 'DESSINS']);
    expect(f.hauteurVueDessus!(0)).toBe(30);
    expect(f.boitesEtendue!([{ g: 'cube', x: 10, z: 0, l: 4, p: 2 }, { g: 'terrain', x: 0, z: 0, l: 200, p: 100 }], [{ g: 'zone', x: 300, z: 0, r: 50 }])).toEqual([[10, 0, 2, 1], [0, 0, 100, 50], [300, 0, 50, 50]]);
  });

  it('dessine la vue de dessus 2d dans sa case, avec le cadre de la caméra', () => {
    const app = compiler(page2d(['par-dessus la scene :', '>texte "Score : {score}" en haut a gauche', '>vue de dessus de 200 par 120 en bas a droite'])).application!;
    const fichiers = genererProjetMoteur(app, { nom: 'jeu', source: 'jeu.humalis' });
    const jeux = fichiers.get('src/humalis/jeux.js')!;
    expect(jeux).toContain('export function caseVueDessus(toile, rang)');
    expect(jeux).toContain('peindreVuesDessus(toile, ctx, options, formes, fond, etat)');
    expect(jeux).toContain('ctx.clip()');
    interne(jeux, ['caseVueDessus'], ['signal', 'effet', 'nettoyer', 'sansSuivi', 'signalerErreur', 'imageDuSite', 'CARTES']);
  });

  it('une scène sans bloc produit la même page qu’avant (pas de cadre)', () => {
    const app = compiler(page3d([])).application!;
    const page = pageDe(genererProjetMoteur(app, { nom: 'course', source: 'course.humalis' }));
    expect(page).not.toContain('humalis-scene-cadre');
    expect(page).not.toContain('humalis-par-dessus');
  });
});

describe('Apple, Android et Windows', () => {
  const source3d = page3d([
    'par-dessus la scene :',
    '>texte "Tour {tour} sur 3" en haut a gauche',
    '>bouton "Pause" en bas a droite',
    '>bouton "Rejouer" en bas a droite',
    '>vue de dessus de 160 par 160 en bas a gauche qui suit voiture avec hauteur 80 metres',
  ], [], ['quand l\'utilisateur clique sur "Pause" :', '>changer en_pause par vrai']);
  const source2d = page2d(['par-dessus la scene :', '>texte "Score : {score}" en haut a gauche', '>vue de dessus de 200 par 120 en bas a droite']);
  const tout = (fichiers: Map<string, string>) => [...fichiers.values()].join('\n');
  const fichier = (fichiers: Map<string, string>, fin: string) => [...fichiers.entries()].find(([k]) => k.endsWith(fin))?.[1] ?? '';
  const equilibre = (code: string) => {
    let n = 0;
    for (const c of code.replace(/"(?:[^"\\\n]|\\.)*"/g, '""')) {
      if (c === '{') n++;
      else if (c === '}') n--;
      if (n < 0) return false;
    }
    return n === 0;
  };

  it('Apple : .overlay hors de l’élément d’accessibilité, places, case, seconde passe Metal', () => {
    const res = genererProjetApple(compiler(source3d).application!, { nom: 'course', source: 'course.humalis' });
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const code = tout(res.fichiers);
    expect(code).toContain('.overlay {');
    expect(code).toContain('ParDessusHumalis(scene: "scene-course")');
    expect(code).toContain('PlaceHumalis(alignement: .topLeading, rang: 0)');
    expect(code).toContain('PlaceHumalis(alignement: .bottomTrailing, rang: 2)');
    expect(code).toContain('.accessibilitySortPriority(2)');
    expect(code).toContain('CaseVueDessusHumalis(scene: "scene-course", rang: 0, largeur: 160, hauteur: 160, largeurScene: 960)');
    expect(code).toMatch(/Forme3dJeu\(genre: "dessus"[^\n]*k: 0[^\n]*hauteurVue: /);
    const jeux3d = fichier(res.fichiers, 'Humalis/Jeux3D.swift');
    expect(jeux3d).toContain('enc2.setScissorRect(decoupe)');
    expect(jeux3d).toContain('MTLScissorRect(x: Int(x)');
    expect(jeux3d).toContain('enc2.setViewport(viewport)');
    expect(jeux3d).toContain('po.colorAttachments[0].loadAction = .clear');
    expect(jeux3d).toContain('p2.depthAttachment.loadAction = .clear');
    // La validation Metal refuse setDepthStencilState(nil) : un état sans profondeur, créé une fois.
    expect(jeux3d).toContain('enc2.setDepthStencilState(sansProfondeur)');
    expect(jeux3d).not.toContain('setDepthStencilState(nil)');
    expect(code).toContain('RangeeHumalis(milieu: true)');
    const jeux = fichier(res.fichiers, 'Humalis/Jeux.swift');
    expect(jeux).toContain('final class CasesVueDessusHumalis');
    expect(jeux).toContain('g.safeAreaInsets.top');
    // Les côtés au tiers de la largeur ; le milieu en surcouche, qui déborde sans pousser les autres rangées.
    expect(jeux).toContain('large / 3');
    expect(jeux).toContain('.overlay { ZStack { contenu() }.accessibilityElement(children: .contain) }');
    expect(jeux).toContain('.accessibilitySortPriority(Double(3 - rang))');
    expect(equilibre(jeux3d)).toBe(true);
    expect(equilibre(jeux)).toBe(true);
    const deux = tout(genererProjetApple(compiler(source2d).application!, { nom: 'jeu', source: 'jeu.humalis' }).fichiers);
    expect(deux).toContain('FormeJeu(genre: "d", q: 0)');
    expect(deux).toContain('vuesDessus(base, taille, liste, etat, cadres)');
  });

  it('Android : Box, ParDessusHumalis, WindowInsets, TalkBack, seconde passe OpenGL ES', () => {
    const res = genererProjetAndroid(compiler(source3d).application!, { nom: 'course', source: 'course.humalis' });
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const code = tout(res.fichiers);
    expect(code).toContain('ParDessusHumalis(scene = "scene-course", modifier = Modifier.matchParentSize())');
    // TalkBack lit rangée par rangée (haut, milieu, bas), puis de gauche à droite dans la rangée, puis dans l'ordre
    // écrit dans la place ; sans cela il suit la géométrie (la colonne du centre, plus large, passait avant la droite).
    expect(code).toContain('PlaceHumalis(Alignment.TopStart, Alignment.Start, rang = 0)');
    expect(code).toContain('PlaceHumalis(Alignment.BottomEnd, Alignment.End, rang = 2)');
    expect(code).toContain('RangeeHumalis(rang = 0)');
    expect(code).toContain('RangeeHumalis(milieu = true, rang = 1)');
    expect(code).toContain('traversalIndex = 0f');
    expect(code).toContain('CaseVueDessusHumalis(scene = "scene-course", rang = 0, largeur = 160.0, hauteur = 160.0, largeurScene = 960.0)');
    const jeux3d = fichier(res.fichiers, '/Jeux3D.kt');
    expect(jeux3d).toContain('GLES30.glScissor(x, y, l, h)');
    expect(jeux3d).toContain('GLES30.GL_SCISSOR_TEST');
    expect(jeux3d).toContain('passeCouleur(vp2, oeil, false)');
    const jeux = fichier(res.fichiers, '/Jeux.kt');
    expect(jeux).toContain('WindowInsets.safeDrawing');
    expect(jeux).toContain('object CasesVueDessusHumalis');
    expect(jeux).toContain('.semantics { isTraversalGroup = true; traversalIndex = rang.toFloat() }');
    expect(jeux).toContain('import androidx.compose.ui.semantics.traversalIndex');
    expect(jeux).toContain('Modifier.wrapContentHeight(unbounded = true)');
    // La description de la scène 3d est posée sur la GLSurfaceView elle-même : celle du modificateur de l'AndroidView
    // n'arrive pas à TalkBack (vu dans l'émulateur : la scène n'était pas dans l'arbre d'accessibilité).
    expect(jeux3d).toContain('this.contentDescription = description');
    expect(jeux3d).toContain('importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_YES');
    expect(jeux3d).toContain('update = { vue -> vue.contentDescription = description }');
    expect(jeux).toContain('1f / 3f');
    expect(equilibre(jeux3d)).toBe(true);
    expect(equilibre(jeux)).toBe(true);
    const deux = tout(genererProjetAndroid(compiler(source2d).application!, { nom: 'jeu', source: 'jeu.humalis' }).fichiers);
    expect(deux).toContain("FormeJeu(genre = 'd', q = 0)");
  });

  it('Windows : grille superposée, alignements WPF, seconde passe Direct3D 11 découpée', () => {
    const res = genererProjetWindows(compiler(source3d).application!, { nom: 'course', source: 'course.humalis' });
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const code = tout(res.fichiers);
    expect(code).toContain('JeuHumalis.ParDessus(new Scene3dHumalis(');
    expect(code).toContain('("haut-gauche", new UIElement?[] {');
    expect(code).toContain('JeuHumalis.CaseVueDessus("scene-course", 0, 160, 160, 960)');
    const jeux3d = res.fichiers.get('Humalis/Jeux3D.cs') ?? '';
    expect(jeux3d).toContain('c.RSSetScissorRect(x, y, lc, hc)');
    expect(jeux3d).toContain('ScissorEnable = true');
    expect(jeux3d).toContain('c.ClearRenderTargetView(v.Rtv,');
    const jeux = res.fichiers.get('Humalis/Jeux.cs') ?? '';
    expect(jeux).toContain('public static class CasesVueDessusHumalis');
    expect(jeux).toContain('AutomationControlType.Image');
    expect(jeux).toContain('new GridLength(1, GridUnitType.Star)');
    expect(equilibre(jeux3d)).toBe(true);
    expect(equilibre(jeux)).toBe(true);
    const deux = tout(genererProjetWindows(compiler(source2d).application!, { nom: 'jeu', source: 'jeu.humalis' }).fichiers);
    expect(deux).toContain("new FormeJeu { Genre = 'd', Q = 0 }");
  });

  it('une scène sans bloc ne change pas sur les trois cibles', () => {
    const app = compiler(page3d([])).application!;
    expect(tout(genererProjetApple(app, { nom: 'course', source: 'course.humalis' }).fichiers)).not.toContain('ParDessusHumalis(scene:');
    expect(tout(genererProjetAndroid(app, { nom: 'course', source: 'course.humalis' }).fichiers)).not.toContain('ParDessusHumalis(scene =');
    expect(tout(genererProjetWindows(app, { nom: 'course', source: 'course.humalis' }).fichiers)).not.toContain('JeuHumalis.ParDessus(');
  });

  it('l’exemple exemples/jeux/interface compile sur les quatre cibles', () => {
    const source = readFileSync('exemples/jeux/interface/interface.humalis', 'utf8');
    const res = compiler(source);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const app = res.application!;
    const scene = app.ecrans[0]!.vue.find((n): n is SceneRI => n.type === 'scene')!;
    expect(scene.parDessus!.some((e) => e.noeud.type === 'vueDessus')).toBe(true);
    expect(genererProjetMoteur(app, { nom: 'interface', source: 'interface.humalis' }).size).toBeGreaterThan(5);
    for (const g of [genererProjetApple, genererProjetAndroid, genererProjetWindows]) {
      const r = g(app, { nom: 'interface', source: 'interface.humalis' });
      expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    }
  });

  it('la progression dit sa description à TalkBack et au Narrateur', () => {
    const app = compiler(page3d(['par-dessus la scene :', '>progression vie avec maximum 100 et description "Vie" en haut a droite'])).application!;
    expect(tout(genererProjetAndroid(app, { nom: 'course', source: 'course.humalis' }).fichiers)).toContain('.semantics { contentDescription = "Vie" }');
    expect(tout(genererProjetWindows(app, { nom: 'course', source: 'course.humalis' }).fichiers)).toContain(', nom: "Vie")');
  });

  it('Windows : la scène 2d et la scène 3d sont des images nommées pour le Narrateur, sans leur image intérieure', () => {
    // Défaut vu dans la VM Windows 11 ARM le 3 déc. (relevé UI Automation de l'exemple interface) : la scène, un
    // FrameworkElement sans pair d'automatisation, n'était pas dans l'arbre ; seule son image intérieure y était, sans nom,
    // et la description de la scène n'arrivait pas au Narrateur.
    const code3d = tout(genererProjetWindows(compiler(source3d).application!, { nom: 'course', source: 'course.humalis' }).fichiers);
    const code2d = tout(genererProjetWindows(compiler(source2d).application!, { nom: 'jeu', source: 'jeu.humalis' }).fichiers);
    for (const [code, classe] of [[code3d, 'Scene3dHumalis'], [code2d, 'SceneHumalis']] as const) {
      const corps = code.slice(code.indexOf(`public sealed class ${classe} : FrameworkElement`));
      expect(corps).toContain('protected override AutomationPeer OnCreateAutomationPeer() => new PairScene(this);');
      const pair = corps.slice(corps.indexOf('private sealed class PairScene : FrameworkElementAutomationPeer'));
      expect(pair).toContain('AutomationControlType.Image');
      expect(pair).toContain('protected override bool IsControlElementCore() => true;');
      expect(pair).toContain('protected override List<AutomationPeer>? GetChildrenCore() => null;');
    }
  });
});

describe('La vue de dessus hors écran : une image sur deux si la scène est lourde', () => {
  it('le rythme : à chaque image si la scène est légère, une sur deux si elle est lourde, avec une marge', () => {
    const r = new RythmeVueDessus();
    expect([1, 2, 3, 4].map(() => r.avancer(16.7))).toEqual([true, true, true, true]);
    for (let i = 0; i < 60; i++) r.avancer(33);
    expect(r.lourde).toBe(true);
    const lourdes = [1, 2, 3, 4].map(() => r.avancer(33));
    expect(lourdes.filter(Boolean)).toHaveLength(2);
    // Entre 15 et 18 ms, elle reste lourde ; sous 15 ms, elle redevient légère.
    for (let i = 0; i < 60; i++) r.avancer(16);
    expect(r.lourde).toBe(true);
    for (let i = 0; i < 80; i++) r.avancer(10);
    expect(r.lourde).toBe(false);
    // Une image de 1 000 ms compte pour 100 : la moyenne monte à 19 ms, pas à 109.
    const avant = r.moyenne;
    r.avancer(1000);
    expect(r.moyenne).toBeCloseTo(avant + (100 - avant) * LISSAGE_IMAGE, 9);
  });

  it('la texture : la moitié des pixels de la case, de 64 à 512', () => {
    expect(tailleTextureVueDessus(400, 300)).toEqual([200, 150]);
    expect(tailleTextureVueDessus(40, 2000)).toEqual([TEXTURE_VUE_DESSUS_MIN, TEXTURE_VUE_DESSUS_MAX]);
  });

  it('chaque cible rend la vue dans une texture, la recopie dans la case, et suit le rythme', () => {
    const source = page3d(['par-dessus la scene :', '>vue de dessus de 160 par 160 en bas a gauche qui suit voiture']);
    const app = compiler(source).application!;
    const web = genererProjetMoteur(app, { nom: 'course', source: 'course.humalis' }).get('src/humalis/jeux3d.js') ?? JEUX3D_JS;
    expect(web).toContain('gl.framebufferTexture2D(');
    expect(web).toContain('new RythmeVueDessus()');
    expect(web).toContain('copierVueDessus(');
    const tout = (f: Map<string, string>) => [...f.values()].join('\n');
    const apple = tout(genererProjetApple(app, { nom: 'course', source: 'course.humalis' }).fichiers);
    expect(apple).toContain('RythmeVueDessusHumalis()');
    expect(apple).toContain('fragment float4 copiePixels(');
    expect(apple).toContain('tailleTextureVueDessus(');
    const android = tout(genererProjetAndroid(app, { nom: 'course', source: 'course.humalis' }).fichiers);
    expect(android).toContain('GLES30.glGenFramebuffers(');
    expect(android).toContain('RythmeVueDessusHumalis()');
    const windows = tout(genererProjetWindows(app, { nom: 'course', source: 'course.humalis' }).fichiers);
    expect(windows).toContain('new RythmeVueDessusHumalis()');
    expect(windows).toContain('float4 copiePixels(');
    expect(windows).toContain('CreateRenderTargetView(');
  });

  it('la recopie est la même dans les quatre langages', () => {
    for (const code of [vueDessusJs(), vueDessusSwift(), vueDessusKotlin(), vueDessusCs()]) {
      expect(code).toMatch(/RythmeVueDessus/);
      expect(code).toContain(String(SEUIL_LOURDE_MS));
      expect(code).toContain(String(SEUIL_LEGERE_MS));
      expect(code).toContain(String(LISSAGE_IMAGE));
      expect(code).toContain(String(RESOLUTION_VUE_DESSUS));
    }
  });

  it('le texte par-dessus une scène garde une couleur et un contraste lisibles indépendamment du thème système', async () => {
    const { JEUX_CSS } = await import('../src/cibles/commun/jeux-web.js');
    expect(JEUX_CSS).toMatch(/\.humalis-par-dessus\s*\{[^}]*color:\s*#fff/);
    expect(JEUX_CSS).toMatch(/\.humalis-par-dessus\s*\{[^}]*text-shadow:/);
    expect(JEUX_CSS).toContain('.humalis-par-dessus button');
  });
});
