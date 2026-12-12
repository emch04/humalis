import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ARENE_3D } from '../aide-unreal.js';
import { compiler } from '../../src/compilateur.js';
import { genererProgrammeCpp } from '../../src/cibles/unreal/cpp-logique.js';
import { genererProjetUnreal } from '../../src/cibles/unreal/projet.js';
import { compilerEtJouerMoteurUnreal } from './aide-unreal-cpp.js';

const COMPILATEUR_C = '/Applications/Xcode.app/Contents/Developer/Toolchains/XcodeDefault.xctoolchain/usr/bin/clang';
const COMPILATEUR_CPP = '/Applications/Xcode.app/Contents/Developer/Toolchains/XcodeDefault.xctoolchain/usr/bin/clang++';
const SDKROOT = '/Applications/Xcode.app/Contents/Developer/Platforms/MacOSX.platform/Developer/SDKs/MacOSX.sdk';

describe('revue 4.1.0 — Unreal, constat 4 : traces noter en Shipping, identifiants/jetons dans --serveur et avertissement http/ws distant', () => {
  it('désactive hm::noter quand UE_BUILD_SHIPPING=1 est actif', () => {
    const src = `programme :
    variable secret = "jeton-debug-prive"
    noter "Verification shipping"
    noter secret
    afficher "PRET"
`;
    const r = compiler(src);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const gen = genererProgrammeCpp(r.application!, { nom: 'test_shipping', source: 'shipping.humalis' });
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-r410-ue-ship-'));
    try {
      const objets: string[] = [];
      for (const [chemin, contenu] of gen.fichiers) {
        const dest = join(dossier, chemin);
        mkdirSync(join(dest, '..'), { recursive: true });
        writeFileSync(dest, contenu, 'utf8');
      }
      for (const [chemin] of gen.fichiers) {
        if (!chemin.endsWith('.c')) continue;
        const obj = join(dossier, `${chemin}.o`);
        const cc = spawnSync(
          COMPILATEUR_C,
          ['-std=c11', '-O1', '-I', join(dossier, 'maths'), '-c', join(dossier, chemin), '-o', obj],
          { encoding: 'utf8', env: { ...process.env, SDKROOT } },
        );
        expect(cc.status, cc.stderr).toBe(0);
        objets.push(obj);
      }
      const exe = join(dossier, 'prog');
      const comp = spawnSync(
        COMPILATEUR_CPP,
        [
          '-std=c++20',
          '-DUE_BUILD_SHIPPING=1',
          '-fsanitize=address,undefined',
          '-fno-sanitize-recover=all',
          '-I',
          dossier,
          join(dossier, 'HumalisExecution.cpp'),
          join(dossier, 'Programme.cpp'),
          ...objets,
          '-o',
          exe,
        ],
        { encoding: 'utf8', env: { ...process.env, SDKROOT } },
      );
      expect(comp.status, comp.stderr).toBe(0);
      const ex = spawnSync(exe, [], { encoding: 'utf8' });
      expect(ex.status, ex.stderr).toBe(0);
      expect(ex.stdout).toContain('PRET');
      expect(ex.stderr).not.toContain('jeton-debug-prive');
      expect(ex.stderr).not.toContain('Verification shipping');
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 60_000);

  it('refuse --cible unreal --serveur avec identifiants (user:pass@), query (?...) ou fragment (#...)', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-r410-ue-cli-'));
    try {
      const source = join(dossier, 'arene.humalis');
      writeFileSync(source, ARENE_3D, 'utf8');
      for (const mauvais of [
        'https://admin:motdepasse@jeux.exemple.fr',
        'https://jeux.exemple.fr/?jeton=secret',
        'https://jeux.exemple.fr/#fragment',
        'https:jeux.exemple.fr',
        ' https://jeux.exemple.fr',
        'https://jeux.exemple.fr ',
        'https://jeux.\nexemple.fr',
        'https://jeux.exemple.fr/a\tb',
        'https://jeux.exemple.fr/"x',
        'ftp://jeux.exemple.fr',
        'https://',
      ]) {
        const sortie = join(dossier, 'sortie');
        const ex = spawnSync(
          process.execPath,
          ['dist/cli.js', 'compile', source, '--cible', 'unreal', '--sans-importer', '--serveur', mauvais, '--sortie', sortie],
          { encoding: 'utf8', cwd: join(import.meta.dirname, '../..') },
        );
        expect(ex.status, `${mauvais} -> stdout:${ex.stdout} stderr:${ex.stderr}`).toBe(2);
      }

      // Essai négatif : une URL https:// légitime (y compris port et chemin) est acceptée.
      const sortieOk = join(dossier, 'sortie_ok');
      const ok = spawnSync(
        process.execPath,
        ['dist/cli.js', 'compile', source, '--cible', 'unreal', '--sans-importer', '--serveur', 'https://jeux.exemple.fr:8443/scène', '--sortie', sortieOk],
        { encoding: 'utf8', cwd: join(import.meta.dirname, '../..') },
      );
      expect(ok.status, ok.stderr).toBe(0);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 60_000);

  it('avertit à la compilation et à l’exécution si le serveur des salons est en http:// ou ws:// hors localhost', () => {
    const r = compiler(ARENE_3D);
    const gen = genererProjetUnreal(r.application!, {
      nom: 'arene_clair',
      source: 'arene.humalis',
      serveur: 'http://jeux.exemple.fr:3000',
    });
    expect(
      gen.diagnostics.some((d) => d.gravite === 'avertissement' && /chiffrée|https:\/\//i.test(d.message)),
    ).toBe(true);

    // Essai négatif : localhost en http:// n'émet pas l'avertissement de serveur distant en clair.
    const genLocal = genererProjetUnreal(r.application!, {
      nom: 'arene_local',
      source: 'arene.humalis',
      serveur: 'http://127.0.0.1:3000',
    });
    expect(
      genLocal.diagnostics.some((d) => d.gravite === 'avertissement' && /chiffrée|https:\/\//i.test(d.message)),
    ).toBe(false);

    // Avertissement C++ au démarrage d'un salon sur ws:// distant en Development (HUMALIS_SERVEUR).
    const pilote = String.raw`
#include "HumalisJeu.h"
#include "HumalisSauvegarde.h"
#include <cstdlib>
#include <iostream>

int main() {
	setenv("HUMALIS_SERVEUR", "ws://distant.exemple.fr:3000", 1);
	HumalisFaux::CreerSauvegardeFaux = []() -> USaveGame* { return NewObject<UHumalisSauvegarde>(); };
	HumalisFaux::AuConnecterSocket = [](HumalisFaux::SocketFaux& S) { S.ConnecteEvt.Broadcast(); };
	HumalisFaux::AuEnvoyerSocket = [](HumalisFaux::SocketFaux& S, const FString& T) {
		if (T.Contains("\"entrer\"")) S.MessageEvt.Broadcast("{\"t\":\"entre\",\"jeton\":\"j1\",\"code\":\"ABC\",\"cadence\":20}");
	};
	AHumalisJeu* Jeu = new AHumalisJeu();
	Jeu->Monde = &HumalisFaux::MondeDefaut;
	Jeu->BeginPlay();
	Jeu->Tick(1.0f / 60.0f);
	for (const auto& L : HumalisFaux::Journaux) std::cout << L << "\n";
	Jeu->EndPlay(EEndPlayReason::Quit);
	delete Jeu;
	return 0;
}
`;
    const run = compilerEtJouerMoteurUnreal(ARENE_3D, pilote, { nom: 'arene_ws_clair', serveur: 'https://jeux.exemple.fr' });
    expect(run.signal, run.stderr).toBeNull();
    expect(run.code, run.stderr).toBe(0);
    expect(run.stdout).toMatch(/Warning:.*non chiffrée/i);
  }, 120_000);
});
