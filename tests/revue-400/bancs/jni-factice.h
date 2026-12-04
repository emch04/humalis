/*
 * Une machine Java factice, juste assez pour appeler les liens JNI produits par Humalis hors d'Android.
 *
 * Elle suit les règles de la machine d'Android (ART) qui comptent pour la mémoire :
 * - Get<Type>ArrayElements rend une copie de la taille EXACTE du tableau (ART rend une copie ou le tableau
 *   lui-même ; dans les deux cas, rien n'est lisible au-delà) : AddressSanitizer voit toute lecture qui dépasse ;
 * - Get/Set<Type>ArrayRegion hors du tableau ne copie rien et laisse une exception en attente ;
 * - un appel sur une chaîne ou un tableau nul est une faute du lien : la machine factice l'écrit et s'arrête,
 *   comme ART avec ses vérifications JNI (CheckJNI), sans quoi ART lirait l'adresse nulle.
 *
 * L'en-tête jni.h est celui du NDK d'Android (ou, à défaut, celui du JDK), copié par l'essai.
 */
#ifndef JNI_FACTICE_H
#define JNI_FACTICE_H
#include <jni.h>
#include <stddef.h>

#ifdef __cplusplus
extern "C" {
#endif

/** La machine et l'environnement factices. */
JavaVM *jf_vm(void);
JNIEnv *jf_env(void);

/** Des objets Java factices. */
jstring jf_chaine(const char *texte);
jfloatArray jf_tableau_float(const float *valeurs, size_t nombre);
jintArray jf_tableau_int(const int *valeurs, size_t nombre);
jbyteArray jf_tableau_octets(const void *octets, size_t nombre);
jdoubleArray jf_tableau_double(const double *valeurs, size_t nombre);

/** La longueur d'un tableau factice, et ses éléments (pour relire ce que le lien y a écrit). */
size_t jf_longueur(jarray tableau);
const void *jf_elements(jarray tableau);

/** Vrai (1) si une exception Java est en attente ; la vide. */
int jf_exception(void);

/** La fonction native que JNI_OnLoad a enregistrée sous ce nom (NULL sinon). */
void *jf_methode(const char *nom);

#ifdef __cplusplus
}
#endif
#endif
