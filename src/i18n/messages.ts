/**
 * Les messages intégrés de Humalis, en français et en anglais, puis en
 * espagnol, portugais, swahili et lingala (src/i18n/messages-langues.ts) (plan
 * 2026-10-30-qualite-publication) : ceux que le projet produit montre
 * de lui-même (« Réessayer », la page introuvable, les erreurs de champ, les
 * boutons du carrousel, les noms lus par les lecteurs d'écran).
 *
 * Sans bloc « langues », rien ne change : les générateurs écrivent ces
 * textes en français, comme avant, octet pour octet. Avec des langues, un
 * message devient `t({ fr: '…', en: '…' })`, une ligne par message, sans
 * toucher à la logique qui l'emploie.
 */
import type { Saisie, Valeur } from '../ri/types.js';
import { AUTRES_LANGUES, CHAMPS_AUTRES_LANGUES, REGIONS_LANGUES, type AutresLangues } from './messages-langues.js';

/** Un texte dans chaque langue disponible. */
export type Versions = Record<'fr' | 'en', string> & {
  /**
   * Vrai pour un message qu'une page écrit elle-même (le texte d'un
   * `<summary>`) : il est traduit dans les pages aussi, à cet endroit précis.
   */
  page?: true;
};

/**
 * Les messages fixes, tels que les générateurs les écrivent en français.
 * Un message qui porte des valeurs (« Note : ${nombre} sur ${maximum} ») est
 * écrit comme dans le code produit, gabarit compris.
 */
