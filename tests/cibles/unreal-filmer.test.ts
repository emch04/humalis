import { describe, it, expect } from 'vitest';
import { existsSync, mkdtempSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  DUREE_MAX_DEFAUT_SECONDES,
  MARGE_DISQUE_OCTETS,
  analyserOptionsFilmer,
  argumentsFfmpeg,
  assemblerVideoFfmpeg,
  estimerOctetsImages,
  sonderVideoFfprobe,
  verifierBornesFilmer,
  verifierEspaceDisque,
  lieuxDuRenduFilmer,
  verifierEspaceFilmer,
} from '../../src/cibles/unreal/rendu-video.js';
import { copieDeLaMusique, genererProjetUnreal } from '../../src/cibles/unreal/projet.js';
import { compiler } from '../../src/compilateur.js';
import { trouverFfmpeg } from '../../src/cibles/unreal/outils.js';

// Zone 8, étape U5 : commande `humalis filmer`, bornes de sécurité (§ 10) et assemblage FFmpeg (MP4 / ProRes / images).

describe('U5 — analyse des options de « humalis filmer »', () => {
  it('accepte une commande complète avec format, qualité et bornes', () => {
    const res = analyserOptionsFilmer([
      'villa.humalis',
      '--sequence', 'presentation',
      '--cible', 'unreal',
      '--sortie', 'villa.mp4',
      '--format', 'mp4',
      '--qualite', 'cinema',
      '--duree-max', '600',
      '--delai-max', '900',
    ]);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.options).toMatchObject({
        fichier: 'villa.humalis',
        sequence: 'presentation',
        cible: 'unreal',
        sortie: 'villa.mp4',
        format: 'mp4',
        qualite: 'cinema',
        dureeMax: 600,
        delaiMax: 900,
      });
    }
  });

  it('refuse une cible autre que unreal, un format ou une qualité inconnus, ou un fichier manquant', () => {
    const rCible = analyserOptionsFilmer(['villa.humalis', '--cible', 'web', '--sortie', 'film.mp4']);
    expect(rCible.ok).toBe(false);
    if (!rCible.ok) expect(rCible.message).toContain('--cible unreal');

    const rFmt = analyserOptionsFilmer(['villa.humalis', '--format', 'avi', '--sortie', 'film.avi']);
    expect(rFmt.ok).toBe(false);
    if (!rFmt.ok) expect(rFmt.message).toContain('mp4');

    const rQual = analyserOptionsFilmer(['villa.humalis', '--qualite', 'ultra', '--sortie', 'film.mp4']);
    expect(rQual.ok).toBe(false);
    if (!rQual.ok) expect(rQual.message).toContain('cinema');

    const rVide = analyserOptionsFilmer(['--sortie', 'film.mp4']);
    expect(rVide.ok).toBe(false);
  });
});

describe('U5 — bornes de ressources et sécurité (§ 10)', () => {
  it('refuse une séquence dépassant la durée maximale par défaut (5 min) et accepte avec --duree-max', () => {
    const refus = verifierBornesFilmer({ nom: 'longue', duree: 400, largeur: 1920, hauteur: 1080, cadence: 24 }, { dureeMax: DUREE_MAX_DEFAUT_SECONDES });
    expect(refus.ok).toBe(false);
    if (!refus.ok) expect(refus.message).toContain('--duree-max');

    const ok = verifierBornesFilmer({ nom: 'longue', duree: 400, largeur: 1920, hauteur: 1080, cadence: 24 }, { dureeMax: 600 });
    expect(ok.ok).toBe(true);
  });

  it('refuse un rendu en suite d’images lorsque l’espace disque libre moins la marge de 20 Gio est insuffisant', () => {
    const estimation = estimerOctetsImages(3840, 2160, 240, 'cinema');
    expect(estimation).toBeGreaterThan(100 * 1024 * 1024);

    // Simule 15 Gio disponibles (< 20 Gio de marge) → refus clair
    const refus = verifierEspaceDisque('/tmp', estimation, () => 15 * 1024 ** 3);
    expect(refus.ok).toBe(false);
    if (!refus.ok) expect(refus.message).toContain('espace disque');

    // Simule 100 Gio disponibles → accepté
    const ok = verifierEspaceDisque('/tmp', estimation, () => MARGE_DISQUE_OCTETS + estimation + 10 * 1024 ** 3);
    expect(ok.ok).toBe(true);
  });
});

