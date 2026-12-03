// L'étape 6C des jeux : la phrase 53, validée le 1er déc. (les deux tournures nouvelles le 2 déc.) :
// - decor "village.hscene"                         (dans une scene 3d : un morceau toujours chargé, sans zone)
// - decor "village.hscene" a 100, 0, -50           (tout le fichier posé ailleurs)
// - variable depart = repere "entree" dans "village.hscene"   (une fiche x, y, z, rotation : la place dans le monde)
// - dans un .hscene : repere "entree" a 12, 0, -30 avec rotation 90 degres
//
// Couvre : lecture et refus, RI, conversion (décalage, repères), résolution de « repere … dans … », code produit sur
// les quatre cibles (un décor ne se décharge jamais), le moteur WebGL 2 réel, et l'exemple exemples/jeux/village/.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { programme } from './analyse/aide.js';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { JEUX3D_JS } from '../src/cibles/commun/jeux3d-web.js';
import type { FormeRI, SceneRI } from '../src/ri/jeux.js';
import { chargerMorceaux3d, convertirHscene, fichierDuDecor, lireHscene } from '../src/ri/hscene.js';

const erreurs = (src: string) =>
  compiler(src)
    .diagnostics.filter((d) => d.gravite === 'erreur')
    .map((d) => `${d.ligne} : ${d.message}`);

const scene = (lignesScene: string[], declarations: string[] = [], apres: string[] = []) =>
  programme(
    'page "village" :',
    '>materiau "pierre" avec couleur "#8c8a84" et rugosite 0,85',
    ...declarations.map((d) => `>${d}`),
    '>titre "Village"',
    '>scene 3d "village" de 960 par 540 avec description "Un village préparé dans l’éditeur" :',
    ...lignesScene.map((l) => `>>${l}`),
    ...apres.map((a) => `>${a}`),
  );

const formesDe = (src: string): FormeRI[] => {
  const res = compiler(src);
  expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  const s = res.application!.ecrans[0]!.vue.find((n): n is SceneRI => n.type === 'scene')!;
  return s.corps.filter((n): n is FormeRI => n.type === 'forme');
};

const VILLAGE = [
  '# Le village : une place, deux maisons et les repères de la partie.',
  'repere "depart" a 2, 0, 8 avec rotation 180 degres',
  'plan a 0, 0, 0 de 40 par 40 avec couleur "#7a9a5a"',
  '',
  'modele "maison.glb" a -6, 0, -4 avec rotation 0, 30, 0 degres et echelle 1,2',
  'cube a 5, 1, -3 de 2 par 2 par 2 avec materiau "pierre"   # le puits',
  'lumiere a 0, 4, 0 avec couleur "#ffd8a0" et portee 12',
  'repere "coffre" a -3, 0,5, 6',
].join('\n');