export const MESSAGES: Versions[] = [
  { fr: 'Réessayer', en: 'Try again' },
  { fr: "Le serveur n'a pas répondu. Réessayez dans un instant.", en: 'The server did not answer. Try again in a moment.' },
  { fr: 'Email ou mot de passe incorrect.', en: 'Incorrect email or password.' },
  { fr: 'Trop de tentatives de connexion. Réessayez dans quelques minutes.', en: 'Too many sign-in attempts. Try again in a few minutes.' },
  { fr: 'Trop de demandes en peu de temps. Patientez un moment, puis réessayez.', en: 'Too many requests in a short time. Wait a moment, then try again.' },
  { fr: "Ce que vous cherchez n'existe pas.", en: 'What you are looking for does not exist.' },
  { fr: 'Connectez-vous pour continuer.', en: 'Sign in to continue.' },
  { fr: "Cet appareil n'a pas de micro.", en: 'This device has no microphone.' },
  { fr: "Le micro n'a pas pu être ouvert.", en: 'The microphone could not be opened.' },
  { fr: 'La reconnaissance de la parole est refusée : autorisez-la dans les réglages de l\'appareil.', en: 'Speech recognition is denied: allow it in the device settings.' },
  { fr: 'La dictée n\'est pas disponible sur cet appareil.', en: 'Dictation is not available on this device.' },
  { fr: 'Cet appareil ne connaît pas encore cette langue pour la dictée.', en: 'This device does not know this language for dictation yet.' },
  { fr: 'La langue de la dictée s\'installe sur l\'appareil : réessayez dans un moment.', en: 'The dictation language is being installed on the device: try again in a moment.' },
  { fr: 'La dictée a besoin du réseau, et il ne répond pas.', en: 'Dictation needs the network, and it is not answering.' },
  { fr: 'Activez « Reconnaissance vocale en ligne » dans les Paramètres de Windows (Confidentialité et sécurité, Voix), puis réessayez.', en: 'Turn on “Online speech recognition” in Windows Settings (Privacy & security, Speech), then try again.' },
  { fr: 'La dictée s\'est arrêtée : réessayez.', en: 'Dictation stopped: try again.' },
  { fr: 'Le micro sert déjà : finissez la conversation en cours, puis réessayez.', en: 'The microphone is already in use: finish the current conversation, then try again.' },
  { fr: 'L\'accès au micro est refusé sur cet appareil.', en: 'Microphone access is denied on this device.' },
  { fr: 'Cet appareil ne permet pas cet enregistrement.', en: 'This device does not allow this recording.' },
  { fr: 'Le format demandé ne peut pas être enregistré.', en: 'The requested format cannot be recorded.' },
  { fr: 'L\'enregistrement a échoué.', en: 'The recording failed.' },
  { fr: "La déconnexion n'est pas finie : le serveur ne répond pas. Elle se terminera toute seule dès qu'il répondra.", en: 'Sign-out is not finished: the server is not responding. It will complete by itself as soon as it answers.' },
  { fr: 'Votre session a expiré. Connectez-vous de nouveau.', en: 'Your session has expired. Sign in again.' },
  // « sinon sur le serveur » : la personne sait que sa question quitte l'appareil.
  { fr: "L'IA de l'appareil n'est pas disponible : votre question est envoyée au serveur.", en: 'The on-device AI is not available: your question is sent to the server.' },
  { fr: "L'IA de l'appareil n'est pas disponible : l'agent réfléchit avec le serveur ; ses outils restent sur l'appareil.", en: 'The on-device AI is not available: the agent thinks with the server; its tools stay on the device.' },
  { fr: 'Page introuvable', en: 'Page not found' },
  { fr: "Cette page n'existe pas.", en: 'This page does not exist.' },
  { fr: "Revenir à l'accueil", en: 'Back to the home page' },
  { fr: 'Précédent', en: 'Previous' },
  { fr: 'Suivant', en: 'Next' },
  { fr: 'Chargement', en: 'Loading' },
  { fr: 'Diminuer', en: 'Decrease' },
  { fr: 'Augmenter', en: 'Increase' },
  { fr: 'Quantité', en: 'Quantity' },
  { fr: 'Code QR', en: 'QR code' },
  { fr: "Fil d'Ariane", en: 'Breadcrumb' },
  { fr: 'Choisissez…', en: 'Choose…' },
  { fr: 'Vérification…', en: 'Checking…' },
  { fr: 'Note : ${nombre} sur ${maximum}', en: 'Rating: ${nombre} out of ${maximum}' },
  { fr: 'Note : ${valeur} sur ${maximum}', en: 'Rating: ${valeur} out of ${maximum}' },
  { fr: '${i + 1} sur ${maximum}', en: '${i + 1} out of ${maximum}' },
  { fr: 'Diapositive ${i + 1} sur ${pages}', en: 'Slide ${i + 1} of ${pages}' },
  { fr: 'Diapositive ${i + 1} sur ${total}', en: 'Slide ${i + 1} of ${total}' },
  // La carte : les commandes de zoom, la liste des lieux et ses liens.
  { fr: 'Agrandir', en: 'Zoom in' },
  { fr: 'Réduire', en: 'Zoom out' },
  { fr: 'Ouvrir dans OpenStreetMap', en: 'Open in OpenStreetMap' },
  { fr: 'Ouvrir dans OpenStreetMap : ${lieu.nom}', en: 'Open in OpenStreetMap: ${lieu.nom}' },
  { fr: 'Les lieux de la carte : ${nom}', en: 'Places on the map: ${nom}' },
  // Les interactions : messages, copier et partager, fenêtre, question, « Voir plus », réordonner.
  // Les graphiques : le dessin, sa table de données et ce qu'écrit la représentation intermédiaire.
  { fr: 'Graphique en courbe', en: 'Line chart' },
  { fr: 'Graphique en barres', en: 'Bar chart' },
  { fr: 'Graphique en camembert', en: 'Pie chart' },
  { fr: 'Valeur', en: 'Value' },
  { fr: 'Libellé', en: 'Label' },
  { fr: 'Voir les données', en: 'View the data' },
  // Les graphiques tactiles : la consigne et la lecture une à une.
  { fr: 'Touchez le graphique pour lire une valeur.', en: 'Touch the chart to read a value.' },
  { fr: 'Flèches gauche et droite : lire les valeurs une à une.', en: 'Left and right arrows: read the values one by one.' },
  { fr: 'Flèches gauche et droite : lire les valeurs une à une. Le graphique défile ; il montre d’abord les dernières valeurs.', en: 'Left and right arrows: read the values one by one. The chart scrolls; it shows the latest values first.' },
  { fr: 'Revenir aux premières valeurs', en: 'Back to the first values' },
  { fr: 'Aller aux dernières valeurs', en: 'Go to the latest values' },
  { fr: '« Début', en: '« Start' },
  { fr: 'Fin »', en: 'End »' },
  { fr: 'Lire les valeurs', en: 'Read the values' },
  { fr: 'Cacher les données', en: 'Hide the data' },
  { fr: 'Les données du graphique', en: 'The chart data' },
  { fr: 'Aucune donnée à afficher.', en: 'No data to display.' },
  // L'audio : le lecteur du téléphone et la transcription.
  { fr: 'Lire la transcription', en: 'Read the transcript', page: true },
  { fr: 'Lecture', en: 'Play' },
  // Le choix et l'envoi d'un fichier.
  { fr: 'Ce fichier', en: 'This file' },
  { fr: '${sujet} est trop gros : ${ecrireTaille(fichier.size)}, le maximum est ${ecrireTaille(maximum)}.', en: '${sujet} is too large: ${ecrireTaille(fichier.size)}, the maximum is ${ecrireTaille(maximum)}.' },
  { fr: "${sujet} n'est pas ${familles.map(refusDe).join(' ni ')}.", en: "${sujet} is not ${familles.map(refusDe).join(' or ')}." },
  // « un fichier .cbz ou .cbr » : le refus d'une famille d'extensions (« accepte ".cbz", ".cbr" »).
  { fr: 'un fichier ', en: 'a file ' },
  { fr: ' ou $1', en: ' or $1' },
  { fr: 'une image', en: 'an image' },
  { fr: 'un son', en: 'a sound' },
  { fr: 'une vidéo', en: 'a video' },
  { fr: 'un PDF', en: 'a PDF' },
  { fr: 'un document', en: 'a document' },
  { fr: ' Mo', en: ' MB' },
  { fr: ' Ko', en: ' KB' },
  { fr: ' octets', en: ' bytes' },
  { fr: 'Ce fichier est trop gros pour le serveur.', en: 'This file is too large for the server.' },
  { fr: "Choisissez d'abord un fichier.", en: 'Choose a file first.' },
  { fr: "Il n'y a rien à modifier.", en: 'There is nothing to change.' },
  { fr: "Il n'y a rien à supprimer.", en: 'There is nothing to delete.' },
  { fr: "Le fichier n'a pas pu être lu.", en: 'The file could not be read.' },
  { fr: 'Ce fichier est trop gros : 25 Mo au plus.', en: 'This file is too large: 25 MB at most.' },
  { fr: 'AAAA-MM-JJ', en: 'YYYY-MM-DD' },
  { fr: 'Fermer le message', en: 'Close the message' },
  { fr: 'Aller au contenu', en: 'Skip to content' },
  { fr: 'Fermer', en: 'Close' },
  { fr: 'Vue de dessus', en: 'Top view' },
  { fr: 'Copié', en: 'Copied' },
  { fr: 'Copier', en: 'Copy' },
  { fr: 'enfoncé', en: 'pressed' },
  { fr: 'Vérification anti-robots', en: 'Anti-bot check' },
  { fr: 'La vérification anti-robots n’est pas réglée : ce formulaire ne peut pas partir.', en: 'The anti-bot check is not set up: this form cannot be sent.' },
  { fr: 'Le contrôle anti-robots n’a pas pu se charger. Rechargez la page.', en: 'The anti-bot check could not load. Reload the page.' },
  { fr: 'Faites la vérification anti-robots avant d’envoyer le formulaire.', en: 'Complete the anti-bot check before sending the form.' },
  { fr: 'Tab : quatre espaces. Échap puis Tab : quitter le champ.', en: 'Tab: four spaces. Escape then Tab: leave the field.' },
  { fr: 'Copie impossible.', en: 'Could not copy.' },
  { fr: 'Lien copié : il ne reste qu’à le coller.', en: 'Link copied: paste it wherever you like.' },
  { fr: 'Texte copié : il ne reste qu’à le coller.', en: 'Text copied: paste it wherever you like.' },
  { fr: 'Partage impossible.', en: 'Could not share.' },
  { fr: 'Oui', en: 'Yes' },
  { fr: 'Non', en: 'No' },
  { fr: 'Voir plus', en: 'See more' },
  { fr: 'Régler la largeur', en: 'Resize the panel' },
  { fr: 'Monter', en: 'Move up' },
  { fr: 'Descendre', en: 'Move down' },
  { fr: 'élément déplaçable', en: 'movable item' },
  { fr: 'Annulé.', en: 'Cancelled.' },
  { fr: 'position ${i + 1} sur ${dernier.current.liste.length}', en: 'position ${i + 1} of ${dernier.current.liste.length}' },
  { fr: 'Pris : ${nommer(actuelle[index])}, ${position(index)}. Flèches pour déplacer, Espace pour déposer, Échap pour annuler.', en: 'Picked up: ${nommer(actuelle[index])}, ${position(index)}. Arrows to move, Space to drop, Escape to cancel.' },
  { fr: 'Déposé : ${nommer(actuelle[index])}, ${position(index)}.', en: 'Dropped: ${nommer(actuelle[index])}, ${position(index)}.' },
  { fr: 'Déplacé en ${position(vers)}.', en: 'Moved to ${position(vers)}.' },
  { fr: 'Déplacé en position ${vers + 1} sur ${copie.length}.', en: 'Moved to position ${vers + 1} of ${copie.length}.' },
  { fr: '${nommer(liste[index])}, position ${index + 1} sur ${liste.length}', en: '${nommer(liste[index])}, position ${index + 1} of ${liste.length}' },
  // Une valeur dans une adresse, les clés d'accès et la preuve récente.
  { fr: "Rien n'a été envoyé : il manque une valeur dans l'adresse", en: 'Nothing was sent: a value is missing in the address' },
  { fr: "Rien n'a été envoyé : une valeur ne convient pas dans l'adresse", en: 'Nothing was sent: a value does not fit in the address' },
  { fr: "La réponse n'a pas pu être lue : elle n'est pas en JSON.", en: 'The answer could not be read: it is not JSON.' },
  { fr: "La réponse n'a pas pu être lue : il y manque", en: 'The answer could not be read: it is missing' },
  { fr: "La réponse n'est pas une image (JPEG, PNG, WebP ou GIF attendu).", en: 'The answer is not an image (JPEG, PNG, WebP or GIF expected).' },
  { fr: 'La route a renvoyé un contenu binaire (', en: 'The route returned binary content (' },
  { fr: ') mais n’annonce pas ce qu’elle rend. Ajoutez « et rend un son », « et rend une image » ou « et rend un fichier » sur la route.', en: ') without declaring what it returns. Add “et rend un son”, “et rend une image” or “et rend un fichier” to the route.' },
  { fr: 'Confirmez que c’est bien vous', en: 'Confirm that it is you' },
  { fr: "Cette action est sensible. Confirmez-la avec votre clé d'accès : Face ID, Touch ID ou Windows Hello.", en: 'This action is sensitive. Confirm it with your passkey: Face ID, Touch ID or Windows Hello.' },
  { fr: 'Confirmer', en: 'Confirm' },
  { fr: 'Annuler', en: 'Cancel' },
  { fr: "Vous n'avez plus votre clé d'accès ? Écrivez un de vos codes de secours. Chacun ne sert qu'une fois.", en: 'No longer have your passkey? Enter one of your backup codes. Each one works only once.' },
  { fr: "Ce code de secours n'est pas accepté.", en: 'This backup code is not accepted.' },
  { fr: "Vous n'avez pas confirmé : rien n'a été fait.", en: 'You did not confirm: nothing was done.' },
  { fr: "La confirmation n'a pas été acceptée. Réessayez.", en: 'The confirmation was not accepted. Try again.' },
  { fr: "Ce geste demande une clé d'accès, et ce compte n'en a pas : ajoutez-en une, puis recommencez.", en: 'This action requires a passkey, and this account has none: add one, then start again.' },
  { fr: "Une clé d'accès a besoin du verrouillage de votre appareil. Créez un code, une empreinte ou un visage dans ses réglages.", en: 'A passkey needs your device to be locked. Create a code, a fingerprint or a face in its settings.' },
  { fr: "Une clé d'accès a besoin du verrouillage de votre appareil. Créez un code, une empreinte ou un visage dans ses paramètres.", en: 'A passkey needs your device to be locked. Create a code, a fingerprint or a face in its settings.' },
  { fr: "Pour confirmer que c'est vous, cet appareil a besoin d'un verrouillage. Créez un code, une empreinte ou un visage dans ses réglages.", en: 'To confirm it is you, this device needs to be locked. Create a code, a fingerprint or a face in its settings.' },
  { fr: "Pour confirmer que c'est vous, cet appareil a besoin d'un verrouillage. Créez un code, une empreinte ou un visage dans ses paramètres.", en: 'To confirm it is you, this device needs to be locked. Create a code, a fingerprint or a face in its settings.' },
  { fr: "Une clé d'accès a besoin d'un code sur votre appareil. Créez-le dans Réglages, « Face ID et code » ou « Touch ID et code », puis recommencez.", en: 'A passkey needs a passcode on your device. Create it in Settings, “Face ID & Passcode” or “Touch ID & Passcode”, then start again.' },
  { fr: "Pour confirmer que c'est vous, cet appareil a besoin d'un code. Créez-le dans Réglages, « Face ID et code » ou « Touch ID et code », puis recommencez.", en: 'To confirm it is you, this device needs a passcode. Create it in Settings, “Face ID & Passcode” or “Touch ID & Passcode”, then start again.' },
  { fr: "Une clé d'accès a besoin de Windows Hello. Créez un code PIN dans les paramètres de Windows, puis recommencez.", en: 'A passkey needs Windows Hello. Create a PIN in Windows settings, then start again.' },
  { fr: 'Ouvrir les réglages', en: 'Open settings' },
  { fr: 'Ouvrir les paramètres', en: 'Open settings' },
  { fr: 'Plus tard', en: 'Later' },
  { fr: "Cet appareil ne gère pas les clés d'accès.", en: 'This device does not support passkeys.' },
  { fr: "La création de la clé d'accès a été annulée.", en: 'Creating the passkey was cancelled.' },
  { fr: "Clé d'accès ajoutée.", en: 'Passkey added.' },
  { fr: "La clé d'accès n'a pas pu être préparée.", en: 'The passkey could not be prepared.' },
  { fr: "Cette clé d'accès n'a pas été acceptée.", en: 'This passkey was not accepted.' },
  { fr: "L'API a refusé cette clé d'accès avant de la lire. Recommencez : une autre clé sera créée.", en: 'The API refused this passkey before reading it. Start again: another passkey will be created.' },
  { fr: "Cette API ne propose pas les clés d'accès.", en: 'This API does not offer passkeys.' },
  { fr: 'Cette API ne propose pas la double authentification.', en: 'This API does not offer two-factor authentication.' },
  { fr: "Cette API ne propose pas la connexion par clé d'accès. Connectez-vous avec votre e-mail et votre mot de passe.", en: 'This API does not offer sign-in with a passkey. Sign in with your email and password.' },
  { fr: 'Codes de secours', en: 'Recovery codes' },
  { fr: "Gardez ces codes en lieu sûr : chacun remplace une fois votre clé d'accès. Ils ne seront plus affichés.", en: 'Keep these codes in a safe place: each one replaces your passkey once. They will not be shown again.' },
  { fr: 'J’ai gardé ces codes', en: 'I have saved these codes' },
  { fr: 'Confirmez votre mot de passe', en: 'Confirm your password' },
  { fr: 'Votre mot de passe', en: 'Your password' },
  { fr: 'Afficher le mot de passe', en: 'Show password' },
  { fr: 'Masquer le mot de passe', en: 'Hide password' },
  { fr: 'Continuer', en: 'Continue' },
  // Le transport et la sécurité du compte (serveur.js, compte-securise.js).
  { fr: "Le serveur n'a pas répondu.", en: 'The server did not answer.' },
  { fr: 'Le champ « ${champ} » ${faute}.', en: 'The field “${champ}” ${faute}.' },
  { fr: 'doit être un nombre entier', en: 'must be a whole number' },
  { fr: 'doit être entre ${min} et ${max}', en: 'must be between ${min} and ${max}' },
  { fr: 'doit être au moins ${min}', en: 'must be at least ${min}' },
  { fr: 'doit être au plus ${max}', en: 'must be at most ${max}' },
  { fr: 'doit avoir entre ${bas} et ${haut} caractères', en: 'must have between ${bas} and ${haut} characters' },
  { fr: 'doit avoir au moins ${bas} caractères', en: 'must have at least ${bas} characters' },
  { fr: 'doit avoir au plus ${haut} caractères', en: 'must have at most ${haut} characters' },
  { fr: "doit être l’une de ces valeurs : ${bornes.parmi.join(', ')}", en: "must be one of these values: ${bornes.parmi.join(', ')}" },
  { fr: 'doit être une adresse e-mail', en: 'must be an email address' },
  { fr: 'doit être un numéro de téléphone', en: 'must be a phone number' },
  { fr: 'doit être une adresse web (https://…)', en: 'must be a web address (https://…)' },
  { fr: 'doit avoir au plus ${haut} éléments', en: 'must have at most ${haut} items' },
  { fr: 'a un élément qui ${faute}', en: 'has an item that ${faute}' },
  { fr: "La connexion avec Google n'est pas encore réglée sur le serveur.", en: 'Google sign-in is not set up on the server yet.' },
  { fr: 'La fenêtre de Google a été bloquée : autorisez les fenêtres pour ce site, puis réessayez.', en: "Google's window was blocked: allow pop-ups for this site, then try again." },
  { fr: "La réponse s'est interrompue avant la fin.", en: 'The answer was cut off before the end.' },
  { fr: 'La réponse du serveur est trop volumineuse.', en: 'The server\'s answer is too large.' },
  { fr: "La session n'a pas pu s'ouvrir.", en: 'The session could not be opened.' },
  { fr: "Google a refusé la connexion.", en: "Google refused the sign-in." },
  { fr: "La connexion avec Google n'a pas abouti à temps (la fenêtre a peut-être été fermée) : rien n'est parti.", en: "Google sign-in did not finish in time (the window may have been closed): nothing was sent." },
  { fr: "Le navigateur n'a pas pu s'ouvrir pour la connexion avec Google.", en: "The browser could not open for Google sign-in." },
  { fr: "Vous pouvez fermer cet onglet et revenir à l'application.", en: "You can close this tab and go back to the app." },
  { fr: "Cette page ne correspond à aucune connexion en cours. Revenez à l'application, puis recommencez.", en: "This page does not match any sign-in in progress. Go back to the app, then start again." },
  { fr: "La connexion avec Google n'est pas proposée sur Windows par ce serveur.", en: "This server does not offer Google sign-in on Windows." },
  { fr: "Google n'a pas donné de code de connexion : rien n'est parti.", en: "Google did not give a sign-in code: nothing was sent." },
  { fr: "Google n'a pas répondu : rien n'est parti.", en: "Google did not answer: nothing was sent." },
  { fr: "Google n'a pas donné de jeton de connexion : rien n'est parti.", en: "Google did not give a sign-in token: nothing was sent." },
  { fr: 'La connexion avec Google a été annulée.', en: 'Google sign-in was cancelled.' },
  { fr: 'Pas de réseau : ce sera envoyé dès que la connexion revient.', en: 'No network: this will be sent as soon as the connection is back.' },
  { fr: 'Des envois trop anciens ont été effacés.', en: 'Requests kept for too long were erased.' },
  { fr: 'Un envoi gardé a été refusé : ', en: 'A kept request was refused: ' },
  { fr: 'Le serveur ne répond pas.', en: 'The server is not answering.' },
  { fr: ' Données du ', en: ' Data from ' },
  { fr: "Cet envoi n'a pas pu être gardé sur cet appareil.", en: 'This request could not be kept on this device.' },
  { fr: 'la connexion avec Google a été refusée', en: 'Google sign-in was refused' },
  { fr: "La connexion avec Apple n'est pas encore réglée sur le serveur.", en: 'Apple sign-in is not set up on the server yet.' },
  { fr: "La fenêtre d'Apple n'a pas pu s'ouvrir. Réessayez dans un instant.", en: "Apple's window could not open. Try again in a moment." },
  { fr: 'La connexion avec Apple a été annulée.', en: 'Apple sign-in was cancelled.' },
  { fr: 'la connexion avec Apple a été refusée', en: 'Apple sign-in was refused' },
  { fr: 'Trop de tentatives. Réessayez dans quelques minutes.', en: 'Too many attempts. Try again in a few minutes.' },
  { fr: "L'invitation n'est pas partie.", en: 'The invitation was not sent.' },
  { fr: "Ce compte n'a pas changé.", en: 'This account did not change.' },
  { fr: "Le paiement n'a pas pu commencer.", en: 'The payment could not start.' },
  { fr: "Cette image ne peut pas être jointe : elle n'est pas sur ce site.", en: 'This image cannot be attached: it is not on this site.' },
  { fr: "Cette image n'a pas pu être lue.", en: 'This image could not be read.' },
  { fr: "Cette image n'est pas lisible.", en: 'This image is not readable.' },
  { fr: 'Aucune image à joindre.', en: 'No image to attach.' },
  { fr: "L'image doit être une image JPEG, PNG, WebP ou GIF.", en: 'The image must be a JPEG, PNG, WebP or GIF image.' },
  { fr: "L'image dépasse 5 Mo.", en: 'The image is larger than 5 MB.' },
  { fr: "L'IA n'a pas répondu.", en: 'The AI did not answer.' },
  { fr: 'Cet appareil ne reçoit pas les notifications.', en: 'This device does not receive notifications.' },
  { fr: 'Les notifications sont refusées sur cet appareil.', en: 'Notifications are blocked on this device.' },
  { fr: 'Les notifications ne sont pas réglées sur ce serveur.', en: 'Notifications are not set up on this server.' },
  { fr: "Cet appareil n'a pas pu s'abonner aux notifications.", en: 'This device could not subscribe to notifications.' },
  { fr: "Cet appareil n'a pas été inscrit.", en: 'This device was not registered.' },
  { fr: "Le rôle n'a pas changé.", en: 'The role did not change.' },
  { fr: "Cette adresse e-mail n'est pas valable.", en: 'This email address is not valid.' },
  { fr: "Ce lien n'est plus valable. Demandez-en un nouveau.", en: 'This link is no longer valid. Ask for a new one.' },
  { fr: "Le compte n'a pas été créé.", en: 'The account was not created.' },
  { fr: "Ce lien de confirmation n'est plus valable : inscrivez-vous de nouveau.", en: 'This confirmation link is no longer valid: sign up again.' },
  { fr: "le mot de passe n'a pas été changé", en: 'the password was not changed' },
  { fr: "le compte n'a pas été supprimé", en: 'the account was not deleted' },
  { fr: 'Code à six chiffres', en: 'Six-digit code' },
  { fr: "Code QR à scanner dans une application d'authentification", en: 'QR code to scan in an authenticator app' },
  { fr: 'Code de vérification', en: 'Verification code' },
  { fr: 'Code de secours', en: 'Backup code' },
  { fr: 'Ce code est incorrect.', en: 'This code is incorrect.' },
  { fr: 'Saisissez un de vos codes de secours : il ne servira qu’une fois.', en: 'Type one of your backup codes: it works only once.' },
  { fr: 'Saisissez le code affiché par votre application d’authentification.', en: 'Type the code shown by your authenticator app.' },
  { fr: 'Utiliser le code à six chiffres', en: 'Use the six-digit code' },
  { fr: 'Utiliser un code de secours', en: 'Use a backup code' },
  { fr: 'Gardez ces codes en lieu sûr : chacun remplace une fois le code à six chiffres. Ils ne seront plus affichés.', en: 'Keep these codes somewhere safe: each one replaces the six-digit code once. They will not be shown again.' },
  { fr: "La double authentification n'a pas pu commencer.", en: 'Two-factor authentication could not start.' },
  { fr: 'Clé à saisir à la main : ', en: 'Key to type by hand: ' },
  { fr: 'Scannez ce code dans votre application d’authentification, puis saisissez le code qu’elle affiche.', en: 'Scan this code in your authenticator app, then type the code it shows.' },
  { fr: 'La double authentification est désactivée.', en: 'Two-factor authentication is turned off.' },
  { fr: 'La double authentification est active. Codes de secours restants : ', en: 'Two-factor authentication is on. Backup codes left: ' },
  { fr: 'Nouveaux codes de secours', en: 'New backup codes' },
  { fr: "Cet appareil a déjà une clé d'accès pour ce compte.", en: 'This device already has a passkey for this account.' },
  { fr: "La connexion n'a pas pu commencer.", en: 'Sign-in could not start.' },
  { fr: "La connexion par clé d'accès a été annulée.", en: 'Passkey sign-in was cancelled.' },
  { fr: "Cette clé d'accès n'est pas reconnue.", en: 'This passkey is not recognised.' },
  { fr: 'Activer', en: 'Turn on' },
  { fr: 'Désactiver', en: 'Turn off' },
  { fr: 'Vérifier', en: 'Verify' },
  { fr: 'La signature a été annulée.', en: 'The signature was cancelled.' },
  { fr: 'Ce défi ne se signe pas : il lui manque « challenge ».', en: 'This challenge cannot be signed: it has no “challenge”.' },
  { fr: "La connexion avec Apple n'est pas proposée sur Android par ce serveur.", en: 'Apple sign-in is not offered on Android by this server.' },
  { fr: 'Saisissez le code envoyé par e-mail à ', en: 'Type the code emailed to ' },
  { fr: '. Regardez aussi dans les indésirables.', en: '. Check your spam folder too.' },
  { fr: 'Recevoir un code par e-mail (', en: 'Get a code by email (' },
  { fr: 'Saisissez le code envoyé par SMS au ', en: 'Type the code texted to ' },
  { fr: 'Recevoir un code par SMS (', en: 'Get a code by text message (' },
  { fr: 'Le code n’a pas pu partir.', en: 'The code could not be sent.' },
  { fr: 'Ne plus demander de code sur cet appareil pendant ', en: 'Do not ask for a code on this device again for ' },
  { fr: ' jours', en: ' days' },
  { fr: 'Renvoyer le code', en: 'Send the code again' },
  { fr: 'Un nouveau code vient de partir.', en: 'A new code has just been sent.' },
  { fr: ' Un code de secours convient aussi.', en: ' A backup code works too.' },
  { fr: 'Votre numéro', en: 'Your number' },
  { fr: 'Écrivez le numéro avec son pays, par exemple +33 6 12 34 56 78.', en: 'Write the number with its country code, for example +33 6 12 34 56 78.' },
  { fr: 'Numéro de téléphone', en: 'Phone number' },
  { fr: 'Un code est demandé après votre mot de passe. Codes de secours restants : ', en: 'A code is asked for after your password. Backup codes left: ' },
  { fr: 'Choisissez comment prouver que c’est vous, après votre mot de passe.', en: 'Choose how to prove it is you, after your password.' },
  { fr: 'Pas encore activé', en: 'Not turned on yet' },
  { fr: 'Actif', en: 'On' },
  { fr: 'Actif : ', en: 'On: ' },
  { fr: 'Activer : ', en: 'Turn on: ' },
  { fr: 'Désactiver : ', en: 'Turn off: ' },
  { fr: 'Changer', en: 'Change' },
  { fr: 'Changer le mot de passe', en: 'Change the password' },
  { fr: "Le mot de passe n'a pas été changé.", en: 'The password was not changed.' },
  { fr: 'Votre session a expiré. Confirmez que c’est bien vous.', en: 'Your session has expired. Confirm that it is you.' },
  { fr: 'Application d’authentification', en: 'Authenticator app' },
  { fr: 'Utiliser mon application d’authentification', en: 'Use my authenticator app' },
  { fr: 'Rétrécir', en: 'Zoom out' },
  { fr: 'Taille réelle', en: 'Actual size' },
  // Ce que disent l'appareil et l'ordinateur : permissions, photo, position, fichiers, Google et Apple, notifications.
  { fr: "L'appareil photo n'est pas permis : autorisez-le dans les réglages de l'appareil.", en: 'The camera is not allowed: allow it in the device settings.' },
  { fr: "Cet appareil n'a pas d'application pour prendre une photo.", en: 'This device has no app to take a photo.' },
  { fr: "La position n'est pas permise : autorisez-la dans les réglages de l'appareil.", en: 'Location is not allowed: allow it in the device settings.' },
  { fr: "La position de l'appareil est désactivée.", en: 'The device location is turned off.' },
  { fr: "La position n'a pas pu être lue. Réessayez dehors ou près d'une fenêtre.", en: 'The location could not be read. Try again outside or near a window.' },
  { fr: 'Placez le code dans le cadre', en: 'Place the code inside the frame' },
  { fr: 'Aucune application ne sait ouvrir ce fichier.', en: 'No app can open this file.' },
  { fr: "Il n'y a rien à télécharger.", en: 'There is nothing to download.' },
  { fr: 'Aucune application ne sait ouvrir cette adresse.', en: 'No app can open this address.' },
  { fr: "Ce fichier n'a pas pu être lu.", en: 'This file could not be read.' },
  { fr: "Le paiement n'a pas pu s'ouvrir.", en: 'The payment could not be opened.' },
  { fr: 'La réponse était trop longue : elle a été coupée.', en: 'The answer was too long: it was cut short.' },
  { fr: 'Ce compte demande un code à six chiffres, que cette application ne sait pas saisir.', en: 'This account needs a six-digit code, which this app cannot take.' },
  { fr: 'La connexion a été annulée.', en: 'Sign-in was cancelled.' },
  { fr: 'Ouvrez le lien reçu par e-mail pour choisir votre mot de passe.', en: 'Open the link you received by email to choose your password.' },
  { fr: 'Ouvrez le lien reçu par e-mail pour confirmer votre adresse.', en: 'Open the link you received by email to confirm your address.' },
  { fr: 'Ouvrez le lien reçu par e-mail dans votre navigateur pour confirmer votre adresse.', en: 'Open the link you received by email in your browser to confirm your address.' },
  { fr: "L'accès au micro est refusé : autorisez-le dans les réglages de l'appareil.", en: 'Microphone access is denied: allow it in the device settings.' },
  { fr: "Cet appareil n'a pas de caméra.", en: 'This device has no camera.' },
  { fr: "L'accès à la caméra est refusé : autorisez-le dans les réglages de l'appareil.", en: 'Camera access is denied: allow it in the device settings.' },
  { fr: "L'image ne peut pas être ouverte.", en: 'The image cannot be opened.' },
  { fr: "Le scanner de documents n'est pas disponible : il demande les services Google à jour.", en: 'The document scanner is not available: it needs up-to-date Google services.' },
  { fr: "Le document n'a pas pu être écrit.", en: 'The document could not be written.' },
  { fr: "La connexion avec Google n'est pas encore réglée sur le serveur (GOOGLE_CLIENT_ID).", en: 'Google sign-in is not set up on the server yet (GOOGLE_CLIENT_ID).' },
  { fr: "La fenêtre de Google n'a pas pu s'ouvrir. Réessayez dans un instant.", en: 'The Google window could not open. Try again in a moment.' },
  { fr: "Aucun compte Google n'est ajouté à cet appareil.", en: 'No Google account has been added to this device.' },
  { fr: "La connexion avec Google n'a pas pu s'ouvrir sur cet appareil.", en: 'Google sign-in could not open on this device.' },
  { fr: "Google n'a pas confirmé votre compte.", en: 'Google did not confirm your account.' },
  { fr: "La page d'Apple n'a pas pu s'ouvrir. Réessayez dans un instant.", en: 'The Apple page could not open. Try again in a moment.' },
  { fr: "La connexion avec Apple n'est pas encore réglée sur le serveur (APPLE_SERVICE_ID).", en: 'Apple sign-in is not set up on the server yet (APPLE_SERVICE_ID).' },
  { fr: "La connexion avec Apple n'a pas pu être vérifiée.", en: 'Apple sign-in could not be verified.' },
  { fr: "Apple n'a pas confirmé votre compte.", en: 'Apple did not confirm your account.' },
  { fr: "Les notifications ne sont pas permises : autorisez-les dans les réglages de l'appareil.", en: 'Notifications are not allowed: allow them in the device settings.' },
  { fr: 'Les notifications ne sont pas encore réglées pour cette application.', en: 'Notifications are not set up for this app yet.' },
  { fr: "Les notifications n'ont pas pu être activées. Réessayez dans un instant.", en: 'Notifications could not be turned on. Try again in a moment.' },
  { fr: "Ouvrir dans l'application d'authentification", en: 'Open in the authenticator app' },
  { fr: "Aucune application d'authentification n'est installée sur cet appareil.", en: 'No authenticator app is installed on this device.' },
  { fr: "La fenêtre des clés d'accès n'a pas pu s'ouvrir. Réessayez dans un instant.", en: 'The passkey window could not open. Try again in a moment.' },
  { fr: "La fenêtre des clés d'accès n'a pas pu s'ouvrir sur cet appareil.", en: 'The passkey window could not open on this device.' },
  { fr: "La clé d'accès n'a pas pu être créée sur cet appareil.", en: 'The passkey could not be created on this device.' },
  { fr: "Aucune clé d'accès n'est enregistrée sur cet appareil pour cette application.", en: 'No passkey is saved on this device for this app.' },
  { fr: 'Cette adresse ne peut pas s’ouvrir.', en: 'This address cannot be opened.' },
  { fr: 'Cette page s’est arrêtée.', en: 'This page has stopped.' },
  { fr: 'La page « ', en: 'The page “' },
  { fr: " » n'existe pas.", en: '” does not exist.' },
  { fr: 'Une erreur est survenue : ', en: 'An error occurred: ' },
  { fr: "Ce lien n'a pas pu s'ouvrir.", en: 'This link could not be opened.' },
  { fr: "Le presse-papiers n'est pas disponible.", en: 'The clipboard is not available.' },
  { fr: 'Clé à saisir à la main', en: 'Key to type by hand' },
  { fr: 'Déplié', en: 'Expanded' },
  { fr: 'Choisir une date', en: 'Choose a date' },
  { fr: 'Choisir une heure', en: 'Choose a time' },
  { fr: 'Effacer', en: 'Clear' },
  { fr: "Aujourd'hui", en: 'Today' },
  { fr: 'Maintenant', en: 'Now' },
  { fr: 'Replié', en: 'Collapsed' },
  { fr: 'Nouvelle version prête :', en: 'New version ready:' },
  { fr: "L'installer maintenant ? L'application se ferme, puis s'ouvre de nouveau.", en: 'Install it now? The app closes, then opens again.' },
  { fr: 'Installer', en: 'Install' },
  { fr: 'Pas de connexion au serveur. Vérifiez le réseau, puis réessayez.', en: 'No connection to the server. Check the network, then try again.' },
];

