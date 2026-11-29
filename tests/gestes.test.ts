import { describe, expect, it } from 'vitest';
import { analyser } from '../src/lexer/lexer.js';
import { analyserSyntaxe } from '../src/parser/parser.js';
import { compiler } from '../src/compilateur.js';
import { genererProjetWeb } from '../src/cibles/web/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { gestesJs } from '../src/cibles/commun/gestes-web.js';
import { erreurs, programme } from './analyse/aide.js';

/**
 * « glisse vers la gauche sur "livre" » et « image … et zoom » : tourner la page au doigt, zoomer sur une planche.
 * Plan 2026-11-28-glisser-et-zoom.
 */
const LECTEUR = programme(
  'page "lecteur" :',
  '>variable numero = 1',
  '>titre "Lecteur"',
  '>ligne avec style "planches" et nom "livre" :',
  '>>image "https://exemple.test/pages/{numero}" avec description "Page {numero}" et zoom',
  '>texte "Page {numero}"',
  '>quand l\'utilisateur glisse vers la gauche sur "livre" :',
  '>>changer numero par numero + 1',
  '>quand l\'utilisateur glisse vers la droite sur "livre" :',
  '>>changer numero par numero - 1',
);
const tout = (f: Map<string, string>) => [...f.values()].join('\n');
const application = () => {
  const { application, diagnostics } = compiler(LECTEUR);
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return application!;
};

describe('le parser et l’analyse', () => {
  it('lit le sens, le bloc et le zoom', () => {
    const corps = analyserSyntaxe(analyser(LECTEUR)).pages[0].corps as any[];
    expect(corps.filter((i) => i.type === 'Evenement').map((i) => [i.genre, i.sens, i.cible])).toEqual([['glisse', 'gauche', 'livre'], ['glisse', 'droite', 'livre']]);
    expect(corps[2].corps[0].styles).toContainEqual({ propriete: 'zoom', valeur: 'oui' });
  });
  it('accepte le lecteur', () => {
    expect(erreurs(LECTEUR)).toEqual([]);
  });
  it('« zoom 15 » reste le niveau d’une carte', () => {
    expect(erreurs(programme('page "a" :', '>titre "Carte"', '>carte "Le Fleuve" avec latitude -4,3 et longitude 15,3 et zoom 15'))).toEqual([]);
  });
  it('dit quand le bloc n’existe pas, quand un sens est en double, et quels sens existent', () => {
    expect(erreurs(LECTEUR.replace('sur "livre" :\n        changer numero par numero + 1', 'sur "liv" :\n        changer numero par numero + 1')).join('\n')).toMatch(/aucun bloc nommé « liv »/);
    expect(erreurs(LECTEUR.replace('glisse vers la droite', 'glisse vers la gauche')).join('\n')).toMatch(/a déjà son « glisse vers la gauche »/);
    expect(compiler(LECTEUR.replace('vers la droite', 'vers la diagonale')).diagnostics[0].message).toMatch(/gauche, droite, haut ou bas/);
  });
});

