/**
 * Le serveur en mémoire de la machine : le bloc « serveur » du programme, joué directement depuis
 * sa représentation intermédiaire (données, routes, droits, règles, actions, résumés, comptes,
 * temps réel, tâches), sans base ni pack à installer. Les adresses, les codes de réponse et les
 * messages sont ceux du serveur produit par `humalis compile --cible serveur` : la page ne voit pas la différence.
 * Ce qui ne peut pas tourner pour de vrai est dit par limites.ts, jamais simulé en silence.
 */
import { appliquerGeneraliste, appliquerGeneralisteDuServeur, appliquerListeAvecFonction } from '../../cibles/web/generaliste.js';
import type { ConditionRegleRI, FiltreServeurRI, InstructionServeurRI, OperandeRI, QuiPeut, RegleChampRI, ServeurRI, TestServeurRI, ValeurLieeRI, ValeurServeurRI } from '../../ri/types.js';
import { camel } from '../../cibles/web/noms.js';
import { simplifier } from '../../analyse/elements.js';
import { CSP_DOCUMENTATION, cheminDocumentationApi, genererOpenApi, pageDocumentation } from '../../cibles/serveur/openapi.js';
import { champsFiges, refusModificationVide } from '../../cibles/serveur/regles.js';
import { horsBornes, porteDesLimites } from '../../cibles/serveur/bornes.js';
import { COMPTE_SUPPRIME } from '../../cibles/serveur/suppression.js';
import { slugTempsReel } from '../../parser/temps-reel.js';
import { Refus, Stockage, Transactions, agreger, contient, enTexte, estVide, lireFiltres, resumer, schemaDe, verifierEnvoi, type Enregistrement, type Filtres, type ReglesEnvoi, type Schema } from './base.js';
import { Comptes, DUREES, MOT_DE_PASSE_FAIBLE, ROLE_RETIRE, ROLE_SUPPRIME, enAttente, estFerme, jetonAleatoire, motDePasseDEssai, motDePasseSolide, verifierMotDePasse, hacher, type Compte, type SessionOuverte } from './comptes.js';
import { champFichier, regleFichier } from '../../cibles/serveur/fichiers.js';
import { ecrireTaille } from '../../analyse/fichiers.js';
import { extensionDe, indexer, LIMITE_FICHIERS_MACHINE, lireChamp, lireFormulaire, nomPropre, nouvelleCle, presenter, servir, servirPage, typeDeLExtension, type FichierRange } from './fichiers.js';
import { champApiExterne, listeApiExterne, nommerApiExterne, nomsDeLaRequete, type lireApiExterne } from '../../cibles/serveur/api-externe.js';
import { adresseHumalis, avantHumalis, elementHumalis, nombreHumalis, intervalleHumalis, compteHumalis, coupeHumalis, decalerDateHumalis, egalHumalis, joursEntreHumalis, ordreHumalis, horodatageHumalis, operationTexteHumalis, premierHumalis, premiersHumalis, remplacerHumalis, secoursHumalis, tableHumalis, texteHumalis } from '../../cibles/serveur/valeurs-serveur.js';
import { SecuriteMachine, Refus as RefusSecurite } from './securite.js';
import { creerSalons, type ChargeJeton, type ContexteBlocSalon, type GestionSalons, type QuandSalon } from '../../reseau/salons.js';
import { API_EXTERNE_INDISPONIBLE, APPEL_SERVICE_INDISPONIBLE, IA_INDISPONIBLE, limitesDuServeur, MESSAGE_SERVICE_INDISPONIBLE, SENS_INDISPONIBLE, type Limite } from './limites.js';

export interface Requete {
  methode: string;
  /** Le chemin sans la requête (« /api/produits »). */
  chemin: string;
  requete: URLSearchParams;
  /** Les en-têtes, en minuscules. */
  entetes: Record<string, string>;
  /** Le corps déjà lu comme JSON ; undefined s'il n'y en a pas. */
  corps?: unknown;
  /** Un formulaire multipart (l'envoi d'un fichier) : le corps tel qu'il est arrivé. */
  brut?: Uint8Array;
}

export interface Reponse {
  statut: number;
  entetes: Record<string, string | string[]>;
  json?: unknown;
  texte?: string;
  /** Un fichier servi (GET /api/<route>/:id/<champ>) : ses octets, à la place du JSON. */
  octets?: Uint8Array;
  /** Un flux d'annonces (temps réel) : on s'y abonne, on rend de quoi se désabonner. */
  direct?: (envoyer: (texte: string) => void) => () => void;
}

/** Un envoi que la machine a gardé au lieu de l'envoyer. */
export interface Envoi {
  id: number;
  quand: number;
  genre: 'email' | 'notification' | 'activite';
  a: string;
  sujet?: string;
  texte: string;
  lien?: string;
}

export interface OptionsServeur {
  /** L'adresse où la machine sert l'application (pour les liens des e-mails captés). */
  adresse: string;
  /** L'adresse de chaque page par son nom (cheminsDesPages). */
  chemins?: Map<string, string>;
  maintenant?: () => number;
  /** Ce que la machine dit dans son journal (envois captés, tâche en échec…). */
  journal?: (message: string) => void;
  /** Le registre tenu par le service des comptes du projet. */
  comptesPartages?: Comptes;
  fichiersProjet?: string[];
  textesSources?: readonly string[];
  lireApiExterne?: typeof lireApiExterne;
  lireArchive?: (archive: unknown, ligne: number, membre?: unknown, binaire?: boolean) => unknown;
}

type Route = ServeurRI['routes'][number];
type Donnee = ServeurRI['donnees'][number];
type Action = 'lire' | 'creer' | 'modifier' | 'supprimer';

const slug = (nom: string) => simplifier(nom).replace(/_/g, '-');
const introuvable = (donnee: string) => `aucun « ${donnee} » avec cet identifiant`;
const REFUS_FICHES = "vous n'avez pas accès à ces fiches";
/** « par defaut … » : la valeur de chaque champ que la création peut ne pas envoyer (aujourd'hui : la date du jour). */
const parDefautDe = (donnee: Donnee): Record<string, unknown> | undefined => {
  const defauts = donnee.champs.flatMap((c) => (c.regle?.genre === 'defaut' ? [[camel(c.nom), c.regle.valeur.genre === 'aujourdhui' ? aujourdhui() : c.regle.valeur.genre === 'maintenant' ? new Date().toISOString() : c.regle.valeur.valeur]] : []));
  return defauts.length ? Object.fromEntries(defauts) : undefined;
};
const decide = (regle: RegleChampRI | undefined) => regle?.genre === 'depart' || regle?.genre === 'nombreDe' || regle?.genre === 'somme' || regle?.genre === 'groupe' || regle?.genre === 'auteur';
const aujourdhui = () => new Date().toISOString().slice(0, 10);

interface Travail {
  ecrites: Map<string, Set<string>>;
  apres: (() => void)[];
}
const nouveauTravail = (): Travail => ({ ecrites: new Map(), apres: [] });
function noter(travail: Travail, donnee: string, groupe?: unknown): void {
  const groupes = travail.ecrites.get(donnee) ?? new Set<string>();
  if (typeof groupe === 'string') groupes.add(groupe);
  travail.ecrites.set(donnee, groupes);
}

interface Portee {
  egal: Record<string, string>;
  test?: (fiche: Record<string, unknown>) => boolean;
}
interface RegleAcces {
  roles: string[] | 'connecte' | 'admin' | 'tout_le_monde';
  test?: (fiche: Record<string, unknown>, moi: Compte) => boolean;
}
interface Separation {
  champ: string;
  parCompte: boolean;
}

const concerne = (regle: RegleAcces, moi: Compte) => regle.roles === 'connecte' || regle.roles === 'tout_le_monde' || (Array.isArray(regle.roles) && regle.roles.includes(moi.role));

function porteeDe(moi: Compte | undefined, separation: Separation | null, regles: RegleAcces[] | undefined): Portee | null {
  if (!moi || moi.role === 'admin') return { egal: {} };
  const egal: Record<string, string> = {};
  if (separation) {
    const valeur = separation.parCompte ? moi.id : moi[separation.champ];
    if (typeof valeur !== 'string' || valeur === '') return null;
    egal[separation.champ] = valeur;
  }
  if (!regles) return { egal };
  const permises = regles.filter((regle) => concerne(regle, moi));
  if (permises.length === 0) return null;
  if (permises.some((regle) => !regle.test)) return { egal };
  return { egal, test: (fiche) => permises.some((regle) => regle.test!(fiche, moi)) };
}
const dansPortee = (fiche: Record<string, unknown>, portee: Portee) => Object.entries(portee.egal).every(([champ, valeur]) => fiche[champ] === valeur) && (!portee.test || portee.test(fiche));

const rolesDe = (qui: QuiPeut): RegleAcces['roles'] => (qui.startsWith('role:') ? qui.slice(5).split(',') : (qui as 'connecte' | 'admin' | 'tout_le_monde'));
const operande = (o: OperandeRI, fiche: Record<string, unknown>, moi: Compte): unknown => (o.genre === 'valeur' ? o.valeur : (o.genre === 'fiche' ? fiche : moi)[camel(o.champ)]);
const regleDeCondition = (c: ConditionRegleRI): RegleAcces => ({
  roles: rolesDe(c.qui),
  test: (fiche, moi) => {
    const gauche = operande(c.gauche, fiche, moi);
    const droite = operande(c.droite, fiche, moi);
    return c.dans ? Array.isArray(droite) && droite.includes(gauche) : gauche !== undefined && gauche === droite;
  },
});

export interface Etat {
  donnees: { nom: string; fiches: Enregistrement[] }[];
  /** `inscription` : une inscription libre pas encore confirmée. */
  comptes: { id: string; email: string; role: string; invitation: boolean; inscription: boolean }[];
  boite: Envoi[];
  limites: Limite[];
  taches: string[];
  paiements: { route: string; donnee: string; champ: string }[];
}

export class ServeurMemoire {
  readonly stockages = new Map<string, Stockage>();
  readonly comptes: Comptes;
  readonly boite: Envoi[] = [];
  readonly limites: Limite[];
  /** Les comptes d'essai créés au démarrage, avec leur mot de passe : dits une fois. */
  readonly comptesDEssai: { email: string; role: string; motDePasse: string }[] = [];
  private readonly transactions: Transactions;
  private readonly maintenant: () => number;
  private readonly ecoutes = new Map<string, Set<(texte: string) => void>>();
  private annonces = new Set<string>();
  private minuteur: ReturnType<typeof setTimeout> | undefined;
  private minuteurTaches: ReturnType<typeof setInterval> | undefined;
  private derniereTache = new Map<string, string>();
  private numeroEnvoi = 0;
  /** Les comptes en train d'être supprimés : une seconde demande en même temps est refusée. */
  private readonly enSuppression = new Set<string>();
  /** Le dernier e-mail d'inscription de chaque adresse : un toutes les dix minutes au plus. */
  private readonly derniersLiens = new Map<string, number>();
  /** Les fichiers des données (« fichier : fichier … »), par clé : en mémoire, LIMITE_FICHIERS_MACHINE pour tous. */
  private fichiers = new Map<string, Buffer>();
  /** La double authentification et les clés d'accès, en mémoire (comme le serveur produit). */
  private securite: SecuriteMachine | undefined;

  private readonly documentation?: { schema: ReturnType<typeof genererOpenApi>; page: string };

  constructor(readonly serveur: ServeurRI, private readonly options: OptionsServeur) {
    if (serveur.documentationApi) {
      const nom = options.fichiersProjet?.[0]?.split('/').pop() || 'programme.humalis';
      const schema = genererOpenApi(serveur, { nom, textesSources: options.textesSources });
      this.documentation = { schema, page: pageDocumentation(schema, serveur) };
    }
    this.maintenant = options.maintenant ?? Date.now;
    this.comptes = options.comptesPartages ?? new Comptes(this.maintenant);
    if (serveur.doubleAuthentification || serveur.connexionCleAcces) {
      this.securite = new SecuriteMachine(serveur.nom, () => options.adresse, (compte, motDePasse) => verifierMotDePasse(motDePasse, compte.passwordHash), this.maintenant);
    }
    for (const d of serveur.donnees) this.stockages.set(d.nom, new Stockage());
    this.transactions = new Transactions(() => [...this.stockages.values()]);
    this.limites = limitesDuServeur(serveur, options.fichiersProjet, options.lireApiExterne !== undefined);
  }

  /** Reprend les données d'une version précédente du programme : ce qui garde son nom garde ses fiches. */
  reprendre(ancien: ServeurMemoire): Promise<void> {
    // Les secrets et les clés enregistrés restent, tant que le programme les demande encore.
    if (this.securite && ancien.securite) this.securite = ancien.securite;
    return ancien.transactions.enFile(() => {
      for (const [nom, stock] of ancien.stockages) {
        const ici = this.stockages.get(nom);
        if (!ici) continue;
        const champs = new Set(this.serveur.donnees.find((d) => d.nom === nom)!.champs.map((c) => camel(c.nom)));
        for (const [id, ligne] of stock.lignes) ici.lignes.set(id, Object.fromEntries(Object.entries(ligne).filter(([cle]) => cle === 'id' || champs.has(cle))) as Enregistrement);
      }
      if (!this.options.comptesPartages) this.comptes.reprendre(ancien.comptes);
      this.fichiers = ancien.fichiers;
      this.boite.push(...ancien.boite);
      this.numeroEnvoi = ancien.numeroEnvoi;
      this.comptesDEssai.push(...ancien.comptesDEssai);
      this.derniereTache = ancien.derniereTache;
    });
  }

