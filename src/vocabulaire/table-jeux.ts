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

/** Une page du niveau 2 (plan 2026-12-01-jeux-niveaux-2-3) ; `formes` et `apres` sont déjà indentés. */
const NIVEAU = (formes: string, apres = '') =>
  `page "jeu" :\n    variable heros = fiche avec x 64 et y 200 et largeur 24 et hauteur 32 et vx 0 et vy 0 et au_sol faux\n    variable mur = fiche avec x 0 et y 300 et largeur 800 et hauteur 10\n    titre "Jeu"\n    scene "niveau" de 640 par 384 avec description "Le niveau" :\n${formes}${apres}`;
const HEROS = '        rectangle a heros.x, heros.y de 24 par 32\n';

/** Une page du niveau 3 (la 3d) ; `formes` et `apres` sont déjà indentés. */
const GARAGE = (formes: string, apres = '', avant = '') =>
  `page "jeu" :\n    variable voiture = fiche avec x 0 et y 0 et z 0 et largeur 2 et hauteur 1 et profondeur 4 et rotation 0\n${avant}    titre "Jeu"\n    scene 3d "garage" de 800 par 500 avec description "Le garage" :\n${formes}${apres}`;
const CUBE3D = '        cube a voiture.x, voiture.y, voiture.z de 2 par 1 par 4\n';

/** Une page du niveau 4 (la physique) ; `formes` et `apres` sont déjà indentés. */
const PHYSIQUE = (formes: string, apres = '', avant = '') =>
  `page "jeu" :\n    variable caisse = fiche avec x 0 et y 3 et z 0\n    variable voiture = fiche avec x 0 et y 0 et z 6 et largeur 2 et hauteur 1,4 et profondeur 4 et rotation 0\n    variable heros = fiche avec x 4 et y 0 et z 0 et au_sol faux\n${avant}    titre "Jeu"\n    scene 3d "garage" de 800 par 500 avec description "Le garage" :\n        plan a 0, 0, 0 de 40 par 40\n${formes}${apres}`;
