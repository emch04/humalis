/**
 * Le pont C (`humalis-vision-c.h` et `humalis-vision-c.c`) entre les valeurs Humalis (HValeur) et l'enveloppe C
 * OpenCV 5.1.0 (`humalis-vision.h` / `humalis-vision.cpp`). Utilisé par la cible C et par la cible ROS 2.
 */

export const C_VISION_H = String.raw`/*
 * humalis-vision-c.h : les opérations de vision (Zone 5, S7) pour programme.c.
 */
#ifndef HUMALIS_VISION_C_H
#define HUMALIS_VISION_C_H

#include "humalis.h"

HValeur h_vision_depuis_ros(HValeur largeur, HValeur hauteur, HValeur codage, HValeur pas, HValeur donnees);
HValeur h_vision_gris(HValeur img);
HValeur h_vision_redimensionner(HValeur img, HValeur largeur, HValeur hauteur);
HValeur h_vision_flou(HValeur img, HValeur rayon);
HValeur h_vision_bords(HValeur img);
HValeur h_vision_taches(HValeur img, HValeur couleur, HValeur tolerance);
HValeur h_vision_lignes(HValeur img);
HValeur h_vision_codes_qr(HValeur img);
HValeur h_vision_pixel(HValeur img, HValeur x, HValeur y);
HValeur h_vision_largeur(HValeur img);
HValeur h_vision_hauteur(HValeur img);
void h_vision_enregistrer(HValeur img, HValeur chemin);
HValeur h_vision_etalonner(HValeur images, HValeur colonnes, HValeur lignes, HValeur taille_case_m);
HValeur h_vision_marqueurs(HValeur img);
HValeur h_vision_objets(HValeur img, HValeur modele);
HValeur h_vision_mouvement(HValeur img1, HValeur img2);
void h_vision_definir_etalonnage_ros(HValeur largeur, HValeur hauteur, HValeur k, HValeur d);

#endif
`;

