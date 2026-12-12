import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compiler } from '../../src/compilateur.js';
import { genererProjetGodot } from '../../src/cibles/godot/projet.js';
import { genererProgrammeGodot } from '../../src/cibles/godot/gdscript.js';
import { texteSceneDuMorceau } from '../../src/cibles/godot/decors.js';
import { poserSautsDeLigne, REPERE_SAUT } from '../aide-noms-pieges.js';

const godot = process.env.HUMALIS_GODOT ?? process.env.GODOT ?? 'godot';

describe('revue 4.1.0 — Godot, constat 7 : évasion hors des commentaires et chaînes vers GDScript, project.godot, .tscn et export_presets.cfg', () => {
  it('un nom d’événement, de page ou de scène contenant un retour à la ligne ne peut pas injecter ni exécuter de GDScript dans Godot', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-r410-g7-gd-'));
    try {
      const nomPage = `accueil${REPERE_SAUT}func _init() -> void:${REPERE_SAUT}\tprint(\\"EVASION_COMMENTAIRE_GDSCRIPT\\")${REPERE_SAUT}#`;
      const source = `page "${nomPage}" :
    titre "Jeu partagé"
    scene "monde" de 320 par 240 avec description "Monde" :
        rectangle a 10, 10 de 20 par 20 avec couleur "#336699"
`;
      const r = compiler(source);
      expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      const projet = genererProjetGodot(poserSautsDeLigne(r.application!), {
        nom: 'jeu',
        source: 'jeu.humalis',
      });
      expect(projet.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);

      for (const [chemin, contenu] of projet.fichiers) {
        const dest = join(dossier, chemin);
        mkdirSync(join(dest, '..'), { recursive: true });
        if (typeof contenu === 'string') writeFileSync(dest, contenu, 'utf8');
        else writeFileSync(dest, Buffer.from(contenu.base64, 'base64'));
      }

      const ex = spawnSync(godot, ['--headless', '--path', dossier, '--quit-after', '5'], {
        encoding: 'utf8',
        timeout: 60_000,
      });
      const sortie = `${ex.stdout}\n${ex.stderr}`;
      expect(sortie).not.toContain('EVASION_COMMENTAIRE_GDSCRIPT');
      expect(sortie).not.toContain('EVASION_SOURCE_GDSCRIPT');
      expect(ex.status, sortie).toBe(0);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 60_000);

  it('un nom de source, un titre ou un chemin de modèle contenant des sauts de ligne/guillemets ne casse ni project.godot, ni export_presets.cfg, ni un .tscn', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-r410-g7-cfg-'));
    try {
      const source = `site :
    nom "Mon Jeu${REPERE_SAUT}permissions/record_audio=true"

page "jeu${REPERE_SAUT}#injection" :
    titre "Mon Jeu{saut de ligne}version/code=999999"
    scene "monde${REPERE_SAUT}#scene" de 320 par 240 avec description "Desc{saut de ligne}[autoload]{saut de ligne}Mal=\\"*res://mal.gd\\"" :
        rectangle a 10, 10 de 20 par 20 avec couleur "#336699"
`;
      const r = compiler(source);
      expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      const projet = genererProjetGodot(poserSautsDeLigne(r.application!), {
        nom: 'jeu',
        source: 'jeu.humalis\n[autoload]\nIntrus="*res://intrus.gd"',
      });

      const projectGodot = projet.fichiers.get('project.godot') as string;
      const exportPresets = projet.fichiers.get('export_presets.cfg') as string;
      expect(projectGodot).not.toMatch(/^\[autoload\]/m);
      expect(projectGodot).not.toContain('\r');
      expect(exportPresets).not.toMatch(/^permissions\/record_audio=true/m);
      expect(exportPresets).not.toMatch(/^version\/code=999999/m);
      expect(exportPresets).not.toContain('\r');

      // Vérifie aussi genererProgrammeGodot avec un nom de source contenant un retour à la ligne
      const progR = compiler(`programme :\n    afficher "ok"\n`);
      const prog = genererProgrammeGodot(progR.application!, {
        nom: 'prog',
        source: 'prog.humalis\n[autoload]\nIntrus="*res://intrus.gd"',
      });
      expect(prog.fichiers.get('project.godot')).not.toMatch(/^\[autoload\]/m);
      expect(prog.fichiers.get('programme.gd')).not.toMatch(/^\[autoload\]/m);

      // Vérifie aussi l'échappement de path=... dans texteSceneDuMorceau (.tscn)
      const tscn = texteSceneDuMorceau(
        'decor.hscene',
        {
          version: 1,
          formes: [{ g: 'mod', m: 'piege"\n[sub_resource type="GDScript" id="x"]\n#.glb.hmod', x: 0, y: 0, z: 0 }],
          modeles: [],
          terrains: [],
        },
        {
          matiere: () => undefined,
          reglagesTerrain: () => undefined,
          modele: (f) => `res://modeles/${f}`,
          terrain: (f) => `res://terrains/${f}.hterr`,
          avertir: () => {},
          quaternion: () => [0, 0, 0, 1],
          transformation: () => 'Transform3D(1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0)',
          couleur: () => 'Color(1, 1, 1, 1)',
        },
      );
      expect(tscn).not.toMatch(/^\[sub_resource type="GDScript"/m);

      // Et Godot 4.6 ouvre et exécute le projet généré sans erreur d'analyse de project.godot ni de principale.tscn
      for (const [chemin, contenu] of projet.fichiers) {
        const dest = join(dossier, chemin);
        mkdirSync(join(dest, '..'), { recursive: true });
        if (typeof contenu === 'string') writeFileSync(dest, contenu, 'utf8');
        else writeFileSync(dest, Buffer.from(contenu.base64, 'base64'));
      }
      const ex = spawnSync(godot, ['--headless', '--path', dossier, '--quit-after', '5'], {
        encoding: 'utf8',
        timeout: 60_000,
      });
      expect(ex.status, `${ex.stdout}\n${ex.stderr}`).toBe(0);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 60_000);

  it('essai négatif : un texte légitime avec accents, guillemets et {saut de ligne} dans la scène s’exécute normalement', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-r410-g7-sain-'));
    try {
      const r = compiler(`page "accueil-été" :
    titre "L'Épopée « Étoile »"
    scene "monde d'été" de 320 par 240 avec description "Ligne 1{saut de ligne}Ligne 2" :
        texte "Bonjour{saut de ligne}« monde » !" a 20, 30 avec couleur "#112233"
`);
      expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      const projet = genererProjetGodot(r.application!, { nom: 'etoile', source: 'etoile.humalis' });
      expect(projet.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      for (const [chemin, contenu] of projet.fichiers) {
        const dest = join(dossier, chemin);
        mkdirSync(join(dest, '..'), { recursive: true });
        if (typeof contenu === 'string') writeFileSync(dest, contenu, 'utf8');
        else writeFileSync(dest, Buffer.from(contenu.base64, 'base64'));
      }
      const ex = spawnSync(godot, ['--headless', '--path', dossier, '--quit-after', '5'], {
        encoding: 'utf8',
        timeout: 60_000,
      });
      expect(ex.status, `${ex.stdout}\n${ex.stderr}`).toBe(0);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 60_000);
});
