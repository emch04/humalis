/** Les descripteurs sans suivi de liens sur macOS et les offsets de fichiers sur 64 bits. */
export const C_ARCHIVES_EN_TETE = `#if defined(__APPLE__) && !defined(_DARWIN_C_SOURCE)
#define _DARWIN_C_SOURCE 1
#endif
#if !defined(_FILE_OFFSET_BITS)
#define _FILE_OFFSET_BITS 64
#endif

`;

/** Les archives du programme C natif, avec zlib pour deflate et gzip. */
export const C_ARCHIVES = String.raw`
#include <fcntl.h>
#include <zlib.h>

#define H_ZIP_ENTREES 100000u
#define H_ZIP_REPERTOIRE (64u * 1024u * 1024u)
#define H_ZIP_ENTREE (50u * 1024u * 1024u)
#define H_ZIP_COMPRESSE (H_ZIP_ENTREE + 65536u)
#define H_ZIP_TOTAL (UINT64_C(8) * 1024u * 1024u * 1024u)
#define H_ZIP_RAPPORT 200u

typedef struct {
  const char *nom;
  char *chemin;
  const unsigned char *brut;
  size_t longueur;
  uint64_t position, taille, compresse;
  uint32_t crc;
  uint16_t methode, drapeaux, jour, heure;
  bool dossier;
} HEntreeZip;

typedef struct {
  const char *nom;
  FILE *archive, *source, *sortie;
  int racine, courant, ligne, temp_parent, temp_dir;
  char *temporaire, *temp_nom;
  DIR *dossiers[256];
  size_t profondeur;
  HEntreeZip *entrees;
  size_t nombre;
  uint64_t taille, centrale;
} HZip;

static HZip h_zip_contexte(const char *nom) {
  return (HZip){ .nom = nom, .racine = -1, .courant = -1, .temp_parent = -1, .temp_dir = -1, .ligne = h_ligne };
}

static void h_zip_supprimer_arbre(int parent, const char *nom) {
  int fd = openat(parent, nom, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_NONBLOCK);
  if (fd >= 0) {
    DIR *d = fdopendir(fd);
    if (d) {
      struct dirent *ent;
      while ((ent = readdir(d)) != NULL) {
        if (strcmp(ent->d_name, ".") == 0 || strcmp(ent->d_name, "..") == 0) continue;
        struct stat st;
        if (fstatat(fd, ent->d_name, &st, AT_SYMLINK_NOFOLLOW) == 0 && S_ISDIR(st.st_mode)) {
          h_zip_supprimer_arbre(fd, ent->d_name);
        } else {
          unlinkat(fd, ent->d_name, 0);
        }
      }
      closedir(d);
    } else close(fd);
    unlinkat(parent, nom, AT_REMOVEDIR);
  }
}

static void h_zip_fermer(HZip *z) {
  if (z->archive) fclose(z->archive);
  if (z->source) fclose(z->source);
  if (z->sortie) fclose(z->sortie);
  if (z->courant >= 0) close(z->courant);
  if (z->temp_dir >= 0) close(z->temp_dir);
  if (z->racine >= 0) close(z->racine);
  if (z->temp_parent >= 0) {
    if (z->temp_nom) h_zip_supprimer_arbre(z->temp_parent, z->temp_nom);
    close(z->temp_parent);
  }
  while (z->profondeur) closedir(z->dossiers[--z->profondeur]);
  if (z->temporaire) unlink(z->temporaire);
}

static H_SANS_RETOUR void h_zip_refus(HZip *z, const char *nom, const char *raison) {
  h_zip_fermer(z);
  h_ligne = z->ligne;
  if (nom && *nom) h_erreur("Ligne %d : archive « %s », entrée « %s » : %s.", h_ligne, z->nom, nom, raison);
  h_erreur("Ligne %d : archive « %s » : %s.", h_ligne, z->nom, raison);
}

static uint16_t h_zip_u16(const unsigned char *p) {
  return (uint16_t)((uint16_t)p[0] | ((uint16_t)p[1] << 8));
}

static uint32_t h_zip_u32(const unsigned char *p) {
  return (uint32_t)h_zip_u16(p) | ((uint32_t)h_zip_u16(p + 2) << 16);
}

static uint64_t h_zip_u64(const unsigned char *p) {
  return (uint64_t)h_zip_u32(p) | ((uint64_t)h_zip_u32(p + 4) << 32);
}

static void h_zip_put16(unsigned char *p, uint16_t v) {
  p[0] = (unsigned char)v;
  p[1] = (unsigned char)(v >> 8);
}

static void h_zip_put32(unsigned char *p, uint32_t v) {
  h_zip_put16(p, (uint16_t)v);
  h_zip_put16(p + 2, (uint16_t)(v >> 16));
}

static void h_zip_put64(unsigned char *p, uint64_t v) {
  h_zip_put32(p, (uint32_t)v);
  h_zip_put32(p + 4, (uint32_t)(v >> 32));
}

static char *h_zip_chaine(const void *p, size_t n) {
  char *s = h_bloc(n + 1);
  memcpy(s, p, n);
  s[n] = '\0';
  return s;
}

static const char *h_zip_chemin(HValeur v) {
  HTexte *t = h_t(h_en_texte(v));
  if (strlen(t->car) != t->octets || t->octets == 0) h_erreur("Ligne %d : le chemin de l’archive est vide ou invalide.", h_ligne);
  return t->car;
}

static void h_zip_lire(HZip *z, uint64_t place, void *sortie, size_t n, const char *nom) {
  if (place > z->taille || n > z->taille - place ||
      fseeko(z->archive, (off_t)place, SEEK_SET) != 0 ||
      fread(sortie, 1, n, z->archive) != n) {
    h_zip_refus(z, nom, "lecture ZIP incomplète ou position hors de l’archive");
  }
}

static const uint16_t h_zip_cp437[128] = {
  0x00c7,0x00fc,0x00e9,0x00e2,0x00e4,0x00e0,0x00e5,0x00e7,0x00ea,0x00eb,0x00e8,0x00ef,0x00ee,0x00ec,0x00c4,0x00c5,
  0x00c9,0x00e6,0x00c6,0x00f4,0x00f6,0x00f2,0x00fb,0x00f9,0x00ff,0x00d6,0x00dc,0x00a2,0x00a3,0x00a5,0x20a7,0x0192,
  0x00e1,0x00ed,0x00f3,0x00fa,0x00f1,0x00d1,0x00aa,0x00ba,0x00bf,0x2310,0x00ac,0x00bd,0x00bc,0x00a1,0x00ab,0x00bb,
  0x2591,0x2592,0x2593,0x2502,0x2524,0x2561,0x2562,0x2556,0x2555,0x2563,0x2551,0x2557,0x255d,0x255c,0x255b,0x2510,
  0x2514,0x2534,0x252c,0x251c,0x2500,0x253c,0x255e,0x255f,0x255a,0x2554,0x2569,0x2566,0x2560,0x2550,0x256c,0x2567,
  0x2568,0x2564,0x2565,0x2559,0x2558,0x2552,0x2553,0x256b,0x256a,0x2518,0x250c,0x2588,0x2584,0x258c,0x2590,0x2580,
  0x03b1,0x00df,0x0393,0x03c0,0x03a3,0x03c3,0x00b5,0x03c4,0x03a6,0x0398,0x03a9,0x03b4,0x221e,0x03c6,0x03b5,0x2229,
  0x2261,0x00b1,0x2265,0x2264,0x2320,0x2321,0x00f7,0x2248,0x00b0,0x2219,0x00b7,0x221a,0x207f,0x00b2,0x25a0,0x00a0
};

static const char *h_zip_decoder_nom(HZip *z, const unsigned char *brut, size_t n, uint16_t drapeaux) {
  if (memchr(brut, 0, n)) h_zip_refus(z, h_zip_chaine(brut, n), "caractère nul dans le chemin ZIP");
  if (h_utf8_valide(brut, n)) return h_zip_chaine(brut, n);
  if (drapeaux & 0x800u) h_zip_refus(z, h_zip_chaine(brut, n), "nom UTF-8 illisible");
  char *sortie = h_bloc(3 * n + 1);
  size_t ecrits = 0;
  for (size_t i = 0; i < n; i++) {
    ecrits += h_utf8_ecrire(brut[i] < 128 ? brut[i] : h_zip_cp437[brut[i] - 128], sortie + ecrits);
  }
  sortie[ecrits] = '\0';
  return sortie;
}

static bool h_zip_separateur(char c) { return c == '/' || c == '\\'; }

static char *h_zip_normaliser(HZip *z, const char *nom) {
  size_t n = strlen(nom);
  if (h_zip_separateur(nom[0])) h_zip_refus(z, nom, "chemin absolu interdit");
  char *sortie = h_bloc(n + 1);
  size_t existe = 0;
  for (size_t i = 0; i < n;) {
    size_t debut = i;
    for (; i < n && !h_zip_separateur(nom[i]); i++) {
      if ((unsigned char)nom[i] < 32 || nom[i] == ':') h_zip_refus(z, nom, "chemin interdit dans une archive");
    }
    size_t longueur = i - debut;
    if (longueur == 2 && memcmp(nom + debut, "..", 2) == 0) h_zip_refus(z, nom, "chemin interdit dans une archive");
    if (longueur && !(longueur == 1 && nom[debut] == '.')) {
      if (existe) sortie[existe++] = '/';
      memcpy(sortie + existe, nom + debut, longueur);
      existe += longueur;
    }
    if (i < n) i++;
  }
  if (!existe && (!n || !h_zip_separateur(nom[n - 1]))) h_zip_refus(z, nom, "chemin vide dans une archive");
  sortie[existe] = '\0';
  return sortie;
}

static uint64_t h_zip_champ64(HZip *z, const char *nom, const unsigned char **p, const unsigned char *fin, size_t n) {
  if ((size_t)(fin - *p) < n) h_zip_refus(z, nom, "champ ZIP64 tronqué");
  uint64_t valeur = n == 8 ? h_zip_u64(*p) : h_zip_u32(*p);
  if (valeur > UINT64_C(9007199254740991)) h_zip_refus(z, nom, "valeur ZIP64 trop grande");
  *p += n;
  return valeur;
}

static void h_zip_entree64(HZip *z, HEntreeZip *e, uint64_t *disque, const unsigned char *p, const unsigned char *fin) {
  while ((size_t)(fin - p) >= 4) {
    size_t n = h_zip_u16(p + 2);
    if ((size_t)(fin - p) < 4 + n) h_zip_refus(z, e->nom, "champ supplémentaire ZIP tronqué");
    if (h_zip_u16(p) == 1) {
      p += 4;
      fin = p + n;
      if (e->taille == UINT32_MAX) e->taille = h_zip_champ64(z, e->nom, &p, fin, 8);
      if (e->compresse == UINT32_MAX) e->compresse = h_zip_champ64(z, e->nom, &p, fin, 8);
      if (e->position == UINT32_MAX) e->position = h_zip_champ64(z, e->nom, &p, fin, 8);
      if (*disque == UINT16_MAX) *disque = h_zip_champ64(z, e->nom, &p, fin, 4);
      return;
    }
    p += 4 + n;
  }
  h_zip_refus(z, e->nom, "champ ZIP64 absent");
}

static int h_zip_par_chemin(const void *a, const void *b) {
  const HEntreeZip *const *g = a, *const *d = b;
  return strcmp((*g)->chemin, (*d)->chemin);
}

static HEntreeZip **h_zip_index(HZip *z) {
  HEntreeZip **trie = h_bloc((z->nombre + 1) * sizeof *trie);
  for (size_t i = 0; i < z->nombre; i++) trie[i] = &z->entrees[i];
  qsort(trie, z->nombre, sizeof *trie, h_zip_par_chemin);
  for (size_t i = 1; i < z->nombre; i++) {
    if (strcmp(trie[i - 1]->chemin, trie[i]->chemin) == 0) h_zip_refus(z, trie[i]->nom, "nom d’entrée en double");
  }
  return trie;
}

static void h_zip_ouvrir(HZip *z) {
  int fd = open(z->nom, O_RDONLY | O_NONBLOCK);
  if (fd < 0) h_zip_refus(z, NULL, "archive introuvable ou illisible");
  struct stat st;
  if (fstat(fd, &st) != 0 || !S_ISREG(st.st_mode) || st.st_size < 22) {
    close(fd);
    h_zip_refus(z, NULL, "archive ZIP incomplète ou fichier non ordinaire");
  }
  z->archive = fdopen(fd, "rb");
  if (!z->archive) {
    close(fd);
    h_zip_refus(z, NULL, "archive illisible");
  }
  z->taille = (uint64_t)st.st_size;
  size_t n = z->taille < 22u + UINT16_MAX ? (size_t)z->taille : 22u + UINT16_MAX;
  unsigned char *queue = h_bloc(n);
  h_zip_lire(z, z->taille - n, queue, n, NULL);
  size_t fin = n - 22;
  while (h_zip_u32(queue + fin) != 0x06054b50u || fin + 22 + h_zip_u16(queue + fin + 20) != n) {
    if (!fin) h_zip_refus(z, NULL, "fin du répertoire ZIP introuvable");
    fin--;
  }
  const unsigned char *p = queue + fin;
  uint64_t borne = z->taille - n + fin;
  uint64_t nombre = h_zip_u16(p + 10), longueur = h_zip_u32(p + 12);
  z->centrale = h_zip_u32(p + 16);
  if (h_zip_u16(p + 4) || h_zip_u16(p + 6) || h_zip_u16(p + 8) != nombre) {
    h_zip_refus(z, NULL, "archive ZIP répartie sur plusieurs fichiers ou nombre d’entrées incohérent");
  }
  bool bornes64 = longueur == UINT32_MAX || z->centrale == UINT32_MAX;
  unsigned char loc[20] = {0};
  if ((bornes64 || nombre == UINT16_MAX) && borne >= sizeof loc) {
    h_zip_lire(z, borne - sizeof loc, loc, sizeof loc, NULL);
  }
  if (h_zip_u32(loc) == 0x07064b50u) {
    unsigned char fin64[56];
    uint64_t pos = h_zip_u64(loc + 8);
    if (borne < sizeof loc + sizeof fin64 || h_zip_u32(loc + 4) || h_zip_u32(loc + 16) != 1 ||
        pos > borne - sizeof loc - sizeof fin64) h_zip_refus(z, NULL, "localisateur ZIP64 incohérent");
    h_zip_lire(z, pos, fin64, sizeof fin64, NULL);
    uint64_t nombre64 = h_zip_u64(fin64 + 32), longueur64 = h_zip_u64(fin64 + 40), debut64 = h_zip_u64(fin64 + 48);
    if (h_zip_u32(fin64) != 0x06064b50u || h_zip_u64(fin64 + 4) != borne - sizeof loc - pos - 12 ||
        h_zip_u32(fin64 + 16) || h_zip_u32(fin64 + 20) || nombre64 != h_zip_u64(fin64 + 24) ||
        (nombre != UINT16_MAX && nombre != nombre64) ||
        (longueur != UINT32_MAX && longueur != longueur64) ||
        (z->centrale != UINT32_MAX && z->centrale != debut64)) {
      h_zip_refus(z, NULL, "fin du répertoire ZIP64 incohérente");
    }
    nombre = nombre64;
    longueur = longueur64;
    z->centrale = debut64;
    borne = pos;
  } else if (bornes64) {
    h_zip_refus(z, NULL, "localisateur ZIP64 absent");
  }
  if (nombre > H_ZIP_ENTREES) h_zip_refus(z, NULL, "trop d’entrées dans l’archive ZIP (maximum : 100 000)");
  if (longueur > H_ZIP_REPERTOIRE) h_zip_refus(z, NULL, "répertoire ZIP trop grand");
  if (longueur < nombre * 46 || z->centrale > borne || longueur > borne - z->centrale) {
    h_zip_refus(z, NULL, "répertoire ZIP hors de l’archive");
  }
  unsigned char *repertoire = h_bloc((size_t)longueur + 1);
  h_zip_lire(z, z->centrale, repertoire, (size_t)longueur, NULL);
  z->entrees = h_bloc(((size_t)nombre + 1) * sizeof *z->entrees);
  p = repertoire;
  const unsigned char *fin_repertoire = repertoire + longueur;
  uint64_t total = 0;
  for (size_t i = 0; i < nombre; i++) {
    size_t restant = (size_t)(fin_repertoire - p);
    if (restant < 46 || h_zip_u32(p) != 0x02014b50u) h_zip_refus(z, NULL, "entrée du répertoire ZIP incomplète");
    HEntreeZip e = {
      .brut = p + 46, .longueur = h_zip_u16(p + 28),
      .position = h_zip_u32(p + 42), .taille = h_zip_u32(p + 24), .compresse = h_zip_u32(p + 20),
      .crc = h_zip_u32(p + 16), .methode = h_zip_u16(p + 10), .drapeaux = h_zip_u16(p + 8),
      .jour = h_zip_u16(p + 14), .heure = h_zip_u16(p + 12)
    };
    if (restant < 46 + e.longueur) h_zip_refus(z, NULL, "nom d’une entrée ZIP incomplet");
    const char *lu = h_zip_decoder_nom(z, e.brut, e.longueur, e.drapeaux);
    e.nom = lu;
    size_t extra = h_zip_u16(p + 30), suite = 46 + e.longueur + extra + h_zip_u16(p + 32);
    if (suite > restant) h_zip_refus(z, lu, "entrée du répertoire ZIP incomplète");
    e.chemin = h_zip_normaliser(z, lu);
    if (e.drapeaux & 0x2041u) h_zip_refus(z, lu, "entrée chiffrée, ce ZIP ne peut pas être lu");
    uint32_t attributs = h_zip_u32(p + 38);
    uint32_t mode = (attributs >> 16) & 0170000u;
    size_t lisibles = strlen(lu), chemin = strlen(e.chemin);
    bool se_termine = lisibles && h_zip_separateur(lu[lisibles - 1]);
    e.dossier = se_termine || (attributs & 16u) || mode == 0040000u;
    uint64_t disque = h_zip_u16(p + 34);
    if (e.position == UINT32_MAX || e.taille == UINT32_MAX || e.compresse == UINT32_MAX || disque == UINT16_MAX) {
      h_zip_entree64(z, &e, &disque, e.brut + e.longueur, e.brut + e.longueur + extra);
    }
    p += suite;
    if (disque) h_zip_refus(z, lu, "entrée située dans un autre fichier ZIP");
    if (mode == 0120000u || !chemin) continue;
    if (e.methode != 0 && e.methode != 8) h_zip_refus(z, lu, "méthode de compression ZIP inconnue");
    if (e.taille > H_ZIP_ENTREE || e.taille > H_ZIP_TOTAL - total) h_zip_refus(z, lu, "taille décompressée trop grande");
    if (e.compresse > H_ZIP_COMPRESSE) h_zip_refus(z, lu, "taille compressée trop grande");
    if (e.methode == 0 && e.compresse != e.taille) h_zip_refus(z, lu, "taille stockée incohérente");
    if (e.methode == 8 && (!e.compresse || e.taille > H_ZIP_RAPPORT * e.compresse)) h_zip_refus(z, lu, "rapport de compression trop grand");
    if (e.dossier && e.taille) h_zip_refus(z, lu, "taille de dossier incohérente");
    if (z->centrale < 30 || e.position > z->centrale - 30 || e.compresse > z->centrale - 30 - e.position) {
      h_zip_refus(z, lu, "entrée hors de l’archive");
    }
    if (se_termine) {
      char *nom = h_bloc(chemin + 2);
      memcpy(nom, e.chemin, chemin);
      memcpy(nom + chemin, "/", 2);
      e.nom = nom;
    } else e.nom = e.chemin;
    z->entrees[z->nombre++] = e;
    total += e.taille;
  }
  if (p != fin_repertoire && ((size_t)(fin_repertoire - p) < 6 || h_zip_u32(p) != 0x05054b50u ||
      (size_t)(fin_repertoire - p) != 6u + h_zip_u16(p + 4))) h_zip_refus(z, NULL, "taille du répertoire ZIP incohérente");
  h_zip_index(z);
}

static unsigned char *h_zip_donnees(HZip *z, const HEntreeZip *e) {
  unsigned char local[30];
  h_zip_lire(z, e->position, local, sizeof local, e->nom);
  if (h_zip_u32(local) != 0x04034b50u) h_zip_refus(z, e->nom, "en-tête ZIP local absent");
  uint16_t longueur = h_zip_u16(local + 26);
  uint64_t debut = e->position + sizeof local + longueur + h_zip_u16(local + 28);
  if (debut > z->centrale || e->compresse > z->centrale - debut) h_zip_refus(z, e->nom, "données locales hors de l’archive");
  if (h_zip_u16(local + 6) != e->drapeaux || h_zip_u16(local + 8) != e->methode) {
    h_zip_refus(z, e->nom, "drapeaux ou méthode de l’en-tête local incohérents");
  }
  unsigned char *nom = h_bloc((size_t)longueur + 1);
  h_zip_lire(z, e->position + sizeof local, nom, longueur, e->nom);
  if (longueur != e->longueur || memcmp(nom, e->brut, longueur)) h_zip_refus(z, e->nom, "nom local incohérent");
  unsigned char *entree = h_bloc((size_t)e->compresse + 1);
  h_zip_lire(z, debut, entree, (size_t)e->compresse, e->nom);
  unsigned char *sortie = entree;
  if (e->methode == 8) {
    sortie = h_bloc((size_t)e->taille + 1);
    z_stream flux = {0};
    flux.next_in = entree;
    flux.avail_in = (uInt)e->compresse;
    flux.next_out = sortie;
    flux.avail_out = (uInt)e->taille + 1;
    if (inflateInit2(&flux, -MAX_WBITS) != Z_OK) h_zip_refus(z, e->nom, "initialisation deflate impossible");
    int etat = inflate(&flux, Z_FINISH);
    inflateEnd(&flux);
    if (etat != Z_STREAM_END || flux.total_out != e->taille || flux.avail_in != 0) {
      h_zip_refus(z, e->nom, "données deflate ou taille décompressée incohérentes");
    }
  }
  if (crc32(0, sortie, (uInt)e->taille) != e->crc) h_zip_refus(z, e->nom, "contrôle CRC incorrect");
  return sortie;
}

static HValeur h_zip_date(const HEntreeZip *e) {
  int mois = (e->jour >> 5) & 15, jour = e->jour & 31;
  int64_t jours = h_jours_depuis_1970(1980 + (e->jour >> 9), 1, 1);
  if (mois) jours = h_jours_depuis_1970(1980 + (e->jour >> 9) + (mois - 1) / 12, 1 + (mois - 1) % 12, 1);
  jours += jour ? jour - 1 : 0;
  int secondes = (e->heure >> 11) * 3600 + ((e->heure >> 5) & 63) * 60 + (e->heure & 31) * 2;
  int64_t annee, mois_normalise, jour_normalise;
  h_date_de_jours(jours + secondes / 86400, &annee, &mois_normalise, &jour_normalise);
  secondes %= 86400;
  char date[32];
  snprintf(date, sizeof date, "%04d-%02d-%02dT%02d:%02d:%02d.000Z",
    (int)annee, (int)mois_normalise, (int)jour_normalise, secondes / 3600, secondes / 60 % 60, secondes % 60);
  return h_texte_n(date, strlen(date));
}

HValeur h_lire_archive(HValeur archive) {
  HZip z = h_zip_contexte(h_zip_chemin(archive));
  h_zip_ouvrir(&z);
  h_zip_fermer(&z);
  HValeur *elements = h_bloc((z.nombre + 1) * sizeof *elements);
  for (size_t i = 0; i < z.nombre; i++) {
    const HEntreeZip *e = &z.entrees[i];
    HChamp champs[] = {
      { "nom", h_texte_n(e->nom, strlen(e->nom)) }, { "taille", h_entier((int64_t)e->taille) },
      { "tailleCompressee", h_entier((int64_t)e->compresse) }, { "dossier", h_booleen(e->dossier) },
      { "modifieLe", h_zip_date(e) }
    };
    elements[i] = h_fiche(sizeof champs / sizeof *champs, champs);
  }
  return h_liste(z.nombre, elements);
}

HValeur h_lire_fichier_archive(HValeur membre, HValeur archive, bool binaire) {
  const char *choix = h_zip_chemin(membre);
  HZip z = h_zip_contexte(h_zip_chemin(archive));
  char *chemin = h_zip_normaliser(&z, choix);
  h_zip_ouvrir(&z);
  if (h_zip_separateur(choix[strlen(choix) - 1])) h_zip_refus(&z, choix, "fichier introuvable");
  for (size_t i = 0; i < z.nombre; i++) {
    const HEntreeZip *e = &z.entrees[i];
    if (e->dossier || strcmp(e->chemin, chemin)) continue;
    unsigned char *lu = h_zip_donnees(&z, e);
    h_zip_fermer(&z);
    return binaire ? h_octets_n((const char *)lu, (size_t)e->taille) : h_texte_utf8((const char *)lu, (size_t)e->taille);
  }
  h_zip_refus(&z, choix, "fichier introuvable");
}

/* zlib reçoit des longueurs déjà bornées par l’appelant. */
static unsigned char *h_zip_deflate(HZip *z, const char *nom, unsigned char *source, size_t n, int niveau, int fenetre, size_t *taille) {
  z_stream flux = {0};
  size_t limite = (size_t)compressBound((uLong)n) + 32;
  unsigned char *sortie = h_bloc(limite);
  if (deflateInit2(&flux, niveau, Z_DEFLATED, fenetre, 8, Z_DEFAULT_STRATEGY) != Z_OK) {
    h_zip_refus(z, nom, "initialisation de la compression impossible");
  }
  flux.next_in = source;
  flux.avail_in = (uInt)n;
  flux.next_out = sortie;
  flux.avail_out = (uInt)limite;
  int etat = deflate(&flux, Z_FINISH);
  *taille = (size_t)flux.total_out;
  deflateEnd(&flux);
  if (etat != Z_STREAM_END) h_zip_refus(z, nom, "compression interrompue");
  return sortie;
}

HValeur h_compresser_octets(HValeur octets, HValeur ligne) {
  HZip z = h_zip_contexte("gzip");
  z.ligne = (int)h_en_double(ligne);
  if (octets.genre != H_OCTETS) h_zip_refus(&z, NULL, "des octets étaient attendus");
  HOctets *entree = h_o(octets);
  if (entree->nombre > H_ZIP_ENTREE) h_zip_refus(&z, NULL, "trop d’octets à compresser");
  size_t taille;
  unsigned char *sortie = h_zip_deflate(&z, NULL, entree->donnees, entree->nombre, Z_DEFAULT_COMPRESSION, MAX_WBITS + 16, &taille);
  if (entree->nombre > (uint64_t)H_ZIP_RAPPORT * taille) {
    sortie = h_zip_deflate(&z, NULL, entree->donnees, entree->nombre, Z_NO_COMPRESSION, MAX_WBITS + 16, &taille);
  }
  return h_octets_n((const char *)sortie, taille);
}

HValeur h_decompresser_octets(HValeur octets, HValeur ligne) {
  HZip z = h_zip_contexte("gzip");
  z.ligne = (int)h_en_double(ligne);
  if (octets.genre != H_OCTETS) h_zip_refus(&z, NULL, "des octets étaient attendus");
  HOctets *entree = h_o(octets);
  if (entree->nombre > H_ZIP_COMPRESSE) h_zip_refus(&z, NULL, "trop d’octets gzip");
  uint64_t rapport = (uint64_t)H_ZIP_RAPPORT * entree->nombre;
  size_t limite = rapport < H_ZIP_ENTREE ? (size_t)rapport : H_ZIP_ENTREE;
  HEcrit e;
  h_ecrit_debut(&e, 4096);
  z_stream flux = {0};
  if (inflateInit2(&flux, MAX_WBITS + 16) != Z_OK) h_zip_refus(&z, NULL, "initialisation gzip impossible");
  flux.next_in = entree->donnees;
  flux.avail_in = (uInt)entree->nombre;
  unsigned char tampon[16384];
  for (;;) {
    flux.next_out = tampon;
    flux.avail_out = sizeof tampon;
    int etat = inflate(&flux, Z_NO_FLUSH);
    size_t lus = sizeof tampon - flux.avail_out;
    if (lus > limite - e.n) {
      inflateEnd(&flux);
      h_zip_refus(&z, NULL, limite == H_ZIP_ENTREE ? "taille décompressée trop grande" : "rapport de compression trop grand");
    }
    h_ecrit(&e, (const char *)tampon, lus);
    if (etat == Z_STREAM_END) {
      if (!flux.avail_in) break;
      unsigned char *reste = flux.next_in;
      uInt n = flux.avail_in;
      if (reste[0] == 0) {
        while (n && *reste == 0) { n--; reste++; }
        if (!n) break;
      }
      etat = inflateReset2(&flux, MAX_WBITS + 16);
      flux.next_in = reste;
      flux.avail_in = n;
    }
    if (etat != Z_OK) {
      inflateEnd(&flux);
      h_zip_refus(&z, NULL, "données gzip invalides ou incomplètes");
    }
  }
  inflateEnd(&flux);
  return h_octets_n(e.bloc->memoire, e.n);
}

/** Chaque composante de sortie est ouverte par rapport à un dossier déjà ouvert ; un lien n’est jamais suivi. */
static char *h_zip_parent(HZip *z, const HEntreeZip *e, bool creer) {
  char *chemin = h_zip_chaine(e->chemin, strlen(e->chemin));
  z->courant = dup(z->racine);
  if (z->courant < 0) h_zip_refus(z, e->nom, "dossier de sortie inaccessible");
  for (char *partie = chemin, *barre; (barre = strchr(partie, '/')); partie = barre + 1) {
    *barre = '\0';
    if (creer && mkdirat(z->courant, partie, 0777) < 0 && errno != EEXIST) {
      h_zip_refus(z, e->nom, "création du dossier de sortie impossible");
    }
    int suivant = openat(z->courant, partie, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_NONBLOCK);
    int erreur = errno;
    close(z->courant);
    z->courant = suivant;
    if (suivant < 0) {
      if (!creer && erreur == ENOENT) return NULL;
      h_zip_refus(z, e->nom, "dossier de sortie invalide, en conflit ou lien symbolique");
    }
    chemin = barre + 1;
  }
  return chemin;
}

static void h_zip_verifier_sortie(HZip *z, const HEntreeZip *e) {
  char *nom = h_zip_parent(z, e, false);
  if (!nom) return;
  struct stat st;
  if (fstatat(z->courant, nom, &st, AT_SYMLINK_NOFOLLOW) == 0) {
    if (S_ISLNK(st.st_mode)) h_zip_refus(z, e->nom, "lien symbolique dans le chemin de sortie");
    if (!e->dossier || !S_ISDIR(st.st_mode)) h_zip_refus(z, e->nom, "un fichier existe déjà dans le chemin de sortie");
  } else if (errno != ENOENT) {
    h_zip_refus(z, e->nom, "impossible de vérifier le chemin de sortie");
  }
  close(z->courant);
  z->courant = -1;
}

static int h_zip_par_chemin_casse(const void *a, const void *b) {
  const char *g = (*(const HEntreeZip *const *)a)->chemin;
  const char *d = (*(const HEntreeZip *const *)b)->chemin;
  for (; *g && *d; g++, d++) {
    unsigned char cg = (unsigned char)*g, cd = (unsigned char)*d;
    if (cg >= 'A' && cg <= 'Z') cg = (unsigned char)(cg - 'A' + 'a');
    if (cd >= 'A' && cd <= 'Z') cd = (unsigned char)(cd - 'A' + 'a');
    if (cg != cd) return cg < cd ? -1 : 1;
  }
  return *g == *d ? 0 : (*g ? 1 : -1);
}

static bool h_zip_egal_casse(const char *a, const char *b) {
  for (; *a && *b; a++, b++) {
    unsigned char ca = (unsigned char)*a, cb = (unsigned char)*b;
    if (ca >= 'A' && ca <= 'Z') ca = (unsigned char)(ca - 'A' + 'a');
    if (cb >= 'A' && cb <= 'Z') cb = (unsigned char)(cb - 'A' + 'a');
    if (ca != cb) return false;
  }
  return *a == *b;
}

static bool h_zip_est_lien_racine_macos(bool absolu, size_t niveau, const char *partie) {
#ifdef __APPLE__
  return absolu && niveau == 0 && (strcmp(partie, "var") == 0 || strcmp(partie, "tmp") == 0 || strcmp(partie, "etc") == 0);
#else
  (void)absolu; (void)niveau; (void)partie;
  return false;
#endif
}

static int h_zip_ouvrir_dossier_sur(HZip *z, const char *chemin_brut, bool creer, const char *libelle) {
  const int lecture = O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_NONBLOCK;
  size_t len = strlen(chemin_brut);
  bool absolu = chemin_brut[0] == '/';
  char *copie = h_zip_chaine(chemin_brut, len);
  char *prefixe = h_bloc(len + 4);
  char *dernier_existant = h_zip_chaine(absolu ? "/" : ".", 1);
  prefixe[0] = '\0';
  if (absolu) strcpy(prefixe, "/");
  char *reste_manquant = NULL;
  size_t niveau = 0;
  char *p = copie;
  while (*p) {
    while (*p == '/') p++;
    if (!*p) break;
    char *sep = strchr(p, '/');
    if (sep) *sep = '\0';
    if (strcmp(p, "..") == 0) h_zip_refus(z, libelle, "chemin relatif « .. » interdit pour le dossier de sortie");
    if (strcmp(p, ".") != 0) {
      size_t plen = strlen(prefixe);
      if (plen > 0 && prefixe[plen - 1] != '/') strcat(prefixe, "/");
      strcat(prefixe, p);
      struct stat st;
      if (lstat(prefixe, &st) == 0) {
        if (S_ISLNK(st.st_mode) && !h_zip_est_lien_racine_macos(absolu, niveau, p)) {
          h_zip_refus(z, libelle, "lien symbolique interdit dans le chemin de sortie");
        }
        if (!S_ISDIR(st.st_mode) && !S_ISLNK(st.st_mode)) {
          h_zip_refus(z, libelle, "un dossier était attendu dans le chemin de sortie");
        }
        dernier_existant = h_zip_chaine(prefixe, strlen(prefixe));
        niveau++;
      } else if (errno == ENOENT) {
        if (!creer) return -1;
        reste_manquant = h_zip_chaine(p, strlen(p));
        if (sep) {
          size_t ml = strlen(p), rl = strlen(sep + 1);
          char *tout = h_bloc(ml + 1 + rl + 1);
          memcpy(tout, p, ml); tout[ml] = '/'; memcpy(tout + ml + 1, sep + 1, rl + 1);
          reste_manquant = tout;
        }
        break;
      } else {
        h_zip_refus(z, libelle, "dossier de sortie invalide ou inaccessible");
      }
    }
    if (!sep) break;
    p = sep + 1;
  }
  int drapeaux = lecture;
#ifdef __APPLE__
  if (strcmp(dernier_existant, "/var") == 0 || strcmp(dernier_existant, "/tmp") == 0 || strcmp(dernier_existant, "/etc") == 0) {
    drapeaux = O_RDONLY | O_DIRECTORY | O_NONBLOCK;
  }
#endif
  int fd = open(dernier_existant, drapeaux);
  if (fd < 0) h_zip_refus(z, libelle, "dossier de sortie invalide, en conflit ou lien symbolique");
  if (reste_manquant) {
    char *r2 = NULL;
    for (char *partie = strtok_r(reste_manquant, "/", &r2); partie; partie = strtok_r(NULL, "/", &r2)) {
      if (strcmp(partie, ".") == 0) continue;
      if (strcmp(partie, "..") == 0) { close(fd); h_zip_refus(z, libelle, "chemin relatif « .. » interdit pour le dossier de sortie"); }
      if (mkdirat(fd, partie, 0777) < 0 && errno != EEXIST) {
        close(fd);
        h_zip_refus(z, libelle, "création du dossier de sortie impossible");
      }
      int suivant = openat(fd, partie, lecture);
      close(fd);
      if (suivant < 0) h_zip_refus(z, libelle, "dossier de sortie invalide, en conflit ou lien symbolique");
      fd = suivant;
    }
  }
  return fd;
}

static void h_zip_conflits_sortie(HZip *z) {
  HEntreeZip **index = h_zip_index(z);
  HEntreeZip **casse = h_bloc((z->nombre + 1) * sizeof *casse);
  memcpy(casse, index, z->nombre * sizeof *casse);
  qsort(casse, z->nombre, sizeof *casse, h_zip_par_chemin_casse);
  for (size_t i = 1; i < z->nombre; i++) {
    if (h_zip_egal_casse(casse[i - 1]->chemin, casse[i]->chemin)) {
      h_zip_refus(z, casse[i]->nom, "nom d’entrée en conflit (casse)");
    }
  }
  for (size_t i = 0; i < z->nombre; i++) {
    size_t marque = h_zone();
    HEntreeZip *e = &z->entrees[i];
    HEntreeZip prefixe = { .chemin = h_zip_chaine(e->chemin, strlen(e->chemin)) };
    HEntreeZip *cle = &prefixe;
    for (char *barre = strchr(prefixe.chemin, '/'); barre; barre = strchr(barre + 1, '/')) {
      *barre = '\0';
      HEntreeZip **trouve = bsearch(&cle, casse, z->nombre, sizeof *casse, h_zip_par_chemin_casse);
      *barre = '/';
      if (trouve && !(*trouve)->dossier) h_zip_refus(z, e->nom, "un dossier de l’entrée est déjà un fichier dans l’archive");
    }
    if (z->racine >= 0) h_zip_verifier_sortie(z, e);
    h_zone_liberer(marque);
  }
}

static void h_zip_ecrire_dans(HZip *z, int racine_fd, bool verifier) {
  int precedent = z->racine;
  z->racine = racine_fd;
  for (size_t i = 0; i < z->nombre; i++) {
    size_t marque = h_zone();
    HEntreeZip *e = &z->entrees[i];
    if (verifier) h_zip_verifier_sortie(z, e);
    unsigned char *donnees = h_zip_donnees(z, e);
    char *nom = h_zip_parent(z, e, true);
    if (e->dossier) {
      if (mkdirat(z->courant, nom, 0777) < 0 && errno != EEXIST) {
        z->racine = precedent;
        h_zip_refus(z, e->nom, "création du dossier impossible");
      }
      struct stat st;
      if (fstatat(z->courant, nom, &st, AT_SYMLINK_NOFOLLOW) < 0 || !S_ISDIR(st.st_mode)) {
        z->racine = precedent;
        h_zip_refus(z, e->nom, "dossier en conflit avec un fichier ou un lien symbolique");
      }
    } else {
      int fd = openat(z->courant, nom, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW, 0666);
      if (fd < 0) {
        z->racine = precedent;
        h_zip_refus(z, e->nom, "impossible de créer le fichier, chemin en conflit ou déjà présent");
      }
      FILE *f = fdopen(fd, "wb");
      bool ok = f && fwrite(donnees, 1, (size_t)e->taille, f) == e->taille;
      if (f) { if (fclose(f) != 0) ok = false; }
      else close(fd);
      if (!ok) {
        unlinkat(z->courant, nom, 0);
        z->racine = precedent;
        h_zip_refus(z, e->nom, "écriture du fichier extrait impossible");
      }
    }
    close(z->courant);
    z->courant = -1;
    h_zone_liberer(marque);
  }
  z->racine = precedent;
}

void h_extraire_archive(HValeur archive, HValeur dossier) {
  const char *destination = h_zip_chemin(dossier);
  size_t n = strlen(destination);
  while (n > 1 && destination[n - 1] == '/') n--;
  destination = h_zip_chaine(destination, n);
  if (strcmp(destination, ".") == 0 || strcmp(destination, "/") == 0) {
    h_erreur("Ligne %d : dossier de sortie invalide.", h_ligne);
  }
  HZip z = h_zip_contexte(h_zip_chemin(archive));
  h_zip_ouvrir(&z);
  z.racine = h_zip_ouvrir_dossier_sur(&z, destination, false, destination);
  h_zip_conflits_sortie(&z);
  /* Toutes les données et le CRC sont vérifiés avant de créer le dossier de sortie. */
  for (size_t i = 0; i < z.nombre; i++) {
    size_t marque = h_zone();
    (void)h_zip_donnees(&z, &z.entrees[i]);
    h_zone_liberer(marque);
  }
  const char *slash = strrchr(destination, '/');
  const char *base_parent = slash ? (slash == destination ? "/" : h_zip_chaine(destination, (size_t)(slash - destination))) : ".";
  const char *nom_cible = slash ? slash + 1 : destination;
  if (strcmp(nom_cible, "..") == 0 || strcmp(nom_cible, ".") == 0 || nom_cible[0] == '\0') {
    h_zip_refus(&z, destination, "nom du dossier de sortie invalide");
  }
  /* Vérification et extraction d'abord dans un dossier temporaire frère (atomicité & collisions Unicode). */
  int parent_fd = h_zip_ouvrir_dossier_sur(&z, base_parent, true, destination);
  int temp_fd = -1;
  char *temp_nom = NULL;
  for (int essai = 0; essai < 16; essai++) {
    char cand[64];
    snprintf(cand, sizeof cand, ".humalis-zip-%ld-%u-%d", (long)getpid(), (unsigned)clock(), essai);
    if (mkdirat(parent_fd, cand, 0700) == 0) {
      temp_fd = openat(parent_fd, cand, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_NONBLOCK);
      if (temp_fd >= 0) { temp_nom = h_zip_chaine(cand, strlen(cand)); break; }
      unlinkat(parent_fd, cand, AT_REMOVEDIR);
    }
  }
  if (temp_fd < 0) {
    close(parent_fd);
    h_zip_refus(&z, destination, "création du dossier temporaire d’extraction impossible");
  }
  z.temp_parent = parent_fd;
  z.temp_dir = temp_fd;
  z.temp_nom = temp_nom;
  h_zip_ecrire_dans(&z, temp_fd, false);
  close(temp_fd);
  z.temp_dir = -1;
  if (z.racine < 0) {
    if (renameat(parent_fd, temp_nom, parent_fd, nom_cible) != 0) {
      h_zip_refus(&z, destination, "impossible de finaliser le dossier extrait");
    }
    z.temp_nom = NULL;
  } else {
    h_zip_ecrire_dans(&z, z.racine, true);
    h_zip_supprimer_arbre(parent_fd, temp_nom);
    z.temp_nom = NULL;
  }
  h_zip_fermer(&z);
}

/* L’archive est écrite à côté de la destination puis renommée après fermeture. */
typedef struct {
  HZip zip;
  struct stat temporaire, ancienne;
  bool ancienne_presente;
  uint64_t brut_total, centrale_longueur;
} HZipEcriture;

static void h_zip_ecrire(HZip *z, const void *p, size_t n, const char *nom) {
  if (fwrite(p, 1, n, z->sortie) != n) h_zip_refus(z, nom, "écriture ZIP interrompue");
  z->taille += n;
}

static void h_zip_dos(time_t instant, HEntreeZip *e) {
  int64_t secondes = (int64_t)instant % 86400;
  int64_t jours = (int64_t)instant / 86400;
  if (secondes < 0) { secondes += 86400; jours--; }
  int64_t annee, mois, jour;
  h_date_de_jours(jours, &annee, &mois, &jour);
  if (annee < 1980) annee = 1980;
  if (annee > 2107) annee = 2107;
  e->jour = (uint16_t)(((annee - 1980) << 9) | (mois << 5) | jour);
  e->heure = (uint16_t)(((secondes / 3600) << 11) | ((secondes / 60 % 60) << 5) | (secondes % 60 / 2));
}

static bool h_zip_est_meme(const struct stat *a, const struct stat *b) {
  return a->st_dev == b->st_dev && a->st_ino == b->st_ino;
}

static char *h_zip_joindre(const char *debut, const char *suite) {
  size_t n = strlen(debut), m = strlen(suite);
  char *chemin = h_bloc(n + m + 1);
  memcpy(chemin, debut, n);
  memcpy(chemin + n, suite, m + 1);
  return chemin;
}

static void h_zip_ajouter_source(HZipEcriture *ecriture, int parent, const char *fichier,
    const char *nom, const struct stat *st, bool dossier) {
  HZip *z = &ecriture->zip;
  if (z->nombre >= H_ZIP_ENTREES) h_zip_refus(z, nom, "trop d’entrées dans l’archive ZIP (maximum : 100 000)");
  char *chemin = h_zip_normaliser(z, nom);
  const char *nom_zip = dossier ? h_zip_joindre(chemin, "/") : chemin;
  size_t n = strlen(nom_zip);
  if (n > UINT16_MAX || !h_utf8_valide((const unsigned char *)nom_zip, n)) h_zip_refus(z, nom, "nom de fichier trop long ou UTF-8 illisible");
  bool position64 = z->taille >= UINT32_MAX;
  uint64_t centrale = 46 + n + (position64 ? 12 : 0);
  if (centrale > H_ZIP_REPERTOIRE - ecriture->centrale_longueur) h_zip_refus(z, nom, "répertoire ZIP trop grand");

  HEntreeZip e = { .nom = nom_zip, .chemin = chemin, .longueur = n,
    .position = z->taille, .drapeaux = 0x800, .dossier = dossier };
  h_zip_dos(st->st_mtime, &e);
  size_t marque = h_zone();
  unsigned char vide = 0;
  unsigned char *donnees = &vide;
  if (!dossier) {
    int fd = openat(parent, fichier, O_RDONLY | O_NOFOLLOW | O_NONBLOCK);
    if (fd < 0) h_zip_refus(z, nom, "fichier source illisible ou lien symbolique");
    struct stat lu;
    if (fstat(fd, &lu) != 0 || !S_ISREG(lu.st_mode) || !h_zip_est_meme(st, &lu) || lu.st_size < 0 ||
        (uint64_t)lu.st_size > H_ZIP_ENTREE || (uint64_t)lu.st_size > H_ZIP_TOTAL - ecriture->brut_total) {
      close(fd);
      h_zip_refus(z, nom, "fichier source changé ou taille à archiver trop grande");
    }
    z->source = fdopen(fd, "rb");
    if (!z->source) { close(fd); h_zip_refus(z, nom, "fichier source illisible"); }
    size_t taille = (size_t)lu.st_size;
    donnees = h_bloc(taille + 1);
    if (fread(donnees, 1, taille, z->source) != taille || fgetc(z->source) != EOF || ferror(z->source)) {
      h_zip_refus(z, nom, "lecture du fichier source incomplète ou fichier changé");
    }
    fclose(z->source);
    z->source = NULL;
    e.taille = e.compresse = taille;
    e.crc = (uint32_t)crc32(0, donnees, (uInt)taille);
    if (taille) {
      size_t compresse;
      unsigned char *deflate = h_zip_deflate(z, nom, donnees, taille, Z_DEFAULT_COMPRESSION, -MAX_WBITS, &compresse);
      if (compresse < taille && taille <= (uint64_t)H_ZIP_RAPPORT * compresse) {
        e.methode = 8;
        e.compresse = compresse;
        donnees = deflate;
      }
    }
  }

  unsigned char local[30] = {0};
  h_zip_put32(local, 0x04034b50u);
  h_zip_put16(local + 4, position64 ? 45 : 20);
  h_zip_put16(local + 6, e.drapeaux);
  h_zip_put16(local + 8, e.methode);
  h_zip_put16(local + 10, e.heure);
  h_zip_put16(local + 12, e.jour);
  h_zip_put32(local + 14, e.crc);
  h_zip_put32(local + 18, (uint32_t)e.compresse);
  h_zip_put32(local + 22, (uint32_t)e.taille);
  h_zip_put16(local + 26, (uint16_t)n);
  h_zip_ecrire(z, local, sizeof local, nom);
  h_zip_ecrire(z, e.nom, n, nom);
  h_zip_ecrire(z, donnees, (size_t)e.compresse, nom);
  h_zone_liberer(marque);
  z->entrees[z->nombre++] = e;
  ecriture->brut_total += e.taille;
  ecriture->centrale_longueur += centrale;
}

static int h_zip_par_nom(const void *a, const void *b) {
  const char *const *g = a, *const *d = b;
  return strcmp(*g, *d);
}

static void h_zip_ecrire_dossier(HZipEcriture *ecriture, int fd, const char *prefixe) {
  HZip *z = &ecriture->zip;
  if (z->profondeur == sizeof z->dossiers / sizeof *z->dossiers) {
    close(fd);
    h_zip_refus(z, prefixe, "trop de dossiers imbriqués dans les sources");
  }
  DIR *dossier = fdopendir(fd);
  if (!dossier) { close(fd); h_zip_refus(z, prefixe, "dossier source illisible"); }
  z->dossiers[z->profondeur++] = dossier;
  HEcrit ordre;
  h_ecrit_debut(&ordre, 256);
  for (;;) {
    errno = 0;
    struct dirent *e = readdir(dossier);
    if (!e) {
      if (errno) h_zip_refus(z, prefixe, "lecture du dossier source interrompue");
      break;
    }
    if (!strcmp(e->d_name, ".") || !strcmp(e->d_name, "..")) continue;
    if (ordre.n / sizeof(char *) == H_ZIP_ENTREES + 2u) h_zip_refus(z, prefixe, "trop d’entrées dans le dossier source");
    char *nom = h_zip_chaine(e->d_name, strlen(e->d_name));
    h_ecrit(&ordre, (const char *)&nom, sizeof nom);
  }
  char **noms = ordre.bloc->memoire;
  size_t nombre = ordre.n / sizeof *noms;
  qsort(noms, nombre, sizeof *noms, h_zip_par_nom);
  for (size_t i = 0; i < nombre; i++) {
    const char *nom = noms[i], *chemin = h_zip_joindre(prefixe, nom);
    struct stat st;
    if (fstatat(fd, nom, &st, AT_SYMLINK_NOFOLLOW) != 0) h_zip_refus(z, chemin, "fichier source introuvable");
    if (S_ISLNK(st.st_mode) || h_zip_est_meme(&st, &ecriture->temporaire) ||
        (ecriture->ancienne_presente && h_zip_est_meme(&st, &ecriture->ancienne))) continue;
    if (S_ISDIR(st.st_mode)) {
      h_zip_ajouter_source(ecriture, fd, nom, chemin, &st, true);
      int suivant = openat(fd, nom, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_NONBLOCK);
      if (suivant < 0) h_zip_refus(z, chemin, "dossier source illisible ou lien symbolique");
      h_zip_ecrire_dossier(ecriture, suivant, h_zip_joindre(chemin, "/"));
    } else if (S_ISREG(st.st_mode)) {
      h_zip_ajouter_source(ecriture, fd, nom, chemin, &st, false);
    } else h_zip_refus(z, chemin, "un fichier ordinaire était attendu");
  }
  closedir(dossier);
  z->profondeur--;
}

static void h_zip_ecrire_centrale(HZipEcriture *ecriture) {
  HZip *z = &ecriture->zip;
  h_zip_index(z);
  uint64_t position = z->taille;
  for (size_t i = 0; i < z->nombre; i++) {
    HEntreeZip *e = &z->entrees[i];
    bool grande = e->position >= UINT32_MAX;
    unsigned char central[46] = {0};
    h_zip_put32(central, 0x02014b50u);
    h_zip_put16(central + 4, (uint16_t)((3 << 8) | (grande ? 45 : 20)));
    h_zip_put16(central + 6, grande ? 45 : 20);
    h_zip_put16(central + 8, e->drapeaux);
    h_zip_put16(central + 10, e->methode);
    h_zip_put16(central + 12, e->heure);
    h_zip_put16(central + 14, e->jour);
    h_zip_put32(central + 16, e->crc);
    h_zip_put32(central + 20, (uint32_t)e->compresse);
    h_zip_put32(central + 24, (uint32_t)e->taille);
    h_zip_put16(central + 28, (uint16_t)e->longueur);
    h_zip_put16(central + 30, grande ? 12 : 0);
    h_zip_put32(central + 38, e->dossier ? (0040755u << 16) | 16u : 0100644u << 16);
    h_zip_put32(central + 42, grande ? UINT32_MAX : (uint32_t)e->position);
    h_zip_ecrire(z, central, sizeof central, e->nom);
    h_zip_ecrire(z, e->nom, e->longueur, e->nom);
    if (grande) {
      unsigned char extra[12] = {0};
      h_zip_put16(extra, 1);
      h_zip_put16(extra + 2, 8);
      h_zip_put64(extra + 4, e->position);
      h_zip_ecrire(z, extra, sizeof extra, e->nom);
    }
  }

  uint64_t longueur = z->taille - position;
  bool zip64 = position >= UINT32_MAX || longueur >= UINT32_MAX || z->nombre >= UINT16_MAX;
  if (zip64) {
    uint64_t position64 = z->taille;
    unsigned char fin64[56] = {0}, loc[20] = {0};
    h_zip_put32(fin64, 0x06064b50u);
    h_zip_put64(fin64 + 4, 44);
    h_zip_put16(fin64 + 12, 45);
    h_zip_put16(fin64 + 14, 45);
    h_zip_put64(fin64 + 24, z->nombre);
    h_zip_put64(fin64 + 32, z->nombre);
    h_zip_put64(fin64 + 40, longueur);
    h_zip_put64(fin64 + 48, position);
    h_zip_put32(loc, 0x07064b50u);
    h_zip_put64(loc + 8, position64);
    h_zip_put32(loc + 16, 1);
    h_zip_ecrire(z, fin64, sizeof fin64, NULL);
    h_zip_ecrire(z, loc, sizeof loc, NULL);
  }
  unsigned char fin[22] = {0};
  h_zip_put32(fin, 0x06054b50u);
  h_zip_put16(fin + 8, zip64 ? UINT16_MAX : (uint16_t)z->nombre);
  h_zip_put16(fin + 10, zip64 ? UINT16_MAX : (uint16_t)z->nombre);
  h_zip_put32(fin + 12, zip64 ? UINT32_MAX : (uint32_t)longueur);
  h_zip_put32(fin + 16, zip64 ? UINT32_MAX : (uint32_t)position);
  h_zip_ecrire(z, fin, sizeof fin, NULL);
}

void h_creer_archive(HValeur archive, HValeur sources, bool dossier) {
  HZipEcriture ecriture = { .zip = h_zip_contexte(h_zip_chemin(archive)) };
  HZip *z = &ecriture.zip;
  const char *chemin = dossier ? h_zip_chemin(sources) : NULL;
  if (chemin) {
    size_t n = strlen(chemin);
    while (n > 1 && chemin[n - 1] == '/') n--;
    chemin = h_zip_chaine(chemin, n);
  }
  if (!dossier && sources.genre != H_LISTE) h_zip_refus(z, NULL, "une liste de fichiers était attendue");
  const char *barre = strrchr(z->nom, '/');
  const char *parent = h_zip_chaine(z->nom, barre ? (size_t)(barre - z->nom) + 1 : 0);
  char *temporaire = h_zip_joindre(parent, ".humalis-zip-XXXXXX");
  int fd = mkstemp(temporaire);
  if (fd < 0) h_zip_refus(z, NULL, "création du fichier ZIP temporaire impossible");
  z->temporaire = temporaire;
  z->sortie = fdopen(fd, "wb");
  if (!z->sortie) { close(fd); h_zip_refus(z, NULL, "archive temporaire inaccessible"); }
  if (fstat(fd, &ecriture.temporaire) != 0) h_zip_refus(z, NULL, "archive temporaire inaccessible");
  ecriture.ancienne_presente = lstat(z->nom, &ecriture.ancienne) == 0;
  z->entrees = h_bloc(H_ZIP_ENTREES * sizeof *z->entrees);
  if (dossier) {
    int racine = open(chemin, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_NONBLOCK);
    if (racine < 0) h_zip_refus(z, chemin, "un dossier source ordinaire était attendu");
    h_zip_ecrire_dossier(&ecriture, racine, "");
  } else {
    HListe *liste = h_l(sources);
    for (size_t i = 0; i < liste->nombre; i++) {
      HValeur valeur = liste->elements[i];
      if (valeur.genre != H_TEXTE || !h_t(valeur)->octets || strlen(h_t(valeur)->car) != h_t(valeur)->octets) {
        h_zip_refus(z, NULL, "un chemin source valide était attendu");
      }
      const char *fichier = h_t(valeur)->car;
      const char *nom = strrchr(fichier, '/');
      nom = nom ? nom + 1 : fichier;
      struct stat st;
      if (lstat(fichier, &st) != 0) h_zip_refus(z, fichier, "fichier source introuvable");
      if (S_ISLNK(st.st_mode)) continue;
      if (!S_ISREG(st.st_mode)) h_zip_refus(z, fichier, "un fichier ordinaire était attendu dans la liste");
      h_zip_ajouter_source(&ecriture, AT_FDCWD, fichier, nom, &st, false);
    }
  }
  h_zip_ecrire_centrale(&ecriture);
  if (fflush(z->sortie) != 0 || fsync(fileno(z->sortie)) != 0) h_zip_refus(z, NULL, "écriture du fichier ZIP impossible");
  int fermeture = fclose(z->sortie);
  z->sortie = NULL;
  if (fermeture != 0 || rename(z->temporaire, z->nom) != 0) h_zip_refus(z, NULL, "impossible de publier le fichier ZIP");
  z->temporaire = NULL;
  h_zip_fermer(z);
}
`;
