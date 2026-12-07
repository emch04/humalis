/**
 * Revue 4.0.0 — les trois ponts JNI produits pour Android (`physique_jni.cpp`, `textures_jni.cpp`, `son_jni.c`) :
 * chaînes nulles, tableaux nuls ou trop courts, pointeur `HPMonde *` nul, échecs d'allocation JNI
 * (`GetStringUTFChars`, `Get*ArrayElements`, `NewByteArray` rendant nul sous pression mémoire) et autonomie de
 * compilation C11 de `son_jni.c`.
 */
import { spawnSync } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SON_H, SON_JNI_C } from '../../src/cibles/commun/son-natif.js';
import { creerKtx2Rgba8 } from '../../src/medias/ktx2.js';
import { clang, dossierConstruction, ecrire, faute, inclureJni, lancer, rapport } from './aide-natif.js';
import { construirePhysique, construireSon, construireTextures } from './bancs-natifs.js';

const pret = clang() !== null && inclureJni() !== null;
let bancPhysique = '';
let bancTextures = '';
let bancSon = '';
let ktx2Valide = '';
let numero = 0;
const fichiersEcrits: string[] = [];

function scenarioPhysique(texte: string, env?: Record<string, string>) {
  const chemin = join(dossierConstruction(), `jni-physique-${process.pid}-${numero++}.txt`);
  writeFileSync(chemin, texte);
  fichiersEcrits.push(chemin);
  return lancer(bancPhysique, [chemin], { env });
}

describe.skipIf(!pret)('revue 4.0.0 — ponts JNI (physique, textures, son) sous AddressSanitizer', { timeout: 120_000 }, () => {
  beforeAll(async () => {
    bancPhysique = await construirePhysique();
    bancTextures = await construireTextures();
    bancSon = await construireSon();
    ktx2Valide = join(dossierConstruction(), `jni-rgba8-${process.pid}.ktx2`);
    writeFileSync(ktx2Valide, creerKtx2Rgba8(4, 4, new Uint8Array(64).fill(42)));
    fichiersEcrits.push(ktx2Valide);
  }, 30 * 60_000);

  // Les fichiers écrits par les essais partent à la fin.
  afterAll(() => {
    for (const chemin of fichiersEcrits) rmSync(chemin, { force: true });
  });

  describe('physique_jni.cpp', () => {
    it('chaînes nulles, tableaux nuls, tableaux trop courts et monde nul sont refusés sans faute JNI ni déréférencement nul', () => {
      const cas = [
        'modele-cle-nulle', 'modele-points-nuls', 'modele-indices-nuls',
        'terrain-cle-nulle', 'terrain-hauteurs-nulles',
        'forme-modele-nul', 'forme-nombres-nuls', 'forme-nombres-courts',
        'orientation-nulle', 'orientation-courte',
        'camera-nulle', 'camera-courte',
        'corps-nul', 'corps-court',
        'rayon-nul', 'rayon-court',
        'monde-nul',
      ];
      for (const c of cas) {
        const r = scenarioPhysique(`jni-invalide ${c}\n`);
        expect(faute(r.sortie), `${c}\n${rapport(r)}`).toBeNull();
        expect(r.code, `${c}\n${rapport(r)}`).toBe(0);
      }
    });

    it('un échec d’allocation de GetStringUTFChars ou Get*ArrayElements (OOM) ne plante pas et ne passe pas nul à Release*', () => {
      for (const env of [{ JF_OOM_STRING: '1' }, { JF_OOM_ARRAY: '1' }]) {
        for (const c of ['modele-valide', 'terrain-valide', 'forme-valide', 'zones-valide']) {
          const r = scenarioPhysique(`jni-invalide ${c}\n`, env);
          expect(faute(r.sortie), `${c} ${JSON.stringify(env)}\n${rapport(r)}`).toBeNull();
          expect(r.code, `${c} ${JSON.stringify(env)}\n${rapport(r)}`).toBe(0);
        }
      }
    });
  });

  describe('textures_jni.cpp', () => {
    it('entrée nulle, infos nulles ou trop courtes, échec de NewByteArray ou GetByteArrayElements ne font pas planter ART', () => {
      for (const [cas, env] of [
        ['entree-nulle', undefined],
        ['infos-nulles', undefined],
        ['infos-court', undefined],
        ['valide', { JF_TAS_MAX: '10' }],
        ['valide', { JF_OOM_ARRAY: '1' }],
      ] as const) {
        const r = lancer(bancTextures, ['jni-invalide', cas, ktx2Valide], { env });
        expect(faute(r.sortie), `${cas} ${JSON.stringify(env ?? {})}\n${rapport(r)}`).toBeNull();
        expect(r.code, `${cas} ${JSON.stringify(env ?? {})}\n${rapport(r)}`).toBe(0);
      }
    });
  });

  describe('son_jni.c', () => {
    it('son_jni.c compile seul en C11 standard avec jni.h (sans contournement pour NULL)', () => {
      const jni = inclureJni()!;
      const dossier = join(dossierConstruction(), 'son-jni-seul');
      ecrire(join(dossier, 'son_humalis.h'), SON_H);
      ecrire(join(dossier, 'son_jni.c'), SON_JNI_C);
      const r = spawnSync('clang', ['-std=c11', '-fsyntax-only', '-I', dossier, '-I', jni, join(dossier, 'son_jni.c')], { encoding: 'utf8' });
      const msg = `${r.stdout}${r.stderr}`.split('\n').filter((l) => !/xcrun_db/.test(l)).join('\n');
      expect(r.status, msg).toBe(0);
    }, 60_000);

    it('chaînes nulles, tableau nul, et OOM sur GetStringUTFChars / GetByteArrayElements ne font pas planter ART', () => {
      for (const [cas, env] of [
        ['connu-nul', undefined],
        ['donnees-nom-nul', undefined],
        ['donnees-octets-nuls', undefined],
        ['source-nul', undefined],
        ['ponctuel-nul', undefined],
        ['valide', { JF_OOM_STRING: '1' }],
        ['valide', { JF_OOM_ARRAY: '1' }],
      ] as const) {
        const r = lancer(bancSon, ['jni-invalide', cas], { env });
        expect(faute(r.sortie), `${cas} ${JSON.stringify(env ?? {})}\n${rapport(r)}`).toBeNull();
        expect(r.code, `${cas} ${JSON.stringify(env ?? {})}\n${rapport(r)}`).toBe(0);
      }
    });
  });
});
