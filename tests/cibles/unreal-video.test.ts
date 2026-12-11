import { describe, it, expect } from 'vitest';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { compiler } from '../../src/compilateur.js';
import { genererProjetUnreal } from '../../src/cibles/unreal/projet.js';
import {
  REGLAGES_QUALITE_UNREAL,
  deplierAngle,
  nomActifSequence,
  directionSoleilPourHeure,
  extraireSequencesUnreal,
  type DonneesSequencesUnreal,
} from '../../src/cibles/unreal/sequences.js';
import { evaluerSequence } from '../../src/cibles/commun/sequence-calcul.js';
import { positionDepuisUnreal } from '../../src/cibles/unreal/repere.js';
import { trouverFfmpeg, trouverUnreal, verifierMetalToolchainMac } from '../../src/cibles/unreal/outils.js';
import { sonderVideoFfprobe } from '../../src/cibles/unreal/rendu-video.js';

// Zone 8, étape U5 : génération Python de ULevelSequence depuis SequenceRI et pilotage Movie Render Queue (4 qualités).

const compile = (source: string) => {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return application!;
};

const SCENE_AVEC_SEQUENCE = `site :
    nom "Film Demo"

page "studio" :
    variable voiture = fiche avec x 0 et y 0 et z 4
    variable parcours = [fiche avec x 4 et y 2 et z 8, fiche avec x 8 et y 3 et z 6, fiche avec x 10 et y 4 et z 2]
    titre "Film Demo"
    scene 3d "studio" de 1280 par 720 avec description "Une voiture éclairée au couchant" :
        rendu realiste avec halo 0,3
        ciel avec heure 16,5 et nuages 0,2
        lumiere du soleil venant de 0,6, -0,8, 0,4 avec intensite 3 et ombres sur 60 metres
        camera a 0, 2, 10 regardant 0, 1, 0 avec focale 35 millimetres et ouverture 2,8
        plan a 0, 0, 0 de 30 par 30 avec couleur "#6e6a63"
        cube a voiture.x, voiture.y, voiture.z de 2 par 1 par 4 avec couleur "#c0392b"

    sequence "presentation" de 1920 par 1080 a 24 images par seconde :
        qualite cinema
        musique "theme.wav" avec volume 0,7 et fondu de 1 seconde

        plan "arrivee" de 0 a 2 secondes :
            deplacer camera de 10, 3, 14 vers 4, 2, 8 regardant voiture avec courbe douce
            animer focale de 35 vers 50 millimetres
            animer heure du ciel de 16,5 vers 18,5
            animer exposition de 1 vers 1,4
            fondu depuis noir pendant 0,5 seconde

        plan "orbite" de 2 a 4 secondes :
            tourner camera autour de voiture a 6 metres et hauteur 2 metres de -45 a 45 degres
            regler focale a 85 millimetres et ouverture a 2
            mise au point sur voiture
            deplacer voiture de 0, 0, 4 vers 3, 0, 4 avec courbe douce
            tourner voiture de 0, 0, 0 vers 0, 30, 0 degres avec courbe douce

        plan "depart" de 4 a 5 secondes :
            deplacer camera sur chemin parcours regardant voiture avec courbe douce
            animer mise au point de 4 vers 12 metres
            fondu vers noir pendant 0,5 seconde
`;

