/**
 * La description de l'API d'un serveur Humalis en OpenAPI 3.1 (`openapi.json`), toujours écrite à côté du serveur :
 * chaque route et ses lectures et écritures, chaque action (« peut faire "…" »), chaque paiement et résumé, le bon en
 * PDF, `/sante` et la connexion. Les schémas viennent des données (types, bornes, champs décidés par le serveur) ;
 * chaque opération dit qui peut l'appeler, d'après les règles de droits écrites, sans rien inventer.
 *
 * Les commentaires `#` posés juste au-dessus d'une `route`, d'une `donnee` ou d'une action deviennent leur description
 * (quand le texte du fichier est donné : `texteSource`).
 *
 * Servie seulement avec « documentation de l'api » (GET /openapi.json et la page /documentation) ; sans la phrase, le
 * fichier reste dans le dossier produit, rien n'est servi.
 *
 * Dans un projet en services : une adresse par service, pas de fusion.
 * /documentation devient une page d'accueil qui liste les services documentés ; chaque service est lu à
 * /documentation/<service> et /openapi/<service>.json, sous « humalis lancer » comme derrière le relais « entree ».
 * Chaque service garde ses propres adresses (/openapi.json, /documentation) : la machine et le relais les lui demandent.
 */
import { DECALAGE, ligneLocale } from '../../fichiers.js';
import { simplifier } from '../../analyse/elements.js';
import { parametresDuChemin } from '../../analyse/adresses-serveur.js';
import type { InstructionServeurRI, QuiPeut, ServeurRI, TypeChamp } from '../../ri/types.js';
import { camel } from '../web/noms.js';
import { signerHtml } from '../commun/signature.js';

export const CSP_DOCUMENTATION = "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

/** Les routes Express acceptent aussi une barre finale et ignorent la casse. */
export function cheminDocumentationApi(chemin: string): '/openapi.json' | '/documentation' | undefined {
  const adresse = chemin.replace(/\/$/, '').toLowerCase();
  if (adresse === '/openapi.json' || adresse === '/documentation') return adresse;
  return undefined;
}

/**
 * L'adresse d'un service dans celles de la documentation : son nom simplifié (« Catalogue été » → « catalogue-ete »),
 * en minuscules sans accent, chiffres et tirets. Deux services ne peuvent pas avoir le même nom simplifié, et un nom
 * qui n'en donne aucun est refusé (src/analyse/services.ts) : l'adresse est sûre et unique.
 */
export const adresseDocumentationService = (nom: string): string => simplifier(nom).replace(/_/g, '-');

/** Une adresse de service bien formée : jamais vide, ni « .. », ni « / », ni « % ». */
const ADRESSE_SERVICE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Les adresses de la documentation d'un projet en services (les routes acceptent aussi une barre finale et ignorent la
 * casse, comme celles du serveur). Tout ce qui commence par /documentation/ ou /openapi/ sans être une adresse bien
 * formée est « inconnu » (404), comme /openapi.json, qu'un projet en services ne sert pas.
 */
export function cheminDocumentationServices(chemin: string):
  | { genre: 'accueil' }
  | { genre: 'page' | 'schema'; service: string }
  | { genre: 'inconnu' }
  | undefined {
  const adresse = chemin.replace(/\/$/, '').toLowerCase();
  if (adresse === '/documentation') return { genre: 'accueil' };
  if (adresse === '/openapi.json') return { genre: 'inconnu' };
  const page = /^\/documentation\/([^/]*)$/.exec(adresse);
  if (page) return ADRESSE_SERVICE.test(page[1]!) ? { genre: 'page', service: page[1]! } : { genre: 'inconnu' };
  const schema = /^\/openapi\/([^/]*)\.json$/.exec(adresse);
  if (schema) return ADRESSE_SERVICE.test(schema[1]!) ? { genre: 'schema', service: schema[1]! } : { genre: 'inconnu' };
  if (adresse.startsWith('/documentation/') || adresse.startsWith('/openapi/')) return { genre: 'inconnu' };
  return undefined;
}

/** Un service documenté, tel que la page d'accueil le montre. */
export interface ServiceDocumente {
  nom: string;
  adresse: string;
  pourAdmin: boolean;
}

