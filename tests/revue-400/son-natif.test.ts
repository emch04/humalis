/**
 * Revue 4.0.0 — le son natif (son_humalis.c sur miniaudio 0.11.25), compilé hors de l'application avec
 * AddressSanitizer et UndefinedBehaviorSanitizer, appelé par un banc comme Son3d.swift (hs_donnees) et Son3d.kt
 * (JNI), puis joué comme dans le jeu (une source en boucle, un son ponctuel, des réglages, un arrêt).
 * Les entrées : des sons d'un pack, tronqués, mal formés, ou dont l'en-tête annonce une longueur fausse.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hasard, muter } from '../aide-fuzzing.js';
import { clang, dossierConstruction, faute, inclureJni, lancer, rapport, type Resultat } from './aide-natif.js';
import { construireSon } from './bancs-natifs.js';

const pret = clang() !== null && inclureJni() !== null;
let banc = '';
let dossier = '';

const EXEMPLES = ['exemples/jeux/rebond.wav', 'exemples/jeux/plateforme/piece.wav', 'exemples/jeux/garage/choc.wav', 'exemples/jeux/son/moteur.wav'];

/** Petit-boutiste, comme RIFF. */
function le(valeurs: [number | bigint, 2 | 4 | 8][]): Uint8Array {
  const sortie = new Uint8Array(valeurs.reduce((n, [, l]) => n + l, 0));
  const v = new DataView(sortie.buffer);
  let o = 0;
  for (const [x, l] of valeurs) {
    if (l === 2) v.setUint16(o, Number(x), true);
    else if (l === 4) v.setUint32(o, Number(x) >>> 0, true);
    else v.setBigUint64(o, BigInt(x), true);
    o += l;
  }
  return sortie;
}
const ascii = (t: string) => new TextEncoder().encode(t);
const concat = (...m: Uint8Array[]) => {
  const s = new Uint8Array(m.reduce((n, x) => n + x.length, 0));
  let o = 0;
  for (const x of m) (s.set(x, o), (o += x.length));
  return s;
};

/** Une seconde de signal 16 bits mono à 48 kHz (une sinusoïde). */
function echantillons(trames = 48000): Uint8Array {
  const s = new Uint8Array(trames * 2);
  const v = new DataView(s.buffer);
  for (let i = 0; i < trames; i++) v.setInt16(i * 2, Math.round(8000 * Math.sin(i / 20)), true);
  return s;
}

const FMT_MONO_48K = concat(ascii('fmt '), le([[16, 4], [1, 2], [1, 2], [48000, 4], [96000, 4], [2, 2], [16, 2]]));

/** Un WAV RIFF ordinaire. */
function wav(donnees = echantillons()): Uint8Array {
  return concat(ascii('RIFF'), le([[4 + FMT_MONO_48K.length + 8 + donnees.length, 4]]), ascii('WAVE'), FMT_MONO_48K, ascii('data'), le([[donnees.length, 4]]), donnees);
}

/**
 * Un WAV RF64 (le WAV de plus de 4 Go) : sa longueur en trames est écrite dans le bloc « ds64 », sur 64 bits ;
 * les données réellement présentes ne changent pas.
 */
function rf64(trames: bigint, donnees = echantillons()): Uint8Array {
  const ds64 = concat(ascii('ds64'), le([[28, 4], [BigInt(donnees.length + 72), 8], [BigInt(donnees.length), 8], [trames, 8], [0, 4]]));
  return concat(ascii('RF64'), le([[0xffffffff, 4]]), ascii('WAVE'), ds64, FMT_MONO_48K, ascii('data'), le([[0xffffffff, 4]]), donnees);
}

/** Un AIFF (gros-boutiste) : COMM annonce `trames` trames, SSND en porte `reelles`. */
function aiff(trames: number, reelles = 100): Uint8Array {
  const be = (valeurs: [number, 2 | 4][]) => {
    const s = new Uint8Array(valeurs.reduce((n, [, l]) => n + l, 0));
    const v = new DataView(s.buffer);
    let o = 0;
    for (const [x, l] of valeurs) (l === 2 ? v.setUint16(o, x) : v.setUint32(o, x >>> 0), (o += l));
    return s;
  };
  const frequence48k = Uint8Array.from([0x40, 0x0e, 0xbb, 0x80, 0, 0, 0, 0, 0, 0]);
  const comm = concat(ascii('COMM'), be([[18, 4], [1, 2], [trames, 4], [16, 2]]), frequence48k);
  const ssnd = concat(ascii('SSND'), be([[8 + reelles * 2, 4], [0, 4], [0, 4]]), new Uint8Array(reelles * 2).fill(0x10));
  return concat(ascii('FORM'), be([[4 + comm.length + ssnd.length, 4]]), ascii('AIFF'), comm, ssnd);
}

