// L'étape 5F des jeux : chemins et navigation (phrase 50, validée le 1er décembre) :
// - navigation pour marcheur de hauteur 1,8 metres et rayon 0,4 metre [avec pente maximale 45 degres et hauteur de marche 0,4 metre]
// - chemin depuis sentinelle vers voyageur
//
// Couvre : grammaire et refus, analyse, RI, construction de la carte navigable (sol, mur, pente, marche, plafond,
// terrain, tuiles raccordées, boucle sur une liste constante, formes mobiles ou changeantes), format .hnav, recherche
// de chemin (le module JavaScript produit, exécuté ici), morceaux qui remplacent des tuiles, code produit sur les
// 4 cibles et compilation de exemples/jeux/chemins/.
import { describe, it, expect, beforeAll } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { programme } from './analyse/aide.js';
import { compiler } from '../src/compilateur.js';
import type { FormeRI, SceneRI } from '../src/ri/jeux.js';
import { solideDe, type FormeNav } from '../src/ri/navigation/geometrie.js';
import { boiteDe, construireCarte, reglagesPour, type Marcheur } from '../src/ri/navigation/construction.js';
import { ecrireHnav, lireHnav, type CarteNav } from '../src/ri/navigation/hnav.js';
import { chargerNavigation3d, scenesAvecNavigation } from '../src/ri/navigation/index.js';
import { CHEMINS_JS, NAVIGATION_SWIFT } from '../src/cibles/commun/navigation3d.js';
import { encoderPngGris } from '../src/ri/terrain.js';
import { chargerTerrains3d } from '../src/ri/terrain.js';
import { existsSync, readFileSync } from 'node:fs';
import { chargerModeles3d } from '../src/ri/modeles.js';
import { chargerMorceaux3d } from '../src/ri/hscene.js';
import { preparationJeux3d } from '../src/machine/jeux3d.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import type { Application } from '../src/ri/types.js';
import type { InfoMedia } from '../src/ri/medias.js';

