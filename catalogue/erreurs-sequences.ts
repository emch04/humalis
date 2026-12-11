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
];
