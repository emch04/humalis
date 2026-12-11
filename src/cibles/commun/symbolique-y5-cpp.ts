/**
 * Couche C++17 sous licence MIT au-dessus de SymEngine 0.15.0 (boostmp, zéro LGPL) :
 * - Étape Y5 : primitives exactes (`hs_primitive`), intégrales définies (`hs_integrale`),
 *   développements en série de Taylor (`hs_serie`), et limites (`hs_limite` : bilatérale,
 *   droite, gauche, +infini, -infini).
 * - Honnêteté mathématique absolue :
 *   - toute primitive est systématiquement vérifiée par `diff(F, var) == f` ;
 *   - toute intégrale définie vérifie l'absence de pôle/discontinuité intérieure ;
 *   - toute forme hors périmètre garanti (ex. `exp(-x^2)`, `sin(x)/x`, oscillation,
 *     intégrale divergente) est refusée proprement en français, jamais un résultat faux.
 */
export const HUMALIS_SYMBOLIQUE_Y5_CPP = String.raw`
/* ═══════════════════════════════════════════════════════════════════════════
 * Couche C++17 MIT (Y5) : séries de Taylor, limites, primitives et intégrales
 * ═══════════════════════════════════════════════════════════════════════════ */

namespace {

constexpr int HS_MAX_ORDRE_SERIE = 30;
constexpr int HS_MAX_PROF_INT = 6;
constexpr int HS_MAX_PROF_LIM = 10;
constexpr double HS_PI = 3.14159265358979323846;

int signe_constante(const RCP<const Basic> &e);

/* Reecrit sqrt(P(t)) -> t^k * sqrt(P(t) / t^(2k)) pour t -> +infini quand deg(P) = 2k et lc(P) > 0. */
class NormaliseurRacineInfini : public BaseVisitor<NormaliseurRacineInfini> {
public:
  RCP<const Symbol> t;
  RCP<const Basic> res;
  bool modifie = false;

  explicit NormaliseurRacineInfini(const RCP<const Symbol> &sym) : t(sym) {}

  RCP<const Basic> appliquer(const RCP<const Basic> &x) {
    x->accept(*this);
    return res;
  }

  void bvisit(const Pow &x) {
    auto b = appliquer(x.get_base());
    auto e = appliquer(x.get_exp());
    if (eq(*e, *rational(1, 2)) && has_symbol(*b, *t)) {
      std::string raison;
      if (verifier_developpement_sur(b, raison)) {
        std::vector<RCP<const Basic>> c;
        if (extraire_poly_symbolique(expand(b), t, c) && c.size() >= 3) {
          int deg = static_cast<int>(c.size()) - 1;
          if (deg % 2 == 0 && signe_constante(c.back()) > 0) {
            int k = deg / 2;
            auto red = simplifier_interne(expand(div(b, pow(t, integer(deg)))));
            modifie = true;
            res = mul(pow(t, integer(k)), sqrt(red));
            return;
          }
        }
      }
    }
    res = pow(b, e);
  }
  void bvisit(const Add &x) { vec_basic a; for (const auto &v : x.get_args()) a.push_back(appliquer(v)); res = add(a); }
  void bvisit(const Mul &x) { vec_basic a; for (const auto &v : x.get_args()) a.push_back(appliquer(v)); res = mul(a); }
  void bvisit(const Basic &x) { res = x.rcp_from_this(); }
};

/* Verifie si une expression contient Derivative ou Subs (derivee non evaluee). */
bool contient_derivee_ou_subs(const RCP<const Basic> &e) {
  std::vector<RCP<const Basic>> pile = {e};
  while (!pile.empty()) {
    auto cur = pile.back();
    pile.pop_back();
    if (is_a<Derivative>(*cur) || is_a<Subs>(*cur)) return true;
    for (const auto &a : cur->get_args()) pile.push_back(a);
  }
  return false;
}

/* Verifie si une expression contient une fonction trigonometrique oscillante dependant de var. */
bool contient_trigo_de_var(const RCP<const Basic> &e, const RCP<const Symbol> &var) {
  std::vector<RCP<const Basic>> pile = {e};
  while (!pile.empty()) {
    auto cur = pile.back();
    pile.pop_back();
    if ((is_a<Sin>(*cur) || is_a<Cos>(*cur) || is_a<Tan>(*cur)) && has_symbol(*cur, *var)) return true;
    for (const auto &a : cur->get_args()) pile.push_back(a);
  }
  return false;
}

/* Extrait une forme affine a*var + b (avec a != 0 et a, b independants de var). */
bool extraire_affine(const RCP<const Basic> &e, const RCP<const Symbol> &var,
                     RCP<const Basic> &a_out, RCP<const Basic> &b_out) {
  if (!has_symbol(*e, *var)) return false;
  auto da = simplifier_interne(e->diff(var));
  if (has_symbol(*da, *var) || est_equivalente_interne(da, zero)) return false;
  map_basic_basic mz;
  mz[var] = zero;
  RCP<const Basic> b;
  try {
    b = simplifier_interne(e->subs(mz));
  } catch (...) {
    return false;
  }
  if (has_symbol(*b, *var)) return false;
  if (!est_equivalente_interne(e, add(mul(da, var), b))) return false;
  a_out = da;
  b_out = b;
  return true;
}

/* ─── Séries de Taylor exactes (SymEngine::series + Taylor direct) ──────── */

bool contient_puissance_negative_var(const RCP<const Basic> &e, const RCP<const Symbol> &var) {
  std::vector<RCP<const Basic>> pile = {e};
  while (!pile.empty()) {
    auto cur = pile.back();
    pile.pop_back();
    if (is_a<Pow>(*cur)) {
      const auto &pw = down_cast<const Pow &>(*cur);
      if (has_symbol(*pw.get_base(), *var)) {
        if (is_a_Number(*pw.get_exp()) && down_cast<const Number &>(*pw.get_exp()).is_negative()) {
          return true;
        }
      }
    }
    for (const auto &a : cur->get_args()) pile.push_back(a);
  }
  return false;
}

/* Calcul de serie de Taylor en t = 0 jusqu'au degre ordre inclus (polynome sans O(...)). */
bool calculer_serie_en_zero(const RCP<const Basic> &g, const RCP<const Symbol> &t, int ordre,
                            RCP<const Basic> &sortie, std::string &erreur) {
  /* Methode 1 : SymEngine::series (gere aussi les singularites apparentes comme sin(t)/t) */
  try {
    /* Estimer l'ordre du zero du denominateur en t = 0 pour ne pas perdre de termes (ex. sin(t)/t) */
    int extra_prec = 0;
    RCP<const Basic> gn, gd;
    as_numer_denom(g, outArg(gn), outArg(gd));
    if (!eq(*gd, *one) && has_symbol(*gd, *t)) {
      map_basic_basic m0;
      m0[t] = zero;
      auto dcur = gd;
      while (extra_prec < 6) {
        try {
          auto v = dcur->subs(m0);
          if (!est_equivalente_interne(v, zero)) break;
        } catch (...) {
          break;
        }
        dcur = dcur->diff(t);
        extra_prec++;
      }
    }
    unsigned int prec = static_cast<unsigned int>(ordre + 1 + extra_prec);
    auto ser = series(g, t, prec);
    auto dict = ser->as_dict();
    /* Rejeter toute puissance negative (pole, ex. 1/t) */
    for (const auto &kv : dict) {
      if (kv.first < 0 && !est_equivalente_interne(kv.second, zero)) {
        erreur = "la formule presente un pole en ce point et n'admet pas de developpement de Taylor.";
        return false;
      }
    }
    vec_basic termes;
    for (int k = 0; k <= ordre; k++) {
      auto it = dict.find(k);
      if (it == dict.end()) continue;
      auto c = simplifier_interne(it->second);
      if (contient_non_fini(c) || contient_derivee_ou_subs(c)) {
        throw SymEngineException("coefficient non fini dans la serie");
      }
      if (est_equivalente_interne(c, zero)) continue;
      if (k == 0) termes.push_back(c);
      else if (k == 1) termes.push_back(mul(c, t));
      else termes.push_back(mul(c, pow(t, integer(k))));
    }
    sortie = termes.empty() ? RCP<const Basic>(zero) : add(termes);
    if (!contient_non_fini(sortie) && !contient_derivee_ou_subs(sortie) && !contient_puissance_negative_var(sortie, t)) {
      return true;
    }
  } catch (...) {
    /* Fallback sur Taylor direct par derivees successives */
  }

  /* Methode 2 : Formule de Taylor directe sum_{k=0}^{ordre} f^(k)(0) / k! * t^k */
  try {
    vec_basic termes;
    auto cur = g;
    integer_class fact(1);
    map_basic_basic m0;
    m0[t] = zero;
    for (int k = 0; k <= ordre; k++) {
      if (k > 0) {
        cur = cur->diff(t);
        if (compter_noeuds(cur, HS_MAX_NOEUDS) > HS_MAX_NOEUDS) {
          erreur = "le developpement en serie depasse la taille maximale autorisee.";
          return false;
        }
        fact *= k;
      }
      if (contient_derivee_ou_subs(cur)) {
        erreur = "la formule n'est pas suffisamment derivable en ce point pour un developpement de Taylor.";
        return false;
      }
      auto val = simplifier_interne(cur->subs(m0));
      if (contient_non_fini(val) || contient_derivee_ou_subs(val)) {
        erreur = "la formule n'est pas definie ou pas derivable en ce point.";
        return false;
      }
      /* Verifier que val est bien reel si pas de symbole libre dans g et pas de I dans g */
      if (!contient_imaginaire(g) && free_symbols(*val).empty()) {
        double re = 0.0, im = 0.0;
        if (!evaluer_complexe_double(val, re, im) || std::fabs(im) > 1e-10 * std::max(1.0, std::fabs(re))) {
          erreur = "la formule est hors du domaine reel en ce point.";
          return false;
        }
      }
      if (!est_equivalente_interne(val, zero)) {
        auto coef = simplifier_interne(div(val, integer(fact)));
        if (k == 0) termes.push_back(coef);
        else if (k == 1) termes.push_back(mul(coef, t));
        else termes.push_back(mul(coef, pow(t, integer(k))));
      }
    }
    sortie = termes.empty() ? RCP<const Basic>(zero) : add(termes);
    return true;
  } catch (const DivisionByZeroError &) {
    erreur = "la formule presente une singularite (division par zero) en ce point.";
    return false;
  } catch (...) {
    erreur = "impossible de calculer le developpement en serie en ce point.";
    return false;
  }
}

/* ─── Moteur de limites (0+, 0-, bilatérale, +infini, -infini) ──────────── */

bool est_plus_infini(const RCP<const Basic> &e) {
  return is_a<Infty>(*e) && down_cast<const Infty &>(*e).is_positive_infinity();
}
bool est_moins_infini(const RCP<const Basic> &e) {
  return is_a<Infty>(*e) && down_cast<const Infty &>(*e).is_negative_infinity();
}
bool est_infini_reel(const RCP<const Basic> &e) {
  return est_plus_infini(e) || est_moins_infini(e);
}

/* Teste l'egalite de deux limites (y compris +infini et -infini). */
bool limites_egales(const RCP<const Basic> &a, const RCP<const Basic> &b) {
  if (est_plus_infini(a) && est_plus_infini(b)) return true;
  if (est_moins_infini(a) && est_moins_infini(b)) return true;
  if (est_infini_reel(a) || est_infini_reel(b)) return false;
  return est_equivalente_interne(a, b);
}

/* Determine le signe (+1, -1, 0 si inconnu) d'une expression reelle constante ou en s -> 0+. */
int signe_constante(const RCP<const Basic> &e) {
  if (est_plus_infini(e)) return 1;
  if (est_moins_infini(e)) return -1;
  if (est_equivalente_interne(e, zero)) return 0;
  double re = 0.0, im = 0.0;
  if (evaluer_complexe_double(e, re, im) && std::fabs(im) <= 1e-11 * std::max(1.0, std::fabs(re))) {
    if (re > 1e-15) return 1;
    if (re < -1e-15) return -1;
  }
  return 0;
}

/* Determine le signe (+1 ou -1) de u(s) pour s -> 0+ (par serie ou substitution proche de 0+). */
int signe_vers_zero_plus(const RCP<const Basic> &u, const RCP<const Symbol> &s) {
  if (!has_symbol(*u, *s)) return signe_constante(u);
  /* 1. Terme dominant par serie en s = 0 */
  try {
    auto ser = series(u, s, 8);
    auto dict = ser->as_dict();
    int min_k = 1000000;
    RCP<const Basic> lead;
    for (const auto &kv : dict) {
      if (!est_equivalente_interne(kv.second, zero) && kv.first < min_k) {
        min_k = kv.first;
        lead = kv.second;
      }
    }
    if (!lead.is_null()) {
      int sg = signe_constante(lead);
      if (sg != 0) return sg;
    }
  } catch (...) {}
  /* 2. Echantillonnage numerique concordant en s = 1e-4 et s = 1e-7 */
  if (free_symbols(*u).size() == 1) {
    try {
      map_basic_basic m1, m2;
      m1[s] = rational(1, 10000);
      m2[s] = rational(1, 10000000);
      double r1 = 0, i1 = 0, r2 = 0, i2 = 0;
      if (evaluer_complexe_double(u->subs(m1), r1, i1) && evaluer_complexe_double(u->subs(m2), r2, i2)) {
        if (std::fabs(i1) < 1e-11 && std::fabs(i2) < 1e-11) {
          if (r1 > 0 && r2 > 0) return 1;
          if (r1 < 0 && r2 < 0) return -1;
        }
      }
    } catch (...) {}
  }
  return 0;
}

/* Reecrit abs(u(s)) pour s -> 0+ selon le signe de u(s) en 0+. */
class ReecrivainAbsZeroPlus : public BaseVisitor<ReecrivainAbsZeroPlus> {
public:
  RCP<const Symbol> s;
  RCP<const Basic> res;
  bool echec = false;

  explicit ReecrivainAbsZeroPlus(const RCP<const Symbol> &sym) : s(sym) {}

  RCP<const Basic> appliquer(const RCP<const Basic> &x) {
    x->accept(*this);
    return res;
  }

  void bvisit(const Abs &x) {
    auto arg = appliquer(x.get_arg());
    if (echec) { res = abs(arg); return; }
    int sg = signe_vers_zero_plus(arg, s);
    if (sg > 0) res = arg;
    else if (sg < 0) res = neg(arg);
    else { echec = true; res = abs(arg); }
  }
  void bvisit(const Add &x) {
    vec_basic a; for (const auto &v : x.get_args()) a.push_back(appliquer(v)); res = add(a);
  }
  void bvisit(const Mul &x) {
    vec_basic a; for (const auto &v : x.get_args()) a.push_back(appliquer(v)); res = mul(a);
  }
  void bvisit(const Pow &x) { res = pow(appliquer(x.get_base()), appliquer(x.get_exp())); }
  void bvisit(const Sin &x) { res = sin(appliquer(x.get_arg())); }
  void bvisit(const Cos &x) { res = cos(appliquer(x.get_arg())); }
  void bvisit(const Tan &x) { res = tan(appliquer(x.get_arg())); }
  void bvisit(const Log &x) { res = log(appliquer(x.get_arg())); }
  void bvisit(const ATan &x) { res = atan(appliquer(x.get_arg())); }
  void bvisit(const ASin &x) { res = asin(appliquer(x.get_arg())); }
  void bvisit(const ACos &x) { res = acos(appliquer(x.get_arg())); }
  void bvisit(const Basic &x) { res = x.rcp_from_this(); }
};

/* Forward declarations pour la recursion limite 0+ <-> +infini */
bool limite_zero_plus(const RCP<const Basic> &f, const RCP<const Symbol> &s,
                      RCP<const Basic> &out, std::string &erreur, int prof);
bool limite_plus_infini(const RCP<const Basic> &f, const RCP<const Symbol> &t,
                        RCP<const Basic> &out, std::string &erreur, int prof);

/* Verifie si une expression a une singularite en s = 0 a l'interieur d'une fonction transcendante
 * ou une puissance u(s)^v(s) a exposant dependant de s (cas ou SymEngine::series produit des series fausses). */
bool a_singularite_dans_transcendante(const RCP<const Basic> &f, const RCP<const Symbol> &s) {
  auto arg_non_fini_en_zero = [&](const RCP<const Basic> &arg) -> bool {
    if (!has_symbol(*arg, *s)) return false;
    if (contient_puissance_negative_var(arg, s)) return true;
    RCP<const Basic> an, ad;
    as_numer_denom(arg, outArg(an), outArg(ad));
    if (!eq(*ad, *one) && has_symbol(*ad, *s)) {
      try {
        map_basic_basic m0;
        m0[s] = zero;
        auto v = ad->subs(m0);
        if (est_equivalente_interne(v, zero)) return true;
      } catch (...) {
        return true;
      }
    }
    return false;
  };
  std::vector<RCP<const Basic>> pile = {f};
  while (!pile.empty()) {
    auto cur = pile.back();
    pile.pop_back();
    if (!has_symbol(*cur, *s)) continue;
    if (is_a<Sin>(*cur) || is_a<Cos>(*cur) || is_a<Tan>(*cur) || is_a<ATan>(*cur)
        || is_a<ASin>(*cur) || is_a<ACos>(*cur)) {
      if (arg_non_fini_en_zero(cur->get_args()[0])) return true;
    } else if (is_a<Log>(*cur)) {
      auto arg = down_cast<const Log &>(*cur).get_arg();
      if (arg_non_fini_en_zero(arg)) return true;
      try {
        map_basic_basic m0;
        m0[s] = zero;
        auto v = arg->subs(m0);
        if (est_equivalente_interne(v, zero)) return true;
      } catch (...) {
        return true;
      }
    } else if (is_a<Pow>(*cur)) {
      const auto &pw = down_cast<const Pow &>(*cur);
      if (eq(*pw.get_base(), *E)) {
        if (arg_non_fini_en_zero(pw.get_exp())) return true;
      } else if (has_symbol(*pw.get_exp(), *s)) {
        return true; /* u(s)^v(s) : traiter via exp(v*ln(u)), jamais via series brut */
      } else if (!is_a<Integer>(*pw.get_exp()) && arg_non_fini_en_zero(pw.get_base())) {
        return true; /* (1/s^2 + ...)^(1/2) : ne pas laisser SymEngine::series inverser le signe */
      }
    }
    for (const auto &a : cur->get_args()) pile.push_back(a);
  }
  return false;
}

/* Terme dominant par serie de Laurent en s -> 0+. Retourne 1 si trouve, 0 sinon. */
int limite_par_serie_zero_plus(const RCP<const Basic> &f, const RCP<const Symbol> &s,
                               RCP<const Basic> &out, std::string &erreur) {
  if (a_singularite_dans_transcendante(f, s)) return 0;
  try {
    for (unsigned int prec : {6u, 12u}) {
      auto ser = series(f, s, prec);
      auto dict = ser->as_dict();
      int min_k = 1000000;
      RCP<const Basic> lead;
      for (const auto &kv : dict) {
        if (!est_equivalente_interne(kv.second, zero) && kv.first < min_k) {
          min_k = kv.first;
          lead = kv.second;
        }
      }
      if (lead.is_null()) {
        /* Tous les coefficients jusqu'a prec-1 sont nuls : verifie si f == 0 ou reessaie prec superieure */
        if (est_equivalente_interne(f, zero)) { out = zero; return 1; }
        continue;
      }
      lead = simplifier_interne(lead);
      if (contient_non_fini(lead)) return 0;
      if (min_k > 0) {
        out = zero;
        return 1;
      }
      if (min_k == 0) {
        if (!contient_imaginaire(f) && free_symbols(*lead).empty()) {
          double re = 0, im = 0;
          if (!evaluer_complexe_double(lead, re, im) || std::fabs(im) > 1e-10 * std::max(1.0, std::fabs(re))) {
            return 0;
          }
        }
        out = lead;
        return 1;
      }
      /* min_k < 0 : pole d'ordre |min_k| -> +/- infini selon le signe de lead (car s > 0) */
      int sg = signe_constante(lead);
      if (sg > 0) { out = Inf; return 1; }
      if (sg < 0) { out = NegInf; return 1; }
      erreur = "la limite diverge mais son signe depend d'un parametre inconnu.";
      return -1;
    }
  } catch (...) {}
  return 0;
}

/* Calcule lim_{s -> 0+} f(s). */
bool limite_zero_plus(const RCP<const Basic> &f_in, const RCP<const Symbol> &s,
                      RCP<const Basic> &out, std::string &erreur, int prof) {
  if (prof > HS_MAX_PROF_LIM) {
    erreur = "la limite est trop imbriquee pour etre determinee.";
    return false;
  }
  auto f = simplifier_interne(f_in);
  if (!has_symbol(*f, *s)) {
    out = f;
    return true;
  }

  /* 0. Eliminer abs(...) en utilisant s -> 0+ */
  ReecrivainAbsZeroPlus rabs(s);
  auto f_sans_abs = rabs.appliquer(f);
  if (!rabs.echec && !eq(*f_sans_abs, *f)) {
    return limite_zero_plus(f_sans_abs, s, out, erreur, prof + 1);
  }

  /* 1. Mise au meme denominateur et annulation PGCD (ex. (x^2-1)/(x-1)) */
  auto f_red = annuler_fraction(f);

  /* 2. Substitution directe s = 0 (si defini et fini dans R) */
  try {
    map_basic_basic m0;
    m0[s] = zero;
    auto v0 = f_red->subs(m0);
    if (!contient_non_fini(v0) && !contient_derivee_ou_subs(v0)) {
      bool ok_reel = true;
      if (!contient_imaginaire(f_red) && free_symbols(*v0).empty()) {
        double re = 0, im = 0;
        if (!evaluer_complexe_double(v0, re, im) || std::fabs(im) > 1e-10 * std::max(1.0, std::fabs(re))) {
          ok_reel = false;
        }
      }
      if (ok_reel) {
        out = simplifier_interne(v0);
        return true;
      }
    }
  } catch (...) {}

  /* 3. Serie de Laurent en 0+ (couvre sin(s)/s, (1-cos(s))/s^2, (exp(s)-1)/s, 1/s, 1/s^2, ...) */
  int st_ser = limite_par_serie_zero_plus(f_red, s, out, erreur);
  if (st_ser == 1) return true;
  if (st_ser == -1) return false;

  /* 4. Fonctions elementaires composees */
  if (is_a<Pow>(*f_red)) {
    const auto &pw = down_cast<const Pow &>(*f_red);
    auto base = pw.get_base();
    auto expo = pw.get_exp();
    /* exp(u(s)) */
    if (eq(*base, *E)) {
      RCP<const Basic> lu;
      if (!limite_zero_plus(expo, s, lu, erreur, prof + 1)) return false;
      if (est_plus_infini(lu)) { out = Inf; return true; }
      if (est_moins_infini(lu)) { out = zero; return true; }
      out = simplifier_interne(exp(lu));
      return true;
    }
    /* Forme u(s)^v(s) avec v dependant de s : passer par exp(v*ln(u)) */
    if (has_symbol(*expo, *s)) {
      RCP<const Basic> lu;
      if (limite_zero_plus(mul(expo, log(base)), s, lu, erreur, prof + 1)) {
        if (est_plus_infini(lu)) { out = Inf; return true; }
        if (est_moins_infini(lu)) { out = zero; return true; }
        out = simplifier_interne(exp(lu));
        return true;
      }
    }
    /* Puissance constante u(s)^p */
    if (!has_symbol(*expo, *s)) {
      RCP<const Basic> lb;
      if (limite_zero_plus(base, s, lb, erreur, prof + 1)) {
        double pe = 0, pi_v = 0;
        if (evaluer_complexe_double(expo, pe, pi_v) && std::fabs(pi_v) < 1e-12) {
          if (est_plus_infini(lb)) {
            if (pe > 0) { out = Inf; return true; }
            if (pe < 0) { out = zero; return true; }
          } else if (est_moins_infini(lb)) {
            if (pe < 0) { out = zero; return true; }
            if (is_a<Integer>(*expo)) {
              long long ie = 0;
              if (hs_en_int64(down_cast<const Integer &>(*expo).as_integer_class(), ie) && ie > 0) {
                out = (ie % 2 == 0) ? RCP<const Basic>(Inf) : RCP<const Basic>(NegInf);
                return true;
              }
            }
          } else if (est_equivalente_interne(lb, zero)) {
            if (pe > 0) {
              /* Verifier signe de base en 0+ si exposant non entier (ex. sqrt(s)) */
              if (!is_a<Integer>(*expo) && signe_vers_zero_plus(base, s) < 0) {
                erreur = "la formule n'est pas definie dans les reels de ce cote.";
                return false;
              }
              out = zero;
              return true;
            }
            if (pe < 0) {
              int sg = signe_vers_zero_plus(base, s);
              if (sg > 0) { out = Inf; return true; }
              if (sg < 0 && is_a<Integer>(*expo)) {
                long long ie = 0;
                if (hs_en_int64(down_cast<const Integer &>(*expo).as_integer_class(), ie)) {
                  out = (ie % 2 == 0) ? RCP<const Basic>(Inf) : RCP<const Basic>(NegInf);
                  return true;
                }
              }
            }
          } else {
            auto r = simplifier_interne(pow(lb, expo));
            if (est_solution_reelle(r)) { out = r; return true; }
          }
        }
      }
    }
  }

  if (is_a<Log>(*f_red)) {
    auto u = down_cast<const Log &>(*f_red).get_arg();
    RCP<const Basic> lu;
    if (!limite_zero_plus(u, s, lu, erreur, prof + 1)) return false;
    if (est_plus_infini(lu)) { out = Inf; return true; }
    if (est_moins_infini(lu)) {
      erreur = "le logarithme n'est pas defini pour des valeurs negatives.";
      return false;
    }
    if (est_equivalente_interne(lu, zero)) {
      int sg = signe_vers_zero_plus(u, s);
      if (sg > 0) { out = NegInf; return true; }
      erreur = "le logarithme n'est pas defini pour des valeurs negatives.";
      return false;
    }
    if (signe_constante(lu) < 0) {
      erreur = "le logarithme n'est pas defini pour des valeurs negatives.";
      return false;
    }
    out = simplifier_interne(log(lu));
    return true;
  }

  if (is_a<Sin>(*f_red) || is_a<Cos>(*f_red) || is_a<Tan>(*f_red) || is_a<ATan>(*f_red)) {
    auto u = f_red->get_args()[0];
    RCP<const Basic> lu;
    if (limite_zero_plus(u, s, lu, erreur, prof + 1)) {
      if (is_a<ATan>(*f_red)) {
        if (est_plus_infini(lu)) { out = div(pi, integer(2)); return true; }
        if (est_moins_infini(lu)) { out = neg(div(pi, integer(2))); return true; }
        out = simplifier_interne(atan(lu));
        return true;
      }
      if (est_infini_reel(lu)) {
        erreur = "la limite n'existe pas (oscillation de la fonction trigonometrique).";
        return false;
      }
      if (is_a<Sin>(*f_red)) { out = simplifier_interne(sin(lu)); return true; }
      if (is_a<Cos>(*f_red)) { out = simplifier_interne(cos(lu)); return true; }
      if (is_a<Tan>(*f_red)) {
        auto cv = simplifier_interne(cos(lu));
        if (!est_equivalente_interne(cv, zero)) { out = simplifier_interne(tan(lu)); return true; }
      }
    }
  }

  /* 5. Somme : calculer terme a terme si pas d'indeterminee inf - inf */
  if (is_a<Add>(*f_red)) {
    vec_basic finies;
    int nb_pinf = 0, nb_minf = 0;
    bool tous_ok = true;
    for (const auto &t : f_red->get_args()) {
      RCP<const Basic> lt;
      std::string err_t;
      if (!limite_zero_plus(t, s, lt, err_t, prof + 1)) { tous_ok = false; break; }
      if (est_plus_infini(lt)) nb_pinf++;
      else if (est_moins_infini(lt)) nb_minf++;
      else finies.push_back(lt);
    }
    if (tous_ok) {
      if (nb_pinf > 0 && nb_minf == 0) { out = Inf; return true; }
      if (nb_minf > 0 && nb_pinf == 0) { out = NegInf; return true; }
      if (nb_pinf == 0 && nb_minf == 0) {
        out = finies.empty() ? RCP<const Basic>(zero) : simplifier_interne(add(finies));
        return true;
      }
    }
  }

  /* 6. Produit / Quotient + L'Hopital (pour s*ln(s), ln(s)/s, exp(-1/s)/s, etc.) */
  RCP<const Basic> num, den;
  as_numer_denom(f_red, outArg(num), outArg(den));
  if (!eq(*den, *one) && has_symbol(*den, *s)) {
    RCP<const Basic> ln_v, ld_v;
    std::string e1, e2;
    bool ok_n = limite_zero_plus(num, s, ln_v, e1, prof + 1);
    bool ok_d = limite_zero_plus(den, s, ld_v, e2, prof + 1);
    if (ok_n && ok_d) {
      bool n_zero = est_equivalente_interne(ln_v, zero);
      bool d_zero = est_equivalente_interne(ld_v, zero);
      bool n_inf = est_infini_reel(ln_v);
      bool d_inf = est_infini_reel(ld_v);
      if (!n_inf && !d_inf && !d_zero) {
        out = simplifier_interne(div(ln_v, ld_v));
        return true;
      }
      if (!n_inf && d_inf) { out = zero; return true; }
      if (!n_zero && d_zero) {
        int sn = signe_constante(ln_v);
        int sd = signe_vers_zero_plus(den, s);
        if (sn != 0 && sd != 0) { out = (sn * sd > 0) ? RCP<const Basic>(Inf) : RCP<const Basic>(NegInf); return true; }
      }
      if (n_inf && !d_inf && !d_zero) {
        int sn = signe_constante(ln_v);
        int sd = signe_constante(ld_v);
        if (sn != 0 && sd != 0) { out = (sn * sd > 0) ? RCP<const Basic>(Inf) : RCP<const Basic>(NegInf); return true; }
      }
      /* Forme indeterminee 0/0 ou inf/inf : regle de L'Hopital bornee */
      if ((n_zero && d_zero) || (n_inf && d_inf)) {
        if (prof < 4 && compter_noeuds(f_red, 2000) <= 2000) {
          auto dn = num->diff(s);
          auto dd = den->diff(s);
          if (!est_equivalente_interne(dd, zero) && !contient_derivee_ou_subs(dn) && !contient_derivee_ou_subs(dd)) {
            auto quot = simplifier_interne(div(dn, dd));
            if (compter_noeuds(quot, 2000) <= 2000) {
              if (limite_zero_plus(quot, s, out, erreur, prof + 1)) return true;
            }
          }
        }
      }
    }
  }

  /* Produit f = A * B (ex. s * ln(s) -> ln(s) / (1/s) ou s * sin(1/s) -> 0) */
  if (is_a<Mul>(*f_red)) {
    /* Cas borne * 0 (ex. s * sin(1/s) -> 0) */
    vec_basic args = f_red->get_args();
    if (args.size() == 2) {
      auto test_borne_zero = [&](const RCP<const Basic> &a, const RCP<const Basic> &b) -> bool {
        if (is_a<Sin>(*a) || is_a<Cos>(*a)) {
          RCP<const Basic> lb;
          std::string eb;
          if (limite_zero_plus(b, s, lb, eb, prof + 1) && est_equivalente_interne(lb, zero)) {
            out = zero;
            return true;
          }
        }
        return false;
      };
      if (test_borne_zero(args[0], args[1]) || test_borne_zero(args[1], args[0])) return true;
    }

    /* Separer facteurs -> 0 et facteurs -> infini, ou produit direct si non indetermine */
    vec_basic finies;
    int nb_zero = 0, nb_inf = 0;
    int signe_inf = 1;
    bool tous_ok = true;
    vec_basic facs_zero, facs_inf;
    for (const auto &a : args) {
      RCP<const Basic> la;
      std::string ea;
      if (!limite_zero_plus(a, s, la, ea, prof + 1)) { tous_ok = false; break; }
      if (est_equivalente_interne(la, zero)) { nb_zero++; facs_zero.push_back(a); }
      else if (est_infini_reel(la)) {
        nb_inf++;
        facs_inf.push_back(a);
        signe_inf *= est_plus_infini(la) ? 1 : -1;
      } else {
        finies.push_back(la);
      }
    }
    if (tous_ok) {
      if (nb_zero > 0 && nb_inf == 0) { out = zero; return true; }
      if (nb_inf > 0 && nb_zero == 0) {
        auto prod_f = finies.empty() ? RCP<const Basic>(one) : simplifier_interne(mul(finies));
        int sf = signe_constante(prod_f);
        if (sf != 0) { out = (sf * signe_inf > 0) ? RCP<const Basic>(Inf) : RCP<const Basic>(NegInf); return true; }
      }
      if (nb_zero == 0 && nb_inf == 0) {
        out = simplifier_interne(mul(finies));
        return true;
      }
      /* Forme 0 * inf : reecrire en (facs_inf) / (1 / facs_zero) pour L'Hopital */
      if (nb_zero > 0 && nb_inf > 0 && prof < 4) {
        auto num_h = mul(facs_inf);
        auto den_h = div(one, mul(facs_zero));
        auto c_f = finies.empty() ? RCP<const Basic>(one) : mul(finies);
        auto dn = num_h->diff(s);
        auto dd = den_h->diff(s);
        if (!est_equivalente_interne(dd, zero)) {
          auto q = simplifier_interne(mul(c_f, div(dn, dd)));
          if (limite_zero_plus(q, s, out, erreur, prof + 1)) return true;
        }
      }
    }
  }

  /* 7. Changement de variable t = 1/s -> +infini (pour exp(-1/s)/s^k, etc.) */
  if (prof < 3) {
    auto t = symbol("__hs_inf");
    map_basic_basic m;
    m[s] = div(one, t);
    auto g_inf = simplifier_interne(f_red->subs(m));
    if (limite_plus_infini(g_inf, t, out, erreur, prof + 2)) return true;
  }

  if (erreur.empty()) {
    erreur = "impossible de determiner cette limite de facon certaine.";
  }
  return false;
}

/* Calcule lim_{t -> +infini} f(t). */
bool limite_plus_infini(const RCP<const Basic> &f_in, const RCP<const Symbol> &t,
                        RCP<const Basic> &out, std::string &erreur, int prof) {
  if (prof > HS_MAX_PROF_LIM) {
    erreur = "la limite a l'infini est trop complexe pour etre determinee.";
    return false;
  }
  auto f = simplifier_interne(f_in);
  if (!has_symbol(*f, *t)) {
    out = f;
    return true;
  }
  if (eq(*f, *t)) { out = Inf; return true; }

  /* 0. Forme puissance u(t)^v(t) a exposant dependant de t (ex. (1 + 1/t)^t -> e) AVANT annuler_fraction */
  if (is_a<Pow>(*f) && !eq(*down_cast<const Pow &>(*f).get_base(), *E) && has_symbol(*down_cast<const Pow &>(*f).get_exp(), *t)) {
    const auto &pw = down_cast<const Pow &>(*f);
    auto u = symbol("__hs_u0");
    map_basic_basic m;
    m[t] = div(one, u);
    auto exp_arg_0 = mul(pw.get_exp()->subs(m), log(pw.get_base()->subs(m)));
    RCP<const Basic> le;
    if (limite_zero_plus(exp_arg_0, u, le, erreur, prof + 1)) {
      if (est_plus_infini(le)) { out = Inf; return true; }
      if (est_moins_infini(le)) { out = zero; return true; }
      out = simplifier_interne(exp(le));
      return true;
    }
  }

  /* 1. Fraction rationnelle P(t) / Q(t) : comparaison directe des termes dominants */
  auto f_red = annuler_fraction(f);
  RCP<const Basic> num, den;
  as_numer_denom(f_red, outArg(num), outArg(den));
  std::string raison;
  if (verifier_developpement_sur(num, raison) && verifier_developpement_sur(den, raison)) {
    std::vector<RCP<const Basic>> cp, cq;
    if (extraire_poly_symbolique(expand(num), t, cp) && extraire_poly_symbolique(expand(den), t, cq) && !cq.empty()) {
      int dp = static_cast<int>(cp.size()) - 1;
      int dq = static_cast<int>(cq.size()) - 1;
      if (dp < dq) { out = zero; return true; }
      if (dp == dq) { out = simplifier_interne(div(cp.back(), cq.back())); return true; }
      auto ratio = simplifier_interne(div(cp.back(), cq.back()));
      int sg = signe_constante(ratio);
      if (sg > 0) { out = Inf; return true; }
      if (sg < 0) { out = NegInf; return true; }
      erreur = "la limite diverge a l'infini mais son signe depend d'un parametre inconnu.";
      return false;
    }
  }

  /* 2. Changement de variable u = 1/t -> 0+ si cela reste analytique en 0+ (couvre sqrt(t^2+t)-t, (1+1/t)^t, t*sin(1/t)) */
  if (prof < 3) {
    auto u = symbol("__hs_u0");
    map_basic_basic m;
    m[t] = div(one, u);
    auto g0 = f_red->subs(m);
    /* Ne tente serie en 0+ que si pas de exp(c/u) ni sin(1/u) oscillant */
    int st_ser = limite_par_serie_zero_plus(g0, u, out, erreur);
    if (st_ser == 1) return true;
    if (st_ser == -1) return false;
  }

  /* 3. Fonctions elementaires composees en +infini */
  if (is_a<Pow>(*f_red)) {
    const auto &pw = down_cast<const Pow &>(*f_red);
    auto base = pw.get_base();
    auto expo = pw.get_exp();
    if (eq(*base, *E)) {
      RCP<const Basic> le;
      if (!limite_plus_infini(expo, t, le, erreur, prof + 1)) return false;
      if (est_plus_infini(le)) { out = Inf; return true; }
      if (est_moins_infini(le)) { out = zero; return true; }
      out = simplifier_interne(exp(le));
      return true;
    }
    if (has_symbol(*expo, *t)) {
      /* u(t)^v(t) = exp(v(t) * ln(u(t))) -> ex. (1 + a/t)^t -> e^a */
      auto u = symbol("__hs_u0");
      map_basic_basic m;
      m[t] = div(one, u);
      auto exp_arg_0 = mul(expo->subs(m), log(base->subs(m)));
      RCP<const Basic> le;
      if (limite_zero_plus(exp_arg_0, u, le, erreur, prof + 1)) {
        if (est_plus_infini(le)) { out = Inf; return true; }
        if (est_moins_infini(le)) { out = zero; return true; }
        out = simplifier_interne(exp(le));
        return true;
      }
    }
    if (!has_symbol(*expo, *t)) {
      RCP<const Basic> lb;
      if (limite_plus_infini(base, t, lb, erreur, prof + 1)) {
        double pe = 0, pi_v = 0;
        if (evaluer_complexe_double(expo, pe, pi_v) && std::fabs(pi_v) < 1e-12) {
          if (est_plus_infini(lb)) {
            if (pe > 0) { out = Inf; return true; }
            if (pe < 0) { out = zero; return true; }
          } else if (est_moins_infini(lb)) {
            if (pe < 0) { out = zero; return true; }
            if (is_a<Integer>(*expo)) {
              long long ie = 0;
              if (hs_en_int64(down_cast<const Integer &>(*expo).as_integer_class(), ie) && ie > 0) {
                out = (ie % 2 == 0) ? RCP<const Basic>(Inf) : RCP<const Basic>(NegInf);
                return true;
              }
            }
          } else if (est_equivalente_interne(lb, zero)) {
            if (pe > 0) { out = zero; return true; }
          } else {
            out = simplifier_interne(pow(lb, expo));
            return true;
          }
        }
      }
    }
  }

  if (is_a<Log>(*f_red)) {
    RCP<const Basic> lu;
    if (!limite_plus_infini(down_cast<const Log &>(*f_red).get_arg(), t, lu, erreur, prof + 1)) return false;
    if (est_plus_infini(lu)) { out = Inf; return true; }
    if (est_equivalente_interne(lu, zero)) { out = NegInf; return true; }
    if (signe_constante(lu) > 0) { out = simplifier_interne(log(lu)); return true; }
    erreur = "le logarithme n'est pas defini en cette limite.";
    return false;
  }

  if (is_a<ATan>(*f_red)) {
    RCP<const Basic> lu;
    if (!limite_plus_infini(down_cast<const ATan &>(*f_red).get_arg(), t, lu, erreur, prof + 1)) return false;
    if (est_plus_infini(lu)) { out = div(pi, integer(2)); return true; }
    if (est_moins_infini(lu)) { out = neg(div(pi, integer(2))); return true; }
    out = simplifier_interne(atan(lu));
    return true;
  }

  if (is_a<Sin>(*f_red) || is_a<Cos>(*f_red) || is_a<Tan>(*f_red)) {
    RCP<const Basic> lu;
    if (limite_plus_infini(f_red->get_args()[0], t, lu, erreur, prof + 1)) {
      if (est_infini_reel(lu)) {
        erreur = "la limite a l'infini n'existe pas (oscillation de la fonction trigonometrique).";
        return false;
      }
      if (is_a<Sin>(*f_red)) { out = simplifier_interne(sin(lu)); return true; }
      if (is_a<Cos>(*f_red)) { out = simplifier_interne(cos(lu)); return true; }
      if (is_a<Tan>(*f_red)) { out = simplifier_interne(tan(lu)); return true; }
    }
  }

  /* 4. Difference de radicaux : sqrt(A) - B = (A - B^2) / (sqrt(A) + B) */
  if (is_a<Add>(*f_red) && f_red->get_args().size() == 2) {
    auto a = f_red->get_args()[0];
    auto b = f_red->get_args()[1];
    bool a_sq = is_a<Pow>(*a) && eq(*down_cast<const Pow &>(*a).get_exp(), *rational(1, 2));
    bool b_sq = is_a<Pow>(*b) && eq(*down_cast<const Pow &>(*b).get_exp(), *rational(1, 2));
    if (a_sq || b_sq) {
      auto conj = sub(a, b);
      auto num_c = expand(sub(pow(a, integer(2)), pow(b, integer(2))));
      auto ratio = div(num_c, conj);
      /* S'assurer que a et b ont des limites de signes opposes (forme inf - inf) */
      RCP<const Basic> la, lb;
      std::string ea, eb;
      if (limite_plus_infini(a, t, la, ea, prof + 1) && limite_plus_infini(b, t, lb, eb, prof + 1)) {
        if ((est_plus_infini(la) && est_moins_infini(lb)) || (est_moins_infini(la) && est_plus_infini(lb))) {
          NormaliseurRacineInfini nri(t);
          auto conj_norm = nri.appliquer(conj);
          /* Diviser numerateur et denominateur par t si conj_norm est d'ordre t (ex. x / (x*sqrt(1+1/x) + x)) */
          auto ratio_norm = div(expand(div(num_c, t)), expand(div(conj_norm, t)));
          if (limite_plus_infini(ratio_norm, t, out, erreur, prof + 1)) return true;
        }
      }
    }
  }

  /* 5. Somme non indeterminee */
  if (is_a<Add>(*f_red)) {
    vec_basic finies;
    int nb_pinf = 0, nb_minf = 0;
    bool tous_ok = true;
    for (const auto &a : f_red->get_args()) {
      RCP<const Basic> la;
      std::string ea;
      if (!limite_plus_infini(a, t, la, ea, prof + 1)) { tous_ok = false; break; }
      if (est_plus_infini(la)) nb_pinf++;
      else if (est_moins_infini(la)) nb_minf++;
      else finies.push_back(la);
    }
    if (tous_ok) {
      if (nb_pinf > 0 && nb_minf == 0) { out = Inf; return true; }
      if (nb_minf > 0 && nb_pinf == 0) { out = NegInf; return true; }
      if (nb_pinf == 0 && nb_minf == 0) {
        out = finies.empty() ? RCP<const Basic>(zero) : simplifier_interne(add(finies));
        return true;
      }
    }
  }

  /* 5.5 Normalisation sqrt(t^(2k) + ...) -> t^k * sqrt(1 + ...) avant quotient */
  {
    NormaliseurRacineInfini nri(t);
    auto fn = nri.appliquer(f_red);
    if (nri.modifie) {
      auto fn_red = annuler_fraction(fn);
      if (!eq(*fn_red, *f_red) && limite_plus_infini(fn_red, t, out, erreur, prof + 1)) return true;
    }
  }

  /* 6. Quotient / Croissances comparees / L'Hopital en +infini */
  if (!eq(*den, *one) && has_symbol(*den, *t)) {
    /* Cas sin(t)/t ou cos(t)/t : numerateur borne, denominateur -> +/- inf => 0 */
    if (is_a<Sin>(*num) || is_a<Cos>(*num)) {
      RCP<const Basic> ld;
      std::string ed;
      if (limite_plus_infini(den, t, ld, ed, prof + 1) && est_infini_reel(ld)) {
        out = zero;
        return true;
      }
    }
    RCP<const Basic> ln_v, ld_v;
    std::string e1, e2;
    bool ok_n = limite_plus_infini(num, t, ln_v, e1, prof + 1);
    bool ok_d = limite_plus_infini(den, t, ld_v, e2, prof + 1);
    if (ok_n && ok_d) {
      bool n_zero = est_equivalente_interne(ln_v, zero);
      bool d_zero = est_equivalente_interne(ld_v, zero);
      bool n_inf = est_infini_reel(ln_v);
      bool d_inf = est_infini_reel(ld_v);
      if (!n_inf && !d_inf && !d_zero) { out = simplifier_interne(div(ln_v, ld_v)); return true; }
      if (!n_inf && d_inf) { out = zero; return true; }
      if (n_inf && !d_inf && !d_zero) {
        int sn = signe_constante(ln_v), sd = signe_constante(ld_v);
        if (sn != 0 && sd != 0) { out = (sn * sd > 0) ? RCP<const Basic>(Inf) : RCP<const Basic>(NegInf); return true; }
      }
      /* Forme indeterminee inf/inf ou 0/0 : L'Hopital (couvre exp(t)/t^k, ln(t)/t^p, t^k/exp(t), ...) */
      if (((n_inf && d_inf) || (n_zero && d_zero)) && prof < 4 && compter_noeuds(f_red, 2000) <= 2000) {
        auto dn = num->diff(t);
        auto dd = den->diff(t);
        if (!est_equivalente_interne(dd, zero) && !contient_derivee_ou_subs(dn) && !contient_derivee_ou_subs(dd)) {
          auto q = simplifier_interne(div(dn, dd));
          if (compter_noeuds(q, 2000) <= 2000) {
            if (limite_plus_infini(q, t, out, erreur, prof + 1)) return true;
          }
        }
      }
    }
  }

  /* 7. Produit en +infini (ex. t^k * exp(-t) -> reecrit en t^k / exp(t) via L'Hopital) */
  if (is_a<Mul>(*f_red)) {
    /* Si le produit contient des puissances a exposant dependant de t (ex. (t+1)^t * t^(-t)), passer par exp(sum e_i*ln(b_i)) */
    bool a_puiss_var = false;
    for (const auto &a : f_red->get_args()) {
      if (is_a<Pow>(*a) && !eq(*down_cast<const Pow &>(*a).get_base(), *E) && has_symbol(*down_cast<const Pow &>(*a).get_exp(), *t)) {
        a_puiss_var = true;
        break;
      }
    }
    if (a_puiss_var && prof < 4) {
      vec_basic log_termes;
      bool tous_pos = true;
      for (const auto &a : f_red->get_args()) {
        if (is_a<Pow>(*a)) {
          const auto &pw = down_cast<const Pow &>(*a);
          log_termes.push_back(mul(pw.get_exp(), log(pw.get_base())));
        } else {
          log_termes.push_back(log(a));
        }
      }
      if (tous_pos && !log_termes.empty()) {
        auto u = symbol("__hs_u0");
        map_basic_basic m;
        m[t] = div(one, u);
        RCP<const Basic> le;
        if (limite_zero_plus(add(log_termes)->subs(m), u, le, erreur, prof + 1)) {
          if (est_plus_infini(le)) { out = Inf; return true; }
          if (est_moins_infini(le)) { out = zero; return true; }
          out = simplifier_interne(exp(le));
          return true;
        }
      }
    }
    vec_basic finies, facs_zero, facs_inf;
    int signe_inf = 1;
    bool tous_ok = true;
    for (const auto &a : f_red->get_args()) {
      RCP<const Basic> la;
      std::string ea;
      if (!limite_plus_infini(a, t, la, ea, prof + 1)) { tous_ok = false; break; }
      if (est_equivalente_interne(la, zero)) facs_zero.push_back(a);
      else if (est_infini_reel(la)) {
        facs_inf.push_back(a);
        signe_inf *= est_plus_infini(la) ? 1 : -1;
      } else {
        finies.push_back(la);
      }
    }
    if (tous_ok) {
      if (!facs_zero.empty() && facs_inf.empty()) { out = zero; return true; }
      if (!facs_inf.empty() && facs_zero.empty()) {
        auto pf = finies.empty() ? RCP<const Basic>(one) : simplifier_interne(mul(finies));
        int sf = signe_constante(pf);
        if (sf != 0) { out = (sf * signe_inf > 0) ? RCP<const Basic>(Inf) : RCP<const Basic>(NegInf); return true; }
      }
      if (facs_zero.empty() && facs_inf.empty()) {
        out = simplifier_interne(mul(finies));
        return true;
      }
      if (!facs_zero.empty() && !facs_inf.empty() && prof < 5) {
        /* Met le facteur exp(-...) au denominateur en priorite */
        auto num_h = mul(facs_inf);
        auto den_h = simplifier_interne(div(one, mul(facs_zero)));
        auto c_f = finies.empty() ? RCP<const Basic>(one) : mul(finies);
        auto dn = num_h->diff(t);
        auto dd = den_h->diff(t);
        if (!est_equivalente_interne(dd, zero)) {
          auto q = simplifier_interne(mul(c_f, div(dn, dd)));
          if (limite_plus_infini(q, t, out, erreur, prof + 1)) return true;
        }
      }
    }
  }

  /* 8. Secours u = 1/t -> 0+ complet (si pas deja tente) */
  if (prof < 2) {
    auto u = symbol("__hs_u0");
    map_basic_basic m;
    m[t] = div(one, u);
    /* Remplacer sqrt(c / u^2 + ...) -> sqrt(c + ...) / u pour u > 0 */
    auto g0 = f_red->subs(m);
    if (limite_zero_plus(g0, u, out, erreur, prof + 3)) return true;
  }

  if (erreur.empty()) {
    erreur = "impossible de determiner cette limite a l'infini de facon certaine.";
  }
  return false;
}

/* Point d'entree interne pour les limites : cote = 0 (bilaterale), +1 (droite), -1 (gauche). */
bool calculer_limite_interne(const RCP<const Basic> &f, const RCP<const Symbol> &var,
                             const RCP<const Basic> &cible, int cote,
                             RCP<const Basic> &out, std::string &erreur) {
  if (est_plus_infini(cible)) {
    return limite_plus_infini(f, var, out, erreur, 0);
  }
  if (est_moins_infini(cible)) {
    auto t = symbol("__hs_t_minf");
    map_basic_basic m;
    m[var] = neg(t);
    return limite_plus_infini(f->subs(m), t, out, erreur, 0);
  }
  if (contient_non_fini(cible)) {
    erreur = "la cible de la limite n'est pas valide.";
    return false;
  }
  auto s = symbol("__hs_s0");
  auto droite = [&]() -> std::pair<bool, RCP<const Basic>> {
    map_basic_basic m;
    m[var] = add(cible, s);
    RCP<const Basic> r;
    std::string e;
    bool ok = limite_zero_plus(f->subs(m), s, r, e, 0);
    if (!ok && erreur.empty()) erreur = e;
    return {ok, r};
  };
  auto gauche = [&]() -> std::pair<bool, RCP<const Basic>> {
    map_basic_basic m;
    m[var] = sub(cible, s);
    RCP<const Basic> r;
    std::string e;
    bool ok = limite_zero_plus(f->subs(m), s, r, e, 0);
    if (!ok && erreur.empty()) erreur = e;
    return {ok, r};
  };

  if (cote > 0) {
    auto [ok, r] = droite();
    if (ok) out = r;
    return ok;
  }
  if (cote < 0) {
    auto [ok, r] = gauche();
    if (ok) out = r;
    return ok;
  }
  /* Bilaterale : verifier les deux cotes */
  auto [ok_d, rd] = droite();
  auto [ok_g, rg] = gauche();
  if (ok_d && ok_g) {
    if (limites_egales(rd, rg)) {
      out = rd;
      return true;
    }
    erreur = "la limite bilaterale n'existe pas : les limites a gauche (" + imprimer_texte_humalis(*rg)
             + ") et a droite (" + imprimer_texte_humalis(*rd) + ") sont differentes.";
    return false;
  }
  if (erreur.empty()) {
    erreur = "la limite bilaterale n'existe pas ou la formule n'est definie que d'un seul cote (precisez « par la droite » ou « par la gauche »).";
  }
  return false;
}

/* ─── Primitives exactes (couche C++ MIT + vérification systématique diff(F) == f) ── */

bool integrer_interne(const RCP<const Basic> &f, const RCP<const Symbol> &var,
                      RCP<const Basic> &F_out, int prof);

/* Division euclidienne de polynomes a coefficients symboliques P = Q*D + R (deg R < deg D). */
void poly_div_euclidienne_sym(std::vector<RCP<const Basic>> P,
                              const std::vector<RCP<const Basic>> &D,
                              std::vector<RCP<const Basic>> &Q,
                              std::vector<RCP<const Basic>> &R) {
  Q.clear();
  R = std::move(P);
  while (!R.empty() && est_equivalente_interne(R.back(), zero)) R.pop_back();
  int dD = static_cast<int>(D.size()) - 1;
  if (dD < 0) return;
  int dR = static_cast<int>(R.size()) - 1;
  if (dR < dD) return;
  Q.assign(static_cast<size_t>(dR - dD + 1), zero);
  const auto &lcD = D.back();
  for (int i = dR - dD; i >= 0; i--) {
    if (static_cast<int>(R.size()) - 1 < i + dD) continue;
    auto c = simplifier_interne(div(R[static_cast<size_t>(i + dD)], lcD));
    Q[static_cast<size_t>(i)] = c;
    for (int j = 0; j <= dD; j++) {
      R[static_cast<size_t>(i + j)] = simplifier_interne(sub(R[static_cast<size_t>(i + j)], mul(c, D[static_cast<size_t>(j)])));
    }
    while (!R.empty() && est_equivalente_interne(R.back(), zero)) R.pop_back();
  }
  while (!Q.empty() && est_equivalente_interne(Q.back(), zero)) Q.pop_back();
}

RCP<const Basic> integrer_poly_coeffs(const std::vector<RCP<const Basic>> &c, const RCP<const Symbol> &var) {
  vec_basic termes;
  for (size_t k = 0; k < c.size(); k++) {
    if (est_equivalente_interne(c[k], zero)) continue;
    auto coef = simplifier_interne(div(c[k], integer(static_cast<long long>(k + 1))));
    if (k == 0) termes.push_back(mul(coef, var));
    else termes.push_back(mul(coef, pow(var, integer(static_cast<long long>(k + 1)))));
  }
  return termes.empty() ? RCP<const Basic>(zero) : add(termes);
}

/* Integre (p*x + q) / (a*x^2 + b*x + c) avec a != 0. */
bool integrer_fraction_deg2(const RCP<const Basic> &p, const RCP<const Basic> &q,
                            const RCP<const Basic> &a, const RCP<const Basic> &b, const RCP<const Basic> &c,
                            const RCP<const Symbol> &var, RCP<const Basic> &F_out) {
  auto Q_expr = add(add(mul(a, pow(var, integer(2))), mul(b, var)), c);
  /* p*x + q = (p / (2*a)) * (2*a*x + b) + (q - p*b/(2*a)) */
  auto alpha = simplifier_interne(div(p, mul(integer(2), a)));
  auto beta = simplifier_interne(sub(q, mul(alpha, b)));

  vec_basic somme;
  if (!est_equivalente_interne(alpha, zero)) {
    somme.push_back(mul(alpha, log(Q_expr)));
  }
  if (!est_equivalente_interne(beta, zero)) {
    auto disc = simplifier_interne(expand(sub(pow(b, integer(2)), mul(integer(4), mul(a, c)))));
    if (est_equivalente_interne(disc, zero)) {
      /* a*(x + b/(2*a))^2 -> integral of beta / (a*(x + b/(2a))^2) = -beta / (a*(x + b/(2a))) */
      auto lin = add(mul(integer(2), mul(a, var)), b);
      somme.push_back(neg(div(mul(integer(2), beta), lin)));
    } else {
      double dre = 0, dim = 0;
      if (evaluer_complexe_double(disc, dre, dim) && std::fabs(dim) < 1e-11 * std::max(1.0, std::fabs(dre))) {
        if (dre < 0.0) {
          /* Discriminant negatif : 2*beta / sqrt(-disc) * atan((2*a*x + b) / sqrt(-disc)) */
          auto sq = simplifier_interne(sqrt(neg(disc)));
          auto arg = simplifier_interne(div(add(mul(integer(2), mul(a, var)), b), sq));
          somme.push_back(mul(div(mul(integer(2), beta), sq), atan(arg)));
        } else {
          /* Discriminant positif : beta / sqrt(disc) * (ln(2*a*x + b - sqrt(disc)) - ln(2*a*x + b + sqrt(disc))) */
          auto sq = simplifier_interne(sqrt(disc));
          auto lin = add(mul(integer(2), mul(a, var)), b);
          auto r1 = simplifier_interne(sub(lin, sq));
          auto r2 = simplifier_interne(add(lin, sq));
          somme.push_back(mul(div(beta, sq), sub(log(r1), log(r2))));
        }
      } else {
        /* Parametre symbolique : cas special a*x^2 + c (b == 0) avec c positif symbolique non tranche -> refus propre */
        return false;
      }
    }
  }
  F_out = somme.empty() ? RCP<const Basic>(zero) : add(somme);
  return true;
}

/* Integre une fraction rationnelle P(x) / Q(x) par division euclidienne + elements simples. */
bool integrer_fraction_rationnelle(const RCP<const Basic> &num, const RCP<const Basic> &den,
                                   const RCP<const Symbol> &var, RCP<const Basic> &F_out) {
  std::string raison;
  if (!verifier_developpement_sur(num, raison) || !verifier_developpement_sur(den, raison)) return false;
  std::vector<RCP<const Basic>> cp, cq;
  if (!extraire_poly_symbolique(expand(num), var, cp) || !extraire_poly_symbolique(expand(den), var, cq)) {
    return false;
  }
  if (cq.empty()) return false;
  if (cp.empty()) { F_out = zero; return true; }

  std::vector<RCP<const Basic>> Q, R;
  poly_div_euclidienne_sym(cp, cq, Q, R);
  vec_basic somme;
  if (!Q.empty()) somme.push_back(integrer_poly_coeffs(Q, var));
  if (R.empty()) {
    F_out = somme.empty() ? RCP<const Basic>(zero) : add(somme);
    return true;
  }

  int dQ = static_cast<int>(cq.size()) - 1;
  if (dQ == 0) {
    somme.push_back(mul(div(R[0], cq[0]), var));
    F_out = add(somme);
    return true;
  }
  if (dQ == 1) {
    /* R[0] / (a*x + b) -> (R[0]/a) * ln(a*x + b) */
    auto lin = add(mul(cq[1], var), cq[0]);
    somme.push_back(mul(div(R[0], cq[1]), log(lin)));
    F_out = add(somme);
    return true;
  }
  if (dQ == 2) {
    auto p = R.size() >= 2 ? R[1] : RCP<const Basic>(zero);
    auto q = R.size() >= 1 ? R[0] : RCP<const Basic>(zero);
    RCP<const Basic> f2;
    if (!integrer_fraction_deg2(p, q, cq[2], cq[1], cq[0], var, f2)) return false;
    somme.push_back(f2);
    F_out = add(somme);
    return true;
  }

  /* dQ >= 3 : factorisation exacte sur Q[x] + decomposition en elements simples par Gauss-Jordan */
  PolyQExtrait pq_den;
  if (!extraire_poly_univarie(expand(den), var, pq_den) || pq_den.poly.degre() != dQ) return false;
  auto fac = factoriser_poly_Z(pq_den.poly);
  /* Verifier que tous les facteurs irreductibles sont de degre <= 2 (et quadratiques de mult 1) */
  for (const auto &fm : fac.facteurs) {
    if (fm.poly.degre() > 2) return false;
    if (fm.poly.degre() == 2 && fm.mult > 1) return false;
    if (fm.mult > 3) return false;
  }

  /* Construire le systeme lineaire A * c_inconnus = R pour la decomposition en elements simples :
   * R(x) / ((contenu / den_q) * prod F_i^{m_i}) -> ajuster R par (den_q / contenu) */
  auto echelle = simplifier_interne(div(integer(pq_den.den), integer(fac.contenu)));
  auto polyZ_en_basic = [&](const PolyZ &pz) -> RCP<const Basic> {
    vec_basic ts;
    for (size_t k = 0; k < pz.c.size(); k++) {
      if (pz.c[k] == 0) continue;
      if (k == 0) ts.push_back(integer(pz.c[k]));
      else if (k == 1) ts.push_back(mul(integer(pz.c[k]), var));
      else ts.push_back(mul(integer(pz.c[k]), pow(var, integer(static_cast<long long>(k)))));
    }
    return ts.empty() ? RCP<const Basic>(zero) : add(ts);
  };
  RCP<const Basic> prod_total = one;
  std::vector<RCP<const Basic>> base_polys;
  for (const auto &fm : fac.facteurs) {
    auto bp = polyZ_en_basic(fm.poly);
    base_polys.push_back(bp);
    prod_total = mul(prod_total, pow(bp, integer(fm.mult)));
  }

  /* Chaque terme de la decomposition apporte une base de polynome (degre < dQ) */
  struct TermeES {
    size_t idx_fac;
    int puis; /* 1..mult */
    int deg_num; /* 0 pour constante, 1 pour x */
  };
  std::vector<TermeES> inconnus;
  std::vector<std::vector<RCP<const Basic>>> cols;

  for (size_t i = 0; i < fac.facteurs.size(); i++) {
    const auto &fm = fac.facteurs[i];
    for (int k = 1; k <= fm.mult; k++) {
      /* Produit de tous les autres facteurs + bp^(mult - k) */
      RCP<const Basic> cofact = one;
      for (size_t j = 0; j < fac.facteurs.size(); j++) {
        int e = (j == i) ? (fac.facteurs[j].mult - k) : fac.facteurs[j].mult;
        if (e > 0) cofact = mul(cofact, pow(base_polys[j], integer(e)));
      }
      int max_dn = (fm.poly.degre() == 2) ? 1 : 0;
      for (int dn = 0; dn <= max_dn; dn++) {
        auto poly_col = expand(dn == 0 ? cofact : mul(var, cofact));
        std::vector<RCP<const Basic>> cc;
        if (!extraire_poly_symbolique(poly_col, var, cc)) return false;
        cc.resize(static_cast<size_t>(dQ), zero);
        cols.push_back(std::move(cc));
        inconnus.push_back({i, k, dn});
      }
    }
  }

  if (static_cast<int>(inconnus.size()) != dQ) return false;
  std::vector<std::vector<RCP<const Basic>>> A(static_cast<size_t>(dQ), std::vector<RCP<const Basic>>(static_cast<size_t>(dQ), zero));
  std::vector<RCP<const Basic>> b_vec(static_cast<size_t>(dQ), zero);
  for (int r = 0; r < dQ; r++) {
    for (int col = 0; col < dQ; col++) A[static_cast<size_t>(r)][static_cast<size_t>(col)] = cols[static_cast<size_t>(col)][static_cast<size_t>(r)];
    if (r < static_cast<int>(R.size())) b_vec[static_cast<size_t>(r)] = simplifier_interne(mul(R[static_cast<size_t>(r)], echelle));
  }
  std::vector<RCP<const Basic>> sol;
  if (resoudre_gauss_jordan(std::move(A), std::move(b_vec), sol) != 1) return false;

  /* Integrer chaque element simple */
  for (size_t idx = 0; idx < inconnus.size(); ) {
    const auto &it = inconnus[idx];
    const auto &fm = fac.facteurs[it.idx_fac];
    if (fm.poly.degre() == 1) {
      auto coef = sol[idx++];
      if (!est_equivalente_interne(coef, zero)) {
        auto a1 = integer(fm.poly.c[1]);
        auto lin = base_polys[it.idx_fac];
        if (it.puis == 1) {
          somme.push_back(mul(div(coef, a1), log(lin)));
        } else {
          int nm = 1 - it.puis;
          somme.push_back(mul(div(coef, mul(a1, integer(nm))), pow(lin, integer(nm))));
        }
      }
    } else {
      /* Degre 2, mult == 1 : inconnus[idx] (deg 0 = q) et inconnus[idx+1] (deg 1 = p) */
      auto q2 = sol[idx];
      auto p2 = sol[idx + 1];
      idx += 2;
      if (!est_equivalente_interne(p2, zero) || !est_equivalente_interne(q2, zero)) {
        RCP<const Basic> f2;
        if (!integrer_fraction_deg2(p2, q2, integer(fm.poly.c[2]), integer(fm.poly.c[1]), integer(fm.poly.c[0]), var, f2)) {
          return false;
        }
        somme.push_back(f2);
      }
    }
  }

  F_out = somme.empty() ? RCP<const Basic>(zero) : add(somme);
  return true;
}

/* Linearise les puissances/produits simples de sin et cos (sin^2, cos^2, sin*cos, sin^3, cos^3, sin^4, cos^4). */
RCP<const Basic> lineariser_trigo_pour_integration(const RCP<const Basic> &f, const RCP<const Symbol> &var) {
  if (is_a<Pow>(*f)) {
    const auto &pw = down_cast<const Pow &>(*f);
    if (is_a<Integer>(*pw.get_exp())) {
      long long n = 0;
      if (hs_en_int64(down_cast<const Integer &>(*pw.get_exp()).as_integer_class(), n) && n >= 2 && n <= 6) {
        if (is_a<Sin>(*pw.get_base())) {
          auto u = down_cast<const Sin &>(*pw.get_base()).get_arg();
          if (n == 2) return div(sub(one, cos(mul(integer(2), u))), integer(2));
          if (n == 4) return expand(pow(div(sub(one, cos(mul(integer(2), u))), integer(2)), integer(2)));
          if (n % 2 == 1) {
            /* sin^(2k+1)(u) = sin(u) * (1 - cos^2(u))^k */
            return mul(sin(u), expand(pow(sub(one, pow(cos(u), integer(2))), integer((n - 1) / 2))));
          }
        }
        if (is_a<Cos>(*pw.get_base())) {
          auto u = down_cast<const Cos &>(*pw.get_base()).get_arg();
          if (n == 2) return div(add(one, cos(mul(integer(2), u))), integer(2));
          if (n == 4) return expand(pow(div(add(one, cos(mul(integer(2), u))), integer(2)), integer(2)));
          if (n % 2 == 1) {
            return mul(cos(u), expand(pow(sub(one, pow(sin(u), integer(2))), integer((n - 1) / 2))));
          }
        }
      }
    }
  }
  if (is_a<Mul>(*f)) {
    /* Produit de deux sin/cos : sin(u)*cos(v), sin(u)*sin(v), cos(u)*cos(v) */
    vec_basic args = f->get_args();
    if (args.size() == 2) {
      auto a = args[0], b = args[1];
      if (is_a<Sin>(*a) && is_a<Cos>(*b)) {
        auto u = down_cast<const Sin &>(*a).get_arg(), v = down_cast<const Cos &>(*b).get_arg();
        return div(add(sin(add(u, v)), sin(sub(u, v))), integer(2));
      }
      if (is_a<Cos>(*a) && is_a<Sin>(*b)) {
        auto u = down_cast<const Sin &>(*b).get_arg(), v = down_cast<const Cos &>(*a).get_arg();
        return div(add(sin(add(u, v)), sin(sub(u, v))), integer(2));
      }
      if (is_a<Sin>(*a) && is_a<Sin>(*b)) {
        auto u = down_cast<const Sin &>(*a).get_arg(), v = down_cast<const Sin &>(*b).get_arg();
        return div(sub(cos(sub(u, v)), cos(add(u, v))), integer(2));
      }
      if (is_a<Cos>(*a) && is_a<Cos>(*b)) {
        auto u = down_cast<const Cos &>(*a).get_arg(), v = down_cast<const Cos &>(*b).get_arg();
        return div(add(cos(sub(u, v)), cos(add(u, v))), integer(2));
      }
    }
  }
  return {};
}

/* Collecte les sous-expressions u(x) candidates pour la substitution u' * g(u). */
void collecter_candidats_u(const RCP<const Basic> &e, const RCP<const Symbol> &var,
                           std::vector<RCP<const Basic>> &cands) {
  auto ajouter = [&](const RCP<const Basic> &u) {
    if (u.is_null() || eq(*u, *var) || !has_symbol(*u, *var)) return;
    for (const auto &ex : cands) if (eq(*ex, *u)) return;
    cands.push_back(u);
  };
  std::vector<RCP<const Basic>> pile = {e};
  while (!pile.empty()) {
    auto cur = pile.back();
    pile.pop_back();
    if (!has_symbol(*cur, *var)) continue;
    if (is_a<Sin>(*cur) || is_a<Cos>(*cur) || is_a<Tan>(*cur) || is_a<Log>(*cur)) {
      ajouter(cur);
      ajouter(cur->get_args()[0]);
    } else if (is_a<Pow>(*cur)) {
      const auto &pw = down_cast<const Pow &>(*cur);
      if (eq(*pw.get_base(), *E)) {
        ajouter(cur);
        ajouter(pw.get_exp());
      } else {
        ajouter(pw.get_base());
      }
    }
    for (const auto &a : cur->get_args()) pile.push_back(a);
  }
  /* Ajouter aussi le denominateur s'il depend de var */
  RCP<const Basic> num, den;
  as_numer_denom(e, outArg(num), outArg(den));
  if (!eq(*den, *one) && has_symbol(*den, *var)) ajouter(den);
}

/* Integration elementaire d'une forme atomique ou affine f(a*x + b). */
bool integrer_table_affine(const RCP<const Basic> &f, const RCP<const Symbol> &var,
                           RCP<const Basic> &F_out) {
  RCP<const Basic> a, b;

  /* x */
  if (eq(*f, *var)) {
    F_out = div(pow(var, integer(2)), integer(2));
    return true;
  }

  /* (a*x + b)^p ou exp(a*x + b) ou c^(a*x + b) */
  if (is_a<Pow>(*f)) {
    const auto &pw = down_cast<const Pow &>(*f);
    auto base = pw.get_base();
    auto expo = pw.get_exp();
    /* exp(a*x + b) */
    if (eq(*base, *E) && extraire_affine(expo, var, a, b)) {
      F_out = div(f, a);
      return true;
    }
    /* c^(a*x + b) avec c constant > 0 */
    if (!has_symbol(*base, *var) && extraire_affine(expo, var, a, b)) {
      if (signe_constante(base) > 0 && !est_equivalente_interne(base, one)) {
        F_out = div(f, mul(a, log(base)));
        return true;
      }
    }
    /* (a*x + b)^p avec p constant numerique */
    if (!has_symbol(*expo, *var) && extraire_affine(base, var, a, b)) {
      if (est_equivalente_interne(expo, minus_one)) {
        F_out = div(log(base), a);
        return true;
      }
      if (free_symbols(*expo).empty()) {
        auto np1 = simplifier_interne(add(expo, one));
        if (!est_equivalente_interne(np1, zero)) {
          F_out = div(pow(base, np1), mul(a, np1));
          return true;
        }
      }
    }
    /* 1 / cos^2(a*x + b) -> tan(a*x + b) / a ; 1 / sin^2(a*x + b) -> -1 / (a * tan(a*x + b)) */
    if (eq(*expo, *integer(-2))) {
      if (is_a<Cos>(*base) && extraire_affine(down_cast<const Cos &>(*base).get_arg(), var, a, b)) {
        F_out = div(tan(down_cast<const Cos &>(*base).get_arg()), a);
        return true;
      }
      if (is_a<Sin>(*base) && extraire_affine(down_cast<const Sin &>(*base).get_arg(), var, a, b)) {
        F_out = neg(div(one, mul(a, tan(down_cast<const Sin &>(*base).get_arg()))));
        return true;
      }
    }
    /* 1 / sqrt(c - d*x^2) -> asin */
    if (eq(*expo, *rational(-1, 2))) {
      std::vector<RCP<const Basic>> cb;
      if (extraire_poly_symbolique(expand(base), var, cb) && cb.size() == 3
          && est_equivalente_interne(cb[1], zero)) {
        int s0 = signe_constante(cb[0]);
        int s2 = signe_constante(cb[2]);
        if (s0 > 0 && s2 < 0) {
          /* 1 / sqrt(c0 - k*x^2) = (1/sqrt(k)) * asin(x * sqrt(k/c0)) */
          auto k = neg(cb[2]);
          auto sk = simplifier_interne(sqrt(k));
          auto sc0 = simplifier_interne(sqrt(cb[0]));
          F_out = div(asin(div(mul(sk, var), sc0)), sk);
          return true;
        }
      }
    }
  }

  /* sin(a*x + b), cos(a*x + b), tan(a*x + b), ln(a*x + b) */
  if (is_a<Sin>(*f) && extraire_affine(down_cast<const Sin &>(*f).get_arg(), var, a, b)) {
    F_out = neg(div(cos(down_cast<const Sin &>(*f).get_arg()), a));
    return true;
  }
  if (is_a<Cos>(*f) && extraire_affine(down_cast<const Cos &>(*f).get_arg(), var, a, b)) {
    F_out = div(sin(down_cast<const Cos &>(*f).get_arg()), a);
    return true;
  }
  if (is_a<Tan>(*f) && extraire_affine(down_cast<const Tan &>(*f).get_arg(), var, a, b)) {
    F_out = neg(div(log(cos(down_cast<const Tan &>(*f).get_arg())), a));
    return true;
  }
  if (is_a<Log>(*f) && extraire_affine(down_cast<const Log &>(*f).get_arg(), var, a, b)) {
    auto u = down_cast<const Log &>(*f).get_arg();
    F_out = div(sub(mul(u, log(u)), u), a);
    return true;
  }
  if (is_a<ATan>(*f) && extraire_affine(down_cast<const ATan &>(*f).get_arg(), var, a, b)) {
    auto u = down_cast<const ATan &>(*f).get_arg();
    F_out = div(sub(mul(u, atan(u)), div(log(add(one, pow(u, integer(2)))), integer(2))), a);
    return true;
  }

  return false;
}

/* Integration par parties ciblee (P*exp, P*sin, P*cos, P*ln, exp*sin, exp*cos, ln^k). */
bool integrer_par_parties(const RCP<const Basic> &f, const RCP<const Symbol> &var,
                          RCP<const Basic> &F_out, int prof) {
  if (prof >= HS_MAX_PROF_INT) return false;

  /* Cas ln(x)^k (k entier 2..3) : u = ln(x)^k, dv = 1 */
  if (is_a<Pow>(*f) && is_a<Log>(*down_cast<const Pow &>(*f).get_base()) && is_a<Integer>(*down_cast<const Pow &>(*f).get_exp())) {
    const auto &pw = down_cast<const Pow &>(*f);
    long long k = 0;
    RCP<const Basic> a, b;
    if (hs_en_int64(down_cast<const Integer &>(*pw.get_exp()).as_integer_class(), k) && k >= 2 && k <= 3
        && extraire_affine(down_cast<const Log &>(*pw.get_base()).get_arg(), var, a, b)) {
      auto u_arg = down_cast<const Log &>(*pw.get_base()).get_arg();
      auto reste = mul(integer(k), pow(log(u_arg), integer(k - 1)));
      RCP<const Basic> F_reste;
      if (integrer_interne(reste, var, F_reste, prof + 1)) {
        F_out = div(sub(mul(u_arg, f), F_reste), a);
        return true;
      }
    }
  }

  if (!is_a<Mul>(*f)) return false;

  /* Separer en deux facteurs u (a deriver) et dv (a integrer) */
  vec_basic args = f->get_args();
  RCP<const Basic> fac_exp, fac_trig, fac_log;
  vec_basic autres;
  for (const auto &t : args) {
    if (is_a<Pow>(*t) && eq(*down_cast<const Pow &>(*t).get_base(), *E) && fac_exp.is_null()) {
      fac_exp = t;
    } else if ((is_a<Sin>(*t) || is_a<Cos>(*t)) && fac_trig.is_null()) {
      fac_trig = t;
    } else if (is_a<Log>(*t) && fac_log.is_null()) {
      fac_log = t;
    } else {
      autres.push_back(t);
    }
  }

  /* 1. exp(a*x + b) * sin(c*x + d) ou exp(a*x + b) * cos(c*x + d) */
  if (!fac_exp.is_null() && !fac_trig.is_null() && autres.empty()) {
    RCP<const Basic> a1, b1, a2, b2;
    auto exp_arg = down_cast<const Pow &>(*fac_exp).get_exp();
    auto trig_arg = fac_trig->get_args()[0];
    if (extraire_affine(exp_arg, var, a1, b1) && extraire_affine(trig_arg, var, a2, b2)) {
      auto denom = add(pow(a1, integer(2)), pow(a2, integer(2)));
      if (!est_equivalente_interne(denom, zero)) {
        if (is_a<Sin>(*fac_trig)) {
          F_out = div(mul(fac_exp, sub(mul(a1, sin(trig_arg)), mul(a2, cos(trig_arg)))), denom);
          return true;
        }
        if (is_a<Cos>(*fac_trig)) {
          F_out = div(mul(fac_exp, add(mul(a1, cos(trig_arg)), mul(a2, sin(trig_arg)))), denom);
          return true;
        }
      }
    }
  }

  /* 2. P(x) * ln(a*x + b) : u = ln(a*x + b), dv = P(x) */
  if (!fac_log.is_null() && !autres.empty() && fac_exp.is_null() && fac_trig.is_null()) {
    auto dv = mul(autres);
    RCP<const Basic> v;
    if (integrer_interne(dv, var, v, prof + 1)) {
      auto du = fac_log->diff(var);
      auto reste = simplifier_interne(mul(v, du));
      RCP<const Basic> F_reste;
      if (integrer_interne(reste, var, F_reste, prof + 1)) {
        F_out = sub(mul(fac_log, v), F_reste);
        return true;
      }
    }
  }

  /* 3. P(x) * exp(a*x+b) ou P(x) * sin(a*x+b) ou P(x) * cos(a*x+b) avec P polynome de degre <= 5 */
  RCP<const Basic> dv_cible = (!fac_exp.is_null() && fac_trig.is_null() && fac_log.is_null()) ? fac_exp
                            : (!fac_trig.is_null() && fac_exp.is_null() && fac_log.is_null()) ? fac_trig
                            : RCP<const Basic>();
  if (!dv_cible.is_null() && !autres.empty()) {
    auto poly_u = mul(autres);
    std::vector<RCP<const Basic>> cp;
    if (extraire_poly_symbolique(expand(poly_u), var, cp) && cp.size() >= 2 && cp.size() <= 6) {
      RCP<const Basic> v;
      if (integrer_table_affine(dv_cible, var, v)) {
        auto du = poly_u->diff(var);
        auto reste = simplifier_interne(mul(v, du));
        RCP<const Basic> F_reste;
        if (integrer_interne(reste, var, F_reste, prof + 1)) {
          F_out = sub(mul(poly_u, v), F_reste);
          return true;
        }
      }
    }
  }

  return false;
}

/* Coeur recursif d'integration symbolique exacte. */
bool integrer_interne(const RCP<const Basic> &f_in, const RCP<const Symbol> &var,
                      RCP<const Basic> &F_out, int prof) {
  if (prof > HS_MAX_PROF_INT) return false;
  if (compter_noeuds(f_in, HS_MAX_NOEUDS) > HS_MAX_NOEUDS) return false;

  /* 1. Constante par rapport a var */
  if (!has_symbol(*f_in, *var)) {
    F_out = mul(f_in, var);
    return true;
  }

  /* 2. Somme : linearite */
  if (is_a<Add>(*f_in)) {
    vec_basic prims;
    bool tous_ok = true;
    for (const auto &t : f_in->get_args()) {
      RCP<const Basic> pt;
      if (!integrer_interne(t, var, pt, prof + 1)) { tous_ok = false; break; }
      prims.push_back(pt);
    }
    if (tous_ok) {
      F_out = add(prims);
      return true;
    }
  }

  /* 3. Facteur constant multiplicatif : int c * g = c * int g */
  if (is_a<Mul>(*f_in)) {
    vec_basic consts, vars_facs;
    for (const auto &a : f_in->get_args()) {
      if (has_symbol(*a, *var)) vars_facs.push_back(a);
      else consts.push_back(a);
    }
    if (!consts.empty() && !vars_facs.empty()) {
      RCP<const Basic> pg;
      if (integrer_interne(mul(vars_facs), var, pg, prof)) {
        F_out = mul(mul(consts), pg);
        return true;
      }
    }
  }

  /* 4. Table elementaire et formes affines f(a*x + b) */
  if (integrer_table_affine(f_in, var, F_out)) return true;

  /* 5. Fraction rationnelle P(x) / Q(x) */
  auto f_red = annuler_fraction(f_in);
  RCP<const Basic> num, den;
  as_numer_denom(f_red, outArg(num), outArg(den));
  if (integrer_fraction_rationnelle(num, den, var, F_out)) return true;

  /* 6. Linearisation trigonometrique (sin^2, cos^2, sin*cos, sin^3, cos^3, sin^4, cos^4) */
  auto lin_trig = lineariser_trigo_pour_integration(f_red, var);
  if (!lin_trig.is_null() && !eq(*lin_trig, *f_red)) {
    if (integrer_interne(lin_trig, var, F_out, prof + 1)) return true;
  }

  /* 7. Reconnaissance u'(x) * g(u(x)) (substitution) */
  if (prof < HS_MAX_PROF_INT - 1) {
    std::vector<RCP<const Basic>> cands;
    collecter_candidats_u(f_red, var, cands);
    auto tmp_u = symbol("__hs_sub_u");
    for (const auto &u : cands) {
      auto du = u->diff(var);
      if (est_equivalente_interne(du, zero) || contient_derivee_ou_subs(du)) continue;
      auto q = simplifier_interne(div(f_red, du));
      map_basic_basic m;
      m[u] = tmp_u;
      auto q_sub = q->subs(m);
      if (!has_symbol(*q_sub, *var)) {
        RCP<const Basic> F_u;
        if (integrer_interne(q_sub, tmp_u, F_u, prof + 1)) {
          map_basic_basic m_ret;
          m_ret[tmp_u] = u;
          F_out = F_u->subs(m_ret);
          return true;
        }
      }
    }
  }

  /* 8. Integration par parties ciblee */
  if (integrer_par_parties(f_red, var, F_out, prof + 1)) return true;

  /* 9. Developpement sur puis integration terme a terme (ex. (x+1)^3, (exp(x)+1)^2) */
  std::string raison;
  if (prof < 2 && verifier_developpement_sur(f_in, raison)) {
    auto dev = expand(f_in);
    if (!eq(*dev, *f_in) && is_a<Add>(*dev)) {
      if (integrer_interne(dev, var, F_out, prof + 1)) return true;
    }
  }

  return false;
}

/* Reecrit ln(u) -> ln(abs(u)) pour evaluer une primitive sur un intervalle negatif sans i*pi. */
class ReecrivainLnAbs : public BaseVisitor<ReecrivainLnAbs> {
public:
  RCP<const Basic> res;
  RCP<const Basic> appliquer(const RCP<const Basic> &x) { x->accept(*this); return res; }
  void bvisit(const Log &x) { res = log(abs(appliquer(x.get_arg()))); }
  void bvisit(const Add &x) { vec_basic a; for (const auto &v : x.get_args()) a.push_back(appliquer(v)); res = add(a); }
  void bvisit(const Mul &x) { vec_basic a; for (const auto &v : x.get_args()) a.push_back(appliquer(v)); res = mul(a); }
  void bvisit(const Pow &x) { res = pow(appliquer(x.get_base()), appliquer(x.get_exp())); }
  void bvisit(const Sin &x) { res = sin(appliquer(x.get_arg())); }
  void bvisit(const Cos &x) { res = cos(appliquer(x.get_arg())); }
  void bvisit(const Tan &x) { res = tan(appliquer(x.get_arg())); }
  void bvisit(const ATan &x) { res = atan(appliquer(x.get_arg())); }
  void bvisit(const ASin &x) { res = asin(appliquer(x.get_arg())); }
  void bvisit(const ACos &x) { res = acos(appliquer(x.get_arg())); }
  void bvisit(const Abs &x) { res = abs(appliquer(x.get_arg())); }
  void bvisit(const Basic &x) { res = x.rcp_from_this(); }
};

/* Verifie si l'integrande a un pole ou une discontinuite strictement a l'interieur de (lo, hi). */
bool a_singularite_interieure(const RCP<const Basic> &f, const RCP<const Symbol> &var,
                              double lo, double hi) {
  /* 1. Denominateur de f */
  auto f_red = annuler_fraction(f);
  RCP<const Basic> num, den;
  as_numer_denom(f_red, outArg(num), outArg(den));
  if (!eq(*den, *one) && has_symbol(*den, *var)) {
    std::vector<RCP<const Basic>> poles;
    std::string err;
    if (resoudre_equation_interne(den, zero, var, false, poles, err, 0)) {
      for (const auto &p : poles) {
        double re = 0, im = 0;
        if (evaluer_complexe_double(p, re, im) && std::fabs(im) < 1e-10) {
          if (re > lo + 1e-11 && re < hi - 1e-11) return true;
        }
      }
    }
  }
  /* 2. Discontinuite de tan(u(x)) -> cos(u(x)) == 0 dans (lo, hi) */
  std::vector<RCP<const Basic>> pile = {f_red};
  while (!pile.empty()) {
    auto cur = pile.back();
    pile.pop_back();
    if (is_a<Tan>(*cur) && has_symbol(*cur, *var)) {
      RCP<const Basic> a, b;
      if (extraire_affine(down_cast<const Tan &>(*cur).get_arg(), var, a, b)) {
        double ar = 0, ai = 0, br = 0, bi = 0;
        if (evaluer_complexe_double(a, ar, ai) && evaluer_complexe_double(b, br, bi)
            && std::fabs(ai) < 1e-12 && std::fabs(bi) < 1e-12 && std::fabs(ar) > 1e-12) {
          double u1 = ar * lo + br;
          double u2 = ar * hi + br;
          if (u1 > u2) std::swap(u1, u2);
          /* Existe-t-il k entier tel que u1 < pi/2 + k*pi < u2 ? */
          double k_min = std::floor((u1 - HS_PI / 2.0) / HS_PI) + 1.0;
          double pole_u = HS_PI / 2.0 + k_min * HS_PI;
          if (pole_u > u1 + 1e-11 && pole_u < u2 - 1e-11) return true;
        }
      }
    }
    if (is_a<Log>(*cur) && has_symbol(*cur, *var)) {
      auto arg = down_cast<const Log &>(*cur).get_arg();
      std::vector<RCP<const Basic>> zeros;
      std::string err;
      if (resoudre_equation_interne(arg, zero, var, false, zeros, err, 0)) {
        for (const auto &z : zeros) {
          double re = 0, im = 0;
          if (evaluer_complexe_double(z, re, im) && std::fabs(im) < 1e-10) {
            if (re > lo + 1e-11 && re < hi - 1e-11) return true;
          }
        }
      }
      /* Verifier que l'argument de ln n'est pas strictement negatif au milieu de l'intervalle */
      double mid = 0.5 * (lo + hi);
      map_basic_basic mm;
      mm[var] = real_double(mid);
      double mr = 0, mi = 0;
      if (evaluer_complexe_double(arg->subs(mm), mr, mi) && std::fabs(mi) < 1e-10 && mr < -1e-12) {
        return true;
      }
    }
    for (const auto &ch : cur->get_args()) pile.push_back(ch);
  }
  return false;
}

} // namespace

extern "C" {

HSFormule *hs_primitive(const HSFormule *f, const HSFormule *var) {
  effacer_erreur();
  if (!f || !var) { fixer_erreur("formule ou symbole manquant pour « primitive de »."); return nullptr; }
  if (!is_a<Symbol>(*var->expr)) {
    fixer_erreur("« primitive de … par rapport a » attend un symbole (ex. x), pas une expression composee.");
    return nullptr;
  }
  try {
    hs_demarrer_chrono();
    auto sym = rcp_static_cast<const Symbol>(var->expr);
    RCP<const Basic> prim;
    if (!integrer_interne(f->expr, sym, prim, 0) || prim.is_null()) {
      fixer_erreur("aucune primitive en forme fermee n'a ete trouvee pour cette formule.");
      return nullptr;
    }
    if (compter_noeuds(prim, HS_MAX_NOEUDS) > HS_MAX_NOEUDS) {
      fixer_erreur("la primitive depasse la taille maximale autorisee.");
      return nullptr;
    }
    /* Verification obligatoire : derivee de (primitive de f) doit etre equivalente a f */
    auto verif_diff = prim->diff(sym);
    if (contient_derivee_ou_subs(verif_diff) || !est_equivalente_interne(verif_diff, f->expr)) {
      fixer_erreur("aucune primitive en forme fermee garantie pour cette formule (echec de verification par derivation).");
      return nullptr;
    }
    auto res = simplifier_interne(prim);
    if (!est_equivalente_interne(res->diff(sym), f->expr)) res = prim;
    return envelopper(res);
  } catch (const DivisionByZeroError &) {
    fixer_erreur("division par zero lors du calcul de la primitive.");
    return nullptr;
  } catch (const std::exception &ex) {
    fixer_erreur(std::string("impossible de calculer la primitive : ") + ex.what());
    return nullptr;
  }
}

HSFormule *hs_integrale(const HSFormule *f, const HSFormule *var, const HSFormule *debut, const HSFormule *fin) {
  effacer_erreur();
  if (!f || !var || !debut || !fin) {
    fixer_erreur("parametres manquants pour « integrale de ».");
    return nullptr;
  }
  if (!is_a<Symbol>(*var->expr)) {
    fixer_erreur("« integrale de … par rapport a » attend un symbole (ex. x).");
    return nullptr;
  }
  try {
    hs_demarrer_chrono();
    auto sym = rcp_static_cast<const Symbol>(var->expr);
    if (has_symbol(*debut->expr, *sym) || has_symbol(*fin->expr, *sym)) {
      fixer_erreur("les bornes d'une integrale ne doivent pas dependre de la variable d'integration.");
      return nullptr;
    }
    /* 1. Calculer la primitive exacte et la verifier par derivation */
    RCP<const Basic> prim;
    if (!integrer_interne(f->expr, sym, prim, 0) || prim.is_null()) {
      fixer_erreur("aucune forme fermee n'a ete trouvee pour cette integrale.");
      return nullptr;
    }
    if (!est_equivalente_interne(prim->diff(sym), f->expr)) {
      fixer_erreur("aucune forme fermee garantie pour cette integrale.");
      return nullptr;
    }

    /* 2. Bornes identiques -> 0 (si finies) */
    if (!est_infini_reel(debut->expr) && !est_infini_reel(fin->expr)
        && est_equivalente_interne(debut->expr, fin->expr)) {
      return envelopper(zero);
    }

    /* 3. Controle de singularite / pole a l'interieur de l'intervalle si bornes numeriques reelles */
    double a_re = 0, a_im = 0, b_re = 0, b_im = 0;
    bool a_num = !est_infini_reel(debut->expr) && evaluer_complexe_double(debut->expr, a_re, a_im) && std::fabs(a_im) < 1e-11;
    bool b_num = !est_infini_reel(fin->expr) && evaluer_complexe_double(fin->expr, b_re, b_im) && std::fabs(b_im) < 1e-11;
    if (a_num && b_num) {
      double lo = std::min(a_re, b_re);
      double hi = std::max(a_re, b_re);
      if (a_singularite_interieure(f->expr, sym, lo, hi)) {
        fixer_erreur("l'integrale ne converge pas ou presente une discontinuite a l'interieur de l'intervalle.");
        return nullptr;
      }
    } else if ((a_num && est_plus_infini(fin->expr)) || (est_moins_infini(debut->expr) && b_num)) {
      double lo = a_num ? a_re : -1e9;
      double hi = b_num ? b_re : 1e9;
      if (a_singularite_interieure(f->expr, sym, lo, hi)) {
        fixer_erreur("l'integrale impropre presente une singularite a l'interieur de l'intervalle.");
        return nullptr;
      }
    }

    /* Utiliser ln(abs(u)) si bornes numeriques reelles pour evaluer proprement sur les negatifs (ex. int_{-2}^{-1} 1/x) */
    RCP<const Basic> prim_eval = prim;
    if (a_num && b_num) {
      ReecrivainLnAbs rla;
      prim_eval = rla.appliquer(prim);
    }

    /* 4. Evaluer aux bornes (par limite si borne infinie ou singularite integrable au bord) */
    auto eval_borne = [&](const RCP<const Basic> &borne, int cote_vers_interieur, RCP<const Basic> &val_out) -> bool {
      if (est_infini_reel(borne)) {
        std::string err_l;
        if (!calculer_limite_interne(prim_eval, sym, borne, 0, val_out, err_l) || est_infini_reel(val_out)) {
          fixer_erreur("l'integrale impropre diverge ou ne peut pas etre evaluee exactement a la borne infinie.");
          return false;
        }
        return true;
      }
      try {
        map_basic_basic m;
        m[sym] = borne;
        auto v = prim_eval->subs(m);
        if (!contient_non_fini(v) && !contient_derivee_ou_subs(v)) {
          if (!contient_imaginaire(f->expr) && free_symbols(*v).empty()) {
            double re = 0, im = 0;
            if (evaluer_complexe_double(v, re, im) && std::fabs(im) > 1e-9 * std::max(1.0, std::fabs(re))) {
              fixer_erreur("l'integrale sort du domaine reel sur cet intervalle.");
              return false;
            }
          }
          val_out = simplifier_interne(v);
          return true;
        }
      } catch (...) {}
      /* Singularite a une borne (ex. 1/sqrt(x) en 0+ ou 1/x en 0+) : evaluer par limite unilaterale */
      std::string err_l;
      if (!calculer_limite_interne(prim_eval, sym, borne, cote_vers_interieur, val_out, err_l) || est_infini_reel(val_out)) {
        fixer_erreur("l'integrale diverge a l'une de ses bornes.");
        return false;
      }
      return true;
    };

    int sens = (a_num && b_num && b_re < a_re) ? -1 : 1;
    RCP<const Basic> v_debut, v_fin;
    if (!eval_borne(debut->expr, sens, v_debut)) return nullptr;
    if (!eval_borne(fin->expr, -sens, v_fin)) return nullptr;

    auto res = simplifier_interne(sub(v_fin, v_debut));
    if (contient_non_fini(res)) {
      fixer_erreur("l'integrale n'est pas finie sur cet intervalle.");
      return nullptr;
    }
    return envelopper(res);
  } catch (const DivisionByZeroError &) {
    fixer_erreur("l'integrale presente une division par zero (divergente).");
    return nullptr;
  } catch (const std::exception &ex) {
    fixer_erreur(std::string("impossible de calculer l'integrale : ") + ex.what());
    return nullptr;
  }
}

HSFormule *hs_serie(const HSFormule *f, const HSFormule *var, const HSFormule *centre, int ordre) {
  effacer_erreur();
  if (!f || !var || !centre) {
    fixer_erreur("parametres manquants pour « serie de ».");
    return nullptr;
  }
  if (!is_a<Symbol>(*var->expr)) {
    fixer_erreur("« serie de … par rapport a » attend un symbole (ex. x).");
    return nullptr;
  }
  if (ordre < 0 || ordre > HS_MAX_ORDRE_SERIE) {
    fixer_erreur("l'ordre d'une serie de Taylor doit etre un entier entre 0 et 30.");
    return nullptr;
  }
  try {
    hs_demarrer_chrono();
    auto sym = rcp_static_cast<const Symbol>(var->expr);
    if (has_symbol(*centre->expr, *sym) || contient_non_fini(centre->expr)) {
      fixer_erreur("le centre d'une serie de Taylor doit etre fini et independant de la variable.");
      return nullptr;
    }
    auto t = symbol("__hs_ser_t");
    map_basic_basic m_shift;
    m_shift[sym] = add(centre->expr, t);
    auto g = f->expr->subs(m_shift);

    RCP<const Basic> poly_t;
    std::string err;
    if (!calculer_serie_en_zero(g, t, ordre, poly_t, err)) {
      fixer_erreur(err);
      return nullptr;
    }
    map_basic_basic m_back;
    m_back[t] = sub(sym, centre->expr);
    auto res = poly_t->subs(m_back);
    if (compter_noeuds(res, HS_MAX_NOEUDS) > HS_MAX_NOEUDS) {
      fixer_erreur("la serie obtenue depasse la taille maximale autorisee.");
      return nullptr;
    }
    return envelopper(res);
  } catch (const DivisionByZeroError &) {
    fixer_erreur("la formule presente une singularite en ce point : aucun developpement de Taylor.");
    return nullptr;
  } catch (const std::exception &ex) {
    fixer_erreur(std::string("impossible de calculer la serie : ") + ex.what());
    return nullptr;
  }
}

HSFormule *hs_limite(const HSFormule *f, const HSFormule *var, const HSFormule *cible, int cote) {
  effacer_erreur();
  if (!f || !var || !cible) {
    fixer_erreur("parametres manquants pour « limite de ».");
    return nullptr;
  }
  if (!is_a<Symbol>(*var->expr)) {
    fixer_erreur("« limite de … quand » attend un symbole (ex. x).");
    return nullptr;
  }
  try {
    hs_demarrer_chrono();
    auto sym = rcp_static_cast<const Symbol>(var->expr);
    if (has_symbol(*cible->expr, *sym)) {
      fixer_erreur("la cible d'une limite ne doit pas dependre de la variable.");
      return nullptr;
    }
    RCP<const Basic> res;
    std::string err;
    if (!calculer_limite_interne(f->expr, sym, cible->expr, cote, res, err) || res.is_null()) {
      fixer_erreur(err.empty() ? "impossible de determiner cette limite." : err);
      return nullptr;
    }
    return envelopper(res);
  } catch (const DivisionByZeroError &) {
    fixer_erreur("division par zero lors du calcul de la limite.");
    return nullptr;
  } catch (const std::exception &ex) {
    fixer_erreur(std::string("impossible de calculer la limite : ") + ex.what());
    return nullptr;
  }
}

} // extern "C"
`;
