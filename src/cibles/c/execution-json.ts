/**
 * humalis.c, cinquième partie : « afficher » (le même texte que console.log de Node), le JSON, les dictionnaires,
 * « noter », l'empreinte SHA-256, base64 et l'identifiant unique.
 */
import { chaineC } from './noms.js';
import { MOTS_SECRETS, SECRET_MASQUE } from '../commun/journal.js';

/** La décomposition Unicode du compilateur fournit les lettres ASCII accentuées au C et à la carte. */
function lettresDuJournalC(): string {
  const groupes = new Map<string, number[]>();
  for (let code = 128; code <= 0xffff; code++) {
    const lettre = String.fromCharCode(code).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (!/^[a-z]$/i.test(lettre)) continue;
    const groupe = groupes.get(lettre) ?? [];
    groupe.push(code);
    groupes.set(lettre, groupe);
  }
  return [...groupes].map(([lettre, codes]) => '    ' + codes.map((code) => 'case 0x' + code.toString(16) + ':').join(' ') + " return '" + lettre + "';").join('\n');
}

export const C_JSON = String.raw`
/* ─── « afficher » : le texte de console.log ──────────────────────────── */

typedef struct { int profondeur_courante; int retrait; } HInspection;

/** Un texte entre guillemets, comme Node l'écrit dans une liste. */
static void h_ecrit_cite(HEcrit *e, HValeur t) {
  HTexte *x = h_t(t);
  char guillemet = '\'';
  if (memchr(x->car, '\'', x->octets)) {
    if (!memchr(x->car, '"', x->octets)) guillemet = '"';
    else if (!memchr(x->car, '\x60', x->octets)) guillemet = '\x60';
  }
  h_ecrit(e, &guillemet, 1);
  for (size_t i = 0; i < x->octets; i++) {
    unsigned char c = (unsigned char)x->car[i];
    char tampon[8];
    if (c == (unsigned char)guillemet || c == '\\') { tampon[0] = '\\'; tampon[1] = (char)c; h_ecrit(e, tampon, 2); }
    else if (c == '\n') h_ecrit_c(e, "\\n");
    else if (c == '\t') h_ecrit_c(e, "\\t");
    else if (c == '\r') h_ecrit_c(e, "\\r");
    else if (c == '\b') h_ecrit_c(e, "\\b");
    else if (c == '\f') h_ecrit_c(e, "\\f");
    else if (c == '\v') h_ecrit_c(e, "\\x0B");
    else if (c < 0x20 || c == 0x7F) { snprintf(tampon, sizeof tampon, "\\x%02X", c); h_ecrit_c(e, tampon); }
    else h_ecrit(e, (const char *)&x->car[i], 1);
  }
  h_ecrit(e, &guillemet, 1);
}

static bool h_identifiant_js(const HTexte *k) {
  if (k->octets == 0) return false;
  for (size_t i = 0; i < k->octets; i++) {
    char c = k->car[i];
    bool lettre = (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || c == '_';
    if (!(lettre || (i > 0 && c >= '0' && c <= '9'))) return false;
  }
  return true;
}

static HValeur h_inspecter(HValeur v, int profondeur, HInspection *ctx, bool haut);

/** Les éléments d'une liste de plus de six éléments, rangés en colonnes (groupArrayElements de Node). */
static size_t h_grouper_colonnes(HValeur *sortie, size_t total, bool plus, HListe *source, HInspection *ctx) {
  size_t n = plus ? total - 1 : total;
  size_t somme = 0, plus_long = 0;
  size_t *largeurs = h_bloc((total + 1) * sizeof *largeurs);
  for (size_t i = 0; i < n; i++) {
    largeurs[i] = h_t(sortie[i])->unites;
    somme += largeurs[i] + 2;
    if (plus_long < largeurs[i]) plus_long = largeurs[i];
  }
  size_t vrai_max = plus_long + 2;
  if (!(vrai_max * 3 + (size_t)ctx->retrait < 80 && ((double)somme / (double)vrai_max > 5 || plus_long <= 6))) return total;
  double biais = sqrt((double)vrai_max - (double)somme / (double)total);
  double max_biaise = (double)vrai_max - 3 - biais;
  if (max_biaise < 1) max_biaise = 1;
  double colonnes_d = round(sqrt(2.5 * max_biaise * (double)n) / max_biaise);
  double c2 = floor((80.0 - ctx->retrait) / (double)vrai_max);
  if (c2 < colonnes_d) colonnes_d = c2;
  if (12 < colonnes_d) colonnes_d = 12;
  if (15 < colonnes_d) colonnes_d = 15;
  if (colonnes_d <= 1) return total;
  size_t colonnes = (size_t)colonnes_d;
  size_t *max_colonne = h_bloc(colonnes * sizeof *max_colonne);
  for (size_t i = 0; i < colonnes; i++) {
    size_t ligne = 0;
    for (size_t j = i; j < total; j += colonnes) if (j < n && largeurs[j] > ligne) ligne = largeurs[j];
    max_colonne[i] = ligne + 2;
  }
  bool a_droite = true;
  for (size_t i = 0; i < source->nombre && i < total; i++) if (!h_est_nombre(source->elements[i])) { a_droite = false; break; }
  HValeur *lignes = h_bloc((n / colonnes + 3) * sizeof *lignes);
  size_t nl = 0;
  for (size_t i = 0; i < n; i += colonnes) {
    size_t max = i + colonnes < n ? i + colonnes : n;
    HEcrit e;
    h_ecrit_debut(&e, 80);
    size_t j = i;
    for (; j < max - 1; j++) {
      size_t largeur = max_colonne[j - i], ecrit = largeurs[j] + 2;
      if (a_droite) for (size_t k = ecrit; k < largeur; k++) h_ecrit_c(&e, " ");
      h_ecrit_texte(&e, sortie[j]);
      h_ecrit_c(&e, ", ");
      if (!a_droite) for (size_t k = ecrit; k < largeur; k++) h_ecrit_c(&e, " ");
    }
    if (a_droite) for (size_t k = largeurs[j]; k < max_colonne[j - i] - 2; k++) h_ecrit_c(&e, " ");
    h_ecrit_texte(&e, sortie[j]);
    lignes[nl++] = h_ecrit_fin(&e);
  }
  if (plus) lignes[nl++] = sortie[n];
  for (size_t i = 0; i < nl; i++) sortie[i] = lignes[i];
  return nl;
}

/** reduceToSingleString de Node : une seule ligne si elle tient, sinon une entrée par ligne. */
static HValeur h_reduire(HValeur *sortie, size_t n, const char *ouvre, const char *ferme, int profondeur, HInspection *ctx, HListe *source, bool plus) {
  size_t m = n;
  if (source && n > 6) m = h_grouper_colonnes(sortie, n, plus, source, ctx);
  HEcrit e;
  h_ecrit_debut(&e, 64);
  if (ctx->profondeur_courante - profondeur < 3 && m == n) {
    size_t debut = n + (size_t)ctx->retrait + strlen(ouvre) + 10;
    size_t total = n + debut;
    bool tient = total + n <= 80;
    for (size_t i = 0; tient && i < n; i++) {
      total += h_t(sortie[i])->unites;
      if (total > 80) tient = false;
    }
    for (size_t i = 0; tient && i < n; i++) if (memchr(h_t(sortie[i])->car, '\n', h_t(sortie[i])->octets)) tient = false;
    if (tient) {
      h_ecrit_c(&e, ouvre);
      h_ecrit_c(&e, " ");
      for (size_t i = 0; i < n; i++) {
        if (i) h_ecrit_c(&e, ", ");
        h_ecrit_texte(&e, sortie[i]);
      }
      h_ecrit_c(&e, " ");
      h_ecrit_c(&e, ferme);
      return h_ecrit_fin(&e);
    }
  }
  h_ecrit_c(&e, ouvre);
  for (size_t i = 0; i < m; i++) {
    h_ecrit_c(&e, i ? ",\n" : "\n");
    for (int k = 0; k < ctx->retrait + 2; k++) h_ecrit_c(&e, " ");
    h_ecrit_texte(&e, sortie[i]);
  }
  h_ecrit_c(&e, "\n");
  for (int k = 0; k < ctx->retrait; k++) h_ecrit_c(&e, " ");
  h_ecrit_c(&e, ferme);
  return h_ecrit_fin(&e);
}

static HValeur h_inspecter_octets(HValeur v, int profondeur, HInspection *ctx) {
  HOctets *o = h_o(v);
  if (o->nombre == 0) return h_texte("[]");
  if (profondeur > 2) return h_texte("[Array]");
  size_t n = o->nombre < 100 ? o->nombre : 100;
  HValeur morceaux[101], elements[100];
  HListe source = { .nombre = n, .elements = elements };
  ctx->profondeur_courante = profondeur + 1;
  for (size_t i = 0; i < n; i++) {
    char chiffre[4];
    int longueur = snprintf(chiffre, sizeof chiffre, "%u", (unsigned)o->donnees[i]);
    morceaux[i] = h_texte_n(chiffre, (size_t)longueur);
    elements[i] = h_entier(o->donnees[i]);
  }
  if (o->nombre > 100) {
    char suite[48];
    size_t reste = o->nombre - 100;
    int longueur = snprintf(suite, sizeof suite, "... %zu more item%s", reste, reste > 1 ? "s" : "");
    morceaux[n++] = h_texte_n(suite, (size_t)longueur);
  }
  return h_reduire(morceaux, n, "[", "]", profondeur + 1, ctx, &source, o->nombre > 100);
}

static HValeur h_inspecter(HValeur v, int profondeur, HInspection *ctx, bool haut) {
  char nombre[40];
  switch (v.genre) {
    case H_RIEN: return h_texte("null");
    case H_BOOLEEN: return h_texte(v.v.b ? "vrai" : "faux");
    case H_NOMBRE: case H_ENTIER:
      h_nombre_ecrit(v, nombre);
      return h_texte_n(nombre, strlen(nombre));
    case H_TEXTE: {
      if (haut) return v;
      HEcrit e;
      h_ecrit_debut(&e, h_t(v)->octets + 4);
      h_ecrit_cite(&e, v);
      return h_ecrit_fin(&e);
    }
    case H_DECIMAL: return h_formater_decimal(v, H_RIEN_V);
    case H_OCTETS: return h_inspecter_octets(v, profondeur, ctx);
    case H_FONCTION: {
      HFonction *f = (HFonction *)v.v.o;
      HEcrit e;
      h_ecrit_debut(&e, 32);
      if (f->nom && f->nom[0]) { h_ecrit_c(&e, "[Function: "); h_ecrit_c(&e, f->nom); h_ecrit_c(&e, "]"); }
      else h_ecrit_c(&e, "[Function (anonymous)]");
      return h_ecrit_fin(&e);
    }
    case H_XML: return h_en_xml(v, h_entier(h_ligne));
    case H_CANAL: return h_texte("CanalHumalis {}");
    case H_TACHE: return h_texte("Tache {}");
    case H_SUITE: return h_texte("Object [Generator] {}");
    case H_EXTERNE: return ((HObjetExterne *)v.v.o)->en_texte ? ((HObjetExterne *)v.v.o)->en_texte(v.v.o) : h_texte("{}");
    /* Une fiche à forme fixe est convertie en fiche avant d'arriver ici (programme.c). */
    case H_FORME: return h_texte("{}");
    case H_LISTE: {
      HListe *l = h_l(v);
      if (l->nombre == 0) return h_texte("[]");
      if (profondeur > 2) return h_texte("[Array]");
      ctx->profondeur_courante = profondeur + 1;
      size_t n = l->nombre > 100 ? 100 : l->nombre;
      HValeur *sortie = h_bloc((n + 2) * sizeof *sortie);
      for (size_t i = 0; i < n; i++) {
        ctx->retrait += 2;
        sortie[i] = h_inspecter(l->elements[i], profondeur + 1, ctx, false);
        ctx->retrait -= 2;
      }
      size_t total = n;
      if (l->nombre > 100) {
        char reste[80];
        size_t r = l->nombre - 100;
        snprintf(reste, sizeof reste, "... %zu more item%s", r, r > 1 ? "s" : "");
        sortie[total++] = h_texte_n(reste, strlen(reste));
      }
      return h_reduire(sortie, total, "[", "]", profondeur + 1, ctx, l, l->nombre > 100);
    }
    case H_DICO: {
      HDico *d = h_d(v);
      if (d->nombre == 0) return h_texte("{}");
      if (profondeur > 2) return h_texte("[Object]");
      ctx->profondeur_courante = profondeur + 1;
      size_t *ordre = h_ordre_js(d, NULL);
      HValeur *sortie = h_bloc((d->nombre + 1) * sizeof *sortie);
      for (size_t a = 0; a < d->nombre; a++) {
        size_t i = ordre[a];
        HEcrit e;
        h_ecrit_debut(&e, 32);
        HValeur cle = h_objet(&d->cles[i]->tete);
        if (h_identifiant_js(d->cles[i])) h_ecrit_texte(&e, cle);
        else h_ecrit_cite(&e, cle);
        h_ecrit_c(&e, ": ");
        ctx->retrait += 2;
        h_ecrit_texte(&e, h_inspecter(d->valeurs[i], profondeur + 1, ctx, false));
        ctx->retrait -= 2;
        sortie[a] = h_ecrit_fin(&e);
      }
      return h_reduire(sortie, d->nombre, "{", "}", profondeur + 1, ctx, NULL, false);
    }
  }
  return h_texte("");
}

void h_afficher(HValeur v, bool erreur) {
  /* Un objet d'un module à part (un tableau de données) s'écrit lui-même. */
  if (v.genre == H_EXTERNE && ((HObjetExterne *)v.v.o)->en_texte) v = ((HObjetExterne *)v.v.o)->en_texte(v.v.o);
  HInspection ctx = { 0, 0 };
  HValeur t = h_inspecter(v, 0, &ctx, true);
#ifdef H_CARTE
  hcs_ligne(h_t(t)->car, h_t(t)->octets, erreur);
#else
  FILE *f = erreur ? stderr : stdout;
  if (erreur) fflush(stdout);
  fwrite(h_t(t)->car, 1, h_t(t)->octets, f);
  fputc('\n', f);
#endif
}

/* ─── Le JSON ─────────────────────────────────────────────────────────── */

static void h_ecrit_json_texte(HEcrit *e, const HTexte *x) {
  h_ecrit_c(e, "\"");
  size_t debut = 0;
  for (size_t i = 0; i < x->octets; i++) {
    unsigned char c = (unsigned char)x->car[i];
    const char *echappe = NULL;
    char tampon[8];
    if (c == '"') echappe = "\\\"";
    else if (c == '\\') echappe = "\\\\";
    else if (c == '\n') echappe = "\\n";
    else if (c == '\r') echappe = "\\r";
    else if (c == '\t') echappe = "\\t";
    else if (c == '\b') echappe = "\\b";
    else if (c == '\f') echappe = "\\f";
    else if (c < 0x20) { snprintf(tampon, sizeof tampon, "\\u%04x", c); echappe = tampon; }
    if (echappe) {
      h_ecrit(e, x->car + debut, i - debut);
      h_ecrit_c(e, echappe);
      debut = i + 1;
    }
  }
  h_ecrit(e, x->car + debut, x->octets - debut);
  h_ecrit_c(e, "\"");
}

static int h_comparer_cles(const void *a, const void *b, const HDico *d) {
  size_t i = *(const size_t *)a, j = *(const size_t *)b;
  return h_comparer_utf16(h_objet(&d->cles[i]->tete), h_objet(&d->cles[j]->tete));
}

static char h_caractere_journal(uint32_t c) {
  if (c < 128) return c == 0 ? '~' : (char)c;
  switch (c) {
${lettresDuJournalC()}
    default: return '~';
  }
}

static bool h_alphanumerique_journal(char c) {
  return (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9');
}

/* Le motif du journal : un mot secret entier, y compris dans un nom à plusieurs mots. */
static bool h_mot_secret_journal(const char *nom) {
  static const char *const mots[] = { ${MOTS_SECRETS.map(chaineC).join(', ')} };
  for (const char *p = nom; *p; p++) {
    if (p != nom && h_alphanumerique_journal(p[-1])) continue;
    for (size_t i = 0; i < sizeof mots / sizeof mots[0]; i++) {
      size_t longueur = strlen(mots[i]);
      if (strncmp(p, mots[i], longueur) == 0 && !h_alphanumerique_journal(p[longueur])) return true;
    }
  }
  return false;
}

static bool h_secret_journal(const char *nom, size_t longueur) {
  if (longueur == 0) return false;
  HEcrit simple, separe;
  h_ecrit_debut(&simple, longueur);
  h_ecrit_debut(&separe, longueur);
  char precedent = 0;
  bool compose = false;
  for (size_t i = 0; i < longueur;) {
    uint32_t cp = h_utf8_lire((const unsigned char *)nom, longueur, &i);
    if (cp >= 0x0300 && cp <= 0x036f) continue;
    char c = h_caractere_journal(cp);
    char minuscule = c;
    if (c >= 'A' && c <= 'Z') {
      minuscule = (char)(c - 'A' + 'a');
      if (h_alphanumerique_journal(precedent)) {
        h_ecrit_c(&separe, "_");
        compose = true;
      }
    }
    h_ecrit(&simple, &minuscule, 1);
    h_ecrit(&separe, &minuscule, 1);
    precedent = c;
  }
  h_ecrit(&simple, "", 1);
  h_ecrit(&separe, "", 1);
  return h_mot_secret_journal(simple.bloc->memoire) || (compose && h_mot_secret_journal(separe.bloc->memoire));
}

static const char H_SECRET_MASQUE[] = ${chaineC(SECRET_MASQUE)};

#define H_JSON_PROFONDEUR 512u

static size_t *h_json_ordre_dico(HDico *d, bool trier) {
  size_t *depart = NULL;
  if (trier) {
    depart = h_bloc((d->nombre + 1) * sizeof *depart);
    for (size_t i = 0; i < d->nombre; i++) depart[i] = i;
    if (d->nombre > 1) {
      size_t *aide = h_bloc(d->nombre * sizeof *aide);
      for (size_t largeur = 1; largeur < d->nombre; largeur *= 2) {
        for (size_t g = 0; g < d->nombre; g += 2 * largeur) {
          size_t m = g + largeur < d->nombre ? g + largeur : d->nombre, f = g + 2 * largeur < d->nombre ? g + 2 * largeur : d->nombre;
          size_t i = g, j = m, k = g;
          while (i < m && j < f) aide[k++] = h_comparer_cles(&depart[j], &depart[i], d) < 0 ? depart[j++] : depart[i++];
          while (i < m) aide[k++] = depart[i++];
          while (j < f) aide[k++] = depart[j++];
        }
        memcpy(depart, aide, d->nombre * sizeof *depart);
      }
    }
  }
  return h_ordre_js(d, depart);
}

static void h_ecrit_json_scalaire(HEcrit *e, HValeur v) {
  char nombre[40];
  switch (v.genre) {
    case H_RIEN: case H_FONCTION: h_ecrit_c(e, "null"); break;
    case H_XML: h_ecrit_json_texte(e, h_t(h_en_xml(v, h_entier(h_ligne)))); break;
    case H_CANAL: case H_TACHE: case H_SUITE: case H_EXTERNE: h_ecrit_c(e, "{}"); break;
    case H_BOOLEEN: h_ecrit_c(e, v.v.b ? "true" : "false"); break;
    case H_NOMBRE: case H_ENTIER:
      if (v.genre == H_NOMBRE && !isfinite(v.v.n)) { h_ecrit_c(e, "null"); break; }
      h_nombre_ecrit(v, nombre);
      h_ecrit_c(e, nombre);
      break;
    case H_TEXTE: h_ecrit_json_texte(e, h_t(v)); break;
    case H_DECIMAL:
      h_ecrit_c(e, "\"");
      h_ecrit_decimal(e, h_decimal_lu(v), false);
      h_ecrit_c(e, "\"");
      break;
    case H_OCTETS: {
      HOctets *o = h_o(v);
      h_ecrit_c(e, "[");
      for (size_t i = 0; i < o->nombre; i++) {
        snprintf(nombre, sizeof nombre, "%u", (unsigned)o->donnees[i]);
        if (i > 0) h_ecrit_c(e, ",");
        h_ecrit_c(e, nombre);
      }
      h_ecrit_c(e, "]");
      break;
    }
    default: break;
  }
}

typedef struct {
  HValeur conteneur;
  size_t *ordre;
  size_t pos;
  size_t nombre;
  bool est_dico;
  bool premier;
} HEcritJsonCadre;

static void h_ecrit_json_iteratif(HEcrit *e, HValeur racine, bool trier) {
  size_t cap = 16, n = 0;
  HEcritJsonCadre *pile = h_bloc(cap * sizeof *pile);
  HValeur courant = racine;
  for (;;) {
    if (courant.genre == H_LISTE || courant.genre == H_DICO) {
      if (n >= H_JSON_PROFONDEUR) h_erreur("« en json de » : la valeur dépasse 512 niveaux imbriqués.");
      if (n == cap) {
        size_t nouv_cap = cap * 2;
        if (nouv_cap > H_JSON_PROFONDEUR + 1) nouv_cap = H_JSON_PROFONDEUR + 1;
        HEcritJsonCadre *nouv = h_bloc(nouv_cap * sizeof *nouv);
        memcpy(nouv, pile, n * sizeof *nouv);
        pile = nouv;
        cap = nouv_cap;
      }
      if (courant.genre == H_LISTE) {
        h_ecrit_c(e, "[");
        pile[n++] = (HEcritJsonCadre){ courant, NULL, 0, h_l(courant)->nombre, false, true };
      } else {
        HDico *d = h_d(courant);
        h_ecrit_c(e, "{");
        pile[n++] = (HEcritJsonCadre){ courant, h_json_ordre_dico(d, trier), 0, d->nombre, true, true };
      }
    } else {
      h_ecrit_json_scalaire(e, courant);
    }
    for (;;) {
      if (n == 0) return;
      HEcritJsonCadre *top = &pile[n - 1];
      if (!top->est_dico) {
        HListe *l = h_l(top->conteneur);
        if (top->pos < top->nombre) {
          if (!top->premier) h_ecrit_c(e, ",");
          top->premier = false;
          courant = l->elements[top->pos++];
          break;
        }
        h_ecrit_c(e, "]");
        n--;
      } else {
        HDico *d = h_d(top->conteneur);
        while (top->pos < top->nombre && d->valeurs[top->ordre[top->pos]].genre == H_FONCTION) top->pos++;
        if (top->pos < top->nombre) {
          size_t idx = top->ordre[top->pos++];
          if (!top->premier) h_ecrit_c(e, ",");
          top->premier = false;
          h_ecrit_json_texte(e, d->cles[idx]);
          h_ecrit_c(e, ":");
          courant = d->valeurs[idx];
          break;
        }
        h_ecrit_c(e, "}");
        n--;
      }
    }
  }
}

/* Une profondeur négative garde la sérialisation ordinaire. Le journal masque pendant l'écriture (borné à 5 niveaux). */
static void h_ecrit_json_mode(HEcrit *e, HValeur v, bool trier, int profondeur) {
  if (profondeur < 0) {
    h_ecrit_json_iteratif(e, v, trier);
    return;
  }
  const int suite = profondeur + 1;
  if (profondeur > 4 && (v.genre == H_LISTE || v.genre == H_DICO)) {
    h_ecrit_c(e, v.genre == H_LISTE ? "\"[…]\"" : "\"{…}\"");
    return;
  }
  switch (v.genre) {
    case H_LISTE: {
      HListe *l = h_l(v);
      h_ecrit_c(e, "[");
      for (size_t i = 0; i < l->nombre; i++) {
        if (i) h_ecrit_c(e, ",");
        h_ecrit_json_mode(e, l->elements[i], trier, suite);
      }
      h_ecrit_c(e, "]");
      break;
    }
    case H_DICO: {
      HDico *d = h_d(v);
      size_t *ordre = h_json_ordre_dico(d, trier);
      h_ecrit_c(e, "{");
      bool premier = true;
      for (size_t a = 0; a < d->nombre; a++) {
        size_t i = ordre[a];
        if (d->valeurs[i].genre == H_FONCTION) continue;
        if (!premier) h_ecrit_c(e, ",");
        premier = false;
        h_ecrit_json_texte(e, d->cles[i]);
        h_ecrit_c(e, ":");
        if (h_secret_journal(d->cles[i]->car, d->cles[i]->octets))
          h_ecrit_json_texte(e, h_t(h_texte(H_SECRET_MASQUE)));
        else h_ecrit_json_mode(e, d->valeurs[i], trier, suite);
      }
      h_ecrit_c(e, "}");
      break;
    }
    default:
      h_ecrit_json_scalaire(e, v);
      break;
  }
}

static void h_ecrit_json(HEcrit *e, HValeur v, bool trier) {
  h_ecrit_json_mode(e, v, trier, -1);
}

static HValeur h_json(HValeur v, bool trier) {
  HEcrit e;
  h_ecrit_debut(&e, 64);
  h_ecrit_json(&e, v, trier);
  return h_ecrit_fin(&e);
}

HValeur h_en_json(HValeur valeur) { return h_json(valeur, true); }

typedef struct { const unsigned char *s; size_t n, i; HValeur source; } HLecteurJson;

H_SANS_RETOUR static void h_json_refuse(HLecteurJson *j) {
  if (j->i >= j->n) h_erreur("« lire json » : ce texte n'est pas du JSON valide (fin inattendue).");
  size_t k = j->i;
  uint32_t c = h_utf8_lire(j->s, j->n, &k);
  char car[8] = { 0 };
  if (c < 0x20 || c == 0x7f) snprintf(car, sizeof car, "\\x%02X", (unsigned)c);
  else h_utf8_ecrire(c, car);
  h_erreur("« lire json » : ce texte n'est pas du JSON valide (caractère « %s » inattendu dans \"%s\").", car, h_extrait(j->source));
}

static void h_json_espaces(HLecteurJson *j) {
  while (j->i < j->n && (j->s[j->i] == ' ' || j->s[j->i] == '\t' || j->s[j->i] == '\n' || j->s[j->i] == '\r')) j->i++;
}

static HValeur h_json_valeur(HLecteurJson *j, int profondeur);

static HValeur h_json_texte(HLecteurJson *j) {
  j->i++;
  HEcrit e;
  h_ecrit_debut(&e, 32);
  while (true) {
    if (j->i >= j->n) h_json_refuse(j);
    unsigned char c = j->s[j->i];
    if (c == '"') { j->i++; break; }
    if (c < 0x20) h_json_refuse(j);
    if (c != '\\') { h_ecrit(&e, (const char *)&j->s[j->i], 1); j->i++; continue; }
    j->i++;
    if (j->i >= j->n) h_json_refuse(j);
    char d = (char)j->s[j->i++];
    switch (d) {
      case '"': h_ecrit_c(&e, "\""); break;
      case '\\': h_ecrit_c(&e, "\\"); break;
      case '/': h_ecrit_c(&e, "/"); break;
      case 'b': h_ecrit_c(&e, "\b"); break;
      case 'f': h_ecrit_c(&e, "\f"); break;
      case 'n': h_ecrit_c(&e, "\n"); break;
      case 'r': h_ecrit_c(&e, "\r"); break;
      case 't': h_ecrit_c(&e, "\t"); break;
      case 'u': {
        uint32_t cp = 0;
        for (int k = 0; k < 4; k++) {
          if (j->i >= j->n) h_json_refuse(j);
          char h = (char)j->s[j->i];
          int v = h >= '0' && h <= '9' ? h - '0' : h >= 'a' && h <= 'f' ? h - 'a' + 10 : h >= 'A' && h <= 'F' ? h - 'A' + 10 : -1;
          if (v < 0) h_json_refuse(j);
          cp = cp * 16 + (uint32_t)v;
          j->i++;
        }
        if (cp >= 0xD800 && cp <= 0xDBFF && j->i + 6 <= j->n && j->s[j->i] == '\\' && j->s[j->i + 1] == 'u') {
          uint32_t bas = 0;
          bool ok = true;
          for (int k = 0; k < 4; k++) {
            char h = (char)j->s[j->i + 2 + k];
            int v = h >= '0' && h <= '9' ? h - '0' : h >= 'a' && h <= 'f' ? h - 'a' + 10 : h >= 'A' && h <= 'F' ? h - 'A' + 10 : -1;
            if (v < 0) ok = false;
            bas = bas * 16 + (uint32_t)(v < 0 ? 0 : v);
          }
          if (ok && bas >= 0xDC00 && bas <= 0xDFFF) {
            cp = 0x10000 + ((cp - 0xD800) << 10) + (bas - 0xDC00);
            j->i += 6;
          }
        }
        if (cp >= 0xD800 && cp <= 0xDFFF) cp = 0xFFFD;
        h_ecrit_car(&e, cp);
        break;
      }
      default: j->i--; h_json_refuse(j);
    }
  }
  return h_ecrit_fin(&e);
}

static HValeur h_json_nombre(HLecteurJson *j, size_t debut) {
  size_t m = j->i - debut;
  char court[64];
  char *tampon = m < sizeof court ? court : h_bloc(m + 1);
  memcpy(tampon, j->s + debut, m);
  tampon[m] = '\0';
  return h_nombre(strtod(tampon, NULL));
}

typedef struct {
  HValeur conteneur;
  HValeur cle;
  bool est_objet;
} HJsonCadre;

static HValeur h_json_lire_cle(HLecteurJson *j) {
  h_json_espaces(j);
  if (j->i >= j->n || j->s[j->i] != '"') h_json_refuse(j);
  HValeur cle = h_json_texte(j);
  h_json_espaces(j);
  if (j->i >= j->n || j->s[j->i] != ':') h_json_refuse(j);
  j->i++;
  return cle;
}

static HValeur h_json_valeur(HLecteurJson *j, int _profondeur) {
  (void)_profondeur;
  size_t cap = 16, n = 0;
  HJsonCadre *pile = h_bloc(cap * sizeof *pile);
  for (;;) {
    h_json_espaces(j);
    if (j->i >= j->n) h_json_refuse(j);
    unsigned char c = j->s[j->i];
    HValeur val = H_RIEN_V;
    bool ferme_vide = false;

    if (c == '[' || c == '{') {
      if (n >= H_JSON_PROFONDEUR) h_erreur("« lire json » : ce texte n'est pas du JSON valide (la profondeur dépasse 512 niveaux imbriqués).");
      bool est_objet = c == '{';
      j->i++;
      h_json_espaces(j);
      if (j->i < j->n && j->s[j->i] == (est_objet ? '}' : ']')) {
        j->i++;
        val = est_objet ? h_dico_vide(0) : h_liste_vide(0);
        ferme_vide = true;
      } else {
        if (n == cap) {
          size_t nouv_cap = cap * 2;
          if (nouv_cap > H_JSON_PROFONDEUR + 1) nouv_cap = H_JSON_PROFONDEUR + 1;
          HJsonCadre *nouv = h_bloc(nouv_cap * sizeof *nouv);
          memcpy(nouv, pile, n * sizeof *nouv);
          pile = nouv;
          cap = nouv_cap;
        }
        HValeur cont = est_objet ? h_dico_vide(4) : h_liste_vide(4);
        HValeur cle = est_objet ? h_json_lire_cle(j) : H_RIEN_V;
        pile[n++] = (HJsonCadre){ cont, cle, est_objet };
        continue;
      }
    } else if (c == '"') {
      val = h_json_texte(j);
      ferme_vide = true;
    } else if (j->n - j->i >= 4 && memcmp(j->s + j->i, "true", 4) == 0) {
      j->i += 4; val = h_booleen(true); ferme_vide = true;
    } else if (j->n - j->i >= 5 && memcmp(j->s + j->i, "false", 5) == 0) {
      j->i += 5; val = h_booleen(false); ferme_vide = true;
    } else if (j->n - j->i >= 4 && memcmp(j->s + j->i, "null", 4) == 0) {
      j->i += 4; val = H_RIEN_V; ferme_vide = true;
    } else if (c == '-' || (c >= '0' && c <= '9')) {
      size_t debut = j->i;
      if (j->s[j->i] == '-') j->i++;
      if (j->i >= j->n || !(j->s[j->i] >= '0' && j->s[j->i] <= '9')) h_json_refuse(j);
      if (j->s[j->i] == '0') j->i++;
      else while (j->i < j->n && j->s[j->i] >= '0' && j->s[j->i] <= '9') j->i++;
      if (j->i < j->n && j->s[j->i] == '.') {
        j->i++;
        if (j->i >= j->n || !(j->s[j->i] >= '0' && j->s[j->i] <= '9')) h_json_refuse(j);
        while (j->i < j->n && j->s[j->i] >= '0' && j->s[j->i] <= '9') j->i++;
      }
      if (j->i < j->n && (j->s[j->i] == 'e' || j->s[j->i] == 'E')) {
        j->i++;
        if (j->i < j->n && (j->s[j->i] == '+' || j->s[j->i] == '-')) j->i++;
        if (j->i >= j->n || !(j->s[j->i] >= '0' && j->s[j->i] <= '9')) h_json_refuse(j);
        while (j->i < j->n && j->s[j->i] >= '0' && j->s[j->i] <= '9') j->i++;
      }
      val = h_json_nombre(j, debut);
      ferme_vide = true;
    } else {
      h_json_refuse(j);
    }

    (void)ferme_vide;
    for (;;) {
      if (n == 0) return val;
      HJsonCadre *top = &pile[n - 1];
      if (top->est_objet) h_dico_poser(h_d(top->conteneur), h_t(top->cle), val);
      else h_liste_pousser(h_l(top->conteneur), val);
      h_json_espaces(j);
      if (j->i < j->n && j->s[j->i] == ',') {
        j->i++;
        if (top->est_objet) top->cle = h_json_lire_cle(j);
        break;
      }
      if (j->i < j->n && j->s[j->i] == (top->est_objet ? '}' : ']')) {
        j->i++;
        val = top->conteneur;
        n--;
        continue;
      }
      h_json_refuse(j);
    }
  }
}

HValeur h_lire_json(HValeur texte) {
  HValeur t = h_ou_vide(texte);
  if (!h_utf8_valide((const unsigned char *)h_t(t)->car, h_t(t)->octets)) {
    h_erreur("« lire json » : ce texte n'est pas du JSON valide (encodage UTF-8 invalide).");
  }
  HLecteurJson j = { (const unsigned char *)h_t(t)->car, h_t(t)->octets, 0, t };
  HValeur v = h_json_valeur(&j, 0);
  h_json_espaces(&j);
  if (j.i < j.n) h_json_refuse(&j);
  return v;
}

/* ─── Les dictionnaires ───────────────────────────────────────────────── */

H_SANS_RETOUR static void h_pas_un_dictionnaire(HValeur v, const char *mot) {
  h_erreur("« %s » lit un dictionnaire ; %s n'en est pas un (variable compte = dictionnaire vide).", mot, h_extrait(v));
}

static HDico *h_dico_lu(HValeur v, const char *mot) {
  if (v.genre != H_DICO) h_pas_un_dictionnaire(v, mot);
  return h_d(v);
}

HValeur h_valeur_dans(HValeur cle, HValeur dico) {
  HDico *d = h_dico_lu(dico, "valeur de … dans");
  HValeur k = h_en_texte(cle);
  long i = h_dico_chercher(d, h_t(k)->car, h_t(k)->octets);
  return i < 0 ? H_RIEN_V : h_prise(d->valeurs[i]);
}

HValeur h_cles(HValeur dico) {
  HDico *d = h_dico_lu(dico, "cles de");
  HValeur l = h_liste_vide(d->nombre);
  for (size_t i = 0; i < d->nombre; i++) h_liste_pousser(h_l(l), h_objet(&d->cles[i]->tete));
  HValeur *e = h_l(l)->elements;
  /* L'ordre de sort() en JavaScript : par unités UTF-16. Un tri par fusion, stable. */
  HValeur *aide = h_bloc((d->nombre + 1) * sizeof *aide);
  size_t n = d->nombre;
  for (size_t largeur = 1; largeur < n; largeur *= 2) {
    for (size_t g = 0; g < n; g += 2 * largeur) {
      size_t m = g + largeur < n ? g + largeur : n, f = g + 2 * largeur < n ? g + 2 * largeur : n;
      size_t i = g, j = m, k = g;
      while (i < m && j < f) aide[k++] = h_comparer_utf16(e[j], e[i]) < 0 ? e[j++] : e[i++];
      while (i < m) aide[k++] = e[i++];
      while (j < f) aide[k++] = e[j++];
    }
    memcpy(e, aide, n * sizeof *e);
  }
  return l;
}

bool h_a_la_cle(HValeur cle, HValeur dico) {
  HDico *d = h_dico_lu(dico, "a la cle");
  HValeur k = h_en_texte(cle);
  return h_dico_chercher(d, h_t(k)->car, h_t(k)->octets) >= 0;
}

/* ─── « noter » ───────────────────────────────────────────────────────── */

static void h_apercu(HEcrit *e, HValeur v, int profondeur, bool journal) {
  switch (v.genre) {
    case H_RIEN: h_ecrit_c(e, "rien"); return;
    case H_BOOLEEN: h_ecrit_c(e, v.v.b ? "vrai" : "faux"); return;
    case H_NOMBRE: case H_ENTIER: {
      double x = h_double(v);
      if (!isfinite(x)) { char n[40]; h_nombre_js(x, n); h_ecrit_c(e, n); return; }
      h_nombre_fr(x, 0, 6, " ", e);
      return;
    }
    case H_TEXTE: h_ecrit_json_texte(e, h_t(v)); return;
    case H_DECIMAL: h_ecrit_decimal(e, h_decimal_lu(v), true); return;
    case H_OCTETS: h_ecrit_json(e, v, true); return;
    case H_LISTE: {
      HListe *l = h_l(v);
      char n[64];
      if (profondeur > 0) { snprintf(n, sizeof n, "[%zu élément%s]", l->nombre, l->nombre > 1 ? "s" : ""); h_ecrit_c(e, n); return; }
      h_ecrit_c(e, "[");
      for (size_t i = 0; i < l->nombre && i < 5; i++) { if (i) h_ecrit_c(e, ", "); h_apercu(e, l->elements[i], profondeur + 1, journal); }
      if (l->nombre > 5) { snprintf(n, sizeof n, ", … (%zu éléments)", l->nombre); h_ecrit_c(e, n); }
      h_ecrit_c(e, "]");
      return;
    }
    case H_DICO: {
      HDico *d = h_d(v);
      if (profondeur > 1) { h_ecrit_c(e, "{…}"); return; }
      size_t *ordre = h_ordre_js(d, NULL);
      h_ecrit_c(e, "{ ");
      for (size_t a = 0; a < d->nombre && a < 8; a++) {
        if (a) h_ecrit_c(e, ", ");
        h_ecrit_texte(e, h_objet(&d->cles[ordre[a]]->tete));
        h_ecrit_c(e, ": ");
        HTexte *cle = d->cles[ordre[a]];
        if (journal && h_secret_journal(cle->car, cle->octets)) h_ecrit_c(e, H_SECRET_MASQUE);
        else h_apercu(e, d->valeurs[ordre[a]], profondeur + 1, journal);
      }
      if (d->nombre > 8) h_ecrit_c(e, ", …");
      h_ecrit_c(e, " }");
      return;
    }
    case H_XML: h_ecrit_texte(e, h_en_xml(v, h_entier(h_ligne))); return;
    case H_FONCTION: h_ecrit_c(e, "function"); return;
    case H_CANAL: h_ecrit_c(e, "{ canal }"); return;
    case H_TACHE: h_ecrit_c(e, "{ tâche }"); return;
    case H_SUITE: h_ecrit_c(e, "{ suite }"); return;
    case H_EXTERNE: {
      HObjetExterne *ext = (HObjetExterne *)v.v.o;
      if (ext && ext->sorte == H_EXTERNE_FORMULE && ext->en_texte) h_ecrit_texte(e, ext->en_texte(v.v.o));
      else h_ecrit_c(e, "{ tableau }");
      return;
    }
    /* Une fiche à forme fixe est convertie en fiche avant d'arriver ici (programme.c). */
    case H_FORME: h_ecrit_c(e, "{}"); return;
  }
}

void h_noter(const char *lieu, size_t nombre, const char *const *libelles, const HValeur *valeurs, const bool *titres) {
  h_verrouiller_fuseau();
  const char *mode = getenv("NODE_ENV");
  const bool production = mode && strcmp(mode, "production") == 0;
  h_deverrouiller_fuseau();
  if (production) return;
  HEcrit e;
  h_ecrit_debut(&e, 64);
  if (lieu && lieu[0]) { h_ecrit_c(&e, "["); h_ecrit_c(&e, lieu); h_ecrit_c(&e, "] "); }
  for (size_t i = 0; i < nombre; i++) {
    if (i) h_ecrit_c(&e, " ; ");
    if (titres[i]) { h_ecrit_texte(&e, h_en_texte(valeurs[i])); continue; }
    h_ecrit_c(&e, libelles[i]);
    h_ecrit_c(&e, " = ");
    h_apercu(&e, valeurs[i], 0, false);
  }
#ifdef H_CARTE
  hcs_ligne(e.bloc->memoire, e.n, true);
#else
  fflush(stdout);
  fwrite(e.bloc->memoire, 1, e.n, stderr);
  fputc('\n', stderr);
#endif
}

/* ─── Le journal par niveau ────────────────────────────────────────────── */

static const char *const H_NIVEAUX_JOURNAL[] = {"detail", "information", "avertissement", "erreur"};
static int h_seuil_journal = -1;
static bool h_journal_json = false;

void h_regler_journal(int seuil, bool json) {
  if (seuil >= 0) h_seuil_journal = seuil;
  if (json) h_journal_json = true;
}

/* Le seuil : HUMALIS_JOURNAL, puis « journal a partir de … », puis information en production et détail ailleurs. */
static int h_seuil_du_journal(void) {
#ifdef H_CARTE
  return h_seuil_journal >= 0 ? h_seuil_journal : 1;
#else
  h_verrouiller_fuseau();
  const char *variable = getenv("HUMALIS_JOURNAL");
  const char *mode = getenv("NODE_ENV");
  int seuil = -1;
  for (int i = 0; variable && i < 4; i++) if (strcmp(variable, H_NIVEAUX_JOURNAL[i]) == 0) seuil = i;
  const bool production = mode && strcmp(mode, "production") == 0;
  h_deverrouiller_fuseau();
  if (seuil >= 0) return seuil;
  return h_seuil_journal >= 0 ? h_seuil_journal : production ? 1 : 0;
#endif
}

static void h_ecrit_json_c(HEcrit *e, const char *c) {
  HValeur t = h_texte(c);
  h_ecrit_json_texte(e, h_t(t));
}

void h_journal(int niveau, const char *lieu, size_t nombre, const char *const *libelles, const HValeur *valeurs, const bool *titres) {
  if (niveau < 0 || niveau > 3 || niveau < h_seuil_du_journal() || nombre == 0) return;
  HEcrit e;
  h_ecrit_debut(&e, 96);
#ifndef H_CARTE
  struct timespec instant;
  struct tm utc;
  char secondes[64] = "", moment[80] = "";
  if (timespec_get(&instant, TIME_UTC) == TIME_UTC && gmtime_r(&instant.tv_sec, &utc) && strftime(secondes, sizeof secondes, "%Y-%m-%dT%H:%M:%S", &utc))
    snprintf(moment, sizeof moment, "%s.%03uZ", secondes, (unsigned)(instant.tv_nsec / 1000000));
#endif
  if (h_journal_json) {
    h_ecrit_c(&e, "{");
#ifndef H_CARTE
    h_ecrit_c(&e, "\"moment\":");
    h_ecrit_json_c(&e, moment);
    h_ecrit_c(&e, ",");
#endif
    h_ecrit_c(&e, "\"niveau\":\"");
    h_ecrit_c(&e, H_NIVEAUX_JOURNAL[niveau]);
    h_ecrit_c(&e, "\",\"message\":");
    h_ecrit_json_texte(&e, h_t(h_en_texte(valeurs[0])));
    if (lieu && lieu[0]) { h_ecrit_c(&e, ",\"ligne\":"); h_ecrit_json_c(&e, lieu); }
    for (size_t i = 1; i < nombre; i++) {
      if (titres[i]) continue;
      h_ecrit_c(&e, ",");
      h_ecrit_json_c(&e, libelles[i]);
      h_ecrit_c(&e, ":");
      if (h_secret_journal(libelles[i], strlen(libelles[i]))) h_ecrit_json_c(&e, H_SECRET_MASQUE);
      else h_ecrit_json_mode(&e, valeurs[i], true, 0);
    }
    h_ecrit_c(&e, "}");
  } else {
#ifndef H_CARTE
    h_ecrit_c(&e, moment);
    h_ecrit_c(&e, " ");
#endif
    for (const char *n = H_NIVEAUX_JOURNAL[niveau]; *n; n++) { char m[2] = {(char)(*n - 'a' + 'A'), 0}; h_ecrit_c(&e, m); }
    h_ecrit_c(&e, " ");
    h_ecrit_texte(&e, h_en_texte(valeurs[0]));
    for (size_t i = 1; i < nombre; i++) {
      h_ecrit_c(&e, " ; ");
      if (titres[i]) { h_ecrit_texte(&e, h_en_texte(valeurs[i])); continue; }
      h_ecrit_c(&e, libelles[i]);
      h_ecrit_c(&e, " = ");
      if (h_secret_journal(libelles[i], strlen(libelles[i]))) h_ecrit_c(&e, H_SECRET_MASQUE);
      else h_apercu(&e, valeurs[i], 0, true);
    }
    if (lieu && lieu[0]) { h_ecrit_c(&e, " ["); h_ecrit_c(&e, lieu); h_ecrit_c(&e, "]"); }
  }
#ifdef H_CARTE
  hcs_journal(niveau, e.bloc->memoire, e.n);
#else
  fflush(stdout);
  FILE *f = niveau >= 2 ? stderr : stdout;
  fwrite(e.bloc->memoire, 1, e.n, f);
  fputc('\n', f);
  fflush(f);
#endif
}

/* ─── L'empreinte, base64, l'identifiant unique ───────────────────────── */

static uint32_t h_rotation(uint32_t x, int n) { return (x >> n) | (x << (32 - n)); }

HValeur h_empreinte(HValeur texte) {
  static const uint32_t K[64] = {
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2 };
  size_t longueur;
  const unsigned char *s = h_donnees_ou_texte(texte, &longueur);
  size_t total = ((longueur + 9 + 63) / 64) * 64;
  unsigned char *bloc = h_bloc(total);
  memset(bloc, 0, total);
  memcpy(bloc, s, longueur);
  bloc[longueur] = 0x80;
  uint64_t bits = (uint64_t)longueur * 8;
  for (int i = 0; i < 8; i++) bloc[total - 1 - i] = (unsigned char)(bits >> (8 * i));
  uint32_t h[8] = { 0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19 };
  uint32_t w[64];
  for (size_t debut = 0; debut < total; debut += 64) {
    for (int i = 0; i < 16; i++) w[i] = (uint32_t)bloc[debut + 4 * i] << 24 | (uint32_t)bloc[debut + 4 * i + 1] << 16 | (uint32_t)bloc[debut + 4 * i + 2] << 8 | bloc[debut + 4 * i + 3];
    for (int i = 16; i < 64; i++) {
      uint32_t s0 = h_rotation(w[i - 15], 7) ^ h_rotation(w[i - 15], 18) ^ (w[i - 15] >> 3);
      uint32_t s1 = h_rotation(w[i - 2], 17) ^ h_rotation(w[i - 2], 19) ^ (w[i - 2] >> 10);
      w[i] = w[i - 16] + s0 + w[i - 7] + s1;
    }
    uint32_t a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], k = h[7];
    for (int i = 0; i < 64; i++) {
      uint32_t t1 = k + (h_rotation(e, 6) ^ h_rotation(e, 11) ^ h_rotation(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i];
      uint32_t t2 = (h_rotation(a, 2) ^ h_rotation(a, 13) ^ h_rotation(a, 22)) + ((a & b) ^ (a & c) ^ (b & c));
      k = g; g = f; f = e; e = d + t1; d = c; c = b; b = a; a = t1 + t2;
    }
    h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += k;
  }
  char hex[65];
  for (int i = 0; i < 8; i++) snprintf(hex + 8 * i, 9, "%08x", (unsigned)h[i]);
  return h_texte_n(hex, 64);
}

static const char h_alphabet64[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

HValeur h_en_base64(HValeur texte) {
  size_t n;
  const unsigned char *s = h_donnees_ou_texte(texte, &n);
  HEcrit e;
  h_ecrit_debut(&e, n * 4 / 3 + 8);
  for (size_t i = 0; i < n; i += 3) {
    uint32_t v = (uint32_t)s[i] << 16 | (i + 1 < n ? (uint32_t)s[i + 1] << 8 : 0) | (i + 2 < n ? s[i + 2] : 0);
    char q[4] = { h_alphabet64[(v >> 18) & 63], h_alphabet64[(v >> 12) & 63], i + 1 < n ? h_alphabet64[(v >> 6) & 63] : '=', i + 2 < n ? h_alphabet64[v & 63] : '=' };
    h_ecrit(&e, q, 4);
  }
  return h_ecrit_fin(&e);
}

HValeur h_en_hexadecimal(HValeur texte) {
  size_t n;
  const unsigned char *s = h_donnees_ou_texte(texte, &n);
  static const char chiffres[] = "0123456789abcdef";
  HEcrit e;
  h_ecrit_debut(&e, n * 2 + 1);
  for (size_t i = 0; i < n; i++) {
    char q[2] = { chiffres[s[i] >> 4], chiffres[s[i] & 15] };
    h_ecrit(&e, q, 2);
  }
  return h_ecrit_fin(&e);
}

HValeur h_depuis_base64(HValeur texte) {
  HValeur t = h_ou_vide(texte);
  size_t a, b;
  h_bornes_sans_espaces(h_t(t)->car, h_t(t)->octets, &a, &b);
  const char *s = h_t(t)->car;
  /* atob : les espaces sont ignorés, le « = » final est facultatif. */
  char *propre = h_bloc(b - a + 4);
  size_t m = 0;
  for (size_t i = a; i < b; i++) {
    char c = s[i];
    if (c == ' ' || c == '\t' || c == '\n' || c == '\f' || c == '\r') continue;
    propre[m++] = c;
  }
  if (m % 4 == 0 && m >= 1 && propre[m - 1] == '=') { m--; if (m >= 1 && propre[m - 1] == '=') m--; }
  bool valide = m % 4 != 1;
  for (size_t i = 0; i < m && valide; i++) if (!strchr(h_alphabet64, propre[i]) || propre[i] == '\0') valide = false;
  if (!valide) h_erreur("« depuis base64 de » lit un texte en base64 ; %s n'en est pas un.", h_extrait(texte));
  unsigned char *octets = h_bloc(m + 1);
  size_t k = 0;
  uint32_t v = 0;
  int bits = 0;
  for (size_t i = 0; i < m; i++) {
    v = (v << 6) | (uint32_t)(strchr(h_alphabet64, propre[i]) - h_alphabet64);
    bits += 6;
    if (bits >= 8) { bits -= 8; octets[k++] = (unsigned char)(v >> bits); }
  }
  return h_texte_utf8((const char *)octets, k);
}

HValeur h_identifiant_unique(void) {
  unsigned char o[16];
  bool lu = false;
#ifndef H_SANS_SYSTEME
  FILE *f = fopen("/dev/urandom", "rb");
  if (f) { lu = fread(o, 1, 16, f) == 16; fclose(f); }
#endif
  if (!lu) for (int i = 0; i < 16; i++) o[i] = (unsigned char)(h_aleatoire() * 256);
  o[6] = (unsigned char)((o[6] & 0x0f) | 0x40);
  o[8] = (unsigned char)((o[8] & 0x3f) | 0x80);
  char x[37];
  snprintf(x, sizeof x, "%02x%02x%02x%02x-%02x%02x-%02x%02x-%02x%02x-%02x%02x%02x%02x%02x%02x", o[0], o[1], o[2], o[3], o[4], o[5], o[6], o[7], o[8], o[9], o[10], o[11], o[12], o[13], o[14], o[15]);
  return h_texte_n(x, 36);
}
`;
