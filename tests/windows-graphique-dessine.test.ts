/** Le graphique d'une page dessinée sur Windows : les mêmes formes que sur le site, pour les mêmes données, et le style de chaque partie. */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GEOMETRIE_GRAPHIQUE_CS } from '../src/cibles/windows/bibliotheque/graphique-dessine.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { attendu, CAS, propre } from './aide-graphiques-dessines.js';
import { avecDotnet, DOTNET } from './api-existante/api-simple.js';

const reel = (v: number | null) => (v === null ? 'null' : `${v}d`);
const PROGRAMME = `using System;
using System.Globalization;
using System.Linq;
using Humalis;
CultureInfo.CurrentCulture = new CultureInfo("fr-FR");
Console.OutputEncoding = System.Text.Encoding.UTF8;
static string N(double v) => (Math.Floor(v * 100 + 0.5) / 100 + 0.0).ToString("0.##", CultureInfo.InvariantCulture) is "-0" ? "0" : (Math.Floor(v * 100 + 0.5) / 100).ToString("0.##", CultureInfo.InvariantCulture);
static void Montrer(Graphe g)
{
    Console.WriteLine("§" + string.Join("|", N(g.Largeur), N(g.Hauteur), g.Vide ? "true" : "false", string.Join(",", g.Legende.Select(l => l.Nom + "/" + l.Couleur + "/" + l.Repere)), string.Join(";", g.Lignes.Select(l => string.Join("/", l)))));
    foreach (var f in g.Formes)
        Console.WriteLine("§" + string.Join("|", f.Type, f.Role, f.Couleur, string.Join(" ", (f.Type switch { "ligne" or "rect" => new[] { f.X, f.Y, f.X2, f.Y2 }, "cercle" => new[] { f.X, f.Y, f.X2 }, "texte" => new[] { f.X, f.Y }, _ => Array.Empty<double>() }).Select(N)), f.Texte, f.Type == "texte" ? f.Ancre : "", string.Join(" ", f.D.Select(o => o is double d ? N(d) : (string)o))));
    Console.WriteLine("§fin");
}
${CAS.map((c) => `Montrer(GeometrieGraphique.Calculer("${c.genre}", new[] { ${c.etiquettes.map((e) => JSON.stringify(e)).join(', ')} }, new[] { ${c.series.map((s, i) => `new SerieGraphe("s${i}", new double?[] { ${s.map(reel).join(', ')} })`).join(', ')} }, ${'proportions' in c ? `(${c.proportions[0]}d, ${c.proportions[1]}d)` : 'null'}, ${c.douce}, N, ${c.largeur}, "Libellé", "Part"));`).join('\n')}
`;

describe.skipIf(!avecDotnet)('Windows : la géométrie d’un graphique est celle du site', () => {
  let sorties: string[][] = [];
  if (avecDotnet) {
    const d = mkdtempSync(join(tmpdir(), 'humalis-graphe-cs-'));
    try {
      writeFileSync(join(d, 'Essai.csproj'), '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net10.0</TargetFramework><Nullable>enable</Nullable></PropertyGroup></Project>');
      writeFileSync(join(d, 'Graphe.cs'), GEOMETRIE_GRAPHIQUE_CS);
      writeFileSync(join(d, 'Programme.cs'), PROGRAMME);
      const r = spawnSync(DOTNET, ['run', '--project', join(d, 'Essai.csproj'), '-v', 'q', '-p:UseSharedCompilation=false'], { encoding: 'utf8', timeout: 230_000 });
      if (r.status !== 0) throw new Error(r.stdout + r.stderr);
      sorties = r.stdout.split('\n').filter((l) => l.startsWith('§')).map((l) => l.slice(1).trimEnd()).join('\n').split('fin').map((x) => x.trim().split('\n'));
    } finally { rmSync(d, { recursive: true, force: true }); }
  }
  it.each(CAS.map((c, i) => [i, c.genre] as const))('cas %i : %s', (i) => {
    expect(sorties[i]!.map(propre)).toEqual(attendu(i));
  });
});

