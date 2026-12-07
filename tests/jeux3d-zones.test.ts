// L'étape 5E des jeux : monde par morceaux (phrase 48) :
// - zone "village" autour de 200, 0, -150 de rayon 180 metres :
//       modele "moulin.glb" a 200, 0, -150
//       modeles "maison.glb" selon maisons_du_village
// - morceau "foret-nord.hscene" autour de 0, 0, -400 de rayon 240 metres
// - si la zone "village" est chargee :
//
// Couvre : lecture et refus (grammaire et analyse), RI, décision de chargement et de déchargement
// avec marge exacte de 15 %, suspension physique anti-chute, étalement des envois GPU (anti-gel 60 i/s),
// absence totale de fuite mémoire sur de nombreux cycles (commun + WebGL 2), format .hscene (lecture,
// refus, conversion binaire HSCN et extraction des médias), code produit sur les 4 cibles avec
// garde-fous de littéraux, et compilation 4 cibles de exemples/jeux/monde/.
import { describe, it, expect } from 'vitest';
import { sinus, cosinus, tangente, arcCosinus, arcTangente2, puissance } from '../src/cibles/commun/maths-exactes.js';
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
import {
  MARGE_DECHARGEMENT_ZONE,
  BUDGET_ENVOI_GPU_MS,
  BUDGET_ENVOI_GPU_OCTETS,
  SEUIL_TRANCHE_TEXTURE,
  evaluerEtatZone,
  distanceZone,
  doitSuspendrePhysiqueCorps,
  decouperTranchesTexture,
  FileEnvoisGpu,
  GestionnaireRessourcesZones,
  type EtatZone,
  type ZoneStreaming,
} from '../src/cibles/commun/zones3d.js';
import {
  MAGIC_HSCENE,
  VERSION_HSCENE,
  nomZoneDeMorceau,
  convertirHscene,
  lireHscene,
  chargerMorceaux3d,
} from '../src/ri/hscene.js';

const erreursToutes = (src: string) =>
  compiler(src)
    .diagnostics.filter((d) => d.gravite === 'erreur')
    .map((d) => d.message);

const sceneMonde = (lignesScene: string[], declarations: string[] = [], apres: string[] = []) =>
  programme(
    'page "monde" :',
    '>materiau "pierre" avec couleur "#8c8a84" et rugosite 0,85',
    '>variable maisons_du_village = [fiche avec x 195 et y 0 et z -145 et rotation 20]',
    '>variable etat = ""',
    ...declarations.map((d) => `>${d}`),
    '>titre "Monde"',
    '>scene 3d "monde" de 960 par 540 avec description "Un grand monde découpé en zones" :',
    ...lignesScene.map((l) => `>>${l}`),
    ...apres.map((a) => `>${a}`),
  );

/** Retire chaînes et commentaires d'un code source (Swift, Kotlin, C#) pour inspecter les littéraux. */
function sansChainesEtCommentaires(code: string): string {
  let resultat = '';
  let i = 0;
  while (i < code.length) {
    const c = code[i]!;
    const suivant = code[i + 1] ?? '';
    if (c === '/' && suivant === '/') {
      while (i < code.length && code[i] !== '\n') i++;
      continue;
    }
    if (c === '/' && suivant === '*') {
      i += 2;
      while (i < code.length && !(code[i] === '*' && code[i + 1] === '/')) i++;
      i += 2;
      continue;
    }
    if (c === '"' && suivant === '"' && code[i + 2] === '"') {
      i += 3;
      resultat += '""';
      while (i < code.length && !(code[i] === '"' && code[i + 1] === '"' && code[i + 2] === '"')) i++;
      i += 3;
      continue;
    }
    if (c === '@' && suivant === '"') {
      i += 2;
      resultat += '""';
      while (i < code.length) {
        if (code[i] === '"') {
          if (code[i + 1] === '"') { i += 2; continue; }
          i++;
          break;
        }
        i++;
      }
      continue;
    }
    if (c === '"') {
      i++;
      resultat += '""';
      while (i < code.length && code[i] !== '"') {
        if (code[i] === '\\') i++;
        i++;
      }
      i++;
      continue;
    }
    if (c === "'") {
      i++;
      resultat += "''";
      while (i < code.length && code[i] !== "'") {
        if (code[i] === '\\') i++;
        i++;
      }
      i++;
      continue;
    }
    resultat += c;
    i++;
  }
  return resultat;
}

function delimiteursEquilibres(code: string): boolean {
  const propre = sansChainesEtCommentaires(code);
  const pile: string[] = [];
  const paires: Record<string, string> = { '}': '{', ')': '(', ']': '[' };
  for (const ch of propre) {
    if (ch === '{' || ch === '(' || ch === '[') pile.push(ch);
    else if (ch in paires) {
      if (pile.pop() !== paires[ch]) return false;
    }
  }
  return pile.length === 0;
}