const CAISSE = '        cube a caisse.x, caisse.y, caisse.z de 1 par 1 par 1 avec masse 10\n';
const VEHICULE = '        vehicule a voiture.x, voiture.y, voiture.z avec masse 1200 et 4 roues de rayon 0,35\n';
const PERSONNAGE = '        personnage a heros.x, heros.y, heros.z de 1,8 metres\n';
/** La physique : Jolt sur chaque cible (JoltPhysics.js sur le web). */
const physique = (web: string) => jeu(`${web} (Jolt, par JoltPhysics.js)`);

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
  // ─── Le niveau 2 (plan 2026-12-01-jeux-niveaux-2-3, phrases validées le 1er décembre) ───
  mot({
    mot: 'camera', accentue: 'caméra', categorie: 'element', concept: 'jeu.camera', contextes: ['miseEnPage'],
    cibles: jeu('setTransform : le coin du monde montré, et le zoom'),
    description: '« camera qui suit heros dans un monde de 4000 par 600 avec zoom 2 » : la scène montre une partie d’un monde plus grand, centrée sur la fiche suivie, sans sortir du monde. Une par scène.',
    exemple: NIVEAU('        camera qui suit heros dans un monde de 1920 par 384\n' + HEROS),
  }),
  mot({
    mot: 'suit', categorie: 'option', concept: 'jeu.suit', contextes: ['tournure'],
    cibles: jeu('le centre de la fiche suivie'),
    description: '« camera qui suit heros … » : la fiche que la caméra garde au milieu de l’écran (x, y, et largeur et hauteur ou rayon).',
    exemple: NIVEAU('        camera qui suit heros dans un monde de 1920 par 384\n' + HEROS),
  }),
  mot({
    mot: 'monde', categorie: 'option', concept: 'jeu.monde', contextes: ['tournure'],
    cibles: jeu('les bornes de la caméra'),
    description: '« camera qui suit heros dans un monde de 4000 par 600 » : la taille du monde, dans les coordonnées des formes.',
    exemple: NIVEAU('        camera qui suit heros dans un monde de 4000 par 384\n' + HEROS),
  }),
  mot({
    mot: 'zoom', categorie: 'option', concept: 'jeu.zoom', contextes: ['tournure'],
    cibles: jeu('scale autour du coin montré'),
    description: '« camera qui suit heros dans un monde de 4000 par 600 avec zoom 2 » : 2 montre le monde deux fois plus gros.',
    exemple: NIVEAU('        camera qui suit heros dans un monde de 1920 par 384 avec zoom 2\n' + HEROS),
  }),
  mot({
    mot: 'tuiles', categorie: 'element', concept: 'jeu.tuiles', contextes: ['tournure'],
    cibles: jeu('drawImage de chaque tuile visible, couche après couche (humalis/cartes.js)'),
    description: '« tuiles "niveau1.tmj" a 0, 0 » : une carte faite avec Tiled (format JSON, orthogonale), lue à la compilation ; ses images de tuiles sont recopiées avec les autres.',
    exemple: NIVEAU('        tuiles "niveau1.tmj" a 0, 0\n' + HEROS),
  }),
  mot({
    mot: 'animation', categorie: 'element', concept: 'jeu.animation', contextes: ['miseEnPage'],
    cibles: jeu('drawImage de la case du moment'),
    description: '« animation "heros.png" a x, y de 32 par 32 avec cases 1 a 6 a 12 images par seconde » : une bande d’images côte à côte, dont les cases ont les proportions de la taille écrite.',
    exemple: NIVEAU('        animation "https://exemple.fr/heros.png" a heros.x, heros.y de 24 par 32 avec cases 1 a 4 a 10 images par seconde\n'),
  }),
  mot({
    mot: 'cases', categorie: 'option', concept: 'jeu.cases', contextes: ['tournure'],
    cibles: jeu('la case : a + (pas × vitesse / 60) modulo le nombre de cases'),
    description: '« avec cases 1 a 6 a 12 images par seconde » : la première case, la dernière, et la vitesse (de plus de 0 à 60).',
    exemple: NIVEAU('        animation "https://exemple.fr/heros.png" a heros.x, heros.y de 24 par 32 avec cases 2 a 5 a 8 images par seconde\n'),
  }),
  mot({
    mot: 'images par seconde', categorie: 'option', concept: 'jeu.imagesParSeconde', contextes: ['tournure'],
    cibles: jeu('la vitesse de l’animation'),
    description: '« avec cases 1 a 6 a 12 images par seconde » : la vitesse d’une animation, de plus de 0 à 60.',
    exemple: NIVEAU('        animation "https://exemple.fr/heros.png" a heros.x, heros.y de 24 par 32 avec cases 1 a 4 a 12 images par seconde\n'),
  }),
  mot({
    mot: 'particules', categorie: 'element', concept: 'jeu.particules', contextes: ['miseEnPage'],
    cibles: jeu('petits carrés qui s’éloignent et s’effacent'),
    description: '« particules a x, y avec couleur "orange" et nombre 40 et duree 0,5 seconde » : une gerbe quand la ligne apparaît, puis une toutes les « duree » tant qu’elle reste. Le même hasard sur chaque appareil.',
    exemple: NIVEAU(HEROS + '        particules a heros.x, heros.y avec couleur "#ffd23f" et nombre 30 et duree 0,4 seconde\n'),
  }),
  mot({
    mot: 'deplacer', accentue: 'déplacer', categorie: 'action', concept: 'jeu.deplacer', contextes: ['interaction'],
    cibles: jeu('jeuDeplacer : en x, puis en y, arrêté par les cases pleines'),
    description: '« deplacer heros sans traverser la couche "murs" de "niveau1.tmj" » : la fiche avance de vx et vy fois ecart et s’arrête contre les cases pleines ; sa vitesse devient 0 contre un mur, et « au_sol » (s’il existe) dit si elle s’est posée.',
    exemple: NIVEAU(HEROS, '    a chaque image :\n        changer heros.vy par heros.vy + 1400 * ecart\n        deplacer heros sans traverser la couche "murs" de "niveau1.tmj"\n'),
  }),
  mot({
    mot: 'traverser', categorie: 'action', concept: 'jeu.traverser', contextes: ['tournure'],
    cibles: jeu('jeuDeplacer'),
    description: '« deplacer heros sans traverser la couche "murs" de "niveau1.tmj" ».',
    exemple: NIVEAU(HEROS, '    a chaque image :\n        deplacer heros sans traverser la couche "murs" de "niveau1.tmj"\n'),
  }),
  mot({
    mot: 'couche', categorie: 'option', concept: 'jeu.couche', contextes: ['tournure'],
    cibles: jeu('la couche de tuiles de la carte'),
    description: '« la couche "murs" de "niveau1.tmj" » : une couche de tuiles de la carte de Tiled ; chaque case non vide arrête.',
    exemple: NIVEAU(HEROS, '    a chaque image :\n        deplacer heros sans traverser la couche "murs" de "niveau1.tmj"\n'),
  }),
  mot({
    mot: 'rebondir', categorie: 'action', concept: 'jeu.rebondir', contextes: ['interaction'],
    cibles: jeu('jeuRebondir : sortie par le côté le moins enfoncé'),
    description: '« rebondir balle sur raquette » : si elles se touchent, la fiche sort par le côté le moins enfoncé et sa vitesse change de signe sur cet axe.',
    exemple: NIVEAU(HEROS, '    a chaque image :\n        rebondir heros sur mur\n'),
  }),
  mot({
    mot: 'doigt', variantes: ['doigts'], categorie: 'valeur', concept: 'jeu.doigts', contextes: ['tournure'],
    cibles: jeu('les pointeurs posés sur le canvas'),
    description: '« pour chaque doigt sur "niveau" : » : les doigts posés sur la scène (la souris enfoncée compte pour un), chacun une fiche { x, y } dans les coordonnées du monde.',
    exemple: NIVEAU(HEROS, '    a chaque image :\n        pour chaque doigt sur "niveau" :\n            changer heros.x par doigt.x\n'),
  }),
  mot({
    mot: 'faire vibrer', categorie: 'action', concept: 'jeu.vibrer', contextes: ['interaction'],
    cibles: jeu('vibrationActuator de la manette'),
    description: '« faire vibrer la manette pendant 0,2 seconde » (« de la manette 2 ») : rien sans manette, ou si elle ne vibre pas. Pour le téléphone, « vibrer » seul.',
    exemple: NIVEAU(HEROS, '    a chaque image :\n        si heros touche mur :\n            faire vibrer la manette pendant 0,2 seconde\n'),
  }),
  // ─── Le niveau 3 : la 3d (plan 2026-12-01-jeux-niveaux-2-3, phrases validées le 1er décembre) ───
  mot({
    mot: 'materiau', accentue: 'matériau', categorie: 'element', concept: 'jeuTroisD.materiau', contextes: ['miseEnPage'],
    cibles: jeu('les réglages de la lumière d’une forme (couleur, métal, rugosité, texture, relief, carte de rugosité, répétition)'),
    description: '« materiau "roche" avec texture "roche.ktx2" et relief "roche-relief.ktx2" et rugosite "roche-rugosite.ktx2" et repetition 12 » : dans la page, une fois ; les formes et terrains 3d le nomment (avec materiau "roche"). Accepte PNG, JPEG, WebP et KTX2 (Basis Universal).',
    exemple: GARAGE('        cube a 0, 0, 0 de 1 par 1 par 1 avec materiau "acier"\n', '', '    materiau "acier" avec couleur gris et metal 1 et rugosite 0,3\n'),
  }),
  mot({
    mot: 'metal', accentue: 'métal', categorie: 'option', concept: 'jeuTroisD.metal', contextes: ['tournure'],
    cibles: jeu('metallic, de 0 à 1 (le modèle du glTF)'),
    description: '« avec metal 0,9 » sur un matériau : de 0 (une matière, comme du bois) à 1 (un métal).',
    exemple: GARAGE(CUBE3D, '', '    materiau "acier" avec metal 1\n'),
  }),
  mot({
    mot: 'rugosite', accentue: 'rugosité', categorie: 'option', concept: 'jeuTroisD.rugosite', contextes: ['tournure'],
    cibles: jeu('roughness (nombre de 0 à 1, ou texture de rugosité)'),
    description: '« avec rugosite 0,2 » (de 0 lisse à 1 mat) ou « avec rugosite "roche-rugosite.ktx2" » (texture de rugosité) sur un matériau.',
    exemple: GARAGE(CUBE3D, '', '    materiau "acier" avec rugosite 0,3\n'),
  }),
  mot({
    mot: '3d', categorie: 'element', concept: 'jeuTroisD.scene', contextes: ['tournure'],
    cibles: jeu('<canvas class="humalis-scene"> dessiné par humalis/jeux3d.js (WebGL 2)'),
    description: '« scene 3d "garage" de 800 par 500 avec description "…" et fond "ciel" : » : une scène en trois dimensions, en mètres, y vers le haut ; « fond "ciel" » dessine un ciel dégradé.',
    exemple: GARAGE(CUBE3D),
  }),
  mot({
    mot: 'regardant', categorie: 'option', concept: 'jeuTroisD.regardant', contextes: ['tournure'],
    cibles: jeu('lookAt'),
    description: '« camera a 0, 2, 8 regardant 0, 0, 0 » : une caméra posée, et le point qu’elle regarde.',
    exemple: GARAGE('        camera a 0, 2, 8 regardant 0, 0, 0\n' + CUBE3D),
  }),
  mot({
    mot: 'vision', categorie: 'option', concept: 'jeuTroisD.champ', contextes: ['tournure'],
    cibles: jeu('le champ vertical de la projection'),
    description: '« avec champ de vision 60 degres » : de 10 à 170 degrés (60 par défaut).',
    exemple: GARAGE('        camera a 0, 2, 8 regardant 0, 0, 0 avec champ de vision 50 degres\n' + CUBE3D),
  }),
  mot({
    mot: 'derriere', accentue: 'derrière', categorie: 'option', concept: 'jeuTroisD.derriere', contextes: ['tournure'],
    cibles: jeu('la caméra derrière la fiche, selon sa rotation'),
    description: '« camera qui suit voiture a 6 metres derriere » : derrière la fiche (selon son champ « rotation », en degrés), un tiers plus haut, avec un lissage.',
    exemple: GARAGE('        camera qui suit voiture a 6 metres derriere\n' + CUBE3D),
  }),
  mot({
    mot: 'modele', accentue: 'modèle', categorie: 'element', concept: 'jeuTroisD.modele', contextes: ['tournure'],
    cibles: jeu('un modèle glTF converti à la compilation (.hmod), squelettes déformés sur la carte graphique (≤ 128 os), niveau de détail lointain'),
    description: '« modele "voyageur.glb" a x, y, z avec rotation 0, 90, 0 degres et echelle 2 et animation "marcher" en fondu de 0,25 seconde » (ou « sans boucle et vitesse 1,2 », « avec melange de "marcher" et "courir" par facteur », « avec modele lointain "tour-loin.glb" apres 100 metres ») : un modèle glTF 2.0 (Blender, …), lu à la compilation, avec ses matériaux, ses squelettes sur carte graphique, ses animations et son éventuel modèle lointain.',
    exemple: GARAGE('        modele "voiture.glb" a voiture.x, voiture.y, voiture.z\n'),
  }),
  mot({
    mot: 'cube', categorie: 'element', concept: 'jeuTroisD.cube', contextes: ['tournure'],
    cibles: jeu('une boîte centrée'),
    description: '« cube a x, y, z de 1 par 1 par 1 » : une boîte centrée sur sa place (largeur, hauteur, profondeur).',
    exemple: GARAGE(CUBE3D),
  }),
  mot({
    mot: 'sphere', accentue: 'sphère', categorie: 'element', concept: 'jeuTroisD.sphere', contextes: ['tournure'],
    cibles: jeu('une sphère'),
    description: '« sphere a x, y, z de rayon 1 ».',
    exemple: GARAGE('        sphere a 0, 1, 0 de rayon 1 avec couleur bleu\n'),
  }),
  mot({
    mot: 'lumiere', accentue: 'lumière', categorie: 'element', concept: 'jeuTroisD.lumiere', contextes: ['tournure'],
    cibles: jeu('le soleil, 8 lumières placées, la lumière ambiante'),
    description: '« lumiere du soleil venant de 1, -1, 0,5 avec intensite 3 », « lumiere a 0, 3, 0 avec couleur orange et portee 10 », « lumiere ambiante 0,2 ». Sans lumière écrite, un soleil par défaut.',
    exemple: GARAGE(CUBE3D + '        lumiere a 0, 3, 0 avec couleur orange et portee 10\n'),
  }),
  mot({
    mot: 'soleil', categorie: 'element', concept: 'jeuTroisD.soleil', contextes: ['tournure'],
    cibles: jeu('une lumière venue d’une direction'),
    description: '« lumiere du soleil venant de 1, -1, 0,5 » : la direction où va la lumière.',
    exemple: GARAGE(CUBE3D + '        lumiere du soleil venant de 1, -1, 0,5 avec intensite 3\n'),
  }),
  mot({
    mot: 'venant', categorie: 'option', concept: 'jeuTroisD.venant', contextes: ['tournure'],
    cibles: jeu('la direction du soleil'),
    description: '« lumiere du soleil venant de 1, -1, 0,5 ».',
    exemple: GARAGE(CUBE3D + '        lumiere du soleil venant de 0, -1, 0\n'),
  }),
  mot({
    mot: 'ambiante', categorie: 'element', concept: 'jeuTroisD.ambiante', contextes: ['tournure'],
    cibles: jeu('une lumière égale partout'),
    description: '« lumiere ambiante 0,2 » : de 0 à 1 (0,15 sans elle).',
    exemple: GARAGE(CUBE3D + '        lumiere ambiante 0,25\n'),
  }),
  mot({
    mot: 'tourner', categorie: 'action', concept: 'jeuTroisD.tourner', contextes: ['interaction'],
    cibles: jeu('l’angle horizontal de la caméra'),
    description: '« tourner la camera de axe horizontal de la souris » : ajoute l’angle, en degrés, à la caméra de chaque scène 3d (autour de la fiche suivie).',
    exemple: GARAGE(CUBE3D, '    a chaque image :\n        tourner la camera de axe horizontal de la souris\n'),
  }),
  mot({
    mot: 'souris', categorie: 'valeur', concept: 'jeuTroisD.souris', contextes: ['tournure'],
    cibles: jeu('le mouvement de la souris (capturée par un clic), ou du doigt qui glisse'),
    description: '« axe horizontal de la souris », « axe vertical de la souris » : le mouvement depuis le pas d’avant, à peu près en degrés. Un clic dans une scène 3d capture la souris (Échap la libère).',
    exemple: GARAGE(CUBE3D, '    a chaque image :\n        tourner la camera de axe vertical de la souris\n'),
  }),
  mot({
    mot: 'dessin', categorie: 'element', concept: 'jeuTroisD.dessin', contextes: ['tournure'],
    cibles: jeu('une fonction JavaScript appelée à chaque image (humalis/dessins3d.js)'),
    description: '« utiliser dessin 3d "Ocean" sur web "./natif/ocean.js" et sur apple "./natif/Ocean.swift" » : un dessin écrit à la main dans la langue de chaque plateforme (WebGL 2, Metal ; un script ou une scène pour Godot avec « sur godot "./natif/ocean.gd" » ; une classe C++ qui hérite de AActor pour Unreal avec « sur unreal "./natif/Ocean.cpp" », son en-tête Ocean.h à côté, ses réglages vers les propriétés du même nom), placé dans une scène 3d par « Ocean a x, y, z avec hauteur des vagues 0,5 » ; ses réglages sont des nombres.',
    exemple: `utiliser dessin 3d "Ocean" sur web "./natif/ocean.js"\n\n${GARAGE('        Ocean a 0, 0, 0 avec hauteur des vagues 0,5\n')}`,
  }),
  // ─── Le niveau 4 : la physique (phrases 32 à 41, Jolt) ───
  mot({
    mot: 'masse', categorie: 'option', concept: 'jeuPhysique.masse', contextes: ['tournure'],
    cibles: physique('un corps qui bouge'),
    description: '« cube a caisse.x, caisse.y, caisse.z de 1 par 1 par 1 avec masse 10 » : en kilogrammes ; la forme tombe, heurte, roule et tourne, et Humalis réécrit sa place dans sa fiche à chaque image. Sans masse, cubes, sphères, plans et modèles sont immobiles et solides. Un modèle avec masse prend son enveloppe ; sans masse, ses triangles.',
    exemple: PHYSIQUE(CAISSE),
  }),
  mot({
    mot: 'rebond', categorie: 'option', concept: 'jeuPhysique.rebond', contextes: ['tournure'],
    cibles: physique('restitution'),
    description: '« et rebond 0,3 » : de 0 (aucun, sans lui) à 1 (sans perte).',
    exemple: PHYSIQUE('        cube a caisse.x, caisse.y, caisse.z de 1 par 1 par 1 avec masse 10 et rebond 0,3\n'),
  }),
  mot({
    mot: 'frottement', categorie: 'option', concept: 'jeuPhysique.frottement', contextes: ['tournure'],
    cibles: physique('friction'),
    description: '« et frottement 0,8 » : 0 glisse comme sur la glace ; 0,5 sans lui.',
    exemple: PHYSIQUE('        cube a caisse.x, caisse.y, caisse.z de 1 par 1 par 1 avec masse 10 et frottement 0,8\n'),
  }),
  mot({
    mot: 'gravite', accentue: 'gravité', categorie: 'option', concept: 'jeuPhysique.gravite', contextes: ['tournure'],
    cibles: physique('la pesanteur du monde'),
    description: '« scene 3d "lune" de 800 par 500 avec description "…" et gravite 1,62 : » : en m/s² (9,81 sans elle ; 0 pour l’espace).',
    exemple: PHYSIQUE(CAISSE).replace('avec description "Le garage" :', 'avec description "Le garage" et gravite 1,62 :'),
  }),
  mot({
    mot: 'pousser', categorie: 'action', concept: 'jeuPhysique.pousser', contextes: ['interaction'],
    cibles: physique('la vitesse ajoutée d’un coup'),
    description: '« pousser caisse de 0, 6, 0 » : un élan d’un coup, la vitesse ajoutée en m/s (un personnage saute ainsi).',
    exemple: PHYSIQUE(CAISSE, '    a chaque image :\n        si la touche "espace" est enfoncee :\n            pousser caisse de 0, 6, 0\n'),
  }),
  mot({
    mot: 'appliquer', categorie: 'action', concept: 'jeuPhysique.force', contextes: ['interaction'],
    cibles: physique('une force pendant l’image'),
    description: '« appliquer une force de 0, 0, -20 a caisse » : en newtons, pendant l’image (le vent, un moteur, un aimant).',
    exemple: PHYSIQUE(CAISSE, '    a chaque image :\n        appliquer une force de 0, 0, -20 a caisse\n'),
    variantes: ['force'],
  }),
  mot({
    mot: 'vitesse', categorie: 'valeur', concept: 'jeuPhysique.vitesse', contextes: ['tournure'],
    cibles: physique('la longueur de la vitesse du corps'),
    description: '« vitesse de caisse » : en m/s. Une fiche qui a vitesse_x, vitesse_y et vitesse_z les voit réécrits à chaque image ; « si caisse touche mur » devient un vrai contact.',
    exemple: PHYSIQUE(CAISSE, '    a chaque image :\n        si vitesse de caisse est plus grand que 5 :\n            pousser caisse de 0, 1, 0\n'),
  }),
  mot({
    mot: 'rayon', categorie: 'valeur', concept: 'jeuPhysique.rayon', contextes: ['interaction'],
    cibles: physique('un rayon jeté dans le monde'),
    description: '« ce que touche le rayon depuis voiture vers 0, -1, 0 sur 2 metres » : une fiche { touche, distance, x, y, z } ; le corps d’où part le rayon est ignoré.',
    exemple: PHYSIQUE(VEHICULE, '    a chaque image :\n        variable sol = ce que touche le rayon depuis voiture vers 0, -1, 0 sur 2 metres\n        si sol.touche est vrai :\n            pousser voiture de 0, 0, 0\n'),
  }),
  mot({
    mot: 'vehicule', accentue: 'véhicule', categorie: 'element', concept: 'jeuPhysique.vehicule', contextes: ['tournure'],
    cibles: physique('une caisse sur roues avec moteur, boîte et suspensions'),
    description: '« vehicule a voiture.x, voiture.y, voiture.z avec modele "voiture.glb" et masse 1200 et 4 roues de rayon 0,35 » : la caisse est la boîte de la fiche (largeur, hauteur, profondeur, roues comprises), le modèle se dessine à sa place ; le cap est réécrit dans « rotation ».',
    exemple: PHYSIQUE(VEHICULE),
    variantes: ['roues'],
  }),
  mot({
    mot: 'conduire', categorie: 'action', concept: 'jeuPhysique.conduire', contextes: ['interaction'],
    cibles: physique('l’accélérateur, le volant et le frein pour cette image'),
    description: '« conduire voiture avec acceleration A et direction D et frein F » : chacun de -1 à 1 (0 s’il manque), pour cette image ; la direction -1 tourne à gauche.',
    exemple: PHYSIQUE(VEHICULE, '    a chaque image :\n        conduire voiture avec acceleration 1 et direction axe horizontal de la manette\n'),
  }),
  mot({
    mot: 'personnage', categorie: 'element', concept: 'jeuPhysique.personnage', contextes: ['tournure'],
    cibles: physique('une capsule debout qui marche, glisse le long des murs, monte marches et pentes'),
    description: '« personnage a heros.x, heros.y, heros.z de 1,8 metres » : sa place est celle de ses pieds ; « deplacer heros de dx, 0, dz » est son pas voulu pour cette image ; « heros.au_sol » est réécrit à chaque image. Il ne se dessine pas : dessinez-le à sa place (un modèle, un cube), il le suit sans le heurter.',
    exemple: PHYSIQUE(PERSONNAGE, '    a chaque image :\n        deplacer heros de 0,05, 0, 0\n'),
  }),
  mot({
    mot: 'murs', categorie: 'option', concept: 'jeuPhysique.murs', contextes: ['tournure'],
    cibles: physique('la caméra arrêtée devant le premier mur'),
    description: '« camera qui suit voiture a 7 metres derriere sans traverser les murs » : l’œil s’arrête devant ce qui est immobile et solide ; trop près, il monte au-dessus de la fiche suivie et regarde vers le bas.',
    exemple: PHYSIQUE('        camera qui suit voiture a 7 metres derriere sans traverser les murs\n' + VEHICULE),
  }),
  mot({
    mot: 'ombres', variantes: ['ombre'], categorie: 'option', concept: 'jeuTroisD.ombres', contextes: ['tournure'],
    cibles: jeu('ombres en cascades du soleil (3 tranches) et exclusion « sans ombre »'),
    description: '« lumiere du soleil venant de 1, -2, -1 avec intensite 3 et ombres sur 80 metres » : active les ombres du soleil en 3 cascades (60 mètres par défaut). « sans ombre » sur une forme ou un modèle l’exclut des ombres.',
    exemple: GARAGE('        lumiere du soleil venant de 1, -2, -1 avec intensite 3 et ombres sur 80 metres\n        cube a 0, 2, 0 de 1 par 1 par 1 avec couleur "#ffd23f" sans ombre\n'),
  }),
  mot({
    mot: 'ciel', categorie: 'element', concept: 'jeuTroisD.ciel', contextes: ['tournure'],
    cibles: jeu('ciel physique (heure, nuages) ou panorama converti en .hciel'),
    description: '« ciel avec heure 17,5 et nuages 0,4 » (heure de 0 à 24, nuages de 0 à 1) ou « ciel avec image "coucher-soleil.hdr" » (converti en .hciel à la compilation, avec reflets préfiltrés). Sans « lumiere du soleil », le ciel règle aussi le soleil selon l’heure.',
    exemple: GARAGE('        ciel avec heure 17,5 et nuages 0,4\n' + CUBE3D),
  }),
  mot({
    mot: 'nuages', variantes: ['nuage'], categorie: 'option', concept: 'jeuTroisD.nuages', contextes: ['tournure'],
    cibles: jeu('couverture nuageuse procédurale du ciel physique (0 à 1)'),
    description: '« ciel avec heure 17,5 et nuages 0,4 » : couverture de nuages de 0 (dégagé) à 1 (couvert), 0 par défaut.',
    exemple: GARAGE('        ciel avec heure 15 et nuages 0,35\n' + CUBE3D),
  }),
  mot({
    mot: 'brouillard', categorie: 'element', concept: 'jeuTroisD.brouillard', contextes: ['tournure'],
    cibles: jeu('brouillard linéaire dans les nuanceurs, teinté sur l’horizon sans couleur'),
    description: '« brouillard entre 40 et 220 metres » ou « brouillard entre 30 et 180 metres avec couleur "#c9d9e8" » : efface progressivement les objets lointains entre les deux distances (en mètres). Sans couleur, reprend l’horizon du ciel.',
    exemple: GARAGE('        brouillard entre 30 et 180 metres avec couleur "#c9d9e8"\n' + CUBE3D),
  }),
  mot({
    mot: 'rendu realiste', categorie: 'element', concept: 'jeuTroisD.renduRealiste', contextes: ['tournure'],
    cibles: jeu('scène en haute dynamique (RGBA16F) puis passes d’image : ombre de contact, lissage temporel, exposition automatique, halo, AgX'),
    description: '« rendu realiste » (une ligne par scène 3d) : l’image de cinéma — haute dynamique, rendu filmique des couleurs (AgX), exposition automatique, halo autour des lumières fortes et des lueurs, ombre de contact, lissage des bords ; sur téléphone, halo et ombre de contact à demi-résolution, et la résolution du rendu baisse un peu (jusqu’à 70 %) avant que l’image ne saccade. Réglages : « avec exposition 1,2 » (fixe, coupe l’automatique), « et halo 0,6 » (0 à 1) ; « sans halo », « sans ombre de contact ». Sans cette ligne, la scène garde son rendu et son coût.',
    exemple: GARAGE('        rendu realiste avec halo 0,6\n' + CUBE3D),
  }),
  mot({
    mot: 'mise au point', categorie: 'element', concept: 'jeuTroisD.miseAuPoint', contextes: ['tournure'],
    cibles: jeu('profondeur de champ : cercle de confusion selon la distance, flou en spirale à demi-résolution'),
    description: '« mise au point sur voiture avec flou 0,4 » (suit la fiche à chaque image) ou « mise au point a 12 metres » : ce qui est à cette distance reste net, le reste se brouille comme sur une photo. Le flou va de 0 à 1 (0,5 sans réglage). Demande « rendu realiste » dans la scène.',
    exemple: GARAGE('        rendu realiste\n        mise au point sur voiture avec flou 0,4\n' + CUBE3D),
  }),
  mot({
    mot: 'etalonnage', categorie: 'element', concept: 'jeuTroisD.etalonnage', contextes: ['tournure'],
    cibles: jeu('table de couleurs .cube convertie en texture 3D (.hlut) à la compilation, appliquée après le rendu filmique'),
    description: '« etalonnage "soir-dore.cube" » ou « etalonnage "soir-dore.cube" a 60 % » : l’ambiance de couleur d’un film, tirée d’une table .cube (Blender, DaVinci Resolve, logiciels photo), mêlée à l’image selon sa force (100 % sans elle). Demande « rendu realiste » dans la scène.',
    exemple: GARAGE('        rendu realiste\n        etalonnage "soir-dore.cube" a 60 %\n' + CUBE3D),
  }),
  mot({
    mot: 'lumiere indirecte', categorie: 'element', concept: 'jeuTroisD.lumiereIndirecte', contextes: ['tournure'],
    cibles: jeu('lumière qui rebondit cuite à la compilation dans une grille de sondes (.hlum : harmoniques d’ordre 1), lue en quatre textures 3D'),
    description: '« lumiere indirecte » (une ligne par scène 3d) : la lumière qui rebondit, calculée à la compilation — le dessous d’un toit s’assombrit, un mur coloré teinte le sol, le sol au soleil éclaire sous une galerie ; presque gratuite à l’affichage. « lumiere indirecte qui suit le soleil » suit l’heure du ciel (« ciel avec heure … »). Remplace l’ambiance automatique ; une « lumiere ambiante » écrite reste ajoutée.',
    exemple: GARAGE('        lumiere indirecte\n' + CUBE3D),
  }),
  mot({
    mot: 'reflets', categorie: 'element', concept: 'jeuTroisD.refletsLieu', contextes: ['tournure'],
    cibles: jeu('carte cube capturée depuis le centre du lieu, lue corrigée selon la boîte, fondue au bord'),
    description: '« reflets a 0, 2, 0 dans 20 par 6 par 20 metres » : un lieu (un hall, un garage, une pièce) dont les sols lisses et le métal reflètent le lieu lui-même et non le ciel. Sa place et sa taille sont des nombres écrits ; 8 lieux au plus par scène.',
    exemple: GARAGE('        reflets a 0, 2, 0 dans 20 par 6 par 20 metres\n' + CUBE3D),
  }),
  mot({
    mot: 'eau', categorie: 'element', concept: 'jeuTroisD.eau', contextes: ['tournure'],
    cibles: jeu('grille déplacée par six vagues de Gerstner, reflet du ciel, réfraction du fond, couleur selon l’épaisseur, écume'),
    description: '« eau a 0, 0, -200 de 400 par 400 avec vagues 0,3 » ou « … avec couleur "#2f6f73" et vagues 0,1 » : une surface d’eau, placée comme un plan ; les vagues vont de 0 (un miroir) à 1 (une mer agitée). Le fond se voit près du bord, l’écume naît là où l’eau touche une forme. L’eau n’est pas solide.',
    exemple: GARAGE('        eau a 0, 0,2, -6 de 20 par 10 avec vagues 0,2\n' + CUBE3D),
  }),
  mot({
    mot: 'rayons du soleil', categorie: 'option', concept: 'jeuTroisD.rayonsSoleil', contextes: ['tournure'],
    cibles: jeu('marche au quart de la résolution dans les ombres en cascades du soleil, diffusion de Henyey–Greenstein'),
    description: '« brouillard entre 20 et 160 metres avec rayons du soleil » : les rayons du soleil qui passent entre les ombres (des arbres, une fenêtre) dans le brouillard. Demandent les ombres du soleil (« … et ombres »).',
    exemple: GARAGE('        lumiere du soleil venant de 1, -1, 0,5 avec intensite 3 et ombres\n        brouillard entre 20 et 160 metres avec rayons du soleil\n' + CUBE3D),
  }),
  // ─── Palier R4 du rendu réaliste (phrases 71 et 72, validées le 2 décembre) ───
  mot({
    mot: 'vernis', categorie: 'option', concept: 'jeuTroisD.vernis', contextes: ['tournure'],
    cibles: jeu('seconde couche spéculaire GGX (rugosité 0,03, indice 1,5), qui atténue la couche du dessous ; lue aussi depuis KHR_materials_clearcoat'),
    description: '« et vernis 1 » sur un matériau : une seconde couche brillante, comme une carrosserie ou un meuble laqué, de 0 (sans vernis) à 1. Elle reflète le ciel, les lieux de reflets et la lumière indirecte.',
    exemple: GARAGE('        cube a 0, 0, 0 de 1 par 1 par 1 avec materiau "carrosserie"\n', '', '    materiau "carrosserie" avec couleur "#b0141c" et metal 0,6 et rugosite 0,4 et vernis 1\n'),
  }),
  mot({
    mot: 'refraction', accentue: 'réfraction', categorie: 'option', concept: 'jeuTroisD.refraction', contextes: ['tournure'],
    cibles: jeu('le fond lu dans la copie de la scène, décalé selon la normale et l’indice ; lue aussi depuis KHR_materials_transmission et KHR_materials_ior'),
    description: '« et transparence 1 et refraction 1,5 » sur un matériau : le verre ou l’eau tord ce qu’on voit derrière. L’indice va de 1 à 3 (eau 1,33 ; verre 1,5 ; diamant 2,4) ; il demande « et transparence N ».',
    exemple: GARAGE('        cube a 0, 0, 0 de 1 par 1 par 1 avec materiau "verre"\n', '', '    materiau "verre" avec couleur "#ffffff" et rugosite 0 et transparence 1 et refraction 1,5\n'),
  }),
  mot({
    mot: 'velours', categorie: 'option', concept: 'jeuTroisD.velours', contextes: ['tournure'],
    cibles: jeu('lueur de bord des tissus (distribution « Charlie », visibilité de Neubelt) ; lue aussi depuis KHR_materials_sheen'),
    description: '« et velours 0,8 » sur un matériau : la lueur douce au bord des tissus (velours, laine, feutre), teintée de la couleur du matériau, de 0 à 1.',
    exemple: GARAGE('        cube a 0, 0, 0 de 1 par 1 par 1 avec materiau "fauteuil"\n', '', '    materiau "fauteuil" avec couleur "#3b1f5c" et velours 0,8\n'),
  }),
  mot({
    mot: 'translucidite', accentue: 'translucidité', categorie: 'option', concept: 'jeuTroisD.translucidite', contextes: ['tournure'],
    cibles: jeu('enveloppement de la lumière diffuse et lumière de dos, teintés par la couleur ; lue aussi depuis KHR_materials_diffuse_transmission'),
    description: '« et translucidite 0,5 » sur un matériau : la lumière qui traverse une feuille, la peau, la cire ; de 0 (opaque) à 1.',
    exemple: GARAGE('        cube a 0, 0, 0 de 1 par 1 par 1 avec materiau "peau"\n', '', '    materiau "peau" avec couleur "#e0ac8a" et translucidite 0,5\n'),
  }),
  mot({
    mot: 'vent', categorie: 'element', concept: 'jeuTroisD.vent', contextes: ['tournure'],
    cibles: jeu('déplacement des sommets dans le programme des sommets (balancement, frémissement, rafales), ombres comprises ; oriente les vagues de l’eau'),
    description: '« vent venant de 1, 0, 0,3 avec force 0,4 » (une ligne par scène 3d) : le vent plie les modèles « avec feuillage » et oriente les vagues de l’eau. La direction est ramenée sur le sol ; la force va de 0 (calme) à 2 (tempête) ; les deux sont des nombres écrits.',
    exemple: GARAGE('        vent venant de 1, 0, 0,3 avec force 0,4\n        eau a 0, 0,2, -6 de 20 par 10 avec vagues 0,2\n' + CUBE3D),
  }),
  mot({
    mot: 'feuillage', categorie: 'option', concept: 'jeuTroisD.feuillage', contextes: ['tournure'],
    cibles: jeu('le modèle plie au vent : selon le rouge de ses couleurs de sommet (peintes dans Blender), sinon selon la hauteur dans le modèle'),
    description: '« modeles "sapin.glb" selon arbres avec feuillage » ou « modele "buisson.glb" a 2, 0, 1 avec feuillage » : le modèle plie au vent de la scène, le pied immobile, la cime le plus.',
    exemple: GARAGE('        vent venant de 1, 0, 0 avec force 0,6\n        modele "voiture.glb" a 0, 0, 0 avec feuillage\n'),
  }),
  mot({
    mot: 'halo', categorie: 'option', concept: 'jeuTroisD.halo', contextes: ['tournure'],
    cibles: jeu('halo (bloom) : descente et remontée en 5 niveaux (4 sur téléphone), mêlé à l’image'),
    description: '« rendu realiste avec halo 0,6 » : la force du halo autour des lumières fortes et des lueurs, de 0 à 1 (0,4 sans réglage) ; « rendu realiste sans halo » le retire.',
    exemple: GARAGE('        rendu realiste avec halo 0,6\n' + CUBE3D),
  }),
  mot({
    mot: 'contact', categorie: 'option', concept: 'jeuTroisD.ombreDeContact', contextes: ['tournure'],
    cibles: jeu('occlusion ambiante à l’écran (8 échantillons, moyennés par le lissage)'),
    description: '« rendu realiste sans ombre de contact » : retire l’ombre de contact, l’assombrissement des recoins et des objets posés que le rendu réaliste ajoute.',
    exemple: GARAGE('        rendu realiste sans ombre de contact\n' + CUBE3D),
  }),
  mot({
    mot: 'flou', categorie: 'option', concept: 'jeuTroisD.flou', contextes: ['tournure'],
    cibles: jeu('force de la profondeur de champ (rayon du flou)'),
    description: '« mise au point sur voiture avec flou 0,4 » : la force du flou hors de la distance nette, de 0 à 1 (0,5 sans réglage).',
    exemple: GARAGE('        rendu realiste\n        mise au point a 12 metres avec flou 0,4\n' + CUBE3D),
  }),
  mot({
    mot: 'fondu', categorie: 'option', concept: 'jeuTroisD.fondu', contextes: ['tournure'],
    cibles: jeu('transition douce (slerp sur les os) lors d’un changement d’animation d’un modèle 3d'),
    description: '« modele "voyageur.glb" a … avec animation allure en fondu de 0,25 seconde » : glisse doucement de l’ancienne pose vers la nouvelle pendant la durée indiquée (en secondes ou millisecondes) quand l’animation change.',
    exemple: GARAGE('        modele "voyageur.glb" a voiture.x, voiture.y, voiture.z avec animation allure en fondu de 0,25 seconde\n', '', '    variable allure = "marcher"\n'),
  }),
  mot({
    mot: 'melange', accentue: 'mélange', categorie: 'option', concept: 'jeuTroisD.melange', contextes: ['tournure'],
    cibles: jeu('mélange continu de deux animations (quaternions slerp + déformation sur la carte graphique)'),
    description: '« modele "voyageur.glb" a … avec melange de "marcher" et "courir" par facteur » : mélange en continu deux animations selon un facteur entre 0 (première) et 1 (seconde). Peut aussi se combiner avec « sans boucle » et « vitesse ».',
    exemple: GARAGE('        modele "voyageur.glb" a voiture.x, voiture.y, voiture.z avec melange de "marcher" et "courir" par facteur\n', '', '    variable facteur = 0,5\n'),
  }),
  mot({
    mot: 'terrain', categorie: 'element', concept: 'jeuTroisD.terrain', contextes: ['tournure'],
    cibles: jeu('terrain converti en .hterr (tuiles LOD avec jupes, HeightFieldShape dans Jolt, altitude bilinéaire)'),
    description: '« terrain "vallee.png" a 0, 0, 0 de 500 par 500 metres et hauteur 80 metres avec materiau "herbe" et materiau de pente "roche" » : carte de hauteurs PNG en niveaux de gris (8 ou 16 bits) convertie à la compilation ; solide dans la physique ; son altitude se lit avec « hauteur du terrain "vallee.png" a x, z » (0 en dehors).',
    exemple: GARAGE('        terrain "vallee.png" a 0, 0, 0 de 200 par 200 metres et hauteur 40 metres avec materiau "herbe"\n', '', '    materiau "herbe" avec couleur "#4d8a3b"\n'),
  }),
  mot({
    mot: 'pente', categorie: 'option', concept: 'jeuTroisD.pente', contextes: ['tournure'],
    cibles: jeu('mélange automatique entre le matériau du terrain et le matériau de pente au-delà de 35°'),
    description: '« et materiau de pente "roche" » sur un terrain : fait apparaître progressivement le second matériau sur les versants raides (au-delà de 35°).',
    exemple: GARAGE('        terrain "vallee.png" a 0, 0, 0 de 200 par 200 metres et hauteur 40 metres avec materiau "herbe" et materiau de pente "roche"\n', '', '    materiau "herbe" avec couleur "#4d8a3b"\n    materiau "roche" avec couleur gris et rugosite 0,9\n'),
  }),
  mot({
    mot: 'relief', categorie: 'option', concept: 'jeuTroisD.relief', contextes: ['tournure'],
    cibles: jeu('carte de normales en espace tangent (PNG, JPEG, WebP ou KTX2)'),
    description: '« avec relief "roche-relief.ktx2" » sur un matériau : perturbe les normales de la surface à partir d’une carte de relief.',
    exemple: GARAGE('        cube a 0, 0, 0 de 1 par 1 par 1 avec materiau "roche"\n', '', '    materiau "roche" avec couleur gris et relief "roche-relief.ktx2"\n'),
  }),
  mot({
    mot: 'repetition', accentue: 'répétition', categorie: 'option', concept: 'jeuTroisD.repetition', contextes: ['tournure'],
    cibles: jeu('multiplication des coordonnées de texture (UV) pour carreler une grande surface'),
    description: '« et repetition 12 » sur un matériau : répète la texture, le relief et la carte de rugosité sur la surface (nombre > 0).',
    exemple: GARAGE('        plan a 0, 0, 0 de 50 par 50 avec materiau "herbe"\n', '', '    materiau "herbe" avec couleur "#4d8a3b" et repetition 12\n'),
  }),
  mot({
    mot: 'modeles', accentue: 'modèles', categorie: 'element', concept: 'jeuTroisD.modeles', contextes: ['tournure'],
    cibles: jeu('instanciation GPU (drawElementsInstanced / instance_id / DrawIndexedInstanced), élagage hors caméra et portée'),
    description: '« modeles "sapin.glb" selon foret avec portee 250 metres et modele lointain "sapin-loin.glb" apres 80 metres » : dessine une liste de fiches (x, y, z, et facultativement rotation ou rx/ry/rz et echelle) par instanciation GPU en un appel par modèle et par niveau de détail, avec élagage hors du champ de la caméra et au-delà de la portée (300 mètres par défaut).',
    exemple: GARAGE('        modeles "sapin.glb" selon foret avec portee 250 metres\n', '', '    variable foret = [fiche avec x 0 et y 0 et z -20 et rotation 45 et echelle 1]\n'),
  }),
  mot({
    mot: 'lointain', categorie: 'option', concept: 'jeuTroisD.lointain', contextes: ['tournure'],
    cibles: jeu('bascule de niveau de détail (LOD) avec marge d’hystérésis ±5 % autour du seuil'),
    description: '« modele lointain "sapin-loin.glb" apres 80 metres » (sur « modeles » ou « modele ») : remplace automatiquement le maillage détaillé par un modèle plus léger au-delà de la distance indiquée, avec une marge de ±5 % qui évite tout scintillement autour du seuil.',
    exemple: GARAGE('        modele "tour.glb" a 120, 0, -90 avec modele lointain "tour-loin.glb" apres 100 metres\n'),
  }),
  // ─── Le son 3d (niveau 5G, phrases 51 et 52) ───
  mot({
    mot: 'son', categorie: 'element', concept: 'jeuTroisD.son', contextes: ['tournure'],
    cibles: jeu('Web Audio : PannerNode HRTF, distance et Doppler calculés par Humalis ; miniaudio sur iPhone, Android et Windows'),
    description: '« son "riviere.wav" a 12, 0, -20 en boucle avec portee 40 metres et volume 0,7 », « son "moteur.wav" sur voiture en boucle » : une source sonore placée dans la scène 3d, ou qui suit une fiche. On l’entend depuis la caméra : plus fort de près, à gauche ou à droite, plus aigu quand elle approche ; muette au-delà de la portée (50 mètres par défaut).',
    exemple: GARAGE('        son "moteur.wav" sur voiture en boucle avec portee 60 metres\n'),
  }),
  mot({
    mot: 'acoustique', categorie: 'element', concept: 'jeuTroisD.acoustique', contextes: ['tournure'],
    cibles: jeu('réverbération à convolution (ConvolverNode) ; Freeverb sur iPhone, Android et Windows'),
    description: '« acoustique "grotte" » : l’écho du lieu où l’on se trouve (exterieur, foret, salle, couloir, grotte, cathedrale). Une scène 3d en a une seule ; la changer glisse en une seconde.',
    exemple: GARAGE('        acoustique "grotte"\n'),
  }),
  mot({
    mot: 'reverberation', accentue: 'réverbération', categorie: 'option', concept: 'jeuTroisD.reverberation', contextes: ['tournure'],
    cibles: jeu('part humide de la réverbération'),
    description: '« acoustique "grotte" avec reverberation 0,7 » : la force de l’écho, de 0 (aucun) à 1 (le plus fort), à la place de celle de l’ambiance.',
    exemple: GARAGE('        acoustique "grotte" avec reverberation 0,7\n'),
  }),
  mot({
    mot: 'etouffent', accentue: 'étouffent', categorie: 'option', concept: 'jeuTroisD.etouffent', contextes: ['tournure'],
    cibles: jeu('rayon de la physique entre la caméra et chaque source, dix fois par seconde ; filtre passe-bas et gain réduit derrière un mur'),
    description: '« acoustique "foret" avec murs qui etouffent le son » : un mur solide entre la caméra et une source rend le son plus sourd et plus faible. La scène doit avoir de la physique (la gravité).',
    exemple: PHYSIQUE('        acoustique "foret" avec murs qui etouffent le son\n        son "riviere.wav" a 12, 0, -20 en boucle\n', '', '').replace('scene 3d "garage" de 800 par 500 avec description "Le garage"', 'scene 3d "garage" de 800 par 500 avec description "Le garage" et gravite 9,81'),
  }),
  mot({
    mot: 'depuis', categorie: 'option', concept: 'jeuTroisD.depuis', contextes: ['interaction'],
    cibles: jeu('un son ponctuel placé dans l’espace (PannerNode, ou miniaudio), atténué par la distance'),
    description: '« jouer le son "cloche.wav" depuis cloche » dans une page qui a une scène 3d : le son part de la fiche (qui a x, y, z et rayon), une fois.',
    exemple: GARAGE('        cube a voiture.x, voiture.y, voiture.z de 2 par 1 par 4\n', '    bouton "Klaxon"\n    quand l\'utilisateur clique sur "Klaxon" :\n        jouer le son "klaxon.wav" depuis voiture\n').replace('et rotation 0\n', 'et rotation 0 et rayon 1\n'),
  }),
  // ─── Le niveau 5E : monde par morceaux (phrase 48) ───
  mot({
    mot: 'zone', categorie: 'element', concept: 'jeuTroisD.zone', contextes: ['tournure'],
    cibles: jeu('chargement et déchargement automatiques autour de la caméra (marge 15 %, décodage hors fil principal, libération GPU/physique sans fuite)'),
    description: '« zone "village" autour de 200, 0, -150 de rayon 180 metres : » : regroupe des formes 3d qui se chargent quand la caméra (ou la fiche suivie) entre dans le rayon et se déchargent automatiquement au-delà de 115 % du rayon. L’état se teste avec « si la zone "village" est chargee : ».',
    exemple: GARAGE('        zone "village" autour de 200, 0, -150 de rayon 180 metres :\n            cube a 200, 1, -150 de 4 par 2 par 4\n'),
  }),
  mot({
    mot: 'morceau', categorie: 'element', concept: 'jeuTroisD.morceau', contextes: ['tournure'],
    cibles: jeu('fichier .hscene validé et converti en binaire HSCN à la compilation, chargé en arrière-plan'),
    description: '« morceau "foret-nord.hscene" autour de 0, 0, -400 de rayon 240 metres » : charge un quartier 3d décrit dans un fichier .hscene séparé, converti à la compilation et lu en arrière-plan sans bloquer les 60 images par seconde. Son nom de zone est celui du fichier sans .hscene (« si la zone "foret-nord" est chargee : »).',
    exemple: GARAGE('        morceau "foret-nord.hscene" autour de 0, 0, -400 de rayon 240 metres\n'),
  }),
  mot({
    mot: 'autour', categorie: 'option', concept: 'jeuTroisD.autour', contextes: ['tournure'],
    cibles: jeu('centre (x, y, z) d’une zone ou d’un morceau'),
    description: '« zone "village" autour de 200, 0, -150 de rayon 180 metres : » : indique le centre 3d de la sphère de chargement.',
    exemple: GARAGE('        zone "village" autour de 200, 0, -150 de rayon 180 metres :\n            cube a 200, 1, -150 de 4 par 2 par 4\n'),
  }),
  mot({
    mot: 'chargee', accentue: 'chargée', variantes: ['charge', 'charges', 'chargees'], categorie: 'comparaison', concept: 'jeuTroisD.zoneChargee', contextes: ['tournure'],
    cibles: jeu('jeuZoneChargee / Camera3dHumalis.zoneChargee'),
    description: '« si la zone "village" est chargee : » (ou « n\'est pas chargee ») : vrai quand la zone ou le morceau a fini de charger ses modèles et terrains et est actif dans la scène 3d.',
    exemple: GARAGE('        zone "village" autour de 200, 0, -150 de rayon 180 metres :\n            cube a 200, 1, -150 de 4 par 2 par 4\n', '    a chaque image :\n        si la zone "village" est chargee :\n            changer voiture.x par voiture.x\n'),
  }),
  // ─── Le niveau 6C : le décor préparé dans l'éditeur de scène (phrase 53) ───
  mot({
    mot: 'decor', accentue: 'décor', categorie: 'element', concept: 'jeuTroisD.decor', contextes: ['tournure'],
    cibles: jeu('fichier .hscene converti en binaire HSCN à la compilation (un par place), chargé dès le départ et jamais déchargé'),
    description: '« decor "village.hscene" » ou « decor "village.hscene" a 100, 0, -50 » dans une scène 3d : pose tout un fichier .hscene, préparé dans l’éditeur de scène (humalis editer), toujours chargé. La place, en nombres écrits, décale chaque forme et chaque repère du fichier.',
    exemple: GARAGE('        decor "village.hscene" a 100, 0, -50\n'),
  }),
  mot({
    mot: 'repere', accentue: 'repère', categorie: 'element', concept: 'jeuTroisD.repere', contextes: ['tournure'],
    cibles: jeu('lu à la compilation : une fiche x, y, z, rotation écrite telle quelle dans le code de chaque plateforme'),
    description: 'Dans un fichier .hscene, « repere "depart" a 12, 0, -30 avec rotation 90 degres » pose un point nommé, invisible. Dans le programme, « repere "depart" dans "village.hscene" » rend sa fiche x, y, z, rotation : sa place dans le monde (avec la place du décor qui pose le fichier).',
    exemple: GARAGE('        decor "village.hscene"\n', '    variable depart = repere "depart" dans "village.hscene"\n'),
  }),
  // ─── Le niveau 5F : chemins et navigation (phrase 50) ───
  mot({
    mot: 'navigation', categorie: 'element', concept: 'jeuTroisD.navigation', contextes: ['tournure'],
    cibles: jeu('carte navigable (.hnav) construite à la compilation depuis le terrain et les formes immobiles (algorithmes de Recast)'),
    description: '« navigation pour marcheur de hauteur 1,8 metres et rayon 0,4 metre » dans une scène 3d (réglages : « avec pente maximale 45 degres et hauteur de marche 0,4 metre ») : construit à la compilation la carte des endroits où le marcheur passe, en contournant murs, falaises et pentes trop raides ; « chemin depuis … vers … » y cherche les étapes.',
    exemple: GARAGE('        plan a 0, 0, 0 de 40 par 40\n        navigation pour marcheur de hauteur 1,8 metres et rayon 0,4 metre\n'),
  }),
  mot({
    mot: 'marcheur', categorie: 'option', concept: 'jeuTroisD.marcheur', contextes: ['tournure'],
    cibles: jeu('hauteur, rayon, pente maximale et hauteur de marche de la carte navigable'),
    description: '« navigation pour marcheur de hauteur 1,8 metres et rayon 0,4 metre » : la taille de celui qui marche ; la carte garde une marge de son rayon le long des murs et ne passe que sous des plafonds plus hauts que lui.',
    exemple: GARAGE('        plan a 0, 0, 0 de 40 par 40\n        navigation pour marcheur de hauteur 1,8 metres et rayon 0,4 metre avec hauteur de marche 0,3 metre\n'),
  }),
  mot({
    mot: 'chemin', categorie: 'valeur', concept: 'jeuTroisD.chemin', contextes: ['tournure'],
    cibles: jeu('jeuChemin / NavigationHumalis.chemin : A* sur les polygones, entonnoir et lissage'),
    description: '« chemin depuis sentinelle vers voyageur » : la liste des étapes { x, y, z } du plus court chemin sur la carte navigable de la scène (le départ, chaque coin, l’arrivée) ; vide s’il n’y a pas de passage.',
    exemple: GARAGE('        plan a 0, 0, 0 de 40 par 40\n        navigation pour marcheur de hauteur 1,8 metres et rayon 0,4 metre\n', '    a chaque image :\n        changer etapes par chemin depuis voiture vers cible\n', '    variable cible = fiche avec x 10 et y 0 et z 10\n    variable etapes = [fiche avec x 0 et y 0 et z 0]\n'),
  }),
  // ─── L'interface par-dessus une scène (I1 à I3, validées le 2 décembre 2026) ───
  mot({
    mot: 'dessus', categorie: 'element', concept: 'jeu.parDessus', contextes: ['tournure'],
    cibles: jeu('<div class="humalis-par-dessus"> au-dessus du canevas (grille des neuf places, zone sûre) ; vue de dessus : seconde passe découpée'),
    description: '« par-dessus la scene : » (dans une scène, une fois) pose des éléments de page ordinaires qui ne bougent pas avec la caméra, chacun à sa place ; « vue de dessus de 160 par 160 en bas a gauche qui suit voiture » y pose une mini-carte (une seconde caméra vue d’en haut).',
    exemple: GARAGE(`${CUBE3D}        par-dessus la scene :\n            texte "Tour 1 sur 3" en haut a gauche\n            vue de dessus de 160 par 160 en bas a gauche qui suit voiture\n`),
  }),
  mot({
    mot: 'haut', categorie: 'option', concept: 'jeu.placeHaut', contextes: ['tournure'],
    cibles: jeu('la rangée du haut de la grille des places (zone sûre comprise)'),
    description: 'Une place par-dessus la scène : « en haut a gauche », « en haut », « en haut a droite ». Plusieurs éléments à la même place s’empilent du bord vers le centre.',
    exemple: GARAGE(`${CUBE3D}        par-dessus la scene :\n            texte "Score" en haut a gauche\n`),
  }),
  mot({
    mot: 'bas', categorie: 'option', concept: 'jeu.placeBas', contextes: ['tournure'],
    cibles: jeu('la rangée du bas de la grille des places (le premier écrit au bord)'),
    description: 'Une place par-dessus la scène : « en bas a gauche », « en bas », « en bas a droite ».',
    exemple: GARAGE(`${CUBE3D}        par-dessus la scene :\n            bouton "Pause" en bas a droite\n`),
  }),
  mot({
    mot: 'centre', categorie: 'option', concept: 'jeu.placeCentre', contextes: ['tournure'],
    cibles: jeu('le milieu de la grille des places'),
    description: 'Une place par-dessus la scène : « au centre » (et « a gauche », « a droite » au milieu des bords).',
    exemple: GARAGE(`${CUBE3D}        par-dessus la scene :\n            texte "Prêt ?" au centre avec taille tres_grande\n`),
  }),
  // ─── Les mesures de la scène (niveau 6, phrase 59) ───
  mot({
    mot: 'mesures', categorie: 'valeur', concept: 'jeu.mesures', contextes: ['tournure'],
    cibles: jeu('bandeau discret et fiche { images_par_seconde, duree_ms, logique_ms, physique_ms, dessin_ms, appels, triangles, textures_mo } (moyenne glissante 500 ms) ; zéro coût sans la phrase ni --mesurer'),
    description: '« montrer les mesures de la scene » (dans une scène 2d ou 3d) affiche un bandeau discret et accessible ; « mesures de la scene » (ou « mesures de la scene "nom" ») rend la fiche des 8 mesures moyennées sur une demi-seconde.',
    exemple: GARAGE(`${CUBE3D}        montrer les mesures de la scene\n`, '    a chaque image :\n        variable perf = mesures de la scene\n        si perf.images_par_seconde est inferieur a 30 :\n            changer qualite par 1\n', '    variable qualite = 3\n'),
  }),
  // ─── Zone 8 (P1) : caméra cinéma (focale et ouverture) ───
  mot({
    mot: 'focale', categorie: 'option', concept: 'jeuTroisD.focale', contextes: ['option'],
    cibles: jeu('fov = 2·atan(12 / focale) en degrés (capteur plein format 36 × 24 mm, 10 à 300 mm)'),
    description: '« avec focale 35 millimetres » sur une caméra 3d (exclusive avec « champ de vision ») : règle l’angle de champ comme un objectif plein format (10 à 300 mm).',
    exemple: GARAGE(`        camera a 12, 2,5, 16 regardant 0, 1,5, 0 avec focale 35 millimetres\n${CUBE3D}`),
  }),
  mot({
    mot: 'ouverture', categorie: 'option', concept: 'jeuTroisD.ouverture', contextes: ['option'],
    cibles: jeu('diaphragme f-stop (1 à 22) : règle le flou de « mise au point » quand il n’est pas écrit'),
    description: '« et ouverture 2,8 » sur une caméra 3d (de 1 à 22) : règle la profondeur de champ quand « mise au point » est présente.',
    exemple: GARAGE(`        rendu realiste\n        mise au point a 8 metres\n        camera a 12, 2,5, 16 regardant 0, 1,5, 0 avec focale 35 millimetres et ouverture 2,8\n${CUBE3D}`),
  }),
  // ─── Zone 8 (P4 à P12) : séquences cinématographiques ───
  mot({
    mot: 'sequence', accentue: 'séquence', categorie: 'element', concept: 'jeuTroisD.sequence', contextes: ['miseEnPage'],
    cibles: jeu('lecteur déterministe de séquence (humalis/sequence.js / humalis_sequence.gd)'),
    description: '« sequence "nom" [de L par H] [a N images par seconde] [pendant D secondes] : » dans une page contenant une « scene 3d » : découpe une mise en scène en plans ordonnés (mouvements de caméra, focale, ciel, objets, fondus), jouée en aperçu temps réel ou par « jouer la sequence "nom" ».',
    exemple: GARAGE(
      `        camera a 0, 2, 8 regardant 0, 0, 0\n${CUBE3D}`,
      '    sequence "presentation" de 1280 par 720 a 24 images par seconde :\n        qualite cinema\n        plan "arrivee" de 0 a 4 secondes :\n            deplacer camera de 10, 3, 12 vers 4, 2, 6 regardant 0, 0, 0 avec courbe douce\n            regler focale a 35 millimetres\n',
    ),
  }),
  mot({
    mot: 'qualite', accentue: 'qualité', categorie: 'option', concept: 'jeuTroisD.qualiteSequence', contextes: ['option'],
    cibles: jeu('niveau de rendu d’une séquence : apercu, haute, cinema ou photo'),
    description: 'Dans une séquence, « qualite apercu | haute | cinema | photo » choisit le niveau de rendu (par défaut : cinema).',
    exemple: GARAGE(
      `        camera a 0, 2, 8 regardant 0, 0, 0\n${CUBE3D}`,
      '    sequence "presentation" :\n        qualite cinema\n        plan "un" de 0 a 2 secondes :\n            regler focale a 35 millimetres\n',
    ),
  }),
  mot({
    mot: 'courbe', categorie: 'option', concept: 'jeuTroisD.courbeSequence', contextes: ['option'],
    cibles: jeu('interpolation cubique douce t²(3 − 2t) ou linéaire'),
    description: 'Dans un plan de séquence, « avec courbe douce » amortit le départ et l’arrivée d’un mouvement de caméra ou d’objet (sinon « avec lineaire »).',
    exemple: GARAGE(
      `        camera a 0, 2, 8 regardant 0, 0, 0\n${CUBE3D}`,
      '    sequence "presentation" :\n        plan "un" de 0 a 3 secondes :\n            deplacer camera de 0, 2, 10 vers 5, 2, 10 regardant 0, 0, 0 avec courbe douce\n',
    ),
  }),
  mot({
    mot: 'animer', categorie: 'action', concept: 'jeuTroisD.animerSequence', contextes: ['tournure'],
    cibles: jeu('interpolation déterministe de focale, heure du ciel, exposition ou mise au point sur la durée du plan'),
    description: 'Dans un plan de séquence, anime la focale (« animer focale de 35 vers 85 millimetres »), l’heure du ciel (« animer heure du ciel de 16,5 vers 18,5 »), l’exposition ou la distance de mise au point.',
    exemple: GARAGE(
      `        ciel avec heure 16,5 et nuages 0,2\n        camera a 0, 2, 8 regardant 0, 0, 0\n${CUBE3D}`,
      '    sequence "presentation" :\n        plan "un" de 0 a 4 secondes :\n            animer heure du ciel de 16,5 vers 18,5\n',
    ),
  }),
  // ─── Les lumières de studio et d'architecture (Zone 8, P2 et P3) ───
  mot({
    mot: 'projecteur', categorie: 'element', concept: 'jeuTroisD.projecteur', contextes: ['tournure'],
    cibles: jeu('cône dirigé dans les nuanceurs (SpotLight3D dans Godot, ASpotLight dans Unreal Engine 5)'),
    description: '« projecteur a x, y, z regardant x2, y2, z2 avec angle 45 degres et intensite 8 et couleur "#fff1d6" et portee 15 metres [et ombres] » : une lumière conique dirigée (angle de 5 à 170 degrés, 45 par défaut).',
    exemple: GARAGE(`${CUBE3D}        projecteur a 4, 3,2, 2 regardant 4, 0, 2 avec angle 45 degres et intensite 8 et couleur "#fff1d6" et portee 15 metres\n`),
  }),
  mot({
    mot: 'panneau lumineux', categorie: 'element', concept: 'jeuTroisD.panneauLumineux', contextes: ['tournure'],
    cibles: jeu('surface rectangulaire douce dans les nuanceurs (ARectLight dans Unreal Engine 5, lumière douce dans Godot)'),
    description: '« panneau lumineux a x, y, z de L par H regardant x2, y2, z2 avec intensite 6 et couleur "#f7fbff" [et portee P metres] [et ombres] » : une surface rectangulaire lumineuse dirigée pour l’architecture et le studio.',
    exemple: GARAGE(`${CUBE3D}        panneau lumineux a 0, 4, 2 de 4 par 1,5 regardant 0, 0,8, 0 avec intensite 6 et couleur "#f7fbff"\n`),
  }),
];
