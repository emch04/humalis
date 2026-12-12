import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compiler } from '../../src/compilateur.js';
import { genererProgrammeCpp } from '../../src/cibles/unreal/cpp-logique.js';
import { compilerEtJouerMoteurUnreal } from './aide-unreal-cpp.js';

const COMPILATEUR_C = '/Applications/Xcode.app/Contents/Developer/Toolchains/XcodeDefault.xctoolchain/usr/bin/clang';
const COMPILATEUR_CPP = '/Applications/Xcode.app/Contents/Developer/Toolchains/XcodeDefault.xctoolchain/usr/bin/clang++';
const SDKROOT = '/Applications/Xcode.app/Contents/Developer/Platforms/MacOSX.platform/Developer/SDKs/MacOSX.sdk';

function compilerEtExecuterProgramme(src: string, args: string[] = [], cwd?: string) {
  const r = compiler(src);
  const errs = r.diagnostics.filter((d) => d.gravite === 'erreur');
  expect(errs).toEqual([]);
  const gen = genererProgrammeCpp(r.application!, { nom: 'mem_cpp', source: 'mem.humalis' });
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-r410-ue-mem-'));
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
        '-O1',
        '-g',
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
    const ex = spawnSync(exe, args, { encoding: 'utf8', cwd: cwd ?? dossier });
    return { code: ex.status, signal: ex.signal, stdout: ex.stdout, stderr: ex.stderr };
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

describe('revue 4.1.0 — Unreal, constat 6 : sûreté mémoire C++ sous ASan/UBSan (pile, octet nul, conversions flottant->entier/float)', () => {
  it('détruit et compare itérativement 50 000 niveaux imbriqués sans débordement de pile et borne en texte à 512 niveaux', () => {
    const src = `programme :
    variable dict_a = dictionnaire vide
    variable dict_b = dictionnaire vide
    variable idx = 0
    tant que idx est inferieur a 50000 :
        variable na = dictionnaire vide
        changer valeur de "k" dans na par dict_a
        changer dict_a par na
        variable nb = dictionnaire vide
        changer valeur de "k" dans nb par dict_b
        changer dict_b par nb
        changer idx par idx + 1
    variable pareils = dict_a est egal a dict_b
    afficher "EGAL={pareils}"
`;
    const r = compilerEtExecuterProgramme(src);
    expect(r.signal, r.stderr).toBeNull();
    expect(r.code, r.stderr).toBe(0);
    expect(r.stderr).not.toMatch(/AddressSanitizer|UndefinedBehaviorSanitizer|stack-overflow/i);
    expect(r.stdout).toContain('EGAL=vrai');
  }, 60_000);

  it('rejette tout octet nul (\\0) dans les chemins de fichiers et noms d’environnement et préserve \\0 dans les littéraux C++', () => {
    const dir = mkdtempSync(join(tmpdir(), 'humalis-r410-ue-nul-'));
    try {
      writeFileSync(join(dir, 'secret.env'), 'CLE_SECRETE=xyz', 'utf8');
      writeFileSync(join(dir, 'recu.json'), '{"nom":"secret.env\\u0000"}', 'utf8');
      writeFileSync(join(dir, "note d'été [1].txt"), 'contenu été [1]', 'utf8');
      const src = `programme :
    variable brut = ""
    lire le fichier "recu.json" dans brut
    variable recu = lire json de brut
    essayer :
        lire le fichier "{recu.nom}.txt" dans secret
        afficher "NUL_FICHIER_ACCEPTE:{secret}"
    si erreur :
        afficher "NUL_FICHIER_REFUSE:{raison}"
    essayer :
        si le fichier "{recu.nom}.txt" existe :
            afficher "NUL_EXISTE_ACCEPTE"
        sinon :
            afficher "NUL_EXISTE_FAUX"
    si erreur :
        afficher "NUL_EXISTE_REFUSE"
    lire le fichier "note d'été [1].txt" dans sain
    afficher "SAIN={sain}"
`;
      const r = compilerEtExecuterProgramme(src, [], dir);
      expect(r.signal, r.stderr).toBeNull();
      expect(r.code, r.stderr).toBe(0);
      expect(r.stdout).toContain('NUL_FICHIER_REFUSE');
      // La même phrase que les autres cibles.
      expect(r.stdout).toContain('le chemin « secret.env… » contient un caractère nul (U+0000) : il est refusé, il désignerait un autre fichier.');
      expect(r.stdout).not.toContain('CLE_SECRETE');
      expect(r.stdout).toContain('NUL_EXISTE_REFUSE');
      expect(r.stdout).toContain('SAIN=contenu été [1]');

      // Direct C++ : hm::environnement avec octet nul et ecrit_js sur >512 niveaux.
      const dossier = mkdtempSync(join(tmpdir(), 'humalis-r410-ue-env-'));
      try {
        const genEnv = genererProgrammeCpp(compiler(`programme :\n    afficher "OK"\n`).application!, { nom: 'env_nul', source: 'e.humalis' });
        for (const [chemin, contenu] of genEnv.fichiers) {
          const dest = join(dossier, chemin);
          mkdirSync(join(dest, '..'), { recursive: true });
          writeFileSync(dest, contenu, 'utf8');
        }
        writeFileSync(
          join(dossier, 'TestDirect.cpp'),
          `#include "HumalisValeur.h"
#include <iostream>
int main() {
    bool envRefuse = false;
    try {
        hm::environnement(hm::Valeur(std::string("PATH\\0INJECT", 11)));
    } catch (const hm::Erreur&) { envRefuse = true; }
    hm::Valeur prof(1);
    for (int i = 0; i < 600; ++i) prof = hm::Valeur(hm::Liste{prof});
    bool txtRefuse = false;
    try { hm::en_texte(prof); } catch (const hm::Erreur&) { txtRefuse = true; }
    std::cout << "ENV_REFUSE=" << (envRefuse ? 1 : 0) << "\\nTXT_REFUSE=" << (txtRefuse ? 1 : 0) << "\\n";
    return 0;
}
`,
          'utf8',
        );
        const objets: string[] = [];
        for (const [chemin] of genEnv.fichiers) {
          if (!chemin.endsWith('.c')) continue;
          const obj = join(dossier, `${chemin}.o`);
          spawnSync(COMPILATEUR_C, ['-std=c11', '-O1', '-I', join(dossier, 'maths'), '-c', join(dossier, chemin), '-o', obj], { encoding: 'utf8', env: { ...process.env, SDKROOT } });
          objets.push(obj);
        }
        const exe = join(dossier, 'envtest');
        const cc = spawnSync(COMPILATEUR_CPP, ['-std=c++20', '-O1', '-fsanitize=address,undefined', '-fno-sanitize-recover=all', '-I', dossier, join(dossier, 'HumalisExecution.cpp'), join(dossier, 'TestDirect.cpp'), ...objets, '-o', exe], { encoding: 'utf8', env: { ...process.env, SDKROOT } });
        expect(cc.status, cc.stderr).toBe(0);
        const ex = spawnSync(exe, [], { encoding: 'utf8' });
        expect(ex.signal, ex.stderr).toBeNull();
        expect(ex.status, ex.stderr).toBe(0);
        expect(ex.stdout).toContain('ENV_REFUSE=1');
        expect(ex.stdout).toContain('TXT_REFUSE=1');
      } finally {
        rmSync(dossier, { recursive: true, force: true });
      }

      // Littéral avec octet nul dans genererProgrammeCpp : ne tronque pas à "\\000".
      const ast = compiler(`programme :\n    afficher "abc"\n`).application!;
      const action = ast.programme!.corps[0] as { texte: { type: 'texte'; parties: { texte: string }[] } };
      action.texte.parties[0]!.texte = 'a\0b';
      const gen = genererProgrammeCpp(ast, { nom: 'lit_nul', source: 'nul.humalis' });
      expect(gen.fichiers.get('Programme.cpp')).toContain('std::string("a\\000b", 3)');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 60_000);

  it('évite tout comportement indéfini float-cast-overflow dans le moteur Unreal (masse/rayon/roues/gravité/intensité extrêmes)', () => {
    const code = `page "ubsan" :
    variable r = puissance de 10 par 100
    variable m = puissance de 10 par 100
    variable boule = fiche avec x 0 et y 5 et z 0
    variable auto = fiche avec x 4 et y 0 et z 0 et largeur 2 et hauteur 1,4 et profondeur 4 et rotation 0
    scene 3d "ubsan" de 800 par 500 avec description "Bornes flottants" et gravite r :
        sphere a boule.x, boule.y, boule.z de rayon r avec masse m et frottement r
        vehicule a auto.x, auto.y, auto.z avec modele "voiture.glb" et masse m et 4 roues de rayon 0,35
        lumiere a 0, 5, 0 avec intensite r et portee r
        plan a 0, 0, 0 de 10 par 10
    quand la page se charge :
        afficher "LANCE"
`;
    const pilote = String.raw`
#include "HumalisJeu.h"
#include "HumalisSauvegarde.h"
#include <iostream>

int main() {
	HumalisFaux::CreerSauvegardeFaux = []() -> USaveGame* { return NewObject<UHumalisSauvegarde>(); };
	AHumalisJeu* Jeu = new AHumalisJeu();
	Jeu->Monde = &HumalisFaux::MondeDefaut;
	Jeu->BeginPlay();
	Jeu->Tick(1.0f / 60.0f);
	Jeu->EndPlay(EEndPlayReason::Quit);
	delete Jeu;
	std::cout << "UBSAN_SAIN\n";
	return 0;
}
`;
    const r = compilerEtJouerMoteurUnreal(code, pilote, { nom: 'ubsan_ok', fichiers3d: new Map([['voiture.glb', Buffer.from('{"asset":{"version":"2.0"}}').toString('base64')]]) });
    expect(r.signal, r.stderr).toBeNull();
    expect(r.code, r.stderr).toBe(0);
    expect(r.stderr).not.toMatch(/UndefinedBehaviorSanitizer|runtime error/i);
    expect(r.stdout).toContain('UBSAN_SAIN');
  }, 120_000);
});
