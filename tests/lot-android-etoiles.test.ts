/** Numéro 8 : sur « etoiles note avec modifiable », toucher une étoile met à jour la variable (y compris entière) et expose des boutons radio pour TalkBack. */
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { compiler } from '../src/compilateur.js';
import { compilerCompose, manqueCompose } from './aide-compose.js';

const SOURCE = `page "inventaire" :
    variable note = 3
    variable note_dix = 2
    etoiles note avec description "Satisfaction" et modifiable
    etoiles note_dix avec maximum 10 et description "Priorité" et modifiable
    etoiles 4 avec description "Fixe"
`;

function produire(source = SOURCE) {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  const { fichiers } = genererProjetAndroid(application!, { nom: 'EssaiEtoiles', source: 'essai.humalis' } as never);
  const tout = new Map([...fichiers].map(([c, t]) => [c, String(t)]));
  const lire = (nom: string) => [...tout].find(([c]) => c.endsWith(`/${nom}.kt`))?.[1] ?? '';
  return { tout, lire };
}

describe('Android : étoiles modifiables (numéro 8)', () => {
  it('rend chaque étoile sélectionnable au toucher et met à jour la variable liée', () => {
    const page = produire().lire('PageInventaire');

    // Les deux widgets modifiables utilisent un groupe sélectionnable et écrivent la note au clic
    expect(page).toContain('Modifier.selectableGroup()');
    expect(page).toContain('role = Role.RadioButton');
    expect(page).toMatch(/onClick = \{ note = if \(note is Long\) rang\.toLong\(\) else rang\.toDouble\(\) \}/);
    expect(page).toMatch(/onClick = \{ noteDix = if \(noteDix is Long\) rang\.toLong\(\) else rang\.toDouble\(\) \}/);

    // L'élément non modifiable reste en lecture seule, fusionné pour TalkBack
    expect(page).toContain('Modifier.semantics(mergeDescendants = true)');
  });

  it.skipIf(manqueCompose() !== null)('le Kotlin produit se compile avec Compose', () => {
    expect(compilerCompose(produire().tout)).toEqual([]);
  }, 300_000);
});
