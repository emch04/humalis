import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compiler } from '../../src/compilateur.js';
import { chaineCpp, commentaireCpp } from '../../src/cibles/unreal/cpp-logique.js';
import { fichierBuildCs, fichierTargetCs } from '../../src/cibles/unreal/cpp-moteur.js';
import { SCRIPT_CONSTRUIRE_JEU_PY } from '../../src/cibles/unreal/jeu-projet.js';
import { genererProjetUnreal } from '../../src/cibles/unreal/projet.js';
import { scriptPublierPs1, scriptPublierSh } from '../../src/cibles/unreal/publier.js';

const COMPILATEUR_CPP = '/Applications/Xcode.app/Contents/Developer/Toolchains/XcodeDefault.xctoolchain/usr/bin/clang++';
const SDKROOT = '/Applications/Xcode.app/Contents/Developer/Platforms/MacOSX.platform/Developer/SDKs/MacOSX.sdk';

describe('revue 4.1.0 — Unreal, constat 5 : échappements C++, INI, PowerShell/sh et confinement Python de jeu', () => {
  it('échappe 0x7f dans chaineCpp et supprime l’antislash final devant espace dans commentaireCpp', () => {
    const lit = chaineCpp('a\x7fb');
    expect(lit).toBe('"a\\177b"');
    expect(lit).not.toContain('\x7f');

    const com = commentaireCpp('fin \\\n');
    expect(com).not.toContain('\\');

    // Vérifie avec Clang (-Wcomment -Werror) qu'aucun épissage de ligne // ne subsiste.
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-r410-ue-com-'));
    try {
      const f = join(dossier, 'test.cpp');
      writeFileSync(f, `// ${com}\nint main() { return 0; }\n`, 'utf8');
      const r = spawnSync(COMPILATEUR_CPP, ['-std=c++20', '-Wcomment', '-Werror', '-fsyntax-only', f], {
        encoding: 'utf8',
        env: { ...process.env, SDKROOT },
      });
      expect(r.status, r.stderr).toBe(0);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });

  it('assainit tous les séparateurs de ligne/contrôle et antislash final dans les .ini et valide le nom de module', () => {
    const src = `site :
    nom "scène [1] été"

page "scène [1] été" :
    titre "Titre"
    scene 3d "s" de 640 par 360 avec description "Desc" :
        plan a 0, 0, 0 de 10 par 10
`;
    const r = compiler(src);
    expect(r.application).toBeDefined();
    r.application!.site!.nom = 'Jeu\u0085[Section]\u2028PIEGE=1\\';
    const s = r.application!.ecrans[0]!.vue.find((n) => n.type === 'scene') as {
      description?: { type: string; parties: { texte: string }[] };
    };
    s.description = { type: 'texte', parties: [{ texte: 'Desc \u2029\x7f\\' }] };
    const { fichiers } = genererProjetUnreal(r.application!, { nom: 'scène [1] été', source: 'jeu.humalis' });
    const gameIni = fichiers.get('Config/DefaultGame.ini')!;
    expect(gameIni).toBeDefined();
    expect(gameIni).not.toMatch(/[\u0000-\u0009\u000b-\u001f\u007f\u0085\u2028\u2029]/);
    for (const ligne of gameIni.split('\n')) {
      expect(ligne.endsWith('\\')).toBe(false);
    }
    expect(gameIni).toContain('ProjectName=Jeu (Section) PIEGE=1');

    expect(() => fichierBuildCs({ module: 'Pirate; rm -rf /', physique: false, vehicules: false, rayonRoues: 0.35, natifs: [], interface: false, sequences: false })).toThrow();
    expect(() => fichierTargetCs('Pirate\n}', false)).toThrow();
    expect(() => scriptPublierSh('Pirate$(id)', true)).toThrow();
    expect(() => scriptPublierPs1('Pirate`id', true)).toThrow();
  });

  it('publier.ps1 ancre HUMALIS_VERSION avec \\z et SCRIPT_CONSTRUIRE_JEU_PY confine dans Medias/ par realpath + os.sep', () => {
    const ps1 = scriptPublierPs1('MonJeu', true);
    expect(ps1).toContain(String.raw`'^[0-9]+(\.[0-9]+){0,3}\z'`);

    // Exécution réelle de SCRIPT_CONSTRUIRE_JEU_PY avec un faux module « unreal ».
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-r410-ue-py-'));
    try {
      const projet = join(dossier, 'projet');
      const dehors = join(dossier, 'dehors.glb');
      writeFileSync(dehors, 'SECRET', 'utf8');
      mkdirSync(join(projet, 'Medias', 'modeles'), { recursive: true });
      mkdirSync(join(projet, 'MediasPirate'), { recursive: true });
      mkdirSync(join(projet, 'Scripts'), { recursive: true });
      writeFileSync(join(projet, 'MediasPirate', 'evil.glb'), 'EVIL', 'utf8');
      writeFileSync(join(projet, 'Medias', 'modeles', 'legitime.glb'), 'OK', 'utf8');
      symlinkSync(dehors, join(projet, 'Medias', 'modeles', 'lien.glb'));

      writeFileSync(
        join(projet, 'Scripts', 'donnees_jeu.json'),
        JSON.stringify({
          modeles: ['MediasPirate/evil.glb', 'Medias/modeles/lien.glb', 'Medias/modeles/legitime.glb'],
          sons: [],
        }),
        'utf8',
      );
      writeFileSync(
        join(dossier, 'unreal.py'),
        `import os
class Paths:
    @staticmethod
    def project_dir(): return ${JSON.stringify(projet)}
    @staticmethod
    def convert_relative_path_to_full(p): return os.path.abspath(p)
class Rotator:
    def __init__(self, **kw): pass
class AssetImportTask:
    def get_editor_property(self, n): return []
class _Tools:
    def import_asset_tasks(self, taches):
        for t in taches:
            print("IMPORTE:" + t.filename)
class AssetToolsHelpers:
    @staticmethod
    def get_asset_tools(): return _Tools()
class EditorAssetLibrary:
    @staticmethod
    def save_directory(*a, **kw): pass
    @staticmethod
    def list_assets(*a, **kw): return []
def load_asset(p): return None
def log(m): print("LOG:" + m)
def log_warning(m): print("WARN:" + m)
`,
        'utf8',
      );
      const runner = join(dossier, 'run.py');
      writeFileSync(runner, SCRIPT_CONSTRUIRE_JEU_PY, 'utf8');
      const py = spawnSync('python3', [runner], {
        encoding: 'utf8',
        env: { ...process.env, PYTHONPATH: dossier },
      });
      expect(py.status, py.stderr).toBe(0);
      expect(py.stdout).not.toMatch(/IMPORTE:.*(evil\.glb|lien\.glb)/);
      expect(py.stdout).toContain('WARN:Humalis : fichier introuvable : MediasPirate/evil.glb');
      expect(py.stdout).toContain('WARN:Humalis : fichier introuvable : Medias/modeles/lien.glb');
      expect(py.stdout).toContain('IMPORTE:' + join(projet, 'Medias', 'modeles', 'legitime.glb').replace(/^\/private/, ''));
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });
});
