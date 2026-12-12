import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compiler } from '../../src/compilateur.js';
import { genererProjetGodot } from '../../src/cibles/godot/projet.js';

const godot = process.env.HUMALIS_GODOT ?? process.env.GODOT ?? 'godot';
const cli = new URL('../../dist/cli.js', import.meta.url).pathname;
const sourceSalon = readFileSync(new URL('../../exemples/jeux/salon/salon.humalis', import.meta.url), 'utf8');

describe('revue 4.1.0 — Godot, constat 12 : avertissement sur les connexions --serveur non chiffrées (http:// / ws://) et validation stricte de l’adresse', () => {
  it('émet un avertissement à la compilation, à la publication et à l’exécution dans Godot pour un serveur http:// non local, et refuse les URL avec identifiants ou mal formées', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-r410-g12-'));
    try {
      const r = compiler(sourceSalon);
      expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);

      // 1) genererProjetGodot avertit sur http:// distant, mais pas sur https:// ni sur http://127.0.0.1 ou http://localhost
      const distantClair = genererProjetGodot(r.application!, {
        nom: 'arene',
        source: 'salon.humalis',
        serveur: 'http://salon.exemple.org:3000',
      });
      expect(distantClair.diagnostics.some((d) => d.gravite === 'avertissement' && /chiffr|https:\/\//i.test(d.message))).toBe(true);

      const distantChiffre = genererProjetGodot(r.application!, {
        nom: 'arene',
        source: 'salon.humalis',
        serveur: 'https://salon.exemple.org',
      });
      expect(distantChiffre.diagnostics).toEqual([]);

      const localClair = genererProjetGodot(r.application!, {
        nom: 'arene',
        source: 'salon.humalis',
        serveur: 'http://127.0.0.1:4993',
      });
      expect(localClair.diagnostics).toEqual([]);

      // 2) En ligne de commande, une URL mal formée ou portant des identifiants user:pass@ est refusée (code 2)
      writeFileSync(join(dossier, 'salon.humalis'), sourceSalon);
      for (const mauvaise of [
        'http://admin:secret@salon.exemple.org',
        'https://salon.exemple.org?jeton=secret',
        'https://salon.exemple.org#frag',
        'http://hote"invalide',
      ]) {
        const res = spawnSync(
          process.execPath,
          [cli, 'compile', 'salon.humalis', '--cible', 'godot', '--sans-importer', '--serveur', mauvaise, '--sortie', join(dossier, 'refus')],
          { cwd: dossier, encoding: 'utf8', timeout: 30_000 },
        );
        expect(res.status, `L'adresse ${mauvaise} aurait dû être refusée`).toBe(2);
      }

      // 3) publier.sh refuse une version publiée dont humalis_salons.gd pointe vers http:// (localhost compris) ; l'essai l'accepte
      const projPub = join(dossier, 'proj-clair');
      for (const [chemin, contenu] of distantClair.fichiers) {
        const dest = join(projPub, chemin);
        mkdirSync(join(dest, '..'), { recursive: true });
        if (typeof contenu === 'string') writeFileSync(dest, contenu, 'utf8');
        else writeFileSync(dest, Buffer.from(contenu.base64, 'base64'));
      }
      const fauxGodot = join(projPub, 'faux-godot.sh');
      writeFileSync(
        fauxGodot,
        '#!/bin/sh\nif [ "$4" = "--export-release" ] || [ "$4" = "--export-debug" ]; then mkdir -p "$(dirname "$6")" && touch "$6"; fi\nexit 0\n',
        { mode: 0o755 },
      );
      const publier = (env: Record<string, string> = {}) =>
        spawnSync('sh', [join(projPub, 'publier.sh'), 'web'], { cwd: projPub, encoding: 'utf8', env: { ...process.env, GODOT: fauxGodot, HUMALIS_DEBOGAGE: '', ...env } });
      const script = readFileSync(join(projPub, 'humalis_salons.gd'), 'utf8');
      for (const adresse of ['http://salon.exemple.org:3000', 'http://localhost:3000', 'http://127.0.0.1:4993', 'HTTP://salon.exemple.org', 'ws://salon.exemple.org']) {
        writeFileSync(join(projPub, 'humalis_salons.gd'), script.replace(/^const SERVEUR := ".*"$/m, `const SERVEUR := "${adresse}"`));
        const refus = publier();
        expect(refus.status, adresse).toBe(2);
        expect(refus.stderr, adresse).toContain("Le jeu n'est pas publié");
        expect(existsSync(join(projPub, 'exports/web/index.html')), adresse).toBe(false);
        const essai = publier({ HUMALIS_DEBOGAGE: '1' });
        expect(essai.status, `${adresse} ${essai.stderr}`).toBe(0);
        rmSync(join(projPub, 'exports'), { recursive: true, force: true });
      }
      writeFileSync(join(projPub, 'humalis_salons.gd'), script.replace(/^const SERVEUR := ".*"$/m, 'const SERVEUR := "https://salon.exemple.org"'));
      const chiffre = publier();
      expect(chiffre.status, chiffre.stderr).toBe(0);
      expect(chiffre.stderr).not.toContain('http://');

      // publier.ps1 fait de même (PowerShell, quand il est installé : HUMALIS_PWSH)
      const pwsh = process.env.HUMALIS_PWSH;
      if (pwsh) {
        const publierPs1 = (env: Record<string, string> = {}) =>
          spawnSync(pwsh, ['-NoProfile', '-File', join(projPub, 'publier.ps1'), 'web'], { cwd: projPub, encoding: 'utf8', env: { ...process.env, GODOT: fauxGodot, HUMALIS_DEBOGAGE: '', ...env } });
        rmSync(join(projPub, 'exports'), { recursive: true, force: true });
        expect(publierPs1().status).toBe(0);
        rmSync(join(projPub, 'exports'), { recursive: true, force: true });
        for (const adresse of ['http://localhost:3000', 'HTTP://salon.exemple.org']) {
          writeFileSync(join(projPub, 'humalis_salons.gd'), script.replace(/^const SERVEUR := ".*"$/m, `const SERVEUR := "${adresse}"`));
          const refus = publierPs1();
          expect(refus.status, `${refus.stdout}${refus.stderr}`).toBe(2);
          expect(refus.stderr).toContain("Le jeu n'est pas publié");
          expect(existsSync(join(projPub, 'exports/web/index.html'))).toBe(false);
          expect(publierPs1({ HUMALIS_DEBOGAGE: '1' }).status).toBe(0);
          rmSync(join(projPub, 'exports'), { recursive: true, force: true });
        }
      }
      writeFileSync(join(projPub, 'humalis_salons.gd'), script);

      // 4) À l'exécution dans Godot 4.6, humalis_salons.gd émet un WARNING explicite sur une adresse ws:// distante non chiffrée
      writeFileSync(
        join(projPub, 'test_clair.gd'),
        `extends SceneTree
const S = preload("res://humalis_salons.gd")
func _initialize() -> void:
\tvar noeud := Node.new()
\troot.add_child(noeud)
\tvar s := S.new(noeud)
\tvar url := s._adresse("arene")
\tprint("URL_CLAIRE ", url)
\ts.fermer()
func _process(_d: float) -> bool:
\treturn true
`,
      );
      const ex = spawnSync(godot, ['--headless', '--path', projPub, '-s', 'res://test_clair.gd'], {
        encoding: 'utf8',
        timeout: 30_000,
      });
      const sortieGodot = `${ex.stdout}\n${ex.stderr}`;
      expect(sortieGodot).toContain('URL_CLAIRE ws://salon.exemple.org:3000/humalis/salons/arene');
      expect(sortieGodot).toMatch(/WARNING:.*(non chiffr|https:\/\/|wss:\/\/)/i);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 90_000);
});
