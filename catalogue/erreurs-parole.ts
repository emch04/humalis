/**
 * Les messages de la parole (Zone 4, étape IA7, P8 et P9) :
 * - « transcrire note dans texte_dit »
 * - « lire a voix haute texte_dit »
 * Codes : HUM-3300 à HUM-3309 ; hors d’un événement, le code commun HUM-0077. Les quatre derniers viennent de la commande (humalis.modeles.json, cible web).
 */
import type { EntreeErreur, GroupeErreur } from './erreurs';

const e = (id: string, groupe: GroupeErreur, titre: string, explication: string, correction: string, fautif: string, corrige: string, motif: string, sites = 1): EntreeErreur => ({
  id, groupe, titre, explication, correction, fautif, corrige, motif, gravite: 'erreur', sites, atteignable: true,
});

const PAGE = (action: string) => [
  'page "dictee" :',
  '    titre "Dictée"',
  '    variable note = rien',
  '    variable texte_dit = ""',
  '    texte texte_dit',
  '    bouton "Dicter"',
  '    quand l\'utilisateur clique sur "Dicter" :',
  '        enregistrer audio dans note',
  `        ${action}`,
].join('\n') + '\n';

const SERVEUR = (action: string) => [
  'serveur "carnet" :',
  '    donnee note :',
  '        texte : texte',
  '    route "notes" :',
  '        connecte peut lire note',
  '    tous les jours a 7 h :',
  `        ${action}`,
].join('\n') + '\n';

/** Un serveur qui transcrit le fichier d'une fiche, dans une action. */
const CARNET = (champ: string, action: string) => [
  'serveur "carnet" :',
  '    donnee memo par compte :',
  `        ${champ}`,
  '        texte : texte au depart ""',
  '    route "memos" :',
  '        connecte peut lire memo',
  '        connecte peut creer memo',
  '        connecte peut modifier memo',
  '        connecte peut supprimer memo',
  '        connecte peut faire "transcrire" sur memo :',
  `            ${action}`,
  '            changer memo.texte par dit',
].join('\n') + '\n';
const AUDIO = 'audio : fichier accepte audio avec maximum 25 Mo';


const commande = (id: string, titre: string, explication: string, correction: string, exemple: string, motif: string): EntreeErreur => ({
  id,
  groupe: 'sens',
  titre,
  explication,
  correction,
  fautif: PAGE('transcrire note dans texte_dit'),
  corrige: PAGE('transcrire note dans texte_dit'),
  motif,
  gravite: 'erreur',
  sites: 0,
  atteignable: false,
  exemple,
});

