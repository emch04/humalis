/**
 * Revue 4.0.0 — la physique native (physique_humalis.cpp sur Jolt), compilée hors de l'application avec
 * AddressSanitizer et UndefinedBehaviorSanitizer, appelée par un banc comme Physique.swift et Physique.kt (JNI).
 * Les données sont celles d'un pack de ressources abîmé ou piégé : un modèle (.hmod) dont les indices ne
 * correspondent pas aux sommets, ou des arguments invalides à l'entrée du C++.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { clang, dossierConstruction, faute, inclureJni, lancer, rapport } from './aide-natif.js';
import { construirePhysique } from './bancs-natifs.js';

const pret = clang() !== null && inclureJni() !== null;
let banc = '';
let numero = 0;

function scenario(texte: string, allocationMaxMo?: number) {
  const chemin = join(dossierConstruction(), `physique-${process.pid}-${numero++}.txt`);
  writeFileSync(chemin, texte);
  return lancer(banc, [chemin], { allocationMaxMo });
}

/** Un cube de 8 sommets et 12 triangles. */
const CUBE_POINTS = '-1 -1 -1  1 -1 -1  1 1 -1  -1 1 -1  -1 -1 1  1 -1 1  1 1 1  -1 1 1';
const CUBE_INDICES = '0 1 2 0 2 3 4 5 6 4 6 7 0 1 5 0 5 4 2 3 7 2 7 6 1 2 6 1 6 5 0 3 7 0 7 4';

describe.skipIf(!pret)('revue 4.0.0 — physique native sous AddressSanitizer', () => {
  beforeAll(async () => {
    banc = await construirePhysique();
  }, 30 * 60_000);

  /** Le scénario passe sans faute de mémoire, sans comportement indéfini, sans allocation de plus de 256 Mo. */
  function sain(texte: string): void {
    const r = scenario(texte, 256);
    expect(faute(r.sortie), rapport(r)).toBeNull();
    expect(r.code, rapport(r)).toBe(0);
    expect(r.sortie).toContain('banc physique : terminé');
  }
  const lecture = (formes: string) => `debut\n${formes}\nfin\navancer 10\nrayon 0 10 0 0 -1 0 20\n`;

  it('un modèle cohérent, fixe puis mobile, tombe et se relit sans faute', () => {
    const r = scenario(`modele cube 8 ${CUBE_POINTS} 36 ${CUBE_INDICES}
debut
forme 3 0 cube 0 0 0 1 1 1
forme 1 1 - 0 5 0 1 1 1
fin
avancer 30
modele-jni cube2 24 ${CUBE_POINTS} 36 ${CUBE_INDICES}
debut
forme 3 1 cube2 0 3 0 1 1 1
fin
avancer 30
rayon 0 10 0 0 -1 0 20
`);
    expect(faute(r.sortie), rapport(r)).toBeNull();
    expect(r.code, rapport(r)).toBe(0);
  });

  describe('un modèle dont les indices ne correspondent pas aux sommets', () => {
    it('un indice au-delà des sommets (3 sur 3 sommets, puis 0xFFFFFFFF) ne fait pas lire hors du tableau', () => {
      // La forme fixe d'un modèle est un maillage : chaque indice désigne un sommet (g.points[k * 3]).
      sain(`modele m 3 0 0 0 1 0 0 0 1 0 3 0 1 3\n${lecture('forme 3 0 m 0 0 0 1 1 1')}`);
      sain(`modele m 3 0 0 0 1 0 0 0 1 0 3 0 1 4294967295\n${lecture('forme 3 0 m 0 0 0 1 1 1')}`);
    });

    it('par JNI aussi (un IntArray d’indices négatifs ou trop grands, comme Physique.kt le passe)', () => {
      sain(`modele-jni m 9 0 0 0 1 0 0 0 1 0 3 0 1 -1\n${lecture('forme 3 0 m 0 0 0 1 1 1')}`);
      sain(`modele-jni m 9 0 0 0 1 0 0 0 1 0 6 0 1 2 0 2 99\n${lecture('forme 3 0 m 0 0 0 1 1 1')}`);
    });

    it('pointeurs nuls ou longueurs négatives à l’entrée de hp_modele sont refusés sans planter', () => {
      for (const cas of ['nul', 'negatif-points', 'negatif-indices', 'points-nuls', 'indices-nuls']) {
        sain(`modele-invalide ${cas}\n${lecture('forme 3 0 m 0 0 0 1 1 1')}`);
      }
    });

    it('autour : un modèle vide, des triangles incomplets, un modèle refusé puis un modèle correct sous le même nom', () => {
      sain(`modele v 0 0\n${lecture('forme 3 0 v 0 0 0 1 1 1\nforme 3 1 v 0 3 0 1 1 1')}`);
      sain(`modele t 3 0 0 0 1 0 0 0 1 0 4 0 1 2 0\n${lecture('forme 3 0 t 0 0 0 1 1 1')}`);
      sain(`modele-jni j 8 0 0 0 1 0 0 0 1 3 0 1 2\n${lecture('forme 3 0 j 0 0 0 1 1 1')}`);
      const r = scenario(`modele m 3 0 0 0 1 0 0 0 1 0 3 0 1 7\nmodele m 8 ${CUBE_POINTS} 36 ${CUBE_INDICES}\n${lecture('forme 3 0 m 0 0 0 1 1 1')}`, 256);
      expect(faute(r.sortie), rapport(r)).toBeNull();
      // Le rayon lancé de y = 10 vers le bas touche le haut du cube correct (y = 1) : 9 mètres.
      expect(r.sortie, rapport(r)).toContain('rayon 1 9');
    });
  });
});
