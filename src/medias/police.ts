/**
 * Le nom qu'une police (.ttf, .otf) porte dans son fichier : Windows ne la retrouve que par lui, et il n'est pas toujours celui
 * du thème (« police texte "Ma police" depuis "./geist.ttf" » : « Geist »). Table « name » d'OpenType : la famille typographique
 * (16), sinon la famille (1), en anglais de préférence. undefined : ce n'est pas une police lisible.
 */
export function familleDeLaPolice(octets: Uint8Array): string | undefined {
  const vue = new DataView(octets.buffer, octets.byteOffset, octets.byteLength);
  try {
    // « ttcf » : plusieurs polices dans un fichier ; la première.
    const debut = vue.getUint32(0) === 0x74746366 ? vue.getUint32(12) : 0;
    const signature = vue.getUint32(debut);
    if (signature !== 0x00010000 && signature !== 0x4f54544f && signature !== 0x74727565) return undefined;
    const tables = vue.getUint16(debut + 4);
    for (let i = 0; i < tables; i++) {
      const entree = debut + 12 + i * 16;
      if (vue.getUint32(entree) !== 0x6e616d65) continue;
      const table = vue.getUint32(entree + 8);
      const combien = vue.getUint16(table + 2), textes = table + vue.getUint16(table + 4);
      let meilleur: { rang: number; nom: string } | undefined;
      for (let j = 0; j < combien; j++) {
        const e = table + 6 + j * 12;
        const plateforme = vue.getUint16(e), langue = vue.getUint16(e + 4), genre = vue.getUint16(e + 6);
        if (genre !== 16 && genre !== 1) continue;
        const longueur = vue.getUint16(e + 8), place = textes + vue.getUint16(e + 10);
        let nom = '';
        // Windows et Unicode écrivent sur deux octets ; l'ancien Mac, sur un.
        if (plateforme === 1) for (let k = 0; k < longueur; k++) nom += String.fromCharCode(vue.getUint8(place + k));
        else for (let k = 0; k + 1 < longueur; k += 2) nom += String.fromCharCode(vue.getUint16(place + k));
        const rang = (genre === 16 ? 4 : 0) + (plateforme === 3 ? 2 : 0) + (langue === 0x409 ? 1 : 0);
        if (nom.trim() && (!meilleur || rang > meilleur.rang)) meilleur = { rang, nom: nom.trim() };
      }
      return meilleur?.nom;
    }
  } catch {
    // Un fichier coupé : pas de nom.
  }
  return undefined;
}
