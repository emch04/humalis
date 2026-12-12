/**
 * Algèbre linéaire avancée (Z2.4) pour les cibles JavaScript (web, Node, serveur, programme) :
 * - resoudre systeme a et b
 * - valeurs propres de m
 * - vecteurs propres de m
 * - decomposition lu|qr|cholesky|svd de m
 *
 * Algorithmes standards stables (LU pivotage partiel, Householder QR, Cholesky,
 * Householder+TQL2 symétrique, Hessenberg+Francis QR hqr2, Golub-Kahan-Reinsch SVD),
 * avec règles d'ordre, de signe et d'arrondi à 12 chiffres identiques sur toutes les cibles.
 */
export const ALGEBRE_JS = String.raw`
  /** Norme infinie d'une matrice (plus grande somme des valeurs absolues d'une ligne). */
  function normeInfMatriceHumalis(m) {
    let maxLigne = 0;
    for (let i = 0; i < m.length; i++) {
      let somme = 0;
      const lig = m[i];
      for (let j = 0; j < lig.length; j++) somme += Math.abs(lig[j]);
      if (somme > maxLigne) maxLigne = somme;
    }
    return maxLigne;
  }

  /**
   * Met à 0 le bruit du calcul dans une solution (1,9e-16 au lieu de 0) : un coefficient tout petit à l'échelle du
   * système et qui ne pèse rien (1e-13) dans aucune équation. Un petit coefficient demandé par une équation (1e-14) reste.
   */
  function effacerNegligeablesHumalis(x, rhs, sol, nrhs) {
    const n = x.length;
    const echelle = new Float64Array(n);
    let maxA = 0;
    for (const ligne of x) for (const v of ligne) maxA = Math.max(maxA, Math.abs(v));
    for (let c = 0; c < nrhs; c++) {
      let maxB = 0;
      for (let r = 0; r < n; r++) {
        let s = Math.abs(rhs[r][c]);
        if (s > maxB) maxB = s;
        for (let j = 0; j < n; j++) s += Math.abs(x[r][j] * sol[j * nrhs + c]);
        echelle[r] = s * 1e-13;
      }
      if (!echelle.every(Number.isFinite)) continue;
      const seuil = 1e-13 * (maxB / maxA);
      for (let i = 0; i < n; i++) {
        const v = sol[i * nrhs + c];
        if (!(Math.abs(v) <= seuil)) continue;
        let r = 0;
        while (r < n && Math.abs(x[r][i] * v) <= echelle[r]) r++;
        if (r === n) sol[i * nrhs + c] = 0;
      }
    }
  }

  /** Nettoyage d'une matrice unitaire/orthogonale ou de vecteurs propres (norme 1) à 12 chiffres. */
  function arrondiUnitaireHumalis(m) {
    for (let i = 0; i < m.length; i++) {
      const lig = m[i];
      for (let j = 0; j < lig.length; j++) {
        lig[j] = Math.abs(lig[j]) <= 1e-12 ? 0 : douzeChiffresHumalis(lig[j]);
      }
    }
    return m;
  }

  /** « resoudre systeme a et b » : résout A x = b (b vecteur ou matrice). */
  function resoudreSystemeHumalis(a, b) {
    const x = matriceCarreeHumalis('resoudre systeme', a);
    const n = x.length;
    const estMatB = Array.isArray(b) && b.length > 0 && Array.isArray(b[0]);
    let rhs;
    let nrhs;
    if (estMatB) {
      rhs = matriceLueHumalis('resoudre systeme', b);
      if (rhs.length !== n) {
        throw new RangeError('« resoudre systeme » : la matrice a ' + n + ' ligne' + (n > 1 ? 's' : '') + ', le second membre en a ' + rhs.length + ' ; il en faut autant.');
      }
      nrhs = rhs[0].length;
    } else {
      const vec = collectionLueHumalis('resoudre systeme', b);
      if (vec.length !== n) {
        throw new RangeError('« resoudre systeme » : la matrice a ' + n + ' ligne' + (n > 1 ? 's' : '') + ', le second membre en a ' + vec.length + ' ; il en faut autant.');
      }
      rhs = new Array(n);
      for (let i = 0; i < n; i++) rhs[i] = [nombreLuHumalis('resoudre systeme', vec[i])];
      nrhs = 1;
    }
    // Deux lignes entières : former les mineurs avant de diviser, sans arrondir les pivots.
    if (n === 2 && matriceEntiereHumalis(x) && matriceEntiereHumalis(rhs)) {
      const det = mineurEntierHumalis(x[0][0], x[0][1], x[1][0], x[1][1]);
      if (det === 0) throw new RangeError("« resoudre systeme » : ce système n'a pas de solution unique (la matrice n'est pas inversible).");
      if (Number.isFinite(det)) {
        const r = matriceVideHumalis(2, nrhs);
        let fini = true;
        for (let j = 0; j < nrhs; j++) {
          r[0][j] = douzeChiffresHumalis(mineurEntierHumalis(rhs[0][j], x[0][1], rhs[1][j], x[1][1]) / det);
          r[1][j] = douzeChiffresHumalis(mineurEntierHumalis(x[0][0], rhs[0][j], x[1][0], rhs[1][j]) / det);
          if (!Number.isFinite(r[0][j]) || !Number.isFinite(r[1][j])) fini = false;
        }
        if (fini) return estMatB ? r : [r[0][0], r[1][0]];
      }
    }
    const lu = new Float64Array(n * n);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) lu[i * n + j] = x[i][j];
    const sol = new Float64Array(n * nrhs);
    for (let i = 0; i < n; i++) for (let c = 0; c < nrhs; c++) sol[i * nrhs + c] = rhs[i][c];
    let maxP = 0;
    let minP = Infinity;
    let pivotNul = false;
    for (let k = 0; k < n; k++) {
      let piv = k;
      let valMax = Math.abs(lu[k * n + k]);
      for (let i = k + 1; i < n; i++) {
        const av = Math.abs(lu[i * n + k]);
        if (av > valMax) { valMax = av; piv = i; }
      }
      if (valMax === 0) { pivotNul = true; break; }
      if (piv !== k) {
        for (let j = k; j < n; j++) {
          const tmp = lu[k * n + j]; lu[k * n + j] = lu[piv * n + j]; lu[piv * n + j] = tmp;
        }
        for (let c = 0; c < nrhs; c++) {
          const tmp = sol[k * nrhs + c]; sol[k * nrhs + c] = sol[piv * nrhs + c]; sol[piv * nrhs + c] = tmp;
        }
      }
      const p = lu[k * n + k];
      const ap = Math.abs(p);
      if (ap > maxP) maxP = ap;
      if (ap < minP) minP = ap;
      for (let i = k + 1; i < n; i++) {
        const f = lu[i * n + k] / p;
        if (f === 0) continue;
        for (let j = k + 1; j < n; j++) lu[i * n + j] -= f * lu[k * n + j];
        for (let c = 0; c < nrhs; c++) sol[i * nrhs + c] -= f * sol[k * nrhs + c];
      }
    }
    if (pivotNul || !(maxP > 0) || (minP / maxP < 1e-15 && determinantHumalis(x) === 0)) {
      throw new RangeError("« resoudre systeme » : ce système n'a pas de solution unique (la matrice n'est pas inversible).");
    }
    for (let i = n - 1; i >= 0; i--) {
      const diag = lu[i * n + i];
      for (let c = 0; c < nrhs; c++) {
        let s = sol[i * nrhs + c];
        for (let j = i + 1; j < n; j++) s -= lu[i * n + j] * sol[j * nrhs + c];
        sol[i * nrhs + c] = s / diag;
      }
    }
    effacerNegligeablesHumalis(x, rhs, sol, nrhs);
    if (!estMatB) {
      const out = new Array(n);
      for (let i = 0; i < n; i++) {
        const v = sol[i];
        out[i] = douzeChiffresHumalis(v);
      }
      return out;
    }
    const outM = matriceVideHumalis(n, nrhs);
    for (let c = 0; c < nrhs; c++) {
      for (let i = 0; i < n; i++) {
        const v = sol[i * nrhs + c];
        outM[i][c] = douzeChiffresHumalis(v);
      }
    }
    return outM;
  }

  /** « decomposition lu de m » : A = P * L * U (pivotage partiel, convention scipy.linalg.lu). */
  function decompositionLuHumalis(a) {
    const x = matriceLueHumalis('decomposition lu de', a);
    const m = x.length;
    const n = x[0].length;
    const k = m < n ? m : n;
    const w = new Float64Array(m * n);
    for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) w[i * n + j] = x[i][j];
    const perm = new Int32Array(m);
    for (let i = 0; i < m; i++) perm[i] = i;
    for (let j = 0; j < k; j++) {
      let piv = j;
      let valMax = Math.abs(w[j * n + j]);
      for (let i = j + 1; i < m; i++) {
        const av = Math.abs(w[i * n + j]);
        if (av > valMax) { valMax = av; piv = i; }
      }
      if (piv !== j) {
        for (let c = 0; c < n; c++) {
          const tmp = w[j * n + c]; w[j * n + c] = w[piv * n + c]; w[piv * n + c] = tmp;
        }
        const tp = perm[j]; perm[j] = perm[piv]; perm[piv] = tp;
      }
      const diag = w[j * n + j];
      if (diag !== 0) {
        for (let i = j + 1; i < m; i++) {
          const f = w[i * n + j] / diag;
          w[i * n + j] = f;
          for (let c = j + 1; c < n; c++) w[i * n + c] -= f * w[j * n + c];
        }
      }
    }
    const pMat = matriceVideHumalis(m, m);
    for (let i = 0; i < m; i++) pMat[perm[i]][i] = 1;
    const lMat = matriceVideHumalis(m, k);
    for (let i = 0; i < m; i++) {
      for (let j = 0; j < k; j++) lMat[i][j] = i === j ? 1 : i > j ? w[i * n + j] : 0;
    }
    const uMat = matriceVideHumalis(k, n);
    for (let i = 0; i < k; i++) {
      for (let j = i; j < n; j++) uMat[i][j] = w[i * n + j];
    }
    return { l: arrondiMatriceHumalis(lMat), u: arrondiMatriceHumalis(uMat), p: pMat };
  }

  /** « decomposition qr de m » : A = Q * R par Householder (mode réduit, diagonale de R >= 0). */
  function decompositionQrHumalis(a) {
    const x = matriceLueHumalis('decomposition qr de', a);
    const m = x.length;
    const n = x[0].length;
    const k = m < n ? m : n;
    const r = new Float64Array(m * n);
    for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) r[i * n + j] = x[i][j];
    const taus = new Float64Array(k);
    for (let j = 0; j < k; j++) {
      let norm2 = 0;
      for (let i = j; i < m; i++) norm2 += r[i * n + j] * r[i * n + j];
      const norm = Math.sqrt(norm2);
      if (norm === 0) { taus[j] = 0; continue; }
      const rjj = r[j * n + j];
      const alpha = rjj >= 0 ? -norm : norm;
      const v0 = rjj - alpha;
      const tau = -v0 / alpha;
      taus[j] = tau;
      r[j * n + j] = alpha;
      for (let i = j + 1; i < m; i++) r[i * n + j] /= v0;
      for (let c = j + 1; c < n; c++) {
        let dot = r[j * n + c];
        for (let i = j + 1; i < m; i++) dot += r[i * n + j] * r[i * n + c];
        dot *= tau;
        r[j * n + c] -= dot;
        for (let i = j + 1; i < m; i++) r[i * n + c] -= dot * r[i * n + j];
      }
    }
    const q = new Float64Array(m * k);
    for (let i = 0; i < k; i++) q[i * k + i] = 1;
    for (let j = k - 1; j >= 0; j--) {
      const tau = taus[j];
      if (tau === 0) continue;
      for (let c = j; c < k; c++) {
        let dot = q[j * k + c];
        for (let i = j + 1; i < m; i++) dot += r[i * n + j] * q[i * k + c];
        dot *= tau;
        q[j * k + c] -= dot;
        for (let i = j + 1; i < m; i++) q[i * k + c] -= dot * r[i * n + j];
      }
    }
    const qMat = matriceVideHumalis(m, k);
    const rMat = matriceVideHumalis(k, n);
    for (let i = 0; i < m; i++) for (let j = 0; j < k; j++) qMat[i][j] = q[i * k + j];
    for (let i = 0; i < k; i++) for (let j = i; j < n; j++) rMat[i][j] = r[i * n + j];
    for (let j = 0; j < k; j++) {
      if (rMat[j][j] < 0) {
        for (let i = 0; i < m; i++) qMat[i][j] = -qMat[i][j];
        for (let c = j; c < n; c++) rMat[j][c] = -rMat[j][c];
      }
    }
    arrondiMatriceHumalis(rMat);
    for (let i = 0; i < k; i++) for (let j = 0; j < i; j++) rMat[i][j] = 0;
    return { q: arrondiUnitaireHumalis(qMat), r: rMat };
  }

  /** « decomposition cholesky de m » : L triangulaire inférieure telle que L * L^T = m. */
  function decompositionCholeskyHumalis(a) {
    const x = matriceCarreeHumalis('decomposition cholesky de', a);
    const n = x.length;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const ref = Math.max(1, Math.abs(x[i][j]), Math.abs(x[j][i]));
        if (Math.abs(x[i][j] - x[j][i]) > 1e-10 * ref) {
          throw new RangeError("« decomposition cholesky de » : cette matrice n'est pas symétrique définie positive.");
        }
      }
    }
    const l = matriceVideHumalis(n, n);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < i; j++) {
        let s = x[i][j];
        for (let k = 0; k < j; k++) s -= l[i][k] * l[j][k];
        l[i][j] = s / l[j][j];
      }
      let d = x[i][i];
      for (let k = 0; k < i; k++) d -= l[i][k] * l[i][k];
      if (!(d > 0) || d <= 1e-15 * x[i][i]) {
        throw new RangeError("« decomposition cholesky de » : cette matrice n'est pas symétrique définie positive.");
      }
      l[i][i] = Math.sqrt(d);
    }
    arrondiMatriceHumalis(l);
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) l[i][j] = 0;
    return l;
  }

  /** Tridiagonalisation de Householder (tred2) + QL implicite (tql2) pour matrice symétrique. */
  function eigenSymetriqueHumalis(x, n) {
    const v = new Float64Array(n * n);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) v[i * n + j] = x[i][j];
    const d = new Float64Array(n);
    const e = new Float64Array(n);
    for (let j = 0; j < n; j++) d[j] = v[(n - 1) * n + j];
    for (let i = n - 1; i > 0; i--) {
      let scale = 0;
      let h = 0;
      for (let k = 0; k < i; k++) scale += Math.abs(d[k]);
      if (scale === 0) {
        e[i] = d[i - 1];
        for (let j = 0; j < i; j++) {
          d[j] = v[(i - 1) * n + j];
          v[i * n + j] = 0;
          v[j * n + i] = 0;
        }
      } else {
        for (let k = 0; k < i; k++) { d[k] /= scale; h += d[k] * d[k]; }
        let f = d[i - 1];
        let g = Math.sqrt(h);
        if (f > 0) g = -g;
        e[i] = scale * g;
        h -= f * g;
        d[i - 1] = f - g;
        for (let j = 0; j < i; j++) e[j] = 0;
        for (let j = 0; j < i; j++) {
          f = d[j];
          v[j * n + i] = f;
          g = e[j] + v[j * n + j] * f;
          for (let k = j + 1; k < i; k++) {
            g += v[k * n + j] * d[k];
            e[k] += v[k * n + j] * f;
          }
          e[j] = g;
        }
        f = 0;
        for (let j = 0; j < i; j++) { e[j] /= h; f += e[j] * d[j]; }
        const hh = f / (h + h);
        for (let j = 0; j < i; j++) e[j] -= hh * d[j];
        for (let j = 0; j < i; j++) {
          f = d[j]; g = e[j];
          for (let k = j; k < i; k++) v[k * n + j] -= f * e[k] + g * d[k];
          d[j] = v[(i - 1) * n + j];
          v[i * n + j] = 0;
        }
      }
      d[i] = h;
    }
    for (let i = 0; i < n - 1; i++) {
      v[(n - 1) * n + i] = v[i * n + i];
      v[i * n + i] = 1;
      const h = d[i + 1];
      if (h !== 0) {
        for (let k = 0; k <= i; k++) d[k] = v[k * n + (i + 1)] / h;
        for (let j = 0; j <= i; j++) {
          let g = 0;
          for (let k = 0; k <= i; k++) g += v[k * n + (i + 1)] * v[k * n + j];
          for (let k = 0; k <= i; k++) v[k * n + j] -= g * d[k];
        }
      }
      for (let k = 0; k <= i; k++) v[k * n + (i + 1)] = 0;
    }
    for (let j = 0; j < n; j++) { d[j] = v[(n - 1) * n + j]; v[(n - 1) * n + j] = 0; }
    v[(n - 1) * n + (n - 1)] = 1;
    e[0] = 0;
    for (let i = 1; i < n; i++) e[i - 1] = e[i];
    e[n - 1] = 0;
    let f = 0;
    let tst1 = 0;
    const eps = 2.220446049250313e-16;
    for (let l = 0; l < n; l++) {
      tst1 = Math.max(tst1, Math.abs(d[l]) + Math.abs(e[l]));
      let m = l;
      while (m < n) {
        if (Math.abs(e[m]) <= eps * tst1) break;
        m++;
      }
      if (m > l) {
        let iter = 0;
        do {
          iter++;
          let g = d[l];
          let p = (d[l + 1] - g) / (2 * e[l]);
          let r = Math.hypot(p, 1);
          if (p < 0) r = -r;
          d[l] = e[l] / (p + r);
          d[l + 1] = e[l] * (p + r);
          const dl1 = d[l + 1];
          let h = g - d[l];
          for (let i = l + 2; i < n; i++) d[i] -= h;
          f += h;
          p = d[m];
          let c = 1, c2 = 1, c3 = 1;
          const el1 = e[l + 1];
          let s = 0, s2 = 0;
          for (let i = m - 1; i >= l; i--) {
            c3 = c2; c2 = c; s2 = s;
            g = c * e[i];
            h = c * p;
            r = Math.hypot(p, e[i]);
            e[i + 1] = s * r;
            s = e[i] / r;
            c = p / r;
            p = c * d[i] - s * g;
            d[i + 1] = h + s * (c * g + s * d[i]);
            for (let k = 0; k < n; k++) {
              h = v[k * n + (i + 1)];
              v[k * n + (i + 1)] = s * v[k * n + i] + c * h;
              v[k * n + i] = c * v[k * n + i] - s * h;
            }
          }
          p = -s * s2 * c3 * el1 * e[l] / dl1;
          e[l] = s * p;
          d[l] = c * p;
        } while (Math.abs(e[l]) > eps * tst1 && iter < 200);
      }
      d[l] += f;
      e[l] = 0;
    }
    return { wr: d, wi: new Float64Array(n), v };
  }

  /** Division complexe (xr + i xi) / (yr + i yi), renvoie [cr, ci]. */
  function cdivHumalis(xr, xi, yr, yi) {
    if (Math.abs(yr) > Math.abs(yi)) {
      const r = yi / yr;
      const d = yr + r * yi;
      return [(xr + r * xi) / d, (xi - r * xr) / d];
    }
    const r = yr / yi;
    const d = yi + r * yr;
    return [(r * xr + xi) / d, (r * xi - xr) / d];
  }

  /** Réduction de Hessenberg (orthes) + Francis QR (hqr2) pour matrice réelle quelconque. */
  function eigenGeneralHumalis(x, n) {
    const H = new Float64Array(n * n);
    const V = new Float64Array(n * n);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) H[i * n + j] = x[i][j];
      V[i * n + i] = 1;
    }
    const ort = new Float64Array(n);
    const low = 0;
    const high = n - 1;
    for (let m = low + 1; m <= high - 1; m++) {
      let scale = 0;
      for (let i = m; i <= high; i++) scale += Math.abs(H[i * n + (m - 1)]);
      if (scale !== 0) {
        let h = 0;
        for (let i = high; i >= m; i--) {
          ort[i] = H[i * n + (m - 1)] / scale;
          h += ort[i] * ort[i];
        }
        let g = Math.sqrt(h);
        if (ort[m] > 0) g = -g;
        h -= ort[m] * g;
        ort[m] -= g;
        for (let j = m; j < n; j++) {
          let f = 0;
          for (let i = high; i >= m; i--) f += ort[i] * H[i * n + j];
          f /= h;
          for (let i = m; i <= high; i++) H[i * n + j] -= f * ort[i];
        }
        for (let i = 0; i <= high; i++) {
          let f = 0;
          for (let j = high; j >= m; j--) f += ort[j] * H[i * n + j];
          f /= h;
          for (let j = m; j <= high; j++) H[i * n + j] -= f * ort[j];
        }
        ort[m] *= scale;
        H[m * n + (m - 1)] = scale * g;
      }
    }
    for (let m = high - 1; m >= low + 1; m--) {
      if (H[m * n + (m - 1)] !== 0) {
        for (let i = m + 1; i <= high; i++) ort[i] = H[i * n + (m - 1)];
        for (let j = m; j <= high; j++) {
          let g = 0;
          for (let i = m; i <= high; i++) g += ort[i] * V[i * n + j];
          g = (g / ort[m]) / H[m * n + (m - 1)];
          for (let i = m; i <= high; i++) V[i * n + j] += g * ort[i];
        }
      }
    }
    const d = new Float64Array(n);
    const e = new Float64Array(n);
    const eps = 2.220446049250313e-16;
    let norm = 0;
    for (let i = 0; i < n; i++) {
      for (let j = Math.max(i - 1, 0); j < n; j++) norm += Math.abs(H[i * n + j]);
    }
    let nn = n - 1;
    let exshift = 0;
    let p = 0, q = 0, r = 0, s = 0, z = 0;
    let iter = 0;
    while (nn >= 0) {
      let l = nn;
      while (l > 0) {
        s = Math.abs(H[(l - 1) * n + (l - 1)]) + Math.abs(H[l * n + l]);
        if (s === 0) s = norm;
        if (Math.abs(H[l * n + (l - 1)]) < eps * s) { H[l * n + (l - 1)] = 0; break; }
        l--;
      }
      if (l === nn) {
        H[nn * n + nn] += exshift;
        d[nn] = H[nn * n + nn];
        e[nn] = 0;
        nn--;
        iter = 0;
      } else if (l === nn - 1) {
        let w = H[nn * n + (nn - 1)] * H[(nn - 1) * n + nn];
        p = (H[(nn - 1) * n + (nn - 1)] - H[nn * n + nn]) / 2;
        q = p * p + w;
        z = Math.sqrt(Math.abs(q));
        H[nn * n + nn] += exshift;
        H[(nn - 1) * n + (nn - 1)] += exshift;
        const xVal = H[nn * n + nn];
        if (q >= 0) {
          z = p >= 0 ? p + z : p - z;
          d[nn - 1] = xVal + z;
          d[nn] = z !== 0 ? xVal - w / z : d[nn - 1];
          e[nn - 1] = 0;
          e[nn] = 0;
          const x2 = H[nn * n + (nn - 1)];
          s = Math.abs(x2) + Math.abs(z);
          p = x2 / s;
          q = z / s;
          r = Math.hypot(p, q);
          p /= r;
          q /= r;
          for (let j = nn - 1; j < n; j++) {
            z = H[(nn - 1) * n + j];
            H[(nn - 1) * n + j] = q * z + p * H[nn * n + j];
            H[nn * n + j] = q * H[nn * n + j] - p * z;
          }
          for (let i = 0; i <= nn; i++) {
            z = H[i * n + (nn - 1)];
            H[i * n + (nn - 1)] = q * z + p * H[i * n + nn];
            H[i * n + nn] = q * H[i * n + nn] - p * z;
          }
          for (let i = 0; i < n; i++) {
            z = V[i * n + (nn - 1)];
            V[i * n + (nn - 1)] = q * z + p * V[i * n + nn];
            V[i * n + nn] = q * V[i * n + nn] - p * z;
          }
        } else {
          d[nn - 1] = xVal + p;
          d[nn] = xVal + p;
          e[nn - 1] = z;
          e[nn] = -z;
        }
        nn -= 2;
        iter = 0;
      } else {
        let xVal = H[nn * n + nn];
        let yVal = 0;
        let w = 0;
        if (l < nn) {
          yVal = H[(nn - 1) * n + (nn - 1)];
          w = H[nn * n + (nn - 1)] * H[(nn - 1) * n + nn];
        }
        if (iter === 10) {
          exshift += xVal;
          for (let i = 0; i <= nn; i++) H[i * n + i] -= xVal;
          s = Math.abs(H[nn * n + (nn - 1)]) + Math.abs(H[(nn - 1) * n + (nn - 2)]);
          xVal = yVal = 0.75 * s;
          w = -0.4375 * s * s;
        }
        if (iter === 30) {
          s = (yVal - xVal) / 2;
          s = s * s + w;
          if (s > 0) {
            s = Math.sqrt(s);
            if (yVal < xVal) s = -s;
            s = xVal - w / ((yVal - xVal) / 2 + s);
            for (let i = 0; i <= nn; i++) H[i * n + i] -= s;
            exshift += s;
            xVal = yVal = w = 0.964;
          }
        }
        iter++;
        if (iter > 300) break;
        let m = nn - 2;
        while (m >= l) {
          z = H[m * n + m];
          r = xVal - z;
          s = yVal - z;
          p = (r * s - w) / H[(m + 1) * n + m] + H[m * n + (m + 1)];
          q = H[(m + 1) * n + (m + 1)] - z - r - s;
          r = H[(m + 2) * n + (m + 1)];
          s = Math.abs(p) + Math.abs(q) + Math.abs(r);
          p /= s; q /= s; r /= s;
          if (m === l) break;
          if (Math.abs(H[m * n + (m - 1)]) * (Math.abs(q) + Math.abs(r)) <
            eps * (Math.abs(p) * (Math.abs(H[(m - 1) * n + (m - 1)]) + Math.abs(z) + Math.abs(H[(m + 1) * n + (m + 1)])))) {
            break;
          }
          m--;
        }
        for (let i = m + 2; i <= nn; i++) {
          H[i * n + (i - 2)] = 0;
          if (i > m + 2) H[i * n + (i - 3)] = 0;
        }
        for (let k = m; k <= nn - 1; k++) {
          const notlast = k !== nn - 1;
          if (k !== m) {
            p = H[k * n + (k - 1)];
            q = H[(k + 1) * n + (k - 1)];
            r = notlast ? H[(k + 2) * n + (k - 1)] : 0;
            xVal = Math.abs(p) + Math.abs(q) + Math.abs(r);
            if (xVal === 0) continue;
            p /= xVal; q /= xVal; r /= xVal;
          }
          s = Math.sqrt(p * p + q * q + r * r);
          if (p < 0) s = -s;
          if (s !== 0) {
            if (k !== m) H[k * n + (k - 1)] = -s * xVal;
            else if (l !== m) H[k * n + (k - 1)] = -H[k * n + (k - 1)];
            p += s;
            xVal = p / s;
            yVal = q / s;
            z = r / s;
            q /= p;
            r /= p;
            for (let j = k; j < n; j++) {
              p = H[k * n + j] + q * H[(k + 1) * n + j];
              if (notlast) { p += r * H[(k + 2) * n + j]; H[(k + 2) * n + j] -= p * z; }
              H[k * n + j] -= p * xVal;
              H[(k + 1) * n + j] -= p * yVal;
            }
            for (let i = 0; i <= Math.min(nn, k + 3); i++) {
              p = xVal * H[i * n + k] + yVal * H[i * n + (k + 1)];
              if (notlast) { p += z * H[i * n + (k + 2)]; H[i * n + (k + 2)] -= p * r; }
              H[i * n + k] -= p;
              H[i * n + (k + 1)] -= p * q;
            }
            for (let i = 0; i < n; i++) {
              p = xVal * V[i * n + k] + yVal * V[i * n + (k + 1)];
              if (notlast) { p += z * V[i * n + (k + 2)]; V[i * n + (k + 2)] -= p * r; }
              V[i * n + k] -= p;
              V[i * n + (k + 1)] -= p * q;
            }
          }
        }
      }
    }
    if (norm !== 0) {
      for (let k = n - 1; k >= 0; k--) {
        p = d[k];
        q = e[k];
        if (q === 0) {
          let l = k;
          H[k * n + k] = 1;
          for (let i = k - 1; i >= 0; i--) {
            const w = H[i * n + i] - p;
            r = 0;
            for (let j = l; j <= k; j++) r += H[i * n + j] * H[j * n + k];
            if (e[i] < 0) { z = w; s = r; }
            else {
              l = i;
              if (e[i] === 0) {
                H[i * n + k] = w !== 0 ? -r / w : -r / (eps * norm);
              } else {
                const x1 = H[i * n + (i + 1)];
                const y1 = H[(i + 1) * n + i];
                const q1 = (d[i] - p) * (d[i] - p) + e[i] * e[i];
                const t1 = (x1 * s - z * r) / q1;
                H[i * n + k] = t1;
                H[(i + 1) * n + k] = Math.abs(x1) > Math.abs(z) ? (-r - w * t1) / x1 : (-s - y1 * t1) / z;
              }
              const tMax = Math.abs(H[i * n + k]);
              if ((eps * tMax) * tMax > 1) {
                for (let j = i; j <= k; j++) H[j * n + k] /= tMax;
              }
            }
          }
        } else if (q < 0) {
          let l = k - 1;
          if (Math.abs(H[k * n + (k - 1)]) > Math.abs(H[(k - 1) * n + k])) {
            H[(k - 1) * n + (k - 1)] = q / H[k * n + (k - 1)];
            H[(k - 1) * n + k] = -(H[k * n + k] - p) / H[k * n + (k - 1)];
          } else {
            const cd = cdivHumalis(0, -H[(k - 1) * n + k], H[(k - 1) * n + (k - 1)] - p, q);
            H[(k - 1) * n + (k - 1)] = cd[0];
            H[(k - 1) * n + k] = cd[1];
          }
          H[k * n + (k - 1)] = 0;
          H[k * n + k] = 1;
          for (let i = k - 2; i >= 0; i--) {
            let ra = 0, sa = 0;
            for (let j = l; j <= k; j++) {
              ra += H[i * n + j] * H[j * n + (k - 1)];
              sa += H[i * n + j] * H[j * n + k];
            }
            const w = H[i * n + i] - p;
            if (e[i] < 0) { z = w; r = ra; s = sa; }
            else {
              l = i;
              if (e[i] === 0) {
                const cd = cdivHumalis(-ra, -sa, w, q);
                H[i * n + (k - 1)] = cd[0];
                H[i * n + k] = cd[1];
              } else {
                const x1 = H[i * n + (i + 1)];
                const y1 = H[(i + 1) * n + i];
                let vr = (d[i] - p) * (d[i] - p) + e[i] * e[i] - q * q;
                const vi = (d[i] - p) * 2 * q;
                if (vr === 0 && vi === 0) {
                  vr = eps * norm * (Math.abs(w) + Math.abs(q) + Math.abs(x1) + Math.abs(y1) + Math.abs(z));
                }
                const cd = cdivHumalis(x1 * r - z * ra + q * sa, x1 * s - z * sa - q * ra, vr, vi);
                H[i * n + (k - 1)] = cd[0];
                H[i * n + k] = cd[1];
                if (Math.abs(x1) > Math.abs(z) + Math.abs(q)) {
                  H[(i + 1) * n + (k - 1)] = (-ra - w * H[i * n + (k - 1)] + q * H[i * n + k]) / x1;
                  H[(i + 1) * n + k] = (-sa - w * H[i * n + k] - q * H[i * n + (k - 1)]) / x1;
                } else {
                  const cd2 = cdivHumalis(-r - y1 * H[i * n + (k - 1)], -s - y1 * H[i * n + k], z, q);
                  H[(i + 1) * n + (k - 1)] = cd2[0];
                  H[(i + 1) * n + k] = cd2[1];
                }
              }
              const tMax = Math.max(Math.abs(H[i * n + (k - 1)]), Math.abs(H[i * n + k]));
              if ((eps * tMax) * tMax > 1) {
                for (let j = i; j <= k; j++) { H[j * n + (k - 1)] /= tMax; H[j * n + k] /= tMax; }
              }
            }
          }
        }
      }
      for (let j = n - 1; j >= 0; j--) {
        for (let i = 0; i < n; i++) {
          let sum = 0;
          for (let k = 0; k <= j; k++) sum += V[i * n + k] * H[k * n + j];
          V[i * n + j] = sum;
        }
      }
    }
    return { wr: d, wi: e, v: V };
  }

  /** Normalisation canonique (tri, signe, phase, 12 chiffres) des valeurs et vecteurs propres. */
  function normaliserEigenHumalis(x, wr, wi, vPlat, avecVecteurs) {
    const n = x.length;
    let echelle = normeInfMatriceHumalis(x);
    for (let k = 0; k < n; k++) {
      const m = Math.hypot(wr[k], wi[k]);
      if (m > echelle) echelle = m;
    }
    const seuil = echelle * 1e-12;
    const blocs = new Array(0);
    let k = 0;
    while (k < n) {
      let re = Math.abs(wr[k]) <= seuil ? 0 : douzeChiffresHumalis(wr[k]);
      let im = Math.abs(wi[k]) <= seuil ? 0 : douzeChiffresHumalis(wi[k]);
      if (im !== 0 && k + 1 < n) {
        const imPos = Math.abs(im);
        const re2 = Math.abs(wr[k + 1]) <= seuil ? 0 : douzeChiffresHumalis(wr[k + 1]);
        const reMoy = douzeChiffresHumalis((re + re2) / 2);
        const reFin = Math.abs(reMoy) <= seuil ? 0 : reMoy;
        let u = null;
        let w = null;
        if (avecVecteurs) {
          const signeIm = wi[k] < 0 ? -1 : 1;
          u = new Float64Array(n);
          w = new Float64Array(n);
          let n2 = 0;
          for (let i = 0; i < n; i++) {
            u[i] = vPlat[i * n + k];
            w[i] = signeIm * vPlat[i * n + (k + 1)];
            n2 += u[i] * u[i] + w[i] * w[i];
          }
          const nr = Math.sqrt(n2);
          if (nr > 0) for (let i = 0; i < n; i++) { u[i] /= nr; w[i] /= nr; }
          let maxMod = 0;
          for (let i = 0; i < n; i++) {
            const md = Math.hypot(u[i], w[i]);
            if (md > maxMod) maxMod = md;
          }
          if (maxMod > 0) {
            let idx = 0;
            for (let i = 0; i < n; i++) {
              if (Math.hypot(u[i], w[i]) >= maxMod * (1 - 1e-9)) { idx = i; break; }
            }
            const md = Math.hypot(u[idx], w[idx]);
            const c = u[idx] / md;
            const s = w[idx] / md;
            for (let i = 0; i < n; i++) {
              const ui = u[i], wi_ = w[i];
              u[i] = c * ui + s * wi_;
              w[i] = -s * ui + c * wi_;
            }
          }
        }
        blocs.push({ re: reFin, im: imPos, paire: true, u, w });
        k += 2;
      } else {
        let u = null;
        if (avecVecteurs) {
          u = new Float64Array(n);
          let n2 = 0;
          for (let i = 0; i < n; i++) { u[i] = vPlat[i * n + k]; n2 += u[i] * u[i]; }
          const nr = Math.sqrt(n2);
          if (nr > 0) for (let i = 0; i < n; i++) u[i] /= nr;
          let maxAbs = 0;
          for (let i = 0; i < n; i++) if (Math.abs(u[i]) > maxAbs) maxAbs = Math.abs(u[i]);
          if (maxAbs > 0) {
            let idx = 0;
            for (let i = 0; i < n; i++) {
              if (Math.abs(u[i]) >= maxAbs * (1 - 1e-9)) { idx = i; break; }
            }
            if (u[idx] < 0) for (let i = 0; i < n; i++) u[i] = -u[i];
          }
        }
        blocs.push({ re, im: 0, paire: false, u, w: null });
        k += 1;
      }
    }
    for (let i = 1; i < blocs.length; i++) {
      const cle = blocs[i];
      let j = i - 1;
      while (j >= 0 && (blocs[j].re < cle.re || (blocs[j].re === cle.re && blocs[j].im < cle.im))) {
        blocs[j + 1] = blocs[j];
        j--;
      }
      blocs[j + 1] = cle;
    }
    const valeurs = [];
    const vecteurs = avecVecteurs ? matriceVideHumalis(n, n) : null;
    let col = 0;
    for (let b = 0; b < blocs.length; b++) {
      const bl = blocs[b];
      if (bl.paire) {
        valeurs.push({ reelle: bl.re, imaginaire: bl.im });
        valeurs.push({ reelle: bl.re, imaginaire: -bl.im });
        if (avecVecteurs) {
          for (let i = 0; i < n; i++) {
            vecteurs[i][col] = bl.u[i];
            vecteurs[i][col + 1] = bl.w[i];
          }
        }
        col += 2;
      } else {
        valeurs.push({ reelle: bl.re, imaginaire: 0 });
        if (avecVecteurs) {
          for (let i = 0; i < n; i++) vecteurs[i][col] = bl.u[i];
        }
        col += 1;
      }
    }
    if (avecVecteurs) arrondiUnitaireHumalis(vecteurs);
    return { valeurs, vecteurs };
  }

  function calculerEigenHumalis(mot, a, avecVecteurs) {
    const x = matriceCarreeHumalis(mot, a);
    const n = x.length;
    let maxA = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (Math.abs(x[i][j]) > maxA) maxA = Math.abs(x[i][j]);
    let sym = true;
    for (let i = 0; i < n && sym; i++) {
      for (let j = i + 1; j < n; j++) {
        if (Math.abs(x[i][j] - x[j][i]) > 1e-14 * (maxA || 1)) { sym = false; break; }
      }
    }
    const res = sym ? eigenSymetriqueHumalis(x, n) : eigenGeneralHumalis(x, n);
    return normaliserEigenHumalis(x, res.wr, res.wi, res.v, avecVecteurs);
  }

  /** « valeurs propres de m » : liste de fiches { reelle, imaginaire }. */
  function valeursPropresHumalis(a) {
    return calculerEigenHumalis('valeurs propres de', a, false).valeurs;
  }

  /** « vecteurs propres de m » : fiche { valeurs, vecteurs }. */
  function vecteursPropresHumalis(a) {
    return calculerEigenHumalis('vecteurs propres de', a, true);
  }

  /** SVD Golub-Kahan-Reinsch (JAMA/EISPACK) pour matrice m x n avec m >= n. */
  function svdGrandHumalis(a, m, n) {
    const A = new Float64Array(m * n);
    for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) A[i * n + j] = a[i][j];
    const nu = n;
    const s = new Float64Array(n);
    const U = new Float64Array(m * nu);
    const V = new Float64Array(n * n);
    const e = new Float64Array(n);
    const work = new Float64Array(m);
    const nct = Math.min(m - 1, n);
    const nrt = Math.max(0, n - 2);
    for (let k = 0; k < Math.max(nct, nrt); k++) {
      if (k < nct) {
        s[k] = 0;
        for (let i = k; i < m; i++) s[k] = Math.hypot(s[k], A[i * n + k]);
        if (s[k] !== 0) {
          if (A[k * n + k] < 0) s[k] = -s[k];
          for (let i = k; i < m; i++) A[i * n + k] /= s[k];
          A[k * n + k] += 1;
        }
        s[k] = -s[k];
      }
      for (let j = k + 1; j < n; j++) {
        if (k < nct && s[k] !== 0) {
          let t = 0;
          for (let i = k; i < m; i++) t += A[i * n + k] * A[i * n + j];
          t = -t / A[k * n + k];
          for (let i = k; i < m; i++) A[i * n + j] += t * A[i * n + k];
        }
        e[j] = A[k * n + j];
      }
      if (k < nct) {
        for (let i = k; i < m; i++) U[i * nu + k] = A[i * n + k];
      }
      if (k < nrt) {
        e[k] = 0;
        for (let i = k + 1; i < n; i++) e[k] = Math.hypot(e[k], e[i]);
        if (e[k] !== 0) {
          if (e[k + 1] < 0) e[k] = -e[k];
          for (let i = k + 1; i < n; i++) e[i] /= e[k];
          e[k + 1] += 1;
        }
        e[k] = -e[k];
        if (k + 1 < m && e[k] !== 0) {
          for (let i = k + 1; i < m; i++) work[i] = 0;
          for (let j = k + 1; j < n; j++) for (let i = k + 1; i < m; i++) work[i] += e[j] * A[i * n + j];
          for (let j = k + 1; j < n; j++) {
            const t = -e[j] / e[k + 1];
            for (let i = k + 1; i < m; i++) A[i * n + j] += t * work[i];
          }
        }
        for (let i = k + 1; i < n; i++) V[i * n + k] = e[i];
      }
    }
    let p = n;
    if (nct < n) s[nct] = A[nct * n + nct];
    if (nrt + 1 < p) e[nrt] = A[nrt * n + (p - 1)];
    e[p - 1] = 0;
    for (let j = nct; j < nu; j++) {
      for (let i = 0; i < m; i++) U[i * nu + j] = 0;
      U[j * nu + j] = 1;
    }
    for (let k = nct - 1; k >= 0; k--) {
      if (s[k] !== 0) {
        for (let j = k + 1; j < nu; j++) {
          let t = 0;
          for (let i = k; i < m; i++) t += U[i * nu + k] * U[i * nu + j];
          t = -t / U[k * nu + k];
          for (let i = k; i < m; i++) U[i * nu + j] += t * U[i * nu + k];
        }
        for (let i = k; i < m; i++) U[i * nu + k] = -U[i * nu + k];
        U[k * nu + k] += 1;
        for (let i = 0; i < k; i++) U[i * nu + k] = 0;
      } else {
        for (let i = 0; i < m; i++) U[i * nu + k] = 0;
        U[k * nu + k] = 1;
      }
    }
    for (let k = n - 1; k >= 0; k--) {
      if (k < nrt && e[k] !== 0) {
        for (let j = k + 1; j < nu; j++) {
          let t = 0;
          for (let i = k + 1; i < n; i++) t += V[i * n + k] * V[i * n + j];
          t = -t / V[(k + 1) * n + k];
          for (let i = k + 1; i < n; i++) V[i * n + j] += t * V[i * n + k];
        }
      }
      for (let i = 0; i < n; i++) V[i * n + k] = 0;
      V[k * n + k] = 1;
    }
    const pp = p - 1;
    const eps = 2.220446049250313e-16;
    const tiny = 1e-290;
    let iter = 0;
    while (p > 0 && iter < 500) {
      let k = p - 2;
      let kase = 0;
      for (; k >= -1; k--) {
        if (k === -1) break;
        if (Math.abs(e[k]) <= tiny + eps * (Math.abs(s[k]) + Math.abs(s[k + 1]))) { e[k] = 0; break; }
      }
      if (k === p - 2) {
        kase = 4;
      } else {
        let ks = p - 1;
        for (; ks >= k; ks--) {
          if (ks === k) break;
          const t = (ks !== p ? Math.abs(e[ks]) : 0) + (ks !== k + 1 ? Math.abs(e[ks - 1]) : 0);
          if (Math.abs(s[ks]) <= tiny + eps * t) { s[ks] = 0; break; }
        }
        if (ks === k) kase = 3;
        else if (ks === p - 1) kase = 1;
        else { kase = 2; k = ks; }
      }
      k++;
      if (kase === 1) {
        let f = e[p - 2];
        e[p - 2] = 0;
        for (let j = p - 2; j >= k; j--) {
          const t = Math.hypot(s[j], f);
          const cs = s[j] / t;
          const sn = f / t;
          s[j] = t;
          if (j !== k) { f = -sn * e[j - 1]; e[j - 1] = cs * e[j - 1]; }
          for (let i = 0; i < n; i++) {
            const tv = cs * V[i * n + j] + sn * V[i * n + (p - 1)];
            V[i * n + (p - 1)] = -sn * V[i * n + j] + cs * V[i * n + (p - 1)];
            V[i * n + j] = tv;
          }
        }
      } else if (kase === 2) {
        let f = e[k - 1];
        e[k - 1] = 0;
        for (let j = k; j < p; j++) {
          const t = Math.hypot(s[j], f);
          const cs = s[j] / t;
          const sn = f / t;
          s[j] = t;
          f = -sn * e[j];
          e[j] = cs * e[j];
          for (let i = 0; i < m; i++) {
            const tu = cs * U[i * nu + j] + sn * U[i * nu + (k - 1)];
            U[i * nu + (k - 1)] = -sn * U[i * nu + j] + cs * U[i * nu + (k - 1)];
            U[i * nu + j] = tu;
          }
        }
      } else if (kase === 3) {
        const scale = Math.max(Math.abs(s[p - 1]), Math.abs(s[p - 2]), Math.abs(e[p - 2]), Math.abs(s[k]), Math.abs(e[k]));
        const sp = s[p - 1] / scale, spm1 = s[p - 2] / scale, epm1 = e[p - 2] / scale;
        const sk = s[k] / scale, ek = e[k] / scale;
        const b = ((spm1 + sp) * (spm1 - sp) + epm1 * epm1) / 2;
        const c = (sp * epm1) * (sp * epm1);
        let shift = 0;
        if (b !== 0 || c !== 0) {
          shift = Math.sqrt(b * b + c);
          if (b < 0) shift = -shift;
          shift = c / (b + shift);
        }
        let f = (sk + sp) * (sk - sp) + shift;
        let g = sk * ek;
        for (let j = k; j < p - 1; j++) {
          let t = Math.hypot(f, g);
          let cs = f / t, sn = g / t;
          if (j !== k) e[j - 1] = t;
          f = cs * s[j] + sn * e[j];
          e[j] = cs * e[j] - sn * s[j];
          g = sn * s[j + 1];
          s[j + 1] = cs * s[j + 1];
          for (let i = 0; i < n; i++) {
            const tv = cs * V[i * n + j] + sn * V[i * n + (j + 1)];
            V[i * n + (j + 1)] = -sn * V[i * n + j] + cs * V[i * n + (j + 1)];
            V[i * n + j] = tv;
          }
          t = Math.hypot(f, g);
          cs = f / t; sn = g / t;
          s[j] = t;
          f = cs * e[j] + sn * s[j + 1];
          s[j + 1] = -sn * e[j] + cs * s[j + 1];
          g = sn * e[j + 1];
          e[j + 1] = cs * e[j + 1];
          for (let i = 0; i < m; i++) {
            const tu = cs * U[i * nu + j] + sn * U[i * nu + (j + 1)];
            U[i * nu + (j + 1)] = -sn * U[i * nu + j] + cs * U[i * nu + (j + 1)];
            U[i * nu + j] = tu;
          }
        }
        e[p - 2] = f;
        iter++;
      } else {
        if (s[k] <= 0) {
          s[k] = s[k] < 0 ? -s[k] : 0;
          for (let i = 0; i <= pp; i++) V[i * n + k] = -V[i * n + k];
        }
        while (k < pp) {
          if (s[k] >= s[k + 1]) break;
          let t = s[k]; s[k] = s[k + 1]; s[k + 1] = t;
          for (let i = 0; i < n; i++) { t = V[i * n + (k + 1)]; V[i * n + (k + 1)] = V[i * n + k]; V[i * n + k] = t; }
          for (let i = 0; i < m; i++) { t = U[i * nu + (k + 1)]; U[i * nu + (k + 1)] = U[i * nu + k]; U[i * nu + k] = t; }
          k++;
        }
        iter = 0;
        p--;
      }
    }
    return { u: U, s, v: V };
  }

  /** « decomposition svd de m » : A = U * diag(valeurs) * Vt (mode économique, signes canoniques). */
  function decompositionSvdHumalis(a) {
    const x = matriceLueHumalis('decomposition svd de', a);
    const m = x.length;
    const n = x[0].length;
    const k = m < n ? m : n;
    let uMat;
    let vtMat;
    let sArr;
    if (m >= n) {
      const r = svdGrandHumalis(x, m, n);
      uMat = matriceVideHumalis(m, k);
      vtMat = matriceVideHumalis(k, n);
      sArr = new Array(k);
      for (let i = 0; i < m; i++) for (let j = 0; j < k; j++) uMat[i][j] = r.u[i * k + j];
      for (let j = 0; j < k; j++) {
        sArr[j] = r.s[j];
        for (let i = 0; i < n; i++) vtMat[j][i] = r.v[i * n + j];
      }
    } else {
      const xt = matriceVideHumalis(n, m);
      for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) xt[j][i] = x[i][j];
      const r = svdGrandHumalis(xt, n, m);
      uMat = matriceVideHumalis(m, k);
      vtMat = matriceVideHumalis(k, n);
      sArr = new Array(k);
      for (let i = 0; i < m; i++) for (let j = 0; j < k; j++) uMat[i][j] = r.v[i * k + j];
      for (let j = 0; j < k; j++) {
        sArr[j] = r.s[j];
        for (let i = 0; i < n; i++) vtMat[j][i] = r.u[i * k + j];
      }
    }
    // Signe canonique : plus grande composante en valeur absolue (premier indice) de chaque colonne de U > 0.
    for (let j = 0; j < k; j++) {
      let maxAbs = 0;
      for (let i = 0; i < m; i++) if (Math.abs(uMat[i][j]) > maxAbs) maxAbs = Math.abs(uMat[i][j]);
      if (maxAbs > 0) {
        let idx = 0;
        for (let i = 0; i < m; i++) {
          if (Math.abs(uMat[i][j]) >= maxAbs * (1 - 1e-9)) { idx = i; break; }
        }
        if (uMat[idx][j] < 0) {
          for (let i = 0; i < m; i++) uMat[i][j] = -uMat[i][j];
          for (let c = 0; c < n; c++) vtMat[j][c] = -vtMat[j][c];
        }
      }
    }
    const sMax = sArr[0] || 0;
    for (let j = 0; j < k; j++) {
      sArr[j] = Math.abs(sArr[j]) <= sMax * 1e-13 ? 0 : douzeChiffresHumalis(sArr[j]);
    }
    return { u: arrondiUnitaireHumalis(uMat), valeurs: sArr, vt: arrondiUnitaireHumalis(vtMat) };
  }
`;
