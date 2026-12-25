import { describe, it, expect } from 'vitest';
import { analyser } from '../src/lexer/lexer.js';
import { analyserSyntaxe } from '../src/parser/parser.js';
import { compiler } from '../src/compilateur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';

/** Un onglet propre à certaines plateformes, et la barre d'onglets cachée sur les pages ouvertes par-dessus. */
const source = (entete = "onglets de l'application avec barre seulement sur les onglets :") => [
  entete,
  '    onglet "Accueil" vers "accueil" avec icone "maison"',
  '    onglet "Explorer" vers "explorer" avec icone "etoile" sur ios',
  '    onglet "Rayons" vers "rayons" avec icone "grille" sur site et macos et android',
  '',
  'page "accueil" :',
  '    titre "Accueil"',
  '    lien "Profil" vers "profil"',
  '',
  'page "explorer" :',
  '    titre "Explorer"',
  '',
  'page "rayons" :',
  '    titre "Rayons"',
  '',
  'page "profil" :',
  '    titre "Profil"',
  '',
].join('\n');

const options = { nom: 'essai', source: 'essai.humalis' };
const compile = (s: string) => {
  const r = compiler(s);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return r.application!;
};

describe('onglets par plateforme', () => {
  it('l’analyse lit « sur … » à la fin d’un onglet, et l’en-tête', () => {
    const lu = analyserSyntaxe(analyser(source()));
    expect(lu.ongletsApplication?.map((o) => o.plateformes)).toEqual([undefined, ['ios'], ['site', 'macos', 'android']]);
    expect(lu.barreSurOngletsSeulement).toBe(true);
    expect(analyserSyntaxe(analyser(source("onglets de l'application :"))).barreSurOngletsSeulement).toBeUndefined();
  });

  it('une plateforme inconnue est refusée, avec la liste', () => {
    expect(() => analyserSyntaxe(analyser(source().replace('sur ios', 'sur telephone')))).toThrow(/n’est pas une plateforme/);
  });

  it('Apple : l’onglet « sur ios » est dans la barre ; l’autre n’y est pas, ni dans les racines', () => {
    const app = genererProjetApple(compile(source()), options).fichiers.get('Essai/EssaiApp.swift')!;
    expect(app).toContain('Label("Explorer"');
    expect(app).not.toContain('Label("Rayons"');
    const routes = genererProjetApple(compile(source()), options).fichiers.get('Essai/Humalis/Routes.swift')!;
    expect(routes).toMatch(/racinesDesOnglets: \[Route\] = \[\.accueil, \.explorer\]/);
  });

  it('Apple : une page ouverte par-dessus cache la barre d’onglets, seulement avec l’en-tête', () => {
    const avec = genererProjetApple(compile(source()), options).fichiers.get('Essai/EssaiApp.swift')!;
    expect(avec).toContain('.toolbar(.hidden, for: .tabBar)');
    const sans = genererProjetApple(compile(source("onglets de l'application :")), options).fichiers.get('Essai/EssaiApp.swift')!;
    expect(sans).not.toContain('.toolbar(.hidden, for: .tabBar)');
  });

  it('Apple : dans la barre d’onglets de l’iPhone, une page du menu du Mac ouverte par-dessus garde son bouton retour', () => {
    // « Rayons » est une entrée du menu (barre latérale du Mac) ; sur iPhone, sans barre latérale,
    // elle s'ouvre par-dessus un onglet et doit pouvoir se refermer.
    const app = genererProjetApple(compile(source()), options).fichiers.get('Essai/EssaiApp.swift')!;
    expect(app).toContain('entreesDuMenu');
    const onglets = app.slice(app.indexOf('private var ongletsCompacts'));
    const destinations = onglets.slice(0, onglets.indexOf('.onAppear'));
    expect(destinations).toContain('navigationBarBackButtonHidden(routeur.apresConnexion != nil || route.sansRetour)');
    expect(destinations).not.toContain('entreesDuMenu.contains');
  });

  it('le menu (site, barre latérale du Mac) garde l’onglet de ses plateformes', () => {
    const lu = JSON.stringify(analyserSyntaxe(analyser(source())).entete);
    expect(lu).toContain('"plateforme":"ios"');
    expect(lu).toContain('"plateforme":"site+macos+android"');
  });

  it('Android : l’onglet « sur ios » n’est pas dans la barre, et la barre ne se pose que sur les onglets', () => {
    const tout = [...genererProjetAndroid(compile(source()), options).fichiers.values()].join('\n');
    expect(tout).toContain('Text("Rayons")');
    expect(tout).not.toContain('Text("Explorer")');
    expect(tout).toMatch(/if \(actuelle in listOf<String\?>\("accueil", "rayons"\)\)/);
  });

  it('Android : le retour, à la racine d’un onglet, ramène à l’onglet d’avant', () => {
    const activite = genererProjetAndroid(compile(source()), options).fichiers.get('app/src/main/java/local/humalis/essai/MainActivity.kt') ?? [...genererProjetAndroid(compile(source()), options).fichiers].find(([c]) => c.endsWith('MainActivity.kt'))![1] as string;
    const appel = activite.indexOf('RetourEntreOngletsHumalis(nav, listOf("accueil", "rayons"), actuelle)');
    expect(appel).toBeGreaterThan(0);
    // Avant la pile des pages : une page ouverte par-dessus un onglet garde son propre retour.
    expect(appel).toBeLessThan(activite.indexOf('NavHost(nav'));
    expect(activite).toContain('nav.previousBackStackEntry == null');
  });
});