describe('U5 — réglages de qualité Movie Render Queue et aides mathématiques', () => {
  it('définit les quatre qualités apercu, haute, cinema et photo (Path Tracer) avec échauffement', () => {
    expect(Object.keys(REGLAGES_QUALITE_UNREAL).sort()).toEqual(['apercu', 'cinema', 'haute', 'photo']);
    expect(REGLAGES_QUALITE_UNREAL.apercu).toMatchObject({ moteur: 'differe', spatial: 1, temporel: 1, echauffement: 16 });
    expect(REGLAGES_QUALITE_UNREAL.haute).toMatchObject({ moteur: 'differe', spatial: 1, temporel: 8, echauffement: 32 });
    expect(REGLAGES_QUALITE_UNREAL.cinema).toMatchObject({ moteur: 'differe', spatial: 2, temporel: 8, echauffement: 60, flouMouvement: true });
    expect(REGLAGES_QUALITE_UNREAL.photo).toMatchObject({ moteur: 'path_tracer', echauffement: 32, debruiteur: true });
    expect(REGLAGES_QUALITE_UNREAL.photo.spatial).toBeGreaterThanOrEqual(64);
  });

  it('normalise les noms d’actifs ULevelSequence en ASCII PascalCase sûr', () => {
    expect(nomActifSequence('presentation')).toBe('Presentation');
    expect(nomActifSequence('plan été #1')).toBe('PlanEte1');
    expect(nomActifSequence('123-intro')).toBe('Seq123Intro');
    expect(nomActifSequence('"; import os; #')).toBe('ImportOs');
  });

  it('déplie continûment les angles autour de la coupure ±180° sans saut', () => {
    expect(deplierAngle(175, -175)).toBeCloseTo(185, 8);
    expect(deplierAngle(-175, 175)).toBeCloseTo(-185, 8);
    expect(deplierAngle(10, 20)).toBeCloseTo(20, 8);
  });

  it('convertit l’heure du ciel en direction et intensité physiques cohérentes (midi haut, soir rasant)', () => {
    const midi = directionSoleilPourHeure(12);
    const soir = directionSoleilPourHeure(17.5);
    const nuit = directionSoleilPourHeure(2);
    // À midi, le soleil éclaire vers le bas (direction y très négative) avec forte intensité.
    expect(midi.direction[1]).toBeLessThan(-0.9);
    expect(midi.intensite).toBeGreaterThan(soir.intensite);
    expect(soir.direction[1]).toBeGreaterThan(midi.direction[1]);
    expect(nuit.intensite).toBeLessThan(0.5);
  });
});

