/**
 * `humalis editer jeu.humalis` : l'éditeur de scène, servi sur la machine locale.
 *
 * La commande démarre la machine de `humalis lancer` sur le jeu (même compilation en mémoire, mêmes fichiers servis,
 * même surveillance du disque : le jeu se recharge quand un décor est enregistré) et lui ajoute les adresses
 * `/__editeur/…` : la page de l'éditeur, l'état des fichiers .hscene posés par `decor` et `morceau`, les opérations
 * (src/editeur-scene/document.ts), l'enregistrement, et les modèles convertis à la demande.
 *
 * Sécurité : la machine n'écoute que 127.0.0.1 et ne répond qu'à l'hôte localhost ; chaque demande de l'éditeur porte
 * un jeton tiré au hasard au démarrage (écrit dans la page), et les envois doivent venir de la même origine. Seuls les
 * fichiers .hscene que le jeu pose s'écrivent, dans son dossier, et seulement s'ils se relisent sans erreur.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, realpathSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { demarrer, hoteLocal, listerFichiers, ouvrirLeNavigateur, type MachineLancee } from '../machine/lancer.js';
import { compilerProjet } from '../fichiers.js';
import { creerLecteurProjet } from '../fichier-au-dessus.js';
import type { Application, Valeur } from '../ri/types.js';
import type { FormeRI, SceneRI } from '../ri/jeux.js';
import { convertirModele } from '../ri/modeles.js';
import { nomDeLaCopie } from '../ri/medias.js';
import { forme3dJs, materiauxJs } from '../cibles/commun/jeux3d-web.js';
import type { TraduireJs } from '../cibles/commun/jeux-web.js';
import { lireDocument, operer, type Operation } from './document.js';
import { PAGE_EDITEUR_HTML, PAGE_EDITEUR_JS } from './page.js';

export interface OptionsEditer {
  port: number;
  ouvrir: boolean;
  dire: (message: string) => void;
}

export interface EditeurLance {
  adresse: string;
  jeton: string;
  machine: MachineLancee;
  arreter(): Promise<void>;
}

/** La taille la plus grande d'un .hscene envoyé par la page. */
export const LIMITE_HSCENE = 2_000_000;
const EXTENSION_HSCENE = /\.hscene$/i;
const EXTENSION_MODELE = /\.(glb|gltf)$/i;
const DOSSIERS_IGNORES = /(^|\/)(node_modules|\.git|\.humalis|dist)(\/|$)/;

/** Le texte de départ d'un décor que le jeu pose mais qui n'existe pas encore. */
export const DECOR_NEUF = `# Décor préparé dans l'éditeur de scène de Humalis (humalis editer) ; il se lit et se modifie aussi à la main.
plan a 0, 0, 0 de 40 par 40 avec couleur "#7a9a5a"
repere "depart" a 0, 0, 0
`;

/** Un fichier .hscene posé par le jeu : par `decor` (à une ou plusieurs places) ou par `morceau`. */
interface FichierPose {
  fichier: string;
  places: [number, number, number][];
  genre: 'decor' | 'morceau';
}

/** Les .hscene que pose une application, dans l'ordre de leur première ligne. */
export function fichiersPoses(application: Application): FichierPose[] {
  const poses = new Map<string, FichierPose>();
  const voir = (x: unknown): void => {
    if (Array.isArray(x)) return x.forEach(voir);
    if (!x || typeof x !== 'object') return;
    const o = x as Record<string, unknown>;
    if (o.type === 'forme' && o.genre === 'morceau' && typeof o.fichier === 'string') {
      const f = o as unknown as FormeRI;
      const fichier = f.fichierSource ?? f.fichier!;
      const pose = poses.get(fichier) ?? poses.set(fichier, { fichier, places: [], genre: f.toujours ? 'decor' : 'morceau' }).get(fichier)!;
      if (f.toujours) {
        pose.genre = 'decor';
        const place = f.decalage ?? [0, 0, 0];
        if (!pose.places.some((p) => p.every((n, i) => n === place[i]))) pose.places.push([...place]);
      }
      return;
    }
    for (const v of Object.values(o)) if (v && typeof v === 'object') voir(v);
  };
  for (const e of [...application.ecrans, ...application.composants]) voir(e.vue);
  for (const p of poses.values()) if (p.places.length === 0) p.places.push([0, 0, 0]);
  return [...poses.values()];
}

