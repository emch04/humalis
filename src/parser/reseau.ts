/**
 * Le réseau : les sockets TCP et UDP et le client WebSocket d'un programme, et le bloc « websocket » d'un serveur.
 *
 * Dans un programme :
 *     ecouter en tcp sur le port 7000 avec client :
 *         recevoir de client dans ligne
 *         envoyer "reçu : {ligne}" a client
 *         fermer client
 *     se connecter en tcp a "localhost" port 7000 dans connexion
 *     se connecter en websocket a "ws://localhost:5173/ws/partie" dans connexion
 *     ecouter en udp sur le port 7001 avec message :
 *         repondre "bien reçu" a message
 *     envoyer "bonjour" en udp a "localhost" port 7001 dans reponse
 *     arreter d'ecouter le port 7000
 *
 * Dans un serveur :
 *     websocket "partie" pour joueur :
 *         quand un client arrive :
 *             envoyer "bienvenue" au client
 *         quand un message arrive :
 *             envoyer message.texte a tous
 *         quand un client part :
 *             envoyer "un joueur est parti" a tous
 *
 * « se », « a », « au », « le », « d' » et « de » sont des petits mots, déjà écartés par le lexer.
 */
import { ErreurSyntaxique } from './erreurs.js';
import type { FluxTokens } from './fluxTokens.js';
import type { Token } from '../lexer/types.js';
import type { ActionReseau, InstructionServeur, WebsocketServeur } from './ast.js';
import { analyserBloc, analyserExpression, analyserOperande, chaqueLigne, estLeMot } from './parser.js';
import { analyserCorpsServeur } from './logique.js';

const EXEMPLES = {
  ecouter: 'ecouter en tcp sur le port 7000 avec client :',
  connecter: 'se connecter en tcp a "localhost" port 7000 dans connexion',
  envoyer: 'envoyer "bonjour" a connexion',
  udp: 'envoyer "bonjour" en udp a "localhost" port 7001 dans reponse',
  recevoir: 'recevoir de connexion dans reponse',
  repondre: 'repondre "bien reçu" a message',
  arreter: "arreter d'ecouter le port 7000",
};

/** Les autres « envoyer » des programmes et des pages : la requête, le fichier, l'e-mail, la notification. */
const AUTRES_ENVOIS = ['requete', 'fichier', 'email', 'notification', 'evenement'];

/** « en tcp », « en udp », « en websocket » : le protocole, ou une erreur qui montre la phrase. */
function protocole(flux: FluxTokens, permis: readonly ('tcp' | 'udp' | 'websocket')[], exemple: string): 'tcp' | 'udp' | 'websocket' {
  // « en » est déjà vu par l'appelant.
  flux.avancer();
  const mot = permis.find((p) => estLeMot(flux.actuel(), p));
  if (!mot) throw new ErreurSyntaxique(`le protocole est ${permis.map((p) => `« ${p} »`).join(' ou ')} : ${exemple}`, flux.actuel().ligne);
  flux.avancer();
  return mot;
}

function motAttendu(flux: FluxTokens, mot: string, exemple: string): void {
  if (!estLeMot(flux.actuel(), mot)) throw new ErreurSyntaxique(`il manque « ${mot} » : ${exemple}`, flux.actuel().ligne);
  flux.avancer();
}

