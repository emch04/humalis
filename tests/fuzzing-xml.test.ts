import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProgrammeC, verifierPourC } from '../src/cibles/c/projet.js';
import { appliquerGeneraliste } from '../src/cibles/web/generaliste.js';
import { dossierDEssai } from './aide-installation.js';
import { fuzzer, hasard, muter, resumerDefauts } from './aide-fuzzing.js';

/**
 * Fuzzing court des deux lecteurs XML écrits à la main (préparation de la revue de sécurité de la 4.0.0) : celui du
 * JavaScript produit (navigateur, programme, serveur) et celui du programme C natif. Un document hostile (DTD,
 * entités, imbrication sans fin, milliers d'attributs, références géantes) est lu ou refusé en français, vite, sans
 * lecture hors limites (le C tourne sous AddressSanitizer quand le compilateur C est là).
 */
const encodeur = new TextEncoder();
const decodeur = new TextDecoder();
const exemples = [
  `<?xml version="1.0" encoding="UTF-8"?><rss a='2'><channel a="b &amp; c"><item>été &amp; thé &#233; &#x41;</item><!-- note --><item><![CDATA[<x>]]></item><?pi data?></channel></rss>`,
  `<a:b xmlns:a="u"><c a="1" e='2'/>texte<f>g</f></a:b>`,
].map((texte) => encodeur.encode(texte));

const attributs = (n: number, doublon = false) => '<a ' + Array.from({ length: n }, (_, i) => `x${doublon && i === n - 1 ? 0 : i}="1"`).join(' ') + '/>';

/** Des documents hostiles, et ce que chaque lecteur doit en dire (un morceau du message, ou « accepté »). */
const PIEGES: [nom: string, texte: string, attendu: RegExp][] = [
  ['un milliard de rires (entités en cascade)', '<?xml version="1.0"?><!DOCTYPE l [<!ENTITY a "aaaa"><!ENTITY b "&a;&a;">]><l>&b;</l>', /DOCTYPE/],
  ['une entité externe vers un fichier du système', '<!DOCTYPE x [<!ENTITY e SYSTEM "file:///etc/passwd">]><x>&e;</x>', /DOCTYPE/],
  ['100 000 éléments imbriqués', '<a>'.repeat(100_000) + '</a>'.repeat(100_000), /256/],
  ['200 000 commentaires jamais fermés', '<a>' + '<!--'.repeat(200_000), /commentaire/i],
  ['200 000 instructions jamais fermées', '<a>' + '<?x '.repeat(200_000), /instruction/i],
  ['200 000 sections CDATA jamais fermées', '<a>' + '<![CDATA['.repeat(200_000), /CDATA/],
  ['200 000 entités sans point-virgule', '<a>' + '&amp'.repeat(200_000) + '</a>', /référence|entité/i],
  ['une référence décimale de 500 000 chiffres', '<a>&#' + '9'.repeat(500_000) + ';</a>', /référence/i],
  ['une référence hexadécimale de 500 000 chiffres', '<a>&#x' + 'f'.repeat(500_000) + ';</a>', /référence/i],
  ['la référence du caractère nul', '<a>&#0;</a>', /référence|caractère/i],
  ['une moitié de paire de substitution', '<a>&#xD800;</a>', /référence|caractère/i],
  ['un point de code hors d’Unicode', '<a>&#x110000;</a>', /référence|caractère/i],
  ['un attribut jamais fermé', '<a b="' + 'x'.repeat(1_000_000), /attribut/i],
  ['un octet nul', '<a>\u0000</a>', /caractère/i],
  ['un document vide', '', /racine/i],
  ['300 000 frères', '<a>' + '<b/>'.repeat(300_000) + '</a>', /accepté/],
  ['60 000 attributs', attributs(60_000), /accepté/],
  ['60 000 attributs dont un en double à la fin', attributs(60_000, true), /deux fois|répété/],
];

