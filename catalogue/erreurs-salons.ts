import type { EntreeErreur } from './erreurs';

// Le multijoueur des jeux (étape 6D) : les salons du serveur et ce que les pages en disent.

const lignes = (...l: string[]) => l.join('\n');
const SALON = '    salon "arene" jusqu\'a 4 joueurs';
const serveur = (...autres: string[]) => lignes('serveur "jeu" :', SALON, ...autres);
const page = (...actions: string[]) => lignes(
  'page "jeu" :',
  '    variable moi = fiche avec x 0 et y 0',
  '    titre "Arène"',
  '    bouton "Entrer"',
  '    quand l\'utilisateur clique sur "Entrer" :',
  ...actions.map((a) => '        ' + a),
);
const REJOINDRE = 'rejoindre le salon "arene"';
const PARTAGER = 'partager moi avec le salon';
const base = (...actions: string[]) => lignes(serveur(), '', page(REJOINDRE, PARTAGER, ...actions));
/** Un programme dont le serveur reçoit d'autres lignes. */
const avecServeur = (lignesServeur: string[], ...actions: string[]) => lignes(serveur(...lignesServeur), '', page(REJOINDRE, PARTAGER, ...actions));
/** Une page qui envoie « signe » et l'écoute : les blocs du serveur peuvent l'attendre. */
const avecSigne = (lignesServeur: string[], ecoute = '    quand un evenement "signe" arrive :') => lignes(
  serveur(...lignesServeur), '',
  page(REJOINDRE, PARTAGER, 'envoyer evenement "signe" au salon'),
  ecoute,
  '        changer moi.x par 1',
);
const salonEcrit = (ligne: string, ...autres: string[]) => lignes('serveur "jeu" :', ligne, ...autres, '', page(REJOINDRE, PARTAGER));

