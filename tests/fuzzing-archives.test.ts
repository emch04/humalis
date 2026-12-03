import { describe, expect, it } from 'vitest';
import * as fs from 'node:fs';
import * as chemins from 'node:path';
import * as zlibNode from 'node:zlib';
import { crc32, deflateRawSync, gzipSync, inflateRawSync } from 'node:zlib';
import { archivesProgrammeJs } from '../src/cibles/commun/archives-js.js';
import { LIMITES_ZIP, lireDonneesZip, lireRepertoireZip, verifierDonneesZip, type PlageZip } from '../src/cibles/commun/archives-lecture.js';
import { indexerArchive } from '../src/cibles/serveur/archives.js';
import { entreesEpub, fabriquerZip, imageDEssai, type EntreeZip } from './aide-archives.js';
import { fuzzer, hasard, resumerDefauts } from './aide-fuzzing.js';

/**
 * Fuzzing court des lectures ZIP (préparation de la revue de sécurité de la 4.0.0) : le lecteur commun au programme,
 * au serveur produit et à la machine, et l'index des CBZ et EPUB que le serveur produit lit à la réception d'un envoi.
 * Une entrée abîmée est lue ou refusée en français, jamais par une erreur interne, jamais lentement.
 */
const zlib = { crc32, deflateRawSync };
const zip = (entrees: EntreeZip[], options?: { zip64?: boolean }) => new Uint8Array(fabriquerZip(entrees, zlib, options));

/** Comme le serveur : la page lue par plages, une plage hors du fichier revient courte. */
const lirePlage = (octets: Uint8Array) => async (debut: number, fin: number) => octets.subarray(debut, fin + 1);
const decompresser = async (octets: Uint8Array, maximum: number) => new Uint8Array(inflateRawSync(octets, { maxOutputLength: Math.max(1, maximum) }));
const indexer = (octets: Uint8Array, extension = '.epub') => indexerArchive(lirePlage(octets), octets.length, extension, decompresser);

function executer<T>(etapes: Generator<PlageZip, T, Uint8Array>, octets: Uint8Array): T {
  let etape = etapes.next();
  while (!etape.done) {
    const [debut, longueur] = etape.value;
    if (debut < 0 || longueur < 0 || debut + longueur > octets.length) throw new Error('données ZIP incomplètes');
    etape = etapes.next(octets.subarray(debut, debut + longueur));
  }
  return etape.value;
}

/** Toute l'archive, comme « lire le fichier … de l'archive » : répertoire, en-têtes locaux, deflate, CRC. */
function lireTout(octets: Uint8Array): void {
  const repertoire = executer(lireRepertoireZip(octets.length, LIMITES_ZIP), octets);
  for (const entree of repertoire.entrees) {
    if (entree.dossier) continue;
    const donnees = executer(lireDonneesZip(entree, repertoire.debut), octets);
    let sortie: Uint8Array = donnees;
    if (entree.methode === 8) {
      try {
        sortie = inflateRawSync(donnees, { maxOutputLength: Math.max(1, entree.taille) });
      } catch {
        throw new Error('données deflate invalides');
      }
    }
    verifierDonneesZip(entree, sortie);
  }
}

const exemples = [
  zip([{ nom: 'a.txt', octets: 'bonjour bonjour bonjour' }, { nom: 'd/', octets: '', methode: 0 }, { nom: 'd/b.png', octets: 'xx', methode: 0 }]),
  zip([{ nom: 'a.txt', octets: 'été'.repeat(50) }, { nom: 'c.jpg', octets: 'zz', drapeaux: 8 }], { zip64: true }),
  zip(entreesEpub(['images/z.jpg', 'images/a.jpg'])),
];

/** Du texte peu compressible (au-delà de 200 pour 1, l'archive serait refusée avant toute lecture). */
function bruit(tirer: () => number, longueur: number): string {
  return Array.from({ length: longueur }, () => String.fromCharCode(97 + Math.floor(tirer() * 26))).join('');
}

