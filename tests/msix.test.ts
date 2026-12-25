/** Le paquet .msix écrit à la main : relu par un lecteur ZIP indépendant (Python), ses empreintes recalculées. */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { ecrireMsix } from '../src/outils/msix.js';

const dossier = mkdtempSync(join(tmpdir(), 'humalis-msix-'));
afterAll(() => rmSync(dossier, { recursive: true, force: true }));

const BLOC = 65536;
const MANIFESTE = '<?xml version="1.0" encoding="utf-8"?>\n<Package>é</Package>\n';
const octets = (n: number) => Buffer.from(Array.from({ length: n }, (_, i) => (i * 7 + (i >> 8)) & 0xff));
const FICHIERS = new Map<string, Buffer>([
  ['Boutique.exe', octets(3 * BLOC + 12)],
  ['vide.dat', Buffer.alloc(0)],
  ['exact.bin', octets(BLOC)],
  ['exact-et-un.bin', octets(BLOC + 1)],
  ['images/Mon logo (1).png', octets(10)],
  ['licences/LISEZMOI', Buffer.from('sans extension')],
]);

interface Entree { nom: string; methode: number; taille: number; sha256: string; en_tete: number; position: number }
const LIRE = `
import sys, json, zipfile, hashlib, struct
z = zipfile.ZipFile(sys.argv[1])
assert z.testzip() is None
brut = open(sys.argv[1], 'rb').read()
sortie = []
for i in z.infolist():
    n, e = struct.unpack('<HH', brut[i.header_offset + 26:i.header_offset + 30])
    c = z.read(i)
    sortie.append(dict(nom=i.filename, methode=i.compress_type, taille=len(c), sha256=hashlib.sha256(c).hexdigest(), en_tete=30 + n + e, position=i.header_offset))
print(json.dumps(sortie))
`;
/** Python 3 lit et contrôle l'archive ; il est sur les Mac de développement et sur les machines de vérification. */
function relire(paquet: Buffer): Entree[] {
  const chemin = join(dossier, 'essai.msix');
  writeFileSync(chemin, paquet);
  const r = spawnSync('python3', ['-I', '-c', LIRE, chemin], { encoding: 'utf8' });
  expect(r.stderr).toBe('');
  return JSON.parse(r.stdout) as Entree[];
}
/** Le contenu d'une entrée, pris à sa place dans l'archive : rien n'est compressé. */
const contenu = (paquet: Buffer, e: Entree) => paquet.subarray(e.position + e.en_tete, e.position + e.en_tete + e.taille);
const xml = (t: string) => t.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

