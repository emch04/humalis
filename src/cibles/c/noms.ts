/** Un texte C entre guillemets : les octets UTF-8 tels quels, les caractères de contrôle échappés. */
export function chaineC(texte: string): string {
  let r = '"';
  for (const c of texte) {
    if (c === '\\') r += '\\\\';
    else if (c === '"') r += '\\"';
    else if (c === '\n') r += '\\n';
    else if (c === '\t') r += '\\t';
    else if (c === '\r') r += '\\r';
    else if (c === '?' && r.endsWith('?')) r += '\\?';
    else if (c.codePointAt(0)! < 0x20 || c === '\x7f') r += `\\${c.codePointAt(0)!.toString(8).padStart(3, '0')}`;
    else r += c;
  }
  return `${r}"`;
}
