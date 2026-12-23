/** Page dessinée : « action en glissant » fait glisser la ligne, et un geste vers la droite laisse défiler la page et passer l'autre sens. */
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';

const source = (dedans: boolean) => `utiliser style "./p.css"

page "accueil" en pleine fenetre dessinee pour 1440 par 900 :
    variable noms = ["un", "deux"]
    variable dit = "rien"
    titre "Notifications {dit}"
    bloc avec style "liste" :
        pour chaque nom dans noms :
            bloc "ligne" avec style "ligne" :
                texte nom${dedans ? '\n                action en glissant "Supprimer" avec icone "corbeille" :\n                    changer dit par "supprimer {nom}"' : ''}${dedans ? '' : '\n            action en glissant "Supprimer" avec icone "corbeille" :\n                changer dit par "supprimer {nom}"'}
            quand l'utilisateur glisse vers la droite sur "ligne" :
                changer dit par "lue {nom}"
`;
const produire = (g: unknown, dedans: boolean, fichier: string) => {
  const { application, diagnostics } = compiler(source(dedans));
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  const { fichiers } = (g as (...a: unknown[]) => { fichiers: Map<string, unknown> })(application, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./p.css', '.liste { display:flex; flex-direction:column; gap:8px; }\n.ligne { padding:16px; background:#eef; }']]) });
  return { page: String([...fichiers].find(([c]) => c.endsWith(fichier))![1]), tout: [...fichiers.values()].map(String).join('\n') };
};

describe('les actions d’une ligne dessinée', () => {
  for (const [ou, dedans] of [['à côté du bloc', false], ['dans le bloc de la ligne', true]] as const) {
    it(`iPhone : la ligne glisse et montre l’action (${ou})`, () => {
      const { page } = produire(genererProjetApple, dedans, 'PageAccueil.swift');
      expect(page).toMatch(/\.modifier\(ActionsEnGlissantHumalis\([^\n]*StylesDessines[^\n]*, \[ActionGlisseeHumalis\(titre: "Supprimer", icone: "trash"\) \{ quandClique\w*\(nom\) \}\]\)\)/);
      expect(page).toMatch(/\.gesteHumalis\(droite:/);
      expect(page).not.toContain('.swipeActions');
    });
    it(`Android : la même chose, sans changer la place de la ligne (${ou})`, () => {
      const { page } = produire(genererProjetAndroid, dedans, 'PageAccueil.kt');
      expect(page).toMatch(/GlisserDessine\([^\n]*StylesDessines[^\n]*, listOf\(ActionHumalis\("Supprimer", Icones\.corbeille\) \{ portee\.launch \{ quandClique\w*\(nom\) \} \}\)\) \{\s+val style\w* = [^\n]*\s+BoiteDessinee\(style\w*, Modifier\.gesteHumalis\(droite = \{ portee\.launch \{/);
      expect(page).not.toContain('GlisserHumalis(');
      // La ligne ne contient que son texte : deux boîtes, la sienne et celle du texte.
      expect(page.slice(page.indexOf('GlisserDessine(')).match(/BoiteDessinee\(/g)).toHaveLength(2);
    });
  }
  it('Android : un geste ne prend que le sens qu’il attend', () => {
    const { tout } = produire(genererProjetAndroid, false, 'PageAccueil.kt');
    expect(tout).toMatch(/awaitTouchSlopOrCancellation\([\s\S]{0,300}if \(attendu\(/);
  });
});
