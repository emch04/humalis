import { describe, expect, it } from 'vitest';
import { ConditionsRecues, CssExact } from '../src/cibles/commun/css-exact.js';
import { EcrivainDessin, type HoteDessin } from '../src/cibles/windows/page-dessinee.js';
import { compiler } from '../src/compilateur.js';
import { ExpressionsCs } from '../src/cibles/windows/valeurs.js';

describe('survol et focus du bouton de fichier sur Windows (#17)', () => {
  it('utilise les états (:hover, :focus) de boutonFichier dès que la résolution les fournit', () => {
    const { application, diagnostics } = compiler([
      'page "medias" dessinee pour 1280 par 820 :',
      '    variable photo = rien',
      '    fichier "Une image" dans photo accepte images',
    ].join('\n'));
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);

    const ecran = application!.ecrans[0]!;
    const noeud = ecran.vue.find((n) => n.type === 'widget' && n.genre === 'fichier')!;
    const css = new CssExact([{ css: '.humalis-fichier-bouton{background:#fff}.humalis-fichier-bouton:hover{background:#eee}' }], new Set());
    const exact = css.resoudreVariantes(ecran.vue, { largeur: 1280, hauteur: 820 }, 'windows');

    // Simule l'ajout de « selon » (:hover / :focus) et du numéro d'état sur boutonFichier par css-exact.ts.
    exact.etats.set(noeud, 1);
    exact.ajouterBoutonFichier(noeud, {
      code: 'StylesDessines.sRepos',
      selon: {
        si: [
          { type: 'etatVue', numero: 1, etat: 'survol' },
          { type: 'etatVue', numero: 1, etat: 'focus' },
        ],
        cas: ['StylesDessines.sRepos', 'StylesDessines.sSurvol', 'StylesDessines.sFocus', 'StylesDessines.sSurvolFocus'],
      },
    } as never);

    const x = new ExpressionsCs({
      variables: new Map([['photo', { lire: 'photo.Lire()', signal: 'photo' }]]),
      champs: new Map(),
      fonctions: new Map(),
    }, () => {});
    const hote: HoteDessin = {
      x,
      css,
      exact,
      suitLesFils: false,
      demander: () => 'C',
      avertir: () => {},
      ordinaire: () => 'UI.Pile()',
      fichier: (_n, bouton) => `Fichiers.Choix(() => "Une image", photo, Array.Empty<(string, string[])>(), dessine: ${bouton})`,
      texteDe: () => '() => ""',
      clics: () => undefined,
      survols: () => undefined,
      soumission: () => undefined,
      allerDuLien: () => undefined,
      actionDuLien: () => undefined,
      image: () => 'UI.Pile()',
      sourceMedia: () => '""',
      saisie: () => 'UI.Pile()',
      visible: () => false,
      textesDeFenetre: () => ({ titre: '""' }),
      signal: () => 'photo',
      ordre: () => undefined,
      libelleEnfonce: () => '"enfoncé"',
      message: (m) => JSON.stringify(m),
      description: () => undefined,
      boucleAChamps: () => undefined,
      ligneIci: () => undefined,
      poserLigne: () => {},
      rang: () => {},
      gestes: () => undefined,
      composantNatif: () => undefined,
      compteur: () => undefined,
      graphique: () => ({ donnees: [], reglages: [] }),
      ligne: () => {},
    };

    const code = new EcrivainDessin(hote, false, new ConditionsRecues([])).contenu(ecran.vue);
    expect(code).toContain('Dessin.AvecEtat(etat1 =>');
    expect(code).toContain('etat1.survol');
    expect(code).toContain('etat1.focus');
    expect(code).toContain('StylesDessines.sSurvol');
    expect(code).toContain('StylesDessines.sFocus');
  });
});
