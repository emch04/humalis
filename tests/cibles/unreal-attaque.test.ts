import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compiler } from '../../src/compilateur.js';
import { genererProjetUnreal } from '../../src/cibles/unreal/projet.js';
import { BINAIRE } from '../../src/cibles/binaire.js';
import { commentaireCpp } from '../../src/cibles/unreal/cpp-logique.js';
import { SCRIPT_CONSTRUIRE_PROJET_PY } from '../../src/cibles/unreal/scripts-python.js';
import { SCRIPT_CONSTRUIRE_JEU_PY } from '../../src/cibles/unreal/jeu-projet.js';
import { poserSautsDeLigne, REPERE_SAUT } from '../aide-noms-pieges.js';

// La revue d'attaque. Un programme dont chaque nom et chaque texte est piégé (guillemets
// de Python, triples guillemets, retours à la ligne, sections d'ini, commandes du shell, antislashs) : chaque fichier du
// projet Unreal produit doit rester sain — le Python d'éditeur se lit sans qu'aucun nom piégé n'y devienne du code, les
// .ini n'y gagnent ni section ni clé, les scripts du shell n'exécutent rien, le C++ n'y voit le piège que dans ses
// chaînes.

const PIEGE = String.raw`x\"'''\"\"\";PIEGE();#{saut de ligne}[PIEGE]{saut de ligne}PIEGE=1 $(touch PIEGE) ?\\`.replaceAll('{saut de ligne}', REPERE_SAUT);

const SOURCE = `site :
    nom "${PIEGE}"

page "escalier" :
    variable heros = fiche avec x 0 et y 0 et z -2 et au_sol faux
    titre "${PIEGE}"
    texte "${PIEGE}"

    scene 3d "${PIEGE}" de 800 par 500 avec description "${PIEGE}" :
        camera qui suit heros a 6 metres derriere
        plan a 0, 0, 0 de 30 par 30 avec couleur "#8d8a84"
        personnage a heros.x, heros.y, heros.z de 1,8 metres
        lumiere du soleil venant de 1, -2, -1 avec intensite 3

    sequence "${PIEGE}" de 320 par 180 :
        plan "${PIEGE}" de 0 a 1 secondes :
            deplacer camera de 0, 2, 6 vers 2, 2, 6 regardant 0, 0, 0

    quand la page se charge :
        afficher "${PIEGE}"
        jouer la sequence "${PIEGE}"

    a chaque image :
        si la touche "espace" est enfoncee :
            afficher "${PIEGE}"
`;

/** Le C++ (ou le C#) sans ses chaînes ni ses commentaires : ce qui reste est du code. */
function codeSansChaines(texte: string): string {
  return texte
    .replace(/R"([^(\s]*)\(([\s\S]*?)\)\1"/g, '""')
    .replace(/"(?:[^"\\\n]|\\.)*"/g, '""')
    .replace(/'(?:[^'\\\n]|\\.)*'/g, "''")
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');
}

