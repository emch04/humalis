import { describe, expect, it } from 'vitest';
import { cssTheme } from '../src/cibles/web/theme.js';

/** Une police donnée aux titres et au texte était écrite deux fois dans le CSS du site, avec tout son fichier. */
const police = (role: 'titres' | 'texte' | 'code', nom: string, fichier?: string) => ({ role, nom, ...(fichier ? { fichier } : {}) });
const css = (...polices: ReturnType<typeof police>[]) => cssTheme({ couleurs: [], polices } as never, false, new Map([['./a.woff2', 'QUFB'], ['./b.woff2', 'QkJC']]));
const faces = (texte: string) => [...texte.matchAll(/@font-face \{[^}]*\}/g)].map((m) => /font-family: ([^;]*);[\s\S]*base64,(\w+)/.exec(m[0])!.slice(1));

describe('la police du thème, dans le CSS du site', () => {
  it('le même fichier pour les titres, le texte et le code : une seule déclaration', () => {
    const c = css(police('titres', 'Sans Ici', './a.woff2'), police('texte', 'Sans Ici', './a.woff2'), police('code', 'Sans Ici', './a.woff2'));
    expect(faces(c)).toEqual([["'Sans Ici'", 'QUFB']]);
    expect(c.match(/QUFB/g)).toHaveLength(1);
    // Chaque rôle garde sa police.
    expect(c).toMatch(/body \{ font-family: 'Sans Ici'/);
    expect(c).toMatch(/h6 \{ font-family: 'Sans Ici'/);
  });
  it('deux fichiers, ou deux noms : chacun la sienne', () => {
    expect(faces(css(police('titres', 'Un', './a.woff2'), police('texte', 'Deux', './b.woff2')))).toEqual([["'Un'", 'QUFB'], ["'Deux'", 'QkJC']]);
    expect(faces(css(police('titres', 'Un', './a.woff2'), police('texte', 'Deux', './a.woff2')))).toHaveLength(2);
  });
});
