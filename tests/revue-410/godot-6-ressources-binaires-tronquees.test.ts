import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compiler } from '../../src/compilateur.js';
import { genererProjetGodot } from '../../src/cibles/godot/projet.js';

const godot = process.env.HUMALIS_GODOT ?? process.env.GODOT ?? 'godot';
const cli = new URL('../../dist/cli.js', import.meta.url).pathname;

function construireGlb(jsonObj: Record<string, unknown>, longueurEntete?: number, queueBrute?: Buffer): Buffer {
  let texte = JSON.stringify(jsonObj);
  while (Buffer.byteLength(texte, 'utf8') % 4 !== 0) texte += ' ';
  const jsonBuf = Buffer.from(texte, 'utf8');
  const entete = Buffer.alloc(12);
  entete.writeUInt32LE(0x46546c67, 0);
  entete.writeUInt32LE(2, 4);
  const morceauJson = Buffer.alloc(8 + jsonBuf.length);
  morceauJson.writeUInt32LE(jsonBuf.length, 0);
  morceauJson.writeUInt32LE(0x4e4f534a, 4);
  jsonBuf.copy(morceauJson, 8);
  const corps = queueBrute ? Buffer.concat([entete, morceauJson, queueBrute]) : Buffer.concat([entete, morceauJson]);
  corps.writeUInt32LE(longueurEntete ?? corps.length, 8);
  return corps;
}

function construireHterr(jsonObj: Record<string, unknown>, binaire: Buffer, longueurJsonForcee?: number): Buffer {
  let texte = JSON.stringify(jsonObj);
  while (Buffer.byteLength(texte, 'utf8') % 4 !== 0) texte += ' ';
  const jsonBuf = Buffer.from(texte, 'utf8');
  const entete = Buffer.alloc(12);
  entete.writeUInt32LE(0x52455448, 0); // HTER
  entete.writeUInt32LE(1, 4);
  entete.writeUInt32LE(longueurJsonForcee ?? jsonBuf.length, 8);
  return Buffer.concat([entete, jsonBuf, binaire]);
}

function construireHnav(opts: {
  cs?: number;
  taille?: number;
  sommets: [number, number, number][];
  polygones: number[][];
}): Buffer {
  const { cs = 0.2, taille = 25.6, sommets, polygones } = opts;
  const ns = sommets.length;
  const np = polygones.length;
  const rembourrage = (np * 12) % 2 === 1 ? 2 : 0;
  const buf = Buffer.alloc(32 + 16 + ns * 12 + np * 24 + rembourrage);
  buf.writeUInt32LE(0x56414e48, 0); // HNAV
  buf.writeUInt32LE(1, 4);
  buf.writeUInt32LE(1, 8); // 1 tuile
  buf.writeFloatLE(cs, 12);
  buf.writeFloatLE(2.0, 16);
  buf.writeFloatLE(0.4, 20);
  buf.writeFloatLE(0.4, 24);
  buf.writeFloatLE(taille, 28);
  let o = 32;
  buf.writeInt32LE(0, o);
  buf.writeInt32LE(0, o + 4);
  buf.writeUInt32LE(ns, o + 8);
  buf.writeUInt32LE(np, o + 12);
  o += 16;
  for (const [x, y, z] of sommets) {
    buf.writeFloatLE(x, o);
    buf.writeFloatLE(y, o + 4);
    buf.writeFloatLE(z, o + 8);
    o += 12;
  }
  for (const poly of polygones) {
    for (let k = 0; k < 12; k++) {
      buf.writeUInt16LE(poly[k] ?? 0xffff, o);
      o += 2;
    }
  }
  return buf;
}