describe('le paquet .msix', () => {
  const paquet = ecrireMsix(MANIFESTE, FICHIERS);
  const entrees = relire(paquet);
  const lire = (nom: string) => contenu(paquet, entrees.find((e) => e.nom === nom)!).toString('utf8');

  it('contient chaque fichier tel quel, sans compression, puis le manifeste, la carte et les types, dans cet ordre', () => {
    expect(entrees.map((e) => e.nom)).toEqual([
      'Boutique.exe', 'vide.dat', 'exact.bin', 'exact-et-un.bin', 'images/Mon%20logo%20%281%29.png', 'licences/LISEZMOI',
      'AppxManifest.xml', 'AppxBlockMap.xml', '[Content_Types].xml',
    ]);
    expect(new Set(entrees.map((e) => e.methode))).toEqual(new Set([0]));
    const attendus = [...FICHIERS.values()].map((c) => createHash('sha256').update(c).digest('hex'));
    expect(entrees.slice(0, attendus.length).map((e) => e.sha256)).toEqual(attendus);
    expect(lire('AppxManifest.xml')).toBe(MANIFESTE);
  });

  it('la carte des blocs donne la taille, l’en-tête et l’empreinte de chaque bloc de 64 Kio', () => {
    const carte = lire('AppxBlockMap.xml');
    expect(carte).toContain('<BlockMap xmlns="http://schemas.microsoft.com/appx/2010/blockmap" HashMethod="http://www.w3.org/2001/04/xmlenc#sha256">');
    const lus = [...carte.matchAll(/<File Name="([^"]*)" Size="(\d+)" LfhSize="(\d+)"(?:\/>|>(.*?)<\/File>)/gs)]
      .map(([, nom, taille, entete, blocs]) => ({ nom: xml(nom!), taille: Number(taille), entete: Number(entete), blocs: [...(blocs ?? '').matchAll(/<Block Hash="([^"]+)"\/>/g)].map((b) => b[1]) }));
    const attendu = [...FICHIERS, ['AppxManifest.xml', Buffer.from(MANIFESTE)] as const].map(([nom, c], i) => ({
      nom: nom.replace(/\//g, '\\'), taille: c.length, entete: entrees[i]!.en_tete,
      blocs: Array.from({ length: Math.ceil(c.length / BLOC) }, (_, b) => createHash('sha256').update(c.subarray(b * BLOC, (b + 1) * BLOC)).digest('base64')),
    }));
    expect(lus).toEqual(attendu);
    expect(lus.map((f) => f.blocs.length)).toEqual([4, 0, 1, 2, 1, 1, 1]);
  });

  it('les types couvrent chaque extension, le manifeste, la carte et un fichier sans extension', () => {
    const types = lire('[Content_Types].xml');
    expect(types).toContain('<Default Extension="exe" ContentType="application/x-msdownload"/>');
    expect(types).toContain('<Default Extension="png" ContentType="image/png"/>');
    expect(types).toContain('<Default Extension="bin" ContentType="application/octet-stream"/>');
    expect(types).toContain('<Default Extension="xml" ContentType="application/vnd.ms-appx.manifest+xml"/>');
    expect(types).toContain('<Override PartName="/AppxBlockMap.xml" ContentType="application/vnd.ms-appx.blockmap+xml"/>');
    expect(types).toContain('<Override PartName="/licences/LISEZMOI" ContentType="application/octet-stream"/>');
    expect(types.match(/Extension="bin"/g)).toHaveLength(1);
  });

  it('un .xml de l’application n’est pas pris pour le manifeste', () => {
    const p = ecrireMsix(MANIFESTE, new Map([['Donnees/notes.xml', Buffer.from('<a/>')]]));
    const e = relire(p).find((x) => x.nom === '[Content_Types].xml')!;
    expect(contenu(p, e).toString()).toContain('<Override PartName="/Donnees/notes.xml" ContentType="text/xml"/>');
  });

  it('un nom accentué s’écrit en pour cent dans l’archive, et tel quel dans la carte', () => {
    const p = ecrireMsix(MANIFESTE, new Map([['été.txt', Buffer.from('a')]]));
    const lus = relire(p);
    expect(lus[0]!.nom).toBe('%C3%A9t%C3%A9.txt');
    expect(contenu(p, lus.find((x) => x.nom === 'AppxBlockMap.xml')!).toString()).toContain('<File Name="été.txt" ');
  });

  it('le même contenu donne le même paquet, à l’octet près', () => {
    expect(ecrireMsix(MANIFESTE, FICHIERS).equals(paquet)).toBe(true);
  });

  it.each([
    ['AppxManifest.xml', 'réservé'], ['appxblockmap.xml', 'réservé'], ['[Content_Types].xml', 'réservé'], ['AppxSignature.p7x', 'réservé'], ['AppxMetadata/x.cat', 'réservé'],
    ['a:b.txt', 'Windows'], ['nul.txt', 'Windows'], ['dossier./a.txt', 'Windows'], ['../a.txt', 'Windows'], ['/a.txt', 'Windows'], ['', 'Windows'],
  ])('le nom « %s » est refusé', (nom, raison) => {
    expect(() => ecrireMsix(MANIFESTE, new Map([[nom, Buffer.from('a')]]))).toThrow(raison);
  });

  it('deux noms que Windows confond sont refusés', () => {
    expect(() => ecrireMsix(MANIFESTE, new Map([['A.dll', Buffer.from('a')], ['a.dll', Buffer.from('b')]]))).toThrow('deux fois');
  });
});
