/**
 * Numéro 37 (partie Android) : « pour chaque … avec deplacement » ne force plus une Column verticale
 * qui casse une rangée flex ou une grille CSS, et permet de réordonner au clavier (Espace, flèches, Échap)
 * et à la souris aussi bien qu'à l'appui long tactile et avec TalkBack.
 */
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { compiler } from '../src/compilateur.js';
import { compilerCompose, manqueCompose } from './aide-compose.js';

const CSS = `.rangee { display:flex; flex-direction:row; gap:12px; padding:16px; }
.jeton { padding:10px 16px; border-radius:999px; background:#e2e8f0; color:#0f172a; }`;

const SOURCE_DESSINEE = `utiliser style "./e.css"

page "medias" en pleine fenetre dessinee pour 1280 par 800 :
    variable etapes = ["Brouillon", "Relecture", "Publié"]
    variable changements = 0
    bloc avec style "rangee" :
        pour chaque etape dans etapes avec deplacement :
            bloc avec style "jeton" :
                texte "{etape}"
    quand l'ordre de etapes change :
        changer changements par changements + 1
`;

const SOURCE_ORDINAIRE = `page "medias" :
    variable etapes = ["A", "B", "C"]
    ligne :
        pour chaque etape dans etapes avec deplacement :
            texte "{etape}"
`;

function produire(source: string, avecCss = true) {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  const { fichiers } = genererProjetAndroid(application!, {
    nom: 'EssaiDeplacement',
    source: 'essai.humalis',
    ...(avecCss ? { fichiersStyle: new Map([['./e.css', CSS]]) } : {}),
  } as never);
  const tout = new Map([...fichiers].map(([c, t]) => [c, String(t)]));
  const lire = (nom: string) => [...tout].find(([c]) => c.endsWith(`/${nom}.kt`))?.[1] ?? '';
  return { tout, lire };
}

describe('Android : liste déplaçable respectant la mise en page CSS, la souris et le clavier (numéro 37)', () => {
  it('ne force plus de Column verticale autour de la liste, transmet le modificateur aux boîtes CSS et gère le déplacement 2D, souris et clavier', () => {
    const { lire } = produire(SOURCE_DESSINEE, true);
    const page = lire('PageMedias');
    const mouvement = lire('Mouvement');
    const dessin = lire('Dessin');

    // En page dessinée, chaque élément reste un enfant direct de la BoiteDessinee flex/grid grâce à LocalDeplacementHumalis
    expect(page).toContain('dessinee = true');
    expect(mouvement).toContain('LocalDeplacementHumalis');
    expect(dessin).toContain('LocalDeplacementHumalis.current');

    // Plus aucune Column(Modifier.fillMaxWidth()...) forcée dans ListeDeplacableHumalis
    const corpsListe = mouvement.slice(mouvement.indexOf('fun ListeDeplacableHumalis'));
    expect(corpsListe).not.toContain('Column(');

    // Glisser 2D (translationX et translationY), souris (PointerType.Mouse), clavier (KEYCODE_SPACE, flèches, KEYCODE_ESCAPE) et TalkBack
    expect(corpsListe).toContain('translationX');
    expect(corpsListe).toContain('translationY');
    expect(corpsListe).toContain('PointerType.Mouse');
    expect(corpsListe).toContain('KEYCODE_SPACE');
    expect(corpsListe).toContain('KEYCODE_DPAD_LEFT');
    expect(corpsListe).toContain('KEYCODE_DPAD_RIGHT');
    expect(corpsListe).toContain('KEYCODE_DPAD_UP');
    expect(corpsListe).toContain('KEYCODE_DPAD_DOWN');
    expect(corpsListe).toContain('KEYCODE_ESCAPE');
    expect(corpsListe).toContain('detectDragGesturesAfterLongPress');
    expect(corpsListe).toContain('CustomAccessibilityAction("Monter")');
    expect(corpsListe).toContain('CustomAccessibilityAction("Descendre")');
  });

  it.skipIf(manqueCompose() !== null)('le Kotlin produit se compile avec Compose (page dessinée et page ordinaire)', () => {
    expect(compilerCompose(produire(SOURCE_DESSINEE, true).tout)).toEqual([]);
    expect(compilerCompose(produire(SOURCE_ORDINAIRE, false).tout)).toEqual([]);
  }, 300_000);
});
