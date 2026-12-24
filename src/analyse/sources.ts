/**
 * Les vérifications des blocs « source » : l'adresse,
 * les doublons, la session, les jetons (un secret ne part jamais dans le
 * navigateur), les données et les routes.
 */
import type { ActionDonnee, DeclarationVariable, Donnee, InstructionServeur, MorceauAdresse, Modification, RegleSource, Requete, RouteSource, Serveur, Source, Suppression } from '../parser/ast.js';
import { listeDe, type TypeValeur } from './types.js';
import type { Diagnostic } from './erreurs.js';
import { proposerNom } from './suggestions.js';

/** Ce que l'analyse retient de chaque source, pour vérifier les requêtes qui la visent. */
export interface InfoSource {
  source: Source;
  /** Le nom d'une donnée de la source → la clé sous laquelle l'analyse la connaît. */
  cles: Map<string, string>;
}

/** Les noms d'en-tête qui identifient : leur valeur écrite voyagerait jusqu'au navigateur. */
const ENTETES_IDENTIFICATION = /^(authorization|cookie|proxy-authorization|x-api-key|x-auth-token|x-access-token|api-key|apikey|x-csrf-token)$/i;

/** Les formes de secrets qui se reconnaissent : une aide, pas une garantie. */
const FORMES_DE_SECRET: RegExp[] = [
  /\bsk_(live|test)_/i,
  /\bsk-[A-Za-z0-9]{16,}/,
  /\bghp_[A-Za-z0-9]{20,}/,
  /\bgithub_pat_/,
  /\bxox[abprs]-/,
  /\bAKIA[0-9A-Z]{12,}/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\brk_live_/,
];

export const ressembleAUnSecret = (valeur: string): boolean => FORMES_DE_SECRET.some((forme) => forme.test(valeur));

/** Le chemin d'une route sans barre au début : « /api/shop » et « api/shop » sont la même. */
export const cheminSource = (adresse: string): string => adresse.replace(/^\/+/, '').replace(/\/+$/, '');

/** Une partie de route qui attend une valeur : « :organisation » dans « organisations/:organisation/problemes ». */
const ATTEND_UNE_VALEUR = /^:[\p{L}_][\p{L}\p{N}_]*$/u;

/** La place d'une valeur « {…} » dans la forme d'une adresse : un caractère qu'aucune adresse ne contient. */
const VALEUR = '\u0001';

/** L'adresse découpée entre ses barres, sans les paramètres après « ? », chaque « {…} » devenu VALEUR. */
const partiesDe = (adresse: string, morceaux?: MorceauAdresse[]): string[] =>
  cheminSource((morceaux ? morceaux.map((m) => ('texte' in m ? m.texte : VALEUR)).join('') : adresse).split('?')[0]!).split('/');

/** « a/:x » et « a/:y » sont la même route : le nom de la valeur ne change rien à l'adresse. */
export const formeDeRoute = (adresse: string): string => partiesDe(adresse).map((p) => (p.startsWith(':') ? ':' : p)).join('/');

/**
 * Deux routes peuvent convenir à la même adresse (« projets/:id » et « projets/miens ») : celle qui est écrite en entier
 * passe d'abord, en lisant de gauche à droite. Le compilateur et la passerelle du serveur suivent le même ordre. Les
 * adresses de longueurs différentes ne se gênent jamais : elles sont rangées à part, pour que le tri soit sûr.
 */
export function comparerRoutes(a: string, b: string): number {
  const [pa, pb] = [partiesDe(a), partiesDe(b)];
  if (pa.length !== pb.length) return pa.length - pb.length;
  for (let i = 0; i < pa.length; i++) {
    const ecart = Number(pa[i]!.startsWith(':')) - Number(pb[i]!.startsWith(':'));
    if (ecart !== 0) return ecart;
  }
  return 0;
}

/** Les champs « depuis "…" » d'une source : le nom simplifié qu'emploient les pages → celui de l'API. */
export const nomsDansLApi = (source: Source): Map<string, string> =>
  new Map(source.donnees.flatMap((d) => d.champs.flatMap((c) => (c.depuis !== undefined ? [[nomDansLaPage(c.nom), c.depuis] as const] : []))));

/**
 * « horodatage : texte depuis "le" » : un nom de l'API et un nom des pages vont ensemble dans toute la source, car une fiche
 * envoyée peut en contenir une autre. Deux noms pour un, dans un sens ou dans l'autre, perdraient une valeur sans le dire.
 */
function verifierNomsDeLApi(source: Source, erreur: (message: string, ligne: number) => void): void {
  if (nomsDansLApi(source).size === 0) return;
  type Vu = { nom: string; api: string; donnee: string; depuis: boolean };
  const parApi = new Map<string, Vu>();
  const parNom = new Map<string, Vu>();
  for (const donnee of source.donnees) {
    const dedans = new Map<string, Vu>();
    for (const champ of donnee.champs) {
      const vu: Vu = { nom: champ.nom, api: champ.depuis ?? champ.nom, donnee: donnee.nom, depuis: champ.depuis !== undefined };
      const jumeau = dedans.get(vu.api);
      const autreNom = parApi.get(vu.api);
      const autreApi = parNom.get(nomDansLaPage(vu.nom));
      if (jumeau && (jumeau.depuis || vu.depuis)) {
        erreur(`dans la donnée « ${donnee.nom} », « ${jumeau.nom} » et « ${vu.nom} » viennent tous les deux de « ${vu.api} » : un champ de l'API n'a qu'un nom. Gardez l'un des deux.`, champ.ligne);
      } else if (autreNom && nomDansLaPage(autreNom.nom) !== nomDansLaPage(vu.nom) && (autreNom.depuis || vu.depuis)) {
        erreur(`« ${vu.api} », un champ de l'API, s'appelle « ${autreNom.nom} » dans la donnée « ${autreNom.donnee} » et « ${vu.nom} » dans « ${donnee.nom} » : donnez-lui le même nom dans toute la source.`, champ.ligne);
      } else if (autreApi && autreApi.api !== vu.api && (autreApi.depuis || vu.depuis)) {
        erreur(`« ${vu.nom} » vient de « ${autreApi.api} » dans la donnée « ${autreApi.donnee} », et de « ${vu.api} » dans « ${donnee.nom} » : choisissez un autre nom pour l'un des deux.`, champ.ligne);
      }
      dedans.set(vu.api, vu);
      if (!autreNom) parApi.set(vu.api, vu);
      if (!autreApi) parNom.set(nomDansLaPage(vu.nom), vu);
    }
  }
}