  /** Les données de départ, puis les comptes d'essai (un admin et un compte par rôle déclaré). */
  async demarrer(avecComptes = !this.options.comptesPartages, champsDeGroupe = this.champsDeGroupe()): Promise<void> {
    for (const depart of this.serveur.departs ?? []) {
      const stock = this.stockages.get(depart.donnee);
      const donnee = this.serveur.donnees.find((d) => d.nom === depart.donnee);
      if (!stock || !donnee || stock.lignes.size > 0) continue;
      const defauts = Object.fromEntries(donnee.champs.flatMap((c) => ((c.regle?.genre === 'depart' || c.regle?.genre === 'defaut') && c.regle.valeur.genre === 'valeur' ? [[camel(c.nom), c.regle.valeur.valeur]] : [])));
      for (const fiche of depart.fiches) stock.creer({ ...defauts, ...Object.fromEntries(Object.entries(fiche).map(([k, v]) => [camel(k), v])) });
    }
    if (avecComptes) {
      // Un compte d'essai par rôle : ceux qui manquent (premier lancement, rôle ajouté au programme) sont créés.
      const motDePasse = this.comptesDEssai[0]?.motDePasse ?? motDePasseDEssai();
      for (const role of ['admin', ...(this.serveur.roles ?? [])]) {
        const email = `${slug(role)}@machine.humalis`;
        if (this.comptes.parEmail(email)) continue;
        // Un compte d'essai appartient aux groupes d'essai déclarés par le projet.
        await this.comptes.creer(email, role, motDePasse, Object.fromEntries(champsDeGroupe.map((champ) => [champ, 'essai'])));
        this.comptesDEssai.push({ email, role, motDePasse });
      }
    }
    this.minuteurTaches ??= this.serveur.taches?.length ? setInterval(() => void this.tourner(), 60_000) : undefined;
    (this.minuteurTaches as { unref?: () => void } | undefined)?.unref?.();
  }
  arreter(): void {
    this.gestionSalons?.fermer();
    this.gestionSalons = undefined;
    if (this.minuteurTaches) clearInterval(this.minuteurTaches);
    this.minuteurTaches = undefined;
    if (this.minuteur) clearTimeout(this.minuteur);
    this.minuteur = undefined;
    this.annonces.clear();
    for (const ecoute of this.ecoutes.values()) ecoute.clear();
  }

  async creerCompteDEssai(email: string, role: string, motDePasse: string, champs: Record<string, unknown> = {}): Promise<Compte> {
    return this.comptes.creer(email, role, motDePasse, champs);
  }

  etat(): Etat {
    return {
      donnees: this.serveur.donnees.map((d) => ({ nom: d.nom, fiches: this.stock(d.nom).lister() })),
      comptes: this.options.comptesPartages ? [] : [...this.comptes.comptes.values()].filter((c) => !estFerme(c)).map((c) => ({ id: c.id, email: c.email, role: c.role, invitation: c.invitation === true, inscription: enAttente(c) })),
      boite: [...this.boite],
      limites: this.limites,
      taches: (this.serveur.taches ?? []).map((t) => t.nom),
      paiements: this.serveur.routes.flatMap((r) => (r.apresPaiement ? (r.payables ?? []).map((champ) => ({ route: r.adresse, donnee: r.donnee, champ })) : [])),
    };
  }

  private stock(donnee: string): Stockage {
    return this.stockages.get(donnee)!;
  }
  /**
   * Ce que le serveur écrit lui-même (« changer », « creer ») garde les limites du champ, comme une écriture venue
   * d'une page : la même règle que le serveur produit (garderLimites, revue de sécurité de la 4.0.0).
   */
  private garderLimites(donnee: string, champ: string, valeur: unknown): void {
    const cible = this.donnee(donnee).champs.find((c) => c.nom === champ);
    if (!cible || !porteDesLimites(cible.type)) return;
    if (typeof valeur === 'number' && !Number.isFinite(valeur)) throw new Refus(`le champ « ${cible.nom} » doit être un nombre`);
    const faute = horsBornes(valeur, cible.bornes);
    if (faute) throw new Refus(`le champ « ${cible.nom} » ${faute}`);
  }

  private donnee(nom: string): Donnee {
    return this.serveur.donnees.find((d) => d.nom === nom)!;
  }
  private schema(donnee: Donnee): Schema {
    return Object.fromEntries(donnee.champs.map((c) => [camel(c.nom), schemaDe(c.type)]));
  }
  private captee(envoi: Omit<Envoi, 'id' | 'quand'>): void {
    this.boite.push({ ...envoi, id: ++this.numeroEnvoi, quand: this.maintenant() });
    this.options.journal?.(`${envoi.genre === 'email' ? 'E-mail capté (pas envoyé)' : 'Notification captée (pas envoyée)'} pour ${envoi.a}${envoi.sujet ? ` : ${envoi.sujet}` : ''}`);
  }

  // ─── Le temps réel ────────────────────────────────────────────────────────

  private annoncer(cle: string): void {
    this.annonces.add(cle);
    this.minuteur ??= setTimeout(() => {
      this.minuteur = undefined;
      const cles = [...this.annonces];
      this.annonces.clear();
      for (const c of cles) for (const envoyer of this.ecoutes.get(c) ?? []) envoyer('data: change\n\n');
    }, 100);
  }
  private terminer(travail: Travail): void {
    for (const [donnee, groupes] of travail.ecrites) {
      this.annoncer(donnee);
      for (const groupe of groupes) this.annoncer(`${donnee}|${groupe}`);
    }
    for (const envoi of travail.apres) envoi();
  }
  private ecouter(cle: string): Reponse['direct'] {
    return (envoyer) => {
      const liste = this.ecoutes.get(cle) ?? new Set();
      this.ecoutes.set(cle, liste);
      liste.add(envoyer);
      envoyer(': ouvert\n\n');
      const battement = setInterval(() => envoyer('event: present\ndata: 1\n\n'), 25_000);
      (battement as { unref?: () => void }).unref?.();
      return () => {
        clearInterval(battement);
        liste.delete(envoyer);
      };
    };
  }

  // ─── Les tâches planifiées ────────────────────────────────────────────────

  private periode(frequence: NonNullable<ServeurRI['taches']>[number]['frequence'], maintenant: Date): string | null {
    const deux = (n: number) => String(n).padStart(2, '0');
    const jour = `${maintenant.getFullYear()}-${deux(maintenant.getMonth() + 1)}-${deux(maintenant.getDate())}`;
    if (frequence.genre === 'heure') return `${jour}T${deux(maintenant.getHours())}`;
    if (frequence.genre === 'semaine' && maintenant.getDay() !== frequence.jour) return null;
    const minutes = maintenant.getHours() * 60 + maintenant.getMinutes();
    const prevu = frequence.heure * 60 + frequence.minute;
    return minutes >= prevu && minutes < prevu + 60 ? jour : null;
  }
  private async tourner(): Promise<void> {
    for (const tache of this.serveur.taches ?? []) {
      const periode = this.periode(tache.frequence, new Date(this.maintenant()));
      if (periode === null || this.derniereTache.get(tache.nom) === periode) continue;
      this.derniereTache.set(tache.nom, periode);
      // Comme le serveur produit : une tâche qui échoue rend sa période et sera retentée au tour suivant.
      const fait = await this.lancerTache(tache.nom);
      if (!fait.ok && this.derniereTache.get(tache.nom) === periode) this.derniereTache.delete(tache.nom);
    }
  }
  /** Lance une tâche tout de suite (le panneau, les tests) : elle fait ce qu'elle ferait à l'heure dite. */
  async lancerTache(nom: string): Promise<{ ok: true } | { ok: false; erreur: string }> {
    const tache = (this.serveur.taches ?? []).find((t) => t.nom === nom);
    if (!tache) return { ok: false, erreur: `la tâche « ${nom} » n'existe pas` };
    const travail = nouveauTravail();
    try {
      // « , une par une » : chaque tour dans sa transaction ; un tour fini reste écrit si un suivant échoue.
      const [seule] = tache.corps;
      if (tache.corps.length === 1 && seule.type === 'pourChaque' && 'donnee' in seule && seule.uneParUne) {
        const fiches = await this.transactions.executer(async () => this.lecture(seule.donnee, seule.filtres, { fiches: new Map(), locaux: new Map(), travail }));
        for (const fiche of fiches) {
          const duTour = nouveauTravail();
          await this.transactions.executer(() => this.jouer(seule.corps, { fiches: new Map([[seule.variable, fiche]]), locaux: new Map(), travail: duTour }));
          this.terminer(duTour);
        }
        return { ok: true };
      }
      await this.transactions.executer(() => this.jouer(tache.corps, { fiches: new Map(), locaux: new Map(), travail }));
      this.terminer(travail);
      return { ok: true };
    } catch (erreur) {
      const message = erreur instanceof Error ? erreur.message : String(erreur);
      this.options.journal?.(`La tâche « ${nom} » a échoué : ${message}`);
      return { ok: false, erreur: message };
    }
  }

  // ─── Les salons du multijoueur : « salon "circuit" jusqu'a 8 joueurs » ─────

  private gestionSalons?: GestionSalons;

  /** Le salon de ce nom, s'il est écrit dans ce serveur. */
  salon(nom: string): NonNullable<ServeurRI['salons']>[number] | undefined {
    return this.serveur.salons?.find((x) => x.nom === nom);
  }

  /** Qui peut ouvrir /humalis/salons/<nom> : comme un websocket (la session est lue comme pour une route). */
  ouvrirSalon(nom: string, requete: Requete): { statut: number; message: string } | { compte?: string } {
    const salon = this.salon(nom);
    if (!salon) return { statut: 404, message: "ce salon n'existe pas sur ce serveur" };
    if (salon.pour.includes('tous')) return {};
    const cookies = lireCookies(requete.entetes.cookie);
    const autorisation = requete.entetes.authorization ?? '';
    const moi = this.comptes.lireJeton(/^Bearer\s/i.test(autorisation) ? autorisation.replace(/^Bearer\s+/i, '') : cookies.astratra_session);
    if (!moi) return { statut: 401, message: 'connectez-vous pour continuer' };
    if (salon.pour.includes('connecte') || moi.role === 'admin' || salon.pour.includes(moi.role)) return { compte: String(moi.id) };
    return { statut: 403, message: "ce salon n'est pas ouvert à votre rôle" };
  }

  /**
   * Les salons de ce serveur, en mémoire. La machine garde ses jetons de reprise comme ses sessions (un jeton tiré au
   * hasard, gardé dans une table) ; le serveur produit les signe avec @astratra/security.
   */
  salons(): GestionSalons {
    if (this.gestionSalons) return this.gestionSalons;
    const jetons = new Map<string, ChargeJeton>();
    const compteurs = new Map<string, { n: number; fin: number }>();
    this.gestionSalons = creerSalons((this.serveur.salons ?? []).map((x) => ({ nom: x.nom, max: x.max, cadence: x.cadence, evenementsClients: x.evenementsClients, evenementsServeur: x.evenementsServeur.map((e) => e.nom), avecPas: x.pas.length > 0 })), {
      jouer: (nom, quand, contexte, evenement) => this.blocSalon(nom, quand, contexte, evenement),
      signer: (charge) => {
        const jeton = jetonAleatoire();
        jetons.set(jeton, charge);
        return jeton;
      },
      verifier: (jeton) => jetons.get(jeton) ?? null,
      compter: async (cle) => {
        const maintenant = Date.now();
        const c = compteurs.get(cle);
        if (!c || c.fin <= maintenant) {
          compteurs.set(cle, { n: 1, fin: maintenant + 1000 });
          return 1;
        }
        return ++c.n;
      },
      journal: (message) => this.options.journal?.(message),
    });
    return this.gestionSalons;
  }

  /** Un bloc d'un salon : joué dans une transaction ; une erreur (« refuser ») remonte au salon, qui annule. */
  private async blocSalon(nom: string, quand: QuandSalon, contexte: ContexteBlocSalon, evenement?: string): Promise<void> {
    const salon = this.salon(nom);
    const corps = !salon ? [] : quand === 'evenement' ? salon.evenementsServeur.find((e) => e.nom === evenement)?.corps ?? [] : salon[quand];
    if (corps.length === 0) return;
    const travail = nouveauTravail();
    const locaux = new Map<string | number, unknown>([['joueurs_du_salon', contexte.joueurs]]);
    if (contexte.joueur) locaux.set('joueur', contexte.joueur);
    if (contexte.evenement) locaux.set('evenement', contexte.evenement);
    if (contexte.ecart !== undefined) locaux.set('ecart', contexte.ecart);
    await this.transactions.executer(() => this.jouer(corps, { fiches: new Map(), locaux, travail, salon: contexte.envoyer }));
    this.terminer(travail);
  }

  // ─── Les websockets : « websocket "partie" pour joueur : » ─────────────────

  /** Le websocket de ce nom, s'il est écrit dans ce serveur. */
  websocket(nom: string): NonNullable<ServeurRI['websockets']>[number] | undefined {
    return this.serveur.websockets?.find((w) => w.nom === nom);
  }

  /**
   * Qui peut ouvrir /ws/<nom> : la session (cookie ou jeton) est lue comme pour une route. Rend le refus (un statut et
   * son message), ou le compte de la personne (rien pour « pour tous »).
   */
  ouvrirWebsocket(nom: string, requete: Requete): { statut: number; message: string } | { compte?: string } {
    const websocket = this.websocket(nom);
    if (!websocket) return { statut: 404, message: "ce websocket n'existe pas sur ce serveur" };
    const cookies = lireCookies(requete.entetes.cookie);
    const autorisation = requete.entetes.authorization ?? '';
    const moi = this.comptes.lireJeton(/^Bearer\s/i.test(autorisation) ? autorisation.replace(/^Bearer\s+/i, '') : cookies.astratra_session);
    const pour = websocket.pour;
    // « pour tous » : personne n'est identifié, comme sur le serveur produit (client.compte vaut rien).
    if (pour.includes('tous')) return {};
    if (!moi) return { statut: 401, message: 'connectez-vous pour continuer' };
    if (pour.includes('connecte') || moi.role === 'admin' || pour.includes(moi.role)) return { compte: String(moi.id) };
    return { statut: 403, message: "ce websocket n'est pas ouvert à votre rôle" };
  }

  /**
   * Un événement d'un websocket : joué dans une transaction, comme une tâche. Ce qu'il envoie part après, seulement
   * s'il a réussi ; une erreur (« refuser » compris) est écrite dans le journal, et rien ne part.
   */
  async evenementWebsocket(nom: string, quand: 'arrivee' | 'message' | 'depart', client: { id: string; compte?: string }, envois: Record<'client' | 'tous', (texte: string) => void>, texte?: string): Promise<void> {
    const corps = this.websocket(nom)?.[quand] ?? [];
    if (corps.length === 0) return;
    const travail = nouveauTravail();
    const locaux = new Map<string | number, unknown>([['client', { id: client.id, compte: client.compte ?? null }]]);
    if (texte !== undefined) locaux.set('message', { texte });
    try {
      await this.transactions.executer(() => this.jouer(corps, { fiches: new Map(), locaux, travail, websocket: envois }));
      this.terminer(travail);
    } catch (erreur) {
      this.options.journal?.(`Le websocket « ${nom} » : ${erreur instanceof Error ? erreur.message : String(erreur)}`);
    }
  }

