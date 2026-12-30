/** Pages dessinées : « @container » : une règle qui dépend de la largeur d'un bloc, pas de celle de la fenêtre, comme dans un navigateur. */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { conditionDEtat, conditionDuParent, CssExact } from '../src/cibles/commun/css-exact.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import type { NoeudVue, Test } from '../src/ri/types.js';
import { compilerCompose, manqueCompose } from './aide-compose.js';

const bloc = (classes: string[], ...corps: NoeudVue[]): NoeudVue => ({ type: 'bloc', genre: 'bloc', options: [], classes, corps, ligne: 1 }) as NoeudVue;
/** Les conditions de l'élément visé, et le style de chaque cas. */
function lire(css: string) {
  const vise = bloc(['x']), dedans = bloc(['dedans'], vise), dehors = bloc(['dehors'], dedans);
  const exact = new CssExact([{ css }], new Set()), lu = exact.resoudre([dehors], { largeur: 1000, hauteur: 800 }), entree = lu.de(vise)!;
  const json = (code: string) => JSON.parse(exact.table.find((t) => code.endsWith(`.${t.nom}`))!.json) as Record<string, unknown>;
  return { si: (entree.selon?.si ?? []).map(conditionDEtat), cas: (entree.selon?.cas ?? [entree.code]).map((c) => json(c).op ?? 1), conteneurs: [...lu.largeurs.keys()].map((n) => (n as { classes: string[] }).classes[0]), notes: [...exact.nonRepris.keys()] };
}
const DEHORS = '.dehors{container:equipe / inline-size}';

