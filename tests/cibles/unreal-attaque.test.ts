import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compiler } from '../../src/compilateur.js';
import { genererProjetUnreal } from '../../src/cibles/unreal/projet.js';
import { BINAIRE } from '../../src/cibles/binaire.js';
import { commentaireCpp } from '../../src/cibles/unreal/cpp-logique.js';

// Zone 8, étape U9 : la revue d'attaque (plan § 10). Un programme dont chaque nom et chaque texte est piégé (guillemets
// de Python, triples guillemets, retours à la ligne, sections d'ini, commandes du shell, antislashs) : chaque fichier du
// projet Unreal produit doit rester sain — le Python d'éditeur se lit sans qu'aucun nom piégé n'y devienne du code, les
// .ini n'y gagnent ni section ni clé, les scripts du shell n'exécutent rien, le C++ n'y voit le piège que dans ses
// chaînes.

const PIEGE = String.raw`x\"'''\"\"\";PIEGE();#{saut de ligne}[PIEGE]{saut de ligne}PIEGE=1 $(touch PIEGE) ?\\`;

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

describe('cible Unreal (U9) : la revue d\'attaque des fichiers produits', () => {
  const r = compiler(SOURCE);
  it('le programme piégé se compile (les textes sont des données)', () => {
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)).toEqual([]);
  });
  const { fichiers, diagnostics } = genererProjetUnreal(r.application!, { nom: 'escalier', source: 'escalier.humalis' });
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
