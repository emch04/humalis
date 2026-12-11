/**
 * Calcul symbolique exact (Zone 7, étape Y1) pour la cible C natif (--cible programme --natif) :
 * génère le code C11 appelant notre enveloppe mince `humalis-symbolique.h` (liée à `libsymengine.a` boostmp).
 */
import type { NoeudSymboliqueRI, ValeurSymboliqueRI } from '../../ri/symbolique.js';
import type { Valeur } from '../../ri/types.js';
import { chaineC } from './noms.js';

export const C_SYMBOLIQUE_AIDES = `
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
  }
}
