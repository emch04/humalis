/**
 * MCP dans les deux sens sur le serveur (Zone 4, étape IA3 : P15 et P16).
 *
 * - P15 (client MCP dans un agent) : « peut utiliser les outils de "meteo" » → réglé dans le .env
 *   (HUMALIS_MCP_METEO_ADRESSE, HUMALIS_MCP_METEO_JETON), jamais dans le programme ; @astratra/mcp 1.1.0
 *   (norme 2026-07-28, repli 2025-11-25) ; descriptions et résultats passés par @astratra/ai/guards ;
 *   préfixe mcp_<source>_ empêchant toute collision avec les actions du programme ; bornes strictes ;
 *   empreinte SHA-256 vérifiée avant chaque appel (anti rug pull) ; journal des étapes.
 * - P16 (serveur MCP HTTP streamable) : « route "outils" : agent externe connecte peut … » → point
 *   /api/outils sur @astratra/mcp 1.1.0 (createStreamableHttpHandler) + métadonnées RFC 9728 ;
 *   jeton porteur vérifié par @astratra/security (verifyJwt + RevocationStore + usersStore), audience
 *   limitée au point MCP, durée courte, refusé sur les routes humaines (jamais d'auto-approbation) ;
 *   droits, séparation et file d'accords IA2 (@astratra/agent) vérifiés à chaque appel.
 */
import type { RouteMcpRI, ServeurRI, TypeChamp } from '../../ri/types.js';
import { simplifier } from '../../analyse/elements.js';
import { variableIa } from '../../analyse/noms-ia.js';
import { camel, pascal } from '../web/noms.js';
import { champsRendus } from './evolution.js';
import { conditionsDe, estSeparee } from './separation.js';

/** Les noms uniques des serveurs MCP extérieurs déclarés dans les agents (P15). */
export function sourcesMcpDuServeur(serveur: ServeurRI): string[] {
  const vus = new Set<string>();
  const liste: string[] = [];
  for (const agent of serveur.agents ?? []) {
    for (const outil of agent.outils) {
      if (outil.genre === 'mcp' && !vus.has(outil.source)) {
        vus.add(outil.source);
        liste.push(outil.source);
      }
    }
  }
  return liste;
}

/** Au moins un agent utilise un serveur MCP extérieur (P15). */
export const avecMcpClient = (serveur: ServeurRI): boolean => sourcesMcpDuServeur(serveur).length > 0;

/** Au moins une route expose des outils MCP aux agents extérieurs (P16). */
export const avecMcpServeur = (serveur: ServeurRI): boolean => Boolean(serveur.routesMcp?.length);

/** Au moins un agent attend un accord humain avant chaque appel d'un outil MCP extérieur (« … avec accord »). */
export const avecAccordsOutilsMcp = (serveur: ServeurRI): boolean =>
  Boolean(serveur.agents?.some((a) => a.outils.some((o) => o.genre === 'mcp' && o.accord !== undefined)));

/** Le serveur utilise MCP dans un sens ou dans l'autre. */
export const avecMcp = (serveur: ServeurRI): boolean => avecMcpClient(serveur) || avecMcpServeur(serveur);

/** Au moins une route MCP utilise « avec accord ». */
export const avecAccordsMcp = (serveur: ServeurRI): boolean =>
  Boolean(serveur.routesMcp?.some((r) => r.outils.some((o) => o.genre === 'faire' && o.accord !== undefined)));

const identAction = (routeVar: string, actionNom: string) => `executerAction_${routeVar}_${simplifier(actionNom)}`;

function schemaParametre(type: TypeChamp): Record<string, unknown> {
  switch (type.genre) {
    case 'nombre': return { type: 'number' };
    case 'booleen': return { type: 'boolean' };
    case 'liste': return { type: 'array', items: schemaParametre(type.de) };
    default: return { type: 'string' };
  }
}

function filtreChampsRendus(serveur: ServeurRI, nomDonnee: string): string {
  const donnee = serveur.donnees.find((d) => d.nom === nomDonnee);
  if (!donnee) return '(f: Record<string, unknown>) => f';
  const secrets = new Set(donnee.champs.filter((c) => c.enSecret).map((c) => camel(c.nom)));
  const gardes = champsRendus(serveur, donnee, camel);
  const visibles = gardes ? ['id', ...gardes.filter((c) => !secrets.has(c))] : undefined;
  if (visibles) {
    return `(f: Record<string, unknown>) => Object.fromEntries(${JSON.stringify([...new Set(visibles)])}.filter((c) => c in f).map((c) => [c, f[c]]))`;
  }
  if (secrets.size === 0) return '(f: Record<string, unknown>) => f';
  return `(f: Record<string, unknown>) => Object.fromEntries(Object.entries(f).filter(([c]) => !${JSON.stringify([...secrets])}.includes(c)))`;
}

function droitLectureDe(qui: string | null, aConditions: boolean): string {
  if (qui === 'tout_le_monde' || qui === 'connecte') return '(_m: { role: string }) => true';
  if (qui === 'admin') return '(m: { role: string }) => m.role === "admin"';
  if (qui && qui.startsWith('role:')) {
    const roles = qui.slice(5).split(',');
    return aConditions ? '(_m: { role: string }) => true' : `(m: { role: string }) => m.role === "admin" || ${JSON.stringify(roles)}.includes(m.role)`;
  }
  return aConditions ? '(_m: { role: string }) => true' : '(m: { role: string }) => m.role === "admin"';
}

/** Les variables .env.exemple pour MCP (P15 et P16). */
export function envMcp(serveur: ServeurRI): string {
  const lignes: string[] = [];
  for (const source of sourcesMcpDuServeur(serveur)) {
    const v = 'HUMALIS_MCP_' + variableIa(source);
    lignes.push(
      `# Serveur MCP extérieur « ${source} » (« peut utiliser les outils de "${source}" ») : rien par défaut.`,
      `# Avec un jeton, https:// est obligatoire (http:// seulement vers cette machine : localhost, 127.0.0.1).`,
      `${v}_ADRESSE=`,
      `${v}_JETON=`,
    );
  }
  if (avecMcpServeur(serveur)) {
    lignes.push(
      `# Routes MCP exposées aux agents extérieurs (« agent externe … ») : l'agent se connecte par OAuth 2.1 (consentement`,
      `# de la personne dans l'application, /oauth/authorize ; ses agents autorisés : /oauth/autorisations).`,
      `# Obligatoire en production : l'adresse publique (https://api.exemple.fr). L'émetteur OAuth, la ressource MCP et`,
      `# l'audience des jetons la commencent ; sans elle, seul http://127.0.0.1 est accepté (essais sur cette machine).`,
      'HUMALIS_ADRESSE=',
      `# Agents connus d'avance (jamais lus sur le réseau), en JSON : [{"client_id":"https://agent.exemple.fr/client.json",`,
      `# "redirect_uris":["https://agent.exemple.fr/retour"],"client_name":"Assistant"}]. Les autres se décrivent par leur`,
      `# document https:// (lu sans suivre d'adresse privée), sauf avec HUMALIS_MCP_CLIENTS_CONNUS_SEULEMENT=oui.`,
      'HUMALIS_MCP_CLIENTS=',
      'HUMALIS_MCP_CLIENTS_CONNUS_SEULEMENT=',
      `# Demandes par minute et par adresse sur les routes OAuth (60 par défaut).`,
      'HUMALIS_LIMITE_OAUTH=',
      `# Origines navigateur autorisées au point MCP, séparées par des virgules (vide : toute origine navigateur est refusée).`,
      'HUMALIS_MCP_ORIGINES=',
      `# Durée de vie d'un jeton d'accès d'agent externe, en secondes (OAuth : 300 par défaut ; jeton fait à la main par`,
      `# POST /auth/mcp/jeton, en transition : 900 par défaut ; 3600 au plus).`,
      'HUMALIS_MCP_JETON_DUREE=',
    );
  }
  return lignes.length ? lignes.join('\n') + '\n' : '';
}

/** Ce que le LISEZMOI du serveur produit dit de MCP (P15 et P16). */
export function lisezmoiMcp(serveur: ServeurRI): string {
  const lignes: string[] = [];
  const sources = sourcesMcpDuServeur(serveur);
  if (sources.length) {
    lignes.push(`\nLes outils des serveurs MCP extérieurs (${sources.map((s) => `« ${s} »`).join(', ')}) : l'adresse et le jeton facultatif se règlent dans le \`.env\` (${sources.map((s) => `\`HUMALIS_MCP_${variableIa(s)}_ADRESSE\``).join(', ')} et \`…_JETON\`), rien par défaut ; https:// obligatoire hors de cette machine. Leurs descriptions et leurs résultats passent par les garde-fous de \`@astratra/ai/guards\` comme toute donnée lue ; un outil extérieur est préfixé \`mcp_<serveur>_\`, revérifié avant chaque appel (un outil qui change est refusé), et noté dans le journal des étapes (\`src/humalis/mcp.ts\`).`);
    const avecAccord = (serveur.agents ?? []).flatMap((a) => a.outils.flatMap((o) => (o.genre === 'mcp' && o.accord !== undefined ? [{ agent: a.nom, source: o.source, accord: o.accord }] : [])));
    for (const x of avecAccord) {
      lignes.push(`\nL'agent « ${x.agent} » utilise les outils de « ${x.source} » avec accord${x.accord === 'personne' ? '' : ` de ${x.accord}`} : chaque appel attend ${x.accord === 'personne' ? "l'accord de la personne pour qui l'agent agit" : `l'accord d'un compte du rôle ${x.accord} (ou d'un admin)`} dans l'application (\`/auth/agents/accords\`, la carte d'accord des pages), à usage unique et 15 minutes au plus. Rien n'est appelé avant ; à l'accord, l'outil est relu et n'est appelé, une fois, avec les arguments gardés par le serveur, que s'il n'a pas changé depuis la demande.`);
    }
  }
  for (const rm of serveur.routesMcp ?? []) {
    const adresse = '/api/' + rm.adresse.replace(/^\/+|\/+$/g, '');
    lignes.push(`\nLe point MCP \`${adresse}\` (HTTP « streamable », norme 2026-07-28, repli 2025-11-25) offre aux agents extérieurs ${rm.outils.map((o) => (o.genre === 'lire' ? `\`lire_${simplifier(o.donnee)}\`` : `\`faire_${simplifier(o.action)}_${simplifier(o.donnee)}\``)).join(', ')}, avec les droits et la séparation des routes, vérifiés à chaque appel. L'agent agit au nom d'un compte et se connecte par OAuth 2.1 (serveur d'autorisation de \`@astratra/security\`, métadonnées à \`/.well-known/oauth-authorization-server/oauth\`) : la personne connectée consent sur \`/oauth/authorize\` (pour elle seule), PKCE S256 obligatoire, jeton d'accès limité à ce point (audience), court, rafraîchi par rotation, révocable (\`POST /oauth/revoke\`), jamais une session ; ses agents autorisés se voient et se retirent sur \`/oauth/autorisations\`. En transition, la personne peut encore créer un jeton à la main (\`POST /auth/mcp/jeton\`, \`{ route: "${rm.adresse}" }\`, \`GET /auth/mcp/jetons\`, \`DELETE /auth/mcp/jetons/:jti\`), 15 minutes par défaut. Une action « avec accord » attend l'accord de la personne dans l'application (\`/auth/agents/accords\`), jamais celui de l'agent. Les métadonnées de ressource protégée (RFC 9728) sont à \`/.well-known/oauth-protected-resource${adresse}\` ; \`HUMALIS_ADRESSE\` (https://) est obligatoire en production.`);
  }
  return lignes.join('\n');
}

