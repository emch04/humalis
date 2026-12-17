import { humalisAuDessus } from '../fichier-au-dessus.js';
import { lireArchiveNode } from '../cibles/commun/archives-node.js';
/**
 * `humalis lancer fichier.humalis` : fait tourner un programme directement, sans projet produit, sans
 * `npm install` et sans construction. Le programme est compilé en mémoire, servi par un petit serveur
 * local (127.0.0.1 seulement) et recompilé à chaque enregistrement. Rien n'est écrit sur le disque.
 */
import { LIMITE_FICHIERS_MACHINE } from './serveur/fichiers.js';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { lstatSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { lireApiExterne } from '../cibles/serveur/api-externe.js';
import { Machine } from './machine.js';
import type { Duplex } from 'node:stream';
import { accepterWebsocket, estDemandeWebsocket, origineAcceptee, refuserWebsocket, type ClientWebsocket } from '../reseau/websocket.js';
import type { Ressources } from './noyau.js';
import { preparationJeux3d } from './jeux3d.js';

export interface OptionsLancer {
  port: number;
  ouvrir: boolean;
  /** Option « --mesurer » : active le bandeau et les compteurs de scène partout. */
  mesurer?: boolean;
  /** Où la machine dit ce qu'elle fait (la sortie d'erreur de la commande). */
  dire: (message: string) => void;
  /** Des adresses servies avant celles du programme (l'éditeur de scène, `humalis editer`) : vrai si la requête est prise. */
  intercepter?: (requete: IncomingMessage, reponse: ServerResponse) => boolean | Promise<boolean>;
}

const LIMITE_CORPS = 2_000_000;

/** Les fichiers d'un dossier et de ses sous-dossiers, relatifs à lui (« couvertures/tome-1.jpg ») ; undefined s'il n'existe pas. */
export function listerFichiers(dossier: string): string[] | undefined {
  try {
    if (!statSync(dossier).isDirectory()) return undefined;
    const racineReelle = realpathSync(dossier);
    return readdirSync(dossier, { recursive: true, encoding: 'utf8' })
      .map((c) => c.replace(/\\/g, '/'))
      .filter((c) => {
        if (!c || c.split('/').some((m) => m.startsWith('.') || m === '..' || m === '')) return false;
        try {
          const complet = join(dossier, c);
          if (lstatSync(complet).isSymbolicLink()) return false;
          const reel = relative(racineReelle, realpathSync(complet));
          if (!reel || reel === '..' || reel.startsWith('..' + sep) || isAbsolute(reel)) return false;
          return statSync(complet).isFile();
        } catch { return false; }
      });
  } catch {
    return undefined;
  }
}

function lireFichier(chemin: string): Buffer | undefined {
  try {
    return statSync(chemin).isFile() ? readFileSync(chemin) : undefined;
  } catch {
    return undefined;
  }
}

function lireFichierDansDossier(dossier: string, cheminRelatif: string): Buffer | undefined {
  if (!cheminRelatif || cheminRelatif.includes('\0') || /^([a-z][a-z0-9+.-]*:|\/\/)/i.test(cheminRelatif) || isAbsolute(cheminRelatif)) return undefined;
  const propre = cheminRelatif.replace(/\\/g, '/');
  const racine = resolve(dossier);
  const cible = resolve(racine, propre);
  const rel = relative(racine, cible);
  if (!rel || rel === '..' || rel.startsWith('..' + sep) || isAbsolute(rel) || rel.split(sep).some((p) => p.startsWith('.'))) return undefined;
  try {
    const racineReelle = realpathSync(racine);
    const cibleReelle = realpathSync(cible);
    const relReel = relative(racineReelle, cibleReelle);
    if (!relReel || relReel === '..' || relReel.startsWith('..' + sep) || isAbsolute(relReel)) return undefined;
    return statSync(cibleReelle).isFile() ? readFileSync(cibleReelle) : undefined;
  } catch {
    return undefined;
  }
}

/** Les ressources d'un projet lancé depuis le disque. */
export function ressourcesDuProjet(dossier: string, dire: (message: string) => void): Ressources {
  return {
    texte: (c) => lireFichierDansDossier(dossier, c)?.toString('utf8'),
    octets: (c) => {
      const octets = lireFichierDansDossier(dossier, c);
      return octets && new Uint8Array(octets.buffer, octets.byteOffset, octets.length);
    },
    liste: (d) => listerFichiers(d === '.' || d === './' ? dossier : join(dossier, d)),
    jeux3d: preparationJeux3d(dire),
  };
}
const signature = (chemin: string): string => {
  try { const e = statSync(chemin); return `${e.mtimeMs}:${e.size}`; } catch { return 'absent'; }
};

function lireCorps(requete: IncomingMessage, limite = LIMITE_CORPS): Promise<Buffer | 'trop-gros'> {
  return new Promise((ok, echec) => {
    const morceaux: Buffer[] = [];
    let taille = 0;
    requete.on('data', (m: Buffer) => {
      taille += m.length;
      if (taille > limite) { requete.destroy(); ok('trop-gros'); } else morceaux.push(m);
    });
    requete.on('end', () => ok(Buffer.concat(morceaux)));
    requete.on('error', echec);
  });
}

/** Seulement la machine locale : un autre nom d'hôte (une attaque par « rebinding » DNS) est refusé. */
export const hoteLocal = (hote: string | undefined): boolean => /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(hote ?? '');

function ecrireReponse(res: ServerResponse, statut: number, entetes: Record<string, string | string[]>, corps?: string | Uint8Array): void {
  res.writeHead(statut, entetes);
  res.end(corps);
}

/**
 * « websocket "partie" pour joueur : » : /ws/partie. La session est lue comme pour une route ; une page d'un autre site
 * ne peut pas l'ouvrir avec les cookies de la personne. Chaque événement est joué par le serveur en mémoire.
 */
function servirWebsocket(machine: Machine, ouverts: Map<string, Set<ClientWebsocket>>, requete: IncomingMessage, socket: Duplex, tete: Buffer, dire: (m: string) => void): void {
  socket.on('error', () => socket.destroy());
  if (!hoteLocal(requete.headers.host)) return refuserWebsocket(socket, 403, 'la machine ne répond qu\'à localhost');
  const url = new URL(requete.url ?? '/', 'http://localhost');
  // Les salons du multijoueur : /humalis/salons/<nom>, mêmes contrôles qu'un websocket.
  const salon = /^\/humalis\/salons\/([a-z0-9][a-z0-9-]*)\/?$/.exec(url.pathname)?.[1];
  if (salon !== undefined) return servirSalon(machine, salon, url, requete, socket, tete);
  const nom = /^\/ws\/([a-z0-9][a-z0-9-]*)\/?$/.exec(url.pathname)?.[1];
  const serveur = nom === undefined ? undefined : machine.serveurDuWebsocket(nom);
  if (nom === undefined || !serveur) return refuserWebsocket(socket, 404, "ce websocket n'existe pas");
  if (!estDemandeWebsocket(requete)) return refuserWebsocket(socket, 400, 'une demande WebSocket (version 13) est attendue');
  if (!origineAcceptee(requete)) return refuserWebsocket(socket, 403, "une page d'un autre site ne peut pas ouvrir ce websocket");
  const entetes: Record<string, string> = {};
  for (const [n, v] of Object.entries(requete.headers)) if (v !== undefined) entetes[n] = Array.isArray(v) ? v.join(', ') : v;
  const permis = serveur.ouvrirWebsocket(nom, { methode: 'GET', chemin: url.pathname, requete: url.searchParams, entetes });
  if ('statut' in permis) return refuserWebsocket(socket, permis.statut, permis.message);
  const clients = ouverts.get(nom) ?? ouverts.set(nom, new Set()).get(nom)!;
  // Les événements d'un même client se jouent dans l'ordre : l'arrivée, puis chaque message, puis le départ.
  let suite: Promise<void> = Promise.resolve();
  const jouer = (quand: 'arrivee' | 'message' | 'depart', texte?: string) => {
    suite = suite.then(() => serveur.evenementWebsocket(nom, quand, { id: client.id, compte: permis.compte }, {
      client: (t) => client.envoyer(t),
      tous: (t) => { for (const autre of clients) autre.envoyer(t); },
    }, texte)).catch((erreur: unknown) => dire(`Erreur du websocket « ${nom} » : ${erreur instanceof Error ? erreur.message : String(erreur)}`));
  };
  const client = accepterWebsocket(requete, socket, tete, {
    message: (texte) => jouer('message', texte),
    fin: () => {
      clients.delete(client);
      jouer('depart');
    },
  });
  clients.add(client);
  jouer('arrivee');
}

function servirSalon(machine: Machine, nom: string, url: URL, requete: IncomingMessage, socket: Duplex, tete: Buffer): void {
  const serveur = machine.serveurDuSalon(nom);
  if (!serveur) return refuserWebsocket(socket, 404, "ce salon n'existe pas");
  if (!estDemandeWebsocket(requete)) return refuserWebsocket(socket, 400, 'une demande WebSocket (version 13) est attendue');
  if (!origineAcceptee(requete)) return refuserWebsocket(socket, 403, "une page d'un autre site ne peut pas ouvrir ce salon");
  const entetes: Record<string, string> = {};
  for (const [n, v] of Object.entries(requete.headers)) if (v !== undefined) entetes[n] = Array.isArray(v) ? v.join(', ') : v;
  const permis = serveur.ouvrirSalon(nom, { methode: 'GET', chemin: url.pathname, requete: url.searchParams, entetes });
  if ('statut' in permis) return refuserWebsocket(socket, permis.statut, permis.message);
  let ecoute: { message(texte: string): void; fin(): void } | undefined;
  const connexion = accepterWebsocket(requete, socket, tete, { message: (texte) => ecoute?.message(texte), fin: () => ecoute?.fin() });
  ecoute = serveur.salons().accueillir(nom, connexion, permis.compte ?? null);
}

async function servir(machine: Machine, requete: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!hoteLocal(requete.headers.host)) return ecrireReponse(res, 403, { 'content-type': 'text/plain; charset=utf-8' }, 'La machine ne répond qu\'à localhost.');
  const url = new URL(requete.url ?? '/', 'http://localhost');
  const entetes: Record<string, string> = {};
  for (const [nom, valeur] of Object.entries(requete.headers)) if (valeur !== undefined) entetes[nom] = Array.isArray(valeur) ? valeur.join(', ') : valeur;
  let corps: unknown;
  let formulaire: Uint8Array | undefined;
  if (requete.method !== 'GET' && requete.method !== 'HEAD') {
    // Un formulaire multipart (l'envoi d'un fichier) : gardé tel quel, jusqu'à la limite des fichiers de la machine.
    const multipart = /^multipart\/form-data\b/i.test(entetes['content-type'] ?? '');
    const brut = await lireCorps(requete, multipart ? LIMITE_FICHIERS_MACHINE + 1024 * 1024 : LIMITE_CORPS);
    if (brut === 'trop-gros') return ecrireReponse(res, 413, { 'content-type': 'application/json' }, JSON.stringify({ erreur: 'les données envoyées sont trop grosses' }));
    if (multipart) formulaire = new Uint8Array(brut);
    else if (brut.length > 0) {
      try { corps = JSON.parse(brut.toString('utf8')); }
      catch { return ecrireReponse(res, 400, { 'content-type': 'application/json' }, JSON.stringify({ erreur: 'les données envoyées doivent être un objet JSON' })); }
    }
  }
  const reponse = await machine.traiter({ methode: requete.method ?? 'GET', chemin: url.pathname, requete: url.searchParams, entetes, corps, ...(formulaire ? { brut: formulaire } : {}) });
  if (reponse.direct) {
    res.writeHead(reponse.statut, { ...reponse.entetes, connection: 'keep-alive', 'x-accel-buffering': 'no' });
    const fin = reponse.direct((texte) => { if (!res.writableEnded) res.write(texte); });
    requete.on('close', fin);
    return;
  }
  if (requete.method === 'HEAD') return ecrireReponse(res, reponse.statut, reponse.entetes);
  ecrireReponse(res, reponse.statut, reponse.entetes, reponse.corps);
}

