/**
 * humalis.c, troisième partie : les listes, les dictionnaires et les fiches, avec la copie à l'écriture.
 */
export const C_LISTES = String.raw`
/* ─── Les listes ──────────────────────────────────────────────────────── */

static HValeur h_liste_vide(size_t capacite) {
  HListe *l = h_allouer(sizeof *l);
  H_NAISSANCE();
  l->tete.references = 1;
  l->tete.genre = H_LISTE;
  l->nombre = 0;
  l->capacite = capacite;
  l->elements = capacite ? h_allouer(capacite * sizeof(HValeur)) : NULL;
  l->borne = 0;
  l->textes_carte = NULL;
  return h_temporaire(h_objet(&l->tete));
}

HValeur h_liste_bornee(size_t borne) {
  HValeur l = h_liste_vide(borne < 8 ? borne : 8);
  h_l(l)->borne = borne;
  return l;
}

static void h_liste_pousser(HListe *l, HValeur v) {
  if (l->nombre == l->capacite) {
    l->capacite = l->capacite ? l->capacite * 2 : 4;
    l->elements = h_agrandir(l->elements, l->capacite * sizeof(HValeur));
  }
  h_garder(v);
  l->elements[l->nombre++] = v;
}

HValeur h_liste(size_t nombre, const HValeur *elements) {
  HValeur l = h_liste_vide(nombre);
  for (size_t i = 0; i < nombre; i++) h_liste_pousser(h_l(l), elements[i]);
  return l;
}

static HValeur h_liste_copie(HListe *source) {
  HValeur l = h_liste_vide(source->nombre);
  for (size_t i = 0; i < source->nombre; i++) h_liste_pousser(h_l(l), source->elements[i]);
  h_l(l)->borne = source->borne;
  return l;
}

/* ─── Les dictionnaires et les fiches ─────────────────────────────────── */

#ifdef H_FILS
static pthread_once_t h_graine_init = PTHREAD_ONCE_INIT;
#else
static bool h_graine_prete = false;
#endif
static uint64_t h_graine_val = 0;

static void h_init_graine(void) {
  uint64_t g = 14695981039346656037ULL ^ (uint64_t)(uintptr_t)&h_graine_val;
#if !defined(__wasi__)
  g ^= ((uint64_t)clock() * 0x9E3779B97F4A7C15ULL);
#endif
#if !defined(H_SANS_SYSTEME) && !defined(H_CARTE)
  struct timespec ts;
  if (clock_gettime(CLOCK_MONOTONIC, &ts) == 0) {
    g ^= ((uint64_t)ts.tv_sec << 24) ^ (uint64_t)ts.tv_nsec;
#if !defined(__wasi__)
    g ^= ((uint64_t)getpid() << 16);
#endif
  }
  FILE *alea = fopen("/dev/urandom", "rb");
  if (alea) {
    uint64_t brut = 0;
    if (fread(&brut, sizeof brut, 1, alea) == 1) g ^= brut;
    fclose(alea);
  }
#endif
  g ^= g >> 33; g *= 0xff51afd7ed558ccdULL; g ^= g >> 33;
  h_graine_val = g ? g : 0x9E3779B97F4A7C15ULL;
}

static uint64_t h_graine(void) {
#ifdef H_FILS
  pthread_once(&h_graine_init, h_init_graine);
#else
  if (!h_graine_prete) { h_init_graine(); h_graine_prete = true; }
#endif
  return h_graine_val;
}

static size_t h_hacher(const char *s, size_t n) {
  uint64_t h = h_graine();
  for (size_t i = 0; i < n; i++) { h ^= (unsigned char)s[i]; h *= 1099511628211ULL; }
  h ^= h >> 33;
  h *= 0xff51afd7ed558ccdULL;
  h ^= h >> 33;
  h *= 0xc4ceb9fe1a85ec53ULL;
  h ^= h >> 33;
  return (size_t)h;
}

static bool h_textes_egaux(const HTexte *a, const HTexte *b) {
  return a == b || (a->octets == b->octets && memcmp(a->car, b->car, a->octets) == 0);
}

static void h_dico_indexer(HDico *d) {
  free(d->index);
  d->places = 16;
  while (d->places < d->nombre * 2) d->places *= 2;
  d->index = h_allouer(d->places * sizeof *d->index);
  for (size_t i = 0; i < d->places; i++) d->index[i] = UINT32_MAX;
  for (size_t i = 0; i < d->nombre; i++) {
    size_t j = h_hacher(d->cles[i]->car, d->cles[i]->octets) & (d->places - 1);
    while (d->index[j] != UINT32_MAX) j = (j + 1) & (d->places - 1);
    d->index[j] = (uint32_t)i;
  }
}

/** La place de la clé, ou -1. Les petits dictionnaires (les fiches) se lisent sans table. */
static long h_dico_chercher(HDico *d, const char *cle, size_t n) {
  if (d->nombre <= 8) {
    for (size_t i = 0; i < d->nombre; i++) if (d->cles[i]->octets == n && memcmp(d->cles[i]->car, cle, n) == 0) return (long)i;
    return -1;
  }
  if (!d->index || d->places < d->nombre * 2) h_dico_indexer(d);
  size_t j = h_hacher(cle, n) & (d->places - 1);
  while (d->index[j] != UINT32_MAX) {
    HTexte *k = d->cles[d->index[j]];
    if (k->octets == n && memcmp(k->car, cle, n) == 0) return (long)d->index[j];
    j = (j + 1) & (d->places - 1);
  }
  return -1;
}

static HValeur h_dico_vide(size_t capacite) {
  /* Jusqu'à 16 clés (une fiche), les clés et les valeurs sont dans le même bloc que le dictionnaire. */
  size_t interne = capacite <= 16 ? capacite : 0;
  HDico *d = h_petit_allouer(sizeof *d + interne * (sizeof(HValeur) + sizeof(HTexte *)));
  H_NAISSANCE();
  d->tete.references = 1;
  d->tete.genre = H_DICO;
  d->nombre = 0;
  d->capacite = capacite;
  d->interne = interne;
  if (interne) {
    d->valeurs = (HValeur *)(d + 1);
    d->cles = (HTexte **)(d->valeurs + interne);
  } else {
    d->cles = capacite ? h_allouer(capacite * sizeof *d->cles) : NULL;
    d->valeurs = capacite ? h_allouer(capacite * sizeof *d->valeurs) : (HValeur *)NULL;
    if (!capacite) d->valeurs = NULL;
  }
  d->index = NULL;
  d->places = 0;
  return h_temporaire(h_objet(&d->tete));
}

/** Pose une clé (la valeur est gardée) : à sa place si elle existe, sinon à la fin. */
static void h_dico_poser(HDico *d, HTexte *cle, HValeur valeur) {
  long i = h_dico_chercher(d, cle->car, cle->octets);
  h_garder(valeur);
  if (i >= 0) {
    HValeur ancienne = d->valeurs[i];
    d->valeurs[i] = valeur;
    h_lacher(ancienne);
    return;
  }
  if (d->nombre == d->capacite) {
    d->capacite = d->capacite ? d->capacite * 2 : 4;
    if (d->valeurs == (HValeur *)(d + 1)) {
      /* Les clés quittent le bloc du dictionnaire. */
      HTexte **cles = h_allouer(d->capacite * sizeof *cles);
      HValeur *valeurs = h_allouer(d->capacite * sizeof *valeurs);
      memcpy(cles, d->cles, d->nombre * sizeof *cles);
      memcpy(valeurs, d->valeurs, d->nombre * sizeof *valeurs);
      d->cles = cles;
      d->valeurs = valeurs;
    } else {
      d->cles = h_agrandir(d->cles, d->capacite * sizeof *d->cles);
      d->valeurs = h_agrandir(d->valeurs, d->capacite * sizeof *d->valeurs);
    }
  }
  h_garder_objet(&cle->tete);
  d->cles[d->nombre] = cle;
  d->valeurs[d->nombre] = valeur;
  d->nombre++;
  if (d->index) {
    if (d->places < d->nombre * 2) h_dico_indexer(d);
    else {
      size_t j = h_hacher(cle->car, cle->octets) & (d->places - 1);
      while (d->index[j] != UINT32_MAX) j = (j + 1) & (d->places - 1);
      d->index[j] = (uint32_t)(d->nombre - 1);
    }
  }
}

static HValeur h_dico_copie(HDico *source) {
  HValeur d = h_dico_vide(source->nombre);
  for (size_t i = 0; i < source->nombre; i++) h_dico_poser(h_d(d), source->cles[i], source->valeurs[i]);
  return d;
}

HValeur h_dictionnaire_vide(void) { return h_dico_vide(0); }

HValeur h_fiche(size_t nombre, const HChamp *champs) {
  HValeur d = h_dico_vide(nombre);
  HDico *x = h_d(d);
  /* Les champs d'une fiche écrite sont tous différents (l'analyse l'a vérifié) : posés à la suite. */
  for (size_t i = 0; i < nombre; i++) {
    HTexte *cle = h_t(h_texte(champs[i].nom));
    h_garder_objet(&cle->tete);
    h_garder(champs[i].valeur);
    x->cles[x->nombre] = cle;
    x->valeurs[x->nombre] = champs[i].valeur;
    x->nombre++;
  }
  return d;
}

HValeur h_fiche_cles(size_t nombre, HCle *cles, const HValeur *valeurs) {
  HValeur d = h_dico_vide(nombre);
  HDico *x = h_d(d);
  for (size_t i = 0; i < nombre; i++) {
    if (!cles[i].cle) cles[i].cle = h_t(h_texte(cles[i].nom));
    h_garder(valeurs[i]);
    x->cles[i] = cles[i].cle;
    x->valeurs[i] = valeurs[i];
  }
  x->nombre = nombre;
  return d;
}

/** Une clé « 0 », « 1 », « 42 » : JavaScript la range avant les autres, dans l'ordre des nombres. */
static bool h_cle_indice(const HTexte *k, uint64_t *valeur) {
  if (k->octets == 0 || k->octets > 10) return false;
  if (k->octets > 1 && k->car[0] == '0') return false;
  uint64_t v = 0;
  for (size_t i = 0; i < k->octets; i++) {
    if (k->car[i] < '0' || k->car[i] > '9') return false;
    v = v * 10 + (uint64_t)(k->car[i] - '0');
  }
  if (v > 4294967294ULL) return false;
  *valeur = v;
  return true;
}

typedef struct { uint64_t v; size_t i; } HOrdreIndice;

/** L'ordre des clés d'un objet JavaScript : les indices d'abord (croissants), puis les autres dans leur ordre. */
static size_t *h_ordre_js(HDico *d, const size_t *depart) {
  size_t cap = d->nombre ? d->nombre : 1;
  size_t *ordre = h_bloc(cap * sizeof *ordre);
  HOrdreIndice *indices = h_bloc(cap * sizeof *indices);
  size_t n = 0;
  uint64_t v;
  for (size_t a = 0; a < d->nombre; a++) {
    size_t i = depart ? depart[a] : a;
    if (!h_cle_indice(d->cles[i], &v)) continue;
    indices[n++] = (HOrdreIndice){ v, i };
  }
  if (n > 1) {
    HOrdreIndice *aide = h_bloc(n * sizeof *aide);
    for (size_t largeur = 1; largeur < n; largeur *= 2) {
      for (size_t g = 0; g < n; g += 2 * largeur) {
        size_t m = g + largeur < n ? g + largeur : n, f = g + 2 * largeur < n ? g + 2 * largeur : n;
        size_t i = g, j = m, k = g;
        while (i < m && j < f) aide[k++] = indices[j].v < indices[i].v ? indices[j++] : indices[i++];
        while (i < m) aide[k++] = indices[i++];
        while (j < f) aide[k++] = indices[j++];
      }
      memcpy(indices, aide, n * sizeof *indices);
    }
  }
  for (size_t a = 0; a < n; a++) ordre[a] = indices[a].i;
  for (size_t a = 0; a < d->nombre; a++) {
    size_t i = depart ? depart[a] : a;
    if (!h_cle_indice(d->cles[i], &v)) ordre[n++] = i;
  }
  return ordre;
}

/* ─── Changer sans toucher aux autres : la copie à l'écriture ─────────── */

/** La liste de la variable, à elle seule : recopiée si quelqu'un d'autre la tient aussi. */
static HListe *h_liste_a_soi(HValeur *variable, const char *mot) {
  if (variable->genre != H_LISTE) h_erreur("« %s » change une liste ; ce n'en est pas une.", mot);
  if (variable->v.o->references != 1) h_changer(variable, h_liste_copie(h_l(*variable)));
  return h_l(*variable);
}

static HDico *h_dico_a_soi(HValeur *variable) {
  if (variable->v.o->references != 1) h_changer(variable, h_dico_copie(h_d(*variable)));
  return h_d(*variable);
}

void h_ajouter(HValeur *liste, HValeur valeur) {
  valeur = h_prise(valeur);  /* « ajouter l à l » : c'est l'ancienne l qui est ajoutée */
  HListe *l = h_liste_a_soi(liste, "ajouter … à …");
  if (l->borne && l->nombre >= l->borne) h_erreur("la liste est pleine : %zu élément%s au plus.", l->borne, l->borne > 1 ? "s" : "");
  h_liste_pousser(l, valeur);
}

void h_retirer(HValeur *liste, HValeur valeur) {
  if (liste->genre != H_LISTE) h_erreur("« retirer … de … » enlève une valeur d’une liste ; ce n’en est pas une.");
  HListe *l = h_l(*liste);
  size_t i = 0;
  while (i < l->nombre && !h_egal(l->elements[i], valeur)) i++;
  if (i == l->nombre) return;
  l = h_liste_a_soi(liste, "retirer … de …");
  HValeur partie = l->elements[i];
  memmove(&l->elements[i], &l->elements[i + 1], (l->nombre - i - 1) * sizeof(HValeur));
  l->nombre--;
  h_lacher(partie);
}

/** Pourquoi une position ne convient pas : la liste est vide, ou va de 1 à sa taille. */
H_SANS_RETOUR static void h_position_refusee(HValeur position, HValeur liste) {
  char p[40];
  if (h_est_nombre(position)) h_nombre_ecrit(position, p);
  else {
    HValeur t = h_en_texte(position);
    snprintf(p, sizeof p, "%s", h_t(t)->car);
  }
  size_t taille = liste.genre == H_LISTE ? h_l(liste)->nombre : 0;
  double x = h_est_nombre(position) ? h_double(position) : NAN;
  if (!(isfinite(x) && x == trunc(x))) h_erreur("« element %s de … » : la position est un nombre entier.", p);
  if (taille == 0) h_erreur("« element %s de … » : la liste est vide.", p);
  h_erreur("« element %s de … » : la liste a %zu élément%s, de la position 1 à %zu.", p, taille, taille > 1 ? "s" : "", taille);
}

static bool h_position(HValeur position, HValeur liste, size_t *i) {
  if (liste.genre != H_LISTE || !h_est_nombre(position)) return false;
  double x = h_double(position);
  if (!(x == trunc(x)) || x < 1 || x > (double)h_l(liste)->nombre) return false;
  *i = (size_t)x - 1;
  return true;
}

HValeur h_element(HValeur position, HValeur liste) {
  size_t i;
  if (!h_position(position, liste, &i)) h_position_refusee(position, liste);
  /* Lue sans être gardée : la liste la tient ; qui la range (variable, liste, fiche) la garde lui-même. */
  return h_l(liste)->elements[i];
}

HValeur h_element_i(HValeur liste, size_t i) { return h_l(liste)->elements[i]; }

void h_element_vue_hors(HValeur liste, int64_t position, int ligne) {
  h_ligne = ligne;
  h_element(h_nombre((double)position), liste);
  h_erreur("« element %lld de … » : hors de la liste.", (long long)position);
}
size_t h_taille(HValeur liste) { return liste.genre == H_LISTE ? h_l(liste)->nombre : 0; }

void h_changer_element(HValeur *liste, HValeur position, HValeur valeur) {
  size_t i;
  if (!h_position(position, *liste, &i)) h_position_refusee(position, *liste);
  valeur = h_prise(valeur);
  HListe *l = h_liste_a_soi(liste, "changer element … de …");
  HValeur ancienne = l->elements[i];
  h_garder(valeur);
  l->elements[i] = valeur;
  h_lacher(ancienne);
}

static HValeur h_lire_champ(HValeur objet, const char *nom, bool facultatif) {
  if (objet.genre == H_XML && strcmp(nom, "nom") == 0) return ((HXml *)objet.v.o)->nom;
  if (objet.genre == H_RIEN) {
    if (facultatif) return H_RIEN_V;
    h_champ_rien(nom);
  }
  if (objet.genre != H_DICO) return H_RIEN_V;
  /* Une fiche écrite dans le programme : ses clés viennent des mêmes textes écrits que « nom ». */
  HDico *d = h_d(objet);
  for (size_t k = 0; k < d->nombre && k < 8; k++) if (d->cles[k]->source == nom) return d->valeurs[k];
  long i = h_dico_chercher(h_d(objet), nom, strlen(nom));
  return i < 0 ? H_RIEN_V : h_d(objet)->valeurs[i];
}

HValeur h_champ(HValeur objet, const char *nom) { return h_lire_champ(objet, nom, false); }

H_SANS_RETOUR void h_champ_rien(const char *champ) {
  h_erreur("« %s » ne se lit pas sur rien : la valeur est vide. Vérifiez-la avant avec « si … est different de rien : ».", champ);
}

/* ─── Les nombres lus sans valeur générique (le code typé de programme.c) ─── */

double h_element_n_refuse(HValeur liste, double position, int ligne) {
  h_ligne = ligne;
  return h_en_double(h_element(h_nombre(position), liste));
}

double h_nombre_de_n(HValeur v, int ligne) {
  if (v.genre == H_LISTE) return (double)h_l(v)->nombre;
  if (v.genre == H_TEXTE) return (double)h_t(v)->unites;
  h_ligne = ligne;
  return h_en_double(h_nombre_de(v));
}
HValeur h_champ_facultatif(HValeur objet, const char *nom) { return h_lire_champ(objet, nom, true); }

HValeur h_champs(HValeur liste, const char *nom) {
  if (liste.genre != H_LISTE) h_erreur("« .%s » sur une liste : ce n'est pas une liste.", nom);
  HListe *l = h_l(liste);
  HValeur r = h_liste_vide(l->nombre);
  for (size_t i = 0; i < l->nombre; i++) h_liste_pousser(h_l(r), h_champ(l->elements[i], nom));
  return r;
}

/** « changer client.adresse.rue par v » : chaque fiche du chemin est recopiée si elle est partagée. */
void h_changer_champ(HValeur *fiche, size_t profondeur, const char *const *chemin, HValeur valeur) {
  if (fiche->genre == H_RIEN) h_erreur("« %s » ne se lit pas sur rien : la valeur est vide. Vérifiez-la avant avec « si … est different de rien : ».", chemin[0]);
  if (fiche->genre != H_DICO) h_erreur("« changer ….%s par … » change le champ d'une fiche ; ce n'en est pas une.", chemin[0]);
  valeur = h_prise(valeur);
  HDico *d = h_dico_a_soi(fiche);
  HValeur cle = h_texte(chemin[0]);
  if (profondeur == 1) {
    h_dico_poser(d, h_t(cle), valeur);
    return;
  }
  long i = h_dico_chercher(d, chemin[0], strlen(chemin[0]));
  if (i < 0) {
    h_dico_poser(d, h_t(cle), h_dico_vide(0));
    i = h_dico_chercher(d, chemin[0], strlen(chemin[0]));
  }
  h_changer_champ(&d->valeurs[i], profondeur - 1, chemin + 1, valeur);
}

H_SANS_RETOUR static void h_pas_un_dictionnaire(HValeur v, const char *mot);

void h_changer_cle(HValeur *dico, HValeur cle, HValeur valeur) {
  if (dico->genre != H_DICO) h_pas_un_dictionnaire(*dico, "changer valeur de … dans");
  HValeur k = h_en_texte(cle);
  valeur = h_prise(valeur);
  h_dico_poser(h_dico_a_soi(dico), h_t(k), valeur);
}

void h_retirer_cle(HValeur *dico, HValeur cle) {
  if (dico->genre != H_DICO) h_pas_un_dictionnaire(*dico, "retirer la cle … de");
  HValeur k = h_en_texte(cle);
  long i = h_dico_chercher(h_d(*dico), h_t(k)->car, h_t(k)->octets);
  if (i < 0) return;
  HDico *d = h_dico_a_soi(dico);
  HTexte *ancienne = d->cles[i];
  HValeur valeur = d->valeurs[i];
  memmove(&d->cles[i], &d->cles[i + 1], (d->nombre - (size_t)i - 1) * sizeof *d->cles);
  memmove(&d->valeurs[i], &d->valeurs[i + 1], (d->nombre - (size_t)i - 1) * sizeof *d->valeurs);
  d->nombre--;
  free(d->index);
  d->index = NULL;
  h_lacher_objet(&ancienne->tete);
  h_lacher(valeur);
}
`;
