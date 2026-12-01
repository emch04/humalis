/**
 * humalis.c : les suites paresseuses (« rend suite de … », « produire n », « lignes du fichier "x" »).
 *
 * Deux sortes, sous le même type d'objet H_SUITE :
 * - une suite produite par une fonction : un fil producteur dédié qui alterne en coroutine sous h_verrou
 *   avec deux variables de condition (tour_producteur / tour_consommateur).
 *   Pour une suite avec effets visibles (affichage, fichier, attente…), lot_max = 1 (pas-à-pas strict).
 *   Pour une suite sans effet visible, le producteur remplit des lots progressifs (1 -> 8 -> 64 -> lot_max)
 *   avant de rendre la main, divisant par plusieurs centaines les passages de fil tout en conservant
 *   toute erreur ou « quitter » à sa place exacte (après les valeurs produites avant elle).
 *   « arreter » ou la libération de la suite réveille aussitôt le producteur qui remonte proprement
 *   par h_remonter_au_bas(2, 0) et libère toutes ses variables locales ;
 * - « lignes du fichier "x" » : un lecteur incrémental par morceaux de 64 Ko, sans fil d'exécution
 *   (fonctionne aussi en WebAssembly). Le fichier est ouvert à la première lecture et fermé à la fin
 *   ou dès que la boucle s'arrête.
 */
