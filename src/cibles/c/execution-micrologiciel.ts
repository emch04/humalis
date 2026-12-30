/**
 * L'exécution d'un micrologiciel (cible « carte ») : la partie commune à toutes les cartes, écrite en C portable et
 * ajoutée à humalis.c sous `H_CARTE`, et son en-tête humalis-carte.h. Elle s'appuie sur la bibliothèque de la carte
 * (carte-esp32.c, ou carte-simulee.c pour essayer sur cette machine), qui fournit les fonctions `hcs_…`.
 *
 * - Les zones : chaque tâche a sa mémoire, réservée au démarrage (un tableau statique de programme.c). Des classes de
 *   tailles (16, 32, 64… octets) : un bloc rendu sert au prochain de sa classe. Une zone pleine arrête le tour de la
 *   tâche (sans « essayer » : la zone est vidée d'un coup, rien de ce qui était en cours ne survit).
 * - Les variables de la carte : des valeurs simples (nombre, booléen) lues et écrites sous une section critique ; une
 *   liste bornée de la carte se change en place et se lit par une copie dans la zone de la tâche.
 * - Les canaux de la carte : des files de 32 valeurs simples ; « fermer » y dépose une marque que chaque lecteur voit.
 * - Les tâches : un tour, puis l'attente de la période (sans dérive) ; l'échéance est mesurée à chaque tour ; une
 *   erreur non rattrapée est dite et la tâche continue au tour suivant ; la zone est vidée à la fin de chaque tour.
 * - Les interruptions et les minuteries : la bibliothèque de la carte dépose leur numéro dans une file ; la tâche des
 *   événements (priorité 20) joue leur bloc.
 *
 * Écrit avec String.raw : le C s'écrit tel quel (aucun accent grave ni « dollar-accolade » dedans).
 */