/** Le nom d'un champ dans une application : ni majuscule ni accent (elements.ts, sans l'importer : il dépend du parser). */
const sansMajuscules = (nom: string): string => nom.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Le même, sans soulignés ni espaces : « machine_visee » → machineVisee, comme `camel` (noms.ts, qui dépend du parser). */
export const nomDansLaPage = (nom: string): string => sansMajuscules(nom).split(/[^a-z0-9]+/).filter(Boolean).map((m, i) => (i === 0 ? m : m.charAt(0).toUpperCase() + m.slice(1))).join('');

/**
 * Fusionne les blocs « source » portant le même nom (dans un fichier ou répartis dans plusieurs fichiers).
 * Les réglages uniques s'écrivent une fois (ou deux fois avec exactement la même valeur) ; deux valeurs
 * différentes donnent une erreur citant les deux lignes. Les données, les routes et les en-têtes s'ajoutent.
 */
export function fusionnerSources(sources: Source[], diagnostics: Diagnostic[]): Source[] {
  const erreur = (message: string, ligne: number) => diagnostics.push({ gravite: 'erreur', message, ligne });
  const fusionnees: Source[] = [];
  const parNom = new Map<string, { source: Source; lignes: Map<string, number> }>();
  const memeJeton = (a: NonNullable<Source['jeton']>, b: NonNullable<Source['jeton']>) =>
    a.genre === b.genre
    && a.valeur === b.valeur
    && a.place.genre === b.place.genre
    && (a.place.genre === 'autorisation' || (b.place.genre !== 'autorisation' && a.place.nom === b.place.nom));

  for (const source of sources) {
    const deja = parNom.get(source.nom);
    if (!deja) {
      const copie: Source = {
        ...source,
        entetes: [...source.entetes],
        donnees: [...source.donnees],
        routes: [...source.routes],
      };
      const lignes = new Map<string, number>();
      if (copie.adresse !== undefined) lignes.set('adresse', source.ligne);
      if (copie.enveloppe !== undefined) lignes.set('enveloppe', source.ligne);
      if (copie.erreurDans !== undefined) lignes.set('erreur dans', source.ligne);
      if (copie.jeton !== undefined) lignes.set('jeton', source.ligne);
      if (copie.cache !== undefined) lignes.set('cache', source.ligne);
      if (copie.cacheServeur !== undefined) lignes.set('en cache pendant', source.ligne);
      if (copie.delai !== undefined) lignes.set('delai', source.ligne);
      if (copie.essais !== undefined) lignes.set('essais', source.ligne);
      parNom.set(source.nom, { source: copie, lignes });
      fusionnees.push(copie);
      continue;
    }

    const cible = deja.source;
    const { lignes } = deja;
    const regler = <K extends 'adresse' | 'enveloppe' | 'erreurDans' | 'jeton' | 'cache' | 'cacheServeur' | 'delai' | 'essais'>(
      cle: K,
      libelle: string,
      egal: (a: NonNullable<Source[K]>, b: NonNullable<Source[K]>) => boolean = (a, b) => a === b,
    ) => {
      const nouveau = source[cle];
      if (nouveau === undefined) return;
      const ancien = cible[cle];
      if (ancien === undefined) {
        cible[cle] = nouveau;
        lignes.set(libelle, source.ligne);
      } else if (!egal(ancien as NonNullable<Source[K]>, nouveau as NonNullable<Source[K]>)) {
        const l1 = lignes.get(libelle) ?? cible.ligne;
        erreur(
          `la source « ${source.nom} » définit « ${libelle} » deux fois avec des valeurs différentes (ligne ${l1} et ligne ${source.ligne}). Gardez une seule valeur.`,
          source.ligne,
        );
      }
    };

    regler('adresse', 'adresse');
    regler('enveloppe', 'enveloppe');
    regler('erreurDans', 'erreur dans');
    regler('jeton', 'jeton', memeJeton);
    regler('cache', 'cache');
    regler('cacheServeur', 'en cache pendant');
    regler('delai', 'delai');
    regler('essais', 'essais');
    if (source.session) cible.session = true;

    for (const entete of source.entetes) {
      const existant = cible.entetes.find((e) => e.nom.toLowerCase() === entete.nom.toLowerCase());
      if (!existant) {
        cible.entetes.push(entete);
      } else if (existant.valeur !== entete.valeur) {
        erreur(
          `la source « ${source.nom} » définit l’en-tête « ${entete.nom} » deux fois avec des valeurs différentes (ligne ${existant.ligne} et ligne ${entete.ligne}). Gardez une seule valeur.`,
          entete.ligne,
        );
      }
    }
    cible.donnees.push(...source.donnees);
    cible.routes.push(...source.routes);
  }
  return fusionnees;
}

