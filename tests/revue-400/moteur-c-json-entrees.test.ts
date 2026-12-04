import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HUMALIS_C, HUMALIS_H } from '../../src/cibles/c/execution.js';

const CLANG = '/Applications/Xcode.app/Contents/Developer/Toolchains/XcodeDefault.xctoolchain/usr/bin/clang';
const SDK = '/Applications/Xcode.app/Contents/Developer/Platforms/MacOSX.platform/Developer/SDKs/MacOSX.sdk';

const HARNAIS_C = String.raw`
#include <time.h>

static double maintenant_ms(void) {
  struct timespec ts;
  clock_gettime(CLOCK_MONOTONIC, &ts);
  return (double)ts.tv_sec * 1000.0 + (double)ts.tv_nsec / 1e6;
}

static int tenter_json(const char *octets, size_t n, bool reecrire, char *err, size_t cap_err) {
  HCadre cadre = h_ouvrir();
  HEssai essai;
  h_essai_entrer(&essai);
  int statut = 0;
  if (setjmp(essai.saut) == 0) {
    HValeur entree = h_texte_n(octets, n);
    HValeur val = h_lire_json(entree);
    if (reecrire) {
      HValeur res = h_en_json(val);
      (void)res;
    }
    h_essai_sortir(&essai);
  } else {
    statut = 1;
    if (err && cap_err > 0) {
      const char *msg = essai.raison.genre == H_TEXTE ? h_t(essai.raison)->car : "";
      snprintf(err, cap_err, "%s", msg);
    }
  }
  h_fermer_rien(cadre);
  return statut;
}

static void attaque(HValeur arguments) {
  HListe *args = h_l(arguments);
  const char *mode = h_t(args->elements[0])->car;
  h_ligne = 22;

  if (strcmp(mode, "utf8-invalide") == 0) {
    static const unsigned char c1[] = { '"', 'a', 0xff, 0x80, '"' };
    static const unsigned char c2[] = { '"', 0xc0, 0xaf, '"' }; /* surlong */
    static const unsigned char c3[] = { '"', 0xe2, 0x82, '"' }; /* tronqué */
    static const unsigned char c4[] = { '"', 0xed, 0xa0, 0x80, '"' }; /* surrogat UTF-8 interdit */
    const unsigned char *cas[] = { c1, c2, c3, c4 };
    const size_t tailles[] = { sizeof c1, sizeof c2, sizeof c3, sizeof c4 };
    char err[512] = {0};
    int tous_refuses = 1;
    for (size_t i = 0; i < 4; i++) {
      int r = tenter_json((const char *)cas[i], tailles[i], true, err, sizeof err);
      if (r != 1 || strstr(err, "UTF-8") == NULL) tous_refuses = 0;
      printf("cas=%zu statut=%d err=%s\n", i, r, err);
    }
    printf("tous_refuses=%d\n", tous_refuses);
    return;
  }

  if (strcmp(mode, "negatifs") == 0) {
    static const char *const cas[] = {
      "", " ", "\"a\x01" "z\"", "\"non ferme", "[1,2,]", "{\"a\"}", "{\"a\":1,}", "01", "-", "1.", "1e", "truefalse",
    };
    char err[512] = {0};
    for (size_t i = 0; i < sizeof cas / sizeof *cas; i++) {
      size_t n = strlen(cas[i]);
      int r = tenter_json(cas[i], n, false, err, sizeof err);
      printf("cas=%zu statut=%d err=%s\n", i, r, err);
      if (r != 1 || strstr(err, "Unexpected") || strstr(err, "not valid JSON")) return;
    }
    puts("negatifs=ok");
    return;
  }

  if (strcmp(mode, "surrogat-isole") == 0) {
    const char *entree = "\"\\uD800x\"";
    char err[512] = {0};
    int r = tenter_json(entree, strlen(entree), true, err, sizeof err);
    printf("statut=%d err=%s\n", r, err);
    return;
  }

  if (strcmp(mode, "erreur") == 0) {
    HValeur contenu = h_lire_fichier(args->elements[1], true);
    char err[512] = {0};
    int r = tenter_json((const char *)h_o(contenu)->donnees, h_o(contenu)->nombre, false, err, sizeof err);
    printf("statut=%d err=%s\n", r, err);
    return;
  }

  if (strcmp(mode, "fuzz") == 0) {
    size_t tours = (size_t)strtoul(h_t(args->elements[1])->car, NULL, 10);
    static const char *graines[] = {
      "{}", "[]", "null", "true", "false", "0", "-123.45e-6", "\"bonjour\"",
      "{\"a\":[1,2,3],\"b\":{\"c\":\"\\u00e9\\uD83D\\uDE00\"}}",
      "[1,true,false,null,\"\",{\"x\":-0.5}]",
      "{\"\":1e308,\"z\":\"a\\\"b\\\\c\\/\\b\\f\\n\\r\\t\"}",
      "[[[[[[]]]]]]",
    };
    uint64_t rng = 0x9e3779b97f4a7c15ULL;
    char buf[4096];
    char err[512];
    size_t refus = 0, valides = 0, anglaises = 0;
    double t0 = maintenant_ms();
    for (size_t i = 0; i < tours; i++) {
      rng ^= rng >> 12; rng ^= rng << 25; rng ^= rng >> 27;
      uint64_t g = rng * 0x2545F4914F6CDD1DULL;
      const char *base = graines[i % (sizeof graines / sizeof *graines)];
      size_t n = strlen(base);
      if (i < sizeof graines / sizeof *graines) {
        memcpy(buf, base, n);
      } else if ((i & 31) == 0) {
        static const char alpha[] = "{}[],:\"0123456789-.eEtTrRuUfFaAlLnNu\\ \t\n\x80\xff\x01";
        n = (size_t)(g % 300);
        for (size_t k = 0; k < n; k++) {
          rng ^= rng >> 12; rng ^= rng << 25; rng ^= rng >> 27;
          buf[k] = alpha[rng % (sizeof alpha - 1)];
        }
      } else {
        memcpy(buf, base, n);
        size_t mutations = 1 + (size_t)(g % 4);
        for (size_t m = 0; m < mutations && n > 0; m++) {
          rng ^= rng >> 12; rng ^= rng << 25; rng ^= rng >> 27;
          size_t pos = (size_t)(rng % n);
          unsigned char op = (unsigned char)((rng >> 16) % 3);
          if (op == 0 && n + 1 < sizeof buf) {
            memmove(buf + pos + 1, buf + pos, n - pos);
            buf[pos] = (char)((rng >> 24) & 0xff);
            n++;
          } else if (op == 1 && n > 1) {
            memmove(buf + pos, buf + pos + 1, n - pos - 1);
            n--;
          } else {
            buf[pos] = (char)((rng >> 24) & 0xff);
          }
        }
      }
      err[0] = '\0';
      int r = tenter_json(buf, n, true, err, sizeof err);
      if (r == 0) valides++;
      else {
        refus++;
        if (strstr(err, "Unexpected") || strstr(err, "not valid JSON")) anglaises++;
      }
    }
    double dt = maintenant_ms() - t0;
    printf("tours=%zu valides=%zu refus=%zu anglaises=%zu duree_ms=%.1f\n", tours, valides, refus, anglaises, dt);
  }
}

int main(int argc, char **argv) {
  return h_lancer(argc, argv, attaque);
}
`;

