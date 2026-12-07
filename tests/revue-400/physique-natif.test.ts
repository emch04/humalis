/**
 * Revue 4.0.0 — la physique native (physique_humalis.cpp sur Jolt), compilée hors de l'application avec
 * AddressSanitizer et UndefinedBehaviorSanitizer, appelée par un banc comme Physique.swift et Physique.kt (JNI).
 * Les données sont celles d'un pack de ressources abîmé ou piégé : un modèle (.hmod) dont les indices ne
 * correspondent pas aux sommets, ou des arguments invalides à l'entrée du C++.
 */
import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hasard } from '../aide-fuzzing.js';
import { clang, dossierConstruction, faute, inclureJni, lancer, rapport } from './aide-natif.js';
import { construirePhysique } from './bancs-natifs.js';

const pret = clang() !== null && inclureJni() !== null;
let banc = '';
let numero = 0;
const fichiersEcrits: string[] = [];

function scenario(texte: string, allocationMaxMo?: number) {
  const chemin = join(dossierConstruction(), `physique-${process.pid}-${numero++}.txt`);
  writeFileSync(chemin, texte);
  fichiersEcrits.push(chemin);
  return lancer(banc, [chemin], { allocationMaxMo });
}

/** Un cube de 8 sommets et 12 triangles. */
const CUBE_POINTS = '-1 -1 -1  1 -1 -1  1 1 -1  -1 1 -1  -1 -1 1  1 -1 1  1 1 1  -1 1 1';
const CUBE_INDICES = '0 1 2 0 2 3 4 5 6 4 6 7 0 1 5 0 5 4 2 3 7 2 7 6 1 2 6 1 6 5 0 3 7 0 7 4';

