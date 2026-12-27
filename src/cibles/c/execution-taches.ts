/**
 * humalis.c : les tâches et les canaux, avec la même sémantique que le programme Node
 * (src/cibles/programme/projet.ts, « Les tâches et les canaux ») :
 *
 * - une tâche travaille à côté ; elle avance chaque fois que les autres attendent ;
 * - « envoyer » ne fait jamais attendre ; « recevoir » attend une valeur (une erreur si le canal est fermé et vide) ;
 *   « pour chaque v dans m » finit à la fermeture du canal ;
 * - « arreter t » arrête la tâche à sa prochaine attente (elle est réveillée si elle attend un canal) ;
 * - « avec relance 3 fois » : une erreur la relance, au plus 3 fois ;
 * - l'erreur d'une tâche que personne n'attend est dite à la fin, et le programme rend 1 ;
 * - un programme qui attend ce qui n'arrivera jamais le dit, et rend 1.
 *
 * Un ordonnanceur à tour de rôle : les tâches prêtes passent dans l'ordre où elles le sont devenues ; quand aucune
 * n'est prête, les durées (« attendre 5 millisecondes ») s'écoulent. Chaque tâche a son fil d'exécution (sa pile),
 * mais un seul tourne à la fois : celui que désigne h_courante, sous le verrou.
 */
