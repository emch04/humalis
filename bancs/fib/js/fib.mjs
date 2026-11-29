// Fibonacci récursif en JavaScript (Node). Usage : node fib.mjs <n>
function fib(n) {
  if (n < 2) return n;
  return fib(n - 1) + fib(n - 2);
}

const n = Number(process.argv[2]);
const debut = process.hrtime.bigint();
const r = fib(n);
const ms = Number(process.hrtime.bigint() - debut) / 1e6;
console.log(`fib=${r} calcul_ms=${ms.toFixed(3)}`);
