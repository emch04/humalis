/**
 * Optimisation mathématique (Zone 6, étape O1) pour la cible C natif (--cible programme --natif) :
 * génère le code C11 appelant notre enveloppe mince `humalis-optim.h` (liée à `libhighs.a`, HiGHS 1.16.1 MIT).
 */
import type { ConditionAffecterRI, ConditionOptimRI, ContrainteOptimRI, ExprLineaireRI, ValeurAffecterRI, ValeurEmploiDuTempsRI, ValeurFichierModeleRI, ValeurOptimRI, ValeurTourneesRI } from '../../ri/optim.js';
import type { Valeur } from '../../ri/types.js';
import { camel } from '../web/noms.js';
import { chaineC } from './noms.js';

export interface OutilsOptimC {
  x: (v: Valeur) => string;
  statique: (declaration: string) => void;
  numero: () => number;
  capturesDisponibles: () => string[];
  exprCapture: (nom: string) => string;
  avecPortee: <T>(noms: Map<string, string>, fn: () => T) => T;
}

/** Aides C communes à HiGHS et OR-Tools (incluses dès qu'un moteur d'optimisation est employé). */
export const C_OPTIM_COMMUN_AIDES = `
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct {
  int *idx;
  double *val;
  int n;
  int cap;
} HOptimTermes;

static H_PEUT_SERVIR void ho_termes_ajouter(HOptimTermes *t, int col, double coeff) {
  if (coeff == 0.0) return;
  if (isnan(coeff) || isinf(coeff)) h_erreur("coefficient invalide dans « optimiser : ».");
  if (t->n >= t->cap) {
    int ncap = t->cap ? t->cap * 2 : 16;
    int *ni = (int *)realloc(t->idx, (size_t)ncap * sizeof(int));
    double *nv = (double *)realloc(t->val, (size_t)ncap * sizeof(double));
    if (!ni || !nv) {
      free(ni ? ni : t->idx);
      free(nv ? nv : t->val);
      h_erreur("memoire insuffisante dans « optimiser : ».");
    }
    t->idx = ni;
    t->val = nv;
    t->cap = ncap;
  }
  t->idx[t->n] = col;
  t->val[t->n] = coeff;
  t->n++;
}

static H_PEUT_SERVIR void ho_termes_liberer(HOptimTermes *t) {
  free(t->idx);
  free(t->val);
  t->idx = NULL;
  t->val = NULL;
  t->n = 0;
  t->cap = 0;
}

static H_PEUT_SERVIR const HListe *ho_exiger_liste(HValeur v, const char *quoi, int ligne) {
  h_ligne = ligne;
  if (v.genre != H_LISTE || !v.v.o) h_erreur("« %s » attend une liste.", quoi);
  return (const HListe *)v.v.o;
}

static H_PEUT_SERVIR int ho_indice_liste(const HListe *liste, HValeur cible, const HListe *rang_liste, int rang_idx, const char *nom, int ligne) {
  h_ligne = ligne;
  if (rang_liste && rang_liste == liste && rang_idx >= 0 && (size_t)rang_idx < liste->nombre) {
    return rang_idx;
  }
  for (size_t i = 0; i < liste->nombre; i++) {
    if (h_egal(liste->elements[i], cible)) return (int)i;
  }
  h_erreur("element introuvable dans l'index de la decision « %s ».", nom);
  return 0;
}

static H_PEUT_SERVIR double ho_echelle_entiere(const double *vals, int n, double extra) {
  double ech = 1.0;
  for (int k = 0; k <= 6; k++) {
    int ok = 1;
    double pe = extra * ech;
    if (isfinite(extra) && fabs(pe - round(pe)) > 1e-6) ok = 0;
    for (int i = 0; ok && i < n; i++) {
      double pv = vals[i] * ech;
      if (isfinite(vals[i]) && fabs(pv - round(pv)) > 1e-6) ok = 0;
    }
    if (ok) return ech;
    ech *= 10.0;
  }
  return 1000000.0;
}
`;

/** Aides C pour HiGHS (incluses uniquement quand le programme emploie HiGHS). */
export const C_OPTIM_HIGHS_AIDES = `
#include "humalis-optim.h"

static H_PEUT_SERVIR HValeur ho_val_decision(double v, HOVarType t) {
  if (t == HO_VAR_BOOLEENNE) return h_booleen(v >= 0.5);
  if (t == HO_VAR_ENTIERE) return h_entier((int64_t)llround(v));
  return h_nombre(v);
}

static H_PEUT_SERVIR HValeur h_optim_fichier_modele(const char *chemin, double delai, int ligne) {
  h_ligne = ligne;
  if (isnan(delai) || isinf(delai) || delai <= 0.0) {
    h_erreur("le delai de « en au plus ... secondes » doit etre strictement superieur a 0.");
  }
  HOResultat res = ho_resoudre_fichier_modele(chemin, delai, 0, 1);
  if (res.statut == HO_STATUT_ERREUR) {
    char msg[512];
    snprintf(msg, sizeof(msg), "%s", res.erreur);
    ho_liberer_resultat(&res);
    h_erreur("%s", msg);
  }
  HValeur sol = h_dictionnaire_vide();
  if (res.a_solution && res.valeurs && res.noms) {
    for (int i = 0; i < res.nb_variables; i++) {
      const char *nom = res.noms[i] ? res.noms[i] : "";
      h_changer_cle(&sol, h_texte_n(nom, strlen(nom)), h_nombre(res.valeurs[i]));
    }
  }
  const char *lib = ho_libelle_statut(res.statut);
  HValeur obj = res.a_objectif ? h_nombre(res.objectif) : H_RIEN_V;
  double ecart = res.ecart;
  double duree = res.duree;
  ho_liberer_resultat(&res);
  return h_fiche(5, (HChamp[]){
    { "statut", h_texte(lib) },
    { "objectif", obj },
    { "ecart", h_nombre(ecart) },
    { "duree", h_nombre(duree) },
    { "solution", sol },
  });
}
`;