describe('revue 4.1.0 — Godot, constat 6 : rejet des ressources binaires 3D tronquées ou aux tailles falsifiées', () => {
  it('refuse à la compilation un .glb dont la longueur totale est falsifiée/tronquée ou un .gltf au tampon .bin tronqué', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-r410-g6-glb-'));
    try {
      const jsonMin = {
        asset: { version: '2.0' },
        nodes: [{ name: 'N' }],
        scenes: [{ nodes: [0] }],
      };
      // 1) En-tête .glb annonçant 4096 octets alors que le morceau BIN a été coupé
      writeFileSync(join(dossier, 'tronque.glb'), construireGlb(jsonMin, 4096));
      // 2) En-tête .glb avec 4 octets résiduels d'un en-tête de morceau coupé à la fin
      writeFileSync(join(dossier, 'queue.glb'), construireGlb(jsonMin, undefined, Buffer.from([16, 0, 0, 0])));
      // 3) .gltf annonçant un tampon .bin de 4096 octets alors que court.bin n'en fait que 12
      writeFileSync(join(dossier, 'court.bin'), Buffer.alloc(12));
      writeFileSync(
        join(dossier, 'faux-tampon.gltf'),
        JSON.stringify({
          asset: { version: '2.0' },
          buffers: [{ uri: 'court.bin', byteLength: 4096 }],
          nodes: [{ name: 'N' }],
          scenes: [{ nodes: [0] }],
        }),
      );

      for (const modele of ['tronque.glb', 'queue.glb', 'faux-tampon.gltf']) {
        writeFileSync(
          join(dossier, 'jeu.humalis'),
          `page "jeu" :
    titre "Test"
    scene 3d "monde" de 320 par 240 avec description "Test" :
        camera a 0, 2, 5 regardant 0, 0, 0
        modele "${modele}" a 0, 0, 0
`,
        );
        const sortie = join(dossier, `sortie-${modele}`);
        const res = spawnSync(process.execPath, [cli, 'compile', 'jeu.humalis', '--cible', 'godot', '--sortie', sortie], {
          cwd: dossier,
          encoding: 'utf8',
          env: { ...process.env, HUMALIS_GODOT: godot },
          timeout: 60_000,
        });
        expect(res.status, `Le modèle falsifié ${modele} aurait dû être refusé`).not.toBe(0);
      }
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 90_000);

  it('résiste dans Godot 4.6 aux fichiers .hterr, .hnav et .hlut tronqués, aux types/décalages falsifiés et aux débordements entiers', async () => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-r410-g6-bin-'));
    try {
      mkdirSync(join(dossier, 'donnees'), { recursive: true });
      const r = compiler(`page "jeu" :
    titre "T"
    scene 3d "monde" de 320 par 240 avec description "T" :
        camera a 0, 2, 5 regardant 0, 0, 0
        cube a 0, 0, 0 de 1 par 1 par 1 avec couleur "#cccccc"
`);
      const projet = genererProjetGodot(r.application!, { nom: 'r410-g6', source: 'jeu.humalis' });
      for (const [cheminRel, contenu] of projet.fichiers) {
        const dest = join(dossier, cheminRel);
        mkdirSync(join(dest, '..'), { recursive: true });
        if (typeof contenu === 'string') writeFileSync(dest, contenu, 'utf8');
        else writeFileSync(dest, Buffer.from(contenu.base64, 'base64'));
      }
      // Ajoute humalis_terrain.gd et humalis_chemins.gd s'ils n'ont pas été requis par la scène minimale
      const { TERRAIN_GD } = await import('../../src/cibles/godot/terrain.js');
      const { CHEMINS_GD } = await import('../../src/cibles/godot/chemins.js');
      writeFileSync(join(dossier, 'humalis_terrain.gd'), TERRAIN_GD);
      writeFileSync(join(dossier, 'humalis_chemins.gd'), CHEMINS_GD);
      writeFileSync(
        join(dossier, 'project.godot'),
        `config_version=5\n\n[application]\nconfig/name="r410-g6"\nrun/main_scene="res://test.tscn"\n`,
      );

      // Cas .hterr hostiles
      // 1) longueur JSON > taille du fichier
      writeFileSync(join(dossier, 'donnees', 'tronque.hterr'), construireHterr({ colonnes: 2, lignes: 2 }, Buffer.alloc(64), 999_999));
      // 2) champ "hauteurs" de type String au lieu de Array (provoquait un SCRIPT ERROR d'assignation typée)
      writeFileSync(
        join(dossier, 'donnees', 'mauvais-type.hterr'),
        construireHterr({ colonnes: 2, lignes: 2, hauteurs: 'faux', normales: [0, 12] }, Buffer.alloc(128)),
      );
      // 3) décalage négatif dans "hauteurs" lisant dans l'en-tête JSON
      writeFileSync(
        join(dossier, 'donnees', 'negatif.hterr'),
        construireHterr({ colonnes: 2, lignes: 2, hauteurs: [-16, 4], normales: [0, 12] }, Buffer.alloc(64)),
      );
      // 4) dimensions démesurées
      writeFileSync(
        join(dossier, 'donnees', 'geant.hterr'),
        construireHterr({ colonnes: 100_000, lignes: 100_000, hauteurs: [0, 4], normales: [0, 12] }, Buffer.alloc(64)),
      );
      // 5) .hterr valide 2×2 (essai négatif)
      const binValide = Buffer.alloc((4 + 12) * 4);
      for (let i = 0; i < 4; i++) binValide.writeFloatLE(0.5, i * 4);
      for (let i = 0; i < 4; i++) {
        binValide.writeFloatLE(0, 16 + (i * 3 + 0) * 4);
        binValide.writeFloatLE(1, 16 + (i * 3 + 1) * 4);
        binValide.writeFloatLE(0, 16 + (i * 3 + 2) * 4);
      }
      writeFileSync(
        join(dossier, 'donnees', 'sain.hterr'),
        construireHterr({ colonnes: 2, lignes: 2, hauteurs: [0, 4], normales: [16, 12], origineDefaut: [0, 0, 0] }, binValide),
      );

      // Cas .hnav hostiles
      // 1) indice de sommet hors bornes (99 >= ns=3)
      writeFileSync(
        join(dossier, 'donnees', 'sommet-hors-bornes.hnav'),
        construireHnav({
          sommets: [[0, 0, 0], [2, 0, 0], [0, 0, 2]],
          polygones: [[0, 1, 99, 0xffff, 0xffff, 0xffff, 0xffff, 0xffff, 0xffff, 0xffff, 0xffff, 0xffff]],
        }),
      );
      // 2) taille de tuile nulle (division par zéro dans _plus_proche)
      writeFileSync(
        join(dossier, 'donnees', 'taille-zero.hnav'),
        construireHnav({
          taille: 0,
          sommets: [[0, 0, 0], [2, 0, 0], [0, 0, 2]],
          polygones: [[0, 1, 2, 0xffff, 0xffff, 0xffff, 0xffff, 0xffff, 0xffff, 0xffff, 0xffff, 0xffff]],
        }),
      );
      // 3) polygone voisin hors bornes (voisin=7 >= np=1)
      writeFileSync(
        join(dossier, 'donnees', 'voisin-hors-bornes.hnav'),
        construireHnav({
          sommets: [[0, 0, 0], [2, 0, 0], [0, 0, 2]],
          polygones: [[0, 1, 2, 0xffff, 0xffff, 0xffff, 7, 0xffff, 0xffff, 0xffff, 0xffff, 0xffff]],
        }),
      );
      // 4) .hnav valide (essai négatif)
      writeFileSync(
        join(dossier, 'donnees', 'sain.hnav'),
        construireHnav({
          sommets: [[0, 0, 0], [4, 0, 0], [4, 0, 4], [0, 0, 4]],
          polygones: [[0, 1, 2, 3, 0xffff, 0xffff, 0xffff, 0xffff, 0xffff, 0xffff, 0xffff, 0xffff]],
        }),
      );

      // Cas .hlut hostiles : débordement int64 (n = 2^21 => n*n*n*4 == 0 mod 2^64 !) et n = 0
      const hlutDebordement = Buffer.alloc(12);
      hlutDebordement.writeUInt32LE(0x54554c48, 0); // HLUT
      hlutDebordement.writeUInt32LE(1, 4);
      hlutDebordement.writeUInt32LE(2_097_152, 8); // 2^21
      writeFileSync(join(dossier, 'donnees', 'debordement.hlut'), hlutDebordement);

      const hlutZero = Buffer.alloc(12);
      hlutZero.writeUInt32LE(0x54554c48, 0);
      hlutZero.writeUInt32LE(1, 4);
      hlutZero.writeUInt32LE(0, 8);
      writeFileSync(join(dossier, 'donnees', 'zero.hlut'), hlutZero);

      const hlutSain = Buffer.alloc(12 + 2 * 2 * 2 * 4, 128);
      hlutSain.writeUInt32LE(0x54554c48, 0);
      hlutSain.writeUInt32LE(1, 4);
      hlutSain.writeUInt32LE(2, 8);
      writeFileSync(join(dossier, 'donnees', 'sain.hlut'), hlutSain);

      writeFileSync(
        join(dossier, 'test.gd'),
        `extends Node
const Terrain = preload("res://humalis_terrain.gd")
const Chemins = preload("res://humalis_chemins.gd")
const Scene3D = preload("res://humalis_jeux3d.gd")

func _ready() -> void:
\tvar t_tronque := Terrain.lire("res://donnees/tronque.hterr")
\tvar t_type := Terrain.lire("res://donnees/mauvais-type.hterr")
\tvar t_neg := Terrain.lire("res://donnees/negatif.hterr")
\tvar t_geant := Terrain.lire("res://donnees/geant.hterr")
\tvar t_sain := Terrain.lire("res://donnees/sain.hterr")

\tvar c1 := Chemins.new()
\tvar ok_sommet := c1.charger("", "res://donnees/sommet-hors-bornes.hnav")
\tvar c2 := Chemins.new()
\tvar ok_taille := c2.charger("", "res://donnees/taille-zero.hnav")
\tif ok_taille:
\t\tc2.chemin_brut([0.5, 0.0, 0.5], [1.5, 0.0, 1.5])
\tvar c3 := Chemins.new()
\tvar ok_voisin := c3.charger("", "res://donnees/voisin-hors-bornes.hnav")
\tif ok_voisin:
\t\tc3.chemin_brut([0.5, 0.0, 0.5], [10.0, 0.0, 10.0])
\tvar c_sain := Chemins.new()
\tvar ok_sain := c_sain.charger("", "res://donnees/sain.hnav")
\tvar chemin_sain: Array = c_sain.chemin_brut([0.5, 0.0, 0.5], [3.5, 0.0, 3.5])

\tvar lut_deb = Scene3D.table_etalonnage("res://donnees/debordement.hlut")
\tvar lut_zero = Scene3D.table_etalonnage("res://donnees/zero.hlut")
\tvar lut_sain = Scene3D.table_etalonnage("res://donnees/sain.hlut")

\tvar bilan := {
\t\t"hterr_rejetes": t_tronque.is_empty() and t_type.is_empty() and t_neg.is_empty() and t_geant.is_empty(),
\t\t"hterr_sain": not t_sain.is_empty(),
\t\t"hnav_rejetes": (not ok_sommet) and (not ok_taille) and (not ok_voisin),
\t\t"hnav_sain": ok_sain and chemin_sain.size() >= 2,
\t\t"hlut_rejetes": lut_deb == null and lut_zero == null,
\t\t"hlut_sain": lut_sain != null,
\t}
\tprint("BILAN_BIN ", JSON.stringify(bilan))
\tget_tree().quit()
`,
      );
      writeFileSync(
        join(dossier, 'test.tscn'),
        `[gd_scene load_steps=2 format=3]\n[ext_resource type="Script" path="res://test.gd" id="1"]\n[node name="Test" type="Node"]\nscript = ExtResource("1")\n`,
      );

      const ex = spawnSync(godot, ['--headless', '--path', dossier, '--quit-after', '10'], {
        encoding: 'utf8',
        timeout: 60_000,
      });
      const sortie = `${ex.stdout}\n${ex.stderr}`;
      expect(sortie).not.toMatch(/SCRIPT ERROR|ERROR:/);
      const ligne = sortie.split('\n').find((l) => l.startsWith('BILAN_BIN '));
      expect(ligne, sortie).toBeDefined();
      const bilan = JSON.parse(ligne!.slice('BILAN_BIN '.length));
      expect(bilan).toEqual({
        hterr_rejetes: true,
        hterr_sain: true,
        hnav_rejetes: true,
        hnav_sain: true,
        hlut_rejetes: true,
        hlut_sain: true,
      });
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 60_000);
});
