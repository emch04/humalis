import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BASE_DU_NAVIGATEUR, CssExact } from '../src/cibles/commun/css-exact.js';
import { largeurJs } from '../src/cibles/commun/largeur-web.js';
import { PLACER_DESSIN_CS } from '../src/cibles/windows/bibliotheque/placer-dessin.js';
import type { NoeudVue } from '../src/ri/types.js';
import { playwright } from './revue-400/aide-z7.js';
import { avecDotnet, DOTNET } from './api-existante/api-simple.js';

// Les pages « dessinee pour » sur Windows : chaque boîte à la même place que dans Chromium, à un demi-point près. Le CSS est
// résolu par le compilateur, la mise en page jouée par la bibliothèque C# du projet produit, sans Windows.

const DESSIN = { largeur: 1000, hauteur: 700 };
type Bloc = Extract<NoeudVue, { type: 'bloc' }>;
const b = (classes: string, ...corps: Bloc[]): Bloc => ({ type: 'bloc', genre: 'bloc', options: [], classes: classes.split(' ').filter(Boolean), corps, ligne: 1 }) as unknown as Bloc;
/** Un bloc « largeur reglable » : la largeur choisie, ou `null` pour celle du CSS. */
const regle = (largeur: number | null, classes: string, ...corps: Bloc[]): Bloc => Object.assign(b(classes, ...corps), { regle: largeur });
const f = (n: number, classes = 'f') => Array.from({ length: n }, () => b(classes));

