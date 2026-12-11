import type { EntreeErreur, GroupeErreur } from './erreurs';

const p = (texte: string) => texte.replace(/^\n/, '');
const scene = (ligne: string) =>
  p(`
page "studio" :
    titre "Studio"
    scene 3d "studio" de 960 par 540 avec description "Une scène de studio" :
        camera a 0, 2, 8 regardant 0, 1, 0
        ${ligne}
`);

const e = (
  id: string,
  groupe: GroupeErreur,
  titre: string,
  explication: string,
  correction: string,
  fautif: string,
  corrige: string,
  motif: string,
): EntreeErreur => ({
  id,
  groupe,
  titre,
  explication,
  correction,
  fautif,
  corrige,
  motif,
  gravite: 'erreur',
  sites: 1,
  atteignable: true,
});

const OK_PROJ = scene('projecteur a 4, 3,2, 2 regardant 4, 0, 2 avec angle 45 degres et intensite 8 et couleur "#fff1d6" et portee 15 metres');
const OK_PAN = scene('panneau lumineux a 0, 4, 2 de 4 par 1,5 regardant 0, 0,8, 0 avec intensite 6 et couleur "#f7fbff"');

export const ENTREES_ERREURS_UNREAL: EntreeErreur[] = [
  e(
    'unreal-studio-place-manquante',
    'grammaire',
    'Projecteur ou panneau lumineux sans « a »',
    'Un projecteur ou un panneau lumineux dit toujours où il est placé dans la scène 3D, après « a ».',
    'Ajoute « a x, y, z » juste après « projecteur » ou « panneau lumineux ».',
    scene('projecteur regardant 0, 0, 0'),
    OK_PROJ,
    'a sa place, après « a »',
  ),
  e(
    'unreal-studio-place-trois-nombres',
    'grammaire',
    'Place 3D incomplète sur un projecteur ou panneau lumineux',
    'En 3D, une position ou une cible s’écrit toujours en trois coordonnées x, y, z séparées par une virgule et une espace.',
    'Écris trois nombres : x, y, z.',
    scene('projecteur a 4, 3 regardant 0, 0, 0'),
    OK_PROJ,
    'une place a trois nombres séparés par une virgule et une espace (x, y, z)',
  ),
  e(
    'unreal-studio-panneau-taille',
    'grammaire',
    'Panneau lumineux sans taille « de L par H »',
    'Un panneau lumineux est une surface rectangulaire : il attend ses dimensions largeur par hauteur après « de ».',
    'Ajoute « de L par H » avant « regardant ».',
    scene('panneau lumineux a 0, 4, 2 regardant 0, 0, 0'),
    OK_PAN,
    'un panneau lumineux a sa taille, largeur par hauteur',
  ),
  e(
    'unreal-studio-panneau-par',
    'grammaire',
    'Panneau lumineux sans « par » entre largeur et hauteur',
    'Les deux dimensions d’un panneau lumineux (largeur et hauteur) se séparent par « par ».',
    'Écris « de 4 par 1,5 ».',
    scene('panneau lumineux a 0, 4, 2 de 4 regardant 0, 0, 0'),
    OK_PAN,
    'deux tailles séparées par « par » (largeur par hauteur)',
  ),
  e(
    'unreal-studio-regardant',
    'grammaire',
    'Projecteur ou panneau lumineux sans « regardant »',
    'Un projecteur ou un panneau lumineux est une lumière dirigée : il doit indiquer le point vers lequel il éclaire.',
    'Ajoute « regardant x, y, z ».',
    scene('projecteur a 4, 3, 2 avec intensite 8'),
    OK_PROJ,
    'cette lumière dit ce qu’elle regarde, après « regardant »',
  ),
  e(
    'unreal-studio-reglage-nombre',
    'grammaire',
    'Réglage sans nombre sur un projecteur ou panneau lumineux',
    'Les réglages angle, intensite et portee attendent un nombre.',
    'Écris un nombre après le nom du réglage.',
    scene('projecteur a 4, 3, 2 regardant 4, 0, 2 avec angle'),
    OK_PROJ,
    'il manque un nombre pour ce réglage',
  ),
  e(
    'unreal-studio-reglage-unite',
    'grammaire',
    'Unité invalide sur un réglage de projecteur ou panneau lumineux',
    'L’angle d’un projecteur s’exprime en degrés, et la portée ou la taille en mètres.',
    'Utilise « degres » pour l’angle et « metres » pour la portée ou les dimensions.',
    scene('projecteur a 4, 3, 2 regardant 4, 0, 2 avec angle 45 metres'),
    OK_PROJ,
    'ne va pas comme unité ici',
  ),
  e(
    'unreal-studio-reglage-inconnu',
    'grammaire',
    'Réglage inconnu sur un projecteur ou panneau lumineux',
    'Un projecteur règle angle, intensite, couleur, portee et ombres ; un panneau lumineux règle intensite, couleur, portee et ombres.',
    'Retire le réglage inconnu ou choisis-en un dans la liste proposée.',
    scene('panneau lumineux a 0, 4, 2 de 4 par 1,5 regardant 0, 0, 0 avec angle 45 degres'),
    OK_PAN,
    'ne se règle pas ici. Réglages possibles :',
  ),
  e(
    'unreal-studio-de-trop',
    'grammaire',
    'Mots en trop en fin de ligne sur un projecteur ou panneau lumineux',
    'Des mots restent après la fin de la phrase du projecteur ou du panneau lumineux.',
    'Relie les réglages avec « avec » puis « et », ou retire les mots en trop.',
    scene('projecteur a 4, 3, 2 regardant 4, 0, 2 vite'),
    OK_PROJ,
    'est de trop : projecteur a',
  ),
  e(
    'unreal-studio-angle-bornes',
    'sens',
    'Angle d’un projecteur hors de 5 à 170 degrés',
    'L’ouverture d’un cône de projecteur est comprise entre 5 et 170 degrés.',
    'Choisis un angle entre 5 et 170 degrés, par exemple 45 degres.',
    scene('projecteur a 4, 3, 2 regardant 4, 0, 2 avec angle 180 degres'),
    OK_PROJ,
    'l’angle d’un projecteur va de 5 à 170 degrés',
  ),
  e(
    'unreal-studio-meme-place',
    'sens',
    'Projecteur ou panneau lumineux qui regarde sa propre place',
    'La cible après « regardant » ne peut pas être identique à la position de la lumière, sinon la direction est indéfinie.',
    'Indique un point cible différent de la position de la lumière.',
    scene('projecteur a 4, 3, 2 regardant 4, 3, 2'),
    OK_PROJ,
    'ne peut pas regarder sa propre place',
  ),
];