/** Le texte d'un message dans une langue : sa version, sinon le français. */
export function versionDe(message: Versions, code: string): string {
  if (code === 'en') return message.en;
  return AUTRES_LANGUES[message.fr]?.[code as keyof AutresLangues] ?? message.fr;
}

/**
 * Un message intégré dans chaque langue du site, la langue de base en premier ;
 * rien si le message n'est pas dans la table. Sert aux textes que la
 * représentation intermédiaire écrit elle-même (« Graphique en courbe »).
 */
export function messageEnLangues(fr: string, codes: string[]): MessageEnLangues | undefined {
  const message = MESSAGES.find((m) => m.fr === fr);
  // Une seule langue (ou aucune) : le message reste celui du code produit d'avant.
  return message && codes.length > 1 ? codes.map((code) => ({ code, texte: versionDe(message, code) })) : undefined;
}

/** Les erreurs de champ, avant l'envoi d'un formulaire : le libellé du champ dans la langue du message. */
const CHAMPS = {
  cocher: { fr: (l: string) => `Cochez « ${l} » pour continuer.`, en: (l: string) => `Check “${l}” to continue.` },
  choisir: { fr: (l: string) => `Choisissez une valeur pour « ${l} ».`, en: (l: string) => `Choose a value for “${l}”.` },
  obligatoire: { fr: (l: string) => `Le champ « ${l} » est obligatoire.`, en: (l: string) => `The field “${l}” is required.` },
  email: {
    fr: (l: string) => `« ${l} » n’a pas la forme d’une adresse email (par exemple nom@exemple.cd).`,
    en: (l: string) => `“${l}” does not look like an email address (for example name@example.com).`,
  },
  date: {
    fr: (l: string) => `« ${l} » doit être une date écrite AAAA-MM-JJ (par exemple 2026-01-31).`,
    en: (l: string) => `“${l}” must be a date written YYYY-MM-DD (for example 2026-01-31).`,
  },
  heure: {
    fr: (l: string) => `« ${l} » doit être une heure écrite HH:MM (par exemple 14:30).`,
    en: (l: string) => `“${l}” must be a time written HH:MM (for example 14:30).`,
  },
  adresseWeb: {
    fr: (l: string) => `« ${l} » doit être une adresse web complète, qui commence par https://.`,
    en: (l: string) => `“${l}” must be a full web address, starting with https://.`,
  },
  nombre: { fr: (l: string) => `« ${l} » doit être un nombre.`, en: (l: string) => `“${l}” must be a number.` },
  auMoins: { fr: (l: string, n = 0) => `« ${l} » doit être au moins ${n}.`, en: (l: string, n = 0) => `“${l}” must be at least ${n}.` },
  auPlus: { fr: (l: string, n = 0) => `« ${l} » doit être au plus ${n}.`, en: (l: string, n = 0) => `“${l}” must be at most ${n}.` },
};

