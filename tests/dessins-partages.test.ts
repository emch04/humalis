import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { etatsNumerotes, partagerLesDessins } from '../src/cibles/commun/dessins-partages.js';

// Un menu qui garde des données, sur chaque page d'une application dessinée : quarante pages en donnaient quarante copies. Dans une
// vraie application, 42 Mo de code Windows, dont 28 de copies.

const MENU = `composant "Profil" :
    parametre nom
    variable vu = 0
    colonne avec style "profil" :
        texte "{nom} {vu}"
        bouton "Voir"
    quand l'utilisateur clique sur "Voir" :
        changer vu par vu + 1

composant "Menu" :
    variable ouvert = 0
    ligne avec style "menu" :
        lien "Un" vers "un"
        texte "{ouvert}"
        Profil avec nom "Ada"
`;
const page = (nom: string, ...l: string[]) => `\npage "${nom}" dessinee pour 390 par 844 :\n${l.map((x) => `    ${x}\n`).join('')}`;
const PROGRAMME = MENU + page('accueil', 'titre "Accueil"', 'Menu') + page('un', 'titre "Un"', 'Menu') + page('deux', 'titre "Deux"', 'Menu') + page('trois', 'titre "Trois"', 'colonne avec style "large" :', '    Menu');
const CSS = '.menu{display:flex;gap:8px}.menu a{color:#333333}.menu a:hover{color:#cc0000}.profil{padding:4px}.profil:hover{padding:6px}.large .menu{gap:2px}.large .profil{padding:20px}';

describe.each([
  { nom: 'Android', generer: genererProjetAndroid, ext: 'kt' },
  { nom: 'Windows', generer: genererProjetWindows, ext: 'cs' },
])('$nom : les vues identiques d’un composant dessiné n’en font qu’une', ({ generer, ext }) => {
  const r = compiler(PROGRAMME);
  const vues = () => {
    const { fichiers } = generer({ ...r.application!, css: [...r.application!.css, CSS] }, { nom: 'essai', source: 'app.humalis' } as never);
    return new Map([...fichiers].filter(([c]) => c.endsWith(`.${ext}`)).map(([c, t]) => [c.split('/').pop()!.replace(`.${ext}`, ''), String(t)] as const));
  };
  it('le menu des trois pages est le même ; celui qu’un style de sa page change garde le sien', () => {
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const f = vues();
    const menus = [...f.keys()].filter((n) => /^ComposantMenuDessine\d+$/.test(n));
    expect(menus).toHaveLength(2);
    expect([...f.keys()].filter((n) => /^ComposantProfilDessine\d+$/.test(n))).toHaveLength(2);
    const nommes = (page: string) => /ComposantMenuDessine\d+/.exec(f.get(page)!)![0];
    expect(new Set(['PageAccueil', 'PageUn', 'PageDeux'].map(nommes)).size).toBe(1);
    expect(nommes('PageTrois')).not.toBe(nommes('PageUn'));
  });
  it('chaque vue nommée existe', () => {
    const f = vues();
    for (const code of f.values()) for (const [nom] of code.matchAll(/\bComposant\w*Dessine\d+/g)) expect(f.has(nom), nom).toBe(true);
  });
});

describe('réunir les vues', () => {
  const reunir = (vues: Record<string, string>, autres: Record<string, string> = {}) => {
    const fichiers = new Map<string, string | Uint8Array>([...Object.entries(vues).map(([n, t]) => [`${n}.cs`, t] as const), ...Object.entries(autres)]);
    partagerLesDessins(fichiers, new Map(Object.keys(vues).map((n) => [n, `${n}.cs`])));
    return Object.fromEntries(fichiers);
  };
  it('de l’intérieur vers l’extérieur, sans confondre 1 et 12', () => {
    expect(reunir({
      ComposantADessine1: 'class ComposantADessine1 { new ComposantBDessine12() }', ComposantADessine2: 'class ComposantADessine2 { new ComposantBDessine13() }',
      ComposantBDessine12: 'class ComposantBDessine12 { }', ComposantBDessine13: 'class ComposantBDessine13 { }',
    }, { 'Page.cs': 'new ComposantADessine2(); new ComposantADessine1Corps(); texte "ComposantADessine21"' })).toEqual({
      'ComposantADessine1.cs': 'class ComposantADessine1 { new ComposantBDessine12() }', 'ComposantBDessine12.cs': 'class ComposantBDessine12 { }',
      'Page.cs': 'new ComposantADessine1(); new ComposantADessine1Corps(); texte "ComposantADessine21"',
    });
  });
  it('deux composants différents au même contenu restent deux ; une vue différente aussi', () => {
    const v = { ComposantADessine1: 'class ComposantADessine1 { }', ComposantBDessine2: 'class ComposantBDessine2 { }', ComposantADessine3: 'class ComposantADessine3 { 1 }' };
    expect(Object.keys(reunir(v))).toHaveLength(3);
  });
  it('les états de survol se numérotent dans la vue, sans toucher un état reçu', () => {
    expect(etatsNumerotes('Pour { etat1 -> Texte(etat1, Partage.etat1) }')).toBe('Pour { etat_1 -> Texte(etat_1, Partage.etat1) }');
    expect(etatsNumerotes('AvecEtat(etat712 => (etat712.survol, etat9.survol, AvecLargeur(largeur80 => largeur80)))')).toBe('AvecEtat(etat_1 => (etat_1.survol, etat9.survol, AvecLargeur(largeur_2 => largeur_2)))');
  });
});
