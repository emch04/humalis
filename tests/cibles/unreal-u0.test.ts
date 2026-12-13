import { describe, it, expect } from 'vitest';
import {
  positionVersUnreal,
  positionDepuisUnreal,
  vecteurVersUnreal,
  directionVersUnreal,
  echelleBoiteVersUnreal,
  echellePlanVersUnreal,
  echelleSphereVersUnreal,
  matriceRotationHumalis,
  matriceVersUnreal,
  rotateurVersMatriceUnreal,
  rotationVersUnreal,
  rotateurRegardVersUnreal,
  rotateurDirectionVersUnreal,
  couleurVersLineaire,
  type Matrice3,
} from '../../src/cibles/unreal/repere.js';
import {
  trouverUnreal,
  actionsParallelesUnreal,
  configurationPeuDeMemoire,
  cheminBuildConfiguration,
} from '../../src/cibles/unreal/outils.js';
import { VERSION_UNREAL, VERSION_UNREAL_MAJEURE, VERSION_UNREAL_MINEURE } from '../../src/cibles/unreal/version.js';

// Fondations Unreal Engine 5.9 — conversions de repère (mètres Y-haut main droite → centimètres
// Z-haut main gauche), rotations par matrice/quaternion vérifiées sur 100 orientations, couleurs sRGB → FLinearColor,
// détection d'Unreal Engine 5.9+ et réglage de construction 16 Go.

function procheMatrice(a: Matrice3, b: Matrice3, tol = 1e-9): void {
  for (let c = 0; c < 3; c++) {
    for (let r = 0; r < 3; r++) {
      expect(Math.abs(a[c]![r]! - b[c]![r]!), `col=${c}, row=${r} (${a[c]![r]} vs ${b[c]![r]})`).toBeLessThan(tol);
    }
  }
}

/** Générateur pseudo-aléatoire déterministe (LCG) pour tester 100 orientations reproductibles. */
function alea(graine: number): () => number {
  let etat = graine >>> 0;
  return () => {
    etat = (1664525 * etat + 1013904223) >>> 0;
    return etat / 0x1_0000_0000;
  };
}

