/**
 * Le bloc « source » : une API qui existe déjà. Ses mots
 * (`adresse`, `jeton`, `enveloppe`…) ne sont des mots-clés qu'ici : le lexer
 * ne les connaît pas, le parseur les lit à leur place, comme pour `serveur`.
 */
import type { Token } from '../lexer/types.js';
import { FluxTokens } from './fluxTokens.js';
import { ErreurSyntaxique } from './erreurs.js';
import { normaliser } from '../lexer/motsCles.js';
import { chaqueLigne, analyserDonnee, estLeMot, analyserOperande } from './parser.js';
import { lireRouteEnDirect } from './voix.js';
import type { ActionDonnee, Expression, JetonSource, PlaceJeton, Qui, RegleSource, RouteSource, Source } from './ast.js';

const mot = (token: Token) => normaliser(token.original ?? token.valeur);
const ecrit = (token: Token) => token.original ?? token.valeur;

const LIGNES = 'adresse, session, enveloppe, erreur, entete, jeton, cache, en cache pendant, essais, delai, donnee, route';

/** « source "boutique" : », en haut du fichier. */
export function analyserSource(flux: FluxTokens): Source {
  const debut = flux.avancer();
  const nom = flux.attendre('CHAINE', undefined, 'le nom de la source entre guillemets').valeur;
  flux.attendre('PONCTUATION', ':', 'deux-points après le nom de la source');
  const source: Source = { type: 'Source', nom, session: false, entetes: [], donnees: [], routes: [], ligne: debut.ligne };

  chaqueLigne(flux, () => {
    const token = flux.actuel();
    const m = mot(token);
    switch (m) {
      case 'adresse':
        flux.avancer();
        // « adresse API » : une constante du projet, lue quand tous les fichiers sont réunis.
        if (flux.actuel().type === 'IDENTIFIANT') source.adresseConstante = flux.attendreNom("l'adresse de l'API").nom;
        else source.adresse = flux.attendre('CHAINE', undefined, "l'adresse de l'API entre guillemets, ou le nom d'une constante").valeur;
        break;
      case 'session':
        flux.avancer();
        if (!estLeMot(flux.actuel(), 'astratra')) {
          throw new ErreurSyntaxique('« session » est suivi de « astratra » : la connexion des packs Astratra (session astratra)', token.ligne);
        }
        flux.avancer();
        source.session = true;
        break;
      case 'enveloppe':
        flux.avancer();
        source.enveloppe = flux.attendre('CHAINE', undefined, 'le chemin de la valeur utile entre guillemets (enveloppe "data")').valeur;
        break;
      case 'erreur':
        flux.avancer();
        flux.attendre('MOT_CLE', 'dans', '« dans » suivi du chemin du message (erreur dans "message")');
        source.erreurDans = flux.attendre('CHAINE', undefined, 'le chemin du message entre guillemets').valeur;
        break;
      case 'entete': {
        flux.avancer();
        const nomEntete = flux.attendre('CHAINE', undefined, "le nom de l'en-tête entre guillemets").valeur;
        if (!estLeMot(flux.actuel(), 'vaut')) flux.attendre('IDENTIFIANT', 'vaut', '« vaut » suivi de la valeur (entete "Accept-Language" vaut "fr")');
        flux.avancer();
        const valeur = flux.attendre('CHAINE', undefined, "la valeur de l'en-tête entre guillemets").valeur;
        source.entetes.push({ nom: nomEntete, valeur, ligne: token.ligne });
        break;
      }
      case 'jeton':
        source.jeton = analyserJeton(flux);
        break;
      case 'cache':
        flux.avancer();
        source.cache = analyserDuree(flux, 'cache 5 minutes');
        break;
      case 'en':
        // « en cache pendant 30 minutes » : la passerelle du serveur garde les réponses, pour tout le monde.
        if (!estLeMot(flux.regarder(1), 'cache')) throw new ErreurSyntaxique(`« ${ecrit(token)} » n'est pas une ligne d'une source. Lignes possibles : ${LIGNES}.`, token.ligne);
        if (source.cacheServeur !== undefined) throw new ErreurSyntaxique('« en cache pendant » est déjà écrit pour cette source.', token.ligne);
        source.cacheServeur = lireEnCache(flux, 'en cache pendant 30 minutes');
        break;
      case 'delai':
        flux.avancer();
        source.delai = analyserDuree(flux, 'delai 10 secondes');
        break;
      case 'essais': {
        flux.avancer();
        source.essais = entier(flux, 'essais 2');
        break;
      }
      case 'donnee':
        source.donnees.push(analyserDonnee(flux, true));
        break;
      case 'route':
        source.routes.push(analyserRouteSource(flux));
        break;
      default:
        throw new ErreurSyntaxique(`« ${ecrit(token)} » n'est pas une ligne d'une source. Lignes possibles : ${LIGNES}.`, token.ligne);
    }
  });
  return source;
}

