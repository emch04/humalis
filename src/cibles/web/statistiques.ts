/**
 * Statistiques avancées (Z2.7) pour les cibles JavaScript (web, programme Node, serveur) :
 * - variance de (population, diviseur n)
 * - ecart type echantillon de (diviseur n - 1)
 * - quantile q de (interpolation linéaire continue, identique à NumPy et à la zone 3)
 * - covariance de … et … (échantillon, diviseur n - 1)
 * - correlation de … et … (Pearson)
 * - regression lineaire de … et … ({ ordonnee, pente, r2 })
 * - test de student de … et … ({ p, t }, test de Welch : bilatéral, variances séparées)
 *
 * Compatible TypeScript strict via generalisteTs() : 2 espaces d'indentation,
 * aucune arrow function non typée, aucune variable initialisée à [] puis auto-assignée.
 */
export const STATISTIQUES_JS = String.raw`
  function arrondirStatHumalis(x) {
    if (!Number.isFinite(x) || x === 0) return 0;
    const v = Number(x.toPrecision(12));
    return v === 0 ? 0 : v;
  }

  function lgammaStatHumalis(z) {
    const p = [
      0.99999999999980993,
      676.5203681218851,
      -1259.1392167224028,
      771.32342877765313,
      -176.61502916214059,
      12.507343278686905,
      -0.13857109526572012,
      9.9843695780195716e-6,
      1.5056327351493116e-7,
    ];
    if (z < 0.5) {
      return logarithmeExactHumalis(Math.PI / sinusExactHumalis(Math.PI * z)) - lgammaStatHumalis(1 - z);
    }
    const zz = z - 1;
    let x = p[0];
    for (let i = 1; i < p.length; i++) x += p[i] / (zz + i);
    const t = zz + 7.5;
    return 0.5 * logarithmeExactHumalis(2 * Math.PI) + (zz + 0.5) * logarithmeExactHumalis(t) - t + logarithmeExactHumalis(x);
  }

  function betacfStatHumalis(a, b, x) {
    const FPMIN = 1e-300;
    const EPS = 3e-15;
    const qab = a + b;
    const qap = a + 1;
    const qam = a - 1;
    let c = 1;
    let d = 1 - (qab * x) / qap;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    d = 1 / d;
    let h = d;
    for (let m = 1; m <= 200; m++) {
      const m2 = 2 * m;
      let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
      d = 1 + aa * d;
      if (Math.abs(d) < FPMIN) d = FPMIN;
      c = 1 + aa / c;
      if (Math.abs(c) < FPMIN) c = FPMIN;
      d = 1 / d;
      h *= d * c;
      aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
      d = 1 + aa * d;
      if (Math.abs(d) < FPMIN) d = FPMIN;
      c = 1 + aa / c;
      if (Math.abs(c) < FPMIN) c = FPMIN;
      d = 1 / d;
      const del = d * c;
      h *= del;
      if (Math.abs(del - 1) < EPS) break;
    }
    return h;
  }

  function betaIncStatHumalis(a, b, x) {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    const bt = exponentielleExacteHumalis(
      lgammaStatHumalis(a + b) - lgammaStatHumalis(a) - lgammaStatHumalis(b) +
      a * logarithmeExactHumalis(x) + b * logarithmeExactHumalis(1 - x),
    );
    if (x < (a + 1) / (a + b + 2)) {
      return (bt * betacfStatHumalis(a, b, x)) / a;
    }
    return 1 - (bt * betacfStatHumalis(b, a, 1 - x)) / b;
  }

  function nombresStatHumalis(mot, liste) {
    const brut = collectionLueHumalis(mot, liste);
    const n = brut.length;
    const res = new Array(n);
    for (let i = 0; i < n; i++) res[i] = nombreLuHumalis(mot, brut[i]);
    return res;
  }

  function varianceHumalis(liste) {
    const n = nombresLusHumalis('variance de', liste);
    let somme = 0;
    for (let i = 0; i < n.length; i++) somme += n[i];
    const moy = somme / n.length;
    let ecarts = 0;
    for (let i = 0; i < n.length; i++) {
      const d = n[i] - moy;
      ecarts += d * d;
    }
    return arrondirStatHumalis(ecarts / n.length);
  }

  function ecartTypeEchantillonHumalis(liste) {
    const n = nombresStatHumalis('ecart type echantillon de', liste);
    if (n.length < 2) {
      throw new RangeError('« ecart type echantillon de » se calcule sur une liste qui a au moins deux nombres ; celle-ci en a ' + n.length + '.');
    }
    let somme = 0;
    for (let i = 0; i < n.length; i++) somme += n[i];
    const moy = somme / n.length;
    let ecarts = 0;
    for (let i = 0; i < n.length; i++) {
      const d = n[i] - moy;
      ecarts += d * d;
    }
    return arrondirStatHumalis(Math.sqrt(ecarts / (n.length - 1)));
  }

  function quantileListeHumalis(qBrut, liste) {
    const q = nombreLuHumalis('quantile … de', qBrut);
    if (!Number.isFinite(q) || q < 0 || q > 1) {
      throw new RangeError('« quantile … de » attend une proportion entre 0 et 1.');
    }
    const n = nombresLusHumalis('quantile … de', liste).slice().sort(comparerNombresHumalis);
    const pos = (n.length - 1) * q;
    const bas = Math.floor(pos);
    const haut = Math.ceil(pos);
    const frac = pos - bas;
    const val = bas === haut ? n[bas] : n[bas] * (1 - frac) + n[haut] * frac;
    return arrondirStatHumalis(val);
  }

  function covarianceHumalis(u, v) {
    const xs = nombresStatHumalis('covariance de … et …', u);
    const ys = nombresStatHumalis('covariance de … et …', v);
    if (xs.length !== ys.length) {
      throw new RangeError('« covariance de … et … » : les deux listes ont autant de nombres ; ici ' + xs.length + ' et ' + ys.length + '.');
    }
    if (xs.length < 2) {
      throw new RangeError("« covariance de … et … » se calcule sur des listes d'au moins deux nombres ; ici " + xs.length + '.');
    }
    let sx = 0;
    let sy = 0;
    for (let i = 0; i < xs.length; i++) { sx += xs[i]; sy += ys[i]; }
    const mx = sx / xs.length;
    const my = sy / ys.length;
    let sxy = 0;
    for (let i = 0; i < xs.length; i++) sxy += (xs[i] - mx) * (ys[i] - my);
    return arrondirStatHumalis(sxy / (xs.length - 1));
  }

  function correlationHumalis(u, v) {
    const xs = nombresStatHumalis('correlation de … et …', u);
    const ys = nombresStatHumalis('correlation de … et …', v);
    if (xs.length !== ys.length) {
      throw new RangeError('« correlation de … et … » : les deux listes ont autant de nombres ; ici ' + xs.length + ' et ' + ys.length + '.');
    }
    if (xs.length < 2) {
      throw new RangeError("« correlation de … et … » se calcule sur des listes d'au moins deux nombres ; ici " + xs.length + '.');
    }
    let sx = 0;
    let sy = 0;
    for (let i = 0; i < xs.length; i++) { sx += xs[i]; sy += ys[i]; }
    const mx = sx / xs.length;
    const my = sy / ys.length;
    let sxx = 0;
    let syy = 0;
    let sxy = 0;
    for (let i = 0; i < xs.length; i++) {
      const dx = xs[i] - mx;
      const dy = ys[i] - my;
      sxx += dx * dx;
      syy += dy * dy;
      sxy += dx * dy;
    }
    if (sxx === 0 || syy === 0) {
      throw new RangeError('« correlation de … et … » : une des listes est constante (sa variance est 0).');
    }
    let r = sxy / Math.sqrt(sxx * syy);
    if (r > 1) r = 1;
    if (r < -1) r = -1;
    return arrondirStatHumalis(r);
  }

  function regressionLineaireHumalis(u, v) {
    const xs = nombresStatHumalis('regression lineaire de … et …', u);
    const ys = nombresStatHumalis('regression lineaire de … et …', v);
    if (xs.length !== ys.length) {
      throw new RangeError('« regression lineaire de … et … » : les deux listes ont autant de nombres ; ici ' + xs.length + ' et ' + ys.length + '.');
    }
    if (xs.length < 2) {
      throw new RangeError("« regression lineaire de … et … » se calcule sur des listes d'au moins deux nombres ; ici " + xs.length + '.');
    }
    let sx = 0;
    let sy = 0;
    for (let i = 0; i < xs.length; i++) { sx += xs[i]; sy += ys[i]; }
    const mx = sx / xs.length;
    const my = sy / ys.length;
    let sxx = 0;
    let syy = 0;
    let sxy = 0;
    for (let i = 0; i < xs.length; i++) {
      const dx = xs[i] - mx;
      const dy = ys[i] - my;
      sxx += dx * dx;
      syy += dy * dy;
      sxy += dx * dy;
    }
    if (sxx === 0) {
      throw new RangeError('« regression lineaire de … et … » : tous les x sont identiques (impossible de tracer une droite).');
    }
    const pente = sxy / sxx;
    const ordonnee = my - pente * mx;
    let r2 = syy === 0 ? 1 : (sxy * sxy) / (sxx * syy);
    if (r2 > 1) r2 = 1;
    if (r2 < 0) r2 = 0;
    return {
      ordonnee: arrondirStatHumalis(ordonnee),
      pente: arrondirStatHumalis(pente),
      r2: arrondirStatHumalis(r2),
    };
  }

  function testStudentHumalis(u, v) {
    const xs = nombresStatHumalis('test de student de … et …', u);
    const ys = nombresStatHumalis('test de student de … et …', v);
    if (xs.length < 2 || ys.length < 2) {
      throw new RangeError("« test de student de … et … » se calcule sur deux listes d'au moins deux nombres ; ici " + xs.length + ' et ' + ys.length + '.');
    }
    let sx = 0;
    let sy = 0;
    for (let i = 0; i < xs.length; i++) sx += xs[i];
    for (let i = 0; i < ys.length; i++) sy += ys[i];
    const mx = sx / xs.length;
    const my = sy / ys.length;
    let ssa = 0;
    let ssb = 0;
    for (let i = 0; i < xs.length; i++) { const d = xs[i] - mx; ssa += d * d; }
    for (let i = 0; i < ys.length; i++) { const d = ys[i] - my; ssb += d * d; }
    // Une liste constante a une variance nulle, même si sa moyenne s'arrondit (0,1 + 0,1 + 0,1 divisé par 3).
    let constante = true;
    for (let i = 1; i < xs.length; i++) if (xs[i] !== xs[0]) constante = false;
    if (constante) ssa = 0;
    constante = true;
    for (let i = 1; i < ys.length; i++) if (ys[i] !== ys[0]) constante = false;
    if (constante) ssb = 0;
    // Test de Welch : chaque liste garde sa propre variance ; degrés de liberté de Welch-Satterthwaite.
    const va = ssa / (xs.length - 1) / xs.length;
    const vb = ssb / (ys.length - 1) / ys.length;
    const s2 = va + vb;
    if (s2 === 0) {
      throw new RangeError('« test de student de … et … » : les deux listes sont constantes (variance nulle).');
    }
    const df = 1 / ((va / s2) * (va / s2) / (xs.length - 1) + (vb / s2) * (vb / s2) / (ys.length - 1));
    const t = (mx - my) / Math.sqrt(s2);
    const x = df / (df + t * t);
    let p = betaIncStatHumalis(df / 2, 0.5, x);
    if (p > 1) p = 1;
    if (p < 0) p = 0;
    return {
      p: arrondirStatHumalis(p),
      t: arrondirStatHumalis(t),
    };
  }
`;
