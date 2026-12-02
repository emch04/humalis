import type { EntreeVocabulaire } from './types.js';

const exempleXml = `programme :
    variable doc (element xml) = lire xml "<plan version='1'><ligne>Nord</ligne></plan>"
    afficher doc.nom
    si doc a l'attribut "version" :
        afficher attribut "version" de doc
    afficher nombre de enfants de doc
    pour chaque ligne dans enfants "ligne" de doc :
        afficher texte de ligne
    variable premiere (element xml ou rien) = premier enfant "ligne" de doc
    variable copie = xml "plan" avec attribut "version" vaut "2"
    si premiere est different de rien :
        ajouter premiere a copie
    ajouter xml "ligne" avec texte "Sud" a copie
    afficher en xml de copie
`;

const exempleZip = `programme :
    ecrire "été" dans le fichier "note.txt"
    creer l'archive "notes.zip" avec les fichiers ["note.txt"]
    lire l'archive "notes.zip" dans index
    lire le fichier "note.txt" de l'archive "notes.zip" dans note
    lire les octets du fichier "note.txt" de l'archive "notes.zip" dans contenu
    extraire l'archive "notes.zip" dans le dossier "sortie"
    creer l'archive "copie.zip" avec le dossier "sortie"
    variable comprime = compresser contenu
    afficher texte de (decompresser comprime)
`;

function entree(mot: string, categorie: EntreeVocabulaire['categorie'], produit: string, description: string, domaine: 'xml' | 'archive', serveur = true): EntreeVocabulaire {
  const cible = { produit };
  const page = domaine === 'xml' ? cible : null;
  return {
    mot, categorie, concept: domaine + '.' + mot.replaceAll(' ', '.'), contextes: ['tournure'],
    variantes: [], ...(domaine === 'archive' ? { programme: true as const } : {}), cibles: { web: page, desktop: page, statique: page, serveur: serveur ? cible : null },
    statut: 'supporte', etape: 0, couvre: [], exemple: domaine === 'xml' ? exempleXml : exempleZip, description,
  };
}

export const ENTREES_XML_ARCHIVES = [
  entree('element xml', 'valeur', 'ElementXmlHumalis', 'Le type d’un élément XML. « element xml ou rien » admet aussi une valeur absente.', 'xml'),
  entree('lire xml', 'valeur', 'lireXmlHumalis(…)', 'Lit un texte XML et donne l’élément racine.', 'xml'),
  entree('xml', 'valeur', 'creerXmlHumalis(…)', 'Construit un élément, avec des attributs et du texte facultatifs.', 'xml'),
  entree('attribut', 'valeur', 'attributXmlHumalis(…)', 'Lit la valeur d’un attribut XML. « a l’attribut » vérifie sa présence.', 'xml'),
  entree('enfants', 'valeur', 'enfantsXmlHumalis(…)', 'Donne les enfants directs. Un nom entre guillemets filtre les résultats.', 'xml'),
  entree('premier enfant', 'valeur', 'premierEnfantXmlHumalis(…)', 'Donne le premier enfant du nom demandé, ou rien.', 'xml'),
  entree('en xml', 'valeur', 'enXmlHumalis(…)', 'Écrit l’élément en texte XML échappé avec sa déclaration.', 'xml'),
  entree('lire archive', 'action', 'lireArchiveHumalis(…)', 'Lit les noms, tailles, dates et types des entrées sans décompresser les fichiers.', 'archive'),
  entree('fichier archive', 'action', 'lireFichierArchiveHumalis(…)', 'Lit un fichier d’une archive ZIP, en texte ou en octets.', 'archive'),
  entree('extraire archive', 'action', 'extraireArchiveHumalis(…)', 'Extrait les fichiers de l’archive dans le dossier demandé.', 'archive', false),
  entree('creer archive', 'action', 'creerArchiveHumalis(…)', 'Crée une archive ZIP depuis une liste de fichiers ou un dossier.', 'archive', false),
  entree('taille compressee', 'option', 'tailleCompressee', 'La taille d’une entrée ZIP avant sa décompression, en octets.', 'archive'),
  entree('modifie le', 'option', 'modifieLe', 'La date UTC de modification d’une entrée ZIP.', 'archive'),
  entree('compresser', 'valeur', 'compresserHumalis(…)', 'Compresse des octets au format gzip.', 'archive', false),
  entree('decompresser', 'valeur', 'decompresserHumalis(…)', 'Rend les octets décompressés à partir de gzip.', 'archive', false),
] as const;
