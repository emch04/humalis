import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HUMALIS_C, HUMALIS_H } from '../../src/cibles/c/execution.js';

const CLANG = '/Applications/Xcode.app/Contents/Developer/Toolchains/XcodeDefault.xctoolchain/usr/bin/clang';
const SDK = '/Applications/Xcode.app/Contents/Developer/Platforms/MacOSX.platform/Developer/SDKs/MacOSX.sdk';

const HARNAIS_C = String.raw`
#include <pthread.h>
#include <time.h>

static double maintenant_ms(void) {
  struct timespec ts;
  clock_gettime(CLOCK_MONOTONIC, &ts);
  return (double)ts.tv_sec * 1000.0 + (double)ts.tv_nsec / 1e6;
}

typedef struct { size_t prof; int statut; char err[256]; } ArgFil;

static void *executer_profondeur(void *arg) {
  ArgFil *p = (ArgFil *)arg;
  HEssai base;
  h_essai_base = &base;
  h_essai_entrer(&base);
  if (setjmp(base.saut) == 0) {
    size_t n = p->prof * 6 + 1;
    char *buf = malloc(n + 1);
    size_t pos = 0;
    for (size_t i = 0; i < p->prof; i++) { memcpy(buf + pos, "{\"a\":", 5); pos += 5; }
    buf[pos++] = '1';
    for (size_t i = 0; i < p->prof; i++) buf[pos++] = '}';
    buf[pos] = '\0';
    HValeur v = h_lire_json(h_texte_n(buf, pos));
    HValeur out = h_en_json(v);
    (void)out;
    free(buf);
    p->statut = 0;
  } else {
    p->statut = 1;
    snprintf(p->err, sizeof p->err, "%s", base.raison.genre == H_TEXTE ? h_t(base.raison)->car : "");
  }
  h_zone_liberer(0);
  h_memoire_du_fil_liberer();
  return NULL;
}

static void attaque(HValeur arguments) {
  HListe *args = h_l(arguments);
  const char *mode = h_t(args->elements[0])->car;
  h_ligne = 12;

  if (strcmp(mode, "pile-fil") == 0) {
    size_t prof = (size_t)strtoul(h_t(args->elements[1])->car, NULL, 10);
    /* Pile de 512 Ko (pile pthread par défaut sur macOS) */
    pthread_t th;
    pthread_attr_t attr;
    pthread_attr_init(&attr);
    pthread_attr_setstacksize(&attr, 512u * 1024u);
    ArgFil arg = { prof, -1, {0} };
    pthread_create(&th, &attr, executer_profondeur, &arg);
    pthread_attr_destroy(&attr);
    pthread_join(th, NULL);
    printf("statut=%d err=%s\n", arg.statut, arg.err);
    return;
  }

  if (strcmp(mode, "fichier-duree") == 0) {
    HValeur contenu = h_lire_fichier(args->elements[1], false);
    double t0 = maintenant_ms();
    HValeur dico = h_lire_json(contenu);
    double t1 = maintenant_ms();
    HValeur sorti = h_en_json(dico);
    double t2 = maintenant_ms();
    (void)sorti;
    printf("lecture_ms=%.1f ecriture_ms=%.1f\n", t1 - t0, t2 - t1);
    return;
  }

  if (strcmp(mode, "verifier-limites") == 0) {
    /* 1. Ordre JavaScript sur clés mixtes numériques et textuelles */
    HValeur mixte = h_lire_json(h_texte("{\"b\":1,\"10\":2,\"2\":3,\"a\":4,\"0\":5,\"4294967295\":6,\"01\":7}"));
    HValeur out = h_en_json(mixte);
    /* 2. Nombre > 400 caractères (ex. 0.000...1e500 / 1.000...e2 = 100) */
    char gros[520];
    memset(gros, '0', sizeof gros);
    gros[0] = '1'; gros[1] = '.'; gros[450] = 'e'; gros[451] = '2'; gros[452] = '\0';
    HValeur nb = h_lire_json(h_texte_n(gros, 452));
    printf("ordre=%s nombre=%.0f\n", h_t(out)->car, h_en_double(nb));
    return;
  }

  if (strcmp(mode, "quadratique-cles") == 0 || strcmp(mode, "quadratique-texte") == 0) {
    size_t k = (size_t)strtoul(h_t(args->elements[1])->car, NULL, 10);
    bool numerique = strcmp(mode, "quadratique-cles") == 0;
    HEcrit e;
    h_ecrit_debut(&e, k * 16);
    h_ecrit_c(&e, "{");
    for (size_t i = k; i > 0; i--) {
      char morceau[32];
      int m = numerique
        ? snprintf(morceau, sizeof morceau, "%s\"%zu\":1", i == k ? "" : ",", i - 1)
        : snprintf(morceau, sizeof morceau, "%s\"k%06zu\":1", i == k ? "" : ",", i - 1);
      h_ecrit(&e, morceau, (size_t)m);
    }
    h_ecrit_c(&e, "}");
    HValeur json_texte = h_ecrit_fin(&e);
    double t0 = maintenant_ms();
    HValeur dico = h_lire_json(json_texte);
    double t1 = maintenant_ms();
    HValeur sorti = h_en_json(dico);
    double t2 = maintenant_ms();
    (void)sorti;
    printf("lecture_ms=%.1f ecriture_ms=%.1f\n", t1 - t0, t2 - t1);
  }
}

int main(int argc, char **argv) {
  return h_lancer(argc, argv, attaque);
}
`;

