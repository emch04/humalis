import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { compiler } from '../src/compilateur.js';

/**
 * Les boutons que Humalis écrit lui-même dans une page (la barre d'une réunion, l'entrée « Rejoindre », la sonnerie
 * d'un appel) ne prennent jamais les clics écrits par la personne, et inversement (vérifications des réunions entre
 * deux navigateurs, 4 déc. 2026). Le bouton « Lever la main » de exemples/applications/classe.humalis ne faisait rien :
 * son clic partait sur le bouton de même nom de la barre, qui gagnait parce que la barre lui donne un nom
 * (« avec nom ») et que la résolution cherche les noms avant les libellés.
 */
type Gestionnaire = { declencheur: string; cibles: string[]; actions: { ligne: number }[] };
const gestionnaires = (source: string) => {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return (application!.ecrans[0] as unknown as { gestionnaires: Gestionnaire[] }).gestionnaires;
};
const deLaLigne = (liste: Gestionnaire[], ligne: number) => liste.filter((g) => g.actions.some((a) => a.ligne === ligne));

describe('les boutons écrits par Humalis et ceux de la personne ne se confondent pas', () => {
  it('le bouton « Lever la main » de la page reçoit son clic ; celui de la barre garde le sien', () => {
    const source = readFileSync('exemples/applications/classe.humalis', 'utf8');
    const liste = gestionnaires(source);
    const ligneDeLaPage = source.split('\n').findIndex((l) => l.includes('quand l\'utilisateur clique sur "Lever la main"')) + 2;
    expect(deLaLigne(liste, ligneDeLaPage).map((g) => g.cibles)).toEqual([['bouton_lever_la_main']]);
    const deLaBarre = liste.filter((g) => g.cibles.includes('lever_la_main'));
    expect(deLaBarre).toHaveLength(1);
    expect(deLaBarre[0]!.actions.some((a) => a.ligne === ligneDeLaPage)).toBe(false);
  });

  it('un bouton « Rejoindre » de la page, à côté d’une réunion : chacun son clic, sans « deux éléments s’appellent »', () => {
    const source = [
      'serveur "ecole" :',
      '    roles eleve',
      '    salle "classe" pour eleve',
      '',
      'page "classe" :',
      '    titre "Cours"',
      '    variable inscrit = faux',
      '    reunion "classe"',
      '    bouton "Rejoindre"',
      '    quand l\'utilisateur clique sur "Rejoindre" :',
      '        changer inscrit par vrai',
      '',
    ].join('\n');
    const liste = gestionnaires(source);
    expect(deLaLigne(liste, 11).map((g) => g.cibles)).toEqual([['bouton_rejoindre_2']]);
    expect(liste.filter((g) => g.cibles.includes('bouton_rejoindre'))).toHaveLength(1);
  });

  it('le nom donné par la personne ne heurte pas celui d’un bouton de la barre', () => {
    const source = [
      'serveur "ecole" :',
      '    roles eleve',
      '    salle "classe" pour eleve',
      '',
      'page "classe" :',
      '    titre "Cours"',
      '    variable n = 0',
      '    reunion "classe"',
      '    bouton icone "main" avec nom "Lever la main"',
      '    quand l\'utilisateur clique sur "Lever la main" :',
      '        changer n par n + 1',
      '',
    ].join('\n');
    const liste = gestionnaires(source);
    expect(deLaLigne(liste, 11)).toHaveLength(1);
    expect(deLaLigne(liste, 11)[0]!.cibles).not.toContain('lever_la_main');
  });
});
