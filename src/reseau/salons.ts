/**
 * Produit par Humalis : les salons du multijoueur (« salon "circuit" jusqu'a 8 joueurs a 20 envois par seconde »).
 *
 * Ce fichier sert deux fois, comme websocket.ts : la machine de « humalis lancer » l'importe, et le serveur produit
 * (--cible serveur) le reçoit tel quel dans src/humalis/salons.ts. Il ne dépend que de Node.
 *
 * Il ne décide d'aucune sécurité lui-même : qui peut ouvrir la connexion (session, rôle, origine, limites) est vérifié
 * avant lui ; les jetons de reprise sont signés et vérifiés par `crochets.signer` / `crochets.verifier`, et les messages
 * sont comptés par `crochets.compter` (sur le serveur produit : les outils de @astratra/security).
 *
 * Le protocole (messages texte JSON) :
 *   client → serveur : entrer (mode ouvert, creer ou code ; reprise), etat, ev (numéroté par le client), pong, quitter
 *   serveur → client : entre, etats (à la cadence ; « a » : dernier événement du client reçu), ev (numéroté par le
 *                      salon), ping, refus (puis fermeture)
 *
 * Ce qu'il contrôle : un premier message dans les 5 secondes ; chaque message est une fiche JSON de taille bornée
 * (état 4 Kio, événement 16 Kio), sans nombre impossible ni profondeur au-delà de 6 ; un nom d'événement de la liste
 * fermée du fichier ; les états au-delà de 2 × la cadence par seconde sont écartés, au-delà de 6 × la cadence la
 * connexion est fermée ; plus de 30 événements par seconde aussi. L'identité est celle de la connexion : un « id »
 * ou un « de » envoyé par un client n'est jamais lu.
 */
// Le hasard et les tailles par les outils communs à Node et aux navigateurs (Web Crypto, TextEncoder) : l'aperçu du
// compilateur dans le navigateur charge aussi ce fichier.
const randomUUID = (): string => globalThis.crypto.randomUUID();
const octets = new TextEncoder();
const tailleDe = (texte: string): number => (texte.length * 3 <= 2048 ? texte.length * 3 : octets.encode(texte).length);

/** Un salon tel que le fichier le déclare. */
export interface ReglesSalon {
  nom: string;
  max: number;
  /** Les envois par seconde. */
  cadence: number;
  /** Les événements qu'une page peut envoyer : tout autre nom ferme la connexion. */
  evenementsClients: readonly string[];
  /** Ceux qui ne vont qu'au serveur (« quand un evenement … arrive dans … »). */
  evenementsServeur: readonly string[];
  /** Le salon a un « a chaque pas de … ». */
  avecPas: boolean;
}

/** Ce qu'un jeton de reprise porte : le salon, son exemplaire, le joueur, son compte. */
export interface ChargeJeton {
  s: string;
  i: string;
  j: string;
  c: string | null;
}

export type QuandSalon = 'rejoint' | 'quitte' | 'evenement' | 'pas';

/** Ce qu'un bloc du serveur voit ; `envoyer` part après la réussite du bloc, à tous les joueurs du salon. */
export interface ContexteBlocSalon {
  joueur?: { id: string; nom: string; compte: string | null };
  evenement?: Record<string, unknown>;
  ecart?: number;
  joueurs: Record<string, unknown>[];
  envoyer(nom: string, valeur?: unknown): void;
}

export interface RelaisSalons {
  publier(message: string): void | Promise<void>;
  abonner(faire: (message: string) => void): void;
  garderCode?(code: string, info: { id: string; nom: string; prive: boolean }): void | Promise<void>;
  lireCode?(code: string): Promise<{ id: string; nom: string; prive: boolean } | null> | { id: string; nom: string; prive: boolean } | null;
}

export interface CrochetsSalons {
  /** Joue un bloc du salon ; une erreur (« refuser ») annule l'entrée ou l'événement, et rien n'est envoyé. */
  jouer(salon: string, quand: QuandSalon, contexte: ContexteBlocSalon, evenement?: string): Promise<void>;
  signer(charge: ChargeJeton): string | Promise<string>;
  /** La charge d'un jeton valide (signature, audience, date), ou null. */
  verifier(jeton: string): ChargeJeton | null | Promise<ChargeJeton | null>;
  /** Le nombre de passages de cette clé dans la seconde en cours (celui-ci compris). */
  compter(cle: string): Promise<number>;
  journal?(message: string): void;
  /** Le nombre de salons ouverts en même temps, tous noms confondus (1 000 par défaut). */
  salonsMax?: number;
  /** Relais optionnel entre exemplaires du serveur (Redis). */
  relais?: RelaisSalons;
}

