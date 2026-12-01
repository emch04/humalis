/** Les parties et les succès locaux, à côté du programme C natif. */
export const C_PERSISTANCE = String.raw`
#if !defined(H_SANS_SYSTEME) && !defined(__wasi__) && !defined(H_CARTE)
#include <fcntl.h>
#ifdef __APPLE__
#include <mach-o/dyld.h>
#endif

static char h_dossier_parties[4096];
static HValeur h_titres_succes;
#ifdef H_FILS
static pthread_mutex_t h_verrou_succes = PTHREAD_MUTEX_INITIALIZER;
#define H_VERROU_SUCCES() pthread_mutex_lock(&h_verrou_succes)
#define H_LIBERER_SUCCES() pthread_mutex_unlock(&h_verrou_succes)
#else
#define H_VERROU_SUCCES() ((void)0)
#define H_LIBERER_SUCCES() ((void)0)
#endif

static void h_parties_debut(const char *programme) {
  char chemin[4096];
#ifdef __APPLE__
  uint32_t taille = sizeof chemin;
  if (_NSGetExecutablePath(chemin, &taille) == 0) programme = chemin;
#elif defined(__linux__)
  ssize_t taille = readlink("/proc/self/exe", chemin, sizeof chemin - 1);
  if (taille >= 0 && (size_t)taille < sizeof chemin - 1) {
    chemin[taille] = 0;
    programme = chemin;
  }
#endif
  const char *barre = strrchr(programme, '/');
  const char *nom = "sauvegardes";
  int ecrit;
  if (programme[0] == '/') {
    ecrit = snprintf(h_dossier_parties, sizeof h_dossier_parties, "%.*s/%s", (int)(barre - programme), programme, nom);
  } else {
    char courant[4096];
    if (!getcwd(courant, sizeof courant)) {
      h_dossier_parties[0] = 0;
      return;
    }
    ecrit = barre
      ? snprintf(h_dossier_parties, sizeof h_dossier_parties, "%s/%.*s/%s", courant, (int)(barre - programme), programme, nom)
      : snprintf(h_dossier_parties, sizeof h_dossier_parties, "%s/%s", courant, nom);
  }
  if (ecrit < 0 || (size_t)ecrit >= sizeof h_dossier_parties) h_dossier_parties[0] = 0;
}

static void h_parties_fin(void) {
  h_lacher(h_titres_succes);
  h_titres_succes = H_RIEN_V;
}

static HValeur h_cle_partie(const char *genre, HValeur nom) {
  char cle[90];
  snprintf(cle, sizeof cle, "%s-%s.json", genre, h_t(h_empreinte(nom))->car);
  return h_texte_utf8(cle, strlen(cle));
}

static bool h_chemin_partie(char *chemin, size_t taille, HValeur cle) {
  return h_dossier_parties[0] && (size_t)snprintf(chemin, taille, "%s/%s", h_dossier_parties, h_t(cle)->car) < taille;
}

static bool h_serialisable_partie(HValeur valeur) {
  if (h_est_nombre(valeur)) return isfinite(h_double(valeur));
  if (valeur.genre == H_TEXTE || valeur.genre == H_BOOLEEN) return true;
  if (valeur.genre == H_DICO) {
    HDico *fiche = h_d(valeur);
    for (size_t i = 0; i < fiche->nombre; i++) if (!h_serialisable_partie(fiche->valeurs[i])) return false;
    return true;
  }
  if (valeur.genre == H_LISTE) {
    HListe *liste = h_l(valeur);
    for (size_t i = 0; i < liste->nombre; i++) if (!h_serialisable_partie(liste->elements[i])) return false;
    return true;
  }
  return false;
}

static bool h_version_partie_valide(HValeur valeur) {
  if (!h_est_nombre(valeur)) return false;
  double version = h_double(valeur);
  return version >= 1 && version <= 9007199254740991.0 && trunc(version) == version;
}

static bool h_ecrire_partie_fichier(HValeur cle, HValeur valeur) {
  char chemin[4200], temporaire[4200];
  if (!h_chemin_partie(chemin, sizeof chemin, cle) ||
      (mkdir(h_dossier_parties, 0700) != 0 && errno != EEXIST)) return false;
  HValeur texte = h_en_json(valeur);
  HValeur somme = h_empreinte(texte);
  snprintf(temporaire, sizeof temporaire, "%s/.partie-XXXXXX", h_dossier_parties);
  int fd = mkstemp(temporaire);
  if (fd < 0) return false;
  FILE *flux = fdopen(fd, "wb");
  if (!flux) {
    close(fd);
    unlink(temporaire);
    return false;
  }
  HTexte *charge = h_t(texte);
  bool ok = fwrite(h_t(somme)->car, 1, 64, flux) == 64 && fputc('\n', flux) != EOF &&
    fwrite(charge->car, 1, charge->octets, flux) == charge->octets && fflush(flux) == 0 && fsync(fd) == 0;
  if (fclose(flux) != 0) ok = false;
  if (ok) ok = rename(temporaire, chemin) == 0;
  if (!ok) unlink(temporaire);
  else {
    int dossier = open(h_dossier_parties, O_RDONLY);
    if (dossier >= 0) {
      (void)fsync(dossier);
      close(dossier);
    }
  }
  return ok;
}

static HValeur h_champ_partie(HValeur valeur, const char *champ) {
  return h_valeur_dans(h_texte(champ), valeur);
}

static HValeur h_decoder_partie(HValeur texte) {
  HEssai essai;
  h_essai_entrer(&essai);
  if (setjmp(essai.saut) != 0) return H_RIEN_V;
  HValeur resultat = h_lire_json(texte);
  h_essai_sortir(&essai);
  return resultat;
}

static HValeur h_lire_partie_fichier(HValeur cle, bool partie, bool obligatoire) {
  char chemin[4200];
  FILE *flux = h_chemin_partie(chemin, sizeof chemin, cle) ? fopen(chemin, "rb") : NULL;
  int ouverture = errno;
  if (flux) {
    char entete[65], tampon[8192];
    bool entier = fread(entete, 1, sizeof entete, flux) == sizeof entete && entete[64] == '\n';
    HEcrit texte;
    h_ecrit_debut(&texte, 4096);
    if (entier) {
      size_t taille;
      while ((taille = fread(tampon, 1, sizeof tampon, flux)) > 0) h_ecrit(&texte, tampon, taille);
      entier = !ferror(flux);
    }
    fclose(flux);
    if (entier) {
      HValeur charge = h_ecrit_fin(&texte);
      if (memcmp(entete, h_t(h_empreinte(charge))->car, 64) == 0) {
        HValeur fiche = h_decoder_partie(charge);
        if (fiche.genre == H_DICO) {
          HValeur nom = h_champ_partie(fiche, "nom");
          bool nom_valide = nom.genre == H_TEXTE && h_egal(cle, h_cle_partie(partie ? "partie" : "succes", nom));
          if (nom_valide) {
            if (partie) {
              HValeur etat = h_champ_partie(fiche, "etat");
              if (h_champ_partie(fiche, "date").genre == H_TEXTE && h_version_partie_valide(h_champ_partie(fiche, "version")) &&
                  etat.genre == H_DICO && h_serialisable_partie(etat)) return fiche;
            } else if (h_champ_partie(fiche, "titre").genre == H_TEXTE &&
                       h_champ_partie(fiche, "description").genre == H_TEXTE) return fiche;
          }
        }
      }
    }
  }
  if (obligatoire) h_erreur("%s", !flux && ouverture == ENOENT ? "La partie est absente." : "La partie est illisible.");
  return H_RIEN_V;
}

void h_enregistrer_partie(HValeur etat, HValeur nom, HValeur version) {
  if (etat.genre != H_DICO || !h_serialisable_partie(etat)) h_erreur("La partie doit contenir une fiche sérialisable.");
  if (!h_version_partie_valide(version)) h_erreur("La version de la partie doit être un entier positif.");
  struct timespec instant;
  struct tm utc;
  char secondes[64], date[80];
  if (timespec_get(&instant, TIME_UTC) != TIME_UTC || !gmtime_r(&instant.tv_sec, &utc) ||
      !strftime(secondes, sizeof secondes, "%Y-%m-%dT%H:%M:%S", &utc)) h_erreur("Impossible de dater la partie.");
  snprintf(date, sizeof date, "%s.%03uZ", secondes, (unsigned)(instant.tv_nsec / 1000000));
  HChamp champs[] = {{"nom", nom}, {"date", h_texte_utf8(date, strlen(date))}, {"version", version}, {"etat", etat}};
  if (!h_ecrire_partie_fichier(h_cle_partie("partie", nom), h_fiche(4, champs))) h_erreur("Impossible d’écrire dans le stockage local.");
}

HValeur h_lire_partie(HValeur nom) {
  return h_champ_partie(h_lire_partie_fichier(h_cle_partie("partie", nom), true, true), "etat");
}
HValeur h_version_partie(HValeur nom) {
  return h_champ_partie(h_lire_partie_fichier(h_cle_partie("partie", nom), true, true), "version");
}
HValeur h_partie_existe(HValeur nom) {
  return h_booleen(h_lire_partie_fichier(h_cle_partie("partie", nom), true, false).genre != H_RIEN);
}
void h_supprimer_partie(HValeur nom) {
  char chemin[4200];
  if (!h_chemin_partie(chemin, sizeof chemin, h_cle_partie("partie", nom)) ||
      (unlink(chemin) != 0 && errno != ENOENT)) h_erreur("Impossible de supprimer la partie.");
}

static int h_comparer_parties(HValeur gauche, HValeur droite, const void *inutile) {
  (void)inutile;
  HTexte *g = h_t(h_champ_partie(gauche, "nom")), *d = h_t(h_champ_partie(droite, "nom"));
  int comparaison = memcmp(g->car, d->car, g->octets < d->octets ? g->octets : d->octets);
  return comparaison ? comparaison : (g->octets > d->octets) - (g->octets < d->octets);
}

static HValeur h_titre_succes(HValeur nom) {
  H_VERROU_SUCCES();
  HValeur titre = h_titres_succes.genre == H_DICO ? h_valeur_dans(nom, h_titres_succes) : H_RIEN_V;
  H_LIBERER_SUCCES();
  return titre;
}

static HValeur h_enumerer_parties(bool partie) {
  const char *prefixe = partie ? "partie-" : "succes-";
  HValeur cles = h_liste_vide(0), resultat = h_liste_vide(0);
  DIR *dossier = opendir(h_dossier_parties);
  if (!dossier) return resultat;
  struct dirent *entree;
  while ((entree = readdir(dossier)) != NULL) {
    const char *cle = entree->d_name;
    if (strlen(cle) == 76 && strncmp(cle, prefixe, 7) == 0 && strcmp(cle + 71, ".json") == 0)
      h_liste_pousser(h_l(cles), h_texte_utf8(cle, 76));
  }
  closedir(dossier);
  for (size_t i = 0; i < h_l(cles)->nombre; i++) {
    HCadre cadre = h_ouvrir();
    HValeur valeur = h_lire_partie_fichier(h_l(cles)->elements[i], partie, false);
    if (valeur.genre == H_DICO) {
      HValeur nom = h_champ_partie(valeur, "nom");
      if (partie) {
        HChamp champs[] = {{"nom", nom}, {"date", h_champ_partie(valeur, "date")}, {"version", h_champ_partie(valeur, "version")}};
        valeur = h_fiche(3, champs);
      } else {
        HValeur titre = h_titre_succes(nom);
        if (titre.genre != H_RIEN) valeur = titre;
      }
      h_liste_pousser(h_l(resultat), valeur);
    }
    h_fermer_rien(cadre);
  }
  h_trier_valeurs(h_l(resultat)->elements, h_l(resultat)->nombre, h_comparer_parties, NULL);
  return resultat;
}

HValeur h_parties_sauvegardees(void) { return h_enumerer_parties(true); }

void h_declarer_succes(HValeur nom, HValeur titre, HValeur description) {
  HChamp champs[] = {{"nom", nom}, {"titre", titre}, {"description", description}};
  HValeur fiche = h_fiche(3, champs);
  H_VERROU_SUCCES();
  if (h_titres_succes.genre == H_RIEN) {
    h_titres_succes = h_dico_vide(0);
    h_garder(h_titres_succes);
  }
  h_dico_poser(h_d(h_titres_succes), h_t(nom), fiche);
  H_LIBERER_SUCCES();
}

HValeur h_succes_est_debloque(HValeur nom) {
  return h_booleen(h_lire_partie_fichier(h_cle_partie("succes", nom), false, false).genre != H_RIEN);
}
void h_debloquer_succes(HValeur nom) {
  if (h_succes_est_debloque(nom).v.b) return;
  HValeur fiche = h_titre_succes(nom);
  if (fiche.genre == H_RIEN) {
    HChamp champs[] = {{"nom", nom}, {"titre", nom}, {"description", h_texte("")}};
    fiche = h_fiche(3, champs);
  }
  if (!h_ecrire_partie_fichier(h_cle_partie("succes", nom), fiche)) h_erreur("Impossible d’écrire dans le stockage local.");
}
HValeur h_succes_debloques(void) { return h_enumerer_parties(false); }
#endif
`;