/** Un EPUB dont le paquet (ou une page) est remplacé par un texte hostile. */
function epubPiege(remplacer: { paquet?: string; page?: string; conteneur?: string }): Uint8Array {
  return zip(entreesEpub(['images/z.jpg', 'images/a.jpg']).map((entree) => {
    if (remplacer.paquet !== undefined && entree.nom === 'OEBPS/paquet.opf') return { ...entree, octets: remplacer.paquet };
    if (remplacer.conteneur !== undefined && entree.nom === 'META-INF/container.xml') return { ...entree, octets: remplacer.conteneur };
    if (remplacer.page !== undefined && entree.nom === 'OEBPS/pages/p1.xhtml') return { ...entree, octets: remplacer.page };
    return entree;
  }));
}

describe('le lecteur ZIP commun, face à des archives abîmées', () => {
  it.each([1, 2, 3])('lit ou refuse proprement 1 500 archives abîmées (graine %i)', async (graine) => {
    const bilan = await fuzzer(lireTout, exemples, { nombre: 1500, graine, msParEntree: 200 });
    expect(resumerDefauts(bilan)).toBe('');
    expect(bilan.refus.size).toBeGreaterThan(5);
  });

  it('l’index des CBZ et EPUB ne lève jamais d’erreur : une archive abîmée n’a simplement pas de pages', async () => {
    const bilan = await fuzzer(async (octets) => {
      for (const extension of ['.cbz', '.epub']) if (!Array.isArray(await indexer(octets, extension))) throw new Error('une liste était attendue');
    }, exemples, { nombre: 1500, graine: 7, msParEntree: 200 });
    expect(resumerDefauts(bilan)).toBe('');
  });
});

describe('l’index d’un EPUB piégé reste rapide (il tourne pendant la réception de l’envoi, sur le serveur)', () => {
  const tirer = hasard(11);
  const balisesOuvertes = (nom: string, n: number) => Array.from({ length: n }, () => `<${nom} ${bruit(tirer, 6)}`).join('');
  const chrono = async (octets: Uint8Array) => {
    const debut = performance.now();
    const pages = await indexer(octets);
    return { pages, ms: performance.now() - debut };
  };

  it('un paquet de balises « item » jamais fermées', async () => {
    const { pages, ms } = await chrono(epubPiege({ paquet: balisesOuvertes('item', 40_000) }));
    expect(ms).toBeLessThan(1000);
    expect(pages).toHaveLength(2);
  });

  it('un conteneur de balises « rootfile » jamais fermées', async () => {
    const { pages, ms } = await chrono(epubPiege({ conteneur: balisesOuvertes('rootfile', 40_000) }));
    expect(ms).toBeLessThan(1000);
    expect(pages).toHaveLength(2);
  });

  it('une page XHTML de balises « img » jamais fermées', async () => {
    const { pages, ms } = await chrono(epubPiege({ page: balisesOuvertes('img', 40_000) }));
    expect(ms).toBeLessThan(1000);
    expect(pages.length).toBeGreaterThan(0);
  });

  it('une balise « item » géante aux guillemets jamais fermés', async () => {
    const attributs = Array.from({ length: 40_000 }, () => ` id="${bruit(tirer, 4)}`).join('');
    const { ms } = await chrono(epubPiege({ paquet: `<package><manifest><item${attributs}/></manifest></package>` }));
    expect(ms).toBeLessThan(1000);
  });

  it('une adresse d’une seule ligne faite de milliers de « # », puis un saut de ligne', async () => {
    const adresse = Array.from({ length: 100_000 }, () => '#' + bruit(tirer, 1)).join('') + '\nfin';
    const paquet = `<package><manifest><item id="p1" href="${adresse}" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="p1"/></spine></package>`;
    const { ms } = await chrono(epubPiege({ paquet }));
    expect(ms).toBeLessThan(1000);
  });

  it('dix mille pages aux noms longs se trient vite', async () => {
    const entrees: EntreeZip[] = Array.from({ length: 10_000 }, (_, i) => ({
      nom: `${Array.from({ length: 70 }, (_, k) => `${(i * 7 + k) % 10}${String.fromCharCode(97 + ((i + k) % 26))}`).join('')}${i}.png`,
      octets: imageDEssai(String(i), 4),
      methode: 0,
    }));
    const octets = zip(entrees);
    const debut = performance.now();
    const pages = await indexer(octets, '.cbz');
    expect(performance.now() - debut).toBeLessThan(2000);
    expect(pages).toHaveLength(10_000);
  });

  it('le même ordre de lecture qu’avant, attributs entre apostrophes, préfixes et entités compris', async () => {
    const paquet = `<?xml version="1.0"?><opf:package xmlns:opf="http://www.idpf.org/2007/opf"><opf:manifest>
      <opf:item id='p1' href='pages/p1.xhtml' media-type='application/xhtml+xml'/>
      <opf:item
        id="p2" href="pages/p2.xhtml?x=1#haut" media-type="application/xhtml+xml"></opf:item>
      <item id="z" href="images/z&amp;.jpg" media-type="image/jpeg"/>
    </opf:manifest><opf:spine><opf:itemref idref="p2"/><opf:itemref idref='p1'/><itemref idref="z"/></opf:spine></opf:package>`;
    const entrees = entreesEpub(['images/z.jpg', 'images/a.jpg']).map((e) => (e.nom === 'OEBPS/paquet.opf' ? { ...e, octets: paquet } : e));
    entrees.push({ nom: 'OEBPS/images/z&.jpg', octets: imageDEssai('z&') });
    const octets = zip(entrees);
    const pages = await indexer(octets);
    const noms = pages.map(([position]) => {
      const vue = new DataView(octets.buffer, octets.byteOffset + position);
      return new TextDecoder().decode(octets.subarray(position + 30, position + 30 + vue.getUint16(26, true)));
    });
    expect(noms).toEqual(['OEBPS/images/a.jpg', 'OEBPS/images/z.jpg', 'OEBPS/images/z&.jpg']);
  });
});