/** L'erreur d'un champ dans une langue (le français pour une langue inconnue). */
function champDansLaLangue(genre: keyof typeof CHAMPS, code: string): (l: string, n?: number) => string {
  if (code === 'en') return CHAMPS[genre].en;
  return CHAMPS_AUTRES_LANGUES[genre]?.[code as keyof AutresLangues] ?? CHAMPS[genre].fr;
}

/** Un message dans chaque langue du site : la langue et son texte (le français seul sans bloc « langues »). */
export type MessageEnLangues = { code: string; texte: string }[];

/**
 * Ce qui est vérifié avant d'envoyer un formulaire, pour un champ : des
 * paires (condition d'erreur, message). `libelles` donne le libellé du champ
 * dans chaque langue du site ; sans langues, le français seul. Cela aide la
 * personne ; cela ne protège rien (le serveur vérifie de nouveau).
 */
export function verificationsDuChamp(variable: string, saisie: Saisie | undefined, libelles: { code: string; libelle: string }[]): [string, MessageEnLangues][] {
  const sorte = saisie?.sorte ?? 'texte';
  const rempli = `${variable}.trim() !== ''`;
  const message = (genre: keyof typeof CHAMPS, nombre?: number): MessageEnLangues =>
    libelles.map(({ code, libelle }) => ({ code, texte: champDansLaLangue(genre, code)(libelle, nombre) }));
  const resultat: [string, MessageEnLangues][] = [];
  if (saisie?.obligatoire) {
    if (sorte === 'case') resultat.push([`!${variable}`, message('cocher')]);
    else if (sorte === 'choix' || sorte === 'liste') resultat.push([`${variable} === ''`, message('choisir')]);
    else resultat.push([`${variable}.trim() === ''`, message('obligatoire')]);
  }
  const forme = (motif: string, genre: keyof typeof CHAMPS) => resultat.push([`${rempli} && !${motif}.test(${variable}.trim())`, message(genre)]);
  switch (sorte) {
    case 'email':
      forme('/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/', 'email');
      break;
    case 'date':
      forme('/^\\d{4}-\\d{2}-\\d{2}$/', 'date');
      break;
    case 'heure':
      forme('/^\\d{2}:\\d{2}$/', 'heure');
      break;
    case 'adresseWeb':
      forme('/^https?:\\/\\/\\S+$/', 'adresseWeb');
      break;
    case 'nombre': {
      const nombre = `Number(${variable}.replace(',', '.'))`;
      resultat.push([`${rempli} && Number.isNaN(${nombre})`, message('nombre')]);
      if (saisie?.minimum !== undefined) resultat.push([`${rempli} && ${nombre} < ${saisie.minimum}`, message('auMoins', saisie.minimum)]);
      if (saisie?.maximum !== undefined) resultat.push([`${rempli} && ${nombre} > ${saisie.maximum}`, message('auPlus', saisie.maximum)]);
      break;
    }
  }
  return resultat;
}

