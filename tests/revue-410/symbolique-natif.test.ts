/**
 * Revue 4.1.0 : l'enveloppe C++ de SymEngine (humalis-symbolique.cpp, couches Y1 à Y5), compilée hors de l'application
 * sous AddressSanitizer et UndefinedBehaviorSanitizer contre le SymEngine du cache (boostmp), appelée comme
 * « lire formule » d'un programme C produit : hs_fixer_delai_ms, hs_lire_formule, une opération, hs_en_texte.
 *
 * libsymengine.a n'est pas instrumentée : les vecteurs qu'elle remplit déclenchent de faux « container-overflow »
 * (vérifié : le même appel sans cette détection rend le bon résultat), d'où detect_container_overflow=0.
 */
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { HUMALIS_SYMBOLIQUE_CPP, HUMALIS_SYMBOLIQUE_H, preparerLibSymEngineNative } from '../../src/cibles/commun/symbolique-natif.js';
import { cacheMoteurs, construireBanc, dossierRevue, ecrire, exiger, faute, lancer, injouable } from './aide-moteurs.js';

const INJOUABLE = injouable();

const BANC = `#include "humalis-symbolique.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
int main(int argc, char **argv) {
  FILE *fp = fopen(argv[1], "rb");
  if (!fp) return 2;
  static char texte[1 << 20];
  size_t n = fread(texte, 1, sizeof(texte) - 1, fp);
  fclose(fp);
  texte[n] = 0;
  hs_fixer_delai_ms(5000);
  HSFormule *f = hs_lire_formule(texte);
  if (!f) { printf("refus: %s\\n", hs_derniere_erreur()); return 0; }
  const char *op = argc > 2 ? argv[2] : "texte";
  HSFormule *g = f;
  HSFormule *x = hs_symbole("x");
  if (!strcmp(op, "developper")) g = hs_developper(f);
  else if (!strcmp(op, "simplifier")) g = hs_simplifier(f);
  else if (!strcmp(op, "factoriser")) g = hs_factoriser(f);
  else if (!strcmp(op, "deriver")) g = hs_derivee(f, x, 3);
  else if (!strcmp(op, "primitive")) g = hs_primitive(f, x);
  else if (!strcmp(op, "puissance")) { HSFormule *e = hs_lire_formule(argv[3]); g = e ? hs_puissance(f, e) : NULL; hs_liberer(e); }
  else if (!strcmp(op, "substituer")) {
    HSFormule *v = hs_lire_formule(argv[3]);
    const HSFormule *anciens[1] = { x };
    const HSFormule *nouveaux[1] = { v };
    g = v ? hs_substituer(f, 1, anciens, nouveaux) : NULL;
    hs_liberer(v);
  }
  hs_liberer(x);
  if (!g) { printf("refus: %s\\n", hs_derniere_erreur()); hs_liberer(f); return 0; }
  char *t = hs_en_texte(g);
  printf("ok: %.120s (longueur %zu)\\n", t ? t : "(nul)", t ? strlen(t) : (size_t)0);
  hs_liberer_texte(t);
  if (g != f) hs_liberer(g);
  hs_liberer(f);
  return 0;
}
`;

let banc = '';
let dossier = '';
let numero = 0;

beforeAll(() => {
  if (INJOUABLE) return;
  // SymEngine avec nos gardes : construit une fois dans le cache (quelques minutes), puis repris.
  const { dossierInstall: inst } = preparerLibSymEngineNative({ cache: cacheMoteurs() });
  const boost = exiger(join(cacheMoteurs(), 'symbolique', 'boost-headers-1.87.0'));
  dossier = dossierRevue('symbolique');
  ecrire(join(dossier, 'humalis-symbolique.h'), HUMALIS_SYMBOLIQUE_H);
  ecrire(join(dossier, 'humalis-symbolique.cpp'), HUMALIS_SYMBOLIQUE_CPP);
  ecrire(join(dossier, 'banc.cpp'), BANC);
  banc = construireBanc(
    dossier,
    'banc-symbolique',
    [join(dossier, 'humalis-symbolique.cpp'), join(dossier, 'banc.cpp')],
    ['-std=c++17', '-O1', '-I', dossier, '-isystem', join(inst, 'include'), '-isystem', boost],
    [exiger(join(inst, 'lib', 'libsymengine.a')), join(inst, 'lib', 'libteuchos.a')],
    true,
  );
}, 600_000);

