import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { lireIconesSvg } from '../src/icones-svg.js';
import { pourLaCible } from '../src/ri/plateforme.js';

/**
 * Des textes piégés dans les onglets, le badge, l'ouverture, une page, la feuille de style et une icône. Le code produit est lu
 * comme le lirait son compilateur : chaînes et commentaires retirés, rien du piège ne doit rester, sinon il s'seJouerait.
 */
const PIEGE = 'PIEGE\\(exit(7)) $PIEGE #PIEGE </string><x PIEGE=\'1\'> */ --> ]]>';
const CSS = [
  '.humalis-ouverture { background: #e1262d; }', '.humalis-ouverture { background: #abcdef</color><string>PIEGE; }',
  '.a::before { content: "PIEGE\\"#PIEGE()\\\\#(PIEGE()) \\"\\\\(exit(7)) ${PIEGE()} #{PIEGE()}\\a fin"; }', '.b { font-family: "PIEGE\\"${PIEGE()}"; grid-area: PIEGE; -apple-visual-effect: PIEGE; }',
  '.c { grid-template-areas: "PIEGE${PIEGE()} b" "c d"; appearance: PIEGE; }',
].join('\n');
const D = 'dessinee pour 390 par 844';
const SOURCE = [
  'langues : francais, anglais', '', `variable n = "${PIEGE}" avec partagee`, '', 'utiliser icones "./i.svg"', 'utiliser style "./s.css"', '',
  "onglets de l'application :", `    onglet "${PIEGE}" en anglais "${PIEGE}" vers "accueil" avec icone "foyer" et badge n sur ios et android`, '    onglet "B" vers "b" avec icone "message" sur ios et android', '',
  'ouverture pendant 1 seconde :', `    texte "${PIEGE}"`, '',
  `page "accueil" ${D} :`, `    titre "${PIEGE}" avec style "a"`, '    bloc avec style "b" :', `        case a cocher "${PIEGE}" avec style "c"`, '', `page "b" ${D} :`, '    titre "B"', '',
].join('\n');

const { application, diagnostics } = compiler(SOURCE);
const icones = lireIconesSvg('<svg><symbol id="foyer" viewBox="0 0 24 24"><title>PIEGE</title><path d="M4 4H20V20H4Z" fill="PIEGE&quot;"/></symbol></svg>');
const options = { nom: 'Essai', source: 'a.humalis', identifiant: 'fr.essai', fichiersStyle: new Map([['./s.css', CSS]]) } as never;
const produire = (faire: (a: never, o: never) => unknown) => {
  const s = faire({ ...application, iconesDessinees: icones } as never, options) as { fichiers?: Map<string, unknown> } & Map<string, unknown>;
  return [...(s.fichiers ?? s)].map(([n, t]) => [n, String(t)] as const);
};

