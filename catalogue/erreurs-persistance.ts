import type { EntreeErreur } from './erreurs';

const programme = (...lignes: string[]) => ['programme :', ...lignes.map((ligne) => '    ' + ligne)].join('\n');
const etat = 'variable etat = fiche avec score 3';
const sauvegarde = 'sauvegarder etat dans la partie "départ"';

export const ENTREES_ERREURS_PERSISTANCE: readonly EntreeErreur[] = [
  {
    id: 'jeu-partie-tournure', groupe: 'grammaire', titre: 'Une phrase de sauvegarde incomplète',
    explication: 'La phrase indique la fiche puis l’emplacement après « dans la partie ».',
    correction: 'Écris « dans la partie » puis le nom de l’emplacement.',
    fautif: programme(etat, 'sauvegarder etat dans "départ"'),
    corrige: programme(etat, sauvegarde),
    motif: 'dans cette phrase de sauvegarde ou de succès', gravite: 'erreur', sites: 1, atteignable: true,
  },
  {
    id: 'jeu-partie-fiche', groupe: 'sens', titre: 'Une sauvegarde sans fiche',
    explication: 'La sauvegarde rassemble tout l’état de la partie dans une fiche.',
    correction: 'Range les valeurs à conserver dans une fiche et sauvegarde cette fiche.',
    fautif: programme('variable score = 3', 'sauvegarder score dans la partie "départ"'),
    corrige: programme(etat, sauvegarde),
    motif: 'attend une fiche composée de nombres', gravite: 'erreur', sites: 1, atteignable: true,
  },
  {
    id: 'jeu-partie-version', groupe: 'sens', titre: 'Une version de sauvegarde invalide',
    explication: 'Le format de la fiche porte un numéro de version entier qui commence à 1.',
    correction: 'Écris « avec version 2 » ou omets la version pour utiliser 1.',
    fautif: programme(etat, sauvegarde + ' avec version 0'),
    corrige: programme(etat, sauvegarde + ' avec version 2'),
    motif: 'attend une version entière positive', gravite: 'erreur', sites: 1, atteignable: true,
  },
  {
    id: 'jeu-partie-destination', groupe: 'sens', titre: 'Une destination qui ne contient pas une fiche',
    explication: 'Charger une partie remplace la fiche entière.',
    correction: 'Donne après « dans » le nom d’une variable qui contient une fiche.',
    fautif: programme('variable score = 0', 'charger la partie "départ" dans score'),
    corrige: programme(etat, 'charger la partie "départ" dans etat'),
    motif: 'demande une variable qui contient une fiche', gravite: 'erreur', sites: 1, atteignable: true,
  },
];
