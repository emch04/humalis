import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';

/**
 * Dans une page dessinée, un bouton dont le CSS cache le texte (« font-size: 0 », le logo venant d'un ::before) n'avait plus
 * de nom pour VoiceOver. L'étoile d'une case obligatoire restait affichée malgré « display: none », et « accent-color » ne
 * colorait pas la case.
 */
const projet = (css: string) => {
  const source = programme('utiliser style "./page.css"', '', 'page "accueil" dessinee pour 390 par 800 :', '>titre "Porte"',
    '>bloc avec style "porte" :', '>>bouton "Continuer avec Exemple" avec style "externe"', '>>bouton "Entrer" avec style "simple"', '>>lien "Aide" vers "accueil" avec style "externe"',
    '>>bouton "E" avec style "simple" et description "Ouvrir le profil"',
    '>>formulaire "f" :', '>>>case a cocher "J\'accepte" avec obligatoire', '>>>champ "Nom" avec obligatoire', '>>>bouton "Envoyer"', '>quand le formulaire "f" est soumis :', '>>afficher "ok"');
  const c = compiler(source);
  expect(c.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  const { fichiers } = genererProjetApple(c.application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./page.css', css]]) });
  return { page: String(fichiers.get('Essai/Pages/PageAccueil.swift')), tout: [...fichiers.values()].filter((v) => typeof v === 'string').join('\n') };
};
/** Le code d'un bouton : de son texte à son identifiant. */
const bouton = (swift: string, texte: string, id: string) => swift.slice(swift.indexOf(texte), swift.indexOf(`"${id}"`, swift.indexOf(texte)));

describe('un bouton au texte caché garde son nom', () => {
  it('« font-size: 0 » : le nom est donné à VoiceOver ; un texte affiché n’en a pas besoin', () => {
    const { page } = projet('.externe { font-size: 0; } .externe::before { content: ""; width: 20px; height: 20px; background: #000000; }');
    expect(bouton(page, '"Continuer avec Exemple"', 'bouton_continuer_avec_exemple')).toContain('.accessibilityLabel(Text(verbatim: "Continuer avec Exemple"))');
    expect(bouton(page, '"Aide"', 'lien_aide')).toContain('.accessibilityLabel(Text(verbatim: "Aide"))');
    expect(bouton(page, '"Entrer"', 'bouton_entrer')).not.toContain('accessibilityLabel');
  });
  it('sa description, quand il en a une, comme sur le site', () => {
    expect(bouton(projet('').page, 'Text(verbatim: "E")', 'bouton_e')).toContain('.accessibilityLabel(Text(verbatim: "Ouvrir le profil"))');
  });
});

describe('la case à cocher suit son CSS', () => {
  it('l’étoile cachée n’est plus dessinée, celle d’un autre champ reste', () => {
    const avec = projet('').page;
    // La case et le champ, dessinés pour le Mac puis pour l'iPhone.
    expect(avec.match(/Text\(verbatim: " \*"\)/g)).toHaveLength(4);
    const sans = projet('.humalis-case .humalis-obligatoire { display: none; }').page;
    expect(sans.match(/Text\(verbatim: " \*"\)/g)).toHaveLength(2);
    expect(sans).toMatch(/Text\(verbatim: "J'accepte"\)\.modifier/);
  });
  it('la case porte son libellé, pas le nom de son dessin (« carré »)', () => {
    expect(projet('').page).toMatch(/CaseDessineeHumalis\([^\n]*\n\s*\.accessibilityLabel\(Text\(verbatim: "J'accepte"\)\)/);
  });
  it('« accent-color » colore la case cochée', () => {
    const { tout } = projet('.humalis-case input { accent-color: #E1262D; }');
    expect(tout).toMatch(/aa: ?\[0?\.8\d+|"aa":\[0?\.8\d+/);
    expect(tout).toContain('coche ? s.aa.map { AnyShapeStyle($0.couleurHumalis) }');
    expect(projet('').tout).not.toMatch(/"aa":\[/);
  });
});