/** « adresse API » : la valeur de la constante du haut du fichier, « {AUTRE}/v1 » compris. */
export function lireAdressesConstantes(sources: Source[], declarees: DeclarationVariable[], diagnostics: Diagnostic[]): void {
  const erreur = (message: string, ligne: number) => diagnostics.push({ gravite: 'erreur', message, ligne });
  const constantes = new Map(declarees.filter((d) => d.constante).map((d) => [d.nom, d.valeur]));
  const texte = (nom: string, dessus: string[]): string | undefined => {
    const valeur = constantes.get(nom);
    if (valeur?.type !== 'Chaine' || dessus.includes(nom)) return undefined;
    const parties = valeur.parties.map((p) => (p.type === 'texte' ? p.valeur : p.type === 'variable' ? texte(p.valeur, [...dessus, nom]) : undefined));
    return parties.includes(undefined) ? undefined : parties.join('');
  };
  for (const source of sources) {
    const nom = source.adresseConstante;
    if (nom === undefined) continue;
    source.adresse = texte(nom, []);
    if (source.adresse !== undefined) continue;
    // L'erreur suffit : pas de seconde sur l'adresse qui manque.
    source.adresse = '';
    if (constantes.has(nom)) erreur(`l'adresse de la source « ${source.nom} » est la constante « ${nom} », qui n'est pas un texte écrit : donnez-lui une adresse entre guillemets (constante ${nom} = "https://…").`, source.ligne);
    else erreur(`l'adresse de la source « ${source.nom} » est « ${nom} », qui n'est pas une constante du projet. Une source garde la même adresse : écrivez-la entre guillemets, ou en haut du fichier avec constante ${nom} = "https://…".`, source.ligne);
  }
}

