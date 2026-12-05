/**
 * `compilerEnDocument` (dist/navigateur.js) : un programme Humalis devient un seul document HTML, prêt pour un aperçu
 * isolé (« vue document »), avec les messages du compilateur et leur ligne.
 */
import { describe, expect, it } from 'vitest';
import { compilerEnDocument } from '../src/navigateur.js';

const BOUTIQUE = [
  'style :',
  '    .vitrine { max-width: 760px; }',
  '',
  'page "boutique" :',
  '    variable clics = 0',
  '    titre "Nos produits" avec style "vitrine"',
  '    texte "{clics} clics"',
  '    bouton "Cliquer"',
  '    quand l\'utilisateur clique sur "Cliquer" :',
  '        changer clics par clics + 1',
  '',
].join('\n');

describe('compilerEnDocument', () => {
  it('réunit la page, ses styles et ses scripts en un seul document', () => {
    const { document, messages } = compilerEnDocument(BOUTIQUE);
    expect(messages.filter((m) => m.erreur)).toEqual([]);
    expect(document).toMatch(/^<!doctype html>/i);
    expect(document).toContain('Nos produits');
    expect(document).toContain('.vitrine { max-width: 760px; }');
    expect(document).not.toMatch(/<link rel="stylesheet"/);
    expect(document).not.toMatch(/<script src=/);
    expect(document).toMatch(/<script>[\s\S]*clics[\s\S]*<\/script>/);
  });

  it('coupe le réseau, les formulaires et tout ce qui vient d\'ailleurs (politique dans le document)', () => {
    const { document } = compilerEnDocument(BOUTIQUE);
    const politique = /<meta http-equiv="Content-Security-Policy" content="([^"]+)">/.exec(document)?.[1] ?? '';
    expect(politique).toContain("default-src 'none'");
    expect(politique).toContain("connect-src 'none'");
    expect(politique).toContain("form-action 'none'");
    expect(politique).toContain("img-src data:");
    expect(politique).not.toContain('https:');
  });

  it('rend les messages du compilateur avec leur ligne, et pas de document s\'il y a une erreur', () => {
    const { document, messages } = compilerEnDocument('page "a" :\n    titre "A"\n    texte inconnue\n');
    expect(document).toBe('');
    expect(messages).toContainEqual(expect.objectContaining({ ligne: 3, erreur: true }));
    expect(messages.find((m) => m.erreur)!.texte).toMatch(/inconnue/);
  });

  it('garde un avertissement sans empêcher le document', () => {
    const { document, messages } = compilerEnDocument('page "a" :\n    texte "Sans titre"\n');
    expect(document).not.toBe('');
    expect(messages.some((m) => !m.erreur)).toBe(true);
  });

  it('un texte qui contient </script> ou $& ne casse pas le document', () => {
    const { document } = compilerEnDocument('page "a" :\n    titre "A"\n    bouton "B"\n    quand l\'utilisateur clique sur "B" :\n        afficher "</script><script>alert(1)</script> $& $1"\n');
    expect(document).not.toContain('</script><script>alert(1)');
    expect(document).toContain('$& $1');
    // Le texte reste dans son script : « </script » y est écrit « <\/script ».
    expect(document).toContain('<\\/script><script>alert(1)<\\/script>');
  });

  it('quitter l’aperçu n’appelle pas une minuterie inconnue (minuteriesEnCours)', () => {
    const { document } = compilerEnDocument('page "a" :\n    titre "A"\n');
    expect(document).not.toContain('[...minuteries]');
    expect(document).toContain('[...minuteriesEnCours]');
  });

  it('ce que le site statique refuse (un jeu) est dit, avec sa ligne, au lieu d’un aperçu vide', () => {
    const jeu = ['page "jeu" :', '    variable x = 0', '    scene "terrain" de 400 par 300 avec description "Un point" :', '        cercle a x, 150 de rayon 10 avec couleur rouge', '    a chaque image :', '        changer x par x + 60 * ecart', ''].join('\n');
    const { document, messages } = compilerEnDocument(jeu);
    expect(document).toBe('');
    expect(messages.some((m) => m.erreur && m.ligne === 1 && /jeu/.test(m.texte))).toBe(true);
  });

  it('un programme vide ou une erreur de syntaxe donne un message, jamais une exception', () => {
    expect(() => compilerEnDocument('')).not.toThrow();
    const { messages } = compilerEnDocument('page "a"\n');
    expect(messages.some((m) => m.erreur && m.ligne === 1)).toBe(true);
  });
});