/** Les versions écrites en clair d'un libellé, par langue (« en » → « Name ») ; vide sans versions. */
export function libellesEnLangues(valeur: Valeur): Map<string, string> {
  const versions = new Map<string, string>();
  if (valeur.type !== 'texte') return versions;
  for (const version of valeur.versions ?? []) {
    if (version.parties.every((p) => 'texte' in p)) versions.set(version.code, version.parties.map((p) => ('texte' in p ? p.texte : '')).join(''));
  }
  return versions;
}

/** Une chaîne JavaScript entre apostrophes. */
const apostrophes = (texte: string) =>
  `'${texte
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, (c) => `\\x${c.charCodeAt(0).toString(16).padStart(2, '0')}`)}'`;

/** Le message en code : une chaîne seule, ou `t({ fr: '…', en: '…' })` avec plusieurs langues. */
export function messageEnCode(message: MessageEnLangues, chaine: (texte: string) => string): string {
  if (message.length === 1) return chaine(message[0].texte);
  return `t({ ${message.map((m) => `${m.code}: ${apostrophes(m.texte)}`).join(', ')} })`;
}

/** Les versions d'un message fixe, dans l'ordre des langues du site (la langue de base en premier). */
function enCode(message: Versions, codes: string[], gabarit: boolean): string {
  const ecrire = (texte: string) => (gabarit ? `\`${texte}\`` : apostrophes(texte));
  return `t({ ${codes.map((code) => `${code}: ${ecrire(versionDe(message, code))}`).join(', ')} })`;
}