export function analyserSources(sources: Source[], serveurs: Serveur[], diagnostics: Diagnostic[]): void {
  const erreur = (message: string, ligne: number) => diagnostics.push({ gravite: 'erreur', message, ligne });
  const avertissement = (message: string, ligne: number) => diagnostics.push({ gravite: 'avertissement', message, ligne });

  const quiDonneLaSession: Source[] = [];
  for (const source of sources) {
    if (source.session) quiDonneLaSession.push(source);

    if (source.adresse !== undefined && /\{[^}]*\}/.test(source.adresse)) {
      erreur(`l'adresse de la source « ${source.nom} » est fixe : ${/\{[^}]*\}/.exec(source.adresse)![0]} n'y serait pas remplacé. Mettez la valeur dans l'adresse de la requête : envoyer requete vers "…/{valeur}/…" de la source "${source.nom}".`, source.ligne);
    }
    if (source.adresse === undefined) {
      erreur(`la source « ${source.nom} » n'a pas d'adresse. Écrivez adresse "https://…".`, source.ligne);
    }

    // Les données et leurs champs.
    const donnees = new Map<string, Donnee>();
    for (const donnee of source.donnees) {
      if (donnees.has(donnee.nom)) erreur(`la donnée « ${donnee.nom} » est déjà déclarée dans la source « ${source.nom} » (ligne ${donnees.get(donnee.nom)!.ligne}).`, donnee.ligne);
      donnees.set(donnee.nom, donnee);
      const champs = new Set<string>();
      for (const champ of donnee.champs) {
        let t = champ.type;
        while (t.genre === 'liste') t = t.de;
        if (t.genre === 'donnee' && !source.donnees.some((d) => d.nom === t.nom || d.cle === t.nom)) {
          erreur(`le champ « ${champ.nom} » parle de « ${t.nom} », qui n'est ni un type (texte, nombre, booleen, date, dictionnaire) ni une donnée de la source « ${source.nom} ». Données : ${source.donnees.map((d) => d.nom).join(', ')}.`, champ.ligne);
        }
        if (champs.has(champ.nom)) erreur(`le champ « ${champ.nom} » est déjà déclaré dans la donnée « ${donnee.nom} ».`, champ.ligne);
        champs.add(champ.nom);
        // Dans une application, un champ perd ses majuscules : deux champs d'une même donnée doivent rester deux noms.
        const pareil = [...champs].find((autre) => autre !== champ.nom && sansMajuscules(autre) === sansMajuscules(champ.nom));
        if (pareil !== undefined) erreur(`dans la donnée « ${donnee.nom} », « ${pareil} » et « ${champ.nom} » ne se distinguent que par leurs majuscules : pour Humalis, c'est le même nom. Déclarez seulement celui que vos pages lisent.`, champ.ligne);
      }
    }

    verifierNomsDeLApi(source, erreur);

    // Les en-têtes fixes sont publics.
    for (const entete of source.entetes) {
      if (ENTETES_IDENTIFICATION.test(entete.nom)) {
        erreur(
          `un en-tête « ${entete.nom} » avec une valeur écrite voyagerait jusqu'au navigateur : déclarez un jeton (jeton public "…" ou jeton secret depuis l'environnement "…").`,
          entete.ligne,
        );
      } else if (ressembleAUnSecret(entete.valeur)) {
        erreur(`la valeur de l'en-tête « ${entete.nom} » ressemble à un secret : elle serait lisible par tout le monde.`, entete.ligne);
      }
    }

    // Les jetons.
    const jeton = source.jeton;
    if (jeton?.genre === 'public' && ressembleAUnSecret(jeton.valeur)) {
      erreur(
        `cette valeur ressemble à un secret : elle serait lisible par tout le monde. Un jeton public est fait pour être vu ; pour un secret, écrivez jeton secret depuis l'environnement "NOM".`,
        jeton.ligne,
      );
    }
    if (jeton?.genre === 'secret') {
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(jeton.valeur)) {
        erreur(
          `« ${jeton.valeur} » n'est pas un nom de variable d'environnement (lettres, chiffres et _, comme METEO_CLE). La valeur du secret ne s'écrit jamais ici.`,
          jeton.ligne,
        );
      }
      if (serveurs.length === 0) {
        erreur(
          `la source « ${source.nom} » a un jeton secret, qui ne peut pas partir dans le navigateur. Ajoutez un bloc serveur "…" : il fera l'appel à la place du navigateur.`,
          jeton.ligne,
        );
      }
    }

    // « en cache pendant … » : la passerelle du serveur garde les réponses ; seule une source à jeton secret y passe.
    if (source.cacheServeur !== undefined && jeton?.genre !== 'secret') {
      erreur(
        `« en cache pendant » garde les réponses dans la passerelle du serveur, mais la source « ${source.nom} » est appelée par la page elle-même. Pour garder ses réponses dans la page, écrivez « cache 5 minutes » ; pour passer par le serveur, donnez-lui un jeton secret.`,
        source.ligne,
      );
    }

    // Les routes.
    const adresses = new Map<string, RouteSource>();
    for (const route of source.routes) {
      verifierAdresseDeRoute(source, route, erreur);
      const deja = adresses.get(formeDeRoute(route.adresse));
      if (deja) erreur(`la route « ${route.adresse} » est déjà déclarée dans la source « ${source.nom} » (ligne ${deja.ligne}).`, route.ligne);
      adresses.set(formeDeRoute(route.adresse), route);
      for (const regle of route.regles) {
        if (!regle.tout && !donnees.has(regle.donnee)) {
          erreur(
            `la donnée « ${regle.donnee} » n'existe pas dans la source « ${source.nom} ». Données : ${[...donnees.keys()].join(', ') || 'aucune'}.${proposerNom(regle.donnee, donnees.keys())}`,
            regle.ligne,
          );
        }
        if (regle.suite !== undefined && !donnees.has(regle.suite)) {
          erreur(`« rend une suite de ${regle.suite} » : la donnée « ${regle.suite} » n'existe pas dans la source « ${source.nom} ». Données : ${[...donnees.keys()].join(', ')}.${proposerNom(regle.suite, donnees.keys())}`, regle.ligne);
        }
        if (regle.qui !== undefined && jeton?.genre !== 'secret') {
          erreur(
            `« qui peut » n'a de sens que pour une source à jeton secret, où le serveur Humalis est la porte. Pour « ${source.nom} », c'est l'API qui décide qui peut.`,
            regle.ligne,
          );
        }
        if (regle.qui === undefined && jeton?.genre === 'secret') {
          erreur(
            `la route « ${route.adresse} » passe par le serveur (jeton secret) : écrivez qui peut l'appeler (tout le monde peut …, connecte peut …, seul admin peut …).`,
            regle.ligne,
          );
        }
      }
    }
  }

  if (quiDonneLaSession.length > 1) {
    for (const source of quiDonneLaSession.slice(1)) {
      erreur(`une seule source peut donner la session ; « ${quiDonneLaSession[0].nom} » et « ${source.nom} » le demandent.`, source.ligne);
    }
  }
  if (quiDonneLaSession.length > 0 && serveurs.length > 0) {
    erreur(`la source « ${quiDonneLaSession[0].nom} » donne la session, mais le serveur « ${serveurs[0].nom} » la donne déjà : une seule des deux.`, quiDonneLaSession[0].ligne);
  }
  for (const source of sources) {
    if (source.jeton?.genre === 'public' && source.adresse?.startsWith('http://') && !/^http:\/\/(localhost|127\.0\.0\.1|\[::1\])/.test(source.adresse)) {
      avertissement(`la source « ${source.nom} » envoie un jeton en clair (adresse en http://) : utilisez https://.`, source.ligne);
    }
  }

  // « vider le cache de "x" » : une route de son serveur (vérifiée avec elle), sinon une source en cache.
  const parNom = new Map(sources.map((s) => [s.nom, s]));
  const parcourir = (corps: InstructionServeur[], routes: Set<string>): void => {
    for (const i of corps) {
      if (i.type === 'SiServeur') {
        parcourir(i.alors, routes);
        parcourir(i.sinon, routes);
      } else if (i.type === 'PourChaqueServeur') parcourir(i.corps, routes);
      else if (i.type === 'ViderCache' && !routes.has(i.cible.replace(/^\/+/, ''))) {
        const source = parNom.get(i.cible);
        if (!source) erreur(`« vider le cache de "${i.cible}" » : aucune route ni source ne s'appelle « ${i.cible} ».${proposerNom(i.cible, [...routes, ...parNom.keys()])}`, i.ligne);
        else if (source.cacheServeur === undefined) erreur(`la source « ${i.cible} » n'est pas en cache : écrivez « en cache pendant 30 minutes » dans la source, ou retirez « vider le cache ».`, i.ligne);
      }
    }
  };
  for (const serveur of serveurs) {
    const routes = new Set(serveur.routes.map((r) => r.adresse.replace(/^\/+/, '')));
    for (const route of serveur.routes) {
      for (const action of route.actions ?? []) parcourir(action.corps, routes);
      if (route.apresPaiement) parcourir(route.apresPaiement.corps, routes);
      if (route.apresCreation?.corps) parcourir(route.apresCreation.corps, routes);
      if (route.apresModification) parcourir(route.apresModification.corps, routes);
    }
    for (const tache of serveur.taches ?? []) parcourir(tache.corps, routes);
    for (const receveur of serveur.receveurs ?? []) parcourir(receveur.corps, routes);
  }
}

/**
 * Pour chaque source, la clé de ses données dans l'analyse : le nom lui-même,
 * ou « source.nom » si un serveur (ou une autre source) a déjà une donnée de ce nom.
 */