/** humalis-carte.h : ce que programme.c décrit, et ce que la bibliothèque de la carte fournit. */
export const HUMALIS_CARTE_H = String.raw`/*
 * humalis-carte.h : l'exécution d'un micrologiciel Humalis (cible « carte »).
 * Produit par Humalis ; C11. programme.c décrit la carte (HMicrologiciel) ; humalis.c fait tourner les tâches ;
 * la bibliothèque de la carte (carte-esp32.c, carte-simulee.c) fournit les fonctions hcs_….
 */
#ifndef HUMALIS_CARTE_H
#define HUMALIS_CARTE_H

/* « gardee pendant le sommeil » : dans la mémoire RTC de l'ESP32, qui reste allumée pendant le sommeil profond. */
#if defined(ESP_PLATFORM)
#include "esp_attr.h"
#define HC_GARDEE RTC_DATA_ATTR
#else
#define HC_GARDEE
#endif

typedef enum { HC_SORTIE, HC_ENTREE, HC_MODULATION, HC_ANALOGIQUE } HModeBroche;

/** Une broche de « branchements » ; tirage : 1 vers le haut, -1 vers le bas, 0 aucun ; min et max en pourcents. */
typedef struct {
  const char *nom;
  int numero;
  HModeBroche mode;
  int tirage;
  double frequence;
  double min, max;
  /** Le canal de l'ADC (analogique), ou -1. */
  int canal_adc;
  int ligne;
} HBroche;

typedef void (*HCorpsCarte)(void);

/** Une tâche : périodes et échéance en microsecondes (0 : aucune) ; sa zone et sa pile, réservées dans programme.c. */
typedef struct {
  const char *nom;
  int64_t periode, echeance;
  int priorite;
  int coeur;
  HCorpsCarte tour, depasse;
  unsigned char *zone;
  size_t octets_zone;
  void *pile;
  size_t octets_pile;
  int ligne;
} HTacheCarte;

/** Une interruption (genre 0 : front 1 monte, -1 descend, 0 change), une minuterie (genre 1, période en µs), ou un
 * changement du Wi-Fi (genre 2 : front 1 revient, -1 se coupe). */
typedef struct {
  int genre;
  int broche;
  int front;
  int64_t periode;
  HCorpsCarte corps;
  const char *description;
  int ligne;
} HEvenementCarte;

/** Un bus : genre 0 i2c, 1 spi, 2 liaison série. Broches : i2c données, horloge ; spi horloge, données, retour, choix ;
 * série émission, réception (-1 : aucune). « systeme » : ce que la bibliothèque de la carte y range. */
typedef struct {
  const char *nom;
  int genre;
  int broches[4];
  double frequence;
  int ligne;
  void *systeme;
} HBus;

/** Un appareil : son bus, son adresse (i2c) et les champs de son pilote. */
typedef struct {
  const char *nom;
  int bus;
  int adresse;
  HValeur *champs;
  int nombre_champs;
  int ligne;
} HAppareil;

/** Un texte de la carte (une variable « avec memorisee », le nom d'un réseau, sa clé) : copié, jamais partagé. */
#define HC_TEXTE_CARTE 128
typedef struct { char octets[HC_TEXTE_CARTE + 1]; size_t n; } HTexteCarte;

/** Une variable de la carte « avec memorisee » : gardée dans la mémoire flash (sa clé est son nom). */
typedef struct { const char *nom; HValeur *variable; HTexteCarte *texte; bool secret; } HMemorisee;

/** Un abonnement de la messagerie : son sujet et ce que fait chaque message reçu. */
typedef struct { const char *sujet; HCorpsCarte corps; int ligne; } HAbonnement;

/* ─── Les nœuds ROS 2 ──────────────────────────────────────── */

/** Un champ d'un message : son chemin (« vitesse.lineaire.x ») et la variable de la carte qui le porte (un nombre, ou
 * une liste bornée de nombres pour les distances d'un LaserScan). */
typedef struct { const char *chemin; HValeur *variable; bool liste; HTexteCarte *texte; bool booleen, liste_textes, twist; } HChampRos;
/** Un message reçu (« recevoir commande (Twist) sur "/cmd_vel" : ») : son sujet, son type, ses champs, son événement. */
typedef struct { int noeud; const char *nom, *message, *type_ros, *sujet; const HChampRos *champs; int nombre_champs; int evenement; int ligne; } HRecevoirRos;
/** Une publication : un message et son sujet. */
typedef struct { int noeud; const char *variable, *message, *type_ros, *sujet; const HChampRos *champs; int nombre_champs; } HPublicationRos;
typedef struct { int noeud; const char *nom; int evenement; int ligne; } HServiceRos;
typedef struct { int noeud; const char *nom; HValeur *variable; int ligne; } HParametreRos;
typedef struct {
  const char *const *noeuds;
  int nombre_noeuds;
  const HRecevoirRos *recevoirs;
  int nombre_recevoirs;
  const HPublicationRos *publications;
  int nombre_publications;
  const HServiceRos *services;
  int nombre_services;
  const HParametreRos *parametres;
  int nombre_parametres;
  /** Les états du robot ; « normal » est le premier. */
  const char *const *etats;
  int nombre_etats;
} HRos;

/** Une caractéristique Bluetooth : son service, son identifiant, la variable de la carte qu'elle montre. */
typedef struct {
  const char *service, *uuid, *nom;
  HValeur *variable;
  HTexteCarte *texte;
  bool lecture, ecriture, notification;
  int ligne;
} HCaracteristique;

typedef struct {
  const char *carte;
  const HBroche *broches;
  int nombre_broches;
  HBus *bus;
  int nombre_bus;
  HAppareil *appareils;
  int nombre_appareils;
  HTacheCarte *taches;
  int nombre_taches;
  const HEvenementCarte *evenements;
  int nombre_evenements;
  /** Le chien de garde, en microsecondes (0 : aucun). */
  int64_t chien;
  HCorpsCarte demarrage;
  unsigned char *zone_demarrage;
  size_t octets_demarrage;
  unsigned char *zone_evenements;
  size_t octets_evenements;
  void *pile_evenements;
  size_t octets_pile_evenements;
  /** La zone des textes écrits du programme (ils vivent jusqu'au bout). */
  unsigned char *zone_commune;
  size_t octets_commune;
  int ligne;
  /** Les variables mémorisées, la messagerie, le Bluetooth, le sommeil léger. */
  const HMemorisee *memorisees;
  int nombre_memorisees;
  HValeur *adresse_messagerie;
  HTexteCarte *adresse_messagerie_texte;
  const HAbonnement *abonnements;
  int nombre_abonnements;
  unsigned char *zone_messagerie;
  size_t octets_messagerie;
  void *pile_messagerie;
  size_t octets_pile_messagerie;
  const char *nom_bluetooth;
  const HCaracteristique *caracteristiques;
  int nombre_caracteristiques;
  bool sommeil_leger;
  /** Les variables gardées pendant le sommeil (la carte simulée les garde d'un réveil à l'autre). */
  HValeur *const *gardees;
  int nombre_gardees;
  /** Les nœuds ROS 2, ou NULL. */
  const HRos *ros;
} HMicrologiciel;

/** Un canal de la carte : une file de 32 valeurs simples. */
typedef struct {
  HObjet tete;
  void *file;
  const char *nom;
  volatile bool ferme;
} HCanalCarte;

/* ─── Ce que programme.c appelle ───────────────────────────────────────── */

/** Lance le micrologiciel : la carte, le démarrage, puis les tâches, les interruptions et les minuteries. */
int hc_lancer(HMicrologiciel *m);
/** Prépare un canal de la carte (statique) ; rend sa valeur. */
HValeur hc_canal_carte(HCanalCarte *c, const char *nom);
/** Prépare une liste bornée de la carte, dont les éléments sont dans « elements » (statique). */
HValeur hc_liste_carte(HListe *l, HValeur *elements, size_t borne);
HValeur hc_liste_textes_carte(HListe *l, HTexteCarte *elements, size_t borne);
/** Une variable de la carte, lue ou changée sous la section critique. */
HValeur hc_lire(const HValeur *variable);
void hc_ecrire(HValeur *variable, HValeur valeur, const char *nom);
/** Une liste bornée de la carte : une copie dans la zone de la tâche, ou un changement en place. */
HValeur hc_lire_liste(const HValeur *variable);
void hc_ajouter_liste(HValeur *variable, HValeur valeur, const char *nom);
void hc_retirer_liste(HValeur *variable, HValeur valeur);
void hc_changer_element_liste(HValeur *variable, HValeur position, HValeur valeur, const char *nom);
/** Les broches, par leur place dans le tableau des branchements. */
void hc_allumer(int broche);
void hc_eteindre(int broche);
void hc_basculer(int broche);
void hc_regler(int broche, HValeur pourcents);
/** 0 « est appuye », 1 « est haut », 2 « est bas ». */
bool hc_niveau(int broche, int lecture);
/** « tension de sonde », en volts. */
double hc_tension(int broche);
/** Les bus (bus -1 : celui de l'appareil en cours, dans un pilote ; adresse H_RIEN_V : la sienne). */
void hc_bus_ecrire(int bus, HValeur adresse, HValeur valeur);
HValeur hc_bus_lire(int bus, HValeur adresse, HValeur registre, HValeur nombre);
HValeur hc_bus_ligne(int bus);
HValeur hc_bus_echanger(int bus, HValeur valeur);
/** Les textes de la carte (variables mémorisées). */
HValeur hc_lire_texte(HTexteCarte *t);
void hc_ecrire_texte(HTexteCarte *t, HValeur valeur, const char *nom);
/** Le micrologiciel connecté. */
void hc_wifi(HValeur reseau, HValeur cle);
void hc_publier(HValeur valeur, HValeur sujet);
void hc_notifier(int caracteristique);
void hc_mettre_a_jour(HValeur adresse, HValeur cle);
void hc_valider_mise_a_jour(void);
H_SANS_RETOUR void hc_dormir_profond(HValeur duree_ms);
H_SANS_RETOUR void hc_dormir_jusqua(int broche, int front);
/** Dans un abonnement de la messagerie : le texte reçu. */
HValeur hc_message_recu(void);
/** « meteo.temperature() » : l'appareil en cours, pour les actions de bus et les champs de son pilote. */
void hc_appareil(int appareil);
HValeur hc_champ(int champ);
void hc_changer_champ(int champ, HValeur valeur, const char *nom);

/* ─── Ce que la bibliothèque de la carte fournit ───────────────────────── */

/** Prépare les broches, les files et ce que la carte demande avant le démarrage. */
void hcs_preparer(const HMicrologiciel *m);
/** Après le démarrage : active les interruptions et les minuteries ; elles déposent leur numéro dans « file ». */
void hcs_activer_evenements(const HMicrologiciel *m, void *file);
/** Crée une tâche (sa pile est réservée dans programme.c). */
void hcs_creer_tache(const char *nom, void (*corps)(void *), void *argument, void *pile, size_t octets_pile, int priorite, int coeur);
/** La main passe aux tâches (sur l'ESP32, app_main rend la main ; la carte simulée fait avancer son temps). */
int hcs_tourner(const HMicrologiciel *m);
/** Le temps depuis le démarrage, en microsecondes. */
int64_t hcs_maintenant(void);
void hcs_dormir(int64_t microsecondes);
/** Attend la fin de la période : « reveil » avance d'une période à chaque fois (sans dérive). */
void hcs_attendre_jusqua(int64_t *reveil, int64_t periode);
void hcs_verrouiller(void);
void hcs_deverrouiller(void);
/** Une file de valeurs de « taille » octets, dans « place » (statique, places × taille octets au moins). */
void *hcs_file(void *place, size_t places, size_t taille);
bool hcs_deposer(void *file, const void *element);
void hcs_prendre(void *file, void *element);
size_t hcs_nombre(void *file);
/** La place qu'une file de « places » éléments de « taille » octets demande à la carte. */
size_t hcs_place_file(size_t places, size_t taille);
void hcs_ecrire(const HBroche *b, int indice, bool niveau);
bool hcs_lire(const HBroche *b, int indice);
void hcs_regler(const HBroche *b, int indice, double rapport);
double hcs_tension(const HBroche *b, int indice);
/** Le chien de garde : réglé une fois, puis chaque tour d'une tâche est suivi. */
void hcs_chien(int64_t microsecondes);
void hcs_chien_suivre(const char *tache);
void hcs_chien_lacher(void);
/** Une ligne du journal (le port série de la carte). */
void hcs_ligne(const char *texte, size_t octets, bool erreur);
/** Une ligne de « journal … » : niveau 0 détail, 1 information, 2 avertissement, 3 erreur (ESP_LOGx sur la carte). */
void hcs_journal(int niveau, const char *texte, size_t octets);
/** Les bus : 0 si tout va bien ; HCS_SANS_REPONSE si rien ne répond à l'adresse ; un autre code sinon (hcs_erreur_bus). */
#define HCS_SANS_REPONSE 1
int hcs_i2c(HBus *b, int adresse, const uint8_t *ecrit, size_t n_ecrit, uint8_t *lu, size_t n_lu);
int hcs_spi(HBus *b, const uint8_t *envoye, uint8_t *recu, size_t n);
int hcs_serie_ecrire(HBus *b, const uint8_t *octets, size_t n);
/** Attend n octets, ou une ligne entière (sans sa fin, « \r\n » ou « \n ») ; *n reçoit sa longueur. */
int hcs_serie_lire(HBus *b, uint8_t *octets, size_t n);
int hcs_serie_ligne(HBus *b, char *ligne, size_t place, size_t *n);
const char *hcs_erreur_bus(int code);
/** La mémoire flash (NVS) : lire et garder une valeur (un texte, ou les 8 octets d'un nombre). */
bool hcs_relire(const char *cle, void *valeur, size_t *n);
void hcs_garder(const char *cle, const void *valeur, size_t n, bool secret);
/** Le Wi-Fi : se connecter (attend au plus 10 s), puis se reconnecter seul ; ses changements arrivent dans la file. */
int hcs_wifi(const char *reseau, const char *cle, void *file);
/** La messagerie (MQTT) : se connecter, s'abonner ; chaque message reçu arrive dans « file » (un HMessage). */
typedef struct { int abonnement; size_t n; char texte[256]; } HMessage;
void hcs_messagerie(const HMicrologiciel *m, const char *adresse, void *file);
int hcs_publier(const char *sujet, const char *texte, size_t n);
/** Le Bluetooth : le serveur GATT ; une lecture ou une écriture du téléphone passe par hc_coder et hc_decoder. */
void hcs_bluetooth(const HMicrologiciel *m);
void hcs_notifier(int caracteristique, const uint8_t *octets, size_t n);
size_t hc_coder(int caracteristique, uint8_t *octets, size_t place);
/** Rend faux si la valeur écrite est refusée (un nombre qui n'en est pas un : NaN, infini, texte illisible). */
bool hc_decoder(int caracteristique, const uint8_t *octets, size_t n);
/** La mise à jour : télécharge, vérifie la signature (ECDSA P-256 sur SHA-256), redémarre ; sinon rend la raison. */
int hcs_mettre_a_jour(const char *adresse, const char *cle, char *raison, size_t place);
void hcs_valider_mise_a_jour(void);
/** Le sommeil profond : la carte repart au début du micrologiciel (durée en µs, ou broche et niveau de réveil). */
H_SANS_RETOUR void hcs_dormir_profond(int64_t microsecondes, int broche, int niveau);
/** Le verrou de la table des textes écrits (on y réserve de la mémoire : ce n'est pas une section critique). */
void hcs_textes_prendre(void);
void hcs_textes_rendre(void);
/** Un défaut grave : la carte le dit, puis redémarre (la carte simulée s'arrête). */
H_SANS_RETOUR void hcs_arreter(const char *raison);

/* La partie commune : ce que le code produit appelle. */
void hc_ros_publier(int publication);
void hc_ros_passer(int etat);
HValeur hc_ros_etat_texte(void);
int hc_ros_etat_numero(void);
bool hc_ros_en_urgence(void);
void hc_ros_arreter(void);
void hc_ros_rendre(HValeur texte);
void hc_ros_copier(const HChampRos *vers, const HChampRos *de, size_t n);
bool hc_ros_aucune(int recevoir, int64_t microsecondes);
/* Ce que la carte (simulée, ESP32, Linux) appelle : un message reçu (ses champs dans l'ordre, puis la liste s'il y en
 * a une), un paramètre réglé de l'extérieur, un service appelé. */
void hc_ros_signaler_reception(int recevoir);
bool hcs_ros_publier_champs(int publication);
void hc_ros_recevoir(int recevoir, const double *valeurs, const double *liste, size_t nombre_liste);
/** Rend faux si la valeur est refusée (NaN ou infini). */
bool hc_ros_regler_parametre(int parametre, double valeur);
/** Une adresse telle qu'on peut la dire (journal, raison d'un échec) : sans « nom:mot-de-passe@ » ni « ?… » ni « #… ». */
void hc_adresse_montree(const char *adresse, char *dans, size_t place);
/** Rend faux si l'appel n'a pas pu être mis dans la file des événements. */
bool hc_ros_appeler(int service);
/** Un événement au plus une fois dans la file (un message reçu, un appel, une minuterie) : rend faux si elle est pleine. */
bool hc_deposer_une_fois(int evenement);
/* La carte : ses nœuds lancés, un message publié, l'état changé, la réponse d'un service, les moteurs arrêtés. */
void hcs_ros_lancer(const HMicrologiciel *m);
void hcs_ros_publier(int publication, const double *valeurs, const double *liste, size_t nombre_liste);
void hcs_ros_etat(int etat);
void hcs_ros_repondre(int service, bool reussi, const char *texte, size_t octets);
void hcs_ros_arreter(void);

#endif
`;

