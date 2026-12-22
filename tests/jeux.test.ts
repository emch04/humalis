import { describe, it, expect } from 'vitest';
import { programme, erreurs, avertissements } from './analyse/aide.js';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { verifierPourLeStatique } from '../src/cibles/statique/projet.js';
import { collision, JEUX_JS } from '../src/cibles/commun/jeux-web.js';
import { mediasLocaux } from '../src/ri/medias.js';
import type { SceneRI } from '../src/ri/jeux.js';

const tout = (source: string) => [...erreurs(source), ...avertissements(source)];

const BASE = [
  'type brique :',
  '>x : nombre',
  '>y : nombre',
  '>largeur : nombre',
  '>hauteur : nombre',
  'page "jeu" :',
  '>variable raquette = fiche avec x 350 et y 560 et largeur 100 et hauteur 12',
  '>variable balle = fiche avec x 400 et y 300 et rayon 8 et vx 240 et vy -240',
  '>variable briques = [brique avec x 40 et y 40 et largeur 70 et hauteur 20]',
  '>variable points = 0',
  '>variable en_jeu = vrai',
  '>titre "Jeu"',
];
const SCENE = [
  '>scene "terrain" de 800 par 600 avec description "Le terrain" et fond "#101820" :',
  '>>rectangle a raquette.x, raquette.y de raquette.largeur par raquette.hauteur avec couleur blanc',
  '>>cercle a balle.x, balle.y de rayon balle.rayon avec couleur "#ffd23f" et opacite 0,5',
  '>>ligne de 0, 300 a 800, 300 avec couleur gris',
  '>>pour chaque b dans briques :',
  '>>>rectangle a b.x, b.y de b.largeur par b.hauteur avec couleur rouge et rotation 10 degres',
  '>>si non en_jeu :',
  '>>>texte "Perdu !" a 330, 300 avec couleur blanc et taille grande',
  '>>image "heros.png" a 10, 10 de 32 par 32 avec case points sur 4 et rotation 45',
];
const BOUCLE = [
  '>a chaque image tant que en_jeu est vrai :',
  '>>si la touche "gauche" est enfoncee ou le bouton "gauche" de la manette est enfonce :',
  '>>>changer raquette.x par raquette.x - 400 * ecart',
  '>>changer raquette.x par raquette.x + 400 * axe horizontal de la manette 2 * ecart',
  '>>si l\'utilisateur touche "terrain" :',
  '>>>changer raquette.x par point.x',
  '>>si balle touche raquette :',
  '>>>jouer le son "rebond.wav" avec volume 0,5',
  '>>si balle ne touche pas raquette :',
  '>>>changer points par points',
  '>>variable cassees = briques qui touchent balle',
  '>>changer briques par briques qui ne touchent pas balle',
  '>>changer points par points + nombre de cassees',
  '>quand l\'utilisateur touche "terrain" :',
  '>>changer raquette.x par point.x',
  '>>jouer la musique "theme.mp3" en boucle',
  '>bouton "Silence"',
  '>quand l\'utilisateur clique sur "Silence" :',
  '>>arreter la musique',
];
const JEU = programme(...BASE, ...SCENE, ...BOUCLE);

describe('jeux — l’analyse : ce qui passe', () => {
  it('une scène, ses formes, a chaque image, les touches, la manette, le doigt, les collisions, les sons', () => {
    expect(tout(JEU)).toEqual([]);
  });

  it('une scène sans boucle sert au dessin libre', () => {
    expect(tout(programme('page "dessin" :', '>titre "Dessin"', '>scene "toile" de 400 par 300 avec description "Un soleil" :', '>>cercle a 200, 150 de rayon 60 avec couleur jaune'))).toEqual([]);
  });
});