export function indexerSources(sources: Source[], donneesConnues: Map<string, Donnee>): Map<string, InfoSource> {
  const infos = new Map<string, InfoSource>();
  for (const source of sources) {
    if (infos.has(source.nom)) continue;
    const cles = new Map<string, string>();
    for (const donnee of source.donnees) {
      // Une donnée qui porte le nom d'une autre (d'un serveur ou d'une autre source) est connue sous « source_donnee ».
      const cle = donneesConnues.has(donnee.nom) ? `${source.nom}_${donnee.nom}`.replace(/[^A-Za-z0-9_]/g, '_') : donnee.nom;
      donneesConnues.set(cle, donnee);
      donnee.cle = cle;
      cles.set(donnee.nom, cle);
    }
    // Un champ qui est une autre donnée de la source la désigne par sa clé.
    const versLaCle = (type: import('../parser/ast.js').TypeChamp): void => {
      if (type.genre === 'liste') versLaCle(type.de);
      else if (type.genre === 'date') type.instant = true;
      else if (type.genre === 'fiche') type.champs.forEach((champ) => versLaCle(champ.type));
      else if (type.genre === 'donnee') type.nom = cles.get(type.nom) ?? type.nom;
    };
    for (const donnee of source.donnees) for (const champ of donnee.champs) versLaCle(champ.type);
    infos.set(source.nom, { source, cles });
  }
  return infos;
}

/** « route "projets/:projet/problemes" » : une valeur s'y nomme avec deux-points, chaque nom une seule fois. */
function verifierAdresseDeRoute(source: Source, route: RouteSource, erreur: (message: string, ligne: number) => void): void {
  const accolade = /\{\s*([^}]*?)\s*\}/.exec(route.adresse);
  if (accolade) {
    const nom = accolade[1]!.split('.')[0]!.replace(/[^\p{L}\p{N}_]/gu, '') || 'valeur';
    erreur(`la route « ${route.adresse} » de la source « ${source.nom} » : dans une route, une valeur se nomme avec deux-points, entre deux barres. Écrivez :${nom} à la place de ${accolade[0]}.`, route.ligne);
    return;
  }
  const noms = partiesDe(route.adresse).filter((p) => p.startsWith(':'));
  for (const [i, nom] of noms.entries()) {
    if (!ATTEND_UNE_VALEUR.test(nom)) erreur(`la route « ${route.adresse} » de la source « ${source.nom} » : « ${nom} » n'est pas un nom de valeur (une lettre, puis des lettres, des chiffres et _, comme :organisation).`, route.ligne);
    else if (noms.indexOf(nom) !== i) erreur(`la route « ${route.adresse} » de la source « ${source.nom} » nomme deux fois « ${nom} » : donnez un autre nom à la seconde valeur.`, route.ligne);
  }
}

/**
 * La route d'une source qui porte cette adresse. « organisations/{organisation}/problemes » va avec la route
 * « organisations/:organisation/problemes » : une valeur ne prend que la place d'une partie qui en attend une.
 */
export function routeDeSource(source: Source, adresse: string, morceaux?: MorceauAdresse[]): RouteSource | undefined {
  const parties = partiesDe(adresse, morceaux);
  const convient = (route: RouteSource): boolean => {
    const attendues = partiesDe(route.adresse);
    return attendues.length === parties.length && attendues.every((attendue, i) => {
      const ecrite = parties[i]!;
      return attendue === ecrite || (attendue.startsWith(':') && ecrite !== '' && !ecrite.startsWith(':'));
    });
  };
  return source.routes.filter(convient).sort((a, b) => comparerRoutes(a.adresse, b.adresse))[0];
}

/**
 * Les routes d'un élément : son identifiant est ajouté à la fin (« projets » puis /7), ou prend la place de « :id ». Une API
 * écrit souvent la liste sous « projets » et l'élément sous « projets/:id » : celle qui permet l'action passe devant.
 */
function routesDUnElement(source: Source, adresse: string, morceaux: MorceauAdresse[] | undefined, permet: (route: RouteSource) => boolean): RouteSource[] {
  const avecId = partiesDe(adresse).includes(':id') ? undefined : routeDeSource(source, `${cheminSource(adresse)}/:id`, morceaux ? [...morceaux, { texte: '/:id' }] : undefined);
  const routes = [routeDeSource(source, adresse, morceaux), avecId].filter((r): r is RouteSource => r !== undefined);
  return routes.sort((a, b) => Number(permet(b)) - Number(permet(a)));
}

/** « la route « projets » », ou les deux qui pouvaient porter la règle. */
const nommerRoutes = (routes: RouteSource[], source: string, ne: string): string =>
  routes.length > 1 ? `les routes « ${routes.map((r) => r.adresse).join(' » et « ')} » de la source « ${source} » ne disent pas « ${ne} »` : `la route « ${routes[0]!.adresse} » de la source « ${source} » ne dit pas « ${ne} »`;

/**
 * « vers "organisations/:organisation/problemes" » : le nom partirait tel quel, aucune valeur ne le remplace. Seul
 * « :id » est remplacé, par l'identifiant de l'élément lu, modifié ou supprimé (`avecId`).
 */
export function verifierNomsDansLAdresse(adresse: string, avecId: boolean, ligne: number, erreur: (message: string, ligne: number) => void): boolean {
  const reste = partiesDe(adresse.split('?')[0]!).find((p) => ATTEND_UNE_VALEUR.test(p) && !(avecId && p === ':id'));
  if (reste === undefined) return true;
  erreur(`dans l'adresse « ${adresse} », « ${reste} » partirait tel quel : écrivez la valeur entre accolades, comme {${reste.slice(1)}}.`, ligne);
  return false;
}

