import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compiler } from '../../src/compilateur.js';
import { compilerProjet } from '../../src/fichiers.js';
import { genererProjetUnreal, verifierPourUnreal, nomProjetUnreal } from '../../src/cibles/unreal/projet.js';
import { MARQUE_UNREAL, VERSION_UNREAL } from '../../src/cibles/unreal/version.js';
import { trouverUnreal, verifierMetalToolchainMac } from '../../src/cibles/unreal/outils.js';

// Zone 8, étape U1 : squelette de la cible --cible unreal (Unreal Engine 5.9, sans C++).
// Les essais qui lancent UnrealEditor-Cmd ne tournent que lorsque HUMALIS_UNREAL (ou UE 5.9) est explicitement activé
// via HUMALIS_UNREAL afin de ne jamais alourdir la suite sur une machine légère.

const compile = (source: string) => {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return application!;
};

const SCENE_3D_SIMPLE = `page "studio" :
    materiau "metal" avec couleur "#dce2ea" et metal 1 et rugosite 0,15
    materiau "neon" avec couleur "#101010" et lueur 5 de couleur "#3cc8ff"
    titre "Mon Studio"
    scene 3d "studio" de 1280 par 720 avec description "Un cube et une sphère éclairés par le soleil" et fond "#18202c" :
        rendu realiste avec halo 0,4
        camera a 0, 3, 8 regardant 0, 1, 0 avec champ de vision 55 degres
        lumiere du soleil venant de 0,6, -1, -0,5 avec intensite 3 et ombres sur 40 metres
        lumiere a 2, 2,5, 1 avec couleur "#ffd2a0" et portee 10
        lumiere ambiante 0,25
        ciel avec heure 17 et nuages 0,3
        brouillard entre 20 et 150 metres avec couleur "#c9d9e8"
        plan a 0, 0, 0 de 20 par 20 avec couleur "#8a8072"
        cube a -1,5, 1, 0 de 2 par 2 par 2 avec materiau "metal" et rotation 0, 45, 0 degres
        sphere a 2, 1, -1 de rayon 1 avec materiau "neon" sans ombre
`;

const SCENE_2D = `page "jardin" :
    titre "Le jardin"
    scene "jardin" de 640 par 360 avec description "Une scène 2D" :
        rectangle a 0, 0 de 100 par 100 avec couleur "#336699"
`;

const SANS_SCENE = `page "accueil" :
    titre "Bonjour"
    texte "Une application sans scène 3D."
`;

const PROGRAMME = `programme :
    afficher "Bonjour"
`;

describe('cible Unreal (U1) — refus clairs', () => {
  it('refuse une scène 2D et renvoie vers --cible godot ou --cible web', () => {
    const d = verifierPourUnreal(compile(SCENE_2D));
    expect(d).toHaveLength(1);
    expect(d[0]).toMatchObject({ gravite: 'erreur', ligne: 3 });
    expect(d[0]!.message).toContain('--cible godot');
    expect(d[0]!.message).toContain('2d');
  });

  it('refuse une page sans scène et renvoie vers les cibles d’applications', () => {
    const d = verifierPourUnreal(compile(SANS_SCENE));
    expect(d).toHaveLength(1);
    expect(d[0]).toMatchObject({ gravite: 'erreur', ligne: 1 });
    for (const c of ['--cible web', 'apple', 'android', 'windows']) expect(d[0]!.message).toContain(c);
  });

  it('refuse un programme sans scène avec la ligne de son bloc « programme : »', () => {
    const d = verifierPourUnreal(compile(PROGRAMME));
    expect(d).toHaveLength(1);
    expect(d[0]).toMatchObject({ gravite: 'erreur', ligne: 1 });
    expect(d[0]!.message).toContain('--cible programme');
  });

  it('accepte une scène 3D valide', () => {
    expect(verifierPourUnreal(compile(SCENE_3D_SIMPLE))).toEqual([]);
  });
});

