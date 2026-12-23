/**
 * Une image d'une page « dessinee pour » sous Windows : elle garde sa taille naturelle dans les limites du CSS, et la page lui réserve
 * exactement la place qu'elle occupe. Le calcul C# du projet produit est joué ici, sans Windows, et comparé à Chromium.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CssExact } from '../src/cibles/commun/css-exact.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { PLACER_DESSIN_CS } from '../src/cibles/windows/bibliotheque/placer-dessin.js';
import { compiler } from '../src/compilateur.js';
import { avecDotnet, DOTNET } from './api-existante/api-simple.js';
import { playwright } from './revue-400/aide-z7.js';

type Taille = readonly [number, number];
const TAILLES: readonly Taille[] = [[1, 1], [80, 40], [900, 300], [200, 900], [1200, 1600]];
/** Le CSS de la boîte (`b`), de l'image (`i`) et de la légende qui la suit (`l`). La boîte a 450 points de large. */
const CAS: Record<string, string> = {
  'une figure dans une colonne, à gauche': '.b{display:flex;flex-direction:column;align-items:flex-start;gap:5px;margin:10px 0 14px}.i{display:block;max-width:420px;max-height:300px;object-fit:contain}',
  'une figure dans une colonne, centrée': '.b{display:flex;flex-direction:column;align-items:center}.i{display:block;max-width:420px;max-height:300px}',
  'un bloc ordinaire': '.b{padding:12px}.i{display:block;max-width:100%;max-height:260px}',
  'un bloc ordinaire, sans limite de hauteur': '.i{display:block;max-width:400px}',
  'une largeur choisie': '.i{display:block;width:180px}',
  'une hauteur choisie, avec un bord et un espace intérieur': '.b{display:flex;flex-direction:column;align-items:flex-start}.i{display:block;height:120px;max-width:100%;padding:6px;border:2px solid #000}',
  'une largeur et une hauteur choisies': '.i{display:block;width:120px;height:90px;object-fit:cover}',
  'une grille': '.b{display:grid;grid-template-columns:1fr;gap:8px}.i{display:block;max-width:100%;max-height:200px}',
  'au moins une taille': '.i{display:block;min-width:60px;max-width:400px;max-height:300px}',
};
const COMMUN = '*{box-sizing:border-box}.l{height:20px;width:70px}';
const noeud = (classe: string, corps: unknown[] = []) => ({ type: 'bloc', genre: 'bloc', options: [], classes: [classe], corps, ligne: 1 });

const styles = Object.fromEntries(Object.entries(CAS).map(([nom, css]) => {
  const exact = new CssExact([{ css: COMMUN + css }], new Set());
  const [image, legende] = [noeud('i'), noeud('l')], boite = noeud('b', [image, legende]);
  const lu = exact.resoudre([boite] as never, { largeur: 450, hauteur: 700 }, 'page', 'windows');
  const json = (n: unknown) => exact.table.find((t) => lu.de(n as never)!.code.endsWith(`.${t.nom}`))!.json;
  return [nom, [boite, image, legende].map(json)];
}));

const PROGRAMME = String.raw`using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Text.Json;
using Humalis;
CultureInfo.CurrentCulture = CultureInfo.InvariantCulture;
var x = new ContexteDessin(1, 450, 700);
var tailles = JsonSerializer.Deserialize<double[][]>("${JSON.stringify(TAILLES)}")!;
foreach (var cas in JsonDocument.Parse(File.ReadAllText("cas.json")).RootElement.EnumerateObject())
    foreach (var t in tailles)
        foreach (var tard in new[] { false, true })
        {
            StyleDessine S(int i) => StyleDessine.Lire(cas.Value[i].GetString()!);
            var image = new Boite(S(1), x) { Naturelle = tard ? (0, 0) : (t[0], t[1]) };
            var page = new Boite(StyleDessine.Racine, x, new Boite(S(0), x, image, new Boite(S(2), x)));
            // Arrivée tard : la page a déjà été placée sans elle.
            if (tard) { page.Placer(450, page.Mesurer(450, null).H, true); image.Naturelle = (t[0], t[1]); }
            var haut = page.Mesurer(450, null).H;
            Console.WriteLine($"§{cas.Name}|{t[0]}x{t[1]}|{tard}|page|0|0|450|{haut:0.00}");
            void Montrer(Boite b, double x0, double y0, double l, double h, bool libre, string nom)
            {
                foreach (var (rang, c) in b.Placer(l, h, libre).Places)
                {
                    var e = b.Enfants[rang]; var n = nom == "" ? "boite" : rang == 0 ? "image" : "legende";
                    Console.WriteLine($"§{cas.Name}|{t[0]}x{t[1]}|{tard}|{n}|{x0 + c.X:0.00}|{y0 + c.Y:0.00}|{c.L:0.00}|{c.H:0.00}");
                    if (e.Naturelle is null) Montrer(e, x0 + c.X, y0 + c.Y, c.L, c.H, c.Libre, n);
                }
            }
            Montrer(page, 0, 0, 450, haut, true, "");
        }
sealed class Boite(StyleDessine s, ContexteDessin x, params Boite[] enfants) : IElementDessin
{
    public (double L, double H)? Naturelle;
    public Boite[] Enfants => enfants;
    public StyleDessine? Style => s;
    public bool Remplace => Naturelle is not null;
    private double? contenant;
    public void Contenir(double? largeur) => contenant = largeur;
    private PlacerDessin Calcul => new(s, x, enfants) { Contenant = contenant, Naturelle = Naturelle };
    public PlacesDessin Placer(double? l, double? h, bool libre = false) => Calcul.Calculer(l, h, libre);
    public TailleDessin Mesurer(double? l, double? h) => Placer(l, h).Taille;
    public double LigneDeBase(double? l, double? h) => 0;
    public double Minimum(bool hauteur, double? l) => Calcul.Minimum(hauteur, l);
}
`;
const module = playwright();

