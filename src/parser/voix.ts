/**
 * Parler en direct avec une IA, arrêter un son, revenir en bas d'un fil.
 *
 * Dans une source :
 *     route "assistant/direct" :
 *         parler en direct
 *
 * Dans une page :
 *     parler en direct avec "assistant/direct" de la source "api" dans appel [avec conversation = c.id]
 *     parler en direct partout avec …      ecrire champ "Message" pendant l'appel
 *     raccrocher      couper micro      activer micro      couper la parole      si micro est coupe :
 *     si un son joue :      arreter le son
 *     si "fil" est remonte :      aller en bas de "fil"
 *     si un enregistrement est en cours :      arreter l'enregistrement
 *     dicter [en anglais] dans champ "Message" [sinon en ligne]      arreter la dictee
 *     si une dictee est en cours :      si la dictee est possible :
 *
 * Les petits mots (« un », « le », « la », « de ») sont écartés par le lexer.
 */
import type { Comparaison, Expression, MorceauAdresse } from './ast.js';
import type { Token } from '../lexer/types.js';
import { ErreurSyntaxique } from './erreurs.js';
import type { FluxTokens } from './fluxTokens.js';
import { estLeMot } from './parser.js';
import { LANGUES, langueDuMot } from '../i18n/langues.js';

export type OperationVoix = 'parler' | 'ecrire' | 'raccrocher' | 'couperMicro' | 'activerMicro' | 'couperParole' | 'arreterSons' | 'basDuFil' | 'arreterEnregistrement' | 'annulerEnregistrement' | 'arreterReponse' | 'dicter' | 'arreterDictee';

export interface ActionVoix {
  type: 'ActionVoix';
  operation: OperationVoix;
  /** « parler en direct avec "assistant/direct" de la source "api" dans appel ». */
  source?: string;
  adresse?: string;
  morceaux?: MorceauAdresse[];
  parametres?: { cle: string; valeur: Expression }[];
  variable?: string;
  /** « parler en direct partout » : quitter la page, ou l'application, ne termine pas la conversation. */
  partout?: true;
  /** « ecrire champ "Message" pendant l'appel ». */
  texte?: Expression;
  /** « dicter dans champ "Message" » (ou `variable`), « en anglais », « sinon en ligne ». */
  champ?: Expression;
  langue?: string;
  enLigne?: true;
  /** « aller en bas de "fil" » : le nom écrit, puis (posé par l'analyse) l'identifiant du bloc. */
  fil?: string;
  bloc?: string;
  ligne: number;
}

/** « micro est coupe » (d'une conversation), « un son joue », « "fil" est remonte » : vrai ou faux. */
export interface ValeurVoix {
  type: 'ValeurVoix';
  etat: 'microCoupe' | 'sonJoue' | 'filRemonte' | 'enregistre' | 'dicte' | 'dicteePossible';
  fil?: string;
  bloc?: string;
  ligne: number;
}

const EXEMPLE = 'parler en direct avec "assistant/direct" de la source "api" dans appel';

const finDeLigne = (t: Token) => ['FIN_LIGNE', 'FIN_FICHIER', 'INDENT', 'DEDENT'].includes(t.type);
const suite = (flux: FluxTokens, ...mots: string[]) => mots.every((m, i) => estLeMot(flux.regarder(i), m));
const estAvec = (flux: FluxTokens) => flux.verifier('MOT_CLE', 'avec') || estLeMot(flux.actuel(), 'avec');

/** « parler en direct », seule sur sa ligne, dans une route de source. */
export function lireRouteEnDirect(flux: FluxTokens): boolean {
  if (!suite(flux, 'parler', 'en', 'direct')) return false;
  const ligne = flux.actuel().ligne;
  for (let i = 0; i < 3; i++) flux.avancer();
  if (!finDeLigne(flux.actuel())) throw new ErreurSyntaxique('dans une route de source, « parler en direct » est seul sur sa ligne.', ligne);
  return true;
}

interface Outils {
  expression: (flux: FluxTokens) => Expression;
  /** « champ "Message" ». */
  operande: (flux: FluxTokens) => Expression;
  adresse: (flux: FluxTokens, attendu: string) => { adresse: string; morceaux?: MorceauAdresse[] };
}

