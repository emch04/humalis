/**
 * Couche C++17 sous licence MIT au-dessus de SymEngine 0.15.0 (boostmp, zéro LGPL) :
 * - Étape Y4 : résolution exacte d'équations (`hs_resoudre_equation`, réel par défaut,
 *   complexe en option, vérification systématique de chaque racine par substitution,
 *   tri déterministe) et de systèmes d'équations (`hs_resoudre_systeme`, Gauss-Jordan
 *   exact numérique et paramétrique + élimination par substitution simple).
 * - Tout cas hors périmètre garanti (degré >= 5 irréductible, transcendant mixte,
 *   infinité de solutions) est refusé proprement en français.
 */
export const HUMALIS_SYMBOLIQUE_Y4_CPP = String.raw`
/* ═══════════════════════════════════════════════════════════════════════════
 * Couche C++17 MIT (Y4) : résolution d'équations et de systèmes exacts
 * ═══════════════════════════════════════════════════════════════════════════ */

namespace {

constexpr int HS_MAX_EQUATIONS_SYS = 30;
constexpr int HS_MAX_INCONNUES_SYS = 20;

/* Verifie si une expression contient une constante complexe / unite imaginaire I. */
bool contient_imaginaire(const RCP<const Basic> &e) {
  std::vector<RCP<const Basic>> pile;
  pile.push_back(e);
  while (!pile.empty()) {
    auto cur = pile.back();
    pile.pop_back();
    if (is_a<Complex>(*cur) || is_a<ComplexDouble>(*cur)) return true;
    for (const auto &a : cur->get_args()) pile.push_back(a);
  }
  return false;
}

/* Verifie si une expression contient une valeur invalide (NaN, Zoo, Inf). */
bool contient_non_fini(const RCP<const Basic> &e) {
  std::vector<RCP<const Basic>> pile;
  pile.push_back(e);
  while (!pile.empty()) {
    auto cur = pile.back();
    pile.pop_back();
    if (is_a<NaN>(*cur) || is_a<Infty>(*cur)) return true;
    for (const auto &a : cur->get_args()) pile.push_back(a);
  }
  return false;
}

/* Evalue une expression constante en double complexe. */
bool evaluer_complexe_double(const RCP<const Basic> &e, double &re, double &im) {
  if (!free_symbols(*e).empty()) return false;
  if (contient_non_fini(e)) return false;
  try {
    std::complex<double> z = eval_complex_double(*e);
    if (!std::isfinite(z.real()) || !std::isfinite(z.imag())) return false;
    re = z.real();
    im = z.imag();
    if (std::fabs(re) < 1e-15) re = 0.0;
    if (std::fabs(im) < 1e-15) im = 0.0;
    return true;
  } catch (...) {
    return false;
  }
}

/* Vrai si l'expression est reelle dans le domaine souhaite (aucun I residuel en mode reel). */
bool est_solution_reelle(const RCP<const Basic> &e) {
  if (contient_non_fini(e)) return false;
  if (contient_imaginaire(e)) return false;
  if (free_symbols(*e).empty()) {
    double re = 0.0, im = 0.0;
    if (!evaluer_complexe_double(e, re, im)) return false;
    double ech = std::max(1.0, std::fabs(re));
    if (std::fabs(im) > 1e-9 * ech) return false;
    return true;
  }
  return true;
}

/* Verifie une racine candidate par substitution directe dans gauche == droite. */
bool verifier_racine_substitution(const RCP<const Basic> &gauche, const RCP<const Basic> &droite,
                                  const RCP<const Symbol> &var, const RCP<const Basic> &racine,
                                  bool complexes) {
  if (racine.is_null() || contient_non_fini(racine)) return false;
  try {
    map_basic_basic m;
    m[var] = racine;
    auto g = gauche->subs(m);
    auto d = droite->subs(m);
    if (contient_non_fini(g) || contient_non_fini(d)) return false;
    if (!complexes && free_symbols(*g).empty() && free_symbols(*d).empty()) {
      double gr = 0.0, gi = 0.0, dr = 0.0, di = 0.0;
      if (evaluer_complexe_double(g, gr, gi) && evaluer_complexe_double(d, dr, di)) {
        if (std::fabs(gi) > 1e-9 * std::max(1.0, std::fabs(gr))
            || std::fabs(di) > 1e-9 * std::max(1.0, std::fabs(dr))) {
          return false; /* Hors domaine reel (ex. sqrt ou ln d'un negatif) */
        }
      }
    }
    if (est_equivalente_interne(g, d)) return true;
    /* Controle numerique de secours uniquement pour les radicaux exacts sans symbole libre */
    if (free_symbols(*g).empty() && free_symbols(*d).empty()) {
      double gr = 0.0, gi = 0.0, dr = 0.0, di = 0.0;
      if (evaluer_complexe_double(g, gr, gi) && evaluer_complexe_double(d, dr, di)) {
        double ecart = std::hypot(gr - dr, gi - di);
        double ech = std::max(1.0, std::hypot(gr, gi) + std::hypot(dr, di));
        if (ecart <= 1e-9 * ech) return true;
      }
    }
    return false;
  } catch (...) {
    return false;
  }
}

/* Ajoute une racine simplifiee en dedoublonnant exactement. */
void ajouter_racine_dedup(std::vector<RCP<const Basic>> &racines, const RCP<const Basic> &cand) {
  if (cand.is_null()) return;
  auto s = simplifier_interne(cand);
  for (const auto &exist : racines) {
    if (est_equivalente_interne(exist, s)) return;
  }
  racines.push_back(s);
}

/* Tri deterministe identique en Node (WASM) et en C (natif). */
void trier_racines_deterministe(std::vector<RCP<const Basic>> &racines) {
  struct CleTri {
    int groupe; /* 0 = reel numerique, 1 = complexe numerique, 2 = symbolique */
    double re;
    double im;
    std::string texte;
    RCP<const Basic> expr;
  };
  std::vector<CleTri> cles;
  cles.reserve(racines.size());
  for (const auto &r : racines) {
    CleTri k;
    k.expr = r;
    k.texte = imprimer_texte_humalis(*r);
    double re = 0.0, im = 0.0;
    if (evaluer_complexe_double(r, re, im)) {
      if (std::fabs(im) <= 1e-11 * std::max(1.0, std::fabs(re))) {
        k.groupe = 0;
        k.re = re;
        k.im = 0.0;
      } else {
        k.groupe = 1;
        k.re = re;
        k.im = im;
      }
    } else {
      k.groupe = 2;
      k.re = 0.0;
      k.im = 0.0;
    }
    cles.push_back(std::move(k));
  }
  std::sort(cles.begin(), cles.end(), [](const CleTri &a, const CleTri &b) {
    if (a.groupe != b.groupe) return a.groupe < b.groupe;
    if (a.groupe == 0) {
      if (std::fabs(a.re - b.re) > 1e-12) return a.re < b.re;
      return a.texte < b.texte;
    }
    if (a.groupe == 1) {
      if (std::fabs(a.re - b.re) > 1e-12) return a.re < b.re;
      if (std::fabs(a.im - b.im) > 1e-12) return a.im < b.im;
      return a.texte < b.texte;
    }
    return a.texte < b.texte;
  });
  for (size_t i = 0; i < cles.size(); i++) {
    racines[i] = cles[i].expr;
  }
}

/* Extrait un polynome en var a coefficients arbitraires (constantes ou autres symboles). */
bool extraire_poly_symbolique(const RCP<const Basic> &expr_dev, const RCP<const Symbol> &var,
                              std::vector<RCP<const Basic>> &coeffs) {
  coeffs.clear();
  std::vector<RCP<const Basic>> termes;
  if (is_a<Add>(*expr_dev)) {
    termes = expr_dev->get_args();
  } else {
    termes.push_back(expr_dev);
  }
  int max_deg = 0;
  std::vector<std::pair<int, RCP<const Basic>>> monomes;
  for (const auto &t : termes) {
    if (!has_symbol(*t, *var)) {
      monomes.push_back({0, t});
      continue;
    }
    if (eq(*t, *var)) {
      monomes.push_back({1, one});
      if (1 > max_deg) max_deg = 1;
      continue;
    }
    if (is_a<Pow>(*t)) {
      const auto &pw = down_cast<const Pow &>(*t);
      if (eq(*pw.get_base(), *var) && is_a<Integer>(*pw.get_exp())) {
        long long e = 0;
        if (!hs_en_int64(down_cast<const Integer &>(*pw.get_exp()).as_integer_class(), e)) return false;
        if (e < 0 || e > HS_MAX_DEGRE_POLY) return false;
        monomes.push_back({static_cast<int>(e), one});
        if (static_cast<int>(e) > max_deg) max_deg = static_cast<int>(e);
        continue;
      }
      return false;
    }
    if (is_a<Mul>(*t)) {
      const auto &m = down_cast<const Mul &>(*t);
      int deg = 0;
      vec_basic autres;
      if (!eq(*m.get_coef(), *one)) autres.push_back(m.get_coef());
      for (const auto &kv : m.get_dict()) {
        if (eq(*kv.first, *var)) {
          if (!is_a<Integer>(*kv.second)) return false;
          long long e = 0;
          if (!hs_en_int64(down_cast<const Integer &>(*kv.second).as_integer_class(), e)) return false;
          if (e < 0 || e > HS_MAX_DEGRE_POLY) return false;
          deg += static_cast<int>(e);
        } else {
          if (has_symbol(*kv.first, *var) || has_symbol(*kv.second, *var)) return false;
          autres.push_back(eq(*kv.second, *one) ? kv.first : pow(kv.first, kv.second));
        }
      }
      if (deg > HS_MAX_DEGRE_POLY) return false;
      RCP<const Basic> c = autres.empty() ? RCP<const Basic>(one) : mul(autres);
      monomes.push_back({deg, c});
      if (deg > max_deg) max_deg = deg;
      continue;
    }
    return false;
  }

  coeffs.assign(static_cast<size_t>(max_deg + 1), zero);
  for (const auto &kv : monomes) {
    coeffs[static_cast<size_t>(kv.first)] = add(coeffs[static_cast<size_t>(kv.first)], kv.second);
  }
  for (auto &c : coeffs) {
    c = simplifier_interne(c);
  }
  while (!coeffs.empty() && est_equivalente_interne(coeffs.back(), zero)) {
    coeffs.pop_back();
  }
  return true;
}

/* Racine n-ieme reelle principale exacte d'une constante reelle r (n >= 2). */
RCP<const Basic> racine_reelle_nieme(const RCP<const Basic> &r, int n) {
  if (est_equivalente_interne(r, zero)) return zero;
  double re = 0.0, im = 0.0;
  if (evaluer_complexe_double(r, re, im) && std::fabs(im) <= 1e-11 * std::max(1.0, std::fabs(re))) {
    if (re < 0.0) {
      return neg(simplifier_interne(pow(neg(r), rational(1, n))));
    }
    return simplifier_interne(pow(r, rational(1, n)));
  }
  return simplifier_interne(pow(r, rational(1, n)));
}

/* Resout a * x^n + c = 0 (n >= 1). Retourne false si non gere (ex. complexe n >= 5). */
bool resoudre_binome(const RCP<const Basic> &a, const RCP<const Basic> &c, int n, bool complexes,
                     std::vector<RCP<const Basic>> &racines, std::string &erreur) {
  auto rhs = simplifier_interne(div(neg(c), a));
  if (est_equivalente_interne(rhs, zero)) {
    ajouter_racine_dedup(racines, zero);
    return true;
  }
  if (n == 1) {
    if (complexes || est_solution_reelle(rhs)) ajouter_racine_dedup(racines, rhs);
    return true;
  }
  if (n == 2) {
    double re = 0.0, im = 0.0;
    if (evaluer_complexe_double(rhs, re, im) && std::fabs(im) <= 1e-11 * std::max(1.0, std::fabs(re))) {
      if (re > 0.0) {
        auto s = simplifier_interne(sqrt(rhs));
        ajouter_racine_dedup(racines, neg(s));
        ajouter_racine_dedup(racines, s);
        return true;
      }
      if (!complexes) return true; /* aucune solution reelle */
      auto s = simplifier_interne(sqrt(neg(rhs)));
      ajouter_racine_dedup(racines, mul(neg(I), s));
      ajouter_racine_dedup(racines, mul(I, s));
      return true;
    }
    /* rhs symbolique ou deja complexe */
    auto s = simplifier_interne(sqrt(rhs));
    if (complexes || est_solution_reelle(s)) {
      ajouter_racine_dedup(racines, neg(s));
      ajouter_racine_dedup(racines, s);
    }
    return true;
  }

  double re = 0.0, im = 0.0;
  bool est_num_reel = evaluer_complexe_double(rhs, re, im) && std::fabs(im) <= 1e-11 * std::max(1.0, std::fabs(re));

  if (n == 3 && est_num_reel) {
    auto r0 = racine_reelle_nieme(rhs, 3);
    ajouter_racine_dedup(racines, r0);
    if (complexes) {
      auto w1 = div(add(minus_one, mul(I, sqrt(integer(3)))), integer(2));
      auto w2 = div(sub(minus_one, mul(I, sqrt(integer(3)))), integer(2));
      ajouter_racine_dedup(racines, mul(r0, w1));
      ajouter_racine_dedup(racines, mul(r0, w2));
    }
    return true;
  }

  if (n == 4 && est_num_reel) {
    if (re > 0.0) {
      auto r0 = racine_reelle_nieme(rhs, 4);
      ajouter_racine_dedup(racines, neg(r0));
      ajouter_racine_dedup(racines, r0);
      if (complexes) {
        ajouter_racine_dedup(racines, mul(neg(I), r0));
        ajouter_racine_dedup(racines, mul(I, r0));
      }
      return true;
    }
    if (!complexes) return true;
    /* |r|^(1/4) / sqrt(2) == sqrt(sqrt(|r| / 4)) : simplifie x^4 + 4 -> ±1 ± I et x^4 + 1 -> (±1 ± I)/sqrt(2) */
    auto q4 = simplifier_interne(div(neg(rhs), integer(4)));
    auto f = simplifier_interne(sqrt(simplifier_interne(sqrt(q4))));
    ajouter_racine_dedup(racines, mul(f, add(one, I)));
    ajouter_racine_dedup(racines, mul(f, sub(one, I)));
    ajouter_racine_dedup(racines, mul(f, add(minus_one, I)));
    ajouter_racine_dedup(racines, mul(f, sub(minus_one, I)));
    return true;
  }

  if (est_num_reel && !complexes) {
    if (n % 2 == 1) {
      ajouter_racine_dedup(racines, racine_reelle_nieme(rhs, n));
      return true;
    }
    if (re > 0.0) {
      auto r0 = racine_reelle_nieme(rhs, n);
      ajouter_racine_dedup(racines, neg(r0));
      ajouter_racine_dedup(racines, r0);
      return true;
    }
    return true; /* n pair et rhs < 0 : aucune solution reelle */
  }

  erreur = "resolution exacte dans les complexes non prise en charge pour un binome de degre " + std::to_string(n) + ".";
  return false;
}

/* Resout un polynome de degre <= 2 (coeffs[0] + coeffs[1]*x + coeffs[2]*x^2 = 0). */
bool resoudre_poly_deg_le_2(const std::vector<RCP<const Basic>> &coeffs, bool complexes,
                            std::vector<RCP<const Basic>> &racines, std::string &erreur) {
  int deg = static_cast<int>(coeffs.size()) - 1;
  if (deg < 0) {
    erreur = "l'equation est une identite verifiee pour toute valeur de la variable (infinite de solutions).";
    return false;
  }
  if (deg == 0) {
    return true; /* constante non nulle == 0 : aucune solution */
  }
  if (deg == 1) {
    auto r = simplifier_interne(div(neg(coeffs[0]), coeffs[1]));
    if (complexes || est_solution_reelle(r)) ajouter_racine_dedup(racines, r);
    return true;
  }
  /* deg == 2 : a*x^2 + b*x + c = 0 */
  const auto &c = coeffs[0];
  const auto &b = coeffs[1];
  const auto &a = coeffs[2];
  auto disc = simplifier_interne(expand(sub(pow(b, integer(2)), mul(integer(4), mul(a, c)))));
  if (est_equivalente_interne(disc, zero)) {
    auto r = simplifier_interne(div(neg(b), mul(integer(2), a)));
    if (complexes || est_solution_reelle(r)) ajouter_racine_dedup(racines, r);
    return true;
  }
  double re = 0.0, im = 0.0;
  if (evaluer_complexe_double(disc, re, im) && std::fabs(im) <= 1e-11 * std::max(1.0, std::fabs(re))) {
    if (re > 0.0) {
      auto sq = simplifier_interne(sqrt(disc));
      auto r1 = simplifier_interne(div(sub(neg(b), sq), mul(integer(2), a)));
      auto r2 = simplifier_interne(div(add(neg(b), sq), mul(integer(2), a)));
      if (complexes || est_solution_reelle(r1)) ajouter_racine_dedup(racines, r1);
      if (complexes || est_solution_reelle(r2)) ajouter_racine_dedup(racines, r2);
      return true;
    }
    if (!complexes) return true; /* delta < 0 : aucune solution reelle */
    auto sq = simplifier_interne(sqrt(neg(disc)));
    auto r1 = simplifier_interne(div(sub(neg(b), mul(I, sq)), mul(integer(2), a)));
    auto r2 = simplifier_interne(div(add(neg(b), mul(I, sq)), mul(integer(2), a)));
    ajouter_racine_dedup(racines, r1);
    ajouter_racine_dedup(racines, r2);
    return true;
  }
  /* Discriminant symbolique ou complexe */
  auto sq = simplifier_interne(sqrt(disc));
  auto r1 = simplifier_interne(div(sub(neg(b), sq), mul(integer(2), a)));
  auto r2 = simplifier_interne(div(add(neg(b), sq), mul(integer(2), a)));
  if (complexes || est_solution_reelle(r1)) ajouter_racine_dedup(racines, r1);
  if (complexes || est_solution_reelle(r2)) ajouter_racine_dedup(racines, r2);
  return true;
}

/* Resout un cubique a coefficients numeriques reels a*x^3 + b*x^2 + c*x + d = 0 par Cardan (Delta_3 <= 0). */
bool resoudre_cubique_cardan(const std::vector<RCP<const Basic>> &coeffs, bool complexes,
                             std::vector<RCP<const Basic>> &racines, std::string &erreur) {
  const auto &d = coeffs[0];
  const auto &c = coeffs[1];
  const auto &b = coeffs[2];
  const auto &a = coeffs[3];
  /* Mise sous forme deprimee t^3 + p*t + q = 0 avec x = t - b/(3*a) */
  auto shift = simplifier_interne(div(neg(b), mul(integer(3), a)));
  auto p = simplifier_interne(div(sub(mul(integer(3), mul(a, c)), pow(b, integer(2))),
                                  mul(integer(3), pow(a, integer(2)))));
  auto q = simplifier_interne(div(add(sub(mul(integer(2), pow(b, integer(3))),
                                          mul(integer(9), mul(a, mul(b, c)))),
                                      mul(integer(27), mul(pow(a, integer(2)), d))),
                                  mul(integer(27), pow(a, integer(3)))));
  /* Discriminant de Cardan D = (q/2)^2 + (p/3)^3 */
  auto D = simplifier_interne(add(pow(div(q, integer(2)), integer(2)),
                                  pow(div(p, integer(3)), integer(3))));
  double d_re = 0.0, d_im = 0.0;
  if (!evaluer_complexe_double(D, d_re, d_im) || std::fabs(d_im) > 1e-11 * std::max(1.0, std::fabs(d_re))) {
    erreur = "ce polynome de degre 3 a coefficients non numeriques ou complexes ne peut pas etre resolu simplement.";
    return false;
  }
  if (d_re < -1e-12) {
    /* Casus irreducibilis (3 racines reelles, radical cubique complexe) */
    erreur = "ce polynome de degre 3 irreductible possede trois racines reelles non exprimables par radicaux reels (casus irreducibilis).";
    return false;
  }
  auto sqD = simplifier_interne(sqrt(D));
  auto half_q = div(neg(q), integer(2));
  auto u = racine_reelle_nieme(simplifier_interne(add(half_q, sqD)), 3);
  auto v = racine_reelle_nieme(simplifier_interne(sub(half_q, sqD)), 3);
  auto r_reelle = simplifier_interne(add(add(u, v), shift));
  ajouter_racine_dedup(racines, r_reelle);
  if (complexes) {
    auto w1 = div(add(minus_one, mul(I, sqrt(integer(3)))), integer(2));
    auto w2 = div(sub(minus_one, mul(I, sqrt(integer(3)))), integer(2));
    ajouter_racine_dedup(racines, add(add(mul(w1, u), mul(w2, v)), shift));
    ajouter_racine_dedup(racines, add(add(mul(w2, u), mul(w1, v)), shift));
  }
  return true;
}

/* Forward declaration pour la resolution recursive de polynomes */
bool resoudre_poly_general(const std::vector<RCP<const Basic>> &coeffs, const RCP<const Symbol> &var,
                           bool complexes, std::vector<RCP<const Basic>> &racines, std::string &erreur);

/* Resout un polynome P(x) = 0 apres factorisation Z[x] si possible. */
bool resoudre_poly_general(const std::vector<RCP<const Basic>> &coeffs, const RCP<const Symbol> &var,
                           bool complexes, std::vector<RCP<const Basic>> &racines, std::string &erreur) {
  int deg = static_cast<int>(coeffs.size()) - 1;
  if (deg <= 2) {
    return resoudre_poly_deg_le_2(coeffs, complexes, racines, erreur);
  }

  /* 1. Si c_0 == 0, factoriser la puissance de x */
  int k0 = 0;
  while (k0 <= deg && est_equivalente_interne(coeffs[static_cast<size_t>(k0)], zero)) k0++;
  if (k0 > 0) {
    ajouter_racine_dedup(racines, zero);
    std::vector<RCP<const Basic>> reduit(coeffs.begin() + k0, coeffs.end());
    return resoudre_poly_general(reduit, var, complexes, racines, erreur);
  }

  /* 2. Binome a*x^n + c = 0 (resout directement x^5 = 32 sans creer un cyclotomique irreductible) */
  bool est_binome = true;
  for (int i = 1; i < deg; i++) {
    if (!est_equivalente_interne(coeffs[static_cast<size_t>(i)], zero)) {
      est_binome = false;
      break;
    }
  }
  if (est_binome) {
    return resoudre_binome(coeffs[static_cast<size_t>(deg)], coeffs[0], deg, complexes, racines, erreur);
  }

  /* 3. Reconstruire l'expression et tenter la factorisation exacte sur Q[x] de Y3 */
  vec_basic termes;
  for (int i = 0; i <= deg; i++) {
    if (est_equivalente_interne(coeffs[static_cast<size_t>(i)], zero)) continue;
    if (i == 0) termes.push_back(coeffs[0]);
    else if (i == 1) termes.push_back(mul(coeffs[1], var));
    else termes.push_back(mul(coeffs[static_cast<size_t>(i)], pow(var, integer(i))));
  }
  auto expr_poly = add(termes);
  PolyQExtrait pq;
  if (extraire_poly_univarie(expand(expr_poly), var, pq) && pq.poly.degre() == deg) {
    auto fac = factoriser_poly_Z(pq.poly);
    if (fac.facteurs.size() > 1 || (fac.facteurs.size() == 1 && fac.facteurs[0].mult > 1)) {
      for (const auto &fm : fac.facteurs) {
        std::vector<RCP<const Basic>> sub_c;
        sub_c.reserve(fm.poly.c.size());
        for (const auto &ci : fm.poly.c) sub_c.push_back(integer(ci));
        if (!resoudre_poly_general(sub_c, var, complexes, racines, erreur)) return false;
      }
      return true;
    }
  }

  /* 4. Substitution u = x^m (ex. bicarre a*x^4 + b*x^2 + c = 0 ou a*x^6 + b*x^3 + c = 0) */
  for (int m : {2, 3}) {
    if (deg >= 2 * m && deg % m == 0) {
      bool ok_m = true;
      for (int i = 0; i <= deg; i++) {
        if (i % m != 0 && !est_equivalente_interne(coeffs[static_cast<size_t>(i)], zero)) {
          ok_m = false;
          break;
        }
      }
      if (ok_m) {
        std::vector<RCP<const Basic>> sub_c;
        for (int i = 0; i <= deg; i += m) sub_c.push_back(coeffs[static_cast<size_t>(i)]);
        auto tmp_u = symbol("__hs_u");
        std::vector<RCP<const Basic>> u_racines;
        /* En mode reel avec m == 2, une racine u complexe ne donne pas de x reel */
        if (!resoudre_poly_general(sub_c, tmp_u, complexes, u_racines, erreur)) return false;
        for (const auto &ur : u_racines) {
          if (!resoudre_binome(one, neg(ur), m, complexes, racines, erreur)) return false;
        }
        return true;
      }
    }
  }

  /* 5. Cubique irreductible : formule de Cardan exacte (Delta_3 <= 0) */
  if (deg == 3) {
    return resoudre_cubique_cardan(coeffs, complexes, racines, erreur);
  }

  /* 6. Degre >= 4 irreductible non bicarre : refus propre */
  erreur = "aucune solution exacte en forme fermee garantie pour ce polynome irreductible de degre " + std::to_string(deg) + ".";
  return false;
}

/* Detecte un radical unique c * sqrt(A(x)) + B(x) = 0 ou A, B sont polynomiaux en var. */
bool detecter_equation_racine_unique(const RCP<const Basic> &diff_dev, const RCP<const Symbol> &var,
                                     RCP<const Basic> &radicande, RCP<const Basic> &coef_rad,
                                     RCP<const Basic> &reste) {
  std::vector<RCP<const Basic>> termes;
  if (is_a<Add>(*diff_dev)) termes = diff_dev->get_args();
  else termes.push_back(diff_dev);

  RCP<const Basic> rad_trouve;
  vec_basic termes_rad;
  vec_basic termes_reste;

  auto extraire_sqrt = [&](const RCP<const Basic> &t, RCP<const Basic> &arg, RCP<const Basic> &co) -> bool {
    if (is_a<Pow>(*t)) {
      const auto &pw = down_cast<const Pow &>(*t);
      if (eq(*pw.get_exp(), *rational(1, 2)) && has_symbol(*pw.get_base(), *var)) {
        arg = pw.get_base();
        co = one;
        return true;
      }
      return false;
    }
    if (is_a<Mul>(*t)) {
      const auto &m = down_cast<const Mul &>(*t);
      vec_basic autres;
      if (!eq(*m.get_coef(), *one)) autres.push_back(m.get_coef());
      int nb_sq = 0;
      for (const auto &kv : m.get_dict()) {
        if (eq(*kv.second, *rational(1, 2)) && has_symbol(*kv.first, *var)) {
          nb_sq++;
          arg = kv.first;
        } else {
          autres.push_back(eq(*kv.second, *one) ? kv.first : pow(kv.first, kv.second));
        }
      }
      if (nb_sq == 1) {
        co = autres.empty() ? RCP<const Basic>(one) : mul(autres);
        return true;
      }
    }
    return false;
  };

  for (const auto &t : termes) {
    RCP<const Basic> arg, co;
    if (extraire_sqrt(t, arg, co)) {
      if (rad_trouve.is_null()) rad_trouve = arg;
      else if (!est_equivalente_interne(rad_trouve, arg)) return false;
      termes_rad.push_back(co);
    } else {
      termes_reste.push_back(t);
    }
  }
  if (rad_trouve.is_null()) return false;
  radicande = rad_trouve;
  coef_rad = add(termes_rad);
  reste = termes_reste.empty() ? RCP<const Basic>(zero) : add(termes_reste);
  return true;
}

/* Forward declaration pour la resolution recursive d'equations */
bool resoudre_equation_interne(const RCP<const Basic> &gauche, const RCP<const Basic> &droite,
                               const RCP<const Symbol> &var, bool complexes,
                               std::vector<RCP<const Basic>> &racines, std::string &erreur, int prof);

/* Inverse une fonction elementaire f(arg) = cible (avec verification sur les reels). */
bool resoudre_atome_egal(const RCP<const Basic> &atome, const RCP<const Basic> &cible,
                         const RCP<const Symbol> &var, bool complexes,
                         std::vector<RCP<const Basic>> &racines, std::string &erreur, int prof) {
  if (prof > 6) {
    erreur = "equation trop imbriquee pour etre resolue exactement.";
    return false;
  }
  /* exp(u) = cible */
  if (is_a<Pow>(*atome) && eq(*down_cast<const Pow &>(*atome).get_base(), *E)) {
    auto u = down_cast<const Pow &>(*atome).get_exp();
    if (est_equivalente_interne(cible, zero)) return true; /* exp(u) != 0 */
    double re = 0.0, im = 0.0;
    if (evaluer_complexe_double(cible, re, im) && std::fabs(im) <= 1e-11 * std::max(1.0, std::fabs(re))) {
      if (re <= 0.0) {
        if (!complexes) return true; /* aucune solution reelle */
        erreur = "l'equation exponentielle dans les complexes admet une infinite de solutions (periodiques en 2*pi*I).";
        return false;
      }
      return resoudre_equation_interne(u, simplifier_interne(log(cible)), var, complexes, racines, erreur, prof + 1);
    }
    if (!complexes && !contient_imaginaire(cible)) {
      return resoudre_equation_interne(u, simplifier_interne(log(cible)), var, complexes, racines, erreur, prof + 1);
    }
    erreur = "l'equation exponentielle dans les complexes admet une infinite de solutions.";
    return false;
  }
  /* ln(u) = cible */
  if (is_a<Log>(*atome)) {
    auto u = down_cast<const Log &>(*atome).get_arg();
    return resoudre_equation_interne(u, simplifier_interne(exp(cible)), var, complexes, racines, erreur, prof + 1);
  }
  /* sqrt(u) = cible */
  if (is_a<Pow>(*atome) && eq(*down_cast<const Pow &>(*atome).get_exp(), *rational(1, 2))) {
    auto u = down_cast<const Pow &>(*atome).get_base();
    double re = 0.0, im = 0.0;
    if (!complexes && evaluer_complexe_double(cible, re, im) && std::fabs(im) <= 1e-11 * std::max(1.0, std::fabs(re))) {
      if (re < 0.0) return true; /* sqrt >= 0 en reel */
    }
    return resoudre_equation_interne(u, simplifier_interne(pow(cible, integer(2))), var, complexes, racines, erreur, prof + 1);
  }
  /* abs(u) = cible */
  if (is_a<Abs>(*atome)) {
    auto u = down_cast<const Abs &>(*atome).get_arg();
    if (complexes) {
      erreur = "resolution avec valeur absolue non prise en charge dans les complexes.";
      return false;
    }
    double re = 0.0, im = 0.0;
    if (evaluer_complexe_double(cible, re, im) && std::fabs(im) <= 1e-11 * std::max(1.0, std::fabs(re))) {
      if (re < 0.0) return true;
      if (std::fabs(re) <= 1e-12) {
        return resoudre_equation_interne(u, zero, var, false, racines, erreur, prof + 1);
      }
    }
    if (!resoudre_equation_interne(u, cible, var, false, racines, erreur, prof + 1)) return false;
    if (!resoudre_equation_interne(u, neg(cible), var, false, racines, erreur, prof + 1)) return false;
    return true;
  }
  /* sin(u) = cible ou cos(u) = cible */
  if (is_a<Sin>(*atome) || is_a<Cos>(*atome)) {
    double re = 0.0, im = 0.0;
    if (!complexes && evaluer_complexe_double(cible, re, im) && std::fabs(im) <= 1e-11 * std::max(1.0, std::fabs(re))) {
      if (std::fabs(re) > 1.0 + 1e-12) return true; /* |sin| <= 1 et |cos| <= 1 : aucune solution reelle */
    }
    erreur = "cette equation trigonometrique admet une infinite de solutions periodiques qui ne peuvent pas etre listees.";
    return false;
  }
  erreur = "impossible de resoudre cette equation en forme fermee.";
  return false;
}

/* Cherche un unique atome transcendant ou non-polynomial (exp, ln, sqrt, abs, sin, cos) dans expr par rapport a var. */
bool detecter_atome_pour_var(const RCP<const Basic> &expr, const RCP<const Symbol> &var,
                             RCP<const Basic> &atome_out, RCP<const Basic> &expr_subst,
                             RCP<const Symbol> &tmp_sym) {
  std::vector<RCP<const Basic>> cands;
  std::vector<RCP<const Basic>> pile = {expr};
  while (!pile.empty()) {
    auto cur = pile.back();
    pile.pop_back();
    if (!has_symbol(*cur, *var)) continue;
    bool est_atome = false;
    if (is_a<Log>(*cur) || is_a<Abs>(*cur) || is_a<Sin>(*cur) || is_a<Cos>(*cur) || is_a<Tan>(*cur)) {
      est_atome = true;
    } else if (is_a<Pow>(*cur)) {
      const auto &pw = down_cast<const Pow &>(*cur);
      if (eq(*pw.get_base(), *E)) {
        est_atome = true;
      } else if (eq(*pw.get_exp(), *rational(1, 2))) {
        est_atome = true;
      }
    }
    if (est_atome) {
      /* Normalise exp(k*u) avec k entier > 1 en exp(u) pour detecter exp(2*x) - 3*exp(x) + 2 */
      RCP<const Basic> base_cand = cur;
      if (is_a<Pow>(*cur) && eq(*down_cast<const Pow &>(*cur).get_base(), *E)) {
        auto arg = down_cast<const Pow &>(*cur).get_exp();
        if (is_a<Mul>(*arg) && is_a<Integer>(*down_cast<const Mul &>(*arg).get_coef())) {
          integer_class k = down_cast<const Integer &>(*down_cast<const Mul &>(*arg).get_coef()).as_integer_class();
          if (k > 1 || k < -1) {
            base_cand = exp(div(arg, integer(k)));
          }
        }
      }
      bool deja = false;
      for (const auto &c : cands) {
        if (est_equivalente_interne(c, base_cand)) { deja = true; break; }
      }
      if (!deja) cands.push_back(base_cand);
      continue;
    }
    for (const auto &a : cur->get_args()) pile.push_back(a);
  }
  if (cands.size() != 1) return false;
  atome_out = cands[0];
  tmp_sym = symbol("__hs_t");

  if (is_a<Pow>(*atome_out) && eq(*down_cast<const Pow &>(*atome_out).get_base(), *E)) {
    auto arg0 = down_cast<const Pow &>(*atome_out).get_exp();
    auto remplacer = [&](const RCP<const Basic> &node, auto &self) -> RCP<const Basic> {
      if (eq(*node, *atome_out)) return tmp_sym;
      if (is_a<Pow>(*node) && eq(*down_cast<const Pow &>(*node).get_base(), *E)) {
        auto ratio = simplifier_interne(div(down_cast<const Pow &>(*node).get_exp(), arg0));
        if (is_a<Integer>(*ratio)) return pow(tmp_sym, ratio);
      }
      if (is_a<Add>(*node)) {
        vec_basic args;
        for (const auto &a : node->get_args()) args.push_back(self(a, self));
        return add(args);
      }
      if (is_a<Mul>(*node)) {
        vec_basic args;
        for (const auto &a : node->get_args()) args.push_back(self(a, self));
        return mul(args);
      }
      if (is_a<Pow>(*node)) {
        return pow(self(down_cast<const Pow &>(*node).get_base(), self), down_cast<const Pow &>(*node).get_exp());
      }
      return node;
    };
    expr_subst = remplacer(expr, remplacer);
  } else {
    map_basic_basic m;
    m[atome_out] = tmp_sym;
    expr_subst = expr->subs(m);
  }
  return !has_symbol(*expr_subst, *var);
}

bool resoudre_equation_interne(const RCP<const Basic> &gauche, const RCP<const Basic> &droite,
                               const RCP<const Symbol> &var, bool complexes,
                               std::vector<RCP<const Basic>> &racines, std::string &erreur, int prof) {
  if (prof > 8) {
    erreur = "equation trop complexe pour etre resolue exactement.";
    return false;
  }
  auto diff = sub(gauche, droite);
  std::string raison;
  if (!verifier_developpement_sur(diff, raison)) {
    erreur = raison;
    return false;
  }

  /* 0. Equation triviale sans la variable */
  if (!has_symbol(*diff, *var)) {
    if (est_equivalente_interne(diff, zero)) {
      erreur = "l'equation est une identite verifiee pour toute valeur de la variable (infinite de solutions).";
      return false;
    }
    return true; /* constante non nulle == 0 : aucune solution */
  }

  /* 1. Mise au meme denominateur pour les equations rationnelles */
  auto tog = annuler_fraction(diff);
  RCP<const Basic> num, den;
  as_numer_denom(tog, outArg(num), outArg(den));
  if (!verifier_developpement_sur(num, raison)) {
    erreur = raison;
    return false;
  }

  /* Si num est devenu nul apres mise au meme denominateur : identite */
  if (est_equivalente_interne(num, zero)) {
    erreur = "l'equation est une identite verifiee pour toute valeur de la variable (infinite de solutions).";
    return false;
  }

  /* 2. Si num est deja un produit A * B * ... = 0, resoudre chaque facteur */
  if (is_a<Mul>(*num)) {
    bool a_facteur_var = false;
    vec_basic facs;
    for (const auto &a : num->get_args()) {
      if (has_symbol(*a, *var)) {
        a_facteur_var = true;
        if (is_a<Pow>(*a) && is_a<Integer>(*down_cast<const Pow &>(*a).get_exp())
            && down_cast<const Integer &>(*down_cast<const Pow &>(*a).get_exp()).is_positive()) {
          facs.push_back(down_cast<const Pow &>(*a).get_base());
        } else {
          facs.push_back(a);
        }
      }
    }
    if (a_facteur_var && facs.size() > 1) {
      for (const auto &f : facs) {
        if (!resoudre_equation_interne(f, zero, var, complexes, racines, erreur, prof + 1)) return false;
      }
      return true;
    }
  }
  if (is_a<Pow>(*num) && is_a<Integer>(*down_cast<const Pow &>(*num).get_exp())
      && down_cast<const Integer &>(*down_cast<const Pow &>(*num).get_exp()).is_positive()) {
    return resoudre_equation_interne(down_cast<const Pow &>(*num).get_base(), zero, var, complexes, racines, erreur, prof + 1);
  }

  if (hs_delai_depasse()) {
    erreur = "la resolution de l'equation a depasse le delai maximal autorise.";
    return false;
  }
  std::string raison_dev;
  if (!verifier_developpement_sur(num, raison_dev)) {
    erreur = raison_dev;
    return false;
  }
  auto num_dev = expand(num);

  /* 3. Polynome en var (y compris a coefficients symboliques ou irrationnels) */
  std::vector<RCP<const Basic>> coeffs;
  if (extraire_poly_symbolique(num_dev, var, coeffs)) {
    return resoudre_poly_general(coeffs, var, complexes, racines, erreur);
  }

  /* 4. Equation a un seul atome elementaire (exp, ln, sqrt, abs, sin, cos) */
  RCP<const Basic> atome, expr_subst;
  RCP<const Symbol> tmp_sym;
  if (detecter_atome_pour_var(num_dev, var, atome, expr_subst, tmp_sym)) {
    std::vector<RCP<const Basic>> t_racines;
    if (!resoudre_equation_interne(expr_subst, zero, tmp_sym, complexes, t_racines, erreur, prof + 1)) {
      return false;
    }
    for (const auto &tr : t_racines) {
      if (!resoudre_atome_egal(atome, tr, var, complexes, racines, erreur, prof + 1)) {
        return false;
      }
    }
    return true;
  }

  /* 5. Equation a un unique radical carre c * sqrt(A(x)) + B(x) = 0 */
  RCP<const Basic> rad, coef_r, reste_r;
  if (detecter_equation_racine_unique(num_dev, var, rad, coef_r, reste_r)) {
    auto poly_carre = expand(sub(mul(pow(coef_r, integer(2)), rad), pow(reste_r, integer(2))));
    std::vector<RCP<const Basic>> c_carre;
    if (extraire_poly_symbolique(poly_carre, var, c_carre)) {
      std::vector<RCP<const Basic>> cand_racines;
      if (!resoudre_poly_general(c_carre, var, complexes, cand_racines, erreur)) return false;
      /* Filtre immediatement les fausses racines issues de l'elevation au carre */
      for (const auto &r : cand_racines) {
        if (verifier_racine_substitution(gauche, droite, var, r, complexes)) {
          ajouter_racine_dedup(racines, r);
        }
      }
      return true;
    }
  }

  erreur = "impossible de resoudre cette equation en forme fermee.";
  return false;
}

/* ─── Systeme d'equations (Gauss-Jordan exact + substitution simple) ────── */

bool contient_une_variable(const RCP<const Basic> &e, const std::vector<RCP<const Symbol>> &vars) {
  for (const auto &v : vars) {
    if (has_symbol(*e, *v)) return true;
  }
  return false;
}

/* Extrait A*v = b si toutes les equations sont affines en vars. */
bool extraire_systeme_lineaire(const std::vector<RCP<const Basic>> &diffs,
                               const std::vector<RCP<const Symbol>> &vars,
                               std::vector<std::vector<RCP<const Basic>>> &A,
                               std::vector<RCP<const Basic>> &b) {
  size_t m = diffs.size();
  size_t n = vars.size();
  A.assign(m, std::vector<RCP<const Basic>>(n, zero));
  b.assign(m, zero);

  map_basic_basic zeros_map;
  for (const auto &v : vars) zeros_map[v] = zero;

  for (size_t i = 0; i < m; i++) {
    auto e = diffs[i];
    /* Verifie la linearite par derivees partielles et reconstruction */
    vec_basic recon;
    for (size_t j = 0; j < n; j++) {
      auto d = simplifier_interne(e->diff(vars[j]));
      if (contient_une_variable(d, vars)) return false;
      A[i][j] = d;
      recon.push_back(mul(d, vars[j]));
    }
    auto c0 = simplifier_interne(e->subs(zeros_map));
    if (contient_une_variable(c0, vars)) return false;
    b[i] = simplifier_interne(neg(c0));
    recon.push_back(c0);
    if (!est_equivalente_interne(e, add(recon))) return false;
  }
  return true;
}

/* Gauss-Jordan exact sur RCP<const Basic>.
 * Retourne : 1 si solution unique (dans sol), 0 si aucune solution ou infinite de solutions. */
int resoudre_gauss_jordan(std::vector<std::vector<RCP<const Basic>>> A,
                          std::vector<RCP<const Basic>> b,
                          std::vector<RCP<const Basic>> &sol) {
  size_t m = A.size();
  size_t n = A.empty() ? 0 : A[0].size();
  size_t ligne = 0;

  for (size_t col = 0; col < n && ligne < m; col++) {
    /* Choisir le meilleur pivot non nul (preferer un nombre simple a une expression symbolique) */
    size_t piv = m;
    size_t piv_score = 1000000;
    for (size_t r = ligne; r < m; r++) {
      if (est_equivalente_interne(A[r][col], zero)) continue;
      size_t sc = free_symbols(*A[r][col]).empty() ? 1 : 100;
      if (eq(*A[r][col], *one) || eq(*A[r][col], *minus_one)) sc = 0;
      if (sc < piv_score) {
        piv_score = sc;
        piv = r;
        if (sc == 0) break;
      }
    }
    if (piv == m) {
      /* Colonne sans pivot : rang < n -> pas de solution unique */
      return 0;
    }
    if (piv != ligne) {
      std::swap(A[piv], A[ligne]);
      std::swap(b[piv], b[ligne]);
    }
    auto pval = A[ligne][col];
    for (size_t j = col; j < n; j++) {
      A[ligne][j] = simplifier_interne(div(A[ligne][j], pval));
    }
    b[ligne] = simplifier_interne(div(b[ligne], pval));

    for (size_t r = 0; r < m; r++) {
      if (r == ligne) continue;
      if (est_equivalente_interne(A[r][col], zero)) continue;
      auto fac = A[r][col];
      A[r][col] = zero;
      for (size_t j = col + 1; j < n; j++) {
        A[r][j] = simplifier_interne(sub(A[r][j], mul(fac, A[ligne][j])));
      }
      b[r] = simplifier_interne(sub(b[r], mul(fac, b[ligne])));
    }
    ligne++;
  }

  if (ligne < n) return 0; /* Sous-determine */

  /* Verifie la compatibilite des equations excedentaires */
  for (size_t r = n; r < m; r++) {
    if (!est_equivalente_interne(b[r], zero)) return 0; /* Incompatible */
  }

  sol.resize(n);
  for (size_t i = 0; i < n; i++) {
    sol[i] = simplifier_interne(b[i]);
  }
  return 1;
}

/* Verifie une solution complete d'un systeme par substitution dans toutes les equations. */
bool verifier_systeme_substitution(const std::vector<RCP<const Basic>> &gauches,
                                   const std::vector<RCP<const Basic>> &droites,
                                   const std::vector<RCP<const Symbol>> &vars,
                                   const std::vector<RCP<const Basic>> &sol) {
  if (sol.size() != vars.size()) return false;
  map_basic_basic m;
  for (size_t i = 0; i < vars.size(); i++) {
    if (sol[i].is_null() || contient_non_fini(sol[i])) return false;
    m[vars[i]] = sol[i];
  }
  try {
    for (size_t i = 0; i < gauches.size(); i++) {
      auto g = gauches[i]->subs(m);
      auto d = droites[i]->subs(m);
      if (contient_non_fini(g) || contient_non_fini(d)) return false;
      if (!est_equivalente_interne(g, d)) return false;
    }
    return true;
  } catch (...) {
    return false;
  }
}

/* Resolution de systeme par elimination recursive (lineaire, ou non lineaire simple triangulaire).
 * Retourne : 1 (solution unique), 0 (pas de solution unique), -1 (hors perimetre, erreur). */
int resoudre_systeme_interne(const std::vector<RCP<const Basic>> &gauches,
                             const std::vector<RCP<const Basic>> &droites,
                             const std::vector<RCP<const Symbol>> &vars,
                             std::vector<RCP<const Basic>> &sol_out,
                             std::string &erreur, int prof) {
  if (prof > 6) {
    erreur = "le systeme d'equations est trop complexe pour etre resolu exactement.";
    return -1;
  }
  size_t m = gauches.size();
  size_t n = vars.size();
  if (n == 0 || m == 0) {
    erreur = "le systeme d'equations et la liste d'inconnues ne peuvent pas etre vides.";
    return -1;
  }

  /* 1. Cas 1 variable : deleguer au solveur d'equation */
  if (n == 1) {
    /* Trouver une equation non triviale */
    std::vector<RCP<const Basic>> racines_communes;
    bool init = false;
    for (size_t i = 0; i < m; i++) {
      auto diff = sub(gauches[i], droites[i]);
      if (est_equivalente_interne(diff, zero)) continue;
      std::vector<RCP<const Basic>> ri;
      std::string err_eq;
      if (!resoudre_equation_interne(gauches[i], droites[i], vars[0], false, ri, err_eq, 0)) {
        erreur = err_eq;
        return -1;
      }
      /* Filtrer par substitution dans la i-eme equation */
      std::vector<RCP<const Basic>> valides;
      for (const auto &r : ri) {
        if (est_solution_reelle(r) && verifier_racine_substitution(gauches[i], droites[i], vars[0], r, false)) {
          ajouter_racine_dedup(valides, r);
        }
      }
      if (!init) {
        racines_communes = std::move(valides);
        init = true;
      } else {
        std::vector<RCP<const Basic>> inter;
        for (const auto &r : racines_communes) {
          for (const auto &v : valides) {
            if (est_equivalente_interne(r, v)) { inter.push_back(r); break; }
          }
        }
        racines_communes = std::move(inter);
      }
    }
    if (!init || racines_communes.size() != 1) return 0;
    sol_out = {racines_communes[0]};
    return 1;
  }

  /* 2. Mise en forme des differences */
  std::vector<RCP<const Basic>> diffs(m);
  for (size_t i = 0; i < m; i++) {
    auto d = sub(gauches[i], droites[i]);
    std::string raison;
    if (!verifier_developpement_sur(d, raison)) {
      erreur = raison;
      return -1;
    }
    diffs[i] = expand(d);
  }

  /* 3. Tentative systeme lineaire exact (Gauss-Jordan) */
  std::vector<std::vector<RCP<const Basic>>> A;
  std::vector<RCP<const Basic>> b;
  if (extraire_systeme_lineaire(diffs, vars, A, b)) {
    std::vector<RCP<const Basic>> sol;
    int st = resoudre_gauss_jordan(std::move(A), std::move(b), sol);
    if (st != 1) return 0;
    if (!verifier_systeme_substitution(gauches, droites, vars, sol)) {
      erreur = "la solution calculee du systeme n'a pas passe la verification par substitution.";
      return -1;
    }
    sol_out = std::move(sol);
    return 1;
  }

  /* 4. Tentative d'elimination par substitution d'une variable lineaire dans une equation */
  for (size_t i = 0; i < m; i++) {
    for (size_t j = 0; j < n; j++) {
      if (!has_symbol(*diffs[i], *vars[j])) continue;
      auto d_vj = simplifier_interne(diffs[i]->diff(vars[j]));
      if (est_equivalente_interne(d_vj, zero)) continue;
      if (has_symbol(*d_vj, *vars[j])) continue;
      /* Verifie que diffs[i] est lineaire en vars[j] : diffs[i] == d_vj * vars[j] + reste */
      map_basic_basic mz;
      mz[vars[j]] = zero;
      auto reste = simplifier_interne(diffs[i]->subs(mz));
      if (!est_equivalente_interne(diffs[i], add(mul(d_vj, vars[j]), reste))) continue;
      /* Exprime vars[j] = -reste / d_vj uniquement si d_vj ne depend d'aucune inconnue restante */
      if (contient_une_variable(d_vj, vars)) continue;

      auto expr_vj = simplifier_interne(div(neg(reste), d_vj));
      map_basic_basic ms;
      ms[vars[j]] = expr_vj;

      std::vector<RCP<const Basic>> sub_g, sub_d;
      for (size_t k = 0; k < m; k++) {
        if (k == i) continue;
        sub_g.push_back(gauches[k]->subs(ms));
        sub_d.push_back(droites[k]->subs(ms));
      }
      std::vector<RCP<const Symbol>> sub_vars;
      for (size_t k = 0; k < n; k++) {
        if (k != j) sub_vars.push_back(vars[k]);
      }

      std::vector<RCP<const Basic>> sub_sol;
      int st = resoudre_systeme_interne(sub_g, sub_d, sub_vars, sub_sol, erreur, prof + 1);
      if (st != 1) return st;

      map_basic_basic m_final;
      for (size_t k = 0; k < sub_vars.size(); k++) m_final[sub_vars[k]] = sub_sol[k];
      auto val_vj = simplifier_interne(expr_vj->subs(m_final));

      std::vector<RCP<const Basic>> sol(n);
      size_t idx = 0;
      for (size_t k = 0; k < n; k++) {
        sol[k] = (k == j) ? val_vj : sub_sol[idx++];
      }
      if (!verifier_systeme_substitution(gauches, droites, vars, sol)) {
        return 0;
      }
      sol_out = std::move(sol);
      return 1;
    }
  }

  erreur = "ce systeme non lineaire depasse le perimetre de resolution exacte garanti.";
  return -1;
}

} // namespace

extern "C" {

void hs_liberer_liste(HSFormule **liste, int nb) {
  if (!liste) return;
  for (int i = 0; i < nb; i++) {
    delete liste[i];
  }
  std::free(liste);
}

int hs_resoudre_equation(const HSFormule *gauche, const HSFormule *droite, const HSFormule *var,
                         int complexes, HSFormule ***sortie_racines, int *sortie_nb) {
  effacer_erreur();
  if (!gauche || !droite || !var || !sortie_racines || !sortie_nb) {
    fixer_erreur("parametres manquants pour « resoudre equation ».");
    return 0;
  }
  *sortie_racines = nullptr;
  *sortie_nb = 0;
  if (!is_a<Symbol>(*var->expr)) {
    fixer_erreur("« resoudre equation … pour » attend un symbole (ex. x), pas une expression composee.");
    return 0;
  }
  try {
    hs_demarrer_chrono();
    auto sym = rcp_static_cast<const Symbol>(var->expr);
    std::vector<RCP<const Basic>> brutes;
    std::string err;
    if (!resoudre_equation_interne(gauche->expr, droite->expr, sym, complexes != 0, brutes, err, 0)) {
      fixer_erreur(err);
      return 0;
    }

    /* Verification obligatoire de chaque racine par substitution dans l'equation d'origine */
    std::vector<RCP<const Basic>> verifiees;
    for (const auto &r : brutes) {
      if (!complexes && !est_solution_reelle(r)) continue;
      if (!verifier_racine_substitution(gauche->expr, droite->expr, sym, r, complexes != 0)) {
        continue;
      }
      ajouter_racine_dedup(verifiees, r);
    }
    trier_racines_deterministe(verifiees);

    int nb = static_cast<int>(verifiees.size());
    if (nb == 0) {
      *sortie_racines = nullptr;
      *sortie_nb = 0;
      return 1;
    }
    HSFormule **tab = (HSFormule **)std::calloc(static_cast<size_t>(nb), sizeof(HSFormule *));
    if (!tab) {
      fixer_erreur("memoire insuffisante pour les solutions de l'equation.");
      return 0;
    }
    for (int i = 0; i < nb; i++) {
      tab[i] = envelopper(verifiees[static_cast<size_t>(i)]);
      if (!tab[i]) {
        hs_liberer_liste(tab, i);
        return 0;
      }
    }
    *sortie_racines = tab;
    *sortie_nb = nb;
    return 1;
  } catch (const DivisionByZeroError &) {
    fixer_erreur("division par zero lors de la resolution de l'equation.");
    return 0;
  } catch (const std::exception &ex) {
    fixer_erreur(std::string("impossible de resoudre l'equation : ") + ex.what());
    return 0;
  }
}

int hs_resoudre_systeme(int nb_eq, const HSFormule *const *gauches, const HSFormule *const *droites,
                        int nb_vars, const HSFormule *const *vars,
                        HSFormule ***sortie_vals, int *sortie_statut) {
  effacer_erreur();
  if (!sortie_vals || !sortie_statut) {
    fixer_erreur("parametres de sortie manquants pour « resoudre equations ».");
    return 0;
  }
  *sortie_vals = nullptr;
  *sortie_statut = 0;
  if (nb_eq <= 0 || nb_eq > HS_MAX_EQUATIONS_SYS || !gauches || !droites) {
    fixer_erreur("« resoudre equations » attend entre 1 et 30 equations.");
    return 0;
  }
  if (nb_vars <= 0 || nb_vars > HS_MAX_INCONNUES_SYS || !vars) {
    fixer_erreur("« resoudre equations … pour » attend entre 1 et 20 inconnues.");
    return 0;
  }
  try {
    hs_demarrer_chrono();
    std::vector<RCP<const Basic>> vg, vd;
    vg.reserve(static_cast<size_t>(nb_eq));
    vd.reserve(static_cast<size_t>(nb_eq));
    for (int i = 0; i < nb_eq; i++) {
      if (!gauches[i] || !droites[i]) {
        fixer_erreur("equation nulle dans « resoudre equations ».");
        return 0;
      }
      vg.push_back(gauches[i]->expr);
      vd.push_back(droites[i]->expr);
    }

    std::vector<RCP<const Symbol>> vs;
    std::set<std::string> noms_vus;
    vs.reserve(static_cast<size_t>(nb_vars));
    for (int i = 0; i < nb_vars; i++) {
      if (!vars[i] || !is_a<Symbol>(*vars[i]->expr)) {
        fixer_erreur("« resoudre equations … pour » attend une liste de symboles (ex. [x, y]).");
        return 0;
      }
      auto s = rcp_static_cast<const Symbol>(vars[i]->expr);
      if (!noms_vus.insert(s->get_name()).second) {
        fixer_erreur("le symbole « " + s->get_name() + " » apparait deux fois dans « resoudre equations … pour ».");
        return 0;
      }
      vs.push_back(s);
    }

    std::vector<RCP<const Basic>> sol;
    std::string err;
    int st = resoudre_systeme_interne(vg, vd, vs, sol, err, 0);
    if (st < 0) {
      fixer_erreur(err);
      return 0;
    }
    if (st == 0) {
      *sortie_vals = nullptr;
      *sortie_statut = 0; /* Pas de solution unique -> rien */
      return 1;
    }

    HSFormule **tab = (HSFormule **)std::calloc(static_cast<size_t>(nb_vars), sizeof(HSFormule *));
    if (!tab) {
      fixer_erreur("memoire insuffisante pour la solution du systeme.");
      return 0;
    }
    for (int i = 0; i < nb_vars; i++) {
      tab[i] = envelopper(sol[static_cast<size_t>(i)]);
      if (!tab[i]) {
        hs_liberer_liste(tab, i);
        return 0;
      }
    }
    *sortie_vals = tab;
    *sortie_statut = 1;
    return 1;
  } catch (const DivisionByZeroError &) {
    fixer_erreur("division par zero lors de la resolution du systeme.");
    return 0;
  } catch (const std::exception &ex) {
    fixer_erreur(std::string("impossible de resoudre le systeme : ") + ex.what());
    return 0;
  }
}

} // extern "C"
`;