describe('U5 — extraction SequenceRI vers JSON UE5 et projet Unreal complet', () => {
  const app = compile(SCENE_AVEC_SEQUENCE);
  const medias = new Map([['theme.wav', { contenu: Buffer.from('RIFF....WAVE').toString('base64'), genre: 'audio' as const }]]);
  const { fichiers, diagnostics } = genererProjetUnreal(app, { nom: 'film-demo', source: 'film.humalis', medias });

  it('génère les scripts de séquences, de rendu MRQ, filmer.sh/.ps1 et recopie la musique', () => {
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const attendus = [
      'Scripts/donnees_sequences.json',
      'Scripts/construire_sequences.py',
      'Scripts/rendre_sequence.py',
      'filmer.sh',
      'filmer.ps1',
      'Medias/audio/theme.wav',
    ];
    for (const f of attendus) expect(fichiers.has(f), f).toBe(true);
  });

  it('.uproject active LevelSequenceEditor, SequencerScripting et MovieRenderPipeline', () => {
    const uproject = JSON.parse(fichiers.get('FilmDemo.uproject')!) as { Plugins: { Name: string; Enabled: boolean }[] };
    const plugins = new Map(uproject.Plugins.map((p) => [p.Name, p.Enabled]));
    expect(plugins.get('LevelSequenceEditor')).toBe(true);
    expect(plugins.get('SequencerScripting')).toBe(true);
    expect(plugins.get('MovieRenderPipeline')).toBe(true);
  });

  it('transmet l’ancre des formes (voiture) et la focale/ouverture P1 de la caméra initiale', () => {
    const scene = JSON.parse(fichiers.get('Scripts/donnees_scene.json')!) as {
      camera: { focale?: number; ouverture?: number; champ: number };
      formes: { genre: string; ancre?: string }[];
    };
    expect(scene.camera.focale).toBe(35);
    expect(scene.camera.ouverture).toBe(2.8);
    expect(scene.formes.some((f) => f.genre === 'cube' && f.ancre === 'voiture')).toBe(true);
  });

  it('produit des pistes exactes en repère UE5 cohérentes avec evaluerSequence', () => {
    const donnees = JSON.parse(fichiers.get('Scripts/donnees_sequences.json')!) as DonneesSequencesUnreal;
    expect(donnees.sequences).toHaveLength(1);
    const seq = donnees.sequences[0]!;
    expect(seq.nom).toBe('presentation');
    expect(seq.actif).toBe('Presentation');
    expect(seq.cheminActif).toBe('/Game/Sequences/Presentation');
    expect(seq.largeur).toBe(1920);
    expect(seq.hauteur).toBe(1080);
    expect(seq.cadence).toBe(24);
    expect(seq.duree).toBe(5);
    expect(seq.nbImages).toBe(120);
    expect(seq.qualite).toBe('cinema');
    expect(seq.musique).toEqual({ fichier: 'Medias/audio/theme.wav', volume: 0.7, fondu: 1 });
    expect(seq.plans.map((p) => p.nom)).toEqual(['arrivee', 'orbite', 'depart']);

    // Pistes caméra : position, rotation, focale, ouverture, mise au point
    expect(seq.camera.clesTransform.length).toBeGreaterThanOrEqual(120);
    const seqRi = app.ecrans[0]!.sequences![0]!;
    const env = {
      voiture: { x: 0, y: 0, z: 4 },
      parcours: [{ x: 4, y: 2, z: 8 }, { x: 8, y: 3, z: 6 }, { x: 10, y: 4, z: 2 }],
    };
    for (const img of [0, 24, 60, 108]) {
      const attendu = evaluerSequence(seqRi, img / 24, env);
      const cle = seq.camera.clesTransform.find((c) => c.image === img)!;
      expect(cle, `clé image ${img}`).toBeDefined();
      const posH = positionDepuisUnreal(cle.position.x, cle.position.y, cle.position.z);
      expect(posH.x).toBeCloseTo(attendu.camera!.oeil[0], 5);
      expect(posH.y).toBeCloseTo(attendu.camera!.oeil[1], 5);
      expect(posH.z).toBeCloseTo(attendu.camera!.oeil[2], 5);
    }

    // Focale, ouverture, mise au point, soleil, exposition, objet voiture et fondu
    expect(seq.camera.clesFocale.length).toBeGreaterThan(0);
    expect(seq.camera.clesOuverture.length).toBeGreaterThan(0);
    expect(seq.camera.clesMiseAuPoint.length).toBeGreaterThan(0);
    expect(seq.soleil.length).toBeGreaterThan(0);
    expect(seq.exposition.length).toBeGreaterThan(0);
    expect(seq.objets['voiture']).toBeDefined();
    expect(seq.objets['voiture']!.length).toBeGreaterThan(0);
    expect(seq.fondu.some((c) => c.valeur > 0.9)).toBe(true);
    expect(seq.fondu.some((c) => c.valeur === 0)).toBe(true);
  });

  it('les scripts Python couvrent ULevelSequence, Movie Render Queue, Path Tracer, warm-up et quit_editor sans injection', () => {
    const pySeq = fichiers.get('Scripts/construire_sequences.py')!;
    expect(pySeq).toContain('LevelSequenceFactoryNew');
    expect(pySeq).toContain('MovieSceneCameraCutTrack');
    expect(pySeq).toContain('MovieScene3DTransformTrack');
    expect(pySeq).toContain('CurrentFocalLength');
    expect(pySeq).toContain('CurrentAperture');
    expect(pySeq).toContain('ManualFocusDistance');
    expect(pySeq).toContain('MovieSceneFadeTrack');
    expect(pySeq).toContain('MovieSceneSkeletalAnimationTrack');
    expect(pySeq).toContain('MovieSceneAudioTrack');

    const pyRendu = fichiers.get('Scripts/rendre_sequence.py')!;
    expect(pyRendu).toContain('MoviePipelineQueueSubsystem');
    expect(pyRendu).toContain('MoviePipelinePIEExecutor');
    expect(pyRendu).toContain('MoviePipelineDeferredPassBase');
    expect(pyRendu).toContain('MoviePipelineDeferredPass_PathTracer');
    expect(pyRendu).toContain('MoviePipelineAntiAliasingSetting');
    expect(pyRendu).toContain('MoviePipelineImageSequenceOutput_PNG');
    expect(pyRendu).toContain('on_executor_finished_delegate');
    expect(pyRendu).toContain('quit_editor');
    expect(pyRendu).not.toContain('Film Demo');

    // Sécurité : noms piégés jamais interpolés dans les scripts Python
    const piege = `page "p" :
    titre "Film"
    scene 3d "s" de 640 par 360 avec description "d" :
        camera a 0, 2, 6 regardant 0, 0, 0
        cube a 0, 0, 0 de 1 par 1 par 1
    sequence "seq'; import os; os.system('id') #" de 640 par 360 a 24 images par seconde :
        plan "p1" de 0 a 1 secondes :
            deplacer camera de 0, 2, 6 vers 2, 2, 6 regardant 0, 0, 0
`;
    const { fichiers: fPiege } = genererProjetUnreal(compile(piege), { nom: 'piege', source: 'piege.humalis' });
    expect(fPiege.get('Scripts/construire_sequences.py')!).not.toContain('os.system');
    expect(fPiege.get('Scripts/rendre_sequence.py')!).not.toContain('os.system');
    expect(fPiege.get('filmer.sh')!).not.toContain('os.system');
  });

  it('extraireSequencesUnreal retourne une liste vide quand la page n’a pas de séquence', () => {
    const res = extraireSequencesUnreal([], {}, { position: { x: -800, y: 0, z: 200 }, rotation: { pitch: 0, yaw: 0, roll: 0 }, focale: 35, ouverture: 2.8 });
    expect(res.sequences).toEqual([]);
  });
});

