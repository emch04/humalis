/**
 * Les messages des jeux (plan 2026-12-01-jeux-et-gpu) : la scène, « a chaque image », les touches, les
 * collisions et les sons. Comme partout : aucun message n'est écrit ici, le site affiche celui que
 * produit le compilateur.
 */
import type { EntreeErreur, GroupeErreur } from './erreurs';

const e = (
  id: string,
  groupe: GroupeErreur,
  titre: string,
  explication: string,
  correction: string,
  fautif: string,
  corrige: string,
  motif: string,
  options: { gravite?: 'erreur' | 'avertissement' } = {},
): EntreeErreur => ({ id, groupe, titre, explication, correction, fautif, corrige, motif, gravite: options.gravite ?? 'erreur', sites: 1, atteignable: true });

/** Une page de jeu : `scene` et `suite` sont déjà indentés. */
const jeu = (scene: string, suite = '') => `page "jeu" :
    variable x = 100
    variable balle = fiche avec x 100 et y 100 et rayon 8
    variable mur = fiche avec x 0 et y 0 et largeur 800 et hauteur 10
    titre "Jeu"
${scene}${suite}`;
const SCENE = '    scene "terrain" de 800 par 600 avec description "Le terrain" :\n        cercle a balle.x, balle.y de rayon balle.rayon\n';

