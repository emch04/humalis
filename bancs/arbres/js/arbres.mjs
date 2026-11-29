// binary-trees en JavaScript (Node). Usage : node arbres.mjs <n>
function arbre(profondeur) {
  if (profondeur === 0) return { gauche: null, droite: null };
  return { gauche: arbre(profondeur - 1), droite: arbre(profondeur - 1) };
}

function compter(noeud) {
  if (noeud.gauche === null) return 1;
  return 1 + compter(noeud.gauche) + compter(noeud.droite);
}

function arbres(n) {
  const longue = arbre(n);
  let total = 0;
  for (let d = 4; d <= n; d += 2) {
    let iterations = 1;
    for (let i = 0; i < n - d + 4; i++) iterations *= 2;
    for (let i = 0; i < iterations; i++) total += compter(arbre(d));
  }
  return total + compter(longue);
}

const n = Number(process.argv[2]);
const debut = process.hrtime.bigint();
const r = arbres(n);
const ms = Number(process.hrtime.bigint() - debut) / 1e6;
console.log(`resultat=${r} calcul_ms=${ms.toFixed(3)}`);