export const C_SUITES = String.raw`
/* ─── Les suites paresseuses ──────────────────────────────────────────── */

typedef struct HSuite {
  HObjet tete;
  bool est_fichier;
  bool fermee;
  /* Suite fichier (« lignes du fichier "x" »). */
  char *chemin;
#ifndef H_SANS_SYSTEME
  FILE *fichier;
#endif
  bool ouvert;
  bool fin_fichier;
  char *tampon;
  char *reste;
  size_t reste_n;
  size_t reste_cap;
  /* Suite productrice (« rend suite de … »). */
  HCorpsTache corps;
  size_t nombre;
  HValeur *valeurs;
  HValeur *lot;
  size_t lot_max;
  size_t lot_cible;
  size_t lot_lus;
  size_t lot_ecrits;
  HValeur raison;
  int ligne_erreur;
  bool quitte;
  int code;
  bool demarree;
  bool terminee;
  bool joint;
  bool demande;
#ifdef H_FILS
  pthread_t fil;
  pthread_cond_t tour_producteur;
  pthread_cond_t tour_consommateur;
#endif
} HSuite;

#ifdef H_FILS
static H_PAR_FIL HSuite *h_suite_courante = NULL;

static void *h_fil_suite(void *p) {
  HSuite *s = p;
  pthread_mutex_lock(&h_verrou);
  h_suite_courante = s;
  while (!s->demande && !s->fermee) pthread_cond_wait(&s->tour_producteur, &h_verrou);
  if (!s->fermee) {
    s->demande = false;
    HEssai base;
    h_essai_base = &base;
    h_essai_entrer(&base);
    if (setjmp(base.saut) == 0) {
      (void)s->corps(s->valeurs);
      h_essai_sortir(&base);
    } else if (base.genre == 2 || base.genre == 3 || s->fermee) {
      /* Arrêtée proprement par « arreter » ou fin de portée. */
    } else if (base.genre == 1) {
      s->quitte = true;
      s->code = base.code;
    } else {
      h_garder(base.raison);
      s->raison = base.raison;
      s->ligne_erreur = h_ligne;
    }
    h_memoire_du_fil_liberer();
  }
  h_suite_courante = NULL;
  s->terminee = true;
  pthread_cond_signal(&s->tour_consommateur);
  pthread_mutex_unlock(&h_verrou);
  return NULL;
}
#endif

HValeur h_suite_creer(HCorpsTache corps, size_t nombre, const HValeur *valeurs, size_t lot_max) {
#ifndef H_FILS
  (void)corps; (void)nombre; (void)valeurs; (void)lot_max;
  h_erreur("« produire » (une suite) : ce programme a été compilé sans fils d'exécution (WebAssembly, ou sans système) ; les suites productrices n'y existent pas.");
#else
  HSuite *s = calloc(1, sizeof *s);
  if (!s) exit(70);
  H_NAISSANCE();
  s->tete.references = 1;
  s->tete.genre = H_SUITE;
  s->corps = corps;
  s->nombre = nombre;
  s->lot_max = lot_max > 0 ? lot_max : 1;
  s->lot_cible = 1;
  s->lot = h_allouer(s->lot_max * sizeof(HValeur));
  s->raison = H_RIEN_V;
  if (nombre > 0) {
    s->valeurs = h_allouer(nombre * sizeof(HValeur));
    for (size_t i = 0; i < nombre; i++) {
      h_garder(valeurs[i]);
      s->valeurs[i] = valeurs[i];
    }
  }
  pthread_cond_init(&s->tour_producteur, NULL);
  pthread_cond_init(&s->tour_consommateur, NULL);
  return h_temporaire(h_objet(&s->tete));
#endif
}

void h_produire(HValeur valeur) {
#ifndef H_FILS
  (void)valeur;
  h_erreur("« produire » : ce programme a été compilé sans fils d'exécution.");
#else
  HSuite *s = h_suite_courante;
  if (!s) h_erreur("« produire » ne peut s'exécuter que dans une suite.");
  if (s->fermee) h_remonter_au_bas(2, 0);
  h_garder(valeur);
  s->lot[s->lot_ecrits++] = valeur;
  if (s->lot_ecrits < s->lot_cible) return;
  pthread_cond_signal(&s->tour_consommateur);
  while (!s->demande && !s->fermee) pthread_cond_wait(&s->tour_producteur, &h_verrou);
  if (s->fermee) h_remonter_au_bas(2, 0);
  s->demande = false;
#endif
}

HValeur h_lignes_du_fichier(HValeur chemin) {
#ifdef H_SANS_SYSTEME
  (void)chemin;
  h_sans_systeme("lignes du fichier");
#else
  const char *c = h_chemin(chemin);
  size_t n = strlen(c);
  HSuite *s = calloc(1, sizeof *s);
  if (!s) exit(70);
  H_NAISSANCE();
  s->tete.references = 1;
  s->tete.genre = H_SUITE;
  s->est_fichier = true;
  s->raison = H_RIEN_V;
  s->chemin = h_allouer(n + 1);
  memcpy(s->chemin, c, n + 1);
  return h_temporaire(h_objet(&s->tete));
#endif
}

static void h_suite_fermer_objet(HSuite *s) {
  if (s->est_fichier) {
    s->fermee = true;
#ifndef H_SANS_SYSTEME
    if (s->fichier) {
      fclose(s->fichier);
      s->fichier = NULL;
    }
#endif
    free(s->tampon);
    s->tampon = NULL;
    free(s->reste);
    s->reste = NULL;
    s->reste_n = 0;
    s->reste_cap = 0;
    return;
  }
  s->fermee = true;
  while (s->lot_lus < s->lot_ecrits) {
    h_lacher(s->lot[s->lot_lus]);
    s->lot[s->lot_lus++] = H_RIEN_V;
  }
  s->lot_lus = 0;
  s->lot_ecrits = 0;
#ifdef H_FILS
  if (s->demarree && !s->terminee) {
    bool a_verrouille = false;
    if (!h_verrou_tenu) {
      pthread_mutex_lock(&h_verrou);
      a_verrouille = true;
    }
    pthread_cond_signal(&s->tour_producteur);
    while (!s->terminee) pthread_cond_wait(&s->tour_consommateur, &h_verrou);
    if (a_verrouille) pthread_mutex_unlock(&h_verrou);
  }
  if (s->demarree && !s->joint) {
    pthread_join(s->fil, NULL);
    s->joint = true;
  }
#endif
}

void h_suite_fermer(HValeur source) {
  if (source.genre != H_SUITE) return;
  h_suite_fermer_objet((HSuite *)source.v.o);
}

#ifndef H_SANS_SYSTEME
static bool h_suite_fichier_suivant(HSuite *s, HValeur *variable) {
  if (s->fermee) return false;
  if (!s->ouvert) {
    s->ouvert = true;
    struct stat etat;
    if (stat(s->chemin, &etat) == 0 && S_ISDIR(etat.st_mode)) {
      s->fermee = true;
      h_erreur("« lignes du fichier » : impossible de lire « %s » (%s).", s->chemin, h_raison_fichier(EISDIR));
    }
    s->fichier = fopen(s->chemin, "rb");
    if (!s->fichier) {
      s->fermee = true;
      h_erreur("« lignes du fichier » : impossible de lire « %s » (%s).", s->chemin, h_raison_fichier(errno));
    }
    s->tampon = h_allouer(65536);
  }
  for (;;) {
    char *nl = s->reste_n > 0 ? memchr(s->reste, '\n', s->reste_n) : NULL;
    if (nl) {
      size_t longueur = (size_t)(nl - s->reste);
      size_t utile = (longueur > 0 && s->reste[longueur - 1] == '\r') ? longueur - 1 : longueur;
      HValeur ligne = h_texte_utf8(s->reste, utile);
      size_t apres = s->reste_n - (longueur + 1);
      if (apres > 0) memmove(s->reste, nl + 1, apres);
      s->reste_n = apres;
      h_changer(variable, ligne);
      return true;
    }
    if (s->fin_fichier) {
      if (s->reste_n > 0) {
        size_t utile = (s->reste[s->reste_n - 1] == '\r') ? s->reste_n - 1 : s->reste_n;
        HValeur ligne = h_texte_utf8(s->reste, utile);
        s->reste_n = 0;
        h_changer(variable, ligne);
        return true;
      }
      h_suite_fermer_objet(s);
      return false;
    }
    size_t lus = fread(s->tampon, 1, 65536, s->fichier);
    if (lus == 0) {
      int err = ferror(s->fichier) ? errno : 0;
      fclose(s->fichier);
      s->fichier = NULL;
      s->fin_fichier = true;
      if (err) {
        h_suite_fermer_objet(s);
        h_erreur("« lignes du fichier » : impossible de lire « %s » (%s).", s->chemin, h_raison_fichier(err));
      }
      continue;
    }
    if (s->reste_n + lus > s->reste_cap) {
      size_t cap = s->reste_cap ? s->reste_cap * 2 : 65536;
      while (cap < s->reste_n + lus) cap *= 2;
      s->reste = h_agrandir(s->reste, cap);
      s->reste_cap = cap;
    }
    memcpy(s->reste + s->reste_n, s->tampon, lus);
    s->reste_n += lus;
  }
}
#endif

bool h_suite_suivant(HValeur source, HValeur *variable) {
  if (source.genre != H_SUITE) h_erreur("« pour chaque … dans » attend une suite ; %s n'en est pas une.", h_extrait(source));
  HSuite *s = (HSuite *)source.v.o;
  if (s->est_fichier) {
#ifdef H_SANS_SYSTEME
    (void)variable;
    h_sans_systeme("lignes du fichier");
#else
    return h_suite_fichier_suivant(s, variable);
#endif
  }
#ifndef H_FILS
  (void)variable;
  return false;
#else
  if (s->fermee) return false;
  /* Chemin rapide : valeur déjà prête dans le lot courant, sans aucun passage de fil. */
  if (s->lot_lus < s->lot_ecrits) {
    HValeur v = s->lot[s->lot_lus];
    s->lot[s->lot_lus++] = H_RIEN_V;
    h_changer(variable, v);
    h_lacher(v);
    return true;
  }
  if (!s->terminee) {
    s->lot_lus = 0;
    s->lot_ecrits = 0;
    if (s->demarree && s->lot_cible < s->lot_max) {
      size_t suiv = s->lot_cible * 8;
      s->lot_cible = suiv < s->lot_max ? suiv : s->lot_max;
    }
    s->demande = true;
    if (!s->demarree) {
      s->demarree = true;
      pthread_attr_t attributs;
      pthread_attr_init(&attributs);
      pthread_attr_setstacksize(&attributs, 8u * 1024u * 1024u);
      if (pthread_create(&s->fil, &attributs, h_fil_suite, s) != 0) {
        pthread_attr_destroy(&attributs);
        s->fermee = true;
        s->terminee = true;
        s->joint = true;
        h_erreur("impossible de créer un fil d'exécution pour la suite.");
      }
      pthread_attr_destroy(&attributs);
    } else {
      pthread_cond_signal(&s->tour_producteur);
    }
    while (s->lot_ecrits == 0 && !s->terminee) pthread_cond_wait(&s->tour_consommateur, &h_verrou);
    if (s->lot_lus < s->lot_ecrits) {
      HValeur v = s->lot[s->lot_lus];
      s->lot[s->lot_lus++] = H_RIEN_V;
      h_changer(variable, v);
      h_lacher(v);
      return true;
    }
  }
  if (!s->joint) {
    pthread_join(s->fil, NULL);
    s->joint = true;
  }
  if (s->quitte) h_quitter(h_entier(s->code));
  if (s->raison.genre != H_RIEN) {
    HValeur raison = s->raison;
    s->raison = H_RIEN_V;
    if (s->ligne_erreur > 0) h_ligne = s->ligne_erreur;
    h_remonter(h_essai_courant, raison);
  }
  return false;
#endif
}

static void h_liberer_suite(HObjet *o) {
  HSuite *s = (HSuite *)o;
  h_suite_fermer_objet(s);
  free(s->chemin);
  for (size_t i = 0; i < s->nombre; i++) h_lacher(s->valeurs[i]);
  free(s->valeurs);
  free(s->lot);
  h_lacher(s->raison);
#ifdef H_FILS
  if (!s->est_fichier) {
    pthread_cond_destroy(&s->tour_producteur);
    pthread_cond_destroy(&s->tour_consommateur);
  }
#endif
}
`;