/** La première scène 3d qui pose ce fichier (ou la première scène 3d). */
function sceneDe(application: Application, fichier?: string): SceneRI | undefined {
  const scenes: SceneRI[] = [];
  const voir = (x: unknown): void => {
    if (Array.isArray(x)) return x.forEach(voir);
    if (!x || typeof x !== 'object') return;
    const o = x as Record<string, unknown>;
    if (o.type === 'scene' && o.troisD) scenes.push(o as unknown as SceneRI);
    for (const v of Object.values(o)) if (v && typeof v === 'object') voir(v);
  };
  for (const e of application.ecrans) voir(e.vue);
  return scenes.find((s) => fichier !== undefined && JSON.stringify(s.corps).includes(JSON.stringify(fichier))) ?? scenes[0];
}

// ─── Les valeurs connues à la compilation, pour la lumière et les matériaux du jeu ───

function valeurConstante(v: Valeur | undefined, etat: ReadonlyMap<string, Valeur>, profondeur = 0): unknown {
  if (!v || typeof v !== 'object' || profondeur > 30) return undefined;
  const o = v as unknown as Record<string, unknown>;
  switch (o.type) {
    case 'nombre':
    case 'booleen':
      return o.valeur;
    case 'texte': {
      const parties = o.parties as { texte?: string }[] | undefined;
      return parties?.every((p) => typeof p.texte === 'string') ? parties.map((p) => p.texte).join('') : undefined;
    }
    case 'calcul': {
      const g = valeurConstante(o.gauche as Valeur, etat, profondeur + 1);
      const d = valeurConstante(o.droite as Valeur, etat, profondeur + 1);
      if (typeof g !== 'number' || typeof d !== 'number') return undefined;
      return o.operateur === '+' ? g + d : o.operateur === '-' ? g - d : o.operateur === '*' ? g * d : o.operateur === '/' && d !== 0 ? g / d : undefined;
    }
    case 'variable':
      return valeurConstante(etat.get(String(o.nom)), etat, profondeur + 1);
    default:
      return undefined;
  }
}

/** Une traduction en JavaScript qui n'écrit que des valeurs connues à la compilation (les autres : undefined). */
function traductionConstante(application: Application): TraduireJs {
  const etat = new Map<string, Valeur>();
  for (const e of application.ecrans) for (const v of e.etat) if (v.initiale) etat.set(v.nom, v.initiale);
  return {
    x: (v) => JSON.stringify(valeurConstante(v, etat)) ?? 'undefined',
    condition: () => 'false',
    nom: (n) => n,
  };
}

const ENVIRONNEMENT = new Set(['soleil', 'ambiante', 'ciel', 'brouillard']);
/** Les formes du jeu montrées autour du décor (un sol, un mur), quand toutes leurs valeurs sont connues à la compilation. */
const CONTEXTE = new Set(['cube', 'sphere', 'plan', 'modele', 'terrain', 'lumiere']);

/** Le module de la scène pour la page : sa taille, la lumière, le ciel et les matériaux du jeu. */
export function moduleScene(application: Application | undefined, fichier?: string): string {
  const scene = application ? sceneDe(application, fichier) : undefined;
  if (!application || !scene) {
    return 'export const largeur = 960;\nexport const hauteur = 540;\nexport const ciel = true;\nexport const environnement = [{ g: "soleil", dx: 1, dy: -1.6, dz: -0.8, i: 3 }];\nexport const contexte = [];\nexport const materiaux = {};\n';
  }
  const t = traductionConstante(application);
  const formes = scene.corps.filter((n): n is FormeRI => n.type === 'forme' && ENVIRONNEMENT.has(n.genre));
  const contexte = scene.corps
    .filter((n): n is FormeRI => n.type === 'forme' && CONTEXTE.has(n.genre))
    .map((f) => forme3dJs({ ...f, physique: undefined }, t, '/'))
    .filter((js) => !js.includes('undefined'));
  return [
    `export const largeur = ${scene.largeur};`,
    `export const hauteur = ${scene.hauteur};`,
    `export const ciel = ${scene.ciel ? 'true' : 'false'};`,
    `export const fond = ${scene.fond ? t.x(scene.fond) : 'undefined'};`,
    `export const environnement = [${formes.map((f) => forme3dJs(f, t, '/')).join(', ')}];`,
    `export const contexte = [${contexte.join(', ')}];`,
    `export const materiaux = ${materiauxJs(scene.materiaux, t, '/')};`,
    '',
  ].join('\n');
}