describe('U9 — attaque de « humalis filmer » : rien d\'écrasé, le bon disque mesuré', () => {
  it('la sortie porte l\'extension de son format : une faute ne peut pas écraser le programme ni un autre fichier', () => {
    const refus = (args: string[], motif: string) => {
      const r = analyserOptionsFilmer(['villa.humalis', ...args]);
      expect(r.ok, args.join(' ')).toBe(false);
      if (!r.ok) expect(r.message).toContain(motif);
    };
    refus(['--sortie', 'villa.humalis'], '.mp4');
    refus(['--sortie', 'notes.txt'], '.mp4');
    refus(['--format', 'prores', '--sortie', 'film.mp4'], '.mov');
    refus(['--format', 'images', '--sortie', 'film.mp4'], 'dossier');
    refus(['--sortie', '-film.mp4'], 'tiret');
    expect(analyserOptionsFilmer(['villa.humalis', '--sortie', 'Film.MP4']).ok).toBe(true);
    expect(analyserOptionsFilmer(['villa.humalis', '--format', 'prores', '--sortie', 'film.mov']).ok).toBe(true);
    expect(analyserOptionsFilmer(['villa.humalis', '--format', 'images', '--sortie', 'images-du-film']).ok).toBe(true);
  });

  it('l\'espace libre se mesure là où vont les images (le projet temporaire), et là où va la vidéo', () => {
    const lieux = lieuxDuRenduFilmer({ format: 'mp4', sortie: '/Volumes/Films/villa.mp4', dossierTemporaire: '/tmp/humalis', octetsImages: 50 * 1024 ** 3 });
    expect(lieux.map((l) => l.dossier)).toEqual(['/tmp/humalis', '/Volumes/Films']);
    // Le disque des images est presque plein, celui de la vidéo est vide : refus, avec le dossier des images.
    const libre = (d: string) => (d === '/tmp/humalis' ? 30 * 1024 ** 3 : 900 * 1024 ** 3);
    const refus = verifierEspaceFilmer(lieux, libre);
    expect(refus.ok).toBe(false);
    if (!refus.ok) expect(refus.message).toContain('/tmp/humalis');
    expect(verifierEspaceFilmer(lieux, () => 900 * 1024 ** 3).ok).toBe(true);
    // Avec --projet, les images vont dans le projet ; en suite d'images, dans la sortie elle-même.
    expect(lieuxDuRenduFilmer({ format: 'mp4', sortie: '/a/v.mp4', projet: '/p', dossierTemporaire: '/tmp', octetsImages: 1 }).map((l) => l.dossier)).toEqual(['/p', '/a']);
    expect(lieuxDuRenduFilmer({ format: 'images', sortie: '/a/images', dossierTemporaire: '/tmp', octetsImages: 1 }).map((l) => l.dossier)).toEqual(['/a/images']);
  });

  it('la musique d\'une séquence se lit dans la copie du projet (confinée à la compilation), jamais à côté', () => {
    const source = `page "p" :\n    titre "Avec"\n    scene 3d "s" de 320 par 180 avec description "d" :\n        camera a 0, 2, 6 regardant 0, 0, 0\n        cube a 0, 0, 0 de 1 par 1 par 1\n    sequence "intro" :\n        musique "sons/theme.wav"\n        plan "p1" de 0 a 1 secondes :\n            deplacer camera de 0, 2, 6 vers 2, 2, 6 regardant 0, 0, 0\n`;
    const r = compiler(source);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const medias = new Map([['sons/theme.wav', { octets: 4, contenu: Buffer.from('RIFF').toString('base64'), genre: 'audio' as const }]]);
    const { fichiers } = genererProjetUnreal(r.application!, { nom: 'avec', source: 'avec.humalis', medias });
    expect(copieDeLaMusique('sons/theme.wav')).toBe('Medias/audio/sons/theme.wav');
    expect(fichiers.has(copieDeLaMusique('sons/theme.wav')!)).toBe(true);
    // Un chemin qui remonte ne sort jamais de Medias/audio (la compilation l'a de toute façon refusé, hors du projet).
    expect(copieDeLaMusique('../dehors.wav')).toBe('Medias/audio/dehors.wav');
  });
});