  /** « payer » à la main (panneau de la machine) : ce que le programme fait après un paiement confirmé. */
  async marquerPaye(adresse: string, id: string): Promise<{ ok: true } | { ok: false; erreur: string }> {
    const route = this.serveur.routes.find((r) => r.adresse === adresse && r.apresPaiement);
    if (!route) return { ok: false, erreur: "cette route n'attend pas de paiement" };
    const travail = nouveauTravail();
    const donnee = this.donnee(route.donnee);
    try {
      await this.transactions.executer(async () => {
        const fiche = this.stock(route.donnee).trouver(id);
        if (!fiche) throw new Refus(introuvable(route.donnee));
        if (fiche.paye === true) throw new Refus('déjà payé');
        const payee = this.stock(route.donnee).modifier(id, { paye: true })!;
        noter(travail, route.donnee, donnee.par ? payee[camel(donnee.par)] : undefined);
        // Comme une action : le traitement après paiement reste dans le groupe de la fiche payée.
        await this.jouer(route.apresPaiement!, { fiches: new Map([[route.donnee, payee]]), locaux: new Map(), travail, groupeImpose: donnee.par ? { champ: donnee.par, fiche: payee } : undefined });
      });
      this.terminer(travail);
      return { ok: true };
    } catch (erreur) {
      return { ok: false, erreur: erreur instanceof Error ? erreur.message : String(erreur) };
    }
  }

  // ─── Les instructions « seul gerant peut faire … » ────────────────────────

  private valeur(v: ValeurServeurRI, e: Contexte): unknown {
    switch (v.genre) {
      // Un tableau de données du serveur : calculé par le serveur produit (src/cibles/serveur/tableaux.ts), pas ici.
      case 'tableau':
        throw new Refus('un tableau de données du serveur se calcule dans le serveur produit (humalis compile --cible serveur) : humalis lancer ne le calcule pas encore.');
      case 'valeur': return v.valeur;
      case 'maintenant': return new Date().toISOString();
      case 'aujourdhui': return aujourdhui();
      case 'champ': return e.fiches.get(v.fiche)?.[v.champ === 'id' ? 'id' : camel(v.champ)];
      case 'libre': return e.locaux.get(v.identifiant);
      case 'acces': return champApiExterne(this.valeur(v.objet, e), v.champ);
      case 'liste': return v.elements.map((element) => this.valeur(element, e));
      case 'local': return e.locaux.get(camel(v.nom));
      case 'utilisateur': return e.moi?.[camel(v.champ)];
      case 'texte': return v.parties.map((p) => ('texte' in p ? p.texte : texteHumalis(this.valeur(p.valeur, e)))).join('');
      case 'calcul': {
        const a = Number(this.valeur(v.gauche, e));
        const b = Number(this.valeur(v.droite, e));
        return v.operateur === '+' ? a + b : v.operateur === '-' ? a - b : v.operateur === '*' ? a * b : a / b;
      }
      case 'fiche': return e.fiches.get(v.fiche);
      case 'objet': return Object.fromEntries(v.champs.map((c) => [c.nom, this.valeur(c.valeur, e)]));
      case 'texteOp': return operationTexteHumalis(v.operation, this.valeur(v.valeur, e));
      case 'remplacer': return remplacerHumalis(this.valeur(v.cherche, e), this.valeur(v.par, e), this.valeur(v.dans, e));
      case 'choix': return this.test(v.test, e) ? this.valeur(v.alors, e) : this.valeur(v.sinon, e);
      case 'secours': return secoursHumalis(this.valeur(v.valeur, e), this.valeur(v.secours, e));
      case 'table': return tableHumalis(v.lignes, this.valeur(v.cle, e));
      case 'horodatage': return horodatageHumalis(v.partie, this.valeur(v.valeur, e));
      case 'coupe': return coupeHumalis(this.valeur(v.valeur, e), v.longueur);
      case 'premier': return premierHumalis(this.valeur(v.liste, e));
      case 'premiers': return premiersHumalis(v.nombre, this.valeur(v.liste, e));
      case 'element': return elementHumalis(this.valeur(v.position, e), this.valeur(v.liste, e));
      case 'generaliste': return appliquerGeneralisteDuServeur(v.operation, v.arguments.map((x) => this.valeur(x, e)));
      case 'operationNombre': return nombreHumalis(v.operation, this.valeur(v.valeur, e), v.diviseur ? this.valeur(v.diviseur, e) : undefined);
      case 'dateDecalee': return decalerDateHumalis(this.valeur(v.date, e), v.signe * Number(this.valeur(v.nombre, e)), v.unite, Refus);
      case 'joursEntre': return joursEntreHumalis(this.valeur(v.debut, e), this.valeur(v.fin, e));
      case 'compte': return compteHumalis(this.valeur(v.liste, e));
      case 'filtre': return listeApiExterne(Refus, this.valeur(v.liste, e)).filter((element) => {
        e.locaux.set(v.identifiant, element);
        return this.test(v.test, e);
      });
      case 'filtreDonnee': return this.stock(v.donnee).lister({ egal: {} }).filter((fiche) => this.test(v.test, { ...e, fiches: new Map(e.fiches).set(v.fiche, fiche) }));
      case 'intervalle': return intervalleHumalis(this.valeur(v.debut, e), this.valeur(v.fin, e));
      case 'texteAvant': return avantHumalis(this.valeur(v.valeur, e), this.valeur(v.repere, e));
      // Une fonction sans nom : ses valeurs reçues sont des valeurs libres, dans un contexte à elle.
      case 'fonctionAnonyme': return (...valeurs: unknown[]) => {
        const locaux = new Map(e.locaux);
        v.identifiants.forEach((identifiant, i) => locaux.set(identifiant, valeurs[i]));
        return this.valeur(v.corps, { ...e, locaux });
      };
      case 'listeFonction': return appliquerListeAvecFonction(v.operation, this.valeur(v.liste, e), this.valeur(v.fonction, e), v.depart ? this.valeur(v.depart, e) : undefined, v.decroissant === true);
      case 'condition': return this.test(v.test, e);
    }
  }
  private test(t: TestServeurRI, e: Contexte): boolean {
    if (t.genre === 'combinaison') return t.operateur === 'et' ? this.test(t.gauche, e) && this.test(t.droite, e) : this.test(t.gauche, e) || this.test(t.droite, e);
    const a = this.valeur(t.gauche, e);
    const b = t.droite ? this.valeur(t.droite, e) : undefined;
    const brut: Record<string, () => boolean> = {
      egal: () => egalHumalis(a, b),
      different: () => !egalHumalis(a, b),
      inferieur: () => ordreHumalis(a, b, t.dates) < 0,
      superieur: () => ordreHumalis(a, b, t.dates) > 0,
      inferieurOuEgal: () => ordreHumalis(a, b, t.dates) <= 0,
      superieurOuEgal: () => ordreHumalis(a, b, t.dates) >= 0,
      vide: () => estVide(a),
      vrai: () => a === true,
      faux: () => a === false,
      rien: () => a === undefined || a === null,
      contient: () => contient(a, b),
      commencePar: () => enTexte(a).startsWith(enTexte(b)),
      finitPar: () => enTexte(a).endsWith(enTexte(b)),
      dans: () => contient(b, a),
    };
    const resultat = brut[t.operateur]?.() ?? false;
    return t.negation ? !resultat : resultat;
  }
  /** La lecture filtrée : les égalités sur un champ, le reste ensuite ; « id » se compare après. */
  private lecture(donnee: string, filtres: FiltreServeurRI[], e: Contexte, egalEnPlus: Record<string, unknown> = {}): Enregistrement[] {
    const parBase = filtres.filter((f) => f.operateur === 'egal' && f.champ !== 'id');
    const apres = filtres.filter((f) => !parBase.includes(f));
    const egal = { ...Object.fromEntries(parBase.map((f) => [camel(f.champ), this.valeur(f.valeur, e)])), ...egalEnPlus };
    const lignes = this.stock(donnee).lister({ egal: egal as Filtres['egal'] });
    return lignes.filter((ligne) => apres.every((f) => {
      const a = ligne[f.champ === 'id' ? 'id' : camel(f.champ)];
      const b = this.valeur(f.valeur, e);
      if (f.decimal) {
        const signe = appliquerGeneraliste('comparerDecimaux', [appliquerGeneraliste('decimalDuServeur', [a]), b]) as number;
        if (f.operateur === 'different') return signe !== 0;
        if (f.operateur === 'superieur') return signe > 0;
        if (f.operateur === 'inferieur') return signe < 0;
      }
      switch (f.operateur) {
        case 'egal': return egalHumalis(a, b);
        case 'different': return !egalHumalis(a, b);
        case 'contient': return contient(a, b);
        case 'commencePar': return enTexte(a).startsWith(enTexte(b));
        case 'finitPar': return enTexte(a).endsWith(enTexte(b));
        case 'superieur': return ordreHumalis(a, b, f.dates) > 0;
        default: return ordreHumalis(a, b, f.dates) < 0;
      }
    }));
  }
  private egalDuGroupe(donnee: string, e: Contexte): Record<string, unknown> {
    const par = this.donnee(donnee).par;
    return par && e.groupeImpose?.champ === par ? { [camel(par)]: e.groupeImpose.fiche[camel(par)] } : {};
  }
  private groupeDe(donnee: string, fiche: Record<string, unknown>): unknown {
    const par = this.donnee(donnee).par;
    return par ? fiche[camel(par)] : undefined;
  }

