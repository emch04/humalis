import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BASE_DU_NAVIGATEUR, CssExact } from '../src/cibles/commun/css-exact.js';
import { largeurJs } from '../src/cibles/commun/largeur-web.js';
import { PLACER_DESSIN_CS } from '../src/cibles/windows/bibliotheque/placer-dessin.js';
import { CAS, COMMUN, type Bloc } from './aide-cas-de-placement.js';
import { playwright } from './revue-400/aide-z7.js';
import { avecDotnet, DOTNET } from './api-existante/api-simple.js';

// Les pages « dessinee pour » sur Windows : chaque boîte à la même place que dans Chromium, à un demi-point près. Le CSS est
// résolu par le compilateur, la mise en page jouée par la bibliothèque C# du projet produit, sans Windows.

// Une conversation réglée à 5 000 points, et une copie qui en demande 360 au moins.
const REDUIT = { css: '.r{display:flex}.m{flex:none;width:600px;min-width:320px}.v{flex:1;min-width:360px}.h{height:20px}', vue: [Object.assign({ type: 'bloc', genre: 'bloc', options: [], classes: ['r'], ligne: 1, corps: [
  { type: 'bloc', genre: 'bloc', options: [], classes: ['m', 'h'], ligne: 1, corps: [], regle: 5000 }, { type: 'bloc', genre: 'bloc', options: [], classes: ['v', 'h'], ligne: 1, corps: [] }] })] as unknown as Bloc[] };
