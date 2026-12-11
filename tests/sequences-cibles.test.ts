import { describe, it, expect } from 'vitest';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { compiler } from '../src/compilateur.js';
import { genererProjetGodot } from '../src/cibles/godot/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { octetsAEcrire } from '../src/cibles/binaire.js';
import { evaluerSequence } from '../src/cibles/commun/sequence-calcul.js';
import { jouerDansGodot3d } from './aide-godot-jeux3d.js';

const GODOT = process.env.HUMALIS_GODOT;

const DEMO_SEQUENCE = [
  'page "demo" :',
  '    variable voiture = fiche avec x 0 et y 0 et z 6 et rotation 0',
  '    variable parcours = [fiche avec x 5 et y 2 et z 10, fiche avec x 10 et y 3 et z 12, fiche avec x 16 et y 4 et z 16]',
  '    titre "Démo Séquence"',
  '    scene 3d "demo" de 960 par 540 avec description "Présentation 3d" :',
  '        ciel avec heure 16,5 et nuages 0,2',
  '        lumiere du soleil venant de 0,7, -0,6, 0,4 avec intensite 3',
  '        lumiere ambiante 0,25',
  '        camera a 18, 4, 22 regardant 0, 2, 0 avec focale 35 millimetres',
  '        plan a 0, 0, 0 de 40 par 40 avec couleur "#5c6670"',
  '        cube a voiture.x, voiture.y, voiture.z de 2 par 1 par 4 avec couleur "#c62828"',
  '    sequence "presentation" de 960 par 540 a 24 images par seconde :',
  '        qualite apercu',
  '        plan "arrivee" de 0 a 4 secondes :',
  '            deplacer camera de 18, 4, 22 vers 6, 2,5, 10 regardant 0, 2, 0 avec courbe douce',
  '            regler focale a 35 millimetres',
  '            animer heure du ciel de 16,5 vers 18,5',
  '            fondu depuis noir pendant 0,8 seconde',
  '        plan "voiture" de 4 a 8 secondes :',
  '            tourner camera autour de voiture a 5 metres et hauteur 1,6 metres de -30 a 45 degres',
  '            animer focale de 35 vers 85 millimetres',
  '            fondu vers noir pendant 1 seconde',
  '        plan "depart" de 8 a 10 secondes :',
  '            deplacer camera sur chemin parcours regardant voiture avec courbe douce',
  '            deplacer voiture de 0, 0, 6 vers 8, 0, 6 avec courbe douce',
  '            tourner voiture de 0, 0, 0 vers 0, 15, 0 degres avec courbe douce',
  '            regler focale a 50 millimetres et ouverture a 2,8',
].join('\n');

const DEMO_EVENEMENT = [
  'page "jeu" :',
  '    titre "Jeu"',
  '    scene 3d "monde" de 800 par 600 avec description "Monde" :',
  '        camera a 0, 2, 10 regardant 0, 0, 0',
  '        cube a 0, 0, 0 de 1 par 1 par 1',
  '    sequence "intro" :',
  '        plan "zoom" de 0 a 2 secondes :',
  '            deplacer camera de 0, 2, 10 vers 0, 2, 4 regardant 0, 0, 0 avec lineaire',
  '            regler focale a 50 millimetres',
  '    quand la page se charge :',
  '        jouer la sequence "intro"',
].join('\n');

