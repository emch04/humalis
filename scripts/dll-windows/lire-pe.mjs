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
