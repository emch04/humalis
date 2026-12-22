import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';

/**
 * Trois valeurs que le dessin laissait tomber sans le dire : un espace intérieur qui suit la largeur de l'écran (la barre du haut
 * perdait ses marges), un dégradé aux arrêts en pixels ou à la place donnée, et un masque fait d'un dégradé.
 */
const style = (css: string) => {
  const r = compiler(programme('utiliser style "./page.css"', '', 'page "accueil" dessinee pour 1440 par 900 :', '>titre "A"', '>bloc avec style "x" :', '>>texte "b"'));
  const { fichiers } = genererProjetApple(r.application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./page.css', `.x{${css}}`]]) });
  const page = String(fichiers.get('Essai/Pages/PageAccueil.swift')), dessin = String(fichiers.get('Essai/Humalis/Dessin.swift'));
  const nom = [...page.matchAll(/BoiteHumalis\(StylesDessines\.(s\d+)\) \{/g)].at(-1)!;
  const noms = new Set([...page.matchAll(/StylesDessines\.(s\d+)/g)].map((m) => m[1]!));
  const styles = [...noms].map((n) => JSON.parse(new RegExp(`static let ${n} = StyleHumalis\\.lire\\(#"(.*?)"#\\)`).exec(dessin)![1]!) as Record<string, unknown>);
  return { nom, styles, rapport: String(fichiers.get('DESSIN-SUR-APPLE.md') ?? '') };
};
const avec = (css: string, cle: string) => style(css).styles.find((s) => cle in s) as Record<string, never> | undefined;

describe('Apple, page dessinée : ce qui dépend de l’écran', () => {
  it('« padding: 10px clamp(16px, 2vw, 28px) » : les côtés suivent l’écran, le haut et le bas restent des pixels', () => {
    expect(avec('padding:10px clamp(16px,2vw,28px)', 'pm')).toMatchObject({ pa: [10, 16, 10, 16], pm: [null, { mx: [{ p: 16 }, { mn: [{ w: 2 }, { p: 28 }] }] }, null, { mx: [{ p: 16 }, { mn: [{ w: 2 }, { p: 28 }] }] }] });
  });
  it('un côté réécrit en pixels ne garde pas l’ancienne mesure ; « calc(clamp(…) + 92px) » se lit', () => {
    expect(avec('padding:5vw;padding:12px', 'pm')).toBeUndefined();
    expect(avec('padding:0;padding-right:calc(clamp(14px,2vw,28px) + 92px)', 'pm')!['pm'][1]).toEqual({ mx: [{ p: 106 }, { mn: [{ w: 2, p: 92 }, { p: 120 }] }] });
  });
  it('« max-width: 30ch » suit la taille du texte', () => expect(avec('font-size:20px;max-width:30ch', 'lM')).toMatchObject({ lM: { p: 360 } }));
  it('un dégradé rond aux arrêts en pixels, une ligne à sa place, et leur masque', () => {
    const s = avec('background:linear-gradient(#f00,#f00) center / 100% 1px no-repeat, radial-gradient(circle, transparent 0 15px, #f00 15px 16px, transparent 60%);mask-image:radial-gradient(circle, #000 30%, transparent 70%)', 'mk')!;
    expect(s).toMatchObject({ mk: { r: { ci: true, x: 50, y: 50 } } });
    expect(s['fo']).toMatchObject([{ r: { ci: true, s: [{ p: 0 }, { p: 0, q: 15 }, { p: 0, q: 15 }, { p: 0, q: 16 }, { p: 0.6 }] } }, { l: { a: 180 }, t: { w: { c: 100 }, h: { p: 1 }, x: { c: 50 }, y: { c: 50 } } }]);
  });
});
