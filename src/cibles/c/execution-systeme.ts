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

/** « AAAA-MM-JJ » au début du texte, lu comme new Date(…T00:00:00) : le jour peut déborder sur le mois suivant. */
static bool h_lire_date(HValeur v, int64_t *jours) {
  if (v.genre != H_TEXTE || h_t(v)->octets < 10) return false;
  const char *s = h_t(v)->car;
  for (int i = 0; i < 10; i++) {
    if (i == 4 || i == 7) { if (s[i] != '-') return false; }
    else if (s[i] < '0' || s[i] > '9') return false;
  }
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
  localtime_r(&maintenant, &local);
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
  char t[40];
  snprintf(t, sizeof t, "%04lld-%02lld-%02lldT%02lld:%02lld:%02lld.%03ldZ", (long long)a, (long long)m, (long long)j, (long long)(reste / 3600), (long long)(reste / 60 % 60), (long long)(reste % 60), (long)(ts.tv_nsec / 1000000));
  return h_texte_n(t, strlen(t));
}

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

static const char *h_chemin(HValeur chemin) { return h_t(h_en_texte(chemin))->car; }

#ifndef H_SANS_SYSTEME

HValeur h_lire_fichier(HValeur chemin) {
  const char *c = h_chemin(chemin);
  struct stat etat;
  if (stat(c, &etat) == 0 && S_ISDIR(etat.st_mode)) h_erreur("« lire le fichier » : impossible de lire « %s » (%s).", c, h_raison_fichier(EISDIR));
  FILE *f = fopen(c, "rb");
  if (!f) h_erreur("« lire le fichier » : impossible de lire « %s » (%s).", c, h_raison_fichier(errno));
  HEcrit e;
  h_ecrit_debut(&e, 4096);
  char tampon[8192];
  size_t n;
  while ((n = fread(tampon, 1, sizeof tampon, f)) > 0) h_ecrit(&e, tampon, n);
  int erreur = ferror(f) ? errno : 0;
  fclose(f);
  if (erreur) h_erreur("« lire le fichier » : impossible de lire « %s » (%s).", c, h_raison_fichier(erreur));
  return h_texte_utf8((char *)e.bloc->memoire, e.n);
}

void h_ecrire_fichier(HValeur chemin, HValeur texte, bool ajouter) {
  const char *c = h_chemin(chemin);
  const char *mot = ajouter ? "ajouter … au fichier" : "ecrire … dans le fichier";
  HValeur t = h_ou_vide(texte);
  FILE *f = fopen(c, ajouter ? "ab" : "wb");
  if (!f) h_erreur("« %s » : impossible d'écrire « %s » (%s).", mot, c, h_raison_fichier(errno));
  bool ok = fwrite(h_t(t)->car, 1, h_t(t)->octets, f) == h_t(t)->octets;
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
HValeur h_lire_fichier(HValeur chemin) { (void)chemin; h_sans_systeme("lire le fichier"); }
void h_ecrire_fichier(HValeur chemin, HValeur texte, bool ajouter) { (void)chemin; (void)texte; h_sans_systeme(ajouter ? "ajouter … au fichier" : "ecrire … dans le fichier"); }
HValeur h_fichiers_du_dossier(HValeur chemin) { (void)chemin; h_sans_systeme("fichiers du dossier"); }
HValeur h_fichier_existe(HValeur chemin) { (void)chemin; return h_booleen(false); }
void h_creer_dossier(HValeur chemin) { (void)chemin; h_sans_systeme("creer le dossier"); }
void h_supprimer_fichier(HValeur chemin) { (void)chemin; h_sans_systeme("supprimer le fichier"); }

#endif

HValeur h_environnement(HValeur nom) {
  const char *v = getenv(h_chemin(nom));
  return v ? h_texte_utf8(v, strlen(v)) : H_RIEN_V;
}

void h_attendre(HValeur millisecondes) {
  double ms = h_en_double(millisecondes);
  if (!isfinite(ms) || ms < 0) h_erreur("« attendre » : la durée est un nombre positif ; %s n'en est pas un.", h_extrait(millisecondes));
  fflush(stdout);
#ifndef H_SANS_SYSTEME
  struct timespec duree = { (time_t)(ms / 1000), (long)(fmod(ms, 1000) * 1000000) };
  while (nanosleep(&duree, &duree) != 0 && errno == EINTR) {}
#endif
}
`;
