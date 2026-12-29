import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contenuBinaire, octetsAEcrire } from '../src/cibles/binaire.js';
import { fichierDesStyles, FICHIER_DES_STYLES, SEUIL_DES_STYLES } from '../src/cibles/commun/styles-par-numero.js';
import { partagerLesVariantes } from '../src/cibles/commun/variantes-partagees.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { TABLE_DES_STYLES_CS, VARIANTES_CS } from '../src/cibles/windows/styles-par-numero.js';
import { compiler } from '../src/compilateur.js';

/**
 * Un champ C# par style : une vraie application en portait quinze mille, tous lus d'un coup au premier écran. Au-delà d'un seuil, les
 * styles se lisent par leur numéro, un par un, dans une ressource compressée du programme.
 */
const produire = (n: number) => {
  const css = `${Array.from({ length: n }, (_, i) => `.c${i}{padding:${i + 1}px;color:#111111}`).join('')}${[1100, 1000, 900, 800].map((l) => `@media (max-width:${l}px){.c0{margin:${l}px}}`).join('')}@media (prefers-color-scheme:dark){.c1{color:#eeeeee}}`;
  const { application } = compiler(`page "accueil" en pleine fenetre dessinee pour 1280 par 820 :\n${Array.from({ length: n }, (_, i) => `    texte "T${i}" avec style "c${i}"\n`).join('')}`);
  const { fichiers } = genererProjetWindows({ ...application!, css: [...application!.css, css] }, { nom: 'Essai', source: 'a.humalis' } as never);
  return { fichiers, styles: String(fichiers.get('Humalis/StylesDessines.cs')), table: fichiers.get(`Humalis/${FICHIER_DES_STYLES}`), projet: String([...fichiers].find(([c]) => c.endsWith('.csproj'))![1]) };
};
const dotnet = process.env.HUMALIS_DOTNET ?? 'dotnet';

describe('Windows : les styles lus par leur numéro', () => {
  it('une petite application garde ses champs ; une grande n’en écrit plus un par style', () => {
    const petite = produire(3);
    expect(petite.styles).toMatch(/public static readonly StyleDessine s0 = StyleDessine\.Lire/);
    expect(petite.table).toBeUndefined();
    expect(petite.projet).not.toContain(FICHIER_DES_STYLES);
    const grande = produire(SEUIL_DES_STYLES + 100);
    expect(grande.styles).not.toMatch(/StyleDessine [sv]\d+\b/);
    expect(grande.projet).toContain(`LogicalName="humalis.${FICHIER_DES_STYLES}"`);
    for (const [chemin, code] of grande.fichiers) if (chemin.endsWith('.cs')) expect(String(code), chemin).not.toMatch(/StylesDessines\.[sv]\d/);
    expect(octetsAEcrire(String(grande.table)).length).toBeLessThan(20_000);
  });

  it('les messages de .NET ne sont livrés que dans les langues de l’application', () => {
    const { application } = compiler('langues :\n    francais\n    anglais\n    espagnol\n\npage "accueil" :\n    titre "A" en anglais "A" en espagnol "A"\n');
    const projet = (a: unknown) => String([...genererProjetWindows(a as never, { nom: 'Essai', source: 'a.humalis' } as never).fichiers].find(([c]) => c.endsWith('.csproj'))![1]);
    expect(projet(application)).toContain('<SatelliteResourceLanguages>fr;en;es</SatelliteResourceLanguages>');
    expect(projet({ ...application!, langues: undefined })).toContain('<SatelliteResourceLanguages>fr;en</SatelliteResourceLanguages>');
  });

  it('deux copies d’un composant qui ne changent que de styles n’en font plus qu’une', () => {
    const classe = (n: number, s: string) => `namespace Essai;\n\npublic sealed class ComposantCarteDessine${n} : ComposantHumalis\n{\n    private readonly string titre;\n\n    public ComposantCarteDessine${n}(string titre)\n    {\n        this.titre = titre;\n    }\n\n    public override object?[] Dessiner() => new object?[] { Dessin.Boite(() => StylesDessines.${s}) };\n}\n`;
    const r = partagerLesVariantes(new Map([['Composants/ComposantCarteDessine1.cs', classe(1, 's4')], ['Composants/ComposantCarteDessine2.cs', classe(2, 'v7')], ['Pages/PageA.cs', 'new ComposantCarteDessine1("a"), new ComposantCarteDessine2("b")']]), VARIANTES_CS);
    expect(r.retires).toEqual(['Composants/ComposantCarteDessine2.cs']);
    expect(r.jeux).toEqual([['s4', 'v7']]);
    expect(r.fichiers.get('Pages/PageA.cs')).toBe('new ComposantCarteDessine1(0, "a"), new ComposantCarteDessine1(1, "b")');
    const commune = r.fichiers.get('Composants/ComposantCarteDessine1.cs')!;
    expect(commune).toContain('    public ComposantCarteDessine1(int variante, string titre)\n    {\n        this.variante = variante;\n');
    expect(commune).toContain('StylesDessines.j(0, variante)');
  });

  it.skipIf(spawnSync(dotnet, ['--version']).status !== 0)('chaque numéro redonne son style, chaque choix le sien, chaque jeu celui de sa variante', () => {
    const css = {
      table: Array.from({ length: 600 }, (_, i) => ({ nom: `s${i}`, json: `{"n":"é${i}"}` })),
      choixNommes: [{ nom: 'v0', themes: [{ debuts: [0, 2], styles: ['s1', 's2'] }] }, { nom: 'v1', themes: [{ debuts: [0, 1], styles: ['s3', 's4'] }, { debuts: [0], styles: ['s5'] }] }],
    };
    const d = mkdtempSync(join(tmpdir(), 'humalis-styles-cs-'));
    try {
      writeFileSync(join(d, FICHIER_DES_STYLES), octetsAEcrire(contenuBinaire(fichierDesStyles(css, [['s599', 'v0'], ['v1', 's0']]))) as Uint8Array);
      writeFileSync(join(d, 'essai.csproj'), `<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net10.0</TargetFramework><Nullable>enable</Nullable><ImplicitUsings>disable</ImplicitUsings><TreatWarningsAsErrors>true</TreatWarningsAsErrors></PropertyGroup><ItemGroup><EmbeddedResource Include="${FICHIER_DES_STYLES}" LogicalName="humalis.${FICHIER_DES_STYLES}" /></ItemGroup></Project>`);
      writeFileSync(join(d, 'Programme.cs'), `using System;
using Humalis;
var o = new System.Collections.Generic.List<string> { StylesDessines.s(0).T, StylesDessines.s(255).T, StylesDessines.s(256).T, StylesDessines.s(599).T, StylesDessines.s(-1).T, StylesDessines.s(9999).T };
for (var i = 0; i < 4; i++) { Dessin.Plage = i; o.Add(StylesDessines.v(0).T + StylesDessines.v(1).T + StylesDessines.j(0, 1).T); }
o.Add(StylesDessines.j(0, 0).T + StylesDessines.j(1, 1).T + StylesDessines.j(9, 0).T + StylesDessines.j(0, 5).T);
var memes = true; System.Threading.Tasks.Parallel.For(0, 6000, i => { if (StylesDessines.s(i % 600).T != "{\\"n\\":\\"é" + i % 600 + "\\"}") memes = false; });
o.Add(memes && ReferenceEquals(StylesDessines.s(7), StylesDessines.s(7)) ? "sûr" : "faux");
Console.OutputEncoding = System.Text.Encoding.UTF8; Console.WriteLine(string.Join("\\n", o));
public sealed class StyleDessine { public string T = ""; public static StyleDessine Lire(string j) => new() { T = j }; }
public static class Dessin { public static int Plage; internal static int PlageEnCours() => Plage; }`);
      // La table garde l'en-tête du vrai fichier produit : une référence oubliée se voit ici.
      const produit = produire(SEUIL_DES_STYLES + 1).styles, debut = produit.indexOf('public static class StylesDessines');
      expect(debut).toBeGreaterThan(0);
      writeFileSync(join(d, 'StylesDessines.cs'), produit.slice(0, debut) + TABLE_DES_STYLES_CS.slice(TABLE_DES_STYLES_CS.indexOf('public static class StylesDessines')));
      const r = spawnSync(dotnet, ['run', '--nologo'], { cwd: d, encoding: 'utf8', timeout: 170_000 });
      expect(r.status, r.stdout + r.stderr).toBe(0);
      const s = (n: number) => `{"n":"é${n}"}`;
      expect(r.stdout.trim().split('\n').map((l) => l.trim())).toEqual([s(0), s(255), s(256), s(599), '{}', '{}', s(1) + s(3) + s(1), s(1) + s(5) + s(1), s(2) + s(4) + s(2), s(2) + s(5) + s(2), `${s(599)}${s(0)}{}{}`, 'sûr']);
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  }, 180_000);
});