function analyserParler(flux: FluxTokens, outils: Outils): ActionVoix {
  const { ligne } = flux.actuel();
  for (let i = 0; i < 3; i++) flux.avancer();
  const partout = estLeMot(flux.actuel(), 'partout');
  if (partout) flux.avancer();
  if (!estAvec(flux)) throw new ErreurSyntaxique(`il manque la route de la conversation : ${EXEMPLE}`, ligne);
  flux.avancer();
  const { adresse, morceaux } = outils.adresse(flux, `la route de la conversation entre guillemets : ${EXEMPLE}`);
  if (!estLeMot(flux.actuel(), 'source') || flux.regarder(1).type !== 'CHAINE') {
    throw new ErreurSyntaxique(`une conversation passe par une API déclarée : ajoutez « de la source "…" » (${EXEMPLE})`, ligne);
  }
  flux.avancer();
  const source = flux.avancer().valeur;
  const parametres: { cle: string; valeur: Expression }[] = [];
  let variable: string | undefined;
  while (!finDeLigne(flux.actuel())) {
    if (variable === undefined && flux.accepter('MOT_CLE', 'dans')) {
      variable = flux.attendreNom('le nom de la variable qui suit l\'appel').nom;
    } else if (parametres.length === 0 && estAvec(flux)) {
      flux.avancer();
      do {
        const cle = flux.attendreNom('le nom de la valeur envoyée à l\'ouverture (avec conversation = c.id)').nom;
        flux.attendre('PONCTUATION', '=', `« = » suivi de la valeur de « ${cle} »`);
        parametres.push({ cle, valeur: outils.expression(flux) });
      } while (flux.accepter('MOT_CLE', 'et'));
    } else {
      const lu = flux.actuel();
      throw new ErreurSyntaxique(`« ${lu.original ?? lu.valeur} » est de trop ; on écrit : ${EXEMPLE}`, lu.ligne);
    }
  }
  if (variable === undefined) throw new ErreurSyntaxique(`il manque « dans » et la variable qui suit l'appel : ${EXEMPLE}`, ligne);
  return { type: 'ActionVoix', operation: 'parler', source, adresse, ...(morceaux ? { morceaux } : {}), parametres, variable, ...(partout ? { partout } : {}), ligne };
}

/** « ecrire … pendant l'appel » : la ligne finit par ces mots (« ecrire … dans le fichier "…" » garde les siens). */
function analyserEcrire(flux: FluxTokens, outils: Outils): ActionVoix | undefined {
  if (!estLeMot(flux.actuel(), 'ecrire')) return undefined;
  let fin = 1;
  while (!finDeLigne(flux.regarder(fin))) fin++;
  if (fin < 4 || !estLeMot(flux.regarder(fin - 2), 'pendant') || !estLeMot(flux.regarder(fin - 1), 'appel')) return undefined;
  const { ligne } = flux.avancer();
  const texte = outils.expression(flux);
  if (!suite(flux, 'pendant', 'appel')) throw new ErreurSyntaxique('on écrit : ecrire champ "Message" pendant l\'appel', ligne);
  flux.avancer();
  flux.avancer();
  return { type: 'ActionVoix', operation: 'ecrire', texte, ligne };
}

const DICTER = 'dicter dans champ "Message"';