describe('Jeux 3D — 6C : grammaire et analyse de la phrase 53', () => {
  it('accepte decor, avec ou sans place, et le change en morceau toujours chargé', () => {
    const formes = formesDe(scene(['camera a 0, 10, 20 regardant 0, 0, 0', 'decor "village.hscene"', 'decor "village.hscene" a 100, 0, -50']));
    const decors = formes.filter((f) => f.genre === 'morceau');
    expect(decors).toHaveLength(2);
    expect(decors[0]!.toujours).toBe(true);
    expect(decors[0]!.fichier).toBe('village.hscene');
    expect(decors[0]!.fichierSource).toBe('village.hscene');
    expect(decors[0]!.decalage).toBeUndefined();
    expect(decors[1]!.toujours).toBe(true);
    expect(decors[1]!.decalage).toEqual([100, 0, -50]);
    expect(decors[1]!.fichierSource).toBe('village.hscene');
    expect(decors[1]!.fichier).toBe(fichierDuDecor('village.hscene', [100, 0, -50]));
    expect(decors[1]!.fichier).not.toBe('village.hscene');
    // Le nom interne ne peut pas être celui d'une zone (« si la zone … est chargee » ne voit pas un décor).
    expect(decors[0]!.nomZone).not.toBe('village');
    expect(decors[0]!.nomZone).not.toBe(decors[1]!.nomZone);
  });

  it('donne un nom de copie sûr pour chaque place d’un décor', () => {
    expect(fichierDuDecor('village.hscene', undefined)).toBe('village.hscene');
    expect(fichierDuDecor('village.hscene', [0, 0, 0])).toBe('village.hscene');
    const decale = fichierDuDecor('decors/village.hscene', [100, 0, -50.5]);
    expect(decale.endsWith('.hscene')).toBe(true);
    expect(decale.startsWith('decors/village')).toBe(true);
    expect(/^[A-Za-z0-9._\/-]+$/.test(decale)).toBe(true);
    expect(decale).not.toBe(fichierDuDecor('decors/village.hscene', [100, 0, 50.5]));
  });

  it('refuse un décor mal écrit ou mal placé', () => {
    const cas: [string[], RegExp][] = [
      [['decor village'], /entre guillemets/],
      [['decor "village.json"'], /\.hscene/],
      [['decor "village.hscene" :', '>cube a 0, 0, 0 de 1 par 1 par 1'], /sans bloc/],
      [['decor "village.hscene" a 1, 2'], /trois nombres/],
      [['decor "village.hscene" autour de 0, 0, 0 de rayon 10 metres'], /toujours chargé|morceau "village\.hscene" autour/],
      [['zone "z" autour de 0, 0, 0 de rayon 50 metres :', '>decor "village.hscene"'], /dans une zone/],
      [['decor "village.hscene"', 'decor "village.hscene"'], /déjà posé/],
    ];
    for (const [lignes, attendu] of cas) {
      const e = erreurs(scene(['camera a 0, 10, 20 regardant 0, 0, 0', ...lignes]));
      expect(e.join('\n'), lignes.join(' | ')).toMatch(attendu);
    }
    // La place d'un décor est connue à la compilation : une variable ne va pas.
    const e = erreurs(scene(['camera a 0, 10, 20 regardant 0, 0, 0', 'decor "village.hscene" a decalage, 0, 0'], ['variable decalage = 3']));
    expect(e.join('\n')).toMatch(/nombres écrits/);
    // Une scène 2d n'a pas de décor .hscene.
    const deuxD = programme('page "p" :', '>scene "plateau" de 320 par 180 :', '>>decor "village.hscene"');
    expect(erreurs(deuxD).join('\n')).toMatch(/scene 3d/);
  });

  it('lit « repere "…" dans "….hscene" » comme une fiche x, y, z, rotation', () => {
    const src = scene(
      ['camera a 0, 10, 20 regardant 0, 0, 0', 'decor "village.hscene"', 'cube a depart.x, depart.y + 1, depart.z de 1 par 1 par 1'],
      ['variable depart = repere "depart" dans "village.hscene"', 'variable cap = depart.rotation'],
    );
    const res = compiler(src);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(JSON.stringify(res.application!.ecrans[0]!.etat)).toContain('"operation":"repere"');
    expect(JSON.stringify(res.application!.ecrans[0]!.etat)).toContain('"repere":"depart"');
  });

  it('refuse un repère lu dans une fonction, un champ qui n’existe pas, ou un fichier qui n’est pas un .hscene', () => {
    const fonction = scene(['camera a 0, 10, 20 regardant 0, 0, 0'], [], ['fonction place() :', '>renvoyer repere "depart" dans "village.hscene"']);
    expect(erreurs(fonction).join('\n')).toMatch(/fonction/);
    const champ = scene(['camera a 0, 10, 20 regardant 0, 0, 0'], ['variable depart = repere "depart" dans "village.hscene"', 'variable v = depart.vitesse']);
    expect(erreurs(champ).join('\n')).toMatch(/vitesse/);
    const extension = scene(['camera a 0, 10, 20 regardant 0, 0, 0'], ['variable depart = repere "depart" dans "village.txt"']);
    expect(erreurs(extension).join('\n')).toMatch(/\.hscene/);
  });

  it('refuse la ligne qui pose un repère ailleurs que dans un fichier .hscene', () => {
    const e = erreurs(scene(['camera a 0, 10, 20 regardant 0, 0, 0', 'repere "depart" a 0, 0, 0']));
    expect(e.join('\n')).toMatch(/fichier \.hscene/);
  });
});