/** Aides C pour OR-Tools (incluses uniquement quand le programme emploie OR-Tools). */
export const C_OPTIM_ORTOOLS_AIDES = `
#include "humalis-ortools.h"
#include <limits.h>

static H_PEUT_SERVIR HValeur ho_val_cpsat(int64_t v, int est_booleen) {
  return est_booleen ? h_booleen(v != 0) : h_entier(v);
}

typedef struct {
  int *offsets;
  int *vars;
  int64_t *coeffs;
  int64_t *constantes;
  int nb_exprs;
  int cap_exprs;
  int nb_termes;
  int cap_termes;
} HOptimTd;

static H_PEUT_SERVIR void ho_td_init(HOptimTd *td) {
  memset(td, 0, sizeof(*td));
  td->cap_exprs = 16;
  td->offsets = (int *)malloc((size_t)(td->cap_exprs + 1) * sizeof(int));
  td->constantes = (int64_t *)malloc((size_t)td->cap_exprs * sizeof(int64_t));
  if (!td->offsets || !td->constantes) h_erreur("memoire insuffisante dans « tous differents ».");
  td->offsets[0] = 0;
}

static H_PEUT_SERVIR void ho_td_ajouter(HOptimTd *td, const HOptimTermes *t, double constante) {
  double ech = ho_echelle_entiere(t->val, t->n, constante);
  if (td->nb_exprs >= td->cap_exprs) {
    int nc = td->cap_exprs * 2;
    int *no = (int *)realloc(td->offsets, (size_t)(nc + 1) * sizeof(int));
    int64_t *nk = (int64_t *)realloc(td->constantes, (size_t)nc * sizeof(int64_t));
    if (!no || !nk) h_erreur("memoire insuffisante dans « tous differents ».");
    td->offsets = no;
    td->constantes = nk;
    td->cap_exprs = nc;
  }
  if (td->nb_termes + t->n > td->cap_termes) {
    int nt = td->cap_termes ? td->cap_termes * 2 : 32;
    while (nt < td->nb_termes + t->n) nt *= 2;
    int *nv = (int *)realloc(td->vars, (size_t)nt * sizeof(int));
    int64_t *nc = (int64_t *)realloc(td->coeffs, (size_t)nt * sizeof(int64_t));
    if (!nv || !nc) h_erreur("memoire insuffisante dans « tous differents ».");
    td->vars = nv;
    td->coeffs = nc;
    td->cap_termes = nt;
  }
  for (int i = 0; i < t->n; i++) {
    td->vars[td->nb_termes] = t->idx[i];
    td->coeffs[td->nb_termes] = (int64_t)llround(t->val[i] * ech);
    td->nb_termes++;
  }
  td->constantes[td->nb_exprs] = (int64_t)llround(constante * ech);
  td->nb_exprs++;
  td->offsets[td->nb_exprs] = td->nb_termes;
}

static H_PEUT_SERVIR void ho_td_liberer(HOptimTd *td) {
  free(td->offsets);
  free(td->vars);
  free(td->coeffs);
  free(td->constantes);
  memset(td, 0, sizeof(*td));
}

static H_PEUT_SERVIR int ho_cpsat_ajouter_lin_double(HOCpSat *m, const HOptimTermes *t, const char *op, double rhs) {
  double ech = ho_echelle_entiere(t->val, t->n, rhs);
  int64_t *ci = t->n > 0 ? (int64_t *)malloc((size_t)t->n * sizeof(int64_t)) : NULL;
  if (t->n > 0 && !ci) return -1;
  for (int i = 0; i < t->n; i++) ci[i] = (int64_t)llround(t->val[i] * ech);
  int64_t r = (int64_t)llround(rhs * ech);
  int64_t lb = (op[0] == '<') ? INT64_MIN : r;
  int64_t ub = (op[0] == '>') ? INT64_MAX : r;
  int rc = ho_cpsat_ajouter_lineaire(m, t->n, t->idx, ci, lb, ub);
  free(ci);
  return rc;
}

static H_PEUT_SERVIR int ho_cpsat_lit_comp_double(HOCpSat *m, const HOptimTermes *t, HOCpOp op, double rhs) {
  double ech = ho_echelle_entiere(t->val, t->n, rhs);
  int64_t *ci = t->n > 0 ? (int64_t *)malloc((size_t)t->n * sizeof(int64_t)) : NULL;
  if (t->n > 0 && !ci) return -1;
  for (int i = 0; i < t->n; i++) ci[i] = (int64_t)llround(t->val[i] * ech);
  int64_t r = (int64_t)llround(rhs * ech);
  int lit = ho_cpsat_lit_comparaison(m, t->n, t->idx, ci, r, op);
  free(ci);
  return lit;
}

static H_PEUT_SERVIR int ho_cpsat_obj_double(HOCpSat *m, int sens, const HOptimTermes *t, double constante) {
  double ech = ho_echelle_entiere(t->val, t->n, constante);
  int64_t *ci = t->n > 0 ? (int64_t *)malloc((size_t)t->n * sizeof(int64_t)) : NULL;
  if (t->n > 0 && !ci) return -1;
  for (int i = 0; i < t->n; i++) ci[i] = (int64_t)llround(t->val[i] * ech);
  int64_t c = (int64_t)llround(constante * ech);
  int rc = ho_cpsat_objectif(m, sens, t->n, t->idx, ci, c, ech);
  free(ci);
  return rc;
}

static H_PEUT_SERVIR HValeur ho_libelle_arret_c(HValeur fiche, int idx0, int depot0) {
  if (fiche.genre == H_DICO) {
    HValeur nom = h_champ_facultatif(fiche, "nom");
    if (nom.genre == H_TEXTE && ((const HTexte *)nom.v.o)->octets > 0) return nom;
  } else if (fiche.genre == H_TEXTE && ((const HTexte *)fiche.v.o)->octets > 0) {
    return fiche;
  }
  if (idx0 == depot0) return h_texte("D\\xc3\\xa9p\\xc3\\xb4t");
  char buf[48];
  snprintf(buf, sizeof(buf), "Arr\\xc3\\xaat %d", idx0 + 1);
  return h_texte_n(buf, strlen(buf));
}

static H_PEUT_SERVIR double *ho_lire_matrice_c(HValeur v, int *n_out, const char *quoi, int ligne) {
  const HListe *l = ho_exiger_liste(v, quoi, ligne);
  int n = (int)l->nombre;
  if (n <= 0) h_erreur("la matrice « %s » est vide.", quoi);
  double *m = (double *)malloc((size_t)n * (size_t)n * sizeof(double));
  if (!m) h_erreur("memoire insuffisante pour « %s ».", quoi);
  for (int i = 0; i < n; i++) {
    const HListe *row = ho_exiger_liste(l->elements[i], quoi, ligne);
    if ((int)row->nombre != n) { free(m); h_erreur("la matrice « %s » doit etre carree.", quoi); }
    for (int j = 0; j < n; j++) {
      double val = h_en_double(row->elements[j]);
      if (isnan(val) || isinf(val) || val < 0.0) { free(m); h_erreur("valeur invalide dans « %s ».", quoi); }
      m[i * n + j] = val;
    }
  }
  *n_out = n;
  return m;
}

static H_PEUT_SERVIR HValeur h_optim_tournees(
  double depot_d,
  HValeur arrets_v,
  int a_nb_veh,
  double nb_veh_d,
  int a_cap_uni,
  double cap_uni_d,
  HValeur caps_liste_v,
  HValeur dist_v,
  HValeur dur_v,
  const char *champ_dem,
  const char *champ_fdeb,
  const char *champ_ffin,
  double duree_service_d,
  int sans_retour,
  double cout_fixe_d,
  double delai,
  int ligne
) {
  h_ligne = ligne;
  if (isnan(delai) || isinf(delai) || delai <= 0.0) {
    h_erreur("le delai de « en au plus ... secondes » doit etre strictement superieur a 0.");
  }
  int n = 0;
  double *dist_brut = ho_lire_matrice_c(dist_v, &n, "distances", ligne);
  double *dur_brut = NULL;
  if (dur_v.genre != H_RIEN) {
    int nd = 0;
    dur_brut = ho_lire_matrice_c(dur_v, &nd, "durees", ligne);
    if (nd != n) { free(dist_brut); free(dur_brut); h_erreur("la matrice « durees » doit avoir la meme taille que « distances »."); }
  }
  int depot0 = (int)llround(depot_d) - 1;
  if (depot0 < 0 || depot0 >= n) {
    free(dist_brut); free(dur_brut);
    h_erreur("l'indice de « depot » doit etre compris entre 1 et %d.", n);
  }

  int nv = 0;
  int64_t *caps = NULL;
  if (caps_liste_v.genre != H_RIEN) {
    const HListe *cl = ho_exiger_liste(caps_liste_v, "vehicules avec capacites", ligne);
    nv = (int)cl->nombre;
    if (nv <= 0) { free(dist_brut); free(dur_brut); h_erreur("« vehicules avec capacites » attend une liste non vide."); }
    caps = (int64_t *)calloc((size_t)nv, sizeof(int64_t));
    for (int i = 0; i < nv; i++) {
      double c = h_en_double(cl->elements[i]);
      if (isnan(c) || isinf(c) || c < 0.0) { free(dist_brut); free(dur_brut); free(caps); h_erreur("capacite invalide."); }
      caps[i] = (int64_t)llround(c);
    }
  } else {
    nv = a_nb_veh ? (int)llround(nb_veh_d) : 0;
    if (nv < 1) { free(dist_brut); free(dur_brut); h_erreur("le nombre de vehicules doit etre au moins 1."); }
    if (a_cap_uni) {
      if (isnan(cap_uni_d) || isinf(cap_uni_d) || cap_uni_d < 0.0) { free(dist_brut); free(dur_brut); h_erreur("capacite de vehicule invalide."); }
      caps = (int64_t *)calloc((size_t)nv, sizeof(int64_t));
      int64_t cap_i = (int64_t)llround(cap_uni_d);
      for (int i = 0; i < nv; i++) caps[i] = cap_i;
    }
  }

  HValeur *fiches = (HValeur *)calloc((size_t)n, sizeof(HValeur));
  for (int i = 0; i < n; i++) fiches[i] = H_RIEN_V;
  if (arrets_v.genre != H_RIEN) {
    const HListe *al = ho_exiger_liste(arrets_v, "arrets", ligne);
    if ((int)al->nombre == n) {
      for (int i = 0; i < n; i++) fiches[i] = al->elements[i];
    } else if ((int)al->nombre == n - 1) {
      int k = 0;
      for (int i = 0; i < n; i++) {
        if (i == depot0) continue;
        fiches[i] = al->elements[k++];
      }
    } else {
      free(dist_brut); free(dur_brut); free(caps); free(fiches);
      h_erreur("le nombre d'arrets ne correspond pas a la matrice « distances ».");
    }
  }

  int64_t *demandes = NULL;
  if (champ_dem) {
    demandes = (int64_t *)calloc((size_t)n, sizeof(int64_t));
    for (int i = 0; i < n; i++) {
      if (i == depot0) continue;
      double d = h_en_double(h_champ_facultatif(fiches[i], champ_dem));
      if (isnan(d) || isinf(d) || d < 0.0) { free(dist_brut); free(dur_brut); free(caps); free(fiches); free(demandes); h_erreur("demande invalide sur un arret."); }
      demandes[i] = (int64_t)llround(d);
    }
  }

  double *fdeb_b = NULL, *ffin_b = NULL;
  if (champ_fdeb && champ_ffin) {
    fdeb_b = (double *)calloc((size_t)n, sizeof(double));
    ffin_b = (double *)calloc((size_t)n, sizeof(double));
    for (int i = 0; i < n; i++) {
      if (fiches[i].genre == H_RIEN && i == depot0) continue;
      double d0 = h_en_double(h_champ_facultatif(fiches[i], champ_fdeb));
      double d1 = h_en_double(h_champ_facultatif(fiches[i], champ_ffin));
      if (isnan(d0) || isinf(d0) || isnan(d1) || isinf(d1)) {
        free(dist_brut); free(dur_brut); free(caps); free(fiches); free(demandes); free(fdeb_b); free(ffin_b);
        h_erreur("fenetre horaire invalide sur un arret.");
      }
      fdeb_b[i] = d0;
      ffin_b[i] = d1;
    }
  }

  double ech_dist = ho_echelle_entiere(dist_brut, n * n, cout_fixe_d);
  int64_t *distances_i = (int64_t *)malloc((size_t)(n * n) * sizeof(int64_t));
  for (int i = 0; i < n * n; i++) distances_i[i] = (int64_t)llround(dist_brut[i] * ech_dist);
  int64_t cout_fixe_i = (int64_t)llround(cout_fixe_d * ech_dist);

  const double *base_dur = dur_brut ? dur_brut : dist_brut;
  double ech_dur = ho_echelle_entiere(base_dur, n * n, duree_service_d);
  if (fdeb_b && ffin_b) {
    double e1 = ho_echelle_entiere(fdeb_b, n, 0.0);
    double e2 = ho_echelle_entiere(ffin_b, n, 0.0);
    if (e1 > ech_dur) ech_dur = e1;
    if (e2 > ech_dur) ech_dur = e2;
  }
  int64_t *durees_i = NULL;
  if (dur_brut || ech_dur != ech_dist) {
    durees_i = (int64_t *)malloc((size_t)(n * n) * sizeof(int64_t));
    for (int i = 0; i < n * n; i++) durees_i[i] = (int64_t)llround(base_dur[i] * ech_dur);
  }
  int64_t *fdeb_i = NULL, *ffin_i = NULL;
  if (fdeb_b && ffin_b) {
    fdeb_i = (int64_t *)malloc((size_t)n * sizeof(int64_t));
    ffin_i = (int64_t *)malloc((size_t)n * sizeof(int64_t));
    for (int i = 0; i < n; i++) {
      fdeb_i[i] = (int64_t)llround(fdeb_b[i] * ech_dur);
      ffin_i[i] = (int64_t)llround(ffin_b[i] * ech_dur);
    }
  }

  HOTourneesSpec spec;
  memset(&spec, 0, sizeof(spec));
  spec.nb_noeuds = n;
  spec.depot = depot0;
  spec.nb_vehicules = nv;
  spec.distances = distances_i;
  spec.echelle_distance = ech_dist;
  spec.durees = durees_i;
  spec.echelle_duree = ech_dur;
  spec.demandes = (demandes && caps) ? demandes : NULL;
  spec.capacites = (demandes && caps) ? caps : NULL;
  spec.a_fenetres = (fdeb_i && ffin_i) ? 1 : 0;
  spec.fenetre_debut = fdeb_i;
  spec.fenetre_fin = ffin_i;
  spec.duree_service = (int64_t)llround(duree_service_d * ech_dur);
  spec.sans_retour_au_depot = sans_retour;
  spec.cout_fixe_vehicule = cout_fixe_i;
  spec.delai_secondes = delai;
  spec.deterministe = 1;

  HOTourneesResultat res = ho_tournees_resoudre(&spec);
  free(dist_brut); free(dur_brut); free(caps); free(demandes); free(fdeb_b); free(ffin_b);
  free(distances_i); free(durees_i); free(fdeb_i); free(ffin_i);

  if (res.statut == HO_OR_ERREUR) {
    char err[512];
    snprintf(err, sizeof(err), "%s", res.erreur);
    ho_tournees_liberer(&res);
    free(fiches);
    h_erreur("%s", err);
  }

  HValeur *routes_v = res.nb_tournees > 0 ? (HValeur *)malloc((size_t)res.nb_tournees * sizeof(HValeur)) : NULL;
  size_t nb_actives = 0;
  for (int i = 0; i < res.nb_tournees; i++) {
    const HOTourneeRoute *tr = &res.tournees[i];
    int a_client = 0;
    for (int k = 0; k < tr->nb_etapes; k++) {
      if (tr->indices[k] != depot0) { a_client = 1; break; }
    }
    if (!a_client) continue;
    HValeur *etapes = tr->nb_etapes > 0 ? (HValeur *)malloc((size_t)tr->nb_etapes * sizeof(HValeur)) : NULL;
    HValeur *indices = tr->nb_etapes > 0 ? (HValeur *)malloc((size_t)tr->nb_etapes * sizeof(HValeur)) : NULL;
    HValeur *horaires = (tr->horaires && tr->nb_etapes > 0) ? (HValeur *)malloc((size_t)tr->nb_etapes * sizeof(HValeur)) : NULL;
    for (int k = 0; k < tr->nb_etapes; k++) {
      etapes[k] = ho_libelle_arret_c(fiches[tr->indices[k]], tr->indices[k], depot0);
      indices[k] = h_entier((int64_t)(tr->indices[k] + 1));
      if (horaires) horaires[k] = h_nombre(tr->horaires[k]);
    }
    HValeur l_etapes = h_liste((size_t)tr->nb_etapes, etapes);
    HValeur l_indices = h_liste((size_t)tr->nb_etapes, indices);
    HValeur l_horaires = horaires ? h_liste((size_t)tr->nb_etapes, horaires) : h_liste(0, NULL);
    free(etapes); free(indices); free(horaires);
    routes_v[nb_actives++] = h_fiche(6, (HChamp[]){
      { "vehicule", h_entier(tr->vehicule) },
      { "etapes", l_etapes },
      { "indices", l_indices },
      { "distance", h_nombre(tr->distance) },
      { "charge", h_entier(tr->charge) },
      { "horaires", l_horaires },
    });
  }
  HValeur l_tournees = h_liste(nb_actives, routes_v);
  free(routes_v);
  free(fiches);

  const char *lib = ho_tournees_libelle_statut(res.statut);
  double dtot = res.distance_totale;
  double dur = res.duree;
  ho_tournees_liberer(&res);

  return h_fiche(4, (HChamp[]){
    { "statut", h_texte(lib) },
    { "distanceTotale", h_nombre(dtot) },
    { "duree", h_nombre(dur) },
    { "tournees", l_tournees },
  });
}

typedef struct {
  int idx;
  int64_t debut;
  int64_t fin;
} HOptimEtapeTri;

static int ho_cmp_etapes_c(const void *a, const void *b) {
  const HOptimEtapeTri *x = (const HOptimEtapeTri *)a;
  const HOptimEtapeTri *y = (const HOptimEtapeTri *)b;
  if (x->debut != y->debut) return x->debut < y->debut ? -1 : 1;
  if (x->fin != y->fin) return x->fin < y->fin ? -1 : 1;
  return x->idx - y->idx;
}

static H_PEUT_SERVIR int ho_trouver_tache_c(const HListe *taches, const HValeur *noms, HValeur ref, int ligne) {
  h_ligne = ligne;
  int n = (int)taches->nombre;
  if (ref.genre == H_TEXTE) {
    for (int i = 0; i < n; i++) if (h_egal(noms[i], ref)) return i;
  } else if (ref.genre == H_ENTIER || ref.genre == H_NOMBRE) {
    int k = (int)llround(h_en_double(ref));
    if (k >= 1 && k <= n) return k - 1;
  }
  for (int i = 0; i < n; i++) if (h_egal(taches->elements[i], ref)) return i;
  h_erreur("tache inconnue dans « ordre ... avant ... ».");
  return 0;
}

static H_PEUT_SERVIR int ho_edt_dfs_cycle(int u, int n, int nb_ordres, const int *av, const int *ap, signed char *etat) {
  etat[u] = 1;
  for (int k = 0; k < nb_ordres; k++) {
    if (av[k] != u) continue;
    int v = ap[k];
    if (etat[v] == 1) return 1;
    if (etat[v] == 0 && ho_edt_dfs_cycle(v, n, nb_ordres, av, ap, etat)) return 1;
  }
  etat[u] = 2;
  return 0;
}

static H_PEUT_SERVIR HValeur h_optim_edt(
  HValeur taches_v,
  const char *champ_duree,
  const char *champ_ressource,
  const char *champ_debut_tot,
  const char *champ_fin_tard,
  double horizon_d,
  int nb_ordres_dir,
  const HValeur *ordres_av_v,
  const HValeur *ordres_ap_v,
  int nb_ordres_listes,
  const HValeur *ordres_listes_v,
  int nb_indispos_in,
  const HValeur *ind_res_v,
  const double *ind_deb_d,
  const double *ind_fin_d,
  HOEdtObjectif objectif,
  double delai,
  int ligne
) {
  h_ligne = ligne;
  if (isnan(delai) || isinf(delai) || delai <= 0.0) {
    h_erreur("le delai de « en au plus ... secondes » doit etre strictement superieur a 0.");
  }
  const HListe *tl = ho_exiger_liste(taches_v, "taches", ligne);
  int64_t horizon = (int64_t)llround(horizon_d);
  if (horizon <= 0) h_erreur("l'horizon de « planifier emploi du temps : » doit etre strictement positif.");
  int n = (int)tl->nombre;

  HValeur *noms = n > 0 ? (HValeur *)calloc((size_t)n, sizeof(HValeur)) : NULL;
  HValeur *res_noms = n > 0 ? (HValeur *)calloc((size_t)n, sizeof(HValeur)) : NULL;
  HValeur *res_uniques = n > 0 ? (HValeur *)calloc((size_t)n, sizeof(HValeur)) : NULL;
  int nb_res = 0;
  int64_t *durees = n > 0 ? (int64_t *)calloc((size_t)n, sizeof(int64_t)) : NULL;
  int *ressources = n > 0 ? (int *)calloc((size_t)n, sizeof(int)) : NULL;
  int64_t *dmin = (n > 0 && champ_debut_tot) ? (int64_t *)calloc((size_t)n, sizeof(int64_t)) : NULL;
  int64_t *fmax = (n > 0 && champ_fin_tard) ? (int64_t *)calloc((size_t)n, sizeof(int64_t)) : NULL;

  for (int i = 0; i < n; i++) {
    HValeur t = tl->elements[i];
    HValeur nm = (t.genre == H_DICO) ? h_champ_facultatif(t, "nom") : H_RIEN_V;
    if (nm.genre == H_TEXTE && ((const HTexte *)nm.v.o)->octets > 0) {
      noms[i] = nm;
    } else {
      char buf[48];
      snprintf(buf, sizeof(buf), "T\\xc3\\xa2" "che %d", i + 1);
      noms[i] = h_texte_n(buf, strlen(buf));
    }
    double dv = h_en_double(h_champ_facultatif(t, champ_duree));
    if (isnan(dv) || isinf(dv) || dv < 0.0) h_erreur("duree invalide dans « planifier emploi du temps : ».");
    durees[i] = (int64_t)llround(dv);

    ressources[i] = -1;
    res_noms[i] = h_texte("");
    if (champ_ressource) {
      HValeur rv = h_champ_facultatif(t, champ_ressource);
      if (rv.genre != H_RIEN) {
        HValeur rt = h_en_texte(rv);
        if (rt.genre == H_TEXTE && ((const HTexte *)rt.v.o)->octets > 0) {
          res_noms[i] = rt;
          int trouve = -1;
          for (int k = 0; k < nb_res; k++) {
            if (h_egal(res_uniques[k], rt)) { trouve = k; break; }
          }
          if (trouve < 0) { trouve = nb_res; res_uniques[nb_res++] = rt; }
          ressources[i] = trouve;
        }
      }
    }
    if (dmin) {
      HValeur v = h_champ_facultatif(t, champ_debut_tot);
      dmin[i] = v.genre == H_RIEN ? 0 : (int64_t)llround(h_en_double(v));
    }
    if (fmax) {
      HValeur v = h_champ_facultatif(t, champ_fin_tard);
      fmax[i] = v.genre == H_RIEN ? horizon : (int64_t)llround(h_en_double(v));
    }
  }

  int cap_ord = nb_ordres_dir + 16;
  int nb_ord = 0;
  int *ord_av = (int *)malloc((size_t)cap_ord * sizeof(int));
  int *ord_ap = (int *)malloc((size_t)cap_ord * sizeof(int));
  for (int i = 0; i < nb_ordres_dir; i++) {
    ord_av[nb_ord] = ho_trouver_tache_c(tl, noms, ordres_av_v[i], ligne);
    ord_ap[nb_ord] = ho_trouver_tache_c(tl, noms, ordres_ap_v[i], ligne);
    nb_ord++;
  }
  for (int i = 0; i < nb_ordres_listes; i++) {
    const HListe *ol = ho_exiger_liste(ordres_listes_v[i], "ordres", ligne);
    for (size_t j = 0; j < ol->nombre; j++) {
      HValeur paire = ol->elements[j];
      HValeur va = H_RIEN_V, vb = H_RIEN_V;
      if (paire.genre == H_LISTE && ((const HListe *)paire.v.o)->nombre == 2) {
        va = ((const HListe *)paire.v.o)->elements[0];
        vb = ((const HListe *)paire.v.o)->elements[1];
      } else if (paire.genre == H_DICO) {
        va = h_champ_facultatif(paire, "avant");
        vb = h_champ_facultatif(paire, "apres");
      } else {
        h_erreur("chaque element de « ordres » doit etre une paire [avant, apres].");
      }
      if (nb_ord >= cap_ord) {
        cap_ord *= 2;
        ord_av = (int *)realloc(ord_av, (size_t)cap_ord * sizeof(int));
        ord_ap = (int *)realloc(ord_ap, (size_t)cap_ord * sizeof(int));
      }
      ord_av[nb_ord] = ho_trouver_tache_c(tl, noms, va, ligne);
      ord_ap[nb_ord] = ho_trouver_tache_c(tl, noms, vb, ligne);
      nb_ord++;
    }
  }

  if (n > 0 && nb_ord > 0) {
    signed char *etat = (signed char *)calloc((size_t)n, 1);
    int cyc = 0;
    for (int i = 0; i < n && !cyc; i++) {
      if (etat[i] == 0 && ho_edt_dfs_cycle(i, n, nb_ord, ord_av, ord_ap, etat)) cyc = 1;
    }
    free(etat);
    if (cyc) {
      free(noms); free(res_noms); free(res_uniques); free(durees); free(ressources);
      free(dmin); free(fmax); free(ord_av); free(ord_ap);
      h_erreur("cycle de precedences detecte dans « planifier emploi du temps : ».");
    }
  }

  int *ind_res = nb_indispos_in > 0 ? (int *)malloc((size_t)nb_indispos_in * sizeof(int)) : NULL;
  int64_t *ind_deb = nb_indispos_in > 0 ? (int64_t *)malloc((size_t)nb_indispos_in * sizeof(int64_t)) : NULL;
  int64_t *ind_fin = nb_indispos_in > 0 ? (int64_t *)malloc((size_t)nb_indispos_in * sizeof(int64_t)) : NULL;
  int nb_ind = 0;
  for (int i = 0; i < nb_indispos_in; i++) {
    HValeur rt = h_en_texte(ind_res_v[i]);
    int rid = -1;
    for (int k = 0; k < nb_res; k++) { if (h_egal(res_uniques[k], rt)) { rid = k; break; } }
    if (rid < 0) continue;
    int64_t d0 = (int64_t)llround(ind_deb_d[i]);
    int64_t d1 = (int64_t)llround(ind_fin_d[i]);
    if (d0 > d1) h_erreur("plage d'indisponibilite inversee.");
    ind_res[nb_ind] = rid;
    ind_deb[nb_ind] = d0;
    ind_fin[nb_ind] = d1;
    nb_ind++;
  }

  HOEdtSpec spec;
  memset(&spec, 0, sizeof(spec));
  spec.nb_taches = n;
  spec.horizon = horizon;
  spec.durees = durees;
  spec.ressources = ressources;
  spec.nb_ressources = nb_res;
  spec.debut_min = dmin;
  spec.fin_max = fmax;
  spec.nb_ordres = nb_ord;
  spec.ordre_avant = ord_av;
  spec.ordre_apres = ord_ap;
  spec.nb_indispos = nb_ind;
  spec.indispo_ressource = ind_res;
  spec.indispo_debut = ind_deb;
  spec.indispo_fin = ind_fin;
  spec.objectif = objectif;
  spec.delai_secondes = delai;
  spec.deterministe = 1;

  HOEdtResultat res = ho_edt_resoudre(&spec);
  free(res_uniques); free(durees); free(ressources); free(dmin); free(fmax);
  free(ord_av); free(ord_ap); free(ind_res); free(ind_deb); free(ind_fin);

  if (res.statut == HO_OR_ERREUR) {
    char err[512];
    snprintf(err, sizeof(err), "%s", res.erreur);
    ho_edt_liberer(&res);
    free(noms); free(res_noms);
    h_erreur("%s", err);
  }

  HValeur l_etapes = h_liste(0, NULL);
  if (res.a_solution && n > 0 && res.debuts && res.fins) {
    HOptimEtapeTri *tri = (HOptimEtapeTri *)malloc((size_t)n * sizeof(HOptimEtapeTri));
    for (int i = 0; i < n; i++) { tri[i].idx = i; tri[i].debut = res.debuts[i]; tri[i].fin = res.fins[i]; }
    qsort(tri, (size_t)n, sizeof(HOptimEtapeTri), ho_cmp_etapes_c);
    HValeur *arr = (HValeur *)malloc((size_t)n * sizeof(HValeur));
    for (int k = 0; k < n; k++) {
      int i = tri[k].idx;
      arr[k] = h_fiche(4, (HChamp[]){
        { "nom", noms[i] },
        { "ressource", res_noms[i] },
        { "debut", h_entier(tri[k].debut) },
        { "fin", h_entier(tri[k].fin) },
      });
    }
    l_etapes = h_liste((size_t)n, arr);
    free(arr);
    free(tri);
  }
  free(noms); free(res_noms);

  const char *lib = ho_or_libelle_statut(res.statut);
  int64_t dtot = res.duree_totale;
  double dur = res.duree;
  ho_edt_liberer(&res);

  return h_fiche(4, (HChamp[]){
    { "statut", h_texte(lib) },
    { "dureeTotale", h_entier(dtot) },
    { "duree", h_nombre(dur) },
    { "etapes", l_etapes },
  });
}
`;

