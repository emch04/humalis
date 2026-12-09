import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { compiler } from '../src/compilateur';
import { VOCABULAIRE } from '../src/vocabulaire/table';
import { produireLlms } from '../scripts/generer-llms.mjs';

const contenu = readFileSync(new URL('../llms.txt', import.meta.url), 'utf8');
const lignes = contenu.split('\n');

/** Les tournures d'une liste de la grammaire : chacune est écrite entre accents graves. */
function tournures(debut: string): string[] {
  const ligne = lignes.find((l) => l.startsWith(debut));
  expect(ligne, debut).toBeDefined();
  return [...ligne!.matchAll(/`([^`]+)`/g)].map((m) => m[1]!);
}

const LISTES = ['- Les événements', '- Les actions', '- Les options', '- Les droits'];

/** Les mots de la table qui n'existent qu'à l'intérieur d'une phrase : jamais seuls dans une liste. */
const parConcept = new Map<string, number>();
for (const e of VOCABULAIRE) parConcept.set(e.concept, (parConcept.get(e.concept) ?? 0) + 1);
const FRAGMENTS_DE_LA_TABLE = new Set(
  VOCABULAIRE.filter((e) => /Mot$|\.mot$/.test(e.concept) || (parConcept.get(e.concept) ?? 0) > 1
    || /^(Dans «|Fait partie de|Avec «)/.test(e.description ?? ''))
    .flatMap((e) => [e.mot, e.accentue ?? e.mot]),
);

describe('guide des assistants', () => {
  it('est identique à la génération', () => {
    expect(contenu).toBe(produireLlms());
  });
  it('compile chaque bloc Humalis sans erreur', () => {
    const blocs = [...contenu.matchAll(/```humalis\n([\s\S]*?)\n```/g)];
    expect(blocs.length).toBeGreaterThan(0);
    for (const bloc of blocs) {
      const resultat = compiler(bloc[1]!);
      expect(resultat.application, bloc[1]).toBeDefined();
      expect(resultat.diagnostics.filter((d) => d.gravite === 'erreur'), bloc[1]).toEqual([]);
    }
  });

  it('place près du début un programme complet, compilé sans erreur ni avertissement', () => {
    const debut = contenu.indexOf('## Exemple complet vérifié');
    expect(debut).toBeGreaterThan(0);
    expect(debut).toBeLessThan(contenu.indexOf('## Grammaire en une page'));
    expect(debut).toBeLessThan(contenu.indexOf('## Phrases utiles'));
    const code = /```humalis\n([\s\S]*?)\n```/.exec(contenu.slice(debut))![1]!;
    for (const morceau of ['serveur "', '    donnee ', '    route "', 'peut lire', 'peut creer', 'page "', 'envoyer requete vers', '    quand ']) {
      expect(code, morceau).toContain(morceau);
    }
    const resultat = compiler(code);
    expect(resultat.application).toBeDefined();
    expect(resultat.diagnostics).toEqual([]);
  });

  it('ne donne dans ses listes que des tournures entières, sans fragment ni doublon', () => {
    for (const debut of LISTES) {
      const liste = tournures(debut);
      expect(liste.length, debut).toBeGreaterThan(5);
      expect(liste.filter((t, i) => liste.indexOf(t) !== i), debut).toEqual([]);
      for (const tournure of liste) {
        expect(tournure.startsWith('…'), `${debut} : ${tournure}`).toBe(false);
        expect(tournure.replace(/"[^"]*"/g, '""'), `${debut} : apostrophe droite hors des guillemets`).not.toContain('’');
        if (!tournure.includes(' ')) expect(FRAGMENTS_DE_LA_TABLE.has(tournure), `${debut} : « ${tournure} » n'existe que dans une phrase`).toBe(false);
      }
    }
    // Les défauts relevés à la relecture.
    const toutes = LISTES.flatMap(tournures);
    for (const fragment of ['arriere', 'plan', 'on', 'mise', 'liens', 'profonds', 'minutes', 'h', 'apple', 'ios', 'avec', 'et', 'quand', 'sur']) {
      expect(toutes, fragment).not.toContain(fragment);
    }
    expect(tournures('- Les actions').filter((t) => /\bsur (apple|ios|macos|android|windows|montre|tele|site|application)\b/.test(t))).toEqual([]);
  });

  it('dit que les accents des mots du langage sont facultatifs, pas ceux des textes', () => {
    expect(contenu).toContain('Les accents des mots du langage sont facultatifs');
    for (const paire of ['`créer` et `creer`', '`donnée` et `donnee`', '`connecté` et `connecte`']) expect(contenu).toContain(paire);
    expect(contenu).toContain('les textes entre guillemets gardent les leurs');
  });

  it('accorde les pièges et la liste des mots de liaison', () => {
    const piege = lignes.find((l) => l.includes('ne peuvent pas nommer une variable'));
    expect(piege).toBeDefined();
    for (const mot of ['`a` (ou `à`)', '`de`', '`le`', '`un`']) expect(piege, mot).toContain(mot);
    const liaison = tournures('- Les mots de liaison');
    for (const mot of ['a (ou à)', 'de', 'le', 'un']) expect(liaison, mot).toContain(mot);
  });

  it('ne promet pas d’essayer un fichier sans installation, et dit ce que fait la cible programme', () => {
    expect(contenu).not.toContain('sans projet ni installation');
    expect(contenu).toContain('sans créer de projet');
    expect(contenu).toContain('ne produit que le bloc `programme :`');
  });
});