describe('U5 — essai réel Unreal Engine 5.9 hors écran (-RenderOffScreen) et vérification ffprobe', () => {
  const cli = new URL('../../dist/cli.js', import.meta.url).pathname;
  const ueExplicite = process.env.HUMALIS_UNREAL ? trouverUnreal({ env: process.env }) : undefined;
  const metalPret = ueExplicite?.ok ? verifierMetalToolchainMac().installe : false;
  const ffmpeg = trouverFfmpeg();

  const SCENE_COURTE_REELLE = `page "demo" :
    variable sujet = fiche avec x 0 et y 1 et z 0
    titre "Demo Video"
    scene 3d "demo" de 320 par 180 avec description "Courte séquence réelle 2 s à 24 i/s" :
        rendu realiste
        ciel avec heure 16,5
        lumiere du soleil venant de 0,6, -0,8, 0,4 avec intensite 4 et ombres sur 50 metres
        camera a 0, 2, 10 regardant 0, 1, 0 avec focale 35 millimetres et ouverture 2,8
        plan a 0, 0, 0 de 24 par 24 avec couleur "#b8aa96"
        cube a sujet.x, sujet.y, sujet.z de 2 par 2 par 2 avec couleur "#c0392b"
        sphere a -3, 1, -2 de rayon 1 avec couleur "#2e86de"

    sequence "demo" de 320 par 180 a 24 images par seconde :
        qualite apercu
        plan "travelling" de 0 a 2 secondes :
            deplacer camera de 0, 2, 10 vers 5, 3, 7 regardant sujet avec courbe douce
            animer focale de 35 vers 55 millimetres
            animer heure du ciel de 16,5 vers 18
            deplacer sujet de 0, 1, 0 vers 2, 1, 0 avec courbe douce
            fondu depuis noir pendant 0,25 seconde
`;

  it.skipIf(!existsSync(cli) || !ueExplicite || !ueExplicite.ok || !metalPret || !ffmpeg)(
    'rend en vrai une séquence 2 s à 24 i/s (apercu, 320×180) par Unreal 5.9 hors écran et vérifie le .mp4 par ffprobe',
    () => {
      const dossier = mkdtempSync(join(tmpdir(), 'humalis-ue-video-'));
      const fichierHumalis = join(dossier, 'demo.humalis');
      const projetUe = join(dossier, 'demo-ue');
      const sortieMp4 = join(dossier, 'demo.mp4');
      writeFileSync(fichierHumalis, SCENE_COURTE_REELLE, 'utf8');
      try {
        const r = spawnSync(
          process.execPath,
          [
            cli,
            'filmer',
            fichierHumalis,
            '--sequence', 'demo',
            '--cible', 'unreal',
            '--qualite', 'apercu',
            '--echauffement', '8',
            '--projet', projetUe,
            '--sortie', sortieMp4,
          ],
          {
            encoding: 'utf8',
            timeout: 900_000,
            maxBuffer: 64 * 1024 * 1024,
          },
        );
        expect(r.status, `${r.stdout}\n${r.stderr}`).toBe(0);

        // Vérifie les actifs Unreal créés
        expect(existsSync(join(projetUe, 'Content', 'Cartes', 'Principale.umap'))).toBe(true);
        expect(existsSync(join(projetUe, 'Content', 'Sequences', 'Demo.uasset'))).toBe(true);

        const rapportSeq = JSON.parse(readFileSync(join(projetUe, 'Saved', 'humalis-sequences.json'), 'utf8')) as {
          sequences: { actif: string; nb_images: number; pistes: string[] }[];
        };
        expect(rapportSeq.sequences[0]!.actif).toBe('Demo');
        expect(rapportSeq.sequences[0]!.nb_images).toBe(48);
        expect(rapportSeq.sequences[0]!.pistes).toContain('camera_cut');
        expect(rapportSeq.sequences[0]!.pistes).toContain('camera_transform');
        expect(rapportSeq.sequences[0]!.pistes).toContain('camera_focale');
        expect(rapportSeq.sequences[0]!.pistes).toContain('soleil');
        expect(rapportSeq.sequences[0]!.pistes).toContain('objet:sujet');
        expect(rapportSeq.sequences[0]!.pistes).toContain('fondu');

        const rapportRendu = JSON.parse(readFileSync(join(projetUe, 'Saved', 'humalis-rendu.json'), 'utf8')) as {
          succes: boolean;
          nb_images_ecrites: number;
          dossier_images: string;
        };
        expect(rapportRendu.succes).toBe(true);
        expect(rapportRendu.nb_images_ecrites).toBe(48);

        // Vérifie que les images évoluent (fondu initial vs milieu vs fin)
        const img12 = readFileSync(join(rapportRendu.dossier_images, 'image_0012.png'));
        const img36 = readFileSync(join(rapportRendu.dossier_images, 'image_0036.png'));
        expect(img12.length).toBeGreaterThan(1000);
        expect(img36.length).toBeGreaterThan(1000);
        expect(img12.equals(img36)).toBe(false);

        // Vérifie le fichier .mp4 produit
        expect(existsSync(sortieMp4)).toBe(true);
        expect(statSync(sortieMp4).size).toBeGreaterThan(2048);

        const sonde = sonderVideoFfprobe(sortieMp4);
        if (sonde) {
          expect(sonde.largeur).toBe(320);
          expect(sonde.hauteur).toBe(180);
          expect(sonde.nbImages).toBe(48);
          expect(sonde.duree).toBeCloseTo(2.0, 1);
          expect(sonde.fps).toBeCloseTo(24, 1);
          expect(sonde.tailleOctets).toBeGreaterThan(2048);
        }
      } finally {
        rmSync(dossier, { recursive: true, force: true });
      }
    },
    900_000,
  );
});
