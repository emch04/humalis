/**
 * L'en-tête de l'exécution C (humalis.h), recopié à côté de chaque programme produit par la cible C.
 *
 * Écrit avec String.raw : le C s'écrit tel quel (aucun accent grave ni « dollar-accolade » dedans).
 */
import { C_CARTE_H } from './execution-carte.js';

export const HUMALIS_H = String.raw`/*
 * humalis.h : l'exécution des programmes Humalis traduits en C.
 *
 * Une valeur Humalis (HValeur) est petite et se passe par valeur : rien, un booléen, un nombre (double), un nombre
 * entier (int64_t), ou un objet du tas (texte, décimal, octets, liste, dictionnaire, fonction) compté par références.
 *
 * Pas de ramasse-miettes :
 *   - chaque objet compte ses références et part dès que la dernière est lâchée ; la sémantique de Humalis est par
 *     valeur (rien ne pointe vers une variable), il n'y a donc jamais de cycle ;
 *   - une liste ou un dictionnaire partagé est recopié au moment où on le change (copie à l'écriture) : passer une
 *     liste à une fonction ne coûte rien tant que la fonction ne la change pas ;
 *   - les valeurs intermédiaires d'une instruction vont dans une zone, libérée d'un coup à la fin de l'instruction ;
 *   - les variables d'une fonction sont des cases d'une pile, libérées d'un coup quand la fonction rend sa valeur
 *     (ou quand une erreur la traverse).
 */
#ifndef HUMALIS_H
#define HUMALIS_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <setjmp.h>

#ifdef H_MATHS_EXACTES
#include "maths/humalis_maths.h"
#else
#include <math.h>
static inline double h_sinus_exact(double x) { return sin(x); }
static inline double h_cosinus_exact(double x) { return cos(x); }
static inline double h_tangente_exact(double x) { return tan(x); }
static inline double h_asin_exact(double x) { return asin(x); }
static inline double h_acos_exact(double x) { return acos(x); }
static inline double h_atan_exact(double x) { return atan(x); }
static inline double h_atan2_exact(double y, double x) { return atan2(y, x); }
static inline double h_exp_exact(double x) { return exp(x); }
static inline double h_log_exact(double x) { return log(x); }
static inline double h_puissance_exact(double x, double y) { return pow(x, y); }
#endif

/*
 * Les calculs à virgule sont ceux de JavaScript : chaque opération est arrondie à part. Le compilateur ne fusionne
 * pas « a * b + c » en une seule opération (FMA), qui n'arrondit qu'une fois : « 0.1 * 10 - 1 » donnerait 5.55e-17
 * au lieu de 0. Avec GCC, le Makefile demande -ffp-contract=off (le même réglage).
 */
#if defined(__clang__)
#pragma STDC FP_CONTRACT OFF
#endif

/*
 * Les tâches (« lancer tache ») tournent chacune dans un fil d'exécution, mais un seul fil tourne à la fois : il passe
 * la main quand il attend (un canal, une tâche, une durée). Les compteurs de références restent donc sûrs sans
 * opération atomique. Sans fils (WebAssembly, -DH_SANS_SYSTEME, -DH_SANS_FILS), les canaux marchent dans le
 * programme seul, et « lancer tache » est refusé.
 */
#if defined(H_CARTE)
/* Sur une carte (micrologiciel), chaque tâche FreeRTOS (ou chaque fil de la carte simulée) a ses variables. */
#define H_PAR_FIL _Thread_local
#elif !defined(__wasi__) && !defined(H_SANS_SYSTEME) && !defined(H_SANS_FILS) && !defined(_WIN32)
#define H_FILS 1
#define H_PAR_FIL _Thread_local
#else
#define H_PAR_FIL
#endif
/* Une fonction du programme que rien n'appelle (une méthode, une fonction d'un rôle) ne fait pas avertir le compilateur. */
#if defined(__GNUC__) || defined(__clang__)
#define H_PEUT_SERVIR __attribute__((unused))
#else
#define H_PEUT_SERVIR
#endif

typedef enum { H_RIEN, H_BOOLEEN, H_NOMBRE, H_ENTIER, H_TEXTE, H_LISTE, H_DICO, H_FONCTION, H_CANAL, H_TACHE, H_DECIMAL, H_OCTETS, H_SUITE, H_XML, H_FORME, H_EXTERNE } HGenre;

/** L'en-tête commun des objets du tas : le nombre de références (UINT32_MAX : un texte écrit dans le programme). */
typedef struct { uint32_t references; uint32_t genre; } HObjet;

typedef struct {
  HGenre genre;
  union { bool b; double n; int64_t e; HObjet *o; } v;
} HValeur;

/** Un texte UTF-8 ; « source » : le texte écrit dans le programme d'où il vient (pour lire un champ sans comparer). */
typedef struct { HObjet tete; size_t octets; size_t unites; const char *source; char car[]; } HTexte;
/** « borne » : une liste bornée (« liste de nombres de 60 au plus ») ne dépasse jamais ce nombre d'éléments ; 0 sinon. */
typedef struct { HObjet tete; size_t nombre, capacite; HValeur *elements; size_t borne; void *textes_carte; } HListe;
/** Un dictionnaire, ou une fiche  ; « interne » : la place réservée dans le même bloc (une fiche tient en une allocation). */
typedef struct { HObjet tete; size_t nombre, capacite; HTexte **cles; HValeur *valeurs; uint32_t *index; size_t places, interne; } HDico;
typedef HValeur (*HCode)(const HValeur *captures, int nombre, const HValeur *valeurs);
/**
 * Un objet d'un module à part (un tableau de données, dans humalis-tableaux.c) : il dit lui-même comment se libérer,
 * s'afficher et s'écrire dans un fichier ; humalis.c n'a pas à connaître sa bibliothèque.
 */
typedef struct HObjetExterne {
  HObjet tete;
  int sorte;
  void (*liberer)(HObjet *o);
  HValeur (*en_texte)(HObjet *o);
  void (*ecrire)(HObjet *o, HValeur chemin);
} HObjetExterne;
#define H_EXTERNE_TABLEAU 1
#define H_EXTERNE_IMAGE 2
#define H_EXTERNE_FORMULE 3
typedef struct { HObjet tete; HCode code; const char *nom; size_t captures; HValeur valeurs[]; } HFonction;

/** Un champ d'une fiche écrite dans le programme : « fiche avec nom "Livre" et prix 12 ». */
typedef struct { const char *nom; HValeur valeur; } HChamp;
/** Les clés d'une fiche écrite, gardées à côté de l'appel : trouvées une fois, au premier passage. */
typedef struct { const char *nom; HTexte *cle; } HCle;

/** Les marques d'une fonction en cours : ses variables, sa zone de valeurs intermédiaires, la ligne de l'appel. */
typedef struct { size_t variables, zone; int ligne; } HCadre;

/** « essayer : … si erreur : … » : le point de reprise, et la raison de l'erreur. */
typedef struct HEssai {
  jmp_buf saut;
  struct HEssai *avant;
  size_t variables, zone;
  int ligne;
  HValeur raison;
  /** Ce qui l'a fait remonter : 0 une erreur, 1 « quitter » (avec son code), 2 « arreter » la tâche, 3 la fin forcée. */
  int genre, code;
} HEssai;

extern const HValeur H_RIEN_V;
extern H_PAR_FIL int h_ligne;
extern H_PAR_FIL bool h_condition;
extern H_PAR_FIL HEssai *h_essai_courant;

/* ─── Les valeurs ─────────────────────────────────────────────────────── */

HValeur h_nombre(double n);
HValeur h_entier(int64_t e);
HValeur h_booleen(bool b);
/** Un texte écrit dans le programme : créé une fois, jamais libéré avant la fin. */
HValeur h_texte(const char *litteral);
/** Un texte calculé (copié), mis dans la zone. */
HValeur h_texte_n(const char *octets, size_t n);
HValeur h_liste(size_t nombre, const HValeur *elements);
HValeur h_fiche(size_t nombre, const HChamp *champs);
HValeur h_fiche_cles(size_t nombre, HCle *cles, const HValeur *valeurs);
HValeur h_fonction(HCode code, const char *nom, size_t captures, const HValeur *valeurs);
HValeur h_dictionnaire_vide(void);

void h_garder(HValeur v);
void h_lacher(HValeur v);
/** Met une valeur (déjà gardée une fois) dans la zone de l'instruction : elle sera lâchée à sa fin. */
HValeur h_temporaire(HValeur v);

/* ─── Les fonctions, les variables, la zone ───────────────────────────── */

HCadre h_ouvrir(void);
/** Une variable de la fonction (rien au départ). */
HValeur *h_variable(void);
/** Un paramètre : la valeur reçue, gardée. */
HValeur *h_parametre(HValeur recue);
/** Rend la valeur : les variables de la fonction et sa zone sont libérées, la valeur passe à la zone de l'appelant. */
HValeur h_fermer(HCadre cadre, HValeur rendue);
/** La fin d'une instruction : ses valeurs intermédiaires sont libérées d'un coup. */
void h_vider(HCadre cadre);
size_t h_zone(void);
void h_zone_liberer(size_t marque);
/** « changer x par v » : v est gardée, l'ancienne valeur lâchée. */
void h_changer(HValeur *variable, HValeur valeur);
/** Une condition : calculée, puis les valeurs intermédiaires libérées. */
#define H_TEST(cadre, condition) ((h_condition = (condition)), h_vider(cadre), h_condition)

/* ─── Les erreurs ─────────────────────────────────────────────────────── */

void h_essai_entrer(HEssai *essai);
void h_essai_sortir(HEssai *essai);
#ifdef __GNUC__
#define H_SANS_RETOUR __attribute__((noreturn))
#else
#define H_SANS_RETOUR
#endif
H_SANS_RETOUR void h_erreur(const char *format, ...);
H_SANS_RETOUR void h_refuser(HValeur message);
H_SANS_RETOUR void h_quitter(HValeur code);
/** « essayer : » ; HEssai essai; h_essai_entrer(&essai); if (setjmp(essai.saut) == 0) { … } */
#define H_ESSAYER(essai) h_essai_entrer(&(essai)); if (setjmp((essai).saut) == 0)
/** « champ » lu sur rien : l'erreur de la cible JavaScript. */
H_SANS_RETOUR void h_champ_rien(const char *champ);

/* ─── Les petits blocs et les fiches à forme fixe ─────────────────────── */

/*
 * Les petits blocs (les fiches) : un bloc rendu est gardé pour le prochain de même taille, sans repasser par malloc.
 * Sous AddressSanitizer (qui doit voir chaque accès), et sur une carte (des zones de taille fixe), chaque bloc va à
 * malloc et free. Les fiches à forme fixe de programme.c (des structures C, H_FORME) prennent et rendent leurs blocs
 * ici sans appel de fonction ; humalis.c les libère par h_formes_liberer (écrite dans programme.c).
 */
#if defined(H_SANS_RECYCLAGE)
#elif defined(H_CARTE) || defined(__SANITIZE_ADDRESS__)
#define H_SANS_RECYCLAGE 1
#elif defined(__has_feature)
#if __has_feature(address_sanitizer)
#define H_SANS_RECYCLAGE 1
#endif
#endif
#define H_CLASSES 32
void *h_bloc_neuf(size_t octets);
void h_bloc_vieux(void *p, size_t octets);
#ifndef H_SANS_RECYCLAGE
extern H_PAR_FIL void *h_libres[H_CLASSES];
static inline void *h_bloc_prendre(size_t octets) {
  size_t k = (octets + 15) / 16;
  void *p = h_libres[k - 1];
  if (p) {
    h_libres[k - 1] = *(void **)p;
    return p;
  }
  return h_bloc_neuf(octets);
}
static inline void h_bloc_rendre(void *p, size_t octets) {
  size_t k = (octets + 15) / 16;
  *(void **)p = h_libres[k - 1];
  h_libres[k - 1] = p;
}
#else
static inline void *h_bloc_prendre(size_t octets) { return h_bloc_neuf(octets); }
static inline void h_bloc_rendre(void *p, size_t octets) { h_bloc_vieux(p, octets); }
#endif
/** De la mémoire de travail (realloc, ou malloc si p est NULL) ; pleine : le programme s'arrête, comme ailleurs. */
void *h_memoire_agrandir(void *p, size_t octets);
void h_memoire_rendre(void *p);
/** Programme.c la donne quand il a des fiches à forme fixe : libère celle dont le compte est tombé à zéro. */
extern void (*h_formes_liberer)(HObjet *o);
/* Compilé avec -DH_COMPTER, chaque fiche à forme fixe est comptée comme les autres objets. */
#ifdef H_COMPTER
void h_compter_naissance(void);
void h_compter_mort(void);
#define H_FORME_NAISSANCE() h_compter_naissance()
#define H_FORME_MORT() h_compter_mort()
#else
#define H_FORME_NAISSANCE() ((void)0)
#define H_FORME_MORT() ((void)0)
#endif

/* ─── Le programme ────────────────────────────────────────────────────── */

/** Lance le programme : « arguments », la reprise des erreurs, le code de sortie, et tout est libéré à la fin. */
int h_lancer(int argc, char **argv, void (*programme)(HValeur arguments));
/** « nombre entier » : vérifié à l'entrée d'une fonction ou à son « rendre ». */
HValeur h_verifier_entier(HValeur v, const char *ou);
HValeur h_verifier_bornes(HValeur v, double min, double max, const char *ou, const char *bornes);

/* ─── Les calculs ─────────────────────────────────────────────────────── */

HValeur h_plus(HValeur a, HValeur b);
HValeur h_moins(HValeur a, HValeur b);
HValeur h_fois(HValeur a, HValeur b);
HValeur h_divise(HValeur a, HValeur b);
bool h_egal(HValeur a, HValeur b);
bool h_inferieur(HValeur a, HValeur b);
bool h_superieur(HValeur a, HValeur b);
bool h_inferieur_ou_egal(HValeur a, HValeur b);
bool h_superieur_ou_egal(HValeur a, HValeur b);
/** « x est vrai » sur une valeur booléenne : sa vérité, comme « if (x) ». */
bool h_verite(HValeur v);
/** « x est vrai » sur une valeur d'une autre sorte : « x === true ». */
bool h_est_vrai(HValeur v);
bool h_est_faux(HValeur v);
bool h_est_rien(HValeur v);
bool h_est_vide(HValeur v);
bool h_contient(HValeur dans, HValeur cherche);
bool h_dans(HValeur cherche, HValeur dans);
bool h_commence_par(HValeur texte, HValeur debut);
bool h_finit_par(HValeur texte, HValeur fin);
double h_en_double(HValeur v);
bool h_moins_que(double fois, HValeur limite);

/* ─── Les textes ──────────────────────────────────────────────────────── */

/** String(v) de JavaScript : le texte d'une valeur dans « {…} » ou « + ». */
HValeur h_en_texte(HValeur v);
/** Le texte d'un chemin de fichier. Un caractère nul le couperait (il ouvrirait un autre fichier) : il est refusé. */
const char *h_chemin(HValeur chemin);
/** « {liste} » d'une variable liste : les éléments joints par « , ». */
HValeur h_texte_liste(HValeur v);
/** « {vrai} » d'une variable booléenne : « vrai » ou « faux ». */
HValeur h_texte_booleen(HValeur v);
/** « {x} » d'un calcul : rien s'écrit vide. */
HValeur h_texte_calcul(HValeur v);
/** Assemble les morceaux d'un texte « … {x} … ». */
HValeur h_assembler(size_t nombre, const HValeur *morceaux);
HValeur h_formater_nombre(HValeur v);
HValeur h_formater_argent(HValeur v, const char *devise);
HValeur h_formater_taille(HValeur v, const char *unite);
HValeur h_formater_date(HValeur v);
HValeur h_accorder(HValeur v, const char *mot);
HValeur h_majuscules(HValeur v);
HValeur h_minuscules(HValeur v);
HValeur h_longueur(HValeur v);
HValeur h_initiales(HValeur v);
HValeur h_avec_majuscule(HValeur v);
HValeur h_remplacer(HValeur cherche, HValeur par, HValeur dans);
bool h_correspond_motif(HValeur texte, HValeur motif);
HValeur h_trouver_motif(HValeur motif, HValeur texte);
HValeur h_remplacer_motif(HValeur motif, HValeur par, HValeur texte);
HValeur h_decouper(HValeur texte, HValeur separateur);
HValeur h_joindre(HValeur liste, HValeur separateur);
HValeur h_caracteres(HValeur texte, HValeur debut, HValeur fin, bool seul);
HValeur h_place(HValeur cherche, HValeur texte);
HValeur h_sans_espaces(HValeur texte);
HValeur h_en_nombre(HValeur texte);
HValeur h_en_decimal(HValeur valeur);
HValeur h_decimal_du_serveur(HValeur valeur, bool strict);
HValeur h_octets_du_serveur(HValeur valeur, bool strict);
HValeur h_comparer_octets(HValeur gauche, HValeur droite);
HValeur h_trier_decimaux(HValeur liste, bool decroissant);
HValeur h_agregat_decimal(HValeur liste, HValeur operation);
HValeur h_addition_decimale(HValeur gauche, HValeur droite);
HValeur h_soustraction_decimale(HValeur gauche, HValeur droite);
HValeur h_produit_decimal(HValeur gauche, HValeur droite);
HValeur h_division_decimale(HValeur gauche, HValeur droite);
HValeur h_decimal_de_texte(const char *texte);
HValeur h_decimal_canonique(HValeur v, int *chiffres, int *echelle);
HValeur h_comparer_decimaux(HValeur gauche, HValeur droite);
HValeur h_formater_decimal(HValeur decimal, HValeur devise);
/* Les éléments XML. */
HValeur h_lire_xml(HValeur texte, HValeur ligne);
HValeur h_creer_xml(HValeur nom, HValeur texte, HValeur attributs, HValeur ligne);
HValeur h_nom_xml(HValeur element, HValeur ligne);
HValeur h_texte_xml(HValeur element, HValeur ligne);
HValeur h_enfants_xml(HValeur element, HValeur ligne);
HValeur h_enfants_xml_nom(HValeur nom, HValeur element, HValeur ligne);
HValeur h_premier_enfant_xml(HValeur nom, HValeur element, HValeur ligne);
HValeur h_attribut_xml(HValeur nom, HValeur element, HValeur ligne);
HValeur h_a_attribut_xml(HValeur element, HValeur nom, HValeur ligne);
HValeur h_ajouter_xml(HValeur enfant, HValeur parent, HValeur ligne);
HValeur h_en_xml(HValeur element, HValeur ligne);

/* Les archives des programmes natifs qui utilisent zlib. */
HValeur h_lire_archive(HValeur archive);
HValeur h_lire_fichier_archive(HValeur membre, HValeur archive, bool binaire);
void h_extraire_archive(HValeur archive, HValeur dossier);
void h_creer_archive(HValeur archive, HValeur sources, bool dossier);
HValeur h_compresser_octets(HValeur octets, HValeur ligne);
HValeur h_decompresser_octets(HValeur octets, HValeur ligne);

HValeur h_octets_de(HValeur texte);
HValeur h_texte_des_octets(HValeur octets);
HValeur h_compter_octets(HValeur octets);
HValeur h_element_octets(HValeur rang, HValeur octets);
HValeur h_lire_json(HValeur texte);
HValeur h_en_json(HValeur valeur);
HValeur h_empreinte(HValeur texte);
void h_enregistrer_partie(HValeur etat, HValeur nom, HValeur version);
HValeur h_lire_partie(HValeur nom);
HValeur h_version_partie(HValeur nom);
HValeur h_partie_existe(HValeur nom);
void h_supprimer_partie(HValeur nom);
HValeur h_parties_sauvegardees(void);
void h_declarer_succes(HValeur nom, HValeur titre, HValeur description);
void h_debloquer_succes(HValeur nom);
HValeur h_succes_est_debloque(HValeur nom);
HValeur h_succes_debloques(void);
HValeur h_en_base64(HValeur texte);
HValeur h_en_hexadecimal(HValeur texte);
HValeur h_depuis_base64(HValeur texte);
HValeur h_identifiant_unique(void);

/* ─── Les listes, les fiches, les dictionnaires ───────────────────────── */

HValeur h_nombre_de(HValeur v);
size_t h_taille(HValeur liste);
/** Ce que « pour chaque » parcourt : une liste, ou les caractères d'un texte. */
HValeur h_parcourir(HValeur v);
/** L'élément i (à partir de 0) d'une liste parcourue : gardé dans la zone. */
HValeur h_element_i(HValeur liste, size_t i);
HValeur h_element(HValeur position, HValeur liste);
HValeur h_champ(HValeur objet, const char *nom);
/** « p.prix » d'une variable qui peut être rien (« variable p = rien ») : rien plutôt qu'une erreur. */
HValeur h_champ_facultatif(HValeur objet, const char *nom);
HValeur h_champs(HValeur liste, const char *nom);
void h_ajouter(HValeur *liste, HValeur valeur);
void h_ajouter_unique(HValeur *liste, HValeur valeur);
void h_retirer(HValeur *liste, HValeur valeur);
void h_changer_element(HValeur *liste, HValeur position, HValeur valeur);
void h_changer_champ(HValeur *fiche, size_t profondeur, const char *const *chemin, HValeur valeur);
void h_changer_cle(HValeur *dico, HValeur cle, HValeur valeur);
void h_retirer_cle(HValeur *dico, HValeur cle);
HValeur h_valeur_dans(HValeur cle, HValeur dico);
HValeur h_cles(HValeur dico);
bool h_a_la_cle(HValeur cle, HValeur dico);
HValeur h_intervalle(HValeur debut, HValeur fin);
HValeur h_liste_repetee(HValeur nombre, HValeur valeur);
HValeur h_premier(HValeur liste);
HValeur h_premiers(HValeur nombre, HValeur liste);
HValeur h_somme(HValeur liste);
HValeur h_moyenne(HValeur liste);
HValeur h_minimum(HValeur liste);
HValeur h_maximum(HValeur liste);
HValeur h_plus_grande_de(HValeur liste);
const unsigned char *h_octets_donnees(HValeur v, size_t *nombre);
HValeur h_trier_nombres(HValeur liste, bool decroissant);
HValeur h_trier_textes(HValeur liste, bool decroissant);
HValeur h_trier_par(HValeur liste, const char *champ, bool textes, bool decroissant);
HValeur h_grouper(HValeur liste, const char *champ);
typedef bool (*HDont)(HValeur element, const HValeur *captures);
HValeur h_filtrer_dont(HValeur liste, HDont test, const HValeur *captures);
HValeur h_premier_dont(HValeur liste, HDont test, const HValeur *captures);
HValeur h_ensemble_de(HValeur liste, const char *mot);
HValeur h_union(HValeur a, HValeur b);
HValeur h_intersection(HValeur a, HValeur b);
HValeur h_difference(HValeur a, HValeur b);
HValeur h_inverse(HValeur v);
HValeur h_tranche(HValeur liste, HValeur debut, HValeur fin);
HValeur h_mediane(HValeur liste);
HValeur h_ecart_type(HValeur liste);
HValeur h_variance(HValeur liste);
HValeur h_ecart_type_echantillon(HValeur liste);
HValeur h_quantile(HValeur q, HValeur liste);
HValeur h_covariance(HValeur u, HValeur v);
HValeur h_correlation(HValeur u, HValeur v);
HValeur h_regression_lineaire(HValeur u, HValeur v);
HValeur h_test_student(HValeur u, HValeur v);
HValeur h_transformee_fourier(HValeur liste);
HValeur h_spectre(HValeur liste);
HValeur h_transformee_inverse_fourier(HValeur liste);
HValeur h_resoudre_edo(HValeur f, HValeur y0, HValeur t0, HValeur t1, HValeur pas, HValeur raide);

/* ─── Les fonctions passées comme valeurs ─────────────────────────────── */

HValeur h_appeler(const char *nom, HValeur fonction, int nombre, const HValeur *valeurs);
HValeur h_transformer(HValeur liste, HValeur fonction);
HValeur h_filtrer(HValeur liste, HValeur fonction);
HValeur h_transformer_parallele(HValeur liste, HValeur fonction);
HValeur h_filtrer_parallele(HValeur liste, HValeur fonction);
HValeur h_trier_avec(HValeur liste, HValeur fonction, bool decroissant);
HValeur h_cumuler(HValeur liste, HValeur fonction, HValeur depart);

/* ─── Les nombres ─────────────────────────────────────────────────────── */

HValeur h_arrondi(HValeur v, int chiffres);
HValeur h_hasard(HValeur minimum, HValeur maximum);
HValeur h_hasard_graine(HValeur minimum, HValeur maximum, HValeur graine);
HValeur h_racine(HValeur v);
HValeur h_reste(HValeur a, HValeur b);
HValeur h_quotient(HValeur a, HValeur b);
HValeur h_puissance(HValeur a, HValeur b);
typedef enum { H_ABS, H_PLANCHER, H_PLAFOND, H_SINUS, H_COSINUS, H_TANGENTE, H_EXP } HFonctionMath;
HValeur h_math(const char *mot, HFonctionMath f, HValeur v);
double h_math_n(const char *mot, HFonctionMath f, double x, int ligne);
/** Un compteur de « pour chaque n de 1 a 10 » : un nombre entier quand il l'est. */
HValeur h_compteur(double n);
HValeur h_logarithme(HValeur v);
/* Les nombres du matériel, sur 32 bits sans signe. */
HValeur h_et_binaire(HValeur a, HValeur b);
HValeur h_ou_binaire(HValeur a, HValeur b);
HValeur h_ou_exclusif(HValeur a, HValeur b);
HValeur h_non_binaire(HValeur a);
HValeur h_decalage_gauche(HValeur a, HValeur n);
HValeur h_decalage_droite(HValeur a, HValeur n);
HValeur h_bit(HValeur a, HValeur n);
HValeur h_entier_de_octets(HValeur liste, HValeur debut, HValeur fin, HValeur fort, HValeur signe);
HValeur h_pi(void);

/* ─── Les fonctions C appelées depuis Humalis (« utiliser bibliotheque ») ── */

double h_c_double(HValeur v, const char *ou);
int h_c_int(HValeur v, const char *ou);
const char *h_c_texte(HValeur v, const char *ou);
bool h_c_booleen(HValeur v, const char *ou);
/** Le texte rendu par une fonction C : recopié (NULL donne rien). */
HValeur h_depuis_c_texte(const char *texte);
/** Les bornes de « pour chaque n de a a b » : floor(Number(x)). */
double h_plancher(HValeur v);
HValeur h_non_nombre(void);
HValeur h_infini(int signe);

/* ─── Le code typé : des double et des bool, sans valeur générique ──────── */
/*
 * Quand le type d'une valeur est connu (nombre, booleen), programme.c l'écrit en double ou en bool. Ces outils
 * gardent les règles de Humalis (les mêmes calculs que JavaScript, les mêmes erreurs) ; « ligne » est la ligne
 * Humalis, posée seulement si une erreur arrive.
 */
void h_fermer_rien(HCadre cadre);
double h_element_n_refuse(HValeur liste, double position, int ligne);
/** « element i de l » pour une liste de nombres : le nombre, sans valeur générique. */
static inline double h_element_n(HValeur liste, double position, int ligne) {
  if (liste.genre == H_LISTE && position >= 1 && position <= (double)((HListe *)liste.v.o)->nombre && position == __builtin_trunc(position)) {
    HValeur e = ((HListe *)liste.v.o)->elements[(size_t)position - 1];
    if (e.genre == H_NOMBRE) return e.v.n;
    if (e.genre == H_ENTIER) return (double)e.v.e;
  }
  return h_element_n_refuse(liste, position, ligne);
}
double h_nombre_de_n(HValeur v, int ligne);
/** « element i de l » quand i est le compteur entier d'une boucle (« pour chaque i de 1 a n ») : le nombre, sans double. */
static inline double h_element_k(HValeur liste, int64_t position, int ligne) {
  if (liste.genre == H_LISTE && position >= 1 && (uint64_t)position <= (uint64_t)((HListe *)liste.v.o)->nombre) {
    HValeur e = ((HListe *)liste.v.o)->elements[position - 1];
    if (e.genre == H_NOMBRE) return e.v.n;
    if (e.genre == H_ENTIER) return (double)e.v.e;
  }
  return h_element_n_refuse(liste, (double)position, ligne);
}
HValeur h_vue_n(HValeur liste, double **valeurs, int64_t *nombre);
/** Une lecture hors de la vue : l'erreur de « element … de … », la même que sans vue. */
H_SANS_RETOUR void h_element_vue_hors(HValeur liste, int64_t position, int ligne);
/**
 * « element i de l » par la vue en doubles de l (h_vue_n). Hors de la vue, c'est toujours une erreur, sans retour :
 * le compilateur C garde alors la boucle aussi rapide qu'une lecture sans vérification.
 */
static inline double h_element_vue(const double *valeurs, int64_t nombre, int64_t position, HValeur liste, int ligne) {
  if ((uint64_t)(position - 1) < (uint64_t)nombre) return valeurs[position - 1];
  h_element_vue_hors(liste, position, ligne);
  return 0.0;
}
/** La dernière valeur d'un compteur entier (la borne, déjà arrondie vers le bas) : rien à compter si elle n'est pas un nombre. */
static inline int64_t h_borne_k(double fin) {
  if (!(fin >= -9.2e18)) return INT64_MIN;
  if (fin >= 9.2e18) return INT64_MAX - 1;
  return (int64_t)fin;
}
double h_entier_n_refuse(double x, const char *ou, int ligne);
/** « (nombre entier) » : un nombre sans virgule (et fini), sinon l'erreur de la fonction. */
static inline double h_entier_n(double x, const char *ou, int ligne) {
  if (x == __builtin_trunc(x) && x - x == 0) return x;
  return h_entier_n_refuse(x, ou, ligne);
}
/*
 * La voie rapide des nombres entiers (une fonction pure en « nombre entier ») : les calculs en int64_t, exacts tant
 * que chaque nombre reste entre -2^53 et 2^53 (comme les doubles de JavaScript). Au-delà, le résultat devient
 * H_E_DEBORDE (2^62, hors de ces bornes), qui se propage jusqu'à l'aiguillage : la version en doubles reprend tout.
 */
#define H_E_DEBORDE (INT64_C(1) << 62)
#define H_E_LIMITE INT64_C(9007199254740992)
/** Entre -2^53 et 2^53 compris : un nombre que JavaScript garde exactement. */
static inline bool h_e_dans(int64_t x) { return (uint64_t)x + (uint64_t)H_E_LIMITE <= (uint64_t)(2 * H_E_LIMITE); }
/* Deux nombres dans les bornes (ou H_E_DEBORDE : 2^62 ± n et 2^63 sont hors des bornes) : pas de dépassement possible. */
static inline int64_t h_plus_e(int64_t a, int64_t b) {
  int64_t r = (int64_t)((uint64_t)a + (uint64_t)b);
  return h_e_dans(r) ? r : H_E_DEBORDE;
}
static inline int64_t h_moins_e(int64_t a, int64_t b) {
  if (a == H_E_DEBORDE || b == H_E_DEBORDE) return H_E_DEBORDE;
  int64_t r = a - b;
  return h_e_dans(r) ? r : H_E_DEBORDE;
}
static inline int64_t h_fois_e(int64_t a, int64_t b) {
  int64_t r;
  if (a == H_E_DEBORDE || b == H_E_DEBORDE || __builtin_mul_overflow(a, b, &r) || !h_e_dans(r)) return H_E_DEBORDE;
  return r;
}
/** Un double que la voie rapide peut prendre : un entier entre -2^53 et 2^53 (sinon, la version en doubles et ses erreurs). */
static inline bool h_e_sur(double x) { return x == __builtin_trunc(x) && x >= -9007199254740992.0 && x <= 9007199254740992.0; }
double h_bornes_n(double x, double min, double max, const char *ou, const char *bornes, int ligne);
double h_plancher_n(double x);
double h_racine_n(double x, int ligne);
double h_reste_n(double a, double b, int ligne);
double h_quotient_n(double a, double b, int ligne);
double h_arrondi_n(double n, int chiffres);
double h_puissance_n(double a, double b, int ligne);
double h_logarithme_n(double x, int ligne);

/* ─── Les tâches et les canaux ─────────────────────────────── */

/** Le corps d'une tâche : la fonction Humalis, appelée avec les valeurs de « lancer tache f(…) ». */
typedef HValeur (*HCorpsTache)(const HValeur *valeurs);
/** « lancer tache f(x) dans t avec relance 3 fois ». */
HValeur h_lancer_tache(const char *nom, int ligne, int relances, HCorpsTache corps, size_t nombre, const HValeur *valeurs);
void h_attendre_tache(HValeur tache);
void h_arreter_tache(HValeur tache);
/** « variable m = canal ». */
HValeur h_canal(void);
void h_envoyer(HValeur canal, HValeur valeur);
HValeur h_recevoir(HValeur canal);
void h_fermer_canal(HValeur canal);
/** « pour chaque v dans m » : la valeur suivante (vrai), ou faux quand le canal est fermé et vide. */
bool h_canal_suivant(HValeur source, size_t *position, HValeur *variable);

/* ─── Les suites paresseuses (« rend suite de … », « produire », « lignes du fichier ») ── */

HValeur h_suite_creer(HCorpsTache corps, size_t nombre, const HValeur *valeurs, size_t lot_max);
void h_produire(HValeur valeur);
HValeur h_lignes_du_fichier(HValeur chemin);
bool h_suite_suivant(HValeur source, HValeur *variable);
void h_suite_fermer(HValeur source);

/* ─── Les matrices (une liste de lignes de nombres) ───────────────────── */

HValeur h_matrice(HValeur valeur);
HValeur h_produit_matrices(HValeur a, HValeur b);
HValeur h_addition_matrices(HValeur a, HValeur b);
HValeur h_soustraction_matrices(HValeur a, HValeur b);
HValeur h_echelle_matrice(HValeur k, HValeur a);
HValeur h_transposee(HValeur a);
HValeur h_determinant(HValeur a);
HValeur h_inverse_matrice(HValeur a);
HValeur h_identite(HValeur taille);
HValeur h_produit_scalaire(HValeur u, HValeur v);
HValeur h_element_matrice(HValeur a, HValeur ligne, HValeur colonne);
HValeur h_resoudre_systeme(HValeur a, HValeur b);
HValeur h_valeurs_propres(HValeur a);
HValeur h_vecteurs_propres(HValeur a);
HValeur h_decomposition_lu(HValeur a);
HValeur h_decomposition_qr(HValeur a);
HValeur h_decomposition_cholesky(HValeur a);
HValeur h_decomposition_svd(HValeur a);

/* ─── Les dates ───────────────────────────────────────────────────────── */

HValeur h_date_du_jour(void);
HValeur h_maintenant(void);
HValeur h_fuseau_horaire(void);
HValeur h_heure_fuseau(HValeur instant, HValeur zone, bool nommee);
HValeur h_date_et_heure(HValeur date, HValeur zone);
HValeur h_decaler_date(HValeur date, HValeur nombre, int signe, const char *unite);
HValeur h_jours_entre(HValeur debut, HValeur fin);
HValeur h_partie_date(HValeur date, int partie);
HValeur h_jour_de_la_semaine(HValeur date);

/* ─── Le terminal, les fichiers, le système ───────────────────────────── */

void h_afficher(HValeur v, bool erreur);
void h_noter(const char *lieu, size_t nombre, const char *const *libelles, const HValeur *valeurs, const bool *titres);
/** « journal … » : niveau 0 détail, 1 information, 2 avertissement, 3 erreur ; aussi en production. */
void h_journal(int niveau, const char *lieu, size_t nombre, const char *const *libelles, const HValeur *valeurs, const bool *titres);
/** « journal a partir de … » (seuil, -1 : inchangé), « journal en json ». */
void h_regler_journal(int seuil, bool json);
HValeur h_lire_fichier(HValeur chemin, bool binaire);
void h_ecrire_fichier(HValeur chemin, HValeur texte, bool ajouter);
HValeur h_fichiers_du_dossier(HValeur chemin);
HValeur h_fichier_existe(HValeur chemin);
HValeur h_environnement(HValeur nom);
void h_creer_dossier(HValeur chemin);
void h_supprimer_fichier(HValeur chemin);
void h_attendre(HValeur millisecondes);
${C_CARTE_H}
/** « liste de nombres de 60 au plus » : une liste vide, qui refuse un élément de plus que sa borne. */
HValeur h_liste_bornee(size_t borne);

#ifdef H_CARTE
#include "humalis-carte.h"
#endif

#endif
`;
