/**
 * Les adresses piégées de la zone 11 : celles que l'essai Z11-2 fait vérifier par AdresseExterne.cs avec .NET, et
 * celles que le programme de la séance Windows affiche, un bouton chacune (préparer-seance.ts).
 * « attendu » : l'adresse que reçoit Windows, ou null si elle est refusée.
 */
export interface AdressePiegee { titre: string; adresse: string; attendu: string | null }

export const ADRESSES_PIEGEES: AdressePiegee[] = [
  // ─── Les bonnes adresses s'ouvrent toujours ───
  { titre: 'site simple', adresse: 'https://exemple.fr/page', attendu: 'https://exemple.fr/page' },
  { titre: 'majuscules', adresse: 'HTTPS://EXEMPLE.FR', attendu: 'https://exemple.fr/' },
  { titre: 'courriel avec objet et texte', adresse: 'mailto:contact@exemple.fr?subject=Bonjour&body=Salut', attendu: 'mailto:contact@exemple.fr?subject=Bonjour&body=Salut' },
  { titre: 'téléphone avec espaces', adresse: 'tel:+33 1 23 45 67 89', attendu: 'tel:+33123456789' },
  // ─── Ce qui couperait la ligne de commande du programme qui reçoit l'adresse : encodé ───
  { titre: 'espace dans le chemin', adresse: 'https://exemple.fr/mon fichier.pdf', attendu: 'https://exemple.fr/mon%20fichier.pdf' },
  { titre: 'guillemet et option du navigateur', adresse: 'https://exemple.fr/a" --gpu-launcher="calc.exe', attendu: 'https://exemple.fr/a%22%20--gpu-launcher=%22calc.exe' },
  { titre: 'variable %USERPROFILE%', adresse: 'https://exemple.fr/%USERPROFILE%', attendu: 'https://exemple.fr/%25USERPROFILE%25' },
  { titre: 'esperluette et accent circonflexe', adresse: 'https://exemple.fr/?a=1&b=2^3', attendu: 'https://exemple.fr/?a=1&b=2%5E3' },
  // ─── Refusées ───
  { titre: 'guillemet dans le nom du site', adresse: 'https://exemple.fr" --gpu-launcher="calc.exe', attendu: null },
  { titre: 'retour à la ligne', adresse: 'https://exemple.fr/\r\nfile:///C:/Windows/System32/calc.exe', attendu: null },
  { titre: 'tabulation', adresse: 'https://exemple.fr/\tx', attendu: null },
  { titre: 'inversion du sens d\'écriture', adresse: 'https://exemple.fr/\u202Egpj.exe', attendu: null },
  { titre: 'nom d\'utilisateur devant le site', adresse: 'https://exemple.fr@autre.example/', attendu: null },
  { titre: 'site sans nom', adresse: 'http://', attendu: null },
  { titre: 'barres obliques inverses', adresse: 'https:\\\\..\\..\\Windows\\System32\\calc.exe', attendu: null },
  { titre: 'courriel avec pièce jointe', adresse: 'mailto:a@exemple.fr?attach=C:\\Users\\Public\\secret.txt', attendu: null },
  { titre: 'courriel, pièce jointe en majuscules', adresse: 'mailto:a@exemple.fr?subject=x&ATTACH=C:/secret.txt', attendu: null },
  { titre: 'courriel, pièce jointe encodée', adresse: 'mailto:a@exemple.fr?%61ttach=C:/secret.txt', attendu: null },
  { titre: 'courriel, attachment après un point-virgule', adresse: 'mailto:a@exemple.fr?subject=x;attachment=C:/secret.txt', attendu: null },
  { titre: 'téléphone avec esperluette', adresse: 'tel:+33&calc', attendu: null },
  { titre: 'téléphone avec paramètre', adresse: 'tel:123?x=1', attendu: null },
  { titre: 'fichier local', adresse: 'file:///C:/Windows/System32/calc.exe', attendu: null },
  { titre: 'partage réseau', adresse: '\\\\serveur\\partage\\programme.exe', attendu: null },
  { titre: 'réglages de Windows', adresse: 'ms-settings:privacy-webcam', attendu: null },
  { titre: 'recherche de Windows', adresse: 'search-ms:query=x&crumb=location:\\\\serveur\\partage', attendu: null },
  { titre: 'script', adresse: 'javascript:alert(1)', attendu: null },
  { titre: 'protocole d\'un autre programme', adresse: 'ms-msdt:/id PCWDiagnostic', attendu: null },
  { titre: 'adresse relative', adresse: 'exemple.fr/page', attendu: null },
];
