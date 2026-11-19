import { describe, expect, it } from 'vitest';
import { crc32, deflateRawSync, inflateRawSync } from 'node:zlib';
import { codeArchives, debutDesDonnees, indexerArchive, type PageArchive } from '../src/cibles/serveur/archives.js';
import { entreesEpub, fabriquerZip, imageDEssai, type EntreeZip } from './aide-archives.js';

/**
 * Les pages d'une archive d'images (plan « pages d'une archive », 19 novembre 2026) : l'index lu dans le répertoire
 * central du zip, sans tout décompresser ; les images dans l'ordre naturel des noms (ou celui de la lecture d'un EPUB) ;
 * une archive illisible ou piégée n'a pas de pages.
 */
const zlib = { crc32, deflateRawSync };
const zip = (entrees: EntreeZip[], options?: { zip64?: boolean }) => fabriquerZip(entrees, zlib, options);

const lirePlage = (octets: Buffer) => async (debut: number, fin: number) => {
  if (debut < 0 || fin >= octets.length || fin < debut - 1) throw new Error(`plage hors du fichier : ${debut}-${fin}`);
  return new Uint8Array(octets.subarray(debut, fin + 1));
};
const decompresser = async (octets: Uint8Array, maximum: number) => new Uint8Array(inflateRawSync(octets, { maxOutputLength: Math.max(1, maximum) }));
const indexer = (octets: Buffer, extension = '.cbz') => indexerArchive(lirePlage(octets), octets.length, extension, decompresser);

/** Les octets de la page, comme le serveur les sert : l'en-tête local, puis les données (décompressées). */
function page(octets: Buffer, [position, compresse, taille, methode]: PageArchive): Buffer {
  const debut = debutDesDonnees(new Uint8Array(octets.subarray(position, position + 30)), position);
  const donnees = octets.subarray(debut, debut + compresse);
  const sortie = methode === 8 ? inflateRawSync(donnees) : donnees;
  expect(sortie.length).toBe(taille);
  return Buffer.from(sortie);
}
const pagesEnTexte = (octets: Buffer, pages: PageArchive[]) => pages.map((p) => page(octets, p).toString('utf8').split(':')[0]);

describe('l’index d’un CBZ', () => {
  it('garde les images dans l’ordre naturel, sans __MACOSX, fichiers cachés, dossiers ni autres fichiers', async () => {
    const octets = zip([
      { nom: 'Tome 1/', octets: '', methode: 0 },
      { nom: 'Tome 1/10.jpg', octets: imageDEssai('10.jpg') },
      { nom: 'Tome 1/2.jpg', octets: imageDEssai('2.jpg'), methode: 0 },
      { nom: 'ComicInfo.xml', octets: '<ComicInfo/>' },
      { nom: '__MACOSX/Tome 1/._1.png', octets: 'ressource' },
      { nom: 'Tome 1/.DS_Store', octets: 'finder' },
      { nom: 'Tome 1/.cache.jpg', octets: imageDEssai('cache') },
      { nom: 'Tome 1/1.png', octets: imageDEssai('1.png') },
      { nom: 'Tome 1/3.WEBP', octets: imageDEssai('3.WEBP') },
      { nom: 'Tome 1/lisez-moi.txt', octets: 'texte' },
    ]);
    const pages = await indexer(octets);
    expect(pagesEnTexte(octets, pages)).toEqual(['1.png', '2.jpg', '3.WEBP', '10.jpg']);
    expect(pages.map((p) => p[4])).toEqual(['.png', '.jpg', '.webp', '.jpg']);
    expect(pages.map((p) => p[3])).toEqual([8, 0, 8, 8]);
  });

  it('l’ordre naturel vaut aussi pour les dossiers, et pour les zéros en tête', async () => {
    const noms = ['ch10/1.jpg', 'ch2/001.jpg', 'ch1/10.jpg', 'ch1/2.jpg', 'ch2/02.jpg', 'Ch1/3.jpg', 'couverture.jpg'];
    const octets = zip(noms.map((nom) => ({ nom, octets: imageDEssai(nom) })));
    expect(pagesEnTexte(octets, await indexer(octets))).toEqual(['ch1/2.jpg', 'Ch1/3.jpg', 'ch1/10.jpg', 'ch2/001.jpg', 'ch2/02.jpg', 'ch10/1.jpg', 'couverture.jpg']);
  });

  it('lit une archive écrite en flux (descripteur de données) et une archive zip64', async () => {
    const entrees = [
      { nom: 'b.jpg', octets: imageDEssai('b'), drapeaux: 8 },
      { nom: 'a.jpg', octets: imageDEssai('a'), drapeaux: 8, methode: 0 },
    ];
    const enFlux = zip(entrees);
    expect(pagesEnTexte(enFlux, await indexer(enFlux))).toEqual(['a', 'b']);
    const zip64 = zip(entrees.map((e) => ({ ...e, drapeaux: 0 })), { zip64: true });
    expect(pagesEnTexte(zip64, await indexer(zip64))).toEqual(['a', 'b']);
  });

  it('n’indexe que les CBZ et les EPUB', async () => {
    const octets = zip([{ nom: '1.jpg', octets: imageDEssai('1') }]);
    expect(await indexer(octets, '.pdf')).toEqual([]);
    expect(await indexer(octets, '.cbr')).toEqual([]);
    expect(await indexer(octets, '.cbz')).toHaveLength(1);
  });
});

