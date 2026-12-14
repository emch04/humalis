/**
 * Le même code JavaScript, sans le contenu de ses textes, de ses commentaires et de ses expressions régulières. Un mot
 * écrit dans un texte (« Choisis ta langue. ») n'est pas un nom du code : sans cela, la page importerait l'outil
 * « langue », absent du projet, et ne démarrerait pas. Les morceaux de code d'un texte à trous (`${…}`) restent.
 *
 * Un code qui ne se lit pas jusqu'au bout est rendu tel quel.
 */
export function sansTextes(code: string): string {
  let sortie = '';
  let i = 0;
  /** Les textes à trous ouverts : le nombre d'accolades ouvertes dans le trou en cours de chacun. */
  const trous: number[] = [];
  /** Le dernier signe du code, pour reconnaître une division d'une expression régulière. */
  let avant = '';

  /** Saute jusqu'après `fin` ; faux si la ligne ou le code finit avant. */
  const sauter = (fin: string): boolean => {
    for (; i < code.length; i++) {
      if (code[i] === '\\') i++;
      else if (code[i] === fin) { i++; return true; }
      else if (code[i] === '\n') return false;
    }
    return false;
  };
  /** Lit un texte à trous, jusqu'à sa fin ou jusqu'au prochain trou. */
  const texteATrous = (): boolean => {
    for (; i < code.length; i++) {
      if (code[i] === '\\') i++;
      else if (code[i] === '`') { i++; sortie += '`'; avant = '`'; return true; }
      else if (code[i] === '$' && code[i + 1] === '{') { i += 2; sortie += '${'; avant = '{'; trous.push(0); return true; }
    }
    return false;
  };

  while (i < code.length) {
    const c = code[i]!;
    if (c === "'" || c === '"') {
      i++;
      if (!sauter(c)) return code;
      sortie += c + c;
      avant = c;
    } else if (c === '`') {
      i++;
      sortie += '`';
      if (!texteATrous()) return code;
    } else if (c === '/' && code[i + 1] === '/') {
      while (i < code.length && code[i] !== '\n') i++;
    } else if (c === '/' && code[i + 1] === '*') {
      const fin = code.indexOf('*/', i + 2);
      if (fin === -1) return code;
      i = fin + 2;
      sortie += ' ';
    } else if (c === '/' && (avant === '' || '(,=:[!&|?{};+-*%<>~^'.includes(avant) || /(?:^|[^\p{L}\p{N}_$.])(?:return|typeof|case|in|of)\s*$/u.test(sortie.slice(-12)))) {
      // Une expression régulière ; entre crochets, une barre ne la ferme pas.
      let crochets = false;
      let fermee = false;
      for (i++; i < code.length && code[i] !== '\n' && !fermee; i++) {
        if (code[i] === '\\') i++;
        else if (code[i] === '[') crochets = true;
        else if (code[i] === ']') crochets = false;
        else if (code[i] === '/' && !crochets) fermee = true;
      }
      if (!fermee) return code;
      sortie += '/ /';
      avant = '/';
    } else {
      sortie += c;
      i++;
      if (trous.length && c === '{') trous[trous.length - 1]!++;
      else if (trous.length && c === '}') {
        if (trous.at(-1) === 0) {
          trous.pop();
          if (!texteATrous()) return code;
          continue;
        }
        trous[trous.length - 1]!--;
      }
      if (!/\s/.test(c)) avant = c;
    }
  }
  return trous.length ? code : sortie;
}