/** Un MP3 (MPEG-1 couche III, 128 kbit/s, 48 kHz, mono) de `n` trames muettes ; avec un en-tête Xing qui annonce `annonce` trames. */
function mp3(n: number, annonce?: number): Uint8Array {
  const trames: Uint8Array[] = [];
  for (let i = 0; i < n; i++) {
    const t = new Uint8Array(384);
    t.set([0xff, 0xfb, 0x94, 0xc0]);
    if (i === 0 && annonce !== undefined) {
      t.set(ascii('Xing'), 4 + 17);
      new DataView(t.buffer).setUint32(4 + 17 + 4, 1);
      new DataView(t.buffer).setUint32(4 + 17 + 8, annonce >>> 0);
    }
    trames.push(t);
  }
  return concat(...trames);
}

function crc(octets: Uint8Array, largeur: 8 | 16, polynome: number): number {
  let r = 0;
  const haut = 1 << (largeur - 1);
  const masque = (1 << largeur) - 1;
  for (const o of octets) {
    r ^= o << (largeur - 8);
    for (let b = 0; b < 8; b++) r = r & haut ? ((r << 1) ^ polynome) & masque : (r << 1) & masque;
  }
  return r;
}

/**
 * Un FLAC de `n` trames de `bloc` échantillons constants sur `canaux` canaux (16 bits, 48 kHz) : quelques octets par
 * trame, beaucoup d'échantillons à la sortie. `total` : le nombre d'échantillons annoncé par STREAMINFO.
 */
function flac(n: number, bloc = 4096, canaux = 1, total = BigInt(n * bloc)): Uint8Array {
  const info = new Uint8Array(34);
  const v = new DataView(info.buffer);
  v.setUint16(0, bloc);
  v.setUint16(2, bloc);
  // fréquence (20 bits) | canaux - 1 (3) | bits - 1 (5) | total (36)
  const champ = (48000n << 44n) | (BigInt(canaux - 1) << 41n) | (15n << 36n) | (total & 0xfffffffffn);
  v.setBigUint64(10, champ);
  const entete = concat(ascii('fLaC'), Uint8Array.from([0x80, 0, 0, 34]), info);
  const trames: Uint8Array[] = [];
  for (let i = 0; i < n; i++) {
    const h = [0xff, 0xf8, 0x7a, ((canaux - 1) << 4) | 0x08, i & 0x7f, (bloc - 1) >> 8, (bloc - 1) & 0xff];
    const tete = Uint8Array.from([...h, crc(Uint8Array.from(h), 8, 0x07)]);
    const sous = new Uint8Array(canaux * 3);
    for (let c = 0; c < canaux; c++) sous.set([0x00, 0x10, 0x00], c * 3);
    const corps = concat(tete, sous);
    const fin = crc(corps, 16, 0x8005);
    trames.push(concat(corps, Uint8Array.from([fin >> 8, fin & 0xff])));
  }
  return concat(entete, ...trames);
}

function fichier(nom: string, octets: Uint8Array): string {
  const chemin = join(dossier, nom);
  writeFileSync(chemin, octets);
  return chemin;
}

function lot(chemins: string[], voie: 'c' | 'jni', allocationMaxMo = 256): Resultat & { enCause?: string } {
  const liste = join(dossier, `liste-${voie}-${chemins.length}.txt`);
  writeFileSync(liste, chemins.join('\n'));
  const r = lancer(banc, ['lot', liste, voie], { delaiMs: 600_000, allocationMaxMo });
  const essais = r.sortie.split('\n').filter((l) => l.startsWith('essai '));
  return { ...r, enCause: faute(r.sortie) ? essais.at(-1) : undefined };
}