describe('cible Unreal : la revue d\'attaque des fichiers produits', () => {
  const r = compiler(SOURCE);
  it('le programme piégé se compile (les textes sont des données)', () => {
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)).toEqual([]);
  });
  const { fichiers, diagnostics } = genererProjetUnreal(poserSautsDeLigne(r.application!), { nom: 'escalier', source: 'escalier.humalis' });
  const textes = [...fichiers].filter(([, c]) => !c.startsWith(BINAIRE));

  it('le projet est produit (un jeu : son module C++, ses scripts, sa séquence)', () => {
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(fichiers.has('Source/Escalier/Escalier.Build.cs')).toBe(true);
    expect(textes.some(([c]) => c.endsWith('.py'))).toBe(true);
  });

  it('Python d\'éditeur : chaque script se lit, et aucun nom piégé n\'y devient un nom de code', () => {
    const python = spawnSync('python3', ['--version'], { encoding: 'utf8' });
    if (python.status !== 0) return;
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-unreal-attaque-py-'));
    const verifier = join(dossier, 'verifier.py');
    writeFileSync(verifier, [
      'import ast, sys',
      'arbre = ast.parse(open(sys.argv[1], encoding="utf-8").read())',
      'noms = set()',
      'for n in ast.walk(arbre):',
      '    if isinstance(n, ast.Name): noms.add(n.id)',
      '    elif isinstance(n, ast.Attribute): noms.add(n.attr)',
      '    elif isinstance(n, (ast.FunctionDef, ast.ClassDef)): noms.add(n.name)',
      'print("PIEGE" in noms)',
    ].join('\n'));
    for (const [chemin, contenu] of textes.filter(([c]) => c.endsWith('.py'))) {
      const fichier = join(dossier, chemin.replace(/\//g, '_'));
      writeFileSync(fichier, contenu);
      const v = spawnSync('python3', ['-I', verifier, fichier], { encoding: 'utf8' });
      expect(v.stderr, chemin).toBe('');
      expect(v.stdout.trim(), chemin).toBe('False');
    }
  });

  it('.ini : le piège n\'ouvre aucune section et ne pose aucune clé ; le .uproject reste du JSON', () => {
    for (const [chemin, contenu] of textes.filter(([c]) => c.endsWith('.ini'))) {
      for (const ligne of contenu.split('\n')) {
        if (!ligne.includes('PIEGE')) continue;
        expect(ligne, chemin).not.toMatch(/^\s*\[/);
        expect(ligne, chemin).toMatch(/^[A-Za-z_+.\-/]+=/);
        expect(ligne.split('=')[0], chemin).not.toContain('PIEGE');
      }
    }
    const uproject = textes.find(([c]) => c.endsWith('.uproject'))!;
    expect(() => JSON.parse(uproject[1])).not.toThrow();
  });

  it('scripts du shell et de PowerShell : rien du piège ne s\'y exécute', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-unreal-attaque-sh-'));
    for (const [chemin, contenu] of textes.filter(([c]) => c.endsWith('.sh') || c.endsWith('.ps1'))) {
      expect(contenu, chemin).not.toContain('$(touch');
      expect(contenu, chemin).not.toContain('PIEGE()');
      if (chemin.endsWith('.sh')) {
        const fichier = join(dossier, chemin.replace(/\//g, '_'));
        writeFileSync(fichier, contenu);
        expect(spawnSync('sh', ['-n', fichier], { encoding: 'utf8' }).status, chemin).toBe(0);
      }
    }
  });

  it('C++ et C# : le piège n\'apparaît que dans des chaînes', () => {
    const sources = textes.filter(([c]) => /\.(cpp|h|cs)$/.test(c));
    expect(sources.length).toBeGreaterThan(3);
    for (const [chemin, contenu] of sources) expect(codeSansChaines(contenu), chemin).not.toContain('PIEGE');
    // Le texte piégé est bien là, échappé, dans la logique du jeu.
    expect(sources.some(([, c]) => c.includes('PIEGE'))).toBe(true);
  });

  it('un commentaire du C++ ne laisse sortir ni retour à la ligne ni antislash final', () => {
    expect(commentaireCpp('a\nPIEGE();\r\u2028b')).toBe('a PIEGE();  b');
    expect(commentaireCpp('fin \\\\')).toBe('fin ');
  });
});

// Les fichiers piégés à côté du programme : chacun passe par la résolution confinée du projet avant d'entrer dans le
// projet Unreal. La commande refuse avec la ligne, et n'écrit rien.
const CLI = new URL('../../src/cli.ts', import.meta.url).pathname;

function compilerVersUnreal(fichiers: Record<string, string | Buffer>, scene: string, enTete = '') {
  const racine = mkdtempSync(join(tmpdir(), 'humalis-unreal-attaque-fichiers-'));
  const projet = join(racine, 'projet');
  mkdirSync(projet);
  writeFileSync(join(racine, 'dehors.glb'), 'secret');
  writeFileSync(join(racine, 'Dehors.cpp'), '// secret');
  for (const [nom, contenu] of Object.entries(fichiers)) {
    mkdirSync(join(projet, nom, '..'), { recursive: true });
    writeFileSync(join(projet, nom), contenu);
  }
  const source = `${enTete}page "p" :\n    titre "Piège"\n    scene 3d "s" de 640 par 360 avec description "d" :\n        camera a 0, 2, 8 regardant 0, 0, 0\n${scene.split('\n').map((l) => `        ${l}`).join('\n')}\n`;
  writeFileSync(join(projet, 'piege.humalis'), source);
  const sortie = join(racine, 'sortie');
  const r = spawnSync('npx', ['tsx', CLI, 'compile', join(projet, 'piege.humalis'), '--cible', 'unreal', '--sortie', sortie, '--sans-importer'], { cwd: projet, encoding: 'utf8', timeout: 120_000 });
  return { code: r.status, erreur: r.stderr, ecrit: existsSync(sortie), projet, racine };
}

/** Un glTF minimal (un triangle) dont le tampon est nommé par « uri ». */
const gltfAvec = (uri: string) => JSON.stringify({
  asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
  meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
  buffers: [{ uri, byteLength: 36 }], bufferViews: [{ buffer: 0, byteLength: 36 }],
  accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] }],
});