describe('le lecteur XML du JavaScript produit', () => {
  const lire = (texte: string) => appliquerGeneraliste('lireXml', [texte, 3]);

  it('lit ou refuse proprement 5 000 documents abîmés', async () => {
    const bilan = await fuzzer((octets) => lire(decodeur.decode(octets)), exemples, { nombre: 5000, graine: 3, msParEntree: 100 });
    expect(resumerDefauts(bilan)).toBe('');
    expect(bilan.acceptees).toBeGreaterThan(50);
  });

  it.each(PIEGES)('%s', (_nom, texte, attendu) => {
    const debut = performance.now();
    let issue = 'accepté';
    try {
      lire(texte);
    } catch (erreur) {
      expect(erreur).toBeInstanceOf(Error);
      expect(erreur).not.toBeInstanceOf(RangeError);
      issue = (erreur as Error).message;
    }
    expect(issue).toMatch(attendu);
    expect(performance.now() - debut).toBeLessThan(2000);
  });
});

describe('le lecteur XML du programme C', () => {
  const cc = process.env.CC || 'cc';
  const disponible = !spawnSync(cc, ['--version']).error && !spawnSync('make', ['--version']).error;
  let dossier = '';
  /** Le programme rapide (-O2) pour les durées, celui d'AddressSanitizer pour les lectures hors limites. */
  const programmes = { rapide: '', verifie: '' };

  beforeAll(() => {
    if (!disponible) return;
    const r = compiler(`programme :
    lire le fichier "a.xml" dans t
    variable doc = lire xml t
    afficher doc.nom
    afficher nombre de enfants de doc
    pour chaque e dans enfants de doc :
        si e a l'attribut "a" :
            afficher attribut "a" de e
    calcul sortie = en xml de doc
    calcul taille = longueur de sortie
    afficher taille
`);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(verifierPourC(r.application!)).toEqual([]);
    const parent = dossierDEssai('fuzzing-xml-c');
    mkdirSync(parent, { recursive: true });
    dossier = mkdtempSync(join(parent, 'xml-'));
    for (const [nom, contenu] of genererProgrammeC(r.application!, { nom: 'xml', source: 'xml.humalis' })) writeFileSync(join(dossier, nom), contenu);
    const rapide = spawnSync('make', ['CC=' + cc], { cwd: dossier, encoding: 'utf8' });
    expect(rapide.status, rapide.stderr).toBe(0);
    programmes.rapide = join(dossier, 'programme');
    // AddressSanitizer n'existe pas avec tous les compilateurs : sans lui, le programme rapide fait le fuzzing.
    const verifie = spawnSync('make', ['CC=' + cc, 'verifier'], { cwd: dossier, encoding: 'utf8' });
    programmes.verifie = verifie.status === 0 ? join(dossier, 'programme-verifie') : programmes.rapide;
  }, 180_000);

  afterAll(() => {
    if (dossier) rmSync(dossier, { recursive: true, force: true });
  });

  const lancer = (programme: string, octets: Uint8Array | string) => {
    writeFileSync(join(dossier, 'a.xml'), octets);
    return spawnSync(programme, [], {
      cwd: dossier, encoding: 'utf8', timeout: 30_000, maxBuffer: 1 << 28,
      env: { ...process.env, ASAN_OPTIONS: 'detect_leaks=0', UBSAN_OPTIONS: 'print_stacktrace=1:halt_on_error=1' },
    });
  };
  const propre = (r: ReturnType<typeof lancer>) => !r.signal && !r.error && (r.status === 0 || r.status === 1) && !/AddressSanitizer|runtime error|SUMMARY/.test(r.stderr ?? '');

  it.each(PIEGES)('%s', (_nom, texte, attendu) => {
    if (!disponible) return;
    const debut = performance.now();
    const rapide = lancer(programmes.rapide, texte);
    const duree = performance.now() - debut;
    expect(propre(rapide), rapide.stderr).toBe(true);
    expect(rapide.status === 0 ? 'accepté' : rapide.stderr).toMatch(attendu);
    expect(duree).toBeLessThan(2000);
    const verifie = lancer(programmes.verifie, texte);
    expect(propre(verifie), verifie.stderr).toBe(true);
  }, 60_000);

  it('lit ou refuse proprement 400 documents abîmés, sous AddressSanitizer', () => {
    if (!disponible) return;
    const tirer = hasard(5);
    const defauts: string[] = [];
    for (let i = 0; i < 400; i++) {
      const entree = muter(exemples[i % exemples.length]!, tirer);
      const r = lancer(programmes.verifie, entree);
      if (!propre(r)) defauts.push(`${JSON.stringify(decodeur.decode(entree)).slice(0, 200)} : ${(r.stderr ?? '').slice(0, 300)}`);
    }
    expect(defauts).toEqual([]);
  }, 120_000);
});
