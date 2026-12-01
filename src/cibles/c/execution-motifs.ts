/**
 * humalis.c : les motifs (« correspond au motif », « trouver le motif », « remplacer le motif »).
 *
 * Moteur NFA (PikeVM) en C11 pur sur points de code Unicode (UTF-8 décodé en uint32_t) :
 * - indépendant de <regex.h> et de la locale système (fonctionne aussi sous -DH_SANS_SYSTEME / Windows / Wasm) ;
 * - compte les caractères Unicode (pas les octets) pour « . », les classes « [éè] », « [^é] », « [à-ÿ] »,
 *   les quantificateurs sur lettres accentuées (« é+ »), les groupes capturants et reprises $1..$99, $$, $&, $`, $' ;
 * - temps linéaire O(N * M) sans explosion exponentielle ;
 * - refuse clairement en français les syntaxes JavaScript hors sous-ensemble (regards (?…),
 *   quantificateurs paresseux *?/+?/??, références arrière \1..\9/\k, limites de mot \b/\B, \u/\x/\p/\P/\c).
 */
export const C_MOTIFS = String.raw`
/* ─── Les motifs (moteur NFA UTF-8 sur points de code) ─────────────────── */

#define H_MOTIF_MAX_GROUPES 32u
#define H_MOTIF_MAX_SLOTS (H_MOTIF_MAX_GROUPES * 2u)
#define H_MOTIF_MAX_PROFONDEUR 64u

typedef enum {
  HM_CHAR,
  HM_ANY,
  HM_CLASS,
  HM_BOL,
  HM_EOL,
  HM_JMP,
  HM_SPLIT,
  HM_SAVE,
  HM_RESET,
  HM_MATCH
} HMOp;

typedef struct {
  HMOp op;
  uint32_t a;
  uint32_t b;
} HMInst;

typedef struct {
  uint32_t debut;
  uint32_t fin;
} HMPlage;

typedef struct {
  bool neg;
  uint32_t debut;
  uint32_t nb;
} HMClasse;

typedef struct {
  HMInst *insts;
  uint32_t nb_insts;
  uint32_t cap_insts;
  HMClasse *classes;
  uint32_t nb_classes;
  uint32_t cap_classes;
  HMPlage *plages;
  uint32_t nb_plages;
  uint32_t cap_plages;
  uint32_t nb_groupes;
} HMProg;

typedef struct {
  const char *mot;
  const char *brut;
  const uint32_t *cps;
  size_t len;
  size_t pos;
  uint32_t profondeur;
  HMProg *prog;
} HMLecteur;

static size_t h_utf8_un(const char *s, size_t n, uint32_t *cp) {
  unsigned char c = (unsigned char)s[0];
  if (c < 0x80u) { *cp = c; return 1; }
  if ((c & 0xE0u) == 0xC0u && n >= 2 && ((unsigned char)s[1] & 0xC0u) == 0x80u) {
    *cp = ((uint32_t)(c & 0x1Fu) << 6) | (uint32_t)((unsigned char)s[1] & 0x3Fu);
    return 2;
  }
  if ((c & 0xF0u) == 0xE0u && n >= 3 && ((unsigned char)s[1] & 0xC0u) == 0x80u && ((unsigned char)s[2] & 0xC0u) == 0x80u) {
    *cp = ((uint32_t)(c & 0x0Fu) << 12) | ((uint32_t)((unsigned char)s[1] & 0x3Fu) << 6) | (uint32_t)((unsigned char)s[2] & 0x3Fu);
    return 3;
  }
  if ((c & 0xF8u) == 0xF0u && n >= 4 && ((unsigned char)s[1] & 0xC0u) == 0x80u && ((unsigned char)s[2] & 0xC0u) == 0x80u && ((unsigned char)s[3] & 0xC0u) == 0x80u) {
    *cp = ((uint32_t)(c & 0x07u) << 18) | ((uint32_t)((unsigned char)s[1] & 0x3Fu) << 12) | ((uint32_t)((unsigned char)s[2] & 0x3Fu) << 6) | (uint32_t)((unsigned char)s[3] & 0x3Fu);
    return 4;
  }
  *cp = c;
  return 1;
}

static size_t h_utf8_decoder(const char *s, size_t octets, uint32_t **out_cps, size_t **out_pos) {
  uint32_t *cps = h_bloc((octets + 1) * sizeof(uint32_t));
  size_t *pos = h_bloc((octets + 1) * sizeof(size_t));
  size_t i = 0, k = 0;
  while (i < octets) {
    uint32_t cp = 0;
    size_t pas = h_utf8_un(s + i, octets - i, &cp);
    cps[k] = cp;
    pos[k] = i;
    k++;
    i += pas;
  }
  pos[k] = octets;
  *out_cps = cps;
  *out_pos = pos;
  return k;
}

static void hm_reserver_inst(HMProg *p, uint32_t besoin) {
  if (p->nb_insts + besoin <= p->cap_insts) return;
  uint32_t cap = p->cap_insts ? p->cap_insts * 2u : 64u;
  while (cap < p->nb_insts + besoin) cap *= 2u;
  HMInst *nouveau = h_bloc((size_t)cap * sizeof(HMInst));
  if (p->nb_insts > 0) memcpy(nouveau, p->insts, (size_t)p->nb_insts * sizeof(HMInst));
  p->insts = nouveau;
  p->cap_insts = cap;
}

static uint32_t hm_emettre(HMProg *p, HMOp op, uint32_t a, uint32_t b) {
  hm_reserver_inst(p, 1);
  uint32_t idx = p->nb_insts++;
  p->insts[idx].op = op;
  p->insts[idx].a = a;
  p->insts[idx].b = b;
  return idx;
}

static void hm_inserer(HMProg *p, uint32_t ou, HMOp op, uint32_t a, uint32_t b) {
  hm_reserver_inst(p, 1);
  if (ou < p->nb_insts) {
    memmove(p->insts + ou + 1, p->insts + ou, (size_t)(p->nb_insts - ou) * sizeof(HMInst));
  }
  p->nb_insts++;
  for (uint32_t i = ou + 1; i < p->nb_insts; i++) {
    if (p->insts[i].op == HM_JMP) {
      if (p->insts[i].a >= ou) p->insts[i].a++;
    } else if (p->insts[i].op == HM_SPLIT) {
      if (p->insts[i].a >= ou) p->insts[i].a++;
      if (p->insts[i].b >= ou) p->insts[i].b++;
    }
  }
  p->insts[ou].op = op;
  p->insts[ou].a = a;
  p->insts[ou].b = b;
}

static void hm_plage_ajouter(HMProg *p, uint32_t debut, uint32_t fin) {
  if (p->nb_plages >= p->cap_plages) {
    uint32_t cap = p->cap_plages ? p->cap_plages * 2u : 32u;
    HMPlage *nouveau = h_bloc((size_t)cap * sizeof(HMPlage));
    if (p->nb_plages > 0) memcpy(nouveau, p->plages, (size_t)p->nb_plages * sizeof(HMPlage));
    p->plages = nouveau;
    p->cap_plages = cap;
  }
  p->plages[p->nb_plages].debut = debut;
  p->plages[p->nb_plages].fin = fin;
  p->nb_plages++;
}

static uint32_t hm_classe_creer(HMProg *p, bool neg, uint32_t debut_plages) {
  if (p->nb_classes >= p->cap_classes) {
    uint32_t cap = p->cap_classes ? p->cap_classes * 2u : 16u;
    HMClasse *nouveau = h_bloc((size_t)cap * sizeof(HMClasse));
    if (p->nb_classes > 0) memcpy(nouveau, p->classes, (size_t)p->nb_classes * sizeof(HMClasse));
    p->classes = nouveau;
    p->cap_classes = cap;
  }
  uint32_t idx = p->nb_classes++;
  p->classes[idx].neg = neg;
  p->classes[idx].debut = debut_plages;
  p->classes[idx].nb = p->nb_plages - debut_plages;
  return idx;
}

static void hm_ajouter_plages_raccourci(HMProg *p, uint32_t e) {
  switch (e) {
    case 'd':
      hm_plage_ajouter(p, '0', '9');
      break;
    case 'D':
      hm_plage_ajouter(p, 0, '0' - 1);
      hm_plage_ajouter(p, '9' + 1, 0x10FFFFu);
      break;
    case 'w':
      hm_plage_ajouter(p, '0', '9');
      hm_plage_ajouter(p, 'A', 'Z');
      hm_plage_ajouter(p, '_', '_');
      hm_plage_ajouter(p, 'a', 'z');
      break;
    case 'W':
      hm_plage_ajouter(p, 0, '0' - 1);
      hm_plage_ajouter(p, '9' + 1, 'A' - 1);
      hm_plage_ajouter(p, 'Z' + 1, '_' - 1);
      hm_plage_ajouter(p, '_' + 1, 'a' - 1);
      hm_plage_ajouter(p, 'z' + 1, 0x10FFFFu);
      break;
    case 's':
      hm_plage_ajouter(p, 0x09u, 0x0Du);
      hm_plage_ajouter(p, 0x20u, 0x20u);
      hm_plage_ajouter(p, 0xA0u, 0xA0u);
      hm_plage_ajouter(p, 0x1680u, 0x1680u);
      hm_plage_ajouter(p, 0x2000u, 0x200Au);
      hm_plage_ajouter(p, 0x2028u, 0x2029u);
      hm_plage_ajouter(p, 0x202Fu, 0x202Fu);
      hm_plage_ajouter(p, 0x205Fu, 0x205Fu);
      hm_plage_ajouter(p, 0x3000u, 0x3000u);
      hm_plage_ajouter(p, 0xFEFFu, 0xFEFFu);
      break;
    case 'S':
      hm_plage_ajouter(p, 0, 0x08u);
      hm_plage_ajouter(p, 0x0Eu, 0x1Fu);
      hm_plage_ajouter(p, 0x21u, 0x9Fu);
      hm_plage_ajouter(p, 0xA1u, 0x167Fu);
      hm_plage_ajouter(p, 0x1681u, 0x1FFFu);
      hm_plage_ajouter(p, 0x200Bu, 0x2027u);
      hm_plage_ajouter(p, 0x202Au, 0x202Eu);
      hm_plage_ajouter(p, 0x2030u, 0x205Eu);
      hm_plage_ajouter(p, 0x2060u, 0x2FFFu);
      hm_plage_ajouter(p, 0x3001u, 0xFEFEu);
      hm_plage_ajouter(p, 0xFF00u, 0x10FFFFu);
      break;
    default:
      break;
  }
}

static bool hm_echappement_classe(HMLecteur *l, uint32_t *out_cp, bool *est_raccourci) {
  if (l->pos >= l->len) {
    h_erreur("« %s » : le motif « %s » n'est pas valide (barre oblique isolée dans […]).", l->mot, l->brut);
  }
  uint32_t e = l->cps[l->pos++];
  *est_raccourci = false;
  switch (e) {
    case 'd': case 'D': case 'w': case 'W': case 's': case 'S':
      hm_ajouter_plages_raccourci(l->prog, e);
      *est_raccourci = true;
      return true;
    case 't': *out_cp = '\t'; return true;
    case 'n': *out_cp = '\n'; return true;
    case 'r': *out_cp = '\r'; return true;
    case 'f': *out_cp = '\f'; return true;
    case 'v': *out_cp = '\v'; return true;
    case 'u': case 'x': case 'p': case 'P': case 'c':
      h_erreur("« %s » : le motif « %s » utilise un échappement JavaScript (« \\%c »), qui n'est pas encore pris en charge dans la cible C.", l->mot, l->brut, (char)e);
    default:
      *out_cp = e;
      return true;
  }
}

static void hm_lire_classe(HMLecteur *l) {
  bool neg = false;
  if (l->pos < l->len && l->cps[l->pos] == '^') {
    neg = true;
    l->pos++;
  }
  uint32_t debut_plages = l->prog->nb_plages;
  bool premier = true;
  while (l->pos < l->len) {
    uint32_t c = l->cps[l->pos];
    if (c == ']' && !premier) {
      l->pos++;
      uint32_t id = hm_classe_creer(l->prog, neg, debut_plages);
      hm_emettre(l->prog, HM_CLASS, id, 0);
      return;
    }
    premier = false;
    uint32_t cp1 = 0;
    bool racc1 = false;
    if (c == '\\') {
      l->pos++;
      hm_echappement_classe(l, &cp1, &racc1);
    } else {
      cp1 = c;
      l->pos++;
    }
    if (racc1) {
      if (l->pos + 1 < l->len && l->cps[l->pos] == '-' && l->cps[l->pos + 1] != ']') {
        /* En JS, « [\d-a] » traite '-' littéralement. */
        hm_plage_ajouter(l->prog, '-', '-');
        l->pos++;
      }
      continue;
    }
    if (l->pos + 1 < l->len && l->cps[l->pos] == '-' && l->cps[l->pos + 1] != ']') {
      l->pos++; /* saute '-' */
      uint32_t cp2 = 0;
      bool racc2 = false;
      if (l->cps[l->pos] == '\\') {
        l->pos++;
        hm_echappement_classe(l, &cp2, &racc2);
      } else {
        cp2 = l->cps[l->pos++];
      }
      if (racc2) {
        hm_plage_ajouter(l->prog, cp1, cp1);
        hm_plage_ajouter(l->prog, '-', '-');
      } else {
        if (cp1 > cp2) {
          h_erreur("« %s » : le motif « %s » contient une plage de caractères inversée dans […].", l->mot, l->brut);
        }
        hm_plage_ajouter(l->prog, cp1, cp2);
      }
    } else {
      hm_plage_ajouter(l->prog, cp1, cp1);
    }
  }
  h_erreur("« %s » : le motif « %s » n'est pas valide (crochet « [ » non fermé).", l->mot, l->brut);
}

static void hm_lire_alternance(HMLecteur *l);

static void hm_dupliquer(HMProg *p, uint32_t debut, uint32_t fin) {
  uint32_t taille = fin - debut;
  uint32_t base = p->nb_insts;
  hm_reserver_inst(p, taille);
  for (uint32_t i = 0; i < taille; i++) {
    HMInst inst = p->insts[debut + i];
    if (inst.op == HM_JMP) {
      inst.a = base + (inst.a - debut);
    } else if (inst.op == HM_SPLIT) {
      inst.a = base + (inst.a - debut);
      inst.b = base + (inst.b - debut);
    }
    p->insts[base + i] = inst;
  }
  p->nb_insts += taille;
}

static void hm_lire_sequence(HMLecteur *l) {
  while (l->pos < l->len) {
    uint32_t c = l->cps[l->pos];
    if (c == '|' || c == ')') break;

    uint32_t debut = l->prog->nb_insts;
    uint32_t g_avant = l->prog->nb_groupes;
    bool quantifiable = true;

    if (c == '^') {
      l->pos++;
      hm_emettre(l->prog, HM_BOL, 0, 0);
      quantifiable = false;
    } else if (c == '$') {
      l->pos++;
      hm_emettre(l->prog, HM_EOL, 0, 0);
      quantifiable = false;
    } else if (c == '.') {
      l->pos++;
      hm_emettre(l->prog, HM_ANY, 0, 0);
    } else if (c == '[') {
      l->pos++;
      hm_lire_classe(l);
    } else if (c == '(') {
      l->pos++;
      if (l->pos < l->len && l->cps[l->pos] == '?') {
        h_erreur("« %s » : le motif « %s » utilise « (?…) » (regards ou groupes spéciaux JavaScript), qui n'est pas encore pris en charge dans la cible C.", l->mot, l->brut);
      }
      if (l->profondeur >= H_MOTIF_MAX_PROFONDEUR) {
        h_erreur("« %s » : le motif « %s » imbrique trop de parenthèses.", l->mot, l->brut);
      }
      if (l->prog->nb_groupes >= H_MOTIF_MAX_GROUPES) {
        h_erreur("« %s » : le motif « %s » comporte trop de groupes capturants (maximum 31).", l->mot, l->brut);
      }
      uint32_t g = l->prog->nb_groupes++;
      hm_emettre(l->prog, HM_SAVE, g * 2u, 0);
      l->profondeur++;
      hm_lire_alternance(l);
      l->profondeur--;
      if (l->pos >= l->len || l->cps[l->pos] != ')') {
        h_erreur("« %s » : le motif « %s » n'est pas valide (parenthèse « ( » non fermée).", l->mot, l->brut);
      }
      l->pos++;
      hm_emettre(l->prog, HM_SAVE, g * 2u + 1u, 0);
    } else if (c == '\\') {
      l->pos++;
      if (l->pos >= l->len) {
        h_erreur("« %s » : le motif « %s » n'est pas valide (barre oblique isolée en fin de motif).", l->mot, l->brut);
      }
      uint32_t e = l->cps[l->pos++];
      switch (e) {
        case 'd': case 'D': case 'w': case 'W': case 's': case 'S': {
          uint32_t dp = l->prog->nb_plages;
          hm_ajouter_plages_raccourci(l->prog, e);
          uint32_t id = hm_classe_creer(l->prog, false, dp);
          hm_emettre(l->prog, HM_CLASS, id, 0);
          break;
        }
        case 't': hm_emettre(l->prog, HM_CHAR, '\t', 0); break;
        case 'n': hm_emettre(l->prog, HM_CHAR, '\n', 0); break;
        case 'r': hm_emettre(l->prog, HM_CHAR, '\r', 0); break;
        case 'f': hm_emettre(l->prog, HM_CHAR, '\f', 0); break;
        case 'v': hm_emettre(l->prog, HM_CHAR, '\v', 0); break;
        case 'b': case 'B':
          h_erreur("« %s » : le motif « %s » utilise une limite de mot (« \\%c »), qui n'est pas encore prise en charge dans la cible C.", l->mot, l->brut, (char)e);
        case '1': case '2': case '3': case '4': case '5': case '6': case '7': case '8': case '9': case 'k':
          h_erreur("« %s » : le motif « %s » utilise une référence arrière dans le motif, qui n'est pas encore prise en charge dans la cible C.", l->mot, l->brut);
        case 'u': case 'x': case 'p': case 'P': case 'c':
          h_erreur("« %s » : le motif « %s » utilise un échappement JavaScript (« \\%c »), qui n'est pas encore pris en charge dans la cible C.", l->mot, l->brut, (char)e);
        default:
          hm_emettre(l->prog, HM_CHAR, e, 0);
          break;
      }
    } else if (c == '*' || c == '+' || c == '?') {
      h_erreur("« %s » : le motif « %s » n'est pas valide (quantificateur « %c » sans élément devant).", l->mot, l->brut, (char)c);
    } else {
      l->pos++;
      hm_emettre(l->prog, HM_CHAR, c, 0);
    }

    if (l->pos < l->len) {
      uint32_t q = l->cps[l->pos];
      if (q == '*' || q == '+' || q == '?') {
        if (!quantifiable) {
          h_erreur("« %s » : le motif « %s » n'est pas valide (quantificateur « %c » sur une ancre).", l->mot, l->brut, (char)q);
        }
        l->pos++;
        if (l->pos < l->len && l->cps[l->pos] == '?') {
          h_erreur("« %s » : le motif « %s » utilise un quantificateur paresseux, qui n'est pas encore pris en charge dans la cible C.", l->mot, l->brut);
        }
        if (l->prog->nb_groupes > g_avant && (q == '*' || q == '+')) {
          hm_inserer(l->prog, debut, HM_RESET, g_avant * 2u, l->prog->nb_groupes * 2u);
        }
        if (q == '+') {
          uint32_t fin = l->prog->nb_insts;
          hm_emettre(l->prog, HM_SPLIT, debut, fin + 1u);
        } else if (q == '*') {
          uint32_t fin = l->prog->nb_insts;
          hm_inserer(l->prog, debut, HM_SPLIT, debut + 1u, fin + 2u);
          hm_emettre(l->prog, HM_JMP, debut, 0);
        } else {
          uint32_t fin = l->prog->nb_insts;
          hm_inserer(l->prog, debut, HM_SPLIT, debut + 1u, fin + 1u);
        }
      } else if (q == '{') {
        size_t sauve = l->pos;
        size_t p = l->pos + 1;
        uint32_t vmin = 0, vmax = 0;
        bool a_min = false, a_virgule = false, a_max = false;
        while (p < l->len && l->cps[p] >= '0' && l->cps[p] <= '9') {
          a_min = true;
          if (vmin < 1000u) vmin = vmin * 10u + (l->cps[p] - '0');
          p++;
        }
        if (a_min && p < l->len && l->cps[p] == ',') {
          a_virgule = true;
          p++;
          while (p < l->len && l->cps[p] >= '0' && l->cps[p] <= '9') {
            a_max = true;
            if (vmax < 1000u) vmax = vmax * 10u + (l->cps[p] - '0');
            p++;
          }
        }
        if (a_min && p < l->len && l->cps[p] == '}') {
          if (!quantifiable) {
            h_erreur("« %s » : le motif « %s » n'est pas valide (quantificateur sur une ancre).", l->mot, l->brut);
          }
          l->pos = p + 1;
          if (l->pos < l->len && l->cps[l->pos] == '?') {
            h_erreur("« %s » : le motif « %s » utilise un quantificateur paresseux, qui n'est pas encore pris en charge dans la cible C.", l->mot, l->brut);
          }
          if (!a_virgule) { vmax = vmin; a_max = true; }
          if (a_max && vmax < vmin) {
            h_erreur("« %s » : le motif « %s » contient un quantificateur invalide (maximum inférieur au minimum).", l->mot, l->brut);
          }
          if (vmin > 64u || (a_max && vmax > 64u)) {
            h_erreur("« %s » : le motif « %s » demande trop de répétitions dans {…} (maximum 64 dans la cible C).", l->mot, l->brut);
          }
          uint32_t fin_atome = l->prog->nb_insts;
          if (vmin == 0 && !a_max) {
            hm_inserer(l->prog, debut, HM_SPLIT, debut + 1u, fin_atome + 2u);
            hm_emettre(l->prog, HM_JMP, debut, 0);
          } else if (vmin == 0 && vmax == 0) {
            l->prog->nb_insts = debut;
          } else {
            uint32_t obligatoire = vmin > 0 ? vmin : 1u;
            for (uint32_t k = 1; k < obligatoire; k++) hm_dupliquer(l->prog, debut, fin_atome);
            if (vmin == 0) {
              uint32_t f0 = l->prog->nb_insts;
              hm_inserer(l->prog, debut, HM_SPLIT, debut + 1u, f0 + 1u);
              debut++;
              fin_atome++;
            }
            if (!a_max) {
              uint32_t boucle = l->prog->nb_insts;
              hm_dupliquer(l->prog, debut, fin_atome);
              uint32_t fb = l->prog->nb_insts;
              hm_inserer(l->prog, boucle, HM_SPLIT, boucle + 1u, fb + 2u);
              hm_emettre(l->prog, HM_JMP, boucle, 0);
            } else {
              uint32_t deja = vmin > 0 ? vmin : 1u;
              for (uint32_t k = deja; k < vmax; k++) {
                uint32_t opt = l->prog->nb_insts;
                hm_dupliquer(l->prog, debut, fin_atome);
                uint32_t fo = l->prog->nb_insts;
                hm_inserer(l->prog, opt, HM_SPLIT, opt + 1u, fo + 1u);
              }
            }
          }
        } else {
          l->pos = sauve;
        }
      }
    }
  }
}

static void hm_lire_alternance(HMLecteur *l) {
  uint32_t debut = l->prog->nb_insts;
  hm_lire_sequence(l);
  if (l->pos >= l->len || l->cps[l->pos] != '|') return;

  /* Collecte les sauts de fin de chaque branche pour les raccorder à la sortie. */
  uint32_t sauts_cap = 16u;
  uint32_t sauts_nb = 0;
  uint32_t *sauts = h_bloc((size_t)sauts_cap * sizeof(uint32_t));

  while (l->pos < l->len && l->cps[l->pos] == '|') {
    l->pos++;
    uint32_t fin_branche = l->prog->nb_insts;
    /* Insère SPLIT(debut + 1, fin_branche + 2) avant la branche gauche et JMP en fin de branche. */
    hm_inserer(l->prog, debut, HM_SPLIT, debut + 1u, fin_branche + 2u);
    for (uint32_t k = 0; k < sauts_nb; k++) {
      if (sauts[k] >= debut) sauts[k]++;
    }
    uint32_t jmp_idx = hm_emettre(l->prog, HM_JMP, 0, 0);
    if (sauts_nb >= sauts_cap) {
      sauts_cap *= 2u;
      uint32_t *ns = h_bloc((size_t)sauts_cap * sizeof(uint32_t));
      memcpy(ns, sauts, (size_t)sauts_nb * sizeof(uint32_t));
      sauts = ns;
    }
    sauts[sauts_nb++] = jmp_idx;
    debut = l->prog->nb_insts;
    hm_lire_sequence(l);
  }
  uint32_t sortie = l->prog->nb_insts;
  for (uint32_t k = 0; k < sauts_nb; k++) {
    l->prog->insts[sauts[k]].a = sortie;
  }
}

static void h_motif_compiler(const char *mot, HValeur motif_val, HMProg *prog) {
  HValeur m_txt = h_en_texte(motif_val);
  const char *s = h_t(m_txt)->car;
  size_t n = h_t(m_txt)->octets;

  uint32_t *cps = NULL;
  size_t *pos = NULL;
  size_t len = h_utf8_decoder(s, n, &cps, &pos);

  memset(prog, 0, sizeof *prog);
  prog->nb_groupes = 1; /* groupe 0 : correspondance complète */

  HMLecteur l;
  l.mot = mot;
  l.brut = s;
  l.cps = cps;
  l.len = len;
  l.pos = 0;
  l.profondeur = 0;
  l.prog = prog;

  hm_emettre(prog, HM_SAVE, 0, 0);
  hm_lire_alternance(&l);
  if (l.pos < l.len) {
    h_erreur("« %s » : le motif « %s » n'est pas valide (parenthèse fermante « ) » inattendue).", mot, s);
  }
  hm_emettre(prog, HM_SAVE, 1, 0);
  hm_emettre(prog, HM_MATCH, 0, 0);
}

static bool hm_classe_contient(const HMProg *p, uint32_t id, uint32_t cp) {
  const HMClasse *cl = &p->classes[id];
  bool dedans = false;
  for (uint32_t i = 0; i < cl->nb; i++) {
    HMPlage pl = p->plages[cl->debut + i];
    if (cp >= pl.debut && cp <= pl.fin) { dedans = true; break; }
  }
  return cl->neg ? !dedans : dedans;
}

typedef struct {
  uint32_t pc;
  int32_t caps[H_MOTIF_MAX_SLOTS];
} HMPiste;

static void hm_ajouter_piste(
  const HMProg *prog,
  HMPiste *liste,
  uint32_t *nb,
  uint32_t *vu,
  uint32_t gen,
  HMPiste *pile,
  uint32_t pc_init,
  size_t pos,
  size_t len,
  const int32_t *caps_init,
  uint32_t nb_slots
) {
  uint32_t haut = 0;
  pile[haut].pc = pc_init;
  memcpy(pile[haut].caps, caps_init, (size_t)nb_slots * sizeof(int32_t));
  haut++;

  while (haut > 0) {
    HMPiste cur = pile[--haut];
    uint32_t pc = cur.pc;
    if (vu[pc] == gen) continue;
    vu[pc] = gen;
    HMInst inst = prog->insts[pc];
    switch (inst.op) {
      case HM_JMP:
        cur.pc = inst.a;
        pile[haut++] = cur;
        break;
      case HM_SPLIT:
        /* Pile LIFO : on pousse b d'abord pour explorer a en priorité. */
        cur.pc = inst.b;
        pile[haut++] = cur;
        cur.pc = inst.a;
        pile[haut++] = cur;
        break;
      case HM_SAVE:
        if (inst.a < nb_slots) cur.caps[inst.a] = (int32_t)pos;
        cur.pc = pc + 1u;
        pile[haut++] = cur;
        break;
      case HM_RESET:
        for (uint32_t s = inst.a; s < inst.b && s < nb_slots; s++) cur.caps[s] = -1;
        cur.pc = pc + 1u;
        pile[haut++] = cur;
        break;
      case HM_BOL:
        if (pos == 0) {
          cur.pc = pc + 1u;
          pile[haut++] = cur;
        }
        break;
      case HM_EOL:
        if (pos == len) {
          cur.pc = pc + 1u;
          pile[haut++] = cur;
        }
        break;
      default:
        liste[(*nb)++] = cur;
        break;
    }
  }
}

static bool h_motif_exec(
  const HMProg *prog,
  const uint32_t *cps,
  size_t len,
  size_t pos_depart,
  int32_t *out_caps,
  HMPiste *buf_a,
  HMPiste *buf_b,
  HMPiste *pile,
  uint32_t *vu,
  uint32_t *gen_io
) {
  uint32_t nb_slots = prog->nb_groupes * 2u;
  HMPiste *courants = buf_a;
  HMPiste *suivants = buf_b;
  uint32_t nb_courants = 0;
  bool trouve = false;
  int32_t vide[H_MOTIF_MAX_SLOTS];
  for (uint32_t s = 0; s < nb_slots; s++) vide[s] = -1;

  for (size_t i = pos_depart; i <= len; i++) {
    if (*gen_io >= 0xFFFFFFFCu) {
      memset(vu, 0, (size_t)prog->nb_insts * sizeof(uint32_t));
      *gen_io = 0;
    }
    uint32_t gen_cur = ++(*gen_io);
    if (!trouve) {
      /* On pré-marque les pc déjà présents dans courants pour ne pas les dupliquer. */
      for (uint32_t k = 0; k < nb_courants; k++) vu[courants[k].pc] = gen_cur;
      hm_ajouter_piste(prog, courants, &nb_courants, vu, gen_cur, pile, 0, i, len, vide, nb_slots);
    }
    if (nb_courants == 0) break;

    uint32_t nb_suivants = 0;
    uint32_t gen_suiv = ++(*gen_io);
    for (uint32_t k = 0; k < nb_courants; k++) {
      HMPiste *piste = &courants[k];
      HMInst inst = prog->insts[piste->pc];
      if (inst.op == HM_MATCH) {
        memcpy(out_caps, piste->caps, (size_t)nb_slots * sizeof(int32_t));
        trouve = true;
        break;
      }
      if (i >= len) continue;
      uint32_t cp = cps[i];
      bool ok = false;
      if (inst.op == HM_CHAR) {
        ok = (cp == inst.a);
      } else if (inst.op == HM_ANY) {
        ok = (cp != '\n' && cp != '\r' && cp != 0x2028u && cp != 0x2029u);
      } else if (inst.op == HM_CLASS) {
        ok = hm_classe_contient(prog, inst.a, cp);
      }
      if (ok) {
        hm_ajouter_piste(prog, suivants, &nb_suivants, vu, gen_suiv, pile, piste->pc + 1u, i + 1, len, piste->caps, nb_slots);
      }
    }
    HMPiste *tmp = courants;
    courants = suivants;
    suivants = tmp;
    nb_courants = nb_suivants;
    if (nb_courants == 0 && trouve) break;
  }
  return trouve;
}

bool h_correspond_motif(HValeur texte, HValeur motif) {
  HValeur t = h_ou_vide(texte);
  HMProg prog;
  h_motif_compiler("correspond au motif", motif, &prog);
  uint32_t *cps = NULL;
  size_t *pos = NULL;
  size_t len = h_utf8_decoder(h_t(t)->car, h_t(t)->octets, &cps, &pos);
  HMPiste *buf_a = h_bloc((size_t)prog.nb_insts * sizeof(HMPiste));
  HMPiste *buf_b = h_bloc((size_t)prog.nb_insts * sizeof(HMPiste));
  HMPiste *pile = h_bloc((size_t)(prog.nb_insts * 2u + 4u) * sizeof(HMPiste));
  uint32_t *vu = h_bloc((size_t)prog.nb_insts * sizeof(uint32_t));
  memset(vu, 0, (size_t)prog.nb_insts * sizeof(uint32_t));
  uint32_t gen = 0;
  int32_t caps[H_MOTIF_MAX_SLOTS];
  return h_motif_exec(&prog, cps, len, 0, caps, buf_a, buf_b, pile, vu, &gen);
}

HValeur h_trouver_motif(HValeur motif, HValeur texte) {
  HValeur t = h_ou_vide(texte);
  HMProg prog;
  h_motif_compiler("trouver le motif", motif, &prog);
  const char *s = h_t(t)->car;
  size_t n = h_t(t)->octets;
  uint32_t *cps = NULL;
  size_t *pos = NULL;
  size_t len = h_utf8_decoder(s, n, &cps, &pos);

  HMPiste *buf_a = h_bloc((size_t)prog.nb_insts * sizeof(HMPiste));
  HMPiste *buf_b = h_bloc((size_t)prog.nb_insts * sizeof(HMPiste));
  HMPiste *pile = h_bloc((size_t)(prog.nb_insts * 2u + 4u) * sizeof(HMPiste));
  uint32_t *vu = h_bloc((size_t)prog.nb_insts * sizeof(uint32_t));
  memset(vu, 0, (size_t)prog.nb_insts * sizeof(uint32_t));
  uint32_t gen = 0;
  int32_t caps[H_MOTIF_MAX_SLOTS];

  HValeur liste = h_liste_vide(8);
  HListe *l = h_l(liste);
  size_t curseur = 0;
  for (;;) {
    if (!h_motif_exec(&prog, cps, len, curseur, caps, buf_a, buf_b, pile, vu, &gen)) break;
    size_t debut_cp = (size_t)caps[0];
    size_t fin_cp = (size_t)caps[1];
    size_t debut_oct = pos[debut_cp];
    size_t fin_oct = pos[fin_cp];
    h_liste_pousser(l, h_texte_utf8(s + debut_oct, fin_oct - debut_oct));
    if (fin_cp == debut_cp) {
      if (fin_cp >= len) break;
      curseur = fin_cp + 1;
    } else {
      curseur = fin_cp;
    }
    if (curseur > len) break;
  }
  return liste;
}

HValeur h_remplacer_motif(HValeur motif, HValeur par, HValeur texte) {
  HValeur t = h_ou_vide(texte);
  HValeur r_val = h_ou_vide(par);
  HMProg prog;
  h_motif_compiler("remplacer le motif", motif, &prog);
  const char *s = h_t(t)->car;
  size_t n = h_t(t)->octets;
  const char *rep = h_t(r_val)->car;
  size_t rep_n = h_t(r_val)->octets;
  uint32_t *cps = NULL;
  size_t *pos = NULL;
  size_t len = h_utf8_decoder(s, n, &cps, &pos);

  HMPiste *buf_a = h_bloc((size_t)prog.nb_insts * sizeof(HMPiste));
  HMPiste *buf_b = h_bloc((size_t)prog.nb_insts * sizeof(HMPiste));
  HMPiste *pile = h_bloc((size_t)(prog.nb_insts * 2u + 4u) * sizeof(HMPiste));
  uint32_t *vu = h_bloc((size_t)prog.nb_insts * sizeof(uint32_t));
  memset(vu, 0, (size_t)prog.nb_insts * sizeof(uint32_t));
  uint32_t gen = 0;
  int32_t caps[H_MOTIF_MAX_SLOTS];

  HEcrit out;
  h_ecrit_debut(&out, n + 32);
  size_t curseur = 0;
  size_t ngroupes = prog.nb_groupes;
  for (;;) {
    if (!h_motif_exec(&prog, cps, len, curseur, caps, buf_a, buf_b, pile, vu, &gen)) break;
    size_t debut_cp = (size_t)caps[0];
    size_t fin_cp = (size_t)caps[1];
    size_t debut_oct = pos[debut_cp];
    size_t fin_oct = pos[fin_cp];
    size_t cur_oct = pos[curseur];
    if (debut_oct > cur_oct) h_ecrit(&out, s + cur_oct, debut_oct - cur_oct);
    for (size_t i = 0; i < rep_n; i++) {
      if (rep[i] == '$' && i + 1 < rep_n) {
        char k = rep[i + 1];
        if (k == '$') {
          h_ecrit(&out, "$", 1);
          i++;
          continue;
        }
        if (k == '&') {
          h_ecrit(&out, s + debut_oct, fin_oct - debut_oct);
          i++;
          continue;
        }
        if (k == '\x60') {
          h_ecrit(&out, s, debut_oct);
          i++;
          continue;
        }
        if (k == '\'') {
          h_ecrit(&out, s + fin_oct, n - fin_oct);
          i++;
          continue;
        }
        if (k >= '0' && k <= '9') {
          size_t g = (size_t)(k - '0');
          size_t avance = 1;
          if (i + 2 < rep_n && rep[i + 2] >= '0' && rep[i + 2] <= '9') {
            size_t g2 = g * 10 + (size_t)(rep[i + 2] - '0');
            if (g2 >= 1 && g2 < ngroupes) {
              g = g2;
              avance = 2;
            }
          }
          if (g >= 1 && g < ngroupes) {
            int32_t gs = caps[g * 2u];
            int32_t ge = caps[g * 2u + 1u];
            if (gs >= 0 && ge >= gs) {
              size_t gso = pos[(size_t)gs];
              size_t geo = pos[(size_t)ge];
              h_ecrit(&out, s + gso, geo - gso);
            }
            i += avance;
            continue;
          }
        }
      }
      h_ecrit(&out, &rep[i], 1);
    }
    if (fin_cp == debut_cp) {
      if (fin_cp >= len) {
        curseur = len;
        break;
      }
      size_t suiv_oct = pos[fin_cp + 1];
      h_ecrit(&out, s + fin_oct, suiv_oct - fin_oct);
      curseur = fin_cp + 1;
    } else {
      curseur = fin_cp;
    }
    if (curseur > len) break;
  }
  size_t reste_oct = pos[curseur];
  if (reste_oct < n) h_ecrit(&out, s + reste_oct, n - reste_oct);
  return h_texte_utf8((const char *)out.bloc->memoire, out.n);
}
`;