describe('le CSS', () => {
  it('la règle vaut quand le bloc nommé est étroit', () => {
    const lu = lire(`${DEHORS}.x{opacity:.9}@container equipe (max-width:760px){.x{opacity:.5}}`);
    expect(lu.si).toEqual([expect.stringMatching(/^largeur\d+\.auPlus\(760\)$/)]);
    expect(lu.cas).toEqual([0.9, 0.5]);
    expect(lu.conteneurs).toEqual(['dehors']);
  });
  it('sans nom, le plus proche des blocs qui se mesurent ; un nom absent ne vaut jamais', () => {
    const deux = `${DEHORS}.dedans{container-type:inline-size}`;
    expect(lire(`${deux}@container (max-width:300px){.x{opacity:.5}}`).conteneurs).toEqual(['dedans']);
    expect(lire(`${deux}@container equipe (max-width:300px){.x{opacity:.5}}`).conteneurs).toEqual(['dehors']);
    expect(lire(`${deux}@container autre (max-width:300px){.x{opacity:.5}}`).si).toEqual([]);
    // Un bloc ne se mesure pas lui-même : la règle qui le vise regarde celui qui l'entoure.
    expect(lire('.x{container-type:inline-size}@container (max-width:300px){.x{opacity:.5}}').si).toEqual([]);
  });
  it('« min-width », « width < … », « and », et les em', () => {
    const si = (c: string) => lire(`${DEHORS}@container equipe ${c}{.x{opacity:.5}}`).si.map((x) => x!.replace(/^largeur\d+\./, ''));
    expect(si('(min-width:20em)')).toEqual(['auMoins(320)']);
    expect(si('(width <= 400px)')).toEqual(['auPlus(400)']);
    expect(si('(inline-size > 400px)')).toEqual(['plusDe(400)']);
    expect(si('(min-width:300px) and (max-width:500px)').sort()).toEqual(['auMoins(300)', 'auPlus(500)']);
  });
  it('la règle reste sous son sélecteur, dans l’ordre de la feuille', () => {
    expect(lire(`${DEHORS}@container equipe (max-width:760px){.dedans .x{opacity:.5}.ailleurs .x{opacity:.1}}`).cas).toEqual([1, 0.5]);
    expect(lire(`${DEHORS}@container equipe (max-width:760px){.x{opacity:.5}}.x{opacity:.9}`).si).toEqual([]);
  });
  it('au-delà de quatre conditions, la largeur du bloc passe avant le survol et le focus, après celles du programme', () => {
    const vise = { type: 'element', genre: 'bouton', id: 'b', texte: { type: 'texte', parties: [{ texte: 'B' }] }, options: [], classes: ['x'], ligne: 1 } as unknown as NoeudVue;
    const si = (nom: string) => ({ gauche: { type: 'variable', nom }, operateur: 'vrai' }) as unknown as Test;
    const lus = (...noms: string[]) => {
      const dehors = { ...bloc(['dehors'], vise), classesSi: noms.map((nom) => ({ classes: [nom], si: si(nom) })) } as unknown as NoeudVue;
      const regles = noms.map((nom, i) => `.${nom} .x{margin-top:${i + 1}px}`).join('');
      const exact = new CssExact([{ css: `${DEHORS}.x{opacity:.9}.x:hover{color:red}.x:focus-visible{color:blue}${regles}@container equipe (max-width:760px){.x{opacity:.5}}` }], new Set());
      return (exact.resoudre([dehors], { largeur: 1000, hauteur: 800 }).de(vise)!.selon?.si ?? []).map((t) => conditionDEtat(t)?.replace(/\d+/, '') ?? (t as unknown as { gauche: { nom: string } }).gauche.nom);
    };
    expect(lus('un').sort()).toEqual(['etat.focusVisible', 'etat.survol', 'largeur.auPlus(760)', 'un']);
    expect(lus('un', 'deux').sort()).toEqual(['deux', 'etat.survol', 'largeur.auPlus(760)', 'un']);
    expect(lus('un', 'deux', 'trois').sort()).toEqual(['deux', 'largeur.auPlus(760)', 'trois', 'un']);
    expect(lus('un', 'deux', 'trois', 'quatre').sort()).toEqual(['deux', 'quatre', 'trois', 'un']);
  });
  it('une branche où l’élément n’est pas ne prend pas une des quatre places : elle est cachée tant qu’il est à l’écran', () => {
    // « :has » regarde si l'attente et la fiche sont là ; l'élément, lui, est toujours dans l'autre branche.
    const css = '.liste{container:equipe / inline-size}.vue:has(.attente) .date{color:#112233}.vue:has(.fiche) .date{color:#445566}.large .date{margin-top:1px}.date{padding-left:14px}@container equipe (max-width:760px){.date{display:none}}';
    const source = `utiliser style "./e.css"

page "accueil" en pleine fenetre dessinee pour 1440 par 900 :
    variable lu = "a"
    variable vue = "b"
    variable large = vrai
    bloc avec style "vue" :
        si lu est vide :
            texte "Un instant" avec style "attente"
        sinon :
            si vue est egal a "c" :
                texte "La fiche" avec style "fiche"
            sinon :
                bloc avec style "liste" et style "large" si large :
                    texte "26 decembre" avec style "date"
`;
    const c = compiler(source);
    expect(c.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    const fichiers = genererProjetAndroid(c.application!, { nom: 'essai', source: 'e.humalis', fichiersStyle: new Map([['./e.css', css]]) }).fichiers;
    const page = [...fichiers].find(([n, f]) => n.endsWith('.kt') && String(f).includes('TexteDessine') && String(f).includes('26 decembre'))![1] as string;
    const avant = page.slice(0, page.indexOf('26 decembre')), nom = /TexteDessine\((\w+), "$/.exec(avant)?.[1];
    expect(avant.split('\n').find((l) => l.includes(`val ${nom} = `))).toContain('auPlus(760)');
  });
  it('un « si … sinon » écrit à côté ne prend qu’une des quatre places : une de ses deux branches est toujours là', () => {
    // « :has » regarde les deux branches de deux « si » : quatre questions, mais seulement deux réponses.
    const css = '.liste{container:equipe / inline-size}.vue:has(.attente) .date{color:#112233}.vue:has(.pret) .date{color:#223344}.vue:has(.fiche) .date{color:#445566}.vue:has(.total) .date{color:#556677}.large .date{margin-top:1px}.date{padding-left:14px}@container equipe (max-width:760px){.date{display:none}}';
    const source = `utiliser style "./e.css"

page "accueil" en pleine fenetre dessinee pour 1440 par 900 :
    variable lu = "a"
    variable vue = "b"
    variable large = vrai
    bloc avec style "vue" :
        si lu est vide :
            texte "Un instant" avec style "attente"
        sinon :
            texte "Pret" avec style "pret"
        si vue est egal a "c" :
            texte "La fiche" avec style "fiche"
        sinon :
            texte "Le total" avec style "total"
        bloc avec style "liste" et style "large" si large :
            texte "26 decembre" avec style "date"
`;
    const c = compiler(source);
    expect(c.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    const fichiers = genererProjetAndroid(c.application!, { nom: 'essai', source: 'e.humalis', fichiersStyle: new Map([['./e.css', css]]) }).fichiers;
    const page = [...fichiers].find(([n, f]) => n.endsWith('.kt') && String(f).includes('TexteDessine') && String(f).includes('26 decembre'))![1] as string;
    const avant = page.slice(0, page.indexOf('26 decembre')), nom = /TexteDessine\((\w+), "$/.exec(avant)?.[1];
    expect(avant.split('\n').find((l) => l.includes(`val ${nom} = `))).toContain('auPlus(760)');
  });
  it('ce que le dessin ne lit pas est dit', () => {
    expect(lire(`${DEHORS}@container equipe (max-height:300px){.x{opacity:.5}}`).notes.join()).toMatch(/@container equipe \(max-height/);
  });
});

const SOURCE = `utiliser style "./e.css"

page "accueil" en pleine fenetre dessinee pour 1440 par 900 :
    titre "Accueil"
    bloc avec style "equipe" :
        texte "Une adresse" avec style "x"
        Membre avec nom "Awa"

composant "Membre" :
    parametre nom
    variable vu = 0
    texte nom avec style "x"
    quand la page se charge :
        changer vu par vu + 1
`;
const CSS = '.equipe{container:equipe / inline-size;padding:0 20px}.x{opacity:.9}@container equipe (max-width:300px){.x{opacity:.5}}';
const produire = (generer: unknown): Map<string, string> => {
  const { application, diagnostics } = compiler(SOURCE);
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return new Map([...(generer as (a: unknown, o: unknown) => { fichiers: Map<string, unknown> })(application, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', CSS]]) }).fichiers].map(([c, t]) => [c, String(t)]));
};
const lireFichier = (f: Map<string, string>, fin: string) => [...f].find(([c]) => c.endsWith(fin))![1];

describe('les trois cibles', () => {
  it('le bloc se mesure, et le composant dessiné à part reçoit la condition', () => {
    const [a, k, w] = [produire(genererProjetApple), produire(genererProjetAndroid), produire(genererProjetWindows)];
    expect(lireFichier(a, 'Pages/PageAccueil.swift')).toMatch(/LargeurVueHumalis\([^\n]*\) \{ largeur\d+ in/);
    expect(lireFichier(k, 'PageAccueil.kt')).toMatch(/AvecLargeur\([^\n]*\) \{ largeur\d+ ->/);
    expect(lireFichier(w, 'Pages/PageAccueil.cs')).toMatch(/Dessin\.AvecLargeur\([^\n]*largeur\d+ =>/);
    for (const page of [lireFichier(a, 'Pages/PageAccueil.swift'), lireFichier(k, 'PageAccueil.kt'), lireFichier(w, 'Pages/PageAccueil.cs')]) expect(page.match(/largeur\d+\.auPlus\(300\)/g)!.length).toBeGreaterThanOrEqual(2);
  });
  it.skipIf(manqueCompose())('Android : le Kotlin produit se compile', () => { expect(compilerCompose(new Map(produire(genererProjetAndroid)))).toEqual([]); }, 300_000);
  it.skipIf(process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)('dans une vraie fenêtre Mac : le style change avec la largeur du bloc, sans son espace intérieur', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-conteneur-'));
    try {
      const sources = [...produire(genererProjetApple)].filter(([n]) => /\/(Humalis|Pages|Composants)\/\w+\.swift$/.test(n)).map(([n, t]) => { const f = join(d, n.split('/').pop()!); writeFileSync(f, t); return f; });
      writeFileSync(join(d, 'main.swift'), `import SwiftUI
import AppKit
nonisolated(unsafe) var lus: [Bool] = []
struct Vue: View {
    let large: CGFloat
    let s = StyleHumalis.lire("{\\"d\\":\\"block\\",\\"pa\\":[0,20,0,20]}")
    var body: some View {
        LargeurVueHumalis(s) { l in
            let _ = lus.append(l.auPlus(300))
            BoiteHumalis(s) { Color.clear.frame(height: 10) }
        }.frame(width: large)
    }
}
MainActor.assumeIsolated {
    _ = NSApplication.shared
    let v = NSHostingView(rootView: Vue(large: 500)), f = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 600, height: 80), styleMask: [.titled], backing: .buffered, defer: false)
    f.contentView = v; f.orderBack(nil)
    // 340 de large et 20 de chaque côté : il reste 300, « au plus 300 » vaut ; à 342, plus.
    for l in [500.0, 340.0, 342.0, 200.0] { v.rootView = Vue(large: l); RunLoop.main.run(until: Date().addingTimeInterval(0.5)); print(Int(l), lus.last!) }
}
`);
      const r = spawnSync('swiftc', ['-swift-version', '6', '-module-cache-path', join(d, 'cache'), ...sources, join(d, 'main.swift'), '-o', join(d, 'p')], { encoding: 'utf8', timeout: 300_000 });
      expect(r.status, r.stderr.split('\n').filter((l) => l.includes('error:')).join('\n')).toBe(0);
      expect(spawnSync(join(d, 'p'), { encoding: 'utf8', timeout: 60_000 }).stdout.trim().split('\n')).toEqual(['500 false', '340 true', '342 false', '200 true']);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 400_000);
});