/** Rétrocompatibilité interne : toutes les aides HiGHS. */
export const C_OPTIM_AIDES = C_OPTIM_COMMUN_AIDES + C_OPTIM_HIGHS_AIDES;

function collecterVariablesLibres(noeud: unknown, locaux: ReadonlySet<string>, trouves: Set<string>): void {
  if (!noeud || typeof noeud !== 'object') return;
  if (Array.isArray(noeud)) {
    for (const el of noeud) collecterVariablesLibres(el, locaux, trouves);
    return;
  }
  const o = noeud as Record<string, unknown>;
  if (o.type === 'variable' && typeof o.nom === 'string') {
    if (!locaux.has(o.nom)) trouves.add(o.nom);
    return;
  }
  if (o.genre === 'sommeBoucle' || o.genre === 'boucle' || (o.genre === 'tousDifferents' && typeof o.variable === 'string')) {
    if (o.liste) collecterVariablesLibres(o.liste, locaux, trouves);
    if (o.debut) collecterVariablesLibres(o.debut, locaux, trouves);
    if (o.fin) collecterVariablesLibres(o.fin, locaux, trouves);
    const sous = new Set(locaux);
    if (typeof o.variable === 'string') sous.add(o.variable);
    collecterVariablesLibres(o.corps, sous, trouves);
    return;
  }
  if (o.type === 'optimiser') {
    const decs = o.decisions as ValeurOptimRI['decisions'];
    for (const d of decs) {
      if (d.index1) collecterVariablesLibres(d.index1.liste, locaux, trouves);
      if (d.index2) collecterVariablesLibres(d.index2.liste, locaux, trouves);
      const sous = new Set(locaux);
      if (d.index1) sous.add(d.index1.variable);
      if (d.index2) sous.add(d.index2.variable);
      if (d.min) collecterVariablesLibres(d.min, sous, trouves);
      if (d.max) collecterVariablesLibres(d.max, sous, trouves);
    }
    if (o.objectif) collecterVariablesLibres((o.objectif as NonNullable<ValeurOptimRI['objectif']>).expression, locaux, trouves);
    collecterVariablesLibres(o.contraintes, locaux, trouves);
    if (o.delai) collecterVariablesLibres(o.delai, locaux, trouves);
    return;
  }
  for (const v of Object.values(o)) collecterVariablesLibres(v, locaux, trouves);
}

interface InfoDecC {
  id: number;
  nom: string;
  champ: string;
  arite: 0 | 1 | 2;
  typeC: 'HO_VAR_CONTINUE' | 'HO_VAR_ENTIERE' | 'HO_VAR_BOOLEENNE';
}

/** Traduit `resoudre fichier modele "…"` en appel C. */
export function fichierModeleC(valeur: ValeurFichierModeleRI, x: (v: Valeur) => string): string {
  const delai = valeur.delai ? `h_en_double(${x(valeur.delai)})` : '30.0';
  return `h_optim_fichier_modele(${chaineC(valeur.chemin)}, ${delai}, ${valeur.ligne})`;
}

/** Traduit `planifier tournees :` en appel C vers `h_optim_tournees(...)`. */
export function tourneesC(valeur: ValeurTourneesRI, x: (v: Valeur) => string): string {
  const depot = valeur.depot ? `h_en_double(${x(valeur.depot)})` : '1.0';
  const arrets = valeur.arrets ? x(valeur.arrets) : 'H_RIEN_V';
  const aNbVeh = valeur.nbVehicules ? '1' : '0';
  const nbVeh = valeur.nbVehicules ? `h_en_double(${x(valeur.nbVehicules)})` : '0.0';
  const aCapUni = valeur.capaciteUniforme ? '1' : '0';
  const capUni = valeur.capaciteUniforme ? `h_en_double(${x(valeur.capaciteUniforme)})` : '0.0';
  const capsListe = valeur.capacitesListe ? x(valeur.capacitesListe) : 'H_RIEN_V';
  const dist = x(valeur.distances);
  const dur = valeur.durees ? x(valeur.durees) : 'H_RIEN_V';
  const dem = valeur.champDemande ? chaineC(camel(valeur.champDemande)) : 'NULL';
  const fdeb = valeur.champFenetreDebut ? chaineC(camel(valeur.champFenetreDebut)) : 'NULL';
  const ffin = valeur.champFenetreFin ? chaineC(camel(valeur.champFenetreFin)) : 'NULL';
  const service = valeur.dureeService ? `h_en_double(${x(valeur.dureeService)})` : '0.0';
  const sansRetour = valeur.sansRetourAuDepot ? '1' : '0';
  const coutFixe = valeur.coutFixeVehicule ? `h_en_double(${x(valeur.coutFixeVehicule)})` : '0.0';
  const delai = valeur.delai ? `h_en_double(${x(valeur.delai)})` : '30.0';
  return `h_optim_tournees(${depot}, ${arrets}, ${aNbVeh}, ${nbVeh}, ${aCapUni}, ${capUni}, ${capsListe}, ${dist}, ${dur}, ${dem}, ${fdeb}, ${ffin}, ${service}, ${sansRetour}, ${coutFixe}, ${delai}, ${valeur.ligne})`;
}

/** Traduit `planifier emploi du temps :` en une fonction C statique `h_edt_<n>(...)` + son appel. */
export function emploiDuTempsC(valeur: ValeurEmploiDuTempsRI, outils: OutilsOptimC): string {
  const id = outils.numero();
  const fnNom = `h_edt_${id}`;
  const disponibles = new Set(outils.capturesDisponibles());
  const libres = new Set<string>();
  collecterVariablesLibres(valeur, new Set(), libres);
  const captures = [...libres].filter((nom) => disponibles.has(nom));

  const portee = new Map<string, string>();
  captures.forEach((nom, i) => portee.set(nom, `__cap_${i}`));
  const xv = (v: Valeur) => outils.avecPortee(portee, () => outils.x(v));

  const lignes: string[] = [];
  const params = captures.length ? captures.map((_, i) => `HValeur __cap_${i}`).join(', ') : 'void';
  lignes.push(`static HValeur ${fnNom}(${params}) {`);
  lignes.push(`  h_ligne = ${valeur.ligne};`);

  const nOrd = valeur.ordres.length;
  if (nOrd > 0) {
    lignes.push(`  HValeur __o_av[${nOrd}] = { ${valeur.ordres.map((o) => xv(o.avant)).join(', ')} };`);
    lignes.push(`  HValeur __o_ap[${nOrd}] = { ${valeur.ordres.map((o) => xv(o.apres)).join(', ')} };`);
  }
  const nOl = valeur.ordresListes.length;
  if (nOl > 0) {
    lignes.push(`  HValeur __ol[${nOl}] = { ${valeur.ordresListes.map((ol) => xv(ol)).join(', ')} };`);
  }
  const nInd = valeur.indispos.length;
  if (nInd > 0) {
    lignes.push(`  HValeur __i_res[${nInd}] = { ${valeur.indispos.map((i) => xv(i.ressource)).join(', ')} };`);
    lignes.push(`  double __i_deb[${nInd}] = { ${valeur.indispos.map((i) => `h_en_double(${xv(i.debut)})`).join(', ')} };`);
    lignes.push(`  double __i_fin[${nInd}] = { ${valeur.indispos.map((i) => `h_en_double(${xv(i.fin)})`).join(', ')} };`);
  }
  const objC = valeur.objectif === 'retards' ? 'HO_EDT_MIN_RETARDS' : valeur.objectif === 'duree' ? 'HO_EDT_MIN_DUREE_TOTALE' : 'HO_EDT_AUCUN';
  const delai = valeur.delai ? `h_en_double(${xv(valeur.delai)})` : '30.0';
  lignes.push(`  return h_optim_edt(${xv(valeur.taches)}, ${chaineC(camel(valeur.champDuree))}, ${valeur.champRessource ? chaineC(camel(valeur.champRessource)) : 'NULL'}, ${valeur.champDebutTot ? chaineC(camel(valeur.champDebutTot)) : 'NULL'}, ${valeur.champFinTard ? chaineC(camel(valeur.champFinTard)) : 'NULL'}, h_en_double(${xv(valeur.horizon)}), ${nOrd}, ${nOrd > 0 ? '__o_av' : 'NULL'}, ${nOrd > 0 ? '__o_ap' : 'NULL'}, ${nOl}, ${nOl > 0 ? '__ol' : 'NULL'}, ${nInd}, ${nInd > 0 ? '__i_res' : 'NULL'}, ${nInd > 0 ? '__i_deb' : 'NULL'}, ${nInd > 0 ? '__i_fin' : 'NULL'}, ${objC}, ${delai}, ${valeur.ligne});`);
  lignes.push(`}`);

  outils.statique(lignes.join('\n'));
  const argsAppel = captures.map((nom) => outils.exprCapture(nom)).join(', ');
  return `${fnNom}(${argsAppel})`;
}

