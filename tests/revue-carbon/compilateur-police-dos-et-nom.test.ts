import { describe, expect, it } from 'vitest';
import { familleDeLaPolice } from '../../src/medias/police.js';
import { compiler } from '../../src/compilateur.js';
import { genererProjetWindows } from '../../src/cibles/windows/projet.js';

/** Fabrique un fichier OpenType minimal avec une table « name » sur mesure. */
function ttfAvecNoms(combien: number, longueurNom: number, texteAscii: string, tailleZoneTexte = longueurNom): Uint8Array {
  const debutTable = 12 + 16; // en-tête SFNT (12) + 1 entrée de répertoire (16)
  const debutTextes = debutTable + 6 + combien * 12;
  const total = debutTextes + Math.max(tailleZoneTexte, texteAscii.length);
  const octets = new Uint8Array(total);
  const vue = new DataView(octets.buffer);

  // Signature TrueType 0x00010000, 1 table
  vue.setUint32(0, 0x00010000, false);
  vue.setUint16(4, 1, false);
  // Entrée 'name' (0x6e616d65)
  vue.setUint32(12, 0x6e616d65, false);
  vue.setUint32(20, debutTable, false);
  vue.setUint32(24, total - debutTable, false);

  // En-tête de la table 'name' : format 0, count = combien, stringOffset = 6 + combien * 12
  // Attention : stringOffset dans OpenType est un uint16 ! Si 6 + combien * 12 > 65535, on met stringOffset = 6
  // et chaque entrée lit depuis debutTable + 6 (qui contient déjà des octets valides du fichier !).
  const decalageTextes = 6 + combien * 12 <= 0xffff ? 6 + combien * 12 : 6;
  vue.setUint16(debutTable, 0, false);
  vue.setUint16(debutTable + 2, combien, false);
  vue.setUint16(debutTable + 4, decalageTextes, false);

  for (let j = 0; j < combien; j++) {
    const e = debutTable + 6 + j * 12;
    vue.setUint16(e, 1, false); // plateforme 1 (1 octet par caractère)
    vue.setUint16(e + 2, 0, false); // encodage
    vue.setUint16(e + 4, 0, false); // langue
    vue.setUint16(e + 6, 16, false); // genre 16 (famille typographique)
    vue.setUint16(e + 8, longueurNom, false);
    vue.setUint16(e + 10, 0, false); // offset 0 : toutes les entrées relisent la même plage !
  }

  const cibleTexte = debutTable + decalageTextes;
  for (let i = 0; i < texteAscii.length && cibleTexte + i < octets.length; i++) {
    octets[cibleTexte + i] = texteAscii.charCodeAt(i) & 0x7f;
  }
  return octets;
}

describe('C23 — Blocage CPU et injection FontFamily par un petit fichier de police OpenType piégé', () => {
  it('lit ou rejette en < 50 ms un petit fichier .ttf (< 300 Ko) à 18 000 entrées recouvrantes de 65 535 octets', () => {
    // Fichier de ~282 Ko seulement : 18 000 entrées × 65 535 octets = 1,18 milliard d'itérations sans borne !
    const piege = ttfAvecNoms(18_000, 65_535, 'A', 65_536);
    expect(piege.byteLength).toBeLessThan(300 * 1024);

    const t0 = performance.now();
    familleDeLaPolice(piege);
    const dureeMs = performance.now() - t0;
    expect(dureeMs).toBeLessThan(50);
  });

  it('empêche un nom de famille interne .ttf contenant une virgule, un # ou des contrôles d’injecter une URI de repli WPF FontFamily', () => {
    const ttfInjecte = ttfAvecNoms(1, 47, 'MaPolice, file://192.0.2.9/partage/#Espion\u0000\r\n');
    const source = [
      'theme :',
      '    police texte "TexteApp" depuis "./piege.ttf"',
      'page "accueil" :',
      '    titre "Bonjour"',
    ].join('\n');
    const { application, diagnostics } = compiler(source);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);

    const polices = new Map<string, string>([['./piege.ttf', Buffer.from(ttfInjecte).toString('base64')]]);
    const projet = genererProjetWindows(application!, { nom: 'essai', source: 'essai.humalis', polices });
    const appCs = projet.fichiers.get('App.cs') ?? '';

    // En WPF, la virgule dans FontFamily sépare plusieurs polices de repli (pouvant pointer vers une URI SMB/file://).
    expect(appCs).not.toContain('file://192.0.2.9');
    expect(appCs).not.toMatch(/#[^",]*,/);

    // Contrôle positif : une police saine « Geist Sans » reste extraite telle quelle.
    const ttfSain = ttfAvecNoms(1, 10, 'Geist Sans');
    expect(familleDeLaPolice(ttfSain)).toBe('Geist Sans');
  });
});