export function ouvrirLeNavigateur(adresse: string): void {
  const [commande, args] = process.platform === 'darwin' ? ['open', [adresse]] : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', adresse]] : ['xdg-open', [adresse]];
  spawn(commande, args, { stdio: 'ignore', detached: true }).on('error', () => undefined).unref();
}

async function ecouter(serveur: Server, port: number): Promise<number> {
  for (let essai = 0; essai < 20; essai++) {
    const choisi = port === 0 ? 0 : port + essai;
    try {
      await new Promise<void>((ok, echec) => { serveur.once('error', echec); serveur.listen(choisi, '127.0.0.1', () => { serveur.off('error', echec); ok(); }); });
      const adresse = serveur.address();
      return typeof adresse === 'object' && adresse ? adresse.port : choisi;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EADDRINUSE' || port === 0) throw e;
    }
  }
  throw new Error(`Aucun port libre entre ${port} et ${port + 19}.`);
}

export interface MachineLancee {
  machine: Machine;
  port: number;
  adresse: string;
  arreter(): Promise<void>;
}

/** Démarre la machine sur ce fichier et la rend ; undefined (avec le message dit) si elle ne peut pas démarrer. */
export async function demarrer(fichier: string, options: OptionsLancer): Promise<MachineLancee | undefined> {
  const chemin = resolve(fichier);
  const dossier = dirname(chemin);
  const dire = options.dire;
  if (lireFichier(chemin) === undefined) {
    dire(`Impossible de lire le fichier « ${fichier} ».`);
    return undefined;
  }
  let adresse = `http://localhost:${options.port}`;
  const machine = new Machine({
    adresse: () => adresse,
    lireApiExterne,
    lireArchive: lireArchiveNode,
    ...(options.mesurer ? { mesurer: true } : {}),
    principal: chemin,
    lire: (autre) => (/[\\/](paquets|node_modules)[\\/]/.test(resolve(autre)) || humalisAuDessus(dossier, resolve(autre)) ? lireFichier(autre) : lireFichierDansDossier(dossier, relative(dossier, resolve(autre))))?.toString('utf8'),
    ressources: ressourcesDuProjet(dossier, dire),
    sourceDe: (relatif) => lireFichierDansDossier(dossier, relatif)?.toString('utf8'),
    journal: (m) => dire(`  ${m}`),
  });

  const charger = async (): Promise<boolean> => {
    const source = lireFichier(chemin)?.toString('utf8');
    if (source === undefined) { dire(`Le fichier « ${fichier} » a disparu.`); return false; }
    const resultat = await machine.charger(source);
    if (!resultat.ok) {
      dire(machine.erreurs);
      dire('\nLe programme a des erreurs : la page les montre, et se recharge dès que vous les corrigez.');
      return false;
    }
    for (const d of resultat.diagnostics) dire(`Avertissement${d.fichier ? `, ${d.fichier}` : ''}, ligne ${d.ligne} : ${d.message}`);
    for (const note of resultat.notes) dire(note.startsWith('compilé') ? `Prêt : ${note}.` : `Attention : ${note}`);
    return true;
  };

  const premier = await charger();
  const serveur = createServer((requete, reponse) => {
    const prise = options.intercepter ? Promise.resolve(options.intercepter(requete, reponse)) : Promise.resolve(false);
    prise.then((oui) => (oui ? undefined : servir(machine, requete, reponse))).catch((erreur: unknown) => {
      dire(`Erreur de la machine : ${erreur instanceof Error ? erreur.message : String(erreur)}`);
      if (!reponse.headersSent) ecrireReponse(reponse, 500, { 'content-type': 'text/plain; charset=utf-8' }, 'Erreur de la machine.');
      else reponse.end();
    });
  });
  // Les websockets du programme ; un programme rechargé les ferme (1012 : le service redémarre), les clients se reconnectent.
  const websockets = new Map<string, Set<ClientWebsocket>>();
  serveur.on('upgrade', (requete, socket, tete) => servirWebsocket(machine, websockets, requete, socket, tete, dire));
  const fermerWebsockets = () => {
    for (const clients of websockets.values()) for (const client of clients) client.fermer(1012, 'programme rechargé');
    websockets.clear();
  };
  let port: number;
  try { port = await ecouter(serveur, options.port); }
  catch (e) { machine.arreter(); dire((e as Error).message); return undefined; }
  adresse = `http://localhost:${port}`;
  if (port !== options.port) dire(`Le port ${options.port} est pris : la machine écoute sur ${port}.`);

  if (premier) {
    const serveurDesComptes = machine.serveur;
    const services = machine.nomsDesServices();
    dire(`\nHumalis tourne sur ${adresse}   (panneau : ${adresse}/__machine)`);
    if (serveurDesComptes) {
      if (services.length > 1) {
        dire(`Les services ${services.map((nom) => `« ${nom} »`).join(', ')} tournent en mémoire. « ${serveurDesComptes.serveur.nom} » garde les comptes du projet. Tout est perdu à l'arrêt.`);
      } else dire('Le serveur du programme tourne en mémoire (données, droits, comptes) : tout est perdu à l\'arrêt.');
      if (serveurDesComptes.comptesDEssai.length > 0) {
        dire(`Comptes d'essai (mot de passe : ${serveurDesComptes.comptesDEssai[0].motDePasse}) :`);
        for (const c of serveurDesComptes.comptesDEssai) dire(`  ${c.email}  (${c.role})`);
      }
      const limites = machine.limites();
      if (limites.length > 0) {
        dire('Ce que la machine ne fait pas pour de vrai :');
        for (const l of limites) {
          const contexte = [l.service, l.emplacement].filter(Boolean).join(', ');
          dire(`  - ${contexte ? `${contexte} : ` : ''}${l.fonction} : ${l.explication}`);
        }
      }
    }
    dire('Enregistrez le fichier : la page change toute seule. Ctrl+C pour arrêter.');
  } else dire(`\nHumalis écoute sur ${adresse}.`);
  if (options.ouvrir) ouvrirLeNavigateur(adresse);

  // Le rechargement : on regarde le fichier, ceux qu'il utilise et ce qu'il lit à côté (styles, images).
  let signatures = new Map<string, string>();
  const surveilles = (): string[] => {
    const { projet, ressources: lues } = machine.fichiersLus();
    return [chemin, ...projet.map((p) => join(dossier, p)), ...lues.map((r) => join(dossier, r))];
  };
  const photographier = () => new Map(surveilles().map((c) => [c, signature(c)]));
  signatures = photographier();
  let occupe = false;
  const minuteur = setInterval(() => {
    if (occupe) return;
    const suivantes = photographier();
    const change = [...suivantes].some(([c, s]) => signatures.get(c) !== s) || [...signatures.keys()].some((c) => !suivantes.has(c));
    if (!change) return;
    occupe = true;
    fermerWebsockets();
    void charger().finally(() => { signatures = photographier(); occupe = false; });
  }, 200);

  return {
    machine,
    port,
    adresse,
    arreter: () => new Promise<void>((fin) => {
      clearInterval(minuteur);
      machine.arreter();
      fermerWebsockets();
      serveur.closeAllConnections();
      serveur.close(() => fin());
    }),
  };
}

/** Lance la machine sur ce fichier ; rend le code de sortie quand on l'arrête (Ctrl+C). */
export async function lancer(fichier: string, options: OptionsLancer): Promise<number> {
  const lancee = await demarrer(fichier, options);
  if (!lancee) return 1;
  return await new Promise<number>((fin) => {
    const arreter = () => void lancee.arreter().then(() => fin(0));
    process.once('SIGINT', arreter);
    process.once('SIGTERM', arreter);
  });
}