/** Le code sans ses chaînes (« """ » comprises) ni ses commentaires. */
function codeNu(texte: string): string {
  return texte.replace(/#"(?:(?!"#|\\#\()[\s\S])*"#|"""[\s\S]*?"""|"(?:\\[\s\S]|[^"\\\n])*"|'(?:\\.|[^'\\\n])'|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, '""');
}
/** Dans une chaîne, ce que Swift (« \( ») ou Kotlin (« $ ») seJouerait quand même. */
const seJoue = (texte: string, langue: 'swift' | 'kt') =>
  (texte.match(/"(?:\\[\s\S]|[^"\\\n])*"/g) ?? []).filter((c) => c.includes('PIEGE')).filter((c) => (langue === 'swift' ? /(?<!\\)(?:\\\\)*\\\(/ : /(?<!\\)(?:\\\\)*\$[{A-Za-z_]/).test(c));

describe('un texte piégé reste un texte', () => {
  it('le programme est accepté : l’attaque arrive bien jusqu’au code produit', () => {
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  });
  it('l’outil de cet essai voit un texte qui s’échappe', () => {
    expect(codeNu('let a = "x"; PIEGE() // "PIEGE"')).toContain('PIEGE');
    expect(codeNu('let a = "x\\"PIEGE" /* PIEGE */')).not.toContain('PIEGE');
    expect(codeNu('lire(#"{"ct":"PIEGE\\""}"#)')).not.toContain('PIEGE');
    expect(codeNu('lire(#"{"ct":"\\"#PIEGE()"}"#)')).toContain('PIEGE');
    expect(codeNu('lire(#"{"ct":"\\#(PIEGE())"}"#)')).toContain('PIEGE');
    expect(seJoue('"a \\(PIEGE())"', 'swift')).toHaveLength(1);
    expect(seJoue('"a \\\\(PIEGE())"', 'swift')).toEqual([]);
    expect(seJoue('"a $PIEGE"', 'kt')).toHaveLength(1);
    expect(seJoue('"a \\$PIEGE"', 'kt')).toEqual([]);
  });
  for (const [cible, fin, faire] of [['iPhone, iPad et Mac', 'swift', genererProjetApple], ['Android', 'kt', genererProjetAndroid], ['Windows', 'cs', genererProjetWindows]] as const) {
    const fichiers = produire(faire as never);
    it(`${cible} : le code`, () => {
      const code = fichiers.filter(([n]) => n.endsWith(`.${fin}`));
      expect(code.some(([, t]) => t.includes('PIEGE'))).toBe(true);
      expect(code.filter(([, t]) => codeNu(t).includes('PIEGE')).map(([n]) => n)).toEqual([]);
      if (fin !== 'cs') expect(code.flatMap(([n, t]) => seJoue(t, fin).map((c) => `${n} ${c}`))).toEqual([]);
    });
    it(`${cible} : les fichiers du système (manifeste, ressources, réglages)`, () => {
      expect(fichiers.filter(([n, t]) => /\.(xml|plist|pbxproj|kts|properties|csproj|manifest|entitlements)$/.test(n) && /<x PIEGE|\$PIEGE|<string>PIEGE|exit\(7\)/.test(t)).map(([n]) => n)).toEqual([]);
    });
  }
  it('le site : aucune balise, aucun script', () => {
    const pages = produire(genererProjetMoteur as never).filter(([n]) => n.endsWith('.html'));
    expect(pages.length).toBeGreaterThan(1);
    expect(pages.some(([, t]) => t.includes('PIEGE'))).toBe(true);
    expect(pages.filter(([, t]) => /<x\b|<\/string>/.test(t)).map(([n]) => n)).toEqual([]);
  });
  it('la couleur de l’ouverture n’est qu’une couleur', () => {
    const f = new Map(produire(genererProjetAndroid as never));
    expect(f.get('app/src/main/res/values/fond_ouverture.xml')).toContain('<color name="fond_ouverture">#e1262d</color>');
  });
  it('un nom de page piégé ne sort pas du commentaire qui le cite (pages préparées d’avance)', () => {
    for (const nom of ['p**// PIEGE() /*', 'p*/*/ PIEGE()', 'p/*', '/**/ PIEGE() /**/']) {
      const r = compiler(['source "api" :', '    adresse "https://api.exemple.fr"', '    session astratra', '', "pages gardees sur l'appareil :", `    preparer "${nom}"`, '', `page "${nom}" :`, '    titre "A"', '    variable lignes = []', '    quand la page se charge :', '        envoyer requete vers "clients" de la source "api" dans lignes', '    texte "{lignes}"', ''].join('\n'));
      expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      for (const [cible, fin, faire] of [['apple', 'swift', genererProjetApple], ['android', 'kt', genererProjetAndroid], ['windows', 'cs', genererProjetWindows]] as const) {
        const { fichiers } = faire(pourLaCible(r.application!, cible) as never, { nom: 'Essai', source: 'a.humalis' } as never) as { fichiers: Map<string, unknown> };
        const code = [...fichiers].filter(([n]) => n.endsWith(`.${fin}`)).map(([n, t]) => [n, String(t)] as const);
        expect(code.some(([, t]) => /\/\*\* « |<summary>« /.test(t)), cible).toBe(true);
        expect(code.filter(([, t]) => codeNu(t).includes('PIEGE')).map(([n]) => n), `${cible} ${nom}`).toEqual([]);
        // Swift et Kotlin emboîtent leurs commentaires : un « /* » de trop avalerait la suite du fichier.
        if (fin !== 'cs') expect(code.flatMap(([, t]) => t.match(/\/\*\* « [^\n]*/g) ?? []).filter((l) => l.split('/*').length !== 2 || l.split('*/').length !== 2), `${cible} ${nom}`).toEqual([]);
      }
    }
  });
});
