// spectral-norm en JavaScript (Node). Usage : node spectral.mjs <n>
function coefficient(i, j) {
  return 1 / (((i + j) * (i + j + 1)) / 2 + i + 1);
}

function aFois(u) {
  const n = u.length;
  const v = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    let somme = 0;
    for (let j = 0; j < n; j++) somme += coefficient(i, j) * u[j];
    v[i] = somme;
  }
  return v;
}

function transposeeFois(u) {
  const n = u.length;
  const v = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    let somme = 0;
    for (let j = 0; j < n; j++) somme += coefficient(j, i) * u[j];
    v[i] = somme;
  }
  return v;
}

function spectral(n) {
  let u = new Array(n).fill(1);
  let v = new Array(n).fill(0);
  for (let k = 0; k < 10; k++) {
    v = transposeeFois(aFois(u));
    u = transposeeFois(aFois(v));
  }
  let vbv = 0;
  let vv = 0;
  for (let i = 0; i < n; i++) {
    vbv += u[i] * v[i];
    vv += v[i] * v[i];
  }
  return Math.sqrt(vbv / vv);
}

const n = Number(process.argv[2]);
const debut = process.hrtime.bigint();
const r = spectral(n);
const ms = Number(process.hrtime.bigint() - debut) / 1e6;
console.log(`resultat=${r.toFixed(9)} calcul_ms=${ms.toFixed(3)}`);