describe('Windows, page dessinée : un graphique suit le CSS', () => {
  const CSS = '.courbe .humalis-graphique{margin:0}.courbe .humalis-graphique>.humalis-graphique-large{display:block}.courbe .humalis-graphique>.humalis-graphique-etroit{display:none}.courbe :is(.humalis-graphique-grille,.humalis-graphique-graduation,.humalis-graphique-donnees){display:none}.courbe .humalis-graphique-etiquette{font-size:13px;fill:#ff0000}.courbe .humalis-graphique-courbe{stroke:#7651ec;stroke-width:2;vector-effect:non-scaling-stroke}.humalis-graphique-aire{fill:none}';
  const projet = (lignes: string[], css = CSS) => {
    const { application, diagnostics } = compiler(`utiliser style "./e.css"\n\npage "accueil" dessinee pour 1280 par 820 :\n${lignes.map((l) => `    ${l}`).join('\n')}\n`);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const lu = genererProjetWindows(application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', css]]) });
    const lire = (nom: string) => String(lu.fichiers.get(nom) ?? '');
    const page = lire('Pages/PageAccueil.cs');
    /** Le style d'une partie, en JSON, dans la page produite. */
    const style = (cle: string) => {
      const nom = new RegExp(`\\["${cle.replace('@', '\\@')}"\\] = (?:Dessin\\.varianteHumalis\\()?StylesDessines\\.(\\w+)`).exec(page)?.[1];
      const json = new RegExp(`StyleDessine ${nom} = StyleDessine\\.Lire\\("(.*)"\\);`).exec(lire('Humalis/StylesDessines.cs'))?.[1];
      return json === undefined ? undefined : (JSON.parse(json.replaceAll('\\"', '"')) as Record<string, unknown>);
    };
    return { page, style, lire, diagnostics: lu.diagnostics };
  };
  const GRAPHIQUE = ['variable points = [3, 8, 2]', 'bloc avec style "courbe" :', '    graphique en courbe points avec couleur violet et proportions 5 sur 2 et description "Erreurs"'];

  it('le dessin a la géométrie du site, et ne prend plus l’allure de Windows', () => {
    const { page, lire, diagnostics } = projet(GRAPHIQUE);
    expect(page).toContain('GraphiquesDessines.Creer(');
    expect(page).not.toContain('GraphiqueFabrique.Creer(');
    expect(page).toContain('(5d, 2d)');
    expect(lire('Humalis/GeometrieGraphique.cs')).toContain('public static class GeometrieGraphique');
    expect(diagnostics.filter((d) => /graphique/.test(d.message))).toEqual([]);
  });
  it('chaque partie prend son style : cachée, colorée, à sa taille', () => {
    const { style } = projet(GRAPHIQUE);
    expect(style('l:grille')).toMatchObject({ d: 'none' });
    expect(style('l:graduation')).toMatchObject({ d: 'none' });
    expect(style('donnees')).toMatchObject({ d: 'none' });
    expect(style('l:etiquette')).toMatchObject({ t: 13, fl: [1, 0, 0, 1] });
    expect(style('l:courbe:violet')).toMatchObject({ sw: 2, ve: true });
    expect(style('etroit')).toMatchObject({ d: 'none' });
  });
  it('sans règle de taille, un texte du dessin garde les 14 unités du site, pas la taille de la page', () => {
    expect(projet(GRAPHIQUE, 'body{font-size:18px}').style('l:etiquette')).toMatchObject({ t: 14 });
  });
  it('le Narrateur lit le nom et la description', () => {
    const { page, lire } = projet(GRAPHIQUE);
    expect(page).toContain('"Graphique en courbe"');
    expect(page).toContain('"Erreurs"');
    expect(lire('Humalis/GraphiqueDessine.cs')).toMatch(/AutomationProperties\.SetName\([^\n]*titre\(\) \+ "\. " \+ d/);
  });
  it('« letter-spacing » : un texte du dessin se mesure et s’écrit avec les mêmes avances', () => {
    const { style, lire } = projet(GRAPHIQUE, '.humalis-graphique-etiquette{letter-spacing:2px}');
    expect(style('l:etiquette')).toMatchObject({ tr: 2 });
    const dessin = lire('Humalis/GraphiqueDessine.cs');
    expect(dessin).toMatch(/var lettres = TexteDessine\.LettreALettre\(a, f\.Texte, [^;]*a\.Espacement \* k\);\n\s*var large = lettres\?\.Avances\.Sum\(\)/);
    expect(dessin).toMatch(/new GlyphRun\(l\.Police, [^;]*l\.Rangs, pied, l\.Avances/);
  });
  it('une page ordinaire garde le graphique de Windows', () => {
    const { application } = compiler('page "accueil" :\n    variable points = [3, 8, 2]\n    graphique en courbe points avec description "Erreurs"\n');
    const { fichiers } = genererProjetWindows(application!, { nom: 'Essai', source: 'a.humalis' });
    expect(String(fichiers.get('Pages/PageAccueil.cs'))).toContain('GraphiqueFabrique.Creer(');
    expect(fichiers.has('Humalis/GraphiqueDessine.cs')).toBe(false);
  });
});