const echapperRegex = (texte: string) => texte.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Avec des langues : les messages fixes d'un fichier produit passent par
 * `t()`. Sont reconnus, pour chaque message : le texte entre apostrophes ou
 * entre guillemets, l'attribut (`aria-label="Précédent"`), le texte
 * d'un élément (`>Page introuvable<`, ou seul sur sa ligne) et le gabarit
 * (`` `Note : ${nombre} sur ${maximum}` ``).
 *
 * Dans une page (`partout` faux), où les textes de la personne côtoient ceux
 * de Humalis, seuls les attributs écrits par Humalis sont traduits
 * (`aria-label="Quantité"`, `'aria-label': 'Diminuer'`) : un texte de la
 * personne qui s'écrirait « Suivant » reste le sien.
 * `importer` dit d'où prendre `t` (« ./langue ») ; absent, `t` est déjà là.
 */
export function traduireMessages(code: string, codes: string[], options: { importer?: string; partout: boolean }): string {
  // Chaque message traduit est d'abord mis de côté (une marque), pour ne pas être traduit deux fois.
  const traduits: string[] = [];
  const marque = (texte: string) => `\u0000${traduits.push(texte) - 1}\u0000`;
  // Le HTML d'une page est une chaîne (gabarit('…')) : une expression n'y a pas sa place, et ses textes sont déjà suivis par la page.
  let resultat = code.replace(/\bgabarit\('(?:[^'\\]|\\.)*'\)/g, (lu) => marque(lu));
  for (const message of MESSAGES) {
    const gabarit = message.fr.includes('${');
    const traduit = marque(enCode(message, codes, gabarit));
    if (gabarit) {
      if (options.partout) resultat = resultat.split(`\`${message.fr}\``).join(traduit);
      continue;
    }
    const simple = apostrophes(message.fr);
    const double = JSON.stringify(message.fr);
    // aria-label="Précédent" : l'attribut devient une expression.
    resultat = resultat.replace(new RegExp(`=${echapperRegex(double)}(?=[\\s/>])`, 'g'), `={${traduit}}`);
    // 'aria-label': 'Diminuer' (le site statique).
    resultat = resultat.split(`'aria-label': ${simple}`).join(`'aria-label': ${traduit}`);
    // Le texte d'un <summary> que la page écrit elle-même (la transcription d'un son).
    if (message.page && !options.partout) {
      resultat = resultat.split(`<summary>${message.fr}</summary>`).join(`<summary>{${traduit}}</summary>`);
      // Le site statique l'écrit sur plusieurs lignes : creer('summary', {  },\n 'Lire la transcription',
      resultat = resultat.replace(new RegExp(`(creer\\('summary', \\{\\s*\\},\\s*)${echapperRegex(simple)}`, 'g'), (_, debut: string) => `${debut}${traduit}`);
    }
    if (!options.partout) continue;
    resultat = resultat
      // >Page introuvable< ou « Réessayer » seul sur sa ligne : le texte devient une expression.
      .replace(new RegExp(`>${echapperRegex(message.fr)}<`, 'g'), `>{${traduit}}<`)
      .replace(new RegExp(`^(\\s+)${echapperRegex(message.fr)}$`, 'gm'), `$1{${traduit}}`)
      .split(simple)
      .join(traduit)
      .split(double)
      .join(traduit);
  }
  resultat = resultat.replace(/\u0000(\d+)\u0000/g, (_, rang: string) => traduits[Number(rang)]);
  if (resultat === code || options.importer === undefined) return resultat;
  // t est déjà pris à la langue (un composant qui a ses propres textes) : rien à importer.
  if (/\bconst \{[^}]*\bt\b[^}]*\} = useLangue\(\)/.test(resultat) || /import \{[^}]*\bt\b[^}]*\} from '[^']*langue'/.test(resultat)) return resultat;
  const ligne = `import { t } from '${options.importer}';\n`;
  // Après le dernier import du fichier, sinon tout en haut.
  const imports = [...resultat.matchAll(/^import [^\n]*\n/gm)];
  const fin = imports.length > 0 ? imports[imports.length - 1].index! + imports[imports.length - 1][0].length : 0;
  return resultat.slice(0, fin) + ligne + resultat.slice(fin);
}

