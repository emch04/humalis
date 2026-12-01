/**
 * Les propriétés préfixées avant la propriété standard, dans le CSS recopié.
 *
 * Le compresseur de CSS de Vite (lightningcss) fusionne `backdrop-filter` et
 * `-webkit-backdrop-filter` en gardant la dernière écrite : quand la variante
 * `-webkit-` vient après, il ne reste qu'elle, et Chrome n'applique plus aucun
 * flou. L'ordre sûr, valable pour tous les navigateurs, met la variante
 * préfixée d'abord et la propriété standard ensuite.
 *
 * `prefixesEnPremier` remonte, dans chaque bloc de déclarations, une
 * déclaration `-webkit-x` écrite après `x` juste avant elle. Le reste du CSS
 * (espaces, commentaires, autres déclarations) revient tel quel ; un CSS déjà
 * dans le bon ordre revient identique.
 */

const PREFIXE = '-webkit-';

/** Le CSS, avec chaque `-webkit-x` placé avant le `x` du même bloc. */
export function prefixesEnPremier(css: string): string {
  if (!css.includes(PREFIXE)) return css;
  const blocs = blocsDeDeclarations(css);
  let resultat = css;
  // De la fin vers le début : les positions des blocs précédents restent justes.
  for (let n = blocs.length - 1; n >= 0; n--) {
    const [debut, fin] = blocs[n];
    const contenu = css.slice(debut, fin);
    if (!contenu.includes(PREFIXE)) continue;
    const remis = remettreEnOrdre(contenu);
    if (remis !== contenu) resultat = resultat.slice(0, debut) + remis + resultat.slice(fin);
  }
  return resultat;
}

/** Saute un commentaire ou une chaîne qui commence en `i` ; rend la position qui suit, ou `i` si rien n'y commence. */
function sauter(css: string, i: number): number {
  if (css[i] === '/' && css[i + 1] === '*') {
    const fin = css.indexOf('*/', i + 2);
    return fin < 0 ? css.length : fin + 2;
  }
  if (css[i] === '"' || css[i] === "'") {
    const guillemet = css[i];
    let j = i + 1;
    while (j < css.length && css[j] !== guillemet && css[j] !== '\n') j += css[j] === '\\' ? 2 : 1;
    return Math.min(j + 1, css.length);
  }
  return i;
}

/** Le contenu (entre `{` et `}`) des blocs qui ne contiennent aucun autre bloc : ceux des déclarations. */
function blocsDeDeclarations(css: string): [number, number][] {
  const blocs: [number, number][] = [];
  const ouverts: { debut: number; parent: boolean }[] = [];
  let i = 0;
  while (i < css.length) {
    const apres = sauter(css, i);
    if (apres !== i) {
      i = apres;
      continue;
    }
    if (css[i] === '{') {
      if (ouverts.length > 0) ouverts[ouverts.length - 1].parent = true;
      ouverts.push({ debut: i + 1, parent: false });
    } else if (css[i] === '}') {
      const bloc = ouverts.pop();
      if (bloc && !bloc.parent) blocs.push([bloc.debut, i]);
    }
    i++;
  }
  return blocs;
}

/** Les déclarations d'un bloc, séparées aux `;` qui ne sont ni dans une chaîne, ni entre parenthèses, ni dans un commentaire. */
function morceaux(contenu: string): string[] {
  const parts: string[] = [];
  let profondeur = 0;
  let depart = 0;
  let i = 0;
  while (i < contenu.length) {
    const apres = sauter(contenu, i);
    if (apres !== i) {
      i = apres;
      continue;
    }
    const c = contenu[i];
    if (c === '(') profondeur++;
    else if (c === ')') profondeur = Math.max(0, profondeur - 1);
    else if (c === ';' && profondeur === 0) {
      parts.push(contenu.slice(depart, i));
      depart = i + 1;
    }
    i++;
  }
  parts.push(contenu.slice(depart));
  return parts;
}

/** Le nom de la propriété d'une déclaration (« backdrop-filter »), en minuscules ; undefined si ce n'en est pas une. */
function propriete(declaration: string): string | undefined {
  return /^\s*(-?[A-Za-z][\w-]*)\s*:/.exec(declaration)?.[1].toLowerCase();
}

function remettreEnOrdre(contenu: string): string {
  const parts = morceaux(contenu);
  // Chaque déclaration garde ses espaces à sa place ; seul son texte change de place.
  const places = parts
    .map((p, n) => ({ n, avant: /^\s*/.exec(p)![0], apres: /\s*$/.exec(p)![0] }))
    .filter(({ n }) => parts[n].trim() !== '');
  const textes = places.map(({ n }) => parts[n].trim());
  let bouge = false;
  for (let j = 0; j < textes.length; j++) {
    const nom = propriete(textes[j]);
    if (nom === undefined || !nom.startsWith(PREFIXE)) continue;
    const standard = nom.slice(PREFIXE.length);
    const i = textes.findIndex((t, k) => k < j && propriete(t) === standard);
    if (i < 0) continue;
    const [prefixee] = textes.splice(j, 1);
    textes.splice(i, 0, prefixee);
    bouge = true;
  }
  if (!bouge) return contenu;
  places.forEach(({ n, avant, apres }, k) => {
    parts[n] = avant + textes[k] + apres;
  });
  return parts.join(';');
}
