// Le banc de tri en JavaScript (Node), écrit à la main.
// Usage : node tri.mjs <standard|fusion|type> <fichier.bin>
import { readFileSync } from 'node:fs';

function triFusion(nombres) {
  const n = nombres.length;
  const source = nombres.slice();
  const but = new Array(n).fill(0);
  let largeur = 1;
  while (largeur < n) {
    // Passe 1 : source → but.
    for (let debut = 0; debut < n; ) {
      const milieu = Math.min(debut + largeur, n);
      const fin = Math.min(debut + 2 * largeur, n);
      let i = debut, j = milieu;
      for (let k = debut; k < fin; k++) {
        if (j >= fin || (i < milieu && source[i] <= source[j])) but[k] = source[i++];
        else but[k] = source[j++];
      }
      debut = fin;
    }
    largeur *= 2;
    if (largeur >= n) return but;
    // Passe 2 : but → source.
    for (let debut = 0; debut < n; ) {
      const milieu = Math.min(debut + largeur, n);
      const fin = Math.min(debut + 2 * largeur, n);
      let i = debut, j = milieu;
      for (let k = debut; k < fin; k++) {
        if (j >= fin || (i < milieu && but[i] <= but[j])) source[k] = but[i++];
        else source[k] = but[j++];
      }
      debut = fin;
    }
    largeur *= 2;
  }
  return source;
}

const [sorte, fichier] = process.argv.slice(2);
const brut = readFileSync(fichier);
const entiers = new Int32Array(brut.buffer, brut.byteOffset, brut.length / 4);
// « standard » et « fusion » : un tableau ordinaire, comme une liste Humalis ; « type » : le tableau typé, trié en natif.
const nombres = sorte === 'type' ? entiers.slice() : Array.from(entiers);
const debut = process.hrtime.bigint();
const triee = sorte === 'fusion' ? triFusion(nombres) : sorte === 'type' ? nombres.sort() : nombres.sort((a, b) => a - b);
const ms = Number(process.hrtime.bigint() - debut) / 1e6;
let somme = 0;
for (let i = 0; i < triee.length; i++) {
  if (i > 0 && triee[i - 1] > triee[i]) throw new Error(`pas trié à la position ${i}`);
  somme = (somme * 31 + triee[i]) % 1000000007;
}
console.log(`n=${triee.length} somme=${somme} tri_ms=${ms.toFixed(3)}`);