  private async jouer(liste: InstructionServeurRI[], e: Contexte): Promise<void> {
    for (const i of liste) await this.instruction(i, e);
  }
  private async instruction(i: InstructionServeurRI, e: Contexte): Promise<void> {
    switch (i.type) {
      // « envoyer … au client », « envoyer … a tous » : parti seulement quand tout l'événement a réussi.
      // « envoyer evenement "…" avec … au salon » : parti seulement quand tout le bloc a réussi.
      case 'evenementSalon': {
        const donnees = i.valeur ? this.valeur(i.valeur, e) : {};
        const salon = e.salon;
        if (salon) e.travail.apres.push(() => salon(i.nom, donnees));
        return;
      }
      case 'websocket': {
        const texte = texteHumalis(this.valeur(i.valeur, e));
        const ws = e.websocket;
        if (ws) e.travail.apres.push(() => ws[i.a](texte));
        return;
      }
      case 'requeteExterne': {
        if (!this.options.lireApiExterne) throw new Refus(API_EXTERNE_INDISPONIBLE);
        const noms = nomsDeLaRequete(i.depuis);
        const envoyee = (v: unknown) => (noms ? nommerApiExterne(v, noms.envoyes) : v);
        const champs = i.champs.length || i.envoiVide ? Object.fromEntries(i.champs.map((c) => [noms?.dansLApi(c.nom) ?? c.nom, envoyee(this.valeur(c.valeur, e))])) : undefined;
        const adresse = i.morceaux ? adresseHumalis(i.morceaux.map((m) => ('texte' in m ? m : { valeur: this.valeur(m.valeur, e) }))) : i.adresse;
        const cle = i.cle || i.entetes?.length ? { ...(i.cle ?? {}), entetes: Object.fromEntries((i.entetes ?? []).map((x) => [x.nom, x.valeur])) } : undefined;
        const recue = await this.options.lireApiExterne(Refus, adresse, champs, i.adresseEnvironnement, cle);
        e.locaux.set(i.identifiant, noms ? nommerApiExterne(recue, noms.recus) : recue);
        return;
      }
      case 'premiere': {
        const lues = this.lecture(i.donnee, i.filtres, e, this.egalDuGroupe(i.donnee, e));
        const trouvee = i.test && i.element ? lues.find((fiche) => this.test(i.test!, { ...e, fiches: new Map(e.fiches).set(i.element!, fiche) })) : lues[0];
        if (trouvee) e.fiches.set(i.fiche, trouvee);
        else e.fiches.delete(i.fiche);
        return;
      }
      case 'xml':
        this.valeur(i.valeur, e);
        return;
      case 'archive': {
        const ligne = i.ligne ?? 1;
        if (!this.options.lireArchive) throw new Refus(`Ligne ${ligne} : la lecture d’une archive locale demande le serveur Node. Lancez le projet depuis un terminal.`);
        const archive = this.valeur(i.archive, e);
        const lue = i.membre ? this.options.lireArchive(archive, ligne, this.valeur(i.membre, e), i.binaire) : this.options.lireArchive(archive, ligne);
        e.locaux.set(camel(i.variable), lue);
        return;
      }
      case 'valeurLocale':
        e.locaux.set(camel(i.nom), this.valeur(i.valeur, e));
        return;
      case 'si':
        await this.jouer(this.test(i.test, e) ? i.alors : i.sinon, e);
        return;
      case 'pourChaque':
        if ('liste' in i) {
          for (const element of listeApiExterne(Refus, this.valeur(i.liste, e))) {
            e.locaux.set(i.identifiant, element);
            await this.jouer(i.corps, e);
          }
        } else {
          for (const fiche of this.lecture(i.donnee, i.filtres, e, this.egalDuGroupe(i.donnee, e))) {
            await this.jouer(i.corps, { ...e, fiches: new Map(e.fiches).set(i.variable, fiche) });
          }
        }
        return;
      case 'calcul':
        e.locaux.set(camel(i.nom), agreger(i.operation, this.lecture(i.donnee, i.filtres, e, this.egalDuGroupe(i.donnee, e)), i.champ !== undefined ? camel(i.champ) : undefined));
        return;
      case 'changer': {
        const fiche = e.fiches.get(i.fiche);
        if (!fiche) throw new Refus(`« ${i.fiche} » n'existe pas : rien à changer (vérifiez d'abord « si ${i.fiche} est rien »).`);
        const nouvelle = this.valeur(i.valeur, e);
        this.garderLimites(i.donnee, i.champ, nouvelle);
        // Une valeur déjà là ne s'écrit pas : une tâche qui repasse chaque heure n'écrit que ce qui change.
        if (fiche[camel(i.champ)] === nouvelle) return;
        const modifiee = this.stock(i.donnee).modifier(fiche.id, { [camel(i.champ)]: nouvelle });
        if (modifiee) Object.assign(fiche, modifiee);
        noter(e.travail, i.donnee, this.groupeDe(i.donnee, fiche));
        return;
      }
      case 'supprimer': {
        const fiche = e.fiches.get(i.fiche)!;
        this.stock(i.donnee).supprimer(fiche.id);
        noter(e.travail, i.donnee, this.groupeDe(i.donnee, fiche));
        return;
      }
      case 'refuser':
        throw new Refus(enTexte(this.valeur(i.message, e)), i.statut);
      case 'fileAttente': {
        for (let essai = 0; essai < i.essais; essai++) {
          try {
            for (const ins of i.corps) await this.instruction(ins, e);
            return;
          } catch (err) {
            if (essai + 1 >= i.essais) {
              this.options.journal?.(`File d'attente : échec définitif de « ${i.nom} » après ${i.essais} essais : ${err instanceof Error ? err.message : String(err)}`);
            }
          }
        }
        return;
      }
      case 'appelService':
      case 'faireService':
        throw new Refus(APPEL_SERVICE_INDISPONIBLE);
      case 'signaler':
        throw new Refus(MESSAGE_SERVICE_INDISPONIBLE);
      // Les outils IA et les agents : pas de modèle d'IA ni de service de plongements dans la machine.
      case 'demandeIa':
      case 'demandeAgent':
      case 'classerIa':
        throw new Refus(IA_INDISPONIBLE);
      case 'proches':
        throw new Refus(SENS_INDISPONIBLE);
      // Le journal scellé vit dans le vrai serveur (@astratra/security) : ici, l'action se fait sans sa trace (voir limites.ts).
      case 'sceller': return;
      case 'creer': {
        const liee = this.donnee(i.donnee);
        const groupe = liee.par && i.groupeDe ? { [camel(liee.par)]: e.fiches.get(i.groupeDe)?.[i.groupeCle ?? camel(liee.par)] } : {};
        let envoyees = Object.fromEntries(i.valeurs.map((v) => [camel(v.champ), this.valeur(v.valeur, e)]));
        if (i.verifier) {
          const schema = Object.fromEntries(liee.champs.filter((c) => Object.hasOwn(envoyees, camel(c.nom))).map((c) => [camel(c.nom), schemaDe(c.type)]));
          const { nonVides, duSite, bornes, parDefaut } = this.reglesEnvoi(liee);
          // Les champs « par defaut » que la ligne ne donne pas sont vérifiés aussi : ils prennent leur valeur.
          const schemaComplet = { ...schema, ...Object.fromEntries(Object.keys(parDefaut ?? {}).filter((k) => !Object.hasOwn(schema, k)).map((k) => [k, schemaDe(liee.champs.find((c) => camel(c.nom) === k)!.type)])) };
          const verifie = verifierEnvoi(schemaComplet, envoyees, true, { nonVides, duSite, bornes, parDefaut, adresseDuSite: this.options.adresse });
          if ('erreur' in verifie) throw new Refus(verifie.erreur);
          envoyees = verifie.valeur;
        } else for (const v of i.valeurs) this.garderLimites(i.donnee, v.champ, envoyees[camel(v.champ)]);
        const valeurs = { ...envoyees, ...groupe };
        // Les calculs de la fiche créée ne citent que des fiches permises (un devis de la boutique A
        // était calculé avec le tarif d'une boutique B).
        const cercles = this.cercles(liee, e.moi, liee.par !== undefined && liee.par !== 'compte' ? valeurs[camel(liee.par)] : undefined);
        const complete = this.aCompleter(liee) ? await this.completer(liee, valeurs, cercles) : { valeur: valeurs };
        if ('erreur' in complete) throw new Refus(complete.erreur);
        this.stock(i.donnee).creer(complete.valeur);
        noter(e.travail, i.donnee, liee.par ? complete.valeur[camel(liee.par)] : undefined);
        return;
      }
      case 'email': {
        const sujet = enTexte(this.valeur(i.sujet, e));
        const texte = enTexte(this.valeur(i.texte, e));
        const a = i.a.genre === 'admins' ? this.adressesDesAdmins() : [enTexte(this.valeur(i.a.valeur, e))];
        e.travail.apres.push(() => { for (const adresse of a) this.captee({ genre: 'email', a: adresse, sujet, texte }); });
        return;
      }
      case 'notification': {
        const titre = enTexte(this.valeur(i.titre, e));
        const texte = enTexte(this.valeur(i.texte, e));
        const boutons = i.boutons?.length ? ` [boutons : ${i.boutons.join(', ')}]` : '';
        const lien = i.lien ? ` [ouvre : ${i.lien.page}${i.lien.valeurs.map((v) => ` ${v.nom}=${enTexte(this.valeur(v.valeur, e))}`).join('')}]` : '';
        const destinataires = this.destinataires(i.a, e);
        e.travail.apres.push(() => { for (const a of destinataires) this.captee({ genre: 'notification', a, sujet: titre, texte: texte + boutons + lien }); });
        return;
      }
      case 'activite': {
        const destinataires = this.destinataires(i.a, e);
        e.travail.apres.push(() => { for (const a of destinataires) this.captee({ genre: 'activite', a, texte: `activité « ${i.nom} » mise à jour` }); });
        return;
      }
    }
  }
  private adressesDesAdmins(): string[] {
    return [...this.comptes.comptes.values()].filter((c) => c.role === 'admin').map((c) => c.email);
  }
  private destinataires(a: Extract<InstructionServeurRI, { type: 'notification' }>['a'], e: Contexte): string[] {
    if (a.genre === 'compte') {
      const id = enTexte(this.valeur(a.valeur, e));
      return [this.comptes.comptes.get(id)?.email ?? id];
    }
    const groupe = a.groupe ? { champ: camel(a.groupe.champ), valeur: e.fiches.get(a.groupe.fiche)?.[camel(a.groupe.champ)] } : undefined;
    return [...this.comptes.comptes.values()].filter((c) => a.roles.includes(c.role) && (!groupe || c[groupe.champ] === groupe.valeur)).map((c) => c.email);
  }

  // ─── Ce que le serveur décide d'un champ ─────────────────────────────────

  private champsDuServeur(donnee: Donnee, route?: Route): string[] {
    const dans = (route?.creations ?? []).flatMap((c) => (c.dans !== undefined ? [c.dans] : []));
    return donnee.champs.filter((c) => decide(c.regle) || dans.includes(c.nom)).map((c) => camel(c.nom));
  }
  private reglesEnvoi(donnee: Donnee, route?: Route, admin = false): ReglesEnvoi {
    return {
      duServeur: this.champsDuServeur(donnee, route),
      duSite: donnee.champs.filter((c) => c.regle?.genre === 'site').map((c) => camel(c.nom)),
      nonVides: donnee.champs.filter((c) => c.nonVide).map((c) => camel(c.nom)),
      bornes: Object.fromEntries(donnee.champs.flatMap((c) => (c.bornes ? [[camel(c.nom), c.bornes]] : []))),
      ...(parDefautDe(donnee) ? { parDefaut: parDefautDe(donnee) } : {}),
      fixes: champsFiges(donnee, admin),
      adresseDuSite: this.options.adresse,
    };
  }
  /** « au plus » vaut aussi dans une modification : la fiche modifiée reste dans ses bornes. */
  private plafondsModifies(donnee: Donnee, avant: Record<string, unknown>, envoye: Record<string, unknown>, moi?: Compte): string | undefined {
    const fiche = { ...avant, ...envoye };
    const cercles = this.cercles(donnee, moi, donnee.par !== undefined ? avant[camel(donnee.par)] : undefined);
    for (const { nom, regle } of donnee.champs) {
      if (regle?.genre !== 'auPlus' || !(camel(nom) in envoye || camel(regle.par) in envoye)) continue;
      const valeur = fiche[camel(nom)];
      const cle = fiche[camel(regle.par)];
      const [reference] = typeof cle === 'string' || typeof cle === 'number' ? this.stock(regle.donnee).lister({ egal: { [camel(regle.par)]: cle } }).filter((f) => !cercles[regle.donnee] || cercles[regle.donnee]!(f)) : [];
      const plafond = reference ? Number(reference[camel(regle.prix)]) || 0 : 0;
      if (typeof valeur !== 'number' || valeur < 0 || valeur > plafond) return `le champ « ${camel(nom)} » doit être entre 0 et ${plafond}`;
    }
    return undefined;
  }
  /**
   * Les fiches qu'un calcul peut citer pour cette personne, comme dans le serveur produit : celles qu'elle pourrait lire
   * par la route de cette donnée (rôle, groupe, « seul son auteur », « si … »). groupe : celui de la fiche écrite, qu'une
   * référence doit partager. Sans personne (le serveur lui-même, après un paiement), seulement le groupe de la fiche
   * écrite ; sans route, la séparation reste.
   */
  private cercles(donnee: Donnee, moi: Compte | undefined, groupe: unknown): Record<string, ((fiche: Record<string, unknown>) => boolean) | undefined> {
    if (!moi) {
      if (donnee.par === undefined || donnee.par === 'compte' || typeof groupe !== 'string' || groupe === '') return {};
      const champ = camel(donnee.par);
      const resultat: Record<string, ((fiche: Record<string, unknown>) => boolean) | undefined> = {};
      for (const c of donnee.champs) if ((c.regle?.genre === 'somme' || c.regle?.genre === 'auPlus') && this.donnee(c.regle.donnee).par === donnee.par) resultat[c.regle.donnee] = (fiche) => fiche[champ] === groupe;
      return resultat;
    }
    const resultat: Record<string, ((fiche: Record<string, unknown>) => boolean) | undefined> = {};
    for (const c of donnee.champs) {
      if (c.regle?.genre !== 'somme' && c.regle?.genre !== 'auPlus') continue;
      const nom = c.regle.donnee;
      const source = this.donnee(nom);
      const route = this.serveur.routes.find((r) => r.donnee === nom && r.interne === undefined);
      if (!route) {
        // Sans route, la donnée reste séparée, comme dans le serveur produit.
        if (source.par === undefined) continue;
        if (source.par === 'compte') {
          resultat[nom] = (fiche) => moi.role === 'admin' || fiche.compte === moi.id;
          continue;
        }
        const champ = camel(source.par);
        const g = (donnee.par === source.par && typeof groupe === 'string' && groupe !== '' ? groupe : undefined) ?? moi[champ];
        resultat[nom] = (fiche) => (typeof g === 'string' && g !== '' ? fiche[champ] === g : moi.role === 'admin');
        continue;
      }
      const libre = route.droits.lire;
      const conditions = route.conditions?.lire ?? [];
      const admin = moi.role === 'admin';
      const roleOk = libre === 'tout_le_monde' || libre === 'connecte' || (libre === null && conditions.length > 0) || admin || (libre?.startsWith('role:') === true && libre.slice(5).split(',').includes(moi.role));
      const portee = this.estSeparee(source, route) ? porteeDe(moi, this.separation(source), this.regles(route, 'lire')) : { egal: {} };
      const champGroupe = source.par !== undefined && source.par !== 'compte' && donnee.par === source.par ? camel(source.par) : undefined;
      resultat[nom] = (fiche) => roleOk && portee !== null && dansPortee(fiche, portee) && (champGroupe === undefined || typeof groupe !== 'string' || groupe === '' || fiche[champGroupe] === groupe);
    }
    return resultat;
  }
  /** Une modification recalcule les calculs quand elle change leur liste ; une fiche payée garde son montant. */
  private calculsModifies(donnee: Donnee, avant: Record<string, unknown>, envoye: Record<string, unknown>, moi: Compte | undefined): { statut: number; erreur: string } | undefined {
    const calculs = donnee.champs.filter((c) => c.regle?.genre === 'somme' || c.regle?.genre === 'nombreDe');
    const entrees = calculs.flatMap((c) => (c.regle?.genre === 'somme' ? [c.regle.liste, ...(c.regle.plus !== undefined ? [c.regle.plus] : [])] : c.regle?.genre === 'nombreDe' ? [c.regle.liste] : []));
    if (!entrees.some((n) => camel(n) in envoye)) return undefined;
    const paye = donnee.champs.find((c) => c.regle?.genre === 'depart' && c.regle.paiement === true);
    if (paye && avant[camel(paye.nom)] === true && moi?.role !== 'admin') return { statut: 409, erreur: 'Cette fiche est payée : ce qui fait son montant ne change plus.' };
    const fusion = { ...avant, ...envoye };
    const cercles = this.cercles(donnee, moi, donnee.par !== undefined ? avant[camel(donnee.par)] : undefined);
    for (const { nom, regle } of calculs) {
      if (regle?.genre === 'nombreDe') envoye[camel(nom)] = Array.isArray(fusion[camel(regle.liste)]) ? (fusion[camel(regle.liste)] as unknown[]).length : 0;
      if (regle?.genre !== 'somme') continue;
      const somme = this.sommeDe(regle, fusion, cercles[regle.donnee]);
      if (typeof somme === 'string') return { statut: 400, erreur: somme };
      envoye[camel(nom)] = somme;
    }
    return undefined;
  }
  private sommeDe(regle: Extract<RegleChampRI, { genre: 'somme' }>, fiche: Record<string, unknown>, voit: ((fiche: Record<string, unknown>) => boolean) | undefined): number | string {
    const ids = Array.isArray(fiche[camel(regle.liste)]) ? (fiche[camel(regle.liste)] as unknown[]).map(String) : [];
    const differents = new Set(ids);
    if (differents.size > 200) return `le champ « ${camel(regle.liste)} » : la liste est trop longue`;
    const prix = new Map<string, number>();
    for (const id of differents) {
      const trouve = this.stock(regle.donnee).trouver(id);
      if (!trouve || (voit && !voit(trouve))) return `le champ « ${camel(regle.liste)} » : « ${id} » n'existe pas`;
      prix.set(id, Number(trouve[camel(regle.prix)]) || 0);
    }
    return ids.reduce((total, id) => total + prix.get(id)!, 0) + (regle.plus !== undefined ? Number(fiche[camel(regle.plus)]) : 0);
  }
  private async completer(donnee: Donnee, recu: Record<string, unknown>, cercles: Record<string, ((fiche: Record<string, unknown>) => boolean) | undefined> = {}): Promise<{ valeur: Record<string, unknown> } | { erreur: string }> {
    const fiche: Record<string, unknown> = { ...recu };
    for (const { nom, regle } of donnee.champs) if (regle?.genre === 'depart') fiche[camel(nom)] = regle.valeur.genre === 'aujourdhui' ? aujourdhui() : regle.valeur.genre === 'maintenant' ? new Date().toISOString() : regle.valeur.valeur;
    for (const { nom, regle } of donnee.champs) {
      if (regle?.genre !== 'auPlus') continue;
      const valeur = fiche[camel(nom)];
      const cle = fiche[camel(regle.par)];
      const [reference] = typeof cle === 'string' || typeof cle === 'number' ? this.stock(regle.donnee).lister({ egal: { [camel(regle.par)]: cle } }).filter((f) => !cercles[regle.donnee] || cercles[regle.donnee]!(f)) : [];
      const plafond = reference ? Number(reference[camel(regle.prix)]) || 0 : 0;
      if (typeof valeur !== 'number' || valeur < 0 || valeur > plafond) return { erreur: `le champ « ${camel(nom)} » doit être entre 0 et ${plafond}` };
    }
    for (const { nom, regle } of donnee.champs) if (regle?.genre === 'nombreDe') fiche[camel(nom)] = Array.isArray(fiche[camel(regle.liste)]) ? (fiche[camel(regle.liste)] as unknown[]).length : 0;
    for (const { nom, regle } of donnee.champs) {
      if (regle?.genre !== 'somme') continue;
      const somme = this.sommeDe(regle, fiche, cercles[regle.donnee]);
      if (typeof somme === 'string') return { erreur: somme };
      fiche[camel(nom)] = somme;
    }
    return { valeur: fiche };
  }
  private aCompleter(donnee: Donnee): boolean {
    return donnee.champs.some((c) => (decide(c.regle) && c.regle?.genre !== 'groupe' && c.regle?.genre !== 'auteur') || c.regle?.genre === 'auPlus');
  }