describe('gzip du JavaScript produit (« decompresser »), face à des octets abîmés ou piégés', () => {
  // Le code émis tel quel, avec les modules Node qu'il importe dans un programme.
  const { decompresserHumalis } = new Function('fsArchives', 'cheminsArchives', 'zlibArchives', `${archivesProgrammeJs()}\nreturn { decompresserHumalis };`)(fs, chemins, zlibNode) as {
    decompresserHumalis: (octets: Uint8Array, ligne: number) => Uint8Array;
  };
  const exemplesGzip = [gzipSync('été et thé '.repeat(40)), gzipSync(new Uint8Array(0)), Buffer.concat([gzipSync('a'), gzipSync('b')])].map((b) => new Uint8Array(b));

  it('décompresse ou refuse proprement 3 000 entrées abîmées', async () => {
    const bilan = await fuzzer((octets) => decompresserHumalis(octets, 4), exemplesGzip, { nombre: 3000, graine: 13, msParEntree: 200 });
    expect(resumerDefauts(bilan)).toBe('');
  });

  it.each([
    ['une bombe (plus de 200 pour 1)', () => new Uint8Array(gzipSync(new Uint8Array(8 * 1024 * 1024))), /rapport de compression/],
    ['plus de 50 Mo décompressés', () => new Uint8Array(gzipSync(Buffer.from(Array.from({ length: 1 << 16 }, (_, i) => i % 251)).toString('hex').repeat(420))), /trop grande|rapport/],
    ['des octets au hasard', () => Uint8Array.from({ length: 4096 }, (_, i) => (i * 2654435761) >>> 24), /gzip invalides/],
  ])('%s', (_nom, fabriquer, attendu) => {
    const debut = performance.now();
    expect(() => decompresserHumalis(fabriquer(), 4)).toThrow(attendu);
    expect(performance.now() - debut).toBeLessThan(3000);
  });
});
