/**
 * Revue 4.1.0 : l'enveloppe C de HiGHS (humalis-optim.c), compilée hors de l'application sous AddressSanitizer et
 * UndefinedBehaviorSanitizer contre le HiGHS du cache, appelée comme le programme C produit appelle
 * « resoudre fichier modele » : ho_resoudre_fichier_modele(chemin, delai, 0, 1), puis lecture des noms.
 */
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { HUMALIS_OPTIM_C, HUMALIS_OPTIM_H } from '../../src/cibles/commun/optim-natif.js';
import { cacheMoteurs, construireBanc, dossierRevue, ecrire, exiger, faute, lancer, injouable } from './aide-moteurs.js';

const INJOUABLE = injouable();

const BANC = `#include "humalis-optim.h"
#include <stdio.h>
#include <string.h>
int main(int argc, char **argv) {
  HOResultat r = ho_resoudre_fichier_modele(argv[1], 5.0, 0, 1);
  printf("statut=%d n=%d\\n", (int)r.statut, r.nb_variables);
  for (int i = 0; r.noms && i < r.nb_variables; i++) printf("nom %d longueur=%zu\\n", i, strlen(r.noms[i]));
  for (int i = 0; r.valeurs && i < r.nb_variables; i++) printf("valeur %d=%g\\n", i, r.valeurs[i]);
  printf("erreur=%s\\n", r.erreur);
  ho_liberer_resultat(&r);
  return 0;
}
`;

let banc = '';
let dossier = '';

function modeleLp(nom: string): string {
  return `Maximize\n obj: ${nom}\nSubject To\n c1: ${nom} <= 4\nBounds\n 0 <= ${nom} <= 10\nEnd\n`;
}

beforeAll(() => {
  if (INJOUABLE) return;
  const highs = exiger(join(cacheMoteurs(), 'highs', 'install-1.16.1-darwin-arm64'));
  dossier = dossierRevue('optim-highs');
  ecrire(join(dossier, 'humalis-optim.h'), HUMALIS_OPTIM_H);
  ecrire(join(dossier, 'humalis-optim.c'), HUMALIS_OPTIM_C);
  ecrire(join(dossier, 'banc.c'), BANC);
  banc = construireBanc(
    dossier,
    'banc-optim',
    [join(dossier, 'humalis-optim.c'), join(dossier, 'banc.c')],
    ['-I', dossier, '-I', join(highs, 'include', 'highs'), '-I', join(highs, 'include')],
    [exiger(join(highs, 'lib', 'libhighs.a')), '-lc++'],
  );
}, 120_000);

describe.skipIf(INJOUABLE)('HiGHS natif : noms de variables lus dans un fichier modèle', () => {
  it('un nom de 2000 caractères dans un .lp est rendu entier, sans écrire hors du tampon', () => {
    const nom = 'x' + 'a'.repeat(1999);
    ecrire(join(dossier, 'long.lp'), modeleLp(nom));
    const r = lancer(banc, ['long.lp'], { cwd: dossier });
    expect(faute(r), r.erreurs).toBe('');
    expect(r.code).toBe(0);
    expect(r.sortie).toContain('statut=0 n=1');
    expect(r.sortie).toContain('nom 0 longueur=2000');
    expect(r.sortie).toContain('valeur 0=4');
  });

  it('un nom très long dans un .mps libre est rendu entier, sans écrire hors du tampon', () => {
    const nom = 'y'.repeat(5000);
    ecrire(
      join(dossier, 'long.mps'),
      `NAME essai\nROWS\n N obj\n L c1\nCOLUMNS\n ${nom} obj 1 c1 1\nRHS\n rhs c1 3\nBOUNDS\n UP bnd ${nom} 10\nENDATA\n`,
    );
    const r = lancer(banc, ['long.mps'], { cwd: dossier });
    expect(faute(r), r.erreurs).toBe('');
    expect(r.code).toBe(0);
    expect(r.sortie).toContain('n=1');
    expect(r.sortie).toContain('nom 0 longueur=5000');
  });

  it('un nom de 511 caractères (la limite du contrat HiGHS) et un nom court restent rendus tels quels', () => {
    for (const nom of ['x', 'z'.repeat(511)]) {
      ecrire(join(dossier, 'borne.lp'), modeleLp(nom));
      const r = lancer(banc, ['borne.lp'], { cwd: dossier });
      expect(faute(r), r.erreurs).toBe('');
      expect(r.sortie).toContain(`nom 0 longueur=${nom.length}`);
    }
  });

  it('les fichiers incohérents restent refusés proprement', () => {
    ecrire(join(dossier, 'nul.lp'), Buffer.from('Maximize\n obj: x\0\nEnd\n'));
    ecrire(join(dossier, 'casse.lp'), 'Maximize\n obj: 3 x +\nSubject To\n c1: <= <= 4\nEnd\n');
    for (const [fichier, attendu] of [
      ['nul.lp', 'octets nuls'],
      ['../long.lp', 'remonter'],
      ['/etc/hosts.lp', 'chemin absolu'],
      ['casse.lp', 'statut=5'],
    ] as const) {
      const r = lancer(banc, [fichier], { cwd: dossier });
      expect(faute(r), r.erreurs).toBe('');
      expect(r.code).toBe(0);
      expect(r.sortie).toContain(attendu);
    }
  });
});
