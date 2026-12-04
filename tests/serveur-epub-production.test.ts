import { beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import * as zlib from 'node:zlib';
import { compiler } from '../src/compilateur.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { entreesEpub, fabriquerZip } from './aide-archives.js';
import { hasard } from './aide-fuzzing.js';
import { installerSiBesoin, dossierDEssai } from './aide-installation.js';

/**
 * L'attaque EPUB rejouée contre un serveur produit lancé comme en production (vérifications d'avant la revue de la 4.0.0,
 * 3 décembre 2026). Le 3 déc., l'index d'un EPUB reçu tournait 7 à 15 s pour 300 Ko (des minutes au plafond de 4 Mo) :
 * des milliers de balises jamais fermées faisaient revenir en arrière les expressions régulières, pendant la réception,
 * sur la boucle du serveur (corrigé, essais du lecteur dans fuzzing-archives.test.ts). Ici, de vrais envois
 * multipart à un serveur lancé par « npm start » (NODE_ENV=production) : chaque livre piégé, puis dix livres au
 * plafond en même temps, avec une sonde qui demande /sante toutes les 20 ms pendant l'envoi.
 */
type Envoi = { statut: number; ms: number; pages: number | null; sante: number };
type Releve = { temoin: { statut: number; pages: number; premiere: number; type: string }; pieges: Record<string, Envoi>; dixEnMemeTemps: { statuts: number[]; ms: number; pire: number; sante: number }; erreur?: string };

const tirer = hasard(23);
/** Du texte peu compressible : au-delà de 200 pour 1, l'archive serait refusée avant toute lecture. */
const bruit = (longueur: number) => Array.from({ length: longueur }, () => String.fromCharCode(97 + Math.floor(tirer() * 26))).join('');
const balisesOuvertes = (nom: string, n: number) => Array.from({ length: n }, () => `<${nom} ${bruit(6)}`).join('');

/** Un EPUB dont le paquet, le conteneur ou une page est remplacé par un texte hostile. */
function epubPiege(remplacer: { paquet?: string; page?: string; conteneur?: string } = {}): Buffer {
  return fabriquerZip(entreesEpub(['images/z.jpg', 'images/a.jpg']).map((entree) => {
    if (remplacer.paquet !== undefined && entree.nom === 'OEBPS/paquet.opf') return { ...entree, octets: remplacer.paquet };
    if (remplacer.conteneur !== undefined && entree.nom === 'META-INF/container.xml') return { ...entree, octets: remplacer.conteneur };
    if (remplacer.page !== undefined && entree.nom === 'OEBPS/pages/p1.xhtml') return { ...entree, octets: remplacer.page };
    return entree;
  }), zlib);
}

describe('l’attaque EPUB contre un serveur produit lancé par « npm start » en production', () => {
  const dossier = dossierDEssai('humalis-epub-production');
  const livres = join(dossier, 'livres');
  let r: Releve;

  beforeAll(() => {
    const { application, diagnostics } = compiler(readFileSync(new URL('./serveur-epub-production.humalis', import.meta.url), 'utf8'));
    expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    for (const sous of ['src', 'dist', 'tests', 'scripts', 'livres']) rmSync(join(dossier, sous), { recursive: true, force: true });
    for (const [chemin, contenu] of genererProjetServeur(application!.serveurs[0]!, { nom: 'medias', source: 'medias.humalis' })) {
      mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
      writeFileSync(join(dossier, chemin), contenu);
    }
    installerSiBesoin(dossier);
    execFileSync('npm', ['run', 'build', '--silent'], { cwd: dossier, stdio: 'pipe' });
    // Les livres : les cinq pièges du 3 déc., et un livre au plafond (près de 4 Mo de balises jamais fermées).
    mkdirSync(livres, { recursive: true });
    const adresse = Array.from({ length: 100_000 }, () => '#' + bruit(1)).join('') + '\nfin';
    const fichiers: Record<string, Buffer> = {
      'temoin.epub': epubPiege(),
      'piege-1-items.epub': epubPiege({ paquet: balisesOuvertes('item', 40_000) }),
      'piege-2-rootfiles.epub': epubPiege({ conteneur: balisesOuvertes('rootfile', 40_000) }),
      'piege-3-images.epub': epubPiege({ page: balisesOuvertes('img', 40_000) }),
      'piege-4-guillemets.epub': epubPiege({ paquet: `<package><manifest><item${Array.from({ length: 40_000 }, () => ` id="${bruit(4)}`).join('')}/></manifest></package>` }),
      'piege-5-dieses.epub': epubPiege({ paquet: `<package><manifest><item id="p1" href="${adresse}" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="p1"/></spine></package>` }),
      'plafond.epub': epubPiege({ paquet: balisesOuvertes('item', 300_000) }),
    };
    for (const [nom, octets] of Object.entries(fichiers)) writeFileSync(join(livres, nom), octets);
    // Sans port : le script en demande un libre au système, et attend la ligne « prêt » de son propre serveur.
    try {
      r = JSON.parse(execFileSync('node', [new URL('./serveur-epub-production.mjs', import.meta.url).pathname, dossier, livres], { encoding: 'utf8', stdio: 'pipe', timeout: 600_000 }).trim().split('\n').at(-1)!) as Releve;
    } catch (erreur) {
      const releve = JSON.parse(String((erreur as { stdout?: unknown }).stdout ?? '').trim().split('\n').at(-1) || '{}') as Releve;
      throw new Error(String(releve.erreur ?? (erreur as { stderr?: unknown }).stderr ?? erreur));
    }
  }, 900_000);

  it('le témoin : un vrai livre est indexé à la réception, et sa première page est servie', () => {
    expect(r.temoin).toEqual({ statut: 201, pages: 2, premiere: 200, type: 'image/jpeg' });
  });

  it('chaque livre piégé est accepté vite, et le serveur répond à tous pendant ce temps', () => {
    expect(Object.keys(r.pieges)).toHaveLength(5);
    for (const [nom, envoi] of Object.entries(r.pieges)) {
      expect(envoi.statut, nom).toBe(201);
      // Avant la correction : 7 à 15 s pour un seul de ces livres, la boucle du serveur retenue tout ce temps.
      expect(envoi.ms, JSON.stringify(r.pieges)).toBeLessThan(2000);
      expect(envoi.sante, JSON.stringify(r.pieges)).toBeLessThan(1000);
    }
  });

  it('dix livres au plafond envoyés en même temps : tous acceptés, et le serveur reste joignable', () => {
    expect(r.dixEnMemeTemps.statuts, JSON.stringify(r.dixEnMemeTemps)).toEqual([201]);
    expect(r.dixEnMemeTemps.sante, JSON.stringify(r.dixEnMemeTemps)).toBeLessThan(2000);
  });
});
