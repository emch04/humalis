import { describe, expect, it } from 'vitest';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';

const compilerWindows = (source: string, css = '') => {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return genererProjetWindows({ ...application!, css: css ? [...application!.css, css] : application!.css }, { nom: 'Essai', source: 'a.humalis' } as never);
};

const style = (fichiers: Map<string, unknown>, numero: string) =>
  JSON.parse(JSON.parse(new RegExp(`${numero} = StyleDessine\\.Lire\\((".*")\\);`).exec(String(fichiers.get('Humalis/StylesDessines.cs')))![1]!)) as Record<string, unknown>;

describe('affichage de la liste et de l’erreur d’un choix de fichier sur Windows (#18)', () => {
  it('n’injecte aucun nom de fichier à côté d’un bouton de fichier à icône seule (page dessinée et ordinaire)', () => {
    const dessinee = compilerWindows([
      'page "medias" dessinee pour 1280 par 820 :',
      '    variable piece = rien',
      '    fichier "Joindre" dans piece avec icone "dossier"',
    ].join('\n'));
    const pageDessinee = String(dessinee.fichiers.get('Pages/PageMedias.cs'));
    expect(pageDessinee).not.toContain('Fichiers.Nom(');
    expect(pageDessinee).not.toContain('Fichiers.TexteChoisi(');

    const ordinaire = compilerWindows([
      'page "medias" :',
      '    variable piece = rien',
      '    fichier "Joindre" dans piece avec icone "dossier"',
    ].join('\n'));
    const pageOrdinaire = String(ordinaire.fichiers.get('Pages/PageMedias.cs'));
    const fichiersCs = String(ordinaire.fichiers.get('Humalis/Fichiers.cs'));
    expect(pageOrdinaire).toContain('icone: "dossier"');
    expect(fichiersCs).toMatch(/iconeSeule:\s*true/);
  });

  it('masque le nom du fichier quand « .humalis-fichier-liste { display: none } » est présent', () => {
    const r = compilerWindows([
      'page "medias" dessinee pour 1280 par 820 :',
      '    variable avatar = rien',
      '    fichier "Choisir un fichier" dans avatar accepte images',
    ].join('\n'), '.humalis-fichier-liste { display: none; }');
    const page = String(r.fichiers.get('Pages/PageMedias.cs'));
    expect(page).not.toContain('Fichiers.Nom(');
    expect(page).not.toContain('Fichiers.TexteChoisi(');
  });

  it('applique le CSS de « .humalis-fichier-erreur » au message de refus dans une page dessinée', () => {
    const r = compilerWindows([
      'page "medias" dessinee pour 1280 par 820 :',
      '    variable doc = rien',
      '    fichier "Envoyer un PDF" dans doc accepte pdf avec maximum 1 Mo',
    ].join('\n'), '.humalis-fichier-erreur { color: #cc1122; font-size: 13px; margin-top: 6px; }');
    const page = String(r.fichiers.get('Pages/PageMedias.cs'));
    expect(page).toContain('Dessin.Alerte(');

    const tousStyles = [...page.matchAll(/StylesDessines\.(s\d+)/g)].map((m) => style(r.fichiers, m[1]!));
    expect(tousStyles).toContainEqual(expect.objectContaining({ t: 13, c: [0.8, 0.067, 0.133, 1] }));
  });
});