  // ─── Les requêtes ─────────────────────────────────────────────────────────

  async traiter(requete: Requete): Promise<Reponse> {
    const cookies = lireCookies(requete.entetes.cookie);
    const contexte: ContexteRequete = { requete, cookies, posees: [] };
    if (!cookies.astratra_csrf) {
      const neuf = jetonAleatoire(16);
      contexte.posees.push(`astratra_csrf=${neuf}; Path=/; SameSite=Lax`);
      cookies.astratra_csrf = neuf;
    }
    const autorisation = requete.entetes.authorization ?? '';
    contexte.parJeton = /^Bearer\s/i.test(autorisation);
    contexte.jeton = contexte.parJeton ? autorisation.replace(/^Bearer\s+/i, '') : cookies.astratra_session;
    contexte.moi = this.comptes.lireJeton(contexte.jeton);
    let reponse: Reponse;
    try {
      reponse = await this.aiguiller(contexte);
    } catch (erreur) {
      if (erreur instanceof Refus) reponse = rep(erreur.statut, { erreur: erreur.message });
      else {
        const message = erreur instanceof Error ? erreur.message : String(erreur);
        this.options.journal?.(`Erreur du serveur : ${message}`);
        reponse = rep(500, { erreur: 'une erreur est survenue sur le serveur' });
      }
    }
    if (contexte.posees.length > 0) reponse.entetes['set-cookie'] = [...([] as string[]).concat(reponse.entetes['set-cookie'] ?? []), ...contexte.posees];
    return reponse;
  }