describe('U5 — arguments FFmpeg et encodage réel (.mp4 H.264 et .mov ProRes)', () => {
  it('construit les arguments FFmpeg sans shell pour mp4 (H.264), prores (.mov) et mixage musique avec fondu', () => {
    const argsMp4 = argumentsFfmpeg({
      dossierImages: '/tmp/rendu/images',
      cadence: 24,
      format: 'mp4',
      qualite: 'cinema',
      sortie: '/tmp/rendu/film.mp4',
      duree: 5,
      musique: { fichier: '/tmp/rendu/theme.wav', volume: 0.7, fondu: 1 },
    });
    expect(argsMp4).toContain('libx264');
    expect(argsMp4).toContain('yuv420p');
    expect(argsMp4).toContain('16');
    expect(argsMp4).toContain('-af');
    expect(argsMp4.join(' ')).toContain('volume=0.7');
    expect(argsMp4.join(' ')).toContain('afade=t=in');
    expect(argsMp4.join(' ')).toContain('afade=t=out');

    const argsProres = argumentsFfmpeg({
      dossierImages: '/tmp/rendu/images',
      cadence: 24,
      format: 'prores',
      qualite: 'cinema',
      sortie: '/tmp/rendu/film.mov',
      duree: 5,
    });
    expect(argsProres).toContain('prores_ks');
    expect(argsProres).toContain('yuv422p10le');
  });

  it('refuse clairement si FFmpeg est introuvable et propose --format images', () => {
    const res = assemblerVideoFfmpeg({
      dossierImages: '/tmp/inexistant',
      cadence: 24,
      format: 'mp4',
      qualite: 'apercu',
      sortie: '/tmp/sortie.mp4',
      duree: 1,
      env: { HUMALIS_FFMPEG: '/chemin/inexistant/ffmpeg-absent', PATH: '' },
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.message).toContain('FFmpeg');
      expect(res.message).toContain('--format images');
    }
  });

  const ffmpeg = trouverFfmpeg();
  it.skipIf(!ffmpeg)('assemble une vraie suite PNG + audio WAV en .mp4 (H.264) et .mov (ProRes), vérifiés par ffprobe', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-ffmpeg-'));
    const images = join(dossier, 'images');
    mkdirSync(images, { recursive: true });
    try {
      // Fabrique 24 images PNG (1 seconde à 24 i/s) et 1 seconde de son sinusoïdal WAV via FFmpeg
      const genImg = spawnSync(ffmpeg!.chemin, [
        '-y', '-f', 'lavfi', '-i', 'testsrc=duration=1:size=320x180:rate=24',
        join(images, 'image_%04d.png'),
      ], { encoding: 'utf8', timeout: 30_000 });
      expect(genImg.status, genImg.stderr).toBe(0);

      const wav = join(dossier, 'theme.wav');
      const genWav = spawnSync(ffmpeg!.chemin, [
        '-y', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', wav,
      ], { encoding: 'utf8', timeout: 30_000 });
      expect(genWav.status, genWav.stderr).toBe(0);

      const mp4 = join(dossier, 'film.mp4');
      const rMp4 = assemblerVideoFfmpeg({
        dossierImages: images,
        cadence: 24,
        format: 'mp4',
        qualite: 'apercu',
        sortie: mp4,
        duree: 1,
        musique: { fichier: wav, volume: 0.7, fondu: 0.2 },
      });
      expect(rMp4.ok, rMp4.ok ? '' : rMp4.message).toBe(true);
      expect(existsSync(mp4)).toBe(true);
      expect(statSync(mp4).size).toBeGreaterThan(1000);

      const sondeMp4 = sonderVideoFfprobe(mp4);
      expect(sondeMp4).toBeDefined();
      expect(sondeMp4!.largeur).toBe(320);
      expect(sondeMp4!.hauteur).toBe(180);
      expect(sondeMp4!.nbImages).toBe(24);
      expect(sondeMp4!.duree).toBeCloseTo(1.0, 1);
      expect(sondeMp4!.aAudio).toBe(true);

      const mov = join(dossier, 'film.mov');
      const rMov = assemblerVideoFfmpeg({
        dossierImages: images,
        cadence: 24,
        format: 'prores',
        qualite: 'cinema',
        sortie: mov,
        duree: 1,
      });
      expect(rMov.ok, rMov.ok ? '' : rMov.message).toBe(true);
      const sondeMov = sonderVideoFfprobe(mov);
      expect(sondeMov).toBeDefined();
      expect(sondeMov!.largeur).toBe(320);
      expect(sondeMov!.hauteur).toBe(180);
      expect(sondeMov!.nbImages).toBe(24);
      expect(sondeMov!.codec).toContain('prores');
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });
});