/** Les erreurs de la compilation (syntaxe comprise), précédées de leur ligne. */
const erreurs = (src: string) => compiler(src).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`);

const MARCHEUR: Marcheur = { hauteur: 1.8, rayon: 0.4, pente: 45, marche: 0.4 };

const page = (scene: string[], avant: string[] = [], apres: string[] = []) =>
  programme(
    'page "chemins" :',
    '>materiau "pierre" avec couleur "#8c8a84"',
    '>variable sentinelle = fiche avec x -8 et y 0 et z -8',
    '>variable voyageur = fiche avec x 8 et y 0 et z 8',
    '>variable etapes = []',
    ...avant.map((l) => `>${l}`),
    '>scene 3d "chemins" de 800 par 500 avec description "Un marcheur contourne un mur" :',
    ...scene.map((l) => `>>${l}`),
    ...apres.map((l) => `>${l}`),
  );

const CHEMIN = ['a chaque image :', '>changer etapes par chemin depuis sentinelle vers voyageur'];

type Carte = { ajouter(cle: string, o: Uint8Array): void; retirer(cle: string): void; chemin(a: number[], b: number[]): number[][] };
let CarteHumalis: new () => Carte;
beforeAll(async () => {
  const dossier = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'chemins-'));
  const fichier = join(dossier, 'chemins.mjs');
  writeFileSync(fichier, CHEMINS_JS);
  ({ CarteHumalis } = (await import(pathToFileURL(fichier).href)) as { CarteHumalis: new () => Carte });
});

const carteDe = (formes: FormeNav[], m: Marcheur = MARCHEUR): CarteNav => {
  const solides = formes.map((f) => solideDe(f)!);
  return construireCarte(m, solides, reglagesPour(m, boiteDe(solides)!));
};
const chercher = (c: CarteNav, a: number[], b: number[]) => {
  const carte = new CarteHumalis();
  carte.ajouter('', ecrireHnav(c));
  return carte.chemin(a, b);
};
const longueur = (etapes: number[][]) => etapes.slice(1).reduce((s, p, i) => s + Math.hypot(p[0]! - etapes[i]![0]!, p[2]! - etapes[i]![2]!), 0);
const sol = (l = 30): FormeNav => ({ g: 'plan', x: 0, y: 0, z: 0, l, p: l });

describe('Jeux 3D — 5F : grammaire, analyse et RI (phrase 50)', () => {
  it('accepte la navigation, ses options et « chemin depuis … vers … »', () => {
    const res = compiler(page(['plan a 0, 0, 0 de 30 par 30', 'navigation pour marcheur de hauteur 1,8 metres et rayon 0,4 metre avec pente maximale 40 degres et hauteur de marche 0,3 metre'], [], CHEMIN));
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    const scene = res.application!.ecrans[0]!.vue.find((n): n is SceneRI => n.type === 'scene')!;
    const nav = scene.corps.find((f): f is FormeRI => (f as FormeRI).genre === 'navigation')!;
    expect(nav.hauteur).toEqual({ type: 'nombre', valeur: 1.8 });
    expect(nav.rayon).toEqual({ type: 'nombre', valeur: 0.4 });
    expect(nav.penteMaximale).toEqual({ type: 'nombre', valeur: 40 });
    expect(nav.hauteurMarche).toEqual({ type: 'nombre', valeur: 0.3 });
    expect(JSON.stringify(res.application!.ecrans[0]!.gestionnaires)).toContain('"operation":"chemin"');
  });

  it('accepte les options liées par « et », sans unité, et la tournure courte', () => {
    expect(erreurs(page(['navigation pour marcheur de hauteur 1,8 metres et rayon 0,4 metre et pente maximale 45 degres'], [], CHEMIN))).toEqual([]);
    expect(erreurs(page(['navigation pour marcheur de hauteur 2 et rayon 0,5'], [], CHEMIN))).toEqual([]);
  });

  it('refuse clairement les tournures fausses, avec la ligne', () => {
    const e1 = erreurs(page(['navigation pour marcheur de hauteur 1,8 metres']));
    expect(e1.some((e) => e.includes('rayon'))).toBe(true);
    const e2 = erreurs(page(['navigation pour marcheur de hauteur 1,8 secondes et rayon 0,4 metre']));
    expect(e2.some((e) => e.includes('seconde') && e.includes('metres'))).toBe(true);
    const e3 = erreurs(page(['navigation pour marcheur de hauteur 1,8 metres et rayon 0,4 metre avec vitesse 3']));
    expect(e3.some((e) => e.includes('vitesse') && e.includes('pente maximale'))).toBe(true);
    const e4 = erreurs(page(['navigation pour voiture de hauteur 1,8 metres et rayon 0,4 metre']));
    expect(e4.some((e) => e.includes('marcheur'))).toBe(true);
    expect(e1[0]).toMatch(/^\d+ : /);
  });

  it('vérifie les bornes et demande des nombres écrits', () => {
    expect(erreurs(page(['navigation pour marcheur de hauteur 0 metres et rayon 0,4 metre'])).some((e) => e.includes('hauteur du marcheur'))).toBe(true);
    expect(erreurs(page(['navigation pour marcheur de hauteur 1,8 metres et rayon 0 metre'])).some((e) => e.includes('rayon du marcheur'))).toBe(true);
    expect(erreurs(page(['navigation pour marcheur de hauteur 1,8 metres et rayon 0,4 metre avec pente maximale 95 degres'])).some((e) => e.includes('pente maximale'))).toBe(true);
    expect(erreurs(page(['navigation pour marcheur de hauteur 1,8 metres et rayon 0,4 metre avec hauteur de marche 2 metres'])).some((e) => e.includes('hauteur de marche'))).toBe(true);
    expect(erreurs(page(['navigation pour marcheur de hauteur taille et rayon 0,4 metre'], ['variable taille = 1,8'])).some((e) => e.includes('compilation'))).toBe(true);
  });

  it('refuse deux navigations, une navigation dans une zone, et dans une scène 2d', () => {
    const deux = erreurs(page(['navigation pour marcheur de hauteur 1,8 metres et rayon 0,4 metre', 'navigation pour marcheur de hauteur 1 metre et rayon 0,3 metre']));
    expect(deux.some((e) => e.includes('déjà une navigation'))).toBe(true);
    const zone = erreurs(page(['zone "v" autour de 0, 0, 0 de rayon 50 metres :', '>cube a 0, 0, 0 de 1 par 1 par 1', '>navigation pour marcheur de hauteur 1,8 metres et rayon 0,4 metre']));
    expect(zone.length).toBeGreaterThan(0);
    const deuxD = erreurs(programme('page "p" :', '>scene "plan" de 800 par 600 avec description "Un plan" :', '>>navigation pour marcheur de hauteur 1,8 metres et rayon 0,4 metre'));
    expect(deuxD.some((e) => e.includes('3d'))).toBe(true);
  });

  it('refuse « chemin » sans navigation, dans une fonction, ou entre des valeurs qui ne sont pas des fiches 3d', () => {
    expect(erreurs(page(['plan a 0, 0, 0 de 30 par 30'], [], CHEMIN)).some((e) => e.includes('navigation pour marcheur'))).toBe(true);
    const fiche2d = erreurs(page(['navigation pour marcheur de hauteur 1,8 metres et rayon 0,4 metre'], ['variable point = fiche avec x 1 et y 2'], ['a chaque image :', '>changer etapes par chemin depuis point vers voyageur']));
    expect(fiche2d.some((e) => e.includes('x, y et z'))).toBe(true);
    const syntaxe = erreurs(page(['navigation pour marcheur de hauteur 1,8 metres et rayon 0,4 metre'], [], ['a chaque image :', '>changer etapes par chemin depuis sentinelle voyageur']));
    expect(syntaxe.some((e) => e.includes('vers'))).toBe(true);
  });

  it('donne à « chemin » le type d’une liste de fiches { x, y, z } : nombre de, element, pour chaque', () => {
    const src = page(['plan a 0, 0, 0 de 30 par 30', 'navigation pour marcheur de hauteur 1,8 metres et rayon 0,4 metre'], ['variable n = 0', 'variable cible_x = 0'], [
      'a chaque image :',
      '>changer etapes par chemin depuis sentinelle vers voyageur',
      '>changer n par nombre de etapes',
      '>si n est superieur a 1 :',
      '>>changer cible_x par (element 2 de etapes).x',
    ]);
    expect(erreurs(src)).toEqual([]);
  });
});

describe('Jeux 3D — 5F : construction de la carte navigable', () => {
  it('un sol plat : des polygones convexes d’au plus 6 sommets, rognés du rayon au bord', () => {
    const c = carteDe([sol(20)]);
    expect(c.tuiles.length).toBeGreaterThan(0);
    let xmin = Infinity, xmax = -Infinity;
    for (const t of c.tuiles) {
      for (let i = 0; i < t.sommets.length; i += 3) {
        xmin = Math.min(xmin, t.sommets[i]!);
        xmax = Math.max(xmax, t.sommets[i]!);
        expect(t.sommets[i + 1]).toBeCloseTo(0, 5);
      }
      for (let p = 0; p < t.polygones.length / 12; p++) {
        const n = [...t.polygones.slice(p * 12, p * 12 + 6)].filter((v) => v !== 0xffff).length;
        expect(n).toBeGreaterThanOrEqual(3);
        expect(n).toBeLessThanOrEqual(6);
      }
    }
    // Le sol va de -10 à 10 ; son bord est un rebord : le rayon (0,4) et une cellule de rebord sont rognés.
    expect(xmin).toBeGreaterThan(-10);
    expect(xmin).toBeLessThan(-9.2);
    expect(xmax).toBeLessThan(10);
    expect(xmax).toBeGreaterThan(9.2);
    expect(Math.abs(xmin + xmax)).toBeLessThan(0.05);
  });

  it('un mur coupe le sol : le chemin le contourne par ses coins rognés', () => {
    const c = carteDe([sol(40), { g: 'cube', x: 0, y: 1.5, z: 0, l: 24, h: 3, p: 1 }]);
    const etapes = chercher(c, [-5, 0, -8], [-3, 0, 8]);
    expect(etapes.length).toBeGreaterThan(2);
    expect(etapes[0]).toEqual([-5, 0, -8]);
    expect(etapes[etapes.length - 1]).toEqual([-3, 0, 8]);
    // Il passe au bout le plus proche du mur (x < -12, à au moins le rayon), jamais à travers.
    expect(etapes.some((e) => e[0]! <= -12.4 + 1e-6)).toBe(true);
    for (let k = 1; k < etapes.length; k++) {
      const [a, b] = [etapes[k - 1]!, etapes[k]!];
      if ((a[2]! < 0) !== (b[2]! < 0)) {
        const x = a[0]! + ((b[0]! - a[0]!) * (0 - a[2]!)) / (b[2]! - a[2]!);
        expect(Math.abs(x)).toBeGreaterThan(12);
      }
    }
    // Ligne droite quand rien ne gêne.
    expect(chercher(c, [-5, 0, -8], [5, 0, -3])).toEqual([[-5, 0, -8], [5, 0, -3]]);
  });

  it('pas de passage, ou loin de la carte : une liste vide', () => {
    // Un mur d'un bord à l'autre.
    const c = carteDe([sol(30), { g: 'cube', x: 0, y: 1.5, z: 0, l: 40, h: 3, p: 1 }]);
    expect(chercher(c, [0, 0, -8], [0, 0, 8])).toEqual([]);
    expect(chercher(c, [0, 0, -8], [80, 0, 8])).toEqual([]);
    expect(new CarteHumalis().chemin([0, 0, 0], [1, 0, 1])).toEqual([]);
  });

  it('une pente trop raide n’est pas praticable ; une pente douce l’est', () => {
    // Une rampe vers une plateforme de 3 m : à 30° elle se monte, à 60° non.
    const plateforme: FormeNav = { g: 'cube', x: 0, y: 1.5, z: 10, l: 30, h: 3, p: 10 };
    const rampe = (angle: number): FormeNav => {
      const long = 3 / Math.sin((angle * Math.PI) / 180);
      const dz = (long / 2) * Math.cos((angle * Math.PI) / 180);
      return { g: 'cube', x: 0, y: 1.5 - 0.05 * Math.cos((angle * Math.PI) / 180), z: 5 - dz, l: 4, h: 0.1, p: long, rx: -angle };
    };
    const douce = carteDe([sol(40), plateforme, rampe(30)]);
    const etapesDouce = chercher(douce, [0, 0, -8], [0, 3, 12]);
    expect(etapesDouce.length).toBeGreaterThan(1);
    expect(etapesDouce[etapesDouce.length - 1]![1]).toBeCloseTo(3, 0);
    const raide = carteDe([sol(40), plateforme, rampe(60)]);
    expect(chercher(raide, [0, 0, -8], [0, 3, 12])).toEqual([]);
  });

  it('une marche de 0,3 m se franchit, une de 0,6 m non (hauteur de marche 0,4 m)', () => {
    const marche = (h: number): FormeNav => ({ g: 'cube', x: 0, y: h / 2, z: 8, l: 40, h, p: 16 });
    expect(chercher(carteDe([sol(40), marche(0.3)]), [0, 0, -8], [0, 0.3, 10]).length).toBeGreaterThan(1);
    expect(chercher(carteDe([sol(40), marche(0.6)]), [0, 0, -8], [0, 0.6, 10])).toEqual([]);
  });

  it('un plafond trop bas pour le marcheur ferme le passage', () => {
    // Deux murs et un toit à 1,5 m : un passage de 4 m de large, trop bas pour 1,8 m.
    const formes: FormeNav[] = [sol(30), { g: 'cube', x: -8.5, y: 1.5, z: 0, l: 13, h: 3, p: 1 }, { g: 'cube', x: 8.5, y: 1.5, z: 0, l: 13, h: 3, p: 1 }];
    const ouvert = carteDe(formes);
    expect(chercher(ouvert, [0, 0, -8], [0, 0, 8]).length).toBeGreaterThan(1);
    const bas = carteDe([...formes, { g: 'cube', x: 0, y: 1.6, z: 0, l: 4, h: 0.2, p: 3 }]);
    expect(chercher(bas, [0, 0, -8], [0, 0, 8])).toEqual([]);
    const petit = carteDe([...formes, { g: 'cube', x: 0, y: 1.6, z: 0, l: 4, h: 0.2, p: 3 }], { ...MARCHEUR, hauteur: 1.2 });
    expect(chercher(petit, [0, 0, -8], [0, 0, 8]).length).toBeGreaterThan(1);
  });

  it('un terrain : la colline trop raide est contournée, l’altitude suit le sol', () => {
    const n = 65;
    const hauteurs = new Float32Array(n * n);
    for (let iz = 0; iz < n; iz++) for (let ix = 0; ix < n; ix++) {
      const d = Math.hypot(ix - 32, iz - 32);
      hauteurs[iz * n + ix] = d < 6 ? 1 : d < 8 ? (8 - d) / 2 : 0;
    }
    const c = carteDe([{ g: 'terrain', x: 0, y: 0, z: 0, l: 64, p: 64, h: 8, terrain: { colonnes: n, lignes: n, hauteurs } }]);
    const etapes = chercher(c, [-12, 0, 0], [12, 0, 0]);
    expect(etapes.length).toBeGreaterThan(2);
    for (const e of etapes) expect(Math.hypot(e[0]!, e[2]!)).toBeGreaterThan(7.5);
    for (const e of etapes) expect(e[1]).toBeLessThan(1);
  });

  it('les tuiles se raccordent : un long chemin traverse plusieurs tuiles en ligne droite', () => {
    const c = carteDe([sol(120)]);
    expect(c.tuiles.length).toBeGreaterThanOrEqual(9);
    const etapes = chercher(c, [-50, 0, -40], [50, 0, 45]);
    expect(etapes).toEqual([[-50, 0, -40], [50, 0, 45]]);
  });

  it('au coin d’une tuile, le lissage retire le petit détour du couloir', () => {
    // Un mur le long de z (x = 10, z de -25 à 35) : il faut passer par son bout, près du coin de quatre tuiles.
    const c = carteDe([sol(120), { g: 'cube', x: 10, y: 1.5, z: 5, l: 1, h: 3, p: 60 }]);
    const etapes = chercher(c, [40, 0, 0], [-40, 0, 10]);
    expect(etapes.length).toBe(4);
    expect(etapes.some((e) => Math.abs(e[0]! - 25.6) < 1e-6 && Math.abs(e[2]! - 25.6) < 1e-6)).toBe(false);
    // À 1 % près du plus court chemin autour du bout rogné du mur (x 9,2 à 10,8, z 35,4).
    const optimal = Math.hypot(40 - 10.8, 35.4) + 1.6 + Math.hypot(-40 - 9.2, 10 - 35.4);
    expect(longueur(etapes)).toBeLessThan(optimal * 1.01);
  });

  it('le format .hnav se relit à l’identique', () => {
    const c = carteDe([sol(40), { g: 'cube', x: 0, y: 1.5, z: 0, l: 24, h: 3, p: 1 }]);
    const relue = lireHnav(ecrireHnav(c));
    expect(relue.tuiles.length).toBe(c.tuiles.length);
    expect(relue.cs).toBeCloseTo(c.cs, 6);
    expect([...relue.tuiles[0]!.polygones]).toEqual([...c.tuiles[0]!.polygones]);
    expect(relue.tuiles[0]!.sommets[0]).toBeCloseTo(c.tuiles[0]!.sommets[0]!, 5);
    expect(() => lireHnav(new Uint8Array(40))).toThrow(/HNAV/);
  });
});

describe('Jeux 3D — 5F : la carte navigable d’un programme', () => {
  const navigation = 'navigation pour marcheur de hauteur 1,8 metres et rayon 0,4 metre';

  it('lit les formes immobiles : nombres, calculs, boucle sur une liste constante ; pas les corps mobiles', () => {
    const src = page([
      'personnage a sentinelle.x, sentinelle.y, sentinelle.z de 1,8 metres',
      'plan a 0, 0, 0 de 30 par 30',
      'cube a 0, 1,5, 2 * 2 de 10 par 3 par 1',
      'pour chaque mur dans murs :',
      '>cube a mur.x, 1,5, mur.z de 1 par 3 par 6',
      'cube a sentinelle.x, sentinelle.y + 0,9, sentinelle.z de 0,6 par 1,8 par 0,6',
      'cube a porte, 1,5, 9 de 2 par 3 par 0,2',
      navigation,
    ], ['variable murs = [fiche avec x -6 et z -4, fiche avec x 6 et z -4]', 'variable porte = 0'], [...CHEMIN, '>changer porte par porte + ecart']);
    const res = compiler(src);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    const [scene] = scenesAvecNavigation(res.application!);
    expect(scene!.marcheur).toEqual({ hauteur: 1.8, rayon: 0.4, pente: 45, marche: 0.4 });
    expect(scene!.formes.map((f) => [f.g, f.x, f.z])).toEqual([['plan', 0, 0], ['cube', 0, 4], ['cube', -6, -4], ['cube', 6, -4]]);
    expect(scene!.avertissements.map((a) => a.message)).toEqual(['la place ou la taille de cette forme change pendant la partie : la carte navigable, construite à la compilation, ne la compte pas.']);
  });

  it('une liste changée pendant la partie n’entre pas : avertissement avec la ligne', () => {
    const src = page(['plan a 0, 0, 0 de 30 par 30', 'pour chaque mur dans murs :', '>cube a mur.x, 1,5, mur.z de 1 par 3 par 6', navigation], ['variable murs = [fiche avec x -6 et z -4]'], [
      'a chaque image :',
      '>ajouter fiche avec x 3 et z 3 a murs',
    ]);
    const res = compiler(src);
    const [scene] = scenesAvecNavigation(res.application!);
    expect(scene!.formes.length).toBe(1);
    expect(scene!.avertissements.some((a) => a.message.includes('liste parcourue'))).toBe(true);
  });

  it('construit le .hnav de la scène avec son terrain', () => {
    const n = 33;
    const png = encoderPngGris(n, n, Array.from({ length: n * n }, (_, i) => (i % n) / (n - 1)), 16);
    const src = page(['terrain "pente.png" a 0, 0, 0 de 40 par 40 metres et hauteur 4 metres', navigation], [], CHEMIN);
    const res = compiler(src);
    const terrains = chargerTerrains3d(res.application!, (c) => (c === 'pente.png' ? png : undefined));
    expect(terrains.erreurs).toEqual([]);
    const nav = chargerNavigation3d(res.application!, terrains.medias);
    expect(nav.erreurs).toEqual([]);
    const info = nav.medias.get('scene-chemins.hnav') ?? [...nav.medias.values()][0];
    expect(info?.genre).toBe('navigation');
    const carte = lireHnav(Buffer.from(info!.contenu!, 'base64'));
    expect(carte.tuiles.length).toBeGreaterThan(0);
    const c = new CarteHumalis();
    c.ajouter('', Buffer.from(info!.contenu!, 'base64'));
    const etapes = c.chemin([-15, 0, 0], [15, 4, 0]);
    expect(etapes.length).toBeGreaterThanOrEqual(2);
    expect(etapes[etapes.length - 1]![1]).toBeGreaterThan(2.5);
  });
});

describe('Jeux 3D — 5F : morceaux', () => {
  it('les tuiles d’un morceau remplacent celles de la scène, puis les rendent', () => {
    const solScene: FormeNav = sol(40);
    const mur: FormeNav = { g: 'cube', x: 0, y: 1.5, z: 0, l: 60, h: 3, p: 1 };
    const solides = [solideDe(solScene)!];
    const tousSolides = [...solides, solideDe(mur)!];
    const r = reglagesPour(MARCHEUR, boiteDe(tousSolides)!);
    const scene = construireCarte(MARCHEUR, solides, r);
    const morceau = construireCarte(MARCHEUR, tousSolides, r);
    const carte = new CarteHumalis();
    carte.ajouter('', ecrireHnav(scene));
    expect(carte.chemin([0, 0, -8], [0, 0, 8]).length).toBe(2);
    carte.ajouter('mur.hscene', ecrireHnav(morceau));
    expect(carte.chemin([0, 0, -8], [0, 0, 8])).toEqual([]);
    carte.retirer('mur.hscene');
    expect(carte.chemin([0, 0, -8], [0, 0, 8]).length).toBe(2);
  });
});

describe('Jeux 3D — 5F : la même recherche en Swift', () => {
  const swiftc = spawnSync('swiftc', ['--version'], { encoding: 'utf8' }).status === 0;
  it.skipIf(!swiftc)('Swift compilé (swiftc, Swift 6) rend les mêmes étapes que JavaScript sur les mêmes cartes', () => {
    const dossier = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'chemins-swift-'));
    const cartes: { nom: string; carte: CarteNav; requetes: number[][][] }[] = [
      { nom: 'mur', carte: carteDe([sol(40), { g: 'cube', x: 0, y: 1.5, z: 0, l: 24, h: 3, p: 1 }]), requetes: [[[-5, 0, -8], [-3, 0, 8]], [[5, 0, -8], [-5, 0, 8]], [[-5, 0, -8], [5, 0, -3]], [[-5, 0, -8], [50, 0, 8]]] },
      { nom: 'grand', carte: carteDe([sol(120), { g: 'cube', x: 10, y: 1.5, z: 5, l: 1, h: 3, p: 60 }]), requetes: [[[-50, 0, -40], [50, 0, 45]], [[40, 0, 0], [-40, 0, 10]]] },
    ];
    const attendu: string[] = [];
    const appels: string[] = [];
    for (const c of cartes) {
      writeFileSync(join(dossier, `${c.nom}.hnav`), ecrireHnav(c.carte));
      const carte = new CarteHumalis();
      carte.ajouter('', ecrireHnav(c.carte));
      appels.push(`do { let c = CarteNavHumalis(); c.ajouter("", try! Data(contentsOf: URL(fileURLWithPath: "${join(dossier, `${c.nom}.hnav`)}")))`);
      for (const [a, b] of c.requetes) {
        attendu.push(JSON.stringify(carte.chemin(a!, b!)));
        appels.push(`  print(montrer(c.chemin(SIMD3(${a!.join(', ')}), SIMD3(${b!.join(', ')}))))`);
      }
      appels.push('}');
    }
    const programme = `${NAVIGATION_SWIFT}\nfunc nombre(_ v: Double) -> String { v == v.rounded() && abs(v) < 1e15 ? String(Int(v)) : String(v) }\nfunc montrer(_ e: [SIMD3<Double>]) -> String { "[" + e.map { "[\\(nombre($0.x)),\\(nombre($0.y)),\\(nombre($0.z))]" }.joined(separator: ",") + "]" }\n${appels.join('\n')}\n`;
    writeFileSync(join(dossier, 'main.swift'), programme);
    const comp = spawnSync('swiftc', ['-swift-version', '6', '-O', join(dossier, 'main.swift'), '-o', join(dossier, 'chemins')], { encoding: 'utf8' });
    expect(comp.status, comp.stderr).toBe(0);
    const sortie = spawnSync(join(dossier, 'chemins'), [], { encoding: 'utf8' });
    expect(sortie.stdout.trim().split('\n')).toEqual(attendu);
  }, 240000);
});

/** Les médias 3d d'un programme, comme la commande les prépare (morceaux, modèles, terrains, cartes navigables). */
function medias3d(app: Application, dossier: string, textes: Record<string, string> = {}) {
  const lire = (c: string) => (textes[c] !== undefined ? new TextEncoder().encode(textes[c]) : existsSync(join(dossier, c)) ? readFileSync(join(dossier, c)) : undefined);
  const morceaux = chargerMorceaux3d(app, (c) => { const o = lire(c); return o === undefined ? undefined : new TextDecoder().decode(o); });
  const modeles = chargerModeles3d(app, lire, morceaux.modelesSupplementaires);
  const terrains = chargerTerrains3d(app, lire, morceaux.terrainsSupplementaires);
  const medias = new Map<string, InfoMedia>([...morceaux.medias, ...modeles.medias, ...terrains.medias]);
  const nav = chargerNavigation3d(app, medias);
  for (const [c, i] of nav.medias) medias.set(c, i);
  return { medias, erreurs: [...morceaux.erreurs, ...modeles.erreurs, ...terrains.erreurs, ...nav.erreurs], avertissements: nav.avertissements };
}

describe('Jeux 3D — 5F : code produit et exemple', () => {
  const dossier = 'exemples/jeux/chemins';
  const res = compiler(readFileSync(join(dossier, 'chemins.humalis'), 'utf8'));
  const app = res.application!;
  const { medias, erreurs, avertissements } = medias3d(app, dossier);

  it('l’exemple compile sans erreur ni avertissement, et sa carte rejoint le drapeau en contournant colline et murs', () => {
    expect(res.diagnostics.filter((d) => d.gravite !== 'info' && d.categorie !== 'accessibilite').map((d) => d.message)).toEqual([]);
    expect(erreurs).toEqual([]);
    expect(avertissements).toEqual([]);
    const info = medias.get('scene-chemins.hnav')!;
    expect(info.genre).toBe('navigation');
    const carte = new CarteHumalis();
    carte.ajouter('', Buffer.from(info.contenu!, 'base64'));
    const etapes = carte.chemin([-22, 1, 22], [22, 0, -22]);
    expect(etapes.length).toBeGreaterThan(3);
    // Jamais sur le plateau de la colline (centre 1, -1 ; flancs trop raides jusqu'à 8 m du centre).
    for (const e of etapes) expect(Math.hypot(e[0]! - 1, e[2]! + 1)).toBeGreaterThan(5);
    expect(carte.chemin([-22, 1, 22], [1, 6.7, -1])).toEqual([]);
  });

  it('web et bureau : chemins.js, la carte copiée, la scène qui la charge, jeuChemin', () => {
    const web = genererProjetMoteur(app, { nom: 'chemins', source: 'chemins.humalis', medias });
    expect(web.get('src/humalis/chemins.js')).toBe(CHEMINS_JS);
    expect(web.has('public/navigation/scene-chemins.hnav')).toBe(true);
    const jeux3d = web.get('src/humalis/jeux3d.js')!;
    expect(jeux3d).toContain("import { chargerNavigation, retirerNavigation } from './chemins.js';");
    expect(jeux3d).toContain('definirNavigation({ charger: chargerNavigation, retirer: retirerNavigation });');
    const page = [...web.entries()].find(([c, t]) => c.startsWith('src/couches/') && t.includes('jeuChemin'))![1];
    expect(page).toContain("import { jeuChemin } from '../humalis/chemins.js';");
    expect(page).toContain('jeuChemin(marcheur.v, cible.v, "/navigation/scene-chemins.hnav")');
    expect(page).toContain(`{ g: 'nav', nv: "/navigation/scene-chemins.hnav" }`);
  });

  it('Apple, Android, Windows : le fichier de la recherche, la carte embarquée, l’appel', () => {
    const apple = genererProjetApple(app, { nom: 'chemins', source: 'chemins.humalis', medias }).fichiers;
    const cle = (m: Map<string, string>, fin: string) => [...m.keys()].find((c) => c.endsWith(fin));
    expect(cle(apple, 'Humalis/Navigation3D.swift')).toBeDefined();
    expect(cle(apple, 'Ressources/scene-chemins.hnav')).toBeDefined();
    expect([...apple.values()].some((t) => t.includes('NavigationHumalis.chemin("scene-chemins.hnav", '))).toBe(true);
    expect([...apple.values()].some((t) => t.includes('navigation: "scene-chemins.hnav"'))).toBe(true);
    const android = genererProjetAndroid(app, { nom: 'chemins', source: 'chemins.humalis', medias }).fichiers;
    expect(cle(android, '/Navigation3D.kt')).toBeDefined();
    expect(android.get(cle(android, '/Navigation3D.kt')!)).toMatch(/^\/\/ Produit par Humalis[^\n]*\npackage [a-z.]+\n/);
    expect(cle(android, 'assets/scene-chemins.hnav')).toBeDefined();
    expect([...android.values()].some((t) => t.includes('NavigationHumalis.chemin("scene-chemins.hnav", '))).toBe(true);
    const windows = genererProjetWindows(app, { nom: 'chemins', source: 'chemins.humalis', medias }).fichiers;
    expect(windows.has('Humalis/Navigation3D.cs')).toBe(true);
    expect(windows.has('Ressources/scene-chemins.hnav')).toBe(true);
    expect([...windows.values()].some((t) => t.includes('NavigationHumalis.Chemin("scene-chemins.hnav", '))).toBe(true);
    expect([...windows.values()].some((t) => t.includes('Navigation = "scene-chemins.hnav"'))).toBe(true);
  });

  it('humalis lancer : la carte navigable est convertie et servie avec les autres ressources', () => {
    const lire = (c: string) => (existsSync(join(dossier, c)) ? readFileSync(join(dossier, c)) : undefined);
    const prep = preparationJeux3d(() => {});
    const lu = prep.charger(app, lire);
    expect(lu.erreurs).toEqual([]);
    expect(lu.medias.get('scene-chemins.hnav')?.genre).toBe('navigation');
    // Une seconde compilation (fichier modifié ailleurs) reprend les tuiles déjà construites : même carte.
    expect(prep.charger(app, lire).medias.get('scene-chemins.hnav')?.contenu).toBe(lu.medias.get('scene-chemins.hnav')?.contenu);
  });

  it('un morceau .hscene a sa carte : ses tuiles, construites avec la scène, et le nom que la scène charge', () => {
    const src = programme(
      'page "chemins" :',
      '>variable sentinelle = fiche avec x -8 et y 0 et z -8',
      '>variable voyageur = fiche avec x 8 et y 0 et z 8',
      '>variable etapes = [fiche avec x 0 et y 0 et z 0]',
      '>scene 3d "chemins" de 800 par 500 avec description "Un mur dans un morceau" :',
      '>>plan a 0, 0, 0 de 40 par 40',
      '>>navigation pour marcheur de hauteur 1,8 metres et rayon 0,4 metre',
      '>>morceau "mur.hscene" autour de 0, 0, 0 de rayon 30 metres',
      '>a chaque image :',
      '>>changer etapes par chemin depuis sentinelle vers voyageur',
    );
    const r = compiler(src);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const scene = r.application!.ecrans[0]!.vue.find((n): n is SceneRI => n.type === 'scene')!;
    expect(scene.corps.find((f): f is FormeRI => (f as FormeRI).genre === 'morceau')!.carteNavigation).toBe('mur.hscene.hnav');
    const { medias: m, erreurs: e } = medias3d(r.application!, '.', { 'mur.hscene': 'cube a 0, 1,5, 0 de 60 par 3 par 1\n' });
    expect(e).toEqual([]);
    const carte = new CarteHumalis();
    carte.ajouter('', Buffer.from(m.get('scene-chemins.hnav')!.contenu!, 'base64'));
    expect(carte.chemin([-8, 0, -8], [8, 0, 8]).length).toBe(2);
    carte.ajouter('mur', Buffer.from(m.get('mur.hscene.hnav')!.contenu!, 'base64'));
    expect(carte.chemin([-8, 0, -8], [8, 0, 8])).toEqual([]);
    carte.retirer('mur');
    expect(carte.chemin([-8, 0, -8], [8, 0, 8]).length).toBe(2);
    const web = genererProjetMoteur(r.application!, { nom: 'chemins', source: 'chemins.humalis', medias: m });
    expect(web.has('public/navigation/mur.hscene.hnav')).toBe(true);
    expect([...web.values()].some((t) => t.includes('nv: "/navigation/mur.hscene.hnav"'))).toBe(true);
  });
});