/** L'objet que rend la route contient-il la liste qu'elle rend aussi ? Sinon, « lire un … » est la fiche d'un élément, par son identifiant. */
function objetQuiContientLaListe(source: Source, route: RouteSource): boolean {
  const champ = regleDeRoute(route, 'lire', true)?.dans?.split('.').at(-1);
  const objet = source.donnees.find((d) => d.nom === regleDeRoute(route, 'lire', false)?.donnee);
  return champ !== undefined && (objet?.champs.some((c) => c.type.genre === 'liste' && (c.depuis ?? c.nom) === champ) ?? false);
}

/** La règle d'une route pour une action (liste ou un seul élément). */
export function regleDeRoute(route: RouteSource, action: ActionDonnee, liste?: boolean): RegleSource | undefined {
  return route.regles.find((r) => r.action === action && !r.tout && (liste === undefined || r.liste === liste));
}

/**
 * Une requête vers une source : la source et la route doivent exister, la
 * route doit dire qu'elle permet cette action. Rend le type de la réponse
 * (liste d'une donnée, ou une donnée), ou undefined si rien n'est connu.
 */
export function verifierRequeteSource(
  requete: Requete,
  sources: Map<string, InfoSource>,
  parUnId: boolean,
  /** La variable de la réponse est déjà une liste (« variable avis = [] »). */
  attendUneListe: boolean,
  erreur: (message: string, ligne: number) => void,
  avertissement: (message: string, ligne: number) => void,
): { type?: TypeValeur; regle?: RegleSource } | undefined {
  if (requete.source === undefined) {
    erreur('« filtrant par » demande la source visée : envoyer requete vers "…" de la source "nom" filtrant par …', requete.ligne);
    return undefined;
  }
  const info = sources.get(requete.source);
  if (!info) {
    erreur(`aucune source « ${requete.source} ». Sources : ${[...sources.keys()].join(', ') || 'aucune'}.${proposerNom(requete.source, sources.keys())}`, requete.ligne);
    return undefined;
  }
  if (requete.corps && info.source.jeton?.genre === 'secret') {
    erreur(`la source « ${info.source.nom} » a un jeton secret : la passerelle du serveur attend toute la réponse avant de la rendre. « recevoir chaque … » demande une source que l'application appelle elle-même.`, requete.ligne);
    return undefined;
  }
  if (requete.filtrant && requete.donnees.length > 0) {
    erreur("une requête ne lit et n'envoie pas à la fois : « filtrant par » sert à lire, « avec » à envoyer.", requete.ligne);
  }
  if (!verifierNomsDansLAdresse(requete.adresse, parUnId, requete.ligne, erreur)) return undefined;
  // Pas de route déclarée : tout reste permis, non vérifié.
  if (info.source.routes.length === 0) return undefined;
  const trouvee = routeDeSource(info.source, requete.adresse, requete.morceaux);
  const routes = parUnId ? routesDUnElement(info.source, requete.adresse, requete.morceaux, (r) => regleDeRoute(r, 'lire', false) !== undefined) : trouvee ? [trouvee] : [];
  const route = routes[0];
  if (!route) {
    erreur(
      `aucune route « ${requete.adresse} » dans la source « ${info.source.nom} ». Routes : ${info.source.routes.map((r) => r.adresse).join(', ')}.`,
      requete.ligne,
    );
    return undefined;
  }
  if (route.direct) {
    erreur(`la route « ${route.adresse} » de la source « ${info.source.nom} » ouvre une conversation : écrivez parler en direct avec "${route.adresse}" de la source "${info.source.nom}" dans appel.`, requete.ligne);
    return undefined;
  }
  // Sans champ, une route qui ne sait que créer reçoit quand même un envoi : « envoyer requete vers "deconnexion" ».
  // Une variable qui attend une liste veut lire : la règle manque, et l'erreur le dit.
  const sansChamp = requete.donnees.length === 0 && !requete.filtrant;
  const saitLire = regleDeRoute(route, 'lire') !== undefined;
  const saitCreer = regleDeRoute(route, 'creer') !== undefined;
  const envoi = !parUnId && (requete.donnees.length > 0 || (sansChamp && saitCreer && !saitLire && !attendUneListe));
  if (sansChamp && saitCreer && saitLire && requete.resultat === undefined) {
    avertissement(`sans champ et sans « dans », cette requête lit « ${route.adresse} » et oublie la réponse : rien n'est envoyé. Écrivez « avec … » pour envoyer, ou « dans … » pour garder ce qui est lu.`, requete.ligne);
  }
  // « lire un bilan » : la route est un seul objet, et se lit sans identifiant. « vers "projets/{numero}" » : la
  // dernière valeur désigne l'élément, comme « avec id ».
  const finitParUneValeur = partiesDe(route.adresse).at(-1)!.startsWith(':') && requete.morceaux !== undefined;
  // « lire un lot » et « lire une liste de signal dans "lignes" », le lot ayant un champ « lignes » : une seule réponse, vue
  // de deux façons. Une variable qui commence à rien reçoit l'objet entier, avec ce qui l'accompagne (un curseur, un total).
  const entier = !attendUneListe && objetQuiContientLaListe(info.source, route) ? regleDeRoute(route, 'lire', false) : undefined;
  const regle = envoi ? regleDeRoute(route, 'creer') : parUnId ? regleDeRoute(route, 'lire', false) : entier ?? regleDeRoute(route, 'lire', true) ?? (finitParUneValeur || !attendUneListe ? regleDeRoute(route, 'lire', false) : undefined);
  if (!regle) {
    const attendu = envoi ? 'creer …' : parUnId ? 'lire un …' : 'lire une liste de …';
    erreur(`${nommerRoutes(routes, info.source.nom, attendu)} : la requête n'est pas permise.`, requete.ligne);
    return undefined;
  }
  if (requete.corps && !regle.suite) {
    erreur(`la route « ${route.adresse} » de la source « ${info.source.nom} » rend une seule réponse : gardez-la avec « dans reponse ». Si elle répond peu à peu, déclarez : creer ${regle.donnee} et rend une suite de evenement.`, requete.ligne);
    return undefined;
  }
  if (regle.suite) {
    if (!requete.corps) {
      erreur(`la route « ${route.adresse} » de la source « ${info.source.nom} » rend une suite de ${regle.suite} : lisez-la avec « et recevoir chaque ${regle.suite} : », et ce qui se fait à chaque fois en dessous.`, requete.ligne);
      return undefined;
    }
    const cleSuite = info.cles.get(regle.suite);
    return { regle, ...(cleSuite !== undefined ? { type: { genre: 'donnee' as const, nom: cleSuite } } : {}) };
  }
  // « et rend un son / une image / un fichier » : la réponse est binaire (octets et type gardés), pas une fiche JSON.
  if (regle.rend) return { regle };
  const cle = info.cles.get(regle.donnee);
  if (cle === undefined) return { regle };
  const donnee: TypeValeur = { genre: 'donnee', nom: cle };
  return { type: regle.liste ? listeDe(donnee) : donnee, regle };
}