/** Traduit `affecter … a … :` en une fonction C statique `h_aff_<n>(...)` (HiGHS ou OR-Tools CP-SAT) + son appel. */
export function affecterC(valeur: ValeurAffecterRI, outils: OutilsOptimC): string {
  const id = outils.numero();
  const fnNom = `h_aff_${id}`;
  const disponibles = new Set(outils.capturesDisponibles());
  const libres = new Set<string>();
  collecterVariablesLibres(valeur, new Set(), libres);
  const captures = [...libres].filter((nom) => disponibles.has(nom));

  const portee = new Map<string, string>();
  captures.forEach((nom, i) => portee.set(nom, `__cap_${i}`));
  const xv = (v: Valeur) => outils.avecPortee(portee, () => outils.x(v));

  let seq = 0;
  const tmp = (p: string) => `__af_${p}_${++seq}`;
  const estCp = valeur.moteur === 'cpsat';

  const lignes: string[] = [];
  const params = captures.length ? captures.map((_, i) => `HValeur __cap_${i}`).join(', ') : 'void';
  lignes.push(`static HValeur ${fnNom}(${params}) {`);
  lignes.push(`  h_ligne = ${valeur.ligne};`);
  lignes.push(`  double __delai = ${valeur.delai ? `h_en_double(${xv(valeur.delai)})` : '30.0'};`);
  lignes.push(`  if (isnan(__delai) || isinf(__delai) || __delai <= 0.0) h_erreur("le delai de « en au plus ... secondes » doit etre strictement superieur a 0.");`);
  lignes.push(`  HValeur __vs = ${xv(valeur.sources)}; HValeur __vc = ${xv(valeur.cibles)};`);
  lignes.push(`  const HListe *__ls = ho_exiger_liste(__vs, "affecter", ${valeur.ligne});`);
  lignes.push(`  const HListe *__lc = ho_exiger_liste(__vc, "affecter", ${valeur.ligne});`);
  lignes.push(`  int __ns = (int)__ls->nombre; int __nc = (int)__lc->nombre; int __nv = __ns * __nc;`);
  lignes.push(`  double *__couts = __nv > 0 ? (double *)calloc((size_t)__nv, sizeof(double)) : NULL;`);
  if (valeur.cout) {
    lignes.push(`  { const HListe *__mc = ho_exiger_liste(${xv(valeur.cout)}, "cout", ${valeur.ligne});`);
    lignes.push(`    if ((int)__mc->nombre != __ns) { free(__couts); h_erreur("la matrice « cout » n'a pas le bon nombre de lignes."); }`);
    lignes.push(`    for (int __i = 0; __i < __ns; __i++) {`);
    lignes.push(`      const HListe *__row = ho_exiger_liste(__mc->elements[__i], "cout", ${valeur.ligne});`);
    lignes.push(`      if ((int)__row->nombre != __nc) { free(__couts); h_erreur("la matrice « cout » n'a pas le bon nombre de colonnes."); }`);
    lignes.push(`      for (int __j = 0; __j < __nc; __j++) __couts[__i * __nc + __j] = h_en_double(__row->elements[__j]);`);
    lignes.push(`    } }`);
  }
  lignes.push(`  int *__lb = __nv > 0 ? (int *)calloc((size_t)__nv, sizeof(int)) : NULL;`);
  lignes.push(`  int *__ub = __nv > 0 ? (int *)malloc((size_t)__nv * sizeof(int)) : NULL;`);
  lignes.push(`  for (int __k = 0; __k < __nv; __k++) __ub[__k] = 1;`);
  lignes.push(`  int __imp = 0;`);

  for (const p of valeur.interdits) {
    const iV = tmp('is');
    const jV = tmp('jc');
    lignes.push(`  { int ${iV} = ho_indice_liste(__ls, ${xv(p.source)}, NULL, -1, "affecter", ${p.ligne});`);
    lignes.push(`    int ${jV} = ho_indice_liste(__lc, ${xv(p.cible)}, NULL, -1, "affecter", ${p.ligne});`);
    lignes.push(`    __ub[${iV} * __nc + ${jV}] = 0; }`);
  }
  for (const p of valeur.obliges) {
    const iV = tmp('os');
    const jV = tmp('oc');
    lignes.push(`  { int ${iV} = ho_indice_liste(__ls, ${xv(p.source)}, NULL, -1, "affecter", ${p.ligne});`);
    lignes.push(`    int ${jV} = ho_indice_liste(__lc, ${xv(p.cible)}, NULL, -1, "affecter", ${p.ligne});`);
    lignes.push(`    __lb[${iV} * __nc + ${jV}] = 1; if (__lb[${iV} * __nc + ${jV}] > __ub[${iV} * __nc + ${jV}]) __imp = 1; }`);
  }
  lignes.push(`  if (__imp) { free(__couts); free(__lb); free(__ub); return h_fiche(5, (HChamp[]){ { "statut", h_texte("impossible") }, { "coutTotal", H_RIEN_V }, { "objectif", H_RIEN_V }, { "duree", h_nombre(0.0) }, { "affectations", h_liste(0, NULL) } }); }`);

  if (!estCp) {
    // Voie HiGHS
    lignes.push(`  HOModele *__m = ho_creer();`);
    lignes.push(`  if (!__m) { free(__couts); free(__lb); free(__ub); h_erreur("impossible d'initialiser HiGHS."); }`);
    const sensC = valeur.objectif === 'maximiser' ? 'HO_SENS_MAXIMISER' : valeur.objectif === 'minimiser' ? 'HO_SENS_MINIMISER' : 'HO_SENS_AUCUN';
    lignes.push(`  ho_objectif(__m, ${sensC}, 0.0);`);
    lignes.push(`  for (int __k = 0; __k < __nv; __k++) ho_ajouter_variable(__m, (double)__lb[__k], (double)__ub[__k], __couts[__k], HO_VAR_BOOLEENNE);`);
    lignes.push(`  free(__lb); free(__ub);`);

    for (const r of valeur.regles) {
      const rMin = r.min ? `h_en_double(${xv(r.min)})` : '-INFINITY';
      const rMax = r.max ? `h_en_double(${xv(r.max)})` : 'INFINITY';
      const estSrcExpr = r.cote === 'sources' ? '1' : r.cote === 'cibles' ? '0' : `((${xv(r.liste)}).v.o == __vs.v.o || h_egal(${xv(r.liste)}, __vs))`;
      lignes.push(`  { double __rmin = ${rMin}; double __rmax = ${rMax}; int __es = ${estSrcExpr};`);
      lignes.push(`    if (__es) {`);
      lignes.push(`      int *__idx = __nc > 0 ? (int *)malloc((size_t)__nc * sizeof(int)) : NULL;`);
      lignes.push(`      double *__val = __nc > 0 ? (double *)malloc((size_t)__nc * sizeof(double)) : NULL;`);
      lignes.push(`      for (int __j = 0; __j < __nc; __j++) __val[__j] = 1.0;`);
      lignes.push(`      for (int __i = 0; __i < __ns; __i++) { for (int __j = 0; __j < __nc; __j++) __idx[__j] = __i * __nc + __j; ho_ajouter_contrainte(__m, __nc, __idx, __val, __rmin, __rmax); }`);
      lignes.push(`      free(__idx); free(__val);`);
      lignes.push(`    } else {`);
      lignes.push(`      int *__idx = __ns > 0 ? (int *)malloc((size_t)__ns * sizeof(int)) : NULL;`);
      lignes.push(`      double *__val = __ns > 0 ? (double *)malloc((size_t)__ns * sizeof(double)) : NULL;`);
      lignes.push(`      for (int __i = 0; __i < __ns; __i++) __val[__i] = 1.0;`);
      lignes.push(`      for (int __j = 0; __j < __nc; __j++) { for (int __i = 0; __i < __ns; __i++) __idx[__i] = __i * __nc + __j; ho_ajouter_contrainte(__m, __ns, __idx, __val, __rmin, __rmax); }`);
      lignes.push(`      free(__idx); free(__val);`);
      lignes.push(`    } }`);
    }

    lignes.push(`  HOResultat __res = ho_resoudre(__m, __delai, 1);`);
    lignes.push(`  ho_detruire(__m);`);
    lignes.push(`  if (__res.statut == HO_STATUT_ERREUR) { char __err[512]; snprintf(__err, sizeof(__err), "%s", __res.erreur); ho_liberer_resultat(&__res); free(__couts); h_erreur("%s", __err); }`);
    lignes.push(`  HValeur __l_aff = h_liste(0, NULL); double __somme = 0.0;`);
    lignes.push(`  if (__res.a_solution && __res.valeurs && __nv > 0) {`);
    lignes.push(`    HValeur *__arr = (HValeur *)malloc((size_t)__nv * sizeof(HValeur)); size_t __na = 0;`);
    lignes.push(`    for (int __i = 0; __i < __ns; __i++) for (int __j = 0; __j < __nc; __j++) {`);
    lignes.push(`      if (__res.valeurs[__i * __nc + __j] >= 0.5) {`);
    lignes.push(`        double __c = __couts[__i * __nc + __j]; __somme += __c;`);
    lignes.push(`        __arr[__na++] = h_fiche(3, (HChamp[]){ { "source", __ls->elements[__i] }, { "cible", __lc->elements[__j] }, { "cout", h_nombre(__c) } });`);
    lignes.push(`      }`);
    lignes.push(`    }`);
    lignes.push(`    __l_aff = h_liste(__na, __arr); free(__arr);`);
    lignes.push(`  }`);
    lignes.push(`  free(__couts);`);
    lignes.push(`  const char *__lib = ho_libelle_statut(__res.statut);`);
    lignes.push(`  HValeur __ct = __res.a_solution ? h_nombre(__somme == 0.0 ? 0.0 : __somme) : H_RIEN_V;`);
    lignes.push(`  double __dur = __res.duree;`);
    lignes.push(`  ho_liberer_resultat(&__res);`);
    lignes.push(`  return h_fiche(5, (HChamp[]){ { "statut", h_texte(__lib) }, { "coutTotal", __ct }, { "objectif", __ct }, { "duree", h_nombre(__dur) }, { "affectations", __l_aff } });`);
  } else {
    // Voie OR-Tools CP-SAT
    lignes.push(`  HOCpSat *__m = ho_cpsat_creer();`);
    lignes.push(`  if (!__m) { free(__couts); free(__lb); free(__ub); h_erreur("impossible d'initialiser OR-Tools CP-SAT."); }`);
    lignes.push(`  for (int __k = 0; __k < __nv; __k++) ho_cpsat_ajouter_var(__m, (int64_t)__lb[__k], (int64_t)__ub[__k], 0);`);
    lignes.push(`  free(__lb); free(__ub);`);

    for (const r of valeur.regles) {
      const rMin = r.min ? `(int64_t)llround(h_en_double(${xv(r.min)}))` : 'INT64_MIN';
      const rMax = r.max ? `(int64_t)llround(h_en_double(${xv(r.max)}))` : 'INT64_MAX';
      const estSrcExpr = r.cote === 'sources' ? '1' : r.cote === 'cibles' ? '0' : `((${xv(r.liste)}).v.o == __vs.v.o || h_egal(${xv(r.liste)}, __vs))`;
      lignes.push(`  { int64_t __rmin = ${rMin}; int64_t __rmax = ${rMax}; int __es = ${estSrcExpr};`);
      lignes.push(`    if (__es) {`);
      lignes.push(`      int *__idx = __nc > 0 ? (int *)malloc((size_t)__nc * sizeof(int)) : NULL;`);
      lignes.push(`      int64_t *__val = __nc > 0 ? (int64_t *)malloc((size_t)__nc * sizeof(int64_t)) : NULL;`);
      lignes.push(`      for (int __j = 0; __j < __nc; __j++) __val[__j] = 1;`);
      lignes.push(`      for (int __i = 0; __i < __ns; __i++) { for (int __j = 0; __j < __nc; __j++) __idx[__j] = __i * __nc + __j; ho_cpsat_ajouter_lineaire(__m, __nc, __idx, __val, __rmin, __rmax); }`);
      lignes.push(`      free(__idx); free(__val);`);
      lignes.push(`    } else {`);
      lignes.push(`      int *__idx = __ns > 0 ? (int *)malloc((size_t)__ns * sizeof(int)) : NULL;`);
      lignes.push(`      int64_t *__val = __ns > 0 ? (int64_t *)malloc((size_t)__ns * sizeof(int64_t)) : NULL;`);
      lignes.push(`      for (int __i = 0; __i < __ns; __i++) __val[__i] = 1;`);
      lignes.push(`      for (int __j = 0; __j < __nc; __j++) { for (int __i = 0; __i < __ns; __i++) __idx[__i] = __i * __nc + __j; ho_cpsat_ajouter_lineaire(__m, __ns, __idx, __val, __rmin, __rmax); }`);
      lignes.push(`      free(__idx); free(__val);`);
      lignes.push(`    } }`);
    }

    const emettreCondAff = (cond: ConditionAffecterRI): string => {
      const lv = tmp('lit');
      if (cond.genre === 'non') {
        const s = emettreCondAff(cond.valeur);
        lignes.push(`  int ${lv} = ho_cpsat_lit_non(__m, ${s});`);
        return lv;
      }
      if (cond.genre === 'et' || cond.genre === 'ou') {
        const g = emettreCondAff(cond.gauche);
        const d = emettreCondAff(cond.droite);
        lignes.push(`  int ${lv} = ho_cpsat_lit_${cond.genre}(__m, 2, (int[]){ ${g}, ${d} });`);
        return lv;
      }
      const iv = tmp('si');
      const jv = tmp('cj');
      lignes.push(`  int ${iv} = ho_indice_liste(__ls, ${xv(cond.source)}, NULL, -1, "affecter", ${cond.ligne});`);
      lignes.push(`  int ${jv} = ho_indice_liste(__lc, ${xv(cond.cible)}, NULL, -1, "affecter", ${cond.ligne});`);
      lignes.push(`  int ${lv} = ho_cpsat_lit_var_bool(__m, ${iv} * __nc + ${jv});`);
      return lv;
    };

    for (const cl of valeur.contraintesLogiques) {
      if (cl.genre === 'implication') {
        lignes.push(`  {`);
        const l1 = emettreCondAff(cl.condition);
        const l2 = emettreCondAff(cl.consequence);
        lignes.push(`    ho_cpsat_ajouter_implication(__m, ${l1}, ${l2});`);
        lignes.push(`  }`);
      } else {
        const n = cl.elements.length;
        const kv = tmp('ck');
        const av = tmp('ca');
        lignes.push(`  { int64_t ${kv} = (int64_t)llround(h_en_double(${xv(cl.seuil)}));`);
        const lits = cl.elements.map(emettreCondAff);
        const lb = cl.mode === 'auPlus' ? '0' : kv;
        const ub = cl.mode === 'auMoins' ? String(n) : kv;
        if (n > 0) {
          lignes.push(`    int ${av}[${n}] = { ${lits.join(', ')} };`);
          lignes.push(`    ho_cpsat_ajouter_cardinalite(__m, ${n}, ${av}, ${lb}, ${ub});`);
        } else {
          lignes.push(`    ho_cpsat_ajouter_cardinalite(__m, 0, NULL, ${lb}, ${ub});`);
        }
        lignes.push(`  }`);
      }
    }

    if (valeur.objectif) {
      const sensC = valeur.objectif === 'maximiser' ? '-1' : '1';
      lignes.push(`  if (__nv > 0) { double __ech = ho_echelle_entiere(__couts, __nv, 0.0);`);
      lignes.push(`    int *__idx = (int *)malloc((size_t)__nv * sizeof(int)); int64_t *__ci = (int64_t *)malloc((size_t)__nv * sizeof(int64_t));`);
      lignes.push(`    for (int __k = 0; __k < __nv; __k++) { __idx[__k] = __k; __ci[__k] = (int64_t)llround(__couts[__k] * __ech); }`);
      lignes.push(`    ho_cpsat_objectif(__m, ${sensC}, __nv, __idx, __ci, 0, __ech); free(__idx); free(__ci); }`);
    }

    lignes.push(`  HOCpResultat __res = ho_cpsat_resoudre(__m, __delai, 1);`);
    lignes.push(`  ho_cpsat_detruire(__m);`);
    lignes.push(`  if (__res.statut == HO_OR_ERREUR) { char __err[512]; snprintf(__err, sizeof(__err), "%s", __res.erreur); ho_cpsat_liberer_resultat(&__res); free(__couts); h_erreur("%s", __err); }`);
    lignes.push(`  HValeur __l_aff = h_liste(0, NULL); double __somme = 0.0;`);
    lignes.push(`  if (__res.a_solution && __res.valeurs && __nv > 0) {`);
    lignes.push(`    HValeur *__arr = (HValeur *)malloc((size_t)__nv * sizeof(HValeur)); size_t __na = 0;`);
    lignes.push(`    for (int __i = 0; __i < __ns; __i++) for (int __j = 0; __j < __nc; __j++) {`);
    lignes.push(`      if (__res.valeurs[__i * __nc + __j] != 0) {`);
    lignes.push(`        double __c = __couts[__i * __nc + __j]; __somme += __c;`);
    lignes.push(`        __arr[__na++] = h_fiche(3, (HChamp[]){ { "source", __ls->elements[__i] }, { "cible", __lc->elements[__j] }, { "cout", h_nombre(__c) } });`);
    lignes.push(`      }`);
    lignes.push(`    }`);
    lignes.push(`    __l_aff = h_liste(__na, __arr); free(__arr);`);
    lignes.push(`  }`);
    lignes.push(`  free(__couts);`);
    lignes.push(`  const char *__lib = ho_or_libelle_statut(__res.statut);`);
    lignes.push(`  HValeur __ct = __res.a_solution ? h_nombre(__somme == 0.0 ? 0.0 : __somme) : H_RIEN_V;`);
    lignes.push(`  double __dur = __res.duree;`);
    lignes.push(`  ho_cpsat_liberer_resultat(&__res);`);
    lignes.push(`  return h_fiche(5, (HChamp[]){ { "statut", h_texte(__lib) }, { "coutTotal", __ct }, { "objectif", __ct }, { "duree", h_nombre(__dur) }, { "affectations", __l_aff } });`);
  }

  lignes.push(`}`);
  outils.statique(lignes.join('\n'));
  const argsAppel = captures.map((nom) => outils.exprCapture(nom)).join(', ');
  return `${fnNom}(${argsAppel})`;
}

