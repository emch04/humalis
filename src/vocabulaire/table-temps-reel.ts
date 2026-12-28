/**
 * Les mots du temps réel : discussions, appels, réunions.
 */
import type { Cible, EntreeVocabulaire, Traduction } from './types.js';

const SERVEUR = `serveur "agence" :
    roles client et agent
    discussion "support" entre client et agent
    salle "conseil" pour client animee par agent
`;
const PAGE = (corps: string) => `${SERVEUR}\npage "accueil" :\n    titre "Accueil"\n${corps}`;
const CLIC = (ligne: string) => PAGE(`    bouton "Go"\n    quand l'utilisateur clique sur "Go" :\n        ${ligne}`);

const t = (produit: string): Traduction => ({ produit });
/** Le web et le bureau par le moteur ; Apple, Android et Windows ont leur propre code. */
function partout(produit: string): Readonly<Record<Cible, Traduction | null>> {
  return { web: t(produit), desktop: { produit, note: 'comme la cible web : Electron affiche la page web' }, serveur: t(produit), statique: null };
}

function mot(entree: Omit<EntreeVocabulaire, 'variantes' | 'contextes' | 'statut' | 'etape' | 'cibles' | 'couvre'> & { produit: string }): EntreeVocabulaire {
  const { produit, ...reste } = entree;
  return { variantes: [], contextes: ['interaction'], statut: 'supporte', etape: 9, couvre: [], cibles: partout(produit), ...reste };
}

/** Une page qui parle en direct avec une IA. */
const DIRECT = (suite: string) => `source "api" :
    adresse "https://api.exemple.org"
    session astratra
    route "assistant/direct" :
        parler en direct

page "assistant" :
    variable appel = rien
    variable messages = ["Bonjour"]
    titre "Assistant"
    bouton "En direct"
    quand l'utilisateur clique sur "En direct" :
        parler en direct avec "assistant/direct" de la source "api" dans appel
${suite}`;

const DIRECT_PARTOUT = (suite: string) => DIRECT(suite)
  .replace('    variable appel = rien\n', '')
  .replace('page "assistant" :', 'variable appel = rien avec partagee\n\npage "assistant" :')
  .replace('parler en direct avec', 'parler en direct partout avec');

