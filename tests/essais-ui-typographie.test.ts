import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { espacerEnFrancais } from '../src/ri/typographie.js';

/**
 * Les essais d'interface sur iPhone (scripts/essais-apple/*.swift) cherchent un texte de la page. Humalis pose la
 * typographie française dans tous les textes affichés (src/ri/typographie.ts) : « IA : {reponse} » s'affiche
 * « IA : … ». Un essai qui cherchait « IA : Bonjour » avec une espace ordinaire ne le trouvait jamais, alors que
 * la réponse était à l'écran (essai des capacités, rouge depuis la typographie). Chaque essai passe donc le texte
 * cherché par commeAffiche ; ici, ses règles (lues dans le Swift) doivent rendre ce que la typographie affiche.
 */
const DOSSIER = 'scripts/essais-apple';
const fichiers = readdirSync(DOSSIER).filter((f) => f.endsWith('.swift')).map((f) => ({ nom: f, code: readFileSync(join(DOSSIER, f), 'utf8') }));

/** Les remplacements de commeAffiche, lus dans le Swift (\u{00A0} → le caractère). */
function reglesDe(code: string): [string, string][] {
  const corps = /fileprivate func commeAffiche[\s\S]*?\n\}/.exec(code)?.[0] ?? '';
  const swift = (t: string) => t.replace(/\\u\{([0-9A-Fa-f]+)\}/g, (_, h: string) => String.fromCodePoint(parseInt(h, 16)));
  return [...corps.matchAll(/replacingOccurrences\(of: "([^"]*)", with: "([^"]*)"\)/g)].map((m) => [swift(m[1]!), swift(m[2]!)]);
}

describe('les essais d’interface iPhone cherchent le texte tel qu’il s’affiche', () => {
  const avecTexte = fichiers.filter((f) => /func texte\(_ morceau: String\)/.test(f.code));

  it('il y a des essais à vérifier', () => {
    expect(avecTexte.length).toBeGreaterThanOrEqual(5);
  });

  for (const { nom, code } of avecTexte) {
    it(`${nom} : texte() passe par commeAffiche`, () => {
      // Chaque recherche du corps de texte() (iPhone, et Mac pour le parcours) passe par commeAffiche.
      const corps = /func texte\(_ morceau: String\)[\s\S]*?\n    \}/.exec(code)![0];
      expect(corps).toContain('commeAffiche(morceau)');
      expect(corps).not.toMatch(/%@", morceau/);
    });

    it(`${nom} : chaque texte attendu, passé par commeAffiche, est celui que la typographie affiche`, () => {
      const regles = reglesDe(code);
      expect(regles.length).toBeGreaterThanOrEqual(4);
      const commeAffiche = (t: string) => regles.reduce((s, [de, vers]) => s.split(de).join(vers), t);
      const attendus = [...code.matchAll(/(?:attendre|texte)\("((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]!).filter((t) => !t.includes('\\('));
      for (const t of attendus) expect(commeAffiche(t), t).toBe(espacerEnFrancais(t));
    });
  }

  it('l’exemple qui a trompé l’essai : « IA : Bonjour » s’affiche avec une espace insécable', () => {
    expect(espacerEnFrancais('IA : Bonjour')).toBe('IA : Bonjour');
    expect(espacerEnFrancais('IA : Bonjour')).not.toBe('IA : Bonjour');
  });
});