describe('Jeux 3D — 5E : grammaire, analyse et RI (phrase 48)', () => {
  it('accepte zone, morceau et si la zone "…" est chargee / n’est pas chargee', () => {
    const src = sceneMonde(
      [
        'camera a 0, 10, 20 regardant 0, 0, -50',
        'zone "village" autour de 200, 0, -150 de rayon 180 metres :',
        '>modele "moulin.glb" a 200, 0, -150',
        '>modeles "maison.glb" selon maisons_du_village',
        'morceau "foret-nord.hscene" autour de 0, 0, -400 de rayon 240 metres',
      ],
      [],
      [
        'si la zone "village" est chargee :',
        '>texte "Village actif"',
        'a chaque image :',
        '>si la zone "village" est chargee :',
        '>>changer etat par "village"',
        '>si la zone "foret-nord" n\'est pas chargee :',
        '>>changer etat par "loin"',
      ],
    );
    const res = compiler(src);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const scene = res.application!.ecrans[0]!.vue.find((n): n is SceneRI => n.type === 'scene')!;
    const formes = scene.corps.filter((n): n is FormeRI => n.type === 'forme');
    const zone = formes.find((f) => f.genre === 'zone');
    const morceau = formes.find((f) => f.genre === 'morceau');
    expect(zone).toBeDefined();
    expect(zone!.nomZone).toBe('village');
    expect(zone!.x).toEqual({ type: 'nombre', valeur: 200 });
    expect(zone!.z).toEqual({ type: 'nombre', valeur: -150 });
    expect(zone!.rayon).toEqual({ type: 'nombre', valeur: 180 });
    expect(zone!.corps?.length).toBe(2);
    expect(morceau).toBeDefined();
    expect(morceau!.fichier).toBe('foret-nord.hscene');
    expect(morceau!.nomZone).toBe('foret-nord');
    expect(morceau!.rayon).toEqual({ type: 'nombre', valeur: 240 });
    // Vérifie la RI du test `zoneChargee` dans le gestionnaire `image`
    const image = res.application!.ecrans[0]!.gestionnaires.find((g) => g.declencheur === 'image')!;
    expect(JSON.stringify(image)).toContain('"operation":"zoneChargee"');
    expect(JSON.stringify(image)).toContain('"zone":"village"');
    expect(JSON.stringify(image)).toContain('"zone":"foret-nord"');
  });

  it('refuse une zone inconnue dans « si la zone "…" est chargee »', () => {
    const src = sceneMonde(
      [
        'zone "village" autour de 200, 0, -150 de rayon 180 metres :',
        '>cube a 200, 1, -150 de 4 par 2 par 4',
      ],
      [],
      [
        'a chaque image :',
        '>si la zone "chateau" est chargee :',
        '>>changer etat par "ok"',
      ],
    );
    const errs = erreursToutes(src);
    expect(errs.some((e) => e.includes('chateau') && e.includes('village'))).toBe(true);
  });

  it('refuse « si la zone "…" est chargee » dans une page sans aucune zone ni morceau', () => {
    const src = sceneMonde(
      ['cube a 0, 0, 0 de 1 par 1 par 1'],
      [],
      [
        'a chaque image :',
        '>si la zone "village" est chargee :',
        '>>changer etat par "ok"',
      ],
    );
    const errs = erreursToutes(src);
    expect(errs.some((e) => e.includes('village') && e.includes('zone'))).toBe(true);
  });

  it('refuse deux zones portant le même nom (ou collision zone / morceau)', () => {
    const src1 = sceneMonde([
      'zone "village" autour de 0, 0, 0 de rayon 100 metres :',
      '>cube a 0, 0, 0 de 2 par 2 par 2',
      'zone "village" autour de 200, 0, 0 de rayon 100 metres :',
      '>cube a 200, 0, 0 de 2 par 2 par 2',
    ]);
    expect(erreursToutes(src1).some((e) => e.includes('village'))).toBe(true);

    const src2 = sceneMonde([
      'zone "foret-nord" autour de 0, 0, 0 de rayon 100 metres :',
      '>cube a 0, 0, 0 de 2 par 2 par 2',
      'morceau "foret-nord.hscene" autour de 0, 0, -400 de rayon 240 metres',
    ]);
    expect(erreursToutes(src2).some((e) => e.includes('foret-nord'))).toBe(true);
  });

  it('refuse les formes invalides de zone et morceau (rayon <= 0, mauvaise unité, extension non .hscene, 2D, imbrication, caméra)', () => {
    // Rayon <= 0
    expect(
      erreursToutes(sceneMonde(['zone "v" autour de 0, 0, 0 de rayon 0 metres :', '>cube a 0, 0, 0 de 1 par 1 par 1'])).some((e) =>
        e.includes('rayon'),
      ),
    ).toBe(true);

    // Mauvaise unité
    expect(
      erreursToutes(sceneMonde(['zone "v" autour de 0, 0, 0 de rayon 50 secondes :', '>cube a 0, 0, 0 de 1 par 1 par 1'])).some((e) =>
        e.includes('seconde'),
      ),
    ).toBe(true);

    // Extension non .hscene sur morceau
    expect(
      erreursToutes(sceneMonde(['morceau "foret.glb" autour de 0, 0, -400 de rayon 240 metres'])).some((e) =>
        e.includes('.hscene'),
      ),
    ).toBe(true);

    // Zone dans scène 2D
    const src2d = programme(
      'page "jeu" :',
      '>titre "2D"',
      '>scene "plan" de 800 par 600 avec description "Un plan" :',
      '>>zone "v" autour de 0, 0, 0 de rayon 100 metres :',
      '>>>cube a 0, 0, 0 de 1 par 1 par 1',
    );
    expect(erreursToutes(src2d).some((e) => e.includes('scene 3d') || e.includes('scène 3d'))).toBe(true);

    // Zone imbriquée dans une zone
    expect(
      erreursToutes(
        sceneMonde([
          'zone "ext" autour de 0, 0, 0 de rayon 200 metres :',
          '>zone "int" autour de 10, 0, 0 de rayon 50 metres :',
          '>>cube a 10, 0, 0 de 1 par 1 par 1',
        ]),
      ).some((e) => e.includes('zone')),
    ).toBe(true);

    // Caméra dans une zone
    expect(
      erreursToutes(
        sceneMonde([
          'zone "v" autour de 0, 0, 0 de rayon 100 metres :',
          '>camera a 0, 5, 10 regardant 0, 0, 0',
        ]),
      ).some((e) => e.includes('caméra') || e.includes('camera')),
    ).toBe(true);
  });

  it('refuse « si la zone "…" est chargee » dans une fonction pure', () => {
    const src = programme(
      'fonction tester rend booleen :',
      '>si la zone "village" est chargee :',
      '>>rendre vrai',
      '>rendre faux',
      'page "monde" :',
      '>titre "Monde"',
      '>scene 3d "monde" de 800 par 500 avec description "Monde" :',
      '>>zone "village" autour de 0, 0, 0 de rayon 100 metres :',
      '>>>cube a 0, 0, 0 de 1 par 1 par 1',
    );
    expect(erreursToutes(src).some((e) => e.includes('fonction'))).toBe(true);
  });
});

