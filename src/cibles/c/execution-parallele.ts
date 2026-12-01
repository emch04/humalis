/**
 * humalis.c : le calcul sur plusieurs cœurs (« transformer … en parallele », « filtrer … en parallele »).
 *
 * Répartit la liste en tranches contiguës traitées en parallèle par des fils POSIX (`pthread`).
 * Chaque fil possède sa propre zone temporaire, sa propre pile de variables locales et son propre
 * cadre d'erreur (`H_PAR_FIL _Thread_local`), et écrit exclusivement dans sa tranche dédiée.
 * Les résultats sont assemblés dans l'ordre exact de la liste d'origine.
 */
export const C_PARALLELE = String.raw`
/* ─── Le calcul en parallèle (pthread) ────────────────────────────────── */

#ifdef H_FILS
typedef struct {
  size_t debut;
  size_t fin;
  const HValeur *elements;
  HFonction *fonction;
  bool est_filtre;
  HValeur *resultats;
  bool *gardes;
  int ligne_appel;
  bool a_erreur;
  HValeur raison;
  int ligne_erreur;
} HTravailParallele;

static void *h_fil_parallele(void *p) {
  HTravailParallele *t = p;
  HEssai base;
  h_essai_base = &base;
  h_ligne = t->ligne_appel;
  h_essai_entrer(&base);
  if (setjmp(base.saut) == 0) {
    for (size_t i = t->debut; i < t->fin; i++) {
      HValeur v = t->fonction->code(t->fonction->valeurs, 1, &t->elements[i]);
      if (t->est_filtre) {
        t->gardes[i] = h_verite(v);
      } else {
        h_garder(v);
        t->resultats[i] = v;
      }
      h_zone_liberer(0);
    }
    h_essai_sortir(&base);
  } else {
    t->a_erreur = true;
    t->ligne_erreur = h_ligne;
    if (base.raison.genre != H_RIEN) {
      h_garder(base.raison);
      t->raison = base.raison;
    } else {
      t->raison = h_texte_objet("erreur dans un calcul parallèle.", strlen("erreur dans un calcul parallèle."));
    }
  }
  h_memoire_du_fil_liberer();
  return NULL;
}

#if defined(__APPLE__) && !defined(H_SANS_SYSTEME)
extern int sysctlbyname(const char *, void *, size_t *, void *, size_t);
#endif

static size_t h_nb_coeurs(void) {
#ifdef _SC_NPROCESSORS_ONLN
  long n = sysconf(_SC_NPROCESSORS_ONLN);
#elif defined(__APPLE__) && !defined(H_SANS_SYSTEME)
  int n = 1;
  size_t taille = sizeof n;
  if (sysctlbyname("hw.ncpu", &n, &taille, NULL, 0) != 0) n = 1;
#else
  long n = 1;
#endif
  if (n < 1) return 1;
  if (n > 64) return 64;
  return (size_t)n;
}
#endif

static HValeur h_executer_parallele(HValeur liste, HValeur fonction, bool est_filtre) {
  const char *mot = est_filtre ? "filtrer … avec" : "transformer … avec";
  if (liste.genre != H_LISTE) h_erreur("« %s » attend une liste ; %s n'en est pas une.", mot, h_extrait(liste));
  if (fonction.genre != H_FONCTION) h_erreur("« %s » attend une fonction ; %s n'en est pas une.", mot, h_extrait(fonction));
#ifndef H_FILS
  return est_filtre ? h_filtrer(liste, fonction) : h_transformer(liste, fonction);
#else
  HListe *l = h_l(liste);
  size_t n = l->nombre;
  size_t coeurs = h_nb_coeurs();
  if (n < 64 || coeurs <= 1) {
    return est_filtre ? h_filtrer(liste, fonction) : h_transformer(liste, fonction);
  }
  size_t nb_fils = n / 32;
  if (nb_fils > coeurs) nb_fils = coeurs;
  if (nb_fils < 2) nb_fils = 2;
  if (nb_fils > n) nb_fils = n;

  HFonction *fn = (HFonction *)fonction.v.o;
  HValeur *resultats = est_filtre ? NULL : calloc(n, sizeof(HValeur));
  bool *gardes = est_filtre ? calloc(n, sizeof(bool)) : NULL;
  if ((est_filtre && !gardes) || (!est_filtre && !resultats)) {
    free(resultats);
    free(gardes);
    fputs("Erreur : la mémoire est pleine.\n", stderr);
    exit(70);
  }
  HTravailParallele *travaux = calloc(nb_fils, sizeof(HTravailParallele));
  pthread_t *fils = calloc(nb_fils, sizeof(pthread_t));
  if (!travaux || !fils) {
    free(resultats);
    free(gardes);
    free(travaux);
    free(fils);
    fputs("Erreur : la mémoire est pleine.\n", stderr);
    exit(70);
  }

  pthread_attr_t attributs;
  pthread_attr_init(&attributs);
  pthread_attr_setstacksize(&attributs, 8u * 1024u * 1024u);

  size_t taille = (n + nb_fils - 1) / nb_fils;
  size_t lances = 0;
  for (size_t k = 0; k < nb_fils; k++) {
    size_t debut = k * taille;
    size_t fin = debut + taille;
    if (debut >= n) break;
    if (fin > n) fin = n;
    travaux[k].debut = debut;
    travaux[k].fin = fin;
    travaux[k].elements = l->elements;
    travaux[k].fonction = fn;
    travaux[k].est_filtre = est_filtre;
    travaux[k].resultats = resultats;
    travaux[k].gardes = gardes;
    travaux[k].ligne_appel = h_ligne;
    travaux[k].raison = H_RIEN_V;
    if (pthread_create(&fils[k], &attributs, h_fil_parallele, &travaux[k]) != 0) {
      /* En cas d'échec de création d'un fil, on traite la tranche sur le fil courant. */
      travaux[k].a_erreur = true;
      travaux[k].raison = h_texte_objet("impossible de créer un fil d'exécution parallèle.", strlen("impossible de créer un fil d'exécution parallèle."));
      break;
    }
    lances++;
  }
  pthread_attr_destroy(&attributs);

  for (size_t k = 0; k < lances; k++) pthread_join(fils[k], NULL);

  bool a_erreur = false;
  HValeur premiere_raison = H_RIEN_V;
  int premiere_ligne = h_ligne;
  for (size_t k = 0; k < nb_fils; k++) {
    if (travaux[k].a_erreur) {
      if (!a_erreur) {
        a_erreur = true;
        premiere_raison = travaux[k].raison;
        premiere_ligne = travaux[k].ligne_erreur;
        travaux[k].raison = H_RIEN_V;
      } else {
        h_lacher(travaux[k].raison);
        travaux[k].raison = H_RIEN_V;
      }
    }
  }
  free(travaux);
  free(fils);

  if (a_erreur) {
    if (resultats) {
      for (size_t i = 0; i < n; i++) h_lacher(resultats[i]);
      free(resultats);
    }
    free(gardes);
    if (premiere_ligne > 0) h_ligne = premiere_ligne;
    h_remonter(h_essai_courant, premiere_raison);
  }

  HValeur sortie;
  if (est_filtre) {
    size_t compte = 0;
    for (size_t i = 0; i < n; i++) if (gardes[i]) compte++;
    sortie = h_liste_vide(compte);
    HListe *s = h_l(sortie);
    for (size_t i = 0; i < n; i++) {
      if (gardes[i]) h_liste_pousser(s, l->elements[i]);
    }
    free(gardes);
  } else {
    sortie = h_liste_vide(n);
    HListe *s = h_l(sortie);
    for (size_t i = 0; i < n; i++) {
      h_liste_pousser(s, resultats[i]);
      h_lacher(resultats[i]);
    }
    free(resultats);
  }
  return sortie;
#endif
}

HValeur h_transformer_parallele(HValeur liste, HValeur fonction) {
  return h_executer_parallele(liste, fonction, false);
}

HValeur h_filtrer_parallele(HValeur liste, HValeur fonction) {
  return h_executer_parallele(liste, fonction, true);
}
`;