/** Ce que vise « modifier » ou « supprimer » dans une source, et si l'identifiant de l'objet complète l'adresse. */
export interface OperationDeSource {
  regle: RegleSource;
  /** L'adresse écrite désigne déjà l'objet (« profil », « …/regles/{r.type} ») : rien n'est ajouté. */
  seul: boolean;
  /** La route se lit « lire un … » : elle est un seul objet, sauf si une page la lit « avec id » (tranché après toutes les pages). */
  selonLecture?: RegleSource;
  /** La donnée de l'objet, si elle n'a pas de champ « id » : l'identifiant manquerait à l'adresse. */
  sansId?: string;
}

/**
 * La route est-elle un seul objet, quand l'adresse écrite lui correspond en entier ? Comme pour une lecture : oui si elle
 * finit par une valeur (« …/regles/:type ») ou en porte une pour « :id », si elle dit « lire un … », ou si elle ne sait que
 * modifier et supprimer. Une route qui lit une liste reçoit toujours l'identifiant ; une route qui crée aussi, sauf si elle ne
 * lit rien et que ses données n'ont pas de champ « id » (un interrupteur : « creer » allume, « supprimer » éteint).
 */
function objetSeul(route: RouteSource, aUnId: (donnee: string) => boolean): { seul: boolean; selonLecture?: RegleSource } {
  if (regleDeRoute(route, 'lire', true)) return { seul: false };
  const parties = partiesDe(route.adresse);
  if (parties.includes(':id') || parties.at(-1)!.startsWith(':')) return { seul: true };
  const lireUn = regleDeRoute(route, 'lire', false);
  if (lireUn) return regleDeRoute(route, 'creer') ? { seul: false } : { seul: true, selonLecture: lireUn };
  const creer = regleDeRoute(route, 'creer');
  return { seul: !creer || (!regleDeRoute(route, 'lire') && route.regles.every((r) => !aUnId(r.donnee))) };
}

/** Une route « projets/:id/secret » permet l'action : l'écriture qui la vise, à la fin d'une erreur. */
function proposerRouteAvecId(source: Source, adresse: string, verbe: 'supprimer' | 'modifier', objet: string): string {
  const debut = partiesDe(adresse)[0];
  const route = source.routes.find((r) => regleDeRoute(r, verbe) !== undefined && partiesDe(r.adresse).slice(0, -1).includes(':id') && partiesDe(r.adresse)[0] === debut);
  return route ? ` La route « ${route.adresse} » le permet : ${verbe} ${objet} ${verbe === 'supprimer' ? 'de' : 'dans'} "${route.adresse}" de la source "${source.nom}"${verbe === 'modifier' ? ' avec …' : ''} (« :id » prend l'identifiant de ${objet}).` : '';
}

/**
 * « supprimer p de "…" de la source "x" » et « modifier p dans "…" de la source "x" » :
 * la source et la route existent, la route permet l'action, et l'objet est
 * une donnée de cette route. Rend la règle trouvée.
 */