/** Une connexion WebSocket acceptée (voir websocket.ts). */
export interface ConnexionSalon {
  readonly id: string;
  envoyer(texte: string): void;
  fermer(code?: number, raison?: string): void;
}

export interface EcouteSalon {
  message(texte: string): void;
  fin(): void;
}

export const TAILLE_ETAT = 4 * 1024;
export const TAILLE_EVENEMENT = 16 * 1024;
export const EVENEMENTS_PAR_SECONDE = 30;
export const DELAI_ENTREE = 5000;
export const GRACE = 15_000;
const PROFONDEUR = 6;
const PING = 2000;
const ANNEAU = 256;
const ANNEAU_OCTETS = 256 * 1024;
const EN_ATTENTE = 200;
const LETTRES = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
/** Les champs que le serveur donne lui-même : jamais pris dans l'état d'un client. */
const RESERVES = new Set(['id', 'compte', 'latence', 'connecte', '__proto__', 'constructor', 'prototype']);

const REFUS = {
  plein: { fermeture: 4001, raison: 'le salon est plein' },
  serveur: { fermeture: 4002, raison: 'trop de salons sont ouverts sur ce serveur : réessayez plus tard' },
  refuse: { fermeture: 4003, raison: 'entrée refusée' },
  code: { fermeture: 4004, raison: "aucun salon n'a ce code" },
  jeton: { fermeture: 4005, raison: "ce salon n'existe plus : rejoignez-en un autre" },
} as const;

interface Joueur {
  id: string;
  numero: number;
  nom: string;
  compte: string | null;
  connexion?: ConnexionSalon;
  /** La connexion qui tient le joueur (une reprise la remplace). */
  session?: { oublier(): void };
  etat: Record<string, unknown>;
  latence: number;
  /** Le dernier numéro d'événement reçu de ce client. */
  recu: number;
  /** Le numéro d'événement du salon à l'arrivée de ce joueur : rien d'antérieur ne lui est rejoué. */
  depuis: number;
  ping?: number;
  grace?: ReturnType<typeof setTimeout>;
  enEntree?: true;
  parti?: true;
  distant?: true;
  connecteDistant?: boolean;
}

interface EvenementGarde {
  s: number;
  de: string;
  texte: string;
}

interface Salon {
  id: string;
  code: string;
  prive: boolean;
  regles: ReglesSalon;
  joueurs: Map<string, Joueur>;
  /** Le dernier numéro d'événement donné par ce salon. */
  s: number;
  anneau: EvenementGarde[];
  octets: number;
  change: boolean;
  dernierEnvoi: number;
  pasEnCours: boolean;
  horloge?: ReturnType<typeof setInterval>;
  battement?: ReturnType<typeof setInterval>;
}

class Fermee extends Error {
  constructor(readonly code: number, raison: string) {
    super(raison);
  }
}

const CLES_PROTOTYPE = new Set(['__proto__', 'constructor', 'prototype']);

/** Vrai si la valeur est une fiche JSON acceptable : profondeur bornée, nombres finis. */
function valeurSaine(valeur: unknown, profondeur = 0): boolean {
  if (profondeur > PROFONDEUR) return false;
  if (valeur === null || typeof valeur === 'string' || typeof valeur === 'boolean') return true;
  if (typeof valeur === 'number') return Number.isFinite(valeur);
  if (Array.isArray(valeur)) return valeur.every((v) => valeurSaine(v, profondeur + 1));
  if (typeof valeur === 'object') return Object.values(valeur as object).every((v) => valeurSaine(v, profondeur + 1));
  return false;
}

function nettoyerValeur(valeur: unknown, supprimerReserves = false): unknown {
  if (Array.isArray(valeur)) return valeur.map((v) => nettoyerValeur(v));
  if (estFiche(valeur)) {
    const propre: Record<string, unknown> = {};
    for (const [cle, v] of Object.entries(valeur)) {
      if (CLES_PROTOTYPE.has(cle) || (supprimerReserves && RESERVES.has(cle))) continue;
      Object.defineProperty(propre, cle, { value: nettoyerValeur(v), enumerable: true, writable: true, configurable: true });
    }
    return propre;
  }
  return valeur;
}

const estFiche = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export interface GestionSalons {
  /** Une connexion ouverte à /humalis/salons/<nom> ; `compte` : le compte de la session (rien sans compte). */
  accueillir(nom: string, connexion: ConnexionSalon, compte: string | null): EcouteSalon;
  nombreDeSalons(): number;
  /** Arrête les horloges et ferme les connexions (le serveur s'arrête). */
  fermer(): void;
}

