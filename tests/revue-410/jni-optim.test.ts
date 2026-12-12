/**
 * Revue 4.1.0 : le pont JNI Android de l'optimisation (pont_jni.cpp, produit par fichiersOptimAndroid) appelé avec un
 * faux JNIEnv borné, compilé avec humalis-optim.c et le HiGHS du cache sous AddressSanitizer et
 * UndefinedBehaviorSanitizer : tableaux de longueurs incohérentes, décalages de contraintes hors des termes.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { fichiersOptimAndroid } from '../../src/cibles/android/optim.js';
import { cacheMoteurs, construireBanc, dossierRevue, ecrire, exiger, faute, lancer } from './aide-moteurs.js';

const ICI = new URL('.', import.meta.url).pathname;
/** Le JDK (pour jni.h seulement) : JAVA_HOME, sinon celui que désigne macOS. */
function jdk(): string {
  if (process.env.JAVA_HOME) return process.env.JAVA_HOME;
  const r = spawnSync('/usr/libexec/java_home', [], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error('aucun JDK trouvé (JAVA_HOME ou /usr/libexec/java_home) : il faut jni.h');
  return r.stdout.trim();
}
const JDK = jdk();

const BANC = `#include "faux-jni.h"
#include "pont_jni.cpp"
#include <cmath>
static FauxTableau *ent(std::vector<jint> v) { auto *t = new FauxTableau{0, v, {}}; return t; }
static FauxTableau *dbl(std::vector<jdouble> v) { auto *t = new FauxTableau{1, {}, v}; return t; }
#define J(x) reinterpret_cast<jintArray>(x)
#define D(x) reinterpret_cast<jdoubleArray>(x)
int main(int argc, char **argv) {
  std::string s = argv[1];
  const double inf = INFINITY;
  std::vector<jdouble> basses = {0}, hautes = {10}, couts = {1}, cb = {-inf}, ch = {4}, coeffs = {1};
  std::vector<jint> sortes = {0}, offsets = {0, 1}, indices = {0};
  if (s == "decalage") offsets = {0, 100000};
  if (s == "negatif") offsets = {-100000, 1};
  if (s == "decroissant") { offsets = {1, 0}; }
  if (s == "hautes-courtes") hautes = {};
  if (s == "coeffs-courts") coeffs = {};
  if (s == "bornes-contraintes-courtes") ch = {};
  JNIEnv *env = faux_jni_env();
  jstring r = Java_org_essai_OptimHumalis_nativeResoudre(env, nullptr, -1, 0.0, D(dbl(basses)), D(dbl(hautes)), D(dbl(couts)),
    J(ent(sortes)), J(ent(offsets)), J(ent(indices)), D(dbl(coeffs)), D(dbl(cb)), D(dbl(ch)), 5.0);
  std::printf("rendu=%s\\n", r ? reinterpret_cast<std::string *>(r)->c_str() : "(nul, exception en attente)");
  std::printf("fautes JNI=%d\\n", faux_jni_appels_fautifs);
  return 0;
}
`;

let banc = '';

beforeAll(() => {
  const highs = exiger(join(cacheMoteurs(), 'highs', 'install-1.16.1-darwin-arm64'));
  exiger(join(JDK, 'include', 'jni.h'));
  const dossier = dossierRevue('jni-optim');
  const fichiers = fichiersOptimAndroid('org.essai', 'pont');
  for (const [chemin, contenu] of fichiers) ecrire(join(dossier, chemin), contenu);
  // Le pont est inclus par #include : son empreinte entre dans la source du banc, pour le recompiler quand il change.
  const empreinte = createHash('sha256').update(fichiers.get('pont/pont_jni.cpp')!).digest('hex');
  ecrire(join(dossier, 'banc.cpp'), `${BANC}// pont ${empreinte}\n`);
  const objetC = join(dossier, 'pont', 'humalis-optim.c');
  banc = construireBanc(
    dossier,
    'banc-jni-optim',
    [join(dossier, 'banc.cpp'), '-x', 'c', objetC, '-x', 'none'],
    ['-I', ICI, '-I', join(dossier, 'pont'), '-I', join(JDK, 'include'), '-I', join(JDK, 'include', 'darwin'), '-I', join(highs, 'include', 'highs'), '-I', join(highs, 'include')],
    [join(highs, 'lib', 'libhighs.a')],
    true,
  );
}, 300_000);

describe('pont JNI de l’optimisation : tableaux incohérents', () => {
  it('un modèle sain est résolu (témoin)', () => {
    const r = lancer(banc, ['sain']);
    expect(faute(r), r.erreurs).toBe('');
    expect(r.sortie).toMatch(/"statut":"optimal"/);
    expect(r.sortie).toContain('fautes JNI=0');
  });

  for (const cas of ['decalage', 'negatif', 'decroissant', 'hautes-courtes', 'coeffs-courts', 'bornes-contraintes-courtes']) {
    it(`« ${cas} » est refusé proprement : ni lecture hors des tableaux, ni appel JNI avec une exception en attente`, () => {
      const r = lancer(banc, [cas]);
      expect(faute(r), r.erreurs).toBe('');
      expect(r.code).toBe(0);
      expect(r.sortie).toContain('fautes JNI=0');
      expect(r.sortie).toMatch(/rendu=\{"erreur":/);
    });
  }
});