let dossier: string;
let binaire: string;

describe('R400-Z3-2 — Validation UTF-8, erreurs en français et fuzzing 100k du lecteur JSON C', () => {
  beforeAll(() => {
    const baseTmp = '/Volumes/MacSSD/Dev/humalis-revue-z3/.revue/tmp';
    mkdirSync(baseTmp, { recursive: true });
    dossier = mkdtempSync(join(baseTmp, 'c-json-entrees-'));
    writeFileSync(join(dossier, 'humalis.h'), HUMALIS_H);
    writeFileSync(join(dossier, 'programme.c'), HUMALIS_C + HARNAIS_C);
    binaire = join(dossier, 'sonde');
    const c = spawnSync(
      CLANG,
      ['-isysroot', SDK, '-O1', '-g', '-std=c11', '-pthread', '-fsanitize=address,undefined', '-fno-omit-frame-pointer', '-DH_COMPTER', 'programme.c', '-lm', '-o', binaire],
      { cwd: dossier, encoding: 'utf8' },
    );
    expect(c.status, c.stderr).toBe(0);
  }, 60_000);

  afterAll(() => {
    if (dossier) rmSync(dossier, { recursive: true, force: true });
  });

  const lancer = (...args: string[]) => spawnSync(binaire, args, { cwd: dossier, encoding: 'utf8', timeout: 60_000 });

  it('refuse en français (jamais en anglais) un JSON tronqué ou contenant un jeton invalide', () => {
    for (const [nom, contenu] of [['tronque.json', '{"a":'], ['jeton.json', '{"a": @}'], ['queue.json', '123 abc']] as const) {
      const f = join(dossier, nom);
      writeFileSync(f, contenu);
      const r = lancer('erreur', f);
      expect(r.status, r.stderr).toBe(0);
      expect(r.stdout).toMatch(/statut=1 /);
      expect(r.stdout).not.toMatch(/Unexpected|not valid JSON|token/i);
    }
  });

  it('refuse une entrée JSON contenant des octets UTF-8 invalides', () => {
    const r = lancer('utf8-invalide');
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toContain('tous_refuses=1');
  });

  it('essais négatifs renforcés : refuse en français toutes les formes invalides et caractères de contrôle', () => {
    const r = lancer('negatifs');
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toContain('negatifs=ok');
    expect(r.stdout).not.toMatch(/Unexpected|not valid JSON|token/i);
  });

  it('résiste à 100 000 entrées fuzzées sous ASan/UBSan sans fuite ni erreur anglaise', () => {
    const r = lancer('fuzz', '100000');
    expect(r.signal).toBeNull();
    expect(r.status, r.stderr + r.stdout).toBe(0);
    expect(r.stderr).not.toMatch(/AddressSanitizer|LeakSanitizer|UndefinedBehavior|objets non libérés/);
    expect(r.stdout).toContain('anglaises=0');
  }, 60_000);
});