describe('Jeux 3D — 6C : les repères et le décalage dans la conversion .hscene', () => {
  it('lit les repères (avec ou sans rotation) sans en faire des formes', () => {
    const conv = convertirHscene('village.hscene', VILLAGE);
    expect(conv.reperes).toEqual([
      { nom: 'depart', x: 2, y: 0, z: 8, rotation: 180, ligne: 2 },
      { nom: 'coffre', x: -3, y: 0.5, z: 6, rotation: 0, ligne: 8 },
    ]);
    expect(conv.contenu.formes.map((f) => f.g)).toEqual(['plan', 'mod', 'cube', 'lum']);
    expect(conv.lignes).toEqual([3, 5, 6, 7]);
  });

  it('refuse deux repères du même nom, et un repère à trois angles', () => {
    expect(() => convertirHscene('v.hscene', 'repere "a" a 0, 0, 0\nrepere "a" a 1, 0, 0')).toThrow(/ligne 2.*« a »/);
    expect(() => convertirHscene('v.hscene', 'repere "a" a 0, 0, 0 avec rotation 0, 90, 0 degres')).toThrow(/un seul angle/);
  });

  it('accepte un fichier qui n’a que des repères', () => {
    const conv = convertirHscene('departs.hscene', '# Les places de départ\nrepere "un" a 0, 0, 0\nrepere "deux" a 4, 0, 0');
    expect(conv.contenu.formes).toEqual([]);
    expect(conv.reperes.map((r) => r.nom)).toEqual(['un', 'deux']);
    expect(() => convertirHscene('vide.hscene', '# rien')).toThrow(/vide/);
  });

  it('applique le décalage aux formes, aux instances, aux terrains, aux lumières et aux repères', () => {
    const source = [
      'variable arbres = [fiche avec x 1 et y 0 et z 2 et rotation 10, fiche avec x -1 et y 0 et z -2]',
      'modeles "sapin.glb" selon arbres',
      'terrain "colline.png" a -10, 0, -10 de 20 par 20 metres et hauteur 4 metres',
      'lumiere a 0, 4, 0',
      'cube a 1, 1, 1 de 1 par 1 par 1',
      'repere "r" a 1, 0, 1 avec rotation 45 degres',
    ].join('\n');
    const conv = convertirHscene('bois.hscene', source, { decalage: [100, 0, -50] });
    const [mods, terrain, lum, cube] = conv.contenu.formes;
    expect(mods!.src).toEqual([[101, 0, -48, 0, 10, 0, 1], [99, 0, -52, 0, 0, 0, 1]]);
    expect([terrain!.x, terrain!.y, terrain!.z]).toEqual([90, 0, -60]);
    expect(conv.detailsTerrains[0]!.origine).toEqual([90, 0, -60]);
    expect([lum!.x, lum!.y, lum!.z]).toEqual([100, 4, -50]);
    expect([cube!.x, cube!.y, cube!.z]).toEqual([101, 1, -49]);
    expect(conv.reperes[0]).toMatchObject({ x: 101, y: 0, z: -49, rotation: 45 });
    // Le fichier lu reste le même : les modèles se cherchent à côté de lui, pas à côté du nom de la copie.
    expect(conv.modeles).toEqual(['sapin.glb']);
  });
});

