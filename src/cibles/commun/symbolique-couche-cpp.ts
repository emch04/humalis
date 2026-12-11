/**
 * Couche C++17 sous licence MIT au-dessus de SymEngine 0.15.0 (boostmp, zéro LGPL) :
 * - Étape Y3 : arithmétique polynomiale exacte sur Z[x]/Q[x], PGCD polynomial,
 *   décomposition sans carré de Yun, factorisation exacte univariée (racines rationnelles,
 *   Ferrari degré 4, substitution x^k, Kronecker degrés 5–6), multivariée homogène,
 *   mise en facteur commun, identités remarquables, regroupement, et simplification
 *   algébrique / rationnelle / trigonométrique / exp-ln.
 */
export const HUMALIS_SYMBOLIQUE_COUCHE_CPP = String.raw`
/* ═══════════════════════════════════════════════════════════════════════════
 * Couche C++17 MIT : polynômes exacts Z[x]/Q[x], simplification, factorisation
 * ═══════════════════════════════════════════════════════════════════════════ */

namespace {

constexpr int HS_MAX_DEGRE_POLY = 60;

/* ─── Utilitaires entiers exacts (boost::multiprecision::cpp_int) ───────── */

integer_class hs_iabs(const integer_class &a) {
  return a < 0 ? -a : a;
}

integer_class hs_igcd(integer_class a, integer_class b) {
  a = hs_iabs(a);
  b = hs_iabs(b);
  while (b != 0) {
    integer_class r = a % b;
    a = std::move(b);
    b = std::move(r);
  }
  return a;
}

integer_class hs_ilcm(const integer_class &a, const integer_class &b) {
  if (a == 0 || b == 0) return integer_class(0);
  return hs_iabs((a / hs_igcd(a, b)) * b);
}

bool hs_isqrt_exact(const integer_class &n, integer_class &racine) {
  if (n < 0) return false;
  if (n == 0) { racine = 0; return true; }
  if (n == 1) { racine = 1; return true; }
  /* Methode de Newton entiere */
  std::string s = n.str();
  std::string init_s = "1" + std::string((s.size() + 1) / 2, '0');
  integer_class x(init_s);
  for (;;) {
    integer_class nx = (x + n / x) / 2;
    if (nx >= x) break;
    x = nx;
  }
  while (x * x > n) x -= 1;
  while ((x + 1) * (x + 1) <= n) x += 1;
  if (x * x == n) {
    racine = x;
    return true;
  }
  return false;
}

bool hs_en_int64(const integer_class &v, long long &out) {
  if (v > integer_class(9000000000000000000LL) || v < integer_class(-9000000000000000000LL)) {
    return false;
  }
  out = std::stoll(v.str());
  return true;
}

/* Liste bornee des diviseurs positifs d'un entier |n| <= 10^9 (au plus max_divs). */
std::vector<long long> hs_diviseurs_bornes(const integer_class &val, size_t max_divs = 256) {
  integer_class a = hs_iabs(val);
  long long n = 0;
  if (a == 0 || !hs_en_int64(a, n) || n > 1000000000LL) return {};
  std::vector<std::pair<long long, int>> facteurs;
  long long tmp = n;
  for (long long p = 2; p * p <= tmp; p += (p == 2 ? 1 : 2)) {
    if (tmp % p == 0) {
      int e = 0;
      while (tmp % p == 0) { tmp /= p; e++; }
      facteurs.push_back({p, e});
    }
  }
  if (tmp > 1) facteurs.push_back({tmp, 1});

  std::vector<long long> divs = {1};
  for (const auto &pe : facteurs) {
    size_t cur = divs.size();
    long long pk = 1;
    for (int e = 1; e <= pe.second; e++) {
      pk *= pe.first;
      for (size_t i = 0; i < cur; i++) {
        divs.push_back(divs[i] * pk);
        if (divs.size() > max_divs) return {};
      }
    }
  }
  std::sort(divs.begin(), divs.end());
  return divs;
}

/* ─── Polynome univarie exact sur Z[x] ──────────────────────────────────── */

struct PolyZ {
  std::vector<integer_class> c; /* c[k] = coeff de x^k */

  void normaliser() {
    while (!c.empty() && c.back() == 0) c.pop_back();
  }

  bool est_nul() const { return c.empty(); }
  int degre() const { return static_cast<int>(c.size()) - 1; }
  const integer_class &lc() const { return c.back(); }

  bool operator==(const PolyZ &o) const { return c == o.c; }
  bool operator!=(const PolyZ &o) const { return c != o.c; }
};

PolyZ poly_const(const integer_class &v) {
  PolyZ p;
  if (v != 0) p.c.push_back(v);
  return p;
}

PolyZ poly_add(const PolyZ &a, const PolyZ &b) {
  PolyZ r;
  size_t n = std::max(a.c.size(), b.c.size());
  r.c.resize(n, integer_class(0));
  for (size_t i = 0; i < a.c.size(); i++) r.c[i] += a.c[i];
  for (size_t i = 0; i < b.c.size(); i++) r.c[i] += b.c[i];
  r.normaliser();
  return r;
}

PolyZ poly_sub(const PolyZ &a, const PolyZ &b) {
  PolyZ r;
  size_t n = std::max(a.c.size(), b.c.size());
  r.c.resize(n, integer_class(0));
  for (size_t i = 0; i < a.c.size(); i++) r.c[i] += a.c[i];
  for (size_t i = 0; i < b.c.size(); i++) r.c[i] -= b.c[i];
  r.normaliser();
  return r;
}

PolyZ poly_mul(const PolyZ &a, const PolyZ &b) {
  if (a.est_nul() || b.est_nul()) return {};
  PolyZ r;
  r.c.assign(a.c.size() + b.c.size() - 1, integer_class(0));
  for (size_t i = 0; i < a.c.size(); i++) {
    if (a.c[i] == 0) continue;
    for (size_t j = 0; j < b.c.size(); j++) {
      r.c[i + j] += a.c[i] * b.c[j];
    }
  }
  r.normaliser();
  return r;
}

PolyZ poly_scale(const PolyZ &a, const integer_class &k) {
  if (k == 0 || a.est_nul()) return {};
  PolyZ r = a;
  for (auto &x : r.c) x *= k;
  return r;
}

PolyZ poly_diff(const PolyZ &a) {
  if (a.degre() <= 0) return {};
  PolyZ r;
  r.c.resize(a.c.size() - 1);
  for (size_t i = 1; i < a.c.size(); i++) {
    r.c[i - 1] = a.c[i] * integer_class(static_cast<long long>(i));
  }
  r.normaliser();
  return r;
}

integer_class poly_content(const PolyZ &p) {
  integer_class g(0);
  for (const auto &v : p.c) {
    if (v != 0) {
      g = (g == 0) ? hs_iabs(v) : hs_igcd(g, v);
      if (g == 1) break;
    }
  }
  return g;
}

/* Rend la partie primitive a coefficient dominant > 0 ; signe_out vaut +1 ou -1. */
PolyZ poly_primitive(const PolyZ &p, int *signe_out = nullptr) {
  if (p.est_nul()) {
    if (signe_out) *signe_out = 1;
    return {};
  }
  int s = (p.lc() < 0) ? -1 : 1;
  if (signe_out) *signe_out = s;
  integer_class g = poly_content(p);
  if (g == 0) return {};
  PolyZ r = p;
  for (auto &v : r.c) {
    v /= g;
    if (s < 0) v = -v;
  }
  r.normaliser();
  return r;
}

/* Division exacte A / B dans Z[x] : renvoie true ssi le reste est nul et chaque division exacte. */
bool poly_div_exact(const PolyZ &a, const PolyZ &b, PolyZ &q) {
  q.c.clear();
  if (b.est_nul()) return false;
  if (a.est_nul()) return true;
  int da = a.degre();
  int db = b.degre();
  if (da < db) return false;
  PolyZ rem = a;
  q.c.assign(static_cast<size_t>(da - db + 1), integer_class(0));
  const integer_class &lb = b.lc();
  for (int i = da - db; i >= 0; i--) {
    if (rem.degre() < i + db) continue;
    const integer_class &coef = rem.c[static_cast<size_t>(i + db)];
    if (coef % lb != 0) return false;
    integer_class qi = coef / lb;
    q.c[static_cast<size_t>(i)] = qi;
    for (int j = 0; j <= db; j++) {
      rem.c[static_cast<size_t>(i + j)] -= qi * b.c[static_cast<size_t>(j)];
    }
    rem.normaliser();
  }
  if (!rem.est_nul()) return false;
  q.normaliser();
  return true;
}

/* Pseudo-reste de A par B dans Z[x] : lc(B)^(da-db+1) * A = Q * B + R. */
PolyZ poly_pseudo_rem(const PolyZ &a, const PolyZ &b) {
  if (b.est_nul()) return {};
  int da = a.degre();
  int db = b.degre();
  if (da < db) return a;
  PolyZ rem = a;
  const integer_class &lb = b.lc();
  for (int i = da - db; i >= 0; i--) {
    if (rem.degre() == i + db) {
      integer_class lead = rem.c[static_cast<size_t>(i + db)];
      for (auto &v : rem.c) v *= lb;
      for (int j = 0; j <= db; j++) {
        rem.c[static_cast<size_t>(i + j)] -= lead * b.c[static_cast<size_t>(j)];
      }
      rem.normaliser();
    } else {
      for (auto &v : rem.c) v *= lb;
    }
  }
  return rem;
}

/* PGCD primitif (lc > 0) de A et B dans Z[x]. */
PolyZ poly_gcd(PolyZ a, PolyZ b) {
  if (a.est_nul()) return poly_primitive(b);
  if (b.est_nul()) return poly_primitive(a);
  a = poly_primitive(a);
  b = poly_primitive(b);
  if (a.degre() < b.degre()) std::swap(a, b);
  while (!b.est_nul()) {
    if (b.degre() == 0) return poly_const(integer_class(1));
    PolyZ r = poly_pseudo_rem(a, b);
    if (r.est_nul()) return poly_primitive(b);
    a = std::move(b);
    b = poly_primitive(r);
  }
  return poly_primitive(a);
}

/* Evaluation homogene q^d * P(p / q) exacte par Horner. */
integer_class poly_eval_homog(const PolyZ &P, const integer_class &p, const integer_class &q) {
  if (P.est_nul()) return integer_class(0);
  int d = P.degre();
  integer_class acc = P.c[static_cast<size_t>(d)];
  integer_class qpow(1);
  for (int i = d - 1; i >= 0; i--) {
    qpow *= q;
    acc = acc * p + P.c[static_cast<size_t>(i)] * qpow;
  }
  return acc;
}

integer_class poly_eval_int(const PolyZ &P, const integer_class &x) {
  return poly_eval_homog(P, x, integer_class(1));
}

/* Decomposition sans carre (algorithme de Yun / classique) sur P primitif (deg >= 1). */
std::vector<std::pair<PolyZ, int>> poly_squarefree(const PolyZ &P_in) {
  std::vector<std::pair<PolyZ, int>> res;
  PolyZ P = poly_primitive(P_in);
  if (P.degre() <= 0) return res;
  PolyZ dP = poly_diff(P);
  PolyZ G = poly_gcd(P, dP);
  PolyZ W;
  if (!poly_div_exact(P, G, W)) {
    res.push_back({P, 1});
    return res;
  }
  int k = 1;
  while (W.degre() > 0) {
    PolyZ Y = poly_gcd(W, G);
    PolyZ Z;
    if (!poly_div_exact(W, Y, Z)) break;
    Z = poly_primitive(Z);
    if (Z.degre() > 0) res.push_back({Z, k});
    PolyZ nextG;
    if (!poly_div_exact(G, Y, nextG)) break;
    W = poly_primitive(Y);
    G = poly_primitive(nextG);
    k++;
  }
  return res;
}

/* Extrait les facteurs lineaires rationnels d'un polynome primitif sans carre F. */
void extraire_facteurs_lineaires(PolyZ &F, std::vector<PolyZ> &facteurs) {
  /* Facteur x */
  while (!F.est_nul() && F.c[0] == 0) {
    PolyZ xpoly;
    xpoly.c = {integer_class(0), integer_class(1)};
    facteurs.push_back(xpoly);
    F.c.erase(F.c.begin());
  }
  while (F.degre() >= 2) {
    auto ps = hs_diviseurs_bornes(F.c[0]);
    auto qs = hs_diviseurs_bornes(F.lc());
    if (ps.empty() || qs.empty()) break;
    bool trouve = false;
    for (long long q : qs) {
      for (long long p : ps) {
        if (hs_igcd(integer_class(p), integer_class(q)) != 1) continue;
        for (int s : {1, -1}) {
          integer_class sp = integer_class(s) * integer_class(p);
          if (poly_eval_homog(F, sp, integer_class(q)) == 0) {
            /* Facteur primitif (q*x - sp) */
            PolyZ lin;
            lin.c = {-sp, integer_class(q)};
            lin = poly_primitive(lin);
            PolyZ quot;
            if (poly_div_exact(F, lin, quot)) {
              facteurs.push_back(lin);
              F = poly_primitive(quot);
              trouve = true;
              break;
            }
          }
        }
        if (trouve) break;
      }
      if (trouve) break;
    }
    if (!trouve) break;
  }
}

/* Substitue t = alpha*x + beta dans un polynome a coefficients rationnels (num_i / den_i) et renvoie sa partie primitive Z[x]. */
PolyZ substituer_affine_primitif(const std::vector<integer_class> &nums, const std::vector<integer_class> &dens,
                                 const integer_class &alpha, const integer_class &beta) {
  integer_class L(1);
  for (const auto &d : dens) L = hs_ilcm(L, d);
  PolyZ lin;
  lin.c = {beta, alpha};
  PolyZ acc;
  PolyZ pow_lin = poly_const(integer_class(1));
  for (size_t i = 0; i < nums.size(); i++) {
    integer_class coeff = nums[i] * (L / dens[i]);
    acc = poly_add(acc, poly_scale(pow_lin, coeff));
    if (i + 1 < nums.size()) pow_lin = poly_mul(pow_lin, lin);
  }
  return poly_primitive(acc);
}

/* Factorise un polynome de degre 4 primitif sans racine rationnelle en deux quadratiques sur Z[x] si reductible. */
bool factoriser_deg4_sans_racine(const PolyZ &F, PolyZ &H1, PolyZ &H2) {
  if (F.degre() != 4) return false;
  const integer_class &a0 = F.c[0];
  const integer_class &a1 = F.c[1];
  const integer_class &a2 = F.c[2];
  const integer_class &a3 = F.c[3];
  const integer_class &a4 = F.c[4];

  /* Depressed quartic G(t) = t^4 + p*t^2 + q*t + r avec t = alpha*x + beta */
  integer_class alpha, beta, p, q, r;
  if (a4 == 1 && a3 == 0) {
    alpha = 1; beta = 0;
    p = a2; q = a1; r = a0;
  } else {
    alpha = integer_class(4) * a4;
    beta = a3;
    p = integer_class(16) * a4 * a2 - integer_class(6) * a3 * a3;
    q = integer_class(64) * a4 * a4 * a1 - integer_class(32) * a4 * a3 * a2 + integer_class(8) * a3 * a3 * a3;
    r = integer_class(256) * a4 * a4 * a4 * a0
        - integer_class(64) * a4 * a4 * a3 * a1
        + integer_class(16) * a4 * a3 * a3 * a2
        - integer_class(3) * a3 * a3 * a3 * a3;
  }

  auto tester_facteur_t = [&](const std::vector<integer_class> &nums, const std::vector<integer_class> &dens) -> bool {
    PolyZ cand = substituer_affine_primitif(nums, dens, alpha, beta);
    if (cand.degre() != 2) return false;
    PolyZ quot;
    if (poly_div_exact(F, cand, quot)) {
      H1 = cand;
      H2 = poly_primitive(quot);
      return true;
    }
    return false;
  };

  if (q == 0) {
    /* Cas bicarre : t^4 + p*t^2 + r */
    integer_class disc = p * p - integer_class(4) * r;
    integer_class s;
    if (hs_isqrt_exact(disc, s)) {
      /* (t^2 + (p + s)/2) */
      if (tester_facteur_t({p + s, integer_class(0), integer_class(2)}, {integer_class(2), integer_class(1), integer_class(2)})) {
        return true;
      }
    }
    /* Cas Sophie Germain / x^4 + x^2 + 1 : r = s^2 et 2*s - p = u^2 */
    if (hs_isqrt_exact(r, s) && s > 0) {
      integer_class u;
      if (hs_isqrt_exact(integer_class(2) * s - p, u) && u > 0) {
        if (tester_facteur_t({s, u, integer_class(1)}, {integer_class(1), integer_class(1), integer_class(1)})) {
          return true;
        }
      }
    }
    return false;
  }

  /* Resolvante cubique : R(z) = z^3 + 2*p*z^2 + (p^2 - 4*r)*z - q^2 = 0 */
  PolyZ R;
  R.c = {-(q * q), p * p - integer_class(4) * r, integer_class(2) * p, integer_class(1)};
  R.normaliser();
  auto divs = hs_diviseurs_bornes(R.c[0], 512);
  for (long long d : divs) {
    integer_class z(d); /* z > 0 car z = u^2 */
    if (poly_eval_int(R, z) != 0) continue;
    integer_class u;
    if (!hs_isqrt_exact(z, u) || u == 0) continue;
    /* v = (p + z - q/u) / 2 = ((p + z)*u - q) / (2*u) */
    integer_class v_num = (p + z) * u - q;
    integer_class v_den = integer_class(2) * u;
    if (tester_facteur_t({v_num, u, integer_class(1)}, {v_den, integer_class(1), integer_class(1)})) {
      return true;
    }
  }
  return false;
}

/* Methode de Kronecker bornee : cherche un facteur quadratique sur Z[x] pour degre 5 ou 6. */
bool factoriser_kronecker_quad(const PolyZ &F, PolyZ &H1, PolyZ &H2) {
  int d = F.degre();
  if (d < 5 || d > 6) return false;
  integer_class v0 = poly_eval_int(F, integer_class(0));
  integer_class v1 = poly_eval_int(F, integer_class(1));
  integer_class vm1 = poly_eval_int(F, integer_class(-1));
  if (v0 == 0 || v1 == 0 || vm1 == 0) return false;
  auto d0 = hs_diviseurs_bornes(v0, 64);
  auto d1 = hs_diviseurs_bornes(v1, 64);
  auto dm1 = hs_diviseurs_bornes(vm1, 64);
  if (d0.empty() || d1.empty() || dm1.empty()) return false;
  const integer_class &lc = F.lc();

  for (long long c_abs : d0) {
    for (int sc : {1, -1}) {
      long long c = sc * c_abs;
      for (long long y1_abs : d1) {
        for (int s1 : {1, -1}) {
          long long y1 = s1 * y1_abs;
          for (long long ym1_abs : dm1) {
            for (int sm1 : {1, -1}) {
              long long ym1 = sm1 * ym1_abs;
              if (((y1 + ym1) & 1LL) != 0) continue;
              long long a = (y1 + ym1) / 2 - c;
              if (a <= 0) continue;
              if (lc % integer_class(a) != 0) continue;
              long long b = (y1 - ym1) / 2;
              PolyZ cand;
              cand.c = {integer_class(c), integer_class(b), integer_class(a)};
              cand = poly_primitive(cand);
              if (cand.degre() != 2) continue;
              PolyZ quot;
              if (poly_div_exact(F, cand, quot)) {
                H1 = cand;
                H2 = poly_primitive(quot);
                return true;
              }
            }
          }
        }
      }
    }
  }
  return false;
}

/* Factorisation complete d'un polynome primitif sans carre F sur Z[x]. */
void factoriser_sans_carre_Z(PolyZ F, std::vector<PolyZ> &sortie) {
  F = poly_primitive(F);
  if (F.degre() <= 0) return;
  if (F.degre() == 1) { sortie.push_back(F); return; }

  extraire_facteurs_lineaires(F, sortie);
  if (F.degre() <= 0) return;
  if (F.degre() <= 3) { sortie.push_back(F); return; }

  /* Substitution de puissance : P(x) = Q(x^m) pour m = 3 ou 2 */
  for (int m : {3, 2}) {
    if (F.degre() >= 2 * m && F.degre() % m == 0) {
      bool ok = true;
      for (size_t i = 0; i < F.c.size(); i++) {
        if (i % static_cast<size_t>(m) != 0 && F.c[i] != 0) { ok = false; break; }
      }
      if (ok) {
        PolyZ Q;
        Q.c.resize(F.c.size() / static_cast<size_t>(m) + 1);
        for (size_t i = 0; i < F.c.size(); i += static_cast<size_t>(m)) {
          Q.c[i / static_cast<size_t>(m)] = F.c[i];
        }
        Q.normaliser();
        std::vector<PolyZ> sub_facs;
        factoriser_sans_carre_Z(Q, sub_facs);
        if (sub_facs.size() > 1) {
          for (const auto &sf : sub_facs) {
            PolyZ lifted;
            lifted.c.assign(static_cast<size_t>(sf.degre() * m + 1), integer_class(0));
            for (size_t i = 0; i < sf.c.size(); i++) lifted.c[i * static_cast<size_t>(m)] = sf.c[i];
            lifted.normaliser();
            factoriser_sans_carre_Z(lifted, sortie);
          }
          return;
        }
      }
    }
  }

  if (F.degre() == 4) {
    PolyZ h1, h2;
    if (factoriser_deg4_sans_racine(F, h1, h2)) {
      factoriser_sans_carre_Z(h1, sortie);
      factoriser_sans_carre_Z(h2, sortie);
      return;
    }
    sortie.push_back(F);
    return;
  }

  if (F.degre() == 5 || F.degre() == 6) {
    PolyZ h1, h2;
    if (factoriser_kronecker_quad(F, h1, h2)) {
      factoriser_sans_carre_Z(h1, sortie);
      factoriser_sans_carre_Z(h2, sortie);
      return;
    }
  }

  sortie.push_back(F);
}

struct FacteurMult {
  PolyZ poly;
  int mult;
};

struct FactorisationZ {
  integer_class contenu; /* avec signe */
  std::vector<FacteurMult> facteurs;
};

bool poly_less(const PolyZ &a, const PolyZ &b) {
  if (a.degre() != b.degre()) return a.degre() < b.degre();
  for (int i = a.degre(); i >= 0; i--) {
    if (a.c[static_cast<size_t>(i)] != b.c[static_cast<size_t>(i)]) {
      return a.c[static_cast<size_t>(i)] < b.c[static_cast<size_t>(i)];
    }
  }
  return false;
}

FactorisationZ factoriser_poly_Z(const PolyZ &P) {
  FactorisationZ res;
  if (P.est_nul()) { res.contenu = 0; return res; }
  int signe = 1;
  integer_class cont = poly_content(P);
  PolyZ prim = poly_primitive(P, &signe);
  res.contenu = signe < 0 ? -cont : cont;
  if (prim.degre() <= 0) return res;

  auto sf = poly_squarefree(prim);
  std::vector<FacteurMult> bruts;
  for (const auto &item : sf) {
    std::vector<PolyZ> irr;
    factoriser_sans_carre_Z(item.first, irr);
    for (const auto &f : irr) {
      bruts.push_back({poly_primitive(f), item.second});
    }
  }
  std::sort(bruts.begin(), bruts.end(), [](const FacteurMult &a, const FacteurMult &b) {
    return poly_less(a.poly, b.poly);
  });
  for (const auto &fm : bruts) {
    if (!res.facteurs.empty() && res.facteurs.back().poly == fm.poly) {
      res.facteurs.back().mult += fm.mult;
    } else {
      res.facteurs.push_back(fm);
    }
  }
  return res;
}

/* ─── Conversion Basic <-> PolyZ (sur Q) par rapport a un atome var ─────── */

bool est_rationnel_exact(const RCP<const Basic> &e, integer_class &num, integer_class &den) {
  if (is_a<Integer>(*e)) {
    num = down_cast<const Integer &>(*e).as_integer_class();
    den = 1;
    return true;
  }
  if (is_a<Rational>(*e)) {
    const auto &r = down_cast<const Rational &>(*e).as_rational_class();
    num = get_num(r);
    den = get_den(r);
    return true;
  }
  return false;
}

bool extraire_monome_univarie(const RCP<const Basic> &terme, const RCP<const Basic> &var,
                              integer_class &num, integer_class &den, int &deg) {
  num = 1; den = 1; deg = 0;
  if (est_rationnel_exact(terme, num, den)) return true;
  if (eq(*terme, *var)) { deg = 1; return true; }
  if (is_a<Pow>(*terme)) {
    const auto &pw = down_cast<const Pow &>(*terme);
    if (eq(*pw.get_base(), *var) && is_a<Integer>(*pw.get_exp())) {
      long long e = 0;
      if (!hs_en_int64(down_cast<const Integer &>(*pw.get_exp()).as_integer_class(), e)) return false;
      if (e < 0 || e > HS_MAX_DEGRE_POLY) return false;
      deg = static_cast<int>(e);
      return true;
    }
    return false;
  }
  if (is_a<Mul>(*terme)) {
    const auto &m = down_cast<const Mul &>(*terme);
    if (!est_rationnel_exact(m.get_coef(), num, den)) return false;
    for (const auto &kv : m.get_dict()) {
      if (!eq(*kv.first, *var)) return false;
      if (!is_a<Integer>(*kv.second)) return false;
      long long e = 0;
      if (!hs_en_int64(down_cast<const Integer &>(*kv.second).as_integer_class(), e)) return false;
      if (e < 0 || e > HS_MAX_DEGRE_POLY) return false;
      deg += static_cast<int>(e);
      if (deg > HS_MAX_DEGRE_POLY) return false;
    }
    return true;
  }
  return false;
}

struct PolyQExtrait {
  PolyZ poly;          /* expr == (1 / den_commun) * poly(var) */
  integer_class den;   /* > 0 */
};

bool extraire_poly_univarie(const RCP<const Basic> &expr_dev, const RCP<const Basic> &var, PolyQExtrait &out) {
  std::vector<RCP<const Basic>> termes;
  if (is_a<Add>(*expr_dev)) {
    termes = expr_dev->get_args();
  } else {
    termes.push_back(expr_dev);
  }
  int max_deg = 0;
  std::vector<std::tuple<int, integer_class, integer_class>> monomes;
  integer_class lcm_den(1);
  for (const auto &t : termes) {
    integer_class n, d;
    int deg = 0;
    if (!extraire_monome_univarie(t, var, n, d, deg)) return false;
    if (deg > max_deg) max_deg = deg;
    lcm_den = hs_ilcm(lcm_den, d);
    monomes.emplace_back(deg, n, d);
  }
  out.poly.c.assign(static_cast<size_t>(max_deg + 1), integer_class(0));
  for (const auto &m : monomes) {
    int deg = std::get<0>(m);
    const integer_class &n = std::get<1>(m);
    const integer_class &d = std::get<2>(m);
    out.poly.c[static_cast<size_t>(deg)] += n * (lcm_den / d);
  }
  out.poly.normaliser();
  out.den = lcm_den;
  return true;
}

RCP<const Basic> poly_Z_vers_basic(const PolyZ &P, const RCP<const Basic> &var) {
  if (P.est_nul()) return zero;
  vec_basic termes;
  for (size_t i = 0; i < P.c.size(); i++) {
    if (P.c[i] == 0) continue;
    RCP<const Basic> ci = integer(P.c[i]);
    if (i == 0) termes.push_back(ci);
    else if (i == 1) termes.push_back(mul(ci, var));
    else termes.push_back(mul(ci, pow(var, integer(static_cast<long long>(i)))));
  }
  return add(termes);
}

RCP<const Basic> factorisation_vers_basic(const FactorisationZ &fac, const integer_class &den_in, const RCP<const Basic> &var) {
  if (fac.contenu == 0) return zero;
  RCP<const Basic> coeff = Rational::from_two_ints(*integer(fac.contenu), *integer(den_in));
  if (fac.facteurs.empty()) return coeff;
  vec_basic prods;
  if (!eq(*coeff, *one)) prods.push_back(coeff);
  for (const auto &fm : fac.facteurs) {
    RCP<const Basic> fb = poly_Z_vers_basic(fm.poly, var);
    if (fm.mult == 1) prods.push_back(fb);
    else prods.push_back(pow(fb, integer(fm.mult)));
  }
  if (prods.empty()) return one;
  if (prods.size() == 1) return prods[0];
  return mul(prods);
}

/* ─── Verification interne d'equivalence (sans ecraser g_derniere_erreur) ─ */

bool est_equivalente_interne(const RCP<const Basic> &a, const RCP<const Basic> &b) {
  try {
    if (eq(*a, *b)) return true;
    NormaliseurExpLn norm;
    auto diff = sub(norm.appliquer(a), norm.appliquer(b));
    if (eq(*diff, *zero)) return true;
    std::string raison;
    if (!verifier_developpement_sur(diff, raison)) return false;
    auto de = expand(diff);
    if (eq(*de, *zero)) return true;
    RCP<const Basic> num, den;
    as_numer_denom(de, outArg(num), outArg(den));
    if (verifier_developpement_sur(num, raison) && eq(*expand(num), *zero)) return true;
    auto simp = simplify(de);
    if (eq(*simp, *zero)) return true;
    ReecrivainTrigo rt;
    auto trig = rt.appliquer(simp);
    if (rt.a_trigo && compter_noeuds(trig, HS_MAX_NOEUDS) <= HS_MAX_NOEUDS) {
      as_numer_denom(trig, outArg(num), outArg(den));
      if (verifier_developpement_sur(num, raison) && eq(*expand(num), *zero)) return true;
    }
    return false;
  } catch (...) {
    return false;
  }
}

/* ─── Passes de simplification : exp, trigo, fractions rationnelles ─────── */

/* Fusionne exp(a)*exp(b) -> exp(a+b) et normalise exp/ln exacts. */
class NormaliseurExpComplet : public BaseVisitor<NormaliseurExpComplet> {
public:
  RCP<const Basic> res;

  RCP<const Basic> appliquer(const RCP<const Basic> &x) {
    x->accept(*this);
    return res;
  }

  void bvisit(const Pow &x) {
    auto b = appliquer(x.get_base());
    auto e = appliquer(x.get_exp());
    if (eq(*b, *E)) {
      if (eq(*e, *zero)) { res = one; return; }
      if (is_a<Log>(*e)) { res = down_cast<const Log &>(*e).get_arg(); return; }
      if (is_a<Mul>(*e)) {
        const auto &m = down_cast<const Mul &>(*e);
        RCP<const Basic> log_arg;
        vec_basic autres;
        if (!eq(*m.get_coef(), *one)) autres.push_back(m.get_coef());
        int nb_log = 0;
        for (const auto &kv : m.get_dict()) {
          if (is_a<Log>(*kv.first) && eq(*kv.second, *one) && nb_log == 0) {
            log_arg = down_cast<const Log &>(*kv.first).get_arg();
            nb_log++;
          } else {
            autres.push_back(eq(*kv.second, *one) ? kv.first : pow(kv.first, kv.second));
          }
        }
        if (nb_log == 1) {
          auto expo = autres.empty() ? RCP<const Basic>(one) : mul(autres);
          res = pow(log_arg, expo);
          return;
        }
      }
    }
    if ((eq(*e, *rational(1, 2)) || eq(*e, *rational(-1, 2))) && is_a<Integer>(*b)) {
      integer_class n = down_cast<const Integer &>(*b).as_integer_class();
      if (n > 1 && n <= integer_class(1000000000000LL)) {
        long long nv = std::stoll(n.str());
        long long k = 1;
        long long r = nv;
        for (long long p = 2; p * p <= r && p <= 1000000LL; p += (p == 2 ? 1 : 2)) {
          while (r % (p * p) == 0) { r /= (p * p); k *= p; }
        }
        if (k > 1) {
          RCP<const Basic> sq = (r == 1) ? RCP<const Basic>(integer(k)) : mul(integer(k), sqrt(integer(r)));
          res = eq(*e, *rational(1, 2)) ? sq : div(one, sq);
          return;
        }
      }
    }
    res = pow(b, e);
  }

  void bvisit(const Log &x) {
    auto a = appliquer(x.get_arg());
    if (eq(*a, *one)) { res = zero; return; }
    if (eq(*a, *E)) { res = one; return; }
    if (is_a<Pow>(*a)) {
      const auto &pw = down_cast<const Pow &>(*a);
      if (eq(*pw.get_base(), *E)) { res = pw.get_exp(); return; }
    }
    res = log(a);
  }

  void bvisit(const Mul &x) {
    vec_basic autres;
    vec_basic exps_e;
    if (!eq(*x.get_coef(), *one)) autres.push_back(x.get_coef());
    for (const auto &kv : x.get_dict()) {
      auto b = appliquer(kv.first);
      auto e = appliquer(kv.second);
      if (eq(*b, *E)) {
        exps_e.push_back(e);
      } else if (is_a<Pow>(*b) && eq(*down_cast<const Pow &>(*b).get_base(), *E)) {
        exps_e.push_back(mul(down_cast<const Pow &>(*b).get_exp(), e));
      } else {
        autres.push_back(eq(*e, *one) ? b : pow(b, e));
      }
    }
    if (!exps_e.empty()) {
      auto somme = add(exps_e);
      if (!eq(*somme, *zero)) {
        autres.push_back(appliquer(pow(E, somme)));
      }
    }
    if (autres.empty()) res = one;
    else if (autres.size() == 1) res = autres[0];
    else res = mul(autres);
  }

  void bvisit(const Add &x) {
    vec_basic args;
    for (const auto &a : x.get_args()) args.push_back(appliquer(a));
    res = add(args);
  }

  void bvisit(const Sin &x) { res = sin(appliquer(x.get_arg())); }
  void bvisit(const Cos &x) { res = cos(appliquer(x.get_arg())); }
  void bvisit(const Tan &x) { res = tan(appliquer(x.get_arg())); }
  void bvisit(const Abs &x) { res = abs(appliquer(x.get_arg())); }
  void bvisit(const Basic &x) { res = x.rcp_from_this(); }
};

/* Simplification trigonometrique exacte sur Mul et Add :
 * - tan(u)*cos(u) -> sin(u)
 * - sin(u)/cos(u) -> tan(u)
 * - k*M*sin(u)^2 + k*M*cos(u)^2 -> k*M
 * - k - k*cos(u)^2 -> k*sin(u)^2 ; k - k*sin(u)^2 -> k*cos(u)^2
 */
class SimplificateurTrigo : public BaseVisitor<SimplificateurTrigo> {
public:
  RCP<const Basic> res;

  RCP<const Basic> appliquer(const RCP<const Basic> &x) {
    x->accept(*this);
    return res;
  }

  static void decomposer_terme_mul(const RCP<const Basic> &t, RCP<const Number> &coef, map_basic_basic &facteurs) {
    coef = one;
    facteurs.clear();
    if (is_a_Number(*t)) {
      coef = rcp_static_cast<const Number>(t);
      return;
    }
    if (is_a<Mul>(*t)) {
      const auto &m = down_cast<const Mul &>(*t);
      coef = m.get_coef();
      facteurs = m.get_dict();
      return;
    }
    if (is_a<Pow>(*t)) {
      const auto &pw = down_cast<const Pow &>(*t);
      facteurs[pw.get_base()] = pw.get_exp();
      return;
    }
    facteurs[t] = one;
  }

  static RCP<const Basic> reconstruire_mul(const RCP<const Number> &coef, const map_basic_basic &facteurs) {
    vec_basic args;
    if (!eq(*coef, *one) || facteurs.empty()) args.push_back(coef);
    for (const auto &kv : facteurs) {
      if (eq(*kv.second, *zero)) continue;
      args.push_back(eq(*kv.second, *one) ? kv.first : pow(kv.first, kv.second));
    }
    if (args.empty()) return one;
    if (args.size() == 1) return args[0];
    return mul(args);
  }

  void bvisit(const Mul &x) {
    RCP<const Number> coef = x.get_coef();
    map_basic_basic d;
    for (const auto &kv : x.get_dict()) {
      auto b = appliquer(kv.first);
      auto e = appliquer(kv.second);
      Mul::dict_add_term_new(outArg(coef), d, e, b);
    }
    /* tan(u) * cos(u) -> sin(u) */
    bool modifie = true;
    while (modifie) {
      modifie = false;
      for (const auto &kv : d) {
        if (is_a<Tan>(*kv.first) && is_a<Integer>(*kv.second) && down_cast<const Integer &>(*kv.second).as_integer_class() > 0) {
          auto u = down_cast<const Tan &>(*kv.first).get_arg();
          auto cs = cos(u);
          auto itc = d.find(cs);
          if (itc != d.end() && is_a<Integer>(*itc->second) && down_cast<const Integer &>(*itc->second).as_integer_class() > 0) {
            integer_class k = std::min(
              down_cast<const Integer &>(*kv.second).as_integer_class(),
              down_cast<const Integer &>(*itc->second).as_integer_class()
            );
            RCP<const Basic> tn = kv.first;
            Mul::dict_add_term_new(outArg(coef), d, integer(-k), tn);
            Mul::dict_add_term_new(outArg(coef), d, integer(-k), cs);
            Mul::dict_add_term_new(outArg(coef), d, integer(k), sin(u));
            modifie = true;
            break;
          }
        }
        /* sin(u) * cos(u)^(-1) -> tan(u) */
        if (is_a<Sin>(*kv.first) && eq(*kv.second, *one)) {
          auto u = down_cast<const Sin &>(*kv.first).get_arg();
          auto cs = cos(u);
          auto itc = d.find(cs);
          if (itc != d.end() && eq(*itc->second, *minus_one)) {
            RCP<const Basic> sn = kv.first;
            Mul::dict_add_term_new(outArg(coef), d, minus_one, sn);
            Mul::dict_add_term_new(outArg(coef), d, one, cs);
            Mul::dict_add_term_new(outArg(coef), d, one, tan(u));
            modifie = true;
            break;
          }
        }
      }
    }
    res = Mul::from_dict(coef, std::move(d));
  }

  void bvisit(const Add &x) {
    vec_basic termes;
    for (const auto &a : x.get_args()) termes.push_back(appliquer(a));

    bool modifie = true;
    int garde = 0;
    while (modifie && garde++ < 32) {
      modifie = false;
      /* 1. k*M*sin(u)^2 + k*M*cos(u)^2 -> k*M */
      for (size_t i = 0; i < termes.size() && !modifie; i++) {
        RCP<const Number> ci; map_basic_basic di;
        decomposer_terme_mul(termes[i], ci, di);
        for (const auto &kv : di) {
          if (!is_a<Sin>(*kv.first) || !eq(*kv.second, *integer(2))) continue;
          auto u = down_cast<const Sin &>(*kv.first).get_arg();
          auto cs = cos(u);
          /* Construire le motif partenaire avec cos(u)^2 */
          map_basic_basic d_attendu = di;
          d_attendu.erase(kv.first);
          d_attendu[cs] = integer(2);
          for (size_t j = 0; j < termes.size(); j++) {
            if (j == i) continue;
            RCP<const Number> cj; map_basic_basic dj;
            decomposer_terme_mul(termes[j], cj, dj);
            if (!eq(*ci, *cj)) continue;
            if (dj.size() != d_attendu.size()) continue;
            bool idem = true;
            for (const auto &p : d_attendu) {
              auto it = dj.find(p.first);
              if (it == dj.end() || !eq(*it->second, *p.second)) { idem = false; break; }
            }
            if (idem) {
              map_basic_basic d_rest = di;
              d_rest.erase(kv.first);
              auto nouveau = reconstruire_mul(ci, d_rest);
              vec_basic suivants;
              for (size_t k = 0; k < termes.size(); k++) {
                if (k == i || k == j) continue;
                suivants.push_back(termes[k]);
              }
              suivants.push_back(nouveau);
              auto comb = add(suivants);
              termes = is_a<Add>(*comb) ? comb->get_args() : vec_basic{comb};
              modifie = true;
              break;
            }
          }
          if (modifie) break;
        }
      }
      if (modifie) continue;

      /* 2. k*M - k*M*cos(u)^2 -> k*M*sin(u)^2 et k*M - k*M*sin(u)^2 -> k*M*cos(u)^2 */
      for (size_t i = 0; i < termes.size() && !modifie; i++) {
        RCP<const Number> ci; map_basic_basic di;
        decomposer_terme_mul(termes[i], ci, di);
        for (const auto &kv : di) {
          bool est_sin = is_a<Sin>(*kv.first) && eq(*kv.second, *integer(2));
          bool est_cos = is_a<Cos>(*kv.first) && eq(*kv.second, *integer(2));
          if (!est_sin && !est_cos) continue;
          auto u = est_sin ? down_cast<const Sin &>(*kv.first).get_arg()
                           : down_cast<const Cos &>(*kv.first).get_arg();
          map_basic_basic d_sans = di;
          d_sans.erase(kv.first);
          RCP<const Number> neg_ci = rcp_static_cast<const Number>(neg(ci));
          for (size_t j = 0; j < termes.size(); j++) {
            if (j == i) continue;
            RCP<const Number> cj; map_basic_basic dj;
            decomposer_terme_mul(termes[j], cj, dj);
            if (!eq(*cj, *neg_ci)) continue;
            if (dj.size() != d_sans.size()) continue;
            bool idem = true;
            for (const auto &p : d_sans) {
              auto it = dj.find(p.first);
              if (it == dj.end() || !eq(*it->second, *p.second)) { idem = false; break; }
            }
            if (idem) {
              d_sans[est_sin ? RCP<const Basic>(cos(u)) : RCP<const Basic>(sin(u))] = integer(2);
              auto nouveau = reconstruire_mul(cj, d_sans);
              vec_basic suivants;
              for (size_t k = 0; k < termes.size(); k++) {
                if (k == i || k == j) continue;
                suivants.push_back(termes[k]);
              }
              suivants.push_back(nouveau);
              auto comb = add(suivants);
              termes = is_a<Add>(*comb) ? comb->get_args() : vec_basic{comb};
              modifie = true;
              break;
            }
          }
          if (modifie) break;
        }
      }
    }
    res = add(termes);
  }

  void bvisit(const Pow &x) { res = pow(appliquer(x.get_base()), appliquer(x.get_exp())); }
  void bvisit(const Sin &x) { res = sin(appliquer(x.get_arg())); }
  void bvisit(const Cos &x) { res = cos(appliquer(x.get_arg())); }
  void bvisit(const Tan &x) { res = tan(appliquer(x.get_arg())); }
  void bvisit(const Log &x) { res = log(appliquer(x.get_arg())); }
  void bvisit(const Abs &x) { res = abs(appliquer(x.get_arg())); }
  void bvisit(const Basic &x) { res = x.rcp_from_this(); }
};

/* Met une somme de fractions au meme denominateur (together). */
RCP<const Basic> mettre_meme_denom(const RCP<const Basic> &e) {
  if (is_a<Add>(*e)) {
    vec_basic nums, dens;
    bool a_denom = false;
    for (const auto &arg : e->get_args()) {
      auto t = mettre_meme_denom(arg);
      RCP<const Basic> n, d;
      as_numer_denom(t, outArg(n), outArg(d));
      if (!eq(*d, *one)) a_denom = true;
      nums.push_back(n);
      dens.push_back(d);
    }
    if (!a_denom) return e;
    RCP<const Basic> num_tot = nums[0];
    RCP<const Basic> den_tot = dens[0];
    for (size_t i = 1; i < nums.size(); i++) {
      if (eq(*den_tot, *dens[i])) {
        num_tot = add(num_tot, nums[i]);
      } else {
        num_tot = add(mul(num_tot, dens[i]), mul(nums[i], den_tot));
        den_tot = mul(den_tot, dens[i]);
      }
    }
    return div(num_tot, den_tot);
  }
  return e;
}

/* Declaration anticipee pour la reduction multivariee */
RCP<const Basic> factoriser_polynome_ou_expr(const RCP<const Basic> &e, bool *a_factorise);

/* Annule les facteurs communs entre num et den (univarie par PGCD exact, sinon par factorisation). */
RCP<const Basic> annuler_fraction(const RCP<const Basic> &e) {
  auto tog = mettre_meme_denom(e);
  RCP<const Basic> num, den;
  as_numer_denom(tog, outArg(num), outArg(den));
  if (eq(*den, *one)) return tog;

  std::string raison;
  if (!verifier_developpement_sur(num, raison) || !verifier_developpement_sur(den, raison)) {
    return e;
  }
  auto num_dev = expand(num);
  auto den_dev = expand(den);
  if (eq(*num_dev, *zero)) return zero;

  /* Cas 1 : univarie sur Q -> PGCD exact dans Z[x] */
  auto syms = free_symbols(*tog);
  if (syms.size() == 1) {
    auto x = *syms.begin();
    PolyQExtrait pn, pd;
    if (extraire_poly_univarie(num_dev, x, pn) && extraire_poly_univarie(den_dev, x, pd)) {
      if (!pd.poly.est_nul()) {
        /* (pn.poly / pn.den) / (pd.poly / pd.den) = (pd.den * pn.poly) / (pn.den * pd.poly) */
        PolyZ N = poly_scale(pn.poly, pd.den);
        PolyZ D = poly_scale(pd.poly, pn.den);
        integer_class cn = poly_content(N);
        integer_class cd = poly_content(D);
        integer_class g_num = hs_igcd(cn, cd);
        if (g_num > 1) {
          for (auto &v : N.c) v /= g_num;
          for (auto &v : D.c) v /= g_num;
        }
        int sD = 1;
        PolyZ G = poly_gcd(N, D);
        PolyZ N2, D2;
        if (G.degre() > 0 && poly_div_exact(N, G, N2) && poly_div_exact(D, G, D2)) {
          N = N2;
          D = D2;
        }
        if (D.lc() < 0) { sD = -1; }
        if (sD < 0) {
          for (auto &v : N.c) v = -v;
          for (auto &v : D.c) v = -v;
        }
        auto nb = poly_Z_vers_basic(N, x);
        auto db = poly_Z_vers_basic(D, x);
        return eq(*db, *one) ? nb : div(nb, db);
      }
    }
  }

  /* Cas 2 : multivarie ou symbolique general -> factoriser num et den et annuler facteurs identiques */
  bool fn_ok = false, fd_ok = false;
  auto nf = factoriser_polynome_ou_expr(num_dev, &fn_ok);
  auto df = factoriser_polynome_ou_expr(den_dev, &fd_ok);
  auto quot = div(nf, df);
  return quot;
}

/* ─── Factorisation generale (Y3) ───────────────────────────────────────── */

/* Met en facteur commun le PGCD des termes d'une somme (y compris multivarie, trigo, exp). */
RCP<const Basic> mettre_facteur_commun(const RCP<const Basic> &e, bool &trouve) {
  trouve = false;
  if (!is_a<Add>(*e)) return e;
  auto termes = e->get_args();
  if (termes.size() < 2) return e;

  struct TermeFact {
    integer_class num;
    integer_class den;
    std::map<RCP<const Basic>, integer_class, RCPBasicKeyLess> puiss;
    vec_basic autres; /* facteurs non-entiers ou exposants non-entiers positifs */
  };

  std::vector<TermeFact> liste;
  bool tous_neg = true;
  for (const auto &t : termes) {
    TermeFact tf;
    tf.num = 1; tf.den = 1;
    RCP<const Number> coef = one;
    map_basic_basic d;
    SimplificateurTrigo::decomposer_terme_mul(t, coef, d);
    if (!est_rationnel_exact(coef, tf.num, tf.den)) return e;
    if (tf.num > 0) tous_neg = false;
    for (const auto &kv : d) {
      if (is_a<Integer>(*kv.second) && down_cast<const Integer &>(*kv.second).as_integer_class() > 0) {
        tf.puiss[kv.first] = down_cast<const Integer &>(*kv.second).as_integer_class();
      } else {
        auto facteur_entier = eq(*kv.second, *one) ? kv.first : pow(kv.first, kv.second);
        tf.puiss[facteur_entier] += integer_class(1);
      }
    }
    liste.push_back(std::move(tf));
  }

  /* PGCD des numerateurs, PPCM des denominateurs */
  integer_class g_num = hs_iabs(liste[0].num);
  integer_class l_den = liste[0].den;
  for (size_t i = 1; i < liste.size(); i++) {
    g_num = hs_igcd(g_num, liste[i].num);
    l_den = hs_ilcm(l_den, liste[i].den);
  }
  if (tous_neg) g_num = -g_num;

  /* Bases communes avec exposant minimal > 0 */
  std::map<RCP<const Basic>, integer_class, RCPBasicKeyLess> commun = liste[0].puiss;
  for (size_t i = 1; i < liste.size() && !commun.empty(); i++) {
    for (auto it = commun.begin(); it != commun.end(); ) {
      auto jt = liste[i].puiss.find(it->first);
      if (jt == liste[i].puiss.end()) {
        it = commun.erase(it);
      } else {
        if (jt->second < it->second) it->second = jt->second;
        ++it;
      }
    }
  }

  bool a_coeff = (hs_iabs(g_num) > 1) || (l_den > 1) || tous_neg;
  if (!a_coeff && commun.empty()) return e;

  vec_basic facs_communs;
  RCP<const Basic> coeff_commun = Rational::from_two_ints(*integer(g_num), *integer(l_den));
  if (!eq(*coeff_commun, *one)) facs_communs.push_back(coeff_commun);
  for (const auto &kv : commun) {
    facs_communs.push_back(kv.second == 1 ? kv.first : pow(kv.first, integer(kv.second)));
  }

  vec_basic reste_termes;
  for (const auto &tf : liste) {
    /* coeff_terme / coeff_commun = (tf.num / tf.den) * (l_den / g_num) */
    integer_class rn = tf.num * (l_den / tf.den);
    integer_class rd = g_num;
    RCP<const Basic> rc = Rational::from_two_ints(*integer(rn), *integer(rd));
    vec_basic parts;
    if (!eq(*rc, *one)) parts.push_back(rc);
    for (const auto &kv : tf.puiss) {
      integer_class rem_e = kv.second;
      auto it = commun.find(kv.first);
      if (it != commun.end()) rem_e -= it->second;
      if (rem_e > 0) {
        parts.push_back(rem_e == 1 ? kv.first : pow(kv.first, integer(rem_e)));
      }
    }
    for (const auto &au : tf.autres) parts.push_back(au);
    if (parts.empty()) reste_termes.push_back(one);
    else if (parts.size() == 1) reste_termes.push_back(parts[0]);
    else reste_termes.push_back(mul(parts));
  }

  auto reste = add(reste_termes);
  trouve = true;
  /* Re-factoriser le reste si possible */
  bool sub_ok = false;
  auto reste_fac = factoriser_polynome_ou_expr(reste, &sub_ok);
  facs_communs.push_back(reste_fac);
  return mul(facs_communs);
}

/* Factorisation d'un polynome bivarie homogene en (x, y) via reduction univariee t = x/y. */
RCP<const Basic> factoriser_bivarie_homogene(const RCP<const Basic> &expr_dev, const RCP<const Basic> &x, const RCP<const Basic> &y, bool &ok) {
  ok = false;
  if (!is_a<Add>(*expr_dev)) return expr_dev;
  auto termes = expr_dev->get_args();
  int deg_tot = -1;
  for (const auto &t : termes) {
    RCP<const Number> c; map_basic_basic d;
    SimplificateurTrigo::decomposer_terme_mul(t, c, d);
    integer_class cn, cd;
    if (!est_rationnel_exact(c, cn, cd)) return expr_dev;
    int deg_t = 0;
    for (const auto &kv : d) {
      if (!eq(*kv.first, *x) && !eq(*kv.first, *y)) return expr_dev;
      if (!is_a<Integer>(*kv.second)) return expr_dev;
      long long e = 0;
      if (!hs_en_int64(down_cast<const Integer &>(*kv.second).as_integer_class(), e) || e < 0 || e > HS_MAX_DEGRE_POLY) return expr_dev;
      deg_t += static_cast<int>(e);
    }
    if (deg_tot < 0) deg_tot = deg_t;
    else if (deg_t != deg_tot) return expr_dev;
  }
  if (deg_tot < 2) return expr_dev;

  /* Substitue y = 1 -> polynome univarie en x */
  map_basic_basic m;
  m[y] = one;
  auto uni = expand(expr_dev->subs(m));
  PolyQExtrait pq;
  if (!extraire_poly_univarie(uni, x, pq) || pq.poly.degre() < 1) return expr_dev;

  auto fac = factoriser_poly_Z(pq.poly);
  int somme_deg = 0;
  for (const auto &fm : fac.facteurs) somme_deg += fm.poly.degre() * fm.mult;
  /* Facteur y^(deg_tot - somme_deg) si manquant */
  int y_pow = deg_tot - somme_deg;
  if (y_pow < 0) return expr_dev;
  if (fac.facteurs.size() == 1 && fac.facteurs[0].mult == 1 && y_pow == 0) return expr_dev;

  vec_basic prods;
  RCP<const Basic> coeff = Rational::from_two_ints(*integer(fac.contenu), *integer(pq.den));
  if (!eq(*coeff, *one)) prods.push_back(coeff);
  if (y_pow == 1) prods.push_back(y);
  else if (y_pow > 1) prods.push_back(pow(y, integer(y_pow)));
  for (const auto &fm : fac.facteurs) {
    int df = fm.poly.degre();
    vec_basic h_termes;
    for (int i = 0; i <= df; i++) {
      if (fm.poly.c[static_cast<size_t>(i)] == 0) continue;
      vec_basic mparts;
      if (fm.poly.c[static_cast<size_t>(i)] != 1 || (i == 0 && df == 0)) {
        mparts.push_back(integer(fm.poly.c[static_cast<size_t>(i)]));
      }
      if (i == 1) mparts.push_back(x);
      else if (i > 1) mparts.push_back(pow(x, integer(i)));
      int j = df - i;
      if (j == 1) mparts.push_back(y);
      else if (j > 1) mparts.push_back(pow(y, integer(j)));
      if (mparts.empty()) h_termes.push_back(one);
      else if (mparts.size() == 1) h_termes.push_back(mparts[0]);
      else h_termes.push_back(mul(mparts));
    }
    auto hf = add(h_termes);
    prods.push_back(fm.mult == 1 ? hf : pow(hf, integer(fm.mult)));
  }
  auto candidat = prods.size() == 1 ? prods[0] : mul(prods);
  if (est_equivalente_interne(candidat, expr_dev)) {
    ok = true;
    return candidat;
  }
  return expr_dev;
}

/* Regroupement 4 termes : a*c + a*d + b*c + b*d = (a + b)*(c + d) (ex. x*y + x + y + 1). */
RCP<const Basic> factoriser_regroupement_4(const RCP<const Basic> &expr_dev, bool &ok) {
  ok = false;
  if (!is_a<Add>(*expr_dev)) return expr_dev;
  auto termes = expr_dev->get_args();
  if (termes.size() != 4) return expr_dev;

  const int paires[3][4] = {
    {0, 1, 2, 3},
    {0, 2, 1, 3},
    {0, 3, 1, 2},
  };
  for (const auto &idx : paires) {
    bool ok1 = false, ok2 = false;
    auto g1 = mettre_facteur_commun(add(termes[idx[0]], termes[idx[1]]), ok1);
    auto g2 = mettre_facteur_commun(add(termes[idx[2]], termes[idx[3]]), ok2);
    if (!ok1 && !ok2) continue;
    /* Extraire le facteur somme de g1 et g2 */
    auto extraire_somme_et_reste = [](const RCP<const Basic> &g, RCP<const Basic> &coeff_out, RCP<const Basic> &somme_out) -> bool {
      if (is_a<Add>(*g)) { coeff_out = one; somme_out = g; return true; }
      if (is_a<Mul>(*g)) {
        const auto &m = down_cast<const Mul &>(*g);
        RCP<const Basic> s;
        vec_basic autres;
        if (!eq(*m.get_coef(), *one)) autres.push_back(m.get_coef());
        for (const auto &kv : m.get_dict()) {
          if (s.is_null() && is_a<Add>(*kv.first) && eq(*kv.second, *one)) {
            s = kv.first;
          } else {
            autres.push_back(eq(*kv.second, *one) ? kv.first : pow(kv.first, kv.second));
          }
        }
        if (!s.is_null()) {
          coeff_out = autres.empty() ? RCP<const Basic>(one) : (autres.size() == 1 ? autres[0] : mul(autres));
          somme_out = s;
          return true;
        }
      }
      return false;
    };
    RCP<const Basic> c1, s1, c2, s2;
    if (extraire_somme_et_reste(g1, c1, s1) && extraire_somme_et_reste(g2, c2, s2)) {
      if (eq(*s1, *s2)) {
        auto cand = mul(add(c1, c2), s1);
        if (est_equivalente_interne(cand, expr_dev)) { ok = true; return cand; }
      } else if (eq(*s1, *expand(neg(s2)))) {
        auto cand = mul(sub(c1, c2), s1);
        if (est_equivalente_interne(cand, expr_dev)) { ok = true; return cand; }
      }
    }
  }
  return expr_dev;
}

/* Reecrit exp(k*u) en (exp(u))^k dans une expression pour la factorisation en u = exp(u0). */
RCP<const Basic> detecter_atome_compose(const RCP<const Basic> &expr_dev, RCP<const Basic> &expr_subst, RCP<const Basic> &atome_orig) {
  auto syms = free_symbols(*expr_dev);
  if (syms.size() != 1) return {};
  /* Cherche sin(u), cos(u), exp(u) comme generateur unique */
  std::set<RCP<const Basic>, RCPBasicKeyLess> cands;
  std::vector<RCP<const Basic>> pile = {expr_dev};
  while (!pile.empty()) {
    auto cur = pile.back(); pile.pop_back();
    if (is_a<Sin>(*cur) || is_a<Cos>(*cur) || is_a<Tan>(*cur) || is_a<Log>(*cur)) {
      cands.insert(cur);
      continue;
    }
    if (is_a<Pow>(*cur) && eq(*down_cast<const Pow &>(*cur).get_base(), *E)) {
      auto arg = down_cast<const Pow &>(*cur).get_exp();
      /* Si exp(k*x) avec k entier > 1, proposer exp(x) */
      if (is_a<Mul>(*arg) && is_a<Integer>(*down_cast<const Mul &>(*arg).get_coef())) {
        const auto &m = down_cast<const Mul &>(*arg);
        integer_class k = down_cast<const Integer &>(*m.get_coef()).as_integer_class();
        if (k > 1) {
          cands.insert(exp(div(arg, integer(k))));
          continue;
        }
      }
      cands.insert(cur);
      continue;
    }
    for (const auto &a : cur->get_args()) pile.push_back(a);
  }
  if (cands.size() != 1) return {};
  atome_orig = *cands.begin();
  auto tmp_sym = symbol("__hs_u__");

  /* Remplace atome_orig -> tmp_sym (et exp(k*u) -> tmp_sym^k si atome_orig == exp(u)) */
  if (is_a<Pow>(*atome_orig) && eq(*down_cast<const Pow &>(*atome_orig).get_base(), *E)) {
    auto base_exp = down_cast<const Pow &>(*atome_orig).get_exp();
    auto remplacer_exp = [&](const RCP<const Basic> &node, auto &self) -> RCP<const Basic> {
      if (eq(*node, *atome_orig)) return tmp_sym;
      if (is_a<Pow>(*node) && eq(*down_cast<const Pow &>(*node).get_base(), *E)) {
        auto ratio = div(down_cast<const Pow &>(*node).get_exp(), base_exp);
        if (is_a<Integer>(*ratio)) {
          return pow(tmp_sym, ratio);
        }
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
    expr_subst = remplacer_exp(expr_dev, remplacer_exp);
  } else {
    map_basic_basic m;
    m[atome_orig] = tmp_sym;
    expr_subst = expr_dev->subs(m);
  }
  return tmp_sym;
}

RCP<const Basic> factoriser_polynome_ou_expr(const RCP<const Basic> &e_in, bool *a_factorise) {
  if (a_factorise) *a_factorise = false;
  if (is_a_Number(*e_in) || is_a<Symbol>(*e_in)) return e_in;

  /* 1. Fraction rationnelle : simplifier puis factoriser num et den */
  auto tog = mettre_meme_denom(e_in);
  RCP<const Basic> num, den;
  as_numer_denom(tog, outArg(num), outArg(den));
  if (!eq(*den, *one)) {
    auto red = annuler_fraction(tog);
    RCP<const Basic> rn, rd;
    as_numer_denom(red, outArg(rn), outArg(rd));
    if (eq(*rd, *one)) {
      return factoriser_polynome_ou_expr(rn, a_factorise);
    }
    bool ok_n = false, ok_d = false;
    auto fn = factoriser_polynome_ou_expr(rn, &ok_n);
    auto fd = factoriser_polynome_ou_expr(rd, &ok_d);
    if (a_factorise) *a_factorise = ok_n || ok_d;
    return div(fn, fd);
  }

  std::string raison;
  if (!verifier_developpement_sur(e_in, raison)) return e_in;
  auto dev = expand(e_in);

  /* 2. Polynome univarie sur Q */
  auto syms = free_symbols(*dev);
  if (syms.size() == 1) {
    auto x = *syms.begin();
    PolyQExtrait pq;
    if (extraire_poly_univarie(dev, x, pq) && pq.poly.degre() >= 1) {
      auto fac = factoriser_poly_Z(pq.poly);
      auto res = factorisation_vers_basic(fac, pq.den, x);
      if (est_equivalente_interne(res, e_in)) {
        if (a_factorise) *a_factorise = true;
        return res;
      }
    }
    /* Composition en un atome unique : sin(x)^2 - 1, exp(2*x) - 1, etc. */
    RCP<const Basic> expr_subst, atome_orig;
    auto tmp_sym = detecter_atome_compose(dev, expr_subst, atome_orig);
    if (!tmp_sym.is_null() && free_symbols(*expr_subst).size() == 1) {
      PolyQExtrait pqu;
      if (extraire_poly_univarie(expand(expr_subst), tmp_sym, pqu) && pqu.poly.degre() >= 2) {
        auto fac = factoriser_poly_Z(pqu.poly);
        if (fac.facteurs.size() > 1 || (fac.facteurs.size() == 1 && fac.facteurs[0].mult > 1)) {
          auto res_u = factorisation_vers_basic(fac, pqu.den, tmp_sym);
          map_basic_basic m_back;
          m_back[tmp_sym] = atome_orig;
          auto res = res_u->subs(m_back);
          if (est_equivalente_interne(res, e_in)) {
            if (a_factorise) *a_factorise = true;
            return res;
          }
        }
      }
    }
  }

  /* 3. Facteur commun sur une somme (multivarie, trigo, exp...) */
  bool comm_ok = false;
  auto avec_comm = mettre_facteur_commun(dev, comm_ok);
  if (comm_ok && est_equivalente_interne(avec_comm, e_in)) {
    if (a_factorise) *a_factorise = true;
    return avec_comm;
  }

  /* 4. Polynome bivarie homogene (x^2 - y^2, x^3 + y^3, 2*x^2 + 5*x*y + 2*y^2, ...) */
  if (syms.size() == 2) {
    auto it = syms.begin();
    auto x = *it++;
    auto y = *it;
    bool hom_ok = false;
    auto hom = factoriser_bivarie_homogene(dev, x, y, hom_ok);
    if (hom_ok) {
      if (a_factorise) *a_factorise = true;
      return hom;
    }
  }

  /* 5. Regroupement 4 termes (x*y + x + y + 1, 2*x*y - 6*x + y - 3) */
  bool reg_ok = false;
  auto reg = factoriser_regroupement_4(dev, reg_ok);
  if (reg_ok) {
    if (a_factorise) *a_factorise = true;
    return reg;
  }

  return e_in;
}

/* Score de simplicite d'une expression (plus petit = plus simple). */
size_t score_simplicite(const RCP<const Basic> &e) {
  size_t noeuds = compter_noeuds(e, 2000);
  std::string s = imprimer_texte_humalis(*e);
  RCP<const Basic> n, d;
  as_numer_denom(e, outArg(n), outArg(d));
  size_t penalite_frac = eq(*d, *one) ? 0 : 8;
  return noeuds * 4 + s.size() + penalite_frac;
}

RCP<const Basic> simplifier_interne(const RCP<const Basic> &e_in) {
  auto cur = e_in;
  NormaliseurExpComplet norm_exp;
  SimplificateurTrigo simp_trig;

  auto passer = [&](const RCP<const Basic> &x) -> RCP<const Basic> {
    auto a = norm_exp.appliquer(x);
    a = simplify(a);
    a = simp_trig.appliquer(a);
    a = norm_exp.appliquer(a);
    return a;
  };

  auto meilleur = passer(cur);
  size_t meilleur_score = score_simplicite(meilleur);

  auto proposer = [&](const RCP<const Basic> &cand) {
    if (cand.is_null() || compter_noeuds(cand, HS_MAX_NOEUDS) > HS_MAX_NOEUDS) return;
    auto p = passer(cand);
    size_t sc = score_simplicite(p);
    if (sc < meilleur_score && est_equivalente_interne(p, e_in)) {
      meilleur = p;
      meilleur_score = sc;
    }
  };

  /* Candidat 1 : reduction de fraction rationnelle (PGCD / annulation) */
  proposer(annuler_fraction(meilleur));

  /* Candidat 2 : developpement sur (si non explosif) + passes */
  std::string raison;
  if (verifier_developpement_sur(meilleur, raison)) {
    auto dev = expand(meilleur);
    proposer(dev);
    proposer(annuler_fraction(dev));
  }

  return meilleur;
}

} // namespace

extern "C" {

HSFormule *hs_simplifier(const HSFormule *f) {
  effacer_erreur();
  if (!f) { fixer_erreur("formule nulle."); return nullptr; }
  try {
    hs_demarrer_chrono();
    if (compter_noeuds(f->expr, HS_MAX_NOEUDS) > HS_MAX_NOEUDS) {
      fixer_erreur("la formule depasse la taille maximale autorisee (50 000 noeuds).");
      return nullptr;
    }
    auto r = simplifier_interne(f->expr);
    if (compter_noeuds(r, HS_MAX_NOEUDS) > HS_MAX_NOEUDS) {
      fixer_erreur("la formule simplifiee depasse la taille maximale autorisee.");
      return nullptr;
    }
    return envelopper(r);
  } catch (const DivisionByZeroError &) {
    fixer_erreur("division par zero lors de la simplification.");
    return nullptr;
  } catch (const std::exception &ex) {
    fixer_erreur(std::string("impossible de simplifier la formule : ") + ex.what());
    return nullptr;
  }
}

HSFormule *hs_factoriser(const HSFormule *f) {
  effacer_erreur();
  if (!f) { fixer_erreur("formule nulle."); return nullptr; }
  try {
    hs_demarrer_chrono();
    std::string raison;
    if (!verifier_developpement_sur(f->expr, raison)) {
      fixer_erreur(raison);
      return nullptr;
    }
    bool ok = false;
    auto r = factoriser_polynome_ou_expr(f->expr, &ok);
    if (compter_noeuds(r, HS_MAX_NOEUDS) > HS_MAX_NOEUDS) {
      fixer_erreur("la formule factorisee depasse la taille maximale autorisee.");
      return nullptr;
    }
    /* Auto-verification systematique : jamais un resultat faux */
    if (!est_equivalente_interne(r, f->expr)) {
      return envelopper(f->expr);
    }
    return envelopper(r);
  } catch (const DivisionByZeroError &) {
    fixer_erreur("division par zero lors de la factorisation.");
    return nullptr;
  } catch (const std::exception &ex) {
    fixer_erreur(std::string("impossible de factoriser la formule : ") + ex.what());
    return nullptr;
  }
}

} // extern "C"
`;