// ─── Les chemins sûrs ───

class RefusEditeur extends Error {
  constructor(readonly statut: number, message: string) {
    super(message);
  }
}

/** Un chemin relatif au dossier du jeu, sans « .. » ni chemin absolu ; rend le chemin complet. */
function cheminSur(dossier: string, relatifDemande: unknown): { relatif: string; complet: string } {
  if (typeof relatifDemande !== 'string' || relatifDemande === '' || relatifDemande.includes('\0') || relatifDemande.length > 500) {
    throw new RefusEditeur(400, 'le nom du fichier manque ou ne va pas.');
  }
  const propre = relatifDemande.replace(/\\/g, '/');
  if (isAbsolute(propre) || /^[a-z]:/i.test(propre) || propre.split('/').some((p) => p === '..')) {
    throw new RefusEditeur(400, `« ${relatifDemande} » sort du dossier du jeu : l'éditeur n'y touche pas.`);
  }
  const complet = resolve(dossier, propre);
  const rel = relative(dossier, complet);
  if (rel === '' || rel.startsWith('..') || isAbsolute(rel)) throw new RefusEditeur(400, `« ${relatifDemande} » sort du dossier du jeu.`);
  // Un lien symbolique ne doit pas mener hors du dossier.
  const reel = realpathSync(dossier);
  let parent = dirname(complet);
  while (!existsSync(parent)) parent = dirname(parent);
  const parentReel = realpathSync(parent);
  if (parentReel !== reel && !parentReel.startsWith(reel + sep)) throw new RefusEditeur(400, `« ${relatifDemande} » sort du dossier du jeu.`);
  if (existsSync(complet)) {
    if (lstatSync(complet).isSymbolicLink()) {
      const cible = realpathSync(complet);
      if (!cible.startsWith(reel + sep)) throw new RefusEditeur(400, `« ${relatifDemande} » mène hors du dossier du jeu.`);
    }
  }
  return { relatif: rel.split(sep).join('/'), complet };
}

const lireTexte = (complet: string): string | undefined => {
  try {
    return statSync(complet).isFile() ? readFileSync(complet, 'utf8') : undefined;
  } catch {
    return undefined;
  }
};

// ─── Les réponses ───

function repondre(res: ServerResponse, statut: number, type: string, corps: string | Uint8Array, entetes: Record<string, string> = {}): void {
  res.writeHead(statut, {
    'content-type': type,
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
    ...entetes,
  });
  res.end(corps);
}

const json = (res: ServerResponse, statut: number, corps: unknown) => repondre(res, statut, 'application/json; charset=utf-8', JSON.stringify(corps));

/** La politique de la page : ses scripts et ceux du moteur, ses images et ses fils de décodage, rien d'ailleurs. */
const POLITIQUE = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; worker-src 'self' blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";

function lireCorps(requete: IncomingMessage, limite: number): Promise<Buffer | 'trop-gros'> {
  return new Promise((ok, echec) => {
    const morceaux: Buffer[] = [];
    let taille = 0;
    let fini = false;
    requete.on('data', (m: Buffer) => {
      if (fini) return;
      taille += m.length;
      if (taille > limite) {
        fini = true;
        ok('trop-gros');
        requete.resume();
      } else morceaux.push(m);
    });
    requete.on('end', () => { if (!fini) ok(Buffer.concat(morceaux)); });
    requete.on('error', echec);
  });
}

/** Les adresses de l'éditeur, ajoutées à la machine. */
export class ServeurEditeur {
  private readonly modeles = new Map<string, { signature: string; octets: Uint8Array; boite: { min: number[]; max: number[] } }>();

  constructor(
    private readonly dossier: string,
    readonly jeton: string,
    private readonly application: () => Application | undefined,
    private readonly erreurs: () => string,
  ) {}