describe('cible Unreal : la revue d\'attaque des fichiers lus', () => {
  const refuse = (r: ReturnType<typeof compilerVersUnreal>, motif: RegExp) => {
    expect(r.code, r.erreur).toBe(1);
    expect(r.erreur).toMatch(/ligne \d+/);
    expect(r.erreur).toMatch(motif);
    expect(r.ecrit).toBe(false);
  };

  it('un modèle hors du projet, par « ../ » ou par un lien symbolique : refusé', () => {
    refuse(compilerVersUnreal({}, 'modele "../dehors.glb" a 0, 0, 0'), /dehors\.glb/);
    const r = (() => {
      const racine = mkdtempSync(join(tmpdir(), 'humalis-unreal-attaque-lien-'));
      writeFileSync(join(racine, 'secret.glb'), 'secret');
      mkdirSync(join(racine, 'p'));
      symlinkSync(join(racine, 'secret.glb'), join(racine, 'p', 'lien.glb'));
      writeFileSync(join(racine, 'p', 'piege.humalis'), 'page "p" :\n    titre "Piège"\n    scene 3d "s" de 640 par 360 avec description "d" :\n        camera a 0, 2, 8 regardant 0, 0, 0\n        modele "lien.glb" a 0, 0, 0\n');
      const sortie = join(racine, 'sortie');
      const c = spawnSync('npx', ['tsx', CLI, 'compile', join(racine, 'p', 'piege.humalis'), '--cible', 'unreal', '--sortie', sortie, '--sans-importer'], { encoding: 'utf8', timeout: 120_000 });
      return { code: c.status, erreur: c.stderr, ecrit: existsSync(sortie), projet: '', racine };
    })();
    refuse(r, /lien|hors du dossier|sort/);
  }, 240_000);

  it('un .gltf qui nomme un tampon distant ou hors du projet, un .glb tronqué : refusés', () => {
    refuse(compilerVersUnreal({ 'm.gltf': gltfAvec('https://exemple.org/m.bin') }, 'modele "m.gltf" a 0, 0, 0'), /m\.gltf|https/);
    refuse(compilerVersUnreal({ 'm.gltf': gltfAvec('../dehors.bin') }, 'modele "m.gltf" a 0, 0, 0'), /dehors\.bin|m\.gltf/);
    refuse(compilerVersUnreal({ 't.glb': Buffer.from('glTF\u0002\u0000\u0000\u0000\u00ff\u00ff\u00ff\u00ff', 'latin1') }, 'modele "t.glb" a 0, 0, 0'), /t\.glb/);
  }, 240_000);

  it('une table .cube démesurée et un décor .hscene qui nomme un modèle hors du projet : refusés', () => {
    refuse(compilerVersUnreal({ 'piege.cube': 'LUT_3D_SIZE 100000\n0 0 0\n' }, 'rendu realiste\netalonnage "piege.cube"'), /piege\.cube|2 à 65/);
    refuse(compilerVersUnreal({ 'd.hscene': 'modele "../dehors.glb" a 0, 0, 0\n' }, 'decor "d.hscene"'), /dehors\.glb|d\.hscene/);
  }, 240_000);

  it('la porte de sortie « sur unreal » ne lit pas un fichier C++ hors du projet', () => {
    refuse(compilerVersUnreal({ 'f.js': '' }, 'Fanion a 0, 0, 0', 'utiliser dessin 3d "Fanion" sur web "./f.js" et sur unreal "../Dehors.cpp"\n\n'), /Dehors\.cpp|hors/);
  }, 240_000);
});

