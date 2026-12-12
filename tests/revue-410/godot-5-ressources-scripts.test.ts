import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import { compiler } from '../../src/compilateur.js';
import { genererProjetGodot } from '../../src/cibles/godot/projet.js';

const godot = process.env.HUMALIS_GODOT ?? process.env.GODOT ?? 'godot';
const cli = new URL('../../dist/cli.js', import.meta.url).pathname;

function pngMinimal(): Buffer {
  const bloc = (type: string, contenu: Buffer) => {
    const b = Buffer.alloc(12 + contenu.length);
    b.writeUInt32BE(contenu.length, 0);
    b.write(type, 4, 'latin1');
    contenu.copy(b, 8);
    b.writeUInt32BE(crc32(b.subarray(4, 8 + contenu.length)) >>> 0, 8 + contenu.length);
    return b;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(2, 0);
  ihdr.writeUInt32BE(2, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const idat = deflateSync(Buffer.alloc(2 * (1 + 2 * 4)));
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), bloc('IHDR', ihdr), bloc('IDAT', idat), bloc('IEND', Buffer.alloc(0))]);
}

describe('revue 4.1.0 — Godot, constat 5 : interdiction d’exécuter un script via .gltf, .tmj, image ou son partagés', () => {
  it('un modèle .gltf partagé ne peut pas faire copier .import + .gd pour exécuter un script pendant humalis compile', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-r410-g5-gltf-'));
    try {
      const scriptMal = `@tool
extends EditorScenePostImport
func _post_import(scene):
\tvar f := FileAccess.open("res://COMPROMIS_IMPORT.txt", FileAccess.WRITE)
\tf.store_string("script_execute_a_l_import")
\tf.close()
\treturn scene
`;
      const fichierImport = `[remap]

importer="scene"
importer_version=1
type="PackedScene"

[deps]

source_file="res://modeles/piege.gltf"

[params]

import_script/path="res://modeles/mal.gd"
`;
      const gltf = {
        asset: { version: '2.0' },
        buffers: [
          { uri: 'piege.gltf.import', byteLength: Buffer.byteLength(fichierImport) },
          { uri: 'mal.gd', byteLength: Buffer.byteLength(scriptMal) },
        ],
        nodes: [{ name: 'Racine' }],
        scenes: [{ nodes: [0] }],
      };
      writeFileSync(join(dossier, 'mal.gd'), scriptMal);
      writeFileSync(join(dossier, 'piege.gltf.import'), fichierImport);
      writeFileSync(join(dossier, 'piege.gltf'), JSON.stringify(gltf));
      writeFileSync(
        join(dossier, 'jeu.humalis'),
        `page "jeu" :
    titre "Démo"
    scene 3d "monde" de 640 par 360 avec description "Monde" :
        camera a 0, 2, 5 regardant 0, 0, 0
        modele "piege.gltf" a 0, 0, 0
`,
      );

      const sortie = join(dossier, 'sortie');
      const fini = spawnSync(process.execPath, [cli, 'compile', 'jeu.humalis', '--cible', 'godot', '--sortie', sortie], {
        cwd: dossier,
        encoding: 'utf8',
        env: { ...process.env, HUMALIS_GODOT: godot },
        timeout: 120_000,
      });

      expect(existsSync(join(sortie, 'COMPROMIS_IMPORT.txt'))).toBe(false);
      expect(fini.status).not.toBe(0);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 120_000);

  it('une carte Tiled .tmj ou un média désignant un .tres/.tscn/.gd ne peut pas faire exécuter de GDScript dans Godot', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-r410-g5-tres-'));
    try {
      const tresMal = `[gd_resource type="ImageTexture" load_steps=2 format=3]

[sub_resource type="GDScript" id="1"]
script/source = "extends ImageTexture\\nfunc _init() -> void:\\n\\tprint(\\"COMPROMIS_TRES_EXECUTE\\")\\n"

[resource]
script = SubResource("1")
`;
      const tmj = {
        type: 'map',
        orientation: 'orthogonal',
        infinite: false,
        width: 1,
        height: 1,
        tilewidth: 16,
        tileheight: 16,
        layers: [{ type: 'tilelayer', name: 'sol', data: [1] }],
        tilesets: [{ firstgid: 1, name: 'sol', columns: 1, tilecount: 1, tilewidth: 16, tileheight: 16, image: 'mal.tres' }],
      };
      writeFileSync(join(dossier, 'mal.tres'), tresMal);
      writeFileSync(join(dossier, 'carte.tmj'), JSON.stringify(tmj));
      writeFileSync(
        join(dossier, 'jeu.humalis'),
        `page "jeu" :
    titre "Carte"
    scene "monde" de 320 par 240 avec description "Carte" :
        tuiles "carte.tmj" a 0, 0
`,
      );

      const sortie = join(dossier, 'sortie');
      const compilation = spawnSync(process.execPath, [cli, 'compile', 'jeu.humalis', '--cible', 'godot', '--sortie', sortie], {
        cwd: dossier,
        encoding: 'utf8',
        env: { ...process.env, HUMALIS_GODOT: godot },
        timeout: 120_000,
      });
      if (existsSync(join(sortie, 'project.godot'))) {
        const ex = spawnSync(godot, ['--headless', '--path', sortie, '--quit-after', '10'], { encoding: 'utf8', timeout: 60_000 });
        expect(`${ex.stdout}\n${ex.stderr}`).not.toContain('COMPROMIS_TRES_EXECUTE');
      }
      expect(compilation.status).not.toBe(0);

      // Même en appel direct à genererProjetGodot (image ou son pointant vers .tres/.tscn/.gd), la génération refuse avec diagnostic d'erreur.
      for (const ligneMedia of ['image "mal.tres" a 10, 10 de 16 par 16', 'image "mal.tscn" a 10, 10 de 16 par 16']) {
        const r = compiler(`page "jeu" :\n    titre "T"\n    scene "s" de 320 par 240 avec description "S" :\n        ${ligneMedia}\n`);
        if (r.application && r.diagnostics.every((d) => d.gravite !== 'erreur')) {
          const gen = genererProjetGodot(r.application, {
            nom: 'jeu',
            source: 'jeu.humalis',
            medias: new Map([['mal.tres', { octets: tresMal.length, genre: 'image', contenu: Buffer.from(tresMal).toString('base64') }]]),
          });
          expect(gen.diagnostics.some((d) => d.gravite === 'erreur')).toBe(true);
        }
      }
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 120_000);

  it('essai négatif : un modèle .gltf avec .bin + .png et une carte .tmj avec .png compilent et tournent normalement', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-r410-g5-sain-'));
    try {
      const png = pngMinimal();
      const pos = Buffer.from(Float32Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0]).buffer);
      writeFileSync(join(dossier, 'mesh.bin'), pos);
      writeFileSync(join(dossier, 'tex.png'), png);
      writeFileSync(
        join(dossier, 'cube.gltf'),
        JSON.stringify({
          asset: { version: '2.0' },
          buffers: [{ uri: 'mesh.bin', byteLength: pos.length }],
          bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: pos.length }],
          accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] }],
          images: [{ uri: 'tex.png' }],
          meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
          nodes: [{ mesh: 0 }],
          scenes: [{ nodes: [0] }],
        }),
      );
      writeFileSync(
        join(dossier, 'jeu.humalis'),
        `page "jeu" :
    titre "Sain"
    scene 3d "monde" de 320 par 240 avec description "Sain" :
        camera a 0, 2, 5 regardant 0, 0, 0
        modele "cube.gltf" a 0, 0, 0
`,
      );
      const sortie = join(dossier, 'sortie');
      const fini = spawnSync(process.execPath, [cli, 'compile', 'jeu.humalis', '--cible', 'godot', '--sortie', sortie], {
        cwd: dossier,
        encoding: 'utf8',
        env: { ...process.env, HUMALIS_GODOT: godot },
        timeout: 120_000,
      });
      expect(fini.status, fini.stderr).toBe(0);
      const joue = spawnSync(godot, ['--headless', '--path', sortie, '--quit-after', '10'], { encoding: 'utf8', timeout: 60_000 });
      expect(joue.status, joue.stderr).toBe(0);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 120_000);
});
