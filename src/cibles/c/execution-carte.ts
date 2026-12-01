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

/** Une interruption (genre 0 : front 1 monte, -1 descend, 0 change) ou une minuterie (genre 1, période en µs). */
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
/** Les bus : 0 si tout va bien ; HCS_SANS_REPONSE si rien ne répond à l'adresse ; un autre code sinon (hcs_erreur_bus). */
#define HCS_SANS_REPONSE 1
int hcs_i2c(HBus *b, int adresse, const uint8_t *ecrit, size_t n_ecrit, uint8_t *lu, size_t n_lu);
int hcs_spi(HBus *b, const uint8_t *envoye, uint8_t *recu, size_t n);
int hcs_serie_ecrire(HBus *b, const uint8_t *octets, size_t n);
/** Attend n octets, ou une ligne entière (sans sa fin, « \r\n » ou « \n ») ; *n reçoit sa longueur. */
int hcs_serie_lire(HBus *b, uint8_t *octets, size_t n);
int hcs_serie_ligne(HBus *b, char *ligne, size_t place, size_t *n);
const char *hcs_erreur_bus(int code);
/** Le verrou de la table des textes écrits (on y réserve de la mémoire : ce n'est pas une section critique). */
void hcs_textes_prendre(void);
void hcs_textes_rendre(void);
/** Un défaut grave : la carte le dit, puis redémarre (la carte simulée s'arrête). */
H_SANS_RETOUR void hcs_arreter(const char *raison);

#endif
`;

/** La partie commune, ajoutée à la fin de humalis.c (sous H_CARTE). */
export const C_CARTE = String.raw`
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
static void hc_tour(HCorpsCarte corps, HZone *zone) {
  HEssai base;
  h_essai_base = &base;
  h_essai_entrer(&base);
  if (setjmp(base.saut) == 0) {
    corps();
    h_essai_sortir(&base);
    h_memoire_du_fil_liberer();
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
    if (h_ligne > 0) hc_journal("Erreur dans %s, ligne %d : %s", hc_qui, h_ligne, raison->car);
    else hc_journal("Erreur dans %s : %s", hc_qui, raison->car);
    h_memoire_du_fil_liberer();
  }
  h_essai_courant = NULL;
  h_essai_base = NULL;
  hz_vider(zone);
}

/* ─── Les variables de la carte ───────────────────────────────────────── */

HValeur hc_lire(const HValeur *variable) {
  hcs_verrouiller();
  HValeur v = *variable;
  hcs_deverrouiller();
  return v;
}

void hc_ecrire(HValeur *variable, HValeur valeur, const char *nom) {
  if (h_tas(valeur)) h_erreur("« %s » est une variable de la carte : elle garde un nombre ou un booléen.", nom);
  hcs_verrouiller();
  *variable = valeur;
  hcs_deverrouiller();
}

HValeur hc_liste_carte(HListe *l, HValeur *elements, size_t borne) {
  l->tete.references = H_IMMORTEL;
  l->tete.genre = H_LISTE;
  l->nombre = 0;
  l->capacite = borne;
  l->elements = elements;
  l->borne = borne;
  return h_objet(&l->tete);
}

HValeur hc_lire_liste(const HValeur *variable) {
  HListe *l = h_l(*variable);
  HValeur copie = h_liste_vide(l->borne);
  hcs_verrouiller();
  size_t n = l->nombre;
  for (size_t i = 0; i < n; i++) h_l(copie)->elements[i] = l->elements[i];
  hcs_deverrouiller();
  h_l(copie)->nombre = n;
  return copie;
}

void hc_ajouter_liste(HValeur *variable, HValeur valeur, const char *nom) {
  HListe *l = h_l(*variable);
  if (h_tas(valeur)) h_erreur("« %s » est une liste de la carte : elle garde des nombres ou des booléens.", nom);
  hcs_verrouiller();
  bool pleine = l->nombre >= l->borne;
  if (!pleine) l->elements[l->nombre++] = valeur;
  hcs_deverrouiller();
  if (pleine) h_erreur("la liste est pleine : %zu élément%s au plus.", l->borne, l->borne > 1 ? "s" : "");
}

