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
import { HUMALIS_SYMBOLIQUE_CPP, HUMALIS_SYMBOLIQUE_H } from '../../src/cibles/commun/symbolique-natif.js';
import { cacheMoteurs, construireBanc, dossierRevue, ecrire, exiger, faute, lancer } from './aide-moteurs.js';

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
  const racine = join(cacheMoteurs(), 'symbolique');
  const inst = exiger(join(racine, 'install-0.15.0-darwin-arm64'));
  const boost = exiger(join(racine, 'boost-headers-1.87.0'));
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

describe('SymEngine natif : puissances qui contournaient la garde', () => {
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
