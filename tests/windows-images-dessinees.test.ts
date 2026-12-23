/**
 * Une image d'une page « dessinee pour » sous Windows : elle garde sa taille naturelle dans les limites du CSS, et la page lui réserve
 * exactement la place qu'elle occupe. Le calcul C# du projet produit est joué ici, sans Windows, et comparé à Chromium.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { PLACER_DESSIN_CS } from '../src/cibles/windows/bibliotheque/placer-dessin.js';
import { compiler } from '../src/compilateur.js';
import { CHAQUE, ecarts, placesDuNavigateur, styles, TAILLES } from './aide-images-dessinees.js';
import { avecDotnet, DOTNET } from './api-existante/api-simple.js';
import { playwright } from './revue-400/aide-z7.js';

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
            Console.WriteLine($"§{cas.Name}|{t[0]}x{t[1]}|{(tard ? "tard" : "non")}|page|0|0|450|{haut:0.00}");
            void Montrer(Boite b, double x0, double y0, double l, double h, bool libre, string nom)
            {
                foreach (var (rang, c) in b.Placer(l, h, libre).Places)
                {
                    var e = b.Enfants[rang]; var n = nom == "" ? "boite" : rang == 0 ? "image" : "legende";
                    Console.WriteLine($"§{cas.Name}|{t[0]}x{t[1]}|{(tard ? "tard" : "non")}|{n}|{x0 + c.X:0.00}|{y0 + c.Y:0.00}|{c.L:0.00}|{c.H:0.00}");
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
  const places = new Map<string, number[]>();
  let attendues = new Map<string, number[]>();
  if (avecDotnet && module) {
    const d = mkdtempSync(join(tmpdir(), 'humalis-images-'));
    try {
      writeFileSync(join(d, 'Essai.csproj'), '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net10.0</TargetFramework><OutputType>Exe</OutputType><Nullable>enable</Nullable></PropertyGroup></Project>');
      writeFileSync(join(d, 'Placer.cs'), PLACER_DESSIN_CS); writeFileSync(join(d, 'Programme.cs'), PROGRAMME); writeFileSync(join(d, 'cas.json'), JSON.stringify(styles('windows')));
      const r = spawnSync(DOTNET, ['run', '-v', 'q', '-p:UseSharedCompilation=false'], { cwd: d, encoding: 'utf8', timeout: 180_000, env: { ...process.env, DOTNET_CLI_TELEMETRY_OPTOUT: '1', DOTNET_NOLOGO: '1' } });
      if (r.status !== 0) throw new Error((r.stdout + r.stderr).split('\n').filter((l) => /error|xception/.test(l)).slice(0, 8).join('\n') || r.stderr);
      for (const l of r.stdout.split('\n').filter((x) => x.startsWith('§'))) { const p = l.slice(1).split('|'); places.set(p.slice(0, 4).join('|'), p.slice(4).map(Number)); }
    } finally { rmSync(d, { recursive: true, force: true }); }
    attendues = await placesDuNavigateur();
  }
  it.each(CHAQUE)('%s : %s', (nom, taille) => { expect(ecarts(places, attendues, nom, taille)).toEqual([]); });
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