export const C_VISION_C = String.raw`/*
 * humalis-vision-c.c : pont entre HValeur (humalis.h) et humalis-vision.h (OpenCV 5.1.0).
 */
#include "humalis-vision-c.h"
#include "humalis-vision.h"

#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct {
  HObjetExterne base;
  HumalisImage *img;
} HImageVision;

static void h_vision_liberer(HObjet *o) {
  HImageVision *im = (HImageVision *)o;
  if (im->img) {
    hv_liberer_image(im->img);
    im->img = NULL;
  }
}

static HValeur h_vision_en_texte(HObjet *o) {
  HImageVision *im = (HImageVision *)o;
  char buf[96];
  int n = snprintf(buf, sizeof buf, "image(%dx%d)", hv_largeur(im->img), hv_hauteur(im->img));
  return h_texte_n(buf, n > 0 ? (size_t)n : 0);
}

static HValeur h_vision_envelopper(HumalisImage *img) {
  HImageVision *im = (HImageVision *)calloc(1, sizeof *im);
  if (!im) {
    hv_liberer_image(img);
    h_erreur("la mémoire est pleine.");
  }
  im->base.tete = (HObjet){1, H_EXTERNE};
  im->base.sorte = H_EXTERNE_IMAGE;
  im->base.liberer = h_vision_liberer;
  im->base.en_texte = h_vision_en_texte;
  im->base.ecrire = NULL;
  im->img = img;
  HValeur v = { .genre = H_EXTERNE, .v.o = &im->base.tete };
  return h_temporaire(v);
}

static const HumalisImage *h_vision_extraire(HValeur v, HumalisImage **temporaire) {
  *temporaire = NULL;
  if (v.genre == H_EXTERNE && ((HObjetExterne *)v.v.o)->sorte == H_EXTERNE_IMAGE) {
    return ((HImageVision *)v.v.o)->img;
  }
  if (v.genre == H_OCTETS) {
    size_t n = 0;
    const unsigned char *donnees = h_octets_donnees(v, &n);
    char err[256] = {0};
    HumalisImage *dec = hv_decoder(donnees, n, err, sizeof err);
    if (!dec) h_erreur("vision : %s.", err[0] ? err : "impossible de décoder l'image");
    *temporaire = dec;
    return dec;
  }
  h_erreur("vision : une image ou des octets d'image sont attendus.");
}

static HValeur h_vision_point(double x, double y) {
  const HChamp champs[] = {
    { .nom = "x", .valeur = h_nombre(x) },
    { .nom = "y", .valeur = h_nombre(y) },
  };
  return h_fiche(2, champs);
}

static HValeur h_vision_boite(double x, double y, double largeur, double hauteur) {
  const HChamp champs[] = {
    { .nom = "x", .valeur = h_nombre(x) },
    { .nom = "y", .valeur = h_nombre(y) },
    { .nom = "largeur", .valeur = h_nombre(largeur) },
    { .nom = "hauteur", .valeur = h_nombre(hauteur) },
  };
  return h_fiche(4, champs);
}

/* Un nombre d'une image venue d'ailleurs (un message ROS) : un entier qui tient dans un int, sinon un refus clair (la
   conversion d'un nombre trop grand, d'un infini ou d'un NaN en int n'est pas définie en C). */
static int h_vision_entier_ros(HValeur v, const char *quoi) {
  double d = h_en_double(v);
  if (!isfinite(d) || d < -1 || d > 2147483647.0) h_erreur("vision : %s de l'image ROS hors limites.", quoi);
  return (int)llround(d);
}

HValeur h_vision_depuis_ros(HValeur largeur, HValeur hauteur, HValeur codage, HValeur pas, HValeur donnees) {
  int l = h_vision_entier_ros(largeur, "la largeur");
  int h = h_vision_entier_ros(hauteur, "la hauteur");
  int p = h_vision_entier_ros(pas, "le pas");
  const char *enc = (codage.genre == H_TEXTE) ? ((HTexte *)codage.v.o)->car : "rgb8";
  uint8_t *tampon = NULL;
  size_t taille = 0;
  bool lib = false;
  if (donnees.genre == H_OCTETS) {
    tampon = (uint8_t *)h_octets_donnees(donnees, &taille);
  } else if (donnees.genre == H_LISTE) {
    HListe *liste = (HListe *)donnees.v.o;
    taille = liste->nombre;
    tampon = (uint8_t *)malloc(taille > 0 ? taille : 1);
    if (!tampon) h_erreur("la mémoire est pleine.");
    lib = true;
    for (size_t i = 0; i < taille; i++) {
      double d = h_en_double(liste->elements[i]);
      tampon[i] = (uint8_t)(d < 0 ? 0 : d > 255 ? 255 : d);
    }
  } else {
    h_erreur("vision : données d'image ROS invalides.");
  }
  char err[256] = {0};
  HumalisImage *img = hv_depuis_brut(l, h, enc, p, tampon, taille, err, sizeof err);
  if (lib) free(tampon);
  if (!img) h_erreur("vision : %s.", err[0] ? err : "impossible de lire l'image ROS");
  return h_vision_envelopper(img);
}

HValeur h_vision_gris(HValeur img) {
  HumalisImage *tmp = NULL;
  const HumalisImage *src = h_vision_extraire(img, &tmp);
  char err[256] = {0};
  HumalisImage *res = hv_gris(src, err, sizeof err);
  if (tmp) hv_liberer_image(tmp);
  if (!res) h_erreur("vision : %s.", err[0] ? err : "échec niveaux de gris");
  return h_vision_envelopper(res);
}

HValeur h_vision_redimensionner(HValeur img, HValeur largeur, HValeur hauteur) {
  HumalisImage *tmp = NULL;
  const HumalisImage *src = h_vision_extraire(img, &tmp);
  int l = (int)llround(h_en_double(largeur));
  int h = (int)llround(h_en_double(hauteur));
  char err[256] = {0};
  HumalisImage *res = hv_redimensionner(src, l, h, err, sizeof err);
  if (tmp) hv_liberer_image(tmp);
  if (!res) h_erreur("vision : %s.", err[0] ? err : "échec redimensionnement");
  return h_vision_envelopper(res);
}

HValeur h_vision_flou(HValeur img, HValeur rayon) {
  HumalisImage *tmp = NULL;
  const HumalisImage *src = h_vision_extraire(img, &tmp);
  int r = (int)llround(h_en_double(rayon));
  char err[256] = {0};
  HumalisImage *res = hv_flou(src, r, err, sizeof err);
  if (tmp) hv_liberer_image(tmp);
  if (!res) h_erreur("vision : %s.", err[0] ? err : "échec flou");
  return h_vision_envelopper(res);
}

HValeur h_vision_bords(HValeur img) {
  HumalisImage *tmp = NULL;
  const HumalisImage *src = h_vision_extraire(img, &tmp);
  char err[256] = {0};
  HumalisImage *res = hv_bords(src, err, sizeof err);
  if (tmp) hv_liberer_image(tmp);
  if (!res) h_erreur("vision : %s.", err[0] ? err : "échec détection de bords");
  return h_vision_envelopper(res);
}

HValeur h_vision_taches(HValeur img, HValeur couleur, HValeur tolerance) {
  if (couleur.genre != H_TEXTE) h_erreur("vision : la couleur doit être un texte.");
  HumalisImage *tmp = NULL;
  const HumalisImage *src = h_vision_extraire(img, &tmp);
  const char *c = ((HTexte *)couleur.v.o)->car;
  double tol = h_en_double(tolerance);
  HumalisTache *taches = NULL;
  size_t n = 0;
  char err[256] = {0};
  int rc = hv_taches(src, c, tol, &taches, &n, err, sizeof err);
  if (tmp) hv_liberer_image(tmp);
  if (rc != 0) h_erreur("vision : %s.", err[0] ? err : "échec taches de couleur");
  HValeur *els = n ? (HValeur *)malloc(n * sizeof *els) : NULL;
  if (n && !els) { hv_liberer_taches(taches); h_erreur("la mémoire est pleine."); }
  for (size_t i = 0; i < n; i++) {
    const HChamp champs[] = {
      { .nom = "centre", .valeur = h_vision_point(taches[i].centre_x, taches[i].centre_y) },
      { .nom = "surface", .valeur = h_nombre(taches[i].surface) },
      { .nom = "boite", .valeur = h_vision_boite(taches[i].boite_x, taches[i].boite_y, taches[i].boite_largeur, taches[i].boite_hauteur) },
    };
    els[i] = h_fiche(3, champs);
  }
  hv_liberer_taches(taches);
  HValeur liste = h_liste(n, els);
  free(els);
  return liste;
}

HValeur h_vision_lignes(HValeur img) {
  HumalisImage *tmp = NULL;
  const HumalisImage *src = h_vision_extraire(img, &tmp);
  HumalisLigne *lignes = NULL;
  size_t n = 0;
  char err[256] = {0};
  int rc = hv_lignes(src, &lignes, &n, err, sizeof err);
  if (tmp) hv_liberer_image(tmp);
  if (rc != 0) h_erreur("vision : %s.", err[0] ? err : "échec détection de lignes");
  HValeur *els = n ? (HValeur *)malloc(n * sizeof *els) : NULL;
  if (n && !els) { hv_liberer_lignes(lignes); h_erreur("la mémoire est pleine."); }
  for (size_t i = 0; i < n; i++) {
    const HChamp champs[] = {
      { .nom = "debut", .valeur = h_vision_point(lignes[i].debut_x, lignes[i].debut_y) },
      { .nom = "fin", .valeur = h_vision_point(lignes[i].fin_x, lignes[i].fin_y) },
      { .nom = "angle", .valeur = h_nombre(lignes[i].angle) },
    };
    els[i] = h_fiche(3, champs);
  }
  hv_liberer_lignes(lignes);
  HValeur liste = h_liste(n, els);
  free(els);
  return liste;
}

HValeur h_vision_codes_qr(HValeur img) {
  HumalisImage *tmp = NULL;
  const HumalisImage *src = h_vision_extraire(img, &tmp);
  HumalisCodeQr *codes = NULL;
  size_t n = 0;
  char err[256] = {0};
  int rc = hv_codes_qr(src, &codes, &n, err, sizeof err);
  if (tmp) hv_liberer_image(tmp);
  if (rc != 0) h_erreur("vision : %s.", err[0] ? err : "échec lecture codes QR");
  HValeur *els = n ? (HValeur *)malloc(n * sizeof *els) : NULL;
  if (n && !els) { hv_liberer_codes_qr(codes, n); h_erreur("la mémoire est pleine."); }
  for (size_t i = 0; i < n; i++) {
    const char *txt = codes[i].texte ? codes[i].texte : "";
    const HChamp champs[] = {
      { .nom = "texte", .valeur = h_texte_n(txt, strlen(txt)) },
      { .nom = "centre", .valeur = h_vision_point(codes[i].centre_x, codes[i].centre_y) },
      { .nom = "boite", .valeur = h_vision_boite(codes[i].boite_x, codes[i].boite_y, codes[i].boite_largeur, codes[i].boite_hauteur) },
    };
    els[i] = h_fiche(3, champs);
  }
  hv_liberer_codes_qr(codes, n);
  HValeur liste = h_liste(n, els);
  free(els);
  return liste;
}

HValeur h_vision_pixel(HValeur img, HValeur x, HValeur y) {
  HumalisImage *tmp = NULL;
  const HumalisImage *src = h_vision_extraire(img, &tmp);
  int ix = (int)llround(h_en_double(x));
  int iy = (int)llround(h_en_double(y));
  HumalisPixel p;
  char err[256] = {0};
  int rc = hv_pixel(src, ix, iy, &p, err, sizeof err);
  if (tmp) hv_liberer_image(tmp);
  if (rc != 0) h_erreur("vision : %s.", err[0] ? err : "échec lecture pixel");
  const HChamp champs[] = {
    { .nom = "rouge", .valeur = h_entier(p.rouge) },
    { .nom = "vert", .valeur = h_entier(p.vert) },
    { .nom = "bleu", .valeur = h_entier(p.bleu) },
  };
  return h_fiche(3, champs);
}

HValeur h_vision_largeur(HValeur img) {
  HumalisImage *tmp = NULL;
  const HumalisImage *src = h_vision_extraire(img, &tmp);
  int l = hv_largeur(src);
  if (tmp) hv_liberer_image(tmp);
  return h_entier(l);
}

HValeur h_vision_hauteur(HValeur img) {
  HumalisImage *tmp = NULL;
  const HumalisImage *src = h_vision_extraire(img, &tmp);
  int h = hv_hauteur(src);
  if (tmp) hv_liberer_image(tmp);
  return h_entier(h);
}

void h_vision_enregistrer(HValeur img, HValeur chemin) {
  if (chemin.genre != H_TEXTE) h_erreur("vision : le chemin d'enregistrement doit être un texte.");
  HumalisImage *tmp = NULL;
  const HumalisImage *src = h_vision_extraire(img, &tmp);
  const char *c = ((HTexte *)chemin.v.o)->car;
  char err[256] = {0};
  int rc = hv_enregistrer(src, c, err, sizeof err);
  if (tmp) hv_liberer_image(tmp);
  if (rc != 0) h_erreur("vision : %s.", err[0] ? err : "échec d'enregistrement de l'image");
}

static HValeur h_vision_vecteur3(double x, double y, double z) {
  const HChamp champs[] = {
    { .nom = "x", .valeur = h_nombre(x) },
    { .nom = "y", .valeur = h_nombre(y) },
    { .nom = "z", .valeur = h_nombre(z) },
  };
  return h_fiche(3, champs);
}

HValeur h_vision_etalonner(HValeur images, HValeur colonnes, HValeur lignes, HValeur taille_case_m) {
  if (images.genre != H_LISTE) h_erreur("vision : « etalonner la camera » attend une liste d'images.");
  HListe *liste = (HListe *)images.v.o;
  size_t n = liste->nombre;
  if (n == 0) h_erreur("vision : aucune image fournie pour l'étalonnage de la caméra.");
  const HumalisImage **imgs = (const HumalisImage **)calloc(n, sizeof *imgs);
  HumalisImage **tmps = (HumalisImage **)calloc(n, sizeof *tmps);
  if (!imgs || !tmps) {
    free(imgs); free(tmps);
    h_erreur("la mémoire est pleine.");
  }
  for (size_t i = 0; i < n; i++) {
    imgs[i] = h_vision_extraire(liste->elements[i], &tmps[i]);
  }
  int col = (int)llround(h_en_double(colonnes));
  int lig = (int)llround(h_en_double(lignes));
  double taille = h_en_double(taille_case_m);
  HumalisEtalonnage etal;
  char err[256] = {0};
  int rc = hv_etalonner_camera(imgs, n, col, lig, taille, &etal, err, sizeof err);
  for (size_t i = 0; i < n; i++) if (tmps[i]) hv_liberer_image(tmps[i]);
  free(imgs);
  free(tmps);
  if (rc != 0) h_erreur("vision : %s.", err[0] ? err : "échec de l'étalonnage de la caméra");

  HValeur mat_els[9];
  for (int i = 0; i < 9; i++) mat_els[i] = h_nombre(etal.matrice[i]);
  HValeur dist_els[5];
  for (int i = 0; i < 5; i++) dist_els[i] = h_nombre(etal.distorsion[i]);
  const HChamp champs[] = {
    { .nom = "largeur", .valeur = h_entier(etal.largeur) },
    { .nom = "hauteur", .valeur = h_entier(etal.hauteur) },
    { .nom = "fx", .valeur = h_nombre(etal.fx) },
    { .nom = "fy", .valeur = h_nombre(etal.fy) },
    { .nom = "cx", .valeur = h_nombre(etal.cx) },
    { .nom = "cy", .valeur = h_nombre(etal.cy) },
    { .nom = "matrice", .valeur = h_liste(9, mat_els) },
    { .nom = "distorsion", .valeur = h_liste(5, dist_els) },
    { .nom = "erreur", .valeur = h_nombre(etal.erreur) },
  };
  return h_fiche(9, champs);
}

void h_vision_definir_etalonnage_ros(HValeur largeur, HValeur hauteur, HValeur k, HValeur d) {
  if (k.genre != H_LISTE) return;
  HListe *lk = (HListe *)k.v.o;
  if (lk->nombre < 9) return;
  HumalisEtalonnage etal;
  memset(&etal, 0, sizeof etal);
  etal.largeur = (int)llround(h_en_double(largeur));
  etal.hauteur = (int)llround(h_en_double(hauteur));
  for (int i = 0; i < 9; i++) etal.matrice[i] = h_en_double(lk->elements[i]);
  etal.fx = etal.matrice[0];
  etal.cx = etal.matrice[2];
  etal.fy = etal.matrice[4];
  etal.cy = etal.matrice[5];
  if (d.genre == H_LISTE) {
    HListe *ld = (HListe *)d.v.o;
    for (size_t i = 0; i < ld->nombre && i < 5; i++) etal.distorsion[i] = h_en_double(ld->elements[i]);
  }
  char err[256] = {0};
  if (etal.fx > 0.0 && etal.fy > 0.0) hv_definir_etalonnage(&etal, 0.05, err, sizeof err);
}

HValeur h_vision_marqueurs(HValeur img) {
  HumalisImage *tmp = NULL;
  const HumalisImage *src = h_vision_extraire(img, &tmp);
  HumalisMarqueur *marqueurs = NULL;
  size_t n = 0;
  char err[256] = {0};
  int rc = hv_marqueurs(src, &marqueurs, &n, err, sizeof err);
  if (tmp) hv_liberer_image(tmp);
  if (rc != 0) h_erreur("vision : %s.", err[0] ? err : "échec détection de marqueurs");
  HValeur *els = n ? (HValeur *)malloc(n * sizeof *els) : NULL;
  if (n && !els) { hv_liberer_marqueurs(marqueurs); h_erreur("la mémoire est pleine."); }
  for (size_t i = 0; i < n; i++) {
    HValeur coins[4];
    for (int k = 0; k < 4; k++) coins[k] = h_vision_point(marqueurs[i].coins_x[k], marqueurs[i].coins_y[k]);
    HValeur rien = { .genre = H_RIEN };
    HValeur pos = marqueurs[i].a_pose ? h_vision_vecteur3(marqueurs[i].pos_x, marqueurs[i].pos_y, marqueurs[i].pos_z) : rien;
    HValeur ori = marqueurs[i].a_pose ? h_vision_vecteur3(marqueurs[i].orient_x, marqueurs[i].orient_y, marqueurs[i].orient_z) : rien;
    const HChamp champs[] = {
      { .nom = "numero", .valeur = h_entier(marqueurs[i].numero) },
      { .nom = "coins", .valeur = h_liste(4, coins) },
      { .nom = "centre", .valeur = h_vision_point(marqueurs[i].centre_x, marqueurs[i].centre_y) },
      { .nom = "position", .valeur = pos },
      { .nom = "orientation", .valeur = ori },
    };
    els[i] = h_fiche(5, champs);
  }
  hv_liberer_marqueurs(marqueurs);
  HValeur liste = h_liste(n, els);
  free(els);
  return liste;
}

static void h_vision_lire_manifeste_modele(const char *chemin_modele, char *sha_out, size_t sha_cap, char **etiq_out) {
  sha_out[0] = '\0';
  *etiq_out = NULL;
  FILE *f = fopen("humalis.modeles.json", "rb");
  if (!f) h_erreur("vision : fichier « humalis.modeles.json » introuvable pour vérifier l'empreinte SHA-256 du modèle « %s ».", chemin_modele);
  fseek(f, 0, SEEK_END);
  long sz = ftell(f);
  if (sz <= 0 || sz > 2 * 1024 * 1024) {
    fclose(f);
    h_erreur("vision : fichier « humalis.modeles.json » vide ou invalide.");
  }
  rewind(f);
  char *buf = (char *)malloc((size_t)sz + 1);
  if (!buf) { fclose(f); h_erreur("la mémoire est pleine."); }
  size_t lu = fread(buf, 1, (size_t)sz, f);
  fclose(f);
  buf[lu] = '\0';
  HValeur txt = h_texte_n(buf, lu);
  free(buf);
  HValeur manifeste = h_lire_json(txt);
  HValeur entree = h_valeur_dans(h_texte_n(chemin_modele, strlen(chemin_modele)), manifeste);
  if (entree.genre == H_RIEN) {
    h_erreur("vision : le modèle « %s » n'est pas déclaré dans humalis.modeles.json.", chemin_modele);
  }
  HValeur sha = h_valeur_dans(h_texte_n("sha256", 6), entree);
  if (sha.genre != H_TEXTE || strlen(((HTexte *)sha.v.o)->car) != 64) {
    h_erreur("vision : empreinte sha256 manquante ou invalide pour « %s » dans humalis.modeles.json.", chemin_modele);
  }
  snprintf(sha_out, sha_cap, "%s", ((HTexte *)sha.v.o)->car);

  HValeur etiqs = h_valeur_dans(h_texte_n("etiquettes", 10), entree);
  if (etiqs.genre == H_LISTE) {
    HListe *l = (HListe *)etiqs.v.o;
    size_t total = 1;
    for (size_t i = 0; i < l->nombre; i++) {
      if (l->elements[i].genre == H_TEXTE) total += strlen(((HTexte *)l->elements[i].v.o)->car) + 1;
    }
    char *joint = (char *)malloc(total);
    if (joint) {
      size_t pos = 0;
      for (size_t i = 0; i < l->nombre; i++) {
        if (l->elements[i].genre == H_TEXTE) {
          const char *s = ((HTexte *)l->elements[i].v.o)->car;
          size_t sl = strlen(s);
          memcpy(joint + pos, s, sl);
          pos += sl;
          joint[pos++] = '\n';
        }
      }
      joint[pos] = '\0';
      *etiq_out = joint;
    }
  }
}

HValeur h_vision_objets(HValeur img, HValeur modele) {
  if (modele.genre != H_TEXTE) h_erreur("vision : le chemin du modèle ONNX doit être un texte.");
  const char *chemin = ((HTexte *)modele.v.o)->car;
  char sha[80] = {0};
  char *etiq = NULL;
  h_vision_lire_manifeste_modele(chemin, sha, sizeof sha, &etiq);

  HumalisImage *tmp = NULL;
  const HumalisImage *src = h_vision_extraire(img, &tmp);
  HumalisObjet *objets = NULL;
  size_t n = 0;
  char err[256] = {0};
  int rc = hv_objets_fichier(src, chemin, sha, etiq, &objets, &n, err, sizeof err);
  free(etiq);
  if (tmp) hv_liberer_image(tmp);
  if (rc != 0) h_erreur("vision : %s.", err[0] ? err : "échec détection d'objets ONNX");

  HValeur *els = n ? (HValeur *)malloc(n * sizeof *els) : NULL;
  if (n && !els) { hv_liberer_objets(objets, n); h_erreur("la mémoire est pleine."); }
  for (size_t i = 0; i < n; i++) {
    const char *et = objets[i].etiquette ? objets[i].etiquette : "";
    const HChamp champs[] = {
      { .nom = "etiquette", .valeur = h_texte_n(et, strlen(et)) },
      { .nom = "confiance", .valeur = h_nombre(objets[i].confiance) },
      { .nom = "boite", .valeur = h_vision_boite(objets[i].boite_x, objets[i].boite_y, objets[i].boite_largeur, objets[i].boite_hauteur) },
    };
    els[i] = h_fiche(3, champs);
  }
  hv_liberer_objets(objets, n);
  HValeur liste = h_liste(n, els);
  free(els);
  return liste;
}

HValeur h_vision_mouvement(HValeur img1, HValeur img2) {
  HumalisImage *tmp1 = NULL, *tmp2 = NULL;
  const HumalisImage *src1 = h_vision_extraire(img1, &tmp1);
  const HumalisImage *src2 = h_vision_extraire(img2, &tmp2);
  HumalisMouvement mv;
  char err[256] = {0};
  int rc = hv_mouvement(src1, src2, &mv, err, sizeof err);
  if (tmp1) hv_liberer_image(tmp1);
  if (tmp2) hv_liberer_image(tmp2);
  if (rc != 0) h_erreur("vision : %s.", err[0] ? err : "échec du calcul de mouvement");
  const HChamp champs[] = {
    { .nom = "x", .valeur = h_nombre(mv.x) },
    { .nom = "y", .valeur = h_nombre(mv.y) },
    { .nom = "amplitude", .valeur = h_nombre(mv.amplitude) },
    { .nom = "angle", .valeur = h_nombre(mv.angle) },
  };
  return h_fiche(4, champs);
}
`;