describe('cible Unreal — version et détection des outils', () => {
  it('exige Unreal Engine 5.9 au minimum', () => {
    expect(VERSION_UNREAL).toBe('5.9');
    expect(VERSION_UNREAL_MAJEURE).toBe(5);
    expect(VERSION_UNREAL_MINEURE).toBe(9);
  });

  it('trouve Unreal Engine via HUMALIS_UNREAL pointant sur le dossier racine', () => {
    const fichiers = new Set([
      '/opt/epic/UE_5.9/Engine/Binaries/Mac/UnrealEditor-Cmd',
      '/opt/epic/UE_5.9/Engine/Build/BatchFiles/RunUAT.sh',
      '/opt/epic/UE_5.9/Engine/Build/Build.version',
    ]);
    const res = trouverUnreal({
      env: { HUMALIS_UNREAL: '/opt/epic/UE_5.9' },
      plateforme: 'darwin',
      existe: (p) => fichiers.has(p),
      lire: (p) => (p.endsWith('Build.version') ? JSON.stringify({ MajorVersion: 5, MinorVersion: 9, PatchVersion: 0 }) : undefined),
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.version).toBe('5.9.0');
      expect(res.editeurCmd).toBe('/opt/epic/UE_5.9/Engine/Binaries/Mac/UnrealEditor-Cmd');
      expect(res.runUat).toBe('/opt/epic/UE_5.9/Engine/Build/BatchFiles/RunUAT.sh');
      expect(res.racine).toBe('/opt/epic/UE_5.9');
    }
  });

  it('trouve Unreal Engine via HUMALIS_UNREAL pointant directement sur UnrealEditor-Cmd', () => {
    const fichiers = new Set([
      '/opt/epic/UE_5.9/Engine/Binaries/Mac/UnrealEditor-Cmd',
      '/opt/epic/UE_5.9/Engine/Build/BatchFiles/RunUAT.sh',
      '/opt/epic/UE_5.9/Engine/Build/Build.version',
    ]);
    const res = trouverUnreal({
      env: { HUMALIS_UNREAL: '/opt/epic/UE_5.9/Engine/Binaries/Mac/UnrealEditor-Cmd' },
      plateforme: 'darwin',
      existe: (p) => fichiers.has(p),
      lire: (p) => (p.endsWith('Build.version') ? JSON.stringify({ MajorVersion: 5, MinorVersion: 9, PatchVersion: 1 }) : undefined),
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.version).toBe('5.9.1');
      expect(res.editeurCmd).toBe('/opt/epic/UE_5.9/Engine/Binaries/Mac/UnrealEditor-Cmd');
    }
  });

  it('trouve Unreal Engine dans le dossier partagé standard sur macOS sans variable d’environnement', () => {
    const fichiers = new Set([
      '/home-racine/Shared/Epic Games/UE_5.9/Engine/Binaries/Mac/UnrealEditor-Cmd',
      '/home-racine/Shared/Epic Games/UE_5.9/Engine/Build/BatchFiles/RunUAT.sh',
      '/home-racine/Shared/Epic Games/UE_5.9/Engine/Build/Build.version',
    ]);
    const res = trouverUnreal({
      env: {},
      plateforme: 'darwin',
      dossierPersonnel: '/home-racine/compte',
      existe: (p) => fichiers.has(p),
      lire: (p) => (p.endsWith('Build.version') ? JSON.stringify({ MajorVersion: 5, MinorVersion: 9, PatchVersion: 0 }) : undefined),
    });
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.version).toBe('5.9.0');
  });

  it('refuse clairement un HUMALIS_UNREAL invalide', () => {
    const res = trouverUnreal({
      env: { HUMALIS_UNREAL: '/chemin/inexistant/UE' },
      plateforme: 'darwin',
      existe: () => false,
      lire: () => undefined,
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.raison).toBe('variable-invalide');
      expect(res.message).toContain('HUMALIS_UNREAL');
    }
  });

  it('refuse clairement une version d’Unreal trop ancienne (< 5.9)', () => {
    const fichiers = new Set([
      '/opt/epic/UE_5.7/Engine/Binaries/Mac/UnrealEditor-Cmd',
      '/opt/epic/UE_5.7/Engine/Build/Build.version',
    ]);
    const res = trouverUnreal({
      env: { HUMALIS_UNREAL: '/opt/epic/UE_5.7' },
      plateforme: 'darwin',
      existe: (p) => fichiers.has(p),
      lire: () => JSON.stringify({ MajorVersion: 5, MinorVersion: 7, PatchVersion: 2 }),
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.raison).toBe('trop-ancien');
      expect(res.version).toBe('5.7.2');
      expect(res.message).toContain('5.9');
    }
  });

  it('refuse clairement quand Unreal Engine est absent', () => {
    const res = trouverUnreal({
      env: {},
      plateforme: 'darwin',
      dossierPersonnel: '/home-racine/compte',
      existe: () => false,
      lire: () => undefined,
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.raison).toBe('absent');
      expect(res.message).toContain('HUMALIS_UNREAL');
      expect(res.message).toContain('--sans-importer');
    }
  });

  it('produit un BuildConfiguration.xml pour un ordinateur qui a peu de mémoire', () => {
    const xml = configurationPeuDeMemoire(2);
    expect(xml).toContain('https://www.unrealengine.com/BuildConfiguration');
    expect(xml).toContain('<MaxParallelActions>2</MaxParallelActions>');
    expect(xml).toContain('<MaxProcessorCount>2</MaxProcessorCount>');
    expect(cheminBuildConfiguration('darwin', '/home-racine/compte')).toBe('/home-racine/compte/.config/Unreal Engine/UnrealBuildTool/BuildConfiguration.xml');
  });

  it('compile plus de fichiers à la fois sur un ordinateur qui a plus de mémoire, sans dépasser ses cœurs', () => {
    const go = 1024 ** 3;
    expect([8, 16, 32, 64, 128].map((m) => actionsParallelesUnreal(m * go, 24))).toEqual([1, 2, 4, 8, 16]);
    expect(actionsParallelesUnreal(128 * go, 8)).toBe(8);
    expect(actionsParallelesUnreal(4 * go, 4)).toBe(1);
  });
});