/** Les messages intégrés d'un site statique : humalis.js partout, les scripts des pages dans leurs attributs (t est pris à humalis). */
export function messagesDuSiteStatique(fichiers: Map<string, string>, codes: string[]): void {
  for (const [chemin, contenu] of fichiers) {
    if (!chemin.endsWith('.js') || chemin === 'humalis/qrcode.js') continue;
    const partout = chemin === 'humalis/humalis.js' || chemin === 'pages/introuvable-humalis.js';
    let traduit = traduireMessages(chemin === 'humalis/graphique.js' ? graphiqueStatiqueEnLangues(contenu, codes) : contenu, codes, { partout });
    if (traduit !== contenu && chemin !== 'humalis/humalis.js') {
      // Le script prend t à humalis.js, comme ses autres outils.
      traduit = traduit.replace(/const \{ ([^}]*) \} = humalis;/g, (ligne, noms: string) => (/\bt\b/.test(noms) ? ligne : `const { ${noms}, t } = humalis;`));
    }
    fichiers.set(chemin, traduit);
  }
}

// ─── Les fichiers produits qui ont besoin de plus qu'un message ─────────────

/** Un message fixe en code, `t({ fr: '…', en: '…', … })`, pour les langues du site (le message doit être dans la table). */
export function messageFixeEnCode(fr: string, codes: string[]): string {
  return enCode(messageDe(fr), codes, false);
}

