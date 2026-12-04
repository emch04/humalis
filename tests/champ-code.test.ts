/**
 * « champ code "Requête" » : une zone de code. Chasse fixe, ni correction ni majuscule, Tab écrit quatre espaces,
 * Maj+Tab les retire, Échap puis Tab sort du champ.
 */
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { analyser } from '../src/lexer/lexer.js';
import { analyserSyntaxe } from '../src/parser/parser.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { ZONE_DE_CODE_JS } from '../src/cibles/statique/elements-js.js';
import { programme, erreurs } from './analyse/aide.js';

const exemple = programme(
  'page "atelier" :',
  '>titre "Atelier"',
  '>formulaire "requete" :',
  '>>champ code "Requête" avec valeur "selectionner tout" et obligatoire',
  '>>bouton "Lancer"',
  '>quand le formulaire "requete" est soumis :',
  '>>afficher "{champ "Requête"}"',
);
const options = { nom: 'atelier', source: 'atelier.humalis' };

describe('champ code', () => {
  it('est une sorte de champ', () => {
    const corps = analyserSyntaxe(analyser(exemple)).pages[0].corps;
    expect(JSON.stringify(corps)).toContain('"sorte":"code"');
    expect(erreurs(exemple)).toEqual([]);
  });

  it('« code » reste un libellé possible pour un champ ordinaire', () => {
    expect(erreurs(programme('page "a" :', '>titre "A"', '>champ "code"'))).toEqual([]);
  });

  it('le web écrit une zone de texte à chasse fixe, sans correction, avec son mode d\'emploi', () => {
    const application = compiler(exemple).application!;
    const tout = [...genererProjetMoteur(application, options).values()].join('\n');
    expect(tout).toMatch(/<textarea[^>]*data-humalis-code/);
    expect(tout).toMatch(/spellcheck="false"/);
    expect(tout).toMatch(/autocapitalize="off"/);
    expect(tout).toMatch(/autocorrect="off"/);
    expect(tout).toContain('Échap puis Tab');
    expect(tout).toContain('activerZoneDeCode(');
    expect(tout).toMatch(/\[data-humalis-code\][^{]*\{[^}]*monospace/);
    const statique = [...genererProjetStatique(application, options).values()].join('\n');
    expect(statique).toContain("'data-humalis-code'");
    expect(statique).toContain('activerZonesDeCode()');
  });

  it('Tab écrit quatre espaces, Maj+Tab les retire, Échap puis Tab laisse partir', () => {
    // Une zone de texte réduite à ce que l'outil emploie (valeur, sélection, setRangeText, événements).
    const ecoutes = new Map<string, ((e: unknown) => void)[]>();
    const zone = {
      value: '', selectionStart: 0, selectionEnd: 0,
      attributs: new Set<string>(),
      hasAttribute(nom: string) { return this.attributs.has(nom); },
      setAttribute(nom: string) { this.attributs.add(nom); },
      setSelectionRange(debut: number, fin: number) { this.selectionStart = debut; this.selectionEnd = fin; },
      setRangeText(texte: string, debut: number, fin: number, mode: string) {
        const ancienDebut = this.selectionStart, ancienneFin = this.selectionEnd;
        this.value = this.value.slice(0, debut) + texte + this.value.slice(fin);
        const delta = texte.length - (fin - debut);
        if (mode === 'end') this.selectionStart = this.selectionEnd = debut + texte.length;
        else {
          const ajuster = (p: number) => (p > fin ? p + delta : p > debut ? debut : p);
          this.selectionStart = ajuster(ancienDebut); this.selectionEnd = ajuster(ancienneFin);
        }
      },
      addEventListener(type: string, f: (e: unknown) => void) { ecoutes.set(type, [...(ecoutes.get(type) ?? []), f]); },
      dispatchEvent(e: { type: string }) { for (const f of ecoutes.get(e.type) ?? []) f(e); return true; },
    };
    new Function('zone', `${ZONE_DE_CODE_JS}\nactiverZoneDeCode(zone);`)(zone);
    const entrees: string[] = [];
    zone.addEventListener('input', () => entrees.push(zone.value));
    const touche = (key: string, shiftKey = false) => {
      let empeche = false;
      zone.dispatchEvent({ type: 'keydown', key, shiftKey, ctrlKey: false, metaKey: false, altKey: false, preventDefault() { empeche = true; } } as { type: string });
      return empeche;
    };
    zone.value = 'page "a" :\ntitre "A"';
    zone.setSelectionRange(11, 11);
    expect(touche('Tab')).toBe(true);
    expect(zone.value).toBe('page "a" :\n    titre "A"');
    expect(zone.selectionStart).toBe(15);
    expect(entrees).toHaveLength(1);
    expect(touche('Tab', true)).toBe(true);
    expect(zone.value).toBe('page "a" :\ntitre "A"');
    expect(zone.selectionStart).toBe(11);
    expect(touche('Escape')).toBe(false);
    expect(touche('Tab')).toBe(false);
    expect(zone.value).toBe('page "a" :\ntitre "A"');
    // Revenu dans le champ, Tab écrit de nouveau quatre espaces.
    expect(touche('Tab')).toBe(true);
    // Une seconde activation n'ajoute pas un second écouteur.
    new Function('zone', `${ZONE_DE_CODE_JS}\nactiverZoneDeCode(zone);`)(zone);
    zone.value = ''; zone.setSelectionRange(0, 0);
    touche('Tab');
    expect(zone.value).toBe('    ');
  });

  it('les applications ont une zone de code native', () => {
    const application = compiler(exemple).application!;
    const apple = genererProjetApple(application, options);
    expect(apple.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const swift = [...apple.fichiers.values()].join('\n');
    expect(swift).toMatch(/TexteLongHumalis\([^)]*code: true/);
    expect(swift).toContain('design: .monospaced');
    expect(swift).toContain('.autocorrectionDisabled()');
    const android = genererProjetAndroid(application, options);
    expect(android.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const kotlin = [...android.fichiers.values()].join('\n');
    expect(kotlin).toContain('FontFamily.Monospace');
    expect(kotlin).toContain('autoCorrectEnabled = false');
    expect(kotlin).toContain('KeyboardCapitalization.None');
    expect(kotlin).toContain('replace("\\t", "    ")');
    const windows = genererProjetWindows(application, options);
    expect(windows.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const cs = [...windows.fichiers.values()].join('\n');
    expect(cs).toContain('"code"');
    expect(cs).toContain('SpellCheck.SetIsEnabled');
  });
});