export function creerSalons(regles: readonly ReglesSalon[], crochets: CrochetsSalons): GestionSalons {
  const parNom = new Map(regles.map((r) => [r.nom, r]));
  const salons = new Map<string, Salon>();
  const parCode = new Map<string, Salon>();
  const salonsMax = crochets.salonsMax ?? 1000;
  const journal = (m: string) => crochets.journal?.(m);
  const relais = crochets.relais;
  const exemplaire = randomUUID();
  const relayer = (message: Record<string, unknown>) => {
    if (!relais) return;
    try { void Promise.resolve(relais.publier(JSON.stringify({ ...message, ex: exemplaire }))).catch(() => undefined); } catch { /* sans importance */ }
  };

  const nouveauCode = (): string => {
    for (;;) {
      // 32 lettres : un octet tiré au hasard, pris modulo 32, est uniforme (256 = 8 × 32).
      const tirage = globalThis.crypto.getRandomValues(new Uint8Array(6));
      let code = '';
      for (const o of tirage) code += LETTRES[o % LETTRES.length];
      if (!parCode.has(code)) return code;
    }
  };

  const ouvrir = (r: ReglesSalon, prive: boolean, idForce?: string, codeForce?: string): Salon => {
    const id = idForce ?? (!prive && relais ? `public:${r.nom}` : randomUUID());
    const salon: Salon = { id, code: codeForce ?? nouveauCode(), prive, regles: r, joueurs: new Map(), s: 0, anneau: [], octets: 0, change: false, dernierEnvoi: 0, pasEnCours: false };
    salons.set(salon.id, salon);
    parCode.set(salon.code, salon);
    if (prive && !codeForce && relais?.garderCode) {
      try { void Promise.resolve(relais.garderCode(salon.code, { id: salon.id, nom: r.nom, prive: true })).catch(() => undefined); } catch { /* sans importance */ }
    }
    salon.horloge = setInterval(() => tic(salon), Math.round(1000 / r.cadence));
    salon.battement = setInterval(() => battre(salon), PING);
    salon.horloge.unref?.();
    salon.battement.unref?.();
    return salon;
  };

  const fermerSalon = (salon: Salon) => {
    clearInterval(salon.horloge);
    clearInterval(salon.battement);
    for (const j of salon.joueurs.values()) clearTimeout(j.grace);
    salons.delete(salon.id);
    parCode.delete(salon.code);
  };

  const fichesDesJoueurs = (salon: Salon, candidatId?: string): Record<string, unknown>[] =>
    [...salon.joueurs.values()]
      .filter((j) => !j.enEntree || j.id === candidatId)
      .map((j) => ({ ...j.etat, id: j.id, nom: j.nom, compte: j.compte, latence: j.latence, connecte: j.id === candidatId ? true : j.distant ? Boolean(j.connecteDistant) : j.connexion !== undefined }));

  const envoyerA = (j: Joueur, message: unknown) => j.connexion?.envoyer(typeof message === 'string' ? message : JSON.stringify(message));

  /** Un événement numéroté par le salon, gardé dans l'anneau, envoyé à chacun sauf `sauf`. */
  const diffuser = (salon: Salon, nom: string, valeur: unknown, de: string, sauf?: string, localSeulement = false) => {
    const s = ++salon.s;
    const texte = JSON.stringify({ t: 'ev', s, n: nom, d: estFiche(valeur) ? valeur : valeur === undefined || valeur === null ? {} : { valeur }, de });
    salon.anneau.push({ s, de: sauf ?? '', texte });
    salon.octets += texte.length;
    while (salon.anneau.length > ANNEAU || salon.octets > ANNEAU_OCTETS) salon.octets -= salon.anneau.shift()!.texte.length;
    for (const j of salon.joueurs.values()) if (!j.distant && !j.enEntree && j.id !== sauf) envoyerA(j, texte);
    if (!localSeulement) relayer({ t: 'ev', salonId: salon.id, n: nom, d: valeur, de, sauf });
  };

  /** Joue un bloc ; ce qu'il envoie est gardé, puis diffusé s'il réussit. Rend l'erreur d'un « refuser ». */
  const jouer = async (salon: Salon, quand: QuandSalon, contexte: Omit<ContexteBlocSalon, 'envoyer' | 'joueurs'>, evenement?: string, avant?: () => void): Promise<Error | undefined> => {
    const envois: { nom: string; valeur: unknown }[] = [];
    const candidatId = quand === 'rejoint' ? contexte.joueur?.id : undefined;
    try {
      await crochets.jouer(salon.regles.nom, quand, { ...contexte, joueurs: fichesDesJoueurs(salon, candidatId), envoyer: (nom, valeur) => { envois.push({ nom, valeur }); } }, evenement);
    } catch (erreur) {
      return erreur instanceof Error ? erreur : new Error(String(erreur));
    }
    avant?.();
    for (const e of envois) diffuser(salon, e.nom, e.valeur, 'serveur');
    return undefined;
  };

  const tic = (salon: Salon) => {
    const maintenant = Date.now();
    const admis = [...salon.joueurs.values()].filter((j) => !j.enEntree);
    if (salon.change || maintenant - salon.dernierEnvoi >= 1000) {
      salon.change = false;
      salon.dernierEnvoi = maintenant;
      const fiches = admis.map((j) => ({ id: j.id, nom: j.nom, latence: j.latence, connecte: j.distant ? Boolean(j.connecteDistant) : j.connexion !== undefined, d: j.etat }));
      for (const j of admis) {
        if (!j.connexion) continue;
        envoyerA(j, { t: 'etats', h: maintenant, a: j.recu, j: fiches.filter((f) => f.id !== j.id) });
      }
    }
    if (salon.regles.avecPas && !salon.pasEnCours && admis.length > 0) {
      salon.pasEnCours = true;
      void jouer(salon, 'pas', { ecart: 1 / salon.regles.cadence })
        .then((erreur) => { if (erreur) journal(`Le pas du salon « ${salon.regles.nom} » : ${erreur.message}`); })
        .finally(() => { salon.pasEnCours = false; });
    }
  };

  const battre = (salon: Salon) => {
    const h = Date.now();
    for (const j of salon.joueurs.values()) {
      if (!j.connexion) continue;
      j.ping = h;
      envoyerA(j, { t: 'ping', h });
    }
  };

  /** Le joueur part pour de bon : retiré, « quand un joueur quitte » joué, le salon vide fermé. */
  const retirer = async (salon: Salon, j: Joueur) => {
    if (j.parti) return;
    j.parti = true;
    clearTimeout(j.grace);
    salon.joueurs.delete(j.id);
    salon.change = true;
    if (!j.distant) relayer({ t: 'quitte', salonId: salon.id, jId: j.id });
    const erreur = await jouer(salon, 'quitte', { joueur: { id: j.id, nom: j.nom, compte: j.compte } });
    if (erreur) journal(`Le départ d'un joueur du salon « ${salon.regles.nom} » : ${erreur.message}`);
    if (salon.joueurs.size === 0 && salons.has(salon.id)) fermerSalon(salon);
  };

  class Session {
    private joueur?: Joueur;
    private salon?: Salon;
    private suite: Promise<void> = Promise.resolve();
    private attente = 0;
    /** Plus aucun message n'est lu (fermée par le serveur, ou après les derniers messages reçus). */
    private finie = false;
    /** La connexion est finie ; ses derniers messages reçus passent encore. */
    private terminee = false;
    private readonly delai: ReturnType<typeof setTimeout>;

    constructor(private readonly regles: ReglesSalon, private readonly connexion: ConnexionSalon, private readonly compte: string | null) {
      this.delai = setTimeout(() => this.couper(1008, 'entrée attendue'), DELAI_ENTREE);
      this.delai.unref?.();
    }

    message(texte: string) {
      if (this.finie || this.terminee) return;
      if (++this.attente > EN_ATTENTE) return this.couper(1008, 'trop de messages');
      this.suite = this.suite.then(() => this.traiter(texte)).catch((erreur: unknown) => {
        if (erreur instanceof Fermee) this.couper(erreur.code, erreur.message);
        else {
          journal(`Le salon « ${this.regles.nom} » : ${erreur instanceof Error ? erreur.message : String(erreur)}`);
          this.couper(1011, 'erreur du serveur');
        }
      }).finally(() => { this.attente--; });
    }

    /**
     * La connexion est finie (fermée, coupée) : les messages déjà reçus passent d'abord (« quitter » suivi aussitôt de
     * la fermeture est un départ), puis un joueur encore dedans garde sa place le temps de la grâce.
     */
    fin() {
      if (this.terminee) return;
      this.terminee = true;
      clearTimeout(this.delai);
      this.suite = this.suite.then(() => this.apresLaFin(), () => this.apresLaFin());
    }

    private apresLaFin() {
      this.finie = true;
      const j = this.joueur;
      const salon = this.salon;
      if (!j || !salon || j.parti || j.session !== this) return;
      if (j.enEntree) {
        j.parti = true;
        salon.joueurs.delete(j.id);
        if (salon.joueurs.size === 0 && salons.has(salon.id)) fermerSalon(salon);
        return;
      }
      j.connexion = undefined;
      j.session = undefined;
      salon.change = true;
      relayer({ t: 'deco', salonId: salon.id, jId: j.id });
      j.grace = setTimeout(() => { void retirer(salon, j); }, GRACE);
      j.grace.unref?.();
    }

    private couper(code: number, raison: string) {
      if (this.finie) return;
      this.finie = true;
      this.connexion.fermer(code, raison);
      this.fin();
    }

    private refuser(genre: keyof typeof REFUS, raison?: string): never {
      const r = REFUS[genre];
      this.connexion.envoyer(JSON.stringify({ t: 'refus', code: genre, raison: raison ?? r.raison }));
      throw new Fermee(r.fermeture, raison ?? r.raison);
    }

    private async traiter(texte: string) {
      if (this.finie) return;
      const taille = tailleDe(texte);
      let m: unknown;
      try {
        m = JSON.parse(texte);
      } catch {
        throw new Fermee(1008, 'message illisible');
      }
      if (!estFiche(m) || typeof m.t !== 'string') throw new Fermee(1008, 'message illisible');
      if (!this.joueur) {
        if (m.t !== 'entrer') throw new Fermee(1008, 'entrée attendue');
        if (taille > 2048) throw new Fermee(1009, 'message trop grand');
        return this.entrer(m);
      }
      const j = this.joueur;
      const salon = this.salon!;
      if (j.parti || j.enEntree || j.session !== this) return;
      switch (m.t) {
        case 'etat': {
          if (taille > TAILLE_ETAT + 32) throw new Fermee(1009, 'état trop grand');
          const n = await crochets.compter(`${j.id}:etat`);
          if (n > 6 * this.regles.cadence) throw new Fermee(1008, "trop d'états par seconde");
          if (n > 2 * this.regles.cadence) return;
          if (!estFiche(m.d) || !valeurSaine(m.d)) throw new Fermee(1008, 'un état est une fiche');
          const etat = nettoyerValeur(m.d, true) as Record<string, unknown>;
          j.etat = etat;
          j.nom = typeof etat.nom === 'string' && etat.nom.trim() !== '' && etat.nom.length <= 40 ? etat.nom : `Joueur ${j.numero}`;
          salon.change = true;
          relayer({ t: 'etat', salonId: salon.id, jId: j.id, nom: j.nom, etat: j.etat, latence: j.latence });
          return;
        }
        case 'ev': {
          if (taille > TAILLE_EVENEMENT + 64) throw new Fermee(1009, 'événement trop grand');
          if (await crochets.compter(`${j.id}:ev`) > EVENEMENTS_PAR_SECONDE) throw new Fermee(1008, "trop d'événements par seconde");
          const nom = m.n;
          if (typeof nom !== 'string' || !this.regles.evenementsClients.includes(nom)) throw new Fermee(1008, 'événement inconnu');
          const s = m.s;
          if (typeof s !== 'number' || !Number.isSafeInteger(s) || s < 1) throw new Fermee(1008, 'événement sans numéro');
          if (m.d !== undefined && (!estFiche(m.d) || !valeurSaine(m.d))) throw new Fermee(1008, 'un événement porte une fiche');
          // Un numéro déjà reçu (renvoyé après une reprise) : écarté.
          if (s <= j.recu) return;
          j.recu = s;
          const donnees = (m.d !== undefined ? nettoyerValeur(m.d) : {}) as Record<string, unknown>;
          if (this.regles.evenementsServeur.includes(nom)) {
            const erreur = await jouer(salon, 'evenement', { joueur: { id: j.id, nom: j.nom, compte: j.compte }, evenement: donnees }, nom);
            if (erreur) journal(`L'événement « ${nom} » du salon « ${this.regles.nom} » est refusé : ${erreur.message}`);
          } else diffuser(salon, nom, donnees, j.id, j.id);
          return;
        }
        case 'pong':
          if (taille > 256) throw new Fermee(1009, 'message trop grand');
          if (typeof m.h === 'number' && m.h === j.ping) {
            const mesure = Date.now() - m.h;
            j.latence = Math.round(j.latence === 0 ? mesure : j.latence * 0.7 + mesure * 0.3);
            j.ping = undefined;
            salon.change = true;
          }
          return;
        case 'quitter':
          await retirer(salon, j);
          this.couper(1000, 'parti');
          return;
        default:
          throw new Fermee(1008, 'message inconnu');
      }
    }

    private async entrer(m: Record<string, unknown>) {
      clearTimeout(this.delai);
      const reprise = m.reprise;
      if (reprise !== undefined) return this.reprendre(reprise);
      let salon: Salon | undefined;
      if (m.mode === 'code') {
        const code = typeof m.code === 'string' ? m.code.trim().toUpperCase() : '';
        salon = parCode.get(code);
        if (!salon && relais?.lireCode) {
          const info = await Promise.resolve(relais.lireCode(code)).catch(() => null);
          if (info && info.nom === this.regles.nom) salon = ouvrir(this.regles, info.prive, info.id, code);
        }
        if (!salon || salon.regles.nom !== this.regles.nom) this.refuser('code');
        if (salon.joueurs.size >= salon.regles.max) this.refuser('plein');
      } else if (m.mode === 'ouvert') {
        salon = [...salons.values()].find((x) => !x.prive && x.regles.nom === this.regles.nom && x.joueurs.size < x.regles.max);
      } else if (m.mode !== 'creer') throw new Fermee(1008, 'entrée illisible');
      if (!salon) {
        if (salons.size >= salonsMax) this.refuser('serveur');
        salon = ouvrir(this.regles, m.mode === 'creer');
      }
      const occupes = new Set([...salon.joueurs.values()].map((x) => x.numero));
      let numero = 1;
      while (occupes.has(numero)) numero++;
      const depuis = salon.s;
      const j: Joueur = { id: randomUUID(), numero, nom: `Joueur ${numero}`, compte: this.compte, connexion: undefined, session: this, etat: {}, latence: 0, recu: 0, depuis: salon.s, enEntree: true };
      // La place est réservée tout de suite (deux entrées en même temps ne dépassent pas le maximum), mais rien ne part
      // vers ce joueur ni à son sujet tant que « quand un joueur rejoint » ne l'a pas admis.
      salon.joueurs.set(j.id, j);
      this.joueur = j;
      this.salon = salon;
      const jeton = await crochets.signer({ s: this.regles.nom, i: salon.id, j: j.id, c: this.compte });
      const erreur = await jouer(salon, 'rejoint', { joueur: { id: j.id, nom: j.nom, compte: j.compte } }, undefined, () => {
        delete j.enEntree;
        j.depuis = salon.s;
        if (!this.finie && !this.terminee) j.connexion = this.connexion;
        envoyerA(j, { t: 'entre', id: j.id, nom: j.nom, code: salon.code, jeton, cadence: this.regles.cadence, s: j.depuis });
      });
      if (erreur) {
        salon.joueurs.delete(j.id);
        this.joueur = undefined;
        if (salon.joueurs.size === 0) fermerSalon(salon);
        this.refuser('refuse', erreur.message || REFUS.refuse.raison);
      }
      salon.change = true;
      relayer({
        t: 'rejoint',
        salonId: salon.id,
        nom: this.regles.nom,
        prive: salon.prive,
        code: salon.code,
        j: { id: j.id, numero: j.numero, nom: j.nom, compte: j.compte, etat: j.etat, latence: j.latence },
      });
      relayer({ t: 'demandeSync', salonId: salon.id });
    }

    private async reprendre(reprise: unknown) {
      const lue = estFiche(reprise) && typeof reprise.jeton === 'string' && reprise.jeton.length < 2048 ? await crochets.verifier(reprise.jeton) : null;
      const salon = lue ? salons.get(lue.i) : undefined;
      const j = lue ? salon?.joueurs.get(lue.j) : undefined;
      if (!lue || !salon || !j || lue.s !== this.regles.nom || salon.regles.nom !== this.regles.nom || (lue.c ?? null) !== this.compte || j.compte !== this.compte) this.refuser('jeton');
      if (await crochets.compter(`${j.id}:reprise`) > 5) throw new Fermee(1008, 'trop de reprises par seconde');
      clearTimeout(j.grace);
      j.grace = undefined;
      // Une ancienne connexion encore ouverte : remplacée.
      if (j.connexion && j.session && j.session !== this) {
        const ancienne = j.connexion;
        j.session.oublier();
        ancienne.fermer(4000, 'remplacée par une reprise');
      }
      j.connexion = this.connexion;
      j.session = this;
      this.joueur = j;
      this.salon = salon;
      const recu = estFiche(reprise) && typeof reprise.recu === 'number' && Number.isFinite(reprise.recu) ? Math.max(j.depuis, reprise.recu) : j.depuis;
      envoyerA(j, { t: 'entre', id: j.id, nom: j.nom, code: salon.code, jeton: reprise && estFiche(reprise) ? reprise.jeton : '', cadence: this.regles.cadence, s: salon.s, a: j.recu });
      for (const e of salon.anneau) if (e.s > recu && e.de !== j.id) envoyerA(j, e.texte);
      salon.change = true;
      relayer({
        t: 'rejoint',
        salonId: salon.id,
        nom: this.regles.nom,
        prive: salon.prive,
        code: salon.code,
        j: { id: j.id, numero: j.numero, nom: j.nom, compte: j.compte, etat: j.etat, latence: j.latence },
      });
      relayer({ t: 'demandeSync', salonId: salon.id });
    }

    /** Remplacée par une reprise : sa fin ne touche plus au joueur. */
    oublier() {
      this.joueur = undefined;
      this.finie = true;
      clearTimeout(this.delai);
    }
  }

  if (relais) {
    relais.abonner((brut) => {
      let m: Record<string, unknown>;
      try { m = JSON.parse(brut) as Record<string, unknown>; } catch { return; }
      if (!m || m.ex === exemplaire || typeof m.salonId !== 'string') return;
      const salonId = m.salonId;
      if (m.t === 'demandeSync') {
        const salon = salons.get(salonId);
        if (!salon) return;
        for (const j of salon.joueurs.values()) {
          if (j.distant) continue;
          relayer({
            t: 'rejoint',
            salonId: salon.id,
            nom: salon.regles.nom,
            prive: salon.prive,
            code: salon.code,
            j: { id: j.id, numero: j.numero, nom: j.nom, compte: j.compte, etat: j.etat, latence: j.latence, connecte: j.connexion !== undefined },
          });
        }
        return;
      }
      if (m.t === 'rejoint' && estFiche(m.j) && typeof m.nom === 'string') {
        const r = parNom.get(m.nom);
        if (!r) return;
        const salon = salons.get(salonId) ?? ouvrir(r, Boolean(m.prive), salonId, typeof m.code === 'string' ? m.code : undefined);
        const jd = m.j;
        if (typeof jd.id !== 'string') return;
        const existant = salon.joueurs.get(jd.id);
        if (existant && !existant.distant) return;
        salon.joueurs.set(jd.id, {
          id: jd.id,
          numero: typeof jd.numero === 'number' ? jd.numero : 1,
          nom: typeof jd.nom === 'string' ? jd.nom : 'Joueur',
          compte: typeof jd.compte === 'string' ? jd.compte : null,
          etat: estFiche(jd.etat) ? jd.etat : {},
          latence: typeof jd.latence === 'number' ? jd.latence : 0,
          recu: 0,
          depuis: salon.s,
          distant: true,
          connecteDistant: jd.connecte !== false,
        });
        salon.change = true;
        return;
      }
      const salon = salons.get(salonId);
      if (!salon) return;
      if (m.t === 'etat' && typeof m.jId === 'string') {
        const j = salon.joueurs.get(m.jId);
        if (!j || !j.distant) return;
        if (estFiche(m.etat)) j.etat = m.etat;
        if (typeof m.nom === 'string') j.nom = m.nom;
        if (typeof m.latence === 'number') j.latence = m.latence;
        salon.change = true;
      } else if (m.t === 'ev' && typeof m.n === 'string' && typeof m.de === 'string') {
        diffuser(salon, m.n, m.d, m.de, typeof m.sauf === 'string' ? m.sauf : undefined, true);
      } else if (m.t === 'deco' && typeof m.jId === 'string') {
        const j = salon.joueurs.get(m.jId);
        if (j && j.distant) { j.connecteDistant = false; salon.change = true; }
      } else if (m.t === 'quitte' && typeof m.jId === 'string') {
        const j = salon.joueurs.get(m.jId);
        if (j && j.distant) {
          salon.joueurs.delete(j.id);
          salon.change = true;
          if (salon.joueurs.size === 0) fermerSalon(salon);
        }
      }
    });
  }

  return {
    accueillir(nom, connexion, compte) {
      const r = parNom.get(nom);
      if (!r) {
        connexion.fermer(1008, 'salon inconnu');
        if (relais) {
    relais.abonner((brut) => {
      let m: Record<string, unknown>;
      try { m = JSON.parse(brut) as Record<string, unknown>; } catch { return; }
      if (!m || m.ex === exemplaire || typeof m.salonId !== 'string') return;
      const salonId = m.salonId;
      if (m.t === 'demandeSync') {
        const salon = salons.get(salonId);
        if (!salon) return;
        for (const j of salon.joueurs.values()) {
          if (j.distant) continue;
          relayer({
            t: 'rejoint',
            salonId: salon.id,
            nom: salon.regles.nom,
            prive: salon.prive,
            code: salon.code,
            j: { id: j.id, numero: j.numero, nom: j.nom, compte: j.compte, etat: j.etat, latence: j.latence, connecte: j.connexion !== undefined },
          });
        }
        return;
      }
      if (m.t === 'rejoint' && estFiche(m.j) && typeof m.nom === 'string') {
        const r = parNom.get(m.nom);
        if (!r) return;
        const salon = salons.get(salonId) ?? ouvrir(r, Boolean(m.prive), salonId, typeof m.code === 'string' ? m.code : undefined);
        const jd = m.j;
        if (typeof jd.id !== 'string') return;
        const existant = salon.joueurs.get(jd.id);
        if (existant && !existant.distant) return;
        salon.joueurs.set(jd.id, {
          id: jd.id,
          numero: typeof jd.numero === 'number' ? jd.numero : 1,
          nom: typeof jd.nom === 'string' ? jd.nom : 'Joueur',
          compte: typeof jd.compte === 'string' ? jd.compte : null,
          etat: estFiche(jd.etat) ? jd.etat : {},
          latence: typeof jd.latence === 'number' ? jd.latence : 0,
          recu: 0,
          depuis: salon.s,
          distant: true,
          connecteDistant: jd.connecte !== false,
        });
        salon.change = true;
        return;
      }
      const salon = salons.get(salonId);
      if (!salon) return;
      if (m.t === 'etat' && typeof m.jId === 'string') {
        const j = salon.joueurs.get(m.jId);
        if (!j || !j.distant) return;
        if (estFiche(m.etat)) j.etat = m.etat;
        if (typeof m.nom === 'string') j.nom = m.nom;
        if (typeof m.latence === 'number') j.latence = m.latence;
        salon.change = true;
      } else if (m.t === 'ev' && typeof m.n === 'string' && typeof m.de === 'string') {
        diffuser(salon, m.n, m.d, m.de, typeof m.sauf === 'string' ? m.sauf : undefined, true);
      } else if (m.t === 'deco' && typeof m.jId === 'string') {
        const j = salon.joueurs.get(m.jId);
        if (j && j.distant) { j.connecteDistant = false; salon.change = true; }
      } else if (m.t === 'quitte' && typeof m.jId === 'string') {
        const j = salon.joueurs.get(m.jId);
        if (j && j.distant) {
          salon.joueurs.delete(j.id);
          salon.change = true;
          if (salon.joueurs.size === 0) fermerSalon(salon);
        }
      }
    });
  }

  return { message: () => undefined, fin: () => undefined };
      }
      const session = new Session(r, connexion, compte);
      if (relais) {
    relais.abonner((brut) => {
      let m: Record<string, unknown>;
      try { m = JSON.parse(brut) as Record<string, unknown>; } catch { return; }
      if (!m || m.ex === exemplaire || typeof m.salonId !== 'string') return;
      const salonId = m.salonId;
      if (m.t === 'demandeSync') {
        const salon = salons.get(salonId);
        if (!salon) return;
        for (const j of salon.joueurs.values()) {
          if (j.distant) continue;
          relayer({
            t: 'rejoint',
            salonId: salon.id,
            nom: salon.regles.nom,
            prive: salon.prive,
            code: salon.code,
            j: { id: j.id, numero: j.numero, nom: j.nom, compte: j.compte, etat: j.etat, latence: j.latence, connecte: j.connexion !== undefined },
          });
        }
        return;
      }
      if (m.t === 'rejoint' && estFiche(m.j) && typeof m.nom === 'string') {
        const r = parNom.get(m.nom);
        if (!r) return;
        const salon = salons.get(salonId) ?? ouvrir(r, Boolean(m.prive), salonId, typeof m.code === 'string' ? m.code : undefined);
        const jd = m.j;
        if (typeof jd.id !== 'string') return;
        const existant = salon.joueurs.get(jd.id);
        if (existant && !existant.distant) return;
        salon.joueurs.set(jd.id, {
          id: jd.id,
          numero: typeof jd.numero === 'number' ? jd.numero : 1,
          nom: typeof jd.nom === 'string' ? jd.nom : 'Joueur',
          compte: typeof jd.compte === 'string' ? jd.compte : null,
          etat: estFiche(jd.etat) ? jd.etat : {},
          latence: typeof jd.latence === 'number' ? jd.latence : 0,
          recu: 0,
          depuis: salon.s,
          distant: true,
          connecteDistant: jd.connecte !== false,
        });
        salon.change = true;
        return;
      }
      const salon = salons.get(salonId);
      if (!salon) return;
      if (m.t === 'etat' && typeof m.jId === 'string') {
        const j = salon.joueurs.get(m.jId);
        if (!j || !j.distant) return;
        if (estFiche(m.etat)) j.etat = m.etat;
        if (typeof m.nom === 'string') j.nom = m.nom;
        if (typeof m.latence === 'number') j.latence = m.latence;
        salon.change = true;
      } else if (m.t === 'ev' && typeof m.n === 'string' && typeof m.de === 'string') {
        diffuser(salon, m.n, m.d, m.de, typeof m.sauf === 'string' ? m.sauf : undefined, true);
      } else if (m.t === 'deco' && typeof m.jId === 'string') {
        const j = salon.joueurs.get(m.jId);
        if (j && j.distant) { j.connecteDistant = false; salon.change = true; }
      } else if (m.t === 'quitte' && typeof m.jId === 'string') {
        const j = salon.joueurs.get(m.jId);
        if (j && j.distant) {
          salon.joueurs.delete(j.id);
          salon.change = true;
          if (salon.joueurs.size === 0) fermerSalon(salon);
        }
      }
    });
  }

  return { message: (texte) => session.message(texte), fin: () => session.fin() };
    },
    nombreDeSalons: () => salons.size,
    fermer() {
      for (const salon of [...salons.values()]) {
        for (const j of salon.joueurs.values()) j.connexion?.fermer(1001, 'le serveur s’arrête');
        fermerSalon(salon);
      }
    },
  };
}
