import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import * as chemins from 'node:path';
import { join, resolve } from 'node:path';
import * as zlibNode from 'node:zlib';
import { crc32, deflateRawSync, gzipSync } from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { C_ARCHIVES, C_ARCHIVES_EN_TETE } from '../../src/cibles/c/execution-archives.js';
import { HUMALIS_C, HUMALIS_H } from '../../src/cibles/c/execution.js';
import { archivesProgrammeJs } from '../../src/cibles/commun/archives-js.js';
import { fabriquerZip, type EntreeZip } from '../aide-archives.js';

const CLANG = '/Applications/Xcode.app/Contents/Developer/Toolchains/XcodeDefault.xctoolchain/usr/bin/clang';
const SDK = '/Applications/Xcode.app/Contents/Developer/Platforms/MacOSX.platform/Developer/SDKs/MacOSX.sdk';

const HARNAIS_C = String.raw`
HValeur h_lire_archive(HValeur archive);
HValeur h_lire_fichier_archive(HValeur membre, HValeur archive, bool binaire);
void h_extraire_archive(HValeur archive, HValeur dossier);
HValeur h_decompresser_octets(HValeur octets, HValeur ligne);

static int tenter_xml(const char *s, size_t n) {
  HCadre cadre = h_ouvrir();
  HEssai essai;
  h_essai_entrer(&essai);
  int st = 0;
  if (setjmp(essai.saut) == 0) {
    HValeur elem = h_lire_xml(h_texte_n(s, n), h_entier(1));
    HValeur sortie = h_en_xml(elem, h_entier(1));
    (void)sortie;
    h_essai_sortir(&essai);
  } else {
    st = 1;
  }
  h_fermer_rien(cadre);
  return st;
}

static int tenter_gzip(const unsigned char *s, size_t n) {
  HCadre cadre = h_ouvrir();
  HEssai essai;
  h_essai_entrer(&essai);
  int st = 0;
  if (setjmp(essai.saut) == 0) {
    HValeur d = h_decompresser_octets(h_octets_n((const char *)s, n), h_entier(1));
    (void)d;
    h_essai_sortir(&essai);
  } else {
    st = 1;
  }
  h_fermer_rien(cadre);
  return st;
}

static int tenter_zip(const char *chemin) {
  HCadre cadre = h_ouvrir();
  HEssai essai;
  h_essai_entrer(&essai);
  int st = 0;
  if (setjmp(essai.saut) == 0) {
    HValeur a = h_texte_n(chemin, strlen(chemin));
    HValeur l = h_lire_archive(a);
    HListe *liste = h_l(l);
    if (liste->nombre > 0) {
      HValeur premier = h_valeur_dans(h_texte("nom"), liste->elements[0]);
      const char *nom = h_t(premier)->car;
      size_t ln = strlen(nom);
      if (ln > 0 && nom[ln - 1] != '/') (void)h_lire_fichier_archive(premier, a, true);
    }
    h_essai_sortir(&essai);
  } else {
    st = 1;
  }
  h_fermer_rien(cadre);
  return st;
}

static uint64_t xorshift(uint64_t *s) {
  uint64_t x = *s;
  x ^= x >> 12; x ^= x << 25; x ^= x >> 27;
  *s = x;
  return x * 0x2545F4914F6CDD1DULL;
}

static void attaque(HValeur arguments) {
  HListe *args = h_l(arguments);
  const char *mode = h_t(args->elements[0])->car;
  h_ligne = 15;

  if (strcmp(mode, "fuzz-xml") == 0) {
    size_t tours = (size_t)strtoul(h_t(args->elements[1])->car, NULL, 10);
    static const char *graines[] = {
      "<a/>",
      "<?xml version=\"1.0\" encoding=\"UTF-8\"?><r x=\"1\" y='2'><!-- c -->texte &amp; &#x41;<![CDATA[ok]]></r>",
      "<a><b><c>x</c></b></a>",
    };
    uint64_t rng = 0x123456789abcdef0ULL;
    char buf[2048];
    size_t ok = 0, ko = 0;
    for (size_t i = 0; i < tours; i++) {
      const char *g = graines[i % 3];
      size_t n = strlen(g);
      memcpy(buf, g, n);
      uint64_t mut = 1 + (xorshift(&rng) % 5);
      for (uint64_t m = 0; m < mut && n > 0; m++) {
        size_t pos = (size_t)(xorshift(&rng) % n);
        unsigned char op = (unsigned char)(xorshift(&rng) % 3);
        if (op == 0 && n + 1 < sizeof buf) {
          memmove(buf + pos + 1, buf + pos, n - pos);
          buf[pos] = (char)(xorshift(&rng) & 0xff);
          n++;
        } else if (op == 1 && n > 1) {
          memmove(buf + pos, buf + pos + 1, n - pos - 1);
          n--;
        } else {
          buf[pos] = (char)(xorshift(&rng) & 0xff);
        }
      }
      if (tenter_xml(buf, n) == 0) ok++; else ko++;
    }
    printf("xml tours=%zu ok=%zu ko=%zu\n", tours, ok, ko);
    return;
  }

  if (strcmp(mode, "fuzz-gzip") == 0) {
    size_t tours = (size_t)strtoul(h_t(args->elements[1])->car, NULL, 10);
    HValeur graine = h_lire_fichier(args->elements[1 + 1], true);
    const unsigned char *base = h_o(graine)->donnees;
    size_t bn = h_o(graine)->nombre;
    uint64_t rng = 0xdeadbeefcafebabeULL;
    unsigned char buf[1024];
    size_t ok = 0, ko = 0;
    for (size_t i = 0; i < tours; i++) {
      size_t n = bn < sizeof buf ? bn : sizeof buf;
      memcpy(buf, base, n);
      uint64_t mut = 1 + (xorshift(&rng) % 4);
      for (uint64_t m = 0; m < mut && n > 0; m++) {
        size_t pos = (size_t)(xorshift(&rng) % n);
        buf[pos] ^= (unsigned char)(1 + (xorshift(&rng) % 255));
      }
      if (tenter_gzip(buf, n) == 0) ok++; else ko++;
    }
    printf("gzip tours=%zu ok=%zu ko=%zu\n", tours, ok, ko);
    return;
  }

  if (strcmp(mode, "fuzz-zip") == 0) {
    size_t tours = (size_t)strtoul(h_t(args->elements[1])->car, NULL, 10);
    HValeur graine = h_lire_fichier(args->elements[2], true);
    const unsigned char *base = h_o(graine)->donnees;
    size_t bn = h_o(graine)->nombre;
    const char *cible = h_t(args->elements[3])->car;
    uint64_t rng = 0xfeedface12345678ULL;
    unsigned char buf[4096];
    size_t ok = 0, ko = 0;
    for (size_t i = 0; i < tours; i++) {
      size_t n = bn < sizeof buf ? bn : sizeof buf;
      memcpy(buf, base, n);
      uint64_t mut = 1 + (xorshift(&rng) % 6);
      for (uint64_t m = 0; m < mut && n > 0; m++) {
        size_t pos = (size_t)(xorshift(&rng) % n);
        unsigned char op = (unsigned char)(xorshift(&rng) % 4);
        if (op == 0 && n > 24) n = (size_t)(xorshift(&rng) % n);
        else buf[pos] ^= (unsigned char)(1 + (xorshift(&rng) % 255));
      }
      FILE *f = fopen(cible, "wb");
      fwrite(buf, 1, n, f);
      fclose(f);
      if (tenter_zip(cible) == 0) ok++; else ko++;
    }
    printf("zip tours=%zu ok=%zu ko=%zu\n", tours, ok, ko);
    return;
  }

  if (strcmp(mode, "extraire") == 0) {
    h_extraire_archive(args->elements[1], args->elements[2]);
    return;
  }

  if (strcmp(mode, "lire-membre") == 0) {
    HValeur lu = h_lire_fichier_archive(args->elements[2], args->elements[1], false);
    printf("lu=%zu\n", h_t(lu)->octets);
  }
}

int main(int argc, char **argv) {
  return h_lancer(argc, argv, attaque);
}
`;

