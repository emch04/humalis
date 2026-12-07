// Le niveau 2 des jeux (plan 2026-12-01-jeux-niveaux-2-3, phrases 11 à 18) : la caméra, les tuiles de Tiled,
// l'animation, les particules, « deplacer … sans traverser », « rebondir », les doigts et la vibration.
import { describe, it, expect } from 'vitest';
import { sinus, cosinus, puissance } from '../src/cibles/commun/maths-exactes.js';
import { programme, erreurs, avertissements } from './analyse/aide.js';
import { compiler } from '../src/compilateur.js';
import { analyser } from '../src/lexer/lexer.js';
import { analyserSyntaxe } from '../src/parser/parser.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { JEUX_JS, cartesJs } from '../src/cibles/commun/jeux-web.js';
import { chargerCartesTuiles, lireCarteTuiles } from '../src/ri/tuiles.js';
import { mediasLocaux } from '../src/ri/medias.js';
import type { SceneRI } from '../src/ri/jeux.js';

const tout = (source: string) => [...erreurs(source), ...avertissements(source)];

const BASE = [
  'page "plateforme" :',
  '>variable heros = fiche avec x 64 et y 200 et largeur 24 et hauteur 32 et vx 0 et vy 0 et au_sol faux',
  '>variable boule = fiche avec x 600 et y 100 et rayon 10 et vx 0 et vy 0',
  '>variable eclat = 0',
  '>titre "Plateforme"',
];
const SCENE = [
  '>scene "niveau" de 640 par 384 avec description "Le niveau" et fond "#8fd3ff" :',
  '>>camera qui suit heros dans un monde de 1920 par 384 avec zoom 2',
  '>>tuiles "niveau1.tmj" a 0, 0',
  '>>animation "heros.png" a heros.x, heros.y de 24 par 32 avec cases 1 a 4 a 10 images par seconde',
  '>>si eclat est superieur a 0 :',
  '>>>particules a heros.x, heros.y avec couleur "#ffd23f" et nombre 30 et duree 0,4 seconde',
  '>>pour chaque doigt sur "niveau" :',
  '>>>cercle a doigt.x, doigt.y de rayon 20 avec couleur blanc et opacite 0,3',
];
const BOUCLE = [
  '>a chaque image :',
  '>>changer heros.vy par heros.vy + 1400 * ecart',
  '>>pour chaque doigt sur "niveau" :',
  '>>>si doigt.x est inferieur a heros.x :',
  '>>>>changer heros.vx par -220',
  '>>deplacer heros sans traverser la couche "murs" de "niveau1.tmj"',
  '>>si boule touche heros :',
  '>>>rebondir boule sur heros',
  '>>>faire vibrer la manette 2 pendant 150 millisecondes',
];
const JEU = programme(...BASE, ...SCENE, ...BOUCLE);
const p = (...lignes: string[]) => programme(...BASE, ...lignes);
const scene = (...formes: string[]) => ['>scene "niveau" de 640 par 384 avec description "Le niveau" :', ...formes];

describe('jeux, niveau 2 — l’analyse : ce qui passe', () => {
  it('la caméra, les tuiles, l’animation, les particules, les doigts, deplacer, rebondir, la vibration', () => {
    expect(tout(JEU)).toEqual([]);
  });
});

