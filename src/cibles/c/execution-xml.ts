/** Le lecteur et l’écrivain XML du programme C, sans dépendance de parsing. */
export const C_XML = String.raw`
/* ─── Les éléments XML ───────────────────────────────────────────────── */
#define H_XML_PROFONDEUR 256u

typedef struct { const char *s; size_t n, i; HValeur ligne; } HLecteurXml;

static H_SANS_RETOUR void hx_refuser(HValeur ligne, const char *raison, const char *nom) {
  h_ligne = (int)h_en_double(ligne);
  h_erreur("XML, « %s » : %s.", nom, raison);
}

static HXml *hx_element(HValeur v, HValeur ligne) {
  if (v.genre != H_XML) hx_refuser(ligne, "un élément XML est attendu", "élément");
  return (HXml *)v.v.o;
}

static HTexte *hx_texte(HValeur v, HValeur ligne, const char *nom) {
  if (v.genre != H_TEXTE) hx_refuser(ligne, "un texte est attendu", nom);
  return h_t(v);
}

static bool hx_caractere(uint32_t c) {
  return c == 9 || c == 10 || c == 13 || (c >= 32 && c <= 0xd7ff) ||
    (c >= 0xe000 && c <= 0xfffd) || (c >= 0x10000 && c <= 0x10ffff);
}

static bool hx_debut_nom(uint32_t c) {
  return c == ':' || c == '_' || (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') ||
    (c >= 0xc0 && c <= 0xd6) || (c >= 0xd8 && c <= 0xf6) || (c >= 0xf8 && c <= 0x2ff) ||
    (c >= 0x370 && c <= 0x37d) || (c >= 0x37f && c <= 0x1fff) || (c >= 0x200c && c <= 0x200d) ||
    (c >= 0x2070 && c <= 0x218f) || (c >= 0x2c00 && c <= 0x2fef) || (c >= 0x3001 && c <= 0xd7ff) ||
    (c >= 0xf900 && c <= 0xfdcf) || (c >= 0xfdf0 && c <= 0xfffd) || (c >= 0x10000 && c <= 0xeffff);
}

static bool hx_suite_nom(uint32_t c) {
  return hx_debut_nom(c) || c == '-' || c == '.' || (c >= '0' && c <= '9') || c == 0xb7 ||
    (c >= 0x300 && c <= 0x36f) || (c >= 0x203f && c <= 0x2040);
}

static bool hx_nom_valide(const char *s, size_t n) {
  if (!n || !h_utf8_valide((const unsigned char *)s, n)) return false;
  size_t i = 0;
  if (!hx_debut_nom(h_utf8_lire((const unsigned char *)s, n, &i))) return false;
  while (i < n) if (!hx_suite_nom(h_utf8_lire((const unsigned char *)s, n, &i))) return false;
  return true;
}

static void hx_verifier_texte(HTexte *t, HValeur ligne, const char *nom) {
  const unsigned char *s = (const unsigned char *)t->car;
  if (!h_utf8_valide(s, t->octets)) hx_refuser(ligne, "le texte doit être en UTF-8", nom);
  for (size_t i = 0; i < t->octets;) {
    if (!hx_caractere(h_utf8_lire(s, t->octets, &i))) hx_refuser(ligne, "un caractère est interdit dans un document XML", nom);
  }
}

static HValeur hx_neuf(HValeur nom, HValeur attributs) {
  HXml *element = h_allouer(sizeof *element);
  H_NAISSANCE();
  element->tete = (HObjet){1, H_XML};
  element->nom = nom;
  element->attributs = attributs;
  element->contenu = h_liste_vide(0);
  element->parent = NULL;
  h_garder(nom);
  h_garder(attributs);
  h_garder(element->contenu);
  return h_temporaire(h_objet(&element->tete));
}

static bool hx_egal(HValeur a, HValeur b) {
  return h_t(a)->octets == h_t(b)->octets && memcmp(h_t(a)->car, h_t(b)->car, h_t(a)->octets) == 0;
}

static bool hx_commence(const HLecteurXml *x, const char *marque) {
  size_t n = strlen(marque);
  return n <= x->n - x->i && memcmp(x->s + x->i, marque, n) == 0;
}

static bool hx_prendre(HLecteurXml *x, const char *marque) {
  if (!hx_commence(x, marque)) return false;
  x->i += strlen(marque);
  return true;
}

static bool hx_blancs(HLecteurXml *x) {
  size_t avant = x->i;
  while (x->i < x->n && strchr(" \t\r\n", x->s[x->i])) x->i++;
  return x->i != avant;
}

static HValeur hx_lire_nom(HLecteurXml *x) {
  const unsigned char *s = (const unsigned char *)x->s;
  size_t debut = x->i, apres = debut;
  if (debut == x->n || !hx_debut_nom(h_utf8_lire(s, x->n, &apres))) hx_refuser(x->ligne, "un nom XML est attendu", "document");
  x->i = apres;
  while (x->i < x->n && hx_suite_nom(h_utf8_lire(s, x->n, &apres))) x->i = apres;
  return h_texte_n(x->s + debut, x->i - debut);
}

static void hx_reference(HLecteurXml *x, HEcrit *sortie, const char *nom) {
  static const char *entites[] = {"amp;", "lt;", "gt;", "quot;", "apos;"};
  static const char signes[] = "&<>\"'";
  for (size_t i = 0; i < sizeof entites / sizeof *entites; i++) {
    if (hx_prendre(x, entites[i])) {
      h_ecrit(sortie, signes + i, 1);
      return;
    }
  }
  if (hx_prendre(x, "#")) {
    unsigned base = hx_prendre(x, "x") ? 16 : 10;
    size_t debut = x->i;
    uint32_t c = 0;
    while (x->i < x->n && x->s[x->i] != ';') {
      unsigned char signe = (unsigned char)x->s[x->i++];
      unsigned chiffre = (signe >= '0' && signe <= '9') ? signe - '0' :
        (signe >= 'a' && signe <= 'f') ? signe - 'a' + 10 :
        (signe >= 'A' && signe <= 'F') ? signe - 'A' + 10 : 16;
      if (chiffre >= base || c > (0x10ffffu - chiffre) / base) hx_refuser(x->ligne, "référence numérique XML invalide", nom);
      c = c * base + chiffre;
    }
    if (x->i == debut || !hx_prendre(x, ";") || !hx_caractere(c)) hx_refuser(x->ligne, "référence numérique XML invalide", nom);
    h_ecrit_car(sortie, c);
    return;
  }
  hx_refuser(x->ligne, "entité inconnue ; seules les entités XML prédéfinies et numériques sont permises", nom);
}

static HValeur hx_texte_lu(HLecteurXml *x, char delimiteur, bool attribut, const char *nom) {
  HEcrit e;
  h_ecrit_debut(&e, 32);
  while (x->i < x->n && x->s[x->i] != delimiteur) {
    if (!attribut && hx_commence(x, "]]>")) hx_refuser(x->ligne, "la fin CDATA ne peut pas apparaître dans le texte", nom);
    char c = x->s[x->i++];
    if (c == '&') hx_reference(x, &e, nom);
    else {
      if (attribut && c == '<') hx_refuser(x->ligne, "le signe < doit être échappé dans un attribut", nom);
      if (attribut && (c == '\n' || c == '\t')) c = ' ';
      h_ecrit(&e, &c, 1);
    }
  }
  return h_ecrit_fin(&e);
}

static HValeur hx_attribut_lu(HLecteurXml *x, const char *nom) {
  hx_blancs(x);
  if (!hx_prendre(x, "=")) hx_refuser(x->ligne, "il manque le signe = d’un attribut", nom);
  hx_blancs(x);
  if (x->i == x->n || (x->s[x->i] != '\'' && x->s[x->i] != '"')) hx_refuser(x->ligne, "la valeur d’un attribut doit être entre guillemets", nom);
  char quote = x->s[x->i++];
  HValeur v = hx_texte_lu(x, quote, true, nom);
  if (x->i == x->n) hx_refuser(x->ligne, "un attribut n’est pas fermé", nom);
  x->i++;
  return v;
}

/* Au-delà de ce nombre d’attributs, les doublons se cherchent une fois, dans les noms triés : comparer chaque attribut
   à tous les précédents coûtait n²/2 comparaisons (40 000 attributs, 10 secondes). */
#define H_XML_ATTRIBUTS_COMPARES 32u

static int hx_comparer_noms(const void *a, const void *b) {
  const HTexte *g = *(const HTexte *const *)a, *d = *(const HTexte *const *)b;
  if (g->octets != d->octets) return g->octets < d->octets ? -1 : 1;
  return memcmp(g->car, d->car, g->octets);
}

static void hx_verifier_doublons(HValeur attributs, HValeur ligne) {
  HListe *liste = h_l(attributs);
  if (liste->nombre <= H_XML_ATTRIBUTS_COMPARES) return;
  HTexte **noms = h_bloc(liste->nombre * sizeof *noms);
  for (size_t i = 0; i < liste->nombre; i++) noms[i] = h_t(h_l(liste->elements[i])->elements[0]);
  qsort(noms, liste->nombre, sizeof *noms, hx_comparer_noms);
  for (size_t i = 1; i < liste->nombre; i++) {
    if (hx_comparer_noms(&noms[i - 1], &noms[i]) == 0) hx_refuser(ligne, "un attribut est présent deux fois", noms[i]->car);
  }
}

static void hx_ajouter_attribut(HValeur attributs, HValeur cle, HValeur valeur, HValeur ligne, const char *nom) {
  HTexte *c = hx_texte(cle, ligne, nom);
  HListe *liste = h_l(attributs);
  for (size_t i = 0; i < liste->nombre && liste->nombre < H_XML_ATTRIBUTS_COMPARES; i++) {
    if (hx_egal(h_l(liste->elements[i])->elements[0], cle)) hx_refuser(ligne, "un attribut est présent deux fois", h_t(cle)->car);
  }
  if (!hx_nom_valide(c->car, c->octets)) hx_refuser(ligne, "nom d’attribut XML invalide", c->car);
  hx_verifier_texte(hx_texte(valeur, ligne, c->car), ligne, c->car);
  HValeur paire[] = { cle, valeur };
  h_liste_pousser(liste, h_liste(2, paire));
}

static void hx_declaration(HLecteurXml *x) {
  if (!hx_blancs(x)) hx_refuser(x->ligne, "déclaration XML incomplète", "document");
  HValeur cle = hx_lire_nom(x);
  HValeur version = hx_attribut_lu(x, "déclaration");
  if (strcmp(h_t(cle)->car, "version") || strcmp(h_t(version)->car, "1.0")) hx_refuser(x->ligne, "la déclaration doit indiquer XML 1.0", "document");
  unsigned ordre = 0;
  while (hx_blancs(x) && !hx_commence(x, "?>")) {
    const char *nom = h_t(hx_lire_nom(x))->car;
    const char *valeur = h_t(hx_attribut_lu(x, "déclaration"))->car;
    if (!strcmp(nom, "encoding") && ordre == 0 && (!strcmp(valeur, "UTF-8") || !strcmp(valeur, "utf-8"))) ordre = 1;
    else if (!strcmp(nom, "standalone") && ordre < 2 && (!strcmp(valeur, "yes") || !strcmp(valeur, "no"))) ordre = 2;
    else hx_refuser(x->ligne, "déclaration XML invalide ; utilisez UTF-8", nom);
  }
  if (!hx_prendre(x, "?>")) hx_refuser(x->ligne, "la déclaration XML n’est pas fermée", "document");
}

static bool hx_annexe(HLecteurXml *x, const char *nom) {
  if (hx_commence(x, "<!DOCTYPE")) hx_refuser(x->ligne, "DOCTYPE et les DTD sont interdits", nom);
  if (hx_prendre(x, "<!--")) {
    const char *fin = strstr(x->s + x->i, "--");
    if (!fin || fin[2] != '>') hx_refuser(x->ligne, "commentaire XML invalide", nom);
    x->i = (size_t)(fin - x->s) + 3;
    return true;
  }
  if (hx_prendre(x, "<?")) {
    const char *cible = h_t(hx_lire_nom(x))->car;
    if ((cible[0] == 'x' || cible[0] == 'X') && strlen(cible) == 3 &&
        (cible[1] == 'm' || cible[1] == 'M') && (cible[2] == 'l' || cible[2] == 'L')) {
      hx_refuser(x->ligne, "la déclaration XML doit être au début du document", nom);
    }
    if (!hx_commence(x, "?>") && !hx_blancs(x)) hx_refuser(x->ligne, "instruction XML invalide", nom);
    const char *fin = strstr(x->s + x->i, "?>");
    if (!fin) hx_refuser(x->ligne, "instruction XML non fermée", nom);
    x->i = (size_t)(fin - x->s) + 2;
    return true;
  }
  return false;
}

static void hx_pousser(HXml *parent, HValeur morceau) {
  if (morceau.genre == H_XML) ((HXml *)morceau.v.o)->parent = parent;
  h_liste_pousser(h_l(parent->contenu), morceau);
}

static HValeur hx_lire_element(HLecteurXml *x, unsigned profondeur) {
  if (!hx_prendre(x, "<")) hx_refuser(x->ligne, "il manque un élément racine", "document");
  HValeur nom = hx_lire_nom(x);
  const char *nom_c = h_t(nom)->car;
  if (profondeur > H_XML_PROFONDEUR) hx_refuser(x->ligne, "la profondeur dépasse 256 éléments", nom_c);
  HValeur attributs = h_liste_vide(0);
  HValeur valeur = hx_neuf(nom, attributs);
  HXml *element = (HXml *)valeur.v.o;
  for (;;) {
    bool espace = hx_blancs(x);
    if (hx_prendre(x, "/>")) {
      hx_verifier_doublons(attributs, x->ligne);
      return valeur;
    }
    if (hx_prendre(x, ">")) {
      hx_verifier_doublons(attributs, x->ligne);
      break;
    }
    if (!espace) hx_refuser(x->ligne, "séparez les attributs par un espace", nom_c);
    HValeur cle = hx_lire_nom(x);
    hx_ajouter_attribut(attributs, cle, hx_attribut_lu(x, nom_c), x->ligne, nom_c);
  }
  while (x->i < x->n) {
    if (hx_prendre(x, "</")) {
      HValeur fin = hx_lire_nom(x);
      hx_blancs(x);
      if (!hx_egal(fin, nom) || !hx_prendre(x, ">")) hx_refuser(x->ligne, "la balise de fermeture ne correspond pas", nom_c);
      return valeur;
    }
    if (hx_annexe(x, nom_c)) continue;
    if (hx_prendre(x, "<![CDATA[")) {
      const char *fin = strstr(x->s + x->i, "]]>");
      if (!fin) hx_refuser(x->ligne, "la section CDATA n’est pas fermée", nom_c);
      hx_pousser(element, h_texte_n(x->s + x->i, (size_t)(fin - x->s) - x->i));
      x->i = (size_t)(fin - x->s) + 3;
    } else if (hx_commence(x, "<")) hx_pousser(element, hx_lire_element(x, profondeur + 1));
    else hx_pousser(element, hx_texte_lu(x, '<', false, nom_c));
  }
  hx_refuser(x->ligne, "la balise n’est pas fermée", nom_c);
}

HValeur h_lire_xml(HValeur texte, HValeur ligne) {
  HTexte *source = hx_texte(texte, ligne, "document");
  hx_verifier_texte(source, ligne, "document");
  if (memchr(source->car, '\r', source->octets)) {
    char *normal = h_bloc(source->octets + 1);
    size_t n = 0;
    for (size_t i = 0; i < source->octets; i++) {
      char c = source->car[i];
      if (c == '\r' && i + 1 < source->octets && source->car[i + 1] == '\n') continue;
      normal[n++] = c == '\r' ? '\n' : c;
    }
    normal[n] = '\0';
    source = h_t(h_texte_n(normal, n));
  }
  HLecteurXml x = {source->car, source->octets, 0, ligne};
  hx_prendre(&x, "\xef\xbb\xbf");
  if (hx_commence(&x, "<?xml") && x.i + 5 < x.n && strchr(" \t\n", x.s[x.i + 5])) {
    x.i += 5;
    hx_declaration(&x);
  }
  do hx_blancs(&x); while (hx_annexe(&x, "document"));
  HValeur racine = hx_lire_element(&x, 1);
  do hx_blancs(&x); while (hx_annexe(&x, "document"));
  if (x.i != x.n) hx_refuser(ligne, "du contenu suit l’élément racine", "document");
  return racine;
}

HValeur h_creer_xml(HValeur nom, HValeur texte, HValeur paires, HValeur ligne) {
  HTexte *n = hx_texte(nom, ligne, "nom");
  if (!hx_nom_valide(n->car, n->octets)) hx_refuser(ligne, "nom d’élément XML invalide", n->car);
  if (paires.genre != H_LISTE) hx_refuser(ligne, "une liste d’attributs est attendue", n->car);
  HValeur attributs = h_liste_vide(h_l(paires)->nombre);
  for (size_t i = 0; i < h_l(paires)->nombre; i++) {
    HValeur paire = h_l(paires)->elements[i];
    if (paire.genre != H_LISTE || h_l(paire)->nombre != 2) hx_refuser(ligne, "un attribut associe deux textes", n->car);
    const HValeur *membres = h_l(paire)->elements;
    hx_ajouter_attribut(attributs, membres[0], membres[1], ligne, n->car);
  }
  hx_verifier_doublons(attributs, ligne);
  HValeur valeur = hx_neuf(nom, attributs);
  if (texte.genre != H_RIEN) {
    hx_verifier_texte(hx_texte(texte, ligne, n->car), ligne, n->car);
    hx_pousser((HXml *)valeur.v.o, texte);
  }
  return valeur;
}

HValeur h_nom_xml(HValeur element, HValeur ligne) { return hx_element(element, ligne)->nom; }

static void hx_texte_entier(HEcrit *e, HXml *element) {
  HListe *contenu = h_l(element->contenu);
  for (size_t i = 0; i < contenu->nombre; i++) {
    HValeur v = contenu->elements[i];
    if (v.genre == H_TEXTE) h_ecrit_texte(e, v);
    else hx_texte_entier(e, (HXml *)v.v.o);
  }
}

HValeur h_texte_xml(HValeur element, HValeur ligne) {
  HXml *x = hx_element(element, ligne);
  HEcrit e;
  h_ecrit_debut(&e, 32);
  hx_texte_entier(&e, x);
  return h_ecrit_fin(&e);
}

static HValeur hx_enfants(HValeur nom, HValeur element, HValeur ligne, bool premier) {
  HListe *contenu = h_l(hx_element(element, ligne)->contenu);
  if (nom.genre != H_RIEN) hx_texte(nom, ligne, "nom de l’enfant");
  HValeur r = premier ? H_RIEN_V : h_liste_vide(0);
  for (size_t i = 0; i < contenu->nombre; i++) {
    HValeur v = contenu->elements[i];
    if (v.genre == H_XML && (nom.genre == H_RIEN || hx_egal(((HXml *)v.v.o)->nom, nom))) {
      if (premier) return v;
      h_liste_pousser(h_l(r), v);
    }
  }
  return r;
}

HValeur h_enfants_xml(HValeur e, HValeur ligne) { return hx_enfants(H_RIEN_V, e, ligne, false); }
HValeur h_enfants_xml_nom(HValeur n, HValeur e, HValeur ligne) { return hx_enfants(n, e, ligne, false); }
HValeur h_premier_enfant_xml(HValeur n, HValeur e, HValeur ligne) { return hx_enfants(n, e, ligne, true); }

HValeur h_attribut_xml(HValeur nom, HValeur element, HValeur ligne) {
  hx_texte(nom, ligne, "nom de l’attribut");
  HListe *attributs = h_l(hx_element(element, ligne)->attributs);
  for (size_t i = 0; i < attributs->nombre; i++) {
    HValeur *paire = h_l(attributs->elements[i])->elements;
    if (hx_egal(paire[0], nom)) return paire[1];
  }
  return H_RIEN_V;
}

HValeur h_a_attribut_xml(HValeur element, HValeur nom, HValeur ligne) {
  return h_booleen(h_attribut_xml(nom, element, ligne).genre != H_RIEN);
}

static HValeur hx_copier(HXml *source, unsigned profondeur, HValeur ligne) {
  if (profondeur > H_XML_PROFONDEUR) hx_refuser(ligne, "la profondeur dépasse 256 éléments", h_t(source->nom)->car);
  HValeur valeur = hx_neuf(source->nom, source->attributs);
  HXml *copie = (HXml *)valeur.v.o;
  HListe *contenu = h_l(source->contenu);
  for (size_t i = 0; i < contenu->nombre; i++) {
    HValeur v = contenu->elements[i];
    hx_pousser(copie, v.genre == H_XML ? hx_copier((HXml *)v.v.o, profondeur + 1, ligne) : v);
  }
  return valeur;
}

HValeur h_ajouter_xml(HValeur enfant, HValeur parent, HValeur ligne) {
  HXml *p = hx_element(parent, ligne);
  unsigned profondeur = 1;
  for (HXml *a = p; a; a = a->parent) profondeur++;
  hx_pousser(p, hx_copier(hx_element(enfant, ligne), profondeur, ligne));
  return parent;
}

static void hx_echapper(HEcrit *e, HValeur v, bool attribut) {
  const HTexte *t = h_t(v);
  for (size_t i = 0; i < t->octets; i++) {
    char c = t->car[i];
    const char *suite = c == '&' ? "&amp;" : c == '<' ? "&lt;" : c == '>' ? "&gt;" :
      attribut && c == '"' ? "&quot;" : c == '\r' ? "&#13;" :
      attribut && c == '\n' ? "&#10;" : attribut && c == '\t' ? "&#9;" : NULL;
    if (suite) h_ecrit_c(e, suite);
    else h_ecrit(e, &c, 1);
  }
}

static void hx_ecrire(HEcrit *e, HXml *x) {
  h_ecrit_c(e, "<");
  h_ecrit_texte(e, x->nom);
  HListe *attributs = h_l(x->attributs);
  for (size_t i = 0; i < attributs->nombre; i++) {
    HValeur *paire = h_l(attributs->elements[i])->elements;
    h_ecrit_c(e, " ");
    h_ecrit_texte(e, paire[0]);
    h_ecrit_c(e, "=\"");
    hx_echapper(e, paire[1], true);
    h_ecrit_c(e, "\"");
  }
  HListe *contenu = h_l(x->contenu);
  if (!contenu->nombre) {
    h_ecrit_c(e, "/>");
    return;
  }
  h_ecrit_c(e, ">");
  for (size_t i = 0; i < contenu->nombre; i++) {
    HValeur v = contenu->elements[i];
    if (v.genre == H_TEXTE) hx_echapper(e, v, false);
    else hx_ecrire(e, (HXml *)v.v.o);
  }
  h_ecrit_c(e, "</");
  h_ecrit_texte(e, x->nom);
  h_ecrit_c(e, ">");
}

HValeur h_en_xml(HValeur element, HValeur ligne) {
  HXml *x = hx_element(element, ligne);
  HEcrit e;
  h_ecrit_debut(&e, 64);
  h_ecrit_c(&e, "<?xml version=\"1.0\" encoding=\"UTF-8\"?>");
  hx_ecrire(&e, x);
  return h_ecrit_fin(&e);
}
`;
