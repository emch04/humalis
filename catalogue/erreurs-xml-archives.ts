import type { EntreeErreur } from './erreurs';

const programme = (...lignes: string[]) => ['programme :', ...lignes.map(ligne => '    ' + ligne)].join('\n');
const serveur = (...lignes: string[]) => ['serveur "atelier" :', '    tous les jours a 4 h :', ...lignes.map(ligne => '        ' + ligne)].join('\n');
const racine = 'variable doc = xml "flux"';
const archive = 'lire l\'archive "flux.zip" dans entrees';

function entree(
  id: string, groupe: EntreeErreur['groupe'], titre: string, explication: string, correction: string,
  fautif: string, corrige: string, motif: string, sites = 1,
): EntreeErreur {
  return { id, groupe, titre, explication, correction, fautif, corrige, motif, gravite: 'erreur', sites, atteignable: true };
}

function execution(id: string, titre: string, explication: string, correction: string, motif: string, exemple: string): EntreeErreur {
  return { id, groupe: 'sens', titre, explication, correction, fautif: '', corrige: '', motif, exemple, gravite: 'erreur', sites: 0, atteignable: false };
}

export const ENTREES_ERREURS_XML_ARCHIVES: readonly EntreeErreur[] = [
  entree('xml-nom-attribut', 'grammaire', 'Un attribut XML sans guillemets',
    'Le nom de l’attribut est un texte écrit entre guillemets.', 'Écrivez « attribut "id" vaut "42" ».',
    programme('variable doc = xml "flux" avec attribut id vaut "42"'), programme('variable doc = xml "flux" avec attribut "id" vaut "42"'),
    'écrivez le nom de l’attribut XML entre guillemets.'),
  entree('xml-attribut-vaut', 'grammaire', 'Une valeur d’attribut XML incomplète',
    'Le mot « vaut » sépare le nom de sa valeur.', 'Ajoutez « vaut » devant la valeur.',
    programme('variable doc = xml "flux" avec attribut "id" "42"'), programme('variable doc = xml "flux" avec attribut "id" vaut "42"'),
    'il manque « vaut » après le nom de l’attribut XML.'),
  entree('xml-ajout', 'grammaire', 'Un ajout d’enfant XML incomplet',
    'La phrase indique l’enfant puis son parent, reliés par « a ».', 'Écrivez « ajouter enfant a parent ».',
    programme(racine, 'ajouter xml "ligne" dans doc'), programme(racine, 'ajouter xml "ligne" a doc'),
    'écrivez « ajouter enfant a parent »', 2),
  entree('xml-champ', 'sens', 'Un champ absent d’un élément XML',
    'Le champ « nom » donne le nom de la balise. Les attributs se lisent séparément.', 'Utilisez « attribut "id" de doc » pour lire un attribut.',
    programme(racine, 'afficher doc.id'), programme(racine, 'afficher attribut "id" de doc'),
    'un élément XML a le champ « nom ».', 2),
  entree('xml-element-facultatif', 'sens', 'Un élément XML peut être absent',
    'Une recherche du premier enfant peut rendre « rien ».', 'Vérifiez la valeur avant de lire son contenu.',
    programme(racine, 'variable ligne = premier enfant "ligne" de doc', 'afficher texte de ligne'),
    programme(racine, 'variable ligne = premier enfant "ligne" de doc', 'si ligne est different de rien :', '    afficher texte de ligne'),
    'cet élément XML peut être rien ici.'),
  entree('xml-archive-types', 'sens', 'Une valeur du mauvais type',
    'Les opérations vérifient le type du document, du nom et des octets.', 'Donnez ici un texte XML, entre guillemets ou lu dans un fichier.',
    programme('variable doc = lire xml 42'), programme('variable doc = lire xml "<flux/>"'), '« lire xml » attend un texte', 2),
  entree('archive-dossier', 'grammaire', 'Un dossier d’archive mal indiqué',
    'La phrase indique le chemin du dossier après le mot « dossier ».', 'Écrivez « avec le dossier "donnees" ».',
    programme('creer l\'archive "flux.zip" avec "donnees"'), programme('creer l\'archive "flux.zip" avec le dossier "donnees"'),
    'il manque « dossier » puis son chemin entre guillemets.'),
  entree('archive-programme', 'sens', 'Une archive ouverte dans une page',
    'La lecture choisit un chemin sur le disque.', 'Placez la phrase dans « programme : » ou dans une tâche du serveur.',
    'page "flux" :\n    ' + archive, programme(archive), 'les opérations sur une archive s’écrivent dans le bloc « programme : ».'),
  entree('archive-chemin', 'sens', 'Un chemin d’archive qui n’est pas un texte',
    'Le chemin désigne le fichier ZIP, son dossier ou une entrée.', 'Écrivez le chemin entre guillemets ou donnez une variable texte.',
    programme('lire l\'archive 42 dans entrees'), programme(archive), 'le chemin d’une archive, d’un fichier ou d’un dossier doit être un texte.'),
  entree('archive-sources', 'sens', 'Des fichiers d’archive sans liste',
    'Chaque élément de la liste « avec les fichiers » est un chemin en texte.', 'Écrivez les chemins entre crochets.',
    programme('creer l\'archive "flux.zip" avec les fichiers "flux.xml"'), programme('creer l\'archive "flux.zip" avec les fichiers ["flux.xml"]'),
    '« avec les fichiers » attend une liste de chemins en texte.'),
  entree('archive-destination', 'sens', 'Une destination d’archive du mauvais type',
    'La liste des entrées, le texte et les octets ont des types différents.', 'Choisissez une variable adaptée à cette lecture.',
    programme('variable entrees = 3', archive), programme(archive), 'la lecture de l’archive donne'),
  entree('archive-serveur-lecture', 'sens', 'Une écriture d’archive dans le serveur',
    'Les opérations de création et d’extraction se font dans un programme en ligne de commande.', 'Déplacez la création dans « programme : ».',
    serveur('creer l\'archive "flux.zip" avec le dossier "donnees"'), programme('creer l\'archive "flux.zip" avec le dossier "donnees"'),
    'le serveur peut lire une archive.'),
  entree('gzip-programme', 'sens', 'Une compression gzip dans une page',
    'La compression gzip s’utilise dans un programme en ligne de commande.', 'Déplacez la compression dans « programme : ».',
    'page "flux" :\n    variable oct = octets de "flux"\n    variable compacte = compresser oct',
    programme('variable oct = octets de "flux"', 'variable compacte = compresser oct'), 'la compression gzip s’écrit dans le bloc « programme : ».', 2),
  execution('xml-execution-dtd', 'Une déclaration DOCTYPE dans le XML',
    'Le lecteur XML accepte les éléments et les références XML usuelles. Une déclaration DOCTYPE arrête la lecture.',
    'Fournissez un document XML qui ne dépend pas d’une DTD.', 'déclarations DOCTYPE sont interdites', 'Ligne 3 : XML : Les déclarations DOCTYPE sont interdites.'),
  execution('xml-execution-profondeur', 'Un arbre XML trop profond',
    'Un document peut contenir jusqu’à 256 éléments imbriqués.', 'Réduisez le nombre de niveaux du document.',
    'limite de 256 éléments imbriqués', 'Ligne 3 : XML : L’élément « niveau » dépasse la limite de 256 éléments imbriqués.'),
  execution('zip-execution-chemin', 'Un chemin interdit dans une archive ZIP',
    'Chaque entrée doit rester dans le dossier d’extraction.', 'Remplacez les chemins absolus ou les remontées par des chemins relatifs à l’archive.',
    'chemin interdit dans une archive', 'Ligne 2, « flux.zip » : entrée « dossier » : chemin interdit dans une archive.'),
  execution('zip-execution-chiffrement', 'Une entrée ZIP chiffrée',
    'La lecture prend en charge les entrées stockées et deflate sans chiffrement.', 'Fournissez une archive ZIP non chiffrée.',
    'entrée chiffrée, ce ZIP ne peut pas être lu', 'Ligne 2, « flux.zip » : entrée « flux.xml » : entrée chiffrée, ce ZIP ne peut pas être lu.'),
  execution('zip-execution-rapport', 'Un rapport de compression trop grand',
    'La lecture limite le rapport entre taille décompressée et taille compressée.', 'Refaites l’archive avec les fichiers stockés.',
    'rapport de compression trop grand', 'Ligne 2, « flux.zip » : entrée « flux.xml » : rapport de compression trop grand.'),
  execution('gzip-execution-format', 'Des octets gzip invalides',
    'Le flux reçu doit suivre le format gzip et être complet.', 'Relisez le fichier en octets ou recréez-le avec « compresser ».',
    'données gzip invalides ou incomplètes', 'Ligne 2, « gzip » : données gzip invalides ou incomplètes.'),
];