/** La région des nombres de chaque langue (« en » → « en-US »). */
function regionsDesNombres(): Record<string, string> {
  return Object.fromEntries(Object.entries(REGIONS_LANGUES).map(([code, r]) => [code, r.nombre]));
}

/** Un message de la table, par son texte français (il y est, c'est une erreur de programmation sinon). */
function messageDe(fr: string): Versions {
  const message = MESSAGES.find((m) => m.fr === fr);
  if (!message) throw new Error(`message intégré inconnu : ${fr}`);
  return message;
}

/**
 * La géométrie des graphiques avec des langues : les nombres et les
 * pourcentages suivent la langue de la figure (`config.langue`), au lieu du
 * français seul. Sans langues, le fichier n'est pas touché.
 */
export function geometrieEnLangues(code: string): string {
  return code
    .replace(/^(\s*)\/\*\* Le nombre d'une ligne/m, "$1/** La région des nombres de la figure en cours de calcul (« fr-FR » ou « en-US »). */\n$1let REGION_GRAPHIQUE = 'fr-FR';\n\n$1/** Le nombre d'une ligne")
    .split("toLocaleString('fr-FR'")
    .join('toLocaleString(REGION_GRAPHIQUE')
    // Le programme donne toujours l'en-tête des libellés (dans chaque langue) : plus de repli en français.
    .replace("config.nomEtiquettes || 'Libellé'", "config.nomEtiquettes || ''")
    .replace(/^(\s*)function calculerGraphique\(config, lignes, formater, largeur\) \{\n/m, `$&$1  REGION_GRAPHIQUE = (${JSON.stringify(regionsDesNombres())})[config.langue] || 'fr-FR';\n`);
}

/**
 * Le choix d'un fichier avec des langues : la taille s'écrit « 8,2 Mo » en
 * français, « 8.2 MB » en anglais ; les noms de types se lisent à l'usage (une
 * propriété qui lit la langue courante).
 */
export function choixFichierEnLangues(code: string, codes: string[] = ['fr', 'en']): string {
  return code
    .split("toLocaleString('fr-FR'")
    .join(`toLocaleString(t({ ${codes.map((c) => `${c}: '${REGIONS_LANGUES[c]?.nombre ?? 'fr-FR'}'`).join(', ')} })`)
    .replace(/^  (\w+): (t\(\{[^\n]*\}\)),$/gm, (ligne, nom: string, valeur: string) => (['images', 'audio', 'videos', 'pdf', 'documents'].includes(nom) ? `  get ${nom}() {\n    return ${valeur};\n  },` : ligne));
}

/**
 * Le script des graphiques du site statique avec des langues : les nombres, les
 * montants et les trois textes de la table suivent la langue courante.
 */
export function graphiqueStatiqueEnLangues(code: string, codes: string[]): string {
  let resultat = geometrieEnLangues(code)
    .replace(
      'devise ? (valeur) => humalis.formaterArgent(valeur, devise) : humalis.formaterNombre;',
      'devise ? (valeur) => humalis.formaterArgent(valeur, devise, humalis.langue()) : (valeur) => humalis.formaterNombre(valeur, humalis.langue());',
    )
    .replace('htmlDuGraphique(config, donnees, formateur(config.devise))', 'htmlDuGraphique({ ...config, langue: humalis.langue() }, donnees, formateur(config.devise))')
    // La bulle du toucher écrit aussi ses nombres et pourcentages dans la langue de la page.
    .replace('activer(figure, config, donnees, formateur(config.devise))', 'activer(figure, { ...config, langue: humalis.langue() }, donnees, formateur(config.devise))');
  for (const fr of ['Voir les données', 'Les données du graphique', 'Aucune donnée à afficher.']) {
    resultat = resultat.split(`>${fr}<`).join(`>' + humalis.${enCode(messageDe(fr), codes, false)} + '<`);
  }
  // Les consignes du clavier et du défilement : un texte, un bouton, un nom accessible.
  const LUES = ['Flèches gauche et droite : lire les valeurs une à une. Le graphique défile ; il montre d’abord les dernières valeurs.', 'Flèches gauche et droite : lire les valeurs une à une.'];
  for (const fr of LUES) resultat = resultat.split(`'${fr}'`).join(`humalis.${enCode(messageDe(fr), codes, false)}`);
  for (const fr of ['« Début', 'Fin »']) resultat = resultat.split(`>${fr}<`).join(`>' + humalis.${enCode(messageDe(fr), codes, false)} + '<`);
  for (const fr of ['Revenir aux premières valeurs', 'Aller aux dernières valeurs']) resultat = resultat.split(`aria-label="${fr}"`).join(`aria-label="' + humalis.${enCode(messageDe(fr), codes, false)} + '"`);
  return resultat;
}
