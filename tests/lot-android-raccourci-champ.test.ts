/**
 * Numéro 47 : un raccourci clavier posé sur un champ (« champ … avec raccourci "controle+k" »)
 * déclare un FocusRequester relié au champ (en page dessinée comme en page ordinaire) et lui donne le focus.
 */
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { compiler } from '../src/compilateur.js';
import { compilerCompose, manqueCompose } from './aide-compose.js';

const CSS = `.champ { display:flex; flex-direction:column; gap:6px; padding:12px; }
.champ input { padding:10px 12px; border:1px solid #cbd5e1; border-radius:8px; }`;

const SOURCE_DESSINEE = `utiliser style "./e.css"

page "recherche" en pleine fenetre dessinee pour 1280 par 800 :
    champ "Rechercher" avec indice "Tapez un mot…" et raccourci "controle+k" et style "champ"
    champ "Filtre" avec raccourci "/" et style "champ"
`;

const SOURCE_ORDINAIRE = `page "recherche" :
    champ "Rechercher" avec raccourci "controle+k"
`;

function produire(source: string, avecCss = true) {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  const { fichiers } = genererProjetAndroid(application!, {
    nom: 'EssaiRaccourciChamp',
    source: 'essai.humalis',
    ...(avecCss ? { fichiersStyle: new Map([['./e.css', CSS]]) } : {}),
  } as never);
  const tout = new Map([...fichiers].map(([c, t]) => [c, String(t)]));
  const lire = (nom: string) => [...tout].find(([c]) => c.endsWith(`/${nom}.kt`))?.[1] ?? '';
  return { tout, lire };
}

describe('Android : raccourci clavier posé sur un champ (numéro 47)', () => {
  it('page dessinée : relie un FocusRequester à SaisieDessinee et appelle requestFocus() sur le raccourci', () => {
    const page = produire(SOURCE_DESSINEE, true).lire('PageRecherche');
    expect(page).toMatch(/val (foyer\w+) = remember \{ FocusRequester\(\) \}/);
    expect(page).toContain('correspond(evenement, "controle+k")');
    expect(page).toMatch(/correspond\(evenement, "controle\+k"\) -> \{ portee\.launch \{ try \{ foyer\w+\.requestFocus\(\)/);
    expect(page).toMatch(/SaisieDessinee\([^\n]*"Rechercher"[^\n]*foyer = foyer\w+/);
    // Un raccourci d'un caractère seul (« / ») passe par onKeyEvent pour ne pas bloquer la frappe dans un champ déjà focalisé
    expect(page).toContain('onKeyEvent');
    expect(page).toContain('correspond(evenement, "/")');
  });

  it('page ordinaire : relie aussi le FocusRequester à OutlinedTextField', () => {
    const page = produire(SOURCE_ORDINAIRE, false).lire('PageRecherche');
    expect(page).toMatch(/val (foyer\w+) = remember \{ FocusRequester\(\) \}/);
    expect(page).toMatch(/OutlinedTextField\([^\n]*\.focusRequester\(foyer\w+\)/);
    expect(page).toMatch(/correspond\(evenement, "controle\+k"\) -> \{ portee\.launch \{ try \{ foyer\w+\.requestFocus\(\)/);
  });

  it.skipIf(manqueCompose() !== null)('le Kotlin produit se compile avec Compose (page dessinée et page ordinaire)', () => {
    expect(compilerCompose(produire(SOURCE_DESSINEE, true).tout)).toEqual([]);
    expect(compilerCompose(produire(SOURCE_ORDINAIRE, false).tout)).toEqual([]);
  }, 300_000);
});
