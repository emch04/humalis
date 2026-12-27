import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PEINDRE_DESSIN_CS } from '../src/cibles/windows/bibliotheque/peindre-dessin.js';
import { PLACER_DESSIN_CS } from '../src/cibles/windows/bibliotheque/placer-dessin.js';

// Windows, page dessinée, « letter-spacing » : la largeur mesurée comptait le rapprochement des lettres voulu par la police, le
// dessin non. Le texte dépassait sa place de deux points, et « overflow: hidden » coupait sa dernière lettre.

const dotnet = process.env.HUMALIS_DOTNET ?? 'dotnet';
const corps = (nom: string) => new RegExp(`\\n    [^\\n]*\\b${nom}\\([^\\n]*\\n    \\{[\\s\\S]*?\\n    \\}\\n`).exec(PEINDRE_DESSIN_CS.slice(PEINDRE_DESSIN_CS.indexOf('class TexteDessine')))![0];

describe('un texte aux lettres espacées, sur Windows', () => {
  it('se mesure et se dessine avec les mêmes avances, souligné ou barré compris', () => {
    expect(corps('Largeur')).toContain('LettreALettre(t) is { } lettres ? lettres.Avances.Sum()');
    expect(corps('Largeur')).not.toContain('Espacement');
    expect(corps('Ecrire')).toContain('LettreALettre(ligne) is { } lettres');
    // Souligné : le trait suit le texte au lieu de barrer la queue des lettres.
    expect(corps('Ecrire')).toContain('LettresDessin.Morceaux(x, fin, Jambages(');
    expect(corps('Ecrire')).not.toContain('Espacement');
    expect(PEINDRE_DESSIN_CS).toContain('if (LettresDessin.Posable(t) is not { } pose) return null;');
  });
  it.skipIf(spawnSync(dotnet, ['--version']).status !== 0)('chaque lettre avance de sa largeur, du rapprochement avec la suivante et de l’écart (exécuté)', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-lettres-'));
    try {
      writeFileSync(join(d, 'Essai.csproj'), '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net10.0</TargetFramework><Nullable>enable</Nullable></PropertyGroup></Project>');
      const classe = /public static class LettresDessin\n\{[\s\S]*?\n\}\n/.exec(PLACER_DESSIN_CS)![0];
      writeFileSync(join(d, 'Lettres.cs'), `using System; using System.Collections.Generic; using System.Linq;\nnamespace Humalis;\n${classe}`);
      writeFileSync(join(d, 'P.cs'), `using Humalis; using System; using System.Globalization; using System.Linq;
CultureInfo.CurrentCulture = CultureInfo.InvariantCulture;
double Avance(char c) => c == 'A' ? 0.7 : 0.6;
double Crenage(char a, char b) => (a, b) == ('A', 'V') ? -0.1 : 0;
foreach (var (t, ecart) in new[] { ("AVA", -0.5), ("AVA", 0.0), ("A", 2.0), ("", 1.0) }) Console.WriteLine("§" + string.Join("|", LettresDessin.Avances(t, 10, ecart, Avance, Crenage).Select(v => v.ToString("0.00"))));
foreach (var trous in new[] { Array.Empty<(double, double)>(), new[] { (40.0, 44.0), (10.0, 14.0) }, new[] { (0.0, 5.0), (96.0, 100.0) }, new[] { (10.0, 20.0), (15.0, 30.0) } })
    Console.WriteLine("§" + string.Join(" ", LettresDessin.Morceaux(0, 100, trous, 1).Select(m => $"{m.De}-{m.A}")));
Console.WriteLine($"§{LettresDessin.PlaceDuTrait(null, 1.4)} {LettresDessin.PlaceDuTrait(null, 5)} {LettresDessin.PlaceDuTrait(3, 1.4)}");
// Un accent écrit à part rejoint sa lettre ; un accent resté seul, l'arabe, l'hébreu et le hindi reviennent à WPF.
foreach (var t in new[] { "Prix : 5 €", "e\\u0301te\\u0301", "Z\\u0337\\u0322", "\\u0645\\u0631\\u062d", "\\u05e2\\u05d1", "\\u0939\\u093f", "a\\u200db", "\\ud83d\\ude00", "\\ud83d", "Привет", "日本" })
    Console.WriteLine("§" + (LettresDessin.Posable(t) is { } p ? $"{p.Length}" : "WPF"));
`);
      const r = spawnSync(dotnet, ['run', '--project', join(d, 'Essai.csproj'), '-v', 'q', '-p:UseSharedCompilation=false'], { encoding: 'utf8', timeout: 230_000 });
      expect(r.status, r.stdout + r.stderr).toBe(0);
      expect(r.stdout.split('\n').filter((l) => l.startsWith('§')).map((l) => l.slice(1).trimEnd())).toEqual(['5.50|5.50|6.50', '6.00|6.00|7.00', '9.00', '', '0-100', '0-9 15-39 45-100', '6-95', '0-9 31-100', '1 3 3', '10', '3', 'WPF', 'WPF', 'WPF', 'WPF', 'WPF', 'WPF', 'WPF', '6', '2']);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 240_000);
});