/** Une ligne de programme qui parle de réseau ; sinon rien, et le parseur continue. */
export function analyserActionReseau(flux: FluxTokens): ActionReseau | undefined {
  const debut = flux.actuel();
  const ligne = debut.ligne;
  const suivant = flux.regarder(1);

  // « ecouter en tcp sur le port 7000 avec client : »
  if (estLeMot(debut, 'ecouter') && estLeMot(suivant, 'en')) {
    flux.avancer();
    const p = protocole(flux, ['tcp', 'udp'], EXEMPLES.ecouter);
    motAttendu(flux, 'sur', EXEMPLES.ecouter);
    motAttendu(flux, 'port', EXEMPLES.ecouter);
    const port = analyserExpression(flux);
    motAttendu(flux, 'avec', p === 'udp' ? 'ecouter en udp sur le port 7001 avec message :' : EXEMPLES.ecouter);
    const { nom } = flux.attendreNom(p === 'udp' ? 'le nom de chaque message reçu (avec message :)' : 'le nom de chaque client (avec client :)');
    flux.attendre('PONCTUATION', ':', `deux-points à la fin de la ligne : ${EXEMPLES.ecouter}`);
    return { type: 'ActionReseau', operation: 'ecouter', protocole: p, port, nom, corps: analyserBloc(flux), ligne };
  }

  // « se connecter en tcp a "localhost" port 7000 dans connexion », « se connecter en websocket a "ws://…" dans c »
  if (estLeMot(debut, 'connecter') && estLeMot(suivant, 'en')) {
    flux.avancer();
    const p = protocole(flux, ['tcp', 'websocket'], EXEMPLES.connecter);
    const adresse = analyserOperande(flux);
    let port;
    if (p === 'tcp') {
      motAttendu(flux, 'port', EXEMPLES.connecter);
      port = analyserExpression(flux);
    }
    flux.attendre('MOT_CLE', 'dans', `« dans » suivi du nom de la connexion : ${p === 'tcp' ? EXEMPLES.connecter : 'se connecter en websocket a "ws://localhost:5173/ws/partie" dans connexion'}`);
    const { nom } = flux.attendreNom('le nom de la connexion');
    return { type: 'ActionReseau', operation: 'connecter', protocole: p, adresse, ...(port ? { port } : {}), variable: nom, ligne };
  }

  // « envoyer "bonjour" a connexion », « envoyer "bonjour" en udp a "localhost" port 7001 dans reponse »
  if (estLeMot(debut, 'envoyer') && !AUTRES_ENVOIS.some((m) => estLeMot(suivant, m))) {
    const marque = flux.marque();
    flux.avancer();
    if (flux.actuel().type === 'FIN_LIGNE' || flux.actuel().type === 'FIN_FICHIER') throw new ErreurSyntaxique(`on écrit « envoyer requete vers … », ou dans un programme « ${EXEMPLES.envoyer} »`, ligne);
    // analyserExpression s'arrête avant « en udp » (analyserOperande y lirait une conversion, comme « en euros »).
    let valeur = analyserExpression(flux);
    // « "bonjour" en udp a "localhost" » : un texte suivi de « en <mot> "…" » se lit comme sa traduction ; ici, « udp »
    // n'est pas une langue mais le protocole, et le second texte est la machine.
    const traduction = valeur.type === 'Chaine' ? valeur.versions?.find((v) => v.langue === 'udp') : undefined;
    if (valeur.type === 'Chaine' && traduction) {
      const { versions: _versions, ...sansVersion } = valeur;
      valeur = sansVersion;
    }
    if (traduction || (estLeMot(flux.actuel(), 'en') && estLeMot(flux.regarder(1), 'udp'))) {
      let adresse;
      if (traduction) adresse = { type: 'Chaine' as const, parties: traduction.parties, ligne: traduction.ligne };
      else {
        flux.avancer();
        flux.avancer();
        adresse = analyserOperande(flux);
      }
      motAttendu(flux, 'port', EXEMPLES.udp);
      const port = analyserExpression(flux);
      let variable: string | undefined;
      if (flux.accepter('MOT_CLE', 'dans')) variable = flux.attendreNom('le nom qui reçoit la réponse').nom;
      return { type: 'ActionReseau', operation: 'envoyerUdp', protocole: 'udp', valeur, adresse, port, ...(variable !== undefined ? { variable } : {}), ligne };
    }
    // « envoyer v dans m » : un canal (niveau 5), lu plus loin.
    if (flux.verifier('MOT_CLE', 'dans')) {
      flux.revenir(marque);
      return undefined;
    }
    if (!flux.verifierNom()) throw new ErreurSyntaxique(`on écrit « envoyer requete vers … », ou dans un programme « ${EXEMPLES.envoyer} » (le texte, puis la connexion)`, ligne);
    const { nom } = flux.attendreNom('la connexion qui reçoit le texte');
    return { type: 'ActionReseau', operation: 'envoyer', valeur, nom, ligne };
  }

  // « recevoir de connexion dans reponse »
  if (estLeMot(debut, 'recevoir') && estNom(suivant) && estLeMot(flux.regarder(2), 'dans')) {
    flux.avancer();
    const { nom } = flux.attendreNom(`la connexion lue : ${EXEMPLES.recevoir}`);
    flux.attendre('MOT_CLE', 'dans', `« dans » suivi du nom qui reçoit le texte : ${EXEMPLES.recevoir}`);
    const { nom: variable } = flux.attendreNom('le nom qui reçoit le texte');
    return { type: 'ActionReseau', operation: 'recevoir', nom, variable, ligne };
  }

  // « repondre "bien reçu" a message »
  if (estLeMot(debut, 'repondre') && suivant.type !== 'FIN_LIGNE') {
    flux.avancer();
    const valeur = analyserOperande(flux);
    const { nom } = flux.attendreNom(`le message auquel on répond : ${EXEMPLES.repondre}`);
    return { type: 'ActionReseau', operation: 'repondre', protocole: 'udp', valeur, nom, ligne };
  }

  // « fermer connexion »
  if (estLeMot(debut, 'fermer') && estNom(suivant) && finDeLigne(flux.regarder(2).type)) {
    flux.avancer();
    return { type: 'ActionReseau', operation: 'fermer', nom: flux.attendreNom('la connexion à fermer').nom, ligne };
  }

  // « arreter d'ecouter le port 7000 »
  if (estLeMot(debut, 'arreter') && estLeMot(suivant, 'ecouter')) {
    flux.avancer();
    flux.avancer();
    motAttendu(flux, 'port', EXEMPLES.arreter);
    return { type: 'ActionReseau', operation: 'arreter', port: analyserExpression(flux), ligne };
  }
  return undefined;
}