/** Lit la formule comme « lire formule », applique l'opération ; 20 s au plus (le délai de l'enveloppe est de 5 s). */
function formule(texte: string, op = 'texte', arg?: string) {
  const fichier = join(dossier, `f${process.pid}-${numero++}.txt`);
  ecrire(fichier, texte);
  const debut = Date.now();
  const r = lancer(banc, [fichier, op, ...(arg !== undefined ? [arg] : [])], {
    delaiMs: 20_000,
    env: { ASAN_OPTIONS: 'detect_leaks=0:detect_container_overflow=0:halt_on_error=1' },
  });
  return { ...r, ms: Date.now() - debut };
}

function sansFaute(r: ReturnType<typeof formule>): void {
  expect(faute(r), r.erreurs).toBe('');
  expect(r.signal, `arrêté par ${r.signal} après ${r.ms} ms`).toBeNull();
  expect(r.code).toBe(0);
}

/**
 * Les voies par lesquelles un nombre démesuré se formait hors de vue de l'enveloppe : un nombre complexe, une base qui ne
 * devient un nombre qu'après la substitution, et surtout SymEngine lui-même, qui additionne les exposants d'un produit.
 * La garde est donc dans sa puissance d'entiers (symbolique-gardes.ts). Aucune de ces formules ne doit tenir le fil : un
 * refus ou un résultat, vite.
 */
