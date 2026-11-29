// Données communes à tous les langages : N entiers de 0 à 999 999 999,
// tirés par xorshift32 (graine fixe), écrits en int32 petit-boutiste, sans en-tête.
// Usage : node generer-donnees.mjs <N> <fichier>
import { writeFileSync } from 'node:fs';

const n = Number(process.argv[2]);
const fichier = process.argv[3];
if (!Number.isInteger(n) || n <= 0 || !fichier) {
  console.error('usage : node generer-donnees.mjs <N> <fichier>');
  process.exit(2);
}
const valeurs = new Int32Array(n);
let x = 2463534242 >>> 0;
for (let i = 0; i < n; i++) {
  x ^= x << 13; x >>>= 0;
  x ^= x >>> 17;
  x ^= x << 5; x >>>= 0;
  valeurs[i] = x % 1000000000;
}
writeFileSync(fichier, Buffer.from(valeurs.buffer));
