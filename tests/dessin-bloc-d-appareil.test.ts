/** « sur telephone : », « sur tablette : », « sur ordinateur : » dans une page dessinée : le bloc ne se voit pas, son contenu suit le CSS. */
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';

const CSS = '.ligne { display:flex; gap:8px; }\nbutton { background:#111111; color:#ffffff; border-radius:9px; }';
function page(generer: unknown, fichier: string, appareil: string): { code: string; dits: string } {
  const { application, diagnostics } = compiler(`utiliser style "./e.css"

page "accueil" en pleine fenetre dessinee pour 1440 par 900 :
    variable dit = ""
    titre "Accueil {dit}"
    bloc avec style "ligne" :
        sur ${appareil} :
            texte "Ici"
            bouton "Ajouter" avec nom "ajouter"
            quand l'utilisateur clique sur "ajouter" :
                changer dit par "fait"
`);
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  const { fichiers, diagnostics: dits } = (generer as (...a: unknown[]) => { fichiers: Map<string, unknown>; diagnostics: { message: string }[] })(application, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', CSS]]) });
  return { code: String([...fichiers].find(([c]) => c.endsWith(fichier))![1]), dits: dits.map((d) => d.message).join('\n') };
}

describe('un bloc réservé à un appareil, dans une page dessinée', () => {
  for (const appareil of ['telephone', 'tablette', 'ordinateur', 'tablette ou ordinateur']) {
    it(`sur ${appareil} : le bouton garde son dessin, et rien ne dit le contraire`, () => {
      const noms = appareil.split(' ou ');
      const android = page(genererProjetAndroid, 'PageAccueil.kt', appareil);
      expect(android.code).toMatch(new RegExp(`BoiteDessinee\\([^\\n]*\\) \\{\\s+SurAppareilHumalis\\(listOf\\(${noms.map((n) => `"${n}"`).join(', ')}\\)\\) \\{[\\s\\S]*?BoiteDessinee\\([\\s\\S]*?BoutonDessine\\(`));
      expect(android.code).not.toMatch(/OrdinaireDessine|[^e]Button\(/);
      const apple = page(genererProjetApple, 'PageAccueil.swift', appareil);
      expect(apple.code).toMatch(new RegExp(`BoiteHumalis\\([^\\n]*\\) \\{\\s+SurAppareilHumalis\\(\\[${noms.map((n) => `\\.${n}`).join(', ')}\\]\\) \\{\\s+BoiteHumalis\\(`));
      const windows = page(genererProjetWindows, 'PageAccueil.cs', appareil);
      expect(windows.code).not.toContain('Dessin.Ordinaire');
      if (noms.includes('ordinateur')) expect(windows.code).toMatch(/Dessin\.Bouton\([\s\S]*?"Ajouter"/);
      else expect(windows.code).not.toContain('"Ici"');
      for (const { dits } of [android, apple, windows]) expect(dits).not.toMatch(/bloc « appareil »/);
    });
  }
});
