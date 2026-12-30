/**
 * Numéro 15 : un « menu d'options : » posé sous un « bloc », un « texte », une « image » ou un « bouton »
 * s'ouvre au toucher prolongé comme au clic droit (et expose ses actions à TalkBack), sans être avalé
 * par le premier enfant d'un bloc.
 */
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { compiler } from '../src/compilateur.js';
import { compilerCompose, manqueCompose } from './aide-compose.js';

const CSS = `.carte { display:flex; flex-direction:column; gap:8px; padding:16px; border-radius:12px; background:#f8fafc; }
.vignette { width:80px; height:80px; border-radius:8px; }`;

const SOURCE = `utiliser style "./e.css"

page "menus" en pleine fenetre dessinee pour 1280 par 800 :
    variable dernier = ""
    bloc avec style "carte" :
        titre "Fiche élève"
        texte "Classe de 3e"
    menu d'options :
        option "Épingler" :
            changer dernier par "bloc"

    texte "Note rapide"
    menu d'options :
        option "Copier la note" :
            changer dernier par "texte"

    image "https://exemple.cd/photo.png" avec description "Photo" et style "vignette"
    menu d'options :
        option "Enregistrer l'image" :
            changer dernier par "image"

    bouton "Actions"
    quand l'utilisateur clique sur "Actions" :
        changer dernier par "clic"
    menu d'options :
        option "Dupliquer" :
            changer dernier par "bouton"
`;

function produire() {
  const { application, diagnostics } = compiler(SOURCE);
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  const { fichiers } = genererProjetAndroid(application!, {
    nom: 'EssaiMenusOptions',
    source: 'essai.humalis',
    fichiersStyle: new Map([['./e.css', CSS]]),
  } as never);
  const tout = new Map([...fichiers].map(([c, t]) => [c, String(t)]));
  const lire = (nom: string) => [...tout].find(([c]) => c.endsWith(`/${nom}.kt`))?.[1] ?? '';
  return { tout, lire };
}

describe('Android : menu contextuel sur bloc, texte, image et bouton (numéro 15)', () => {
  it('ouvre chaque menuOuvert au toucher prolongé et au clic droit, émet OptionsDessinees sur image et ne fait pas avaler le menu du bloc par son premier enfant', () => {
    const { lire } = produire();
    const page = lire('PageMenus');
    const dessin = lire('Dessin');

    // Les 4 variables menuOuvert sont déclarées, chacune est mise à true ET chacune a son OptionsDessinees
    const declarations = [...page.matchAll(/var (menuOuvert\w*) by remember \{ mutableStateOf\(false\) \}/g)].map((m) => m[1]!);
    expect(declarations).toHaveLength(4);
    for (const v of declarations) {
      expect(page, `${v} doit pouvoir passer à true`).toContain(`${v} = true`);
      expect(page, `${v} doit avoir son OptionsDessinees`).toContain(`OptionsDessinees(${v},`);
    }

    // Sur le bloc « carte », OptionsDessinees est émis après tous ses enfants (« Classe de 3e »), pas avalé par « Fiche élève »
    const posEnfant2 = page.indexOf('"Classe de 3e"');
    const posOptionsBloc = page.indexOf(`OptionsDessinees(${declarations[0]},`);
    expect(posEnfant2).toBeGreaterThan(0);
    expect(posOptionsBloc).toBeGreaterThan(posEnfant2);

    // Sur l'image, OptionsDessinees est bien émis
    expect(page).toContain(`OptionsDessinees(${declarations[2]},`);

    // Dessin.kt gère l'appui long, le clic droit (isSecondaryPressed) et customActions pour TalkBack
    expect(dessin).toContain('fun Modifier.menuOptionsDessin(');
    expect(dessin).toContain('isSecondaryPressed');
    expect(dessin).toContain('detectTapGestures');
    expect(dessin).toContain('CustomAccessibilityAction');
  });

  it.skipIf(manqueCompose() !== null)('le Kotlin produit se compile avec Compose', () => {
    expect(compilerCompose(produire().tout)).toEqual([]);
  }, 300_000);
});