/** Fabrique 2^exposant (32 768) clés distinctes partageant exactement les mêmes 16 bits bas de FNV-1a (< 5 ms). */
function jsonCollisionsFnv1a(exposant: number): string {
  const P = 0x1b3; // 1099511628211 & 0xffff
  const pas = (s: number, code: number) => ((s ^ code) * P) & 0xffff;
  let s = 0x0383; // 1469598103934665603 & 0xffff
  const alphabet = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const paires: [string, string][] = [];
  for (let niveau = 0; niveau < exposant; niveau++) {
    const vus = new Map<number, string>();
    let trouve: [string, string, number] | undefined;
    outer: for (let i = 0; i < alphabet.length; i++) {
      const s1 = pas(s, alphabet.charCodeAt(i));
      for (let j = 0; j < alphabet.length; j++) {
        const s2 = pas(s1, alphabet.charCodeAt(j));
        for (let k = 0; k < alphabet.length; k++) {
          const s3 = pas(s2, alphabet.charCodeAt(k));
          const ch = alphabet[i]! + alphabet[j]! + alphabet[k]!;
          const prev = vus.get(s3);
          if (prev !== undefined) {
            trouve = [prev, ch, s3];
            break outer;
          }
          vus.set(s3, ch);
        }
      }
    }
    if (!trouve) throw new Error('Paire FNV-1a introuvable');
    paires.push([trouve[0], trouve[1]]);
    s = trouve[2];
  }
  const cles: string[] = [];
  const total = 1 << exposant;
  for (let m = 0; m < total; m++) {
    let cle = '';
    for (let b = 0; b < exposant; b++) cle += paires[b]![(m >> b) & 1]!;
    cles.push(`"${cle}":1`);
  }
  return '{' + cles.join(',') + '}';
}

let dossier: string;
let binO1: string;
let binO0: string;