export const C_TACHES = String.raw`
/* ─── Les tâches et les canaux ────────────────────────────────────────── */

typedef enum { T_PRETE, T_COURT, T_CANAL, T_TACHE, T_DORT, T_CALME, T_FINIE } HEtatTache;
typedef enum { R_RIEN, R_VALEUR, R_FINI, R_ARRET, R_FORCE } HReveil;

typedef struct HCanal HCanal;

typedef struct HTache {
  HObjet tete;
  HEtatTache etat;
  HReveil reveil;
  struct HTache *suivante;        /* dans la file des tâches prêtes */
  struct HTache *suivante_canal;  /* dans la file d'attente d'un canal */
  struct HTache *attendue;        /* la tâche qu'elle attend */
  HCanal *canal;                  /* le canal qu'elle attend */
  HValeur recu;                   /* la valeur reçue en attendant */
  double echeance;                /* la fin de « attendre … » (en millisecondes) */
  unsigned long ordre;
  /** Réveillée pendant ce tour (une valeur reçue, une tâche finie) : elle repart un peu plus tard, comme dans Node. */
  unsigned long tour_reveil;
  bool reveil_differe;
  bool principale, arretee, attendue_par_quelqu_un, quitte, demarree;
  HValeur raison;                 /* l'erreur qui l'a arrêtée (un texte), ou rien */
  int code;
  const char *nom;
  int ligne, relances;
  HCorpsTache corps;
  size_t nombre;
  HValeur *valeurs;
#ifdef H_FILS
  pthread_t fil;
  pthread_cond_t tour;
#endif
} HTache;

struct HCanal {
  HObjet tete;
  HValeur *valeurs;
  size_t debut, nombre, capacite;
  bool ferme;
  HTache *premier, *dernier;      /* ceux qui attendent une valeur */
};

static HTache h_principale;
static HTache *h_courante = &h_principale;
static HTache *h_pretes = NULL, *h_pretes_fin = NULL;
static HTache **h_taches = NULL;
static size_t h_taches_nombre = 0, h_taches_capacite = 0;
static unsigned long h_ordre_dodo = 0;
/** Le tour en cours : il change chaque fois qu'une autre tâche prend la main. */
static unsigned long h_tour = 0;
static bool h_bloque = false, h_extinction = false;
#ifdef H_FILS
static pthread_mutex_t h_verrou = PTHREAD_MUTEX_INITIALIZER;
static bool h_verrou_tenu = false;
#endif

static double h_horloge_ms(void) {
  struct timespec ts;
#if defined(CLOCK_MONOTONIC) && !defined(H_SANS_SYSTEME)
  clock_gettime(CLOCK_MONOTONIC, &ts);
#else
  timespec_get(&ts, TIME_UTC);
#endif
  return (double)ts.tv_sec * 1000.0 + (double)ts.tv_nsec / 1e6;
}

static void h_rendre_prete(HTache *t, HReveil reveil) {
  t->etat = T_PRETE;
  t->reveil = reveil;
  t->reveil_differe = false;
  t->suivante = NULL;
  if (h_pretes_fin) h_pretes_fin->suivante = t;
  else h_pretes = t;
  h_pretes_fin = t;
}

static void h_canal_retirer(HCanal *c, HTache *t) {
  HTache **p = &c->premier, *avant = NULL;
  while (*p && *p != t) { avant = *p; p = &(*p)->suivante_canal; }
  if (!*p) return;
  *p = t->suivante_canal;
  if (c->dernier == t) c->dernier = avant;
  t->suivante_canal = NULL;
}

/** La prochaine tâche à tourner : une prête ; sinon, la durée la plus proche s'écoule ; sinon, le programme est bloqué. */
static HTache *h_prochaine(void) {
  for (;;) {
    if (h_pretes) {
      HTache *t = h_pretes;
      h_pretes = t->suivante;
      if (!h_pretes) h_pretes_fin = NULL;
      t->suivante = NULL;
      return t;
    }
    HTache *dort = h_principale.etat == T_DORT ? &h_principale : NULL;
    for (size_t i = 0; i < h_taches_nombre; i++) {
      HTache *t = h_taches[i];
      if (t->etat == T_DORT && (!dort || t->echeance < dort->echeance || (t->echeance == dort->echeance && t->ordre < dort->ordre))) dort = t;
    }
    if (dort) {
      double reste = dort->echeance - h_horloge_ms();
#ifndef H_SANS_SYSTEME
      if (reste > 0) {
        struct timespec duree = { (time_t)(reste / 1000), (long)(fmod(reste, 1000) * 1000000) };
        while (nanosleep(&duree, &duree) != 0 && errno == EINTR) {}
      }
#else
      (void)reste;
#endif
      double maintenant = h_horloge_ms();
      /* Toutes celles dont la durée est passée, dans l'ordre de leur échéance. */
      for (;;) {
        HTache *prochaine = h_principale.etat == T_DORT && h_principale.echeance <= maintenant ? &h_principale : NULL;
        for (size_t i = 0; i < h_taches_nombre; i++) {
          HTache *t = h_taches[i];
          if (t->etat == T_DORT && t->echeance <= maintenant && (!prochaine || t->echeance < prochaine->echeance || (t->echeance == prochaine->echeance && t->ordre < prochaine->ordre))) prochaine = t;
        }
        if (!prochaine) break;
        h_rendre_prete(prochaine, R_RIEN);
      }
      if (!h_pretes) h_rendre_prete(dort, R_RIEN);
      continue;
    }
    /* Plus rien de prêt, plus rien qui dort : le programme a fini, ou il attend ce qui n'arrivera jamais. */
    if (h_principale.etat == T_CALME) {
      h_principale.reveil = R_RIEN;
      return &h_principale;
    }
    h_bloque = true;
    if (h_principale.etat == T_CANAL && h_principale.canal) h_canal_retirer(h_principale.canal, &h_principale);
    h_principale.reveil = R_FORCE;
    return &h_principale;
  }
}

#ifdef H_FILS
static void *h_fil_tache(void *p);

/** Donne la main à t : son fil démarre, ou se réveille. */
static void h_activer(HTache *t) {
  if (!t->demarree) {
    t->demarree = true;
    pthread_attr_t attributs;
    pthread_attr_init(&attributs);
    pthread_attr_setstacksize(&attributs, 8u * 1024u * 1024u);
    if (pthread_create(&t->fil, &attributs, h_fil_tache, t) != 0) {
      fputs("Erreur : impossible de créer un fil d'exécution pour une tâche.\n", stderr);
      exit(70);
    }
    pthread_attr_destroy(&attributs);
  } else {
    pthread_cond_signal(&t->tour);
  }
}
#endif

/** La tâche courante attend (son état est déjà posé) : la main passe à la suivante, et revient quand c'est son tour. */
/** Une tâche qui attendait (une valeur, une autre tâche) est prête ; elle passera après celle qui cède sans attendre. */
static void h_reveiller(HTache *t, HReveil reveil) {
  h_rendre_prete(t, reveil);
  t->reveil_differe = true;
  t->tour_reveil = h_tour;
}

static void h_passer(HTache *moi) {
  HTache *suivante = h_prochaine();
  h_courante = suivante;
  suivante->etat = T_COURT;
  if (suivante == moi) return;
  h_tour++;
#ifdef H_FILS
  h_activer(suivante);
  while (h_courante != moi) pthread_cond_wait(&moi->tour, &h_verrou);
#endif
  moi->etat = T_COURT;
}

/** Une attente qui ne bloque pas (« await » d'une valeur déjà là) : les autres tâches prêtes passent d'abord. */
static void h_ceder(void) {
  bool autre = false;
  for (HTache *t = h_pretes; t && !autre; t = t->suivante) autre = !(t->reveil_differe && t->tour_reveil == h_tour);
  if (!autre) return;
  HTache *moi = h_courante;
  h_rendre_prete(moi, R_RIEN);
  h_passer(moi);
}

/** Réveillée : la fin du programme la force à finir, « arreter » l'arrête. */
static void h_apres_reveil(HTache *moi) {
  if (moi->reveil == R_FORCE || (h_extinction && !moi->principale)) h_remonter_au_bas(3, 0);
  if (moi->reveil == R_ARRET) h_remonter_au_bas(2, 0);
}

/** Une tâche arrêtée s'arrête à sa prochaine attente. */
static void h_verifier_arret(void) {
  if (!h_courante->principale && h_courante->arretee) h_remonter_au_bas(2, 0);
}

static void h_ordonnanceur_debut(void) {
  memset(&h_principale, 0, sizeof h_principale);
  h_principale.tete.references = H_IMMORTEL;
  h_principale.tete.genre = H_TACHE;
  h_principale.principale = true;
  h_principale.demarree = true;  /* son fil est celui du programme */
  h_principale.etat = T_COURT;
  h_principale.raison = H_RIEN_V;
  h_principale.nom = "programme";
  h_courante = &h_principale;
#ifdef H_FILS
  pthread_cond_init(&h_principale.tour, NULL);
  pthread_mutex_lock(&h_verrou);
  h_verrou_tenu = true;
#endif
}

/* ─── Les tâches ──────────────────────────────────────────────────────── */

#ifdef H_FILS
static void h_executer_tache(HTache *t) {
  for (volatile int essai = 0;; essai++) {  /* relu après un retour d'erreur */
    /* Chaque essai commence quand les autres ont eu leur tour (await Promise.resolve()). */
    if (essai > 0) h_ceder();
    HEssai base;
    h_essai_base = &base;
    h_essai_entrer(&base);
    if (setjmp(base.saut) == 0) {
      h_verifier_arret();
      (void)t->corps(t->valeurs);
      h_essai_sortir(&base);
      h_zone_liberer(0);
      return;
    }
    /* Arrêtée (« arreter t », la fin du programme) : elle finit sans erreur. */
    if (base.genre == 2 || base.genre == 3 || t->arretee) {
      h_zone_liberer(0);
      return;
    }
    if (base.genre == 1 || essai >= t->relances) {
      t->quitte = base.genre == 1;
      t->code = base.code;
      if (base.genre == 0) {
        h_garder(base.raison);
        t->raison = base.raison;
      }
      h_zone_liberer(0);
      return;
    }
    h_zone_liberer(0);
  }
}

/** La tâche a fini : celles qui l'attendaient sont prêtes. */
static void h_tache_finie(HTache *t) {
  t->etat = T_FINIE;
  if (h_principale.etat == T_TACHE && h_principale.attendue == t) h_reveiller(&h_principale, R_RIEN);
  for (size_t i = 0; i < h_taches_nombre; i++) {
    HTache *x = h_taches[i];
    if (x->etat == T_TACHE && x->attendue == t) h_reveiller(x, R_RIEN);
  }
}

static void *h_fil_tache(void *p) {
  HTache *t = p;
  pthread_mutex_lock(&h_verrou);
  while (h_courante != t) pthread_cond_wait(&t->tour, &h_verrou);
  if (!h_extinction) h_executer_tache(t);
  h_memoire_du_fil_liberer();
  h_tache_finie(t);
  HTache *suivante = h_prochaine();
  h_courante = suivante;
  suivante->etat = T_COURT;
  h_tour++;
  h_activer(suivante);
  pthread_mutex_unlock(&h_verrou);
  return NULL;
}
#endif

static HTache *h_tache_lue(const char *mot, HValeur v) {
  if (v.genre != H_TACHE) h_erreur("« %s » attend une tâche (lancer tache compter(10) dans t) ; %s n'en est pas une.", mot, h_extrait(v));
  return (HTache *)v.v.o;
}

HValeur h_lancer_tache(const char *nom, int ligne, int relances, HCorpsTache corps, size_t nombre, const HValeur *valeurs) {
#ifndef H_FILS
  (void)nom; (void)ligne; (void)relances; (void)corps; (void)nombre; (void)valeurs;
  h_erreur("« lancer tache » : ce programme a été compilé sans fils d'exécution (WebAssembly, ou sans système) ; les tâches n'y existent pas.");
#else
  HTache *t = calloc(1, sizeof *t);
  if (!t) exit(70);
  H_NAISSANCE();
  t->tete.references = 1;  /* la liste des tâches la tient jusqu'à la fin du programme */
  t->tete.genre = H_TACHE;
  t->raison = H_RIEN_V;
  t->recu = H_RIEN_V;
  t->nom = nom;
  t->ligne = ligne;
  t->relances = relances;
  t->corps = corps;
  t->nombre = nombre;
  t->valeurs = h_allouer((nombre ? nombre : 1) * sizeof(HValeur));
  for (size_t i = 0; i < nombre; i++) { h_garder(valeurs[i]); t->valeurs[i] = valeurs[i]; }
  pthread_cond_init(&t->tour, NULL);
  if (h_taches_nombre == h_taches_capacite) {
    h_taches_capacite = h_taches_capacite ? h_taches_capacite * 2 : 8;
    h_taches = h_agrandir(h_taches, h_taches_capacite * sizeof *h_taches);
  }
  h_taches[h_taches_nombre++] = t;
  h_rendre_prete(t, R_RIEN);
  return h_prise(h_objet(&t->tete));
#endif
}

void h_attendre_tache(HValeur v) {
  HTache *t = h_tache_lue("attendre", v);
  t->attendue_par_quelqu_un = true;
  h_verifier_arret();
  HTache *moi = h_courante;
  if (t->etat != T_FINIE) {
    moi->etat = T_TACHE;
    moi->attendue = t;
    h_passer(moi);
    moi->attendue = NULL;
    h_apres_reveil(moi);
  } else {
    h_ceder();
  }
  h_verifier_arret();
  if (t->quitte) h_quitter(h_entier(t->code));
  if (t->raison.genre != H_RIEN) {
    h_garder(t->raison);
    h_remonter(h_essai_courant, t->raison);
  }
}

void h_arreter_tache(HValeur v) {
  HTache *t = h_tache_lue("arreter", v);
  t->arretee = true;
  if (t->etat == T_CANAL) {
    h_canal_retirer(t->canal, t);
    t->canal = NULL;
    h_rendre_prete(t, R_ARRET);
  }
}

/* ─── Les canaux ──────────────────────────────────────────────────────── */

HValeur h_canal(void) {
  HCanal *c = calloc(1, sizeof *c);
  if (!c) exit(70);
  H_NAISSANCE();
  c->tete.references = 1;
  c->tete.genre = H_CANAL;
  return h_temporaire(h_objet(&c->tete));
}

static HCanal *h_canal_lu(const char *mot, HValeur v) {
  if (v.genre != H_CANAL) h_erreur("« %s » attend un canal (variable m = canal) ; %s n'en est pas un.", mot, h_extrait(v));
  return (HCanal *)v.v.o;
}

void h_envoyer(HValeur canal, HValeur valeur) {
  HCanal *c = h_canal_lu("envoyer … dans", canal);
  if (c->ferme) h_erreur("« envoyer … dans » : ce canal est fermé, il ne reçoit plus rien.");
  h_verifier_arret();
  h_garder(valeur);
  HTache *attend = c->premier;
  if (attend) {
    h_canal_retirer(c, attend);
    attend->canal = NULL;
    attend->recu = valeur;
    h_reveiller(attend, R_VALEUR);
    return;
  }
  if (c->nombre == c->capacite) {
    size_t capacite = c->capacite ? c->capacite * 2 : 8;
    HValeur *v = h_allouer(capacite * sizeof *v);
    for (size_t i = 0; i < c->nombre; i++) v[i] = c->valeurs[(c->debut + i) % c->capacite];
    free(c->valeurs);
    c->valeurs = v;
    c->capacite = capacite;
    c->debut = 0;
  }
  c->valeurs[(c->debut + c->nombre) % c->capacite] = valeur;
  c->nombre++;
}

/** La prochaine valeur du canal (vrai), ou faux quand il est fermé et vide. */
static bool h_prochaine_valeur(HCanal *c, HValeur *lue) {
  h_verifier_arret();
  if (c->nombre) {
    *lue = h_temporaire(c->valeurs[c->debut]);
    c->debut = (c->debut + 1) % c->capacite;
    c->nombre--;
    h_ceder();
    return true;
  }
  if (c->ferme) {
    h_ceder();
    return false;
  }
  HTache *moi = h_courante;
  moi->etat = T_CANAL;
  moi->canal = c;
  moi->suivante_canal = NULL;
  if (c->dernier) c->dernier->suivante_canal = moi;
  else c->premier = moi;
  c->dernier = moi;
  h_passer(moi);
  h_apres_reveil(moi);
  if (moi->reveil == R_VALEUR) {
    *lue = h_temporaire(moi->recu);
    moi->recu = H_RIEN_V;
    return true;
  }
  return false;
}

HValeur h_recevoir(HValeur canal) {
  HValeur lue;
  if (!h_prochaine_valeur(h_canal_lu("recevoir … depuis", canal), &lue)) h_erreur("« recevoir … depuis » : ce canal est fermé et vide, plus rien n'y arrivera.");
  return lue;
}

bool h_canal_suivant(HValeur source, size_t *position, HValeur *variable) {
  if (source.genre == H_LISTE) {
    if (*position >= h_l(source)->nombre) return false;
    h_changer(variable, h_l(source)->elements[(*position)++]);
    return true;
  }
  HValeur lue;
  if (!h_prochaine_valeur(h_canal_lu("pour chaque … dans", source), &lue)) return false;
  h_changer(variable, lue);
  return true;
}

void h_fermer_canal(HValeur canal) {
  HCanal *c = h_canal_lu("fermer", canal);
  c->ferme = true;
  while (c->premier) {
    HTache *t = c->premier;
    h_canal_retirer(c, t);
    t->canal = NULL;
    h_reveiller(t, R_FINI);
  }
}

/** « attendre 2 secondes » : la tâche dort ; les autres avancent pendant ce temps. */
void h_attendre(HValeur millisecondes) {
  double ms = h_en_double(millisecondes);
  if (!isfinite(ms) || ms < 0) h_erreur("« attendre » : la durée est un nombre positif ; %s n'en est pas un.", h_extrait(millisecondes));
  fflush(stdout);
  HTache *moi = h_courante;
  moi->etat = T_DORT;
  moi->echeance = h_horloge_ms() + ms;
  moi->ordre = h_ordre_dodo++;
  h_passer(moi);
  h_apres_reveil(moi);
  /* Une tâche arrêtée pendant qu'elle dormait s'arrête à son réveil. */
  h_verifier_arret();
}

static void h_liberer_tache_ou_canal(HObjet *o) {
  if (o->genre == H_CANAL) {
    HCanal *c = (HCanal *)o;
    for (size_t i = 0; i < c->nombre; i++) h_lacher(c->valeurs[(c->debut + i) % c->capacite]);
    free(c->valeurs);
    return;
  }
  HTache *t = (HTache *)o;
  for (size_t i = 0; i < t->nombre; i++) h_lacher(t->valeurs[i]);
  free(t->valeurs);
  h_lacher(t->raison);
  h_lacher(t->recu);
#ifdef H_FILS
  pthread_cond_destroy(&t->tour);
#endif
}

/**
 * Le programme a fini (ou s'est arrêté) : les tâches qui travaillent encore finissent leur travail ; l'erreur d'une
 * tâche que personne n'a attendue est dite ; puis celles qui attendent encore sont arrêtées, et tout est rendu.
 */
static int h_ordonnanceur_fin(int code) {
  h_principale.etat = T_CALME;
  h_passer(&h_principale);
  fflush(stdout);
  for (size_t i = 0; i < h_taches_nombre; i++) {
    HTache *t = h_taches[i];
    if (t->raison.genre == H_RIEN || t->attendue_par_quelqu_un || t->quitte) continue;
    fprintf(stderr, "Erreur dans la tâche « %s » (lancée ligne %d) : %s\n", t->nom, t->ligne, h_t(t->raison)->car);
    code = 1;
  }
  if (h_bloque) {
    fputs("Erreur : le programme attend encore, et plus rien ne peut arriver (un canal vide que personne ne remplit, une tâche qui ne finit pas). Fermez le canal avec « fermer », ou envoyez-y ce qui est attendu.\n", stderr);
    code = 1;
  }
  /* Celles qui attendent encore (un canal vide, une tâche) : réveillées pour finir sans rien faire de plus. */
  h_extinction = true;
  for (size_t i = 0; i < h_taches_nombre; i++) {
    HTache *t = h_taches[i];
    if (t->etat == T_CANAL && t->canal) { h_canal_retirer(t->canal, t); t->canal = NULL; }
    if (t->etat == T_CANAL || t->etat == T_TACHE || t->etat == T_DORT) h_rendre_prete(t, R_FORCE);
  }
  h_principale.etat = T_CALME;
  h_passer(&h_principale);
#ifdef H_FILS
  h_verrou_tenu = false;
  pthread_mutex_unlock(&h_verrou);
  for (size_t i = 0; i < h_taches_nombre; i++) if (h_taches[i]->demarree) pthread_join(h_taches[i]->fil, NULL);
  pthread_cond_destroy(&h_principale.tour);
#endif
  for (size_t i = 0; i < h_taches_nombre; i++) h_lacher_objet(&h_taches[i]->tete);
  free(h_taches);
  h_taches = NULL;
  h_taches_nombre = h_taches_capacite = 0;
  return code;
}
`;