const X3 = Array.from({ length: 60 }, (_, i) => `${[3, 5, 7, 11, 13, 17, 19, 23, 29, 31][i % 10]! + 30 * Math.floor(i / 10)}^9999`).join('*');
const VOIES: readonly (readonly [string, string, string?])[] = [
  // Nombres complexes.
  ['(1+sqrt(-1))^(10^7)', 'texte'], ['(2*sqrt(-1))^(10^7)', 'texte'], ['(3+sqrt(-4))^(10^7)', 'texte'],
  ['x^(10^7)', 'substituer', '1+sqrt(-1)'], ['x^(10^7)', 'substituer', 'sqrt(-4)'], ['sqrt(-4)', 'puissance', '10^7'],
  ['(1+I)^x*(1+I)^(10^7-x)', 'texte'], ['(1/2+I/3)^x*(1/2+I/3)^(10^7-x)', 'texte'],
  // Une base ou un exposant qui n'apparaît qu'après la substitution.
  ['(x+2)^(10^7)', 'substituer', '1'], ['(x-1)^(-10^7)', 'substituer', '1/2'], ['abs(x)^(10^7)', 'substituer', '-2'],
  ['sin(x)^(10^7)', 'substituer', 'pi/6'], ['cos(x)^(10^7)', 'substituer', 'pi/4'], ['(2^x)^x', 'substituer', '9999'],
  ['2^(x^2)', 'substituer', '9999'], ['2^(x/2)', 'substituer', '20000001'], ['2^x*3^(x^3)', 'substituer', '999'],
  // Les exposants d'un produit, additionnés par SymEngine.
  ['2^(x+10^7)*2^(-x)', 'texte'], ['2^(x+10^7)/2^x', 'texte'], ['2^(10^7*x)*2^(10^7-10^7*x)', 'texte'],
  ['(3/2)^(x+10^7)*(3/2)^(-x)', 'texte'], ['(2^(x+10^7)*2^(-x))^(1/2)', 'texte'],
  // Le même produit, formé par un développement ou une dérivée.
  ['2^(x+10^7)*(1+2^(-x))', 'developper'], ['2^(x+10^7)*(1+2^(-x))', 'deriver'], ['exp(10000000*ln(2))', 'simplifier'],
  ['2^(x+10^7)*(1+2^(-x))', 'simplifier'], ['2^(x+10^7)*(1+2^(-x))', 'primitive'], ['2^(x+10^7)*(1+2^(-x))', 'substituer', '1'],
  // Les racines et les produits de grands nombres permis.
  ['(10^9999+7)^(1/3)', 'texte'], ['(10^9999+7)^(1/7)', 'texte'], ['2^(1/10^7)', 'texte'], [X3, 'texte'], [`(${X3})^20`, 'texte'],
  [`x*${X3}`, 'texte'], [`(x+${X3})*y`, 'texte'], [X3.split('*').slice(0, 17).join('*'), 'texte'], [`sqrt(${X3})`, 'texte'], [`1/(${X3})+1/(${X3}+1)`, 'texte'],
];
describe.skipIf(INJOUABLE)('SymEngine natif : aucune voie ne forme un nombre démesuré', () => {
  it.each(VOIES.map(([texte, op, arg]) => [texte.length > 60 ? `${texte.slice(0, 57)}…` : texte, `${op}${arg ? ` ${arg}` : ''}`, texte, op, arg] as const))('« %s » (%s) répond vite', (_titre, _action, texte, op, arg) => {
    const r = formule(texte, op, arg);
    sansFaute(r);
    expect(r.sortie).toMatch(/^(refus|ok): /);
    expect(r.ms).toBeLessThan(5000);
  }, 60_000);

  it('les racines restent exactes, et la puissance permise la plus grande aussi', () => {
    expect(formule('(10^9999)^(1/3)').sortie.trim()).toBe(`ok: 1${'0'.repeat(119)} (longueur 3334)`);
    expect(formule('(7^1001)^(1/7)').sortie.trim()).toBe(`ok: ${String(7n ** 143n).slice(0, 120)} (longueur ${String(7n ** 143n).length})`);
    expect(formule('8^(1/3)').sortie.trim()).toBe('ok: 2 (longueur 1)');
    expect(formule('(-27)^(1/3)').sortie).toMatch(/^ok: 3\*/);
    expect(formule('10^9999').sortie.trim()).toBe(`ok: 1${'0'.repeat(119)} (longueur 10000)`);
    expect(formule('(1+I)^8').sortie.trim()).toBe('ok: 16 (longueur 2)');
  }, 60_000);
});

describe.skipIf(INJOUABLE)('SymEngine natif : puissances qui contournaient la garde', () => {
  for (const [texte, op, arg] of [
    ['2^(20000001/2)', 'texte'],
    ['sqrt(2)^(10^7)', 'texte'],
    ['(2*x)^(10^7)', 'texte'],
    ['(3/2*x)^(10^7)', 'texte'],
    ['sqrt(2)', 'puissance', '10^7'],
    ['x^(10^7)', 'substituer', 'sqrt(2)'],
  ] as const) {
    it(`« ${texte} »${op === 'texte' ? '' : ` (${op} ${arg})`} est refusé vite, sans bloquer le fil`, () => {
      const r = formule(texte, op, arg);
      sansFaute(r);
      expect(r.sortie).toMatch(/^refus: .*(trop grand|taille maximale)/);
      expect(r.ms).toBeLessThan(5000);
    });
  }

  for (const [texte, attendu] of [
    ['2^10000', /^ok: 19950631168807583848/],
    ['sqrt(2)^2000', /^ok: 1071508607186267320948/],
    ['2^(7/2)', /^ok: 8\*sqrt\(2\)|^ok: 8\*2\^\(1\/2\)/],
    ['x^(10^30)', /^ok: x\^1000000000000000000000000000000 /],
    ['(x+2)^(10^6)', /^ok: \(2 \+ x\)\^1000000 /],
    ['(x^(1/2))^(10^7)', /^ok: x\^5000000 /],
    ['(-1)^(10^30)', /^ok: 1 /],
    ['(1/2)^(1/3)', /^ok: /],
  ] as const) {
    it(`« ${texte} » reste accepté`, () => {
      const r = formule(texte);
      sansFaute(r);
      expect(r.sortie).toMatch(attendu);
    });
  }
});

