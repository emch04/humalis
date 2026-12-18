import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';

/**
 * « curseurSuivant » vaut null à la dernière page. Lu dans une donnée, puis rangé dans une variable partagée sans type, il était
 * devenu un texte vide sur Apple : « si page.curseurSuivant n'est pas rien » restait vrai, et « Charger la suite » s'affichait. Un
 * champ comparé à « rien » sous ce nom, même dans une valeur souple, garde maintenant son absence.
 */
const SOURCE = programme('variable page_gardee = rien avec partagee', '',
  'source "s" :', '>adresse "https://api.exemple.org"', '>donnee PageTri :', '>>curseurSuivant : texte', '>>total : nombre', '>route "problemes" :', '>>lire une PageTri', '',
  'fonction lire_page :', '>variable page_lue = rien', '>envoyer requete vers "problemes" de la source "s" dans page_lue', '>si page_lue n\'est pas rien :', '>>changer page_gardee par page_lue', '',
  'page "accueil" :', '>titre "T"', '>quand la page se charge :', '>>lire_page()',
  '>si page_gardee n\'est pas rien :', '>>si page_gardee.curseurSuivant n\'est pas rien :', '>>>texte "Charger la suite"');
const c = compiler(SOURCE);
const { fichiers } = genererProjetApple(c.application!, { nom: 'Essai', source: 'a.humalis' });
const donnees = String([...fichiers].find(([n]) => n.endsWith('/Donnees.swift'))![1]);

describe('Apple : un champ null rangé dans une valeur souple reste rien', () => {
  it('compile', () => expect(c.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]));
  it('le champ comparé à « rien » sous ce nom devient optionnel dans la donnée ; les autres non', () => {
    expect(donnees).toMatch(/var curseursuivant: String\? = nil/);
    expect(donnees).toMatch(/var total: Double = 0\n/);
  });

  it.skipIf(process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)('exécuté : null, absent et un vrai curseur, une fois rangés dans une valeur souple', () => {
    const struct = /\/\*\* La donnée « PageTri »[\s\S]*?func encode[\s\S]*?\n {2}\}\n\}\n/.exec(donnees)![0];
    const d = mkdtempSync(join(tmpdir(), 'humalis-null-'));
    try {
      const biblio = [...fichiers].filter(([n]) => /\/Humalis\/(Valeurs|Formats)\.swift$/.test(n)).map(([, t]) => String(t)).join('\n');
      writeFileSync(join(d, 'Biblio.swift'), biblio);
      writeFileSync(join(d, 'main.swift'), `import Foundation
${struct}
// Les clés telles que la source les range (curseurSuivant → curseursuivant).
for json in [#"{"curseursuivant":null,"total":3}"#, #"{"total":3}"#, #"{"curseursuivant":"abc","total":3}"#] {
  let lue = try! JSONDecoder().decode(Pagetri.self, from: Data(json.utf8))
  let souple = ValeurHumalis(lue)
  print(souple["curseursuivant"].estRien ? "rien" : souple["curseursuivant"].enTexte)
}
`);
      const r = spawnSync('swiftc', ['-swift-version', '6', '-Onone', '-module-cache-path', join(d, 'cache'), join(d, 'Biblio.swift'), join(d, 'main.swift'), '-o', join(d, 'programme')], { encoding: 'utf8', timeout: 300_000 });
      expect(r.status, r.stderr.split('\n').filter((l) => l.includes('error:')).slice(0, 8).join('\n')).toBe(0);
      expect(spawnSync(join(d, 'programme'), { encoding: 'utf8' }).stdout.trim().split('\n')).toEqual(['rien', 'rien', 'abc']);
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  }, 400_000);
});