function entier(flux: FluxTokens, exemple: string): number {
  const token = flux.attendre('NOMBRE', undefined, `un nombre entier (${exemple})`);
  const n = Number(token.valeur);
  if (!Number.isInteger(n) || n < 0) {
    throw new ErreurSyntaxique(`un nombre entier est attendu (${exemple}), mais « ${token.valeur} » a été trouvé`, token.ligne);
  }
  return n;
}

/** Les unités d'une durée, en secondes : un mois compte 30 jours, une année 365. */
const SECONDES: Record<string, number> = {
  seconde: 1, secondes: 1, minute: 60, minutes: 60, heure: 3600, heures: 3600, jour: 86_400, jours: 86_400,
  semaine: 604_800, semaines: 604_800, mois: 2_592_000, an: 31_536_000, ans: 31_536_000, annee: 31_536_000, annees: 31_536_000,
};

/** « 5 minutes », « 30 secondes », « 2 heures », « 3 jours », « 1 an » : en secondes. */
function analyserDuree(flux: FluxTokens, exemple: string): number {
  const n = entier(flux, exemple);
  const unite = flux.actuel();
  const f = SECONDES[mot(unite)];
  if (f === undefined) {
    throw new ErreurSyntaxique(`une durée s'écrit avec un nombre entier et une unité : ${exemple} (secondes, minutes, heures, jours, semaines, mois ou ans)`, unite.ligne);
  }
  flux.avancer();
  return n * f;
}

/** « en cache pendant 5 minutes » (le flux est sur « en ») : la durée en secondes, au moins une seconde. */
export function lireEnCache(flux: FluxTokens, exemple: string): number {
  const debut = flux.avancer();
  flux.avancer();
  if (!estLeMot(flux.actuel(), 'pendant')) throw new ErreurSyntaxique(`on écrit la durée après « pendant » : ${exemple}`, debut.ligne);
  flux.avancer();
  const secondes = analyserDuree(flux, exemple);
  if (secondes <= 0) throw new ErreurSyntaxique(`une réponse se garde au moins une seconde : ${exemple}`, debut.ligne);
  return secondes;
}

/** « jeton public "…" » ou « jeton secret depuis l'environnement "NOM" », puis où le mettre. */
export function analyserJeton(flux: FluxTokens): JetonSource {
  const debut = flux.avancer();
  const genreToken = flux.actuel();
  const genre = mot(genreToken);
  let valeur: string;
  if (genre === 'public') {
    flux.avancer();
    valeur = flux.attendre('CHAINE', undefined, 'le jeton public entre guillemets (jeton public "pk_…")').valeur;
  } else if (genre === 'secret') {
    flux.avancer();
    // Un secret ne s'écrit jamais : seulement le nom de sa variable d'environnement.
    if (flux.verifier('CHAINE')) {
      throw new ErreurSyntaxique(
        `un jeton secret ne s'écrit jamais dans le fichier. Écrivez son nom : jeton secret depuis l'environnement "NOM_DE_LA_VARIABLE", et mettez la valeur dans le fichier .env du serveur.`,
        debut.ligne,
      );
    }
    if (!estLeMot(flux.actuel(), 'depuis')) flux.attendre('IDENTIFIANT', 'depuis', `« depuis l'environnement "NOM" » après « jeton secret »`);
    flux.avancer();
    if (!estLeMot(flux.actuel(), 'environnement')) flux.attendre('IDENTIFIANT', 'environnement', `« environnement » après « depuis » (depuis l'environnement "NOM")`);
    flux.avancer();
    valeur = flux.attendre('CHAINE', undefined, "le nom de la variable d'environnement entre guillemets").valeur;
  } else {
    throw new ErreurSyntaxique(
      `après « jeton », écrivez « public "…" » (valeur faite pour être vue) ou « secret depuis l'environnement "NOM" » ; « ${ecrit(genreToken)} » a été trouvé`,
      genreToken.ligne,
    );
  }
  let place: PlaceJeton = { genre: 'autorisation' };
  if (flux.accepter('MOT_CLE', 'dans')) {
    const lieu = flux.actuel();
    const m = mot(lieu);
    if (m !== 'entete' && m !== 'parametre') {
      throw new ErreurSyntaxique(`« dans » est suivi de « entete "X" » ou de « parametre "key" » ; « ${ecrit(lieu)} » a été trouvé`, lieu.ligne);
    }
    flux.avancer();
    place = { genre: m, nom: flux.attendre('CHAINE', undefined, `le nom de l'${m === 'entete' ? 'en-tête' : 'paramètre'} entre guillemets`).valeur };
  }
  return { genre: genre as 'public' | 'secret', valeur, place, ligne: debut.ligne };
}

