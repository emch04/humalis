/** Sur Android, la session fermée, aucune page couverte ni aucun onglet mis de côté ne garde ce que l'ancien compte y voyait. */
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { compiler } from '../src/compilateur.js';
import { compilerCompose, manqueCompose } from './aide-compose.js';

const SOURCE = [
  'onglets de l\'application :', '    onglet "Accueil" vers "accueil" avec icone "maison"', '    onglet "Messages" vers "messages" avec icone "message"', '',
  'page "accueil" :', '    titre "Accueil"', '', 'page "messages" avec filtre vue :', '    titre "Messages"', '    variable lus = "aucun"', '    champ "Réponse"', '',
].join('\n');
const produire = (source: string) => {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return genererProjetAndroid(application!, { nom: 'Essai', source: 'a.humalis' } as never).fichiers as Map<string, unknown>;
};
const lire = (f: Map<string, unknown>, fin: string) => String([...f].find(([n]) => n.endsWith(fin))![1]);
const avec = produire(SOURCE);

describe('la session se ferme, sur Android', () => {
  it('l’application le demande à chaque fermeture de session, et cesse quand elle est refaite', () => {
    expect(lire(avec, 'MainActivity.kt')).toMatch(/DisposableEffect\(nav\) \{\s+val fermee = \{ oublierLesPages\(nav, listOf\("accueil", "messages\?vue=\{vue\}"\)\) \}\s+Session\.quandSessionFermee\.add\(fermee\)\s+onDispose \{ Session\.quandSessionFermee\.remove\(fermee\) \}/);
  });
  it('les onglets mis de côté sont jetés, pas seulement vidés : leur pile entière est celle de l’ancien compte', () => {
    expect(lire(avec, 'PagesGardees.kt')).toMatch(/fun oublierLesPages\([^)]*\) \{\s+onglets\.forEach \{ nav\.clearBackStack\(it\) \}/);
  });
  it('les pages couvertes perdent leur état ; celle à l’écran garde le sien, sa garde décide', () => {
    expect(lire(avec, 'PagesGardees.kt')).toMatch(/for \(page in vivantes\.toList\(\)\) if \(!page\.devant\.value\) page\.vider\(\)/);
  });
  it('sans onglets, les pages couvertes aussi', () => {
    expect(lire(produire('page "accueil" :\n    titre "A"\n'), 'MainActivity.kt')).toContain('oublierLesPages(nav, emptyList())');
  });
  it.skipIf(manqueCompose() !== null)('le Kotlin se compile', () => { expect(compilerCompose(avec)).toEqual([]); }, 300_000);
});
