/* Produit par Humalis : choisit, sur ce PC, la variante d'un moteur d'IA que le processeur sait exécuter.
 *
 * llama.cpp et whisper.cpp fixent leurs instructions à la compilation. La DLL appelée par l'application
 * (llama_humalis.dll, whisper_humalis.dll) est cette petite bibliothèque : elle charge, une seule fois, sa variante
 * rapide ou sa variante de base, par son chemin complet, dans son propre dossier, et lui passe les appels. */
#include <windows.h>

/* L'en-tête de l'enveloppe : si une fonction y change de paramètres, ce fichier ne se compile plus. */
#if defined(MOTEUR_LLAMA)
#include "llama_humalis.h"
#elif defined(MOTEUR_WHISPER)
#include "whisper_humalis.h"
#endif

#if !defined(NOM_MOTEUR)
#error "NOM_MOTEUR manque (L\"llama_humalis\" ou L\"whisper_humalis\")"
#endif

static INIT_ONCE une_fois = INIT_ONCE_STATIC_INIT;
static HMODULE moteur;

static int processeur_rapide(void) {
#if defined(_M_X64) || defined(__x86_64__)
    __builtin_cpu_init();
    return __builtin_cpu_supports("avx2") && __builtin_cpu_supports("fma") && __builtin_cpu_supports("f16c") && __builtin_cpu_supports("bmi2");
#else
    return IsProcessorFeaturePresent(PF_ARM_V82_DP_INSTRUCTIONS_AVAILABLE) && IsProcessorFeaturePresent(PF_ARM_V82_FP16_INSTRUCTIONS_AVAILABLE);
#endif
}

static HMODULE charger(const wchar_t *suffixe) {
    static wchar_t chemin[32768];
    HMODULE moi = NULL;
    if (!GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT, (LPCWSTR)&moteur, &moi)) return NULL;
    DWORD n = GetModuleFileNameW(moi, chemin, 32768);
    if (n == 0 || n >= 32768) return NULL;
    while (n > 0 && chemin[n - 1] != L'\\' && chemin[n - 1] != L'/') n--;
    const wchar_t *morceaux[] = { NOM_MOTEUR, suffixe, L".dll" };
    for (int i = 0; i < 3; i++)
        for (const wchar_t *c = morceaux[i]; *c; c++) {
            if (n >= 32767) return NULL;
            chemin[n++] = *c;
        }
    chemin[n] = 0;
    /* Les dépendances de la variante ne viennent que de Windows. */
    return LoadLibraryExW(chemin, NULL, LOAD_LIBRARY_SEARCH_SYSTEM32);
}

static BOOL CALLBACK choisir(PINIT_ONCE o, PVOID p, PVOID *c) {
    (void)o; (void)p; (void)c;
    if (processeur_rapide()) moteur = charger(L"-rapide");
    if (!moteur) moteur = charger(L"-base");
    return TRUE;
}

static FARPROC fonction(const char *nom) {
    InitOnceExecuteOnce(&une_fois, choisir, NULL, NULL);
    return moteur ? GetProcAddress(moteur, nom) : NULL;
}

static int echec(char *buf, int cap) {
    const char *m = "Le moteur d'IA de l'application est incomplet : une DLL de sa variante manque \xC3\xA0 c\xC3\xB4t\xC3\xA9 du programme.";
    int i = 0;
    if (buf && cap > 0) {
        for (; m[i] && i < cap - 1; i++) buf[i] = m[i];
        buf[i] = 0;
    }
    return -100;
}

#if defined(MOTEUR_LLAMA)
HUMALIS_LLAMA_API void humalis_llama_init(const char *dossier_backends) {
    __typeof__(&humalis_llama_init) f = (__typeof__(&humalis_llama_init))fonction("humalis_llama_init");
    if (f) f(dossier_backends);
}

HUMALIS_LLAMA_API int humalis_llama_generer(const char *chemin_modele, const char *consigne, const char *invite, const char *grammaire_gbnf,
                                            int max_tokens, humalis_llama_morceau_cb sur_morceau, void *cb_ctx, char *erreur_buf, int erreur_cap) {
    __typeof__(&humalis_llama_generer) f = (__typeof__(&humalis_llama_generer))fonction("humalis_llama_generer");
    return f ? f(chemin_modele, consigne, invite, grammaire_gbnf, max_tokens, sur_morceau, cb_ctx, erreur_buf, erreur_cap) : echec(erreur_buf, erreur_cap);
}

HUMALIS_LLAMA_API int humalis_llama_generer_tours(const char *chemin_modele, const char *const *roles, const char *const *contenus, int n_messages,
                                                  const char *grammaire_gbnf, int max_tokens, humalis_llama_morceau_cb sur_morceau, void *cb_ctx,
                                                  char *erreur_buf, int erreur_cap) {
    __typeof__(&humalis_llama_generer_tours) f = (__typeof__(&humalis_llama_generer_tours))fonction("humalis_llama_generer_tours");
    return f ? f(chemin_modele, roles, contenus, n_messages, grammaire_gbnf, max_tokens, sur_morceau, cb_ctx, erreur_buf, erreur_cap) : echec(erreur_buf, erreur_cap);
}
#endif

#if defined(MOTEUR_WHISPER)
HUMALIS_WHISPER_API int humalis_whisper_transcrire(const char *chemin_modele, const float *echantillons, int n_echantillons, const char *langue,
                                                   char *sortie_buf, int sortie_cap, char *erreur_buf, int erreur_cap) {
    __typeof__(&humalis_whisper_transcrire) f = (__typeof__(&humalis_whisper_transcrire))fonction("humalis_whisper_transcrire");
    return f ? f(chemin_modele, echantillons, n_echantillons, langue, sortie_buf, sortie_cap, erreur_buf, erreur_cap) : echec(erreur_buf, erreur_cap);
}
#endif