describe('chaque cible', () => {
  it('le web (React) : le composant Glisser autour du bloc, le zoom sur l’image', () => {
    const fichiers = genererProjetWeb(application(), { nom: 'e', adresse: 'https://x.cd', source: 'e.humalis' });
    const code = tout(fichiers);
    expect(code).toMatch(/<Glisser gauche=\{quandGlisseGaucheLivre\} droite=\{quandGlisseDroiteLivre\}>/);
    expect(code).toContain('ref={(img) => { zoomHumalis(img); }}');
    expect(code).toContain("import { Glisser, zoomHumalis } from '../humalis/gestes';");
    expect([...fichiers.keys()].some((k) => k.endsWith('humalis/gestes.tsx'))).toBe(true);
  });
  it('le moteur : les gestes branchés sur le bloc et l’image dessinés', () => {
    const code = tout(genererProjetMoteur(application(), { nom: 'e', source: 'e.humalis' }));
    expect(code).toMatch(/glisserHumalis\(@?[^)]*\{ gauche: quandGlisseGaucheLivre, droite: quandGlisseDroiteLivre \}/);
    expect(code).toMatch(/zoomHumalis\(/);
    expect(code).toContain('function glisserHumalis(element, sens)');
  });
  it('le statique : le bloc créé passe par glisserHumalis, l’image par zoomHumalis', () => {
    const code = tout(genererProjetStatique(application(), { nom: 'e', source: 'e.humalis' }));
    expect(code).toMatch(/glisserHumalis\(creer\('div'/);
    expect(code).toContain("zoomHumalis(creer('img'");
    expect(code).toContain('function zoomHumalis(image)');
  });
  it('Apple : gesteHumalis et zoomHumalis, et leur fichier', () => {
    const { fichiers } = genererProjetApple(application(), { nom: 'e', source: 'e.humalis' });
    const code = tout(fichiers);
    expect(code).toMatch(/\.gesteHumalis\(gauche: \{ quandGlisseGauche\w*\(\) \}, droite: \{ quandGlisseDroite\w*\(\) \}\)/);
    expect(code).toMatch(/\.zoomHumalis\(/);
    expect([...fichiers.keys()].some((k) => k.endsWith('Humalis/Gestes.swift'))).toBe(true);
    expect(code).toContain('MagnifyGesture()');
    // Le déplacement d'une image agrandie ne prend le doigt que si elle l'est : sinon, une colonne d'images défile.
    expect(code).toMatch(/\.onEnded \{ _ in prise = decalage \}, including: echelle > 1 \? \.all : \.subviews\)/);
  });
  it('Android : gesteHumalis et zoomHumalis, et leur fichier', () => {
    const { fichiers } = genererProjetAndroid(application(), { nom: 'e', source: 'e.humalis', identifiant: 'cd.e' } as never);
    const code = tout(fichiers);
    expect(code).toMatch(/\.gesteHumalis\(gauche = \{ quandGlisseGauche\w*\(\) \}, droite = \{ quandGlisseDroite\w*\(\) \}\)/);
    expect(code).toMatch(/\.zoomHumalis\(/);
    expect([...fichiers.keys()].some((k) => k.endsWith('/Gestes.kt'))).toBe(true);
  });
  it('Windows : UI.Glisser et UI.Zoom', () => {
    const { fichiers } = genererProjetWindows(application(), { nom: 'e', source: 'e.humalis' } as never);
    const code = tout(fichiers);
    expect(code).toMatch(/UI\.Glisser\(.*QuandOnGlisseGauche\w*, QuandOnGlisseDroite\w*, null, null\)/s);
    expect(code).toContain('UI.Zoom(UI.Image(');
    expect(code).toContain('public static FrameworkElement Glisser(');
  });
});

describe('le geste sur le web, joué', () => {
  /** Un élément de page réduit à ce que les gestes emploient. */
  function element() {
    const ecouteurs = new Map<string, ((e: unknown) => void)[]>();
    return {
      style: {} as Record<string, string>,
      addEventListener: (nom: string, f: (e: unknown) => void) => ecouteurs.set(nom, [...(ecouteurs.get(nom) ?? []), f]),
      removeEventListener: () => undefined,
      declencher: (nom: string, e: Record<string, unknown>) => (ecouteurs.get(nom) ?? []).forEach((f) => f({ isPrimary: true, stopPropagation() {}, preventDefault() {}, ...e })),
    };
  }
  const charger = () => {
    const appels: string[] = [];
    const glisserHumalis = new Function('document', 'setTimeout', 'appels', `${gestesJs((f) => `appels.push(${f}())`)}; return glisserHumalis;`)({ querySelector: () => null }, () => 0, appels);
    return { glisserHumalis, appels };
  };

  it('vers la gauche, vers la droite ; un petit geste ou un geste vertical ne tourne rien', () => {
    const { glisserHumalis, appels } = charger();
    const bloc = element();
    glisserHumalis(bloc, { gauche: () => 'suivante', droite: () => 'precedente' });
    expect(bloc.style.touchAction).toBe('pan-y');
    const geste = (dx: number, dy: number) => {
      bloc.declencher('pointerdown', { clientX: 200, clientY: 200 });
      bloc.declencher('pointerup', { clientX: 200 + dx, clientY: 200 + dy });
    };
    geste(-120, 10);
    geste(90, -20);
    geste(-30, 0);
    geste(10, -200);
    expect(appels).toEqual(['suivante', 'precedente']);
  });
  it('un nouveau dessin met à jour les gestes sans brancher deux fois', () => {
    const { glisserHumalis, appels } = charger();
    const bloc = element();
    glisserHumalis(bloc, { gauche: () => 'avant' });
    glisserHumalis(bloc, { gauche: () => 'apres' });
    bloc.declencher('pointerdown', { clientX: 300, clientY: 0 });
    bloc.declencher('pointerup', { clientX: 100, clientY: 0 });
    expect(appels).toEqual(['apres']);
  });
});
