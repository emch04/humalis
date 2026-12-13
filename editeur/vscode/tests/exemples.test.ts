import { afterAll, describe, it, expect } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { racine, colorier, porteeDe } from './aide-grammaire.js';
import * as motsCles from '../../../src/lexer/motsCles.js';
import { ACTIONS_PERMISES, MOTS_AU_MILIEU, MOTS_EN_TETE, OPTIONS, UNITES, VALEURS_DE_STYLE } from '../../../src/vocabulaire/coloration.js';
import { lireProjet } from '../src/langage/projet.js';
import { indexer } from '../src/langage/portees.js';
import { jetonsSemantiques } from '../src/langage/semantique.js';

/** Les mots que la grammaire colorie à leur place, en plus de ceux du lexer (src/vocabulaire/coloration.ts). */
const A_LEUR_PLACE = new Set([...ACTIONS_PERMISES, ...MOTS_AU_MILIEU, ...MOTS_EN_TETE, ...OPTIONS, ...UNITES, ...VALEURS_DE_STYLE]);

const dossierExemples = join(racine, '..', '..', 'exemples');
const exemples = readdirSync(dossierExemples).filter((f) => f.endsWith('.humalis'));

describe('grammaire sur les exemples', () => {
  let nomsLus = 0;
  afterAll(() => expect(nomsLus).toBeGreaterThan(1000));

  it('trouve les exemples du dépôt', () => {
    expect(exemples.length).toBeGreaterThanOrEqual(2);
  });

  for (const fichier of exemples) {
    it(`${fichier} : chaque mot du vocabulaire est colorié, jamais un nom du programme`, async () => {
      const source = readFileSync(join(dossierExemples, fichier), 'utf8');
      const lignes = await colorier(source);
      const problemes: string[] = [];
      // Le compilateur dit où sont les noms (variables, types, champs…) : la grammaire ne doit pas les prendre pour des mots.
      const chemin = join(dossierExemples, fichier);
      const noms = new Set(jetonsSemantiques(indexer(lireProjet(source, chemin, (c) => (existsSync(c) ? readFileSync(c, 'utf8') : undefined)))).map((n) => `${n.ligne}:${n.colonne}`));
      // Chaque place doit tomber sur le début d'un mot : sinon le contrôle plus bas ne verrait rien.
      const textes = source.split('\n');
      for (const place of noms) { const [l, c] = place.split(':').map(Number) as [number, number]; expect(textes[l - 1]!.slice(c - 1)).toMatch(/^[\p{L}_]/u); }
      nomsLus += noms.size;

      lignes.forEach((jetons, i) => {
        let place = 0;
        for (const jeton of jetons) {
          const debut = place;
          place += jeton.texte.length;
          // Les mots d'un texte ou d'un commentaire ne sont pas du vocabulaire.
          const dansTexte = jeton.portees.some((p) => p.startsWith('string.') || p.startsWith('comment.'));
          if (dansTexte) continue;
          // Une tournure de plusieurs mots (« au plus », « mot de passe oublie ») est coloriée en entier : ses mots ne
          // sont pas des mots-clés un par un (scripts/generer-grammaire.ts, TOURNURES).
          const tournure = porteeDe(jeton) === 'support.function.humalis' && /\s/.test(jeton.texte.trim());
          if (tournure) continue;
          for (const trouve of jeton.texte.matchAll(/[\p{L}_][\p{L}0-9_]*/gu)) {
            const mot = trouve[0];
            const canonique = motsCles.formeCanonique(mot);
            const attendu = canonique
              ? canonique === 'vrai' || canonique === 'faux'
                ? 'constant.language.humalis'
                : motsCles.MOTS_RESERVES.has(canonique)
                  ? 'keyword.control.humalis'
                  : 'support.function.humalis'
              : undefined;
            const reel = porteeDe(jeton);
            const estMotColorie =
              reel === 'keyword.control.humalis' ||
              reel === 'support.function.humalis' ||
              reel === 'constant.language.humalis';
            if (attendu && reel !== attendu) {
              problemes.push(`ligne ${i + 1} : « ${mot} » devrait être ${attendu}, trouvé ${reel}`);
            }
            if (!attendu && estMotColorie && !motsCles.estMotLiaison(mot)) {
              if (!A_LEUR_PLACE.has(motsCles.normaliser(mot))) problemes.push(`ligne ${i + 1} : « ${mot} » est colorié sans être un mot du langage`);
              else if (noms.has(`${i + 1}:${debut + trouve.index + 1}`)) problemes.push(`ligne ${i + 1} : « ${mot} » est un nom du programme, pas un mot du langage`);
            }
          }
        }
      });

      expect(problemes).toEqual([]);
    });
  }

  it('boutique.humalis : les portées attendues, ligne par ligne', async () => {
    const source = readFileSync(join(dossierExemples, 'boutique.humalis'), 'utf8');
    const lignes = await colorier(source);
    const portees = (n: number) =>
      lignes[n - 1].filter((j) => porteeDe(j)).map((j) => [j.texte, porteeDe(j)]);
    expect(portees(1)).toContainEqual(['variable', 'keyword.control.humalis']);
    expect(portees(3)).toContainEqual(['page', 'keyword.control.humalis']);
    expect(portees(3)).toContainEqual([':', 'punctuation.separator.humalis']);
    expect(portees(5)).toContainEqual(['0', 'constant.numeric.humalis']);
    expect(portees(6)).toContainEqual(['calcul', 'support.function.humalis']);
    expect(portees(7)).toContainEqual(['titre', 'support.function.humalis']);
    expect(portees(7)).toContainEqual(['avec', 'keyword.control.humalis']);
    expect(portees(9)).toContainEqual(['pour', 'keyword.control.humalis']);
    expect(portees(11)).toContainEqual(['bouton', 'support.function.humalis']);
    expect(portees(13)).toContainEqual(['ajouter', 'support.function.humalis']);
  });
});