  private async aiguiller(c: ContexteRequete): Promise<Reponse> {
    const { chemin } = c.requete;
    if (this.documentation && (c.requete.methode === 'GET' || c.requete.methode === 'HEAD')) {
      const adresse = cheminDocumentationApi(chemin);
      if (adresse) {
        const refus = this.garde(this.serveur.documentationApi?.pour === 'admin' ? 'admin' : 'tout_le_monde', c);
        const entetes = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'cross-origin-resource-policy': 'same-origin' };
        if (refus) return { ...refus, entetes: { 'content-type': 'application/json; charset=utf-8', ...refus.entetes, ...entetes } };
        if (adresse === '/openapi.json') return rep(200, this.documentation.schema, { ...entetes, 'content-type': 'application/json; charset=utf-8' });
        return { statut: 200, texte: this.documentation.page,
          entetes: { ...entetes, 'content-type': 'text/html; charset=utf-8', 'content-security-policy': CSP_DOCUMENTATION } };
      }
    }
    if (chemin.startsWith('/auth/') || chemin === '/auth') return this.auth(c, chemin.slice('/auth'.length).replace(/\/+$/, '') || '/');
    if (this.serveur.routesMcp?.length && (chemin === '/.well-known/oauth-protected-resource' || chemin.startsWith('/.well-known/oauth-protected-resource/'))) {
      return rep(501, { erreur: 'la machine ne sert pas de route MCP : compilez le serveur pour activer les outils MCP' });
    }
    for (const r of this.serveur.routesMcp ?? []) {
      const base = `/api/${r.adresse.replace(/^\/+/, '')}`;
      if (chemin === base || chemin.startsWith(`${base}/`)) {
        return rep(501, { erreur: 'la machine ne sert pas de route MCP : compilez le serveur pour activer les outils MCP' });
      }
    }
    for (const route of this.serveur.routes) {
      const base = route.chemin ?? `/api/${route.adresse.replace(/^\/+/, '')}`;
      if (chemin === base || chemin.startsWith(`${base}/`)) return this.route(c, route, chemin.slice(base.length).split('/').filter(Boolean));
    }
    if (this.serveur.routeMonCompte?.lire && chemin === (this.serveur.routeMonCompte.chemin ?? `/api/${this.serveur.routeMonCompte.adresse.replace(/^\/+/, '')}`)) return this.monCompte(c);
    const comptes = this.serveur.routeComptes;
    if (comptes) {
      const base = comptes.chemin ?? `/api/${comptes.adresse.replace(/^\/+/, '')}`;
      if (chemin === base || chemin.startsWith(`${base}/`)) return this.routeComptes(c, chemin.slice(base.length).split('/').filter(Boolean));
    }
    return rep(404, { erreur: "cette adresse n'existe pas sur ce serveur" });
  }

  /** Les gardes : null si la personne passe, sinon la réponse de refus. `ouverte` : une règle « si » décide ensuite fiche par fiche. */
  private garde(qui: QuiPeut | null, c: ContexteRequete, ouverte = false): Reponse | null {
    if (qui === null) return ouverte ? this.garde('connecte', c) : rep(403, { erreur: "cette action n'est permise à personne" });
    if (qui === 'tout_le_monde') return null;
    if (!c.moi) return rep(401, { erreur: 'connectez-vous pour continuer' });
    if (ouverte || qui === 'connecte') return null;
    if (qui === 'admin') return c.moi.role === 'admin' ? null : rep(403, { erreur: 'cette action est réservée à un admin' });
    return c.moi.role === 'admin' || qui.slice(5).split(',').includes(c.moi.role) ? null : rep(403, { erreur: "cette action n'est pas permise à votre rôle" });
  }
  private csrf(c: ContexteRequete): Reponse | null {
    if (c.requete.methode === 'GET' || c.requete.methode === 'HEAD' || c.parJeton) return null;
    const attendu = c.cookies.astratra_csrf;
    return attendu && c.requete.entetes['x-csrf-token'] === attendu ? null : rep(403, { erreur: 'jeton CSRF manquant ou invalide : rechargez la page' });
  }

  private separation(donnee: Donnee): Separation | null {
    return donnee.par ? { champ: camel(donnee.par), parCompte: donnee.par === 'compte' } : null;
  }
  private regles(route: Route, action: Action): RegleAcces[] | undefined {
    const conditions = route.conditions?.[action] ?? [];
    if (conditions.length === 0) return undefined;
    const libre = route.droits[action];
    return [...(libre ? [{ roles: rolesDe(libre) }] : []), ...conditions.map(regleDeCondition)];
  }
  private estSeparee(donnee: Donnee, route: Route): boolean {
    return donnee.par !== undefined || Object.values(route.conditions ?? {}).some((cond) => cond.length > 0);
  }

  /** Ce que les fichiers des données occupent en mémoire, en octets. */
  octetsDesFichiers(): number {
    let total = 0;
    for (const octets of this.fichiers.values()) total += octets.length;
    return total;
  }
  private oublierFichier(valeur: unknown): void {
    const cle = (valeur as Partial<FichierRange> | null | undefined)?.cle;
    if (typeof cle === 'string') this.fichiers.delete(cle);
  }

  /**
   * Une route dont la donnée a un champ fichier : le formulaire multipart à la création, GET /:id/<champ>, l'effacement
   * avec la fiche, et chaque réponse sans la clé de rangement. Le reste est celui de toute route.
   */
  private async route(c: ContexteRequete, route: Route, reste: string[]): Promise<Reponse> {
    const donnee = this.donnee(route.donnee);
    // « les N plus proches » : pas de service de plongements dans la machine.
    if (c.requete.methode === 'GET' && reste.length === 1 && reste[0] === 'proches' && donnee.champs.some((x) => x.sens)) return rep(501, { erreur: SENS_INDISPONIBLE });
    const champ = champFichier(donnee);
    if (!champ) return this.routeDesFiches(c, route, reste);
    const regle = JSON.parse(regleFichier(champ)) as { champ: string; extensions: string[]; octets: number };
    const nom = regle.champ;
    const base = `/api/${route.adresse.replace(/^\/+/, '')}`;
    const { methode } = c.requete;
    if (methode === 'GET' && reste.length === 2 && reste[1] === nom) {
      // La fiche, avec les gardes et la séparation de sa lecture ; puis son fichier.
      const lue = await this.routeDesFiches(c, route, [reste[0]!]);
      if (lue.statut !== 200) return lue;
      const fichier = (lue.json as Record<string, unknown>)[nom] as FichierRange | undefined;
      const octets = fichier ? this.fichiers.get(fichier.cle) : undefined;
      if (!fichier || !octets) return rep(404, { erreur: "cette fiche n'a pas de fichier" });
      const servi = servir(fichier, octets, c.requete.entetes.range);
      return { statut: servi.statut, entetes: servi.entetes, ...(servi.octets ? { octets: new Uint8Array(servi.octets) } : {}) };
    }
    if (methode === 'GET' && reste.length === 4 && reste[1] === nom && reste[2] === 'pages') {
      // Une page d'une archive d'images (CBZ, EPUB), avec les mêmes droits que la fiche.
      const lue = await this.routeDesFiches(c, route, [reste[0]!]);
      if (lue.statut !== 200) return lue;
      const fichier = (lue.json as Record<string, unknown>)[nom] as FichierRange | undefined;
      const octets = fichier ? this.fichiers.get(fichier.cle) : undefined;
      if (!fichier || !octets) return rep(404, { erreur: "cette fiche n'a pas de fichier" });
      const page = await servirPage(fichier, octets, reste[3]!);
      if (page.erreur !== undefined) return rep(404, { erreur: page.erreur }, page.entetes);
      return { statut: page.statut, entetes: page.entetes, octets: new Uint8Array(page.octets!) };
    }
    let recu: { fichier: FichierRange; octets: Buffer } | undefined;
    if (methode === 'POST' && reste.length === 0) {
      const conditions = (route.conditions?.creer ?? []).length > 0;
      const refus = this.garde(route.droits.creer, c, conditions) ?? (route.droits.creer === null && !conditions ? null : this.csrf(c));
      if (refus) return refus;
      const typeContenu = c.requete.entetes['content-type'] ?? '';
      if (!/^multipart\/form-data\b/i.test(typeContenu) || !c.requete.brut) {
        return rep(400, { erreur: `le champ « ${nom} » est un fichier : envoyez la fiche en formulaire (multipart/form-data), avec le fichier sous le nom « ${nom} »` });
      }
      const formulaire = lireFormulaire(c.requete.brut, typeContenu);
      if (!formulaire) return rep(400, { erreur: 'le formulaire envoyé est mal formé' });
      if (formulaire.fichiers.length > 1 || formulaire.fichiers.some((f) => f.champ !== nom)) return rep(400, { erreur: `ce formulaire n'attend qu'un fichier, sous le nom « ${nom} »` });
      const [envoye] = formulaire.fichiers;
      if (!envoye) return rep(400, { erreur: `le champ « ${nom} » manque : choisissez un fichier` });
      const extension = extensionDe(envoye.nom);
      if (!regle.extensions.includes(extension)) return rep(415, { erreur: `« ${nomPropre(envoye.nom)} » n'est pas accepté : le champ « ${nom} » accepte ${regle.extensions.join(', ')}` });
      if (envoye.octets.length > regle.octets) return rep(413, { erreur: `ce fichier dépasse ${ecrireTaille(regle.octets)}` });
      if (this.octetsDesFichiers() + envoye.octets.length > LIMITE_FICHIERS_MACHINE) {
        return rep(413, { erreur: `la machine garde au plus ${ecrireTaille(LIMITE_FICHIERS_MACHINE)} de fichiers en mémoire : supprimez-en, ou relancez-la` });
      }
      const schema = this.schema(donnee);
      const corps = Object.fromEntries(Object.entries(formulaire.champs).map(([cle, texte]) => [cle, lireChamp(Object.hasOwn(schema, cle) ? schema[cle] : undefined, texte)]));
      // Une archive d'images (CBZ, EPUB) : son index, comme le serveur produit ; illisible ou piégée, pas de pages.
      const archive = await indexer(envoye.octets, extension);
      recu = { fichier: { nom: nomPropre(envoye.nom), type: typeDeLExtension(extension), taille: envoye.octets.length, cle: nouvelleCle(), ...(archive.length > 0 ? { archive } : {}) }, octets: envoye.octets };
      c = { ...c, requete: { ...c.requete, corps }, fichierRecu: { champ: nom, fichier: recu.fichier } };
    }
    const avant = methode === 'DELETE' && reste.length === 1 ? this.stock(route.donnee).trouver(reste[0]!) : null;
    const reponse = await this.routeDesFiches(c, route, reste);
    // Le fichier n'est gardé qu'une fois la fiche créée ; il part avec elle.
    if (recu && reponse.statut === 201) this.fichiers.set(recu.fichier.cle, recu.octets);
    if (avant && reponse.statut === 204) this.oublierFichier(avant[nom]);
    if (reponse.json !== undefined) reponse.json = presenter(reponse.json, base, nom);
    return reponse;
  }

  private async routeDesFiches(c: ContexteRequete, route: Route, reste: string[]): Promise<Reponse> {
    const methode = c.requete.methode;
    const donnee = this.donnee(route.donnee);
    const stock = this.stock(route.donnee);
    const schema = this.schema(donnee);
    const separee = this.estSeparee(donnee, route);
    const sep = this.separation(donnee);
    const conditions = (a: Action) => (route.conditions?.[a] ?? []).length > 0;
    const gardeDe = (a: Action) => this.garde(route.droits[a], c, conditions(a));
    const portee = (a: Action): Portee | null => (separee ? porteeDe(c.moi, sep, this.regles(route, a)) : { egal: {} });
    const visible = (a: Action, id: string): { fiche: Enregistrement } | Reponse => {
      const p = portee(a);
      if (!p) return rep(403, { erreur: REFUS_FICHES });
      const fiche = stock.trouver(id);
      if (!fiche || (separee && !dansPortee(fiche, p))) return rep(404, { erreur: introuvable(route.donnee) });
      return { fiche };
    };
    const filtreCsrf = (a: Action) => (route.droits[a] === null && !conditions(a) ? null : this.csrf(c));
    const [premier, deuxieme, troisieme] = reste;

    if (methode === 'GET') {
      if (reste.length === 0) {
        const refus = gardeDe('lire');
        if (refus) return refus;
        const p = portee('lire');
        if (!p) return rep(403, { erreur: REFUS_FICHES });
        const filtres = lireFiltres(schema, c.requete.requete);
        const lignes = filtres ? (separee ? this.listerDans(stock, filtres, p) : stock.lister(filtres)) : [];
        return rep(200, lignes, { 'cache-control': route.droits.lire === 'tout_le_monde' ? 'public, max-age=30, stale-while-revalidate=300' : 'private, no-store' });
      }
      if (premier === 'direct' && route.direct && reste.length === 1) {
        const refus = gardeDe('lire');
        if (refus) return refus;
        const p = portee('lire');
        if (!p) return rep(403, { erreur: REFUS_FICHES });
        const groupe = sep ? p.egal[sep.champ] : undefined;
        return { statut: 200, entetes: { 'content-type': 'text/event-stream', 'cache-control': 'no-store' }, direct: this.ecouter(groupe ? `${route.donnee}|${groupe}` : route.donnee) };
      }
      const resume = reste.length === 1 ? (route.resumes ?? []).find((r) => slug(r.nom) === premier) : undefined;
      if (resume) {
        const refus = this.garde(resume.qui, c);
        if (refus) return refus;
        const p = separee ? porteeDe(c.moi, sep, undefined) : { egal: {} };
        if (!p) return rep(403, { erreur: REFUS_FICHES });
        const lignes = this.lecture(route.donnee, resume.filtres, { fiches: new Map(), locaux: new Map(), travail: nouveauTravail(), moi: c.moi }, p.egal);
        const calculs = resume.calculs.map((x) => ({ nom: camel(x.nom), operation: x.operation, ...(x.champ !== undefined ? { champ: camel(x.champ) } : {}) }));
        return rep(200, resumer(lignes, calculs, resume.regroupePar !== undefined ? camel(resume.regroupePar) : undefined), { 'cache-control': 'private, no-store' });
      }
      if ((premier === 'documents' && troisieme === 'bon') || (reste.length === 2 && deuxieme === 'bon')) {
        const refus = this.garde(route.droits.lireUn ?? route.droits.lire, c, conditions('lire') && route.droits.lireUn === undefined);
        return refus ?? rep(501, { erreur: "la machine ne produit pas de PDF : ce bon n'est pas disponible ici" });
      }
      if (reste.length === 1) {
        const refus = this.garde(route.droits.lireUn ?? route.droits.lire, c, conditions('lire') && route.droits.lireUn === undefined);
        if (refus) return refus;
        const v = visible('lire', premier);
        return 'fiche' in v ? rep(200, v.fiche, { 'cache-control': 'private, no-store' }) : v;
      }
    }

    if (methode === 'POST' && reste.length === 0) {
      const refus = gardeDe('creer') ?? filtreCsrf('creer');
      return refus ?? this.creer(c, route, donnee);
    }
    if (methode === 'POST' && premier === 'payer' && reste.length === 3) {
      const refus = this.garde(route.droits.lireUn ?? route.droits.lire, c, conditions('lire') && route.droits.lireUn === undefined) ?? this.csrf(c);
      return refus ?? rep(501, { erreur: "la machine ne simule pas les paiements : rien n'a été payé. Le panneau /__machine permet de marquer la fiche « payée » à la main." });
    }
    if (methode === 'PATCH' && premier === 'faire' && reste.length === 3) {
      const action = (route.actions ?? []).find((a) => slug(a.nom) === deuxieme);
      if (action) return this.faire(c, route, donnee, action, troisieme);
    }
    if ((methode === 'PATCH' || methode === 'DELETE') && reste.length === 1) {
      const action = methode === 'PATCH' ? 'modifier' : 'supprimer';
      const refus = gardeDe(action) ?? filtreCsrf(action);
      if (refus) return refus;
      const travail = nouveauTravail();
      const faire = async (): Promise<Reponse> => {
        const v = visible(action, premier);
        if (!('fiche' in v)) return v;
        if (action === 'supprimer') {
          stock.supprimer(premier);
          this.annoncerEcriture(route.donnee, donnee, v.fiche);
          return { statut: 204, entetes: {} };
        }
        const envoi = verifierEnvoi(schema, c.requete.corps, false, this.reglesEnvoi(donnee, route, c.moi?.role === 'admin'));
        if ('erreur' in envoi) return rep(400, { erreur: envoi.erreur });
        if (route.apresModification && Object.keys(envoi.valeur).length === 0) return rep(400, { erreur: refusModificationVide(donnee) });
        const borne = this.plafondsModifies(donnee, v.fiche, envoi.valeur, c.moi);
        if (borne) return rep(400, { erreur: borne });
        const calcul = this.calculsModifies(donnee, v.fiche, envoi.valeur, c.moi);
        if (calcul) return rep(calcul.statut, { erreur: calcul.erreur });
        const modifie = stock.modifier(premier, envoi.valeur)!;
        if (!route.apresModification) {
          this.annoncerEcriture(route.donnee, donnee, modifie);
          return rep(200, modifie);
        }
        await this.jouer(route.apresModification, { fiches: new Map([[route.donnee, modifie]]), locaux: new Map(), travail, moi: c.moi, groupeImpose: donnee.par ? { champ: donnee.par, fiche: modifie } : undefined });
        noter(travail, route.donnee, donnee.par ? modifie[camel(donnee.par)] : undefined);
        return rep(200, modifie);
      };
      // « quand … est modifie » : la modification et ce que le bloc écrit, tout ou rien.
      if (action === 'supprimer' || !route.apresModification) return this.transactions.enFile(faire);
      const reponse = await this.transactions.executer(faire);
      if (reponse.statut === 200) this.terminer(travail);
      return reponse;
    }
    return rep(404, { erreur: "cette adresse n'existe pas sur ce serveur" });
  }

  private listerDans(stock: Stockage, filtres: Filtres, portee: Portee): Enregistrement[] {
    const base: Filtres = { ...filtres, egal: { ...filtres.egal, ...portee.egal } };
    if (!portee.test) return stock.lister(base);
    const { limite, depuis, ...sans } = base;
    const vues = stock.lister(sans).filter(portee.test);
    const debut = depuis ?? 0;
    return limite === undefined ? vues.slice(debut) : vues.slice(debut, debut + limite);
  }
  private annoncerEcriture(nom: string, donnee: Donnee, fiche: Record<string, unknown>): void {
    const travail = nouveauTravail();
    noter(travail, nom, donnee.par ? fiche[camel(donnee.par)] : undefined);
    this.terminer(travail);
  }

  private async creer(c: ContexteRequete, route: Route, donnee: Donnee): Promise<Reponse> {
    const stock = this.stock(route.donnee);
    const schema = this.schema(donnee);
    const separee = this.estSeparee(donnee, route);
    const sep = this.separation(donnee);
    const portee = separee ? porteeDe(c.moi, sep, this.regles(route, 'creer')) : { egal: {} };
    if (!portee) return rep(403, { erreur: REFUS_FICHES });
    let corps = c.requete.corps;
    let groupe: string | undefined;
    if (separee && donnee.par !== undefined && sep) {
      const impose = portee.egal[sep.champ];
      if (impose !== undefined) groupe = impose;
      else if (sep.parCompte) groupe = c.moi!.id;
      else {
        const brut = (corps && typeof corps === 'object' ? corps : {}) as Record<string, unknown>;
        const demande = brut[sep.champ] ?? c.moi![sep.champ];
        if (corps && typeof corps === 'object') corps = Object.fromEntries(Object.entries(brut).filter(([k]) => k !== sep.champ));
        if (typeof demande !== 'string' || demande === '') return rep(400, { erreur: `précisez « ${sep.champ} »` });
        groupe = demande;
      }
    }
    const envoi = verifierEnvoi(schema, corps, true, this.reglesEnvoi(donnee, route));
    if ('erreur' in envoi) return rep(400, { erreur: envoi.erreur });
    let recue = envoi.valeur;
    // « fichier : fichier » : le fichier reçu dans le formulaire, déjà vérifié.
    if (c.fichierRecu) recue[c.fichierRecu.champ] = c.fichierRecu.fichier;
    if (this.aCompleter(donnee)) {
      const complete = await this.completer(donnee, recue, this.cercles(donnee, c.moi, groupe));
      if ('erreur' in complete) return rep(400, { erreur: complete.erreur });
      recue = complete.valeur;
    }
    if (groupe !== undefined && sep) recue[sep.champ] = groupe;
    for (const champ of donnee.champs) if (champ.regle?.genre === 'auteur') recue[camel(champ.nom)] = c.moi?.id;
    if (separee && portee.test && !portee.test(recue)) return rep(403, { erreur: REFUS_FICHES });
    const travail = nouveauTravail();
    const creerFiches = async () => {
      // En présence d’un corps, la transaction peut aussi annuler les écritures des instructions.
      const creees: [string, string][] = [];
      try {
        for (const creation of route.creations ?? []) {
          const liee = this.donnee(creation.donnee);
          const valeurs: Record<string, unknown> = Object.fromEntries(creation.valeurs.map((v) => [camel(v.champ), valeurLiee(v.valeur, recue)]));
          if (groupe !== undefined && liee.par !== undefined) valeurs[camel(liee.par)] = groupe;
          const complete = this.aCompleter(liee) ? await this.completer(liee, valeurs, this.cercles(liee, c.moi, groupe)) : { valeur: valeurs };
          if ('erreur' in complete) throw new Refus(complete.erreur);
          const creee = this.stock(creation.donnee).creer(complete.valeur);
          creees.push([creation.donnee, creee.id]);
          if (creation.dans !== undefined) recue[camel(creation.dans)] = creee.id;
        }
        const cree = stock.creer(recue);
        if (route.apresCreation) await this.jouer(route.apresCreation, {
          fiches: new Map([[route.donnee, cree]]), locaux: new Map(), travail, moi: c.moi,
          groupeImpose: donnee.par ? { champ: donnee.par, fiche: cree } : undefined,
        });
        return cree;
      } catch (erreur) {
        if (!route.apresCreation) for (const [d, id] of creees.reverse()) this.stock(d).supprimer(id);
        throw erreur;
      }
    };
    const cree = await (route.apresCreation ? this.transactions.executer(creerFiches) : this.transactions.enFile(creerFiches));
    noter(travail, route.donnee, groupe);
    for (const e of route.envois ?? []) {
      const morceaux = (m: typeof e.sujet) => m.map((p) => ('texte' in p ? p.texte : enTexte(cree[camel(p.champ)]))).join('');
      const a = e.destinataire.genre === 'admins' ? this.adressesDesAdmins() : [e.destinataire.genre === 'adresse' ? e.destinataire.adresse : enTexte(cree[camel(e.destinataire.champ)])];
      const sujet = morceaux(e.sujet);
      const texte = morceaux(e.texte);
      travail.apres.push(() => { for (const adresse of a) this.captee({ genre: 'email', a: adresse, sujet, texte }); });
    }
    for (const n of route.notifications ?? []) await this.instruction(n, { fiches: new Map([[route.donnee, cree]]), locaux: new Map(), travail });
    this.terminer(travail);
    return rep(201, cree);
  }

  private async faire(c: ContexteRequete, route: Route, donnee: Donnee, action: NonNullable<Route['actions']>[number], id: string): Promise<Reponse> {
    const refus = this.garde(action.qui, c) ?? this.csrf(c);
    if (refus) return refus;
    const sep = this.separation(donnee);
    const portee = donnee.par ? porteeDe(c.moi, sep, undefined) : { egal: {} };
    if (!portee) return rep(403, { erreur: REFUS_FICHES });
    const locaux = new Map<string, unknown>();
    if (action.parametres?.length) {
      const entrees = verifierEnvoi(Object.fromEntries(action.parametres.map((p) => [camel(p.nom), schemaDe(p.type)])), c.requete.corps, true);
      if ('erreur' in entrees) return rep(400, { erreur: entrees.erreur });
      for (const p of action.parametres) locaux.set(camel(p.nom), entrees.valeur[camel(p.nom)]);
    }
    const travail = nouveauTravail();
    try {
      const resultat = await this.transactions.executer(async () => {
        const fiche = this.stock(route.donnee).trouver(id);
        if (!fiche || (donnee.par && !dansPortee(fiche, portee))) return null;
        const copie = { ...fiche };
        await this.jouer(action.corps, { fiches: new Map([[route.donnee, copie]]), locaux, travail, moi: c.moi, groupeImpose: donnee.par ? { champ: donnee.par, fiche: copie } : undefined });
        return copie;
      });
      if (!resultat) return rep(404, { erreur: introuvable(route.donnee) });
      this.terminer(travail);
      return rep(200, resultat);
    } catch (erreur) {
      if (erreur instanceof Refus) return rep(400, { erreur: erreur.message });
      throw erreur;
    }
  }

  // ─── Les comptes et la session ────────────────────────────────────────────

  private publique(compte: Compte): Record<string, unknown> {
    const { passwordHash: _secret, ...reste } = compte;
    return reste;
  }
  private liste(compte: Compte): Record<string, unknown> {
    const roles = this.serveur.roles ?? [];
    return {
      id: compte.id,
      email: compte.email,
      role: compte.role === 'admin' ? 'admin' : roles.includes(compte.role) ? compte.role : 'membre',
      statut: compte.invitation === true ? 'invite' : 'actif',
      ...Object.fromEntries((this.serveur.champsCompte ?? []).map((champ) => [camel(champ.nom), compte[camel(champ.nom)] ?? null])),
    };
  }
  private cookiesDeSession(session: SessionOuverte): string[] {
    const duree = Math.floor(DUREES.renouvellement / 1000);
    return [`astratra_session=${session.jeton}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${duree}`, `humalis_renouvellement=${session.renouvellement}; Path=/auth; HttpOnly; SameSite=Lax; Max-Age=${duree}`];
  }
  private cookiesEfface(): string[] {
    return ['astratra_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0', 'humalis_renouvellement=; Path=/auth; HttpOnly; SameSite=Lax; Max-Age=0'];
  }
  private lien(page: string | undefined, jeton: string): string {
    // « invitations vers "https://…" » : une adresse complète garde son site, comme dans le serveur produit.
    if (page !== undefined && /^https:\/\//i.test(page)) return `${page}#jeton=${jeton}`;
    const chemin = page !== undefined ? (this.options.chemins?.get(page) ?? `/${page}`) : '/';
    return `${this.options.adresse.replace(/\/+$/, '')}${chemin}#jeton=${jeton}`;
  }
  private schemaCompte(): Schema {
    return Object.fromEntries((this.serveur.champsCompte ?? []).map((c) => [camel(c.nom), schemaDe(c.type)]));
  }
  champsDeGroupe(): string[] {
    return [...new Set(this.serveur.donnees.flatMap((d) => (d.par && d.par !== 'compte' ? [camel(d.par)] : [])))];
  }
  private dansLeGroupe(moi: Compte, compte: Compte): boolean {
    // Un membre sans groupe n'en a aucun : il ne voit pas les autres comptes sans groupe.
    return moi.role === 'admin' || (compte.role !== 'admin' && this.champsDeGroupe().every((champ) => typeof moi[champ] === 'string' && moi[champ] !== '' && moi[champ] === compte[champ]));
  }

  private async auth(c: ContexteRequete, chemin: string): Promise<Reponse> {
    const { methode, corps } = c.requete;
    const entree = (corps && typeof corps === 'object' ? corps : {}) as Record<string, unknown>;
    if (methode !== 'GET' && methode !== 'HEAD') {
      const refus = this.csrf(c);
      if (refus) return refus;
    }
    const cookies = lireCookies(c.requete.entetes.cookie);
    if (chemin === '/me' && methode === 'GET') return c.moi ? rep(200, { data: this.publique(c.moi) }, { 'cache-control': 'private, no-store' }) : rep(401, { erreur: 'connectez-vous pour continuer' });
    if (chemin === '/login' && methode === 'POST') {
      const email = typeof entree.email === 'string' ? entree.email : '';
      if (this.comptes.tropDEssais(email.trim().toLowerCase())) return rep(429, { erreur: 'trop de tentatives de connexion' });
      const session = typeof entree.password === 'string' ? await this.comptes.connecter(email, entree.password) : undefined;
      if (!session) return rep(401, { erreur: 'identifiants invalides' });
      // « double authentification » : le mot de passe juste ne suffit pas, le code suit ; pas de session encore.
      if (this.securite?.aLeCode(session.compte.id)) {
        this.comptes.fermer(session.renouvellement, session.jeton);
        return rep(200, { message: 'Second factor required', data: { etape: 'code', jeton: this.securite.etape(session.compte.id) } });
      }
      return rep(200, { data: { token: session.jeton, user: this.publique(session.compte) } }, { 'set-cookie': this.cookiesDeSession(session) });
    }
    if (chemin === '/refresh' && methode === 'POST') {
      const resultat = this.comptes.renouveler(cookies.humalis_renouvellement);
      if (resultat === 'refuse') return rep(401, { erreur: 'la session a expiré' }, { 'set-cookie': this.cookiesEfface() });
      return rep(200, { data: { token: resultat.jeton } }, { 'set-cookie': this.cookiesDeSession(resultat) });
    }
    if (chemin === '/logout' && methode === 'POST') {
      this.comptes.fermer(cookies.humalis_renouvellement, c.jeton);
      return rep(200, { data: { deconnecte: true } }, { 'set-cookie': this.cookiesEfface() });
    }
    if (chemin === '/mot-de-passe' && methode === 'POST') {
      if (!c.moi) return rep(401, { erreur: 'connectez-vous pour continuer' });
      if (typeof entree.actuel !== 'string' || typeof entree.nouveau !== 'string' || !(await verifierMotDePasse(entree.actuel, c.moi.passwordHash))) return rep(400, { erreur: 'le mot de passe actuel est incorrect' });
      if (!motDePasseSolide(entree.nouveau)) return rep(400, { erreur: MOT_DE_PASSE_FAIBLE });
      this.comptes.fermerTout(c.moi.id, this.comptes.familleDe(cookies.humalis_renouvellement));
      this.comptes.modifier(c.moi.id, { passwordHash: await hacher(entree.nouveau) });
      return rep(200, { data: { change: true } });
    }
    if (chemin === '/forgot-password' && methode === 'POST') {
      const compte = typeof entree.email === 'string' ? this.comptes.parEmail(entree.email) : undefined;
      if (compte && !estFerme(compte) && this.serveur.motDePasseOublie !== undefined) {
        const lien = this.lien(this.serveur.motDePasseOublie, this.comptes.creerLien(compte.id, 'oubli'));
        this.captee({ genre: 'email', a: compte.email, sujet: `Votre mot de passe ${this.serveur.nom}`, texte: 'Ouvrez ce lien pour choisir un nouveau mot de passe (valable une heure, usage unique).', lien });
      }
      return rep(200, { data: { envoye: true } });
    }
    if (chemin === '/reset-password' && methode === 'POST') {
      if (!motDePasseSolide(entree.password)) return rep(400, { erreur: MOT_DE_PASSE_FAIBLE });
      const compte = typeof entree.token === 'string' ? await this.comptes.consommerLien(entree.token, entree.password) : undefined;
      return compte ? rep(200, { data: { change: true } }) : rep(400, { erreur: "ce lien n'est plus valable" });
    }
    if (chemin === '/suppression-compte' && methode === 'POST' && this.serveur.routeMonCompte?.supprimer) return this.supprimerMonCompte(c, entree);
    if (chemin === '/invitations' && methode === 'POST' && this.serveur.invitations !== undefined) return this.inviter(c, entree);
    if (chemin === '/inscription' && methode === 'POST' && this.serveur.inscriptionLibre) return this.inscrire(entree);
    if (chemin === '/confirmation' && methode === 'POST' && this.serveur.inscriptionLibre) {
      const jeton = entree.jeton;
      const compte = typeof jeton === 'string' && /^[0-9a-f]{64}$/.test(jeton) ? this.comptes.confirmer(jeton) : undefined;
      return compte ? rep(200, { confirme: true }) : rep(400, { erreur: "ce lien de confirmation n'est plus valable : inscrivez-vous de nouveau" });
    }
    const comptes = /^\/comptes\/([^/]+)\/(role|champs)$/.exec(chemin);
    if (comptes && methode === 'POST') return this.changerCompte(c, comptes[1], comptes[2] as 'role' | 'champs', entree);
    if ((chemin === '/google' && this.serveur.connexionGoogle) || (chemin === '/apple' && this.serveur.connexionApple)) {
      return methode === 'GET' ? rep(200, { clientId: null }) : rep(503, { erreur: `la connexion avec ${chemin === '/google' ? 'Google' : 'Apple'} n'est pas réglée dans la machine` });
    }
    // Les clés d'accès (WebAuthn) et le code à six chiffres, sur le contrat du serveur produit.
    if (this.securite && ((chemin.startsWith('/cle-acces') && this.serveur.connexionCleAcces) || (chemin.startsWith('/double') && this.serveur.doubleAuthentification))) {
      return this.routeSecurite(c, this.securite, chemin, methode, entree);
    }
    if (chemin === '/ia' && this.serveur.droitIa) return rep(501, { erreur: "la machine n'a pas de modèle d'IA : cette demande n'est pas disponible ici" });
    if (chemin.startsWith('/mcp') && this.serveur.routesMcp?.length) return rep(501, { erreur: 'la machine ne sert pas de route MCP : compilez le serveur pour activer les outils MCP' });
    if (chemin === '/appareils/cle') return rep(200, { cle: null });
    if (chemin === '/appareils' || chemin === '/activites') return rep(501, { erreur: "la machine ne pousse pas de notifications : cet appareil n'a pas été inscrit" });
    if (chemin.startsWith('/cles')) return rep(503, { erreur: "le coffre des clés n'est pas ouvert dans la machine" });
    return rep(404, { erreur: "cette adresse n'existe pas sur ce serveur" });
  }

  /**
   * « inscription libre » : comme le serveur produit. La même réponse que l'adresse soit nouvelle, inscrite ou en
   * attente ; le rôle est celui de la phrase ; un e-mail toutes les dix minutes au plus pour une adresse ; une
   * inscription jamais confirmée est vidée au bout de sept jours. L'e-mail est capté dans la boîte de la machine.
   */
  private async inscrire(corps: Record<string, unknown>): Promise<Reponse> {
    const inscription = this.serveur.inscriptionLibre!;
    const adresse = typeof corps.email === 'string' ? corps.email.trim().toLowerCase() : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adresse) || adresse.length > 254) return rep(400, { erreur: "cette adresse e-mail n'est pas valable" });
    if (!motDePasseSolide(corps.motDePasse) || corps.motDePasse.length > 200) return rep(400, { erreur: MOT_DE_PASSE_FAIBLE });
    const envoi = verifierEnvoi(this.schemaCompte(), corps.champs ?? {}, false);
    if ('erreur' in envoi) return rep(400, { erreur: envoi.erreur });
    const maintenant = this.maintenant();
    for (const compte of [...this.comptes.comptes.values()]) {
      if (enAttente(compte) && (compte.inscription as number) <= maintenant - 7 * 24 * 60 * 60_000) this.viderLeCompte(compte.id);
    }
    const passwordHash = await hacher(corps.motDePasse);
    for (const [cle, moment] of this.derniersLiens) if (moment <= maintenant - 10 * 60_000) this.derniersLiens.delete(cle);
    if (this.derniersLiens.has(adresse)) return rep(200, { envoye: true });
    this.derniersLiens.set(adresse, maintenant);
    const existant = this.comptes.parEmail(adresse);
    if (existant && !enAttente(existant)) {
      if (!estFerme(existant) && existant.invitation !== true) {
        this.captee({ genre: 'email', a: adresse, sujet: `Votre compte ${this.serveur.nom}`, texte: "Quelqu'un a voulu créer un compte avec cette adresse, qui a déjà un compte : rien n'a changé." });
      }
      return rep(200, { envoye: true });
    }
    const role = inscription.role === 'membre' ? 'user' : inscription.role;
    const valeurs = { role, invitation: true, inscription: maintenant, passwordHash, ...envoi.valeur };
    const compte = this.comptes.modifier(existant?.id ?? (await this.comptes.creer(adresse, role, null)).id, valeurs)!;
    const lien = this.lien(inscription.page, this.comptes.creerLien(compte.id, 'confirmation'));
    this.captee({ genre: 'email', a: adresse, sujet: `Confirmez votre adresse : ${this.serveur.nom}`, texte: 'Ouvrez ce lien pour confirmer votre adresse (valable 24 heures, usage unique).', lien });
    return rep(200, { envoye: true });
  }

  /** Vidé sur place, comme « supprimer mon compte » : plus d'adresse, de mot de passe, de champ, de lien ni de session. */
  private viderLeCompte(id: string): void {
    const vides = Object.fromEntries([...(this.serveur.champsCompte ?? []).map((x) => camel(x.nom)), ...this.champsDeGroupe()].map((champ) => [champ, null]));
    this.comptes.modifier(id, { ...vides, email: `supprime-${id}@supprime.invalid`, role: ROLE_SUPPRIME, invitation: false, inscription: null, passwordHash: null, googleSubject: null, appleSubject: null });
    this.comptes.fermerTout(id);
    this.comptes.oublierLiens(id);
    this.securite?.oublier(id);
  }

  private async inviter(c: ContexteRequete, corps: Record<string, unknown>): Promise<Reponse> {
    const refus = this.garde(this.serveur.routeComptes?.droits.creer ?? 'admin', c);
    if (refus) return refus;
    const moi = c.moi!;
    const envoi = verifierEnvoi(this.schemaCompte(), corps.champs ?? {}, false);
    if ('erreur' in envoi) return rep(400, { erreur: envoi.erreur });
    const adresse = typeof corps.email === 'string' ? corps.email.trim().toLowerCase() : '';
    const roles = this.serveur.roles ?? [];
    const role = corps.role === 'admin' ? 'admin' : typeof corps.role === 'string' && roles.includes(corps.role) ? corps.role : 'user';
    if (role === 'admin' && moi.role !== 'admin') return rep(403, { erreur: 'seul un admin peut inviter un admin' });
    const groupes: Record<string, string> = {};
    const demandes = (corps.groupes ?? {}) as Record<string, unknown>;
    for (const champ of this.champsDeGroupe()) {
      const valeur = moi.role === 'admin' ? demandes[champ] : moi[champ];
      if (typeof valeur === 'string' && valeur !== '') groupes[champ] = valeur;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adresse)) return rep(400, { erreur: "cette adresse e-mail n'est pas valable" });
    const existant = this.comptes.parEmail(adresse);
    if (existant && existant.role !== ROLE_RETIRE && existant.invitation !== true) return rep(200, { envoye: true });
    const compte = existant ? this.comptes.modifier(existant.id, { role, invitation: true, ...groupes, ...envoi.valeur })! : await this.comptes.creer(adresse, role, null, { invitation: true, ...groupes, ...envoi.valeur });
    const lien = this.lien(this.serveur.invitations, this.comptes.creerLien(compte.id, 'invitation'));
    this.captee({ genre: 'email', a: adresse, sujet: `Invitation : ${this.serveur.nom}`, texte: 'Ouvrez ce lien pour choisir votre mot de passe (valable sept jours, usage unique).', lien });
    return rep(200, { envoye: true });
  }

  private changerCompte(c: ContexteRequete, id: string, quoi: 'role' | 'champs', corps: Record<string, unknown>): Reponse {
    if (quoi === 'role' && this.serveur.changeDeRole) {
      const refus = this.garde('admin', c);
      if (refus) return refus;
      const roles = this.serveur.roles ?? [];
      const demande = corps.role;
      const role = demande === 'admin' ? 'admin' : demande === 'membre' ? 'user' : typeof demande === 'string' && roles.includes(demande) ? demande : null;
      if (role === null) return rep(400, { erreur: "ce rôle n'existe pas" });
      if (c.moi!.id === id) return rep(400, { erreur: 'vous ne pouvez pas changer votre propre rôle' });
      if (!this.comptes.actif(id)) return rep(404, { erreur: "ce compte n'existe pas" });
      this.comptes.modifier(id, { role });
      return rep(200, { id, role: demande });
    }
    if (quoi === 'champs' && this.serveur.changeDeCompte) {
      const refus = this.garde(this.serveur.routeComptes?.droits.modifier ?? 'admin', c);
      if (refus) return refus;
      const envoi = verifierEnvoi(this.schemaCompte(), corps, false);
      if ('erreur' in envoi) return rep(400, { erreur: envoi.erreur });
      const compte = this.comptes.actif(id);
      if (!compte || !this.dansLeGroupe(c.moi!, compte)) return rep(404, { erreur: "ce compte n'existe pas" });
      this.comptes.modifier(id, envoi.valeur);
      return rep(200, { id });
    }
    return rep(404, { erreur: "cette adresse n'existe pas sur ce serveur" });
  }

  /**
   * « connecte peut supprimer son compte », comme le serveur produit : son propre compte seulement, le mot de passe
   * redemandé s'il existe, jamais le dernier admin. Les fiches changent toutes ensemble, puis le compte est vidé.
   */
  /** /auth/double… et /auth/cle-acces… : un refus devient sa réponse, comme sur le serveur produit. */
  private async routeSecurite(c: ContexteRequete, securite: SecuriteMachine, chemin: string, methode: string, entree: Record<string, unknown>): Promise<Reponse> {
    const session = (compte: Compte) => {
      const ouverte = this.comptes.ouvrirPour(compte);
      if (!ouverte) return rep(401, { erreur: 'ce compte ne peut pas se connecter' });
      return rep(200, { message: 'Login successful', data: { token: ouverte.jeton, user: this.publique(ouverte.compte) } }, { 'set-cookie': this.cookiesDeSession(ouverte) });
    };
    try {
      // Sans session : finir une connexion (le code après le mot de passe, ou une clé d'accès).
      if (chemin === '/double/verifier' && methode === 'POST') {
        const compte = this.comptes.actif(await securite.verifierEtape(entree));
        return compte ? session(compte) : rep(401, { erreur: 'connectez-vous pour continuer' });
      }
      if (chemin === '/cle-acces/connexion/options' && methode === 'POST') return rep(200, securite.optionsConnexion());
      if (chemin === '/cle-acces/connexion/verifier' && methode === 'POST') {
        const compte = this.comptes.actif(await securite.verifierConnexion(entree));
        return compte ? session(compte) : rep(401, { erreur: "cette clé d'accès n'est pas reconnue" });
      }
      const moi = c.moi;
      if (!moi) return rep(401, { erreur: 'connectez-vous pour continuer' });
      if (chemin === '/double' && methode === 'GET') return rep(200, securite.etatDouble(moi), { 'cache-control': 'private, no-store' });
      if (chemin === '/double/activer' && methode === 'POST') return rep(200, await securite.activer(moi, entree));
      if (chemin === '/double/confirmer' && methode === 'POST') return rep(200, await securite.confirmer(moi, entree));
      if (chemin === '/double/codes' && methode === 'POST') return rep(200, await securite.codesDeSecours(moi, entree));
      if (chemin === '/double/desactiver' && methode === 'POST') {
        await securite.desactiver(moi, entree);
        return rep(204);
      }
      if (chemin === '/cle-acces/inscription/options' && methode === 'POST') return rep(200, await securite.optionsInscription(moi, entree));
      if (chemin === '/cle-acces/inscription/verifier' && methode === 'POST') {
        await securite.verifierInscription(moi, entree);
        return rep(200, { verifie: true });
      }
      if (chemin === '/cle-acces' && methode === 'GET') return rep(200, securite.listerCles(moi.id), { 'cache-control': 'private, no-store' });
      const retrait = /^\/cle-acces\/([^/]+)$/.exec(chemin);
      if (retrait && methode === 'DELETE') return securite.retirerCle(moi.id, decodeURIComponent(retrait[1]!)) ? rep(204) : rep(404, { erreur: "cette clé d'accès n'existe pas" });
      return rep(404, { erreur: "cette adresse n'existe pas sur ce serveur" });
    } catch (erreur) {
      if (erreur instanceof RefusSecurite) return rep(erreur.statut, { erreur: erreur.message, ...erreur.plus });
      if (erreur instanceof SyntaxError || (erreur instanceof Error && /CBOR|COSE|ECDSA|algorithme/.test(erreur.message))) return rep(400, { erreur: "cette clé d'accès n'a pas pu être vérifiée" });
      throw erreur;
    }
  }

  private async supprimerMonCompte(c: ContexteRequete, entree: Record<string, unknown>): Promise<Reponse> {
    const moi = c.moi;
    if (!moi || this.enSuppression.has(moi.id)) return rep(401, { erreur: 'connecte-toi de nouveau' });
    const cle = `suppression:${moi.id}`;
    if (this.comptes.tropDEssais(cle)) return rep(429, { erreur: 'trop de tentatives : réessayez dans quelques minutes' });
    if (typeof moi.passwordHash === 'string' && !(typeof entree.motDePasse === 'string' && (await verifierMotDePasse(entree.motDePasse, moi.passwordHash)))) {
      this.comptes.echec(cle);
      return rep(403, { erreur: 'le mot de passe est incorrect' });
    }
    // Relu après l'attente : une autre demande a pu le supprimer pendant ce temps.
    if (!this.comptes.actif(moi.id) || this.enSuppression.has(moi.id)) return rep(401, { erreur: 'connecte-toi de nouveau' });
    if (moi.role === 'admin' && ![...this.comptes.comptes.values()].some((x) => x.id !== moi.id && x.role === 'admin' && x.invitation !== true)) {
      return rep(409, { erreur: 'le dernier admin ne peut pas supprimer son compte' });
    }
    this.enSuppression.add(moi.id);
    try {
      await this.transactions.executer(() => {
        // Les discussions d'abord, comme le serveur produit : pièces jointes et lectures effacées, messages anonymes et
        // sans pièce, conversations sans son nom.
        const traiter = (nom: string, cherche: string, vides: string[], effacer: boolean, neutres: Record<string, string> = {}) => {
          const stock = this.stockages.get(nom);
          if (!stock) return;
          for (const fiche of stock.lister({ egal: { [cherche]: moi.id } })) {
            if (effacer) stock.supprimer(fiche.id);
            else stock.modifier(fiche.id, { ...Object.fromEntries(vides.map((champ) => [champ, ''])), ...neutres });
          }
        };
        const discussions = (this.serveur.discussions ?? []).map((d) => slugTempsReel(d.nom));
        for (const cle of discussions) {
          traiter(`piece_${cle}`, 'auteur', [], true);
          traiter(`lecture_${cle}`, 'compte', [], true);
          traiter(`ecriture_${cle}`, 'compte', [], true);
          traiter(`message_${cle}`, 'auteur', ['auteur', 'auteurNom', 'piece', 'pieceNom', 'pieceType', 'pieceAdresse'], false);
          traiter(`conversation_${cle}`, 'personne', ['personne'], false, { titre: COMPTE_SUPPRIME });
        }
        // Ses appels (l'autre personne garde sa trace, avec « Compte supprimé » ; un appel en cours s'arrête), sa présence, ses exclusions.
        const appels = this.stockages.get('appel_humalis');
        for (const [cherche, neutres] of [['auteur', { auteur: '', auteurNom: COMPTE_SUPPRIME }], ['appele', { appele: '' }]] as const) {
          for (const fiche of appels?.lister({ egal: { [cherche]: moi.id } }) ?? []) {
            appels!.modifier(fiche.id, { ...neutres, ...(fiche.etat === 'sonne' || fiche.etat === 'en_cours' ? { etat: 'fini' } : {}) });
          }
        }
        traiter('presence_vue', 'compte', [], true);
        traiter('exclusion_salle', 'compte', [], true);
        for (const donnee of this.serveur.donnees) {
          if (discussions.some((cle) => donnee.nom === `message_${cle}`)) continue;
          const champs = donnee.champsDeLaPersonne ?? [];
          if (!donnee.suppressionCompte || donnee.suppressionCompte === 'garder' || champs.length === 0) continue;
          const stock = this.stock(donnee.nom);
          const payee = donnee.champs.find((x) => x.regle?.genre === 'depart' && x.regle.paiement === true);
          const anonyme = Object.fromEntries(champs.map((champ) => [camel(champ), '']));
          for (const champ of champs.filter((x) => x !== 'auteur_nom')) {
            for (const fiche of stock.lister({ egal: { [camel(champ)]: moi.id } })) {
              if (donnee.suppressionCompte === 'effacer' && !(payee && fiche[camel(payee.nom)] === true)) {
                stock.supprimer(fiche.id);
                // Son fichier aussi, s'il en a un.
                const champ = champFichier(donnee);
                if (champ) this.oublierFichier(fiche[camel(champ.nom)]);
              } else stock.modifier(fiche.id, anonyme);
            }
          }
        }
      });
      this.viderLeCompte(moi.id);
    } finally {
      this.enSuppression.delete(moi.id);
    }
    return rep(200, { supprime: true }, { 'set-cookie': this.cookiesEfface() });
  }

  private monCompte(c: ContexteRequete): Reponse {
    const refus = this.garde('connecte', c);
    return refus ?? rep(200, c.moi ? [this.liste(c.moi)] : [], { 'cache-control': 'private, no-store' });
  }

  private routeComptes(c: ContexteRequete, reste: string[]): Reponse {
    const droits = this.serveur.routeComptes!.droits;
    const { methode } = c.requete;
    if (methode === 'GET' && reste.length === 0) {
      const refus = this.garde(droits.lire, c);
      if (refus) return refus;
      const presents = [...this.comptes.comptes.values()].filter((x) => !estFerme(x) && this.dansLeGroupe(c.moi!, x)).sort((a, b) => a.email.localeCompare(b.email));
      return rep(200, presents.map((x) => this.liste(x)), { 'cache-control': 'private, no-store' });
    }
    if (methode === 'DELETE' && reste.length === 1) {
      const refus = this.garde(droits.supprimer, c) ?? (droits.supprimer === null ? null : this.csrf(c));
      if (refus) return refus;
      if (c.moi!.id === reste[0]) return rep(400, { erreur: 'vous ne pouvez pas retirer votre propre compte' });
      const compte = this.comptes.actif(reste[0]);
      if (!compte || !this.dansLeGroupe(c.moi!, compte)) return rep(404, { erreur: "ce compte n'existe pas" });
      this.comptes.modifier(compte.id, { role: ROLE_RETIRE, invitation: false, passwordHash: null });
      this.comptes.fermerTout(compte.id);
      return { statut: 204, entetes: {} };
    }
    if (methode === 'POST' || methode === 'PATCH') return rep(403, { erreur: "cette action n'est permise à personne" });
    return rep(404, { erreur: "cette adresse n'existe pas sur ce serveur" });
  }
}