const DESSIN = { largeur: 1000, hauteur: 700 };
interface Arbre { i: number; s: string; e: Arbre[]; r?: number | null }
const arbreDe = ({ css, vue }: { css: string; vue: Bloc[] }): Arbre => {
  const exact = new CssExact([{ css: COMMUN + css }], new Set());
  const lu = exact.resoudre(vue, DESSIN, 'page', 'windows');
  const json = (code: string) => exact.table.find((t) => code.endsWith(`.${t.nom}`))!.json;
  let n = 0;
  const arbre = (x: Bloc): Arbre => ({ i: n++, s: json(lu.de(x)!.code), e: (x.corps as Bloc[]).map(arbre), ...('regle' in x ? { r: x.regle as number | null } : {}) });
  return { i: -1, s: json(lu.page), e: vue.map(arbre) };
};
const arbres = Object.fromEntries(Object.entries(CAS).map(([nom, cas]) => [nom, arbreDe(cas)]));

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
            if (c.Colonnes is { } siennes) boite.Enfants[rang].PoserColonnes(siennes);
            Montrer(boite.Enfants[rang], x0 + c.X, y0 + c.Y, c.L, c.H, c.Libre);
        }
    }
    Montrer(page, 0, 0, ${DESSIN.largeur}, page.Mesurer(${DESSIN.largeur}, null).H, true);
}
// La même rangée dans un dessin réduit : les minimums suivent l'échelle, et le voisin garde le sien quand la largeur choisie est trop grande.
foreach (var z in new[] { 1, 0.85, 1.25 })
{
    var rangee = new Boite(JsonDocument.Parse(File.ReadAllText("reduit.json")).RootElement, new ContexteDessin(z, 1000, 700)).Enfants[0];
    var places = rangee.Placer(1000, 400);
    var bord = places.Bords!.Single();
    Console.WriteLine($"¤{z}|{bord.Max / z:0.0}|{(1000 - bord.Max) / z:0.0}|{places.Places[0].Cadre.L / z:0.0}|{places.Places[1].Cadre.L / z:0.0}");
}
sealed class Boite : IElementDessin
{
    private readonly ContexteDessin x;
    public readonly int Numero;
    public readonly List<Boite> Enfants;
    public StyleDessine? Style { get; }
    public Boite(JsonElement j, ContexteDessin x) { this.x = x; Numero = j.GetProperty("i").GetInt32(); Style = StyleDessine.Lire(j.GetProperty("s").GetString()!); if (j.TryGetProperty("r", out var r)) Style = Style.Regler(r.ValueKind == JsonValueKind.Number ? r.GetDouble() : null); Enfants = j.GetProperty("e").EnumerateArray().Select(e => new Boite(e, x)).ToList(); }
    public PlacesDessin Placer(double? l, double? h, bool libre = false) => new PlacerDessin(Style!, x, Enfants) { Contenant = contenant, Colonnes = colonnes }.Calculer(l, h, libre);
    public TailleDessin Mesurer(double? l, double? h) => Placer(l, h).Taille;
    public double LigneDeBase(double? l, double? h) => 0;
    public double Minimum(bool hauteur, double? l) => new PlacerDessin(Style!, x, Enfants) { Contenant = contenant, Colonnes = colonnes }.Minimum(hauteur, l);
    private double? contenant;
    private ColonnesDessin? colonnes;
    public IReadOnlyList<IElementDessin> Cellules => Enfants;
    public void PoserColonnes(ColonnesDessin? c) => colonnes = c;
    public void Contenir(double? largeur) => contenant = largeur;
}
`;

const module = playwright();

describe.skipIf(!avecDotnet || !module)('Windows : une page dessinée place ses boîtes comme un navigateur', async () => {
  const places = new Map<string, Map<number, number[]>>(), attendues = new Map<string, Map<number, number[]>>();
  let reduits: string[] = [];
  const bords = new Map<string, number[][]>(), bordsAttendus = new Map<string, number[][]>();
  if (avecDotnet && module) {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-placer-'));
    try {
      const ecrire = (nom: string, texte: string) => writeFileSync(join(dossier, nom), texte);
      ecrire('Essai.csproj', '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net10.0</TargetFramework><OutputType>Exe</OutputType><Nullable>enable</Nullable></PropertyGroup></Project>');
      ecrire('Placer.cs', PLACER_DESSIN_CS); ecrire('Programme.cs', PROGRAMME); ecrire('cas.json', JSON.stringify(arbres)); ecrire('reduit.json', JSON.stringify(arbreDe(REDUIT)));
      const r = spawnSync(DOTNET, ['run', '-v', 'q', '-p:UseSharedCompilation=false'], { cwd: dossier, encoding: 'utf8', timeout: 180_000, env: { ...process.env, DOTNET_CLI_TELEMETRY_OPTOUT: '1', DOTNET_NOLOGO: '1' } });
      if (r.status !== 0) throw new Error((r.stdout + r.stderr).split('\n').filter((l) => /error|xception/.test(l)).slice(0, 12).join('\n') || r.stderr);
      for (const l of r.stdout.split('\n').filter((x) => x.startsWith('§'))) {
        const [nom, i, ...cadre] = l.slice(1).split('|');
        places.set(nom!, (places.get(nom!) ?? new Map()).set(Number(i), cadre.map(Number)));
      }
      reduits = r.stdout.split('\n').filter((x) => x.startsWith('¤')).map((x) => x.slice(1).trim());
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
          poser(e, { lire: () => n, ecrire: () => {}, depart: null, nom: () => 'Régler', repere: 'r' }).largeurHumalis.placer();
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
  it('« largeur reglable », à toute échelle : le voisin garde sa largeur minimale', () => {
    // L'échelle, le maximum, ce qu'il laisse au voisin, la largeur prise et celle du voisin, en points du dessin.
    expect(reduits).toEqual(['1|640.0|360.0|640.0|360.0', '0.85|816.5|360.0|816.5|360.0', '1.25|440.0|360.0|440.0|360.0']);
  });
  it.each(Object.keys(CAS))('%s', (nom) => {
    const proche = (a: number[] | undefined, z: number[]) => a?.every((v, i) => Math.abs(v - z[i]!) <= 0.5) ?? false;
    const ecarts = [...attendues.get(nom)!].filter(([i, z]) => !proche(places.get(nom)?.get(i), z)).map(([i, z]) => `n° ${i} : ${places.get(nom)?.get(i)?.join(' ')} au lieu de ${z.join(' ')}`);
    expect(ecarts).toEqual([]);
    // Sans bord, les limites ne servent pas.
    const dits = (l: number[][] | undefined) => (l ?? []).map((x) => (x[1] === 0 ? [x[0], 0] : x)).sort((x, y) => x[0]! - y[0]!);
    expect(dits(bords.get(nom))).toEqual(dits(bordsAttendus.get(nom)));
  });
});
