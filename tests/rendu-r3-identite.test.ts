// Le rendu réaliste : une application qui n'emploie aucune phrase du rendu réaliste (lumière indirecte, reflets d'un
// lieu, eau, rayons du soleil) produit le même code, octet pour octet, qu'avant R3. Les empreintes de chaque exemple de
// jeux, sur les quatre cibles (web, Apple, Android, Windows), ont été figées avant le premier changement du code.
// Pour les refaire (seulement quand un changement voulu, hors de R3, modifie le code produit) :
//   REFAIRE_EMPREINTES_R3=1 npx vitest run tests/rendu-r3-identite.test.ts
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { compilerProjet } from '../src/fichiers.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';

const RACINE = 'exemples/jeux';
const FICHIER = 'tests/donnees/empreintes-r3.json';

/** Les exemples qui emploient une phrase du rendu réaliste ou de R4 (ils n'existaient pas avant R3). */
const EXEMPLES_R3 = new Set(['patio', 'vitrine']);

/** Les programmes des exemples de jeux : un fichier à la racine, ou le fichier du même nom dans son dossier. */
function exemples(): string[] {
  const liste: string[] = [];
  for (const nom of readdirSync(RACINE).sort()) {
    const chemin = join(RACINE, nom);
    if (EXEMPLES_R3.has(nom)) continue;
    if (statSync(chemin).isDirectory()) {
      const principal = join(chemin, `${nom}.humalis`);
      try {
        statSync(principal);
        liste.push(principal);
      } catch {
        // un dossier sans programme du même nom (ressources)
      }
    } else if (nom.endsWith('.humalis')) liste.push(chemin);
  }
  return liste;
}

const empreinte = (v: string | Uint8Array) => createHash('sha256').update(v).digest('hex').slice(0, 24);

function empreintesDe(chemin: string): Record<string, string> {
  const lire = (c: string) => {
    try {
      return readFileSync(c, 'utf8');
    } catch {
      return undefined;
    }
  };
  const r = compilerProjet(chemin, lire);
  const sortie: Record<string, string> = {};
  if (!r.application) {
    sortie['erreur'] = empreinte(JSON.stringify(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)));
    return sortie;
  }
  const a = r.application;
  const o = { nom: 'exemple', source: chemin.split('/').pop()! };
  const cibles: [string, () => Map<string, string | Uint8Array>][] = [
    ['web', () => genererProjetMoteur(a, o)],
    ['apple', () => genererProjetApple(a, o).fichiers],
    ['android', () => genererProjetAndroid(a, o).fichiers],
    ['windows', () => genererProjetWindows(a, o).fichiers],
  ];
  for (const [cible, produire] of cibles) {
    try {
      const fichiers = produire();
      for (const c of [...fichiers.keys()].sort()) sortie[`${cible} ${c}`] = empreinte(fichiers.get(c)!);
    } catch (e) {
      sortie[cible] = `exception ${empreinte(String(e))}`;
    }
  }
  return sortie;
}

describe('0. Sans phrase du rendu réaliste, le code produit ne change pas', () => {
  const liste = exemples();

  it.runIf(process.env.REFAIRE_EMPREINTES_R3)('refaire les empreintes', () => {
    const tout: Record<string, Record<string, string>> = {};
    for (const c of liste) tout[c] = empreintesDe(c);
    writeFileSync(FICHIER, `${JSON.stringify(tout, null, 1)}\n`);
  });

  const figees = JSON.parse(readFileSync(FICHIER, 'utf8')) as Record<string, Record<string, string>>;
  it('chaque exemple de jeux a ses empreintes', () => {
    expect(Object.keys(figees).sort()).toEqual([...liste].sort());
  });
  for (const chemin of liste) {
    it(`${chemin} : même code sur les quatre cibles`, () => {
      expect(empreintesDe(chemin)).toEqual(figees[chemin]);
    });
  }
});
