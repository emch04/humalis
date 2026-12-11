import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProgrammeC } from '../src/cibles/c/projet.js';
import { genererMicrologiciel, verifierPourCarte } from '../src/cibles/carte/projet.js';
import { dossierCacheHumalis, EMPREINTE_SOURCES_OPENCV, VERSION_OPENCV } from '../src/cibles/commun/vision-natif.js';
import {
  ATTENDUS_REFERENCE,
  imageBombePng,
  imageReferenceCouleur,
  imageReferenceLignes,
  imageReferenceMarqueurCentre,
  imageReferenceMarqueurs,
  imageReferenceQr,
  imageReferenceTaches,
  imagesReferenceDamier,
  imagesReferenceMouvement,
  modeleReferenceOnnx,
} from './helpers/images-reference.js';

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
    // Chaque champ de l'image lu par la vision est une variable déclarée du programme.
    const programme = fichiers.get('src/programme.c')!;
    const lus = [...programme.matchAll(/h_vision_depuis_ros\(([^;]*)\)/g)].flatMap((m) => [...m[1]!.matchAll(/&(hc[vt]_\w+)/g)].map((x) => x[1]!));
    expect(lus.length).toBe(5);
    for (const nom of lus) expect(programme).toMatch(new RegExp(`static [^;]*\\b${nom}\\b`));
    // Une image entière et son traitement tiennent dans la zone des événements du nœud.
    expect(programme).toContain(`hc_zone_evenements[${16 * 1024 * 1024}]`);
    const cmake = fichiers.get('CMakeLists.txt')!;
    expect(cmake).toContain(`find_package(OpenCV ${VERSION_OPENCV} REQUIRED COMPONENTS core imgproc objdetect imgcodecs calib video dnn)`);
    expect(cmake).toContain('src/humalis-vision.cpp');
    const dockerfile = fichiers.get('Dockerfile')!;
    expect(dockerfile).toContain('FROM ros:jazzy-ros-base AS opencv');
    expect(dockerfile).toContain(EMPREINTE_SOURCES_OPENCV);
    expect(dockerfile).toContain('-DBUILD_LIST=core,imgproc,objdetect,imgcodecs,calib,video,dnn');
    expect(dockerfile).toContain('-DWITH_PROTOBUF=ON -DBUILD_PROTOBUF=ON');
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

  it.skipIf(!AVEC_OPENCV_NATIF)('exécute en C natif les 4 phrases S8 : marqueurs ArUco/AprilTag, étalonnage + pose 3D, objets ONNX vérifiés et flux optique', () => {
    const source = `programme :
    lire les octets du fichier "marqueurs.png" dans img_tags
    lire les octets du fichier "marqueur_centre.png" dans img_centre
    lire les octets du fichier "damier_0.png" dans d0
    lire les octets du fichier "damier_1.png" dans d1
    lire les octets du fichier "damier_2.png" dans d2
    lire les octets du fichier "damier_3.png" dans d3
    lire les octets du fichier "damier_4.png" dans d4
    lire les octets du fichier "mvt_avant.png" dans mv1
    lire les octets du fichier "mvt_apres.png" dans mv2
    lire les octets du fichier "rouge.png" dans img_rouge
    lire les octets du fichier "bleue.png" dans img_bleue
    lire les octets du fichier "noire.png" dans img_noire

    # 1. Marqueurs ArUco (id 0) + AprilTag 36h11 (id 3) AVANT étalonnage : pas de pose
    variable tags_avant = marqueurs dans img_tags
    afficher "TAGS_NB:{nombre de tags_avant}"
    pour chaque m dans tags_avant :
        variable a_pos = "oui"
        si m.position est rien :
            changer a_pos par "non"
        afficher "TAG:{m.numero}:{nombre de m.coins}:{m.centre.x}:{m.centre.y}:{a_pos}"

    # 2. Étalonnage caméra sur 5 vues d'un damier 9x6 cases de 25 mm + enregistrement/relecture JSON
    variable photos = [d0, d1, d2, d3, d4]
    etalonner la camera avec les images photos et un damier de 9 par 6 cases de 25 millimetres dans etalonnage
    afficher "ETAL:{etalonnage.largeur}x{etalonnage.hauteur}:{etalonnage.fx}:{etalonnage.fy}:{etalonnage.cx}:{etalonnage.cy}:{etalonnage.erreur}"
    variable cam_json = en json de etalonnage
    ecrire cam_json dans le fichier "camera.json"
    lire le fichier "camera.json" dans cam_txt
    variable cam_relue = lire json cam_txt
    afficher "RELU:{cam_relue.largeur}x{cam_relue.hauteur}:{cam_relue.fx}"

    # 3. Marqueur centré APRÈS étalonnage : pose 3D en mètres et orientation en degrés
    variable tags_pose = marqueurs dans img_centre
    pour chaque m dans tags_pose :
        si m.position n'est pas rien :
            afficher "POSE:{m.numero}:{m.position.x}:{m.position.y}:{m.position.z}:{m.orientation.x}:{m.orientation.y}:{m.orientation.z}"

    # 4. Objets par modèle ONNX (cv::dnn) vérifié par empreinte SHA-256
    variable objs_r = objets dans img_rouge avec le modele "modeles/detecteur.onnx"
    pour chaque o dans objs_r :
        afficher "OBJ_R:{o.etiquette}:{o.confiance}:{o.boite.largeur}:{o.boite.hauteur}"
    variable objs_b = objets dans img_bleue avec le modele "modeles/detecteur.onnx"
    pour chaque o dans objs_b :
        afficher "OBJ_B:{o.etiquette}:{o.confiance}"
    variable objs_n = objets dans img_noire avec le modele "modeles/detecteur.onnx"
    afficher "OBJ_N:{nombre de objs_n}"

    # Sécurité ONNX : empreinte fausse refusée
    essayer :
        variable invalide = objets dans img_rouge avec le modele "modeles/faux.onnx"
        afficher "FAUX_ONNX:ACCEPTE:{nombre de invalide}"
    si erreur :
        afficher "FAUX_ONNX:REFUSE"

    # 5. Flux optique moyen (en pixels)
    variable flux = mouvement entre mv1 et mv2
    afficher "MVT:{flux.x}:{flux.y}:{flux.amplitude}:{flux.angle}"
    variable nul = mouvement entre mv1 et mv1
    afficher "MVT0:{nul.x}:{nul.y}:{nul.amplitude}"
`;
    const r = compiler(source);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProgrammeC(r.application!, { nom: 'essai_vision_s8', source: 'essai_vision_s8.humalis' });

    const dir = mkdtempSync(join(tmpdir(), 'humalis-vision-s8-c-'));
    try {
      for (const [nom, contenu] of fichiers) {
        const dest = join(dir, nom);
        mkdirSync(join(dest, '..'), { recursive: true });
        writeFileSync(dest, contenu);
      }
      writeFileSync(join(dir, 'marqueurs.png'), imageReferenceMarqueurs());
      writeFileSync(join(dir, 'marqueur_centre.png'), imageReferenceMarqueurCentre());
      const damiers = imagesReferenceDamier();
      damiers.forEach((buf, i) => writeFileSync(join(dir, `damier_${i}.png`), buf));
      const mvt = imagesReferenceMouvement(6, -4);
      writeFileSync(join(dir, 'mvt_avant.png'), mvt.avant);
      writeFileSync(join(dir, 'mvt_apres.png'), mvt.apres);
      writeFileSync(join(dir, 'rouge.png'), imageReferenceCouleur(235, 25, 25));
      writeFileSync(join(dir, 'bleue.png'), imageReferenceCouleur(25, 40, 235));
      writeFileSync(join(dir, 'noire.png'), imageReferenceCouleur(15, 15, 15));

      const modele = modeleReferenceOnnx();
      mkdirSync(join(dir, 'modeles'), { recursive: true });
      writeFileSync(join(dir, 'modeles', 'detecteur.onnx'), modele.octets);
      const fauxOctets = Buffer.from(modele.octets);
      fauxOctets[fauxOctets.length - 1] ^= 0xff;
      writeFileSync(join(dir, 'modeles', 'faux.onnx'), fauxOctets);
      writeFileSync(
        join(dir, 'humalis.modeles.json'),
        JSON.stringify({
          'modeles/detecteur.onnx': { adresse: 'https://exemple.invalid/detecteur.onnx', sha256: modele.sha256, etiquettes: modele.etiquettes },
          'modeles/faux.onnx': { adresse: 'https://exemple.invalid/faux.onnx', sha256: modele.sha256, etiquettes: modele.etiquettes },
        }, null, 2),
      );

      execFileSync('make', [`OPENCV_PREFIX=${OPENCV_NATIF}`], { cwd: dir, stdio: 'pipe' });
      let sortie = '';
      try {
        sortie = execFileSync('./programme', [], { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
      } catch (err: unknown) {
        const e = err as { stdout?: string; stderr?: string; status?: number };
        throw new Error(`programme S8 a échoué (code ${e.status})\nSTDOUT:\n${e.stdout ?? ''}\nSTDERR:\n${e.stderr ?? ''}`);
      }
      const lignes = sortie.trim().split('\n');
      const num = (s: string) => Number(s.replace(/[\u202f\u00a0 ]/g, '').replace(',', '.'));

      // 1. Marqueurs ArUco id=0 et AprilTag 36h11 id=3
      expect(lignes).toContain('TAGS_NB:2');
      const tag0 = lignes.find((l) => l.startsWith('TAG:0:'))!;
      const tag3 = lignes.find((l) => l.startsWith('TAG:3:'))!;
      expect(tag0).toBeDefined();
      expect(tag3).toBeDefined();
      const p0 = tag0.split(':');
      expect(Number(p0[2])).toBe(4);
      expect(num(p0[3]!)).toBeCloseTo(79.5, 0);
      expect(num(p0[4]!)).toBeCloseTo(119.5, 0);
      expect(p0[5]).toBe('non');
      const p3 = tag3.split(':');
      expect(Number(p3[2])).toBe(4);
      expect(num(p3[3]!)).toBeCloseTo(219.5, 0);
      expect(num(p3[4]!)).toBeCloseTo(119.5, 0);
      expect(p3[5]).toBe('non');

      // 2. Étalonnage caméra + relecture JSON
      const etal = lignes.find((l) => l.startsWith('ETAL:'))!.split(':');
      expect(etal[1]).toBe('320x240');
      expect(num(etal[2]!)).toBeGreaterThan(250);
      expect(num(etal[2]!)).toBeLessThan(350);
      expect(num(etal[3]!)).toBeGreaterThan(250);
      expect(num(etal[3]!)).toBeLessThan(350);
      expect(num(etal[4]!)).toBeGreaterThan(130);
      expect(num(etal[4]!)).toBeLessThan(190);
      expect(num(etal[5]!)).toBeGreaterThan(90);
      expect(num(etal[5]!)).toBeLessThan(150);
      expect(num(etal[6]!)).toBeLessThan(2.0);
      const relu = lignes.find((l) => l.startsWith('RELU:'))!.split(':');
      expect(relu[1]).toBe('320x240');
      expect(num(relu[2]!)).toBeCloseTo(num(etal[2]!), 2);

      // 3. Pose 3D du marqueur centré après étalonnage
      const pose = lignes.find((l) => l.startsWith('POSE:0:'))!.split(':');
      expect(pose).toBeDefined();
      expect(Math.abs(num(pose[2]!))).toBeLessThan(0.03);
      expect(Math.abs(num(pose[3]!))).toBeLessThan(0.03);
      expect(num(pose[4]!)).toBeGreaterThan(0.14);
      expect(num(pose[4]!)).toBeLessThan(0.24);

      // 4. Objets ONNX + sécurité empreinte
      const objR = lignes.find((l) => l.startsWith('OBJ_R:'))!.split(':');
      expect(objR[1]).toBe('cible_rouge');
      expect(num(objR[2]!)).toBeGreaterThan(0.7);
      const objB = lignes.find((l) => l.startsWith('OBJ_B:'))!.split(':');
      expect(objB[1]).toBe('cible_bleue');
      expect(num(objB[2]!)).toBeGreaterThan(0.7);
      expect(lignes).toContain('OBJ_N:0');
      expect(lignes).toContain('FAUX_ONNX:REFUSE');

      // 5. Flux optique moyen
      const mv = lignes.find((l) => l.startsWith('MVT:'))!.split(':');
      expect(num(mv[1]!)).toBeGreaterThan(4.5);
      expect(num(mv[1]!)).toBeLessThan(7.5);
      expect(num(mv[2]!)).toBeGreaterThan(-5.5);
      expect(num(mv[2]!)).toBeLessThan(-2.5);
      expect(num(mv[3]!)).toBeGreaterThan(5.5);
      expect(num(mv[3]!)).toBeLessThan(9.0);
      const mv0 = lignes.find((l) => l.startsWith('MVT0:'))!.split(':');
      expect(Math.abs(num(mv0[3]!))).toBeLessThan(0.05);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 120_000);
});
