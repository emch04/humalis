/**
 * Les messages des agents de l'appareil (Zone 4, étape IA6, P14) : « agent "coach" avec ia "locale" : » en haut du
 * fichier, dont les outils sont des fonctions du programme.
 * Codes : HUM-3200 à HUM-3213 (src/analyse/agents-appareil.ts, et le refus dans un agent du serveur) ; des consignes
 * vides gardent le code des agents du serveur (HUM-2805), même message.
 */
import type { EntreeErreur, GroupeErreur } from './erreurs';

const e = (
  id: string,
  groupe: GroupeErreur,
  titre: string,
  explication: string,
  correction: string,
  fautif: string,
  corrige: string,
  motif: string,
  sites = 1,
): EntreeErreur => ({
  id, groupe, titre, explication, correction, fautif, corrige, motif, gravite: 'erreur', sites, atteignable: true,
});

const HAUT = (ia = `ia "locale" sur l'appareil`) => `${ia}

variable notes = [] avec partagee

fonction noter avec texte_note (texte) :
    ajouter texte_note a notes
`;

const PAGE = `
page "carnet" :
    titre "Carnet"
    variable reponse = ""
    champ "message"
    bouton "Envoyer"
    texte reponse
    quand l'utilisateur clique sur "Envoyer" :
        parler a agent "secretaire" champ "message" dans reponse
`;

const agent = (lignes: string[], entete = 'agent "secretaire" avec ia "locale" :') => [entete, ...lignes.map((l) => `    ${l}`)].join('\n');
const programme = (lignes: string[], entete?: string, ia?: string) => `${HAUT(ia)}\n${agent(lignes, entete)}\n${PAGE}`;

const OK = programme(['consignes "Tu ranges les notes."', 'peut utiliser noter']);