export function verifierOperationSource(
  operation: Pick<Suppression | Modification, 'type' | 'objet' | 'source' | 'adresse' | 'morceaux' | 'ligne'>,
  sources: Map<string, InfoSource>,
  typeObjet: TypeValeur,
  erreur: (message: string, ligne: number) => void,
): OperationDeSource | undefined {
  const verbe = operation.type === 'Suppression' ? 'supprimer' : 'modifier';
  const info = sources.get(operation.source ?? '');
  if (!info) {
    erreur(`aucune source « ${operation.source} ». Sources : ${[...sources.keys()].join(', ') || 'aucune'}.${proposerNom(operation.source ?? '', sources.keys())}`, operation.ligne);
    return undefined;
  }
  if (!verifierNomsDansLAdresse(operation.adresse, true, operation.ligne, erreur)) return undefined;
  if (operation.type === 'Suppression' && (operation as Suppression).tout) {
    if (info.source.routes.length === 0) return undefined;
    const route = routeDeSource(info.source, operation.adresse, operation.morceaux);
    const regle = route?.regles.find((r) => r.tout);
    if (!regle) erreur(`${route ? `la route « ${route.adresse} » de la source « ${info.source.nom} » ne dit pas « supprimer tout »` : `aucune route « ${operation.adresse} » dans la source « ${info.source.nom} »`} : ajoutez route "${operation.adresse}" : puis supprimer tout, si l'API le permet.`, operation.ligne);
    return regle ? { regle, seul: true } : undefined;
  }
  // « supprimer p de "projets/{p.id}" » : sans route qui désigne l'élément, l'identifiant partirait deux fois.
  const identifiantEnDouble = (): boolean => {
    const derniere = operation.morceaux?.at(-1);
    if (!(operation.objet.type === 'Reference' && derniere && 'valeur' in derniere && derniere.valeur.type === 'AccesChamp' && derniere.valeur.champ === 'id' && derniere.valeur.objet.type === 'Reference' && derniere.valeur.objet.nom === operation.objet.nom)) return false;
    erreur(`l'identifiant de « ${operation.objet.nom} » est ajouté tout seul à la fin de l'adresse : retirez /{${derniere.ecrit}} de « ${operation.adresse} ».`, operation.ligne);
    return true;
  };
  if (info.source.routes.length === 0) {
    identifiantEnDouble();
    return undefined;
  }
  const objet = operation.objet.type === 'Reference' ? operation.objet.nom : 'x';
  // L'adresse écrite est-elle déjà celle de l'objet ?
  const exacte = partiesDe(operation.adresse).includes(':id') ? undefined : routeDeSource(info.source, operation.adresse, operation.morceaux);
  const aUnId = (nom: string) => info.source.donnees.find((d) => d.nom === nom)?.champs.some((c) => c.nom === 'id') ?? true;
  const unique = exacte && regleDeRoute(exacte, verbe) ? objetSeul(exacte, aUnId) : { seul: false };
  if (!unique.seul && identifiantEnDouble()) return undefined;
  if (unique.seul) {
    const element = routeDeSource(info.source, `${cheminSource(operation.adresse)}/:id`, operation.morceaux ? [...operation.morceaux, { texte: '/:id' }] : undefined);
    if (element && regleDeRoute(element, verbe)) {
      erreur(`« ${verbe} ${objet} ${verbe === 'supprimer' ? 'de' : 'dans'} "${operation.adresse}" » peut viser deux routes de la source « ${info.source.nom} » : « ${exacte!.adresse} », un seul objet, et « ${element.adresse} ». Pour la seconde, écrivez "${cheminSource(operation.adresse)}/:id" ; pour la première, retirez « ${verbe} » de celle qui ne sert pas.`, operation.ligne);
      return undefined;
    }
  }
  const routes = unique.seul ? [exacte!] : routesDUnElement(info.source, operation.adresse, operation.morceaux, (r) => regleDeRoute(r, verbe) !== undefined);
  const route = routes[0];
  if (!route) {
    erreur(`aucune route « ${operation.adresse} » dans la source « ${info.source.nom} ». Routes : ${info.source.routes.map((r) => r.adresse).join(', ')}.${proposerRouteAvecId(info.source, operation.adresse, verbe, objet)}`, operation.ligne);
    return undefined;
  }
  const regle = regleDeRoute(route, verbe);
  if (!regle) {
    erreur(`${nommerRoutes(routes, info.source.nom, `${verbe} …`)} : l'action n'est pas permise.${proposerRouteAvecId(info.source, operation.adresse, verbe, objet)}`, operation.ligne);
    return undefined;
  }
  const cle = info.cles.get(regle.donnee);
  // Un objet seul qu'on supprime : rien de lui ne part (ni champ, ni identifiant), son type n'est pas exigé.
  const sansObjet = unique.seul && verbe === 'supprimer';
  if (!sansObjet && cle !== undefined && typeObjet.genre !== 'inconnu' && !(typeObjet.genre === 'donnee' && typeObjet.nom === cle)) {
    erreur(`« ${verbe} » attend un « ${regle.donnee} » lu sur cette route (par exemple la variable d'une boucle « pour chaque p dans … »).`, operation.ligne);
    return undefined;
  }
  const donnee = typeObjet.genre === 'donnee' ? info.source.donnees.find((d) => info.cles.get(d.nom) === typeObjet.nom) : undefined;
  return { regle, ...unique, ...(donnee && !donnee.champs.some((c) => c.nom === 'id') ? { sansId: donnee.nom } : {}) };
}

/**
 * Après toutes les pages : « modifier moi dans "profil" » vise l'objet lui-même, sauf si une page lit cette route « avec id » :
 * elle porte alors plusieurs éléments, et l'identifiant s'ajoute. Lue des deux façons, on ne choisit pas en silence.
 */
export function trancherLesOperations(
  operations: Map<Suppression | Modification, OperationDeSource>,
  lectures: { regle: RegleSource; parUnId: boolean }[],
  erreur: (message: string, ligne: number) => void,
): void {
  for (const [operation, o] of operations) {
    const verbe = operation.type === 'Suppression' ? 'supprimer' : 'modifier';
    if (o.selonLecture) {
      const lues = lectures.filter((l) => l.regle === o.selonLecture);
      if (lues.some((l) => l.parUnId)) {
        o.seul = false;
        if (lues.some((l) => !l.parUnId)) erreur(`la route « ${operation.adresse} » de la source « ${operation.source} » est lue avec un identifiant et sans : « ${verbe} » ne sait pas lequel des deux viser. Écrivez une route pour l'objet seul, et une autre pour l'élément : « ${operation.adresse}/:id ».`, operation.ligne);
      }
    }
    if (!o.seul && o.sansId) erreur(`« ${verbe} » ajoute l'identifiant de l'objet à l'adresse, et la donnée « ${o.sansId} » n'a pas de champ « id ». Ajoutez id : texte à la donnée (ou id : texte depuis "…" si l'API le nomme autrement), ou donnez la valeur dans l'adresse, si une route la prévoit : "${operation.adresse}/{…}".`, operation.ligne);
  }
}
