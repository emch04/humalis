import { describe, it, expect, beforeAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { creerClesDeSignature, signerMicrologiciel, signerMicrologicielHybride, verifierHmup, LONGUEUR_ENTETE_HMUP, type RaisonDuRefusHmup } from '../src/embarque/signature.js';
import { fichiersMldsa, HMUP_C, OPENSSL_CLI_C, VERSION_MLDSA_NATIVE } from '../src/embarque/mise-a-jour-carte.js';
import { dossierDEssai } from './aide-installation.js';

// Le C de la carte (le même que carte-esp32.c et carte-simulee.c) compilé sur cette machine, avec AddressSanitizer et
// UBSan : lecture des clés, de l'en-tête, anti-retour, ECDSA (par openssl, comme la carte simulée) et ML-DSA-65 (par
// mldsa-native, comme la carte). Chaque fichier piégé est jugé par le C et par signature.ts : le même verdict, la même
// raison (fuzzing différentiel).

const racine = dossierDEssai('mise-a-jour-carte');
mkdirSync(racine, { recursive: true });
const cc = spawnSync('cc', ['--version']).status === 0;
const openssl = spawnSync('openssl', ['version']).status === 0;

const RAISONS: (RaisonDuRefusHmup | 'accepte')[] = ['accepte', 'format', 'version-du-format', 'algorithme', 'cle-inconnue', 'longueur', 'version-ancienne', 'deja-installee', 'signature-ecdsa', 'signature-ml-dsa', 'cle-classique-seule'];

const JUGE_C = String.raw`
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <sys/stat.h>
#include <sys/wait.h>
static bool hcs_relire(const char *cle, void *valeur, size_t *n) { (void)cle; (void)valeur; (void)n; return false; }
static void hcs_garder(const char *cle, const void *valeur, size_t n, bool secret) { (void)cle; (void)valeur; (void)n; (void)secret; }
#define HM_EN_MEMOIRE 1
${OPENSSL_CLI_C}
${HMUP_C}
static uint8_t *lire(const char *chemin, size_t *n) {
  FILE *f = fopen(chemin, "rb");
  if (!f) return NULL;
  fseek(f, 0, SEEK_END);
  long t = ftell(f);
  fseek(f, 0, SEEK_SET);
  uint8_t *o = malloc(t > 0 ? (size_t)t : 1);
  *n = fread(o, 1, (size_t)t, f);
  fclose(f);
  return o;
}
/* juge <clé.txt> <version gardée> <fichier>… : une ligne par fichier, « code raison ». */
int main(int argc, char **argv) {
  size_t n = 0;
  char raison[300];
  uint8_t *texte = lire(argv[1], &n);
  char *cle = calloc(1, n + 1);
  memcpy(cle, texte, n);
  HmCles *c = malloc(sizeof *c);
  int r = hm_lire_cles(cle, c, raison, sizeof raison);
  if (r) { printf("%d %s\n", r, raison); free(c); free(cle); free(texte); return 0; }
  uint32_t gardee = (uint32_t)strtoul(argv[2], NULL, 10);
  for (int i = 3; i < argc; i++) {
    uint8_t *f = lire(argv[i], &n);
    uint32_t version = 0;
    raison[0] = 0;
    r = hm_verifier_en_memoire(f, n, c, gardee, &version, raison, sizeof raison);
    printf("%d %lu %s\n", r, (unsigned long)(r ? 0 : version), raison);
    free(f);
  }
  printf("tas %zu\n", hm_mldsa_tas_max());
  free(c);
  free(cle);
  free(texte);
  return 0;
}
`;

describe.skipIf(!cc || !openssl)('le C de la mise à jour hybride, sur cette machine', () => {
  const dossier = mkdtempSync(join(racine, 'juge-'));
  const juge = join(dossier, 'juge');
  const cles = join(dossier, 'cles');
  let privee = '';
  let priveeMlDsa = '';
  let publique = '';
  beforeAll(() => {
    for (const [chemin, contenu] of fichiersMldsa()) {
      mkdirSync(join(dossier, chemin, '..'), { recursive: true });
      writeFileSync(join(dossier, chemin), contenu);
    }
    writeFileSync(join(dossier, 'juge.c'), JUGE_C);
    const r = spawnSync('cc', ['-std=gnu11', '-O1', '-g', '-Wall', '-Wextra', '-Wno-unused-function', '-Werror', '-fsanitize=address,undefined', '-fno-sanitize-recover=all', '-I', dossier, '-o', juge, join(dossier, 'juge.c'), join(dossier, 'hm-mldsa.c')], { encoding: 'utf8' });
    expect(r.status, r.stderr).toBe(0);
    creerClesDeSignature(cles);
    privee = readFileSync(join(cles, 'cle-privee.pem'), 'utf8');
    priveeMlDsa = readFileSync(join(cles, 'cle-privee-ml-dsa.pem'), 'utf8');
    publique = readFileSync(join(cles, 'cle-publique.pem'), 'utf8');
  }, 120_000);

  /** Juge des fichiers par le C ; rend une ligne par fichier. */
  const juger = (fichiers: Buffer[], gardee = 0, texteCle = publique) => {
    const d = mkdtempSync(join(dossier, 'lot-'));
    writeFileSync(join(d, 'cle.txt'), texteCle);
    const chemins = fichiers.map((f, i) => {
      writeFileSync(join(d, `${i}.bin`), f);
      return join(d, `${i}.bin`);
    });
    const r = spawnSync(juge, [join(d, 'cle.txt'), String(gardee), ...chemins], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    expect(r.status, r.stderr.slice(-3000)).toBe(0);
    return r.stdout.trim().split('\n');
  };
  const code = (ligne: string) => RAISONS[Number(ligne.split(' ')[0])];

  it(`compile mldsa-native ${VERSION_MLDSA_NATIVE} et la carte sans avertissement ; une bonne mise à jour passe`, () => {
    const signe = signerMicrologicielHybride(Buffer.alloc(20_000, 0x33), { privee, priveeMlDsa, version: 5 });
    const [ligne, tas] = juger([signe], 4);
    expect(ligne).toBe('0 5 ');
    // Les grandes structures de ML-DSA sur le tas : environ 10 ko, au lieu de 40 ko de pile.
    const octets = Number(tas!.split(' ')[1]);
    expect(octets).toBeGreaterThan(8000);
    expect(octets).toBeLessThan(16000);
  });

  it('chaque signature retirée ou fausse seule, une version plus ancienne, un en-tête réécrit : refusés, comme signature.ts', () => {
    const fw = Buffer.alloc(3000, 0x5a);
    const signe = signerMicrologicielHybride(fw, { privee, priveeMlDsa, version: 9 });
    const L = LONGUEUR_ENTETE_HMUP;
    const piege = (f: (b: Buffer) => Buffer | void) => {
      const b = Buffer.from(signe);
      return f(b) ?? b;
    };
    const fichiers: [string, Buffer, number][] = [
      ['signature-ml-dsa', piege((b) => b.fill(0, b.length - 3309)), 0],
      ['longueur', signe.subarray(0, signe.length - 3309), 0],
      ['signature-ecdsa', piege((b) => b.fill(0, L + fw.length, L + fw.length + 64)), 0],
      ['longueur', Buffer.concat([signe.subarray(0, L + fw.length), signe.subarray(L + fw.length + 64)]), 0],
      ['version-ancienne', signe, 10],
      ['deja-installee', signe, 9],
      ['signature-ecdsa', piege((b) => void b.writeUInt32BE(12, 8)), 9],
      ['format', piege((b) => void b.write('XMUP', 0, 'latin1')), 0],
      ['version-du-format', piege((b) => void (b[4] = 2)), 0],
      ['algorithme', piege((b) => void (b[31] = 1)), 0],
      ['cle-inconnue', piege((b) => void b.fill(0, 34, 46)), 0],
      // Un octet du micrologiciel changé : la première signature vérifiée (ECDSA) tombe déjà.
      ['signature-ecdsa', piege((b) => void (b[L + 10]! ^= 1)), 0],
      ['format', signerMicrologiciel(fw, privee), 0],
    ];
    for (const [attendu, f, gardee] of fichiers) {
      const [ligne] = juger([f], gardee);
      expect(code(ligne!), `${attendu} : ${ligne}`).toBe(attendu);
      const ts = verifierHmup(f, publique, gardee);
      expect(ts.valide ? 'accepte' : ts.raison).toBe(attendu);
    }
  });

  it('une clé classique seule ne vérifie pas le format hybride ; un texte de clé mal formé est refusé', () => {
    const signe = signerMicrologicielHybride(Buffer.alloc(100, 1), { privee, priveeMlDsa, version: 1 });
    const [ec, pq] = publique.split(/(?=-----BEGIN PUBLIC KEY-----)/) as [string, string];
    expect(code(juger([signe], 0, ec)[0]!)).toBe('cle-classique-seule');
    for (const faux of [pq, pq + ec, ec + ec, publique + ec, '', 'rien', ec.replace('MFkw', 'MFk!'), ec.replace(/-----END PUBLIC KEY-----/, ''), ec + pq.replace(/[A-Za-z0-9]{8}\n/, '\n')]) {
      expect(juger([signe], 0, faux)[0]!.split(' ')[0]).toBe('11');
    }
  });

  it('fuzzing différentiel : deux mille fichiers altérés, jugés par le C et par signature.ts, le même verdict', () => {
    const petit = signerMicrologicielHybride(Buffer.alloc(300, 0x41), { privee, priveeMlDsa, version: 3 });
    let graine = 1204;
    const hasard = (n: number) => {
      graine = (graine * 1103515245 + 12345) % 2147483648;
      return graine % n;
    };
    const lot: Buffer[] = [];
    for (let i = 0; i < 2000; i++) {
      let f = Buffer.from(petit);
      const genre = hasard(6);
      if (genre === 0) f[hasard(LONGUEUR_ENTETE_HMUP)] = hasard(256);
      else if (genre === 1) f[hasard(f.length)] ^= 1 << hasard(8);
      else if (genre === 2) f = f.subarray(0, hasard(f.length));
      else if (genre === 3) f = Buffer.concat([f, Buffer.alloc(1 + hasard(8), hasard(256))]);
      else if (genre === 4) f.writeUInt32BE(hasard(2) ? hasard(6) : 0xffffffff - hasard(3), 4 * (2 + hasard(2)));
      else {
        const p = hasard(f.length);
        f = Buffer.concat([f.subarray(0, p), f.subarray(p + 1 + hasard(4))]);
      }
      lot.push(f);
    }
    const lignes = juger(lot, 2);
    lot.forEach((f, i) => {
      const ts = verifierHmup(f, publique, 2);
      expect(code(lignes[i]!), `fichier ${i}`).toBe(ts.valide ? 'accepte' : ts.raison);
      if (!f.equals(petit)) expect(code(lignes[i]!)).not.toBe('accepte');
    });
  }, 300_000);
});
