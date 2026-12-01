import type { EntreeErreur, GroupeErreur } from './erreurs';

const programme = (...lignes: string[]) => ['programme :', ...lignes.map((ligne) => '    ' + ligne)].join('\n');

function entree(id: string, groupe: GroupeErreur, titre: string, explication: string, correction: string, motif: string, fautif: string, corrige: string): EntreeErreur {
  return { id, groupe, titre, explication, correction, fautif, corrige, motif, gravite: 'erreur', sites: 1, atteignable: true };
}

const conversion = 'afficher date et heure "2026-12-15 09:30" a "Europe/Paris"';
const position = 'variable point = (3, "nord")';

export const ENTREES_ERREURS_FUSEAUX_TUPLES: EntreeErreur[] = [
  entree('fuseau-inconnu', 'sens', 'Un fuseau inconnu',
    'Un fuseau se nomme par son identifiant IANA. Un nom calculé est vérifié à l’exécution.',
    'Reprenez le nom proposé ou vérifiez le texte qui contient le fuseau.', '» est inconnu. Peut-être',
    programme('afficher heure de maintenant a "Asia/Tokio"'), programme('afficher heure de maintenant a "Asia/Tokyo"')),
  entree('fuseau-manquant', 'grammaire', 'Un fuseau manquant',
    'La date et l’heure désignent un instant quand leur fuseau est connu.',
    'Ajoutez « a » puis le fuseau.', 'avec le fuseau après « a »',
    programme('afficher date et heure "2026-12-15 09:30"'), programme(conversion)),
  entree('fuseau-date-mal-formee', 'sens', 'Une date et une heure mal formées',
    'La date est composée de l’année, du mois et du jour, suivis de l’heure et des minutes.',
    'Écrivez une date du calendrier et l’heure sur 24 heures.', 'attend une date au format AAAA-MM-JJ HH:MM',
    programme(conversion.replace('2026-12-15', '2026-02-29')), programme(conversion)),
  { ...entree('tuple-taille', 'sens', 'Une décomposition de la mauvaise taille',
    'Une décomposition demande un nom pour chaque élément du tuple.',
    'Écrivez autant de noms que le tuple a d’éléments.', 'la décomposition attend un tuple',
    programme('variable (ligne, colonne, niveau) = (2, 4)'), programme('variable (ligne, colonne) = (2, 4)')), sites: 2 },
  { ...entree('tuple-position', 'sens', 'Une position invalide dans un tuple',
    'La position écrite permet de connaître le type de l’élément du tuple à la compilation.',
    'Écrivez un entier entre 1 et la taille du tuple.', 'la position dans un tuple doit être',
    programme(position, 'afficher element 3 de point'), programme(position, 'afficher element 2 de point')), sites: 2 },
  {
    ...entree('tuple-virgule', 'grammaire', 'Une virgule manquante dans un tuple',
      'Un tuple ou sa décomposition contient au moins deux éléments.',
      'Ajoutez le deuxième élément après une virgule.', 'une virgule après le premier élément du tuple',
      programme('variable (ligne) = (2, 4)'), programme('variable (ligne, colonne) = (2, 4)')),
    sites: 0,
  },
  {
    ...entree('tuple-parenthese', 'grammaire', 'Une parenthèse fermante manquante',
      'La parenthèse délimite les éléments du tuple.',
      'Fermez la parenthèse après le dernier élément.', 'une parenthèse fermante ) après les éléments du tuple',
      programme('afficher (2, "nord"'), programme('afficher (2, "nord")')),
    sites: 0,
  },
  {
    ...entree('tuple-egale', 'grammaire', 'Un signe égal manquant dans la décomposition',
      'Le signe égal sépare les variables du tuple qui les remplit.',
      'Ajoutez le signe égal après la parenthèse.', 'le signe = après les noms des variables',
      programme('variable (ligne, colonne) (2, 4)'), programme('variable (ligne, colonne) = (2, 4)')),
    sites: 0,
  },
  {
    ...entree('tuple-champ-fichier', 'sens', 'Un fichier dans un tuple de donnée',
      'Le serveur range un fichier dans un champ prévu pour son envoi.',
      'Déclarez le fichier dans son propre champ.', 'une fiche contenant des fichiers n’existe pas encore',
      'serveur "agenda" :\n    donnee lieu :\n        coordonnees : (nombre, fichier accepte pdf avec maximum 20 Mo)\n    route "lieux" :\n        tout le monde peut lire lieu\n        seul admin peut creer lieu\n        seul admin peut modifier lieu\n        seul admin peut supprimer lieu',
      'serveur "agenda" :\n    donnee lieu :\n        coordonnees : (nombre, texte)\n    route "lieux" :\n        tout le monde peut lire lieu\n        seul admin peut creer lieu\n        seul admin peut modifier lieu\n        seul admin peut supprimer lieu'),
    sites: 0,
  },
  {
    ...entree('tuple-champ-invalide', 'sens', 'Une fiche dont les champs diffèrent du type déclaré',
      'Une valeur envoyée au serveur doit avoir les champs et les types déclarés.',
      'Vérifiez la taille du tuple et le type de ses éléments.', 'doit être une fiche avec les champs attendus',
      'serveur "agenda" :\n    donnee lieu :\n        coordonnees : (nombre, texte)',
      'serveur "agenda" :\n    donnee lieu :\n        coordonnees : (nombre, texte)'),
    sites: 0, atteignable: false, exemple: 'le champ « coordonnees » doit être une fiche avec les champs attendus',
  },
  {
    ...entree('fuseau-inconnu-execution', 'sens', 'Un fuseau calculé inconnu', 'Le nom calculé doit désigner un fuseau IANA.',
      'Vérifiez le texte du fuseau.', '» est inconnu.', programme('variable zone = "Asia/Inconnue"', 'afficher heure de maintenant a zone'), programme('afficher heure de maintenant a "Asia/Tokyo"')),
    sites: 0, atteignable: false, exemple: 'le fuseau « Asia/Inconnue » est inconnu.',
  },
  {
    ...entree('fuseau-instant-invalide', 'sens', 'Un instant invalide', 'La lecture de l’heure demande un instant daté.',
      'Fournissez « maintenant » ou une valeur créée avec « date et heure ».', '« heure de » attend un instant',
      programme('afficher heure de "matin"'), programme('afficher heure de maintenant')),
    sites: 0, atteignable: false, exemple: '« heure de » attend un instant ; « matin » n’en est pas un.',
  },
  {
    ...entree('fuseau-heure-inexistante', 'sens', 'Une heure locale inexistante', 'Lors d’un changement d’heure, certaines minutes locales sont sautées.',
      'Choisissez une minute qui existe dans le fuseau.', 'n’existe pas dans le fuseau',
      programme('afficher date et heure "2026-03-08 02:30" a "America/New_York"'), programme(conversion)),
    sites: 0, atteignable: false, exemple: 'la date et heure « 2026-03-08 02:30 » n’existe pas dans le fuseau « America/New_York ».',
  },
  {
    ...entree('fuseau-sans-posix', 'sens', 'Des fuseaux horaires sans POSIX', 'La cible C utilise la base de fuseaux et les fonctions d’un système POSIX.',
      'Compilez le programme en C natif sur un système compatible.', 'les fuseaux horaires demandent un système POSIX',
      programme('afficher fuseau horaire'), programme('afficher maintenant')),
    sites: 0, atteignable: false, exemple: 'les fuseaux horaires demandent un système POSIX : compilez sans --wasm sur un système compatible.',
  },
  {
    ...entree('fuseau-restauration', 'sens', 'Un fuseau local impossible à rétablir', 'La cible C rétablit le fuseau local après la conversion.',
      'Vérifiez que le système permet de modifier la variable d’environnement TZ.', 'impossible de rétablir le fuseau horaire de l’appareil',
      programme('afficher heure de maintenant a "Asia/Tokyo"'), programme('afficher heure de maintenant')),
    sites: 0, atteignable: false, exemple: 'impossible de rétablir le fuseau horaire de l’appareil.',
  },
];
