/**
 * « ton familier » (bloc « site ») : les phrases que Humalis dit à la personne, au « tu ».
 *
 * Une paire par morceau de phrase : tel qu'il est écrit au ton poli, puis au ton familier. L'apostrophe s'écrit
 * droite ici ; dans le code produit, elle garde la forme qu'elle y avait (droite, courbe, échappée). Un morceau
 * s'arrête où commence une valeur (« ${nom} »).
 *
 * Toute phrase nouvelle au « vous » a sa paire ici : tests/ton-familier.test.ts la réclame. Le swahili et le lingala
 * tutoient déjà, l'anglais n'a qu'une forme.
 */
export const TON_FAMILIER: readonly (readonly [poli: string, familier: string])[] = [
  // ─── Réessayer ───
  ['Réessayez dans un instant', 'Réessaie dans un instant'],
  ['réessayez dans un instant', 'réessaie dans un instant'],
  ['Réessayez dans quelques minutes', 'Réessaie dans quelques minutes'],
  ['réessayez dans quelques minutes', 'réessaie dans quelques minutes'],
  ['réessayez dans quelques instants', 'réessaie dans quelques instants'],
  ['réessayez dans un moment', 'réessaie dans un moment'],
  ["réessayez dans l'heure", "réessaie dans l'heure"],
  ['réessayez dans une heure', 'réessaie dans une heure'],
  ['réessayez plus tard', 'réessaie plus tard'],
  ["Réessayez dehors ou près d'une fenêtre", "Réessaie dehors ou près d'une fenêtre"],
  ['Patientez un moment, puis réessayez.', 'Patiente un moment, puis réessaie.'],
  ['Patientez un instant, puis réessayez.', 'Patiente un instant, puis réessaie.'],
  ['Vérifiez le réseau, puis réessayez.', 'Vérifie le réseau, puis réessaie.'],
  ['Vérifiez la connexion, puis réessayez.', 'Vérifie la connexion, puis réessaie.'],
  ['Refaites-la, puis réessayez.', 'Refais-la, puis réessaie.'],
  ['autorisez les fenêtres pour ce site, puis réessayez.', 'autorise les fenêtres pour ce site, puis réessaie.'],
  ["La confirmation n'a pas été acceptée. Réessayez.", "La confirmation n'a pas été acceptée. Réessaie."],
  ["L'enregistrement est trop court. Réessayez.", "L'enregistrement est trop court. Réessaie."],
  ["L'enregistrement a échoué. Réessayez.", "L'enregistrement a échoué. Réessaie."],
  ["L'enregistrement est vide. Réessayez.", "L'enregistrement est vide. Réessaie."],
  ['Le scan a échoué. Réessayez.', 'Le scan a échoué. Réessaie.'],
  // ─── Dictée ───
  ["La dictée s'est arrêtée : réessayez.", "La dictée s'est arrêtée : réessaie."],
  ['Le micro sert déjà : finissez la conversation en cours, puis réessayez.', 'Le micro sert déjà : finis la conversation en cours, puis réessaie.'],
  ['Activez « Reconnaissance vocale en ligne » dans les Paramètres de Windows (Confidentialité et sécurité, Voix), puis réessayez.', 'Active « Reconnaissance vocale en ligne » dans les Paramètres de Windows (Confidentialité et sécurité, Voix), puis réessaie.'],
  ['écrit ce que vous dictez', 'écrit ce que tu dictes'],
  ['écrire ce que vous dictez', 'écrire ce que tu dictes'],
  ["n'a pas pu s'ouvrir. Réessayez.", "n'a pas pu s'ouvrir. Réessaie."],
  ["Vos fichiers n'ont pas pu s'ouvrir. Réessayez.", "Tes fichiers n'ont pas pu s'ouvrir. Réessaie."],
  ['a été modifiée pendant la transcription : réessayez.', 'a été modifiée pendant la transcription : réessaie.'],
  ["a été modifiée pendant le calcul d'optimisation : réessayez.", "a été modifiée pendant le calcul d'optimisation : réessaie."],
  ['a été modifiée pendant le calcul symbolique : réessayez.', 'a été modifiée pendant le calcul symbolique : réessaie.'],
  ["a été modifiée pendant que l'IA répondait : réessayez.", "a été modifiée pendant que l'IA répondait : réessaie."],
  ["n'a pas répondu à temps : réessayez.", "n'a pas répondu à temps : réessaie."],
  ['Rechargez la page.', 'Recharge la page.'],
  ['non retiré : rechargez la page', 'non retiré : recharge la page'],

  // ─── La session et la connexion ───
  ['Votre session a expiré. Connectez-vous de nouveau.', 'Ta session a expiré. Connecte-toi de nouveau.'],
  ['Connectez-vous pour continuer', 'Connecte-toi pour continuer'],
  ['connectez-vous pour continuer', 'connecte-toi pour continuer'],
  ['Connectez-vous pour décider cet accord', 'Connecte-toi pour décider cet accord'],
  ['Connectez-vous pour parler à cet agent', 'Connecte-toi pour parler à cet agent'],
  ['Connectez-vous avec votre e-mail et votre mot de passe.', 'Connecte-toi avec ton e-mail et ton mot de passe.'],
  ['cette connexion a expiré : recommencez', 'cette connexion a expiré : recommence'],
  ['commencez par demander le code QR', 'commence par demander le code QR'],
  ["Google n'a pas confirmé votre compte.", "Google n'a pas confirmé ton compte."],
  ["Apple n'a pas confirmé votre compte.", "Apple n'a pas confirmé ton compte."],
  ["Vous pouvez fermer cet onglet et revenir à l'application.", "Tu peux fermer cet onglet et revenir à l'application."],
  ["Revenez à l'application, puis recommencez.", "Reviens à l'application, puis recommence."],
  ['Apple a masqué votre adresse : reconnectez-vous en partageant votre adresse réelle', 'Apple a masqué ton adresse : reconnecte-toi en partageant ton adresse réelle'],
  ["Ce que vous cherchez n'existe pas.", "Ce que tu cherches n'existe pas."],

  // ─── Le mot de passe et les liens reçus ───
  ['Votre mot de passe', 'Ton mot de passe'],
  ['Confirmez votre mot de passe', 'Confirme ton mot de passe'],
  ['Ouvrez le lien reçu par e-mail pour choisir votre mot de passe.', 'Ouvre le lien reçu par e-mail pour choisir ton mot de passe.'],
  ['Ouvrez le lien reçu par e-mail pour confirmer votre adresse.', 'Ouvre le lien reçu par e-mail pour confirmer ton adresse.'],
  ['Ouvrez le lien reçu par e-mail dans votre navigateur pour confirmer votre adresse.', 'Ouvre le lien reçu par e-mail dans ton navigateur pour confirmer ton adresse.'],
  ["Ce lien n'est plus valable. Demandez-en un nouveau.", "Ce lien n'est plus valable. Demandes-en un nouveau."],
  ["n'est plus valable : inscrivez-vous de nouveau", "n'est plus valable : inscris-toi de nouveau"],

  // ─── Les codes et les clés d'accès ───
  ["Confirmez que c'est bien vous", "Confirme que c'est bien toi"],
  ['Cet appareil ne peut pas vérifier votre identité.', 'Cet appareil ne peut pas vérifier ton identité.'],
  ["Confirmez-la avec votre clé d'accès", "Confirme-la avec ta clé d'accès"],
  ["Vous n'avez pas confirmé : rien n'a été fait.", "Tu n'as pas confirmé : rien n'a été fait."],
  ['ajoutez-en une, puis recommencez.', 'ajoutes-en une, puis recommence.'],
  ['avant de la lire. Recommencez : une autre clé sera créée.', 'avant de la lire. Recommence : une autre clé sera créée.'],
  ['Gardez ces codes en lieu sûr', 'Garde ces codes en lieu sûr'],
  ["chacun remplace une fois votre clé d'accès", "chacun remplace une fois ta clé d'accès"],
  ['Saisissez un de vos codes de secours', 'Saisis un de tes codes de secours'],
  ["Saisissez le code affiché par votre application d'authentification.", "Saisis le code affiché par ton application d'authentification."],
  ["Scannez ce code dans votre application d'authentification, puis saisissez le code qu'elle affiche.", "Scanne ce code dans ton application d'authentification, puis saisis le code qu'elle affiche."],
  ['Placez le code dans le cadre', 'Place le code dans le cadre'],
  ['créez un code PIN dans les paramètres de Windows.', 'crée un code PIN dans les paramètres de Windows.'],

  // ─── Les formulaires et les fichiers ───
  ['Choisissez…', 'Choisis…'],
  ['Choisissez une valeur pour', 'Choisis une valeur pour'],
  ["Choisissez d'abord un fichier.", "Choisis d'abord un fichier."],
  ['Choisissez un fichier.', 'Choisis un fichier.'],
  ['manque : choisissez un fichier', 'manque : choisis un fichier'],
  ['Choisissez les pages du document.', 'Choisis les pages du document.'],
  ['Touchez le graphique pour lire une valeur.', 'Touche le graphique pour lire une valeur.'],
  ["Faites la vérification anti-robots avant d'envoyer le formulaire.", "Fais la vérification anti-robots avant d'envoyer le formulaire."],
  ['Tracez un rectangle sur la photo.', 'Trace un rectangle sur la photo.'],
  ['Tracez un rectangle, ou tirez ses coins.', 'Trace un rectangle, ou tire ses coins.'],
  ['Tracez une zone plus grande.', 'Trace une zone plus grande.'],
  ['Tracez une zone à conserver.', 'Trace une zone à conserver.'],
  ['Copié : vous pouvez le coller où vous voulez.', 'Copié : tu peux le coller où tu veux.'],
  ['Refaites-le si besoin.', 'Refais-le si besoin.'],
  ["Votre envoi n'est pas parti", "Ton envoi n'est pas parti"],
  ['Vérifiez la place libre sur le disque.', 'Vérifie la place libre sur le disque.'],

  // ─── Les réglages de l'appareil ───
  ["autorisez-la dans les réglages de l'appareil", "autorise-la dans les réglages de l'appareil"],
  ["autorisez-le dans les réglages de l'appareil", "autorise-le dans les réglages de l'appareil"],
  ["autorisez-les dans les réglages de l'appareil", "autorise-les dans les réglages de l'appareil"],
  ['autorisez-le dans les réglages', 'autorise-le dans les réglages'],
  ['autorisez-la dans les réglages', 'autorise-la dans les réglages'],
  ['vérifiez les autorisations dans', 'vérifie les autorisations dans'],
  ['autorisez les applications de bureau', 'autorise les applications de bureau'],
  ["Vous pouvez l'autoriser dans les réglages de l'appareil.", "Tu peux l'autoriser dans les réglages de l'appareil."],
  ["Vous pouvez les activer dans les réglages de l'appareil.", "Tu peux les activer dans les réglages de l'appareil."],
  ["Activez Apple Intelligence dans les réglages de l'appareil.", "Active Apple Intelligence dans les réglages de l'appareil."],
  ["L'application transcrit vos enregistrements en texte", "L'application transcrit tes enregistrements en texte"],
  ['utilise le micro quand vous lancez une conversation', 'utilise le micro quand tu lances une conversation'],
  ["L'application vérifie qu'il s'agit bien de vous.", "L'application vérifie qu'il s'agit bien de toi."],
  ['utilise votre position quand vous le demandez.', 'utilise ta position quand tu le demandes.'],
  ['et pour enregistrer à votre demande.', 'et pour enregistrer à ta demande.'],
  ['et pour filmer à votre demande.', 'et pour filmer à ta demande.'],
  ['Enregistrer un audio à votre demande.', 'Enregistrer un audio à ta demande.'],
  ['Enregistrer une vidéo à votre demande.', 'Enregistrer une vidéo à ta demande.'],

  // ─── Les réunions et les discussions ───
  ['Que voulez-vous montrer ?', 'Que veux-tu montrer ?'],
  ['Les autres participants verront ce que vous choisissez', 'Les autres participants verront ce que tu choisis'],
  ["Vous n'êtes plus dans la réunion.", "Tu n'es plus dans la réunion."],
  ['Vous avez été retiré de la réunion.', "On t'a retiré de la réunion."],
  ['Vous avez été exclu de cette réunion.', "On t'a exclu de cette réunion."],
  ["Vous n'avez pas accès à cette réunion.", "Tu n'as pas accès à cette réunion."],
  ["Vous n'avez pas accès à cette discussion.", "Tu n'as pas accès à cette discussion."],
  ['les autres ne vous entendront pas.', "les autres ne t'entendront pas."],
  ['les autres ne vous verront pas.', 'les autres ne te verront pas.'],
  ['Vous ne pouvez pas vous appeler vous-même.', "Tu ne peux pas t'appeler toi-même."],
  ['Écrivez un message.', 'Écris un message.'],
  ['Vous avez envoyé beaucoup de fichiers', 'Tu as envoyé beaucoup de fichiers'],

  // ─── Les droits ───
  ["Vous n'avez pas le droit de", "Tu n'as pas le droit de"],
  ["vous n'avez pas le droit de", "tu n'as pas le droit de"],
  ["Vous n'avez pas le droit d'utiliser cette IA.", "Tu n'as pas le droit d'utiliser cette IA."],
  ["Vous n'avez plus le droit d'exécuter cette action.", "Tu n'as plus le droit d'exécuter cette action."],
  ["vous n'avez pas accès à ces fiches", "tu n'as pas accès à ces fiches"],
  ['vous ne pouvez pas changer votre propre rôle', 'tu ne peux pas changer ton propre rôle'],
  ['vous ne pouvez pas retirer votre propre compte', 'tu ne peux pas retirer ton propre compte'],

  // ─── L'IA et les agents ───
  ['votre question est envoyée au serveur', 'ta question est envoyée au serveur'],
  ['vous avez posé beaucoup de questions', 'tu as posé beaucoup de questions'],
  ['vous avez fait beaucoup de recherches', 'tu as fait beaucoup de recherches'],
  ["Écrivez un message à l'agent.", "Écris un message à l'agent."],
  ["Impossible d'enregistrer votre décision.", "Impossible d'enregistrer ta décision."],
  ['Précisez la demande à confier.', 'Précise la demande à confier.'],
  ["demandez à l'agent de recommencer.", "demande à l'agent de recommencer."],
  ["Demandez-le de nouveau à l'agent.", "Demande-le de nouveau à l'agent."],
  ["Aucun agent n'est autorisé à agir en votre nom.", "Aucun agent n'est autorisé à agir en ton nom."],
  ["Connectez-vous d'abord à l'application dans ce navigateur, puis rechargez cette page.", "Connecte-toi d'abord à l'application dans ce navigateur, puis recharge cette page."],
  ["Connectez-vous d'abord", "Connecte-toi d'abord"],
  ["Un agent demande à agir en votre nom. Ouvrez l'application dans ce navigateur, connectez-vous, puis rechargez cette page.", "Un agent demande à agir en ton nom. Ouvre l'application dans ce navigateur, connecte-toi, puis recharge cette page."],
  ['demande à agir en votre nom sur', 'demande à agir en ton nom sur'],
  ['Les agents qui peuvent agir en votre nom, avec vos droits.', 'Les agents qui peuvent agir en ton nom, avec tes droits.'],
  ['Il pourra, avec vos droits et rien de plus', 'Il pourra, avec tes droits et rien de plus'],
  ['toujours après votre accord', 'toujours après ton accord'],
  ['aucun outil pour votre compte', 'aucun outil pour ton compte'],
  ['Vous pourrez retirer cet accès à tout moment', 'Tu pourras retirer cet accès à tout moment'],
  ['selon vos droits.', 'selon tes droits.'],

  // ─── Les e-mails des comptes ───
  ['Vous avez demandé à choisir un nouveau mot de passe pour', 'Tu as demandé à choisir un nouveau mot de passe pour'],
  ['Ouvrez ce lien :', 'Ouvre ce lien :'],
  ['Si cette demande ne vient pas de vous, ignorez ce message', 'Si cette demande ne vient pas de toi, ignore ce message'],
  ['Vous êtes invité à rejoindre', "On t'invite à rejoindre"],
  ['Ouvrez ce lien pour choisir votre mot de passe', 'Ouvre ce lien pour choisir ton mot de passe'],
  [' ou vous connecter avec Google', ' ou te connecter avec Google'],
  ["Si vous n'attendiez pas cette invitation, ignorez ce message.", "Si tu n'attendais pas cette invitation, ignore ce message."],
  ["avec votre adresse, mais vous avez déjà un compte : rien n'a changé. Pour vous connecter, ouvrez le site", "avec ton adresse, mais tu as déjà un compte : rien n'a changé. Pour te connecter, ouvre le site"],
  ['si vous avez oublié votre mot de passe, choisissez', 'si tu as oublié ton mot de passe, choisis'],
  ["Si ce n'est pas vous, ignorez ce message.", "Si ce n'est pas toi, ignore ce message."],
  ['Votre compte ${nom}', 'Ton compte ${nom}'],
  ['Vous venez de créer un compte chez', 'Tu viens de créer un compte chez'],
  ['Ouvrez ce lien pour confirmer votre adresse', 'Ouvre ce lien pour confirmer ton adresse'],
  ["Si vous n'avez pas créé ce compte, ignorez ce message", "Si tu n'as pas créé ce compte, ignore ce message"],
  ['Confirmez votre adresse : ${nom}', 'Confirme ton adresse : ${nom}'],
  ['Votre adresse est confirmée chez', 'Ton adresse est confirmée chez'],
  ['Ouvrez ce lien pour choisir le vôtre', 'Ouvre ce lien pour choisir le tien'],

  // ─── Espagnol ───
  ['Recargue la página.', 'Recarga la página.'],
  ['Haga la verificación antirrobots', 'Haz la verificación antirrobots'],
  ['su pregunta se envía al servidor', 'tu pregunta se envía al servidor'],
  ['Inténtelo de nuevo', 'Inténtalo de nuevo'],
  ['Espere un momento y vuelva a intentarlo.', 'Espera un momento y vuelve a intentarlo.'],
  ['Lo que busca no existe.', 'Lo que buscas no existe.'],
  ['Inicie sesión para continuar.', 'Inicia sesión para continuar.'],
  ['Su sesión ha caducado. Inicie sesión de nuevo.', 'Tu sesión ha caducado. Inicia sesión de nuevo.'],
  ['Elija…', 'Elige…'],
  ['Elija primero un archivo.', 'Elige primero un archivo.'],
  ['Toque el gráfico para leer un valor.', 'Toca el gráfico para leer un valor.'],
  ['Confirme que es usted', 'Confirma que eres tú'],
  ['Confírmela con su llave de acceso', 'Confírmala con tu llave de acceso'],
  ['añada una y vuelva a empezar.', 'añade una y vuelve a empezar.'],
  ['antes de leerla. Vuelva a empezar', 'antes de leerla. Vuelve a empezar'],
  ['Inicie sesión con su correo y su contraseña.', 'Inicia sesión con tu correo y tu contraseña.'],
  ['Guarde estos códigos en un lugar seguro', 'Guarda estos códigos en un lugar seguro'],
  ['sustituye una vez su llave de acceso', 'sustituye una vez tu llave de acceso'],
  ['Confirme su contraseña', 'Confirma tu contraseña'],
  ['Su contraseña', 'Tu contraseña'],
  ['Puede cerrar esta pestaña y volver a la aplicación.', 'Puedes cerrar esta pestaña y volver a la aplicación.'],
  ['Vuelva a la aplicación y empiece de nuevo.', 'Vuelve a la aplicación y empieza de nuevo.'],
  ['permita las ventanas emergentes para este sitio y vuelva a intentarlo.', 'permite las ventanas emergentes para este sitio y vuelve a intentarlo.'],
  ['regístrese de nuevo.', 'regístrate de nuevo.'],
  ['Escriba uno de sus códigos de respaldo', 'Escribe uno de tus códigos de respaldo'],
  ['Escriba el código que muestra su aplicación de autenticación.', 'Escribe el código que muestra tu aplicación de autenticación.'],
  ['Escanee este código en su aplicación de autenticación y escriba el código que muestre.', 'Escanea este código en tu aplicación de autenticación y escribe el código que muestre.'],
  ['inténtelo de nuevo en un momento.', 'inténtalo de nuevo en un momento.'],
  ['El dictado se ha detenido: inténtelo de nuevo.', 'El dictado se ha detenido: inténtalo de nuevo.'],
  ['Active «Reconocimiento de voz en línea» en la Configuración de Windows (Privacidad y seguridad, Voz) y vuelva a intentarlo.', 'Activa «Reconocimiento de voz en línea» en la Configuración de Windows (Privacidad y seguridad, Voz) y vuelve a intentarlo.'],
  ['termine la conversación en curso y vuelva a intentarlo.', 'termina la conversación en curso y vuelve a intentarlo.'],

  // ─── Portugais ───
  ['tente novamente dentro de momentos.', 'tenta novamente dentro de momentos.'],
  ['O ditado parou: tente novamente.', 'O ditado parou: tenta novamente.'],
  ['Ative «Reconhecimento de voz online» nas Definições do Windows (Privacidade e segurança, Voz) e tente novamente.', 'Ativa «Reconhecimento de voz online» nas Definições do Windows (Privacidade e segurança, Voz) e tenta novamente.'],
  ['termine a conversa em curso e tente novamente.', 'termina a conversa em curso e tenta novamente.'],
  ['Recarregue a página.', 'Recarrega a página.'],
  ['Faça a verificação anti-robôs', 'Faz a verificação anti-robôs'],
  ['a sua pergunta é enviada ao servidor', 'a tua pergunta é enviada ao servidor'],
  ['Tente novamente', 'Tenta novamente'],
  ['Aguarde um momento e tente novamente.', 'Aguarda um momento e tenta novamente.'],
  ['O que procura não existe.', 'O que procuras não existe.'],
  ['Inicie sessão para continuar.', 'Inicia sessão para continuar.'],
  ['A sua sessão expirou. Inicie sessão novamente.', 'A tua sessão expirou. Inicia sessão novamente.'],
  ['Escolha…', 'Escolhe…'],
  ['Escolha primeiro um ficheiro.', 'Escolhe primeiro um ficheiro.'],
  ['Toque no gráfico para ler um valor.', 'Toca no gráfico para ler um valor.'],
  ['Confirme que é você', 'Confirma que és tu'],
  ['Confirme-a com a sua chave de acesso', 'Confirma-a com a tua chave de acesso'],
  ['adicione uma e recomece.', 'adiciona uma e recomeça.'],
  ['antes de a ler. Recomece', 'antes de a ler. Recomeça'],
  ['Entre com o seu e-mail e a sua palavra-passe.', 'Entra com o teu e-mail e a tua palavra-passe.'],
  ['Guarde estes códigos num', 'Guarda estes códigos num'],
  ['substitui uma vez a sua chave de acesso', 'substitui uma vez a tua chave de acesso'],
  ['Confirme a sua palavra-passe', 'Confirma a tua palavra-passe'],
  ['A sua palavra-passe', 'A tua palavra-passe'],
  ['Pode fechar este separador e voltar à aplicação.', 'Podes fechar este separador e voltar à aplicação.'],
  ['Volte à aplicação e recomece.', 'Volta à aplicação e recomeça.'],
  ['permita janelas pop-up para este site e tente novamente.', 'permite janelas pop-up para este site e tenta novamente.'],
  ['já não é válida. Peça uma nova.', 'já não é válida. Pede uma nova.'],
  ['já não é válida: registe-se novamente.', 'já não é válida: regista-te novamente.'],
  ['Introduza um dos seus códigos de recuperação', 'Introduz um dos teus códigos de recuperação'],
  ['Introduza o código mostrado pela sua aplicação de autenticação.', 'Introduz o código mostrado pela tua aplicação de autenticação.'],
  ['Leia este código na sua aplicação de autenticação e introduza o código que ela mostrar.', 'Lê este código na tua aplicação de autenticação e introduz o código que ela mostrar.'],
];