  /** Vrai si la requête est pour l'éditeur (et lui a répondu). */
  async traiter(requete: IncomingMessage, res: ServerResponse): Promise<boolean> {
    const url = new URL(requete.url ?? '/', 'http://localhost');
    if (url.pathname !== '/__editeur' && !url.pathname.startsWith('/__editeur/')) return false;
    try {
      await this.servir(requete, res, url);
    } catch (err) {
      if (err instanceof RefusEditeur) json(res, err.statut, { erreur: err.message });
      else json(res, 400, { erreur: (err as Error).message });
    }
    return true;
  }

  private verifierJeton(requete: IncomingMessage): void {
    const donne = Buffer.from(String(requete.headers['x-humalis-editeur'] ?? ''));
    const attendu = Buffer.from(this.jeton);
    if (donne.length !== attendu.length || !timingSafeEqual(donne, attendu)) {
      throw new RefusEditeur(403, 'cette demande ne vient pas de la page de l’éditeur (jeton absent ou faux).');
    }
  }

  private verifierOrigine(requete: IncomingMessage): void {
    const origine = requete.headers.origin;
    const site = requete.headers['sec-fetch-site'];
    if (site !== undefined && site !== 'same-origin' && site !== 'none') throw new RefusEditeur(403, 'une page d’un autre site ne peut pas écrire les fichiers du jeu.');
    if (origine !== undefined && origine !== `http://${requete.headers.host}`) throw new RefusEditeur(403, 'une page d’un autre site ne peut pas écrire les fichiers du jeu.');
  }

  private async servir(requete: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
    if (!hoteLocal(requete.headers.host)) throw new RefusEditeur(403, 'l’éditeur ne répond qu’à localhost.');
    const methode = requete.method ?? 'GET';
    const chemin = url.pathname;

    if (methode === 'GET' && (chemin === '/__editeur' || chemin === '/__editeur/')) {
      return repondre(res, 200, 'text/html; charset=utf-8', PAGE_EDITEUR_HTML.replace('§JETON§', this.jeton), { 'content-security-policy': POLITIQUE, 'x-frame-options': 'DENY' });
    }
    if (methode === 'GET' && chemin === '/__editeur/editeur.js') {
      return repondre(res, 200, 'text/javascript; charset=utf-8', PAGE_EDITEUR_JS);
    }

    // La lumière et les matériaux du jeu : un module que la page importe (sans en-tête possible), rien de privé.
    if (methode === 'GET' && chemin === '/__editeur/scene.js') {
      return repondre(res, 200, 'text/javascript; charset=utf-8', moduleScene(this.application(), url.searchParams.get('fichier') ?? undefined));
    }

    // Les modèles du dossier, convertis : le moteur les demande sans en-tête, comme la machine sert ceux du jeu.
    if (methode === 'GET' && chemin.startsWith('/__editeur/modeles/')) return this.servirModele(res, decodeURIComponent(chemin.slice('/__editeur/modeles/'.length)), false);

    this.verifierJeton(requete);
    if (methode === 'GET' && chemin === '/__editeur/etat') return json(res, 200, this.etat());
    if (methode === 'GET' && chemin.startsWith('/__editeur/boites/')) return this.servirModele(res, decodeURIComponent(chemin.slice('/__editeur/boites/'.length)), true);

    if (methode === 'POST' && ['/__editeur/lire', '/__editeur/modifier', '/__editeur/enregistrer'].includes(chemin)) {
      this.verifierOrigine(requete);
      if (!/^application\/json\b/i.test(requete.headers['content-type'] ?? '')) throw new RefusEditeur(415, 'les données envoyées sont du JSON.');
      const brut = await lireCorps(requete, LIMITE_HSCENE + 64 * 1024);
      if (brut === 'trop-gros') throw new RefusEditeur(413, 'le fichier envoyé est trop gros pour un décor.');
      let corps: Record<string, unknown>;
      try {
        corps = JSON.parse(brut.toString('utf8')) as Record<string, unknown>;
      } catch {
        throw new RefusEditeur(400, 'les données envoyées doivent être un objet JSON.');
      }
      if (!corps || typeof corps !== 'object') throw new RefusEditeur(400, 'les données envoyées doivent être un objet JSON.');
      const { relatif, complet } = this.fichierDuJeu(corps.fichier);
      const texte = corps.texte;
      if (typeof texte !== 'string' || texte.length > LIMITE_HSCENE) throw new RefusEditeur(400, 'le texte du fichier manque.');

      if (chemin === '/__editeur/lire') return json(res, 200, this.document(relatif, texte));
      if (chemin === '/__editeur/modifier') {
        const resultat = operer(relatif, texte, corps.operation as Operation);
        return json(res, 200, { ...this.document(relatif, resultat.texte), selection: resultat.selection });
      }
      // Enregistrer : seulement un fichier qui se relit, et seulement si le disque n'a pas changé à côté.
      const doc = lireDocument(relatif, texte);
      if (doc.erreur) throw new RefusEditeur(400, `le fichier n’est pas enregistré : ${doc.erreur}`);
      const surDisque = lireTexte(complet);
      if (typeof corps.base === 'string' && surDisque !== undefined && surDisque !== corps.base) {
        throw new RefusEditeur(409, `« ${relatif} » a changé sur le disque depuis son ouverture : rechargez-le avant d’enregistrer (vos changements restent dans Annuler).`);
      }
      // Un nom tiré au hasard, créé seulement s'il n'existe pas (« wx ») : un lien symbolique posé là d'avance par un
      // pack de décors piégé n'est jamais suivi, et ne remplace pas le décor au renommage.
      const provisoire = `${complet}.${randomBytes(8).toString('hex')}.enregistrement`;
      writeFileSync(provisoire, texte, { encoding: 'utf8', flag: 'wx' });
      renameSync(provisoire, complet);
      return json(res, 200, { ...this.document(relatif, texte), enregistre: true });
    }
    throw new RefusEditeur(404, 'cette adresse de l’éditeur n’existe pas.');
  }

