import type { EntreeErreur } from './erreurs';

const programme = (...lignes: string[]) => ['programme :', ...lignes.map((ligne) => '    ' + ligne)].join('\n');

function entree(id: string, titre: string, explication: string, correction: string, motif: string, fautif: string, corrige: string, sites = 1): EntreeErreur {
  return { id, groupe: 'sens', titre, explication, correction, fautif, corrige, motif, gravite: 'erreur', sites, atteignable: true };
}

const prix = 'variable prix (decimal) = 0,10';
const ordinaire = 'variable ordinaire = 2';
const lecture = 'lire les octets du fichier "photo.png" dans image';

export const ENTREES_ERREURS_DECIMAUX_OCTETS: EntreeErreur[] = [
  entree('octets-liste-ecrite', 'Une liste écrite qui ne fait pas des octets',
    'Là où des octets sont attendus, une liste écrite contient des nombres de 0 à 255.',
    'Écrivez des nombres, par exemple en hexadécimal : [0x42, 0x4D].', 'des octets s\'écrivent [0x42, 0x4D]',
    'fonction premier avec trame (octets) rend nombre :\n    rendre element 1 de trame\n\n' + programme('afficher premier(["A"])'),
    'fonction premier avec trame (octets) rend nombre :\n    rendre element 1 de trame\n\n' + programme('afficher premier([0x41])')),
  entree('octets-hors-bornes', 'Un octet hors de 0 à 255',
    'Un octet est un nombre entier de 0 à 255 (0xFF).',
    'Donnez un nombre entier de 0 à 255.', 'un octet va de 0 à 255',
    'fonction premier avec trame (octets) rend nombre :\n    rendre element 1 de trame\n\n' + programme('afficher premier([300])'),
    'fonction premier avec trame (octets) rend nombre :\n    rendre element 1 de trame\n\n' + programme('afficher premier([255])')),
  entree('decimal-melange', 'Un mélange de types numériques',
    'Un calcul ou une case garde son type numérique.',
    'Convertissez une valeur avec « en decimal de » ou « en nombre de ».', 'un calcul ou une case ne mélange pas decimal et nombre',
    programme(prix, ordinaire, 'afficher prix + ordinaire'), programme(prix, ordinaire, 'afficher prix + (en decimal de ordinaire)'), 5),
  entree('decimal-liste', 'Une valeur incompatible dans une liste de décimaux',
    'Chaque élément d’une liste de décimaux est de type decimal.',
    'Donnez un décimal exact à la place du texte.', 'une liste de decimaux attend un décimal exact',
    programme('variable mesures (liste de decimaux) = ["sud"]'), programme('variable mesures (liste de decimaux) = [0,20]')),
  entree('octets-lecture-type', 'Une lecture binaire dans une case incompatible',
    'La lecture binaire donne une suite d’octets.',
    'Utilisez une variable de type octets.', 'la lecture donne des octets',
    programme('variable image = ""', lecture), programme(lecture)),
  {
    ...entree('decimal-conversion-invalide', 'Une conversion décimale invalide',
      'La conversion lit un nombre ou un texte qui représente un décimal.',
      'Vérifiez la valeur à convertir.', '« en decimal de » attend un nombre ou un texte décimal valide',
      programme('afficher en decimal de "azur"'), programme('afficher en decimal de "1,20"')),
    atteignable: false, exemple: '« en decimal de » attend un nombre ou un texte décimal valide.',
  },
  {
    ...entree('decimal-precision', 'Un décimal hors des limites',
      'Le coefficient et la partie fractionnaire sont limités à 28 chiffres après normalisation.',
      'Changez l’échelle du calcul ou réduisez la taille des valeurs.', 'un décimal exact est limité à 28 chiffres et à 28 décimales',
      programme('afficher en decimal de "99999999999999999999999999999"'), programme(prix, 'afficher prix'), 0),
    atteignable: false, exemple: 'un décimal exact est limité à 28 chiffres et à 28 décimales.',
  },
  {
    ...entree('decimal-division-zero', 'Une division décimale par zéro',
      'Le diviseur d’un calcul décimal doit être non nul.',
      'Vérifiez la valeur du diviseur avant la division.', 'division par zéro : le diviseur décimal est nul',
      programme(prix, 'afficher prix / 0'), programme(prix, 'afficher prix / 2'), 0),
    atteignable: false, exemple: 'division par zéro : le diviseur décimal est nul.',
  },
  {
    ...entree('octets-utf8', 'Des octets UTF-8 invalides',
      'La conversion en texte exige une suite UTF-8 complète et valide.',
      'Vérifiez l’encodage de la source.', 'les octets ne forment pas un texte UTF-8 valide',
      programme(lecture, 'afficher texte de image'), programme('afficher texte de (octets de "été")'), 0),
    atteignable: false, exemple: '« texte de » : les octets ne forment pas un texte UTF-8 valide.',
  },
  {
    ...entree('octets-position', 'Une position hors des octets',
      'La première position est 1, et la dernière est la taille en octets.',
      'Vérifiez que la position est un entier compris entre ces deux bornes.', 'la position dans les octets est hors des bornes',
      programme('variable contenu = octets de "été"', 'afficher element 6 de contenu'), programme('afficher element 1 de (octets de "été")'), 0),
    atteignable: false, exemple: '« element … de » : la position dans les octets est hors des bornes.',
  },
  {
    ...entree('octets-encodage-type', 'Une valeur incompatible pour l’encodage',
      'Le texte à encoder devient une suite d’octets UTF-8.',
      'Donnez un texte à « octets de ».', '« octets de » attend un texte',
      programme('afficher octets de 7'), programme('afficher octets de "été"')),
  },
  {
    ...entree('octets-decodage-type', 'Une valeur incompatible pour le décodage',
      'Le décodage en UTF-8 commence avec des octets.',
      'Donnez une suite d’octets à « texte de ».', '« texte de » attend des octets',
      programme('afficher texte de 7'), programme('afficher texte de (octets de "été")')),
  },
  {
    ...entree('octets-champ-type', 'Une valeur incompatible dans un champ d’octets',
      'Un champ de type octets garde une suite binaire.',
      'Donnez des octets au champ.', 'un champ « octets » attend des octets',
      programme('afficher octets de "été"'), programme('afficher octets de "été"')),
    atteignable: false, exemple: 'un champ « octets » attend des octets. Pour encoder un texte, écrivez « octets de ».',
  },
  {
    ...entree('decimal-sites-associes', 'Une valeur incompatible avec le type partagé',
      'Une variable partagée peut déclarer le type de sa valeur.',
      'Donnez une valeur du type déclaré.', 'dans cette déclaration partagée',
      'variable prix (decimal) = "azur" avec partagee\npage "atelier" :\n    texte "Atelier"',
      'variable prix (decimal) = 2,50 avec partagee\npage "atelier" :\n    texte "{prix}"'),
  },
];
