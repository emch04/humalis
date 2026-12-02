import { describe, expect, it } from 'vitest';
import * as fs from 'node:fs';
import * as chemin from 'node:path';
import * as zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { archivesProgrammeJs } from '../src/cibles/commun/archives-js.js';
import { lireArchiveNode } from '../src/cibles/commun/archives-node.js';
import { indexerArchive } from '../src/cibles/serveur/archives.js';
import { fabriquerZip, type EntreeZip } from './aide-archives.js';

const construire = (entrees: EntreeZip[], zip64 = false) => fabriquerZip(entrees, zlib, { zip64 });

type Fiche = { nom: string; taille: number; tailleCompressee: number; dossier: boolean; modifieLe: string };
type Outils = {
  lireArchiveHumalis(archive: string, ligne: number): Fiche[];
  lireFichierArchiveHumalis(nom: string, archive: string, binaire: true, ligne: number): Uint8Array;
  lireFichierArchiveHumalis(nom: string, archive: string, binaire: false, ligne: number): string;
  extraireArchiveHumalis(archive: string, dossier: string, ligne: number): void;
  creerArchiveHumalis(archive: string, sources: string | string[], dossier: boolean, ligne: number): void;
  compresserHumalis(octets: Uint8Array, ligne: number): Uint8Array;
  decompresserHumalis(octets: Uint8Array, ligne: number): Uint8Array;
  ecrireZipHumalis(descripteur: number, entrees: { nom: string; nomOctets: Buffer; repertoire: boolean; date: Date }[]): void;
};

function outils(): Outils {
  return new Function('fsArchives', 'cheminsArchives', 'zlibArchives', `
    ${archivesProgrammeJs()}
    return { lireArchiveHumalis, lireFichierArchiveHumalis, extraireArchiveHumalis,
      creerArchiveHumalis, compresserHumalis, decompresserHumalis, ecrireZipHumalis };
  `)(fs, chemin, zlib) as Outils;
}

function dansDossier(utiliser: (dossier: string, runtime: Outils) => void) {
  fs.mkdirSync('.tmp-codex', { recursive: true });
  const dossier = fs.mkdtempSync(chemin.join('.tmp-codex', 'archives-moteur-'));
  try {
    utiliser(dossier, outils());
  } finally {
    fs.rmSync(dossier, { recursive: true, force: true });
  }
}

function centrale(zip: Buffer, nom: string) {
  let position = zip.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
  while (position >= 0) {
    const longueur = zip.readUInt16LE(position + 28);
    if (zip.toString('utf8', position + 46, position + 46 + longueur) === nom) return position;
    position = zip.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]), position + 46 + longueur);
  }
  throw new Error('Entrée absente de l’archive d’essai.');
}

