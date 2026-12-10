import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProgrammeC } from '../src/cibles/c/projet.js';
import { genererMicrologiciel, verifierPourCarte } from '../src/cibles/carte/projet.js';
import { dossierCacheHumalis, EMPREINTE_SOURCES_OPENCV, VERSION_OPENCV } from '../src/cibles/commun/vision-natif.js';
import { ATTENDUS_REFERENCE, imageBombePng, imageReferenceLignes, imageReferenceQr, imageReferenceTaches } from './helpers/images-reference.js';

const OPENCV_NATIF = join(dossierCacheHumalis(), 'opencv', `natif-${VERSION_OPENCV}`);
const AVEC_OPENCV_NATIF = existsSync(join(OPENCV_NATIF, 'lib', 'libopencv_core.a')) || existsSync(join(OPENCV_NATIF, 'lib', 'libopencv_core.dylib'));

describe('vision S7 — cible C et ROS 2 (enveloppe OpenCV 5.1.0)', () => {
  it('produit les fichiers C, l’enveloppe C++ et le Makefile OpenCV 5.1.0', () => {
    const source = `programme :
    lire les octets du fichier "taches.png" dans brut
    variable g = niveaux de gris de brut
    afficher "{g.largeur}x{g.hauteur}"
    enregistrer g dans "sortie.png"
`;
    const r = compiler(source);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProgrammeC(r.application!, { nom: 'vision', source: 'vision.humalis' });
    expect(fichiers.has('humalis-vision.h')).toBe(true);
    expect(fichiers.has('humalis-vision.cpp')).toBe(true);
    expect(fichiers.has('humalis-vision-c.h')).toBe(true);
    expect(fichiers.has('humalis-vision-c.c')).toBe(true);
    expect(fichiers.get('programme.c')).toContain('#include "humalis-vision-c.h"');
    expect(fichiers.get('Makefile')).toContain('humalis-vision.cpp');
    expect(fichiers.get('Makefile')).toContain('OPENCV_PREFIX');
  });

  it('produit le paquet ROS 2 avec l’enveloppe C et le Dockerfile OpenCV 5.1.0 réduit (core, imgproc, objdetect, imgcodecs)', () => {
    const source = `noeud "chercheur" :
    variable consigne (Twist)

    recevoir vue (Image) sur "/image" :
        variable taches = taches de couleur rouge dans vue
        si taches n'est pas vide :
            variable cible = la plus grande de taches
            changer consigne.angulaire.z par (cible.centre.x - vue.largeur / 2) * -0,005 radians par seconde
        publier consigne sur "/cmd_vel"
`;
    const r = compiler(source);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(verifierPourCarte(r.application!, 'chercheur.humalis', false)).toEqual([]);
    const fichiers = genererMicrologiciel(r.application!, { nom: 'chercheur', source: 'chercheur.humalis', simulee: false });
    expect(fichiers.has('src/humalis-vision.h')).toBe(true);
    expect(fichiers.has('src/humalis-vision.cpp')).toBe(true);
    expect(fichiers.has('src/humalis-vision-c.h')).toBe(true);
    expect(fichiers.has('src/humalis-vision-c.c')).toBe(true);
    expect(fichiers.get('src/programme.c')).toContain('h_vision_depuis_ros(');
    expect(fichiers.get('src/programme.c')).toContain('h_vision_taches(');
    expect(fichiers.get('src/programme.c')).toContain('h_plus_grande_de(');
    const cmake = fichiers.get('CMakeLists.txt')!;
    expect(cmake).toContain(`find_package(OpenCV ${VERSION_OPENCV} REQUIRED COMPONENTS core imgproc objdetect imgcodecs)`);
    expect(cmake).toContain('src/humalis-vision.cpp');
    const dockerfile = fichiers.get('Dockerfile')!;
    expect(dockerfile).toContain('FROM ros:jazzy-ros-base AS opencv');
    expect(dockerfile).toContain(EMPREINTE_SOURCES_OPENCV);
    expect(dockerfile).toContain('-DBUILD_LIST=core,imgproc,objdetect,imgcodecs');
    expect(dockerfile).toContain('COPY --from=opencv /usr/local /usr/local');
  });

  it.skipIf(!AVEC_OPENCV_NATIF)('compile et exécute en C natif avec OpenCV 5.1.0 sur les images de référence et vérifie la sécurité', () => {
    const source = `programme :
    lire les octets du fichier "taches.png" dans brut_taches
    lire les octets du fichier "lignes.png" dans brut_lignes
    lire les octets du fichier "qr.png" dans brut_qr

    variable gris = niveaux de gris de brut_taches
    variable petite = gris redimensionnee a 80 par 60
    variable douce = flou de petite de 5 pixels
    variable contours = bords de douce
    afficher "DIMS:{gris.largeur}x{gris.hauteur}:{petite.largeur}x{petite.hauteur}:{contours.largeur}x{contours.hauteur}"

    variable p = pixel de brut_taches a 110, 25
    afficher "PIXEL:{p.rouge},{p.vert},{p.bleu}"

    variable pg = pixel de gris a 110, 25
    afficher "GRIS:{pg.rouge},{pg.vert},{pg.bleu}"

    variable tr = taches de couleur rouge dans brut_taches
    variable th = taches de couleur "#d03030" a 20 pres dans brut_taches
    variable cible = la plus grande de tr
    afficher "TACHES:{nombre de tr}:{nombre de th}:{cible.surface}:{cible.centre.x}:{cible.centre.y}:{cible.boite.largeur}:{cible.boite.hauteur}"

    variable segs = lignes dans brut_lignes
    afficher "LIGNES:{nombre de segs}"

    variable qrs = codes qr dans brut_qr
    pour chaque q dans qrs :
        afficher "QR:{nombre de qrs}:{q.texte}"

    enregistrer contours dans "sortie.png"
    lire les octets du fichier "sortie.png" dans relue
    variable relue_gris = niveaux de gris de relue
    afficher "RELUE:{relue_gris.largeur}x{relue_gris.hauteur}"

    # Sécurité : bombe PNG 20000x20000 refusée avant décodage
    lire les octets du fichier "bombe.png" dans bombe
    essayer :
        variable x = niveaux de gris de bombe
        afficher "BOMBE:ECHEC"
    si erreur :
        afficher "BOMBE:REFUSE"

    # Sécurité : format non permis refusé avant décodage
    lire les octets du fichier "faux.svg" dans doc_svg
    essayer :
        variable y = niveaux de gris de doc_svg
        afficher "SVG:ECHEC"
    si erreur :
        afficher "SVG:REFUSE"
`;
    const r = compiler(source);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProgrammeC(r.application!, { nom: 'essai_vision', source: 'essai_vision.humalis' });

    const dir = mkdtempSync(join(tmpdir(), 'humalis-vision-c-'));
    try {
      for (const [nom, contenu] of fichiers) {
        const dest = join(dir, nom);
        mkdirSync(join(dest, '..'), { recursive: true });
        writeFileSync(dest, contenu);
      }
      writeFileSync(join(dir, 'taches.png'), imageReferenceTaches());
      writeFileSync(join(dir, 'lignes.png'), imageReferenceLignes());
      writeFileSync(join(dir, 'qr.png'), imageReferenceQr(ATTENDUS_REFERENCE.qrTexte));
      writeFileSync(join(dir, 'bombe.png'), imageBombePng());
      writeFileSync(join(dir, 'faux.svg'), '<svg xmlns="http://www.w3.org/2000/svg"></svg>');

      execFileSync('make', [`OPENCV_PREFIX=${OPENCV_NATIF}`], { cwd: dir, stdio: 'pipe' });
      let sortie = '';
      try {
        sortie = execFileSync('./programme', [], { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
      } catch (err: unknown) {
        const e = err as { stdout?: string; stderr?: string; status?: number };
        throw new Error(`programme a échoué (code ${e.status})\nSTDOUT:\n${e.stdout ?? ''}\nSTDERR:\n${e.stderr ?? ''}`);
      }
      const lignes = sortie.trim().split('\n');

      expect(lignes).toContain('DIMS:160x120:80x60:80x60');
      expect(lignes).toContain(`PIXEL:${ATTENDUS_REFERENCE.taches.pixelBleu.rouge},${ATTENDUS_REFERENCE.taches.pixelBleu.vert},${ATTENDUS_REFERENCE.taches.pixelBleu.bleu}`);
      const grisLine = lignes.find((l) => l.startsWith('GRIS:'))!;
      const [gr, gv, gb] = grisLine.slice(5).split(',').map(Number);
      expect(gr).toBe(gv);
      expect(gv).toBe(gb);
      expect(gr).toBeGreaterThan(50);
      expect(gr).toBeLessThan(120);

      const tacheLine = lignes.find((l) => l.startsWith('TACHES:'))!;
      // Les nombres formatés en français utilisent la virgule et l'espace insécable fine.
      const normaliserNombre = (s: string) => s.replace(/[\u202f\u00a0 ]/g, '').replace(',', '.');
      const partsTache = tacheLine.slice(7).split(':').map(normaliserNombre);
      expect(partsTache).toEqual([
        String(ATTENDUS_REFERENCE.taches.nombreRouge),
        String(ATTENDUS_REFERENCE.taches.nombreRouge),
        String(ATTENDUS_REFERENCE.taches.plusGrandeSurface),
        String(ATTENDUS_REFERENCE.taches.plusGrandeCentreX),
        String(ATTENDUS_REFERENCE.taches.plusGrandeCentreY),
        String(ATTENDUS_REFERENCE.taches.plusGrandeBoiteLargeur),
        String(ATTENDUS_REFERENCE.taches.plusGrandeBoiteHauteur),
      ]);
      const nbLignes = Number(lignes.find((l) => l.startsWith('LIGNES:'))!.slice(7));
      expect(nbLignes).toBeGreaterThanOrEqual(2);
      expect(lignes).toContain(`QR:1:${ATTENDUS_REFERENCE.qrTexte}`);
      expect(lignes).toContain('RELUE:80x60');
      expect(lignes).toContain('BOMBE:REFUSE');
      expect(lignes).toContain('SVG:REFUSE');

      // Vérifie que sortie.png a bien été écrite et est un PNG valide.
      const png = readFileSync(join(dir, 'sortie.png'));
      expect(png.subarray(0, 4).toString('hex')).toBe('89504e47');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 120_000);
});