/** Les formes d'une apostrophe dans du code produit : droite, courbe, échappée, ou en HTML. */
const APOSTROPHE = "(?:\\\\?['’]|&#39;|&#x27;|&apos;|\\\\u2019)";
const echapper = (texte: string) => texte.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/'/g, APOSTROPHE);
const FAMILIERS = new Map(TON_FAMILIER);
/** Les plus longs d'abord : « Ouvrez ce lien pour choisir… » avant « Ouvrez ce lien ». Jamais au milieu d'un mot. */
const MOTIF = new RegExp(`(?<![\\p{L}\\p{N}_])(?:${[...FAMILIERS.keys()].sort((a, b) => b.length - a.length).map(echapper).join('|')})`, 'gu');

/** Un texte ou un fichier de code, au ton familier : seules les phrases de la table changent. */
export function auTonFamilier(code: string): string {
  return code.replace(MOTIF, (lu) => {
    const apostrophes = lu.match(new RegExp(APOSTROPHE, 'g')) ?? [];
    const poli = lu.replace(new RegExp(APOSTROPHE, 'g'), "'");
    return FAMILIERS.get(poli)!.replace(/'/g, () => apostrophes[0] ?? '’');
  });
}

/** Chaque phrase polie de la table trouvée dans un texte, remplacée par ce qu'en fait `changer`. */
export const phrasePolie = (texte: string, changer: (lue: string) => string): string => texte.replace(MOTIF, changer);