/** Traduit un bloc `optimiser :` en une fonction C statique `h_optim_<n>(...)` + son appel. */
export function optimiserC(valeur: ValeurOptimRI, outils: OutilsOptimC): string {
  if (valeur.moteur === 'cpsat') {
    return optimiserCpSatC(valeur, outils);
  }
  const id = outils.numero();
  const fnNom = `h_optim_${id}`;
  const disponibles = new Set(outils.capturesDisponibles());
  const libres = new Set<string>();
  collecterVariablesLibres(valeur, new Set(), libres);
  const captures = [...libres].filter((nom) => disponibles.has(nom));

  const portee = new Map<string, string>();
  captures.forEach((nom, i) => portee.set(nom, `__cap_${i}`));

  let seq = 0;
  const tmp = (p: string) => `__o_${p}_${++seq}`;

  const decInfos = new Map<string, InfoDecC>();
  valeur.decisions.forEach((d, idx) => {
    decInfos.set(d.nom, {
      id: idx,
      nom: d.nom,
      champ: camel(d.nom),
      arite: d.index2 ? 2 : d.index1 ? 1 : 0,
      typeC: d.sorte === 'booleen' ? 'HO_VAR_BOOLEENNE' : d.sorte === 'entier' ? 'HO_VAR_ENTIERE' : 'HO_VAR_CONTINUE',
    });
  });

  const lignes: string[] = [];

  const emettreExpr = (
    expr: ExprLineaireRI,
    echelle: string,
    mode: { genre: 'objectif' } | { genre: 'contrainte'; termesVar: string },
    constVar: string,
    rangs: ReadonlyMap<string, { listeVar: string; idxVar: string }>,
    porteeCourante: Map<string, string>,
  ): void => {
    switch (expr.genre) {
      case 'constante': {
        const valCode = outils.avecPortee(porteeCourante, () => outils.x(expr.valeur));
        lignes.push(`  ${constVar} += (${echelle}) * h_en_double(${valCode});`);
        return;
      }
      case 'decision': {
        const info = decInfos.get(expr.nom)!;
        const colVar = tmp('col');
        if (info.arite === 0) {
          lignes.push(`  int ${colVar} = __deb_${info.id};`);
        } else if (info.arite === 1) {
          const v1 = outils.avecPortee(porteeCourante, () => outils.x(expr.index1!));
          const r1 = expr.index1?.type === 'variable' ? rangs.get(expr.index1.nom) : undefined;
          lignes.push(`  int ${colVar} = __deb_${info.id} + ho_indice_liste(__l1_${info.id}, ${v1}, ${r1 ? r1.listeVar : 'NULL'}, ${r1 ? r1.idxVar : '-1'}, ${chaineC(info.nom)}, ${expr.ligne});`);
        } else {
          const v1 = outils.avecPortee(porteeCourante, () => outils.x(expr.index1!));
          const v2 = outils.avecPortee(porteeCourante, () => outils.x(expr.index2!));
          const r1 = expr.index1?.type === 'variable' ? rangs.get(expr.index1.nom) : undefined;
          const r2 = expr.index2?.type === 'variable' ? rangs.get(expr.index2.nom) : undefined;
          const i1 = tmp('i1');
          const i2 = tmp('i2');
          lignes.push(`  int ${i1} = ho_indice_liste(__l1_${info.id}, ${v1}, ${r1 ? r1.listeVar : 'NULL'}, ${r1 ? r1.idxVar : '-1'}, ${chaineC(info.nom)}, ${expr.ligne});`);
          lignes.push(`  int ${i2} = ho_indice_liste(__l2_${info.id}, ${v2}, ${r2 ? r2.listeVar : 'NULL'}, ${r2 ? r2.idxVar : '-1'}, ${chaineC(info.nom)}, ${expr.ligne});`);
          lignes.push(`  int ${colVar} = __deb_${info.id} + ${i1} * (int)__l2_${info.id}->nombre + ${i2};`);
        }
        if (mode.genre === 'objectif') {
          lignes.push(`  if (ho_ajouter_cout(__m, ${colVar}, ${echelle}) != 0) { ho_detruire(__m); h_erreur("impossible d'ajouter un cout d'objectif."); }`);
        } else {
          lignes.push(`  ho_termes_ajouter(&${mode.termesVar}, ${colVar}, ${echelle});`);
        }
        return;
      }
      case 'oppose':
        emettreExpr(expr.valeur, `-(${echelle})`, mode, constVar, rangs, porteeCourante);
        return;
      case 'somme':
        emettreExpr(expr.gauche, echelle, mode, constVar, rangs, porteeCourante);
        emettreExpr(expr.droite, expr.operateur === '+' ? echelle : `-(${echelle})`, mode, constVar, rangs, porteeCourante);
        return;
      case 'echelle': {
        const f = tmp('f');
        const valCode = outils.avecPortee(porteeCourante, () => outils.x(expr.facteur));
        lignes.push(`  { double ${f} = (${echelle}) * h_en_double(${valCode}); if (${f} != 0.0) {`);
        emettreExpr(expr.cible, f, mode, constVar, rangs, porteeCourante);
        lignes.push(`  } }`);
        return;
      }
      case 'division': {
        const div = tmp('div');
        const f = tmp('f');
        const valCode = outils.avecPortee(porteeCourante, () => outils.x(expr.diviseur));
        lignes.push(`  { double ${div} = h_en_double(${valCode}); if (${div} == 0.0) { ${mode.genre === 'contrainte' ? `ho_termes_liberer(&${mode.termesVar}); ` : ''}ho_detruire(__m); h_ligne = ${expr.ligne}; h_erreur("division par zero dans « optimiser : »."); } double ${f} = (${echelle}) / ${div}; if (${f} != 0.0) {`);
        emettreExpr(expr.cible, f, mode, constVar, rangs, porteeCourante);
        lignes.push(`  } }`);
        return;
      }
      case 'sommeBoucle': {
        const cVar = tmp('v');
        const sousPortee = new Map(porteeCourante);
        sousPortee.set(expr.variable, cVar);
        if (expr.liste) {
          const lCode = outils.avecPortee(porteeCourante, () => outils.x(expr.liste!));
          const lVar = tmp('sl');
          const iVar = tmp('si');
          const sousRangs = new Map(rangs);
          sousRangs.set(expr.variable, { listeVar: lVar, idxVar: iVar });
          lignes.push(`  { const HListe *${lVar} = ho_exiger_liste(${lCode}, "somme pour chaque", ${expr.ligne});`);
          lignes.push(`    for (int ${iVar} = 0; (size_t)${iVar} < ${lVar}->nombre; ${iVar}++) {`);
          lignes.push(`      HValeur ${cVar} = ${lVar}->elements[${iVar}];`);
          emettreExpr(expr.corps, echelle, mode, constVar, sousRangs, sousPortee);
          lignes.push(`    } }`);
        } else {
          const dCode = outils.avecPortee(porteeCourante, () => outils.x(expr.debut!));
          const fCode = outils.avecPortee(porteeCourante, () => outils.x(expr.fin!));
          const deb = tmp('deb');
          const fin = tmp('fin');
          const iVar = tmp('si');
          const sousRangs = new Map(rangs);
          sousRangs.delete(expr.variable);
          lignes.push(`  { int64_t ${deb} = (int64_t)h_en_double(${dCode}); int64_t ${fin} = (int64_t)h_en_double(${fCode});`);
          lignes.push(`    for (int64_t ${iVar} = ${deb}; ${iVar} <= ${fin}; ${iVar}++) {`);
          lignes.push(`      HValeur ${cVar} = h_entier(${iVar});`);
          emettreExpr(expr.corps, echelle, mode, constVar, sousRangs, sousPortee);
          lignes.push(`    } }`);
        }
        return;
      }
    }
  };

  const emettreContrainte = (
    c: ContrainteOptimRI,
    rangs: ReadonlyMap<string, { listeVar: string; idxVar: string }>,
    porteeCourante: Map<string, string>,
  ): void => {
    if (c.genre === 'boucle') {
      const cVar = tmp('bv');
      const sousPortee = new Map(porteeCourante);
      sousPortee.set(c.variable, cVar);
      if (c.liste) {
        const lCode = outils.avecPortee(porteeCourante, () => outils.x(c.liste!));
        const lVar = tmp('bl');
        const iVar = tmp('bi');
        const sousRangs = new Map(rangs);
        sousRangs.set(c.variable, { listeVar: lVar, idxVar: iVar });
        lignes.push(`  { const HListe *${lVar} = ho_exiger_liste(${lCode}, "pour chaque", ${c.ligne});`);
        lignes.push(`    for (int ${iVar} = 0; (size_t)${iVar} < ${lVar}->nombre; ${iVar}++) {`);
        lignes.push(`      HValeur ${cVar} = ${lVar}->elements[${iVar}];`);
        for (const s of c.corps) emettreContrainte(s, sousRangs, sousPortee);
        lignes.push(`    } }`);
      } else {
        const dCode = outils.avecPortee(porteeCourante, () => outils.x(c.debut!));
        const fCode = outils.avecPortee(porteeCourante, () => outils.x(c.fin!));
        const deb = tmp('bdeb');
        const fin = tmp('bfin');
        const iVar = tmp('bi');
        const sousRangs = new Map(rangs);
        sousRangs.delete(c.variable);
        lignes.push(`  { int64_t ${deb} = (int64_t)h_en_double(${dCode}); int64_t ${fin} = (int64_t)h_en_double(${fCode});`);
        lignes.push(`    for (int64_t ${iVar} = ${deb}; ${iVar} <= ${fin}; ${iVar}++) {`);
        lignes.push(`      HValeur ${cVar} = h_entier(${iVar});`);
        for (const s of c.corps) emettreContrainte(s, sousRangs, sousPortee);
        lignes.push(`    } }`);
      }
      return;
    }
    if (c.genre !== 'lineaire') return;
    const tVar = tmp('t');
    const kVar = tmp('k');
    lignes.push(`  { HOptimTermes ${tVar} = { NULL, NULL, 0, 0 }; double ${kVar} = 0.0;`);
    emettreExpr(c.gauche, '1.0', { genre: 'contrainte', termesVar: tVar }, kVar, rangs, porteeCourante);
    emettreExpr(c.droite, '-1.0', { genre: 'contrainte', termesVar: tVar }, kVar, rangs, porteeCourante);
    const lb = c.operateur === '<=' ? '-INFINITY' : `-${kVar}`;
    const ub = c.operateur === '>=' ? 'INFINITY' : `-${kVar}`;
    lignes.push(`    if (ho_ajouter_contrainte(__m, ${tVar}.n, ${tVar}.idx, ${tVar}.val, ${lb}, ${ub}) != 0) { ho_termes_liberer(&${tVar}); ho_detruire(__m); h_ligne = ${c.ligne}; h_erreur("impossible d'ajouter une contrainte dans « optimiser : »."); }`);
    lignes.push(`    ho_termes_liberer(&${tVar}); }`);
  };

  // Corps de la fonction C statique.
  const params = captures.length ? captures.map((_, i) => `HValeur __cap_${i}`).join(', ') : 'void';
  lignes.push(`static HValeur ${fnNom}(${params}) {`);
  lignes.push(`  h_ligne = ${valeur.ligne};`);
  lignes.push(`  HOModele *__m = ho_creer();`);
  lignes.push(`  if (!__m) h_erreur("impossible d'initialiser HiGHS.");`);

  // 1. Déclaration des variables.
  valeur.decisions.forEach((d, idx) => {
    const info = decInfos.get(d.nom)!;
    const minExpr = (p: Map<string, string>) => (d.min ? `h_en_double(${outils.avecPortee(p, () => outils.x(d.min!))})` : (d.sorte === 'booleen' ? '0.0' : '-INFINITY'));
    const maxExpr = (p: Map<string, string>) => (d.max ? `h_en_double(${outils.avecPortee(p, () => outils.x(d.max!))})` : (d.sorte === 'booleen' ? '1.0' : 'INFINITY'));

    if (info.arite === 0) {
      lignes.push(`  double __lb_${idx} = ${minExpr(portee)}; double __ub_${idx} = ${maxExpr(portee)};`);
      lignes.push(`  if (__lb_${idx} > __ub_${idx}) { ho_detruire(__m); h_ligne = ${d.ligne}; h_erreur("les bornes de la decision « ${d.nom} » sont inversees."); }`);
      lignes.push(`  int __deb_${idx} = ho_ajouter_variable(__m, __lb_${idx}, __ub_${idx}, 0.0, ${info.typeC});`);
      lignes.push(`  if (__deb_${idx} < 0) { ho_detruire(__m); h_ligne = ${d.ligne}; h_erreur("impossible d'ajouter la decision « ${d.nom} »."); }`);
    } else if (info.arite === 1) {
      const l1Code = outils.avecPortee(portee, () => outils.x(d.index1!.liste));
      const v1C = `__dv1_${idx}`;
      const sousP = new Map(portee);
      sousP.set(d.index1!.variable, v1C);
      lignes.push(`  const HListe *__l1_${idx} = ho_exiger_liste(${l1Code}, "choisir ${d.nom}", ${d.ligne});`);
      lignes.push(`  int __deb_${idx} = -1;`);
      lignes.push(`  for (size_t __i_${idx} = 0; __i_${idx} < __l1_${idx}->nombre; __i_${idx}++) {`);
      lignes.push(`    HValeur ${v1C} = __l1_${idx}->elements[__i_${idx}]; (void)${v1C};`);
      lignes.push(`    double __lb = ${minExpr(sousP)}; double __ub = ${maxExpr(sousP)};`);
      lignes.push(`    if (__lb > __ub) { ho_detruire(__m); h_ligne = ${d.ligne}; h_erreur("les bornes de la decision « ${d.nom} » sont inversees."); }`);
      lignes.push(`    int __c = ho_ajouter_variable(__m, __lb, __ub, 0.0, ${info.typeC});`);
      lignes.push(`    if (__c < 0) { ho_detruire(__m); h_ligne = ${d.ligne}; h_erreur("impossible d'ajouter la decision « ${d.nom} »."); }`);
      lignes.push(`    if (__i_${idx} == 0) __deb_${idx} = __c;`);
      lignes.push(`  }`);
    } else {
      const l1Code = outils.avecPortee(portee, () => outils.x(d.index1!.liste));
      const l2Code = outils.avecPortee(portee, () => outils.x(d.index2!.liste));
      const v1C = `__dv1_${idx}`;
      const v2C = `__dv2_${idx}`;
      const sousP = new Map(portee);
      sousP.set(d.index1!.variable, v1C);
      sousP.set(d.index2!.variable, v2C);
      lignes.push(`  const HListe *__l1_${idx} = ho_exiger_liste(${l1Code}, "choisir ${d.nom}", ${d.ligne});`);
      lignes.push(`  const HListe *__l2_${idx} = ho_exiger_liste(${l2Code}, "choisir ${d.nom}", ${d.ligne});`);
      lignes.push(`  int __deb_${idx} = -1;`);
      lignes.push(`  for (size_t __i_${idx} = 0; __i_${idx} < __l1_${idx}->nombre; __i_${idx}++) {`);
      lignes.push(`    HValeur ${v1C} = __l1_${idx}->elements[__i_${idx}]; (void)${v1C};`);
      lignes.push(`    for (size_t __j_${idx} = 0; __j_${idx} < __l2_${idx}->nombre; __j_${idx}++) {`);
      lignes.push(`      HValeur ${v2C} = __l2_${idx}->elements[__j_${idx}]; (void)${v2C};`);
      lignes.push(`      double __lb = ${minExpr(sousP)}; double __ub = ${maxExpr(sousP)};`);
      lignes.push(`      if (__lb > __ub) { ho_detruire(__m); h_ligne = ${d.ligne}; h_erreur("les bornes de la decision « ${d.nom} » sont inversees."); }`);
      lignes.push(`      int __c = ho_ajouter_variable(__m, __lb, __ub, 0.0, ${info.typeC});`);
      lignes.push(`      if (__c < 0) { ho_detruire(__m); h_ligne = ${d.ligne}; h_erreur("impossible d'ajouter la decision « ${d.nom} »."); }`);
      lignes.push(`      if (__i_${idx} == 0 && __j_${idx} == 0) __deb_${idx} = __c;`);
      lignes.push(`    }`);
      lignes.push(`  }`);
    }
  });

  // 2. Objectif.
  const rangsVides = new Map<string, { listeVar: string; idxVar: string }>();
  if (valeur.objectif) {
    const sensC = valeur.objectif.sens === 'maximiser' ? 'HO_SENS_MAXIMISER' : 'HO_SENS_MINIMISER';
    lignes.push(`  double __k_obj = 0.0;`);
    lignes.push(`  ho_objectif(__m, ${sensC}, 0.0);`);
    emettreExpr(valeur.objectif.expression, '1.0', { genre: 'objectif' }, '__k_obj', rangsVides, portee);
    lignes.push(`  ho_objectif(__m, ${sensC}, __k_obj);`);
  } else {
    lignes.push(`  ho_objectif(__m, HO_SENS_AUCUN, 0.0);`);
  }

  // 3. Contraintes.
  for (const c of valeur.contraintes) {
    emettreContrainte(c, rangsVides, portee);
  }

  // 4. Résolution.
  const delaiCode = valeur.delai ? `h_en_double(${outils.avecPortee(portee, () => outils.x(valeur.delai!))})` : '30.0';
  lignes.push(`  double __delai = ${delaiCode};`);
  lignes.push(`  if (isnan(__delai) || isinf(__delai) || __delai <= 0.0) { ho_detruire(__m); h_ligne = ${valeur.ligne}; h_erreur("le delai de « en au plus ... secondes » doit etre strictement superieur a 0."); }`);
  lignes.push(`  HOResultat __res = ho_resoudre(__m, __delai, 1);`);
  lignes.push(`  ho_detruire(__m);`);
  lignes.push(`  if (__res.statut == HO_STATUT_ERREUR) { char __err[512]; snprintf(__err, sizeof(__err), "%s", __res.erreur); ho_liberer_resultat(&__res); h_erreur("%s", __err); }`);

  // 5. Construction de plan.solution.
  valeur.decisions.forEach((d, idx) => {
    const info = decInfos.get(d.nom)!;
    if (info.arite === 0) {
      lignes.push(`  HValeur __sol_${idx} = __res.a_solution ? ho_val_decision(__res.valeurs[__deb_${idx}], ${info.typeC}) : H_RIEN_V;`);
    } else if (info.arite === 1) {
      lignes.push(`  HValeur __sol_${idx};`);
      lignes.push(`  if (!__res.a_solution || __l1_${idx}->nombre == 0) { __sol_${idx} = h_liste(0, NULL); } else {`);
      lignes.push(`    HValeur *__arr = (HValeur *)malloc(__l1_${idx}->nombre * sizeof(HValeur));`);
      lignes.push(`    for (size_t __i = 0; __i < __l1_${idx}->nombre; __i++) __arr[__i] = ho_val_decision(__res.valeurs[__deb_${idx} + (int)__i], ${info.typeC});`);
      lignes.push(`    __sol_${idx} = h_liste(__l1_${idx}->nombre, __arr); free(__arr);`);
      lignes.push(`  }`);
    } else {
      lignes.push(`  HValeur __sol_${idx};`);
      lignes.push(`  if (!__res.a_solution || __l1_${idx}->nombre == 0) { __sol_${idx} = h_liste(0, NULL); } else {`);
      lignes.push(`    HValeur *__mat = (HValeur *)malloc(__l1_${idx}->nombre * sizeof(HValeur));`);
      lignes.push(`    for (size_t __i = 0; __i < __l1_${idx}->nombre; __i++) {`);
      lignes.push(`      if (__l2_${idx}->nombre == 0) { __mat[__i] = h_liste(0, NULL); continue; }`);
      lignes.push(`      HValeur *__row = (HValeur *)malloc(__l2_${idx}->nombre * sizeof(HValeur));`);
      lignes.push(`      for (size_t __j = 0; __j < __l2_${idx}->nombre; __j++) __row[__j] = ho_val_decision(__res.valeurs[__deb_${idx} + (int)(__i * __l2_${idx}->nombre + __j)], ${info.typeC});`);
      lignes.push(`      __mat[__i] = h_liste(__l2_${idx}->nombre, __row); free(__row);`);
      lignes.push(`    }`);
      lignes.push(`    __sol_${idx} = h_liste(__l1_${idx}->nombre, __mat); free(__mat);`);
      lignes.push(`  }`);
    }
  });

  const champsSol = valeur.decisions
    .map((d, idx) => `{ ${chaineC(decInfos.get(d.nom)!.champ)}, __sol_${idx} }`)
    .join(', ');
  lignes.push(`  HValeur __sol = ${valeur.decisions.length ? `h_fiche(${valeur.decisions.length}, (HChamp[]){ ${champsSol} })` : 'h_dictionnaire_vide()'};`);
  lignes.push(`  const char *__lib = ho_libelle_statut(__res.statut);`);
  lignes.push(`  HValeur __obj = __res.a_objectif ? h_nombre(__res.objectif) : H_RIEN_V;`);
  lignes.push(`  double __ecart = __res.ecart;`);
  lignes.push(`  double __duree = __res.duree;`);
  lignes.push(`  ho_liberer_resultat(&__res);`);
  lignes.push(`  return h_fiche(5, (HChamp[]){ { "statut", h_texte(__lib) }, { "objectif", __obj }, { "ecart", h_nombre(__ecart) }, { "duree", h_nombre(__duree) }, { "solution", __sol } });`);
  lignes.push(`}`);

  outils.statique(lignes.join('\n'));
  const argsAppel = captures.map((nom) => outils.exprCapture(nom)).join(', ');
  return `${fnNom}(${argsAppel})`;
}