describe('Jeux 3D — 6C : chargerMorceaux3d lit les décors et résout les repères', () => {
  const lire = (fichiers: Record<string, string>) => (c: string) => fichiers[c];

  it('produit un conteneur par place de décor, décalé à la conversion', () => {
    const app = compiler(scene(['camera a 0, 10, 20 regardant 0, 0, 0', 'decor "village.hscene"', 'decor "village.hscene" a 100, 0, -50'])).application!;
    const res = chargerMorceaux3d(app, lire({ 'village.hscene': VILLAGE }));
    expect(res.erreurs).toEqual([]);
    const decale = fichierDuDecor('village.hscene', [100, 0, -50]);
    expect([...res.medias.keys()].sort()).toEqual([decale, 'village.hscene'].sort());
    const octets = (cle: string) => Uint8Array.from(Buffer.from(res.medias.get(cle)!.contenu!, 'base64'));
    const ici = lireHscene(octets('village.hscene'));
    const loin = lireHscene(octets(decale));
    expect(ici.formes[0]!.x).toBe(0);
    expect(loin.formes[0]!.x).toBe(100);
    expect(loin.formes[0]!.z).toBe(-50);
    // Le modèle du décor est converti une fois, comme ceux des morceaux.
    expect(res.modelesSupplementaires.filter((m) => m.fichier === 'maison.glb').length).toBeGreaterThanOrEqual(1);
  });

  it('remplace « repere … dans … » par une fiche : la place dans le monde, décalage ajouté', () => {
    const src = scene(
      ['camera a 0, 10, 20 regardant 0, 0, 0', 'decor "village.hscene" a 100, 0, -50'],
      ['variable depart = repere "depart" dans "village.hscene"'],
    );
    const app = compiler(src).application!;
    const res = chargerMorceaux3d(app, lire({ 'village.hscene': VILLAGE }));
    expect(res.erreurs).toEqual([]);
    const etat = JSON.stringify(app.ecrans[0]!.etat);
    expect(etat).not.toContain('"operation":"repere"');
    const depart = app.ecrans[0]!.etat.find((e) => e.nom === 'depart')!;
    expect(depart.initiale).toEqual({
      type: 'fiche',
      champs: [
        { nom: 'x', valeur: { type: 'nombre', valeur: 102 } },
        { nom: 'y', valeur: { type: 'nombre', valeur: 0 } },
        { nom: 'z', valeur: { type: 'nombre', valeur: -42 } },
        { nom: 'rotation', valeur: { type: 'nombre', valeur: 180 } },
      ],
    });
  });

  it('rend la place écrite dans le fichier quand aucun décor ne le pose (un morceau, ou rien)', () => {
    const src = scene(
      ['camera a 0, 10, 20 regardant 0, 0, 0', 'morceau "village.hscene" autour de 0, 0, 0 de rayon 100 metres'],
      ['variable coffre = repere "coffre" dans "village.hscene"'],
    );
    const app = compiler(src).application!;
    expect(chargerMorceaux3d(app, lire({ 'village.hscene': VILLAGE })).erreurs).toEqual([]);
    const coffre = app.ecrans[0]!.etat.find((e) => e.nom === 'coffre')!;
    expect(JSON.stringify(coffre.initiale)).toBe(JSON.stringify({
      type: 'fiche',
      champs: [
        { nom: 'x', valeur: { type: 'nombre', valeur: -3 } },
        { nom: 'y', valeur: { type: 'nombre', valeur: 0.5 } },
        { nom: 'z', valeur: { type: 'nombre', valeur: 6 } },
        { nom: 'rotation', valeur: { type: 'nombre', valeur: 0 } },
      ],
    }));
  });

  it('refuse un repère introuvable, un fichier absent, et un fichier posé à deux places', () => {
    const inconnu = compiler(scene(['camera a 0, 10, 20 regardant 0, 0, 0', 'decor "village.hscene"'], ['variable p = repere "puits" dans "village.hscene"'])).application!;
    const e1 = chargerMorceaux3d(inconnu, lire({ 'village.hscene': VILLAGE })).erreurs;
    expect(e1).toHaveLength(1);
    expect(e1[0]!.message).toMatch(/« puits ».*depart, coffre/);
    expect(e1[0]!.ligne).toBe(3);

    const absent = compiler(scene(['camera a 0, 10, 20 regardant 0, 0, 0'], ['variable p = repere "depart" dans "ailleurs.hscene"'])).application!;
    expect(chargerMorceaux3d(absent, lire({})).erreurs[0]!.message).toMatch(/ailleurs\.hscene.*introuvable/);

    const deux = compiler(scene(
      ['camera a 0, 10, 20 regardant 0, 0, 0', 'decor "village.hscene"', 'decor "village.hscene" a 100, 0, 0'],
      ['variable p = repere "depart" dans "village.hscene"'],
    )).application!;
    expect(chargerMorceaux3d(deux, lire({ 'village.hscene': VILLAGE })).erreurs[0]!.message).toMatch(/deux places/);
  });

  it('refuse à la génération un repère qui n’a pas été lu (aucun lecteur de fichiers)', () => {
    const app = compiler(scene(['camera a 0, 10, 20 regardant 0, 0, 0'], ['variable p = repere "depart" dans "village.hscene"'])).application!;
    expect(() => genererProjetMoteur(app, { nom: 'v', source: 'v.humalis' })).toThrow(/repère « depart »/);
  });
});