describe('jeux, niveau 2 — la lecture et l’analyse : les erreurs', () => {
  const lire = (source: string) => {
    try {
      analyserSyntaxe(analyser(source));
      return '';
    } catch (e) {
      return (e as Error).message;
    }
  };

  it('une animation dit ses cases et sa vitesse, en images par seconde', () => {
    expect(lire(p(...scene('>>animation "heros.png" a 1, 1 de 24 par 32')))).toContain('une animation dit ses cases et sa vitesse');
    expect(lire(p(...scene('>>animation "heros.png" a 1, 1 de 24 par 32 avec cases 1 a 4')))).toContain('il manque la vitesse');
    expect(lire(p(...scene('>>animation "heros.png" a 1, 1 de 24 par 32 avec cases 1 a 4 a 10 images')))).toContain('images par seconde');
  });

  it('la caméra dit le monde ; deplacer dit la couche et la carte ; vibrer vise une manette', () => {
    expect(lire(p(...scene('>>camera qui suit heros')))).toContain('la caméra dit la taille du monde');
    expect(lire(p('>a chaque image :', '>>deplacer heros sans traverser la couche "murs"'))).toContain('il manque la carte de Tiled');
    expect(lire(p('>quand l\'utilisateur clique sur "x" :', '>>faire vibrer le telephone pendant 1 seconde'))).toContain('on fait vibrer une manette');
  });

  it('une scène a une seule caméra, qui suit une fiche ; le monde et le zoom sont plus grands que 0', () => {
    expect(erreurs(p(...scene('>>camera qui suit heros dans un monde de 100 par 100', '>>camera qui suit heros dans un monde de 100 par 100')))[0]).toContain('une seule caméra');
    expect(erreurs(p(...scene('>>camera qui suit eclat dans un monde de 100 par 100')))[0]).toContain('la caméra suit');
    expect(erreurs(p(...scene('>>camera qui suit heros dans un monde de 0 par 100')))[0]).toContain('plus grand que 0');
  });

  it('les cases d’une animation, les particules et la carte de Tiled ont leurs bornes', () => {
    expect(erreurs(p(...scene('>>animation "h.png" a 1, 1 de 2 par 2 avec cases 4 a 1 a 10 images par seconde')))[0]).toContain('la première case vient avant la dernière');
    expect(erreurs(p(...scene('>>animation "h.png" a 1, 1 de 2 par 2 avec cases 1 a 4 a 0 images par seconde')))[0]).toContain('60 images par seconde');
    expect(erreurs(p(...scene('>>particules a 1, 1 avec nombre 5000')))[0]).toContain('de 1 à 1000 particules');
    expect(erreurs(p(...scene('>>particules a 1, 1 avec duree 0 seconde')))[0]).toContain('plus grande que 0');
    expect(erreurs(p(...scene('>>tuiles "niveau1.tmx" a 0, 0')))[0]).toContain('format JSON');
  });

  it('deplacer et rebondir changent une fiche gardée dans une variable, qui a sa vitesse', () => {
    expect(erreurs(p('>variable lent = fiche avec x 1 et y 1 et largeur 1 et hauteur 1', ...scene('>>rectangle a 0, 0 de 1 par 1'), '>a chaque image :', '>>deplacer lent sans traverser la couche "murs" de "n.tmj"'))[0]).toContain('x, y, vx et vy');
    expect(erreurs(p(...scene('>>rectangle a 0, 0 de 1 par 1'), '>a chaque image :', '>>rebondir 3 sur boule'))[0]).toContain('gardée dans une variable');
    expect(erreurs(p(...scene('>>rectangle a 0, 0 de 1 par 1'), '>a chaque image :', '>>rebondir heros sur eclat'))[0]).toContain('pas une fiche');
  });

  it('deplacer, rebondir et vibrer s’écrivent dans un événement ; les doigts visent une scène de la page', () => {
    expect(erreurs(p('>faire vibrer la manette pendant 1 seconde'))[0]).toContain('ne démarre jamais tout seul');
    expect(erreurs(p('>deplacer heros sans traverser la couche "murs" de "n.tmj"'))[0]).toContain('s’écrit dans un événement');
    expect(erreurs(p(...scene('>>rectangle a 0, 0 de 1 par 1'), '>a chaque image :', '>>pour chaque d sur "ailleurs" :', '>>>changer eclat par d.x'))[0]).toContain('aucune scène ne s’appelle « ailleurs »');
  });
});

