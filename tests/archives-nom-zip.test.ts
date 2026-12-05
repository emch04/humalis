// nomZip garde, pour un chemin ordinaire, une voie directe qui ne découpe pas ses milliers de dossiers (R400-Z2-7 : une
// archive aux chemins de 600 dossiers gelait encore le serveur). Le résultat, refus compris, reste celui de l'ancienne règle.
import { describe, expect, it } from 'vitest';
import { nomZip } from '../src/cibles/commun/archives-lecture.js';

/** L'ancienne règle, telle quelle : la référence. */
function ancienNomZip(nom: string): string {
  const normalise = nom.replaceAll('\\', '/');
  const parties = normalise.split('/');
  if (normalise.startsWith('/') || /[:\x00-\x1f]/.test(normalise) || parties.includes('..')) throw new Error('chemin interdit dans une archive');
  const chemin = parties.filter((partie) => partie !== '' && partie !== '.').join('/');
  if (!chemin && !normalise.endsWith('/')) throw new Error('chemin vide dans une archive');
  return chemin && normalise.endsWith('/') ? chemin + '/' : chemin;
}

const resultat = (f: (nom: string) => string, nom: string) => {
  try {
    return { nom: f(nom) };
  } catch (erreur) {
    return { refus: String((erreur as Error).message).includes('vide') ? 'vide' : 'interdit' };
  }
};

describe('nomZip', () => {
  it('donne le même nom, ou le même refus, que l’ancienne règle sur des milliers de chemins', () => {
    const morceaux = ['', '.', '..', '...', 'a', 'B', '0', '12', '.cache', '__MACOSX', 'page-2.jpg', 'x.', ':', '\x01', ' ', 'é'];
    const separateurs = ['/', '\\', '//', '/./'];
    let graine = 7;
    const hasard = (n: number) => {
      graine = (graine * 1103515245 + 12345) % 2147483648;
      return graine % n;
    };
    const essais = ['', '/', '.', '..', './', '../', 'a', 'a/', 'a//b', 'a/./b', 'a/../b', 'a/..', '../a', 'a\\b', 'a\\..\\b', '/a', 'a:b', 'a/.', './a', 'a/b/', 'a//', './/'];
    for (let i = 0; i < 20_000; i++) {
      const n = 1 + hasard(6);
      let nom = '';
      for (let k = 0; k < n; k++) nom += (k ? separateurs[hasard(separateurs.length)] : '') + morceaux[hasard(morceaux.length)];
      if (hasard(4) === 0) nom += '/';
      if (hasard(8) === 0) nom = '/' + nom;
      essais.push(nom);
    }
    for (const nom of essais) expect([nom, resultat(nomZip, nom)]).toEqual([nom, resultat(ancienNomZip, nom)]);
  });

  it('un chemin de 600 dossiers est rendu tel quel', () => {
    const nom = '0/'.repeat(600) + 'page-7.jpg';
    expect(nomZip(nom)).toBe(nom);
    expect(nomZip(nom.replaceAll('/', '\\'))).toBe(nom);
    expect(nomZip('0/'.repeat(600))).toBe('0/'.repeat(600));
  });
});