describe('jeux — l’analyse : les erreurs', () => {
  const p = (...lignes: string[]) => programme(...BASE, ...lignes);

  it('la description d’une scène est obligatoire', () => {
    expect(erreurs(p('>scene "terrain" de 800 par 600 :', '>>cercle a 1, 1 de rayon 2'))[0]).toContain('une scène a sa description');
  });

  it('dans une scène, on ne place que des formes', () => {
    expect(erreurs(p('>scene "terrain" de 800 par 600 avec description "x" :', '>>bouton "Jouer"'))[0]).toContain('dans une scène, on dessine');
  });

  it('a chaque image demande une scène, au premier niveau, une seule fois, sans attente', () => {
    expect(erreurs(p('>a chaque image :', '>>changer points par 1'))[0]).toContain('la page a besoin d’une scène');
    const deux = erreurs(p(...SCENE, '>a chaque image :', '>>changer points par 1', '>a chaque image :', '>>changer points par 2'));
    expect(deux.some((e) => e.includes('la page a déjà son « a chaque image »'))).toBe(true);
    expect(erreurs(p(...SCENE, '>a chaque image :', '>>attendre 1 seconde')).some((e) => e.includes('ne peut pas attendre'))).toBe(true);
  });

  it('les touches, les scènes et les couleurs inconnues sont refusées avec la ligne', () => {
    expect(erreurs(p(...SCENE, '>a chaque image :', '>>si la touche "controle+k" est enfoncee :', '>>>changer points par 1'))[0]).toContain('n’est pas une touche qu’on tient');
    expect(erreurs(p(...SCENE, '>quand l\'utilisateur touche "plateau" :', '>>changer points par 1'))[0]).toContain('aucune scène ne s’appelle « plateau »');
    expect(erreurs(p('>scene "t" de 10 par 10 avec description "x" :', '>>cercle a 1, 1 de rayon 2 avec couleur "rouge vif"'))[0]).toContain('n’est pas une couleur');
  });

  it('une collision compare deux formes', () => {
    expect(erreurs(p(...SCENE, '>a chaque image :', '>>si points touche balle :', '>>>changer points par 1'))[0]).toContain('compare deux formes');
    expect(erreurs(p(...SCENE, '>a chaque image :', '>>si briques touche balle :', '>>>changer points par 1'))[0]).toContain('pour une liste, écrivez : briques qui touchent balle');
  });

  it('un son se joue dans un événement, avec un format connu et un volume de 0 à 1', () => {
    expect(erreurs(p(...SCENE, '>bouton "x"', '>quand l\'utilisateur clique sur "x" :', '>>jouer le son "rebond.txt"'))[0]).toContain('n’est pas un son');
    expect(erreurs(p(...SCENE, '>bouton "x"', '>quand l\'utilisateur clique sur "x" :', '>>jouer le son "r.wav" avec volume 2'))[0]).toContain('le volume va de 0');
    expect(erreurs(p('>jouer le son "r.wav"'))[0]).toContain('un son ne démarre jamais tout seul');
  });

  it('les touches se lisent dans un événement, a chaque image ou une scène, pas dans l’affichage', () => {
    expect(erreurs(p('>si la touche "gauche" est enfoncee :', '>>texte "gauche"'))[0]).toContain('se lit dans un événement');
  });

  it('une planche a des cases de 1 au total ; l’opacité va de 0 à 1', () => {
    expect(erreurs(p('>scene "t" de 10 par 10 avec description "x" :', '>>image "h.png" a 1, 1 de 2 par 2 avec case 5 sur 4'))[0]).toContain('la case 5 n’existe pas');
    expect(erreurs(p('>scene "t" de 10 par 10 avec description "x" :', '>>cercle a 1, 1 de rayon 2 avec opacite 3'))[0]).toContain('l’opacité va de 0');
  });
});

