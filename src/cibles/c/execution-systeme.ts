/**
 * humalis.c, sixième partie : les dates, les fichiers, l'environnement et « attendre ».
 *
 * Compilé avec -DH_SANS_SYSTEME (le WebAssembly sans système, un microcontrôleur), il garde les dates et refuse les
 * fichiers avec un message clair.
 */
export const C_SYSTEME = String.raw`
/* ─── Les dates ───────────────────────────────────────────────────────── */

/** Les jours depuis le 1er janvier 1970 (calendrier grégorien, sans fuseau). */
static int64_t h_jours_depuis_1970(int64_t a, int64_t m, int64_t j) {
  a -= m <= 2;
  int64_t ere = (a >= 0 ? a : a - 399) / 400;
  int64_t annee_ere = a - ere * 400;
  int64_t jour_annee = (153 * (m + (m > 2 ? -3 : 9)) + 2) / 5 + j - 1;
  int64_t jour_ere = annee_ere * 365 + annee_ere / 4 - annee_ere / 100 + jour_annee;
  return ere * 146097 + jour_ere - 719468;
}

static void h_date_de_jours(int64_t z, int64_t *a, int64_t *m, int64_t *j) {
  z += 719468;
  int64_t ere = (z >= 0 ? z : z - 146096) / 146097;
  int64_t jour_ere = z - ere * 146097;
  int64_t annee_ere = (jour_ere - jour_ere / 1460 + jour_ere / 36524 - jour_ere / 146096) / 365;
  int64_t jour_annee = jour_ere - (365 * annee_ere + annee_ere / 4 - annee_ere / 100);
  int64_t mp = (5 * jour_annee + 2) / 153;
  *j = jour_annee - (153 * mp + 2) / 5 + 1;
  *m = mp < 10 ? mp + 3 : mp - 9;
  *a = annee_ere + ere * 400 + (*m <= 2);
}

static int64_t h_jours_du_mois(int64_t a, int64_t m) {
  return h_jours_depuis_1970(m == 12 ? a + 1 : a, m == 12 ? 1 : m + 1, 1) - h_jours_depuis_1970(a, m, 1);
}

/** Deux chiffres, ou -1. */
static int h_paire(const char *s) {
  return s[0] >= '0' && s[0] <= '9' && s[1] >= '0' && s[1] <= '9' ? (s[0] - '0') * 10 + s[1] - '0' : -1;
}

/**
 * Un instant avec son fuseau (« 2026-12-10T23:00:00Z ») est le 11 décembre à Paris : son jour ici, comme « heure de ».
 * Un jour seul, ou une heure sans fuseau, reste le jour écrit : faux. « AAAA-MM-JJ » est déjà vérifié.
 */
static bool h_jour_d_un_instant(const char *s, int64_t *jours) {
  if (s[10] != 'T' && s[10] != 't' && s[10] != ' ') return false;
  int a = atoi(s), m = h_paire(s + 5), j = h_paire(s + 8), h = h_paire(s + 11), mn = h < 0 || s[13] != ':' ? -1 : h_paire(s + 14), sec = 0;
  if (m < 1 || m > 12 || j < 1 || j > 31 || h < 0 || h > 23 || mn < 0 || mn > 59) return false;
  s += 16;
  if (*s == ':') {
    sec = h_paire(s + 1);
    if (sec < 0 || sec > 59) return false;
    s += 3;
    if (*s == '.') for (s++; *s >= '0' && *s <= '9'; s++) { }
  }
  int64_t decalage = 0;
  if (*s == '+' || *s == '-') {
    int signe = *s == '-' ? -1 : 1, dh = h_paire(s + 1), dm = dh < 0 ? -1 : h_paire(s + (s[3] == ':' ? 4 : 3));
    if (dh < 0 || dm < 0 || s[s[3] == ':' ? 6 : 5]) return false;
    decalage = signe * (dh * 3600 + dm * 60);
  } else if ((*s != 'Z' && *s != 'z') || s[1]) return false;
  time_t horloge = (time_t)((h_jours_depuis_1970(a, m, 1) + j - 1) * 86400 + h * 3600 + mn * 60 + sec - decalage);
  struct tm local;
#ifdef _WIN32
  if (localtime_s(&local, &horloge) != 0) return false;
#else
  h_verrouiller_fuseau();
  bool ok = localtime_r(&horloge, &local) != NULL;
  h_deverrouiller_fuseau();
  if (!ok) return false;
#endif
  *jours = h_jours_depuis_1970(local.tm_year + 1900, local.tm_mon + 1, local.tm_mday);
  return true;
}

/** « AAAA-MM-JJ » au début du texte, lu comme new Date(…T00:00:00) : le jour peut déborder sur le mois suivant. */
static bool h_lire_date(HValeur v, int64_t *jours) {
  if (v.genre != H_TEXTE || h_t(v)->octets < 10) return false;
  const char *s = h_t(v)->car;
  for (int i = 0; i < 10; i++) {
    if (i == 4 || i == 7) { if (s[i] != '-') return false; }
    else if (s[i] < '0' || s[i] > '9') return false;
  }
  if (h_jour_d_un_instant(s, jours)) return true;
  int64_t a = atoi(s), m = (s[5] - '0') * 10 + (s[6] - '0'), j = (s[8] - '0') * 10 + (s[9] - '0');
  if (m < 1 || m > 12 || j < 1 || j > 31) return false;
  *jours = h_jours_depuis_1970(a, m, 1) + j - 1;
  return true;
}

static HValeur h_date_texte(int64_t jours) {
  int64_t a, m, j;
  h_date_de_jours(jours, &a, &m, &j);
  char t[40];
  snprintf(t, sizeof t, "%04lld-%02lld-%02lld", (long long)a, (long long)m, (long long)j);
  return h_texte_n(t, strlen(t));
}

HValeur h_formater_date(HValeur v) {
  if (v.genre == H_RIEN || (v.genre == H_TEXTE && h_t(v)->octets == 0)) return h_texte("");
  int64_t jours;
  if (!h_lire_date(v, &jours)) return h_en_texte(v);
  static const char *mois[] = { "janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre" };
  int64_t a, m, j;
  h_date_de_jours(jours, &a, &m, &j);
  char t[64];
  snprintf(t, sizeof t, "%lld %s %lld", (long long)j, mois[m - 1], (long long)a);
  return h_texte_n(t, strlen(t));
}

HValeur h_date_du_jour(void) {
  time_t maintenant = time(NULL);
  struct tm local;
#ifdef _WIN32
  localtime_s(&local, &maintenant);
#else
  h_verrouiller_fuseau();
  localtime_r(&maintenant, &local);
  h_deverrouiller_fuseau();
#endif
  char t[16];
  strftime(t, sizeof t, "%Y-%m-%d", &local);
  return h_texte_n(t, strlen(t));
}

HValeur h_maintenant(void) {
  struct timespec ts;
  timespec_get(&ts, TIME_UTC);
  int64_t secondes = (int64_t)ts.tv_sec;
  int64_t jours = secondes >= 0 ? secondes / 86400 : (secondes - 86399) / 86400;
  int64_t reste = secondes - jours * 86400;
  int64_t a, m, j;
  h_date_de_jours(jours, &a, &m, &j);
  char t[128];  /* la place du pire cas que gcc envisage */
  snprintf(t, sizeof t, "%04lld-%02lld-%02lldT%02lld:%02lld:%02lld.%03ldZ", (long long)a, (long long)m, (long long)j, (long long)(reste / 3600), (long long)(reste / 60 % 60), (long long)(reste % 60), (long)(ts.tv_nsec / 1000000));
  return h_texte_n(t, strlen(t));
}

#if !defined(__wasi__) && !defined(__wasm__) && !defined(H_SANS_SYSTEME) && !defined(_WIN32)
/* TZ est partagé par les tâches. Les lectures voisines attendent sa restauration. */
static bool h_zone_iana(const char *nom) {
  if (!nom || !strchr("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz", nom[0]) || !nom[0]) return false;
  if (nom[strspn(nom, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_+/-")] || strstr(nom, "//") ||
      strncmp(nom, "posix/", 6) == 0 || strncmp(nom, "right/", 6) == 0 || strcmp(nom, "localtime") == 0) return false;
  const char *dossier = getenv("TZDIR");
  char chemin[1024], signature[4];
  int taille = snprintf(chemin, sizeof chemin, "%s/%s", dossier ? dossier : "/usr/share/zoneinfo", nom);
  if (taille < 0 || (size_t)taille >= sizeof chemin) return false;
  struct stat infos;
  if (stat(chemin, &infos) != 0 || !S_ISREG(infos.st_mode)) return false;
  FILE *fichier = fopen(chemin, "rb");
  if (!fichier) return false;
  bool connu = fread(signature, 1, sizeof signature, fichier) == sizeof signature && memcmp(signature, "TZif", 4) == 0;
  fclose(fichier);
  return connu;
}

static const char *h_zone_ecrite(HValeur zone) {
  if (zone.genre == H_TEXTE && strlen(h_t(zone)->car) == h_t(zone)->octets) return h_t(zone)->car;
  return "";
}

typedef struct {
  char *avant;
  bool change;
} HFuseau;

/** Même en cas de refus, le fuseau est restauré avant que l'erreur ne remonte. */
static bool h_ouvrir_fuseau(HFuseau *etat, const char *zone) {
  h_verrouiller_fuseau();
  *etat = (HFuseau){ NULL, false };
  if (!zone) return true;
  if (!h_zone_iana(zone)) { h_deverrouiller_fuseau(); return false; }
  const char *avant = getenv("TZ");
  if (avant && !(etat->avant = strdup(avant))) { h_deverrouiller_fuseau(); return false; }
  if (setenv("TZ", zone, 1) != 0) {
    free(etat->avant);
    h_deverrouiller_fuseau();
    return false;
  }
  etat->change = true;
  tzset();
  return true;
}

static void h_fermer_fuseau(HFuseau etat) {
  int erreur = 0;
  if (etat.change) {
    erreur = etat.avant ? setenv("TZ", etat.avant, 1) : unsetenv("TZ");
    free(etat.avant);
    tzset();
  }
  h_deverrouiller_fuseau();
  if (erreur) h_erreur("impossible de rétablir le fuseau horaire de l’appareil.");
}

HValeur h_fuseau_horaire(void) {
  // TZ peut contenir un nom explicite. À défaut, l'appareil indique souvent le fichier IANA par un lien.
  char nom[1024] = "";
  h_verrouiller_fuseau();
  const char *zone = getenv("TZ");
  if (zone && zone[0] == ':') zone++;
  if (h_zone_iana(zone)) snprintf(nom, sizeof nom, "%s", zone);
  if (!nom[0]) {
    char chemin[1024];
    ssize_t n = readlink("/etc/localtime", chemin, sizeof chemin - 1);
    if (n > 0) {
      chemin[n] = '\0';
      const char *segment = strstr(chemin, "zoneinfo/");
      if (segment && h_zone_iana(segment + 9)) snprintf(nom, sizeof nom, "%s", segment + 9);
    }
  }
  if (!nom[0]) {
    FILE *fichier = fopen("/etc/timezone", "r");
    if (fichier) {
      if (fgets(nom, sizeof nom, fichier)) nom[strcspn(nom, "\r\n")] = '\0';
      fclose(fichier);
    }
    if (!h_zone_iana(nom)) snprintf(nom, sizeof nom, "UTC");
  }
  h_deverrouiller_fuseau();
  if (!strcmp(nom, "Etc/UTC") || !strcmp(nom, "Etc/GMT") || !strcmp(nom, "GMT")) return h_texte("UTC");
  return h_texte_n(nom, strlen(nom));
}

/** Lit les composantes d'une minute grégorienne sans interpréter de fuseau. */
static bool h_lire_minute(const char *s, char separateur, int64_t *secondes) {
  if (strlen(s) < 16) return false;
  for (int i = 0; i < 16; i++) {
    char fixe = i == 4 || i == 7 ? '-' : i == 10 ? separateur : i == 13 ? ':' : 0;
    if (fixe ? s[i] != fixe : s[i] < '0' || s[i] > '9') return false;
  }
  int a = atoi(s), m = atoi(s + 5), j = atoi(s + 8), h = atoi(s + 11), mn = atoi(s + 14);
  if (!a || m < 1 || m > 12 || j < 1 || j > h_jours_du_mois(a, m) || h > 23 || mn > 59) return false;
  *secondes = h_jours_depuis_1970(a, m, j) * 86400 + h * 3600 + mn * 60;
  return true;
}

static int h_deux_chiffres(const char *s) {
  return strspn(s, "0123456789") >= 2 ? (s[0] - '0') * 10 + s[1] - '0' : -1;
}

static bool h_lire_instant(const char *s, int64_t *secondes) {
  if (!h_lire_minute(s, 'T', secondes)) return false;
  s += 16;
  if (*s == ':') {
    int sec = h_deux_chiffres(++s);
    if (sec < 0 || sec > 59) return false;
    *secondes += sec;
    s += 2;
    if (*s == '.') {
      size_t chiffres = strspn(++s, "0123456789");
      if (!chiffres) return false;
      s += chiffres;
    }
  }
  if (!strcmp(s, "Z")) return true;
  int signe = *s == '+' ? 1 : *s == '-' ? -1 : 0;
  if (!signe) return false;
  int h = h_deux_chiffres(++s);
  if (h < 0 || h > 23) return false;
  s += 2;
  if (*s == ':') s++;
  int min = h_deux_chiffres(s);
  if (min < 0 || min > 59 || s[2]) return false;
  *secondes -= signe * (h * 3600 + min * 60);
  return true;
}

HValeur h_heure_fuseau(HValeur instant, HValeur zone, bool nommee) {
  const char *nom = nommee ? h_zone_ecrite(zone) : NULL;
  int64_t secondes;
  if (!h_lire_instant(h_zone_ecrite(instant), &secondes))
    h_erreur("« heure de » attend un instant ; %s n’en est pas un.", h_extrait(instant));
  HFuseau etat;
  if (!h_ouvrir_fuseau(&etat, nom)) h_erreur("le fuseau « %s » est inconnu.", nom);
  struct tm locale;
  time_t horloge = (time_t)secondes;
  bool ok = localtime_r(&horloge, &locale) != NULL;
  h_fermer_fuseau(etat);
  if (!ok) h_erreur("« heure de » attend un instant ; %s n’en est pas un.", h_extrait(instant));
  char heure[6];
  strftime(heure, sizeof heure, "%H:%M", &locale);
  return h_texte_n(heure, strlen(heure));
}

static bool h_projection_locale(int64_t secondes, int64_t *murale) {
  struct tm locale;
  time_t horloge = (time_t)secondes;
  if (!localtime_r(&horloge, &locale)) return false;
  *murale = h_jours_depuis_1970(locale.tm_year + 1900, locale.tm_mon + 1, locale.tm_mday) * 86400
    + locale.tm_hour * 3600 + locale.tm_min * 60 + locale.tm_sec;
  return true;
}

HValeur h_date_et_heure(HValeur date, HValeur zone) {
  const char *nom = h_zone_ecrite(zone), *texte = h_zone_ecrite(date);
  int64_t murale;
  if (strlen(texte) != 16 || !h_lire_minute(texte, ' ', &murale))
    h_erreur("« date et heure » attend une date au format AAAA-MM-JJ HH:MM ; « %s » n’en est pas une.", texte);
  HFuseau etat;
  if (!h_ouvrir_fuseau(&etat, nom)) h_erreur("le fuseau « %s » est inconnu.", nom);
  int64_t retenu = INT64_MAX;
  for (int delta = -86400; delta <= 86400; delta += 86400) {
    int64_t voisin = murale + delta, locale;
    if (!h_projection_locale(voisin, &locale)) continue;
    int64_t candidat = murale - (locale - voisin);
    if (candidat < retenu && h_projection_locale(candidat, &locale) && locale == murale) retenu = candidat;
  }
  h_fermer_fuseau(etat);
  if (retenu == INT64_MAX) h_erreur("la date et heure « %s » n’existe pas dans le fuseau « %s ».", texte, nom);
  int64_t jours = retenu >= 0 ? retenu / 86400 : (retenu - 86399) / 86400;
  int64_t reste = retenu - jours * 86400, a, m, j;
  h_date_de_jours(jours, &a, &m, &j);
  char iso[128];
  snprintf(iso, sizeof iso, "%04lld-%02lld-%02lldT%02lld:%02lld:%02lld.000Z",
    (long long)a, (long long)m, (long long)j, (long long)(reste / 3600), (long long)(reste / 60 % 60), (long long)(reste % 60));
  return h_texte_n(iso, strlen(iso));
}
#else
static H_SANS_RETOUR void h_sans_fuseau(void) {
  h_erreur("les fuseaux horaires demandent un système POSIX : compilez sans --wasm sur un système compatible.");
}
HValeur h_fuseau_horaire(void) { h_sans_fuseau(); }
HValeur h_heure_fuseau(HValeur instant, HValeur zone, bool nommee) { (void)instant; (void)zone; (void)nommee; h_sans_fuseau(); }
HValeur h_date_et_heure(HValeur date, HValeur zone) { (void)date; (void)zone; h_sans_fuseau(); }
#endif

HValeur h_decaler_date(HValeur date, HValeur nombre, int signe, const char *unite) {
  if (date.genre == H_RIEN || (date.genre == H_TEXTE && h_t(date)->octets == 0)) return h_texte("");
  int64_t jours;
  if (!h_lire_date(date, &jours)) return h_texte("");
  double n = trunc(h_en_double(nombre)) * signe;
  if (!isfinite(n)) return h_texte("");
  if (strcmp(unite, "mois") == 0) {
    int64_t a, m, j;
    h_date_de_jours(jours, &a, &m, &j);
    int64_t total = a * 12 + (m - 1) + (int64_t)n;
    int64_t na = total >= 0 ? total / 12 : (total - 11) / 12, nm = total - na * 12 + 1;
    int64_t max = h_jours_du_mois(na, nm);
    return h_date_texte(h_jours_depuis_1970(na, nm, j < max ? j : max));
  }
  return h_date_texte(jours + (int64_t)n * (strcmp(unite, "semaines") == 0 ? 7 : 1));
}

HValeur h_jours_entre(HValeur debut, HValeur fin) {
  if (debut.genre == H_RIEN || fin.genre == H_RIEN || (debut.genre == H_TEXTE && h_t(debut)->octets == 0) || (fin.genre == H_TEXTE && h_t(fin)->octets == 0)) return h_entier(0);
  int64_t a, b;
  if (!h_lire_date(debut, &a) || !h_lire_date(fin, &b)) return h_nombre(NAN);
  return h_entier(b - a);
}

static int64_t h_date_lue(const char *mot, HValeur date, int partie) {
  HValeur t = h_ou_vide(date);
  const char *s = h_t(t)->car;
  bool ok = h_t(t)->octets >= 10;
  for (int i = 0; ok && i < 10; i++) ok = (i == 4 || i == 7) ? s[i] == '-' : (s[i] >= '0' && s[i] <= '9');
  if (!ok) h_erreur("« %s » lit une date (AAAA-MM-JJ) ; %s n'en est pas une.", mot, h_extrait(date));
  int64_t jours, parties[3];
  if (h_jour_d_un_instant(s, &jours)) {
    h_date_de_jours(jours, &parties[0], &parties[1], &parties[2]);
    return parties[partie];
  }
  if (partie == 0) return atoi(s);
  if (partie == 1) return (s[5] - '0') * 10 + (s[6] - '0');
  return (s[8] - '0') * 10 + (s[9] - '0');
}

HValeur h_partie_date(HValeur date, int partie) {
  static const char *mots[] = { "annee de", "mois de", "jour du mois de" };
  return h_entier(h_date_lue(mots[partie], date, partie));
}

HValeur h_jour_de_la_semaine(HValeur date) {
  static const char *jours[] = { "dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi" };
  int64_t a = h_date_lue("jour de la semaine de", date, 0), m = h_date_lue("jour de la semaine de", date, 1), j = h_date_lue("jour de la semaine de", date, 2);
  /* Date.UTC déborde comme new Date : le mois 13 est janvier de l'année suivante. */
  int64_t total = a * 12 + (m - 1);
  int64_t na = total >= 0 ? total / 12 : (total - 11) / 12, nm = total - na * 12 + 1;
  int64_t z = h_jours_depuis_1970(na, nm, 1) + j - 1;
  int64_t w = (z % 7 + 7 + 4) % 7;
  return h_texte(jours[w]);
}

/* ─── Les fichiers et le système ──────────────────────────────────────── */

#ifndef H_SANS_SYSTEME
static const char *h_raison_fichier(int code) {
  switch (code) {
    case ENOENT: return "il n'existe pas";
    case EACCES: return "l'accès est refusé";
    case EISDIR: return "c'est un dossier";
    case ENOTDIR: return "un dossier du chemin n'existe pas";
    default: return strerror(code);
  }
}

#endif

const char *h_chemin(HValeur chemin) {
  HTexte *t = h_t(h_en_texte(chemin));
  if (memchr(t->car, 0, t->octets)) h_erreur("le chemin « %s… » contient un caractère nul (U+0000) : il est refusé, il désignerait un autre fichier.", t->car);
  return t->car;
}

#ifndef H_SANS_SYSTEME

HValeur h_lire_fichier(HValeur chemin, bool binaire) {
  const char *mot = binaire ? "lire les octets du fichier" : "lire le fichier";
  const char *c = h_chemin(chemin);
  struct stat etat;
  if (stat(c, &etat) == 0 && S_ISDIR(etat.st_mode)) h_erreur("« %s » : impossible de lire « %s » (%s).", mot, c, h_raison_fichier(EISDIR));
  FILE *f = fopen(c, "rb");
  if (!f) h_erreur("« %s » : impossible de lire « %s » (%s).", mot, c, h_raison_fichier(errno));
  HEcrit e;
  h_ecrit_debut(&e, 4096);
  char tampon[8192];
  size_t n;
  while ((n = fread(tampon, 1, sizeof tampon, f)) > 0) h_ecrit(&e, tampon, n);
  int erreur = ferror(f) ? errno : 0;
  fclose(f);
  if (erreur) h_erreur("« %s » : impossible de lire « %s » (%s).", mot, c, h_raison_fichier(erreur));
  return binaire ? h_octets_n(e.bloc->memoire, e.n) : h_texte_utf8(e.bloc->memoire, e.n);
}

void h_ecrire_fichier(HValeur chemin, HValeur texte, bool ajouter) {
  /* Un tableau de données s'écrit dans le format de l'extension (CSV, JSON, Parquet) : humalis-tableaux.c. */
  if (!ajouter && texte.genre == H_EXTERNE && ((HObjetExterne *)texte.v.o)->ecrire) {
    ((HObjetExterne *)texte.v.o)->ecrire(texte.v.o, chemin);
    return;
  }
  const char *c = h_chemin(chemin);
  const char *mot = ajouter ? "ajouter … au fichier" : "ecrire … dans le fichier";
  size_t n;
  const unsigned char *s = h_donnees_ou_texte(ajouter ? h_ou_vide(texte) : texte, &n);
  FILE *f = fopen(c, ajouter ? "ab" : "wb");
  if (!f) h_erreur("« %s » : impossible d'écrire « %s » (%s).", mot, c, h_raison_fichier(errno));
  bool ok = fwrite(s, 1, n, f) == n;
  if (ajouter) ok = ok && fputc('\n', f) != EOF;
  int erreur = errno;
  if (fclose(f) != 0) { ok = false; erreur = errno; }
  if (!ok) h_erreur("« %s » : impossible d'écrire « %s » (%s).", mot, c, h_raison_fichier(erreur));
}

HValeur h_fichiers_du_dossier(HValeur chemin) {
  const char *c = h_chemin(chemin);
  DIR *d = opendir(c);
  if (!d) h_erreur("« fichiers du dossier » : impossible de lire « %s » (%s).", c, h_raison_fichier(errno));
  HValeur l = h_liste_vide(16);
  struct dirent *entree;
  while ((entree = readdir(d)) != NULL) {
    if (strcmp(entree->d_name, ".") == 0 || strcmp(entree->d_name, "..") == 0) continue;
    h_liste_pousser(h_l(l), h_texte_utf8(entree->d_name, strlen(entree->d_name)));
  }
  closedir(d);
  /* L'ordre de sort() : par unités UTF-16. */
  HListe *x = h_l(l);
  for (size_t i = 1; i < x->nombre; i++) {
    HValeur v = x->elements[i];
    size_t j = i;
    while (j > 0 && h_comparer_utf16(x->elements[j - 1], v) > 0) { x->elements[j] = x->elements[j - 1]; j--; }
    x->elements[j] = v;
  }
  return l;
}

HValeur h_fichier_existe(HValeur chemin) {
  struct stat etat;
  return h_booleen(stat(h_chemin(chemin), &etat) == 0);
}

void h_creer_dossier(HValeur chemin) {
  const char *c = h_chemin(chemin);
  size_t n = strlen(c);
  char *partiel = h_bloc(n + 1);
  for (size_t i = 1; i <= n; i++) {
    if (c[i] != '/' && c[i] != '\0') continue;
    memcpy(partiel, c, i);
    partiel[i] = '\0';
    if (mkdir(partiel, 0777) != 0 && errno != EEXIST) h_erreur("« creer le dossier » : impossible de créer « %s » (%s).", c, h_raison_fichier(errno));
  }
  struct stat etat;
  if (stat(c, &etat) != 0 || !S_ISDIR(etat.st_mode)) h_erreur("« creer le dossier » : impossible de créer « %s » (%s).", c, strerror(EEXIST));
}

void h_supprimer_fichier(HValeur chemin) {
  const char *c = h_chemin(chemin);
  if (unlink(c) != 0) h_erreur("« supprimer le fichier » : impossible de supprimer « %s » (%s).", c, h_raison_fichier(errno));
}

#else

H_SANS_RETOUR static void h_sans_systeme(const char *mot) {
  h_erreur("« %s » : ce programme a été compilé sans système de fichiers.", mot);
}
HValeur h_lire_fichier(HValeur chemin, bool binaire) { (void)chemin; h_sans_systeme(binaire ? "lire les octets du fichier" : "lire le fichier"); }
void h_ecrire_fichier(HValeur chemin, HValeur texte, bool ajouter) { (void)chemin; (void)texte; h_sans_systeme(ajouter ? "ajouter … au fichier" : "ecrire … dans le fichier"); }
HValeur h_fichiers_du_dossier(HValeur chemin) { (void)chemin; h_sans_systeme("fichiers du dossier"); }
HValeur h_fichier_existe(HValeur chemin) { (void)chemin; return h_booleen(false); }
void h_creer_dossier(HValeur chemin) { (void)chemin; h_sans_systeme("creer le dossier"); }
void h_supprimer_fichier(HValeur chemin) { (void)chemin; h_sans_systeme("supprimer le fichier"); }

#endif

HValeur h_environnement(HValeur nom) {
  const char *cle = h_chemin(nom);
  h_verrouiller_fuseau();
  const char *v = getenv(cle);
  HValeur valeur = v ? h_texte_utf8(v, strlen(v)) : H_RIEN_V;
  h_deverrouiller_fuseau();
  return valeur;
}

`;