describe('R400-Z3-1 — DoS quadratique et débordement de pile JSON dans le moteur C', () => {
  beforeAll(() => {
    const baseTmp = '/Volumes/MacSSD/Dev/humalis-revue-z3/.revue/tmp';
    mkdirSync(baseTmp, { recursive: true });
    dossier = mkdtempSync(join(baseTmp, 'c-json-dos-'));
    writeFileSync(join(dossier, 'humalis.h'), HUMALIS_H);
    writeFileSync(join(dossier, 'programme.c'), HUMALIS_C + HARNAIS_C);
    binO1 = join(dossier, 'sonde-o1');
    binO0 = join(dossier, 'sonde-o0');
    const c1 = spawnSync(
      CLANG,
      ['-isysroot', SDK, '-O1', '-g', '-std=c11', '-pthread', '-fsanitize=address,undefined', '-fno-omit-frame-pointer', '-DH_COMPTER', 'programme.c', '-lm', '-o', binO1],
      { cwd: dossier, encoding: 'utf8' },
    );
    expect(c1.status, c1.stderr).toBe(0);
    const c0 = spawnSync(
      CLANG,
      ['-isysroot', SDK, '-O0', '-g', '-std=c11', '-pthread', '-fsanitize=address,undefined', '-fno-omit-frame-pointer', 'programme.c', '-lm', '-o', binO0],
      { cwd: dossier, encoding: 'utf8' },
    );
    expect(c0.status, c0.stderr).toBe(0);
  }, 60_000);

  afterAll(() => {
    if (dossier) rmSync(dossier, { recursive: true, force: true });
  });

  it('ne déborde pas de pile sous ASan/pile de 512 Ko sur un JSON imbriqué à 1500 ou 4999 niveaux', () => {
    const r = spawnSync(binO0, ['pile-fil', '1500'], { cwd: dossier, encoding: 'utf8', timeout: 15_000 });
    expect(r.signal, r.stderr).toBeNull();
    expect(r.status, r.stderr + r.stdout).toBe(0);
    expect(r.stderr).not.toMatch(/AddressSanitizer|stack-overflow/);
    expect(r.stdout).toMatch(/statut=1 /);

    const r2 = spawnSync(binO1, ['pile-fil', '4999'], { cwd: dossier, encoding: 'utf8', timeout: 15_000 });
    expect(r2.signal, r2.stderr).toBeNull();
    expect(r2.status, r2.stderr + r2.stdout).toBe(0);
    expect(r2.stderr).not.toMatch(/AddressSanitizer|stack-overflow/);
    expect(r2.stdout).toMatch(/statut=1 /);
  });

  it('sérialise 40 000 clés numériques décroissantes en moins de 500 ms (h_ordre_js)', () => {
    const r = spawnSync(binO1, ['quadratique-cles', '40000'], { cwd: dossier, encoding: 'utf8', timeout: 30_000 });
    expect(r.status, r.stderr).toBe(0);
    const m = /ecriture_ms=([0-9.]+)/.exec(r.stdout);
    expect(m).not.toBeNull();
    expect(Number(m![1])).toBeLessThan(500);
  });

  it('sérialise 40 000 clés texte décroissantes en moins de 500 ms (h_ecrit_json_mode)', () => {
    const r = spawnSync(binO1, ['quadratique-texte', '40000'], { cwd: dossier, encoding: 'utf8', timeout: 30_000 });
    expect(r.status, r.stderr).toBe(0);
    const m = /ecriture_ms=([0-9.]+)/.exec(r.stdout);
    expect(m).not.toBeNull();
    expect(Number(m![1])).toBeLessThan(500);
  });

  it('résiste au hash-flooding FNV-1a sur 32 768 clés JSON en collision (lecture < 500 ms)', () => {
    const fichier = join(dossier, 'collisions.json');
    writeFileSync(fichier, jsonCollisionsFnv1a(15));
    const r = spawnSync(binO1, ['fichier-duree', fichier], { cwd: dossier, encoding: 'utf8', timeout: 30_000 });
    expect(r.status, r.stderr).toBe(0);
    const m = /lecture_ms=([0-9.]+)/.exec(r.stdout);
    expect(m).not.toBeNull();
    expect(Number(m![1])).toBeLessThan(500);
  });

  it('essais négatifs et limites : accepte 512 niveaux sur pile de 512 Ko, refuse 513, garde l’ordre JS et lit les grands nombres', () => {
    const ok512 = spawnSync(binO0, ['pile-fil', '512'], { cwd: dossier, encoding: 'utf8', timeout: 15_000 });
    expect(ok512.signal, ok512.stderr).toBeNull();
    expect(ok512.status, ok512.stderr).toBe(0);
    expect(ok512.stdout).toMatch(/statut=0/);

    const ko513 = spawnSync(binO0, ['pile-fil', '513'], { cwd: dossier, encoding: 'utf8', timeout: 15_000 });
    expect(ko513.signal, ko513.stderr).toBeNull();
    expect(ko513.status, ko513.stderr).toBe(0);
    expect(ko513.stdout).toMatch(/statut=1 .*512 niveaux imbriqués/);

    const r = spawnSync(binO1, ['verifier-limites'], { cwd: dossier, encoding: 'utf8', timeout: 15_000 });
    expect(r.status, r.stderr).toBe(0);
    expect(r.stderr).toBe('');
    expect(r.stdout).toContain('ordre={"0":5,"2":3,"10":2,"01":7,"4294967295":6,"a":4,"b":1}');
    expect(r.stdout).toContain('nombre=100');
  });
});
