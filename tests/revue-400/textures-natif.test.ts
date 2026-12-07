/**
 * Revue 4.0.0 — le transcodeur de textures natif (textures_humalis.cpp sur Basis Universal), compilé hors de
 * l'application avec AddressSanitizer et UndefinedBehaviorSanitizer, appelé par un banc comme TexturesKtx2.swift et
 * TexturesKtx2.cs (la couche C) et comme TexturesKtx2.kt (JNI), puis consommé comme l'application : la copie de
 * tailleOctets octets, puis la lecture de chaque niveau par l'envoi à la carte graphique.
 * Les entrées : des .ktx2 d'un pack, tronqués, aux en-têtes faux ou incohérents.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { dossierCacheBasis, VERSION_BASIS } from '../../src/cibles/commun/textures-natif.js';
import { creerKtx2Rgba8 } from '../../src/medias/ktx2.js';
import { hasard, muter, valeursPiegees } from '../aide-fuzzing.js';
import { clang, dossierConstruction, faute, inclureJni, lancer, rapport, type Resultat } from './aide-natif.js';
import { construireTextures } from './bancs-natifs.js';

const pret = clang() !== null && inclureJni() !== null;
let banc = '';
let bancDebug = '';
let dossier = '';
const echantillons: string[] = [];

/** Une texture RGBA8 de l × h pixels (chaque pixel numéroté), telle que le compilateur l'écrit. */
function rgba8(l: number, h: number): Uint8Array {
  return creerKtx2Rgba8(l, h, Uint8Array.from({ length: l * h * 4 }, (_, i) => i & 0xff));
}

function fichier(nom: string, octets: Uint8Array): string {
  const chemin = join(dossier, nom);
  writeFileSync(chemin, octets);
  return chemin;
}

/** Une copie de l'en-tête avec des champs de 32 bits remplacés (décalage → valeur). */
function avec(octets: Uint8Array, champs: Record<number, number>, longueurTotale = octets.length): Uint8Array {
  const sortie = new Uint8Array(longueurTotale);
  sortie.set(octets.subarray(0, Math.min(octets.length, longueurTotale)));
  const v = new DataView(sortie.buffer);
  for (const [decalage, valeur] of Object.entries(champs)) v.setUint32(Number(decalage), valeur >>> 0, true);
  return sortie;
}

/** Lance le banc sur une liste de fichiers ; à la première faute, le fichier en cause est nommé. */
function lot(chemins: string[], format: number, voie: 'c' | 'jni'): Resultat & { enCause?: string } {
  const liste = join(dossier, `liste-${voie}-${format}-${chemins.length}.txt`);
  writeFileSync(liste, chemins.join('\n'));
  const r = lancer(banc, ['lot', liste, String(format), voie], { delaiMs: 600_000 });
  const essais = r.sortie.split('\n').filter((l) => l.startsWith('essai '));
  return { ...r, enCause: faute(r.sortie) ? essais.at(-1) : undefined };
}

function sain(r: Resultat & { enCause?: string }): void {
  expect(faute(r.sortie), `${r.enCause ?? ''}\n${rapport(r)}`).toBeNull();
  expect(r.code, rapport(r)).toBe(0);
}