const BANC_PROFOND = `#include "humalis-symbolique.h"
#include <pthread.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
/* Comme une application : une formule construite par boucle (sin(f), ou substitution de x par f), puis imprimée et
   dérivée, sur un fil secondaire à la pile de 512 Ko (celle d'un fil secondaire sous iOS). */
static int n_tours;
static const char *mode;
static void *travail(void *arg) {
  (void)arg;
  hs_fixer_delai_ms(5000);
  HSFormule *x = hs_symbole("x");
  HSFormule *f = hs_fonction_unaire(1, x);
  for (int i = 0; i < n_tours && f; i++) {
    HSFormule *g;
    if (!strcmp(mode, "substituer")) {
      const HSFormule *anciens[1] = { x };
      const HSFormule *nouveaux[1] = { f };
      g = hs_substituer(f, 1, anciens, nouveaux);
    } else {
      g = hs_fonction_unaire(1, f);
    }
    hs_liberer(f);
    f = g;
  }
  if (!f) { printf("refus: %s\\n", hs_derniere_erreur()); hs_liberer(x); return NULL; }
  char *t = hs_en_texte(f);
  HSFormule *d = hs_derivee(f, x, 1);
  printf("ok: texte %zu, derivee %s\\n", t ? strlen(t) : (size_t)0, d ? "oui" : hs_derniere_erreur());
  hs_liberer_texte(t);
  hs_liberer(d);
  hs_liberer(f);
  hs_liberer(x);
  return NULL;
}
int main(int argc, char **argv) {
  n_tours = atoi(argv[1]);
  mode = argv[2];
  pthread_attr_t a;
  pthread_attr_init(&a);
  pthread_attr_setstacksize(&a, 512 * 1024);
  pthread_t t;
  if (pthread_create(&t, &a, travail, NULL) != 0) return 3;
  pthread_join(t, NULL);
  return 0;
}
`;

describe.skipIf(INJOUABLE)('SymEngine natif : profondeur des formules construites par l’API', () => {
  let bancProfond = '';
  beforeAll(() => {
    const racine = join(cacheMoteurs(), 'symbolique');
    const inst = join(racine, 'install-0.15.0-darwin-arm64');
    ecrire(join(dossier, 'profond.c'), BANC_PROFOND);
    // Construction de production (-O2, sans sanitiseur) : c'est la pile réelle d'un fil secondaire qui compte ici.
    bancProfond = construireBanc(
      dossier,
      'banc-profond',
      [join(dossier, 'humalis-symbolique.cpp'), join(dossier, 'profond.c')],
      ['-O2', '-I', dossier, '-isystem', join(inst, 'include'), '-isystem', join(racine, 'boost-headers-1.87.0'), '-x', 'c++', '-std=c++17'],
      ['-x', 'none', join(inst, 'lib', 'libsymengine.a'), join(inst, 'lib', 'libteuchos.a')],
      true,
      false,
    );
  }, 600_000);

  for (const [tours, mode] of [
    [20000, 'sin'],
    [12, 'substituer'],
  ] as const) {
    it(`${tours} tours de « ${mode} » sont refusés proprement, sans déborder la pile d'un fil de 512 Ko`, () => {
      const r = lancer(bancProfond, [String(tours), mode], { delaiMs: 60_000 });
      expect(r.signal, r.erreurs.slice(0, 400)).toBeNull();
      expect(r.code).toBe(0);
      expect(r.sortie).toMatch(/^refus: la formule est trop profondement imbriquee/);
    });
  }

  it('une formule de 400 niveaux reste imprimée et dérivée sur ce fil', () => {
    const r = lancer(bancProfond, ['400', 'sin'], { delaiMs: 60_000 });
    expect(r.signal, r.erreurs.slice(0, 400)).toBeNull();
    expect(r.sortie).toMatch(/^ok: texte \d+, derivee/);
  });
});