describe('jeux, niveau 2 — la représentation', () => {
  const resultat = compiler(JEU);
  const ecran = resultat.application!.ecrans[0]!;

  it('les formes du niveau 2 gardent leurs réglages', () => {
    expect(resultat.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const s = ecran.vue.find((n) => n.type === 'scene') as SceneRI;
    const formes = JSON.stringify(s.corps);
    expect(s.corps.map((n) => (n.type === 'forme' ? n.genre : n.type))).toEqual(['camera', 'tuiles', 'animation', 'condition', 'repetition']);
    expect(formes).toContain('"fichier":"niveau1.tmj"');
    expect(formes).toContain('"locale":"heros.png"');
    expect(formes).toMatch(/"genre":"particules".*"source":\d+/);
  });

  it('deplacer : une variable reçoit la nouvelle place, puis chaque champ est changé, au_sol compris', () => {
    const image = ecran.gestionnaires.find((g) => g.declencheur === 'image')!;
    const texte = JSON.stringify(image.actions);
    expect(texte).toMatch(/"type":"locale","nom":"mouvement_humalis_\d+","typeValeur":\{"genre":"fiche".*"valeur":\{"type":"jeu","operation":"deplacer"/);
    for (const champ of ['x', 'y', 'vx', 'vy', 'au_sol']) expect(texte).toContain(`"type":"affectation","nom":"heros","champs":["${champ}"]`);
    // La boule n'a pas de champ au_sol : il n'est pas écrit.
    expect(texte).not.toContain('"nom":"boule","champs":["au_sol"]');
    expect(texte).toContain('"operation":"rebondir"');
    expect(texte).toContain('"operation":"vibrer"');
    expect(texte).toMatch(/"duree":\{"type":"nombre","valeur":0\.15\}/);
  });

  it('le moteur web écrit la caméra, les tuiles, l’animation, les particules et les nouveaux appels', () => {
    const fichiers = genererProjetMoteur(resultat.application!, { nom: 'jeu', source: 'jeu.humalis' });
    const couche = [...fichiers].find(([n]) => n.startsWith('src/couches/') && n.endsWith('.js'))![1];
    expect(couche).toContain("{ g: 'cam', s: heros.v, ml: 1920, mh: 384, z: 2 }");
    expect(couche).toContain(`{ g: 'tu', m: "niveau1.tmj", x: 0, y: 0 }`);
    expect(couche).toContain('ka: 1, kb: 4, v: 10');
    expect(couche).toContain('anime: true');
    expect(couche).toMatch(/jeuDeplacer\(heros\.v, "niveau1\.tmj", "murs"\)/);
    expect(couche).toContain('jeuRebondir(boule.v, heros.v)');
    expect(couche).toContain('jeuVibrer(0.15, 2);');
    expect(couche).toContain('jeuDoigts("scene-niveau")');
    expect(fichiers.get('src/humalis/cartes.js')).toContain('export const CARTES = {}');
  });
});

// ─── Les cartes de Tiled ───

const CARTE = {
  type: 'map',
  orientation: 'orthogonal',
  infinite: false,
  width: 4,
  height: 3,
  tilewidth: 16,
  tileheight: 16,
  layers: [
    { type: 'group', name: 'fond', visible: true, opacity: 0.5, layers: [{ type: 'tilelayer', name: 'decor', visible: true, opacity: 1, data: [0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0] }] },
    { type: 'tilelayer', name: 'murs', visible: true, opacity: 1, data: [1, 0, 0, 1, 1, 0, 0, 1, 1, 1, 1, 1].map((n) => (n ? n | 0x80000000 : 0)) },
    { type: 'objectgroup', name: 'objets', objects: [] },
  ],
  tilesets: [{ firstgid: 1, source: 'jeux/terre.tsj' }],
};
const JEU_TUILES = { columns: 2, image: '../images/terre.png', tilecount: 4, tilewidth: 16, tileheight: 16, margin: 1, spacing: 2 };
const lecteur = (fichiers: Record<string, unknown>) => (chemin: string) => (chemin in fichiers ? JSON.stringify(fichiers[chemin]) : undefined);

describe('jeux, niveau 2 — les cartes de Tiled', () => {
  it('une carte lue : les couches de tuiles aplaties, sans drapeaux, et le jeu de tuiles à côté', () => {
    const carte = lireCarteTuiles('cartes/n.tmj', lecteur({ 'cartes/n.tmj': CARTE, 'cartes/jeux/terre.tsj': JEU_TUILES }));
    expect(carte.couches.map((c) => [c.nom, c.opacite])).toEqual([['decor', 0.5], ['murs', 1]]);
    expect(carte.couches[1]!.donnees).toBe('1,0,0,1,1,0,0,1,1,1,1,1');
    expect(carte.jeux).toEqual([{ premier: 1, image: 'cartes/images/terre.png', colonnes: 2, nombre: 4, largeurTuile: 16, hauteurTuile: 16, marge: 1, espacement: 2 }]);
  });

  it('les cartes refusées le disent : absente, compressée, infinie, isométrique, jeu de tuiles en XML', () => {
    const essai = (carte: object, autres: Record<string, unknown> = {}) => {
      try {
        lireCarteTuiles('n.tmj', lecteur({ 'n.tmj': carte, ...autres }));
        return '';
      } catch (e) {
        return (e as Error).message;
      }
    };
    expect(essai({}, {}).length).toBeGreaterThan(0);
    expect(() => lireCarteTuiles('absente.tmj', lecteur({}))).toThrow('est introuvable');
    expect(essai({ ...CARTE, layers: [{ type: 'tilelayer', name: 'murs', data: 'eJw=', encoding: 'base64', compression: 'zlib' }] })).toContain('est compressée');
    expect(essai({ ...CARTE, infinite: true })).toContain('infinie');
    expect(essai({ ...CARTE, orientation: 'isometric' })).toContain('orthogonales');
    expect(essai({ ...CARTE, tilesets: [{ firstgid: 1, source: 'terre.tsx' }] })).toContain('XML');
  });

  it('la commande range les cartes, vérifie les couches demandées et recopie les images de tuiles', () => {
    const app = compiler(JEU).application!;
    const fichiers = { 'niveau1.tmj': { ...CARTE, tilesets: [{ firstgid: 1, image: 'tuiles.png', columns: 2, tilecount: 4, tilewidth: 16, tileheight: 16 }] } };
    expect(chargerCartesTuiles(app, lecteur(fichiers)).erreurs).toEqual([]);
    expect(Object.keys(app.cartesTuiles!)).toEqual(['niveau1.tmj']);
    expect(mediasLocaux(app).map((m) => m.chemin)).toContain('tuiles.png');
    expect(cartesJs(app.cartesTuiles)).toContain('"adresse":"/images/tuiles.png"');
    const sansMurs = { 'niveau1.tmj': { ...CARTE, layers: [CARTE.layers[0]], tilesets: [] } };
    const autre = compiler(JEU).application!;
    expect(chargerCartesTuiles(autre, lecteur(sansMurs)).erreurs[0]!.message).toContain('pas de couche de tuiles « murs ». Couches : decor.');
  });
});

// ─── Le module de la page ───

/** Les fonctions internes de humalis/jeux.js, avec ces cartes. */
function module(cartes: Record<string, unknown> = {}) {
  const source = JEUX_JS.replace(/^import .*$/gm, '').replace(/^export /gm, '');
  return new Function('signal', 'effet', 'nettoyer', 'sansSuivi', 'signalerErreur', 'imageDuSite', 'CARTES', 'sinusExactHumalis', 'cosinusExactHumalis', 'puissanceExacteHumalis', `${source}; return { jeuDeplacer, jeuRebondir, cameraDe, hasardScene, avancerScene };`)(
    () => ({ v: 0 }),
    () => {},
    () => {},
    (f: () => unknown) => f(),
    () => {},
    (x: unknown) => x,
    cartes,
    sinus,
    cosinus,
    puissance,
  );
}

describe('jeux, niveau 2 — déplacer, rebondir, la caméra et les particules (moteur web)', () => {
  // Un couloir de 10 × 6 cases de 32 : le sol en rangée 5, des murs en colonnes 0 et 9.
  const murs = Array.from({ length: 60 }, (_, i) => (i >= 50 || i % 10 === 0 || i % 10 === 9 ? 1 : 0)).join(',');
  const m = module({ 'n.tmj': { colonnes: 10, lignes: 6, largeurTuile: 32, hauteurTuile: 32, couches: [{ nom: 'murs', visible: true, opacite: 1, donnees: murs }], jeux: [] } });

  it('tombe et se pose sur le sol, au_sol devient vrai', () => {
    let h = { x: 100, y: 100, largeur: 20, hauteur: 30, vx: 0, vy: 0, auSol: false };
    for (let i = 0; i < 120; i++) h = { ...h, ...m.jeuDeplacer({ ...h, vy: h.vy + 1400 / 60 }, 'n.tmj', 'murs') };
    expect(h).toMatchObject({ y: 160 - 30, vy: 0, auSol: true });
  });

  it('s’arrête contre un mur, même très vite (aucune case sautée)', () => {
    const droite = m.jeuDeplacer({ x: 200, y: 100, largeur: 20, hauteur: 30, vx: 100000, vy: 0 }, 'n.tmj', 'murs');
    expect(droite).toMatchObject({ x: 288 - 20, vx: 0 });
    const gauche = m.jeuDeplacer({ x: 60, y: 100, largeur: 20, hauteur: 30, vx: -100000, vy: 0 }, 'n.tmj', 'murs');
    expect(gauche).toMatchObject({ x: 32, vx: 0 });
    const sol = m.jeuDeplacer({ x: 100, y: 40, rayon: 8, vx: 0, vy: 100000 }, 'n.tmj', 'murs');
    expect(sol).toMatchObject({ y: 160 - 8, vy: 0, auSol: true });
  });

  it('un cercle se déplace par son centre ; hors de la carte, rien n’arrête', () => {
    const c = m.jeuDeplacer({ x: 100, y: 100, rayon: 10, vx: 60, vy: 0 }, 'n.tmj', 'murs');
    expect(c).toMatchObject({ x: 101, y: 100, vx: 60 });
    expect(m.jeuDeplacer({ x: 1000, y: 1000, largeur: 1, hauteur: 1, vx: 0, vy: 600 }, 'n.tmj', 'murs').y).toBe(1010);
  });

  it('une couche inconnue est dite', () => {
    expect(() => m.jeuDeplacer({ x: 0, y: 0, largeur: 1, hauteur: 1, vx: 1, vy: 0 }, 'n.tmj', 'eau')).toThrow('pas de couche « eau »');
  });

  it('rebondir : sortie par le côté le moins enfoncé, la vitesse s’éloigne', () => {
    const raquette = { x: 0, y: 100, largeur: 100, hauteur: 10 };
    expect(m.jeuRebondir({ x: 50, y: 98, rayon: 5, vx: 30, vy: 200 }, raquette)).toEqual({ x: 50, y: 95, vx: 30, vy: -200 });
    expect(m.jeuRebondir({ x: 103, y: 105, rayon: 5, vx: -200, vy: 0 }, raquette)).toEqual({ x: 105, y: 105, vx: 200, vy: 0 });
    expect(m.jeuRebondir({ x: 500, y: 500, rayon: 5, vx: 1, vy: 2 }, raquette)).toEqual({ x: 500, y: 500, vx: 1, vy: 2 });
  });

  it('la caméra centre la fiche suivie sans sortir du monde ; un monde plus petit est centré', () => {
    const options = { largeur: 640, hauteur: 360 };
    const cam = (x: number, y: number, ml: number, mh: number, z?: number) => m.cameraDe(options, [{ g: 'cam', s: { x, y, largeur: 20, hauteur: 20 }, ml, mh, z }]);
    expect(cam(1000, 100, 4000, 360)).toEqual({ x: 1010 - 320, y: 0, z: 1 });
    expect(cam(10, 10, 4000, 360)).toEqual({ x: 0, y: 0, z: 1 });
    expect(cam(3990, 10, 4000, 360)).toEqual({ x: 4000 - 640, y: 0, z: 1 });
    expect(cam(1000, 100, 4000, 360, 2)).toEqual({ x: 1010 - 160, y: 20, z: 2 });
    expect(cam(10, 10, 320, 360)).toEqual({ x: -160, y: 0, z: 1 });
    expect(m.cameraDe(options, [])).toEqual({ x: 0, y: 0, z: 1 });
  });

  it('le hasard des particules suit mulberry32, le même sur chaque cible', () => {
    const etat = { graine: 1 };
    const suite = Array.from({ length: 3 }, () => m.hasardScene(etat));
    // Les mêmes nombres sont écrits dans Jeux.swift, Jeux.kt et Jeux.cs (vérifiés avec swift et dotnet le 1er déc.).
    expect(suite.map((n: number) => n.toFixed(10))).toEqual(['0.6270739406', '0.0027357212', '0.5274470400']);
  });

  it('une source lance sa gerbe, recommence après sa durée, et ses particules finissent quand elle disparaît', () => {
    const etat = { pas: 0, graine: 1, sources: new Map(), orphelines: [] as unknown[] };
    const source = [{ g: 'pa', q: 7, x: 10, y: 10, n: 5, d: 0.5, c: '#ffffff' }];
    m.avancerScene(etat, source);
    expect(etat.sources.get('7:0').particules).toHaveLength(5);
    for (let i = 0; i < 29; i++) m.avancerScene(etat, source);
    expect(etat.sources.get('7:0').particules).toHaveLength(5);
    m.avancerScene(etat, source);
    expect(etat.sources.get('7:0').particules).toHaveLength(5); // la première gerbe est morte, la seconde vient de partir
    m.avancerScene(etat, []);
    expect(etat.sources.size).toBe(0);
    expect(etat.orphelines).toHaveLength(5);
    for (let i = 0; i < 30; i++) m.avancerScene(etat, []);
    expect(etat.orphelines).toHaveLength(0);
  });
});

describe('jeux, niveau 2 — les applications natives', () => {
  const app = compiler(JEU).application!;
  const tout = (f: Map<string, string>) => [...f.values()].join('\n');

  it('Apple : la caméra, les tuiles, l’animation, les particules, deplacer, rebondir, les doigts, la vibration', async () => {
    const { genererProjetApple } = await import('../src/cibles/apple/projet.js');
    const { fichiers, diagnostics } = genererProjetApple(app, { nom: 'jeu', source: 'jeu.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const code = tout(fichiers);
    expect([...fichiers.keys()].some((n) => n.endsWith('Humalis/CartesTuiles.swift'))).toBe(true);
    expect(code).toContain('anime: true');
    expect(code).toMatch(/FormeJeu\(genre: "k", l: 1920(\.0)?, h: 384(\.0)?, suivi: BoiteJeu\(x: heros\.x, y: heros\.y, largeur: heros\.largeur, hauteur: heros\.hauteur\), z: 2(\.0)?\)/);
    expect(code).toContain('JeuHumalis.deplacer(BoiteJeu(x: heros.x');
    expect(code).toContain('carte: "niveau1.tmj", couche: "murs").vers({');
    expect(code).toContain('JeuHumalis.rebondir(BoiteJeu(x: boule.x, y: boule.y, rayon: boule.rayon)');
    expect(code).toContain('JeuHumalis.doigtsPoses("scene-niveau").map({');
    expect(code).toMatch(/JeuHumalis\.vibrer\(0\.15, 2\)/);
  });

  it('Android : les mêmes phrases', async () => {
    const { genererProjetAndroid } = await import('../src/cibles/android/projet.js');
    const { fichiers, diagnostics } = genererProjetAndroid(app, { nom: 'jeu', source: 'jeu.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const code = tout(fichiers);
    expect([...fichiers.keys()].some((n) => n.endsWith('/CartesTuiles.kt'))).toBe(true);
    expect(code).toContain("FormeJeu(genre = 'k'");
    expect(code).toContain('JeuHumalis.deplacer(heros, "niveau1.tmj", "murs")');
    expect(code).toContain('JeuHumalis.rebondir(boule, heros)');
    expect(code).toContain('JeuHumalis.doigtsPoses("scene-niveau")');
    expect(code).toMatch(/JeuHumalis\.vibrer\(nombre\(0\.15\), 2\)/);
    expect(code).toContain('anime = true');
  });

  it('Windows : les mêmes phrases', async () => {
    const { genererProjetWindows } = await import('../src/cibles/windows/projet.js');
    const { fichiers, diagnostics } = genererProjetWindows(app, { nom: 'jeu', source: 'jeu.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const code = tout(fichiers);
    expect(fichiers.get('Humalis/CartesTuiles.cs')).toContain('public static class CartesHumalis');
    expect(fichiers.get('Humalis/Jeux.cs')).toContain('XInputSetState');
    expect(code).toContain("new FormeJeu { Genre = 'k'");
    expect(code).toContain('JeuHumalis.Deplacer(');
    expect(code).toContain('JeuHumalis.Rebondir(');
    expect(code).toContain('JeuHumalis.DoigtsPoses("scene-niveau")');
    expect(code).toMatch(/JeuHumalis\.Vibrer\(0\.15d?, 2\);/);
    expect(code).toContain('anime: true');
  });
});