// L'exemple de la zone : le même fichier donne l'aperçu web et le projet Unreal, sans erreur ni
// avertissement ; l'animation « phares » jouée par la séquence est bien dans coupe.glb.
describe('cible Unreal : l\'exemple de la zone, la Villa et le Coupé', () => {
  const villa = new URL('../../exemples/cinema/villa/villa.humalis', import.meta.url).pathname;
  it('se compile pour le web et pour Unreal, sans avertissement', () => {
    const racine = mkdtempSync(join(tmpdir(), 'humalis-villa-'));
    for (const cible of ['web', 'unreal']) {
      const r = spawnSync('npx', ['tsx', CLI, 'compile', villa, '--cible', cible, '--sortie', join(racine, cible), ...(cible === 'unreal' ? ['--sans-importer'] : [])], { encoding: 'utf8', timeout: 240_000 });
      expect(r.status, r.stderr).toBe(0);
      expect(r.stderr).not.toMatch(/Avertissement|Erreur/);
    }
    const sequences = JSON.parse(readFileSync(join(racine, 'unreal', 'Scripts', 'donnees_sequences.json'), 'utf8'));
    expect(JSON.stringify(sequences)).toContain('"phares"');
  }, 600_000);
});

// Le repère des modèles (trouvé par l'exemple de la zone, mesuré dans Unreal 5.9) : Interchange range le z de glTF
// sur l'axe Y d'Unreal, quand Humalis le range sur -X (ses positions, ses rotations, la caméra). Un quart de tour en
// lacet à l'import remet chaque modèle dans le repère de Humalis, sans toucher à la pose des acteurs.
describe('cible Unreal : les modèles importés dans le repère de Humalis', () => {
  it('chaque import glTF (niveau, terrain, jeu) passe par le quart de tour, et rend le réglage d\'Unreal après', () => {
    for (const script of [SCRIPT_CONSTRUIRE_PROJET_PY, SCRIPT_CONSTRUIRE_JEU_PY]) {
      expect(script).toContain('"/Interchange/Pipelines/DefaultGLTFAssetsPipeline"');
      expect(script).toContain('unreal.Rotator(pitch=0.0, yaw=90.0, roll=0.0)');
      expect(script).toMatch(/finally:\n\s+if pipeline is not None:\n\s+pipeline\.set_editor_property\("import_offset_rotation", avant\)/);
    }
    // Les imports de modèles passent tous par l'aide.
    expect(SCRIPT_CONSTRUIRE_PROJET_PY.match(/import_asset_tasks\(/g)!.length).toBe(2);
    expect(SCRIPT_CONSTRUIRE_PROJET_PY).toContain('_importer_gltf_humalis([tache])');
    expect(SCRIPT_CONSTRUIRE_JEU_PY.match(/import_asset_tasks\(/g)!.length).toBe(2);
    expect(SCRIPT_CONSTRUIRE_JEU_PY).toContain('if prefixe == "Modele":\n        for chemin in _importer_dans(');
  });
});
