/** Lit l'architecture, les DLL importées (retardées comprises) et les fonctions exportées d'une DLL Windows 64 bits. */
export function lirePe(d) {
  const pe = d.readUInt32LE(0x3c);
  if (d.toString('latin1', 0, 2) !== 'MZ' || d.toString('latin1', pe, pe + 4) !== 'PE\0\0') throw new Error("ce fichier n'est pas une DLL Windows");
  const machine = d.readUInt16LE(pe + 4);
  const nSections = d.readUInt16LE(pe + 6);
  const tailleOptionnelle = d.readUInt16LE(pe + 20);
  const optionnel = pe + 24;
  if (d.readUInt16LE(optionnel) !== 0x20b) throw new Error("cette DLL n'est pas en 64 bits");
  const repertoire = (i) => ({ rva: d.readUInt32LE(optionnel + 112 + 8 * i), taille: d.readUInt32LE(optionnel + 116 + 8 * i) });
  const sections = Array.from({ length: nSections }, (_, i) => {
    const s = optionnel + tailleOptionnelle + 40 * i;
    return { virtuelle: d.readUInt32LE(s + 8), rva: d.readUInt32LE(s + 12), brute: d.readUInt32LE(s + 16), place: d.readUInt32LE(s + 20) };
  });
  const place = (rva) => {
    const s = sections.find((x) => rva >= x.rva && rva < x.rva + Math.max(x.virtuelle, x.brute));
    if (!s) throw new Error('DLL Windows mal formée');
    return rva - s.rva + s.place;
  };
  const texte = (rva) => {
    const a = place(rva);
    return d.toString('latin1', a, d.indexOf(0, a));
  };
  const importations = [];
  for (const [indice, pas, champ] of [[1, 20, 12], [13, 32, 4]]) {
    const { rva } = repertoire(indice);
    if (!rva) continue;
    for (let a = place(rva); d.readUInt32LE(a + champ) !== 0; a += pas) importations.push(texte(d.readUInt32LE(a + champ)));
  }
  const exportations = [];
  const { rva } = repertoire(0);
  if (rva) {
    const e = place(rva);
    const noms = place(d.readUInt32LE(e + 32));
    for (let i = 0; i < d.readUInt32LE(e + 24); i++) exportations.push(texte(d.readUInt32LE(noms + 4 * i)));
  }
  return { architecture: machine === 0x8664 ? 'x64' : machine === 0xaa64 ? 'arm64' : `inconnue (0x${machine.toString(16)})`, importations, exportations };
}

/** Ce qu'un Windows 10 ou 11 neuf contient toujours. Le redistribuable Visual C++ n'en fait pas partie. */
const DE_WINDOWS = /^(kernel32|advapi32|user32|gdi32|shell32|ole32|oleaut32|bcrypt|dbghelp|setupapi|dxgi|imagehlp|ntdll|shlwapi|crypt32|psapi|version|api-ms-win-[a-z0-9-]+)\.dll$/i;
/** Les bibliothèques réseau de Windows : nos moteurs travaillent sur l'appareil, aucun n'a de raison d'en employer une. */
const RESEAU = ['winhttp', 'wininet', 'ws2_32', 'wsock32', 'mswsock', 'dnsapi', 'urlmon', 'webio'];

/** Les défauts des dépendances d'une DLL : absentes d'un Windows neuf, ou réseau (importé, ou nommé pour être chargé plus tard). */
export function defautsImportations(importations, octets) {
  const reseau = (i) => RESEAU.includes(i.toLowerCase().replace(/\.dll$/, ''));
  const defauts = [];
  const etrangeres = importations.filter((i) => !DE_WINDOWS.test(i) && !reseau(i));
  if (etrangeres.length > 0) defauts.push(`dépend de ${etrangeres.join(', ')}, absente d'un Windows neuf`);
  const brut = octets.toString('latin1').toLowerCase();
  const nommees = RESEAU.filter((r) => importations.some((i) => reseau(i) && i.toLowerCase().startsWith(r)) || brut.includes(`${r}.dll`) || brut.includes([...`${r}.dll`].join('\0')));
  if (nommees.length > 0) defauts.push(`emploie le réseau (${nommees.join(', ')}), alors qu'elle travaille sur l'appareil`);
  return defauts;
}
