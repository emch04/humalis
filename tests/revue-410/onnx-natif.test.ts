/**
 * Revue 4.1.0, troisième passe : l'enveloppe C d'ONNX Runtime (ONNX_HUMALIS_C, Apple et Windows), compilée sous
 * AddressSanitizer et UndefinedBehaviorSanitizer contre la bibliothèque officielle pour macOS (paquet NuGet 1.32.0 du
 * cache), avec les petits modèles de tests/donnees/onnx et des modèles écrits ici octet par octet.
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { ONNX_HUMALIS_C, ONNX_HUMALIS_H } from '../../src/cibles/commun/ia-natif.js';
import { REFUS_REPONSE_ONNX_LONGUE, REFUS_REPONSE_ONNX_NULLE } from '../../src/cibles/commun/ia-appareil.js';
import { cacheMoteurs, construireBanc, dossierRevue, ecrire, exiger, faute, injouable, lancer } from './aide-moteurs.js';

const INJOUABLE = injouable();

const DONNEES = new URL('../donnees/onnx/', import.meta.url).pathname;

const BANC = `#include <pthread.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include "onnx_humalis.h"

static int valide(const char *s) {
  for (size_t i = 0; s[i];) {
    unsigned char c = (unsigned char)s[i];
    size_t n = c < 0x80 ? 1 : (c >= 0xC2 && c <= 0xDF) ? 2 : (c >= 0xE0 && c <= 0xEF) ? 3 : (c >= 0xF0 && c <= 0xF4) ? 4 : 0;
    if (!n) return 0;
    for (size_t k = 1; k < n; k++) if (((unsigned char)s[i + k] & 0xC0) != 0x80) return 0;
    i += n;
  }
  return 1;
}
static const char *g_modele, *g_texte;
static void *fil(void *p) {
  (void)p;
  long ok = 0;
  for (int i = 0; i < 20; i++) {
    char s[256] = "", e[256] = "";
    if (humalis_onnx_executer(g_modele, g_texte, s, sizeof s, e, sizeof e) == 0 && strcmp(s, "BONJOUR") == 0) ok++;
  }
  return (void *)ok;
}
int main(int argc, char **argv) {
  if (argc < 4) return 2;
  const char *mode = argv[1];
  g_modele = argv[2];
  char *texte = argv[3];
  if (strncmp(texte, "long:", 5) == 0) {
    size_t n = strtoul(texte + 5, 0, 10);
    texte = malloc(n + 1);
    memset(texte, 'a', n);
    texte[n] = 0;
  } else if (strcmp(texte, "nul") == 0) {
    static char avec_nul[] = "bonjour\\0cache";
    texte = avec_nul;
  }
  g_texte = texte;
  int cap = argc > 4 ? atoi(argv[4]) : 65536;
  if (strcmp(mode, "un") == 0) {
    char *s = malloc((size_t)cap), e[1024] = "";
    s[0] = 0;
    int rc = humalis_onnx_executer(g_modele, texte, s, cap, e, sizeof e);
    printf("rc=%d\\noctets=%zu\\nvalide=%d\\nerreur=%s\\ntexte=%s\\n", rc, strlen(s), valide(s), e, s);
  } else if (strcmp(mode, "simultane") == 0) {
    pthread_t t[8];
    long total = 0;
    void *r;
    for (int i = 0; i < 8; i++) pthread_create(&t[i], 0, fil, 0);
    for (int i = 0; i < 8; i++) { pthread_join(t[i], &r); total += (long)r; }
    printf("ok=%ld\\n", total);
  }
  fflush(stdout);
  /* La télémétrie d'ONNX Runtime part quelques secondes après la création de l'environnement. */
  if (getenv("ATTENTE")) sleep((unsigned)atoi(getenv("ATTENTE")));
  return 0;
}
`;

/** Note toute requête construite par Foundation (NSURLRequest initWithURL:) ; « pose=1 » prouve que l'espion écoute. */
const ESPION = `#include <objc/message.h>
#include <objc/runtime.h>
#include <stdio.h>
static IMP g_req;
static id req_url(id self, SEL cmd, id url) {
  if (url) {
    id texte = ((id (*)(id, SEL))objc_msgSend)(url, sel_registerName("absoluteString"));
    const char *c = texte ? ((const char *(*)(id, SEL))objc_msgSend)(texte, sel_registerName("UTF8String")) : 0;
    fprintf(stderr, "espion requete=%s\\n", c ? c : "?");
    fflush(stderr);
  }
  return ((id (*)(id, SEL, id))g_req)(self, cmd, url);
}
__attribute__((constructor)) static void espion(void) {
  Method m = class_getInstanceMethod(objc_getClass("NSURLRequest"), sel_registerName("initWithURL:"));
  if (m) g_req = method_setImplementation(m, (IMP)req_url);
  fprintf(stderr, "espion pose=%d\\n", g_req != 0);
}
`;

/* Un modèle ONNX minimal écrit à la main (protobuf) : une constante de textes, de forme donnée, en sortie. */
const varint = (n: number): Buffer => {
  const o: number[] = [];
  do {
    o.push((n & 0x7f) | (n > 0x7f ? 0x80 : 0));
    n = Math.floor(n / 128);
  } while (n > 0);
  return Buffer.from(o);
};
const champ = (num: number, contenu: Buffer | string | number): Buffer =>
  typeof contenu === 'number'
    ? Buffer.concat([varint(num << 3), varint(contenu)])
    : Buffer.concat([varint((num << 3) | 2), varint(Buffer.byteLength(contenu)), Buffer.from(contenu)]);
const infoTexte = (nom: string): Buffer =>
  Buffer.concat([champ(1, nom), champ(2, champ(1, Buffer.concat([champ(1, 8), champ(2, champ(1, champ(2, 'n')))])))]);
function modeleConstant(valeurs: Buffer[], dims: number[]): Buffer {
  const tenseur = Buffer.concat([...dims.map((d) => champ(1, d)), champ(2, 8), ...valeurs.map((v) => champ(6, v))]);
  const attribut = Buffer.concat([champ(1, 'value'), champ(20, 4), champ(5, tenseur)]);
  const noeud = Buffer.concat([champ(2, 'reponse'), champ(4, 'Constant'), champ(5, attribut)]);
  const graphe = Buffer.concat([champ(1, noeud), champ(2, 'g'), champ(11, infoTexte('texte')), champ(12, infoTexte('reponse'))]);
  return Buffer.concat([champ(1, 8), champ(8, Buffer.concat([champ(1, ''), champ(2, 17)])), champ(7, graphe)]);
}

let banc = '';
let dossier = '';
const texteVersTexte = join(DONNEES, 'texte-vers-texte.onnx');

function appeler(args: string[], env: NodeJS.ProcessEnv = {}, delaiMs = 120_000) {
  const r = lancer(banc, args, { delaiMs, env });
  const champs: Record<string, string> = {};
  for (const ligne of r.sortie.split('\n')) {
    const i = ligne.indexOf('=');
    if (i > 0) champs[ligne.slice(0, i)] = ligne.slice(i + 1);
  }
  return { ...r, champs };
}

beforeAll(() => {
  if (INJOUABLE) return;
  const paquet = exiger(join(cacheMoteurs(), 'onnxruntime', 'microsoft.ml.onnxruntime.1.32.0.nupkg'));
  dossier = dossierRevue('onnx');
  const x = join(dossier, 'x');
  if (!existsSync(join(x, 'runtimes', 'osx-arm64', 'native', 'libonnxruntime.dylib'))) {
    execFileSync('unzip', ['-q', '-o', paquet, 'build/native/include/*', 'runtimes/osx-arm64/native/libonnxruntime.dylib', '-d', x]);
  }
  // L'enveloppe inclut <onnxruntime/onnxruntime_c_api.h>, comme dans le XCFramework.
  for (const h of readdirSync(join(x, 'build', 'native', 'include'))) {
    ecrire(join(dossier, 'inc', 'onnxruntime', h), readFileSync(join(x, 'build', 'native', 'include', h)));
  }
  mkdirSync(join(dossier, 'lib'), { recursive: true });
  copyFileSync(join(x, 'runtimes', 'osx-arm64', 'native', 'libonnxruntime.dylib'), join(dossier, 'lib', 'libonnxruntime.dylib'));
  if (!existsSync(join(dossier, 'lib', 'libonnxruntime.1.dylib'))) symlinkSync('libonnxruntime.dylib', join(dossier, 'lib', 'libonnxruntime.1.dylib'));
  ecrire(join(dossier, 'onnx_humalis.c'), ONNX_HUMALIS_C);
  ecrire(join(dossier, 'onnx_humalis.h'), ONNX_HUMALIS_H);
  ecrire(join(dossier, 'banc.c'), BANC);
  ecrire(join(dossier, 'espion.c'), ESPION);
  ecrire(join(dossier, 'vide.onnx'), modeleConstant([], [0]));
  ecrire(join(dossier, 'octets.onnx'), modeleConstant([Buffer.from('avant\0apres\xff', 'latin1')], [1]));
  const modele = readFileSync(texteVersTexte);
  for (const n of [1, 20, 60, 120, modele.length - 1]) ecrire(join(dossier, `coupe-${n}.onnx`), modele.subarray(0, n));
  banc = construireBanc(
    dossier,
    'banc-onnx',
    ['onnx_humalis.c', 'banc.c', 'espion.c'].map((f) => join(dossier, f)),
    ['-std=c11', '-I', join(dossier, 'inc'), '-I', dossier],
    ['-L', join(dossier, 'lib'), '-lonnxruntime', '-framework', 'Foundation', `-Wl,-rpath,${join(dossier, 'lib')}`],
  );
}, 300_000);

describe.skipIf(INJOUABLE)('ONNX Runtime : rien ne quitte l’appareil', () => {
  it('une exécution ne construit aucune requête vers le collecteur de télémétrie de Microsoft', () => {
    const r = appeler(['un', texteVersTexte, 'Bonjour'], { ATTENTE: '20' });
    expect(faute(r), r.erreurs.slice(-2000)).toBe('');
    expect(r.erreurs).toContain('espion pose=1');
    expect(r.champs.texte).toBe('BONJOUR');
    expect(r.erreurs.match(/espion requete=[^\n]*/g) ?? []).toEqual([]);
  }, 120_000);
});

describe.skipIf(INJOUABLE)('ONNX Runtime : l’enveloppe C reste dans ses tampons (vérifié sain)', () => {
  it('une réponse de 64 Kio ou plus est refusée entière, avec un message clair, sans écrire au-delà', () => {
    for (const [texte, cap] of [['long:70000', '65536'], ['long:100', '50'], ['long:7', '7']] as const) {
      const r = appeler(['un', texteVersTexte, texte, cap]);
      expect(faute(r), r.erreurs.slice(-2000)).toBe('');
      expect(r.champs.rc, `${texte} dans ${cap}`).toBe('-3');
      expect(r.champs.erreur).toBe(REFUS_REPONSE_ONNX_LONGUE);
      expect(r.champs.texte ?? '').toBe('');
    }
    const limite = appeler(['un', texteVersTexte, 'long:65535', '65536']);
    expect(limite.champs.rc, 'la plus longue réponse permise').toBe('0');
    expect(limite.champs.texte?.length).toBe(65_535);
    expect(appeler(['un', texteVersTexte, 'long:65536', '65536']).champs.rc).toBe('-3');
    const juste = appeler(['un', texteVersTexte, 'long:7', '8']);
    expect(juste.champs.rc).toBe('0');
    expect(juste.champs.texte).toBe('AAAAAAA');
  }, 120_000);

  it('une sortie sans élément est refusée ; une réponse qui contient un octet nul est refusée entière, jamais coupée', () => {
    const vide = appeler(['un', join(dossier, 'vide.onnx'), 'x']);
    expect(faute(vide), vide.erreurs.slice(-2000)).toBe('');
    expect(vide.champs.rc).toBe('-3');
    expect(vide.champs.erreur).toBe("Le modèle ONNX n'a pas renvoyé de texte.");
    const octets = appeler(['un', join(dossier, 'octets.onnx'), 'x']);
    expect(faute(octets), octets.erreurs.slice(-2000)).toBe('');
    expect(octets.champs.rc).toBe('-3');
    expect(octets.champs.texte ?? '').toBe('');
    expect(octets.champs.erreur).toBe(REFUS_REPONSE_ONNX_NULLE);
  }, 120_000);

  it('un texte d’entrée s’arrête à son octet nul dans l’interface C : d’où le refus avant l’appel (octet-nul.test.ts)', () => {
    const r = appeler(['un', texteVersTexte, 'nul']);
    expect(faute(r), r.erreurs.slice(-2000)).toBe('');
    expect(r.champs.texte).toBe('BONJOUR');
  }, 120_000);

  it('un modèle tronqué est refusé par le moteur, à toutes les longueurs essayées', () => {
    for (const n of [1, 20, 60, 120, readFileSync(texteVersTexte).length - 1]) {
      const r = appeler(['un', join(dossier, `coupe-${n}.onnx`), 'Bonjour']);
      expect(faute(r), r.erreurs.slice(-2000)).toBe('');
      expect(r.signal).toBeNull();
      expect(r.champs.rc, `${n} octets`).toBe('-3');
      expect(r.champs.erreur).toMatch(/^Load model from .* failed:/);
    }
  }, 120_000);

  it('huit fils lancent 160 exécutions en même temps : toutes réussissent, sans faute', () => {
    const r = appeler(['simultane', texteVersTexte, 'Bonjour']);
    expect(faute(r), r.erreurs.slice(-2000)).toBe('');
    expect(r.champs.ok).toBe('160');
  }, 120_000);
});