describe('Lecteur déterministe de séquence sur Godot, Apple, Android et Windows', () => {
  it('produit humalis_sequence.gd et les lecteurs Apple, Android et Windows avec les fonctions exactes', () => {
    const r = compiler(DEMO_SEQUENCE);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const app = r.application!;
    const opts = { nom: 'demo', source: 'demo.humalis' };

    const godot = genererProjetGodot(app, opts).fichiers;
    expect(godot.has('humalis_sequence.gd')).toBe(true);
    const seqGd = godot.get('humalis_sequence.gd') as string;
    expect(seqGd).toContain('H.sinus_js');
    expect(seqGd).toContain('H.cosinus_js');
    expect(seqGd).toContain('H.arc_tangente_js');
    expect(godot.get('jeu.gd') as string).toContain('configurer_sequences');

    const apple = genererProjetApple(app, opts).fichiers;
    const swiftSeq = [...apple.entries()].find(([k]) => k.endsWith('Sequence3D.swift'))?.[1] as string | undefined;
    expect(swiftSeq).toBeDefined();
    expect(swiftSeq).toContain('sinusExactHumalis');
    expect(swiftSeq).toContain('arcTangenteExactHumalis');

    const android = genererProjetAndroid(app, opts).fichiers;
    const ktSeq = [...android.entries()].find(([k]) => k.endsWith('Sequence3D.kt'))?.[1] as string | undefined;
    expect(ktSeq).toBeDefined();
    expect(ktSeq).toContain('sinusExactHumalis');
    expect(ktSeq).toContain('arcTangenteExactHumalis');

    const windows = genererProjetWindows(app, opts).fichiers;
    const csSeq = [...windows.entries()].find(([k]) => k.endsWith('Sequence3D.cs'))?.[1] as string | undefined;
    expect(csSeq).toBeDefined();
    expect(csSeq).toContain('MathsExactes.Sinus');
    expect(csSeq).toContain('MathsExactes.ArcTangente');

    // Vérifie aussi « jouer la sequence "intro" » sur les quatre cibles.
    const rEv = compiler(DEMO_EVENEMENT);
    expect(rEv.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const optsEv = { nom: 'jeu', source: 'jeu.humalis' };
    expect(genererProjetGodot(rEv.application!, optsEv).fichiers.get('jeu.gd') as string).toContain('jouer_sequence("intro")');
    expect([...genererProjetApple(rEv.application!, optsEv).fichiers.values()].filter((v): v is string => typeof v === 'string').join('\n')).toContain('Sequence3dHumalis.jouer("intro")');
    expect([...genererProjetAndroid(rEv.application!, optsEv).fichiers.values()].filter((v): v is string => typeof v === 'string').join('\n')).toContain('Sequence3dHumalis.jouer("intro")');
    expect([...genererProjetWindows(rEv.application!, optsEv).fichiers.values()].filter((v): v is string => typeof v === 'string').join('\n')).toContain('Sequence3dHumalis.Jouer("intro")');
  });

  it.runIf(GODOT)(
    'calcule dans Godot les mêmes positions de caméra, focales et déplacements d’objets que le moteur Humalis',
    () => {
      const r = compiler(DEMO_SEQUENCE);
      expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      const seq = r.application!.ecrans[0]!.sequences![0]!;
      const etatInit = {
        voiture: { x: 0, y: 0, z: 6, rotation: 0 },
        parcours: [{ x: 5, y: 2, z: 10 }, { x: 10, y: 3, z: 12 }, { x: 16, y: 4, z: 16 }],
      };

      const { fichiers } = genererProjetGodot(r.application!, { nom: 'demo', source: 'demo.humalis' });
      const dossier = mkdtempSync(join(tmpdir(), 'humalis-seq-godot-'));
      try {
        for (const [chemin, contenu] of fichiers) {
          const cible = join(dossier, chemin);
          mkdirSync(dirname(cible), { recursive: true });
          const b = octetsAEcrire(contenu);
          if (b) writeFileSync(cible, b);
          else writeFileSync(cible, contenu as string);
        }
        // 540 pas à 60 Hz → instants 1s (idx 59), 6s (idx 359), 9s (idx 539).
        const images = jouerDansGodot3d(GODOT!, dossier, { images: 540, entrees: [] }) as {
          camera: { m: (string | number)[]; champ: string | number };
          formes: { g: string; m: (string | number)[] }[];
        }[];
        for (const idx of [59, 359, 539]) {
          const attendu = evaluerSequence(seq, (idx + 1) / 60, etatInit);
          const img = images[idx]!;
          expect(Number(img.camera.champ)).toBeCloseTo(attendu.champ!, 4);
          // Dans Godot (Transform3D, float 32 bits), _m() retourne 12 valeurs : 9 de base puis origin (indices 9, 10, 11).
          expect(Number(img.camera.m[9])).toBeCloseTo(attendu.camera!.oeil[0], 4);
          expect(Number(img.camera.m[10])).toBeCloseTo(attendu.camera!.oeil[1], 4);
          expect(Number(img.camera.m[11])).toBeCloseTo(attendu.camera!.oeil[2], 4);
        }
        // À t = 9s (idx 539), le cube ancré sur voiture est déplacé à (4, 0, 6).
        const cubeVoiture = images[539]!.formes.find((f) => f.g === 'cube')!;
        expect(Number(cubeVoiture.m[9])).toBeCloseTo(4, 4);
        expect(Number(cubeVoiture.m[10])).toBeCloseTo(0, 4);
        expect(Number(cubeVoiture.m[11])).toBeCloseTo(6, 4);
      } finally {
        rmSync(dossier, { recursive: true, force: true });
      }
    },
    60000,
  );
});