export const ENTREES_TEMPS_REEL: EntreeVocabulaire[] = [
  mot({ mot: 'discussion', categorie: 'action', concept: 'tempsReel.discussion', produit: 'une conversation en direct', description: '« discussion "support" entre client et agent » dans le serveur ; « discussion "support" » dans une page : messages, qui écrit, lu ou non lu, pièces jointes, présence.', exemple: PAGE('    discussion "support"') }),
  mot({ mot: 'pieces', accentue: 'pièces', categorie: 'option', concept: 'tempsReel.sansPieces', produit: 'pas de choix de fichier', description: '« discussion "support" sans pieces jointes ».', exemple: PAGE('    discussion "support" sans pieces jointes') }),
  mot({ mot: 'jointes', categorie: 'option', concept: 'tempsReel.sansPieces', produit: 'pas de choix de fichier', description: '« discussion "support" sans pieces jointes ».', exemple: PAGE('    discussion "support" sans pieces jointes') }),
  mot({ mot: 'lus', categorie: 'valeur', concept: 'tempsReel.nonLus', produit: 'le nombre de messages non lus', description: '« non lus de "support" » : le nombre de messages que la personne n’a pas lus.', exemple: PAGE('    badge non lus de "support"') }),
  mot({ mot: 'ouvrir', categorie: 'action', concept: 'tempsReel.ouvrirDiscussion', produit: 'ouvre la conversation avec cette personne', description: '« ouvrir discussion "support" avec commande.client ».', exemple: `${SERVEUR}\npage "accueil" :\n    titre "Accueil"\n    discussion "support"\n    bouton "Go"\n    quand l'utilisateur clique sur "Go" :\n        ouvrir discussion "support" avec "compte-1"` }),
  mot({ mot: 'salle', categorie: 'action', concept: 'tempsReel.salle', produit: 'une salle LiveKit', description: '« salle "conseil" pour membre et direction » dans le serveur.', exemple: PAGE('    reunion "conseil"') }),
  mot({ mot: 'animee', accentue: 'animée', categorie: 'option', concept: 'tempsReel.animateurs', produit: 'ces rôles peuvent couper un micro et exclure', description: '« salle "conseil" pour membre animee par direction ».', exemple: PAGE('    reunion "conseil"') }),
  mot({ mot: 'reunion', accentue: 'réunion', categorie: 'action', concept: 'tempsReel.reunion', produit: 'les images des participants et la barre', description: '« reunion "conseil" » dans une page : les vidéos, le micro, la caméra, l’écran, la main, quitter.', exemple: PAGE('    reunion "conseil"') }),
  mot({ mot: 'rejoindre', categorie: 'action', concept: 'tempsReel.rejoindre', produit: 'entre dans la salle', description: '« rejoindre reunion "conseil" ».', exemple: CLIC('rejoindre reunion "conseil"') }),
  mot({ mot: 'quitter', categorie: 'action', concept: 'tempsReel.quitter', produit: 'sort de la salle', description: '« quitter reunion ».', exemple: CLIC('quitter reunion') }),
  mot({ mot: 'participants', categorie: 'valeur', concept: 'tempsReel.participants', produit: 'la liste des personnes présentes', description: '« pour chaque p dans participants de reunion "conseil" : ».', exemple: PAGE('    pour chaque p dans participants de reunion "conseil" :\n        texte p.nom') }),
  mot({ mot: 'exclure', categorie: 'action', concept: 'tempsReel.exclure', produit: 'retire la personne de la salle', description: '« exclure participant » : réservé à une personne qui anime.', exemple: PAGE('    pour chaque p dans participants de reunion "conseil" :\n        bouton "Exclure"\n        quand l\'utilisateur clique sur "Exclure" :\n            exclure p') }),
  mot({ mot: 'appeler', categorie: 'action', concept: 'tempsReel.appeler', produit: 'fait sonner la personne et ouvre l’appel', description: '« appeler en video contact », « appeler en audio contact ».', exemple: CLIC('appeler en video "compte-1"') }),
  mot({ mot: 'appel', categorie: 'evenement', concept: 'tempsReel.appel', produit: 'un appel qui arrive', description: '« quand un appel arrive : » (donne appel.auteur) ; « refuser appel ».', exemple: PAGE('    quand un appel arrive :\n        afficher appel.auteur_nom') }),
  mot({ mot: 'decrocher', accentue: 'décrocher', categorie: 'action', concept: 'tempsReel.decrocher', produit: 'répond à l’appel qui sonne', description: '« decrocher ».', exemple: CLIC('decrocher') }),
  mot({ mot: 'raccrocher', categorie: 'action', concept: 'tempsReel.raccrocher', produit: 'termine l’appel', description: '« raccrocher ».', exemple: CLIC('raccrocher') }),
  mot({ mot: 'parler', categorie: 'action', concept: 'voix.parler', produit: 'ouvre le micro et la conversation', description: '« parler en direct avec "assistant/direct" de la source "api" dans appel » : une conversation à voix haute avec une IA. « appel.etat », « appel.entendu », « appel.dit », « appel.niveau », « appel.duree » (en secondes) et « appel.fin » la suivent. Dans la source, sous la route : « parler en direct ».', exemple: DIRECT('    si appel n\'est pas rien :\n        texte appel.entendu\n') }),
  mot({ mot: 'partout', categorie: 'option', concept: 'voix.partout', produit: 'l’appel continue sur les autres pages et hors de l’application', description: '« parler en direct partout avec … dans appel » : quitter la page ne raccroche plus. La variable se déclare en haut du fichier, « avec partagee ».', exemple: DIRECT_PARTOUT('    bouton "Raccrocher"\n    quand l\'utilisateur clique sur "Raccrocher" :\n        raccrocher\n') }),
  mot({ mot: 'pendant l\'appel', categorie: 'option', concept: 'voix.ecrire', produit: 'un texte envoyé sans raccrocher', description: '« ecrire champ "Message" pendant l\'appel » : l’IA répond à voix haute.', exemple: DIRECT_PARTOUT('    champ "Message"\n    bouton "Envoyer"\n    quand l\'utilisateur clique sur "Envoyer" :\n        ecrire champ "Message" pendant l\'appel\n') }),
  mot({ mot: 'parole', categorie: 'action', concept: 'voix.couperParole', produit: 'fait taire l’IA sans raccrocher', description: '« couper la parole » : l’IA se tait, la conversation continue.', exemple: DIRECT('    bouton "Chut"\n    quand l\'utilisateur clique sur "Chut" :\n        couper la parole\n') }),
  mot({ mot: 'joue', categorie: 'comparaison', concept: 'voix.sonJoue', produit: 'vrai pendant qu’un son joue', description: '« si un son joue : » ; « arreter le son » l’arrête.', exemple: 'page "accueil" :\n    titre "Accueil"\n    bouton "Écouter"\n    quand l\'utilisateur clique sur "Écouter" :\n        jouer le son "https://exemple.fr/cloche.wav"\n    si un son joue :\n        bouton "Silence"\n        quand l\'utilisateur clique sur "Silence" :\n            arreter le son\n' }),
  mot({ mot: 'recevoir chaque', categorie: 'action', concept: 'source.recevoirChaque', produit: 'lit la réponse d’une API pendant qu’elle arrive', description: '« envoyer requete … et recevoir chaque evenement : » : le bloc se joue à chaque fiche. « arreter la reponse » la ferme sans erreur. La route le déclare : « creer question et rend une suite de evenement ».', exemple: 'source "api" :\n    adresse "https://api.exemple.org"\n    donnee question :\n        message : texte\n    donnee evenement :\n        text : texte\n    route "discuter" :\n        creer question et rend une suite de evenement\npage "p" :\n    variable reponse = ""\n    titre "P"\n    bouton "Go"\n    bouton "Stop"\n    quand l\'utilisateur clique sur "Go" :\n        envoyer requete vers "discuter" de la source "api" avec message = "a" et recevoir chaque evenement :\n            changer reponse par "{reponse}{evenement.text}"\n    quand l\'utilisateur clique sur "Stop" :\n        arreter la reponse\n' }),
  mot({ mot: 'enregistrement', categorie: 'comparaison', concept: 'voix.enregistrementEnCours', produit: 'vrai pendant que la voix s’enregistre', description: '« si un enregistrement est en cours : » ; « arreter l\'enregistrement » le finit. Il commence par « enregistrer audio dans note sans fenetre ».', exemple: 'page "notes" :\n    titre "Notes"\n    variable note = rien\n    bouton "Dicter"\n    quand l\'utilisateur clique sur "Dicter" :\n        si un enregistrement est en cours :\n            arreter l\'enregistrement\n        sinon :\n            enregistrer audio dans note sans fenetre\n' }),
  mot({ mot: 'cours', categorie: 'comparaison', concept: 'voix.enCours', produit: 'fin de « en cours »', description: '« si un enregistrement est en cours : », « si une dictee n\'est pas en cours : ».', exemple: 'page "notes" :\n    titre "Notes"\n    variable note = rien\n    bouton "Dicter"\n    quand l\'utilisateur clique sur "Dicter" :\n        si un enregistrement est en cours :\n            arreter l\'enregistrement\n        sinon :\n            enregistrer audio dans note sans fenetre\n' }),
  mot({ mot: 'annuler l\'enregistrement', categorie: 'action', concept: 'voix.annulerEnregistrement', produit: 'jette ce qui s’enregistre et éteint le micro', description: '« annuler l\'enregistrement » : la variable ne change pas, rien n’est gardé ni envoyé.', exemple: 'page "notes" :\n    titre "Notes"\n    variable note = rien\n    bouton "Dicter"\n    bouton "Jeter"\n    quand l\'utilisateur clique sur "Dicter" :\n        enregistrer audio dans note sans fenetre\n    quand l\'utilisateur clique sur "Jeter" :\n        annuler l\'enregistrement\n    si un enregistrement est en cours :\n        onde du micro\n' }),
  mot({ mot: 'onde du micro', categorie: 'element', concept: 'element.ondeMicro', produit: 'l’onde de la voix, avec le temps qui passe', description: '« onde du micro » dessine la voix pendant « enregistrer audio … sans fenetre » ou « dicter ». Le reste du temps, elle ne prend aucune place.', exemple: 'page "notes" :\n    titre "Notes"\n    variable note = rien\n    bouton "Dicter"\n    bouton "Jeter"\n    quand l\'utilisateur clique sur "Dicter" :\n        enregistrer audio dans note sans fenetre\n    quand l\'utilisateur clique sur "Jeter" :\n        annuler l\'enregistrement\n    si un enregistrement est en cours :\n        onde du micro\n' }),
  mot({ mot: 'dicter', categorie: 'action', concept: 'voix.dicter', produit: 'écrit ce que la personne dit, au fil de sa voix', description: '« dicter dans champ "Message" », « dicter en anglais dans brouillon » : le texte s’ajoute à la fin. La voix reste sur l’appareil ; « sinon en ligne » accepte un service extérieur. « arreter la dictee » finit, comme 30 secondes de silence.', exemple: 'page "message" :\n    titre "Message"\n    champ texte long "Message"\n    bouton "Micro"\n    quand l\'utilisateur clique sur "Micro" :\n        si une dictee est en cours :\n            arreter la dictee\n        sinon :\n            dicter dans champ "Message"\n' }),
  mot({ mot: 'dictee', accentue: 'dictée', categorie: 'comparaison', concept: 'voix.dicteeEnCours', produit: 'vrai pendant que la personne dicte', description: '« si une dictee est en cours : », « arreter la dictee » ; « si la dictee est possible : » pour ne montrer le bouton que là où elle marche.', exemple: 'page "message" :\n    titre "Message"\n    champ texte long "Message"\n    bouton "Micro"\n    quand l\'utilisateur clique sur "Micro" :\n        si une dictee est en cours :\n            arreter la dictee\n        sinon :\n            dicter dans champ "Message"\n' }),
  mot({ mot: 'est possible', categorie: 'comparaison', concept: 'voix.dicteePossible', produit: 'vrai si l’appareil sait écrire ce qu’on dit', description: '« si la dictee est possible : » (ou « n\'est pas possible »).', note: 'S’écrit après « la dictee » : « possible » seul reste un nom de variable.', exemple: 'page "message" :\n    titre "Message"\n    variable brouillon = ""\n    si la dictee est possible :\n        bouton "Micro"\n    quand l\'utilisateur clique sur "Micro" :\n        dicter dans brouillon\n' }),
  mot({ mot: 'remonte', accentue: 'remonté', categorie: 'comparaison', concept: 'voix.filRemonte', produit: 'vrai quand la personne a quitté la fin du fil', description: '« si "fil" est remonte : » pour une « colonne "fil" avec defilement interne depuis le bas » ; « aller en bas de "fil" » y ramène.', exemple: 'page "accueil" :\n    variable messages = ["Bonjour"]\n    titre "Accueil"\n    colonne "fil" avec defilement interne depuis le bas :\n        pour chaque m dans messages :\n            texte m\n    si "fil" est remonte :\n        bouton "En bas"\n        quand l\'utilisateur clique sur "En bas" :\n            aller en bas de "fil"\n' }),
];