describe('cible Unreal — conversion de repère (mètres Y-haut → cm Z-haut)', () => {
  it('convertit les positions en centimètres (X_UE = -Z_H, Y_UE = X_H, Z_UE = Y_H) et s’inverse exactement', () => {
    expect(positionVersUnreal(0, 0, 0)).toEqual({ x: 0, y: 0, z: 0 });
    expect(positionVersUnreal(0, 2, 8)).toEqual({ x: -800, y: 0, z: 200 });
    expect(positionVersUnreal(3, 1.5, -4)).toEqual({ x: 400, y: 300, z: 150 });
    const p = positionVersUnreal(-2.7, 2.2, -2.9);
    expect(p.x).toBeCloseTo(290, 10);
    expect(p.y).toBeCloseTo(-270, 10);
    expect(p.z).toBeCloseTo(220, 10);

    const aller = positionVersUnreal(1.25, -3.5, 7.75);
    const retour = positionDepuisUnreal(aller.x, aller.y, aller.z);
    expect(retour.x).toBeCloseTo(1.25, 10);
    expect(retour.y).toBeCloseTo(-3.5, 10);
    expect(retour.z).toBeCloseTo(7.75, 10);
  });

  it('convertit les vecteurs unitaires et les échelles des primitives UE (/Engine/BasicShapes)', () => {
    // Avant en Humalis = -Z → +X en UE ; droite = +X → +Y en UE ; haut = +Y → +Z en UE.
    expect(vecteurVersUnreal(0, 0, -1)).toEqual({ x: 1, y: 0, z: 0 });
    expect(vecteurVersUnreal(1, 0, 0)).toEqual({ x: 0, y: 1, z: 0 });
    expect(vecteurVersUnreal(0, 1, 0)).toEqual({ x: 0, y: 0, z: 1 });

    const dir = directionVersUnreal(3, 0, -4);
    expect(dir.x).toBeCloseTo(0.8, 10);
    expect(dir.y).toBeCloseTo(0.6, 10);
    expect(dir.z).toBeCloseTo(0, 10);

    // Cube L=2 (X_H), H=3 (Y_H), P=4 (Z_H) → échelle UE (P, L, H) = (4, 2, 3) sur Cube 100 cm.
    expect(echelleBoiteVersUnreal(2, 3, 4)).toEqual({ x: 4, y: 2, z: 3 });
    // Plan L=10 (X_H), P=6 (Z_H) → échelle UE (P, L, 1) = (6, 10, 1) sur Plane 100 cm.
    expect(echellePlanVersUnreal(10, 6)).toEqual({ x: 6, y: 10, z: 1 });
    // Sphère de rayon 1,2 m → diamètre 2,4 m → échelle 2,4 sur Sphere de diamètre 100 cm.
    expect(echelleSphereVersUnreal(1.2)).toEqual({ x: 2.4, y: 2.4, z: 2.4 });
  });

  it('convertit les rotations élémentaires autour de chaque axe (X, Y, Z)', () => {
    expect(rotationVersUnreal(0, 0, 0)).toEqual({ pitch: 0, yaw: 0, roll: 0 });

    // +90° autour de Y_H (main droite) tourne -Z vers -X (gauche) → Yaw = -90° en UE.
    const rY = rotationVersUnreal(0, 90, 0);
    expect(rY.pitch).toBeCloseTo(0, 8);
    expect(rY.yaw).toBeCloseTo(-90, 8);
    expect(rY.roll).toBeCloseTo(0, 8);

    // +90° autour de X_H (main droite) tourne -Z vers +Y (nez levé) → Pitch = +90° en UE.
    const rX = rotationVersUnreal(90, 0, 0);
    expect(rX.pitch).toBeCloseTo(90, 8);
    procheMatrice(rotateurVersMatriceUnreal(rX), matriceVersUnreal(matriceRotationHumalis(90, 0, 0)));

    // +90° autour de Z_H (main droite) penche le haut vers -X (gauche) → Roll = -90° en UE.
    const rZ = rotationVersUnreal(0, 0, 90);
    expect(rZ.pitch).toBeCloseTo(0, 8);
    expect(rZ.yaw).toBeCloseTo(0, 8);
    expect(rZ.roll).toBeCloseTo(-90, 8);
  });

  it('préserve exactement la matrice de rotation sur 100 orientations aléatoires et aux pôles (gimbal lock)', () => {
    const suivants = alea(20261211);
    const cas: [number, number, number][] = [
      [90, 0, 0],
      [-90, 0, 0],
      [90, 45, 30],
      [-90, -120, 60],
      [180, 0, 0],
      [0, 180, 0],
      [0, 0, 180],
      [45, -135, 25],
    ];
    for (let i = 0; i < 100; i++) {
      cas.push([
        suivants() * 360 - 180,
        suivants() * 360 - 180,
        suivants() * 360 - 180,
      ]);
    }
    for (const [rx, ry, rz] of cas) {
      const attendu = matriceVersUnreal(matriceRotationHumalis(rx, ry, rz));
      const rot = rotationVersUnreal(rx, ry, rz);
      const obtenu = rotateurVersMatriceUnreal(rot);
      procheMatrice(obtenu, attendu, 1e-8);
    }
  });

  it('oriente une caméra ou une lumière directionnelle exactement vers sa cible sans roulis', () => {
    // Caméra à (0, 2, 8) regardant (0, 0, 0) : regarde vers +X_UE et un peu vers le bas (-Z_UE).
    const cam = rotateurRegardVersUnreal([0, 2, 8], [0, 0, 0]);
    expect(cam.roll).toBe(0);
    expect(cam.yaw).toBeCloseTo(0, 8);
    expect(cam.pitch).toBeLessThan(0);
    const mCam = rotateurVersMatriceUnreal(cam);
    const attenduCam = directionVersUnreal(0, -2, -8);
    expect(mCam[0]![0]).toBeCloseTo(attenduCam.x, 8);
    expect(mCam[0]![1]).toBeCloseTo(attenduCam.y, 8);
    expect(mCam[0]![2]).toBeCloseTo(attenduCam.z, 8);

    // Direction quelconque (ex. soleil venant de 0,7, -0,55, 0,45).
    const sol = rotateurDirectionVersUnreal([0.7, -0.55, 0.45]);
    expect(sol.roll).toBe(0);
    const mSol = rotateurVersMatriceUnreal(sol);
    const attenduSol = directionVersUnreal(0.7, -0.55, 0.45);
    expect(mSol[0]![0]).toBeCloseTo(attenduSol.x, 8);
    expect(mSol[0]![1]).toBeCloseTo(attenduSol.y, 8);
    expect(mSol[0]![2]).toBeCloseTo(attenduSol.z, 8);
  });

  it('convertit les couleurs sRGB (#rgb et #rrggbb) en FLinearColor exacte', () => {
    expect(couleurVersLineaire('#000000')).toEqual({ r: 0, g: 0, b: 0, a: 1 });
    expect(couleurVersLineaire('#ffffff')).toEqual({ r: 1, g: 1, b: 1, a: 1 });
    expect(couleurVersLineaire('#fff')).toEqual({ r: 1, g: 1, b: 1, a: 1 });

    // #808080 (128/255 ≈ 0.50196) en sRGB linéaire exact ≈ 0.2158605
    const gris = couleurVersLineaire('#808080');
    expect(gris.r).toBeCloseTo(0.2158605, 5);
    expect(gris.g).toBeCloseTo(0.2158605, 5);
    expect(gris.b).toBeCloseTo(0.2158605, 5);
    expect(gris.a).toBe(1);

    // Valeur basse (<= 0.04045) : pente linéaire / 12.92.
    const bas = couleurVersLineaire('#0a0a0a');
    expect(bas.r).toBeCloseTo((10 / 255) / 12.92, 7);
  });
});