  /** Un .hscene que le jeu pose : les autres fichiers ne s'écrivent pas. */
  private fichierDuJeu(demande: unknown): { relatif: string; complet: string } {
    const { relatif, complet } = cheminSur(this.dossier, demande);
    if (!EXTENSION_HSCENE.test(relatif)) throw new RefusEditeur(400, `« ${relatif} » n’est pas un fichier .hscene : l’éditeur n’écrit que les décors.`);
    const application = this.application();
    if (!application) throw new RefusEditeur(409, 'le jeu a des erreurs : corrigez-les, il se recompile tout seul.');
    if (!fichiersPoses(application).some((p) => p.fichier === relatif)) {
      throw new RefusEditeur(400, `« ${relatif} » n’est posé par aucun « decor » ni « morceau » du jeu.`);
    }
    return { relatif, complet };
  }

  /** Un document pour la page : ses objets, ses formes à dessiner (adresses des modèles résolues), son erreur. */
  document(fichier: string, texte: string): Record<string, unknown> {
    const doc = lireDocument(fichier, texte);
    const conversion = doc.conversion;
    // Le nom de la copie d'un modèle (« maison.glb.hmod ») et son fichier dans le dossier du jeu (« maison.glb »).
    const sources = new Map((conversion?.detailsModeles ?? []).map((m) => [`${nomDeLaCopie(m.fichier)}.hmod`, m.fichier]));
    const sourceDe = (copie: string) => sources.get(copie) ?? copie.replace(/\.hmod$/, '');
    const adresse = (copie: string) => `/__editeur/modeles/${sourceDe(copie).split('/').map(encodeURIComponent).join('/')}`;
    const formes = (conversion?.contenu.formes ?? []).map((f, i) => ({
      ...f,
      ligne: conversion!.lignes[i],
      ...(f.m ? { m: adresse(f.m), source: sourceDe(f.m) } : {}),
      ...(f.ml ? { ml: adresse(f.ml) } : {}),
      ...(f.ht ? { ht: `/terrains/${f.ht}` } : {}),
    }));
    return { fichier, texte, objets: doc.objets, formes, reperes: conversion?.reperes ?? [], ...(doc.erreur ? { erreur: doc.erreur } : {}) };
  }

  /** Les fichiers du jeu, les modèles du dossier, et les erreurs du jeu s'il en a. */
  etat(): Record<string, unknown> {
    const application = this.application();
    const modeles = (listerFichiers(this.dossier) ?? [])
      .filter((c) => EXTENSION_MODELE.test(c) && !DOSSIERS_IGNORES.test(c))
      .sort()
      .slice(0, 500);
    if (!application) return { fichiers: [], modeles, erreurs: this.erreurs() || 'le jeu ne se compile pas.' };
    const fichiers = fichiersPoses(application).map((p) => {
      const texte = lireTexte(join(this.dossier, p.fichier)) ?? '';
      return { ...this.document(p.fichier, texte), places: p.places, genre: p.genre };
    });
    return { fichiers, modeles };
  }