const QUI: Record<string, Qui> = {
  'tout monde': 'tout_le_monde',
  connecte: 'connecte',
  'utilisateur connecte': 'connecte',
  'seul admin': 'admin',
  admin: 'admin',
};
const ACTIONS: ActionDonnee[] = ['lire', 'creer', 'modifier', 'supprimer'];

function analyserRouteSource(flux: FluxTokens): RouteSource {
  const debut = flux.avancer();
  const adresse = flux.attendre('CHAINE', undefined, "l'adresse de la route entre guillemets").valeur;
  flux.attendre('PONCTUATION', ':', 'deux-points après l\'adresse de la route');
  const regles: RegleSource[] = [];
  let direct = false;
  chaqueLigne(flux, () => {
    if (lireRouteEnDirect(flux)) direct = true;
    else regles.push(analyserRegleSource(flux));
  });
  const videTout = regles.find((r) => r.tout), unSeul = regles.find((r) => r.action === 'supprimer' && !r.tout);
  if (videTout && unSeul) throw new ErreurSyntaxique(`la route « ${adresse} » supprime tout et supprime « ${unSeul.donnee} » : une seule adresse ne peut pas dire les deux. Écrivez l'élément sous sa route : route "${adresse.replace(/\/+$/, '')}/:id" : puis supprimer ${unSeul.donnee}.`, Math.max(videTout.ligne, unSeul.ligne));
  if (direct && regles.length > 0) throw new ErreurSyntaxique(`la route « ${adresse} » ouvre une conversation (« parler en direct ») : elle ne lit et n'écrit rien d'autre. Déclarez une autre route pour le reste.`, debut.ligne);
  return { type: 'RouteSource', adresse, regles, ...(direct ? { direct: true as const } : {}), ligne: debut.ligne };
}