export const ENTREES_ERREURS_JEUX: readonly EntreeErreur[] = [
  e('jeu-scene-sans-description', 'sens', 'Une scène sans description',
    'Une scène est une image qui bouge : les personnes qui ne la voient pas en ont besoin, comme d’une description de vidéo.',
    'Ajoute « avec description "…" » à la scène.',
    jeu('    scene "terrain" de 800 par 600 :\n        cercle a 1, 1 de rayon 2\n'),
    jeu(SCENE),
    'une scène a sa description'),
  e('jeu-scene-element', 'sens', 'Un élément dans une scène',
    'Une scène se dessine avec des formes : rectangle, cercle, ligne, image, texte, avec pour chaque, si et variable. Les boutons et les autres éléments se placent dans la page.',
    'Sors l’élément de la scène.',
    jeu('    scene "terrain" de 800 par 600 avec description "Le terrain" :\n        bouton "Jouer"\n'),
    jeu(`${SCENE}    bouton "Jouer"\n`),
    'dans une scène, on dessine'),
  e('jeu-image-sans-scene', 'sens', '« a chaque image » sans scène',
    '« a chaque image » fait avancer une partie 60 fois par seconde : la page a besoin d’une scène où la dessiner.',
    'Ajoute une scène à la page, ou utilise une minuterie (toutes les 1 seconde) pour une page ordinaire.',
    jeu('', '    a chaque image :\n        changer x par x + 1\n'),
    jeu(SCENE, '    a chaque image :\n        changer x par x + 1\n'),
    'la page a besoin d’une scène'),
  e('jeu-image-en-double', 'sens', 'Deux « a chaque image » dans une page',
    'Une page avance d’un seul pas à chaque image : deux blocs se marcheraient dessus.',
    'Réunis les deux blocs en un seul.',
    jeu(SCENE, '    a chaque image :\n        changer x par x + 1\n    a chaque image :\n        changer x par x - 1\n'),
    jeu(SCENE, '    a chaque image :\n        changer x par x + 1\n        changer x par x - 1\n'),
    'la page a déjà son « a chaque image »'),
  e('jeu-image-attend', 'sens', '« a chaque image » qui attend',
    'La partie avance 60 fois par seconde : une attente (une durée, une requête, une question) la bloquerait.',
    'Lance une tâche (lancer tache …), ou écris cette ligne dans un autre événement.',
    jeu(SCENE, '    a chaque image :\n        attendre 1 seconde\n'),
    jeu(SCENE, '    a chaque image :\n        changer x par x + 1\n'),
    'ne peut pas attendre'),
  e('jeu-touche-inconnue', 'sens', 'Une touche qu’on ne peut pas tenir',
    '« la touche "…" est enfoncee » regarde une seule touche : une lettre, un chiffre, espace, entree, echap, tab, haut, bas, gauche, droite, maj, controle ou alt.',
    'Écris une seule touche ; pour une combinaison, utilise « quand l’utilisateur appuie sur "controle+k" ».',
    jeu(SCENE, '    a chaque image :\n        si la touche "controle+k" est enfoncee :\n            changer x par 0\n'),
    jeu(SCENE, '    a chaque image :\n        si la touche "k" est enfoncee :\n            changer x par 0\n'),
    'n’est pas une touche qu’on tient'),
  e('jeu-touche-hors-evenement', 'sens', 'Une touche lue dans l’affichage',
    'L’affichage de la page ne suit pas les touches d’image en image : on les lit dans un événement, dans « a chaque image » ou dans une scène.',
    'Lis la touche dans « a chaque image », et range ce qu’elle change dans une variable.',
    jeu(SCENE, '    si la touche "gauche" est enfoncee :\n        texte "à gauche"\n'),
    jeu(SCENE, '    a chaque image :\n        si la touche "gauche" est enfoncee :\n            changer x par x - 1\n'),
    'se lit dans un événement'),
  e('jeu-scene-inconnue', 'sens', 'Une scène qui n’existe pas',
    '« quand l’utilisateur touche "…" » et « si l’utilisateur touche "…" » visent une scène de la page, par son nom.',
    'Écris le nom d’une scène de la page.',
    jeu(SCENE, '    quand l\'utilisateur touche "plateau" :\n        changer x par point.x\n'),
    jeu(SCENE, '    quand l\'utilisateur touche "terrain" :\n        changer x par point.x\n'),
    'aucune scène ne s’appelle'),
  e('jeu-couleur', 'sens', 'Une couleur qui n’en est pas une',
    'Une forme se peint d’une couleur écrite "#rrggbb" (ou "#rgb"), ou d’un nom : bleu, rouge, vert, jaune, orange, violet, rose, gris, noir, blanc.',
    'Écris la couleur en hexadécimal, ou choisis un nom de la liste.',
    jeu('    scene "terrain" de 800 par 600 avec description "Le terrain" :\n        cercle a 1, 1 de rayon 2 avec couleur "rouge vif"\n'),
    jeu('    scene "terrain" de 800 par 600 avec description "Le terrain" :\n        cercle a 1, 1 de rayon 2 avec couleur "#e63946"\n'),
    'n’est pas une couleur'),
  e('jeu-collision', 'sens', 'Une collision entre autre chose que des formes',
    '« touche » compare deux formes : chacune a x et y, et largeur et hauteur (un rectangle) ou rayon (un cercle).',
    'Compare deux fiches qui ont ces champs.',
    jeu(SCENE, '    a chaque image :\n        si x touche balle :\n            changer x par 0\n'),
    jeu(SCENE, '    a chaque image :\n        si mur touche balle :\n            changer x par 0\n'),
    'compare deux formes'),
  e('jeu-son-format', 'sens', 'Un fichier qui n’est pas un son',
    'Un son se lit depuis un fichier .wav, .mp3, .m4a, .aac ou .ogg (le .ogg ne se lit pas sur iPhone).',
    'Donne un fichier son.',
    jeu(SCENE, '    bouton "Son"\n    quand l\'utilisateur clique sur "Son" :\n        jouer le son "rebond.txt"\n'),
    jeu(SCENE, '    bouton "Son"\n    quand l\'utilisateur clique sur "Son" :\n        jouer le son "https://exemple.fr/rebond.wav"\n'),
    'n’est pas un son'),
  e('jeu-son-dans-la-page', 'sens', 'Un son qui démarrerait tout seul',
    'Un son ne démarre jamais tout seul : il part d’un événement, ou de « a chaque image » pendant une partie.',
    'Place « jouer le son » dans un événement.',
    jeu(SCENE, '    jouer le son "https://exemple.fr/rebond.wav"\n'),
    jeu(SCENE, '    bouton "Son"\n    quand l\'utilisateur clique sur "Son" :\n        jouer le son "https://exemple.fr/rebond.wav"\n'),
    'un son ne démarre jamais tout seul'),
  e('jeu-planche', 'sens', 'Une case qui n’est pas dans la planche',
    '« avec case n sur 4 » montre une des 4 cases d’une planche : écrite, la case va de 1 à 4.',
    'Écris une case de 1 au nombre de cases.',
    jeu('    scene "terrain" de 800 par 600 avec description "Le terrain" :\n        image "https://exemple.fr/h.png" a 1, 1 de 2 par 2 avec case 5 sur 4\n'),
    jeu('    scene "terrain" de 800 par 600 avec description "Le terrain" :\n        image "https://exemple.fr/h.png" a 1, 1 de 2 par 2 avec case 4 sur 4\n'),
    'n’existe pas'),
];