/** Traduit un bloc `optimiser :` combinatoire vers OR-Tools CP-SAT (`ho_cpsat_*`). */
function optimiserCpSatC(valeur: ValeurOptimRI, outils: OutilsOptimC): string {
  const id = outils.numero();
  const fnNom = `h_optim_cp_${id}`;
  const disponibles = new Set(outils.capturesDisponibles());
  const libres = new Set<string>();
  collecterVariablesLibres(valeur, new Set(), libres);
  const captures = [...libres].filter((nom) => disponibles.has(nom));

  const portee = new Map<string, string>();
  captures.forEach((nom, i) => portee.set(nom, `__cap_${i}`));

  let seq = 0;
  const tmp = (p: string) => `__cp_${p}_${++seq}`;

  const decInfos = new Map<string, { id: number; nom: string; champ: string; arite: 0 | 1 | 2; booleen: number }>();
  valeur.decisions.forEach((d, idx) => {
    decInfos.set(d.nom, {
      id: idx,
      nom: d.nom,
      champ: camel(d.nom),
      arite: d.index2 ? 2 : d.index1 ? 1 : 0,
      booleen: d.sorte === 'booleen' ? 1 : 0,
    });
  });

  const lignes: string[] = [];

  const emettreCol = (
    nom: string,
    index1: Valeur | undefined,
    index2: Valeur | undefined,
    ligne: number,
    rangs: ReadonlyMap<string, { listeVar: string; idxVar: string }>,
    porteeCourante: Map<string, string>,
  ): string => {
    const info = decInfos.get(nom)!;
    const colVar = tmp('col');
    if (info.arite === 0) {
      lignes.push(`  int ${colVar} = __deb_${info.id};`);
    } else if (info.arite === 1) {
      const v1 = outils.avecPortee(porteeCourante, () => outils.x(index1!));
      const r1 = index1?.type === 'variable' ? rangs.get(index1.nom) : undefined;
      lignes.push(`  int ${colVar} = __deb_${info.id} + ho_indice_liste(__l1_${info.id}, ${v1}, ${r1 ? r1.listeVar : 'NULL'}, ${r1 ? r1.idxVar : '-1'}, ${chaineC(info.nom)}, ${ligne});`);
    } else {
      const v1 = outils.avecPortee(porteeCourante, () => outils.x(index1!));
      const v2 = outils.avecPortee(porteeCourante, () => outils.x(index2!));
      const r1 = index1?.type === 'variable' ? rangs.get(index1.nom) : undefined;
      const r2 = index2?.type === 'variable' ? rangs.get(index2.nom) : undefined;
      const i1 = tmp('i1');
      const i2 = tmp('i2');
      lignes.push(`  int ${i1} = ho_indice_liste(__l1_${info.id}, ${v1}, ${r1 ? r1.listeVar : 'NULL'}, ${r1 ? r1.idxVar : '-1'}, ${chaineC(info.nom)}, ${ligne});`);
      lignes.push(`  int ${i2} = ho_indice_liste(__l2_${info.id}, ${v2}, ${r2 ? r2.listeVar : 'NULL'}, ${r2 ? r2.idxVar : '-1'}, ${chaineC(info.nom)}, ${ligne});`);
      lignes.push(`  int ${colVar} = __deb_${info.id} + ${i1} * (int)__l2_${info.id}->nombre + ${i2};`);
    }
    return colVar;
  };

  const emettreExpr = (
    expr: ExprLineaireRI,
    echelle: string,
    termesVar: string,
    constVar: string,
    rangs: ReadonlyMap<string, { listeVar: string; idxVar: string }>,
    porteeCourante: Map<string, string>,
  ): void => {
    switch (expr.genre) {
      case 'constante': {
        const valCode = outils.avecPortee(porteeCourante, () => outils.x(expr.valeur));
        lignes.push(`  ${constVar} += (${echelle}) * h_en_double(${valCode});`);
        return;
      }
      case 'decision': {
        const colVar = emettreCol(expr.nom, expr.index1, expr.index2, expr.ligne, rangs, porteeCourante);
        lignes.push(`  ho_termes_ajouter(&${termesVar}, ${colVar}, ${echelle});`);
        return;
      }
      case 'oppose':
        emettreExpr(expr.valeur, `-(${echelle})`, termesVar, constVar, rangs, porteeCourante);
        return;
      case 'somme':
        emettreExpr(expr.gauche, echelle, termesVar, constVar, rangs, porteeCourante);
        emettreExpr(expr.droite, expr.operateur === '+' ? echelle : `-(${echelle})`, termesVar, constVar, rangs, porteeCourante);
        return;
      case 'echelle': {
        const f = tmp('f');
        const valCode = outils.avecPortee(porteeCourante, () => outils.x(expr.facteur));
        lignes.push(`  { double ${f} = (${echelle}) * h_en_double(${valCode}); if (${f} != 0.0) {`);
        emettreExpr(expr.cible, f, termesVar, constVar, rangs, porteeCourante);
        lignes.push(`  } }`);
        return;
      }
      case 'division': {
        const div = tmp('div');
        const f = tmp('f');
        const valCode = outils.avecPortee(porteeCourante, () => outils.x(expr.diviseur));
        lignes.push(`  { double ${div} = h_en_double(${valCode}); if (${div} == 0.0) { ho_termes_liberer(&${termesVar}); ho_cpsat_detruire(__m); h_ligne = ${expr.ligne}; h_erreur("division par zero dans « optimiser : »."); } double ${f} = (${echelle}) / ${div}; if (${f} != 0.0) {`);
        emettreExpr(expr.cible, f, termesVar, constVar, rangs, porteeCourante);
        lignes.push(`  } }`);
        return;
      }
      case 'sommeBoucle': {
        const cVar = tmp('v');
        const sousPortee = new Map(porteeCourante);
        sousPortee.set(expr.variable, cVar);
        if (expr.liste) {
          const lCode = outils.avecPortee(porteeCourante, () => outils.x(expr.liste!));
          const lVar = tmp('sl');
          const iVar = tmp('si');
          const sousRangs = new Map(rangs);
          sousRangs.set(expr.variable, { listeVar: lVar, idxVar: iVar });
          lignes.push(`  { const HListe *${lVar} = ho_exiger_liste(${lCode}, "somme pour chaque", ${expr.ligne});`);
          lignes.push(`    for (int ${iVar} = 0; (size_t)${iVar} < ${lVar}->nombre; ${iVar}++) {`);
          lignes.push(`      HValeur ${cVar} = ${lVar}->elements[${iVar}];`);
          emettreExpr(expr.corps, echelle, termesVar, constVar, sousRangs, sousPortee);
          lignes.push(`    } }`);
        } else {
          const dCode = outils.avecPortee(porteeCourante, () => outils.x(expr.debut!));
          const fCode = outils.avecPortee(porteeCourante, () => outils.x(expr.fin!));
          const deb = tmp('deb');
          const fin = tmp('fin');
          const iVar = tmp('si');
          const sousRangs = new Map(rangs);
          sousRangs.delete(expr.variable);
          lignes.push(`  { int64_t ${deb} = (int64_t)h_en_double(${dCode}); int64_t ${fin} = (int64_t)h_en_double(${fCode});`);
          lignes.push(`    for (int64_t ${iVar} = ${deb}; ${iVar} <= ${fin}; ${iVar}++) {`);
          lignes.push(`      HValeur ${cVar} = h_entier(${iVar});`);
          emettreExpr(expr.corps, echelle, termesVar, constVar, sousRangs, sousPortee);
          lignes.push(`    } }`);
        }
        return;
      }
    }
  };

  const opCpC = (op: string) =>
    op === '<=' ? 'HO_CP_LE'
    : op === '>=' ? 'HO_CP_GE'
    : op === '=' ? 'HO_CP_EQ'
    : op === '!=' ? 'HO_CP_NE'
    : op === '<' ? 'HO_CP_LT'
    : 'HO_CP_GT';

  const emettreCondition = (
    cond: ConditionOptimRI,
    rangs: ReadonlyMap<string, { listeVar: string; idxVar: string }>,
    porteeCourante: Map<string, string>,
  ): string => {
    const litVar = tmp('lit');
    switch (cond.genre) {
      case 'constanteBool': {
        const vCode = outils.avecPortee(porteeCourante, () => outils.x(cond.valeur));
        lignes.push(`  int ${litVar} = ho_cpsat_lit_constante(__m, h_verite(${vCode}) ? 1 : 0);`);
        return litVar;
      }
      case 'decisionBool': {
        const col = emettreCol(cond.nom, cond.index1, cond.index2, cond.ligne, rangs, porteeCourante);
        lignes.push(`  int ${litVar} = ho_cpsat_lit_var_bool(__m, ${col});`);
        return litVar;
      }
      case 'non': {
        const sous = emettreCondition(cond.valeur, rangs, porteeCourante);
        lignes.push(`  int ${litVar} = ho_cpsat_lit_non(__m, ${sous});`);
        return litVar;
      }
      case 'et': {
        const g = emettreCondition(cond.gauche, rangs, porteeCourante);
        const d = emettreCondition(cond.droite, rangs, porteeCourante);
        lignes.push(`  int ${litVar} = ho_cpsat_lit_et(__m, 2, (int[]){ ${g}, ${d} });`);
        return litVar;
      }
      case 'ou': {
        const g = emettreCondition(cond.gauche, rangs, porteeCourante);
        const d = emettreCondition(cond.droite, rangs, porteeCourante);
        lignes.push(`  int ${litVar} = ho_cpsat_lit_ou(__m, 2, (int[]){ ${g}, ${d} });`);
        return litVar;
      }
      case 'comparaison': {
        const tVar = tmp('ct');
        const kVar = tmp('ck');
        lignes.push(`  int ${litVar} = -1;`);
        lignes.push(`  { HOptimTermes ${tVar} = { NULL, NULL, 0, 0 }; double ${kVar} = 0.0;`);
        emettreExpr(cond.gauche, '1.0', tVar, kVar, rangs, porteeCourante);
        emettreExpr(cond.droite, '-1.0', tVar, kVar, rangs, porteeCourante);
        lignes.push(`    ${litVar} = ho_cpsat_lit_comp_double(__m, &${tVar}, ${opCpC(cond.operateur)}, -${kVar});`);
        lignes.push(`    ho_termes_liberer(&${tVar}); }`);
        return litVar;
      }
    }
  };

  const emettreContrainte = (
    c: ContrainteOptimRI,
    rangs: ReadonlyMap<string, { listeVar: string; idxVar: string }>,
    porteeCourante: Map<string, string>,
  ): void => {
    if (c.genre === 'boucle') {
      const cVar = tmp('bv');
      const sousPortee = new Map(porteeCourante);
      sousPortee.set(c.variable, cVar);
      if (c.liste) {
        const lCode = outils.avecPortee(porteeCourante, () => outils.x(c.liste!));
        const lVar = tmp('bl');
        const iVar = tmp('bi');
        const sousRangs = new Map(rangs);
        sousRangs.set(c.variable, { listeVar: lVar, idxVar: iVar });
        lignes.push(`  { const HListe *${lVar} = ho_exiger_liste(${lCode}, "pour chaque", ${c.ligne});`);
        lignes.push(`    for (int ${iVar} = 0; (size_t)${iVar} < ${lVar}->nombre; ${iVar}++) {`);
        lignes.push(`      HValeur ${cVar} = ${lVar}->elements[${iVar}];`);
        for (const s of c.corps) emettreContrainte(s, sousRangs, sousPortee);
        lignes.push(`    } }`);
      } else {
        const dCode = outils.avecPortee(porteeCourante, () => outils.x(c.debut!));
        const fCode = outils.avecPortee(porteeCourante, () => outils.x(c.fin!));
        const deb = tmp('bdeb');
        const fin = tmp('bfin');
        const iVar = tmp('bi');
        const sousRangs = new Map(rangs);
        sousRangs.delete(c.variable);
        lignes.push(`  { int64_t ${deb} = (int64_t)h_en_double(${dCode}); int64_t ${fin} = (int64_t)h_en_double(${fCode});`);
        lignes.push(`    for (int64_t ${iVar} = ${deb}; ${iVar} <= ${fin}; ${iVar}++) {`);
        lignes.push(`      HValeur ${cVar} = h_entier(${iVar});`);
        for (const s of c.corps) emettreContrainte(s, sousRangs, sousPortee);
        lignes.push(`    } }`);
      }
      return;
    }
    if (c.genre === 'lineaire') {
      const tVar = tmp('t');
      const kVar = tmp('k');
      lignes.push(`  { HOptimTermes ${tVar} = { NULL, NULL, 0, 0 }; double ${kVar} = 0.0;`);
      emettreExpr(c.gauche, '1.0', tVar, kVar, rangs, porteeCourante);
      emettreExpr(c.droite, '-1.0', tVar, kVar, rangs, porteeCourante);
      lignes.push(`    if (ho_cpsat_ajouter_lin_double(__m, &${tVar}, ${chaineC(c.operateur)}, -${kVar}) != 0) { ho_termes_liberer(&${tVar}); ho_cpsat_detruire(__m); h_ligne = ${c.ligne}; h_erreur("impossible d'ajouter une contrainte dans « optimiser : »."); }`);
      lignes.push(`    ho_termes_liberer(&${tVar}); }`);
      return;
    }
    if (c.genre === 'tousDifferents') {
      const tdVar = tmp('td');
      lignes.push(`  { HOptimTd ${tdVar}; ho_td_init(&${tdVar});`);
      if (c.elements) {
        for (const el of c.elements) {
          const tVar = tmp('t');
          const kVar = tmp('k');
          lignes.push(`    { HOptimTermes ${tVar} = { NULL, NULL, 0, 0 }; double ${kVar} = 0.0;`);
          emettreExpr(el, '1.0', tVar, kVar, rangs, porteeCourante);
          lignes.push(`      ho_td_ajouter(&${tdVar}, &${tVar}, ${kVar}); ho_termes_liberer(&${tVar}); }`);
        }
      } else {
        const cVar = tmp('tv');
        const sousPortee = new Map(porteeCourante);
        sousPortee.set(c.variable!, cVar);
        const tVar = tmp('t');
        const kVar = tmp('k');
        if (c.liste) {
          const lCode = outils.avecPortee(porteeCourante, () => outils.x(c.liste!));
          const lVar = tmp('tl');
          const iVar = tmp('ti');
          const sousRangs = new Map(rangs);
          sousRangs.set(c.variable!, { listeVar: lVar, idxVar: iVar });
          lignes.push(`    const HListe *${lVar} = ho_exiger_liste(${lCode}, "tous differents", ${c.ligne});`);
          lignes.push(`    for (int ${iVar} = 0; (size_t)${iVar} < ${lVar}->nombre; ${iVar}++) {`);
          lignes.push(`      HValeur ${cVar} = ${lVar}->elements[${iVar}];`);
          lignes.push(`      HOptimTermes ${tVar} = { NULL, NULL, 0, 0 }; double ${kVar} = 0.0;`);
          emettreExpr(c.corps!, '1.0', tVar, kVar, sousRangs, sousPortee);
          lignes.push(`      ho_td_ajouter(&${tdVar}, &${tVar}, ${kVar}); ho_termes_liberer(&${tVar});`);
          lignes.push(`    }`);
        } else {
          const dCode = outils.avecPortee(porteeCourante, () => outils.x(c.debut!));
          const fCode = outils.avecPortee(porteeCourante, () => outils.x(c.fin!));
          const deb = tmp('tdeb');
          const fin = tmp('tfin');
          const iVar = tmp('ti');
          const sousRangs = new Map(rangs);
          sousRangs.delete(c.variable!);
          lignes.push(`    int64_t ${deb} = (int64_t)h_en_double(${dCode}); int64_t ${fin} = (int64_t)h_en_double(${fCode});`);
          lignes.push(`    for (int64_t ${iVar} = ${deb}; ${iVar} <= ${fin}; ${iVar}++) {`);
          lignes.push(`      HValeur ${cVar} = h_entier(${iVar});`);
          lignes.push(`      HOptimTermes ${tVar} = { NULL, NULL, 0, 0 }; double ${kVar} = 0.0;`);
          emettreExpr(c.corps!, '1.0', tVar, kVar, sousRangs, sousPortee);
          lignes.push(`      ho_td_ajouter(&${tdVar}, &${tVar}, ${kVar}); ho_termes_liberer(&${tVar});`);
          lignes.push(`    }`);
        }
      }
      lignes.push(`    if (ho_cpsat_ajouter_tous_differents(__m, ${tdVar}.nb_exprs, ${tdVar}.offsets, ${tdVar}.vars, ${tdVar}.coeffs, ${tdVar}.constantes) != 0) { ho_td_liberer(&${tdVar}); ho_cpsat_detruire(__m); h_ligne = ${c.ligne}; h_erreur("impossible d'ajouter « tous differents »."); }`);
      lignes.push(`    ho_td_liberer(&${tdVar}); }`);
      return;
    }
    if (c.genre === 'implication') {
      lignes.push(`  {`);
      const l1 = emettreCondition(c.condition, rangs, porteeCourante);
      const l2 = emettreCondition(c.consequence, rangs, porteeCourante);
      lignes.push(`    if (ho_cpsat_ajouter_implication(__m, ${l1}, ${l2}) != 0) { ho_cpsat_detruire(__m); h_ligne = ${c.ligne}; h_erreur("impossible d'ajouter une implication dans « optimiser : »."); }`);
      lignes.push(`  }`);
      return;
    }
    if (c.genre === 'cardinalite') {
      const sCode = outils.avecPortee(porteeCourante, () => outils.x(c.seuil));
      const n = c.elements.length;
      const kVar = tmp('ck');
      const arrVar = tmp('clits');
      lignes.push(`  { int64_t ${kVar} = (int64_t)llround(h_en_double(${sCode}));`);
      const litVars = c.elements.map((el) => emettreCondition(el, rangs, porteeCourante));
      const lb = c.mode === 'auPlus' ? '0' : kVar;
      const ub = c.mode === 'auMoins' ? String(n) : kVar;
      if (n > 0) {
        lignes.push(`    int ${arrVar}[${n}] = { ${litVars.join(', ')} };`);
        lignes.push(`    if (ho_cpsat_ajouter_cardinalite(__m, ${n}, ${arrVar}, ${lb}, ${ub}) != 0) { ho_cpsat_detruire(__m); h_ligne = ${c.ligne}; h_erreur("impossible d'ajouter une contrainte de cardinalite."); }`);
      } else {
        lignes.push(`    if (ho_cpsat_ajouter_cardinalite(__m, 0, NULL, ${lb}, ${ub}) != 0) { ho_cpsat_detruire(__m); h_ligne = ${c.ligne}; h_erreur("impossible d'ajouter une contrainte de cardinalite."); }`);
      }
      lignes.push(`  }`);
    }
  };

  const params = captures.length ? captures.map((_, i) => `HValeur __cap_${i}`).join(', ') : 'void';
  lignes.push(`static HValeur ${fnNom}(${params}) {`);
  lignes.push(`  h_ligne = ${valeur.ligne};`);
  lignes.push(`  HOCpSat *__m = ho_cpsat_creer();`);
  lignes.push(`  if (!__m) h_erreur("impossible d'initialiser OR-Tools CP-SAT.");`);

  valeur.decisions.forEach((d, idx) => {
    const info = decInfos.get(d.nom)!;
    const minExpr = (p: Map<string, string>) => (d.sorte === 'booleen' ? '0' : `(int64_t)llround(ceil(h_en_double(${outils.avecPortee(p, () => outils.x(d.min!))}) - 1e-9))`);
    const maxExpr = (p: Map<string, string>) => (d.sorte === 'booleen' ? '1' : `(int64_t)llround(floor(h_en_double(${outils.avecPortee(p, () => outils.x(d.max!))}) + 1e-9))`);

    if (info.arite === 0) {
      lignes.push(`  int64_t __lb_${idx} = ${minExpr(portee)}; int64_t __ub_${idx} = ${maxExpr(portee)};`);
      lignes.push(`  if (__lb_${idx} > __ub_${idx}) { ho_cpsat_detruire(__m); h_ligne = ${d.ligne}; h_erreur("les bornes de la decision « ${d.nom} » sont inversees."); }`);
      lignes.push(`  int __deb_${idx} = ho_cpsat_ajouter_var(__m, __lb_${idx}, __ub_${idx}, ${info.booleen});`);
      lignes.push(`  if (__deb_${idx} < 0) { ho_cpsat_detruire(__m); h_ligne = ${d.ligne}; h_erreur("impossible d'ajouter la decision « ${d.nom} »."); }`);
    } else if (info.arite === 1) {
      const l1Code = outils.avecPortee(portee, () => outils.x(d.index1!.liste));
      const v1C = `__dv1_${idx}`;
      const sousP = new Map(portee);
      sousP.set(d.index1!.variable, v1C);
      lignes.push(`  const HListe *__l1_${idx} = ho_exiger_liste(${l1Code}, "choisir ${d.nom}", ${d.ligne});`);
      lignes.push(`  int __deb_${idx} = -1;`);
      lignes.push(`  for (size_t __i_${idx} = 0; __i_${idx} < __l1_${idx}->nombre; __i_${idx}++) {`);
      lignes.push(`    HValeur ${v1C} = __l1_${idx}->elements[__i_${idx}]; (void)${v1C};`);
      lignes.push(`    int64_t __lb = ${minExpr(sousP)}; int64_t __ub = ${maxExpr(sousP)};`);
      lignes.push(`    if (__lb > __ub) { ho_cpsat_detruire(__m); h_ligne = ${d.ligne}; h_erreur("les bornes de la decision « ${d.nom} » sont inversees."); }`);
      lignes.push(`    int __c = ho_cpsat_ajouter_var(__m, __lb, __ub, ${info.booleen});`);
      lignes.push(`    if (__c < 0) { ho_cpsat_detruire(__m); h_ligne = ${d.ligne}; h_erreur("impossible d'ajouter la decision « ${d.nom} »."); }`);
      lignes.push(`    if (__i_${idx} == 0) __deb_${idx} = __c;`);
      lignes.push(`  }`);
    } else {
      const l1Code = outils.avecPortee(portee, () => outils.x(d.index1!.liste));
      const l2Code = outils.avecPortee(portee, () => outils.x(d.index2!.liste));
      const v1C = `__dv1_${idx}`;
      const v2C = `__dv2_${idx}`;
      const sousP = new Map(portee);
      sousP.set(d.index1!.variable, v1C);
      sousP.set(d.index2!.variable, v2C);
      lignes.push(`  const HListe *__l1_${idx} = ho_exiger_liste(${l1Code}, "choisir ${d.nom}", ${d.ligne});`);
      lignes.push(`  const HListe *__l2_${idx} = ho_exiger_liste(${l2Code}, "choisir ${d.nom}", ${d.ligne});`);
      lignes.push(`  int __deb_${idx} = -1;`);
      lignes.push(`  for (size_t __i_${idx} = 0; __i_${idx} < __l1_${idx}->nombre; __i_${idx}++) {`);
      lignes.push(`    HValeur ${v1C} = __l1_${idx}->elements[__i_${idx}]; (void)${v1C};`);
      lignes.push(`    for (size_t __j_${idx} = 0; __j_${idx} < __l2_${idx}->nombre; __j_${idx}++) {`);
      lignes.push(`      HValeur ${v2C} = __l2_${idx}->elements[__j_${idx}]; (void)${v2C};`);
      lignes.push(`      int64_t __lb = ${minExpr(sousP)}; int64_t __ub = ${maxExpr(sousP)};`);
      lignes.push(`      if (__lb > __ub) { ho_cpsat_detruire(__m); h_ligne = ${d.ligne}; h_erreur("les bornes de la decision « ${d.nom} » sont inversees."); }`);
      lignes.push(`      int __c = ho_cpsat_ajouter_var(__m, __lb, __ub, ${info.booleen});`);
      lignes.push(`      if (__c < 0) { ho_cpsat_detruire(__m); h_ligne = ${d.ligne}; h_erreur("impossible d'ajouter la decision « ${d.nom} »."); }`);
      lignes.push(`      if (__i_${idx} == 0 && __j_${idx} == 0) __deb_${idx} = __c;`);
      lignes.push(`    }`);
      lignes.push(`  }`);
    }
  });

  const rangsVides = new Map<string, { listeVar: string; idxVar: string }>();
  if (valeur.objectif) {
    const sensC = valeur.objectif.sens === 'maximiser' ? '-1' : '1';
    lignes.push(`  { HOptimTermes __to = { NULL, NULL, 0, 0 }; double __ko = 0.0;`);
    emettreExpr(valeur.objectif.expression, '1.0', '__to', '__ko', rangsVides, portee);
    lignes.push(`    if (ho_cpsat_obj_double(__m, ${sensC}, &__to, __ko) != 0) { ho_termes_liberer(&__to); ho_cpsat_detruire(__m); h_erreur("impossible de fixer l'objectif CP-SAT."); }`);
    lignes.push(`    ho_termes_liberer(&__to); }`);
  }

  for (const c of valeur.contraintes) {
    emettreContrainte(c, rangsVides, portee);
  }

  const delaiCode = valeur.delai ? `h_en_double(${outils.avecPortee(portee, () => outils.x(valeur.delai!))})` : '30.0';
  lignes.push(`  double __delai = ${delaiCode};`);
  lignes.push(`  if (isnan(__delai) || isinf(__delai) || __delai <= 0.0) { ho_cpsat_detruire(__m); h_ligne = ${valeur.ligne}; h_erreur("le delai de « en au plus ... secondes » doit etre strictement superieur a 0."); }`);
  lignes.push(`  HOCpResultat __res = ho_cpsat_resoudre(__m, __delai, 1);`);
  lignes.push(`  ho_cpsat_detruire(__m);`);
  lignes.push(`  if (__res.statut == HO_OR_ERREUR) { char __err[512]; snprintf(__err, sizeof(__err), "%s", __res.erreur); ho_cpsat_liberer_resultat(&__res); h_erreur("%s", __err); }`);

  valeur.decisions.forEach((d, idx) => {
    const info = decInfos.get(d.nom)!;
    if (info.arite === 0) {
      lignes.push(`  HValeur __sol_${idx} = __res.a_solution ? ho_val_cpsat(__res.valeurs[__deb_${idx}], ${info.booleen}) : H_RIEN_V;`);
    } else if (info.arite === 1) {
      lignes.push(`  HValeur __sol_${idx};`);
      lignes.push(`  if (!__res.a_solution || __l1_${idx}->nombre == 0) { __sol_${idx} = h_liste(0, NULL); } else {`);
      lignes.push(`    HValeur *__arr = (HValeur *)malloc(__l1_${idx}->nombre * sizeof(HValeur));`);
      lignes.push(`    for (size_t __i = 0; __i < __l1_${idx}->nombre; __i++) __arr[__i] = ho_val_cpsat(__res.valeurs[__deb_${idx} + (int)__i], ${info.booleen});`);
      lignes.push(`    __sol_${idx} = h_liste(__l1_${idx}->nombre, __arr); free(__arr);`);
      lignes.push(`  }`);
    } else {
      lignes.push(`  HValeur __sol_${idx};`);
      lignes.push(`  if (!__res.a_solution || __l1_${idx}->nombre == 0) { __sol_${idx} = h_liste(0, NULL); } else {`);
      lignes.push(`    HValeur *__mat = (HValeur *)malloc(__l1_${idx}->nombre * sizeof(HValeur));`);
      lignes.push(`    for (size_t __i = 0; __i < __l1_${idx}->nombre; __i++) {`);
      lignes.push(`      if (__l2_${idx}->nombre == 0) { __mat[__i] = h_liste(0, NULL); continue; }`);
      lignes.push(`      HValeur *__row = (HValeur *)malloc(__l2_${idx}->nombre * sizeof(HValeur));`);
      lignes.push(`      for (size_t __j = 0; __j < __l2_${idx}->nombre; __j++) __row[__j] = ho_val_cpsat(__res.valeurs[__deb_${idx} + (int)(__i * __l2_${idx}->nombre + __j)], ${info.booleen});`);
      lignes.push(`      __mat[__i] = h_liste(__l2_${idx}->nombre, __row); free(__row);`);
      lignes.push(`    }`);
      lignes.push(`    __sol_${idx} = h_liste(__l1_${idx}->nombre, __mat); free(__mat);`);
      lignes.push(`  }`);
    }
  });

  const champsSol = valeur.decisions
    .map((d, idx) => `{ ${chaineC(decInfos.get(d.nom)!.champ)}, __sol_${idx} }`)
    .join(', ');
  lignes.push(`  HValeur __sol = ${valeur.decisions.length ? `h_fiche(${valeur.decisions.length}, (HChamp[]){ ${champsSol} })` : 'h_dictionnaire_vide()'};`);
  lignes.push(`  const char *__lib = ho_or_libelle_statut(__res.statut);`);
  lignes.push(`  HValeur __obj = __res.a_objectif ? h_nombre(__res.objectif) : H_RIEN_V;`);
  lignes.push(`  double __ecart = __res.ecart;`);
  lignes.push(`  double __duree = __res.duree;`);
  lignes.push(`  ho_cpsat_liberer_resultat(&__res);`);
  lignes.push(`  return h_fiche(5, (HChamp[]){ { "statut", h_texte(__lib) }, { "objectif", __obj }, { "ecart", h_nombre(__ecart) }, { "duree", h_nombre(__duree) }, { "solution", __sol } });`);
  lignes.push(`}`);

  outils.statique(lignes.join('\n'));
  const argsAppel = captures.map((nom) => outils.exprCapture(nom)).join(', ');
  return `${fnNom}(${argsAppel})`;
}
