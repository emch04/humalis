import { describe, expect, it } from 'vitest';
import { verifierAvec } from '../src/diagnostics.js';
import { lireDocument } from '../src/langage/document.js';
import { normaliser } from '../../../src/vocabulaire/normaliser.js';

/** Ouvrir une page relisait et revérifiait tout le projet : plusieurs secondes sur une grande application. */
function projet() {
  const fichiers = new Map([
    ['/p/principal.humalis', 'utiliser fichier "./outils.humalis"\nutiliser fichier "./pages/a.humalis"\nutiliser fichier "./pages/b.humalis"\n'],
    ['/p/outils.humalis', 'fonction double avec n :\n    rendre n * 2\n'],
    ['/p/pages/a.humalis', 'page "accueil" :\n    titre "{double(2)}"\n'],
    ['/p/pages/b.humalis', 'page "b" :\n    titre "B"\n    lien "Accueil" vers "accueil"\n'],
  ]);
  const lire = (c: string) => fichiers.get(c);
  const lister = (d: string) => [...fichiers.keys()].filter((c) => c.slice(0, c.lastIndexOf('/')) === d).map((c) => c.slice(c.lastIndexOf('/') + 1));
  const verifier = verifierAvec(lire, lister);
  const erreurs = (c: string) => verifier(fichiers.get(c)!, c).filter((d) => d.gravite === 'erreur').map((d) => d.message);
  return { fichiers, erreurs };
}

describe('la mémoire de l’éditeur ne rend jamais un résultat périmé', () => {
  it('une autre page changée se voit dans celle-ci', () => {
    const { fichiers, erreurs } = projet();
    expect(erreurs('/p/pages/a.humalis')).toEqual([]);
    expect(erreurs('/p/pages/b.humalis')).toEqual([]);
    fichiers.set('/p/outils.humalis', 'fonction triple avec n :\n    rendre n * 3\n');
    expect(erreurs('/p/pages/a.humalis').join()).toContain('double');
    fichiers.set('/p/outils.humalis', 'fonction double avec n :\n    rendre n * 2\n');
    expect(erreurs('/p/pages/a.humalis')).toEqual([]);
  });

  it('un fichier qui disparaît, puis revient, se voit', () => {
    const { fichiers, erreurs } = projet();
    // Un fichier absent se signale dans celui qui l'utilise.
    expect(erreurs('/p/principal.humalis')).toEqual([]);
    const outils = fichiers.get('/p/outils.humalis')!;
    fichiers.delete('/p/outils.humalis');
    expect(erreurs('/p/principal.humalis').join()).toContain('outils.humalis');
    fichiers.set('/p/outils.humalis', outils);
    expect(erreurs('/p/principal.humalis')).toEqual([]);
  });

  it('le même texte n’est lu qu’une fois ; une ligne vidée d’office ne passe pas par la mémoire', () => {
    const texte = 'page "a" :\n    titre "Un"\n';
    expect(lireDocument(texte)).toBe(lireDocument(texte));
    expect(lireDocument(texte, [2])).not.toBe(lireDocument(texte));
    expect([...lireDocument(texte).lignesVidees]).toEqual([]);
  });

  it('un mot sans accent se normalise comme avant', () => {
    const avant = (mot: string) => mot.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    for (let c = 0; c < 0x250; c++) for (const mot of [String.fromCharCode(c), `A${String.fromCharCode(c)}Z`]) expect(normaliser(mot)).toBe(avant(mot));
    for (const mot of ['Inférieure', 'ÉTÉ', 'cœur', 'İstanbul', 'e\u0301', 'K']) expect(normaliser(mot)).toBe(avant(mot));
  });
});
