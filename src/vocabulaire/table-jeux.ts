/**
 * Les mots des jeux (plan 2026-12-01-jeux-et-gpu, phrases validées le 1er décembre) : la scène et ses
 * formes, « a chaque image », les touches tenues, la manette, le doigt, les collisions et les sons.
 *
 * Aucun n'est réservé ni un mot-clé du lexer (contextes « miseEnPage », « tournure », « option »,
 * « interaction ») : le parser les reconnaît à leur place (src/parser/jeux.ts). Ailleurs, ce sont des
 * noms libres (« variable scene = 1 » garde son sens).
 */
import type { Cible, EntreeVocabulaire, Traduction } from './types.js';

const t = (produit: string): Traduction => ({ produit });

/** Le web et le bureau (moteur Humalis) ; le site statique refuse les jeux ; pas de serveur. */
function jeu(web: string): Readonly<Record<Cible, Traduction | null>> {
  return { web: t(web), desktop: { produit: web, note: 'comme la cible web : Electron affiche la page du moteur' }, serveur: null, statique: null };
}

/** Une page qui a une scène ; `formes` et `apres` sont déjà indentés. */
const SCENE = (formes: string, apres = '', avant = '') =>
  `page "jeu" :\n    variable x = 100\n    variable balle = fiche avec x 100 et y 100 et rayon 8\n    variable mur = fiche avec x 0 et y 0 et largeur 800 et hauteur 10\n${avant}    titre "Jeu"\n    scene "terrain" de 800 par 600 avec description "Le terrain" :\n${formes}${apres}`;
const CERCLE = '        cercle a balle.x, balle.y de rayon balle.rayon\n';
const IMAGE = (lignes: string) => SCENE(CERCLE, `    a chaque image :\n${lignes}`);

function mot(entree: Omit<EntreeVocabulaire, 'variantes' | 'statut' | 'etape' | 'couvre'> & { variantes?: readonly string[] }): EntreeVocabulaire {
  return { variantes: [], statut: 'supporte', etape: 9, couvre: [], ...entree };
}

