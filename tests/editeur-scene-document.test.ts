// L'éditeur de scène (6C) : le document .hscene modifiable. Chaque opération ne remplace que les caractères
// concernés ; les commentaires, les lignes vides, l'ordre et le reste de chaque ligne restent à l'octet près.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { appliquer, ecrireNombre, lireDocument, type ObjetScene } from '../src/editeur-scene/document.js';
import { convertirHscene } from '../src/ri/hscene.js';

const VILLAGE = [
  '# Le village : une place, deux maisons et les repères de la partie.',
  'repere "depart" a 2, 0, 8 avec rotation 180 degres',
  'plan a 0, 0, 0 de 40 par 40 avec couleur "#7a9a5a"',
  '',
  'modele "maison.glb" a -6, 0, -4 avec rotation 0, 30, 0 degres et echelle 1,2',
  'cube a 5, 1, -3 de 2 par 2 par 2 avec materiau "pierre"   # le puits',
  'lumiere a 0, 4, 0 avec couleur "#ffd8a0" et portee 12',
  'variable arbres = [fiche avec x 10 et y 0 et z 2 et rotation 15, fiche avec x -10 et y 0 et z 3]',
  'modeles "sapin.glb" selon arbres',
  'sphere a 0, 1, 0 de rayon 0,5 sans ombre',
  'repere "coffre" a -3, 0,5, 6',
  '',
].join('\n');

const objet = (texte: string, ligne: number, instance?: number): ObjetScene => {
  const trouve = lireDocument('village.hscene', texte).objets.find((o) => o.ligne === ligne && o.instance === instance);
  if (!trouve) throw new Error(`pas d'objet ligne ${ligne}`);
  return trouve;
};
const lignes = (t: string) => t.split('\n');
/** Les lignes qui diffèrent entre deux textes (même nombre de lignes). */
const differences = (a: string, b: string) => lignes(a).map((l, i) => [i + 1, l, lignes(b)[i]] as const).filter(([, x, y]) => x !== y);

describe('Éditeur de scène — lire un .hscene', () => {
  it('trouve chaque objet avec sa ligne, sa place, sa rotation et son échelle', () => {
    const doc = lireDocument('village.hscene', VILLAGE);
    expect(doc.erreur).toBeUndefined();
    expect(doc.objets.map((o) => [o.genre, o.ligne, o.instance])).toEqual([
      ['repere', 2, undefined],
      ['plan', 3, undefined],
      ['modele', 5, undefined],
      ['cube', 6, undefined],
      ['lumiere', 7, undefined],
      ['instance', 9, 0],
      ['instance', 9, 1],
      ['sphere', 10, undefined],
      ['repere', 11, undefined],
    ]);
    expect(objet(VILLAGE, 2)).toMatchObject({ nom: 'depart', place: [2, 0, 8], rotation: [0, 180, 0], modifiable: true });
    expect(objet(VILLAGE, 5)).toMatchObject({ fichier: 'maison.glb', place: [-6, 0, -4], rotation: [0, 30, 0], echelle: 1.2 });
    expect(objet(VILLAGE, 9, 0)).toMatchObject({ fichier: 'sapin.glb', place: [10, 0, 2], rotation: [0, 15, 0], echelle: 1 });
    expect(objet(VILLAGE, 11)).toMatchObject({ nom: 'coffre', place: [-3, 0.5, 6] });
  });

  it('dit l’erreur d’un fichier qui ne se lit pas, sans objet', () => {
    const doc = lireDocument('faux.hscene', 'cube a 0, 0 de 1 par 1 par 1');
    expect(doc.objets).toEqual([]);
    expect(doc.erreur).toMatch(/ligne 1/);
  });

  it('verrouille un objet dont la place est calculée, et dit pourquoi', () => {
    const texte = 'variable base = 4\ncube a base + 1, 0, 0 de 1 par 1 par 1\nvariable liste = [fiche avec x base et y 0 et z 0]\nmodeles "sapin.glb" selon liste';
    const doc = lireDocument('calc.hscene', texte);
    const cube = doc.objets.find((o) => o.genre === 'cube')!;
    expect(cube.modifiable).toBe(false);
    expect(cube.raison).toMatch(/calculée/);
    const arbre = doc.objets.find((o) => o.genre === 'instance')!;
    expect(arbre.modifiable).toBe(false);
    expect(() => appliquer('calc.hscene', texte, { type: 'deplacer', id: cube.id, place: [1, 2, 3] })).toThrow(/calculée/);
  });
});

describe('Éditeur de scène — écrire les nombres comme Humalis', () => {
  it('virgule décimale, trois décimales au plus, jamais « -0 »', () => {
    expect(ecrireNombre(2.5)).toBe('2,5');
    expect(ecrireNombre(-0.0001)).toBe('0');
    expect(ecrireNombre(1 / 3)).toBe('0,333');
    expect(ecrireNombre(-12)).toBe('-12');
    expect(ecrireNombre(100.0004)).toBe('100');
  });
});

