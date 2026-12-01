/**
 * La carte graphique dans la cible C (plan 2026-12-01-jeux-et-gpu) : le même calcul que sur la carte, sur
 * le processeur, en précision simple. Les noyaux sont écrits par src/cibles/commun/gpu.ts ; ici, les listes
 * passent en nombres simples et en reviennent, et somme, produit et transformer ont leurs noyaux.
 */
import { PARTIELLES, noyauProduitMatrices, noyauSomme } from '../commun/gpu.js';

/** Ce qu'un programme qui a des noyaux ajoute en tête de leur code : ils calculent avec math.h et libèrent leurs listes. */
export const C_CARTE_INCLURE = '#include <math.h>\n#include <stdlib.h>';

/** Les déclarations, ajoutées à humalis.h. */
export const C_CARTE_H = String.raw`
/* La carte graphique (sur le processeur, en précision simple). */
#if defined(__GNUC__) || defined(__clang__)
#define H_PEUT_SERVIR __attribute__((unused))
#else
#define H_PEUT_SERVIR
#endif
typedef void (*HNoyau)(const float *p, float **b);
float *h_carte_simple(HValeur liste, size_t *nombre);
HValeur h_carte_liste(const float *f, size_t nombre);
HValeur h_carte_somme(HValeur liste);
HValeur h_carte_produit(HValeur m, HValeur n);
HValeur h_carte_transformer(HValeur liste, HNoyau noyau);
`;

export const C_CARTE = String.raw`
/* ─── La carte graphique : le calcul sur le processeur, en précision simple ─── */

float *h_carte_simple(HValeur liste, size_t *nombre) {
  if (liste.genre != H_LISTE) h_erreur("sur la carte graphique, une liste de nombres est attendue.");
  HListe *l = (HListe *)liste.v.o;
  float *f = malloc((l->nombre ? l->nombre : 1) * sizeof(float));
  if (!f) h_erreur("mémoire épuisée");
  for (size_t i = 0; i < l->nombre; i++) f[i] = (float)h_en_double(l->elements[i]);
  *nombre = l->nombre;
  return f;
}

HValeur h_carte_liste(const float *f, size_t nombre) {
  HValeur l = h_liste(0, NULL);
  for (size_t i = 0; i < nombre; i++) h_ajouter(&l, h_nombre((double)f[i]));
  return l;
}

${noyauSomme('c', 'h_carte_noyau_somme').code}

${noyauProduitMatrices('c', 'h_carte_noyau_produit').code}

HValeur h_carte_somme(HValeur liste) {
  size_t n;
  float *l = h_carte_simple(liste, &n);
  float *partielles = calloc(${PARTIELLES}, sizeof(float));
  if (!partielles) h_erreur("mémoire épuisée");
  float p[] = { (float)n };
  float *b[] = { l, partielles };
  h_carte_noyau_somme(p, b);
  float s = 0.0f;
  for (int i = 0; i < ${PARTIELLES}; i++) s += partielles[i];
  free(l);
  free(partielles);
  return h_nombre((double)s);
}

/* Une matrice : une liste de lignes de nombres, toutes de même longueur ; ses nombres à plat. */
static float *h_carte_matrice(HValeur m, size_t *lignes, size_t *colonnes) {
  if (m.genre != H_LISTE || ((HListe *)m.v.o)->nombre == 0) h_erreur("« m fois n sur la carte graphique » : une matrice est une liste de lignes de nombres, toutes de même longueur.");
  HListe *l = (HListe *)m.v.o;
  *lignes = l->nombre;
  *colonnes = 0;
  for (size_t i = 0; i < l->nombre; i++) {
    if (l->elements[i].genre != H_LISTE) h_erreur("« m fois n sur la carte graphique » : une matrice est une liste de lignes de nombres, toutes de même longueur.");
    size_t c = ((HListe *)l->elements[i].v.o)->nombre;
    if (i == 0) *colonnes = c;
    if (c == 0 || c != *colonnes) h_erreur("« m fois n sur la carte graphique » : une matrice est une liste de lignes de nombres, toutes de même longueur.");
  }
  float *f = malloc(*lignes * *colonnes * sizeof(float));
  if (!f) h_erreur("mémoire épuisée");
  for (size_t i = 0; i < *lignes; i++) {
    HListe *ligne = (HListe *)l->elements[i].v.o;
    for (size_t j = 0; j < *colonnes; j++) f[i * *colonnes + j] = (float)h_en_double(ligne->elements[j]);
  }
  return f;
}

HValeur h_carte_produit(HValeur m, HValeur n) {
  size_t la, ca, lb, cb;
  float *a = h_carte_matrice(m, &la, &ca);
  float *b = h_carte_matrice(n, &lb, &cb);
  if (ca != lb) h_erreur("« a fois b » : la première matrice a %zu colonne%s, la seconde %zu ligne%s ; il en faut autant.", ca, ca > 1 ? "s" : "", lb, lb > 1 ? "s" : "");
  float *r = calloc(la * cb, sizeof(float));
  if (!r) h_erreur("mémoire épuisée");
  float p[] = { (float)la, (float)cb, (float)ca };
  float *tampons[] = { a, b, r };
  h_carte_noyau_produit(p, tampons);
  HValeur resultat = h_liste(0, NULL);
  for (size_t i = 0; i < la; i++) h_ajouter(&resultat, h_carte_liste(r + i * cb, cb));
  free(a);
  free(b);
  free(r);
  return resultat;
}

HValeur h_carte_transformer(HValeur liste, HNoyau noyau) {
  size_t n;
  float *e = h_carte_simple(liste, &n);
  float *s = calloc(n ? n : 1, sizeof(float));
  if (!s) h_erreur("mémoire épuisée");
  float p[] = { 1.0f, (float)n, (float)n, (float)n };
  float *b[] = { e, s };
  noyau(p, b);
  HValeur r = h_carte_liste(s, n);
  free(e);
  free(s);
  return r;
}
`;
