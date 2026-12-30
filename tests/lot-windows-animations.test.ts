import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PLACER_DESSIN_CS } from '../src/cibles/windows/bibliotheque/placer-dessin.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { avecDotnet, DOTNET } from './api-existante/api-simple.js';

describe('animations @keyframes (« ka ») sur Windows (#31)', () => {
  it('lit le champ « ka » dans StyleDessine et anime avec SystemParameters.ClientAreaAnimation', () => {
    const { application, diagnostics } = compiler([
      'page "accueil" dessinee pour 1280 par 820 :',
      '    colonne avec style "boite" :',
      '        texte "Bonjour"',
    ].join('\n'));
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const r = genererProjetWindows({ ...application!, css: ['.boite{display:flex;padding:16px}'] }, { nom: 'Essai', source: 'a.humalis' } as never);
    const placer = String(r.fichiers.get('Humalis/PlacerDessin.cs'));
    const dessin = String(r.fichiers.get('Humalis/Dessin.cs'));

    expect(placer).toContain('public sealed class AnimationDessin');
    expect(placer).toContain('TryGetProperty("ka"');
    expect(dessin).toContain('SystemParameters.ClientAreaAnimation');
    expect(dessin).toContain('CompositionTarget.Rendering');
  });

  it.skipIf(!avecDotnet)('interpole en C# réel les étapes, le délai, la courbe, alternate et les boucles infinies', () => {
    const dir = mkdtempSync(join(tmpdir(), 'humalis-ka-win-'));
    try {
      writeFileSync(join(dir, 'Essai.csproj'), '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net10.0</TargetFramework><Nullable>enable</Nullable></PropertyGroup></Project>');
      writeFileSync(join(dir, 'PlacerDessin.cs'), PLACER_DESSIN_CS);
      writeFileSync(join(dir, 'Program.cs'), String.raw`using System;
using System.Globalization;
using Humalis;

CultureInfo.CurrentCulture = CultureInfo.InvariantCulture;

// 1) Apparition avec délai 0.1s, durée 0.4s, linéaire, fill-mode both : ty passe de 20 à 0 (absent à l'arrivée) et la de 100 à 200.
var json1 = "{\"d\":\"block\",\"la\":{\"p\":200},\"ka\":{\"d\":0.4,\"r\":0.1,\"c\":[0,0,1,1],\"n\":1,\"f\":\"both\",\"e\":[{\"p\":0,\"s\":{\"d\":\"block\",\"la\":{\"p\":100},\"ty\":{\"p\":20}}},{\"p\":1,\"s\":{\"d\":\"block\",\"la\":{\"p\":200}}}]}}";
var s1 = StyleDessine.Lire(json1);
var a1 = s1.Animation!;
var tAvant = a1.A(0.05, s1);
var tMilieu = a1.A(0.30, s1);
var tFin = a1.A(0.60, s1);
Console.WriteLine($"1|{tAvant.La?.P:0.0},{tAvant.Ty?.P ?? 0:0.0}|{tMilieu.La?.P:0.0},{tMilieu.Ty?.P ?? 0:0.0}|{tFin.La?.P:0.0},{tFin.Ty?.P ?? 0:0.0}|{a1.Finie(0.30)}|{a1.Finie(0.55)}");

// 2) Pulsation infinie en alternate (n = 0, v = alternate, durée 1s, linéaire) : aller à t=0.25 -> 0.25, retour à t=1.25 -> 0.75.
var json2 = "{\"d\":\"block\",\"ka\":{\"d\":1.0,\"c\":[0,0,1,1],\"n\":0,\"v\":\"alternate\",\"e\":[{\"p\":0,\"s\":{\"d\":\"block\",\"tx\":{\"p\":0}}},{\"p\":1,\"s\":{\"d\":\"block\",\"tx\":{\"p\":100}}}]}}";
var s2 = StyleDessine.Lire(json2);
var a2 = s2.Animation!;
Console.WriteLine($"2|{a2.A(0.25, s2).Tx?.P:0.0}|{a2.A(1.25, s2).Tx?.P:0.0}|{a2.Finie(100)}");
`);
      const res = spawnSync(DOTNET, ['run', '--project', dir, '-c', 'Debug'], { encoding: 'utf8' });
      expect(res.status, res.stderr + res.stdout).toBe(0);
      const lignes = res.stdout.trim().split('\n').map((l) => l.trim());
      expect(lignes).toContain('1|100.0,20.0|150.0,10.0|200.0,0.0|False|True');
      expect(lignes).toContain('2|25.0|75.0|False');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 30000);
});