export const ENTREES_ERREURS_AGENTS_APPAREIL: EntreeErreur[] = [
  e('agent-appareil-sans-ia', 'sens', 'Un agent en haut du fichier sans IA',
    'Un agent écrit en haut du fichier tourne sur l’appareil : il réfléchit avec une IA de l’appareil, qu’il faut nommer.',
    'Écris agent "secretaire" avec ia "locale" :, l’IA étant déclarée par ia "locale" sur l\'appareil.',
    programme(['consignes "Tu ranges les notes."', 'peut utiliser noter'], 'agent "secretaire" :'),
    OK,
    'un agent écrit en haut du fichier tourne sur l’appareil'),
  e('agent-appareil-ia-inconnue', 'sens', 'Un agent de l’appareil avec une IA qui n’est pas sur l’appareil',
    'L’IA d’un agent écrit en haut du fichier est une IA déclarée sur l’appareil (ia "locale" sur l\'appareil). Un agent qui utilise une IA du serveur s’écrit dans le bloc serveur.',
    'Déclare l’IA sur l’appareil, ou corrige son nom.',
    programme(['consignes "Tu ranges les notes."', 'peut utiliser noter'], 'agent "secretaire" avec ia "loacle" :'),
    OK,
    'qui n’est pas déclarée sur l’appareil'),
  e('agent-appareil-ia-onnx', 'sens', 'Un agent de l’appareil avec un modèle ONNX',
    'À chaque tour, l’agent rend une décision guidée par un schéma (un outil et ses arguments, ou sa réponse). Un modèle ONNX ne sait pas le faire.',
    'Utilise le modèle du système (ia "locale" sur l\'appareil) ou un modèle .gguf.',
    programme(['consignes "Tu ranges les notes."', 'peut utiliser noter'], undefined, `ia "locale" sur l'appareil avec le modele "modeles/m.onnx"`),
    OK,
    'un modèle ONNX ne sait pas rendre une décision guidée'),
  e('agent-appareil-sans-consignes', 'sens', 'Un agent de l’appareil sans consignes',
    'Les consignes disent à l’agent son rôle ; sans elles, il ne sait pas ce qu’on attend de lui.',
    'Ajoute une ligne consignes "…" dans son bloc.',
    programme(['peut utiliser noter']),
    OK,
    'doit avoir des consignes non vides'),
  e('agent-appareil-deja-declare', 'sens', 'Un agent déclaré deux fois',
    'Deux agents portent le même nom : « parler a agent » ne saurait plus lequel appeler.',
    'Choisis un autre nom pour l’un des deux.',
    `${HAUT()}\n${agent(['consignes "Tu ranges les notes."', 'peut utiliser noter'])}\n\n${agent(['consignes "Encore."'])}\n${PAGE}`,
    OK,
    'est déjà déclaré (ligne'),
  e('agent-appareil-fonction-inconnue', 'sens', 'Un outil qui n’est pas une fonction du programme',
    'Les outils d’un agent de l’appareil sont les fonctions écrites en haut du fichier : peut utiliser noter.',
    'Corrige le nom, ou écris la fonction en haut du fichier.',
    programme(['consignes "Tu ranges les notes."', 'peut utiliser notre']),
    OK,
    'aucune fonction de ce nom en haut du fichier'),
  e('agent-appareil-parametre-sans-type', 'sens', 'Un paramètre d’outil sans type',
    'Le schéma d’un outil vient des types de ses paramètres : le modèle doit savoir s’il donne un texte, un nombre ou oui ou non.',
    'Écris le type entre parenthèses après le nom : texte_note (texte).',
    programme(['consignes "Tu ranges les notes."', 'peut utiliser noter']).replace('avec texte_note (texte) :', 'avec texte_note :'),
    OK,
    'n’a pas de type : un outil d’agent en a besoin'),
  e('agent-appareil-parametre-type', 'sens', 'Un paramètre d’outil d’un type que le schéma ne sait pas dire',
    'Un outil d’agent reçoit des textes, des nombres ou des booléens : c’est ce que le modèle sait écrire de façon sûre.',
    'Donne au paramètre le type texte, nombre ou booleen.',
    programme(['consignes "Tu ranges les notes."', 'peut utiliser noter']).replace('avec texte_note (texte) :', 'avec texte_note (dictionnaire) :'),
    OK,
    'n’est pas d’un type qu’un outil d’agent sait recevoir'),
  e('agent-appareil-outil-repete', 'sens', 'Une fonction donnée deux fois à un agent',
    'Chaque outil s’écrit une fois dans le bloc de l’agent.',
    'Retire la ligne en trop.',
    programme(['consignes "Tu ranges les notes."', 'peut utiliser noter', 'peut utiliser noter']),
    OK,
    'est donnée deux fois à l’agent'),
  e('agent-appareil-outil-serveur', 'sens', 'Un agent de l’appareil avec un outil du serveur',
    'Un agent de l’appareil n’a pas les droits d’un agent du serveur : il ne lit pas les données du serveur, ne fait pas ses actions et n’appelle pas de serveur MCP. Ses outils sont les fonctions du programme.',
    'Donne-lui une fonction (peut utiliser noter), ou écris l’agent dans le bloc serveur.',
    programme(['consignes "Tu ranges les notes."', 'peut lire note']),
    OK,
    'il n’a pas les lectures, les actions ni les outils MCP du serveur'),
  e('agent-appareil-confier', 'sens', 'Un agent de l’appareil qui confie du travail',
    'Un agent de l’appareil ne confie pas encore de travail à un autre agent.',
    'Donne-lui directement les fonctions dont il a besoin.',
    programme(['consignes "Tu ranges les notes."', 'peut confier a agent "autre"']),
    OK,
    'ne peut pas encore confier du travail à un autre agent'),
  e('agent-appareil-euros', 'sens', 'Un budget en euros pour un agent de l’appareil',
    'Un agent de l’appareil ne paie aucun service : son travail se borne en étapes.',
    'Retire la ligne, ou écris au plus 5 etapes.',
    programme(['consignes "Tu ranges les notes."', 'au plus 2 euros par conversation']),
    OK,
    'tourne sur l’appareil et ne paie aucun service'),
  e('agent-appareil-etapes', 'sens', 'Un nombre d’étapes hors des bornes',
    'Un agent fait entre 1 et 50 étapes (appels d’outils) par message ; 10 sans la ligne.',
    'Écris un entier entre 1 et 50 : au plus 5 etapes.',
    programme(['consignes "Tu ranges les notes."', 'au plus 0 etapes']),
    OK,
    'est un entier entre 1 et 50'),
  e('agent-serveur-fonction', 'sens', 'Une fonction comme outil d’un agent du serveur',
    'Un agent du serveur agit avec les droits de la personne, par les lectures et les actions du serveur. Une fonction du programme sert d’outil à un agent de l’appareil.',
    'Donne-lui une lecture ou une action du serveur, ou écris l’agent en haut du fichier avec une IA de l’appareil.',
    `serveur "carnet" :\n    ia\n    donnee note :\n        texte : texte\n    route "notes" :\n        connecte peut lire note\n        seul admin peut modifier note\n    agent "secretaire" :\n        consignes "Tu aides."\n        peut lire note\n        peut utiliser noter\n    route "aide" :\n        connecte peut parler a agent "secretaire"\n`,
    `serveur "carnet" :\n    ia\n    donnee note :\n        texte : texte\n    route "notes" :\n        connecte peut lire note\n        seul admin peut modifier note\n    agent "secretaire" :\n        consignes "Tu aides."\n        peut lire note\n    route "aide" :\n        connecte peut parler a agent "secretaire"\n`,
    'ses outils sont les lectures et les actions du serveur'),
  e('agent-appareil-fonction-externe', 'sens', 'Une fonction d’une bibliothèque comme outil d’agent',
    'L’agent appelle des fonctions Humalis, dépliées dans la page qui lui parle. Une fonction d’une bibliothèque, ou qui rend une suite, ne s’appelle pas ainsi.',
    'Écris une fonction Humalis qui utilise celle de la bibliothèque, et donne-la à l’agent.',
    programme(['consignes "Tu ranges les notes."', 'peut utiliser compter']).replace('fonction noter avec', 'fonction compter avec n (nombre) rend suite de nombres :\n    pour chaque i de 1 a n :\n        produire i\n\nfonction noter avec'),
    OK,
    'ne peut pas servir d’outil à l’agent'),
  e('parler-agent-appareil-inconnu', 'sens', 'Parler à un agent qui n’existe pas',
    'Le nom écrit après « parler a agent » n’est celui d’aucun agent du programme.',
    'Corrige le nom de l’agent.',
    programme(['consignes "Tu ranges les notes."', 'peut utiliser noter']).replace('parler a agent "secretaire"', 'parler a agent "secretiare"'),
    OK,
    'cet agent n’existe pas. Agents du programme'),
];