function sain(r: Resultat & { enCause?: string }): void {
  expect(faute(r.sortie), `${r.enCause ?? ''}\n${rapport(r)}`).toBeNull();
  expect(r.code, rapport(r)).toBe(0);
}

describe.skipIf(!pret)('revue 4.0.0 — son natif sous AddressSanitizer', { timeout: 120_000 }, () => {
  beforeAll(async () => {
    banc = await construireSon();
    dossier = join(dossierConstruction(), `son-essais-${process.pid}`);
    mkdirSync(dossier, { recursive: true });
  }, 30 * 60_000);

  // Le dossier des essais part à la fin : sans cela, chaque passage de la suite laissait des fichiers sur le disque.
  afterAll(() => {
    if (dossier) rmSync(dossier, { recursive: true, force: true });
  });

  describe('ce qui doit marcher', () => {
    it('les sons des exemples et un WAV écrit à la main sont gardés et joués, par la couche C et par JNI', () => {
      const chemins = [...EXEMPLES, fichier('sinus.wav', wav())];
      for (const voie of ['c', 'jni'] as const) {
        const r = lot(chemins, voie);
        sain(r);
        expect(r.sortie.match(/garde, source \d+/g)?.length, rapport(r)).toBe(chemins.length);
      }
    });

    it('un MP3 et un FLAC écrits à la main sont décodés jusqu’au bout', () => {
      const r = lot([fichier('muet.mp3', mp3(40)), fichier('constant.flac', flac(20))], 'c');
      sain(r);
      expect(r.sortie, rapport(r)).toMatch(/muet\.mp3 : garde, source \d+, \d{4,} trames/);
      expect(r.sortie, rapport(r)).toContain('constant.flac : garde, source 0, 81920 trames');
    });
  });

  describe('en-têtes qui mentent sur la longueur', () => {
    it('RF64 dont la longueur × 4 octets se replie sur 64 bits, AIFF et FLAC qui annoncent des heures, MP3 à l’en-tête Xing faux', () => {
      const chemins = [
        fichier('rf64-repli.wav', rf64(0x4000000000000001n)),
        fichier('rf64-geant.wav', rf64(400_000_000n, echantillons(100))),
        fichier('aiff-geant.wav', aiff(300_000_000)),
        fichier('flac-annonce-geante.flac', flac(3, 4096, 1, 0xfffffffffn)),
        fichier('mp3-xing-faux.mp3', mp3(10, 0xffffffff)),
      ];
      for (const voie of ['c', 'jni'] as const) sain(lot(chemins, voie, 64));
    });
  });

  describe('paramètres non finis (NaN, infini)', () => {
    it('un fondu, gain, hauteur, coupure ou position NaN / Inf ne déclenche pas de comportement indéfini', () => {
      const r = lancer(banc, ['nan', EXEMPLES[0]!]);
      sain(r);
      expect(r.sortie).toContain('banc son : terminé');
    });
  });

  describe('fuzzing', () => {
    function graines(): [string, Uint8Array][] {
      return [
        ...EXEMPLES.slice(0, 2).map((c): [string, Uint8Array] => [c.split('/').pop()!, new Uint8Array(readFileSync(c))]),
        ['rf64.wav', rf64(48000n, echantillons(2000))],
        ['aiff.wav', aiff(100)],
        ['muet.mp3', mp3(12)],
        ['constant.flac', flac(6, 1024, 2)],
      ];
    }

    it('chaque graine coupée en 40 endroits : refus propre ou son joué', () => {
      const chemins: string[] = [];
      for (const [nom, octets] of graines()) {
        for (let i = 0; i < 40; i++) {
          const n = i < 20 ? i * 3 : Math.floor((octets.length * (i - 19)) / 21);
          chemins.push(fichier(`coupe-${i}-${nom}`, octets.subarray(0, n)));
        }
      }
      sain(lot(chemins, 'c'));
    }, 600_000);

    it('mutations au hasard (graine fixe), par la couche C puis par JNI', () => {
      const chemins: string[] = [];
      const tirer = hasard(0x534f4e44);
      for (const [nom, octets] of graines()) for (let i = 0; i < 60; i++) chemins.push(fichier(`mutation-${i}-${nom}`, muter(octets, tirer)));
      sain(lot(chemins, 'c'));
      sain(lot(chemins.filter((_, i) => i % 4 === 0), 'jni'));
    }, 600_000);
  });
});
