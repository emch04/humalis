import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compiler } from '../../src/compilateur.js';
import { genererProjetGodot } from '../../src/cibles/godot/projet.js';

const godot = process.env.HUMALIS_GODOT ?? process.env.GODOT ?? 'godot';

describe('revue 4.1.0 — Godot, constat 8 : injection dans publier.sh et publier.ps1 via HUMALIS_VERSION et HUMALIS_NUMERO', () => {
  it('refuse une HUMALIS_VERSION qui injecte une section [autoload] dans override.cfg ou un HUMALIS_NUMERO qui injecte une commande sed dans export_presets.cfg', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-r410-g8-'));
    try {
      const r = compiler(`page "jeu" :
    titre "Jeu"
    scene "monde" de 320 par 240 avec description "Jeu" :
        rectangle a 10, 10 de 20 par 20 avec couleur "#336699"
`);
      const projet = genererProjetGodot(r.application!, { nom: 'jeu', source: 'jeu.humalis' });
      for (const [chemin, contenu] of projet.fichiers) {
        const dest = join(dossier, chemin);
        mkdirSync(join(dest, '..'), { recursive: true });
        if (typeof contenu === 'string') writeFileSync(dest, contenu, 'utf8');
        else writeFileSync(dest, Buffer.from(contenu.base64, 'base64'));
      }

      // Un script témoin pour prouver qu'une section [autoload] injectée dans override.cfg s'exécuterait dans le vrai Godot 4.6
      writeFileSync(
        join(dossier, 'intrus_override.gd'),
        `extends Node\nfunc _ready() -> void:\n\tprint("COMPROMIS_OVERRIDE_AUTOLOAD")\n`,
      );
      // Un relais autour du vrai Godot qui lance une image de la scène pendant l'étape d'export (comme un export/aperçu réel qui relit override.cfg + export_presets.cfg)
      const lanceurGodot = join(dossier, 'godot-temoin.sh');
      writeFileSync(
        lanceurGodot,
        `#!/bin/sh
if [ -f override.cfg ]; then cp override.cfg vu-override.cfg; fi
cp export_presets.cfg vu-export-presets.cfg
if [ "\${4:-}" = "--export-debug" ] || [ "\${4:-}" = "--export-release" ]; then
  "${godot}" --headless --path . --quit-after 3 > vu-godot.txt 2>&1 || true
  mkdir -p "$(dirname "$6")" && touch "$6"
  exit 0
fi
exec "${godot}" "$@"
`,
        { mode: 0o755 },
      );

      // 1) Injection dans override.cfg via HUMALIS_VERSION
      const versionHostile = '1.0.0"\n\n[autoload]\n\nIntrus="*res://intrus_override.gd';
      const resVersion = spawnSync('sh', [join(dossier, 'publier.sh'), 'android'], {
        cwd: dossier,
        encoding: 'utf8',
        env: { ...process.env, GODOT: lanceurGodot, HUMALIS_VERSION: versionHostile },
        timeout: 60_000,
      });
      const traceGodot = existsSync(join(dossier, 'vu-godot.txt')) ? readFileSync(join(dossier, 'vu-godot.txt'), 'utf8') : '';
      expect(traceGodot).not.toContain('COMPROMIS_OVERRIDE_AUTOLOAD');
      expect(existsSync(join(dossier, 'vu-override.cfg'))).toBe(false);
      expect(resVersion.status).toBe(2);

      // 2) Injection de commande sed dans export_presets.cfg via HUMALIS_NUMERO (active permissions/internet=true sur un jeu hors-ligne !)
      const numeroHostile = '1/;s/permissions\\/internet=false/permissions\\/internet=true';
      const resNumero = spawnSync('sh', [join(dossier, 'publier.sh'), 'android'], {
        cwd: dossier,
        encoding: 'utf8',
        env: { ...process.env, GODOT: lanceurGodot, HUMALIS_NUMERO: numeroHostile },
        timeout: 60_000,
      });
      const presetsVus = existsSync(join(dossier, 'vu-export-presets.cfg')) ? readFileSync(join(dossier, 'vu-export-presets.cfg'), 'utf8') : '';
      expect(presetsVus).not.toContain('permissions/internet=true');
      expect(resNumero.status).toBe(2);

      // 3) publier.ps1 valide aussi HUMALIS_VERSION et HUMALIS_NUMERO avec ancrage de fin stricte (\z)
      const ps1 = projet.fichiers.get('publier.ps1') as string;
      expect(ps1).toContain('HUMALIS_VERSION');
      expect(ps1).toContain('\\z');
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 90_000);

  it('essai négatif : publier.sh accepte HUMALIS_VERSION=1.2.3-rc.1 et HUMALIS_NUMERO=42 légitimes', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-r410-g8-sain-'));
    try {
      const r = compiler(`page "jeu" :
    titre "Jeu"
    scene "monde" de 320 par 240 avec description "Jeu" :
        rectangle a 10, 10 de 20 par 20 avec couleur "#336699"
`);
      const projet = genererProjetGodot(r.application!, { nom: 'jeu', source: 'jeu.humalis' });
      for (const [chemin, contenu] of projet.fichiers) {
        const dest = join(dossier, chemin);
        mkdirSync(join(dest, '..'), { recursive: true });
        if (typeof contenu === 'string') writeFileSync(dest, contenu, 'utf8');
        else writeFileSync(dest, Buffer.from(contenu.base64, 'base64'));
      }
      const faux = join(dossier, 'faux-godot.sh');
      writeFileSync(
        faux,
        '#!/bin/sh\nif [ "$5" = "Android" ]; then cp override.cfg vu-override.cfg; cp export_presets.cfg vu-presets.cfg; mkdir -p "$(dirname "$6")" && touch "$6"; fi\nexit 0\n',
        { mode: 0o755 },
      );
      const res = spawnSync('sh', [join(dossier, 'publier.sh'), 'android'], {
        cwd: dossier,
        encoding: 'utf8',
        env: { ...process.env, GODOT: faux, HUMALIS_VERSION: '1.2.3-rc.1', HUMALIS_NUMERO: '42' },
      });
      expect(res.status, res.stderr).toBe(0);
      expect(readFileSync(join(dossier, 'vu-override.cfg'), 'utf8')).toContain('config/version="1.2.3-rc.1"');
      expect(readFileSync(join(dossier, 'vu-presets.cfg'), 'utf8')).toContain('version/code=42');
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });
});