describe.skipIf(!avecDotnet || !module)('Windows : une image prend sa place comme dans un navigateur', async () => {
  const places = new Map<string, number[]>(), attendues = new Map<string, number[]>();
  if (avecDotnet && module) {
    const d = mkdtempSync(join(tmpdir(), 'humalis-images-'));
    try {
      writeFileSync(join(d, 'Essai.csproj'), '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net10.0</TargetFramework><OutputType>Exe</OutputType><Nullable>enable</Nullable></PropertyGroup></Project>');
      writeFileSync(join(d, 'Placer.cs'), PLACER_DESSIN_CS); writeFileSync(join(d, 'Programme.cs'), PROGRAMME); writeFileSync(join(d, 'cas.json'), JSON.stringify(styles));
      const r = spawnSync(DOTNET, ['run', '-v', 'q', '-p:UseSharedCompilation=false'], { cwd: d, encoding: 'utf8', timeout: 180_000, env: { ...process.env, DOTNET_CLI_TELEMETRY_OPTOUT: '1', DOTNET_NOLOGO: '1' } });
      if (r.status !== 0) throw new Error((r.stdout + r.stderr).split('\n').filter((l) => /error|xception/.test(l)).slice(0, 8).join('\n') || r.stderr);
      for (const l of r.stdout.split('\n').filter((x) => x.startsWith('§'))) { const p = l.slice(1).split('|'); places.set(p.slice(0, 4).join('|'), p.slice(4).map(Number)); }
    } finally { rmSync(d, { recursive: true, force: true }); }
    const nav = await module.chromium.launch(), page = await nav.newPage({ viewport: { width: 450, height: 700 } });
    for (const [nom, css] of Object.entries(CAS)) for (const [l, h] of TAILLES) {
      const svg = encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${l}" height="${h}" viewBox="0 0 ${l} ${h}"/>`);
      await page.setContent(`<!doctype html><style>body{margin:0;display:flow-root}::-webkit-scrollbar{display:none}${COMMUN}${css}</style><div class="b" data-n="boite"><img class="i" data-n="image" src="data:image/svg+xml,${svg}"><div class="l" data-n="legende"></div></div>`);
      const lus: [string, number[]][] = await page.evaluate(async () => {
        const d = (globalThis as any).document;
        await d.querySelector('img').decode().catch(() => {});
        return [['page', [0, 0, 450, d.body.getBoundingClientRect().height]], ...[...d.querySelectorAll('[data-n]')].map((e: any) => { const r = e.getBoundingClientRect(); return [e.dataset.n, [r.x, r.y, r.width, r.height]]; })];
      });
      for (const [n, cadre] of lus) attendues.set(`${nom}|${l}x${h}|${n}`, cadre);
    }
    await nav.close();
  }
  it.each(Object.keys(CAS).flatMap((nom) => TAILLES.map(([l, h]) => [nom, `${l}x${h}`] as const)))('%s : %s', (nom, taille) => {
    for (const tard of ['False', 'True']) for (const n of ['page', 'boite', 'image', 'legende']) {
      const lu = places.get(`${nom}|${taille}|${tard}|${n}`)!, voulu = attendues.get(`${nom}|${taille}|${n}`)!;
      expect(Math.max(...lu.map((v, i) => Math.abs(v - voulu[i]!))), `${n}${tard === 'True' ? ' (arrivée tard)' : ''} : ${lu} au lieu de ${voulu}`).toBeLessThan(0.6);
    }
  });
});

describe('le projet produit', () => {
  const { application } = compiler('utiliser style "./e.css"\n\npage "accueil" en pleine fenetre dessinee pour 1000 par 600 :\n    titre "A"\n    image "https://exemple.org/a.png" avec description "Une photo" et style "i"\n');
  const f = genererProjetWindows(application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', '.i { max-height:300px; }']]) } as never).fichiers;
  const tout = [...f.values()].filter((c) => typeof c === 'string').join('\n');
  it('une image qui finit d’arriver redemande sa place', () => {
    expect(tout).toMatch(/class ImageHumalis : System\.Windows\.Controls\.Image/);
    expect(tout).toMatch(/DownloadCompleted \+= \(_, _\) => Arrivee\?\.Invoke\(\)/);
    expect(tout).toContain('photo.Arrivee += () => BoiteDessinee.Changer(photo);');
  });
});