describe.skipIf(!pret)('revue 4.0.0 — textures KTX2 natives sous AddressSanitizer', { timeout: 120_000 }, () => {
  beforeAll(async () => {
    banc = await construireTextures();
    bancDebug = await construireTextures({ ndebug: false });
    dossier = join(dossierConstruction(), `textures-essais-${process.pid}`);
    mkdirSync(dossier, { recursive: true });
    // Deux .ktx2 UASTC supercompressés par Zstandard, tirés de l'archive épinglée de Basis Universal, et leurs
    // versions sans supercompression (les blocs UASTC arrivent alors tels quels au transcodeur).
    const archive = join(dirname(dossierCacheBasis()), `basis_universal-${VERSION_BASIS}.tar.gz`);
    if (existsSync(archive)) {
      const racine = `basis_universal-${VERSION_BASIS}/webgl/ktx2_encode_test/assets`;
      execFileSync('tar', ['-xzf', archive, '-C', dossier, '--strip-components=4', `${racine}/desk.ktx2`, `${racine}/kodim23.ktx2`]);
      for (const nom of ['desk', 'kodim23']) {
        echantillons.push(join(dossier, `${nom}.ktx2`));
        execFileSync(banc, ['decompresser', join(dossier, `${nom}.ktx2`), join(dossier, `${nom}-brut.ktx2`)]);
        echantillons.push(join(dossier, `${nom}-brut.ktx2`));
      }
    }
  }, 30 * 60_000);

  // Le dossier des essais part à la fin : sans cela, chaque passage de la suite laissait 1,5 Go sur le disque.
  afterAll(() => {
    if (dossier) rmSync(dossier, { recursive: true, force: true });
  });

  describe('ce qui doit marcher', () => {
    it('une texture RGBA8 du compilateur se transcode et se consomme, par la couche C et par JNI', () => {
      const chemin = fichier('rgba8-8x4.ktx2', rgba8(8, 4));
      for (const voie of ['fichier', 'jni']) {
        const r = lancer(banc, [voie, chemin, '0']);
        expect(faute(r.sortie), rapport(r)).toBeNull();
        expect(r.sortie, rapport(r)).toContain('transcodee 8x4 format 0 taille 128 niveaux 1');
      }
    });

    it('les .ktx2 UASTC de Basis Universal se transcodent dans chaque format, niveaux compris ; le HDR est refusé', () => {
      expect(echantillons.length, 'archive de Basis Universal absente du cache').toBe(4);
      for (const format of [0, 1, 2, 3, 4]) {
        const r = lot(echantillons, format, 'c');
        sain(r);
        // kodim23 (UASTC, 10 niveaux) se transcode ; desk est en UASTC HDR, que la couche ne demande jamais.
        expect(r.sortie.match(/transcodee 768x512 format \d taille \d+ niveaux 10/g)?.length, rapport(r)).toBe(2);
        expect(r.sortie.match(/desk(-brut)?\.ktx2 : refusee/g)?.length, rapport(r)).toBe(2);
      }
      sain(lot(echantillons, 2, 'jni'));
    });
  });

  describe('ce qui doit être refusé proprement (RGBA8, la voie directe de la couche C)', () => {
    const base = () => rgba8(4, 4);

    it('un décalage et une longueur de niveau dont la somme déborde 32 bits ne font pas lire à 4 Go du fichier', () => {
      // 0xFFFFFF00 + 0x140 = 0x40 sur 32 bits : la vérification « décalage + longueur <= taille » passe.
      const chemin = fichier('rgba8-decalage-deborde.ktx2', avec(base(), { 80: 0xffffff00, 88: 0x140 }));
      for (const voie of ['fichier', 'jni']) {
        const r = lancer(banc, [voie, chemin, '0']);
        expect(faute(r.sortie), rapport(r)).toBeNull();
        expect(r.sortie, rapport(r)).toContain('refusee');
      }
    });

    it('une largeur × hauteur × 4 qui déborde 32 bits ne rend pas une texture plus grande que ses données', () => {
      // 32 768 × 32 769 × 4 = 2^32 + 2^17 : la couche C n'alloue et ne copie que 128 Kio, puis annonce 32 768 × 32 769
      // pixels ; l'envoi à la carte graphique en lit 4 Gio.
      const chemin = fichier('rgba8-dimensions-debordent.ktx2', avec(base(), { 20: 0x8000, 24: 0x8001, 88: 0x20000 }, 0x20000 + 256));
      for (const voie of ['fichier', 'jni']) {
        const r = lancer(banc, [voie, chemin, '0']);
        expect(faute(r.sortie), rapport(r)).toBeNull();
        expect(r.sortie, rapport(r)).toContain('refusee');
      }
    });

    it('autour : 65 536 × 65 536 (taille nulle sur 32 bits), un décalage de plus de 4 Go, un niveau trop court sont refusés', () => {
      const cas = {
        'rgba8-taille-nulle.ktx2': avec(base(), { 20: 0x10000, 24: 0x10000 }),
        'rgba8-decalage-64-bits.ktx2': avec(base(), { 84: 1 }),
        'rgba8-niveau-court.ktx2': avec(base(), { 88: 63 }),
        'rgba8-niveau-hors-fichier.ktx2': avec(base(), { 80: 200 }),
      };
      for (const [nom, octets] of Object.entries(cas)) {
        for (const voie of ['fichier', 'jni']) {
          const r = lancer(banc, [voie, fichier(nom, octets), '0']);
          expect(faute(r.sortie), `${nom}\n${rapport(r)}`).toBeNull();
          expect(r.sortie, `${nom}\n${rapport(r)}`).toContain('refusee');
        }
      }
    });

    it('chaque troncature d’une texture RGBA8 est refusée, et ses champs d’en-tête piégés ne font rien lire hors limites', () => {
      const octets = rgba8(6, 5);
      const chemins: string[] = [];
      for (let n = 0; n < octets.length; n++) chemins.push(fichier(`rgba8-coupe-${n}.ktx2`, octets.subarray(0, n)));
      for (let champ = 12; champ < 104; champ += 4) {
        for (const valeur of valeursPiegees(octets.length)) chemins.push(fichier(`rgba8-champ-${champ}-${valeur}.ktx2`, avec(octets, { [champ]: valeur })));
      }
      for (const voie of ['c', 'jni'] as const) sain(lot(chemins, 0, voie));
    });
  });

  describe('fuzzing de la voie Basis Universal (UASTC, avec et sans Zstandard)', () => {
    it('des dimensions 262 144 × 262 144 sur un niveau ne replient pas la taille du tampon à zéro (écriture hors du tas)', () => {
      // 262 144 / 4 = 65 536 blocs de côté ; 65 536 × 65 536 = 0 sur 32 bits. Sans garde-fou, malloc(0) puis
      // Basis Universal écrit hors du tas en transcodant vers RGBA8, ASTC ou BC7.
      const source = echantillons.find((c) => c.includes('kodim23.ktx2'))!;
      const octets = new Uint8Array(readFileSync(source));
      const piege = fichier('uastc-repli-262144.ktx2', avec(octets, { 20: 262144, 24: 262144, 40: 1 }));
      for (const format of [0, 1, 2]) {
        for (const voie of ['fichier', 'jni']) {
          const r = lancer(banc, [voie, piege, String(format)], { allocationMaxMo: 256 });
          expect(faute(r.sortie), rapport(r)).toBeNull();
          expect(r.sortie, rapport(r)).toContain('refusee');
        }
      }
    });

    it('une largeur géante (2 147 483 647) dans un petit KTX2 UASTC ne provoque pas d’allocation démesurée', () => {
      const source = echantillons.find((c) => c.includes('kodim23.ktx2'))!;
      const octets = new Uint8Array(readFileSync(source));
      const piege = fichier('uastc-largeur-geante.ktx2', avec(octets, { 20: 0x7fffffff }));
      for (const format of [0, 2]) {
        const r = lancer(banc, ['fichier', piege, String(format)], { allocationMaxMo: 256 });
        expect(faute(r.sortie), rapport(r)).toBeNull();
        expect(r.sortie, rapport(r)).toContain('refusee');
      }
    });

    it('un dfdByteOffset ou kvdByteOffset à 0xFFFFFFFE (débordement 32 bits dans Basis Universal) est refusé sans lire à 4 Go', () => {
      const source = echantillons.find((c) => c.includes('kodim23.ktx2'))!;
      const octets = new Uint8Array(readFileSync(source));
      for (const [nom, champ] of [['dfd', 48], ['kvd', 56]] as const) {
        const piege = fichier(`uastc-${nom}-deborde.ktx2`, avec(octets, { [champ]: 0xfffffffe }));
        const r = lancer(banc, ['fichier', piege, '0'], { allocationMaxMo: 256 });
        expect(faute(r.sortie), `${nom}\n${rapport(r)}`).toBeNull();
        expect(r.sortie, `${nom}\n${rapport(r)}`).toContain('refusee');
      }
    });

    it('troncatures et champs d’en-tête piégés : refus propre ou texture cohérente', () => {
      const chemins: string[] = [];
      for (const e of echantillons.filter((c) => c.includes('kodim23'))) {
        const octets = new Uint8Array(readFileSync(e));
        const nom = e.split('/').pop()!.replace('.ktx2', '');
        const niveaux = new DataView(octets.buffer).getUint32(40, true);
        const finEntete = 80 + 24 * Math.max(1, niveaux);
        for (const n of [0, 12, 79, 80, 100, finEntete - 1, finEntete, finEntete + 40, 1000, octets.length >> 1, octets.length - 1]) {
          chemins.push(fichier(`${nom}-coupe-${n}.ktx2`, octets.subarray(0, n)));
        }
        for (let champ = 12; champ < finEntete; champ += 4) {
          for (const valeur of valeursPiegees(octets.length)) chemins.push(fichier(`${nom}-champ-${champ}-${valeur}.ktx2`, avec(octets, { [champ]: valeur })));
        }
      }
      for (const format of [0, 2]) sain(lot(chemins, format, 'c'));
    }, 600_000);

    it('mutations au hasard (graine fixe) : refus propre ou texture cohérente', () => {
      const chemins: string[] = [];
      for (const e of echantillons.filter((c) => c.includes('kodim23'))) {
        const octets = new Uint8Array(readFileSync(e));
        const nom = e.split('/').pop()!.replace('.ktx2', '');
        const tirer = hasard(0x4b545832);
        for (let i = 0; i < 150; i++) chemins.push(fichier(`${nom}-mutation-${i}.ktx2`, muter(octets, tirer)));
      }
      for (const format of [1, 3]) sain(lot(chemins, format, 'c'));
    }, 600_000);

    it('même sans NDEBUG (mode mise au point), une texture UASTC HDR ou un niveau Zstandard abîmé au repli RGBA8 ne déclenche pas d’assert', () => {
      const hdr = echantillons.find((c) => c.endsWith('/desk.ktx2'))!;
      for (const format of [0, 1, 2]) {
        const r = lancer(bancDebug, ['fichier', hdr, String(format)]);
        expect(faute(r.sortie), rapport(r)).toBeNull();
        expect(r.code, rapport(r)).toBe(0);
        expect(r.sortie, rapport(r)).toContain('refusee');
      }
      // Corrompre le niveau 1 (après que le niveau 0 a réussi en Zstandard) et demander ASTC/BC7 pour forcer le repli RGBA8.
      const source = echantillons.find((c) => c.endsWith('/kodim23.ktx2'))!;
      const abime = new Uint8Array(readFileSync(source));
      const v = new DataView(abime.buffer);
      const offNiv1 = Number(v.getBigUint64(80 + 24, true));
      abime[offNiv1 + 4] ^= 0xff;
      const chemin = fichier('uastc-zstd-niveau1-abime.ktx2', abime);
      for (const format of [1, 2]) {
        const r = lancer(bancDebug, ['fichier', chemin, String(format)]);
        expect(faute(r.sortie), rapport(r)).toBeNull();
        expect(r.code, rapport(r)).toBe(0);
        expect(r.sortie, rapport(r)).toContain('refusee');
      }
    });
  });
});