describe('l’index d’un EPUB', () => {
  it('suit l’ordre de lecture (spine), images en <img> ou en <image> SVG', async () => {
    const octets = zip(entreesEpub(['images/z.jpg', 'images/a b.jpg', 'images/m.png']), { zip64: false });
    expect(pagesEnTexte(octets, await indexer(octets, '.epub'))).toEqual(['images/z.jpg', 'images/a b.jpg', 'images/m.png']);
  });

  it('sans conteneur ni paquet lisible, revient à l’ordre naturel', async () => {
    const entrees = entreesEpub(['images/z.jpg', 'images/a.jpg']).filter((e) => e.nom !== 'META-INF/container.xml');
    const octets = zip(entrees);
    expect(pagesEnTexte(octets, await indexer(octets, '.epub'))).toEqual(['images/a.jpg', 'images/z.jpg']);
  });
});

describe('une archive illisible ou piégée n’a pas de pages', () => {
  it('des octets au hasard, une archive vide ou coupée', async () => {
    expect(await indexer(Buffer.from('pas une archive du tout'))).toEqual([]);
    expect(await indexer(Buffer.alloc(0))).toEqual([]);
    const octets = zip([{ nom: '1.jpg', octets: imageDEssai('1') }, { nom: '2.jpg', octets: imageDEssai('2') }]);
    expect(await indexer(octets.subarray(0, octets.length - 30))).toEqual([]);
    expect(await indexer(octets.subarray(40))).toEqual([]);
  });

  it('une bombe de compression (plus de 200 pour 1) est refusée', async () => {
    const bombe = zip([{ nom: '1.jpg', octets: imageDEssai('1') }, { nom: '2.jpg', octets: Buffer.alloc(2 * 1024 * 1024) }]);
    expect(await indexer(bombe)).toEqual([]);
  });

  it('une page annoncée de plus de 50 Mo, ou qui ment sur sa taille stockée, est refusée', async () => {
    expect(await indexer(zip([{ nom: '1.jpg', octets: imageDEssai('1'), methode: 0, tailleAnnoncee: 60 * 1024 * 1024 }]))).toEqual([]);
    expect(await indexer(zip([{ nom: '1.jpg', octets: imageDEssai('1'), methode: 0, tailleAnnoncee: 10 }]))).toEqual([]);
  });

  it('une méthode autre que stockée ou deflate, ou une entrée chiffrée, est refusée', async () => {
    expect(await indexer(zip([{ nom: '1.jpg', octets: imageDEssai('1'), methodeAnnoncee: 12 }]))).toEqual([]);
    expect(await indexer(zip([{ nom: '1.jpg', octets: imageDEssai('1'), drapeaux: 1 }]))).toEqual([]);
  });

  it('plus de 10 000 entrées : refusée sans lire le reste', async () => {
    const entrees = Array.from({ length: 10_001 }, (_, i) => ({ nom: `${i}.txt`, octets: '', methode: 0 }));
    expect(await indexer(zip(entrees))).toEqual([]);
    expect(await indexer(zip(entrees.slice(0, 10_000).map((e, i) => (i === 0 ? { nom: '1.jpg', octets: imageDEssai('1') } : e))))).toHaveLength(1);
  });

  it('un en-tête local absent : la page ne se lit pas', () => {
    expect(debutDesDonnees(new Uint8Array(30), 0)).toBe(-1);
    expect(debutDesDonnees(new Uint8Array(10), 0)).toBe(-1);
  });
});

describe('le code émis pour le serveur produit', () => {
  it('reprend les fonctions, sans import du compilateur', () => {
    const code = codeArchives();
    expect(code).toContain('export const indexerArchive: IndexerArchive = ');
    expect(code).toContain('export const debutDesDonnees: DebutDesDonnees = ');
    expect(code).not.toMatch(/^import /m);
  });
});
