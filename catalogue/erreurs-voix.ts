/** Les messages d'une conversation en direct avec une IA : « parler en direct », sa route et sa source. */
import type { EntreeErreur } from './erreurs';

const APPEL = 'parler en direct avec "assistant/direct" de la source "api" dans appel';
const SOURCE = (reglages = '    session astratra\n') => `source "api" :\n    adresse "https://api.exemple.org"\n${reglages}    route "assistant/direct" :\n        parler en direct\n    route "messages" :\n        lire une liste de message\n    donnee message :\n        texte : texte\n`;
const APP = (phrase: string, source = SOURCE()) => `${source}\npage "assistant" :\n    variable appel = rien\n    titre "Assistant"\n    bouton "En direct"\n    quand l'utilisateur clique sur "En direct" :\n        ${phrase}\n`;
const NOTE = (phrase: string) => `page "notes" :\n    titre "Notes"\n    variable note = rien\n    bouton "Dicter"\n    quand l'utilisateur clique sur "Dicter" :\n        ${phrase}\n`;
const juste = APP(APPEL);
const EXPLICATION = 'Une conversation en direct passe par une route déclarée dans une source, et une variable de la page la suit (état, ce qui est entendu, ce qui est dit).';
const e = (id: string, titre: string, correction: string, fautif: string, motif: string, corrige = juste, explication = EXPLICATION): EntreeErreur => ({
  id, groupe: DU_PARSEUR.has(id) ? 'grammaire' : 'sens', titre, explication, correction, fautif, corrige, motif, gravite: 'erreur', sites: 1, atteignable: true,
});
const DU_PARSEUR = new Set(['voix-route-seule', 'voix-sans-route', 'voix-sans-source', 'voix-de-trop', 'voix-sans-variable']);
const JETON = 'L’adresse d’une connexion est notée par les serveurs : un jeton n’y va jamais.';

export const ENTREES_ERREURS_VOIX: EntreeErreur[] = [
  e('voix-route-seule', 'Une ligne de trop après « parler en direct » dans une route', 'Laisse « parler en direct » seul sur sa ligne, sous la route.', juste.replace('        parler en direct\n    route', '        parler en direct maintenant\n    route'), '« parler en direct » est seul sur sa ligne'),
  e('voix-sans-route', 'La route de la conversation manque', 'Écris « avec » et la route entre guillemets.', APP('parler en direct dans appel'), 'il manque la route de la conversation'),
  e('voix-sans-source', 'La source de la conversation manque', 'Ajoute « de la source "…" ».', APP('parler en direct avec "assistant/direct" dans appel'), 'une conversation passe par une API déclarée'),
  e('voix-de-trop', 'Un mot de trop dans « parler en direct »', 'Retire le mot, ou écris les valeurs envoyées avec « avec conversation = … ».', APP(`${APPEL} maintenant`), 'est de trop ; on écrit : parler en direct'),
  e('voix-sans-variable', 'La variable qui suit la conversation manque', 'Ajoute « dans » et le nom d’une variable de la page.', APP('parler en direct avec "assistant/direct" de la source "api"'), 'il manque « dans » et la variable'),
  e('voix-source-inconnue', 'Une source inconnue', 'Écris le nom d’une source déclarée.', APP(APPEL.replace('"api"', '"voix"')), 'aucune source « voix »'),
  e('voix-route-inconnue', 'Une route inconnue', 'Déclare la route dans la source, avec « parler en direct » en dessous.', APP(APPEL.replace('assistant/direct', 'assistant/voix')), 'Une conversation se déclare : route'),
  e('voix-route-sans-direct', 'Une route qui n’ouvre pas de conversation', 'Écris « parler en direct » sous la route visée.', APP(APPEL.replace('assistant/direct', 'messages')), 'n\'ouvre pas de conversation'),
  e('voix-jeton-adresse', 'Un jeton dans l’adresse de la conversation', 'Déclare « session astratra » ou « jeton public "…" » dans la source.', APP(`${APPEL} avec token = "abc"`), 'partirait dans l\'adresse de la conversation', juste, JETON),
  e('voix-jeton-secret', 'Un jeton secret pour une conversation en direct', 'Écris « session astratra » : la personne se connecte avec son compte.', APP(APPEL, 'serveur "relais" :\n    roles vendeur\n\nsource "api" :\n    adresse "https://api.exemple.org"\n    jeton secret depuis l\'environnement "CLE_API"\n    route "assistant/direct" :\n        parler en direct\n'), 'ne porte pas de conversation en direct', juste, 'Un jeton secret reste sur le serveur, et la passerelle du serveur ne transporte pas de son en direct.'),
  e('voix-jeton-place', 'Un jeton public rangé ailleurs que dans la connexion', 'Écris jeton public "…" sans « dans ».', APP(APPEL, SOURCE('    jeton public "visible" dans le parametre "cle"\n')), 'un jeton part par la connexion elle-même', juste, JETON),
  { ...e('enregistrement-video-sans-fenetre', 'Une vidéo enregistrée sans fenêtre', 'Écris enregistrer video dans clip, ou enregistrer audio dans note sans fenetre.', NOTE('enregistrer video dans note sans fenetre'), 'enregistre la voix seule', NOTE('enregistrer audio dans note sans fenetre'), 'Sans fenêtre, la personne ne verrait pas ce que la caméra filme.'), groupe: 'grammaire' },
  e('enregistrement-sans-geste', 'Un enregistrement sans fenêtre qui part tout seul', 'Place la phrase dans « quand l’utilisateur clique sur … ».', NOTE('enregistrer audio dans note sans fenetre').replace('quand l\'utilisateur clique sur "Dicter"', 'quand la page se charge'), 'il lui faut le geste de la personne', NOTE('enregistrer audio dans note sans fenetre'), 'Le micro ne s’ouvre jamais seul : la personne doit toucher un bouton.'),
  { ...e('enregistrement-cible', 'Une cible sans enregistrement sans fenêtre', 'Compile pour le web ou le bureau, ou écris enregistrer audio dans note.', NOTE('enregistrer audio dans note sans fenetre'), 'n\'est pas encore produit pour la cible', NOTE('enregistrer audio dans note'), 'Sur les autres cibles, l’enregistrement ouvre un écran avec sa durée et ses boutons.'), sites: 0, atteignable: false },
  { ...e('voix-cible', 'Une cible sans conversation en direct', 'Compile pour le web, le bureau, Apple, Android ou Windows.', juste, 'n\'est pas produit pour la cible'), atteignable: false, explication: 'Une conversation, un son en cours et un fil remonté demandent un micro et une page vivante.' },
  { ...e('voix-adresse-relative', 'Une source sans adresse complète dans une application installée', 'Écris l’adresse complète, avec https, dans la source.', juste, 'demande une adresse complète pour la cible'), atteignable: false, explication: 'Une application installée n’a pas d’adresse à elle : elle ne peut pas compléter « /api ».' },
];