export const ENTREES_ERREURS_PAROLE: EntreeErreur[] = [
  e(
    'parole-transcrire-forme',
    'grammaire',
    '« transcrire » mal écrit',
    '« transcrire » prend le son (une variable remplie par « enregistrer audio dans … » ou par un choix de fichier), puis « dans » et la variable qui reçoit le texte reconnu.',
    'Écris : transcrire note dans texte_dit.',
    PAGE('transcrire note'),
    PAGE('transcrire note dans texte_dit'),
    'on écrit : transcrire note dans texte_dit',
    3,
  ),
  e(
    'parole-lire-forme',
    'grammaire',
    '« lire a voix haute » sans texte',
    '« lire a voix haute » lit un texte avec les voix de l’appareil : le texte (ou la variable qui le contient) vient juste après « haute ».',
    'Écris : lire a voix haute texte_dit.',
    PAGE('lire a voix haute'),
    PAGE('lire a voix haute texte_dit'),
    'on écrit : lire a voix haute texte_dit',
    2,
  ),
  e(
    'parole-hors-evenement',
    'sens',
    'La parole hors d’un événement',
    '« transcrire » et « lire a voix haute » agissent quand la personne fait quelque chose : ils se placent dans un événement, pas directement dans la page.',
    'Place la phrase dans « quand l’utilisateur clique sur … : ».',
    'page "dictee" :\n    titre "Dictée"\n    variable texte_dit = "Bonjour"\n    lire a voix haute texte_dit\n',
    PAGE('lire a voix haute texte_dit'),
    "« lire a voix haute » ne s'utilise que dans un événement",
    2,
  ),
  e(
    'parole-transcrire-pas-fichier',
    'sens',
    'Transcrire autre chose qu’un son',
    '« transcrire » reconnaît la parole d’un son : la valeur doit être un fichier, rempli par « enregistrer audio dans note » ou par un choix de fichier.',
    'Enregistre d’abord le son (enregistrer audio dans note), puis transcris cette variable.',
    PAGE('transcrire texte_dit dans texte_dit'),
    PAGE('transcrire note dans texte_dit'),
    'ne contient pas un fichier : transcrire attend le son',
  ),
  e(
    'parole-dans-serveur',
    'sens',
    '« lire a voix haute » écrit dans le serveur',
    'La lecture à voix haute se fait sur l’appareil de la personne, avec ses voix : le serveur n’a pas de haut-parleur.',
    'Place la phrase dans une page, dans un événement (quand l’utilisateur clique sur … :).',
    SERVEUR('lire a voix haute "Bonjour"'),
    PAGE('lire a voix haute texte_dit'),
    'se fait sur l’appareil de la personne, dans une page',
  ),
  e(
    'parole-serveur-pas-fichier',
    'sens',
    'Transcrire, sur le serveur, autre chose que le fichier d’une fiche',
    'Sur le serveur, « transcrire » envoie au service de transcription le fichier rangé dans une fiche : un champ « fichier » qui accepte des sons, comme memo.audio.',
    'Transcris le champ fichier de la fiche : transcrire memo.audio dans dit.',
    CARNET(AUDIO, 'transcrire memo.texte dans dit'),
    CARNET(AUDIO, 'transcrire memo.audio dans dit'),
    'n’est pas le fichier d’une fiche : sur le serveur, « transcrire » prend un champ « fichier »',
  ),
  e(
    'parole-serveur-pas-son',
    'sens',
    'Transcrire un champ fichier qui n’accepte aucun son',
    'Le service de transcription reçoit un son : le champ « fichier » transcrit doit accepter des sons (la famille audio, ou des extensions comme .wav, .mp3, .m4a, .webm).',
    'Écris « accepte audio » dans le champ fichier.',
    CARNET('audio : fichier accepte ".pdf" avec maximum 25 Mo', 'transcrire memo.audio dans dit'),
    CARNET(AUDIO, 'transcrire memo.audio dans dit'),
    'n’accepte aucun son : pour le transcrire',
  ),
  commande(
    'parole-modele-pour-inconnu',
    'Un « pour » inconnu dans humalis.modeles.json',
    'Le champ « pour » d’un modèle dit à quoi il sert ; seul "transcrire" existe (le modèle whisper.cpp de « transcrire »).',
    'Écris "pour": "transcrire", ou retire le champ pour un modèle de « ia … sur l’appareil ».',
    'humalis.modeles.json : « modeles/m.bin » a un « pour » inconnu : seul "transcrire" est permis.',
    'a un « pour » inconnu',
  ),
  commande(
    'parole-modele-format',
    'Un modèle de transcription qui n’est pas au format ggml',
    '« transcrire » emploie whisper.cpp, qui lit des modèles ggml (fichiers .bin, comme ggml-base-q5_1.bin).',
    'Déclare un modèle whisper.cpp .bin (par exemple ggml-base-q5_1.bin) avec "pour": "transcrire".',
    'humalis.modeles.json : « modeles/m.gguf » doit être un modèle whisper.cpp au format ggml (.bin) pour transcrire.',
    'au format ggml (.bin) pour transcrire',
  ),
  commande(
    'parole-modele-double',
    'Deux modèles de transcription',
    'Une application transcrit avec un seul modèle : avec deux, on ne saurait lequel télécharger.',
    'Garde un seul modèle avec "pour": "transcrire".',
    'humalis.modeles.json : un seul modèle peut transcrire ; « modeles/a.bin » et « modeles/b.bin » le déclarent tous les deux.',
    'un seul modèle peut transcrire',
  ),
  commande(
    'parole-web-sans-modele',
    'Transcrire sur le web sans modèle',
    'Sur le web et le bureau, la reconnaissance du navigateur envoie la voix à un service (son mode local n’écoute que le micro en direct, pas un fichier) : Humalis transcrit avec whisper.cpp, qui demande un modèle.',
    'Déclare un modèle whisper.cpp dans humalis.modeles.json, à côté du programme : { "modeles/ggml-base-q5_1.bin": { "adresse": "https://…", "sha256": "…", "pour": "transcrire" } }.',
    '« transcrire » sur le web et le bureau demande un modèle whisper.cpp déclaré dans humalis.modeles.json avec "pour": "transcrire" : la reconnaissance du navigateur enverrait la voix à un service.',
    'demande un modèle whisper.cpp déclaré dans humalis.modeles.json',
  ),
];