export const ENTREES_ERREURS_SALONS: readonly EntreeErreur[] = [
  // ─── La grammaire ─────────────────────────────────────────────────────
  {
    id: 'salon-mot-manquant', groupe: 'grammaire', titre: 'Un mot manque dans une phrase de salon',
    explication: 'Chaque phrase de salon a ses mots : « rejoindre le salon "…" avec code … », « envois par seconde », « … arrive dans "…" ».',
    correction: 'Ajoute le mot que le message cite, à sa place.',
    fautif: base('rejoindre le salon "arene" avec 12'),
    corrige: base('rejoindre le salon "arene" avec code "AB12CD"'),
    motif: 'il manque « code » : rejoindre le salon', gravite: 'erreur', sites: 1, atteignable: true,
  },
  {
    id: 'salon-evenement-au-salon', groupe: 'grammaire', titre: 'Un événement envoyé ailleurs qu’au salon',
    explication: 'Un événement part toujours vers le salon où l’on est : « envoyer evenement "x" au salon ».',
    correction: 'Termine la phrase par « au salon ».',
    fautif: base('envoyer evenement "signe" a tous'),
    corrige: base('envoyer evenement "signe" au salon'),
    motif: 'un événement part « au salon »', gravite: 'erreur', sites: 1, atteignable: true,
  },
  {
    id: 'salon-creer-dans', groupe: 'grammaire', titre: 'Un salon créé sans variable pour son code',
    explication: 'Créer un salon privé donne son code, à transmettre aux amis : il va dans une variable.',
    correction: 'Écris « creer un salon "arene" dans code_salon ».',
    fautif: lignes(serveur(), '', page('creer un salon "arene" code_salon')),
    corrige: lignes(serveur(), '', page('creer un salon "arene" dans code_salon').replace('    titre "Arène"', '    variable code_salon = ""\n    titre "Arène"\n    texte "{code_salon}"')),
    motif: '« dans » et la variable qui reçoit le code du salon', gravite: 'erreur', sites: 1, atteignable: true,
  },
  {
    id: 'salon-partager-avec', groupe: 'grammaire', titre: 'Un partage sans « avec le salon »',
    explication: 'Ce qu’on partage part vers le salon : la phrase le dit.',
    correction: 'Écris « partager moi avec le salon ».',
    fautif: lignes(serveur(), '', page(REJOINDRE, 'partager moi tout de suite avec le salon')),
    corrige: base(),
    motif: 'on partage une fiche « avec le salon »', gravite: 'erreur', sites: 1, atteignable: true,
  },
  {
    id: 'salon-arrive-dans-page', groupe: 'grammaire', titre: 'Un événement de page qui nomme un salon',
    explication: 'Dans une page, l’événement vient du salon où l’on est ; « … arrive dans "salon" » est la phrase du serveur.',
    correction: 'Écris « quand un evenement "signe" arrive : » dans la page.',
    fautif: avecSigne([], '    quand un evenement "signe" arrive dans "arene" :'),
    corrige: avecSigne([]),
    motif: 's\'écrit dans le bloc serveur ; dans une page', gravite: 'erreur', sites: 1, atteignable: true,
  },
  {
    id: 'salon-sans-nombre', groupe: 'grammaire', titre: 'Un salon sans nombre de joueurs',
    explication: 'Un salon dit combien de joueurs il reçoit, de 2 à 16.',
    correction: 'Écris « salon "arene" jusqu\'a 4 joueurs ».',
    fautif: salonEcrit('    salon "arene"'),
    corrige: base(),
    motif: 'il manque le nombre de joueurs', gravite: 'erreur', sites: 1, atteignable: true,
  },
  {
    id: 'salon-envois', groupe: 'grammaire', titre: 'Une cadence sans « envois par seconde »',
    explication: 'Le second nombre d’un salon est sa cadence : combien de fois par seconde les positions sont relayées.',
    correction: 'Écris « a 20 envois par seconde », ou retire la cadence (20 par défaut).',
    fautif: salonEcrit('    salon "arene" jusqu\'a 4 joueurs a 20 fois'),
    corrige: salonEcrit('    salon "arene" jusqu\'a 4 joueurs a 20 envois par seconde'),
    motif: 'après le nombre, « envois par seconde »', gravite: 'erreur', sites: 1, atteignable: true,
  },
  {
    id: 'salon-pour-qui', groupe: 'grammaire', titre: 'Un « pour » sans personne',
    explication: 'Après « pour », on dit qui peut entrer : tous, connecte, ou des rôles du serveur.',
    correction: 'Écris « pour connecte » ou « pour joueur ».',
    fautif: salonEcrit('    salon "arene" jusqu\'a 4 joueurs pour "amis"'),
    corrige: salonEcrit('    salon "arene" jusqu\'a 4 joueurs pour tous'),
    motif: 'après « pour », qui peut entrer', gravite: 'erreur', sites: 1, atteignable: true,
  },
  {
    id: 'salon-ligne-fin', groupe: 'grammaire', titre: 'Quelque chose après la ligne du salon',
    explication: 'La ligne d’un salon dit son nom, ses joueurs, sa cadence et qui entre ; rien d’autre.',
    correction: 'Retire ce qui suit, ou écris-le sur sa propre ligne.',
    fautif: salonEcrit('    salon "arene" jusqu\'a 4 joueurs vite'),
    corrige: base(),
    motif: 'la ligne du salon s\'arrête là', gravite: 'erreur', sites: 1, atteignable: true,
  },
  {
    id: 'salon-arrive-dans-serveur', groupe: 'grammaire', titre: 'Un événement du serveur sans salon',
    explication: 'Sur le serveur, un événement est attendu dans un salon nommé : il peut y en avoir plusieurs.',
    correction: 'Écris « quand un evenement "signe" arrive dans "arene" : ».',
    fautif: avecSigne(['    quand un evenement "signe" arrive :', '        envoyer evenement "signe" au salon']),
    corrige: avecSigne(['    quand un evenement "signe" arrive dans "arene" :', '        envoyer evenement "signe" au salon']),
    motif: 'sur le serveur, un événement arrive « dans » un salon', gravite: 'erreur', sites: 1, atteignable: true,
  },

  // ─── Le sens : le serveur ─────────────────────────────────────────────
  {
    id: 'salon-nom-evenement', groupe: 'sens', titre: 'Un nom d’événement mal formé',
    explication: 'Le nom d’un événement voyage sur le réseau : minuscules, chiffres et tirets.',
    correction: 'Écris par exemple « tour-termine » ou « signe ».',
    fautif: base('envoyer evenement "Signe !" au salon'),
    corrige: base('envoyer evenement "signe" au salon'),
    motif: 'son nom s\'écrit en minuscules, chiffres et tirets', gravite: 'erreur', sites: 2, atteignable: true,
  },
  {
    id: 'salon-nom', groupe: 'sens', titre: 'Un nom de salon mal formé',
    explication: 'Le nom du salon forme son adresse sur le serveur (/humalis/salons/<nom>).',
    correction: 'Écris-le en minuscules, chiffres et tirets : « arene », « circuit-2 ».',
    fautif: lignes('serveur "jeu" :', '    salon "Arène 1" jusqu\'a 4 joueurs', '', page('rejoindre le salon "Arène 1"')),
    corrige: base(),
    motif: 'son nom forme l\'adresse /humalis/salons/', gravite: 'erreur', sites: 1, atteignable: true,
  },
  {
    id: 'salon-double', groupe: 'sens', titre: 'Un salon déclaré deux fois',
    explication: 'Chaque salon d’un serveur a son nom à lui.',
    correction: 'Retire la seconde ligne, ou donne-lui un autre nom.',
    fautif: salonEcrit(SALON, '    salon "arene" jusqu\'a 2 joueurs'),
    corrige: salonEcrit(SALON, '    salon "duel" jusqu\'a 2 joueurs'),
    motif: 'existe déjà dans ce serveur', gravite: 'erreur', sites: 1, atteignable: true,
  },
  {
    id: 'salon-moins-de-2', groupe: 'sens', titre: 'Un salon pour un seul joueur',
    explication: 'Un salon réunit au moins deux joueurs.',
    correction: 'Écris « jusqu\'a 2 joueurs » ou plus.',
    fautif: salonEcrit('    salon "arene" jusqu\'a 1 joueur'),
    corrige: salonEcrit('    salon "arene" jusqu\'a 2 joueurs'),
    motif: 'un salon reçoit au moins 2 joueurs', gravite: 'erreur', sites: 1, atteignable: true,
  },
  {
    id: 'salon-plus-de-16', groupe: 'sens', titre: 'Un salon trop grand',
    explication: 'Le relais d’un salon passe par une connexion par joueur : au-delà de 16, il ne suit plus à 20 envois par seconde.',
    correction: 'Écris « jusqu\'a 16 joueurs » au plus, ou plusieurs salons.',
    fautif: salonEcrit('    salon "arene" jusqu\'a 40 joueurs'),
    corrige: salonEcrit('    salon "arene" jusqu\'a 16 joueurs'),
    motif: 'joueurs au plus', gravite: 'erreur', sites: 1, atteignable: true,
  },
  {
    id: 'salon-cadence', groupe: 'sens', titre: 'Une cadence hors des bornes',
    explication: 'Un salon relaie de 10 à 30 envois par seconde : moins saccade, plus encombre le réseau.',
    correction: 'Choisis une cadence de 10 à 30, ou retire-la (20 par défaut).',
    fautif: salonEcrit('    salon "arene" jusqu\'a 4 joueurs a 60 envois par seconde'),
    corrige: salonEcrit('    salon "arene" jusqu\'a 4 joueurs a 30 envois par seconde'),
    motif: 'un salon relaie de 10 à 30 envois par seconde', gravite: 'erreur', sites: 1, atteignable: true,
  },
  {
    id: 'salon-pour-role', groupe: 'sens', titre: 'Un salon ouvert à un rôle inconnu',
    explication: 'Les rôles d’un salon sont ceux du serveur (« roles joueur, arbitre »), ou tous, ou connecte.',
    correction: 'Déclare le rôle dans le serveur, ou écris « pour connecte ».',
    fautif: salonEcrit('    salon "arene" jusqu\'a 4 joueurs pour pirate'),
    corrige: salonEcrit('    salon "arene" jusqu\'a 4 joueurs pour connecte'),
    motif: '« pour pirate » : on écrit tous, connecte, ou un rôle du serveur', gravite: 'erreur', sites: 1, atteignable: true,
  },
  {
    id: 'salon-tous-seul', groupe: 'sens', titre: '« tous » ou « connecte » avec d’autres',
    explication: '« tous » et « connecte » couvrent déjà tout le monde, ou toute personne connectée.',
    correction: 'Écris « pour connecte » seul, ou seulement des rôles.',
    fautif: lignes('serveur "jeu" :', '    roles joueur', '    salon "arene" jusqu\'a 4 joueurs pour connecte et joueur', '', page(REJOINDRE, PARTAGER)),
    corrige: lignes('serveur "jeu" :', '    roles joueur', '    salon "arene" jusqu\'a 4 joueurs pour joueur', '', page(REJOINDRE, PARTAGER)),
    motif: 's\'écrivent seuls', gravite: 'erreur', sites: 1, atteignable: true,
  },
  {
    id: 'salon-bloc-inconnu', groupe: 'sens', titre: 'Un bloc pour un salon qui n’existe pas',
    explication: 'Les blocs « quand un joueur rejoint "…" », « a chaque pas de "…" » se rattachent à un salon du serveur par son nom.',
    correction: 'Écris le nom d’un salon déclaré, ou déclare-le.',
    fautif: avecServeur(['    quand un joueur rejoint "piste" :', '        envoyer evenement "bienvenue" au salon']),
    corrige: lignes(serveur('    quand un joueur rejoint "arene" :', '        envoyer evenement "bienvenue" au salon'), '', page(REJOINDRE, PARTAGER), '    quand un evenement "bienvenue" arrive :', '        changer moi.x par 1'),
    motif: 'il n\'y a aucun salon « piste » dans ce serveur', gravite: 'erreur', sites: 1, atteignable: true,
  },
  {
    id: 'salon-bloc-double', groupe: 'sens', titre: 'Un bloc de salon écrit deux fois',
    explication: 'Chaque salon a un seul bloc de chaque sorte : un « quand un joueur rejoint », un « a chaque pas »…',
    correction: 'Réunis les deux blocs en un seul.',
    fautif: avecServeur(['    a chaque pas de "arene" :', '        calcul n = nombre de joueurs du salon', '    a chaque pas de "arene" :', '        calcul m = nombre de joueurs du salon']),
    corrige: avecServeur(['    a chaque pas de "arene" :', '        calcul n = nombre de joueurs du salon']),
    motif: 'est déjà écrit dans ce serveur', gravite: 'erreur', sites: 1, atteignable: true,
  },
  {
    id: 'salon-evenement-jamais-envoye', groupe: 'sens', titre: 'Un événement attendu que personne n’envoie',
    explication: 'Une page attend un événement qu’aucune page ni le serveur n’envoie : son gestionnaire ne servirait jamais.',
    correction: 'Envoie-le quelque part (envoyer evenement "…" au salon), ou corrige son nom.',
    fautif: lignes(base(), '    quand un evenement "jamais" arrive :', '        changer moi.x par 1'),
    corrige: avecSigne([]),
    motif: 'n\'est jamais envoyé : ni par une page', gravite: 'erreur', sites: 1, atteignable: true,
  },
  {
    id: 'salon-evenement-serveur-jamais-envoye', groupe: 'sens', titre: 'Un événement que le serveur attend en vain',
    explication: 'Le serveur valide un événement qu’aucune page n’envoie : il ne le recevra jamais.',
    correction: 'Fais-le envoyer par une page, ou corrige son nom.',
    fautif: avecSigne(['    quand un evenement "tour" arrive dans "arene" :', '        envoyer evenement "signe" au salon']),
    corrige: avecSigne(['    quand un evenement "signe" arrive dans "arene" :', '        envoyer evenement "signe" au salon']),
    motif: 'n\'est jamais envoyé par une page', gravite: 'erreur', sites: 1, atteignable: true,
  },
  {
    id: 'salon-inconnu', groupe: 'sens', titre: 'Une page qui nomme un salon inconnu',
    explication: 'Les pages entrent dans les salons déclarés par un serveur du même fichier.',
    correction: 'Écris le nom d’un salon du serveur, ou déclare-le : salon "…" jusqu\'a 8 joueurs.',
    fautif: lignes(serveur(), '', page('rejoindre le salon "piste"', PARTAGER)),
    corrige: base(),
    motif: 'n\'existe dans aucun serveur de ce fichier', gravite: 'erreur', sites: 2, atteignable: true,
  },

  // ─── Le sens : la page ────────────────────────────────────────────────
  {
    id: 'salon-evenement-dans-un-bloc', groupe: 'sens', titre: 'Un événement de salon dans un bloc',
    explication: 'Une page écoute le salon tant qu’elle est ouverte : l’événement s’écrit à son premier niveau.',
    correction: 'Sors « quand un evenement … arrive » du bloc ou de la boucle.',
    fautif: lignes(serveur(), '', page(REJOINDRE, PARTAGER, 'envoyer evenement "signe" au salon'), '    section "Zone" :', '        texte "Zone"', '        quand un evenement "signe" arrive :', '            changer moi.x par 1'),
    corrige: avecSigne([]),
    motif: 's’écrit directement dans la page, hors de tout bloc', gravite: 'erreur', sites: 1, atteignable: true,
  },
  {
    id: 'salon-dans-une-fonction', groupe: 'sens', titre: 'Une phrase de salon dans une fonction',
    explication: 'Une fonction calcule une valeur ; entrer dans un salon ou lui envoyer quelque chose est une action.',
    correction: 'Écris la phrase dans un événement ou dans « a chaque image ».',
    fautif: lignes(serveur(), '', 'fonction partir avec n (nombre) rend nombre :', '    quitter le salon', '    rendre n', '', page(REJOINDRE, PARTAGER, 'changer moi.x par partir(1)')),
    corrige: base('quitter le salon'),
    motif: 'une fonction calcule une valeur : « quitter le salon »', gravite: 'erreur', sites: 1, atteignable: true,
  },
  {
    id: 'salon-hors-evenement', groupe: 'sens', titre: 'Une phrase de salon hors d’un événement',
    explication: 'Entrer dans un salon, le quitter ou lui envoyer quelque chose se fait quand quelque chose arrive.',
    correction: 'Mets la phrase sous un « quand l\'utilisateur clique sur … : » ou dans « a chaque image ».',
    fautif: lignes(serveur(), '', 'page "jeu" :', '    titre "Arène"', '    rejoindre le salon "arene"'),
    corrige: base(),
    motif: '« rejoindre le salon » ne s\'utilise que dans un événement', gravite: 'erreur', sites: 1, atteignable: true,
  },
  {
    id: 'salon-code-texte', groupe: 'sens', titre: 'Un code de salon qui n’est pas un texte',
    explication: 'Le code d’un salon privé est un texte de six caractères.',
    correction: 'Donne un texte : « avec code "AB12CD" » ou une variable texte.',
    fautif: base('rejoindre le salon "arene" avec code 12'),
    corrige: base('rejoindre le salon "arene" avec code "AB12CD"'),
    motif: 'attend le code en texte', gravite: 'erreur', sites: 1, atteignable: true,
  },
  {
    id: 'salon-destination-texte', groupe: 'sens', titre: 'Le code d’un salon rangé dans un nombre',
    explication: 'Le code du salon créé est un texte : la variable qui le reçoit doit en contenir un.',
    correction: 'Range-le dans une variable texte : variable code_salon = "".',
    fautif: lignes(serveur(), '', page('creer un salon "arene" dans compteur').replace('    titre "Arène"', '    variable compteur = 0\n    titre "Arène"\n    texte "{compteur}"')),
    corrige: lignes(serveur(), '', page('creer un salon "arene" dans code_salon').replace('    titre "Arène"', '    variable code_salon = ""\n    titre "Arène"\n    texte "{code_salon}"')),
    motif: 'range le code du salon, un texte', gravite: 'erreur', sites: 1, atteignable: true,
  },
  {
    id: 'salon-fiche', groupe: 'sens', titre: 'On partage ou envoie autre chose qu’une fiche',
    explication: 'Ce qu’on partage avec le salon, ou qu’on joint à un événement, est une fiche : ses champs sont lus par les autres.',
    correction: 'Partage une fiche : fiche avec x 10 et y 20.',
    fautif: lignes(serveur(), '', page(REJOINDRE, 'partager 3 avec le salon')),
    corrige: base(),
    motif: 'attend une fiche (fiche avec x 10 et y 20)', gravite: 'erreur', sites: 1, atteignable: true,
  },

  // ─── Le sens : ce que le serveur lit ──────────────────────────────────
  {
    id: 'salon-connecte-serveur', groupe: 'sens', titre: '« le salon est connecte » sur le serveur',
    explication: 'Le serveur sert le salon : il n’a pas à savoir s’il y est connecté. C’est une question de page.',
    correction: 'Lis « le salon est connecte » dans une page ; sur le serveur, lis « joueurs du salon ».',
    fautif: avecServeur(['    a chaque pas de "arene" :', '        si le salon est connecte :', '            envoyer evenement "pas" au salon']),
    corrige: avecServeur(['    a chaque pas de "arene" :', '        calcul n = nombre de joueurs du salon']),
    motif: '« le salon est connecte » se lit dans une page', gravite: 'erreur', sites: 1, atteignable: true,
  },
  {
    id: 'salon-joueurs-hors-bloc', groupe: 'sens', titre: '« joueurs du salon » hors d’un bloc de salon',
    explication: 'Sur le serveur, la liste des joueurs est celle du salon dont le bloc se joue.',
    correction: 'Lis-la dans « quand un joueur rejoint », « a chaque pas de »…',
    fautif: avecServeur(['    tous les jours a 7 h :', '        calcul n = nombre de joueurs du salon']),
    corrige: avecServeur(['    a chaque pas de "arene" :', '        calcul n = nombre de joueurs du salon']),
    motif: '« joueurs du salon » s\'écrit dans un bloc d\'un salon', gravite: 'erreur', sites: 1, atteignable: true,
  },
  {
    id: 'salon-envoi-hors-bloc', groupe: 'sens', titre: 'Un événement envoyé par le serveur hors d’un salon',
    explication: 'Le serveur envoie un événement aux joueurs du salon dont le bloc se joue.',
    correction: 'Écris l’envoi dans un bloc du salon : « quand un joueur rejoint "arene" : ».',
    fautif: lignes(serveur('    tous les jours a 7 h :', '        envoyer evenement "matin" au salon'), '', page(REJOINDRE, PARTAGER)),
    corrige: lignes(serveur('    quand un joueur rejoint "arene" :', '        envoyer evenement "matin" au salon'), '', page(REJOINDRE, PARTAGER), '    quand un evenement "matin" arrive :', '        changer moi.x par 1'),
    motif: '« envoyer evenement … au salon » s\'écrit dans un bloc d\'un salon', gravite: 'erreur', sites: 1, atteignable: true,
  },
];