export const ENTREES_JEUX: EntreeVocabulaire[] = [
  mot({
    mot: 'scene', accentue: 'scène', categorie: 'element', concept: 'jeu.scene', contextes: ['miseEnPage'],
    cibles: jeu('<canvas class="humalis-scene"> redessiné par humalis/jeux.js'),
    description: '« scene "terrain" de 800 par 600 avec description "…" : » : une zone où l’on dessine, avec ses propres coordonnées ; elle garde ses proportions et suit la largeur de la page.',
    exemple: SCENE(CERCLE),
  }),
  mot({
    mot: 'rectangle', categorie: 'element', concept: 'jeu.rectangle', contextes: ['miseEnPage'],
    cibles: jeu('fillRect'),
    description: 'Dans une scène, « rectangle a x, y de 40 par 10 » : x et y sont le coin en haut à gauche.',
    exemple: SCENE('        rectangle a mur.x, mur.y de mur.largeur par mur.hauteur avec couleur gris\n'),
  }),
  mot({
    mot: 'cercle', categorie: 'element', concept: 'jeu.cercle', contextes: ['miseEnPage'],
    cibles: jeu('arc'),
    description: 'Dans une scène, « cercle a x, y de rayon 8 » : x et y sont le centre.',
    exemple: SCENE(CERCLE),
  }),
  mot({
    mot: 'rayon', categorie: 'option', concept: 'jeu.rayon', contextes: ['tournure'],
    cibles: jeu('arc(x, y, rayon)'),
    description: '« cercle a x, y de rayon 8 » : le rayon d’un cercle.',
    exemple: SCENE('        cercle a 400, 300 de rayon 60 avec couleur jaune\n'),
  }),
  mot({
    mot: 'opacite', accentue: 'opacité', categorie: 'option', concept: 'jeu.opacite', contextes: ['option'],
    cibles: jeu('globalAlpha'),
    description: '« avec opacite 0,5 » sur une forme : de 0 (invisible) à 1 (pleine).',
    exemple: SCENE('        cercle a 400, 300 de rayon 60 avec opacite 0,5\n'),
  }),
  mot({
    mot: 'rotation', categorie: 'option', concept: 'jeu.rotation', contextes: ['option'],
    cibles: jeu('rotate, autour du milieu de la forme'),
    description: '« avec rotation 30 degres » sur une forme : un angle, ou un nombre lu en degrés.',
    exemple: SCENE('        rectangle a 100, 100 de 80 par 20 avec rotation 30 degres\n'),
  }),
  mot({
    mot: 'case', categorie: 'option', concept: 'jeu.case', contextes: ['option'],
    cibles: jeu('drawImage d’une case de la planche'),
    description: '« image "heros.png" a x, y de 32 par 32 avec case etape sur 4 » : la case montrée d’une planche de 4 images côte à côte ; après la dernière, on reprend au début.',
    exemple: SCENE('        image "https://exemple.fr/heros.png" a 10, 10 de 32 par 32 avec case 2 sur 4\n'),
  }),
  mot({
    mot: 'chaque image', categorie: 'evenement', concept: 'jeu.chaqueImage', contextes: ['interaction'],
    cibles: jeu('boucleDeJeu : requestAnimationFrame, 60 pas par seconde'),
    description: '« a chaque image : » : 60 fois par seconde exactement, sur chaque appareil ; « ecart » vaut le temps d’une image (1/60 de seconde). « a chaque image tant que en_jeu est vrai : » s’arrête avec la condition.',
    exemple: IMAGE('        changer balle.x par balle.x + 120 * ecart\n'),
  }),
  mot({
    mot: 'ecart', accentue: 'écart', categorie: 'valeur', concept: 'jeu.ecart', contextes: ['tournure'],
    cibles: jeu('const ecart = 1 / 60'),
    description: 'Dans « a chaque image », le temps d’une image en secondes (1/60) : « x + 300 * ecart » avance de 300 par seconde.',
    exemple: IMAGE('        changer x par x + 300 * ecart\n'),
  }),
  mot({
    mot: 'enfoncee', accentue: 'enfoncée', variantes: ['enfonce', 'enfonces', 'enfoncees'], categorie: 'comparaison', concept: 'jeu.enfonce', contextes: ['tournure'],
    cibles: jeu('jeuTouche / jeuBouton (keydown, Gamepad)'),
    description: '« si la touche "gauche" est enfoncee : », « si le bouton "a" de la manette est enfonce : » : vrai tant que la touche ou le bouton est tenu.',
    exemple: IMAGE('        si la touche "gauche" est enfoncee :\n            changer x par x - 300 * ecart\n'),
  }),
  mot({
    mot: 'manette', categorie: 'appareil', concept: 'jeu.manette', contextes: ['tournure'],
    cibles: jeu('navigator.getGamepads()'),
    description: '« le bouton "a" de la manette 2 est enfonce », « axe horizontal de la manette » : les manettes, numérotées de 1 à 4. Boutons : a, b, x, y, haut, bas, gauche, droite, epaule gauche, epaule droite, gachette gauche, gachette droite, menu.',
    exemple: IMAGE('        si le bouton "a" de la manette est enfonce :\n            changer x par 0\n'),
  }),
  mot({
    mot: 'axe', categorie: 'valeur', concept: 'jeu.axe', contextes: ['tournure'],
    cibles: jeu('jeuAxe (le levier gauche, puis la croix)'),
    description: '« axe horizontal de la manette », « axe vertical de la manette 2 » : de -1 à 1 (le levier gauche, sinon la croix) ; vers le bas, l’axe vertical est positif, comme y.',
    exemple: IMAGE('        changer x par x + 300 * axe horizontal de la manette * ecart\n'),
  }),
  mot({
    mot: 'horizontal', categorie: 'valeur', concept: 'jeu.axeHorizontal', contextes: ['tournure'],
    cibles: jeu('axes[0]'),
    description: '« axe horizontal de la manette » : de -1 (à gauche) à 1 (à droite).',
    exemple: IMAGE('        changer x par x + 300 * axe horizontal de la manette * ecart\n'),
  }),
  mot({
    mot: 'vertical', categorie: 'valeur', concept: 'jeu.axeVertical', contextes: ['tournure'],
    cibles: jeu('axes[1]'),
    description: '« axe vertical de la manette » : de -1 (en haut) à 1 (en bas).',
    exemple: IMAGE('        changer balle.y par balle.y + 300 * axe vertical de la manette * ecart\n'),
  }),
  mot({
    mot: 'touche', variantes: ['touches'], categorie: 'evenement', concept: 'jeu.touche', contextes: ['interaction'],
    cibles: jeu('pointerdown sur la scène ; la collision de deux formes'),
    description: '« quand l’utilisateur touche "terrain" : » (un doigt ou la souris se pose sur la scène ; « point.x », « point.y » donnent la place), « si l’utilisateur touche "terrain" : » (tant qu’il touche), « si balle touche mur : » (deux formes se touchent, bords compris).',
    exemple: SCENE(CERCLE, '    quand l\'utilisateur touche "terrain" :\n        changer balle.x par point.x\n'),
  }),
  mot({
    mot: 'touchent', categorie: 'comparaison', concept: 'jeu.touchent', contextes: ['tournure'],
    cibles: jeu('jeuCollisions : filter'),
    description: '« briques qui touchent balle », « briques qui ne touchent pas balle » : les éléments d’une liste qui touchent une forme (ou non).',
    exemple: SCENE(CERCLE, '    a chaque image :\n        changer briques par briques qui ne touchent pas balle\n', '    variable briques = [fiche avec x 0 et y 0 et largeur 10 et hauteur 10]\n'),
  }),
  mot({
    mot: 'qui', categorie: 'comparaison', concept: 'jeu.qui', contextes: ['tournure'],
    cibles: jeu('jeuCollisions'),
    description: 'Dans « briques qui touchent balle » : choisit les éléments d’une liste.',
    exemple: SCENE(CERCLE, '    a chaque image :\n        variable cassees = briques qui touchent balle\n', '    variable briques = [fiche avec x 0 et y 0 et largeur 10 et hauteur 10]\n'),
  }),
  mot({
    mot: 'ne', categorie: 'comparaison', concept: 'jeu.ne', contextes: ['tournure'],
    cibles: jeu('le contraire de la collision'),
    description: '« si balle ne touche pas mur : », « briques qui ne touchent pas balle » : le contraire.',
    exemple: IMAGE('        si balle ne touche pas mur :\n            changer balle.y par balle.y - 1\n'),
  }),
  mot({
    mot: 'jouer', categorie: 'action', concept: 'jeu.jouer', contextes: ['interaction'],
    cibles: jeu('Web Audio (sons courts), Audio (musique)'),
    description: '« jouer le son "rebond.wav" avec volume 0,5 », « jouer la musique "theme.mp3" en boucle » : rien ne sonne avant le premier geste de la personne.',
    exemple: SCENE(CERCLE, '    bouton "Son"\n    quand l\'utilisateur clique sur "Son" :\n        jouer le son "https://exemple.fr/rebond.wav"\n'),
  }),
  mot({
    mot: 'musique', categorie: 'action', concept: 'jeu.musique', contextes: ['interaction'],
    cibles: jeu('Audio, loop'),
    description: '« jouer la musique "theme.mp3" en boucle », « arreter la musique » : une seule musique à la fois.',
    exemple: SCENE(CERCLE, '    bouton "Musique"\n    quand l\'utilisateur clique sur "Musique" :\n        jouer la musique "https://exemple.fr/theme.mp3" en boucle\n    bouton "Silence"\n    quand l\'utilisateur clique sur "Silence" :\n        arreter la musique\n'),
  }),
  mot({
    mot: 'volume', categorie: 'option', concept: 'jeu.volume', contextes: ['interaction'],
    cibles: jeu('GainNode, volume'),
    description: '« jouer le son "rebond.wav" avec volume 0,5 » : de 0 (muet) à 1 (plein).',
    exemple: SCENE(CERCLE, '    bouton "Son"\n    quand l\'utilisateur clique sur "Son" :\n        jouer le son "https://exemple.fr/rebond.wav" avec volume 0,5\n'),
  }),
];