/** La partie commune, ajoutée à la fin de humalis.c (sous H_CARTE). */
export const C_MICROLOGICIEL = String.raw`
#ifdef H_CARTE
/* ─── Les zones ───────────────────────────────────────────────────────── */

#undef free
#undef calloc

/* Chaque bloc porte devant lui sa classe : 16 << classe octets, en-tête compris. */
#define HZ_TETE 16
#define HZ_CLASSES 24

typedef struct {
  unsigned char *debut, *fin, *libre;
  void *libres[HZ_CLASSES];
  size_t octets;
  const char *nom;
} HZone;

static H_PAR_FIL HZone *hz_courante = NULL;
static HZone hz_commune;

static void hz_preparer(HZone *z, unsigned char *memoire, size_t octets, const char *nom) {
  uintptr_t a = ((uintptr_t)memoire + 15u) & ~(uintptr_t)15u;
  z->debut = (unsigned char *)a;
  z->fin = memoire + octets;
  z->libre = z->debut;
  memset(z->libres, 0, sizeof z->libres);
  z->octets = octets;
  z->nom = nom;
}

static void hz_vider(HZone *z) {
  z->libre = z->debut;
  memset(z->libres, 0, sizeof z->libres);
}

H_SANS_RETOUR static void hz_pleine(void);

static void *hz_allouer(size_t octets) {
  HZone *z = hz_courante;
  size_t total = octets + HZ_TETE;
  unsigned classe = 0;
  while (((size_t)16 << classe) < total) {
    if (++classe >= HZ_CLASSES) hz_pleine();
  }
  void *bloc = z->libres[classe];
  if (bloc) {
    z->libres[classe] = *(void **)bloc;
  } else {
    size_t taille = (size_t)16 << classe;
    if ((size_t)(z->fin - z->libre) < taille) hz_pleine();
    bloc = z->libre;
    z->libre += taille;
  }
  *(uint32_t *)bloc = classe;
  return (unsigned char *)bloc + HZ_TETE;
}

static void hz_rendre(void *p) {
  if (!p) return;
  unsigned char *bloc = (unsigned char *)p - HZ_TETE;
  HZone *z = hz_courante;
  if (bloc < z->debut || bloc >= z->fin) return;  /* un texte de la zone commune : il vit jusqu'au bout */
  unsigned classe = *(uint32_t *)bloc;
  *(void **)bloc = z->libres[classe];
  z->libres[classe] = bloc;
}

static void *hz_agrandir(void *p, size_t octets) {
  if (!p) return hz_allouer(octets);
  unsigned classe = *(uint32_t *)((unsigned char *)p - HZ_TETE);
  size_t place = ((size_t)16 << classe) - HZ_TETE;
  if (octets <= place) return p;
  void *q = hz_allouer(octets);
  memcpy(q, p, place);
  hz_rendre(p);
  return q;
}

static void *hz_calloc(size_t nombre, size_t taille) {
  void *p = hz_allouer(nombre * taille);
  memset(p, 0, nombre * taille);
  return p;
}

/* ─── Les tours, les erreurs, la mémoire pleine ───────────────────────── */

static HMicrologiciel *hc_m = NULL;
/** Ce qui tourne sur ce fil : « la tâche « mesure » », « l'interruption … », « le démarrage ». */
static H_PAR_FIL const char *hc_qui = "le démarrage";
static H_PAR_FIL const char *hc_tache = NULL;

static void hc_journal(const char *format, ...) {
  char tampon[400];
  va_list a;
  va_start(a, format);
  int n = vsnprintf(tampon, sizeof tampon, format, a);
  va_end(a);
  if (n < 0) return;
  hcs_ligne(tampon, (size_t)n < sizeof tampon ? (size_t)n : sizeof tampon - 1, false);
}

/* La zone est pleine : le tour s'arrête là, sans rien libérer (la zone sera vidée d'un coup). */
H_SANS_RETOUR static void hz_pleine(void) {
  /* La zone commune (les textes écrits, les files) a la taille que le compilateur a comptée : la dépasser est un défaut. */
  if (hz_courante == &hz_commune) hcs_arreter("la zone commune du micrologiciel est pleine (textes écrits et files).");
  HEssai *base = h_essai_base;
  if (!base) hcs_arreter("la mémoire du micrologiciel est pleine hors d'un tour.");
  base->genre = 4;
  h_essai_courant = base;
  longjmp(base->saut, 1);
}

/* Le fil oublie ses variables et sa zone de valeurs intermédiaires : elles étaient dans la zone, vidée ensuite. */
static void hc_oublier_fil(void) {
  h_cases = NULL;
  h_cases_nombre = 0;
  h_cases_blocs = 0;
  h_zone_objets = NULL;
  h_zone_nombre = 0;
  h_zone_capacite = 0;
}

/* La table des textes écrits : sous son propre verrou (on y réserve de la mémoire, dans la zone commune). */
static H_PAR_FIL HZone *hc_zone_avant = NULL;
static void hc_textes_entrer(void) {
  hcs_textes_prendre();
  hc_zone_avant = hz_courante;
  hz_courante = &hz_commune;
}
static void hc_textes_sortir(void) {
  hz_courante = hc_zone_avant;
  hcs_textes_rendre();
}

static void hc_ecrire_ko(char *dans, size_t n, size_t octets) {
  double ko = (double)octets / 1024.0;
  if (ko == (double)(long)ko) snprintf(dans, n, "%ld ko", (long)ko);
  else {
    snprintf(dans, n, "%.1f ko", ko);
    char *virgule = strchr(dans, '.');
    if (virgule) *virgule = ',';
  }
}

/** Un tour (d'une tâche, d'une interruption, du démarrage) : ses erreurs sont dites ici, la zone est vidée après. */
/* La raison du dernier tour qui a échoué (la réponse d'un service qui a échoué). */
static H_PAR_FIL char hc_raison_echec[256];

static bool hc_tour(HCorpsCarte corps, HZone *zone) {
  /* volatile : la valeur doit survivre au longjmp d'une erreur. */
  volatile bool reussi = false;
  hc_raison_echec[0] = 0;
  HEssai base;
  h_essai_base = &base;
  h_essai_entrer(&base);
  if (setjmp(base.saut) == 0) {
    corps();
    h_essai_sortir(&base);
    h_memoire_du_fil_liberer();
    reussi = true;
  } else if (base.genre == 4) {
    hc_oublier_fil();
    char ko[32];
    hc_ecrire_ko(ko, sizeof ko, zone->octets);
    if (hc_tache) hc_journal("la tâche « %s » n'a plus de mémoire (%s) : donnez-lui plus de mémoire (memoire 16 kilooctets).", hc_tache, ko);
    else hc_journal("%s n'a plus de mémoire (%s).", hc_qui, ko);
  } else if (base.genre == 1) {
    h_memoire_du_fil_liberer();
    hc_journal("%s : « quitter » n'arrête pas une carte ; le tour finit là.", hc_qui);
  } else {
    HTexte *raison = h_t(base.raison);
    snprintf(hc_raison_echec, sizeof hc_raison_echec, "%s", raison->car);
    if (h_ligne > 0) hc_journal("Erreur dans %s, ligne %d : %s", hc_qui, h_ligne, raison->car);
    else hc_journal("Erreur dans %s : %s", hc_qui, raison->car);
    h_memoire_du_fil_liberer();
  }
  h_essai_courant = NULL;
  h_essai_base = NULL;
  hz_vider(zone);
  return reussi;
}

/* ─── Les variables de la carte ───────────────────────────────────────── */

HValeur hc_lire(const HValeur *variable) {
  hcs_verrouiller();
  HValeur v = *variable;
  hcs_deverrouiller();
  return v;
}

static void hc_memoriser_si_besoin(HValeur *variable, HValeur valeur);
static void hc_copier_texte(HTexteCarte *t, const char *octets, size_t n);

static void hc_verifier_element(HListe *liste, HValeur valeur, const char *nom) {
  if (liste->textes_carte) {
    if (valeur.genre != H_TEXTE || h_t(valeur)->octets > HC_TEXTE_CARTE) {
      h_erreur("« %s » garde des textes de %d octets au plus.", nom, HC_TEXTE_CARTE);
    }
  } else if (h_tas(valeur)) {
    h_erreur("« %s » est une liste de la carte : elle garde des nombres ou des booléens.", nom);
  }
}

static void hc_ranger_element(HListe *liste, size_t i, HValeur valeur) {
  if (liste->textes_carte) {
    HTexte *texte = h_t(valeur);
    hc_copier_texte(&((HTexteCarte *)liste->textes_carte)[i], texte->car, texte->octets);
  } else {
    liste->elements[i] = valeur;
  }
}

void hc_ecrire(HValeur *variable, HValeur valeur, const char *nom) {
  if (variable->genre == H_LISTE && valeur.genre == H_LISTE) {
    HListe *destination = h_l(*variable);
    HListe *source = h_l(valeur);
    if (source->nombre > destination->borne) h_erreur("« %s » garde au plus %zu éléments.", nom, destination->borne);
    for (size_t i = 0; i < source->nombre; i++) hc_verifier_element(destination, source->elements[i], nom);
    hcs_verrouiller();
    for (size_t i = 0; i < source->nombre; i++) hc_ranger_element(destination, i, source->elements[i]);
    destination->nombre = source->nombre;
    hcs_deverrouiller();
    return;
  }
  if (h_tas(valeur)) h_erreur("« %s » est une variable de la carte : elle garde un nombre ou un booléen.", nom);
  hcs_verrouiller();
  *variable = valeur;
  hcs_deverrouiller();
  hc_memoriser_si_besoin(variable, valeur);
}

HValeur hc_liste_carte(HListe *l, HValeur *elements, size_t borne) {
  l->tete.references = H_IMMORTEL;
  l->tete.genre = H_LISTE;
  l->nombre = 0;
  l->capacite = borne;
  l->elements = elements;
  l->borne = borne;
  l->textes_carte = NULL;
  return h_objet(&l->tete);
}

HValeur hc_liste_textes_carte(HListe *l, HTexteCarte *elements, size_t borne) {
  HValeur valeur = hc_liste_carte(l, NULL, borne);
  l->textes_carte = elements;
  return valeur;
}

HValeur hc_lire_liste(const HValeur *variable) {
  HListe *l = h_l(*variable);
  HValeur copie = h_liste_vide(l->borne);
  if (l->textes_carte) {
    HTexteCarte *textes = hz_allouer(l->borne * sizeof *textes);
    hcs_verrouiller();
    size_t n = l->nombre;
    memcpy(textes, l->textes_carte, n * sizeof *textes);
    hcs_deverrouiller();
    for (size_t i = 0; i < n; i++) {
      HValeur texte = h_texte_n(textes[i].octets, textes[i].n);
      h_garder(texte);
      h_l(copie)->elements[i] = texte;
      h_l(copie)->nombre++;
    }
    hz_rendre(textes);
    return copie;
  }
  hcs_verrouiller();
  size_t n = l->nombre;
  for (size_t i = 0; i < n; i++) h_l(copie)->elements[i] = l->elements[i];
  hcs_deverrouiller();
  h_l(copie)->nombre = n;
  return copie;
}

void hc_ajouter_liste(HValeur *variable, HValeur valeur, const char *nom) {
  HListe *l = h_l(*variable);
  hc_verifier_element(l, valeur, nom);
  hcs_verrouiller();
  bool pleine = l->nombre >= l->borne;
  if (!pleine) hc_ranger_element(l, l->nombre++, valeur);
  hcs_deverrouiller();
  if (pleine) h_erreur("la liste est pleine : %zu élément%s au plus.", l->borne, l->borne > 1 ? "s" : "");
}

void hc_retirer_liste(HValeur *variable, HValeur valeur) {
  HListe *l = h_l(*variable);
  hcs_verrouiller();
  if (l->textes_carte) {
    HTexteCarte *textes = l->textes_carte;
    if (valeur.genre == H_TEXTE) {
      const HTexte *lu = h_t(valeur);
      for (size_t i = 0; i < l->nombre; i++) {
        if (lu->octets != textes[i].n || memcmp(lu->car, textes[i].octets, lu->octets) != 0) continue;
        memmove(&textes[i], &textes[i + 1], (l->nombre - i - 1) * sizeof *textes);
        l->nombre--;
        break;
      }
    }
    hcs_deverrouiller();
    return;
  }
  size_t i = 0;
  while (i < l->nombre && !(h_est_nombre(valeur) && h_est_nombre(l->elements[i]) ? h_double(valeur) == h_double(l->elements[i]) : (valeur.genre == l->elements[i].genre && valeur.v.b == l->elements[i].v.b))) i++;
  if (i < l->nombre) {
    memmove(&l->elements[i], &l->elements[i + 1], (l->nombre - i - 1) * sizeof(HValeur));
    l->nombre--;
  }
  hcs_deverrouiller();
}

void hc_changer_element_liste(HValeur *variable, HValeur position, HValeur valeur, const char *nom) {
  HListe *l = h_l(*variable);
  hc_verifier_element(l, valeur, nom);
  if (!h_est_nombre(position)) h_position_refusee(position, *variable);
  double p = h_double(position);
  hcs_verrouiller();
  bool bonne = p == (double)(long)p && p >= 1 && p <= (double)l->nombre;
  if (bonne) hc_ranger_element(l, (size_t)p - 1, valeur);
  hcs_deverrouiller();
  if (!bonne) h_position_refusee(position, *variable);
}

/* ─── Les canaux de la carte ──────────────────────────────────────────── */

#define HC_PLACES_CANAL 32

HValeur hc_canal_carte(HCanalCarte *c, const char *nom) {
  c->tete.references = H_IMMORTEL;
  c->tete.genre = H_CANAL;
  c->nom = nom;
  c->ferme = false;
  /* Une place de plus : la marque de fermeture passe toujours. */
  size_t place = hcs_place_file(HC_PLACES_CANAL + 1, sizeof(HValeur));
  HZone *avant = hz_courante;
  hz_courante = &hz_commune;
  void *memoire = hz_allouer(place);
  hz_courante = avant;
  c->file = hcs_file(memoire, HC_PLACES_CANAL + 1, sizeof(HValeur));
  return h_objet(&c->tete);
}

static HCanalCarte *hc_canal_lu(HValeur v, const char *mot) {
  if (v.genre != H_CANAL) h_erreur("« %s » attend un canal.", mot);
  return (HCanalCarte *)v.v.o;
}

HValeur h_canal(void) {
  h_erreur("dans un micrologiciel, un canal se déclare en haut du fichier (variable appuis = canal).");
}

void h_envoyer(HValeur canal, HValeur valeur) {
  HCanalCarte *c = hc_canal_lu(canal, "envoyer … dans");
  if (h_tas(valeur)) h_erreur("le canal de la carte « %s » passe des nombres ou des booléens.", c->nom);
  if (c->ferme) h_erreur("« envoyer … dans » : ce canal est fermé, il ne reçoit plus rien.");
  if (hcs_nombre(c->file) >= HC_PLACES_CANAL) h_erreur("le canal « %s » est plein (%d valeurs) : la tâche qui le lit ne suit pas.", c->nom, HC_PLACES_CANAL);
  hcs_deposer(c->file, &valeur);
}

/* La marque de fermeture : une valeur « rien » (un canal de la carte ne porte que des nombres et des booléens). */
static bool hc_prendre(HCanalCarte *c, HValeur *lue) {
  hcs_prendre(c->file, lue);
  if (lue->genre != H_RIEN) return true;
  hcs_deposer(c->file, lue);  /* les autres lecteurs la voient aussi */
  return false;
}

HValeur h_recevoir(HValeur canal) {
  HValeur lue;
  if (!hc_prendre(hc_canal_lu(canal, "recevoir … depuis"), &lue)) h_erreur("« recevoir … depuis » : ce canal est fermé et vide, plus rien n'y arrivera.");
  return lue;
}

bool h_canal_suivant(HValeur source, size_t *position, HValeur *variable) {
  (void)position;
  HValeur lue;
  if (!hc_prendre(hc_canal_lu(source, "pour chaque … dans"), &lue)) return false;
  h_changer(variable, lue);
  return true;
}

void h_fermer_canal(HValeur canal) {
  HCanalCarte *c = hc_canal_lu(canal, "fermer");
  if (c->ferme) return;
  c->ferme = true;
  HValeur marque = H_RIEN_V;
  hcs_deposer(c->file, &marque);
}

void h_attendre(HValeur millisecondes) {
  if (!h_est_nombre(millisecondes)) h_erreur("« attendre » attend une durée en nombre.");
  double ms = h_double(millisecondes);
  if (ms > 0) hcs_dormir((int64_t)(ms * 1000.0 + 0.5));
}

/* Ce que le programme C appelle pour les tâches lancées : refusé à la compilation dans un micrologiciel. */
HValeur h_lancer_tache(const char *nom, int ligne, int relances, HCorpsTache corps, size_t nombre, const HValeur *valeurs) {
  (void)nom; (void)ligne; (void)relances; (void)corps; (void)nombre; (void)valeurs;
  h_erreur("dans un micrologiciel, une tâche se déclare en haut du fichier.");
}
void h_attendre_tache(HValeur v) { (void)v; }
void h_arreter_tache(HValeur v) { (void)v; }
static void h_liberer_tache_ou_canal(HObjet *o) { (void)o; }

/* ─── Les broches ─────────────────────────────────────────────────────── */

/** L'état de chaque sortie (pour « basculer ») et le dernier rapport de chaque modulation. */
static bool hc_sorties[64];

static const HBroche *hc_broche(int i) { return &hc_m->broches[i]; }

void hc_allumer(int i) {
  hcs_verrouiller();
  hc_sorties[i] = true;
  hcs_deverrouiller();
  hcs_ecrire(hc_broche(i), i, true);
}

void hc_eteindre(int i) {
  hcs_verrouiller();
  hc_sorties[i] = false;
  hcs_deverrouiller();
  hcs_ecrire(hc_broche(i), i, false);
}

void hc_basculer(int i) {
  hcs_verrouiller();
  bool n = !hc_sorties[i];
  hc_sorties[i] = n;
  hcs_deverrouiller();
  hcs_ecrire(hc_broche(i), i, n);
}

static int hc_ros_etat_courant = 0;
/* Le dernier rapport de chaque sortie en modulation (« arreter les moteurs » n'écrit que ce qui tourne). */
static double hc_rapports[64];

void hc_regler(int i, HValeur pourcents) {
  const HBroche *b = hc_broche(i);
  /* Les moteurs sont arrêtés tant que le robot n'est pas revenu à l'état « normal ». */
  if (hc_ros_etat_courant != 0 && b->mode == HC_MODULATION) return;
  if (!h_est_nombre(pourcents)) h_erreur("« regler %s » attend un rapport en pourcents.", b->nom);
  double p = h_double(pourcents);
  if (!isfinite(p)) h_erreur("« regler %s » : le rapport n'est pas un nombre fini.", b->nom);
  if (p < b->min || p > b->max) {
    double ramene = p < b->min ? b->min : b->max;
    char demande[32], borne[32];
    h_nombre_ecrit(h_nombre(p), demande);
    h_nombre_ecrit(h_nombre(ramene), borne);
    hc_journal("« %s » : %s %% demandé, ramené à %s %% (ses bornes, ligne %d).", b->nom, demande, borne, b->ligne);
    p = ramene;
  }
  if (i < 64) hc_rapports[i] = p / 100.0;
  hcs_regler(b, i, p / 100.0);
}

bool hc_niveau(int i, int lecture) {
  const HBroche *b = hc_broche(i);
  bool haut = b->mode == HC_SORTIE ? hc_sorties[i] : hcs_lire(b, i);
  if (lecture == 1) return haut;
  if (lecture == 2) return !haut;
  return b->tirage > 0 ? !haut : haut;
}

double hc_tension(int i) { return hcs_tension(hc_broche(i), i); }

/* ─── Les bus et les appareils ─────────────────────────────── */

#define HC_OCTETS_MAX 256

static H_PAR_FIL HAppareil *hc_appareil_courant = NULL;

void hc_appareil(int i) { hc_appareil_courant = &hc_m->appareils[i]; }

HValeur hc_champ(int i) { return hc_appareil_courant->champs[i]; }

void hc_changer_champ(int i, HValeur valeur, const char *nom) {
  if (h_tas(valeur)) h_erreur("le champ « %s » d'un pilote garde un nombre ou un booléen.", nom);
  hc_appareil_courant->champs[i] = valeur;
}

/** Le bus visé, et l'adresse (i2c) : ceux de l'action, ou ceux de l'appareil en cours dans un pilote. */
static HBus *hc_bus_vise(int i, HValeur adresse, int *a) {
  if (i < 0) {
    *a = hc_appareil_courant->adresse;
    return &hc_m->bus[hc_appareil_courant->bus];
  }
  HBus *b = &hc_m->bus[i];
  *a = -1;
  if (b->genre == 0) {
    double x = h_est_nombre(adresse) ? h_double(adresse) : -1;
    if (!(x >= 0x08 && x <= 0x77 && x == floor(x))) h_erreur("une adresse i2c va de 0x08 à 0x77 ; %s n'y est pas.", h_extrait(adresse));
    *a = (int)x;
  }
  return b;
}

/** Les octets d'une liste (ou les octets UTF-8 d'un texte, sur une liaison série). */
static size_t hc_octets(HValeur v, uint8_t *dans, bool texte_permis) {
  if (texte_permis && v.genre == H_TEXTE) {
    HTexte *t = h_t(v);
    if (t->octets > HC_OCTETS_MAX) h_erreur("un envoi fait au plus %d octets ; celui-ci en a %zu.", HC_OCTETS_MAX, t->octets);
    memcpy(dans, t->car, t->octets);
    return t->octets;
  }
  if (v.genre != H_LISTE) h_erreur("« ecrire » envoie une liste d'octets ; %s n'en est pas une.", h_extrait(v));
  HListe *l = h_l(v);
  if (l->nombre > HC_OCTETS_MAX) h_erreur("un envoi fait au plus %d octets ; celui-ci en a %zu.", HC_OCTETS_MAX, l->nombre);
  for (size_t i = 0; i < l->nombre; i++) {
    double x = h_est_nombre(l->elements[i]) ? h_double(l->elements[i]) : -1;
    if (!(x >= 0 && x <= 255 && x == floor(x))) h_erreur("« ecrire » envoie des octets (de 0 à 255) ; %s n'en est pas un.", h_extrait(l->elements[i]));
    dans[i] = (uint8_t)x;
  }
  return l->nombre;
}

static HValeur hc_liste_octets(const uint8_t *octets, size_t n) {
  HValeur l = h_liste_vide(n);
  for (size_t i = 0; i < n; i++) h_l(l)->elements[i] = h_entier(octets[i]);
  h_l(l)->nombre = n;
  return l;
}

H_SANS_RETOUR static void hc_bus_echec(HBus *b, int adresse, int code) {
  if (code == HCS_SANS_REPONSE && adresse >= 0) h_erreur("le bus « %s » : rien ne répond à l'adresse 0x%02X.", b->nom, adresse);
  h_erreur("le bus « %s » : l'échange a échoué (%s).", b->nom, hcs_erreur_bus(code));
}

void hc_bus_ecrire(int i, HValeur adresse, HValeur valeur) {
  int a;
  HBus *b = hc_bus_vise(i, adresse, &a);
  uint8_t octets[HC_OCTETS_MAX];
  size_t n = hc_octets(valeur, octets, b->genre == 2);
  int code = b->genre == 0 ? hcs_i2c(b, a, octets, n, NULL, 0) : b->genre == 1 ? hcs_spi(b, octets, NULL, n) : hcs_serie_ecrire(b, octets, n);
  if (code) hc_bus_echec(b, a, code);
}

HValeur hc_bus_lire(int i, HValeur adresse, HValeur registre, HValeur nombre) {
  int a;
  HBus *b = hc_bus_vise(i, adresse, &a);
  double x = h_est_nombre(nombre) ? h_double(nombre) : -1;
  if (!(x >= 1 && x <= HC_OCTETS_MAX && x == floor(x))) h_erreur("on lit de 1 à %d octets ; %s n'y est pas.", HC_OCTETS_MAX, h_extrait(nombre));
  size_t n = (size_t)x;
  uint8_t lu[HC_OCTETS_MAX];
  int code;
  if (b->genre == 0) {
    uint8_t r = 0;
    bool avec = registre.genre != H_RIEN;
    if (avec) {
      double y = h_est_nombre(registre) ? h_double(registre) : -1;
      if (!(y >= 0 && y <= 255 && y == floor(y))) h_erreur("un registre va de 0 à 255 (0xFF) ; %s n'y est pas.", h_extrait(registre));
      r = (uint8_t)y;
    }
    code = hcs_i2c(b, a, avec ? &r : NULL, avec ? 1 : 0, lu, n);
  } else {
    code = hcs_serie_lire(b, lu, n);
  }
  if (code) hc_bus_echec(b, a, code);
  return hc_liste_octets(lu, n);
}

HValeur hc_bus_ligne(int i) {
  int a;
  HBus *b = hc_bus_vise(i, H_RIEN_V, &a);
  char ligne[HC_OCTETS_MAX];
  size_t n = 0;
  int code = hcs_serie_ligne(b, ligne, sizeof ligne, &n);
  if (code) hc_bus_echec(b, -1, code);
  return h_texte_n(ligne, n);
}

HValeur hc_bus_echanger(int i, HValeur valeur) {
  int a;
  HBus *b = hc_bus_vise(i, H_RIEN_V, &a);
  uint8_t envoye[HC_OCTETS_MAX], recu[HC_OCTETS_MAX];
  size_t n = hc_octets(valeur, envoye, false);
  int code = hcs_spi(b, envoye, recu, n);
  if (code) hc_bus_echec(b, -1, code);
  return hc_liste_octets(recu, n);
}

/* ─── Textes mémorisés, Wi-Fi, messagerie, Bluetooth, mise à jour, sommeil ── */

static void hc_copier_texte(HTexteCarte *t, const char *octets, size_t n) {
  if (n > HC_TEXTE_CARTE) n = HC_TEXTE_CARTE;
  memcpy(t->octets, octets, n);
  t->octets[n] = 0;
  t->n = n;
}

HValeur hc_lire_texte(HTexteCarte *t) {
  char copie[HC_TEXTE_CARTE + 1];
  hcs_verrouiller();
  size_t n = t->n;
  memcpy(copie, t->octets, n);
  hcs_deverrouiller();
  return h_texte_n(copie, n);
}

static const HMemorisee *hc_memorisee(const void *variable) {
  for (int i = 0; i < hc_m->nombre_memorisees; i++) if (hc_m->memorisees[i].variable == variable || (const void *)hc_m->memorisees[i].texte == variable) return &hc_m->memorisees[i];
  return NULL;
}

void hc_ecrire_texte(HTexteCarte *t, HValeur valeur, const char *nom) {
  if (valeur.genre != H_TEXTE) h_erreur("« %s » garde un texte.", nom);
  HTexte *x = h_t(valeur);
  if (x->octets > HC_TEXTE_CARTE) h_erreur("« %s » garde au plus %d octets de texte ; celui-ci en a %zu.", nom, HC_TEXTE_CARTE, x->octets);
  hcs_verrouiller();
  hc_copier_texte(t, x->car, x->octets);
  hcs_deverrouiller();
  const HMemorisee *m = hc_memorisee(t);
  if (m) hcs_garder(m->nom, x->car, x->octets, m->secret);
}

/* Au démarrage : chaque variable mémorisée reprend la valeur gardée dans la flash (sinon, sa valeur de départ). */
static void hc_relire_memorisees(void) {
  for (int i = 0; i < hc_m->nombre_memorisees; i++) {
    const HMemorisee *m = &hc_m->memorisees[i];
    if (m->texte) {
      char t[HC_TEXTE_CARTE + 1];
      size_t n = HC_TEXTE_CARTE;
      if (hcs_relire(m->nom, t, &n)) hc_copier_texte(m->texte, t, n);
    } else {
      HValeur v;
      size_t n = sizeof v;
      if (hcs_relire(m->nom, &v, &n) && n == sizeof v && !h_tas(v)) *m->variable = v;
    }
  }
}

/* Une variable numérique mémorisée : chaque changement s'écrit dans la flash. */
static void hc_memoriser_si_besoin(HValeur *variable, HValeur valeur) {
  const HMemorisee *m = hc_m ? hc_memorisee(variable) : NULL;
  if (m) hcs_garder(m->nom, &valeur, sizeof valeur, m->secret);
}

static const char *hc_texte_c(HValeur v, char *dans, size_t place, const char *quoi) {
  if (v.genre != H_TEXTE) h_erreur("%s est un texte.", quoi);
  HTexte *t = h_t(v);
  if (memchr(t->car, 0, t->octets) != NULL) h_erreur("%s contient un octet nul interdit.", quoi);
  if (t->octets >= place) h_erreur("%s fait au plus %zu octets.", quoi, place - 1);
  memcpy(dans, t->car, t->octets);
  dans[t->octets] = 0;
  return dans;
}

static void *hc_file_evenements;

void hc_wifi(HValeur reseau, HValeur cle) {
  char r[33], c[65]; /* 64 : la clé déjà calculée, en chiffres hexadécimaux */
  hc_texte_c(reseau, r, sizeof r, "le nom du réseau Wi-Fi");
  hc_texte_c(cle, c, sizeof c, "la clé du réseau Wi-Fi");
  if (!r[0]) h_erreur("le nom du réseau Wi-Fi est vide : donnez-le (par le Bluetooth, par exemple) avant de se connecter.");
  int code = hcs_wifi(r, c, hc_file_evenements);
  if (code) h_erreur("le Wi-Fi « %s » ne répond pas (%s) ; la carte réessaiera seule.", r, hcs_erreur_bus(code));
}

void hc_publier(HValeur valeur, HValeur sujet) {
  char s[256];
  hc_texte_c(sujet, s, sizeof s, "le sujet d'un message");
  HValeur t = valeur.genre == H_TEXTE ? valeur : h_en_texte(valeur);
  HTexte *x = h_t(t);
  int code = hcs_publier(s, x->car, x->octets);
  if (code) h_erreur("le message sur « %s » n'est pas parti (%s).", s, hcs_erreur_bus(code));
}

static H_PAR_FIL const HMessage *hc_message = NULL;

HValeur hc_message_recu(void) { return hc_message ? h_texte_n(hc_message->texte, hc_message->n) : h_texte(""); }

/* Le Bluetooth : les caractéristiques connues (Bluetooth SIG) ont leur format ; les autres sont du texte. */
static long hc_uuid(int i) { return strtol(hc_m->caracteristiques[i].uuid, NULL, 16); }

size_t hc_coder(int i, uint8_t *o, size_t place) {
  const HCaracteristique *c = &hc_m->caracteristiques[i];
  if (c->texte) {
    hcs_verrouiller();
    size_t n = c->texte->n < place ? c->texte->n : place;
    memcpy(o, c->texte->octets, n);
    hcs_deverrouiller();
    return n;
  }
  HValeur v = hc_lire(c->variable);
  double x = v.genre == H_BOOLEEN ? (v.v.b ? 1 : 0) : h_double(v);
  long u = strlen(c->uuid) == 4 ? hc_uuid(i) : -1;
  long k;
  switch (u) {
    case 0x2A6E: k = lround(x * 100); o[0] = (uint8_t)k; o[1] = (uint8_t)(k >> 8); return 2;               /* température, 0,01 °C */
    case 0x2A6F: k = lround(x * 100); o[0] = (uint8_t)k; o[1] = (uint8_t)(k >> 8); return 2;               /* humidité, 0,01 % */
    case 0x2A6D: k = lround(x * 10); for (int b = 0; b < 4; b++) o[b] = (uint8_t)(k >> (8 * b)); return 4; /* pression, 0,1 Pa */
    case 0x2A19: o[0] = (uint8_t)lround(x); return 1;                                                       /* batterie, % */
    case 0x2A21: k = lround(x); o[0] = (uint8_t)k; o[1] = (uint8_t)(k >> 8); return 2;                    /* intervalle, s */
    default: {
      char t[64];
      h_nombre_ecrit(v.genre == H_BOOLEEN ? h_nombre(x) : v, t);
      size_t n = strlen(t) < place ? strlen(t) : place;
      memcpy(o, t, n);
      return n;
    }
  }
}

/* Un nombre écrit par le téléphone : tout le texte doit se lire (une virgule vaut un point, des espaces ou des octets
 * nuls autour sont permis) et le nombre doit être fini, comme pour « en nombre de ». NaN et l'infini passeraient
 * toutes les comparaisons du programme (« si puissance est superieur a 40 » est faux pour NaN). */
static bool hc_nombre_ecrit(const uint8_t *o, size_t n, double *x) {
  char t[64];
  size_t k = 0;
  while (n > 0 && (o[n - 1] == 0 || o[n - 1] == ' ')) n--;
  while (k < n && o[k] == ' ') k++;
  if (n - k == 0 || n - k > sizeof t - 1) return false;
  for (size_t j = k; j < n; j++) {
    unsigned char c = o[j];
    if (!((c >= '0' && c <= '9') || c == '-' || c == '+' || c == '.' || c == ',' || c == 'e' || c == 'E')) return false;
    t[j - k] = c == ',' ? '.' : (char)c;
  }
  t[n - k] = 0;
  char *fin = NULL;
  *x = strtod(t, &fin);
  return fin && *fin == 0 && fin != t && isfinite(*x);
}

bool hc_decoder(int i, const uint8_t *o, size_t n) {
  const HCaracteristique *c = &hc_m->caracteristiques[i];
  if (c->texte) {
    hcs_verrouiller();
    hc_copier_texte(c->texte, (const char *)o, n);
    hcs_deverrouiller();
    const HMemorisee *m = hc_memorisee(c->texte);
    if (m) hcs_garder(m->nom, o, n < HC_TEXTE_CARTE ? n : HC_TEXTE_CARTE, m->secret);
    return true;
  }
  long u = strlen(c->uuid) == 4 ? hc_uuid(i) : -1;
  double x;
  if ((u == 0x2A21 || u == 0x2A6E || u == 0x2A6F) && n >= 2) x = (double)(int16_t)(o[0] | (o[1] << 8)) / (u == 0x2A21 ? 1.0 : 100.0);
  else if (u == 0x2A19 && n >= 1) x = o[0];
  else if (!hc_nombre_ecrit(o, n, &x)) return false;
  HValeur v = c->variable->genre == H_BOOLEEN ? h_booleen(x != 0) : h_nombre(x);
  hcs_verrouiller();
  *c->variable = v;
  hcs_deverrouiller();
  hc_memoriser_si_besoin(c->variable, v);
  return true;
}

void hc_notifier(int i) {
  uint8_t o[HC_TEXTE_CARTE];
  size_t n = hc_coder(i, o, sizeof o);
  hcs_notifier(i, o, n);
}

static bool hc_adresse_maj_sure(const char *a) {
  if (strncmp(a, "https://", 8) == 0) {
    const char *reste = a + 8;
    size_t autorite = strcspn(reste, "/?#");
    return autorite > 0;
  }
  if (strncmp(a, "http://", 7) == 0) {
    const char *reste = a + 7;
    size_t autorite = strcspn(reste, "/?#");
    if (autorite == 0) return false;
    for (size_t i = 0; i < autorite; i++) if (reste[i] == '@' || reste[i] == '\\') return false;
    size_t hote = autorite;
    for (size_t i = 0; i < autorite; i++) if (reste[i] == ':') { hote = i; break; }
    return (hote == 9 && strncmp(reste, "localhost", 9) == 0)
        || (hote == 9 && strncmp(reste, "127.0.0.1", 9) == 0)
        || (hote == 8 && strncmp(reste, "10.0.2.2", 8) == 0);
  }
  return false;
}

/* La clé publique hybride (ECDSA P-256 et ML-DSA-65) fait près de 3 ko de texte : copiée sur le tas, pas sur la pile. */
void hc_mettre_a_jour(HValeur adresse, HValeur cle) {
  char a[512], raison[200];
  hc_texte_c(adresse, a, sizeof a, "l'adresse du micrologiciel");
  if (!hc_adresse_maj_sure(a)) {
    char montree[512];
    hc_adresse_montree(a, montree, sizeof montree);
    h_erreur("la mise à jour depuis « %s » est refusée : l'adresse doit commencer par « https:// ».", montree);
  }
  if (cle.genre != H_TEXTE) h_erreur("la clé publique est un texte.");
  HTexte *t = h_t(cle);
  if (memchr(t->car, 0, t->octets) != NULL) h_erreur("la clé publique contient un octet nul interdit.");
  if (t->octets > 8192) h_erreur("la clé publique fait au plus 8192 octets.");
  char *c = malloc(t->octets + 1);
  if (!c) h_erreur("la mémoire manque pour lire la clé publique.");
  memcpy(c, t->car, t->octets);
  c[t->octets] = 0;
  int r = hcs_mettre_a_jour(a, c, raison, sizeof raison);
  free(c);
  if (r) {
    char montree[512];
    hc_adresse_montree(a, montree, sizeof montree);
    h_erreur("la mise à jour depuis « %s » n'a pas eu lieu : %s", montree, raison);
  }
}

void hc_valider_mise_a_jour(void) { hcs_valider_mise_a_jour(); }

/* L'adresse d'une mise à jour ou d'une messagerie est souvent gardée « en secret » : elle porte un nom et un mot de
 * passe (« https://nom:mot@hote/… ») ou un jeton (« ?cle=… »). Une raison d'échec, que le programme affiche, note ou
 * publie, n'en garde que le schéma, l'hôte et le chemin. */
void hc_adresse_montree(const char *a, char *dans, size_t place) {
  if (!place) return;
  const char *schema = strstr(a, "://");
  const char *hote = schema ? schema + 3 : a;
  size_t fin_hote = strcspn(hote, "/?#");
  const char *debut = hote;
  for (size_t k = 0; k < fin_hote; k++) if (hote[k] == '@') debut = hote + k + 1;
  size_t chemin = strcspn(debut, "?#");
  snprintf(dans, place, "%.*s%.*s", (int)(hote - a), a, (int)chemin, debut);
}

H_SANS_RETOUR void hc_dormir_profond(HValeur duree_ms) {
  double ms = h_est_nombre(duree_ms) ? h_double(duree_ms) : -1;
  if (!(ms >= 1)) h_erreur("« dormir » attend une durée d'au moins 1 milliseconde.");
  hcs_dormir_profond((int64_t)(ms * 1000.0), -1, 0);
}

H_SANS_RETOUR void hc_dormir_jusqua(int broche, int front) {
  hcs_dormir_profond(0, hc_m->broches[broche].numero, front > 0 ? 1 : 0);
}

/* La tâche de la messagerie : chaque message reçu joue le bloc de son abonnement. */
static void hc_corps_messagerie(void *argument) {
  (void)argument;
  static HZone zone; /* une seule tâche joue cette fonction */
  hz_preparer(&zone, hc_m->zone_messagerie, hc_m->octets_messagerie, "la messagerie");
  hz_courante = &zone;
  size_t place = hcs_place_file(8, sizeof(HMessage));
  HZone *avant = hz_courante;
  hz_courante = &hz_commune;
  void *file = hcs_file(hz_allouer(place), 8, sizeof(HMessage));
  hz_courante = avant;
  char adresse[512];
  if (hc_m->adresse_messagerie_texte) {
    hcs_verrouiller();
    size_t n = hc_m->adresse_messagerie_texte->n < sizeof adresse - 1 ? hc_m->adresse_messagerie_texte->n : sizeof adresse - 1;
    memcpy(adresse, hc_m->adresse_messagerie_texte->octets, n);
    adresse[n] = 0;
    hcs_deverrouiller();
  } else {
    HTexte *t = h_t(*hc_m->adresse_messagerie);
    snprintf(adresse, sizeof adresse, "%s", t->car);
  }
  hcs_messagerie(hc_m, adresse, file);
  static HMessage recu; /* la seule tâche de la messagerie */
  for (;;) {
    hcs_prendre(file, &recu);
    const HAbonnement *a = &hc_m->abonnements[recu.abonnement];
    char qui[300];
    snprintf(qui, sizeof qui, "l'abonnement « %s »", a->sujet);
    hc_qui = qui;
    hc_tache = NULL;
    hc_message = &recu;
    hc_tour(a->corps, &zone);
    hc_message = NULL;
  }
}

/* ─── Les nœuds ROS 2 ──────────────────────────────────────── */

/* Le temps du dernier message de chaque « recevoir » (-1 : jamais). */
#define HC_RECEVOIRS 32
static int64_t hc_ros_dernier[HC_RECEVOIRS];

/* Une valeur numérique d'une variable de la carte (0 si ce n'est pas un nombre). */
static double hc_ros_nombre(const HValeur *v) {
  return v->genre == H_NOMBRE ? v->v.n : v->genre == H_ENTIER ? (double)v->v.e : 0.0;
}

void hc_ros_recevoir(int r, const double *valeurs, const double *liste, size_t nombre_liste) {
  const HRecevoirRos *x = &hc_m->ros->recevoirs[r];
  hcs_verrouiller();
  for (int k = 0, j = 0; k < x->nombre_champs; k++) {
    HValeur *v = x->champs[k].variable;
    if (x->champs[k].texte) { j++; continue; }
    if (x->champs[k].liste) {
      HListe *l = h_l(*v);
      if (l && l->elements) {
        size_t n = liste ? (nombre_liste < l->borne ? nombre_liste : l->borne) : 0;
        for (size_t q = 0; q < n; q++) l->elements[q] = h_nombre(liste[q]);
        l->nombre = n;
      }
    } else {
      /* Un champ NaN ou infini ne change pas la variable : il passerait toutes les bornes du programme et de la
       * supervision (« si v est superieur a vitesse_max »). Les listes gardent NaN et l'infini (REP 117 : un laser
       * les emploie pour « hors de portée » et « mesure invalide »). */
      double nombre = valeurs[j++];
      if (isfinite(nombre)) *v = x->champs[k].booleen ? h_booleen(nombre != 0) : h_nombre(nombre);
    }
  }
  hcs_deverrouiller();
  hc_ros_signaler_reception(r);
}

void hc_ros_signaler_reception(int r) {
  hcs_verrouiller();
  if (r < HC_RECEVOIRS) hc_ros_dernier[r] = hcs_maintenant();
  hcs_deverrouiller();
  hc_deposer_une_fois(hc_m->ros->recevoirs[r].evenement);
}

bool hc_ros_regler_parametre(int p, double valeur) {
  HValeur *v = hc_m->ros->parametres[p].variable;
  if (!isfinite(valeur)) return false;
  hcs_verrouiller();
  if (v->genre == H_BOOLEEN) v->v.b = valeur != 0;
  else {
    v->genre = H_NOMBRE;
    v->v.n = valeur;
  }
  hcs_deverrouiller();
  return true;
}

bool hc_ros_appeler(int s) { return hc_deposer_une_fois(hc_m->ros->services[s].evenement); }

/* Un message reçu, un appel de service ou une minuterie n'entre qu'une fois dans la file des événements : tant que son
 * bloc n'a pas commencé, un nouveau message ne l'y remet pas (le bloc lira les dernières valeurs). Un flot de messages
 * ne remplit donc plus la file, et l'appel d'un service (l'arrêt d'urgence) y trouve toujours sa place. Les
 * interruptions, elles, s'empilent : un codeur compte chaque front. */
#define HC_EN_ATTENTE 1024
static bool hc_en_attente[HC_EN_ATTENTE];

bool hc_deposer_une_fois(int e) {
  if (!hc_file_evenements) return false;
  if (e < 0 || e >= HC_EN_ATTENTE) return hcs_deposer(hc_file_evenements, &e);
  if (__atomic_exchange_n(&hc_en_attente[e], true, __ATOMIC_ACQ_REL)) return true;
  if (hcs_deposer(hc_file_evenements, &e)) return true;
  __atomic_store_n(&hc_en_attente[e], false, __ATOMIC_RELEASE);
  return false;
}

bool hc_ros_aucune(int r, int64_t microsecondes) {
  hcs_verrouiller();
  int64_t dernier = r < HC_RECEVOIRS ? hc_ros_dernier[r] : -1;
  hcs_deverrouiller();
  return dernier < 0 || hcs_maintenant() - dernier >= microsecondes;
}

void hc_ros_publier(int p) {
  const HPublicationRos *x = &hc_m->ros->publications[p];
  bool urgence = hc_ros_en_urgence();
  /* En état « urgence », tout ordre Twist publié reste nul. */
  if (urgence && strcmp(x->message, "Twist") == 0) {
    static const double zero[6] = { 0 };
    hcs_ros_publier(p, zero, NULL, 0);
    return;
  }
  if (hcs_ros_publier_champs(p)) return;
  double valeurs[64];
  /* La liste du message (un balayage…) va dans la zone de la tâche qui publie, à sa taille : deux tâches publient sans
   * se gêner, et aucune tâche (ni celles d'ESP-IDF) ne porte 8 ko de variables propres pour rien. */
  size_t place = 0;
  hcs_verrouiller();
  for (int k = 0; k < x->nombre_champs; k++) {
    if (x->champs[k].liste && h_l(*x->champs[k].variable)->nombre > place) place = h_l(*x->champs[k].variable)->nombre;
  }
  hcs_deverrouiller();
  if (place > 1024) place = 1024;
  double *liste = place ? hz_allouer(place * sizeof(double)) : NULL;
  size_t nombre_liste = 0;
  int n = 0;
  hcs_verrouiller();
  for (int k = 0; k < x->nombre_champs && n < 64; k++) {
    const HValeur *v = x->champs[k].variable;
    if (x->champs[k].liste) {
      HListe *l = h_l(*v);
      nombre_liste = l->nombre < place ? l->nombre : place;
      for (size_t q = 0; q < nombre_liste; q++) liste[q] = hc_ros_nombre(&l->elements[q]);
    } else valeurs[n++] = (urgence && x->champs[k].twist) ? 0.0 : v ? (v->genre == H_BOOLEEN ? v->v.b : hc_ros_nombre(v)) : 0.0;
  }
  hcs_deverrouiller();
  hcs_ros_publier(p, valeurs, liste, nombre_liste);
  if (liste) hz_rendre(liste);
}

void hc_ros_copier(const HChampRos *vers, const HChampRos *de, size_t n) {
  hcs_verrouiller();
  for (size_t k = 0; k < n; k++) {
    if (vers[k].texte) {
      *vers[k].texte = *de[k].texte;
    } else if (vers[k].liste) {
      HListe *a = h_l(*vers[k].variable), *b = h_l(*de[k].variable);
      size_t m = b->nombre < a->borne ? b->nombre : a->borne;
      if (a->textes_carte) memmove(a->textes_carte, b->textes_carte, m * sizeof(HTexteCarte));
      else for (size_t q = 0; q < m; q++) a->elements[q] = b->elements[q];
      a->nombre = m;
    } else {
      *vers[k].variable = *de[k].variable;
    }
  }
  hcs_deverrouiller();
}

void hc_ros_passer(int etat) {
  hcs_verrouiller();
  bool change = hc_ros_etat_courant != etat;
  hc_ros_etat_courant = etat;
  hcs_deverrouiller();
  if (change) {
    hcs_ros_etat(etat);
    if (hc_ros_en_urgence() && hc_m && hc_m->ros) {
      for (int p = 0; p < hc_m->ros->nombre_publications; p++) {
        const HPublicationRos *x = &hc_m->ros->publications[p];
        bool contient_twist = strcmp(x->message, "Twist") == 0;
        for (int k = 0; !contient_twist && k < x->nombre_champs; k++) {
          if (x->champs[k].twist) contient_twist = true;
        }
        if (contient_twist) hc_ros_publier(p);
      }
    }
  }
}

int hc_ros_etat_numero(void) {
  hcs_verrouiller();
  int e = hc_ros_etat_courant;
  hcs_deverrouiller();
  return e;
}

bool hc_ros_en_urgence(void) {
  if (!hc_m || !hc_m->ros) return false;
  int e = hc_ros_etat_numero();
  return e >= 0 && e < hc_m->ros->nombre_etats && strcmp(hc_m->ros->etats[e], "urgence") == 0;
}

HValeur hc_ros_etat_texte(void) {
  hcs_verrouiller();
  int e = hc_ros_etat_courant;
  hcs_deverrouiller();
  return h_texte(hc_m->ros ? hc_m->ros->etats[e] : "normal");
}

/* « arreter les moteurs » : chaque sortie en modulation à 0 % ; la carte fait le reste (un Twist nul sur Linux). */
void hc_ros_arreter(void) {
  for (int i = 0; i < hc_m->nombre_broches; i++) {
    const HBroche *b = &hc_m->broches[i];
    if (b->mode == HC_MODULATION && i < 64 && hc_rapports[i] != 0.0) {
      hc_rapports[i] = 0.0;
      hcs_regler(b, i, 0.0);
    }
  }
  hcs_ros_arreter();
}

/* La réponse d'un service : « rendre "…" » la donne ; un bloc qui échoue répond « échec » avec la raison. */
/* Seule la tâche des événements répond aux services : des variables communes suffisent. */
static char hc_ros_reponse[512];
static size_t hc_ros_reponse_octets;
static bool hc_ros_reponse_donnee;

static void hc_ros_reponse_preparer(void) {
  hc_ros_reponse_donnee = false;
  hc_ros_reponse_octets = 0;
}

void hc_ros_rendre(HValeur texte) {
  if (texte.genre != H_TEXTE) h_erreur("un service rend un texte.");
  HTexte *t = h_t(texte);
  hc_ros_reponse_octets = t->octets < sizeof hc_ros_reponse ? t->octets : sizeof hc_ros_reponse;
  memcpy(hc_ros_reponse, t->car, hc_ros_reponse_octets);
  hc_ros_reponse_donnee = true;
}

static void hc_ros_reponse_envoyer(int service, bool reussi) {
  if (!reussi) hcs_ros_repondre(service, false, hc_raison_echec, strlen(hc_raison_echec));
  else hcs_ros_repondre(service, true, hc_ros_reponse, hc_ros_reponse_donnee ? hc_ros_reponse_octets : 0);
}

/* ─── Les tâches et les événements ────────────────────────────────────── */


static void hc_corps_tache(void *argument) {
  HTacheCarte *t = (HTacheCarte *)argument;
  HZone zone;
  hz_preparer(&zone, t->zone, t->octets_zone, t->nom);
  hz_courante = &zone;
  char qui[120];
  snprintf(qui, sizeof qui, "la tâche « %s »", t->nom);
  hc_qui = qui;
  hc_tache = t->nom;
  int64_t reveil = hcs_maintenant();
  for (;;) {
    int64_t debut = hcs_maintenant();
    if (hc_m->chien && t->periode) hcs_chien_suivre(t->nom);
    hc_tour(t->tour, &zone);
    int64_t duree = hcs_maintenant() - debut;
    if (hc_m->chien && t->periode) hcs_chien_lacher();
    if (t->echeance && duree > t->echeance) {
      if (t->depasse) hc_tour(t->depasse, &zone);
      else {
        char d[32], e[32];
        h_nombre_ecrit(h_nombre((double)duree / 1000.0), d);
        h_nombre_ecrit(h_nombre((double)t->echeance / 1000.0), e);
        hc_journal("la tâche « %s » a dépassé son échéance : %s ms au lieu de %s ms au plus.", t->nom, d, e);
      }
    }
    if (!t->periode) break;
    hcs_attendre_jusqua(&reveil, t->periode);
  }
}

static void hc_corps_evenements(void *argument) {
  (void)argument;
  static HZone zone; /* une seule tâche joue cette fonction */
  hz_preparer(&zone, hc_m->zone_evenements, hc_m->octets_evenements, "les événements");
  hz_courante = &zone;
  for (;;) {
    int i;
    hcs_prendre(hc_file_evenements, &i);
    if (i >= 0 && i < HC_EN_ATTENTE) __atomic_store_n(&hc_en_attente[i], false, __ATOMIC_RELEASE);
    const HEvenementCarte *e = &hc_m->evenements[i];
    hc_qui = e->description;
    hc_tache = NULL;
    if (e->genre == 4) hc_ros_reponse_preparer();
    bool reussi = hc_tour(e->corps, &zone);
    if (e->genre == 4) hc_ros_reponse_envoyer(e->broche, reussi);
  }
}

int hc_lancer(HMicrologiciel *m) {
  hc_m = m;
  hz_preparer(&hz_commune, m->zone_commune, m->octets_commune, "la zone commune");
  static HZone demarrage;
  hz_preparer(&demarrage, m->zone_demarrage, m->octets_demarrage, "le démarrage");
  for (int i = 0; i < HC_RECEVOIRS; i++) hc_ros_dernier[i] = -1;
  hcs_preparer(m);
  for (int i = 0; i < m->nombre_broches && i < 64; i++) hc_sorties[i] = false;
  if (m->chien) hcs_chien(m->chien);
  hc_relire_memorisees();
  /* La file des événements existe dès le démarrage : le Wi-Fi s'y annonce. */
  if (m->nombre_evenements) {
    /* Une place par événement (chacun n'y entre qu'une fois, sauf les interruptions), et 16 pour leurs rafales. */
    size_t places = 16 + (size_t)m->nombre_evenements;
    size_t place = hcs_place_file(places, sizeof(int));
    HZone *avant = hz_courante;
    hz_courante = &hz_commune;
    void *memoire = hz_allouer(place);
    hz_courante = avant;
    hc_file_evenements = hcs_file(memoire, places, sizeof(int));
  }
  if (m->nom_bluetooth) hcs_bluetooth(m);
  /* Le démarrage : le bloc « micrologiciel », une fois. */
  hz_courante = &demarrage;
  hc_qui = "le démarrage (micrologiciel)";
  hc_tache = NULL;
  hc_tour(m->demarrage, &demarrage);
  /* Les nœuds ROS 2 : abonnés, publiés, servis, avant les tâches qui publient (leurs messages arrivent dans la file
   * des événements). */
  if (m->ros) hcs_ros_lancer(m);
  /* Puis les tâches, les interruptions et les minuteries. */
  if (m->nombre_evenements) hcs_creer_tache("evenements", hc_corps_evenements, NULL, m->pile_evenements, m->octets_pile_evenements, 20, -1);
  if (m->nombre_abonnements) hcs_creer_tache("messagerie", hc_corps_messagerie, NULL, m->pile_messagerie, m->octets_pile_messagerie, 12, -1);
  for (int i = 0; i < m->nombre_taches; i++) {
    HTacheCarte *t = &m->taches[i];
    hcs_creer_tache(t->nom, hc_corps_tache, t, t->pile, t->octets_pile, t->priorite, t->coeur);
  }
  if (m->nombre_evenements) hcs_activer_evenements(m, hc_file_evenements);
  return hcs_tourner(m);
}
#endif
`;