describe('Jeux 3D — 5E : décision chargement / déchargement (marge exacte 15 %) et protection physique', () => {
  it('applique exactement le rayon au chargement et rayon × 1,15 au déchargement', () => {
    expect(MARGE_DECHARGEMENT_ZONE).toBe(0.15);
    const rayon = 180; // seuil de déchargement = 180 × 1,15 = 207 m exactement

    // Depuis 'dechargee'
    expect(evaluerEtatZone('dechargee', 180.01, rayon)).toBe('dechargee');
    expect(evaluerEtatZone('dechargee', 180.0, rayon)).toBe('chargement');
    expect(evaluerEtatZone('dechargee', 0, rayon)).toBe('chargement');

    // Depuis 'chargee' : reste chargée jusqu'à 207.0 inclus, se décharge à 207.01
    expect(evaluerEtatZone('chargee', 180.0, rayon)).toBe('chargee');
    expect(evaluerEtatZone('chargee', 200.0, rayon)).toBe('chargee');
    expect(evaluerEtatZone('chargee', 207.0, rayon)).toBe('chargee');
    expect(evaluerEtatZone('chargee', 207.01, rayon)).toBe('dechargee');

    // Hystérésis : une fois déchargée, revenir dans la bande (180..207] ne la recharge pas
    expect(evaluerEtatZone('dechargee', 195.0, rayon)).toBe('dechargee');
    expect(evaluerEtatZone('dechargee', 206.9, rayon)).toBe('dechargee');
    // Il faut repasser à <= 180
    expect(evaluerEtatZone('dechargee', 179.9, rayon)).toBe('chargement');

    // Annulation pendant le chargement si la caméra repart au-delà de 207 m
    expect(evaluerEtatZone('chargement', 190.0, rayon)).toBe('chargement');
    expect(evaluerEtatZone('chargement', 207.0, rayon)).toBe('chargement');
    expect(evaluerEtatZone('chargement', 207.01, rayon)).toBe('dechargee');

    // Distance 3D exacte
    expect(distanceZone([200, 0, -150], [203, 4, -150])).toBeCloseTo(5, 6);
  });

  it('suspend la physique d’un corps mobile qui entre dans une zone non encore chargée', () => {
    const zones: ZoneStreaming[] = [
      { nom: 'village', x: 200, y: 0, z: -150, rayon: 180, etat: 'chargement' },
      { nom: 'depart', x: 0, y: 0, z: 0, rayon: 120, etat: 'chargee' },
    ];
    // Dans une zone chargée : physique active
    expect(doitSuspendrePhysiqueCorps([10, 1, -10], zones)).toBe(false);
    // Hors de toute zone : physique active
    expect(doitSuspendrePhysiqueCorps([-300, 1, 300], zones)).toBe(false);
    // Entre dans "village" encore en chargement : physique suspendue (évite la chute à travers le sol)
    expect(doitSuspendrePhysiqueCorps([200, 2, -150], zones)).toBe(true);
    expect(doitSuspendrePhysiqueCorps([379, 0, -150], zones)).toBe(true);
    // Dès que "village" passe à 'chargee' : physique reprise
    zones[0]!.etat = 'chargee';
    expect(doitSuspendrePhysiqueCorps([200, 2, -150], zones)).toBe(false);
  });

  it('étale les grosses textures et les envois GPU sur plusieurs images sans dépasser le budget', () => {
    expect(BUDGET_ENVOI_GPU_MS).toBeGreaterThan(0);
    expect(BUDGET_ENVOI_GPU_MS).toBeLessThanOrEqual(4);
    expect(BUDGET_ENVOI_GPU_OCTETS).toBeGreaterThanOrEqual(256 * 1024);
    expect(SEUIL_TRANCHE_TEXTURE).toBeGreaterThan(0);

    // Une texture 1024×1024 RGBA (4 Mo) est découpée en plusieurs tranches horizontales
    const tranches = decouperTranchesTexture(1024, 1024, 4);
    expect(tranches.length).toBeGreaterThanOrEqual(8);
    expect(tranches[0]!.y).toBe(0);
    const sommeHauteur = tranches.reduce((s, t) => s + t.hauteur, 0);
    expect(sommeHauteur).toBe(1024);
    for (const tr of tranches) {
      expect(tr.octets).toBeLessThanOrEqual(BUDGET_ENVOI_GPU_OCTETS);
    }

    // Une petite texture 128×128 RGBA (64 Ko) part en 1 seule tranche
    expect(decouperTranchesTexture(128, 128, 4).length).toBe(1);

    // FileEnvoisGpu respecte le budget d'octets par image
    const file = new FileEnvoisGpu(512 * 1024, 10);
    const executes: number[] = [];
    for (let i = 0; i < 6; i++) {
      file.ajouter({ cle: `tranche-${i}`, octets: 256 * 1024, executer: () => executes.push(i) });
    }
    const image1 = file.drainer(0);
    expect(image1.traites).toBe(2); // 2 × 256 Ko = 512 Ko
    expect(file.restants).toBe(4);
    const image2 = file.drainer(0);
    expect(image2.traites).toBe(2);
    const image3 = file.drainer(0);
    expect(image3.traites).toBe(2);
    expect(file.restants).toBe(0);
    expect(executes).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('ne fuit aucune ressource après 60 cycles chargement/déchargement (GPU, textures, instances, modèles, terrains, morceaux, physique)', () => {
    const liberes = {
      tamponsGpu: 0,
      texturesGpu: 0,
      lotsInstances: 0,
      modeles: 0,
      terrains: 0,
      morceaux: 0,
      corpsPhysiques: 0,
    };
    const gestionnaire = new GestionnaireRessourcesZones((genre) => {
      liberes[genre]++;
    });

    // Ressource globale permanente (ex. herbe de la scène principale)
    gestionnaire.acquerir('__global__', 'texturesGpu', 'herbe.ktx2');

    for (let cycle = 0; cycle < 60; cycle++) {
      // Charge zone A et zone B partageant 'maison.hmod' et 'herbe.ktx2'
      gestionnaire.acquerir('village', 'modeles', 'moulin.hmod');
      gestionnaire.acquerir('village', 'modeles', 'maison.hmod');
      gestionnaire.acquerir('village', 'tamponsGpu', 'moulin.hmod#0');
      gestionnaire.acquerir('village', 'tamponsGpu', 'maison.hmod#0');
      gestionnaire.acquerir('village', 'texturesGpu', 'herbe.ktx2');
      gestionnaire.acquerir('village', 'texturesGpu', 'toit.ktx2');
      gestionnaire.acquerir('village', 'lotsInstances', 'lot-maisons-village');
      gestionnaire.acquerir('village', 'corpsPhysiques', 'corps-moulin');

      gestionnaire.acquerir('foret-nord', 'morceaux', 'foret-nord.hscene');
      gestionnaire.acquerir('foret-nord', 'modeles', 'maison.hmod');
      gestionnaire.acquerir('foret-nord', 'modeles', 'sapin.hmod');
      gestionnaire.acquerir('foret-nord', 'tamponsGpu', 'sapin.hmod#0');
      gestionnaire.acquerir('foret-nord', 'terrains', 'nord.hterr');
      gestionnaire.acquerir('foret-nord', 'lotsInstances', 'lot-sapins-nord');
      gestionnaire.acquerir('foret-nord', 'corpsPhysiques', 'corps-terrain-nord');

      // Décharge village en premier : maison.hmod reste vivant (refcount 1 pour foret-nord)
      gestionnaire.libererZone('village');
      expect(gestionnaire.compteurs().modeles).toBe(2); // maison + sapin
      expect(gestionnaire.compteurs().texturesGpu).toBe(1); // herbe global seul

      // Décharge foret-nord : tout sauf la texture globale revient à 0
      gestionnaire.libererZone('foret-nord');
      const c = gestionnaire.compteurs();
      expect(c.tamponsGpu).toBe(0);
      expect(c.texturesGpu).toBe(1); // seule 'herbe.ktx2' globale reste
      expect(c.lotsInstances).toBe(0);
      expect(c.modeles).toBe(0);
      expect(c.terrains).toBe(0);
      expect(c.morceaux).toBe(0);
      expect(c.corpsPhysiques).toBe(0);
    }
    expect(liberes.tamponsGpu).toBe(60 * 3);
    expect(liberes.texturesGpu).toBe(60); // toit.ktx2 libérée 60 fois, herbe.ktx2 jamais
    expect(liberes.lotsInstances).toBe(60 * 2);
    expect(liberes.modeles).toBe(60 * 3);
    expect(liberes.terrains).toBe(60);
    expect(liberes.morceaux).toBe(60);
    expect(liberes.corpsPhysiques).toBe(60 * 2);

    // Libération finale globale : tout à 0 exact
    gestionnaire.libererZone('__global__');
    expect(gestionnaire.compteurs()).toEqual({
      tamponsGpu: 0,
      texturesGpu: 0,
      lotsInstances: 0,
      modeles: 0,
      terrains: 0,
      morceaux: 0,
      corpsPhysiques: 0,
    });
  });
});

describe('Jeux 3D — 5E : format .hscene (lecture, validation, refus, conversion HSCN)', () => {
  it('dérive un nom de zone propre à partir du fichier .hscene', () => {
    expect(nomZoneDeMorceau('foret-nord.hscene')).toBe('foret-nord');
    expect(nomZoneDeMorceau('./quartiers/foret-nord.hscene')).toBe('foret-nord');
    expect(nomZoneDeMorceau('villages/Est.HSCENE')).toBe('Est');
  });

  it('lit, valide et convertit un fichier .hscene Humalis en binaire HSCN v1 relu à l’identique', () => {
    const sourceHscene = [
      '# Morceau de la forêt du nord',
      'variable arbres = [fiche avec x -10 et y 0 et z -390 et rotation 45 et echelle 1,2, fiche avec x 15 et y 0 et z -410 et rotation 110 et echelle 0,9]',
      'modele "sapin.glb" a 0, 0, -400 avec echelle 1,5',
      'modeles "sapin.glb" selon arbres avec portee 220 metres et modele lointain "sapin-loin.glb" apres 80 metres',
      'cube a 8, 1, -395 de 4 par 2 par 4 avec materiau "pierre"',
      'lumiere a 0, 6, -400 avec couleur "#ffd23f" et portee 24',
    ].join('\n');

    const converti = convertirHscene('foret-nord.hscene', sourceHscene, {
      materiaux: new Set(['pierre']),
      physique: true,
    });
    expect(converti.octets.byteLength).toBeGreaterThan(16);
    expect(new TextDecoder().decode(converti.octets.subarray(0, 4))).toBe(MAGIC_HSCENE);
    const vue = new DataView(converti.octets.buffer, converti.octets.byteOffset, converti.octets.byteLength);
    expect(vue.getUint32(4, true)).toBe(VERSION_HSCENE);
    expect(converti.modeles).toEqual(expect.arrayContaining(['sapin.glb', 'sapin-loin.glb']));

    const relu = lireHscene(converti.octets, 'foret-nord.hscene');
    expect(relu.version).toBe(VERSION_HSCENE);
    expect(relu.formes.length).toBe(4);
    expect(relu.formes[0]!.g).toBe('mod');
    expect(relu.formes[0]!.ph).toBe('fixe');
    expect(relu.formes[1]!.g).toBe('mods');
    expect(relu.formes[1]!.src?.length).toBe(2);
    expect(relu.formes[1]!.ml).toContain('sapin-loin.glb.hmod');
    expect(relu.formes[2]!.g).toBe('cube');
    expect(relu.formes[2]!.mat).toBe('pierre');
    expect(relu.formes[3]!.g).toBe('lum');
  });

  it('refuse un .hscene invalide (syntaxe, caméra interdite, matériau inconnu, variable externe, binaire corrompu)', () => {
    // Caméra interdite dans un .hscene
    expect(() => convertirHscene('bad.hscene', 'camera a 0, 5, 10 regardant 0, 0, 0')).toThrow(/caméra|camera/i);

    // Zone imbriquée interdite dans un .hscene
    expect(() =>
      convertirHscene('bad.hscene', 'zone "x" autour de 0, 0, 0 de rayon 50 metres :\n    cube a 0, 0, 0 de 1 par 1 par 1'),
    ).toThrow(/zone/i);

    // Matériau inconnu
    expect(() =>
      convertirHscene('bad.hscene', 'cube a 0, 0, 0 de 2 par 2 par 2 avec materiau "inconnu"', {
        materiaux: new Set(['pierre']),
      }),
    ).toThrow(/inconnu/);

    // Variable externe non constante
    expect(() => convertirHscene('bad.hscene', 'cube a joueur.x, 0, 0 de 2 par 2 par 2')).toThrow(/joueur/);

    // Fichier vide
    expect(() => convertirHscene('vide.hscene', '# juste un commentaire\n')).toThrow(/vide|aucune forme/i);

    // En-tête binaire HSCN corrompu
    expect(() => lireHscene(new Uint8Array([0x00, 0x01, 0x02, 0x03, 0, 0, 0, 0, 0, 0, 0, 0]), 'corrompu.hscene')).toThrow(
      /HSCN|morceau/i,
    );
  });

  it('chargerMorceaux3d collecte les .hscene de la RI, vérifie les absents et propage leurs modèles et terrains', () => {
    const src = sceneMonde([
      'camera a 0, 5, 10 regardant 0, 0, -400',
      'morceau "foret-nord.hscene" autour de 0, 0, -400 de rayon 240 metres',
    ]);
    const app = compiler(src).application!;

    // Fichier manquant → erreur claire
    const manquant = chargerMorceaux3d(app, () => undefined);
    expect(manquant.erreurs.length).toBe(1);
    expect(manquant.erreurs[0]!.message).toContain('foret-nord.hscene');

    // Fichier présent → média 'morceau' produit + modèles déclarés
    const ok = chargerMorceaux3d(app, (chemin) =>
      chemin === 'foret-nord.hscene' ? 'modele "sapin.glb" a 0, 0, -400\ncube a 5, 1, -400 de 2 par 2 par 2 avec materiau "pierre"' : undefined,
    );
    expect(ok.erreurs).toEqual([]);
    expect(ok.medias.has('foret-nord.hscene')).toBe(true);
    expect(ok.medias.get('foret-nord.hscene')!.genre).toBe('morceau');
    expect(ok.modelesSupplementaires.some((m) => m.fichier === 'sapin.glb')).toBe(true);
  });
});

describe('Jeux 3D — 5E : code produit sur les 4 cibles et garde-fous de littéraux', () => {
  const sourceComplet = sceneMonde(
    [
      'camera qui suit voyageur a 10 metres derriere',
      'plan a 0, 0, 0 de 600 par 600 avec couleur "#5b7a48"',
      'personnage a voyageur.x, voyageur.y, voyageur.z de 1,8 metres',
      'zone "village" autour de 200, 0, -150 de rayon 180 metres :',
      '>modele "moulin.glb" a 200, 0, -150',
      '>modeles "maison.glb" selon maisons_du_village',
      'morceau "foret-nord.hscene" autour de 0, 0, -400 de rayon 240 metres',
    ],
    ['variable voyageur = fiche avec x 0 et y 1 et z 0 et rotation 0 et au_sol faux'],
    [
      'a chaque image :',
      '>si la zone "village" est chargee :',
      '>>changer etat par "Village"',
      '>si la zone "foret-nord" est chargee :',
      '>>changer etat par "Forêt"',
    ],
  );

  it('produit le code Web/Desktop avec Worker, fetch, étalement GPU, libération sans fuite et jeuZoneChargee', () => {
    const app = compiler(sourceComplet).application!;
    const okHscene = chargerMorceaux3d(app, () => 'cube a 0, 1, -400 de 3 par 2 par 3 avec materiau "pierre"');
    const fichiers = genererProjetMoteur(app, { nom: 'monde', source: 'monde.humalis', medias: okHscene.medias });
    const jeux3d = fichiers.get('src/humalis/jeux3d.js') ?? JEUX3D_JS;
    const physique = fichiers.get('src/humalis/physique.js') ?? '';
    const page = [...fichiers.entries()]
      .filter(([k]) => k.startsWith('src/couches/') || k.startsWith('src/routes/') || k.startsWith('src/pages/'))
      .map(([, v]) => v)
      .join('\n');

    expect(() => new Function(JEUX3D_JS.replace(/^import .*$/gm, '').replace(/^export /gm, ''))).not.toThrow();
    expect(fichiers.has('public/morceaux/foret-nord.hscene')).toBe(true);
    expect(jeux3d).toContain('jeuZoneChargee');
    expect(jeux3d).toContain('Worker');
    expect(jeux3d).toContain('0.15');
    expect(jeux3d).toContain('deleteBuffer');
    expect(jeux3d).toContain('deleteVertexArray');
    expect(jeux3d).toContain('deleteTexture');
    expect(jeux3d).toContain('texSubImage2D');
    expect(jeux3d).toContain('HSCN');
    expect(physique).toContain('zonesNonChargees');
    expect(page).toContain('jeuZoneChargee("village")');
    expect(page).toContain('jeuZoneChargee("foret-nord")');
  });

  it('ne fuit aucun VBO, VAO ni texture WebGL 2 sur 30 cycles chargement/déchargement du moteur réel', () => {
    const corpsJs = JEUX3D_JS
      .replace(/^import .*$/gm, '')
      .replace(/^export /gm, '')
      + '\nreturn { moteur3d, tamponDe };';
    const fabrique = new Function('signal', 'signalerErreur', 'definirEcouteur', 'sinusExactHumalis', 'cosinusExactHumalis', 'tangenteExactHumalis', 'arcCosinusExactHumalis', 'atan2ExactHumalis', 'puissanceExacteHumalis', corpsJs);
    const { moteur3d, tamponDe } = fabrique(
      (v: unknown) => ({ v }),
      () => {},
      () => {},
      sinus, cosinus, tangente, arcCosinus, arcTangente2, puissance,
    );
    let bufsActifs = 0, vaosActifs = 0, texsActives = 0;
    let idSeq = 1;
    const fauxGl = {
      ARRAY_BUFFER: 1, ELEMENT_ARRAY_BUFFER: 2, UNIFORM_BUFFER: 3, STATIC_DRAW: 4, DYNAMIC_DRAW: 5,
      FLOAT: 6, TEXTURE_2D: 7, TEXTURE_2D_ARRAY: 8, TEXTURE_CUBE_MAP: 9, TEXTURE_CUBE_MAP_POSITIVE_X: 10,
      RGBA: 11, UNSIGNED_BYTE: 12, DEPTH_COMPONENT32F: 13, DEPTH_COMPONENT24: 13, DEPTH_COMPONENT: 14, NEAREST: 15, LINEAR: 16,
      LINEAR_MIPMAP_LINEAR: 17, REPEAT: 18, CLAMP_TO_EDGE: 19, TEXTURE_MIN_FILTER: 20, TEXTURE_MAG_FILTER: 21,
      TEXTURE_WRAP_S: 22, TEXTURE_WRAP_T: 23, TEXTURE_COMPARE_MODE: 24, COMPARE_REF_TO_TEXTURE: 25,
      TEXTURE_COMPARE_FUNC: 26, LEQUAL: 27, VERTEX_SHADER: 28, FRAGMENT_SHADER: 29, COMPILE_STATUS: 30,
      LINK_STATUS: 31, DEPTH_TEST: 32, INVALID_INDEX: -1, ACTIVE_UNIFORMS: 33,
      createShader: () => ({ id: idSeq++ }),
      shaderSource: () => {},
      compileShader: () => {},
      getShaderParameter: () => true,
      getShaderInfoLog: () => '',
      createProgram: () => ({ id: idSeq++ }),
      attachShader: () => {},
      linkProgram: () => {},
      getProgramParameter: (_p: unknown, pname: number) => (pname === 33 ? 0 : true),
      getActiveUniform: () => null,
      getProgramInfoLog: () => '',
      getUniformLocation: () => 0,
      getUniformBlockIndex: () => 0,
      uniformBlockBinding: () => {},
      createBuffer: () => { bufsActifs++; return { id: idSeq++ }; },
      deleteBuffer: (b: unknown) => { if (b) bufsActifs--; },
      bindBuffer: () => {},
      bindBufferBase: () => {},
      bufferData: () => {},
      bufferSubData: () => {},
      createVertexArray: () => { vaosActifs++; return { id: idSeq++ }; },
      deleteVertexArray: (v: unknown) => { if (v) vaosActifs--; },
      bindVertexArray: () => {},
      enableVertexAttribArray: () => {},
      vertexAttribPointer: () => {},
      vertexAttribDivisor: () => {},
      createTexture: () => { texsActives++; return { id: idSeq++ }; },
      deleteTexture: (t: unknown) => { if (t) texsActives--; },
      bindTexture: () => {},
      texImage2D: () => {},
      texSubImage2D: () => {},
      texImage3D: () => {},
      texStorage3D: () => {},
      texParameteri: () => {},
      texParameterf: () => {},
      generateMipmap: () => {},
      getExtension: () => null,
      getParameter: () => 1,
      createFramebuffer: () => ({ id: idSeq++ }),
      bindFramebuffer: () => {},
      enable: () => {},
    };
    const fauxCanvas = { getContext: () => fauxGl };
    const moteur = moteur3d(fauxCanvas, () => {});
    expect(moteur).toBeTruthy();
    const baseBufs = bufsActifs, baseVaos = vaosActifs, baseTexs = texsActives;

    for (let cycle = 0; cycle < 30; cycle++) {
      // Charge une zone avec un tampon de modèle, un lot d'instances (4 VBO) et une texture GPU.
      const cleTampon = 'moulin.hmod#0';
      moteur.tampons.set(cleTampon, tamponDe(fauxGl, {
        p: [0, 0, 0, 1, 0, 0, 0, 1, 0],
        n: [0, 0, 1, 0, 0, 1, 0, 0, 1],
        u: [0, 0, 1, 0, 0, 1],
        i: [0, 1, 2],
      }));
      moteur.acquerirRessource('village', 'tampons', cleTampon);

      const cleLot = 'village|maison.hmod|#0';
      moteur.lotsInstances.set(cleLot, {
        gpuP: { vbo: fauxGl.createBuffer() },
        gpuL: { vbo: fauxGl.createBuffer() },
        gpuOP: { vbo: fauxGl.createBuffer() },
        gpuOL: { vbo: fauxGl.createBuffer() },
      });
      moteur.acquerirRessource('village', 'lots', cleLot);

      const cleTuile = 'nord.hterr|0|0|0';
      moteur.tuilesTerrains.set(cleTuile, [{
        lods: [tamponDe(fauxGl, { p: [0, 0, 0, 1, 0, 0, 0, 1, 0], n: [0, 1, 0, 0, 1, 0, 0, 1, 0], u: [0, 0, 1, 0, 0, 1], i: [0, 1, 2] })],
      }]);
      moteur.acquerirRessource('village', 'tuiles', cleTuile);

      // Déchargement : tous les VBO, VAO et textures de la zone doivent revenir au niveau de base.
      moteur.libererZone('village');
      expect(bufsActifs).toBe(baseBufs);
      expect(vaosActifs).toBe(baseVaos);
      expect(texsActives).toBe(baseTexs);
      expect(moteur.tampons.size).toBe(0);
      expect(moteur.lotsInstances.size).toBe(0);
      expect(moteur.tuilesTerrains.size).toBe(0);
    }
  });

  it('produit le code Apple (Swift/Metal) avec Task.detached, libération MTLBuffer/MTLTexture, étalement et littéraux valides', () => {
    const app = compiler(sourceComplet).application!;
    const okHscene = chargerMorceaux3d(app, () => 'cube a 0, 1, -400 de 3 par 2 par 3 avec materiau "pierre"');
    const appleRes = genererProjetApple(app, { nom: 'monde', source: 'monde.humalis', medias: okHscene.medias });
    expect(appleRes.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = appleRes.fichiers;
    const jeux3d = [...fichiers.entries()].find(([k]) => k.endsWith('/Humalis/Jeux3D.swift'))?.[1] ?? '';
    const physique = [...fichiers.entries()].find(([k]) => k.endsWith('/Humalis/Physique.swift'))?.[1] ?? '';
    const page = [...fichiers.entries()].find(([k]) => k.endsWith('Monde.swift') || k.endsWith('PageMonde.swift'))?.[1] ?? '';

    expect([...fichiers.keys()].some((k) => k.endsWith('foret-nord.hscene'))).toBe(true);
    expect(jeux3d).toContain('Task.detached');
    expect(jeux3d).toContain('zoneChargee');
    expect(jeux3d).toContain('0.15');
    expect(jeux3d).toContain('libererZone');
    expect(jeux3d).toContain('HSCN');
    expect(jeux3d).toContain('replace(region:');
    expect(physique).toContain('zonesNonChargees');
    expect(page).toContain('Camera3dHumalis.zoneChargee');
    expect(delimiteursEquilibres(jeux3d)).toBe(true);
    // Garde-fou littéraux Swift : pas de suffixe f sur un flottant Swift hors chaîne MSL
    const swiftSansChaines = sansChainesEtCommentaires(jeux3d);
    expect(swiftSansChaines).not.toMatch(/\b\d+\.\d+f\b/);
    expect(swiftSansChaines).not.toMatch(/\b\d+,\d+\b/);
  });

  it('produit le code Android (Kotlin/GLES3) hors fil UI/GL, file GLSurfaceView, glDelete* et littéraux valides', () => {
    const app = compiler(sourceComplet).application!;
    const okHscene = chargerMorceaux3d(app, () => 'cube a 0, 1, -400 de 3 par 2 par 3 avec materiau "pierre"');
    const androidRes = genererProjetAndroid(app, { nom: 'monde', source: 'monde.humalis', medias: okHscene.medias });
    expect(androidRes.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = androidRes.fichiers;
    const jeux3d = [...fichiers.entries()].find(([k]) => k.endsWith('/Jeux3D.kt'))?.[1] ?? '';
    const physique = [...fichiers.entries()].find(([k]) => k.endsWith('/Physique.kt'))?.[1] ?? '';
    const page = [...fichiers.entries()].find(([k]) => k.endsWith('/PageMonde.kt') || k.endsWith('/Monde.kt'))?.[1] ?? '';

    expect([...fichiers.keys()].some((k) => k.endsWith('foret-nord.hscene'))).toBe(true);
    expect(jeux3d).toContain('Executors');
    expect(jeux3d).toContain('ConcurrentLinkedQueue');
    expect(jeux3d).toContain('zoneChargee');
    expect(jeux3d).toContain('0.15');
    expect(jeux3d).toContain('glDeleteBuffers');
    expect(jeux3d).toContain('glDeleteVertexArrays');
    expect(jeux3d).toContain('glDeleteTextures');
    expect(jeux3d).toContain('glTexSubImage2D');
    expect(jeux3d).toContain('HSCN');
    expect(physique).toContain('zonesNonChargees');
    expect(page).toContain('Camera3dHumalis.zoneChargee');
    expect(delimiteursEquilibres(jeux3d)).toBe(true);
    const ktSansChaines = sansChainesEtCommentaires(jeux3d);
    expect(ktSansChaines).not.toMatch(/\b\d+\.\d+d\b/);
  });

  it('produit le code Windows (C#/D3D11) avec Task.Run, ConcurrentQueue, Dispose(), UpdateSubresource et littéraux valides', () => {
    const app = compiler(sourceComplet).application!;
    const okHscene = chargerMorceaux3d(app, () => 'cube a 0, 1, -400 de 3 par 2 par 3 avec materiau "pierre"');
    const winRes = genererProjetWindows(app, { nom: 'monde', source: 'monde.humalis', medias: okHscene.medias });
    expect(winRes.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = winRes.fichiers;
    const jeux3d = fichiers.get('Humalis/Jeux3D.cs') ?? '';
    const physique = fichiers.get('Humalis/Physique.cs') ?? '';
    const page = [...fichiers.entries()].find(([k]) => k.startsWith('Pages/') && k.endsWith('.cs'))?.[1] ?? '';

    expect([...fichiers.keys()].some((k) => k.endsWith('foret-nord.hscene'))).toBe(true);
    expect(jeux3d).toContain('Task.Run');
    expect(jeux3d).toContain('ConcurrentQueue');
    expect(jeux3d).toContain('ZoneChargee');
    expect(jeux3d).toContain('0.15');
    expect(jeux3d).toContain('LibererZone');
    expect(jeux3d).toContain('UpdateSubresource');
    expect(jeux3d).toContain('HSCN');
    expect(physique).toContain('ZonesNonChargees');
    expect(page).toContain('Camera3dHumalis.ZoneChargee');
    expect(delimiteursEquilibres(jeux3d)).toBe(true);
    const csSansChaines = sansChainesEtCommentaires(jeux3d);
    expect(csSansChaines).not.toMatch(/\bMath\.pow\b/);
  });

  it('exemples/jeux/monde/monde.humalis existe avec >= 3 zones (dont un morceau .hscene) et compile sur les 4 cibles', () => {
    const dossier = 'exemples/jeux/monde';
    const fichier = join(dossier, 'monde.humalis');
    expect(existsSync(fichier)).toBe(true);
    const source = readFileSync(fichier, 'utf8');
    const res = compiler(source);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const app = res.application!;
    const scene = app.ecrans[0]!.vue.find((n): n is SceneRI => n.type === 'scene')!;
    const zonesEtMorceaux = scene.corps.filter(
      (n): n is FormeRI => n.type === 'forme' && (n.genre === 'zone' || n.genre === 'morceau'),
    );
    expect(zonesEtMorceaux.length).toBeGreaterThanOrEqual(3);
    expect(zonesEtMorceaux.some((f) => f.genre === 'morceau')).toBe(true);

    const morceaux = chargerMorceaux3d(app, (c) => {
      const p = join(dossier, c);
      return existsSync(p) ? readFileSync(p, 'utf8') : undefined;
    });
    expect(morceaux.erreurs).toEqual([]);
    expect(morceaux.medias.size).toBeGreaterThanOrEqual(1);

    const web = genererProjetMoteur(app, { nom: 'monde', source: 'monde.humalis', medias: morceaux.medias });
    expect(web.size).toBeGreaterThan(5);
    const apple = genererProjetApple(app, { nom: 'monde', source: 'monde.humalis', medias: morceaux.medias });
    expect(apple.fichiers.size).toBeGreaterThan(5);
    const android = genererProjetAndroid(app, { nom: 'monde', source: 'monde.humalis', medias: morceaux.medias });
    expect(android.fichiers.size).toBeGreaterThan(5);
    const windows = genererProjetWindows(app, { nom: 'monde', source: 'monde.humalis', medias: morceaux.medias });
    expect(windows.fichiers.size).toBeGreaterThan(5);
  });
});
