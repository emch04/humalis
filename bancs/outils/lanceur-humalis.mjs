// Le lanceur des bancs Humalis. Humalis n'a pas encore de programme en ligne de commande :
// ce lanceur lit le fichier, appelle la fonction écrite en Humalis (compilée puis assemblée,
// comme sur un site construit), et écrit le résultat. Tout le calcul mesuré est celui de Humalis.
// Usage : node lanceur-humalis.mjs <fonctions.mjs> tri <standard|fusion> <fichier.bin>
//         node lanceur-humalis.mjs <fonctions.mjs> fib <n>
//         node lanceur-humalis.mjs <fonctions.mjs> arbres <n>
//         node lanceur-humalis.mjs <fonctions.mjs> spectral <n>
//         node lanceur-humalis.mjs <fonctions.mjs> bonjour
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const [fichierFonctions, banc, ...args] = process.argv.slice(2);
const f = await import(pathToFileURL(fichierFonctions).href);

if (banc === 'tri') {
  const [sorte, donnees] = args;
  const brut = readFileSync(donnees);
  const entiers = new Int32Array(brut.buffer, brut.byteOffset, brut.length / 4);
  // Une liste Humalis est un tableau JavaScript ordinaire.
  const nombres = Array.from(entiers);
  const debut = process.hrtime.bigint();
  const triee = sorte === 'fusion' ? f.triFusion(nombres) : f.triStandard(nombres);
  const ms = Number(process.hrtime.bigint() - debut) / 1e6;
  let somme = 0;
  for (let i = 0; i < triee.length; i++) {
    if (i > 0 && triee[i - 1] > triee[i]) throw new Error(`pas trié à la position ${i}`);
    somme = (somme * 31 + triee[i]) % 1000000007;
  }
  console.log(`n=${triee.length} somme=${somme} tri_ms=${ms.toFixed(3)}`);
} else if (banc === 'fib') {
  const n = Number(args[0]);
  const debut = process.hrtime.bigint();
  const r = f.fib(n);
  const ms = Number(process.hrtime.bigint() - debut) / 1e6;
  console.log(`fib=${r} calcul_ms=${ms.toFixed(3)}`);
} else if (banc === 'arbres' || banc === 'spectral') {
  const n = Number(args[0]);
  const debut = process.hrtime.bigint();
  const r = f[banc](n);
  const ms = Number(process.hrtime.bigint() - debut) / 1e6;
  console.log(`resultat=${banc === 'spectral' ? r.toFixed(9) : r} calcul_ms=${ms.toFixed(3)}`);
} else if (banc === 'bonjour') {
  console.log(f.bonjour());
} else {
  throw new Error(`banc inconnu : ${banc}`);
}
