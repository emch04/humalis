import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';

/**
 * Un champ dessiné plus haut que sa ligne : comme dans Chrome et Safari, le texte d'une saisie d'une ligne est
 * centré en hauteur, et toucher n'importe où dans la boîte y met le curseur.
 */
const SOURCE = [
  'utiliser style "./site.css"',
  '',
  'page "connexion" dessinee pour 1440 par 900 :',
  '    titre "Connexion"',
  '    formulaire "connexion" :',
  '        champ email "Adresse e-mail"',
  '        champ texte long "Mot"',
  '        bouton "Entrer"',
  '',
].join('\n');
const CSS = '.humalis-champ input, .humalis-champ textarea{box-sizing:border-box;height:60px;padding:8px}';

const { application, diagnostics } = compiler(SOURCE);
const { fichiers } = genererProjetApple(application!, { nom: 'essai', source: 'essai.humalis', fichiersStyle: new Map([['./site.css', CSS]]) });
const page = fichiers.get('Essai/Pages/PageConnexion.swift')!;
const dessin = fichiers.get('Essai/Humalis/Dessin.swift')!;
const table = new Map([...dessin.matchAll(/static let (s\d+) = StyleHumalis\.lire\(#"(.*?)"#\)/g)].map((m) => [m[1], JSON.parse(m[2]) as Record<string, unknown>]));
/** Le style (en clair, sur iPhone) de chaque saisie dessinée, dans l'ordre de la page. */
const saisies = () => [...page.split('#else')[1]!.matchAll(/SaisieDessineeHumalis\(s: (?:varianteHumalis\()?StylesDessines\.(s\d+)/g)].map((m) => table.get(m[1])!);

describe('une saisie dessinée', () => {
  it('compile', () => {
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(saisies()).toHaveLength(2);
  });
  it('une ligne : le texte au milieu de la boîte ; plusieurs lignes : en haut', () => {
    const [ligne, long] = saisies();
    expect(ligne.cv).toBe(true);
    expect(long.cv).toBeUndefined();
  });
  it('toucher la boîte, même hors de la ligne, met le curseur dans le champ', () => {
    const saisie = dessin.slice(dessin.indexOf('struct SaisieDessineeHumalis'), dessin.indexOf('struct BoutonDessineHumalis'));
    expect(saisie).toContain('@FocusState private var actif: Bool');
    expect(saisie).toContain('.focused($actif)');
    // Simultané : un « onTapGesture » au-dessus du champ lui prendrait son menu Coller.
    expect(saisie).toMatch(/\.contentShape\(Rectangle\(\)\)\s*\.simultaneousGesture\(TapGesture\(\)\.onEnded \{ actif = true \}\)/);
    expect(saisie).not.toContain('.onTapGesture');
  });
});