describe('Éditeur de scène — les opérations ne touchent que ce qui change', () => {
  it('déplacer ne change que les trois nombres de la place', () => {
    const neuf = appliquer('village.hscene', VILLAGE, { type: 'deplacer', id: objet(VILLAGE, 6).id, place: [7.25, 1, -3.5] });
    expect(differences(VILLAGE, neuf)).toEqual([[6, 'cube a 5, 1, -3 de 2 par 2 par 2 avec materiau "pierre"   # le puits', 'cube a 7,25, 1, -3,5 de 2 par 2 par 2 avec materiau "pierre"   # le puits']]);
  });

  it('déplacer puis remettre rend le fichier à l’octet près (exemple de la forêt du nord)', () => {
    const foret = readFileSync('exemples/jeux/monde/foret-nord.hscene', 'utf8');
    let texte = foret;
    for (const o of lireDocument('foret-nord.hscene', foret).objets.filter((x) => x.modifiable)) {
      texte = appliquer('foret-nord.hscene', texte, { type: 'deplacer', id: o.id, place: [o.place![0] + 3, o.place![1], o.place![2] - 2] });
    }
    expect(texte).not.toBe(foret);
    for (const o of lireDocument('foret-nord.hscene', foret).objets.filter((x) => x.modifiable)) {
      texte = appliquer('foret-nord.hscene', texte, { type: 'deplacer', id: o.id, place: o.place! });
    }
    expect(texte).toBe(foret);
  });

  it('tourner remplace la rotation écrite, ou l’ajoute là où elle se lit', () => {
    const remplace = appliquer('village.hscene', VILLAGE, { type: 'tourner', id: objet(VILLAGE, 5).id, rotation: [0, 90, 0] });
    expect(differences(VILLAGE, remplace)[0]![2]).toBe('modele "maison.glb" a -6, 0, -4 avec rotation 0, 90, 0 degres et echelle 1,2');
    const avecOptions = appliquer('village.hscene', VILLAGE, { type: 'tourner', id: objet(VILLAGE, 6).id, rotation: [0, 45, 0] });
    expect(differences(VILLAGE, avecOptions)[0]![2]).toBe('cube a 5, 1, -3 de 2 par 2 par 2 avec materiau "pierre" et rotation 0, 45, 0 degres   # le puits');
    const sansOptions = appliquer('village.hscene', VILLAGE, { type: 'tourner', id: objet(VILLAGE, 10).id, rotation: [10, 0, 0] });
    expect(differences(VILLAGE, sansOptions)[0]![2]).toBe('sphere a 0, 1, 0 de rayon 0,5 avec rotation 10, 0, 0 degres sans ombre');
    const repere = appliquer('village.hscene', VILLAGE, { type: 'tourner', id: objet(VILLAGE, 11).id, rotation: [0, -90, 0] });
    expect(differences(VILLAGE, repere)[0]![2]).toBe('repere "coffre" a -3, 0,5, 6 avec rotation -90 degres');
    for (const t of [remplace, avecOptions, sansOptions, repere]) expect(() => convertirHscene('village.hscene', t)).not.toThrow();
  });

  it('mettre à l’échelle remplace ou ajoute l’échelle ; une lumière ou un repère n’en a pas', () => {
    const remplace = appliquer('village.hscene', VILLAGE, { type: 'echelle', id: objet(VILLAGE, 5).id, echelle: 2 });
    expect(differences(VILLAGE, remplace)[0]![2]).toBe('modele "maison.glb" a -6, 0, -4 avec rotation 0, 30, 0 degres et echelle 2');
    const ajoute = appliquer('village.hscene', VILLAGE, { type: 'echelle', id: objet(VILLAGE, 3).id, echelle: 0.5 });
    expect(differences(VILLAGE, ajoute)[0]![2]).toBe('plan a 0, 0, 0 de 40 par 40 avec couleur "#7a9a5a" et echelle 0,5');
    expect(() => appliquer('village.hscene', VILLAGE, { type: 'echelle', id: objet(VILLAGE, 7).id, echelle: 2 })).toThrow(/échelle/);
    expect(() => appliquer('village.hscene', VILLAGE, { type: 'echelle', id: objet(VILLAGE, 7).id, echelle: 0 })).toThrow();
  });

  it('déplace, tourne et met à l’échelle un arbre d’une liste, dans sa fiche', () => {
    const id = objet(VILLAGE, 9, 1).id;
    let t = appliquer('village.hscene', VILLAGE, { type: 'deplacer', id, place: [-11, 0, 4] });
    t = appliquer('village.hscene', t, { type: 'tourner', id, rotation: [0, 30, 0] });
    t = appliquer('village.hscene', t, { type: 'echelle', id, echelle: 1.5 });
    expect(differences(VILLAGE, t)).toEqual([[8, lignes(VILLAGE)[7], 'variable arbres = [fiche avec x 10 et y 0 et z 2 et rotation 15, fiche avec x -11 et y 0 et z 4 et rotation 30 et echelle 1,5]']]);
    expect(convertirHscene('village.hscene', t).contenu.formes.find((f) => f.g === 'mods')!.src![1]).toEqual([-11, 0, 4, 0, 30, 0, 1.5]);
  });

  it('ajoute une ligne neuve à la fin, valide, et garde la fin du fichier', () => {
    const genres = [
      { genre: 'modele', fichier: 'puits.glb' },
      { genre: 'cube' },
      { genre: 'sphere' },
      { genre: 'plan' },
      { genre: 'lumiere' },
      { genre: 'repere' },
    ] as const;
    for (const g of genres) {
      const neuf = appliquer('village.hscene', VILLAGE, { type: 'ajouter', ...g, place: [1, 0, 2] });
      expect(neuf.startsWith(VILLAGE.trimEnd())).toBe(true);
      expect(neuf.endsWith('\n')).toBe(true);
      expect(lignes(neuf)).toHaveLength(lignes(VILLAGE).length + 1);
      expect(() => convertirHscene('village.hscene', neuf), g.genre).not.toThrow();
    }
    const sansFin = appliquer('v.hscene', 'cube a 0, 0, 0 de 1 par 1 par 1', { type: 'ajouter', genre: 'repere', place: [0, 0, 0] });
    expect(sansFin).toBe('cube a 0, 0, 0 de 1 par 1 par 1\nrepere "repere-1" a 0, 0, 0');
    // Un repère neuf a un nom libre.
    const deux = appliquer('v.hscene', sansFin, { type: 'ajouter', genre: 'repere', place: [1, 0, 0] });
    expect(deux.endsWith('repere "repere-2" a 1, 0, 0')).toBe(true);
  });

  it('supprime une ligne, ou un arbre de sa liste', () => {
    const sansPuits = appliquer('village.hscene', VILLAGE, { type: 'supprimer', id: objet(VILLAGE, 6).id });
    expect(lignes(sansPuits)).toHaveLength(lignes(VILLAGE).length - 1);
    expect(sansPuits).not.toContain('le puits');
    expect(sansPuits).toContain('# Le village');
    const sansArbre = appliquer('village.hscene', VILLAGE, { type: 'supprimer', id: objet(VILLAGE, 9, 0).id });
    expect(lignes(sansArbre)[7]).toBe('variable arbres = [fiche avec x -10 et y 0 et z 3]');
    expect(() => convertirHscene('village.hscene', sansArbre)).not.toThrow();
  });

  it('duplique un objet juste après lui, un peu à côté ; un repère dupliqué prend un nom libre', () => {
    const t = appliquer('village.hscene', VILLAGE, { type: 'dupliquer', id: objet(VILLAGE, 6).id });
    expect(lignes(t)[6]).toBe('cube a 6, 1, -2 de 2 par 2 par 2 avec materiau "pierre"   # le puits');
    const r = appliquer('village.hscene', VILLAGE, { type: 'dupliquer', id: objet(VILLAGE, 2).id });
    expect(lignes(r)[2]).toBe('repere "depart-2" a 3, 0, 9 avec rotation 180 degres');
    const a = appliquer('village.hscene', VILLAGE, { type: 'dupliquer', id: objet(VILLAGE, 9, 0).id });
    expect(lignes(a)[7]).toBe('variable arbres = [fiche avec x 10 et y 0 et z 2 et rotation 15, fiche avec x 11 et y 0 et z 3 et rotation 15, fiche avec x -10 et y 0 et z 3]');
    for (const x of [t, r, a]) expect(() => convertirHscene('village.hscene', x)).not.toThrow();
  });

  it('renomme un repère, et refuse un nom déjà pris ou vide', () => {
    const t = appliquer('village.hscene', VILLAGE, { type: 'renommer', id: objet(VILLAGE, 11).id, nom: 'tresor' });
    expect(differences(VILLAGE, t)[0]![2]).toBe('repere "tresor" a -3, 0,5, 6');
    expect(() => appliquer('village.hscene', VILLAGE, { type: 'renommer', id: objet(VILLAGE, 11).id, nom: 'depart' })).toThrow(/déjà/);
    expect(() => appliquer('village.hscene', VILLAGE, { type: 'renommer', id: objet(VILLAGE, 11).id, nom: 'a"b' })).toThrow();
  });

  it('refuse une opération sur un objet qui n’existe plus, et un résultat que Humalis ne lirait pas', () => {
    expect(() => appliquer('village.hscene', VILLAGE, { type: 'deplacer', id: 'L99', place: [0, 0, 0] })).toThrow(/n’existe plus/);
    expect(() => appliquer('village.hscene', VILLAGE, { type: 'deplacer', id: objet(VILLAGE, 6).id, place: [Number.NaN, 0, 0] })).toThrow();
  });
});