/** Les services documentés d'un projet, dans l'ordre du programme. */
export const servicesDocumentes = (serveurs: readonly ServeurRI[]): ServiceDocumente[] =>
  serveurs.filter((s) => s.documentationApi).map((s) => ({ nom: s.nom, adresse: adresseDocumentationService(s.nom), pourAdmin: s.documentationApi!.pour === 'admin' }));

type Schema = Record<string, unknown>;
type Champ = ServeurRI['donnees'][number]['champs'][number];

const slug = (nom: string) => simplifier(nom).replace(/_/g, '-');
const adresseApi = (adresse: string) => `/api/${adresse.replace(/^\/+/, '')}`;
const cheminOpenApi = (chemin: string) => chemin.replace(/:([a-zA-Z_][a-zA-Z0-9_]*)/g, '{$1}');

function statutsRequetesLibres(liste: InstructionServeurRI[]): { reponses: number[]; refus: number[] } {
  const reponses = new Set<number>();
  const refus = new Set<number>();
  const parcourir = (corps: InstructionServeurRI[]) => {
    for (const i of corps) {
      if (i.type === 'repondre') reponses.add(i.statut);
      else if (i.type === 'refuser') refus.add(i.statut ?? 400);
      else if (i.type === 'si') {
        parcourir(i.alors);
        parcourir(i.sinon);
      } else if (i.type === 'pourChaque' || i.type === 'fileAttente') {
        parcourir(i.corps);
      }
    }
  };
  parcourir(liste);
  if (reponses.size === 0) reponses.add(204);
  return { reponses: [...reponses], refus: [...refus] };
}
const nomSchema = (donnee: string) => camel(donnee).replace(/^./, (c) => c.toUpperCase());