interface Contexte {
  fiches: Map<string, Record<string, unknown> & { id: string }>;
  locaux: Map<string | number, unknown>;
  travail: Travail;
  /** Dans un websocket : à qui part « envoyer … au client » et « envoyer … a tous ». */
  websocket?: Record<'client' | 'tous', (texte: string) => void>;
  /** Dans un bloc d'un salon : « envoyer evenement … au salon ». */
  salon?: (nom: string, valeur: unknown) => void;
  moi?: Compte;
  groupeImpose?: { champ: string; fiche: Record<string, unknown> };
}
interface ContexteRequete {
  requete: Requete;
  cookies: Record<string, string>;
  posees: string[];
  jeton?: string;
  parJeton?: boolean;
  moi?: Compte;
  /** Le fichier reçu dans le formulaire d'une création (« fichier : fichier ») : la fiche le garde. */
  fichierRecu?: { champ: string; fichier: FichierRange };
}

function valeurLiee(v: ValeurLieeRI, parent: Record<string, unknown>): unknown {
  if (v.genre === 'champ') return parent[camel(v.champ)];
  return v.genre === 'aujourdhui' ? aujourdhui() : v.genre === 'maintenant' ? new Date().toISOString() : v.valeur;
}

function lireCookies(entete: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  for (const morceau of (entete ?? '').split(';')) {
    const egal = morceau.indexOf('=');
    if (egal > 0) {
      const brut = morceau.slice(egal + 1).trim();
      try {
        cookies[morceau.slice(0, egal).trim()] = decodeURIComponent(brut);
      } catch {
        cookies[morceau.slice(0, egal).trim()] = brut;
      }
    }
  }
  return cookies;
}

function rep(statut: number, json?: unknown, entetes: Record<string, string | string[]> = {}): Reponse {
  return { statut, entetes: { ...entetes }, ...(json === undefined ? {} : { json }) };
}