/** `f` : une boîte de 60 sur 30, qui tient lieu de contenu. */
const COMMUN = '*{box-sizing:border-box}.f{width:60px;height:30px}.g{width:140px;height:50px}';
const CAS: Record<string, { css: string; vue: Bloc[] }> = {
  '« grid-column: auto » efface la place d’avant, et une rangée choisie se remplit de gauche à droite': { css: '.a{display:grid;grid-template-columns:auto auto auto minmax(0,1fr) auto;gap:4px 16px;width:600px}.n{grid-column:1 / 5;grid-row:1}.p{grid-column:2 / 4;grid-row:3}.a>.p{grid-column:auto;grid-row:2}.b{grid-column:5;grid-row:1 / 3;align-self:center}.l{display:grid;grid-template-columns:repeat(3,60px);gap:5px}.d{grid-row:2}.s{grid-row:1;grid-column:2}.k1{grid-column:1}.k2{grid-column:2}.k3{grid-column:3}', vue: [b('a', b('f n'), b('f p'), b('f p'), b('f p'), b('f p'), b('g b')), b('l', ...f(2), b('f d'), b('f d'), b('f'), b('f s')), b('l', b('f k2'), b('f k1'), b('f'), b('f k3'))] },
  '« largeur reglable » : le voisin prend la place qui reste, chacun garde son minimum': { css: '.r{display:flex}.m{width:280px;min-width:220px;max-width:440px}.v{min-width:200px}.s{flex:1}.p{max-width:50%}.h{height:20px}', vue: [b('r', regle(null, 'm h'), b('h', b('f'))), b('r', regle(360, 'm h'), b('v h', b('f'))), b('r', regle(100, 'm h'), b('s h', b('f'))), b('r', regle(900, 'm h'), b('h', b('f'))), b('r', b('s h', b('f')), regle(300, 'm h')), b('r', regle(900, 'h', b('f')), b('v h', b('f'))), b('r', regle(700, 'p h', b('f')), b('h', b('f'))), b('r', b('v h', b('f')), regle(333, 'h', b('f')), b('h', b('f')))] },
  '« largeur reglable » : pas de bord seul, empilé ou caché': { css: '.r{display:flex}.c{display:flex;flex-direction:column}.m{width:280px}.h{height:20px}', vue: [b('r', regle(300, 'm h')), b('c', regle(null, 'm h'), b('h', b('f'))), b('', regle(null, 'm h'), b('h', b('f')))] },
  'les rangées en parts : leur contenu, sauf « minmax(0, 1fr) » ou une zone qui défile': { css: '.a{display:grid;grid-template-rows:20px 1fr;height:60px}.n{grid-template-rows:20px minmax(0,1fr)}.d{overflow-y:auto}.e{display:grid;grid-template-rows:minmax(50px,auto) minmax(10px,auto)}.s{height:120px}', vue: [b('a', b(''), b('', b('g'))), b('a n', b(''), b('', b('g'))), b('a', b(''), b('d', b('g'))), b('e', b('', b('f')), b('', b('f'))), b('a s', b(''), b('', b('g')))] },
  '« minmax » : le minimum, puis le maximum, puis les parts': { css: '.a{display:grid;grid-template-columns:minmax(320px,600px) minmax(360px,1fr);gap:20px}.l{width:760px}.t{width:500px}.b{display:grid;grid-template-columns:minmax(100px,200px) minmax(50px,400px) 80px;width:420px}.h{height:20px}', vue: [b('a', b('h'), b('h')), b('a l', b('h'), b('h')), b('a t', b('h'), b('h')), b('b', b('h'), b('h'), b('h'))] },
  'une part ne descend pas sous son contenu, sauf « minmax(0, 1fr) » ou un contenu coupé': { css: '.a{display:grid;grid-template-columns:1fr 1fr;width:220px}.n{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.k{overflow:hidden}.t{display:grid;grid-template-columns:1fr 2fr 1fr;width:300px}', vue: [b('a', b('', b('g')), b('', b('f'))), b('a n', b('', b('g')), b('', b('f'))), b('a', b('k', b('g')), b('', b('f'))), b('t', b('', b('g')), b('', b('f')), b('', b('f')))] },
  'une boîte sans largeur : rien ne passe sous zéro': { css: '.z{width:0;display:flex;flex-direction:column}.y{width:0;display:flex}.g{width:0;display:grid;grid-template-columns:1fr 1fr;gap:10px}.w{width:0;overflow:hidden}.m{margin:4px 20px;padding:6px 12px;border:1px solid #000}.h{height:0;display:flex}.v{margin:10px 0}.c{align-items:center}.q{width:100%;height:10px;margin:0 9px}', vue: [b('z', b('m', b('f')), b('q')), b('z c', b('m', b('f')), b('q')), b('y', b('m', b('f')), b('q')), b('g', b('m', b('f')), b('m', b('f'))), b('w', b('m', b('f')), b('q')), b('h', b('m v'), b('v', b('f')))] },
  'un espace intérieur qui suit l’écran ou la largeur': { css: '.a{padding:10px max(16px, 6vw)}.c{display:flex;width:400px;padding:5% 0 0 10%}.d{flex:1;padding:0 clamp(4px, 2vw, 12px)}', vue: [b('a', ...f(2)), b('c', b('d', b('f')), b('d', b('g')))] },
  '« auto-fit » : les colonnes sans élément disparaissent': { css: '.a{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px}.b{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:12px}.h{height:20px}', vue: [b('a', ...f(2, 'h')), b('b', ...f(2, 'h')), b('a', ...f(7, 'h'))] },
  'une rangée : écart, centrée en hauteur, un élément qui pousse les autres': { css: '.r{display:flex;align-items:center;gap:12px;padding:10px 20px;height:80px}.p{margin-left:auto}', vue: [b('r', b('f'), b('g'), b('f p'))] },
  'une rangée : répartie, puis centrée': { css: '.r{display:flex;justify-content:space-between}.s{display:flex;justify-content:center;gap:8px;margin-top:20px}.t{display:flex;justify-content:space-evenly}.u{display:flex;justify-content:space-around;align-items:flex-end;height:90px}', vue: [b('r', ...f(3)), b('s', ...f(3)), b('t', ...f(3)), b('u', b('f'), b('g'), b('f'))] },
  'flex : grandir, rétrécir, partir de zéro, bornes': { css: '.r{display:flex;gap:10px;width:500px}.a{flex:1;height:20px}.d{flex:2 1 0;height:20px}.l{flex:0 0 200px;height:20px}.m{flex:1;max-width:120px;height:20px}.n{width:400px;height:20px}', vue: [b('r', b('a'), b('d')), b('r', b('l'), b('a'), b('m')), b('r', b('n'), b('n')), b('r', b('l'), b('n'))] },
  'une rangée qui passe à la ligne': { css: '.r{display:flex;flex-wrap:wrap;gap:10px 14px;width:330px;padding:5px}', vue: [b('r', b('f'), b('g'), b('f'), b('g'), b('f')), b('f')] },
  'une colonne de toute la hauteur, son pied en bas': { css: '.c{display:flex;flex-direction:column;height:100vh;width:260px;padding:16px;gap:8px}.m{flex:1}.p{margin-top:auto}.e{align-self:flex-end}', vue: [b('c', b('f'), b('m', b('f')), b('f p'), b('f e'))] },
  'deux colonnes côte à côte, la page à droite': { css: '.e{display:flex;min-height:100vh}.b{width:248px;flex:none;display:flex;flex-direction:column}.p{flex:1;min-width:0;padding:32px}.r{display:grid;grid-template-columns:1fr 1fr;gap:20px}', vue: [b('e', b('b', b('f'), b('f')), b('p', b('g'), b('r', b('f'), b('g'), b('f'))))] },
  'le flot : marges qui se fondent, largeur maximale centrée': { css: '.a{margin:20px 0;height:40px}.c{margin:30px auto;max-width:400px;height:40px}.d{margin:-10px 0 0 30px;height:20px;width:50%}', vue: [b('a'), b('c'), b('a'), b('d')] },
  'une grille : colonnes fixes, parts, contenu, deux rangées': { css: '.g1{display:grid;grid-template-columns:200px 1fr 2fr;gap:10px 16px}.g2{display:grid;grid-template-columns:auto 1fr;gap:6px;margin-top:20px}.t{grid-column:1 / -1;height:24px}.d{grid-column:span 2;height:24px}', vue: [b('g1', b('f'), b('g'), b('f'), b('t'), b('d'), b('f')), b('g2', b('g'), b('f'), b('f'), b('g'))] },
  'une grille : rangées en parts, alignement, place choisie': { css: '.g1{display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:60px 1fr;height:300px;gap:10px;align-items:center;justify-items:center}.z{grid-column:3;grid-row:1 / 3}.h{justify-self:end;align-self:start}', vue: [b('g1', b('f'), b('f z'), b('g'), b('f h'), b('f'))] },
  'une grille au milieu (place-items)': { css: '.v{display:grid;place-items:center;height:400px}.w{display:grid;justify-content:center;align-content:center;height:200px;grid-template-columns:100px 100px;gap:10px}', vue: [b('v', b('g')), b('w', ...f(4))] },
  'une grille qui choisit son nombre de colonnes': { css: '.g1{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:12px}.k{height:40px}', vue: [b('g1', ...f(7, 'k'))] },
  'le placement absolu : coins, tendu, centré, pourcentages': { css: '.c{position:relative;height:300px;width:500px;border:4px solid #000;padding:20px}.a{position:absolute}.i{top:10px;right:12px}.j{bottom:8px;left:6px}.k{inset:30px 40px;width:auto;height:auto}.l{top:50%;left:50%;transform:translate(-50%,-50%)}.m{left:0;right:0;top:0;height:6px;width:auto}.n{inset:0;margin:auto}', vue: [b('c', b('f'), b('f a i'), b('g a j'), b('f a k'), b('f a l'), b('f a m'), b('f a n'))] },
  'une pastille et ses deux chiffres au milieu': { css: '.p{display:inline-flex;align-items:center;justify-content:center;width:46px;height:46px;border:1px solid #000;border-radius:50%}.x{width:20px;height:16px}', vue: [b('p', b('x')), b('f')] },
  'bornes, proportions et bordures': { css: '.a{width:80%;max-width:600px;min-height:120px;padding:10px;border:2px solid #000;display:flex}.b{width:100%;height:100%}.r{width:320px;aspect-ratio:16/9}.v{height:calc(100vh - 500px);width:min(300px,50%)}', vue: [b('a', b('b')), b('r'), b('v')] },
  'colonne centrée, éléments à leur largeur': { css: '.c{display:flex;flex-direction:column;align-items:center;gap:10px;padding:30px}.d{display:flex;gap:6px}.w{width:100%;max-width:420px;height:20px}', vue: [b('c', b('f'), b('d', b('f'), b('g')), b('w'))] },
  'flex : plusieurs bornes à la fois, et des parts sous 1': { css: '.r{display:flex;width:600px;gap:10px;margin-bottom:6px}.a{flex:1;min-width:220px;height:20px}.d{flex:1;max-width:90px;height:20px}.e{flex:1;height:20px}.s{flex:0 1 300px;min-width:250px;height:20px}.t{flex:0 3 300px;height:20px}.u{flex-grow:.25;width:100px;height:20px}', vue: [b('r', b('a'), b('d'), b('e'), b('e')), b('r', b('s'), b('t'), b('t')), b('r', b('u'), b('u'))] },
  'une fenêtre au-dessus du voile, et un en-tête qui tient ses bords': { css: '.v{position:relative;height:600px}.o{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:24px}.w{width:min(440px,100% - 32px);max-height:80%;display:flex;flex-direction:column;gap:12px;padding:20px;border:1px solid #000}.h{display:flex;justify-content:space-between;align-items:center;min-height:52px;padding:0 16px}.x{display:flex;gap:4px;flex:none}', vue: [b('v', b('h', b('g'), b('x', b('f'), b('f'))), b('o', b('w', b('f'), b('h', b('f'), b('f')))))] },
  'une grille qui se resserre et des colonnes au contenu': { css: '.g1{display:grid;grid-template-columns:auto auto 1fr auto;gap:8px;width:420px}.g2{display:grid;grid-template-columns:max-content 1fr;width:300px;gap:4px 12px}.m{margin:6px 10px}', vue: [b('g1', b('f'), b('g'), b('f'), b('f')), b('g2', b('f m'), b('f'), b('g'), b('f'))] },
  'dans une colonne, « margin: auto » en travers centre, et la largeur se borne avant': { css: '.c{display:flex;flex-direction:column;width:600px;gap:6px}.m{margin:0 auto;width:200px;height:20px}.w{margin:0 auto;width:100%;max-width:300px;height:20px}.a{margin-left:auto;width:80px;height:20px}.t{margin:0 auto;max-width:240px}.r{display:flex;height:90px}.v{margin:auto 0;width:40px;height:20px}', vue: [b('c', b('m'), b('w'), b('a'), b('t', b('f'))), b('r', b('v'), b('f'))] },
  'une colonne trop haute : le contenu garde sa hauteur, sauf ce qui défile ou se coupe': { css: '.c{display:flex;flex-direction:column;height:200px;width:300px}.k{padding:10px}.s{overflow-y:auto}.h{overflow:hidden}.z{height:120px;width:50px}.n{min-height:0}', vue: [b('c', b('k', b('z')), b('s', b('z'), b('z')), b('k', b('f'))), b('c', b('h', b('z')), b('k', b('z')), b('n', b('z')))] },
  'une rangée trop étroite : aucun élément ne rétrécit sous son contenu': { css: '.r{display:flex;width:260px;gap:10px}.i{display:flex;gap:6px;padding:0 4px}.l{flex:1}.x{overflow:hidden}.o{min-width:0}.g{flex:none}', vue: [b('r', b('i', b('g'), b('g')), b('l', b('f'))), b('r', b('x i', b('g')), b('i', b('g')), b('o', b('g'))), b('r', b('l', b('g')), b('l', b('f')))] },
  'l’ordre, une rangée dans une colonne qui rétrécit': { css: '.c{display:flex;height:200px;width:300px;flex-direction:column}.k{height:150px;width:100%}.o{order:-1}.r{display:flex;gap:4px;align-items:stretch}.h{width:30px}', vue: [b('c', b('k'), b('k'), b('f o')), b('r', b('h'), b('g'), b('h'))] },
};

