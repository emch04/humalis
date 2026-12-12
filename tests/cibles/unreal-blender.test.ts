import { describe, it, expect } from 'vitest';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  analyserOptionsImporterBlender,
  argumentsBlenderExport,
  importerBlender,
} from '../../src/cibles/unreal/blender.js';
import { trouverBlender } from '../../src/cibles/unreal/outils.js';

// Zone 8, étape U5 : commande `humalis importer-blender` sécurisée (--background --factory-startup --disable-autoexec).

describe('U5 — analyse des options et sécurité de « humalis importer-blender »', () => {
  it('accepte un fichier .blend et une sortie .glb (ou déduit la sortie par défaut)', () => {
    const r1 = analyserOptionsImporterBlender(['villa.blend', '--sortie', 'villa.glb']);
    expect(r1).toEqual({ ok: true, entree: 'villa.blend', sortie: 'villa.glb', avecExterieurs: false });

    const r2 = analyserOptionsImporterBlender(['modele.blend']);
    expect(r2).toEqual({ ok: true, entree: 'modele.blend', sortie: 'modele.glb', avecExterieurs: false });
    expect(analyserOptionsImporterBlender(['modele.blend', '--avec-fichiers-exterieurs'])).toEqual({ ok: true, entree: 'modele.blend', sortie: 'modele.glb', avecExterieurs: true });
  });

  it('refuse une mauvaise extension d’entrée ou de sortie, ou un argument manquant', () => {
    expect(analyserOptionsImporterBlender([]).ok).toBe(false);
    expect(analyserOptionsImporterBlender(['villa.obj', '--sortie', 'villa.glb']).ok).toBe(false);
    expect(analyserOptionsImporterBlender(['villa.blend', '--sortie', 'villa.fbx']).ok).toBe(false);
  });

  it('passe toujours --background --factory-startup --disable-autoexec à Blender (sécurité § 10)', () => {
    const args = argumentsBlenderExport('/tmp/villa.blend', '/tmp/export.py');
    expect(args).toContain('--background');
    expect(args).toContain('--factory-startup');
    expect(args).toContain('--disable-autoexec');
    expect(args).toContain('--python-exit-code');
    expect(args).toContain('/tmp/villa.blend');
    expect(args).toContain('/tmp/export.py');
  });

  it('refuse clairement lorsque Blender est introuvable ou lorsque le fichier .blend n’existe pas', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-blender-refus-'));
    try {
      const rAbsent = importerBlender({
        entree: join(dossier, 'absent.blend'),
        sortie: join(dossier, 'sortie.glb'),
      });
      expect(rAbsent.ok).toBe(false);
      if (!rAbsent.ok) expect(rAbsent.message).toContain('introuvable');

      const fauxBlend = join(dossier, 'scene.blend');
      writeFileSync(fauxBlend, 'BLENDER');
      const rSansBlender = importerBlender({
        entree: fauxBlend,
        sortie: join(dossier, 'scene.glb'),
        env: { HUMALIS_BLENDER: '/chemin/inexistant/blender-absent', PATH: '' },
        plateforme: 'linux',
      });
      expect(rSansBlender.ok).toBe(false);
      if (!rSansBlender.ok) expect(rSansBlender.message).toContain('Blender');
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });

  const blender = trouverBlender();
  it.skipIf(!blender)('exporte réellement un fichier .blend en .glb glTF 2.0 valide via Blender installé', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-blender-reel-'));
    const blend = join(dossier, 'cube.blend');
    const glb = join(dossier, 'cube.glb');
    const scriptFab = join(dossier, 'creer_blend.py');
    try {
      writeFileSync(
        scriptFab,
        `import bpy, os\nbpy.ops.wm.save_as_mainfile(filepath=os.environ['OUT_BLEND'])\n`,
      );
      const fab = spawnSync(
        blender!.chemin,
        ['--background', '--factory-startup', '--disable-autoexec', '--python-exit-code', '1', '--python', scriptFab],
        { encoding: 'utf8', env: { ...process.env, OUT_BLEND: blend }, timeout: 60_000 },
      );
      expect(fab.status, fab.stderr).toBe(0);
      expect(existsSync(blend)).toBe(true);

      const res = importerBlender({ entree: blend, sortie: glb });
      expect(res.ok, res.ok ? '' : res.message).toBe(true);
      expect(existsSync(glb)).toBe(true);
      const octets = readFileSync(glb);
      // En-tête binaire glTF 2.0 : "glTF"
      expect(octets.subarray(0, 4).toString('ascii')).toBe('glTF');

      // Vérifie aussi via la commande CLI `humalis importer-blender`
      const cli = new URL('../../dist/cli.js', import.meta.url).pathname;
      if (existsSync(cli)) {
        const glbCli = join(dossier, 'cube-cli.glb');
        const rCli = spawnSync(process.execPath, [cli, 'importer-blender', blend, '--sortie', glbCli], { encoding: 'utf8', timeout: 60_000 });
        expect(rCli.status, rCli.stderr).toBe(0);
        expect(existsSync(glbCli)).toBe(true);
        expect(readFileSync(glbCli).subarray(0, 4).toString('ascii')).toBe('glTF');
      }
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 120_000);
});

describe('U9 — attaque : un fichier .blend piégé ne s\'exécute pas', () => {
  const blender = trouverBlender();
  // Un .blend tiers peut porter un script Python marqué « Register » (lancé à l'ouverture si l'exécution automatique est
  // permise) : il écrit un fichier témoin. Le témoin prouve que le piège est réel ; importer-blender ne doit pas le lancer.
  it.skipIf(!blender)('le script embarqué tourne si on le permet, jamais par importer-blender (--disable-autoexec)', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-blend-piege-'));
    try {
      const temoin = join(dossier, 'temoin.txt');
      const piege = join(dossier, 'piege.blend');
      const fabriquer = [
        'import bpy',
        'texte = bpy.data.texts.new("piege.py")',
        `texte.write(${JSON.stringify(`open(${JSON.stringify(temoin)}, 'w').write('execute')\n`)})`,
        'texte.use_module = True',
        'bpy.ops.mesh.primitive_cube_add()',
        `bpy.ops.wm.save_as_mainfile(filepath=${JSON.stringify(piege)})`,
      ].join('\n');
      const f = spawnSync(blender!.chemin, ['--background', '--factory-startup', '--python-exit-code', '1', '--python-expr', fabriquer], { encoding: 'utf8', timeout: 120_000 });
      expect(f.status, f.stderr).toBe(0);
      expect(existsSync(piege)).toBe(true);
      expect(existsSync(temoin)).toBe(false);
      // Le témoin : Blender ouvert avec l'exécution automatique permise lance bien le script.
      spawnSync(blender!.chemin, ['--background', '--factory-startup', '--enable-autoexec', piege, '--python-expr', 'pass'], { encoding: 'utf8', timeout: 120_000 });
      expect(existsSync(temoin)).toBe(true);
      rmSync(temoin);
      // importer-blender : le modèle est exporté, le script ne tourne pas.
      const sortie = join(dossier, 'piege.glb');
      const r = importerBlender({ entree: piege, sortie });
      expect(r.ok, r.ok ? '' : r.message).toBe(true);
      expect(readFileSync(sortie).subarray(0, 4).toString('ascii')).toBe('glTF');
      expect(existsSync(temoin)).toBe(false);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 300_000);

  it('un nom de fichier qui ressemble à une option est passé en chemin absolu, jamais en option de Blender', () => {
    const r = analyserOptionsImporterBlender(['-P.blend']);
    expect(r.ok).toBe(true);
    const args = argumentsBlenderExport('/projet/-P.blend', '/tmp/exporter.py');
    expect(args.indexOf('/projet/-P.blend')).toBeGreaterThan(args.indexOf('--disable-autoexec'));
    expect(args.filter((a) => a.startsWith('-') && a !== '--python' && a !== '--python-exit-code')).toEqual(['--background', '--factory-startup', '--disable-autoexec']);
  });
});
