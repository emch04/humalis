import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';

/**
 * « "return total(somme);" sans traduction » garde le texte tel quel, sa ponctuation aussi : une espace fine se glissait
 * devant le point-virgule d'un extrait de code ou d'un message venu d'ailleurs.
 */
const textes = (...lignes: string[]) => {
  const c = compiler(programme('page "accueil" :', '>variable nom = "x"', ...lignes.map((l) => `>${l}`)));
  expect(c.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return c.application!.ecrans[0]!.vue.map((n) => ((n as unknown as { contenu: { parties: { texte?: string; variable?: string }[] } }).contenu.parties.map((p) => p.texte ?? `{${p.variable}}`).join('')));
};
const FINE = ' ', INSECABLE = ' ';

describe('« sans traduction » et la ponctuation française', () => {
  it('garde le texte tel quel', () => {
    const extraits = ['return total(somme);', 'a ? b : c', 'Error: timeout!', 'cle: valeur', '{nom}? non', '«x»'];
    for (const t of extraits) expect(textes(`texte "${t}" sans traduction`), t).toEqual([t]);
    expect(textes('titre "Prix: 12" sans traduction', 'bouton "Ok?" sans traduction', 'lien "C#; F#" sans traduction vers "https://exemple.org"')).toEqual(['Prix: 12', 'Ok?', 'C#; F#']);
  });

  it('sans ces mots, la typographie française s’applique comme avant', () => {
    expect(textes('texte "Quoi? Prix: 12"')).toEqual([`Quoi${FINE}? Prix${INSECABLE}: 12`]);
  });

  it('aucune trace n’en reste dans ce que les cibles reçoivent', () => {
    const c = compiler(programme('page "accueil" :', '>texte "a;" sans traduction'));
    expect(JSON.stringify(c.application)).not.toContain('telQuel');
  });
});