interface Arbre { i: number; s: string; e: Arbre[]; r?: number | null }
const arbres = Object.fromEntries(Object.entries(CAS).map(([nom, { css, vue }]) => {
  const exact = new CssExact([{ css: COMMUN + css }], new Set());
  const lu = exact.resoudre(vue, DESSIN, 'page', 'windows');
  const json = (code: string) => exact.table.find((t) => code.endsWith(`.${t.nom}`))!.json;
  let n = 0;
  const arbre = (x: Bloc): Arbre => ({ i: n++, s: json(lu.de(x)!.code), e: (x.corps as Bloc[]).map(arbre), ...('regle' in x ? { r: x.regle as number | null } : {}) });
  return [nom, { i: -1, s: json(lu.page), e: vue.map(arbre) } as Arbre];
}));

const PROGRAMME = String.raw`using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text.Json;
using Humalis;
CultureInfo.CurrentCulture = CultureInfo.InvariantCulture;
var x = new ContexteDessin(1, ${DESSIN.largeur}, ${DESSIN.hauteur});
foreach (var cas in JsonDocument.Parse(File.ReadAllText("cas.json")).RootElement.EnumerateObject())
{
    var page = new Boite(cas.Value, x);
    void Montrer(Boite boite, double x0, double y0, double l, double h, bool libre)
    {
        foreach (var (rang, c) in boite.Placer(l, h, libre).Places.OrderBy(p => p.Rang))
        {
            if (boite.Enfants[rang].Style is { Reglable: true }) { var bord = boite.Placer(l, h, libre).Bords!.First(b => b.Rang == rang); Console.WriteLine($"£{cas.Name}|{boite.Enfants[rang].Numero}|{bord.Cote}|{bord.Min:0}|{bord.Max:0}"); }
            Console.WriteLine($"§{cas.Name}|{boite.Enfants[rang].Numero}|{x0 + c.X:0.00}|{y0 + c.Y:0.00}|{c.L:0.00}|{c.H:0.00}");
            Montrer(boite.Enfants[rang], x0 + c.X, y0 + c.Y, c.L, c.H, c.Libre);
        }
    }
    Montrer(page, 0, 0, ${DESSIN.largeur}, page.Mesurer(${DESSIN.largeur}, null).H, true);
}
sealed class Boite : IElementDessin
{
    private readonly ContexteDessin x;
    public readonly int Numero;
    public readonly List<Boite> Enfants;
    public StyleDessine? Style { get; }
    public Boite(JsonElement j, ContexteDessin x) { this.x = x; Numero = j.GetProperty("i").GetInt32(); Style = StyleDessine.Lire(j.GetProperty("s").GetString()!); if (j.TryGetProperty("r", out var r)) Style = Style.Regler(r.ValueKind == JsonValueKind.Number ? r.GetDouble() : null); Enfants = j.GetProperty("e").EnumerateArray().Select(e => new Boite(e, x)).ToList(); }
    public PlacesDessin Placer(double? l, double? h, bool libre = false) => new PlacerDessin(Style!, x, Enfants) { Contenant = contenant }.Calculer(l, h, libre);
    public TailleDessin Mesurer(double? l, double? h) => Placer(l, h).Taille;
    public double LigneDeBase(double? l, double? h) => 0;
    public double Minimum(bool hauteur, double? l) => new PlacerDessin(Style!, x, Enfants) { Contenant = contenant }.Minimum(hauteur, l);
    private double? contenant;
    public void Contenir(double? largeur) => contenant = largeur;
}
`;