let dossier: string;
let binaire: string;

const zlib = { crc32, deflateRawSync };
const { extraireArchiveHumalis } = new Function(
  'fsArchives', 'cheminsArchives', 'zlibArchives',
  `${archivesProgrammeJs()}\nreturn { extraireArchiveHumalis };`,
)(fs, chemins, zlibNode) as {
  extraireArchiveHumalis: (archive: string, dossier: string, ligne: number) => void;
};

describe('Moteur C XML/Archives et archives JS — fuzzing ASan/UBSan et extraction sûre', () => {
  beforeAll(() => {
    const baseTmp = '/Volumes/MacSSD/Dev/humalis-revue-z3/.revue/tmp';
    mkdirSync(baseTmp, { recursive: true });
    dossier = mkdtempSync(join(baseTmp, 'c-xml-zip-'));
    writeFileSync(join(dossier, 'humalis.h'), HUMALIS_H);
    writeFileSync(join(dossier, 'programme.c'), C_ARCHIVES_EN_TETE + HUMALIS_C + C_ARCHIVES + HARNAIS_C);
    binaire = join(dossier, 'sonde');
    const c = spawnSync(
      CLANG,
      ['-isysroot', SDK, '-O1', '-g', '-std=c11', '-pthread', '-fsanitize=address,undefined', '-fno-omit-frame-pointer', '-DH_COMPTER', 'programme.c', '-lz', '-lm', '-o', binaire],
      { cwd: dossier, encoding: 'utf8' },
    );
    expect(c.status, c.stderr).toBe(0);
  }, 60_000);

  afterAll(() => {
    if (dossier) rmSync(dossier, { recursive: true, force: true });
  });

  const lancer = (...args: string[]) => spawnSync(binaire, args, { cwd: dossier, encoding: 'utf8', timeout: 60_000 });

  it('XML C résiste à 100 000 entrées fuzzées sous ASan/UBSan sans fuite', () => {
    const r = lancer('fuzz-xml', '100000');
    expect(r.signal).toBeNull();
    expect(r.status, r.stderr + r.stdout).toBe(0);
    expect(r.stderr).not.toMatch(/AddressSanitizer|LeakSanitizer|UndefinedBehavior|objets non libérés/);
  }, 60_000);

  it('gzip C résiste à 100 000 entrées fuzzées sous ASan/UBSan sans fuite', () => {
    const gz = join(dossier, 'graine.gz');
    writeFileSync(gz, gzipSync('Bonjour Humalis gzip !'));
    const r = lancer('fuzz-gzip', '100000', gz);
    expect(r.signal).toBeNull();
    expect(r.status, r.stderr + r.stdout).toBe(0);
    expect(r.stderr).not.toMatch(/AddressSanitizer|LeakSanitizer|UndefinedBehavior|objets non libérés/);
  }, 60_000);

  it('ZIP C résiste à 10 000 mutations sous ASan/UBSan sans fuite et refuse membre vide', () => {
    const zp = join(dossier, 'graine.zip');
    writeFileSync(zp, fabriquerZip([{ nom: 'notes/a.txt', octets: 'coucou' }, { nom: 'b/', octets: '' }], zlib));
    const fuzzTarget = join(dossier, 'mut.zip');
    const r = lancer('fuzz-zip', '10000', zp, fuzzTarget);
    expect(r.signal).toBeNull();
    expect(r.status, r.stderr + r.stdout).toBe(0);
    expect(r.stderr).not.toMatch(/AddressSanitizer|LeakSanitizer|UndefinedBehavior|objets non libérés/);

    const rVide = lancer('lire-membre', zp, '');
    expect(rVide.status).toBe(1);
    expect(rVide.stderr).not.toMatch(/AddressSanitizer|UndefinedBehavior/);
  }, 60_000);

  it('C h_extraire_archive refuse un ZIP avec collision de casse ou Unicode NFC/NFD avant d’écrire un seul fichier', () => {
    const zipCasse = join(dossier, 'casse.zip');
    writeFileSync(zipCasse, fabriquerZip([
      { nom: 'premier.txt', octets: 'ok' },
      { nom: 'a.txt', octets: 'min' },
      { nom: 'A.txt', octets: 'maj' },
    ], zlib));
    const r1 = lancer('extraire', zipCasse, 'dest-casse-c');
    expect(r1.status).toBe(1);
    expect(existsSync(join(dossier, 'dest-casse-c'))).toBe(false);

    const zipNfd = join(dossier, 'nfd.zip');
    writeFileSync(zipNfd, fabriquerZip([
      { nom: 'premier.txt', octets: 'ok' },
      { nom: 'caf\u00e9.txt', octets: 'nfc' },
      { nom: 'cafe\u0301.txt', octets: 'nfd' },
    ], zlib));
    const r2 = lancer('extraire', zipNfd, 'dest-nfd-c');
    expect(r2.status).toBe(1);
    expect(existsSync(join(dossier, 'dest-nfd-c'))).toBe(false);
  });

  it('C h_extraire_archive refuse un lien symbolique dans un parent du dossier de sortie', () => {
    const zp = join(dossier, 'simple.zip');
    writeFileSync(zp, fabriquerZip([{ nom: 'test.txt', octets: 'x' }], zlib));
    const hors = join(dossier, 'hors-c');
    mkdirSync(join(hors, 'sous'), { recursive: true });
    const lien = join(dossier, 'lien-c');
    symlinkSync(hors, lien);
    const r = lancer('extraire', zp, join(lien, 'sous'));
    expect(r.status).toBe(1);
    expect(readdirSync(join(hors, 'sous'))).toEqual([]);
  });

  it('JS archives-js refuse collision Unicode/casse et lien symbolique dans un parent du dossier de sortie', () => {
    const hors = join(dossier, 'hors-js');
    mkdirSync(join(hors, 'sous'), { recursive: true });
    const lien = join(dossier, 'lien-js');
    symlinkSync(hors, lien);
    const zp = join(dossier, 'simple-js.zip');
    writeFileSync(zp, fabriquerZip([{ nom: 'test.txt', octets: 'x' }], zlib));
    expect(() => extraireArchiveHumalis(zp, join(lien, 'sous'), 10)).toThrow(/lien symbolique/i);
    expect(readdirSync(join(hors, 'sous'))).toEqual([]);

    const zipNfd = join(dossier, 'nfd-js.zip');
    writeFileSync(zipNfd, fabriquerZip([
      { nom: 'premier.txt', octets: 'ok' },
      { nom: 'caf\u00e9.txt', octets: 'nfc' },
      { nom: 'cafe\u0301.txt', octets: 'nfd' },
    ], zlib));
    const dest = join(dossier, 'dest-nfd-js');
    expect(() => extraireArchiveHumalis(zipNfd, dest, 10)).toThrow();
    expect(existsSync(dest)).toBe(false);
  });

  it('essais négatifs renforcés : collision fichier/dossier (A vs a/b.txt), destination préexistante intacte et chemin absolu', () => {
    const zipConflit = join(dossier, 'conflit-dossier.zip');
    writeFileSync(zipConflit, fabriquerZip([
      { nom: 'premier.txt', octets: 'ok' },
      { nom: 'A', octets: 'fichier' },
      { nom: 'a/b.txt', octets: 'enfant' },
    ], zlib));
    const existantC = join(dossier, 'existant-c');
    mkdirSync(existantC);
    expect(lancer('extraire', zipConflit, existantC).status).toBe(1);
    expect(readdirSync(existantC)).toEqual([]);

    expect(() => extraireArchiveHumalis(zipConflit, existantC, 10)).toThrow(/fichier/i);
    expect(readdirSync(existantC)).toEqual([]);

    const zipOk = join(dossier, 'valide.zip');
    writeFileSync(zipOk, fabriquerZip([{ nom: 'ok.txt', octets: '1' }], zlib));
    const destAbs = join(dossier, 'nouveau-abs');
    expect(lancer('extraire', zipOk, destAbs).status).toBe(0);
    expect(existsSync(join(destAbs, 'ok.txt'))).toBe(true);
  });
});