describe('le moteur commun aux archives d’images et aux programmes', () => {
  it('refuse un nom qui sort de la racine dans un CBZ', async () => {
    const zip = construire([{ nom: 'images/1.png', octets: 'page' }, { nom: '../notes.txt', octets: 'texte' }]);
    const pages = await indexerArchive(
      async (debut, fin) => zip.subarray(debut, fin + 1), zip.length, '.cbz',
      async (octets, maximum) => zlib.inflateRawSync(octets, { maxOutputLength: maximum }),
    );
    expect(pages).toEqual([]);
  });

  it('liste sans décompresser, lit les deux méthodes, et conserve les octets et la date', () => {
    dansDossier((dossier, runtime) => {
      const fichier = chemin.join(dossier, 'lecture.zip');
      const zip = construire([
        { nom: 'notes/', octets: '', methode: 0 },
        { nom: 'notes/été.txt', octets: 'Été !', drapeaux: 8 },
        { nom: 'donnees.bin', octets: Uint8Array.of(0, 255, 19), methode: 0 },
      ], true);
      const position = centrale(zip, 'donnees.bin');
      zip.writeUInt16LE((44 << 9) | (6 << 5) | 3, position + 14);
      zip.writeUInt16LE((11 << 11) | (8 << 5) | 10, position + 12);
      fs.writeFileSync(fichier, zip);
      expect(runtime.lireArchiveHumalis(fichier, 7)).toEqual([
        { nom: 'notes/', taille: 0, tailleCompressee: 0, dossier: true, modifieLe: '1980-01-01T00:00:00.000Z' },
        { nom: 'notes/été.txt', taille: 7, tailleCompressee: 9, dossier: false, modifieLe: '1980-01-01T00:00:00.000Z' },
        { nom: 'donnees.bin', taille: 3, tailleCompressee: 3, dossier: false, modifieLe: '2024-06-03T11:08:20.000Z' },
      ]);
      expect(lireArchiveNode(fichier, 7)).toEqual(runtime.lireArchiveHumalis(fichier, 7));
      expect(lireArchiveNode(fichier, 8, 'notes/été.txt')).toBe('Été !');
      expect(runtime.lireFichierArchiveHumalis('notes/été.txt', fichier, false, 8)).toBe('Été !');
      expect(runtime.lireFichierArchiveHumalis('donnees.bin', fichier, true, 9)).toEqual(Uint8Array.of(0, 255, 19));
      expect(() => runtime.lireFichierArchiveHumalis('absent.txt', fichier, false, 10)).toThrow(/ligne 10.*absent.txt.*introuvable/i);
    });
  });

  it.each(['../hors.txt', 'dossier/../hors.txt', '/hors.txt', 'C:\\hors.txt', '\\\\partage\\hors.txt'])(
    'refuse le chemin %s avant de créer le dossier de sortie',
    (nom) => {
      dansDossier((dossier, runtime) => {
        const fichier = chemin.join(dossier, 'chemin.zip');
        const sortie = chemin.join(dossier, 'sortie');
        fs.writeFileSync(fichier, construire([{ nom: 'valide.txt', octets: 'texte' }, { nom, octets: 'texte' }]));
        expect(() => runtime.extraireArchiveHumalis(fichier, sortie, 12)).toThrow(/ligne 12.*hors\.txt.*chemin/i);
        expect(fs.existsSync(sortie)).toBe(false);
      });
    },
  );

  it('ignore les liens symboliques d’une archive et refuse un lien créé dans le dossier de sortie', () => {
    dansDossier((dossier, runtime) => {
      const fichier = chemin.join(dossier, 'lien.zip');
      const sortie = chemin.join(dossier, 'sortie');
      const cible = chemin.join(dossier, 'cible');
      const zip = construire([{ nom: 'lien', octets: 'cible' }, { nom: 'pages/texte.txt', octets: 'texte' }]);
      const position = centrale(zip, 'lien');
      zip.writeUInt16LE(0x0314, position + 4);
      zip.writeUInt32LE((0o120777 * 65536) >>> 0, position + 38);
      fs.writeFileSync(fichier, zip);
      expect(runtime.lireArchiveHumalis(fichier, 14).map(({ nom }) => nom)).toEqual(['pages/texte.txt']);
      fs.mkdirSync(sortie);
      fs.mkdirSync(cible);
      fs.symlinkSync(chemin.resolve(cible), chemin.join(sortie, 'pages'));
      expect(() => runtime.extraireArchiveHumalis(fichier, sortie, 15)).toThrow(/ligne 15.*pages\/texte\.txt.*symbolique/i);
      expect(fs.readdirSync(cible)).toEqual([]);
      fs.unlinkSync(chemin.join(sortie, 'pages'));
      runtime.extraireArchiveHumalis(fichier, sortie, 16);
      expect(fs.readFileSync(chemin.join(sortie, 'pages', 'texte.txt'), 'utf8')).toBe('texte');
      expect(fs.readdirSync(sortie)).toEqual(['pages']);
    });
  });

  it.each([
    [{ nom: 'chiffre.txt', octets: 'texte', drapeaux: 1 }, /ligne 21.*chiffre\.txt.*chiffr/i],
    [{ nom: 'rapport.txt', octets: Buffer.alloc(512_000) }, /ligne 21.*rapport\.txt.*rapport/i],
    [{ nom: 'taille.txt', octets: 'texte', tailleAnnoncee: 100 * 1024 * 1024 }, /ligne 21.*taille\.txt.*taille/i],
    [{ nom: 'methode.txt', octets: 'texte', methodeAnnoncee: 12 }, /ligne 21.*methode\.txt.*méthode/i],
  ] satisfies [EntreeZip, RegExp][])('refuse une entrée incompatible ou hors limites', (entree, erreur) => {
    dansDossier((dossier, runtime) => {
      const fichier = chemin.join(dossier, 'refus.zip');
      fs.writeFileSync(fichier, construire([entree]));
      expect(() => runtime.lireArchiveHumalis(fichier, 21)).toThrow(erreur);
    });
  });

  it('refuse une taille ZIP64 mensongère et un nombre d’entrées excessif', () => {
    dansDossier((dossier, runtime) => {
      const fichier = chemin.join(dossier, 'structure.zip');
      const zip = construire([{ nom: 'large.txt', octets: 'texte' }], true);
      const position = centrale(zip, 'large.txt');
      const extra = position + 46 + zip.readUInt16LE(position + 28);
      zip.writeBigUInt64LE(2n ** 55n, extra + 4);
      fs.writeFileSync(fichier, zip);
      expect(() => runtime.lireArchiveHumalis(fichier, 22)).toThrow(/ligne 22.*large\.txt.*ZIP64/i);
      const nombre = zip.length - 22 - 20 - 56;
      zip.writeBigUInt64LE(100_001n, nombre + 24);
      zip.writeBigUInt64LE(100_001n, nombre + 32);
      fs.writeFileSync(fichier, zip);
      expect(() => runtime.lireArchiveHumalis(fichier, 23)).toThrow(/ligne 23.*structure\.zip.*entrées/i);
    });
  });

  it('détecte le contrôle CRC altéré et le nom local incohérent lors de la lecture', () => {
    dansDossier((dossier, runtime) => {
      const fichier = chemin.join(dossier, 'controle.zip');
      const zip = construire([{ nom: 'data.txt', octets: 'valeur', methode: 0 }]);
      const debut = 30 + zip.readUInt16LE(26) + zip.readUInt16LE(28);
      zip[debut] ^= 1;
      fs.writeFileSync(fichier, zip);
      expect(runtime.lireArchiveHumalis(fichier, 28)).toHaveLength(1);
      expect(() => runtime.lireFichierArchiveHumalis('data.txt', fichier, false, 29)).toThrow(/ligne 29.*data\.txt.*CRC/i);
      zip[30] ^= 1;
      fs.writeFileSync(fichier, zip);
      expect(() => runtime.lireFichierArchiveHumalis('data.txt', fichier, false, 30)).toThrow(/ligne 30.*data\.txt.*nom local/i);
    });
  });

  it('écrit une liste et un dossier, relit les archives et les vérifie avec unzip si disponible', () => {
    dansDossier((dossier, runtime) => {
      const source = chemin.join(dossier, 'source');
      const sortie = chemin.join(dossier, 'sortie');
      const fiche = chemin.join(source, 'été.txt');
      const binaire = chemin.join(source, 'octets.bin');
      const archive = chemin.join(dossier, 'dossier.zip');
      const liste = chemin.join(dossier, 'liste.zip');
      fs.mkdirSync(chemin.join(source, 'vide'), { recursive: true });
      fs.writeFileSync(fiche, 'Bonjour ! '.repeat(60));
      fs.writeFileSync(binaire, Uint8Array.of(255, 1, 0));
      fs.symlinkSync(chemin.resolve(fiche), chemin.join(source, 'lien.txt'));
      runtime.creerArchiveHumalis(archive, source, true, 31);
      runtime.creerArchiveHumalis(liste, [fiche, binaire], false, 32);
      expect(runtime.lireArchiveHumalis(liste, 33).map((entree) => entree.nom)).toEqual(['été.txt', 'octets.bin']);
      expect(runtime.lireArchiveHumalis(archive, 34).map((entree) => entree.nom)).toEqual(['octets.bin', 'vide/', 'été.txt']);
      runtime.extraireArchiveHumalis(archive, sortie, 35);
      expect(fs.readFileSync(chemin.join(sortie, 'été.txt'), 'utf8')).toBe('Bonjour ! '.repeat(60));
      expect(fs.readFileSync(chemin.join(sortie, 'octets.bin'))).toEqual(Buffer.from([255, 1, 0]));
      expect(fs.statSync(chemin.join(sortie, 'vide')).isDirectory()).toBe(true);
      for (const nom of [archive, liste]) {
        const resultat = spawnSync('unzip', ['-tq', nom], { encoding: 'utf8' });
        if ((resultat.error as NodeJS.ErrnoException | undefined)?.code !== 'ENOENT') {
          expect(resultat.error).toBeUndefined();
          expect(resultat.status, resultat.stdout + resultat.stderr).toBe(0);
        }
      }
    });
  });

  it('lit un ZIP64 à plus de 4 Gio, même lorsque son commentaire atteint 65 535 octets', () => {
    dansDossier((dossier, runtime) => {
      const fichier = chemin.join(dossier, 'position.zip');
      const zip = construire([{ nom: 'position.txt', octets: 'au-delà' }], true);
      const position = 2 ** 32 + 128;
      const central = centrale(zip, 'position.txt');
      const extra = central + 46 + zip.readUInt16LE(central + 28);
      zip.writeBigUInt64LE(BigInt(position), extra + 20);
      const positionFin64 = zip.length - 22 - 20 - 56;
      zip.writeBigUInt64LE(BigInt(central + position), positionFin64 + 48);
      zip.writeBigUInt64LE(BigInt(positionFin64 + position), positionFin64 + 56 + 8);
      zip.writeUInt16LE(0xffff, zip.length - 2);
      const descripteur = fs.openSync(fichier, 'wx');
      try {
        fs.writeSync(descripteur, zip, 0, zip.length, position);
        fs.writeSync(descripteur, Buffer.alloc(0xffff), 0, 0xffff, position + zip.length);
      } finally {
        fs.closeSync(descripteur);
      }
      expect(fs.statSync(fichier).size).toBeGreaterThan(2 ** 32);
      expect(runtime.lireFichierArchiveHumalis('position.txt', fichier, false, 38)).toBe('au-delà');
    });
  });

  it('écrit effectivement un répertoire ZIP64 de plus de 65 535 entrées', () => {
    dansDossier((dossier, runtime) => {
      const fichier = chemin.join(dossier, 'nombre.zip');
      const date = new Date(Date.UTC(2025, 0, 1));
      const entrees = Array.from({ length: 65_536 }, (_, i) => {
        const nom = `dossier-${i}/`;
        return { nom, nomOctets: Buffer.from(nom), repertoire: true, date };
      });
      const descripteur = fs.openSync(fichier, 'wx');
      try {
        runtime.ecrireZipHumalis(descripteur, entrees);
      } finally {
        fs.closeSync(descripteur);
      }
      const zip = fs.readFileSync(fichier);
      const fin64 = zip.length - 22 - 20 - 56;
      expect(zip.readUInt32LE(fin64)).toBe(0x06064b50);
      expect(zip.readBigUInt64LE(fin64 + 32)).toBe(65_536n);
      const relues = runtime.lireArchiveHumalis(fichier, 40);
      expect(relues).toHaveLength(65_536);
      expect(relues.at(-1)?.nom).toBe('dossier-65535/');

      // Un ZIP classique peut utiliser 65 535 comme nombre réel, sans localisateur ZIP64.
      const finClassique = Buffer.from(zip.subarray(zip.length - 22));
      const debut = Number(zip.readBigUInt64LE(fin64 + 48));
      const tailleDerniere = 46 + Buffer.byteLength('dossier-65535/');
      finClassique.writeUInt32LE(fin64 - debut - tailleDerniere, 12);
      finClassique.writeUInt32LE(debut, 16);
      fs.writeFileSync(fichier, Buffer.concat([zip.subarray(0, fin64 - tailleDerniere), finClassique]));
      expect(runtime.lireArchiveHumalis(fichier, 40)).toHaveLength(65_535);
    });
  });

  it('préserve une destination existante et nettoie sa préparation si une entrée est corrompue', () => {
    dansDossier((dossier, runtime) => {
      const fichier = chemin.join(dossier, 'invalide.zip');
      const sortie = chemin.join(dossier, 'sortie');
      const zip = construire([{ nom: 'valide.txt', octets: 'extrait' }, { nom: 'invalide.txt', octets: 'invalide', methode: 0 }]);
      const central = centrale(zip, 'invalide.txt');
      const local = zip.readUInt32LE(central + 42);
      zip[local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28)] ^= 1;
      fs.writeFileSync(fichier, zip);
      fs.mkdirSync(sortie);
      fs.writeFileSync(chemin.join(sortie, 'conserve.txt'), 'original');
      expect(() => runtime.extraireArchiveHumalis(fichier, sortie, 41)).toThrow(/ligne 41.*invalide.txt.*CRC/i);
      expect(fs.readdirSync(sortie)).toEqual(['conserve.txt']);
      expect(fs.readdirSync(dossier).sort()).toEqual(['invalide.zip', 'sortie']);
    });
  });

  it('compresse et décompresse le gzip, puis refuse les octets invalides et le rapport démesuré', () => {
    const runtime = outils();
    const entree = Uint8Array.of(0, 255, 12, 0, 60);
    expect(zlib.gunzipSync(runtime.compresserHumalis(entree, 41))).toEqual(Buffer.from(entree));
    expect(runtime.decompresserHumalis(zlib.gzipSync(entree), 42)).toEqual(entree);
    expect(runtime.decompresserHumalis(zlib.gzipSync(Buffer.alloc(0)), 42)).toEqual(new Uint8Array());
    expect(() => runtime.decompresserHumalis(entree, 43)).toThrow(/ligne 43.*gzip/i);
    const tresCompresse = zlib.gzipSync(Buffer.alloc(512_000));
    expect(() => runtime.decompresserHumalis(tresCompresse, 44)).toThrow(/ligne 44.*rapport/i);
    const rembourre = Buffer.concat([tresCompresse, Buffer.alloc(4_000)]);
    expect(() => runtime.decompresserHumalis(rembourre, 45)).toThrow(/ligne 45.*rapport/i);
    expect(runtime.decompresserHumalis(runtime.compresserHumalis(Buffer.alloc(512_000), 46), 47)).toHaveLength(512_000);
  });
});