const module = playwright();

describe.skipIf(!avecDotnet || !module)('Windows : une page dessinée place ses boîtes comme un navigateur', async () => {
  const places = new Map<string, Map<number, number[]>>(), attendues = new Map<string, Map<number, number[]>>();
  const bords = new Map<string, number[][]>(), bordsAttendus = new Map<string, number[][]>();
  if (avecDotnet && module) {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-placer-'));
    try {
      const ecrire = (nom: string, texte: string) => writeFileSync(join(dossier, nom), texte);
      ecrire('Essai.csproj', '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net10.0</TargetFramework><OutputType>Exe</OutputType><Nullable>enable</Nullable></PropertyGroup></Project>');
      ecrire('Placer.cs', PLACER_DESSIN_CS); ecrire('Programme.cs', PROGRAMME); ecrire('cas.json', JSON.stringify(arbres));
      const r = spawnSync(DOTNET, ['run', '-v', 'q', '-p:UseSharedCompilation=false'], { cwd: dossier, encoding: 'utf8', timeout: 180_000, env: { ...process.env, DOTNET_CLI_TELEMETRY_OPTOUT: '1', DOTNET_NOLOGO: '1' } });
      if (r.status !== 0) throw new Error((r.stdout + r.stderr).split('\n').filter((l) => /error|xception/.test(l)).slice(0, 12).join('\n') || r.stderr);
      for (const l of r.stdout.split('\n').filter((x) => x.startsWith('§'))) {
        const [nom, i, ...cadre] = l.slice(1).split('|');
        places.set(nom!, (places.get(nom!) ?? new Map()).set(Number(i), cadre.map(Number)));
      }
      for (const l of r.stdout.split('\n').filter((x) => x.startsWith('£'))) { const [nom, ...reste] = l.slice(1).split('|'); bords.set(nom!, [...(bords.get(nom!) ?? []), reste.map(Number)]); }
    } finally { rmSync(dossier, { recursive: true, force: true }); }
    const navigateur = await module.chromium.launch();
    const page = await navigateur.newPage({ viewport: { width: DESSIN.largeur, height: DESSIN.hauteur } });
    for (const [nom, { css, vue }] of Object.entries(CAS)) {
      let n = 0;
      const html = (x: Bloc): string => `<div data-i="${n++}"${'regle' in x ? ` data-regle="${x.regle}"` : ''} class="humalis-bloc ${x.classes.join(' ')}">${(x.corps as Bloc[]).map(html).join('')}</div>`;
      await page.setContent(`<!doctype html><html><head><style>body{margin:0}::-webkit-scrollbar{display:none}${BASE_DU_NAVIGATEUR}${COMMUN}${css}</style></head><body><div><main class="humalis-page">${vue.map(html).join('')}</main></div></body></html>`);
      // « largeur reglable » : le code du site lui-même, posé sur la page.
      const regles: number[][] = await page.evaluate(async (code: string) => {
        const d = (globalThis as any).document, lus: number[][] = [];
        const poser = new Function(`${code}; return largeurReglable;`)();
        for (const e of d.querySelectorAll('[data-regle]')) {
          const n = e.dataset.regle === 'null' ? null : Number(e.dataset.regle);
          poser(e, { lire: () => n, ecrire: () => {}, depart: null, nom: 'Régler', repere: 'r' }).largeurHumalis.placer();
        }
        await new Promise((fini) => (globalThis as any).requestAnimationFrame(() => (globalThis as any).requestAnimationFrame(fini)));
        for (const e of d.querySelectorAll('[data-regle]')) {
          const p = e.querySelector(':scope > .humalis-largeur');
          lus.push([Number(e.dataset.i), p.hidden ? 0 : p.style.right === '0px' ? 1 : -1, Number(p.getAttribute('aria-valuemin')), Number(p.getAttribute('aria-valuemax'))]);
        }
        return lus;
      }, largeurJs('() => {}'));
      bordsAttendus.set(nom, regles);
      const lus: [number, number[]][] = await page.evaluate(() => [...(globalThis as any).document.querySelectorAll('[data-i]')].map((e: any) => { const r = e.getBoundingClientRect(); return [Number(e.dataset.i), [r.x, r.y, r.width, r.height]]; }));
      attendues.set(nom, new Map(lus));
    }
    await navigateur.close();
  }
  it.each(Object.keys(CAS))('%s', (nom) => {
    const proche = (a: number[] | undefined, z: number[]) => a?.every((v, i) => Math.abs(v - z[i]!) <= 0.5) ?? false;
    const ecarts = [...attendues.get(nom)!].filter(([i, z]) => !proche(places.get(nom)?.get(i), z)).map(([i, z]) => `n° ${i} : ${places.get(nom)?.get(i)?.join(' ')} au lieu de ${z.join(' ')}`);
    expect(ecarts).toEqual([]);
    // Sans bord, les limites ne servent pas.
    const dits = (l: number[][] | undefined) => (l ?? []).map((x) => (x[1] === 0 ? [x[0], 0] : x)).sort((x, y) => x[0]! - y[0]!);
    expect(dits(bords.get(nom))).toEqual(dits(bordsAttendus.get(nom)));
  });
});