describe('U5 — refus CLI de « humalis filmer »', () => {
  const cli = new URL('../../dist/cli.js', import.meta.url).pathname;

  it.skipIf(!existsSync(cli))('refuse proprement un fichier sans séquence, une séquence inconnue ou un format invalide', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-filmer-cli-'));
    try {
      const sansSeq = join(dossier, 'sans-seq.humalis');
      writeFileSync(
        sansSeq,
        `page "p" :\n    titre "Sans"\n    scene 3d "s" de 640 par 360 avec description "d" :\n        camera a 0, 2, 6 regardant 0, 0, 0\n        cube a 0, 0, 0 de 1 par 1 par 1\n`,
      );
      const r1 = spawnSync(process.execPath, [cli, 'filmer', sansSeq, '--cible', 'unreal', '--sortie', join(dossier, 'out.mp4')], { encoding: 'utf8' });
      expect(r1.status).toBe(1);
      expect(r1.stderr).toContain('aucune « sequence');

      const avecSeq = join(dossier, 'avec-seq.humalis');
      writeFileSync(
        avecSeq,
        `page "p" :\n    titre "Avec"\n    scene 3d "s" de 320 par 180 avec description "d" :\n        camera a 0, 2, 6 regardant 0, 0, 0\n        cube a 0, 0, 0 de 1 par 1 par 1\n    sequence "intro" de 320 par 180 a 24 images par seconde :\n        qualite apercu\n        plan "p1" de 0 a 1 secondes :\n            deplacer camera de 0, 2, 6 vers 2, 2, 6 regardant 0, 0, 0\n`,
      );
      const r2 = spawnSync(process.execPath, [cli, 'filmer', avecSeq, '--sequence', 'inexistante', '--cible', 'unreal', '--sortie', join(dossier, 'out.mp4')], { encoding: 'utf8' });
      expect(r2.status).toBe(1);
      expect(r2.stderr).toContain('introuvable');
      expect(r2.stderr).toContain('intro');

      // Refus FFmpeg absent si --format mp4
      const r3 = spawnSync(process.execPath, [cli, 'filmer', avecSeq, '--sequence', 'intro', '--cible', 'unreal', '--sortie', join(dossier, 'out.mp4')], {
        encoding: 'utf8',
        env: { ...process.env, HUMALIS_FFMPEG: '/inexistant/ffmpeg-absent', PATH: '' },
      });
      expect(r3.status).toBe(1);
      expect(r3.stderr).toContain('FFmpeg');
      expect(r3.stderr).toContain('--format images');
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });
});
