/** « .haut:not(:has(p)) » : un paragraphe écrit dans un cas de « selon » compte tant que ce cas est le bon, comme dans un navigateur. */
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';

const SOURCE = `utiliser style "./page.css"

page "accueil" en pleine fenetre dessinee pour 1440 par 900 :
    variable cle = "a"
    bouton "Changer"
    quand l'utilisateur clique sur "Changer" :
        changer cle par "b"
    bloc avec style "haut" :
        bouton "Retour"
        selon cle :
            cas "a" :
                texte "Le premier cas"
            sinon :
                bouton "Autre"
`;
const CSS = '.haut { display:flex; }\n.haut:not(:has(p)) { position:absolute; }';
const { application, diagnostics } = compiler(SOURCE);
const options = { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./page.css', CSS]]) } as never;
const tout = (f: Map<string, unknown>) => [...f.values()].map(String).join('\n');
const trouver = (code: string, motif: RegExp) => [...code.matchAll(motif)].map((m) => m[0]);

describe('page dessinée : « :not(:has(…)) » suit les conditions de ce qu’il vise', () => {
  it('se compile', () => expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]));
  it('Android : les deux styles, choisis par « cle »', () => {
    const page = String([...genererProjetAndroid(application!, options).fichiers].find(([c]) => c.endsWith('PageAccueil.kt'))![1]);
    expect(trouver(page, /val style\w* = \(if \(.*cle.*\) (?:Dessin\.)?(?:varianteHumalis\()?StylesDessines\.\w\(\d+\)(?:, StylesDessines\.\w\(\d+\)\))? else (?:Dessin\.)?(?:varianteHumalis\()?StylesDessines\.\w\(\d+\)(?:, StylesDessines\.\w\(\d+\)\))?\)/g)).toHaveLength(1);
  });
  it('Windows et Apple aussi', () => {
    expect(tout(genererProjetWindows(application!, options).fichiers as Map<string, unknown>)).toMatch(/Dessin\.Boite\(\s*\(\) => \(.*cle.*\? (?:Dessin\.)?(?:varianteHumalis\()?StylesDessines\.\w+(?:, StylesDessines\.\w+\))? : (?:Dessin\.)?(?:varianteHumalis\()?StylesDessines\.\w+(?:, StylesDessines\.\w+\))?\)/);
    expect(tout(genererProjetApple(application!, options).fichiers as Map<string, unknown>)).toMatch(/BoiteHumalis\(.*cle.*\? (?:Dessin\.)?(?:varianteHumalis\()?StylesDessines\.\w+(?:, StylesDessines\.\w+\))? : (?:Dessin\.)?(?:varianteHumalis\()?StylesDessines\.\w+(?:, StylesDessines\.\w+\))?/);
  });
});