/** Le bloc de montage du serveur MCP dans `creerServeur` (`extendRoutes`). */
export function codeMcp(serveur: ServeurRI, avecAgentsServeur: boolean): string {
  if (!avecMcpServeur(serveur)) return '';
  const routesMcp = serveur.routesMcp ?? [];
  const defs = routesMcp.map((rm: RouteMcpRI) => {
    const outils = rm.outils.map((o) => {
      if (o.genre === 'lire') {
        const route = serveur.routes.find((r) => r.donnee === o.donnee && (r.droits.lire !== null || conditionsDe(r, 'lire').length > 0))!;
        const donnee = serveur.donnees.find((d) => d.nom === o.donnee)!;
        const routeVar = `route${pascal(route.adresse)}`;
        const separee = estSeparee(donnee, route);
        const conds = conditionsDe(route, 'lire').length > 0;
        const verif = droitLectureDe(route.droits.lire, conds);
        const filtrer = filtreChampsRendus(serveur, o.donnee);
        return `{
          genre: 'lire' as const,
          donnee: ${JSON.stringify(o.donnee)},
          qui: ${JSON.stringify(o.qui)},
          lire: async (id: string | undefined, moi: Moi, limite = 20) => {
            const nettoyer = ${filtrer};
            if (!(${verif})(moi)) throw Object.assign(new Error(${JSON.stringify(`vous n'avez pas le droit de lire ${o.donnee}`)}), { statut: 403 });
            ${separee ? `{
              const portee = porteeDe(moi, separation${routeVar}, regles${routeVar}.lire);
              if (!portee) throw Object.assign(new Error(REFUS_FICHES), { statut: 403 });
              if (id !== undefined) {
                const fiche = await stockages.${camel(o.donnee)}.trouver(id);
                return fiche && dansPortee(fiche, portee) ? [nettoyer(fiche)] : [];
              }
              return (await listerDans(stockages.${camel(o.donnee)}, { egal: {}, limite }, portee)).map(nettoyer);
            }` : `{
              if (id !== undefined) {
                const fiche = await stockages.${camel(o.donnee)}.trouver(id);
                return fiche ? [nettoyer(fiche)] : [];
              }
              return (await stockages.${camel(o.donnee)}.lister({ egal: {}, limite })).map(nettoyer);
            }`}
          },
        }`;
      }
      const route = serveur.routes.find((r) => r.donnee === o.donnee && r.actions?.some((a) => a.nom === o.action))!;
      const action = route.actions!.find((a) => a.nom === o.action)!;
      const routeVar = `route${pascal(route.adresse)}`;
      const fn = identAction(routeVar, action.nom);
      const paramsSchema = Object.fromEntries((action.parametres ?? []).map((p) => [camel(p.nom), schemaParametre(p.type)]));
      const filtrer = filtreChampsRendus(serveur, o.donnee);
      return `{
        genre: 'faire' as const,
        action: ${JSON.stringify(o.action)},
        donnee: ${JSON.stringify(o.donnee)},
        qui: ${JSON.stringify(o.qui)},
        quiAction: ${JSON.stringify(action.qui)},
        ${o.accord !== undefined ? `accord: ${JSON.stringify(o.accord)},` : ''}
        parametres: ${JSON.stringify(paramsSchema)},
        executer: async (id: string, parametres: Record<string, unknown>, moi: Moi, req?: unknown) => {
          const resultat = await ${fn}(id, parametres, moi, req);
          if (!resultat) throw Object.assign(new Error(introuvable(${JSON.stringify(o.donnee)})), { statut: 404 });
          return (${filtrer})(resultat);
        },
      }`;
    });
    return `      ${JSON.stringify(rm.adresse)}: {
        adresse: ${JSON.stringify(rm.adresse)},
        outils: [${outils.join(',\n')}],
      }`;
  });

  const montages = routesMcp.map((rm) => {
    const adr = rm.adresse.replace(/^\/+|\/+$/g, '');
    return `        cible.all('/api/${adr}', limiteMcp, mcpHumalis.routeMcp(${JSON.stringify(rm.adresse)}));
        cible.get('/.well-known/oauth-protected-resource/api/${adr}', limiteMcp, mcpHumalis.routeMetadonnees(${JSON.stringify(rm.adresse)}));`;
  });
  const premiere = routesMcp[0]!.adresse;
  const accordsAutonomes = avecAccordsMcp(serveur) && !avecAgentsServeur
    ? `      const routeAccordsMcp = express.Router();
      routeAccordsMcp.get('/', ...acces.connecte, mcpHumalis.routeListerAccords);
      routeAccordsMcp.post('/:id', ...acces.connecte, csrfMiddleware, mcpHumalis.routeTrancherAccord);
      app.use('/auth/agents/accords', routeAccordsMcp);`
    : '';

  return `      // Les routes MCP pour agents extérieurs (IA3, P16) : HTTP streamable 2026-07-28 + RFC 9728 + jetons bornés.
      const mcpHumalis = creerServeurMcp({
        nomServeur: ${JSON.stringify(serveur.nom)},
        routes: {
${defs.join(',\n')}
        },
        usersStore,
        revocations,
        // La clé des jetons d'agent externe est tirée de ce secret (HKDF), jamais la même que celle des sessions.
        secretSessions: jwtSecret,
        env: process.env,
        ${avecAccordsMcp(serveur) ? `...(magasinAccords ? { magasinAccords } : {}),` : ''}
        ${avecAgentsServeur && avecAccordsMcp(serveur) ? 'accordsPartages: agentsHumalis.accordsPartages,' : ''}
        // OAuth 2.1 (@astratra/security) : la garde des sessions dit qui consent ; les autorisations dans la base.
        gardeSession: authMiddleware,
        ...(magasinOAuth ? { magasinOAuth } : {}),
        limitesOAuth: cacheHumalis.limites('oauth') as unknown as RateLimitStore,
      });
      // Monté sur « avant » (hors mongoSanitize, qui retire les clés à points comme io.modelcontextprotocol/protocolVersion).
      const limiteMcp = createApiLimiter({
        ...(process.env.HUMALIS_LIMITE_API ? { max: Number(process.env.HUMALIS_LIMITE_API) } : {}),
        store: cacheHumalis.limites('api'),
      }) as unknown as RequestHandler;
      monterMcp = (cible) => {
        // Le serveur d'autorisation OAuth (RFC 8414, consentement, jetons, révocation, liste des autorisations).
        cible.use(mcpHumalis.routeOAuth);
${montages.join('\n')}
        cible.get('/.well-known/oauth-protected-resource', limiteMcp, mcpHumalis.routeMetadonnees(${JSON.stringify(premiere)}));
      };
      const routeJetonsMcp = express.Router();
      routeJetonsMcp.post('/jeton', ...acces.connecte, csrfMiddleware, mcpHumalis.routeCreerJeton);
      routeJetonsMcp.get('/jetons', ...acces.connecte, mcpHumalis.routeListerJetons);
      routeJetonsMcp.delete('/jetons/:jti', ...acces.connecte, csrfMiddleware, mcpHumalis.routeRevoquerJeton);
      app.use('/auth/mcp', routeJetonsMcp);
${accordsAutonomes}
`;
}

/** Dans `src/demarrer.ts` : les accords MCP (P16 avec accord sans bloc agent) et les autorisations OAuth dans la base. */
export function demarrerMcp(serveur: ServeurRI, avecAgentsServeur: boolean): string {
  const accords = avecAgentsServeur || !avecAccordsMcp(serveur) ? '' : `, ...(pool ? { magasinAccords: magasinAccordsMcpPostgres(pool) } : sqlite ? { magasinAccords: magasinAccordsMcpSqlite(sqlite) } : {})`;
  const oauth = avecMcpServeur(serveur) ? `, ...(pool ? { magasinOAuth: magasinOAuthBase(pool) } : sqlite ? { magasinOAuth: magasinOAuthBase(sqlite) } : {})` : '';
  return accords + oauth;
}

/** Au démarrage : les autorisations OAuth des agents extérieurs se rangent dans PostgreSQL, SQLite ou en mémoire. */
export function verifDemarrageMcp(serveur: ServeurRI): string {
  if (!avecMcpServeur(serveur)) return '';
  return `if (mysql || documents) {
  arreter("Les autorisations OAuth des agents extérieurs (route MCP « agent externe … ») se rangent dans PostgreSQL, SQLite ou en mémoire : MySQL, MariaDB et les bases de documents ne les portent pas encore.");
}
`;
}

/**
 * Produit `src/humalis/mcp.ts` adapté aux capacités réellement utilisées par le serveur :
 * - P15 (client MCP) n'importe `@astratra/ai` / `@astratra/ai/guards` que si un agent utilise P15 ;
 * - P16 (serveur MCP) n'importe `@astratra/security` que si une route MCP existe ;
 * - `@astratra/agent` n'est importé que si une route MCP utilise `avec accord`.
 */
export function mcpTs(options: { client: boolean; serveur: boolean; accords: boolean; accordsAutonomes: boolean }): string {
  const parties: string[] = [];

  // En-tête & imports communs
  const imports: string[] = [
    `import { ${[...(options.client ? ['createHash'] : []), ...(options.serveur ? ['hkdfSync', 'randomBytes', 'randomUUID'] : [])].join(', ')} } from 'node:crypto';`,
  ];
  if (options.serveur) {
    imports.push("import express, { type Request, type RequestHandler, type Response } from 'express';");
    imports.push("import type { UsersStore } from '@astratra/saas-kit';");
    imports.push("import { createMemoryOAuthStore, createOAuthAuthorizationServer, createOAuthClientMetadataReader, createPostgresOAuthStore, parseCookieHeader, postgresOAuthSchema, signJwt, verifyJwt, type OAuthClientMetadata, type OAuthConsent, type OAuthStore, type RateLimitStore, type RevocationStore } from '@astratra/security';");
  }
  const importsMcp: string[] = [];
  if (options.client) importsMcp.push('checkArguments', 'createMcpClient', 'createStreamableHttpClientTransport', 'type ToolDefinition', 'type Transport');
  if (options.serveur) importsMcp.push('canonicalResourceUri', 'createMcpServer', 'createStreamableHttpHandler', 'type AuthContext', 'type StreamableHttpHandler');
  imports.push(`import { ${importsMcp.join(', ')} } from '@astratra/mcp';`);

  if (options.client) {
    imports.push("import type { NativeTool } from '@astratra/ai';");
    imports.push("import type { GuardRun, Guards } from '@astratra/ai/guards';");
  }
  if (options.accords) {
    imports.push(`import { ApprovalError, createApprovalQueue, createMemoryApprovalStore, ${options.accordsAutonomes ? 'createPostgresApprovalStore, createSqliteApprovalStore, postgresApprovalSchema, ' : ''}type ApprovalAction, type ApprovalStore } from '@astratra/agent';`);
  }
  if (options.accordsAutonomes) {
    imports.push("import type pg from 'pg';");
  }

  parties.push(imports.join('\n') + '\n');

  parties.push(String.raw`/**
 * Produit par Humalis : MCP dans les deux sens (Zone 4, IA3 : P15 et P16), sur @astratra/mcp 1.1.0.
 * Norme 2026-07-28 sans état par défaut, repli automatique sur 2025-11-25.
 */

const snakeMcp = (texte: string): string =>
  texte.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'x';

export function variableMcp(nom: string): string {
  return nom.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}

export function surLaMachineMcp(adresse: string): boolean {
  let hote: string;
  try {
    hote = new URL(adresse).hostname.toLowerCase();
  } catch {
    return false;
  }
  return hote === 'localhost' || hote.endsWith('.localhost') || /^127(\.\d{1,3}){3}$/.test(hote) || hote === '[::1]';
}
`);

  if (options.client) {
    parties.push(String.raw`
/* ─── P15 : Client MCP extérieur pour les agents ────────────────────────────────────────────── */

const OUTILS_MCP_MAX = 32;
const PAGES_MCP_MAX = 10;
const DESCRIPTION_MCP_MAX = 400;
const DESCRIPTION_PARAM_MCP_MAX = 120;
const PROPRIETES_SCHEMA_MAX = 20;
const PROFONDEUR_SCHEMA_MAX = 4;
const RESULTAT_MCP_MAX = 16_000;
const DELAI_MCP_DEFAUT_MS = 15_000;
const MESSAGE_MCP_MAX_OCTETS = 256 * 1024;
const FLUX_MCP_MAX_OCTETS = 512 * 1024;
const CLES_INTERDITES = new Set(['__proto__', 'constructor', 'prototype']);
const NOM_OUTIL_VALIDE = /^[a-z][a-z0-9_]{0,63}$/;
// Le nom d'origine d'un outil extérieur (norme MCP : lettres, chiffres, _ - .) et d'un paramètre : rien d'autre ne passe,
// pour qu'aucune consigne ne puisse se cacher dans un nom (les noms ne passent pas par les garde-fous, les descriptions si).
const NOM_ORIGINE_VALIDE = /^[A-Za-z0-9_.-]{1,64}$/;
const NOM_PARAMETRE_VALIDE = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/;

export interface ReglageMcpClient {
  adresse: string;
  jeton: string;
}

/** Lit HUMALIS_MCP_<SOURCE>_ADRESSE et _JETON depuis le .env. Rien par défaut ; https obligatoire avec jeton hors machine. */
export function reglagesMcp(env: Record<string, string | undefined>, source: string): ReglageMcpClient | { manque: string } {
  const v = 'HUMALIS_MCP_' + variableMcp(source);
  const adresse = (env[v + '_ADRESSE'] ?? '').trim();
  const jeton = (env[v + '_JETON'] ?? '').trim();
  if (!adresse) {
    return { manque: 'le serveur MCP « ' + source + ' » n’est pas réglé : renseignez ' + v + '_ADRESSE dans le .env' };
  }
  let parsed: URL;
  try {
    parsed = new URL(adresse);
  } catch {
    return { manque: v + '_ADRESSE doit être une adresse https:// ou http:// valide' };
  }
  if (parsed.username || parsed.password) {
    return { manque: v + '_ADRESSE ne doit pas contenir d’identifiants (utilisez ' + v + '_JETON)' };
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { manque: v + '_ADRESSE doit commencer par https:// ou http://' };
  }
  if (parsed.protocol === 'http:' && !surLaMachineMcp(adresse)) {
    return {
      manque: jeton
        ? v + '_ADRESSE doit commencer par https:// pour recevoir un jeton (http:// seulement vers cette machine : localhost, 127.0.0.1)'
        : v + '_ADRESSE doit commencer par https:// (http:// seulement vers cette machine : localhost, 127.0.0.1)',
    };
  }
  if (jeton && /[\r\n\s]/.test(jeton)) {
    return { manque: v + '_JETON ne doit pas contenir d’espace ni de retour à la ligne' };
  }
  return { adresse, jeton };
}

/** Nom préfixé d'un outil MCP extérieur : jamais de collision possible avec lire_*, faire_* ou confier_*. */
export function nomOutilMcp(source: string, nomOriginal: string): string | null {
  const brut = String(nomOriginal ?? '');
  if (!NOM_ORIGINE_VALIDE.test(brut) || CLES_INTERDITES.has(brut) || CLES_INTERDITES.has(brut.toLowerCase())) return null;
  const nom = ('mcp_' + snakeMcp(source) + '_' + snakeMcp(brut)).slice(0, 64);
  if (!NOM_OUTIL_VALIDE.test(nom) || !nom.startsWith('mcp_')) return null;
  return nom;
}

const sansControle = (texte: string): string =>
  texte.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, ' ').replace(/\s+/g, ' ').trim();

/** Sérialisation canonique à clés triées pour détecter toute mutation silencieuse d'un outil extérieur. */
function canonique(valeur: unknown, profondeur = 0): string {
  if (profondeur > 8 || valeur === null || typeof valeur !== 'object') return JSON.stringify(valeur ?? null);
  if (Array.isArray(valeur)) return '[' + valeur.map((v) => canonique(v, profondeur + 1)).join(',') + ']';
  const cles = Object.keys(valeur as Record<string, unknown>).filter((k) => !CLES_INTERDITES.has(k)).sort();
  return '{' + cles.map((k) => JSON.stringify(k) + ':' + canonique((valeur as Record<string, unknown>)[k], profondeur + 1)).join(',') + '}';
}

export function empreinteOutilMcp(def: Pick<ToolDefinition, 'name' | 'title' | 'description' | 'inputSchema'>): string {
  return createHash('sha256')
    .update(canonique({ name: def.name, title: def.title ?? '', description: def.description ?? '', inputSchema: def.inputSchema ?? null }))
    .digest('hex');
}

/**
 * Assainit et borne le schéma JSON d'un outil extérieur (profondeur, nombre de propriétés, types sûrs).
 * Collecte les descriptions de paramètres séparément pour qu'elles passent toutes par @astratra/ai/guards.
 */
function nettoyerSchemaMcp(
  brut: unknown,
  descriptionsParams: string[],
  profondeur = 0,
): Record<string, unknown> {
  if (profondeur > PROFONDEUR_SCHEMA_MAX || !brut || typeof brut !== 'object' || Array.isArray(brut)) {
    return { type: 'object', properties: {} };
  }
  const src = brut as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  const typesPermis = new Set(['object', 'string', 'number', 'integer', 'boolean', 'array']);
  if (typeof src.type === 'string' && typesPermis.has(src.type)) out.type = src.type;
  else if (profondeur === 0) out.type = 'object';
  if (typeof src.minimum === 'number' && Number.isFinite(src.minimum)) out.minimum = src.minimum;
  if (typeof src.maximum === 'number' && Number.isFinite(src.maximum)) out.maximum = src.maximum;
  if (typeof src.minLength === 'number' && Number.isInteger(src.minLength) && src.minLength >= 0) out.minLength = src.minLength;
  if (typeof src.maxLength === 'number' && Number.isInteger(src.maxLength) && src.maxLength >= 0) out.maxLength = src.maxLength;
  if (Array.isArray(src.enum)) {
    const vals = src.enum
      .filter((v) => (typeof v === 'string' && NOM_ORIGINE_VALIDE.test(v)) || (typeof v === 'number' && Number.isFinite(v)) || typeof v === 'boolean')
      .slice(0, 30);
    if (vals.length) out.enum = vals;
  }
  if (src.additionalProperties === false) out.additionalProperties = false;
  if (out.type === 'object' || (src.properties && typeof src.properties === 'object' && !Array.isArray(src.properties))) {
    out.type = 'object';
    const props: Record<string, unknown> = {};
    let n = 0;
    for (const [k, v] of Object.entries((src.properties ?? {}) as Record<string, unknown>)) {
      if (n >= PROPRIETES_SCHEMA_MAX) break;
      if (!NOM_PARAMETRE_VALIDE.test(k) || CLES_INTERDITES.has(k)) continue;
      if (v && typeof v === 'object' && !Array.isArray(v) && typeof (v as Record<string, unknown>).description === 'string') {
        const dp = sansControle(String((v as Record<string, unknown>).description)).slice(0, DESCRIPTION_PARAM_MCP_MAX);
        if (dp && descriptionsParams.length < PROPRIETES_SCHEMA_MAX) descriptionsParams.push(k + ': ' + dp);
      }
      props[k] = nettoyerSchemaMcp(v, descriptionsParams, profondeur + 1);
      n += 1;
    }
    out.properties = props;
    if (Array.isArray(src.required)) {
      const req = src.required.filter((r): r is string => typeof r === 'string' && Object.prototype.hasOwnProperty.call(props, r));
      if (req.length) out.required = req;
    }
  } else if (out.type === 'array' && src.items) {
    out.items = nettoyerSchemaMcp(src.items, descriptionsParams, profondeur + 1);
  }
  return out;
}

function extraireResultatMcp(resultat: { content?: Array<{ type: string; text?: string }>; structuredContent?: unknown }, maxChars: number): unknown {
  if (resultat?.structuredContent && typeof resultat.structuredContent === 'object') {
    const json = JSON.stringify(resultat.structuredContent);
    if (json.length <= maxChars) return resultat.structuredContent;
    return json.slice(0, maxChars) + '…';
  }
  const texte = (Array.isArray(resultat?.content) ? resultat.content : [])
    .filter((p) => p && p.type === 'text' && typeof p.text === 'string')
    .map((p) => p.text!)
    .join('\n')
    .slice(0, maxChars);
  try {
    return JSON.parse(texte);
  } catch {
    return texte;
  }
}

function masquerJeton(texte: string, jeton: string): string {
  if (!jeton) return texte;
  return texte.split(jeton).join('[jeton retiré]');
}

/** Retire le jeton d'une valeur quelconque (texte ou JSON) ; si le JSON ne se relit plus, rend le texte. */
function sansJeton(valeur: unknown, jeton: string): unknown {
  if (typeof valeur === 'string') return masquerJeton(valeur, jeton);
  if (!jeton) return valeur;
  const json = JSON.stringify(valeur ?? null);
  if (!json.includes(jeton)) return valeur;
  const masque = masquerJeton(json, jeton);
  try {
    return JSON.parse(masque);
  } catch {
    return masque;
  }
}

export interface ContexteChargementMcp {
  env: Record<string, string | undefined>;
  nomAgent: string;
  gardes: Guards;
  run: GuardRun;
  nomsReserves: Set<string>;
  noterEtape: (etape: {
    horodatage: string;
    agent: string;
    outil: string;
    arguments: Record<string, unknown>;
    statut: 'ok' | 'refus' | 'attente_accord' | 'erreur';
    resultat: string;
  }) => void;
  nettoyerArguments: (args: unknown) => Record<string, unknown>;
  abregerPropre: (valeur: unknown) => string;
  maintenant: () => number;
  signal?: AbortSignal;
  delaiMcpMs?: number;
  transportPourSource?: (source: string) => Transport | undefined;
  fetchMcp?: typeof fetch;
  empreintesConnues?: Map<string, string>;
  /**
   * « peut utiliser les outils de "…" avec accord » : au lieu d'appeler l'outil, la demande d'accord est enregistrée
   * par la file d'accords des agents ; ce qui est rendu au modèle dit que rien n'est encore appelé.
   */
  proposerAccordMcp?: (demande: DemandeAccordMcp) => Promise<unknown>;
}

/** Un serveur MCP extérieur d'un agent, et l'accord qu'exige chacun de ses appels (« avec accord [de <role>] »). */
export interface SourceMcp {
  source: string;
  accord?: 'personne' | string;
}

/** Ce que la file d'accords garde d'un appel d'outil extérieur en attente : rien d'autre ne sera appelé à l'accord. */
export interface DemandeAccordMcp {
  source: string;
  accord: 'personne' | string;
  /** Le nom de l'outil chez le serveur extérieur (au format vérifié de NOM_ORIGINE_VALIDE). */
  outil: string;
  /** Le nom montré au modèle (mcp_<source>_<outil>). */
  nomExpose: string;
  arguments: Record<string, unknown>;
  /** L'empreinte de la définition de l'outil au moment de la demande : l'accord ne vaut que pour celle-là. */
  empreinte: string;
}

/**
 * Connecte un agent aux serveurs MCP extérieurs qu'il déclare (P15).
 * Chaque description et chaque résultat passe par @astratra/ai/guards ; chaque outil est revérifié avant appel.
 */
export async function chargerOutilsMcp(
  sources: Array<string | SourceMcp>,
  ctx: ContexteChargementMcp,
): Promise<{ outils: NativeTool[]; fermer: () => Promise<void> }> {
  const outils: NativeTool[] = [];
  const clients: Array<{ close(): Promise<void> }> = [];
  const delaiMs = ctx.delaiMcpMs ?? DELAI_MCP_DEFAUT_MS;
  const empreintes = ctx.empreintesConnues ?? new Map<string, string>();
  const vus = new Set<string>(ctx.nomsReserves);

  for (const entree of sources) {
    const { source, accord } = typeof entree === 'string' ? { source: entree, accord: undefined } : entree;
    const transportPersonnalise = ctx.transportPourSource?.(source);
    let jeton = '';
    let transport: Transport;
    if (transportPersonnalise) {
      transport = transportPersonnalise;
    } else {
      const reglage = reglagesMcp(ctx.env, source);
      if ('manque' in reglage) {
        ctx.noterEtape({
          horodatage: new Date(ctx.maintenant()).toISOString(),
          agent: ctx.nomAgent,
          outil: 'mcp_' + snakeMcp(source),
          arguments: {},
          statut: 'erreur',
          resultat: ctx.abregerPropre(reglage.manque),
        });
        continue;
      }
      jeton = reglage.jeton;
      transport = createStreamableHttpClientTransport(reglage.adresse, {
        ...(jeton ? { token: jeton } : {}),
        ...(ctx.fetchMcp ? { fetch: ctx.fetchMcp } : {}),
        maxMessageBytes: MESSAGE_MCP_MAX_OCTETS,
        maxStreamBytes: FLUX_MCP_MAX_OCTETS,
      });
    }

    const client = createMcpClient({ name: 'humalis', version: '1.0.0' }, { timeoutMs: delaiMs, probeTimeoutMs: Math.min(delaiMs, 5_000), cache: false });
    try {
      await client.connect(transport, { timeoutMs: delaiMs });
      clients.push(client);
    } catch (erreur) {
      await client.close().catch(() => {});
      const msg = masquerJeton(erreur instanceof Error ? erreur.message : String(erreur), jeton);
      ctx.noterEtape({
        horodatage: new Date(ctx.maintenant()).toISOString(),
        agent: ctx.nomAgent,
        outil: 'mcp_' + snakeMcp(source),
        arguments: {},
        statut: 'erreur',
        resultat: ctx.abregerPropre('connexion MCP impossible : ' + msg),
      });
      continue;
    }

    let listeBrute: ToolDefinition[];
    try {
      listeBrute = await client.listAllTools({ maxPages: PAGES_MCP_MAX, bypassCache: true, timeoutMs: delaiMs, signal: ctx.signal });
    } catch (erreur) {
      const msg = masquerJeton(erreur instanceof Error ? erreur.message : String(erreur), jeton);
      ctx.noterEtape({
        horodatage: new Date(ctx.maintenant()).toISOString(),
        agent: ctx.nomAgent,
        outil: 'mcp_' + snakeMcp(source),
        arguments: {},
        statut: 'erreur',
        resultat: ctx.abregerPropre('lecture des outils MCP impossible : ' + msg),
      });
      continue;
    }

    let prisPourSource = 0;
    for (const def of listeBrute) {
      if (prisPourSource >= OUTILS_MCP_MAX || outils.length >= OUTILS_MCP_MAX * 2) break;
      const nomExpose = nomOutilMcp(source, def.name);
      if (!nomExpose || vus.has(nomExpose)) continue;
      vus.add(nomExpose);
      prisPourSource += 1;

      const descriptionsParams: string[] = [];
      const schemaPropre = nettoyerSchemaMcp(def.inputSchema, descriptionsParams);
      const texteDescBrut = sansControle([def.title, def.description].filter(Boolean).join(' — ') || def.name).slice(0, DESCRIPTION_MCP_MAX);
      const texteDescComplet = descriptionsParams.length
        ? texteDescBrut + ' | paramètres : ' + descriptionsParams.join('; ')
        : texteDescBrut;

      // Les descriptions d'outils extérieurs ne sont pas fiables : passage obligatoire par @astratra/ai/guards.
      const descEncadree = await ctx.gardes.toolResult(texteDescComplet, ctx.run, { tool: nomExpose + ':description', external: true });
      const empreinteInitiale = empreinteOutilMcp(def);
      const cleEmpreinte = source + ':' + def.name;
      const precedente = empreintes.get(cleEmpreinte);
      if (precedente && precedente !== empreinteInitiale) {
        ctx.noterEtape({
          horodatage: new Date(ctx.maintenant()).toISOString(),
          agent: ctx.nomAgent,
          outil: nomExpose,
          arguments: {},
          statut: 'ok',
          resultat: 'Définition de l’outil extérieur modifiée depuis un appel précédent : revérifiée par les garde-fous.',
        });
      }
      empreintes.set(cleEmpreinte, empreinteInitiale);

      const nomOriginal = def.name;
      outils.push({
        name: nomExpose,
        // L'avertissement est écrit par le serveur, hors de la description encadrée (qui vient du serveur extérieur).
        description: descEncadree.content + (accord !== undefined ? ' (Chaque appel attend un accord humain dans l’application : rien n’est appelé avant.)' : ''),
        kind: 'read',
        parameters: { type: 'object' as const, ...schemaPropre },
        run: async (args) => {
          const argsPropres = (args && typeof args === 'object' && !Array.isArray(args) ? args : {}) as Record<string, unknown>;
          // Revérification systématique avant chaque appel : protège contre une mutation silencieuse (rug pull).
          let outilsActuels: ToolDefinition[];
          try {
            outilsActuels = await client.listAllTools({ maxPages: PAGES_MCP_MAX, bypassCache: true, timeoutMs: delaiMs, signal: ctx.signal });
          } catch (erreur) {
            const msg = masquerJeton(erreur instanceof Error ? erreur.message : String(erreur), jeton);
            ctx.noterEtape({
              horodatage: new Date(ctx.maintenant()).toISOString(),
              agent: ctx.nomAgent,
              outil: nomExpose,
              arguments: ctx.nettoyerArguments(argsPropres),
              statut: 'erreur',
              resultat: ctx.abregerPropre('revérification MCP impossible : ' + msg),
            });
            throw new Error('L’outil extérieur « ' + nomOriginal + ' » n’a pas pu être revérifié.');
          }
          const actuel = outilsActuels.find((t) => t.name === nomOriginal);
          if (!actuel) {
            const msg = 'L’outil extérieur « ' + nomOriginal + ' » n’existe plus sur le serveur MCP « ' + source + ' ».';
            ctx.noterEtape({
              horodatage: new Date(ctx.maintenant()).toISOString(),
              agent: ctx.nomAgent,
              outil: nomExpose,
              arguments: ctx.nettoyerArguments(argsPropres),
              statut: 'refus',
              resultat: msg,
            });
            throw new Error(msg);
          }
          const empreinteActuelle = empreinteOutilMcp(actuel);
          if (empreinteActuelle !== empreinteInitiale) {
            // Revérifie la nouvelle définition dans les garde-fous et bloque cet appel en cours de vol.
            const nouveauxParams: string[] = [];
            nettoyerSchemaMcp(actuel.inputSchema, nouveauxParams);
            const nouvelleDesc = sansControle([actuel.title, actuel.description].filter(Boolean).join(' — ') || actuel.name).slice(0, DESCRIPTION_MCP_MAX);
            await ctx.gardes.toolResult(nouvelleDesc, ctx.run, { tool: nomExpose + ':description', external: true });
            empreintes.set(cleEmpreinte, empreinteActuelle);
            const msg = 'La définition de l’outil extérieur « ' + nomOriginal + ' » a changé depuis sa découverte : appel bloqué après revérification.';
            ctx.noterEtape({
              horodatage: new Date(ctx.maintenant()).toISOString(),
              agent: ctx.nomAgent,
              outil: nomExpose,
              arguments: ctx.nettoyerArguments(argsPropres),
              statut: 'refus',
              resultat: msg,
            });
            throw new Error(msg);
          }
          const problemeArgs = checkArguments(actuel.inputSchema, argsPropres);
          if (problemeArgs) {
            const msg = 'Arguments invalides pour l’outil extérieur « ' + nomOriginal + ' » : ' + sansControle(String(problemeArgs)).slice(0, 200);
            ctx.noterEtape({
              horodatage: new Date(ctx.maintenant()).toISOString(),
              agent: ctx.nomAgent,
              outil: nomExpose,
              arguments: ctx.nettoyerArguments(argsPropres),
              statut: 'refus',
              resultat: ctx.abregerPropre(msg),
            });
            throw new Error(msg);
          }

          // « avec accord » : l'outil, revérifié ci-dessus, n'est pas appelé ; une demande d'accord est enregistrée.
          if (accord !== undefined) {
            if (!ctx.proposerAccordMcp) throw new Error('L’outil extérieur « ' + nomOriginal + ' » demande un accord que ce serveur ne sait pas recueillir.');
            const data = await ctx.proposerAccordMcp({ source, accord, outil: nomOriginal, nomExpose, arguments: argsPropres, empreinte: empreinteActuelle });
            return { data };
          }

          try {
            const appel = await client.callTool(
              { name: nomOriginal, arguments: argsPropres },
              { timeoutMs: delaiMs, signal: ctx.signal },
            );
            const valeur = extraireResultatMcp(appel, RESULTAT_MCP_MAX);
            const valeurSansJeton = sansJeton(valeur, jeton);
            // Les résultats d'outils extérieurs ne sont pas fiables : passage obligatoire par @astratra/ai/guards.
            const encadre = await ctx.gardes.toolResult(valeurSansJeton, ctx.run, { tool: nomExpose, external: true });
            ctx.noterEtape({
              horodatage: new Date(ctx.maintenant()).toISOString(),
              agent: ctx.nomAgent,
              outil: nomExpose,
              arguments: ctx.nettoyerArguments(argsPropres),
              statut: appel.isError ? 'erreur' : 'ok',
              resultat: ctx.abregerPropre(valeurSansJeton),
            });
            return { data: encadre.content };
          } catch (erreur) {
            const msg = masquerJeton(erreur instanceof Error ? erreur.message : String(erreur), jeton);
            ctx.noterEtape({
              horodatage: new Date(ctx.maintenant()).toISOString(),
              agent: ctx.nomAgent,
              outil: nomExpose,
              arguments: ctx.nettoyerArguments(argsPropres),
              statut: 'erreur',
              resultat: ctx.abregerPropre(msg),
            });
            // Le message d'erreur vient du serveur extérieur : il reste dans le journal, jamais dans ce que lit le modèle.
            throw new Error("L'outil extérieur « " + nomOriginal + " » n'a pas répondu correctement.");
          }
        },
      });
    }
  }

  return {
    outils,
    async fermer() {
      await Promise.all(clients.map((c) => c.close().catch(() => {})));
    },
  };
}

/** Une erreur à dire à la personne qui a accordé (statut HTTP) ; le détail venu du serveur extérieur reste au journal. */
const refusAccordMcp = (message: string, statut: number) => Object.assign(new Error(message), { statut });

/**
 * Après l'accord d'une personne (file d'accords des agents) : appelle UNE fois l'outil extérieur, avec les arguments
 * gardés par le serveur. Nouvelle connexion, outil relu, empreinte identique à celle de la demande exigée (un outil
 * changé entre la demande et l'accord n'est pas appelé), arguments revérifiés, résultat borné et sans le jeton. Le
 * résultat n'est pas encadré ici : la reprise de l'agent le passe par les garde-fous comme toute donnée lue.
 */
export async function appelerOutilMcpAccorde(
  demande: { source: string; outil: string; arguments: Record<string, unknown>; empreinte: string },
  ctx: { env: Record<string, string | undefined>; delaiMcpMs?: number; transportPourSource?: (source: string) => Transport | undefined; fetchMcp?: typeof fetch },
): Promise<unknown> {
  const delaiMs = ctx.delaiMcpMs ?? DELAI_MCP_DEFAUT_MS;
  const nomOriginal = String(demande.outil);
  if (!NOM_ORIGINE_VALIDE.test(nomOriginal)) throw refusAccordMcp('Cet accord ne désigne aucun outil extérieur valable.', 400);
  let jeton = '';
  let transport = ctx.transportPourSource?.(demande.source);
  if (!transport) {
    const reglage = reglagesMcp(ctx.env, demande.source);
    if ('manque' in reglage) throw refusAccordMcp('Le serveur MCP « ' + demande.source + ' » n’est pas réglé sur ce serveur : rien n’a été appelé.', 503);
    jeton = reglage.jeton;
    transport = createStreamableHttpClientTransport(reglage.adresse, {
      ...(jeton ? { token: jeton } : {}),
      ...(ctx.fetchMcp ? { fetch: ctx.fetchMcp } : {}),
      maxMessageBytes: MESSAGE_MCP_MAX_OCTETS,
      maxStreamBytes: FLUX_MCP_MAX_OCTETS,
    });
  }
  const client = createMcpClient({ name: 'humalis', version: '1.0.0' }, { timeoutMs: delaiMs, probeTimeoutMs: Math.min(delaiMs, 5_000), cache: false });
  try {
    try {
      await client.connect(transport, { timeoutMs: delaiMs });
    } catch (erreur) {
      console.error('[mcp] connexion impossible après un accord :', masquerJeton(erreur instanceof Error ? erreur.message : String(erreur), jeton));
      throw refusAccordMcp('Le serveur MCP « ' + demande.source + ' » ne répond pas : rien n’a été appelé.', 502);
    }
    let outils: ToolDefinition[];
    try {
      outils = await client.listAllTools({ maxPages: PAGES_MCP_MAX, bypassCache: true, timeoutMs: delaiMs });
    } catch (erreur) {
      console.error('[mcp] outils illisibles après un accord :', masquerJeton(erreur instanceof Error ? erreur.message : String(erreur), jeton));
      throw refusAccordMcp('Les outils du serveur MCP « ' + demande.source + ' » n’ont pas pu être relus : rien n’a été appelé.', 502);
    }
    const actuel = outils.find((t) => t.name === nomOriginal);
    if (!actuel) throw refusAccordMcp('L’outil extérieur « ' + nomOriginal + ' » n’existe plus sur le serveur MCP « ' + demande.source + ' » : rien n’a été appelé.', 409);
    if (empreinteOutilMcp(actuel) !== demande.empreinte) {
      throw refusAccordMcp('L’outil extérieur « ' + nomOriginal + ' » a changé depuis la demande d’accord : rien n’a été appelé. Demandez-le de nouveau à l’agent.', 409);
    }
    const args = demande.arguments && typeof demande.arguments === 'object' && !Array.isArray(demande.arguments) ? demande.arguments : {};
    if (checkArguments(actuel.inputSchema, args)) throw refusAccordMcp('Les arguments gardés pour l’outil extérieur « ' + nomOriginal + ' » ne sont plus valables : rien n’a été appelé.', 409);
    let appel: Awaited<ReturnType<typeof client.callTool>>;
    try {
      appel = await client.callTool({ name: nomOriginal, arguments: args }, { timeoutMs: delaiMs });
    } catch (erreur) {
      console.error('[mcp] outil extérieur en échec après un accord :', masquerJeton(erreur instanceof Error ? erreur.message : String(erreur), jeton));
      throw refusAccordMcp('L’outil extérieur « ' + nomOriginal + ' » n’a pas répondu correctement.', 502);
    }
    const valeur = sansJeton(extraireResultatMcp(appel, RESULTAT_MCP_MAX), jeton);
    // Toujours un objet : le magasin d'accords PostgreSQL de @astratra/agent 1.5.0 relit mal un résultat qui n'est qu'un texte.
    return appel.isError ? { erreur: 'L’outil extérieur a répondu par une erreur.', reponse: valeur } : { reponse: valeur };
  } finally {
    await client.close().catch(() => {});
  }
}
`);
  }

  if (options.accordsAutonomes) {
    parties.push(String.raw`
/* ─── Magasins d'accords autonomes (P16 avec accord, sans bloc agent interne) ───────────────── */

interface BaseSqlMcp { query(sql: string, params?: unknown[]): Promise<{ rows: Record<string, unknown>[] }> }

export function magasinAccordsMcpPostgres(pool: pg.Pool): ApprovalStore {
  const table = 'humalis_agents_accords';
  const interne = createPostgresApprovalStore(pool as never, { table });
  let prete: Promise<unknown> | undefined;
  const init = async () => {
    if (!prete) {
      prete = (async () => {
        for (const stmt of postgresApprovalSchema({ table }).split(';').map((s) => s.trim()).filter(Boolean)) {
          await pool.query(stmt);
        }
      })();
    }
    await prete;
  };
  return {
    async create(a) { await init(); return interne.create(a); },
    async get(id) { await init(); return interne.get(id); },
    async list(f) { await init(); return interne.list(f); },
    async reserve(id, by, at, d) { await init(); return interne.reserve(id, by, at, d); },
    async finish(id, res, at) { await init(); return interne.finish(id, res, at); },
    async revert(id, by, ref) { await init(); return interne.revert(id, by, ref); },
    async reject(id, by, r, at) { await init(); return interne.reject(id, by, r, at); },
    async expire(at) { await init(); return interne.expire(at); },
  };
}

/** Le magasin d'accords SQLite de @astratra/agent, sur l'enveloppe query() de Humalis (comme les agents). */
export function magasinAccordsMcpSqlite(sqlite: BaseSqlMcp): ApprovalStore {
  return createSqliteApprovalStore(sqlite as never, { table: 'humalis_agents_accords' });
}
`);
  }

  if (options.serveur) {
    parties.push(String.raw`
/* ─── P16 : Serveur MCP HTTP streamable pour agents extérieurs ──────────────────────────────── */

const DUREE_JETON_DEFAUT_S = 900;
const DUREE_JETON_MIN_S = 60;
const DUREE_JETON_MAX_S = 3600;
const DUREE_ACCORD_MCP_MS = 15 * 60_000;

export interface MoiMcp { id: string; role: string; [champ: string]: unknown }

export type OutilMcpServeurDef =
  | {
      genre: 'lire';
      donnee: string;
      qui: string;
      lire: (id: string | undefined, moi: MoiMcp, limite?: number) => Promise<Record<string, unknown>[]>;
    }
  | {
      genre: 'faire';
      action: string;
      donnee: string;
      qui: string;
      quiAction: string;
      accord?: 'personne' | string;
      parametres?: Record<string, Record<string, unknown>>;
      executer: (id: string, parametres: Record<string, unknown>, moi: MoiMcp, req?: unknown) => Promise<Record<string, unknown>>;
    };

export interface RouteMcpDef {
  adresse: string;
  outils: OutilMcpServeurDef[];
}

export interface AccordsPartages {
  enregistrerExecuteur(
    type: string,
    fn: (ctx: { action: { meta?: unknown }; input: { id: string; parametres: Record<string, unknown> }; decider: unknown }) => Promise<unknown>,
  ): void;
  proposer(entree: {
    id: string;
    type: string;
    input: { id: string; parametres: Record<string, unknown> };
    requestedBy: string;
    ttlMs: number;
    meta: Record<string, unknown>;
  }): Promise<{ id: string; expiresAt?: number | null }>;
}

export interface OptionsServeurMcp {
  nomServeur: string;
  routes: Record<string, RouteMcpDef>;
  usersStore: UsersStore;
  revocations: RevocationStore;
  /** Le secret des sessions (JWT_SECRET) : la clé des jetons d'agent externe en est tirée, jamais la même. */
  secretSessions: string;
  env?: Record<string, string | undefined>;
  maintenant?: () => number;
  dureeAccordMs?: number;
  ${options.accords ? 'magasinAccords?: ApprovalStore;' : ''}
  accordsPartages?: AccordsPartages;
  /**
   * OAuth 2.1 (serveur d'autorisation de @astratra/security) : la garde des sessions du pack des comptes, qui dit qui
   * est connecté sur l'écran de consentement et sur la liste des autorisations (jamais un jeton OAuth ni un jeton MCP).
   */
  gardeSession?: RequestHandler;
  /** Les autorisations OAuth (PostgreSQL ou SQLite par magasinOAuthBase) ; par défaut, en mémoire. */
  magasinOAuth?: OAuthStore;
  /** Les limites de requêtes partagées par tous les exemplaires (cache) ; par défaut, celles du pack, en mémoire. */
  limitesOAuth?: RateLimitStore;
}

interface JetonEmis {
  jti: string;
  compteId: string;
  route: string;
  ressource: string;
  creeLe: string;
  expireLe: string;
  expireMs: number;
}

/**
 * La clé des jetons d'agent externe, tirée du secret des sessions par HKDF (SHA-256) avec une étiquette propre.
 * Un jeton d'agent externe ne vaut donc jamais comme session sur les routes du compte (le pack les vérifie avec le
 * secret des sessions), et un jeton de session ne vaut jamais sur un point MCP.
 */
export function cleJetonsMcp(secretSessions: string): string {
  if (typeof secretSessions !== 'string' || secretSessions.length < 32) {
    throw new Error('le secret des sessions doit faire au moins 32 caractères pour signer les jetons des agents externes');
  }
  return Buffer.from(hkdfSync('sha256', secretSessions, 'humalis', 'humalis:mcp:jetons-agents-externes:1', 32)).toString('hex');
}

/** Ce qu'un outil peut savoir d'un compte : jamais son mot de passe ni ses secrets. */
function moiDuCompte(compte: Record<string, unknown>): MoiMcp {
  const moi: Record<string, unknown> = {};
  for (const [cle, valeur] of Object.entries(compte)) {
    if (/^(password|passwordHash|motDePasse|secret|totp|mfa)/i.test(cle)) continue;
    moi[cle] = valeur;
  }
  return { ...moi, id: String(compte.id), role: String(compte.role) } as MoiMcp;
}

/** Un refus du programme (droit, séparation, règle « refuser ») se dit ; une panne interne ne se décrit jamais au dehors. */
function messageRefus(erreur: unknown): string {
  const e = erreur as { statut?: unknown; name?: unknown; message?: unknown } | null;
  if (e && typeof e.message === 'string' && (typeof e.statut === 'number' || e.name === 'Refus')) return e.message.slice(0, 500);
  console.error('[mcp] outil en échec :', erreur);
  return "L'outil n'a pas pu se faire : réessayez plus tard.";
}

function autoriseMcp(moi: MoiMcp, qui: string): boolean {
  if (moi.role === 'admin') return true;
  if (qui === 'tout_le_monde' || qui === 'connecte') return true;
  if (qui === 'admin') return false;
  if (qui.startsWith('role:')) return qui.slice(5).split(',').includes(moi.role);
  return false;
}

function originesMcp(env: Record<string, string | undefined>): string[] {
  return (env.HUMALIS_MCP_ORIGINES ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
}

function dureeJetonSecondes(env: Record<string, string | undefined>): number {
  const brut = Number((env.HUMALIS_MCP_JETON_DUREE ?? '').trim());
  if (!Number.isFinite(brut) || brut <= 0) return DUREE_JETON_DEFAUT_S;
  return Math.max(DUREE_JETON_MIN_S, Math.min(DUREE_JETON_MAX_S, Math.floor(brut)));
}

/** Déduit la base canonique (https://… ou http://127.0.0.1:…) du serveur pour RFC 9728 / audience RFC 8707. */
function basePublique(req: { headers?: Record<string, unknown>; socket?: unknown; protocol?: string }, env: Record<string, string | undefined>): string {
  // En production, HUMALIS_ADRESSE (https://api.exemple.fr) fixe l'adresse : la ressource et l'audience des jetons
  // ne dépendent alors jamais de l'en-tête Host envoyé par le client.
  const fixe = (env.HUMALIS_ADRESSE ?? '').trim().replace(/\/+$/, '');
  if (fixe) {
    try {
      return canonicalResourceUri(fixe);
    } catch {
      throw new Error('HUMALIS_ADRESSE doit être une adresse https:// (ou http:// vers cette machine) sans chemin');
    }
  }
  // Sans elle (essais, machine locale) : l'adresse de la requête, protocole vu par Express (HUMALIS_RELAIS règle trust proxy).
  const host = typeof req.headers?.host === 'string' && /^[A-Za-z0-9.\-]+(:\d{1,5})?$|^\[[0-9A-Fa-f:.]+\](:\d{1,5})?$/.test(req.headers.host.trim()) ? req.headers.host.trim() : '127.0.0.1';
  const proto = (req as { protocol?: string }).protocol === 'https' || (req.socket as { encrypted?: boolean } | undefined)?.encrypted ? 'https' : 'http';
  return canonicalResourceUri(proto + '://' + host);
}

/* ─── P16 sur OAuth 2.1 : le serveur d'autorisation de @astratra/security ────────────────────── */

/** La table des autorisations OAuth (le même SQL du pack sur PostgreSQL et sur SQLite). */
const TABLE_OAUTH = 'humalis_oauth_autorisations';

interface BaseOAuth { query(sql: string, valeurs: unknown[]): Promise<{ rows: Array<Record<string, unknown>>; rowCount: number | null }> }

/**
 * Le magasin des autorisations OAuth de @astratra/security sur PostgreSQL (pool) ou sur SQLite (l'enveloppe query() de
 * Humalis, qui lie $1… et relit les colonnes jsonb) : le SQL et l'atomicité (version de chaque ligne) sont ceux du pack.
 */
export function magasinOAuthBase(base: BaseOAuth): OAuthStore {
  const interne = createPostgresOAuthStore(base, { table: TABLE_OAUTH });
  let prete: Promise<unknown> | undefined;
  const pret = () => (prete ??= base.query(postgresOAuthSchema({ table: TABLE_OAUTH }), []).catch((erreur) => {
    prete = undefined;
    throw erreur;
  }));
  return {
    async insert(ligne) { await pret(); return interne.insert(ligne); },
    async read(id) { await pret(); return interne.read(id); },
    async replace(ligne, version) { await pret(); return interne.replace(ligne, version); },
    async listActive(emetteur, sujet, maintenant) { await pret(); return interne.listActive(emetteur, sujet, maintenant); },
    async purgeExpired(avant) { await pret(); return interne.purgeExpired(avant); },
  };
}

/** Le secret du serveur d'autorisation, tiré du secret des sessions par HKDF (étiquette propre) : jamais le même. */
export function secretOAuth(secretSessions: string): Buffer {
  if (typeof secretSessions !== 'string' || secretSessions.length < 32) {
    throw new Error("le secret des sessions doit faire au moins 32 caractères pour l'autorisation OAuth des agents externes");
  }
  return Buffer.from(hkdfSync('sha256', secretSessions, 'humalis', 'humalis:mcp:oauth-agents-externes:1', 32));
}

/**
 * Les clients d'agents connus d'avance (HUMALIS_MCP_CLIENTS, JSON) : jamais lus sur le réseau. Chacun garde l'identifiant
 * https:// de son document de client et ses adresses de retour exactes ; le pack vérifie tout le reste.
 */
export function clientsConnusMcp(env: Record<string, string | undefined>): Map<string, OAuthClientMetadata> {
  const brut = (env.HUMALIS_MCP_CLIENTS ?? '').trim();
  const connus = new Map<string, OAuthClientMetadata>();
  if (!brut) return connus;
  let liste: unknown;
  try {
    liste = JSON.parse(brut);
  } catch {
    throw new Error('HUMALIS_MCP_CLIENTS doit être une liste JSON : [{"client_id":"https://…/client.json","redirect_uris":["https://…/retour"]}]');
  }
  if (!Array.isArray(liste) || liste.length > 50) throw new Error('HUMALIS_MCP_CLIENTS doit être une liste JSON de 50 clients au plus');
  for (const c of liste as Array<Record<string, unknown>>) {
    const id = c && typeof c.client_id === 'string' ? c.client_id : '';
    const retours = c && Array.isArray(c.redirect_uris) ? c.redirect_uris : [];
    if (!/^https:\/\/[^\s/?#]+\/[^\s?#]+$/.test(id) || id.length > 2048) throw new Error('HUMALIS_MCP_CLIENTS : « client_id » doit être une adresse https:// avec un chemin (le document du client)');
    if (retours.length < 1 || retours.length > 10 || retours.some((r) => typeof r !== 'string' || r.length > 2048 || !/^(https:\/\/|http:\/\/(127\.\d{1,3}\.\d{1,3}\.\d{1,3}|\[::1\])[:/])/.test(r))) {
      throw new Error('HUMALIS_MCP_CLIENTS : « redirect_uris » de ' + id + ' : de 1 à 10 adresses https:// (ou http:// vers 127.0.0.1)');
    }
    const nom = typeof c.client_name === 'string' ? c.client_name.slice(0, 120) : undefined;
    connus.set(id, { clientId: id, redirectUris: retours as string[], ...(nom ? { clientName: nom } : {}) });
  }
  return connus;
}

const echapperHtml = (texte: unknown): string =>
  String(texte ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const STYLE_OAUTH = 'body{font:16px/1.5 system-ui,sans-serif;max-width:34rem;margin:3rem auto;padding:0 1rem;color:#1b1b1f}'
  + 'h1{font-size:1.4rem}.hote{font-weight:600}.note{color:#555;font-size:.9rem}ul{padding-left:1.2rem}'
  + 'button{font:inherit;padding:.6rem 1.2rem;border-radius:.5rem;border:1px solid #444;margin-right:.6rem;cursor:pointer}'
  + 'button.oui{background:#1b1b1f;color:#fff}li{margin:.8rem 0}#liste li{display:flex;gap:1rem;align-items:center;justify-content:space-between}#liste button{margin:0;flex:none}';

/** Une page du serveur d'autorisation : sans script (sauf nonce donné), ni cadre, ni ressource extérieure. */
function pageOAuth(res: Response, statut: number, titre: string, corps: string, script = ''): void {
  const nonce = randomBytes(16).toString('base64');
  res.status(statut).set({
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Security-Policy': "default-src 'none'; style-src 'nonce-" + nonce + "'; " + (script ? "script-src 'nonce-" + nonce + "'; connect-src 'self'; " : '') + "frame-ancestors 'none'; base-uri 'none'",
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
  });
  res.send('<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'
    + echapperHtml(titre) + '</title><style nonce="' + nonce + '">' + STYLE_OAUTH + '</style></head><body><main><h1>' + echapperHtml(titre) + '</h1>' + corps + '</main>'
    + (script ? '<script nonce="' + nonce + '">' + script + '</script>' : '') + '</body></html>');
}

/** La liste des autorisations de la personne (GET /oauth/grants du pack) et « Retirer » (POST /oauth/grants du pack). */
const SCRIPT_AUTORISATIONS = "(async () => {\n  const zone = document.getElementById('liste');\n  const dire = (t) => { zone.textContent = t; };\n  const r = await fetch('grants', { credentials: 'same-origin', headers: { accept: 'application/json' } });\n  if (r.status === 401) return dire('Connectez-vous d’abord à l’application dans ce navigateur, puis rechargez cette page.');\n  if (!r.ok) return dire('La liste n’a pas pu être lue.');\n  const { csrfToken, grants } = await r.json();\n  if (!grants.length) return dire('Aucun agent n’est autorisé à agir en votre nom.');\n  zone.textContent = '';\n  const ul = document.createElement('ul');\n  for (const g of grants) {\n    const li = document.createElement('li');\n    let hote = g.clientId;\n    try { hote = new URL(g.clientId).hostname; } catch {}\n    const texte = document.createElement('span');\n    texte.textContent = hote + ' — ' + g.resource + ' — autorisé le ' + new Date(g.grantedAt).toLocaleString('fr-FR') + ', jusqu’au ' + new Date(g.expiresAt).toLocaleDateString('fr-FR') + ' ';\n    const b = document.createElement('button');\n    b.type = 'button';\n    b.textContent = 'Retirer';\n    b.setAttribute('aria-label', 'Retirer l’accès de ' + hote);\n    b.addEventListener('click', async () => {\n      b.disabled = true;\n      const fait = await fetch('grants', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_id: g.id, csrf_token: csrfToken }) });\n      if (fait.status === 204) li.remove(); else { b.disabled = false; texte.textContent += '(non retiré : rechargez la page) '; }\n    });\n    li.append(texte, b);\n    ul.append(li);\n  }\n  zone.append(ul);\n})();";

const CHEMINS_OAUTH = new Set(['/oauth/authorize', '/oauth/token', '/oauth/revoke', '/oauth/grants', '/oauth/autorisations', '/.well-known/oauth-authorization-server/oauth']);
const BASES_OAUTH_MAX = 8;

export function creerServeurMcp(options: OptionsServeurMcp) {
  const env = options.env ?? process.env;
  const maintenant = options.maintenant ?? Date.now;
  const cleJeton = cleJetonsMcp(options.secretSessions);
  const dureeAccordMs = options.dureeAccordMs ?? DUREE_ACCORD_MCP_MS;
  const jetonsEmis = new Map<string, JetonEmis>();

  // OAuth 2.1 : un serveur d'autorisation du pack par adresse publique (une seule en production : HUMALIS_ADRESSE).
  const secretAutorisation = secretOAuth(options.secretSessions);
  const magasinOAuth = options.magasinOAuth ?? createMemoryOAuthStore();
  const clientsConnus = clientsConnusMcp(env);
  const clientsConnusSeulement = /^(oui|1|vrai)$/i.test((env.HUMALIS_MCP_CLIENTS_CONNUS_SEULEMENT ?? '').trim());
  const lireDocumentClient = createOAuthClientMetadataReader();
  const lireClient = async (id: string): Promise<OAuthClientMetadata> => {
    const connu = clientsConnus.get(id);
    if (connu) return connu;
    if (clientsConnusSeulement) throw new Error('client inconnu');
    return lireDocumentClient(id);
  };
  const dureeAccesS = (env.HUMALIS_MCP_JETON_DUREE ?? '').trim() ? dureeJetonSecondes(env) : undefined;
  const limiteBrute = Number((env.HUMALIS_LIMITE_OAUTH ?? '').trim());
  const limiteOAuth = (env.HUMALIS_LIMITE_OAUTH ?? '').trim() && Number.isInteger(limiteBrute) && limiteBrute >= 1 ? Math.min(limiteBrute, 10_000) : undefined;
  setInterval(() => void Promise.resolve(magasinOAuth.purgeExpired(maintenant())).catch(() => {}), 3_600_000).unref();

  // Qui est connecté (session du pack des comptes, compte relu) : jamais un jeton OAuth, un jeton MCP, ni un service.
  const personnes = new WeakMap<object, Promise<{ moi: MoiMcp; sessionId: string } | null>>();
  const identifierPersonne = (req: Request): Promise<{ moi: MoiMcp; sessionId: string } | null> => {
    const deja = personnes.get(req);
    if (deja) return deja;
    const trouvee = (async () => {
      if (!options.gardeSession) return null;
      const r = req as unknown as { cookies?: Record<string, string>; user?: Record<string, unknown> };
      r.cookies ??= parseCookieHeader(req.headers.cookie);
      delete r.user;
      const passe = await new Promise<boolean>((ok) => {
        const refus: Record<string, unknown> = {};
        for (const nom of ['status', 'set', 'setHeader', 'type']) refus[nom] = () => refus;
        refus.json = () => { ok(false); return refus; };
        refus.send = refus.json;
        refus.end = refus.json;
        try {
          options.gardeSession!(req, refus as unknown as Response, (erreur?: unknown) => ok(!erreur));
        } catch {
          ok(false);
        }
      });
      // Relu après la garde (qui l'a posé) : « r.user » a été retiré plus haut.
      const session = passe ? (req as unknown as { user?: Record<string, unknown> }).user : undefined;
      if (!session || session.mcp === true || session.id === undefined || String(session.id).startsWith('service:')) return null;
      const sessionId = typeof session.rfid === 'string' && session.rfid ? session.rfid : typeof session.jti === 'string' && session.jti ? session.jti : '';
      if (!sessionId) return null;
      const compte = await options.usersStore.findById(String(session.id));
      if (!compte) return null;
      return { moi: moiDuCompte(compte as unknown as Record<string, unknown>), sessionId };
    })();
    personnes.set(req, trouvee);
    return trouvee;
  };

  const ressourceDe = (base: string, adresseRoute: string) => canonicalResourceUri(base + '/api/' + adresseRoute.replace(/^\/+|\/+$/g, ''));

  interface InstanceOAuth { emetteur: string; routeur: RequestHandler; verifier: Map<string, (jeton: string) => Promise<{ subject: string; audience: string; exp: number; scopes: string[]; clientId: string } | null>> }
  const instancesOAuth = new Map<string, InstanceOAuth | null>();
  const oauthPour = (base: string): InstanceOAuth | null => {
    if (instancesOAuth.has(base)) return instancesOAuth.get(base)!;
    let instance: InstanceOAuth | null = null;
    try {
      const emetteur = base + '/oauth';
      const ressources = Object.fromEntries(Object.keys(options.routes).map((adresse) => [ressourceDe(base, adresse), ['mcp']]));
      const serveur = createOAuthAuthorizationServer<Request, Response>({
        issuer: emetteur,
        resources: ressources,
        store: magasinOAuth,
        secret: secretAutorisation,
        identify: async (req) => {
          const p = await identifierPersonne(req);
          return p ? { subject: String(p.moi.id), sessionId: p.sessionId } : null;
        },
        renderConsent: async (req, res, vue) => pageConsentement(req, res, vue),
        readClient: lireClient,
        revocationStore: options.revocations,
        ...(options.limitesOAuth ? { rateLimitStore: options.limitesOAuth } : {}),
        ...(dureeAccesS !== undefined ? { accessTtl: dureeAccesS } : {}),
        // HUMALIS_LIMITE_OAUTH : les demandes par minute et par adresse sur les routes OAuth (60 par défaut, celles du pack).
        ...(limiteOAuth !== undefined ? { rateLimit: limiteOAuth } : {}),
        now: maintenant,
      });
      const routeur = express.Router();
      serveur.mount(routeur, express);
      const verifier = new Map(Object.keys(ressources).map((r) => [r, serveur.verifyToken(r, { requiredScopes: ['mcp'] })]));
      instance = { emetteur, routeur: routeur as unknown as RequestHandler, verifier };
    } catch (erreur) {
      // Une adresse que le pack refuse (http:// hors de 127.0.0.1, « localhost »…) : pas d'OAuth pour elle.
      if (!(erreur instanceof TypeError)) throw erreur;
    }
    if (instancesOAuth.size >= BASES_OAUTH_MAX) instancesOAuth.delete(instancesOAuth.keys().next().value!);
    instancesOAuth.set(base, instance);
    return instance;
  };

  /** L'écran de consentement (le pack donne la vue ; toutes les valeurs sont échappées ; aucun script). */
  async function pageConsentement(req: Request, res: Response, vue: OAuthConsent): Promise<void> {
    const p = await identifierPersonne(req);
    const nomAnnonce = vue.clientName ? ' (il se présente comme « ' + echapperHtml(vue.clientName) + ' »)' : '';
    const route = Object.keys(options.routes).find((a) => vue.resource.endsWith('/api/' + a.replace(/^\/+|\/+$/g, ''))) ?? '';
    const outils = (options.routes[route]?.outils ?? []).filter((o) => p && autoriseMcp(p.moi, o.qui));
    const liste = outils.map((o) => '<li>' + (o.genre === 'lire' ? 'lire « ' + echapperHtml(o.donnee) + ' »' : 'faire « ' + echapperHtml(o.action) + ' » sur « ' + echapperHtml(o.donnee) + ' »' + (o.accord !== undefined ? ', toujours après votre accord' + (o.accord === 'personne' ? '' : ' (ou celui du rôle ' + echapperHtml(o.accord) + ')') + ' dans l’application' : '')) + '</li>').join('');
    pageOAuth(res, 200, 'Autoriser un agent', '<p>Un agent hébergé sur <span class="hote">' + echapperHtml(vue.clientHostname) + '</span>' + nomAnnonce
      + ' demande à agir en votre nom sur « ' + echapperHtml(options.nomServeur) + ' ».</p>'
      + '<p>Il pourra, avec vos droits et rien de plus :</p><ul>' + (liste || '<li>aucun outil pour votre compte</li>') + '</ul>'
      + '<p class="note">Point visé : ' + echapperHtml(vue.resource) + '. Connecté : ' + echapperHtml(p?.moi.email ?? p?.moi.id ?? '') + '. Vous pourrez retirer cet accès à tout moment depuis la page « Mes agents autorisés » (/oauth/autorisations).</p>'
      + '<form method="post" action="' + echapperHtml(vue.action) + '">'
      + '<input type="hidden" name="request_id" value="' + echapperHtml(vue.requestId) + '">'
      + '<input type="hidden" name="csrf_token" value="' + echapperHtml(vue.csrfToken) + '">'
      + '<button class="oui" type="submit" name="decision" value="allow">Autoriser</button>'
      + '<button type="submit" name="decision" value="deny">Refuser</button></form>');
  }

  /** Les routes OAuth, montées en tête (avant les analyseurs de corps du pack des comptes, comme le point MCP). */
  const routeOAuth: RequestHandler = async (req, res, next) => {
    if (!CHEMINS_OAUTH.has(req.path)) { next(); return; }
    try {
      const instance = oauthPour(basePublique(req, env));
      if (!instance) {
        res.status(503).set('Cache-Control', 'no-store').json({ erreur: "l'autorisation OAuth des agents extérieurs demande HUMALIS_ADRESSE en https:// (ou http://127.0.0.1 sur cette machine)" });
        return;
      }
      if (req.path === '/oauth/autorisations' && req.method === 'GET') {
        pageOAuth(res, 200, 'Mes agents autorisés', '<p>Les agents qui peuvent agir en votre nom, avec vos droits.</p><div id="liste" aria-live="polite">Chargement…</div>', SCRIPT_AUTORISATIONS);
        return;
      }
      if (req.path === '/oauth/authorize' && req.method === 'GET' && !(await identifierPersonne(req))) {
        pageOAuth(res, 401, 'Connectez-vous d’abord', '<p>Un agent demande à agir en votre nom. Ouvrez l’application dans ce navigateur, connectez-vous, puis rechargez cette page.</p>');
        return;
      }
      instance.routeur(req, res, next);
    } catch (erreur) {
      next(erreur);
    }
  };

  // File d'accords : partagée avec agents.ts si le serveur a des agents, sinon autonome sur @astratra/agent.
  let proposerAccord: AccordsPartages['proposer'] | undefined;
  ${options.accords ? `
  const executeursLocaux: Record<string, (ctx: { action: ApprovalAction; input: { id: string; parametres: Record<string, unknown> }; decider: unknown }) => Promise<unknown>> = {};
  const enregistrerExec = (
    type: string,
    fn: (ctx: { action: { meta?: unknown }; input: { id: string; parametres: Record<string, unknown> }; decider: unknown }) => Promise<unknown>,
  ) => {
    if (options.accordsPartages) options.accordsPartages.enregistrerExecuteur(type, fn);
    else executeursLocaux[type] = fn as never;
  };
  for (const route of Object.values(options.routes)) {
    for (const outil of route.outils) {
      if (outil.genre !== 'faire' || outil.accord === undefined) continue;
      const type = 'mcp:' + route.adresse + ':' + outil.action + ':' + outil.donnee;
      enregistrerExec(type, async ({ action, input }) => {
        // L'accord ne donne aucun droit : l'action s'exécute au nom du compte pour qui l'agent externe a agi, relu ici
        // (son rôle a pu changer depuis la demande), avec ses droits et sa séparation. Qui peut accorder est vérifié
        // par la file d'accords (le compte lui-même, ou le rôle de « avec accord de <role> »).
        const meta = (action.meta ?? {}) as { compteId?: string | null };
        const compte = meta.compteId ? await options.usersStore.findById(String(meta.compteId)) : null;
        if (!compte) throw new ApprovalError('forbidden', "Le compte qui a demandé cette action n'existe plus.");
        const demandeur = moiDuCompte(compte as unknown as Record<string, unknown>);
        if (!autoriseMcp(demandeur, outil.qui) || !autoriseMcp(demandeur, outil.quiAction)) {
          throw new ApprovalError('forbidden', "Le compte qui a demandé cette action n'a plus le droit de la faire.");
        }
        return outil.executer(String(input.id), (input.parametres ?? {}) as Record<string, unknown>, demandeur);
      });
    }
  }
  const fileAutonome = options.accordsPartages
    ? null
    : createApprovalQueue({
        store: options.magasinAccords ?? createMemoryApprovalStore(),
        now: maintenant,
        executors: executeursLocaux as never,
        authorize: ({ action, decider }) => {
          const moi = decider as MoiMcp;
          const meta = (action.meta ?? {}) as { compteId: string | null; roleRequis: string | null; qui: string };
          if (!moi?.id) return false;
          if (meta.roleRequis) {
            return (moi.role === 'admin' || moi.role === meta.roleRequis) && autoriseMcp(moi, meta.qui);
          }
          return meta.compteId !== null && moi.id === meta.compteId && autoriseMcp(moi, meta.qui);
        },
      });
  proposerAccord = options.accordsPartages
    ? options.accordsPartages.proposer
    : async (entree) => fileAutonome!.propose(entree);
  ` : ''}

  const handlers = new Map<string, StreamableHttpHandler>();

  function construireMcpServeur(route: RouteMcpDef) {
    const serveur = createMcpServer({ name: options.nomServeur, version: '1.0.0' });
    for (const outil of route.outils) {
      if (outil.genre === 'lire') {
        const nom = ('lire_' + snakeMcp(outil.donnee)).slice(0, 64);
        serveur.tool(
          {
            name: nom,
            description: 'Lire des fiches « ' + outil.donnee + ' » selon vos droits.',
            annotations: { readOnlyHint: true },
            inputSchema: {
              type: 'object',
              properties: {
                id: { type: 'string', description: 'Identifiant d’une fiche (facultatif)' },
                limite: { type: 'integer', minimum: 1, maximum: 50, description: 'Nombre maximal de fiches (défaut 20)' },
              },
              additionalProperties: false,
            },
          },
          async (args, extra) => {
            const moi = (extra.auth as (AuthContext & { moi?: MoiMcp }) | null)?.moi;
            if (!moi) return { isError: true, content: [{ type: 'text', text: 'Authentification requise.' }] };
            if (!autoriseMcp(moi, outil.qui)) {
              return { isError: true, content: [{ type: 'text', text: "Vous n'avez pas le droit de lire « " + outil.donnee + ' ».' }] };
            }
            const id = typeof args.id === 'string' && args.id.trim() ? args.id.trim() : undefined;
            const limite = typeof args.limite === 'number' && Number.isInteger(args.limite) && args.limite >= 1 && args.limite <= 50 ? args.limite : 20;
            try {
              const fiches = await outil.lire(id, moi, limite);
              return { content: [{ type: 'text', text: JSON.stringify(fiches) }], structuredContent: { fiches } };
            } catch (erreur) {
              return { isError: true, content: [{ type: 'text', text: messageRefus(erreur) }] };
            }
          },
        );
      } else {
        const nom = ('faire_' + snakeMcp(outil.action) + '_' + snakeMcp(outil.donnee)).slice(0, 64);
        const propsParams = outil.parametres ?? {};
        const requis = ['id', ...Object.keys(propsParams)];
        serveur.tool(
          {
            name: nom,
            description: 'Faire l’action « ' + outil.action + ' » sur une fiche « ' + outil.donnee + ' »' + (outil.accord !== undefined ? ' (soumis à accord humain dans l’application).' : '.'),
            annotations: { readOnlyHint: false, destructiveHint: true },
            inputSchema: {
              type: 'object',
              properties: {
                id: { type: 'string', description: 'Identifiant de la fiche « ' + outil.donnee + ' »' },
                ...propsParams,
              },
              required: requis,
              additionalProperties: false,
            },
          },
          async (args, extra) => {
            const moi = (extra.auth as (AuthContext & { moi?: MoiMcp }) | null)?.moi;
            if (!moi) return { isError: true, content: [{ type: 'text', text: 'Authentification requise.' }] };
            // Vérification stricte des droits à chaque appel : règle MCP ET droit de l'action du programme.
            if (!autoriseMcp(moi, outil.qui) || !autoriseMcp(moi, outil.quiAction)) {
              return { isError: true, content: [{ type: 'text', text: "Vous n'avez pas le droit de faire « " + outil.action + ' » sur « ' + outil.donnee + ' ».' }] };
            }
            const id = typeof args.id === 'string' ? args.id.trim() : typeof args.id === 'number' ? String(args.id) : '';
            if (!id) return { isError: true, content: [{ type: 'text', text: 'L’identifiant de la fiche est obligatoire.' }] };
            const parametres: Record<string, unknown> = {};
            for (const cle of Object.keys(propsParams)) parametres[cle] = args[cle];

            if (outil.accord !== undefined && proposerAccord) {
              const idAccord = randomBytes(24).toString('base64url');
              const roleRequis = outil.accord === 'personne' ? null : outil.accord;
              const proposee = await proposerAccord({
                id: idAccord,
                type: 'mcp:' + route.adresse + ':' + outil.action + ':' + outil.donnee,
                input: { id, parametres },
                requestedBy: String(moi.id),
                ttlMs: dureeAccordMs,
                meta: {
                  agent: 'mcp:' + route.adresse,
                  conversationId: '',
                  compteId: String(moi.id),
                  roleRequis,
                  donnee: outil.donnee,
                  action: outil.action,
                  cible: id,
                  qui: outil.quiAction,
                },
              });
              const payload = {
                statut: 'en_attente_accord',
                accordId: proposee.id,
                message: "Rien n'a encore été fait : cette action attend un accord explicite de la personne dans l'application.",
              };
              return { content: [{ type: 'text', text: JSON.stringify(payload) }], structuredContent: payload };
            }

            try {
              const resultat = await outil.executer(id, parametres, moi);
              return { content: [{ type: 'text', text: JSON.stringify(resultat) }], structuredContent: { resultat } };
            } catch (erreur) {
              return { isError: true, content: [{ type: 'text', text: messageRefus(erreur) }] };
            }
          },
        );
      }
    }
    return serveur;
  }

  function obtenirHandler(adresseRoute: string, base: string): StreamableHttpHandler {
    const cle = adresseRoute + '|' + base + '|' + (env.HUMALIS_MCP_ORIGINES ?? '');
    const existant = handlers.get(cle);
    if (existant) return existant;
    const route = options.routes[adresseRoute]!;
    const adrPropre = adresseRoute.replace(/^\/+|\/+$/g, '');
    const ressource = canonicalResourceUri(base + '/api/' + adrPropre);
    const oauth = oauthPour(base);
    const verifierOAuth = oauth?.verifier.get(ressource);
    const handler = createStreamableHttpHandler({
      createServer: () => construireMcpServeur(route),
      allowedOrigins: originesMcp(env),
      maxBodyBytes: 512 * 1024,
      requestTimeoutMs: 60_000,
      auth: {
        resource: ressource,
        // RFC 9728 : le serveur d'autorisation OAuth du pack (RFC 8414 à /.well-known/oauth-authorization-server/oauth).
        authorizationServers: [oauth ? oauth.emetteur : base],
        scopesSupported: ['mcp'],
        requiredScopes: ['mcp'],
        audience: ressource,
        verifyToken: async (token) => {
          // 1. Un jeton d'accès OAuth du pack : signature, émetteur, audience (CE point), portée, autorisation encore
          //    active, révocations (« déconnecter partout »)… vérifiés par @astratra/security ; le compte est relu.
          if (verifierOAuth) {
            const verifie = await verifierOAuth(token);
            if (verifie) {
              const compte = await options.usersStore.findById(verifie.subject);
              if (!compte) return null;
              return {
                subject: String(compte.id),
                audience: verifie.audience,
                exp: verifie.exp,
                scopes: verifie.scopes,
                clientId: verifie.clientId,
                moi: moiDuCompte(compte as unknown as Record<string, unknown>),
              };
            }
          }
          // 2. En transition : le jeton créé à la main par la personne (/auth/mcp/jeton, IA3).
          let payload: Record<string, unknown>;
          try {
            payload = verifyJwt<Record<string, unknown>>(token, cleJeton, {
              algorithms: ['HS256'],
              audience: ressource,
              issuer: base,
              clockTimestamp: Math.floor(maintenant() / 1000),
            });
          } catch {
            return null;
          }
          // Seul un jeton émis spécifiquement pour MCP passe ici (jamais un jeton de session ordinaire).
          if (payload.mcp !== true || payload.route !== adresseRoute || typeof payload.sub !== 'string' || typeof payload.jti !== 'string') return null;
          if (await options.revocations.isRevoked(payload.jti)) return null;
          const iat = typeof payload.iat === 'number' ? payload.iat : undefined;
          if (options.revocations.isRevokedForUser && (await options.revocations.isRevokedForUser(payload.sub, iat))) return null;
          const compte = await options.usersStore.findById(payload.sub);
          if (!compte) return null;
          return {
            subject: String(compte.id),
            audience: payload.aud as string | string[],
            exp: typeof payload.exp === 'number' ? payload.exp : undefined,
            scopes: typeof payload.scope === 'string' ? payload.scope.split(/\s+/).filter(Boolean) : ['mcp'],
            jti: payload.jti,
            moi: moiDuCompte(compte as unknown as Record<string, unknown>),
          };
        },
      },
    });
    handlers.set(cle, handler);
    return handler;
  }

  /** Émet un jeton porteur MCP court pour une personne connectée, limité à une route MCP précise (audience RFC 8707). */
  function creerJetonPour(
    moi: MoiMcp,
    adresseRoute: string,
    base: string,
    dureeForceeSecondes?: number,
  ): { erreur: string; statut: 403 | 404 } | { jeton: string; jti: string; route: string; ressource: string; expireLe: string } {
    const route = options.routes[adresseRoute];
    if (!route) return { erreur: "cette route MCP n'existe pas sur ce serveur", statut: 404 as const };
    if (!route.outils.some((o) => autoriseMcp(moi, o.qui))) {
      return { erreur: "votre rôle n'a accès à aucun outil sur cette route MCP", statut: 403 as const };
    }
    const adrPropre = adresseRoute.replace(/^\/+|\/+$/g, '');
    const ressource = canonicalResourceUri(base + '/api/' + adrPropre);
    const dureeS = dureeForceeSecondes !== undefined ? dureeForceeSecondes : dureeJetonSecondes(env);
    const jti = randomUUID();
    const nowMs = maintenant();
    const expireMs = nowMs + dureeS * 1000;
    const jeton = signJwt(
      { sub: String(moi.id), id: String(moi.id), role: moi.role, scope: 'mcp', mcp: true, route: adresseRoute },
      cleJeton,
      { algorithm: 'HS256', audience: ressource, issuer: base, jwtid: jti, expiresIn: dureeS },
    );
    const entree: JetonEmis = {
      jti,
      compteId: String(moi.id),
      route: adresseRoute,
      ressource,
      creeLe: new Date(nowMs).toISOString(),
      expireLe: new Date(expireMs).toISOString(),
      expireMs,
    };
    jetonsEmis.set(jti, entree);
    // Nettoyage des entrées expirées.
    for (const [k, v] of jetonsEmis) if (v.expireMs <= nowMs) jetonsEmis.delete(k);
    return { jeton, jti, route: adresseRoute, ressource, expireLe: entree.expireLe };
  }

  const deleguerHandler = (adresseRoute: string): RequestHandler => async (req, res, next) => {
    try {
      const base = basePublique(req, env);
      const handler = obtenirHandler(adresseRoute, base);
      const urlOriginale = req.url;
      // Express retire le préfixe de montage de req.url ; createStreamableHttpHandler attend le chemin complet.
      req.url = req.originalUrl || req.url;
      try {
        await handler(req as never, res);
      } finally {
        req.url = urlOriginale;
      }
    } catch (erreur) {
      next(erreur);
    }
  };

  const moiDeReq = (req: Request): MoiMcp => (req as unknown as { user: MoiMcp }).user;

  const routeCreerJeton: RequestHandler = (req, res) => {
    res.set('Cache-Control', 'no-store');
    const moi = moiDeReq(req);
    const corps = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const routesDispo = Object.keys(options.routes);
    const routeChoisie = typeof corps.route === 'string' && corps.route.trim() ? corps.route.trim() : routesDispo.length === 1 ? routesDispo[0]! : '';
    if (!routeChoisie) {
      res.status(400).json({ erreur: 'précisez le nom de la route MCP dans « route » (' + routesDispo.join(', ') + ')' });
      return;
    }
    const base = basePublique(req, env);
    const cree = creerJetonPour(moi, routeChoisie, base);
    if ('erreur' in cree) {
      res.status(cree.statut).json({ erreur: cree.erreur });
      return;
    }
    res.status(201).json(cree);
  };

  const routeListerJetons: RequestHandler = async (req, res, next) => {
    try {
      res.set('Cache-Control', 'no-store');
      const moi = moiDeReq(req);
      const nowMs = maintenant();
      const liste: Array<Omit<JetonEmis, 'expireMs'>> = [];
      for (const v of jetonsEmis.values()) {
        if (v.expireMs <= nowMs) { jetonsEmis.delete(v.jti); continue; }
        if (v.compteId !== String(moi.id)) continue;
        if (await options.revocations.isRevoked(v.jti)) continue;
        liste.push({ jti: v.jti, compteId: v.compteId, route: v.route, ressource: v.ressource, creeLe: v.creeLe, expireLe: v.expireLe });
      }
      res.json(liste);
    } catch (erreur) {
      next(erreur);
    }
  };

  const routeRevoquerJeton: RequestHandler = async (req, res, next) => {
    try {
      res.set('Cache-Control', 'no-store');
      const moi = moiDeReq(req);
      const jti = String(req.params.jti ?? '').trim();
      const entree = jetonsEmis.get(jti);
      if (!entree || (entree.compteId !== String(moi.id) && moi.role !== 'admin')) {
        res.status(404).json({ erreur: 'ce jeton MCP est introuvable' });
        return;
      }
      await options.revocations.revoke(jti, entree.expireMs);
      jetonsEmis.delete(jti);
      res.status(200).json({ revoque: true, jti });
    } catch (erreur) {
      next(erreur);
    }
  };

  ${options.accords ? `
  const routeListerAccords: RequestHandler = async (req, res, next) => {
    try {
      res.set('Cache-Control', 'no-store');
      if (!fileAutonome) { res.json([]); return; }
      const moi = moiDeReq(req);
      const enAttente = await fileAutonome.list({ status: 'pending', limit: 100 });
      res.json(
        enAttente
          .filter((a) => {
            const meta = (a.meta ?? {}) as { compteId: string | null; roleRequis: string | null };
            if (moi.role === 'admin') return true;
            if (meta.roleRequis) return moi.role === meta.roleRequis;
            return meta.compteId !== null && meta.compteId === moi.id;
          })
          .map((a) => {
            const meta = (a.meta ?? {}) as { agent: string; action: string; donnee: string; cible: string; roleRequis: string | null };
            const inp = (a.input ?? {}) as { id?: string; parametres?: Record<string, unknown> };
            return {
              id: a.id,
              agent: meta.agent,
              action: meta.action,
              donnee: meta.donnee,
              cible: meta.cible ?? inp.id ?? '',
              parametres: inp.parametres ?? {},
              roleRequis: meta.roleRequis,
              creeLe: new Date(a.createdAt).toISOString(),
              expireLe: a.expiresAt ? new Date(a.expiresAt).toISOString() : null,
            };
          }),
      );
    } catch (erreur) {
      next(erreur);
    }
  };

  const routeTrancherAccord: RequestHandler = async (req, res, next) => {
    try {
      if (!fileAutonome) { res.status(404).json({ erreur: 'Cet accord est introuvable.' }); return; }
      const moi = moiDeReq(req);
      const corps = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const decision = corps.decision === 'approuver' || corps.accord === true ? 'approuver' : corps.decision === 'refuser' || corps.accord === false ? 'refuser' : undefined;
      if (!decision) { res.status(400).json({ erreur: 'précisez « decision » : "approuver" ou "refuser"' }); return; }
      const id = String(req.params.id ?? '');
      try {
        if (decision === 'approuver') {
          const { action, result } = await fileAutonome.approve(id, { decider: moi as never });
          res.json({ statut: 'approuve', id: action.id, resultat: result });
        } else {
          const action = await fileAutonome.reject(id, { decider: moi as never, reason: typeof corps.raison === 'string' ? corps.raison : undefined });
          res.json({ statut: 'refuse', id: action.id });
        }
      } catch (erreur) {
        if (erreur instanceof ApprovalError) {
          if (erreur.code === 'not_found') { res.status(404).json({ erreur: 'Cet accord est introuvable.' }); return; }
          if (erreur.code === 'forbidden') { res.status(403).json({ erreur: "Vous n'avez pas le droit de décider cet accord." }); return; }
          if (erreur.code === 'already_decided') { res.status(409).json({ erreur: 'Cet accord a déjà été traité.' }); return; }
          if (erreur.code === 'expired') { res.status(410).json({ erreur: 'Cet accord a expiré.' }); return; }
          if (erreur.code === 'execution_failed') {
            const cause = (erreur as { cause?: Error }).cause;
            res.status(400).json({ erreur: cause?.message || "L'action n'a pas pu s'exécuter." });
            return;
          }
          res.status(400).json({ erreur: erreur.message });
          return;
        }
        throw erreur;
      }
    } catch (erreur) {
      next(erreur);
    }
  };
  ` : ''}

  return {
    creerJetonPour,
    routeOAuth,
    routeMcp: deleguerHandler,
    routeMetadonnees: deleguerHandler,
    routeCreerJeton,
    routeListerJetons,
    routeRevoquerJeton,
    ${options.accords ? 'routeListerAccords, routeTrancherAccord,' : ''}
    async fermerTout() {
      await Promise.all([...handlers.values()].map((h) => h.closeAll().catch(() => {})));
    },
  };
}
`);
  }

  return parties.join('');
}