/** Les commentaires `#` collés au-dessus d'une ligne du fichier (1 = la première), sans le `#`. */
export function commentaireAuDessus(texte: string | undefined, ligne: number | undefined): string | undefined {
  if (!texte || !ligne || ligne < 2 || ligne >= DECALAGE) return undefined;
  const lignes = texte.split(/\r?\n/);
  if (ligne > lignes.length) return undefined;
  const lus: string[] = [];
  for (let i = ligne - 2; i >= 0; i--) {
    const l = lignes[i]!.trim();
    if (!l.startsWith('#')) break;
    lus.unshift(l.replace(/^#+\s?/, ''));
  }
  const description = lus.join('\n').trim();
  return description || undefined;
}

/** Le schéma JSON d'un type de champ, tel que le serveur l'envoie et le reçoit. */
function schemaType(type: TypeChamp): Schema {
  switch (type.genre) {
    case 'texte':
      return type.image ? { type: 'string', description: 'Une image (adresse data:, réduite par la page), vérifiée par le serveur.' } : { type: 'string' };
    case 'decimal':
      return { type: 'string', pattern: '^-?\\d+(\\.\\d+)?$', description: 'Un nombre décimal exact, écrit en texte.' };
    case 'octets':
      return { type: 'array', items: { type: 'integer', minimum: 0, maximum: 255 } };
    case 'nombre':
      return { type: 'number' };
    case 'booleen':
      return { type: 'boolean' };
    case 'date':
      return { type: 'string', format: 'date' };
    case 'liste':
      return { type: 'array', items: schemaType(type.de) };
    case 'fiche':
      return { type: 'object', properties: Object.fromEntries(type.champs.map((c) => [camel(c.nom), schemaType(c.type)])), required: type.champs.map((c) => camel(c.nom)) };
    case 'dictionnaire':
      return { type: 'object' };
    case 'donnee':
      return { $ref: `#/components/schemas/${nomSchema(type.nom)}` };
    case 'fichier':
      return {
        type: 'object',
        readOnly: true,
        description: `Un fichier rangé par le serveur (${[...type.accepte, ...type.extensions].join(', ') || 'tout type'}${type.octets ? `, au plus ${type.octets} octets` : ''}) ; il s'envoie en multipart/form-data.`,
        properties: { nom: { type: 'string' }, type: { type: 'string' }, taille: { type: 'integer' }, adresse: { type: 'string' } },
      };
  }
}

/** Le schéma d'un champ : son type, ses bornes, et s'il est décidé par le serveur. */
function schemaChamp(champ: Champ): Schema {
  const s: Schema = { ...schemaType(champ.type) };
  const b = champ.bornes;
  if (b) {
    if (b.min !== undefined) s.minimum = b.min;
    if (b.max !== undefined) s.maximum = b.max;
    if (b.entier && s.type === 'number') s.type = 'integer';
    if (b.longueurMin !== undefined) s.minLength = b.longueurMin;
    if (b.longueurMax !== undefined) s.maxLength = b.longueurMax;
    if (b.format === 'email') s.format = 'email';
    else if (b.format === 'adresse_web') s.format = 'uri';
    else if (b.format === 'telephone') s.pattern = '^\\+?[0-9 .()-]{6,}$';
    if (b.parmi) s.enum = b.parmi;
    if (b.elementsMax !== undefined) s.maxItems = b.elementsMax;
  }
  if (champ.nonVide && s.type === 'string' && s.minLength === undefined) s.minLength = 1;
  if (champ.regle && champ.regle.genre !== 'defaut') s.readOnly = true;
  if (champ.regle?.genre === 'defaut' && champ.regle.valeur.genre === 'valeur') s.default = champ.regle.valeur.valeur;
  return s;
}

/** Qui peut : la sécurité et la phrase lisible d'une opération. */
function acces(qui: QuiPeut): { security: Schema[]; texte: string } {
  if (qui === 'tout_le_monde') return { security: [], texte: 'Tout le monde.' };
  const texte = qui === 'connecte' ? 'Une personne connectée.' : qui === 'admin' ? 'Un admin seulement.' : `Le rôle « ${qui.slice('role:'.length)} » (ou un admin).`;
  return { security: [{ jeton: [] }, { session: [] }], texte };
}

const ERREURS: Schema = {
  '400': { description: 'Envoi refusé (champ manquant, mauvais type, borne dépassée) : `{ "erreur": "…" }`.', content: { 'application/json': { schema: { $ref: '#/components/schemas/Erreur' } } } },
  '401': { description: 'Pas connecté.' },
  '403': { description: 'Pas le droit.' },
};

/** Le document OpenAPI 3.1 du serveur. */
export function genererOpenApi(serveur: ServeurRI, options: { nom: string; texteSource?: string; textesSources?: readonly string[] }): Schema {
  const description = (ligne: number | undefined) => {
    if (ligne === undefined) return undefined;
    const indice = Math.floor(ligne / DECALAGE);
    const texte = options.textesSources?.[indice] ?? (indice === 0 ? options.texteSource : undefined);
    return commentaireAuDessus(texte, ligneLocale(ligne));
  };
  const tousLesSchemas: Record<string, Schema> = {};
  for (const d of serveur.donnees) {
    const champs = d.champs.filter((c) => c.nom !== 'id');
    tousLesSchemas[nomSchema(d.nom)] = {
      type: 'object',
      ...(description(d.ligne) ? { description: description(d.ligne) } : {}),
      properties: { id: { type: 'string', readOnly: true }, ...Object.fromEntries(champs.map((c) => [camel(c.nom), schemaChamp(c)])) },
      required: ['id', ...champs.filter((c) => !c.regle && c.type.genre !== 'fichier').map((c) => camel(c.nom))],
    };
  }

  const chemins: Record<string, Record<string, Schema>> = {};
  const ajouter = (chemin: string, verbe: string, operation: Schema) => {
    (chemins[chemin] ??= {})[verbe] = operation;
  };
  const corps = (schema: Schema): Schema => ({ required: true, content: { 'application/json': { schema } } });
  const json = (texte: string, schema: Schema): Schema => ({ description: texte, content: { 'application/json': { schema } } });
  const parId = { name: 'id', in: 'path', required: true, schema: { type: 'string' } };

  for (const route of serveur.routes) {
    if (route.interne) continue;
    const brutBase = route.chemin ?? adresseApi(route.adresse);
    const base = cheminOpenApi(brutBase);
    const paramsChemin = parametresDuChemin(route.chemin).map((nom) => ({ name: nom, in: 'path', required: true, schema: { type: 'string' } }));
    const ref = { $ref: `#/components/schemas/${nomSchema(route.donnee)}` };
    const schemaListe: Schema = route.enveloppe
      ? { type: 'object', properties: { [route.enveloppe.liste]: { type: 'array', items: ref } }, required: [route.enveloppe.liste] }
      : { type: 'array', items: ref };
    const schemaFiche: Schema = route.enveloppe?.fiche
      ? { type: 'object', properties: { [route.enveloppe.fiche]: ref }, required: [route.enveloppe.fiche] }
      : ref;
    const tag = route.adresse.replace(/^\/+/, '');
    const notre = description(route.ligne);
    const conditions = (quoi: 'lire' | 'creer' | 'modifier' | 'supprimer') => (route.conditions?.[quoi]?.length ? ' Sous condition, selon la fiche (règle « si … »).' : '');
    const operation = (quoi: 'lire' | 'creer' | 'modifier' | 'supprimer', id: string, resume: string, suite: Schema, qui = route.droits[quoi]) => {
      if (!qui) return undefined;
      const a = acces(qui);
      return { tags: [tag], operationId: id, summary: resume, description: [notre, `Qui peut : ${a.texte}${conditions(quoi)}`].filter(Boolean).join('\n\n'), security: a.security, ...suite };
    };
    const donnee = serveur.donnees.find((d) => d.nom === route.donnee);
    const filtres = (donnee?.champs ?? []).filter((c) => ['texte', 'nombre', 'booleen', 'date', 'decimal'].includes(c.type.genre)).map((c) => ({ name: camel(c.nom), in: 'query', required: false, schema: schemaType(c.type) }));
    const lister = operation('lire', `lister_${slug(tag)}`, `La liste des fiches « ${route.donnee} »`, { parameters: [...paramsChemin, ...filtres], responses: { '200': json('Les fiches visibles.', schemaListe), ...ERREURS } });
    if (lister) ajouter(base, 'get', lister);
    const creer = operation('creer', `creer_${slug(tag)}`, `Créer une fiche « ${route.donnee} »`, { ...(paramsChemin.length ? { parameters: paramsChemin } : {}), requestBody: corps(ref), responses: { '201': json('La fiche créée.', schemaFiche), ...ERREURS } });
    if (creer) ajouter(base, 'post', creer);
    const lireUn = operation('lire', `lire_${slug(tag)}`, `Une fiche « ${route.donnee} »`, { parameters: [...paramsChemin, parId], responses: { '200': json('La fiche.', schemaFiche), '404': json('Introuvable.', { $ref: '#/components/schemas/Erreur' }), ...ERREURS } }, route.droits.lireUn ?? route.droits.lire);
    if (lireUn) ajouter(`${base}/{id}`, 'get', lireUn);
    const modifier = operation('modifier', `modifier_${slug(tag)}`, `Modifier une fiche « ${route.donnee} »`, { parameters: [...paramsChemin, parId], requestBody: corps({ ...ref, description: 'Seuls les champs envoyés changent.' }), responses: { '200': json('La fiche modifiée.', schemaFiche), '404': json('Introuvable.', { $ref: '#/components/schemas/Erreur' }), ...ERREURS } });
    if (modifier) ajouter(`${base}/{id}`, 'patch', modifier);
    const supprimer = operation('supprimer', `supprimer_${slug(tag)}`, `Supprimer une fiche « ${route.donnee} »`, { parameters: [...paramsChemin, parId], responses: { '204': { description: 'Supprimée.' }, '404': json('Introuvable.', { $ref: '#/components/schemas/Erreur' }), ...ERREURS } });
    if (supprimer) ajouter(`${base}/{id}`, 'delete', supprimer);

    for (const action of route.actions ?? []) {
      const a = acces(action.qui);
      const parametres = action.parametres ?? [];
      ajouter(`${base}/faire/${slug(action.nom)}/{id}`, 'patch', {
        tags: [tag],
        operationId: `${simplifier(action.nom)}_${slug(tag)}`,
        summary: `« ${action.nom} » sur une fiche « ${route.donnee} »`,
        description: [description(action.ligne), `Tout ou rien, dans une transaction. Qui peut : ${a.texte}`].filter(Boolean).join('\n\n'),
        security: a.security,
        parameters: [...paramsChemin, parId],
        ...(parametres.length ? { requestBody: corps({ type: 'object', properties: Object.fromEntries(parametres.map((p) => [camel(p.nom), schemaType(p.type)])), required: parametres.map((p) => camel(p.nom)) }) } : {}),
        responses: { '200': json('La fiche après l’action.', schemaFiche), '404': json('Introuvable.', { $ref: '#/components/schemas/Erreur' }), ...ERREURS },
      });
    }
    for (const champ of route.payables ?? []) {
      ajouter(`${base}/payer/${slug(champ)}/{id}`, 'post', {
        tags: [tag],
        operationId: `payer_${simplifier(champ)}_${slug(tag)}`,
        summary: `Payer « ${champ} » d’une fiche « ${route.donnee} »`,
        description: 'Ouvre le paiement chez le service choisi dans le .env ; la fiche passe payée quand le service le confirme.',
        security: acces('connecte').security,
        parameters: [...paramsChemin, parId],
        responses: { '200': json('Le paiement ouvert chez le service.', { type: 'object' }), '404': json('Introuvable.', { $ref: '#/components/schemas/Erreur' }), '409': json('Déjà payé.', { $ref: '#/components/schemas/Erreur' }), ...ERREURS },
      });
    }
    for (const resume of route.resumes ?? []) {
      const a = acces(resume.qui);
      ajouter(`${base}/${slug(resume.nom)}`, 'get', {
        tags: [tag],
        operationId: `resume_${simplifier(resume.nom)}_${slug(tag)}`,
        summary: `Le résumé « ${resume.nom} » des fiches « ${route.donnee} »`,
        description: `Qui peut : ${a.texte}`,
        security: a.security,
        ...(paramsChemin.length ? { parameters: paramsChemin } : {}),
        responses: { '200': json('Le résumé, calculé par le serveur.', { type: 'object' }), ...ERREURS },
      });
    }
    const droitBon = route.droits.lireUn ?? route.droits.lire;
    if (route.bon && droitBon) {
      ajouter(`${base}/{id}/bon`, 'get', {
        tags: [tag],
        operationId: `bon_${slug(tag)}`,
        summary: `Le bon en PDF d’une fiche « ${route.donnee} »`,
        security: acces(droitBon).security,
        parameters: [...paramsChemin, parId],
        responses: { '200': { description: 'Le PDF.', content: { 'application/pdf': { schema: { type: 'string', format: 'binary' } } } }, ...ERREURS },
      });
    }
  }

  for (const j of serveur.journauxScelles ?? []) {
    if (!j.qui) continue;
    const a = acces(j.qui);
    const texte = { type: 'string' };
    ajouter(cheminOpenApi(j.chemin), 'get', {
      tags: ['serveur'],
      operationId: `journal_${slug(j.nom)}`,
      summary: `Le journal scellé « ${j.nom} » : sa chaîne vérifiée et ses cinquante dernières inscriptions`,
      description: [description(j.ligne), `Qui peut : ${a.texte}`].filter(Boolean).join('\n\n'),
      security: a.security,
      ...(j.parametre !== undefined ? { parameters: [{ name: j.parametre, in: 'path', required: true, schema: texte }] } : {}),
      responses: {
        '200': json('Réponse.', {
          type: 'object',
          required: ['intact', 'verifiees', 'rupture', 'entrees'],
          properties: {
            intact: { type: 'boolean' }, verifiees: { type: 'integer' },
            rupture: { type: ['object', 'null'], properties: { raison: { type: 'string', enum: ['altered', 'broken'] }, position: { type: 'integer' } } },
            entrees: { type: 'array', items: { type: 'object', properties: { seq: { type: 'integer' }, type: texte, acteur: texte, cible: texte, niveau: texte, message: texte, meta: { type: 'object' }, le: texte, hash: texte } } },
          },
        }),
        ...ERREURS,
      },
    });
  }

  for (const rl of serveur.requetesLibres ?? []) {
    if (!rl.qui) continue;
    const a = acces(rl.qui);
    const chemin = cheminOpenApi(rl.chemin);
    const paramsChemin = parametresDuChemin(rl.chemin).map((nom) => ({ name: nom, in: 'path', required: true, schema: { type: 'string' } }));
    const parametres = rl.parametres ?? [];
    const depuisQuery = rl.methode === 'GET' || rl.methode === 'DELETE';
    const paramsQuery = depuisQuery ? parametres.map((p) => ({ name: camel(p.nom), in: 'query', required: true, schema: schemaType(p.type) })) : [];
    const tousParams = [...paramsChemin, ...paramsQuery];
    const { reponses, refus } = statutsRequetesLibres(rl.corps);
    const responses: Record<string, Schema> = {};
    for (const s of reponses) {
      responses[String(s)] = s === 204 ? { description: 'Réussi sans contenu.' } : json('Réponse.', { type: 'object' });
    }
    for (const s of refus) {
      responses[String(s)] = json('Requête refusée.', { $ref: '#/components/schemas/Erreur' });
    }
    ajouter(chemin, rl.methode.toLowerCase(), {
      tags: ['serveur'],
      operationId: `${rl.methode.toLowerCase()}_${slug(rl.chemin)}`,
      summary: `${rl.methode} ${rl.chemin}`,
      description: [description(rl.ligne), `Qui peut : ${a.texte}`].filter(Boolean).join('\n\n'),
      security: a.security,
      ...(tousParams.length ? { parameters: tousParams } : {}),
      ...(!depuisQuery && parametres.length
        ? { requestBody: corps({ type: 'object', properties: Object.fromEntries(parametres.map((p) => [camel(p.nom), schemaType(p.type)])), required: parametres.map((p) => camel(p.nom)) }) }
        : {}),
      responses: { ...responses, ...ERREURS },
    });
  }

  ajouter('/sante', 'get', {
    tags: ['serveur'],
    operationId: 'sante',
    summary: 'Le serveur et sa base répondent-ils ?',
    security: [],
    responses: { '200': { description: 'Oui.' }, '503': { description: 'Non : la base ne répond pas.' } },
  });
  ajouter('/auth/login', 'post', {
    tags: ['connexion'],
    operationId: 'connexion',
    summary: 'Se connecter',
    description: 'Rend un jeton porteur (`data.token`) et pose le cookie de session.',
    security: [],
    requestBody: corps({ type: 'object', properties: { email: { type: 'string', format: 'email' }, password: { type: 'string', format: 'password' } }, required: ['email', 'password'] }),
    responses: { '200': json('Connecté.', { type: 'object', properties: { data: { type: 'object', properties: { token: { type: 'string' } } } } }), '401': { description: 'E-mail ou mot de passe faux.' } },
  });

  const retenus = new Set<string>();
  const releverReferences = (valeur: unknown): void => {
    if (Array.isArray(valeur)) {
      for (const element of valeur) releverReferences(element);
      return;
    }
    if (!valeur || typeof valeur !== 'object') return;
    const objet = valeur as Record<string, unknown>;
    if (typeof objet.$ref === 'string' && objet.$ref.startsWith('#/components/schemas/')) {
      const nom = objet.$ref.slice('#/components/schemas/'.length);
      if (nom !== 'Erreur' && !retenus.has(nom) && tousLesSchemas[nom]) {
        retenus.add(nom);
        releverReferences(tousLesSchemas[nom]);
      }
    }
    for (const enfant of Object.values(objet)) releverReferences(enfant);
  };
  releverReferences(chemins);

  const schemas: Record<string, Schema> = {
    Erreur: { type: 'object', properties: { erreur: { type: 'string' } }, required: ['erreur'] },
  };
  for (const d of serveur.donnees) {
    const nom = nomSchema(d.nom);
    if (retenus.has(nom)) schemas[nom] = tousLesSchemas[nom]!;
  }

  return {
    openapi: '3.1.0',
    info: { title: `API du serveur « ${serveur.nom} »`, version: '1.0.0', description: `Produit par Humalis à partir de ${options.nom}. Les droits viennent des règles écrites dans le fichier.` },
    paths: chemins,
    components: {
      schemas,
      securitySchemes: {
        jeton: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT', description: 'Le jeton rendu par POST /auth/login.' },
        session: { type: 'apiKey', in: 'cookie', name: 'astratra_session', description: 'Le cookie de session posé à la connexion ; une écriture demande aussi l’en-tête x-csrf-token.' },
      },
    },
  };
}

const echapper = (t: unknown) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Le type lisible d'un schéma : « texte », « liste de nombre », « Commande »… */
function typeLisible(s: Schema | undefined): string {
  if (!s) return '';
  if (typeof s.$ref === 'string') return s.$ref.split('/').at(-1)!;
  if (s.type === 'array') return `liste de ${typeLisible(s.items as Schema)}`;
  const noms: Record<string, string> = { string: 'texte', number: 'nombre', integer: 'nombre entier', boolean: 'vrai ou faux', object: 'fiche' };
  const base = noms[String(s.type)] ?? String(s.type ?? '');
  return s.format === 'date' ? 'date' : base;
}

/** Les champs d'un schéma, en tableau. */
function tableChamps(schema: Schema | undefined, schemas: Record<string, Schema>): string {
  const cible = schema && typeof schema.$ref === 'string' ? schemas[schema.$ref.split('/').at(-1)!] : schema;
  const proprietes = (cible?.properties ?? {}) as Record<string, Schema>;
  const requis = new Set((cible?.required ?? []) as string[]);
  const lignes = Object.entries(proprietes).map(([nom, s]) => {
    const notes = [s.readOnly ? 'décidé par le serveur' : requis.has(nom) ? 'obligatoire' : 'facultatif', s.minimum !== undefined ? `au moins ${s.minimum}` : '', s.maximum !== undefined ? `au plus ${s.maximum}` : '', s.maxLength !== undefined ? `${s.maxLength} caractères au plus` : '', Array.isArray(s.enum) ? `parmi ${s.enum.join(', ')}` : '', s.format === 'email' ? 'e-mail' : '', s.description ? String(s.description) : ''].filter(Boolean).join(' ; ');
    return `<tr><td><code>${echapper(nom)}</code></td><td>${echapper(typeLisible(s))}</td><td>${echapper(notes)}</td></tr>`;
  });
  return lignes.length ? `<table><thead><tr><th>Champ</th><th>Type</th><th>Notes</th></tr></thead><tbody>${lignes.join('')}</tbody></table>` : '';
}

/** La page de lecture de l'API (/documentation) : du HTML écrit à la compilation, sans script ni service extérieur. */
/** Le style des pages de documentation : sans script ni ressource extérieure (CSP_DOCUMENTATION). */
const STYLE_DOCUMENTATION = `:root { --fond: #fbfbfa; --texte: #1d1d1b; --doux: #5c5c58; --bord: #e2e1dc; --code: #f1f0ec; --lire: #1f6f43; --ecrire: #8a5a00; --effacer: #a12a2a; }
@media (prefers-color-scheme: dark) { :root { --fond: #161615; --texte: #ecebe6; --doux: #a6a59f; --bord: #34332f; --code: #23221f; --lire: #6fcf97; --ecrire: #f2c063; --effacer: #f08080; } }
body { margin: 0; background: var(--fond); color: var(--texte); font: 16px/1.55 system-ui, sans-serif; }
main { max-width: 860px; margin: 0 auto; padding: 32px 16px 64px; }
h1 { font-size: 1.6rem; margin: 0 0 4px; } h2 { margin-top: 40px; border-bottom: 1px solid var(--bord); padding-bottom: 6px; text-transform: capitalize; }
h3 { font-size: 1.05rem; margin: 24px 0 4px; } h4 { font-size: .85rem; text-transform: uppercase; letter-spacing: .04em; color: var(--doux); margin: 14px 0 4px; }
p { margin: 6px 0; } .resume { color: var(--doux); } code { background: var(--code); padding: 1px 5px; border-radius: 4px; font-size: .9em; overflow-wrap: anywhere; }
.verbe { font: 600 .78rem ui-monospace, monospace; padding: 2px 6px; border-radius: 4px; border: 1px solid currentColor; }
.get { color: var(--lire); } .post, .patch { color: var(--ecrire); } .delete { color: var(--effacer); }
table { width: 100%; border-collapse: collapse; font-size: .92rem; display: block; overflow-x: auto; } th, td { text-align: left; padding: 6px 8px; border-bottom: 1px solid var(--bord); vertical-align: top; }
ul { margin: 4px 0; padding-left: 20px; } article { padding-bottom: 8px; }
`;

export function pageDocumentation(doc: Schema, serveur?: Pick<ServeurRI, 'nom' | 'projet'>): string {
  const enServices = serveur?.projet !== undefined;
  const schemaPublic = enServices ? `/openapi/${adresseDocumentationService(serveur!.nom)}.json` : '/openapi.json';
  const info = doc.info as { title: string; description: string };
  const schemas = ((doc.components as Schema).schemas ?? {}) as Record<string, Schema>;
  const chemins = doc.paths as Record<string, Record<string, Schema>>;
  const parTag = new Map<string, string[]>();
  for (const [chemin, verbes] of Object.entries(chemins)) {
    for (const [verbe, op] of Object.entries(verbes)) {
      const tag = ((op.tags as string[] | undefined) ?? ['api'])[0]!;
      const corps = ((op.requestBody as Schema | undefined)?.content as Schema | undefined)?.['application/json'] as Schema | undefined;
      const reponses = Object.entries((op.responses ?? {}) as Record<string, Schema>).map(([code, r]) => `<li><code>${code}</code> ${echapper(r.description)}</li>`).join('');
      const bloc = `<article id="${echapper(op.operationId)}"><h3><span class="verbe ${verbe}">${verbe.toUpperCase()}</span> <code>${echapper(chemin)}</code></h3><p class="resume">${echapper(op.summary)}</p>${op.description ? `<p>${echapper(op.description).replace(/\n\n/g, '</p><p>')}</p>` : ''}${corps ? `<h4>Corps envoyé</h4>${tableChamps(corps.schema as Schema, schemas)}` : ''}<h4>Réponses</h4><ul>${reponses}</ul></article>`;
      parTag.set(tag, [...(parTag.get(tag) ?? []), bloc]);
    }
  }
  const sections = [...parTag].map(([tag, blocs]) => `<section><h2>${echapper(tag)}</h2>${blocs.join('')}</section>`).join('');
  const donnees = Object.entries(schemas).filter(([nom]) => nom !== 'Erreur').map(([nom, s]) => `<article><h3>${echapper(nom)}</h3>${s.description ? `<p>${echapper(s.description)}</p>` : ''}${tableChamps(s, schemas)}</article>`).join('');
  return signerHtml(`<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${echapper(info.title)}</title>
<style>
${STYLE_DOCUMENTATION}</style>
</head>
<body>
<main>
${enServices ? '<p class="resume"><a href="/documentation">Tous les services du projet</a></p>\n' : ''}<h1>${echapper(info.title)}</h1>
<p class="resume">${echapper(info.description)} La description complète, pour un outil : <a href="${schemaPublic}">${schemaPublic}</a>.</p>
${sections}
<section><h2>Données</h2>${donnees}</section>
</main>
</body>
</html>
`);
}

/**
 * La page d'accueil de la documentation d'un projet en services : la liste des services documentés, chacun avec sa
 * page et son document. Écrite à la compilation, sans script ni service extérieur (CSP_DOCUMENTATION). Un service
 * réservé aux admins y figure, signalé : sa page et son document refusent toujours les autres (401, 403).
 */
export function pageAccueilDocumentation(services: readonly ServiceDocumente[]): string {
  const lignes = services.map((s) => `<li><a href="/documentation/${s.adresse}">${echapper(s.nom)}</a> — <a href="/openapi/${s.adresse}.json"><code>/openapi/${s.adresse}.json</code></a>${s.pourAdmin ? ' <span class="resume">(réservée aux admins)</span>' : ''}</li>`).join('\n');
  return signerHtml(`<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Documentation de l'API</title>
<style>
${STYLE_DOCUMENTATION}</style>
</head>
<body>
<main>
<h1>Documentation de l'API</h1>
<p class="resume">Le projet est fait de plusieurs services ; chacun a sa page de lecture et sa description complète (OpenAPI 3.1), pour un outil.</p>
<ul>
${lignes}
</ul>
</main>
</body>
</html>
`);
}