  /** Un modèle du dossier converti (.hmod), ou sa boîte ; gardé tant que le fichier ne change pas. */
  private servirModele(res: ServerResponse, demande: string, boite: boolean): void {
    const { relatif, complet } = cheminSur(this.dossier, demande);
    if (!EXTENSION_MODELE.test(relatif)) throw new RefusEditeur(400, `« ${relatif} » n’est pas un modèle .glb ou .gltf.`);
    let signature: string;
    try {
      const e = statSync(complet);
      signature = `${e.mtimeMs}:${e.size}`;
    } catch {
      throw new RefusEditeur(404, `le modèle « ${relatif} » est introuvable.`);
    }
    let lu = this.modeles.get(relatif);
    if (!lu || lu.signature !== signature) {
      const converti = convertirModele(relatif, (c) => {
        const { complet: fichier } = cheminSur(this.dossier, c);
        try {
          const octets = readFileSync(fichier);
          return new Uint8Array(octets.buffer, octets.byteOffset, octets.length);
        } catch {
          return undefined;
        }
      });
      lu = { signature, octets: converti.octets, boite: converti.boite };
      this.modeles.set(relatif, lu);
    }
    if (boite) return json(res, 200, lu.boite);
    repondre(res, 200, 'application/octet-stream', lu.octets);
  }
}

/** Crée les décors que le jeu pose et qui n'existent pas encore : l'éditeur les ouvre tout de suite. */
function creerDecorsManquants(fichier: string, dire: (m: string) => void): void {
  const principal = resolve(fichier);
  const dossier = dirname(principal);
  const lecteur = creerLecteurProjet(dossier);
  const resultat = compilerProjet(principal, lecteur.lire, undefined, { lireMorceau: lecteur.lireMorceau });
  if (!resultat.application) return;
  for (const pose of fichiersPoses(resultat.application)) {
    if (pose.genre !== 'decor') continue;
    let complet: string;
    try {
      ({ complet } = cheminSur(dossier, pose.fichier));
    } catch {
      continue;
    }
    if (!EXTENSION_HSCENE.test(complet) || existsSync(complet)) continue;
    writeFileSync(complet, DECOR_NEUF, { encoding: 'utf8', flag: 'wx' });
    dire(`Le décor « ${pose.fichier} » n’existait pas : l’éditeur l’a créé, avec un sol de 40 × 40 m et un repère « depart ».`);
  }
}

/** Démarre l'éditeur sur ce jeu ; undefined (avec le message dit) s'il ne peut pas démarrer. */
export async function demarrerEditeur(fichier: string, options: OptionsEditer): Promise<EditeurLance | undefined> {
  const dossier = dirname(resolve(fichier));
  const jeton = randomBytes(24).toString('hex');
  creerDecorsManquants(fichier, options.dire);
  let lance: MachineLancee | undefined;
  const editeur = new ServeurEditeur(dossier, jeton, () => lance?.machine.programme?.application, () => lance?.machine.erreurs ?? '');
  lance = await demarrer(fichier, { port: options.port, ouvrir: false, dire: options.dire, intercepter: (requete, reponse) => editeur.traiter(requete, reponse) });
  if (!lance) return undefined;
  const adresse = `${lance.adresse}/__editeur`;
  options.dire(`\nL’éditeur de scène est ouvert sur ${adresse}`);
  options.dire('Poser, déplacer, tourner, mettre à l’échelle, supprimer ; Ctrl+S enregistre le .hscene, et le jeu se recharge.');
  if (options.ouvrir) ouvrirLeNavigateur(adresse);
  return { adresse, jeton, machine: lance, arreter: () => lance!.arreter() };
}

/** `humalis editer` : rend le code de sortie quand on l'arrête (Ctrl+C). */
export async function editer(fichier: string, options: OptionsEditer): Promise<number> {
  const lance = await demarrerEditeur(fichier, options);
  if (!lance) return 1;
  return await new Promise<number>((fin) => {
    const arreter = () => void lance.arreter().then(() => fin(0));
    process.once('SIGINT', arreter);
    process.once('SIGTERM', arreter);
  });
}
