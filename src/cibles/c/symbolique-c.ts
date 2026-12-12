/**
 * Calcul symbolique exact (Zone 7, étape Y1) pour la cible C natif (--cible programme --natif) :
 * génère le code C11 appelant notre enveloppe mince `humalis-symbolique.h` (liée à `libsymengine.a` boostmp).
 */
import type { NoeudSymboliqueRI, ValeurSymboliqueRI } from '../../ri/symbolique.js';
import type { Valeur } from '../../ri/types.js';
import { ERREUR_EVALUATION_BRUTE, ERREUR_EVALUATION_REELLE } from '../commun/symbolique-meta.js';
import { chaineC } from './noms.js';

export const C_SYMBOLIQUE_AIDES = `
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "humalis-symbolique.h"

typedef struct {
  HObjetExterne base;
  HSFormule *f;
} HFormuleObj;

static H_PEUT_SERVIR void h_sym_liberer_obj(HObjet *o) {
  HFormuleObj *fo = (HFormuleObj *)o;
  if (fo->f) {
    hs_liberer(fo->f);
    fo->f = NULL;
  }
}

static H_PEUT_SERVIR HValeur h_sym_en_texte_obj(HObjet *o) {
  HFormuleObj *fo = (HFormuleObj *)o;
  char *s = hs_en_texte(fo->f);
  if (!s) h_erreur("%s", hs_derniere_erreur());
  HValeur t = h_texte_n(s, strlen(s));
  hs_liberer_texte(s);
  return t;
}

static H_PEUT_SERVIR HValeur h_sym_emballer(HSFormule *f, int ligne) {
  h_ligne = ligne;
  if (!f) h_erreur("%s", hs_derniere_erreur());
  HFormuleObj *fo = (HFormuleObj *)calloc(1, sizeof(HFormuleObj));
  if (!fo) {
    hs_liberer(f);
    h_erreur("memoire insuffisante pour une formule.");
  }
  fo->base.tete = (HObjet){1, H_EXTERNE};
  fo->base.sorte = H_EXTERNE_FORMULE;
  fo->base.liberer = h_sym_liberer_obj;
  fo->base.en_texte = h_sym_en_texte_obj;
  fo->base.ecrire = NULL;
  fo->f = f;
  HValeur v = { .genre = H_EXTERNE, .v.o = &fo->base.tete };
  return h_temporaire(v);
}

static H_PEUT_SERVIR HSFormule *h_sym_emprunter(HValeur v, int ligne, int *a_liberer) {
  h_ligne = ligne;
  *a_liberer = 0;
  if (v.genre == H_EXTERNE && v.v.o && ((HObjetExterne *)v.v.o)->sorte == H_EXTERNE_FORMULE) {
    return ((HFormuleObj *)v.v.o)->f;
  }
  if (v.genre == H_ENTIER) {
    char buf[32];
    snprintf(buf, sizeof(buf), "%lld", (long long)v.v.e);
    HSFormule *f = hs_entier_texte(buf);
    if (!f) h_erreur("%s", hs_derniere_erreur());
    *a_liberer = 1;
    return f;
  }
  if (v.genre == H_NOMBRE) {
    HSFormule *f = hs_nombre_double(v.v.n);
    if (!f) h_erreur("%s", hs_derniere_erreur());
    *a_liberer = 1;
    return f;
  }
  if (v.genre == H_DECIMAL) {
    HValeur canon = h_decimal_canonique(v, NULL, NULL);
    HTexte *t = (HTexte *)canon.v.o;
    HSFormule *f = hs_decimal_texte(t->car);
    if (!f) h_erreur("%s", hs_derniere_erreur());
    *a_liberer = 1;
    return f;
  }
  h_erreur("une formule attend un symbole, une formule ou un nombre.");
  return NULL;
}

static H_PEUT_SERVIR HValeur h_sym_symbole(const char *nom, int ligne) {
  return h_sym_emballer(hs_symbole(nom), ligne);
}

static H_PEUT_SERVIR HValeur h_sym_constante(int genre, int ligne) {
  return h_sym_emballer(hs_constante(genre), ligne);
}

static H_PEUT_SERVIR HValeur h_sym_decimal(const char *ecriture, int ligne) {
  return h_sym_emballer(hs_decimal_texte(ecriture), ligne);
}

static H_PEUT_SERVIR HValeur h_sym_depuis_valeur(HValeur v, int ligne) {
  if (v.genre == H_EXTERNE && v.v.o && ((HObjetExterne *)v.v.o)->sorte == H_EXTERNE_FORMULE) {
    return v;
  }
  int lib = 0;
  HSFormule *f = h_sym_emprunter(v, ligne, &lib);
  return h_sym_emballer(f, ligne);
}

static H_PEUT_SERVIR HValeur h_sym_oppose(HValeur v, int ligne) {
  int lib = 0;
  HSFormule *a = h_sym_emprunter(v, ligne, &lib);
  HSFormule *r = hs_oppose(a);
  if (lib) hs_liberer(a);
  return h_sym_emballer(r, ligne);
}

static H_PEUT_SERVIR HValeur h_sym_binaire(char op, HValeur vg, HValeur vd, int ligne) {
  int libg = 0, libd = 0;
  HSFormule *a = h_sym_emprunter(vg, ligne, &libg);
  HSFormule *b = h_sym_emprunter(vd, ligne, &libd);
  HSFormule *r = NULL;
  if (op == '+') r = hs_ajouter(a, b);
  else if (op == '-') r = hs_soustraire(a, b);
  else if (op == '*') r = hs_multiplier(a, b);
  else if (op == '/') r = hs_diviser(a, b);
  else if (op == '^') r = hs_puissance(a, b);
  if (libg) hs_liberer(a);
  if (libd) hs_liberer(b);
  return h_sym_emballer(r, ligne);
}

static H_PEUT_SERVIR HValeur h_sym_unaire(int fn, HValeur v, int ligne) {
  int lib = 0;
  HSFormule *a = h_sym_emprunter(v, ligne, &lib);
  HSFormule *r = hs_fonction_unaire(fn, a);
  if (lib) hs_liberer(a);
  return h_sym_emballer(r, ligne);
}

static H_PEUT_SERVIR HValeur h_sym_lire_formule(HValeur v, int ligne) {
  h_ligne = ligne;
  if (v.genre != H_TEXTE || !v.v.o) h_erreur("« lire formule » attend un texte.");
  HTexte *t = (HTexte *)v.v.o;
  if (memchr(t->car, 0, t->octets)) h_erreur("la formule contient un caractère nul (U+0000) : elle est refusée, seul son début serait lu.");
  return h_sym_emballer(hs_lire_formule(t->car), ligne);
}

static H_PEUT_SERVIR HValeur h_sym_en_latex(HValeur v, int ligne) {
  int lib = 0;
  HSFormule *a = h_sym_emprunter(v, ligne, &lib);
  char *s = hs_en_latex(a);
  if (lib) hs_liberer(a);
  if (!s) {
    h_ligne = ligne;
    h_erreur("%s", hs_derniere_erreur());
  }
  HValeur t = h_texte_n(s, strlen(s));
  hs_liberer_texte(s);
  return t;
}

static H_PEUT_SERVIR HValeur h_sym_derivee(HValeur vf, HValeur vvar, HValeur vordre, int ligne) {
  h_ligne = ligne;
  int ordre = 1;
  if (vordre.genre == H_ENTIER) {
    if (vordre.v.e < 1 || vordre.v.e > 20) h_erreur("l'ordre d'une derivee doit etre un entier entre 1 et 20.");
    ordre = (int)vordre.v.e;
  } else if (vordre.genre == H_NOMBRE) {
    double d = vordre.v.n;
    if (!isfinite(d) || floor(d) != d || d < 1.0 || d > 20.0) h_erreur("l'ordre d'une derivee doit etre un entier entre 1 et 20.");
    ordre = (int)d;
  } else {
    h_erreur("l'ordre d'une derivee doit etre un entier entre 1 et 20.");
  }
  int libf = 0, libv = 0;
  HSFormule *f = h_sym_emprunter(vf, ligne, &libf);
  HSFormule *var = h_sym_emprunter(vvar, ligne, &libv);
  HSFormule *r = hs_derivee(f, var, ordre);
  if (libf) hs_liberer(f);
  if (libv) hs_liberer(var);
  return h_sym_emballer(r, ligne);
}

static H_PEUT_SERVIR HValeur h_sym_gradient(HValeur vf, HValeur vvars, int ligne) {
  h_ligne = ligne;
  if (vvars.genre != H_LISTE || !vvars.v.o) h_erreur("« gradient de ... par rapport a » attend une liste de symboles.");
  HListe *l = (HListe *)vvars.v.o;
  int libf = 0;
  HSFormule *f = h_sym_emprunter(vf, ligne, &libf);
  HValeur *elems = l->nombre > 0 ? (HValeur *)calloc(l->nombre, sizeof(HValeur)) : NULL;
  if (l->nombre > 0 && !elems) {
    if (libf) hs_liberer(f);
    h_erreur("memoire insuffisante pour le gradient.");
  }
  for (size_t i = 0; i < l->nombre; i++) {
    int libv = 0;
    HSFormule *var = h_sym_emprunter(l->elements[i], ligne, &libv);
    HSFormule *d = hs_derivee(f, var, 1);
    if (libv) hs_liberer(var);
    if (!d) {
      free(elems);
      if (libf) hs_liberer(f);
      h_erreur("%s", hs_derniere_erreur());
    }
    elems[i] = h_sym_emballer(d, ligne);
  }
  if (libf) hs_liberer(f);
  HValeur res = h_liste(l->nombre, elems);
  free(elems);
  return res;
}

static H_PEUT_SERVIR HValeur h_sym_developper(HValeur vf, int ligne) {
  int lib = 0;
  HSFormule *f = h_sym_emprunter(vf, ligne, &lib);
  HSFormule *r = hs_developper(f);
  if (lib) hs_liberer(f);
  return h_sym_emballer(r, ligne);
}

static H_PEUT_SERVIR HValeur h_sym_simplifier(HValeur vf, int ligne) {
  int lib = 0;
  HSFormule *f = h_sym_emprunter(vf, ligne, &lib);
  HSFormule *r = hs_simplifier(f);
  if (lib) hs_liberer(f);
  return h_sym_emballer(r, ligne);
}

static H_PEUT_SERVIR HValeur h_sym_factoriser(HValeur vf, int ligne) {
  int lib = 0;
  HSFormule *f = h_sym_emprunter(vf, ligne, &lib);
  HSFormule *r = hs_factoriser(f);
  if (lib) hs_liberer(f);
  return h_sym_emballer(r, ligne);
}

static H_PEUT_SERVIR HValeur h_sym_substituer(HValeur vf, int nb, const HValeur *cibles, const HValeur *valeurs, int ligne) {
  int libf = 0;
  HSFormule *f = h_sym_emprunter(vf, ligne, &libf);
  const HSFormule **anc = nb > 0 ? (const HSFormule **)calloc((size_t)nb, sizeof(HSFormule *)) : NULL;
  const HSFormule **nouv = nb > 0 ? (const HSFormule **)calloc((size_t)nb, sizeof(HSFormule *)) : NULL;
  int *lib_a = nb > 0 ? (int *)calloc((size_t)nb, sizeof(int)) : NULL;
  int *lib_n = nb > 0 ? (int *)calloc((size_t)nb, sizeof(int)) : NULL;
  if (nb > 0 && (!anc || !nouv || !lib_a || !lib_n)) {
    free(anc); free(nouv); free(lib_a); free(lib_n);
    if (libf) hs_liberer(f);
    h_erreur("memoire insuffisante pour substituer.");
  }
  for (int i = 0; i < nb; i++) {
    anc[i] = h_sym_emprunter(cibles[i], ligne, &lib_a[i]);
    nouv[i] = h_sym_emprunter(valeurs[i], ligne, &lib_n[i]);
  }
  HSFormule *r = hs_substituer(f, nb, anc, nouv);
  for (int i = 0; i < nb; i++) {
    if (lib_a[i]) hs_liberer((HSFormule *)anc[i]);
    if (lib_n[i]) hs_liberer((HSFormule *)nouv[i]);
  }
  free(anc); free(nouv); free(lib_a); free(lib_n);
  if (libf) hs_liberer(f);
  return h_sym_emballer(r, ligne);
}

static H_PEUT_SERVIR HValeur h_sym_evaluer(HValeur vf, int nb, const HValeur *cibles, const HValeur *valeurs, int ligne) {
  int libf = 0;
  HSFormule *f = h_sym_emprunter(vf, ligne, &libf);
  const HSFormule **anc = nb > 0 ? (const HSFormule **)calloc((size_t)nb, sizeof(HSFormule *)) : NULL;
  const HSFormule **nouv = nb > 0 ? (const HSFormule **)calloc((size_t)nb, sizeof(HSFormule *)) : NULL;
  int *lib_a = nb > 0 ? (int *)calloc((size_t)nb, sizeof(int)) : NULL;
  int *lib_n = nb > 0 ? (int *)calloc((size_t)nb, sizeof(int)) : NULL;
  if (nb > 0 && (!anc || !nouv || !lib_a || !lib_n)) {
    free(anc); free(nouv); free(lib_a); free(lib_n);
    if (libf) hs_liberer(f);
    h_erreur("memoire insuffisante pour evaluer.");
  }
  for (int i = 0; i < nb; i++) {
    anc[i] = h_sym_emprunter(cibles[i], ligne, &lib_a[i]);
    nouv[i] = h_sym_emprunter(valeurs[i], ligne, &lib_n[i]);
  }
  double out = 0.0;
  int ok = hs_evaluer(f, nb, anc, nouv, &out);
  for (int i = 0; i < nb; i++) {
    if (lib_a[i]) hs_liberer((HSFormule *)anc[i]);
    if (lib_n[i]) hs_liberer((HSFormule *)nouv[i]);
  }
  free(anc); free(nouv); free(lib_a); free(lib_n);
  if (libf) hs_liberer(f);
  if (!ok) {
    h_ligne = ligne;
    const char *message = hs_derniere_erreur();
    h_erreur("%s", strcmp(message, ${chaineC(ERREUR_EVALUATION_BRUTE)}) == 0 ? ${chaineC(ERREUR_EVALUATION_REELLE)} : message);
  }
  return h_nombre(out);
}

static H_PEUT_SERVIR HValeur h_sym_appeler_fonction(const HValeur *captures, int nombre, const HValeur *valeurs) {
  int ligne = (int)captures[0].v.e;
  int nb = (int)captures[1].v.e;
  h_ligne = ligne;
  if (nombre != nb) {
    h_erreur("la fonction numerique attend %d argument(s), recu %d.", nb, nombre);
  }
  return h_sym_evaluer(captures[2], nb, &captures[3], valeurs, ligne);
}

static H_PEUT_SERVIR HValeur h_sym_en_fonction(int nb, const HValeur *vars, HValeur vf, int ligne) {
  h_ligne = ligne;
  if (nb <= 0 || !vars) h_erreur("« en fonction de » attend au moins un symbole.");
  HValeur form_v = h_sym_depuis_valeur(vf, ligne);
  int libf = 0;
  HSFormule *f = h_sym_emprunter(form_v, ligne, &libf);
  const HSFormule **v_arr = (const HSFormule **)calloc((size_t)nb, sizeof(HSFormule *));
  int *lib_v = (int *)calloc((size_t)nb, sizeof(int));
  HValeur *captures = (HValeur *)calloc((size_t)(nb + 3), sizeof(HValeur));
  if (!v_arr || !lib_v || !captures) {
    free(v_arr); free(lib_v); free(captures);
    if (libf) hs_liberer(f);
    h_erreur("memoire insuffisante pour « en fonction de ».");
  }
  captures[0] = h_entier(ligne);
  captures[1] = h_entier(nb);
  captures[2] = form_v;
  for (int i = 0; i < nb; i++) {
    captures[3 + i] = h_sym_depuis_valeur(vars[i], ligne);
    v_arr[i] = h_sym_emprunter(captures[3 + i], ligne, &lib_v[i]);
  }
  int ok = hs_verifier_parametres(f, nb, v_arr);
  for (int i = 0; i < nb; i++) {
    if (lib_v[i]) hs_liberer((HSFormule *)v_arr[i]);
  }
  free(v_arr); free(lib_v);
  if (libf) hs_liberer(f);
  if (!ok) {
    free(captures);
    h_ligne = ligne;
    h_erreur("%s", hs_derniere_erreur());
  }
  HValeur fn = h_fonction(h_sym_appeler_fonction, "fonction symbolique", (size_t)(nb + 3), captures);
  free(captures);
  return fn;
}

static H_PEUT_SERVIR HValeur h_sym_valeur_numerique(HValeur vf, int ligne) {
  int lib = 0;
  HSFormule *f = h_sym_emprunter(vf, ligne, &lib);
  double out = 0.0;
  int ok = hs_valeur_numerique(f, &out);
  if (lib) hs_liberer(f);
  if (!ok) {
    h_ligne = ligne;
    const char *message = hs_derniere_erreur();
    h_erreur("%s", strcmp(message, ${chaineC(ERREUR_EVALUATION_BRUTE)}) == 0 ? ${chaineC(ERREUR_EVALUATION_REELLE)} : message);
  }
  return h_nombre(out);
}

static H_PEUT_SERVIR HValeur h_sym_equivalente(HValeur vg, HValeur vd, int ligne) {
  int libg = 0, libd = 0;
  HSFormule *a = h_sym_emprunter(vg, ligne, &libg);
  HSFormule *b = h_sym_emprunter(vd, ligne, &libd);
  int r = hs_est_equivalente(a, b);
  if (libg) hs_liberer(a);
  if (libd) hs_liberer(b);
  if (r < 0) {
    h_ligne = ligne;
    h_erreur("%s", hs_derniere_erreur());
  }
  return h_booleen(r == 1);
}

static H_PEUT_SERVIR HValeur h_sym_resoudre_equation(HValeur vg, HValeur vd, HValeur vvar, int complexes, int ligne) {
  h_ligne = ligne;
  int libg = 0, libd = 0, libv = 0;
  HSFormule *g = h_sym_emprunter(vg, ligne, &libg);
  HSFormule *d = h_sym_emprunter(vd, ligne, &libd);
  HSFormule *var = h_sym_emprunter(vvar, ligne, &libv);
  HSFormule **racines = NULL;
  int nb = 0;
  int ok = hs_resoudre_equation(g, d, var, complexes, &racines, &nb);
  if (libg) hs_liberer(g);
  if (libd) hs_liberer(d);
  if (libv) hs_liberer(var);
  if (!ok) {
    h_ligne = ligne;
    h_erreur("%s", hs_derniere_erreur());
  }
  if (nb <= 0 || !racines) {
    free(racines);
    return h_liste(0, NULL);
  }
  HValeur *elems = (HValeur *)calloc((size_t)nb, sizeof(HValeur));
  if (!elems) {
    hs_liberer_liste(racines, nb);
    h_erreur("memoire insuffisante pour la liste des solutions.");
  }
  for (int i = 0; i < nb; i++) {
    elems[i] = h_sym_emballer(racines[i], ligne);
  }
  free(racines);
  HValeur res = h_liste((size_t)nb, elems);
  free(elems);
  return res;
}

static H_PEUT_SERVIR HValeur h_sym_resoudre_equations(int nb_eq, const HValeur *vg, const HValeur *vd, HValeur vvars, int ligne) {
  h_ligne = ligne;
  if (vvars.genre != H_LISTE || !vvars.v.o) h_erreur("« resoudre equations ... pour » attend une liste de symboles.");
  HListe *lvars = (HListe *)vvars.v.o;
  int nb_vars = (int)lvars->nombre;
  const HSFormule **g_arr = nb_eq > 0 ? (const HSFormule **)calloc((size_t)nb_eq, sizeof(HSFormule *)) : NULL;
  const HSFormule **d_arr = nb_eq > 0 ? (const HSFormule **)calloc((size_t)nb_eq, sizeof(HSFormule *)) : NULL;
  int *lib_g = nb_eq > 0 ? (int *)calloc((size_t)nb_eq, sizeof(int)) : NULL;
  int *lib_d = nb_eq > 0 ? (int *)calloc((size_t)nb_eq, sizeof(int)) : NULL;
  const HSFormule **v_arr = nb_vars > 0 ? (const HSFormule **)calloc((size_t)nb_vars, sizeof(HSFormule *)) : NULL;
  int *lib_v = nb_vars > 0 ? (int *)calloc((size_t)nb_vars, sizeof(int)) : NULL;
  if ((nb_eq > 0 && (!g_arr || !d_arr || !lib_g || !lib_d)) || (nb_vars > 0 && (!v_arr || !lib_v))) {
    free(g_arr); free(d_arr); free(lib_g); free(lib_d); free(v_arr); free(lib_v);
    h_erreur("memoire insuffisante pour resoudre le systeme.");
  }
  for (int i = 0; i < nb_eq; i++) {
    g_arr[i] = h_sym_emprunter(vg[i], ligne, &lib_g[i]);
    d_arr[i] = h_sym_emprunter(vd[i], ligne, &lib_d[i]);
  }
  for (int i = 0; i < nb_vars; i++) {
    v_arr[i] = h_sym_emprunter(lvars->elements[i], ligne, &lib_v[i]);
  }
  HSFormule **vals = NULL;
  int statut = 0;
  int ok = hs_resoudre_systeme(nb_eq, g_arr, d_arr, nb_vars, v_arr, &vals, &statut);
  for (int i = 0; i < nb_eq; i++) {
    if (lib_g[i]) hs_liberer((HSFormule *)g_arr[i]);
    if (lib_d[i]) hs_liberer((HSFormule *)d_arr[i]);
  }
  free(g_arr); free(d_arr); free(lib_g); free(lib_d);
  if (!ok) {
    for (int i = 0; i < nb_vars; i++) if (lib_v[i]) hs_liberer((HSFormule *)v_arr[i]);
    free(v_arr); free(lib_v);
    h_ligne = ligne;
    h_erreur("%s", hs_derniere_erreur());
  }
  if (statut == 0 || !vals) {
    for (int i = 0; i < nb_vars; i++) if (lib_v[i]) hs_liberer((HSFormule *)v_arr[i]);
    free(v_arr); free(lib_v);
    free(vals);
    return H_RIEN_V;
  }
  HValeur dico = h_dictionnaire_vide();
  for (int i = 0; i < nb_vars; i++) {
    char *nom = hs_en_texte(v_arr[i]);
    if (!nom) {
      for (int k = i; k < nb_vars; k++) hs_liberer(vals[k]);
      free(vals);
      for (int k = 0; k < nb_vars; k++) if (lib_v[k]) hs_liberer((HSFormule *)v_arr[k]);
      free(v_arr); free(lib_v);
      h_erreur("%s", hs_derniere_erreur());
    }
    HValeur cle = h_texte_n(nom, strlen(nom));
    hs_liberer_texte(nom);
    HValeur fval = h_sym_emballer(vals[i], ligne);
    h_changer_cle(&dico, cle, fval);
  }
  free(vals);
  for (int i = 0; i < nb_vars; i++) if (lib_v[i]) hs_liberer((HSFormule *)v_arr[i]);
  free(v_arr); free(lib_v);
  return dico;
}

static H_PEUT_SERVIR HValeur h_sym_primitive(HValeur vf, HValeur vvar, int ligne) {
  int libf = 0, libv = 0;
  HSFormule *f = h_sym_emprunter(vf, ligne, &libf);
  HSFormule *var = h_sym_emprunter(vvar, ligne, &libv);
  HSFormule *r = hs_primitive(f, var);
  if (libf) hs_liberer(f);
  if (libv) hs_liberer(var);
  return h_sym_emballer(r, ligne);
}

static H_PEUT_SERVIR HValeur h_sym_integrale(HValeur vf, HValeur vvar, HValeur vdeb, HValeur vfin, int ligne) {
  int libf = 0, libv = 0, libd = 0, libfi = 0;
  HSFormule *f = h_sym_emprunter(vf, ligne, &libf);
  HSFormule *var = h_sym_emprunter(vvar, ligne, &libv);
  HSFormule *deb = h_sym_emprunter(vdeb, ligne, &libd);
  HSFormule *fin = h_sym_emprunter(vfin, ligne, &libfi);
  HSFormule *r = hs_integrale(f, var, deb, fin);
  if (libf) hs_liberer(f);
  if (libv) hs_liberer(var);
  if (libd) hs_liberer(deb);
  if (libfi) hs_liberer(fin);
  return h_sym_emballer(r, ligne);
}

static H_PEUT_SERVIR HValeur h_sym_serie(HValeur vf, HValeur vvar, HValeur vcentre, HValeur vordre, int ligne) {
  h_ligne = ligne;
  int ordre = 0;
  if (vordre.genre == H_ENTIER) {
    if (vordre.v.e < 0 || vordre.v.e > 30) h_erreur("l'ordre d'une serie de Taylor doit etre un entier entre 0 et 30.");
    ordre = (int)vordre.v.e;
  } else if (vordre.genre == H_NOMBRE) {
    double d = vordre.v.n;
    if (!isfinite(d) || floor(d) != d || d < 0.0 || d > 30.0) h_erreur("l'ordre d'une serie de Taylor doit etre un entier entre 0 et 30.");
    ordre = (int)d;
  } else {
    h_erreur("l'ordre d'une serie de Taylor doit etre un entier entre 0 et 30.");
  }
  int libf = 0, libv = 0, libc = 0;
  HSFormule *f = h_sym_emprunter(vf, ligne, &libf);
  HSFormule *var = h_sym_emprunter(vvar, ligne, &libv);
  HSFormule *centre = h_sym_emprunter(vcentre, ligne, &libc);
  HSFormule *r = hs_serie(f, var, centre, ordre);
  if (libf) hs_liberer(f);
  if (libv) hs_liberer(var);
  if (libc) hs_liberer(centre);
  return h_sym_emballer(r, ligne);
}

static H_PEUT_SERVIR HValeur h_sym_limite(HValeur vf, HValeur vvar, HValeur vcible, int cote, int ligne) {
  int libf = 0, libv = 0, libc = 0;
  HSFormule *f = h_sym_emprunter(vf, ligne, &libf);
  HSFormule *var = h_sym_emprunter(vvar, ligne, &libv);
  HSFormule *cible = h_sym_emprunter(vcible, ligne, &libc);
  HSFormule *r = hs_limite(f, var, cible, cote);
  if (libf) hs_liberer(f);
  if (libv) hs_liberer(var);
  if (libc) hs_liberer(cible);
  return h_sym_emballer(r, ligne);
}
`;

