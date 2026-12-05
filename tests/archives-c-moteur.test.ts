import { spawnSync } from 'node:child_process';
import {
  closeSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, readSync, readdirSync,
  rmSync, statSync, symlinkSync, writeFileSync, writeSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import * as zlib from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { C_ARCHIVES, C_ARCHIVES_EN_TETE } from '../src/cibles/c/execution-archives.js';
import { HUMALIS_C, HUMALIS_H } from '../src/cibles/c/execution.js';
import { fabriquerZip, type EntreeZip } from './aide-archives.js';

const sonde = String.raw`
HValeur h_lire_archive(HValeur archive);
HValeur h_lire_fichier_archive(HValeur membre, HValeur archive, bool binaire);
void h_extraire_archive(HValeur archive, HValeur dossier);
void h_creer_archive(HValeur archive, HValeur sources, bool dossier);
HValeur h_compresser_octets(HValeur octets, HValeur ligne);
HValeur h_decompresser_octets(HValeur octets, HValeur ligne);

/* Vérifie le format produit au seuil ZIP64 sans créer 65 536 dossiers sur le disque. */
static void fabriquer_grand_zip(const char *nom) {
  HZipEcriture ecriture = { .zip = h_zip_contexte(nom) };
  HZip *z = &ecriture.zip;
  z->sortie = fopen(nom, "wb");
  if (!z->sortie) h_zip_refus(z, NULL, "archive d’essai inaccessible");
  z->entrees = h_bloc(65536 * sizeof *z->entrees);
  struct stat dossier = {0};
  for (size_t i = 0; i < 65536; i++) {
    char chemin[40];
    snprintf(chemin, sizeof chemin, "dossier-%05zu", i);
    h_zip_ajouter_source(&ecriture, AT_FDCWD, chemin, chemin, &dossier, true);
  }
  h_zip_ecrire_centrale(&ecriture);
  h_zip_fermer(z);
}

static void fabriquer_position_zip64(const char *nom) {
  HZipEcriture ecriture = { .zip = h_zip_contexte(nom) };
  HZip *z = &ecriture.zip;
  z->sortie = fopen(nom, "wb");
  z->taille = (UINT64_C(1) << 32) + 128;
  if (!z->sortie || fseeko(z->sortie, (off_t)z->taille, SEEK_SET) != 0) h_zip_refus(z, NULL, "archive d’essai inaccessible");
  z->entrees = h_bloc(sizeof *z->entrees);
  struct stat fichier;
  const char *source = "lecture-large.txt";
  if (stat(source, &fichier) != 0) h_zip_refus(z, source, "source d’essai inaccessible");
  h_zip_ajouter_source(&ecriture, AT_FDCWD, source, source, &fichier, false);
  h_zip_ecrire_centrale(&ecriture);
  h_zip_fermer(z);
}

static void actions_zip(HValeur arguments) {
  HListe *args = h_l(arguments);
  const char *action = h_t(args->elements[0])->car;
  HValeur archive = args->elements[1];
  h_ligne = 37;
  if (strcmp(action, "liste") == 0) {
    puts(h_t(h_en_json(h_lire_archive(archive)))->car);
  } else if (strcmp(action, "compter") == 0) {
    printf("%zu", h_l(h_lire_archive(archive))->nombre);
  } else if (strcmp(action, "fabriquer-grand-zip") == 0) {
    fabriquer_grand_zip(h_t(archive)->car);
  } else if (strcmp(action, "fabriquer-position-zip") == 0) {
    fabriquer_position_zip64(h_t(archive)->car);
  } else if (strcmp(action, "lire") == 0) {
    HValeur lu = h_lire_fichier_archive(args->elements[2], archive, false);
    fwrite(h_t(lu)->car, 1, h_t(lu)->octets, stdout);
  } else if (strcmp(action, "extraire") == 0) {
    h_extraire_archive(archive, args->elements[2]);
  } else if (strcmp(action, "creer") == 0) {
    h_creer_archive(archive, args->elements[2], true);
  } else {
    HValeur entree = h_lire_fichier(archive, true);
    HValeur o = strcmp(action, "compresser") == 0 ? h_compresser_octets(entree, h_entier(37)) : h_decompresser_octets(entree, h_entier(37));
    fwrite(h_o(o)->donnees, 1, h_o(o)->nombre, stdout);
  }
}

int main(int argc, char **argv) {
  return h_lancer(argc, argv, actions_zip);
}
`;

const cc = process.env.CC || 'cc';
const disponible = !spawnSync(cc, ['--version']).error;

describe.skipIf(!disponible)('Le moteur ZIP et gzip C', () => {
  let dossier: string;
  beforeAll(() => {
    mkdirSync('.tmp-codex', { recursive: true });
    dossier = mkdtempSync(join('.tmp-codex', 'archives-c-moteur-'));
    writeFileSync(join(dossier, 'humalis.c'), C_ARCHIVES_EN_TETE + HUMALIS_C + C_ARCHIVES + sonde);
    writeFileSync(join(dossier, 'humalis.h'), HUMALIS_H);
    const compilation = spawnSync(cc, ['-std=c11', '-O0', '-Wall', '-Wextra', 'humalis.c', '-lz', '-lm', '-pthread', '-o', 'sonde'], { cwd: dossier, encoding: 'utf8' });
    expect(compilation.status, compilation.stderr).toBe(0);
  });
  afterAll(() => {
    if (dossier) rmSync(dossier, { recursive: true, force: true });
  });

  const jouer = (...args: string[]) => spawnSync('./sonde', args, { cwd: dossier });
  const lire = (...args: string[]) => {
    const lance = jouer(...args);
    expect(lance.status, lance.stderr.toString()).toBe(0);
    return lance.stdout;
  };
  const refuse = (erreur: RegExp, ...args: string[]) => {
    const lance = jouer(...args);
    expect(lance.status, lance.stderr.toString()).toBe(1);
    expect(lance.stderr.toString()).toMatch(erreur);
  };

  function centrale(zip: Buffer) {
    const position = zip.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
    expect(position).toBeGreaterThan(0);
    return position;
  }

  it('lit un ZIP64 en deflate et stocké, l’extrait, écrit un ZIP relu par unzip et échange du gzip avec Node', () => {
    writeFileSync(join(dossier, 'source.zip'), fabriquerZip([
      { nom: 'notes/', octets: '', methode: 0 },
      { nom: 'notes/été.txt', octets: 'Été !', drapeaux: 8 },
      { nom: 'libre.txt', octets: 'stocké', methode: 0 },
    ], zlib, { zip64: true }));
    const liste = JSON.parse(lire('liste', 'source.zip').toString());
    expect(liste.map((e: { nom: string }) => e.nom)).toEqual(['notes/', 'notes/été.txt', 'libre.txt']);
    expect(liste[1]).toEqual({ nom: 'notes/été.txt', taille: 7, tailleCompressee: 9, dossier: false, modifieLe: '1980-01-01T00:00:00.000Z' });
    expect(lire('lire', 'source.zip', 'notes/été.txt').toString()).toBe('Été !');
    expect(lire('lire', 'source.zip', 'libre.txt').toString()).toBe('stocké');
    refuse(/ligne 37.*libre\.txt\/.*introuvable/i, 'lire', 'source.zip', 'libre.txt/');
    lire('extraire', 'source.zip', 'extrait');
    expect(readFileSync(join(dossier, 'extrait', 'notes', 'été.txt'), 'utf8')).toBe('Été !');
    lire('creer', 'produit.zip', 'extrait');
    const externe = spawnSync('unzip', ['-t', 'produit.zip'], { cwd: dossier, encoding: 'utf8' });
    if (!externe.error) expect(externe.status, externe.stdout + externe.stderr).toBe(0);
    expect(lire('lire', 'produit.zip', 'libre.txt').toString()).toBe('stocké');
    writeFileSync(join(dossier, 'gzip'), Buffer.concat([zlib.gzipSync('octets '), zlib.gzipSync('compressés')]));
    expect(lire('decompresser', 'gzip').toString()).toBe('octets compressés');
    expect(zlib.gunzipSync(lire('compresser', 'extrait/libre.txt')).toString()).toBe('stocké');
  });

  it('lit les positions ZIP64 à plus de 4 Gio avec un commentaire long', () => {
    const zip = fabriquerZip([{ nom: 'position.txt', octets: 'au-delà' }], zlib, { zip64: true });
    const position = 2 ** 32 + 128;
    const central = centrale(zip);
    const extra = central + 46 + zip.readUInt16LE(central + 28);
    zip.writeBigUInt64LE(BigInt(position), extra + 20);
    const fin64 = zip.length - 22 - 20 - 56;
    zip.writeBigUInt64LE(BigInt(central + position), fin64 + 48);
    zip.writeBigUInt64LE(BigInt(fin64 + position), fin64 + 56 + 8);
    zip.writeUInt16LE(0xffff, zip.length - 2);
    const nom = join(dossier, 'position.zip');
    const fd = openSync(nom, 'wx');
    try {
      writeSync(fd, zip, 0, zip.length, position);
      writeSync(fd, Buffer.alloc(0xffff), 0, 0xffff, position + zip.length);
    } finally {
      closeSync(fd);
    }
    expect(statSync(nom).size).toBeGreaterThan(2 ** 32);
    expect(lire('lire', 'position.zip', 'position.txt').toString()).toBe('au-delà');
  });

  it('écrit les positions et le répertoire au-delà de 4 Gio', () => {
    writeFileSync(join(dossier, 'lecture-large.txt'), 'loin');
    lire('fabriquer-position-zip', 'ecriture-large.zip');
    const chemin = join(dossier, 'ecriture-large.zip');
    const taille = statSync(chemin).size;
    expect(taille).toBeGreaterThan(2 ** 32);
    const fin64 = Buffer.alloc(56);
    const fd = openSync(chemin, 'r');
    try {
      expect(readSync(fd, fin64, 0, fin64.length, taille - 22 - 20 - 56)).toBe(fin64.length);
    } finally {
      closeSync(fd);
    }
    expect(fin64.readUInt32LE(0)).toBe(0x06064b50);
    expect(fin64.readBigUInt64LE(48)).toBeGreaterThan(2n ** 32n);
    expect(lire('lire', 'ecriture-large.zip', 'lecture-large.txt').toString()).toBe('loin');
  });

  it('écrit 65 536 entrées en ZIP64 et lit un ZIP classique de 65 535 entrées', () => {
    lire('fabriquer-grand-zip', 'nombre.zip');
    const zip = readFileSync(join(dossier, 'nombre.zip'));
    const fin64 = zip.length - 22 - 20 - 56;
    expect(zip.readUInt32LE(fin64)).toBe(0x06064b50);
    expect(zip.readBigUInt64LE(fin64 + 32)).toBe(65_536n);
    expect(lire('compter', 'nombre.zip').toString()).toBe('65536');
    const debut = Number(zip.readBigUInt64LE(fin64 + 48));
    const finClassique = Buffer.from(zip.subarray(zip.length - 22));
    const tailleDerniere = 46 + Buffer.byteLength('dossier-65535/');
    finClassique.writeUInt32LE(fin64 - debut - tailleDerniere, 12);
    finClassique.writeUInt32LE(debut, 16);
    writeFileSync(join(dossier, 'classique.zip'), Buffer.concat([zip.subarray(0, fin64 - tailleDerniere), finClassique]));
    expect(lire('compter', 'classique.zip').toString()).toBe('65535');
  });

  it.each([
    [{ nom: '../fiche.txt', octets: '' }, /ligne 37.*fiche\.txt.*chemin/i],
    [{ nom: '/fiche.txt', octets: '' }, /ligne 37.*fiche\.txt.*chemin/i],
    [{ nom: 'fiche.txt', octets: '', drapeaux: 1 }, /ligne 37.*fiche\.txt.*chiffr/i],
    [{ nom: 'fiche.txt', octets: '', tailleAnnoncee: 600_000 }, /ligne 37.*fiche\.txt.*rapport/i],
    [{ nom: 'fiche.txt', octets: '', tailleAnnoncee: 51 * 1024 * 1024 }, /ligne 37.*fiche\.txt.*taille/i],
  ] satisfies [EntreeZip, RegExp][])('refuse une entrée incompatible ou hors limites', (entree, erreur) => {
    writeFileSync(join(dossier, 'limite.zip'), fabriquerZip([entree], zlib));
    refuse(erreur, 'extraire', 'limite.zip', 'destination-limite');
    expect(existsSync(join(dossier, 'destination-limite'))).toBe(false);
  });

  it('refuse un champ ZIP64 incohérent et un nombre d’entrées excessif', () => {
    const zip = fabriquerZip([{ nom: 'fiche.txt', octets: 'texte' }], zlib, { zip64: true });
    const central = centrale(zip);
    const extra = central + 46 + zip.readUInt16LE(central + 28);
    zip.writeBigUInt64LE(2n ** 55n, extra + 4);
    writeFileSync(join(dossier, 'taille64.zip'), zip);
    refuse(/ligne 37.*fiche\.txt.*ZIP64/i, 'liste', 'taille64.zip');
    const fin64 = zip.length - 22 - 20 - 56;
    zip.writeBigUInt64LE(100_001n, fin64 + 24);
    zip.writeBigUInt64LE(100_001n, fin64 + 32);
    writeFileSync(join(dossier, 'nombre64.zip'), zip);
    refuse(/ligne 37.*nombre64\.zip.*entrées/i, 'liste', 'nombre64.zip');
  });

  it('refuse un CRC invalide avant d’écrire un seul fichier', () => {
    const zip = fabriquerZip([
      { nom: 'premier.txt', octets: 'premier' },
      { nom: 'dernier.txt', octets: 'dernier' },
    ], zlib);
    const second = centrale(zip) + 46 + Buffer.byteLength('premier.txt');
    zip.writeUInt32LE(0, second + 16);
    writeFileSync(join(dossier, 'crc.zip'), zip);
    refuse(/ligne 37.*dernier\.txt.*CRC/i, 'extraire', 'crc.zip', 'destination-crc');
    expect(existsSync(join(dossier, 'destination-crc'))).toBe(false);
  });

  it('refuse du gzip incomplet et conserve la ligne Humalis', () => {
    const octets = zlib.gzipSync('octets tronqués').subarray(0, -4);
    writeFileSync(join(dossier, 'gzip-incomplet'), octets);
    refuse(/ligne 37.*gzip.*incomplètes/i, 'decompresser', 'gzip-incomplet');
  });

  it('respecte le rapport gzip, y compris au retour d’une valeur très répétitive', () => {
    const octets = Buffer.alloc(100_000, 'a');
    writeFileSync(join(dossier, 'gzip-dense'), zlib.gzipSync(octets));
    refuse(/ligne 37.*gzip.*rapport/i, 'decompresser', 'gzip-dense');
    writeFileSync(join(dossier, 'brut-dense'), octets);
    writeFileSync(join(dossier, 'gzip-produit'), lire('compresser', 'brut-dense'));
    expect(lire('decompresser', 'gzip-produit')).toEqual(octets);
  });

  it('ignore une entrée symbolique et refuse un lien dans la destination', () => {
    const zip = fabriquerZip([
      { nom: 'lien', octets: 'ailleurs' },
      { nom: 'pages/texte.txt', octets: 'texte' },
    ], zlib);
    zip.writeUInt32LE((0o120777 * 65536) >>> 0, centrale(zip) + 38);
    writeFileSync(join(dossier, 'liens.zip'), zip);
    expect(JSON.parse(lire('liste', 'liens.zip').toString()).map((e: { nom: string }) => e.nom)).toEqual(['pages/texte.txt']);
    mkdirSync(join(dossier, 'cible'));
    mkdirSync(join(dossier, 'destination-lien'));
    symlinkSync(resolve(dossier, 'cible'), join(dossier, 'destination-lien', 'pages'));
    refuse(/ligne 37.*pages\/texte\.txt.*symbolique/i, 'extraire', 'liens.zip', 'destination-lien');
    expect(readdirSync(join(dossier, 'cible'))).toEqual([]);
  });

  it('ne répète pas « Ligne N : » dans le message d’erreur d’une archive', () => {
    const sortie = jouer('liste', 'introuvable.zip');
    expect(sortie.status).toBe(1);
    const stderr = sortie.stderr.toString();
    expect(stderr).toMatch(/^Erreur, ligne \d+ : archive «/m);
    expect(stderr).not.toMatch(/Erreur, ligne \d+ : Ligne \d+/);

    const vide = jouer('liste', '');
    expect(vide.status).toBe(1);
    expect(vide.stderr.toString()).toMatch(/^Erreur, ligne \d+ : le chemin de l’archive/m);
    expect(vide.stderr.toString()).not.toMatch(/Erreur, ligne \d+ : Ligne \d+/);
  });
});