/** « dicter en anglais dans champ "Message" sinon en ligne ». La langue passe avant : après un champ, « en anglais » traduit son nom. */
function analyserDictee(flux: FluxTokens, outils: Outils): ActionVoix {
  const { ligne } = flux.avancer();
  let langue: string | undefined;
  if (estLeMot(flux.actuel(), 'en')) {
    flux.avancer();
    const mot = flux.avancer();
    langue = langueDuMot(mot.valeur)?.code;
    if (langue === undefined) throw new ErreurSyntaxique(`« ${mot.original ?? mot.valeur} » n'est pas une langue connue : ${LANGUES.map((l) => l.mot).join(', ')}. Exemple : dicter en anglais dans champ "Message"`, mot.ligne);
  }
  if (!flux.accepter('MOT_CLE', 'dans')) throw new ErreurSyntaxique(`il manque « dans » et le champ (ou la variable) qui reçoit le texte : ${DICTER}`, ligne);
  const champ = estLeMot(flux.actuel(), 'champ') && flux.regarder(1).type === 'CHAINE' ? outils.operande(flux) : undefined;
  const variable = champ ? undefined : flux.attendreNom(`le champ ou la variable qui reçoit le texte (${DICTER})`).nom;
  let enLigne: true | undefined;
  if (flux.verifier('MOT_CLE', 'sinon') || estLeMot(flux.actuel(), 'sinon')) {
    flux.avancer();
    if (!suite(flux, 'en', 'ligne')) throw new ErreurSyntaxique(`après la dictée, on écrit « sinon en ligne » : un service extérieur prend le relais quand l'appareil ne sait pas faire seul (${DICTER} sinon en ligne)`, ligne);
    flux.avancer();
    flux.avancer();
    enLigne = true;
  }
  if (!finDeLigne(flux.actuel())) {
    const lu = flux.actuel();
    if (estLeMot(lu, 'en')) throw new ErreurSyntaxique('la langue de la dictée se place avant « dans » : dicter en anglais dans champ "Message"', lu.ligne);
    throw new ErreurSyntaxique(`« ${lu.original ?? lu.valeur} » est de trop ; on écrit : ${DICTER}, ou ${DICTER} sinon en ligne`, lu.ligne);
  }
  return { type: 'ActionVoix', operation: 'dicter', ...(champ ? { champ } : { variable }), ...(langue ? { langue } : {}), ...(enLigne ? { enLigne } : {}), ligne };
}

/** Les phrases qui font un appel entre personnes ou une réunion. */
const PHRASES_ENTRE_PERSONNES = [['appeler', 'en'], ['decrocher'], ['refuser', 'appel'], ['appel', 'arrive'], ['reunion', '""'], ['salle', '""']];

/**
 * « raccrocher », « couper micro »… servent aux deux sortes d'appel. Dans la page (ou le composant) qui parle en
 * direct, ils visent la conversation ; dans toutes les pages, si elle s'ouvre « partout ». Ailleurs, l'appel entre personnes ; et la conversation encore dans un fichier
 * qui n'a ni appel, ni réunion, ni serveur (le composant d'une page, rangé à part).
 */
function viseLaConversation(flux: FluxTokens): boolean {
  if (flux.contient(['parler', 'en', 'direct'], 'bloc')) return true;
  if (flux.contient(['parler', 'en', 'direct', 'partout'], 'tout') && !PHRASES_ENTRE_PERSONNES.some((mots) => flux.contient(mots, 'bloc'))) return true;
  if (PHRASES_ENTRE_PERSONNES.some((mots) => flux.contient(mots, 'tout'))) return false;
  return flux.contient(['parler', 'en', 'direct'], 'tout') || !flux.contient(['serveur', '""'], 'tout');
}

const GESTES: [string[], OperationVoix][] = [
  [['raccrocher'], 'raccrocher'],
  [['couper', 'micro'], 'couperMicro'],
  [['activer', 'micro'], 'activerMicro'],
];

/** `deLaPersonne` : la phrase vient de son programme, pas de la barre d'une réunion que Humalis écrit lui-même. */
export function analyserActionVoix(flux: FluxTokens, outils: Outils, deLaPersonne: boolean): ActionVoix | undefined {
  const { ligne } = flux.actuel();
  if (suite(flux, 'parler', 'en', 'direct')) return analyserParler(flux, outils);
  const ecrite = analyserEcrire(flux, outils);
  if (ecrite) return ecrite;
  if (estLeMot(flux.actuel(), 'dicter') && ['en', 'dans', 'champ'].some((m) => estLeMot(flux.regarder(1), m))) return analyserDictee(flux, outils);
  const seule = (operation: OperationVoix, ...mots: string[]): ActionVoix | undefined => {
    if (!suite(flux, ...mots) || !finDeLigne(flux.regarder(mots.length))) return undefined;
    for (let i = 0; i < mots.length; i++) flux.avancer();
    return { type: 'ActionVoix', operation, ligne };
  };
  const neuve = seule('couperParole', 'couper', 'parole') ?? seule('arreterSons', 'arreter', 'son') ?? seule('arreterEnregistrement', 'arreter', 'enregistrement') ?? seule('annulerEnregistrement', 'annuler', 'enregistrement') ?? seule('arreterReponse', 'arreter', 'reponse') ?? seule('arreterDictee', 'arreter', 'dictee');
  if (neuve) return neuve;
  if (suite(flux, 'aller', 'en', 'bas') && flux.regarder(3).type === 'CHAINE') {
    for (let i = 0; i < 3; i++) flux.avancer();
    return { type: 'ActionVoix', operation: 'basDuFil', fil: flux.avancer().valeur, ligne };
  }
  if (!deLaPersonne) return undefined;
  for (const [mots, operation] of GESTES) {
    if (suite(flux, ...mots) && finDeLigne(flux.regarder(mots.length)) && viseLaConversation(flux)) return seule(operation, ...mots);
  }
  return undefined;
}