describe('cible Unreal (U1) — génération du projet 5.9 complet (sans C++)', () => {
  const { fichiers, diagnostics } = genererProjetUnreal(compile(SCENE_3D_SIMPLE), { nom: 'mon-studio', source: 'studio.humalis' });

  it('normalise proprement le nom du projet Unreal', () => {
    expect(nomProjetUnreal('mon-studio')).toBe('MonStudio');
    expect(nomProjetUnreal('atelier')).toBe('Atelier');
    expect(nomProjetUnreal('123-demo')).toBe('Projet123Demo');
    expect(nomProjetUnreal('éàç test!')).toBe('EacTest');
  });

  it('écrit tous les fichiers attendus (.uproject, Config/*.ini, scripts Python, construire.sh/.ps1, LISEZMOI.md)', () => {
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const attendus = [
      MARQUE_UNREAL,
      '.gitignore',
      'MonStudio.uproject',
      'Config/DefaultEngine.ini',
      'Config/DefaultGame.ini',
      'Config/DefaultEditor.ini',
      'Config/BuildConfiguration.xml',
      'Scripts/donnees_scene.json',
      'Scripts/construire_projet.py',
      'Scripts/capturer_apercu.py',
      'construire.sh',
      'construire.ps1',
      'LISEZMOI.md',
    ];
    for (const f of attendus) expect(fichiers.has(f), f).toBe(true);
  });

  it('.uproject cible Unreal 5.9 sans C++ et active PythonScriptPlugin, EditorScriptingUtilities et Interchange', () => {
    const uproject = JSON.parse(fichiers.get('MonStudio.uproject')!) as {
      FileVersion: number;
      EngineAssociation: string;
      Modules: unknown[];
      Plugins: { Name: string; Enabled: boolean }[];
    };
    expect(uproject.FileVersion).toBe(3);
    expect(uproject.EngineAssociation).toBe(VERSION_UNREAL);
    expect(uproject.Modules).toEqual([]);
    const plugins = new Map(uproject.Plugins.map((p) => [p.Name, p.Enabled]));
    expect(plugins.get('PythonScriptPlugin')).toBe(true);
    expect(plugins.get('EditorScriptingUtilities')).toBe(true);
    expect(plugins.get('Interchange')).toBe(true);
    expect(plugins.get('InterchangeEditor')).toBe(true);
  });

  it('Config/DefaultEngine.ini active Lumen, Nanite, Virtual Shadow Maps, SM6 Metal/DX12/Vulkan et le niveau principal', () => {
    const ini = fichiers.get('Config/DefaultEngine.ini')!;
    expect(ini).toContain('r.DynamicGlobalIlluminationMethod=1');
    expect(ini).toContain('r.ReflectionMethod=1');
    expect(ini).toContain('r.GenerateMeshDistanceFields=True');
    expect(ini).toContain('r.Shadow.Virtual.Enable=1');
    expect(ini).toContain('r.Nanite.ProjectEnabled=True');
    expect(ini).toContain('+TargetedRHIs=SF_METAL_SM6');
    expect(ini).toContain('+D3D12TargetedShaderFormats=PCD3D_SM6');
    expect(ini).toContain('GameDefaultMap=/Game/Cartes/Principale.Principale');
    expect(ini).toContain('EditorStartupMap=/Game/Cartes/Principale.Principale');
  });

  it('Scripts/donnees_scene.json contient la géométrie convertie en repère UE5 (cm, Z-haut, main gauche)', () => {
    const donnees = JSON.parse(fichiers.get('Scripts/donnees_scene.json')!) as {
      scene: { nom: string; largeur: number; hauteur: number; realiste: boolean };
      camera: { position: { x: number; y: number; z: number }; champ: number };
      formes: { genre: string; position: { x: number; y: number; z: number }; echelle: { x: number; y: number; z: number } }[];
      lumieres: { genre: string }[];
    };
    expect(donnees.scene.nom).toBe('studio');
    expect(donnees.scene.largeur).toBe(1280);
    expect(donnees.scene.hauteur).toBe(720);
    expect(donnees.scene.realiste).toBe(true);
    // Caméra (0, 3, 8)_H → (-800, 0, 300)_UE
    expect(donnees.camera.position).toEqual({ x: -800, y: 0, z: 300 });
    expect(donnees.camera.champ).toBe(55);
    expect(donnees.formes.map((f) => f.genre)).toEqual(['plan', 'cube', 'sphere']);
    // Cube à (-1.5, 1, 0)_H → (0, -150, 100)_UE, taille (2, 2, 2)
    expect(donnees.formes[1]!.position).toEqual({ x: 0, y: -150, z: 100 });
    expect(donnees.formes[1]!.echelle).toEqual({ x: 2, y: 2, z: 2 });
    // Sphère de rayon 1 à (2, 1, -1)_H → (100, 200, 100)_UE, échelle (2, 2, 2)
    expect(donnees.formes[2]!.position).toEqual({ x: 100, y: 200, z: 100 });
    expect(donnees.formes[2]!.echelle).toEqual({ x: 2, y: 2, z: 2 });
    expect(donnees.lumieres.map((l) => l.genre)).toEqual(['soleil', 'point', 'ambiante']);
  });

  it('LISEZMOI.md mentionne Unreal Engine 5.9, la licence Epic Games et le réglage 16 Go', () => {
    const lisezmoi = fichiers.get('LISEZMOI.md')!;
    expect(lisezmoi).toContain(`Unreal Engine ${VERSION_UNREAL}`);
    expect(lisezmoi).toContain('Epic Games');
    expect(lisezmoi).toContain('5 %');
    expect(lisezmoi).toContain('1 850');
    expect(lisezmoi).toContain('BuildConfiguration.xml');
    expect(lisezmoi).toContain('construire.sh');
    expect(lisezmoi).toContain('construire.ps1');
  });

  it('sécurité : neutralise toute tentative d’injection dans les noms et n’écrit aucun chemin de machine', () => {
    const piege = `page "test" :
    titre "Mon \\"projet\\" \\n[/Script/Hack]"
    scene 3d "scene'; import os; os.system('id') #" de 800 par 600 avec description "desc\\n[Inject]" :
        camera a 0, 2, 6 regardant 0, 0, 0
        cube a 0, 0, 0 de 1 par 1 par 1
`;
    const { fichiers: fPiege } = genererProjetUnreal(compile(piege), { nom: 'piege', source: 'piege.humalis' });
    // Le script Python ne contient jamais la chaîne utilisateur : il lit Scripts/donnees_scene.json.
    expect(fPiege.get('Scripts/construire_projet.py')!).not.toContain("os.system");
    // Les fichiers INI n'ont aucun saut de ligne injecté par le titre ou la description.
    expect(fPiege.get('Config/DefaultGame.ini')!).not.toContain('[/Script/Hack]');
    expect(fPiege.get('Config/DefaultGame.ini')!).not.toContain('[Inject]');
    // Aucun chemin de machine dans le projet généré.
    expect([...fichiers.values()].join('\n')).not.toMatch(/\/Volumes\/|\/Users\/|C:\\\\Users/);
  });

  it('compile un exemple 3D existant du dépôt (exemples/jeux/atelier/atelier.humalis) avec son .glb', () => {
    const dossierAtelier = new URL('../../exemples/jeux/atelier/', import.meta.url).pathname;
    const chemin = join(dossierAtelier, 'atelier.humalis');
    const r = compilerProjet(chemin, (c) => (existsSync(c) ? readFileSync(c, 'utf8') : undefined));
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers3d = new Map([['atelier.glb', readFileSync(join(dossierAtelier, 'atelier.glb')).toString('base64')]]);
    const { fichiers: fAtelier, diagnostics: dAtelier } = genererProjetUnreal(r.application!, {
      nom: 'atelier',
      source: 'atelier.humalis',
      fichiers3d,
    });
    expect(dAtelier.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(fAtelier.has('Atelier.uproject')).toBe(true);
    expect(fAtelier.has('Medias/modeles/atelier.glb')).toBe(true);
    const donnees = JSON.parse(fAtelier.get('Scripts/donnees_scene.json')!) as { formes: { genre: string; fichier?: string }[] };
    expect(donnees.formes.some((f) => f.genre === 'modele' && f.fichier === 'Medias/modeles/atelier.glb')).toBe(true);
  });
});

describe('cible Unreal (U1) — commande CLI et essai réel hors écran', () => {
  const cli = new URL('../../dist/cli.js', import.meta.url).pathname;
  const racine = mkdtempSync(join(tmpdir(), 'humalis-unreal-'));

  it.skipIf(!existsSync(cli))('humalis compile --cible unreal --sans-importer écrit le projet et refuse les dossiers non vides', () => {
    const dossier = mkdtempSync(join(racine, 'cli-'));
    writeFileSync(join(dossier, 'studio.humalis'), SCENE_3D_SIMPLE);
    const r = spawnSync(process.execPath, [cli, 'compile', 'studio.humalis', '--cible', 'unreal', '--sortie', 'sortie', '--sans-importer'], { cwd: dossier, encoding: 'utf8' });
    expect(r.status, r.stderr).toBe(0);
    expect(r.stderr).toContain('Projet Unreal Engine');
    expect(existsSync(join(dossier, 'sortie', 'Studio.uproject'))).toBe(true);
    expect(existsSync(join(dossier, 'sortie', 'Scripts', 'construire_projet.py'))).toBe(true);
    // Deuxième compilation acceptée grâce à la marque.
    expect(spawnSync(process.execPath, [cli, 'compile', 'studio.humalis', '--cible', 'unreal', '--sortie', 'sortie', '--sans-importer'], { cwd: dossier, encoding: 'utf8' }).status).toBe(0);
    // Refus sur scène 2D
    writeFileSync(join(dossier, 'jeu2d.humalis'), SCENE_2D);
    const r2d = spawnSync(process.execPath, [cli, 'compile', 'jeu2d.humalis', '--cible', 'unreal', '--sortie', 'sortie2d', '--sans-importer'], { cwd: dossier, encoding: 'utf8' });
    expect(r2d.status).toBe(1);
    expect(r2d.stderr).toContain('--cible godot');
    expect(existsSync(join(dossier, 'sortie2d'))).toBe(false);
    // Dossier non vide refusé
    mkdirSync(join(dossier, 'occupe'));
    writeFileSync(join(dossier, 'occupe', 'autre.txt'), 'garde');
    const rocc = spawnSync(process.execPath, [cli, 'compile', 'studio.humalis', '--cible', 'unreal', '--sortie', 'occupe', '--sans-importer'], { cwd: dossier, encoding: 'utf8' });
    expect(rocc.status).toBe(1);
    expect(readdirSync(join(dossier, 'occupe'))).toEqual(['autre.txt']);
    rmSync(dossier, { recursive: true, force: true });
  });

  // Essais réels avec Unreal Engine 5.9+ (lancés uniquement si HUMALIS_UNREAL est défini dans l'environnement).
  const ueExplicite = process.env.HUMALIS_UNREAL ? trouverUnreal({ env: process.env }) : undefined;
  const metalPret = ueExplicite?.ok ? verifierMetalToolchainMac().installe : false;

  it.skipIf(!existsSync(cli) || !ueExplicite || !ueExplicite.ok)('compile exemples/jeux/atelier et l’importe dans UE 5.9 sans fenêtre', () => {
    const dossier = mkdtempSync(join(racine, 'ue-reel-'));
    const sortie = join(dossier, 'atelier-ue');
    const atelier = new URL('../../exemples/jeux/atelier/atelier.humalis', import.meta.url).pathname;
    try {
      const comp = spawnSync(process.execPath, [cli, 'compile', atelier, '--cible', 'unreal', '--sortie', sortie], {
        encoding: 'utf8',
        timeout: 600_000,
        maxBuffer: 64 * 1024 * 1024,
      });
      expect(comp.status, `${comp.stdout}\n${comp.stderr}`).toBe(0);
      expect(existsSync(join(sortie, 'Content', 'Cartes', 'Principale.umap'))).toBe(true);
      const rapportPath = join(sortie, 'Saved', 'humalis-import.json');
      expect(existsSync(rapportPath)).toBe(true);
      const rapport = JSON.parse(readFileSync(rapportPath, 'utf8')) as { acteurs: number; modeles_importes: Record<string, number> };
      expect(rapport.acteurs).toBeGreaterThanOrEqual(20);
      expect(rapport.modeles_importes['Medias/modeles/atelier.glb']).toBeGreaterThan(0);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 900_000);

  it.skipIf(!existsSync(cli) || !ueExplicite || !ueExplicite.ok || !metalPret)('rend une image PNG hors écran (-RenderOffScreen) dans UE 5.9', () => {
    const dossier = mkdtempSync(join(racine, 'ue-rendu-'));
    const sortie = join(dossier, 'atelier-ue');
    const atelier = new URL('../../exemples/jeux/atelier/atelier.humalis', import.meta.url).pathname;
    try {
      const comp = spawnSync(process.execPath, [cli, 'compile', atelier, '--cible', 'unreal', '--sortie', sortie], {
        encoding: 'utf8',
        timeout: 600_000,
        maxBuffer: 64 * 1024 * 1024,
      });
      expect(comp.status, `${comp.stdout}\n${comp.stderr}`).toBe(0);
      const uproject = join(sortie, 'Atelier.uproject');
      const scriptCapture = join(sortie, 'Scripts', 'capturer_apercu.py');
      const imageSortie = join(sortie, 'Rendus', 'apercu.png');
      const rendu = spawnSync(
        (ueExplicite as { ok: true; editeurCmd: string }).editeurCmd,
        [uproject, '-Unattended', '-NoSplash', '-RenderOffScreen', `-ExecutePythonScript=${scriptCapture}`],
        {
          encoding: 'utf8',
          timeout: 600_000,
          maxBuffer: 64 * 1024 * 1024,
          env: { ...process.env, HUMALIS_CAPTURE_SORTIE: imageSortie },
        },
      );
      expect(rendu.status, `${rendu.stdout}\n${rendu.stderr}`).toBe(0);
      expect(existsSync(imageSortie)).toBe(true);
      expect(statSync(imageSortie).size).toBeGreaterThan(2048);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 900_000);
});
