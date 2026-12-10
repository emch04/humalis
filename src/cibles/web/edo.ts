/**
 * Équations différentielles ordinaires (Z2.6) pour les cibles JavaScript (web, programme Node, serveur) :
 * - resoudre equation differentielle f depuis y0 de t0 a t1 avec pas h [methode raide]
 *
 * Mode standard : Dormand-Prince RK45 adaptatif (ordre 5(4), rtol = 1e-9, atol = 1e-11).
 * Mode raide : SDIRK3(2) Alexander L-stable (ordre 3(2), Jacobienne par différences finies,
 *   factorisation LU avec pivotage partiel et itérations de Newton simplifiées, rtol = 1e-7, atol = 1e-10).
 *
 * Compatible TypeScript strict via generalisteTs() : 2 espaces d'indentation,
 * aucune arrow function non typée, aucune variable initialisée à [] puis auto-assignée.
 */
export const EDO_JS = String.raw`
  function luFactoriserEdoHumalis(mat, piv, n) {
    for (let i = 0; i < n; i++) piv[i] = i;
    for (let k = 0; k < n; k++) {
      let maxR = k;
      let maxV = Math.abs(mat[k * n + k]);
      for (let i = k + 1; i < n; i++) {
        const av = Math.abs(mat[i * n + k]);
        if (av > maxV) { maxV = av; maxR = i; }
      }
      if (maxV === 0 || !Number.isFinite(maxV)) return false;
      if (maxR !== k) {
        const tp = piv[k]; piv[k] = piv[maxR]; piv[maxR] = tp;
        for (let j = 0; j < n; j++) {
          const tmp = mat[k * n + j];
          mat[k * n + j] = mat[maxR * n + j];
          mat[maxR * n + j] = tmp;
        }
      }
      const diag = mat[k * n + k];
      // Les zéros exacts de la ligne pivot ne contribuent pas à l'élimination.
      let dernier = n - 1;
      while (dernier > k && mat[k * n + dernier] === 0) dernier--;
      for (let i = k + 1; i < n; i++) {
        const coef = mat[i * n + k];
        if (coef === 0) continue;
        const f = coef / diag;
        mat[i * n + k] = f;
        for (let j = k + 1; j <= dernier; j++) mat[i * n + j] -= f * mat[k * n + j];
      }
    }
    return true;
  }

  function luResoudreEdoHumalis(lu, piv, rhs, out, n) {
    for (let i = 0; i < n; i++) out[i] = rhs[piv[i]];
    for (let i = 1; i < n; i++) {
      let s = out[i];
      for (let j = 0; j < i; j++) s -= lu[i * n + j] * out[j];
      out[i] = s;
    }
    for (let i = n - 1; i >= 0; i--) {
      let s = out[i];
      for (let j = i + 1; j < n; j++) s -= lu[i * n + j] * out[j];
      out[i] = s / lu[i * n + i];
    }
  }

  function evaluerEdoHumalis(f, t, y, out, n) {
    const yl = new Array(n);
    for (let i = 0; i < n; i++) yl[i] = y[i];
    const brut = f(t, yl);
    if (!Array.isArray(brut) || brut.length !== n) {
      throw new RangeError('« resoudre equation differentielle » : la fonction dérivée doit rendre une liste de ' + n + ' nombres.');
    }
    for (let i = 0; i < n; i++) {
      const v = nombreLuHumalis('resoudre equation differentielle', brut[i]);
      if (!Number.isFinite(v)) {
        throw new RangeError("« resoudre equation differentielle » : la résolution n'a pas convergé (essayez avec « methode raide » ou un pas plus petit).");
      }
      out[i] = v;
    }
  }

  function avancerRk45EdoHumalis(f, y, tDepart, tCible, n, compteur) {
    const rtol = 1e-9;
    const atol = 1e-11;
    let t = tDepart;
    let h = Math.min(tCible - t, Math.max((tCible - t) * 0.05, 1e-6));
    const k1 = new Float64Array(n);
    const k2 = new Float64Array(n);
    const k3 = new Float64Array(n);
    const k4 = new Float64Array(n);
    const k5 = new Float64Array(n);
    const k6 = new Float64Array(n);
    const k7 = new Float64Array(n);
    const yt = new Float64Array(n);
    const yNew = new Float64Array(n);
    evaluerEdoHumalis(f, t, y, k1, n);
    while (t < tCible - 1e-15) {
      if (compteur.pas >= 200000) {
        throw new RangeError("« resoudre equation differentielle » : la résolution n'a pas convergé (essayez avec « methode raide » ou un pas plus petit).");
      }
      if (t + h > tCible) h = tCible - t;
      for (let i = 0; i < n; i++) yt[i] = y[i] + h * (0.2 * k1[i]);
      evaluerEdoHumalis(f, t + 0.2 * h, yt, k2, n);
      for (let i = 0; i < n; i++) yt[i] = y[i] + h * ((3 / 40) * k1[i] + (9 / 40) * k2[i]);
      evaluerEdoHumalis(f, t + 0.3 * h, yt, k3, n);
      for (let i = 0; i < n; i++) yt[i] = y[i] + h * ((44 / 45) * k1[i] - (56 / 15) * k2[i] + (32 / 9) * k3[i]);
      evaluerEdoHumalis(f, t + 0.8 * h, yt, k4, n);
      for (let i = 0; i < n; i++) yt[i] = y[i] + h * ((19372 / 6561) * k1[i] - (25360 / 2187) * k2[i] + (64448 / 6561) * k3[i] - (212 / 729) * k4[i]);
      evaluerEdoHumalis(f, t + (8 / 9) * h, yt, k5, n);
      for (let i = 0; i < n; i++) yt[i] = y[i] + h * ((9017 / 3168) * k1[i] - (355 / 33) * k2[i] + (46732 / 5247) * k3[i] + (49 / 176) * k4[i] - (5103 / 18656) * k5[i]);
      evaluerEdoHumalis(f, t + h, yt, k6, n);
      for (let i = 0; i < n; i++) yNew[i] = y[i] + h * ((35 / 384) * k1[i] + (500 / 1113) * k3[i] + (125 / 192) * k4[i] - (2187 / 6784) * k5[i] + (11 / 84) * k6[i]);
      evaluerEdoHumalis(f, t + h, yNew, k7, n);
      let errSq = 0;
      for (let i = 0; i < n; i++) {
        const e = h * ((71 / 57600) * k1[i] - (71 / 16695) * k3[i] + (71 / 1920) * k4[i] - (17253 / 339200) * k5[i] + (22 / 525) * k6[i] - (1 / 40) * k7[i]);
        const sc = atol + rtol * Math.max(Math.abs(y[i]), Math.abs(yNew[i]));
        const r = e / sc;
        errSq += r * r;
      }
      const err = Math.sqrt(errSq / n);
      compteur.pas++;
      if (err <= 1 || h <= 1e-14) {
        t += h;
        for (let i = 0; i < n; i++) { y[i] = yNew[i]; k1[i] = k7[i]; }
        const fac = Math.min(5, Math.max(0.2, 0.9 * puissanceExacteHumalis(err + 1e-16, -0.2)));
        h *= fac;
      } else {
        const fac = Math.max(0.1, 0.9 * puissanceExacteHumalis(err, -0.25));
        h *= fac;
      }
    }
  }

  function avancerSdirk3EdoHumalis(f, y, tDepart, tCible, n, compteur) {
    const gamma = 0.43586652150845899941601945119356;
    const c1 = gamma;
    const c2 = (1 + gamma) * 0.5;
    const b1 = -(6 * gamma * gamma - 16 * gamma + 1) * 0.25;
    const b2 = (6 * gamma * gamma - 20 * gamma + 5) * 0.25;
    const b3 = gamma;
    const bhat2 = (0.5 - c1) / (c2 - c1);
    const bhat1 = 1 - bhat2;
    const rtol = 1e-7;
    const atol = 1e-10;
    let t = tDepart;
    let h = Math.min(tCible - t, Math.min((tCible - t) * 0.01, 1e-3));
    if (h <= 0) h = tCible - t;
    const f0 = new Float64Array(n);
    const fp = new Float64Array(n);
    const yp = new Float64Array(n);
    const J = new Float64Array(n * n);
    const M = new Float64Array(n * n);
    const piv = new Int32Array(n);
    const rhs = new Float64Array(n);
    const res = new Float64Array(n);
    const dY = new Float64Array(n);
    const F = new Float64Array(n);
    const Y1 = new Float64Array(n);
    const Y2 = new Float64Array(n);
    const Y3 = new Float64Array(n);
    const k1 = new Float64Array(n);
    const k2 = new Float64Array(n);
    const k3 = new Float64Array(n);
    while (t < tCible - 1e-15) {
      if (compteur.pas >= 200000) {
        throw new RangeError("« resoudre equation differentielle » : la résolution n'a pas convergé (essayez avec « methode raide » ou un pas plus petit).");
      }
      if (t + h > tCible) h = tCible - t;
      evaluerEdoHumalis(f, t, y, f0, n);
      for (let j = 0; j < n; j++) {
        for (let i = 0; i < n; i++) yp[i] = y[i];
        const eps = 1e-8 * Math.max(Math.abs(y[j]), 1);
        yp[j] += eps;
        evaluerEdoHumalis(f, t, yp, fp, n);
        for (let i = 0; i < n; i++) J[i * n + j] = (fp[i] - f0[i]) / eps;
      }
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) M[i * n + j] = (i === j ? 1 : 0) - gamma * h * J[i * n + j];
      }
      if (!luFactoriserEdoHumalis(M, piv, n)) {
        h *= 0.25;
        compteur.pas++;
        continue;
      }
      let ok = true;
      for (let etape = 1; etape <= 3; etape++) {
        const tc = etape === 1 ? t + c1 * h : etape === 2 ? t + c2 * h : t + h;
        const Y = etape === 1 ? Y1 : etape === 2 ? Y2 : Y3;
        const kOut = etape === 1 ? k1 : etape === 2 ? k2 : k3;
        for (let i = 0; i < n; i++) {
          if (etape === 1) {
            rhs[i] = y[i];
            Y[i] = y[i] + c1 * h * f0[i];
          } else if (etape === 2) {
            rhs[i] = y[i] + (c2 - gamma) * h * k1[i];
            Y[i] = Y1[i];
          } else {
            rhs[i] = y[i] + h * (b1 * k1[i] + b2 * k2[i]);
            Y[i] = Y2[i];
          }
        }
        let conv = false;
        for (let it = 0; it < 12; it++) {
          evaluerEdoHumalis(f, tc, Y, F, n);
          for (let i = 0; i < n; i++) res[i] = -(Y[i] - rhs[i] - gamma * h * F[i]);
          luResoudreEdoHumalis(M, piv, res, dY, n);
          let maxR = 0;
          for (let i = 0; i < n; i++) {
            Y[i] += dY[i];
            const r = Math.abs(dY[i]) / (atol + rtol * Math.abs(Y[i]));
            if (r > maxR) maxR = r;
          }
          if (maxR < 1e-2) { conv = true; break; }
        }
        if (!conv && h > 1e-13) { ok = false; break; }
        evaluerEdoHumalis(f, tc, Y, kOut, n);
      }
      compteur.pas++;
      if (!ok) { h *= 0.25; continue; }
      let errSq = 0;
      for (let i = 0; i < n; i++) {
        const ev = h * ((b1 - bhat1) * k1[i] + (b2 - bhat2) * k2[i] + b3 * k3[i]);
        const sc = atol + rtol * Math.max(Math.abs(y[i]), Math.abs(Y3[i]));
        const r = ev / sc;
        errSq += r * r;
      }
      const err = Math.sqrt(errSq / n);
      if (err <= 1 || h <= 1e-14) {
        t += h;
        for (let i = 0; i < n; i++) y[i] = Y3[i];
        const fac = Math.min(5, Math.max(0.2, 0.9 * puissanceExacteHumalis(err + 1e-16, -1 / 3)));
        h *= fac;
      } else {
        const fac = Math.max(0.1, 0.9 * puissanceExacteHumalis(err, -1 / 3));
        h *= fac;
      }
    }
  }

  function resoudreEdoHumalis(f, y0Brut, t0Brut, t1Brut, pasBrut, raide) {
    if (typeof f !== 'function') {
      throw new TypeError('« resoudre equation differentielle » attend une fonction dérivée f(t, y).');
    }
    const y0 = nombresStatHumalis('resoudre equation differentielle', y0Brut);
    if (y0.length === 0) {
      throw new RangeError('« resoudre equation differentielle » attend un état initial non vide (liste de nombres).');
    }
    const t0 = nombreLuHumalis('resoudre equation differentielle', t0Brut);
    const t1 = nombreLuHumalis('resoudre equation differentielle', t1Brut);
    const pas = nombreLuHumalis('resoudre equation differentielle', pasBrut);
    if (!Number.isFinite(pas) || pas <= 0) {
      throw new RangeError('« resoudre equation differentielle » attend un pas strictement positif.');
    }
    if (!Number.isFinite(t0) || !Number.isFinite(t1) || t1 < t0) {
      throw new RangeError('« resoudre equation differentielle » attend un temps de fin supérieur ou égal au temps de départ.');
    }
    const n = y0.length;
    const y = new Float64Array(n);
    for (let i = 0; i < n; i++) y[i] = y0[i];
    const nb = Math.floor((t1 - t0) / pas + 1e-12);
    const temps = new Array(0);
    for (let k = 0; k <= nb; k++) {
      const tk = k === nb && Math.abs(t0 + k * pas - t1) <= 1e-12 * pas ? t1 : Math.min(t0 + k * pas, t1);
      temps.push(tk);
    }
    if (t1 - temps[temps.length - 1] > 1e-12 * pas) temps.push(t1);
    const trajectoire = new Array(temps.length);
    const yInit = new Array(n);
    for (let i = 0; i < n; i++) yInit[i] = arrondirStatHumalis(y[i]);
    trajectoire[0] = { t: arrondirStatHumalis(temps[0]), y: yInit };
    const compteur = { pas: 0 };
    for (let idx = 1; idx < temps.length; idx++) {
      if (raide) avancerSdirk3EdoHumalis(f, y, temps[idx - 1], temps[idx], n, compteur);
      else avancerRk45EdoHumalis(f, y, temps[idx - 1], temps[idx], n, compteur);
      const yPt = new Array(n);
      for (let i = 0; i < n; i++) yPt[i] = arrondirStatHumalis(y[i]);
      trajectoire[idx] = { t: arrondirStatHumalis(temps[idx]), y: yPt };
    }
    return trajectoire;
  }
`;
