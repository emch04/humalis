/** Android : la touche ✓ du clavier envoie le formulaire, et la partie d'un bouton qui dépasse de sa boîte répond au doigt. */
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { compiler } from '../src/compilateur.js';
import { compilerCompose, manqueCompose } from './aide-compose.js';

const CSS = '.barre { height:60px; }\n.barre button { position:relative; height:60px; }\n.barre button::before { content:""; position:absolute; top:-26px; width:50px; height:50px; background:#111111; }';
function projet(dessinee: boolean) {
  const { application, diagnostics } = compiler(`${dessinee ? 'utiliser style "./e.css"\n\n' : ''}page "accueil"${dessinee ? ' en pleine fenetre dessinee pour 1440 par 900' : ''} :
    variable dit = ""
    titre "Accueil {dit}"
    champ "Seul"
    formulaire "connexion" :
        champ email "Email"
        champ mot de passe "Secret"
        champ texte long "Mot"
        bouton "Entrer"
    quand le formulaire "connexion" est soumis :
        changer dit par "envoyé"
    bloc avec style "barre" :
        bouton "Rond" avec nom "rond"
        quand l'utilisateur clique sur "rond" :
            changer dit par "touché"
`);
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return genererProjetAndroid(application!, { nom: 'essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', CSS]]) } as never).fichiers;
}
const lire = (f: Map<string, unknown>, fin: string) => String([...f].find(([c]) => c.endsWith(fin))?.[1] ?? '');

describe('Android : le clavier et le doigt, comme dans un navigateur', () => {
  it('page dessinée : ✓ envoie le formulaire depuis chacune de ses lignes, et d’elles seules', () => {
    const page = lire(projet(true), 'PageAccueil.kt');
    expect(page.match(/SaisieDessinee\([^\n]*envoyer = \{ portee\.launch \{ quandSoumis\w+\(\) \} \}/g)).toHaveLength(2);
    expect(page).toMatch(/SaisieDessinee\([^\n]*"Seul"(?![^\n]*envoyer)/);
    expect(page).toMatch(/SaisieDessinee\([^\n]*"Mot"[^\n]*lignes = 4(?![^\n]*envoyer)/);
  });
  it('page ordinaire : la même chose', () => {
    const page = lire(projet(false), 'PageAccueil.kt');
    expect(page.match(/OutlinedTextField\([^\n]*ImeAction\.Done\)[^\n]*onDone = \{[^\n]*portee\.launch \{ quandSoumis\w+\(\) \} \}\)/g)).toHaveLength(2);
  });
  it('« ::before » d’un bouton : son toucher est celui du bouton', () => {
    const dessin = [...projet(true).values()].map(String).join('\n');
    expect(dessin).toMatch(/LocalToucherDessin provides ToucherDessin\(source, actif, appuiLong, action\)/);
    expect(dessin).toMatch(/fun OrnementDessine\(style: StyleDessine\) \{\s+val toucher = LocalToucherDessin\.current[\s\S]{0,300}?combinedClickable\(toucher\.source/);
  });
  it.skipIf(manqueCompose())('le Kotlin produit se compile', () => {
    for (const dessinee of [true, false]) expect(compilerCompose(projet(dessinee))).toEqual([]);
  }, 300_000);
});