/** « un enregistrement est en cours », « une dictee est en cours » (« n'est pas en cours »), « la dictee est possible » : combien de mots, et si c'est l'inverse. */
function etatDuMicro(flux: FluxTokens, i: number): { etat: ValeurVoix['etat']; mots: number; pas: boolean } | undefined {
  const dictee = estLeMot(flux.regarder(i), 'dictee');
  if ((!dictee && !estLeMot(flux.regarder(i), 'enregistrement')) || !estLeMot(flux.regarder(i + 1), 'est')) return undefined;
  const pas = estLeMot(flux.regarder(i + 2), 'pas'), nombre = pas ? 3 : 2;
  if (estLeMot(flux.regarder(i + nombre), 'en') && estLeMot(flux.regarder(i + nombre + 1), 'cours')) return { etat: dictee ? 'dicte' : 'enregistre', mots: nombre + 2, pas };
  return dictee && estLeMot(flux.regarder(i + nombre), 'possible') ? { etat: 'dicteePossible', mots: nombre + 1, pas } : undefined;
}

/** « son joue », « "fil" est remonte » (« n'est pas remonte ») commencent ici. */
export function commenceTestVoix(flux: FluxTokens, i: number): boolean {
  if (estLeMot(flux.regarder(i), 'son') && estLeMot(flux.regarder(i + 1), 'joue')) return true;
  if (etatDuMicro(flux, i) !== undefined) return true;
  if (flux.regarder(i).type !== 'CHAINE' || !estLeMot(flux.regarder(i + 1), 'est')) return false;
  return estLeMot(flux.regarder(i + 2), 'remonte') || (estLeMot(flux.regarder(i + 2), 'pas') && estLeMot(flux.regarder(i + 3), 'remonte'));
}

export function analyserTestVoix(flux: FluxTokens, deLaPersonne: boolean): Comparaison | undefined {
  const { ligne } = flux.actuel();
  const test = (gauche: ValeurVoix, pas = false): Comparaison => ({ type: 'Comparaison', gauche, operateur: pas ? 'faux' : 'vrai', seule: true, ligne });
  const micro = etatDuMicro(flux, 0);
  if (micro) {
    for (let i = 0; i < micro.mots; i++) flux.avancer();
    return test({ type: 'ValeurVoix', etat: micro.etat, ligne }, micro.pas);
  }
  if (commenceTestVoix(flux, 0)) {
    const debut = flux.avancer();
    flux.avancer();
    if (debut.type !== 'CHAINE') return test({ type: 'ValeurVoix', etat: 'sonJoue', ligne });
    const pas = estLeMot(flux.actuel(), 'pas');
    if (pas) flux.avancer();
    flux.avancer();
    return test({ type: 'ValeurVoix', etat: 'filRemonte', fil: debut.valeur, ligne }, pas);
  }
  if (!deLaPersonne || !suite(flux, 'micro', 'est')) return undefined;
  const pas = estLeMot(flux.regarder(2), 'pas');
  if (!estLeMot(flux.regarder(pas ? 3 : 2), 'coupe') || !viseLaConversation(flux)) return undefined;
  for (let i = 0; i < (pas ? 4 : 3); i++) flux.avancer();
  return test({ type: 'ValeurVoix', etat: 'microCoupe', ligne }, pas);
}