const finDeLigne = (type: string) => type === 'FIN_LIGNE' || type === 'FIN_FICHIER' || type === 'DEDENT';
const estNom = (t: Token) => t.type === 'IDENTIFIANT' || (t.type === 'MOT_CLE' && !t.reserve);

/** « websocket "partie" pour joueur : » dans un serveur ; « pour » est obligatoire. */
export function analyserWebsocket(flux: FluxTokens): WebsocketServeur {
  const debut = flux.avancer();
  const exemple = 'websocket "partie" pour joueur :';
  const nom = flux.attendre('CHAINE', undefined, `le nom du websocket entre guillemets : ${exemple}`).valeur;
  if (!estLeMot(flux.actuel(), 'pour')) throw new ErreurSyntaxique(`il manque « pour » et qui peut s'y connecter (tous, connecte, ou des rôles) : ${exemple}`, debut.ligne);
  flux.avancer();
  const pour: string[] = [];
  do {
    const qui = flux.actuel();
    if (qui.type !== 'IDENTIFIANT' && qui.type !== 'MOT_CLE') throw new ErreurSyntaxique(`après « pour », qui peut s'y connecter : tous, connecte, ou des rôles (pour joueur et arbitre)`, qui.ligne);
    flux.avancer();
    pour.push(qui.original ?? qui.valeur);
  } while (flux.accepter('PONCTUATION', ',') || flux.accepter('MOT_CLE', 'et'));
  flux.attendre('PONCTUATION', ':', `deux-points à la fin de la ligne : ${exemple}`);
  const evenements: WebsocketServeur['evenements'] = [];
  chaqueLigne(flux, () => {
    const quand = flux.actuel();
    // « quand un client arrive : », « quand un message arrive : », « quand un client part : »
    const sujet = flux.regarder(1);
    const verbe = flux.regarder(2);
    const genre = !estLeMot(quand, 'quand') ? undefined
      : estLeMot(sujet, 'client') && estLeMot(verbe, 'arrive') ? 'arrivee'
        : estLeMot(sujet, 'message') && estLeMot(verbe, 'arrive') ? 'message'
          : estLeMot(sujet, 'client') && estLeMot(verbe, 'part') ? 'depart' : undefined;
    if (!genre) throw new ErreurSyntaxique('dans un websocket, on écrit « quand un client arrive : », « quand un message arrive : » ou « quand un client part : »', quand.ligne);
    flux.avancer();
    flux.avancer();
    flux.avancer();
    flux.attendre('PONCTUATION', ':', 'deux-points à la fin de la ligne');
    if (evenements.some((e) => e.quand === genre)) throw new ErreurSyntaxique(`cet événement est déjà écrit dans le websocket « ${nom} ».`, quand.ligne);
    evenements.push({ quand: genre, corps: analyserCorpsServeur(flux), ligne: quand.ligne });
  });
  return { nom, pour, evenements, ligne: debut.ligne };
}

/** « envoyer "bienvenue" au client », « envoyer message.texte a tous » (« au » et « a » sont écartés). */
export function analyserEnvoiWebsocket(flux: FluxTokens): InstructionServeur | undefined {
  if (!estLeMot(flux.actuel(), 'envoyer') || AUTRES_ENVOIS.some((m) => estLeMot(flux.regarder(1), m))) return undefined;
  const debut = flux.avancer();
  const valeur = analyserExpression(flux);
  const a = estLeMot(flux.actuel(), 'client') ? 'client' : estLeMot(flux.actuel(), 'tous') ? 'tous' : undefined;
  if (!a) throw new ErreurSyntaxique('dans un websocket, on écrit « envoyer "bonjour" au client » ou « envoyer message.texte a tous »', debut.ligne);
  flux.avancer();
  return { type: 'EnvoiWebsocket', valeur, a, ligne: debut.ligne };
}
