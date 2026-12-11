/**
 * Le catalogue des messages d'erreur de la Zone 8 (caméra cinéma P1 et séquences P4 à P12).
 * Plage de codes réservée dans catalogue/codes.ts : HUM-4600 à HUM-4699.
 */
import type { EntreeErreur } from './erreurs';

const e = (
  id: string,
  groupe: EntreeErreur['groupe'],
  titre: string,
  explication: string,
  correction: string,
  fautif: string,
  corrige: string,
  motif: string,
  options: { gravite?: 'erreur' | 'avertissement'; sites?: number; atteignable?: boolean; fichiers?: Readonly<Record<string, string>> } = {},
): EntreeErreur => ({
  id,
  groupe,
  titre,
  explication,
  correction,
  fautif,
  corrige,
  motif,
  gravite: options.gravite ?? 'erreur',
  sites: options.sites ?? 1,
  atteignable: options.atteignable ?? true,
  ...(options.fichiers ? { fichiers: options.fichiers } : {}),
});

const p = (texte: string): string => texte.replace(/^\n/, '').replace(/\n\s*$/, '');

export const ENTREES_ERREURS_SEQUENCES: EntreeErreur[] = [
  // ─── P1 : caméra cinéma (focale et ouverture) ───
  e(
    'camera-cinema-ouverture-manquante',
    'grammaire',
    'Une ouverture de caméra sans nombre',
    'Sur une caméra 3D, « ouverture » règle le diaphragme (par exemple 2,8). Un nombre manque après le mot.',
    'Écrivez un nombre de 1 à 22 après « ouverture » : avec ouverture 2,8.',
    p(`
page "studio" :
    titre "Studio"
    scene 3d "studio" de 800 par 600 avec description "Studio" :
        camera a 0, 2, 8 regardant 0, 0, 0 avec ouverture
        cube a 0, 0, 0 de 1 par 1 par 1
`),
    p(`
page "studio" :
    titre "Studio"
    scene 3d "studio" de 800 par 600 avec description "Studio" :
        camera a 0, 2, 8 regardant 0, 0, 0 avec ouverture 2,8
        cube a 0, 0, 0 de 1 par 1 par 1
`),
    'il manque la valeur de l’ouverture',
  ),
  e(
    'camera-cinema-champ-et-focale',
    'sens',
    'Une caméra avec champ de vision et focale à la fois',
    'La focale (en millimètres) et le champ de vision (en degrés) règlent tous les deux l’ouverture angulaire de la caméra : ils s’excluent mutuellement.',
    'Gardez soit « avec focale 35 millimetres », soit « avec champ de vision 60 degres ».',
    p(`
page "studio" :
    titre "Studio"
    scene 3d "studio" de 800 par 600 avec description "Studio" :
        camera a 0, 2, 8 regardant 0, 0, 0 avec champ de vision 60 degres et focale 35 millimetres
        cube a 0, 0, 0 de 1 par 1 par 1
`),
    p(`
page "studio" :
    titre "Studio"
    scene 3d "studio" de 800 par 600 avec description "Studio" :
        camera a 0, 2, 8 regardant 0, 0, 0 avec focale 35 millimetres
        cube a 0, 0, 0 de 1 par 1 par 1
`),
    'la caméra prend « champ de vision » ou « focale », pas les deux',
  ),
  e(
    'camera-cinema-focale-bornes',
    'sens',
    'Une focale hors des bornes (10 à 300 mm)',
    'Sur un capteur plein format 36 × 24 mm, la focale acceptée va de 10 mm (très grand angle) à 300 mm (téléobjectif).',
    'Choisissez une focale comprise entre 10 et 300 millimètres (par exemple 24, 35, 50 ou 85 millimetres).',
    p(`
page "studio" :
    titre "Studio"
    scene 3d "studio" de 800 par 600 avec description "Studio" :
        camera a 0, 2, 8 regardant 0, 0, 0 avec focale 5 millimetres
        cube a 0, 0, 0 de 1 par 1 par 1
`),
    p(`
page "studio" :
    titre "Studio"
    scene 3d "studio" de 800 par 600 avec description "Studio" :
        camera a 0, 2, 8 regardant 0, 0, 0 avec focale 35 millimetres
        cube a 0, 0, 0 de 1 par 1 par 1
`),
    'la focale va de 10 à 300 millimètres',
  ),
  e(
    'camera-cinema-ouverture-bornes',
    'sens',
    'Une ouverture hors des bornes (f/1 à f/22)',
    'L’ouverture d’un objectif photo va de 1 (très ouverte, fond très flou) à 22 (fermée, presque tout est net).',
    'Choisissez une ouverture comprise entre 1 et 22 (par exemple 2,8 ou 4).',
    p(`
page "studio" :
    titre "Studio"
    scene 3d "studio" de 800 par 600 avec description "Studio" :
        camera a 0, 2, 8 regardant 0, 0, 0 avec ouverture 32
        cube a 0, 0, 0 de 1 par 1 par 1
`),
    p(`
page "studio" :
    titre "Studio"
    scene 3d "studio" de 800 par 600 avec description "Studio" :
        camera a 0, 2, 8 regardant 0, 0, 0 avec ouverture 2,8
        cube a 0, 0, 0 de 1 par 1 par 1
`),
    'l’ouverture va de 1 à 22',
  ),

  // ─── P4 à P12 : séquences, plans et lecture en jeu ───
  e(
    'sequence-sans-scene-3d',
    'sens',
    'Une séquence dans une page sans scène 3D',
    'Un bloc « sequence » met en scène et anime la scène 3D de sa page. Sans « scene 3d », elle n’a rien à filmer.',
    'Ajoutez une « scene 3d » dans la même page avant la séquence.',
    p(`
page "vide" :
    titre "Vide"
    sequence "intro" :
        plan "p1" de 0 a 2 secondes :
            regler focale a 35 millimetres
`),
    p(`
page "vide" :
    titre "Vide"
    scene 3d "studio" de 1280 par 720 avec description "Studio" :
        cube a 0, 0, 0 de 1 par 1 par 1
    sequence "intro" :
        plan "p1" de 0 a 2 secondes :
            regler focale a 35 millimetres
`),
    'demande une « scene 3d » dans la même page',
  ),
  e(
    'sequence-doublon',
    'sens',
    'Deux séquences du même nom dans la même page',
    'Chaque séquence d’une page porte un nom distinct afin que « jouer la sequence "…" » sache laquelle lancer.',
    'Donnez un nom différent à la seconde séquence (par exemple "jour" et "nuit").',
    p(`
page "villa" :
    titre "Villa"
    scene 3d "villa" de 1280 par 720 avec description "Villa" :
        cube a 0, 0, 0 de 1 par 1 par 1
    sequence "intro" :
        plan "p1" de 0 a 2 secondes :
            regler focale a 35 millimetres
    sequence "intro" :
        plan "p2" de 0 a 2 secondes :
            regler focale a 50 millimetres
`),
    p(`
page "villa" :
    titre "Villa"
    scene 3d "villa" de 1280 par 720 avec description "Villa" :
        cube a 0, 0, 0 de 1 par 1 par 1
    sequence "intro" :
        plan "p1" de 0 a 2 secondes :
            regler focale a 35 millimetres
    sequence "nuit" :
        plan "p2" de 0 a 2 secondes :
            regler focale a 50 millimetres
`),
    'existe déjà dans cette page',
    { sites: 2 },
  ),
  e(
    'sequence-sans-plan',
    'sens',
    'Une séquence sans aucun plan',
    'Une séquence découpe le temps en un ou plusieurs blocs « plan "…" de T1 a T2 secondes : ».',
    'Ajoutez au moins un « plan » dans la séquence.',
    p(`
page "villa" :
    titre "Villa"
    scene 3d "villa" de 1280 par 720 avec description "Villa" :
        cube a 0, 0, 0 de 1 par 1 par 1
    sequence "intro" :
        qualite cinema
`),
    p(`
page "villa" :
    titre "Villa"
    scene 3d "villa" de 1280 par 720 avec description "Villa" :
        cube a 0, 0, 0 de 1 par 1 par 1
    sequence "intro" :
        qualite cinema
        plan "p1" de 0 a 3 secondes :
            regler focale a 35 millimetres
`),
    'doit contenir au moins un plan',
  ),
  e(
    'sequence-largeur-bornes',
    'sens',
    'Une largeur de séquence hors bornes',
    'La largeur d’une séquence doit être un entier positif d’au plus 7680 pixels (8K).',
    'Choisissez une largeur positive ≤ 7680 (par exemple 1920 ou 3840).',
    p(`
page "villa" :
    titre "Villa"
    scene 3d "villa" de 1280 par 720 avec description "Villa" :
        cube a 0, 0, 0 de 1 par 1 par 1
    sequence "intro" de 8000 par 1080 :
        plan "p1" de 0 a 2 secondes :
            regler focale a 35 millimetres
`),
    p(`
page "villa" :
    titre "Villa"
    scene 3d "villa" de 1280 par 720 avec description "Villa" :
        cube a 0, 0, 0 de 1 par 1 par 1
    sequence "intro" de 1920 par 1080 :
        plan "p1" de 0 a 2 secondes :
            regler focale a 35 millimetres
`),
    'la largeur d’une séquence doit être positive et au plus 7680 pixels',
  ),
  e(
    'sequence-hauteur-bornes',
    'sens',
    'Une hauteur de séquence hors bornes',
    'La hauteur d’une séquence doit être un entier positif d’au plus 4320 pixels (8K).',
    'Choisissez une hauteur positive ≤ 4320 (par exemple 1080 ou 2160).',
    p(`
page "villa" :
    titre "Villa"
    scene 3d "villa" de 1280 par 720 avec description "Villa" :
        cube a 0, 0, 0 de 1 par 1 par 1
    sequence "intro" de 1920 par 5000 :
        plan "p1" de 0 a 2 secondes :
            regler focale a 35 millimetres
`),
    p(`
page "villa" :
    titre "Villa"
    scene 3d "villa" de 1280 par 720 avec description "Villa" :
        cube a 0, 0, 0 de 1 par 1 par 1
    sequence "intro" de 1920 par 1080 :
        plan "p1" de 0 a 2 secondes :
            regler focale a 35 millimetres
`),
    'la hauteur d’une séquence doit être positive et au plus 4320 pixels',
  ),
  e(
    'sequence-au-dela-4k',
    'avertissement',
    'Une séquence au-delà de la 4K',
    'Une résolution supérieure à 3840 × 2160 (4K) est acceptée jusqu’à 8K, mais le rendu vidéo consommera nettement plus de mémoire et de temps.',
    'Restez en 1920 × 1080 ou 3840 × 2160 si vous n’avez pas besoin de la 8K.',
    p(`
page "villa" :
    titre "Villa"
    scene 3d "villa" de 1280 par 720 avec description "Villa" :
        cube a 0, 0, 0 de 1 par 1 par 1
    sequence "intro" de 5120 par 2880 :
        plan "p1" de 0 a 2 secondes :
            regler focale a 35 millimetres
`),
    p(`
page "villa" :
    titre "Villa"
    scene 3d "villa" de 1280 par 720 avec description "Villa" :
        cube a 0, 0, 0 de 1 par 1 par 1
    sequence "intro" de 3840 par 2160 :
        plan "p1" de 0 a 2 secondes :
            regler focale a 35 millimetres
`),
    'dépasse la 4K',
    { gravite: 'avertissement' },
  ),
  e(
    'sequence-cadence-bornes',
    'sens',
    'Une cadence hors bornes (12 à 120 images par seconde)',
    'La cadence d’une séquence va de 12 à 120 images par seconde (24 par défaut pour le cinéma).',
    'Choisissez une cadence entre 12 et 120 images par seconde (par exemple 24, 30 ou 60).',
    p(`
page "villa" :
    titre "Villa"
    scene 3d "villa" de 1280 par 720 avec description "Villa" :
        cube a 0, 0, 0 de 1 par 1 par 1
    sequence "intro" a 6 images par seconde :
        plan "p1" de 0 a 2 secondes :
            regler focale a 35 millimetres
`),
    p(`
page "villa" :
    titre "Villa"
    scene 3d "villa" de 1280 par 720 avec description "Villa" :
        cube a 0, 0, 0 de 1 par 1 par 1
    sequence "intro" a 24 images par seconde :
        plan "p1" de 0 a 2 secondes :
            regler focale a 35 millimetres
`),
    'la cadence d’une séquence va de 12 à 120 images par seconde',
  ),
  e(
    'sequence-qualite-inconnue',
    'grammaire',
    'Une qualité de rendu inconnue dans une séquence',
    'Les quatre niveaux de rendu d’une séquence sont apercu, haute, cinema et photo.',
    'Remplacez par « qualite cinema » (ou apercu, haute, photo).',
    p(`
page "villa" :
    titre "Villa"
    scene 3d "villa" de 1280 par 720 avec description "Villa" :
        cube a 0, 0, 0 de 1 par 1 par 1
    sequence "intro" :
        qualite ultra
        plan "p1" de 0 a 2 secondes :
            regler focale a 35 millimetres
`),
    p(`
page "villa" :
    titre "Villa"
    scene 3d "villa" de 1280 par 720 avec description "Villa" :
        cube a 0, 0, 0 de 1 par 1 par 1
    sequence "intro" :
        qualite cinema
        plan "p1" de 0 a 2 secondes :
            regler focale a 35 millimetres
`),
    'choisissez apercu, haute, cinema ou photo',
    { sites: 78 },
  ),
  e(
    'sequence-musique-extension',
    'sens',
    'Un format de musique non accepté dans une séquence',
    'La musique d’une séquence accepte les fichiers audio .wav, .mp3 ou .m4a.',
    'Convertissez votre piste en .wav, .mp3 ou .m4a.',
    p(`
page "villa" :
    titre "Villa"
    scene 3d "villa" de 1280 par 720 avec description "Villa" :
        cube a 0, 0, 0 de 1 par 1 par 1
    sequence "intro" :
        musique "theme.ogg"
        plan "p1" de 0 a 2 secondes :
            regler focale a 35 millimetres
`),
    p(`
page "villa" :
    titre "Villa"
    scene 3d "villa" de 1280 par 720 avec description "Villa" :
        cube a 0, 0, 0 de 1 par 1 par 1
    sequence "intro" :
        musique "theme.wav"
        plan "p1" de 0 a 2 secondes :
            regler focale a 35 millimetres
`),
    'n’est pas un fichier audio accepté pour une séquence',
    { sites: 2 },
  ),
  e(
    'sequence-musique-volume-bornes',
    'sens',
    'Un volume de musique hors bornes (0 à 1)',
    'Le volume de la musique d’une séquence va de 0 (silence) à 1 (volume plein).',
    'Donnez un volume compris entre 0 et 1 (par exemple 0,7).',
    p(`
page "villa" :
    titre "Villa"
    scene 3d "villa" de 1280 par 720 avec description "Villa" :
        cube a 0, 0, 0 de 1 par 1 par 1
    sequence "intro" :
        musique "theme.wav" avec volume 2
        plan "p1" de 0 a 2 secondes :
            regler focale a 35 millimetres
`),
    p(`
page "villa" :
    titre "Villa"
    scene 3d "villa" de 1280 par 720 avec description "Villa" :
        cube a 0, 0, 0 de 1 par 1 par 1
    sequence "intro" :
        musique "theme.wav" avec volume 0,7
        plan "p1" de 0 a 2 secondes :
            regler focale a 35 millimetres
`),
    'le volume de la musique va de 0 à 1',
  ),
  e(
    'sequence-plan-chevauchement',
    'sens',
    'Deux plans d’une séquence qui se chevauchent',
    'Les plans d’une séquence se succèdent dans le temps sans jamais se chevaucher.',
    'Faites commencer le second plan à la fin du premier (ou après).',
    p(`
page "villa" :
    titre "Villa"
    scene 3d "villa" de 1280 par 720 avec description "Villa" :
        cube a 0, 0, 0 de 1 par 1 par 1
    sequence "intro" :
        plan "premier" de 0 a 5 secondes :
            regler focale a 35 millimetres
        plan "second" de 4 a 8 secondes :
            regler focale a 50 millimetres
`),
    p(`
page "villa" :
    titre "Villa"
    scene 3d "villa" de 1280 par 720 avec description "Villa" :
        cube a 0, 0, 0 de 1 par 1 par 1
    sequence "intro" :
        plan "premier" de 0 a 5 secondes :
            regler focale a 35 millimetres
        plan "second" de 5 a 8 secondes :
            regler focale a 50 millimetres
`),
    'chevauche le plan',
  ),
  e(
    'sequence-plan-desordre',
    'sens',
    'Un plan écrit avant un plan précédent',
    'Les plans d’une séquence s’écrivent dans l’ordre chronologique.',
    'Placez les plans du plus tôt au plus tard.',
    p(`
page "villa" :
    titre "Villa"
    scene 3d "villa" de 1280 par 720 avec description "Villa" :
        cube a 0, 0, 0 de 1 par 1 par 1
    sequence "intro" :
        plan "tard" de 5 a 9 secondes :
            regler focale a 35 millimetres
        plan "tot" de 0 a 4 secondes :
            regler focale a 50 millimetres
`),
    p(`
page "villa" :
    titre "Villa"
    scene 3d "villa" de 1280 par 720 avec description "Villa" :
        cube a 0, 0, 0 de 1 par 1 par 1
    sequence "intro" :
        plan "tot" de 0 a 4 secondes :
            regler focale a 50 millimetres
        plan "tard" de 5 a 9 secondes :
            regler focale a 35 millimetres
`),
    'écrivez les plans dans l’ordre du temps',
  ),
  e(
    'sequence-plan-fin-avant-debut',
    'sens',
    'Un plan dont la fin n’est pas après le début',
    'Un plan doit avoir une durée strictement positive (T2 > T1).',
    'Donnez une fin strictement supérieure au début (par exemple de 0 a 5 secondes).',
    p(`
page "villa" :
    titre "Villa"
    scene 3d "villa" de 1280 par 720 avec description "Villa" :
        cube a 0, 0, 0 de 1 par 1 par 1
    sequence "intro" :
        plan "nul" de 3 a 3 secondes :
            regler focale a 35 millimetres
`),
    p(`
page "villa" :
    titre "Villa"
    scene 3d "villa" de 1280 par 720 avec description "Villa" :
        cube a 0, 0, 0 de 1 par 1 par 1
    sequence "intro" :
        plan "nul" de 3 a 6 secondes :
            regler focale a 35 millimetres
`),
    'doit être plus grande que son début',
  ),
  e(
    'sequence-plan-depasse-duree',
    'sens',
    'Un plan qui dépasse la durée annoncée par pendant',
    'Si la séquence fixe sa durée avec « pendant D secondes », aucun plan ne peut finir après D.',
    'Allongez « pendant » ou raccourcissez le plan.',
    p(`
page "villa" :
    titre "Villa"
    scene 3d "villa" de 1280 par 720 avec description "Villa" :
        cube a 0, 0, 0 de 1 par 1 par 1
    sequence "intro" pendant 4 secondes :
        plan "long" de 0 a 6 secondes :
            regler focale a 35 millimetres
`),
    p(`
page "villa" :
    titre "Villa"
    scene 3d "villa" de 1280 par 720 avec description "Villa" :
        cube a 0, 0, 0 de 1 par 1 par 1
    sequence "intro" pendant 6 secondes :
        plan "long" de 0 a 6 secondes :
            regler focale a 35 millimetres
`),
    'dépasse la durée de la séquence',
  ),
  e(
    'sequence-fondu-plus-long-que-plan',
    'sens',
    'Un fondu plus long que le plan',
    'Un fondu depuis ou vers noir ne peut pas durer plus longtemps que le plan lui-même.',
    'Réduisez la durée du fondu pour qu’elle reste inférieure ou égale à celle du plan.',
    p(`
page "villa" :
    titre "Villa"
    scene 3d "villa" de 1280 par 720 avec description "Villa" :
        cube a 0, 0, 0 de 1 par 1 par 1
    sequence "intro" :
        plan "court" de 0 a 2 secondes :
            fondu depuis noir pendant 3 secondes
`),
    p(`
page "villa" :
    titre "Villa"
    scene 3d "villa" de 1280 par 720 avec description "Villa" :
        cube a 0, 0, 0 de 1 par 1 par 1
    sequence "intro" :
        plan "court" de 0 a 2 secondes :
            fondu depuis noir pendant 0,8 seconde
`),
    'est plus long que le plan',
    { sites: 3 },
  ),
  e(
    'sequence-deux-mouvements-camera',
    'sens',
    'Deux mouvements de caméra dans le même plan',
    'Un plan décrit un seul mouvement de caméra (déplacement droit, chemin ou orbite).',
    'Gardez un seul mouvement de caméra dans le plan, ou créez un second plan.',
    p(`
page "villa" :
    variable voiture = fiche avec x 0 et y 0 et z 0
    titre "Villa"
    scene 3d "villa" de 1280 par 720 avec description "Villa" :
        cube a voiture.x, voiture.y, voiture.z de 1 par 1 par 1
    sequence "intro" :
        plan "p1" de 0 a 4 secondes :
            deplacer camera de 0, 2, 8 vers 4, 2, 8 regardant 0, 0, 0
            tourner camera autour de voiture a 5 metres et hauteur 1 metre de 0 a 45 degres
`),
    p(`
page "villa" :
    variable voiture = fiche avec x 0 et y 0 et z 0
    titre "Villa"
    scene 3d "villa" de 1280 par 720 avec description "Villa" :
        cube a voiture.x, voiture.y, voiture.z de 1 par 1 par 1
    sequence "intro" :
        plan "p1" de 0 a 4 secondes :
            deplacer camera de 0, 2, 8 vers 4, 2, 8 regardant 0, 0, 0
`),
    'un plan n’accepte qu’un seul mouvement de caméra',
    { sites: 11 },
  ),
  e(
    'sequence-chemin-moins-de-2-points',
    'sens',
    'Un chemin de caméra avec moins de deux points',
    'Pour tracer une courbe de caméra avec « sur chemin », la liste doit contenir au moins deux points 3D.',
    'Ajoutez au moins deux fiches { x, y, z } dans la liste du chemin.',
    p(`
page "villa" :
    variable parcours = [fiche avec x 0 et y 2 et z 8]
    titre "Villa"
    scene 3d "villa" de 1280 par 720 avec description "Villa" :
        cube a 0, 0, 0 de 1 par 1 par 1
    sequence "intro" :
        plan "p1" de 0 a 4 secondes :
            deplacer camera sur chemin parcours regardant 0, 0, 0
`),
    p(`
page "villa" :
    variable parcours = [fiche avec x 0 et y 2 et z 8, fiche avec x 6 et y 2 et z 8]
    titre "Villa"
    scene 3d "villa" de 1280 par 720 avec description "Villa" :
        cube a 0, 0, 0 de 1 par 1 par 1
    sequence "intro" :
        plan "p1" de 0 a 4 secondes :
            deplacer camera sur chemin parcours regardant 0, 0, 0
`),
    'doit contenir au moins 2 points',
    { sites: 4 },
  ),
  e(
    'sequence-orbite-rayon-positif',
    'sens',
    'Un rayon d’orbite nul ou négatif',
    'La caméra qui tourne autour d’une cible doit se placer à une distance strictement positive.',
    'Donnez un rayon plus grand que 0 (par exemple a 5 metres).',
    p(`
page "villa" :
    variable voiture = fiche avec x 0 et y 0 et z 0
    titre "Villa"
    scene 3d "villa" de 1280 par 720 avec description "Villa" :
        cube a voiture.x, voiture.y, voiture.z de 1 par 1 par 1
    sequence "intro" :
        plan "p1" de 0 a 4 secondes :
            tourner camera autour de voiture a 0 metres et hauteur 1 metre de 0 a 45 degres
`),
    p(`
page "villa" :
    variable voiture = fiche avec x 0 et y 0 et z 0
    titre "Villa"
    scene 3d "villa" de 1280 par 720 avec description "Villa" :
        cube a voiture.x, voiture.y, voiture.z de 1 par 1 par 1
    sequence "intro" :
        plan "p1" de 0 a 4 secondes :
            tourner camera autour de voiture a 5 metres et hauteur 1 metre de 0 a 45 degres
`),
    'le rayon de l’orbite doit être plus grand que 0',
  ),
  e(
    'sequence-animation-hors-plan',
    'sens',
    'Une animation déclenchée hors de l’intervalle du plan',
    'L’instant « a T secondes » d’un « jouer animation » doit tomber entre le début et la fin du plan.',
    'Choisissez un instant compris entre le début et la fin du plan.',
    p(`
page "villa" :
    variable voiture = fiche avec x 0 et y 0 et z 0
    titre "Villa"
    scene 3d "villa" de 1280 par 720 avec description "Villa" :
        cube a voiture.x, voiture.y, voiture.z de 1 par 1 par 1
    sequence "intro" :
        plan "p1" de 2 a 5 secondes :
            jouer animation "phares" sur voiture a 6 secondes
`),
    p(`
page "villa" :
    variable voiture = fiche avec x 0 et y 0 et z 0
    titre "Villa"
    scene 3d "villa" de 1280 par 720 avec description "Villa" :
        cube a voiture.x, voiture.y, voiture.z de 1 par 1 par 1
    sequence "intro" :
        plan "p1" de 2 a 5 secondes :
            jouer animation "phares" sur voiture a 3 secondes
`),
    'hors du plan',
    { sites: 2 },
  ),
  e(
    'sequence-inconnue',
    'sens',
    'Une séquence inconnue dans « jouer la sequence »',
    '« jouer la sequence "…" » lance une séquence déclarée dans la même page.',
    'Vérifiez l’orthographe du nom ou déclarez la séquence dans la page.',
    p(`
page "villa" :
    titre "Villa"
    scene 3d "villa" de 1280 par 720 avec description "Villa" :
        cube a 0, 0, 0 de 1 par 1 par 1
    sequence "intro" :
        plan "p1" de 0 a 2 secondes :
            regler focale a 35 millimetres
    quand la page se charge :
        jouer la sequence "absente"
`),
    p(`
page "villa" :
    titre "Villa"
    scene 3d "villa" de 1280 par 720 avec description "Villa" :
        cube a 0, 0, 0 de 1 par 1 par 1
    sequence "intro" :
        plan "p1" de 0 a 2 secondes :
            regler focale a 35 millimetres
    quand la page se charge :
        jouer la sequence "intro"
`),
    'n’existe pas dans cette page. Séquences de la page',
  ),
  e(
    'sequence-jouer-hors-evenement',
    'sens',
    '« jouer la sequence » hors d’un événement',
    'Comme « jouer le son », « jouer la sequence » est une action déclenchée dans un événement (quand la page se charge, quand l’utilisateur clique…).',
    'Placez la ligne dans un bloc « quand … : ».',
    p(`
page "villa" :
    titre "Villa"
    scene 3d "villa" de 1280 par 720 avec description "Villa" :
        cube a 0, 0, 0 de 1 par 1 par 1
    sequence "intro" :
        plan "p1" de 0 a 2 secondes :
            regler focale a 35 millimetres
    jouer la sequence "intro"
`),
    p(`
page "villa" :
    titre "Villa"
    scene 3d "villa" de 1280 par 720 avec description "Villa" :
        cube a 0, 0, 0 de 1 par 1 par 1
    sequence "intro" :
        plan "p1" de 0 a 2 secondes :
            regler focale a 35 millimetres
    quand la page se charge :
        jouer la sequence "intro"
`),
    'ne s’utilise que dans un événement (quand …).',
  ),
];