const CONST_C: Record<string, string> = {
  pi: 'HS_CONST_PI',
  e: 'HS_CONST_E',
  infini: 'HS_CONST_INFINI',
};

const FN_C: Record<string, string> = {
  sin: 'HS_FN_SIN',
  cos: 'HS_FN_COS',
  tan: 'HS_FN_TAN',
  exp: 'HS_FN_EXP',
  ln: 'HS_FN_LN',
  sqrt: 'HS_FN_SQRT',
  abs: 'HS_FN_ABS',
};

export function symboliqueC(valeur: ValeurSymboliqueRI, x: (v: Valeur) => string): string {
  const n: NoeudSymboliqueRI = valeur.noeud;
  switch (n.genre) {
    case 'symbole':
      return `h_sym_symbole(${chaineC(n.nom)}, ${n.ligne})`;
    case 'constante':
      return `h_sym_constante(${CONST_C[n.constante] ?? 'HS_CONST_PI'}, ${n.ligne})`;
    case 'decimalExact':
      return `h_sym_decimal(${chaineC(n.ecriture)}, ${n.ligne})`;
    case 'depuisNombre':
      return `h_sym_depuis_valeur(${x(n.valeur)}, ${n.ligne})`;
    case 'oppose':
      return `h_sym_oppose(${x(n.valeur)}, ${n.ligne})`;
    case 'binaire':
      return `h_sym_binaire('${n.operateur}', ${x(n.gauche)}, ${x(n.droite)}, ${n.ligne})`;
    case 'unaire':
      return `h_sym_unaire(${FN_C[n.fonction] ?? 'HS_FN_SIN'}, ${x(n.valeur)}, ${n.ligne})`;
    case 'lireFormule':
      return `h_sym_lire_formule(${x(n.texte)}, ${n.ligne})`;
    case 'enLatex':
      return `h_sym_en_latex(${x(n.formule)}, ${n.ligne})`;
    case 'enFonction': {
      const nb = n.variables.length;
      const vars = nb > 0 ? `(HValeur[]){ ${n.variables.map((v) => x(v)).join(', ')} }` : 'NULL';
      return `h_sym_en_fonction(${nb}, ${vars}, ${x(n.formule)}, ${n.ligne})`;
    }
    case 'derivee':
      return `h_sym_derivee(${x(n.formule)}, ${x(n.variable)}, ${n.ordre ? x(n.ordre) : 'h_entier(1)'}, ${n.ligne})`;
    case 'gradient':
      return `h_sym_gradient(${x(n.formule)}, ${x(n.variables)}, ${n.ligne})`;
    case 'developper':
      return `h_sym_developper(${x(n.formule)}, ${n.ligne})`;
    case 'simplifier':
      return `h_sym_simplifier(${x(n.formule)}, ${n.ligne})`;
    case 'factoriser':
      return `h_sym_factoriser(${x(n.formule)}, ${n.ligne})`;
    case 'substituer': {
      const nb = n.paires.length;
      const cibles = nb > 0 ? `(HValeur[]){ ${n.paires.map((p) => x(p.cible)).join(', ')} }` : 'NULL';
      const vals = nb > 0 ? `(HValeur[]){ ${n.paires.map((p) => x(p.valeur)).join(', ')} }` : 'NULL';
      return `h_sym_substituer(${x(n.formule)}, ${nb}, ${cibles}, ${vals}, ${n.ligne})`;
    }
    case 'evaluer': {
      const nb = n.paires.length;
      const cibles = nb > 0 ? `(HValeur[]){ ${n.paires.map((p) => x(p.cible)).join(', ')} }` : 'NULL';
      const vals = nb > 0 ? `(HValeur[]){ ${n.paires.map((p) => x(p.valeur)).join(', ')} }` : 'NULL';
      return `h_sym_evaluer(${x(n.formule)}, ${nb}, ${cibles}, ${vals}, ${n.ligne})`;
    }
    case 'valeurNumerique':
      return `h_sym_valeur_numerique(${x(n.formule)}, ${n.ligne})`;
    case 'equivalente':
      return `h_sym_equivalente(${x(n.gauche)}, ${x(n.droite)}, ${n.ligne})`;
    case 'resoudreEquation':
      return `h_sym_resoudre_equation(${x(n.gauche)}, ${x(n.droite)}, ${x(n.variable)}, ${n.complexes ? 1 : 0}, ${n.ligne})`;
    case 'resoudreEquations': {
      const nb = n.equations.length;
      const gs = nb > 0 ? `(HValeur[]){ ${n.equations.map((eq) => x(eq.gauche)).join(', ')} }` : 'NULL';
      const ds = nb > 0 ? `(HValeur[]){ ${n.equations.map((eq) => x(eq.droite)).join(', ')} }` : 'NULL';
      return `h_sym_resoudre_equations(${nb}, ${gs}, ${ds}, ${x(n.variables)}, ${n.ligne})`;
    }
    case 'primitive':
      return `h_sym_primitive(${x(n.formule)}, ${x(n.variable)}, ${n.ligne})`;
    case 'integrale':
      return `h_sym_integrale(${x(n.formule)}, ${x(n.variable)}, ${x(n.debut)}, ${x(n.fin)}, ${n.ligne})`;
    case 'serie':
      return `h_sym_serie(${x(n.formule)}, ${x(n.variable)}, ${n.centre ? x(n.centre) : 'h_entier(0)'}, ${x(n.ordre)}, ${n.ligne})`;
    case 'limite': {
      const code = n.cote === 'droite' ? 1 : n.cote === 'gauche' ? -1 : 0;
      return `h_sym_limite(${x(n.formule)}, ${x(n.variable)}, ${x(n.cible)}, ${code}, ${n.ligne})`;
    }
  }
}