void hc_retirer_liste(HValeur *variable, HValeur valeur) {
  HListe *l = h_l(*variable);
  hcs_verrouiller();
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
  if (h_tas(valeur)) h_erreur("« %s » est une liste de la carte : elle garde des nombres ou des booléens.", nom);
  if (!h_est_nombre(position)) h_position_refusee(position, *variable);
  double p = h_double(position);
  hcs_verrouiller();
  bool bonne = p == (double)(long)p && p >= 1 && p <= (double)l->nombre;
  if (bonne) l->elements[(size_t)p - 1] = valeur;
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

void hc_regler(int i, HValeur pourcents) {
  const HBroche *b = hc_broche(i);
  if (!h_est_nombre(pourcents)) h_erreur("« regler %s » attend un rapport en pourcents.", b->nom);
  double p = h_double(pourcents);
  if (p != p) h_erreur("« regler %s » : le rapport n'est pas un nombre.", b->nom);
  if (p < b->min || p > b->max) {
    double ramene = p < b->min ? b->min : b->max;
    char demande[32], borne[32];
    h_nombre_ecrit(h_nombre(p), demande);
    h_nombre_ecrit(h_nombre(ramene), borne);
    hc_journal("« %s » : %s %% demandé, ramené à %s %% (ses bornes, ligne %d).", b->nom, demande, borne, b->ligne);
    p = ramene;
  }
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

/* ─── Les bus et les appareils (niveau 2) ─────────────────────────────── */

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

/* ─── Les tâches et les événements ────────────────────────────────────── */

static void *hc_file_evenements = NULL;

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
  static H_PAR_FIL HZone zone;
  hz_preparer(&zone, hc_m->zone_evenements, hc_m->octets_evenements, "les événements");
  hz_courante = &zone;
  for (;;) {
    int i;
    hcs_prendre(hc_file_evenements, &i);
    const HEvenementCarte *e = &hc_m->evenements[i];
    hc_qui = e->description;
    hc_tache = NULL;
    hc_tour(e->corps, &zone);
  }
}

int hc_lancer(HMicrologiciel *m) {
  hc_m = m;
  hz_preparer(&hz_commune, m->zone_commune, m->octets_commune, "la zone commune");
  static HZone demarrage;
  hz_preparer(&demarrage, m->zone_demarrage, m->octets_demarrage, "le démarrage");
  hcs_preparer(m);
  for (int i = 0; i < m->nombre_broches && i < 64; i++) hc_sorties[i] = false;
  if (m->chien) hcs_chien(m->chien);
  /* Le démarrage : le bloc « micrologiciel », une fois. */
  hz_courante = &demarrage;
  hc_qui = "le démarrage (micrologiciel)";
  hc_tache = NULL;
  hc_tour(m->demarrage, &demarrage);
  /* Puis les tâches, les interruptions et les minuteries. */
  if (m->nombre_evenements) {
    size_t place = hcs_place_file(16, sizeof(int));
    hz_courante = &hz_commune;
    void *memoire = hz_allouer(place);
    hc_file_evenements = hcs_file(memoire, 16, sizeof(int));
    hcs_creer_tache("evenements", hc_corps_evenements, NULL, m->pile_evenements, m->octets_pile_evenements, 20, -1);
  }
  for (int i = 0; i < m->nombre_taches; i++) {
    HTacheCarte *t = &m->taches[i];
    hcs_creer_tache(t->nom, hc_corps_tache, t, t->pile, t->octets_pile, t->priorite, t->coeur);
  }
  if (m->nombre_evenements) hcs_activer_evenements(m, hc_file_evenements);
  return hcs_tourner(m);
}
#endif
`;