/** « [tout le monde peut] lire une liste de produit dans "products" ». */
function analyserRegleSource(flux: FluxTokens): RegleSource {
  const debut = flux.actuel();
  // Un « peut » sur la même ligne : les mots d'avant disent qui.
  let qui: Qui | undefined;
  let i = 0;
  while (!['FIN_LIGNE', 'FIN_FICHIER', 'INDENT', 'DEDENT'].includes(flux.regarder(i).type) && !estLeMot(flux.regarder(i), 'peut')) i++;
  if (estLeMot(flux.regarder(i), 'peut')) {
    const mots: string[] = [];
    while (!estLeMot(flux.actuel(), 'peut')) mots.push(mot(flux.avancer()));
    qui = QUI[mots.join(' ')];
    if (!qui) {
      throw new ErreurSyntaxique(`qui peut agir ? Écrivez « tout le monde », « connecte » ou « seul admin », puis « peut … »`, debut.ligne);
    }
    flux.avancer();
  }
  const verbe = flux.avancer();
  const action = mot(verbe) as ActionDonnee;
  if (!ACTIONS.includes(action)) {
    throw new ErreurSyntaxique(`« ${ecrit(verbe)} » n'est pas une action. Actions possibles : ${ACTIONS.join(', ')}.`, verbe.ligne);
  }
  // « supprimer tout » : la route vide la liste ; l'élément se supprime par une autre route (« souvenirs/:id »).
  if (action === 'supprimer' && estLeMot(flux.actuel(), 'tout')) {
    flux.avancer();
    return { type: 'RegleSource', qui, action, liste: false, donnee: '', tout: true, dans: undefined, ligne: debut.ligne };
  }
  const liste = estLeMot(flux.actuel(), 'liste');
  if (liste) flux.avancer();
  const { nom: donnee } = flux.attendreNom('le nom de la donnée');
  let remplacement = false;
  if (flux.verifier('MOT_CLE', 'par')) {
    flux.avancer();
    if (!estLeMot(flux.actuel(), 'remplacement') || action !== 'modifier') {
      throw new ErreurSyntaxique('« par remplacement » ne suit que « modifier » (modifier produit par remplacement)', verbe.ligne);
    }
    flux.avancer();
    remplacement = true;
  }
  let dans: string | undefined;
  if (flux.accepter('MOT_CLE', 'dans')) dans = flux.attendre('CHAINE', undefined, 'le chemin de la valeur dans la réponse, entre guillemets').valeur;
  // « et rend un son », « et rend une image » ou « et rend un fichier » : réponse binaire (les octets et leur type sont gardés).
  let rend: 'son' | 'image' | 'fichier' | undefined;
  if (estLeMot(flux.actuel(), 'et') && estLeMot(flux.regarder(1), 'rend')) flux.avancer();
  let suite: string | undefined;
  if (estLeMot(flux.actuel(), 'rend') && estLeMot(flux.regarder(1), 'suite')) {
    // « et rend une suite de evenement » : la réponse arrive peu à peu, une fiche après l'autre.
    flux.avancer();
    flux.avancer();
    suite = flux.attendreNom('la donnée de chaque ligne reçue : creer question et rend une suite de evenement').nom;
    if (action !== 'creer') throw new ErreurSyntaxique(`« et rend une suite de ${suite} » suit « creer » : la page envoie, puis reçoit la réponse peu à peu (creer question et rend une suite de ${suite})`, verbe.ligne);
  }
  if (estLeMot(flux.actuel(), 'rend')) {
    const tokenRend = flux.avancer();
    const sorte = mot(flux.actuel());
    if (sorte !== 'son' && sorte !== 'image' && sorte !== 'fichier') {
      throw new ErreurSyntaxique(
        `après « rend », écrivez « un son », « une image », « un fichier » ou « une suite de … » ; « ${ecrit(flux.actuel())} » a été trouvé`,
        tokenRend.ligne,
      );
    }
    flux.avancer();
    rend = sorte;
  }
  return { type: 'RegleSource', qui, action, liste, donnee, ...(remplacement ? { remplacement } : {}), dans, ...(rend ? { rend } : {}), ...(suite !== undefined ? { suite } : {}), ligne: debut.ligne };
}

/**
 * Après l'adresse d'une requête : « de la source "boutique" » (les articles
 * sont ignorés) puis « filtrant par categorie = "robes" et page = 2 ».
 */
/** « de la source "boutique" » seule (pour supprimer et modifier). */
export function analyserSourceSeule(flux: FluxTokens): string | undefined {
  if (estLeMot(flux.actuel(), 'source') && flux.regarder(1).type === 'CHAINE') {
    flux.avancer();
    return flux.avancer().valeur;
  }
  return undefined;
}

export function analyserClausesRequete(flux: FluxTokens): { source?: string; serveur?: string; filtrant?: { cle: string; valeur: Expression }[] } {
  const clauses: { source?: string; serveur?: string; filtrant?: { cle: string; valeur: Expression }[] } = {};
  if (estLeMot(flux.actuel(), 'source') && flux.regarder(1).type === 'CHAINE') {
    flux.avancer();
    clauses.source = flux.avancer().valeur;
  } else if (estLeMot(flux.actuel(), 'serveur') && flux.regarder(1).type === 'CHAINE') {
    // « du serveur "catalogue" » : facultatif, le service qui a la route (vérifié à la compilation).
    flux.avancer();
    clauses.serveur = flux.avancer().valeur;
  }
  if (estLeMot(flux.actuel(), 'filtrant')) {
    flux.avancer();
    flux.attendre('MOT_CLE', 'par', '« par » après « filtrant » (filtrant par categorie = "robes")');
    clauses.filtrant = [];
    do {
      // Les noms de l'API : un mot réservé du langage (« page », « date », « mode »…) y est un nom comme un autre.
      const jeton = flux.actuel();
      const reserve = jeton.type === 'MOT_CLE' && flux.regarder(1).type === 'PONCTUATION' && flux.regarder(1).valeur === '=';
      const cle = reserve ? (flux.avancer(), jeton.original ?? jeton.valeur) : flux.attendreNom('le nom du paramètre').nom;
      flux.attendre('PONCTUATION', '=', '« = » entre le paramètre et sa valeur (filtrant par categorie = "robes")');
      clauses.filtrant.push({ cle, valeur: analyserOperande(flux) });
    } while (flux.accepter('MOT_CLE', 'et'));
  }
  return clauses;
}
