/**
 * Transformée de Fourier (Z2.5) pour les cibles JavaScript (web, programme Node, serveur) :
 * - transformee de fourier de signal : liste de { amplitude, imaginaire, phase, reelle }
 * - spectre de signal : liste des amplitudes |X_k|
 * - transformee inverse de fourier de spectre : liste de nombres réels reconstruits
 *
 * Algorithme Cooley-Tukey radix-2 + Bluestein O(N log N) pour toutes tailles N >= 1.
 * Compatible TypeScript strict via generalisteTs() : 2 espaces d'indentation,
 * aucune arrow function non typée, tableaux alloués par Float64Array / new Array(n).
 */
export const FOURIER_JS = String.raw`
  function fftRadix2Humalis(re, im, n, inverse) {
    let j = 0;
    for (let i = 1; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) {
        const tr = re[i]; re[i] = re[j]; re[j] = tr;
        const ti = im[i]; im[i] = im[j]; im[j] = ti;
      }
    }
    const signe = inverse ? 1 : -1;
    for (let len = 2; len <= n; len <<= 1) {
      const ang = (signe * 2 * Math.PI) / len;
      const wlenRe = cosinusExactHumalis(ang);
      const wlenIm = sinusExactHumalis(ang);
      const demi = len >> 1;
      for (let i = 0; i < n; i += len) {
        let wRe = 1;
        let wIm = 0;
        for (let k = 0; k < demi; k++) {
          const idx1 = i + k;
          const idx2 = idx1 + demi;
          const uRe = re[idx1];
          const uIm = im[idx1];
          const vRe = re[idx2] * wRe - im[idx2] * wIm;
          const vIm = re[idx2] * wIm + im[idx2] * wRe;
          re[idx1] = uRe + vRe;
          im[idx1] = uIm + vIm;
          re[idx2] = uRe - vRe;
          im[idx2] = uIm - vIm;
          const nwRe = wRe * wlenRe - wIm * wlenIm;
          wIm = wRe * wlenIm + wIm * wlenRe;
          wRe = nwRe;
        }
      }
    }
  }

  function fftComplexeHumalis(re, im, n, inverse) {
    if (n <= 1) return;
    if ((n & (n - 1)) === 0) {
      fftRadix2Humalis(re, im, n, inverse);
      return;
    }
    let m = 1;
    while (m < 2 * n - 1) m <<= 1;
    const signe = inverse ? 1 : -1;
    const cosT = new Float64Array(n);
    const sinT = new Float64Array(n);
    const deuxN = 2 * n;
    for (let k = 0; k < n; k++) {
      const k2 = (k * k) % deuxN;
      const ang = (signe * Math.PI * k2) / n;
      cosT[k] = cosinusExactHumalis(ang);
      sinT[k] = sinusExactHumalis(ang);
    }
    const aRe = new Float64Array(m);
    const aIm = new Float64Array(m);
    const bRe = new Float64Array(m);
    const bIm = new Float64Array(m);
    for (let k = 0; k < n; k++) {
      aRe[k] = re[k] * cosT[k] - im[k] * sinT[k];
      aIm[k] = re[k] * sinT[k] + im[k] * cosT[k];
    }
    bRe[0] = cosT[0];
    bIm[0] = -sinT[0];
    for (let k = 1; k < n; k++) {
      bRe[k] = cosT[k];
      bIm[k] = -sinT[k];
      bRe[m - k] = cosT[k];
      bIm[m - k] = -sinT[k];
    }
    fftRadix2Humalis(aRe, aIm, m, false);
    fftRadix2Humalis(bRe, bIm, m, false);
    for (let k = 0; k < m; k++) {
      const nr = aRe[k] * bRe[k] - aIm[k] * bIm[k];
      const ni = aRe[k] * bIm[k] + aIm[k] * bRe[k];
      aRe[k] = nr;
      aIm[k] = ni;
    }
    fftRadix2Humalis(aRe, aIm, m, true);
    for (let k = 0; k < n; k++) {
      const cr = aRe[k] / m;
      const ci = aIm[k] / m;
      re[k] = cr * cosT[k] - ci * sinT[k];
      im[k] = cr * sinT[k] + ci * cosT[k];
    }
  }

  function transformeeFourierHumalis(liste) {
    const xs = nombresLusHumalis('transformee de fourier de', liste);
    const n = xs.length;
    const re = new Float64Array(n);
    const im = new Float64Array(n);
    for (let i = 0; i < n; i++) re[i] = xs[i];
    fftComplexeHumalis(re, im, n, false);
    let maxAmp = 0;
    for (let i = 0; i < n; i++) {
      const a = Math.hypot(re[i], im[i]);
      if (a > maxAmp) maxAmp = a;
    }
    const seuil = maxAmp * 1e-12;
    const res = new Array(n);
    for (let i = 0; i < n; i++) {
      let r = Math.abs(re[i]) <= seuil ? 0 : re[i];
      let g = Math.abs(im[i]) <= seuil ? 0 : im[i];
      let amp = Math.hypot(r, g);
      if (amp <= seuil) { r = 0; g = 0; amp = 0; }
      const ph = r === 0 && g === 0 ? 0 : atan2ExactHumalis(g, r);
      res[i] = {
        amplitude: arrondirStatHumalis(amp),
        imaginaire: arrondirStatHumalis(g),
        phase: arrondirStatHumalis(ph),
        reelle: arrondirStatHumalis(r),
      };
    }
    return res;
  }

  function spectreHumalis(liste) {
    const xs = nombresLusHumalis('spectre de', liste);
    const n = xs.length;
    const re = new Float64Array(n);
    const im = new Float64Array(n);
    for (let i = 0; i < n; i++) re[i] = xs[i];
    fftComplexeHumalis(re, im, n, false);
    let maxAmp = 0;
    const amps = new Array(n);
    for (let i = 0; i < n; i++) {
      const a = Math.hypot(re[i], im[i]);
      amps[i] = a;
      if (a > maxAmp) maxAmp = a;
    }
    const seuil = maxAmp * 1e-12;
    for (let i = 0; i < n; i++) {
      amps[i] = amps[i] <= seuil ? 0 : arrondirStatHumalis(amps[i]);
    }
    return amps;
  }

  function transformeeInverseFourierHumalis(liste) {
    const pts = collectionLueHumalis('transformee inverse de fourier de', liste);
    const n = pts.length;
    if (n === 0) {
      throw new RangeError('« transformee inverse de fourier de » attend une liste non vide de points (avec reelle et imaginaire) ; celle-ci est vide.');
    }
    const re = new Float64Array(n);
    const im = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const pt = pts[i];
      if (!pt || typeof pt !== 'object' || !('reelle' in pt) || !('imaginaire' in pt)) {
        throw new TypeError('« transformee inverse de fourier de » attend une liste de points avec « reelle » et « imaginaire ».');
      }
      re[i] = nombreLuHumalis('transformee inverse de fourier de', pt.reelle);
      im[i] = nombreLuHumalis('transformee inverse de fourier de', pt.imaginaire);
    }
    fftComplexeHumalis(re, im, n, true);
    let maxVal = 0;
    for (let i = 0; i < n; i++) {
      re[i] /= n;
      const a = Math.abs(re[i]);
      if (a > maxVal) maxVal = a;
    }
    const seuil = maxVal * 1e-12;
    const res = new Array(n);
    for (let i = 0; i < n; i++) {
      res[i] = Math.abs(re[i]) <= seuil ? 0 : arrondirStatHumalis(re[i]);
    }
    return res;
  }
`;