describe('Jeux 3D — 6C : un décor ne se décharge jamais, sur les quatre cibles', () => {
  const src = scene(['camera a 0, 10, 20 regardant 0, 0, 0', 'decor "village.hscene" a 900, 0, -900']);
  const preparer = () => {
    const app = compiler(src).application!;
    const res = chargerMorceaux3d(app, () => VILLAGE);
    expect(res.erreurs).toEqual([]);
    return { app, medias: res.medias };
  };

  it('le web : drapeau tj sur la forme, distance comptée nulle, sphère d’attente sur toute la scène', () => {
    const { app, medias } = preparer();
    const fichiers = genererProjetMoteur(app, { nom: 'v', source: 'v.humalis', medias });
    const page = [...fichiers.entries()].filter(([k]) => k.startsWith('src/')).map(([, v]) => v).join('\n');
    expect(page).toMatch(/g: "morceau"[^}]*tj: true/);
    expect(fichiers.has(`public/morceaux/${fichierDuDecor('village.hscene', [900, 0, -900])}`)).toBe(true);
    expect(JEUX3D_JS).toContain('f.tj ? 0 :');
  });

  describe('le moteur WebGL 2 réel', () => {
    afterEach(() => vi.unstubAllGlobals());
    it('charge le décor même loin de la caméra, et ne le compte pas dans l’étendue de la vue de dessus', () => {
      vi.stubGlobal('fetch', () => new Promise(() => {}));
      const corps = JEUX3D_JS.replace(/^import .*$/gm, '').replace(/^export /gm, '') + '\nreturn { evaluerZonesWeb, boitesEtendue };';
      const { evaluerZonesWeb, boitesEtendue } = new Function('effet', 'nettoyer', 'signal', 'signalerErreur', 'tic', 'definirEcouteur', 'sonsScene3d', 'caseVueDessus', 'DESSINS', corps)(
        () => {}, () => {}, (v: unknown) => ({ v }), () => {}, { v: 0 }, () => {}, () => {}, () => {}, {},
      );
      const zonesVues: { r: number }[][] = [];
      const etat = { monde: { definirZonesNonChargees: (z: { r: number }[]) => zonesVues.push(z), synchroniser: () => {} } };
      const liste = [
        { g: 'vue', x: 0, y: 10, z: 20 },
        { g: 'morceau', zn: '§decor§village', hs: '/morceaux/village.hscene', x: 0, y: 0, z: 0, r: 0, tj: true },
      ];
      evaluerZonesWeb(undefined, etat, {}, liste);
      // Le décor est demandé tout de suite (pas « déchargé » parce que loin) ; la sphère d'attente couvre toute la scène.
      expect([...(etat as unknown as { zonesEtat: Map<string, { etat: string }> }).zonesEtat.values()][0]!.etat).toBe('chargement');
      expect(zonesVues.at(-1)![0]!.r).toBeGreaterThan(1e6);
      expect(boitesEtendue([], liste)).toEqual([]);
    });
  });

  it('Apple, Android et Windows : le décor est chargé à toute distance et ne compte pas dans l’étendue', () => {
    const { app, medias } = preparer();
    const apple = [...genererProjetApple(app, { nom: 'v', source: 'v.humalis', medias }).fichiers.values()].join('\n');
    const android = [...genererProjetAndroid(app, { nom: 'v', source: 'v.humalis', medias }).fichiers.values()].join('\n');
    const windows = [...genererProjetWindows(app, { nom: 'v', source: 'v.humalis', medias }).fichiers.values()].join('\n');
    expect(apple).toContain('toujours: true');
    expect(apple).toContain('f.toujours ? 0 :');
    expect(android).toContain('toujours = true');
    expect(android).toContain('if (f.toujours) 0.0 else');
    expect(windows).toContain('Toujours = true');
    expect(windows).toContain('f.Toujours ? 0.0 :');
    // L'étendue de la vue de dessus saute les décors (leurs formes y entrent une fois chargées).
    expect(apple).toContain('case "zone", "morceau": if !f.toujours { boites.append');
    expect(android).toMatch(/"zone", "morceau" -> if \(f\.toujours\)/);
    expect(windows).toMatch(/case "zone" or "morceau" when !f\.Toujours/);
  });

  it('Windows : les instances d’un .hscene (« modeles … selon ») sont lues comme des fiches, à leur place', () => {
    // Défaut vu dans la VM Windows le 3 déc. : rangées dans un simple dictionnaire, V.Champ (qui ne lit que les fiches)
    // rendait 0 pour chaque place, et les douze sapins du bois s'empilaient à l'origine.
    const { app, medias } = preparer();
    const windows = [...genererProjetWindows(app, { nom: 'v', source: 'v.humalis', medias }).fichiers.values()].join('\n');
    const lecteur = windows.slice(windows.indexOf('public sealed class Hscene3dHumalis'), windows.indexOf('return new Hscene3dHumalis(outFormes);'));
    expect(lecteur).toMatch(/listeInst\.Add\(new Fiche\s*\{/);
    expect(lecteur).not.toContain('new Dictionary<string, object?>');
    expect(windows).toContain('if (objet is not Fiche f) return null;');
  });
});

describe('Jeux 3D — 6C : l’exemple exemples/jeux/village/', () => {
  it('utilise decor et repere, et compile sur les quatre cibles', () => {
    const dossier = 'exemples/jeux/village';
    const fichier = join(dossier, 'village.humalis');
    expect(existsSync(fichier)).toBe(true);
    const source = readFileSync(fichier, 'utf8');
    expect(source).toMatch(/^\s*decor "[^"]+\.hscene"$/m);
    expect(source).toMatch(/^\s*decor "[^"]+\.hscene" a /m);
    expect(source).toMatch(/repere "[^"]+" dans "[^"]+\.hscene"/);
    const res = compiler(source);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const app = res.application!;
    const morceaux = chargerMorceaux3d(app, (c) => {
      const p = join(dossier, c);
      return existsSync(p) ? readFileSync(p, 'utf8') : undefined;
    });
    expect(morceaux.erreurs).toEqual([]);
    expect(JSON.stringify(app)).not.toContain('"operation":"repere"');
    expect(genererProjetMoteur(app, { nom: 'village', source: 'village.humalis', medias: morceaux.medias }).size).toBeGreaterThan(5);
    expect(genererProjetApple(app, { nom: 'village', source: 'village.humalis', medias: morceaux.medias }).fichiers.size).toBeGreaterThan(5);
    expect(genererProjetAndroid(app, { nom: 'village', source: 'village.humalis', medias: morceaux.medias }).fichiers.size).toBeGreaterThan(5);
    expect(genererProjetWindows(app, { nom: 'village', source: 'village.humalis', medias: morceaux.medias }).fichiers.size).toBeGreaterThan(5);
  });
});
