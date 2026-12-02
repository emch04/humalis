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
 */
import { DECALAGE, ligneLocale } from '../../fichiers.js';
import { simplifier } from '../../analyse/elements.js';
import type { QuiPeut, ServeurRI, TypeChamp } from '../../ri/types.js';
import { camel } from '../web/noms.js';

export const CSP_DOCUMENTATION = "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

/** Les routes Express acceptent aussi une barre finale et ignorent la casse. */
export function cheminDocumentationApi(chemin: string): '/openapi.json' | '/documentation' | undefined {
  const adresse = chemin.replace(/\/$/, '').toLowerCase();
  if (adresse === '/openapi.json' || adresse === '/documentation') return adresse;
  return undefined;
}

type Schema = Record<string, unknown>;
type Champ = ServeurRI['donnees'][number]['champs'][number];

const slug = (nom: string) => simplifier(nom).replace(/_/g, '-');
const adresseApi = (adresse: string) => `/api/${adresse.replace(/^\/+/, '')}`;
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
  const schemas: Record<string, Schema> = {
    Erreur: { type: 'object', properties: { erreur: { type: 'string' } }, required: ['erreur'] },
  };
  for (const d of serveur.donnees) {
    const champs = d.champs.filter((c) => c.nom !== 'id');
    schemas[nomSchema(d.nom)] = {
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
    const base = adresseApi(route.adresse);
    const ref = { $ref: `#/components/schemas/${nomSchema(route.donnee)}` };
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
    const lister = operation('lire', `lister_${slug(tag)}`, `La liste des fiches « ${route.donnee} »`, { parameters: filtres, responses: { '200': json('Les fiches visibles.', { type: 'array', items: ref }), ...ERREURS } });
    if (lister) ajouter(base, 'get', lister);
    const creer = operation('creer', `creer_${slug(tag)}`, `Créer une fiche « ${route.donnee} »`, { requestBody: corps(ref), responses: { '201': json('La fiche créée.', ref), ...ERREURS } });
    if (creer) ajouter(base, 'post', creer);
    const lireUn = operation('lire', `lire_${slug(tag)}`, `Une fiche « ${route.donnee} »`, { parameters: [parId], responses: { '200': json('La fiche.', ref), '404': json('Introuvable.', { $ref: '#/components/schemas/Erreur' }), ...ERREURS } }, route.droits.lireUn ?? route.droits.lire);
    if (lireUn) ajouter(`${base}/{id}`, 'get', lireUn);
    const modifier = operation('modifier', `modifier_${slug(tag)}`, `Modifier une fiche « ${route.donnee} »`, { parameters: [parId], requestBody: corps({ ...ref, description: 'Seuls les champs envoyés changent.' }), responses: { '200': json('La fiche modifiée.', ref), '404': json('Introuvable.', { $ref: '#/components/schemas/Erreur' }), ...ERREURS } });
    if (modifier) ajouter(`${base}/{id}`, 'patch', modifier);
    const supprimer = operation('supprimer', `supprimer_${slug(tag)}`, `Supprimer une fiche « ${route.donnee} »`, { parameters: [parId], responses: { '204': { description: 'Supprimée.' }, '404': json('Introuvable.', { $ref: '#/components/schemas/Erreur' }), ...ERREURS } });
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
        parameters: [parId],
        ...(parametres.length ? { requestBody: corps({ type: 'object', properties: Object.fromEntries(parametres.map((p) => [camel(p.nom), schemaType(p.type)])), required: parametres.map((p) => camel(p.nom)) }) } : {}),
        responses: { '200': json('La fiche après l’action.', ref), '404': json('Introuvable.', { $ref: '#/components/schemas/Erreur' }), ...ERREURS },
      });
    }
    for (const champ of route.payables ?? []) {
      ajouter(`${base}/payer/${slug(champ)}/{id}`, 'post', {
        tags: [tag],
        operationId: `payer_${simplifier(champ)}_${slug(tag)}`,
        summary: `Payer « ${champ} » d’une fiche « ${route.donnee} »`,
        description: 'Ouvre le paiement chez le service choisi dans le .env ; la fiche passe payée quand le service le confirme.',
        security: acces('connecte').security,
        parameters: [parId],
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
        responses: { '200': json('Le résumé, calculé par le serveur.', { type: 'object' }), ...ERREURS },
      });
    }
    if (route.bon && route.droits.lire) {
      ajouter(`${base}/{id}/bon`, 'get', {
        tags: [tag],
        operationId: `bon_${slug(tag)}`,
        summary: `Le bon en PDF d’une fiche « ${route.donnee} »`,
        security: acces(route.droits.lire).security,
        parameters: [parId],
        responses: { '200': { description: 'Le PDF.', content: { 'application/pdf': { schema: { type: 'string', format: 'binary' } } } }, ...ERREURS },
      });
    }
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
export function pageDocumentation(doc: Schema): string {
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
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${echapper(info.title)}</title>
<style>
:root { --fond: #fbfbfa; --texte: #1d1d1b; --doux: #5c5c58; --bord: #e2e1dc; --code: #f1f0ec; --lire: #1f6f43; --ecrire: #8a5a00; --effacer: #a12a2a; }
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
</style>
</head>
<body>
<main>
<h1>${echapper(info.title)}</h1>
<p class="resume">${echapper(info.description)} La description complète, pour un outil : <a href="/openapi.json">/openapi.json</a>.</p>
${sections}
<section><h2>Données</h2>${donnees}</section>
</main>
</body>
</html>
`;
}