describe.skipIf(!pret)('revue 4.0.0 — physique native sous AddressSanitizer', { timeout: 120_000 }, () => {
  beforeAll(async () => {
    banc = await construirePhysique();
  }, 30 * 60_000);

  // Les fichiers écrits par les essais partent à la fin.
  afterAll(() => {
    for (const chemin of fichiersEcrits) rmSync(chemin, { force: true });
  });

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

  describe('un terrain dont la grille ne correspond pas aux hauteurs', () => {
    it('par JNI, 64 × 64 colonnes et lignes annoncées pour 10 hauteurs ne font pas lire hors du FloatArray', () => {
      // Le lien JNI passe le tableau sans sa longueur : hp_terrain lit colonnes × lignes hauteurs.
      sain(`terrain-jni t 64 64 10 1 1 1 1 1 1 1 1 1 1\n${lecture('forme 6 0 t 0 0 0 10 2 10')}`);
    });

    it('par JNI, 65 536 × 65 536 annoncées pour aucune hauteur n’allouent pas 16 Go', () => {
      // Le lecteur Kotlin du .hterr compare hauteurs.size à colonnes * lignes en Int : 65 536 × 65 536 y vaut 0.
      sain(`terrain-jni t 65536 65536 0\n${lecture('forme 6 0 t 0 0 0 10 2 10')}`);
    });

    it('autour : une grille exacte, une grille rectangulaire rééchantillonnée, plus de hauteurs que la grille, et la couche C', () => {
      sain(`terrain-jni-uniforme t 33 33 1089 0.5\n${lecture('forme 6 0 t 0 0 0 10 2 10\nforme 1 1 - 0 5 0 1 1 1')}`);
      sain(`terrain-jni-uniforme r 40 25 1000 0.25\n${lecture('forme 6 0 r 0 0 0 10 2 10')}`);
      sain(`terrain-jni-uniforme p 16 16 300 0.25\n${lecture('forme 6 0 p 0 0 0 10 2 10')}`);
      sain(`terrain c 2 2 3 0 0 0\n${lecture('forme 6 0 c 0 0 0 10 2 10')}`);
      sain(`terrain c 4 4 16 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0\n${lecture('forme 6 0 c 0 0 0 10 2 10')}`);
      // Un terrain plat de 10 × 10 m, à la hauteur 0,5 × 2 = 1 m : le rayon tombé de y = 10 le touche à 9 m.
      const r = scenario(`terrain-jni-uniforme t 17 17 289 0.5\n${lecture('forme 6 0 t 0 0 0 10 2 10')}`, 256);
      expect(r.sortie, rapport(r)).toContain('rayon 1 9');
    });
  });

  describe('des valeurs non finies (NaN, infini) dans un modèle ou un terrain', () => {
    it('un NaN parmi les sommets d’un modèle mobile ne fait pas déborder l’enveloppe convexe de Jolt', () => {
      sain(`modele m 4 nan 0 0 1 0 0 0 1 0 0 0 1 6 0 1 2 1 2 3\n${lecture('forme 3 1 m 0 3 0 1 1 1')}`);
    });

    it('une hauteur infinie ne mène pas Jolt à convertir l’infini en entier', () => {
      sain(`terrain-jni-uniforme t 64 64 4096 inf\n${lecture('forme 6 0 t 0 0 0 10 2 10\nforme 1 1 - 0 5 0 1 1 1')}`);
    });

    it('autour : NaN dans un maillage fixe, -inf et NaN dans un terrain, grille rectangulaire avec inf, de très grandes valeurs finies (acceptées)', () => {
      sain(`modele f 4 0 nan 0 1 0 0 0 1 0 0 0 1 6 0 1 2 1 2 3\n${lecture('forme 3 0 f 0 0 0 1 1 1')}`);
      sain(`modele i 4 0 0 0 1 0 0 0 1 0 0 0 -inf 6 0 1 2 1 2 3\n${lecture('forme 3 1 i 0 3 0 1 1 1')}`);
      sain(`terrain-jni-uniforme n 8 8 64 nan\n${lecture('forme 6 0 n 0 0 0 10 2 10')}`);
      sain(`terrain-jni-uniforme m 8 8 64 -inf\n${lecture('forme 6 0 m 0 0 0 10 2 10')}`);
      sain(`terrain-jni-uniforme r 5 5 25 inf\n${lecture('forme 6 0 r 0 0 0 10 2 10')}`);
      sain(`modele g 4 1e30 0 0 -1e30 0 0 0 1e30 0 0 0 1e30 6 0 1 2 1 2 3\n${lecture('forme 3 1 g 0 3 0 1 1 1\nforme 3 0 g 0 0 0 1 1 1')}`);
      sain(`terrain-jni-uniforme e 8 8 64 1e30\n${lecture('forme 6 0 e 0 0 0 10 2 10')}`);
    });
  });

  describe('fuzzing (graine fixe) : modèles et terrains tirés au hasard', () => {
    it('60 modèles et 40 terrains aux tailles et valeurs piégées passent sans faute', () => {
      const tirer = hasard(0x4a4f4c54);
      const entier = (n: number) => Math.floor(tirer() * n);
      const valeur = () => [0, 1, -1, 0.5, 1e-30, 1e30, -1e30, 3.4e38, 'nan', 'inf', '-inf', tirer() * 10 - 5][entier(12)];
      let texte = '';
      for (let i = 0; i < 60; i++) {
        const np = entier(12);
        const points = Array.from({ length: np * 3 }, valeur).join(' ');
        const ni = entier(4) * 3 + (entier(4) === 0 ? 1 : 0);
        const indices = Array.from({ length: ni }, () => (entier(5) === 0 ? [np, np + 1, 4294967295, 2147483648][entier(4)] : entier(Math.max(1, np)))).join(' ');
        const voie = entier(2) ? 'modele' : 'modele-jni';
        texte += voie === 'modele' ? `modele m${i} ${np} ${points} ${ni} ${indices}\n` : `modele-jni m${i} ${np * 3} ${points} ${ni} ${indices}\n`;
        texte += lecture(`forme 3 ${entier(2)} m${i} 0 ${entier(5)} 0 1 1 1`);
      }
      for (let i = 0; i < 40; i++) {
        const c = 2 + entier(40), l = 2 + entier(40);
        const n = entier(3) === 0 ? entier(c * l) : c * l + entier(3);
        texte += `terrain-jni t${i} ${c} ${l} ${n} ${Array.from({ length: n }, valeur).join(' ')}\n`;
        texte += lecture(`forme 6 0 t${i} 0 0 0 10 2 10\nforme 1 1 - 0 4 0 1 1 1`);
      }
      sain(texte);
    }, 300_000);
  });
});