describe('jeux — la représentation et le moteur web', () => {
  const resultat = compiler(JEU);

  it('compile, avec la scène et ses formes dans la vue', () => {
    expect(resultat.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const scene = resultat.application!.ecrans[0]!.vue.find((n) => n.type === 'scene') as SceneRI;
    expect(scene.id).toBe('scene-terrain');
    expect(scene.corps.map((n) => n.type)).toEqual(['forme', 'forme', 'forme', 'repetition', 'condition', 'forme']);
  });

  it('a chaque image commence par « ecart », un toucher par « point »', () => {
    const g = resultat.application!.ecrans[0]!.gestionnaires;
    const image = g.find((x) => x.declencheur === 'image')!;
    expect(image.actions[0]).toMatchObject({ type: 'locale', nom: 'ecart', valeur: { type: 'nombre', valeur: 1 / 60 } });
    expect(image.tantQue).toBeDefined();
    const touche = g.find((x) => x.declencheur === 'toucheScene')!;
    expect(touche.cibles).toEqual(['scene-terrain']);
    expect(touche.actions[0]).toMatchObject({ type: 'locale', nom: 'point' });
  });

  it('les images des scènes et les sons sont recopiés avec les autres médias', () => {
    const chemins = mediasLocaux(resultat.application!).map((m) => `${m.genre}:${m.chemin}`);
    expect(chemins).toEqual(expect.arrayContaining(['image:heros.png', 'audio:rebond.wav', 'audio:theme.mp3']));
  });

  it('le moteur écrit un canvas, la boucle, les sons et le module des jeux', () => {
    const fichiers = genererProjetMoteur(resultat.application!, { nom: 'jeu', source: 'jeu.humalis' });
    const couche = [...fichiers].find(([n]) => n.startsWith('src/couches/') && n.endsWith('.js'))![1];
    expect(couche).toContain("from '../humalis/jeux.js'");
    expect(couche).toContain('boucleDeJeu({ pas: aChaqueImage, actif: () => enJeu.v });');
    expect(couche).toContain('jouerSon("/audio/rebond.wav", 0.5);');
    expect(couche).toContain('jouerMusique("/audio/theme.mp3", true, undefined);');
    expect(couche).toContain('jeuAxe("horizontal", 2)');
    expect(couche).toContain('jeuCollisions(briques.v, balle.v, true)');
    expect(couche).toContain('s: "/images/heros.png"');
    expect(couche).toContain('a: 45 * 0.017453292519943295');
    const html = [...fichiers].find(([n]) => n === 'index.html' || n.endsWith('/index.html'))![1];
    expect(html).toContain('<canvas class="humalis-scene" id="scene-terrain" role="img" aria-label="Le terrain"');
    expect(fichiers.get('src/humalis/jeux.js')).toBe(JEUX_JS);
    expect(fichiers.get('src/humalis/styles.css')).toContain('.humalis-scene');
  });

  it('le site statique refuse un jeu avec une phrase claire', () => {
    expect(verifierPourLeStatique(resultat.application!).map((d) => d.message).join('\n')).toContain('est un jeu');
  });
});

describe('jeux — la collision', () => {
  const r = (x: number, y: number, largeur: number, hauteur: number) => ({ x, y, largeur, hauteur });
  const c = (x: number, y: number, rayon: number) => ({ x, y, rayon });
  const cas: [object, object, boolean][] = [
    [r(0, 0, 10, 10), r(10, 10, 5, 5), true], // bords qui se touchent
    [r(0, 0, 10, 10), r(10.1, 0, 5, 5), false],
    [c(0, 0, 5), c(10, 0, 5), true],
    [c(0, 0, 5), c(10.1, 0, 5), false],
    [c(15, 5, 5), r(0, 0, 10, 10), true],
    [c(15.1, 5, 5), r(0, 0, 10, 10), false],
    [c(13, 13, 4), r(0, 0, 10, 10), false], // le coin : la distance au coin compte
    [r(0, 0, 10, 10), c(12, 12, 3), true],
  ];
  it('rectangles, cercles, et un cercle contre un rectangle, bords compris', () => {
    for (const [a, b, attendu] of cas) expect(collision(a, b)).toBe(attendu);
  });

  it('le module de la page donne les mêmes réponses', async () => {
    const source = JEUX_JS.replace(/^import .*$/gm, '').replace(/^export /gm, '');
    const jeuCollision = new Function('signal', 'effet', 'nettoyer', 'sansSuivi', 'signalerErreur', 'imageDuSite', `${source}; return jeuCollision;`)(() => ({ v: 0 }), () => {}, () => {}, (f: () => unknown) => f(), () => {}, (x: unknown) => x);
    for (const [a, b, attendu] of cas) expect(jeuCollision(a, b)).toBe(attendu);
  });
});

describe('jeux — les applications natives', () => {
  const app = compiler(JEU).application!;
  const tout = (f: Map<string, string>) => [...f.values()].join('\n');

  it('Apple : SceneHumalis, la boucle, les touches, la manette, les collisions et les sons', async () => {
    const { genererProjetApple } = await import('../src/cibles/apple/projet.js');
    const { fichiers, diagnostics } = genererProjetApple(app, { nom: 'jeu', source: 'jeu.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const code = tout(fichiers);
    expect([...fichiers.keys()].some((n) => n.endsWith('Humalis/Jeux.swift'))).toBe(true);
    expect(code).toContain('SceneHumalis(id: "scene-terrain", largeur: 800, hauteur: 600');
    expect(code).toContain('await boucleDeJeu(actif: { enJeu && placeHumalis?.couverte != true }) { aChaqueImage() }');
    expect(code).toContain('JeuHumalis.axe("horizontal", 2)');
    expect(code).toContain('JeuHumalis.jouerSon(.locale("rebond.wav"), volume: 0.5)');
    expect(code).toContain('JeuHumalis.jouerMusique(.locale("theme.mp3"), boucle: true)');
    expect(code).toMatch(/BoiteJeu\(x: balle\.x, y: balle\.y, rayon: balle\.rayon\)/);
  });

  it('Android : SceneHumalis, la boucle relancée par sa condition, les sons', async () => {
    const { genererProjetAndroid } = await import('../src/cibles/android/projet.js');
    const { fichiers, diagnostics } = genererProjetAndroid(app, { nom: 'jeu', source: 'jeu.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const code = tout(fichiers);
    expect([...fichiers.keys()].some((n) => n.endsWith('/Jeux.kt'))).toBe(true);
    expect(code).toMatch(/LaunchedEffect\(vrai\(enJeu\)\) \{ if \(vrai\(enJeu\)\) boucleDeJeu\(\{ vrai\(enJeu\) \}\) \{ aChaqueImage\(\) \} \}/);
    expect(code).toContain('JeuHumalis.collisions(briques, balle, true)');
    expect(code).toContain('JeuHumalis.jouerSon("rebond.wav", nombre(0.5))');
  });

  it('Windows : JeuHumalis.Scene, la boucle arrêtée avec la page, XInput', async () => {
    const { genererProjetWindows } = await import('../src/cibles/windows/projet.js');
    const { fichiers, diagnostics } = genererProjetWindows(app, { nom: 'jeu', source: 'jeu.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const code = tout(fichiers);
    expect(fichiers.get('Humalis/Jeux.cs')).toContain('XInputGetState');
    expect(code).toContain('JeuHumalis.Scene("scene-terrain", 800, 600');
    expect(code).toMatch(/var hBoucle\d* = JeuHumalis\.Boucle\(AChaqueImage, \(\) => V\.B\(enJeu\.Lire\(\)\)\);/);
    expect(code).toContain('JeuHumalis.JouerMusique("theme.mp3", true);');
  });
});
